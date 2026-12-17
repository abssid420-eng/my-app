// Engagement XP: a lifetime score for studying regularly, separate from the spendable reward points.
// Pure arithmetic over a student's own records (node functions/xp.test.js). XP is kept day by day and a
// stored day only ever grows, so the total never goes down.
const DAY = 86400000;

const DEFAULTS = {
  per10: 5, // for every 10 MCQ
  mcqCap: 200, // MCQ of one day that still earn
  daily: 10, // studied today (at least dailyMin MCQ)
  dailyMin: 5,
  test: 10, // a model test taken (3 a day)
  testGood: 40, // ...with 80% or more (2 a day)
  pass: 100, // a chapter passed for the first time
  exam: 50, // the Friday exam sat
  examGood: 30, // ...with 60% or more
  quest20: 25, // quest: 20 MCQ today
  quest75: 50, // quest: a model test at 75%+
  comeback: 30, // back after 7 or more days away
  campaign: 30, // a campaign joined, times its importance
  streak7: 50,
  streak14: 100,
  streak30: 300,
  weeks2: 1.1, // Friday exam 2 weeks in a row
  weeks4: 1.25, // 4 or more in a row
  weight: {}, // campaign id → importance 1, 2, 3 or 5
};

function config(saved) {
  const c = { ...DEFAULTS, ...(saved || {}), weight: { ...((saved || {}).weight || {}) } };
  for (const [k, d] of Object.entries(DEFAULTS)) {
    if (k === 'weight') continue;
    const v = Number(c[k]);
    c[k] = Number.isFinite(v) && v >= 0 && v <= 10000 ? v : d;
  }
  return c;
}

// dates are Bangladesh days, "2026-12-18"
const dayOf = (t) => new Date(t + 6 * 3600000).toISOString().slice(0, 10);
const ms = (d) => Date.parse(`${d}T00:00:00Z`);
const shift = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
const gap = (a, b) => Math.round((ms(b) - ms(a)) / DAY);

// streak with freezes: every 7 study days earns one (at most 2); one missed day spends one
function streaks(days, today) {
  let run = 0;
  let best = 0;
  let freezes = 0;
  let prev = null;
  const reached = {}; // day → streak length on that day
  for (const d of days) {
    const missed = prev ? gap(prev, d) - 1 : 0;
    if (!prev || missed === 0) run += 1;
    else if (missed <= freezes) { freezes -= missed; run += 1; } else run = 1;
    if (run % 7 === 0) freezes = Math.min(2, freezes + 1);
    best = Math.max(best, run);
    reached[d] = run;
    prev = d;
  }
  const missedNow = prev ? gap(prev, today) - 1 : 99;
  const alive = prev && missedNow <= freezes;
  return { current: alive ? run : 0, best, freezes, reached };
}

