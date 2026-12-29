// A course lesson's exam quiz, marked on the server for the merit list (battle callable: do cqBoard).
// The browser sends only the picks; the marks (with the lesson's negative marking) are worked out here
// from courseContent, and courseBoard is written here (no browser may write it). First try only.
const { HttpsError } = require('firebase-functions/v2/https');

const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg); };
const lid = (x, i, j) => x.id || `l${i}_${j}`;
const sections = (c) => (c && c.sections ? c.sections : c && c.lessons ? [{ lessons: c.lessons }] : []);

async function enrolled(db, uid, cid, content) {
  const w = (await db.doc(`wallets/${uid}`).get()).data() || {};
  const paid = Object.keys(w.paid || {});
  const t = new Date(Date.now() + 6 * 3600000);
  const month = `course_${cid}_m${t.getUTCFullYear()}-${t.getUTCMonth() + 1}`;
  const keys = [...(content.keys || [`course_${cid}`]), month];
  if (!keys.some((k) => paid.includes(k))) return false;
  const c = (await db.doc(`courses/${cid}`).get()).data() || {};
  return !c.accessUntil || Date.now() < c.accessUntil;
}

async function board(db, uid, d) {
  const cid = String(d.cid || ''); const id = String(d.lid || '');
  if (!/^[\w-]{2,60}$/.test(cid) || !/^[\w-]{1,60}$/.test(id)) bad('পরীক্ষাটি পাওয়া যায়নি।', 'invalid-argument');
  const content = (await db.doc(`courseContent/${cid}`).get()).data();
  if (!content) bad('কোর্সটি পাওয়া যায়নি।', 'not-found');
  if (!(await enrolled(db, uid, cid, content))) bad('এই কোর্সে ভর্তি নেই।', 'permission-denied');
  let l = null;
  sections(content).forEach((s, i) => (s.lessons || []).forEach((x, j) => { if (lid(x, i, j) === id) l = x; }));
  if (!l) bad('পরীক্ষাটি পাওয়া যায়নি।', 'not-found');
  let quiz = l.quiz || [];
  if ((l.qdoc || []).length) quiz = (await Promise.all(l.qdoc.map((x) => db.doc(`courseContent/${x}`).get()))).flatMap((x) => (x.data() || {}).quiz || []);
  if (!quiz.length) bad('এই পাঠে পরীক্ষা নেই।');
  const ref = db.doc(`courseBoard/${cid}_${id}_${uid}`);
  if ((await ref.get()).exists) return { first: false };
  const raw = Array.isArray(d.picks) ? d.picks : [];
  const mark = Number(l.mark) > 0 ? Number(l.mark) : 1;
  let right = 0; let wrong = 0;
  quiz.forEach((q, i) => { const p = raw[i]; if (!Number.isInteger(p) || p < 0) return; if (p === q.a) right++; else wrong++; });
  const s = Math.max(0, +(right * mark - wrong * (Number(l.neg) || 0)).toFixed(2));
  const n = +(quiz.length * mark).toFixed(2);
  // the time is the browser's, but never less than a second a question nor more than the quiz allows
  const mins = Number(l.qtime) || Math.ceil(quiz.length);
  const secs = Math.min(mins * 60, Math.max(quiz.length, Math.round(Number(d.secs) || 0)));
  const u = (await db.doc(`users/${uid}`).get()).data() || {};
  const row = { cid, lid: id, uid, name: String(d.name || u.name || 'ছাত্র').slice(0, 60), s, n, secs, at: Date.now() };
  await db.runTransaction(async (t) => { if ((await t.get(ref)).exists) return; t.set(ref, row); });
  return { first: true, s, n };
}

module.exports = { cquizRules: { board } };
