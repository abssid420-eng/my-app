// Higher Math Combined Book offer page (#/hm): the 8 books (1st/2nd paper, main + solution, Bangla/English
// Version) and the two book-explaining video courses, ordered from this one page (cash on delivery).
// The cheapest way to the student's choice is worked out here; every line is a real product whose price
// the database checks, so a changed page cannot order cheaper.
import { $, $$, esc, toBn, toast, ic, icon, once, smallImg, onlineBonus, modal } from './ui.js'; // eslint-disable-line
import { isEn, followVersion } from './i18n.js';
import { agreeHtml, agreed, bindAgree } from './agree.js';
import { normalizePhone } from './phone.js';
import { getCtx as shopCtx } from './shop-ctx.js';
import { feeFor } from './coupon.js';
// the order code (and the shop it needs) comes after the page shows, so the ad's visitor sees the offer first
const BS = () => import('./bookshop.js');
import { watchLead, LEAD_NOTE } from './leads.js';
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
export const isGift = (id) => /^gift-/.test(id);

const VER = { bv: 'বাংলা ভার্সন', ev: 'English Version' };
// "Why a combined book?" and the author's word, taken from page 2 of the books themselves (Bangla and English Version)
const WHY = {
  bv: {
    h: 'কেন কম্বাইন্ড বুক?',
    p: '',
    pts: [['জরুরি অঙ্ক আগে', '৩ বা তার বেশি বইয়ে থাকা অঙ্ক মূল অংশে, বাকিগুলো আলাদা অংশে।'],
      ['টাইপ ধরে সাজানো', 'এক টাইপ শেষ মানে ওই ধরনের সব অঙ্ক শেষ।'], ['বোর্ড ও ভর্তি প্রশ্ন', 'কোন অঙ্ক কোন বোর্ডে এসেছে, পাশেই লেখা; ভর্তি প্রশ্ন আলাদা অংশে।'],
      ['সহজ থিওরি', 'সেরা ব্যাখ্যাগুলো মিলিয়ে লেখা, শিক্ষক ছাড়াও বোঝা যায়।'], ['আর কোনো বই কিনতে হবে না', 'জনপ্রিয় ৬ বইয়ের সব অঙ্ক তো আছেই, সাথে ২০২৫ ও ২০২৬ সালের বোর্ড প্রশ্ন — উচ্চতর গণিতে তোমার পুরো প্রস্তুতি এক বইয়ে।']],
    sol: ['সমাধান বই', 'মূল বইয়ের প্রতিটি অঙ্কের পূর্ণ সমাধান, বোর্ড ও ভর্তি প্রশ্নসহ। ধাপে ধাপে, পরীক্ষার খাতার নিয়মে লেখা, যেন পুরো নম্বর পাও।'],
    stats: [['২০', 'অধ্যায়'], ['৬৩', 'অনুশীলনী'], ['১৯,২৫৮+', 'শিক্ষার্থীর আস্থা']],
    ah: 'লেখকের কথা',
    a: 'আট বছর ধরে ক্লাস নিতে গিয়ে একটা জিনিস বারবার দেখেছি। কেউ এক বই শেষ করে ভাবে প্রস্তুতি শেষ, তারপর পরীক্ষায় আসে অন্য বইয়ের অঙ্ক। আবার কেউ কয়েকটা বই একসাথে পড়ে, একই অঙ্ক তিন-চারবার করে ক্লান্ত হয়ে যায়। এই দুই সমস্যা মাথায় রেখেই বইটি লিখেছি। ছয় বইয়ের প্রতিটি অঙ্ক নিজে মিলিয়ে দেখেছি, কোনটা কোথায় বসবে ঠিক করেছি, আর থিওরি লিখেছি ঠিক যেভাবে ক্লাসে বুঝিয়ে বলি। দুই বছরের একাডেমিক পড়া আর ভর্তি পরীক্ষার পুরো প্রস্তুতির জন্য গণিতে এই একটি বই-ই যথেষ্ট।',
    name: 'ইঞ্জিনিয়ার আবু বকর সিদ্দিক', role: 'WPE, BUTEX · প্রতিষ্ঠাতা, অরবিট একাডেমি',
    bio: 'কাজ করেছেন উদ্ভাস, মেসন একাডেমি, স্যুট এডু ও Axion Math Academy-র সাথে।',
    aw: ['Best Math Teacher Award 2025 · Axion Math Academy (সারা বাংলাদেশ)', 'Best Math Olympiad Mentor 2026 · Savar Science Society'],
    demo: 'বইয়ের ভেতরটা পড়ে দেখুন', demoSub: '৪টি বইয়েরই প্রথম অধ্যায় পুরোটা',
  },
  ev: {
    h: 'Why a Combined Book?',
    p: '',
    pts: [['What matters first', 'Questions in 3+ books form the main part; the rest have their own section.'],
      ['Sorted by type', 'Finish a type and you have done every sum of that kind.'], ['Board & admission', 'The boards where a sum came, written beside it; admission questions in a separate part.'],
      ['Theory made easy', 'The clearest explanations put together, easy without a tutor.'], ['No other book needed', 'Every sum of the six popular books, plus the 2025 and 2026 board questions: your whole Higher Math preparation in one book.']],
    sol: ['Solution Book', 'Full solutions to every question of the main book, board and admission ones included. Step by step, written the way that earns full marks.'],
    stats: [['20', 'chapters'], ['63', 'exercises'], ['19,258+', 'students trust us']],
    ah: "From the Author's Desk",
    a: 'In eight years of teaching I have seen the same thing again and again. A student finishes one book and thinks the preparation is done, then a sum from another book comes in the exam. Others read several books together and get tired of doing the same sum three or four times. I wrote this book with both problems in mind. I checked every question of the six books myself, decided where each belongs, and wrote the theory the way I explain it in class. For two years of academic study and admission preparation, this one math book is all you need.',
    name: 'Engineer Abu Bakar Siddique', role: 'WPE, BUTEX · Founder, Orbit Academy',
    bio: 'Has worked with Udvash, Meson Academy, Suite Edu and Axion Math Academy.',
    aw: ['Best Math Teacher Award 2025 · Axion Math Academy (all Bangladesh)', 'Best Math Olympiad Mentor 2026 · Savar Science Society'],
    demo: 'Read inside the books', demoSub: 'The whole first chapter of all 4 books',
  },
};
const SIX = { bv: ['রূপন্তি', 'কেতাব', 'এস ইউ আহমেদ', 'সিসটেক', 'অক্ষরপত্র', 'লেকচার'], ev: ['Ruponti', 'Ketab', 'S U Ahmed', 'Systech', 'Akkhar Patra', 'Lecture'] }; // short names on the spines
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

