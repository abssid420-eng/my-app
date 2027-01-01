// Squad room (a custom room, like a game's): two teams of 1 to 5 play the same questions of one chapter.
// Inside a team the questions are dealt one by one: an answered question goes to nobody else of that team,
// a skipped one may go to a teammate; when a player has skipped all that is left, those come back to them.
// The clock runs for the whole room. Everything is decided here: rooms/* (questions with answers) is
// closed to browsers; roomsPub/* is what every player may see (no answers until the end).
//
// Gems: every player puts 1 gem for each question. For one question the pot is one gem per player:
// both teams right → each right answerer takes their own team's part; one team right → its answerer
// takes the whole pot; nobody right → every player gets their gem back.
const { HttpsError } = require('firebase-functions/v2/https');
const xp = require('./xp');
const { gemRules: gems } = require('./gems');
const { charRules: chars } = require('./chars');
const { bossRules: boss } = require('./boss');
const { leagueRules: league } = require('./league');
const { revengeRules: revenge } = require('./revenge');

const MAX_TEAM = 5;
const HOLD = 120000; // two minutes: a question kept this long without an answer goes back to the team
const COUNT = 4000; // the 3-2-1 before the clock starts
const SIZES = [10, 20, 30, 50, 100];
const MINUTES = [5, 10, 15, 20, 30]; // no match is set shorter than 5 minutes
const FEED = 14;
const TOP = 100;
const STALE = 2 * 3600000; // a lobby nobody started is closed after this

const bad = (msg, code = 'failed-precondition') => { throw new HttpsError(code, msg); };
const season = () => xp.dayOf(Date.now()).slice(0, 7);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const other = (t) => (t === 'A' ? 'B' : 'A');
const members = (room, team) => Object.entries(room.players).filter(([, p]) => p.team === team && !p.out).map(([u]) => u);
const short = (s, n = 140) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------- the rules, without the database (functions/room.test.js) ----------

