// node functions/room.test.js — the squad room's rules without the database
const assert = require('assert');
const { roomRules: R } = require('./room');

const make = (nq, a, b) => {
  const players = {};
  for (const u of a) players[u] = { name: u, team: 'A' };
  for (const u of b) players[u] = { name: u, team: 'B' };
  const qs = Array.from({ length: nq }, (_, i) => ({ id: `q${i}`, stem: `Q${i}`, opts: ['a', 'b', 'c', 'd'], ans: 1 }));
  return { nq, players, qs, st: { A: qs.map(() => ({ s: 0 })), B: qs.map(() => ({ s: 0 })) } };
};
let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok', name); };

t('a dealt question is held by one player only', () => {
  const r = make(3, ['a1', 'a2'], ['b1']);
  const i = R.deal(r, 'a1', 0, () => 0);
  const j = R.deal(r, 'a2', 0, () => 0);
  assert.notStrictEqual(i, j);
  assert.strictEqual(R.deal(r, 'a1', 0), i); // asking again gives the same one
});
t('an answered question goes to nobody else of the team, the other team still has it', () => {
  const r = make(2, ['a1', 'a2'], ['b1']);
  const i = R.deal(r, 'a1', 0, () => 0);
  R.answer(r, 'a1', i, 1, 1);
  const j = R.deal(r, 'a2', 2, () => 0);
  assert.notStrictEqual(j, i);
  assert.strictEqual(R.deal(r, 'a2', 2), j);
  assert.strictEqual(r.st.B[i].s, 0);
});
t('a skipped question may go to a teammate, and comes back to the skipper when nothing else is left', () => {
  const r = make(1, ['a1', 'a2'], ['b1']);
  assert.strictEqual(R.deal(r, 'a1', 0), 0);
  R.skip(r, 'a1', 0);
  assert.strictEqual(R.deal(r, 'a2', 0), 0); // the teammate gets it
  R.skip(r, 'a2', 0);
  assert.strictEqual(R.deal(r, 'a1', 0), 0); // all skipped: a new round
});
t('a question held too long goes back', () => {
  const r = make(1, ['a1', 'a2'], ['b1']);
  R.deal(r, 'a1', 0);
  R.release(r, R.HOLD + 1);
  assert.strictEqual(R.deal(r, 'a2', R.HOLD + 2), 0);
});
t('only the holder can answer, and only once', () => {
  const r = make(2, ['a1', 'a2'], ['b1']);
  const i = R.deal(r, 'a1', 0, () => 0);
  assert.strictEqual(R.answer(r, 'a2', i, 1, 1), null);
  assert.ok(R.answer(r, 'a1', i, 1, 1).ok);
  assert.strictEqual(R.answer(r, 'a1', i, 1, 2), null);
});
t('gems: the owner\'s example, 4 against 4 with 100 questions', () => {
  const r = make(100, ['a1', 'a2', 'a3', 'a4'], ['b1', 'b2', 'b3', 'b4']);
  // the pool is Orbit's, 1 gem a player a question (nobody pays to play, 2026-12-28)
  // question 1: both teams right → 4 + 4; question 2: only B right → all 8 to B; question 3: nobody → nobody gets it
  Object.assign(r.st.A[0], { s: 2, by: 'a1', ok: true }); Object.assign(r.st.B[0], { s: 2, by: 'b2', ok: true });
  Object.assign(r.st.A[1], { s: 2, by: 'a1', ok: false }); Object.assign(r.st.B[1], { s: 2, by: 'b3', ok: true });
  const sc = R.score(r);
  assert.deepStrictEqual(sc.rows[0].give, { a1: 4, b2: 4 });
  assert.deepStrictEqual(sc.rows[1].give, { b3: 8 });
  assert.strictEqual(Object.values(sc.rows[2].give).reduce((a, x) => a + x, 0), 0);
  // only the right answers pay: 8 + 8 here, and no stake is taken from anyone
  const all = Object.values(sc.gain).reduce((a, x) => a + x, 0);
  assert.strictEqual(all, 16);
  assert.strictEqual(sc.stake, 0);
});
t('gems: uneven teams, 2 against 3', () => {
  const r = make(1, ['a1', 'a2'], ['b1', 'b2', 'b3']);
  Object.assign(r.st.A[0], { s: 2, by: 'a2', ok: true }); Object.assign(r.st.B[0], { s: 2, by: 'b1', ok: true });
  assert.deepStrictEqual(R.score(r).rows[0].give, { a2: 2, b1: 3 });
});
t('the team with more right answers wins', () => {
  const r = make(2, ['a1'], ['b1']);
  Object.assign(r.st.A[0], { s: 2, by: 'a1', ok: true });
  assert.strictEqual(R.score(r).winner, 'A');
  assert.strictEqual(R.score(r).mvp, 'a1');
});
console.log(`room: ${n} passed`);
