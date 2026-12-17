// অরবিট জেম: what a game costs. Gems come from studying (practice MCQ and model tests) or are bought
// with wallet money (10 gems = ৳1). They never turn back into money. gems/{uid} is closed to browsers.
const { HttpsError } = require('firebase-functions/v2/https');
const xp = require('./xp');

const START = '2026-12-17'; // study before gems existed does not count
const PACKS = [10, 20, 50, 100]; // taka

const balanceOf = (g) => (g.welcome || 0) + Object.values(g.days || {}).reduce((a, d) => a + (d.mcq || 0) + (d.test || 0), 0) + Object.values(g.wins || {}).reduce((a, n) => a + n, 0) + (g.bought || 0) - (g.spent || 0);
const staff = async (db, uid) => (await db.doc(`admins/${uid}`).get()).exists;

// today's study turned into gems; a day's figure only ever goes up
async function earn(db, uid, cfg) {
  const raw = (await db.doc(`progress/${uid}`).get()).data() || {};
  const prog = raw.json ? JSON.parse(raw.json) : raw;
  const tries = (((await db.doc(`examLog/${uid}`).get()).data()) || {}).tries || [];
  const found = {};
  for (const [d, n] of Object.entries(prog.good || {})) {
    if (d < START) continue;
    // answers given inside games do not count, or a game would pay for the next one
    const real = Math.max(0, n - ((prog.gm || {})[d] || 0));
    found[d] = { mcq: Math.min(cfg.gemDayCap, real * cfg.gemPerMcq), test: 0 };
  }
  const seen = new Set();
  for (const t of tries) {
    const d = xp.dayOf(t.at);
    const k = `${d}|${t.key}|${t.mode}`;
    if (d < START || seen.has(k) || !(t.n >= 10) || t.score / t.n < 0.3) continue;
    seen.add(k); // the same test again on the same day gives nothing more
    found[d] = found[d] || { mcq: 0, test: 0 };
    found[d].test += cfg.gemPerTest;
  }
  return found;
}

// change gems/{uid} in one step; `change` may return false to leave it as it was
async function update(db, uid, cfg, change) {
  const found = await earn(db, uid, cfg);
  const ref = db.doc(`gems/${uid}`);
  return db.runTransaction(async (t) => {
    const old = (await t.get(ref)).data();
    const g = old || { welcome: cfg.gemWelcome, days: {}, bought: 0, spent: 0, log: [] };
    for (const [d, x] of Object.entries(found)) {
      const had = g.days[d] || { mcq: 0, test: 0 };
      g.days[d] = { mcq: Math.max(had.mcq, x.mcq), test: Math.max(had.test, x.test) };
    }
    const out = change ? change(g) : true;
    t.set(ref, g);
    return { g, out };
  });
}

const note = (g, amount, what) => { g.log = [{ at: Date.now(), amount, what }, ...(g.log || [])].slice(0, 30); };

// take the price of one game; says how much is missing when there is not enough
async function charge(db, uid, cfg, what, solo) {
  const cost = cfg.onGems ? cfg.gemCost : 0;
  if (!cost || (await staff(db, uid))) return { ok: true, cost: 0 };
  const { g, out } = await update(db, uid, cfg, (x) => {
    if (balanceOf(x) < cost) return false;
    x.spent += cost;
    // one prize can be asked for each solo game paid for
    if (solo) x.ticket = Date.now();
    note(x, -cost, what);
    return true;
  });
  return { ok: out, cost, balance: balanceOf(g) };
}
const refund = (db, uid, cfg, amount, what) => update(db, uid, cfg, (g) => { g.spent -= amount; note(g, amount, what); });

// add prize gems, never past the day's limit
function addWin(g, cfg, amount, what) {
  const day = xp.dayOf(Date.now());
  g.wins = g.wins || {};
  const got = Math.max(0, Math.min(amount, cfg.gemWinCap - (g.wins[day] || 0)));
  if (got) { g.wins[day] = (g.wins[day] || 0) + got; note(g, got, what); }
  return got;
}
// the prize for the solo game just paid for (the ticket is used up, won or not)
async function win(db, uid, cfg) {
  if (!cfg.onGems) return { gems: 0 };
  const { out } = await update(db, uid, cfg, (g) => {
    const fresh = g.ticket && Date.now() - g.ticket < 30 * 60000;
    g.ticket = 0;
    return fresh ? addWin(g, cfg, cfg.gemWinSolo, 'জেতার পুরস্কার') : 0;
  });
  return { gems: out || 0 };
}
// the prize for a ranked 1v1 the server itself judged
async function duelPrize(db, uid, cfg) {
  if (!cfg.onGems) return 0;
  const { out } = await update(db, uid, cfg, (g) => addWin(g, cfg, cfg.gemWinDuel, '1v1 জেতার পুরস্কার'));
  return out || 0;
}

async function summary(db, uid, cfg) {
  const { g } = await update(db, uid, cfg);
  const today = g.days[xp.dayOf(Date.now())] || { mcq: 0, test: 0 };
  const w = (await db.doc(`wallets/${uid}`).get()).data() || {};
  return { on: !!cfg.onGems, winToday: (g.wins || {})[xp.dayOf(Date.now())] || 0, winCap: cfg.gemWinCap, winSolo: cfg.gemWinSolo, winDuel: cfg.gemWinDuel, balance: balanceOf(g), today, cap: cfg.gemDayCap, perMcq: cfg.gemPerMcq, perTest: cfg.gemPerTest, cost: cfg.gemCost, perTaka: cfg.gemPerTaka, packs: PACKS.map((taka) => ({ taka, gems: taka * cfg.gemPerTaka })), wallet: (w.balance || 0) + (w.bonus || 0), log: g.log || [] };
}

// gems for wallet money (the gift bonus is used first: it is only good for digital things)
async function buy(db, uid, cfg, taka) {
  if (!PACKS.includes(taka)) throw new HttpsError('invalid-argument', 'প্যাকটি পাওয়া যায়নি।');
  const gems = taka * cfg.gemPerTaka;
  await update(db, uid, cfg); // make sure the record exists
  const id = `gem_${uid}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await db.runTransaction(async (t) => {
    const wRef = db.doc(`wallets/${uid}`);
    const gRef = db.doc(`gems/${uid}`);
    const w = (await t.get(wRef)).data() || {};
    const g = (await t.get(gRef)).data();
    if ((w.balance || 0) + (w.bonus || 0) < taka) throw new HttpsError('failed-precondition', 'ওয়ালেটে যথেষ্ট টাকা নেই।');
    const fromBonus = Math.min(w.bonus || 0, taka);
    w.bonus = (w.bonus || 0) - fromBonus;
    w.balance = (w.balance || 0) - (taka - fromBonus);
    w.updatedAt = Date.now();
    g.bought += gems;
    note(g, gems, `৳${taka} দিয়ে কেনা`);
    t.set(wRef, w);
    t.set(gRef, g);
    t.set(db.doc(`walletTx/${id}`), { uid, amount: -taka, kind: 'pay', note: `${gems} অরবিট জেম`, balance: w.balance, at: Date.now() });
  });
  return summary(db, uid, cfg);
}

exports.gemRules = { balanceOf, charge, refund, summary, buy, win, duelPrize };
