// Refer a friend to the app: when a new student signs up through a friend's refer link (?c=R123456),
// both get extra free chapters (config/app.refFree, default 2). The bonus lives in wallets/{uid}.freeBonus,
// which only the server can change; the database rule adds it to the free-chapter limit.
// Checks: a real refer code, not the student's own, a new account (7 days), and only once per student.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

const OPTS = { region: 'asia-south1', maxInstances: 2 };
const DAY = 86400000;
const BN = '০১২৩৪৫৬৭৮৯';
const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);
// same shape as the app's blankWallet (js/store.js): a wallet made here must still pass the student update rule
const BLANK = { balance: 0, planUntil: 0, plan: '', free: [], joined: {}, lastJoin: '', paid: {}, lastPaid: '' };

exports.claimRefer = onCall(OPTS, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const code = String((req.data && req.data.code) || '').toUpperCase();
  if (!/^R[0-9A-Z]{6}$/.test(code)) throw new HttpsError('invalid-argument', 'রেফার কোডটা সঠিক নয়।');
  const db = getFirestore();
  const cfg = (await db.doc('config/app').get()).data() || {};
  if (cfg.refOn === false) throw new HttpsError('failed-precondition', 'রেফার এখন বন্ধ আছে।');
  const n = Math.max(0, Math.min(10, Math.round(cfg.refFree ?? 2)));
  const cap = Math.max(n, Math.round(cfg.refFreeMax ?? 20)); // most a referrer can earn this way
  if (!n) throw new HttpsError('failed-precondition', 'রেফারে ফ্রি অধ্যায় এখন বন্ধ।');
  const cp = (await db.doc(`coupons/${code}`).get()).data();
  if (!cp || !cp.ref) throw new HttpsError('not-found', 'এই রেফার কোডটা পাওয়া যায়নি।');
  if (cp.ref === uid) throw new HttpsError('failed-precondition', 'নিজের কোড নিজে ব্যবহার করা যায় না।');
  const made = Date.parse((await getAuth().getUser(uid)).metadata.creationTime || '') || 0;
  if (Date.now() - made > 7 * DAY) throw new HttpsError('failed-precondition', 'রেফারের ফ্রি অধ্যায় শুধু নতুন অ্যাকাউন্টে পাওয়া যায়।');

  const res = await db.runTransaction(async (t) => {
    // the "already claimed" mark lives in the wallet: students cannot change that field (the profile they can)
    const myW = db.doc(`wallets/${uid}`); const frW = db.doc(`wallets/${cp.ref}`);
    const [ms, fs] = [await t.get(myW), await t.get(frW)];
    const [mw, fw] = [ms.data() || {}, fs.data() || {}];
    if (mw.referredBy) return { already: true };
    const friendGets = Math.max(0, Math.min(n, cap - (fw.freeBonus || 0)));
    t.set(myW, { ...(ms.exists ? {} : BLANK), freeBonus: (mw.freeBonus || 0) + n, referredBy: code, updatedAt: Date.now() }, { merge: true });
    if (friendGets) t.set(frW, { ...(fs.exists ? {} : BLANK), freeBonus: (fw.freeBonus || 0) + friendGets, updatedAt: Date.now() }, { merge: true });
    t.set(db.doc(`coupons/${code}`), { refJoined: FieldValue.increment(1) }, { merge: true });
    return { n, friendGets, friend: cp.ref };
  });
  if (res.already) return { ok: false, already: true };
  if (res.friendGets) {
    await db.collection('notes').add({ to: res.friend, title: '🎉 বন্ধু তোমার লিংকে যোগ দিয়েছে', body: `তুমি পেলে আরও ${bn(res.friendGets)}টি ফ্রি অধ্যায়। আরও বন্ধুকে পাঠাও!`, link: '#/wallet', read: false, at: Date.now() });
  }
  return { ok: true, n: res.n };
});
