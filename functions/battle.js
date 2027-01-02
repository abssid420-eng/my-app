// 1v1 battle. The server picks the questions, times every answer and keeps the score and the rank, so a
// changed page cannot win. battles/*, battleRuns/* and ranks/* are closed to browsers (no rule allows them).
// No money and no XP is given for a battle: two friends could otherwise lose to each other on purpose.
// (Right answers still count as ordinary practice on the student's own phone.)
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const xp = require('./xp');
const { gemRules: gems } = require('./gems');
const { dailyRules: dailyR } = require('./daily');
const { trophyRules: trophy } = require('./trophies');
const { roomRules: room } = require('./room');
const { texamRules: texam } = require('./texam');
const { eventRules: evx } = require('./event');
const { cquizRules: cquiz } = require('./cquiz');
const { charRules: chars } = require('./chars');
const { bossRules: boss } = require('./boss');
const { revengeRules: revenge } = require('./revenge');
const { leagueRules: league } = require('./league');
const { friendRules: friends } = require('./friends');
const { promoRules: promo } = require('./promo');

// tiers by this month's RP (functions/league.js gives the RP of every game)
const TIERS = [['ব্রোঞ্জ', 0], ['সিলভার', 200], ['গোল্ড', 600], ['প্লাটিনাম', 1500], ['ডায়মন্ড', 3000], ['মাস্টার', 5000]];
const WIN = league.RP.win;
const DRAW = league.RP.draw;
const LOSS = 8;
const PAIR_MAX = 3; // ranked matches against the same student in one day
const WAIT = 12000; // how long a quick match waits for a real opponent
const STALE = 5 * 60000; // a match left half-way is closed after this (so leaving is not a way out of losing)
const LEFT = 12 * 60000; // the same, seen from the game zone's front page: longer than any whole match
const GAME_SEC = 300; // a match gives at least five minutes: with few questions each gets more time
const SHOW = 1500; // the time the right answer stays on screen, not charged to the next question
const MISSIONS = [['play', 'দুইটা ম্যাচ খেলো', 2], ['win', 'একটা ম্যাচ জেতো', 1], ['right', '১৫টা সঠিক উত্তর দাও', 15]];
const MISSION_RP = league.RP.mission;

const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg); };
const tierOf = (rp) => {
  let i = 0;
  while (i + 1 < TIERS.length && rp >= TIERS[i + 1][1]) i += 1;
  return { i, name: TIERS[i][0], floor: TIERS[i][1], next: TIERS[i + 1] ? TIERS[i + 1][1] : 0, nextName: TIERS[i + 1] ? TIERS[i + 1][0] : '' };
};
// 100 for a right answer, up to 100 more for speed; the last two questions count one and a half times
const points = (ok, ms, sec, last) => (ok ? (100 + Math.round(100 * Math.max(0, 1 - ms / (sec * 1000)))) * (last ? 1.5 : 1) : 0);
const total = (p) => p.ans.reduce((a, x) => a + x.pts, 0);
const rights = (p) => p.ans.filter((x) => x.ok).length;
const season = () => xp.dayOf(Date.now()).slice(0, 7);
const blank = (uid, level, name) => ({ season: season(), uid, level, name, rp: 0, w: 0, l: 0, d: 0, streak: 0, best: 0, played: 0, perfect: 0, day: '', ranked: 0, vs: {}, mis: { play: 0, win: 0, right: 0, got: [] }, open: '', log: [] });

const rankRef = (db, uid) => db.doc(`ranks/${season()}_${uid}`);
// the season's best of one class, kept with every result (so the board never depends on how many play)
const TOP_KEEP = 100;
const topRef = (db, level) => db.doc(`rankTop/${season()}_${level}`);
const byRank = (a, b) => b.rp - a.rp || b.w - a.w;
const putTop = (list, r) => [...(list || []).filter((x) => x.uid !== r.uid), { uid: r.uid, name: r.name, rp: r.rp, w: r.w }].sort(byRank).slice(0, TOP_KEEP);
// the first look in a season with no board yet: made once from the ranks themselves
async function topOf(db, level) {
  const ref = topRef(db, level);
  const had = (await ref.get()).data();
  if (had) return had.list || [];
  const all = (await db.collection('ranks').where('season', '==', season()).where('level', '==', level).limit(3000).get()).docs.map((x) => x.data()).filter((x) => x.played > 0);
  const list = all.map((x) => ({ uid: x.uid, name: x.name, rp: x.rp, w: x.w })).sort(byRank).slice(0, TOP_KEEP);
  await ref.set({ list, at: Date.now() });
  return list;
}

