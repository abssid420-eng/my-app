// অরবিট জেম: what a game costs. Gems come from studying (practice MCQ and model tests) or are bought
// straight through the gateway (10 gems = ৳1; the wallet's own money buys only a plan). They never turn back into money. gems/{uid} is closed to browsers.
const { HttpsError } = require('firebase-functions/v2/https');
const xp = require('./xp');
const { charRules: chars } = require('./chars');

const START = '2026-12-17'; // study before gems existed does not count
const TEST_DAY = 5; // model tests that pay gems in one day
const PACKS = [10, 20, 50, 100]; // taka
const CHEST_EVERY = 3; // prize wins for one chest
// looks only: nothing here makes a game easier
const SHOP = {
  // earned, never bought: the season pass's last step and the month's champion (functions/league.js)
  t_season: { kind: 'title', name: 'SEASON HERO', price: 0, earned: true },
  t_champ: { kind: 'title', name: 'MONTHLY CHAMPION', price: 0, earned: true },
  f_fire: { kind: 'frame', name: 'নিওন ফায়ার', price: 100 },
  f_gold: { kind: 'frame', name: 'গোল্ডেন', price: 200 },
  f_diamond: { kind: 'frame', name: 'ডায়মন্ড', price: 300 },
  t_crusher: { kind: 'title', name: 'বোর্ড ক্রাশার', price: 80 },
  t_clutch: { kind: 'title', name: 'ক্লাচ মাস্টার', price: 80 },
  t_unstop: { kind: 'title', name: 'অপ্রতিরোধ্য', price: 150 },
  f_cosmic: { kind: 'frame', name: 'কসমিক অরবিট', price: 350 },
  t_speed: { kind: 'title', name: 'স্পিডস্টার', price: 50 },
  t_physics: { kind: 'title', name: 'ফিজিক্স জিনিয়াস', price: 100 },
  t_math: { kind: 'title', name: 'ম্যাথ উইজার্ড', price: 100 },
  e_stars: { kind: 'effect', name: 'সোনালি তারা', price: 180 },
  e_bolt: { kind: 'effect', name: 'বিদ্যুৎ ঝলক', price: 220 },
};
const style = (g) => ({ effect: g.effect || '', owned: g.owned || [], frame: g.frame || '', title: (SHOP[g.title] || {}).name || '', titleId: g.title || '', wins3: (g.winCount || 0) % CHEST_EVERY, chests: g.chests || 0 });

const balanceOf = (g) => (g.welcome || 0) + Object.values(g.days || {}).reduce((a, d) => a + (d.mcq || 0) + (d.test || 0), 0) + Object.values(g.wins || {}).reduce((a, n) => a + n, 0) + (g.bought || 0) - (g.spent || 0);
const staff = async (db, uid) => (await db.doc(`admins/${uid}`).get()).exists;

// today's study turned into gems; a day's figure only ever goes up
async function earn(db, uid, cfg) {
  const raw = (await db.doc(`progress/${uid}`).get()).data() || {};
  const prog = raw.json ? JSON.parse(raw.json) : raw;
  const tries = (((await db.doc(`examLog/${uid}`).get()).data()) || {}).tries || [];
  const found = {};
  const today = xp.dayOf(Date.now());
  const yest = xp.dayOf(Date.now() - 86400000);
  for (const [d, n] of Object.entries(prog.good || {})) {
    if (d < START || (d !== today && d !== yest) || !Number.isFinite(n)) continue;
    // answers given inside games do not count, or a game would pay for the next one
    const real = Math.max(0, n - ((prog.gm || {})[d] || 0));
    found[d] = { mcq: Math.min(cfg.gemDayCap, real * cfg.gemPerMcq), test: 0 };
  }
  const seen = new Set();
  const perDay = {};
  for (const t of tries) {
    const d = xp.dayOf(t.at);
    const k = `${d}|${t.key}`;
    if (d < START || seen.has(k) || !((t.u ?? t.n) >= 10) || t.score / t.n < 0.3 || (perDay[d] || 0) >= TEST_DAY) continue;
    seen.add(k); // the same chapter's test again on the same day gives nothing more
    perDay[d] = (perDay[d] || 0) + 1;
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
    let studied = 0;
    for (const [d, x] of Object.entries(found)) {
      const had = g.days[d] || { mcq: 0, test: 0 };
      g.days[d] = { mcq: Math.max(had.mcq, x.mcq), test: Math.max(had.test, x.test) };
      studied += g.days[d].mcq - had.mcq + g.days[d].test - had.test;
    }
    // gems from study also bring knowledge shards (one for two) for the characters' gear
    if (studied > 0 && old) chars.study(g, studied);
    const out = change ? change(g) : true;
    t.set(ref, g);
    return { g, out };
  });
}

