// The monthly LEAGUE and the one RANK POINT (RP) of the game: every right answer in a 1v1, a squad room or a
// revenge round is 2 RP; a ranked 1v1 win 10, a draw 4; a squad win 10; each daily mission 10 (RP below).
// Losing takes nothing away. RP starts again on the 1st of every month. From the month's points come: the country's board, a board for each district,
// the colleges' board (the points of their students together), the SEASON PASS (30 steps, a prize for
// each) and RIVALS (a student follows another and is told when that one gets ahead). The month's best
// three are its champions; the champion's name is shown on the app's home (leaguePub/champ, read by all
// signed-in students). Students give their district and college on their profile (users/{uid}).
// lg/{month}_{uid}: { n, name, level, dist, col, ck }   lgTop/{month}_{level}: { list }   lgDist/{month}_{level}_{dist}: { list }
// lgCol/{month}_{level}: { cols: { ck: { name, n, players } } }   rivals/{uid}: { r }   rivalOf/{uid}: { by: [] }
// lgHist/{month}_{level}: { b: { bucket: students } }: how many students stand in each 20-RP step (the report
// card's "place in the country" for those below the top 100). lgw/{week}_{uid}: this week's RP (functions/friends.js).
// All closed to browsers except leaguePub/*; the students read them through the battle function.
const { HttpsError } = require('firebase-functions/v2/https');
const xp = require('./xp');
const { charRules: chars } = require('./chars');

