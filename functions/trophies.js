// Trophies and rank-up prizes: each can be taken once ever. What counts is read from what the server
// itself recorded (ranks/*), except the study streak and corrected mistakes, which come from progress.
const { HttpsError } = require('firebase-functions/v2/https');
const { gemRules: gems } = require('./gems');

// [id, name, what to do, gems]
const TROPHIES = [
  ['first', 'প্রথম বিজয়', 'একটা 1v1 ম্যাচ জেতো', 10],
  ['sweep', 'ক্লিন সুইপ', 'একটা ম্যাচে সব প্রশ্ন ঠিক করো', 15],
  ['streak5', 'টানা ৫ জয়', 'পরপর ৫টা ম্যাচ জেতো', 30],
  ['comeback', 'কামব্যাক চ্যাম্পিয়ন', 'হারার পরের ম্যাচটাই জেতো', 20],
  ['study7', '৭ দিনের অটুট স্ট্রিক', 'টানা ৭ দিন পড়ো', 40],
  ['fix50', '৫০টা ভুল শোধরানো', 'আগে ভুল করা ৫০টা প্রশ্ন পরে ঠিক করো', 30],
];
// rank points are the battle's own (functions/battle.js)
// the same tiers as functions/battle.js, reached by a month's RP (functions/league.js)
const RANKS = [['ব্রোঞ্জ', 0, 0], ['সিলভার', 200, 25], ['গোল্ড', 600, 50], ['প্লাটিনাম', 1500, 75], ['ডায়মন্ড', 3000, 100], ['মাস্টার', 5000, 150]];

async function progressOf(db, uid) {
  const seasons = (await db.collection('ranks').where('uid', '==', uid).limit(60).get()).docs.map((x) => x.data());
  const raw = (await db.doc(`progress/${uid}`).get()).data() || {};
  const prog = raw.json ? JSON.parse(raw.json) : raw;
  const top = (f) => Math.max(0, ...seasons.map((s) => s[f] || 0));
  const all = (f) => seasons.reduce((a, s) => a + (s[f] || 0), 0);
  const fixed = Object.values(prog.red || {}).reduce((a, n) => a + (Number(n) || 0), 0);
  return {
    have: { first: all('w'), sweep: all('perfect'), streak5: top('best'), comeback: all('cb'), study7: Math.max((prog.streak || {}).best || 0, (prog.streak || {}).n || 0), fix50: fixed },
    need: { first: 1, sweep: 1, streak5: 5, comeback: 1, study7: 7, fix50: 50 },
    // the best month's RP so far
    rp: Math.max(0, ...(await db.collection('lg').where('uid', '==', uid).limit(60).get()).docs.map((x) => x.data().n || 0)),
  };
}

async function list(db, uid) {
  const p = await progressOf(db, uid);
  const taken = (((await db.doc(`gems/${uid}`).get()).data()) || {}).claimed || [];
  return {
    trophies: TROPHIES.map(([id, name, how, prize]) => ({ id, name, how, gems: prize, have: Math.min(p.need[id], p.have[id]), need: p.need[id], done: p.have[id] >= p.need[id], taken: taken.includes(id) })),
    ranks: RANKS.map(([name, at, prize], i) => ({ id: `rank${i}`, name, at, gems: prize, done: p.rp >= at, taken: taken.includes(`rank${i}`) })),
    rp: p.rp,
  };
}

const waiting = (x) => [...x.trophies, ...x.ranks].filter((t) => t.done && !t.taken && t.gems > 0).length;

async function claim(db, uid, cfg, id) {
  const x = await list(db, uid);
  const t = [...x.trophies, ...x.ranks].find((y) => y.id === id);
  if (!t || !t.done || !t.gems || !cfg.onGems) throw new HttpsError('failed-precondition', 'এই পুরস্কার এখনো নেওয়া যাবে না।');
  const got = await gems.claim(db, uid, cfg, id, t.gems, t.name);
  return { gems: got, ...(await list(db, uid)) };
}

exports.trophyRules = { list, waiting, claim };
