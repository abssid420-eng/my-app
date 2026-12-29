// A teacher's exam, taken through the server (reached through the battle callable: do texStart / texSubmit).
// The student gets the MCQ without the right answers, the clock is kept here (texRun/{eid}_{uid}, closed
// to browsers), and the marks are worked out here and written to tsubs, which no browser may create.
// The answers open to the student only after hand-in (firestore.rules texamQs), as the teacher chose.
const { HttpsError } = require('firebase-functions/v2/https');

const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg); };
const GRACE = 2 * 60000; // a slow network after the clock ran out
const overdue = (e, now) => e.due && now > new Date(e.due + 'T23:59:59+06:00').getTime();
// what the student may see of a question while answering
const face = (q) => { const x = { ...q }; delete x.ans; delete x.expl; delete x.a; return x; };

async function load(db, uid, id) {
  if (!/^[\w-]{6,60}$/.test(id)) bad('পরীক্ষাটি পাওয়া যায়নি।', 'invalid-argument');
  const e = (await db.doc(`texams/${id}`).get()).data();
  if (!e || !(e.to || []).includes(uid)) bad('পরীক্ষাটি পাওয়া যায়নি।', 'not-found');
  const sid = `${id}_${uid}`;
  if ((await db.doc(`tsubs/${sid}`).get()).exists) bad('এই পরীক্ষা আগেই জমা দিয়েছ।');
  const qd = (await db.doc(`texamQs/${id}`).get()).data() || {};
  return { e, qd, sid, runRef: db.doc(`texRun/${sid}`) };
}

// start (or go on with) the exam: the questions without answers and the time it ends
async function start(db, uid, id) {
  const now = Date.now();
  const { e, qd, runRef } = await load(db, uid, id);
  let run = (await runRef.get()).data();
  if (!run) {
    if (overdue(e, now)) bad('শেষ তারিখ পার হয়ে গেছে — এই পরীক্ষা আর দেওয়া যাবে না।');
    run = { uid, eid: id, start: now, end: now + Math.max(1, Number(e.minutes) || 30) * 60000 };
    await runRef.set(run);
  }
  return { start: run.start, end: run.end, mcq: (qd.mcq || []).map(face), cq: qd.cq || [] };
}

// hand in: picks in the teacher's order (option index in the teacher's order, -1 = none)
async function submit(db, uid, id, d) {
  const now = Date.now();
  const { e, qd, sid, runRef } = await load(db, uid, id);
  const run = (await runRef.get()).data();
  if (!run) bad('পরীক্ষাটি শুরু করা হয়নি।');
  const mcq = qd.mcq || [];
  const late = now > run.end + GRACE;
  const raw = Array.isArray(d.picks) ? d.picks : [];
  // answers sent after the time (and its grace) are not counted
  const picks = mcq.map((q, i) => (!late && Number.isInteger(raw[i]) && raw[i] >= 0 && raw[i] < (q.opts || []).length ? raw[i] : -1));
  const score = mcq.reduce((a, q, i) => a + (picks[i] === q.ans ? 1 : 0), 0);
  const nPages = (await db.collection(`tsubs/${sid}/pages`).get()).size;
  const u = (await db.doc(`users/${uid}`).get()).data() || {};
  const sub = {
    eid: id, tid: e.tid, uid, sname: String(u.name || '').slice(0, 80), sphone: String(u.phone || '').slice(0, 20), ssid: String(u.sid || '').slice(0, 40),
    picks, score, total: mcq.length, durS: Math.round((Math.min(now, run.end) - run.start) / 1000), at: now, nPages,
    status: (qd.cq || []).length ? 'submitted' : 'done', ...(late ? { late: true } : {}),
    ...(Number.isInteger(d.out) && d.out > 0 ? { out: Math.min(d.out, 9) } : {}),
  };
  await db.runTransaction(async (t) => {
    const ref = db.doc(`tsubs/${sid}`);
    if ((await t.get(ref)).exists) bad('এই পরীক্ষা আগেই জমা দিয়েছ।');
    t.set(ref, sub);
  });
  return { score, total: mcq.length, nPages, late };
}

async function handle(db, uid, d) {
  const id = String(d.id || '');
  if (d.do === 'texStart') return start(db, uid, id);
  if (d.do === 'texSubmit') return submit(db, uid, id, d);
  return bad('কাজটি চেনা যায়নি।', 'invalid-argument');
}

module.exports = { texamRules: { handle, face } };
