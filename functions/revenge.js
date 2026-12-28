// REVENGE ROUND: the questions a student got wrong in a 1v1 or a squad room come back the next day
// (Bangladesh time), up to ROUND at a time, once a day. A right answer pays double knowledge shards and
// hits the week's boss; it leaves the list. A wrong one stays and comes back another day.
// revenge/{uid}: { list: [{ k: chapter key, q: question id, at }], day: the day of the last round,
//                  run: the round being played { day, qs: [...with answers], i, right, picks } }  (closed to browsers)
const { HttpsError } = require('firebase-functions/v2/https');
const xp = require('./xp');
const { charRules: chars } = require('./chars');
const { bossRules: boss } = require('./boss');
const { leagueRules: league } = require('./league');

const KEEP = 40;
const ROUND = 10;
const SHARDS = 2;
const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg); };
const ref = (db, uid) => db.doc(`revenge/${uid}`);
const ok = (s) => /^[\w.-]{3,80}$/.test(String(s || ''));

// pure helpers (functions/revenge.test.js)
function merge(list, items, now) {
  const seen = new Set(items.map((x) => `${x.k}|${x.q}`));
  const out = [...(list || []).filter((x) => !seen.has(`${x.k}|${x.q}`)), ...items.map((x) => ({ k: x.k, q: x.q, at: now }))];
  return out.slice(-KEEP);
}
const ready = (list, today) => (list || []).filter((x) => xp.dayOf(x.at) < today);

// wrong answers from a finished game; never throws
async function record(db, uid, items) {
  const clean = (items || []).filter((x) => ok(x.k) && ok(x.q)).slice(0, 30);
  if (!clean.length) return;
  try {
    await db.runTransaction(async (t) => {
      const d = (await t.get(ref(db, uid))).data() || {};
      t.set(ref(db, uid), { ...d, list: merge(d.list, clean, Date.now()) });
    });
  } catch (e) { /* not kept, no harm */ }
}

const face = (q) => ({ id: q.id, stem: q.stem, opts: q.opts, stim: q.stim || '' });
function show(d, today) {
  const r = d.run && d.run.day === today ? d.run : null;
  return {
    waiting: ready(d.list, today).length, total: (d.list || []).length, played: d.day === today && !(r && r.i < r.qs.length),
    run: r ? { n: r.qs.length, i: r.i, right: r.right, q: r.i < r.qs.length ? face(r.qs[r.i]) : null } : null,
  };
}

async function handle(db, uid, d, ctx) {
  const today = xp.dayOf(Date.now());
  const cur = (await ref(db, uid).get()).data() || {};
  if (d.do === 'revView') return show(cur, today);

  if (d.do === 'revStart') {
    if (cur.run && cur.run.day === today && cur.run.i < cur.run.qs.length) return show(cur, today);
    if (cur.day === today) bad('আজকের প্রতিশোধ রাউন্ড খেলা হয়ে গেছে — কাল আবার।');
    const pick = ready(cur.list, today).slice(0, ROUND);
    if (!pick.length) bad('এখনো প্রতিশোধের প্রশ্ন নেই — ব্যাটল বা স্কোয়াড রুমে যেগুলো ভুল হয়, সেগুলো পরদিন এখানে আসে।');
    const banks = {};
    const qs = [];
    for (const x of pick) {
      if (!(x.k in banks)) banks[x.k] = await ctx.loadBank(db, x.k).catch(() => null);
      const q = banks[x.k] && banks[x.k].all.find((y) => y.id === x.q);
      if (q && q.opts && q.opts.length >= 2 && Number.isInteger(q.ans)) qs.push({ k: x.k, id: q.id, stem: q.stem, opts: q.opts, ans: q.ans, expl: q.expl || '', stim: q.stim || '' });
    }
    if (!qs.length) bad('প্রশ্নগুলো আর পাওয়া যাচ্ছে না — নতুন খেলা খেললে আবার জমবে।');
    const next = { ...cur, day: today, run: { day: today, qs, i: 0, right: 0, picks: [] } };
    await ref(db, uid).set(next);
    return show(next, today);
  }

  if (d.do === 'revAnswer') {
    let back = null;
    await db.runTransaction(async (t) => {
      const x = (await t.get(ref(db, uid))).data() || {};
      const r = x.run;
      if (!r || r.day !== today || r.i >= r.qs.length || Number(d.i) !== r.i) { back = { stale: true }; return; }
      const q = r.qs[r.i];
      const pick = Number.isInteger(d.pick) ? d.pick : -1;
      const right = pick === q.ans;
      r.picks.push(pick);
      r.i += 1;
      if (right) {
        r.right += 1;
        x.list = (x.list || []).filter((y) => !(y.k === q.k && y.q === q.id));
      } else {
        // wrong again: it comes back another day
        x.list = merge(x.list, [{ k: q.k, q: q.id }], Date.now());
      }
      t.set(ref(db, uid), { ...x, run: r });
      back = { right, ans: q.ans, expl: q.expl, done: r.i >= r.qs.length };
    });
    if (back.stale) return show((await ref(db, uid).get()).data() || {}, today);
    if (back.right) {
      await ctx.gems.update(db, uid, ctx.cfg, (g) => { chars.shard(g, SHARDS); return true; });
      await boss.hit(db, uid, ctx.name, ctx.level, 1);
      await league.add(db, uid, ctx.name, ctx.level, league.RP.right);
    }
    const now = show((await ref(db, uid).get()).data() || {}, today);
    return { ...now, last: { right: back.right, ans: back.ans, expl: back.expl }, shards: SHARDS };
  }
  return bad('ভুল অনুরোধ।', 'invalid-argument');
}

exports.revengeRules = { handle, record, merge, ready, KEEP, ROUND, SHARDS };
