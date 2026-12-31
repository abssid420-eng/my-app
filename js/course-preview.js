import { onlineBonus } from './ui.js';
// A course before buying: open to everyone without logging in. The intro video and the free lessons
// (video, sheet, sample questions) work right here; a locked lesson opens the buying window.
import { $, $$, esc, toBn, toast, modal, ic, icon, once, embedUrl, fmtDate } from './ui.js';
import { payDirect } from './directpay.js';
import { inApp, appNote } from './playapp.js';
import { LEVELS, CTYPES, outlineOf, flat, classCount, isExamOnly, flashOn, priceNow, oldPrice, couponId, courseRef, billingText, certOf } from './course-data.js';
import * as pixel from './pixel.js';
import { isReferCode, promoOf, courseSale } from './coupon.js';
import { qText, qOpt, qExpl } from './course-extra.js';
import { courseCard, tick } from './course.js';
import { freeDays, freeDaysLine } from './perks.js';
import { hhmm, PLAY, ratingHtml } from './course-room.js';
import { ORG } from './config.js';
import { isEn, followVersion } from './i18n.js';
import { featured, testimonialsHtml, wireTestimonials } from './testimonials.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const stars = (n) => `<span class="stars">${'★'.repeat(Math.round(n))}<i>${'★'.repeat(5 - Math.round(n))}</i></span>`;
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
const canPlay = (l) => l.free && (l.video || l.pdfUrl || (l.quiz || []).length);

