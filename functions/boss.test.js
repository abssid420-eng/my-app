// node functions/boss.test.js — the week's world boss, its HP and the character's subject bonus
const assert = require('assert');
const { bossRules: B } = require('./boss');
const { charRules: C } = require('./chars');

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok', name); };

t('HP: at least 300; else last week + 10%, to the next hundred', () => {
  assert.strictEqual(B.fresh('2026-12-26', 'hsc', 0).hp, 300);
  assert.strictEqual(B.fresh('2026-12-26', 'hsc', 1000).hp, 1100);
  assert.strictEqual(B.fresh('2026-12-26', 'hsc', 1234).hp, 1400);
});
t('a name every week, the same for both levels', () => {
  const a = B.fresh('2026-12-26', 'hsc', 0);
  const b = B.fresh('2026-12-26', 'ssc', 0);
  const c = B.fresh('2027-01-02', 'hsc', 0);
  assert.strictEqual(a.name, b.name);
  assert.notStrictEqual(a.name, c.name);
});
t('hits add up, the board keeps the best ten, the boss falls once', () => {
  const b = B.fresh('2026-12-26', 'hsc', 0);
  for (let i = 0; i < 12; i += 1) B.add(b, `u${i}`, `n${i}`, 20, 20 + i);
  assert.strictEqual(b.hit, 240);
  assert.strictEqual(b.top.length, 10);
  assert.strictEqual(b.top[0].uid, 'u11');
  assert.strictEqual(b.downAt, 0);
  B.add(b, 'u0', 'n0', 70, 90);
  assert.ok(b.downAt > 0);
  const at = b.downAt;
  B.add(b, 'u1', 'n1', 5, 26);
  assert.strictEqual(b.downAt, at);
  assert.strictEqual(b.top.filter((x) => x.uid === 'u0').length, 1);
});
t('subject: the middle part of a chapter key', () => {
  assert.strictEqual(C.subjOf('hsc_hmath1_c01'), 'hmath1');
  assert.strictEqual(C.subjOf('hsc_hmath2_c03.board.en'), 'hmath2');
  assert.strictEqual(C.subjOf(''), '');
});
t('subject bonus: 20% × power, only for an owned character in its own subject', () => {
  const c = C.clean({ subj: ['hmath1', 'hmath2'], power: 4 });
  assert.strictEqual(C.subjPct(c, { lvl: 1 }, 'hsc_hmath1_c01'), 80);
  assert.strictEqual(C.subjPct(c, { lvl: 1 }, 'hsc_physics1_c01'), 0);
  assert.strictEqual(C.subjPct(c, { lvl: 0 }, 'hsc_hmath1_c01'), 0);
  assert.strictEqual(C.subjPct(C.clean({ subj: ['physics1'] }), { lvl: 3 }, 'hsc_physics1_c02'), 20);
  assert.deepStrictEqual(C.clean({ subj: ['ok1', 'BAD!', 7, 'hmath2'] }).subj, ['ok1', 'hmath2']);
});
console.log(`boss: ${n} passed`);
