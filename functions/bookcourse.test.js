// node functions/bookcourse.test.js — the course opening rules with a pretend database (no SMS is sent)
const path = require('path');
const sent = [];
require.cache[require.resolve('./smssend')] = { id: 'x', filename: 'x', loaded: true, exports: { send: async (db, phone, msg) => { sent.push([phone, msg]); } } };
const { _test } = require('./bookcourse');

const mem = {};
const docRef = (p) => ({
  get: async () => ({ data: () => (mem[p] ? JSON.parse(JSON.stringify(mem[p])) : undefined) }),
  set: async (d, o) => { mem[p] = o && o.merge ? deep(mem[p] || {}, d) : d; },
  update: async (d) => { mem[p] = { ...(mem[p] || {}), ...d }; },
});
function deep(a, b) { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = v && typeof v === 'object' && !Array.isArray(v) ? deep(a[k] || {}, v) : v; return o; }
let n = 0;
const db = { doc: docRef, collection: (c) => ({ doc: () => docRef(`${c}/auto${++n}`),
  // only what autoAdd asks: courseDue below a time
  where: (fld, op, v) => ({ get: async () => ({ docs: Object.keys(mem).filter((p) => p.startsWith(`${c}/`) && op === '<' && mem[p][fld] < v).map((p) => ({ id: p.split('/')[1], data: () => mem[p], ref: docRef(p) })) }) }) }) };

