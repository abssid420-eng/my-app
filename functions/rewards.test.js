// node functions/rewards.test.js — no decimals, no rank below getting more, both rewards, never over budget
const { calculateWeeklyRewards, shareBoard, config } = require('./rewards');

let failed = 0;
const check = (name, ok) => { if (!ok) { failed += 1; console.log('FAIL', name); } };
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const make = (n, passShare = 0.6) => Array.from({ length: n }, (_, i) => ({ uid: `u${i}`, level: i % 3 ? 'hsc' : 'ssc', n: 25, score: rnd() < passShare ? 15 + Math.floor(rnd() * 11) : Math.floor(rnd() * 15), mcq: 101 + Math.floor(rnd() * 1400), took: 100 + Math.floor(rnd() * 1000) }));

for (const n of [1, 3, 10, 57, 100, 201, 1000, 1100, 5000]) {
  const r = calculateWeeklyRewards(make(n));
  const boards = [r.universal, ...Object.values(r.classes)];
  check(`${n} integers`, boards.every((b) => b.every((x) => Number.isInteger(x.reward) && x.reward >= 0)));
  check(`${n} no inversion`, boards.every((b) => b.every((x, i) => !i || b[i - 1].reward >= x.reward)));
  check(`${n} within budget`, r.spent <= r.budget);
  const byUid = new Map(r.players.map((p) => [p.uid, p]));
  check(`${n} only 60% and above`, Object.keys(r.totals).every((u) => byUid.get(u).score >= 15));
  const both = Object.values(r.totals).filter((t) => t.universal && t.class);
  check(`${n} both rewards add up`, both.every((t) => t.total === t.universal + t.class));
  console.log(`N=${n}: budget ${r.budget}, shared ${r.spent}, universal winners ${r.universal.length} (1st ${r.universal[0] ? r.universal[0].reward : 0}, last ${r.universal.length ? r.universal[r.universal.length - 1].reward : 0}), in both boards ${both.length}`);
}
check('nobody passes: nothing is given', calculateWeeklyRewards(make(50, 0)).spent === 0);
check('one winner takes the board pool', shareBoard([{ uid: 'x', n: 25, score: 25, mcq: 200, took: 1, point: 1 }], 30, config()).reduce((a, x) => a + x.reward, 0) === 30);
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