// questions a player holds too long go back to the team
function release(room, now) {
  for (const t of ['A', 'B']) for (const q of room.st[t]) if (q.s === 1 && now - q.hAt > (q.hold || HOLD)) { q.s = 0; (q.sk = q.sk || []).includes(q.hBy) || q.sk.push(q.hBy); q.hBy = ''; }
}
// the next question for one player: the one they hold, else a new one of their team's open ones
function deal(room, uid, now, rnd = Math.random) {
  const p = room.players[uid];
  const list = room.st[p.team];
  const held = list.findIndex((q) => q.s === 1 && q.hBy === uid);
  if (held >= 0) return held;
  let open = list.map((q, i) => [q, i]).filter(([q]) => q.s === 0);
  if (!open.length) return -1;
  let fresh = open.filter(([q]) => !(q.sk || []).includes(uid));
  // all that is left was skipped by this player: a new round for them
  if (!fresh.length) { for (const [q] of open) q.sk = (q.sk || []).filter((x) => x !== uid); fresh = open; }
  const [q, i] = fresh[Math.floor(rnd() * fresh.length)];
  q.s = 1; q.hBy = uid; q.hAt = now; q.hold = HOLD + (p.hold || 0); q.cut = [];
  return i;
}
function answer(room, uid, i, pick, now) {
  const p = room.players[uid];
  const q = room.st[p.team][i];
  if (!q || q.s !== 1 || q.hBy !== uid) return null;
  const ok = pick === room.qs[i].ans;
  // a character's shield (armour, the shield skill): a wrong answer is forgiven — the question goes back to the team
  if (!ok && p.shields > 0) {
    p.shields -= 1;
    q.s = 0; q.hBy = ''; (q.sk = q.sk || []).includes(uid) || q.sk.push(uid);
    p.run = 0;
    return { ok: false, right: -1, shield: true, theirs: room.st[other(p.team)][i] };
  }
  Object.assign(q, { s: 2, by: uid, ok, pick, at: now, hBy: '' });
  p.n = (p.n || 0) + 1;
  if (ok) {
    p.ok = (p.ok || 0) + 1; p.run = (p.run || 0) + 1; p.best = Math.max(p.best || 0, p.run);
    // super mode (a character at level 15): five right in a row, then three right answers earn a gem more each
    if (p.sup > 0) { p.sup -= 1; p.supGems = (p.supGems || 0) + 1; } else if (p.superOn && p.run === 5) p.sup = 3;
  } else { p.bad = (p.bad || 0) + 1; p.run = 0; p.sup = 0; }
  return { ok, right: room.qs[i].ans, theirs: room.st[other(p.team)][i] };
}
function hint(room, uid, i, rnd = Math.random) {
  const p = room.players[uid];
  const q = room.st[p.team][i];
  if (!q || q.s !== 1 || q.hBy !== uid || !(p.hints > 0)) return null;
  q.cut = q.cut || [];
  if (q.cut.length >= 2) return null;
  const wrong = room.qs[i].opts.map((_, j) => j).filter((j) => j !== room.qs[i].ans && !q.cut.includes(j));
  if (wrong.length <= 1) return null;
  q.cut.push(wrong[Math.floor(rnd() * wrong.length)]);
  p.hints -= 1;
  return q.cut;
}
function skip(room, uid, i) {
  const p = room.players[uid];
  const q = room.st[p.team][i];
  if (!q || q.s !== 1 || q.hBy !== uid) return false;
  q.s = 0; q.hBy = '';
  (q.sk = q.sk || []).includes(uid) || q.sk.push(uid);
  p.sk = (p.sk || 0) + 1;
  return true;
}
const finished = (room, t) => room.st[t].every((q) => q.s === 2);
// who gets what: one gem per player for every question
function score(room) {
  const ids = Object.keys(room.players);
  const size = { A: ids.filter((u) => room.players[u].team === 'A').length, B: ids.filter((u) => room.players[u].team === 'B').length };
  const all = size.A + size.B;
  const gain = Object.fromEntries(ids.map((u) => [u, 0]));
  const rows = room.qs.map((q, i) => {
    const a = room.st.A[i]; const b = room.st.B[i];
    const okA = a.s === 2 && a.ok; const okB = b.s === 2 && b.ok;
    const give = {};
    if (okA && okB) { give[a.by] = size.A; give[b.by] = (give[b.by] || 0) + size.B; } else if (okA) give[a.by] = all; else if (okB) give[b.by] = all;
    for (const [u, n] of Object.entries(give)) gain[u] += n;
    const side = (x) => (x.s === 2 ? { by: x.by, ok: !!x.ok, pick: x.pick } : null);
    return { A: side(a), B: side(b), give };
  });
  const ok = { A: rows.filter((r) => r.A && r.A.ok).length, B: rows.filter((r) => r.B && r.B.ok).length };
  const tg = { A: 0, B: 0 };
  for (const u of ids) tg[room.players[u].team] += gain[u];
  const winner = ok.A > ok.B ? 'A' : ok.B > ok.A ? 'B' : tg.A > tg.B ? 'A' : tg.B > tg.A ? 'B' : 'draw';
  const mvp = ids.slice().sort((x, y) => gain[y] - gain[x] || (room.players[y].ok || 0) - (room.players[x].ok || 0))[0] || '';
  return { rows, gain, ok, gems: tg, winner, mvp, stake: 0 };
}

