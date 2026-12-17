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
  // repeating the same test on the same day counts once (the best of them)
  const best = {};
  for (const t of ((logDoc.data() || {}).tries || []).filter((x) => x.n)) {
    const k = `${xp.dayOf(t.at)}|${t.key}|${t.mode}`;
    const pct = Math.round((t.score / t.n) * 100);
    if (!best[k] || pct > best[k].pct) best[k] = { at: t.at, pct };
  }
  const tests = Object.values(best);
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
  // friend challenges won, and Friday exams the whole group sat
  const played = await db.collection('challenges').where(`res.${uid}.s`, '>=', 0).limit(200).get();
  const duels = played.docs.map((x) => {
    const all = Object.entries(x.data().res || {}).sort((a, b) => b[1].s - a[1].s || a[1].ms - b[1].ms);
    return { id: x.id, at: x.data().at, title: x.data().title || '', players: all.length, won: all.length > 1 && all[0][0] === uid, mine: (x.data().res[uid] || {}).s, of: (x.data().qs || []).length };
  }).sort((a, b) => b.at - a.at);
  const groups = (await db.collection('groups').where('mem', 'array-contains', uid).limit(10).get()).docs.map((x) => x.data());
  const squads = [];
  for (const e of exams) {
    for (const g of groups.filter((x) => (x.mem || []).length >= 3)) {
      const docs = await db.getAll(...g.mem.slice(0, 30).flatMap((m) => ['hsc', 'ssc'].map((l) => db.doc(`weeklyExams/${e.week}_${l}/entries/${m}`))));
      if (g.mem.slice(0, 30).every((m, i) => docs[i * 2].exists || docs[i * 2 + 1].exists)) { squads.push(e.week); break; }
    }
  }
  const tot = prog.tot || {};
  return {
    user: uDoc.data() || {},
    data: {
      // only answers really tried (older days have no such count)
      days: Object.fromEntries(Object.entries(prog.days || {}).map(([d, n]) => [d, prog.good && d in prog.good ? prog.good[d] : n])),
      junk: Object.entries(prog.good || {}).filter(([d]) => Date.now() - Date.parse(d) < 7 * DAY).reduce((a, [d, n]) => a + Math.max(0, ((prog.days || {})[d] || 0) - n), 0),
      tests, passes, duels, squads, wins: duels.filter((x) => x.won).map((x) => x.at),
      reds: prog.red || {}, exams, joins, tried: tot.a || 0, right: tot.c || 0,
      weak: topics.filter((t) => t.pct < 60).sort((a, b) => a.pct - b.pct).slice(0, 3),
      strong: topics.filter((t) => t.pct >= 80).sort((a, b) => b.pct - a.pct).slice(0, 3),
    },
  };
}

// this month's gift: the one of the level held now, less what was already asked for this month
async function monthly(db, uid, user, c, r) {
  const ym = xp.dayOf(Date.now()).slice(0, 7);
  const mine = (await db.collection('levelClaims').where('uid', '==', uid).get()).docs.map((x) => x.data()).filter((x) => x.ym === ym && x.status !== 'no');
  const had = mine.reduce((a, x) => a + x.taka, 0);
  const own = c.ladder[Math.min(r.level.n, c.ladder.length) - 1] || 0;
  const taka = Math.max(0, Math.min(own, c.rewardMonthMax) - had);
  const need = [];
  const age = user.createdAt ? Math.floor((Date.now() - user.createdAt) / DAY) : 0;
  if (age < c.rewardAccountDays) need.push(`অ্যাকাউন্টের বয়স ${c.rewardAccountDays} দিন হতে হবে`);
  if (!r.stats.tested || r.stats.accuracy < c.rewardAccuracy) need.push(`পরীক্ষায় কমপক্ষে ${c.rewardAccuracy}% সঠিক লাগবে`);
  if (!user.phone) need.push('প্রোফাইলে মোবাইল নম্বর দিতে হবে');
  return { ym, taka, gift: own, need, waiting: mine.filter((x) => x.status === 'open').reduce((a, x) => a + x.taka, 0), got: mine.filter((x) => x.status === 'paid').reduce((a, x) => a + x.taka, 0) };
}

