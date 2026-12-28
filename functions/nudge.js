// Smart reminders: once an hour, students who usually study in this hour get at most one notice a day,
// picked from their own situation (streak at risk, level about to drop, revision due, ...).
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { getFirestore } = require('firebase-admin/firestore');
const xp = require('./xp');
const { morningRules: morning } = require('./morning');

const DAY = 86400000;
const BN = '০১২৩৪৫৬৭৮৯';
const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);

// s: the student's situation. Returns the one notice worth sending, or null.
function choose(s) {
  const n = (kind, title, body, link) => ({ kind, title, body, link });
  if (s.idle === 3) return n('idle', 'পড়া থেমে আছে', 'আজ মাত্র ১০টা প্রশ্ন করো, ধারাটা আবার শুরু হবে।', '#/');
  if (s.idle === 7 || s.idle === 14) return n('idle', `${bn(s.idle)} দিন দেখা নেই`, 'অল্প করে আবার শুরু করো — ফিরে এলে বাড়তি XP আছে।', '#/');
  if (s.idle > 3) return null;
  if (s.streak >= 3 && !s.today) return n('streak', `🔥 ${bn(s.streak)} দিনের স্ট্রিক ঝুঁকিতে`, 'আজ কয়েকটা প্রশ্ন করলেই স্ট্রিক বেঁচে যাবে।', '#/');
  if (s.dow === 4 && s.weekMcq >= s.weekNeed * 0.6 && s.weekMcq <= s.weekNeed) return n('weekly', 'কাল শুক্রবারের পরীক্ষা', `আর ${bn(s.weekNeed + 1 - s.weekMcq)}টি MCQ করলে পরীক্ষায় বসতে পারবে।`, '#/weekly');
  if (s.revDue >= 5) return n('revision', 'আজকের রিভিশন তৈরি', `${bn(s.revDue)}টি প্রশ্ন আজ আবার দেখলে আর ভুলবে না।`, '#/revise/due');
  if (s.monthEnd && s.gift > 0) return n('gift', 'এ মাসের পুরস্কার নাওনি', `৳${bn(s.gift)} গিফট অপেক্ষা করছে, মাস শেষের আগে চেয়ে নাও।`, '#/points');
  if (s.expiring >= 100) return n('expiry', 'লেভেল নেমে যেতে পারে', `৭ দিনের মধ্যে ${bn(s.expiring)} XP-র মেয়াদ শেষ হবে।`, '#/points');
  if (s.toNext > 0 && s.toNext <= 80) return n('level', `লেভেল ${bn(s.level + 1)} খুব কাছে`, `আর মাত্র ${bn(s.toNext)} XP — আজই হয়ে যেতে পারে।`, '#/points');
  if (!s.today) return n('daily', 'আজকের পড়া বাকি', 'তোমার পড়ার সময় হয়েছে। ২০টি MCQ দিয়ে কোয়েস্ট পূরণ করো।', '#/');
  return null;
}

// one a day, a few a week, and not the same "daily" line again and again
function allowed(last, today, perWeek, kind) {
  const sent = (last || []).filter((x) => Date.parse(today) - Date.parse(x.day) < 7 * DAY);
  if (sent.length >= perWeek || sent.some((x) => x.day === today)) return false;
  return !(kind === 'daily' && sent.some((x) => x.kind === 'daily'));
}

// the hour (8 to 21) in which a student was most often studying lately; 19 when unknown
function usualHours(dailyDocs) {
  const seen = {};
  for (const users of dailyDocs) {
    for (const [uid, u] of Object.entries(users)) {
      for (const h of new Set(Object.keys(u.s || {}).map((x) => Math.floor(Number(x) / 12)))) {
        seen[uid] = seen[uid] || {};
        seen[uid][h] = (seen[uid][h] || 0) + 1;
      }
    }
  }
  return Object.fromEntries(Object.entries(seen).map(([uid, m]) => [uid, Math.min(21, Math.max(8, Number(Object.entries(m).sort((a, b) => b[1] - a[1])[0][0])))]));
}