// ---------- the public face of a room ----------
function face(room) {
  const prog = {};
  for (const t of ['A', 'B']) prog[t] = { done: room.st ? room.st[t].filter((q) => q.s === 2).length : 0, ok: room.st ? room.st[t].filter((q) => q.s === 2 && q.ok).length : 0 };
  const players = Object.fromEntries(Object.entries(room.players).map(([u, p]) => [u, { name: p.name, team: p.team, ready: !!p.ready, out: !!p.out, ok: p.ok || 0, n: p.n || 0, run: p.run || 0, frame: p.frame || '', ch: p.ch || null, sup: p.sup || 0 }]));
  return {
    code: room.code, host: room.host, key: room.key, title: room.title, nq: room.nq, min: room.min, size: room.size,
    status: room.status, at: room.at, startAt: room.startAt || 0, endAt: room.endAt || 0, players, prog, feed: room.feed || [],
    result: room.result || null, paid: !!room.paid,
  };
}
const say = (room, t) => { room.feed = [{ t, at: Date.now() }, ...(room.feed || [])].slice(0, FEED); };

// ---------- the database side ----------
const ref = (db, id) => db.doc(`rooms/${id}`);
const pub = (db, id) => db.doc(`roomsPub/${id}`);

async function write(t, db, id, room) { t.set(ref(db, id), room); t.set(pub(db, id), face(room)); }

// change one room in one step; fn(room) returns what the caller gets back
async function change(db, id, fn) {
  return db.runTransaction(async (t) => {
    const s = await t.get(ref(db, id));
    if (!s.exists) bad('রুমটি পাওয়া যায়নি।', 'not-found');
    const room = s.data();
    const out = fn(room);
    if (out !== false) await write(t, db, id, room);
    return { room, out };
  });
}

async function newCode(db) {
  for (let k = 0; k < 8; k += 1) {
    const code = String(100000 + Math.floor(Math.random() * 900000));
    const c = (await db.doc(`roomCodes/${code}`).get()).data();
    if (!c || Date.now() - c.at > STALE) return code;
  }
  return bad('এখন রুম বানানো যাচ্ছে না, আবার চেষ্টা করো।');
}

// enough gems and the chapter open: what "ready" needs
async function canPlay(db, ctx, uid, room) {
  if (!(await ctx.mayStudy(db, ctx.app, uid, room.key))) return 'এই অধ্যায়টি তোমার খোলা নেই — আগে অধ্যায়টি খোলো বা প্ল্যান নাও।';
  // no gems are needed: the prizes are Orbit's
  return '';
}

// the stake of one player for one room, taken once (g.rs remembers it)
async function stake(db, uid, cfg, id, n) {
  if (!cfg.onGems || !n || (await db.doc(`admins/${uid}`).get()).exists) return true;
  const { out } = await gems.update(db, uid, cfg, (g) => {
    g.rs = g.rs || {};
    if (g.rs[id]) return true;
    if (gems.balanceOf(g) < n) return false;
    g.spent += n; g.rs[id] = n;
    // the list stays short: old rooms are forgotten
    const keys = Object.keys(g.rs); if (keys.length > 30) delete g.rs[keys[0]];
    g.log = [{ at: Date.now(), amount: -n, what: 'স্কোয়াড রুম' }, ...(g.log || [])].slice(0, 30);
    return true;
  });
  return out;
}
async function unstake(db, uid, cfg, id) {
  await gems.update(db, uid, cfg, (g) => {
    const n = (g.rs || {})[id];
    if (!n) return false;
    g.spent -= n; delete g.rs[id];
    g.log = [{ at: Date.now(), amount: n, what: 'স্কোয়াড রুম বাতিল — ফেরত' }, ...(g.log || [])].slice(0, 30);
    return true;
  });
}

// the leaderboard of the whole country: gems won in rooms minus gems put in, this month and all time
const putTop = (list, r) => [...(list || []).filter((x) => x.uid !== r.uid), r].filter((x) => x.net > 0).sort((a, b) => b.net - a.net || b.wins - a.wins).slice(0, TOP);
async function addStats(db, uid, name, net, won) {
  for (const k of [season(), 'all']) {
    const sRef = db.doc(`roomStats/${k}_${uid}`);
    const tRef = db.doc(`roomTop/${k}`);
    await db.runTransaction(async (t) => {
      const s = (await t.get(sRef)).data() || { uid, net: 0, played: 0, wins: 0 };
      const top = (await t.get(tRef)).data() || { list: [] };
      Object.assign(s, { name, net: s.net + net, played: s.played + 1, wins: s.wins + (won ? 1 : 0) });
      t.set(sRef, s);
      t.set(tRef, { list: putTop(top.list, { uid, name, net: s.net, wins: s.wins, played: s.played }), at: Date.now() });
    });
  }
}

