// Admin: dashboard, wallet & recharges, campaigns (with leaderboard and prizes), announcements,
// exam match tool ("আমাদের সাফল্য") and sharing to students by WhatsApp / email / SMS.
import { parseDocx, MISSING_IMG } from './docx-parser.js';
import { fingerprint, similarity } from './similar.js';
import { chapterKey, findChapter } from './curriculum.js';
const chName = (key) => { const l = findChapter(C.cur, key); return l ? `${l.subject.name} · ${l.chapter.name}` : key; };
// exam questions are kept without pictures (a Firestore document holds at most 1 MB)
const noImg = (h) => (h || '').replace(/<img[^>]*>/g, '🖼');
// an admission/medical paper is by subject, not by paper: "পদার্থবিজ্ঞান ১ম পত্র" + "২য় পত্র" = "পদার্থবিজ্ঞান"
const baseName = (n) => String(n || '').replace(/\s*(১ম|২য়|1st|2nd)\s*(পত্র|paper)\s*$/i, '').trim();
const subOfKey = (key) => { const l = findChapter(C.cur, key); return l ? l.subject : null; };
// how an exam question matches ours: 4 kinds, the strongest first
export const MATCH_KINDS = [
  ['exact', 'হুবহু কমন', 'প্রশ্ন, সংখ্যা ও অপশন প্রায় একদম এক', '#16a34a'],
  ['pattern', 'প্যাটার্ন কমন', 'শুধু সংখ্যা/নাম/ভাষা একটু ভিন্ন, নিয়ম ও সমাধান এক', '#2563eb'],
  ['concept', 'কনসেপ্ট কমন', 'প্রশ্ন ভিন্ন, কিন্তু একই সূত্র/বিক্রিয়া/তথ্য দিয়ে উত্তর', '#7c3aed'],
  ['topic', 'টপিক কমন', 'অধ্যায়ের ঠিক ওই অংশ থেকেই প্রশ্ন', '#d97706'],
];
const kindOf = (score) => (score >= 90 ? 'exact' : score >= 75 ? 'pattern' : score >= 60 ? 'concept' : 'topic');
// totals of a checked exam: all matches, by kind, by subject (old exams had no kind: they were "হুবহু")
export function examTotals(items) {
  const byKind = { exact: 0, pattern: 0, concept: 0, topic: 0 };
  const bySub = {};
  let matched = 0;
  for (const it of items) {
    const s = it.sub || 'অন্যান্য';
    bySub[s] = bySub[s] || { total: 0, matched: 0 };
    bySub[s].total++;
    if (it.pick >= 0) { matched++; bySub[s].matched++; byKind[it.kind || 'exact']++; }
  }
  return { matched, pct: Math.round((matched / Math.max(1, items.length)) * 100), byKind, bySub };
}
const kindLine = (bk) => MATCH_KINDS.filter(([k]) => bk && bk[k]).map(([k, n]) => `${n} ${toBn(bk[k])}`).join(' · ');
const subLine = (bs) => Object.entries(bs || {}).map(([n, v]) => `${n} ${toBn(v.matched)}/${toBn(v.total)}`).join(' · ');
import { TRACKS, VERSIONS, GROUPS, tracksFor, trackExam, bankKey } from './config.js';
import { KINDS, phase, rankResults, plans, freeLimit, paywallOn, DAY, dayKey } from './campaigns.js';
import { $, $$, esc, toBn, toast, modal, confirmBox, questionHtml, fmtDate, fmtTime, ic, rankBadge, once } from './ui.js';
import { trxKey } from './store.js';

