// Server code (Blaze plan). Only things a browser must never be allowed to do by itself.
// these functions are small: a fraction of a CPU each keeps the project within Google's regional quota
require('firebase-functions/v2').setGlobalOptions({ cpu: 'gcf_gen1' });
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp();
// maxInstances keeps a flood of calls from ever becoming a big bill
const OPTS = { region: 'asia-south1', maxInstances: 2 };

// The owner gives a student a new password (most students have only a mobile number, so no reset e-mail).
exports.setStudentPassword = onCall(OPTS, async (req) => {
  const caller = req.auth && req.auth.uid;
  if (!caller) throw new HttpsError('unauthenticated', 'আগে লগইন করুন।');
  const db = getFirestore();
  const me = await db.doc(`admins/${caller}`).get();
  if (!me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক পাসওয়ার্ড বদলাতে পারবেন।');
  const uid = String((req.data && req.data.uid) || '');
  const password = String((req.data && req.data.password) || '');
  if (!uid || uid.includes('/')) throw new HttpsError('invalid-argument', 'ছাত্র পাওয়া যায়নি।');
  if (password.length < 6 || password.length > 64) throw new HttpsError('invalid-argument', 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।');
  // never another staff account: this is for students only
  if ((await db.doc(`admins/${uid}`).get()).exists) throw new HttpsError('permission-denied', 'স্টাফ অ্যাকাউন্টের পাসওয়ার্ড এখান থেকে বদলানো যায় না।');
  try {
    await getAuth().updateUser(uid, { password });
    await getAuth().revokeRefreshTokens(uid);
  } catch (e) {
    if (e.code === 'auth/user-not-found') throw new HttpsError('not-found', 'এই ছাত্রের লগইন অ্যাকাউন্ট পাওয়া যায়নি।');
    throw new HttpsError('internal', 'পাসওয়ার্ড বদলানো যায়নি।');
  }
  await db.collection('adminLog').add({ what: 'password', uid, by: caller, at: Date.now() });
  return { ok: true };
});

// ---------- smart reminders, once a day at 7 pm Bangladesh time ----------
const { onSchedule } = require('firebase-functions/v2/scheduler');
const DAY = 86400000;

// write in-app notes (the bell), at most 500 in one batch
async function sendNotes(db, list) {
  for (let i = 0; i < list.length; i += 450) {
    const b = db.batch();
    for (const n of list.slice(i, i + 450)) b.set(db.collection('notes').doc(), { read: false, at: Date.now(), ...n });
    await b.commit();
  }
}

exports.dailyReminders = onSchedule({ schedule: 'every day 19:00', timeZone: 'Asia/Dhaka', region: 'asia-south1', maxInstances: 1 }, async () => {
  const db = getFirestore();
  const t = Date.now();
  const notes = [];
  // stopped studying 3 days ago: the one-day window means each pause is reminded only once
  const idle = await db.collection('users').where('lastActive', '>=', t - 4 * DAY).where('lastActive', '<', t - 3 * DAY).limit(2000).get();
  idle.forEach((d) => notes.push({ to: d.id, title: 'পড়া থেমে আছে', body: 'আজ মাত্র ১০টা প্রশ্ন করো, ধারাটা আবার শুরু হবে।', link: '#/' }));
  // subscription ends in 2 to 3 days
  const ending = await db.collection('wallets').where('planUntil', '>=', t + 2 * DAY).where('planUntil', '<', t + 3 * DAY).limit(2000).get();
  ending.forEach((d) => notes.push({ to: d.id, title: 'সাবস্ক্রিপশন শেষ হতে যাচ্ছে', body: 'আর ৩ দিনের কম আছে। চালিয়ে যেতে নবায়ন করো।', link: '#/wallet' }));
  await sendNotes(db, notes);
});

// ---------- push notifications ----------
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { getMessaging } = require('firebase-admin/messaging');

// a phone tells which account it belongs to (one phone, one account: the last who logged in)
exports.savePushToken = onCall(OPTS, async (req) => {
  const uid = req.auth && req.auth.uid;
  const token = String((req.data && req.data.token) || '');
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করুন।');
  if (token.length < 20 || token.length > 4096) throw new HttpsError('invalid-argument', 'ঠিকানাটা সঠিক নয়।');
  const db = getFirestore();
  const others = await db.collection('pushTokens').where('tokens', 'array-contains', token).get();
  for (const d of others.docs) if (d.id !== uid) await d.ref.update({ tokens: d.data().tokens.filter((x) => x !== token) });
  const ref = db.doc(`pushTokens/${uid}`);
  const old = ((await ref.get()).data() || {}).tokens || [];
  await ref.set({ tokens: [...old.filter((x) => x !== token), token].slice(-5), at: Date.now() });
  return { ok: true };
});

// every new note (the bell) is also pushed to the person's phones
exports.pushNote = onDocumentCreated({ document: 'notes/{id}', region: 'asia-south1', maxInstances: 3 }, async (e) => {
  const n = e.data && e.data.data();
  if (!n || !n.to) return;
  const ref = getFirestore().doc(`pushTokens/${n.to}`);
  const tokens = ((await ref.get()).data() || {}).tokens || [];
  if (!tokens.length) return;
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    data: { id: e.params.id, title: String(n.title || ''), body: String(n.body || ''), link: String(n.link || '') },
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
  });
  // forget phones that no longer exist
  const dead = tokens.filter((t, i) => { const err = res.responses[i].error; return err && /not-registered|invalid-registration-token/.test(err.code); });
  if (dead.length) await ref.update({ tokens: tokens.filter((t) => !dead.includes(t)) });
});

