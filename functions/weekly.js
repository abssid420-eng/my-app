// The free weekly exam: a new paper every Friday, the same for everyone of a class, with a merit list.
// The answers never leave the server until a student has handed in, so the list means something.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

const SIZE = 25; // questions in a paper
const MIN = 10; // a subject with fewer usable questions gets no exam
const MINUTES = 25;
const GRACE = 10; // minutes of slack for a slow phone

// Every subject has its own paper and its own merit list, so a student sits only for what they study.
// Nothing is open until the owner has seen the questions and approved them.
// the date of the latest Friday in Bangladesh
function weekId(now = Date.now()) {
  const d = new Date(now + 6 * 3600000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 2) % 7));
  return d.toISOString().slice(0, 10);
}
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const plain = (t) => typeof t === 'string' && t.trim() && !/<img|<table|data:|\$|\\\(/i.test(t);
const paperRef = (db, week, level, sid) => db.doc(`weeklyExams/${week}_${level}_${sid}`);

// the subjects of a class that have questions, with their chapter keys
async function subjects(db, level) {
  const { defaultCurriculum } = await import('./curriculum.mjs');
  const saved = (await db.doc('config/curriculum').get()).data();
  const cur = saved && saved.json ? JSON.parse(saved.json) : defaultCurriculum();
  const index = ((await db.doc('index/main').get()).data() || {}).chapters || {};
  return (((cur.levels || cur)[level] || {}).subjects || []).map((s) => ({
    sid: s.id,
    name: s.name,
    keys: (s.chapters || []).map((c) => `${level}_${s.id}_${c.id}`).filter((k) => (index[k] || {}).count),
  })).filter((s) => s.keys.length);
}

async function makePaper(db, keys) {
  const per = Math.max(5, Math.ceil(SIZE / Math.min(keys.length, 8)));
  const out = [];
  for (const key of shuffle(keys)) {
    if (out.length >= SIZE) break;
    const meta = (await db.doc(`chapters/${key}`).get()).data();
    if (!meta || meta.published !== true) continue;
    const part = (await db.doc(`chapters/${key}/parts/0`).get()).data();
    const all = part && part.json ? JSON.parse(part.json) : [];
    const good = shuffle(all.filter((q) => !q.stim && !q.img && plain(q.stem) && Array.isArray(q.opts) && q.opts.every(plain) && q.opts[q.ans] != null)).slice(0, per);
    out.push(...good.map((q) => ({ id: q.id, stem: q.stem, opts: q.opts, ans: q.ans })));
  }
  return out.slice(0, SIZE);
}

async function board(ref, uid) {
  const list = (await ref.collection('entries').where('score', '>=', 0).limit(3000).get()).docs.map((d) => ({ uid: d.id, ...d.data() }));
  list.sort((a, b) => b.score - a.score || a.took - b.took);
  const mine = list.findIndex((x) => x.uid === uid);
  return { total: list.length, rank: mine + 1, top: list.slice(0, 20).map((x) => ({ name: x.name, score: x.score, n: x.n, took: x.took, me: x.uid === uid })) };
}

// the home page shows the exam card when any subject of the class is approved this week
async function setFlag(db, week, level) {
  const list = await subjects(db, level);
  const docs = list.length ? await db.getAll(...list.map((s) => paperRef(db, week, level, s.sid))) : [];
  await db.doc('config/app').set({ [`weekly_${level}_${week}`]: docs.some((d) => d.exists && d.data().approved === true) }, { merge: true });
}

async function papers(db, week, level, list) {
  const docs = list.length ? await db.getAll(...list.map((s) => paperRef(db, week, level, s.sid))) : [];
  return list.map((s, i) => ({ ...s, ref: docs[i].ref, paper: docs[i].exists ? docs[i].data() : null }));
}

// the owner's side: every subject's state; see a paper, ask for other questions, approve or take back
async function desk(db, uid, d, level) {
  const me = await db.doc(`admins/${uid}`).get();
  if (!me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক পরীক্ষা অনুমোদন করতে পারবেন।');
  const week = weekId(Date.now() + (d.when === 'next' ? 7 * 86400000 : 0));
  const list = await subjects(db, level);
  const approve = (paper) => ({ ...paper, approved: true, approvedBy: uid, approvedAt: Date.now() });

  // approves every subject that has enough questions
  if (d.do === 'approveAll') {
    let n = 0;
    for (const s of await papers(db, week, level, list)) {
      if (s.paper && s.paper.approved) continue;
      const questions = s.paper ? s.paper.questions : await makePaper(db, s.keys);
      if (questions.length < MIN) continue;
      await s.ref.set(approve({ week, level, sid: s.sid, questions, at: Date.now() }));
      n += 1;
    }
    await setFlag(db, week, level);
    return { week, n };
  }

  const sid = String(d.sid || '');
  if (!sid) {
    const all = await papers(db, week, level, list);
    return { week, subjects: all.map((s) => ({ sid: s.sid, name: s.name, chapters: s.keys.length, approved: !!(s.paper && s.paper.approved), made: !!s.paper })) };
  }
  const subject = list.find((s) => s.sid === sid);
  if (!subject) throw new HttpsError('not-found', 'বিষয়টি পাওয়া যায়নি।');
  const ref = paperRef(db, week, level, sid);
  let paper = (await ref.get()).data();
  const joined = paper ? (await ref.collection('entries').count().get()).data().count : 0;
  if (d.do === 'remake' && joined) throw new HttpsError('failed-precondition', 'ছাত্র দিয়ে ফেলেছে, প্রশ্ন বদলানো যাবে না।');
  if (!paper || d.do === 'remake') {
    const questions = await makePaper(db, subject.keys);
    if (questions.length < MIN) return { week, name: subject.name, soon: true };
    paper = { week, level, sid, questions, approved: false, at: Date.now() };
    await ref.set(paper);
  }
  if (d.do === 'approve') {
    const keep = new Set(Array.isArray(d.keep) ? d.keep : []);
    const questions = joined ? paper.questions : paper.questions.filter((q) => keep.has(q.id));
    if (questions.length < MIN) throw new HttpsError('invalid-argument', 'কমপক্ষে ১০টি প্রশ্ন রাখুন।');
    paper = approve({ ...paper, questions });
    await ref.set(paper);
  }
  if (d.do === 'cancel') {
    paper = { ...paper, approved: false };
    await ref.set(paper);
  }
  if (d.do === 'approve' || d.do === 'cancel' || d.do === 'remake') await setFlag(db, week, level);
  return { week, name: subject.name, approved: paper.approved === true, joined, questions: paper.questions };
}

exports.weekly = onCall({ region: 'asia-south1', maxInstances: 3 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const db = getFirestore();
  const d = req.data || {};
  const level = d.level === 'ssc' ? 'ssc' : 'hsc';
  if (['draft', 'remake', 'approve', 'approveAll', 'cancel'].includes(d.do)) return desk(db, uid, d, level);
  const week = weekId();
  const sid = String(d.sid || '');

  // no subject chosen yet: the open ones, with what this student has already done
  if (!sid) {
    const open = (await papers(db, week, level, await subjects(db, level))).filter((s) => s.paper && s.paper.approved === true);
    const out = [];
    for (const s of open) {
      const e = (await s.ref.collection('entries').doc(uid).get()).data();
      out.push({ sid: s.sid, name: s.name, n: s.paper.questions.length, joined: (await s.ref.collection('entries').count().get()).data().count, score: e && e.score >= 0 ? e.score : null });
    }
    return { week, minutes: MINUTES, subjects: out };
  }

  if (!/^[\w-]{1,30}$/.test(sid)) throw new HttpsError('invalid-argument', 'বিষয়টি পাওয়া যায়নি।');
  const ref = paperRef(db, week, level, sid);
  const paper = (await ref.get()).data();
  if (!paper || paper.approved !== true) return { week, soon: true };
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