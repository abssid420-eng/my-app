// A record of every SMS the app sends, and the owner's report of them. The database rules let no
// browser read smsLog; the report comes through this function, for the owner only.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

// purpose: signup | reset | pending | added | course | order | shipped | delivered | paid | owner | guardian.
// text: what the message said (an OTP code is never stored: the sender passes it already masked as ••••).
async function logSms(db, phone, purpose, ok, name = '', text = '', extra = {}) {
  try { await db.collection('smsLog').add({ phone, purpose, ok: !!ok, name: String(name).slice(0, 60), text: String(text || '').slice(0, 320), at: Date.now(), ...extra }); } catch (e) { console.error('smsLog', e); }
}

async function ownerOnly(req, db) {
  const uid = req.auth && req.auth.uid;
  const me = uid ? await db.doc(`admins/${uid}`).get() : null;
  if (!me || !me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক দেখতে পারবেন।');
}

// a sign-up or password code is never sent again: it is old, and its digits were not kept
const canResend = (r) => r && !r.ok && !r.resent && !['signup', 'reset'].includes(r.purpose) && r.text && !r.text.includes('••••');

// the owner sends failed messages again (up to 50 at a time); each try is logged as a new row
async function resendMany(db, req) {
  const ids = [...new Set(((req.data && req.data.ids) || []).map(String))].slice(0, 50);
  const { send } = require('./smssend');
  let sent = 0, failed = 0, skipped = 0;
  for (const id of ids) {
    const ref = db.doc(`smsLog/${id}`);
    const r = (await ref.get()).data();
    if (!canResend(r)) { skipped += 1; continue; }
    await ref.update({ resent: Date.now() });
    const ok = await send(db, r.phone, r.text, r.purpose, r.name, { always: true });
    await ref.update({ resentOk: !!ok });
    if (ok) sent += 1; else failed += 1;
  }
  return { sent, failed, skipped };
}

// with data.resend (a list of log ids) it sends those failed messages again instead of reporting
const report = onCall({ region: 'asia-south1', maxInstances: 1, timeoutSeconds: 120 }, async (req) => {
  const db = getFirestore();
  await ownerOnly(req, db);
  if (req.data && Array.isArray(req.data.resend)) return resendMany(db, { data: { ids: req.data.resend } });
  const days = Math.min(90, Math.max(1, Number(req.data && req.data.days) || 30));
  const snap = await db.collection('smsLog').where('at', '>=', Date.now() - days * 86400000).orderBy('at', 'desc').limit(1000).get();
  const rows = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  // which student each number belongs to (a sign-up code goes out before there is an account)
  const phones = [...new Set(rows.map((r) => r.phone))];
  const who = {};
  await Promise.all(phones.map(async (p) => {
    const acc = (await db.doc(`phones/${p}`).get()).data();
    if (!acc || !acc.uid) return;
    const u = (await db.doc(`users/${acc.uid}`).get()).data() || {};
    who[p] = { uid: acc.uid, name: u.name || '' };
  }));
  // what is left at BulkSMSBD (taka)
  let balance = null;
  const k = (await db.doc('serverSecrets/bulksms').get()).data();
  if (k && k.apiKey) {
    const out = await fetch(`https://bulksmsbd.net/api/getBalanceApi?api_key=${encodeURIComponent(k.apiKey)}`).then((x) => x.json()).catch(() => ({}));
    if (out.balance !== undefined && !Number.isNaN(Number(out.balance))) balance = Number(out.balance);
  }
  return { days, balance, rows: rows.map((r) => ({ ...r, canResend: canResend(r), uid: (who[r.phone] || {}).uid || '', name: (who[r.phone] || {}).name || r.name || '' })) };
});

module.exports = { logSms, report };
