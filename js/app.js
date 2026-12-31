import { isEn as isEnUi, tr as trUi } from './i18n.js';
import { initStore, normalizePhone, looksLikePhone } from './store.js';
import { formHtml } from './form.js';
import { paywallOn } from './campaigns.js';
import { askLogout, passwordWindow, showable } from './password.js';
import { APP_NAME, TRACKS, GROUPS, VERSIONS, tracksFor, trackExam, bankKey, splitBank, REALTIME_UPDATE, ORG, paintContact } from './config.js';
// exam rules of a standard (admin may override them in settings)
const EXAM = (mode) => trackExam(mode, settings);
import { chapterKey, findChapter } from './curriculum.js';
import * as plus from './student-plus.js';
import { liveStreak, stepStreak, flame, shieldOn } from './streak.js';
import { DISTRICTS } from './districts.js';
import * as shop from './shop.js';
import * as bookshop from './bookshop.js';
import * as landing from './landing.js';
import { judge, firstToday, learnedLately, screenShown } from './honest.js';
import * as lpage from './lpage.js';
import * as shopx from './shopx.js';
import * as trust from './trust.js';
import * as an from './analytics.js';
import * as pixel from './pixel.js';
// The student's side of the app (study, games, wallet pages…) is loaded once someone is logged in, so a
// visitor's first screen waits only for what it shows. Pages that are rarely opened come on their first visit.
let todayCardHtml, todayItems, moreRowHtml, battleCardHtml, mark, dueCount, revisionCardHtml, boardTopicsHtml, keepOffline;
let sourceSummary, inSource, sourceTitle, BOARD_NAMES = {}, study, notes, full, tex, homeToolsHtml, homeFindHtml, tilesHtml, bindHomeTools, planTodo, renderPlan, weeklyTodo, renderWeekly, noteWeek;
let renderRanking, winnerBanner, badgesHtml, xpCard, renderPoints, growth, celebrate, celebrateOnce;
const later = (file, name) => (...a) => import(file).then((m) => m[name](...a));
const renderMock = later('./mock.js', 'renderMock');
const renderAsk = later('./ask.js', 'renderAsk');
const renderArena = later('./arena.js', 'renderArena');
const renderBattle = later('./battle.js', 'renderBattle');
const renderCounsel = later('./counsel.js', 'renderCounsel');
let memberP = null;
let memberOk = false;
function loadMember() {
  if (memberP) return memberP;
  memberP = Promise.all(['./today.js', './revise.js', './extras.js', './sources.js', './study.js', './notes.js', './fullbook.js', './texam.js', './home-tools.js', './plan.js', './weekly.js', './ranking.js', './engage.js', './growth.js', './celebrate.js'].map((f) => import(f)))
    .then(([t, rv, ex, so, st, no, fu, te, ht, pl, we, ra, en, gr, ce]) => {
      ({ todayCardHtml, todayItems, moreRowHtml, battleCardHtml } = t);
      ({ mark, dueCount } = rv);
      ({ revisionCardHtml, boardTopicsHtml, keepOffline } = ex);
      ({ sourceSummary, inSource, sourceTitle, BOARD_NAMES } = so);
      study = st; notes = no; full = fu; tex = te; growth = gr;
      ({ homeToolsHtml, homeFindHtml, tilesHtml, bindHomeTools } = ht);
      ({ planTodo, renderPlan } = pl);
      ({ weeklyTodo, renderWeekly, noteWeek } = we);
      ({ renderRanking, winnerBanner, badgesHtml } = ra);
      ({ xpCard, renderPoints } = en);
      ({ celebrate, celebrateOnce } = ce);
      ht.bindPracticeKeys();
      setMemberCtx();
      notes.bellBadge($('#bellBtn'), 0);
      memberOk = true;
      // the pages a student opens next are fetched while they look at the home page
      const warm = () => ['./battle.js', './game-lobby.js', './game-art.js', './fx.js', './arena.js', './mock.js', './ask.js', './counsel.js', './growth-more.js'].forEach((f) => {
        const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = new URL(f, import.meta.url).href; document.head.appendChild(l);
      });
      if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 4000 }); else setTimeout(warm, 2000);
    });
  memberP.catch(() => { memberP = null; });
  return memberP;
}
// never run inside another site's frame (clickjacking)
if (window.top !== window.self) { document.documentElement.innerHTML = ''; throw new Error('framed'); }
import {
  installErrorNet, icon, ic, rankBadge, optionOrder, permuteOpts, $, $$, h, esc, toBn, toast, modal, confirmBox, shuffle, fmtTime, fmtDate, today,
  questionHtml, explHtml, progressBar, LABELS, setTheme, initTheme, stimUnits, pickGrouped, spreadTopics, stimLayout, openVideo,
} from './ui.js';
import { hooks } from './hooks.js';
import { followVersion as langFollow } from './i18n.js';
import { initOpens, ensureOpen, setOpenCap, todayLeft } from './opens.js';
import './playapp.js';
import { guardExam, full as examFull, OUT_LIMIT } from './exam-guard.js';

initTheme();
const root = $('#root');
installErrorNet(() => S, () => user, 'app');
let S;
let user = null;
let profile = null;
let cur = null; // curriculum
let index = {}; // published chapters
let settings = {};
let prog = null;
let qCache = {};
let plusReady = false;
// what the wallet / campaign module may see and do
// what the shop module may see and do
shop.setShopCtx({
  get S() { return S; }, get user() { return user; }, get cur() { return cur; }, get profile() { return profile || {}; }, get root() { return root; }, get settings() { return (user ? settings : guestSettings) || {}; }, get staff() { return !!user && staffUser; },
  streak: () => liveStreak(prog),
  go: (h2) => go(h2), setTop: (ti, b) => setTop(ti, b), wallet: () => (user ? plus.walletInfo() : null), refreshWallet: () => plus.refresh(),
  // visitors browse freely; buying asks them to log in and brings them back here afterwards
  needLogin: (back, why) => { if (user) return false; askLogin(back, why); return true; },
});
bookshop.setGuestHooks({ needLogin: (back, why) => { if (user) return false; askLogin(back, why); return true; } });
// the small card on the home page
function growthCard(el) {
  if (!el || !prog) return;
  const st = growth.statsOf(prog);
  const lv = growth.levelOf(st);
  el.innerHTML = `<button class="gr-card" id="grGo"><span class="gr-lv sm"><span>লেভেল</span><b>${toBn(lv.n)}</b></span><span class="grow"><b>${esc(lv.name)} · ${toBn(lv.xp)} XP</b><span class="gr-xp"><i style="width:${lv.pct}%"></i></span><small>🔥 ${toBn(st.streak)} দিন · এই সপ্তাহে ${toBn(st.week)} MCQ · 🏆 লিডারবোর্ড, ব্যাজ ও পরীক্ষার প্ল্যান</small></span><span class="continue-go">→</span></button>`;
  $('#grGo').onclick = () => go('#/growth');
  growth.checkBadges();
  growth.pushWeek();
}
function setMemberCtx() {
// what the study module may see and do
study.setStudyCtx({
  get S() { return S; }, get user() { return user; }, get profile() { return profile; }, get prog() { return prog; },
  get index() { return index; }, get cur() { return cur; }, get root() { return root; },
  curTrack: () => curTrack(), curVer: () => curVer(), subjectVisible: (s) => subjectVisible(s),
  access: (key) => !plusReady || plus.access(key).ok, getQs: (key) => getQs(key),
  go: (h2) => go(h2), setTop: (ti, b) => setTop(ti, b), saveNow: () => saveNow(),
  answer: (key, q, p) => { const ok = recordAnswer(key, q, p); const c = chProg(key); c.pa++; if (ok) c.pc++; saveSoon(); return ok; },
  openTicket: (key, q, p) => openTicket(key, q, p), openReport: (key, q, p) => openReport(key, q, p),
  weakTopics: () => weakSpots(profile.level || 'ssc', curTrack(), 8),
});
// growth page (level, badges, leaderboard, weak chapters, parent report, exam plan, challenges)
growth.setGrowthCtx({
  get S() { return S; }, get user() { return user; }, get profile() { return profile; }, get prog() { return prog; },
  get cur() { return cur; }, get root() { return root; }, get staff() { return !!user && staffUser; },
  curTrack: () => curTrack(), levelSubjects: (lv, tr) => levelSubjects(lv, tr),
  keyOf: (level, sid, cid) => bankKey(chapterKey(level, sid, cid), curTrack(), curVer()),
  access: (key) => !plusReady || plus.access(key).ok, getQs: (key) => getQs(key),
  go: (h2) => go(h2), setTop: (ti, b) => setTop(ti, b), saveNow: () => saveNow(),
});
import('./growth-more.js').then((m) => m.setMoreCtx({
  get S() { return S; }, get user() { return user; }, get profile() { return profile; }, get prog() { return prog; },
  get cur() { return cur; }, get root() { return root; }, get settings() { return settings || {}; },
  access: (key) => !plusReady || plus.access(key).ok, getQs: (key) => getQs(key), weekId: () => growth.weekId(),
  go: (h2) => go(h2), setTop: (ti, b) => setTop(ti, b), saveNow: () => saveNow(),
}));
// full-book exam: the study context plus what an exam needs
full.setFullCtx({
  get S() { return S; }, get user() { return user; }, get profile() { return profile; }, get prog() { return prog; },
  get index() { return index; }, get cur() { return cur; }, get root() { return root; }, get settings() { return settings; },
  curTrack: () => curTrack(), curVer: () => curVer(), subjectVisible: (s) => subjectVisible(s),
  access: (key) => !plusReady || plus.access(key).ok, getQs: (key) => getQs(key),
  go: (h2) => go(h2), setTop: (ti, b) => setTop(ti, b), saveNow: () => saveNow(), setLeave: (fn) => { leaveGuard = fn; },
  record: (key, q, p) => recordAnswer(key, q, p),
  markExam: (key, qid) => { const c = chProg(key); c.e = c.e || {}; c.e[qid] = 1; },
  openTicket: (key, q, p) => openTicket(key, q, p), openReport: (key, q, p) => openReport(key, q, p),
});
// exams a teacher sent
tex.setTexCtx({
  get S() { return S; }, get user() { return user; }, get profile() { return profile; }, get root() { return root; },
  go: (h2) => go(h2), setTop: (ti, b) => setTop(ti, b), setLeave: (fn) => { leaveGuard = fn; },
});
}
const plusCtx = {
  get S() { return S; }, get user() { return user; }, get profile() { return profile; }, get prog() { return prog; },
  get settings() { return settings; }, get cur() { return cur; }, get index() { return index; }, get root() { return root; },
  go: (hsh) => go(hsh), route: () => route(), setTop: (t, b) => setTop(t, b), setLeave: (fn) => { leaveGuard = fn; },
};

