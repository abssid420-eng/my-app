// Characters of the game zone (the owner uploads them: characters/{id} and one picture a level in charArt/{id}_{L}).
// A student unlocks a character with gems (level 1) and buys every next level with gems, up to 20; every level
// has its own look and name. Milestones: level 5 the first skill, 10 the second, 15 the super mode,
// 20 the awakened look (+5% bonus, +1 hint per 100).
// Gear, like a game hero's equipment: four pieces, each upgraded on its own (0 to 10, at most half the
// character's level), with knowledge shards (earned only by right answers and study), gems, and at
// levels 3, 6 and 9 star shards (from missions and wins):
//   ⌚ watch: +3 seconds a level to hold a squad question; level 5 a second "+10 s" in 1v1
//   👓 glasses: +1 hint per 100 questions at levels 3, 6 and 9
//   🛡️ armour: forgives wrong answers — 1 a game at level 2, 2 at 6, 3 at 10
//   👟 boots: +1% prize gem bonus a level
// What a character gives: bonus = level × bonusPer % (+ boots, + awakening); hints per 100 questions =
// max(hintBase, floor(hintMax × level / 20)) (+ glasses, + awakening), at least 1 in a shorter game when any.
// The student's side lives in gems/{uid} (closed to browsers): chars {id: {lvl, gear}}, equip, shard, star.
const { HttpsError } = require('firebase-functions/v2/https');
const xp = require('./xp');

const MAX = 20;
const GEAR = ['watch', 'glass', 'armor', 'boots'];
const GEAR_MAX = 10;
const SKILLS = ['time', 'shield', 'sharp'];
const RARITY = ['common', 'rare', 'legend'];
// level costs (to reach level 2 … 20) of a rare character; common ×0.6, legendary ×1.5
const RARE_COST = [40, 55, 70, 90, 110, 130, 150, 175, 200, 230, 260, 290, 320, 360, 400, 440, 480, 540, 620];
const SCALE = { common: 0.6, rare: 1, legend: 1.5 };
const UNLOCK = { common: 300, rare: 500, legend: 900 };
const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg); };

// ---------- the arithmetic (functions/chars.test.js) ----------
const costs = (rarity) => RARE_COST.map((x) => Math.round((x * (SCALE[rarity] || 1)) / 5) * 5);
const gearCap = (lvl) => Math.min(GEAR_MAX, Math.floor(lvl / 2));
const gearCost = (n) => ({ shard: 15 * (n + 1), gems: 10 * (n + 1), star: (n + 1) % 3 === 0 ? (n + 1) / 3 : 0 }); // from n to n+1
const g0 = (s) => ({ watch: 0, glass: 0, armor: 0, boots: 0, ...((s && s.gear) || {}) });
const own = (s) => !!(s && s.lvl > 0);
const skillsOf = (c, s) => (own(s) ? [s.lvl >= 5 ? c.skill1 : '', s.lvl >= 10 ? c.skill2 : ''].filter((k) => SKILLS.includes(k)) : []);
// a character's power (1 to 4) multiplies everything it gives: bonus, hints, forgiven mistakes, time
const pow = (c) => Math.max(1, Math.min(4, Math.round(Number(c && c.power) || 1)));
// its subject: a game in one of the character's own subjects pays 20% more (× power); the subject is the
// middle part of a chapter key (hsc_hmath1_c01 → hmath1)
const subjOf = (key) => String(key || '').split('.')[0].split('_')[1] || '';
const subjPct = (c, s, key) => (c && own(s) && key && (c.subj || []).includes(subjOf(key)) ? 20 * pow(c) : 0);
const bonusPct = (c, s) => (c && own(s) ? pow(c) * (s.lvl * (Number(c.bonusPer) || 0) + g0(s).boots + (s.lvl >= MAX ? 5 : 0)) : 0);
function per100(c, s) {
  if (!c || !own(s)) return 0;
  const base = Math.max(Number(c.hintBase) || 0, Math.floor(((Number(c.hintMax) || 0) * s.lvl) / MAX));
  return pow(c) * (base + Math.floor(g0(s).glass / 3) + (s.lvl >= MAX ? 1 : 0));
}
// everything a worn character brings to one game of n questions
function kit(c, s, n) {
  if (!c || !own(s)) return { hints: 0, shields: 0, hold: 0, more: 0, superOn: false, skills: [] };
  const sk = skillsOf(c, s);
  const gear = g0(s);
  const p = per100(c, s);
  const P = pow(c);
  const hints = (p ? Math.max(1, Math.floor((p * n) / 100)) : 0) + (sk.includes('sharp') ? P : 0);
  const shields = P * ((gear.armor >= 2 ? Math.floor((gear.armor + 2) / 4) : 0) + (sk.includes('shield') ? 1 : 0));
  return { hints, shields, hold: P * (gear.watch * 3000 + (sk.includes('time') ? 30000 : 0)), more: (gear.watch >= 5 ? 1 : 0) + (sk.includes('time') ? 1 : 0), superOn: s.lvl >= 15, skills: sk, power: P };
}
function clean(c) {
  const n = (x, lo, hi, d) => { const v = Number(x); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };
  const rarity = RARITY.includes(c.rarity) ? c.rarity : 'common';
  const def = costs(rarity);
  return {
    id: c.id, name: String(c.name || 'ক্যারেক্টার').slice(0, 40), rarity, gender: c.gender === 'f' ? 'f' : 'm', desc: String(c.desc || '').slice(0, 140),
    unlock: n(c.unlock, 0, 100000, UNLOCK[rarity]), cost: Array.from({ length: MAX - 1 }, (_, i) => n((c.cost || [])[i], 0, 100000, def[i])),
    looks: Array.from({ length: MAX }, (_, i) => String((c.looks || [])[i] || '').slice(0, 40)),
    bonusPer: n(c.bonusPer, 0, 5, 1), hintMax: n(c.hintMax, 0, 6, 2), hintBase: n(c.hintBase, 0, 2, 0), power: n(c.power, 1, 4, 1),
    subj: (Array.isArray(c.subj) ? c.subj : []).map((x) => String(x)).filter((x) => /^[a-z0-9]{2,20}$/.test(x)).slice(0, 6),
    skill1: SKILLS.includes(c.skill1) ? c.skill1 : 'time', skill2: SKILLS.includes(c.skill2) ? c.skill2 : 'shield', published: c.published === true, order: n(c.order, 0, 999, 0),
  };
}

