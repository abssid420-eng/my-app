// The week's WORLD BOSS: every student of a level fights one boss together. Each right answer in a
// 1v1, a squad room or a revenge round takes 1 HP off it. When it falls, everyone who hit it at least
// NEED times takes the prize once (shards, a star shard and a few gems). Its HP follows how much the level
// played the week before (+10%), so it stays reachable and still needs everybody.
// boss/{week}_{level}: { name, bn, hp, hit, downAt, top: [{uid, name, n}] }   bossHit/{week}_{level}_{uid}: { n }
// Both are closed to browsers; the students read them through the battle function.
const xp = require('./xp');
const { charRules: chars } = require('./chars');
const { leagueRules: league } = require('./league');

const MIN_HP = 300;
const NEED = 10;
const PRIZE = { shard: 30, star: 1, gems: 10 };
const TOP = 10;
const NAMES = [
  ['ERROR TITAN', 'ভুলের দৈত্য'], ['FORMULA BEAST', 'সূত্রের দানব'], ['TIME THIEF', 'সময়-চোর'], ['FEAR GOLEM', 'ভয়ের পাথর-দানব'],
  ['CONFUSION HYDRA', 'গুলিয়ে-ফেলার সাপ'], ['LAZY DRAGON', 'আলসেমির ড্রাগন'], ['BLANK GHOST', 'ফাঁকা খাতার ভূত'], ['PANIC KRAKEN', 'পরীক্ষা-ভয়ের অক্টোপাস'],
];
const LEVELS = ['hsc', 'ssc'];

const week = () => chars.week();
const before = (w) => new Date(Date.parse(`${w}T00:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
const ref = (db, w, level) => db.doc(`boss/${w}_${level}`);
const mineRef = (db, w, level, uid) => db.doc(`bossHit/${w}_${level}_${uid}`);
const lv = (level) => (LEVELS.includes(level) ? level : 'hsc');
// the boss of a week, made from the week before when nobody has hit it yet (pure: functions/boss.test.js)
function fresh(w, level, prevHit) {
  const [name, bn] = NAMES[Math.floor(Date.parse(`${w}T00:00:00Z`) / (7 * 86400000)) % NAMES.length];
  return { week: w, level, name, bn, hp: Math.max(MIN_HP, Math.ceil(((prevHit || 0) * 1.1) / 100) * 100), hit: 0, downAt: 0, top: [] };
}
function add(b, uid, name, n, mine) {
  b.hit += n;
  b.top = [...(b.top || []).filter((x) => x.uid !== uid), { uid, name, n: mine }].sort((x, y) => y.n - x.n).slice(0, TOP);
  if (!b.downAt && b.hit >= b.hp) b.downAt = Date.now();
  return b;
}

// right answers → damage (never throws: a game is never stopped by the boss)
async function hit(db, uid, name, level, n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  if (!n) return;
  const w = week();
  const L = lv(level);
  try {
    await db.runTransaction(async (t) => {
      const r = ref(db, w, L);
      const m = mineRef(db, w, L, uid);
      const [snap, ms] = [await t.get(r), await t.get(m)];
      let b = snap.data();
      if (!b) b = fresh(w, L, ((await t.get(ref(db, before(w), L))).data() || {}).hit);
      const mine = ((ms.data() || {}).n || 0) + n;
      t.set(r, add(b, uid, String(name || 'ছাত্র').slice(0, 30), n, mine));
      t.set(m, { n: mine, uid, at: Date.now() });
    });
  } catch (e) { /* not counted, no harm */ }
  // the same right answers are the month's league points
  await league.add(db, uid, name, L, n);
}

async function face(db, uid, w, L, g) {
  const b = (await ref(db, w, L).get()).data() || fresh(w, L, ((await ref(db, before(w), L).get()).data() || {}).hit);
  const mine = ((await mineRef(db, w, L, uid).get()).data() || {}).n || 0;
  const id = `${w}_${L}`;
  const got = ((g && g.bossGot) || []).includes(id);
  return {
    id, week: w, name: b.name, bn: b.bn, hp: b.hp, hit: Math.min(b.hit, b.hp), down: !!b.downAt, mine, need: NEED, got,
    canClaim: !!b.downAt && mine >= NEED && !got, top: (b.top || []).map((x) => ({ name: x.name, n: x.n, me: x.uid === uid })),
  };
}
// the current boss and last week's (a fallen one can still pay its prize)
async function view(db, uid, level, gems, cfg) {
  const L = lv(level);
  const { g } = await gems.update(db, uid, cfg);
  const w = week();
  const ends = Date.parse(`${w}T00:00:00Z`) + 7 * 86400000 - 6 * 3600000; // Saturday 00:00 in Bangladesh
  return { cur: { ...(await face(db, uid, w, L, g)), endsAt: ends }, last: await face(db, uid, before(w), L, g), prize: PRIZE };
}
async function claim(db, uid, level, gems, cfg) {
  const L = lv(level);
  const ids = [];
  for (const w of [week(), before(week())]) {
    const b = (await ref(db, w, L).get()).data();
    const mine = ((await mineRef(db, w, L, uid).get()).data() || {}).n || 0;
    if (b && b.downAt && mine >= NEED) ids.push(`${w}_${L}`);
  }
  let paid = 0;
  await gems.update(db, uid, cfg, (g) => {
    g.bossGot = g.bossGot || [];
    for (const id of ids) {
      if (g.bossGot.includes(id)) continue;
      g.bossGot = [id, ...g.bossGot].slice(0, 12);
      chars.shard(g, PRIZE.shard); chars.star(g, PRIZE.star);
      if (cfg.onGems) { g.spent -= PRIZE.gems; g.log = [{ at: Date.now(), amount: PRIZE.gems, what: 'WORLD BOSS জয়ের পুরস্কার' }, ...(g.log || [])].slice(0, 30); }
      paid += 1;
    }
    return paid > 0;
  });
  return { paid, ...(await view(db, uid, L, gems, cfg)) };
}

exports.bossRules = { hit, view, claim, fresh, add, NEED, PRIZE, MIN_HP };
