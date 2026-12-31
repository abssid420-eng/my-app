// node functions/promo.test.js — influencer partners with a pretend database
const assert = require('assert');
const { promoRules: P } = require('./promo');

const mem = {}; let n = 0;
const snap = (p) => ({ id: p.split('/').pop(), exists: !!mem[p], data: () => (mem[p] ? JSON.parse(JSON.stringify(mem[p])) : undefined) });
const ref = (p) => ({ path: p, id: p.split('/').pop(), get: async () => snap(p), set: async (d, o) => { mem[p] = o && o.merge ? { ...(mem[p] || {}), ...d } : d; } });
const query = (c, f = () => true) => ({ get: async () => ({ docs: Object.keys(mem).filter((k) => k.startsWith(`${c}/`) && f(mem[k])).map(snap) }) });
const db = {
  doc: ref, collection: (c) => ({ doc: () => ref(`${c}/auto${++n}`), where: (k, op, v) => query(c, (d) => (op === '>' ? d[k] > v : d[k] === v)), ...query(c) }),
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
  assert.deepStrictEqual(await call('inf001', { do: 'promoMine' }), { ok: false, ask: null });
  // making one
  await fails(call('boss', { do: 'promoSave', data: { ...f, phone: '01799999999' } }), /অ্যাকাউন্ট নেই/);
  await fails(call('boss', { do: 'promoSave', data: { ...f, code: 'OLD10' } }), /অন্য কাজে/);
  await fails(call('boss', { do: 'promoSave', data: { ...f, code: 'R123456' } }), /কোড/);
  await call('boss', { do: 'promoSave', data: { ...f } });
  assert.strictEqual(mem['coupons/SAKIB'].inf, 'inf001'); assert.strictEqual(mem['coupons/SAKIB'].pgift, 'স্টিকার');
  await fails(call('boss', { do: 'promoSave', data: { ...f, code: 'TWO' } }), /আগেই যোগ/);
  await fails(call('boss', { do: 'promoSave', data: { ...f, phone: '01722222222' } }), /অন্য কাজে/);
  // orders: 8% of the books, nothing before delivery, own purchase left out, courses only when the deal has them
  order('a', {}); order('own', { phone: '01711111111' }); order('other', { items: [{ id: 'crs-hm1', qty: 1, price: 2999 }] });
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
  // ---- withdrawals. A second partner: 8%, no advance, a bonus of 1000 for every 3 delivered
  const D = 86400000; const old = Date.now() - 5 * D; const two = (d) => call('inf002', d);
  await fails(two({ do: 'promoMe', guide: true }), /পাওয়া যায়নি/);
  await fails(two({ do: 'promoAsk', data: { name: 'রাফি', ch: '' } }), /চ্যানেলের নাম/);
  await two({ do: 'promoAsk', data: { name: 'রাফি', ch: 'Rafi Math' } });
  await fails(two({ do: 'promoAsk', data: { name: 'রাফি', ch: 'Rafi Math' } }), /জমা/);
  // waiting: the whole dashboard is there, with a number but no code; the account can be filled in
  const PIC = 'data:image/jpeg;base64,AAAA'; const INFO = { full: 'Rafi Hasan', district: 'ঢাকা', page: 'https://fb.com/rafi', fans: 5000, ch: 'Rafi Math' };
  b = await two({ do: 'promoMine' });
  assert.deepStrictEqual([b.ok, b.pending, b.code, b.no, b.pct, b.can, b.graph.length], [true, true, '', 1002, 8, 0, 30]);
  assert.deepStrictEqual(b.check, { photo: false, info: false, acct: false, guide: false, agree: false });
  await fails(two({ do: 'promoMe', photo: 'https://x.com/a.jpg' }), /ছবি/); await fails(two({ do: 'promoMe', photo: `data:image/png;base64,${'A'.repeat(20001)}` }), /ছবি/);
  await fails(two({ do: 'promoMe', info: { ...INFO, page: 'x' } }), /লিংক/); await fails(call('boss', { do: 'promoMe', uid: 'inf002', guide: true }), /নিজে/);
  await two({ do: 'promoMe', photo: PIC }); await two({ do: 'promoMe', info: INFO });
  await fails(two({ do: 'promoOut', amt: 500 }), /পাওয়া যায়নি/); await fails(two({ do: 'promoAgree' }), /পাওয়া যায়নি/);
  mem['config/app'] = { otpOn: true, otpSignup: true };
  assert.strictEqual((await call('boss', { do: 'promoAll' })).asks[0].phone, '01722222222');
  assert.ok(Object.values(mem).some((x) => x.to === 'boss' && /আবেদন/.test(x.title)) && !Object.values(mem).some((x) => x.to === 'teach'), 'only owners are told');
  await call('boss', { do: 'promoSave', data: { phone: '01722222222', name: 'রাফি', code: 'RAFI', pct: 8, advance: 0, videosDue: 2, bonusN: 3, bonusAmt: 1000, kind: 'pct', value: 0, active: true } });
  assert.strictEqual(mem['influencerAsks/inf002'].st, 'ok');
  assert.deepStrictEqual([mem['influencers/inf002'].no, mem['influencers/inf002'].photo, mem['influencers/inf002'].info.full, mem['influencers/inf002'].ch], [1002, PIC, 'Rafi Hasan', 'Rafi Math']); // the account moved along
  const ro = (id, o) => order(id, { coupon: 'RAFI', status: 'delivered', createdAt: old, pv: 2, ...o });
  ro('r1', {}); ro('r2', {}); ro('r3', { pv: 0 }); ro('r4', { status: 'returned' });
  mem[`stats/${new Date(Date.now() + 216e5).toISOString().slice(0, 10)}`] = { c: { inf_RAFI: 40, inf_RAFI_v2: 30 } };
  b = await two({ do: 'promoMine' });
  assert.deepStrictEqual([b.earned, b.bonus.got, b.bonus.have, b.due, b.can], [357, 1000, 0, 1357, 1357]);
  assert.deepStrictEqual([b.clicks30, b.orders30, b.perVideo.length, b.perVideo[1].orders, b.perVideo[1].clicks, b.perVideo[1].amt], [40, 4, 2, 2, 30, 238]);
  assert.strictEqual(b.graph.reduce((a, x) => a + x.n, 0), 3); assert.strictEqual(b.agreed, 0);
  const bk = { m: 'bkash', name: 'Test Name', phone: '01722222222', no: '০১৭২২২২২২২২', type: 'Personal' };
  await fails(two({ do: 'promoOut', amt: 600 }), /রাজি/);
  await fails(two({ do: 'promoAgree', key: { ...b.terms, pct: 50 } }), /বদলেছে/);
  await two({ do: 'promoAgree', key: b.terms }); assert.ok((await two({ do: 'promoMine' })).agreed);
  await fails(two({ do: 'promoOut', amt: 600 }), /নম্বর দিন/);
  await fails(two({ do: 'promoAcct', acct: { ...bk, no: '123' } }), /বিকাশ/);
  await fails(two({ do: 'promoAcct', acct: { m: 'bank', name: 'Test Name', phone: '01722222222', bank: 'Test Bank', branch: 'Savar', no: '12345678', rout: '12' } }), /রাউটিং/);
  await fails(call('boss', { do: 'promoAcct', uid: 'inf002', acct: bk }), /নিজে/);
  await two({ do: 'promoAcct', acct: bk }); assert.strictEqual(mem['influencers/inf002'].acct.no, '01722222222');
  await fails(two({ do: 'promoOut', amt: 600 }), /সব ধাপ/); await two({ do: 'promoMe', guide: true }); await fails(two({ do: 'promoOut', amt: 600 }), /সব ধাপ/);
  mem['phoneOk/inf002'] = { phone: '01722222222' }; assert.ok(!Object.values((await two({ do: 'promoMine' })).check).includes(false));
  await fails(two({ do: 'promoOut', amt: 499 }), /কমপক্ষে/); await fails(two({ do: 'promoOut', amt: 1358 }), /সর্বোচ্চ/);
  await fails(call('boss', { do: 'promoOut', uid: 'inf002', amt: 600 }), /নিজে/);
  await two({ do: 'promoOut', amt: 600 }); await fails(two({ do: 'promoOut', amt: 600 }), /চলছে/);
  await fails(two({ do: 'promoAcct', acct: { ...bk, m: 'nagad' } }), /চলছে/);
  b = await two({ do: 'promoMine' }); assert.deepStrictEqual([b.due, b.can, b.reqs[0].st], [1357, 757, 'new']);
  const id = b.reqs[0].id;
  await fails(two({ do: 'promoReq', id, st: 'paid', trx: 'ABCD1234' }), /অনুমতি/);
  await call('boss', { do: 'promoReq', uid: 'inf002', id, st: 'check' }); await fails(two({ do: 'promoOutStop' }), /তুলে নেওয়া/);
  await fails(call('boss', { do: 'promoReq', uid: 'inf002', id, st: 'paid' }), /TrxID/);
  await call('boss', { do: 'promoReq', uid: 'inf002', id, st: 'paid', trx: 'ABCD1234' });
  await fails(call('boss', { do: 'promoReq', uid: 'inf002', id, st: 'paid', trx: 'ABCD1234' }), /শেষ/); // never twice
  b = await two({ do: 'promoMine' }); assert.deepStrictEqual([b.paid, b.due, b.can, b.reqs[0].trx], [600, 757, 757, 'ABCD1234']);
  // the account changes: a note and a day without withdrawals; the same one again changes nothing
  assert.strictEqual((await two({ do: 'promoAcct', acct: bk })).changed, false);
  assert.strictEqual((await two({ do: 'promoAcct', acct: { ...bk, no: '01733333333' } })).changed, true);
  await fails(two({ do: 'promoOut', amt: 600 }), /২৪ ঘণ্টা/);
  assert.ok(Object.values(mem).some((x) => x.to === 'inf002' && /নম্বর বদলেছে/.test(x.title)));
  mem['influencers/inf002'].lockUntil = 1; await two({ do: 'promoOut', amt: 600 }); await two({ do: 'promoOutStop' });
  assert.strictEqual((await two({ do: 'promoMine' })).can, 757);
  await two({ do: 'promoOut', amt: 600 }); const id2 = (await two({ do: 'promoMine' })).reqs[0].id;
  await fails(call('boss', { do: 'promoReq', uid: 'inf002', id: id2, st: 'no' }), /কেন/);
  await call('boss', { do: 'promoReq', uid: 'inf002', id: id2, st: 'no', note: 'নাম মেলেনি' }); assert.strictEqual((await two({ do: 'promoMine' })).can, 757);
  // a new bonus rule counts new orders only; changed terms ask for a new yes
  await call('boss', { do: 'promoSave', uid: 'inf002', data: { name: 'রাফি', code: 'RAFI', pct: 8, videosDue: 2, bonusN: 50, bonusAmt: 500, kind: 'pct', value: 0 } });
  b = await two({ do: 'promoMine' }); assert.deepStrictEqual([b.bonus.got, b.bonus.n, b.bonus.have, b.agreed], [1000, 50, 0, 0]);
  P.SHOW.peers = true; assert.strictEqual(b.peers, null); // off for now
  // what partners see of each other: number, photo and income; no name, no account id. Offline partners are written by the shop only
  const today = new Date(Date.now() + 216e5).toISOString().slice(0, 10);
  await fails(two({ do: 'promoOffSave', data: { name: 'করিম' } }), /অনুমতি/);
  await call('boss', { do: 'promoOffSave', data: { name: 'করিম', photo: PIC } });
  const oid = (await call('boss', { do: 'promoAll' })).off[0]; assert.strictEqual(oid.no, 1003);
  await fails(call('boss', { do: 'promoOffAdd', id: oid.id, data: { amt: 500, day: '2099-01-01' } }), /তারিখ/);
  await call('boss', { do: 'promoOffAdd', id: oid.id, data: { amt: 5000, day: '2026-12-01' } }); await call('boss', { do: 'promoOffAdd', id: oid.id, data: { amt: 700, day: today } });
  order('td', { coupon: 'RAFI', status: 'new' }); mem['influencerTop/peers'].at = 0; b = await two({ do: 'promoMine' });
  assert.deepStrictEqual(b.peers.list.map((x) => [x.no, x.today, x.total, !!x.off, x.me]), [[1003, 700, 5700, true, false], [1002, 119, 1357, false, true], ...b.peers.list.slice(2).map((x) => [x.no, x.today, x.total, !!x.off, x.me])]);
  assert.deepStrictEqual([b.peers.rank, b.peers.list[2].no], [2, 1001]); assert.ok(!/inf00|করিম|রাফি|সাকিব|name/.test(JSON.stringify(b.peers)));
  delete mem['guestOrders/td'];
  await call('boss', { do: 'promoOffDel', id: oid.id, add: mem[`influencerOffline/${oid.id}`].adds[0].id }); assert.strictEqual((await call('boss', { do: 'promoAll' })).off[0].total, 700);
  await call('boss', { do: 'promoOffDel', id: oid.id }); b = await two({ do: 'promoMine' }); assert.ok(b.peers.list.every((x) => !x.off)); P.SHOW.peers = false;
  b = await two({ do: 'promoMonth', m: new Date(old + 216e5).toISOString().slice(0, 7) }); assert.strictEqual(b.rows.length, 4);
  // the notes: new orders once, none at night, none for an unknown code; delivered; a bonus
  const noon = Date.UTC(2027, 0, 5, 6); mem['influencerTop/notes'] = { at: noon - D };
  ro('n1', { status: 'new', createdAt: noon - 100 }); ro('n2', { status: 'new', createdAt: noon - 50 }); ro('n3', { status: 'new', coupon: 'OLD10', createdAt: noon - 50 });
  assert.strictEqual(await P.newOrderNotes(db, noon - D / 2), 0); assert.strictEqual(await P.newOrderNotes(db, noon), 1); assert.strictEqual(await P.newOrderNotes(db, noon + 1), 0);
  const last = Object.values(mem).filter((x) => x.to === 'inf002').pop(); assert.ok(/২টি নতুন/.test(last.title) && /২৩৮/.test(last.body) && /2 new orders/.test(last.en.title), JSON.stringify(last));
  mem['guestOrders/n1'].status = 'delivered'; await P.deliveredNote(db, mem['guestOrders/n1']); assert.ok(/৳১১৯/.test(Object.values(mem).filter((x) => x.to === 'inf002').pop().title));
  await P.deliveredNote(db, { coupon: 'OLD10', items: [] }); await P.deliveredNote(db, {});
  // ---- an order from our own ad earns 1%, one from anywhere else 8%; ad orders bring no bonus
  mem['phones/01744444444'] = { uid: 'inf003' }; const three = (d) => call('inf003', d); const S3 = { name: 'মিম', code: 'MIM', pct: 8, adPct: 1, videosDue: 0, bonusN: 2, bonusAmt: 100, kind: 'pct', value: 0, active: true };
  await call('boss', { do: 'promoSave', data: { ...S3, phone: '01744444444' } });
  const mo = (id, o) => order(id, { coupon: 'MIM', status: 'delivered', createdAt: old, ...o });
  mo('m1', {}); mo('m2', { oad: true }); mo('m3', { oad: true, status: 'new' });
  b = await three({ do: 'promoMine' });
  assert.deepStrictEqual([b.earned, b.earnedAd, b.ordersAd, b.coming, b.bonus.have, b.bonus.got, b.orders30, b.pct, b.adPct], [119 + 14, 14, 2, 14, 1, 0, 1, 8, 1]);
  assert.ok(b.rows.filter((r) => r.ad).every((r) => r.pct === 1) && b.terms.ad === 1);
  await call('boss', { do: 'promoSave', uid: 'inf003', data: { ...S3, adPct: 3 } }); assert.strictEqual((await three({ do: 'promoMine' })).earned, 133); // older orders keep 1%
  mo('m4', { oad: true, createdAt: Date.now() + 5000 }); assert.strictEqual((await three({ do: 'promoMine' })).earned, 133 + 44);
  assert.deepStrictEqual(P.ratesAt({ rates: [{ at: 0, pct: 8 }] }, 5), { pct: 8, ad: 1 }); // a partner saved before this rule
  await call('boss', { do: 'promoSave', uid: 'inf003', data: { ...S3, adPct: 0 } }); assert.strictEqual((await three({ do: 'promoMine' })).adPct, 0);
  // ---- the partner's link: an order without any influencer's code (aff), any product, and a course bought in the app
  mem['phones/01755555555'] = { uid: 'inf004' }; const four = (d) => call('inf004', d);
  await call('boss', { do: 'promoSave', data: { name: 'তাহা', code: 'TAHA', pct: 8, adPct: 1, phone: '01755555555', kind: 'pct', value: 0, active: true, course: true } });
  order('k1', { coupon: '', aff: 'TAHA', status: 'delivered', createdAt: old, items: [{ id: 'physics', qty: 1, price: 500 }] });
  order('k2', { coupon: 'OLD10', aff: 'TAHA', status: 'new', createdAt: old, discount: 150, pv: 2 }); // the shop's own coupon and the partner's link
  order('k3', { coupon: '', aff: 'TAHA', oad: true, createdAt: old });
  mem['affSales/course_med_u9'] = { uid: 'u9', name: 'রিমা আক্তার', cid: 'med', ref: 'course_med', title: 'মেডিকেল', aff: 'TAHA', by: 'code', price: 3999, createdAt: old };
  mem['affSales/course_ju_inf004'] = { uid: 'inf004', name: 'তাহা', cid: 'ju', ref: 'course_ju', title: 'JU', aff: 'TAHA', by: 'link', price: 999, createdAt: old }; // own purchase
  b = await four({ do: 'promoMine' });
  assert.deepStrictEqual([b.orders, b.earned, b.coming, b.ordersAd], [4, 40 + 319, 107 + 14, 1]);
  assert.deepStrictEqual(b.rows.map((r) => r.by).sort(), ['code', 'link', 'link', 'link']); assert.strictEqual(b.perVideo[1].orders, 1);
  await call('boss', { do: 'promoSave', uid: 'inf004', data: { name: 'তাহা', code: 'TAHA', pct: 8, adPct: 1, course: false, active: true } });
  assert.strictEqual((await four({ do: 'promoMine' })).earned, 40); // without courses in the deal
  // ---- partners buying books: 20% off the printed price from 10,000, 25% from 50,000, 30% from 1,00,000; a product may have its own three
  Object.assign(mem, { 'products/set': { title: 'Set', price: 2499, mrp: 3196, published: true, type: 'bundle' }, 'products/one': { title: 'One', price: 799, mrp: 0, published: true, type: 'book' }, 'products/crs': { title: 'C', price: 2999, published: true, type: 'course' }, 'products/off': { title: 'O', price: 500, published: false } });
  const to = { name: 'রাফি', phone: '01722222222', district: 'ঢাকা', address: 'সাভার, ঢাকা কলেজ রোড' }; const get = (items, total, who = two) => who({ do: 'promoBuy', data: { ...to, items }, total });
  await fails(get([{ id: 'set', qty: 6 }], 11994, (x) => call('nobody', x)), /অনুমোদনের পর/);
  await fails(get([{ id: 'set', qty: 3 }], 7671), /কমপক্ষে/); await fails(get([{ id: 'crs', qty: 9 }], 1), /বিক্রি হচ্ছে না/); await fails(get([{ id: 'off', qty: 90 }], 1), /বিক্রি হচ্ছে না/);
  await fails(get([{ id: 'set', qty: 6 }], 1), /বদলেছে/); await fails(get([{ id: 'set', qty: 3 }, { id: 'set', qty: 3 }], 11994), /বাছুন/); await fails(two({ do: 'promoBuy', data: { ...to, address: '', items: [{ id: 'set', qty: 6 }] }, total: 11994 }), /ঠিকানা/);
  await get([{ id: 'set', qty: 6 }], 6 * 2557); await get([{ id: 'set', qty: 20 }, { id: 'one', qty: 20 }], 20 * 2397 + 20 * 599);
  b = await two({ do: 'promoMine' }); assert.deepStrictEqual([b.buys.length, b.buy.at, b.buys.map((o) => [o.no, o.step, o.total]).sort()], [2, [10000, 50000, 100000], [[1001, 0, 15342], [1002, 1, 59920]]]);
  assert.strictEqual((await three({ do: 'promoMine' })).buys.length, 0); assert.ok(Object.values(mem).some((x) => x.to === 'boss' && /PO-1002/.test(x.title)));
  const [o1, o2] = [1001, 1002].map((k) => b.buys.find((o) => o.no === k).id); const setO = (id3, st, data) => call('boss', { do: 'promoBuySet', id: id3, st, data });
  await fails(two({ do: 'promoBuySet', id: o2, st: 'ok', data: {} }), /অনুমতি/); await fails(three({ do: 'promoBuyStop', id: o1 }), /বাতিল করা যাবে না/); await fails(setO(o2, 'sent', {}), /অবস্থা/);
  await setO(o2, 'ok', { fee: 600, special: 90 }); assert.deepStrictEqual([mem[`partnerOrders/${o2}`].special, mem[`partnerOrders/${o2}`].total], [50, 20 * 1598 + 20 * 400 + 600]); // never above 50%
  await fails(setO(o2, 'paid', {}), /TrxID/); await setO(o2, 'paid', { trx: 'TRX12345' }); await fails(setO(o2, 'no', { why: 'test' }), /অবস্থা/); await setO(o2, 'sent', { track: 'SF1' }); await setO(o2, 'done', {});
  assert.ok(/PO-1002 পৌঁছেছে/.test(Object.values(mem).filter((x) => x.to === 'inf002').pop().title)); await two({ do: 'promoBuyStop', id: o1 }); assert.strictEqual(mem[`partnerOrders/${o1}`].st, 'no');
  await fails(two({ do: 'promoBuyCfg', data: {} }), /অনুমতি/); await call('boss', { do: 'promoBuyCfg', data: { at: [5000, 20000, 40000], pct: [20, 25, 30], own: { one: [10, 15, 35] } } }); assert.deepStrictEqual((await call('boss', { do: 'promoAll' })).buy.own.one, [10, 15, 35]);
  await fails(call('boss', { do: 'promoBuyCfg', data: { at: [5000, 5000, 9000], pct: [1, 2, 3] } }), /ছোট থেকে বড়/); await fails(call('boss', { do: 'promoBuyCfg', data: { at: [1, 2, 3], pct: [1, 2, 3], own: { one: [30, 20, 40] } } }), /কম হতে পারে না/);
  await get([{ id: 'one', qty: 60 }], 60 * 519);
  assert.ok(!JSON.stringify((await two({ do: 'promoMine' })).buys.map(({ log, ...o }) => o)).includes('boss'));
  // ---- asking us: "this order is mine", a sample book, the news, a refunded course, signs worth a look
  order('lost', { phone: '01855555555', coupon: '', status: 'delivered' }); order('taken', { phone: '01866666666' });
  const S1 = (d2) => call('inf001', d2); const n0 = (await S1({ do: 'promoMine' })).orders;
  await fails(call('nobody', { do: 'promoHelpClaim', data: { phone: '01855555555' } }), /অনুমোদনের পর/); await fails(S1({ do: 'promoHelpClaim', data: { phone: '123' } }), /সঠিক/); await fails(S1({ do: 'promoHelpClaim', data: { phone: '01711111111' } }), /নিজের নম্বর/);
  await S1({ do: 'promoHelpClaim', data: { phone: '০১৮৫৫-৫৫৫৫৫৫', note: 'ইনবক্সে বলেছিল' } }); await fails(S1({ do: 'promoHelpClaim', data: { phone: '01855555555' } }), /আগেই জানিয়েছেন/); await S1({ do: 'promoHelpClaim', data: { phone: '01866666666' } });
  let hs = (await call('boss', { do: 'promoAll' })).helps; assert.strictEqual(hs.length, 2); const [h1, h2] = hs.map((x) => x.id);
  await fails(S1({ do: 'promoHelpFind', id: h1 }), /অনুমতি/); let fl = (await call('boss', { do: 'promoHelpFind', id: h1 })).list; assert.deepStrictEqual(fl.map((x) => [x.id, x.owner]), [['lost', '']]);
  await fails(call('boss', { do: 'promoHelpSet', id: h1, st: 'yes', data: {} }), /অর্ডার বাছুন/); await call('boss', { do: 'promoHelpSet', id: h1, st: 'yes', data: { col: 'guestOrders', order: 'lost' } });
  assert.strictEqual((await S1({ do: 'promoMine' })).orders, n0 + 1);
  await fails(call('boss', { do: 'promoHelpSet', id: h2, st: 'yes', data: { col: 'guestOrders', order: 'taken' } }), /আগে থেকেই SAKIB/); await fails(call('boss', { do: 'promoHelpSet', id: h2, st: 'no', data: {} }), /কারণ/); await call('boss', { do: 'promoHelpSet', id: h2, st: 'no', data: { why: 'আগেই আছে' } });
  await fails(S1({ do: 'promoHelpSample', data: { item: 'সেট', name: 'সাকিব', phone: '01711111111', address: 'ঢাকা' } }), /ঠিকানা/); await S1({ do: 'promoHelpSample', data: { item: 'সেট', name: 'সাকিব', phone: '01711111111', address: 'সাভার, ঢাকা, কলেজ রোড' } });
  await call('boss', { do: 'promoHelpNews', data: { text: 'নতুন বই', en: 'New book' } }); b = await S1({ do: 'promoMine' }); assert.deepStrictEqual([b.news.text, b.helps.length, b.perProduct[0].qty > 0, b.rows[0].items.length > 0], ['নতুন বই', 3, true, true]); assert.ok(!JSON.stringify(b.helps).includes('boss'));
  await call('boss', { do: 'promoSave', uid: 'inf004', data: { name: 'তাহা', code: 'TAHA', pct: 8, adPct: 1, course: true, active: true } });
  const before = (await call('boss', { do: 'promoMine', uid: 'inf004' })); const sale = before.rows.find((r) => r.sid); assert.ok(sale); assert.ok(!(await call('inf004', { do: 'promoMine' })).rows.some((r) => r.sid));
  await call('boss', { do: 'promoHelpSale', id: sale.sid, back: true }); assert.strictEqual((await call('boss', { do: 'promoMine', uid: 'inf004' })).earned, before.earned - sale.amt); await fails(S1({ do: 'promoHelpSale', id: sale.sid }), /অনুমতি/);
  const W = require('./partnerhelp').warnings; const w1 = (p, st, a = '') => ({ phone: p, status: st, address: a }); assert.deepStrictEqual(W({ phone: '01711111111' }, [w1('01811111111', 'delivered'), w1('01811111111', 'returned'), w1('01811111111', 'cancelled'), w1('018', 'delivered'), w1('019', 'delivered')]), [{ k: 'phone', n: 3 }, { k: 'back', n: 40 }]); assert.deepStrictEqual(W({ phone: '01811111111' }, [w1('01811111111', 'new'), w1('01811111111', 'new'), w1('01811111111', 'new')]), []);
  // ---- the programme: a month's steps, the weekly goal, a boost
  { const R = require('./partnerplan'); const t0 = Date.parse('2026-12-05T06:00:00Z'); const ws = R.weekStart(t0); assert.strictEqual(new Date(ws + 216e5).toISOString(), '2026-12-05T00:00:00.000Z'); assert.strictEqual(R.weekStart(ws - 1), ws - 7 * 864e5);
    const inf9 = { uid: 'z', phone: '01999999999', code: 'Z', rates: [{ at: 0, pct: 8, ad: 1 }] }; const os = (k, o = {}) => Array.from({ length: k }, (_, i) => ({ phone: `x${i}`, name: 'ক', status: 'delivered', coupon: 'Z', items: [{ id: 'b', qty: 1, price: 1000 }], createdAt: t0 + i * 1000, ...o }));
    let w = P.work(inf9, os(101)); assert.deepStrictEqual([w.rows.filter((r) => r.pct === 8).length, w.rows.filter((r) => r.pct === 9).length, w.rows.filter((r) => r.pct === 10).length, w.sum.earned, w.sum.week.got], [50, 50, 1, 50 * 80 + 50 * 90 + 100, 100]);
    assert.strictEqual(P.work(inf9, os(60, { oad: true })).rows.every((r) => r.pct === 1), true); w = P.work(inf9, [...os(50), ...os(20, { status: 'cancelled' })]); assert.ok(w.rows.every((r) => r.pct === 8));
    assert.strictEqual(P.work(inf9, os(4)).sum.week.got, 0); assert.strictEqual(P.work(inf9, os(6, { status: 'new' })).sum.week.got, 0);
    const pl = { list: [{ from: 0, ...R.DEF }, { from: t0 + 500, ...R.DEF, steps: [], week: { n: 0, amt: 0 } }], boosts: [{ from: t0, to: t0 + 2000, add: 3 }] }; w = P.work(inf9, os(60), pl); assert.deepStrictEqual([w.rows.filter((r) => r.pct === 11).length, w.rows.filter((r) => r.pct === 8).length, w.sum.week.got], [2, 58, 100]); // the week keeps the rule it began with
    assert.strictEqual(P.work({ ...inf9, rates: [{ at: 0, pct: 39 }] }, os(120)).rows[0].pct, 40); }
  // ---- the coupon for the next partner order, and books coming back
  { mem['influencerTop/buy'] = {}; const B = require('./partnerbuy'); const last = async () => (await two({ do: 'promoMine' })).buys.sort((a, c) => c.no - a.no)[0]; const go = async (id3) => { await setO(id3, 'ok', { fee: 0 }); await setO(id3, 'paid', { trx: 'TRX999' }); };
    for (const o of (await two({ do: 'promoMine' })).buys.filter((x) => x.st === 'new')) await two({ do: 'promoBuyStop', id: o.id });
    await get([{ id: 'set', qty: 10 }], 25570); const a1 = await last(); await go(a1.id); let a = await last(); assert.deepStrictEqual([a.gift.amt, a.gift.need, a.gift.used], [10 * (2557 - 2237), 16000, '']);
    await get([{ id: 'set', qty: 5 }], 12785); let c = await last(); assert.strictEqual(c.cut, undefined); await two({ do: 'promoBuyStop', id: c.id }); // too small for the coupon
    await fails(get([{ id: 'set', qty: 10 }], 25570), /বদলেছে/); await get([{ id: 'set', qty: 10 }], 25570 - 3200); c = await last(); assert.deepStrictEqual([c.total, c.cut, c.cutNo], [22370, 3200, a.no]); assert.strictEqual(mem[`partnerOrders/${a.id}`].gift.used, c.id);
    await two({ do: 'promoBuyStop', id: c.id }); assert.strictEqual(mem[`partnerOrders/${a.id}`].gift.used, ''); await get([{ id: 'set', qty: 10 }], 22370); c = await last(); await go(c.id); assert.strictEqual((await last()).gift, undefined); // the same saving is not given twice
    const back = (id3, qty, who = two) => who({ do: 'promoBuyBack', id: id3, data: { items: [{ id: 'set', qty }] } });
    await fails(back(c.id, 1), /পৌঁছানো/); await setO(c.id, 'sent', {}); await setO(c.id, 'done', {}); await setO(a.id, 'sent', {}); await setO(a.id, 'done', {});
    await fails(back(c.id, 3), /সর্বোচ্চ ২টা/); await fails(back(c.id, 1, three), /পৌঁছানো/); await back(c.id, 2); c = await last(); assert.strictEqual(c.back.amt, 2 * 2557 - 640); await fails(back(c.id, 1), /আগেই/);
    const bk = (id3, st, data = {}) => call('boss', { do: 'promoBuyBackSet', id: id3, st, data }); await fails(two({ do: 'promoBuyBackSet', id: c.id, st: 'come' }), /অনুমতি/); await fails(bk(c.id, 'paid', { trx: 'T1234' }), /আগেই বদলেছে/); await bk(c.id, 'come'); await fails(bk(c.id, 'paid'), /TrxID/); await bk(c.id, 'paid', { trx: 'T1234' }); assert.strictEqual((await last()).back.st, 'paid');
    await back(a.id, 2); assert.strictEqual(mem[`partnerOrders/${a.id}`].back.amt, 2 * 2557 - 640); // its coupon is used, so that share comes off
    assert.deepStrictEqual(B.backSum({ lines: [{ id: 'q', price: 80, mrp: 100, qty: 10 }], sum: 800, mrp: 1000, gift: { amt: 100, used: '' } }, [{ id: 'q', qty: 2 }]), { amt: 160, share: 20 });
    mem[`partnerOrders/${a.id}`].log.forEach((l) => { l.at -= 40 * 864e5; }); mem[`partnerOrders/${a.id}`].back = null; await fails(back(a.id, 1), /সময় শেষ/); }
  // ---- the order book: only the partner's own; an order for a buyer; the programme's settings; reminders
  { const bk = (data, id3, who = two) => who({ do: 'promoBookSave', id: id3, data }); const R1 = { name: 'রাকিব', phone: '০১৮৭৭৭৭৭৭৭৭', items: [{ id: 'set', qty: 2 }], total: 6000, paid: 1000 };
    await fails(bk(R1, '', (d2) => call('nobody', d2)), /অনুমোদনের পর/); await fails(bk({ ...R1, paid: 7000 }), /অগ্রিম/); await fails(bk({ ...R1, items: [] }), /বই/); let rs = (await bk(R1)).rows; assert.deepStrictEqual([rs.length, rs[0].phone], [1, '01877777777']);
    rs = (await bk({ ...R1, done: true }, rs[0].id)).rows; assert.strictEqual(rs[0].done, true); assert.strictEqual((await three({ do: 'promoBook' })).rows.length, 0); await fails(call('boss', { do: 'promoBook', uid: 'inf002' }), /নিজে/); assert.strictEqual((await two({ do: 'promoBookDel', id: rs[0].id })).rows.length, 0);
    const code2 = mem['influencers/inf002'].code; Object.assign(mem[`coupons/${code2}`], { active: true, kind: 'pct', value: 10, max: 0 }); mem['config/app'] = { ...(mem['config/app'] || {}), deliveryFee: 80 };
    const F = { name: 'করিম হোসেন', phone: '01899999999', district: 'বগুড়া', address: 'সাতমাথা, বগুড়া সদর', items: [{ id: 'one', qty: 2 }], ok: true }; const fr = (o, total = 1598 + 80 - 159) => two({ do: 'promoFor', data: { ...F, ...o }, total });
    await fails(fr({ ok: false }), /রাজি/); await fails(fr({ phone: mem['influencers/inf002'].phone }), /নিজের/); await fails(fr({}, 5), /বদলেছে/); mem['blocked/01899999999'] = {}; await fails(fr({}), /নেওয়া যাচ্ছে না/); delete mem['blocked/01899999999'];
    const q0 = (await two({ do: 'promoMine' })).orders; await fr({}); const go2 = Object.values(mem).find((x) => x.phone === '01899999999'); assert.deepStrictEqual([go2.total, go2.coupon, go2.payment, go2.status, go2.by, go2.discount], [1519, code2, 'cod', 'new', 'hand', 159]); assert.ok(mem[`track/${go2.code}`] && !JSON.stringify(mem[`track/${go2.code}`]).includes('0189'));
    b = await two({ do: 'promoMine' }); assert.deepStrictEqual([b.orders, b.rows.filter((r) => r.by === 'hand').length], [q0 + 1, 1]); await fails(fr({}), /আজ একটা অর্ডার/);
    const ps = (data) => call('boss', { do: 'promoPlanSet', data }); const D2 = { steps: [{ n: 30, add: 1 }], week: { n: 3, amt: 50 }, back: { days: 15, pct: 10 }, next: { on: false, days: 30, min: 10000 } };
    await fails(two({ do: 'promoPlanSet', data: D2 }), /অনুমতি/); await fails(ps({ ...D2, steps: [{ n: 30, add: 2 }, { n: 50, add: 1 }] }), /বেশি হতে হবে/); await ps(D2); await ps(D2); assert.strictEqual(mem['influencerTop/plan'].list.length, 2); assert.deepStrictEqual((await two({ do: 'promoMine' })).plan.week, { n: 3, amt: 50 });
    const bo = (data) => call('boss', { do: 'promoPlanBoost', data }); await fails(bo({ add: 2, name: 'ঈদ', to: 5 }), /শেষ দিন/); await bo({ add: 2, name: 'ঈদ', to: Date.now() + 5 * 864e5 }); await fails(bo({ add: 3, name: 'আরেক', to: Date.now() + 864e5 }), /আরেকটা/); assert.strictEqual((await two({ do: 'promoMine' })).plan.boost.add, 2);
    const bid = mem['influencerTop/plan'].boosts[0].id; await call('boss', { do: 'promoPlanBoost', stop: bid }); assert.strictEqual((await two({ do: 'promoMine' })).plan.boost, null);
    const noon = Date.parse(`${new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10)}T06:00:00Z`); const sent = await P.remind(db, noon); assert.ok(sent > 0); assert.strictEqual(await P.remind(db, noon + 36e5), 0); assert.strictEqual(await P.remind(db, noon + 24 * 36e5), 0); assert.strictEqual(await P.remind(db, noon + 15 * 36e5), 0); // once a day, never at night, not again for 14 days
    assert.ok(await P.remind(db, noon + 15 * 864e5) > 0); }
  assert.strictEqual(P.firstName('মোঃ আরিফ হোসেন'), 'আরিফ'); assert.strictEqual(P.firstName(''), 'শিক্ষার্থী');
  console.log('promo: all ok');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
