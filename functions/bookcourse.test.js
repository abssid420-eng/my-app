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
const db = { doc: docRef, collection: (c) => ({ doc: () => docRef(`${c}/auto${++n}`) }) };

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
  for (const [ph, m] of sent) console.log('  SMS', ph, m.length + ' chars:', m);
  console.log(process.exitCode ? 'SOME FAILED' : 'ALL PASSED');
})();
