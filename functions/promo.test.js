// node functions/promo.test.js — influencer partners with a pretend database
const assert = require('assert');
const { promoRules: P } = require('./promo');

const mem = {}; let n = 0;
const snap = (p) => ({ id: p.split('/').pop(), exists: !!mem[p], data: () => (mem[p] ? JSON.parse(JSON.stringify(mem[p])) : undefined) });
const ref = (p) => ({ path: p, get: async () => snap(p) });
const query = (c, f = () => true) => ({ get: async () => ({ docs: Object.keys(mem).filter((k) => k.startsWith(`${c}/`) && f(mem[k])).map(snap) }) });
const db = {
  doc: ref, collection: (c) => ({ doc: () => ref(`${c}/auto${++n}`), where: (k, _o, v) => query(c, (d) => d[k] === v), ...query(c) }),
  runTransaction: async (fn) => fn({ get: async (r) => snap(r.path), set: (r, d, o) => { mem[r.path] = o && o.merge ? { ...(mem[r.path] || {}), ...d } : d; }, update: (r, d) => { mem[r.path] = { ...mem[r.path], ...d }; } }),
};
const call = (uid, d) => P.handle(db, uid, d);
const fails = (p, re) => assert.rejects(p, (e) => re.test(e.message) || assert.fail(e.message));
const order = (id, o) => { mem[`guestOrders/${id}`] = { name: 'Md. Rakib Hasan', phone: '01811111111', district: 'ঢাকা', title: 'HM', coupon: 'SAKIB', discount: 0, status: 'new', items: [{ id: 'set-main-bv', qty: 1, price: 1499 }], createdAt: Date.now(), ...o }; };

(async () => {
  Object.assign(mem, { 'admins/boss': { role: 'owner' }, 'admins/teach': { role: 'teacher', perms: ['tickets'] }, 'phones/01711111111': { uid: 'inf001' }, 'phones/01722222222': { uid: 'inf002' }, 'coupons/OLD10': { kind: 'pct', value: 10 } });
  const f = { phone: '০১৭১১-১১১১১১', name: 'সাকিব', page: 'https://youtube.com/@s', code: 'sakib', pct: 8, advance: 300, videosDue: 3, kind: 'pct', value: 0, gift: 'স্টিকার', active: true };
  // who may do what
  await fails(call('inf001', { do: 'promoSave', data: f }), /অনুমতি/);
  await fails(call('teach', { do: 'promoAll' }), /অনুমতি/);
  await fails(call('inf002', { do: 'promoMine', uid: 'inf001' }), /অনুমতি/);
  assert.deepStrictEqual(await call('inf001', { do: 'promoMine' }), { ok: false });
  // making one
  await fails(call('boss', { do: 'promoSave', data: { ...f, phone: '01799999999' } }), /অ্যাকাউন্ট নেই/);
  await fails(call('boss', { do: 'promoSave', data: { ...f, code: 'OLD10' } }), /অন্য কাজে/);
  await fails(call('boss', { do: 'promoSave', data: { ...f, code: 'R123456' } }), /কোড/);
  await call('boss', { do: 'promoSave', data: { ...f } });
  assert.strictEqual(mem['coupons/SAKIB'].inf, 'inf001'); assert.strictEqual(mem['coupons/SAKIB'].pgift, 'স্টিকার');
  await fails(call('boss', { do: 'promoSave', data: { ...f, code: 'TWO' } }), /আগেই যোগ/);
  await fails(call('boss', { do: 'promoSave', data: { ...f, phone: '01722222222' } }), /অন্য কাজে/);
  // orders: 8% of the books, nothing before delivery, own purchase and other products left out
  order('a', {}); order('own', { phone: '01711111111' }); order('other', { items: [{ id: 'physics', qty: 1, price: 500 }] });
  order('mix', { status: 'delivered', items: [{ id: 'set-all-bv', qty: 1, price: 2499 }, { id: 'cpl-hm12', qty: 1, price: 999 }] });
  order('ret', { status: 'returned' });
  let b = await call('inf001', { do: 'promoMine' });
  assert.deepStrictEqual([b.orders, b.way, b.done, b.lost], [3, 1, 1, 1]);
  assert.deepStrictEqual([b.coming, b.earned, b.adjusted, b.advLeft, b.due], [119, 199, 199, 101, 0]);
  assert.ok(b.rows.every((r) => r.who === 'Rakib') && !JSON.stringify(b).includes('0181111'), 'first name only, no phone');
  // delivered later: the advance is settled first, the rest is due; then paid
  mem['guestOrders/a'].status = 'delivered';
  order('disc', { status: 'delivered', discount: 100 }); // 8% of 1399
  b = await call('inf001', { do: 'promoMine' });
  assert.deepStrictEqual([b.earned, b.adjusted, b.due], [429, 300, 129]);
  await fails(call('inf001', { do: 'promoPay', amt: 129 }), /অনুমতি/);
  await call('boss', { do: 'promoPay', uid: 'inf001', amt: 100, note: 'বিকাশ' });
  b = await call('inf001', { do: 'promoMine' }); assert.deepStrictEqual([b.paid, b.due], [100, 29]);
  await call('boss', { do: 'promoPayDel', uid: 'inf001', id: b.pays[0].id });
  assert.strictEqual((await call('inf001', { do: 'promoMine' })).due, 129);
  // a parcel that comes back leaves the income
  mem['guestOrders/disc'].status = 'returned';
  assert.strictEqual((await call('inf001', { do: 'promoMine' })).earned, 318);
  // a new rate counts for new orders only; the code cannot change; the course counts when agreed
  await fails(call('boss', { do: 'promoSave', uid: 'inf001', data: { ...f, code: 'NEWCODE' } }), /বদলানো যায় না/);
  await call('boss', { do: 'promoSave', uid: 'inf001', data: { ...f, code: 'SAKIB', pct: 20, value: 5 } });
  assert.strictEqual((await call('inf001', { do: 'promoMine' })).earned, 318);
  order('late', { status: 'delivered', createdAt: Date.now() + 5000 });
  assert.strictEqual((await call('inf001', { do: 'promoMine' })).earned, 318 + 299);
  await call('boss', { do: 'promoSave', uid: 'inf001', data: { ...f, code: 'SAKIB', pct: 20, course: true } });
  assert.strictEqual((await call('inf001', { do: 'promoMine' })).earned, 119 + 279 + 299);
  // videos
  await fails(call('inf001', { do: 'promoVideo', url: 'javascript:alert(1)' }), /লিংক/);
  await call('inf001', { do: 'promoVideo', url: 'https://youtu.be/x', title: 'এক' });
  await fails(call('inf001', { do: 'promoVideo', url: 'https://youtu.be/x' }), /আগেই/);
  b = await call('inf001', { do: 'promoMine' }); assert.strictEqual(b.videos.length, 1);
  await call('inf001', { do: 'promoVideo', remove: b.videos[0].id });
  const all = await call('boss', { do: 'promoAll' }); assert.ok(all.list.length === 1 && !all.list[0].rows && all.list[0].phone === '01711111111');
  assert.strictEqual(P.firstName('মোঃ আরিফ হোসেন'), 'আরিফ'); assert.strictEqual(P.firstName(''), 'শিক্ষার্থী');
  console.log('promo: all ok');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