const note = (g, amount, what) => { g.log = [{ at: Date.now(), amount, what }, ...(g.log || [])].slice(0, 30); };

// take the price of one game; says how much is missing when there is not enough
// Playing never costs gems (the owner's rule, 2026-12-28): no game takes gems from a student; every prize
// is Orbit's own. A solo game still gets its ticket here, so its prize can be asked for once.
async function charge(db, uid, cfg, what, solo) {
  if (solo && cfg.onGems && !(await staff(db, uid))) await update(db, uid, cfg, (x) => { x.ticket = Date.now(); return true; });
  return { ok: true, cost: 0 };
}
const refund = (db, uid, cfg, amount, what) => update(db, uid, cfg, (g) => { g.spent -= amount; note(g, amount, what); });

// the worn character's bonus, in percent (read before the change, which cannot wait for the catalog)
async function pctOf(db, uid, key = '') {
  const g = (await db.doc(`gems/${uid}`).get()).data();
  const { c, s } = await chars.worn(db, g);
  return chars.bonusPct(c, s) + chars.subjPct(c, s, key);
}
// add prize gems, never past the day's limit (the character's bonus comes on top of it)
function addWin(g, cfg, amount, what, pct = 0) {
  const day = xp.dayOf(Date.now());
  g.wins = g.wins || {};
  // the first win of a day pays double
  const first = !g.wins[day];
  const got = Math.max(0, Math.min(first ? amount * 2 : amount, cfg.gemWinCap - (g.wins[day] || 0)));
  if (got) {
    g.wins[day] = (g.wins[day] || 0) + got;
    note(g, got, first ? `${what} (দিনের প্রথম, ২ গুণ)` : what);
    g.winCount = (g.winCount || 0) + 1;
    if (g.winCount % CHEST_EVERY === 0) g.chests = (g.chests || 0) + 1;
    const extra = Math.round((got * pct) / 100);
    if (extra) { g.spent -= extra; note(g, extra, `ক্যারেক্টার বোনাস ${pct}%`); }
    chars.count(g, 'win');
    return got + extra;
  }
  return got;
}
// a chest earned by winning (never bought): 10 to 25 gems
async function chest(db, uid, cfg) {
  const { g, out } = await update(db, uid, cfg, (x) => {
    if (!cfg.onGems || !(x.chests > 0)) return 0;
    x.chests -= 1;
    const n = 10 + Math.floor(Math.random() * 16);
    x.spent -= n;
    note(x, n, 'জয়ের সিন্দুক');
    return n;
  });
  return { gems: out || 0, chests: g.chests || 0, balance: balanceOf(g) };
}
// buy a frame or a title, or put on one already owned (an empty id takes it off)
async function shop(db, uid, cfg, id, kind) {
  const item = SHOP[id];
  if (id && !item) throw new HttpsError('invalid-argument', 'জিনিসটি পাওয়া যায়নি।');
  const { g, out } = await update(db, uid, cfg, (x) => {
    x.owned = x.owned || [];
    if (!id) { if (['frame', 'title', 'effect'].includes(kind)) x[kind] = ''; return 'ok'; }
    if (!x.owned.includes(id) && item.earned) return 'earned';
    if (!x.owned.includes(id)) {
      if (balanceOf(x) < item.price) return 'short';
      x.spent += item.price;
      x.owned.push(id);
      note(x, -item.price, item.name);
    }
    x[item.kind] = id;
    return 'ok';
  });
  if (out === 'short') throw new HttpsError('failed-precondition', 'জেম কম আছে।');
  if (out === 'earned') throw new HttpsError('failed-precondition', 'এটা কেনা যায় না — খেলে জিততে হয়।');
  return { balance: balanceOf(g), ...style(g) };
}
// the prize for the solo game just paid for (the ticket is used up, won or not)
async function win(db, uid, cfg) {
  if (!cfg.onGems) return { gems: 0 };
  const pct = await pctOf(db, uid);
  const { out } = await update(db, uid, cfg, (g) => {
    const fresh = g.ticket && Date.now() - g.ticket < 30 * 60000;
    g.ticket = 0;
    return fresh ? addWin(g, cfg, cfg.gemWinSolo, 'জেতার পুরস্কার', pct) : 0;
  });
  const { g } = await update(db, uid, cfg);
  return { gems: out || 0, ...style(g) };
}
// the prize for a ranked 1v1 the server itself judged
async function duelPrize(db, uid, cfg, key = '') {
  if (!cfg.onGems) return 0;
  const pct = await pctOf(db, uid, key);
  const { out } = await update(db, uid, cfg, (g) => addWin(g, cfg, cfg.gemWinDuel, '1v1 জেতার পুরস্কার', pct));
  return out || 0;
}

