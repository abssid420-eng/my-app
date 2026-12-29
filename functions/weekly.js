// The free Friday exam, one paper for each student: made from the chapters that student practised for it,
// for those who practised more than 100. The count runs Saturday to Thursday; for someone who sat the
// last exam it starts again right after that exam. The owner only says whether the exam is held on a
// Friday. The answers never leave the server until the student has handed in.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

const rewards = require('./rewards');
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
// MCQ practised this week, as the phone reports it: each question once, and never more than a real week can hold
// (the count raises the leaderboard point, so a changed phone must not be able to make it up)
const WEEK_MAX = 1400; // 200 a day
const count = (map) => Math.min(WEEK_MAX, Object.values(map).reduce((a, x) => a + (Array.isArray(x) ? new Set(x.filter((id) => Number.isInteger(id) || (typeof id === 'string' && /^[\w.-]{1,60}$/.test(id)))).size : 0), 0));

async function progressOf(db, uid) {
  const d = (await db.doc(`progress/${uid}`).get()).data() || {};
  return d.json ? JSON.parse(d.json) : d;
}

// the numbers the owner can change (config/app.exam): questions = minutes = size
const settings = async (db) => rewards.config((((await db.doc('config/app').get()).data()) || {}).exam);

// The paper comes from the chapters the student practised this week, in the same share as the practice,
// but the questions are drawn from the whole chapter: a phone that reports only a few questions whose
// answers it has noted cannot choose its own paper.
async function makePaper(db, map, size) {
  const slots = shuffle(Object.entries(map).flatMap(([key, ids]) => ids.map(() => key)));
  const banks = new Map();
  const out = [];
  const used = new Set();
  for (const key of slots) {
    if (out.length >= size) break;
    if (!banks.has(key)) {
      const meta = (await db.doc(`chapters/${key}`).get()).data();
      const all = [];
      for (let i = 0; meta && meta.published === true && i < (meta.parts || 0); i++) {
        const p = (await db.doc(`chapters/${key}/parts/${i}`).get()).data();
        if (p && p.json) all.push(...JSON.parse(p.json));
      }
      banks.set(key, shuffle(all.filter((q) => !q.stim && Array.isArray(q.opts) && q.opts[q.ans] != null)));
    }
    const q = banks.get(key).find((x) => !used.has(`${key}|${x.id}`));
    if (!q) continue;
    used.add(`${key}|${q.id}`);
    out.push({ id: q.id, stem: q.stem, opts: q.opts, ans: q.ans });
  }
  return out;
}

// the latest Friday that has already come (today counts), in Bangladesh
const lastFriday = () => friday(Date.now() - 6 * 24 * HOUR);

// everyone who handed in, both classes, with their leaderboard point
async function players(db, week) {
  const out = [];
  for (const level of ['hsc', 'ssc']) {
    const list = await db.collection(`weeklyExams/${week}_${level}/entries`).where('score', '>=', 0).limit(5000).get();
    list.docs.forEach((d) => { const e = d.data(); out.push({ uid: d.id, level, name: e.name, score: e.score, n: e.n, mcq: e.mcq || 0, took: e.took || 0 }); });
  }
  return out;
}

const badgesOf = async (db, uid) => ((await db.doc(`examStats/${uid}`).get()).data()) || { gold: 0, silver: 0, bronze: 0, top10: 0, wins: 0, points: 0 };

// the two boards of a week: the whole academy and one class
async function ranking(db, uid, week, level) {
  const cfg = await settings(db);
  const calc = rewards.calculateWeeklyRewards(await players(db, week), cfg);
  const paid = (((await db.doc(`weeklyExams/${week}`).get()).data()) || {}).paid === true;
  const reward = (list) => new Map(list.map((x) => [x.uid, x.reward]));
  const table = async (list, winners) => {
    const won = reward(winners);
    const row = (p, i) => ({ rank: i + 1, id: p.uid, me: p.uid === uid, name: p.name, level: p.level, score: p.score, n: p.n, mcq: p.mcq, point: p.point, reward: won.get(p.uid) || 0 });
    const rows = list.map(row);
    const shown = rows.slice(0, 20);
    const mine = rows.find((r) => r.me) || null;
    for (const r of shown.slice(0, 10)) r.badges = await badgesOf(db, r.id);
    return { total: rows.length, top: shown, mine };
  };
  const universal = await table(calc.players, calc.universal);
  const mineClass = await table(calc.players.filter((p) => p.level === level), calc.classes[level] || []);
  return { week, paid, today: todayBd() === week, universal, class: mineClass, myReward: calc.totals[uid] || null, minAccuracy: cfg.minAccuracy, minMcq: cfg.minMcq, badges: await badgesOf(db, uid) };
}

