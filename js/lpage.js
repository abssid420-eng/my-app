// A product landing page for Facebook ads (#/lp/<id>): one book (plus up to three add-ons) with a
// big offer, video, pages to look inside, and the order form right on the page — cash on delivery,
// no account needed. Each page may carry its own Meta Pixel ID on top of the site-wide one, so
// every ad campaign sees its own visits, checkouts and purchases. Pages are made in the admin panel
// (বই ও অর্ডার → ল্যান্ডিং পেজ).
// Look: modern and student-friendly — the book stands in 3D in the middle of an orbit ring and turns
// with the mouse/finger; cards appear as you scroll; the order form shows its steps lighting up.
import { $, $$, esc, toBn, toast, ic, icon, once, openVideo } from './ui.js';
import { agreeHtml, agreed, bindAgree } from './agree.js';
import { normalizePhone } from './store.js';
import { shopCtx } from './shop.js';
import { placeGuestOrder, orderDone, openReader } from './bookshop.js';
import * as pixel from './pixel.js';
import * as an from './analytics.js';
import { couponBox, effective, feeFor, freeShipBar } from './coupon.js';
import { freeDays, freeDaysLine } from './perks.js';
import { watchLead, LEAD_NOTE } from './leads.js';

const C = () => shopCtx();
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const offPct = (p) => (p.mrp > p.price ? Math.round((p.mrp - p.price) / p.mrp * 100) : 0);
const coverOf = (p) => p.cover || p.image || '';
const ytId = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ''; };
export const LP_COLORS = { blue: '#2563eb', green: '#059669', red: '#dc2626', purple: '#7c3aed', orange: '#ea580c', teal: '#0d9488' };
const TYPES = { book: 'বই', bundle: 'বইয়ের সেট', notes: 'নোট/শীট', paper: 'মডেল টেস্ট পেপার', accessory: 'স্টেশনারি', other: 'পণ্য' };
// all 64 districts, for the quick picker
const DISTRICTS = ['ঢাকা', 'গাজীপুর', 'নারায়ণগঞ্জ', 'নরসিংদী', 'মানিকগঞ্জ', 'মুন্সিগঞ্জ', 'টাঙ্গাইল', 'কিশোরগঞ্জ', 'ফরিদপুর', 'গোপালগঞ্জ', 'মাদারীপুর', 'রাজবাড়ী', 'শরীয়তপুর',
  'চট্টগ্রাম', 'কক্সবাজার', 'কুমিল্লা', 'ব্রাহ্মণবাড়িয়া', 'চাঁদপুর', 'ফেনী', 'লক্ষ্মীপুর', 'নোয়াখালী', 'খাগড়াছড়ি', 'রাঙ্গামাটি', 'বান্দরবান',
  'রাজশাহী', 'নাটোর', 'নওগাঁ', 'চাঁপাইনবাবগঞ্জ', 'পাবনা', 'সিরাজগঞ্জ', 'বগুড়া', 'জয়পুরহাট',
  'খুলনা', 'বাগেরহাট', 'সাতক্ষীরা', 'যশোর', 'ঝিনাইদহ', 'মাগুরা', 'নড়াইল', 'কুষ্টিয়া', 'চুয়াডাঙ্গা', 'মেহেরপুর',
  'বরিশাল', 'পটুয়াখালী', 'ভোলা', 'পিরোজপুর', 'বরগুনা', 'ঝালকাঠি', 'সিলেট', 'মৌলভীবাজার', 'হবিগঞ্জ', 'সুনামগঞ্জ',
  'রংপুর', 'দিনাজপুর', 'কুড়িগ্রাম', 'গাইবান্ধা', 'নীলফামারী', 'লালমনিরহাট', 'ঠাকুরগাঁও', 'পঞ্চগড়', 'ময়মনসিংহ', 'জামালপুর', 'নেত্রকোণা', 'শেরপুর'];
let timer = null;
let cleanups = [];
export const stopLp = () => {
  if (timer) clearInterval(timer); timer = null;
  cleanups.forEach((f) => { try { f(); } catch { /* gone */ } }); cleanups = [];
  document.body.classList.remove('adpage');
};
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const left = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]; };

// the book in 3D: real cover if there is one, else a drawn cover with the title
export function book3d(p, img) {
  const face = img ? `<img src="${esc(img)}" alt="${esc(p.title)}">`
    : `<div class="b-drawn"><span class="b-kick">${esc(TYPES[p.type] || 'বই')}</span><b>${esc(p.title)}</b>${p.author ? `<span>${esc(p.author)}</span>` : ''}<i>${icon('book')}</i></div>`;
  return `<div class="b3d" id="lpBook"><div class="b-front">${face}<span class="b-shine"></span></div><div class="b-pages"></div><div class="b-back"></div></div>`;
}