function situation(prog, eng, user, cfg, now) {
  const today = xp.dayOf(now);
  const days = prog.days || {};
  const active = Object.keys(days).filter((d) => days[d] > 0).sort();
  const last = active[active.length - 1];
  const idle = last ? Math.round((Date.parse(today) - Date.parse(last)) / DAY) : Math.floor((now - (user.lastActive || now)) / DAY);
  const dayNo = Math.floor((now + 6 * 3600000) / DAY);
  let revDue = 0;
  for (const c of Object.values(prog.ch || {})) revDue += Object.values(c.rv || {}).filter((e) => e[1] <= dayNo).length;
  const wk = prog.wk && prog.wk.id >= today ? Object.values(prog.wk.q || {}).reduce((a, ids) => a + ids.length, 0) : 0;
  const ledger = (eng || {}).ledger || {};
  const sum = (min, max) => Object.entries(ledger).reduce((a, [d, p]) => { const g = Math.round((Date.parse(today) - Date.parse(d)) / DAY); return g >= min && g < max ? a + Object.values(p).reduce((x, y) => x + y, 0) : a; }, 0);
  const levelXp = sum(0, cfg.levelDays);
  const level = xp.levelOf(levelXp, cfg);
  const month = new Date(now + 6 * 3600000);
  const monthEnd = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate() - month.getUTCDate() < 3;
  return {
    idle, today: (days[today] || 0) > 0, streak: xp.streaks(active, today, cfg.freezeEvery, cfg.freezeMax).current,
    dow: month.getUTCDay(), weekMcq: wk, weekNeed: 100, revDue, monthEnd,
    gift: cfg.ladder[Math.min(level.n, cfg.ladder.length) - 1] || 0,
    expiring: sum(cfg.levelDays - 7, cfg.levelDays), level: level.n, toNext: level.next ? level.next - levelXp : 0,
  };
}

exports.dailyReminders = onSchedule({ schedule: 'every 1 hours from 08:00 to 22:00', timeZone: 'Asia/Dhaka', region: 'asia-south1', maxInstances: 1, timeoutSeconds: 300 }, async () => {
  const db = getFirestore();
  const now = Date.now();
  const hour = new Date(now + 6 * 3600000).getUTCHours();
  const today = xp.dayOf(now);
  const app = (await db.doc('config/app').get()).data() || {};
  const cfg = xp.config(app.xp);
  const rule = { on: true, perWeek: 4, ...(app.nudge || {}) };
  const notes = [];

  // subscription ends in 2 to 3 days (once a day)
  if (hour === 19) {
    const ending = await db.collection('wallets').where('planUntil', '>=', now + 2 * DAY).where('planUntil', '<', now + 3 * DAY).limit(2000).get();
    // a renewal gift: gift money in the wallet (it buys plans and courses, never books), once per plan period
    const gift = Math.max(0, Math.min(500, Math.round(app.renewGift ?? 20)));
    const gb = db.batch(); let gn = 0;
    ending.forEach((d) => {
      const w = d.data() || {};
      const give = gift > 0 && w.plan && w.renewGiftFor !== w.planUntil;
      if (give) { gb.set(d.ref, { bonus: (w.bonus || 0) + gift, renewGiftFor: w.planUntil, updatedAt: now }, { merge: true }); gn++; }
      notes.push({ to: d.id, title: 'সাবস্ক্রিপশন শেষ হতে যাচ্ছে',
        body: give ? `আর ৩ দিনের কম আছে। নবায়নের জন্য তোমার ওয়ালেটে ৳${String(gift).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x])} উপহার দেওয়া হলো — এখনই নবায়ন করো।` : 'আর ৩ দিনের কম আছে। চালিয়ে যেতে নবায়ন করো।',
        link: '#/wallet' });
    });
    if (gn) await gb.commit();
  }

  const marks = [];
  if (rule.on) {
    const docs = await db.getAll(...Array.from({ length: 7 }, (_, i) => db.doc(`daily/${xp.dayOf(now - (i + 1) * DAY)}`)));
    const usual = usualHours(docs.map((d) => (d.data() || {}).users || {}));
    const users = await db.collection('users').where('lastActive', '>=', now - 15 * DAY).limit(5000).get();
    const due = users.docs.filter((d) => (usual[d.id] || 19) === hour);
    for (let i = 0; i < due.length; i += 100) {
      const part = due.slice(i, i + 100);
      const got = await db.getAll(...part.flatMap((d) => [db.doc(`progress/${d.id}`), db.doc(`engagement/${d.id}`), db.doc(`nudges/${d.id}`)]));
      part.forEach((u, j) => {
        const raw = got[j * 3].data() || {};
        let prog = raw;
        try { if (raw.json) prog = JSON.parse(raw.json); } catch { return; }
        const s = situation(prog, got[j * 3 + 1].data(), u.data(), cfg, now);
        const msg = choose(s);
        const sent = (got[j * 3 + 2].data() || {}).sent || [];
        if (!msg || !allowed(sent, today, rule.perWeek, msg.kind)) return;
        notes.push({ to: u.id, title: msg.title, body: msg.body, link: msg.link });
        marks.push({ uid: u.id, sent: [...sent, { day: today, kind: msg.kind }].slice(-10) });
      });
    }
  }

  // 8 AM: the owners' summary of yesterday (functions/morning.js)
  if (hour === 8) await morning.forOwners(db, notes, now).catch(() => {});

  for (let i = 0; i < notes.length || i < marks.length; i += 200) {
    const b = db.batch();
    notes.slice(i, i + 200).forEach((x) => b.set(db.collection('notes').doc(), { ...x, read: false, at: now }));
    marks.slice(i, i + 200).forEach((m) => b.set(db.doc(`nudges/${m.uid}`), { sent: m.sent }));
    await b.commit();
  }
});

exports.pure = { choose, allowed, usualHours, situation };