// adds each winner's points to the gift balance of the wallet, once, and counts the badges
async function payOut(db, week, by) {
  const cfg = await settings(db);
  const calc = rewards.calculateWeeklyRewards(await players(db, week), cfg);
  const rankOf = new Map(calc.universal.map((x) => [x.uid, x.rank]));
  Object.values(calc.classes).forEach((list) => list.forEach((x) => { if (!rankOf.has(x.uid)) rankOf.set(x.uid, 100 + x.rank); }));
  let people = 0;
  let total = 0;
  for (const [uid, won] of Object.entries(calc.totals)) {
    const amount = cfg.pointsPerTaka > 0 ? Math.floor(won.total / cfg.pointsPerTaka) : 0;
    if (amount <= 0) continue;
    const txRef = db.doc(`walletTx/exam_${week}_${uid}`);
    const done = await db.runTransaction(async (t) => {
      if ((await t.get(txRef)).exists) return false;
      const wRef = db.doc(`wallets/${uid}`);
      const sRef = db.doc(`examStats/${uid}`);
      const w = { balance: 0, planUntil: 0, plan: '', free: [], joined: {}, lastJoin: '', paid: {}, lastPaid: '', ...((await t.get(wRef)).data() || {}) };
      const s = { gold: 0, silver: 0, bronze: 0, top10: 0, wins: 0, points: 0, ...((await t.get(sRef)).data() || {}) };
      const rank = rankOf.get(uid);
      if (rank === 1) s.gold += 1; else if (rank === 2) s.silver += 1; else if (rank === 3) s.bronze += 1;
      if (rank <= 10) s.top10 += 1;
      s.wins += 1;
      s.points += won.total;
      s.last = { week, rank, reward: won.total };
      w.bonus = (w.bonus || 0) + amount;
      w.updatedAt = Date.now();
      t.set(wRef, w);
      t.set(sRef, s);
      t.set(txRef, { uid, amount, kind: 'reward', note: `সাপ্তাহিক পরীক্ষার পুরস্কার (ইউনিভার্সাল ${won.universal} + ক্লাস ${won.class})`, by: 'Orbit Academy', balance: w.balance, at: Date.now() });
      t.set(db.collection('notes').doc(), { to: uid, title: 'অভিনন্দন! পুরস্কার পেয়েছ', body: `সাপ্তাহিক পরীক্ষায় তুমি ${won.total} পয়েন্ট জিতেছ।`, link: '#/ranking', read: false, at: Date.now() });
      return true;
    });
    if (done) { people += 1; total += amount; }
  }
  await db.doc(`weeklyExams/${week}`).set({ paid: true, paidAt: Date.now(), paidBy: by }, { merge: true });
  return { week, people, total };
}