// "২০ · ৬৩ · ১৯,২৫৮+": counted up from 0 the first time they are seen (once per visit)
let counted = false;
let revealed = false; // texts rise in once per visit, not again when the page is drawn a second time
function countUp() {
  const els = [...document.querySelectorAll('.hmo-stats b')];
  if (!els.length || editing || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (counted) return;
  const BN = '০১২৩৪৫৬৭৮৯';
  const toN = (t) => Number(t.replace(/[০-৯]/g, (d) => BN.indexOf(d)).replace(/[^0-9]/g, '')) || 0;
  const items = els.map((b) => { const leaf = b.querySelector('[data-ed]') || b; const full = leaf.textContent; return { leaf, full, n: toN(full), bn: /[০-৯]/.test(full), comma: full.includes(','), plus: full.trim().endsWith('+') }; }).filter((x) => x.n > 0);
  const fmt = (x, v) => { let t = x.comma ? v.toLocaleString('en-US') : String(v); if (x.bn) t = t.replace(/\d/g, (d) => BN[d]); return t + (x.plus ? '+' : ''); };
  items.forEach((x) => { x.leaf.textContent = fmt(x, 0); });
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect(); counted = true;
    const t0 = performance.now(), D = 1400;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
      items.forEach((x) => { if (x.leaf.isConnected) x.leaf.textContent = fmt(x, Math.round(x.n * e)); });
      if (k < 1) requestAnimationFrame(step); else items.forEach((x) => { if (x.leaf.isConnected) x.leaf.textContent = x.full; });
    };
    requestAnimationFrame(step);
  }, { threshold: .6 });
  io.observe(els[0].closest('.hmo-stats'));
}
const RV = '.hmo-step > h2, .hmo-ver, .hmo-tabs, .hmo-sec > h3, .hmo-sec > .hmo-opt, .hmo-ad-tab, .hmo-why > h2, .hmo-six-hd, .hmo-six-key, .hmo-six-row, .hmo-six figcaption, .hmo-why-pts > li, .hmo-sol2, .hmo-crs, .hmo-stats, .hmo-author, .hmo-ret, .hmo-form';
function reveal(root) {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const els = [...root.querySelectorAll(RV)];
  const io = new IntersectionObserver((es) => {
    es.filter((e) => e.isIntersecting).forEach((e, k) => { e.target.style.transitionDelay = `${Math.min(k, 6) * 70}ms`; e.target.classList.add('in'); io.unobserve(e.target); });
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach((el) => { el.classList.add('rv'); io.observe(el); });
}
// the page's own fonts (Baloo Da 2 for headings and prices, Hind Siliguri for text)
function hmFonts() {
  if (document.getElementById('hmFonts')) return;
  const l = document.createElement('link'); l.id = 'hmFonts'; l.rel = 'stylesheet';
  // English pages: Plus Jakarta Sans for headings and prices, Inter for text
  l.href = isEn() ? 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700;800&family=Inter:wght@400;500;600;700&family=Lora:ital,wght@0,500;1,500&display=swap'
    : 'https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@600;700;800&family=Hind+Siliguri:wght@400;500;600;700&family=Tiro+Bangla:ital@0;1&display=swap';
  document.head.appendChild(l);
}

export async function renderHmOffer() {
  hmFonts();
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

  // flash sale: a live countdown, the best deal of the page with its saving, and a button that picks it
  function flashHtml() {
    const end = flashEnd();
    if (!end || end <= Date.now()) return '';
    const v = st.ver;
    const now = price(vid(ALL_SET, v)) + price(WITH.both), was = mrpOf(vid(ALL_SET, v)) + price(COURSE.both);
    const en = isEn();
    const u = en ? ['days', 'hrs', 'min', 'sec'] : ['দিন', 'ঘণ্টা', 'মিনিট', 'সেকেন্ড'];
    return `<section class="hmo-flash" id="hmoFlash" data-end="${end}">
      <div class="hf-hd"><span class="hf-bolt" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M14 2 4 14h7l-1 8 10-12h-7z"/></svg></span>
        <span class="hf-tt"><b>${en ? 'Flash Sale' : 'ফ্ল্যাশ সেল'}</b><small>${en ? 'Limited-time offer · ends in' : 'সীমিত সময়ের অফার · শেষ হতে বাকি'}</small></span></div>
      <div class="hf-clock" role="timer">${['d', 'h', 'm', 's'].map((k, i) => `<span><b data-u="${k}">00</b><i>${u[i]}</i></span>`).join('')}</div>
      <div class="hf-left"><i id="hfBar"></i></div>
      <div class="hf-deal"><span>${en ? '4 books + video course for both papers' : '৪টি বই + দুই পত্রের ভিডিও কোর্স'}</span>
        <span class="hf-pr"><b>${tk(now)}</b>${was > now ? `<s>${tk(was)}</s><em>${off(now, was)}% ${en ? 'off' : 'কম'}</em>` : ''}</span></div>
      <button type="button" class="hf-go" id="hfGo">${en ? 'Grab the offer' : 'অফারটা নাও'} ${ic('next')}</button>
    </section>`;
  }
  st.f = st.f || {};
  const fv = (k, dflt) => (st.f[k] != null ? st.f[k] : dflt || '');
  let drawn = false;
  const draw = () => {
    save();
    const v = st.ver;
    const lines = linesFor(st).filter((id) => !isGift(id) || P[id]);
    const hasGift = lines.some(isGift);
    const sub = lines.reduce((a, id) => a + price(id), 0);
    const full = lines.reduce((a, id) => a + mrpOf(id), 0);
    const covers = ['hm1', 'hm1-sol', 'hm2', 'hm2-sol'].map((b) => cover(vid(b, v))).filter(Boolean);
    // the words follow the page's language; the page count follows the chosen version (the English books are shorter)
    const W0 = WHY[isEn() ? 'ev' : 'bv'];
    const W = W0;
    const courseCost = (x) => linesFor(x).filter((id) => /^(crs|cpl)-/.test(id)).reduce((a, id) => a + price(id), 0);
    const tabAddon = (rows) => `<div class="hmo-ad hmo-ad-tab"><div class="hmo-ad-h">${ic('play')} সাথে ভিডিও কোর্স <small>বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া</small></div>
      ${rows.map((x) => `<label class="hmo-ad-row ${x.on ? 'on' : ''}"><input type="checkbox" data-tc="${x.k}" ${x.on ? 'checked' : ''}>
        <span class="hmo-ad-t"><b>${x.t}</b><small>${x.s}</small></span>
        <span class="hmo-ad-p"><b>+${tk(x.now)}</b>${x.was > x.now ? `<s>${tk(x.was)}</s><em class="hmo-off">${off(x.now, x.was)}% কম</em>` : ''}</span></label>`).join('')}</div>`;
    const partTab = (p, n) => `<div class="hmo-sec">
        <h3>${n} পত্র — কোনটা নেবে?</h3>
        ${PICK.map(([k, t, s]) => opt(`${p}:${k}`, st[p] === k, t, s, price(vid(BOOK[p][k], v)), k === 'both' ? mrpOf(vid(BOOK[p].both, v)) : 0, k === 'both' ? 'সবচেয়ে জনপ্রিয়' : '', [...(k !== 'sol' ? [['m', `${n} পত্র · মূল বই`]] : []), ...(k !== 'main' ? [['s', `${n} পত্র · সমাধান বই`]] : [])])).join('')}
        ${st[p] !== 'none' ? `<button type="button" class="linkbtn small" data-clear="${p}">${ic('trash')} ${n} পত্রের বই বাদ দাও</button>` : ''}
      </div>`;
    const INC_MAINS = [['m', '১ম পত্র · মূল বই'], ['m', '২য় পত্র · মূল বই']];
    const INC_ALL = [['m', '১ম পত্র · মূল বই'], ['s', '১ম পত্র · সমাধান বই'], ['m', '২য় পত্র · মূল বই'], ['s', '২য় পত্র · সমাধান বই']];
    const tabs = [['combo', 'কম্বো'], ['p1', '১ম পত্র'], ['p2', '২য় পত্র'], ['course', 'কোর্স']];
    const isAll = st.p1 === 'both' && st.p2 === 'both';
    const isCourse = (id) => /^(crs|cpl)-/.test(id);
    const vids = { p1: nVids('p1'), p2: nVids('p2') };
    const addons = isAll
      ? [{ k: 'both', on: st.c1 && st.c2, t: 'দুই পত্রের ভিডিও কোর্স', s: `${toBn(vids.p1 + vids.p2)}টি ভিডিও · প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া, পরীক্ষাসহ`, now: price(WITH.both), was: price(COURSE.p1) + price(COURSE.p2) }]
      : ['p1', 'p2'].filter((p) => st[p] !== 'none').map((p) => ({ k: p, on: st[p === 'p1' ? 'c1' : 'c2'], t: `${p === 'p1' ? '১ম' : '২য়'} পত্রের ভিডিও কোর্স`, s: `${toBn(vids[p])}টি ভিডিও · প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া, পরীক্ষাসহ`, now: price(WITH[p]), was: price(COURSE[p]) }));
    // a course line is listed once: in the add-on box when it has a row there, else in the order list
    const shownInAddon = new Set(addons.flatMap((x) => (x.k === 'both' ? [WITH.both] : [WITH[x.k], COURSE[x.k]])));
    // the page rises in once; a change of choice redraws it in place, without the entrance again
    X.root.innerHTML = `<div class="hmo ${drawn ? 'still' : ''}">
      <section class="hmo-hero">
        <div class="hmo-copy">
          <span class="hmo-kick">${E('kick', 'HSC উচ্চতর গণিত · ১ম ও ২য় পত্র')}</span>
          <h1>${E('h1', 'উচ্চতর গণিত <mark>কম্বাইন্ড বুক</mark>')}</h1>
          <p>${E('sub', 'মূল বই আর সমাধান বই — সাথে বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া ভিডিও কোর্স। যেটা দরকার সেটাই নাও।')}</p>
          <ul class="hmo-pts"><li>${ic('check')} ${E('pt1', 'ক্যাশ অন ডেলিভারি — বই হাতে পেয়ে টাকা')}</li><li>${ic('check')} ${E('pt2', 'সারাদেশে হোম ডেলিভারি')}</li><li>${ic('check')} ${E('pt3', 'একসাথে নিলে ৭০০ টাকা পর্যন্ত কম')}</li></ul>
        </div>
        <div class="hmo-books" aria-hidden="true">${covers.map((c, i) => `<span class="hmo-cv c${i}" style="background-image:url('${esc(c)}')"></span>`).join('')}</div>
        <button type="button" class="hmo-demo" id="hDemo" aria-label="${W.demo}">
          <span class="hmo-pages" aria-hidden="true">${['t005', 't015', 't020'].map((t, i) => `<i class="pg${i}" style="background-image:url('bookprev/${vid('hm1', v)}/${t}.jpg')"></i>`).join('')}</span>
          <span class="hmo-dt"><em>${isEn() ? 'Free sample' : 'ফ্রি ডেমো'}</em><b>${W.demo}</b><small>${W.demoSub}</small>
            <span class="hmo-dgo">${isEn() ? 'Start reading' : 'পড়া শুরু করুন'} ${ic('next')}</span></span>
        </button>
      </section>
      ${flashHtml()}
      <section class="hmo-step">
        <h2><i>১</i> ${E('st1', 'তোমার ভার্সন বেছে নাও')}</h2>
        <div class="hmo-ver" role="radiogroup">${Object.entries(VER).map(([k, n]) => `<button type="button" role="radio" aria-checked="${st.ver === k}" class="${st.ver === k ? 'on' : ''}" data-ver="${k}">${n}</button>`).join('')}</div>
      </section>

      <section class="hmo-why" data-notr>
        <h2>${E('whyH', W.h)}</h2>
        <figure class="hmo-six" aria-label="${isEn() ? 'Six books in one' : 'ছয়টি বই এক বইয়ে'}">
          <div class="hmo-six-hd"><b>${E('sixH', isEn() ? '6 books <i>=</i> <em>1 book</em>' : '৬টি বই <i>=</i> <em>১টি বই</em>')}</b><small>${E('sixS', isEn() ? 'Reading this one book means reading all six' : 'এই একটি বই পড়া মানেই ছয়টি বই পড়া')}</small></div>
          <div class="hmo-six-key"><span><i class="k-c"></i>${isEn() ? 'Common sums (90%)' : 'কমন অঙ্ক (৯০%)'}</span><span><i class="k-u"></i>${isEn() ? 'Each book\'s own (10%)' : 'প্রতিটা বইয়ের নিজস্ব (১০%)'}</span></div>
          <div class="hmo-six-row">
            <div class="hmo-spines">${SIX[isEn() ? 'ev' : 'bv'].map((n, i) => `<span class="sp s${i}" style="--d:${i * 80}ms"><b>${n}</b><i class="u"></i></span>`).join('')}</div>
            <svg class="hmo-join" viewBox="0 0 100 205" preserveAspectRatio="none" aria-hidden="true">${[15, 50, 85, 120, 155, 190].map((y, i) => `<path class="j${i}" pathLength="1" d="M0 ${y} C 55 ${y}, 45 102.5, 100 102.5"/>`).join('')}</svg>
            <div class="hmo-one"><span class="hmo-one-cv" style="${cover(vid('hm1', v)) ? `background-image:url('${esc(cover(vid('hm1', v)))}')` : ''}"></span>
              <span class="hmo-one-bar" aria-hidden="true"><i class="c"></i>${SIX.bv.map((_, i) => `<i class="u s${i}"></i>`).join('')}</span>
              <b>${isEn() ? '1 book' : '১টি বই'}</b></div>
          </div>
          <figcaption>${E('sixC', isEn()
            ? 'About 90% of the sums in the six books are the same; 10% differ. The Combined Book holds the common sums plus every unique sum of the six books, so solving it means solving all six together. <mark>Whichever book a question comes from, you can solve it.</mark>'
            : '৬টি বইয়ের ৯০% অঙ্ক একই, ১০% আলাদা। কমন অঙ্ক আর ৬ বইয়ের ইউনিক অঙ্ক নিয়ে সাজানো এই কম্বাইন্ড বুক, তাই এটা সমাধান করা মানে ৬টা বই একসাথে সমাধান করা। <mark>প্রশ্ন যে বই থেকেই আসুক, তুমি সমাধান করতে পারবেই।</mark>')}</figcaption>
        </figure>
        ${W.p ? `<p class="hmo-why-p">${W.p}</p>` : ''}
        <ol class="hmo-why-pts">${W.pts.map(([t, s], i) => `<li><i aria-hidden="true">${isEn() ? String(i + 1).padStart(2, '0') : toBn(String(i + 1).padStart(2, '0'))}</i><div><b>${E(`why${i}t`, t)}</b><span>${E(`why${i}s`, s)}</span></div></li>`).join('')}</ol>
        <div class="hmo-sol2"><span class="hmo-sol2-h">${ic('checkCircle')}<b>${E('solT', W.sol[0])}</b></span><p>${E('solS', W.sol[1])}</p></div>
        <div class="hmo-crs">
          <div class="hmo-crs-screen" aria-hidden="true"><span class="hmo-crs-chap">${isEn() ? 'Chapter 1 · Exercise 1.1' : 'অধ্যায় ১ · অনুশীলনী ১.১'}</span><span class="hmo-crs-play">${ic('play')}</span>
            <span class="hmo-crs-board"><i></i><i></i><i></i></span><span class="hmo-crs-bar"><i></i></span></div>
          <div class="hmo-crs-tx"><span class="hmo-crs-k">${ic('play')} ${E('crsK', isEn() ? 'Video course' : 'ভিডিও কোর্স')}</span>
            <h3>${E('crsH', isEn() ? 'Open the book, understand it on video' : 'বই খুলে বসো, ভিডিওতে বুঝে নাও')}</h3>
            <ul class="hmo-crs-pts">
              <li><b>${isEn() ? nVids('p1') + nVids('p2') : `${toBn(nVids('p1') + nVids('p2'))}টি`}</b><span>${isEn() ? `videos: ${nVids('p1')} for the 1st paper, ${nVids('p2')} for the 2nd` : `ভিডিও: ১ম পত্রে ${toBn(nVids('p1'))}, ২য় পত্রে ${toBn(nVids('p2'))}`}</span></li>
              <li><b>${isEn() ? 'Every' : 'প্রতিটা'}</b><span>${isEn() ? 'exercise of the book explained in its own video' : 'অনুশীলনী আলাদা ভিডিওতে বুঝিয়ে দেওয়া'}</span></li>
              <li><b>${isEn() ? 'Tests' : 'পরীক্ষা'}</b><span>${isEn() ? 'a full test after every chapter, 10 Sure A+ model tests per paper' : 'প্রতিটা অধ্যায় শেষে পূর্ণাঙ্গ পরীক্ষা, প্রতি পত্রে ১০টি সিওর A+ মডেল টেস্ট'}</span></li>
              <li><b>${isEn() ? 'Board papers' : 'বোর্ড প্রশ্ন'}</b><span>${isEn() ? '49 board question papers of 2018–2026 per paper, timed, with solutions' : 'প্রতি পত্রে ২০১৮–২০২৬ সালের ৪৯টি বোর্ড প্রশ্নপত্র, সময় ধরে, সমাধানসহ'}</span></li>
              <li><b>${isEn() ? 'Question bank' : 'প্রশ্নব্যাংক'}</b><span>${isEn() ? '5,047 questions: pick a chapter and how many, a fresh set every time' : '৫,০৪৭টি প্রশ্ন — অধ্যায় আর প্রশ্নসংখ্যা বেছে যতবার খুশি পরীক্ষা, প্রতিবার নতুন প্রশ্ন'}</span></li>
            </ul>
            <p class="hmo-crs-p">${isEn() ? 'With a book: one paper ৳899 · both papers with the full set ৳999' : 'বইয়ের সাথে নিলে: এক পত্র ৳৮৯৯ · পুরো সেটের সাথে দুই পত্র ৳৯৯৯'}</p></div>
        </div>
        <div class="hmo-stats">${W.stats.map(([n, t], i) => `<span><b>${E(`stat${i}n`, n)}</b>${E(`stat${i}t`, t)}</span>`).join('')}</div>
        <figure class="hmo-author">
          <blockquote><h3>${E('authH', W.ah)}</h3><p><span class="hmo-q" aria-hidden="true">“</span>${E('authA', W.a)}<span class="hmo-q end" aria-hidden="true">”</span></p></blockquote>
          <figcaption><img src="icons/founder.jpg" alt="" width="64" height="64" loading="lazy"><span><b>${E('authN', W.name)}</b><small>${E('authR', W.role)}</small><small>${E('authB', W.bio)}</small>${W.aw.map((a) => `<em>★ ${a}</em>`).join('')}</span></figcaption>
        </figure>
      </section>
      <section class="hmo-rv" id="hmoRv"></section>

      <section class="hmo-step" id="hmoPick">
        <h2><i>২</i> ${E('st2', 'কী নেবে?')}</h2>
        <div class="hmo-tabs" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" aria-selected="${st.tab === k}" class="${st.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
        ${st.tab === 'combo' ? `<div class="hmo-sec">
          <h3>${E('comboH', 'দুই পত্র একসাথে — সবচেয়ে বেশি সাশ্রয়')}</h3>
          ${opt('combo:mains', st.p1 === 'main' && st.p2 === 'main', 'দুই পত্রের মূল বই', 'শুধু মূল বই — সমাধান বই নেই', price(vid(MAINS, v)), mrpOf(vid(MAINS, v)), '', INC_MAINS)}
          ${opt('combo:books', isAll && !st.c1 && !st.c2, 'দুই পত্রের মূল বই + সমাধান বই', 'মোট ৪টি বই', price(vid(ALL_SET, v)), mrpOf(vid(ALL_SET, v)), '', INC_ALL)}
          ${opt('combo:all', isAll && st.c1 && st.c2, '৪টি বই + দুই পত্রের ভিডিও কোর্স', `সব একসাথে · ${toBn(nVids('p1') + nVids('p2'))}টি ভিডিও`, price(vid(ALL_SET, v)) + price(WITH.both), mrpOf(vid(ALL_SET, v)) + price(COURSE.both), 'সবচেয়ে ভালো', [...INC_ALL, ['v', 'দুই পত্রের ভিডিও কোর্স']])}
        </div>` : ''}
        ${st.tab === 'p1' ? partTab('p1', '১ম') : ''}
        ${st.tab === 'p2' ? partTab('p2', '২য়') : ''}
        ${st.tab === 'course' ? `<div class="hmo-sec">
          <h3>শুধু ভিডিও কোর্স — বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া</h3>
          ${opt('course:p1', st.c1 && !st.c2, '১ম পত্রের কোর্স', `${toBn(nVids('p1'))}টি ভিডিও · ১০টি অধ্যায়${st.p1 === 'none' ? ' · মূল বই + সমাধান বই ফ্রি' : ''}`, st.p1 !== 'none' ? 899 : 2999, st.p1 !== 'none' ? 2999 : 0)}
          ${opt('course:p2', st.c2 && !st.c1, '২য় পত্রের কোর্স', `${toBn(nVids('p2'))}টি ভিডিও · ১০টি অধ্যায়${st.p2 === 'none' ? ' · মূল বই + সমাধান বই ফ্রি' : ''}`, st.p2 !== 'none' ? 899 : 2999, st.p2 !== 'none' ? 2999 : 0)}
          ${opt('course:both', st.c1 && st.c2, 'দুই পত্রের কোর্স', `${toBn(nVids('p1') + nVids('p2'))}টি ভিডিও · ২০টি অধ্যায়${st.p1 === 'none' && st.p2 === 'none' ? ' · ৪টি বই ফ্রি' : ''}`, isAll ? 999 : Math.min(4999, (st.p1 !== 'none' ? 899 : 2999) + (st.p2 !== 'none' ? 899 : 2999)), 5998, 'দুটো একসাথে কম')}
          <p class="hmo-note">${ic('gift')} বইয়ের সাথে নিলে কোর্স অনেক কম: এক পত্রের যেকোনো বইয়ের সাথে ওই পত্রের কোর্স ৳৮৯৯, দুই পত্রের পুরো সেটের সাথে দুই পত্রের কোর্স মাত্র ৳৯৯৯।</p>
          <details class="hmo-outline"><summary>${ic('list')} কোর্সে কী কী ভিডিও থাকবে</summary>
            ${['p1', 'p2'].map((p) => `<h4>${p === 'p1' ? '১ম' : '২য়'} পত্র</h4><ol>${HM_OUTLINE[p].map(([n, ex]) => `<li><b>${esc(n)}</b><span>${ex.map((e) => `অনুশীলনী ${e}`).join(' · ')}</span></li>`).join('')}</ol>`).join('')}
          </details>
        </div>` : ''}
      </section>

      <section class="hmo-step" id="hmoSum">
        <h2><i>৩</i> ${E('st3', 'তোমার অর্ডার')}</h2>
        ${lines.length ? `<div class="card hmo-lines hmo-rcpt">${lines.map((id) => isGift(id) ? `<div class="hmo-gl"><span>${ic('gift')} ${esc(P[id].title)}</span><b><s>${tk(mrpOf(id))}</s> ${isEn() ? 'FREE' : 'ফ্রি'}</b></div>` : `<div><span>${esc(P[id] ? P[id].title : id)}</span><b>${tk(price(id))}</b></div>`).join('')}<div class="hmo-tot hmo-rc" id="hmoTot"></div></div>`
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
          <label class="field"><span>জেলা</span><input id="hd" name="district" autocomplete="address-level2" value="${esc(fv('d', last.district))}"></label>
          <label class="field"><span>পূর্ণ ঠিকানা (বাড়ি, রোড, এলাকা, থানা)</span><textarea id="ha" name="address" autocomplete="street-address" rows="2">${esc(fv('a', last.address))}</textarea></label>
          ${online ? `<div class="hmo-pay" role="radiogroup">
            <label class="${st.pay !== 'advance' ? 'on' : ''}"><input type="radio" name="hpay" value="cod" ${st.pay !== 'advance' ? 'checked' : ''}><span><b>${ic('truck')} ক্যাশ অন ডেলিভারি</b><small><b class="hmo-noadv">১ টাকাও অগ্রিম ছাড়া অর্ডার করো।</b> বই হাতে পেয়ে টাকা দাও; কোর্স খুলবে ডেলিভারির পর।</small></span></label>
            <label class="${st.pay === 'advance' ? 'on' : ''}"><input type="radio" name="hpay" value="advance" ${st.pay === 'advance' ? 'checked' : ''}><span><b>${ic('send')} অনলাইনে আগে পেমেন্ট${cfg.advFreeShip ? ' — ডেলিভারি ফ্রি' : ''}${onlineBonus(cfg) ? ` <em class="hmo-bn">অনলাইন পেমেন্ট বোনাস +${toBn(Number(cfg.onlineBonusPct ?? 2) || 0)}%</em>` : ''}</b><small>বিকাশ · নগদ · রকেট · কার্ড। কোর্স খুলবে সাথে সাথে${onlineBonus(cfg) ? `, আর মোট থেকে ${toBn(Number(cfg.onlineBonusPct ?? 2) || 0)}% কম` : ''}।</small></span></label></div>`
            : `<div class="hmo-cod">${ic('truck')} ক্যাশ অন ডেলিভারি — অর্ডারের পর ফোন করে নিশ্চিত করা হবে, তারপর কুরিয়ার</div>`}
          ${agreeHtml(!(online && st.pay === 'advance'))}
          <button class="btn block big" id="hGo">${ic('check')} অর্ডার কনফার্ম করো</button>
          <p class="small muted hmo-leadnote">${LEAD_NOTE}</p></div>
      </section>
      <div class="hmo-bar two"><button type="button" class="hmo-bb hmo-bar-demo" id="hBarDemo">📖 ${isEn() ? 'See demo' : 'ডেমো দেখুন'}</button><button type="button" class="hmo-bb go" id="hBar"><span>${isEn() ? 'Order now' : 'অর্ডার করুন'}${lines.length ? ` · <b id="hBarT">${tk(sub)}</b>` : ''}</span>${ic('next')}</button></div>
    </div>`;

    const payNow = () => (online && st.pay === 'advance' ? 'advance' : 'cod');
    const bonusPct = Number(cfg.onlineBonusPct ?? 2) || 0;
    const total = () => { const fee = hasGift ? 0 : feeFor(sub, cfg, payNow(), ($('#hd') || {}).value); const offNow = payNow() === 'advance' && bonusPct > 0 ? Math.floor((sub + fee) * bonusPct / 100) : 0; return { fee, off: offNow, total: sub + fee - offNow }; };
    const drawTot = () => {
      const t = total(); if ($('#hBarT')) $('#hBarT').textContent = tk(t.total);
      if ($('#hGo')) $('#hGo').innerHTML = `${ic('check')} ${lines.length ? `অর্ডার কনফার্ম করো · ${tk(t.total)}` : 'অর্ডার কনফার্ম করো'}`;
      if (!lines.length || !$('#hmoTot')) return;
      const saved = full - sub + t.off;
      $('#hmoTot').innerHTML = `<div><span>পণ্যের দাম</span><span>${tk(sub)}</span></div>
        <div><span>ডেলিভারি চার্জ</span><span>${t.fee ? tk(t.fee) : '<b class="hmo-free">ফ্রি</b>'}</span></div>
        ${t.off ? `<div class="hmo-rc-bn"><span>${ic('gift')} অনলাইন পেমেন্ট বোনাস ${toBn(bonusPct)}%</span><span>−${tk(t.off)}</span></div>` : ''}
        <div class="big"><span>${payNow() === 'advance' ? 'মোট — এখন অনলাইনে' : 'মোট — বই হাতে পেয়ে দেবে'}</span><b>${tk(t.total)}</b></div>
        ${saved > 0 ? `<div class="hmo-rc-save">${ic('sparkle')} তুমি মোট ${tk(saved)} বাঁচাচ্ছ${full > sub ? ` <small>(${off(sub + t.fee - t.off, full + t.fee)}% কম)</small>` : ''}</div>` : ''}
        ${online && bonusPct > 0 && !t.off ? `<p class="hmo-rc-hint">${ic('gift')} অনলাইনে পেমেন্ট করলে আরও ${tk(Math.floor((sub + t.fee) * bonusPct / 100))} কম লাগবে</p>` : ''}`;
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
    countUp();
    if (firstDraw && !revealed) { revealed = true; reveal(X.root); try { performance.mark("hm-drawn"); } catch { /* old browser */ } }
    drawTot();
    if ($('#hd')) $('#hd').addEventListener('input', drawTot);

    $$('input[name=hpay]').forEach((r) => r.onchange = () => { st.pay = r.value; save(); const cb = $('.agree-cb'); if (cb) cb.checked = r.value !== 'advance'; $$('.hmo-pay label').forEach((l) => l.classList.toggle('on', l.contains(r))); drawTot(); });
    $$('[data-ver]').forEach((b) => b.onclick = () => { st.ver = b.dataset.ver; save(); an.hit(`hmx_ver_${st.ver}`); if ((st.ver === 'ev') !== isEn()) followVersion(st.ver === 'ev' ? 'en' : 'bn', { chosen: true }); else draw(); });
    $('#hDemo').onclick = () => pickDemo();
    // the order button on the first screen: down to the packages
    $$('[data-tab]').forEach((b) => b.onclick = () => { st.tab = b.dataset.tab; draw(); });
    flashTick();
    fillRv();
    if ($('#hfGo')) $('#hfGo').onclick = () => {
      an.hit('hm_flash_go', { always: true });
      if (st.tab !== 'combo') { st.tab = 'combo'; draw(); }
      const b = $('[data-k="combo:all"]');
      if (b && !b.classList.contains('on')) b.click();
      const t = $('[data-k="combo:all"]'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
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
      if (grp === 'combo' || grp === 'course') ($('.hmo-form') || $('#hmoSum')).scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    $('#hGo').onclick = once($('#hGo'), async () => {
      an.hit('hmx_try', { always: true });
      if (!lines.length) { an.hit('hmx_err_empty', { always: true }); $('#hmoSum').scrollIntoView({ behavior: 'smooth', block: 'start' }); return toast('আগে উপরে থেকে বই, কম্বো বা কোর্স বেছে নাও', 'bad'); }
      if (!agreed(document, toast)) { an.hit('hmx_err_agree', { always: true }); return; }
      if (lines.some((id) => !P[id])) return toast('এই অপশনটা এখনো চালু হয়নি — WhatsApp-এ জানাও', 'bad');
      const f = { name: $('#hn').value.trim(), phone: normalizePhone($('#hp').value), district: $('#hd').value.trim(), address: $('#ha').value.trim() };
      if (!f.phone) { an.hit('hmx_err_phone', { always: true }); return toast('সঠিক মোবাইল নম্বর দাও, যেমন 01712345678', 'bad'); }
      const items = lines.map((id) => ({ id, title: P[id].title, qty: 1, price: P[id].price }));
      const payment = payNow();
      const bs = await BS();
      const done = await bs.placeGuestOrder({ ...f, items, fee: total().fee, payment, ...(payment === 'advance' ? { trx: 'ONLINE', payFrom: 'SSLCommerz' } : {}), src: 'hm-offer' });
      if (!done) { an.hit('hmx_err_save', { always: true }); return; }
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
    el.innerHTML = testimonialsHtml(RV, isEn() ? { title: 'What students and parents say', sub: 'A few words from buyers of the Combined Book and course', slide } : { slide });
    wireTestimonials(el);
  }
  store().then((S) => featured(S)).then((l) => { RV = l; fillRv(); }).catch(() => {});
  function flashTick() {
    clearInterval(window.__hmFlashT);
    const el = $('#hmoFlash'); if (!el) return;
    const end = +el.dataset.end;
    const two = (n) => (isEn() ? String(n).padStart(2, '0') : toBn(String(n).padStart(2, '0')));
    const step = () => {
      const box = document.getElementById('hmoFlash');
      if (!box) { clearInterval(window.__hmFlashT); return; }
      const left = end - Date.now();
      if (left <= 0) { clearInterval(window.__hmFlashT); box.hidden = true; return; }
      const sec = Math.floor(left / 1000);
      const val = { d: Math.floor(sec / 86400), h: Math.floor(sec / 3600) % 24, m: Math.floor(sec / 60) % 60, s: sec % 60 };
      for (const k of Object.keys(val)) { const b = box.querySelector(`[data-u="${k}"]`); if (b) b.textContent = two(val[k]); }
      const bar = box.querySelector('#hfBar'); if (bar) bar.style.width = `${Math.max(3, Math.min(100, (left / FLASH_LEN) * 100))}%`;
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

