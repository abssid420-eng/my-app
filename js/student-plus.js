import { onlineBonus } from './ui.js';
// Student side: wallet & subscription, free chapters, campaigns (special exams, challenges),
// announcements, "আমাদের সাফল্য", WhatsApp number and activity time for the admin dashboard.
import { normalizePhone, trxKey } from './store.js';
import { KINDS, phase, eligibility, challengeProgress, rankResults, fmtCountdown, plans, freeLimit, paywallOn, chapterOf, DAY } from './campaigns.js';
import { findChapter } from './curriculum.js';
import { TRACKS, splitBank } from './config.js';
import { $, $$, esc, toBn, toast, modal, confirmBox, fmtTime, fmtDate, questionHtml, explHtml, stimLayout, pickGrouped, spreadTopics, progressBar, ic, icon, rankBadge, once, optionOrder, permuteOpts } from './ui.js';
import { payDirect, finishDirect, canPayDirect } from './directpay.js';
import { inApp, APP_NO, appNote } from './playapp.js';
import { agreeHtml, agreed, bindAgree } from './agree.js';
import { showReceipt } from './invoice.js';
import { guardExam } from './exam-guard.js';

let C = null; // context from app.js (getters)
let wallet = null;
let events = [];
let news = [];
let myResults = {};
let myClaims = {};
let success = {};

export async function initPlus(ctx) {
  C = ctx;
  await refresh();
  startActivity();
}
export async function refresh() {
  const S = C.S;
  const uid = C.user.uid;
  const safe = (p, d) => p.catch(() => d);
  [wallet, events, news, myResults, myClaims, success] = await Promise.all([
    safe(S.getWallet(uid), null), safe(S.listEvents(), []), safe(S.listNews(), []),
    safe(S.myEventResults(uid), {}), safe(S.myClaims(uid), {}), safe(S.getSuccess(), {}),
  ]);
  if (!wallet) { wallet = { balance: 0, planUntil: 0, free: [], joined: {}, unavailable: true }; }
}
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const fmtDT = (t) => { const d = new Date(new Date(t).getTime() + 216e5); d.getHours = d.getUTCHours; d.getMinutes = d.getUTCMinutes; return `${fmtDate(t)} ${toBn(String(d.getHours()).padStart(2, '0'))}:${toBn(String(d.getMinutes()).padStart(2, '0'))}`; };
const planActive = () => wallet && wallet.planUntil > Date.now();
// events meant for this student (level / version / group)
const mine = (ev) => {
  const p = C.profile;
  if (ev.level && ev.level !== p.level) return false;
  if (ev.ver && ev.ver !== (p.ver === 'en' ? 'en' : 'bn')) return false;
  if (ev.group && ev.group !== 'all' && ev.group !== p.group) return false;
  return true;
};

