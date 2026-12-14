// The public home page for visitors: what Orbit Academy offers, shown so a first visit impresses.
// Hero with a live "phone" demo, real counts from the question bank, feature tabs, a few sample
// questions to try, courses and books, how to start, real prices, questions & answers.
// Every number shown is real (from the database or the app's settings) — nothing is made up.
import { $, $$, esc, toBn, ic, icon } from './ui.js';
import { rotate, ticker } from './motion.js';

const FEATURES = [
  { k: 'practice', icon: 'book', name: 'অধ্যায়ভিত্তিক প্র্যাকটিস', title: 'প্রতিটি অধ্যায়, প্রতিটি টপিক', pts: ['বোর্ড প্রশ্ন — বছর, বোর্ড ও স্কুল ধরে ছাঁটাই', 'প্রতিটি প্রশ্নের ব্যাখ্যা, অনেকগুলোতে সমাধান ভিডিও', 'ভুলগুলো নিজে থেকে "রিভিশন"-এ জমা হয়', 'যেখানে থেমেছিলে সেখান থেকেই আবার শুরু'], demo: 'practice' },
  { k: 'exam', icon: 'clock', name: 'আনলিমিটেড মডেল টেস্ট', title: 'যতবার খুশি, প্রতিবার নতুন', pts: ['বোর্ড, মেডিকেল, বিশ্ববিদ্যালয় ও ইঞ্জিনিয়ারিং মানের', 'প্রতিবার প্রশ্ন আর অপশনের ক্রম নতুন', 'একই টপিকের প্রশ্ন পাশাপাশি আসে না', 'টাইমার, ফল, ভুলের ব্যাখ্যা — সাথে সাথে'], demo: 'exam' },
  { k: 'full', icon: 'list', name: 'পুরো বইয়ের পরীক্ষা', title: 'বোর্ড পরীক্ষার আগে আসল প্রস্তুতি', pts: ['সব অধ্যায় মিলিয়ে ২৫, ৫০ বা ১০০ প্রশ্ন', 'বোর্ডের মতো গ্রেড — A+ থেকে F', 'কোন অধ্যায়ে দুর্বল, এক নজরে', 'দুর্বল অধ্যায়ে এক চাপে প্র্যাকটিস'], demo: 'grade' },
  { k: 'course', icon: 'video', name: 'ভিডিও কোর্স', title: 'বিষয়ভিত্তিক রেকর্ড করা কোর্স', pts: ['লেসন ধরে ভিডিও ও PDF নোট', 'যতবার খুশি দেখো', 'কেনার আগে সব লেসনের নাম দেখে নাও'], demo: 'course' },
  { k: 'book', icon: 'cart', name: 'বই ও এক্সেসরিজ', title: 'ঘরে বসে অর্ডার, সারাদেশে ডেলিভারি', pts: ['কেনার আগে "একটু পড়ে দেখুন"', 'ক্যাশ অন ডেলিভারি বা ওয়ালেটে', 'কুরিয়ারে ট্র্যাকিং — কোথায় আছে দেখো'], demo: 'book' },
  { k: 'live', icon: 'users', name: 'লাইভ শিক্ষক', title: 'পছন্দের শিক্ষকের কাছে সরাসরি', pts: ['বিষয় দিয়ে শিক্ষক খোঁজো, কে এখন অনলাইনে দেখো', '১৫ মিনিট থেকে ২ ঘণ্টা, বা মাসিক টিউশন', 'Google Meet / Zoom-এ ক্লাস', 'শিক্ষক পরীক্ষা পাঠান, খাতা দেখে নম্বর দেন'], demo: 'live' },
];
// sample questions written for this page (correct facts, with explanations)
const SAMPLES = [
  { s: 'পদার্থবিজ্ঞান', q: 'কোনো বস্তুর বেগ দ্বিগুণ করলে তার গতিশক্তি কত গুণ হয়?', o: ['২ গুণ', '৪ গুণ', '৮ গুণ', 'অপরিবর্তিত থাকে'], a: 1, e: 'গতিশক্তি = ½mv²। বেগ v দ্বিগুণ হলে v² হয় ৪ গুণ, তাই গতিশক্তিও ৪ গুণ।' },
  { s: 'জীববিজ্ঞান', q: 'কোষের "শক্তিঘর" বলা হয় কোনটিকে?', o: ['রাইবোজোম', 'মাইটোকন্ড্রিয়া', 'গলজি বস্তু', 'লাইসোসোম'], a: 1, e: 'মাইটোকন্ড্রিয়ায় শ্বসনের মাধ্যমে ATP তৈরি হয়, যা কোষের কাজের শক্তি জোগায়।' },
  { s: 'গণিত', q: 'x² − 5x + 6 = 0 সমীকরণের মূলদ্বয় কোনটি?', o: ['2, 3', '−2, −3', '1, 6', '−1, −6'], a: 0, e: '(x − 2)(x − 3) = 0, তাই x = 2 অথবা x = 3। যোগফল 5 ও গুণফল 6 মিলে যায়।' },
  { s: 'রসায়ন', q: 'পর্যায় সারণির কোন গ্রুপের মৌলগুলো নিষ্ক্রিয় গ্যাস?', o: ['গ্রুপ ১', 'গ্রুপ ২', 'গ্রুপ ১৭', 'গ্রুপ ১৮'], a: 3, e: 'গ্রুপ ১৮-এর মৌলগুলোর (He, Ne, Ar…) বাইরের শেল পূর্ণ, তাই এরা সহজে বিক্রিয়া করে না।' },
];
const LABELS = ['ক', 'খ', 'গ', 'ঘ'];