// one student's result goes into their rank (once: me.settled)
async function settle(db, id, uid, cfg) {
  const done = await judge(db, id, uid, cfg);
  // a comeback gives the entry back
  // knowledge shards for the right answers (the characters' gear)
  if (done && done.right) await gems.update(db, uid, cfg, (g) => { chars.shard(g, done.right); return true; });
  // the right answers hit the week's boss; the wrong ones come back tomorrow in the revenge round
  const bt = done ? (await db.doc(`battles/${id}`).get()).data() : null;
  const me = bt && bt.players[uid];
  if (me) {
    await boss.hit(db, uid, me.name, bt.level, done.right);
    // the month's RP: the right answers, the win or draw, the missions (losing takes nothing)
    done.rp = league.RP.right * done.right + (done.delta || 0) + (done.bonus || 0);
    done.rpNow = await league.add(db, uid, me.name, bt.level, done.rp);
    const bref = db.doc(`battles/${id}`);
    await db.runTransaction(async (t) => { const b = (await t.get(bref)).data(); b.players[uid].settled.rp = done.rp; t.update(bref, { players: b.players }); }).catch(() => {});
    await revenge.record(db, uid, bt.qs.map((q, i) => (me.ans[i] && !me.ans[i].ok ? { k: bt.key, q: q.id } : null)).filter(Boolean));
  }
  // a ranked win also pays gems
  if (done && done.res === 'w' && done.ranked) {
    const got = await gems.duelPrize(db, uid, cfg, bt ? bt.key : '');
    if (got) {
      done.gems = got;
      const ref = db.doc(`battles/${id}`);
      await db.runTransaction(async (t) => {
        const b = (await t.get(ref)).data();
        b.players[uid].settled.gems = got;
        t.update(ref, { players: b.players });
      });
    }
  }
  return done;
}
async function judge(db, id, uid, cfg) {
  const ref = db.doc(`battles/${id}`);
  const rRef = rankRef(db, uid);
  return db.runTransaction(async (t) => {
    const b = (await t.get(ref)).data();
    const me = b && b.players[uid];
    const otherId = b && Object.keys(b.players).find((x) => x !== uid);
    const other = otherId && b.players[otherId];
    if (!me || !other || me.settled || me.ans.length < b.qs.length || other.ans.length < b.qs.length) return null;
    const r = (await t.get(rRef)).data() || blank(uid, b.level, me.name);
    const tRef = topRef(db, b.level);
    const board = (await t.get(tRef)).data();
    const today = xp.dayOf(Date.now());
    if (r.day !== today) Object.assign(r, { day: today, ranked: 0, vs: {}, mis: { play: 0, win: 0, right: 0, got: [] } });
    const mine = total(me);
    const theirs = total(other);
    const res = mine > theirs ? 'w' : mine < theirs ? 'l' : 'd';
    const ranked = r.ranked < cfg.battleRanked && (r.vs[otherId] || 0) < PAIR_MAX;
    let delta = 0;
    if (ranked) {
      delta = res === 'w' ? WIN : res === 'd' ? DRAW : 0;
      r.ranked += 1;
      r.vs[otherId] = (r.vs[otherId] || 0) + 1;
    }
    const shield = false;
    const comeback = ranked && res === 'w' && Date.now() - (r.lostAt || 0) < 30 * 60000;
    if (ranked) r.lostAt = res === 'l' ? Date.now() : 0;
    if (comeback) r.cb = (r.cb || 0) + 1;
    r[res] += 1;
    r.played += 1;
    r.streak = res === 'w' ? r.streak + 1 : res === 'd' ? r.streak : 0;
    r.best = Math.max(r.best, r.streak);
    if (rights(me) === b.qs.length) r.perfect += 1;
    // for the player card: answering speed, and the last question under pressure
    r.ms = (r.ms || 0) + me.ans.reduce((a, x) => a + x.ms, 0);
    r.an = (r.an || 0) + me.ans.length;
    r.sec = b.sec;
    r.cn = (r.cn || 0) + 1;
    r.cr = (r.cr || 0) + (me.ans[me.ans.length - 1].ok ? 1 : 0);
    r.mis.play += 1;
    if (res === 'w') r.mis.win += 1;
    r.mis.right += rights(me);
    let bonus = 0;
    for (const [k, , need] of MISSIONS) if (r.mis[k] >= need && !r.mis.got.includes(k)) { r.mis.got.push(k); bonus += MISSION_RP; }
    r.rp = Math.max(0, r.rp + delta + bonus);
    r.name = me.name;
    r.level = b.level;
    if (r.open === id) r.open = '';
    r.log = [{ id, at: Date.now(), vs: other.name, mine, theirs, res, delta: delta + bonus, title: b.title }, ...(r.log || [])].slice(0, 10);
    me.settled = { res, delta, bonus, ranked, shield, comeback, right: rights(me) };
    t.set(rRef, r);
    // a board not made yet this season is made from the ranks on the next look (topOf)
    if (board) t.set(tRef, { list: putTop(board.list, r), at: Date.now() });
    t.update(ref, { players: b.players });
    return me.settled;
  });
}