// the owner's side: is the exam held this Friday; the last exam's rewards
async function desk(db, uid, d) {
  const me = await db.doc(`admins/${uid}`).get();
  if (!me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক এটা করতে পারবেন।');
  const past = lastFriday();
  if (d.do === 'pay') {
    if (todayBd() === past) throw new HttpsError('failed-precondition', 'শুক্রবার শেষ হওয়ার পর পুরস্কার পাঠানো যাবে।');
    return payOut(db, past, uid);
  }
  const week = friday(Date.now() + (d.when === 'next' ? 7 * 24 * HOUR : 0));
  const ref = db.doc(`weeklyExams/${week}`);
  if (d.do === 'approve' || d.do === 'cancel') await ref.set({ approved: d.do === 'approve', by: uid, at: Date.now() }, { merge: true });
  const cfg = await settings(db);
  const approved = ((await ref.get()).data() || {}).approved === true;
  let ready = 0;
  let practising = 0;
  const all = await db.collection('progress').limit(2000).get();
  for (const doc of all.docs) {
    const data = doc.data();
    const p = data.json ? JSON.parse(data.json) : data;
    const n = p.wk && p.wk.id === week ? count(p.wk.q || {}) : 0;
    if (n > cfg.minMcq) ready += 1; else if (n) practising += 1;
  }
  const list = await players(db, week);
  const lastList = past === week ? list : await players(db, past);
  const calc = rewards.calculateWeeklyRewards(lastList, cfg);
  const last = {
    week: past,
    paid: (((await db.doc(`weeklyExams/${past}`).get()).data()) || {}).paid === true,
    open: todayBd() === past,
    joined: lastList.length,
    budget: calc.budget,
    spent: calc.spent,
    winners: Object.entries(calc.totals).map(([u, x]) => ({ name: (calc.players.find((p) => p.uid === u) || {}).name, ...x })).sort((a, b) => b.total - a.total).slice(0, 30),
  };
  return { week, approved, ready, practising, joined: list.length, need: cfg.minMcq, config: cfg, last };
}

exports.weekly = onCall({ region: 'asia-south1', maxInstances: 3 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const db = getFirestore();
  const d = req.data || {};
  if (['desk', 'approve', 'cancel', 'pay'].includes(d.do)) return desk(db, uid, d);

  const level = d.level === 'ssc' ? 'ssc' : 'hsc';
  if (d.do === 'ranking') return ranking(db, uid, lastFriday(), level);
  // the student's own badges, for the home banner and the profile
  if (d.do === 'mine') return { badges: await badgesOf(db, uid), week: lastFriday() };

  const cfg = await settings(db);
  const week = friday();
  const ref = db.doc(`weeklyExams/${week}_${level}`);
  const mine = ref.collection('entries').doc(uid);
  const entry = (await mine.get()).data();
  const done = async (e) => ({ week, done: true, today: todayBd() === week, score: e.score, n: e.n, mcq: e.mcq, point: rewards.point(e.score, e.mcq), answers: e.paper.map((q) => ({ stem: q.stem, right: q.opts[q.ans] })) });
  if (entry && entry.score >= 0) return done(entry);

  const approved = ((await db.doc(`weeklyExams/${week}`).get()).data() || {}).approved === true;
  const map = practised(await progressOf(db, uid), week, level);
  const state = { week, approved, today: todayBd() === week, solved: count(map), need: cfg.minMcq, n: cfg.size, minutes: cfg.size, started: !!entry };
  if (d.do !== 'start' && d.do !== 'submit') return state;

  const send = (e) => ({ week, start: e.start, end: e.start + e.paper.length * 60000, questions: e.paper.map((q) => ({ id: q.id, stem: q.stem, opts: q.opts })) });
  if (d.do === 'start') {
    if (!state.today || (!approved && !entry)) throw new HttpsError('failed-precondition', 'পরীক্ষা এখন খোলা নেই।');
    if (entry) return send(entry);
    if (state.solved <= cfg.minMcq) throw new HttpsError('failed-precondition', `${cfg.minMcq}টির বেশি MCQ করলে পরীক্ষা দিতে পারবে।`);
    const paper = await makePaper(db, map, cfg.size);
    if (paper.length < 10) throw new HttpsError('failed-precondition', 'তোমার পড়া প্রশ্ন থেকে পরীক্ষা বানানো গেল না।');
    const u = (await db.doc(`users/${uid}`).get()).data() || {};
    const made = { name: String(u.name || 'শিক্ষার্থী').slice(0, 40), start: Date.now(), score: -1, mcq: state.solved, paper };
    await mine.set(made);
    return send(made);
  }
  // handing in also works a few minutes past midnight for a paper started in time
  if (!entry) throw new HttpsError('failed-precondition', 'আগে পরীক্ষা শুরু করো।');
  const picks = Array.isArray(d.picks) ? d.picks : [];
  const late = Date.now() > entry.start + (entry.paper.length + GRACE) * 60000;
  const score = late ? 0 : entry.paper.reduce((a, q, i) => a + (picks[i] != null && picks[i] === q.opts[q.ans] ? 1 : 0), 0);
  const e = { ...entry, score, n: entry.paper.length, took: Math.round((Date.now() - entry.start) / 1000), at: Date.now() };
  await mine.set(e);
  return done(e);
});