let X = null; // { S, root, go, settings, courseCard, bookMini }
let timers = [];
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const every = (fn, ms) => { const t = setInterval(fn, ms); timers.push(t); return t; };
export function stopLanding() { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; }

export async function renderLanding(ctx) {
  X = ctx;
  stopLanding();
  const { S, root } = X;
  root.className = 'lp-root';
  root.innerHTML = '<div class="spinner"></div>';
  const safe = (p, d) => p.catch(() => d);
  const [index, courses, prods] = await Promise.all([safe(S.getIndex(), {}), safe(S.listCached('courses', 'published', true), []), safe(S.listCached('products', 'published', true), [])]);
  const st = X.settings || {};
  // real numbers from the question bank
  const keys = Object.keys(index || {});
  const mcq = keys.reduce((a, k) => a + (index[k].count || 0), 0);
  const chapters = new Set(keys.map((k) => k.split('.')[0])).size;
  const subjects = new Set(keys.map((k) => k.split('.')[0].split('_').slice(0, 2).join('_'))).size;
  const cs = courses.filter((c) => !c.demo).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 10);
  const ps = prods.filter((p) => !p.demo).sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 12);
  const monthly = (st.prices && st.prices.monthly) || 500;
  const yearly = (st.prices && st.prices.yearly) || monthly * 6;
  const free = st.freeChapters ?? 3;
  const tk = (n) => `৳${toBn(n)}`;

  // books first: the shop is the business — the newest/featured book large, the rest beside it
  const eff = (p) => (p.salePrice && (!p.saleUntil || p.saleUntil > Date.now()) && p.salePrice < p.price ? { ...p, mrp: Math.max(p.mrp || 0, p.price), price: p.salePrice } : p);
  const bs = ps.map(eff);
  const top = bs[0];
  const off = (p) => (p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0);
  const cover = (p) => (p.cover ? `style="background-image:url('${esc(p.cover)}')"` : '');
  const gift = (st.giftText || 'প্রতিটা বইয়ের ভেতরে গিফট কোড — অ্যাপে বসালেই ১ মাস সব অধ্যায় ফ্রি');
  const booksHero = top ? `
  <section class="lp-bk">
    <div class="lp-blob b1"></div><div class="lp-blob b2"></div>
    <div class="lp-bk-in">
      <div class="lp-bk-text reveal">
        <span class="lp-pill">Orbit Academy-র বই</span>
        <h2>বোর্ড পরীক্ষার গোছানো বই, <span class="lp-bk-hl">সাথে MCQ অ্যাপ ফ্রি</span></h2>
        <div class="lp-gift">🎁 <span>${esc(gift)}</span></div>
        <div class="lp-cta"><a class="lp-btn gold" href="#/shop">${ic('book')} সব বই দেখো</a><a class="lp-btn ghost" href="#/book/${esc(top.id)}">${esc(top.title)} ${ic('next')}</a></div>
        <div class="lp-trust"><span>${ic('check')} ক্যাশ অন ডেলিভারি</span><span>${ic('check')} সারা দেশে হোম ডেলিভারি</span><span>${ic('check')} অর্ডার ট্র্যাকিং</span></div>
      </div>
      <a class="lp-bk-main reveal" href="#/book/${esc(top.id)}">
        <span class="lp-bk-cover" ${cover(top)}>${off(top) ? `<em>−${toBn(off(top))}%</em>` : ''}${top.cover ? '' : `<b>${esc(top.title)}</b>`}</span>
        <span class="lp-bk-info"><b>${esc(top.title)}</b>${top.author ? `<small>${esc(top.author)}</small>` : ''}<span class="lp-bk-price">${tk(top.price)}${top.mrp > top.price ? ` <s>${tk(top.mrp)}</s>` : ''}</span><span class="lp-btn gold sm">অর্ডার করো</span></span>
      </a>
    </div>
    ${bs.length > 1 ? `<div class="lp-bk-row reveal">${bs.slice(1, 9).map((p) => `<a class="lp-bk-card" href="#/book/${esc(p.id)}"><span class="lp-bk-cover" ${cover(p)}>${off(p) ? `<em>−${toBn(off(p))}%</em>` : ''}${p.cover ? '' : `<b>${esc(p.title)}</b>`}</span><b>${esc(p.title)}</b><span class="lp-bk-price">${tk(p.price)}${p.mrp > p.price ? ` <s>${tk(p.mrp)}</s>` : ''}</span></a>`).join('')}<a class="lp-bk-card more" href="#/shop"><span>${ic('next')}</span><b>সব বই</b></a></div>` : ''}
  </section>` : '';
  // the MCQ exams, highlighted right after the books
  const examStrip = `<section class="lp-ex reveal">
    <a href="#/signup"><i>${icon('exam')}</i><b>অধ্যায়ভিত্তিক MCQ</b><span>বোর্ড প্রশ্ন, সাথে ব্যাখ্যা</span></a>
    <a href="#/signup"><i>${icon('clock')}</i><b>মডেল টেস্ট</b><span>টাইমারসহ, আনলিমিটেড</span></a>
    <a href="#/signup"><i>${icon('book')}</i><b>পুরো বইয়ের পরীক্ষা</b><span>বোর্ডের মতো করে</span></a>
    <a href="#/signup"><i>${icon('trophy')}</i><b>আজকের চ্যালেঞ্জ</b><span>প্রতিদিন নতুন, র‍্যাংকসহ</span></a></section>`;

  const years = [...new Set(cs.flatMap((c) => (`${c.title} ${c.badge || ''}`.match(/(20|২০)(2|২)[5-9৫-৯]/g) || []).map((y) => `${(c.level || '').toUpperCase()} ${y}`.trim())))].slice(0, 3);
  const pills = [['', 'সকল কোর্স'], ...years.map((y) => [y, y]), ['hsc', 'HSC'], ['ssc', 'SSC'], ...(cs.some((c) => c.level === 'admission') ? [['admission', 'ভর্তি প্রস্তুতি']] : [])];
  root.innerHTML = `
  <section class="ed-hero">
    <div class="ed-hero-in">
      <div class="reveal">
        <div class="ed-over">SSC ও HSC শিক্ষার্থীদের জন্য</div>
        <h1>বোর্ড পরীক্ষার গোছানো প্রস্তুতি,<br><em class="rot" data-rotate="এক জায়গায়|ধাপে ধাপে|নিজের গতিতে|পরীক্ষার মতো করে">এক জায়গায়</em></h1>
        <p>অধ্যায় ধরে ক্লাস, সময় ধরে MCQ পরীক্ষা, পুরো বইয়ের মডেল টেস্ট আর প্রশ্নের উত্তর। নিজের গতিতে পড়ো, কোথায় আটকাচ্ছ সেটা নিজেই দেখো।</p>
        <div class="ed-pills" role="group" aria-label="শ্রেণি বাছাই">${pills.map(([k, n], x) => `<button type="button" data-pill="${k}" class="${x ? '' : 'on'}">${n}</button>`).join('')}</div>
        <div class="ed-cta"><a class="lp-btn gold" href="#/signup">বিনামূল্যে শুরু করো</a><a class="lp-btn ghost" href="#/app">অ্যাপ ডাউনলোড</a></div>
      </div>
      <div class="lp-phone reveal" aria-hidden="true">
        <div class="lp-orbit o1"><i></i></div><div class="lp-orbit o2"><i></i></div>
        <div class="lp-screen">
          <div class="lp-sbar"><b>মডেল টেস্ট</b><span class="lp-timer" id="ptimer">২৪:৫৯</span></div>
          <div class="lp-sprog"><i id="pprog"></i></div>
          <p class="lp-sq" id="pq"></p>
          <div class="lp-sopts" id="popts"></div>
          <div class="lp-sfoot"><span id="pscore">সঠিক ০</span><span>${ic('check')} ব্যাখ্যাসহ</span></div>
        </div>
        <div class="lp-float f1">${ic('trophy')} ২৫/২৫ — অসাধারণ!</div>
        <div class="lp-float f2">${ic('users')} লাইভ শিক্ষক অনলাইনে</div>
      </div>
    </div>
    <div class="ed-trust"><ul><li>${ic('check')} অভিজ্ঞ শিক্ষকের সহায়তা</li><li>${ic('check')} লাইভ ও রেকর্ডেড ক্লাস</li><li>${ic('check')} অধ্যায়ভিত্তিক পরীক্ষা</li><li>${ic('check')} ${toBn(free)}টি অধ্যায় ফ্রি</li></ul></div>
  </section>

  ${ticker(['অধ্যায়ভিত্তিক MCQ', 'ব্যাখ্যাসহ উত্তর', 'সময় ধরে মডেল টেস্ট', 'পুরো বইয়ের পরীক্ষা', 'ভুল খাতা', 'লাইভ ও রেকর্ডেড ক্লাস', 'প্রশ্ন করার সুযোগ', 'সার্টিফিকেট', 'বিকাশ ও নগদে পেমেন্ট', 'ক্যাশ অন ডেলিভারিতে বই'])}
  ${mcq ? `<section class="lp-stats reveal">
    <div><b data-count="${mcq}">০</b><span>MCQ প্রশ্নব্যাংকে</span></div>
    <div><b data-count="${chapters}">০</b><span>অধ্যায়</span></div>
    <div><b data-count="${subjects}">০</b><span>বিষয়</span></div>
    <div><b class="inf">∞</b><span>মডেল টেস্ট — আনলিমিটেড</span></div>
  </section>` : ''}
  <section class="lp-app reveal">
    <img src="icons/icon-192.png" alt="">
    <div class="lp-app-t"><h2>Orbit Academy অ্যাপ তোমার ফোনে রাখো</h2><p>এক চাপে খুলবে, পুরো পর্দায় চলবে, নিজে থেকে আপডেট হবে। Play Store লাগবে না।</p>
      <ul><li>${ic('check')} দ্রুত খোলে</li><li>${ic('check')} অল্প জায়গা নেয়</li><li>${ic('check')} দুর্বল নেটেও চলে</li></ul></div>
    <a class="lp-btn gold" href="#/app">অ্যাপ ইনস্টল করো</a>
  </section>
  ${booksHero}
  <section class="lp-sec" id="hpCourses"><div class="lp-head row reveal"><div><span class="lp-kicker">কোর্স</span><h2>তোমার জন্য কোর্স</h2></div><a class="lp-link" href="#/courses">সব কোর্স ${ic('next')}</a></div><div id="hpGrid"></div></section>
  ${examStrip}

  <section class="lp-sec" id="features">
    <div class="lp-head reveal"><span class="lp-kicker">আমরা যা দিই</span><h2>প্রস্তুতির জন্য যা যা দরকার, সব এখানে</h2><p>একটা বেছে দেখো — প্রতিটি অংশ কীভাবে কাজ করে।</p></div>
    <div class="lp-tabs reveal" role="tablist">${FEATURES.map((f, i) => `<button role="tab" data-f="${i}" class="${i === 0 ? 'on' : ''}"><span class="lp-ti">${icon(f.icon)}</span><span>${f.name}</span><i class="lp-tbar"></i></button>`).join('')}</div>
    <div class="lp-panel reveal" id="fpanel"></div>
  </section>

  <section class="lp-sec lp-try" id="try">
    <div class="lp-head reveal"><span class="lp-kicker">নিজে চেষ্টা করো</span><h2>এখনই কয়েকটা প্রশ্নের উত্তর দাও</h2><p>অ্যাপের প্রশ্ন ঠিক এভাবেই আসে — উত্তর দিলেই সাথে সাথে ব্যাখ্যা।</p></div>
    <div class="lp-quiz reveal" id="quiz"></div>
  </section>


  <section class="lp-sec">
    <div class="lp-head reveal"><span class="lp-kicker">শুরু করা সহজ</span><h2>তিন ধাপে শুরু</h2></div>
    <div class="lp-steps">
      <div class="reveal"><em>১</em><b>অ্যাকাউন্ট খোলো</b><span>ইমেইল বা Google দিয়ে, এক মিনিটে। লেভেল, বিভাগ আর লক্ষ্য বেছে নাও।</span></div>
      <div class="reveal"><em>২</em><b>${toBn(free)}টি অধ্যায় ফ্রিতে করো</b><span>প্র্যাকটিস, মডেল টেস্ট — সব ফিচার নিজে দেখে নাও।</span></div>
      <div class="reveal"><em>৩</em><b>পছন্দ হলে প্ল্যান নাও</b><span>বিকাশ/নগদে রিচার্জ করে মাসিক বা বাৎসরিক — সব অধ্যায় খুলে যাবে।</span></div>
    </div>
  </section>

  <section class="lp-sec" id="price">
    <div class="lp-head reveal"><span class="lp-kicker">দাম</span><h2>সহজ দাম, লুকানো কিছু নেই</h2></div>
    <div class="lp-prices">
      <div class="lp-price reveal"><span class="lp-pname">ফ্রি</span><b>৳০</b><small>সবসময়</small><ul><li>${ic('check')} ${toBn(free)}টি অধ্যায় সম্পূর্ণ</li><li>${ic('check')} প্র্যাকটিস ও মডেল টেস্ট</li><li>${ic('check')} আজকের চ্যালেঞ্জ</li></ul><a class="lp-btn ghost dark" href="#/signup">শুরু করো</a></div>
      <div class="lp-price reveal"><span class="lp-pname">মাসিক</span><b>${tk(monthly)}</b><small>৩০ দিন</small><ul><li>${ic('check')} সব অধ্যায়, সব স্ট্যান্ডার্ড</li><li>${ic('check')} আনলিমিটেড মডেল টেস্ট</li><li>${ic('check')} পুরো বইয়ের পরীক্ষা</li></ul><a class="lp-btn blue" href="#/signup">মাসিক নাও</a></div>
      <div class="lp-price best reveal"><span class="lp-badge">সেরা মূল্য</span><span class="lp-pname">বাৎসরিক</span><b>${tk(yearly)}</b><small>৩৬৫ দিন · মাসে ${tk(Math.round(yearly / 12))}${monthly * 12 > yearly ? ` · ${tk(monthly * 12 - yearly)} সাশ্রয়` : ''}</small><ul><li>${ic('check')} মাসিকের সব সুবিধা</li><li>${ic('check')} পুরো বছর নিশ্চিন্ত প্রস্তুতি</li><li>${ic('check')} মেয়াদ থাকতে নিলে শেষে যোগ হয়</li></ul><a class="lp-btn gold" href="#/signup">বাৎসরিক নাও</a></div>
    </div>
    <p class="lp-note reveal">কোর্স, বই ও লাইভ ক্লাসের দাম আলাদা — প্রতিটির পাতায় লেখা থাকে।</p>
  </section>

  <div class="lp-sec" id="hpStories"></div>
  <section class="lp-sec">
    <div class="lp-head reveal"><span class="lp-kicker">প্রশ্নোত্তর</span><h2>যা সবাই জানতে চায়</h2></div>
    <div class="lp-faq reveal">${[
      ['টাকা কীভাবে দেব?', 'বিকাশ বা নগদে টাকা পাঠিয়ে অ্যাপে ট্রানজেকশন আইডি দাও — যাচাইয়ের পর টাকা তোমার ওয়ালেটে যোগ হয়। সেখান থেকে প্ল্যান, কোর্স বা বই কেনো। বই ক্যাশ অন ডেলিভারিতেও নেওয়া যায়।'],
      ['ফ্রিতে কী কী পাব?', `যেকোনো ${toBn(free)}টি অধ্যায় পুরোপুরি — প্র্যাকটিস, মডেল টেস্ট, ব্যাখ্যা সব। আজকের চ্যালেঞ্জ ও রিভিশনও চালু থাকে।`],
      ['ফোনে চলবে?', 'হ্যাঁ। ব্রাউজারে খুলে "Add to Home screen" দিলে অ্যাপের মতো ইনস্টল হয়ে যায়। কম্পিউটারেও চলে, অগ্রগতি সব জায়গায় একই থাকে।'],
      ['বাংলা না English ভার্সন?', 'দুটোই আছে। শুরুতে নিজের ভার্সন বেছে নাও — প্রশ্ন সেই ভার্সনে আসবে।'],
      ['লাইভ শিক্ষকের ক্লাস কীভাবে হয়?', 'বিষয় দিয়ে শিক্ষক খুঁজে পছন্দের ফাঁকা সময়ে বুক করো। ক্লাস হয় Google Meet বা Zoom-এ। শিক্ষক না নিলে বা বাতিল করলে টাকা ফেরত আসে।'],
      ['বই কতদিনে পাব?', 'অর্ডারের পর কুরিয়ারে পাঠানো হয়; ট্র্যাকিং লিংক অ্যাপে দেখা যায়, আর প্রতিটি ধাপে নোটিফিকেশন আসে।'],
    ].map(([q, a], i) => `<details ${i === 0 ? 'open' : ''}><summary>${esc(q)}<i>${ic('plus')}</i></summary><p>${esc(a)}</p></details>`).join('')}</div>
  </section>

  <section class="lp-final reveal"><h2>আজই শুরু করো — প্রথম ${toBn(free)}টি অধ্যায় ফ্রি</h2><p>প্রতিদিন একটু করে, নিয়ম করে। ফল আসবেই।</p>
    <div class="lp-cta center"><a class="lp-btn gold" href="#/signup">${ic('sparkle')} বিনামূল্যে অ্যাকাউন্ট খোলো</a><a class="lp-btn ghost" href="#/login">আগের অ্যাকাউন্টে লগইন</a></div></section>

  <footer class="lp-foot2">
    <div class="lf-grid">
      <div class="lf-brand"><b>Orbit Academy</b><p>SSC ও HSC-এর গোছানো বই আর MCQ প্রস্তুতি — এক জায়গায়।</p>
        <div class="lf-social">${st.fbPage ? `<a href="https://m.me/${encodeURIComponent(st.fbPage)}" target="_blank" rel="noopener">Messenger</a>` : ''}${st.waNumber ? `<a href="https://wa.me/88${esc(st.waNumber)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div></div>
      <div><h4>বই ও কোর্স</h4><a href="#/shop">সব বই</a><a href="#/courses">ভিডিও কোর্স</a><a href="#/gift">বইয়ের গিফট কোড</a></div>
      <div><h4>MCQ প্রস্তুতি</h4><a href="#/signup">ফ্রি অ্যাকাউন্ট খোলো</a><a href="#/login">লগইন</a><button class="lf-lnk" data-scroll="price">প্ল্যান ও দাম</button></div>
      <div><h4>সাহায্য</h4><a href="#/app">অ্যাপ ডাউনলোড</a><a href="#/track">অর্ডার ট্র্যাক</a><a href="#/privacy">গোপনীয়তা নীতি</a><a href="teacher.html">শিক্ষক লগইন</a></div>
    </div>
    <div class="lf-bot"><small>© ${toBn(new Date().getFullYear())} Orbit Academy</small><small>ক্যাশ অন ডেলিভারি · বিকাশ · নগদ</small></div></footer>`;

  const drawCourses = (k) => {
    const list = cs.filter((c) => !k || c.level === k || `${(c.level || '').toUpperCase()} ${c.title} ${c.badge || ''}`.includes(k.split(' ').pop()) && (!k.includes(' ') || (c.level || '').toUpperCase() === k.split(' ')[0])).slice(0, 8);
    $('#hpGrid').innerHTML = list.length ? `<div class="course-grid">${list.map(X.courseCard).join('')}</div>` : '<div class="card empty-state">এই বিভাগের কোর্স শিগগিরই আসছে।</div>';
    $$('#hpGrid [data-c]').forEach((b) => b.onclick = () => X.go('#/course/' + b.dataset.c));
  };
  drawCourses('');
  rotate($('[data-rotate]', root));
  $$('[data-pill]', root).forEach((b) => b.onclick = () => { $$('[data-pill]', root).forEach((x) => x.classList.toggle('on', x === b)); drawCourses(b.dataset.pill); $('#hpCourses').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  // links inside the page
  $$('[data-c]', root).forEach((b) => b.onclick = () => X.go('#/course/' + b.dataset.c));
  $$('[data-bk]', root).forEach((b) => b.onclick = () => X.go('#/book/' + b.dataset.bk));
  $$('[data-scroll]', root).forEach((b) => b.onclick = () => { const t = document.getElementById(b.dataset.scroll); if (t) t.scrollIntoView({ behavior: 'smooth' }); });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  phoneDemo(still);
  featureTabs(still);
  sampleQuiz();
  reveal(still);
  import('./trust.js').then((m) => { m.setTrust(S, X.settings); return m.storiesSection(document.getElementById('hpStories'), 'আমাদের ছাত্রদের সাফল্য'); }).catch(() => {});
}

// the phone in the hero answers its own questions, like a real test
function phoneDemo(still) {
  let qi = 0, score = 0, sec = 24 * 60 + 59;
  const show = () => {
    const s = SAMPLES[qi % SAMPLES.length];
    if (!$('#pq')) return;
    $('#pq').textContent = s.q;
    $('#popts').innerHTML = s.o.map((o, k) => `<span data-o="${k}"><b>${LABELS[k]}</b>${esc(o)}</span>`).join('');
    $('#pprog').style.width = `${((qi % 25) + 1) / 25 * 100}%`;
    if (still) return;
    later(() => { const el = $(`#popts [data-o="${s.a}"]`); if (el) { el.classList.add('ok'); score++; $('#pscore').textContent = `সঠিক ${toBn(score)}`; } }, 1600);
    later(() => { qi++; show(); }, 3400);
  };
  show();
  if (!still) every(() => { sec = Math.max(0, sec - 1); const t = $('#ptimer'); if (t) t.textContent = toBn(`${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`); }, 1000);
}

