// Higher Math Combined Book offer page (#/hm): the 8 books (1st/2nd paper, main + solution, Bangla/English
// Version) and the two book-explaining video courses, ordered from this one page (cash on delivery).
// The cheapest way to the student's choice is worked out here; every line is a real product whose price
// the database checks, so a changed page cannot order cheaper.
import { $, $$, esc, toBn, toast, ic, icon, once, smallImg, onlineBonus, modal } from './ui.js'; // eslint-disable-line
import { isEn, followVersion } from './i18n.js';
import { agreeHtml, agreed, bindAgree } from './agree.js';
import { normalizePhone } from './phone.js';
import { getCtx as shopCtx } from './shop-ctx.js';
import { feeFor, promoOf, clickOf } from './coupon.js';
// inside the Play Store app only books are sold here (Play's payments rule: no course without Play billing)
import { inApp } from './playapp.js';
// the order code (and the shop it needs) comes after the page shows, so the ad's visitor sees the offer first
const BS = () => import('./bookshop.js');
import { watchLead, sendLead, LEAD_NOTE } from './leads.js';
import * as pixel from './pixel.js';
import * as an from './analytics.js';
import { featured, testimonialsHtml, wireTestimonials } from './testimonials.js';

const C = () => shopCtx();
const tk = (n) => `৳${toBn(Math.round(n || 0))}`;

// products (ids in the shop): books per version, sets per version, and the course lines
const BOOK = { p1: { main: 'hm1', sol: 'hm1-sol', both: 'set-hm1' }, p2: { main: 'hm2', sol: 'hm2-sol', both: 'set-hm2' } };
const ALL_SET = 'set-all';
const MAINS = 'set-main'; // 1st + 2nd paper main books, no solutions
const COURSE = { p1: 'crs-hm1', p2: 'crs-hm2', both: 'crs-hm12' }; // course alone: 2999 / 2999 / 4999
const WITH = { p1: 'cpl-hm1', p2: 'cpl-hm2', both: 'cpl-hm12' }; // course with that part's book: 899 / 899; with the full set: 999
const vid = (base, v) => `${base}-${v}`; // hm1-bv, set-hm1-ev …

// the course outline (exercises of the book, from its contents): one video per exercise
export const HM_OUTLINE = {
  p1: [['ম্যাট্রিক্স ও নির্ণায়ক', ['১.১', '১.২']], ['ভেক্টর', ['২']], ['সরলরেখা', ['৩.১', '৩.২', '৩.৩', '৩.৪', '৩.৫', '৩.৬', '৩.৭']], ['বৃত্ত', ['৪.১', '৪.২']],
    ['বিন্যাস ও সমাবেশ', ['৫.১', '৫.২']], ['ত্রিকোণমিতিক অনুপাত', ['৬.১', '৬.২', '৬.৩']], ['সংযুক্ত কোণের ত্রিকোণমিতিক অনুপাত', ['৭.১', '৭.২', '৭.৩', '৭.৪', '৭.৫', '৭.৬', '৭.৭']],
    ['ফাংশন ও ফাংশনের লেখচিত্র', ['৮']], ['অন্তরীকরণ', ['৯.১', '৯.২', '৯.৩', '৯.৪', '৯.৫', '৯.৬', '৯.৭', '৯.৮', '৯.৯']], ['যোগজীকরণ', ['১০.১', '১০.২', '১০.৩', '১০.৪', '১০.৫', '১০.৬', '১০.৭']]],
  p2: [['বাস্তব সংখ্যা ও অসমতা', ['১.১', '১.২']], ['যোগাশ্রয়ী প্রোগ্রাম', ['২']], ['জটিল সংখ্যা', ['৩']], ['বহুপদী ও বহুপদী সমীকরণ', ['৪.১', '৪.২']],
    ['দ্বিপদী বিস্তৃতি', ['৫.১', '৫.২']], ['কণিক', ['৬.১', '৬.২', '৬.৩']], ['বিপরীত ত্রিকোণমিতিক ফাংশন ও ত্রিকোণমিতিক সমীকরণ', ['৭.১', '৭.২']],
    ['স্থিতিবিদ্যা', ['৮.১', '৮.২', '৮.৩']], ['সমতলে বস্তুকণার গতি', ['৯.১', '৯.২', '৯.৩', '৯.৪']], ['বিস্তার পরিমাপ ও সম্ভাবনা', ['১০.১', '১০.২']]],
};
const nVids = (p) => HM_OUTLINE[p].reduce((a, [, ex]) => a + ex.length, 0);
// Until the videos are in the course, no buyer's word about watching them is shown; set to true the day they are up.
const VIDEOS_UP = false;
const vidTx = (n) => `${toBn(n)}টি ভিডিও`;

// the student's choice → the order lines, cheapest first
export function linesFor(st) {
  const v = st.ver;
  const out = [];
  const fullSet = st.p1 === 'both' && st.p2 === 'both';
  if (fullSet) out.push(vid(ALL_SET, v));
  else if (st.p1 === 'main' && st.p2 === 'main') out.push(vid(MAINS, v));
  else for (const p of ['p1', 'p2']) if (st[p] !== 'none') out.push(vid(BOOK[p][st[p]], v));
  const book = { p1: st.p1 !== 'none', p2: st.p2 !== 'none' };
  if (st.c1 && st.c2) {
    if (fullSet) out.push(WITH.both);
    else {
      // each part: 899 with its book, else 2999; both alone are cheaper as the 4999 pair
      const sep = (book.p1 ? 899 : 2999) + (book.p2 ? 899 : 2999);
      if (sep < 4999) { out.push(book.p1 ? WITH.p1 : COURSE.p1, book.p2 ? WITH.p2 : COURSE.p2); } else out.push(COURSE.both);
    }
  } else for (const [c, p] of [['c1', 'p1'], ['c2', 'p2']]) if (st[c]) out.push(book[p] ? WITH[p] : COURSE[p]);
  // the gift books of a course bought alone (the database wants the course first and its gifts next)
  const g = (pp) => `gift-hm${pp[1]}-${v}`;
  const gc = out.find((id) => id === COURSE.both || id === COURSE.p1 || id === COURSE.p2);
  if (gc) {
    const gifts = gc === COURSE.both ? [g('p1'), g('p2')] : [g(gc === COURSE.p1 ? 'p1' : 'p2')];
    const rest = out.filter((id) => id !== gc);
    if (rest.length + 1 + gifts.length <= 4) return [gc, ...gifts, ...rest];
  }
  return out;
}
// a promo code on this page: { code, c } — an influencer's code, or one of our own made for this page (hm: true)
let promo = null;
const promoGift = () => (promo ? (isEn() ? promo.c.pgiftEn || (promo.c.pgift ? 'Free gift' : '') : promo.c.pgift || '') : '');
async function loadPromo(S, raw) {
  const code = String(raw || '').trim().toUpperCase().replace(/\s/g, '');
  if (!/^[A-Z0-9-]{3,20}$/.test(code)) return false;
  const c = await S.getOne('coupons', code).catch(() => null);
  if (!c || !(c.inf || c.hm === true) || c.active !== true || (c.until && Date.now() > c.until) || (c.single && c.used)) return false;
  promo = { code, c };
  try { sessionStorage.setItem('orbit_coupon', code); } catch { /* private mode */ }
  return true;
}
export const isGift = (id) => /^gift-/.test(id);