// the owner's side: waiting reward requests, and sending or refusing them
async function ownerDesk(db, uid, d, cfg) {
  const me = await db.doc(`admins/${uid}`).get();
  if (!me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক এটা করতে পারবেন।');
  if (d.do === 'claims') {
    const list = await db.collection('levelClaims').where('status', '==', 'open').limit(200).get();
    return { claims: list.docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => a.at - b.at) };
  }
  if (d.do === 'forecast') {
    // what this month would cost if every student asked for the gift of the level held today
    const c0 = xp.config(cfg);
    const all = await db.collection('engagement').limit(5000).get();
    const today = xp.dayOf(Date.now());
    let people = 0;
    let taka = 0;
    for (const x of all.docs) {
      const recent = Object.entries(x.data().ledger || {}).reduce((a, [day, parts]) => ((Date.parse(today) - Date.parse(day)) / DAY < c0.levelDays ? a + Object.values(parts).reduce((s, n) => s + n, 0) : a), 0);
      const gift = Math.min(c0.ladder[Math.min(xp.levelOf(recent, c0).n, c0.ladder.length) - 1] || 0, c0.rewardMonthMax);
      if (gift > 0) { people += 1; taka += gift; }
    }
    return { students: all.size, people, taka };
  }
  const id = String(d.id || '');
  if (!id || id.includes('/')) throw new HttpsError('invalid-argument', 'অনুরোধ পাওয়া যায়নি।');
  const c = xp.config(cfg);
  const ref = db.doc(`levelClaims/${id}`);
  const month = db.doc(`levelRewardMonths/${xp.dayOf(Date.now()).slice(0, 7)}`);
  await db.runTransaction(async (t) => {
    const x = (await t.get(ref)).data();
    const mine = x && db.doc(`levelRewardMonths/${x.ym}_${x.uid}`);
    const had = x ? ((await t.get(mine)).data() || {}).taka || 0 : 0;
    if (!x || x.status !== 'open') throw new HttpsError('failed-precondition', 'এই অনুরোধটি আগেই শেষ হয়েছে।');
    if (!d.ok) { t.update(ref, { status: 'no', doneAt: Date.now(), by: uid }); return; }
    const wRef = db.doc(`wallets/${x.uid}`);
    const sent = ((await t.get(month)).data() || {}).taka || 0;
    const w = { balance: 0, planUntil: 0, plan: '', free: [], joined: {}, lastJoin: '', paid: {}, lastPaid: '', ...((await t.get(wRef)).data() || {}) };
    if (had + x.taka > c.rewardMonthMax) throw new HttpsError('failed-precondition', `এই ছাত্র ওই মাসে ৳${had} পেয়েছে; মাসে সর্বোচ্চ ৳${c.rewardMonthMax}। পরের মাসে পাঠান।`);
    if (c.rewardCap && sent + x.taka > c.rewardCap) throw new HttpsError('failed-precondition', `এই মাসের পুরস্কারের সীমা ৳${c.rewardCap} পার হয়ে যাবে।`);
    w.bonus = (w.bonus || 0) + x.taka;
    w.updatedAt = Date.now();
    t.set(wRef, w);
    t.set(month, { taka: sent + x.taka });
    t.set(mine, { taka: had + x.taka });
    t.set(db.doc(`walletTx/level_${id}`), { uid: x.uid, amount: x.taka, kind: 'reward', note: `লেভেল ${x.level} পুরস্কার`, by: 'Orbit Academy', balance: w.balance, at: Date.now() });
    t.set(db.collection('notes').doc(), { to: x.uid, title: 'অভিনন্দন! পুরস্কার পেয়েছ', body: `লেভেল ${x.level}-এর জন্য ৳${x.taka} গিফট তোমার ওয়ালেটে যোগ হয়েছে।`, link: '#/points', read: false, at: Date.now() });
    t.update(ref, { status: 'paid', doneAt: Date.now(), by: uid });
  });
  return { ok: true };
}

// for the team: the questions the most students still have wrong
async function missed(db, uid) {
  if (!(await db.doc(`admins/${uid}`).get()).exists) throw new HttpsError('permission-denied', 'শুধু স্টাফ দেখতে পারবেন।');
  const all = await db.collection('progress').limit(3000).get();
  const sum = new Map();
  for (const doc of all.docs) {
    let p = doc.data();
    try { if (p.json) p = JSON.parse(p.json); } catch { continue; }
    for (const [key, c] of Object.entries(p.ch || {})) {
      for (const id of new Set([...Object.keys(c.s || {}), ...Object.keys(c.w || {})])) {
        const x = sum.get(`${key}|${id}`) || { key, id, wrong: 0, tried: 0 };
        x.tried += 1;
        if ((c.w || {})[id]) x.wrong += 1;
        sum.set(`${key}|${id}`, x);
      }
    }
  }
  // enough students to mean something, then by the share and number who are wrong
  const least = all.size >= 20 ? 5 : all.size >= 5 ? 2 : 1;
  const list = [...sum.values()].filter((x) => x.tried >= least && x.wrong > 0).sort((a, b) => b.wrong / b.tried - a.wrong / a.tried || b.wrong - a.wrong).slice(0, 40);
  return { list };
}