// the end: once, by whoever sees the clock run out (or both teams done); then the gems
async function finish(db, id, ctx, force = false) {
  const { room, out } = await change(db, id, (r) => {
    if (r.status !== 'play') return false;
    const now = Date.now();
    if (!force && now < r.endAt && !(finished(r, 'A') && finished(r, 'B'))) return false;
    for (const t of ['A', 'B']) for (const q of r.st[t]) if (q.s === 1) { q.s = 0; q.hBy = ''; }
    const sc = score(r);
    r.status = 'end';
    r.endedAt = now;
    r.result = {
      winner: sc.winner, mvp: sc.mvp, ok: sc.ok, gems: sc.gems, stake: sc.stake, gain: sc.gain,
      q: r.qs.map((q, i) => ({ stem: short(q.stem), right: short(q.opts[q.ans], 60), A: sc.rows[i].A, B: sc.rows[i].B, give: sc.rows[i].give })),
    };
    say(r, sc.winner === 'draw' ? '🤝 খেলা ড্র!' : `🏆 বুইয়াহ! ${sc.winner === 'A' ? 'নীল' : 'লাল'} দল জিতেছে`);
    return true;
  });
  // a payout that stopped half-way goes on from where it was (every step below is done once)
  if (out !== true && !(room.status === 'end' && !room.paid)) return room;
  // the gems, each player once (g.rp remembers the rooms paid)
  const res = room.result;
  const bonus = {};
  for (const [uid, p] of Object.entries(room.players)) {
    const n0 = res.gain[uid] || 0;
    const staff = (await db.doc(`admins/${uid}`).get()).exists;
    let first = true;
    if (ctx.cfg.onGems && !staff) {
      const pct = await gems.pctOf(db, uid, room.key);
      const r = await gems.update(db, uid, ctx.cfg, (g) => {
        g.rp = g.rp || [];
        if (g.rp.includes(id)) { first = false; return false; }
        g.rp = [id, ...g.rp].slice(0, 30);
        const today = xp.dayOf(Date.now());
        if (!g.roomDay || g.roomDay.d !== today) g.roomDay = { d: today, n: 0 };
        const cap = Number(ctx.cfg.gemRoomCap) > 0 ? Number(ctx.cfg.gemRoomCap) : 60;
        const n = Math.max(0, Math.min(n0, cap - g.roomDay.n)); // worked out inside, so a retried step is not cut twice
        g.roomDay.n += n;
        if (n) { g.spent -= n; g.log = [{ at: Date.now(), amount: n, what: 'স্কোয়াড রুমের জেম' }, ...(g.log || [])].slice(0, 30); }
        const won = n;
        const extra = Math.round((won * pct) / 100) + (p.supGems || 0);
        if (extra) { g.spent -= extra; g.log = [{ at: Date.now(), amount: extra, what: `ক্যারেক্টার বোনাস ${pct}%${p.supGems ? ' + সুপার মোড' : ''}` }, ...(g.log || [])].slice(0, 30); }
        bonus[uid] = extra;
        // knowledge shards for every right answer; the week's missions; a star shard for a win
        chars.shard(g, p.ok || 0);
        chars.count(g, 'room');
        if (res.winner === p.team) { chars.count(g, 'win'); chars.star(g, 1); }
        return true;
      });
      first = r.out === true;
    }
    if (first && !staff) await addStats(db, uid, p.name, n0, res.winner === p.team).catch(() => {});
    // the right answers hit the week's boss; this player's wrong ones come back tomorrow (revenge round)
    if (first && !staff) {
      await boss.hit(db, uid, p.name, String(room.key).split('_')[0], p.ok || 0);
      await league.add(db, uid, p.name, String(room.key).split('_')[0], league.RP.right * (p.ok || 0) + (res.winner === p.team ? league.RP.squadWin : 0));
      await revenge.record(db, uid, (room.st[p.team] || []).map((q, i) => (q.s === 2 && q.by === uid && !q.ok && room.qs[i] ? { k: room.key, q: room.qs[i].id } : null)).filter(Boolean));
    }
  }
  await db.runTransaction(async (t) => { const s = (await t.get(ref(db, id))).data(); s.paid = true; s.result.bonus = { ...(s.result.bonus || {}), ...bonus }; await write(t, db, id, s); });
  return (await ref(db, id).get()).data();
}

