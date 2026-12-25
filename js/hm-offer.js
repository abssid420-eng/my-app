// Higher Math Combined Book offer page (#/hm): the 8 books (1st/2nd paper, main + solution, Bangla/English
// Version) and the two book-explaining video courses, ordered from this one page (cash on delivery).
// The cheapest way to the student's choice is worked out here; every line is a real product whose price
// the database checks, so a changed page cannot order cheaper.
import { $, $$, esc, toBn, toast, ic, icon, once, smallImg, onlineBonus, modal } from './ui.js';
import { isEn } from './i18n.js';
import { agreeHtml, agreed, bindAgree } from './agree.js';
import { normalizePhone } from './store.js';
import { shopCtx } from './shop.js';
import { feeFor } from './coupon.js';
import { placeGuestOrder, orderDone, goPay, openReader } from './bookshop.js';
import { watchLead, LEAD_NOTE } from './leads.js';
import * as pixel from './pixel.js';
import * as an from './analytics.js';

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
  return out;
}

const VER = { bv: 'বাংলা ভার্সন', ev: 'English Version' };
// "Why a combined book?" and the author's word, taken from page 2 of the books themselves (Bangla and English Version)
const WHY = {
  bv: {
    h: 'কেন কম্বাইন্ড বুক?',
    p: '',
    pts: [['জরুরি অঙ্ক আগে', '৩ বা তার বেশি বইয়ে থাকা অঙ্ক মূল অংশে, বাকিগুলো আলাদা অংশে।'],
      ['টাইপ ধরে সাজানো', 'এক টাইপ শেষ মানে ওই ধরনের সব অঙ্ক শেষ।'], ['বোর্ড ও ভর্তি প্রশ্ন', 'কোন অঙ্ক কোন বোর্ডে এসেছে, পাশেই লেখা; ভর্তি প্রশ্ন আলাদা অংশে।'],
      ['সহজ থিওরি', 'সেরা ব্যাখ্যাগুলো মিলিয়ে লেখা, শিক্ষক ছাড়াও বোঝা যায়।'], ['যাচাই করা উত্তর', 'প্রতিটি উত্তর আবার কষে মেলানো; শেষে বোর্ড প্রশ্ন ২০২৫ ও ২০২৬।']],
    sol: ['সমাধান বই', 'মূল বইয়ের প্রতিটি অঙ্কের পূর্ণ সমাধান, বোর্ড ও ভর্তি প্রশ্নসহ। অনুশীলনী আর প্রশ্নের নম্বর মূল বইয়ের সাথে হুবহু এক; ধাপে ধাপে, পরীক্ষার খাতার নিয়মে লেখা।'],
    stats: [['২০', 'অধ্যায়'], ['৬৩', 'অনুশীলনী'], ['১০৫৩', 'পৃষ্ঠা (দুই পত্র)']],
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
      ['Theory made easy', 'The clearest explanations put together, easy without a tutor.'], ['Checked answers', 'Every answer worked out again. Board Questions 2025 & 2026 at the end.']],
    sol: ['Solution Book', 'Full solutions to every question of the main book, board and admission ones included. The numbering matches the main book exactly; step by step, written the way that earns full marks.'],
    stats: [['20', 'chapters'], ['63', 'exercises'], ['953', 'pages (both papers)']],
    ah: "From the Author's Desk",
    a: 'In eight years of teaching I have seen the same thing again and again. A student finishes one book and thinks the preparation is done, then a sum from another book comes in the exam. Others read several books together and get tired of doing the same sum three or four times. I wrote this book with both problems in mind. I checked every question of the six books myself, decided where each belongs, and wrote the theory the way I explain it in class. For two years of academic study and admission preparation, this one math book is all you need.',
    name: 'Engineer Abu Bakar Siddique', role: 'WPE, BUTEX · Founder, Orbit Academy',
    bio: 'Has worked with Udvash, Meson Academy, Suite Edu and Axion Math Academy.',
    aw: ['Best Math Teacher Award 2025 · Axion Math Academy (all Bangladesh)', 'Best Math Olympiad Mentor 2026 · Savar Science Society'],
    demo: 'Read inside the books', demoSub: 'The whole first chapter of all 4 books',
  },
};
const SIX = { bv: ['রূপন্তি', 'কেতাব', 'এস ইউ আহমেদ', 'সিসটেক', 'অক্ষরপত্র', 'লেকচার'], ev: ['Ruponti', 'Ketab', 'S U Ahmed', 'Systech', 'Akkhar Patra', 'Lecture'] }; // short names on the spines
const DEMO_BOOKS = [['hm1', '১ম পত্র — মূল বই', '1st Paper — Main Book'], ['hm1-sol', '১ম পত্র — সমাধান বই', '1st Paper — Solution Book'],
  ['hm2', '২য় পত্র — মূল বই', '2nd Paper — Main Book'], ['hm2-sol', '২য় পত্র — সমাধান বই', '2nd Paper — Solution Book']];