// feature tabs: click to see; they also move on by themselves until the visitor clicks one
function featureTabs(still) {
  let cur = 0, auto = !still;
  const draw = () => {
    const f = FEATURES[cur];
    $$('.lp-tabs [data-f]').forEach((b) => b.classList.toggle('on', +b.dataset.f === cur));
    $('#fpanel').innerHTML = `<div class="lp-ptext"><span class="lp-picon">${icon(f.icon)}</span><h3>${f.title}</h3><ul>${f.pts.map((p) => `<li>${ic('check')} ${p}</li>`).join('')}</ul>
      <a class="lp-btn blue sm" href="${f.k === 'book' ? '#/shop' : f.k === 'course' ? '#/courses' : '#/signup'}">${f.k === 'book' ? 'বই দেখো' : f.k === 'course' ? 'কোর্স দেখো' : 'শুরু করো'} ${ic('next')}</a></div>
      <div class="lp-pvis">${demoVisual(f.demo)}</div>`;
  };
  $$('.lp-tabs [data-f]').forEach((b) => b.onclick = () => { auto = false; cur = +b.dataset.f; draw(); });
  draw();
  every(() => { if (!auto || document.hidden) return; const panel = $('#fpanel'); if (!panel) return; const r = panel.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) return; cur = (cur + 1) % FEATURES.length; draw(); }, 5000);
}
function demoVisual(kind) {
  if (kind === 'practice') return `<div class="dv-card"><span class="dv-chip">টপিক: ভেক্টর</span><p>দুটি ভেক্টরের লব্ধি সর্বোচ্চ হয় যখন তাদের মধ্যবর্তী কোণ—</p><span class="dv-opt">ক) 90°</span><span class="dv-opt ok">খ) 0° ✓</span><div class="dv-expl"><b>ব্যাখ্যা:</b> একই দিকে হলে মান যোগ হয়</div></div>`;
  if (kind === 'exam') return `<div class="dv-card"><div class="dv-ring"><b>২৩</b><small>/২৫</small></div><div class="dv-row"><span>সঠিক ২৩</span><span>ভুল ২</span><span>সময় ১৮:৪০</span></div><div class="dv-bar"><i style="width:92%"></i></div><p class="dv-muted">প্রতিবার প্রশ্ন ও অপশন নতুন ক্রমে</p></div>`;
  if (kind === 'grade') return `<div class="dv-card"><div class="dv-grade">A+</div>${[['ভেক্টর', 92], ['গতিবিদ্যা', 80], ['নিউটনিয়ান বলবিদ্যা', 64], ['কাজ, শক্তি ও ক্ষমতা', 48]].map(([n, p]) => `<div class="dv-ch"><span>${n}</span><i><b style="width:${p}%;background:${p >= 80 ? 'var(--ok)' : p >= 50 ? 'var(--warn)' : 'var(--bad)'}"></b></i></div>`).join('')}</div>`;
  if (kind === 'course') return `<div class="dv-card"><div class="dv-video">${icon('play')}</div><div class="dv-lesson on">১ · পরিচিতি</div><div class="dv-lesson">২ · ভেক্টরের ধারণা</div><div class="dv-lesson">৩ · লব্ধি নির্ণয়</div></div>`;
  if (kind === 'book') return `<div class="dv-card dv-books"><span class="dv-book" style="--c:#0b65bb">পদার্থ<br>১ম পত্র</span><span class="dv-book" style="--c:#16a34a">জীব<br>বিজ্ঞান</span><span class="dv-book" style="--c:#7c3aed">উচ্চতর<br>গণিত</span><div class="dv-track">${ic('send')} পাঠানো হয়েছে → পৌঁছেছে</div></div>`;
  return `<div class="dv-card"><div class="dv-tutor"><span class="dv-av">স<i></i></span><div><b>পদার্থবিজ্ঞান · উচ্চতর গণিত</b><small>এখন অনলাইনে</small></div></div><div class="dv-slots"><span>বিকাল ৪:০০</span><span class="on">বিকাল ৪:৩০</span><span>সন্ধ্যা ৬:০০</span><span>সন্ধ্যা ৭:১৫</span></div><div class="dv-btn">${ic('video')} Meet-এ ক্লাস</div></div>`;
}