// every unanswered question counts as wrong
async function forfeit(db, id, uid, cfg) {
  const ref = db.doc(`battles/${id}`);
  await db.runTransaction(async (t) => {
    const b = (await t.get(ref)).data();
    const me = b && b.players[uid];
    if (!me || me.ans.length >= b.qs.length) return;
    while (me.ans.length < b.qs.length) me.ans.push({ pick: -1, ok: false, ms: b.sec * 1000, pts: 0 });
    t.update(ref, { players: b.players });
  });
  await finish(db, id, uid, cfg);
}

// after my last answer: keep my run as a future opponent, then settle whoever can be settled
async function finish(db, id, uid, cfg) {
  const b = (await db.doc(`battles/${id}`).get()).data();
  const me = b.players[uid];
  if (me.ans.length < b.qs.length) return;
  if (rights(me) > 0) await db.doc(`battleRuns/${id}_${uid}`).set({ key: b.key, uid, name: me.name, at: Date.now(), qs: b.qs.map((q) => q.id), sec: b.sec, ans: me.ans.map((x) => ({ ok: x.ok, ms: x.ms, pts: x.pts })) });
  await settle(db, id, uid, cfg);
  // a friend's challenge: the score to beat, readable by anyone with the link (the invite page shows it before sign-up)
  if (b.kind === 'friend' && uid === b.by && Object.keys(b.players).length === 1) await db.doc(`challenges/${id}`).set({ name: me.name, title: b.title, ok: rights(me), n: b.qs.length, at: Date.now(), taken: false });
  for (const other of Object.keys(b.players)) {
    if (other === uid || b.players[other].ghost) continue;
    const done = await settle(db, id, other, cfg);
    // two friends' match over: the score between them, and "played together" for the suggestions
    if (done && b.kind === 'friend') await friends.played(db, uid, me.name, other, b.players[other].name, done.res).catch(() => {});
    if (done && b.kind === 'friend') await db.collection('notes').doc().set({ to: other, title: done.res === 'w' ? 'ব্যাটলে তুমি জিতেছ! 🏆' : 'ব্যাটলের ফল এসেছে', body: `${me.name}-এর সাথে ম্যাচ শেষ।`, link: `#/battle/${id}`, read: false, at: Date.now() });
  }
}

async function loadBank(db, key) {
  const meta = (await db.doc(`chapters/${key}`).get()).data();
  if (!meta || !meta.published) return null;
  const all = [];
  for (let i = 0; i < (meta.parts || 0); i += 1) {
    const p = (await db.doc(`chapters/${key}/parts/${i}`).get()).data();
    if (p && p.json) all.push(...JSON.parse(p.json));
  }
  return { meta, all };
}