// the bar at the top: theme switch, and links for visitors (students have the bottom menu)
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
$$('#topnav [data-cf]').forEach((x) => x.addEventListener('click', () => sessionStorage.setItem('orbit_cf', x.dataset.cf)));
import('./motion.js').then((m) => m.initMotion($('#root'))).catch(() => {});
// opened from the installed icon and signed in: the install gift goes to the wallet, once
// signed up through a friend's refer link: ask the server for the free chapters, once
async function claimRefer() {
  const code = localStorage.getItem('orbit_refer');
  if (!code || !user || staffUser) return;
  try {
    const r = await S.otpCall('claimRefer', { code });
    localStorage.removeItem('orbit_refer');
    if (r && r.ok) { await plus.refresh(); celebrate({ level: 'pass', name: 'বন্ধুর রেফারে উপহার!', sub: `তুমি পেলে আরও ${toBn(r.n)}টি ফ্রি অধ্যায়` }); }
  } catch (e) { if (!/একটু পরে/.test(e.message || '')) localStorage.removeItem('orbit_refer'); }
}
async function claimInstallGift() {
  const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!user || !memberOk) return;
  const amount = (settings || {}).appGift ?? 200;
  const w = plus.walletInfo();
  if (!installed || !user || staffUser || !(amount > 0) || !w || w.unavailable || w.appGift) return;
  try {
    if (!(await S.claimAppGift(user.uid, amount))) return;
    await plus.refresh();
    celebrate({ level: 'pass', name: 'গিফট পেয়েছ!', sub: `৳${toBn(amount)} গিফট বোনাস ওয়ালেটে যোগ হলো` });
  } catch { /* offline or not allowed: tried again next time */ }
}
window.addEventListener('appinstalled', () => { import('./install.js').then((m) => m.installedModal()); setTimeout(() => claimInstallGift(), 1500); });
const installPage = () => import('./install.js').then((m) => m.renderInstall({ root, setTop, get settings() { return (user ? settings : guestSettings) || {}; } }));
const appSettings = () => (user ? settings : guestSettings) || {};
const installApp = () => import('./install.js').then((m) => { m.setInstallSettings(appSettings()); return m.installNow(); });
// header "install" button beside WhatsApp: only in the browser; the installed app (standalone) never shows it
{
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
  const ib = document.getElementById('instTop');
  if (ib) {
    ib.classList.toggle('hidden', standalone());
    ib.onclick = () => import('./install-video.js').then((m) => m.installSheet(appSettings(), installApp));
    window.addEventListener('appinstalled', () => ib.classList.add('hidden'));
  }
}
if ('serviceWorker' in navigator) {
  // a new version took over while the page was open: switch to it on the student's next tap on a link,
  // so nobody is thrown out of a video or an exam, but nobody stays on an old version either
  if (REALTIME_UPDATE) {
    // look at the published version number every 30 seconds and whenever the app comes back to the front
    let running = null;
    const look = async () => {
      try {
        const t = await fetch(`sw.js?v=${Date.now()}`, { cache: 'no-store' }).then((r) => r.text());
        const v = (t.match(/CACHE = '([^']+)'/) || [])[1];
        if (!v) return;
        if (running === null) { running = v; return; }
        // not in the middle of an exam: it would be saved, but the clock keeps running
        if (v !== running && !document.body.classList.contains('qz-on')) location.reload();
      } catch { /* offline: try again later */ }
    };
    look();
    setInterval(look, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  }
  const hadSw = !!navigator.serviceWorker.controller;
  let newVersion = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadSw) return;
    // just opened: switch to the new version now, so nobody keeps looking at the old one
    if (performance.now() < 30000 && !document.body.classList.contains('qz-on')) location.reload();
    else newVersion = true;
  });
  window.addEventListener('hashchange', () => { if (newVersion) { newVersion = false; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    // an app left open in the background looks for a new version when it comes back
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}

$('#backBtn').innerHTML = ic('back');
// home is one tap away from every page: the house button, the logo or the name
const goHome = () => { window.scrollTo(0, 0); go('#/'); };
$('#homeBtn').innerHTML = ic('home');
$('#homeBtn').onclick = goHome;
$$('.topbar .logo-sm, .topbar .title').forEach((x) => { x.style.cursor = 'pointer'; x.addEventListener('click', goHome); });
const homeShown = () => $('#homeBtn').classList.toggle('hidden', !location.hash.replace(/^#\/?/, '').split('?')[0]);
window.addEventListener('hashchange', homeShown);
homeShown();
// floating WhatsApp help on home, course, book and wallet pages (loaded after the page is up)
setTimeout(() => import('./wa-help.js').then((m) => m.initWaHelp()).catch(() => {}), 1500);
$('#menuBtn').innerHTML = ic('menu');
$('#backBtn').onclick = () => { if (history.length > 1) history.back(); else go('#/'); };
$('#menuBtn').onclick = openMenu;
// a visitor's three ways in: side by side on a wide screen, one button with a small menu on a phone. /hm keeps its single button.
$('#loginBtn').onclick = () => {
  const old = $('.auth-menu'); if (old) { old.remove(); return; }
  if (!$('.top-auth') || getComputedStyle($('.top-auth')).display !== 'none') { go('#/login'); return; }
  const m = h(`<div class="menu auth-menu"><button data-h="#/signup">${ic('sparkle')} সাইন আপ</button><button data-h="#/login">${ic('user')} লগইন</button><button data-h="#/partner/login">${ic('share')} পার্টনার লগইন</button></div>`);
  document.body.appendChild(m);
  const btn = $('#loginBtn'); btn.setAttribute('aria-expanded', 'true');
  const shut = (e) => { if (e.type === 'keydown' ? e.key !== 'Escape' : (btn.contains(e.target) && m.isConnected)) return; m.remove(); btn.removeAttribute('aria-expanded'); ['click', 'keydown'].forEach((x) => document.removeEventListener(x, shut, true)); };
  ['click', 'keydown'].forEach((x) => document.addEventListener(x, shut, true));
  $$('[data-h]', m).forEach((b) => { b.onclick = () => go(b.dataset.h); });
};
// the ordinary doors never lead to the partner's page because of an earlier visit to its login
document.addEventListener('click', (e) => { const x = e.target.closest('#loginBtn, .top-auth[href="#/signup"], .auth-menu [data-h="#/signup"], .auth-menu [data-h="#/login"]'); if (x && (sessionStorage.getItem(AFTER_LOGIN) || '').startsWith('#/partner')) sessionStorage.removeItem(AFTER_LOGIN); }, true);
$('#bellBtn').onclick = () => go('#/notifs');

// ---------------- boot ----------------
// the offer page opened from an ad is drawn as soon as this code is in, before the database library has come
// (from the copy of its products kept with the site); it is drawn again once the app is ready
if (/^#\/hm(\?|$)/.test(location.hash)) import('./hm-offer.js').then((m) => m.renderHmOffer()).catch(() => {});
(async function main() {
  try { S = await initStore(); an.setAnalyticsStore(S); } catch (e) {
    root.innerHTML = `<div class="card"><h2>সংযোগ হয়নি</h2><p>${esc(e.message)}</p><p class="muted">ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।</p></div>`;
    return;
  }
  if (S.mode === 'local') $('#demoBanner').classList.remove('hidden');
  paintContact();
  import('./pages.js').then((m) => m.siteInfo(S)).catch(() => {});
  S.onAuth(async (u) => {
    user = u;
    $('#menuBtn').classList.toggle('hidden', !u);
    $('#bellBtn').classList.toggle('hidden', !u);
    $('#loginBtn').classList.toggle('hidden', !!u);
    plusReady = false;
    if (!u) {
      stopSessionGuard(true);
      if (notes) notes.stopNotes();
      prog = null; profile = null;
      guestRoute();
      if (kickedOut) { const k = kickedOut; kickedOut = false; showKicked(k); }
      return;
    }
    rememberCoupon(); // before any set-up screen: an influencer's link counts for a half-made account too
    // the offer page opened from an ad needs nothing of the account: it is drawn now, while the account loads
    // (it is drawn again, as quickly, once the account is in)
    if (/^#\/hm(\?|$)/.test(location.hash)) import('./hm-offer.js').then((m) => m.renderHmOffer()).catch(() => {});
    else root.innerHTML = '<div class="spinner"></div>';
    try { localStorage.setItem('orbit_seen_user', '1'); } catch { /* private mode */ }
    const memberReady = loadMember();
    await startSessionGuard(u);
    if (!user) return;
    try { await memberReady; } catch (e) { root.innerHTML = `<div class="card"><h2>লোড হয়নি</h2><p>ইন্টারনেট সংযোগ দেখে পাতাটি আবার খোলো।</p></div>`; return; }
    const staffRole = await S.isAdmin(u).catch(() => null);
    staffUser = !!staffRole; // staff also see sample items (marked নমুনা)
    if (!staffRole) initOpens(S, u.uid, 60); // the daily cap on opening new chapters (opens.js)
    an.markStaff(!!staffRole);
    // a teacher's / staff member's account is not a student's: no exams from it
    if (staffRole === 'teacher') return renderStaffAccount();
    notes.startNotes(S, u.uid, { onChange: (n) => notes.bellBadge($('#bellBtn'), n), open: (link) => go(link && link.startsWith('#') ? link : '#/notifs') });
    try {
      [profile, prog, cur, index, settings] = await Promise.all([
        S.getProfile(u.uid), S.getProgress(u.uid), S.getCurriculum(), S.getIndex(), S.getAppSettings(),
      ]);
    } catch (e) {
      root.innerHTML = `<div class="card"><h2>ডেটা আনা যায়নি</h2><p>${esc(e.message)}</p></div>`;
      return;
    }
    if (!profile) {
      profile = { name: u.name || pendingName || (u.email || '').split('@')[0], email: String(u.email || '').endsWith(PHONE_DOMAIN) ? '' : u.email, createdAt: Date.now() };
      await S.saveProfile(u.uid, profile);
    }
    pixel.initPixel(settings && settings.metaPixel, { am: !!(settings && settings.pxAM) });
    pixel.setUser({ phone: profile.phone, name: profile.name, uid: u.uid });
    trust.setTrust(S, settings);
    // logged out or switched account while this was loading: the newer login takes over
    if (!user || user.uid !== u.uid || !profile) return;
    // back to the page the visitor was on before logging in (a course, a book, the cart)
    const back = sessionStorage.getItem(AFTER_LOGIN);
    if (back) { sessionStorage.removeItem(AFTER_LOGIN); history.replaceState(null, '', back); }
    else if (/^#\/(login|signup)\b/.test(location.hash)) history.replaceState(null, '', '#/');
    bookshop.mergeGuestCart();
    prog = normalizeProg(prog);
    touchStreak();
    // the student ID is kept on the profile so a teacher can find the student by it
    if (profile.sid !== studentId()) { profile.sid = studentId(); S.saveProfile(u.uid, { sid: profile.sid }).catch(() => {}); }
    // first time: a mobile number is required, then level, group and goal
    if (!profile.phone && pendingPhone) {
      try {
        await S.claimPhone(u.uid, pendingPhone, u.email || '', '');
        const wa = pendingWa || pendingPhone;
        Object.assign(profile, { phone: pendingPhone, whatsapp: wa });
        await S.saveProfile(u.uid, { whatsapp: wa });
      } catch (e) { toast(e.message, 'bad'); }
      pendingPhone = pendingWa = null;
    }
    if (!profile.phone) return renderPhoneStep();
    if (needSetup()) return renderOnboarding();
    langFollow(profile.ver);
    route();
  });
})();

window.addEventListener('hashchange', () => { if (user) { if (memberOk) route(); } else if (S) guestRoute(); });

// ---------------- visitors (not logged in) ----------------
// The same site is a shop: anyone can browse courses and books without an account. Login is a page
// of its own (#/login, #/signup) and is asked for only when buying; afterwards the visitor comes back
// to the page they were on, cart included.
let guestSettings = null;
const AFTER_LOGIN = 'orbit_after_login';
// the exam the study plan counts down to: the student's own date, else the board exam date set in admin
function myExamDate() {
  if (profile && profile.examDate) return profile.examDate;
  const d = ((settings || {}).boardDates || {})[(profile && profile.level) || 'hsc'];
  return /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : null; // the plan reads a 'YYYY-MM-DD' date
}
// pages outside app.js report a question and share a result through these
hooks.report = (key, q, p) => { if (user && profile) openReport(key, q, p); };
hooks.share = (line, card) => import('./coupon.js').then((m) => m.shareResult({ S, user, sid: (profile || {}).sid, settings }, line, card));
// a link like …#/book/ID?c=SSC25 (ads, a friend's refer link) keeps the code for the cart / order form
function rememberCoupon() {
  const m = (location.hash + location.search).match(/[?&]c=([A-Za-z0-9-]{3,20})/);
  if (m) { sessionStorage.setItem('orbit_coupon', m[1].toUpperCase()); import('./coupon.js').then((x) => x.clickOf(m[1].toUpperCase(), m.input, S)).catch(() => {}); }
  // a friend's refer code is kept until this person signs up (both get free chapters then)
  if (m && /^R[0-9A-Z]{6}$/i.test(m[1])) localStorage.setItem('orbit_refer', m[1].toUpperCase());
}
// the partner form (js/partner-join.js) opens an ordinary account; the application goes out once it is in
async function partnerSignUp({ name, phone, pass }) {
  if (await S.emailForPhone(phone)) throw new Error(localStorage.getItem('orbit-lang') === 'en' ? 'This number has an account already. Use “Log in” below.' : 'এই নম্বরে আগেই অ্যাকাউন্ট আছে। নিচের "লগইন করুন" থেকে ঢুকুন।');
  pendingName = name; pendingWa = phone; pendingPhone = phone;
  const u = await S.signUp(name, phone + PHONE_DOMAIN, pass);
  await S.saveProfile(u.uid, { name, email: '', createdAt: Date.now() });
}
function askLogin(back, why) {
  sessionStorage.setItem(AFTER_LOGIN, back || location.hash || '#/');
  if (why) toast(why);
  go('#/login');
}
async function guestRoute() {
  if (user) return;
  window.__orbitApp = true;
  const keep = !location.hash.replace(/^#\/?/, '').split('?')[0] && landing.isUp();
  if (keep) {
    if (!guestSettings) guestSettings = window.__startSettings || await S.getAppSettings().catch(() => ({}));
    landing.attach({ S, go, settings: guestSettings, courseCard: shop.courseCard });
    pixel.initPixel(guestSettings.metaPixel, { am: !!guestSettings.pxAM });
    trust.setTrust(S, guestSettings);
    pixel.pageView();
    rememberCoupon();
    an.page([]);
    $('#loginBtn').classList.remove('hidden');
    $('#topnav').classList.remove('hidden');
    setTop(APP_NAME, false);
    import('./pages.js').then(async (m) => m.footer($('.lp-foot2')?.parentElement || root, await m.siteInfo(S))).catch(() => {});
    return;
  }
  landing.stopLanding();
  lpage.stopLp();
  document.body.classList.remove('landing');
  root.className = 'wrap';
  hideNav();
  window.scrollTo(0, 0);
  if (!guestSettings) guestSettings = window.__startSettings || ((window.__start && await window.__start) || {}).settings || await S.getAppSettings().catch(() => ({}));
  pixel.initPixel(guestSettings.metaPixel, { am: !!guestSettings.pxAM });
  trust.setTrust(S, guestSettings);
  pixel.pageView();
  rememberCoupon();
  const parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
  an.page(parts);
  if (/^(shop|book|lp)$/.test(parts[0] || '')) trust.startBuyPopups(); else trust.stopBuyPopups();
  $('#loginBtn').classList.toggle('hidden', parts[0] === 'login' || parts[0] === 'signup');
  if (parts[0] !== 'cl') root.classList.remove('lpx-root');
  $('#topnav').classList.toggle('hidden', !!user);
  document.body.classList.toggle('browse', ['', 'courses', 'shop', 'book', 'app', 'learn', 'cl', 'course'].includes(parts[0] || '') && !(parts[0] === 'course' && parts[2]));
  switch (parts[0]) {
    case 'app': return installPage();
    case 'login': return renderAuth('login');
    case 'signup': return renderAuth('signup');
    case 'courses': return shop.renderCourses(false);
    case 'admission': return import('./admission.js').then((m) => m.renderAdmission({ root, setTop, S, go, user }, parts[1] || '', parts[2] || '')).catch((e) => { root.innerHTML = `<div class="card empty-state">পাতাটা খোলা যায়নি (${esc(e.message)})।<br><button class="btn" onclick="location.reload()">আবার চেষ্টা করো</button></div>`; });
    case 'course': return shop.renderCourse(parts[1], parts[2]);
    case 'cert': return shop.renderCert(parts[1]);
    case 'cl': return shop.renderCourseLanding(parts[1]);
    case 'free': return shop.renderFreeTest(parts[1]);
    case 'shop': return bookshop.renderShop();
    case 'book': return bookshop.renderBook(parts[1]);
    case 'cart': return bookshop.renderCart();
    case 'hm': return import('./hm-offer.js').then((m) => m.renderHmOffer());
    case 'partner': // influencer partners; the sample page (…/demo) is open to everyone
      if (parts[1] === 'demo') return import('./partner.js').then((m) => m.renderPartner(root, { S, setTop, demo: true }));
      if (parts[1] === 'login') { sessionStorage.setItem(AFTER_LOGIN, '#/partner'); location.replace('#/login'); return; }
      return import('./partner.js').then((m) => m.renderPartner(root, { S, setTop, guide: parts[1] === 'guide', income: parts[1] === 'income', join: { signUp: partnerSignUp, login: () => askLogin('#/partner') } }));
    case 'hm-return': return import('./hm-offer.js').then((m) => m.renderHmReturn());
    case 'lp': return lpage.renderLp(parts[1]);
    case 'track': return shopx.renderTrack(parts[1]);
    case 'privacy': return go('#/page/privacy');
    case 'page': return import('./pages.js').then((m) => m.renderPage(S, root, parts[1], { setTop, staff: staffUser }));
    case 'parent': return import('./parent.js').then((m) => m.renderParent(parts[1], { S, root, setTop }));
    case 'battle':
      // a friend's challenge link: show the challenge first, then sign up and come straight back to it
      // a friend link (…?f=CODE), on its own or inside a challenge link: kept until this person is signed in
      { const fc = (location.hash.match(/[?&]f=([A-Za-z0-9]{4,10})/) || [])[1]; if (fc) localStorage.setItem('orbit_frcode', fc); }
      if (parts[1] === 'friends') { askLogin('#/battle/friends', '🤝 বন্ধুর লিংক! অ্যাকাউন্ট খোলো বা লগইন করো, তাহলেই তোমরা বন্ধু হয়ে যাবে।'); return; }
      if (parts[1] === 'join' && parts[2]) return import('./challenge.js').then((m) => m.guestInvite(root, parts[2], (mode) => { sessionStorage.setItem(AFTER_LOGIN, `#/battle/join/${parts[2]}`); go(`#/${mode}`); }));
      askLogin('#/' + parts.join('/'), 'এই অংশ দেখতে লগইন করো');
      return;
    case 'gift': askLogin('#/' + parts.join('/'), 'গিফট কোড ব্যবহার করতে লগইন করো — অ্যাকাউন্ট না থাকলে এক মিনিটে খুলে নাও'); return;
    default:
      // anything else (classes, wallet, exams…) needs an account
      if (parts[0]) { askLogin('#/' + parts.join('/'), 'এই অংশ দেখতে লগইন করো'); return; }
      return renderPublicHome();
  }
}
function renderPublicHome() {
  setTop(APP_NAME, false);
  return Promise.resolve(landing.renderLanding({ S, root, go, settings: guestSettings || {}, courseCard: shop.courseCard, bookMini: shop.bookMini }))
    .catch((e) => console.error('landing', e))
    .then(() => import('./pages.js')).then(async (m) => m.footer($('.lp-foot2')?.parentElement || root, await m.siteInfo(S))).catch((e) => console.error('footer', e));
}

// ---------------- one device at a time ----------------
// Each login gets its own id, written to sessions/{uid}. Every device watches that record: when
// another device logs in, the id there changes and this device logs itself out (stops sharing one
// paid account among many people).
// OFF for now, on the owner's word (4 Dec 2026): during development one account may be logged in
// on several devices. Set to true again when development ends — nothing else needs to change.
const ONE_DEVICE = false;
let unwatchSession = null;
let staffUser = false;
let guardUid = null;
let kickedOut = false;
const deviceName = () => { const a = navigator.userAgent; return /iPhone|iPad/.test(a) ? 'iPhone/iPad' : /Android/.test(a) ? 'Android ফোন' : /Windows/.test(a) ? 'Windows কম্পিউটার' : /Mac/.test(a) ? 'Mac' : 'অন্য ডিভাইস'; };
async function startSessionGuard(u) {
  stopSessionGuard(false);
  if (!ONE_DEVICE) return;
  guardUid = u.uid;
  const key = 'orbit_sid_' + u.uid;
  let sid = localStorage.getItem(key);
  if (!sid) {
    // a fresh login on this device: it becomes the one device
    sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(key, sid);
    try { await S.claimSession(u.uid, sid, deviceName()); } catch { /* rules not published yet: no guard */ }
  }
  unwatchSession = S.watchSession(u.uid, (s) => {
    if (!user || user.uid !== u.uid) return;
    if (!s) { S.claimSession(u.uid, sid, deviceName()).catch(() => {}); return; }
    if (s.sid !== sid) {
      kickedOut = s.device || true;
      localStorage.removeItem(key);
      saveNow().finally(() => S.signOut());
    }
  });
}
function stopSessionGuard(forget) {
  if (unwatchSession) { unwatchSession(); unwatchSession = null; }
  if (forget && guardUid) localStorage.removeItem('orbit_sid_' + guardUid);
  if (forget) guardUid = null;
}
function showKicked(k) {
  modal(`<div class="resume"><div class="resume-ico">${icon('lock')}</div><h2>অন্য ডিভাইসে লগইন হয়েছে</h2>
    <p class="muted">তোমার অ্যাকাউন্টে এইমাত্র ${typeof k === 'string' ? `<b>${esc(k)}</b> থেকে` : 'অন্য একটি ডিভাইস থেকে'} লগইন করা হয়েছে, তাই এখানে লগআউট হলো। একটি অ্যাকাউন্ট একসাথে একটি ডিভাইসেই চলে।</p>
    <p class="small muted">তুমি না করলে পাসওয়ার্ড বদলাও।</p></div>`);
}

// pressing the logo on the page already open draws it again (a visitor has its own router)
function go(hash) { if (location.hash !== hash) location.hash = hash; else if (user) route(); else guestRoute(); }

// teacher / staff logged into the student app: send them to their own portal
function renderStaffAccount() {
  $('#bnav').classList.add('hidden');
  setTop('শিক্ষকের অ্যাকাউন্ট', false);
  root.innerHTML = `<div class="card auth-box" style="text-align:center"><div class="resume-ico">${icon('user')}</div>
    <h2>এটা শিক্ষক / স্টাফের অ্যাকাউন্ট</h2>
    <p class="muted">শিক্ষক ও স্টাফের অ্যাকাউন্ট থেকে ছাত্রদের পরীক্ষা বা প্র্যাকটিস দেওয়া যায় না। আপনার কাজের জন্য শিক্ষক পোর্টাল খুলুন।</p>
    <div class="row-end" style="justify-content:center"><a class="btn big" href="teacher.html">${ic('next')} শিক্ষক পোর্টাল</a><button class="btn ghost" id="soOut">লগআউট</button></div></div>`;
  $('#soOut').onclick = async () => { if (!(await askLogout())) return; await S.signOut(); location.hash = ''; };
}

// ---------------- progress ----------------
function normalizeProg(p) {
  p = p || {};
  p.v = 1;
  p.ch = p.ch || {};
  p.locks = p.locks || {};
  p.streak = p.streak || { last: '', n: 0 };
  p.days = p.days || {};
  p.tot = p.tot || { a: 0, c: 0, t: 0 };
  return p;
}
function chProg(key) {
  const c = prog.ch[key] || (prog.ch[key] = {});
  c.s = c.s || {}; c.w = c.w || {}; c.bm = c.bm || {};
  c.pa = c.pa || 0; c.pc = c.pc || 0;
  c.ex = c.ex || {};
  return c;
}
function exProg(key, mode) {
  const c = chProg(key);
  return c.ex[mode] || (c.ex[mode] = { n: 0, best: 0, last: null, passed: false, target: EXAM(mode).pass, hist: [] });
}
function touchStreak() {
  const t = today();
  if (prog.streak.last === t) return;
  const ys = new Date(Date.now() - 86400000 + 216e5).toISOString().slice(0, 10);
  // streak only counts days with practice; it is advanced in recordAnswer
  if (prog.streak.last !== ys && prog.streak.last !== t) prog.streak.n = prog.streak.n && prog.streak.last ? prog.streak.n : 0;
}
addEventListener('hashchange', screenShown);
let warnedAt = 0;
function recordAnswer(key, q, picked, gapSec) {
  const c = chProg(key);
  const ok = picked === q.ans;
  if (q.topic) {
    c.tp = c.tp || {};
    const st = c.tp[q.topic] || [0, 0];
    st[0]++;
    if (ok) st[1]++;
    c.tp[q.topic] = st;
  }
  const t = today();
  if (prog.streak.last !== t) {
    // the streak moves on (a Streak Shield saves it after one missed day: streak.js)
    const st = stepStreak(prog);
    if (st.saved) toast('🛡️ STREAK SHIELD — গতকাল বাদ গিয়েছিল, শিল্ড তোমার টানা দিনের ধারা বাঁচিয়েছে!', 'ok');
    else if (st.shieldGot) toast(`🛡️ টানা ${toBn(prog.streak.n)} দিন — একটা STREAK SHIELD পেলে!`, 'ok');
  }
  prog.days[t] = (prog.days[t] || 0) + 1;
  // XP, the weekly exam and the leaderboard count only answers that were really tried
  const tried = judge(ok, Number((settings.xp || {}).fastSec ?? 4), gapSec);
  const counts = tried && firstToday(prog, t, q.id, ok) && !learnedLately(c, q.id, ok, Number((settings.xp || {}).repeatDays ?? 7));
  prog.good = prog.good || {};
  prog.good[t] = (prog.good[t] || 0) + (counts ? 1 : 0);
  for (const d of Object.keys(prog.good).sort().slice(0, -120)) delete prog.good[d];
  if (tried) noteWeek(prog, key, q.id); // revising last week's questions still counts for the Friday exam (they are distinct within the week)
  if (!tried && Date.now() - warnedAt > 10 * 60000) { warnedAt = Date.now(); toast('একটু পড়ে উত্তর দাও — খুব দ্রুত আন্দাজে দেওয়া উত্তর পয়েন্টে গোনা হয় না'); }
  const keys = Object.keys(prog.days).sort();
  while (keys.length > 120) delete prog.days[keys.shift()];
  prog.tot.a++;
  if (tried && mark(c, q.id, ok)) {
    prog.red = prog.red || {};
    prog.red[t] = (prog.red[t] || 0) + 1;
    for (const d of Object.keys(prog.red).sort().slice(0, -120)) delete prog.red[d];
  }
  if ((prog.days[t] || 0) === 150 || (new Date(Date.now() + 216e5).getUTCHours() < 5 && (prog.days[t] || 0) === 20)) toast('অনেক পড়েছ! একটু বিশ্রাম নাও, পানি খাও — ঘুমিয়ে পড়লে মনে থাকে বেশি।', 'ok');
  plus.countAnswer(ok, !tried);
  if (ok) {
    prog.tot.c++;
    // right answers by day (the monthly report card: how many of the month's answers were right)
    prog.okd = prog.okd || {};
    prog.okd[t] = (prog.okd[t] || 0) + 1;
    for (const d of Object.keys(prog.okd).sort().slice(0, -120)) delete prog.okd[d];
    c.s[q.id] = 1;
    delete c.w[q.id];
  } else {
    c.w[q.id] = (c.w[q.id] || 0) + 1;
  }
  c.t1 = Date.now();
  if (!c.t0) c.t0 = c.t1;
  return ok;
}

let saveTimer = null;
function saveSoon(delay = 1500) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, delay);
}
async function saveNow() {
  clearTimeout(saveTimer);
  if (!user || !prog) return;
  try {
    await S.saveProgress(user.uid, prog);
    await S.saveProfile(user.uid, { lastActive: Date.now(), summary: summary() });
  } catch (e) { console.warn('save failed', e); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });

function summary() {
  let passed = 0;
  for (const c of Object.values(prog.ch)) if (c.ex && Object.values(c.ex).some((x) => x.passed)) passed++;
  return { answered: prog.tot.a, correct: prog.tot.c, tests: prog.tot.t, passed };
}

function chapterPct(key) {
  const count = (index[key] || {}).count || 0;
  if (!count) return 0;
  const c = prog.ch[key];
  const solved = c ? Object.keys(c.s || {}).length : 0;
  return Math.min(100, (solved / count) * 100);
}
const isPassed = (key) => {
  const c = prog.ch[key];
  return !!(c && c.ex && Object.values(c.ex).some((x) => x.passed));
};
// one active chapter per subject and standard
const lockKeyOf = (key) => { const { ck, track, ver } = splitBank(key); return ck.split('_').slice(0, 2).join('_') + '.' + track + '.' + ver; };
// Bangla or English Version: chosen once, decides which MCQ banks the student sees
const curVer = () => (profile.ver === 'en' ? 'en' : 'bn');
// The test lock (a subject's other chapters waiting until the running chapter's test is passed) is off:
// every chapter's model test is always open. prog.locks still marks the running chapter for the home page.
function lockedBy() { return null; }

async function getQs(key) {
  if (!qCache[key]) {
    // a student's account lists each chapter before reading it (the server limits new chapters a day)
    if (user && !staffUser) {
      setOpenCap((settings || {}).chapterDayLimit);
      const before = todayLeft();
      await ensureOpen(key);
      const left = todayLeft();
      // warn a little before the daily cap, so nobody is stopped by surprise
      if (left !== null && left !== before && [10, 5, 3, 1, 0].includes(left)) {
        toast(left ? `আজ আর ${toBn(left)}টি নতুন অধ্যায় খুলতে পারবে। আগে খোলা অধ্যায় যতবার খুশি পড়া যাবে।` : 'আজকের শেষ নতুন অধ্যায় খুললে। আগে খোলা অধ্যায় যতবার খুশি পড়া যাবে, নতুন অধ্যায় কাল আবার।');
      }
    }
    qCache[key] = await S.getQuestions(key);
  }
  return qCache[key];
}

// ---------------- onboarding: level, group, goal ----------------
// The goal sets the default standard: HSC exam -> board, admission -> that admission standard.
function renderOnboarding(fromProfile = false) {
  hideNav();
  setTop(fromProfile ? 'আমার লক্ষ্য' : 'শুরু করার আগে', fromProfile);
  $('#menuBtn').classList.toggle('hidden', !fromProfile);
  // most students: Bangla version and the board exam, so those are already chosen
  const st = { ver: profile.ver || 'bn', level: profile.level || '', group: profile.group || '', track: profile.track || 'board' };
  const chip = (attr, id, on, text, sub = '') => `<button type="button" data-${attr}="${id}" class="${on ? 'on' : ''}">${text}${sub ? `<small>${sub}</small>` : ''}</button>`;
  const draw = () => {
    const goals = st.level === 'hsc' && st.group ? tracksFor('hsc', st.group) : [];
    const ready = st.level && st.group;
    root.innerHTML = `<div class="auth-box ob">
      <div class="ob-head"><img src="icons/logo-192.png" alt=""><div>
        <h1>${fromProfile ? 'তোমার লক্ষ্য বদলাও' : `স্বাগতম, ${esc((profile.name || '').split(' ')[0])}!`}</h1>
        <p>শুধু দুটো জিনিস বেছে নাও, তারপর পড়া শুরু।</p></div></div>
      <div class="card ob-step ${st.level ? 'done' : 'now'}"><h3><b>১</b> তুমি কোন পরীক্ষা দেবে?</h3>
        <div class="ob-chips two">${chip('lv', 'ssc', st.level === 'ssc', 'SSC', 'নবম-দশম')}${chip('lv', 'hsc', st.level === 'hsc', 'HSC', 'একাদশ-দ্বাদশ')}</div></div>
      <div class="card ob-step ${st.group ? 'done' : st.level ? 'now' : 'off'}"><h3><b>২</b> তোমার বিভাগ কোনটি?</h3>
        <div class="ob-chips">${['science', 'humanities', 'business'].map((g) => chip('gr', g, st.group === g, GROUPS[g])).join('')}</div></div>
      ${goals.length > 1 ? `<div class="card ob-step done"><h3>ভর্তি প্রস্তুতি নিতে চাও? <small>না চাইলে বোর্ডই থাকুক</small></h3>
        <div class="ob-chips">${goals.map((t) => chip('tr', t.id, st.track === t.id, esc(t.short))).join('')}</div></div>` : ''}
      <details class="card ob-ver" ${st.ver === 'en' ? 'open' : ''}><summary>ভার্সন: <b>${st.ver === 'en' ? 'English Version' : 'বাংলা ভার্সন'}</b> <span>বদলাও</span></summary>
        <div class="ob-chips two">${Object.values(VERSIONS).map((v) => chip('ver', v.id, st.ver === v.id, esc(v.name))).join('')}</div></details>
      <button class="btn block big" id="obGo" ${ready ? '' : 'disabled'}>${fromProfile ? 'সেভ করো' : ready ? 'পড়া শুরু করি' : 'উপরের দুটো বেছে নাও'}</button>
    </div>`;
    $$('[data-ver]').forEach((b) => b.onclick = () => { st.ver = b.dataset.ver; draw(); });
    $$('[data-lv]').forEach((b) => b.onclick = () => { st.level = b.dataset.lv; st.track = 'board'; draw(); });
    $$('[data-gr]').forEach((b) => b.onclick = () => {
      st.group = b.dataset.gr;
      if (st.level !== 'hsc' || !tracksFor('hsc', st.group).some((t) => t.id === st.track)) st.track = 'board';
      draw();
    });
    $$('[data-tr]').forEach((b) => b.onclick = () => { st.track = b.dataset.tr; draw(); });
    $('#obGo').onclick = async () => {
      if (st.level === 'ssc') st.track = 'board';
      Object.assign(profile, st);
      await S.saveProfile(user.uid, { ver: st.ver, level: st.level, group: st.group, track: st.track });
      langFollow(st.ver, { chosen: true });
      $('#menuBtn').classList.remove('hidden');
      toast('ঠিক আছে! এবার একটা বিষয় বেছে নাও', 'ok');
      if (fromProfile) go('#/'); else route();
    };
  };
  draw();
}

// the standard the student is working in now
function curTrack() {
  const ok = tracksFor(profile.level || 'ssc', profile.group);
  return ok.some((t) => t.id === profile.track) ? profile.track : 'board';
}
async function setTrack(id) {
  profile.track = id;
  await S.saveProfile(user.uid, { track: id });
}

// ---------------- mobile number ----------------
// Login accepts an email or a mobile number; a number is looked up to its account's email.
async function toEmail(input) {
  if (!looksLikePhone(input)) return input;
  const p = normalizePhone(input);
  if (!p) throw new Error('মোবাইল নম্বরটি সঠিক নয়। 01XXXXXXXXX এভাবে লেখো।');
  const em = await S.emailForPhone(p);
  if (!em) throw new Error('এই মোবাইল নম্বরে কোনো অ্যাকাউন্ট নেই। ইমেইল দিয়ে লগইন করো বা নতুন অ্যাকাউন্ট খোলো।');
  return em;
}

// Every account needs its own mobile number (one number = one account).
function renderPhoneStep(fromProfile = false) {
  hideNav();
  setTop(fromProfile ? 'মোবাইল নম্বর' : 'মোবাইল নম্বর দাও', fromProfile);
  $('#menuBtn').classList.toggle('hidden', !fromProfile);
  root.innerHTML = `<div class="auth-box">
    <div class="brand-hero"><img src="icons/logo-192.png" alt="" style="width:84px;height:84px">
      <h1 style="font-size:22px;margin-top:8px">${fromProfile ? 'মোবাইল নম্বর বদলাও' : 'তোমার মোবাইল নম্বর'}</h1>
      <p class="muted">${fromProfile ? 'নতুন নম্বর দিলে পুরনোটা দিয়ে আর লগইন করা যাবে না।' : 'এটা ছাড়া এগোনো যাবে না। পরে ইমেইলের বদলে এই নম্বর দিয়েও লগইন করতে পারবে।'}</p></div>
    <div class="card">
      <label class="field"><span>মোবাইল নম্বর</span><input id="ph" type="tel" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc(fromProfile ? profile.phone || '' : '')}"></label>
      ${fromProfile ? '' : WA_PICK}
      <p class="muted small">একটি নম্বর শুধু একটি অ্যাকাউন্টে ব্যবহার করা যায়।</p>
      <button class="btn block big" id="phGo" style="margin-top:12px">${fromProfile ? 'সেভ করো' : 'এগিয়ে যাও'}</button>
      ${fromProfile ? '' : '<div class="row-end" style="margin-top:8px"><button class="linkbtn" id="phOut">অন্য অ্যাকাউন্টে লগইন করো</button></div>'}
    </div></div>`;
  const save = async () => {
    const p = normalizePhone($('#ph').value);
    if (!p) return toast('সঠিক মোবাইল নম্বর দাও, যেমন 01712345678', 'bad');
    const btn = $('#phGo');
    btn.disabled = true;
    try {
      const wa = readWa(p);
      await S.claimPhone(user.uid, p, user.email || profile.email || '', profile.phone);
      profile.phone = p;
      if (!profile.whatsapp) { profile.whatsapp = wa; await S.saveProfile(user.uid, { whatsapp: wa }); }
      toast('মোবাইল নম্বর যুক্ত হয়েছে', 'ok');
      $('#menuBtn').classList.remove('hidden');
      if (fromProfile) go('#/profile');
      else if (needSetup()) renderOnboarding();
      else route();
    } catch (e) {
      btn.disabled = false;
      toast(e.message, 'bad');
    }
  };
  $('#phGo').onclick = save;
  bindWa();
  $('#ph').onkeydown = (e) => { if (e.key === 'Enter') save(); };
  if ($('#phOut')) $('#phOut').onclick = async () => { if (await askLogout()) S.signOut(); };
}

// ---------------- auth ----------------
let pendingName = null;
let pendingPhone = null;
let pendingWa = null;
// "the same number is my WhatsApp": ticked unless the student says otherwise
const WA_PICK = '<label class="check"><input type="checkbox" id="waSame" checked> এই নম্বরেই আমার WhatsApp আছে</label><label class="field" id="waBox" hidden><span>WhatsApp নম্বর</span><input id="wa" type="tel" inputmode="tel" placeholder="01XXXXXXXXX"></label>';
const bindWa = () => { const c = $('#waSame'); if (c) c.onchange = () => { $('#waBox').hidden = c.checked; if (!c.checked) $('#wa').focus(); }; };
// the WhatsApp number from the form, or "phone" when the box stays ticked
function readWa(phone) {
  if (!$('#waSame') || $('#waSame').checked) return phone;
  const w = normalizePhone($('#wa').value);
  if (!w) throw new Error('সঠিক WhatsApp নম্বর দাও, যেমন 01712345678');
  return w;
}
// an account made with only a mobile number has this stand-in address; it is never shown or mailed
const PHONE_DOMAIN = '@phone.orbitacademyonline.com';
// Facebook / Messenger / Instagram / TikTok open links in their own view, where Google blocks sign-in
const inAppView = () => /FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|musical_ly|Snapchat|Line\//i.test(navigator.userAgent || '');
function renderAuth(mode = 'login') {
  hideNav();
  setTop(APP_NAME, false);
  document.body.classList.add('landing');
  root.className = '';
  const partner = mode === 'login' && (sessionStorage.getItem(AFTER_LOGIN) || '').startsWith('#/partner');
  root.innerHTML = `<a class="back-shop" href="#/">${ic('back')} কোর্স ও বইয়ের পাতায় ফিরে যাও</a>
    ${sessionStorage.getItem(AFTER_LOGIN) && !partner ? `<div class="card demo-note small" style="max-width:520px;margin:0 auto 12px">${(sessionStorage.getItem(AFTER_LOGIN) || '').startsWith('#/battle/join/') ? '⚔️ বন্ধুর চ্যালেঞ্জ খেলতে অ্যাকাউন্ট খোলো বা লগইন করো। হয়ে গেলেই সোজা খেলায় ফিরে যাবে।' : sessionStorage.getItem(AFTER_LOGIN) === '#/battle/friends' ? '🤝 বন্ধুর লিংক থেকে এসেছ। অ্যাকাউন্ট খোলো বা লগইন করো, তাহলেই তোমরা বন্ধু হয়ে যাবে।' : `${ic('lock')} কেনা বা বুক করতে লগইন লাগবে। লগইন করলে তুমি যে পাতায় ছিলে সেখানেই ফিরে যাবে।`}</div>` : ''}
    <div class="ax">
    <div class="ax-form">
      <div class="ax-brand"><img src="icons/logo-192.png" alt=""><b>${APP_NAME}</b></div>
      <h2>${mode === 'signup' ? 'নতুন অ্যাকাউন্ট খোলো' : partner ? 'পার্টনার লগইন' : 'আবার স্বাগতম 👋'}</h2>
      <p class="ax-sub">${mode === 'signup' ? 'এক মিনিটেই শুরু — নাম, মোবাইল নম্বর আর একটা পাসওয়ার্ড দাও।' : partner ? 'পার্টনার অ্যাকাউন্টের মোবাইল নম্বর আর পাসওয়ার্ড দিন।' : 'মোবাইল নম্বর আর পাসওয়ার্ড দিয়ে ঢোকো।'}</p>
      ${mode === 'signup' ? `<label class="field ax-f"><span>তোমার নাম</span><span class="ax-in">${ic('user')}<input id="nm" autocomplete="name" placeholder="পুরো নাম"></span></label>
      <label class="field ax-f"><span>মোবাইল নম্বর</span><span class="ax-in">${ic('phone')}<input id="mb" type="tel" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX"></span></label>${WA_PICK}` : ''}
      ${mode === 'login' ? `<label class="field ax-f"><span>মোবাইল নম্বর (বা ইমেইল)</span><span class="ax-in">${ic('phone')}<input id="em" type="text" inputmode="tel" autocomplete="username" placeholder="01XXXXXXXXX"></span></label>` : ''}
      <label class="field ax-f"><span>পাসওয়ার্ড ${mode === 'signup' ? '<small>(কমপক্ষে ৬ অক্ষর)</small>' : ''}</span><span class="ax-in">${ic('lock')}<input id="pw" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" placeholder="••••••"></span></label>
      ${mode === 'login' ? '<div class="ax-forgot"><button type="button" class="linkbtn" id="forgot">পাসওয়ার্ড ভুলে গেছি?</button></div>' : ''}
      ${mode === 'signup' ? `<details class="auth-more"><summary>ইমেইল যোগ করো (ইচ্ছা হলে)</summary>
        <label class="field ax-f"><span>ইমেইল</span><span class="ax-in">${ic('mail')}<input id="em" type="email" autocomplete="email" placeholder="name@example.com"></span></label>
        </details>` : ''}
      <button class="btn block big ax-go" id="go">${mode === 'signup' ? 'অ্যাকাউন্ট খুলুন' : 'লগইন'}</button>
      ${S.mode === 'firebase' ? (inAppView() ? `<div class="ax-or"><span>অথবা</span></div><div class="gg-note"><b>Google লগইন এই ব্রাউজারে চলে না</b><span>Facebook বা Messenger-এর ভেতরের ব্রাউজারে Google সাইন-ইন বন্ধ থাকে। ইমেইল দিয়ে অ্যাকাউন্ট খুলুন, অথবা Chrome-এ খুলে Google দিয়ে ঢুকুন।</span><button class="btn ghost block" id="ggOpen">Chrome-এ খুলুন</button></div>` : `<div class="ax-or"><span>অথবা</span></div><button class="btn ghost block ax-gg" id="gg"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Google দিয়ে চালিয়ে যাও</button>`) : ''}
      <p class="ax-switch">${mode === 'signup' ? 'আগেই অ্যাকাউন্ট আছে?' : 'অ্যাকাউন্ট নেই?'} <button type="button" class="linkbtn" data-m="${mode === 'signup' ? 'login' : 'signup'}">${mode === 'signup' ? 'লগইন করো' : 'নতুন অ্যাকাউন্ট খোলো'}</button></p>
    </div>
    <aside class="ax-side" aria-hidden="true">
      <div class="ax-side-in">
        <img src="icons/logo-192.png" alt="">
        <h3>MCQ-তে হও সেরা</h3>
        <p>SSC ও HSC-এর অধ্যায়ভিত্তিক প্র্যাকটিস আর মডেল টেস্ট — এক জায়গায়।</p>
        <ul><li>${ic('check')}অধ্যায় ও টপিক ধরে প্র্যাকটিস</li><li>${ic('check')}বোর্ড মানের মডেল টেস্ট</li><li>${ic('check')}প্রতিটি উত্তরের ব্যাখ্যা</li><li>${ic('check')}নিজের অগ্রগতি দেখো</li></ul>
      </div>
    </aside>
  </div>
  <p class="foot">© ${new Date().getFullYear()} Orbit Academy</p>`;
  $$('[data-m]').forEach((b) => b.onclick = () => go(partner ? '#/partner/join' : '#/' + b.dataset.m));
  // after a book order the sign-up form already has the order's mobile number (the course opens for it)
  try { const ph = sessionStorage.getItem('orbit_signup_phone'); if (ph && $('#mb') && !$('#mb').value) $('#mb').value = ph; } catch { /* private mode */ }
  const submit = async () => {
    const btn = $('#go');
    btn.disabled = true;
    try {
      const em = $('#em').value.trim();
      const pw = $('#pw').value;
      if (mode === 'signup') {
        const nm = $('#nm').value.trim();
        if (!nm) throw new Error('তোমার নাম লেখো।');
        const ph = normalizePhone($('#mb').value);
        if (!ph) throw new Error('সঠিক মোবাইল নম্বর দাও, যেমন 01712345678');
        if (pw.length < 6) throw new Error('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দাও।');
        if (await S.emailForPhone(ph)) throw new Error('এই নম্বরে আগেই অ্যাকাউন্ট আছে। "লগইন" থেকে ঢোকো।');
        // no SMS code to open an account: the number can be checked later from the profile (optional)
        pendingName = nm;
        pendingWa = readWa(ph);
        pendingPhone = ph;
        const u = await S.signUp(nm, em || ph + PHONE_DOMAIN, pw);
        await S.saveProfile(u.uid, { name: nm, email: em, createdAt: Date.now() });
        pixel.registered();
        an.hit('signup', { always: true });
      } else {
        await S.signIn(await toEmail(em), pw);
      }
    } catch (e) {
      toast(e.message, 'bad');
      btn.disabled = false;
    }
  };
  showable(root);
  import('./pages.js').then(async (m) => m.footer($('.landing-wrap')?.parentElement, await m.siteInfo(S))).catch(() => {});
  $('#go').onclick = submit;
  bindWa();
  $('#pw').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  if ($('#forgot')) $('#forgot').onclick = async () => {
    const em = $('#em').value.trim();
    // with SMS on, a window asks for the number step by step, whatever is (or isn't) typed here
    const cfg = S.sendOtp ? await S.getAppSettings().catch(() => ({})) : {};
    if (cfg.otpOn) return (await import('./reset-sms.js')).smsReset(S, em, async (ph, np) => S.signIn(await toEmail(ph), np).catch((e) => toast(e.message, 'bad')));
    if (!em) return toast('আগে ইমেইল বা মোবাইল নম্বর লেখো', 'bad');
    try {
      const to = await toEmail(em);
      if (to.endsWith(PHONE_DOMAIN)) return toast(`এই অ্যাকাউন্টে ইমেইল নেই। ${ORG.whatsapp} নম্বরে WhatsApp করো।`, 'bad');
      await S.resetPassword(to); toast('পাসওয়ার্ড রিসেটের লিংক ইমেইলে পাঠানো হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  };
  if ($('#gg')) $('#gg').onclick = async () => { try { await S.signInGoogle(); } catch (e) { toast(e.message, 'bad'); } };
  if ($('#ggOpen')) $('#ggOpen').onclick = () => {
    const u = location.host + location.pathname + location.search;
    if (/android/i.test(navigator.userAgent)) location.href = 'intent://' + u + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(location.origin + '/') + ';end';
    else toast('উপরে বা নিচে ⋯ চাপো, তারপর "Open in browser" বা "Safari-তে খোলো" বেছে নাও', 'ok');
  };
}

// ---------------- chrome ----------------
function setTop(title, back) {
  // the bottom bar's own pages need no back button
  const page = location.hash.replace(/^#\/?/, '').split('/')[0];
  if (['learn', 'review', 'wallet', 'profile', 'shop', 'courses'].includes(page) && user && !$('#bnav').classList.contains('hidden')) back = false;
  $('#title').textContent = title;
  $('#backBtn').classList.toggle('hidden', !back);
  document.title = title === APP_NAME ? 'Orbit Academy | HSC ও SSC MCQ প্র্যাকটিস, মডেল টেস্ট, কোর্স ও বই' : `${title} — ${APP_NAME}`;
}

function openMenu() {
  if (!user || !profile) return;
  const old = $('.menu');
  if (old) { old.remove(); return; }
  const m = h(`<div class="menu">
    <div class="who" style="display:flex;gap:10px;align-items:center">${avatarHtml(40)}<div style="min-width:0"><b>${esc(profile.name || '')}</b><br><span class="muted small">${esc(profile.phone || user.email || '')}</span></div></div>
    <span class="menu-h">পড়াশোনা</span>
    <button data-a="home">${ic('home')} হোম</button>
    <button data-a="mock">${ic('clock')} বোর্ড মক পরীক্ষা</button>
    <button data-a="ask">${ic('chat')} ভাইয়া-আপুকে প্রশ্ন</button>
    <button data-a="arena">${ic('trophy')} খেলা ও চ্যালেঞ্জ</button>
    <button data-a="counsel">${ic('video')} কাউন্সেলিং (BUET/মেডিকেল)</button>
    <button data-a="points">${ic('sparkle')} আমার পয়েন্ট (XP)</button>
    <button data-a="ranking">${ic('trophy')} লিডারবোর্ড</button>
    <button data-a="review">${ic('refresh')} রিভিশন</button>
    <button data-a="growth">${ic('target')} আমার প্রোগ্রেস</button>
    <button data-a="hall">${ic('trophy')} সম্মাননা</button>
    <button data-a="rules">${ic('book')} নিয়মকানুন</button>
    <span class="menu-h">কেনা ও পেমেন্ট</span>
    <button data-a="wallet">${ic('wallet')} ওয়ালেট ও সাবস্ক্রিপশন</button>
    <button data-a="courses">${ic('play')} কোর্স</button>
    <button data-a="orders">${ic('truck')} আমার অর্ডার</button>
    <button data-a="tickets">${ic('ticket')} আমার টিকেট</button>
    <span class="menu-h">অ্যাকাউন্ট</span>
    ${staffUser ? `<button data-a="admin">${ic('sliders')} <b>অ্যাডমিন প্যানেল</b></button>` : ''}
    <button data-a="profile">${ic('user')} আমার প্রোফাইল</button>
    <button data-a="events">${ic('megaphone')} ক্যাম্পেইন ও ঘোষণা</button>
    <button data-a="contact">${ic('chat')} যোগাযোগ</button>
    <button data-a="theme">${ic('moon')} ডার্ক/লাইট মোড</button>
    ${window.matchMedia('(display-mode: standalone)').matches ? '' : `<button data-a="install">${ic('download')} অ্যাপ ইনস্টল করুন</button>`}
    <button data-a="pass">${ic('lock')} পাসওয়ার্ড</button>
    <button data-a="out">${ic('back')} লগআউট</button></div>`);
  document.body.appendChild(m);
  const close = (e) => { if (!m.contains(e.target) && e.target !== $('#menuBtn')) { m.remove(); document.removeEventListener('click', close); } };
  setTimeout(() => document.addEventListener('click', close), 0);
  m.onclick = async (e) => {
    const a = e.target.closest('[data-a]');
    if (!a) return;
    m.remove();
    document.removeEventListener('click', close);
    if (a.dataset.a === 'home') go('#/');
    if (a.dataset.a === 'admin') location.href = `admin.html${location.search}`;
    if (a.dataset.a === 'tickets') go('#/tickets');
    if (['wallet', 'events', 'hall', 'review', 'growth', 'courses', 'orders', 'points', 'ranking', 'counsel', 'arena', 'mock', 'ask', 'rules'].includes(a.dataset.a)) go('#/' + a.dataset.a);
    if (a.dataset.a === 'contact') go('#/page/contact');
    if (a.dataset.a === 'profile') go('#/profile');
    if (a.dataset.a === 'theme') setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    if (a.dataset.a === 'install') { installApp(); }
    if (a.dataset.a === 'out') { if (!(await askLogout())) return; await saveNow(); await S.signOut(); location.hash = ''; }
    if (a.dataset.a === 'pass') passwordWindow(S, user.email);
  };
}

// ---------------- router ----------------
let leaveGuard = null;
// an influencer partner comes for the dashboard only: no exam, group or WhatsApp questions on the way to it
const onPartner = () => /^#\/partner(\/|\?|$)/.test(location.hash);
const needSetup = () => !onPartner() && (!profile.ver || !profile.level || !profile.group || !profile.track);
function route() {
  window.__orbitApp = true;
  if (!memberOk) return;
  if (needSetup()) return renderOnboarding(); // left the partner page for the student side
  if (leaveGuard) { const g = leaveGuard; leaveGuard = null; g(); }
  landing.stopLanding();
  lpage.stopLp();
  pixel.pageView();
  document.body.classList.remove('landing');
  root.className = 'wrap';
  window.scrollTo(0, 0);
  // wallet, campaigns and the WhatsApp number come once, after the first setup steps
  if (!plusReady) {
    root.innerHTML = '<div class="spinner"></div>';
    plus.setIdle((settings.xp || {}).idleSec);
  plus.initPlus(plusCtx).catch((e) => console.warn('plus', e)).finally(() => {
    claimInstallGift();
    claimRefer();
      plusReady = true;
      if (!user || !profile) return; // logged out meanwhile
      if (plus.needWhatsApp() && !onPartner()) plus.renderWhatsAppStep(); else route();
    });
    return;
  }
  rememberCoupon();
  const parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
  if (!staffUser) an.page(parts);
  if (/^(shop|book|lp)$/.test(parts[0] || '')) trust.startBuyPopups(); else trust.stopBuyPopups();
  // the game zone shows the bar on its pages to look around, never while a game is played
  setNav(parts[0] === 'battle' && parts[1] && !['chars', 'gems', 'trophies', 'card', 'wboss', 'league'].includes(parts[1]) ? 'play' : parts[0] || '');
  const resumeExam =JSON.parse(localStorage.getItem('mcqpro_exam_' + user.uid) || 'null');
  if (resumeExam && parts[0] !== 'exam') { go(`#/exam/${resumeExam.key}/${resumeExam.mode}`); return; }
  if (full.runningFull() && parts[0] !== 'fullx') { go('#/fullx'); return; }
  const runTex = tex.runningTex();
  if (runTex && !(parts[0] === 'texx' && parts[1] === runTex.eid)) { go('#/texx/' + runTex.eid); return; }
  // free chapters / subscription: ask before a chapter opens
  // (a chapter that does not exist is not asked about: its page sends the student home)
  if ((parts[0] === 'c' || parts[0] === 'practice') && parts[1] && index[parts[1]] && plusReady && !plus.access(parts[1]).ok) {
    root.innerHTML = '<div class="spinner"></div>';
    plus.guardChapter(parts[1]).then((ok) => { if (ok) route(); else if (history.length > 1) history.back(); else go('#/'); });
    return;
  }
  document.body.classList.toggle('browse', ['', 'courses', 'shop', 'book', 'app', 'learn', 'cl', 'course'].includes(parts[0] || '') && !(parts[0] === 'course' && parts[2]));
  switch (parts[0]) {
    case 's': return renderSubject(parts[1], parts[2]);
    case 'c': return renderChapter(parts[1], parts[2] || '');
    case 'practice': return renderPractice(parts[1], parts[2] || 'all');
    case 'exam': return renderExam(parts[1], parts[2]);
    case 'full': return full.renderFullSetup(parts[1], parts[2]);
    case 'fullx': return full.renderFullExam();
    case 'tex': return parts[1] ? tex.renderTex(parts[1]) : tex.renderTexList();
    case 'texx': return tex.renderTexRun(parts[1]);
    case 'tickets': return renderTickets();
    case 'wallet': return plus.renderWallet();
    case 'events': return plus.renderEvents();
    case 'ev': return plus.renderEvent(parts[1]);
    case 'evx': return plus.renderEventExam(parts[1]);
    case 'hall': return plus.renderHall();
    case 'plan': { setTop('পড়ার প্ল্যান', true); return renderPlan(root, { examDate: myExamDate(), examName: profile.examDate ? profile.examName : `${(profile.level || 'hsc').toUpperCase()} বোর্ড পরীক্ষা`, chapters: planChapters(), go, setDate: () => study.bindCountdown(() => route()) }); }
    case 'weekly': setTop('সাপ্তাহিক পরীক্ষা', true); return renderWeekly(root, { S, level: profile.level || 'hsc', save: saveNow, prog });
    case 'ranking': setTop('লিডারবোর্ড', true); return renderRanking(root, { S, level: profile.level || 'hsc' });
    case 'points': setTop('আমার পয়েন্ট', true); return renderPoints(root, { S, uid: user.uid, save: saveNow, name: profile.name });
    case 'daily': return study.renderDaily();
    case 'learn': return shop.renderLearn();
    case 'courses': return shop.renderCourses(parts[1] === 'mine');
    case 'admission': return import('./admission.js').then((m) => m.renderAdmission({ root, setTop, S, go, user }, parts[1] || '', parts[2] || '')).catch((e) => { root.innerHTML = `<div class="card empty-state">পাতাটা খোলা যায়নি (${esc(e.message)})।<br><button class="btn" onclick="location.reload()">আবার চেষ্টা করো</button></div>`; });
    case 'course': return shop.renderCourse(parts[1], parts[2]);
    case 'app': return installPage();
    case 'cert': return shop.renderCert(parts[1]);
    case 'cl': return shop.renderCourseLanding(parts[1]);
    case 'free': return shop.renderFreeTest(parts[1]);
    case 'shop': return bookshop.renderShop();
    case 'book': return bookshop.renderBook(parts[1]);
    case 'cart': return bookshop.renderCart();
    case 'hm': return import('./hm-offer.js').then((m) => m.renderHmOffer());
    case 'partner': // influencer partners; the sample page (…/demo) is open to everyone
      if (parts[1] === 'demo') return import('./partner.js').then((m) => m.renderPartner(root, { S, setTop, demo: true }));
      return import('./partner.js').then((m) => m.renderPartner(root, { S, setTop, user, guide: parts[1] === 'guide', income: parts[1] === 'income', join: { name: profile.name } }));
    case 'hm-return': return import('./hm-offer.js').then((m) => m.renderHmReturn());
    case 'lp': return lpage.renderLp(parts[1]);
    case 'track': return shopx.renderTrack(parts[1]);
    case 'privacy': return go('#/page/privacy');
    case 'page': return import('./pages.js').then((m) => m.renderPage(S, root, parts[1], { setTop, staff: staffUser }));
    case 'parent': return import('./parent.js').then((m) => m.renderParent(parts[1], { S, root, setTop }));
    case 'gift': return import('./giftcode.js').then((m) => m.renderGift(parts[1], { S, root, setTop, user, settings, after: () => plus.refresh() }));
    case 'growth': return growth.renderGrowth();
    case 'rules': return Promise.all([import('./rules.js'), import('./campaigns.js')]).then(([m, cp]) => m.renderRules({ root, setTop, EXAM, TRACKS, tracksFor, profile, settings, freeLimit: cp.freeLimit, S }, parts[1] || ''));
    case 'ch': return growth.renderChallenge(parts[1]);
    case 'qr': { const [lv, sid, ...rest] = String(parts[1] || '').split('_'); return go('#/c/' + bankKey(chapterKey(lv, sid, rest.join('_')), curTrack(), curVer())); }
    case 'focus': return import('./growth-more.js').then((m) => m.renderFocus());
    case 'group': return import('./growth-more.js').then((m) => m.renderGroup(parts[1]));
    case 'orders': return shop.renderOrders();
    case 'tutors': return shop.renderTutors();
    case 'tutor': return shop.renderTutor(parts[1]);
    case 'classes': return shop.renderClasses();
    case 'mock': setTop('মক পরীক্ষা', true); return renderMock(root, { subjects: myBanks(), getQs, access: (k) => !plusReady || plus.access(k).ok, answer: (k, q, p, gap) => { recordAnswer(k, q, p, gap); saveSoon(); } });
    case 'ask': setTop('প্রশ্ন করো', true); return renderAsk(root, { S, user, profile, subjects: myBanks().map((x) => x.name), notifyTeam: (subj) => { for (const tid of ((settings && settings.ticketRoutes) || {})[subj.replace(/\s*(১ম|২য়)\s*পত্র\s*$/, '').trim()] || []) S.notify(tid, 'নতুন প্রশ্ন', `${profile.name || 'একজন ছাত্র'} · ${subj}`, 'tickets'); } });
    case 'battle': setTop('গেম জোন', true); return renderBattle(root, { S, uid: user.uid, chapters: planChapters(), access: (key) => !plusReady || plus.access(key).ok, record: recordBattle, prog, save: saveSoon, getQs: (key) => getQs(key), unlock: (key) => plus.guardChapter(key), go, topics: (key) => (index[key] || {}).topics || [], flush: () => saveNow(), level: profile.level || 'hsc', name: profile.name, sid: profile.sid, pay_ctx: { S, user, settings }, refreshWallet: () => plus.refresh() }, parts[1], parts[2]);
    case 'arena': setTop('খেলা ও চ্যালেঞ্জ', true); return renderArena(root, { S, uid: user.uid, level: profile.level || 'hsc', prog, chapters: planChapters(), go, save: saveNow, cfg: settings.xp || {} });
    case 'counsel': return renderCounsel({ get S() { return S; }, get user() { return user; }, get profile() { return profile; }, get settings() { return settings; }, get staff() { return staffUser; }, root, setTop, go, wallet: () => plus.walletInfo(), refreshWallet: () => plus.refresh() });
    case 'notifs': setTop('নোটিফিকেশন', true); return notes.renderNotes(root);
    case 'review': return study.renderReview();
    case 'revise': return study.renderRevise(parts[1] || 'wrong');
    case 'whatsapp': return plus.renderWhatsAppStep(true);
    case 'profile': renderProfile(); return showMyBadges();
    default: return renderHome();
  }
}

// ---------------- bottom navigation (phone-app style) ----------------
const NAV_ITEMS = { home: ['home', 'হোম'], review: ['refresh', 'রিভিশন'], book: ['book', 'বই'], course: ['video', 'কোর্স'], game: ['game', 'গেম'], wallet: ['wallet', 'ওয়ালেট'], profile: ['user', 'আমি'] };
const NAV_OF = { '': 'home', growth: 'home', ch: 'home', focus: 'home', group: 'home', s: 'home', c: 'home', full: 'home', tex: 'home', review: 'review', learn: 'profile', events: 'profile', ev: 'profile', hall: 'profile', courses: 'course', course: 'course', shop: 'book', book: 'book', cart: 'book', orders: 'profile', tutors: 'profile', tutor: 'profile', classes: 'profile', notifs: 'home', wallet: 'profile', battle: 'game', profile: 'profile', tickets: 'profile', whatsapp: 'profile' };
function setNav(page) {
  const nav = $('#bnav');
  if (!nav) return;
  const k = NAV_OF[page];
  // while answering questions the bar steps aside
  nav.classList.toggle('hidden', !k);
  document.body.classList.toggle('has-bnav', !!k);
  if (!nav.dataset.ready) {
    $$('[data-k]', nav).forEach((b) => {
      const [ic, label] = NAV_ITEMS[b.dataset.k];
      b.innerHTML = `${icon(ic)}<span>${label}</span>`;
      b.onclick = () => go(b.dataset.nav);
    });
    nav.dataset.ready = '1';
  }
  $$('[data-k]', nav).forEach((b) => b.classList.toggle('on', b.dataset.k === k));
}
const hideNav = () => { const n = $('#bnav'); if (n) n.classList.add('hidden'); document.body.classList.remove('has-bnav'); };

// ---------------- home ----------------
// A student sees only their level, common subjects + their own group, in the standard they chose.
const subjectVisible = (s) => s.group === 'common' || !profile.group || s.group === profile.group;
function levelSubjects(level, track) {
  const lv = cur.levels[level];
  if (!lv) return [];
  return lv.subjects
    .filter(subjectVisible)
    .map((s) => ({ s, chaps: s.chapters.filter((c) => index[bankKey(chapterKey(level, s.id, c.id), track, curVer())]) }))
    .filter((x) => x.chaps.length);
}
const SUBJ_ICONS = { physics: '⚛️', chemistry: '🧪', biology: '🧬', math: '➗', hmath: '📐', ict: '💻', bangla: '📖', english: '🔤', science: '', history: '🏛️', geography: '🌍', economics: '💹', civics: '⚖️', accounting: '🧾', finance: '🏦', business: '', management: '', marketing: '🏭', islam: '☪️', hindu: '🕉️', agri: '🌾', bgs: '🇧🇩', sociology: '👥', logic: '🧠', statistics: '', ihistory: '🕌' };
// first letter of the subject name (with its vowel sign), e.g. পদার্থবিজ্ঞান -> প
const monogram = (name0) => { const name = isEnUi() ? trUi(name0) : name0; return (name.match(/^[\u0980-\u09FF][\u09BE-\u09CC\u0981-\u0983]?|^[A-Za-z]/) || [name[0]])[0]; };
const iconOf = (id) => SUBJ_ICONS[id.replace(/[12]$/, '')] || SUBJ_ICONS[Object.keys(SUBJ_ICONS).find((k) => id.startsWith(k))] || '';

// standard switcher; never mixes standards, just changes which bank you work in
function trackBar(onPick, only) {
  const list = tracksFor(profile.level, profile.group).filter((t) => !only || only.includes(t.id));
  if (list.length < 2) return '';
  const now = curTrack();
  return `<div class="trackbar">${list.map((t) => `<button data-track="${t.id}" class="${t.id === now ? 'on' : ''}">${t.icon} ${esc(t.short)}</button>`).join('')}</div>`;
}
function bindTrackBar(after) {
  $$('[data-track]').forEach((b) => b.onclick = async () => {
    if (b.dataset.track === curTrack()) return;
    await setTrack(b.dataset.track);
    toast(`${TRACKS[b.dataset.track].name} — এখন শুধু এই মানের প্রশ্ন আসবে`, 'ok');
    after(b.dataset.track);
  });
}

// a few days before the subscription ends (and just after), one tap to renew
function planNotice() {
  const w = user ? plus.walletInfo() : null;
  if (!w || !w.planUntil || !paywallOn(settings)) return '';
  const left = Math.ceil((w.planUntil - Date.now()) / 86400000);
  if (left > 3 || left < -6) return '';
  return `<a class="card plan-end" href="#/wallet">${ic('clock')}<span class="grow"><b>${left > 0 ? `সাবস্ক্রিপশন আর ${toBn(left)} দিন আছে` : 'সাবস্ক্রিপশন শেষ হয়ে গেছে'}</b><small>${left > 0 ? 'এখন বাড়ালে বাকি দিনগুলো হারাবে না' : 'আবার নিলে সব অধ্যায় খুলে যাবে'}</small></span><span class="btn small">বাড়াও</span></a>`;
}

// every chapter of the student's level with how far it has gone, in book order
// the student's subjects with the question banks of their chapters
function myBanks() {
  const level = profile.level || 'ssc';
  const track = curTrack();
  return levelSubjects(level, track).map(({ s, chaps }) => ({ name: s.name, keys: chaps.map((c) => bankKey(chapterKey(level, s.id, c.id), track, curVer())) })).filter((x) => x.keys.length);
}
// battle answers count like practice: wrong ones go to revision
async function recordBattle(key, list) {
  const qs = new Map((await getQs(key)).map((q) => [q.id, q]));
  for (const x of list) {
    const q = qs.get(x.id);
    if (!q || x.pick < 0) continue;
    const t = today();
    const before = (prog.good || {})[t] || 0;
    const ok = recordAnswer(key, q, x.pick);
    const counted = ((prog.good || {})[t] || 0) - before;
    if (counted > 0) { prog.gm = prog.gm || {}; prog.gm[t] = (prog.gm[t] || 0) + counted; }
    const c = chProg(key);
    c.pa++;
    if (ok) c.pc++;
  }
  saveSoon();
}
function planChapters() {
  const level = (profile || {}).level || 'ssc';
  const track = curTrack();
  return levelSubjects(level, track).flatMap(({ s, chaps }) => chaps.map((c) => {
    const key = bankKey(chapterKey(level, s.id, c.id), track, curVer());
    return { key, name: c.name, subject: s.name, count: (index[key] || {}).count || 0, solved: Object.keys((prog.ch[key] || {}).s || {}).length, passed: isPassed(key) };
  }));
}

// a published exam pack (a combo course marked "শেষ প্রস্তুতি") is shown on the home page
async function packBanner(level) {
  const list = await S.listCached('courses', 'published', true).catch(() => []);
  const pack = list.find((c) => c.badge === 'শেষ প্রস্তুতি' && !c.demo && (!c.level || c.level === level));
  const slot = $('#packSlot');
  if (!pack || !slot) return;
  slot.innerHTML = `<a class="plan-card pack-card" href="#/course/${esc(pack.id)}"><span class="plan-ico">${icon('book')}</span><span class="grow"><b>${esc(pack.title)}</b><small>${pack.subDays ? `${toBn(pack.subDays)} দিন সব অধ্যায় ফ্রি সহ` : 'পরীক্ষার আগের পুরো প্রস্তুতি'}</small></span>${ic('next')}</a>`;
}

// one coloured part of the home page: a title that says what it is for, then its things
const zone = (hue, ico, title, note, right, body) => `<section class="hz" style="--zc:${hue}"><header class="hz-h"><span class="hz-i">${icon(ico)}</span><span class="grow"><b>${title}</b><small>${note}</small></span>${right}</header>${body}</section>`;
// last month's league champion, under the greeting (leaguePub/champ, written by functions/league.js)
function champLine(level) {
  if (!S.getOne) return;
  S.getOne('leaguePub', 'champ').then((c) => {
    const x = c && c[level === 'ssc' ? 'ssc' : 'hsc'];
    const at = $('.hello2');
    if (!x || !x.name || !at || $('#champLine')) return;
    const a = document.createElement('a');
    a.id = 'champLine'; a.className = 'champ-line'; a.href = '#/battle/league';
    a.innerHTML = `<span>👑</span><span class="grow"><small>গত মাসের লিগ চ্যাম্পিয়ন</small><b>${esc(x.name)}</b></span><em>${toBn(x.n)} পয়েন্ট${x.dist ? ` · ${esc(x.dist)}` : ''}</em>`;
    at.after(a);
  }).catch(() => {});
}
function renderHome() {
  $('#topnav').classList.add('hidden');
  setTop(APP_NAME, false);
  const level = profile.level || 'ssc';
  const track = curTrack();
  const subs = levelSubjects(level, track);
  // ভর্তি mode: HSC chapters in the admission standard, narrowed to the chosen unit's subjects
  const admMode = level !== 'ssc' && (profile.mode === 'adm' || (profile.track && profile.track !== 'board'));
  const acc = prog.tot.a ? Math.round((prog.tot.c / prog.tot.a) * 100) : 0;
  const todayN = prog.days[today()] || 0;
  const goal = profile.goal || 30;
  const streak = liveStreak(prog);
  const active = Object.entries(prog.locks).filter(([lk, key]) => lk.startsWith(level + '_') && lk.endsWith('.' + track + '.' + curVer()) && index[key] && !isPassed(key)).map(([, key]) => key);
  const weak = weakSpots(level, track);

  const hour = new Date(Date.now() + 216e5).getUTCHours();
  const greet = hour < 5 ? 'শুভ রাত্রি' : hour < 12 ? 'শুভ সকাল' : hour < 17 ? 'শুভ দুপুর' : 'শুভ সন্ধ্যা';
  // the one thing to do next: the chapter whose test is running, else the last one practised
  const mineKey = (key) => { const sb = splitBank(key); return sb.track === track && sb.ver === curVer() && sb.ck.startsWith(level + '_') && index[key]; };
  const lastKey = active[0] || Object.entries(prog.ch).filter(([key, c]) => mineKey(key) && c.t1 && !isPassed(key)).sort((a, b) => b[1].t1 - a[1].t1).map(([key]) => key)[0];
  const lastLoc = lastKey ? findChapter(cur, lastKey) : null;
  const goalPct = Math.min(100, (todayN / goal) * 100);
  // a new student sees only what is needed to begin: three steps and the subjects
  const newbie = prog.tot.a < 20 && !prog.tot.t && !localStorage.getItem(`orbit_guide_off_${user.uid}`);
  const stepNo = !Object.keys(prog.ch).length ? 1 : prog.tot.a < 10 ? 2 : 3;
  const guideStep = (n, title, text) => `<li class="${n < stepNo ? 'done' : n === stepNo ? 'now' : ''}"><b>${n < stepNo ? ic('check') : toBn(n)}</b><span><strong>${title}</strong><small>${text}</small></span></li>`;
  const guide = !newbie ? '' : `<section class="card guide"><h3>শুরু করো ৩টি ধাপে</h3><ol>
      ${guideStep(1, 'একটা বিষয় বেছে নাও', 'নিচের বিষয়গুলোর যেকোনোটায় চাপ দাও')}
      ${guideStep(2, 'অধ্যায় খুলে ১০টি প্রশ্ন করো', `উত্তরে চাপ দিলেই ঠিক-ভুল ও ব্যাখ্যা দেখবে (${toBn(Math.min(prog.tot.a, 10))}/১০)`)}
      ${guideStep(3, 'একটা মডেল টেস্ট দাও', 'অধ্যায়ের ভেতরে "মডেল টেস্ট"। পাস করলে পরের ধাপ')}
    </ol>
    <button class="btn block big" id="guideGo">${stepNo === 1 ? 'বিষয় দেখাও' : 'যেখানে ছিলে সেখানে যাও'}</button>
    <button type="button" class="linkbtn small" id="guideOff">বুঝেছি, আর দেখিও না</button></section>`;
  root.innerHTML = `
    ${staffUser ? `<a class="card admin-jump" href="admin.html${location.search}">${ic('sliders')}<span class="grow"><b>অ্যাডমিন প্যানেল খুলুন</b><small>বই, কোর্স, অর্ডার, ছাত্র ও হিসাব</small></span>${ic('next')}</a>` : ''}
    <section class="hello hello2">
      <div class="hh">
        <div class="hello-av">${avatarHtml(46)}</div>
        <div class="grow"><span class="hello-greet">${greet},</span><b class="hello-name">${esc((profile.name || '').split(' ')[0])} 👋</b></div>
        ${streak ? `<span class="streak hh-pill ${flame(streak).cls}" title="টানা ${toBn(streak)} দিন${shieldOn(prog) ? ' · শিল্ড ধারা বাঁচিয়ে রেখেছে' : ''}">${icon('fire')}<b>${toBn(streak)}</b> দিন</span>` : ''}
      </div>
      <div class="hb ${newbie ? 'hidden' : ''}">
        <div class="hb-goal">
          <div class="goal-ring big" style="--p:${goalPct}"><div><b>${toBn(todayN)}</b><span>/${toBn(goal)}</span></div></div>
          <div class="hb-gt"><small>আজকের লক্ষ্য</small><b class="today-h">${todayN >= goal ? `লক্ষ্য পূরণ! ${ic('sparkle', 'gold')}` : todayN ? `আর ${toBn(goal - todayN)}টি MCQ বাকি` : `আজ ${toBn(goal)}টি MCQ করো`}</b>${study.countdownChip()}</div>
        </div>
        <div class="hb-s s1"><b>${toBn(acc)}%</b><span>সঠিক উত্তর</span></div>
        <div class="hb-s s2"><b>${toBn(summary().passed)}</b><span>অধ্যায় পাস</span></div>
        <div class="hb-s s3"><b>${toBn(prog.tot.t)}</b><span>মডেল টেস্ট</span></div>
      </div>
    </section>
    <div id="pickSlot"></div>
    ${lastLoc ? `<button class="continue" data-key="${esc(lastKey)}">
      <span class="continue-ico">${icon('play')}</span>
      <span class="grow"><span class="continue-k">${active[0] === lastKey ? 'চলমান অধ্যায়' : 'যেখানে থেমেছিলে'}</span>
        <b>${esc(lastLoc.chapter.name)}</b><span class="continue-s">${esc(lastLoc.subject.name)} · ${toBn(Math.round(chapterPct(lastKey)))}% সমাধান</span>
        ${progressBar(chapterPct(lastKey))}</span>
      <span class="continue-go">চালিয়ে যাও →</span></button>` : ''}
    ${newbie || !S.battle || (settings.xp || {}).onBattle === 0 ? '' : battleCardHtml()}
    ${admMode ? '<div id="unitSlot"></div>' : level === 'hsc' ? '<div id="admSlot"></div>' : ''}
    ${guide}
    ${newbie ? '' : homeFindHtml()}
    ${settings.notice ? `<div class="notice">${ic('pin')} ${esc(settings.notice)}</div>` : ''}
    <div id="winSlot"></div><div id="packSlot"></div>
    ${zone(210, 'book', newbie ? 'তোমার বিষয়গুলো' : 'পড়ার বিষয়', 'বিষয়ে চাপ দিলে অধ্যায়গুলো দেখবে', `<span class="hz-tag">${esc(TRACKS[track].name)}</span>`, `
    <div id="subjH"></div>
    ${subs.length ? `<div class="grid subjects">${subs.map(({ s, chaps }, si) => {
      const pct = chaps.reduce((a, c) => a + chapterPct(bankKey(chapterKey(level, s.id, c.id), track, curVer())), 0) / chaps.length;
      const hue = [210, 165, 30, 340, 260, 190, 120, 15][si % 8];
      return `<button class="subj" data-s="${esc(s.id)}" style="--h:${hue}"><span class="ico">${esc(monogram(s.name))}</span>
        <span class="nm">${esc(s.name)}</span>
        <span class="subj-meta"><span>${toBn(chaps.length)}টি অধ্যায়</span><b>${toBn(Math.round(pct))}%</b></span>${progressBar(pct)}</button>`;
    }).join('')}</div>` : `<div class="card empty-state"><div class="big">${icon('book')}</div>${esc(TRACKS[track].name)}-এ তোমার বিভাগের জন্য এখনো কোনো অধ্যায় যোগ হয়নি।<br>শিগগিরই আসছে!</div>`}`)}
    ${newbie ? '' : zone(35, 'target', 'আজকের কাজ', 'আজ এগুলো করলেই যথেষ্ট', '', `
    ${todayCardHtml(todayItems({ due: dueCount(prog, Object.keys(prog.ch || {}).filter((k) => index[k])), weekly: S.weekly ? weeklyTodo(prog, profile.level || 'hsc', ((settings.exam || {}).minMcq ?? 100)) : null, plan: planTodo(myExamDate(), planChapters()) }), true)}
    ${study.dailyCard()}
    ${weekReport(weak)}
    ${weak.length ? `<p class="hz-sub">দুর্বল টপিক — এগুলোতে জোর দাও</p><div class="card flat">
      
      ${weak.map((w) => `<button class="chap" data-weak="${esc(w.key)}" data-ti="${w.ti}"><span class="no" style="background:var(--bad-soft);color:var(--bad)">${toBn(w.acc)}%</span>
        <span class="body"><span class="nm">${esc(w.topic)}</span><span class="meta"><span>${esc(w.subject)} · ${esc(w.chapter)}</span></span></span></button>`).join('')}</div>` : ''}
    ${plus.homeTop()}`)}
    ${newbie ? '' : zone(350, 'refresh', 'রিভিশন ও পরীক্ষা', 'ভুল ঠিক করো, সময় ধরে নিজেকে যাচাই করো', '', `
    ${tilesHtml([['test', 'clock', 'মডেল টেস্ট', 'সময় ধরে', 220], ['wrong', 'refresh', 'ভুল রিভিশন', study.reviewCounts().w ? `${toBn(study.reviewCounts().w)}টি` : 'খালি', 8], ['bm', 'bookmark', 'বুকমার্ক', study.reviewCounts().b ? `${toBn(study.reviewCounts().b)}টি` : 'খালি', 40], ['#/mock', 'exam', 'মক পরীক্ষা', 'পুরো সিলেবাস', 262]])}
    <div id="texSlot"></div>${planNotice()}`)}
    ${newbie ? '' : zone(268, 'trophy', 'খেলা ও সাহায্য', 'খেলতে খেলতে শেখো, আটকে গেলে জিজ্ঞেস করো', '', `
    ${tilesHtml([['#/arena', 'trophy', 'খেলা', 'কুইজ খেলা', 268], ['#/ask', 'chat', 'প্রশ্ন করো', 'শিক্ষককে', 190], ['#/counsel', 'video', 'পরামর্শ', 'ভর্তি গাইড', 330], ['#/plan', 'calendar', 'প্ল্যান', 'পড়ার রুটিন', 150]])}`)}
    ${newbie ? '' : zone(145, 'medal', 'তোমার অগ্রগতি', 'লেভেল, ব্যাজ ও লিডারবোর্ড', '<a class="hz-more" href="#/growth">সব দেখো</a>', '<div id="growSlot"></div>')}
    ${newbie ? '' : '<div id="pushSlot"></div><div id="instSlot"></div>'}`;
  bindTrackBar(() => renderHome());
  packBanner(level);
  champLine(level);
  import('./home-pick.js').then(async (hp) => {
    const slot = $('#pickSlot'); if (!slot) return;
    slot.innerHTML = hp.pickBarHtml(profile);
    hp.bindPickBar({ S, profile, hasTrack: (t) => Object.keys(index).some((k) => k.includes(`.${t}`)),
      save: async (patch) => { Object.assign(profile, patch); await S.saveProfile(user.uid, patch); if (patch.ver) langFollow(patch.ver, { chosen: true }); renderHome(); } });
    if (!admMode) return;
    await hp.unitCard($('#unitSlot'), { S, profile, go });
    // only the subjects the chosen unit asks for
    if (!profile.admUnit) return;
    const { exams } = await (await import('./admission.js')).loadAdmission(S);
    const want = hp.unitSubjects(exams.find((x) => x.id === profile.admUnit));
    if (!want) return;
    let shown = 0;
    $$('.grid.subjects .subj').forEach((b) => { const ok = hp.subjectInUnit(want, $('.nm', b).textContent); b.hidden = !ok; shown += ok ? 1 : 0; });
    if (!shown) $$('.grid.subjects .subj').forEach((b) => { b.hidden = false; });
    else if ($('#subjH')) $('#subjH').innerHTML = `<p class="muted small" style="margin:4px 4px 8px">এই ইউনিটের পরীক্ষার বিষয়: ${esc(want.join(', '))}</p>`;
  }).catch(() => {});
  if ($('#admSlot')) import('./admission.js').then((m) => m.admissionBanner($('#admSlot'), S)).catch(() => {});
  winnerBanner($('#winSlot'), { S, uid: user.uid });
  bindHomeTools({ go, testKey: lastKey, openReview: study.openReview, chapters: subs.flatMap(({ s, chaps }) => chaps.map((c) => { const key = bankKey(chapterKey(level, s.id, c.id), track, curVer()); return { key, name: c.name, subject: s.name, topics: (index[key] || {}).topics }; })) });
  if ($('#guideOff')) {
    $('#guideOff').onclick = () => { localStorage.setItem(`orbit_guide_off_${user.uid}`, '1'); renderHome(); };
    $('#guideGo').onclick = () => {
      const k = Object.keys(prog.ch).pop();
      if (stepNo > 1 && k) return go(`#/c/${k}`);
      $('#subjH').scrollIntoView({ behavior: 'smooth' });
      $$('.subj').forEach((b) => b.classList.add('pulse'));
    };
  }
  if (!newbie && !localStorage.getItem(`orbit_pw_hint_${user.uid}`)) S.loginMethods().then((how) => {
    const slot = $('.hello');
    if (!slot || how.includes('password') || !how.length) return;
    slot.insertAdjacentHTML('afterend', `<div class="card pw-hint">${ic('lock')}<span class="grow">পাসওয়ার্ড বানিয়ে রাখো — Google ছাড়াও মোবাইল নম্বর দিয়ে ঢুকতে পারবে।</span><button class="btn small" id="pwMake">বানাও</button><button class="linkbtn" id="pwLater" aria-label="পরে">✕</button></div>`);
    $('#pwLater').onclick = () => { localStorage.setItem(`orbit_pw_hint_${user.uid}`, '1'); $('.pw-hint').remove(); };
    $('#pwMake').onclick = () => passwordWindow(S, user.email, () => $('.pw-hint')?.remove());
  }).catch(() => {});
  if (!newbie) {
    plus.bindHomeTop();
    tex.fillCard($('#texSlot'));
    if (S.engage) xpCard($('#growSlot'), { S, uid: user.uid }); else growthCard($('#growSlot'));
    import('./growth-more.js').then((m) => m.installBanner($('#instSlot'))).catch(() => {});
    import('./push.js').then((m) => m.pushCard($('#pushSlot'), S, user.uid, { ic, toast })).catch(() => {});
    study.bindDaily();
  }
  study.bindCountdown(() => renderHome());
  $$('[data-s]').forEach((b) => b.onclick = () => go(`#/s/${level}/${b.dataset.s}`));
  $$('[data-weak]').forEach((b) => b.onclick = () => go(`#/practice/${b.dataset.weak}/topic-${b.dataset.ti}`));
  $$('.hello-av').forEach((b) => b.onclick = () => go('#/profile'));
  bindChapterRows();
}

// Topics answered at least 5 times with under 70% correct, weakest first.
// this week at a glance: questions, days studied, the change from last week and the weakest topics
function weekReport(weak) {
  const dayKey = (n) => new Date(Date.now() - n * 86400000 + 216e5).toISOString().slice(0, 10);
  const sum = (from, to) => { let t = 0; let days = 0; for (let i = from; i < to; i++) { const v = prog.days[dayKey(i)] || 0; t += v; if (v) days++; } return { t, days }; };
  const now = sum(0, 7); const last = sum(7, 14);
  if (!now.t && !last.t) return '';
  const diff = now.t - last.t;
  return `<section class="wk-rep"><div class="wk-h"><b>${ic('chart')} এই সপ্তাহ</b><small>গত ৭ দিন</small></div>
    <div class="wk-n"><span><b>${toBn(now.t)}</b>টি MCQ</span><span><b>${toBn(now.days)}</b>/৭ দিন পড়েছ</span><span class="${diff >= 0 ? 'up' : 'down'}"><b>${diff >= 0 ? '+' : '−'}${toBn(Math.abs(diff))}</b>গত সপ্তাহের চেয়ে</span></div>
    <p class="wk-tip">${weak.length ? `সবচেয়ে দুর্বল: <b>${esc(weak[0].topic)}</b> (${toBn(weak[0].acc)}% সঠিক) — নিচে চাপ দিয়ে আজই ১০টা করো।` : now.days >= 5 ? 'দারুণ ধারাবাহিকতা! এভাবে চালিয়ে যাও।' : 'সপ্তাহে অন্তত ৫ দিন একটু করে পড়লে ফল সবচেয়ে ভালো হয়।'}</p></section>`;
}
function weakSpots(level, track, limit = 3) {
  const out = [];
  for (const [key, c] of Object.entries(prog.ch)) {
    const { ck, track: tr, ver: vr } = splitBank(key);
    if (tr !== track || vr !== curVer() || !ck.startsWith(level + '_') || !index[key] || !c.tp) continue;
    const loc = findChapter(cur, key);
    if (!loc || !subjectVisible(loc.subject)) continue;
    const topics = index[key].topics || [];
    for (const [topic, [a, ok]] of Object.entries(c.tp)) {
      const ti = topics.indexOf(topic);
      if (a < 5 || ti < 0) continue;
      const acc = Math.round((ok / a) * 100);
      if (acc < 70) out.push({ key, ti, topic, acc, subject: loc.subject.name, chapter: loc.chapter.name });
    }
  }
  return out.sort((x, y) => x.acc - y.acc).slice(0, limit);
}

function isYesterday(d) {
  return d === new Date(Date.now() - 86400000 + 216e5).toISOString().slice(0, 10);
}

function chapterRow(key, showSubject = false) {
  const loc = findChapter(cur, key);
  if (!loc || !index[key]) return '';
  const { track } = splitBank(key);
  const rules = EXAM(track);
  const pct = chapterPct(key);
  const passed = isPassed(key);
  const lock = lockedBy(key);
  const c = prog.ch[key];
  const best = c && c.ex && c.ex[track] ? c.ex[track].best : 0;
  return `<button class="chap ${lock ? 'locked' : ''}" data-key="${esc(key)}">
    <span class="no">${toBn(loc.chapter.no || '')}</span>
    <span class="body"><span class="nm">${showSubject ? `${esc(loc.subject.name)} · ` : ''}${esc(loc.chapter.name)} ${formHtml(c)}</span>
      <span class="meta"><span>${toBn(index[key].count)}টি MCQ</span><span>${toBn(Math.round(pct))}% সমাধান</span>
        ${best ? `<span>সেরা ${toBn(best)}/${toBn(rules.questions)}</span>` : ''}
        ${passed ? `<span class="chip ok">${ic('check')} শেষ</span>` : ''}${lock ? `<span class="chip warn">${ic('lock')} টেস্ট লক</span>` : ''}</span>
      ${progressBar(pct, passed ? 'ok' : '')}</span></button>`;
}
function bindChapterRows() {
  $$('[data-key]').forEach((b) => b.onclick = () => go(`#/c/${b.dataset.key}`));
}

// ---------------- subject ----------------
function renderSubject(level, sid) {
  const lv = cur.levels[level];
  const s = lv && lv.subjects.find((x) => x.id === sid);
  if (!s || level !== profile.level || !subjectVisible(s)) return go('#/');
  setTop(s.name, true);
  const track = curTrack();
  const rules = EXAM(track);
  const chaps = s.chapters.filter((c) => index[bankKey(chapterKey(level, s.id, c.id), track, curVer())]);
  const active = prog.locks[`${level}_${sid}.${track}.${curVer()}`];
  const activeLoc = active && index[active] && !isPassed(active) ? findChapter(cur, active) : null;
  const keys = chaps.map((c) => bankKey(chapterKey(level, s.id, c.id), track, curVer()));
  root.innerHTML = `
    ${trackBar()}
    ${false && activeLoc ? `<div class="lock-note">${ic('lock')} তুমি এখন <b>${esc(activeLoc.chapter.name)}</b> অধ্যায়ের মডেল টেস্ট দিচ্ছ। ${toBn(rules.questions)}-এ ${toBn(rules.pass)} না পাওয়া পর্যন্ত এই বিষয়ের অন্য অধ্যায়ের মডেল টেস্ট বন্ধ থাকবে। প্র্যাকটিস সবসময় খোলা। <a class="rules-link" href="#/rules/lock">নিয়ম দেখে নাও →</a></div>` : ''}
    ${subjectHead(s, keys, subjectHue(level, s))}
    ${full.fullCard(level, sid)}
    ${chaps.length ? `<div class="sx-listhead"><h3>অধ্যায়গুলো</h3>${chaps.length > 3 ? '<div class="st-filter"><button type="button" data-f="all" class="on">সব</button><button type="button" data-f="run">চলছে</button><button type="button" data-f="left">শুরু হয়নি</button><button type="button" data-f="done">শেষ</button></div>' : ''}</div>
      <p class="sx-legend"><span class="lg done"></span>পাস করেছ <span class="lg run"></span>চলছে <span class="lg left"></span>শুরু হয়নি</p>
      <div class="sx-path" style="--h:${subjectHue(level, s)}">${keys.map(pathRow).join('')}</div>` : '<div class="card empty-state">এই স্ট্যান্ডার্ডে এই বিষয়ের অধ্যায় এখনো আসেনি।</div>'}`;
  bindTrackBar(() => renderSubject(level, sid));
  bindChapterRows();
  full.bindFullCard(level, sid);
  const keep = document.createElement('button');
  keep.type = 'button';
  keep.className = 'btn ghost block';
  keep.textContent = 'সব অধ্যায় ফোনে রাখো (অফলাইনে পড়ার জন্য)';
  root.appendChild(keep);
  keep.onclick = () => keepOffline(keep, chaps.map((c) => bankKey(chapterKey(level, s.id, c.id), track, curVer())).filter((k) => !plusReady || plus.access(k).ok), getQs);
  bindSubjectTools();
}
// which state a chapter is in, for the filter chips
const chapterState = (key) => (isPassed(key) ? 'done' : chapterPct(key) > 0 ? 'run' : 'left');
// the same colour the subject has on the home page
function subjectHue(level, s) {
  const vis = cur.levels[level].subjects.filter((x) => subjectVisible(x) && x.chapters.some((c) => index[bankKey(chapterKey(level, x.id, c.id), curTrack(), curVer())]));
  const i = Math.max(0, vis.findIndex((x) => x.id === s.id));
  return [210, 165, 30, 340, 260, 190, 120, 15][i % 8];
}
function subjectHead(s, keys, hue) {
  const live = keys.filter((k) => index[k]);
  const pct = live.length ? live.reduce((a, k) => a + chapterPct(k), 0) / live.length : 0;
  const done = live.filter(isPassed).length;
  const total = live.reduce((a, k) => a + (index[k].count || 0), 0);
  let solved = 0, pa = 0, pc = 0;
  for (const k of live) { const c = prog.ch[k]; if (!c) continue; solved += Math.min(Object.keys(c.s || {}).length, index[k].count || 0); pa += c.pa || 0; pc += c.pc || 0; }
  // carry on where there is work: a chapter already started, else the first one not passed
  const next = live.find((k) => chapterState(k) === 'run') || live.find((k) => chapterState(k) === 'left');
  const loc = next ? findChapter(cur, next) : null;
  return `<section class="sx-hero" style="--h:${hue}">
    <div class="sx-top"><span class="sx-ico">${esc(monogram(s.name))}</span>
      <div class="grow"><h2>${esc(s.name)}</h2><p>${toBn(live.length)}টি অধ্যায় · ${toBn(total)}টি MCQ</p></div>
      <div class="pct-ring light" style="--p:${pct}"><b>${toBn(Math.round(pct))}%</b></div></div>
    <div class="sx-stats"><span><b>${toBn(done)}/${toBn(live.length)}</b>অধ্যায় পাস</span><span><b>${toBn(solved)}</b>প্রশ্ন করেছ</span><span><b>${pa ? `${toBn(Math.round((pc / pa) * 100))}%` : '—'}</b>সঠিকের হার</span></div>
    ${loc ? `<button type="button" class="sx-go" data-next="${esc(next)}"><span class="grow"><small>${chapterState(next) === 'run' ? 'যেখানে থেমেছিলে' : 'এখান থেকে শুরু করো'}</small><b>অধ্যায় ${toBn(loc.chapter.no || '')}: ${esc(loc.chapter.name)}</b></span><span class="sx-go-btn">${chapterState(next) === 'run' ? 'চালিয়ে যাও' : 'শুরু করো'} ${ic('next')}</span></button>` : ''}
  </section>`;
}
// one chapter on the subject's path: its state is shown by the dot, a word and the bar
function pathRow(key) {
  const loc = findChapter(cur, key);
  if (!loc || !index[key]) return '';
  const { track } = splitBank(key);
  const rules = EXAM(track);
  const pct = chapterPct(key);
  const st = chapterState(key);
  const lock = lockedBy(key);
  const c = prog.ch[key];
  const best = c && c.ex && c.ex[track] ? c.ex[track].best : 0;
  const topics = (index[key].topics || []).length;
  const tag = st === 'done' ? `${ic('check')} পাস` : st === 'run' ? `চলছে · ${toBn(Math.round(pct))}%` : 'শুরু করো';
  return `<button type="button" class="sx-row ${st} ${lock ? 'locked' : ''}" data-key="${esc(key)}">
    <span class="sx-dot">${st === 'done' ? ic('check') : toBn(loc.chapter.no || '')}</span>
    <span class="sx-body"><span class="sx-name">${esc(loc.chapter.name)} ${formHtml(c)}</span>
      <span class="sx-meta"><span>${toBn(index[key].count)}টি MCQ</span>${topics ? `<span>${toBn(topics)}টি টপিক</span>` : ''}${best ? `<span>সেরা টেস্ট ${toBn(best)}/${toBn(rules.questions)}</span>` : ''}${lock ? `<span class="warn">${ic('lock')} টেস্ট লক</span>` : ''}</span>
      <span class="sx-bar"><i style="width:${Math.round(pct)}%"></i></span></span>
    <span class="sx-tag">${tag}</span></button>`;
}
function bindSubjectTools() {
  $$('[data-next]').forEach((b) => b.onclick = () => go(`#/c/${b.dataset.next}`));
  $$('[data-f]').forEach((b) => b.onclick = () => {
    $$('[data-f]').forEach((x) => x.classList.toggle('on', x === b));
    $$('.sx-row[data-key]').forEach((row) => { row.hidden = b.dataset.f !== 'all' && chapterState(row.dataset.key) !== b.dataset.f; });
  });
}
// ---------------- chapter ----------------
async function renderChapter(key, section = '') {
  const loc = findChapter(cur, key);
  if (!loc || !index[key] || loc.level !== profile.level || !subjectVisible(loc.subject)) return go('#/');
  const { ck, track } = splitBank(key);
  // the URL's standard must be the one the student works in
  if (splitBank(key).ver !== curVer()) return go('#/');
  if (track !== curTrack()) {
    const mine = bankKey(ck, curTrack(), curVer());
    if (index[mine]) return go(`#/c/${mine}${section ? '/' + section : ''}`);
    await setTrack(track);
  }
  const rules = EXAM(track);
  const banks = tracksFor(profile.level, profile.group).filter((t) => index[bankKey(ck, t.id, curVer())]).map((t) => t.id);
  setTop(loc.chapter.name, true);
  const meta = index[key];
  const c = chProg(key);
  const solved = Object.keys(c.s).length;
  const wrongN = Object.keys(c.w).length;
  const bmN = Object.keys(c.bm).length;
  const pct = chapterPct(key);
  const lock = lockedBy(key);
  const lockLoc = lock ? findChapter(cur, lock) : null;
  const modes = [rules];
  const acc = c.pa ? Math.round((c.pc / c.pa) * 100) : 0;
  const testsN = Object.values(c.ex).reduce((a, x) => a + (x.n || 0), 0);
  const bestEx = (c.ex[track] || {}).best || 0;
  // the chapter opens on practice; videos are no longer part of the chapter page
  if (section !== 'exam') section = 'practice';
  const done = Math.min(solved, meta.count);
  const hue = subjectHue(loc.level, loc.subject);
  root.innerHTML = `
    <section class="cx-hero" style="--h:${hue}">
      <div class="cx-top"><span class="cx-no">অধ্যায় ${toBn(loc.chapter.no || '')}</span><span>${esc(loc.subject.name)} · ${esc(TRACKS[track].short)}</span>${isPassed(key) ? `<span class="cx-pass">${ic('check')} পাস</span>` : ''}</div>
      <h2>${esc(loc.chapter.name)}</h2>
      <p class="cx-line">${toBn(meta.count)}টি MCQ${meta.topics && meta.topics.length ? ` · ${toBn(meta.topics.length)}টি টপিক` : ''}</p>
      <div class="cx-prog"><span class="cx-bar"><i style="width:${Math.round(pct)}%"></i></span><b>${toBn(Math.round(pct))}%</b></div>
      <div class="cx-stats">
        <span><b>${toBn(done)}/${toBn(meta.count)}</b>প্রশ্ন করেছ</span><span><b>${c.pa ? `${toBn(acc)}%` : '—'}</b>সঠিকের হার</span><span><b>${toBn(wrongN)}</b>ভুল বাকি</span><span><b>${bestEx ? `${toBn(bestEx)}/${toBn(rules.questions)}` : '—'}</b>সেরা টেস্ট</span>
      </div>
    </section>
    ${banks.length > 1 ? trackBar(null, banks) : ''}
    <div class="cx-modes" role="tablist">
      <button type="button" role="tab" data-sec="practice" class="cx-mode ${section === 'practice' ? 'on' : ''}" aria-selected="${section === 'practice'}">
        <span class="cx-mi prac">${icon('practice')}</span><span class="cx-mt"><b>প্র্যাকটিস</b><small>একটা একটা প্রশ্ন, সাথে সাথে উত্তর ও ব্যাখ্যা · সময়ের চাপ নেই</small></span></button>
      <button type="button" role="tab" data-sec="exam" class="cx-mode ${section === 'exam' ? 'on' : ''}" aria-selected="${section === 'exam'}">
        <span class="cx-mi exam">${icon('exam')}</span><span class="cx-mt"><b>মডেল টেস্ট</b><small>${toBn(rules.questions)}টি প্রশ্ন · ${toBn(rules.minutes)} মিনিট · ${toBn(rules.pass)} পেলে অধ্যায় পাস</small></span></button>
    </div>
    ${nextStep()}
    <div id="secBox"></div>`;
  $$('[data-step]').forEach((b) => b.onclick = () => (b.dataset.step === 'exam' ? go(`#/c/${key}/exam`) : go(`#/practice/${key}/${b.dataset.step}`)));
  $$('[data-sec]').forEach((b) => b.onclick = () => {
    if (section === b.dataset.sec) return;
    history.replaceState(null, '', `#/c/${key}/${b.dataset.sec}`);
    renderChapter(key, b.dataset.sec);
    setTimeout(() => { const s = $('#secBox'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  });
  bindTrackBar((tr) => go(`#/c/${bankKey(ck, tr, curVer())}${section ? '/' + section : ''}`));
  const box = $('#secBox');
  if (section === 'practice') box.innerHTML = practiceSection();
  else if (section === 'exam') box.innerHTML = examSection();
  bindSection();
  if (section === 'practice') { fillSources(key); chapterExtras(key); $('#sheetBtn').onclick = () => openSheet(key); }

  // one clear suggestion from what the student has done in this chapter so far
  function nextStep() {
    const [step, title, note, btn] = wrongN >= 5 ? ['wrong', 'আগে ভুলগুলো ঠিক করো', `${toBn(wrongN)}টি প্রশ্নে ভুল হয়েছিল`, 'ভুল প্র্যাকটিস']
      : !solved ? ['all', 'প্র্যাকটিস দিয়ে শুরু করো', `${toBn(meta.count)}টি প্রশ্ন, সময়ের চাপ নেই`, 'শুরু করো']
        : pct < 50 && !testsN ? ['unsolved', 'আরও কিছু প্রশ্ন করো', `এখনো ${toBn(Math.max(0, meta.count - solved))}টি বাকি`, 'চালিয়ে যাও']
          : ['exam', isPassed(key) ? 'আরও ভালো স্কোর করো' : 'এবার মডেল টেস্ট দাও', `পাস ${toBn(rules.pass)}/${toBn(rules.questions)}${bestEx ? ` · তোমার সেরা ${toBn(bestEx)}` : ''}`, 'টেস্ট দাও'];
    return `<div class="cx-next"><span class="cx-next-ico">${ic('next')}</span><span class="grow"><small>তোমার জন্য পরের কাজ</small><b>${title}</b><em>${note}</em></span><button type="button" class="btn" data-step="${step}">${btn}</button></div>`;
  }

  function practiceSection() {
    return `
    <div class="cx-card">
      <h3 class="cx-h">কোন প্রশ্নগুলো প্র্যাকটিস করবে?</h3>
      ${[
        ['all', 'list', 'সব প্রশ্ন', (c.pp && c.pp.all) || c.pos ? 'যেখানে থেমেছিলে সেখান থেকে চালিয়ে যাও' : 'প্রথম থেকে একে একে সব প্রশ্ন', meta.count, true],
        ['unsolved', 'target', 'যেগুলো করোনি', 'শুধু এখনো না-করা প্রশ্নগুলো', Math.max(0, meta.count - done), meta.count - done > 0],
        ['wrong', 'xCircle', 'ভুলগুলো আবার করো', 'আগে যেগুলো ভুল হয়েছিল, ঠিক না হওয়া পর্যন্ত', wrongN, wrongN > 0],
        ['bm', 'bookmark', 'বুকমার্ক করা', 'যে প্রশ্নগুলো চিহ্ন দিয়ে রেখেছিলে', bmN, bmN > 0],
        ['rand', 'shuffle', 'এলোমেলো ক্রমে', 'প্রশ্নের ক্রম মিশিয়ে নিজেকে যাচাই করো', null, true],
      ].map(([p, ico, t, d, n, on]) => `<button type="button" class="cx-opt" data-p="${p}" ${on ? '' : 'disabled'}><span class="cx-oi">${ic(ico)}</span><span class="grow"><b>${t}</b><small>${d}</small></span>${n !== null ? `<span class="cx-n">${toBn(n)}</span>` : ''}${ic('next')}</button>`).join('')}
    </div>
    ${meta.topics && meta.topics.length ? `<div class="cx-card"><h3 class="cx-h">টপিক ধরে প্র্যাকটিস</h3>
      <p class="muted small">একটা টপিকে চাপ দিলে শুধু সেই টপিকের প্রশ্ন আসবে। লাল মানে আরও প্র্যাকটিস দরকার।</p>
      <div style="margin-top:8px">${meta.topics.map((t, i) => {
        const [a, ok] = (c.tp || {})[t] || [0, 0];
        const accT = a ? Math.round((ok / a) * 100) : null;
        const tone = accT === null ? 'gray' : accT >= 85 ? 'ok' : accT >= 60 ? 'warn' : 'bad';
        return `<button class="chap" data-topic="${i}"><span class="no">${toBn(i + 1)}</span><span class="body"><span class="nm">${esc(t)}</span>
          <span class="meta">${accT === null ? '<span class="chip gray">এখনো শুরু হয়নি</span>' : `<span class="chip ${tone}">${toBn(accT)}% সঠিক</span><span>${toBn(a)}টি উত্তর</span>`}
          ${accT !== null && accT < 60 && a >= 5 ? '<span class="chip bad">দুর্বল</span>' : ''}</span></span></button>`;
      }).join('')}</div></div>` : ''}
    <div id="srcBox"></div>
    <div class="cx-card sheet-card"><div><h3 class="cx-h">প্র্যাকটিস শীট (PDF)</h3><p class="muted small">কাগজে পড়তে চাইলে এই অধ্যায়ের সব প্রশ্ন একটা ফাইলে নামাও।</p></div>
      <button class="btn ghost" id="sheetBtn">${ic('download')} শীট নামাও</button></div>`;
  }

  function examSection() {
    return `
    <div class="cx-card">
      <h3 class="cx-h">মডেল টেস্ট কীভাবে হয়?</h3>
      <ul class="cx-how"><li>এই অধ্যায় থেকে ${toBn(rules.questions)}টি প্রশ্ন, সময় ${toBn(rules.minutes)} মিনিট — আসল পরীক্ষার মতো।</li><li>শেষ হলে তবেই উত্তর ও ব্যাখ্যা দেখবে।</li><li>${toBn(rules.questions)}-এ ${toBn(rules.pass)} পেলে অধ্যায় <b>পাস</b>, পরের অধ্যায়ে যাওয়া যাবে।</li></ul>
      <p class="small" style="margin:-4px 0 10px"><a class="rules-link" href="#/rules/exam">নিয়ম দেখে নাও →</a></p>
      ${lockLoc ? `<div class="lock-note" style="margin-top:10px">${ic('lock')} আগে <b>${esc(lockLoc.chapter.name)}</b> অধ্যায়ে ${toBn(rules.questions)}-এ ${toBn(rules.pass)} পাও, তারপর এই অধ্যায়ের মডেল টেস্ট খুলবে। <button class="linkbtn" data-go="${esc(lock)}">ওই অধ্যায়ে যাও</button> <a class="rules-link" href="#/rules/lock">নিয়ম দেখে নাও →</a></div>` : ''}
      <div class="spacer"></div>
      ${modes.map((m) => {
        const e = exProg(key, m.id);
        return `<div class="mode-card"><h3>${TRACKS[m.id].icon} ${m.name}</h3>
          <p class="small muted">${toBn(m.questions)}টি প্রশ্ন · ${toBn(m.minutes)} মিনিট · পাস ${toBn(m.pass)}/${toBn(m.questions)}</p>
          <p class="small">দেওয়া হয়েছে ${toBn(e.n)}টি · সেরা ${toBn(e.best)}/${toBn(m.questions)} ${e.passed ? `<span class="chip ok">${ic('check')} পাস</span>` : ''}
            ${e.passed && e.target > m.pass ? `<span class="chip">টার্গেট ${toBn(e.target)}</span>` : ''}</p>
          <div class="spacer"></div>
          <button class="btn block" data-ex="${m.id}" ${lock ? 'disabled' : ''}>মডেল টেস্ট শুরু করো</button></div>`;
      }).join('')}
      ${histHtml(key)}
    </div>`;
  }

  function bindSection() {
    $$('[data-p]').forEach((b) => b.onclick = () => go(`#/practice/${key}/${b.dataset.p}`));
    $$('[data-topic]').forEach((b) => b.onclick = () => go(`#/practice/${key}/topic-${b.dataset.topic}`));
    $$('[data-ex]').forEach((b) => b.onclick = () => startExam(key, b.dataset.ex));
    $$('[data-go]').forEach((b) => b.onclick = () => go(`#/c/${b.dataset.go}/exam`));
  }
}

// below the practice buttons: what the boards ask most, and a challenge to send a friend
async function chapterExtras(key) {
  const at = $('#srcBox');
  if (!at || !user || $('#chExtra')) return;
  const box = document.createElement('div');
  box.id = 'chExtra';
  at.after(box);
  let qs;
  try { qs = await getQs(key); } catch { return; }
  box.innerHTML = `<button type="button" class="btn ghost block" data-duel>${ic('users')} বন্ধুকে এই অধ্যায়ে চ্যালেঞ্জ করো</button>${boardTopicsHtml(qs)}`;
  $('[data-duel]', box).onclick = () => growth.makeChallenge(key);
}

// Practice by source: a year's board questions, all board questions, or school/college questions.
async function fillSources(key) {
  const box = $('#srcBox');
  if (!box) return;
  let qs;
  try { qs = await getQs(key); } catch { return; }
  const sm = sourceSummary(qs);
  if (!sm.years.length && !sm.school) return;
  box.innerHTML = `<div class="card"><h3>উৎস অনুযায়ী প্র্যাকটিস</h3>
    <p class="muted small">বছর বা উৎস বেছে প্র্যাকটিস করো।</p>
    <div class="srcchips">${sm.years.map(([y, n]) => `<button data-src="yr-${y}">${toBn(y)} <span>${toBn(n)}</span></button>`).join('')}
      ${sm.board ? `<button data-src="board">সব বোর্ড <span>${toBn(sm.board)}</span></button>` : ''}
      ${sm.school ? `<button data-src="school">স্কুল-কলেজ <span>${toBn(sm.school)}</span></button>` : ''}</div>
    ${sm.boards.length ? `<p class="muted small" style="margin:12px 0 6px">বোর্ড অনুযায়ী</p>
    <div class="srcchips" id="bdChips">${sm.boards.map(([b, n]) => `<button data-bd="${b}">${esc(BOARD_NAMES[b])} <span>${toBn(n)}</span></button>`).join('')}</div>
    <div class="srcchips hidden" id="bdYears" style="margin-top:8px"></div>` : ''}</div>`;
  $$('[data-src]', box).forEach((b) => b.onclick = () => go(`#/practice/${key}/${b.dataset.src}`));
  // a board: practise all its questions, or pick one of its years
  $$('[data-bd]', box).forEach((b) => b.onclick = () => {
    const code = b.dataset.bd, yrs = sm.pairs.filter(([k]) => k.startsWith(code + '-'));
    $$('[data-bd]', box).forEach((x) => x.classList.toggle('on', x === b));
    const yb = $('#bdYears', box);
    yb.classList.remove('hidden');
    yb.innerHTML = `<button data-go="bd-${code}">${esc(BOARD_NAMES[code])} বোর্ড — সব <span>${toBn(sm.boards.find(([c]) => c === code)[1])}</span></button>`
      + yrs.map(([k, n]) => `<button data-go="bd-${k}">${toBn(k.slice(4))} <span>${toBn(n)}</span></button>`).join('');
    $$('[data-go]', yb).forEach((x) => x.onclick = () => go(`#/practice/${key}/${x.dataset.go}`));
  });
}

async function renderVideoSection(key, box) {
  const meta = index[key];
  const ov = meta.videos || [];
  box.innerHTML = '<div class="spinner"></div>';
  let solve = [];
  if (meta.solveVids) {
    try { solve = (await getQs(key)).map((q, i) => ({ q, i })).filter((x) => x.q.vid); } catch { solve = []; }
  }
  const strip = (h) => h.replace(/<math[\s\S]*?<\/math>/g, '…').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  box.innerHTML = `
    <div class="card"><h3>অধ্যায়ের ওভারভিউ ক্লাস</h3>
      <div class="spacer"></div>
      ${ov.length ? ov.map((v, i) => `<button class="vid-row" data-ov="${i}"><span class="play">▶</span><span class="body"><span class="nm">${esc(v.title || `ক্লাস ${toBn(i + 1)}`)}</span>
        <span class="muted small" style="display:block">পর্ব ${toBn(i + 1)}</span></span></button>`).join('')
        : '<div class="empty-state small">এই অধ্যায়ের ওভারভিউ ভিডিও শিগগিরই আসছে।</div>'}
    </div>
    <div class="card"><h3>MCQ সমাধান ভিডিও</h3>
      <p class="muted small">প্রতিটি MCQ-এর সমাধান।</p><div class="spacer"></div>
      ${solve.length ? solve.map(({ q, i }) => `<button class="vid-row" data-sv="${i}"><span class="play">▶</span><span class="body">
        <span class="nm">প্রশ্ন ${toBn(i + 1)}</span><span class="muted small" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(strip(q.stem).slice(0, 90))}</span></span></button>`).join('')
        : '<div class="empty-state small">MCQ সমাধান ভিডিও শিগগিরই আসছে।</div>'}
    </div>`;
  $$('[data-ov]', box).forEach((b) => b.onclick = () => { const v = ov[+b.dataset.ov]; openVideo(v.url, v.title || 'ওভারভিউ ক্লাস'); });
  const qs = solve.length ? await getQs(key) : [];
  $$('[data-sv]', box).forEach((b) => b.onclick = () => { const q = qs[+b.dataset.sv]; openVideo(q.vid, `প্রশ্ন ${toBn(+b.dataset.sv + 1)}-এর সমাধান`); });
}

function histHtml(key) {
  const c = prog.ch[key];
  const all = [];
  if (c && c.ex) for (const [mode, e] of Object.entries(c.ex)) for (const x of e.hist || []) all.push({ ...x, mode });
  all.sort((a, b) => b.at - a.at);
  if (!all.length) return '';
  return `<details style="margin-top:6px"><summary class="small"><b>আগের মডেল টেস্ট (${toBn(all.length)})</b></summary>
    ${all.slice(0, 20).map((x) => `<div class="hist"><span>${fmtDate(x.at)} · ${esc((TRACKS[x.mode] || TRACKS.board).short)}</span>
      <b style="color:${x.s >= EXAM(x.mode).pass ? 'var(--ok)' : 'var(--bad)'}">${toBn(x.s)}/${toBn(x.n)}</b></div>`).join('')}</details>`;
}

// ---------------- practice ----------------
// Back in a practice set: carry on where they stopped, or start again? (closing the box keeps the place)
function askResume(at, total, title) {
  return new Promise((resolve) => {
    let done = false;
    const md = modal(`<div class="resume"><div class="resume-ico">${icon('bookmark')}</div>
      <h2>আগের জায়গা থেকে শুরু করবে?</h2>
      <p class="muted">"${esc(title)}"-এ তুমি <b>${toBn(at + 1)} নম্বর প্রশ্নে</b> থেমেছিলে (মোট ${toBn(total)}টি)।</p>
      ${progressBar((at / total) * 100)}
      <div class="resume-btns"><button class="btn big" data-r="1">${ic('play')} যেখানে থেমেছিলাম, সেখান থেকে</button>
        <button class="btn ghost big" data-r="0">${ic('refresh')} শুরু থেকে আবার</button></div></div>`, { onClose: () => { removeEventListener('hashchange', leave); if (!done) resolve(true); } });
    // leaving the page closes the box too (answer null: draw nothing)
    function leave() { done = true; resolve(null); md.close(); }
    addEventListener('hashchange', leave);
    $$('[data-r]', md.el).forEach((b) => b.onclick = () => { done = true; resolve(b.dataset.r === '1'); md.close(); });
  });
}

async function renderPractice(key, set) {  const loc = findChapter(cur, key);
  if (!loc || !index[key]) return go('#/');
  setTop('প্র্যাকটিস', true);
  root.innerHTML = '<div class="spinner"></div>';
  let all;
  try { all = await getQs(key); } catch (e) { root.innerHTML = `<div class="card">প্রশ্ন আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const c = chProg(key);
  let list = all;
  let title = 'সব প্রশ্ন';
  if (set === 'unsolved') { list = all.filter((q) => !c.s[q.id]); title = 'না-করা প্রশ্ন'; }
  else if (set === 'wrong') { list = all.filter((q) => c.w[q.id]); title = 'ভুল করা প্রশ্ন'; }
  else if (set === 'bm') { list = all.filter((q) => c.bm[q.id]); title = 'বুকমার্ক'; }
  else if (set === 'rand') { list = shuffle(stimUnits(all)).flat(); title = 'এলোমেলো'; }
  else if (set === 'board' || set === 'school' || set.startsWith('yr-') || set.startsWith('bd-')) {
    list = all.filter((q) => inSource(q, set));
    title = sourceTitle(set, toBn);
  }
  else if (set.startsWith('topic-')) {
    const t = (index[key].topics || [])[+set.slice(6)];
    list = all.filter((q) => q.topic === t);
    title = t || 'টপিক';
  }
  if (!list.length) {
    root.innerHTML = `<div class="card empty-state"><div class="big"></div>${set === 'unsolved' ? 'এই অধ্যায়ের সব প্রশ্ন সমাধান হয়ে গেছে!' : 'এখানে কোনো প্রশ্ন নেই।'}
      <div class="spacer"></div><button class="btn" id="bk">অধ্যায়ে ফিরে যাও</button></div>`;
    $('#bk').onclick = () => go(`#/c/${key}`);
    return;
  }
  // where the student stopped in this set (by question, so it survives new questions being added)
  c.pp = c.pp || {};
  if (c.pos && !c.pp.all && all[c.pos]) c.pp.all = all[c.pos].id;
  delete c.pos;
  const remember = set !== 'rand';
  const at = remember && c.pp[set] ? list.findIndex((x) => x.id === c.pp[set]) : -1;
  let i = 0;
  if (at > 0) {
    const resume = await askResume(at, list.length, title);
    if (resume === null) return;
    if (resume) i = at; else { delete c.pp[set]; saveSoon(); }
  }  let sessA = 0, sessC = 0, run = 0;
  const answered = {};

  const draw = () => {
    const q = list[i];
    const picked = answered[q.id] ?? -1;
    const done = picked >= 0;
    root.innerHTML = `
      <div class="runbar"><button type="button" class="q-map grow" id="qmap"><b>${esc(title)}</b> · ${toBn(i + 1)}/${toBn(list.length)} ▾</button>
        <span class="chip ok">${ic('check')} ${toBn(sessC)}</span><span class="chip bad">${ic('close')} ${toBn(sessA - sessC)}</span></div>
      ${progressBar(((i + (done ? 1 : 0)) / list.length) * 100)}
      <div class="spacer"></div>
      ${q.topic ? `<p class="small muted" style="margin:0 4px 6px">টপিক: ${esc(q.topic)}</p>` : ''}
      <div id="qbox">${questionHtml(q, { number: i + 1, picked, reveal: done, showExpl: done })}</div>
      <div class="q-actions">
        <button class="btn ghost small" id="bm">${c.bm[q.id] ? ic('bookmark', 'filled') + ' বুকমার্ক করা' : ic('bookmark') + ' বুকমার্ক'}</button>
        ${done && q.vid ? '<button class="btn small video" id="sv">সমাধান ভিডিও দেখো</button>' : ''}
        ${done ? `<button class="btn ghost small" id="tk">${q.vid ? 'এখনো বুঝিনি — শিক্ষককে জিজ্ঞেস করো' : 'বুঝিনি — শিক্ষককে জিজ্ঞেস করো'}</button>` : ''}
        <button class="btn ghost small report-btn" id="rp">${ic('alert')} প্রশ্নে ভুল আছে?</button>
      </div>
      <div style="height:70px"></div>
      <div class="bottombar">
        <button class="btn ghost" id="prev" ${i === 0 ? 'disabled' : ''}>← আগের</button>
        <button class="btn" id="next">${i === list.length - 1 ? 'শেষ ✔' : done ? 'পরের প্রশ্ন →' : 'বাদ দাও →'}</button>
      </div>`;
    if (done) $('.opts', root).classList.add('locked');
    const jump = (to) => { if (to < 0 || to >= list.length) return; i = to; if (remember) { c.pp[set] = list[i].id; saveSoon(); } draw(); window.scrollTo(0, 0); };
    $('#qmap').onclick = () => {
      // green: right, red: wrong, plain: not answered yet
      const mark = (x) => (answered[x.id] !== undefined ? (answered[x.id] === x.ans ? 'ok' : 'bad') : c.w[x.id] ? 'bad' : c.s[x.id] ? 'ok' : '');
      const md = modal(`<h2>প্রশ্নে যাও</h2><div class="qgrid">${list.map((x, n) => `<button type="button" data-j="${n}" class="${mark(x)} ${n === i ? 'cur' : ''}">${toBn(n + 1)}</button>`).join('')}</div>`);
      $$('[data-j]', md.el).forEach((b) => b.onclick = () => { md.close(); jump(+b.dataset.j); });
    };
    let from = null;
    const box = $('#qbox');
    box.ontouchstart = (e) => { const t = e.touches[0]; from = e.target.closest('.katex, table, pre, img') ? null : [t.clientX, t.clientY]; };
    box.ontouchend = (e) => {
      if (!from) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - from[0];
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(t.clientY - from[1]) * 2) jump(i + (dx < 0 ? 1 : -1));
      from = null;
    };
    $$('.opt', root).forEach((b) => b.onclick = () => {
      if (answered[q.id] !== undefined) return;
      const p = +b.dataset.opt;
      answered[q.id] = p;
      const ok = recordAnswer(key, q, p);
      c.pa++; if (ok) c.pc++;
      sessA++; if (ok) sessC++;
      run = ok ? run + 1 : 0;
      if (run && run % 5 === 0) toast(`টানা ${toBn(run)}টা সঠিক! দারুণ চলছে`, 'ok');
      if (remember) c.pp[set] = q.id;
      saveSoon();
      if (navigator.vibrate) navigator.vibrate(ok ? 20 : [40, 40, 40]);
      draw();
      if (!ok) setTimeout(() => { const ex = $('.expl', root); if (ex) ex.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
    });
    $('#bm').onclick = () => {
      if (c.bm[q.id]) delete c.bm[q.id]; else c.bm[q.id] = 1;
      saveSoon();
      draw();
    };
    if ($('#tk')) $('#tk').onclick = () => openTicket(key, q, picked);
    $('#rp').onclick = () => openReport(key, q, picked);
    if ($('#sv')) $('#sv').onclick = () => openVideo(q.vid, `প্রশ্ন ${toBn(i + 1)}-এর সমাধান`);
    $('#prev').onclick = () => { if (i > 0) { i--; draw(); window.scrollTo(0, 0); } };
    $('#next').onclick = () => {
      if (i < list.length - 1) {
        i++;
        if (remember) { c.pp[set] = list[i].id; saveSoon(); }
        draw();
        window.scrollTo(0, 0);
      } else {
        if (remember) { delete c.pp[set]; saveSoon(); }
        finishPractice();
      }
    };
  };
  const finishPractice = () => {
    saveNow();
    root.innerHTML = `<div class="card" style="text-align:center"><div style="font-size:48px"></div><h2>প্র্যাকটিস শেষ!</h2>
      <p>এই সেশনে ${toBn(sessA)}টির উত্তর দিয়েছ, সঠিক ${toBn(sessC)}টি।</p>
      <div class="spacer"></div>${progressBar(chapterPct(key))}<p class="small muted">অধ্যায়ের ${toBn(Math.round(chapterPct(key)))}% সমাধান হয়েছে</p>
      <div class="row-end" style="justify-content:center"><button class="btn ghost" id="bk">অধ্যায়ে ফিরে যাও</button>
      <button class="btn" id="ex">মডেল টেস্ট দাও</button></div></div>`;
    $('#bk').onclick = () => go(`#/c/${key}/practice`);
    $('#ex').onclick = () => go(`#/c/${key}/exam`);
  };
  draw();
}

// ---------------- practice sheet ----------------
// A printable sheet of the chapter's questions (answer key at the end). The phone's
// print dialog saves it as PDF ("Save as PDF").
async function openSheet(key) {
  const loc = findChapter(cur, key);
  let all;
  try { all = await getQs(key); } catch (e) { return toast('প্রশ্ন আনা যায়নি: ' + e.message, 'bad'); }
  const sm = sourceSummary(all);
  const m = modal(`<h2>প্র্যাকটিস শীট</h2>
    <p class="muted small">${esc(loc.subject.name)} — ${esc(loc.chapter.name)} · ${toBn(all.length)}টি প্রশ্ন</p>
    <label class="field"><span>কোন প্রশ্ন?</span><select id="shSet"><option value="all">সব প্রশ্ন</option>
      ${sm.years.map(([y, n]) => `<option value="yr-${y}">${toBn(y)} সালের বোর্ড প্রশ্ন (${toBn(n)})</option>`).join('')}
      ${sm.board ? `<option value="board">সব বোর্ড প্রশ্ন (${toBn(sm.board)})</option>` : ''}${sm.boards.map(([b, n]) => `<option value="bd-${b}">${esc(BOARD_NAMES[b])} বোর্ড (${toBn(n)})</option>`).join('')}${sm.pairs.slice(0, 40).map(([k, n]) => `<option value="bd-${k}">${esc(sourceTitle('bd-' + k, toBn))} (${toBn(n)})</option>`).join('')}${sm.school ? `<option value="school">স্কুল-কলেজের প্রশ্ন (${toBn(sm.school)})</option>` : ''}</select></label>
    <label class="check"><input type="checkbox" id="shKey" checked><span>শেষে উত্তরমালা দাও</span></label>
    <label class="check"><input type="checkbox" id="shExpl"><span>উত্তরমালার সাথে ব্যাখ্যাও দাও</span></label>
    <p class="muted small">পরের ধাপে প্রিন্ট উইন্ডো আসবে — সেখানে "Save as PDF" বাছলে PDF হয়ে যাবে।</p>
    <div class="row-end"><button class="btn" id="shGo">শীট তৈরি করো</button></div>`);
  $('#shGo', m.el).onclick = () => {
    const set = $('#shSet', m.el).value;
    const list = set === 'all' ? all : all.filter((q) => inSource(q, set));
    const html = sheetHtml(loc, list, { key: $('#shKey', m.el).checked, expl: $('#shExpl', m.el).checked, setName: $('#shSet', m.el).selectedOptions[0].textContent });
    m.close();
    printHtml(html);
  };
}

// The sheet follows our Word files: Kalpurush for Bangla, Cambria Math for equations, two columns
// with a line between, half-inch margins, "Type-N: topic" bars, bold stems, small right-aligned
// board tags, circled ক খ গ ঘ (two options a line when they fit) and "❑ উদ্দীপকের আলোকে…" stems.
function sheetHtml(loc, list, opt) {
  const en = list.some((q) => q.lang === 'en');
  const L = (q) => (q.lang === 'en' ? ['a', 'b', 'c', 'd'] : LABELS);
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  const d = new Date();
  const plain = (h) => (h || '').replace(/<math[\s\S]*?<\/math>/g, 'MMMMMM').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ');
  const shortOpts = (q) => q.opts.every((o) => !/<table|<img|<br>|<mtable/.test(o) && plain(o).length <= 20);
  const bnCount = { 1: 'নিচের প্রশ্নটির', 2: 'নিচের প্রশ্ন দুটির', 3: 'নিচের প্রশ্ন তিনটির', 4: 'নিচের প্রশ্ন চারটির' };
  const enCount = { 1: 'the following question', 2: 'the following two questions', 3: 'the following three questions', 4: 'the following four questions' };
  // topics in the order they come, like the Word file
  let html = '';
  let lastTopic = null;
  let typeNo = 0;
  list.forEach((q, i) => {
    if ((q.topic || '') !== lastTopic) {
      lastTopic = q.topic || '';
      if (lastTopic) { typeNo++; html += `<div class="sh-type">Type-${typeNo}: ${esc(lastTopic)}</div>`; }
    }
    const first = q.stim && !(i > 0 && list[i - 1].grp && list[i - 1].grp === q.grp);
    let n = 1;
    while (q.grp && list[i + n] && list[i + n].grp === q.grp) n++;
    if (first) {
      const intro = en ? `Read the stem and answer ${enCount[n] || `the following ${n} questions`}:` : `উদ্দীপকের আলোকে ${bnCount[n] || `নিচের ${toBn(n)}টি প্রশ্নের`} উত্তর দাও:`;
      // the stem and its first question never part (a column or page break goes before them)
      html += `<div class="sh-grp"><div class="sh-stim"><div class="sh-intro">❑&nbsp;&nbsp;${intro}</div>${q.stim}</div>`;
    }
    html += `<div class="sh-q"><div class="sh-stem"><span class="sh-no">${en ? i + 1 : toBn(i + 1)}.</span><span class="sh-st">${q.stem}${q.tags ? `<span class="sh-tag">[${esc(q.tags)}]</span>` : ''}</span></div>
      <div class="sh-opts ${shortOpts(q) ? 'two' : ''}">${q.opts.map((o, k) => `<div><span class="sh-lab">${L(q)[k]}</span><span>${o}</span></div>`).join('')}</div></div>`;
    if (first) html += '</div>';
  });
  const keyHtml = opt.key ? `<div class="sh-key"><div class="sh-type">${en ? 'Answer key' : 'উত্তরমালা'}</div>
    ${opt.expl ? `<div class="sh-cols">${list.map((q, i) => `<div class="sh-ex"><b>${en ? i + 1 : toBn(i + 1)}. ${en ? 'Ans:' : 'উত্তর:'}</b> <span class="sh-lab">${L(q)[q.ans]}</span> ${q.opts[q.ans] || ''}${q.expl ? `<div><b>${en ? 'Exp:' : 'ব্যাখ্যা:'}</b> ${q.expl}</div>` : ''}</div>`).join('')}</div>`
      : `<div class="sh-keygrid">${list.map((q, i) => `<span><b>${en ? i + 1 : toBn(i + 1)}.</b> <span class="sh-lab">${L(q)[q.ans]}</span></span>`).join('')}</div>`}</div>` : '';
  return `<!DOCTYPE html><html lang="${en ? 'en' : 'bn'}"><head><meta charset="UTF-8"><title>${esc(loc.chapter.name)} — প্র্যাকটিস শীট</title>
  <style>
    @font-face { font-family: "Kalpurush"; src: local("Kalpurush"), url("${base}fonts/kalpurush.ttf") format("truetype"); font-display: block; }
    @page { size: A4; margin: 12.7mm 12.7mm 14mm; @bottom-center { content: "Page " counter(page); font: bold 9pt Cambria, "Times New Roman", serif; color: #fff; background: #000; width: 100%; height: 5mm; margin-top: 4mm; vertical-align: middle; } }
    html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: "Kalpurush", "Times New Roman", serif; color: #000; font-size: 12pt; line-height: 1.32; margin: 0; }
    /* Kalpurush has no bold face; Word thickens it, so do we */
    b, strong, .sh-stem, .sh-intro, .sh-type, .sh-head h1 { font-weight: bold; -webkit-text-stroke: .35px currentColor; }
    .sh-tag, .sh-lab, math { -webkit-text-stroke: 0; }
    .sh-stem, .sh-stim, .sh-ex { text-align-last: left; }
    /* equations: Cambria Math like Word; matrix rows keep their own space */
    math { font-family: "Cambria Math", "STIX Two Math", "Latin Modern Math", math; font-size: 1em; line-height: normal; }
    math mtable { line-height: normal; vertical-align: middle; }
    math mtd { padding: .18em .45em; line-height: normal; }
    math mfrac { padding: 0 .1em; }
    .sh-head { display: flex; align-items: center; gap: 10px; border: 2px solid #000; padding: 6px 10px; margin-bottom: 8px; }
    .sh-head img { width: 46px; height: 46px; border-radius: 50%; }
    .sh-head h1 { font-size: 15pt; margin: 0; } .sh-head p { margin: 0; font-size: 9pt; }
    .sh-cols { column-count: 2; column-gap: 3.7mm; column-rule: 1px solid #000; }
    .sh-type { background: #000; color: #fff; font-weight: bold; font-size: 14pt; text-align: center; padding: 1px 6px; margin: 6px 0 4px; break-after: avoid; break-inside: avoid; }
    .sh-q { break-inside: avoid; margin: 0 0 6px; }
    .sh-stem { display: flex; gap: 6px; font-weight: bold; text-align: justify; }
    .sh-no { min-width: 1.6em; flex: none; }
    .sh-st { flex: 1; }
    .sh-tag { float: right; font-weight: normal; font-size: 9pt; margin-left: 6px; white-space: normal; }
    .sh-stim { break-inside: avoid; margin: 6px 0 2px; text-align: justify; }
    .sh-grp { break-inside: avoid; }
    .sh-intro { font-weight: bold; margin-bottom: 3px; }
    .sh-opts { padding-left: 1.6em; }
    .sh-opts > div { display: flex; gap: 5px; align-items: baseline; margin: 1px 0; }
    .sh-opts.two { display: grid; grid-template-columns: 1fr 1fr; column-gap: 8px; }
    .sh-lab { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 1.25em; height: 1.25em; border: 1.2px solid #000; border-radius: 50%; font-size: .8em; line-height: 1; font-weight: normal; }
    .sh-key { break-before: page; }
    .sh-keygrid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 5px 8px; margin-top: 6px; }
    .sh-ex { margin-bottom: 6px; break-inside: avoid; text-align: justify; }
    /* pictures keep their Word size; one without a size never grows past a book-like figure */
    img { max-width: 100%; height: auto; } img:not([data-pt]) { max-width: 62%; max-height: 4.2cm; object-fit: contain; }
    .sh-opts img:not([data-pt]) { max-width: 90%; max-height: 2.2cm; } .sh-stim img:not([data-pt]) { max-height: 5cm; }
    table { border-collapse: collapse; margin: 3px 0; } td, th { border: 1px solid #000; padding: 1px 6px; }
    .sh-foot { margin-top: 10px; border-top: 1px solid #000; padding-top: 4px; font-size: 9pt; text-align: center; }
  </style></head><body>
  <div class="sh-head"><img src="${base}icons/logo.png" alt="">
    <div><h1>${esc(loc.subject.name)} — ${esc(loc.chapter.name)}</h1>
    <p>Orbit Academy · প্র্যাকটিস শীট · ${esc(opt.setName)} · ${toBn(list.length)}টি প্রশ্ন · ${toBn(`${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`)} · নাম: ${esc(profile.name || '')}</p></div></div>
  <div class="sh-cols">${html}</div>${keyHtml}
  <div class="sh-foot">শীট দেখে প্র্যাকটিস শেষ করে Orbit Academy অ্যাপে এসে মডেল টেস্ট দাও।</div>
  </body></html>`;
}

// Print a full HTML page (falls back to an invisible frame when pop-ups are blocked).
// It prints once, after the fonts (Kalpurush) and pictures have loaded, so the PDF looks like the Word file.
async function whenReady(win) {
  const d = win.document;
  const imgs = Array.from(d.images).filter((im) => !im.complete).map((im) => new Promise((r) => { im.onload = r; im.onerror = r; }));
  const fonts = d.fonts ? Promise.all([d.fonts.load('12pt Kalpurush', 'অআক'), d.fonts.ready]) : Promise.resolve();
  await Promise.race([Promise.all([fonts, ...imgs]), new Promise((r) => setTimeout(r, 8000))]);
  await new Promise((r) => setTimeout(r, 250));
}
function printHtml(html) {
  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    whenReady(w).then(() => { w.focus(); w.print(); });
    return;
  }
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(fr);
  fr.contentDocument.open();
  fr.contentDocument.write(html);
  fr.contentDocument.close();
  whenReady(fr.contentWindow).then(() => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 60000); });
}
// ---------------- tickets ----------------
// a test may show options in its own order: reports and tickets always go in the question's real order
const realPick = (q, i) => (q && q.perm && i >= 0 ? q.perm[i] : i);
function openTicket(key, q, picked) {
  picked = realPick(q, picked);
  q = q.orig || q;
  const fee = settings.videoFee ? `${toBn(settings.videoFee)} টাকা` : '';
  const m = modal(`<h2>শিক্ষককে জিজ্ঞেস করো</h2>
    <p class="muted small">উত্তর পাবে "আমার টিকেট"-এ।</p>
    <label class="field"><span>কোন জায়গাটা বুঝোনি? লেখো</span><textarea id="tmsg" placeholder="যেমন: ব্যাখ্যার দ্বিতীয় লাইনটা বুঝিনি"></textarea></label>
    <label class="check"><input type="checkbox" id="tvid"><span>ভিডিও ক্লাসে বুঝিয়ে দিতে চাই ${fee ? `(ফি ${fee})` : '(ফি প্রযোজ্য)'}</span></label>
    <div class="row-end"><button class="btn" id="tsend">টিকেট পাঠাও</button></div>`);
  const vid = $('#tvid', m.el);
  $('#tsend', m.el).onclick = async () => {
    const msg = $('#tmsg', m.el).value.trim();
    if (!msg && !vid.checked) return toast('কী বুঝোনি সেটা একটু লেখো', 'bad');
    const btn = $('#tsend', m.el);
    btn.disabled = true;
    try {
      await S.createTicket({
        uid: user.uid, name: profile.name || '', email: profile.email || '', chapterKey: key, qid: q.id,
        question: { id: q.id, stem: q.stem, opts: q.opts, ans: q.ans, expl: q.expl || '', stim: q.stim || '', tags: q.tags || '' },
        picked, message: msg, wantsVideo: vid.checked,
      });
      // tell the teachers who look after this subject
      const loc = findChapter(cur, key);
      const subj = loc ? String(loc.subject.name).replace(/\s*(১ম|২য়)\s*পত্র\s*$/, '').trim() : '';
      for (const tid of ((settings && settings.ticketRoutes) || {})[subj] || []) S.notify(tid, 'নতুন টিকেট', `${profile.name || 'একজন ছাত্র'} · ${subj}${loc ? ' · ' + loc.chapter.name : ''}`, 'tickets');
      m.close();
      toast('টিকেট পাঠানো হয়েছে ✅', 'ok');
    } catch (e) {
      btn.disabled = false;
      toast('পাঠানো যায়নি: ' + e.message, 'bad');
    }
  };
}

// "This question has a mistake": goes to the admin's review list.
const REPORT_TYPES = {
  answer: 'উত্তর ভুল মনে হচ্ছে',
  question: 'প্রশ্ন বা অপশনে ভুল/টাইপো',
  expl: 'ব্যাখ্যায় ভুল',
  display: 'সমীকরণ/ছবি/টেবিল ঠিকমতো দেখা যাচ্ছে না',
  other: 'অন্য কিছু',
};
function openReport(key, shown, picked) {
  const q = shown.orig || shown;
  const labels = q.lang === 'en' ? ['a', 'b', 'c', 'd'] : LABELS;
  const m = modal(`<h2>${ic('alert')} প্রশ্নে ভুল আছে?</h2>
    <p class="muted small">রেজাল্ট পাবে "আমার টিকেট"-এ।</p>
    <div style="margin:10px 0">${Object.entries(REPORT_TYPES).map(([k, v], i) => `<label class="check"><input type="radio" name="rtype" value="${k}" ${i === 0 ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>
    <label class="field" id="rAnsBox"><span>তোমার মতে সঠিক উত্তর কোনটি?</span>
      <select id="rAns"><option value="-1">জানি না</option>${labels.map((l, k) => `<option value="${k}">(${l})</option>`).join('')}</select></label>
    <label class="field"><span>বিস্তারিত লেখো (কোথায় ভুল, কেন মনে হচ্ছে)</span><textarea id="rDetail" placeholder="যেমন: বইয়ের ৪৫ পৃষ্ঠায় আছে সঠিক উত্তর (গ)"></textarea></label>
    <div class="row-end"><button class="btn" id="rSend">রিপোর্ট পাঠাও</button></div>`);
  const sync = () => { $('#rAnsBox', m.el).classList.toggle('hidden', m.el.querySelector('input[name=rtype]:checked').value !== 'answer'); };
  m.el.querySelectorAll('input[name=rtype]').forEach((r) => r.onchange = sync);
  $('#rSend', m.el).onclick = async () => {
    const type = m.el.querySelector('input[name=rtype]:checked').value;
    const detail = $('#rDetail', m.el).value.trim();
    if (detail.length < 5) return toast('কোথায় ভুল, একটু লেখো', 'bad');
    const btn = $('#rSend', m.el);
    btn.disabled = true;
    try {
      await S.createReport({
        uid: user.uid, name: profile.name || '', email: profile.email || '', phone: profile.phone || '',
        chapterKey: key, qid: q.id, type, detail, picked: realPick(shown, picked ?? -1),
        suggested: type === 'answer' ? realPick(shown, +$('#rAns', m.el).value) : -1,
        question: { id: q.id, no: q.no || null, stem: q.stem, opts: q.opts, ans: q.ans, expl: q.expl || '', stim: q.stim || '', tags: q.tags || '', lang: q.lang || '' },
      });
      m.close();
      toast('রিপোর্ট পাঠানো হয়েছে, ধন্যবাদ ✅', 'ok');
      if (!profile.reported) { profile.reported = true; S.saveProfile(user.uid, { reported: true }).catch(() => {}); }
    } catch (e) {
      btn.disabled = false;
      toast('পাঠানো যায়নি: ' + e.message, 'bad');
    }
  };
}

async function renderTickets() {
  setTop('আমার টিকেট', true);
  root.innerHTML = '<div class="spinner"></div>';
  let list = [];
  let reports = [];
  try { [list, reports] = await Promise.all([S.myTickets(user.uid), S.myReports(user.uid).catch(() => [])]); } catch (e) { root.innerHTML = `<div class="card">টিকেট আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const repHtml = reports.length ? `<div class="section-h"><h3>আমার ভুল-রিপোর্ট</h3></div>${reports.map((r) => {
    const loc = findChapter(cur, r.chapterKey || '');
    const st = r.status === 'fixed' ? ['ok', 'ঠিক করা হয়েছে'] : r.status === 'nochange' ? ['gray', 'প্রশ্নটি সঠিক ছিল'] : ['warn', 'চেক চলছে'];
    return `<div class="card"><div class="row-between"><span class="small muted">${loc ? `${esc(loc.subject.name)} · ${esc(loc.chapter.name)}` : ''} · ${fmtDate(r.createdAt)}</span>
      <span class="chip ${st[0]}">${st[1]}</span></div>
      <p style="margin-top:6px"><b>${esc(REPORT_TYPES[r.type] || '')}:</b> ${esc(r.detail || '')}</p>
      ${r.note ? `<div class="expl"><div class="expl-h">শিক্ষকের মন্তব্য</div><div>${esc(r.note).replace(/\n/g, '<br>')}</div></div>` : ''}</div>`;
  }).join('')}` : '';
  root.innerHTML = (list.length ? '<div class="section-h"><h3>আমার টিকেট</h3></div>' : '') + (list.length ? list.map((t) => {
    const loc = findChapter(cur, t.chapterKey || '');
    return `<div class="card">
      <div class="row-between"><span class="small muted">${loc ? `${esc(loc.subject.name)} · ${esc(loc.chapter.name)}` : ''} · ${fmtDate(t.createdAt)}</span>
        <span class="chip ${t.status === 'open' ? 'warn' : 'ok'}">${t.status === 'open' ? 'অপেক্ষমাণ' : t.status === 'answered' ? 'উত্তর এসেছে' : 'বন্ধ'}</span></div>
      ${t.question ? `<details style="margin:8px 0"><summary class="small">প্রশ্নটি দেখো</summary>${questionHtml(t.question, { reveal: true, picked: t.picked ?? -1 })}</details>` : ''}
      <p><b>তুমি লিখেছিলে:</b> ${esc(t.message || '—')} ${t.wantsVideo ? '<span class="chip">ভিডিও ক্লাস</span>' : ''}</p>
      ${t.reply ? `<div class="expl"><div class="expl-h">শিক্ষকের উত্তর${t.repliedByName ? ` — ${esc(t.repliedByName)}` : ''}</div><div>${esc(t.reply).replace(/\n/g, '<br>')}</div></div>` : ''}
      ${t.videoLink && /^https?:\/\//.test(t.videoLink) ? `<p style="margin-top:8px"><a class="btn small" href="${esc(t.videoLink)}" target="_blank" rel="noopener">ভিডিও ক্লাসে যোগ দাও</a></p>` : ''}
    </div>`;
  }).join('') : (reports.length ? '' : '<div class="card empty-state">এখনো কোনো টিকেট বা রিপোর্ট নেই।<br><span class="small">প্র্যাকটিসে কোনো প্রশ্ন না বুঝলে "বুঝিনি — শিক্ষককে জিজ্ঞেস করো" চাপো।</span></div>')) + repHtml;
}

// ---------------- exam ----------------
async function startExam(key, mode) {
  const lock = lockedBy(key);
  if (lock) return toast('আগে চলমান অধ্যায়টি শেষ করো', 'bad');
  const m = EXAM(mode);
  const ok = await confirmBox(`<b>${m.name}</b><br>${toBn(m.questions)}টি প্রশ্ন, সময় ${toBn(m.minutes)} মিনিট।<br>শুরু করলে সময় চলতে থাকবে।<div class="eg-rules"><b>টেস্টের নিয়ম</b><span>📵 টেস্ট চলার সময় অন্য অ্যাপ, ট্যাব বা হোম স্ক্রিনে গেলে প্রথমবার সতর্কবার্তা, দ্বিতীয়বার টেস্ট নিজে থেকে জমা হবে।</span><span>🔄 পাতা বন্ধ বা রিলোড করলেও বাইরে যাওয়া ধরা হবে; সময় থামবে না।</span><span>🔍 Google Lens, Circle to Search বা অন্য কোনো সার্চ চালু করলেও বাইরে যাওয়া ধরা হবে।</span><span>📸 স্ক্রিনশট, কপি আর প্রিন্ট বন্ধ; পাতায় তোমার নাম-নম্বর থাকে।</span></div>প্রস্তুত?`, 'শুরু করো', 'পরে');
  if (!ok) return;
  examFull();
  let all;
  try { all = await getQs(key); } catch (e) { return toast('প্রশ্ন আনা যায়নি: ' + e.message, 'bad'); }
  if (!all.length) return toast('এই অধ্যায়ে প্রশ্ন নেই', 'bad');
  // shared-stem questions stay together; fewer questions than needed are repeated in new order
  const pick = spreadTopics(pickGrouped(all, m.questions)); // same-topic questions not one after another
  const lk = lockKeyOf(key);
  if (!prog.locks[lk] || isPassed(prog.locks[lk]) || !index[prog.locks[lk]]) prog.locks[lk] = key;
  const c = chProg(key);
  if (!c.t0) c.t0 = Date.now();
  saveNow();
  // every test shows the options in a new order (kept for the whole test, also after a reload)
  const state = { key, mode, qids: pick.map((q) => q.id), perms: pick.map(optionOrder), picks: Array(pick.length).fill(-1), start: Date.now(), end: Date.now() + m.minutes * 60000 };
  localStorage.setItem('mcqpro_exam_' + user.uid, JSON.stringify(state));
  go(`#/exam/${key}/${mode}`);
}

async function renderExam(key, mode) {
  const stKey = 'mcqpro_exam_' + user.uid;
  const state = JSON.parse(localStorage.getItem(stKey) || 'null');
  if (!state || state.key !== key || state.mode !== mode) { return go(`#/c/${key}`); }
  const m = EXAM(mode);
  const loc = findChapter(cur, key);
  setTop(m.name, false);
  root.innerHTML = '<div class="spinner"></div>';
  let all;
  try { all = await getQs(key); } catch (e) { root.innerHTML = `<div class="card">প্রশ্ন আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const byId = new Map(all.map((q) => [q.id, q]));
  const qs = state.qids.map((id) => byId.get(id)).filter(Boolean).map((q, i) => permuteOpts(q, (state.perms || [])[i]));
  if (qs.length !== state.qids.length) {
    localStorage.removeItem(stKey);
    toast('প্রশ্ন আপডেট হয়েছে, নতুন করে টেস্ট শুরু করো', 'bad');
    return go(`#/c/${key}`);
  }
  const persist = () => localStorage.setItem(stKey, JSON.stringify(state));
  const answeredN = () => state.picks.filter((p) => p >= 0).length;

  root.innerHTML = `
    <div class="runbar"><span class="timer" id="tm">--:--</span>
      <span class="small grow"><b id="an">${toBn(answeredN())}</b>/${toBn(qs.length)} উত্তর</span>
      <button class="btn ghost small" id="nav">${ic('list')} লিস্ট</button></div>
    <p class="muted small" style="margin:0 4px 10px">${esc(loc ? loc.chapter.name : '')} · জমা দেওয়ার আগে উত্তর বদলানো যায়।</p>
    ${(() => { const lay = stimLayout(qs); return qs.map((q, i) => `<div id="eq${i}">${questionHtml(q, { number: i + 1, picked: state.picks[i], ...lay[i] })}</div>`).join(''); })()}
    <div style="height:70px"></div>
    <div class="bottombar"><button class="btn ok big" id="submit">${ic('check')} জমা দাও</button></div>`;

  qs.forEach((q, i) => {
    const box = $(`#eq${i}`);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.opt');
      if (!b) return;
      state.picks[i] = +b.dataset.opt;
      persist();
      $$('.opt', box).forEach((o) => o.classList.toggle('picked', +o.dataset.opt === state.picks[i]));
      $('#an').textContent = toBn(answeredN());
    });
  });

  let timer = null;
  const tick = () => {
    if (state.seen && Date.now() < state.seen - 5000) { state.end -= state.seen - Date.now(); persist(); }
    state.seen = Date.now();
    const left = (state.end - Date.now()) / 1000;
    const el = $('#tm');
    if (!el) { clearInterval(timer); return; }
    el.textContent = fmtTime(left);
    el.classList.toggle('low', left < 60);
    if (left <= 0) { clearInterval(timer); toast('সময় শেষ! উত্তর জমা হচ্ছে…'); submit(true); }
  };
  $('#nav').onclick = () => {
    const md = modal(`<h2>প্রশ্ন লিস্ট</h2><p class="small muted">নীল = উত্তর দেওয়া</p><div class="navgrid">
      ${qs.map((_, i) => `<button class="${state.picks[i] >= 0 ? 'done' : ''}" data-j="${i}">${toBn(i + 1)}</button>`).join('')}</div>`);
    $$('[data-j]', md.el).forEach((b) => b.onclick = () => {
      md.close();
      $(`#eq${b.dataset.j}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  let submitted = false;
  let guard = null;
  const submit = async (auto = false) => {
    if (submitted) return;
    if (!auto) {
      const left = qs.length - answeredN();
      const ok = await confirmBox(left ? `${toBn(left)}টি প্রশ্নের উত্তর দাওনি। তবুও জমা দেবে?` : 'উত্তর জমা দেবে?', 'জমা দাও', 'না');
      if (!ok) return;
    }
    submitted = true;
    clearInterval(timer);
    if (guard) guard.stop();
    leaveGuard = null;
    finishExam(key, mode, qs, state);
  };
  $('#submit').onclick = () => submit(false);
  guard = guardExam({ root, state, persist, submit: (a) => submit(a) });
  leaveGuard = () => { clearInterval(timer); guard.stop(); };
  timer = setInterval(tick, 500);
  tick();
}

function finishExam(key, mode, qs, state) {
  const m = EXAM(mode);
  plus.countExam();
  localStorage.removeItem('mcqpro_exam_' + user.uid);
  let score = 0;
  const seen = new Set();
  // remember which questions came in model tests (for "আমাদের সাফল্য")
  const ce = chProg(key);
  ce.e = ce.e || {};
  for (const q of qs) ce.e[q.id] = 1;
  const perQ = (Math.min(Date.now(), state.end) - state.start) / 1000 / Math.max(1, state.picks.filter((p) => p >= 0).length);
  qs.forEach((q, i) => {
    const p = state.picks[i];
    if (p === q.ans) score++;
    if (p >= 0 && !seen.has(q.id)) { recordAnswer(key, q, p, perQ); seen.add(q.id); }
  });
  const dur = Math.min(Date.now(), state.end) - state.start;
  const e = exProg(key, mode);
  const wasPassed = e.passed;
  e.n++;
  e.last = score;
  e.best = Math.max(e.best, score);
  e.hist = [{ s: score, n: qs.length, at: Date.now(), d: Math.round(dur / 1000), ...(state.out ? { o: state.out } : {}) }, ...(e.hist || [])].slice(0, 30);
  prog.tot.t++;
  // the server works the marks out again from the question bank; the guardian report uses those
  if (S.verifyExam) S.verifyExam({ key, mode, answers: qs.map((q, i) => ({ id: q.id, pick: state.picks[i] >= 0 ? q.opts[state.picks[i]] : null })) }).catch(() => {});
  const passedNow = score >= m.pass;
  if (passedNow) {
    e.passed = true;
    const lk = lockKeyOf(key);
    if (prog.locks[lk] === key) delete prog.locks[lk];
  }
  saveNow();
  renderResult(key, mode, qs, state, score, { wasPassed, passedNow, dur });
}

function renderResult(key, mode, qs, state, score, { wasPassed, passedNow, dur }) {
  const m = EXAM(mode);
  const e = exProg(key, mode);
  setTop('রেজাল্ট', false);
  an.hit(score >= m.pass ? ['mt', 'mtpass'] : ['mt'], { always: true });
  setTimeout(() => { growth.checkBadges(); growth.pushWeek(true); }, 2500);
  // a reward moment: passed (e.g. 23/25), reached the target, or all right; close misses get a cheer
  setTimeout(() => {
    const perfect = score === qs.length;
    const prevBest = Math.max(0, ...(e.hist || []).slice(1).map((h) => h.s || 0));
    const fast = dur < (m.minutes || 25) * 60000 / 2;
    if (score >= m.pass) {
      const card = root.querySelector('.card'); if (card) card.classList.add('win-card');
      celebrate({
        level: perfect ? 'perfect' : score >= m.target ? 'target' : 'pass', score, total: qs.length, name: (profile || {}).name,
        sub: passedNow && !wasPassed ? 'এই অধ্যায়ের মডেল টেস্টে পাস করেছ!' : 'মডেল টেস্টে দারুণ ফল!',
        badges: [passedNow && !wasPassed ? 'অধ্যায় শেষ' : '', score >= m.target ? 'টার্গেট ছুঁয়েছ' : '', perfect ? 'সব সঠিক' : '', (e.hist || []).length > 1 && score > prevBest ? 'নতুন সেরা স্কোর' : '', fast ? 'অর্ধেকের কম সময়ে' : ''].filter(Boolean),
      });
    } else if (score >= m.pass - 3 && score > 0) {
      celebrate({ level: 'good', score, total: qs.length, name: (profile || {}).name, sub: `পাস থেকে মাত্র ${toBn(m.pass - score)}টা দূরে — পরেরবার হবেই!`, badges: (e.hist || []).length > 1 && score > prevBest ? ['নতুন সেরা স্কোর'] : [] });
    }
  }, 300);
  const wrong = qs.filter((q, i) => state.picks[i] >= 0 && state.picks[i] !== q.ans).length;
  const skip = qs.filter((q, i) => state.picks[i] < 0).length;
  const pct = (score / qs.length) * 100;
  const color = passedNow ? 'var(--ok)' : pct >= 60 ? 'var(--warn)' : 'var(--bad)';
  let msg = '';
  let actions = '';
  const reachedTarget = score >= Math.max(m.target, e.target || m.pass) && (e.target || m.pass) > m.pass;
  if (score >= m.target) {
    msg = `অসাধারণ! ${toBn(score)}/${toBn(qs.length)} — অভিনন্দন! তুমি এই অধ্যায়ের সেরা টার্গেট ছুঁয়েছ।`;
    actions = `<button class="btn" data-a="other">অন্য অধ্যায়ে যাও</button><button class="btn ghost" data-a="again">${ic('refresh')} আরও মডেল টেস্ট</button>`;
  } else if (passedNow) {
    msg = `দারুণ! ${toBn(score)}/${toBn(qs.length)} পেয়ে অধ্যায়টি শেষ করেছ। এখন কী করবে?`;
    actions = `<button class="btn" data-a="other">অন্য অধ্যায়ে যাও</button><button class="btn ghost" data-a="target">পরের টার্গেট ${toBn(m.target)}/${toBn(m.questions)} সেট করো</button>`;
  } else if (wasPassed) {
    msg = `${toBn(score)}/${toBn(qs.length)} পেয়েছ। টার্গেট ${toBn(e.target || m.target)}-এর জন্য আরও মডেল টেস্ট দিতে হবে। হাল ছেড়ো না! `;
    actions = `<button class="btn" data-a="again">${ic('refresh')} আবার মডেল টেস্ট</button><button class="btn ghost" data-a="other">অন্য অধ্যায়ে যাও</button>`;
  } else {
    msg = `${toBn(score)}/${toBn(qs.length)} পেয়েছ। ${toBn(m.pass)} না পাওয়া পর্যন্ত এই অধ্যায়ের মডেল টেস্ট চালিয়ে যেতে হবে। ভুলগুলো দেখে আবার চেষ্টা করো! `;
    actions = `<button class="btn" data-a="again">${ic('refresh')} আবার মডেল টেস্ট</button><button class="btn ghost" data-a="wrong">${ic('xCircle')} ভুলগুলো প্র্যাকটিস</button>`;
  }
  root.innerHTML = `
    <div class="card" style="text-align:center">
      <div class="score-ring" style="background:conic-gradient(${color} ${pct}%, var(--line) 0)"><div class="in"><div><b>${toBn(score)}</b><div class="muted small">/${toBn(qs.length)}</div></div></div></div>
      ${state.out ? `<div class="eg-note">⚠️ টেস্ট চলার সময় ${toBn(state.out)} বার বাইরে গিয়েছিলে${state.forced ? ` — ${toBn(OUT_LIMIT)} বার হওয়ায় টেস্ট নিজে থেকে জমা হয়েছে` : ''}। পরের বার পুরো সময় পাতায় থেকো।</div>` : ''}
      <div class="result-msg">${msg}</div>
      <div class="stats">
        <div class="stat"><b style="color:var(--ok)">${toBn(score)}</b><span>সঠিক</span></div>
        <div class="stat"><b style="color:var(--bad)">${toBn(wrong)}</b><span>ভুল</span></div>
        <div class="stat"><b>${toBn(skip)}</b><span>উত্তর দেয়নি</span></div>
        <div class="stat"><b>${fmtTime(dur / 1000)}</b><span>সময় লেগেছে</span></div>
      </div>
      <div class="row-end" style="justify-content:center">${actions}</div>
      <button type="button" class="linkbtn" id="shareRes" style="margin-top:10px">${ic('send')} বন্ধুকে ফল জানাও</button>
    </div>
    <div class="row-between" style="margin:4px 4px 10px"><h3>উত্তরপত্র</h3>
      <label class="check small"><input type="checkbox" id="onlyWrong"> শুধু ভুল/বাদ</label></div>
    <div id="review"></div>`;
  $('#shareRes').onclick = async () => (await import('./coupon.js')).shareResult({ S, user, sid: (profile || {}).sid, settings }, `আমি মডেল টেস্টে ${toBn(score)}/${toBn(qs.length)} পেয়েছি!`, { title: score >= m.target ? 'টার্গেট ছুঁয়েছি! 🎯' : 'মডেল টেস্টের ফল', big: `${toBn(score)}/${toBn(qs.length)}`, sub: (profile.name || '').split(' ')[0] });
  if (score >= m.target || (passedNow && !wasPassed)) confetti();
  const lay = stimLayout(qs);
  const drawReview = (onlyWrong) => {
    $('#review').innerHTML = qs.map((q, i) => {
      const p = state.picks[i];
      if (onlyWrong && p === q.ans) return '';
      // when filtering, every shown question carries its own উদ্দীপক
      return `<div>${questionHtml(q, { number: i + 1, picked: p, reveal: true, showExpl: true, ...(onlyWrong ? {} : lay[i]) })}
        <div class="q-actions" style="margin:-6px 0 14px">${q.vid ? `<button class="btn small video" data-sv="${i}">সমাধান ভিডিও দেখো</button>` : ''}
          <button class="btn ghost small" data-tk="${i}">বুঝিনি — শিক্ষককে জিজ্ঞেস করো</button>
          <button class="btn ghost small report-btn" data-rp="${i}">${ic('alert')} প্রশ্নে ভুল আছে?</button></div></div>`;
    }).join('');
    $$('#review .opts').forEach((o) => o.classList.add('locked'));
    $$('[data-tk]').forEach((b) => b.onclick = () => openTicket(key, qs[+b.dataset.tk], state.picks[+b.dataset.tk]));
    $$('[data-sv]').forEach((b) => b.onclick = () => openVideo(qs[+b.dataset.sv].vid, `প্রশ্ন ${toBn(+b.dataset.sv + 1)}-এর সমাধান`));
    $$('[data-rp]').forEach((b) => b.onclick = () => openReport(key, qs[+b.dataset.rp], state.picks[+b.dataset.rp]));
  };
  $('#onlyWrong').onchange = (ev) => drawReview(ev.target.checked);
  drawReview(false);
  $$('[data-a]', root).forEach((b) => b.onclick = async () => {
    const a = b.dataset.a;
    const loc = findChapter(cur, key);
    if (a === 'other') go(`#/s/${loc.level}/${loc.subject.id}`);
    if (a === 'again') startExam(key, mode);
    if (a === 'wrong') go(`#/practice/${key}/wrong`);
    if (a === 'target') {
      e.target = m.target;
      saveNow();
      toast(`টার্গেট ${toBn(m.target)}/${toBn(m.questions)} সেট হয়েছে `, 'ok');
      startExam(key, mode);
    }
  });
}

function confetti() {
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#4f46e5', '#16a34a', '#f59e0b', '#ef4444', '#06b6d4', '#a855f7'];
  for (let i = 0; i < 90; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDuration = 1.8 + Math.random() * 1.8 + 's';
    p.style.animationDelay = Math.random() * 0.6 + 's';
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 4500);
}

// ---------------- profile ----------------
// Student ID shown on the profile: stable, short, from the account id.
const studentId = () => {
  let h = 0;
  for (const ch of user.uid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 'OA-' + h.toString(36).toUpperCase().padStart(6, '0').slice(-6);
};
const initials = (name) => (name || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const avatarHtml = (size = 84) => (profile || {}).photo
  ? `<img class="avatar" src="${esc(profile.photo)}" alt="" style="width:${size}px;height:${size}px">`
  : `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size / 2.6)}px">${esc(initials(profile.name))}</span>`;
const dayKey = (d) => new Date(+d + 216e5).toISOString().slice(0, 10); // Bangladesh date, whatever the phone's time zone

// All model tests of the current version and standard, newest first.
function allTests() {
  const out = [];
  for (const [key, c] of Object.entries(prog.ch)) {
    const { track, ver } = splitBank(key);
    if (ver !== curVer() || !c.ex) continue;
    for (const [mode, e] of Object.entries(c.ex)) for (const x of e.hist || []) out.push({ ...x, key, mode, track });
  }
  return out.sort((a, b) => b.at - a.at);
}

// Topic accuracy over every chapter of the current version.
function topicStats() {
  const out = [];
  for (const [key, c] of Object.entries(prog.ch)) {
    if (splitBank(key).ver !== curVer() || !c.tp) continue;
    const loc = findChapter(cur, key);
    for (const [topic, [a, ok]] of Object.entries(c.tp)) if (a >= 5) out.push({ topic, a, acc: Math.round((ok / a) * 100), where: loc ? loc.subject.name : '' });
  }
  return out;
}

const BADGES = [
  { id: 'first', name: 'প্রথম পদক্ষেপ', desc: 'প্রথম MCQ-এর উত্তর', ok: () => prog.tot.a >= 1 },
  { id: 'hundred', name: 'শতক', desc: '১০০টি MCQ সমাধান', ok: () => prog.tot.a >= 100 },
  { id: 'thousand', name: 'হাজারি', desc: '১০০০টি MCQ সমাধান', ok: () => prog.tot.a >= 1000 },
  { id: 'test1', name: 'প্রথম মডেল টেস্ট', desc: 'একটি মডেল টেস্ট শেষ', ok: () => prog.tot.t >= 1 },
  { id: 'test25', name: 'টেস্ট যোদ্ধা', desc: '২৫টি মডেল টেস্ট', ok: () => prog.tot.t >= 25 },
  { id: 'chapter', name: 'অধ্যায় জয়', desc: 'প্রথম অধ্যায় শেষ (পাস)', ok: () => summary().passed >= 1 },
  { id: 'chapter5', name: 'পাঁচে পাঁচ', desc: '৫টি অধ্যায় শেষ', ok: () => summary().passed >= 5 },
  { id: 'perfect', name: 'নিখুঁত', desc: 'কোনো টেস্টে পূর্ণ নম্বর', ok: () => allTests().some((x) => x.s === x.n) },
  { id: 'streak7', name: 'সাত দিনের ধারা', desc: 'টানা ৭ দিন পড়া', ok: () => (prog.streak.best || prog.streak.n) >= 7 },
  { id: 'streak30', name: 'মাসের ধারা', desc: 'টানা ৩০ দিন পড়া', ok: () => (prog.streak.best || prog.streak.n) >= 30 },
  { id: 'sharp', name: 'তীক্ষ্ণ', desc: '২০০+ উত্তরে ৯০% সঠিক', ok: () => prog.tot.a >= 200 && prog.tot.c / prog.tot.a >= 0.9 },
  { id: 'helper', name: 'সাহায্যকারী', desc: 'প্রশ্নের ভুল ধরিয়ে দেওয়া', ok: () => !!profile.reported },
];

let profTab = 'prog';
// a champion's badges stand at the top of the profile
async function showMyBadges() {
  if (!S.weekly) return;
  const x = await S.weekly({ do: 'mine' }).catch(() => null);
  const html = x && badgesHtml(x.badges);
  if (html && location.hash.startsWith('#/profile')) root.insertAdjacentHTML('afterbegin', `<div class="card champion-card"><h3>${icon('trophy')} সাপ্তাহিক পরীক্ষার ব্যাজ</h3>${html}<a class="linkbtn" href="#/ranking">লিডারবোর্ড দেখো →</a></div>`);
}

// the optional number check on the profile: never needed for anything, only offered
async function profileVerify() {
  const box = $('#pfVerify');
  const ph = profile.phone || (String((user && user.email) || '').endsWith(PHONE_DOMAIN) ? user.email.split('@')[0] : '');
  if (!box || !ph || !S.sendOtp) return;
  const [ok, cfg] = await Promise.all([S.getOne('phoneOk', user.uid).catch(() => null), S.getAppSettings().catch(() => ({}))]);
  if (!$('#pfVerify')) return;
  if (ok) { box.innerHTML = `<p class="small muted" style="margin:8px 2px">✅ মোবাইল নম্বর যাচাই করা: <b>${esc(ph)}</b></p>`; return; }
  if (!cfg.otpOn || !cfg.otpSignup) return;
  box.innerHTML = `<div class="mine-list"><button class="mine-row" id="pfVerifyGo">📱<span class="grow">মোবাইল নম্বর যাচাই করো <span class="small muted">(ঐচ্ছিক)</span></span>${ic('next')}</button></div>`;
  $('#pfVerifyGo').onclick = async () => {
    try {
      const { signupOtp } = await import('./reset-sms.js');
      if (await signupOtp(S, ph, true)) { toast('নম্বর যাচাই হয়েছে ✅', 'ok'); profileVerify(); }
    } catch (e) { toast(e.message, 'bad'); }
  };
}

function renderProfile() {
  setTop('আমার প্রোফাইল', true);
  setTimeout(() => profileVerify().catch(() => {}), 0);
  setTimeout(() => {
    const b = $('#pfDel');
    if (b) b.onclick = async () => {
      if (!(await confirmBox('অ্যাকাউন্ট মুছে ফেলতে চাও? WhatsApp-এ অনুরোধের মেসেজ তৈরি হবে, পাঠালেই আমরা মুছে দেব (৩০ দিনের মধ্যে)।', 'হ্যাঁ, অনুরোধ করব'))) return;
      const ph = profile.phone || (String((user && user.email) || '').endsWith(PHONE_DOMAIN) ? user.email.split('@')[0] : '');
      window.open(`https://wa.me/88${ORG.whatsapp}?text=${encodeURIComponent(`আমার Orbit Academy অ্যাকাউন্ট মুছে দিন। আইডি: ${studentId()}${ph ? `, নম্বর: ${ph}` : ''}`)}`, '_blank', 'noopener');
    };
  }, 0);
  const tests = allTests();
  const avgPct = tests.length ? Math.round(tests.reduce((a, x) => a + (x.s / x.n) * 100, 0) / tests.length) : 0;
  const acc = prog.tot.a ? Math.round((prog.tot.c / prog.tot.a) * 100) : 0;
  const streakNow = liveStreak(prog);
  const studyDays = Object.values(prog.days).filter((n) => n > 0).length;
  const track = curTrack();
  const subs = levelSubjects(profile.level, track);
  const topics = topicStats();
  const strong = topics.filter((x) => x.acc >= 85).sort((a, b) => b.acc - a.acc).slice(0, 3);
  const weak = topics.filter((x) => x.acc < 70).sort((a, b) => a.acc - b.acc).slice(0, 3);
  const badges = BADGES.map((b) => ({ ...b, got: b.ok() }));

  root.innerHTML = `
    ${plus.walletStripHtml().replace('class="wallet-strip"', 'class="wallet-strip pf-wallet"')}
    <div class="hero profile-hero">
      <div class="row" style="gap:16px;align-items:center;flex-wrap:nowrap">
        <div class="avatar-wrap">${avatarHtml(84)}</div>
        <div style="min-width:0">
          <h2 style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(profile.name || '')}</h2>
          <p class="sub">আইডি: <b>${studentId()}</b>${profile.createdAt ? ` · সদস্য ${fmtDate(profile.createdAt)} থেকে` : ''}</p>
          <div class="pchips">
            <span>${esc(VERSIONS[curVer()].short)}</span><span>${esc(cur.levels[profile.level].name)}</span>
            <span>${esc(GROUPS[profile.group] || '')}</span><span>${esc(TRACKS[track].short)}</span>
          </div>
        </div>
      </div>
      <div class="pf-stats"><span class="pf-flame ${flame(streakNow).cls}"><b>🔥 ${toBn(streakNow)}</b>দিনের ধারা${prog.streak.shield ? ` · 🛡️${toBn(prog.streak.shield)}` : ''}</span><span><b>${toBn(acc)}%</b>সঠিক</span><span><b>${toBn(summary().passed)}</b>অধ্যায় শেষ</span></div>
      <div class="row-end" style="margin-top:12px;gap:8px"><button class="btn small light" id="pReport">${ic('chart')} আমার পূর্ণ রিপোর্ট</button><button class="btn small ghost light" id="pedit">${ic('edit')} প্রোফাইল এডিট</button></div>
    </div>

    <div class="quick">
      <button data-q="#/review">${icon('refresh')}রিভিশন${(() => { const n = study.reviewCounts().w; return n ? `<span class="qn">${toBn(n)}</span>` : ''; })()}</button>
      <button data-q="#/tickets">${icon('ticket')}টিকেট</button>
      <button data-q="#/wallet">${icon('wallet')}ওয়ালেট</button>
      <button data-q="#/hall">${icon('trophy')}সম্মাননা</button>
    </div>
    <div id="pfVerify"></div>
    <div class="section-h mine-h"><h3>আরও ফিচার</h3></div>
    <div class="mine-list">
      <button class="mine-row" data-q="#/tutors">${ic('users')}<span class="grow">লাইভ শিক্ষক</span>${ic('next')}</button>
      <button class="mine-row" data-q="#/classes">${ic('calendar')}<span class="grow">আমার লাইভ ক্লাস</span>${ic('next')}</button>
      <button class="mine-row" data-q="#/events">${ic('flag')}<span class="grow">ক্যাম্পেইন — পরীক্ষা ও গিফট</span>${ic('next')}</button>
      <button class="mine-row" data-q="#/orders">${ic('truck')}<span class="grow">আমার অর্ডার</span>${ic('next')}</button>
      <button class="mine-row" id="pfDel">${ic('trash')}<span class="grow">অ্যাকাউন্ট মুছে ফেলার অনুরোধ</span>${ic('next')}</button>
    </div>
    <div class="seg"><button data-ps="prog" class="${profTab === 'prog' ? 'on' : ''}">${ic('chart')} প্রোগ্রেস</button><button data-ps="win" class="${profTab === 'win' ? 'on' : ''}">${ic('award')} অর্জন</button><button data-ps="acc" class="${profTab === 'acc' ? 'on' : ''}">${ic('sliders')} অ্যাকাউন্ট</button></div>

    <div class="psec ${profTab === 'prog' ? 'on' : ''}" data-sec="prog">
    <div class="card"><h3>আমার পরিসংখ্যান</h3>
      <div class="stats stats-8">
        <div class="stat"><b>${toBn(prog.tot.a)}</b><span>মোট উত্তর</span></div>
        <div class="stat"><b>${toBn(acc)}%</b><span>সঠিকের হার</span></div>
        <div class="stat"><b>${toBn(prog.tot.t)}</b><span>মডেল টেস্ট</span></div>
        <div class="stat"><b>${toBn(avgPct)}%</b><span>টেস্টে গড় নম্বর</span></div>
        <div class="stat"><b>${toBn(summary().passed)}</b><span>অধ্যায় শেষ</span></div>
        <div class="stat"><b>${toBn(streakNow)}</b><span>বর্তমান ধারা</span></div>
        <div class="stat"><b>${toBn(Math.max(prog.streak.best || 0, prog.streak.n || 0))}</b><span>সেরা ধারা</span></div>
        <div class="stat"><b>${toBn(studyDays)}</b><span>পড়ার দিন</span></div>
      </div></div>

    <div class="card"><h3>শক্তি ও দুর্বলতা</h3>
      ${strong.length || weak.length ? `<div class="sw-grid">
        <div><p class="small" style="color:var(--ok)"><b>যেগুলোতে তুমি দারুণ</b></p>${strong.map((x) => `<div class="tp-sw ok"><span>${esc(x.topic)}</span><b>${toBn(x.acc)}%</b></div>`).join('') || '<p class="muted small">আরও প্র্যাকটিস করলে দেখাবে</p>'}</div>
        <div><p class="small" style="color:var(--bad)"><b>যেগুলোতে আরও কাজ দরকার</b></p>${weak.map((x) => `<div class="tp-sw bad"><span>${esc(x.topic)}</span><b>${toBn(x.acc)}%</b></div>`).join('') || '<p class="muted small">কোনো দুর্বল টপিক নেই</p>'}</div>
      </div>` : '<p class="muted">কোনো টপিকে ৫টি উত্তর দিলে এখানে দেখাবে।</p>'}</div>

    <div class="card"><h3>বিষয়ভিত্তিক প্রোগ্রেস</h3>
      ${subs.length ? subs.map(({ s, chaps }) => {
        const keys = chaps.map((c) => bankKey(chapterKey(profile.level, s.id, c.id), track, curVer()));
        const pct = keys.reduce((a, k) => a + chapterPct(k), 0) / keys.length;
        const passed = keys.filter(isPassed).length;
        return `<div class="subj-row"><div class="row-between"><b>${esc(s.name)}</b><span class="small muted">${toBn(passed)}/${toBn(keys.length)} অধ্যায় শেষ · ${toBn(Math.round(pct))}%</span></div>${progressBar(pct, passed === keys.length ? 'ok' : '')}</div>`;
      }).join('') : '<p class="muted">তোমার জন্য অধ্যায় যোগ হলে এখানে দেখাবে।</p>'}</div>

    <div class="card"><h3>মডেল টেস্টের প্রোগ্রেস</h3>
      ${tests.length ? `${sparkline(tests.slice(0, 12).reverse())}
        <div style="margin-top:8px">${tests.slice(0, 5).map((x) => {
          const loc = findChapter(cur, x.key);
          const pass = x.s >= EXAM(x.mode).pass;
          return `<div class="hist"><span>${fmtDate(x.at)} · ${loc ? esc(loc.chapter.name) : ''} <span class="muted small">(${esc((TRACKS[x.mode] || TRACKS.board).short)})</span></span>
            <b style="color:${pass ? 'var(--ok)' : 'var(--bad)'}">${toBn(x.s)}/${toBn(x.n)}</b></div>`;
        }).join('')}</div>` : '<p class="muted">এখনো কোনো মডেল টেস্ট দাওনি। যেকোনো অধ্যায়ে "এক্সাম" থেকে শুরু করো।</p>'}</div>

    <div class="card"><h3>পড়ার ক্যালেন্ডার</h3>
      <p class="muted small">গত ১২ সপ্তাহ — রং যত গাঢ়, সেদিন তত বেশি প্রশ্ন।</p>${heatmap()}${last7()}</div>
    </div>

    <div class="psec ${profTab === 'win' ? 'on' : ''}" data-sec="win">
    ${plus.successHtml()}
    <div class="card"><h3>আজকের চ্যালেঞ্জ</h3>
      <p class="muted small">গত ৯০ দিনে ${toBn(Object.keys(prog.dh || {}).length)} দিন চ্যালেঞ্জ শেষ করেছ${Object.keys(prog.dh || {}).length ? ` · গড় ${toBn(Math.round(Object.values(prog.dh).reduce((a, x) => a + x.c / x.n, 0) / Object.keys(prog.dh).length * 100))}% সঠিক` : ''}।</p>
      <div class="row-end" style="justify-content:flex-start"><button class="btn small" data-q="#/daily">${ic('target')} আজকেরটা দাও</button></div></div>
    <div class="card"><h3>অর্জন</h3>
      <p class="muted small">${toBn(badges.filter((b) => b.got).length)}/${toBn(badges.length)}টি অর্জিত</p>
      <div class="badges">${badges.map((b) => `<div class="badge ${b.got ? 'got' : ''}" title="${esc(b.desc)}">
        <span class="medal">${icon('medal')}</span><b>${esc(b.name)}</b><span>${esc(b.desc)}</span></div>`).join('')}</div></div>
    </div>

    <div class="psec ${profTab === 'acc' ? 'on' : ''}" data-sec="acc">
    <div class="card"><h3>অ্যাকাউন্ট ও সেটিংস</h3>
      <div class="set-row"><span>ইমেইল</span><b>${esc(String(user.email || '').endsWith(PHONE_DOMAIN) ? '—' : user.email || '—')}</b></div>
      <div class="set-row"><span>মোবাইল</span><b>${esc(profile.phone || '—')} <button class="linkbtn" id="pphone">বদলাও</button></b></div>
      <div class="set-row"><span>WhatsApp</span><b>${esc(profile.whatsapp || '—')} <button class="linkbtn" id="pwa">বদলাও</button></b></div>
      <div class="set-row"><span>ওয়ালেট</span><b>${(() => { const w = plus.walletInfo(); return w ? '৳' + toBn(w.balance || 0) : '—'; })()} <button class="linkbtn" id="pwal">দেখো</button></b></div>
      <div class="set-row"><span>প্রতিদিনের লক্ষ্য</span><b>${toBn(profile.goal || 30)}টি MCQ <button class="linkbtn" id="pgoalN">বদলাও</button></b></div>
      <div class="set-row"><span>পরীক্ষার তারিখ</span><b>${profile.examDate ? `${esc(profile.examName || '')} · ${fmtDate(new Date(profile.examDate).getTime())}` : '—'} <button class="linkbtn" id="cdSet">${profile.examDate ? 'বদলাও' : 'দাও'}</button></b></div>
      <div class="set-row"><span>আমার লক্ষ্য</span><b>${esc(TRACKS[track].goal)} <button class="linkbtn" id="pgoal">বদলাও</button></b></div>
      <div class="row-end">
        <button class="btn ghost small" id="ptheme">ডার্ক/লাইট মোড</button>
        ${window.matchMedia('(display-mode: standalone)').matches ? '' : '<button class="btn ghost small" id="inst">ফোনে অ্যাপ ইনস্টল</button>'}
        <button class="btn bad small" id="pout">লগআউট</button>
      </div>
      <p class="muted small" style="margin-top:10px">ফোনে অ্যাপ হিসেবে রাখতে: Android (Chrome) মেনু ⋮ → Install app · iPhone (Safari) Share → Add to Home Screen</p></div>
    </div>`;

  $$('[data-ps]').forEach((b) => b.onclick = () => { profTab = b.dataset.ps; $$('[data-ps]').forEach((x) => x.classList.toggle('on', x === b)); $$('.psec').forEach((s) => s.classList.toggle('on', s.dataset.sec === profTab)); });
  $$('[data-q]').forEach((b) => b.onclick = () => go(b.dataset.q));
  $('#pgoalN').onclick = editProfile;
  study.bindCountdown(() => renderProfile());
  $('#pedit').onclick = editProfile;
  // the full report the admin sees of this student, the same for the student
  if ($('#wStrip')) $('#wStrip').onclick = () => go('#/wallet');
  $('#pReport').onclick = async () => {
    const [{ studentReport }, w] = await Promise.all([import('./admin-student.js'), S.getWallet(user.uid).catch(() => null)]);
    const tk = (n) => `৳${toBn(Math.round(n || 0))}`;
    const dt = (t) => { if (!t) return ''; const d = new Date(t + 216e5); return `${fmtDate(t)} ${toBn(String(d.getUTCHours()).padStart(2, '0'))}:${toBn(String(d.getUTCMinutes()).padStart(2, '0'))}`; };
    studentReport({ ...profile, uid: user.uid, email: profile.email || user.email || '' }, w, {
      S, self: true, metas: index, fmtTk: tk, fmtDT: dt,
      chName: (key) => { const l = findChapter(cur, key); return l ? `${l.subject.name} · ${l.chapter.name}` : key; },
      levelName: (lv) => ((cur.levels || {})[lv] || {}).name || String(lv || '').toUpperCase(),
      groupName: (g) => GROUPS[g] || '', trackName: (t) => (TRACKS[t] || {}).short || t,
      kindName: { recharge: 'রিচার্জ', reward: 'পুরস্কার', refund: 'ফেরত', adjust: 'সংশোধন', plan: 'সাবস্ক্রিপশন', join: 'ক্যাম্পেইন', refer: 'রেফার পুরস্কার', cashback: 'ক্যাশব্যাক' },
    });
  };
  $('#pgoal').onclick = () => renderOnboarding(true);
  $('#pphone').onclick = () => renderPhoneStep(true);
  $('#pwa').onclick = () => go('#/whatsapp');
  $('#pwal').onclick = () => go('#/wallet');
  $('#ptheme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  import('./pages.js').then(async (m) => m.footer(root, await m.siteInfo(S))).catch(() => {});
  $('#pout').onclick = async () => { if (!(await askLogout())) return; await saveNow(); await S.signOut(); location.hash = ''; };
  $('#pout').insertAdjacentHTML('beforebegin', `<button class="btn ghost block" id="ppass" style="margin-bottom:8px">${ic('lock')} পাসওয়ার্ড বানাও / বদলাও</button>`);
  $('#ppass').onclick = () => passwordWindow(S, user.email);
  if ($('#inst')) $('#inst').onclick = installApp;
}

function editProfile() {
  const m = modal(`<h2>প্রোফাইল এডিট</h2>
    <div class="row" style="gap:14px;margin-bottom:12px"><div id="avPrev">${avatarHtml(72)}</div>
      <div><button class="btn small ghost" id="avPick">ছবি দাও</button> ${profile.photo ? '<button class="btn small ghost" id="avDel">ছবি সরাও</button>' : ''}
      <p class="muted small" style="margin-top:4px">ছোট করে সেভ হবে</p></div></div>
    <label class="field"><span>নাম</span><input id="pn" value="${esc(profile.name || '')}" maxlength="60"></label>
    <label class="field"><span>প্রতিদিনের লক্ষ্য (কয়টি MCQ)</span><input id="pg" type="number" min="5" max="500" value="${esc(profile.goal || 30)}"></label>
    <div class="form-row"><label class="field"><span>জেলা</span><select id="pdist"><option value="">— বেছে নাও —</option>${DISTRICTS.map((d) => `<option ${profile.district === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label>
      <label class="field"><span>কলেজ / স্কুল</span><input id="pcol" maxlength="60" placeholder="যেমন: ঢাকা কলেজ" value="${esc(profile.college || '')}"></label></div>
    <p class="muted small">গেমের জেলা আর কলেজের লিডারবোর্ডে এগুলো দেখায়।</p>
    <div class="row-end"><button class="btn" id="psave">সেভ</button></div>`);
  let photo = profile.photo || '';
  $('#avPick', m.el).onclick = () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = async () => {
      if (!inp.files[0]) return;
      try {
        photo = await squareImage(inp.files[0], 160);
        $('#avPrev', m.el).innerHTML = `<img class="avatar" src="${photo}" alt="" style="width:72px;height:72px">`;
      } catch { toast('ছবিটা পড়া যায়নি', 'bad'); }
    };
    inp.click();
  };
  if ($('#avDel', m.el)) $('#avDel', m.el).onclick = () => { photo = ''; $('#avPrev', m.el).innerHTML = `<span class="avatar" style="width:72px;height:72px;font-size:28px">${esc(initials(profile.name))}</span>`; };
  $('#psave', m.el).onclick = async () => {
    const name = $('#pn', m.el).value.trim();
    if (!name) return toast('নাম লেখো', 'bad');
    profile.name = name;
    profile.goal = Math.min(500, Math.max(5, parseInt($('#pg', m.el).value, 10) || 30));
    profile.photo = photo;
    profile.district = $('#pdist', m.el).value;
    profile.college = $('#pcol', m.el).value.trim().slice(0, 60);
    await S.saveProfile(user.uid, { name: profile.name, goal: profile.goal, photo: profile.photo, district: profile.district, college: profile.college });
    m.close();
    toast('প্রোফাইল সেভ হয়েছে', 'ok');
    renderProfile();
  };
}

// Center-cropped square JPEG data URL (small enough to keep in the profile).
async function squareImage(file, size) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const g = cv.getContext('2d');
  g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  return cv.toDataURL('image/jpeg', 0.8);
}

// 12-week activity grid, Saturday-first columns like a calendar.
function heatmap() {
  const weeks = 12;
  const end = new Date((Date.now() - ((Date.now() + 216e5) % 864e5))); // Bangladesh midnight today
  const start = new Date(end.getTime() - (weeks * 7 - 1) * 86400000);
  start.setTime(start.getTime() - ((new Date(start.getTime() + 216e5).getUTCDay() + 1) % 7) * 86400000); // back to Saturday
  const max = Math.max(1, ...Object.values(prog.days));
  let cells = '';
  for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 86400000)) {
    const n = prog.days[dayKey(d)] || 0;
    const lvl = n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4));
    cells += `<i class="l${lvl}" title="${fmtDate(d.getTime())}: ${toBn(n)}টি"></i>`;
  }
  return `<div class="heat">${cells}</div>
    <div class="heat-legend small muted">কম <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> বেশি</div>`;
}

// Score trend of recent tests, as percentages.
function sparkline(list) {
  const w = 300, hgt = 80, pad = 8;
  const pts = list.map((x, i) => {
    const px = list.length === 1 ? w / 2 : pad + (i * (w - 2 * pad)) / (list.length - 1);
    const py = hgt - pad - ((x.s / x.n) * (hgt - 2 * pad));
    return [px, py];
  });
  const passY = hgt - pad - (0.9 * (hgt - 2 * pad));
  return `<svg class="spark" viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none" aria-label="টেস্টের নম্বরের গ্রাফ">
    <line x1="0" x2="${w}" y1="${passY}" y2="${passY}" class="pass"/>
    <polyline points="${pts.map((p) => p.join(',')).join(' ')}" class="ln"/>
    ${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3.5" class="${list[i].s >= EXAM(list[i].mode).pass ? 'ok' : 'bad'}"/>`).join('')}
  </svg><p class="muted small">শেষ ${toBn(list.length)}টি টেস্ট · ড্যাশ লাইন = ৯০% (পাসের কাছাকাছি)</p>`;
}
function last7() {
  const days = [];
  for (let k = 6; k >= 0; k--) {
    const d = new Date(Date.now() - k * 86400000 + 216e5); // Bangladesh time, read with the UTC getters
    const ds = d.toISOString().slice(0, 10);
    days.push({ label: ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'][d.getUTCDay()], n: prog.days[ds] || 0 });
  }
  const max = Math.max(1, ...days.map((d) => d.n));
  return `<p class="small muted" style="margin-top:8px">গত ৭ দিনে কত প্রশ্নের উত্তর দিয়েছ</p>
    <div style="display:flex;gap:6px;align-items:flex-end;height:110px;margin-top:6px">${days.map((d) => `
      <div style="flex:1;text-align:center;font-size:11px"><div style="font-size:11px">${d.n ? toBn(d.n) : ''}</div>
        <div style="height:${Math.round((d.n / max) * 70)}px;min-height:2px;background:var(--brand);border-radius:6px 6px 0 0"></div>
        <div class="muted">${d.label}</div></div>`).join('')}</div>`;
}

// back to the top: a round button once the page has been scrolled far (every page)
(() => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'to-top'; b.hidden = true; b.setAttribute('aria-label', 'একদম উপরে যাও');
  b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  b.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  const on = () => { b.hidden = window.scrollY < 900; };
  window.addEventListener('scroll', on, { passive: true });
  window.addEventListener('hashchange', () => setTimeout(on, 300));
  if (document.body) document.body.appendChild(b); else addEventListener('DOMContentLoaded', () => document.body.appendChild(b));
})();