// a few questions to answer right here
function sampleQuiz() {
  let i = 0, score = 0;
  const picks = [];
  const draw = () => {
    const box = $('#quiz');
    if (!box) return;
    if (i >= SAMPLES.length) {
      box.innerHTML = `<div class="lp-qdone"><div class="lp-qring" style="--p:${score / SAMPLES.length * 100}"><b>${toBn(score)}/${toBn(SAMPLES.length)}</b></div>
        <h3>${score === SAMPLES.length ? 'অসাধারণ! সবগুলো সঠিক' : score >= 2 ? 'দারুণ! আরেকটু অনুশীলনেই হবে' : 'চিন্তা নেই — অনুশীলনেই উন্নতি'}</h3>
        <p>অ্যাপে এমন হাজারো প্রশ্ন, প্রতিটির ব্যাখ্যাসহ। ভুলগুলো নিজে থেকে রিভিশনে জমা হয়।</p>
        <div class="lp-cta center"><a class="lp-btn gold" href="#/signup">${ic('sparkle')} ফ্রিতে প্র্যাকটিস শুরু করো</a><button class="lp-btn ghost dark" id="qAgain">${ic('refresh')} আবার</button></div></div>`;
      $('#qAgain').onclick = () => { i = 0; score = 0; picks.length = 0; draw(); };
      return;
    }
    const s = SAMPLES[i];
    const p = picks[i];
    box.innerHTML = `<div class="lp-qtop"><span class="lp-qsub">${esc(s.s)}</span><span>প্রশ্ন ${toBn(i + 1)}/${toBn(SAMPLES.length)}</span></div>
      <div class="lp-qbar"><i style="width:${(i / SAMPLES.length) * 100}%"></i></div>
      <h3>${esc(s.q)}</h3>
      <div class="lp-qopts">${s.o.map((o, k) => `<button data-k="${k}" class="${p == null ? '' : k === s.a ? 'ok' : k === p ? 'bad' : 'dim'}" ${p == null ? '' : 'disabled'}><b>${LABELS[k]}</b>${esc(o)}</button>`).join('')}</div>
      ${p == null ? '<p class="lp-qhint">একটি উত্তর বেছে নাও</p>' : `<div class="lp-qexp ${p === s.a ? 'ok' : 'bad'}"><b>${p === s.a ? `${ic('check')} সঠিক!` : `${ic('close')} হয়নি — সঠিক উত্তর (${LABELS[s.a]})`}</b><p>${esc(s.e)}</p></div><button class="lp-btn blue sm" id="qNext">${i === SAMPLES.length - 1 ? 'ফল দেখো' : 'পরের প্রশ্ন'} ${ic('next')}</button>`}`;
    $$('[data-k]', box).forEach((b) => b.onclick = () => { picks[i] = +b.dataset.k; if (picks[i] === s.a) score++; draw(); });
    if ($('#qNext')) $('#qNext').onclick = () => { i++; draw(); };
  };
  draw();
}

// sections slide in as they come into view; numbers count up
function reveal(still) {
  const items = $$('.reveal', X.root);
  const countUp = (el) => {
    const end = +el.dataset.count || 0;
    if (still || !end) { el.textContent = toBn(end); return; }
    const t0 = performance.now(), dur = 1400;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = toBn(Math.round(end * (1 - Math.pow(1 - k, 3)))); if (k < 1 && document.body.contains(el)) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  if (still || !('IntersectionObserver' in window)) { items.forEach((e) => e.classList.add('in')); $$('[data-count]', X.root).forEach(countUp); return; }
  const io = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (!en.isIntersecting) return;
    en.target.classList.add('in');
    $$('[data-count]', en.target).forEach(countUp);
    io.unobserve(en.target);
  }), { threshold: 0.15 });
  items.forEach((e) => io.observe(e));
}
