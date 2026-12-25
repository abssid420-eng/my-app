// Video courses sold with books (the Higher Math offer page #/hm): a product's `courses` list opens in the
// buyer's account — at once when the order is paid online, or when a cash-on-delivery order is delivered.
// The buyer is found by the order's account, else by the order's mobile number (phones/{number}); with no
// account yet the order waits (courseWait) and the course opens the moment an account takes that number.
// Every opening sends one SMS. Delivery is learnt from Steadfast every 30 minutes, without the admin panel.
const { onDocumentUpdated, onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { getFirestore } = require('firebase-admin/firestore');
const { send } = require('./smssend');

const REGION = 'asia-south1';
const COLS = ['orders', 'guestOrders'];
const digits = (p) => String(p || '').replace(/\D/g, '').replace(/^88/, '');
const itemsOf = (o) => (Array.isArray(o.items) && o.items.length ? o.items : o.productId ? [{ id: o.productId }] : []);

async function coursesOf(db, o) {
  const ids = [...new Set(itemsOf(o).map((x) => x.id).filter(Boolean))];
  const out = new Set();
  for (const id of ids) {
    const p = (await db.doc(`products/${id}`).get()).data();
    for (const c of (p && p.courses) || []) out.add(c);
  }
  return [...out];
}
async function uidFor(db, o) {
  if (o.uid) return o.uid;
  const ph = digits(o.phone);
  if (!/^01\d{9}$/.test(ph)) return '';
  const rec = (await db.doc(`phones/${ph}`).get()).data();
  return (rec && rec.uid) || '';
}

// opens the order's courses (once); `why` is only for the log
// the SMS for each moment ('paid' online, 'delivered', or 'account' made later); `open` = the course opened,
// otherwise it tells the buyer how to get it (an account with this number)
const SITE = 'orbitacademyonline.com';
function courseSms(why, open, o) {
  const ph = digits(o.phone);
  const head = why === 'paid' ? `Orbit Academy: Payment of Tk ${Math.round(o.paidOnline || o.total || 0)} received.` : why === 'delivered' ? 'Orbit Academy: Your order is delivered. Thank you!' : 'Orbit Academy:';
  return open
    ? `${head} Your Higher Math video course is now open. Log in with ${ph} at ${SITE} > My courses.`
    : `${head} To get your video course, create an account at ${SITE} with ${ph}. The course opens by itself.`;
}

async function openCourses(db, col, id, why) {
  const ref = db.doc(`${col}/${id}`);
  const o = (await ref.get()).data();
  if (!o || o.smsCourse) return 'done';
  const cids = await coursesOf(db, o);
  if (!cids.length) return 'none';
  const uid = await uidFor(db, o);
  if (!uid) {
    if (!o.courseWait) await ref.update({ courseWait: true });
    if (why !== 'account') await send(db, o.phone, courseSms(why, false, o), 'course', o.name);
    return 'wait';
  }
  const at = Date.now();
  const paid = Object.fromEntries(cids.map((c) => [`course_${c}`, at]));
  await db.doc(`wallets/${uid}`).set({ paid, updatedAt: at }, { merge: true });
  const names = await Promise.all(cids.map(async (c) => ((await db.doc(`courses/${c}`).get()).data() || {}).title || 'ভিডিও কোর্স'));
  await db.collection('notes').doc().set({ to: uid, title: 'ভিডিও কোর্স খুলে গেছে!', body: `${names.join(', ')} — "আমার কোর্স"-এ দেখো।`, link: '#/courses/mine', at, read: false });
  await ref.update({ coursesGiven: true, courseWait: false, smsCourse: true, courseOpenedAt: at, courseUid: uid });
  await send(db, o.phone, courseSms(why, true, o), 'course', o.name);
  console.log('course opened', col, id, why, cids.join(','));
  return 'open';
}

// Each moment of an order sends its SMS: paid online, sent by courier, delivered. An order with a course
// opens it (paid → at once; cash on delivery → when delivered) and its SMS says so, or how to get it.
const onChange = (col) => onDocumentUpdated({ document: `${col}/{id}`, region: REGION, maxInstances: 3 }, async (e) => {
  const b = e.data.before.data() || {};
  const a = e.data.after.data() || {};
  if (a.status === 'cancelled' || a.status === 'returned') return;
  const db = getFirestore();
  const id = e.params.id;
  const code = a.code ? ` ${a.code}` : '';
  if (a.advOk === true && b.advOk !== true) {
    const r = await openCourses(db, col, id, 'paid');
    if (r === 'none' || r === 'done') await send(db, a.phone, `Orbit Academy: Payment of Tk ${Math.round(a.paidOnline || a.total || 0)} received for your order${code}. Thank you!`, 'paid', a.name);
  }
  if (a.status === 'shipped' && b.status !== 'shipped') {
    const track = a.tracking ? (a.courier === 'redx' ? ` Track: redx.com.bd/track-global-parcel/?trackingId=${a.tracking}` : ` Track: steadfast.com.bd/t/${a.tracking}`) : '';
    const cash = a.payment === 'cod' && !a.advOk ? ` Pay Tk ${Math.round(a.total || 0)} on delivery.` : '';
    await send(db, a.phone, `Orbit Academy: Your order${code} is sent by courier.${cash}${track}`, 'shipped', a.name);
  }
  if (a.status === 'delivered' && b.status !== 'delivered') {
    const r = await openCourses(db, col, id, 'delivered');
    if (r === 'none' || r === 'done') await send(db, a.phone, 'Orbit Academy: Your order is delivered. Thank you!', 'delivered', a.name);
  }
});
exports.courseOnOrder = onChange('orders');
exports.courseOnGuestOrder = onChange('guestOrders');

// an account takes a mobile number: orders that were waiting for it open now
exports.courseOnPhone = onDocumentCreated({ document: 'phones/{phone}', region: REGION, maxInstances: 2 }, async (e) => {
  const db = getFirestore();
  const ph = e.params.phone;
  for (const col of COLS) {
    const snap = await db.collection(col).where('courseWait', '==', true).where('phone', '==', ph).get().catch(() => ({ docs: [] }));
    for (const d of snap.docs) await openCourses(db, col, d.id, 'account');
  }
  await giveWaitingBonus(db, ph);
});

// the online-payment bonus of orders paid before the buyer had an account
async function giveWaitingBonus(db, ph) {
  const uid = ((await db.doc(`phones/${ph}`).get()).data() || {}).uid;
  if (!uid) return;
  for (const col of COLS) {
    const snap = await db.collection(col).where('bonusWait', '==', true).where('phone', '==', ph).get().catch(() => ({ docs: [] }));
    for (const d of snap.docs) {
      await db.runTransaction(async (t) => {
        const o = (await t.get(d.ref)).data();
        if (!o || !o.bonusWait || !(o.payBonus > 0)) return;
        const wRef = db.doc(`wallets/${uid}`);
        const w = (await t.get(wRef)).data() || {};
        const at = Date.now();
        t.set(wRef, { bonus: (w.bonus || 0) + o.payBonus, updatedAt: at }, { merge: true });
        t.set(db.doc(`walletTx/obonus_${col}_${d.id}`), { uid, amount: o.payBonus, kind: 'gift', note: 'অনলাইন পেমেন্ট বোনাস', by: 'SSLCommerz', balance: w.balance || 0, at });
        t.set(db.collection('notes').doc(), { to: uid, title: 'বোনাস যোগ হয়েছে', body: `অর্ডারের অনলাইন পেমেন্টের ${o.payBonus} টাকা বোনাস ওয়ালেটে যোগ হয়েছে।`, link: '#/wallet', read: false, at });
        t.update(d.ref, { bonusWait: false, bonusTo: uid });
      });
    }
  }
}

// Steadfast: orders with a course, sent by courier and not yet delivered, are asked about every 30 minutes;
// a delivered parcel marks the order delivered (the admin panel later pays its referral/cashback: rewardsDue)
const SF = 'https://portal.packzy.com/api/v1';
exports.courseCourierSync = onSchedule({ schedule: 'every 30 minutes', timeZone: 'Asia/Dhaka', region: REGION, maxInstances: 1, timeoutSeconds: 240 }, async () => {
  const db = getFirestore();
  const k = (await db.doc('secrets/courier').get()).data();
  if (!k || !k.sfKey || !k.sfSecret) return;
  const courseProducts = new Set((await db.collection('products').where('type', '==', 'course').get()).docs.map((d) => d.id));
  if (!courseProducts.size) return;
  for (const col of COLS) {
    const snap = await db.collection(col).where('status', 'in', ['new', 'confirmed', 'packed', 'shipped']).get();
    for (const d of snap.docs) {
      const o = d.data();
      if (!o.cid || (o.courier && o.courier !== 'steadfast') || o.smsCourse) continue;
      if (!itemsOf(o).some((x) => courseProducts.has(x.id))) continue;
      try {
        const r = await fetch(`${SF}/status_by_cid/${encodeURIComponent(o.cid)}`, { headers: { 'Api-Key': k.sfKey, 'Secret-Key': k.sfSecret, 'Content-Type': 'application/json' } });
        const st = ((await r.json().catch(() => ({}))) || {}).delivery_status || '';
        if (!st || st === o.courierStatus) continue;
        const done = st === 'delivered' || st === 'partial_delivered';
        await d.ref.update({ courierStatus: st, ...(done ? { status: 'delivered', deliveredAt: Date.now(), rewardsDue: true } : {}) });
        if (done && o.code && col === 'guestOrders') await db.doc(`track/${o.code}`).set({ status: 'delivered' }, { merge: true });
        // the update above starts courseOnOrder/courseOnGuestOrder, which opens the course and sends the SMS
      } catch (err) { console.error('steadfast', d.id, err.message); }
    }
  }
});

exports._test = { openCourses, coursesOf, uidFor };
