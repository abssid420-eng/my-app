// A record of every SMS the app sends, and the owner's report of them. The database rules let no
// browser read smsLog; the report comes through this function, for the owner only.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

// purpose: signup | reset | pending | added | course | order. The code or text is never stored.
async function logSms(db, phone, purpose, ok, name = '') {
  try { await db.collection('smsLog').add({ phone, purpose, ok: !!ok, name: String(name).slice(0, 60), at: Date.now() }); } catch (e) { console.error('smsLog', e); }
}

const report = onCall({ region: 'asia-south1', maxInstances: 1 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  const db = getFirestore();
  const me = uid ? await db.doc(`admins/${uid}`).get() : null;
  if (!me || !me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক দেখতে পারবেন।');
  const days = Math.min(90, Math.max(1, Number(req.data && req.data.days) || 30));
  const snap = await db.collection('smsLog').where('at', '>=', Date.now() - days * 86400000).orderBy('at', 'desc').limit(1000).get();
  const rows = snap.docs.map((d) => d.data());
  // which student each number belongs to (a sign-up code goes out before there is an account)
  const phones = [...new Set(rows.map((r) => r.phone))];
  const who = {};
  await Promise.all(phones.map(async (p) => {
    const acc = (await db.doc(`phones/${p}`).get()).data();
    if (!acc || !acc.uid) return;
    const u = (await db.doc(`users/${acc.uid}`).get()).data() || {};
    who[p] = { uid: acc.uid, name: u.name || '' };
  }));
  return { days, rows: rows.map((r) => ({ ...r, uid: (who[r.phone] || {}).uid || '', name: (who[r.phone] || {}).name || r.name || '' })) };
});

module.exports = { logSms, report };
