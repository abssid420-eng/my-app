// Model test marks worked out again on the server, from the question bank, and kept where no browser can
// write (examLog/{uid}). The guardian report and the owner use these, so a changed page cannot invent a
// score. (It cannot stop a student from looking an answer up: practice needs the answers on the phone.)
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

const KEEP = 60;

async function bank(db, key) {
  const meta = (await db.doc(`chapters/${key}`).get()).data();
  if (!meta) return null;
  const all = [];
  for (let i = 0; i < (meta.parts || 0); i++) {
    const p = (await db.doc(`chapters/${key}/parts/${i}`).get()).data();
    if (p && p.json) all.push(...JSON.parse(p.json));
  }
  return new Map(all.map((q) => [q.id, q]));
}

exports.verifyExam = onCall({ region: 'asia-south1', maxInstances: 3 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const db = getFirestore();
  const d = req.data || {};

  // a student's own report: the checked marks and their own lines of the day-by-day record (never anyone else's)
  if (d.self) {
    const days = (Array.isArray(d.days) ? d.days : []).map(String).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(0, 60);
    const daily = {};
    await Promise.all(days.map(async (day) => { const u = (((await db.doc(`daily/${day}`).get()).data()) || {}).users || {}; daily[day] = u[uid] ? { [uid]: u[uid] } : {}; }));
    return { tries: (((await db.doc(`examLog/${uid}`).get()).data()) || {}).tries || [], daily };
  }
  // staff read a student's checked marks
  if (d.of) {
    const me = await db.doc(`admins/${uid}`).get();
    if (!me.exists) throw new HttpsError('permission-denied', 'শুধু স্টাফ দেখতে পারবেন।');
    const of = String(d.of);
    if (of.includes('/')) throw new HttpsError('invalid-argument', 'ছাত্র পাওয়া যায়নি।');
    return { tries: (((await db.doc(`examLog/${of}`).get()).data()) || {}).tries || [] };
  }

  const key = String(d.key || '');
  const answers = Array.isArray(d.answers) ? d.answers.slice(0, 120) : [];
  if (!/^[\w.-]{5,60}$/.test(key) || !answers.length) throw new HttpsError('invalid-argument', 'পরীক্ষার তথ্য ঠিক নেই।');
  const qs = await bank(db, key);
  if (!qs) throw new HttpsError('not-found', 'অধ্যায়টি পাওয়া যায়নি।');
  const seen = new Set();
  let score = 0;
  let n = 0;
  for (const a of answers) {
    const q = a && qs.get(a.id);
    if (!q) continue;
    n += 1; // a chapter with few questions repeats them, so a repeat is counted again
    if (a.pick != null && a.pick === q.opts[q.ans]) score += 1;
    seen.add(a.id);
  }
  const ref = db.doc(`examLog/${uid}`);
  await db.runTransaction(async (t) => {
    const tries = (((await t.get(ref)).data()) || {}).tries || [];
    t.set(ref, { tries: [{ key, mode: String(d.mode || '').slice(0, 20), score, n, u: seen.size, at: Date.now() }, ...tries].slice(0, KEEP) });
  });
  return { score, n };
});