// a WhatsApp button, when the shop's number is set in the settings
function waButton(p) {
  const n = String((C().settings || {}).waNumber || '').replace(/\D/g, '').replace(/^88/, '');
  return /^01\d{9}$/.test(n) ? `<a class="btn lp-wa" href="https://wa.me/88${n}?text=${encodeURIComponent(`${p.title} — এই বইটা সম্পর্কে জানতে চাই`)}" target="_blank" rel="noopener" aria-label="WhatsApp">${ic('chat')}</a>` : '';
}
// the order form, used by the plain page and by pages made in the builder
export function orderSection(main, extras, last = {}, prof = {}, alsoText = '') {
  return `<section class="lpg-sec lpg-order rv" id="lpOrder"><span class="lpg-tag">অর্ডার</span><h2>${'৩ ধাপে অর্ডার — ১ মিনিটও লাগবে না'}</h2>
      <ol class="lpg-steps"><li class="on" data-s="1"><b>১</b>বই বাছাই</li><li data-s="2"><b>২</b>ঠিকানা</li><li data-s="3"><b>৩</b>কনফার্ম</li></ol>
      <div class="lpg-ogrid">
        <div class="lpg-form">
          <h3>কী নেবে?</h3>
          <div class="lpg-line on"><span class="lpg-th" style="${coverOf(main) ? `background-image:url('${esc(coverOf(main))}')` : ''}"></span><div class="grow"><b>${esc(main.title)}</b><span>${fmtTk(main.price)}</span></div>
            <div class="lpg-qty"><button data-m="0" type="button" aria-label="কমাও">${ic('minus')}</button><b id="q0">১</b><button data-p="0" type="button" aria-label="বাড়াও">${ic('plus')}</button></div></div>
          ${extras.length ? `<p class="lpg-also">${esc(alsoText || 'সাথে নিতে পারো — একই ডেলিভারিতে, আলাদা চার্জ নেই')}</p>` : ''}
          ${extras.map((p, k) => `<label class="lpg-line pick"><input type="checkbox" data-x="${k + 1}"><span class="lpg-tick">${ic('check')}</span><span class="lpg-th" style="${coverOf(p) ? `background-image:url('${esc(coverOf(p))}')` : ''}"></span><div class="grow"><b>${esc(p.title)}</b><span>${fmtTk(p.price)}${offPct(p) ? ` <s class="muted">${fmtTk(p.mrp)}</s>` : ''}</span></div></label>`).join('')}
          <div id="lpSwapBox"></div>
          ${freeDays(main) ? `<p class="sub-perk">${ic('gift')} ${freeDaysLine(main, 'বই হাতে পাওয়ার পর')}</p>` : ''}
          <h3>কোথায় পাঠাব?</h3>
          <div class="form-row"><label class="field lpg-f"><span>তোমার নাম</span><input id="lpN" autocomplete="name" placeholder="পুরো নাম" value="${esc(last.name || prof.name || '')}"><i>${ic('check')}</i></label>
            <label class="field lpg-f"><span>মোবাইল নম্বর</span><input id="lpP" type="tel" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc(last.phone || prof.phone || '')}"><i>${ic('check')}</i></label></div>
          <label class="field lpg-f"><span>জেলা</span><input id="lpD" list="lpDl" placeholder="লিখতে শুরু করো — যেমন: ঢাকা" value="${esc(last.district || '')}"><i>${ic('check')}</i></label>
          <datalist id="lpDl">${DISTRICTS.map((d) => `<option value="${d}">`).join('')}</datalist>
          <label class="field lpg-f"><span>পূর্ণ ঠিকানা</span><textarea id="lpA" rows="2" placeholder="বাসা/বাড়ি, রোড, এলাকা, থানা">${esc(last.address || '')}</textarea><i>${ic('check')}</i></label>
        </div>
        <aside class="lpg-summary">
          <div class="lpg-sumtop"><span class="lpg-sumcover" style="${coverOf(main) ? `background-image:url('${esc(coverOf(main))}')` : ''}">${coverOf(main) ? '' : icon('book')}</span><div><small>তোমার অর্ডার</small><b>${esc(main.title)}</b></div></div>
          <div class="cpn-card" id="lpCpn"></div>
          <div class="order-sum" id="lpSum"></div>
          ${agreeHtml()}
          <button class="btn big block lpg-cta" id="lpGo"></button>
          <p class="lpg-safe">${ic('lock')} অ্যাডভান্স টাকা লাগবে না — বই হাতে পেয়ে টাকা দাও</p>
          <p class="small muted">${LEAD_NOTE}</p>
        </aside>
      </div></section>`;
}

