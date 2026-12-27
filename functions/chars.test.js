// node functions/chars.test.js — characters: levels, gear, bonus and hints, as the owner described them
const assert = require('assert');
const { charRules: C } = require('./chars');

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok', name); };
const at = (lvl, gear = {}) => ({ lvl, gear });

t('hints: max 2 → 1 at level 10, 2 at level 20 (+1 for the awakening)', () => {
  const c = C.clean({ hintMax: 2 });
  assert.strictEqual(C.per100(c, at(9)), 0);
  assert.strictEqual(C.per100(c, at(10)), 1);
  assert.strictEqual(C.per100(c, at(19)), 1);
  assert.strictEqual(C.per100(c, at(20)), 3);
});
t('hints: max 4 → 1 at level 5, 2 at 10, 3 at 15; a base of 1 from level 1', () => {
  const c = C.clean({ hintMax: 4 });
  assert.deepStrictEqual([5, 10, 15].map((l) => C.per100(c, at(l))), [1, 2, 3]);
  assert.strictEqual(C.per100(C.clean({ hintMax: 2, hintBase: 1 }), at(1)), 1);
});
t('glasses add a hint at gear levels 3, 6 and 9', () => {
  const c = C.clean({ hintMax: 0 });
  assert.deepStrictEqual([2, 3, 6, 9].map((g) => C.per100(c, at(8, { glass: g }))), [0, 1, 2, 3]);
});
t('a game shares the hints by its length, at least one when any', () => {
  const c = C.clean({ hintMax: 4 });
  assert.strictEqual(C.kit(c, at(10), 100).hints, 2);
  assert.strictEqual(C.kit(c, at(10), 20).hints, 1);
  assert.strictEqual(C.kit(c, at(4), 20).hints, 0);
});
t('bonus: 1% a level → 20% at 20 (+5 awakened); 2% a level; boots add 1% a level', () => {
  assert.strictEqual(C.bonusPct(C.clean({ bonusPer: 1 }), at(19)), 19);
  assert.strictEqual(C.bonusPct(C.clean({ bonusPer: 1 }), at(20)), 25);
  assert.strictEqual(C.bonusPct(C.clean({ bonusPer: 2 }), at(7, { boots: 3 })), 17);
});
t('skills open at levels 5 and 10; super mode at 15', () => {
  const c = C.clean({ skill1: 'time', skill2: 'shield' });
  assert.deepStrictEqual(C.kit(c, at(4), 20).skills, []);
  assert.deepStrictEqual(C.kit(c, at(5), 20).skills, ['time']);
  const k = C.kit(c, at(15, { armor: 6 }), 20);
  assert.deepStrictEqual(k.skills, ['time', 'shield']);
  assert.strictEqual(k.shields, 3); // armour 6 → 2, the shield skill → 1
  assert.strictEqual(k.superOn, true);
  assert.strictEqual(k.hold, 30000);
});
t('gear rises to half the character level, star shards at gear levels 3, 6 and 9', () => {
  assert.strictEqual(C.gearCap(7), 3);
  assert.strictEqual(C.gearCap(20), 10);
  assert.deepStrictEqual(C.gearCost(2), { shard: 45, gems: 30, star: 1 });
  assert.strictEqual(C.gearCost(3).star, 0);
});
t('level prices by rarity: the rare one is Gemini\'s 4,960 after the unlock', () => {
  assert.strictEqual(C.costs('rare').reduce((a, x) => a + x, 0), 4960);
  assert.ok(C.costs('common')[0] < C.costs('rare')[0] && C.costs('rare')[18] < C.costs('legend')[18]);
});
t('study gems become knowledge shards, one for two', () => {
  const g = {};
  C.study(g, 3); C.study(g, 3);
  assert.strictEqual(g.shard, 3);
});
t('weekly missions pay their star shards once', () => {
  const g = {};
  C.count(g, 'room'); C.count(g, 'room');
  assert.strictEqual(g.star || 0, 0);
  C.count(g, 'room');
  assert.strictEqual(g.star, 3);
  C.count(g, 'room');
  assert.strictEqual(g.star, 3);
});
t('power 4: four times Pir — bonus, hints, forgiven mistakes and time', () => {
  const pir = C.clean({ bonusPer: 1, hintMax: 4, skill1: 'time', skill2: 'sharp' });
  const abs = C.clean({ bonusPer: 1, hintMax: 4, skill1: 'time', skill2: 'sharp', power: 4 });
  const s = at(20, { armor: 6, boots: 2, glass: 3 });
  assert.strictEqual(C.bonusPct(abs, s), 4 * C.bonusPct(pir, s));
  assert.strictEqual(C.per100(abs, s), 4 * C.per100(pir, s));
  const kp = C.kit(pir, s, 100); const ka = C.kit(abs, s, 100);
  assert.strictEqual(ka.shields, 4 * kp.shields);
  assert.strictEqual(ka.hold, 4 * kp.hold);
  assert.ok(ka.hints >= 4 * kp.hints - 3);
});
console.log(`chars: ${n} passed`);
