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
    const k = `||`;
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

// which level rewards this student can ask for, or has asked for
async function rewardsFor(db, uid, user, c, r) {
  if (!c.rewards.length) return [];
  const docs = await db.getAll(...c.rewards.map((x) => db.doc(`levelClaims/${uid}_${x.level}`)));
  const age = user.createdAt ? Math.floor((Date.now() - user.createdAt) / DAY) : 0;
  return c.rewards.map((x, i) => {
    const need = [];
    if (r.level.n < x.level) need.push(`লেভেল ${x.level} লাগবে`);
    if (age < c.rewardAccountDays) need.push(`অ্যাকাউন্টের বয়স ${c.rewardAccountDays} দিন হতে হবে`);
    if (!r.stats.tested || r.stats.accuracy < c.rewardAccuracy) need.push(`পরীক্ষায় কমপক্ষে ${c.rewardAccuracy}% সঠিক লাগবে`);
    if (!user.phone) need.push('প্রোফাইলে মোবাইল নম্বর দিতে হবে');
    return { level: x.level, taka: x.taka, status: docs[i].exists ? docs[i].data().status : '', need };
  });
}

// the owner's side: waiting reward requests, and sending or refusing them
async function ownerDesk(db, uid, d, cfg) {
  const me = await db.doc(`admins/${uid}`).get();
  if (!me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক এটা করতে পারবেন।');
  if (d.do === 'claims') {
    const list = await db.collection('levelClaims').where('status', '==', 'open').limit(200).get();
    return { claims: list.docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => a.at - b.at) };
  }
  const id = String(d.id || '');
  if (!id || id.includes('/')) throw new HttpsError('invalid-argument', 'অনুরোধ পাওয়া যায়নি।');
  const c = xp.config(cfg);
  const ref = db.doc(`levelClaims/${id}`);
  const month = db.doc(`levelRewardMonths/${xp.dayOf(Date.now()).slice(0, 7)}`);
  await db.runTransaction(async (t) => {
    const x = (await t.get(ref)).data();
    const mine = x && db.doc(`levelRewardMonths/${month.id}_${x.uid}`);
    const had = x ? ((await t.get(mine)).data() || {}).taka || 0 : 0;
    if (!x || x.status !== 'open') throw new HttpsError('failed-precondition', 'এই অনুরোধটি আগেই শেষ হয়েছে।');
    if (!d.ok) { t.update(ref, { status: 'no', doneAt: Date.now(), by: uid }); return; }
    const wRef = db.doc(`wallets/${x.uid}`);
    const sent = ((await t.get(month)).data() || {}).taka || 0;
    const w = { balance: 0, planUntil: 0, plan: '', free: [], joined: {}, lastJoin: '', paid: {}, lastPaid: '', ...((await t.get(wRef)).data() || {}) };
    if (had + x.taka > c.rewardMonthMax) throw new HttpsError('failed-precondition', `এই ছাত্র এ মাসে ৳${had} পেয়েছে; মাসে সর্বোচ্চ ৳${c.rewardMonthMax}। পরের মাসে পাঠান।`);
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

exports.engage = onCall({ region: 'asia-south1', maxInstances: 3 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const db = getFirestore();
  const d = req.data || {};
  const cfg = ((await db.doc('config/app').get()).data() || {}).xp;
  if (d.do === 'claims' || d.do === 'decide') return ownerDesk(db, uid, d, cfg);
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
  const { ledger, ...r } = xp.engage(data, cfg, stored);
  const peak = Math.max(old.peak || 1, r.level.n);
  await ref.set({ ledger, xp: r.xp, level: r.level.n, peak, at: Date.now() });
  r.peak = peak;
  r.rewards = await rewardsFor(db, who, user, xp.config(cfg), r);
  if (d.do === 'claim') {
    if (d.of) throw new HttpsError('invalid-argument', 'ভুল অনুরোধ।');
    const x = r.rewards.find((y) => y.level === Number(d.level));
    if (!x || x.status || x.need.length) throw new HttpsError('failed-precondition', 'এখন এই পুরস্কার চাওয়া যাবে না।');
    const phone = String(user.phone || '').replace(/\D/g, '').slice(-11);
    const same = await db.collection('levelClaims').where('phone', '==', phone).get();
    if (same.docs.some((y) => y.data().level === x.level)) throw new HttpsError('already-exists', 'এই মোবাইল নম্বরে এই পুরস্কার আগেই চাওয়া হয়েছে।');
    await db.doc(`levelClaims/${uid}_${x.level}`).create({ uid, name: String(user.name || '').slice(0, 60), phone, level: x.level, taka: x.taka, status: 'open', at: Date.now(), accuracy: r.stats.accuracy, days30: r.stats.days30, junk: data.junk, xp: r.levelXp });
    x.status = 'open';
  }
  if (d.of) {
    const phone = ((((await db.doc('config/siteinfo').get()).data()) || {}).contact || {}).phone || undefined; // the number set in admin
    const name = user.name || 'আপনার সন্তান';
    r.report = { bn: xp.guardianReport(name, r, 'bn', phone), en: xp.guardianReport(user.name || 'your child', r, 'en', phone) };
    r.guardianPhone = user.parentPhone || '';
  }
  return r;
});
