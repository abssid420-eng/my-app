// node functions/friends.test.js — the friends' rules and the report card's place, without the database
const assert = require('assert');
const { friendRules: F } = require('./friends');
const { leagueRules: L } = require('./league');

let n = 0;
const t = (name, fn) => { fn(); n += 1; };
t('the week starts on Saturday (Bangladesh time)', () => {
  // Thu 31 Dec 2026, 10:00 in Dhaka → the week of Sat 26 Dec
  assert.strictEqual(F.weekOf(Date.parse('2026-12-31T04:00:00Z')), 'w2026-12-26');
  // Sat 2 Jan 2027, 00:30 in Dhaka (still Friday in UTC) → a new week
  assert.strictEqual(F.weekOf(Date.parse('2027-01-01T18:30:00Z')), 'w2027-01-02');
  assert.strictEqual(F.lastWeek(Date.parse('2026-12-31T04:00:00Z')), 'w2026-12-19');
});
t('a mobile number in any common shape', () => {
  assert.strictEqual(F.phoneOf('01712-345678'), '01712345678');
  assert.strictEqual(F.phoneOf('+8801712345678'), '01712345678');
  assert.strictEqual(F.phoneOf('8801712345678'), '01712345678');
  assert.strictEqual(F.phoneOf('রাকিব'), '');
  assert.strictEqual(F.phoneOf('0121234567'), '');
});
t('a name is searched the same way it is stored', () => {
  assert.strictEqual(F.norm('  Rakib   HASAN. '), 'rakib hasan');
  assert.strictEqual(F.norm('রাকিব  হাসান'), 'রাকিব হাসান');
});
t('a request: friends at once if the other asked first; blocked, full', () => {
  const me = F.blankFr(); const them = F.blankFr();
  assert.strictEqual(F.ask(me, them, 'a', 'b'), 'ask');
  assert.strictEqual(F.ask(F.blankFr({ inn: { b: {} } }), them, 'a', 'b'), 'accept');
  assert.strictEqual(F.ask(F.blankFr({ out: { b: 1 } }), them, 'a', 'b'), 'sent');
  assert.strictEqual(F.ask(me, F.blankFr({ blk: { a: 1 } }), 'a', 'b'), 'blocked');
  const full = F.blankFr({ f: Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`u${i}`, {}])) });
  assert.strictEqual(F.ask(full, them, 'a', 'b'), 'full');
});
t('mutual friends', () => {
  assert.strictEqual(F.mutual({ x: 1, y: 1, z: 1 }, { y: 1, z: 1, q: 1 }), 2);
});
t('the friends\' board: most RP first', () => {
  assert.deepStrictEqual(F.board([{ name: 'ক', n: 5 }, { name: 'খ', n: 9 }, { name: 'গ', n: 5 }]).map((x) => x.name), ['খ', 'ক', 'গ']);
});
t('a place in the country from the 20-RP steps', () => {
  // 3 students at 100+ RP, 4 at 40-59, me at 45 → 3 ahead + half of my step (2) = 5th of 9
  const hist = { 5: 2, 6: 1, 2: 4, 0: 2 };
  assert.deepStrictEqual(L.placeOf(hist, 45), { place: 5, total: 9 });
  assert.deepStrictEqual(L.placeOf({ 0: 1 }, 3), { place: 1, total: 1 });
});
console.log(`friends: ${n} passed`);