// ---------- online payment ----------
Object.assign(exports, require('./pay'));

// ---------- SMS code for a forgotten password ----------
Object.assign(exports, require('./otp'));
// SMS about recharges and purchases
Object.assign(exports, require('./txsms'));
exports.smsReport = require('./smslog').report;

// ---------- tell the owner(s) ----------
async function owners(db) {
  const all = await db.collection('admins').get();
  return all.docs.filter((d) => d.data().role !== 'teacher').map((d) => d.id);
}
exports.topupAlert = onDocumentCreated({ document: 'topups/{id}', region: 'asia-south1', maxInstances: 2 }, async (e) => {
  const t = e.data && e.data.data();
  if (!t || t.status !== 'open') return;
  const db = getFirestore();
  await sendNotes(db, (await owners(db)).map((to) => ({ to, title: 'নতুন রিচার্জ রিকোয়েস্ট', body: `${String(t.name || 'ছাত্র').slice(0, 40)} · ${Number(t.amount) || 0} টাকা। চেক করুন।`, link: 'money' })));
});

// once a day: SMS balance below about 40 messages (a sign-up stops working at zero)
exports.smsBalanceAlert = onSchedule({ schedule: 'every day 10:00', timeZone: 'Asia/Dhaka', region: 'asia-south1', maxInstances: 1 }, async () => {
  const db = getFirestore();
  const k = (await db.doc('serverSecrets/bulksms').get()).data();
  if (!k || !k.apiKey) return;
  const out = await fetch(`https://bulksmsbd.net/api/getBalanceApi?api_key=${encodeURIComponent(k.apiKey)}`).then((r) => r.json()).catch(() => ({}));
  const balance = Number(out.balance);
  if (out.balance === undefined || balance >= 14) return;
  await sendNotes(db, (await owners(db)).map((to) => ({ to, title: 'SMS ব্যালেন্স কমে গেছে', body: `আছে ${balance} টাকা। রিচার্জ না করলে মোবাইল নম্বরে সাইনআপ বন্ধ হবে।`, link: 'money' })));
});

// real pages and sitemap for search engines
exports.seo = require('./seo').seo;
// model test marks checked on the server
Object.assign(exports, require('./exam'));
// the free weekly exam and its merit list
Object.assign(exports, require('./weekly'));
// engagement XP
Object.assign(exports, require('./engage'));
