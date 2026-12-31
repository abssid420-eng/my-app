// The public home page for visitors: what Orbit Academy offers, shown so a first visit impresses.
// Hero with a live "phone" demo, real counts from the question bank, feature tabs, a few sample
// questions to try, courses and books, how to start, real prices, questions & answers.
// Every number shown is real (from the database or the app's settings) — nothing is made up.
import { $, $$, esc, toBn, ic, icon, smallImg } from './ui.js';
import { ORG, waLink } from './config.js';
import { inApp } from './playapp.js';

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
export function stopLanding() { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; if (X && X.root) delete X.root.dataset.lp; }

// background pictures marked data-bg load when they are about to scroll into view
function lazyBg(box) {
  const els = [...box.querySelectorAll('[data-bg]')];
  const show = (el) => { el.style.backgroundImage = `url('${el.dataset.bg}')`; el.removeAttribute('data-bg'); };
  if (!('IntersectionObserver' in window)) { els.forEach(show); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); show(e.target); } }), { rootMargin: '300px 0px' });
  els.forEach((el) => io.observe(el));
}

export async function renderLanding(ctx) {
  X = ctx;
  stopLanding();
  const { S, root } = X;
  root.className = 'lp-root';
  const safe = (p, d) => p.catch(() => d);
  let index, courses, prods;
  // fast.js hands the data over ready (one request to the server); otherwise it is read here
  if (X.data) ({ index = {}, courses = [], products: prods = [] } = X.data);
  else {
    root.innerHTML = '<div class="spinner"></div>';
    [index, courses, prods] = await Promise.all([safe(S.getIndex(), {}), safe(S.listCached('courses', 'published', true), []), safe(S.listCached('products', 'published', true), [])]);
  }
  root.dataset.lp = '1';
  const st = X.settings || {};
  // real numbers from the question bank
  const keys = Object.keys(index || {});
  const mcq = keys.reduce((a, k) => a + (index[k].count || 0), 0);
  const chapters = new Set(keys.map((k) => k.split('.')[0])).size;
  const subjects = new Set(keys.map((k) => k.split('.')[0].split('_').slice(0, 2).join('_'))).size;
  const cs = courses.filter((c) => !c.demo).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 10);
  const ps = prods.filter((p) => !p.demo && !p.hidden).sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 12);
  const monthly = (st.prices && st.prices.monthly) || 500;
  const yearly = (st.prices && st.prices.yearly) || monthly * 6;
  const free = st.freeChapters ?? 10;
  const tk = (n) => `৳${toBn(n)}`;

  // books first: the shop is the business — the newest/featured book large, the rest beside it
  const eff = (p) => (p.salePrice && (!p.saleUntil || p.saleUntil > Date.now()) && p.salePrice < p.price ? { ...p, mrp: Math.max(p.mrp || 0, p.price), price: p.salePrice } : p);
  const bs = ps.map(eff);
  const top = bs[0];
  const off = (p) => (p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0);
  // small copy: a card needs no full-size cover; drawn only when the card comes near the screen (first open is lighter)
  const cover = (p) => (p.cover ? `data-bg="${esc(smallImg(p.cover))}"` : '');
  const gift = st.giftText || 'বইয়ের সাথে অ্যাপ সাবস্ক্রিপশন ফ্রি — অ্যাকাউন্ট থাকলে বই পৌঁছালে নিজে থেকে যোগ হয়, নতুন হলে বইয়ের কোড বসাও';
  const booksHero = top ? `
  <section class="lp-bk">
    <div class="lp-blob b1"></div><div class="lp-blob b2"></div>
    <div class="lp-bk-in">
      <div class="lp-bk-text reveal">
        <span class="lp-pill">Orbit Academy-র বই</span>
        <h2>বোর্ড পরীক্ষার গোছানো বই</h2>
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

  const years = [...new Set(cs.flatMap((c) => (`${c.title} ${c.badge || ''}`.match(/(20|২০)(2|২)[5-9৫-৯]/g) || []).map((y) => `${(c.level || '').toUpperCase()} ${y}`.trim())))].slice(0, 3);
  const pills = [['', 'সকল কোর্স'], ...years.map((y) => [y, y]), ['hsc', 'HSC'], ['ssc', 'SSC'], ...(cs.some((c) => c.level === 'admission') ? [['admission', 'ভর্তি প্রস্তুতি']] : [])];
  const gAmt = st.appGift ?? 200; const gMatch = st.appMatch ?? 200; const gMin = st.appMatchMin ?? 200;
  // the install gift: one short line a little below the top (the conditions are on the app page)
  const offer = gAmt > 0 ? `
  <a class="hp-gift reveal" href="#/app">
    <b class="hp-gift-amt">${tk(gAmt)}</b>
    <span>অ্যাপ ইনস্টল করে জিতে নাও ${toBn(gAmt)} টাকা<small>নিশ্চিত গিফট</small></span>
    <em>ইনস্টল করো</em>
  </a>` : '';
  const cat = (href, ico, name, sub) => `<a href="${href}" ${href.includes('courses') ? `data-cf="${sub.cf || ''}"` : ''}><i>${icon(ico)}</i><b>${name}</b><span>${sub.t}</span></a>`;
  const feature = (ico, name, text) => `<div class="hp-feat"><i>${icon(ico)}</i><b>${name}</b><p>${text}</p></div>`;
  root.innerHTML = `
  <a class="hp-flash" href="/hm/">
    <span class="hp-flash-books"><img src="img/hm/cover-bv.webp" alt="Higher Math Combined Book, Bangla Version" width="120" height="170"><img src="img/hm/cover-ev.webp" alt="Higher Math Combined Book, English Version" width="120" height="170"></span>
    <span class="hp-flash-text">
      <em><i>⚡</i> <span>ফ্লাশ সেল চলছে</span></em>
      <b>HSC উচ্চতর গণিত <u>কম্বাইন্ড বুক</u></b>
      <small>৬টি বইয়ের সব ইউনিক অঙ্ক এক বইয়ে · বাংলা ও English Version · ক্যাশ অন ডেলিভারি</small>
    </span>
    <span class="hp-flash-go"><span>অফার দেখো</span> <i>→</i></span>
  </a>
  <section class="hp-hero">
    <div class="hp-hero-in">
      <div class="reveal">
        <span class="hp-over">SSC ও HSC শিক্ষার্থীদের অনলাইন প্রস্তুতি</span>
        <h1>বোর্ড পরীক্ষায় A+ এর প্রস্তুতি হোক <em>গোছানো</em></h1>
        <p>অধ্যায় ধরে ক্লাস, সময় ধরে MCQ পরীক্ষা, পুরো বইয়ের মডেল টেস্ট আর প্রশ্নের উত্তর — সব এক জায়গায়।</p>
        <div class="hp-cta"><a class="lp-btn gold" href="#/signup">ফ্রি শুরু করো</a><a class="lp-btn hp-light" href="#/courses">কোর্স দেখো</a></div>
        <ul class="hp-trust"><li>${ic('check')} ${toBn(free)}টি অধ্যায় ফ্রি</li><li>${ic('check')} অভিজ্ঞ শিক্ষকের সহায়তা</li><li>${ic('check')} ফোন ও কম্পিউটারে</li></ul>
        ${offer}
        ${mcq ? `<div class="hp-nums"><div><b data-count="${mcq}">০</b><span>MCQ প্রশ্ন</span></div><div><b data-count="${chapters}">০</b><span>অধ্যায়</span></div><div><b data-count="${subjects}">০</b><span>বিষয়</span></div></div>` : ''}
      </div>
      <div class="lp-phone reveal" aria-hidden="true">
        <div class="lp-screen">
          <div class="lp-sbar"><b>মডেল টেস্ট</b><span class="lp-timer" id="ptimer">২৪:৫৯</span></div>
          <div class="lp-sprog"><i id="pprog"></i></div>
          <p class="lp-sq" id="pq"></p>
          <div class="lp-sopts" id="popts"></div>
          <div class="lp-sfoot"><span id="pscore">সঠিক ০</span><span>${ic('check')} ব্যাখ্যাসহ</span></div>
        </div>
      </div>
    </div>
  </section>

  <nav class="hp-cats reveal" aria-label="কোথা থেকে শুরু করবে">
    ${cat('#/courses', 'cap', 'HSC', { cf: 'hsc', t: 'কোর্স ও ব্যাচ' })}
    ${cat('#/courses', 'book', 'SSC', { cf: 'ssc', t: 'কোর্স ও ব্যাচ' })}
    ${cat('#/courses', 'play', 'ফ্রি ক্লাস', { cf: 'free', t: 'আগে দেখে নাও' })}
    ${cat('#/signup', 'exam', 'MCQ পরীক্ষা', { t: 'অধ্যায় ধরে' })}
    ${cat('#/shop', 'cart', 'বই', { t: 'ঘরে বসে অর্ডার' })}
    ${cat('#/app', 'phone', 'অ্যাপ', { t: 'ফোনে ইনস্টল' })}
  </nav>

  ${cs.length ? `<section class="lp-sec" id="hpCourses"><div class="lp-head row reveal"><div><span class="lp-kicker">কোর্স</span><h2>তোমার জন্য কোর্স</h2></div><a class="lp-link" href="#/courses">সব কোর্স ${ic('next')}</a></div>
    <div class="ed-pills" role="group" aria-label="শ্রেণি বাছাই">${pills.map(([k, n], x) => `<button type="button" data-pill="${k}" class="${x ? '' : 'on'}">${n}</button>`).join('')}</div><div id="hpGrid"></div></section>` : ''}

  <section class="hp-band">
    <div class="lp-head reveal"><span class="lp-kicker">কেন Orbit Academy</span><h2>পড়া থেকে পরীক্ষা, সবটাই এক জায়গায়</h2></div>
    <div class="hp-feats">
      ${feature('video', 'ভিডিও ক্লাস', 'অধ্যায় ধরে সাজানো ক্লাস, যতবার খুশি দেখো।')}
      ${feature('exam', 'অধ্যায়ভিত্তিক MCQ', 'বোর্ড প্রশ্ন আর প্রতিটা উত্তরের ব্যাখ্যা।')}
      ${feature('clock', 'মডেল টেস্ট', 'টাইমার ধরে পরীক্ষা, সাথে সাথে ফল।')}
      ${feature('list', 'ভুল খাতা', 'যা ভুল হলো জমা থাকে, আবার প্র্যাকটিস করো।')}
      ${feature('chat', 'প্রশ্ন করো', 'আটকে গেলে লেসনের নিচেই জিজ্ঞেস করো।')}
      ${feature('medal', 'সার্টিফিকেট', 'কোর্স শেষ করলে ভেরিফাই করা যায় এমন সার্টিফিকেট।')}
    </div>
  </section>

  ${booksHero}
  <section class="lp-sec lp-try" id="try">
    <div class="lp-head reveal"><span class="lp-kicker">নিজে চেষ্টা করো</span><h2>এখনই কয়েকটা প্রশ্নের উত্তর দাও</h2><p>অ্যাপের প্রশ্ন ঠিক এভাবেই আসে — উত্তর দিলেই সাথে সাথে ব্যাখ্যা।</p></div>
    <div class="lp-quiz reveal" id="quiz"></div>
  </section>


  <section class="lp-sec" id="lpSteps">
    <div class="lp-head reveal"><span class="lp-kicker">শুরু করা সহজ</span><h2>তিন ধাপে শুরু</h2></div>
    <div class="lp-steps">
      <div class="reveal"><em>১</em><b>অ্যাকাউন্ট খোলো</b><span>মোবাইল নম্বর বা Google দিয়ে, এক মিনিটে। লেভেল, বিভাগ আর লক্ষ্য বেছে নাও।</span></div>
      <div class="reveal"><em>২</em><b>${toBn(free)}টি অধ্যায় ফ্রিতে করো</b><span>প্র্যাকটিস, মডেল টেস্ট — সব ফিচার নিজে দেখে নাও।</span></div>
      <div class="reveal"><em>৩</em><b>পছন্দ হলে প্ল্যান নাও</b><span>বিকাশ, নগদ বা কার্ডে পেমেন্ট করে মাসিক বা বাৎসরিক — সব অধ্যায়ের প্র্যাকটিস ও মডেল টেস্ট খুলে যাবে।</span></div>
    </div>
  </section>

  <section class="lp-sec" id="price">
    <div class="lp-head reveal"><span class="lp-kicker">দাম</span><h2>সহজ দাম, লুকানো কিছু নেই</h2></div>
    <div class="lp-prices">
      <div class="lp-price reveal"><span class="lp-pname">ফ্রি</span><b>৳০</b><small>সবসময়</small><ul><li>${ic('check')} ${toBn(free)}টি অধ্যায় পুরো</li><li>${ic('check')} প্র্যাকটিস ও মডেল টেস্ট</li><li>${ic('check')} আজকের চ্যালেঞ্জ</li></ul><a class="lp-btn ghost dark" href="#/signup">শুরু করো</a></div>
      <div class="lp-price reveal"><span class="lp-pname">মাসিক</span><b>${tk(monthly)}</b><small>৩০ দিন</small><ul><li>${ic('check')} সব অধ্যায়, সব স্ট্যান্ডার্ড</li><li>${ic('check')} আনলিমিটেড মডেল টেস্ট</li><li>${ic('check')} পুরো বইয়ের পরীক্ষা</li></ul><a class="lp-btn blue" href="#/signup">মাসিক নাও</a></div>
      <div class="lp-price best reveal"><span class="lp-badge">সেরা দাম</span><span class="lp-pname">বাৎসরিক</span><b>${tk(yearly)}</b><small>৩৬৫ দিন · মাসে ${tk(Math.round(yearly / 12))}${monthly * 12 > yearly ? ` · ${tk(monthly * 12 - yearly)} সাশ্রয়` : ''}</small><ul><li>${ic('check')} মাসিকের সব সুবিধা</li><li>${ic('check')} পুরো বছর নিশ্চিন্ত প্রস্তুতি</li><li>${ic('check')} মেয়াদ থাকতে নিলে শেষে যোগ হয়</li></ul><a class="lp-btn gold" href="#/signup">বাৎসরিক নাও</a></div>
    </div>
    <p class="lp-note reveal plan-only"><b>কোর্স, বই ও লাইভ ক্লাস আলাদা।</b></p>
  </section>

  <div class="lp-sec" id="hpStories"></div>
  <section class="lp-sec">
    <div class="lp-head reveal"><span class="lp-kicker">প্রশ্ন-উত্তর</span><h2>যা সবাই জানতে চায়</h2></div>
    <div class="lp-faq reveal">${[
      ['টাকা কীভাবে দেব?', 'বিকাশ, নগদ, রকেট বা কার্ডে সরাসরি পেমেন্ট করো — সাথে সাথে চালু হয়। চাইলে ওয়ালেটে টাকা রেখে পরে খরচ করতে পারো। বই ক্যাশ অন ডেলিভারিতেও নেওয়া যায়।'],
      ['ফ্রিতে কী কী পাব?', `যেকোনো ${toBn(free)}টি অধ্যায় পুরোপুরি — প্র্যাকটিস, মডেল টেস্ট, ব্যাখ্যা সব। আজকের চ্যালেঞ্জ ও রিভিশনও চালু থাকে।`],
      ['ফোনে চলবে?', 'হ্যাঁ। ব্রাউজারে খুলে "Add to Home screen" দিলে অ্যাপের মতো ইনস্টল হয়ে যায়। কম্পিউটারেও চলে, প্রোগ্রেস সব জায়গায় একই থাকে।'],
      ['সাবস্ক্রিপশন নিলে কি সব কোর্স পাব?', 'না। সাবস্ক্রিপশনে শুধু প্র্যাকটিসের অধ্যায় ও মডেল টেস্ট খোলে। কোর্স, বই আর লাইভ ক্লাস আলাদা করে কিনতে হয়।'],
      ['বাংলা না English ভার্সন?', 'দুটোই আছে। শুরুতে নিজের ভার্সন বেছে নাও — প্রশ্ন সেই ভার্সনে আসবে।'],
      ['লাইভ শিক্ষকের ক্লাস কীভাবে হয়?', 'বিষয় দিয়ে শিক্ষক খুঁজে পছন্দের ফাঁকা সময়ে বুক করো। ক্লাস হয় Google Meet বা Zoom-এ। শিক্ষক না নিলে বা বাতিল করলে টাকা ফেরত আসে।'],
      ['বই কতদিনে পাব?', 'অর্ডারের পর কুরিয়ারে পাঠানো হয়; ট্র্যাকিং লিংক অ্যাপে দেখা যায়, আর প্রতিটি ধাপে নোটিফিকেশন আসে।'],
    ].filter(([q]) => !(inApp() && /টাকা কীভাবে দেব/.test(q))).map(([q, a], i) => `<details ${i === 0 ? 'open' : ''}><summary>${esc(q)}<i>${ic('plus')}</i></summary><p>${esc(a)}</p></details>`).join('')}</div>
  </section>

  <section class="lp-final reveal"><h2>আজই শুরু করো — প্রথম ${toBn(free)}টি অধ্যায় ফ্রি</h2><p>প্রতিদিন একটু করে, নিয়ম করে। ফল আসবেই।</p>
    <div class="lp-cta center"><a class="lp-btn gold" href="#/signup">${ic('sparkle')} ফ্রি অ্যাকাউন্ট খোলো</a><a class="lp-btn ghost" href="#/login">আগের অ্যাকাউন্টে লগইন</a></div></section>

  <footer class="lp-foot2">
    <div class="lf-grid">
      <div class="lf-brand"><div class="lf-id"><img src="icons/logo-192.png" alt=""><b>Orbit Academy</b></div><p>SSC ও HSC-এর গোছানো বই আর MCQ প্রস্তুতি — এক জায়গায়। ${ORG.since} সাল থেকে সাভারে অফলাইন ক্লাস।</p>
        <address class="lf-addr">
          <div><i>${ic('pin')}</i><span><span data-org="address">${esc(ORG.address)}</span> · <a data-org="map" href="${ORG.map}" target="_blank" rel="noopener">ম্যাপে দেখো</a></span></div>
          <div><i>${ic('phone')}</i><a data-org="phone" href="tel:+88${ORG.phone}">${toBn(ORG.phone)}</a></div>
          <div><i>${ic('mail')}</i><a data-org="email" href="mailto:${esc(ORG.email)}" ${ORG.email ? '' : 'hidden'}>${esc(ORG.email)}</a></div></address>
        <div class="lf-social"><a data-org="wa" href="${waLink()}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a><a data-org="facebook" href="${ORG.facebook}" target="_blank" rel="noopener">${ic('users')}Facebook</a><a data-org="youtube" href="${ORG.youtube}" target="_blank" rel="noopener">${ic('video')}YouTube</a>${st.fbPage ? `<a href="https://m.me/${encodeURIComponent(st.fbPage)}" target="_blank" rel="noopener">${ic('send')}Messenger</a>` : ''}</div></div>
      <div><h4>বই ও কোর্স</h4><a href="#/shop">সব বই</a><a href="#/courses">ভিডিও কোর্স</a><a href="#/gift">বইয়ের গিফট কোড</a></div>
      <div><h4>MCQ প্রস্তুতি</h4><a href="/free-test">ফ্রি মডেল টেস্ট</a><a href="/classes/">বিষয় ও অধ্যায়</a><a href="#/signup">ফ্রি অ্যাকাউন্ট খোলো</a><a href="#/login">লগইন</a><button class="lf-lnk" data-scroll="price">প্ল্যান ও দাম</button></div>
      <div><h4>সাহায্য</h4><a href="#/app">অ্যাপ ডাউনলোড</a><a href="#/track">অর্ডার ট্র্যাক</a><a href="#/page/about">আমাদের সম্পর্কে</a><a href="#/page/terms">শর্তাবলি</a><a href="#/page/refund">রিফান্ড পলিসি</a><a href="#/page/privacy">প্রাইভেসি পলিসি</a><a href="#/page/contact">যোগাযোগ</a><a href="teacher.html">শিক্ষক লগইন</a></div>
    </div>
    <div class="lf-bot"><small>© ${toBn(new Date().getFullYear())} Orbit Academy</small><span class="lf-pay">${['বিকাশ', 'নগদ', 'রকেট', 'কার্ড', 'ক্যাশ অন ডেলিভারি'].map((x) => `<em>${x}</em>`).join('')}</span></div></footer>`;

  const drawCourses = (k) => {
    if (!$('#hpGrid')) return;
    const list = cs.filter((c) => !k || c.level === k || `${(c.level || '').toUpperCase()} ${c.title} ${c.badge || ''}`.includes(k.split(' ').pop()) && (!k.includes(' ') || (c.level || '').toUpperCase() === k.split(' ')[0])).slice(0, 8);
    $('#hpGrid').innerHTML = list.length ? `<div class="course-grid">${list.map(X.courseCard).join('')}</div>` : '<div class="card empty-state">এই বিভাগের কোর্স শিগগিরই আসছে।</div>';
    $$('#hpGrid [data-c]').forEach((b) => b.onclick = () => X.go('#/course/' + b.dataset.c));
  };
  drawCourses('');
  lazyBg(root);
  $$('[data-pill]', root).forEach((b) => b.onclick = () => { $$('[data-pill]', root).forEach((x) => x.classList.toggle('on', x === b)); drawCourses(b.dataset.pill); $('#hpCourses').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  // links inside the page
  $$('.hp-cats [data-cf]', root).forEach((a) => a.addEventListener('click', () => sessionStorage.setItem('orbit_cf', a.dataset.cf)));
  $$('[data-c]', root).forEach((b) => b.onclick = () => X.go('#/course/' + b.dataset.c));
  $$('[data-bk]', root).forEach((b) => b.onclick = () => X.go('#/book/' + b.dataset.bk));
  $$('[data-scroll]', root).forEach((b) => b.onclick = () => { const t = document.getElementById(b.dataset.scroll); if (t) t.scrollIntoView({ behavior: 'smooth' }); });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  phoneDemo(still);
  sampleQuiz();
  reveal(still);
  stories();
}
// the success stories need the database; on a page fast.js drew, they come when the app takes over
function stories() {
  const el = document.getElementById('hpStories');
  if (!X.S || !el || el.dataset.done) return;
  el.dataset.done = '1';
  import('./trust.js').then((m) => { m.setTrust(X.S, X.settings); return m.storiesSection(el, 'আমাদের ছাত্রদের সাফল্য'); }).catch(() => {});
}
export const isUp = () => !!(X && X.root && X.root.dataset.lp && X.root.classList.contains('lp-root') && X.root.isConnected);
export function attach(ctx) { Object.assign(X, ctx); stories(); }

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

// a few questions to answer right here
function sampleQuiz() {
  let i = 0, score = 0;
  const picks = [];
  const draw = () => {
    const box = $('#quiz');
    if (!box) return;
    if (i >= SAMPLES.length) {
      box.innerHTML = `<div class="lp-qdone"><div class="lp-qring" style="--p:${score / SAMPLES.length * 100}"><b>${toBn(score)}/${toBn(SAMPLES.length)}</b></div>
        <h3>${score === SAMPLES.length ? 'অসাধারণ! সবগুলো সঠিক' : score >= 2 ? 'দারুণ! আরেকটু প্র্যাকটিসেই হবে' : 'চিন্তা নেই — প্র্যাকটিসেই উন্নতি'}</h3>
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
