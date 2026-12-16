// Server code (Blaze plan). Only things a browser must never be allowed to do by itself.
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