const TOP = 100;
const DIST_TOP = 50;
const COL_KEEP = 300;
const STEPS = 30;
const PER_STEP = 40; // RP a step (1200 a month for the whole pass)
const RP = { right: 2, win: 10, draw: 4, squadWin: 10, mission: 10 };
const CHAMP = [200, 100, 50]; // gems for the month's first, second and third
const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg); };
const month = (t = Date.now()) => xp.dayOf(t).slice(0, 7);
const before = (m) => { const [y, mo] = m.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 2, 1)); return d.toISOString().slice(0, 7); };
const lv = (level) => (level === 'ssc' ? 'ssc' : 'hsc');
const dkey = (d) => String(d || '').normalize('NFC').trim().replace(/[\s/]+/g, '-').slice(0, 30);
// one college typed many ways ("ঢাকা কলেজ", "Dhaka College ") is one college
const BUCKET = 20;
const bucket = (n) => Math.floor((Number(n) || 0) / BUCKET);
// a place in the country from the steps: everyone in a higher step, and half of my own step, is ahead
function placeOf(hist, n) {
  const b = bucket(n);
  let ahead = 0; let total = 0; let same = 0;
  for (const [k, c] of Object.entries(hist || {})) { const v = Math.max(0, Number(c) || 0); total += v; if (Number(k) > b) ahead += v; else if (Number(k) === b) same += v; }
  return { place: ahead + Math.max(1, Math.ceil(same / 2)), total: Math.max(total, 1) };
}
const ckey = (c) => String(c || '').normalize('NFC').toLowerCase().replace(/[\s.,'’()\-]+/g, '').slice(0, 60);

// ---------- pure parts (functions/league.test.js) ----------
const put = (list, row, keep) => [...(list || []).filter((x) => x.uid !== row.uid), row].sort((a, b) => b.n - a.n).slice(0, keep);
// the season pass: step k is reached at k × PER_STEP points; every step pays shards, every fifth a star
// shard and gems, the last a title
function prize(k) {
  if (k === STEPS) return { shard: 50, star: 3, gems: 100, title: true };
  if (k % 5 === 0) return { shard: 20, star: 1, gems: 20 };
  return { shard: 10, star: 0, gems: 0 };
}
const reached = (n) => Math.min(STEPS, Math.floor((n || 0) / PER_STEP));
function addCol(cols, ck, name, n, fresh) {
  const c = { ...(cols || {}) };
  if (!ck) return c;
  const x = c[ck] || { name, n: 0, players: 0 };
  c[ck] = { name: x.name || name, n: x.n + n, players: x.players + (fresh ? 1 : 0) };
  const keys = Object.keys(c);
  if (keys.length > COL_KEEP) { keys.sort((a, b) => c[a].n - c[b].n); delete c[keys[0]]; }
  return c;
}

// ---------- the points ----------
async function add(db, uid, name, level, n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  if (!n) return 0;
  const m = month();
  const L = lv(level);
  try {
    const u = (await db.doc(`users/${uid}`).get()).data() || {};
    const dist = String(u.district || '').trim().slice(0, 30);
    const col = String(u.college || '').trim().slice(0, 60);
    const ck = ckey(col);
    let was = 0; let now = 0;
    await db.runTransaction(async (t) => {
      const mine = db.doc(`lg/${m}_${uid}`);
      const top = db.doc(`lgTop/${m}_${L}`);
      const dRef = dist ? db.doc(`lgDist/${m}_${L}_${dkey(dist)}`) : null;
      const cRef = db.doc(`lgCol/${m}_${L}`);
      const hRef = db.doc(`lgHist/${m}_${L}`);
      const [a, b, c, e, h] = [await t.get(mine), await t.get(top), dRef ? await t.get(dRef) : null, await t.get(cRef), await t.get(hRef)];
      const x = a.data() || { n: 0 };
      was = x.n || 0; now = was + n;
      const row = { uid, name: String(name || 'ছাত্র').slice(0, 30), n: now, dist, col };
      t.set(mine, { ...x, ...row, level: L, ck, m, at: Date.now() });
      // the steps: out of the old one (if any), into the new one
      const hist = { ...((h.data() || {}).b || {}) };
      if (was > 0) hist[bucket(was)] = Math.max(0, (hist[bucket(was)] || 0) - 1);
      hist[bucket(now)] = (hist[bucket(now)] || 0) + 1;
      t.set(hRef, { b: hist, at: Date.now() });
      t.set(top, { list: put((b.data() || {}).list, row, TOP), at: Date.now() });
      if (dRef) t.set(dRef, { list: put((c.data() || {}).list, row, DIST_TOP), dist, at: Date.now() });
      // the college: its points, and one more player the first time this month (or after a change)
      const fresh = !!ck && x.ck !== ck;
      t.set(cRef, { cols: addCol((e.data() || {}).cols, ck, col, n, fresh), at: Date.now() });
    });
    await rivalNews(db, uid, row0(name), m, was, now);
    await require('./friends').friendRules.addWeek(db, uid, row0(name), n);
    return now;
  } catch (e) { return 0; /* not counted, no harm */ }
}
// this month's RP of one student, and the month's best of a class (the battle's home and tiers)
const rpOf = async (db, uid) => ((await db.doc(`lg/${month()}_${uid}`).get()).data() || {}).n || 0;
const top = async (db, level) => ((await db.doc(`lgTop/${month()}_${lv(level)}`).get()).data() || {}).list || [];
const row0 = (name) => String(name || 'ছাত্র').split(' ').slice(0, 2).join(' ').slice(0, 30);

// those who follow this student as a rival hear about it once a day when they are passed
async function rivalNews(db, uid, name, m, was, now) {
  const by = ((await db.doc(`rivalOf/${uid}`).get()).data() || {}).by || [];
  const day = xp.dayOf(Date.now());
  for (const f of by.slice(0, 30)) {
    const theirs = ((await db.doc(`lg/${m}_${f}`).get()).data() || {}).n || 0;
    if (!(was <= theirs && now > theirs)) continue;
    const flag = db.doc(`rivals/${f}`);
    const r = (await flag.get()).data() || {};
    if (r.r !== uid || r.toldDay === day) continue;
    await flag.set({ ...r, toldDay: day }, { merge: true });
    await db.collection('notes').doc().set({ to: f, title: `⚔️ ${name} তোমাকে পেছনে ফেলেছে!`, body: `এই মাসের লিগে ${name}-এর ${now} RP, তোমার ${theirs}। খেলে আবার এগিয়ে যাও!`, link: '#/battle/league', at: Date.now(), read: false });
  }
}

// ---------- what a student sees ----------
async function view(db, uid, level, tab, gems, cfg) {
  const m = month();
  const L = lv(level);
  const u = (await db.doc(`users/${uid}`).get()).data() || {};
  const me = (await db.doc(`lg/${m}_${uid}`).get()).data() || { n: 0 };
  const rv = ((await db.doc(`rivals/${uid}`).get()).data() || {}).r || '';
  const rival = rv ? { uid: rv, ...(((await db.doc(`lg/${m}_${rv}`).get()).data()) || { n: 0, name: '' }) } : null;
  const shape = (list) => (list || []).map((x) => ({ uid: x.uid, name: x.name, n: x.n, dist: x.dist || '', col: x.col || '', me: x.uid === uid, rival: x.uid === rv }));
  const out = { month: m, me: { n: me.n || 0, dist: u.district || '', col: u.college || '' }, rival: rival && { uid: rival.uid, name: rival.name, n: rival.n || 0 } };
  if (tab === 'district') {
    out.list = u.district ? shape(((await db.doc(`lgDist/${m}_${L}_${dkey(u.district)}`).get()).data() || {}).list) : [];
  } else if (tab === 'college') {
    const cols = ((await db.doc(`lgCol/${m}_${L}`).get()).data() || {}).cols || {};
    const mk = ckey(u.college);
    out.cols = Object.entries(cols).map(([k, c]) => ({ name: c.name, n: c.n, players: c.players, me: k === mk })).sort((a, b) => b.n - a.n).slice(0, 50);
    out.myCol = mk && cols[mk] ? { name: cols[mk].name, n: cols[mk].n, players: cols[mk].players, place: out.cols.findIndex((x) => x.me) + 1 || -1 } : null;
  } else {
    out.list = shape(((await db.doc(`lgTop/${m}_${L}`).get()).data() || {}).list);
  }
  const i = (out.list || []).findIndex((x) => x.me);
  out.me.place = i >= 0 ? i + 1 : (me.n ? -1 : 0);
  // the season pass
  const { g } = await gems.update(db, uid, cfg);
  const got = g.pass && g.pass.m === m ? g.pass.got || [] : [];
  out.pass = { steps: STEPS, per: PER_STEP, reached: reached(me.n), got, prizes: Array.from({ length: STEPS }, (_, k) => prize(k + 1)) };
  // last month's champions, and this student's prize if among them
  out.champ = await champions(db, L, uid, g);
  return out;
}

async function champions(db, L, uid, g) {
  const pm = before(month());
  const list = (((await db.doc(`lgTop/${pm}_${L}`).get()).data() || {}).list || []).slice(0, 3);
  const id = `${pm}_${L}`;
  const place = list.findIndex((x) => x.uid === uid);
  // the champion's name for everyone's home page (written once a month, read by all students)
  if (list[0]) {
    const pub = db.doc('leaguePub/champ');
    const cur = (await pub.get()).data() || {};
    if (!cur[L] || cur[L].m !== pm) await pub.set({ [L]: { m: pm, name: list[0].name, n: list[0].n, dist: list[0].dist || '' } }, { merge: true });
  }
  return { month: pm, top: list.map((x) => ({ name: x.name, n: x.n, dist: x.dist || '', me: x.uid === uid })), place: place + 1, prize: place >= 0 ? CHAMP[place] : 0, got: ((g && g.champGot) || []).includes(id) };
}

// ---------- the monthly report card ----------
// this month's and last month's: RP, the place in the country (exact in the top 100, else from the steps),
// the district's place, the college's place among colleges, and the place among friends
async function report(db, uid, level, name) {
  const L = lv(level);
  const u = (await db.doc(`users/${uid}`).get()).data() || {};
  const fr = ((await db.doc(`fr/${uid}`).get()).data() || {}).f || {};
  const fids = Object.keys(fr);
  const one = async (m) => {
    const me = (await db.doc(`lg/${m}_${uid}`).get()).data() || { n: 0 };
    const list = ((await db.doc(`lgTop/${m}_${L}`).get()).data() || {}).list || [];
    const i = list.findIndex((x) => x.uid === uid);
    const hist = ((await db.doc(`lgHist/${m}_${L}`).get()).data() || {}).b;
    const p = hist ? placeOf(hist, me.n) : { place: 0, total: 0 };
    const out = { month: m, n: me.n || 0, place: i >= 0 ? i + 1 : me.n ? p.place : 0, exact: i >= 0, total: p.total || list.length };
    if (u.district) {
      const dl = ((await db.doc(`lgDist/${m}_${L}_${dkey(u.district)}`).get()).data() || {}).list || [];
      const j = dl.findIndex((x) => x.uid === uid);
      out.dist = { name: u.district, place: j >= 0 ? j + 1 : 0 };
    }
    const mk = ckey(u.college);
    if (mk) {
      const cols = ((await db.doc(`lgCol/${m}_${L}`).get()).data() || {}).cols || {};
      const order = Object.entries(cols).sort((a, b) => b[1].n - a[1].n);
      const k = order.findIndex(([x]) => x === mk);
      out.col = { name: String(u.college).slice(0, 60), place: k + 1, of: order.length };
    }
    if (fids.length) {
      const rows = await db.getAll(...fids.slice(0, 200).map((x) => db.doc(`lg/${m}_${x}`)));
      const ahead = rows.filter((r) => ((r.data() || {}).n || 0) > out.n).length;
      out.friends = { place: ahead + 1, of: rows.length + 1 };
    }
    return out;
  };
  const m = month();
  return { name: row0(name), level: L, now: await one(m), last: await one(before(m)) };
}

// ---------- the student's actions ----------
async function act(db, uid, d, ctx) {
  const { gems, cfg, level } = ctx;
  if (d.do === 'lgView') return view(db, uid, level, String(d.tab || 'country'), gems, cfg);
  if (d.do === 'lgRival') {
    const r = String(d.rival || '');
    if (r && (!/^[\w-]{6,60}$/.test(r) || r === uid)) bad('এঁকে রাইভাল বানানো যাবে না।', 'invalid-argument');
    const old = ((await db.doc(`rivals/${uid}`).get()).data() || {}).r || '';
    if (old === r) return view(db, uid, level, String(d.tab || 'country'), gems, cfg);
    const { FieldValue } = require('firebase-admin/firestore');
    if (old) await db.doc(`rivalOf/${old}`).set({ by: FieldValue.arrayRemove(uid) }, { merge: true });
    if (r) await db.doc(`rivalOf/${r}`).set({ by: FieldValue.arrayUnion(uid) }, { merge: true });
    await db.doc(`rivals/${uid}`).set({ r, at: Date.now() });
    return view(db, uid, level, String(d.tab || 'country'), gems, cfg);
  }
  if (d.do === 'lgPass') {
    const m = month();
    const n = ((await db.doc(`lg/${m}_${uid}`).get()).data() || {}).n || 0;
    const k = Math.round(Number(d.step) || 0);
    if (k < 1 || k > STEPS) bad('ভুল ধাপ।', 'invalid-argument');
    if (reached(n) < k) bad(`এই ধাপের জন্য এ মাসে ${k * PER_STEP} RP লাগবে।`);
    const p = prize(k);
    const { out } = await gems.update(db, uid, cfg, (g) => {
      if (!g.pass || g.pass.m !== m) g.pass = { m, got: [] };
      if (g.pass.got.includes(k)) return 'have';
      g.pass.got.push(k);
      chars.shard(g, p.shard); chars.star(g, p.star);
      if (p.gems && cfg.onGems) { g.spent -= p.gems; g.log = [{ at: Date.now(), amount: p.gems, what: `SEASON PASS — ধাপ ${k}` }, ...(g.log || [])].slice(0, 30); }
      if (p.title) { g.owned = [...new Set([...(g.owned || []), 't_season'])]; }
      return 'ok';
    });
    if (out === 'have') bad('এই ধাপের পুরস্কার নেওয়া হয়ে গেছে।');
    return view(db, uid, level, String(d.tab || 'country'), gems, cfg);
  }
  if (d.do === 'lgChamp') {
    const L = lv(level);
    const pm = before(month());
    const list = (((await db.doc(`lgTop/${pm}_${L}`).get()).data() || {}).list || []).slice(0, 3);
    const place = list.findIndex((x) => x.uid === uid);
    if (place < 0) bad('গত মাসের সেরা তিনে তুমি ছিলে না।');
    const id = `${pm}_${L}`;
    const { out } = await gems.update(db, uid, cfg, (g) => {
      g.champGot = g.champGot || [];
      if (g.champGot.includes(id)) return 'have';
      g.champGot = [id, ...g.champGot].slice(0, 12);
      if (cfg.onGems) { g.spent -= CHAMP[place]; g.log = [{ at: Date.now(), amount: CHAMP[place], what: `মাসের চ্যাম্পিয়ন — ${place + 1} নম্বর` }, ...(g.log || [])].slice(0, 30); }
      if (place === 0) g.owned = [...new Set([...(g.owned || []), 't_champ'])];
      return 'ok';
    });
    if (out === 'have') bad('পুরস্কারটি নেওয়া হয়ে গেছে।');
    return view(db, uid, level, String(d.tab || 'country'), gems, cfg);
  }
  return bad('ভুল অনুরোধ।', 'invalid-argument');
}

exports.leagueRules = { report, placeOf, bucket, add, rpOf, top, RP, act, view, prize, reached, put, addCol, ckey, dkey, month, before, STEPS, PER_STEP, CHAMP };
