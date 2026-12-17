// The free Friday exam, one paper for each student: made from the MCQ that student practised for it,
// for those who practised more than 100. The count runs Saturday to Thursday; for someone who sat the
// last exam it starts again right after that exam. The owner only says whether the exam is held on a
// Friday. The answers never leave the server until the student has handed in.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

const NEED = 100; // more than this many different MCQ
const SIZE = 25;
const MINUTES = 25;
const GRACE = 10; // minutes of slack for a slow phone
const HOUR = 3600000;

const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
// the Friday on or after today, in Bangladesh
function friday(now = Date.now()) {
  const d = new Date(now + 6 * HOUR);
  d.setUTCDate(d.getUTCDate() + ((5 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}
const todayBd = () => new Date(Date.now() + 6 * HOUR).toISOString().slice(0, 10);

// { chapterKey: [question ids] } practised for this Friday's exam, for one class
function practised(progress, week, level) {
  const wk = (progress && progress.wk) || {};
  if (wk.id !== week) return {};
  return Object.fromEntries(Object.entries(wk.q || {}).filter(([key]) => key.startsWith(`${level}_`)));
}
const count = (map) => Object.values(map).reduce((a, x) => a + x.length, 0);

async function progressOf(db, uid) {
  const d = (await db.doc(`progress/${uid}`).get()).data() || {};
  return d.json ? JSON.parse(d.json) : d;
}

async function makePaper(db, map) {
  const picks = shuffle(Object.entries(map).flatMap(([key, ids]) => ids.map((id) => ({ key, id }))));
  const banks = new Map();
  const out = [];
  for (const { key, id } of picks) {
    if (out.length >= SIZE) break;
    if (!banks.has(key)) {
      const meta = (await db.doc(`chapters/${key}`).get()).data();
      const all = [];
      for (let i = 0; meta && meta.published === true && i < (meta.parts || 0); i++) {
        const p = (await db.doc(`chapters/${key}/parts/${i}`).get()).data();
        if (p && p.json) all.push(...JSON.parse(p.json));
      }
      banks.set(key, new Map(all.map((q) => [q.id, q])));
    }
    const q = banks.get(key).get(id);
    if (q && !q.stim && Array.isArray(q.opts) && q.opts[q.ans] != null) out.push({ id: q.id, stem: q.stem, opts: q.opts, ans: q.ans });
  }
  return out;
}

async function board(ref, uid) {
  const list = (await ref.collection('entries').where('score', '>=', 0).limit(3000).get()).docs.map((d) => ({ uid: d.id, ...d.data() }));
  list.sort((a, b) => b.score / b.n - a.score / a.n || a.took - b.took);
  const mine = list.findIndex((x) => x.uid === uid);
  return { total: list.length, rank: mine + 1, top: list.slice(0, 20).map((x) => ({ name: x.name, score: x.score, n: x.n, took: x.took, me: x.uid === uid })) };
}

// the owner's side: is the exam held this Friday, and how many are ready for it
async function desk(db, uid, d) {
  const me = await db.doc(`admins/${uid}`).get();
  if (!me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক পরীক্ষা অনুমোদন করতে পারবেন।');
  const week = friday(Date.now() + (d.when === 'next' ? 7 * 24 * HOUR : 0));
  const ref = db.doc(`weeklyExams/${week}`);
  if (d.do === 'approve' || d.do === 'cancel') await ref.set({ approved: d.do === 'approve', by: uid, at: Date.now() }, { merge: true });
  const approved = ((await ref.get()).data() || {}).approved === true;
  let ready = 0;
  let practising = 0;
  const all = await db.collection('progress').limit(2000).get();
  for (const doc of all.docs) {
    const data = doc.data();
    const p = data.json ? JSON.parse(data.json) : data;
    const n = p.wk && p.wk.id === week ? count(p.wk.q || {}) : 0;
    if (n > NEED) ready += 1; else if (n) practising += 1;
  }
  let joined = 0;
  for (const level of ['hsc', 'ssc']) joined += (await db.collection(`weeklyExams/${week}_${level}/entries`).count().get()).data().count;
  return { week, approved, ready, practising, joined, need: NEED };
}

exports.weekly = onCall({ region: 'asia-south1', maxInstances: 3 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const db = getFirestore();
  const d = req.data || {};
  if (['desk', 'approve', 'cancel'].includes(d.do)) return desk(db, uid, d);

  const level = d.level === 'ssc' ? 'ssc' : 'hsc';
  const week = friday();
  const ref = db.doc(`weeklyExams/${week}_${level}`);
  const mine = ref.collection('entries').doc(uid);
  const entry = (await mine.get()).data();
  const done = async (e) => ({ week, done: true, today: todayBd() === week, score: e.score, n: e.n, answers: e.paper.map((q) => ({ stem: q.stem, right: q.opts[q.ans] })), ...(await board(ref, uid)) });
  if (entry && entry.score >= 0) return done(entry);

  const approved = ((await db.doc(`weeklyExams/${week}`).get()).data() || {}).approved === true;
  const map = practised(await progressOf(db, uid), week, level);
  const state = { week, approved, today: todayBd() === week, solved: count(map), need: NEED, n: SIZE, minutes: MINUTES, started: !!entry };
  if (d.do !== 'start' && d.do !== 'submit') return state;

  const send = (e) => ({ week, start: e.start, end: e.start + MINUTES * 60000, questions: e.paper.map((q) => ({ id: q.id, stem: q.stem, opts: q.opts })) });
  if (d.do === 'start') {
    if (!state.today || (!approved && !entry)) throw new HttpsError('failed-precondition', 'পরীক্ষা এখন খোলা নেই।');
    if (entry) return send(entry);
    if (state.solved <= NEED) throw new HttpsError('failed-precondition', `${NEED}টির বেশি MCQ করলে পরীক্ষা দিতে পারবে।`);
    const paper = await makePaper(db, map);
    if (paper.length < 10) throw new HttpsError('failed-precondition', 'তোমার পড়া প্রশ্ন থেকে পরীক্ষা বানানো গেল না।');
    const u = (await db.doc(`users/${uid}`).get()).data() || {};
    const made = { name: String(u.name || 'শিক্ষার্থী').slice(0, 40), start: Date.now(), score: -1, paper };
    await mine.set(made);
    return send(made);
  }
  // handing in also works a few minutes past midnight for a paper started in time
  if (!entry) throw new HttpsError('failed-precondition', 'আগে পরীক্ষা শুরু করো।');
  const picks = Array.isArray(d.picks) ? d.picks : [];
  const late = Date.now() > entry.start + (MINUTES + GRACE) * 60000;
  const score = late ? 0 : entry.paper.reduce((a, q, i) => a + (picks[i] != null && picks[i] === q.opts[q.ans] ? 1 : 0), 0);
  const e = { ...entry, score, n: entry.paper.length, took: Math.round((Date.now() - entry.start) / 1000), at: Date.now() };
  await mine.set(e);
  return done(e);
});