export async function renderLp(id, { preview, swap } = {}) {
  stopLp();
  const root = C().root;
  root.innerHTML = '<div class="spinner"></div>';
  const lp0 = preview || await C().S.getOne('landings', id).catch(() => null);
  // A/B test: each visitor always sees the same version (a or b); version b changes only the fields set
  const ab = lp0 && lp0.abOn && lp0.b && !preview ? (localStorage.getItem('orbit_ab_' + lp0.id) || (Math.random() < 0.5 ? 'a' : 'b')) : 'a';
  if (lp0 && ab !== 'a') localStorage.setItem('orbit_ab_' + lp0.id, ab); else if (lp0 && lp0.abOn) localStorage.setItem('orbit_ab_' + lp0.id, 'a');
  const lp = lp0 && ab === 'b' ? { ...lp0, ...Object.fromEntries(Object.entries(lp0.b).filter(([, x]) => x)) } : lp0;
  if (!lp || (!lp.published && !preview && !C().staff)) { root.innerHTML = `<div class="card empty-state"><div class="big">${icon('book')}</div>এই অফারটি এখন আর চালু নেই।<div class="spacer"></div><button class="btn" id="lpShop">সব বই দেখুন</button></div>`; $('#lpShop').onclick = () => C().go('#/shop'); return; }
  const prods = (await Promise.all((lp.pids || []).map((x) => C().S.getOne('products', x).catch(() => null)))).filter((p) => p && p.published).map(effective);
  // the visitor picked another book on the form: it becomes the main book
  if (swap && !prods.some((p) => p.id === swap)) { const sp = await C().S.getOne('products', swap).catch(() => null); if (sp && sp.published && !sp.demo) prods.unshift(effective(sp)); } else if (swap) prods.unshift(...prods.splice(prods.findIndex((p) => p.id === swap), 1));
  const main = prods[0];
  if (!main) { root.innerHTML = '<div class="card">এই অফারের বইটি এখন পাওয়া যাচ্ছে না।</div>'; return; }
  const extras = prods.slice(1).filter((p) => p.stock !== 0);
  const fee = Number((C().settings || {}).deliveryFee ?? 60);
  if (!preview) {
    pixel.initPixel(lp.pixelId, { am: !!(C().settings || {}).pxAM });
    pixel.viewProduct(main);
    const k = `orbit_lpv_${lp.id}_${new Date(Date.now() + 216e5).toISOString().slice(0, 10)}`;
    if (!localStorage.getItem(k) && !C().staff) { localStorage.setItem(k, '1'); C().S.bumpCount('lpstats', lp.id); }
    if (lp.abOn) an.hit('lv' + ab + '_' + lp.id);
  }
  document.body.classList.add('adpage');
  C().setTop(lp.brand || 'Orbit Academy', false);
  const off = offPct(main);
  const img = lp.image || coverOf(main);
  const bullets = (lp.bullets || []).filter(Boolean);
  // the owner's questions first, then the plain facts about how ordering works
  const faqs = [...(lp.faqs || []).filter((f) => f.q && f.a),
    { q: 'টাকা কখন দিতে হবে?', a: 'কোনো অ্যাডভান্স টাকা লাগবে না। বই হাতে পাওয়ার পর ডেলিভারিম্যানকে টাকা দেবেন (ক্যাশ অন ডেলিভারি)।' },
    { q: 'ডেলিভারি চার্জ কত?', a: `${(C().settings || {}).feeIn > 0 ? `ঢাকার ভেতরে ${fmtTk(C().settings.feeIn)}, ঢাকার বাইরে ${fmtTk(fee)}` : `সারাদেশে ${fmtTk(fee)}`}। অর্ডার ফর্মে মোট টাকা আগেই দেখতে পাবেন।` },
    { q: 'অর্ডার কীভাবে নিশ্চিত হবে?', a: 'অর্ডার দেওয়ার পর আমাদের প্রতিনিধি আপনার নম্বরে ফোন করে নিশ্চিত করবেন, তারপর কুরিয়ারে পাঠানো হবে।' }];
  const color = LP_COLORS[lp.color] || LP_COLORS.blue;
  const deadline = lp.deadline && lp.deadline > Date.now() ? lp.deadline : 0;
  const last = JSON.parse(localStorage.getItem('orbit_addr') || '{}');
  const prof = C().profile || {};
  const out = main.stock === 0;
  const lowShow = (C().settings || {}).lowShow || 10;
  const few = !main.preorder && main.stock > 0 && main.stock <= lowShow;
  const facts = [['📄', main.pages ? `${toBn(main.pages)} পৃষ্ঠা` : ''], ['🏷️', main.edition], ['🏢', main.publisher], ['🎓', main.level ? main.level.toUpperCase() : ''], ['📚', main.subject], ['🌐', main.language]].filter(([, x]) => x);
  const reviews = (await C().S.list('reviews', 'pid', main.id).catch(() => [])).filter((r) => !r.hidden && r.text).sort((x, y) => y.at - x.at);
  const rated = reviews.filter((r) => r.stars);
  const avg = rated.length ? rated.reduce((x, r) => x + r.stars, 0) / rated.length : 0;
  const star = (n) => `<span class="bp-stars" aria-label="${n}">${'★'.repeat(Math.round(n))}<i>${'★'.repeat(5 - Math.round(n))}</i></span>`;
  const split = (t) => String(t || '').split('\n').map((x) => x.split('|').map((y) => y.trim())).filter((x) => x[0]);
  const list = (t) => split(t).map((x) => x.join(' | '));
  const nums = split(lp.nums).length ? split(lp.nums) : [main.pages ? [toBn(main.pages), 'পৃষ্ঠা'] : null, list(lp.toc).length ? [toBn(list(lp.toc).length), 'অধ্যায়'] : null, main.previewCount ? [toBn(main.previewCount), 'পৃষ্ঠা আগে পড়ে দেখো'] : null].filter(Boolean);
  const isBook = ['book', 'bundle', 'notes', 'paper'].includes(main.type || 'book');
  const kind = TYPES[main.type] || 'বই';
  const head = (tag, title, sub) => `<header class="bp-head"><span class="bp-tag">${esc(tag)}</span><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</header>`;
  const buy = (label) => (out ? '' : `<div class="bp-mid"><button class="btn big cta lpg-cta" data-go>${ic('cart')} ${label}</button><small>অ্যাডভান্স টাকা লাগবে না · বই হাতে পেয়ে টাকা দাও</small></div>`);
  if (lp.page) {
    const kit = await import('./lp-book.js');
    const lc = await import('./lp-course.js');
    lc.loadFont();
    const over = ab === 'b' ? lp0.b || {} : {};
    const x = { lp, main, prods: [main, ...extras], reviews, settings: C().settings || {}, gift: freeDaysLine(main, 'বই হাতে পাওয়ার পর'), out, orderHtml: out ? '' : orderSection(main, extras, last, prof, lp.extrasTitle), art: (pic) => book3d(main, pic || img), color: over.color ? LP_COLORS[over.color] : '', headline: over.headline, sub: over.sub };
    root.innerHTML = `<div class="lpg bp lpb" style="--lp:${x.color || lp.page.color}">
      ${preview ? '<div class="lpg-prev">প্রিভিউ — এভাবেই দেখাবে। অর্ডার বোতাম এখানে কাজ করবে না।</div>' : ''}
      ${kit.bookPageHtml(lp.page, x)}
      <footer class="lpg-foot">${esc(lp.brand || 'Orbit Academy')} · <a href="#/shop">সব বই</a> · <a href="#/track">অর্ডার ট্র্যাক</a> · <a href="#/page/terms">শর্তাবলি</a> · <a href="#/page/refund">রিফান্ড পলিসি</a> · <a href="#/page/privacy">প্রাইভেসি পলিসি</a> · <a href="#/page/about">আমাদের সম্পর্কে</a></footer>
      ${out ? '' : `<div class="lpg-bar" id="lpBar"><span class="lpg-barcover" style="${coverOf(main) ? `background-image:url('${esc(coverOf(main))}')` : ''}"></span><div class="grow"><b>${fmtTk(main.price)}</b>${off ? ` <s>${fmtTk(main.mrp)}</s>` : ''}<small>ক্যাশ অন ডেলিভারি</small></div>${waButton(main)}<button class="btn lpg-cta" data-go>অর্ডার করো</button></div>`}
    </div>`;
    lc.bindPage(root);
    kit.bindSliders(root);
    // another package: the same page, with that book in the form
    $$('[data-pick]', root).forEach((b) => b.onclick = () => renderLp(lp.id, { swap: b.dataset.pick }).then(() => { const o = $('#lpOrder'); if (o) o.scrollIntoView(); }));
  } else {
  root.innerHTML = `<div class="lpg bp" style="--lp:${color}">
    ${preview ? '<div class="lpg-prev">প্রিভিউ — এভাবেই দেখাবে। অর্ডার বোতাম এখানে কাজ করবে না।</div>' : ''}
    ${lp.offer || deadline ? `<div class="bp-strip"><b>${esc(lp.offer || 'বিশেষ অফার চলছে')}</b>${deadline ? '<span>শেষ হবে <em id="lpCdMini"></em></span>' : ''}</div>` : ''}

    <section class="bp-hero">
      <div class="bp-art" id="lpStage">
        ${main.previewCount ? '<button type="button" class="peek-tag" data-read>একটু পড়ে দেখুন <span>⤵</span></button>' : ''}
        ${book3d(main, img)}
        <div class="lpg-floor"></div>
        ${off ? `<span class="bp-off"><b>${toBn(off)}%</b>ছাড়</span>` : ''}
      </div>
      <div class="bp-copy lpg-copy">
        <span class="bp-kicker">${esc(kind)}${main.level ? ' · ' + esc(main.level.toUpperCase()) : ''}${main.subject ? ' · ' + esc(main.subject) : ''}</span>
        <h1>${esc(lp.headline || main.title)}</h1>
        ${lp.sub ? `<p class="bp-sub">${esc(lp.sub)}</p>` : ''}
        ${rated.length ? `<a class="bp-rate" data-jump="bpReviews">${star(avg)} <b>${toBn(avg.toFixed(1))}</b> · ${toBn(rated.length)} জন পাঠকের রিভিউ</a>` : ''}
        ${main.author ? `<p class="bp-by">${main.type === 'accessory' ? 'ব্র্যান্ড' : 'লেখক'}: <b>${esc(main.author)}</b></p>` : ''}
        ${facts.length ? `<div class="bp-facts">${facts.map(([, x]) => `<span>${esc(String(x))}</span>`).join('')}</div>` : ''}
        <div class="bp-price">
          <div><small>অফার দাম</small><b>${fmtTk(main.price)}</b>${off ? `<s>${fmtTk(main.mrp)}</s>` : ''}</div>
          ${off ? `<div class="bp-save"><small>সাশ্রয়</small><b id="lpSave">৳০</b></div>` : ''}
        </div>
        ${deadline ? '<div class="lpg-count"><span>অফার শেষ হতে বাকি</span><div id="lpCd"></div></div>' : ''}
        ${few ? `<p class="bp-few">মাত্র ${toBn(main.stock)}টি কপি বাকি</p>` : ''}
        ${out ? '<p class="lpg-out">স্টক শেষ — শিগগিরই আবার আসছে।</p>' : `<div class="bp-cta"><button class="btn big cta lpg-cta" data-go>${ic('cart')} এখনই অর্ডার করো</button>${main.previewCount ? `<button class="btn big ghost" data-jump="bpLook">${ic('eye')} ভেতরে দেখো</button>` : ''}</div>`}
        <ul class="bp-trust"><li>${ic('check')} ক্যাশ অন ডেলিভারি</li><li>${ic('check')} সারাদেশে হোম ডেলিভারি</li><li>${ic('check')} ফোনে অর্ডার নিশ্চিত</li></ul>
        ${freeDays(main) ? `<div class="bp-gift">${ic('gift')}<span>${freeDaysLine(main, 'বই হাতে পাওয়ার পর')}</span></div>` : ''}
      </div>
    </section>

    ${nums.length ? `<section class="bp-nums rv">${nums.map(([n, l]) => `<div><b>${esc(n)}</b><span>${esc(l || '')}</span></div>`).join('')}</section>` : ''}

    ${bullets.length ? `<section class="bp-sec rv">${head(`কেন এই ${kind}`, lp.bulletsTitle || 'এই বইয়ে যা পাবে')}
      <div class="bp-feats">${bullets.map((b) => { const [t, ...d] = b.split('|').map((x) => x.trim()); return `<div class="bp-feat"><i>${ic('check')}</i><div><b>${esc(t)}</b>${d.length ? `<p>${esc(d.join(' | '))}</p>` : ''}</div></div>`; }).join('')}</div>${buy('আমি অর্ডার করতে চাই')}</section>` : ''}

    ${main.previewCount ? `<section class="bp-sec bp-soft rv" id="bpLook">${head('ভেতরে উঁকি', 'কেনার আগে পড়ে দেখো', 'ছাপা কেমন, ব্যাখ্যা কেমন — নিজেই দেখে নাও')}<div class="lpg-fan" id="lpPages"><div class="spinner"></div></div><button class="btn ghost lpg-readbtn" id="lpRead">${ic('eye')} ${toBn(main.previewCount)} পৃষ্ঠা খুলে পড়ো</button></section>` : ''}

    ${list(lp.toc).length ? `<section class="bp-sec rv">${head('সূচিপত্র', 'কোন কোন অধ্যায় আছে')}<ol class="bp-toc">${list(lp.toc).map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section>` : ''}

    ${lp.video && ytId(lp.video) ? `<section class="bp-sec rv">${head('ভিডিও', 'এক ভিডিওতে পুরো বই')}<button class="lpg-vid" id="lpVid" style="background-image:url('https://img.youtube.com/vi/${ytId(lp.video)}/hqdefault.jpg')"><span>${icon('play')}</span><em>ভিডিও চালাও</em></button></section>` : ''}

    ${list(lp.who).length ? `<section class="bp-sec bp-soft rv">${head('কার জন্য', `এই ${kind} কার কাজে লাগবে`)}<ul class="bp-who">${list(lp.who).map((x) => `<li>${ic('check')}<span>${esc(x)}</span></li>`).join('')}</ul></section>` : ''}

    ${split(lp.compare).length ? `<section class="bp-sec rv">${head('তুলনা', 'সাধারণ বই আর এই বই')}<div class="bp-table"><table><tr><th></th><th>সাধারণ বই</th><th class="us">এই বই</th></tr>${split(lp.compare).map(([k, x, y]) => `<tr><td>${esc(k)}</td><td>${esc(x || '')}</td><td class="us">${esc(y || '')}</td></tr>`).join('')}</table></div></section>` : ''}

    ${lp.authorBio ? `<section class="bp-sec rv">${head('লেখক', main.author || 'লেখক পরিচিতি')}<div class="bp-author">${lp.authorPhoto ? `<img src="${esc(lp.authorPhoto)}" alt="${esc(main.author || '')}">` : `<span>${esc((main.author || 'O').trim().slice(0, 1))}</span>`}<p>${esc(lp.authorBio)}</p></div></section>` : ''}

    ${reviews.length ? `<section class="bp-sec bp-soft rv" id="bpReviews">${head('পাঠকের কথা', 'যারা বইটি নিয়েছে', rated.length ? `গড় ${toBn(avg.toFixed(1))} / ৫` : '')}<div class="bp-reviews">${reviews.slice(0, 6).map((r) => `<blockquote>${r.stars ? star(r.stars) : ''}<p>${esc(r.text)}</p><cite>${esc(r.name || 'পাঠক')}${r.district ? `, ${esc(r.district)}` : ''}</cite></blockquote>`).join('')}</div></section>` : ''}

    <div id="lpStories"></div>

    ${lp.body || main.desc ? `<section class="bp-sec rv">${head('বিস্তারিত', 'বইটি সম্পর্কে')}<p class="bp-body">${esc(lp.body || main.desc)}</p></section>` : ''}

    <section class="bp-sec rv">${head('যেভাবে পাবে', 'অর্ডার থেকে হাতে পাওয়া পর্যন্ত')}<ol class="bp-way"><li><b>১</b><span><strong>অর্ডার করো</strong>নিচের ফর্মে নাম, নম্বর আর ঠিকানা</span></li><li><b>২</b><span><strong>ফোনে নিশ্চিত</strong>আমাদের প্রতিনিধি কল করবেন</span></li><li><b>৩</b><span><strong>কুরিয়ারে পাঠানো</strong>ট্র্যাকিং নম্বরসহ</span></li><li><b>৪</b><span><strong>হাতে পেয়ে টাকা</strong>অ্যাডভান্স কিছু লাগবে না</span></li></ol></section>

    ${out ? '' : orderSection(main, extras, last, prof, lp.extrasTitle)}

    <section class="bp-sec rv">${head('প্রশ্ন আছে?', 'সাধারণ প্রশ্ন')}<div class="bp-faq">${faqs.map((f) => `<details class="lpg-faq"><summary>${esc(f.q)}<i>${ic('plus')}</i></summary><p>${esc(f.a)}</p></details>`).join('')}</div></section>

    ${out ? '' : `<section class="bp-final rv"><h2>${esc(lp.headline || main.title)}</h2><p>${fmtTk(main.price)}${off ? ` <s>${fmtTk(main.mrp)}</s>` : ''}</p><button class="btn big cta lpg-cta" data-go>${ic('cart')} এখনই অর্ডার করো</button></section>`}
    <footer class="lpg-foot">${esc(lp.brand || 'Orbit Academy')} · <a href="#/shop">সব বই</a> · <a href="#/track">অর্ডার ট্র্যাক</a> · <a href="#/page/terms">শর্তাবলি</a> · <a href="#/page/refund">রিফান্ড পলিসি</a> · <a href="#/page/privacy">প্রাইভেসি পলিসি</a> · <a href="#/page/about">আমাদের সম্পর্কে</a></footer>
    ${out ? '' : `<div class="lpg-bar" id="lpBar"><span class="lpg-barcover" style="${coverOf(main) ? `background-image:url('${esc(coverOf(main))}')` : ''}"></span><div class="grow"><b>${fmtTk(main.price)}</b>${off ? ` <s>${fmtTk(main.mrp)}</s>` : ''}<small>ক্যাশ অন ডেলিভারি</small></div>${waButton(main)}<button class="btn lpg-cta" data-go>অর্ডার করো</button></div>`}
  </div>`;
  }
  $$('[data-read]', root).forEach((b) => { b.onclick = () => openReader(main); });
  $$('[data-jump]', root).forEach((b) => b.onclick = () => { const t = document.getElementById(b.dataset.jump); if (t) t.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); });
  window.scrollTo(0, 0);
  bindMotion(off ? main.mrp - main.price : 0);
  import('./shopx.js').then((m) => m.showChat()).catch(() => {});
  import('./trust.js').then((m) => $('#lpStories') && m.storiesSection($('#lpStories'), 'যারা ইতিমধ্যে পড়ে ভালো করেছে')).catch(() => {});
  // countdown to the real end date the owner set
  if (deadline && $('#lpCd')) {
    const draw = () => {
      const el = $('#lpCd'); if (!el) return stopLp();
      const [d, h, m, s] = left(deadline - Date.now());
      el.innerHTML = [[d, 'দিন'], [h, 'ঘণ্টা'], [m, 'মিনিট'], [s, 'সেকেন্ড']].map(([n, l]) => `<span><b>${toBn(String(n).padStart(2, '0'))}</b>${l}</span>`).join('');
      const mini = $('#lpCdMini'); if (mini) mini.textContent = d ? `${toBn(d)} দিন ${toBn(h)} ঘণ্টা পরে` : `${toBn(String(h).padStart(2, '0'))}:${toBn(String(m).padStart(2, '0'))}:${toBn(String(s).padStart(2, '0'))}`;
    };
    draw(); timer = setInterval(draw, 1000);
  }
  if ($('#lpVid')) $('#lpVid').onclick = () => openVideo(lp.video, main.title);
  if ($('#lpRead')) {
    $('#lpRead').onclick = () => openReader(main);
    C().S.listCached('productPages', 'pid', main.id).then((pg) => {
      const el = $('#lpPages'); if (!el) return;
      const list = pg.sort((a, b) => a.i - b.i).slice(0, 5);
      el.innerHTML = list.map((x, i) => `<button style="--i:${i - (list.length - 1) / 2}"><img src="${esc(x.img)}" alt="পৃষ্ঠা ${toBn(i + 1)}" loading="lazy"><span>পৃষ্ঠা ${toBn(i + 1)}</span></button>`).join('');
      $$('button', el).forEach((b) => b.onclick = () => openReader(main));
    }).catch(() => { const el = $('#lpPages'); if (el) el.remove(); });
  }
  $$('[data-go]').forEach((b) => b.onclick = () => { $('#lpOrder').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); setTimeout(() => $('#lpN').focus({ preventScroll: true }), 600); });
  if (out) return;
  // ----- the order form -----
  const all = [main, ...extras];
  const qty = all.map((_, k) => (k === 0 ? 1 : 0));
  const maxOf = (p) => Math.min(20, p.stock >= 0 ? p.stock : 20);
  const lines = () => all.map((p, k) => ({ p, qty: qty[k] })).filter((x) => x.qty > 0);
  let disc = 0;
  let cp = null;
  const subOf = () => lines().reduce((a, x) => a + x.p.price * x.qty, 0);
  const feeNow = () => feeFor(subOf(), C().settings, 'cod', ($('#lpD') || {}).value, { ship: !!(cp && cp.ship()) });
  const sum = (redo = true) => {
    const ls = lines();
    const sub = subOf();
    if (redo && cp) disc = cp.refresh();
    const save = ls.reduce((a, x) => a + Math.max(0, (x.p.mrp || 0) - x.p.price) * x.qty, 0);
    $('#q0').textContent = toBn(qty[0]);
    $('#lpSum').innerHTML = freeShipBar(sub, C().settings) + ls.map((x) => `<div><span>${esc(x.p.title)} × ${toBn(x.qty)}</span><span>${fmtTk(x.p.price * x.qty)}</span></div>`).join('')
      + `${disc ? `<div class="ok-text"><span>কুপন ছাড়</span><span>−${fmtTk(disc)}</span></div>` : ''}<div><span>ডেলিভারি চার্জ</span><span>${feeNow() ? fmtTk(feeNow()) : 'ফ্রি'}</span></div>${save + disc ? `<div class="ok-text"><span>মোট সাশ্রয়</span><span>${fmtTk(save + disc)}</span></div>` : ''}<div><span>মোট</span><span>${fmtTk(sub + feeNow() - disc)}</span></div>`;
    $('#lpGo').innerHTML = `${ic('check')} অর্ডার কনফার্ম করো — ${fmtTk(sub + feeNow() - disc)}`;
    return sub;
  };
  sum();
  // another book instead (the shop's other books)
  C().S.listCached('products', 'published', true).then((ps) => { const box = $('#lpSwapBox'); const others = ps.map(effective).filter((p) => !p.demo && p.stock !== 0 && !all.some((q) => q.id === p.id)); if (!box || !others.length) return; box.innerHTML = `<label class="field lpg-swap"><span>অন্য বই নিতে চাও?</span><select class="input" id="lpSwap"><option value="">— এই বইটাই নেব —</option>${others.map((p) => `<option value="${esc(p.id)}">${esc(p.title)} — ৳${toBn(p.price)}</option>`).join('')}</select></label>`; $('#lpSwap').onchange = (e) => { if (e.target.value) renderLp(lp.id, { swap: e.target.value }).then(() => { const o = $('#lpOrder'); if (o) o.scrollIntoView(); }); }; }).catch(() => {});
  cp = couponBox($('#lpCpn'), { S: C().S, uid: C().user && C().user.uid, getSub: subOf, getItems: () => lines().map((x) => ({ id: x.p.id, qty: x.qty, price: x.p.price })), onChange: (d) => { disc = d; sum(false); } });
  const bump = () => { const b = $('#q0'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); };
  $$('[data-m]').forEach((b) => b.onclick = () => { qty[0] = Math.max(1, qty[0] - 1); sum(); bump(); });
  $$('[data-p]').forEach((b) => b.onclick = () => { if (qty[0] >= maxOf(main)) return toast(`সর্বোচ্চ ${toBn(maxOf(main))}টি`, 'bad'); qty[0] += 1; sum(); bump(); });
  $$('[data-x]').forEach((cb) => cb.onchange = () => { const k = +cb.dataset.x; qty[k] = cb.checked ? 1 : 0; cb.closest('.lpg-line').classList.toggle('on', cb.checked); if (cb.checked && !preview) pixel.addToCart(all[k], 1); sum(); });
  // each field turns green when it is right; the steps above light up as the form fills
  const okOf = { lpN: (v) => v.trim().length >= 2, lpP: (v) => !!normalizePhone(v), lpD: (v) => v.trim().length >= 2, lpA: (v) => v.trim().length >= 8 };
  const check = () => {
    let n = 0;
    for (const [fid, ok] of Object.entries(okOf)) { const good = ok($('#' + fid).value); $('#' + fid).closest('.lpg-f').classList.toggle('good', good); if (good) n++; }
    $$('.lpg-steps li').forEach((li) => li.classList.toggle('on', +li.dataset.s === 1 || (+li.dataset.s === 2 && n > 0) || (+li.dataset.s === 3 && n === 4)));
  };
  Object.keys(okOf).forEach((fid) => $('#' + fid).addEventListener('input', check));
  $('#lpD').addEventListener('input', () => sum());
  check();
  if (!preview) watchLead(C().S, $('#lpN'), $('#lpP'), () => ({ title: lines().map((x) => x.p.title).join(', '), value: subOf() + feeNow(), src: lp.id }));
  let started = false;
  $$('#lpOrder input, #lpOrder textarea').forEach((el) => el.addEventListener('focus', () => {
    if (started || preview) return; started = true;
    pixel.checkout(lines().map((x) => ({ id: x.p.id, qty: x.qty, price: x.p.price })), subOf() + feeNow());
    an.checkoutStarted();
  }));
  bindAgree(document);
  $('#lpGo').onclick = once($('#lpGo'), async () => {
    if (!agreed(document, toast)) return;
    if (preview) return toast('প্রিভিউতে অর্ডার হয় না', 'bad');
    const bad = Object.keys(okOf).find((fid) => !okOf[fid]($('#' + fid).value));
    if (bad) { $('#' + bad).focus(); $('#' + bad).closest('.lpg-f').classList.add('shake'); setTimeout(() => $('#' + bad).closest('.lpg-f').classList.remove('shake'), 500); }
    const items = lines().map((x) => ({ id: x.p.id, title: x.p.title, qty: x.qty, price: x.p.price }));
    const o = await placeGuestOrder({ name: $('#lpN').value.trim(), phone: normalizePhone($('#lpP').value), district: $('#lpD').value.trim(), address: $('#lpA').value.trim(), items, fee: feeNow(), src: lp.id, ...cp.get() });
    if (!o) return;
    stopLp();
    if (lp.abOn) an.hit('lo' + ab + '_' + lp.id, { always: true });
    orderDone(o, root);
    confetti(color);
  });
}