// the same door as the database rule for reading a chapter's questions
async function mayStudy(db, app, uid, key) {
  if (app.paywall === false) return true;
  if ((await db.doc(`admins/${uid}`).get()).exists) return true;
  const w = (await db.doc(`wallets/${uid}`).get()).data();
  if (!w) return false;
  const ck = key.split('.')[0];
  return w.planUntil > Date.now() || (w.free || []).includes(ck) || (w.owned || []).includes(ck.split('_').slice(0, 2).join('_'));
}

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const face = (q) => ({ id: q.id, stem: q.stem, opts: q.opts, stim: q.stim || '', tags: q.tags || '' });

// what one player may see: the questions without answers, and the other's marks only up to where I am
async function view(db, id, uid) {
  const b = (await db.doc(`battles/${id}`).get()).data();
  if (!b || !b.players[uid]) bad('ম্যাচটি পাওয়া যায়নি।', 'not-found');
  const me = b.players[uid];
  const otherId = Object.keys(b.players).find((x) => x !== uid);
  const o = otherId && b.players[otherId];
  const done = me.ans.length >= b.qs.length;
  let opp = null;
  if (o) {
    const upto = done ? o.ans.length : Math.min(o.ans.length, me.ans.length);
    const seen = o.ans.slice(0, upto);
    opp = { name: o.name, tier: o.tier, ghost: !!o.ghost, n: seen.length, score: seen.reduce((a, x) => a + x.pts, 0), marks: seen.map((x) => x.ok), finished: o.ans.length >= b.qs.length, react: o.react ?? null };
  }
  const out = {
    id, kind: b.kind, key: b.key, title: b.title, sec: b.sec, n: b.qs.length,
    me: { name: me.name, tier: me.tier, n: me.ans.length, score: total(me), marks: me.ans.map((x) => x.ok), fifty: !!me.fifty, more: me.more !== undefined && !(me.extraMore > 0 && me.more2 === undefined), hints: me.hints || 0, cut: (me.cut || {})[me.ans.length] || [], shields: me.shields || 0, sup: me.sup || 0 },
    opp, done, result: me.settled || null,
  };
  if (!done && (o || b.kind === 'friend') && b.qs[me.ans.length]) out.q = face(b.qs[me.ans.length]);
  // the review opens only for someone who has answered everything
  if (done) out.review = b.qs.map((q, i) => ({ ...face(q), ans: q.ans, expl: q.expl || '', pick: me.ans[i].pick }));
  return out;
}

