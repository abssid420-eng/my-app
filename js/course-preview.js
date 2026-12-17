// A course before buying: open to everyone without logging in. The intro video and the free lessons
// (video, sheet, sample questions) work right here; a locked lesson opens the buying window.
import { $, $$, esc, toBn, toast, modal, ic, icon, once, embedUrl, fmtDate } from './ui.js';
import { payDirect } from './directpay.js';
import { LEVELS, CTYPES, outlineOf, flat, priceNow, oldPrice, couponId } from './course-data.js';
import * as pixel from './pixel.js';
import { isReferCode } from './coupon.js';
import { qText, qOpt, qExpl } from './course-extra.js';
import { courseCard, tick } from './course.js';
import { normalizePhone } from './store.js';
import { freeDays, freeDaysLine } from './perks.js';
import { hhmm, PLAY, ratingHtml } from './course-room.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const stars = (n) => `<span class="stars">${'★'.repeat(Math.round(n))}<i>${'★'.repeat(5 - Math.round(n))}</i></span>`;
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
const canPlay = (l) => l.free && (l.video || l.pdfUrl || (l.quiz || []).length);

export async function salesPage(C, c, reopen) {
  pixel.viewProduct({ ...c, price: priceNow(c) }, 'course');
  const secs = outlineOf(c);
  const all = flat(secs);
  const [reviews, others] = await Promise.all([C.S.list('courseReviews', 'cid', c.id).catch(() => []), c.includes && c.includes.length ? C.S.listCached('courses', 'published', true).catch(() => []) : []]);
  const rv = reviews.filter((r) => !r.hidden).sort((a, b) => b.at - a.at);
  const avg = rv.length ? rv.reduce((a, r) => a + r.stars, 0) / rv.length : 0;
  const inc = (c.includes || []).map((i) => others.find((x) => x.id === i)).filter(Boolean);
  const free = all.filter(canPlay);
  let coupon = null;
  const price = () => (coupon ? coupon.price : priceNow(c));
  const base = () => Math.max(c.mrp || 0, c.price || 0);
  const off = () => (base() > price() ? Math.round(((base() - price()) / base()) * 100) : 0);
  const priceHtml = () => `<b class="cp-now">${price() ? fmtTk(price()) : 'ফ্রি'}</b>${off() ? ` <s>${fmtTk(base())}</s> <span class="cp-off">${toBn(off())}% ছাড়</span>` : ''}`;
  const buyText = () => (price() ? `কোর্সটি কিনুন — ${fmtTk(price())}` : 'ফ্রিতে এনরোল করুন');
  const facts = [[ic('video'), `${toBn(all.length || c.lessonsCount || 0)}টি ক্লাস`], c.hours ? [ic('clock'), `${toBn(c.hours)} ঘণ্টা`] : null, all.some((l) => l.hasPdf) ? [ic('file'), `${toBn(all.filter((l) => l.hasPdf).length)}টি লেকচার শিট`] : null, all.some((l) => l.hasQuiz) ? [ic('exam'), `${toBn(all.filter((l) => l.hasQuiz).length)}টি পরীক্ষা`] : null, c.type === 'live' ? [ic('calendar'), 'লাইভ ক্লাস'] : null, c.certificate ? [ic('medal'), 'সার্টিফিকেট'] : null].filter(Boolean);
  const list = (title, arr) => ((arr || []).length ? `<div class="card"><h3>${title}</h3><ul class="bk-hl two">${arr.map((h) => `<li>${ic('check')} ${esc(h)}</li>`).join('')}</ul></div>` : '');
  const lesson = (l) => {
    const open = canPlay(l);
    const bits = [l.dur ? [ic('clock'), hhmm(l.dur)] : null, l.hasPdf ? [ic('file'), 'শিট'] : null, l.hasQuiz ? [ic('exam'), 'পরীক্ষা'] : null, l.hasTask ? [ic('edit'), 'লিখিত'] : null].filter(Boolean);
    return `<button type="button" class="cp-les ${open ? 'open' : 'lock'}" data-l="${esc(l.id)}"><span class="st">${open ? PLAY : ic('lock')}</span><span class="grow"><b>${esc(l.title)}</b><small>${bits.map(([i, t]) => `<span>${i} ${t}</span>`).join('')}</small></span>${open ? '<em>ফ্রি</em>' : ''}</button>`;
  };
  const tiles = facts.slice(0, 4).map(([i, t]) => `<div class="cp-tile"><span>${i}</span><b>${t}</b></div>`).join('');
  const freeStrip = free.length ? `<div class="card cp-free"><div class="row-between"><h3>${ic('unlock')} ফ্রিতে দেখে নাও</h3><span class="chip ok">${toBn(free.length)}টি ফ্রি</span></div><p class="small muted">লগইন ছাড়াই দেখো।</p><div class="cp-fs">${free.map((l) => `<button type="button" class="cp-les cp-fc open" data-l="${esc(l.id)}"><span class="st">${l.video ? PLAY : ic('file')}</span><span class="grow"><b>${esc(l.title)}</b><small>${[l.dur ? `<span>${ic('clock')} ${hhmm(l.dur)}</span>` : '', l.hasPdf ? `<span>${ic('file')} শিট</span>` : '', l.hasQuiz ? `<span>${ic('exam')} পরীক্ষা</span>` : ''].join('')}</small></span></button>`).join('')}</div></div>` : '';
  const steps = !c.demo && priceNow(c) ? `<div class="card cp-steps"><h3>কীভাবে ভর্তি হবে</h3><ol><li><b>১</b><span>"কোর্সটি কিনুন" চাপো। লগইন না থাকলে অ্যাকাউন্ট খুলে নাও।</span></li><li><b>২</b><span>ওয়ালেটে টাকা থাকলে সাথে সাথে কোর্স খুলে যাবে।</span></li><li><b>৩</b><span>${(C.settings || {}).sslOn ? 'টাকা না থাকলে বিকাশ, নগদ বা কার্ডে সরাসরি পেমেন্ট করো।' : 'টাকা না থাকলে বিকাশ, নগদ বা রকেটে পাঠিয়ে TrxID দাও।'}</span></li></ol></div>` : '';
  const buyable = !c.demo;

  C.root.innerHTML = `<div class="cp">
    <div class="cp-main">
      <div class="cp-player" id="cpPlay"></div>
      <section class="cp-hero"><span class="cp-chips">${c.level ? `<span>${esc(LEVELS[c.level] || c.level)}</span>` : ''}${c.subject ? `<span>${esc(c.subject)}</span>` : ''}<span>${CTYPES[c.type || 'recorded']}</span>${c.badge ? `<span class="hot">${esc(c.badge)}</span>` : ''}</span>
        <h2>${esc(c.title)}</h2><p class="cp-by">${c.teacher ? `${ic('user')} ${esc(c.teacher)}` : ''}${rv.length ? `<span class="cp-rate">${stars(avg)} <b>${toBn(avg.toFixed(1))}</b> (${toBn(rv.length)})</span>` : ''}</p>
        ${tiles ? `<div class="cp-tiles">${tiles}</div>` : ''}
        ${c.salePrice && c.saleUntil > Date.now() ? `<p class="cp-offer">${ic('clock')} অফার শেষ হতে <b data-cd="${c.saleUntil}"></b></p>` : ''}
        <div class="cp-cta">${free.length ? `<button class="btn" id="fp">${PLAY} ফ্রি প্রিভিউ দেখুন</button>` : ''}${c.trailer ? `<button class="btn ghost" id="tr">${ic('video')} পরিচিতি ভিডিও</button>` : ''}<button class="btn ghost" id="shr">${ic('send')} শেয়ার</button></div></section>
      ${facts.length ? `<div class="card cp-get"><h3>এই কোর্সে যা পাবে</h3><ul>${facts.map(([i, t]) => `<li><span>${i}</span>${t}</li>`).join('')}</ul><p>${ic('check')} পেমেন্টের সাথে সাথে চালু · ${ic('lock')} নিরাপদ পেমেন্ট · ${ic('chat')} WhatsApp সাপোর্ট</p></div>` : ''}
      ${freeStrip}
      ${secs.length ? `<div class="card cp-cur"><h3>কোর্স কারিকুলাম</h3><p class="small muted">${toBn(secs.length)}টি অধ্যায় · ${toBn(all.length)}টি ক্লাস${all.some((l) => l.dur) ? ` · ${hhmm(all.reduce((a, l) => a + (l.dur || 0), 0))}` : ''}${free.length ? ` · ${toBn(free.length)}টি ফ্রিতে দেখা যায়` : ''}</p>${secs.map((s, i) => `<details class="sec cp-sec" ${i === 0 || s.lessons.some(canPlay) ? 'open' : ''}><summary><span class="grow">${esc(s.t || 'ক্লাস')}</span><small class="muted">${toBn(s.lessons.length)}টি${s.lessons.some((l) => l.dur) ? ` · ${hhmm(s.lessons.reduce((a, l) => a + (l.dur || 0), 0))}` : ''}</small></summary>${s.lessons.map(lesson).join('')}</details>`).join('')}</div>` : ''}${steps}
      ${inc.length ? `<div class="card"><h3>এই প্যাকেজে যা আছে (${toBn(inc.length)}টি কোর্স)</h3><div class="course-grid">${inc.map(courseCard).join('')}</div></div>` : ''}
      ${list('এই কোর্সে যা শিখবে', c.highlights)}${list('কাদের জন্য', c.forWhom)}${list('শুরু করতে যা লাগবে', c.requirements)}
      ${c.desc ? `<div class="card"><h3>কোর্স সম্পর্কে</h3><p class="pre">${esc(c.desc)}</p></div>` : ''}
      ${c.routine || safeUrl(c.routinePdf) ? `<div class="card"><h3>ক্লাস রুটিন</h3>${c.routine ? `<p class="pre">${esc(c.routine)}</p>` : ''}${safeUrl(c.routinePdf) ? `<a class="btn small ghost" href="${esc(c.routinePdf)}" target="_blank" rel="noopener">${ic('download')} রুটিন / সিলেবাস PDF</a>` : ''}</div>` : ''}
      ${c.teacher ? `<div class="card teacher-card">${c.teacherPhoto ? `<img src="${esc(c.teacherPhoto)}" alt="">` : `<span class="tc-ph">${icon('user')}</span>`}<div><h3>${esc(c.teacher)}</h3><p class="pre small">${esc(c.teacherBio || 'কোর্স ইন্সট্রাক্টর')}</p></div></div>` : ''}
      <div class="cp-rv"><h3>শিক্ষার্থীদের রিভিউ</h3>${rv.length ? ratingHtml(rv) : '<div class="card"><p class="muted small">এখনো রিভিউ নেই। ভর্তি হয়ে প্রথম রিভিউটা তুমিই দাও।</p></div>'}</div>
      ${(c.faq || []).length ? `<div class="card"><h3>সাধারণ প্রশ্ন</h3>${c.faq.map((f) => `<details class="sec"><summary>${esc(f.q)}</summary><p class="pre">${esc(f.a)}</p></details>`).join('')}</div>` : ''}
    </div>
    <aside class="cp-side"><div class="card">
      ${c.demo ? '<p class="muted">নমুনা কোর্স — শুধু দেখার জন্য।</p>' : `<div class="cp-price" data-price>${priceHtml()}</div>
      ${c.salePrice && c.saleUntil > Date.now() ? `<p class="small">অফার শেষ হতে <b data-cd="${c.saleUntil}"></b></p>` : ''}
      <button class="btn big block" data-buy>${buyText()}</button>
      ${priceNow(c) ? '<div class="cp-cpn"><input class="input" id="cpnIn" placeholder="প্রোমো কোড" maxlength="20"><button class="btn small ghost" id="cpnGo">প্রয়োগ</button></div>' : ''}`}
      ${freeDays(c) && priceNow(c) ? `<p class="sub-perk">${ic('gift')} ${freeDaysLine(c, 'ভর্তি হলেই')}</p>` : ''}
      <ul class="cp-list">${facts.map(([, t]) => `<li>${ic('check')} ${t}</li>`).join('')}</ul></div></aside>
  </div>
  ${buyable ? `<div class="buybar cp-bar"><div class="grow" data-price>${priceHtml()}</div><button class="btn" data-buy>${price() ? 'ভর্তি হোন' : 'ফ্রি শুরু'}</button></div>` : ''}`;

  // ---------- the player at the top ----------
  const stage = $('#cpPlay', C.root);
  const frame = (url) => { const src = embedUrl(url); return src ? `<div class="video-box"><iframe ${src.includes('youtube') ? 'sandbox="allow-scripts allow-same-origin allow-presentation"' : ''} src="${esc(src)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : (safeUrl(url) ? `<p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">${ic('play')} ভিডিও খুলুন</a></p>` : ''); };
  const cover = () => {
    const first = free.find((l) => l.video);
    stage.innerHTML = `<button type="button" class="cp-cover" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.trailer || first ? `<span class="cp-play">${icon('play')}</span><em>${c.trailer ? 'কোর্স পরিচিতি দেখুন' : 'ফ্রি ক্লাস দেখুন'}</em>` : icon('video')}</button>`;
    $('.cp-cover', stage).onclick = () => { if (c.trailer) stage.innerHTML = frame(c.trailer); else if (first) play(first); };
  };
  function quiz(el, qs) {
    el.innerHTML = `<h4>নমুনা প্রশ্ন (${toBn(qs.length)}টি)</h4>${qs.map((q, i) => `<div class="cp-q"><div class="pre"><b>${toBn(i + 1)}.</b> ${qText(q)}</div>${q.o.map((_, j) => `<button type="button" class="cp-opt" data-q="${i}" data-o="${j}">${qOpt(q, j)}</button>`).join('')}<div class="cp-ex" hidden>${q.e ? qExpl(q) : ''}</div></div>`).join('')}`;
    $$('.cp-opt', el).forEach((b) => b.onclick = () => {
      const q = qs[+b.dataset.q]; const box = b.closest('.cp-q');
      $$('.cp-opt', box).forEach((x) => { x.disabled = true; if (+x.dataset.o === q.a) x.classList.add('ok'); });
      if (+b.dataset.o !== q.a) b.classList.add('bad');
      if (q.e) $('.cp-ex', box).hidden = false;
    });
  }
  function play(l) {
    stage.innerHTML = `<div class="cp-now-head"><span class="chip ok">ফ্রি ক্লাস</span> <b>${esc(l.title)}</b></div>${l.video ? frame(l.video) : ''}
      ${safeUrl(l.pdfUrl) ? `<p><a class="btn small ghost" href="${esc(l.pdfUrl)}" target="_blank" rel="noopener">${ic('file')} লেকচার শিট খুলুন</a></p>` : ''}<div class="cp-quiz"></div>`;
    if ((l.quiz || []).length) quiz($('.cp-quiz', stage), l.quiz);
    $$('.cp-les', C.root).forEach((x) => x.classList.toggle('on', x.dataset.l === l.id));
    stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- coupons ----------
  const redraw = () => { $$('[data-price]', C.root).forEach((x) => { x.innerHTML = priceHtml(); }); $$('aside [data-buy]', C.root).forEach((x) => { x.textContent = buyText(); }); };
  async function applyCoupon(raw) {
    if (C.needLogin(`#/course/${c.id}`, 'কুপন ব্যবহার করতে লগইন করো')) return false;
    const code = couponId(raw);
    let d = code ? await C.S.getOne('courseCoupons', code).catch(() => null) : null;
    // a friend's refer code also takes the refer discount off a course
    if (!d && isReferCode(code)) {
      const r = await C.S.getOne('coupons', code).catch(() => null);
      // a percentage once it is switched on (config/app.refPct, the same sum as the database rule)
      const share = Number((C.settings || {}).refPct) || 0;
      const cut = share > 0 ? Math.floor(((c.price || 0) * share) / 100) : Math.round((C.settings || {}).refDisc ?? 30);
      if (r && r.ref && r.ref !== C.user.uid && r.active !== false && (C.settings || {}).refOn !== false && (c.price || 0) > cut) d = { cid: c.id, price: c.price - cut, ref: true };
    }
    if (!d || d.cid !== c.id || (d.until && d.until < Date.now())) { toast('এই কোর্সে কুপনটি চলবে না', 'bad'); return false; }
    coupon = { code, price: d.price, ref: d.ref }; redraw(); toast('কুপন যোগ হয়েছে', 'ok');
    return true;
  }

  // ---------- buying: everything in one window ----------
  async function buy(lockedTitle) {
    sessionStorage.setItem('orbit_buy', c.id); // if a login is needed first, this window opens again
    if (C.needLogin(`#/course/${c.id}`, 'কোর্স নিতে আগে লগইন করো বা অ্যাকাউন্ট খোলো')) return;
    sessionStorage.removeItem('orbit_buy');
    await C.refreshWallet().catch(() => {});
    const tops = await C.S.myTopups(C.user.uid).catch(() => []);
    const md = modal(`<h2>${lockedTitle ? `${ic('lock')} পুরো কোর্সটি আনলক করুন` : 'কোর্সে ভর্তি'}</h2>${lockedTitle ? `<p class="muted small">"${esc(lockedTitle)}" ক্লাসটি ভর্তি হলে খুলবে।</p>` : ''}<p><b>${esc(c.title)}</b></p><div id="coBody"></div>`);
    const body = $('#coBody', md.el);
    const draw = () => {
      const w = C.wallet() || { balance: 0 };
      const have = (w.balance || 0) + (w.bonus || 0);
      const amt = price(); const short = Math.max(0, amt - have);
      const waiting = tops.filter((t) => t.status === 'open');
      const info = (C.settings || {}).payInfo || (C.settings || {}).payNote || '';
      body.innerHTML = `<div class="cp-price">${priceHtml()}</div>
        ${freeDays(c) && amt ? `<p class="sub-perk">${ic('gift')} ${freeDaysLine(c)}</p>` : ''}
        ${priceNow(c) ? `<div class="cp-cpn"><input class="input" id="coC" placeholder="প্রোমো কোড" maxlength="20" value="${esc(coupon ? coupon.code : '')}"><button class="btn small ghost" id="coCgo">প্রয়োগ</button></div>` : ''}
        ${amt ? `<p class="small">ওয়ালেটে আছে <b>${fmtTk(have)}</b></p>` : ''}
        ${!short ? `<button class="btn big block" id="coBuy">${ic('unlock')} ${amt ? `${fmtTk(amt)} দিয়ে কিনে আনলক করুন` : 'ফ্রিতে এনরোল করুন'}</button>`
          : (C.settings || {}).sslOn && C.S.startRecharge ? `<div class="cp-pay"><button class="btn big block" id="coSsl">${ic('card')} ${fmtTk(amt)} পেমেন্ট করো</button><p class="muted small">বিকাশ · নগদ · রকেট · কার্ড। তোমার ওয়ালেটের টাকা যেমন আছে তেমনই থাকবে।</p></div>`
          : `${waiting.length ? `<div class="cp-wait">${ic('clock')} ${fmtTk(waiting.reduce((a, t) => a + t.amount, 0))} রিচার্জের রিকোয়েস্ট চেক চলছে। টাকা যোগ হলে নোটিফিকেশন পাবে, তারপর এখানে এসে কিনো।</div>` : ''}
          <div class="cp-pay"><p><b>ধাপ ১:</b> নিচের নম্বরে <b>${fmtTk(short)}</b> পাঠাও</p><div class="payinfo">${info ? esc(info).replace(/\n/g, '<br>') : 'পেমেন্ট নম্বর এখনো দেওয়া হয়নি — আমাদের সাথে যোগাযোগ করো।'}</div>
          <p><b>ধাপ ২:</b> কোথা থেকে পাঠালে জানাও</p>
          <div class="form-row"><label class="field"><span>মাধ্যম</span><select class="input" id="coW"><option>বিকাশ</option><option>নগদ</option><option>রকেট</option></select></label><label class="field"><span>কত টাকা</span><input class="input" id="coA" type="number" min="10" value="${Math.max(10, short)}"></label></div>
          <div class="form-row"><label class="field"><span>যে নম্বর থেকে পাঠিয়েছ</span><input class="input" id="coF" type="tel" inputmode="tel" placeholder="01XXXXXXXXX"></label><label class="field"><span>TrxID</span><input class="input" id="coT" maxlength="30"></label></div>
          <button class="btn big block" id="coPay">${ic('send')} চেকের জন্য পাঠাও</button></div>`}`;
      if ($('#coCgo', body)) $('#coCgo', body).onclick = once($('#coCgo', body), async () => { if (await applyCoupon($('#coC', body).value)) draw(); });
      if ($('#coSsl', body)) $('#coSsl', body).onclick = once($('#coSsl', body), async () => {
        await payDirect(C, { price: amt, title: esc(c.title), back: `#/course/${c.id}`, done: 'কোর্স খুলে গেছে!', note: { title: 'ভর্তি সম্পন্ন', body: `“${c.title}” খুলে গেছে।` },
          run: { type: 'purchase', args: { uid: C.user.uid, ref: `course_${c.id}`, price: amt, note: `কোর্স: ${c.title} (সরাসরি পেমেন্ট)`, coupon: (coupon && coupon.code) || null, subDays: freeDays(c), create: coupon && coupon.ref ? [{ col: 'courseRefs', id: `${c.id}_${C.user.uid}`, data: { cid: c.id, uid: C.user.uid, code: coupon.code } }] : [] } } });
      });
      if ($('#coPay', body)) $('#coPay', body).onclick = once($('#coPay', body), async () => {
        const amount = Math.round(+$('#coA', body).value); const trx = $('#coT', body).value.trim(); const from = normalizePhone($('#coF', body).value);
        const key = (x) => String(x || '').replace(/\s/g, '').toUpperCase();
        if (!amount || amount < 10) return toast('টাকার পরিমাণ লেখো', 'bad');
        if (!from) return toast('যে নম্বর থেকে পাঠিয়েছ সেটা লেখো', 'bad');
        if (trx.length < 6) return toast('ট্রানজেকশন আইডি লেখো', 'bad');
        if (tops.some((t) => t.status !== 'rejected' && key(t.trx) === key(trx))) return toast('এই ট্রানজেকশন আইডি দিয়ে আগেই রিকোয়েস্ট পাঠানো হয়েছে।', 'bad');
        try {
          const t = { uid: C.user.uid, name: C.profile.name || '', phone: C.profile.phone || '', amount, way: $('#coW', body).value, from, trx };
          await C.S.requestTopup(t);
          tops.push({ ...t, status: 'open', at: Date.now() });
          toast('রিকোয়েস্ট পাঠানো হয়েছে', 'ok'); draw();
        } catch (e) { toast(e.message, 'bad'); }
        return null;
      });
      if ($('#coBuy', body)) $('#coBuy', body).onclick = once($('#coBuy', body), async () => {
        try {
          await C.S.purchase({ uid: C.user.uid, ref: `course_${c.id}`, price: amt, note: `কোর্স: ${c.title}`, coupon: coupon && coupon.code, subDays: freeDays(c),
            create: coupon && coupon.ref ? [{ col: 'courseRefs', id: `${c.id}_${C.user.uid}`, data: { cid: c.id, uid: C.user.uid, code: coupon.code } }] : [] });
          await C.refreshWallet(); pixel.purchase([{ id: c.id, qty: 1, price: amt }], amt, 'course');
          C.S.notify(C.user.uid, 'ভর্তি সম্পন্ন', `“${c.title}” খুলে গেছে।`, `#/course/${c.id}`).catch(() => {});
          md.close(); toast('কোর্স খুলে গেছে! "আমার কোর্স"-এও যোগ হলো।', 'ok'); C.reload();
        } catch (e) { toast(e.message, 'bad'); }
      });
    };
    draw();
  }

  cover(); tick();
  $$('[data-c]', C.root).forEach((b) => b.onclick = () => C.go(`#/course/${b.dataset.c}`));
  $$('.cp-les', C.root).forEach((b) => b.onclick = () => { const l = all.find((x) => x.id === b.dataset.l); if (canPlay(l)) play(l); else if (buyable) buy(l.title); });
  $$('[data-buy]', C.root).forEach((b) => b.onclick = () => buy());
  if ($('#cpnGo', C.root)) $('#cpnGo', C.root).onclick = once($('#cpnGo', C.root), () => applyCoupon($('#cpnIn', C.root).value));
  if ($('#tr', C.root)) $('#tr', C.root).onclick = () => { stage.innerHTML = frame(c.trailer); stage.scrollIntoView({ behavior: 'smooth' }); };
  if ($('#fp', C.root)) $('#fp', C.root).onclick = () => play(free.find((l) => l.video) || free[0]);
  $('#shr', C.root).onclick = async () => { const url = `${location.origin}${location.pathname}#/course/${c.id}`; try { if (navigator.share) await navigator.share({ title: c.title, url }); else { await navigator.clipboard.writeText(url); toast('লিংক কপি হয়েছে', 'ok'); } } catch { /* closed */ } };
  // back from logging in: carry on where the buyer was
  if (reopen && C.user && buyable) buy();
}