// the 3D book follows the pointer; cards fade in as they scroll into view; the sticky bar hides
// while the order form is on screen; the saving counts up once
function bindMotion(save) {
  const stage = $('#lpStage');
  const bk = $('#lpBook');
  if (stage && bk && !calm()) {
    let raf = 0;
    const tilt = (x, y) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { bk.style.setProperty('--ry', `${-24 + x * 34}deg`); bk.style.setProperty('--rx', `${6 - y * 14}deg`); }); };
    const move = (e) => { const r = stage.getBoundingClientRect(); const t = e.touches ? e.touches[0] : e; tilt(Math.max(0, Math.min(1, (t.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (t.clientY - r.top) / r.height))); stage.classList.add('live'); };
    const rest = () => { stage.classList.remove('live'); bk.style.removeProperty('--ry'); bk.style.removeProperty('--rx'); };
    stage.addEventListener('pointermove', move);
    stage.addEventListener('touchmove', move, { passive: true });
    stage.addEventListener('pointerleave', rest);
    stage.addEventListener('touchend', rest);
  }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  $$('.lpg .rv').forEach((el) => (calm() ? el.classList.add('in') : io.observe(el)));
  const bar = $('#lpBar'); const order = $('#lpOrder'); const hero = $('.lpg-copy .lpg-cta');
  let seen = { order: false, hero: true };
  const io2 = new IntersectionObserver((es) => { es.forEach((e) => { if (e.target === order) seen.order = e.isIntersecting; if (e.target === hero) seen.hero = e.isIntersecting; }); if (bar) bar.classList.toggle('show', !seen.order && !seen.hero); }, { threshold: 0, rootMargin: '0px 0px -45% 0px' });
  if (order) io2.observe(order); if (hero) io2.observe(hero);
  cleanups.push(() => io.disconnect(), () => io2.disconnect());
  const sv = $('#lpSave');
  if (sv && save) {
    if (calm()) { sv.textContent = fmtTk(save); return; }
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 1200); sv.textContent = fmtTk(save * (1 - Math.pow(1 - k, 3))); if (k < 1 && document.body.contains(sv)) requestAnimationFrame(step); };
    setTimeout(() => requestAnimationFrame(step), 400);
  }
}

// a small celebration when the order is placed
function confetti(color) {
  if (calm()) return;
  const box = document.createElement('div');
  box.className = 'lpg-confetti';
  const cols = [color, '#f59e0b', '#ec4899', '#22c55e', '#3b82f6', '#a855f7'];
  box.innerHTML = Array.from({ length: 70 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${cols[i % cols.length]};animation-delay:${Math.random() * 0.5}s;animation-duration:${1.8 + Math.random() * 1.4}s;--r:${Math.random() * 720 - 360}deg;--x:${Math.random() * 160 - 80}px"></i>`).join('');
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 4000);
}
