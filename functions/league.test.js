// node functions/league.test.js — the monthly league: boards, colleges, the season pass, the months
const assert = require('assert');
const { leagueRules: G } = require('./league');

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok', name); };

t('a board keeps one row a student, best first, at most the limit', () => {
  let l = [];
  for (let i = 0; i < 8; i += 1) l = G.put(l, { uid: `u${i}`, n: i * 10 }, 5);
  assert.strictEqual(l.length, 5);
  assert.strictEqual(l[0].uid, 'u7');
  l = G.put(l, { uid: 'u3', n: 999 }, 5);
  assert.strictEqual(l[0].uid, 'u3');
  assert.strictEqual(l.filter((x) => x.uid === 'u3').length, 1);
});
t('one college typed two ways is one college', () => {
  assert.strictEqual(G.ckey('Dhaka College'), G.ckey(' dhaka  college. '));
  assert.notStrictEqual(G.ckey('Dhaka College'), G.ckey('Notre Dame College'));
  let c = G.addCol({}, G.ckey('Dhaka College'), 'Dhaka College', 10, true);
  c = G.addCol(c, G.ckey('dhaka college'), 'dhaka college', 5, true);
  const x = c[G.ckey('Dhaka College')];
  assert.strictEqual(x.n, 15); assert.strictEqual(x.players, 2); assert.strictEqual(x.name, 'Dhaka College');
});
t('one RP: right 2, win 10, draw 4, squad win 10, mission 10; losing takes nothing', () => {
  assert.deepStrictEqual(G.RP, { right: 2, win: 10, draw: 4, squadWin: 10, mission: 10 });
});
t('season pass: a step every 40 RP, 30 steps, prizes grow', () => {
  assert.strictEqual(G.reached(39), 0); assert.strictEqual(G.reached(40), 1); assert.strictEqual(G.reached(10000), 30);
  assert.deepStrictEqual(G.prize(1), { shard: 10, star: 0, gems: 0 });
  assert.strictEqual(G.prize(5).star, 1);
  assert.strictEqual(G.prize(30).title, true);
});
t('the month before, across a year', () => {
  assert.strictEqual(G.before('2027-01'), '2026-12');
  assert.strictEqual(G.before('2026-12'), '2026-11');
});
console.log(`league: ${n} passed`);
