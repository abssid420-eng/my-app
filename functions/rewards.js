// The weekly exam's leaderboard points and the sharing out of the reward points. Pure arithmetic (no
// database), so it can be tried with any number of students: node functions/rewards.test.js
const DEFAULTS = {
  budget: 5, // points (taka worth) added to the pot for each student who sat the exam
  pointsPerTaka: 1,
  universalPct: 60, // the rest goes to the class boards
  minAccuracy: 60, // % needed in the exam to be rewarded
  minMcq: 100, // MCQ practised: more than this may sit, at least this is rewarded
  size: 25, // questions in the paper (one minute each)
  weights: { r1: 18, r2: 12, r3: 8, top10: 17, a: 14, b: 11, c: 8, d: 7, e: 5 },
};

function config(saved) {
  const c = { ...DEFAULTS, ...(saved || {}), weights: { ...DEFAULTS.weights, ...((saved || {}).weights || {}) } };
  const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
  c.budget = num(c.budget, 0, 1000, 5);
  c.pointsPerTaka = num(c.pointsPerTaka, 0, 100, 1);
  c.universalPct = num(c.universalPct, 0, 100, 60);
  c.minAccuracy = num(c.minAccuracy, 0, 100, 60);
  c.minMcq = Math.round(num(c.minMcq, 0, 5000, 100));
  c.size = Math.round(num(c.size, 10, 60, 25));
  return c;
}

const point = (score, mcq) => Number((score * Math.cbrt(Math.max(0, mcq))).toFixed(1));
// highest point first; equal points: who finished sooner
const order = (list) => [...list].sort((x, y) => y.point - x.point || x.took - y.took || String(x.uid).localeCompare(String(y.uid)));
const eligible = (p, c) => p.n > 0 && (p.score / p.n) * 100 >= c.minAccuracy && p.mcq >= c.minMcq;

// shares one board's pool: returns [{ uid, rank, reward }] for the winners
function shareBoard(players, pool, c) {
  const total = Math.floor(pool);
  const m = players.length;
  const ok = order(players.filter((p) => eligible(p, c)));
  const slots = Math.min(ok.length, Math.max(1, Math.ceil(m * 0.05)));
  if (!slots || total <= 0) return [];
  const w = c.weights;
  const cut = (pct) => Math.ceil((pct / 100) * m);
  const tierOf = (rank) => (rank <= cut(1) ? 'a' : rank <= cut(2) ? 'b' : rank <= cut(3) ? 'c' : rank <= cut(4) ? 'd' : 'e');
  const inTier = {};
  for (let rank = 11; rank <= slots; rank += 1) inTier[tierOf(rank)] = (inTier[tierOf(rank)] || 0) + 1;
  const raw = [];
  for (let rank = 1; rank <= slots; rank += 1) {
    if (rank <= 3) raw.push(w[`r${rank}`]);
    else if (rank <= 10) raw.push(w.top10 / 7);
    else raw.push(w[tierOf(rank)] / inTier[tierOf(rank)]);
  }
  // only the places that have a winner count, so the whole pool is shared
  const sum = raw.reduce((a, x) => a + x, 0);
  if (!(sum > 0)) return [];
  // a lower place may never get more: neighbouring places that would, share their total equally
  const blocks = [];
  for (const x of raw) {
    let block = { sum: x, n: 1 };
    while (blocks.length && blocks[blocks.length - 1].sum / blocks[blocks.length - 1].n < block.sum / block.n) {
      const prev = blocks.pop();
      block = { sum: prev.sum + block.sum, n: prev.n + block.n };
    }
    blocks.push(block);
  }
  const shares = blocks.flatMap((b) => Array(b.n).fill((b.sum / b.n / sum) * total));
  const rewards = shares.map((x) => Math.floor(x + 1e-9));
  let left = total - rewards.reduce((a, x) => a + x, 0);
  for (let i = 0; left > 0; i = (i + 1) % rewards.length, left -= 1) rewards[i] += 1;
  return ok.slice(0, slots).map((p, i) => ({ uid: p.uid, rank: i + 1, reward: rewards[i] }));
}

// participants: [{ uid, level, score, n, mcq, took, name }]
function calculateWeeklyRewards(participants, saved) {
  const c = config(saved);
  const all = participants.map((p) => ({ ...p, point: point(p.score, p.mcq) }));
  const budget = Math.floor(all.length * c.budget * c.pointsPerTaka);
  const universalPool = Math.floor((budget * c.universalPct) / 100);
  const classTotal = budget - universalPool;
  const levels = [...new Set(all.map((p) => p.level))];
  const classPools = Object.fromEntries(levels.map((l) => [l, Math.floor((classTotal * all.filter((p) => p.level === l).length) / all.length)]));
  const universal = shareBoard(all, universalPool, c);
  const classes = Object.fromEntries(levels.map((l) => [l, shareBoard(all.filter((p) => p.level === l), classPools[l], c)]));
  const totals = {};
  const add = (list, key) => list.forEach((x) => { totals[x.uid] = totals[x.uid] || { universal: 0, class: 0, total: 0 }; totals[x.uid][key] += x.reward; totals[x.uid].total += x.reward; });
  add(universal, 'universal');
  Object.values(classes).forEach((list) => add(list, 'class'));
  return { config: c, budget, universalPool, classPools, universal, classes, totals, spent: Object.values(totals).reduce((a, x) => a + x.total, 0), players: order(all) };
}

module.exports = { DEFAULTS, config, point, order, eligible, shareBoard, calculateWeeklyRewards };
