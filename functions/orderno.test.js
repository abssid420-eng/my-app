// node functions/orderno.test.js — the order number: prefix from the products, one count per prefix, given once
const assert = require('assert');
const { prefixOf, numberOrder } = require('./orderno');

const t = (ids) => prefixOf(ids.map((id) => ({ id })));
for (const [ids, want] of [[['hm1-bv'], 'BV1'], [['hm2-sol-bv'], 'BV2'], [['set-main-bv'], 'BV3'], [['set-all-ev', 'cpl-hm12'], 'EV3'],
  [['set-hm1-ev', 'cpl-hm1'], 'EV1'], [['crs-hm2'], 'CR2'], [['crs-hm1', 'crs-hm2'], 'CR3'], [['hm1-bv', 'hm2-bv'], 'BV3'], [['gift-hm1-bv', 'hm2-ev'], 'EV2'], [['ssc-phy'], '']]) {
  assert.strictEqual(t(ids), want, ids.join('+'));
}

// a pretend database with transactions
const mem = {};
const ref = (p) => ({ p });
const db = {
  doc: (p) => ref(p),
  runTransaction: async (fn) => fn({
    get: async (r) => ({ data: () => (mem[r.p] ? { ...mem[r.p] } : undefined) }),
    set: (r, d, o) => { mem[r.p] = o && o.merge ? { ...(mem[r.p] || {}), ...d } : d; },
    update: (r, d) => { mem[r.p] = { ...mem[r.p], ...d }; },
  }),
};
(async () => {
  mem['guestOrders/a'] = { items: [{ id: 'hm1-bv' }] };
  mem['guestOrders/b'] = { items: [{ id: 'set-hm1-bv' }] };
  mem['guestOrders/c'] = { items: [{ id: 'set-main-bv' }] };
  mem['guestOrders/d'] = { items: [{ id: 'ssc-phy' }] };
  assert.strictEqual(await numberOrder(db, ref('guestOrders/a')), 'BV100001');
  assert.strictEqual(await numberOrder(db, ref('guestOrders/b')), 'BV100002');
  assert.strictEqual(await numberOrder(db, ref('guestOrders/c')), 'BV300001');
  assert.strictEqual(await numberOrder(db, ref('guestOrders/a')), 'BV100001', 'a second run keeps the number');
  assert.strictEqual(await numberOrder(db, ref('guestOrders/d')), '', 'no number for other products');
  assert.strictEqual(mem['counters/orderNo'].BV1, 2);
  console.log('ok   order numbers');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