let C = null; // { S, user, role, cur, metas, adminName }
export const setPlusCtx = (ctx) => { C = ctx; };
const S = () => C.S;
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const fmtDT = (t) => { if (!t) return ''; const d = new Date(new Date(t).getTime() + 216e5); d.getHours = d.getUTCHours; d.getMinutes = d.getUTCMinutes; return `${fmtDate(t)} ${toBn(String(d.getHours()).padStart(2, '0'))}:${toBn(String(d.getMinutes()).padStart(2, '0'))}`; };
const toLocalInput = (t) => { if (!t) return ''; const d = new Date(t - new Date(t).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
const fromLocalInput = (s) => (s ? new Date(s).getTime() : 0);
const mins = (ms) => Math.round((ms || 0) / 60000);
const hm = (ms) => { const m = mins(ms); return m >= 60 ? `${toBn(Math.floor(m / 60))} ঘ ${toBn(m % 60)} মি` : `${toBn(m)} মি`; };
const levelName = (lv) => (C.cur.levels[lv] || {}).name || (lv || '').toUpperCase();
let studentsCache = null;
async function students(force = false) {
  if (!studentsCache || force) studentsCache = await S().listStudents();
  return studentsCache;
}
const daysBack = (n, end = Date.now()) => Array.from({ length: n }, (_, i) => dayKey(end - (n - 1 - i) * DAY));

// =====================================================================
// 📊 Dashboard
// =====================================================================
let dashRange = '7d';
let dashMetric = 'active';
export async function renderDashboard(v) {
  v.innerHTML = '<div class="spinner"></div>';
  const now = Date.now();
  const d = new Date();
  const monthDays = d.getDate();
  const ranges = { today: 1, '7d': 7, month: monthDays, '30d': 30, '90d': 90 };
  const n = ranges[dashRange];
  // this period and the one before it, for the up/down arrows
  const all = daysBack(n * 2);
  const cur = all.slice(n);
  const prev = all.slice(0, n);
  let daily = {};
  let list = [];
  let wallets = {};
  let tx = [];
  let tops = [];
  let tickets = [];
  let reports = [];
  let claims = [];
  try {
    [daily, list, wallets, tx, tops, tickets, reports, claims] = await Promise.all([
      S().getDaily(all), students(true), S().allWallets().catch(() => ({})), S().allTx().catch(() => []), S().allTopups().catch(() => []),
      S().allTickets().catch(() => []), S().allReports().catch(() => []), S().allClaims().catch(() => []),
    ]);
  } catch (e) { v.innerHTML = `<div class="card">ড্যাশবোর্ডের তথ্য আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const byUid = new Map(list.map((u) => [u.uid, u]));
  const sum = (days, f) => days.reduce((a, dk) => a + Object.values(daily[dk] || {}).reduce((b, u) => b + (u[f] || 0), 0), 0);
  const uniq = (days) => { const s = new Set(); for (const dk of days) for (const uid of Object.keys(daily[dk] || {})) s.add(uid); return s; };
  const t0 = new Date(cur[0] + 'T00:00:00').getTime();
  const p0 = new Date(prev[0] + 'T00:00:00').getTime();
  const joinedIn = (a, b) => list.filter((u) => u.createdAt >= a && u.createdAt < b).length;
  const money = (a, b, kinds) => tx.filter((x) => x.at >= a && x.at < b && kinds.includes(x.kind)).reduce((s, x) => s + Math.abs(x.amount), 0);
  const k = {
    active: [uniq(cur).size, uniq(prev).size],
    time: [sum(cur, 'ms'), sum(prev, 'ms')],
    answers: [sum(cur, 'q'), sum(prev, 'q')],
    exams: [sum(cur, 'x'), sum(prev, 'x')],
    logins: [sum(cur, 'o'), sum(prev, 'o')],
    signups: [joinedIn(t0, now + 1), joinedIn(p0, t0)],
    sales: [money(t0, now + 1, ['plan', 'join']), money(p0, t0, ['plan', 'join'])],
    recharge: [money(t0, now + 1, ['recharge']), money(p0, t0, ['recharge'])],
  };
  const trend = ([a, b]) => (b ? (a >= b ? `<small class="up">▲ ${toBn(Math.round(((a - b) / b) * 100))}%</small>` : `<small class="down">▼ ${toBn(Math.round(((b - a) / b) * 100))}%</small>`) : a ? '<small class="up">▲ নতুন</small>' : '<small class="muted">—</small>');
  const activeSet = uniq(cur);
  const avgTime = activeSet.size ? k.time[0] / activeSet.size : 0;
  const subsNow = Object.values(wallets).filter((w) => w.planUntil > now).length;
  const liveNow = Object.entries(daily[dayKey(now)] || {}).filter(([, u]) => now - (u.last || 0) < 5 * 60000).length;
  const held = Object.values(wallets).reduce((a, w) => a + (w.balance || 0), 0);
  const todo = {
    tickets: tickets.filter((t) => t.status === 'open').length,
    reports: reports.filter((r) => r.status === 'open').length,
    topups: tops.filter((t) => t.status === 'open').length,
    claims: claims.filter((c) => c.status === 'open').length,
  };
  // per-day series for the chart
  const series = cur.map((dk) => {
    const us = daily[dk] || {};
    const a = new Date(dk + 'T00:00:00+06:00').getTime();
    return {
      dk,
      active: Object.keys(us).length,
      time: mins(Object.values(us).reduce((s, u) => s + (u.ms || 0), 0)),
      answers: Object.values(us).reduce((s, u) => s + (u.q || 0), 0),
      exams: Object.values(us).reduce((s, u) => s + (u.x || 0), 0),
      signups: joinedIn(a, a + DAY),
      sales: money(a, a + DAY, ['plan', 'join']),
    };
  });
  const METRICS = { active: 'সক্রিয় ছাত্র', time: 'মোট মিনিট', answers: 'উত্তর', exams: 'মডেল টেস্ট', signups: 'নতুন ছাত্র', sales: 'বিক্রি (৳)' };
  // only questions the student actually answered (right or wrong, practice or test); the split is
  // shown when every one of them has it (answers from before the split was recorded do not)
  const answered = (p) => `${toBn(p.q)} উত্তর${p.q && p.c + p.w === p.q ? ` (ঠিক ${toBn(p.c)}, ভুল ${toBn(p.w)})` : ''}${p.x ? ` · ${toBn(p.x)} টেস্ট` : ''}`;
  // a tap on any student's name opens the full profile
  v.onclick = (e) => {
    const row = e.target.closest('.su-row[data-su]');
    const u = row && byUid.get(row.dataset.su);
    if (u) studentDetail(u, wallets[u.uid]);
    else if (row) toast('এই ছাত্রের তথ্য পাওয়া যায়নি', 'bad');
  };
  v.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('.su-row')) e.target.click(); };
  // who studied most in the period
  const per = new Map();
  for (const dk of cur) for (const [uid, u] of Object.entries(daily[dk] || {})) {
    const p = per.get(uid) || { uid, name: u.n || (byUid.get(uid) || {}).name || '', ms: 0, q: 0, c: 0, w: 0, x: 0, days: 0, lv: u.lv };
    p.ms += u.ms || 0; p.q += u.q || 0; p.c += u.c || 0; p.w += u.w || 0; p.x += u.x || 0; p.days++;
    per.set(uid, p);
  }
  const top = [...per.values()].sort((a, b) => b.ms - a.ms).slice(0, 10);
  // split of active students
  const split = (f, names) => { const m = {}; for (const uid of activeSet) { const u = byUid.get(uid) || {}; const key = u[f] || '—'; m[key] = (m[key] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([key, c]) => [names[key] || key, c]); };
  // students drifting away: active in the 30 days before, not in the last 7
  const recent = uniq(daysBack(3));
  const lost = list.filter((u) => u.lastActive && now - u.lastActive > 3 * DAY && now - u.lastActive < 37 * DAY && !recent.has(u.uid)).sort((a, b) => b.lastActive - a.lastActive);
  const gone = lost.slice(0, 12);
  const away = (u) => Math.floor((now - u.lastActive) / DAY);
  const awayText = (u) => (away(u) <= 7 ? `প্রিয় ${u.name || 'শিক্ষার্থী'}, ${toBn(away(u))} দিন তোমাকে দেখিনি। আজ ১০টা MCQ দিয়ে আবার শুরু করো 💪` : `প্রিয় ${u.name || 'শিক্ষার্থী'}, অনেক দিন হলো। অল্প করে ফিরে এসো — ফিরলে বাড়তি XP আছে।`);
  // funnel
  const fun = [
    ['অ্যাকাউন্ট খুলেছে', list.length],
    ['মোবাইল দিয়েছে', list.filter((u) => u.phone).length],
    ['লক্ষ্য বেছেছে', list.filter((u) => u.track).length],
    ['প্র্যাকটিস করেছে', list.filter((u) => (u.summary || {}).answered > 0).length],
    ['মডেল টেস্ট দিয়েছে', list.filter((u) => (u.summary || {}).tests > 0).length],
    ['অধ্যায় পাস করেছে', list.filter((u) => (u.summary || {}).passed > 0).length],
    ['সাবস্ক্রিপশন নিয়েছে', Object.values(wallets).filter((w) => w.plan).length],
  ];
  const rangeName = { today: 'আজ', '7d': 'গত ৭ দিন', month: 'এই মাস', '30d': 'গত ৩০ দিন', '90d': 'গত ৯০ দিন' };
  const hbars = (rows) => { const mx = Math.max(1, ...rows.map((r) => r[1])); return rows.map(([nm, c]) => `<div class="hbar"><span>${esc(nm)}</span><span class="track"><span class="fill" style="display:block;width:${(c / mx) * 100}%"></span></span><b>${toBn(c)}</b></div>`).join(''); };

  v.innerHTML = `
    <button type="button" class="btn block" data-tab="studio">${ic('chart')} বিস্তারিত অ্যানালিটিক্স — শেষ ৬০ মিনিট, আজ, ২৮ দিন</button>
    <div class="rangebar">${Object.keys(ranges).map((r) => `<button data-r="${r}" class="${r === dashRange ? 'on' : ''}">${rangeName[r]}</button>`).join('')}
      <span class="muted small" style="align-self:center">আগের সমান সময়ের সাথে তুলনা ▲▼ · এখন অনলাইন: <b>${toBn(liveNow)}</b></span></div>
    ${todo.tickets + todo.reports + todo.topups + todo.claims ? `<div class="card" style="background:var(--warn-soft)"><b>${ic('sparkle')} আপনার কাজ বাকি:</b>
      ${todo.topups ? ` <button class="linkbtn" data-tab="money">${ic('card')} রিচার্জ রিকোয়েস্ট <span class="nbadge">${toBn(todo.topups)}</span></button> ·` : ''}
      ${todo.claims ? ` <button class="linkbtn" data-tab="campaigns">${ic('gift')} পুরস্কারের দাবি <span class="nbadge">${toBn(todo.claims)}</span></button> ·` : ''}
      ${todo.tickets ? ` <button class="linkbtn" data-tab="tickets">${ic('ticket')} টিকেট <span class="nbadge">${toBn(todo.tickets)}</span></button> ·` : ''}
      ${todo.reports ? ` <button class="linkbtn" data-tab="reports">${ic('alert')} ভুলের রিপোর্ট <span class="nbadge">${toBn(todo.reports)}</span></button>` : ''}</div>` : ''}
    <div class="kpis">
      <button class="kpi" data-m="active"><b>${toBn(k.active[0])}</b><span>সক্রিয় ছাত্র</span>${trend(k.active)}</button>
      <button class="kpi" data-m="time"><b>${hm(k.time[0])}</b><span>মোট পড়ার সময়</span>${trend(k.time)}</button>
      <button class="kpi" data-m="answers"><b>${toBn(k.answers[0])}</b><span>MCQ উত্তর</span>${trend(k.answers)}</button>
      <button class="kpi" data-m="exams"><b>${toBn(k.exams[0])}</b><span>মডেল টেস্ট</span>${trend(k.exams)}</button>
      <button class="kpi" data-m="signups"><b>${toBn(k.signups[0])}</b><span>নতুন ছাত্র</span>${trend(k.signups)}</button>
      <button class="kpi" data-m="sales"><b>${fmtTk(k.sales[0])}</b><span>বিক্রি</span>${trend(k.sales)}</button>
    </div>
    <div class="kpi-mini">
      <span>ছাত্রপ্রতি গড় <b>${hm(avgTime)}</b></span><span>রিচার্জ <b>${fmtTk(k.recharge[0])}</b></span><span>অ্যাপ খোলা <b>${toBn(k.logins[0])}</b> বার</span>
      <span>মোট ছাত্র <b>${toBn(list.length)}</b></span><span>চালু সাবস্ক্রিপশন <b>${toBn(subsNow)}</b></span><span>ওয়ালেটে জমা <b>${fmtTk(held)}</b></span>
    </div>
    ${n > 1 ? `<div class="card"><div class="row-between"><h3>প্রতিদিনের হিসাব</h3><div class="metric-tabs">${Object.entries(METRICS).map(([m, nm]) => `<button data-m="${m}" class="${m === dashMetric ? 'on' : ''}">${nm}</button>`).join('')}</div></div>
      <div class="bars" id="bars">${(() => { const mx = Math.max(1, ...series.map((s) => s[dashMetric])); return series.map((s, i) => `<div class="bar ${s[dashMetric] ? '' : 'zero'}" data-i="${i}" style="height:${Math.max(2, (s[dashMetric] / mx) * 100)}%"></div>`).join(''); })()}</div>
      <div class="barlabels">${series.map((s, i) => `<span>${n <= 31 || i % 7 === 0 ? toBn(+s.dk.slice(8)) : ''}</span>`).join('')}</div>
      <p class="muted small">কোনো দিনের বারে চাপ দিলে সেদিন কে কতক্ষণ পড়েছে দেখাবে।</p><div id="dayList"></div></div>` : '<div class="card"><h3>আজ যারা পড়েছে</h3><div id="dayList"></div></div>'}
    <div class="split">
      <div class="card"><h3>${ic('clock')} সবচেয়ে বেশি সময় দিয়েছে (${rangeName[dashRange]})</h3>${top.length ? top.map((p, i) => `<div class="brow su-row" data-su="${esc(p.uid)}" tabindex="0" role="button" title="প্রোফাইল দেখুন">${rankBadge(i + 1)}<span class="grow">${esc(p.name || '—')} <span class="muted small">${esc(levelName(p.lv))}</span></span><b>${hm(p.ms)}</b><span class="small muted">${answered(p)} · ${toBn(p.days)} দিন</span></div>`).join('') : '<p class="muted">এই সময়ে কেউ পড়েনি।</p>'}</div>
      <div class="card"><h3>সক্রিয় ছাত্রদের ভাগ</h3>
        <p class="small muted">লেভেল</p>${hbars(split('level', { ssc: 'SSC', hsc: 'HSC' }))}
        <p class="small muted">বিভাগ</p>${hbars(split('group', GROUPS))}
        <p class="small muted">লক্ষ্য</p>${hbars(split('track', Object.fromEntries(Object.values(TRACKS).map((t) => [t.id, t.short]))))}
        <p class="small muted">ভার্সন</p>${hbars(split('ver', { bn: 'বাংলা', en: 'English' }))}</div>
    </div>
    <div class="split">
      <div class="card"><h3>${ic('list')} ছাত্রদের যাত্রা</h3><div class="funnel">${hbars(fun)}</div></div>
      <div class="card"><h3>${ic('alert')} হারিয়ে যাচ্ছে (৩ দিন+ আসেনি: ${toBn(lost.length)} জন)</h3><p class="muted small">আগে সক্রিয় ছিল, এখন আসছে না — একটা WhatsApp মেসেজ দিন।</p>${lost.length ? '<button type="button" class="btn small" id="remindAll">সবাইকে অ্যাপে নোটিফিকেশন পাঠান</button>' : ''}
        ${gone.length ? gone.map((u) => `<div class="brow"><span class="grow"><b>${esc(u.name || '—')}</b> <span class="muted small">শেষ ${fmtDate(u.lastActive)}</span></span>${u.whatsapp || u.phone ? `<a class="btn ghost small" target="_blank" rel="noopener" href="https://wa.me/88${esc(u.whatsapp || u.phone)}?text=${encodeURIComponent(awayText(u))}">WhatsApp</a>` : ''}</div>`).join('') : '<p class="muted">কেউ নেই </p>'}</div>
    </div>`;
  $$('[data-r]', v).forEach((b) => b.onclick = () => { dashRange = b.dataset.r; renderDashboard(v); });
  $$('[data-m]', v).forEach((b) => b.onclick = () => { if (n === 1) return; dashMetric = b.dataset.m; renderDashboard(v); });
  $$('[data-tab]', v).forEach((b) => b.onclick = () => C.goTab(b.dataset.tab));
  const remind = $('#remindAll', v);
  if (remind) remind.onclick = async () => {
    if (!(await confirmBox(`${toBn(lost.length)} জন ছাত্রকে অ্যাপে একটি মনে করিয়ে দেওয়ার নোটিফিকেশন যাবে।`, 'পাঠান'))) return;
    remind.disabled = true;
    for (const u of lost) await S().notify(u.uid, 'তোমাকে মনে পড়ছে', awayText(u).slice(0, 400), '#/');
    toast('পাঠানো হয়েছে', 'ok');
  };
  const dayList = (dk) => {
    const us = Object.entries(daily[dk] || {}).map(([uid, u]) => ({ uid, ...u })).sort((a, b) => (b.ms || 0) - (a.ms || 0));
    const box = $('#dayList'); if (!box) return; // the admin moved to another page meanwhile
    box.innerHTML = `<h4 style="margin-top:10px">${fmtDate(new Date(dk + 'T12:00:00').getTime())} — ${toBn(us.length)} জন</h4>
      ${us.length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>নাম</th><th>লেভেল</th><th>সময়</th><th>উত্তর</th><th>টেস্ট</th><th>অ্যাপ খুলেছে</th><th>শেষবার</th></tr></thead><tbody>
      ${us.map((u) => `<tr class="su-row" data-su="${esc(u.uid)}"><td>${esc(u.n || (byUid.get(u.uid) || {}).name || '—')}</td><td>${esc(levelName(u.lv))}</td><td>${hm(u.ms)}</td><td>${toBn(u.q || 0)}${u.c + u.w === u.q && u.q ? `<br><small class="muted">ঠিক ${toBn(u.c)} · ভুল ${toBn(u.w)}</small>` : ''}</td><td>${toBn(u.x || 0)}</td><td>${toBn(u.o || 0)}</td><td>${fmtDT(u.last)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">কেউ আসেনি</p>'}`;
  };
  dayList(cur[cur.length - 1]);
  const tip = document.createElement('div');
  tip.className = 'tip hidden';
  document.body.appendChild(tip);
  $$('#bars .bar', v).forEach((b) => {
    const s = series[+b.dataset.i];
    b.onmouseenter = (e) => { tip.classList.remove('hidden'); tip.innerHTML = `<b>${fmtDate(new Date(s.dk + 'T12:00:00').getTime())}</b><br>সক্রিয় ${toBn(s.active)} · ${toBn(s.time)} মিনিট<br>${toBn(s.answers)} উত্তর · ${toBn(s.exams)} টেস্ট<br>নতুন ${toBn(s.signups)} · বিক্রি ${fmtTk(s.sales)}`; tip.style.left = e.clientX + 12 + 'px'; tip.style.top = e.clientY - 10 + 'px'; };
    b.onmousemove = (e) => { tip.style.left = e.clientX + 12 + 'px'; tip.style.top = e.clientY - 10 + 'px'; };
    b.onmouseleave = () => tip.classList.add('hidden');
    b.onclick = () => { $$('#bars .bar', v).forEach((x) => x.classList.toggle('on', x === b)); dayList(s.dk); };
  });
  const obs = new MutationObserver(() => { if (!document.body.contains(v) || !$('#bars')) { tip.remove(); obs.disconnect(); } });
  obs.observe(document.body, { childList: true, subtree: true });
}

// =====================================================================
// 💰 Wallet, recharges, prices
// =====================================================================
export async function renderMoney(v) {
  v.innerHTML = '<div class="spinner"></div>';
  let list = [];
  let wallets = {};
  let tx = [];
  let tops = [];
  let cfg = {};
  try {
    [list, wallets, tx, tops, cfg] = await Promise.all([students(true), S().allWallets(), S().allTx(), S().allTopups(), S().getAppSettings()]);
  } catch (e) { v.innerHTML = `<div class="card">তথ্য আনা যায়নি: ${esc(e.message)}<p class="muted small">Firestore Rules আপডেট করা হয়েছে কিনা দেখুন।</p></div>`; return; }
  const byUid = new Map(list.map((u) => [u.uid, u]));
  const now = Date.now();
  const ps = plans(cfg);
  const open = tops.filter((t) => t.status === 'open');
  const kindName = { recharge: 'রিচার্জ', reward: 'পুরস্কার', refund: 'ফেরত', adjust: 'সংশোধন', plan: 'সাবস্ক্রিপশন', join: 'ক্যাম্পেইন', refer: 'রেফার পুরস্কার', cashback: 'ক্যাশব্যাক' };
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const sumK = (kinds, from = 0) => tx.filter((x) => kinds.includes(x.kind) && x.at >= from).reduce((a, x) => a + Math.abs(x.amount), 0);
  let txFilter = 'recharge';
  v.innerHTML = `
    <div class="kpis">
      <div class="kpi"><b>${fmtTk(sumK(['recharge'], monthStart))}</b><span>এই মাসে রিচার্জ</span></div>
      <div class="kpi"><b>${fmtTk(sumK(['plan', 'join'], monthStart))}</b><span>এই মাসে বিক্রি</span></div>
      <div class="kpi"><b>${fmtTk(sumK(['recharge']))}</b><span>মোট রিচার্জ</span></div>
      <div class="kpi"><b>${fmtTk(sumK(['reward']))}</b><span>মোট পুরস্কার দেওয়া</span></div>
      <div class="kpi"><b>${toBn(Object.values(wallets).filter((w) => w.planUntil > now).length)}</b><span>চালু সাবস্ক্রিপশন</span></div>
      <div class="kpi"><b>${fmtTk(Object.values(wallets).reduce((a, w) => a + w.balance, 0))}</b><span>ওয়ালেটে জমা</span></div>
    </div>
    <div class="card" ${open.length ? '' : 'hidden'}><h2>${ic('card')} পেমেন্ট চেক দরকার (${toBn(open.length)})</h2><p class="muted small">গেটওয়ে যে পেমেন্ট সন্দেহজনক বলেছে সেগুলো এখানে আসে। SSLCommerz প্যানেলে লেনদেন নম্বর মিলিয়ে তারপর অনুমোদন দিন।</p>
      ${open.length ? open.map((t) => `<div class="txrow"><span><b>${esc(t.name || '—')}</b> · ${esc(t.phone || '')}<br><span class="small">${fmtTk(t.amount)} · ${esc(t.way || '')} · ${t.from ? `প্রেরক ${esc(t.from)} · ` : ''}লেনদেন নম্বর <span class="code">${esc(t.trx || '')}</span> · ${fmtDT(t.at)}</span></span>
        <span class="row"><button class="btn small ok" data-tok="${esc(t.id)}">${ic('check')} যোগ করুন</button><button class="btn small ghost" data-tno="${esc(t.id)}">বাতিল</button></span></div>`).join('') : '<p class="muted">কোনো রিকোয়েস্ট নেই।</p>'}</div>
    <div class="card"><h2>${ic('plus')} কাউকে রিচার্জ / পুরস্কার দিন</h2>
      <div class="form-row"><label class="field"><span>ছাত্র খুঁজুন (নাম/মোবাইল/ইমেইল)</span><input id="rq" placeholder="🔍"></label>
        <label class="field"><span>বাছাই করা ছাত্র</span><select id="ru"><option value="">— আগে খুঁজুন —</option></select></label></div>
      <div class="form-row"><label class="field"><span>পরিমাণ (টাকা) — কেটে নিতে মাইনাস দিন</span><input id="ra" type="number"></label>
        <label class="field"><span>ধরন</span><select id="rk"><option value="recharge">রিচার্জ</option><option value="reward">পুরস্কার</option><option value="refund">ফেরত</option><option value="adjust">সংশোধন</option></select></label></div>
      <label class="field"><span>নোট (ইতিহাসে থাকবে)</span><input id="rn" placeholder="যেমন: 'বিশেষ পরীক্ষায় ১ম'"></label>
      <div id="rinfo" class="muted small"></div>
      <div class="row-end"><button class="btn" id="rgo">সম্পন্ন করুন</button></div></div>
    <div class="card"><div class="row-between"><h2>${ic('file')} ট্রানজেকশন ও রিচার্জ হিস্টরি</h2><button class="btn ghost small" id="csv">${ic('download')} CSV</button></div>
      <div class="metric-tabs">${[['recharge', 'রিচার্জ'], ['reward', 'পুরস্কার'], ['plan', 'সাবস্ক্রিপশন'], ['join', 'ক্যাম্পেইন'], ['all', 'সব']].map(([kk, nm]) => `<button data-tf="${kk}" class="${kk === txFilter ? 'on' : ''}">${nm}</button>`).join('')}</div>
      <div id="txl"></div></div>
    <div class="card"><h2>${ic('tag')} দাম ও ফ্রি অধ্যায়</h2>
      <label class="check"><input type="checkbox" id="pw" ${paywallOn(cfg) ? 'checked' : ''}> পেমেন্ট চালু (বন্ধ করলে সব অধ্যায় সবার জন্য ফ্রি)</label>
      <div class="form-row"><label class="field"><span>SSC বোর্ড পরীক্ষার তারিখ (পড়ার প্ল্যানের জন্য)</span><input id="pdSsc" type="date" value="${esc((cfg.boardDates || {}).ssc || '')}"></label><label class="field"><span>HSC বোর্ড পরীক্ষার তারিখ</span><input id="pdHsc" type="date" value="${esc((cfg.boardDates || {}).hsc || '')}"></label></div>
      <p class="small muted" style="margin:-4px 0 10px">যে ছাত্র নিজের পরীক্ষার তারিখ দেয়নি, তার রোজকার পড়ার প্ল্যান এই তারিখ ধরে বানানো হয়।</p>
      <div class="form-row"><label class="field"><span>একজন ছাত্র দিনে কতটা নতুন অধ্যায় খুলতে পারবে</span><input id="pcap" type="number" min="20" max="500" value="${cfg.chapterDayLimit ?? 60}"></label></div>
      <p class="muted small" style="margin:-4px 0 10px">প্রশ্ন ব্যাংক কপি করা ঠেকাতে। আগে খোলা অধ্যায় যতবার খুশি পড়া যায়; সীমা শুধু নতুন অধ্যায়ে। পুরো বইয়ের পরীক্ষা বা মক টেস্টে একসাথে ২০–২৫টা অধ্যায় খোলে, তাই ৪০-এর কম না রাখাই ভালো।</p>
      <div class="form-row"><label class="field"><span>ফ্রি অধ্যায় কয়টি</span><input id="pfree" type="number" min="0" value="${freeLimit(cfg)}"></label>
        <label class="field"><span>মাসিক দাম (৳)</span><input id="pm" type="number" min="0" value="${ps[0].price}"></label></div>
      <div class="form-row"><label class="field"><span>বাৎসরিক দাম (৳) — খালি রাখলে মাসিক × ৬</span><input id="py" type="number" min="0" value="${(cfg.prices || {}).yearly || ''}" placeholder="${ps[0].price * 6}"></label>
        <span></span></div>
      <div class="row-end"><button class="btn" id="psave">সেভ</button></div></div>
    <div id="sslSlot"></div><div id="smsSlot"></div>`;
  import('./admin-sms.js').then((m) => m.smsCard($('#smsSlot'), S())).catch(() => {});
  import('./admin-pay.js').then((m) => m.payCard($('#sslSlot'), S())).catch(() => {});
  // pending top-ups
  // one request = one credit; the TrxID is the key, so the same payment can never be added twice
  const lockRow = (id) => $$(`[data-tok="${id}"], [data-tno="${id}"]`, v).forEach((x) => { x.disabled = true; });
  $$('[data-tok]', v).forEach((b) => b.onclick = once(b, async () => {
    const t = tops.find((x) => x.id === b.dataset.tok);
    lockRow(t.id);
    // also older entries, written before the TrxID became the key (their note ends with the TrxID)
    const k = trxKey(t.trx);
    const sameTrx = k && tx.find((x) => x.id === 'topup_' + k || (x.kind === 'recharge' && x.amount > 0 && trxKey(x.note).endsWith(k)));
    if (sameTrx) { toast(`এই লেনদেন নম্বর (${t.trx}) দিয়ে ${fmtDT(sameTrx.at)}-এ আগেই টাকা যোগ হয়েছে। দরকার হলে রিকোয়েস্টটি বাতিল করুন।`, 'bad'); renderMoney(v); return; }
    if (!(await confirmBox(`${esc(t.name)}-এর ওয়ালেটে ${fmtTk(t.amount)} যোগ হবে। লেনদেন নম্বর <b>${esc(t.trx)}</b> মিলিয়েছেন?`, 'হ্যাঁ, যোগ করুন'))) { renderMoney(v); return; }
    try {
      await S().credit(t.uid, t.amount, 'recharge', `${t.way} ${t.trx}`, C.adminName(), {
        txId: 'topup_' + (trxKey(t.trx) || t.id), mark: { col: 'topups', id: t.id, open: true, patch: { status: 'done', by: C.adminName() } },
      });
        await rechargeBonus(t);
      toast('যোগ হয়েছে', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
    renderMoney(v);
  }));
  $$('[data-tno]', v).forEach((b) => b.onclick = once(b, async () => {
    const note = prompt('বাতিলের কারণ (ছাত্র দেখবে):', 'পেমেন্ট পাওয়া যায়নি');
    if (note === null) return;
    lockRow(b.dataset.tno);
    await S().updateTopup(b.dataset.tno, { status: 'rejected', note, by: C.adminName() });
    renderMoney(v);
  }));
  // manual recharge
  $('#rq').oninput = () => {
    const q = $('#rq').value.trim().toLowerCase();
    const hits = q.length < 2 ? [] : list.filter((u) => (u.name || '').toLowerCase().includes(q) || (u.phone || '').includes(q) || (u.email || '').toLowerCase().includes(q)).slice(0, 30);
    $('#ru').innerHTML = hits.length ? hits.map((u) => `<option value="${esc(u.uid)}">${esc(u.name || '—')} · ${esc(u.phone || u.email || '')} · ${fmtTk((wallets[u.uid] || {}).balance || 0)}</option>`).join('') : '<option value="">— কাউকে পাওয়া যায়নি —</option>';
    $('#ru').onchange();
  };
  $('#ru').onchange = () => { const w = wallets[$('#ru').value]; $('#rinfo').textContent = $('#ru').value ? `বর্তমান ব্যালেন্স: ৳${toBn((w || {}).balance || 0)}${w && w.planUntil > now ? ` · প্ল্যান ${fmtDate(w.planUntil)} পর্যন্ত` : ''}` : ''; };
  // this form's one-time id: a double tap or a retry of the same entry can't add money twice
  const formId = 'man_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  $('#rgo').onclick = once($('#rgo'), async () => {
    const uid = $('#ru').value;
    const amt = Math.round(+$('#ra').value);
    if (!uid) return toast('ছাত্র বাছাই করুন', 'bad');
    if (!amt) return toast('পরিমাণ লিখুন', 'bad');
    const u = byUid.get(uid) || {};
    if (!(await confirmBox(`${esc(u.name || '')}-এর ওয়ালেটে ${amt > 0 ? 'যোগ' : 'কাটা'} হবে ${fmtTk(Math.abs(amt))}। নিশ্চিত?`, 'হ্যাঁ'))) return;
    try { await S().credit(uid, amt, $('#rk').value, $('#rn').value.trim(), C.adminName(), { txId: formId }); toast('সম্পন্ন হয়েছে', 'ok'); renderMoney(v); }
    catch (e) { toast(e.message, 'bad'); }
  });
  // history
  const rows = () => tx.filter((x) => txFilter === 'all' || x.kind === txFilter);
  const drawTx = () => {
    const r = rows();
    $('#txl').innerHTML = r.length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>সময়</th><th>ছাত্র</th><th>ধরন</th><th>পরিমাণ</th><th>পরে ব্যালেন্স</th><th>নোট</th><th>কে করেছেন</th></tr></thead><tbody>
      ${r.slice(0, 300).map((x) => { const u = byUid.get(x.uid) || {}; return `<tr><td>${fmtDT(x.at)}</td><td>${esc(u.name || '—')}<br><span class="small muted">${esc(u.phone || '')}</span></td><td>${esc(kindName[x.kind] || x.kind)}</td>
        <td class="amt ${x.amount >= 0 ? 'in' : 'out'}">${x.amount >= 0 ? '+' : '−'}${fmtTk(Math.abs(x.amount))}</td><td>${x.balance != null ? fmtTk(x.balance) : ''}</td><td>${esc(x.note || '')}</td><td>${esc(x.by || (x.amount < 0 ? 'ছাত্র নিজে' : ''))}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">কিছু নেই।</p>';
  };
  drawTx();
  $$('[data-tf]', v).forEach((b) => b.onclick = () => { txFilter = b.dataset.tf; $$('[data-tf]', v).forEach((x) => x.classList.toggle('on', x === b)); drawTx(); });
  $('#csv').onclick = () => {
    const lines = [['time', 'name', 'phone', 'kind', 'amount', 'balance', 'note', 'by']].concat(rows().map((x) => { const u = byUid.get(x.uid) || {}; return [new Date(x.at).toISOString(), u.name || '', u.phone || '', x.kind, x.amount, x.balance ?? '', x.note || '', x.by || '']; }));
    download('orbit-transactions.csv', lines.map((l) => l.map(csvCell).join(',')).join('\n'));
  };
  $('#psave').onclick = async () => {
    const monthly = Math.round(+$('#pm').value) || 500;
    const yearly = Math.round(+$('#py').value) || 0;
    await S().saveAppSettings({ paywall: $('#pw').checked, freeChapters: Math.max(0, Math.round(+$('#pfree').value)), chapterDayLimit: Math.max(20, Math.min(500, Math.round(+$('#pcap').value) || 60)), prices: { monthly, yearly }, boardDates: { ssc: $('#pdSsc').value || '', hsc: $('#pdHsc').value || '' } });
    toast('সেভ হয়েছে', 'ok');
  };
}
const csvCell = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
function download(name, text, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// =====================================================================
// 📣 Sharing a message with students: WhatsApp, email, SMS, in-app
// =====================================================================
export async function shareModal(title, text, { level = '', ver = '' } = {}) {
  let list = [];
  try { list = await students(); } catch (e) { return toast('ছাত্রদের লিস্ট আনা যায়নি', 'bad'); }
  const md = modal(`<h2>${ic('megaphone')} সবাইকে পাঠান</h2>
    <label class="field"><span>মেসেজ</span><textarea id="shT" rows="5">${esc(text)}</textarea></label>
    <div class="form-row"><label class="field"><span>কাদের</span><select id="shL"><option value="">সব ছাত্র</option><option value="ssc" ${level === 'ssc' ? 'selected' : ''}>শুধু SSC</option><option value="hsc" ${level === 'hsc' ? 'selected' : ''}>শুধু HSC</option></select></label>
      <label class="field"><span>ভার্সন</span><select id="shV"><option value="">সব</option><option value="bn" ${ver === 'bn' ? 'selected' : ''}>বাংলা</option><option value="en" ${ver === 'en' ? 'selected' : ''}>English</option></select></label></div>
    <p class="muted small" id="shN"></p>
    <div class="share-row">
      <button class="btn" id="shApp">${ic('megaphone')} অ্যাপে ঘোষণা দিন</button>
      <button class="btn ghost" id="shCopy">${ic('copy')} মেসেজ কপি (WhatsApp গ্রুপ/ব্রডকাস্টে দিতে)</button>
      <button class="btn ghost" id="shWa">${ic('chat')} WhatsApp — একজন একজন করে</button>
      <button class="btn ghost" id="shMail">${ic('mail')} ইমেইল (BCC)</button>
      <button class="btn ghost" id="shSms">${ic('phone')} SMS লিস্ট (CSV)</button></div>
    <div id="shOut" style="margin-top:12px"></div>
    <p class="muted small" style="margin-top:10px">একসাথে হাজারো জনকে স্বয়ংক্রিয়ভাবে SMS/WhatsApp পাঠাতে পেইড SMS গেটওয়ে বা WhatsApp Business API লাগে। CSV ফাইলটা যেকোনো বাংলাদেশি SMS গেটওয়েতে আপলোড করা যায়।</p>`, { wide: true });
  const pick = () => list.filter((u) => (!$('#shL', md.el).value || u.level === $('#shL', md.el).value) && (!$('#shV', md.el).value || (u.ver || 'bn') === $('#shV', md.el).value));
  const msg = () => $('#shT', md.el).value;
  const count = () => { const p = pick(); $('#shN', md.el).textContent = `${toBn(p.length)} জন ছাত্র · WhatsApp নম্বর আছে ${toBn(p.filter((u) => u.whatsapp || u.phone).length)} জনের · ইমেইল ${toBn(p.filter((u) => u.email).length)} জনের`; };
  $('#shL', md.el).onchange = count;
  $('#shV', md.el).onchange = count;
  count();
  const out = $('#shOut', md.el);
  $('#shApp', md.el).onclick = async () => { await S().postNews({ title, body: msg(), level: $('#shL', md.el).value }); toast('অ্যাপে ঘোষণা দেওয়া হয়েছে', 'ok'); };
  $('#shCopy', md.el).onclick = () => { navigator.clipboard.writeText(msg()); toast('কপি হয়েছে', 'ok'); };
  $('#shWa', md.el).onclick = () => {
    const p = pick().filter((u) => u.whatsapp || u.phone);
    let i = 0;
    const step = () => {
      if (i >= p.length) { out.innerHTML = `<p class="ok-text">${ic('check')} সবাইকে পাঠানো শেষ</p>`; return; }
      const u = p[i];
      const link = `https://wa.me/88${u.whatsapp || u.phone}?text=${encodeURIComponent(msg().replace(/\{নাম\}/g, u.name || ''))}`;
      out.innerHTML = `<div class="txrow"><span>${toBn(i + 1)}/${toBn(p.length)} · <b>${esc(u.name || '—')}</b> · ${esc(u.whatsapp || u.phone)}</span>
        <span class="row"><a class="btn ok small" id="waOpen" href="${esc(link)}" target="_blank" rel="noopener">WhatsApp খুলুন</a><button class="btn ghost small" id="waNext">পরের জন →</button></span></div>
        <p class="muted small">মেসেজে {নাম} লিখলে প্রত্যেকের নাম বসে যাবে।</p>`;
      $('#waOpen', out).onclick = () => setTimeout(() => { i++; step(); }, 300);
      $('#waNext', out).onclick = () => { i++; step(); };
    };
    step();
  };
  $('#shMail', md.el).onclick = () => {
    const em = pick().map((u) => u.email).filter(Boolean);
    const batches = [];
    for (let i = 0; i < em.length; i += 40) batches.push(em.slice(i, i + 40));
    out.innerHTML = batches.length ? `<p class="small">প্রতিটা বোতাম আপনার ইমেইল অ্যাপে ৪০ জনকে BCC করে একটা মেইল খুলবে:</p><div class="share-row">${batches.map((b, i) => `<a class="btn ghost small" href="mailto:?bcc=${encodeURIComponent(b.join(','))}&subject=${encodeURIComponent(title)}&body=${encodeURIComponent(msg())}">ব্যাচ ${toBn(i + 1)} (${toBn(b.length)})</a>`).join('')}</div>` : '<p class="muted">কারও ইমেইল নেই</p>';
  };
  $('#shSms', md.el).onclick = () => {
    const p = pick().filter((u) => u.phone);
    download('orbit-sms.csv', [['name', 'number', 'message']].concat(p.map((u) => [u.name || '', '88' + u.phone, msg().replace(/\{নাম\}/g, u.name || '')])).map((l) => l.map(csvCell).join(',')).join('\n'));
    const nums = p.map((u) => u.phone);
    const batches = [];
    for (let i = 0; i < nums.length; i += 25) batches.push(nums.slice(i, i + 25));
    out.innerHTML = `<p class="small">CSV নামানো হয়েছে। ফোন থেকে সরাসরি পাঠাতে (২৫ জন করে):</p><div class="share-row">${batches.map((b, i) => `<a class="btn ghost small" href="sms:${b.join(',')}?body=${encodeURIComponent(msg())}">ব্যাচ ${toBn(i + 1)}</a>`).join('')}</div>`;
  };
}

// =====================================================================
// 🎯 Campaigns, prize claims, announcements
// =====================================================================
let campSub = 'list';
export async function renderCampaigns(v) {
  v.innerHTML = `<div class="tabs"><button data-cs="list">${ic('target')} ক্যাম্পেইন</button><button data-cs="claims">${ic('gift')} পুরস্কারের দাবি</button><button data-cs="news">${ic('megaphone')} ঘোষণা</button></div><div id="cv"></div>`;
  $$('[data-cs]', v).forEach((b) => { b.classList.toggle('on', b.dataset.cs === campSub); b.onclick = () => { campSub = b.dataset.cs; renderCampaigns(v); }; });
  const cv = $('#cv', v);
  if (campSub === 'claims') return renderClaims(cv);
  if (campSub === 'news') return renderNews(cv);
  cv.innerHTML = '<div class="spinner"></div>';
  let list = [];
  try { list = await S().listEvents(true); } catch (e) { cv.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const t = Date.now();
  const phName = { soon: 'শিগগির', upcoming: 'আসছে', live: 'চলছে', over: 'শেষ' };
  cv.innerHTML = `<div class="row-between" style="margin:0 2px 12px"><p class="muted small" style="flex:1;min-width:220px">বিশেষ পরীক্ষা, চ্যালেঞ্জ বা ঘোষণা/অফার। পাবলিশ করলে ছাত্রদের হোমে ব্যানার দেখাবে।</p><button class="btn" id="newEv">${ic('plus')} নতুন ক্যাম্পেইন</button></div>
    ${list.length ? list.slice().reverse().map((e) => { const ph = phase(e, t); const k = KINDS[e.kind] || KINDS.exam; return `<div class="card">
      <div class="row-between"><div><b>${k.icon} ${esc(e.title)}</b> <span class="chip ${ph === 'live' ? 'ok' : ph === 'over' ? '' : 'warn'}">${phName[ph]}</span> ${e.published ? '<span class="chip ok">পাবলিশড</span>' : '<span class="chip">ড্রাফট</span>'}
        <br><span class="small muted">${esc(k.name)} · ${e.level ? levelName(e.level) : 'সব লেভেল'} · ${fmtDT(e.startAt)} → ${fmtDT(e.endAt)} · ফি ${fmtTk(e.fee || 0)}${e.kind === 'exam' ? ` · প্রশ্ন ${toBn(e.qCount || 0)}` : ''}${e.awarded ? ' · 🎁 পুরস্কার দেওয়া হয়েছে' : ''}</span></div></div>
      <div class="share-row" style="margin-top:8px">
        <button class="btn small ghost" data-ed="${esc(e.id)}">${ic('edit')} এডিট</button>
        <button class="btn small ghost" data-pub="${esc(e.id)}">${e.published ? 'পাবলিশ বন্ধ' : 'পাবলিশ করুন'}</button>
        ${e.kind === 'exam' ? `<button class="btn small ghost" data-up="${esc(e.id)}">${ic('upload')} প্রশ্নের Word</button><button class="btn small ghost" data-res="${esc(e.id)}">${ic('trophy')} ফল ও পুরস্কার</button>` : ''}
        <button class="btn small ghost" data-sh="${esc(e.id)}">${ic('megaphone')} শেয়ার</button>
        <button class="btn small bad" data-del="${esc(e.id)}">মুছুন</button></div></div>`; }).join('') : '<div class="card empty-state">এখনো কোনো ক্যাম্পেইন নেই।</div>'}`;
  const byId = (id) => list.find((x) => x.id === id);
  $('#newEv', cv).onclick = () => editEvent(null, () => renderCampaigns(v));
  $$('[data-ed]', cv).forEach((b) => b.onclick = () => editEvent(byId(b.dataset.ed), () => renderCampaigns(v)));
  $$('[data-pub]', cv).forEach((b) => b.onclick = async () => {
    const e = byId(b.dataset.pub);
    if (!e.published && e.kind === 'exam' && !e.qCount) return toast('আগে প্রশ্নের Word আপলোড করুন', 'bad');
    await S().saveEvent(e.id, { published: !e.published });
    renderCampaigns(v);
  });
  $$('[data-up]', cv).forEach((b) => b.onclick = () => uploadEventWord(byId(b.dataset.up), () => renderCampaigns(v)));
  $$('[data-res]', cv).forEach((b) => b.onclick = () => eventResults(byId(b.dataset.res), () => renderCampaigns(v)));
  $$('[data-sh]', cv).forEach((b) => b.onclick = () => {
    const e = byId(b.dataset.sh);
    const k = KINDS[e.kind] || KINDS.exam;
    const lines = [`${k.icon} ${e.title}`, e.kind !== 'notice' ? `📅 ${fmtDT(e.startAt)} থেকে ${fmtDT(e.endAt)}` : '', e.desc || '', e.gift ? `গিফট: ${e.gift}` : '', e.prizes && e.prizes.length ? `পুরস্কার: ${e.prizes.map((p, i) => `${toBn(i + 1)}ম ৳${toBn(p)}`).join(', ')}` : '', e.fee ? `ফি: ৳${toBn(e.fee)}` : 'অংশগ্রহণ ফ্রি', (e.winners || []).length ? `বিজয়ী: ${e.winners.map((w) => `${w.name}${w.prize ? ` (৳${toBn(w.prize)})` : ''}`).join(', ')}` : '', `Orbit Academy অ্যাপে অংশ নাও: ${location.origin}${location.pathname.replace(/admin\.html$/, '')}#/ev/${e.id}`];
    shareModal(e.title, lines.filter(Boolean).join('\n'), { level: e.level, ver: e.ver });
  });
  $$('[data-del]', cv).forEach((b) => b.onclick = async () => {
    const e = byId(b.dataset.del);
    if (!(await typeDelete(`ক্যাম্পেইন: ${esc(e.title)}`, 'এর প্রশ্নও মুছবে। ছাত্রদের রেজাল্ট থেকে যাবে।'))) return;
    let questions = [];
    try { questions = e.qCount ? await S().getEventQuestions(e.id) : []; } catch { /* keep the campaign itself at least */ }
    if (!(await toBin('event', e.title, { event: e, questions }))) return;
    await S().deleteEvent(e.id);
    toast('রিসাইকেল বিনে রাখা হয়েছে', 'ok');
    renderCampaigns(v);
  });
}

function chapterPicker(sel, level, ver, track) {
  const lv = C.cur.levels[level];
  if (!lv) return '';
  const tr = track || 'board';
  return lv.subjects.map((s) => {
    const chaps = s.chapters.map((c) => ({ c, key: bankKey(chapterKey(level, s.id, c.id), tr, ver) })).filter((x) => (C.metas[x.key] || {}).count);
    if (!chaps.length) return '';
    return `<details ${chaps.some((x) => sel.includes(x.key)) ? 'open' : ''}><summary>${esc(s.name)} <span class="muted small">(${toBn(chaps.length)})</span></summary>
      ${chaps.map((x) => `<label class="check" style="margin:2px 0 2px 14px"><input type="checkbox" data-ck="${esc(x.key)}" ${sel.includes(x.key) ? 'checked' : ''}> ${esc(x.c.name)}</label>`).join('')}</details>`;
  }).join('') || '<p class="muted small">এই লেভেল/ভার্সন/স্ট্যান্ডার্ডে কোনো অধ্যায়ে প্রশ্ন নেই।</p>';
}

function editEvent(e, done) {
  const now = Date.now();
  const ev = e ? { ...e } : { kind: 'exam', title: '', desc: '', level: 'ssc', ver: 'bn', group: 'all', track: 'board', startAt: now + 7 * DAY, endAt: now + 7 * DAY + 2 * 3600000, fee: 0, gift: '', prizes: [], minutes: 25, count: 25, elig: { chapters: [], minScore: 23, withinDays: 60 }, goal: 300, reward: 0, published: false, liveBoard: false };
  ev.elig = { chapters: [], ...(ev.elig || {}) };
  const md = modal('<div id="evf"></div>', { wide: true });
  const box = $('#evf', md.el);
  const draw = () => {
    const isExam = ev.kind === 'exam';
    const isCh = ['practice', 'streak', 'mastery'].includes(ev.kind);
    const tracks = tracksFor(ev.level);
    box.innerHTML = `<h2>${e ? 'ক্যাম্পেইন এডিট' : 'নতুন ক্যাম্পেইন'}</h2>
      <div class="choose" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin:8px 0">${Object.values(KINDS).map((k) => `<button data-kind="${k.id}" class="${ev.kind === k.id ? 'on' : ''}"><span class="t">${k.icon} ${k.name}</span><span class="d">${k.hint}</span></button>`).join('')}</div>
      <label class="field"><span>শিরোনাম</span><input id="fT" value="${esc(ev.title)}" placeholder="যেমন: পদার্থবিজ্ঞান ১–৫ অধ্যায় বিশেষ পরীক্ষা"></label>
      <label class="field"><span>বিস্তারিত (ঐচ্ছিক)</span><textarea id="fD" rows="3">${esc(ev.desc || '')}</textarea></label>
      <div class="form-row"><label class="field"><span>লেভেল</span><select id="fL"><option value="">সব</option>${Object.entries(C.cur.levels).map(([k2, l]) => `<option value="${k2}" ${ev.level === k2 ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
        <label class="field"><span>ভার্সন</span><select id="fV"><option value="">সব</option>${Object.values(VERSIONS).map((x) => `<option value="${x.id}" ${ev.ver === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
      <div class="form-row"><label class="field"><span>বিভাগ</span><select id="fG"><option value="all">সব বিভাগ</option>${Object.entries(GROUPS).map(([g, n]) => `<option value="${g}" ${ev.group === g ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <label class="field"><span>স্ট্যান্ডার্ড (অধ্যায় বাছাইয়ের জন্য)</span><select id="fTr">${tracks.map((t) => `<option value="${t.id}" ${ev.track === t.id ? 'selected' : ''}>${esc(t.short)}</option>`).join('')}</select></label></div>
      <div class="form-row"><label class="field"><span>${ev.kind === 'notice' ? 'দেখানো শুরু' : 'শুরু'}</span><input id="fS" type="datetime-local" value="${toLocalInput(ev.startAt)}"></label>
        <label class="field"><span>${ev.kind === 'notice' ? 'দেখানো শেষ' : 'শেষ'}</span><input id="fE" type="datetime-local" value="${toLocalInput(ev.endAt)}"></label></div>
      ${ev.kind !== 'notice' ? `<div class="form-row"><label class="field"><span>অংশগ্রহণ ফি (৳, ওয়ালেট থেকে) — ০ = ফ্রি</span><input id="fF" type="number" min="0" value="${ev.fee || 0}"></label>
        <label class="field"><span>গিফটের বর্ণনা</span><input id="fGi" value="${esc(ev.gift || '')}" placeholder="যেমন: সেরা ১০ জন পাবে বই ও সার্টিফিকেট"></label></div>` : `<label class="field"><span>লিংক (ঐচ্ছিক)</span><input id="fLk" value="${esc(ev.link || '')}"></label>`}
      ${isExam ? `<div class="form-row"><label class="field"><span>প্রশ্ন সংখ্যা (Word-এর চেয়ে কম হলে এলোমেলোভাবে বাছাই)</span><input id="fC" type="number" min="1" value="${ev.count || 25}"></label>
        <label class="field"><span>সময় (মিনিট)</span><input id="fM" type="number" min="1" value="${ev.minutes || 25}"></label></div>
        <label class="field"><span>নগদ পুরস্কার (৳) — ১ম, ২য়, ৩য়… কমা দিয়ে</span><input id="fP" value="${(ev.prizes || []).join(', ')}" placeholder="৫০০, ৩০০, ২০০"></label>
        <label class="check"><input type="checkbox" id="fLB" ${ev.liveBoard ? 'checked' : ''}> পরীক্ষা চলার সময়েও মেধালিস্ট দেখাবে</label>
        <h3 style="margin-top:10px">${ic('checkCircle')} যোগ্যতা</h3>
        <div class="form-row"><label class="field"><span>প্রতি অধ্যায়ের মডেল টেস্টে কমপক্ষে (০ = শর্ত নেই)</span><input id="fMin" type="number" min="0" value="${ev.elig.minScore || 0}"></label>
          <label class="field"><span>গত কত দিনের মধ্যে (০ = যেকোনো সময়)</span><input id="fW" type="number" min="0" value="${ev.elig.withinDays || 0}"></label></div>` : ''}
      ${isCh ? `<div class="form-row"><label class="field"><span>লক্ষ্য (${ev.kind === 'practice' ? 'কয়টি উত্তর' : ev.kind === 'streak' ? 'টানা কত দিন' : 'কয়টি অধ্যায় পাস'})</span><input id="fGo" type="number" min="1" value="${ev.goal || 1}"></label>
        <label class="field"><span>পূরণ করলে ওয়ালেটে পুরস্কার (৳)</span><input id="fR" type="number" min="0" value="${ev.reward || 0}"></label></div>
        ${ev.kind === 'mastery' ? `<label class="field"><span>পাস ধরা হবে কত নম্বরে (০ = স্ট্যান্ডার্ডের পাস)</span><input id="fPs" type="number" min="0" value="${ev.passScore || 0}"></label>` : ''}` : ''}
      ${isExam || ev.kind === 'mastery' ? `<h4>${isExam ? 'সিলেবাস/যোগ্যতার অধ্যায়' : 'কোন অধ্যায়গুলো (খালি = যেকোনো)'}</h4><div id="chk" style="max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:8px">${chapterPicker(ev.elig.chapters, ev.level || 'ssc', ev.ver || 'bn', ev.track)}</div>` : ''}
      <div class="row-end" style="margin-top:12px"><button class="btn ghost" id="fX">বাতিল</button><button class="btn" id="fOk">সেভ</button></div>`;
    const read = () => {
      ev.title = $('#fT', box).value.trim();
      ev.desc = $('#fD', box).value.trim();
      ev.level = $('#fL', box).value;
      ev.ver = $('#fV', box).value;
      ev.group = $('#fG', box).value;
      ev.track = $('#fTr', box).value;
      ev.startAt = fromLocalInput($('#fS', box).value);
      ev.endAt = fromLocalInput($('#fE', box).value);
      if ($('#fF', box)) ev.fee = Math.max(0, Math.round(+$('#fF', box).value));
      if ($('#fGi', box)) ev.gift = $('#fGi', box).value.trim();
      if ($('#fLk', box)) ev.link = $('#fLk', box).value.trim();
      if ($('#fC', box)) ev.count = Math.max(1, Math.round(+$('#fC', box).value));
      if ($('#fM', box)) ev.minutes = Math.max(1, Math.round(+$('#fM', box).value));
      if ($('#fP', box)) ev.prizes = $('#fP', box).value.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).split(/[,،\s]+/).map(Number).filter((x) => x > 0);
      if ($('#fLB', box)) ev.liveBoard = $('#fLB', box).checked;
      if ($('#fMin', box)) ev.elig.minScore = Math.max(0, Math.round(+$('#fMin', box).value));
      if ($('#fW', box)) ev.elig.withinDays = Math.max(0, Math.round(+$('#fW', box).value));
      if ($('#fGo', box)) ev.goal = Math.max(1, Math.round(+$('#fGo', box).value));
      if ($('#fR', box)) ev.reward = Math.max(0, Math.round(+$('#fR', box).value));
      if ($('#fPs', box)) ev.passScore = Math.max(0, Math.round(+$('#fPs', box).value));
      if ($('#chk', box)) ev.elig.chapters = $$('[data-ck]', box).filter((x) => x.checked).map((x) => x.dataset.ck);
    };
    $$('[data-kind]', box).forEach((b) => b.onclick = () => { read(); ev.kind = b.dataset.kind; draw(); });
    ['#fL', '#fV', '#fTr'].forEach((s) => { $(s, box).onchange = () => { read(); if (s !== '#fTr') ev.elig.chapters = []; draw(); }; });
    $('#fX', box).onclick = () => md.close();
    $('#fOk', box).onclick = async () => {
      read();
      if (!ev.title) return toast('শিরোনাম দিন', 'bad');
      if (!ev.startAt || !ev.endAt || ev.endAt <= ev.startAt) return toast('শুরু ও শেষের সময় ঠিক করুন', 'bad');
      if (ev.kind === 'exam' && ev.elig.minScore && !ev.elig.chapters.length) return toast('যোগ্যতার নম্বর দিলে অধ্যায়ও বাছাই করুন', 'bad');
      const { id, ...data } = ev;
      try { await S().saveEvent(e ? e.id : null, data); toast('সেভ হয়েছে', 'ok'); md.close(); done(); }
      catch (er) { toast(er.message, 'bad'); }
    };
  };
  draw();
}

function uploadEventWord(e, done) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.docx';
  inp.onchange = async () => {
    const f = inp.files[0];
    if (!f) return;
    const md = modal('<h2>প্রশ্ন পড়া হচ্ছে…</h2><div class="spinner"></div>');
    let res;
    try { res = await parseDocx(await f.arrayBuffer()); } catch (er) { md.close(); return toast('Word পড়া যায়নি: ' + er.message, 'bad'); }
    md.close();
    const qs = res.questions;
    const noImg = qs.filter((q) => [q.stim, q.stem, ...(q.opts || []), q.expl].join('').includes(MISSING_IMG)).length;
    const noAns = qs.filter((q) => q.ans < 0).length;
    const m2 = modal(`<h2>${esc(f.name)}</h2>
      <p><b>${toBn(qs.length)}টি</b> MCQ পাওয়া গেছে${(res.warnings || []).length ? ` · ${toBn(res.warnings.length)}টি সতর্কতা` : ''}.</p>
      ${noAns ? `<p class="bad-text">${ic('alert')} ${toBn(noAns)}টি প্রশ্নের উত্তর পাওয়া যায়নি — Word ঠিক করে আবার দিন।</p>` : ''}
      ${noImg ? `<p class="bad-text">${ic('alert')} ${toBn(noImg)}টি প্রশ্নের ছবি দেখানো যাচ্ছে না (EMF/WMF)। ছবিগুলো PNG/JPG করে Word-এ বসিয়ে আবার দিন।</p>` : ''}
      ${(res.warnings || []).slice(0, 8).map((w) => `<p class="small muted">• ${esc(w.no ? toBn(w.no) + ' নং: ' : '')}${esc(w.msg)}</p>`).join('')}
      <div style="max-height:45vh;overflow:auto;margin:10px 0">${qs.slice(0, 5).map((q, i) => questionHtml(q, { number: i + 1, reveal: true })).join('')}${qs.length > 5 ? `<p class="muted">… আরও ${toBn(qs.length - 5)}টি</p>` : ''}</div>
      <div class="row-end"><button class="btn ghost" id="uX">বাতিল</button><button class="btn" id="uOk" ${!qs.length || noAns || noImg ? 'disabled' : ''}>সেভ</button></div>`, { wide: true });
    $('#uX', m2.el).onclick = () => m2.close();
    $('#uOk', m2.el).onclick = async () => {
      try { await S().saveEventQuestions(e.id, qs.map((q) => ({ ...q, lang: e.ver === 'en' ? 'en' : q.lang }))); toast('প্রশ্ন সেভ হয়েছে', 'ok'); m2.close(); done(); }
      catch (er) { toast(er.message, 'bad'); }
    };
  };
  inp.click();
}

async function eventResults(e, done) {
  let res = [];
  try {
    const ph = new Map((await students()).map((u) => [u.uid, u.phone || '']));
    res = rankResults(await S().eventResults(e.id)).map((r) => ({ ...r, phone: ph.get(r.uid) || '' }));
  } catch (er) { return toast('ফল আনা যায়নি: ' + er.message, 'bad'); }
  const prizes = e.prizes || [];
  const avg = res.length ? res.reduce((a, r) => a + r.score, 0) / res.length : 0;
  const md = modal(`<h2>${ic('trophy')} ${esc(e.title)}</h2>
    <p class="muted">${toBn(res.length)} জন অংশ নিয়েছে · গড় ${toBn(avg.toFixed(1))} · সর্বোচ্চ ${toBn(res[0] ? res[0].score : 0)}</p>
    ${res.length ? `<p class="small">নগদ পুরস্কার ওয়ালেটে যোগ হবে, আর গিফটের লেখা মেধালিস্ট ও "সম্মাননা" পেজে সবাই দেখবে। পুরস্কার না দিতে চাইলে ঘর খালি রাখুন।</p>
    <div style="overflow-x:auto;max-height:55vh"><table class="tbl"><thead><tr><th>স্থান</th><th>নাম</th><th>নম্বর</th><th>সময়</th><th>নগদ (৳)</th><th>গিফট</th></tr></thead><tbody>
      ${res.map((r, i) => `<tr><td>${toBn(r.rank)}</td><td>${esc(r.name || '—')}<br><span class="small muted">${esc(r.phone || '')}</span></td><td>${toBn(r.score)}/${toBn(r.total)}</td><td>${fmtTime((r.ms || 0) / 1000)}</td>
        <td><input class="input" type="number" min="0" data-pz="${i}" value="${r.prize != null ? r.prize : prizes[i] || ''}" style="width:90px" ${r.prizeGiven ? 'disabled' : ''}></td>
        <td><input class="input" data-gf="${i}" value="${esc(r.gift || (i < 10 && e.gift ? '' : ''))}" placeholder="যেমন: বই + সার্টিফিকেট" style="min-width:160px"></td></tr>`).join('')}</tbody></table></div>
    <div class="row-end" style="margin-top:10px"><button class="btn ghost" id="rCsv">${ic('download')} CSV</button><button class="btn" id="rGo">${ic('gift')} পুরস্কার দিন ও বিজয়ী ঘোষণা করুন</button></div>` : '<p class="muted">এখনো কেউ পরীক্ষা দেয়নি।</p>'}`, { wide: true });
  if (!res.length) return;
  $('#rCsv', md.el).onclick = () => download(`orbit-${e.id}-results.csv`, [['rank', 'name', 'phone', 'score', 'total', 'seconds']].concat(res.map((r) => [r.rank, r.name, r.phone, r.score, r.total, Math.round((r.ms || 0) / 1000)])).map((l) => l.map(csvCell).join(',')).join('\n'));
  $('#rGo', md.el).onclick = once($('#rGo', md.el), async () => {
    const win = res.map((r, i) => ({ r, prize: Math.max(0, Math.round(+$(`[data-pz="${i}"]`, md.el).value || 0)), gift: $(`[data-gf="${i}"]`, md.el).value.trim() })).filter((x) => x.prize || x.gift);
    if (!win.length) return toast('কাউকে নগদ বা গিফট দিন', 'bad');
    const cash = win.filter((x) => x.prize && !x.r.prizeGiven).reduce((a, x) => a + x.prize, 0);
    if (!(await confirmBox(`${toBn(win.length)} জন বিজয়ী ঘোষণা হবে${cash ? `, মোট ${fmtTk(cash)} ওয়ালেটে যোগ হবে` : ''}। নিশ্চিত?`, 'হ্যাঁ'))) return;
    try {
      for (const x of win) {
        // each result's prize goes in once, together with its "given" mark; a repeat is skipped
        if (x.prize && !x.r.prizeGiven) {
          try {
            await S().credit(x.r.uid, x.prize, 'reward', `${e.title} — ${toBn(x.r.rank)} নং`, C.adminName(), {
              txId: 'prize_' + x.r.id, mark: { col: 'eventResults', id: x.r.id, flag: 'prizeGiven', patch: { prize: x.prize, gift: x.gift, prizeGiven: true } },
            });
            x.r.prizeGiven = true;
            continue;
          } catch (er) { if (!/আগেই/.test(er.message)) throw er; x.r.prizeGiven = true; }
        }
        await S().updateEventResult(x.r.id, { prize: x.prize, gift: x.gift, prizeGiven: !!x.r.prizeGiven });
      }
      await S().saveEvent(e.id, { awarded: true, participants: res.length, winners: win.map((x) => ({ uid: x.r.uid, name: x.r.name || '', rank: x.r.rank, score: x.r.score, total: x.r.total, prize: x.prize, gift: x.gift })) });
      toast('বিজয়ী ঘোষণা হয়েছে ', 'ok');
      md.close();
      done();
    } catch (er) { toast(er.message, 'bad'); }
  });
}

async function renderClaims(cv) {
  cv.innerHTML = '<div class="spinner"></div>';
  let list = [];
  try { list = await S().allClaims(); } catch (e) { cv.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const open = list.filter((c) => c.status === 'open');
  cv.innerHTML = `<div class="card"><h2>${ic('gift')} পুরস্কারের দাবি (${toBn(open.length)})</h2><p class="muted small">ছাত্র চ্যালেঞ্জ পূরণ করে দাবি করেছে। দরকার হলে "ছাত্র" ট্যাবে তার প্রোগ্রেস দেখে অনুমোদন দিন।</p>
    ${list.length ? list.map((c) => `<div class="txrow"><span><b>${esc(c.name || '—')}</b> · ${esc(c.phone || '')}<br><span class="small">${esc(c.title || '')} · ${toBn(c.done)}/${toBn(c.goal)} · পুরস্কার ${fmtTk(c.reward)} · ${fmtDT(c.at)}</span></span>
      ${c.status === 'open' ? `<span class="row"><button class="btn small ok" data-cok="${esc(c.id)}">${ic('check')} দিন</button><button class="btn small ghost" data-cno="${esc(c.id)}">বাতিল</button></span>` : `<span class="chip ${c.status === 'done' ? 'ok' : 'bad'}">${c.status === 'done' ? 'দেওয়া হয়েছে' : 'বাতিল'}</span>`}</div>`).join('') : '<p class="muted">কোনো দাবি নেই।</p>'}</div>`;
  const lockClaim = (id) => $$(`[data-cok="${id}"], [data-cno="${id}"]`, cv).forEach((x) => { x.disabled = true; });
  $$('[data-cok]', cv).forEach((b) => b.onclick = once(b, async () => {
    const c = list.find((x) => x.id === b.dataset.cok);
    lockClaim(c.id);
    try {
      // the reward and "done" go together, once per claim
      if (c.reward) await S().credit(c.uid, c.reward, 'reward', c.title || 'চ্যালেঞ্জ', C.adminName(), { txId: 'claim_' + c.id, mark: { col: 'claims', id: c.id, open: true, patch: { status: 'done', by: C.adminName() } } });
      else await S().updateClaim(c.id, { status: 'done', by: C.adminName() });
      toast('পুরস্কার দেওয়া হয়েছে', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
    renderClaims(cv);
  }));
  $$('[data-cno]', cv).forEach((b) => b.onclick = once(b, async () => {
    const note = prompt('কারণ (ছাত্র দেখবে):', '');
    if (note === null) return;
    lockClaim(b.dataset.cno);
    await S().updateClaim(b.dataset.cno, { status: 'rejected', note, by: C.adminName() });
    renderClaims(cv);
  }));
}

async function renderNews(cv) {
  cv.innerHTML = '<div class="spinner"></div>';
  let list = [];
  try { list = await S().listNews(); } catch (e) { cv.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  cv.innerHTML = `<div class="card"><h2>${ic('megaphone')} নতুন ঘোষণা</h2><p class="muted small">ছাত্রদের হোমে ১৪ দিন দেখাবে, "ক্যাম্পেইন ও ঘোষণা" পেজে সবসময়।</p>
      <label class="field"><span>শিরোনাম</span><input id="nT"></label>
      <label class="field"><span>বিস্তারিত</span><textarea id="nB" rows="3"></textarea></label>
      <div class="form-row"><label class="field"><span>লিংক (ঐচ্ছিক)</span><input id="nL"></label>
        <label class="field"><span>কাদের জন্য</span><select id="nLv"><option value="">সবার</option><option value="ssc">SSC</option><option value="hsc">HSC</option></select></label></div>
      <div class="row-end"><button class="btn ghost" id="nSh">${ic('megaphone')} WhatsApp/SMS-এও পাঠান</button><button class="btn" id="nGo">পাবলিশ করুন</button></div></div>
    ${list.map((n) => `<div class="card"><div class="row-between"><b>${esc(n.title)}</b><span class="small muted">${fmtDT(n.at)} · ${n.level ? levelName(n.level) : 'সবার'}</span></div>${n.body ? `<p>${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}
      <div class="row-end"><button class="btn small bad" data-nd="${esc(n.id)}">মুছুন</button></div></div>`).join('')}`;
  $('#nGo', cv).onclick = async () => {
    const title = $('#nT', cv).value.trim();
    if (!title) return toast('শিরোনাম দিন', 'bad');
    await S().postNews({ title, body: $('#nB', cv).value.trim(), link: $('#nL', cv).value.trim(), level: $('#nLv', cv).value });
    toast('পাবলিশ হয়েছে', 'ok');
    renderNews(cv);
  };
  $('#nSh', cv).onclick = () => shareModal($('#nT', cv).value.trim() || 'Orbit Academy', [$('#nT', cv).value.trim(), $('#nB', cv).value.trim(), $('#nL', cv).value.trim()].filter(Boolean).join('\n'), { level: $('#nLv', cv).value });
  $$('[data-nd]', cv).forEach((b) => b.onclick = async () => {
    const n = list.find((x) => x.id === b.dataset.nd);
    if (!(await typeDelete(`ঘোষণা: ${esc(n.title)}`))) return;
    if (!(await toBin('news', n.title, { news: n }))) return;
    await S().deleteNews(n.id);
    toast('রিসাইকেল বিনে রাখা হয়েছে', 'ok');
    renderNews(cv);
  });
}

// =====================================================================
// 🏆 Exam match tool: a real board/medical exam against our banks -> "আমাদের সাফল্য"
// =====================================================================
export async function renderSuccess(v) {
  v.innerHTML = '<div class="spinner"></div>';
  let exams = [];
  let pub = {};
  try { [exams, pub] = await Promise.all([S().listExams(), S().getSuccess()]); } catch (e) { v.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const lvl = Object.keys(C.cur.levels);
  v.innerHTML = `<div class="card"><h2>${ic('trophy')} পরীক্ষার পর মিল খোঁজা</h2>
      <p class="muted small">বোর্ড/মেডিকেল/ভর্তি পরীক্ষা হয়ে গেলে সেই পরীক্ষার প্রশ্নের Word দিন। প্রতিটা প্রশ্নের জন্য আমাদের প্রশ্নব্যাংকে সবচেয়ে কাছের প্রশ্নগুলো % মিলসহ দেখাবে (বেশি মিল আগে)। আপনি মিলিয়ে নিশ্চিত করলে কত % কমন পড়েছে তা ঠিক হবে, পাবলিশ করলে ছাত্রদের প্রোফাইলে "আমাদের সাফল্য"-তে যাবে।</p>
      <label class="field"><span>পরীক্ষার নাম</span><input id="xT" placeholder="যেমন: HSC ২০২৬ ঢাকা বোর্ড পদার্থবিজ্ঞান ১ম পত্র"></label>
      <div class="form-row"><label class="field"><span>লেভেল</span><select id="xL">${lvl.map((l) => `<option value="${l}">${esc(levelName(l))}</option>`).join('')}</select></label>
        <label class="field"><span>ভার্সন</span><select id="xV">${Object.values(VERSIONS).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label></div>
      <div class="form-row"><label class="field"><span>কোন স্ট্যান্ডার্ডের প্রশ্নব্যাংকে খুঁজবে</span><select id="xTr"></select></label>
        <label class="field"><span>কীভাবে বিষয় বাছবেন</span><select id="xM"><option value="sub">শুধু বিষয় (১ম+২য় পত্র একসাথে) — ভর্তি/মেডিকেল</option><option value="paper">পত্র ধরে — বোর্ড পরীক্ষা</option></select></label></div>
      <div class="field"><span>বিষয় <span class="muted small">(একাধিক বাছা যায়; সব বিষয়ের প্রশ্ন এক Word-এ দিলেও কোনটা কোন বিষয়ের, তা নিজেই মিলিয়ে নেবে)</span></span>
        <div class="row" id="xS" style="flex-wrap:wrap;gap:6px;margin-top:6px"></div>
        <p class="small" style="margin-top:6px"><a href="#" id="xSAll">সব বাছুন</a> · <a href="#" id="xSNone">সব বাদ</a></p></div>
      <div class="row-end"><button class="btn" id="xGo">${ic('upload')} পরীক্ষার Word দিন</button></div></div>
    ${exams.map((x) => `<div class="card"><div class="row-between"><div><b>${esc(x.title)}</b> ${pub[x.id] ? '<span class="chip ok">পাবলিশড</span>' : ''}<br>
      <span class="small muted">${esc(x.subjectName || '')} · ${fmtDate(x.createdAt)} · ${x.confirmed ? `মোট মিল: <b>${toBn(x.matched)}/${toBn(x.total)} (${toBn(x.pct)}%)</b>` : 'মিলানো বাকি'}</span>
      ${x.confirmed && x.byKind ? `<br><span class="small">${esc(kindLine(x.byKind))}</span>` : ''}${x.confirmed && x.bySub && Object.keys(x.bySub).length > 1 ? `<br><span class="small muted">${esc(subLine(x.bySub))}</span>` : ''}</div></div>
      <div class="share-row" style="margin-top:8px"><button class="btn small ghost" data-xo="${esc(x.id)}">${ic('search')} মিলান/দেখুন</button>
        ${x.confirmed ? `<button class="btn small ghost" data-xp="${esc(x.id)}">${pub[x.id] ? 'পাবলিশ বন্ধ' : 'ছাত্রদের দেখান'}</button><button class="btn small ghost" data-xs="${esc(x.id)}">${ic('megaphone')} রিপোর্ট শেয়ার</button>` : ''}
        <button class="btn small bad" data-xd="${esc(x.id)}">মুছুন</button></div></div>`).join('')}`;
  const fillTr = () => { const l = $('#xL', v).value; $('#xTr', v).innerHTML = tracksFor(l).map((t) => `<option value="${t.id}">${esc(t.short)}</option>`).join(''); };
  // each choice is a list of subject ids: one paper, or both papers of a subject
  const choices = () => {
    const subs = C.cur.levels[$('#xL', v).value].subjects;
    if ($('#xM', v).value === 'paper') return subs.map((s) => ({ name: s.name, ids: [s.id] }));
    const g = new Map();
    for (const s of subs) { const n = baseName(s.name); if (!g.has(n)) g.set(n, []); g.get(n).push(s.id); }
    return [...g].map(([name, ids]) => ({ name, ids }));
  };
  const fillS = () => {
    $('#xS', v).innerHTML = choices().map((c, i) => `<label class="chip" style="cursor:pointer"><input type="checkbox" value="${i}" ${i === 0 ? 'checked' : ''}> ${esc(c.name)}</label>`).join('');
  };
  const autoMode = () => { $('#xM', v).value = $('#xTr', v).value === 'board' ? 'paper' : 'sub'; };
  $('#xL', v).onchange = () => { fillTr(); autoMode(); fillS(); };
  $('#xTr', v).onchange = () => { autoMode(); fillS(); };
  $('#xM', v).onchange = fillS;
  $('#xSAll', v).onclick = (e) => { e.preventDefault(); $$('#xS input', v).forEach((x) => { x.checked = true; }); };
  $('#xSNone', v).onclick = (e) => { e.preventDefault(); $$('#xS input', v).forEach((x) => { x.checked = false; }); };
  fillTr(); autoMode(); fillS();
  $('#xGo', v).onclick = () => {
    const title = $('#xT', v).value.trim();
    if (!title) return toast('পরীক্ষার নাম দিন', 'bad');
    const picked = $$('#xS input:checked', v).map((x) => choices()[+x.value]);
    if (!picked.length) return toast('অন্তত একটা বিষয় বাছুন', 'bad');
    const by = $('#xM', v).value;
    const ids = picked.flatMap((c) => c.ids);
    const scope = { level: $('#xL', v).value, ver: $('#xV', v).value, track: $('#xTr', v).value, subject: ids[0], subjects: ids, by };
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.docx';
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      const md = modal('<h2>পরীক্ষার প্রশ্ন পড়া ও মিল খোঁজা হচ্ছে…</h2><div class="spinner"></div><p class="muted small" id="xp"></p>');
      try {
        const res = await parseDocx(await f.arrayBuffer());
        const subjs = C.cur.levels[scope.level].subjects.filter((s) => scope.subjects.includes(s.id));
        const keys = subjs.flatMap((subj) => subj.chapters.map((c) => bankKey(chapterKey(scope.level, subj.id, c.id), scope.track, scope.ver))).filter((k) => (C.metas[k] || {}).count);
        if (!keys.length) throw new Error('এই বিষয়গুলোর এই স্ট্যান্ডার্ডে আমাদের কোনো প্রশ্ন নেই');
        // the name a match is counted under: the subject (admission) or the paper (board)
        const subName = (key) => { const s = subOfKey(key); return s ? (by === 'sub' ? baseName(s.name) : s.name) : 'অন্যান্য'; };
        const bank = [];
        for (const k of keys) { $('#xp', md.el).textContent = `${chName(k)} লোড হচ্ছে…`; for (const q of await S().getQuestions(k)) bank.push({ key: k, q, fp: fingerprint(q) }); }
        $('#xp', md.el).textContent = `${toBn(res.questions.length)}টি প্রশ্ন × ${toBn(bank.length)}টি প্রশ্নব্যাংক মিলানো হচ্ছে…`;
        await new Promise((r) => setTimeout(r, 30));
        const items = res.questions.map((q, i) => {
          const fp = fingerprint(q);
          const cands = bank.map((b) => ({ key: b.key, qid: b.q.id, score: similarity(fp, b.fp) })).sort((a, b) => b.score - a.score).slice(0, 4).map((c) => ({ ...c, score: Math.round(c.score * 100) }));
          const top = cands[0];
          // which subject the exam question is from: our closest question tells
          return { i, q: { stim: noImg(q.stim), stem: noImg(q.stem), opts: q.opts.map(noImg), ans: q.ans, grp: q.grp || '' }, cands: cands.map((c) => ({ ...c, sub: subName(c.key) })), sub: top ? subName(top.key) : 'অন্যান্য', pick: top && top.score >= 85 ? 0 : -1, kind: top ? kindOf(top.score) : 'topic', note: '' };
        });
        const names = [...new Set(picked.map((c) => c.name))];
        const id = await S().saveExam(null, { title, ...scope, subjectName: names.join(', '), total: items.length, items, confirmed: false, matched: 0, pct: 0 });
        md.close();
        openExam(id, () => renderSuccess(v));
      } catch (e) { md.close(); toast(e.message, 'bad'); }
    };
    inp.click();
  };
  const byId = (id) => exams.find((x) => x.id === id);
  $$('[data-xo]', v).forEach((b) => b.onclick = () => openExam(b.dataset.xo, () => renderSuccess(v)));
  $$('[data-xp]', v).forEach((b) => b.onclick = async () => {
    const x = byId(b.dataset.xp);
    if (pub[x.id]) await S().publishSuccess(x.id, null);
    else {
      const qids = {};
      for (const it of x.items) if (it.pick >= 0) { const c = it.cands[it.pick]; (qids[c.key] = qids[c.key] || []).push(c.qid); }
      await S().publishSuccess(x.id, { title: x.title, subjectName: x.subjectName, level: x.level, ver: x.ver, track: x.track, total: x.total, matched: x.matched, pct: x.pct, byKind: x.byKind || null, bySub: x.bySub || null, qids, at: Date.now() });
    }
    renderSuccess(v);
  });
  $$('[data-xs]', v).forEach((b) => b.onclick = () => {
    const x = byId(b.dataset.xs);
    const kl = x.byKind ? kindLine(x.byKind) : '';
    const sl = x.bySub && Object.keys(x.bySub).length > 1 ? subLine(x.bySub) : '';
    shareModal(x.title, `🎉 ${x.title}\nমোট ${toBn(x.total)}টি প্রশ্নের ${toBn(x.matched)}টি (${toBn(x.pct)}%) Orbit Academy-এর প্রশ্নব্যাংকের সাথে মিলেছে!${kl ? `\n${kl}` : ''}${sl ? `\nবিষয়ভিত্তিক: ${sl}` : ''}\nযারা নিয়মিত প্র্যাকটিস করেছ — অভিনন্দন {নাম}! নিজের হিসাব দেখতে অ্যাপের প্রোফাইলে "আমাদের সাফল্য" দেখো।`, { level: x.level, ver: x.ver });
  });
  $$('[data-xd]', v).forEach((b) => b.onclick = async () => {
    const x = byId(b.dataset.xd);
    if (!(await typeDelete(`এক্সাম ম্যাচ: ${esc(x.title)}`, pub[x.id] ? 'ছাত্রদের "আমাদের সাফল্য" থেকেও সরে যাবে।' : ''))) return;
    if (!(await toBin('exam', x.title, { exam: x, success: pub[x.id] || null }))) return;
    await S().deleteExam(x.id);
    toast('রিসাইকেল বিনে রাখা হয়েছে', 'ok');
    renderSuccess(v);
  });
}

async function openExam(id, done) {
  const x = (await S().listExams()).find((e) => e.id === id);
  if (!x) return;
  const cache = new Map();
  const getQ = async (key, qid) => {
    if (!cache.has(key)) cache.set(key, new Map((await S().getQuestions(key)).map((q) => [q.id, q])));
    return cache.get(key).get(qid);
  };
  // highest match first
  const order = x.items.map((it, k) => k).sort((a, b) => ((x.items[b].cands[0] || {}).score || 0) - ((x.items[a].cands[0] || {}).score || 0));
  for (const it of x.items) { if (!it.kind) it.kind = 'exact'; if (it.sub === undefined) it.sub = x.subjectName || 'অন্যান্য'; }
  const md = modal(`<h2>${ic('search')} ${esc(x.title)}</h2><p class="muted small">প্রতিটা পরীক্ষার প্রশ্নের নিচে আমাদের সবচেয়ে কাছের প্রশ্ন। যেটার সাথে মিল আছে সেটা বাছুন, তারপর মিলের ধরন ঠিক করুন; না মিললে "কোনোটাই না"। ৮৫%+ মিল আগে থেকে বাছাই করা আছে।</p>
    <div class="small" style="display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px">${MATCH_KINDS.map(([, n, d, col]) => `<span style="border:1.5px solid ${col};color:${col};border-radius:99px;padding:2px 9px" title="${esc(d)}"><b>${n}</b> — ${esc(d)}</span>`).join('')}</div>
    <div class="row-between"><div><b id="xsum"></b><div class="small" id="xkind"></div><div class="small muted" id="xsub"></div></div><span class="row"><button class="btn ghost small" id="xAll0">সব "কোনোটাই না"</button><button class="btn" id="xSave">${ic('check')} নিশ্চিত করে সেভ</button></span></div>
    <div id="xlist" style="margin-top:10px"></div>`, { wide: true });
  const sumUp = () => {
    const t = examTotals(x.items);
    $('#xsum', md.el).textContent = `মোট মিল: ${toBn(t.matched)}/${toBn(x.items.length)} (${toBn(t.pct)}%)`;
    $('#xkind', md.el).innerHTML = MATCH_KINDS.map(([k, n, , col]) => `<span style="color:${col}"><b>${n}</b> ${toBn(t.byKind[k])}</span>`).join(' · ');
    $('#xsub', md.el).textContent = Object.keys(t.bySub).length > 1 ? `বিষয়ভিত্তিক: ${subLine(t.bySub)}` : '';
  };
  const list = $('#xlist', md.el);
  let shown = 0;
  const more = async () => {
    const slice = order.slice(shown, shown + 15);
    shown += slice.length;
    for (const k of slice) {
      const it = x.items[k];
      const box = document.createElement('div');
      box.className = 'card';
      box.innerHTML = `<p class="small muted">পরীক্ষার প্রশ্ন ${toBn(it.i + 1)} <span class="chip">${esc(it.sub || '')}</span></p>${questionHtml({ id: 'x' + k, ...it.q, opts: it.q.opts || [] }, { reveal: true })}<div class="cands">লোড হচ্ছে…</div>`;
      list.appendChild(box);
      const qs = await Promise.all(it.cands.map((c) => getQ(c.key, c.qid)));
      $('.cands', box).innerHTML = it.cands.map((c, ci) => `<label class="cand" style="display:block;border:1.5px solid var(--line);border-radius:10px;padding:8px;margin:6px 0">
          <input type="radio" name="p${k}" value="${ci}" ${it.pick === ci ? 'checked' : ''}> <b style="color:${c.score >= 85 ? 'var(--ok)' : c.score >= 60 ? 'var(--warn)' : 'var(--muted)'}">${toBn(c.score)}% মিল</b> <span class="small muted">${esc(chName(c.key))}</span>
          <div class="small">${qs[ci] ? qs[ci].stem : '<i>প্রশ্নটি আর নেই</i>'}</div></label>`).join('')
        + `<label class="cand" style="display:block;padding:4px 8px"><input type="radio" name="p${k}" value="-1" ${it.pick < 0 ? 'checked' : ''}> কোনোটাই না</label>
        <div class="xk" style="display:${it.pick >= 0 ? 'block' : 'none'};margin-top:6px"><span class="small muted">মিলের ধরন:</span>
          <span style="display:inline-flex;flex-wrap:wrap;gap:5px;margin-left:4px">${MATCH_KINDS.map(([kk, n, d, col]) => `<button type="button" data-kk="${kk}" title="${esc(d)}" style="font:inherit;font-size:.85rem;font-weight:700;padding:4px 11px;border-radius:99px;cursor:pointer;border:1.5px solid ${col};${it.kind === kk ? `background:${col};color:#fff` : `background:transparent;color:${col}`}">${n}</button>`).join('')}</span>
          <input class="input small" data-note placeholder="মিলের নোট (ঐচ্ছিক) — যেমন: শুধু বেগ ২০ এর বদলে ৩০" value="${esc(it.note || '')}" style="width:100%;margin-top:6px"></div>`;
      const paintKinds = () => $$('[data-kk]', box).forEach((b2) => { const col = MATCH_KINDS.find(([kk]) => kk === b2.dataset.kk)[3]; const on = it.kind === b2.dataset.kk; b2.style.background = on ? col : 'transparent'; b2.style.color = on ? '#fff' : col; });
      $$(`input[name=p${k}]`, box).forEach((r) => r.onchange = () => {
        it.pick = +r.value;
        if (it.pick >= 0) { const c = it.cands[it.pick]; it.kind = kindOf(c.score); if (c.sub) it.sub = c.sub; }
        $('.xk', box).style.display = it.pick >= 0 ? 'block' : 'none';
        paintKinds(); sumUp();
      });
      $$('[data-kk]', box).forEach((b2) => b2.onclick = () => { it.kind = b2.dataset.kk; paintKinds(); sumUp(); });
      $('[data-note]', box).oninput = (e) => { it.note = e.target.value.slice(0, 200); };
    }
    if (shown < order.length) {
      const b = document.createElement('button');
      b.className = 'btn ghost block';
      b.textContent = `আরও দেখাও (${toBn(order.length - shown)} বাকি)`;
      b.onclick = () => { b.remove(); more(); };
      list.appendChild(b);
    }
  };
  sumUp();
  more();
  $('#xAll0', md.el).onclick = () => { x.items.forEach((it) => { it.pick = -1; }); $$('input[value="-1"]', md.el).forEach((r) => { r.checked = true; }); sumUp(); };
  $('#xSave', md.el).onclick = async () => {
    const { matched, pct, byKind, bySub } = examTotals(x.items);
    const { id: _id, ...rest } = x;
    await S().saveExam(id, { ...rest, matched, pct, byKind, bySub, confirmed: true });
    toast(`সেভ হয়েছে: ${toBn(pct)}% কমন`, 'ok');
    md.close();
    done();
  };
}

// =====================================================================
// 🗑️ Safe delete: type "delete" to confirm, then 30 days in the recycle bin
// =====================================================================
export function typeDelete(what, note = '') {
  return new Promise((resolve) => {
    let done = false;
    const md = modal(`<h2>${ic('trash')} মুছে ফেলবেন?</h2>
      <p><b>${what}</b></p>${note ? `<p class="muted small">${note}</p>` : ''}
      <p class="small">মুছলে এটা <b>রিসাইকেল বিনে ৩০ দিন</b> থাকবে, এর মধ্যে ফিরিয়ে আনা যাবে। নিশ্চিত হলে নিচে <b class="code">delete</b> লিখুন।</p>
      <input class="input" id="tdIn" placeholder="delete" autocomplete="off" style="width:100%;margin:8px 0">
      <div class="row-end"><button class="btn ghost" id="tdNo">বাতিল</button><button class="btn bad" id="tdOk" disabled>মুছে ফেলুন</button></div>`, { onClose: () => { if (!done) resolve(false); } });
    const inp = $('#tdIn', md.el);
    const ok = $('#tdOk', md.el);
    inp.focus();
    inp.oninput = () => { ok.disabled = inp.value.trim().toLowerCase() !== 'delete'; };
    inp.onkeydown = (e) => { if (e.key === 'Enter' && !ok.disabled) ok.click(); };
    ok.onclick = () => { done = true; resolve(true); md.close(); };
    $('#tdNo', md.el).onclick = () => { done = true; resolve(false); md.close(); };
  });
}
// Keep a copy in the bin before something is removed. False if that failed (then nothing is deleted).
export async function toBin(kind, title, payload) {
  try { await S().toTrash(kind, title, payload, C.adminName()); return true; }
  catch (e) { toast('রিসাইকেল বিনে রাখা গেল না, তাই মোছা হয়নি: ' + e.message, 'bad'); return false; }
}
const BIN_KINDS = { bank: 'অধ্যায়ের প্রশ্ন', questions: 'মুছে ফেলা প্রশ্ন', chapter: 'লিস্টের অধ্যায়', subject: 'বিষয়', event: 'ক্যাম্পেইন', exam: 'এক্সাম ম্যাচ', news: 'ঘোষণা', product: 'বই/পণ্য' };

export async function renderTrash(v) {
  v.innerHTML = '<div class="spinner"></div>';
  let list = [];
  try { list = await S().listTrash(); } catch (e) { v.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  // 30 days are over: gone for good
  const now = Date.now();
  for (const x of list.filter((y) => y.expiresAt < now)) { try { await S().removeTrash(x.id); } catch { /* next time */ } }
  list = list.filter((x) => x.expiresAt >= now);
  v.innerHTML = `<p class="muted small" style="margin:-8px 2px 12px">৩০ দিন পার হলে নিজে থেকে চিরতরে মুছে যায়। "ফিরিয়ে আনুন" চাপলে আগের জায়গায় ফিরে যায়।</p>
    ${list.length ? list.map((x) => `<div class="card"><div class="row-between"><div><b>${BIN_KINDS[x.kind] || esc(x.kind)}</b> · ${esc(x.title)}<br>
      <span class="small muted">মুছেছেন ${esc(x.by || '—')} · ${fmtDT(x.at)} · <b>${toBn(Math.max(0, Math.ceil((x.expiresAt - now) / DAY)))} দিন</b> পর চিরতরে মুছবে</span></div>
      <span class="row"><button class="btn small ok" data-rs="${esc(x.id)}">${ic('undo')} ফিরিয়ে আনুন</button><button class="btn small ghost" data-rx="${esc(x.id)}">চিরতরে মুছুন</button></span></div></div>`).join('') : '<div class="card empty-state">রিসাইকেল বিন খালি ✔</div>'}`;
  $$('[data-rs]', v).forEach((b) => b.onclick = async () => {
    const x = list.find((y) => y.id === b.dataset.rs);
    b.disabled = true;
    try {
      const p = await S().getTrashPayload(x.id);
      if (!p) throw new Error('ভেতরের তথ্য পাওয়া যায়নি');
      const msg = await restore(x.kind, p);
      await S().removeTrash(x.id);
      toast(msg || 'ফিরিয়ে আনা হয়েছে', 'ok');
      await C.refresh();
      renderTrash(v);
    } catch (e) { b.disabled = false; toast('ফেরানো যায়নি: ' + e.message, 'bad'); }
  });
  $$('[data-rx]', v).forEach((b) => b.onclick = async () => {
    const x = list.find((y) => y.id === b.dataset.rx);
    if (!(await confirmBox(`<b>${esc(x.title)}</b> চিরতরে মুছে যাবে, আর ফেরানো যাবে না। নিশ্চিত?`, 'চিরতরে মুছুন'))) return;
    await S().removeTrash(x.id);
    renderTrash(v);
  });
}

async function restore(kind, p) {
  const s = S();
  if (kind === 'bank' || kind === 'questions') {
    // the chapter may have new questions since: keep them, add back what is missing
    const cur = await s.getQuestions(p.key);
    const have = new Set(cur.map((q) => q.id));
    const back = p.questions.filter((q) => !have.has(q.id));
    const info = { ...(p.meta || {}), ...(C.metas[p.key] || {}) };
    for (const k of ['count', 'parts', 'solveVids', 'updatedAt']) delete info[k];
    await s.saveChapter(p.key, info, [...cur, ...back]);
    return `${toBn(back.length)}টি প্রশ্ন ফিরে এসেছে`;
  }
  if (kind === 'chapter') {
    const lv = C.cur.levels[p.level];
    const sub = lv && lv.subjects.find((x) => x.id === p.sid);
    if (!sub) throw new Error('বিষয়টি আর নেই — আগে বিষয়টি ফিরিয়ে আনুন');
    if (sub.chapters.some((x) => x.id === p.chapter.id)) throw new Error('এই অধ্যায় আগে থেকেই লিস্টে আছে');
    sub.chapters.splice(Math.min(p.index, sub.chapters.length), 0, p.chapter);
    sub.chapters.forEach((x, i) => { x.no = i + 1; });
    await C.saveCur();
    return 'অধ্যায় লিস্টে ফিরে এসেছে';
  }
  if (kind === 'subject') {
    const lv = C.cur.levels[p.level];
    if (lv.subjects.some((x) => x.id === p.subject.id)) throw new Error('এই বিষয় আগে থেকেই আছে');
    lv.subjects.splice(Math.min(p.index, lv.subjects.length), 0, p.subject);
    await C.saveCur();
    return 'বিষয় ফিরে এসেছে';
  }
  if (kind === 'event') {
    const { id, ...data } = p.event;
    await s.saveEvent(id, { ...data, published: false });
    if (p.questions && p.questions.length) await s.saveEventQuestions(id, p.questions);
    return 'ক্যাম্পেইন ফিরে এসেছে (ড্রাফট হিসেবে — দেখে পাবলিশ করুন)';
  }
  if (kind === 'exam') {
    const { id, ...data } = p.exam;
    await s.saveExam(id, data);
    if (p.success) await s.publishSuccess(id, p.success);
    return 'এক্সাম ম্যাচ ফিরে এসেছে';
  }
  if (kind === 'news') {
    const { id, at, ...data } = p.news;
    await s.postNews(data);
    return 'ঘোষণা ফিরে এসেছে';
  }
  if (kind === 'product') {
    const { id, ...data } = p.product;
    await s.setOne('products', id, { ...data, published: false }, false);
    for (const pg of p.pages || []) await s.setOne('productPages', pg.id, { pid: id, i: pg.i, img: pg.img }, false);
    return 'বই/পণ্য ফিরে এসেছে (ড্রাফট হিসেবে — দেখে পাবলিশ করুন)';
  }
  throw new Error('অজানা ধরন');
}

// =====================================================================
// One student in full: progress, chapters, recent days, wallet and money history
// =====================================================================
// the full report lives in admin-student.js
export async function studentDetail(u, w) {
  const { studentReport } = await import('./admin-student.js');
  return studentReport(u, w, {
    S: S(), metas: C.metas, chName, levelName, fmtTk, fmtDT, kindName: KN,
    trackName: (t) => (TRACKS[t] || {}).short || t, groupName: (g) => GROUPS[g] || '',
  });
}
const KN = { recharge: 'রিচার্জ', reward: 'পুরস্কার', refund: 'ফেরত', adjust: 'সংশোধন', plan: 'সাবস্ক্রিপশন', join: 'ক্যাম্পেইন', refer: 'রেফার পুরস্কার', cashback: 'ক্যাশব্যাক' };

// student's wallet line for the students table
export const walletCell = (w) => (w ? `${fmtTk(w.balance)}${w.bonus ? ` + গিফট ${fmtTk(w.bonus)}` : ''}${w.planUntil > Date.now() ? ` <span class="chip ok">${w.plan === 'yearly' ? 'বাৎসরিক' : 'মাসিক'}</span>` : ''}` : '—');
export { students as loadStudents };

// a student who installed the app gets a one-time bonus on their first recharge of the set amount
async function rechargeBonus(t) {
  try {
    const cfg = await S().getAppSettings();
    const add = cfg.appMatch ?? 200;
    if (!(add > 0) || t.amount < (cfg.appMatchMin ?? 200)) return;
    const w = await S().getWallet(t.uid);
    if (!w.appGift || w.rechargeGift) return;
    await S().credit(t.uid, add, 'gift', 'অ্যাপ রিচার্জ বোনাস', C.adminName(), { txId: 'rgift_' + t.uid });
    S().notify(t.uid, `৳${toBn(add)} রিচার্জ বোনাস যোগ হলো`, 'বোনাস টাকা কোর্স ও প্ল্যানে খরচ করতে পারবে।', '#/wallet');
    toast(`রিচার্জ বোনাস ৳${toBn(add)} যোগ হয়েছে`, 'ok');
  } catch { /* already given */ }
}