// ---------------- activity (time spent, for the admin dashboard) ----------------
let pend = { ms: 0, q: 0, c: 0, w: 0, x: 0, o: 1 };
let more = { s: {}, p: {}, ch: {} }; // per 5-minute slot, per part of the app, per chapter (for the analytics page)
// an open but untouched app is not study time (a long question is allowed idleSec, a video 15 minutes)
let touched = Date.now();
for (const e of ['pointerdown', 'pointermove', 'keydown', 'scroll', 'wheel', 'touchstart']) addEventListener(e, () => { touched = Date.now(); }, { passive: true, capture: true });
const inUse = () => document.hasFocus() && Date.now() - touched < (document.querySelector('#root iframe, #root video') ? 900 : idleSec) * 1000;
let idleSec = 180;
export const setIdle = (s) => { if (Number(s) >= 30) idleSec = Number(s); };
const slotNow = () => Math.floor(((Date.now() + 216e5) % 864e5) / 300000); // 5-minute slot of the day, Bangladesh time
const AREAS = { practice: 'practice', exam: 'test', test: 'test', weekly: 'weekly', course: 'course', courses: 'course', shop: 'shop', book: 'shop', books: 'shop', points: 'points', ranking: 'points', review: 'review' };
const areaNow = () => AREAS[(location.hash.split('/')[1] || '').split('?')[0]] || 'other';
function addTime(ms) {
  if (!inUse()) return;
  pend.ms += ms;
  const s = slotNow();
  more.s[s] = (more.s[s] || 0) + 1; // presence in this slot
  const a = areaNow();
  more.p[a] = (more.p[a] || 0) + ms;
}
let lastTick = Date.now();
let activityOn = false;
function startActivity() {
  if (activityOn) return;
  activityOn = true;
  setInterval(() => {
    const t = Date.now();
    if (document.visibilityState === 'visible') addTime(Math.min(t - lastTick, 60000));
    lastTick = t;
  }, 15000);
  setInterval(flushActivity, 120000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { addTime(Math.min(Date.now() - lastTick, 60000)); flushActivity(); }
    lastTick = Date.now();
  });
  setTimeout(flushActivity, 5000);
  window.addEventListener('pagehide', () => { flushActivity(); });
}
// an answered question (right or wrong); skipped ones are never counted
export function countAnswer(ok, guessed = false) {
  if (guessed) pend.j = (pend.j || 0) + 1; // tapped too fast to have been read
  pend.q++;
  if (ok === true) pend.c++; else if (ok === false) pend.w++;
  const k = (location.hash.match(/^#\/(?:practice|exam|test)\/([\w-]+)/) || [])[1];
  if (k) more.ch[k] = (more.ch[k] || 0) + 1;
}
export function countExam() { pend.x++; }
async function flushActivity() {
  if (!C || !C.user) return;
  // count the time since the last tick too
  if (document.visibilityState === 'visible') { addTime(Math.min(Date.now() - lastTick, 60000)); lastTick = Date.now(); }
  const inc = { ...pend, ...more };
  if (!inc.ms && !inc.q && !inc.x && !inc.o) return;
  pend = { ms: 0, q: 0, c: 0, w: 0, x: 0, o: 0 };
  more = { s: {}, p: {}, ch: {} };
  try { await C.S.logActivity(C.user.uid, inc, C.profile); } catch { /* the dashboard just misses a little */ }
}

// ---------------- WhatsApp number ----------------
export const needWhatsApp = () => !C.profile.whatsapp;
export function renderWhatsAppStep(fromProfile = false) {
  const p = C.profile;
  C.setTop('WhatsApp নম্বর', fromProfile);
  C.root.innerHTML = `<div class="auth-box">
    <div class="brand-hero"><img src="icons/logo-192.png" alt="" style="width:84px;height:84px">
      <h1 style="font-size:22px;margin-top:8px">তোমার সক্রিয় WhatsApp নম্বর</h1>
      <p class="muted">খবর আর রেজাল্ট এই নম্বরে যাবে।</p></div>
    <div class="card">
      <label class="check"><input type="checkbox" id="same" ${!p.whatsapp || p.whatsapp === p.phone ? 'checked' : ''}> মোবাইল নম্বরটাই (${esc(p.phone || '')}) আমার WhatsApp</label>
      <label class="field" id="waBox"><span>WhatsApp নম্বর</span><input id="wa" type="tel" inputmode="tel" placeholder="01XXXXXXXXX" value="${esc(p.whatsapp && p.whatsapp !== p.phone ? p.whatsapp : '')}"></label>
      <button class="btn block big" id="waGo" style="margin-top:12px">${fromProfile ? 'সেভ করো' : 'এগিয়ে যাও'}</button>
    </div></div>`;
  const sync = () => { $('#waBox').style.display = $('#same').checked ? 'none' : ''; };
  $('#same').onchange = sync;
  sync();
  $('#waGo').onclick = async () => {
    const wa = $('#same').checked ? p.phone : normalizePhone($('#wa').value);
    if (!wa) return toast('সঠিক WhatsApp নম্বর দাও, যেমন 01712345678', 'bad');
    p.whatsapp = wa;
    await C.S.saveProfile(C.user.uid, { whatsapp: wa });
    toast('WhatsApp নম্বর যুক্ত হয়েছে', 'ok');
    if (fromProfile) C.go('#/profile'); else C.route();
  };
}

// ---------------- free chapters & subscription ----------------
// a student's own limit: the general one plus chapters earned by referring friends (wallet.freeBonus, set by the server)
const myFree = (st) => freeLimit(st) + ((wallet && wallet.freeBonus) || 0);
// Can this chapter be opened? A chapter in any standard or version counts once.
export function access(key) {
  const st = C.settings;
  if (!paywallOn(st) || !wallet || wallet.unavailable) return { ok: true };
  if (planActive()) return { ok: true };
  const ck = chapterOf(key);
  // free chapters are for SSC/HSC (the board standard); admission standards are never free
  const admission = (String(key).split('.')[1] || 'board') !== 'board';
  if (wallet.free.includes(ck) && !admission) return { ok: true, free: true };
  // bought a book that comes with this subject's practice
  if ((wallet.owned || []).includes(ck.split('_').slice(0, 2).join('_'))) return { ok: true, owned: true };
  const left = admission ? 0 : myFree(st) - wallet.free.length;
  return { ok: false, left, admission };
}
// Ask before using a free chapter, or show the plans. Resolves true when the chapter may open.
export async function guardChapter(key) {
  const a = access(key);
  if (a.ok) return true;
  const loc = findChapter(C.cur, key);
  const name = loc ? loc.chapter.name : '';
  if (a.left > 0) {
    const used = myFree(C.settings) - a.left + 1;
    const ok = await confirmBox(`<b>${esc(name)}</b> তোমার <b>ফ্রি অধ্যায় ${toBn(used)}/${toBn(myFree(C.settings))}</b> হিসেবে খুলবে।<br><span class="muted small">একবার খুললে এই অধ্যায়ের প্র্যাকটিস, মডেল টেস্ট — সব সবসময়ের জন্য ফ্রি থাকবে।</span>`, 'খুলে দাও', 'পরে');
    if (!ok) return false;
    try {
      wallet = await C.S.spend(C.user.uid, { kind: 'free', ck: chapterOf(key), limit: myFree(C.settings) });
      toast('অধ্যায় খুলে গেছে ', 'ok');
      return true;
    } catch (e) { toast(e.message, 'bad'); return false; }
  }
  showPlans(name, a.admission);
  return false;
}
export function showPlans(name = '', admission = false) {
  const ps = plans(C.settings);
  const md = modal(`<h2>${ic('unlock')} সব অধ্যায় খুলে ফেলো</h2>
    <p class="muted">${name ? `<b>${esc(name)}</b> খুলতে সাবস্ক্রিপশন লাগবে। ` : ''}${admission ? 'ভর্তি প্রস্তুতির অধ্যায় ফ্রি নয় — ফ্রি অধ্যায় শুধু SSC ও HSC-র জন্য।' : `তোমার ${toBn(myFree(C.settings))}টি ফ্রি অধ্যায় শেষ।`} একটা প্ল্যান নিলে সব বিষয়ের সব অধ্যায় খোলা থাকবে।</p>
    <p class="plan-only"><b>কোর্স, বই ও লাইভ ক্লাস আলাদা।</b></p>
    <div class="plan-grid">${ps.map((p) => `<div class="plan ${p.id === 'yearly' ? 'best' : ''}">${p.id === 'yearly' ? '<span class="ribbon">সেরা দাম</span>' : ''}
      <h3>${p.name}</h3><div class="price">${fmtTk(p.price)}</div><p class="small muted">${esc(p.note)}</p>
      <button class="btn block" data-plan="${p.id}">ওয়ালেট থেকে কিনুন</button></div>`).join('')}</div>
    <div class="walletline">তোমার ওয়ালেটে আছে <b>${fmtTk(wallet.balance)}</b> <button class="linkbtn" id="toW">রিচার্জ করো →</button></div>`, { wide: true });
  $$('[data-plan]', md.el).forEach((b) => b.onclick = once(b, async () => {
    if (inApp()) return void toast(APP_NO, 'bad');
    const p = ps.find((x) => x.id === b.dataset.plan);
    if (wallet.balance + (wallet.bonus || 0) < p.price && canPayDirect(C)) { md.close(); return void payDirect(C, { price: p.price, title: `${p.name} প্ল্যান`, run: { type: 'spend', op: { kind: 'plan', plan: p.id, price: p.price, days: p.days, note: `${p.name} সাবস্ক্রিপশন (সরাসরি পেমেন্ট)` } } }); }
    if (wallet.balance + (wallet.bonus || 0) < p.price) { toast(`ওয়ালেটে ${fmtTk(p.price - wallet.balance - (wallet.bonus || 0))} কম আছে। আগে রিচার্জ করো।`, 'bad'); md.close(); C.go('#/wallet'); return; }
    if (!(await confirmBox(`<b>${p.name} প্ল্যান</b> — ${fmtTk(p.price)} ওয়ালেট থেকে কাটা হবে। নিশ্চিত?`, 'কিনুন', 'না'))) return;
    try {
      wallet = await C.S.spend(C.user.uid, { kind: 'plan', plan: p.id, price: p.price, days: p.days, note: `${p.name} সাবস্ক্রিপশন` });
      md.close();
      toast(`${p.name} প্ল্যান চালু! ${fmtDate(wallet.planUntil)} পর্যন্ত সব খোলা `, 'ok');
      C.route();
    } catch (e) { toast(e.message, 'bad'); }
  }));
  $('#toW', md.el).onclick = () => { md.close(); C.go('#/wallet'); };
}
// little strip for the home page (and the top of the profile)
export const walletStripHtml = () => walletStrip();
function walletStrip() {
  if (!wallet || wallet.unavailable) return '';
  const st = C.settings;
  const sub = planActive() ? `<span class="chip ok">${ic('check')} ${wallet.plan === 'yearly' ? 'বাৎসরিক' : 'মাসিক'} প্ল্যান · ${fmtDate(wallet.planUntil)} পর্যন্ত</span>`
    : paywallOn(st) ? `<span class="chip">ফ্রি অধ্যায় ${toBn(Math.max(0, myFree(st) - wallet.free.length))}/${toBn(myFree(st))} বাকি</span>` : '';
  return `<button class="wallet-strip" id="wStrip"><span class="wico">${ic('wallet')}</span><span class="grow"><b>${fmtTk(wallet.balance)}</b> <span class="muted small">ওয়ালেট</span></span>${sub}</button>`;
}

let walletTab = ''; // the wallet page's open tab, kept while the app is open
export async function renderWallet() {
  C.setTop('আমার ওয়ালেট', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  let tx = [];
  let tops = [];
  try { await refresh(); [tx, tops] = await Promise.all([C.S.myTx(C.user.uid).catch(() => []), C.S.myTopups(C.user.uid).catch(() => [])]); } catch { /* show what we have */ }
  const st = C.settings;
  const ps = plans(st);
  const kindName = { recharge: 'রিচার্জ', reward: 'পুরস্কার', refund: 'ফেরত', adjust: 'সংশোধন', plan: 'সাবস্ক্রিপশন', join: 'ক্যাম্পেইনে অংশগ্রহণ', refer: 'রেফার পুরস্কার 🎁', cashback: 'ক্যাশব্যাক 💰', code: 'বইয়ের গিফট কোড', gift: 'গিফট বোনাস' };
  const active = planActive();
  const daysLeft = active ? Math.ceil((wallet.planUntil - Date.now()) / DAY) : 0;
  const curPlan = ps.find((p) => p.id === wallet.plan) || ps[0];
  const leftPct = active ? Math.min(100, (daysLeft / curPlan.days) * 100) : 0;
  const freeNames = (wallet.free || []).map((ck) => { const k = Object.keys(C.index).find((x) => splitBank(x).ck === ck) || ck; const l = findChapter(C.cur, k); return l ? l.chapter.name : ''; }).filter(Boolean);
  const openTops = tops.filter((t) => t.status === 'open');
  // one thing at a time, in the order it is needed: balance, then add money / plan / history
  const cheapest = Math.min(...ps.map((p) => p.price));
  // recharge and plans are one page now ("add"); the other is the history
  if (!walletTab || walletTab === 'plan') walletTab = 'add';
  void cheapest;
  const online = !!(st.sslOn && C.S.startRecharge);
  const chips = [...new Set([100, ...ps.map((p) => p.price)])].filter((n) => n >= 10).sort((a, b) => a - b);
  const reqRow = (t) => `<div class="txrow"><span><b>${fmtTk(t.amount)}</b> · ${esc(t.way || '')} · <span class="code">${esc(t.trx || '')}</span><br><span class="muted small">${fmtDT(t.at)}${t.status === 'rejected' && t.note ? ` · ${esc(t.note)}` : ''}</span></span><span class="chip ${t.status === 'done' ? 'ok' : t.status === 'rejected' ? 'bad' : 'warn'}">${t.status === 'done' ? 'যোগ হয়েছে' : t.status === 'rejected' ? 'বাতিল' : 'চেক চলছে'}</span></div>`;
  C.root.innerHTML = `
    <section class="wl-card">
      <span class="wl-k">ওয়ালেট ব্যালেন্স</span><b class="wl-amt">${fmtTk(wallet.balance)}</b>
      <span class="wl-sub">${paywallOn(st) ? (active ? `${icon('checkCircle')} ${esc(curPlan.name)} প্ল্যান · ${toBn(daysLeft)} দিন বাকি` : `${icon('lock')} প্ল্যান নেই · ফ্রি অধ্যায় ${toBn(wallet.free.length)}/${toBn(myFree(st))}`) : ''}${wallet.bonus ? ` · গিফট বোনাস ${fmtTk(wallet.bonus)}` : ''}</span>
      <div class="wl-acts">
        <button type="button" data-jump="wlTop">${icon('plus')}<span>টাকা যোগ</span></button>
        ${paywallOn(st) ? `<button type="button" data-jump="wlPlans">${icon('unlock')}<span>${active ? 'মেয়াদ বাড়াও' : 'প্ল্যান নাও'}</span></button>` : ''}
        <button type="button" data-wt="log">${icon('list')}<span>ইতিহাস</span></button>
      </div>
    </section>
    ${openTops.length ? `<div class="card wl-pending">${ic('clock')}<span class="grow"><b>${toBn(openTops.length)}টি রিকোয়েস্ট চেক চলছে</b><small>${fmtTk(openTops.reduce((a, t) => a + t.amount, 0))}</small></span></div>` : ''}
    ${wallet.unavailable ? '<div class="card" style="background:var(--warn-soft)">ওয়ালেট এখন লোড করা যাচ্ছে না।</div>' : ''}

    <div data-panel="add">
    ${inApp() ? `<div class="card">${appNote()}</div>` : ''}
    ${paywallOn(st) ? `<section class="wl-sec wl-plan" id="wlPlans">
      <h3 class="wl-h">${active ? 'আমার প্ল্যান' : 'প্ল্যান বেছে নাও'}<small>${active ? 'চাইলে আগেই মেয়াদ বাড়াতে পারো — দিন যোগ হবে' : 'প্ল্যান নিলে সব অধ্যায় আর মডেল টেস্ট খুলে যাবে'}</small></h3>
      ${active ? `<div class="sub-card on">
        <div class="sub-top"><span class="sub-ico">${icon('checkCircle')}</span>
          <div class="grow"><span class="sub-k">আমার সাবস্ক্রিপশন</span><b>${esc(curPlan.name)} প্ল্যান</b></div><span class="sub-badge">চালু</span></div>
        <div class="sub-days"><b>${toBn(daysLeft)}</b> দিন বাকি<span>${fmtDate(wallet.planUntil)} পর্যন্ত</span></div>
        ${progressBar(leftPct, daysLeft <= 5 ? '' : 'ok')}</div>`
      : `<div class="sub-card">
        <div class="sub-top"><span class="sub-ico">${icon('lock')}</span>
          <div class="grow"><span class="sub-k">ফ্রি অধ্যায়</span><b>${toBn(wallet.free.length)}/${toBn(myFree(st))} ব্যবহার হয়েছে</b></div></div>
        ${progressBar((wallet.free.length / Math.max(1, myFree(st))) * 100)}
        ${freeNames.length ? `<p class="muted small">${esc(freeNames.join(' · '))}</p>` : ''}</div>`}
      <div class="wl-plans">${ps.map((p) => { const mine = active && p.id === wallet.plan; return `<div class="wl-pl ${p.id === 'yearly' ? 'best' : ''} ${mine ? 'current' : ''}">
        <span class="wl-pl-i">${icon(p.id === 'yearly' ? 'star' : 'calendar')}</span>
        <span class="grow"><b>${esc(p.name)} ${mine ? '<em class="wl-tag mine">তোমার প্ল্যান</em>' : p.id === 'yearly' ? '<em class="wl-tag">সেরা দাম</em>' : ''}</b><small>${esc(p.note)}</small></span>
        <span class="wl-pl-r"><b>${fmtTk(p.price)}</b><button class="btn small" data-buy="${p.id}">${active ? `+${toBn(p.days)} দিন` : 'কিনুন'}</button></span></div>`; }).join('')}</div>
      <p class="plan-only">প্ল্যানে অধ্যায় ও মডেল টেস্ট খোলে। <b>কোর্স, বই ও লাইভ ক্লাস আলাদা।</b> <a class="rules-link" href="#/rules/free">নিয়ম দেখে নাও →</a></p>
    </section>` : ''}

      ${wallet.appGift && !wallet.rechargeGift && (st.appMatch ?? 200) > 0 ? `<div class="card bonus-card"><b>${fmtTk(st.appMatchMin ?? 200)} রিচার্জ করো, ${fmtTk(st.appMatch ?? 200)} বোনাস পাও</b></div>` : ''}
      ${online ? `<div class="card wl-step" id="wlTop"><h3 class="wl-h">ওয়ালেটে টাকা যোগ করো${onlineBonus(st) ? ` <em class="wl-bn">+${onlineBonus(st)}</em>` : ''}<small>${onlineBonus(st) ? `অনলাইনে যত টাকা দেবে, তার ${onlineBonus(st)} বাড়তি পাবে। ` : ''}একটা পরিমাণ বাছো বা লেখো — প্ল্যান, কোর্স, বই আর জেম সব এই টাকা দিয়ে</small></h3>
        <div class="wl-chips">${chips.map((n) => `<button type="button" data-oamt="${n}">${fmtTk(n)}</button>`).join('')}</div>
        <label class="field"><span>কত টাকা</span><input id="oAmt" type="number" min="10" max="20000" inputmode="numeric" placeholder="৫০০"></label>
        ${agreeHtml()}
        <button class="btn block big" id="oGo">পেমেন্ট করো</button>
        <p class="wl-ways"><span>বিকাশ</span><span>নগদ</span><span>রকেট</span><span>কার্ড</span><small>নিরাপদ পেমেন্ট — SSLCommerz</small></p></div>` : '<div class="card wl-step"><p>অনলাইন পেমেন্ট এই মুহূর্তে বন্ধ আছে। একটু পরে চেষ্টা করো, বা WhatsApp-এ জানাও।</p></div>'}
      <div id="giftSlot"></div>
      ${tx.length ? `<section class="wl-sec"><h3 class="wl-h">সাম্প্রতিক লেনদেন <button type="button" class="linkbtn wl-all" data-wt="log">সব দেখো →</button></h3>
        <div class="card wl-recent">${tx.slice(0, 3).map((t) => `<div class="wl-tx"><span class="wl-tx-i ${t.amount >= 0 ? 'in' : 'out'}">${icon(t.amount >= 0 ? 'plus' : 'minus')}</span><span class="grow"><b>${esc(kindName[t.kind] || t.kind)}</b><small>${fmtDT(t.at)}</small></span><span class="amt ${t.amount >= 0 ? 'in' : 'out'}">${t.amount >= 0 ? '+' : '−'}${fmtTk(Math.abs(t.amount))}</span></div>`).join('')}</div></section>` : ''}
    </div>

    <div data-panel="log">
      <button type="button" class="linkbtn wl-back" data-wt="add">← ওয়ালেটে ফিরে যাও</button>
      ${tops.length ? `<div class="card"><h3>${ic('clock')} চেকে থাকা ও আগের রিকোয়েস্ট</h3>${tops.slice(0, 10).map(reqRow).join('')}</div>` : ''}
      <div class="card"><h3>${ic('list')} ট্রানজেকশন</h3>${tx.length ? tx.map((t, i) => `<div class="txrow"><span><b>${esc(kindName[t.kind] || t.kind)}</b>${t.note ? ` · ${esc(t.note)}` : ''}<br><span class="muted small">${fmtDT(t.at)}</span></span>
        <span class="amt ${t.amount >= 0 ? 'in' : 'out'}">${t.amount >= 0 ? '+' : '−'}${fmtTk(Math.abs(t.amount))}</span>${['recharge', 'pay', 'plan', 'join'].includes(t.kind) && t.amount ? `<button type="button" class="rc-btn" data-rc="${i}" aria-label="রসিদ">${ic('download')}</button>` : ''}</div>`).join('') : '<p class="muted">এখনো কোনো ট্রানজেকশন নেই।</p>'}</div>
    </div>

    ${(st.appGift ?? 200) > 0 && !wallet.appGift ? `<div class="card bonus-card"><div class="row-between"><b>অ্যাপ ইনস্টল করে ${fmtTk(st.appGift ?? 200)} নাও</b><a class="btn small cta" href="#/app">ইনস্টল</a></div></div>` : ''}
    <div id="refSlot"></div>`;
  const showTab = (k) => {
    walletTab = k;
    $$('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== k; });
    $$('[data-wt]').forEach((b) => b.classList.toggle('on', b.dataset.wt === k));
  };
  $$('[data-wt]').forEach((b) => b.onclick = () => { showTab(b.dataset.wt); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  $$('[data-jump]').forEach((b) => b.onclick = () => { showTab('add'); const el = $('#' + b.dataset.jump); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  showTab(walletTab);
  $$('[data-oamt]').forEach((b) => b.onclick = () => { $('#oAmt').value = b.dataset.oamt; $$('[data-oamt]').forEach((x) => x.classList.toggle('on', x === b)); });
  // back from the payment page
  const pay = (location.hash.match(/[?&]pay=(ok|review|fail)/) || [])[1];
  if (pay) {
    toast(pay === 'ok' ? 'রিচার্জ সফল হয়েছে' : pay === 'review' ? 'পেমেন্ট চেক চলছে, একটু পরে দেখো' : 'পেমেন্ট সম্পন্ন হয়নি', pay === 'fail' ? 'bad' : 'ok');
    history.replaceState(null, '', '#/wallet');
    // something was being bought directly: finish it now
    const bought = await finishDirect(C.S, C.user.uid, pay);
    if (bought) { await refresh().catch(() => {}); if (bought === '#/wallet') return renderWallet(); return C.go(bought); }
    const back = localStorage.getItem('orbit_after_pay');
    localStorage.removeItem('orbit_after_pay');
    if (pay === 'ok' && back) return C.go(back);
  }
  $$('[data-rc]').forEach((b) => b.onclick = () => {
    const t = tx[+b.dataset.rc];
    showReceipt({ no: String(t.id || t.at).slice(-10).toUpperCase(), at: t.at, name: C.profile.name, phone: C.profile.phone, items: [[t.note || kindName[t.kind] || 'পেমেন্ট', Math.abs(t.amount)]], total: Math.abs(t.amount), how: t.direct || t.by === 'SSLCommerz' ? 'অনলাইন পেমেন্ট' : t.kind === 'recharge' ? 'ওয়ালেটে রিচার্জ' : 'ওয়ালেট থেকে' });
  });
  bindAgree(document);
  if ($('#oGo')) $('#oGo').onclick = once($('#oGo'), async () => {
    if (!agreed($('#wlTop') || document, toast)) return;
    const a = Number($('#oAmt').value);
    if (!Number.isInteger(a) || a < 10 || a > 20000) return toast('১০ থেকে ২০,০০০ টাকার মধ্যে দাও', 'bad');
    try { location.href = await C.S.startRecharge(a); } catch (e) { toast(e.message, 'bad'); }
  });
  // every money button works once at a time (a double tap can't buy twice)
  if ($('#giftSlot')) import('./giftcode.js').then((m) => m.codeBox($('#giftSlot'), { S: C.S, user: C.user, after: () => setTimeout(() => { if (location.hash.startsWith('#/wallet')) renderWallet(); }, 5000) })).catch(() => {});
  if ($('#refSlot')) import('./coupon.js').then((m) => m.referCard($('#refSlot'), { S: C.S, user: C.user, sid: (C.profile || {}).sid, settings: C.settings })).catch(() => {});
  const allBuy = () => $$('[data-buy]');
  $$('[data-buy]').forEach((b) => b.onclick = once(b, async () => {
    if (inApp()) return void toast(APP_NO, 'bad');
    const p = ps.find((x) => x.id === b.dataset.buy);
    if (wallet.balance + (wallet.bonus || 0) < p.price && canPayDirect(C)) return void payDirect(C, { price: p.price, title: `${p.name} প্ল্যান`, run: { type: 'spend', op: { kind: 'plan', plan: p.id, price: p.price, days: p.days, note: `${p.name} সাবস্ক্রিপশন (সরাসরি পেমেন্ট)` } } });
    if (wallet.balance + (wallet.bonus || 0) < p.price) return toast(`ওয়ালেটে ${fmtTk(p.price - wallet.balance - (wallet.bonus || 0))} কম আছে। আগে রিচার্জ করো।`, 'bad');
    allBuy().forEach((x) => { x.disabled = true; });
    const ok = await confirmBox(`<b>${p.name} প্ল্যান</b> — ${fmtTk(p.price)} ওয়ালেট থেকে কাটা হবে${active ? `, মেয়াদ ${fmtDate(wallet.planUntil)}-এর পর আরও ${toBn(p.days)} দিন বাড়বে` : ''}। নিশ্চিত?`, 'কিনুন', 'না');
    if (!ok) { allBuy().forEach((x) => { x.disabled = false; }); return; }
    try { wallet = await C.S.spend(C.user.uid, { kind: 'plan', plan: p.id, price: p.price, days: p.days, note: `${p.name} সাবস্ক্রিপশন` }); toast('প্ল্যান চালু হয়েছে', 'ok'); }
    catch (e) { toast(e.message, 'bad'); }
    renderWallet();
  }));
}

// ---------------- home: campaign banners & announcements ----------------
export function homeTop() {
  const t = Date.now();
  const list = events.filter((e) => mine(e) && phase(e, t) !== 'over' && phase(e, t) !== 'soon').slice(0, 4);
  const fresh = news.filter((n) => (!n.level || n.level === C.profile.level) && t - n.at < 14 * DAY).slice(0, 2);
  const seen = JSON.parse(localStorage.getItem('orbit_news_seen') || '[]');
  // free chapters left: a small reminder (the wallet itself lives in the bottom bar)
  const st = C.settings;
  const freeNote = wallet && !wallet.unavailable && paywallOn(st) && !planActive() && wallet.free.length < myFree(st)
    ? `<button class="mini-note" id="wStrip">${ic('gift')} তোমার <b>${toBn(myFree(st) - wallet.free.length)}টি ফ্রি অধ্যায়</b> বাকি — যেকোনো অধ্যায় খুলে শুরু করো</button>` : '';
  return `${freeNote}
    ${list.length ? `<div class="section-h"><h3>ক্যাম্পেইন</h3><button class="linkbtn" data-allev>সব দেখো →</button></div><div class="banners scroller">${list.map((e) => bannerHtml(e, t)).join('')}</div>` : ''}
    ${fresh.filter((n) => !seen.includes(n.id)).map((n) => `<div class="newsbar" data-news="${esc(n.id)}"><span class="nb-ico">${ic('megaphone')}</span><span class="grow"><b>${esc(n.title)}</b>${n.body ? `<br><span class="small">${esc(n.body).slice(0, 160)}</span>` : ''}</span><button class="linkbtn" data-nx="${esc(n.id)}" aria-label="বন্ধ">${ic('close')}</button></div>`).join('')}`;
}
function bannerHtml(e, t) {
  const ph = phase(e, t);
  const k = KINDS[e.kind] || KINDS.exam;
  const when = ph === 'upcoming' ? `শুরু হতে বাকি ${fmtCountdown(e.startAt - t)}` : ph === 'live' && e.kind !== 'notice' ? `চলছে · শেষ হতে ${fmtCountdown(e.endAt - t)}` : '';
  return `<button class="banner k-${e.kind}" data-ev="${esc(e.id)}">
    <span class="b-ico">${icon(k.ic)}</span><span class="b-body"><span class="b-kind">${esc(k.name)}${e.fee ? ` · ফি ${fmtTk(e.fee)}` : ' · ফ্রি'}</span>
    <b>${esc(e.title)}</b>${e.gift ? `<span class="b-gift">${ic('gift')} ${esc(e.gift)}</span>` : ''}${when ? `<span class="b-when">${ic('clock')} ${when}</span>` : ''}</span></button>`;
}
export function bindHomeTop() {
  if ($('#wStrip')) $('#wStrip').onclick = () => C.go('#/wallet');
  if ($('[data-allev]')) $('[data-allev]').onclick = () => C.go('#/events');
  $$('[data-ev]').forEach((b) => b.onclick = () => C.go(`#/ev/${b.dataset.ev}`));
  $$('[data-nx]').forEach((b) => b.onclick = (e) => {
    e.stopPropagation();
    const seen = JSON.parse(localStorage.getItem('orbit_news_seen') || '[]');
    seen.push(b.dataset.nx);
    localStorage.setItem('orbit_news_seen', JSON.stringify(seen.slice(-50)));
    b.closest('.newsbar').remove();
  });
  $$('[data-news]').forEach((b) => b.onclick = () => C.go('#/events'));
}

// ---------------- campaigns ----------------
const chapName = (key) => { const l = findChapter(C.cur, key); return l ? `${l.subject.name} · ${l.chapter.name}` : key; };
export async function renderEvents() {
  C.setTop('ক্যাম্পেইন ও ঘোষণা', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  await refresh();
  const t = Date.now();
  const list = events.filter(mine);
  const groups = [['live', 'এখন চলছে'], ['upcoming', 'আসছে'], ['over', 'শেষ হয়েছে']];
  C.root.innerHTML = `<button class="wallet-strip" id="hall"><span class="wico">${icon('trophy')}</span><span class="grow"><b>সম্মাননা</b> <span class="muted small">সব ক্যাম্পেইনের বিজয়ী ও গিফট</span></span><span>→</span></button>
  ${groups.map(([ph, title]) => {
    const l = list.filter((e) => phase(e, t) === ph || (ph === 'upcoming' && phase(e, t) === 'soon'));
    return l.length ? `<div class="section-h"><h3>${title}</h3></div><div class="banners">${l.map((e) => bannerHtml(e, t)).join('')}</div>` : '';
  }).join('') || '<div class="card empty-state">এখন কোনো ক্যাম্পেইন নেই। নতুন কিছু এলে এখানে আর হোম পেজে দেখাবে।</div>'}
  ${news.length ? `<div class="section-h"><h3>ঘোষণা</h3></div>${news.filter((n) => !n.level || n.level === C.profile.level).slice(0, 20).map((n) => `<div class="card"><b>${esc(n.title)}</b><span class="muted small"> · ${fmtDate(n.at)}</span>${n.body ? `<p>${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}${n.link ? `<a class="btn ghost small" href="${esc(n.link)}" target="_blank" rel="noopener">খুলে দেখো</a>` : ''}</div>`).join('')}` : ''}`;
  $$('[data-ev]').forEach((b) => b.onclick = () => C.go(`#/ev/${b.dataset.ev}`));
  $('#hall').onclick = () => C.go('#/hall');
}

export async function renderEvent(id) {
  C.setTop('ক্যাম্পেইন', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  await refresh();
  const e = events.find((x) => x.id === id);
  if (!e) { C.root.innerHTML = '<div class="card">ক্যাম্পেইনটি পাওয়া যায়নি।</div>'; return; }
  const t = Date.now();
  const ph = phase(e, t);
  const k = KINDS[e.kind] || KINDS.exam;
  const el = eligibility(e, C.prog, t);
  const joined = !!(wallet && wallet.joined && wallet.joined[id]);
  const res = myResults[id];
  const claim = myClaims[id];
  const isChallenge = ['practice', 'streak', 'mastery'].includes(e.kind);
  const cp = isChallenge ? challengeProgress(e, C.prog) : null;
  let board = [];
  if (e.kind === 'exam' && (ph === 'over' || e.liveBoard)) { try { board = rankResults(await C.S.eventResults(id)); } catch { board = []; } }
  const el2 = e.elig || {};
  C.setTop(k.name, true);
  C.root.innerHTML = `
    <div class="hero ev-hero k-${e.kind}"><p class="sub ev-kind">${ic(k.ic)} ${esc(k.name)}</p><h2 style="margin:4px 0">${esc(e.title)}</h2>
      <p class="sub">${e.kind === 'notice' ? '' : `${fmtDT(e.startAt)} → ${fmtDT(e.endAt)}`}</p>
      ${ph === 'upcoming' || ph === 'soon' ? `<div class="countdown" id="cd" data-to="${e.startAt}"></div>` : ph === 'live' && e.kind !== 'notice' ? `<div class="countdown live" id="cd" data-to="${e.endAt}"></div>` : ''}</div>
    ${e.desc ? `<div class="card">${esc(e.desc).replace(/\n/g, '<br>')}</div>` : ''}
    ${e.gift || (e.prizes && e.prizes.length) || e.reward ? `<div class="card gift-card"><h3>${ic('gift')} গিফট</h3>${e.gift ? `<p>${esc(e.gift)}</p>` : ''}
      ${e.prizes && e.prizes.length ? `<div class="prizes">${e.prizes.map((p, i) => `<div>${rankBadge(i + 1)}${fmtTk(p)}</div>`).join('')}</div><p class="muted small">টাকা ওয়ালেটে যোগ হবে</p>` : ''}
      ${e.reward ? `<p>চ্যালেঞ্জ পূরণ করলেই ওয়ালেটে <b>${fmtTk(e.reward)}</b></p>` : ''}</div>` : ''}
    ${e.kind === 'exam' ? `<div class="card"><h3>পরীক্ষার তথ্য</h3><p>${toBn(e.count || e.qCount || 0)}টি প্রশ্ন · ${toBn(e.minutes || 0)} মিনিট · একবারই দেওয়া যাবে</p>
      ${(el2.chapters || []).length ? `<p class="muted small">সিলেবাস: ${el2.chapters.map((c) => esc(chapName(c))).join(', ')}</p>` : ''}</div>` : ''}
    ${(el2.chapters || []).length && el2.minScore && e.kind === 'exam' ? `<div class="card"><h3>${ic('checkCircle')} যোগ্যতা</h3>
      <p class="muted small">প্রতিটি অধ্যায়ের মডেল টেস্টে ${toBn(el2.minScore)} বা বেশি পেতে হবে${el2.withinDays ? ` — গত ${toBn(el2.withinDays)} দিনের মধ্যে` : ''}।</p>
      ${el.rows.map((r) => `<div class="elig ${r.ok ? 'ok' : ''}"><span class="el-ico">${r.ok ? ic('checkCircle') : ic('clock')}</span><span class="grow">${esc(chapName(r.key))}</span>
        <span class="small">${r.best ? `সেরা ${toBn(r.best)}` : r.bestEver ? `<span class="muted">আগে ${toBn(r.bestEver)} (সময়ের বাইরে)</span>` : '<span class="muted">টেস্ট দাওনি</span>'}</span>
        ${!r.ok && C.index[r.key] ? `<button class="btn ghost small" data-go="${esc(r.key)}">টেস্ট দাও</button>` : ''}</div>`).join('')}
      ${el.ok ? '<p class="ok-text"><b>তুমি যোগ্য! </b></p>' : `<p class="muted small">যোগ্য হতে বাকি ${toBn(el.rows.filter((r) => !r.ok).length)}টি অধ্যায়।</p>`}</div>` : ''}
    ${cp ? `<div class="card"><h3>তোমার প্রোগ্রেস</h3><div class="big-num">${toBn(Math.min(cp.done, cp.goal))}<span>/${toBn(cp.goal)} ${cp.unit}</span></div>${progressBar(cp.goal ? (cp.done / cp.goal) * 100 : 0, cp.done >= cp.goal ? 'ok' : '')}</div>` : ''}
    <div id="act"></div>
    ${board.some((r) => r.gift || r.prize) ? `<div class="card winners"><h3>${ic('sparkle')} বিজয়ী ও গিফট</h3>${board.filter((r) => r.gift || r.prize).map((r) => `<div class="win ${r.uid === C.user.uid ? 'me' : ''}">${rankBadge(r.rank)}
      <span class="grow"><b>${esc(r.name || 'ছাত্র')}</b><br><span class="small">${toBn(r.score)}/${toBn(r.total)} · ${fmtTime((r.ms || 0) / 1000)}</span></span>
      <span class="gift">${ic('gift')} ${[r.prize ? fmtTk(r.prize) : '', esc(r.gift || '')].filter(Boolean).join(' + ')}</span></div>`).join('')}</div>` : ''}
    ${board.length ? `<div class="card"><h3>${ic('trophy')} মেধালিস্ট</h3><div class="board">${board.slice(0, 50).map((r) => `<div class="brow ${r.uid === C.user.uid ? 'me' : ''}">${rankBadge(r.rank)}<span class="grow">${esc(r.name || 'ছাত্র')}${r.gift || r.prize ? ' ' + ic('gift', 'gold') : ''}</span><b>${toBn(r.score)}/${toBn(r.total)}</b><span class="muted small">${fmtTime((r.ms || 0) / 1000)}</span></div>`).join('')}</div>
      ${(() => { const me = board.find((r) => r.uid === C.user.uid); return me ? `<p>তোমার অবস্থান: <b>${toBn(me.rank)}</b> / ${toBn(board.length)}</p>` : ''; })()}</div>` : ''}`;
  // the action area
  const act = $('#act');
  const btn = (txt, idAttr, cls = '') => `<button class="btn block big ${cls}" id="${idAttr}">${txt}</button>`;
  if (e.kind === 'exam') {
    if (res) act.innerHTML = `<div class="card"><h3>তোমার ফল</h3><div class="big-num">${toBn(res.score)}<span>/${toBn(res.total)}</span></div><p class="muted small">সময় লেগেছে ${fmtTime((res.ms || 0) / 1000)}${ph === 'over' ? '' : ' · মেধালিস্ট পরীক্ষা শেষ হলে পাবলিশ হবে'}</p>${ph === 'over' ? btn('উত্তর ও ব্যাখ্যা দেখো', 'rev', 'ghost') : ''}</div>`;
    else if (ph === 'over') act.innerHTML = '<div class="card muted">পরীক্ষাটি শেষ হয়ে গেছে।</div>';
    else if (!el.ok && (el2.chapters || []).length && el2.minScore) act.innerHTML = '<div class="card muted">যোগ্যতা পূরণ হলে এখানে অংশ নেওয়ার বোতাম আসবে।</div>';
    else if (!joined) act.innerHTML = btn(e.fee ? `অংশ নাও — ${fmtTk(e.fee)} ওয়ালেট থেকে` : 'অংশ নাও (ফ্রি)', 'join');
    else if (ph === 'live') act.innerHTML = btn(ic('file') + ' পরীক্ষা শুরু করো', 'start', 'ok');
    else act.innerHTML = `<div class="card ok-soft">${ic('check')} তুমি নিবন্ধিত। ${fmtDT(e.startAt)}-এ এখানে এসে পরীক্ষা দেবে।</div>`;
  } else if (isChallenge) {
    if (claim) act.innerHTML = `<div class="card">${claim.status === 'done' ? 'পুরস্কার ওয়ালেটে যোগ হয়েছে!' : claim.status === 'rejected' ? `দাবিটি গ্রহণ করা হয়নি${claim.note ? `: ${esc(claim.note)}` : ''}` : 'তোমার পুরস্কারের দাবি চেক চলছে'}</div>`;
    else if (!joined && ph !== 'over') act.innerHTML = btn(e.fee ? `চ্যালেঞ্জে যোগ দাও — ${fmtTk(e.fee)}` : 'চ্যালেঞ্জে যোগ দাও (ফ্রি)', 'join');
    else if (joined && cp.done >= cp.goal) act.innerHTML = btn(ic('gift') + ' পুরস্কার দাবি করো', 'claim', 'ok');
    else if (joined) act.innerHTML = `<div class="card ok-soft">${ic('check')} তুমি যোগ দিয়েছ। লক্ষ্য পূরণ হলে এখানে পুরস্কার দাবি করতে পারবে।</div>`;
  } else if (e.link) act.innerHTML = `<a class="btn block big" href="${esc(e.link)}" target="_blank" rel="noopener">ডিটেইলস দেখো</a>`;

  $$('[data-go]').forEach((b) => b.onclick = () => C.go(`#/c/${b.dataset.go}/exam`));
  if ($('#join')) $('#join').onclick = once($('#join'), async () => {
    // a fee is paid only straight through the gateway (wallet money buys only a plan)
    if (e.fee && canPayDirect(C)) return void payDirect(C, { price: e.fee, title: e.title, back: `#/ev/${id}`, done: 'তুমি নিবন্ধিত হয়েছ', run: { type: 'spend', op: { kind: 'join', ev: id, price: e.fee, note: e.title } } });
    if (e.fee) return void toast(inApp() ? APP_NO : 'অনলাইন পেমেন্ট এই মুহূর্তে বন্ধ আছে। একটু পরে চেষ্টা করো, বা WhatsApp-এ জানাও।', 'bad');
    try { wallet = await C.S.spend(C.user.uid, { kind: 'join', ev: id, price: e.fee || 0, note: e.title }); toast('তুমি নিবন্ধিত হয়েছ', 'ok'); renderEvent(id); }
    catch (er) { toast(er.message, 'bad'); }
  });
  if ($('#claim')) $('#claim').onclick = once($('#claim'), async () => {
    try { await C.S.createClaim(id, C.user.uid, { name: C.profile.name || '', phone: C.profile.phone || '', done: cp.done, goal: cp.goal, reward: e.reward || 0, title: e.title }); toast('দাবি পাঠানো হয়েছে', 'ok'); renderEvent(id); }
    catch (er) { toast(er.message, 'bad'); }
  });
  if ($('#start')) $('#start').onclick = () => C.go(`#/evx/${id}`);
  if ($('#rev')) $('#rev').onclick = () => reviewEventExam(e);
  const cd = $('#cd');
  if (cd) {
    const tick = () => { if (!document.body.contains(cd)) return clearInterval(iv); const left = +cd.dataset.to - Date.now(); cd.textContent = left > 0 ? `⏳ ${fmtCountdown(left)}` : 'এখনই!'; if (left <= 0) { clearInterval(iv); setTimeout(() => renderEvent(id), 1500); } };
    const iv = setInterval(tick, 20000);
    tick();
  }
}

// ---------------- hall of fame: winners of every finished campaign ----------------
export async function renderHall() {
  C.setTop('সম্মাননা — বিজয়ীরা', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  await refresh();
  const done = events.filter((e) => mine(e) && (e.winners || []).length).sort((a, b) => b.endAt - a.endAt);
  // students who won most often
  const count = new Map();
  for (const e of done) for (const w of e.winners) { const k = w.uid || w.name; const c = count.get(k) || { name: w.name, n: 0, tk: 0 }; c.n++; c.tk += w.prize || 0; count.set(k, c); }
  const stars = [...count.values()].sort((a, b) => b.n - a.n || b.tk - a.tk).slice(0, 5);
  C.root.innerHTML = done.length ? `
    ${stars.length > 1 ? `<div class="card"><h3>${ic('star')} সবচেয়ে বেশিবার বিজয়ী</h3>${stars.map((s, i) => `<div class="brow">${rankBadge(i + 1)}<span class="grow">${esc(s.name)}</span><b>${toBn(s.n)} বার</b>${s.tk ? `<span class="small">${fmtTk(s.tk)}</span>` : ''}</div>`).join('')}</div>` : ''}
    ${done.map((e) => `<div class="card winners"><h3>${ic((KINDS[e.kind] || KINDS.exam).ic)} ${esc(e.title)}</h3><p class="muted small">${fmtDate(e.endAt)} · অংশ নিয়েছে ${toBn(e.participants || 0)} জন</p>
      ${e.winners.map((w) => `<div class="win ${w.uid === C.user.uid ? 'me' : ''}">${w.rank ? rankBadge(w.rank) : `<span class="rankb rx">${ic('gift')}</span>`}
        <span class="grow"><b>${esc(w.name)}</b>${w.score != null ? `<br><span class="small">${toBn(w.score)}/${toBn(w.total)}</span>` : ''}</span>
        <span class="gift">${ic('gift')} ${[w.prize ? fmtTk(w.prize) : '', esc(w.gift || '')].filter(Boolean).join(' + ')}</span></div>`).join('')}
      <button class="linkbtn" data-ev="${esc(e.id)}">পুরো মেধালিস্ট →</button></div>`).join('')}`
    : '<div class="card empty-state">এখনো কোনো ক্যাম্পেইনের বিজয়ী ঘোষণা হয়নি। পরের পরীক্ষায় তুমিই হতে পারো প্রথম! </div>';
  $$('[data-ev]').forEach((b) => b.onclick = () => C.go(`#/ev/${b.dataset.ev}`));
}

// ---------------- the special exam itself ----------------
const evKey = (id) => `orbit_ev_${C.user.uid}_${id}`;
export async function renderEventExam(id) {
  C.root.innerHTML = '<div class="spinner"></div>';
  await refresh();
  const e = events.find((x) => x.id === id);
  if (!e || myResults[id]) return C.go(`#/ev/${id}`);
  if (phase(e) !== 'live' || !(wallet.joined || {})[id]) { toast('এখন এই পরীক্ষা দেওয়া যাবে না', 'bad'); return C.go(`#/ev/${id}`); }
  let all;
  // the server picks the paper, keeps the clock and gives the questions without their answers (functions/event.js)
  let run;
  try { run = await C.S.battle({ do: 'evStart', id }); } catch (er) { C.root.innerHTML = `<div class="card">প্রশ্ন আনা যায়নি: ${esc(er.message)}</div>`; return; }
  all = run.qs || [];
  if (!all.length) { C.root.innerHTML = '<div class="card">প্রশ্ন এখনো দেওয়া হয়নি।</div>'; return; }
  let state = JSON.parse(localStorage.getItem(evKey(id)) || 'null');
  if (!state || (state.qids || []).join() !== all.map((q) => q.id).join()) {
    state = { qids: all.map((q) => q.id), perms: all.map((q) => (run.shuffle ? optionOrder(q) : [0, 1, 2, 3])), picks: Array(all.length).fill(-1) };
  }
  state.start = run.start; state.end = run.end; // the server's clock
  localStorage.setItem(evKey(id), JSON.stringify(state));
  const byId = new Map(all.map((q) => [q.id, q]));
  const qs = state.qids.map((q) => byId.get(q)).filter(Boolean).map((q, i) => permuteOpts(q, (state.perms || [])[i]));
  C.setTop(e.title, false);
  const persist = () => localStorage.setItem(evKey(id), JSON.stringify(state));
  const answeredN = () => state.picks.filter((p) => p >= 0).length;
  const lay = stimLayout(qs);
  C.root.innerHTML = `<div class="runbar"><span class="timer" id="tm">--:--</span><span class="small grow"><b id="an">${toBn(answeredN())}</b>/${toBn(qs.length)} উত্তর</span></div>
    <p class="muted small" style="margin:0 4px 10px">${esc(e.title)} · একবারই জমা দেওয়া যাবে।</p>
    ${qs.map((q, i) => `<div id="eq${i}">${questionHtml(q, { number: i + 1, picked: state.picks[i], ...lay[i] })}</div>`).join('')}
    <div style="height:70px"></div><div class="bottombar"><button class="btn ok big" id="submit">${ic('check')} জমা দাও</button></div>`;
  qs.forEach((q, i) => {
    const box = $(`#eq${i}`);
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('.opt');
      if (!b) return;
      state.picks[i] = +b.dataset.opt;
      persist();
      $$('.opt', box).forEach((o) => o.classList.toggle('picked', +o.dataset.opt === state.picks[i]));
      $('#an').textContent = toBn(answeredN());
    });
  });
  let done = false;
  const timer = setInterval(() => {
    const el = $('#tm');
    if (!el) return clearInterval(timer);
    const left = (state.end - Date.now()) / 1000;
    el.textContent = fmtTime(left);
    el.classList.toggle('low', left < 60);
    if (left <= 0) { clearInterval(timer); submit(true); }
  }, 500);
  let guard = null;
  C.setLeave(() => { clearInterval(timer); if (guard) guard.stop(); });
  guard = guardExam({ root: C.root, state, persist, submit: (a) => setTimeout(() => submit(a)) });
  const submit = async (auto) => {
    if (done) return;
    if (!auto) {
      const left = qs.length - answeredN();
      if (!(await confirmBox(left ? `${toBn(left)}টি প্রশ্নের উত্তর দাওনি। তবুও জমা দেবে?` : 'উত্তর জমা দেবে?', 'জমা দাও', 'না'))) return;
    }
    done = true;
    clearInterval(timer);
    if (guard) guard.stop();
    C.setLeave(null);
    try {
      // the server marks it (the picks go back in each question's own option order)
      await C.S.battle({ do: 'evSubmit', id, picks: state.picks.map((p, i) => (qs[i] && qs[i].perm && p >= 0 ? qs[i].perm[p] : p)), out: state.out || 0 });
      localStorage.removeItem(evKey(id));
      countExam();
      toast('জমা হয়েছে ', 'ok');
    } catch (er) { done = false; toast('জমা দেওয়া যায়নি, আবার চেষ্টা করো: ' + er.message, 'bad'); return; }
    C.go(`#/ev/${id}`);
  };
  $('#submit').onclick = () => submit(false);
}
async function reviewEventExam(e) {
  // the answers open once the exam is over for everyone
  let x;
  try { x = await C.S.battle({ do: 'evReview', id: e.id }); } catch (er) { return toast(er.message, 'bad'); }
  const qs = x.qs || [];
  const lay = stimLayout(qs);
  modal(`<h2>${esc(e.title)} — উত্তর</h2>${qs.map((q, i) => questionHtml(q, { number: i + 1, picked: (x.picks || [])[i] ?? -1, reveal: true, showExpl: true, ...lay[i] })).join('')}`, { wide: true });
}

// ---------------- "আমাদের সাফল্য" on the profile ----------------
const SUCC_KINDS = [['exact', 'হুবহু কমন', '#16a34a'], ['pattern', 'প্যাটার্ন কমন', '#2563eb'], ['concept', 'কনসেপ্ট কমন', '#7c3aed'], ['topic', 'টপিক কমন', '#d97706']];
export function successHtml() {
  const items = Object.entries(success || {}).map(([id, v]) => ({ id, ...v }))
    .filter((x) => (!x.level || x.level === C.profile.level) && (!x.ver || x.ver === (C.profile.ver === 'en' ? 'en' : 'bn')))
    .sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!items.length) return '';
  return `<div class="card success-card"><h3>${ic('award')} আমাদের সাফল্য</h3>
    ${items.map((x) => {
      // how many of this exam's questions this student had practised or met in a model test
      let practiced = 0;
      let examed = 0;
      for (const [key, ids] of Object.entries(x.qids || {})) {
        const c = C.prog.ch[key];
        if (!c) continue;
        for (const qid of ids) {
          if ((c.s && c.s[qid]) || (c.w && c.w[qid])) practiced++;
          if (c.e && c.e[qid]) examed++;
        }
      }
      return `<div class="succ"><div class="pct-ring" style="--p:${x.pct || 0}"><b>${toBn(x.pct || 0)}%</b></div>
        <div class="grow"><b>${esc(x.title)}</b><p class="small">${esc(x.subjectName || '')} — মোট ${toBn(x.total)}টি প্রশ্নের <b>${toBn(x.matched)}টি</b> আমাদের প্রশ্নব্যাংকের সাথে মিলেছে।</p>
        ${x.byKind ? `<p class="small succ-kinds">${SUCC_KINDS.filter(([k]) => x.byKind[k]).map(([k, n, col]) => `<span style="border:1.5px solid ${col};color:${col};border-radius:99px;padding:1px 8px;margin:2px 4px 2px 0;display:inline-block">${n} ${toBn(x.byKind[k])}</span>`).join('')}</p>` : ''}
        ${x.bySub && Object.keys(x.bySub).length > 1 ? `<p class="small muted">${Object.entries(x.bySub).map(([n, v]) => `${esc(n)} ${toBn(v.matched)}/${toBn(v.total)}`).join(' · ')}</p>` : ''}
        ${practiced || examed ? `<p class="small me-line">তুমি এর <b>${toBn(practiced)}টি</b> আগেই প্র্যাকটিস করেছিলে${examed ? `, <b>${toBn(examed)}টি</b> মডেল টেস্টে পেয়েছিলে` : ''}। </p>` : ''}</div></div>`;
    }).join('')}</div>`;
}
export const walletInfo = () => wallet;
export const trackName = (id) => (TRACKS[id] || {}).name || id;
export { splitBank };
