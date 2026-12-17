// SMS to the customer about money and orders: recharge received, money added, course or book bought.
// Switched on by config/app.txSms. Limited per number and per day, because anyone can place an order
// with any phone number and each message costs money.
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { getFirestore } = require('firebase-admin/firestore');

const { logSms } = require('./smslog');
const PER_NUMBER = 20; // messages a day to one number (codes included)
const PER_DAY = 300;   // all numbers together
const opts = (document) => ({ document, region: 'asia-south1', maxInstances: 3 });
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const taka = (n) => Math.round(Number(n) || 0);

async function send(db, rawPhone, message, purpose, name) {
  const phone = String(rawPhone || '').replace(/\D/g, '').replace(/^88/, '');
  if (!/^01[3-9]\d{8}$/.test(phone)) return;
  if (!((await db.doc('config/app').get()).data() || {}).txSms) return;
  const k = (await db.doc('serverSecrets/bulksms').get()).data();
  if (!k || !k.apiKey || !k.senderId) return;
  const ref = db.doc(`smsStats/${today()}`);
  const allowed = await db.runTransaction(async (t) => {
    const d = (await t.get(ref)).data() || { n: 0, to: {} };
    const mine = (d.to || {})[phone] || 0;
    if (d.n >= PER_DAY || mine >= PER_NUMBER) return false;
    t.set(ref, { n: d.n + 1, to: { ...(d.to || {}), [phone]: mine + 1 } });
    return true;
  });
  if (!allowed) return;
  const body = new URLSearchParams({ api_key: k.apiKey, type: 'text', number: `88${phone}`, senderid: k.senderId, message });
  const out = await fetch('https://bulksmsbd.net/api/smsapi', { method: 'POST', body }).then((r) => r.json()).catch(() => ({}));
  const ok = Number(out.response_code) === 202;
  if (!ok) console.error('SMS failed', out.response_code, out.error_message);
  await logSms(db, phone, purpose, ok, name);
}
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
  await send(db, await phoneOfUser(db, t.uid), `Orbit Academy: Tk ${taka(t.amount)} recharge request was not approved. Check your TrxID or call 01940397703.`, 'rejected');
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
  await send(getFirestore(), o.phone, `Orbit Academy: Your order is received. Total Tk ${taka(o.total)}. We will contact you soon.`, 'order', o.name);
};
exports.smsOrder = onDocumentCreated(opts('orders/{id}'), orderSms);
exports.smsGuestOrder = onDocumentCreated(opts('guestOrders/{id}'), orderSms);
