// node functions/revenge.test.js — the revenge round's list: no doubles, newest kept, ready the next day
const assert = require('assert');
const xp = require('./xp');
const { revengeRules: R } = require('./revenge');

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok', name); };

t('the same question twice is kept once, with the newer time', () => {
  const l = R.merge([{ k: 'a', q: '1', at: 1 }], [{ k: 'a', q: '1' }, { k: 'a', q: '2' }], 50);
  assert.strictEqual(l.length, 2);
  assert.strictEqual(l.find((x) => x.q === '1').at, 50);
});
t('at most 40, the newest kept', () => {
  let l = [];
  for (let i = 0; i < 50; i += 1) l = R.merge(l, [{ k: 'a', q: String(i) }], i);
  assert.strictEqual(l.length, R.KEEP);
  assert.strictEqual(l[0].q, '10');
});
t('only questions from an earlier day are ready', () => {
  const now = Date.now();
  const today = xp.dayOf(now);
  const l = [{ k: 'a', q: '1', at: now }, { k: 'a', q: '2', at: now - 2 * 86400000 }];
  assert.deepStrictEqual(R.ready(l, today).map((x) => x.q), ['2']);
});
console.log(`revenge: ${n} passed`);
