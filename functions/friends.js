// FRIENDS in the game zone: friend requests, finding a student (by name, or by the exact mobile number),
// suggestions (played together, same college or school, same district), the friends' league (this week's
// and this month's RP), the score between two friends, a nudge ("চলো পড়ি") and sending a 1v1 challenge.
// fr/{uid}:  { f: { uid: { n, at } }, inn: { uid: { n, col, dist, at } }, out: { uid: at }, met: { uid: { n, at } },
//              h2h: { uid: { w, l, d } }, poke: { uid: day }, blk: { uid: at }, noPhone, sd, sn, code }
// frCode/{code}: { uid }: a student's own "be my friend" link (#/battle/friends?f=CODE): whoever opens it becomes a friend
// dir/{uid}: { name, nk, nw, ck, col, dk, dist, level, at }: the directory a search reads (only what the cards show)
// lgw/{week}_{uid}: { n, name }: this week's RP (functions/league.js adds it next to the month's)
// All closed to browsers (no rule): the students reach them through the battle function (do: 'fr…').
const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue } = require('firebase-admin/firestore');
const xp = require('./xp');

const MAX_FRIENDS = 200;
const MAX_OUT = 50;
const MAX_IN = 100;
const SEARCH_DAY = 40; // searches a day (a number search must not become a way to list people)
// every message in English too: the English site shows details.en (js/store.js)
const EN_MSG = {
  'আজ অনেকবার খোঁজা হয়েছে, কাল আবার খোঁজো।': 'You have searched many times today. Search again tomorrow.',
  'অন্তত ২টা অক্ষর লেখো।': 'Type at least 2 letters.',
  'এঁকে বন্ধু বানানো যাবে না।': 'You cannot add this student as a friend.',
  'এই ছাত্রকে পাওয়া যায়নি।': 'This student was not found.',
  'এই ছাত্রকে বন্ধুর অনুরোধ পাঠানো যাবে না।': 'You cannot send a friend request to this student.',
  [`সর্বোচ্চ ${MAX_FRIENDS} জন বন্ধু রাখা যায়।`]: `You can have at most ${MAX_FRIENDS} friends.`,
  'অনেকগুলো অনুরোধ এখনো ঝুলে আছে। আগে কেউ গ্রহণ করুক, বা কিছু অনুরোধ বাতিল করো।': 'Many of your requests are still waiting. Wait for some to be accepted, or cancel a few.',
  'এই ছাত্রের কাছে এখন অনেক অনুরোধ জমে আছে, পরে চেষ্টা করো।': 'This student has too many waiting requests. Try later.',
  'অনুরোধটি পাওয়া যায়নি।': 'The request was not found.',
  'অনুরোধটি আর নেই।': 'This request is no longer there.',
  'ভুল অনুরোধ।': 'Invalid request.',
  'শুধু বন্ধুকে খোঁচা দেওয়া যায়।': 'You can only nudge a friend.',
  'আজ একে একবার খোঁচা দিয়েছ, কাল আবার দিও।': 'You already nudged this friend today. Try tomorrow.',
  'শুধু বন্ধুকে সরাসরি চ্যালেঞ্জ পাঠানো যায়।': 'You can only send a challenge directly to a friend.',
  'এই চ্যালেঞ্জটি পাঠানো যাবে না।': 'This challenge cannot be sent.',
  'এই চ্যালেঞ্জে আগেই একজন যোগ দিয়েছে।': 'Someone has already joined this challenge.',
  'লিংক বানানো গেল না, আবার চেষ্টা করো।': 'Could not make the link. Please try again.',
  'লিংকটা আর কাজ করছে না।': 'This link no longer works.',
  'এই লিংক দিয়ে বন্ধু হওয়া যাবে না।': 'You cannot become friends with this link.',
  'শুধু বন্ধুকে রুমে ডাকা যায়।': 'You can only call a friend to the room.',
  'রুমটা এখন আর খোলা নেই।': 'The room is no longer open.',
};
const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg, { en: EN_MSG[msg] || 'Something went wrong. Please try again.' }); };
const okId = (u) => /^[\w-]{6,60}$/.test(String(u || ''));