// what one player gets back: the room as everyone sees it, and their own question
function mine(room, uid) {
  const out = { id: room.id, room: face(room) };
  const p = room.players[uid];
  if (room.status === 'play' && p && !p.out) {
    const list = room.st[p.team];
    const i = list.findIndex((q) => q.s === 1 && q.hBy === uid);
    if (i >= 0) {
      const q = room.qs[i];
      const th = room.st[other(p.team)][i];
      out.q = { i, n: i + 1, stem: q.stem, opts: q.opts, stim: q.stim || '', tags: q.tags || '', left: Math.max(0, (list[i].hold || HOLD) - (Date.now() - list[i].hAt)), rival: th.s === 2 ? (th.ok ? 'ok' : 'bad') : '', cut: list[i].cut || [] };
    }
    out.hints = p.hints || 0;
    out.teamLeft = list.filter((q) => q.s !== 2).length;
  }
  if (room.status === 'end' && room.result) out.review = room.qs.map((q) => ({ stem: q.stem, opts: q.opts, ans: q.ans, expl: q.expl || '' }));
  return out;
}

async function handle(db, uid, d, ctx) {
  const id = String(d.id || '');
  if (id && !/^[\w-]{6,40}$/.test(id)) bad('রুমটি পাওয়া যায়নি।', 'invalid-argument');
  const now = Date.now();
  const name = ctx.name;

  if (d.do === 'roomTop') {
    const k = d.all ? 'all' : season();
    const top = ((await db.doc(`roomTop/${k}`).get()).data() || {}).list || [];
    const me = (await db.doc(`roomStats/${k}_${uid}`).get()).data() || null;
    const place = top.findIndex((x) => x.uid === uid) + 1;
    return { season: season(), all: !!d.all, top: await Promise.all(top.slice(0, 50).map(async (x) => ({ ...x, me: x.uid === uid, ...(await gems.look(db, x.uid)) }))), me, place };
  }

  if (d.do === 'roomNew') {
    const ref0 = db.collection('rooms').doc();
    const code = await newCode(db);
    const p = { name, team: 'A', ready: true, at: now, ch: (await gems.look(db, uid)).ch };
    const room = { id: ref0.id, code, host: uid, key: '', title: '', nq: 20, min: 10, size: 5, status: 'lobby', at: now, players: { [uid]: p }, feed: [] };
    say(room, `🎮 ${name} রুম খুলেছে`);
    await db.runTransaction(async (t) => { await write(t, db, ref0.id, room); t.set(db.doc(`roomCodes/${code}`), { id: ref0.id, at: now }); });
    return mine(room, uid);
  }

  if (d.do === 'roomJoin') {
    const code = String(d.code || '').replace(/\D/g, '');
    let rid = id;
    if (!rid) {
      const c = code.length === 6 && (await db.doc(`roomCodes/${code}`).get()).data();
      if (!c || now - c.at > STALE) bad('এই কোডের কোনো রুম নেই। কোডটা আবার দেখো।', 'not-found');
      rid = c.id;
    }
    const ch = (await gems.look(db, uid)).ch;
    const { room } = await change(db, rid, (r) => {
      if (r.players[uid] && !r.players[uid].out) return false;
      if (r.status !== 'lobby') bad('খেলা শুরু হয়ে গেছে — এই রুমে আর ঢোকা যাবে না।');
      const n = { A: members(r, 'A').length, B: members(r, 'B').length };
      if (n.A >= r.size && n.B >= r.size) bad('রুম ভর্তি।');
      r.players[uid] = { name, team: n.A <= n.B && n.A < r.size ? 'A' : 'B', ready: false, at: now, ch };
      say(r, `👋 ${name} যোগ দিয়েছে`);
      return true;
    });
    return mine(room, uid);
  }

  const { room } = await change(db, id, () => false);
  room.id = id;
  const me = room.players[uid];
  if (!me) bad('তুমি এই রুমে নেই।', 'permission-denied');
  const host = room.host === uid;

  if (d.do === 'roomPoll') {
    if (room.status === 'play' && (now >= room.endAt || (finished(room, 'A') && finished(room, 'B')))) return mine(await finish(db, id, ctx), uid);
    if (room.status === 'end' && !room.paid) return mine(await finish(db, id, ctx), uid);
    return mine(room, uid);
  }

  if (d.do === 'roomSet') {
    if (!host || room.status !== 'lobby') bad('শুধু রুমের মালিক সেটিং বদলাতে পারে।', 'permission-denied');
    const key = String(d.key || room.key || '');
    if (key && !/^[\w.-]{5,60}$/.test(key)) bad('অধ্যায় বেছে নাও।', 'invalid-argument');
    let title = room.title;
    if (key !== room.key) {
      if (!(await ctx.mayStudy(db, ctx.app, uid, key))) bad('এই অধ্যায়টি তোমার খোলা নেই — আগে অধ্যায়টি খোলো বা প্ল্যান নাও।', 'permission-denied');
      const meta = (await db.doc(`chapters/${key}`).get()).data();
      if (!meta || !meta.published) bad('অধ্যায়টি পাওয়া যায়নি।', 'not-found');
      title = String(d.title || meta.name || meta.title || 'অধ্যায়').slice(0, 80);
    }
    const nq = SIZES.includes(Number(d.nq)) ? Number(d.nq) : room.nq;
    const min = MINUTES.includes(Number(d.min)) ? Number(d.min) : room.min;
    const size = Math.max(1, Math.min(MAX_TEAM, Number(d.size) || room.size));
    const r2 = await change(db, id, (r) => {
      const moved = r.key !== key || r.nq !== nq;
      Object.assign(r, { key, title, nq, min, size });
      // a new chapter or price: everyone says ready again
      if (moved) for (const [u, p] of Object.entries(r.players)) if (u !== r.host) p.ready = false;
      return true;
    });
    return mine({ ...r2.room, id }, uid);
  }

  if (d.do === 'roomTeam' || d.do === 'roomReady' || d.do === 'roomLeave' || d.do === 'roomKick') {
    if (d.do === 'roomReady' && !me.ready) {
      if (!room.key) bad('রুমের মালিক এখনো অধ্যায় বাছেনি।');
      const why = await canPlay(db, ctx, uid, room);
      if (why) bad(why);
    }
    const { room: r2 } = await change(db, id, (r) => {
      const p = r.players[uid];
      if (d.do === 'roomLeave') {
        if (r.status === 'lobby') { delete r.players[uid]; say(r, `🚪 ${p.name} বেরিয়ে গেছে`); if (uid === r.host) { const next = Object.keys(r.players)[0]; if (next) { r.host = next; r.players[next].ready = true; } else r.status = 'closed'; } } else if (r.status === 'play') {
          p.out = true;
          for (const q of r.st[p.team]) if (q.s === 1 && q.hBy === uid) { q.s = 0; q.hBy = ''; }
          say(r, `🚪 ${p.name} খেলা ছেড়ে গেছে`);
        }
        return true;
      }
      if (r.status !== 'lobby') bad('খেলা শুরু হয়ে গেছে।');
      if (d.do === 'roomKick') {
        if (uid !== r.host) bad('শুধু রুমের মালিক কাউকে বের করতে পারে।', 'permission-denied');
        const k = String(d.who || '');
        if (!r.players[k] || k === r.host) return false;
        say(r, `⛔ ${r.players[k].name}-কে বের করা হয়েছে`);
        delete r.players[k];
        return true;
      }
      if (d.do === 'roomTeam') {
        const t = d.team === 'B' ? 'B' : 'A';
        if (p.team === t) return false;
        if (members(r, t).length >= r.size) bad('ওই দলে আর জায়গা নেই।');
        p.team = t;
        if (uid !== r.host) p.ready = false;
        return true;
      }
      p.ready = uid === r.host ? true : !p.ready;
      return true;
    });
    return mine({ ...r2, id }, uid);
  }

  if (d.do === 'roomStart') {
    if (!host) bad('শুধু রুমের মালিক খেলা শুরু করতে পারে।', 'permission-denied');
    if (room.status !== 'lobby') return mine(room, uid);
    if (!room.key) bad('আগে অধ্যায় বেছে নাও।');
    const ids = Object.keys(room.players);
    if (!members(room, 'A').length || !members(room, 'B').length) bad('দুই দলেই কমপক্ষে একজন লাগবে।');
    const waiting = ids.filter((u) => !room.players[u].ready).map((u) => room.players[u].name);
    if (waiting.length) bad(`সবাই এখনো রেডি না: ${waiting.join(', ')}`);
    const bank = await ctx.loadBank(db, room.key);
    const usable = bank ? bank.all.filter((q) => q.opts && q.opts.length >= 2 && Number.isInteger(q.ans) && q.ans >= 0 && q.ans < q.opts.length) : [];
    if (usable.length < 5) bad('এই অধ্যায়ে খেলার মতো যথেষ্ট প্রশ্ন নেই।');
    const nq = Math.min(room.nq, usable.length);
    // nobody pays to play: the pool is Orbit's (stake() and unstake() stay for rooms started before)
    const taken = [];
    for (const u of []) {
      const ok = await stake(db, u, ctx.cfg, id, nq);
      if (!ok) {
        for (const x of taken) await unstake(db, x, ctx.cfg, id);
        await change(db, id, (r) => { if (r.players[u] && u !== r.host) r.players[u].ready = false; say(r, `💎 ${room.players[u].name}-এর জেম কম — খেলা শুরু হয়নি`); return true; });
        bad(`${room.players[u].name}-এর কাছে ${nq}টি জেম নেই। সে রেডি থেকে সরে গেছে।`);
      }
      taken.push(u);
    }
    const kit = {};
    for (const u of ids) { const g = (await db.doc(`gems/${u}`).get()).data(); const { c, s } = await chars.worn(db, g); const k = chars.kit(c, s, nq); kit[u] = { hints: k.hints, shields: k.shields, hold: k.hold, superOn: k.superOn }; }
    const qs = shuffle(usable.slice()).slice(0, nq).map((q) => ({ id: q.id, stem: q.stem, opts: q.opts, ans: q.ans, expl: q.expl || '', stim: q.stim || '', tags: q.tags || '' }));
    const { room: r2 } = await change(db, id, (r) => {
      if (r.status !== 'lobby') return false;
      r.status = 'play';
      r.nq = nq;
      r.qs = qs;
      r.st = { A: qs.map(() => ({ s: 0 })), B: qs.map(() => ({ s: 0 })) };
      for (const [u, k] of Object.entries(kit)) if (r.players[u]) Object.assign(r.players[u], k);
      r.min = Math.max(MINUTES[0], r.min); // a lobby made when 3 minutes was still offered
      r.startAt = now + COUNT;
      r.endAt = r.startAt + r.min * 60000;
      say(r, `🔥 খেলা শুরু! ${nq}টি প্রশ্ন, ${r.min} মিনিট`);
      return true;
    });
    return mine({ ...r2, id }, uid);
  }

  if (d.do === 'roomHint') {
    if (room.status !== 'play' || now >= room.endAt || now < room.startAt) return mine(room, uid);
    let cut = null;
    const { room: r2 } = await change(db, id, (r) => { cut = hint(r, uid, Number(d.i)); return cut ? true : false; });
    if (!cut) bad('এই প্রশ্নে আর হিন্ট নেওয়া যাবে না।');
    return mine({ ...r2, id }, uid);
  }

  if (d.do === 'roomNext' || d.do === 'roomAnswer' || d.do === 'roomSkip') {
    if (room.status !== 'play') return mine(room, uid);
    if (now >= room.endAt) return mine(await finish(db, id, ctx), uid);
    if (now < room.startAt) bad('একটু অপেক্ষা করো, খেলা এখনই শুরু হবে।');
    if (me.out) bad('তুমি খেলা ছেড়ে গেছ।');
    let got = null;
    const { room: r2 } = await change(db, id, (r) => {
      release(r, now);
      const i = Number(d.i);
      if (d.do === 'roomAnswer') {
        const pick = Number.isInteger(d.pick) ? d.pick : -1;
        got = answer(r, uid, i, pick, now);
        if (got) {
          const p = r.players[uid];
          const n = i + 1;
          const rival = got.theirs.s === 2 && got.theirs.ok;
          if (got.shield) say(r, `🛡️ ${p.name}-এর শিল্ড — ভুলটা মাফ, প্রশ্ন দলে ফিরল`);
          else if (got.ok && p.sup === 3) say(r, `💥 ${p.name}-এর সুপার মোড চালু!`);
          else if (got.ok && p.run === 3) say(r, `🔥 ${p.name} টানা ৩টি ঠিক!`);
          else if (got.ok && p.run >= 5 && p.run % 5 === 0) say(r, `⚡ ${p.name} অপ্রতিরোধ্য — টানা ${p.run}টি!`);
          else if (got.ok && !r.firstOk) { r.firstOk = uid; say(r, `⚡ প্রথম সঠিক উত্তর: ${p.name} (${n} নং)`); }
          else if (got.ok && rival === false && r.st[other(p.team)][i].s === 2) say(r, `🎯 ${p.name} ${n} নং-এ পুরো জেম নিল — অন্য দল পারেনি`);
          if (r.st[p.team].every((q) => q.s === 2)) say(r, `🏁 ${p.team === 'A' ? 'নীল' : 'লাল'} দল সব প্রশ্ন শেষ করেছে`);
        }
      } else if (d.do === 'roomSkip') skip(r, uid, i);
      deal(r, uid, now);
      return true;
    });
    const back = mine({ ...r2, id }, uid);
    if (got) back.last = { ok: got.ok, right: got.right, shield: !!got.shield };
    if (finished(r2, 'A') && finished(r2, 'B')) return { ...mine(await finish(db, id, ctx), uid), last: back.last };
    return back;
  }

  if (d.do === 'roomEnd') {
    // the host may close the game early only when nobody can play any more
    if (room.status === 'play' && (now >= room.endAt || members(room, 'A').length === 0 || members(room, 'B').length === 0)) return mine(await finish(db, id, ctx, true), uid);
    return mine(room, uid);
  }

  return bad('ভুল অনুরোধ।', 'invalid-argument');
}

exports.roomRules = { handle, deal, answer, hint, skip, score, release, finished, HOLD, SIZES, MINUTES };