// data: { days: {date: mcq}, tests: [{at, pct}], passes: [at], exams: [{week, pct}], joins: [{id, at}] }
function dayLedger(data, cfg) {
  const out = {};
  const add = (d, key, x) => { if (x > 0) { out[d] = out[d] || {}; out[d][key] = (out[d][key] || 0) + x; } };
  const active = Object.keys(data.days || {}).filter((d) => data.days[d] > 0).sort();
  active.forEach((d, i) => {
    const n = data.days[d];
    add(d, 'practice', Math.floor(Math.min(n, cfg.mcqCap) / 10) * cfg.per10);
    if (n >= cfg.dailyMin) add(d, 'daily', cfg.daily);
    if (n >= 20) add(d, 'quest', cfg.quest20);
    if (i && gap(active[i - 1], d) >= 7) add(d, 'comeback', cfg.comeback);
  });
  const perDay = {};
  for (const t of data.tests || []) { const d = dayOf(t.at); (perDay[d] = perDay[d] || []).push(t.pct); }
  for (const [d, list] of Object.entries(perDay)) {
    add(d, 'test', Math.min(3, list.length) * cfg.test);
    add(d, 'accuracy', Math.min(2, list.filter((p) => p >= 80).length) * cfg.testGood);
    if (list.some((p) => p >= 75)) add(d, 'quest', cfg.quest75);
  }
  for (const at of data.passes || []) add(dayOf(at), 'pass', cfg.pass);
  for (const e of data.exams || []) add(e.week, 'weekly', cfg.exam + (e.pct >= 60 ? cfg.examGood : 0));
  for (const j of data.joins || []) add(dayOf(j.at), 'campaign', cfg.campaign * (Number(cfg.weight[j.id]) || 1));
  const s = streaks(active, dayOf(Date.now()));
  for (const [d, run] of Object.entries(s.reached)) {
    if (run === 7) add(d, 'streak', cfg.streak7);
    if (run === 14) add(d, 'streak', cfg.streak14);
    if (run === 30) add(d, 'streak', cfg.streak30);
  }
  // the consistency bonus: extra on every day of a week that follows Friday exams in a row
  const sat = new Set((data.exams || []).map((e) => e.week));
  for (const d of Object.keys(out)) {
    let f = d;
    while (new Date(ms(f)).getUTCDay() !== 5) f = shift(f, -1);
    let inRow = 0;
    while (sat.has(shift(f, -7 * inRow))) inRow += 1;
    const times = inRow >= 4 ? cfg.weeks4 : inRow >= 2 ? cfg.weeks2 : 1;
    if (times > 1) add(d, 'consistency', Math.round(Object.values(out[d]).reduce((a, x) => a + x, 0) * (times - 1)));
  }
  return out;
}

// never lower than what was stored before
function merge(stored, fresh) {
  const out = { ...(stored || {}) };
  for (const [d, parts] of Object.entries(fresh)) {
    out[d] = { ...(out[d] || {}) };
    for (const [k, x] of Object.entries(parts)) out[d][k] = Math.max(out[d][k] || 0, x);
  }
  return out;
}
const sumBy = (ledger) => {
  const by = {};
  for (const parts of Object.values(ledger)) for (const [k, x] of Object.entries(parts)) by[k] = (by[k] || 0) + x;
  return by;
};

// level L starts at this much XP; 50 levels in five tiers
const need = (l) => 60 * (l - 1) * (l - 1) + 140 * (l - 1);
const TIERS = ['ব্রোঞ্জ', 'সিলভার', 'গোল্ড', 'প্লাটিনাম', 'লিজেন্ড'];
function levelOf(xp) {
  let l = 1;
  while (l < 50 && xp >= need(l + 1)) l += 1;
  return { n: l, tier: TIERS[Math.min(4, Math.floor(l / 10))], from: need(l), next: l < 50 ? need(l + 1) : null, pct: l < 50 ? Math.round(((xp - need(l)) / (need(l + 1) - need(l))) * 100) : 100 };
}

const clamp = (x) => Math.max(0, Math.min(100, Math.round(x)));
const BN = '০১২৩৪৫৬৭৮৯';
const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);