// ---------- shards and the week's missions (called from gems.js, room.js, battle.js) ----------
// study gems → knowledge shards, one for every two (the half left over waits)
function study(g, gems) { g.shHalf = (g.shHalf || 0) + gems; const n = Math.floor(g.shHalf / 2); g.shHalf -= n * 2; g.shard = (g.shard || 0) + n; }
const shard = (g, n) => { g.shard = (g.shard || 0) + Math.max(0, Math.round(n)); };
const star = (g, n) => { g.star = (g.star || 0) + Math.max(0, Math.round(n)); };
const week = () => { const d = xp.dayOf(Date.now()); const t = Date.parse(`${d}T00:00:00Z`); const day = new Date(t).getUTCDay(); return new Date(t - ((day + 1) % 7) * 86400000).toISOString().slice(0, 10); }; // weeks start on Saturday
const MISSIONS = [['room', 'এই সপ্তাহে ৩টা স্কোয়াড রুম খেলো', 3, 3], ['win', 'এই সপ্তাহে ৫টা খেলা জেতো', 5, 3], ['gift', 'সপ্তাহে ৫ দিন উপহার নাও', 5, 2]];
// a week's counter; a mission done pays its star shards once
function count(g, k, n = 1) {
  const w = week();
  if (!g.wk || g.wk.id !== w) g.wk = { id: w, room: 0, win: 0, gift: 0, got: [] };
  g.wk[k] = (g.wk[k] || 0) + n;
  for (const [key, , goal, s] of MISSIONS) if (g.wk[key] >= goal && !g.wk.got.includes(key)) { g.wk.got.push(key); star(g, s); }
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
async function worn(db, g) {
  const id = g && g.equip;
  if (!id) return { c: null, s: null };
  const c = (await list(db))[id];
  const s = ((g.chars || {})[id]) || null;
  return c && own(s) ? { c, s } : { c: null, s: null };
}

// ---------- the student's actions (through the battle function) ----------
async function act(db, uid, d, gems, cfg) {
  const all = await list(db);
  const shown = Object.values(all).filter((c) => c.published).sort((a, b) => a.order - b.order);
  const id = String(d.char || '');
  const c = id ? all[id] : null;
  if (id && (!c || !c.published)) bad('ক্যারেক্টারটি পাওয়া যায়নি।', 'not-found');
  const today = xp.dayOf(Date.now());
  const view = (g) => {
    const w = week();
    const wk = g.wk && g.wk.id === w ? g.wk : { room: 0, win: 0, gift: 0, got: [] };
    return {
      balance: gems.balanceOf(g), shard: g.shard || 0, star: g.star || 0, equip: g.equip || '',
      daily: { got: g.gift === today, streak: g.giftRun || 0 },
      missions: MISSIONS.map(([k, label, goal, s]) => ({ k, label, goal, have: Math.min(goal, wk[k] || 0), star: s, done: (wk.got || []).includes(k) })),
      chars: shown.map((x) => {
        const s = (g.chars || {})[x.id] || { lvl: 0 };
        const gear = g0(s);
        return {
          ...x, lvl: s.lvl || 0, gear, gearCap: gearCap(s.lvl || 0), next: s.lvl > 0 && s.lvl < MAX ? x.cost[s.lvl - 1] : 0,
          bonus: bonusPct(x, s), per100: per100(x, s), kit: kit(x, s, 100), skillsOn: skillsOf(x, s),
          gearNext: Object.fromEntries(GEAR.map((k) => [k, gear[k] < GEAR_MAX ? gearCost(gear[k]) : null])),
        };
      }),
    };
  };
  if (d.do === 'charList') { const { g } = await gems.update(db, uid, cfg); return view(g); }

  const { g, out } = await gems.update(db, uid, cfg, (x) => {
    x.chars = x.chars || {};
    const s = id ? (x.chars[id] = x.chars[id] || { lvl: 0 }) : null;
    const note = (n, what) => { x.log = [{ at: Date.now(), amount: -n, what }, ...(x.log || [])].slice(0, 30); };
    const pay = (n, what) => { if (gems.balanceOf(x) < n) return false; x.spent += n; note(n, what); return true; };
    if (d.do === 'charUnlock') {
      if (own(s)) return 'have';
      if (!pay(c.unlock, `${c.name} — আনলক`)) return 'short';
      s.lvl = 1; s.gear = g0(s);
      if (!x.equip) x.equip = id;
      return 'ok';
    }
    if (d.do === 'charLevel') {
      if (!own(s)) return 'none';
      if (s.lvl >= MAX) return 'max';
      if (!pay(c.cost[s.lvl - 1], `${c.name} — লেভেল ${s.lvl + 1}`)) return 'short';
      s.lvl += 1;
      return 'ok';
    }
    if (d.do === 'charGear') {
      const k = String(d.gear || '');
      if (!own(s) || !GEAR.includes(k)) return 'none';
      s.gear = g0(s);
      const n = s.gear[k];
      if (n >= GEAR_MAX) return 'max';
      if (n >= gearCap(s.lvl)) return 'gearcap';
      const need = gearCost(n);
      if ((x.shard || 0) < need.shard) return 'shard';
      if ((x.star || 0) < need.star) return 'star';
      if (!pay(need.gems, `${c.name} — গিয়ার`)) return 'short';
      x.shard -= need.shard; x.star = (x.star || 0) - need.star;
      s.gear[k] = n + 1;
      return 'ok';
    }
    if (d.do === 'charEquip') { if (!own(s)) return 'none'; x.equip = id; return 'ok'; }
    if (d.do === 'charGift') {
      if (x.gift === today) return 'done';
      const yesterday = xp.dayOf(Date.now() - 86400000);
      x.giftRun = x.gift === yesterday ? Math.min(7, (x.giftRun || 0) + 1) : 1;
      x.gift = today;
      shard(x, 10 * x.giftRun);
      if (x.giftRun === 7) star(x, 1);
      count(x, 'gift');
      return 'ok';
    }
    return 'bad';
  });
  const why = { short: 'জেম কম আছে।', have: 'এটা আগেই তোমার।', none: 'আগে ক্যারেক্টারটি আনলক করো।', max: 'সর্বোচ্চ লেভেলে পৌঁছে গেছে!', gearcap: 'ক্যারেক্টারের লেভেল বাড়াও — গিয়ার ক্যারেক্টারের অর্ধেক লেভেল পর্যন্ত ওঠে।', shard: 'জ্ঞান-শার্ড কম — প্রশ্ন ঠিক করে শার্ড জমাও।', star: 'তারকা-শার্ড কম — মিশন শেষ করো বা স্কোয়াড জেতো।', done: 'আজকের উপহার নেওয়া হয়ে গেছে।', bad: 'ভুল অনুরোধ।' };
  if (out !== 'ok') bad(why[out] || why.bad);
  return view(g);
}

exports.charRules = { act, worn, list, kit, bonusPct, subjOf, subjPct, week, per100, skillsOf, clean, costs, gearCap, gearCost, study, shard, star, count, MISSIONS, MAX, GEAR };
