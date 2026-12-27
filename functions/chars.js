// Characters of the game zone. The owner uploads them (characters/{id} and the pictures in charArt/{id});
// a student buys one stage after another with gems: 1 the face, 2 the body (always wearing a wrap),
// 3 hands and legs, 4 the dress. A character grows with study and play: every gem a student earns
// is the same much XP for the character they wear. Each stage opens five more levels (20 at most);
// gems can also buy one level. What a character gives (functions/gems.js, room.js, battle.js):
//   bonus: level × bonusPer % more prize gems from games;
//   hints: floor(hintMax × level / 20) for every 100 questions of a game (at least 1 if any) — one
//          hint takes away one wrong option, two at most on one question;
//   a skill by rarity: 'time' (more time), 'shield' (the first wrong answer is forgiven), 'sharp' (+1 hint);
//   awakening at level 20 with the whole body: the awakened picture, +5% bonus and +1 hint per 100.
// The student's side lives in gems/{uid} (closed to browsers): chars {id: {st, lvl, xp, awake}}, equip.
const { HttpsError } = require('firebase-functions/v2/https');
const xp = require('./xp');

const STAGES = 4;
const MAX = 20;
const PER_STAGE = 5;
const AWAKE_BONUS = 5;
const SKILLS = ['time', 'shield', 'sharp'];
const RARITY = ['common', 'rare', 'legend'];
const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg); };

// ---------- the arithmetic (functions/chars.test.js) ----------
const need = (lvl) => 40 + 20 * lvl; // XP from this level to the next
const cap = (st) => Math.min(MAX, PER_STAGE * st); // the highest level the bought stages allow
// add XP to one character's state, levels up to the cap; the XP past the cap waits
function grow(s, n) {
  s.xp = (s.xp || 0) + Math.max(0, Math.round(n));
  while (s.lvl < cap(s.st) && s.xp >= need(s.lvl)) { s.xp -= need(s.lvl); s.lvl += 1; }
  return s;
}
const bonusPct = (c, s) => (c && s && s.st ? s.lvl * (Number(c.bonusPer) || 0) + (s.awake ? AWAKE_BONUS : 0) : 0);
const per100 = (c, s) => (c && s && s.st ? Math.floor(((Number(c.hintMax) || 0) * s.lvl) / MAX) + (s.awake ? 1 : 0) : 0);
// hints for one game of n questions
function hintsFor(c, s, n) {
  const p = per100(c, s);
  const base = p ? Math.max(1, Math.floor((p * n) / 100)) : 0;
  return base + (c && s && s.st && c.skill === 'sharp' ? 1 : 0);
}
const skillOf = (c, s) => (c && s && s.st >= 2 && SKILLS.includes(c.skill) ? c.skill : '');
// a catalog entry as the rules use it, whatever the owner typed
function clean(c) {
  const n = (x, lo, hi, d) => { const v = Number(x); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };
  return {
    id: c.id, name: String(c.name || 'ক্যারেক্টার').slice(0, 40), rarity: RARITY.includes(c.rarity) ? c.rarity : 'common',
    prices: Array.from({ length: STAGES }, (_, i) => n((c.prices || [])[i], 0, 100000, 50 * (i + 1))),
    bonusPer: n(c.bonusPer, 0, 5, 1), hintMax: n(c.hintMax, 0, 6, 2), skill: SKILLS.includes(c.skill) ? c.skill : '',
    boost: n(c.boost, 1, 10000, 30), awaken: n(c.awaken, 0, 100000, 500), published: c.published === true,
  };
}

// ---------- the catalog (read once a minute) ----------
let catalog = null;
let catalogAt = 0;
async function list(db) {
  if (catalog && Date.now() - catalogAt < 60000) return catalog;
  const snap = await db.collection('characters').get();
  catalog = Object.fromEntries(snap.docs.map((d) => [d.id, clean({ id: d.id, ...d.data() })]));
  catalogAt = Date.now();
  return catalog;
}
// what the worn character gives right now (g = gems/{uid})
async function worn(db, g) {
  const id = g && g.equip;
  if (!id) return { c: null, s: null };
  const c = (await list(db))[id];
  const s = ((g.chars || {})[id]) || null;
  return c && s && s.st ? { c, s } : { c: null, s: null };
}

// ---------- the student's actions (through the battle function) ----------
const week = () => { const d = xp.dayOf(Date.now()); const t = Date.parse(`${d}T00:00:00Z`); const day = new Date(t).getUTCDay(); return xp.dayOf(t - ((day + 1) % 7) * 86400000 - 6 * 3600000); }; // weeks start on Saturday
const MISSIONS = [['room', 'এই সপ্তাহে ৩টা স্কোয়াড রুম খেলো', 3, 60], ['win', 'এই সপ্তাহে ৫টা খেলা জেতো', 5, 60], ['gift', 'সপ্তাহে ৫ দিন উপহার নাও', 5, 80]];
// a week's counter, and the mission XP when one is done
function count(g, k, n = 1) {
  const w = week();
  if (!g.wk || g.wk.id !== w) g.wk = { id: w, room: 0, win: 0, gift: 0, got: [] };
  g.wk[k] = (g.wk[k] || 0) + n;
  let gain = 0;
  for (const [key, , goal, x] of MISSIONS) if (g.wk[key] >= goal && !g.wk.got.includes(key)) { g.wk.got.push(key); gain += x; }
  return gain;
}
// XP to the worn character (and nothing when none is worn)
function feed(g, n) {
  const id = g.equip;
  const s = id && (g.chars || {})[id];
  if (s && s.st) grow(s, n);
}