async function summary(db, uid, cfg) {
  const { g } = await update(db, uid, cfg);
  const today = g.days[xp.dayOf(Date.now())] || { mcq: 0, test: 0 };
  const w = (await db.doc(`wallets/${uid}`).get()).data() || {};
  return { ...style(g), shop: Object.entries(SHOP).map(([id, x]) => ({ id, ...x })), on: !!cfg.onGems, winToday: (g.wins || {})[xp.dayOf(Date.now())] || 0, winCap: cfg.gemWinCap, winSolo: cfg.gemWinSolo, winDuel: cfg.gemWinDuel, balance: balanceOf(g), today, cap: cfg.gemDayCap, perMcq: cfg.gemPerMcq, perTest: cfg.gemPerTest, cost: 0, perTaka: cfg.gemPerTaka, packs: PACKS.map((taka) => ({ taka, gems: taka * cfg.gemPerTaka })), wallet: (w.balance || 0) + (w.bonus || 0), log: g.log || [] };
}

// gems for money just paid through the gateway for them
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
    // gems are paid only with money just paid straight through the gateway: the wallet's own money buys only a plan
    if ((w.direct || 0) < taka || (w.balance || 0) < taka) throw new HttpsError('failed-precondition', 'ওয়ালেটের টাকা দিয়ে শুধু সাবস্ক্রিপশন কেনা যায়। জেম কিনতে বিকাশ/নগদে সরাসরি পেমেন্ট করো।');
    w.direct = (w.direct || 0) - taka;
    w.balance = (w.balance || 0) - taka;
    w.updatedAt = Date.now();
    g.bought += gems;
    note(g, gems, `৳${taka} দিয়ে কেনা`);
    t.set(wRef, w);
    t.set(gRef, g);
    t.set(db.doc(`walletTx/${id}`), { uid, amount: -taka, kind: 'pay', note: `${gems} অরবিট জেম`, balance: w.balance, at: Date.now() });
  });
  return summary(db, uid, cfg);
}

// a prize that can be taken once ever
async function claim(db, uid, cfg, id, amount, what) {
  const { out } = await update(db, uid, cfg, (g) => {
    g.claimed = g.claimed || [];
    if (g.claimed.includes(id)) return 0;
    g.claimed.push(id);
    g.spent -= amount;
    note(g, amount, `পুরস্কার: ${what}`);
    return amount;
  });
  return out || 0;
}
// what others may see of a student's purchases
async function look(db, uid) {
  const g = (await db.doc(`gems/${uid}`).get()).data() || {};
  const s = g.equip && (g.chars || {})[g.equip];
  return { frame: g.frame || '', title: (SHOP[g.title] || {}).name || '', ch: s && s.lvl > 0 ? { id: g.equip, lvl: s.lvl } : null };
}

exports.gemRules = { update, pctOf, balanceOf, charge, refund, summary, buy, win, duelPrize, chest, shop, claim, look };
