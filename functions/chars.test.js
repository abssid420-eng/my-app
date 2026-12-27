// node functions/chars.test.js — characters: levels, bonus and hints, as the owner described them
const assert = require('assert');
const { charRules: C } = require('./chars');

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok', name); };
const full = (lvl, more = {}) => ({ st: 4, lvl, xp: 0, ...more });

t('hints: max 2 → 1 at level 10, 2 at level 20 (per 100 questions)', () => {
  const c = C.clean({ hintMax: 2 });
  assert.strictEqual(C.per100(c, full(9)), 0);
  assert.strictEqual(C.per100(c, full(10)), 1);
  assert.strictEqual(C.per100(c, full(20)), 2);
});
t('hints: max 4 → 1 at level 5, 2 at 10, 4 at 20', () => {
  const c = C.clean({ hintMax: 4 });
  assert.deepStrictEqual([5, 10, 20].map((l) => C.per100(c, full(l))), [1, 2, 4]);
});
t('a shorter game gets its share, at least one', () => {
  const c = C.clean({ hintMax: 4 });
  assert.strictEqual(C.hintsFor(c, full(20), 100), 4);
  assert.strictEqual(C.hintsFor(c, full(20), 50), 2);
  assert.strictEqual(C.hintsFor(c, full(5), 20), 1);
  assert.strictEqual(C.hintsFor(c, full(4), 100), 0);
});
t('bonus: 1% a level → 20% at 20; 2% a level → 40%; awakening adds 5', () => {
  assert.strictEqual(C.bonusPct(C.clean({ bonusPer: 1 }), full(20)), 20);
  assert.strictEqual(C.bonusPct(C.clean({ bonusPer: 2 }), full(7)), 14);
  assert.strictEqual(C.bonusPct(C.clean({ bonusPer: 1 }), full(20, { awake: true })), 25);
});
t('levels: XP grows a level only up to what the bought stages allow', () => {
  const s = { st: 1, lvl: 1, xp: 0 };
  C.grow(s, 100000);
  assert.strictEqual(s.lvl, 5); // the face alone: up to level 5
  s.st = 2;
  C.grow(s, 0);
  assert.strictEqual(s.lvl, 10); // the waiting XP lifts it at once
  s.st = 4;
  C.grow(s, 100000);
  assert.strictEqual(s.lvl, 20);
});
t('skills: from the body on; sharp gives one more hint', () => {
  const c = C.clean({ skill: 'sharp', hintMax: 0 });
  assert.strictEqual(C.skillOf(c, { st: 1, lvl: 1 }), '');
  assert.strictEqual(C.skillOf(c, { st: 2, lvl: 5 }), 'sharp');
  assert.strictEqual(C.hintsFor(c, { st: 2, lvl: 5 }, 20), 1);
});
t('weekly missions pay their XP once', () => {
  const g = {};
  assert.strictEqual(C.count(g, 'room') + C.count(g, 'room'), 0);
  assert.strictEqual(C.count(g, 'room'), 60);
  assert.strictEqual(C.count(g, 'room'), 0);
});
console.log(`chars: ${n} passed`);