exports.battle = onCall({ region: 'asia-south1', maxInstances: 5 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) bad('আগে লগইন করো।', 'unauthenticated');
  const db = getFirestore();
  const d = req.data || {};
  // a teacher's exam (functions/texam.js): not a game, so not closed when the games are
  if (/^tex[A-Z]/.test(String(d.do || ''))) return texam.handle(db, uid, d);
  if (/^ev[A-Z]/.test(String(d.do || ''))) return evx.handle(db, uid, d); // a special exam (functions/event.js)
  if (/^promo[A-Z]/.test(String(d.do || ''))) return promo.handle(db, uid, d); // influencer partners (functions/promo.js)
  if (d.do === 'cqBoard') return cquiz.board(db, uid, d); // a course quiz's merit list (functions/cquiz.js)
  if (d.do === 'pathao') return require('./pathao').handle(db, uid, d); // the shop's Pathao courier (functions/pathao.js)
  const app = (await db.doc('config/app').get()).data() || {};
  const cfg = xp.config(app.xp);
  if (!cfg.onBattle) bad('ব্যাটল এখন বন্ধ আছে।');
  const user = (await db.doc(`users/${uid}`).get()).data() || {};
  const level = user.level === 'ssc' ? 'ssc' : 'hsc';
  const name = String(user.name || 'ছাত্র').trim().split(/\s+/).slice(0, 2).join(' ').slice(0, 30);
  const rank = async () => ({ ...((await rankRef(db, uid).get()).data() || blank(uid, level, name)), lrp: await league.rpOf(db, uid) });
  const id = String(d.id || '');
  if (id && !/^[\w-]{6,40}$/.test(id)) bad('ম্যাচটি পাওয়া যায়নি।', 'invalid-argument');
  const mine = async () => {
    const b = id && (await db.doc(`battles/${id}`).get()).data();
    if (!b) bad('ম্যাচটি পাওয়া যায়নি।', 'not-found');
    return b;
  };
  const player = (r) => ({ name, tier: tierOf(r.lrp || 0).name, ans: [], mark: Date.now() });
  // what the worn character brings to a match: hints for its questions and a skill
  const gear = async (n) => { const g = (await db.doc(`gems/${uid}`).get()).data(); const { c, s } = await chars.worn(db, g); const k = chars.kit(c, s, n); return { hints: k.hints, shields: k.shields, extraMore: k.more, superOn: k.superOn }; };

  // the squad room (team against team): functions/room.js
  if (/^char[A-Z]/.test(String(d.do || ''))) return chars.act(db, uid, d, gems, cfg);
  if (/^fr[A-Z]/.test(String(d.do || ''))) return friends.act(db, uid, d, { user, look: gems.look }); // friends: functions/friends.js
  if (d.do === 'report') return league.report(db, uid, level, name);
  if (/^room[A-Z]/.test(String(d.do || ''))) return room.handle(db, uid, d, { app, cfg, name, mayStudy, loadBank });
  if (d.do === 'bossView') return boss.view(db, uid, level, gems, cfg);
  if (d.do === 'bossClaim') return boss.claim(db, uid, level, gems, cfg);
  if (/^lg[A-Z]/.test(String(d.do || ''))) return league.act(db, uid, d, { gems, cfg, level });
  if (/^rev[A-Z]/.test(String(d.do || ''))) return revenge.handle(db, uid, d, { cfg, gems, loadBank, name, level });
  if (d.do === 'daily') return dailyR.daily(db, uid, cfg, level, String(user.group || 'science').replace(/[^\w-]/g, ''), Array.isArray(d.picks) ? d.picks.slice(0, 5) : null);
  if (d.do === 'gems') return gems.summary(db, uid, cfg);
  if (d.do === 'buy') return gems.buy(db, uid, cfg, Number(d.taka));
  if (d.do === 'pay') return gems.charge(db, uid, cfg, String(d.what || 'খেলা').slice(0, 40), true);
  if (d.do === 'win') return gems.win(db, uid, cfg);
  if (d.do === 'chest') return gems.chest(db, uid, cfg);
  if (d.do === 'trophies') return trophy.list(db, uid);
  if (d.do === 'claim') return trophy.claim(db, uid, cfg, String(d.item || ''));
  if (d.do === 'shop') return gems.shop(db, uid, cfg, String(d.item || ''), String(d.kind || ''));

  if (d.do === 'home') {
    const r = await rank();
    if (r.open) {
      const b = (await db.doc(`battles/${r.open}`).get()).data();
      if (b && Date.now() - b.at > LEFT && Object.keys(b.players).length > 1) await forfeit(db, r.open, uid, cfg);
    }
    const now = await rank();
    const today = xp.dayOf(Date.now());
    const mis = now.day === today ? now.mis : { play: 0, win: 0, right: 0, got: [] };
    const top = (await league.top(db, level)).map((x) => ({ uid: x.uid, name: x.name, rp: x.n }));
    const rp = now.lrp;
    const gem = await gems.summary(db, uid, cfg);
    // the friends: this student's card in the directory (search, suggestions), and the waiting requests
    await friends.putDir(db, uid, user).catch(() => {});
    const frIn = Object.keys(((await db.doc(`fr/${uid}`).get()).data() || {}).inn || {}).length;
    return {
      frIn, gems: gem.on ? gem.balance : null, gemCost: gem.cost,
      daily: await dailyR.today(db, uid),
      style: gem.on ? { frame: gem.frame, title: gem.title, wins3: gem.wins3, chests: gem.chests } : null,
      season: season(), rp, tier: tierOf(rp), w: now.w, l: now.l, d: now.d, streak: now.streak, best: now.best, perfect: now.perfect, played: now.played,
      left: Math.max(0, cfg.battleRanked - (now.day === today ? now.ranked : 0)), log: now.log || [],
      missions: MISSIONS.map(([k, label, need]) => ({ label, need, have: Math.min(need, mis[k] || 0), rp: MISSION_RP, got: mis.got.includes(k) })),
      top: await Promise.all(top.slice(0, 8).map(async (x) => ({ name: x.name, rp: x.rp, tier: tierOf(x.rp).name, me: x.uid === uid, ...(await gems.look(db, x.uid)) }))),
      prizes: gem.on ? trophy.waiting(await trophy.list(db, uid)) : 0,
      wboss: await boss.view(db, uid, level, gems, cfg).then((x) => ({ ...x.cur, lastClaim: x.last.canClaim })).catch(() => null),
      rev: await revenge.handle(db, uid, { do: 'revView' }, {}).catch(() => null),
      // how far to the place just above
      above: (() => { const i = top.findIndex((x) => x.uid === uid); return i > 0 ? top[i - 1].rp - top[i].rp + 1 : 0; })(),
      // -1: played this season but not among the best hundred
      myPlace: top.findIndex((x) => x.uid === uid) + 1 || (rp > 0 ? -1 : 0),
      speed: now.an ? Math.round(100 * Math.max(0, 1 - now.ms / now.an / ((now.sec || 20) * 1000))) : null,
      clutch: now.cn ? Math.round((100 * now.cr) / now.cn) : null,
    };
  }

  if (d.do === 'start') {
    const key = String(d.key || '');
    const kind = d.mode === 'friend' ? 'friend' : 'quick';
    if (!/^[\w.-]{5,60}$/.test(key)) bad('অধ্যায় বেছে নাও।', 'invalid-argument');
    if (!(await mayStudy(db, app, uid, key))) bad('এই অধ্যায়টি আগে একবার খোলো, বা প্ল্যান নাও।', 'permission-denied');
    const bankFirst = await loadBank(db, key);
    if (!bankFirst || bankFirst.all.filter((q) => q.opts && q.opts.length >= 2 && Number.isInteger(q.ans)).length < 5) bad('এই অধ্যায়ে ব্যাটলের মতো যথেষ্ট প্রশ্ন নেই।');
    const paid = await gems.charge(db, uid, cfg, '1v1 ম্যাচ');
    if (!paid.ok) return { short: true, cost: paid.cost, balance: paid.balance };
    const r = await rank();
    if (r.open) await forfeit(db, r.open, uid, cfg).catch(() => {});
    const kit = await gear(cfg.battleQ);
    // someone of the same level waiting on the same chapter: join them
    if (kind === 'quick') {
      const waiting = (await db.collection('battles').where('open', '==', `${level}|${key}`).limit(5).get()).docs;
      for (const w of waiting) {
        const joined = await db.runTransaction(async (t) => {
          const ref = db.doc(`battles/${w.id}`);
          const b = (await t.get(ref)).data();
          if (!b || !b.open || b.players[uid] || Date.now() - b.at > WAIT) return false;
          b.players[uid] = { ...player(r), ...kit };
          const host = b.players[b.by];
          host.mark = Date.now() + SHOW * 2;
          b.players[uid].mark = host.mark;
          t.update(ref, { players: b.players, open: '' });
          return true;
        });
        if (joined) {
          await rankRef(db, uid).set({ ...(await rank()), name, level, open: w.id });
          return view(db, w.id, uid);
        }
      }
    }
    const bank = bankFirst;
    const usable = bank ? bank.all.filter((q) => q.opts && q.opts.length >= 2 && Number.isInteger(q.ans)) : [];
    if (usable.length < 5) bad('এই অধ্যায়ে ব্যাটলের মতো যথেষ্ট প্রশ্ন নেই।');
    const qs = shuffle(usable.slice()).slice(0, cfg.battleQ).map((q) => ({ id: q.id, stem: q.stem, opts: q.opts, ans: q.ans, expl: q.expl || '', stim: q.stim || '', tags: q.tags || '' }));
    const ref = db.collection('battles').doc();
    await ref.set({ at: Date.now(), by: uid, key, level, kind, title: String(bank.meta.name || bank.meta.title || d.title || 'অধ্যায়').slice(0, 80), sec: Math.max(cfg.battleSec, Math.ceil(GAME_SEC / qs.length)), qs, open: kind === 'quick' ? `${level}|${key}` : '', players: { [uid]: { ...player(r), ...kit, mark: Date.now() + SHOW * 2 } } });
    await rankRef(db, uid).set({ ...(await rank()), name, level, open: kind === 'quick' ? ref.id : '' });
    return view(db, ref.id, uid);
  }

  if (d.do === 'ghost') {
    // nobody came: play the recorded run of a real student (their questions), labelled as such
    const b = await mine();
    if (b.by !== uid) bad('এটা তোমার ম্যাচ না।', 'permission-denied');
    if (Object.keys(b.players).length === 1) {
      const runs = (await db.collection('battleRuns').where('key', '==', b.key).limit(60).get()).docs.map((x) => x.data()).filter((x) => x.uid !== uid);
      const bank = runs.length ? await loadBank(db, b.key) : null;
      const byId = new Map(bank ? bank.all.map((q) => [q.id, q]) : []);
      const good = shuffle(runs.filter((x) => x.qs.every((q) => byId.has(q))))[0];
      if (good) {
        const tier = tierOf(await league.rpOf(db, good.uid)).name;
        await db.doc(`battles/${id}`).update({
          open: '', sec: Math.max(good.sec, Math.ceil(GAME_SEC / good.qs.length)),
          qs: good.qs.map((q) => { const x = byId.get(q); return { id: x.id, stem: x.stem, opts: x.opts, ans: x.ans, expl: x.expl || '', stim: x.stim || '', tags: x.tags || '' }; }),
          players: { [uid]: { ...b.players[uid], mark: Date.now() + SHOW * 2 }, [good.uid]: { name: good.name, tier, ans: good.ans.map((a) => ({ ...a, pick: -1 })), ghost: true, mark: 0 } },
        });
      }
    }
    const v = await view(db, id, uid);
    if (v.opp) return v;
    // nobody to play against: the gems go back, once
    const now = (await db.doc(`battles/${id}`).get()).data();
    const first = !now.refunded;
    await db.doc(`battles/${id}`).update({ refunded: true, open: '' }); // nobody joins an abandoned wait
    return { ...v, noOne: true };
  }

  if (d.do === 'join') {
    const b = await mine();
    if (b.players[uid]) return view(db, id, uid);
    if (b.kind !== 'friend') bad('এই ম্যাচে আর যোগ দেওয়া যাবে না।');
    // no chapter check here: a friend's challenge is open to the one who got the link, even a brand-new student (only these questions)
    if (Object.keys(b.players).length >= 2) bad('এই চ্যালেঞ্জে আগেই একজন যোগ দিয়েছে।');
    const paid = await gems.charge(db, uid, cfg, '1v1 চ্যালেঞ্জ');
    if (!paid.ok) return { short: true, cost: paid.cost, balance: paid.balance };
    const r = await rank();
    if (r.open) await forfeit(db, r.open, uid, cfg).catch(() => {});
    const kit = await gear(b.qs.length);
    await db.runTransaction(async (t) => {
      const ref = db.doc(`battles/${id}`);
      const x = (await t.get(ref)).data();
      if (Object.keys(x.players).length >= 2) bad('এই চ্যালেঞ্জে আগেই একজন যোগ দিয়েছে।');
      // a host who walked away half-way does not keep the match open for ever
      for (const p of Object.values(x.players)) while (p.ans.length < x.qs.length && Date.now() - p.mark > STALE && p.ans.length > 0) p.ans.push({ pick: -1, ok: false, ms: x.sec * 1000, pts: 0 });
      x.players[uid] = { ...player(r), ...kit, mark: Date.now() + SHOW * 2 };
      t.update(ref, { players: x.players });
    });
    await rankRef(db, uid).set({ ...(await rank()), name, level, open: id });
    await db.doc(`challenges/${id}`).set({ taken: true }, { merge: true }).catch(() => {});
    return view(db, id, uid);
  }

  if (d.do === 'answer' || d.do === 'fifty' || d.do === 'more' || d.do === 'hint') {
    const i = Number(d.i);
    const out = await db.runTransaction(async (t) => {
      const ref = db.doc(`battles/${id}`);
      const b = (await t.get(ref)).data();
      const me = b && b.players[uid];
      if (!me) bad('ম্যাচটি পাওয়া যায়নি।', 'not-found');
      if (Object.keys(b.players).length < 2 && b.kind !== 'friend') bad('প্রতিপক্ষ এখনো আসেনি।');
      if (i !== me.ans.length || !b.qs[i]) return { stale: true };
      const q = b.qs[i];
      if (d.do === 'fifty') {
        if (me.fifty) bad('৫০:৫০ একবারই।');
        me.fifty = true;
        const wrong = shuffle(q.opts.map((_, j) => j).filter((j) => j !== q.ans)).slice(0, Math.floor(q.opts.length / 2));
        t.update(ref, { players: b.players });
        return { hide: wrong };
      }
      // a character's hint: one wrong option away, two at most on a question
      if (d.do === 'hint') {
        me.cut = me.cut || {};
        const cut = me.cut[i] || [];
        if (!(me.hints > 0)) bad('হিন্ট শেষ।');
        if (cut.length >= 2) bad('এক প্রশ্নে দুইটার বেশি হিন্ট নেওয়া যায় না।');
        const wrong = q.opts.map((_, j) => j).filter((j) => j !== q.ans && !cut.includes(j));
        if (wrong.length <= 1) bad('এই প্রশ্নে আর কাটার মতো অপশন নেই।');
        cut.push(wrong[Math.floor(Math.random() * wrong.length)]);
        me.cut[i] = cut;
        me.hints -= 1;
        t.update(ref, { players: b.players });
        return { hide: cut, hints: me.hints };
      }
      if (d.do === 'more') {
        // a character's watch or time skill: a second +10 seconds in a match
        if (me.more !== undefined && me.extraMore > 0 && me.more2 === undefined && me.more !== i) { me.more2 = i; t.update(ref, { players: b.players }); return { ok: true }; }
        if (me.more !== undefined) bad('বাড়তি সময় একবারই।');
        me.more = i; // ten more seconds on this question; the speed bonus is not stretched
        t.update(ref, { players: b.players });
        return { ok: true };
      }
      const early = Date.now() < me.mark - 400;
      const spent = early ? b.sec * 1000 : Math.max(0, Date.now() - me.mark);
      const late = spent > (b.sec + 5 + (me.more === i || me.more2 === i ? 10 : 0)) * 1000;
      const pick = !late && Number.isInteger(d.pick) && d.pick >= 0 && d.pick < q.opts.length ? d.pick : -1;
      const ms = Math.min(spent, b.sec * 1000);
      const ok = pick === q.ans;
      // two right ones just before make this a combo
      const combo = ok && i >= 2 && me.ans[i - 1].ok && me.ans[i - 2].ok ? 30 : 0;
      // "I am sure": a hundred more when right, a hundred less when wrong
      let bet = d.sure === true && pick >= 0 ? (ok ? 100 : -100) : 0;
      // a character's shield: a lost bet costs nothing
      if (bet < 0 && me.shields > 0) { bet = 0; me.shields -= 1; }
      // super mode (level 15): five right in a row, then three right answers count double
      let sup = 1;
      if (ok && me.sup > 0) { sup = 2; me.sup -= 1; }
      me.run = ok ? (me.run || 0) + 1 : 0;
      if (!ok) me.sup = 0; else if (me.superOn && me.run === 5 && !(me.sup > 0)) me.sup = 3;
      const pts = Math.round(points(ok, ms, b.sec, i >= b.qs.length - 2)) * sup + combo + bet;
      me.ans.push({ pick, ok, ms, pts });
      me.mark = Date.now() + SHOW;
      t.update(ref, { players: b.players });
      return { ok, right: q.ans, pts, expl: q.expl || '' };
    });
    if (d.do !== 'answer') return out;
    await finish(db, id, uid, cfg);
    return { ...out, ...(await view(db, id, uid)) };
  }

  if (d.do === 'poll') return view(db, id, uid);

  if (d.do === 'react') {
    const r = Number(d.r);
    if (!(r >= 0 && r < 4)) bad('ভুল অনুরোধ।', 'invalid-argument');
    await db.runTransaction(async (t) => {
      const ref = db.doc(`battles/${id}`);
      const b = (await t.get(ref)).data();
      if (!b || !b.players[uid]) return;
      b.players[uid].react = r;
      t.update(ref, { players: b.players });
    });
    return { ok: true };
  }

  return bad('ভুল অনুরোধ।', 'invalid-argument');
});

exports.battleRules = { TIERS, tierOf, points };
