// The free weekly exam: a new paper every Friday, the same for everyone of a class, with a merit list.
// The answers never leave the server until a student has handed in, so the list means something.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

const PER_CHAPTER = 5;
const CHAPTERS = 5;
const MINUTES = 25;
const GRACE = 10; // minutes of slack for a slow phone

// the date of the latest Friday in Bangladesh
function weekId(now = Date.now()) {
  const d = new Date(now + 6 * 3600000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 2) % 7));
  return d.toISOString().slice(0, 10);
}
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const plain = (t) => typeof t === 'string' && t.trim() && !/<img|<table|data:|\$|\\\(/i.test(t);

async function makePaper(db, level) {
  const index = ((await db.doc('index/main').get()).data() || {}).chapters || {};
  const keys = shuffle(Object.keys(index).filter((k) => k.startsWith(`${level}_`) && !k.includes('.') && index[k].count));
  const out = [];
  let used = 0;
  for (const key of keys) {
    if (used >= CHAPTERS) break;
    const meta = (await db.doc(`chapters/${key}`).get()).data();
    if (!meta || meta.published !== true) continue;
    const part = (await db.doc(`chapters/${key}/parts/0`).get()).data();
    const all = part && part.json ? JSON.parse(part.json) : [];
    const good = shuffle(all.filter((q) => !q.stim && !q.img && plain(q.stem) && Array.isArray(q.opts) && q.opts.every(plain) && q.opts[q.ans] != null)).slice(0, PER_CHAPTER);
    if (!good.length) continue;
    used += 1;
    out.push(...good.map((q) => ({ id: q.id, stem: q.stem, opts: q.opts, ans: q.ans })));
  }
  return out;
}

async function board(ref, uid) {
  const list = (await ref.collection('entries').where('score', '>=', 0).limit(3000).get()).docs.map((d) => ({ uid: d.id, ...d.data() }));
  list.sort((a, b) => b.score - a.score || a.took - b.took);
  const mine = list.findIndex((x) => x.uid === uid);
  return { total: list.length, rank: mine + 1, top: list.slice(0, 20).map((x) => ({ name: x.name, score: x.score, n: x.n, took: x.took, me: x.uid === uid })) };
}

exports.weekly = onCall({ region: 'asia-south1', maxInstances: 3 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const db = getFirestore();
  const d = req.data || {};
  const level = d.level === 'ssc' ? 'ssc' : 'hsc';
  const week = weekId();
  const ref = db.doc(`weeklyExams/${week}_${level}`);
  let paper = (await ref.get()).data();
  if (!paper) {
    const questions = await makePaper(db, level);
    if (questions.length < 10) return { week, soon: true };
    // two first visitors at once: the first paper wins
    paper = await db.runTransaction(async (t) => {
      const have = (await t.get(ref)).data();
      if (have) return have;
      const made = { week, level, questions, at: Date.now() };
      t.set(ref, made);
      return made;
    });
  }
  const mine = ref.collection('entries').doc(uid);
  const entry = (await mine.get()).data();
  const review = () => paper.questions.map((q) => ({ stem: q.stem, right: q.opts[q.ans] }));
  const done = async (e) => ({ week, done: true, score: e.score, n: e.n, answers: review(), ...(await board(ref, uid)) });
  if (entry && entry.score >= 0) return done(entry);

  if (d.do === 'start') {
    const start = (entry && entry.start) || Date.now();
    if (!entry) {
      const u = (await db.doc(`users/${uid}`).get()).data() || {};
      await mine.set({ name: String(u.name || 'শিক্ষার্থী').slice(0, 40), start, score: -1 });
    }
    return { week, start, end: start + MINUTES * 60000, questions: paper.questions.map((q) => ({ id: q.id, stem: q.stem, opts: q.opts })) };
  }
  if (d.do === 'submit') {
    if (!entry) throw new HttpsError('failed-precondition', 'আগে পরীক্ষা শুরু করো।');
    const picks = Array.isArray(d.picks) ? d.picks : [];
    const late = Date.now() > entry.start + (MINUTES + GRACE) * 60000;
    const score = late ? 0 : paper.questions.reduce((a, q, i) => a + (picks[i] != null && picks[i] === q.opts[q.ans] ? 1 : 0), 0);
    const e = { ...entry, score, n: paper.questions.length, took: Math.round((Date.now() - entry.start) / 1000), at: Date.now() };
    await mine.set(e);
    return done(e);
  }
  return { week, n: paper.questions.length, minutes: MINUTES, started: !!entry, joined: (await ref.collection('entries').count().get()).data().count };
});