const PICK = [['main', 'শুধু মূল বই', 'অধ্যায়ের আলোচনা, উদাহরণ, অনুশীলনী আর বোর্ড প্রশ্ন'], ['sol', 'শুধু সমাধান বই', 'প্রতিটা অনুশীলনীর পূর্ণ সমাধান'], ['both', 'মূল বই + সমাধান বই', 'দুটো একসাথে — সবচেয়ে কাজের']];

export async function renderHmOffer() {
  const X = C();
  X.setTop('উচ্চতর গণিত কম্বাইন্ড বুক', true);
  X.root.innerHTML = '<div class="spinner"></div>';
  let prods = [];
  try { prods = await X.S.listCached('products', 'published', true); } catch (e) { X.root.innerHTML = `<div class="card">পাতাটা খোলা যায়নি: ${esc(e.message)}</div>`; return; }
  const P = Object.fromEntries(prods.map((p) => [p.id, p]));
  const price = (id) => (P[id] ? P[id].price : 0);
  const mrpOf = (id) => { const p = P[id]; if (!p) return 0; if (p.includes && p.includes.length) return p.includes.reduce((a, x) => a + price(x), 0); return Math.max(p.mrp || 0, p.price || 0); };
  const cover = (id) => (P[id] && (P[id].cover || P[id].image) ? smallImg(P[id].cover || P[id].image) : '');
  const cfg = X.settings || {};
  // paying online first is offered when the shop has it on (the course then opens at once)
  const online = !!(cfg.advOn && cfg.sslOn && X.S.startOrderPay);
  const prof = X.profile || {};
  // Bangla or English Version: the student's own, else the language of the page
  const st = { pay: 'cod', ver: prof.ver === 'en' || document.documentElement.lang === 'en' ? 'ev' : 'bv', tab: 'combo', p1: 'none', p2: 'none', c1: false, c2: false };
  try { Object.assign(st, JSON.parse(sessionStorage.getItem('hm_offer') || '{}')); } catch { /* fresh */ }
  const save = () => sessionStorage.setItem('hm_offer', JSON.stringify(st));
  const last = (() => { try { return JSON.parse(localStorage.getItem('orbit_addr') || '{}'); } catch { return {}; } })();
  an.hit('hm_offer_open', { always: true });

  const off = (now, was) => toBn(Math.round((1 - now / was) * 100));
  const opt = (key, on, title, sub, now, was, badge = '') => `<button type="button" class="hmo-opt ${on ? 'on' : ''}" data-k="${key}" aria-pressed="${on}">
      <span class="hmo-radio" aria-hidden="true"></span>
      <span class="hmo-ot"><b>${title}</b><small>${sub}</small>${badge ? `<em class="hmo-badge">${badge}</em>` : ''}</span>
      <span class="hmo-pr"><b>${tk(now)}</b>${was > now ? `<s>${tk(was)}</s><i>${tk(was - now)} বাঁচে</i><em class="hmo-off">${off(now, was)}% কম</em>` : ''}</span></button>`;

  st.f = st.f || {};
  const fv = (k, dflt) => (st.f[k] != null ? st.f[k] : dflt || '');
  let drawn = false;
  const draw = () => {
    save();
    const v = st.ver;
    const lines = linesFor(st);
    const sub = lines.reduce((a, id) => a + price(id), 0);
    const full = lines.reduce((a, id) => a + mrpOf(id), 0);
    const covers = ['hm1', 'hm1-sol', 'hm2', 'hm2-sol'].map((b) => cover(vid(b, v))).filter(Boolean);
    // the words follow the page's language; the page count follows the chosen version (the English books are shorter)
    const W0 = WHY[isEn() ? 'ev' : 'bv'];
    const W = { ...W0, stats: W0.stats.map((x, i) => (i === 2 ? [isEn() ? (v === 'ev' ? '953' : '1053') : (v === 'ev' ? '৯৫৩' : '১০৫৩'), x[1]] : x)) };
    const courseCost = (x) => linesFor(x).filter((id) => /^(crs|cpl)-/.test(id)).reduce((a, id) => a + price(id), 0);
    const tabAddon = (rows) => `<div class="hmo-ad hmo-ad-tab"><div class="hmo-ad-h">${ic('play')} সাথে ভিডিও কোর্স <small>বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া</small></div>
      ${rows.map((x) => `<label class="hmo-ad-row ${x.on ? 'on' : ''}"><input type="checkbox" data-tc="${x.k}" ${x.on ? 'checked' : ''}>
        <span class="hmo-ad-t"><b>${x.t}</b><small>${x.s}</small></span>
        <span class="hmo-ad-p"><b>+${tk(x.now)}</b>${x.was > x.now ? `<s>${tk(x.was)}</s><em class="hmo-off">${off(x.now, x.was)}% কম</em>` : ''}</span></label>`).join('')}</div>`;
    const partTab = (p, n) => `<div class="hmo-sec">
        <h3>${n} পত্র — কোনটা নেবে?</h3>
        ${PICK.map(([k, t, s]) => opt(`${p}:${k}`, st[p] === k, t, s, price(vid(BOOK[p][k], v)), k === 'both' ? mrpOf(vid(BOOK[p].both, v)) : 0, k === 'both' ? 'সবচেয়ে জনপ্রিয়' : '')).join('')}
        ${st[p] !== 'none' ? `<button type="button" class="linkbtn small" data-clear="${p}">${ic('trash')} ${n} পত্রের বই বাদ দাও</button>` : ''}
        ${tabAddon([
          { k: p, on: st[p === 'p1' ? 'c1' : 'c2'] && !st[p === 'p1' ? 'c2' : 'c1'], t: `${n} পত্রের ভিডিও কোর্স`, s: `${toBn(nVids(p))}টি ভিডিও${st[p] !== 'none' ? ' · এই পত্রের বইয়ের সাথে বিশেষ দাম' : ''}`, now: st[p] !== 'none' ? price(WITH[p]) : price(COURSE[p]), was: price(COURSE[p]) },
          { k: 'both', on: st.c1 && st.c2, t: 'দুই পত্রের ভিডিও কোর্স', s: `${toBn(nVids('p1') + nVids('p2'))}টি ভিডিও · ১ম ও ২য় পত্র`, now: courseCost({ ...st, c1: true, c2: true }), was: price(COURSE.p1) + price(COURSE.p2) }])}
      </div>`;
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
          <span class="hmo-kick">HSC উচ্চতর গণিত · ১ম ও ২য় পত্র</span>
          <h1>উচ্চতর গণিত <mark>কম্বাইন্ড বুক</mark></h1>
          <p>মূল বই আর সমাধান বই — সাথে বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া ভিডিও কোর্স। যেটা দরকার সেটাই নাও।</p>
          <ul class="hmo-pts"><li>${ic('check')} ক্যাশ অন ডেলিভারি — বই হাতে পেয়ে টাকা</li><li>${ic('check')} সারাদেশে হোম ডেলিভারি</li><li>${ic('check')} একসাথে নিলে ৭০০ টাকা পর্যন্ত কম</li></ul>
        </div>
        <div class="hmo-books" aria-hidden="true">${covers.map((c, i) => `<span class="hmo-cv c${i}" style="background-image:url('${esc(c)}')"></span>`).join('')}</div>
        <button type="button" class="hmo-demo" id="hDemo" aria-label="${W.demo}">
          <span class="hmo-pages" aria-hidden="true">${['t005', 't015', 't020'].map((t, i) => `<i class="pg${i}" style="background-image:url('bookprev/${vid('hm1', v)}/${t}.jpg')"></i>`).join('')}</span>
          <span class="hmo-dt"><em>${isEn() ? 'Free sample' : 'ফ্রি ডেমো'}</em><b>${W.demo}</b><small>${W.demoSub}</small>
            <span class="hmo-dgo">${isEn() ? 'Start reading' : 'পড়া শুরু করুন'} ${ic('next')}</span></span>
        </button>
      </section>

      <section class="hmo-step">
        <h2><i>১</i> তোমার ভার্সন বেছে নাও</h2>
        <div class="hmo-ver" role="radiogroup">${Object.entries(VER).map(([k, n]) => `<button type="button" role="radio" aria-checked="${st.ver === k}" class="${st.ver === k ? 'on' : ''}" data-ver="${k}">${n}</button>`).join('')}</div>
      </section>

      <section class="hmo-why" data-notr>
        <h2>${W.h}</h2>
        <figure class="hmo-six" aria-label="${isEn() ? 'Six books in one' : 'ছয়টি বই এক বইয়ে'}">
          <div class="hmo-six-hd"><b>${isEn() ? '1 book <i>=</i> <em>6 books</em>' : '১টি বই <i>=</i> <em>৬টি বই</em>'}</b><small>${isEn() ? 'Reading this one book means reading all six' : 'এই একটি বই পড়া মানেই ছয়টি বই পড়া'}</small></div>
          <div class="hmo-six-key"><span><i class="k-c"></i>${isEn() ? 'Common sums (90%)' : 'কমন অঙ্ক (৯০%)'}</span><span><i class="k-u"></i>${isEn() ? 'Each book\'s own (10%)' : 'প্রতিটা বইয়ের নিজস্ব (১০%)'}</span></div>
          <div class="hmo-six-row">
            <div class="hmo-spines">${SIX[isEn() ? 'ev' : 'bv'].map((n, i) => `<span class="sp s${i}" style="--d:${i * 80}ms"><b>${n}</b><i class="u"></i></span>`).join('')}</div>
            <svg class="hmo-join" viewBox="0 0 60 200" preserveAspectRatio="none" aria-hidden="true"><path d="M2 10 C 34 10, 28 100, 54 100 M2 190 C 34 190, 28 100, 54 100 M2 66 C 22 66, 30 100, 54 100 M2 134 C 22 134, 30 100, 54 100" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" opacity=".9"/></svg>
            <div class="hmo-one"><span class="hmo-one-cv" style="${cover(vid('hm1', v)) ? `background-image:url('${esc(cover(vid('hm1', v)))}')` : ''}"></span>
              <span class="hmo-one-bar" aria-hidden="true"><i class="c"></i>${SIX.bv.map((_, i) => `<i class="u s${i}"></i>`).join('')}</span>
              <b>${isEn() ? '1 book' : '১টি বই'}</b></div>
          </div>
          <figcaption>${isEn()
            ? 'About 90% of the sums in the six books are the same; 10% differ. The Combined Book holds the common sums plus every unique sum of the six books, so solving it means solving all six together. <mark>Whichever book a question comes from, you can solve it.</mark>'
            : '৬টি বইয়ের ৯০% অঙ্ক একই, ১০% আলাদা। কমন অঙ্ক আর ৬ বইয়ের ইউনিক অঙ্ক নিয়ে সাজানো এই কম্বাইন্ড বুক, তাই এটা সমাধান করা মানে ৬টা বই একসাথে সমাধান করা। <mark>প্রশ্ন যে বই থেকেই আসুক, তুমি সমাধান করতে পারবেই।</mark>'}</figcaption>
        </figure>
        ${W.p ? `<p class="hmo-why-p">${W.p}</p>` : ''}
        <ol class="hmo-why-pts">${W.pts.map(([t, s]) => `<li><b>${t}</b><span>${s}</span></li>`).join('')}</ol>
        <p class="hmo-sol"><b>${W.sol[0]}:</b> ${W.sol[1]}</p>
        <div class="hmo-stats">${W.stats.map(([n, t]) => `<span><b>${n}</b>${t}</span>`).join('')}</div>
        <figure class="hmo-author">
          <blockquote><h3>${W.ah}</h3><p><span class="hmo-q" aria-hidden="true">“</span>${W.a}<span class="hmo-q end" aria-hidden="true">”</span></p></blockquote>
          <figcaption><img src="icons/founder.jpg" alt="" width="64" height="64" loading="lazy"><span><b>${W.name}</b><small>${W.role}</small><small>${W.bio}</small>${W.aw.map((a) => `<em>★ ${a}</em>`).join('')}</span></figcaption>
        </figure>
      </section>

      <section class="hmo-step">
        <h2><i>২</i> কী নেবে?</h2>
        <div class="hmo-tabs" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" aria-selected="${st.tab === k}" class="${st.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
        ${st.tab === 'combo' ? `<div class="hmo-sec">
          <h3>দুই পত্র একসাথে — সবচেয়ে বেশি সাশ্রয়</h3>
          ${opt('combo:books', isAll && !st.c1 && !st.c2, 'বই + সমাধান (দুই পত্র)', '৪টি বই: ১ম ও ২য় পত্রের মূল বই আর সমাধান বই', price(vid(ALL_SET, v)), mrpOf(vid(ALL_SET, v)))}
          ${opt('combo:mains', st.p1 === 'main' && st.p2 === 'main', 'শুধু মূল বই (দুই পত্র)', 'সমাধান বই ছাড়া: ১ম ও ২য় পত্রের মূল বই', price(vid(MAINS, v)), mrpOf(vid(MAINS, v)))}
          ${opt('combo:all', isAll && st.c1 && st.c2, 'বই + সমাধান + কোর্স (দুই পত্র)', `৪টি বই আর দুই পত্রের ভিডিও কোর্স (${toBn(nVids('p1') + nVids('p2'))}টি ভিডিও)`, price(vid(ALL_SET, v)) + price(WITH.both), mrpOf(vid(ALL_SET, v)) + price(COURSE.p1) + price(COURSE.p2), 'সবচেয়ে ভালো')}
          ${tabAddon([{ k: 'both', on: st.c1 && st.c2, t: 'দুই পত্রের ভিডিও কোর্স', s: `${toBn(nVids('p1') + nVids('p2'))}টি ভিডিও · প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া, পরীক্ষাসহ`, now: courseCost({ ...st, c1: true, c2: true }), was: price(COURSE.p1) + price(COURSE.p2) }])}
        </div>` : ''}
        ${st.tab === 'p1' ? partTab('p1', '১ম') : ''}
        ${st.tab === 'p2' ? partTab('p2', '২য়') : ''}
        ${st.tab === 'course' ? `<div class="hmo-sec">
          <h3>শুধু ভিডিও কোর্স — বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া</h3>
          ${opt('course:p1', st.c1 && !st.c2, '১ম পত্রের কোর্স', `${toBn(nVids('p1'))}টি ভিডিও · ১০টি অধ্যায়`, st.p1 !== 'none' ? 899 : 2999, st.p1 !== 'none' ? 2999 : 0)}
          ${opt('course:p2', st.c2 && !st.c1, '২য় পত্রের কোর্স', `${toBn(nVids('p2'))}টি ভিডিও · ১০টি অধ্যায়`, st.p2 !== 'none' ? 899 : 2999, st.p2 !== 'none' ? 2999 : 0)}
          ${opt('course:both', st.c1 && st.c2, 'দুই পত্রের কোর্স', `${toBn(nVids('p1') + nVids('p2'))}টি ভিডিও · ২০টি অধ্যায়`, isAll ? 999 : Math.min(4999, (st.p1 !== 'none' ? 899 : 2999) + (st.p2 !== 'none' ? 899 : 2999)), 5998, 'দুটো একসাথে কম')}
          <p class="hmo-note">${ic('gift')} বইয়ের সাথে নিলে কোর্স অনেক কম: এক পত্রের যেকোনো বইয়ের সাথে ওই পত্রের কোর্স ৳৮৯৯, দুই পত্রের পুরো সেটের সাথে দুই পত্রের কোর্স মাত্র ৳৯৯৯।</p>
          <details class="hmo-outline"><summary>${ic('list')} কোর্সে কী কী ভিডিও থাকবে</summary>
            ${['p1', 'p2'].map((p) => `<h4>${p === 'p1' ? '১ম' : '২য়'} পত্র</h4><ol>${HM_OUTLINE[p].map(([n, ex]) => `<li><b>${esc(n)}</b><span>${ex.map((e) => `অনুশীলনী ${e}`).join(' · ')}</span></li>`).join('')}</ol>`).join('')}
          </details>
        </div>` : ''}
      </section>

      <section class="hmo-step" id="hmoSum">
        <h2><i>৩</i> তোমার অর্ডার</h2>
        ${lines.length ? `<div class="card hmo-lines">${lines.filter((id) => !shownInAddon.has(id)).map((id) => `<div><span>${esc(P[id] ? P[id].title : id)}</span><b>${tk(price(id))}</b></div>`).join('')}
          ${addons.length ? `<div class="hmo-ad"><div class="hmo-ad-h">${ic('play')} সাথে ভিডিও কোর্স <small>বই নিলে বিশেষ দাম</small></div>
            ${addons.map((x) => `<label class="hmo-ad-row ${x.on ? 'on' : ''}"><input type="checkbox" data-addon="${x.k}" ${x.on ? 'checked' : ''}>
              <span class="hmo-ad-t"><b>${x.t}</b><small>${x.s}</small></span>
              <span class="hmo-ad-p"><b>+${tk(x.now)}</b><s>${tk(x.was)}</s><em class="hmo-off">${off(x.now, x.was)}% কম</em></span></label>`).join('')}</div>` : ''}
          ${full > sub ? `<div class="hmo-save"><span>মোট সাশ্রয়</span><b>${tk(full - sub)} <small>(${off(sub, full)}% কম)</small></b></div>` : ''}</div>`
          : '<div class="card empty-state">উপরে থেকে বই, কম্বো বা কোর্স বেছে নাও — তারপর নিচে অর্ডার করো।</div>'}
        ${lines.some((id) => id.startsWith('crs-') || id.startsWith('cpl-')) ? `<p class="hmo-note">${ic('sparkle')} কোর্স খুলবে অর্ডারের মোবাইল নম্বরের অ্যাকাউন্টে — অনলাইনে পেমেন্ট করলে সাথে সাথে, ক্যাশ অন ডেলিভারিতে বই পৌঁছানোর পর; খুললেই SMS যাবে। অ্যাকাউন্ট না থাকলে এই নম্বর দিয়ে খুলে নিও, তখনই কোর্স খুলে যাবে।</p>` : ''}
        <div class="card hmo-form">
          <div class="form-row"><label class="field"><span>নাম</span><input id="hn" autocomplete="name" value="${esc(fv('n', last.name || prof.name))}"></label>
          <label class="field"><span>মোবাইল নম্বর</span><input id="hp" type="tel" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc(fv('p', last.phone || prof.phone))}"></label></div>
          <label class="field"><span>জেলা</span><input id="hd" value="${esc(fv('d', last.district))}"></label>
          <label class="field"><span>পূর্ণ ঠিকানা (বাড়ি, রোড, এলাকা, থানা)</span><textarea id="ha" rows="2">${esc(fv('a', last.address))}</textarea></label>
          ${online ? `<div class="hmo-pay" role="radiogroup">
            <label class="${st.pay !== 'advance' ? 'on' : ''}"><input type="radio" name="hpay" value="cod" ${st.pay !== 'advance' ? 'checked' : ''}><span><b>${ic('truck')} ক্যাশ অন ডেলিভারি</b><small>বই হাতে পেয়ে টাকা। কোর্স খুলবে ডেলিভারির পর।</small></span></label>
            <label class="${st.pay === 'advance' ? 'on' : ''}"><input type="radio" name="hpay" value="advance" ${st.pay === 'advance' ? 'checked' : ''}><span><b>${ic('send')} অনলাইনে আগে পেমেন্ট${cfg.advFreeShip ? ' — ডেলিভারি ফ্রি' : ''}${onlineBonus(cfg) ? ` <em class="hmo-bn">অনলাইন পেমেন্ট বোনাস +${toBn(Number(cfg.onlineBonusPct ?? 2) || 0)}%</em>` : ''}</b><small>বিকাশ · নগদ · রকেট · কার্ড। কোর্স খুলবে সাথে সাথে${onlineBonus(cfg) ? `, আর মোট থেকে ${toBn(Number(cfg.onlineBonusPct ?? 2) || 0)}% কম` : ''}।</small></span></label></div>`
            : `<div class="hmo-cod">${ic('truck')} ক্যাশ অন ডেলিভারি — অর্ডারের পর ফোন করে নিশ্চিত করা হবে, তারপর কুরিয়ার</div>`}
          <div class="hmo-tot" id="hmoTot"></div>
          ${agreeHtml()}
          <button class="btn block big" id="hGo">${ic('check')} অর্ডার কনফার্ম করো</button>
          <p class="small muted hmo-leadnote">${LEAD_NOTE}</p></div>
      </section>
      ${lines.length ? `<div class="hmo-bar"><span><small>${toBn(lines.length)}টি আইটেম</small><b>${tk(sub)}</b></span><button type="button" class="btn" id="hBar">অর্ডার করো ${ic('next')}</button></div>` : ''}
    </div>`;

    const payNow = () => (online && st.pay === 'advance' ? 'advance' : 'cod');
    const bonusPct = Number(cfg.onlineBonusPct ?? 2) || 0;
    const total = () => { const fee = feeFor(sub, cfg, payNow(), ($('#hd') || {}).value); const offNow = payNow() === 'advance' && bonusPct > 0 ? Math.floor((sub + fee) * bonusPct / 100) : 0; return { fee, off: offNow, total: sub + fee - offNow }; };
    const drawTot = () => { const t = total(); if ($('#hmoTot')) $('#hmoTot').innerHTML = `<div><span>পণ্য</span><span>${tk(sub)}</span></div><div><span>ডেলিভারি চার্জ</span><span>${t.fee ? tk(t.fee) : 'ফ্রি'}</span></div><div class="big"><span>${payNow() === 'advance' ? 'মোট (এখন অনলাইনে)' : 'মোট (বই হাতে পেয়ে দেবে)'}</span><b>${tk(t.total)}</b></div>${bonusRows(t)}`; };
    // paying online: the 2% that comes back to the wallet, and what the order really costs then
    // the online payment bonus: that much off the price when paying online (nothing to do with the app wallet)
    const bonusRows = (t) => {
      if (!online || !(bonusPct > 0)) return '';
      if (payNow() !== 'advance') return `<div class="hmo-bn-card"><span class="hmo-bn-ic">${ic('gift')}</span><span class="hmo-bn-tx"><b>অনলাইন পেমেন্ট বোনাস</b><small>অনলাইনে পেমেন্ট করলে ${tk(Math.floor((sub + t.fee) * bonusPct / 100))} (${toBn(bonusPct)}%) কম লাগবে</small></span></div>`;
      return `<div class="hmo-bn-card on"><span class="hmo-bn-ic">${ic('gift')}</span><span class="hmo-bn-tx"><b>অনলাইন পেমেন্ট বোনাস ${toBn(bonusPct)}%</b><small>দাম থেকে বাদ দেওয়া হয়েছে</small></span><b class="hmo-bn-amt">−${tk(t.off)}</b></div>`;
    };
    drawn = true;
    drawTot();
    if ($('#hd')) $('#hd').addEventListener('input', drawTot);

    $$('input[name=hpay]').forEach((r) => r.onchange = () => { st.pay = r.value; save(); $$('.hmo-pay label').forEach((l) => l.classList.toggle('on', l.contains(r))); drawTot(); });
    $$('[data-ver]').forEach((b) => b.onclick = () => { st.ver = b.dataset.ver; draw(); });
    $('#hDemo').onclick = () => pickDemo();
    $$('[data-tab]').forEach((b) => b.onclick = () => { st.tab = b.dataset.tab; draw(); });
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
      if (grp === 'combo' || grp === 'course') $('#hmoSum').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    if ($('#hBar')) $('#hBar').onclick = () => ($('.hmo-form') || $('#hmoSum')).scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!$('#hGo')) return;
    const keep = () => { st.f = { n: $('#hn').value, p: $('#hp').value, d: $('#hd').value, a: $('#ha').value }; save(); };
    ['#hn', '#hp', '#hd', '#ha'].forEach((q) => $(q).addEventListener('input', keep));
    // a name and a right number without an order: kept for a call, and the visitor is told to Facebook
    // (InitiateCheckout with the hashed number when advanced matching is on) so an ad can find them again
    watchLead(X.S, $('#hn'), $('#hp'), () => ({ title: lines.map((id) => (P[id] ? P[id].title : id)).join(', ') || 'উচ্চতর গণিত কম্বাইন্ড বুক (কিছু বাছেনি)', value: sub, src: 'hm-offer' }), (d) => {
      pixel.setUser({ phone: d.phone, name: d.name, district: $('#hd').value.trim() });
      if (!window.__hmLeadSent) { window.__hmLeadSent = 1; pixel.checkout(lines.map((id) => ({ id, qty: 1, price: price(id) })), sub); pixel.lead('hm-offer', sub); }
    });
    // a choice changed after the number was typed: the kept entry shows the new choice
    if ($('#hp').value && $('#hn').value && lines.length) $('#hp').dispatchEvent(new Event('blur'));
    bindAgree(document);
    $('#hGo').onclick = once($('#hGo'), async () => {
      if (!lines.length) { $('#hmoSum').scrollIntoView({ behavior: 'smooth', block: 'start' }); return toast('আগে উপরে থেকে বই, কম্বো বা কোর্স বেছে নাও', 'bad'); }
      if (!agreed(document, toast)) return;
      if (lines.some((id) => !P[id])) return toast('এই অপশনটা এখনো চালু হয়নি — WhatsApp-এ জানাও', 'bad');
      const f = { name: $('#hn').value.trim(), phone: normalizePhone($('#hp').value), district: $('#hd').value.trim(), address: $('#ha').value.trim() };
      if (!f.phone) return toast('সঠিক মোবাইল নম্বর দাও, যেমন 01712345678', 'bad');
      const items = lines.map((id) => ({ id, title: P[id].title, qty: 1, price: P[id].price }));
      const payment = payNow();
      const done = await placeGuestOrder({ ...f, items, fee: total().fee, payment, ...(payment === 'advance' ? { trx: 'ONLINE', payFrom: 'SSLCommerz' } : {}), src: 'hm-offer' });
      if (!done) return;
      sessionStorage.removeItem('hm_offer');
      // online: straight to the payment page; the course opens as soon as the payment is confirmed
      if (payment === 'advance' && await goPay('guestOrders', done.id)) return;
      orderDone(done, X.root);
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
        <span><b>${dv === 'ev' ? en : bn}</b><small>${p && p.previewCount ? `${toBn(p.previewCount)} পৃষ্ঠা দেখা যাবে` : 'ডেমো শিগগিরই'}</small></span>${ic('back')}</button>`; }).join('');
      $$('.dm-book', md.el).forEach((x) => x.onclick = () => { const p = P[vid(x.dataset.b, dv)]; md.close(); an.hit('hm_demo', { always: true }); openReader(p); });
    };
    $$('[data-dv]', md.el).forEach((b) => b.onclick = () => { dv = b.dataset.dv; list(); });
    list();
  }
  draw();
  pixel.viewProduct({ id: 'hm-offer', title: 'HM Combined Book offer', price: 2499 });
}