// ---------- pure parts (functions/friends.test.js) ----------
const norm = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const ckey = (c) => String(c || '').normalize('NFC').toLowerCase().replace(/[\s.,'’()\-]+/g, '').slice(0, 60);
const dkey = (d) => String(d || '').normalize('NFC').trim().replace(/[\s/]+/g, '-').slice(0, 30);
// the week starts on Saturday, as in Bangladesh: 'w2026-12-26'
function weekOf(t = Date.now()) {
  const d = new Date(`${xp.dayOf(t)}T00:00:00Z`);
  const back = (d.getUTCDay() + 1) % 7; // Saturday 0, Sunday 1 … Friday 6
  return `w${new Date(d.getTime() - back * 864e5).toISOString().slice(0, 10)}`;
}
const lastWeek = (t = Date.now()) => weekOf(new Date(`${weekOf(t).slice(1)}T00:00:00Z`).getTime() - 864e5);
const phoneOf = (q) => { const p = String(q || '').replace(/[\s-]/g, '').replace(/^\+?88/, ''); return /^01[3-9]\d{8}$/.test(p) ? p : ''; };
// the friends' board: most RP first, then the name
const board = (rows) => rows.slice().sort((a, b) => b.n - a.n || String(a.name).localeCompare(String(b.name)));
// what a request does: become friends at once if the other one asked first
function ask(me, them, uid, to) {
  if (me.f[to]) return 'friends';
  if (them.blk[uid] || me.blk[to]) return 'blocked';
  if (me.inn[to]) return 'accept';
  if (me.out[to]) return 'sent';
  if (Object.keys(me.f).length >= MAX_FRIENDS) return 'full';
  if (Object.keys(me.out).length >= MAX_OUT) return 'many';
  if (Object.keys(them.inn).length >= MAX_IN && !them.inn[uid]) return 'theirFull';
  return 'ask';
}
const blankFr = (x) => ({ f: {}, inn: {}, out: {}, met: {}, h2h: {}, poke: {}, blk: {}, ...(x || {}) });
// how many friends two students share
const mutual = (a, b) => Object.keys(a || {}).filter((k) => b && b[k]).length;
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// ---------- the store ----------
const frRef = (db, uid) => db.doc(`fr/${uid}`);
const readFr = async (db, uid) => blankFr((await frRef(db, uid).get()).data());
const nameOf = (u) => String((u && u.name) || 'ছাত্র').trim().split(/\s+/).slice(0, 3).join(' ').slice(0, 40);
const colOf = (u) => String((u && (u.college || u.school)) || '').trim().slice(0, 60);

// the student's own card in the directory, written when it changed (or after a week)
async function putDir(db, uid, u) {
  const name = nameOf(u);
  const col = colOf(u);
  const dist = String(u.district || '').trim().slice(0, 30);
  const level = u.level === 'ssc' ? 'ssc' : 'hsc';
  const row = { name, nk: norm(name), nw: norm(name).split(' ').filter(Boolean).slice(0, 4), col, ck: ckey(col), dist, dk: dkey(dist), level };
  const ref = db.doc(`dir/${uid}`);
  const old = (await ref.get()).data();
  if (old && old.nk === row.nk && old.ck === row.ck && old.dk === row.dk && old.level === level && Date.now() - (old.at || 0) < 7 * 864e5) return old;
  await ref.set({ ...row, at: Date.now() });
  return row;
}

// a notification, with its English (en) for the English site (js/notes.js)
async function note(db, to, title, body, link = '#/battle/friends', en = null) {
  await db.collection('notes').doc().set({ to, title: String(title).slice(0, 120), body: String(body).slice(0, 400), link, read: false, at: Date.now(), ...(en ? { en: { title: String(en[0]).slice(0, 120), body: String(en[1] || '').slice(0, 400) } } : {}) });
}

// what the cards need for many students at once: the directory and the week's and month's RP
async function cards(db, uids, extra = {}) {
  if (!uids.length) return [];
  const wk = weekOf();
  const m = xp.dayOf(Date.now()).slice(0, 7);
  const dirs = await db.getAll(...uids.map((u) => db.doc(`dir/${u}`)));
  const wks = await db.getAll(...uids.map((u) => db.doc(`lgw/${wk}_${u}`)));
  const mos = await db.getAll(...uids.map((u) => db.doc(`lg/${m}_${u}`)));
  return uids.map((u, i) => {
    const d = dirs[i].data() || {};
    return { uid: u, name: d.name || (extra[u] && extra[u].n) || 'ছাত্র', col: d.col || '', dist: d.dist || '', level: d.level || '', wk: (wks[i].data() || {}).n || 0, mo: (mos[i].data() || {}).n || 0 };
  });
}

// ---------- the actions ----------
async function home(db, uid, u, look) {
  const meDir = await putDir(db, uid, u);
  const me = await readFr(db, uid);
  const ids = Object.keys(me.f);
  const list = await cards(db, [uid, ...ids], me.f);
  const mine = list.shift();
  const day = xp.dayOf(Date.now());
  // the faces (worn character, frame) of the board's best, the rest show a letter
  const ranked = board(list.map((x) => ({ ...x, n: x.wk })));
  const faces = {};
  await Promise.all([uid, ...ranked.slice(0, 30).map((x) => x.uid)].map(async (x) => { faces[x] = await look(db, x).catch(() => ({})); }));
  const friends = list.map((x) => ({ ...x, ...(faces[x.uid] || {}), h2h: me.h2h[x.uid] || { w: 0, l: 0, d: 0 }, poked: me.poke[x.uid] === day, since: me.f[x.uid].at || 0 }));
  // last week's best among friends (and me), for the crown
  const lw = lastWeek();
  const all = [uid, ...ids];
  const prev = all.length ? await db.getAll(...all.map((x) => db.doc(`lgw/${lw}_${x}`))) : [];
  const pb = board(prev.map((s, i) => ({ uid: all[i], name: (s.data() || {}).name || '', n: (s.data() || {}).n || 0 })).filter((x) => x.n > 0))[0] || null;
  const inn = Object.entries(me.inn).sort((a, b) => b[1].at - a[1].at).map(([k, v]) => ({ uid: k, name: v.n, col: v.col || '', dist: v.dist || '', at: v.at }));
  const blocked = Object.keys(me.blk).length ? (await cards(db, Object.keys(me.blk))).map((x) => ({ uid: x.uid, name: x.name })) : [];
  const outIds = Object.keys(me.out);
  const out = (await cards(db, outIds)).map((x) => ({ uid: x.uid, name: x.name, col: x.col }));
  return {
    week: weekOf(), me: { ...mine, ...(faces[uid] || {}), name: meDir.name, col: meDir.col, dist: meDir.dist, noPhone: !!me.noPhone },
    friends, inn, out, blocked, code: me.code || '', champ: pb && { uid: pb.uid, name: pb.uid === uid ? meDir.name : pb.name, n: pb.n, me: pb.uid === uid },
    suggest: await suggest(db, uid, me, meDir),
  };
}

async function suggest(db, uid, me, meDir) {
  const skip = new Set([uid, ...Object.keys(me.f), ...Object.keys(me.out), ...Object.keys(me.inn), ...Object.keys(me.blk)]);
  const seen = new Map();
  const add = (id, why) => { if (!skip.has(id) && !seen.has(id)) seen.set(id, why); };
  Object.entries(me.met).sort((a, b) => b[1].at - a[1].at).slice(0, 10).forEach(([id]) => add(id, 'met'));
  // friends of my newest friends: the more friends in common, the higher
  const near = Object.entries(me.f).sort((a, b) => b[1].at - a[1].at).slice(0, 15).map(([k]) => k);
  const fof = near.length ? (await db.getAll(...near.map((k) => frRef(db, k)))).map((x) => blankFr(x.data())) : [];
  const common = {};
  fof.forEach((x) => Object.keys(x.f).forEach((k) => { common[k] = (common[k] || 0) + 1; }));
  Object.entries(common).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([id]) => add(id, 'mutual'));
  if (meDir.ck) (await db.collection('dir').where('ck', '==', meDir.ck).limit(40).get()).docs.forEach((x) => add(x.id, 'col'));
  if (meDir.dk) (await db.collection('dir').where('dk', '==', meDir.dk).where('level', '==', meDir.level).limit(40).get()).docs.forEach((x) => add(x.id, 'dist'));
  const ids = [...seen.keys()].slice(0, 24);
  return (await cards(db, ids, me.met)).map((x) => ({ uid: x.uid, name: x.name, col: x.col, dist: x.dist, why: seen.get(x.uid), mo: x.mo, mutual: common[x.uid] || 0 }));
}

async function search(db, uid, q) {
  const today = xp.dayOf(Date.now());
  const ref = frRef(db, uid);
  const ok = await db.runTransaction(async (t) => {
    const x = blankFr((await t.get(ref)).data());
    const n = x.sd === today ? x.sn || 0 : 0;
    if (n >= SEARCH_DAY) return false;
    t.set(ref, { sd: today, sn: n + 1 }, { merge: true });
    return true;
  });
  if (!ok) bad('আজ অনেকবার খোঁজা হয়েছে, কাল আবার খোঁজো।', 'resource-exhausted');
  const me = await readFr(db, uid);
  const state = (id) => (me.f[id] ? 'friend' : me.out[id] ? 'sent' : me.inn[id] ? 'asked' : '');
  const ph = phoneOf(q);
  let ids = [];
  if (ph) {
    // only the exact number, and only if that student lets numbers find them
    const p = (await db.doc(`phones/${ph}`).get()).data();
    if (p && p.uid && p.uid !== uid && !((await db.doc(`fr/${p.uid}`).get()).data() || {}).noPhone) {
      const u = (await db.doc(`users/${p.uid}`).get()).data();
      if (u) { await putDir(db, p.uid, u); ids = [p.uid]; }
    }
  } else {
    const k = norm(q);
    if (k.length < 2) bad('অন্তত ২টা অক্ষর লেখো।', 'invalid-argument');
    const word = k.split(' ')[0];
    const [a, b] = await Promise.all([
      db.collection('dir').where('nk', '>=', k).where('nk', '<', `${k}\uf8ff`).limit(15).get(),
      db.collection('dir').where('nw', 'array-contains', word).limit(25).get(),
    ]);
    const hit = new Set();
    [...a.docs, ...b.docs].forEach((x) => { if (x.id !== uid && (x.data().nk || '').includes(k)) hit.add(x.id); });
    ids = [...hit].slice(0, 20);
  }
  return { list: (await cards(db, ids)).map((x) => ({ uid: x.uid, name: x.name, col: x.col, dist: x.dist, mo: x.mo, state: state(x.uid) })), byPhone: !!ph };
}

async function request(db, uid, u, to) {
  if (!okId(to) || to === uid) bad('এঁকে বন্ধু বানানো যাবে না।', 'invalid-argument');
  const them = (await db.doc(`users/${to}`).get()).data();
  if (!them) bad('এই ছাত্রকে পাওয়া যায়নি।', 'not-found');
  const name = nameOf(u);
  let what = '';
  await db.runTransaction(async (t) => {
    const [a, b] = [await t.get(frRef(db, uid)), await t.get(frRef(db, to))];
    const me = blankFr(a.data()); const ot = blankFr(b.data());
    what = ask(me, ot, uid, to);
    if (what === 'accept') {
      const at = Date.now();
      t.set(frRef(db, uid), { f: { [to]: { n: nameOf(them), at } }, inn: { [to]: FieldValue.delete() } }, { merge: true });
      t.set(frRef(db, to), { f: { [uid]: { n: name, at } }, out: { [uid]: FieldValue.delete() } }, { merge: true });
    } else if (what === 'ask') {
      t.set(frRef(db, uid), { out: { [to]: Date.now() } }, { merge: true });
      t.set(frRef(db, to), { inn: { [uid]: { n: name, col: colOf(u), dist: String(u.district || '').slice(0, 30), at: Date.now() } } }, { merge: true });
    }
  });
  if (what === 'blocked') bad('এই ছাত্রকে বন্ধুর অনুরোধ পাঠানো যাবে না।');
  if (what === 'full') bad(`সর্বোচ্চ ${MAX_FRIENDS} জন বন্ধু রাখা যায়।`);
  if (what === 'many') bad('অনেকগুলো অনুরোধ এখনো ঝুলে আছে। আগে কেউ গ্রহণ করুক, বা কিছু অনুরোধ বাতিল করো।');
  if (what === 'theirFull') bad('এই ছাত্রের কাছে এখন অনেক অনুরোধ জমে আছে, পরে চেষ্টা করো।');
  if (what === 'accept') await note(db, to, `🤝 ${name} এখন তোমার বন্ধু!`, 'বন্ধুদের লিগে একে অপরকে টপকাও, চ্যালেঞ্জ পাঠাও।', undefined, [`🤝 ${name} is now your friend!`, 'Get ahead of each other in the friends\' league, send a challenge.']);
  if (what === 'ask') await note(db, to, `👋 ${name} তোমার বন্ধু হতে চায়`, `${colOf(u) ? `${colOf(u)} · ` : ''}গ্রহণ করলে বন্ধুদের লিগে দুজনেই থাকবে।`, undefined, [`👋 ${name} wants to be your friend`, `${colOf(u) ? `${colOf(u)} · ` : ''}Accept and you will both be in the friends' league.`]);
  return { done: what };
}

async function answer(db, uid, u, from, yes) {
  if (!okId(from)) bad('অনুরোধটি পাওয়া যায়নি।', 'invalid-argument');
  const name = nameOf(u);
  let fromName = '';
  await db.runTransaction(async (t) => {
    const [a, b] = [await t.get(frRef(db, uid)), await t.get(frRef(db, from))];
    const me = blankFr(a.data()); const ot = blankFr(b.data());
    if (!me.inn[from]) bad('অনুরোধটি আর নেই।');
    fromName = me.inn[from].n;
    if (yes && Object.keys(me.f).length >= MAX_FRIENDS) bad(`সর্বোচ্চ ${MAX_FRIENDS} জন বন্ধু রাখা যায়।`);
    const at = Date.now();
    t.set(frRef(db, uid), { inn: { [from]: FieldValue.delete() }, ...(yes ? { f: { [from]: { n: fromName, at } } } : {}) }, { merge: true });
    t.set(frRef(db, from), { out: { [uid]: FieldValue.delete() }, ...(yes && Object.keys(ot.f).length < MAX_FRIENDS ? { f: { [uid]: { n: name, at } } } : {}) }, { merge: true });
  });
  if (yes) await note(db, from, `🤝 ${name} তোমার অনুরোধ গ্রহণ করেছে`, 'এখন তোমরা বন্ধু। বন্ধুদের লিগে দেখা হবে!', undefined, [`🤝 ${name} accepted your request`, 'You are friends now. See you in the friends\' league!']);
  return { ok: true };
}

// unfriend, or take back a request
async function drop(db, uid, other) {
  if (!okId(other)) bad('ভুল অনুরোধ।', 'invalid-argument');
  const del = { f: { [other]: FieldValue.delete() }, out: { [other]: FieldValue.delete() } };
  await frRef(db, uid).set(del, { merge: true });
  await frRef(db, other).set({ f: { [uid]: FieldValue.delete() }, inn: { [uid]: FieldValue.delete() } }, { merge: true });
  return { ok: true };
}

const POKES_EN = ['Let\'s study together today! 📚', 'Done today\'s missions? I have 😎', 'I\'m about to pass you in the league! 🏃', 'How about a battle? ⚔️'];
const POKES = ['চলো আজ একসাথে পড়ি! 📚', 'আজকের মিশন শেষ করেছ? আমি করেছি 😎', 'লিগে তোমাকে টপকে যাচ্ছি কিন্তু! 🏃', 'একটা ব্যাটল হয়ে যাক? ⚔️'];
async function poke(db, uid, u, to, k) {
  const me = await readFr(db, uid);
  if (!me.f[to]) bad('শুধু বন্ধুকে খোঁচা দেওয়া যায়।');
  const day = xp.dayOf(Date.now());
  if (me.poke[to] === day) bad('আজ একে একবার খোঁচা দিয়েছ, কাল আবার দিও।');
  // yesterday's and older marks are cleared, so the record stays small
  const keep = Object.fromEntries(Object.entries(me.poke).filter(([, d]) => d === day));
  await frRef(db, uid).update({ poke: { ...keep, [to]: day } });
  const pk = Math.max(0, Math.min(POKES.length - 1, Math.round(Number(k) || 0)));
  await note(db, to, `👋 ${nameOf(u)}: ${POKES[pk]}`, 'বন্ধুদের লিগ দেখো, আর পাল্টা খোঁচা দাও!', undefined, [`👋 ${nameOf(u)}: ${POKES_EN[pk]}`, 'Check the friends\' league and nudge back!']);
  return { ok: true };
}

// a 1v1 challenge the student has played, sent to a friend inside the app
async function sendChallenge(db, uid, u, to, id) {
  if (!okId(to) || !/^[\w-]{6,40}$/.test(String(id || ''))) bad('ভুল অনুরোধ।', 'invalid-argument');
  const me = await readFr(db, uid);
  if (!me.f[to]) bad('শুধু বন্ধুকে সরাসরি চ্যালেঞ্জ পাঠানো যায়।');
  const b = (await db.doc(`battles/${id}`).get()).data();
  if (!b || b.by !== uid || b.kind !== 'friend') bad('এই চ্যালেঞ্জটি পাঠানো যাবে না।');
  if (Object.keys(b.players).length >= 2) bad('এই চ্যালেঞ্জে আগেই একজন যোগ দিয়েছে।');
  const c = (await db.doc(`challenges/${id}`).get()).data() || {};
  await note(db, to, `⚔️ ${nameOf(u)} তোমাকে চ্যালেঞ্জ করেছে!`, `${b.title}${c.n ? ` · ${c.ok}/${c.n} পেয়েছে, হারাতে পারবে?` : ''}`, `#/battle/join/${id}`, [`⚔️ ${nameOf(u)} has challenged you!`, `${b.title}${c.n ? ` · scored ${c.ok}/${c.n}, can you beat it?` : ''}`]);
  return { ok: true };
}

// after a friend's 1v1 both have finished: the score between the two, and "played together"
async function played(db, a, aName, b, bName, resOfB) {
  const at = Date.now();
  const inc = () => FieldValue.increment(1);
  const bk = resOfB === 'w' ? 'w' : resOfB === 'l' ? 'l' : 'd';
  const ak = bk === 'w' ? 'l' : bk === 'l' ? 'w' : 'd';
  await frRef(db, a).set({ met: { [b]: { n: bName, at } }, h2h: { [b]: { [ak]: inc() } } }, { merge: true });
  await frRef(db, b).set({ met: { [a]: { n: aName, at } }, h2h: { [a]: { [bk]: inc() } } }, { merge: true });
}

// this week's RP next to the month's (called from league.add)
async function addWeek(db, uid, name, n) {
  if (!(n > 0)) return;
  await db.doc(`lgw/${weekOf()}_${uid}`).set({ n: FieldValue.increment(n), name: String(name || 'ছাত্র').slice(0, 30), at: Date.now() }, { merge: true }).catch(() => {});
}

// block: no requests either way, and the friendship ends
async function block(db, uid, other, on) {
  if (!okId(other) || other === uid) bad('ভুল অনুরোধ।', 'invalid-argument');
  if (on) {
    await drop(db, uid, other);
    await frRef(db, uid).set({ blk: { [other]: Date.now() }, inn: { [other]: FieldValue.delete() } }, { merge: true });
    await frRef(db, other).set({ out: { [uid]: FieldValue.delete() } }, { merge: true });
  } else await frRef(db, uid).set({ blk: { [other]: FieldValue.delete() } }, { merge: true });
  return { ok: true };
}

// my own friend link's code, made once
async function myCode(db, uid) {
  const me = await readFr(db, uid);
  if (me.code) return me.code;
  for (let i = 0; i < 6; i += 1) {
    const code = Array.from({ length: 6 }, () => CODE_ABC[Math.floor(Math.random() * CODE_ABC.length)]).join('');
    const ok = await db.runTransaction(async (t) => {
      const r = db.doc(`frCode/${code}`);
      if ((await t.get(r)).exists) return false;
      t.set(r, { uid, at: Date.now() });
      t.set(frRef(db, uid), { code }, { merge: true });
      return true;
    });
    if (ok) return code;
  }
  return bad('লিংক বানানো গেল না, আবার চেষ্টা করো।', 'unavailable');
}

// someone opened my friend link: the link is my yes, opening it is theirs, so we are friends at once
async function byLink(db, uid, u, code) {
  const c = (await db.doc(`frCode/${String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)}`).get()).data();
  if (!c || !c.uid) bad('লিংকটা আর কাজ করছে না।', 'not-found');
  if (c.uid === uid) return { self: true };
  const them = (await db.doc(`users/${c.uid}`).get()).data() || {};
  let what = '';
  await db.runTransaction(async (t) => {
    const [a, b] = [await t.get(frRef(db, uid)), await t.get(frRef(db, c.uid))];
    const me = blankFr(a.data()); const ot = blankFr(b.data());
    if (me.f[c.uid]) { what = 'friends'; return; }
    if (ot.blk[uid] || me.blk[c.uid]) { what = 'blocked'; return; }
    if (Object.keys(me.f).length >= MAX_FRIENDS || Object.keys(ot.f).length >= MAX_FRIENDS) { what = 'full'; return; }
    const at = Date.now();
    t.set(frRef(db, uid), { f: { [c.uid]: { n: nameOf(them), at } }, inn: { [c.uid]: FieldValue.delete() }, out: { [c.uid]: FieldValue.delete() } }, { merge: true });
    t.set(frRef(db, c.uid), { f: { [uid]: { n: nameOf(u), at } }, inn: { [uid]: FieldValue.delete() }, out: { [uid]: FieldValue.delete() } }, { merge: true });
    what = 'new';
  });
  if (what === 'blocked') bad('এই লিংক দিয়ে বন্ধু হওয়া যাবে না।');
  if (what === 'full') bad(`সর্বোচ্চ ${MAX_FRIENDS} জন বন্ধু রাখা যায়।`);
  if (what === 'new') await note(db, c.uid, `🤝 ${nameOf(u)} তোমার লিংক দিয়ে বন্ধু হয়েছে!`, 'বন্ধুদের লিগে স্বাগত জানাও, একটা চ্যালেঞ্জ পাঠাও।', undefined, [`🤝 ${nameOf(u)} became your friend through your link!`, 'Welcome them to the friends\' league and send a challenge.']);
  return { done: what, name: nameOf(them) };
}

// call a friend into my squad room's lobby
async function roomCall(db, uid, u, to, code) {
  const me = await readFr(db, uid);
  if (!me.f[to]) bad('শুধু বন্ধুকে রুমে ডাকা যায়।');
  const c = (await db.doc(`roomCodes/${String(code || '').replace(/\D/g, '').slice(0, 6)}`).get()).data();
  const r = c && (await db.doc(`rooms/${c.id}`).get()).data();
  if (!r || r.status !== 'lobby' || !r.players[uid]) bad('রুমটা এখন আর খোলা নেই।');
  await note(db, to, `🎮 ${nameOf(u)} তোমাকে স্কোয়াড রুমে ডাকছে`, `রুম কোড ${r.code} · ${r.size}v${r.size}${r.title ? ` · ${r.title}` : ''}`, `#/battle/squad/c${r.code}`, [`🎮 ${nameOf(u)} is calling you to a squad room`, `Room code ${r.code} · ${r.size}v${r.size}${r.title ? ` · ${r.title}` : ''}`]);
  return { ok: true };
}

async function act(db, uid, d, ctx) {
  const { user, look } = ctx;
  if (d.do === 'frHome') return home(db, uid, user, look);
  if (d.do === 'frSearch') return search(db, uid, String(d.q || '').slice(0, 40));
  if (d.do === 'frAsk') return request(db, uid, user, String(d.to || ''));
  if (d.do === 'frYes' || d.do === 'frNo') return answer(db, uid, user, String(d.from || ''), d.do === 'frYes');
  if (d.do === 'frDrop') return drop(db, uid, String(d.uid || ''));
  if (d.do === 'frPoke') return poke(db, uid, user, String(d.to || ''), d.k);
  if (d.do === 'frSend') return sendChallenge(db, uid, user, String(d.to || ''), String(d.id || ''));
  if (d.do === 'frBlock') return block(db, uid, String(d.uid || ''), d.on !== false);
  if (d.do === 'frCode') return { code: await myCode(db, uid) };
  if (d.do === 'frLink') return byLink(db, uid, user, d.code);
  if (d.do === 'frRoom') return roomCall(db, uid, user, String(d.to || ''), d.code);
  if (d.do === 'frPrivacy') { await frRef(db, uid).set({ noPhone: !!d.noPhone }, { merge: true }); return { ok: true }; }
  return bad('ভুল অনুরোধ।', 'invalid-argument');
}

exports.friendRules = { act, played, addWeek, putDir, weekOf, lastWeek, phoneOf, norm, board, ask, blankFr, mutual, POKES };