const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
(async () => {
  mem['products/set-hm1-bv'] = { price: 1299 };
  mem['products/cpl-hm1'] = { price: 899, courses: ['hm1-course'] };
  mem['courses/hm1-course'] = { title: 'উচ্চতর গণিত ১ম পত্র' };
  // 1. no account for the number: waits, no SMS
  mem['guestOrders/g1'] = { phone: '01711111111', items: [{ id: 'set-hm1-bv' }, { id: 'cpl-hm1' }], name: 'A' };
  ok(await _test.openCourses(db, 'guestOrders', 'g1', 'paid') === 'wait', 'paid, no account → wait');
  ok(mem['guestOrders/g1'].courseWait === true && sent.length === 1 && /create an account/.test(sent[0][1]) && /Payment of Tk/.test(sent[0][1]), 'courseWait set + SMS says how to get the course');
  // 2. account takes the number: opens, wallet gets the course, one SMS, note
  mem['phones/01711111111'] = { uid: 'u1' };
  ok(await _test.openCourses(db, 'guestOrders', 'g1', 'account') === 'open', 'account made → open');
  ok(!!(mem['wallets/u1'] && mem['wallets/u1'].paid && mem['wallets/u1'].paid['course_hm1-course']), 'wallet paid.course_hm1-course');
  ok(sent.length === 2 && sent[1][0] === '01711111111' && /is now open/.test(sent[1][1]), 'SMS: course open, to the order number');
  ok(mem['guestOrders/g1'].smsCourse === true && mem['guestOrders/g1'].courseWait === false, 'order marked');
  // 3. again: nothing more
  ok(await _test.openCourses(db, 'guestOrders', 'g1', 'delivered') === 'done' && sent.length === 2, 'later events: no more course SMS');
  // 4. an order without course lines: nothing
  mem['guestOrders/g2'] = { phone: '01711111111', items: [{ id: 'set-hm1-bv' }] };
  ok(await _test.openCourses(db, 'guestOrders', 'g2', 'delivered') === 'none' && sent.length === 2, 'book-only order: no course SMS');
  // 5. account order: its own uid, wallet keeps other paid keys
  mem['wallets/u2'] = { balance: 50, paid: { course_old: 1 } };
  mem['orders/o1'] = { uid: 'u2', phone: '01722222222', items: [{ id: 'cpl-hm1' }] };
  ok(await _test.openCourses(db, 'orders', 'o1', 'delivered') === 'open' && /delivered/.test(sent[2][1]) && /is now open/.test(sent[2][1]), 'delivered: one SMS says delivered + course open');
  ok(mem['wallets/u2'].paid.course_old === 1 && mem['wallets/u2'].paid['course_hm1-course'] && mem['wallets/u2'].balance === 50, 'other wallet fields kept');
  // 6. delivered, no account, shop SMS on: an account is made, the course opens in it, the SMS carries the login
  const made = [];
  const auth = { createUser: async (d) => { if (d.email.startsWith('01755555555')) { const e = new Error('exists'); e.code = 'auth/email-already-exists'; throw e; } made.push(d); return { uid: 'auto' + made.length }; } };
  mem['config/app'] = { txSms: true };
  mem['guestOrders/g3'] = { phone: '01733333333', name: 'Rahim', items: [{ id: 'cpl-hm1' }], payment: 'cod' };
  ok(await _test.openCourses(db, 'guestOrders', 'g3', 'delivered', auth) === 'open', 'delivered, no account → account made, open');
  ok(made.length === 1 && made[0].email === '01733333333@phone.orbitacademyonline.com' && /^\d{6}$/.test(made[0].password) && made[0].displayName === 'Rahim', 'login: number email, 6-digit password, name');
  ok(mem['phones/01733333333'] && mem['phones/01733333333'].uid === 'auto1' && mem['users/auto1'].phone === '01733333333', 'number claimed, profile made');
  ok(mem['wallets/auto1'].paid['course_hm1-course'] && mem['guestOrders/g3'].autoAccount === true, 'course in the new wallet');
  const last = sent[sent.length - 1];
  ok(last[0] === '01733333333' && last[1].includes(made[0].password) && last[1].includes('01733333333') && /delivered/.test(last[1]), 'SMS has number and password');
  // 7. paid online (not delivered) with no account: no account is made, waits as before
  mem['guestOrders/g4'] = { phone: '01744444444', items: [{ id: 'cpl-hm1' }] };
  ok(await _test.openCourses(db, 'guestOrders', 'g4', 'paid', auth) === 'wait' && made.length === 1, 'paid: waits, no account made');
  // 8. a login with that email already exists: left as before (waits, tells them to sign in)
  mem['guestOrders/g5'] = { phone: '01755555555', items: [{ id: 'cpl-hm1' }] };
  ok(await _test.openCourses(db, 'guestOrders', 'g5', 'delivered', auth) === 'wait' && made.length === 1, 'existing login: waits');
  // 9. shop SMS off: no account (the password could not reach them)
  mem['config/app'] = { txSms: false };
  mem['guestOrders/g6'] = { phone: '01766666666', items: [{ id: 'cpl-hm1' }] };
  ok(await _test.openCourses(db, 'guestOrders', 'g6', 'delivered', auth) === 'wait' && made.length === 1, 'SMS off: no account made');
  // 10. the order is complete: the course waits for the admin (nothing opens, no course SMS)
  mem['phones/01777777777'] = { uid: 'u7' };
  mem['guestOrders/q1'] = { phone: '01777777777', status: 'delivered', items: [{ id: 'cpl-hm1' }] };
  const before = sent.length;
  ok(await _test.queueCourses(db, 'guestOrders', 'q1', 'delivered') === 'queued' && mem['guestOrders/q1'].courseDue > 0 && !mem['wallets/u7'] && sent.length === before, 'complete → waits for the admin');
  ok(await _test.queueCourses(db, 'guestOrders', 'q1', 'delivered') === 'done', 'queued once');
  ok(await _test.queueCourses(db, 'guestOrders', 'g2', 'delivered') === 'none', 'a book-only order is not queued');
  // 11. the admin adds: opens, marked as the admin's
  ok(await _test.openCourses(db, 'guestOrders', 'q1', 'added', null, 'admin') === 'open' && mem['wallets/u7'].paid['course_hm1-course'] && mem['guestOrders/q1'].courseHow === 'admin', 'admin Add → open');
  ok(/^Orbit Academy: Your Higher Math video course is now open/.test(sent[sent.length - 1][1]), 'SMS: course open');
  // 12. not added in 3 days: opens by itself; a newer one waits
  mem['phones/01788888888'] = { uid: 'u8' };
  mem['guestOrders/q2'] = { phone: '01788888888', status: 'delivered', items: [{ id: 'cpl-hm1' }], courseDue: Date.now() - _test.AUTO_AFTER - 60000, courseIds: ['hm1-course'] };
  mem['guestOrders/q3'] = { phone: '01788888888', status: 'delivered', items: [{ id: 'cpl-hm1' }], courseDue: Date.now() - 864e5, courseIds: ['hm1-course'] };
  mem['guestOrders/q4'] = { phone: '01788888888', status: 'cancelled', items: [{ id: 'cpl-hm1' }], courseDue: Date.now() - _test.AUTO_AFTER - 60000 };
  ok(await _test.autoAdd(db) === 1, 'one order past 3 days');
  ok(mem['guestOrders/q2'].courseHow === 'auto' && mem['guestOrders/q2'].courseAuto > 0 && mem['wallets/u8'].paid['course_hm1-course'], 'opened by itself, in the auto list');
  ok(!mem['guestOrders/q3'].smsCourse && !mem['guestOrders/q4'].smsCourse, 'a 1-day-old and a cancelled order are left');
  ok(await _test.autoAdd(db) === 0, 'not twice');
  for (const [ph, m] of sent) console.log('  SMS', ph, m.length + ' chars:', m);
  console.log(process.exitCode ? 'SOME FAILED' : 'ALL PASSED');
})();