// the whole picture of one student
function engage(data, saved, stored, now = Date.now()) {
  const cfg = config(saved);
  const ledger = merge(stored, dayLedger(data, cfg));
  const parts = sumBy(ledger);
  const xp = Object.values(parts).reduce((a, x) => a + x, 0);
  const today = dayOf(now);
  const days = data.days || {};
  const active = Object.keys(days).filter((d) => days[d] > 0).sort();
  const streak = streaks(active, today);
  const within = (n, off = 0) => active.filter((d) => gap(d, today) >= off && gap(d, today) < off + n);
  const mcq = (list) => list.reduce((a, d) => a + days[d], 0);
  const last30 = within(30);
  const tests = (data.tests || []).filter((t) => now - t.at < 30 * DAY);
  let friday = today;
  while (new Date(ms(friday)).getUTCDay() !== 5) friday = shift(friday, -1);
  const sat = new Set((data.exams || []).map((e) => e.week));
  const attended = [0, 1, 2, 3].filter((i) => sat.has(shift(friday, -7 * i))).length;
  let inRow = 0;
  while (sat.has(shift(friday, -7 * inRow))) inRow += 1;
  const scores = [...tests.map((t) => t.pct), ...(data.exams || []).slice(-4).map((e) => e.pct)];
  const accuracy = scores.length ? scores.reduce((a, x) => a + x, 0) / scores.length : data.tried ? (data.right / data.tried) * 100 : 0;
  const joins = (data.joins || []).filter((j) => now - j.at < 90 * DAY).length;
  const pillars = {
    regularity: clamp((last30.length / 24) * 70 + (attended / 4) * 30),
    accuracy: clamp(accuracy),
    volume: clamp((mcq(last30) / 900) * 100),
    campaign: clamp((joins / 3) * 100),
  };
  const week = mcq(within(7));
  const before = mcq(within(7, 7));
  const best = Math.max(0, ...Object.values(days));
  const todayN = days[today] || 0;
  const todayTest = (data.tests || []).some((t) => dayOf(t.at) === today && t.pct >= 75);

  const why = [];
  const next = [];
  const tip = (bnText, enText) => next.push({ bn: bnText, en: enText });
  const say = (bnText, enText) => why.push({ bn: bnText, en: enText });
  if (last30.length < 12) say(`গত ৩০ দিনে পড়েছে মাত্র ${bn(last30.length)} দিন`, `Studied on only ${last30.length} of the last 30 days`);
  else say(`গত ৩০ দিনে ${bn(last30.length)} দিন পড়েছে`, `Studied on ${last30.length} of the last 30 days`);
  if (attended < 4) say(`শেষ ৪টি শুক্রবারের ${bn(4 - attended)}টিতে পরীক্ষা দেয়নি`, `Missed ${4 - attended} of the last 4 Friday exams`);
  if (scores.length && accuracy < 60) say(`পরীক্ষায় সঠিক ${bn(Math.round(accuracy))}% — লক্ষ্য ৬০%-এর নিচে`, `Test accuracy ${Math.round(accuracy)}%, below the 60% target`);
  if (mcq(last30) >= 600 && scores.length && accuracy < 60) say('প্র্যাকটিস অনেক, কিন্তু পরীক্ষায় ভুল বেশি — ভুলগুলো রিভিশন দরকার', 'Lots of practice but many mistakes in tests: revision is needed');
  if (todayN < 20) tip(`আজ আর ${bn(20 - todayN)}টি MCQ করলে কোয়েস্ট পূরণ (+${bn(cfg.quest20)} XP)`, `${20 - todayN} more MCQ today completes a quest (+${cfg.quest20} XP)`);
  if (!todayTest) tip(`একটা মডেল টেস্টে ৭৫%+ পেলে +${bn(cfg.quest75)} XP`, `A model test at 75%+ gives +${cfg.quest75} XP`);
  tip(`শুক্রবারের পরীক্ষা দিলে +${bn(cfg.exam)} XP, ৬০%+ পেলে আরও +${bn(cfg.examGood)}${inRow === 1 || inRow === 3 ? ' — আর সাথে বোনাস গুণক বাড়বে' : ''}`, `Sitting Friday's exam gives +${cfg.exam} XP, and +${cfg.examGood} more at 60%+`);
  if (accuracy < 60 && (data.weak || []).length) tip(`দুর্বল টপিক "${data.weak[0].topic}" আবার প্র্যাকটিস করো`, `Practise the weak topic "${data.weak[0].topic}" again`);
  const toStreak = [7, 14, 30].find((n) => n > streak.current);
  if (toStreak && streak.current >= 3) tip(`আর ${bn(toStreak - streak.current)} দিন টানা পড়লে স্ট্রিক বোনাস`, `${toStreak - streak.current} more days in a row earns a streak bonus`);

  const level = levelOf(xp);
  return {
    xp, parts, level, ledger,
    streak: { current: streak.current, best: streak.best, freezes: streak.freezes },
    examsInRow: inRow, multiplier: inRow >= 4 ? cfg.weeks4 : inRow >= 2 ? cfg.weeks2 : 1,
    pillars, why, next,
    quests: [
      { bn: 'আজ ২০টি MCQ', done: todayN >= 20, have: Math.min(20, todayN), need: 20, xp: cfg.quest20 },
      { bn: 'মডেল টেস্টে ৭৫%+', done: todayTest, have: todayTest ? 1 : 0, need: 1, xp: cfg.quest75 },
      { bn: 'শুক্রবারের পরীক্ষা', done: sat.has(friday), have: sat.has(friday) ? 1 : 0, need: 1, xp: cfg.exam },
    ],
    stats: { days30: last30.length, attended, accuracy: Math.round(accuracy), tested: scores.length > 0 || !!data.tried, week, weekBefore: before, bestDay: best, mcq30: mcq(last30) },
    weak: data.weak || [], strong: data.strong || [],
  };
}

