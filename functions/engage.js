// Gathers a student's records and works out their engagement XP (xp.js). The day-by-day XP is kept in
// engagement/{uid}, which no browser can write.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const xp = require('./xp');

const DAY = 86400000;
const WEEKS = 12; // Friday exams looked at (older ones are already in the stored days)

async function gather(db, uid) {
  const [pDoc, logDoc, wDoc, uDoc] = await db.getAll(db.doc(`progress/${uid}`), db.doc(`examLog/${uid}`), db.doc(`wallets/${uid}`), db.doc(`users/${uid}`));
  const raw = pDoc.data() || {};
  const prog = raw.json ? JSON.parse(raw.json) : raw;
  const tests = ((logDoc.data() || {}).tries || []).filter((t) => t.n).map((t) => ({ at: t.at, pct: Math.round((t.score / t.n) * 100) }));
  const passes = [];
  const topics = [];
  for (const c of Object.values(prog.ch || {})) {
    const passed = Object.values(c.ex || {}).filter((e) => e.passed);
    const at = passed.flatMap((e) => (e.hist || []).map((h) => h.at)).filter(Boolean);
    if (passed.length && at.length) passes.push(Math.min(...at));
    for (const [topic, [tries, right]] of Object.entries(c.tp || {})) if (tries >= 5) topics.push({ topic, tries, pct: Math.round((right / tries) * 100) });
  }
  const fridays = [];
  for (let i = 0; i < WEEKS; i += 1) {
    const d = new Date(Date.now() + 6 * 3600000 - i * 7 * DAY);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 2) % 7));
    fridays.push(d.toISOString().slice(0, 10));
  }
  const refs = [...new Set(fridays)].flatMap((w) => ['hsc', 'ssc'].map((l) => ({ w, ref: db.doc(`weeklyExams/${w}_${l}/entries/${uid}`) })));
  const entries = await db.getAll(...refs.map((r) => r.ref));
  const exams = entries.map((e, i) => (e.exists && e.data().score >= 0 ? { week: refs[i].w, pct: Math.round((e.data().score / e.data().n) * 100) } : null)).filter(Boolean).sort((a, b) => a.week.localeCompare(b.week));
  const joins = Object.entries((wDoc.data() || {}).joined || {}).map(([id, at]) => ({ id, at }));
  const tot = prog.tot || {};
  return {
    user: uDoc.data() || {},
    data: {
      // only answers really tried (older days have no such count)
      days: Object.fromEntries(Object.entries(prog.days || {}).map(([d, n]) => [d, prog.good && d in prog.good ? prog.good[d] : n])),
      junk: Object.entries(prog.good || {}).filter(([d]) => Date.now() - Date.parse(d) < 7 * DAY).reduce((a, [d, n]) => a + Math.max(0, ((prog.days || {})[d] || 0) - n), 0),
      tests, passes, exams, joins, tried: tot.a || 0, right: tot.c || 0,
      weak: topics.filter((t) => t.pct < 60).sort((a, b) => a.pct - b.pct).slice(0, 3),
      strong: topics.filter((t) => t.pct >= 80).sort((a, b) => b.pct - a.pct).slice(0, 3),
    },
  };
}

exports.engage = onCall({ region: 'asia-south1', maxInstances: 3 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const db = getFirestore();
  const d = req.data || {};
  let who = uid;
  if (d.of) {
    const me = await db.doc(`admins/${uid}`).get();
    if (!me.exists) throw new HttpsError('permission-denied', 'শুধু স্টাফ দেখতে পারবেন।');
    who = String(d.of);
    if (who.includes('/')) throw new HttpsError('invalid-argument', 'ছাত্র পাওয়া যায়নি।');
  }
  const cfg = ((await db.doc('config/app').get()).data() || {}).xp;
  const { user, data } = await gather(db, who);
  const ref = db.doc(`engagement/${who}`);
  const stored = ((await ref.get()).data() || {}).ledger;
  const { ledger, ...r } = xp.engage(data, cfg, stored);
  await ref.set({ ledger, xp: r.xp, level: r.level.n, at: Date.now() });
  if (d.of) {
    const phone = ((((await db.doc('config/siteinfo').get()).data()) || {}).contact || {}).phone || undefined; // the number set in admin
    const name = user.name || 'আপনার সন্তান';
    r.report = { bn: xp.guardianReport(name, r, 'bn', phone), en: xp.guardianReport(user.name || 'your child', r, 'en', phone) };
    r.guardianPhone = user.parentPhone || '';
  }
  return r;
});
