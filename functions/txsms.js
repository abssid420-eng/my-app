// SMS to the customer about money and orders: recharge received, money added, course or book bought.
// Switched on by config/app.txSms. Limited per number and per day, because anyone can place an order
// with any phone number and each message costs money.
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { getFirestore } = require('firebase-admin/firestore');

const { send } = require('./smssend');
const PER_DAY = 300; // all numbers together (the weekly guardian report reads at most this many)
const opts = (document) => ({ document, region: 'asia-south1', maxInstances: 3 });
const taka = (n) => Math.round(Number(n) || 0);

const phoneOfUser = async (db, uid) => ((await db.doc(`users/${uid}`).get()).data() || {}).phone;

// a recharge request is waiting for the owner
exports.smsTopup = onDocumentCreated(opts('topups/{id}'), async (e) => {
  const t = e.data && e.data.data();
  if (!t || t.status !== 'open') return;
  const db = getFirestore();
  await send(db, await phoneOfUser(db, t.uid), `Orbit Academy: Tk ${taka(t.amount)} recharge request received. Status: pending.`, 'pending');
});

// the owner turned a recharge request down
exports.smsTopupRejected = onDocumentUpdated(opts('topups/{id}'), async (e) => {
  const before = e.data && e.data.before.data();
  const t = e.data && e.data.after.data();
  if (!t || t.status !== 'rejected' || (before && before.status === 'rejected')) return;
  const db = getFirestore();
  await send(db, await phoneOfUser(db, t.uid), `Orbit Academy: Tk ${taka(t.amount)} payment was not approved. Please call 01940397703.`, 'rejected');
});

// money added (approved request, manual or online recharge), or a course bought from the wallet
exports.smsWallet = onDocumentCreated(opts('walletTx/{id}'), async (e) => {
  const t = e.data && e.data.data();
  if (!t) return;
  const added = t.kind === 'recharge' && t.amount > 0;
  const course = t.kind === 'pay' && t.amount < 0 && String(t.ref || '').startsWith('course_');
  // a book order paid directly has its own order message
  if (t.order || (!added && !course)) return;
  const db = getFirestore();
  const message = added
    ? (t.direct ? `Orbit Academy: Payment of Tk ${taka(t.amount)} received. Thank you.` : `Orbit Academy: Tk ${taka(t.amount)} added to your wallet. Balance Tk ${taka(t.balance)}.`)
    : `Orbit Academy: Course purchase successful. Tk ${taka(-t.amount)} paid from your wallet.`;
  await send(db, await phoneOfUser(db, t.uid), message, added ? 'added' : 'course');
});

// a book or other order, with or without an account
const orderSms = async (e) => {
  const o = e.data && e.data.data();
  if (!o) return;
  const db = getFirestore();
  const { coursesOf } = require('./bookcourse')._test;
  const course = (await coursesOf(db, o).catch(() => [])).length > 0;
  const code = o.code ? ` (${o.code})` : '';
  const how = !course ? '' : o.payment === 'advance' ? ' Your video course opens as soon as the payment is done.' : ' Your video course opens when the books are delivered.';
  await send(db, o.phone, `Orbit Academy: Your order${code} is received. Total Tk ${taka(o.total)}.${how} We will call you soon.`, 'order', o.name);
};
// the owner hears of every new order at once: a note in the app (free) and, when a number is saved
// (admin → SMS card; ledgerCfg/orderAlert, owner only), a short SMS: just "New order".
const OWNER_SMS = 'New order';
async function tellOwner(db, o) {
  const admins = (await db.collection('admins').get()).docs.filter((d) => d.data().role !== 'teacher').map((d) => d.id);
  const b = db.batch();
  for (const to of admins) b.set(db.collection('notes').doc(), { to, title: '🛒 নতুন অর্ডার', body: `${String(o.name || '').slice(0, 40)} · ${o.phone || ''} · ৳${taka(o.total)}`, link: 'admin.html', read: false, at: Date.now() });
  if (admins.length) await b.commit();
  const a = (await db.doc('ledgerCfg/orderAlert').get()).data();
  if (!a || !a.on) return;
  for (const p of (a.phones || []).slice(0, 3)) await send(db, p, OWNER_SMS, 'owner', '', { always: true, perNumber: 100 });
}
const onNew = async (e) => {
  // the shop's order number (BV100001 …) first, so it is on the order before anyone opens it
  await require('./orderno').onNewNo(e);
  const o = e.data && e.data.data();
  await orderSms(e).catch((er) => console.error('order sms', er));
  if (o) await tellOwner(getFirestore(), o).catch((er) => console.error('owner alert', er));
};
exports.smsOrder = onDocumentCreated(opts('orders/{id}'), onNew);
exports.smsGuestOrder = onDocumentCreated(opts('guestOrders/{id}'), onNew);

// Every Friday evening: a short report of the week to each guardian number a student has given.
// Off until the owner ticks it (config/app.guardianSms), because every message costs money.
const { onSchedule } = require('firebase-functions/v2/scheduler');
exports.guardianWeekly = onSchedule({ schedule: 'every friday 20:00', timeZone: 'Asia/Dhaka', region: 'asia-south1', maxInstances: 1, timeoutSeconds: 300 }, async () => {
  const db = getFirestore();
  if (!((await db.doc('config/app').get()).data() || {}).guardianSms) return;
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.now() + 6 * 3600000 - i * 86400000).toISOString().slice(0, 10));
  const since = Date.now() - 7 * 86400000;
  const users = await db.collection('users').where('parentPhone', '>', '').limit(PER_DAY).get();
  for (const u of users.docs) {
    const d = u.data();
    const prog = (await db.doc(`progress/${u.id}`).get()).data() || {};
    // the progress record is kept either as fields or as one JSON text
    const p = prog.json ? JSON.parse(prog.json) : prog;
    const counts = days.map((k) => Number((p.days || {})[k]) || 0);
    const mcq = counts.reduce((a, x) => a + x, 0);
    const tries = ((((await db.doc(`examLog/${u.id}`).get()).data()) || {}).tries || []).filter((x) => x.at >= since && x.n);
    const avg = tries.length ? Math.round(tries.reduce((a, x) => a + (x.score / x.n) * 100, 0) / tries.length) : 0;
    // a Bangla name would turn the message into the costly kind, so only an English one is used
    const name = /^[\x20-\x7E]{2,30}$/.test(d.name || '') ? d.name : 'Your child';
    const message = mcq || tries.length
      ? `Orbit Academy weekly: ${name} did ${mcq} MCQ on ${counts.filter(Boolean).length} day(s), ${tries.length} model test(s)${tries.length ? `, average ${avg}%` : ''}.`
      : `Orbit Academy weekly: ${name} did not practise this week. Please encourage.`;
    await send(db, d.parentPhone, message, 'guardian', d.name);
  }
});