// a short message for the guardian, in Bangla or English
function guardianReport(name, r, lang = 'bn', phone = '01940397703') {
  const bnl = lang === 'bn';
  const num = (n) => (bnl ? bn(n) : String(n));
  const pick = (x) => (bnl ? x.bn : x.en);
  const list = (arr) => arr.map((t) => t.topic).join(', ');
  const s = r.stats;
  const advice = r.pillars.regularity < 50 ? (bnl ? 'প্রতিদিন অন্তত ২০ মিনিট পড়ছে কিনা একটু খেয়াল রাখুন।' : 'Please see that they study at least 20 minutes every day.')
    : r.pillars.accuracy < 60 ? (bnl ? 'ভুল করা প্রশ্নগুলো আবার দেখতে উৎসাহ দিন।' : 'Please encourage them to revise the questions they got wrong.')
      : (bnl ? 'ভালো করছে, উৎসাহ দিতে থাকুন।' : 'Doing well. Please keep encouraging them.');
  return [
    bnl ? `আসসালামু আলাইকুম। ${name}-এর পড়ার খবর (গত ৩০ দিন) — Orbit Academy` : `Study report for ${name} (last 30 days) — Orbit Academy`,
    bnl ? `• পড়েছে ${num(s.days30)} দিন, MCQ ${num(s.mcq30)}টি` : `• Studied ${s.days30} days, ${s.mcq30} MCQ`,
    bnl ? `• শেষ ৪ শুক্রবারের পরীক্ষার ${num(s.attended)}টি দিয়েছে` : `• Sat ${s.attended} of the last 4 Friday exams`,
    !s.tested ? (bnl ? '• এখনো কোনো পরীক্ষা দেয়নি' : '• No test taken yet') : bnl ? `• পরীক্ষায় গড় সঠিক ${num(s.accuracy)}%` : `• Average test accuracy ${s.accuracy}%`,
    bnl ? `• নিয়মিততা ${num(r.pillars.regularity)}/১০০ · লেভেল ${num(r.level.n)} (${r.level.tier})` : `• Regularity ${r.pillars.regularity}/100 · Level ${r.level.n}`,
    r.strong.length ? (bnl ? `• ভালো: ${list(r.strong)}` : `• Strong: ${list(r.strong)}`) : '',
    r.weak.length ? (bnl ? `• দুর্বল: ${list(r.weak)}` : `• Needs work: ${list(r.weak)}`) : '',
    (bnl ? 'কারণ: ' : 'Why: ') + r.why.map(pick).join('; '),
    (bnl ? 'করণীয়: ' : 'What to do: ') + advice,
    `ফোন/WhatsApp: ${phone}`,
  ].filter(Boolean).join('\n');
}

module.exports = { DEFAULTS, config, dayOf, streaks, dayLedger, merge, levelOf, engage, guardianReport };