const VER = { get bv() { return isEn() ? 'Bangla Version' : 'বাংলা ভার্সন'; }, ev: 'English Version' };
// The author's word, taken from page 2 of the books themselves (Bangla and English Version)
const WHY = {
  bv: {
    ah: 'লেখকের কথা',
    a: 'আট বছর ধরে ক্লাস নিতে গিয়ে একটা জিনিস বারবার দেখেছি। কেউ এক বই শেষ করে ভাবে প্রস্তুতি শেষ, তারপর পরীক্ষায় আসে অন্য বইয়ের অঙ্ক। আবার কেউ কয়েকটা বই একসাথে পড়ে, একই অঙ্ক তিন-চারবার করে ক্লান্ত হয়ে যায়। এই দুই সমস্যা মাথায় রেখেই বইটি লিখেছি। ছয় বইয়ের প্রতিটি অঙ্ক নিজে মিলিয়ে দেখেছি, কোনটা কোথায় বসবে ঠিক করেছি, আর থিওরি লিখেছি ঠিক যেভাবে ক্লাসে বুঝিয়ে বলি। দুই বছরের একাডেমিক পড়া আর ভর্তি পরীক্ষার পুরো প্রস্তুতির জন্য গণিতে <mark>এই একটি বই-ই যথেষ্ট</mark>।',
    name: 'ইঞ্জিনিয়ার আবু বকর সিদ্দিক', role: 'WPE, BUTEX · প্রতিষ্ঠাতা, অরবিট একাডেমি',
    bio: 'কাজ করেছেন উদ্ভাস, মেসন একাডেমি, স্যুট এডু ও Axion Math Academy-র সাথে।',
    aw: ['Best Math Teacher Award 2025 · Axion Math Academy (সারা বাংলাদেশ)', 'Best Math Olympiad Mentor 2026 · Savar Science Society'],
  },
  ev: {
    ah: "From the Author's Desk",
    a: 'In eight years of teaching I have seen the same thing again and again. A student finishes one book and thinks the preparation is done, then a sum from another book comes in the exam. Others read several books together and get tired of doing the same sum three or four times. I wrote this book with both problems in mind. I checked every question of the six books myself, decided where each belongs, and wrote the theory the way I explain it in class. For two years of academic study and admission preparation, <mark>this one math book is all you need</mark>.',
    name: 'Engineer Abu Bakar Siddique', role: 'WPE, BUTEX · Founder, Orbit Academy',
    bio: 'Has worked with Udvash, Meson Academy, Suite Edu and Axion Math Academy.',
    aw: ['Best Math Teacher Award 2025 · Axion Math Academy (all Bangladesh)', 'Best Math Olympiad Mentor 2026 · Savar Science Society'],
  },
};
const SIX = { bv: ['কেতাব', 'রূপন্তি', 'এস ইউ আহমেদ', 'লেকচার', 'অক্ষরপত্র', 'সিসটেক'], ev: ['Ketab', 'Ruponti', 'S U Ahmed', 'Lecture', 'Akkhar Patra', 'Systech'] }; // short names on the spines
// Text editing by the owner, right on the page: every marked text (data-ed) can be changed; the changes are
// kept in config/offerText.hm and shown to everyone (Bangla page; the English page keeps its English).
let TX = {}; let draft = {}; let editing = false;
// The flash sale (3 days), kept with the page's texts: hm.__flash = its end (ms; '0' = off) and
// hm.__flashAuto ('0' = stopped). While it runs on its own, every morning at 7:00 (Dhaka) it gains one more
// day, so at 7:00 there are again 3 days left. When the owner presses "আর বাড়বে না", the end is fixed where
// it is; the sale then ends at that time and the strip goes away by itself.
const FLASH_FIRST = Date.UTC(2026, 11, 26, 1, 0, 0); // 26 Dec 2026, 07:00 Dhaka: the first sale starts
const FLASH_LEN = 3 * 864e5;
const last7 = (t = Date.now()) => { const d = new Date(t + 6 * 36e5); let x = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 1, 0, 0); if (x > t) x -= 864e5; return x; };
const flashAuto = () => TX.__flashAuto !== '0';
const flashEnd = () => {
  const x = TX.__flash; if (x === '0' || x === 0) return 0;
  const base = +x || FLASH_FIRST + FLASH_LEN;
  return flashAuto() ? Math.max(base, last7() + FLASH_LEN) : base;
};
const SAFE = /<(?!\/?(b|i|em|mark|small|br)\s*\/?>)[^>]*>/gi;
const clean = (h) => String(h || '').replace(SAFE, '').replace(/\s+/g, ' ').trim().slice(0, 1500);
const txt = (k, def) => (isEn() ? def : k in draft ? (draft[k] ?? def) : (TX[k] ?? def));
const E = (k, def) => `<span data-ed="${k}">${txt(k, def)}</span>`;
// "১ম পত্র", "২য় পত্র", "দুই পত্র" marked in the choices, the tab headings and the order list
const PAPER = /((?:১ম ও ২য় পত্র|১ম পত্র|২য় পত্র|দুই পত্র)[\u0980-\u09FF]*|1st and 2nd paper|1st [Pp]aper|2nd [Pp]aper|[Bb]oth papers'?)/g; // the whole word (পত্রের stays one word)
function markPapers(root) {
  for (const box of root.querySelectorAll('.hmo-opt .hmo-ot, .hmo-sec > h3, .hmo-lines > div > span, .hmo-ad-t, .hmo-ver')) {
    const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    const nodes = []; for (let n = w.nextNode(); n; n = w.nextNode()) if ((PAPER.lastIndex = 0, PAPER.test(n.data)) && !n.parentElement.closest('mark, .hmo-inc, small')) nodes.push(n);
    for (const n of nodes) {
      PAPER.lastIndex = 0;
      const span = document.createElement('span');
      span.innerHTML = n.data.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(PAPER, '<mark class="hmo-pp">$1</mark>');
      n.replaceWith(...span.childNodes);
    }
  }
}
// blank pages of the print files, left out of the sample (bookprev/blank.json)
const BLANK = { 'hm1-bv': 1, 'hm1-sol-bv': 1, 'hm2-bv': 1, 'hm2-ev': 1, 'hm2-sol-bv': 1, 'hm2-sol-ev': 1 };
const HM_ID = /^(hm|set-|crs-hm|cpl-hm|gift-hm)/;
const canon = (o) => JSON.stringify(Object.entries(o || {}).sort(([x], [y]) => (x < y ? -1 : 1)));
const DEMO_BOOKS = [['hm1', '১ম পত্র — মূল বই', '1st Paper — Main Book'], ['hm1-sol', '১ম পত্র — সমাধান বই', '1st Paper — Solution Book'],
  ['hm2', '২য় পত্র — মূল বই', '2nd Paper — Main Book'], ['hm2-sol', '২য় পত্র — সমাধান বই', '2nd Paper — Solution Book']];

const PICK = [['main', 'শুধু মূল বই', 'অধ্যায়ের আলোচনা, উদাহরণ, অনুশীলনী আর বোর্ড প্রশ্ন'], ['sol', 'শুধু সমাধান বই', 'প্রতিটা অনুশীলনীর পূর্ণ সমাধান'], ['both', 'মূল বই + সমাধান বই', 'দুটো একসাথে — সবচেয়ে কাজের']];

let revealed = false; // texts rise in once per visit, not again when the page is drawn a second time
const RV = '.hmo-step > h2, .hmo-ver, .hmo-tabs, .hmo-sec > h3, .hmo-sec > .hmo-opt, .hmo-ad-tab, .hmg-why, .hmg-two > *, .hmg-help, .hmo-author, .hmo-ret, .hmo-form';
function reveal(root) {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const els = [...root.querySelectorAll(RV)];
  const io = new IntersectionObserver((es) => {
    es.filter((e) => e.isIntersecting).forEach((e, k) => { e.target.style.transitionDelay = `${Math.min(k, 6) * 70}ms`; e.target.classList.add('in'); io.unobserve(e.target); });
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach((el) => { el.classList.add('rv'); io.observe(el); });
}
export async function renderHmOffer() {
  const X = C();
  X.setTop('উচ্চতর গণিত কম্বাইন্ড বুক', true);
  // a visitor from an ad already sees the page's top part (index.html drew it): keep it until the page is ready
  if (!X.root.querySelector('.hm-shell')) X.root.innerHTML = '<div class="spinner"></div>';
  // Drawn at once from a copy of the offer's products and texts (this phone's last one, else hm/offer.json
  // kept with the site), while the database is asked behind it; the live data redraws the page if it differs.
  // (the page may be drawn before the database is ready: the app draws it as soon as its code is in)
  const store = () => (C().S ? Promise.resolve(C().S) : new Promise((res) => { const t = setInterval(() => { if (C().S) { clearInterval(t); res(C().S); } }, 80); }));
  const live = store().then((S) => Promise.all([S.listCached('products', 'published', true), S.getOne('config', 'offerText').catch(() => null)]))
    .then(([prods, tx]) => ({ prods: prods.filter((x) => HM_ID.test(x.id)), tx: (tx || {}).hm || {} }));
  let snap = null;
  try { snap = JSON.parse(localStorage.getItem('hm_snap') || 'null'); } catch { /* none */ }
  if (!snap) snap = await (window.__hmSnap || fetch('hm/offer.json').then((r) => (r.ok ? r.json() : null))).catch(() => null);
  if (!snap || !(snap.prods || []).length) {
    try { snap = await live; } catch (e) { X.root.innerHTML = `<div class="card">পাতাটা খোলা যায়নি: ${esc(e.message)}</div>`; return; }
  }
  const P = {};
  const use = (d) => { for (const k of Object.keys(P)) delete P[k]; for (const x of d.prods) P[x.id] = x; TX = d.tx || {}; };
  use(snap); draft = {};
  const price = (id) => (P[id] ? P[id].price : 0);
  const mrpOf = (id) => { const p = P[id]; if (!p) return 0; if (p.includes && p.includes.length) return p.includes.reduce((a, x) => a + price(x), 0); return Math.max(p.mrp || 0, p.price || 0); };
  const cover = (id) => (P[id] && (P[id].cover || P[id].image) ? smallImg(P[id].cover || P[id].image) : '');
  const cfg = X.settings || {};
  // paying online first is offered when the shop has it on (the course then opens at once)
  const online = !!(cfg.advOn && cfg.sslOn && X.S && X.S.startOrderPay);
  const prof = X.profile || {};
  // Bangla or English Version: the student's own, else the language of the page
  const st = { pay: 'cod', ver: prof.ver === 'en' || document.documentElement.lang === 'en' ? 'ev' : 'bv', tab: 'combo', p1: 'none', p2: 'none', c1: false, c2: false };
  try { Object.assign(st, JSON.parse(sessionStorage.getItem('hm_offer') || '{}')); } catch { /* fresh */ }
  const save = () => sessionStorage.setItem('hm_offer', JSON.stringify(st));
  const last = (() => { try { return JSON.parse(localStorage.getItem('orbit_addr') || '{}'); } catch { return {}; } })();
  an.hit('hm_offer_open', { always: true });
  const ch = an.channel();
  an.hit(['hmf_open', `hmf_open_${ch}`]);
  an.trackLanding('hm', '.hmo [data-k]');

  const off = (now, was) => toBn(Math.round((1 - now / was) * 100));
  const INC_IC = { m: 'book', s: 'checkCircle', v: 'play' };
  const incHtml = (inc) => (inc && inc.length ? `<span class="hmo-inc">${inc.map(([k, t]) => `<i class="${k}">${ic(INC_IC[k])}${t}</i>`).join('')}</span>` : '');
  const opt = (key, on, title, sub, now, was, badge = '', inc = null) => `<button type="button" class="hmo-opt ${on ? 'on' : ''} ${badge ? 'has-bd' : ''}" data-k="${key}" aria-pressed="${on}">
      ${badge ? `<em class="hmo-badge">${ic('star')}${badge}</em>` : ''}<span class="hmo-radio" aria-hidden="true"></span>
      <span class="hmo-ot"><b>${E(`o_${key}_t`, title)}</b><small>${E(`o_${key}_s`, sub)}</small></span>
      <span class="hmo-pr"><b>${tk(now)}</b>${was > now ? `<span class="hmo-was"><s>${tk(was)}</s><em class="hmo-off">${off(now, was)}% কম</em></span>` : ''}</span>${incHtml(inc)}</button>`;

  const tkc = (n) => { const x = Math.round(Number(n) || 0).toLocaleString('en-US'); return `৳${isEn() ? x : toBn(x)}`; };
  // the page's banner: version choice, hook, books, "why a combined book", demo, main books' price, solution book
  // and course, and the best deal (with the flash sale's clock while a sale runs). hm-shell.js draws its top first.
  const HB = {
    bv: { verS: 'দুই ভার্সনেই আছে, তোমারটা বেছে নাও', h0: 'HSC উচ্চতর গণিতের', h1: 'তুমি পড়ো একটা বই।', h2: 'বাকি <mark>৫টা</mark> কে পড়বে?', ln: 'ছয় বইয়ের সব অঙ্ক, <em>এই এক বইয়ে।</em>', nm: ['উচ্চতর গণিত', 'কম্বাইন্ড বুক'],
      g: [['সেরা থিওরি', 'শিক্ষক ছাড়াই পড়ে বুঝবে'], ['সব ইউনিক অঙ্ক', 'কোন বই থেকে নেওয়া হয়েছে, পাশেই লেখা'], ['ভর্তির অঙ্ক', 'ইঞ্জিনিয়ারিং ও ভার্সিটি'], ['নির্ভুল সমাধান', 'সব অঙ্কের, আলাদা বইয়ে']],
      wy: 'কেন কম্বাইন্ড বুক?', eq: '৬টি বই <i>=</i> <em>১টি বই</em>', k: ['কমন অঙ্ক ৯০%', 'নিজস্ব অঙ্ক ১০%'], cp: 'কমন অঙ্ক আর সব বইয়ের নিজস্ব অঙ্ক, একসাথে।', cb: ['প্রশ্ন যে বই থেকেই আসুক,', '<mark>তুমি পারবেই।</mark>'],
      d: ['বইয়ের ভেতরটা একটু পড়ে দেখুন', '৪ বইয়েরই প্রথম অধ্যায় <mark>ফ্রি</mark>', 'ডেমো পড়ো'], o: ['মূল বই, দুই পত্র', 'অর্ডার করো'], cod: '<mark>১ টাকাও অগ্রিম নয়,</mark> বই হাতে পেয়ে টাকা',
      hh: '<i>ম্যাথ করতে করতে</i> আটকে গেলেও চিন্তা নেই', r: [['সমাধান বই', 'সব অনুশীলনীর প্রতিটা অঙ্ক, ধাপে ধাপে'], ['দুই পত্রের ভিডিও কোর্স', 'পুরো বই বুঝিয়ে দেওয়া, প্যারা নেই']], cr: [['ভিডিও', 'প্রতিটা অনুশীলনী আলাদা করে'], ['পরীক্ষা', 'প্রতিটা অধ্যায় শেষে পূর্ণাঙ্গ'], ['মডেল টেস্ট', 'সিওর A+, প্রতি পত্রে ১০টি'], ['বোর্ড প্রশ্নপত্র', '২০১৮–২০২৬, সমাধানসহ']],
      fl: 'ফ্ল্যাশ সেল', best: 'সেরা ডিল', u: ['দিন', 'ঘণ্টা', 'মিনিট', 'সেকেন্ড'], dh: 'একবার কিনলেই<br><mark>২ বছর</mark> নিশ্চিন্ত<em>!!</em>', dw: 'HSC উচ্চতর গণিত নিয়ে আর চিন্তা নেই', tk: [['উচ্চতর গণিত বই (দুই পত্র)', '২টি মূল বই'], ['উচ্চতর গণিত সমাধান (দুই পত্র)', '২টি সমাধান বই'], ['দুই পত্রের ভিডিও কোর্স', 'বোর্ড পেপার ও মডেল টেস্টসহ']], sep: 'আলাদা কিনলে', all: 'সব একসাথে', off: 'কম', go: 'অফারটা নাও' },
    ev: { verS: 'Both versions are available. Pick yours.', h0: 'HSC Higher Math', h1: 'You study one book.', h2: 'Who covers the <mark>other 5?</mark>', ln: 'Every sum of six books, <em>in this one book.</em>', nm: ['Higher Math', 'Combined Book'],
      g: [['Best theory', 'Clear even without a tutor'], ['Unique sums', 'All of them, with the source book named'], ['Admission sums', 'Engineering and university'], ['Exact solutions', 'Every sum, in a separate book']],
      wy: 'Why a Combined Book?', eq: '6 books <i>=</i> <em>1 book</em>', k: ['Common sums 90%', 'Each book\'s own 10%'], cp: 'The common sums and every book\'s own sums, together.', cb: ['Whichever book it comes from,', '<mark>you can solve it.</mark>'],
      d: ['Take a look inside the books', 'First chapter of all 4 books <mark>free</mark>', 'Read the demo'], o: ['Main books, both papers', 'Order now'], cod: '<mark>Nothing in advance.</mark> Pay when the books arrive.',
      hh: '<i>Stuck on a sum?</i> No worries', r: [['Solution Book', 'Every sum of every exercise, step by step'], ['Video course (both papers)', 'The whole book explained, stress-free']], cr: [['videos', 'A separate one for every exercise'], ['exams', 'A full one after every chapter'], ['model tests', 'Sure A+, 10 for each paper'], ['board papers', '2018–2026, with solutions']],
      fl: 'Flash Sale', best: 'Best deal', u: ['days', 'hrs', 'min', 'sec'], dh: 'Buy once,<br>relax for <mark>2 years</mark><em>!!</em>', dw: 'No more worries about HSC Higher Math', tk: [['Higher Math Books (both papers)', '2 main books'], ['Higher Math Solutions (both papers)', '2 solution books'], ['Video course (both papers)', 'With board papers and model tests']], sep: 'Bought separately', all: 'All together', off: 'off', go: 'Grab the offer' },
  };
  const HB_C = ['#ff9f1c', '#19c3ae', '#ff5252', '#45b8ff', '#e879f9', '#3ddc74'];
  const HB_I = ['M4 5.5C7 4 10 4.2 12 6c2-1.8 5-2 8-.5V19c-3-1.5-6-1.3-8 .5-2-1.8-5-2-8-.5zM12 6v13.5', 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z', 'M2 9.5L12 5l10 4.5L12 14zM6.5 11.8V16c3 2.4 8 2.4 11 0v-4.2M22 9.5V15', 'M12 3l7.5 3v5.5c0 4.6-3.2 7.8-7.5 9.5-4.3-1.7-7.5-4.9-7.5-9.5V6zM8.300 12l2.600 2.600 4.900-5.200'];
  // the owner wants the course called "ভিডিও কোর্স" on this page, whatever the product is named in the shop
  const lineName = (id) => String(P[id] ? P[id].title : id).replace('Basic to Admission Master Course', 'ভিডিও কোর্স');
  // the two courses together: videos, chapter exams (20 chapters), model tests, board papers (49 a paper)
  const CRS_N = [nVids('p1') + nVids('p2'), HM_OUTLINE.p1.length + HM_OUTLINE.p2.length, 20, 98];
  function bannerHtml() {
    const v = st.ver; const lang = isEn() ? 'ev' : 'bv'; const T = HB[lang];
    const end = flashEnd(); const flash = end > Date.now();
    const now = price(vid(ALL_SET, v)) + price(WITH.both), was = mrpOf(vid(ALL_SET, v)) + price(COURSE.both);
    // what each part costs on its own (they add up to the struck-out price)
    const mains = mrpOf(vid(MAINS, v)); const parts = [mains, mrpOf(vid(ALL_SET, v)) - mains, price(COURSE.both)];
    return `<section class="hmg" data-notr>
      <div class="hmg-top">
        <div class="hmg-ver" role="radiogroup" aria-label="${T.verS}">${Object.entries(VER).map(([k, n]) => `<button type="button" role="radio" aria-checked="${v === k}" class="${v === k ? 'on' : ''}" data-ver="${k}">${n}</button>`).join('')}</div>
        <p class="hmg-vs">${E('hbVs', T.verS)}</p>
        <p class="hmg-hook"><i>${E('hbH0', T.h0)}</i><b>${E('hbH1', T.h1)}</b><em>${E('hbH2', T.h2)}</em></p>
        <img class="hmg-im" src="img/hm/stage-${v}.webp" width="780" height="867" alt="" fetchpriority="high">
        <p class="hmg-ln">${E('hbLn', T.ln)}</p>
        <h1 class="hmg-nm"><span>${E('hbN0', T.nm[0])}</span> <mark>${E('hbN1', T.nm[1])}</mark></h1>
        <div class="hmg-g">${T.g.map(([a, b], i) => `<div class="g${i}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HB_I[i]}"/></svg><b>${E(`hbG${i}t`, a)}</b><span>${E(`hbG${i}s`, b)}</span></div>`).join('')}</div>
      </div>
      <div class="hmg-why">
        <h2>${E('hbWy', T.wy)}</h2><p class="hmg-eq">${E('hbEq', T.eq)}</p>
        <div class="hmg-key"><span><i class="c"></i>${T.k[0]}</span><span><i class="u"></i>${T.k[1]}</span></div>
        <div class="hmg-row"><div class="hmg-sp">${SIX[lang].map((n, i) => `<span>${n}<i style="background:${HB_C[i]}"></i></span>`).join('')}</div>
          <svg viewBox="0 0 100 222" preserveAspectRatio="none" aria-hidden="true">${HB_C.map((c, i) => `<path d="M0 ${16 + 38 * i} C55 ${16 + 38 * i} 45 111 100 111" stroke="${c}"/>`).join('')}</svg>
          <div class="hmg-one"><span class="hmg-cv" style="background-image:url('img/hm/cover-${v}.webp')"></span><span class="hmg-br" aria-hidden="true"><i class="c"></i>${HB_C.map((c) => `<i style="background:${c}"></i>`).join('')}</span></div></div>
        <p class="hmg-cp">${E('hbCp', T.cp)}</p><p class="hmg-cb"><span>${E('hbCb0', T.cb[0])}</span> <span>${E('hbCb1', T.cb[1])}</span></p>
      </div>
      <div class="hmg-two">
        <button type="button" class="hmg-demo" id="hDemo"><span class="hmg-pg" aria-hidden="true">${['t005', 't015', 't020'].map((t) => `<i style="background-image:url('bookprev/${vid('hm1', v)}/${t}.jpg')"></i>`).join('')}</span>
          <span class="hmg-dt"><b>${E('hbD0', T.d[0])}</b><small>${E('hbD1', T.d[1])}</small><u>${E('hbD2', T.d[2])}</u></span></button>
        <div class="hmg-or"><div><small>${E('hbO0', T.o[0])}</small><b>${tkc(price(vid(MAINS, v)))}</b></div><button type="button" id="hmgMain">${E('hbO1', T.o[1])}</button></div>
      </div>
      <p class="hmg-cod">${E('hbCod', T.cod)}</p>
    </section>
    <section class="hmg hmg-b" data-notr>
      <div class="hmg-help"><h2>${E('hbHh', T.hh)}</h2><img class="hmg-im" src="img/hm/help-${v}.webp" width="780" height="700" alt="" loading="lazy">
        <div class="hmg-r">${T.r.map(([a, b], i) => `<div><b>${E(`hbR${i}t`, a)}</b><span>${E(`hbR${i}s`, b)}</span></div>`).join('')}
          <ul class="hmg-cr">${T.cr.map(([a, b], i) => `<li><b>${isEn() ? CRS_N[i] : `${toBn(CRS_N[i])}টি`} <i>${a}</i></b><span>${b}</span></li>`).join('')}</ul></div></div>
      <div class="hmg-deal" id="hmoFlash" data-end="${flash ? end : 0}">
        <span class="hmg-fl"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2 4 14h7l-1 8 10-12h-7z"/></svg><span data-best="${T.best}">${flash ? T.fl : T.best}</span></span>
        ${flash ? `<div class="hmg-ck" role="timer">${['d', 'h', 'm', 's'].map((k, i) => `<span><b data-u="${k}">00</b>${T.u[i]}</span>`).join('')}</div>` : ''}
        <div class="hmg-dl"><p class="hmg-dh">${E('hbDh', T.dh)}</p><p class="hmg-dw">${E('hbDw', T.dw)}</p></div>
        <div class="hmg-tk"><ul>${T.tk.map(([a, b], i) => `<li><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12"/><path d="M6.8 12.6l3.5 3.5 7-7.6"/></svg><span><b>${E(`hbT${i}t`, a)}</b><small>${E(`hbT${i}s`, b)}</small></span><i>${tkc(parts[i])}</i></li>`).join('')}</ul>
          ${was > now ? `<div class="hmg-sep"><span>${T.sep}</span><s>${tkc(was)}</s></div>` : ''}
          <div class="hmg-dp"><span>${T.all}${was > now ? `<em>${isEn() ? Math.round((1 - now / was) * 100) : off(now, was)}% ${T.off}</em>` : ''}</span><b>${tkc(now)}</b></div>
          <button type="button" class="hmg-go" id="hfGo">${E('hbGo', T.go)}</button></div>
      </div>
    </section>`;
  }
  st.f = st.f || {};
  const fv = (k, dflt) => (st.f[k] != null ? st.f[k] : dflt || '');
  let drawn = false;
  const draw = () => {
    if (inApp()) { st.c1 = false; st.c2 = false; if (st.tab === 'course') st.tab = 'combo'; }
    save();
    const v = st.ver;
    const lines = linesFor(st).filter((id) => !isGift(id) || P[id]);
    const hasGift = lines.some(isGift);
    const sub = lines.reduce((a, id) => a + price(id), 0);
    const full = lines.reduce((a, id) => a + mrpOf(id), 0);
    // the words follow the page's language; the page count follows the chosen version (the English books are shorter)
    const W0 = WHY[isEn() ? 'ev' : 'bv'];
    const W = W0;
    const courseCost = (x) => linesFor(x).filter((id) => /^(crs|cpl)-/.test(id)).reduce((a, id) => a + price(id), 0);
    const tabAddon0 = (rows) => `<div class="hmo-ad hmo-ad-tab"><div class="hmo-ad-h">${ic('play')} সাথে ভিডিও কোর্স <small>বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া</small></div>
      ${rows.map((x) => `<label class="hmo-ad-row ${x.on ? 'on' : ''}"><input type="checkbox" data-tc="${x.k}" ${x.on ? 'checked' : ''}>
        <span class="hmo-ad-t"><b>${x.t}</b><small>${x.s}</small></span>
        <span class="hmo-ad-p"><b>+${tk(x.now)}</b>${x.was > x.now ? `<s>${tk(x.was)}</s><em class="hmo-off">${off(x.now, x.was)}% কম</em>` : ''}</span></label>`).join('')}</div>`;
    const tabAddon = (rows) => (inApp() ? '' : tabAddon0(rows));
    const partTab = (p, n) => `<div class="hmo-sec">
        <h3>${n} পত্র — কোনটা নেবে?</h3>
        ${PICK.map(([k, t, s]) => opt(`${p}:${k}`, st[p] === k, t, s, price(vid(BOOK[p][k], v)), k === 'both' ? mrpOf(vid(BOOK[p].both, v)) : 0, k === 'both' ? 'সবচেয়ে জনপ্রিয়' : '', [...(k !== 'sol' ? [['m', `${n} পত্র · মূল বই`]] : []), ...(k !== 'main' ? [['s', `${n} পত্র · সমাধান বই`]] : [])])).join('')}
        ${st[p] !== 'none' ? `<button type="button" class="linkbtn small" data-clear="${p}">${ic('trash')} ${n} পত্রের বই বাদ দাও</button>` : ''}
      </div>`;
    const INC_MAINS = [['m', '১ম পত্র · মূল বই'], ['m', '২য় পত্র · মূল বই']];
    const INC_ALL = [['m', '১ম পত্র · মূল বই'], ['s', '১ম পত্র · সমাধান বই'], ['m', '২য় পত্র · মূল বই'], ['s', '২য় পত্র · সমাধান বই']];
    const tabs = [['combo', 'কম্বো'], ['p1', '১ম পত্র'], ['p2', '২য় পত্র'], ['course', 'কোর্স']].filter(([k]) => !inApp() || k !== 'course');
    const isAll = st.p1 === 'both' && st.p2 === 'both';
    const isCourse = (id) => /^(crs|cpl)-/.test(id);
    const vids = { p1: nVids('p1'), p2: nVids('p2') };
    const addons = isAll
      ? [{ k: 'both', on: st.c1 && st.c2, t: 'দুই পত্রের ভিডিও কোর্স', s: `${vidTx(vids.p1 + vids.p2)} · প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া, পরীক্ষাসহ`, now: price(WITH.both), was: price(COURSE.p1) + price(COURSE.p2) }]
      : ['p1', 'p2'].filter((p) => st[p] !== 'none').map((p) => ({ k: p, on: st[p === 'p1' ? 'c1' : 'c2'], t: `${p === 'p1' ? '১ম' : '২য়'} পত্রের ভিডিও কোর্স`, s: `${vidTx(vids[p])} · প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া, পরীক্ষাসহ`, now: price(WITH[p]), was: price(COURSE[p]) }));
    // a course line is listed once: in the add-on box when it has a row there, else in the order list
    const shownInAddon = new Set(addons.flatMap((x) => (x.k === 'both' ? [WITH.both] : [WITH[x.k], COURSE[x.k]])));
    // the page rises in once; a change of choice redraws it in place, without the entrance again
    X.root.innerHTML = `<div class="hmo ${drawn ? 'still' : ''}">
      ${bannerHtml()}
      <section class="hmo-why hmo-auth" data-notr>
        <figure class="hmo-author">
          <blockquote><h3>${E('authH', W.ah)}</h3><p><span class="hmo-q" aria-hidden="true">“</span>${E('authA', W.a)}<span class="hmo-q end" aria-hidden="true">”</span></p></blockquote>
          <figcaption><img src="icons/founder.jpg" alt="" width="64" height="64" loading="lazy"><span><b>${E('authN', W.name)}</b><small>${E('authR', W.role)}</small><small>${E('authB', W.bio)}</small>${W.aw.map((a) => `<em>★ ${a}</em>`).join('')}</span></figcaption>
        </figure>
      </section>
      <section class="hmo-rv" id="hmoRv"></section>

      <section class="hmo-step" id="hmoPick">
        <h2><i>১</i> ${E('st2', 'কী নেবে?')}</h2>
        <div class="hmo-tabs" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" aria-selected="${st.tab === k}" class="${st.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
        ${st.tab === 'combo' ? `<div class="hmo-sec">
          <h3>${E('comboH', 'দুই পত্র একসাথে — সবচেয়ে বেশি সাশ্রয়')}</h3>
          ${opt('combo:mains', st.p1 === 'main' && st.p2 === 'main', 'দুই পত্রের মূল বই', 'শুধু মূল বই — সমাধান বই নেই', price(vid(MAINS, v)), mrpOf(vid(MAINS, v)), '', INC_MAINS)}
          ${opt('combo:books', isAll && !st.c1 && !st.c2, 'দুই পত্রের মূল বই + সমাধান বই', 'মোট ৪টি বই', price(vid(ALL_SET, v)), mrpOf(vid(ALL_SET, v)), '', INC_ALL)}
          ${inApp() ? '' : opt('combo:all', isAll && st.c1 && st.c2, '৪টি বই + দুই পত্রের ভিডিও কোর্স', `সব একসাথে · ${vidTx(nVids('p1') + nVids('p2'))}`, price(vid(ALL_SET, v)) + price(WITH.both), mrpOf(vid(ALL_SET, v)) + price(COURSE.both), 'সবচেয়ে ভালো', [...INC_ALL, ['v', 'দুই পত্রের ভিডিও কোর্স']])}
        </div>` : ''}
        ${st.tab === 'p1' ? partTab('p1', '১ম') : ''}
        ${st.tab === 'p2' ? partTab('p2', '২য়') : ''}
        ${st.tab === 'course' ? `<div class="hmo-sec">
          <h3>শুধু ভিডিও কোর্স — বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া</h3>
          ${opt('course:p1', st.c1 && !st.c2, '১ম পত্রের কোর্স', `${vidTx(nVids('p1'))} · ১০টি অধ্যায়${st.p1 === 'none' ? ' · মূল বই + সমাধান বই ফ্রি' : ''}`, st.p1 !== 'none' ? 899 : 2999, st.p1 !== 'none' ? 2999 : 0)}
          ${opt('course:p2', st.c2 && !st.c1, '২য় পত্রের কোর্স', `${vidTx(nVids('p2'))} · ১০টি অধ্যায়${st.p2 === 'none' ? ' · মূল বই + সমাধান বই ফ্রি' : ''}`, st.p2 !== 'none' ? 899 : 2999, st.p2 !== 'none' ? 2999 : 0)}
          ${opt('course:both', st.c1 && st.c2, 'দুই পত্রের কোর্স', `${vidTx(nVids('p1') + nVids('p2'))} · ২০টি অধ্যায়${st.p1 === 'none' && st.p2 === 'none' ? ' · ৪টি বই ফ্রি' : ''}`, isAll ? 999 : Math.min(4999, (st.p1 !== 'none' ? 899 : 2999) + (st.p2 !== 'none' ? 899 : 2999)), 5998, 'দুটো একসাথে কম')}
          <p class="hmo-note">${ic('gift')} বইয়ের সাথে নিলে কোর্স অনেক কম: এক পত্রের যেকোনো বইয়ের সাথে ওই পত্রের কোর্স ৳৮৯৯, দুই পত্রের পুরো সেটের সাথে দুই পত্রের কোর্স মাত্র ৳৯৯৯।</p>
          <details class="hmo-outline"><summary>${ic('list')} কোর্সে কী কী ভিডিও থাকবে</summary>
            ${['p1', 'p2'].map((p) => `<h4>${p === 'p1' ? '১ম' : '২য়'} পত্র</h4><ol>${HM_OUTLINE[p].map(([n, ex]) => `<li><b>${esc(n)}</b><span>${ex.map((e) => `${isEn() ? 'Exercise' : 'অনুশীলনী'} ${e}`).join(' · ')}</span></li>`).join('')}</ol>`).join('')}
          </details>
        </div>` : ''}
      </section>

      <section class="hmo-step" id="hmoSum">
        <h2><i>২</i> ${E('st3', 'তোমার অর্ডার')}</h2>
        ${lines.length ? `<div class="card hmo-lines hmo-rcpt">${lines.map((id) => isGift(id) ? `<div class="hmo-gl"><span>${ic('gift')} ${esc(lineName(id))}</span><b><s>${tk(mrpOf(id))}</s> ${isEn() ? 'FREE' : 'ফ্রি'}</b></div>` : `<div><span>${esc(lineName(id))}</span><b>${tk(price(id))}</b></div>`).join('')}<div class="hmo-tot hmo-rc" id="hmoTot"></div></div>`
          : '<div class="card empty-state">উপরে থেকে বই, কম্বো বা কোর্স বেছে নাও — তারপর নিচে অর্ডার করো।</div>'}
        ${lines.some((id) => id.startsWith('crs-') || id.startsWith('cpl-')) ? `<p class="hmo-note">${ic('sparkle')} কোর্স খুলবে অর্ডারের মোবাইল নম্বরের অ্যাকাউন্টে — অনলাইনে পেমেন্ট করলে সাথে সাথে, ক্যাশ অন ডেলিভারিতে বই পৌঁছানোর পর; খুললেই SMS যাবে। অ্যাকাউন্ট না থাকলে এই নম্বর দিয়ে খুলে নিও, তখনই কোর্স খুলে যাবে।</p>` : ''}
        <div class="hmo-ret">
          <span class="hmo-ret-st" aria-hidden="true"><b>৭</b><small>দিন</small></span>
          <span class="hmo-ret-tx"><b>${E('retH2', isEn() ? '<mark>Easy return</mark> guarantee' : '<mark>ইজি রিটার্ন</mark> গ্যারান্টি')}</b><small>${E('retS2', 'বই বা কোর্স পছন্দ না হলে নিশ্চিন্তে ফেরত দাও।')}</small>
            <span class="hmo-ret-pts"><i>${ic('clock')}৪৮ ঘণ্টায় টাকা ফেরত</i><i>${ic('book')}বই দাগ ও ছেঁড়া ছাড়া রাখতে হবে</i></span>
            <a href="#/hm-return">${E('retL', 'ফেরতের নিয়ম দেখো')} ${ic('next')}</a></span>
        </div>
        <div class="card hmo-form">
          <div class="form-row"><label class="field"><span>নাম</span><input id="hn" name="name" autocomplete="name" value="${esc(fv('n', last.name || prof.name))}"></label>
          <label class="field"><span>মোবাইল নম্বর</span><input id="hp" name="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc(fv('p', last.phone || prof.phone))}"></label></div>
          <label class="field"><span>জেলা (না দিলেও চলবে)</span><input id="hd" name="district" autocomplete="address-level2" value="${esc(fv('d', last.district))}"></label>
          <label class="field"><span>পূর্ণ ঠিকানা (বাড়ি, রোড, এলাকা, থানা, জেলা)</span><textarea id="ha" name="address" autocomplete="street-address" rows="2">${esc(fv('a', last.address))}</textarea></label>
          ${online ? `<div class="hmo-pay" role="radiogroup">
            <label class="${st.pay !== 'advance' ? 'on' : ''}"><input type="radio" name="hpay" value="cod" ${st.pay !== 'advance' ? 'checked' : ''}><span><b>${ic('truck')} ক্যাশ অন ডেলিভারি</b><small><b class="hmo-noadv">১ টাকাও অগ্রিম ছাড়া অর্ডার করো।</b> বই হাতে পেয়ে টাকা দাও; কোর্স খুলবে ডেলিভারির পর।</small></span></label>
            <label class="${st.pay === 'advance' ? 'on' : ''}"><input type="radio" name="hpay" value="advance" ${st.pay === 'advance' ? 'checked' : ''}><span><b>${ic('send')} অনলাইনে আগে পেমেন্ট${cfg.advFreeShip ? ' — ডেলিভারি ফ্রি' : ''}${onlineBonus(cfg) ? ` <em class="hmo-bn">অনলাইন পেমেন্ট বোনাস +${toBn(Number(cfg.onlineBonusPct ?? 2) || 0)}%</em>` : ''}</b><small>বিকাশ · নগদ · রকেট · কার্ড। কোর্স খুলবে সাথে সাথে${onlineBonus(cfg) ? `, আর মোট থেকে ${toBn(Number(cfg.onlineBonusPct ?? 2) || 0)}% কম` : ''}।</small></span></label></div>`
            : `<div class="hmo-cod">${ic('truck')} ক্যাশ অন ডেলিভারি — অর্ডারের পর ফোন করে নিশ্চিত করা হবে, তারপর কুরিয়ার</div>`}
          ${agreeHtml(true)}
          <button class="btn block big" id="hGo">${ic('check')} অর্ডার কনফার্ম করো</button>
          <p class="small muted hmo-leadnote">${LEAD_NOTE}</p></div>
      </section>
      <div class="hmo-bar two"><button type="button" class="hmo-bb hmo-bar-demo" id="hBarDemo">📖 ${isEn() ? 'See demo' : 'ডেমো দেখুন'}</button><button type="button" class="hmo-bb go" id="hBar"><span>${isEn() ? 'Order now' : 'অর্ডার করুন'}${lines.length ? ` · <b id="hBarT">${tk(sub)}</b>` : ''}</span>${ic('next')}</button></div>
    </div>`;

    const payNow = () => (online && st.pay === 'advance' ? 'advance' : 'cod');
    const bonusPct = Number(cfg.onlineBonusPct ?? 2) || 0;
    const its = lines.map((id) => ({ id, qty: 1, price: (P[id] || {}).price || 0 }));
    const pOk = () => (promo && lines.length ? promoOf(promo.c, sub, '', its) : { ok: false, d: 0 });
    const total = () => { const pr = pOk(); const fee = hasGift ? 0 : feeFor(sub, cfg, payNow(), ($('#hd') || {}).value, { ship: pr.ok && pr.ship }); const pd = pr.d || 0; const offNow = payNow() === 'advance' && bonusPct > 0 ? Math.floor((sub + fee - pd) * bonusPct / 100) : 0; return { fee, pd, off: offNow, total: sub + fee - pd - offNow }; };
    const drawTot = () => {
      const t = total(); if ($('#hBarT')) $('#hBarT').textContent = tk(t.total);
      if ($('#hGo')) $('#hGo').innerHTML = `${ic('check')} ${lines.length ? `অর্ডার কনফার্ম করো · ${tk(t.total)}` : 'অর্ডার কনফার্ম করো'}`;
      if (!lines.length || !$('#hmoTot')) return;
      const saved = full - sub + t.off + t.pd;
      const typing = $('#pcI') ? $('#pcI').value : null; // the totals are redrawn while a code is being typed
      $('#hmoTot').innerHTML = `<div><span>পণ্যের দাম</span><span>${tk(sub)}</span></div>
        <div><span>ডেলিভারি চার্জ</span><span>${t.fee ? tk(t.fee) : '<b class="hmo-free">ফ্রি</b>'}</span></div>
        <div class="hmo-pc" id="hmoPc" data-notr></div>
        ${t.off ? `<div class="hmo-rc-bn"><span>${ic('gift')} অনলাইন পেমেন্ট বোনাস ${toBn(bonusPct)}%</span><span>−${tk(t.off)}</span></div>` : ''}
        <div class="big"><span>${payNow() === 'advance' ? 'মোট — এখন অনলাইনে' : 'মোট — বই হাতে পেয়ে দেবে'}</span><b>${tk(t.total)}</b></div>
        ${saved > 0 ? `<div class="hmo-rc-save">${ic('sparkle')} তুমি মোট ${tk(saved)} বাঁচাচ্ছ${full > sub ? ` <small>(${off(sub + t.fee - t.off - t.pd, full + t.fee)}% কম)</small>` : ''}</div>` : ''}
        ${online && bonusPct > 0 && !t.off ? `<p class="hmo-rc-hint">${ic('gift')} অনলাইনে পেমেন্ট করলে আরও ${tk(Math.floor((sub + t.fee - t.pd) * bonusPct / 100))} কম লাগবে</p>` : ''}`;
      drawPc(typing !== null, typing || '');
    };
    // paying online: the 2% that comes back to the wallet, and what the order really costs then
    // the online payment bonus: that much off the price when paying online (nothing to do with the app wallet)
    const bonusRows = (t) => {
      if (!online || !(bonusPct > 0)) return '';
      if (payNow() !== 'advance') return `<div class="hmo-bn-card"><span class="hmo-bn-ic">${ic('gift')}</span><span class="hmo-bn-tx"><b>অনলাইন পেমেন্ট বোনাস</b><small>অনলাইনে পেমেন্ট করলে ${tk(Math.floor((sub + t.fee) * bonusPct / 100))} (${toBn(bonusPct)}%) কম লাগবে</small></span></div>`;
      return `<div class="hmo-bn-card on"><span class="hmo-bn-ic">${ic('gift')}</span><span class="hmo-bn-tx"><b>অনলাইন পেমেন্ট বোনাস ${toBn(bonusPct)}%</b><small>দাম থেকে বাদ দেওয়া হয়েছে</small></span><b class="hmo-bn-amt">−${tk(t.off)}</b></div>`;
    };
    const firstDraw = !drawn;
    drawn = true;
    if (firstDraw && !revealed) { revealed = true; reveal(X.root); try { performance.mark("hm-drawn"); } catch { /* old browser */ } }
    // the promo code line inside the totals: a link …/hm?c=CODE fills it by itself
    function drawPc(openIt, was = '') {
      const box = $('#hmoPc'); if (!box) return;
      const en = isEn();
      if (promo) {
        const d = pOk().d;
        const gift = promoGift();
        box.className = 'hmo-pc on';
        box.innerHTML = `<span>${ic('ticket')} <b>${esc(promo.code)}</b><button type="button" id="pcX">${en ? 'Remove' : 'সরাও'}</button></span><span>${d ? `−${tk(d)}` : ''}${pOk().ship ? `<small>🚚 ${en ? 'Free delivery' : 'ফ্রি ডেলিভারি'}</small>` : ''}${gift ? `<small>${ic('gift')} ${esc(gift)} ${en ? 'free' : 'ফ্রি'}</small>` : ''}${!d && !gift && !pOk().ship ? (pOk().ok ? (en ? 'Added' : 'যোগ হয়েছে') : `<small class="bad-text">${en ? 'Not for this choice' : 'এই বাছাইয়ে কোডটা খাটে না'}</small>`) : ''}</span>`;
        $('#pcX').onclick = () => { promo = null; window.__hmPcTried = 1; try { sessionStorage.removeItem('orbit_coupon'); } catch { /* private mode */ } drawTot(); };
      } else if (openIt) {
        box.className = 'hmo-pc in';
        box.innerHTML = `<input id="pcI" maxlength="20" autocapitalize="characters" autocomplete="off" value="${esc(was)}" placeholder="${en ? 'Promo code' : 'প্রোমো কোড'}" aria-label="${en ? 'Promo code' : 'প্রোমো কোড'}"><button type="button" id="pcG">${'Apply'}</button><p id="pcE" role="alert"></p>`;
        const go = async () => {
          const ok = C().S && await loadPromo(C().S, $('#pcI').value);
          if (!ok) { $('#pcE').textContent = en ? 'This code was not found. Check the spelling.' : 'এই কোড পাওয়া যায়নি, বানান দেখো।'; return; }
          an.hit(`cpn_try_${promo.code}`); drawTot();
        };
        $('#pcG').onclick = once($('#pcG'), go);
        $('#pcI').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#pcG').click(); } };
      } else {
        box.className = 'hmo-pc';
        box.innerHTML = `<button type="button" id="pcO">${ic('ticket')} ${en ? 'Have a promo code?' : 'প্রোমো কোড আছে?'}</button>`;
        $('#pcO').onclick = () => { drawPc(true); $('#pcI').focus(); };
      }
    }
    if (!promo && X.S && !window.__hmPcTried) {
      window.__hmPcTried = 1;
      const m = (location.search + location.hash).match(/[?&]c=([A-Za-z0-9-]{3,20})/);
      let code = m ? m[1] : ''; if (!code) try { code = sessionStorage.getItem('orbit_coupon') || ''; } catch { /* none */ }
      // the page may have been drawn again meanwhile: draw whatever is on the screen now
      if (code) loadPromo(X.S, code).then((ok) => { if (ok && m) clickOf(promo.code, m.input); if (ok) draw(); });
    }
    drawTot();
    if ($('#hd')) $('#hd').addEventListener('input', drawTot);

    $$('input[name=hpay]').forEach((r) => r.onchange = () => { st.pay = r.value; save();  $$('.hmo-pay label').forEach((l) => l.classList.toggle('on', l.contains(r))); drawTot(); });
    $$('[data-ver]').forEach((b) => b.onclick = () => { st.ver = b.dataset.ver; save(); an.hit(`hmx_ver_${st.ver}`); if ((st.ver === 'ev') !== isEn()) followVersion(st.ver === 'ev' ? 'en' : 'bn', { chosen: true }); else draw(); });
    $('#hDemo').onclick = () => pickDemo();
    // the order button on the first screen: down to the packages
    $$('[data-tab]').forEach((b) => b.onclick = () => { st.tab = b.dataset.tab; draw(); });
    flashTick();
    fillRv();
    // the banner's two buttons: pick that choice below and show it
    const choose = (key, hit) => {
      an.hit(hit, { always: true });
      if (st.tab !== 'combo') { st.tab = 'combo'; draw(); }
      const b = $(`[data-k="${key}"]`);
      if (b && !b.classList.contains('on')) b.click();
      const t = $(`[data-k="${key}"]`); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    $('#hfGo').onclick = () => choose('combo:all', 'hm_flash_go');
    $('#hmgMain').onclick = () => choose('combo:mains', 'hm_main_go');
    $$('[data-clear]').forEach((b) => b.onclick = () => { st[b.dataset.clear] = 'none'; draw(); });
    $$('[data-c]').forEach((c) => c.onchange = () => { st[c.dataset.c] = c.checked; draw(); });
    $$('[data-tc]').forEach((c) => c.onchange = () => {
      const k = c.dataset.tc;
      if (k === 'both') { st.c1 = c.checked; st.c2 = c.checked; }
      else { const mine = k === 'p1' ? 'c1' : 'c2'; st[mine] = c.checked; st[mine === 'c1' ? 'c2' : 'c1'] = false; }
      draw();
    });
    $$('[data-addon]').forEach((c) => c.onchange = () => { const k = c.dataset.addon; if (k === 'both') { st.c1 = c.checked; st.c2 = c.checked; } else st[k === 'p1' ? 'c1' : 'c2'] = c.checked; draw(); });
    $$('.hmo-opt').forEach((b) => b.onclick = () => {
      an.hit(['hmf_pick', `hmf_pick_${b.dataset.k.replace(':', '_')}`]);
      const [grp, k] = b.dataset.k.split(':');
      if (grp === 'combo') Object.assign(st, k === 'mains' ? { p1: 'main', p2: 'main' } : { p1: 'both', p2: 'both', c1: k === 'all', c2: k === 'all' });
      else if (grp === 'pc') {
        // a paper's tab: its own course, or both papers' courses (a second tap takes it off)
        const mine = st.tab === 'p1' ? 'c1' : 'c2'; const other = mine === 'c1' ? 'c2' : 'c1';
        if (k === 'both') { const on = !(st.c1 && st.c2); st.c1 = on; st.c2 = on; }
        else { const on = !(st[mine] && !st[other]); st[mine] = on; st[other] = false; }
      }
      else if (grp === 'course') Object.assign(st, { c1: k === 'p1' || k === 'both', c2: k === 'p2' || k === 'both' });
      else st[grp] = st[grp] === k ? 'none' : k;
      draw();
    });
    if ($('#hBar')) $('#hBar').onclick = () => { an.hit('hmx_bar'); const f = lines.length ? ($('.hmo-form') || $('#hmoSum')) : $('#hmoPick'); f.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    if ($('#hBarDemo')) $('#hBarDemo').onclick = () => { an.hit('hmx_bar_demo'); pickDemo(); };
    // a link with ?demo=1 (the ad's comment) opens the demo list as soon as the demo books have loaded
    if (!window.__hmDemoAuto && /[?&]demo=1\b/.test(location.search + location.hash)) { window.__hmDemoAuto = 1; let n = 0; const go = () => { if (DEMO_BOOKS.some(([b]) => (P[vid(b, st.ver)] || {}).previewCount) || ++n > 25) { an.hit('hmx_link_demo'); pickDemo(); } else setTimeout(go, 300); }; setTimeout(go, 300); }
    if (!$('#hGo')) return;
    if (!window.__hmFormSeen && 'IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { window.__hmFormSeen = 1; an.hit('hmf_form'); io.disconnect(); } }); io.observe($('.hmo-form')); }
    const keep = () => { st.f = { n: $('#hn').value, p: $('#hp').value, d: $('#hd').value, a: $('#ha').value }; save(); };
    // staff, from the admin's "left a number" list (?lead=01…): the caller said yes on the phone, so the form fills
    // with what they typed; staff pick the package and order. The order is marked confirmed and the number leaves the list
    const leadQ = (location.search + location.hash).match(/[?&]lead=(01[3-9]\d{8})\b/);
    if (leadQ && X.S && !window.__hmLeadFill) {
      window.__hmLeadFill = 1;
      // the staff sign-in comes back a moment after the page opens: try a few times
      const getLead = (n) => X.S.getOne('leads', leadQ[1]).catch((e) => { if (n > 0) return new Promise((r) => setTimeout(r, 1200)).then(() => getLead(n - 1)); throw e; });
      getLead(6).then((l) => {
        if (!l || !$('#hn')) return;
        window.__hmStaffLead = l.phone;
        $('#hn').value = l.name || ''; $('#hp').value = l.phone || ''; $('#hd').value = l.dist || ''; $('#ha').value = l.addr || '';
        keep();
        const tip = document.createElement('p');
        tip.className = 'hmo-staff';
        tip.innerHTML = `📞 <b>ফোনে নিশ্চিত হওয়া অর্ডার:</b> ${esc(l.name || '')} · ${esc(l.phone)}${l.title ? `<br><small>যা দেখছিল: ${esc(l.title)}</small>` : ''}<br><small>উপরে প্যাকেজ বেছে, ঠিকানা মিলিয়ে "অর্ডার করুন" চাপুন। অর্ডার "নিশ্চিত" হয়ে অ্যাডমিনের অর্ডারের পাতায় যাবে, সেখান থেকে Steadfast-এ পাঠাবেন।</small>`;
        $('.hmo-form').prepend(tip);
        $('#hmoPick').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }).catch(() => toast('এই নম্বরের তথ্য খোলা গেল না — অ্যাডমিন হিসেবে লগইন আছেন তো?', 'bad'));
    }
    ['#hn', '#hp', '#hd', '#ha'].forEach((q) => $(q).addEventListener('input', keep));
    // a name and a right number without an order: kept for a call, and the visitor is told to Facebook
    // (InitiateCheckout with the hashed number when advanced matching is on) so an ad can find them again
    if (X.S) watchLead(X.S, $('#hn'), $('#hp'), () => ({ title: lines.map((id) => (P[id] ? P[id].title : id)).join(', ') || 'উচ্চতর গণিত কম্বাইন্ড বুক (কিছু বাছেনি)', value: sub, src: 'hm-offer' }), (d) => {
      pixel.setUser({ phone: d.phone, name: d.name, district: $('#hd').value.trim() });
      if (!window.__hmLeadSent) { window.__hmLeadSent = 1; an.hit(['hmf_lead', `hmf_lead_${ch}`]); an.landingGoal('hm', 'l'); pixel.checkout(lines.map((id) => ({ id, qty: 1, price: price(id) })), sub); pixel.lead('hm-offer', sub); }
    }, { addr: $('#ha'), dist: $('#hd') });
    // a choice changed after the number was typed: the kept entry shows the new choice
    if ($('#hp').value && $('#hn').value && lines.length) $('#hp').dispatchEvent(new Event('blur'));
    bindAgree(document);
    // typing the name, number or address: the phone keyboard lifts the page, and the bottom bar would sit
    // on the box being filled (Facebook's own browser most of all), so it steps aside while a box is in use
    if (!window.__hmTypeWatch) {
      window.__hmTypeWatch = 1;
      const box = (t) => t && t.matches && t.matches('input:not([type=checkbox]):not([type=radio]), textarea, select');
      document.addEventListener('focusin', (e) => { if (box(e.target)) document.body.classList.add('hm-typing'); });
      document.addEventListener('focusout', () => setTimeout(() => { if (!box(document.activeElement)) document.body.classList.remove('hm-typing'); }, 120));
    }
    // the confirm button pressed but the order stopped (nothing chosen, terms not ticked, a box left empty):
    // the name and number go to the admin's call list with the reason, so the caller knows what went wrong
    const stuck = (why) => {
      const phone = normalizePhone($('#hp').value); const name = $('#hn').value.trim();
      if (!X.S || !phone) return;
      const addr = $('#ha').value.trim().slice(0, 300); const dist = $('#hd').value.trim().slice(0, 60);
      sendLead(X.S, { name: name.slice(0, 80), phone, title: (lines.map((id) => (P[id] ? P[id].title : id)).join(', ') || 'উচ্চতর গণিত কম্বাইন্ড বুক (কিছু বাছেনি)').slice(0, 160), value: Math.max(0, Math.round(sub || 0)), src: 'hm-offer', at: Date.now(), stuck: why, ...(addr ? { addr } : {}), ...(dist ? { dist } : {}) });
    };
    $('#hGo').onclick = once($('#hGo'), async () => {
      an.hit('hmx_try', { always: true });
      if (!lines.length) { stuck('empty'); an.hit('hmx_err_empty', { always: true }); $('#hmoSum').scrollIntoView({ behavior: 'smooth', block: 'start' }); return toast('আগে উপরে থেকে বই, কম্বো বা কোর্স বেছে নাও', 'bad'); }
      if (!agreed(document, toast)) { stuck('agree'); an.hit('hmx_err_agree', { always: true }); return; }
      if (lines.some((id) => !P[id])) return toast('এই অপশনটা এখনো চালু হয়নি — WhatsApp-এ জানাও', 'bad');
      const f = { name: $('#hn').value.trim(), phone: normalizePhone($('#hp').value), district: $('#hd').value.trim(), address: $('#ha').value.trim() };
      if (!f.phone) { an.hit('hmx_err_phone', { always: true }); return toast('সঠিক মোবাইল নম্বর দাও, যেমন 01712345678', 'bad'); }
      const items = lines.map((id) => ({ id, title: P[id].title, qty: 1, price: P[id].price }));
      const payment = payNow();
      const bs = await BS();
      const done = await bs.placeGuestOrder({ ...f, items, fee: total().fee, payment, ...(payment === 'advance' ? { trx: 'ONLINE', payFrom: 'SSLCommerz' } : {}), src: 'hm-offer', distOptional: true, ...(promo && pOk().ok ? { coupon: promo.code, discount: total().pd, pgift: promo.c.pgift || '', single: !!promo.c.single } : {}) });
      if (done && done.pgift) done.pgiftShow = promoGift();
      if (!done) { const form = !f.name || f.address.length < 8; stuck(form ? 'form' : 'save'); an.hit(form ? 'hmx_err_form' : 'hmx_err_save', { always: true }); return; }
      if (window.__hmStaffLead && window.__hmStaffLead === f.phone) {
        await Promise.all([
          X.S.setOne('guestOrders', done.id, { confirmed: true, confirmedBy: 'ফোনে (নম্বর দেওয়া তালিকা থেকে)', confirmedAt: Date.now() }).catch(() => {}),
          X.S.setOne('leads', f.phone, { done: true }).catch(() => {}),
        ]);
        window.__hmStaffLead = '';
        toast('অর্ডার হয়েছে, নিশ্চিত করা আছে — এখন অ্যাডমিন → অর্ডার থেকে Steadfast-এ পাঠান', 'ok');
      }
      an.landingGoal('hm', 'o', done.total);
      if (payment === 'advance') an.hit('hmx_paypage', { always: true });
      sessionStorage.removeItem('hm_offer');
      // online: straight to the payment page; the course opens as soon as the payment is confirmed
      if (payment === 'advance' && await bs.goPay('guestOrders', done.id)) return;
      an.hit(['hmf_order', `hmf_order_${ch}`, `hmf_${payment === 'advance' ? 'online' : 'cod'}`]);
      bs.orderDone(done, X.root);
    });
  };
  // the sample: a popup asks which of the four books (in either version), then the reader shows its first chapter
  function pickDemo() {
    let dv = st.ver;
    const md = modal(`<h2>কোন বইয়ের ডেমো দেখবে?</h2><p class="small muted">প্রতিটা বইয়ের প্রথম অধ্যায় পুরোটা দেখা যাবে।</p>
      <div class="hmo-ver dm-ver" role="radiogroup">${Object.entries(VER).map(([k, n]) => `<button type="button" role="radio" data-dv="${k}">${n}</button>`).join('')}</div>
      <div class="dm-list" id="dmList"></div>`);
    const list = () => {
      $$('[data-dv]', md.el).forEach((b) => { const on = b.dataset.dv === dv; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      $('#dmList', md.el).innerHTML = DEMO_BOOKS.map(([b, bn, en]) => { const p = P[vid(b, dv)]; return `<button type="button" class="dm-book" data-b="${b}" ${p && p.previewCount ? '' : 'disabled'}>
        <span class="dm-cv" style="${cover(vid(b, dv)) ? `background-image:url('${esc(cover(vid(b, dv)))}')` : ''}"></span>
        <span><b>${dv === 'ev' ? en : bn}</b><small>${p && p.previewCount ? `${toBn(p.previewCount - (BLANK[vid(b, dv)] || 0))} পৃষ্ঠা দেখা যাবে` : 'ডেমো শিগগিরই'}</small></span>${ic('back')}</button>`; }).join('');
      $$('.dm-book', md.el).forEach((x) => x.onclick = () => { const p = P[vid(x.dataset.b, dv)]; md.close(); an.hit('hm_demo', { always: true }); an.hit(`hmx_demo_${x.dataset.b.replace(/-/g, '_')}`); BS().then((b) => b.openReader(p)); });
    };
    $$('[data-dv]', md.el).forEach((b) => b.onclick = () => { dv = b.dataset.dv; list(); });
    list();
  }
  // buyers' words, under the trust numbers (loaded once, put in again after every redraw)
  let RV = null;
  function fillRv() {
    const el = $('#hmoRv'); if (!el || !RV || !RV.length) return;
    // a phone slides them sideways, one card at a time; a wider screen keeps the grid
    const slide = matchMedia('(max-width: 700px)').matches;
    el.innerHTML = testimonialsHtml(RV, isEn() ? { title: 'Reviews', sub: 'Trusted by <mark>19,258+</mark> students', slide } : { title: 'রিভিউ', sub: '<mark>১৯,২৫৮+</mark> শিক্ষার্থীর আস্থা', slide });
    wireTestimonials(el);
  }
  store().then((S) => featured(S)).then((all) => { const l = VIDEOS_UP ? all : all.filter((x) => !/ভিডিও|video/i.test(x.t)); RV = l.length > 1 ? [l[1], l[0], ...l.slice(2)] : l; fillRv(); }).catch(() => {});
  function flashTick() {
    clearInterval(window.__hmFlashT);
    const el = $('#hmoFlash'); const end = el ? +el.dataset.end : 0; if (!end) return;
    const two = (n) => (isEn() ? String(n).padStart(2, '0') : toBn(String(n).padStart(2, '0')));
    const step = () => {
      const box = document.getElementById('hmoFlash');
      if (!box) { clearInterval(window.__hmFlashT); return; }
      const left = end - Date.now();
      if (left <= 0) { clearInterval(window.__hmFlashT); const ck = box.querySelector('.hmg-ck'); if (ck) ck.remove(); const n = box.querySelector('[data-best]'); if (n) n.textContent = n.dataset.best; return; }
      const sec = Math.floor(left / 1000);
      const val = { d: Math.floor(sec / 86400), h: Math.floor(sec / 3600) % 24, m: Math.floor(sec / 60) % 60, s: sec % 60 };
      for (const k of Object.keys(val)) { const b = box.querySelector(`[data-u="${k}"]`); if (b) b.textContent = two(val[k]); }
    };
    step();
    window.__hmFlashT = setInterval(step, 1000);
  }
  if (X.staff) editBar();
  // the owner sees when the sale ends, and can start a fresh 2 days or stop it
  function flashCtl() {
    const end = flashEnd(); const on = end > Date.now();
    const when = on ? new Date(end).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
    const auto = on && flashAuto();
    return `<span class="hmo-edfs">⚡ ${on ? `সেল শেষ: ${when}${auto ? ' · প্রতিদিন সকাল ৭টায় ১ দিন বাড়ছে' : ' · আর বাড়বে না'}` : 'ফ্ল্যাশ সেল বন্ধ'}</span>${auto ? '<button type="button" class="btn small ghost" id="edFlashStop">আর দিন বাড়বে না</button>' : ''}${on ? '' : '<button type="button" class="btn small ghost" id="edFlash">নতুন ৩ দিনের সেল</button>'}${on ? '<button type="button" class="btn small ghost" id="edFlashOff">এখনই বন্ধ</button>' : ''}`;
  }
  function editBar() {
    let bar = document.getElementById('hmoEd');
    if (!bar) { bar = document.createElement('div'); bar.id = 'hmoEd'; bar.className = 'hmo-edbar'; document.body.appendChild(bar); }
    const n = Object.keys(draft).length;
    bar.innerHTML = editing
      ? `<span>${ic('edit')} লেখায় চাপো, বদলাও${n ? ` · ${toBn(n)}টি বদল` : ''}</span><button type="button" class="btn small" id="edSave" ${n ? '' : 'disabled'}>সেভ করো</button><button type="button" class="btn small ghost" id="edStop">শেষ</button><button type="button" class="linkbtn small" id="edReset">সব আগের লেখায়</button>`
      : `<button type="button" class="btn small" id="edGo">${ic('edit')} লেখা এডিট</button>${flashCtl()}`;
    const fsave = async (val, msg) => {
      try { const hm = { ...TX, ...val }; await X.S.setOne('config', 'offerText', { hm, updatedAt: Date.now() }, true); TX = hm; toast(msg, 'ok'); editBar(); draw(); } catch (e) { toast(e.message, 'bad'); }
    };
    if ($('#edFlash', bar)) $('#edFlash', bar).onclick = () => fsave({ __flash: String(Date.now() + FLASH_LEN), __flashAuto: '1' }, 'নতুন ৩ দিনের ফ্ল্যাশ সেল চালু — প্রতিদিন সকাল ৭টায় ১ দিন বাড়বে');
    if ($('#edFlashStop', bar)) $('#edFlashStop', bar).onclick = () => { if (confirm('আর দিন বাড়বে না — সেল এখনকার শেষ সময়েই শেষ হবে। নিশ্চিত?')) fsave({ __flash: String(flashEnd()), __flashAuto: '0' }, 'দিন বাড়ানো বন্ধ — সেল নির্ধারিত সময়ে শেষ হবে'); };
    if ($('#edFlashOff', bar)) $('#edFlashOff', bar).onclick = () => { if (confirm('ফ্ল্যাশ সেল এখনই বন্ধ হবে। নিশ্চিত?')) fsave({ __flash: '0' }, 'ফ্ল্যাশ সেল বন্ধ'); };
    const go = (on) => { editing = on; document.body.classList.toggle('hmo-editing', on); editBar(); };
    if ($('#edGo', bar)) $('#edGo', bar).onclick = () => { if (isEn()) return toast('বাংলা ভাষায় এডিট করো (EN বোতাম বন্ধ করে)', 'bad'); go(true); };
    if ($('#edStop', bar)) $('#edStop', bar).onclick = () => { if (Object.keys(draft).length && !confirm('সেভ না করা বদল বাদ যাবে। শেষ করবে?')) return; draft = {}; go(false); draw(); };
    if ($('#edSave', bar)) $('#edSave', bar).onclick = once($('#edSave', bar), async () => {
      const hm = { ...TX, ...draft };
      for (const k of Object.keys(hm)) if (hm[k] == null) delete hm[k];
      try { await X.S.setOne('config', 'offerText', { hm, updatedAt: Date.now() }, true); TX = hm; draft = {}; toast('সেভ হয়েছে — সবাই নতুন লেখা দেখবে', 'ok'); editBar(); draw(); } catch (e) { toast(`সেভ হয়নি: ${e.message}`, 'bad'); }
    });
    if ($('#edReset', bar)) $('#edReset', bar).onclick = async () => {
      if (!confirm('পাতার সব লেখা আগের (মূল) লেখায় ফিরবে। নিশ্চিত?')) return;
      try { await X.S.setOne('config', 'offerText', { hm: {}, updatedAt: Date.now() }, true); TX = {}; draft = {}; toast('আগের লেখায় ফেরানো হয়েছে', 'ok'); editBar(); draw(); } catch (e) { toast(e.message, 'bad'); }
    };
  }
  // while editing, a tap on a marked text opens it (and does not choose an option)
  X.root.addEventListener('click', (e) => {
    if (!editing) return;
    const el = e.target.closest('[data-ed]'); if (!el) return;
    e.preventDefault(); e.stopPropagation();
    const k = el.dataset.ed;
    const md = modal(`<h2>লেখা বদলাও</h2><p class="small muted">মোটা: &lt;b&gt;…&lt;/b&gt; · হাইলাইট: &lt;mark&gt;…&lt;/mark&gt; · নতুন লাইন: &lt;br&gt;</p>
      <textarea id="edTx" rows="5" class="ed-tx">${esc(el.innerHTML.replace(/<mark class="hmo-pp">([\s\S]*?)<\/mark>/g, '$1'))}</textarea>
      <div class="row-end" style="gap:8px;margin-top:10px">${TX[k] != null || draft[k] != null ? '<button type="button" class="btn ghost small" id="edOrig">মূল লেখায় ফেরাও</button>' : ''}<button type="button" class="btn" id="edOk">রাখো</button></div>`, { locked: true });
    $('#edOk', md.el).onclick = () => { draft[k] = clean($('#edTx', md.el).value); md.close(); editBar(); draw(); };
    if ($('#edOrig', md.el)) $('#edOrig', md.el).onclick = () => { draft[k] = null; md.close(); editBar(); draw(); };
  }, true);
  window.addEventListener('hashchange', () => { const b = document.getElementById('hmoEd'); if (b && !location.hash.startsWith('#/hm')) { b.remove(); document.body.classList.remove('hmo-editing'); editing = false; } }, { once: true });
  draw();
  live.then((d) => {
    const same = JSON.stringify(d.prods.map((x) => [x.id, x.price, x.mrp, x.cover, x.previewCount, x.includes])) === JSON.stringify(snap.prods.map((x) => [x.id, x.price, x.mrp, x.cover, x.previewCount, x.includes])) && canon(d.tx) === canon(snap.tx || {});
    try { localStorage.setItem('hm_snap', JSON.stringify({ at: Date.now(), prods: d.prods.map(({ highlights, ...x }) => x), tx: d.tx })); } catch { /* full */ }
    if (!same && !editing && X.root.querySelector('.hmo')) { use(d); draw(); }
  }).catch(() => { /* the copy stays */ });
  pixel.viewProduct({ id: 'hm-offer', title: 'HM Combined Book offer', price: 2499 });
}

// ---------- the 7-day easy return rules of the Combined Book and its courses (#/hm-return) ----------
const RET = [
  ['কবে ফেরত দেওয়া যাবে', [
    'বই হাতে পাওয়ার <b>৭ দিনের মধ্যে</b> জানাতে হবে।',
    'কোর্সের সাথে উপহারের বই পেলে: বই হাতে পাওয়ার ৭ দিনের মধ্যে জানাতে হবে।',
  ]],
  ['কোর্স পছন্দ না হলে টাকা ফেরত', [
    'বই হাতে পাওয়ার <b>৭ দিনের মধ্যে</b> জানালে কোর্স ফি ফেরত পাবে।',
    'উপহারের বই ফেরত দিলে <b>পুরো কোর্স ফি</b> ফেরত; বই রেখে দিলে বইয়ের দাম (প্রতিটা ৳৭৯৯) কেটে বাকি টাকা।',
    'টাকা ফেরতের পর কোর্স আর প্র্যাকটিস সাবস্ক্রিপশন বন্ধ হয়ে যাবে।',
  ]],
  ['বইয়ের অবস্থা কেমন থাকতে হবে', [
    'বইয়ের ভেতরে কোনো <b>দাগ দেওয়া যাবে না</b> — কলম, পেন্সিল বা হাইলাইটার, কিছুই না।',
    'কোনো <b>পাতা ছেঁড়া যাবে না</b>, ভাঁজ বা কাটা থাকবে না।',
    'বইয়ের <b>কোনো রকম ক্ষতি করা যাবে না</b> — ভেজা, ময়লা বা মলাট নষ্ট হলে ফেরত নেওয়া হবে না।',
    'সেট কিনলে সেটের সব বই একসাথে ফেরত দিতে হবে।',
  ]],
  ['কীভাবে ফেরত দেবে', [
    'আগে ফোন বা WhatsApp-এ (০১৯৪০৩৯৭৭০৩) অর্ডার নম্বর দিয়ে জানাবে।',
    'বই বা কোর্সের <b>কী পছন্দ হয়নি</b>, সেটা একটা কাগজে লিখে বইয়ের সাথে দেবে।',
    'বই <b>ডগরমুড়া, সাভার, ঢাকা</b>-য় আমাদের ঠিকানায় হোম ডেলিভারি করে পাঠাতে হবে: ১৫, মোস্তফা মিয়া প্লাজা, ২৭ চাপাইন রোড, ডগরমুড়া (শাহবাগ ৩ রাস্তার মোড়), সাভার, ঢাকা ১৩৪৩। পাঠানোর খরচ ক্রেতার।',
  ]],
  ['কত টাকা, কবে ফেরত পাবে', [
    'বই আমাদের হাতে পৌঁছে ঠিক অবস্থায় পেলে দামের <b>প্রায় ৭০%</b> টাকা ফেরত পাবে। ডেলিভারি চার্জ ফেরত হয় না।',
    'বই হাতে পাওয়ার <b>৪৮ ঘণ্টার মধ্যে</b> টাকা পৌঁছে যাবে — বিকাশ, নগদ বা রকেটে (অনলাইনে দিলে যে মাধ্যমে দিয়েছিলে, সেখানে)।',
    'কোর্স ফেরত দিলে কোর্সের অ্যাক্সেস বন্ধ হয়ে যাবে; উপহারের বই রেখে দিলে জানানোর ৪৮ ঘণ্টার মধ্যে টাকা ফেরত।',
  ]],
  ['আরও কিছু নিয়ম', [
    'ভুল বই, ছাপার ভুল বা ছেঁড়া বই এলে বই হাতে পাওয়ার ৩ দিনের মধ্যে ছবিসহ জানালে <b>বিনা খরচে বদলে দেওয়া হবে</b> — এটা ওপরের ৭০% নিয়মের বাইরে।',
    'কম্বো বা সেটের একটা অংশ ফেরত দিলে, কম্বোর ছাড় বাদ দিয়ে শুধু ওই অংশের দামের হিসাবে টাকা ফেরত হবে।',
    'একটা অর্ডার একবারই ফেরত দেওয়া যাবে।',
    'বইয়ের সাথে পাওয়া গিফট কোড ফেরত দিলে ওই কোডের সুবিধা বন্ধ হয়ে যাবে।',
  ]],
];

const RET_EN = [
  ['When you can return', ['Tell us within <b>7 days</b> of getting the books.', 'Course with gift books: tell us within 7 days of getting the books.']],
  ['Course not for you? Money back', ['Tell us within <b>7 days</b> of getting the books and you get the course fee back.', 'Return the gift books for the <b>full course fee</b>; keep them and the books\' price (৳799 each) is taken off.', 'After the refund the course and the practice subscription are closed.']],
  ['What the books must be like', ['<b>No marks</b> inside the books — no pen, pencil or highlighter.', '<b>No torn pages</b>, no folds or cuts.', '<b>No damage of any kind</b> — wet, dirty or broken covers are not taken back.', 'A set is returned as a whole set.']],
  ['How to return', ['First call or WhatsApp us (01940397703) with your order number.', 'Write on a sheet <b>what you did not like</b> about the book or the course, and send it with the books.', 'Send the books by home delivery to our address in <b>Dogormura, Savar, Dhaka</b>: 15, Mostafa Mia Plaza, 27 Chapain Road, Dogormura (Shahbag 3-road crossing), Savar, Dhaka 1343. The sender pays the delivery.']],
  ['How much, and when', ['When the books reach us in good shape you get <b>about 70%</b> of the price back. The delivery charge is not returned.', 'The money reaches you <b>within 48 hours</b> of the books reaching us — by bKash, Nagad or Rocket (or the way you paid online).', 'A returned course is closed; if you keep the gift books, the money comes within 48 hours of telling us.']],
  ['A few more rules', ['A wrong, misprinted or torn copy reported with a photo within 3 days is <b>replaced free</b> — outside the 70% rule.', 'Returning part of a combo or set: the money is worked out on that part\'s own price, without the combo discount.', 'An order can be returned once.', 'A gift code that came with the book stops working when the book is returned.']],
];

export function renderHmReturn() {
  const X = C();
  X.setTop('ফেরতের নিয়ম', true);
  const en = isEn();
  X.root.innerHTML = `<div class="hmr">
    <div class="hmr-hd" data-notr><span class="hmo-ret-ic">${ic('shield')}</span><div><h1>${en ? '7-day easy return' : '৭ দিনের ইজি রিটার্ন'}</h1><p>${en ? 'For the Higher Math Combined Book and its video course. Did not like it? Return it — just keep to these few rules.' : 'উচ্চতর গণিত কম্বাইন্ড বুক আর এর ভিডিও কোর্সের জন্য। পছন্দ না হলে ফেরত দিতে পারবে — শুধু এই কয়টা নিয়ম মানতে হবে।'}</p></div></div>
    ${(en ? RET_EN : RET).map(([h, list], i) => `<section class="card hmr-sec" data-notr><h2><i>${en ? i + 1 : toBn(i + 1)}</i> ${h}</h2><ul>${list.map((x) => `<li>${x}</li>`).join('')}</ul></section>`).join('')}
    <div class="card hmr-call"><b>প্রয়োজনে যোগাযোগ</b><span>ফোন ও WhatsApp: <a href="tel:01940397703">০১৯৪০৩৯৭৭০৩</a></span>
      <div class="hmr-btns"><a class="btn" href="https://wa.me/8801940397703?text=${encodeURIComponent('আসসালামু আলাইকুম, কম্বাইন্ড বুক ফেরতের বিষয়ে জানতে চাই।')}" target="_blank" rel="noopener">WhatsApp-এ লেখো</a><a class="btn ghost" href="#/hm">অফার পাতায় ফেরো</a></div></div>
    <p class="small muted hmr-foot">বাকি সব পণ্যের জন্য সাইটের <a href="#/page/refund">রিটার্ন ও রিফান্ড পলিসি</a> প্রযোজ্য।</p>
  </div>`;
}


// the offer's choice pieces, for the admin's order editor (the same cards as on this page)
export const HM_PICK = { BOOK, ALL_SET, MAINS, COURSE, WITH, PICK, nVids, vid };