async function act(db, uid, d, gems, cfg) {
  const all = await list(db);
  const shown = Object.values(all).filter((c) => c.published);
  const id = String(d.char || '');
  const c = id ? all[id] : null;
  if (id && (!c || !c.published)) bad('ক্যারেক্টারটি পাওয়া যায়নি।', 'not-found');
  const today = xp.dayOf(Date.now());
  const view = (g) => {
    const mine = g.chars || {};
    const w = week();
    const wk = g.wk && g.wk.id === w ? g.wk : { room: 0, win: 0, gift: 0, got: [] };
    return {
      balance: gems.balanceOf(g), equip: g.equip || '', daily: { got: g.gift === today, streak: g.giftRun || 0 },
      missions: MISSIONS.map(([k, label, goal, x]) => ({ k, label, goal, have: Math.min(goal, wk[k] || 0), xp: x, done: (wk.got || []).includes(k) })),
      chars: shown.map((x) => {
        const s = mine[x.id] || { st: 0, lvl: 0, xp: 0 };
        return { ...x, st: s.st || 0, lvl: s.lvl || 0, xp: s.xp || 0, next: s.st ? need(s.lvl) : 0, cap: cap(s.st || 0), awake: !!s.awake, bonus: bonusPct(x, s), per100: per100(x, s), skillOn: skillOf(x, s) };
      }),
    };
  };
  if (d.do === 'charList') { const { g } = await gems.update(db, uid, cfg); return view(g); }

  const { g, out } = await gems.update(db, uid, cfg, (x) => {
    x.chars = x.chars || {};
    const s = id ? (x.chars[id] = x.chars[id] || { st: 0, lvl: 0, xp: 0 }) : null;
    const pay = (n, what) => { if (gems.balanceOf(x) < n) return false; x.spent += n; x.log = [{ at: Date.now(), amount: -n, what }, ...(x.log || [])].slice(0, 30); return true; };
    if (d.do === 'charBuy') {
      if (s.st >= STAGES) return 'all';
      const price = c.prices[s.st];
      if (!pay(price, `${c.name} — ${['মুখ', 'শরীর', 'হাত-পা', 'পোশাক'][s.st]}`)) return 'short';
      s.st += 1;
      if (s.st === 1) { s.lvl = 1; if (!x.equip) x.equip = id; }
      grow(s, 0);
      return 'ok';
    }
    if (d.do === 'charEquip') { if (!s.st) return 'none'; x.equip = id; return 'ok'; }
    if (d.do === 'charBoost') {
      if (!s.st) return 'none';
      if (s.lvl >= cap(s.st)) return 'cap';
      if (!pay(c.boost * s.lvl, `${c.name} — লেভেল ${s.lvl + 1}`)) return 'short';
      s.lvl += 1;
      grow(s, 0);
      return 'ok';
    }
    if (d.do === 'charAwaken') {
      if (s.awake) return 'ok';
      if (s.st < STAGES || s.lvl < MAX) return 'early';
      if (!pay(c.awaken, `${c.name} — জাগরণ`)) return 'short';
      s.awake = true;
      return 'ok';
    }
    if (d.do === 'charGift') {
      if (x.gift === today) return 'done';
      const yesterday = xp.dayOf(Date.now() - 86400000);
      x.giftRun = x.gift === yesterday ? Math.min(7, (x.giftRun || 0) + 1) : 1;
      x.gift = today;
      feed(x, 10 * x.giftRun + count(x, 'gift'));
      return 'ok';
    }
    return 'bad';
  });
  const why = { short: 'জেম কম আছে।', all: 'পুরো ক্যারেক্টার আগেই কেনা হয়েছে।', none: 'আগে ক্যারেক্টারটি কেনো।', cap: 'এই ধাপে এর বেশি লেভেল হয় না — পরের অংশ কিনলে আরও লেভেল খুলবে।', early: 'জাগরণের জন্য পুরো ক্যারেক্টার আর লেভেল ২০ লাগবে।', done: 'আজকের উপহার নেওয়া হয়ে গেছে।', bad: 'ভুল অনুরোধ।' };
  if (out !== 'ok') bad(why[out] || why.bad);
  return view(g);
}

exports.charRules = { act, worn, list, grow, need, cap, bonusPct, per100, hintsFor, skillOf, clean, feed, count, MISSIONS, STAGES, MAX };