exports.engage = onCall({ region: 'asia-south1', maxInstances: 3 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const db = getFirestore();
  const d = req.data || {};
  const cfg = ((await db.doc('config/app').get()).data() || {}).xp;
  if (d.do === 'missed') return missed(db, uid);
  if (d.do === 'claims' || d.do === 'decide' || d.do === 'forecast') return ownerDesk(db, uid, d, cfg);
  let who = uid;
  if (d.of) {
    const me = await db.doc(`admins/${uid}`).get();
    if (!me.exists) throw new HttpsError('permission-denied', 'শুধু স্টাফ দেখতে পারবেন।');
    who = String(d.of);
    if (who.includes('/')) throw new HttpsError('invalid-argument', 'ছাত্র পাওয়া যায়নি।');
  }
  const { user, data } = await gather(db, who);
  const ref = db.doc(`engagement/${who}`);
  const old = (await ref.get()).data() || {};
  const stored = old.ledger;
  // a changed phone clock gains nothing: no days from the future, none before the account,
  // and no old days appearing later that were not there at the last visit
  const today = xp.dayOf(Date.now());
  const born = user.createdAt ? xp.dayOf(user.createdAt - DAY) : '';
  const cut = old.at ? xp.dayOf(old.at - 3 * DAY) : '';
  data.days = Object.fromEntries(Object.entries(data.days).filter(([day]) => day <= today && day >= born && (day >= cut || (stored || {})[day])));
  data.boxes = Object.values(old.boxes || {});
  let { ledger, ...r } = xp.engage(data, cfg, stored);
  // one mystery box for each Friday exam sat and each 7 study days in a row (from the day boxes began)
  const earned = [...data.exams.filter((e) => e.week >= '2026-12-18').map((e) => `fri_${e.week}`), ...Object.entries(xp.streaks(Object.keys(data.days).filter((d) => data.days[d] > 0).sort(), today).reached).filter(([d, n]) => d >= '2026-12-17' && n % 7 === 0).map(([d]) => `run_${d}`)];
  const boxes = { ...(old.boxes || {}) };
  let opened = null;
  if (d.do === 'box') {
    const next = earned.find((k) => !boxes[k]);
    if (!next || !xp.config(cfg).onBox || d.of) throw new HttpsError('failed-precondition', 'খোলার মতো বাক্স নেই।');
    const c1 = xp.config(cfg);
    // what is inside: XP most of the time, sometimes a streak freeze or a frame for the level badge
    const have = Object.values(boxes).map((b) => b.frame).filter(Boolean);
    const frame = ['gold', 'blue', 'green'].find((f) => !have.includes(f));
    const roll = Math.random();
    if (roll < 0.14 && c1.freezeMax > 0 && r.streak.freezes < c1.freezeMax) opened = { at: Date.now(), xp: 0, freeze: 1 };
    else if (roll < 0.24 && frame) opened = { at: Date.now(), xp: 0, frame };
    else opened = { at: Date.now(), xp: roll < 0.65 ? 20 : roll < 0.9 ? 40 : 100 };
    boxes[next] = opened;
    data.boxes = Object.values(boxes);
    ({ ledger, ...r } = xp.engage(data, cfg, ledger));
  }
  r.boxes = { waiting: earned.filter((k) => !boxes[k]).length, opened: Object.keys(boxes).length, last: opened };
  r.frames = Object.values(boxes).filter((b) => b.frame).sort((a, b) => a.at - b.at).map((b) => b.frame);
  r.frame = r.frames[r.frames.length - 1] || ''; // the newest one is worn
  r.duels = data.duels.slice(0, 10);
  r.wins = data.wins.length;
  const peak = Math.max(old.peak || 1, r.level.n);
  await ref.set({ ledger, boxes, xp: r.xp, level: r.level.n, peak, at: Date.now() });
  r.peak = peak;
  r.month = await monthly(db, who, user, xp.config(cfg), r);
  if (d.do === 'claim') {
    if (d.of) throw new HttpsError('invalid-argument', 'ভুল অনুরোধ।');
    const m = r.month;
    if (!m.taka || m.need.length) throw new HttpsError('failed-precondition', 'এখন চাওয়ার মতো পুরস্কার নেই।');
    const phone = String(user.phone || '').replace(/\D/g, '').slice(-11);
    const same = await db.collection('levelClaims').where('phone', '==', phone).get();
    if (same.docs.some((y) => y.data().uid !== uid && y.data().ym === m.ym)) throw new HttpsError('already-exists', 'এই মোবাইল নম্বরে অন্য অ্যাকাউন্ট থেকে এ মাসের পুরস্কার চাওয়া হয়েছে।');
    await db.doc(`levelClaims/${uid}_${m.ym}_${r.level.n}`).create({ uid, ym: m.ym, name: String(user.name || '').slice(0, 60), phone, level: r.level.n, taka: m.taka, status: 'open', at: Date.now(), accuracy: r.stats.accuracy, days30: r.stats.days30, junk: data.junk, xp: r.levelXp });
    m.waiting += m.taka;
    m.taka = 0;
  }

  if (d.of) {
    const phone = ((((await db.doc('config/siteinfo').get()).data()) || {}).contact || {}).phone || undefined; // the number set in admin
    const name = user.name || 'আপনার সন্তান';
    r.report = { bn: xp.guardianReport(name, r, 'bn', phone), en: xp.guardianReport(user.name || 'your child', r, 'en', phone) };
    r.guardianPhone = user.parentPhone || '';
  }
  return r;
});
