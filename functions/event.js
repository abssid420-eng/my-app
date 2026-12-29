// A special exam (campaign event), taken through the server (battle callable: do evStart / evSubmit / evReview).
// The server picks the paper, gives it without the right answers, keeps the clock (evRun/{ev}_{uid}, closed
// to browsers) and marks it. eventResults keeps only name, score, total and time, so a finished student's
// answers cannot help one still writing; the answers open after the exam has ended (evReview).
const { HttpsError } = require('firebase-functions/v2/https');

const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg); };
const GRACE = 2 * 60000;
const face = (q) => { const x = { ...q }; delete x.ans; delete x.expl; return x; };
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
// a shared stem's questions stay together (as js/ui.js stimUnits / pickGrouped)
function pickGrouped(list, n) {
  const units = []; const byGrp = new Map();
  for (const q of list) { if (q.grp) { if (!byGrp.has(q.grp)) { const u = []; byGrp.set(q.grp, u); units.push(u); } byGrp.get(q.grp).push(q); } else units.push([q]); }
  const out = [];
  for (const u of shuffle(units)) { if (out.length >= n) break; out.push(...u.slice(0, n - out.length)); }
  return out;
}

async function bank(db, id, e) {
  const all = [];
  for (let i = 0; i < (e.parts || 0); i++) { const p = (await db.doc(`events/${id}/parts/${i}`).get()).data(); if (p && p.json) all.push(...JSON.parse(p.json)); }
  return all;
}
async function load(db, uid, id) {
  if (!/^[\w-]{4,60}$/.test(id)) bad('পরীক্ষাটি পাওয়া যায়নি।', 'invalid-argument');
  const e = (await db.doc(`events/${id}`).get()).data();
  if (!e || e.published !== true) bad('পরীক্ষাটি পাওয়া যায়নি।', 'not-found');
  return { e, rid: `${id}_${uid}` };
}

async function start(db, uid, id) {
  const now = Date.now();
  const { e, rid } = await load(db, uid, id);
  if ((await db.doc(`eventResults/${rid}`).get()).exists) bad('এই পরীক্ষা আগেই জমা দিয়েছ।');
  const runRef = db.doc(`evRun/${rid}`);
  let run = (await runRef.get()).data();
  const all = await bank(db, id, e);
  if (!run) {
    if (now < e.startAt || now > e.endAt) bad('এখন এই পরীক্ষা দেওয়া যাবে না।');
    const w = (await db.doc(`wallets/${uid}`).get()).data() || {};
    if (!(w.joined || {})[id]) bad('আগে পরীক্ষায় যোগ দাও।');
    if (!all.length) bad('প্রশ্ন এখনো দেওয়া হয়নি।');
    const n = Math.min(Number(e.count) || all.length, all.length);
    const pick = e.shuffle === false ? all.slice(0, n) : pickGrouped(all, n);
    run = { uid, ev: id, qids: pick.map((q) => q.id), start: now, end: Math.min(now + (Number(e.minutes) || 25) * 60000, e.endAt) };
    await runRef.set(run);
  }
  const byId = new Map(all.map((q) => [q.id, q]));
  return { start: run.start, end: run.end, qs: run.qids.map((q) => byId.get(q)).filter(Boolean).map(face), shuffle: e.shuffle !== false };
}

// picks: for each question of the paper, the option index in the question's own order (-1 = none)
async function submit(db, uid, id, d) {
  const now = Date.now();
  const { e, rid } = await load(db, uid, id);
  const runRef = db.doc(`evRun/${rid}`);
  const run = (await runRef.get()).data();
  if (!run) bad('পরীক্ষাটি শুরু করা হয়নি।');
  const byId = new Map((await bank(db, id, e)).map((q) => [q.id, q]));
  const qs = run.qids.map((q) => byId.get(q));
  const late = now > run.end + GRACE;
  const raw = Array.isArray(d.picks) ? d.picks : [];
  const picks = qs.map((q, i) => (q && !late && Number.isInteger(raw[i]) && raw[i] >= 0 && raw[i] < (q.opts || []).length ? raw[i] : -1));
  const score = qs.reduce((a, q, i) => a + (q && picks[i] === q.ans ? 1 : 0), 0);
  const u = (await db.doc(`users/${uid}`).get()).data() || {};
  const res = { name: String(u.name || 'ছাত্র').slice(0, 80), score, total: qs.length, ms: Math.max(0, Math.min(now, run.end) - run.start), ev: id, uid, at: now };
  await db.runTransaction(async (t) => {
    const ref = db.doc(`eventResults/${rid}`);
    if ((await t.get(ref)).exists) bad('এই পরীক্ষা আগেই জমা দিয়েছ।');
    t.set(ref, res);
    t.update(runRef, { picks, done: now, ...(Number.isInteger(d.out) && d.out > 0 ? { out: Math.min(d.out, 9) } : {}) });
  });
  return { score, total: qs.length };
}

// after the exam has ended: the paper with the right answers and one's own picks
async function review(db, uid, id) {
  const { e, rid } = await load(db, uid, id);
  if (Date.now() <= e.endAt + 15 * 60000) bad('পরীক্ষার সময় শেষ হলে উত্তর দেখা যাবে।');
  const run = (await db.doc(`evRun/${rid}`).get()).data();
  if (!run) bad('তুমি এই পরীক্ষা দাওনি।', 'not-found');
  const byId = new Map((await bank(db, id, e)).map((q) => [q.id, q]));
  return { qs: run.qids.map((q) => byId.get(q)).filter(Boolean), picks: run.picks || [] };
}

async function handle(db, uid, d) {
  const id = String(d.id || '');
  if (d.do === 'evStart') return start(db, uid, id);
  if (d.do === 'evSubmit') return submit(db, uid, id, d);
  if (d.do === 'evReview') return review(db, uid, id);
  return bad('কাজটি চেনা যায়নি।', 'invalid-argument');
}

module.exports = { eventRules: { handle } };
