// ডেইলি ৫: the same five questions for everyone of a class and group on a day, once a day, free.
// The answers stay here until the student has sent their own.
const { HttpsError } = require('firebase-functions/v2/https');
const xp = require('./xp');
const { gemRules: gems } = require('./gems');

const FIRST = '2026-12-17';
const N = 5;

// a fixed order for a given day, so everyone gets the same set
function seeded(text) {
  let h = 1779033703;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 3432918353);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

async function chaptersFor(db, level, group) {
  const index = (((await db.doc('index/main').get()).data()) || {}).chapters || {};
  let allowed = null;
  try {
    const cur = JSON.parse((((await db.doc('config/curriculum').get()).data()) || {}).json || 'null');
    const subs = cur && cur.levels[level] && cur.levels[level].subjects;
    if (subs) allowed = subs.filter((s) => !s.group || s.group === 'common' || s.group === group).map((s) => `${level}_${s.id}_`);
  } catch { /* every subject of the level */ }
  return Object.keys(index).filter((k) => k.startsWith(`${level}_`) && !k.includes('.') && index[k].count > 0 && (!allowed || allowed.some((p) => k.startsWith(p)))).sort();
}

async function makeSet(db, day, level, group) {
  const rnd = seeded(`${day}|${level}|${group}`);
  const keys = await chaptersFor(db, level, group);
  const out = [];
  const used = new Set();
  const banks = new Map();
  for (let tries = 0; tries < 60 && out.length < N && keys.length; tries += 1) {
    const key = keys[Math.floor(rnd() * keys.length)];
    if (!banks.has(key)) {
      const meta = (await db.doc(`chapters/${key}`).get()).data();
      const all = [];
      for (let i = 0; meta && meta.published !== false && i < (meta.parts || 0); i += 1) {
        const p = (await db.doc(`chapters/${key}/parts/${i}`).get()).data();
        if (p && p.json) all.push(...JSON.parse(p.json));
      }
      banks.set(key, all.filter((q) => !q.stim && q.opts && q.opts.length >= 2 && Number.isInteger(q.ans)));
    }
    const list = banks.get(key);
    const q = list[Math.floor(rnd() * list.length)];
    if (!q || used.has(`${key}|${q.id}`)) continue;
    used.add(`${key}|${q.id}`);
    out.push({ key, id: q.id, stem: q.stem, opts: q.opts, ans: q.ans, expl: q.expl || '', tags: q.tags || '' });
  }
  return out;
}

const number = (day) => Math.round((Date.parse(day) - Date.parse(FIRST)) / 86400000) + 1;
const face = (q) => ({ key: q.key, id: q.id, stem: q.stem, opts: q.opts, tags: q.tags });
const result = (set, r) => ({ done: true, num: number(r.day), score: r.score, ms: r.ms, marks: r.marks, review: set.map((q, i) => ({ ...face(q), ans: q.ans, expl: q.expl, pick: r.picks[i] })) });

async function daily(db, uid, cfg, level, group, picks) {
  const day = xp.dayOf(Date.now());
  const setRef = db.doc(`dailyq/${day}_${level}_${group}`);
  let set = (((await setRef.get()).data()) || {}).qs;
  if (!set) {
    const made = await makeSet(db, day, level, group);
    if (made.length < N) throw new HttpsError('failed-precondition', 'আজকের প্রশ্ন এখনো তৈরি হয়নি।');
    set = await db.runTransaction(async (t) => {
      const had = (await t.get(setRef)).data();
      if (had) return had.qs;
      t.set(setRef, { qs: made, at: Date.now() });
      return made;
    });
  }
  const ref = db.doc(`dailyr/${day}_${uid}`);
  const mine = (await ref.get()).data();
  if (mine && mine.marks) return result(set, mine);
  if (!picks) {
    if (!mine) await ref.set({ day, start: Date.now() });
    return { done: false, num: number(day), qs: set.map(face) };
  }
  const got = set.map((q, i) => (Number.isInteger(picks[i]) && picks[i] >= 0 && picks[i] < q.opts.length ? picks[i] : -1));
  const marks = set.map((q, i) => got[i] === q.ans);
  const rec = { day, start: (mine && mine.start) || Date.now(), ms: Math.min(3600000, Date.now() - ((mine && mine.start) || Date.now())), picks: got, marks, score: marks.filter(Boolean).length };
  const first = await db.runTransaction(async (t) => {
    if (((await t.get(ref)).data() || {}).marks) return false;
    t.set(ref, rec);
    return true;
  });
  // one gem for each right answer, the same rate as practice
  if (first && cfg.onGems && rec.score) await gems.refund(db, uid, cfg, rec.score * cfg.gemPerMcq, 'ডেইলি ৫');
  return result(set, (await ref.get()).data());
}

// for the lobby: has today's been done, and how did it go
async function today(db, uid) {
  const r = (await db.doc(`dailyr/${xp.dayOf(Date.now())}_${uid}`).get()).data();
  return { num: number(xp.dayOf(Date.now())), score: r && r.marks ? r.score : null };
}

exports.dailyRules = { daily, today };