export async function salesPage(C, c, reopen, readyReviews) {
  // a course with an English Version keeps its English texts in c.en; the English app shows those
  if (isEn() && c.en) c = { ...c, ...c.en };
  pixel.viewProduct({ ...c, price: priceNow(c) }, 'course');
  const secs = outlineOf(c);
  const all = flat(secs);
  const [reviews, others] = await Promise.all([readyReviews ? Promise.resolve(readyReviews) : C.S.list('courseReviews', 'cid', c.id).catch(() => []), c.includes && c.includes.length ? C.S.listCached('courses', 'published', true).catch(() => []) : []]);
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
  // what the course holds, counted once: classes (video lessons), exams, chapters, hours
  const nClass = classCount(all) || c.lessonsCount || 0;
  const isBank = (l) => !!(l.b || l.qpool || l.bank);
  const nExam = all.filter((l) => l.hasQuiz && !isBank(l)).length;
  const nBank = all.filter(isBank).reduce((a2, l) => a2 + (l.n || l.qcount || 0), 0);
  const chapters = secs.filter((s) => s.lessons.some((l) => !isExamOnly(l)));
  const stats = [[ic('video'), toBn(nClass), 'ভিডিও ক্লাস'], nExam ? [ic('exam'), toBn(nExam), 'পরীক্ষা'] : null, chapters.length > 1 ? [ic('layers'), toBn(chapters.length), 'অধ্যায়'] : null,
    nBank ? [ic('layers'), toBn(nBank.toLocaleString('en-US')), 'প্রশ্নব্যাংক'] : null, c.hours ? [ic('clock'), toBn(c.hours), 'ঘণ্টা'] : null, all.some((l) => l.hasPdf) ? [ic('file'), toBn(all.filter((l) => l.hasPdf).length), 'লেকচার শিট'] : null].filter(Boolean).slice(0, 4);
  const perks = [c.type === 'live' ? [ic('calendar'), 'লাইভ ক্লাস'] : null, certOf(c) ? [ic('medal'), 'সার্টিফিকেট'] : null, [ic('unlock'), 'পেমেন্টের সাথে সাথে চালু'], [ic('chat'), 'WhatsApp সাপোর্ট']].filter(Boolean);
  const list = (title, arr, cls = '') => ((arr || []).length ? `<div class="card cp2-list ${cls}"><h3>${title}</h3><ul>${arr.map((h) => `<li>${ic('check')} <span>${esc(h)}</span></li>`).join('')}</ul></div>` : '');
  // "what you will learn" is left out when it only repeats the chapter names of the curriculum
  const secText = secs.map((x) => x.t || '').join(' ');
  const learn = (c.highlights || []).filter((h) => !secText.includes(h));
  const lesson = (l) => {
    const open = canPlay(l); const ex = isExamOnly(l);
    const bits = [isBank(l) ? [ic('layers'), `${toBn(l.n || l.qcount || 0)}টি প্রশ্ন থেকে নিজের পছন্দমতো পরীক্ষা`] : ex ? [ic('exam'), 'পূর্ণাঙ্গ পরীক্ষা'] : [ic('video'), 'ভিডিও ক্লাস'], l.dur ? [ic('clock'), hhmm(l.dur)] : null, l.hasPdf ? [ic('file'), 'শিট'] : null, !ex && l.hasQuiz ? [ic('exam'), 'পরীক্ষা'] : null, l.hasTask ? [ic('edit'), 'লিখিত'] : null].filter(Boolean);
    return `<button type="button" class="cp-les ${open ? 'open' : 'lock'} ${ex ? 'exam' : ''}" data-l="${esc(l.id)}"><span class="st">${open ? PLAY : ex ? ic('exam') : ic('lock')}</span><span class="grow"><b>${esc(l.title)}</b><small>${bits.map(([i, t]) => `<span>${i} ${t}</span>`).join('')}</small></span>${open ? '<em>ফ্রি</em>' : ''}</button>`;
  };
  const secMeta = (x) => { const k = x.lessons.filter((l) => !isExamOnly(l)).length; const e = x.lessons.filter((l) => l.hasQuiz && !isBank(l)).length; const q = x.lessons.filter(isBank).reduce((a2, l) => a2 + (l.n || l.qcount || 0), 0); return [k ? `${toBn(k)}টি ক্লাস` : '', e ? `${toBn(e)}টি পরীক্ষা` : '', q ? `${toBn(q.toLocaleString('en-US'))}টি প্রশ্ন · ${toBn(x.lessons.length)}টি অধ্যায়` : ''].filter(Boolean).join(' · '); };
  let chapNo = 0;
  const secHtml = (x, i) => { const isCh = x.lessons.some((l) => !isExamOnly(l)); if (isCh) chapNo++;
    return `<details class="sec cp-sec" ${i === 0 || x.lessons.some(canPlay) ? 'open' : ''}><summary><i class="cp2-n ${isCh ? '' : 'mt'}">${isCh ? toBn(chapNo) : ic('exam')}</i><span class="grow"><b>${esc(String(x.t || 'ক্লাস').replace(/^অধ্যায়\s*[০-৯\d]+\s*:\s*/, ''))}</b><small>${secMeta(x)}${x.lessons.some((l) => l.dur) ? ` · ${hhmm(x.lessons.reduce((a2, l) => a2 + (l.dur || 0), 0))}` : ''}</small></span><span class="cp2-chev">${ic('next')}</span></summary>${x.lessons.map(lesson).join('')}</details>`; };
  const freeStrip = free.length ? `<div class="card cp-free"><div class="row-between"><h3>${ic('unlock')} ফ্রিতে দেখে নাও</h3><span class="chip ok">${toBn(free.length)}টি ফ্রি</span></div><p class="small muted">লগইন ছাড়াই দেখো।</p><div class="cp-fs">${free.map((l) => `<button type="button" class="cp-les cp-fc open" data-l="${esc(l.id)}"><span class="st">${l.video ? PLAY : ic('file')}</span><span class="grow"><b>${esc(l.title)}</b><small>${[l.dur ? `<span>${ic('clock')} ${hhmm(l.dur)}</span>` : '', l.hasPdf ? `<span>${ic('file')} শিট</span>` : '', l.hasQuiz ? `<span>${ic('exam')} পরীক্ষা</span>` : ''].join('')}</small></span></button>`).join('')}</div></div>` : '';
  const steps = !c.demo && !c.gift && priceNow(c) ? `<div class="card cp-steps cp2-steps"><h3>কীভাবে ভর্তি হবে</h3><ol><li><b>১</b><span>"কোর্সটি কিনুন" চাপো। লগইন না থাকলে অ্যাকাউন্ট খুলে নাও।</span></li><li><b>২</b><span>বিকাশ, নগদ, রকেট বা কার্ডে পেমেন্ট করো (ওয়ালেটে টাকা থাকলে সেখান থেকেই)।</span></li><li><b>৩</b><span>সাথে সাথে কোর্স খুলে যাবে — "আমার কোর্স"-এ পাবে।</span></li></ol></div>` : '';
  const buyable = !c.demo;
  // a Combined Book course bought alone (৳2999) brings its paper's main and solution book, free, delivery free too
  const en = isEn();
  const gPaper = c.hmBook === 'p2' ? '2' : '1';
  const gPid = `gift-hm${gPaper}-${en ? 'ev' : 'bv'}`;
  const gTitle = `উপহার: উচ্চতর গণিত কম্বাইন্ড বুক ${gPaper === '1' ? '১ম' : '২য়'} পত্র — মূল বই + সমাধান বই (${en ? 'English Version' : 'বাংলা ভার্সন'})`;
  const giftBox = () => {
    const g = c.gift || {}; const ver = en ? 'ev' : 'bv';
    const nBn = gPaper === '1' ? '১ম' : '২য়'; const nEn = gPaper === '1' ? '1st' : '2nd';
    const book = (sol, price) => `<div class="cp2-gb"><img src="bookprev/hm${gPaper}${sol ? '-sol' : ''}-${ver}/cover.jpg" alt="" loading="lazy" width="96" height="136">
      <span class="cp2-gb-t"><small>${en ? 'Higher Math Combined Book' : 'উচ্চতর গণিত কম্বাইন্ড বুক'}</small><b>${en ? `${nEn} Paper · ${sol ? 'Solution Book' : 'Main Book'}` : `${nBn} পত্র · ${sol ? 'সমাধান বই' : 'মূল বই'}`}</b>
        <i>${en ? 'English Version' : 'বাংলা ভার্সন'}</i><em><s>${fmtTk(price)}</s> ${en ? 'FREE' : 'ফ্রি'}</em></span></div>`;
    const bow = '<svg class="cp2-bow" viewBox="0 0 120 56" aria-hidden="true"><path d="M60 30C44 8 18 2 14 16c-4 14 22 20 46 14z" fill="#e5484d"/><path d="M60 30c16-22 42-28 46-14 4 14-22 20-46 14z" fill="#e5484d"/><path d="M60 30C46 18 26 12 22 18c-3 6 16 12 38 12zM60 30c14-12 34-18 38-12 3 6-16 12-38 12z" fill="#b42328" opacity=".55"/><path d="M56 32l-12 24 9-3 5 3 2-24zM64 32l12 24-9-3-5 3-2-24z" fill="#c9343a"/><rect x="51" y="22" width="18" height="16" rx="6" fill="#f46b6f"/></svg>';
    return `<div class="cp2-gpart" id="cpGiftPart"><div class="cp2-gift cp2-gwrap">${bow}<span class="cp2-gift-rb">${ic('gift')} ${en ? 'Your gift' : 'তোমার উপহার'}</span>
      <b class="cp2-gift-h">${en ? `Buy this course: both ${nEn} paper books and a 2-year practice subscription, free` : `এই কোর্স কিনলেই ${nBn} পত্রের দুটো বই আর ২ বছরের সাবস্ক্রিপশন একদম ফ্রি`}</b>
      <div class="cp2-gift-bks">${book(false, g.main || 799)}${book(true, g.sol || 799)}</div>
      <div class="cp2-gsub">${ic('layers')}<span><b>${en ? '2-year Higher Math practice subscription' : '২ বছরের উচ্চতর গণিত প্র্যাকটিস সাবস্ক্রিপশন'}</b><small>${en ? 'Every board and university standard question, by chapter' : 'বোর্ড আর বিশ্ববিদ্যালয় স্ট্যান্ডার্ডের সব প্রশ্ন, অধ্যায় ধরে'}</small></span><em><s>${fmtTk(g.sub || 2000)}</s> ${en ? 'FREE' : 'ফ্রি'}</em></div>
      <div class="cp2-gtot"><span class="cp2-gtot-l"><small>${en ? 'You get gifts worth' : 'তুমি পাচ্ছ'}</small><b>${fmtTk((g.worth || 1598) + (g.sub || 2000))}<span class="cp2-gtot-u">${en ? ' in gifts' : ' সমমূল্যের উপহার'}</span></b><i>${en ? `2 books ${fmtTk(g.worth || 1598)} + subscription ${fmtTk(g.sub || 2000)}` : `২টি বই ${fmtTk(g.worth || 1598)} + সাবস্ক্রিপশন ${fmtTk(g.sub || 2000)}`}</i></span><em>${en ? 'All FREE' : 'সব ফ্রি'}</em></div>
      <small class="cp2-gift-s">${ic('truck')} ${en ? 'Delivery free too · home delivery all over Bangladesh' : 'ডেলিভারি চার্জও লাগবে না · সারাদেশে হোম ডেলিভারি'}</small></div>
      <div class="cp2-demos">
      <button type="button" class="cp2-gdemo" id="bkDemo">${ic('book')} <span><b>${en ? 'Look inside the book' : 'বইয়ের ভেতরটা দেখে নাও'}</b><small>${en ? 'The whole first chapter, free' : 'প্রথম অধ্যায় পুরোটা — ফ্রি ডেমো'}</small></span>${ic('next')}</button></div></div>
      <div class="cp2-copart" id="cpCoPart"><div class="cp2-addr" id="cpAddr"><b><span class="cp2-stepn">১</span> ${en ? 'Where should we send your free books?' : 'উপহারের বই কোন ঠিকানায় যাবে?'}</b>
        <label><span>${en ? 'Name' : 'নাম'}</span><input class="input" id="pgN" autocomplete="name" maxlength="80" placeholder="${en ? 'Your name' : 'তোমার নাম'}"></label>
        <label><span>${en ? 'Mobile number' : 'মোবাইল নম্বর'}</span><input class="input" id="pgP" type="tel" inputmode="tel" autocomplete="tel" maxlength="14" placeholder="01XXXXXXXXX"></label>
        <label><span>${en ? 'District' : 'জেলা'}</span><input class="input" id="pgD" autocomplete="address-level2" maxlength="40" placeholder="${en ? 'e.g. Dhaka' : 'যেমন ঢাকা'}"></label>
        <label><span>${en ? 'Full address' : 'পুরো ঠিকানা'}</span><textarea class="input" id="pgA" rows="2" autocomplete="street-address" maxlength="300" placeholder="${en ? 'House, road, area, police station' : 'বাড়ি, রোড, এলাকা, থানা'}"></textarea></label></div>
      <div class="cp2-gift-pay cp2-paybox"><p><span class="cp2-stepn">২</span> ${en ? 'How will you pay?' : 'কীভাবে পেমেন্ট করবে?'}</p>
        <button type="button" class="cp2-gp" data-buy><span class="cp2-bon" id="cpBon" hidden></span><b>${ic('card')} ${en ? 'Pay online now' : 'অনলাইনে পেমেন্ট করো'}</b><small>${en ? 'The course opens at once; the books come home' : 'কোর্স সাথে সাথে চালু, বই বাসায় যাবে'}</small></button>
        <button type="button" class="cp2-gp" data-hmgo="cod"><b>${ic('truck')} ${en ? 'Pay when the books arrive' : 'বই হাতে পেয়ে টাকা দাও'}</b><small>${en ? 'Cash on delivery; the course opens after delivery' : 'ক্যাশ অন ডেলিভারি — বই পৌঁছানোর পর কোর্স চালু'}</small></button></div></div>`;
  };
  // on a computer the side card stays short: price, the buy button and the gift in one line; the gift itself sits in the main column
  // two packs on a Combined Book course: this paper alone (default) or both papers together (৳4999)
  const PAIR = 4999;
  // three packs: 1st paper, 2nd paper, both together; this course's paper is chosen at first
  const own = `p${gPaper}`;
  let pack = own; let other = null;
  const otherId = c.hmBook === 'p2' ? 'hm1-course' : 'hm2-course';
  const both = () => pack === 'both';
  const pNo = () => (pack === 'p2' ? '2' : '1');
  const onePrice = (pk) => (pk === own ? price() : (other && priceNow(other)) || priceNow(c));
  const packPrice = () => (both() ? PAIR : onePrice(pack));
  const gWorth = () => { const g = c.gift || {}; const one = (g.main || 799) + (g.sol || 799) + (g.sub || 2000); return both() ? one * 2 : one; };
  const pairLess = () => onePrice('p1') + onePrice('p2') - PAIR;
  const giftAnchor = () => `<div class="cp2-anch"><span>${en ? 'Total value' : 'মোট মূল্য'} <s>${fmtTk(packPrice() + gWorth())}</s></span><b>${en ? `You save ${fmtTk(gWorth() + (both() ? pairLess() : 0))}` : `${fmtTk(gWorth() + (both() ? pairLess() : 0))} সাশ্রয়`}</b></div>`;
  const giftMini = () => {
    const g = c.gift || {}; const ver = en ? 'ev' : 'bv'; const bb = both(); const pn = pNo();
    const nBn = pn === '1' ? '১ম' : '২য়'; const nEn = pn === '1' ? '1st' : '2nd';
    const pBn = bb ? '১ম ও ২য় পত্র' : `${nBn} পত্র`; const pEn = bb ? '1st & 2nd Paper' : `${nEn} Paper`;
    const fr = en ? 'FREE' : 'ফ্রি';
    const row = (lead, t, sub, was) => `<li><span class="cp2-rc-l">${lead}</span><span class="cp2-rc-t">${t}${sub ? `<small>${sub}</small>` : ''}</span><em>${was ? `<s>${fmtTk(was)}</s>` : ''}<b class="cp2-rc-free">${fr}</b></em></li>`;
    const cov = (sol) => (bb ? ['1', '2'] : [pn]).map((n) => `<img src="bookprev/hm${n}${sol ? '-sol' : ''}-${ver}/cover.jpg" alt="" width="26" height="36" loading="lazy">`).join('');
    const oc = other && (other.lessonsCount || 0);
    const cls = bb ? (oc ? nClass + oc : 0) : pack === own ? nClass : oc; const tst = bb ? nExam * 2 : nExam;
    const k = bb ? 2 : 1;
    return `<div class="cp2-rc${bb ? ' cp2-rc-both' : ''}"><p class="cp2-rc-h">${en ? 'This pack includes' : 'এই প্যাকে যা যা পাচ্ছ'}</p><ul>
      <li class="cp2-rc-main"><span class="cp2-rc-l">${ic('video')}</span><span class="cp2-rc-t">${en ? `Video course · ${pEn}` : `ভিডিও কোর্স · ${pBn}`}<small>${cls ? (en ? `${cls} classes · ${tst} tests` : `${toBn(cls)}টি ক্লাস · ${toBn(tst)}টি পরীক্ষা`) : (en ? 'Every exercise on video' : 'প্রতিটা অনুশীলনী ভিডিওতে')}</small></span><em><b>${fmtTk(packPrice())}</b></em></li>
      ${row(cov(false), en ? `Main Book · ${pEn}` : `মূল বই · ${pBn}`, en ? `${k} book${k > 1 ? 's' : ''} · home delivery` : `${toBn(k)}টি বই · বাসায় পৌঁছে যাবে`, (g.main || 799) * k)}
      ${row(cov(true), en ? `Solution Book · ${pEn}` : `সমাধান বই · ${pBn}`, en ? `${k} book${k > 1 ? 's' : ''} · home delivery` : `${toBn(k)}টি বই · বাসায় পৌঁছে যাবে`, (g.sol || 799) * k)}
      ${row(ic('layers'), en ? 'Practice subscription' : 'প্র্যাকটিস সাবস্ক্রিপশন', en ? `2 years · ${bb ? 'both papers' : 'board and university questions'}` : `২ বছর · ${bb ? 'দুই পত্র, বোর্ড ও বিশ্ববিদ্যালয়ের প্রশ্ন' : 'বোর্ড ও বিশ্ববিদ্যালয়ের প্রশ্ন'}`, (g.sub || 2000) * k)}
      ${row(ic('truck'), en ? 'Delivery charge' : 'ডেলিভারি চার্জ', en ? 'All over Bangladesh' : 'সারাদেশে')}</ul></div>`;
  };
  const packBtn = (k, t, sub, pr, save) => `<button type="button" role="radio" data-pack="${k}" aria-checked="${pack === k}" class="${pack === k ? 'on' : ''}"><i></i><span><b>${t}</b><small>${sub}</small></span><em>${fmtTk(pr)}${save ? `<small class="cp2-pack-save">${save}</small>` : ''}</em></button>`;
  const packBox = () => `<div class="cp2-pack" role="radiogroup" aria-label="${en ? 'Choose a pack' : 'প্যাক বেছে নাও'}"><p class="cp2-pack-h">${en ? 'Choose your pack' : 'কোনটা নেবে বেছে নাও'}</p>
      ${packBtn('p1', en ? 'Higher Math 1st Paper' : 'উচ্চতর গণিত ১ম পত্র', en ? 'Course + 2 books' : 'কোর্স + ২টি বই', onePrice('p1'))}
      ${packBtn('p2', en ? 'Higher Math 2nd Paper' : 'উচ্চতর গণিত ২য় পত্র', en ? 'Course + 2 books' : 'কোর্স + ২টি বই', onePrice('p2'))}
      ${packBtn('both', en ? 'Higher Math 1st + 2nd Paper together' : 'উচ্চতর গণিত ১ম + ২য় পত্র একসাথে', en ? 'Both courses + 4 books' : 'দুই কোর্স + ৪টি বই', PAIR, en ? `${fmtTk(pairLess())} less` : `${fmtTk(pairLess())} কম`)}</div>`;



  const waUrl = `https://wa.me/88${String(ORG.whatsapp || '01940397703').replace(/\D/g, '').replace(/^88/, '')}?text=${encodeURIComponent(`আসসালামু আলাইকুম, «${c.title}» কোর্সটা কিনতে চাই — কিছু জানার আছে।\nhttps://orbitacademyonline.com/c/${c.id}`)}`;
  const nav = [secs.length ? ['cpCur', 'কারিকুলাম'] : null, c.desc || learn.length || (c.forWhom || []).length ? ['cpAbout', 'বিস্তারিত'] : null, ['cpRv', 'রিভিউ'], (c.faq || []).length ? ['cpFaq', 'প্রশ্নোত্তর'] : null].filter(Boolean);

  C.root.innerHTML = `<div class="cp cp2">
    <div class="cp-main">
      ${c.versions ? `<div class="cp2-verbar"><span class="cp2-vb-t"><b>${isEn() ? 'Choose your version' : 'তোমার ভার্সন বেছে নাও'}</b><small>${isEn() ? 'Bangla Version and English Version — both are here' : 'বাংলা ভার্সন আর English Version — দুটোই আছে'}</small></span>
        <div class="cp2-vb-seg" role="radiogroup" aria-label="ভার্সন">${[['bv', 'বাংলা ভার্সন'], ['ev', 'English Version']].map(([k, n]) => `<button type="button" role="radio" data-cver="${k}" aria-checked="${(k === 'ev') === isEn()}" class="${(k === 'ev') === isEn() ? 'on' : ''}">${n}</button>`).join('')}</div></div>` : ''}
      <div class="cp-player" id="cpPlay"></div>
      <section class="cp2-head${c.gift && c.cover ? ' cp2-headlite' : ''}"><span class="cp-chips">${c.level ? `<span>${esc(LEVELS[c.level] || c.level)}</span>` : ''}${c.subject ? `<span>${esc(c.subject)}</span>` : ''}<span>${CTYPES[c.type || 'recorded']}</span>${c.badge ? `<span class="hot">${esc(c.badge)}</span>` : ''}</span>
        <h1>${esc(c.title)}</h1>
        ${c.teacher || rv.length ? `<p class="cp-by">${c.teacher ? `${ic('user')} ${esc(c.teacher)}` : ''}${rv.length ? `<span class="cp-rate">${stars(avg)} <b>${toBn(avg.toFixed(1))}</b> (${toBn(rv.length)})</span>` : ''}</p>` : ''}
        <div class="cp2-stats">${stats.map(([i, n, t]) => `<div><span>${i}</span><b>${n}</b><small>${t}</small></div>`).join('')}</div>
        <ul class="cp2-perks">${perks.map(([i, t]) => `<li>${i} ${t}</li>`).join('')}</ul>
        <div class="cp-cta">${free.length ? `<button class="btn" id="fp">${PLAY} ফ্রি প্রিভিউ দেখুন</button>` : ''}${c.trailer ? `<button class="btn ghost" id="tr">${ic('video')} পরিচিতি ভিডিও</button>` : ''}<button class="btn ghost cp2-shr" id="shr" aria-label="শেয়ার">${ic('send')} শেয়ার</button></div></section>
      <div class="cp2-slot" id="cpSlotM"></div>
      ${nav.length > 1 ? `<nav class="cp2-nav" aria-label="কোর্সের অংশ">${nav.map(([id, t], i) => `<a href="#${id}" data-jump="${id}"${i === 0 ? ' class="on" aria-current="true"' : ''}>${t}</a>`).join('')}</nav>` : ''}
      ${freeStrip}
      ${secs.length ? `<section class="card cp-cur cp2-cur" id="cpCur"><div class="cp2-h"><h3>কোর্স কারিকুলাম</h3><p class="small muted">${chapters.length > 1 ? `${toBn(chapters.length)}টি অধ্যায় · ` : ''}${toBn(nClass)}টি ক্লাস${nExam ? ` · ${toBn(nExam)}টি পরীক্ষা` : ''}${all.some((l) => l.dur) ? ` · ${hhmm(all.reduce((a2, l) => a2 + (l.dur || 0), 0))}` : ''}${free.length ? ` · ${toBn(free.length)}টি ফ্রিতে দেখা যায়` : ''}</p></div>${c.hmBook && c.gift ? '<div id="cpPath" class="cp2-path"><div class="spinner"></div></div>' : secs.map(secHtml).join('')}</section>` : ''}
      ${steps}
      ${inc.length ? `<div class="card"><h3>এই প্যাকেজে যা আছে (${toBn(inc.length)}টি কোর্স)</h3><div class="course-grid">${inc.map(courseCard).join('')}</div></div>` : ''}
      <section id="cpAbout" class="cp2-about">
        ${(c.features || []).length ? `<div class="card cp2-feat"><h3>এই কোর্সে যা যা পাবে</h3><div class="cp2-fgrid">${c.features.map((f, i) => `<div${i >= 4 ? ' class="cp2-fmore"' : ''}><span>${ic(f.i || 'check')}</span><b>${esc(f.t)}</b>${f.s ? `<small>${esc(f.s)}</small>` : ''}</div>`).join('')}</div>${c.features.length > 4 ? `<button type="button" class="cp2-fbtn" id="cpFmore">${isEn() ? `See ${c.features.length - 4} more` : `আরও ${toBn(c.features.length - 4)}টি দেখো`} ${ic('next')}</button>` : ''}</div>` : ''}
        ${(c.flow || []).length && !(c.hmBook && c.gift) ? `<div class="card cp2-flow"><h3>${esc(c.flowTitle || 'কীভাবে পড়বে')}</h3><ol>${c.flow.map((x, i) => `<li><i>${toBn(i + 1)}</i><span><b>${esc(x.t)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</span></li>`).join('')}</ol></div>` : ''}
        ${c.desc && !c.gift ? `<div class="card cp2-desc"><h3>কোর্স সম্পর্কে</h3>${String(c.desc).split(/\n\s*\n/).map((x) => `<p class="pre">${esc(x.trim())}</p>`).join('')}</div>` : ''}
        ${c.withBook && c.withBook.price && !c.gift ? `<a class="cp2-wb" href="${esc(c.withBook.href || '#/hm')}"><span class="cp2-wb-ic">${ic('book')}</span><span class="grow"><b>${esc(c.withBook.t || 'বইয়ের সাথে নিলে দাম অনেক কম')}</b><small>${esc(c.withBook.s || '')}</small></span><span class="cp2-wb-pr"><b>${fmtTk(c.withBook.price)}</b>${c.price > c.withBook.price ? `<s>${fmtTk(c.price)}</s>` : ''}</span>${ic('next')}</a>` : ''}
        ${c.gift ? '' : list('এই কোর্সে যা শিখবে', learn)}
        ${c.gift ? '' : `<div class="cp2-two">${list('কাদের জন্য', c.forWhom)}${list('শুরু করতে যা লাগবে', c.requirements)}</div>`}
      </section>
      ${c.routine || safeUrl(c.routinePdf) ? `<div class="card"><h3>ক্লাস রুটিন</h3>${c.routine ? `<p class="pre">${esc(c.routine)}</p>` : ''}${safeUrl(c.routinePdf) ? `<a class="btn small ghost" href="${esc(c.routinePdf)}" target="_blank" rel="noopener">${ic('download')} রুটিন / সিলেবাস PDF</a>` : ''}</div>` : ''}
      ${c.teacher && c.hmBook ? (() => { const L = String(c.teacherBio || '').split('\n').map((x) => x.trim()).filter(Boolean); const aw = L.filter((x) => /^★/.test(x)).map((x) => x.replace(/^★\s*/, '')); const tx = L.filter((x) => !/^★/.test(x)); const cred = tx[0] || ''; const bio = tx.slice(1).join(' ');
        return `<div class="card cp2-tch"><div class="cp2-tch-top">${c.teacherPhoto ? `<img src="${esc(c.teacherPhoto)}" alt="" width="96" height="96" loading="lazy">` : `<span class="tc-ph">${icon('user')}</span>`}
          <span><small class="cp2-trole">${isEn() ? 'Author & Moderator' : 'লেখক ও মডারেটর'}</small><h3>${esc(c.teacher)}</h3>${cred ? `<p class="cp2-tch-cred">${esc(cred)}</p>` : ''}</span></div>
          ${bio ? (() => {
            // "worked with A, B, C and D" becomes highlighted names; the rest stays as short lines
            const m = bio.match(/কাজ করেছেন\s+(.+?)-র সাথে।?/) || bio.match(/[Hh]as worked with\s+(.+?)\.(\s|$)/) || bio.match(/[Ww]orked with\s+(.+?)\.(\s|$)/);
            const names = m ? m[1].split(/,\s*|\s+ও\s+|\s+and\s+/).map((x) => x.trim()).filter(Boolean) : [];
            const rest = (m ? bio.replace(m[0], '') : bio).split(/[।.;]\s*/).map((x) => x.replace(/;$/, '').trim().replace(/[,;]?\s+(and|ও)$/, '')).filter(Boolean);
            return `<ul class="cp2-tch-pts">${rest.map((x) => `<li>${ic('check')} ${esc(x)}</li>`).join('')}</ul>${names.length ? `<div class="cp2-tch-wk"><small>${isEn() ? 'Has worked with' : 'যেসব প্রতিষ্ঠানে কাজ করেছেন'}</small><span>${names.map((x) => `<b>${esc(x)}</b>`).join('')}</span></div>` : ''}`;
          })() : ''}
          ${aw.length ? `<ul class="cp2-tch-aw">${aw.map((a) => { const [t, ...r] = a.split(' · '); return `<li><span class="cp2-aw-ic">${ic('trophy')}</span><span><b>${esc(t)}</b>${r.length ? `<small>${esc(r.join(' · '))}</small>` : ''}</span></li>`; }).join('')}</ul>` : ''}</div>`; })() : ''}
      ${c.teacher && !c.hmBook ? `<div class="card teacher-card">${c.teacherPhoto ? `<img src="${esc(c.teacherPhoto)}" alt="">` : `<span class="tc-ph">${icon('user')}</span>`}<div>${c.hmBook ? `<small class="cp2-trole">${isEn() ? 'Author & Moderator' : 'লেখক ও মডারেটর'}</small>` : ''}<h3>${esc(c.teacher)}</h3><p class="pre small">${esc(c.teacherBio || 'কোর্স ইন্সট্রাক্টর')}</p></div></div>` : ''}
      <div class="cp-rv" id="cpRv">${rv.length || !c.hmBook ? `<h3>শিক্ষার্থীদের রিভিউ</h3>${rv.length ? ratingHtml(rv) : '<div class="card"><p class="muted small">এখনো রিভিউ নেই। ভর্তি হয়ে প্রথম রিভিউটা তুমিই দাও।</p></div>'}` : ''}<div class="card cp2-tm" id="cpTm" hidden></div></div>
      ${(c.faq || []).length ? `<div class="card cp2-faq" id="cpFaq"><h3>সাধারণ প্রশ্ন</h3>${c.faq.map((f, i) => `<details class="sec${i >= 4 ? ' cp2-fmore' : ''}" ${i === 0 ? 'open' : ''}><summary><i class="cp2-fq-n">${toBn(String(i + 1).padStart(2, '0'))}</i><span class="grow">${esc(f.q)}</span><span class="cp2-chev">${ic('next')}</span></summary><p class="pre">${esc(f.a)}</p></details>`).join('')}${c.faq.length > 4 ? `<button type="button" class="cp2-fbtn" data-fmore>${isEn() ? `See ${c.faq.length - 4} more questions` : `আরও ${toBn(c.faq.length - 4)}টি প্রশ্ন দেখো`} ${ic('next')}</button>` : ''}</div>` : ''}
      <div class="cp2-slot cp2-slot-end" id="cpSlotEnd"></div>
    </div>
    <aside class="cp-side" id="cpSlotD"><div class="card cp2-buy" id="cpBuyCard">
      ${c.demo ? '<p class="muted">নমুনা কোর্স — শুধু দেখার জন্য।</p>' : `${c.gift ? `<div class="cp2-bhead"><span class="cp2-bh-c">${c.level ? `<i>${esc(LEVELS[c.level] || c.level)}</i>` : ''}${c.subject ? `<i>${esc(c.subject)}</i>` : ''}<i>${CTYPES[c.type || 'recorded']}</i></span><b>${esc(c.title)}</b>${c.teacher ? `<small>${ic('user')} ${esc(c.teacher)}</small>` : ''}</div>` : ''}${c.hmBook && c.gift ? `<div class="cp2-packbox" id="cpPack">${packBox()}</div><div id="cpAnch">${giftAnchor()}</div>` : ''}<div class="cp-price${c.gift ? ' cp2-pay' : ''}"${c.gift ? ` data-pl="${en ? 'You pay' : 'তুমি দেবে'}"` : ''} data-price>${priceHtml()}</div>
      ${c.salePrice && c.saleUntil > Date.now() ? `<p class="cp-offer">${ic('clock')} অফার শেষ হতে <b data-cd="${c.saleUntil}"></b></p>` : ''}
      ${c.level === 'admission' && priceNow(c) ? `<p class="small"><b>${billingText(c)}</b>${c.accessUntil ? ` · কোর্স খোলা থাকবে ${fmtDate(c.accessUntil)} পর্যন্ত (পরীক্ষার ৭ দিন পর)` : ''}</p>` : ''}
      <button class="btn big block" data-buy>${buyText()}</button>
      ${c.hmBook && c.gift ? `<p class="cp2-dnote">${ic('lock')} ${en ? 'Pay online or when the books arrive' : 'অনলাইনে, অথবা বই হাতে পেয়ে টাকা দাও'}</p><a class="cp2-mb" href="#/hm-return">${ic('shield')}<span><b>${en ? '7-day money back' : '৭ দিনে টাকা ফেরত'}</b><small>${en ? 'Not for you? Tell us within 7 days of getting the books' : 'পছন্দ না হলে বই হাতে পাওয়ার ৭ দিনের মধ্যে জানাও'}</small></span>${ic('next')}</a><div id="cpRc">${giftMini()}</div>` : ''}
      ${freeDays(c) && priceNow(c) && !c.gift ? `<p class="sub-perk">${ic('gift')} ${freeDaysLine(c, 'ভর্তি হলেই')}</p>` : ''}
      ${c.hmBook && c.gift ? giftBox() : c.hmBook ? `<div class="cp2-wbk"><b>${ic('book')} ${isEn() ? 'Cheaper with the book' : 'বইয়ের সাথে নিলে অনেক কম'}</b>
        <button type="button" class="cp2-wbo" data-hmgo="paper"><span>${isEn() ? `${c.hmBook === 'p1' ? '1st' : '2nd'} paper books + this course` : `${c.hmBook === 'p1' ? '১ম' : '২য়'} পত্রের মূল ও সমাধান বই + এই কোর্স`}</span><em>${isEn() ? 'course ৳899' : 'কোর্স ৳৮৯৯'}</em></button>
        <button type="button" class="cp2-wbo best" data-hmgo="all"><span>${isEn() ? 'All 4 books + courses of both papers' : '৪টি বই + দুই পত্রের কোর্স'}</span><em>${isEn() ? 'both courses ৳999' : 'দুই কোর্স ৳৯৯৯'}</em></button></div>` : ''}
      <a class="cp-wa" target="_blank" rel="noopener" href="${waUrl}">${ic('chat')} কেনার আগে প্রশ্ন? WhatsApp-এ জিজ্ঞেস করো</a>
      ${priceNow(c) ? `<details class="cp2-cpn"><summary>${ic('gift')} প্রোমো কোড আছে?</summary><div class="cp-cpn"><input class="input" id="cpnIn" placeholder="প্রোমো কোড" maxlength="20"><button class="btn small ghost" id="cpnGo">Apply</button></div></details>` : ''}
      <p class="cp2-safe">${ic('lock')} নিরাপদ পেমেন্ট · বিকাশ · নগদ · রকেট · কার্ড</p>`}
    </div></aside>
  </div>
  ${c.hmBook && c.gift && buyable ? `<div class="cp2-co" id="cpCo" hidden role="dialog" aria-modal="true" aria-labelledby="cpCoT"><div class="cp2-co-box">
    <div class="cp2-co-head"><span><small>${en ? 'Buy the course' : 'কোর্সটি কিনুন'}</small><b id="cpCoT">${esc(c.title)}</b></span><button type="button" class="cp2-co-x" aria-label="${en ? 'Close' : 'বন্ধ'}">${ic('close')}</button></div>
    <div class="cp2-co-sum"><span>${en ? 'Course' : 'কোর্স'}</span><b data-price>${priceHtml()}</b><span>${ic('gift')} <em class="cp2-co-gift">${en ? '2 books + 2-year subscription' : '২টি বই + ২ বছরের সাবস্ক্রিপশন'}</em></span><b class="cp2-co-free">${en ? 'FREE' : 'ফ্রি'}</b><span>${ic('truck')} ${en ? 'Delivery' : 'ডেলিভারি'}</span><b class="cp2-co-free">${en ? 'FREE' : 'ফ্রি'}</b></div>
    <div class="cp2-co-slot" id="cpCoSlot"></div></div></div>` : ''}
  ${buyable ? `<div class="buybar cp-bar"><div class="grow" data-price>${priceHtml()}</div><button class="btn" data-buy>${price() ? 'কোর্সটি কিনুন' : 'ফ্রি শুরু'}</button></div>` : ''}`;

  // one price card: under the title on a phone, in the side column on a wide screen
  const card = $('#cpBuyCard', C.root);
  const mq = matchMedia('(min-width: 861px)');
  const gPart = $('#cpGiftPart', C.root); const coPart = $('#cpCoPart', C.root); const coWin = $('#cpCo', C.root);
  const place = () => {
    const wide = mq.matches;
    const to = wide ? $('#cpSlotD', C.root) : $('#cpSlotEnd', C.root); if (card && to && card.parentNode !== to) to.appendChild(card);
    if (gPart && coPart) {
      const gTo = $('#cpSlotM', C.root); const cTo = wide ? $('#cpCoSlot', C.root) : card;
      if (gPart.parentNode !== gTo) gTo.appendChild(gPart);
      if (coPart.parentNode !== cTo) { const dn = $('.cp2-dnote', card); if (wide || !dn) cTo.appendChild(coPart); else dn.after(coPart); }
      if (!wide && coWin) coWin.hidden = true;
    }
  };
  place();
  mq.onchange = () => { if (document.body.contains(card)) place(); };
  const bar = $('.cp-bar', C.root);
  // the bar with the price stays at the bottom all the time (2026-12-26), so buying is one tap from anywhere
  void bar;
  const navMark = (id) => $$('[data-jump]', C.root).forEach((a) => { const on = a.dataset.jump === id; a.classList.toggle('on', on); if (on) { a.setAttribute('aria-current', 'true'); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else a.removeAttribute('aria-current'); });
  if ('IntersectionObserver' in window && $('.cp2-nav', C.root)) {
    const seen = new Map();
    const io = new IntersectionObserver((es) => { es.forEach((e) => seen.set(e.target.id, e.isIntersecting)); const first = nav.map(([id]) => id).find((id) => seen.get(id)); navMark(first || nav[0][0]); }, { rootMargin: '-130px 0px -55% 0px' });
    nav.forEach(([id]) => { const t = document.getElementById(id); if (t) io.observe(t); });
  }
  $$('[data-jump]', C.root).forEach((x) => x.addEventListener('click', () => navMark(x.dataset.jump)));
  $$('[data-jump]', C.root).forEach((x) => x.onclick = (e) => { e.preventDefault(); const t = document.getElementById(x.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });

  // ---------- the player at the top ----------
  const stage = $('#cpPlay', C.root);
  const frame = (url) => { const src = embedUrl(url); return src ? `<div class="video-box"><iframe ${src.includes('youtube') ? 'sandbox="allow-scripts allow-same-origin allow-presentation"' : ''} src="${esc(src)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : (safeUrl(url) ? `<p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">${ic('play')} ভিডিও খুলুন</a></p>` : ''); };
  const cover = () => {
    const first = free.find((l) => l.video);
    stage.innerHTML = `<button type="button" class="cp-cover" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.trailer || first ? `<span class="cp-play">${icon('play')}</span><em>${c.trailer ? 'কোর্স পরিচিতি দেখুন' : 'ফ্রি ক্লাস দেখুন'}</em>` : c.cover ? '' : icon('video')}</button>`;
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
  const redraw = () => { $$('[data-price]', C.root).forEach((x) => { x.innerHTML = priceHtml(); }); $$('.cp2-buy > .btn[data-buy]', C.root).forEach((x) => { x.textContent = buyText(); }); };
  async function applyCoupon(raw, quiet) {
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
    // an influencer's code: its discount (not on top of a flash sale), and the sale is theirs
    if (!d && !isReferCode(code)) {
      const ic0 = String(raw || '').trim().toUpperCase().replace(/\s/g, ''); const x = ic0 ? await C.S.getOne('coupons', ic0).catch(() => null) : null;
      const p = x && x.inf ? promoOf(x, priceNow(c), C.user.uid) : null;
      if (p && p.ok) { coupon = { code: ic0, price: priceNow(c) - (flashOn(c) ? 0 : p.d) }; redraw(); if (!quiet) toast('কোড যোগ হয়েছে', 'ok'); return true; }
    }
    if (quiet) return false;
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
    // the code of the influencer's link that brought the buyer is filled in by itself
    if (!coupon && priceNow(c)) { const k = sessionStorage.getItem('orbit_coupon'); if (k && !isReferCode(k)) await applyCoupon(k, true); }
    const md = modal(`<h2>${lockedTitle ? `${ic('lock')} পুরো কোর্সটি আনলক করুন` : 'কোর্সে ভর্তি'}</h2>${lockedTitle ? `<p class="muted small">"${esc(lockedTitle)}" ক্লাসটি ভর্তি হলে খুলবে।</p>` : ''}<p><b>${esc(c.title)}</b></p><div id="coBody"></div>`);
    const body = $('#coBody', md.el);
    const draw = () => {
      const w = C.wallet() || { balance: 0 };
      const have = (w.balance || 0) + (w.bonus || 0);
      const amt = price(); const short = amt; // wallet money buys only a plan: a course is paid straight through the gateway
      const ga = (() => { try { return JSON.parse(localStorage.getItem('orbit_addr') || '{}'); } catch { return {}; } })();
      const pf = C.profile || {};
      body.innerHTML = `<div class="cp-price">${priceHtml()}</div>
        ${c.gift && c.hmBook ? `<div class="cp2-gform"><b>${ic('gift')} ${en ? 'Where should we send your free books?' : 'উপহারের বই কোথায় পাঠাব?'}</b>
          <input class="input" id="gN" placeholder="${en ? 'Name' : 'নাম'}" maxlength="80" value="${esc(ga.name || pf.name || '')}">
          <input class="input" id="gP" placeholder="${en ? 'Mobile number' : 'মোবাইল নম্বর'}" inputmode="tel" maxlength="14" value="${esc(ga.phone || pf.phone || '')}">
          <input class="input" id="gD" placeholder="${en ? 'District' : 'জেলা'}" maxlength="40" value="${esc(ga.district || '')}">
          <textarea class="input" id="gA" rows="2" placeholder="${en ? 'Full address' : 'পুরো ঠিকানা'}" maxlength="300">${esc(ga.address || '')}</textarea></div>` : ''}
        ${freeDays(c) && amt && !c.gift ? `<p class="sub-perk">${ic('gift')} ${freeDaysLine(c)}</p>` : ''}
        ${priceNow(c) ? `<div class="cp-cpn"><input class="input" id="coC" placeholder="প্রোমো কোড" maxlength="20" value="${esc(coupon ? coupon.code : '')}"><button class="btn small ghost" id="coCgo">Apply</button></div>` : ''}
        ${inApp() ? appNote() : ''}${!short ? `<button class="btn big block" id="coBuy">${ic('unlock')} ${amt ? `${fmtTk(amt)} দিয়ে কিনে আনলক করুন` : 'ফ্রিতে এনরোল করুন'}</button>`
          : (C.settings || {}).sslOn && C.S.startRecharge ? `<div class="cp-pay"><button class="btn big block" id="coSsl">${ic('card')} ${fmtTk(amt)} পেমেন্ট করো</button><p class="muted small">বিকাশ · নগদ · রকেট · কার্ড।${onlineBonus(C.settings) ? ` অনলাইন পেমেন্টে ${onlineBonus(C.settings)} ওয়ালেটে যোগ হবে।` : ''} তোমার ওয়ালেটের টাকা যেমন আছে তেমনই থাকবে।</p></div>`
          : '<p class="cp-wait">অনলাইন পেমেন্ট এই মুহূর্তে বন্ধ আছে। একটু পরে চেষ্টা করো, বা WhatsApp-এ জানাও।</p>'}
        ${amt && c.gift && c.hmBook ? `<div class="cp-cod"><span class="cp-or">অথবা</span><button class="btn big block ghost" id="coCod">${ic('truck')} ক্যাশ অন ডেলিভারি</button><p class="muted small">ফ্রি বই হাতে পেয়ে টাকা দাও। ডেলিভারির ২৪ ঘণ্টার মধ্যে কোর্স খুলে যাবে।</p></div>` : ''}`;
      // the gift order: the same step as the purchase (the database allows it only then, once)
      const giftCreate = () => {
        if (!(c.gift && c.hmBook)) return [];
        const g = { name: $('#gN', body).value.trim(), phone: String($('#gP', body).value).replace(/[^\d]/g, '').replace(/^88/, ''), district: $('#gD', body).value.trim(), address: $('#gA', body).value.trim() };
        if (!g.name || !/^01[3-9]\d{8}$/.test(g.phone) || !g.address) throw new Error(en ? 'Write the name, mobile number and address for the gift books' : 'উপহারের বই পাঠাতে নাম, সঠিক মোবাইল নম্বর আর ঠিকানা লেখো');
        localStorage.setItem('orbit_addr', JSON.stringify(g));
        return [{ col: 'orders', id: `gift_${c.id}_${C.user.uid}`, data: { uid: C.user.uid, status: 'new', payment: 'gift', ...g, items: [{ id: gPid, title: gTitle, qty: 1, price: 0 }], title: gTitle, qty: 1, subtotal: 0, delivery: 0, total: 0, src: 'course-gift', cid: c.id } }];
      };
      const saleOf = () => courseSale(C.S, { uid: C.user.uid, name: pf.name || '', cid: c.id, ref: courseRef(c), title: c.title, coupon: (coupon && coupon.code) || '' });
      if ($('#coCgo', body)) $('#coCgo', body).onclick = once($('#coCgo', body), async () => { if (await applyCoupon($('#coC', body).value)) draw(); });
      if ($('#coSsl', body)) $('#coSsl', body).onclick = once($('#coSsl', body), async () => {
        let gift; try { gift = giftCreate(); } catch (e) { toast(e.message, 'bad'); return; }
        const sale = await saleOf();
        await payDirect(C, { price: amt, title: esc(c.title), back: `#/course/${c.id}`, done: 'কোর্স খুলে গেছে!', note: { title: 'ভর্তি সম্পন্ন', body: `“${c.title}” খুলে গেছে।` },
          run: { type: 'purchase', args: { uid: C.user.uid, ref: courseRef(c), price: amt, note: `কোর্স: ${c.title} (সরাসরি পেমেন্ট)`, coupon: (coupon && coupon.code) || null, sale, subDays: freeDays(c), create: [...(coupon && coupon.ref ? [{ col: 'courseRefs', id: `${c.id}_${C.user.uid}`, data: { cid: c.id, uid: C.user.uid, code: coupon.code } }] : []), ...gift] } } });
      });
      // cash on delivery: the offer page takes the order (the free books go to the address, the course opens on delivery)
      if ($('#coCod', body)) $('#coCod', body).onclick = () => {
        const p2 = c.hmBook === 'p2';
        sessionStorage.setItem('hm_offer', JSON.stringify({ pay: 'cod', tab: 'course', p1: 'none', p2: 'none', c1: !p2, c2: p2 }));
        md.close(); C.go('#/hm');
        let n = 0; const t = setInterval(() => { const el = document.getElementById('hmoSum'); if (el || ++n > 40) { clearInterval(t); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, 150);
      };
      if ($('#coBuy', body)) $('#coBuy', body).onclick = once($('#coBuy', body), async () => {
        try {
          const gift = giftCreate();
          await C.S.purchase({ uid: C.user.uid, ref: courseRef(c), price: amt, note: `কোর্স: ${c.title}`, coupon: coupon && coupon.code, sale: await saleOf(), subDays: freeDays(c),
            create: [...(coupon && coupon.ref ? [{ col: 'courseRefs', id: `${c.id}_${C.user.uid}`, data: { cid: c.id, uid: C.user.uid, code: coupon.code } }] : []), ...gift] });
          await C.refreshWallet(); pixel.purchase([{ id: c.id, qty: 1, price: amt }], amt, 'course');
          C.S.notify(C.user.uid, 'ভর্তি সম্পন্ন', `“${c.title}” খুলে গেছে।`, `#/course/${c.id}`).catch(() => {});
          md.close(); toast(c.gift && c.hmBook ? 'কোর্স খুলে গেছে! উপহারের বই শিগগিরই তোমার ঠিকানায় পৌঁছাবে।' : 'কোর্স খুলে গেছে! "আমার কোর্স"-এও যোগ হলো।', 'ok'); C.reload();
        } catch (e) { toast(e.message, 'bad'); }
      });
    };
    draw();
  }

  // the Combined Book courses also show what the book's buyers said
  if (c.hmBook) featured(C.S).then((l) => { const el = $('#cpTm', C.root); if (!el || !l.length) return; el.innerHTML = testimonialsHtml(l, isEn() ? { title: 'What students and parents say', sub: 'A few words from buyers of the Combined Book and course', slide: true } : { slide: true }); el.hidden = false; wireTestimonials(el); }).catch(() => {});
  $$('[data-cver]', C.root).forEach((b) => b.onclick = () => { if ((b.dataset.cver === 'ev') !== isEn()) followVersion(b.dataset.cver === 'ev' ? 'en' : 'bn', { chosen: true }); });
  // to the offer page with the choice already made there
  const hmGo = (kind, pay) => {
    const pp = c.hmBook === 'p2' ? 'p2' : 'p1';
    if (kind === 'pair') { let o = {}; try { o = JSON.parse(sessionStorage.getItem('hm_offer') || '{}'); } catch { /* fresh */ } sessionStorage.setItem('hm_offer', JSON.stringify({ ...o, tab: 'course', p1: 'none', p2: 'none', c1: pack !== 'p2', c2: pack !== 'p1', pay: pay || 'cod', ver: isEn() ? 'ev' : 'bv' })); location.hash = '#/hm'; return; }
    const pre = kind === 'cod' ? { tab: 'course', p1: 'none', p2: 'none', c1: pp === 'p1', c2: pp === 'p2' } : kind === 'all' ? { tab: 'combo', p1: 'both', p2: 'both', c1: true, c2: true } : { tab: pp, p1: pp === 'p1' ? 'both' : 'none', p2: pp === 'p2' ? 'both' : 'none', c1: pp === 'p1', c2: pp === 'p2' };
    let old = {}; try { old = JSON.parse(sessionStorage.getItem('hm_offer') || '{}'); } catch { /* fresh */ }
    sessionStorage.setItem('hm_offer', JSON.stringify({ ...old, ...pre, ver: isEn() ? 'ev' : 'bv' }));
    location.hash = '#/hm';
  };
  $$('[data-hmgo]', C.root).forEach((b) => b.onclick = () => { if (b.closest('.cp2-paybox') && typeof addrOk === 'function' && !addrOk()) return; document.body.classList.remove('cp2-co-on'); if (b.dataset.hmgo === 'cod' && pack !== own) return hmGo('pair', 'cod'); hmGo(b.dataset.hmgo); });
  const wb = $('.cp2-wb', C.root); if (wb && c.hmBook) wb.onclick = (e) => { e.preventDefault(); hmGo('paper'); };
  if ($('#cpPath', C.root)) {
    const box = $('#cpPath', C.root);
    import('./adm-course.js').then((m) => m.hmDemo(Object.create(C, { root: { value: box }, setTop: { value: () => {} } }), c, true)).catch((e) => { console.error('six steps', e); box.innerHTML = ''; });
  }
  // the book sample: first ask which book (main or solution, either version), as on the offer page
  if ($('#bkDemo', C.root)) $('#bkDemo', C.root).onclick = () => {
    const pp = c.hmBook === 'p2' ? 'hm2' : 'hm1'; const nBn = pp === 'hm2' ? '২য়' : '১ম'; const nEn = pp === 'hm2' ? '2nd' : '1st';
    const BLANK = { 'hm1-bv': 1, 'hm1-sol-bv': 1, 'hm2-bv': 1, 'hm2-ev': 1, 'hm2-sol-bv': 1, 'hm2-sol-ev': 1 };
    let dv = isEn() ? 'ev' : 'bv'; const P = {};
    const md = modal(`<h2>${isEn() ? 'Which book do you want to see?' : 'কোন বইয়ের ডেমো দেখবে?'}</h2><p class="small muted">${isEn() ? 'The whole first chapter of each book.' : 'প্রতিটা বইয়ের প্রথম অধ্যায় পুরোটা দেখা যাবে।'}</p>
      <div class="hmo-ver dm-ver" role="radiogroup">${[['bv', 'বাংলা ভার্সন'], ['ev', 'English Version']].map(([k, n]) => `<button type="button" role="radio" data-dv="${k}">${n}</button>`).join('')}</div>
      <div class="dm-list" id="dmList"><div class="spinner"></div></div>`);
    // all four books, this course's paper first
    const one = (b, n) => [[b, '', `${n === 'hm2' ? '2nd' : '1st'} Paper — Main Book`, `${n === 'hm2' ? '২য়' : '১ম'} পত্র — মূল বই`], [`${b}-sol`, '', `${n === 'hm2' ? '2nd' : '1st'} Paper — Solution Book`, `${n === 'hm2' ? '২য়' : '১ম'} পত্র — সমাধান বই`]];
    const op = pp === 'hm2' ? 'hm1' : 'hm2';
    const books = [...one(pp, pp), ...one(op, op)];
    const list = async () => {
      $$('[data-dv]', md.el).forEach((b) => { const on = b.dataset.dv === dv; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      await Promise.all(books.map(async ([b]) => { const id = `${b}-${dv}`; if (!(id in P)) P[id] = await C.S.getOne('products', id).catch(() => null); }));
      $('#dmList', md.el).innerHTML = books.map(([b, , en, bn]) => { const id = `${b}-${dv}`; const x = P[id]; const n = x && x.previewCount ? x.previewCount - (BLANK[id] || 0) : 0;
        return `<button type="button" class="dm-book" data-id="${id}" ${n ? '' : 'disabled'}><span class="dm-cv" style="background-image:url('bookprev/${id}/cover.jpg')"></span>
        <span><b>${dv === 'ev' ? en : bn}</b><small>${n ? (isEn() ? `${n} pages to read` : `${toBn(n)} পৃষ্ঠা দেখা যাবে`) : (isEn() ? 'Sample coming soon' : 'ডেমো শিগগিরই')}</small></span>${ic('back')}</button>`; }).join('');
      $$('.dm-book', md.el).forEach((x) => x.onclick = async () => { const id = x.dataset.id; md.close(); (await import('./bookshop.js')).openReader({ id, ...P[id] }); });
    };
    $$('[data-dv]', md.el).forEach((b) => b.onclick = () => { dv = b.dataset.dv; list(); });
    list();
  };

  cover(); tick();
  $$('[data-c]', C.root).forEach((b) => b.onclick = () => C.go(`#/course/${b.dataset.c}`));
  $$('.cp-les', C.root).forEach((b) => b.onclick = () => { const l = all.find((x) => x.id === b.dataset.l); if (canPlay(l)) play(l); else if (buyable) buy(l.title); });
  const addrBox = $('#cpAddr', C.root);
  const addrOk = () => {
    if (!addrBox) return true;
    const g = { name: $('#pgN', addrBox).value.trim(), phone: String($('#pgP', addrBox).value).replace(/[^\d]/g, '').replace(/^88/, ''), district: $('#pgD', addrBox).value.trim(), address: $('#pgA', addrBox).value.trim() };
    const bad = !g.name ? '#pgN' : !/^01[3-9]\d{8}$/.test(g.phone) ? '#pgP' : !g.district ? '#pgD' : g.address.length < 8 ? '#pgA' : '';
    if (bad) { toast(en ? 'Write the name, a right mobile number, district and full address for the gift books' : 'উপহারের বই পাঠাতে নাম, সঠিক মোবাইল নম্বর, জেলা আর পুরো ঠিকানা লেখো', 'bad'); const f = $(bad, addrBox); f.focus(); f.classList.add('cp2-bad'); setTimeout(() => f.classList.remove('cp2-bad'), 1600); return false; }
    localStorage.setItem('orbit_addr', JSON.stringify(g));
    return true;
  };
  if (addrBox) {
    const ga = (() => { try { return JSON.parse(localStorage.getItem('orbit_addr') || '{}'); } catch { return {}; } })(); const pf = C.profile || {};
    $('#pgN', addrBox).value = ga.name || pf.name || ''; $('#pgP', addrBox).value = ga.phone || pf.phone || ''; $('#pgD', addrBox).value = ga.district || ''; $('#pgA', addrBox).value = ga.address || '';
  }
  const coOpen = () => { if (!coWin) return false; coWin.hidden = false; document.body.classList.add('cp2-co-on'); setTimeout(() => { const f = ['#pgN', '#pgP', '#pgD', '#pgA'].map((q) => $(q, coWin)).find((x) => x && !String(x.value).trim()); (f || $('.cp2-gp', coWin)).focus(); }, 60); return true; };
  const coClose = () => { if (coWin) { coWin.hidden = true; document.body.classList.remove('cp2-co-on'); } };
  if (coWin) {
    $('.cp2-co-x', coWin).onclick = coClose;
    coWin.onclick = (e) => { if (e.target === coWin) coClose(); };
    const esc2 = (e) => { if (!document.body.contains(coWin)) return removeEventListener('keydown', esc2); if (e.key === 'Escape' && !coWin.hidden) coClose(); };
    addEventListener('keydown', esc2);
  }
  const drawPack = () => {
    const pk = $('#cpPack', C.root); if (!pk) return;
    pk.innerHTML = packBox(); $('#cpAnch', C.root).innerHTML = giftAnchor(); $('#cpRc', C.root).innerHTML = giftMini();
    $$('[data-price]', C.root).forEach((x) => { x.innerHTML = pack !== own ? `<b class="cp-now">${fmtTk(packPrice())}</b>` : priceHtml(); });
    $$('.cp2-buy > .btn[data-buy]', C.root).forEach((x) => { x.textContent = both() ? `${isEn() ? 'Buy both' : 'দুই পত্র কিনুন'} — ${fmtTk(PAIR)}` : pack !== own ? `${isEn() ? `Buy the ${pNo() === '1' ? '1st' : '2nd'} paper` : `${pNo() === '1' ? '১ম' : '২য়'} পত্র কিনুন`} — ${fmtTk(packPrice())}` : buyText(); });
    const cs = $('.cp2-co-gift', C.root); if (cs) cs.textContent = both() ? (isEn() ? '4 books + 2-year subscription' : '৪টি বই + ২ বছরের সাবস্ক্রিপশন') : (isEn() ? '2 books + 2-year subscription' : '২টি বই + ২ বছরের সাবস্ক্রিপশন');
    $$('.cp2-cpn', C.root).forEach((x) => { x.hidden = pack !== own; });
    const bp = Number((C.settings || {}).onlineBonusPct ?? 2) || 0; const bn = $('#cpBon', C.root);
    if (bn) { bn.hidden = !bp; if (bp) { const amt = packPrice(); bn.textContent = pack === own ? (isEn() ? `${bp}% bonus back to your wallet` : `${toBn(bp)}% বোনাস ওয়ালেটে ফেরত`) : (isEn() ? `${bp}% less · ${fmtTk(Math.floor(amt * bp / 100))} off` : `${toBn(bp)}% কম · ${fmtTk(Math.floor(amt * bp / 100))} কম লাগবে`); } }
    $$('[data-pack]', pk).forEach((b) => b.onclick = () => { if (pack === b.dataset.pack) return; pack = b.dataset.pack; drawPack(); $('#cpRc', C.root).classList.add('cp2-flash'); setTimeout(() => $('#cpRc', C.root) && $('#cpRc', C.root).classList.remove('cp2-flash'), 1200); });
  };
  if ($('#cpPack', C.root)) {
    drawPack();
    fetch(`/item/c/${otherId}.json`).then((r) => (r.ok ? r.json() : null)).then((d) => { other = d && (d.item || d); drawPack(); }).catch(() => {});
  }
  $$('[data-buy]', C.root).forEach((b) => b.onclick = () => {
    if (b.closest('.cp2-paybox')) { if (!addrOk()) return; coClose(); if (pack !== own) return hmGo('pair', 'advance'); return buy(); }
    if (coWin && mq.matches) return coOpen();
    buy();
  });
  // the bottom bar on a phone: down to the buying part (gift, the two ways to pay), where the choice is made
  const barBuy = $('.cp-bar [data-buy]', C.root);
  if (barBuy && card) barBuy.onclick = () => { if (mq.matches) return coWin ? coOpen() : buy(); const t = $('#cpAddr', C.root) || card; t.scrollIntoView({ behavior: 'smooth', block: 'start' }); t.classList.add('cp2-flash'); setTimeout(() => t.classList.remove('cp2-flash'), 1400); };
  // "see more" opens the rest, and the same button closes them again
  $$('#cpFmore, [data-fmore]', C.root).forEach((b) => {
    const box = b.closest('.cp2-feat, .cp2-faq'); const more = b.innerHTML;
    b.onclick = () => {
      const open = box.classList.toggle('cp2-fopen');
      b.innerHTML = open ? `${isEn() ? 'Show less' : 'কম দেখাও'} ${ic('next')}` : more;
      b.classList.toggle('up', open);
      if (!open) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
  if ($('#cpnGo', C.root)) $('#cpnGo', C.root).onclick = once($('#cpnGo', C.root), () => applyCoupon($('#cpnIn', C.root).value));
  if ($('#tr', C.root)) $('#tr', C.root).onclick = () => { stage.innerHTML = frame(c.trailer); stage.scrollIntoView({ behavior: 'smooth' }); };
  if ($('#fp', C.root)) $('#fp', C.root).onclick = () => play(free.find((l) => l.video) || free[0]);
  $('#shr', C.root).onclick = async () => { const url = `${location.origin}${location.pathname}#/course/${c.id}`; try { if (navigator.share) await navigator.share({ title: c.title, url }); else { await navigator.clipboard.writeText(url); toast('লিংক কপি হয়েছে', 'ok'); } } catch { /* closed */ } };
  // back from logging in: carry on where the buyer was
  if (reopen && C.user && buyable) buy();
}
