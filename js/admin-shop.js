// Admin & teachers: courses, books/materials and orders, live classes (teacher profiles, free
// time, bookings, monthly tuition requests, refunds and earnings).
import { freeDays } from './perks.js';
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, fmtDate, compressImage, courierName, courierUrl } from './ui.js';
import { SF_NAME } from './sf-track.js';
import { redxSettings, redxSend, redxStatus, rxConfig, RX_NAME } from './redx.js';
import { pathaoSettings, pathaoSend, pathaoStatus, pathaoSuccess, pthConfig, pthDone, PTH_NAME } from './pathao.js';
import { WEEK, DURS, durName, hhmm, subjList, tutorProfileHtml, bindTutorProfile } from './shop.js';
import * as books from './admin-books.js';
import * as fraud from './fraud.js';
import { feeFor } from './coupon.js';

let C = null; // { S, user, role, adminName, cur }
export const setShopAdminCtx = (ctx) => { C = ctx; };
const S = () => C.S;
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const dk = (t) => new Date(t + 216e5).toISOString().slice(0, 10);
const levelOpts = (v) => `<option value="">সব লেভেল</option><option value="ssc" ${v === 'ssc' ? 'selected' : ''}>SSC</option><option value="hsc" ${v === 'hsc' ? 'selected' : ''}>HSC</option>`;
const refundOnce = (uid, amount, note, col, id, patch) => S().credit(uid, amount, 'refund', note, C.adminName(), { txId: `refund_${col}_${id}`, mark: { col, id, flag: 'refunded', patch: { refunded: true, ...patch } } });

// =================== courses ===================
// the one-book landing page builder, also shown under "ল্যান্ডিং পেজ" in the menu
export const renderLandingBuilder = (el) => import('./admin-lp.js').then((m) => m.renderLanding(el, C, () => renderLandingBuilder(el)));
export const renderCoursesAdmin = (v) => import('./admin-course-hub.js').then((m) => m.renderCourseHub(v, C));
export const demoPanel = (done) => import('./admin-demo.js').then((m) => m.demoPanel(C, done));
// =================== books, materials & orders ===================
const TYPES = { book: 'বই', notes: 'নোট/শীট', paper: 'মডেল টেস্ট পেপার', other: 'অন্যান্য' };
const OSTAT = { new: 'নতুন', packed: 'প্যাক হচ্ছে', shipped: 'পাঠানো হয়েছে', delivered: 'পৌঁছেছে', returned: 'ফেরত এসেছে', cancelled: 'বাতিল' };
let shopSub = 'orders';
// stock goes down once, when the owner first moves an order forward (packed / sent / delivered)
async function takeStock(o) {
  if (o.stockTaken) return;
  for (const it of books.itemsOf(o)) {
    const p = await S().getOne('products', it.id).catch(() => null);
    if (p && p.stock >= 0) await S().setOne('products', p.id, { stock: Math.max(0, p.stock - (it.qty || 0)) });
    // a set also takes each of its books from the shelf
    if (p && p.type === 'bundle') for (const bid of p.includes || []) { const b = await S().getOne('products', bid).catch(() => null); if (b && b.stock >= 0) await S().setOne('products', b.id, { stock: Math.max(0, b.stock - (it.qty || 0)) }); }
  }
  await S().setOne(o._col || 'orders', o.id, { stockTaken: true });
}

// one tap SMS / WhatsApp to the buyer, with a message that fits the order's state
// (opens the phone's SMS app or WhatsApp with the text ready; sending stays with the admin)
const OMSG = {
  new: (o) => `Orbit Academy: আপনার অর্ডার (${o.code || o.title}) পেয়েছি, মোট ${o.total} টাকা। শিগগিরই পাঠানো হবে। ধন্যবাদ!`,
  packed: (o) => `Orbit Academy: আপনার অর্ডার (${o.code || o.title}) প্যাক হচ্ছে, আজ-কালের মধ্যে কুরিয়ারে যাবে।`,
  shipped: (o) => `Orbit Academy: আপনার বই কুরিয়ারে পাঠানো হয়েছে।${o.tracking ? ` ট্র্যাক: ${courierUrl(o)}` : ''}${o.payment === 'cod' ? ` বই হাতে পেয়ে ${o.total} টাকা দেবেন।` : ''}`,
  delivered: (o) => `Orbit Academy: বই পৌঁছে গেছে${o.daysGiven ? ` — সাথে ${o.daysGiven} দিন অ্যাপ সাবস্ক্রিপশন ফ্রি যোগ হয়েছে` : o.giftCode ? ` — আপনার ${o.giftDays} দিনের ফ্রি অ্যাপ কোড ${o.giftCode} (${location.origin}${location.pathname.replace(/[^/]*$/, '')}#/gift/${o.giftCode})` : ''} — ভালো লাগলে রিভিউ দিন। পড়াশোনায় শুভকামনা!`,
  cancelled: (o) => `Orbit Academy: আপনার অর্ডার (${o.code || o.title}) বাতিল হয়েছে।${o.note ? ' কারণ: ' + o.note : ''} প্রশ্ন থাকলে জানাবেন।`,
};
const msgOf = (o) => (OMSG[o.status] || OMSG.new)(o);
const smsLink = (o) => `sms:${encodeURIComponent(o.phone || '')}?body=${encodeURIComponent(msgOf(o))}`;
const waLink = (o) => `https://wa.me/88${String(o.phone || '').replace(/^\+?88/, '')}?text=${encodeURIComponent(msgOf(o))}`;
// a visitor's order has a public tracking page (track/{code}); it follows the order's state
const syncTrack = (o, patch) => { if (o && o.code && (o._col || 'orders') === 'guestOrders') S().setOne('track', o.code, patch).catch(() => {}); };
// a book that comes with practice: when an account order is delivered, the book's subjects open
// in the student's MCQ app (wallets/{uid}.owned = ['hsc_physics1', …]; the database honours it)
async function grantUnlocks(o) {
  await grantCourses(o);
  if (!o || !o.uid || o.unlocked) return;
  try {
    const subs = new Set();
    for (const it of books.itemsOf(o)) { const p = await S().getOne('products', it.id).catch(() => null); for (const u of (p && p.unlocks) || []) subs.add(u); }
    if (!subs.size) return;
    const w = (await S().getOne('wallets', o.uid).catch(() => null)) || {};
    await S().setOne('wallets', o.uid, { owned: [...new Set([...(w.owned || []), ...subs])] });
    await S().setOne(o._col || 'orders', o.id, { unlocked: true });
    S().notify(o.uid, 'বইয়ের সাথে MCQ প্র্যাকটিস খুলে গেছে!', 'তোমার কেনা বইয়ের বিষয়ের সব অধ্যায় এখন অ্যাপে ফ্রি — প্র্যাকটিস শুরু করো।', '#/');
  } catch (e) { toast('প্র্যাকটিস খোলা যায়নি: ' + e.message, 'bad'); }
}
// a video course sold with the books (#/hm, cash on delivery): when the order is delivered the course opens
// in the account of the order's mobile number (products/{id}.courses = [courseId]); no account yet → it waits
// (the order keeps courseWait) and opens on the next delivery check once the buyer signs up with that number
async function grantCourses(o) {
  if (!o || o.coursesGiven) return;
  try {
    const cids = new Set();
    for (const it of books.itemsOf(o)) { const p = await S().getOne('products', it.id).catch(() => null); for (const c of (p && p.courses) || []) cids.add(c); }
    if (!cids.size) return;
    const uid = o.uid || await uidOfPhone(phoneOf(o));
    if (!uid) { o.courseWait = true; await S().setOne(o._col || 'orders', o.id, { courseWait: true, rewardsDue: true }); toast(`কোর্স চালু হয়নি: ${o.phone} নম্বরে কোনো অ্যাকাউন্ট নেই — ছাত্র এই নম্বরে অ্যাকাউন্ট খুললে পরের বার নিজে চালু হবে`, 'bad'); return; }
    for (const c of cids) await S().grantCourse(uid, `course_${c}`, true);
    await S().setOne(o._col || 'orders', o.id, { coursesGiven: true, courseWait: false });
    // the note and the SMS come from the server (functions/bookcourse.js) when the order turns delivered
  } catch (e) { toast('কোর্স চালু করা যায়নি: ' + e.message, 'bad'); }
}
// cashback: an account order that is delivered gives back a part of the book price to the wallet (once)
// days that come with an order: each different book once (perks.js)
const orderDays = (o, prods) => [...new Set(books.itemsOf(o).map((it) => it.id))].reduce((a, id) => { const p = prods.find((x) => x.id === id); return a + (p ? freeDays(p) : 0); }, 0);
const phoneOf = (o) => String(o.phone || '').replace(/\D/g, '').replace(/^88/, '');
// the account that uses this mobile number, if any
async function uidOfPhone(ph) {
  if (!/^01\d{9}$/.test(ph)) return null;
  const rec = await S().getOne('phones', ph).catch(() => null);
  if (rec && rec.uid) return rec.uid;
  const f = await S().findStudent(ph).catch(() => []);
  return (f && f[0] && f[0].uid) || null;
}
// The gift card of an order: a code tied to the buyer's number. The order's days are added once —
// by delivery (an account holder) or by the card, whichever happens first.
const YEAR = 365 * 86400000;
const newCardCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return 'OB' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => A[b % A.length]).join(''); };
async function tieCode(o, code, days) {
  await S().setOne(o._col || 'orders', o.id, { giftCode: code, giftDays: days });
  syncTrack(o, { giftCode: code, giftDays: days });
}
async function orderCode(o, days) {
  const code = newCardCode();
  await S().setOne('bookcodes', code, { r: 'plan', days, batch: 'অর্ডারের কার্ড', bound: true, phone: phoneOf(o), orderId: o.id, expires: Date.now() + YEAR, used: false, by: '' }, false);
  await tieCode(o, code, days);
  return code;
}
// a printed card put in this parcel: its code now belongs to this buyer's number
async function tiePrinted(o, raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const d = code ? await S().getOne('bookcodes', code).catch(() => null) : null;
  if (!d) throw new Error('এমন কোড নেই — কার্ড দেখে আবার লিখুন');
  if (d.used) throw new Error('এই কোড আগেই ব্যবহার হয়েছে বা বাতিল');
  if (d.r !== 'plan') throw new Error('এটা দিন বাড়ানোর কোড নয়');
  if (d.phone && d.orderId !== o.id) throw new Error('এই কার্ড অন্য অর্ডারে যুক্ত');
  if (d.expires && d.expires < Date.now()) throw new Error('এই কার্ডের মেয়াদ শেষ');
  await S().setOne('bookcodes', code, { phone: phoneOf(o), orderId: o.id, bound: true });
  await tieCode(o, code, d.days);
  return code;
}
async function giveDays(o) {
  if (!o || o.daysGiven) return;
  try {
    const fresh = await S().getOne(o._col || 'orders', o.id);
    if (!fresh || fresh.daysGiven) return;
    const card = fresh.giftCode ? await S().getOne('bookcodes', fresh.giftCode).catch(() => null) : null;
    if (card && card.used) { await S().setOne(o._col || 'orders', o.id, { daysGiven: card.days }); o.daysGiven = card.days; return; } // the card was used first
    let days = card ? card.days : 0;
    if (!card) for (const id of new Set(books.itemsOf(o).map((it) => it.id))) { const p = await S().getOne('products', id).catch(() => null); if (p) days += freeDays(p); }
    if (!days) return;
    const uid = o.uid || await uidOfPhone(phoneOf(o));
    if (!uid) return; // a new buyer: the card in the parcel
    await S().addPlanDays(uid, days);
    // the card of this order is spent too: typing it later says the days are already there
    if (card) await S().setOne('bookcodes', fresh.giftCode, { used: true, auto: true, by: uid, usedAt: Date.now() });
    await S().setOne(o._col || 'orders', o.id, { daysGiven: days });
    S().notify(uid, `${toBn(days)} দিন সাবস্ক্রিপশন ফ্রি পেলে`, 'তোমার বই পৌঁছেছে — সব অধ্যায়ের প্র্যাকটিস ও মডেল টেস্ট খোলা। কার্ডের কোড আর লাগবে না।', '#/wallet');
    o.daysGiven = days;
  } catch (e) { toast('ফ্রি সাবস্ক্রিপশন যোগ হয়নি: ' + e.message, 'bad'); }
}
async function cardWindow(o, prodList, v) {
  const days = o.giftDays || orderDays(o, prodList);
  const card = o.giftCode ? await S().getOne('bookcodes', o.giftCode).catch(() => null) : null;
  const link = () => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#/gift/${o.giftCode}`;
  const msg = () => `Orbit Academy: আপনার বইয়ের সাথে ${days} দিন অ্যাপ সাবস্ক্রিপশন ফ্রি। কোড: ${o.giftCode} — ${phoneOf(o)} নম্বরের অ্যাকাউন্টে বসান: ${link()}`;
  const md = modal(o.giftCode
    ? `<h2>${ic('gift')} ${toBn(days)} দিনের কার্ড</h2><p style="font-size:26px;font-weight:700;letter-spacing:2px;text-align:center">${esc(o.giftCode)}</p>
       <p class="small muted" style="text-align:center">${esc(phoneOf(o))} নম্বরের জন্য${card && card.expires ? ` · মেয়াদ ${fmtDate(card.expires)}` : ''}${card && card.used ? ' · ব্যবহার হয়ে গেছে' : ''}</p>
       <div class="row" style="justify-content:center;flex-wrap:wrap"><button class="btn" id="ocDl">${ic('download')} কার্ড ডাউনলোড</button><button class="btn ghost" id="ocCopy">${ic('copy')} মেসেজ কপি</button><a class="btn ghost" href="sms:${esc(phoneOf(o))}?body=${encodeURIComponent(msg())}">SMS</a><a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/88${esc(phoneOf(o))}?text=${encodeURIComponent(msg())}">WhatsApp</a></div>`
    : `<h2>${ic('gift')} ${toBn(days)} দিনের কার্ড দিন</h2><p class="small muted">${esc(o.name || '')} · ${esc(phoneOf(o))} — কোডটা এই নম্বরের সাথে বাঁধা থাকবে।</p>
       <button class="btn block" id="ocNew">${ic('plus')} নতুন কার্ড বানান (ডাউনলোড করে প্রিন্ট)</button>
       <p class="small muted" style="text-align:center;margin:10px 0">অথবা আগে ছাপা কার্ড পার্সেলে দিলে সেটার কোড লিখুন</p>
       <div class="gift-in"><input class="input" id="ocIn" placeholder="OB-XXXX-XXXX"><button class="btn ghost" id="ocTie">যুক্ত করুন</button></div>`, { onClose: () => renderShopAdmin(v) });
  const again = async () => { md.close(); await cardWindow(o, prodList, v); };
  if ($('#ocNew', md.el)) $('#ocNew', md.el).onclick = once($('#ocNew', md.el), async () => { try { o.giftCode = await orderCode(o, days); o.giftDays = days; await again(); } catch (e) { toast(e.message, 'bad'); } });
  if ($('#ocTie', md.el)) $('#ocTie', md.el).onclick = once($('#ocTie', md.el), async () => { try { o.giftCode = await tiePrinted(o, $('#ocIn', md.el).value); o.giftDays = (await S().getOne('bookcodes', o.giftCode)).days; await again(); } catch (e) { toast(e.message, 'bad'); } });
  if ($('#ocDl', md.el)) $('#ocDl', md.el).onclick = once($('#ocDl', md.el), async () => { const { downloadCard } = await import('./cards.js'); await downloadCard({ ...(card || { r: 'plan', days }), id: o.giftCode }); });
  if ($('#ocCopy', md.el)) $('#ocCopy', md.el).onclick = async () => { try { await navigator.clipboard.writeText(msg()); toast('কপি হয়েছে', 'ok'); } catch { toast(msg()); } };
}
async function payCashback(o) {
  if (!o || !o.uid || o.cbPaid) return;
  try {
    const cfg = await S().getAppSettings();
    const c = cfg.cashback || {};
    if (!c.on || !(c.pct > 0)) return;
    let amt = Math.floor(((o.subtotal || 0) * c.pct) / 100);
    if (c.max > 0) amt = Math.min(amt, c.max);
    if (amt < 1) return;
    await S().credit(o.uid, amt, 'cashback', `ক্যাশব্যাক — ${o.title || 'বই'}`.slice(0, 120), C.adminName(), { txId: 'cb_' + o.id, mark: { col: o._col || 'orders', id: o.id, flag: 'cbPaid', patch: { cbPaid: true } } });
    S().notify(o.uid, `💰 ${fmtTk(amt)} ক্যাশব্যাক!`, 'বই পৌঁছেছে — ক্যাশব্যাক তোমার ওয়ালেটে যোগ হলো। পরের বই বা MCQ প্ল্যানে ব্যবহার করো।', '#/wallet');
  } catch (e) { toast('ক্যাশব্যাক যায়নি: ' + e.message, 'bad'); }
}
// a teacher's coupon (affiliate): when the order is delivered, the teacher's commission is noted
async function noteCommission(o) {
  if (!o || !o.coupon) return;
  try {
    const c = await S().getOne('coupons', o.coupon);
    if (!c || !c.aff || !(c.affPct > 0)) return;
    if (await S().getOne('commissions', o.id).catch(() => null)) return;
    await S().setOne('commissions', o.id, { tid: c.aff, tname: c.affName || '', coupon: c.id, title: o.title || '', sale: o.subtotal || 0, amount: Math.floor(((o.subtotal || 0) * c.affPct) / 100), paid: false, at: Date.now() }, false);
    S().notify(c.aff, 'নতুন কমিশন', `আপনার কোড ${c.id}-এ বিক্রি পৌঁছেছে — ${fmtTk(Math.floor(((o.subtotal || 0) * c.affPct) / 100))} কমিশন।`, '');
  } catch { /* noted later */ }
}
// refer-and-earn: when an order made with a student's refer code is delivered, that student gets
// the reward in their wallet — once (walletTx ref_<order>), and not for their own phone number
async function payReferral(o) {
  if (!o || !o.coupon || o.refPaid) return;
  try {
    const c = await S().getOne('coupons', o.coupon);
    if (!c || !c.ref) return;
    const cfg = await S().getAppSettings();
    const amt = Math.max(0, Math.round(cfg.refReward ?? 30));
    if (!amt) return;
    const who = await S().getOne('users', c.ref).catch(() => null);
    if (who && who.phone && String(who.phone).slice(-10) === String(o.phone || '').slice(-10)) return; // own order
    await S().credit(c.ref, amt, 'refer', `রেফার পুরস্কার — বন্ধুর অর্ডার পৌঁছেছে (${o.title || ''})`.slice(0, 120), C.adminName(), { txId: 'ref_' + o.id, mark: { col: o._col || 'orders', id: o.id, flag: 'refPaid', patch: { refPaid: true } } });
    await S().setOne('coupons', c.id, { refCount: (c.refCount || 0) + 1, refEarned: (c.refEarned || 0) + amt });
    S().notify(c.ref, 'রেফার করে আয় হয়েছে!', `তোমার কোডে বন্ধুর কেনা বই পৌঁছেছে — ${fmtTk(amt)} তোমার ওয়ালেটে যোগ হলো।`, '#/wallet');
    toast(`রেফার পুরস্কার ${fmtTk(amt)} পাঠানো হয়েছে`, 'ok');
  } catch (e) { toast('রেফার পুরস্কার যায়নি: ' + e.message, 'bad'); }
}
// ----- Steadfast courier (portal.packzy.com). The keys live in secrets/courier, which only the
// owner can read. Each order goes once: its own id is the invoice, and Steadfast refuses a repeat.
const SF = 'https://portal.packzy.com/api/v1';
async function sfCall(k, path, body) {
  let r;
  try { r = await fetch(SF + path, { method: body ? 'POST' : 'GET', headers: { 'Api-Key': k.sfKey, 'Secret-Key': k.sfSecret, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); } catch { throw new Error('Steadfast-এ সংযোগ হয়নি — ইন্টারনেট দেখুন'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.status && j.status !== 200)) {
    const errs = j.errors ? Object.values(j.errors).flat().join(', ') : '';
    throw new Error(r.status === 401 ? 'API Key/Secret ভুল' : errs || j.message || `Steadfast ত্রুটি ${r.status}`);
  }
  return j;
}
// ----- confirm cash-on-delivery orders by phone before they go to the courier -----
// (fewer parcels coming back: a quick call catches fake or mistaken orders)
let confirmOn = true;
// chose online payment, but the money never came
const unpaidOnline = (o) => o.payment === 'advance' && !o.advOk;
// date and time of an order, Bangladesh time: ৩১/১২/২০২৬ · ১০:১৫ PM
const fmtAt = (ts) => {
  if (!ts) return '';
  const d = new Date(new Date(ts).getTime() + 216e5); const h = d.getUTCHours();
  return `${fmtDate(ts)} · ${toBn(`${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')}`)} ${h < 12 ? 'AM' : 'PM'}`;
};
// a search word against a row's text: a number by its digits (Bangla digits, +88, spaces, dashes all ignored)
const enDigits = (t) => String(t || '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
const qHit = (text, q) => {
  const w = enDigits(q).trim().toLowerCase(); if (!w) return true;
  const t = enDigits(text).toLowerCase();
  const d = w.replace(/[\s+\-()]/g, '');
  if (/^\d{3,}$/.test(d)) { const k = d.replace(/^880?/, '0').replace(/^0?/, ''); return t.replace(/\D/g, ' ').split(' ').some((x) => x.length >= 10 && x.replace(/^880?/, '0').replace(/^0?/, '').includes(k)); }
  return t.includes(w);
};
const editedChip = (r) => (r.orig ? ` · <span class="chip warn" title="${esc(r.editedBy || '')}">✏️ বদলানো হয়েছে</span>` : '');
const ORD_F = [['name', 'নাম', 'text', 80], ['phone', 'মোবাইল', 'tel', 11], ['district', 'জেলা', 'text', 60], ['address', 'পূর্ণ ঠিকানা', 'area', 300], ['total', 'মোট দাম (টাকা)', 'num', 7]];
const LEAD_F = [['name', 'নাম', 'text', 80], ['dist', 'জেলা', 'text', 60], ['addr', 'পূর্ণ ঠিকানা', 'area', 300], ['title', 'যা নিতে চেয়েছে', 'text', 160], ['price', 'মোট দাম (টাকা)', 'num', 7]];
// full details of an order or a lead, editable. It closes only by "সেভ করুন" or "বাতিল"; ✕ works only
// while nothing is changed. The first edit keeps the old values in orig, so "আগের অবস্থায় ফিরিয়ে আনুন" can undo.
// the Higher Math offer's choice read back from an order's lines (null: something else is in it)
function hmStateOf(ids) {
  const st = { ver: 'bv', p1: 'none', p2: 'none', c1: false, c2: false };
  if (!ids.length) return null;
  for (const id of ids) {
    if (/^gift-hm[12]-(bv|ev)$/.test(id)) continue;
    const m = /^(.*)-(bv|ev)$/.exec(id);
    if (m) {
      st.ver = m[2]; const b = m[1];
      if (b === 'set-all') { st.p1 = 'both'; st.p2 = 'both'; continue; }
      if (b === 'set-main') { st.p1 = 'main'; st.p2 = 'main'; continue; }
      const hit = [['main', 'hm1', 'hm2'], ['sol', 'hm1-sol', 'hm2-sol'], ['both', 'set-hm1', 'set-hm2']].find(([, a, c]) => b === a || b === c);
      if (!hit) return null;
      st[b === hit[1] ? 'p1' : 'p2'] = hit[0]; continue;
    }
    const c = /^(crs|cpl)-hm(1|2|12)$/.exec(id);
    if (!c) return null;
    if (c[2] !== '2') st.c1 = true;
    if (c[2] !== '1') st.c2 = true;
  }
  return st;
}
const titleOf = (items) => (items.length > 1 ? `${items[0].title} + আরও ${toBn(items.length - 1)}টি` : (items[0] || {}).title || '');
// the order's products, changeable: for the Higher Math offer by version, books and course (the offer's own
// cheapest lines and today's prices); for anything else product by product
function itemsEditor(box, rec, prods, hm, onChange) {
  const P = Object.fromEntries(prods.map((p) => [p.id, p]));
  const price = (id) => (P[id] ? P[id].price || 0 : 0);
  const mrpOf = (id) => { const p = P[id]; if (!p) return 0; if (p.includes && p.includes.length) return p.includes.reduce((a, x) => a + price(x), 0); return Math.max(p.mrp || 0, p.price || 0); };
  let items = books.itemsOf(rec).map((it) => ({ id: it.id, title: it.title || (P[it.id] || {}).title || it.id, qty: it.qty || 1, price: it.price ?? price(it.id) }));
  let hst = hm ? hmStateOf(items.map((it) => it.id)) : null;
  let mode = hst ? 'hm' : 'free';
  // the tab that shows the order's present choice
  let tab = !hst ? 'combo' : hst.p1 === 'none' && hst.p2 === 'none' ? 'course' : hst.p1 === hst.p2 && hst.p1 !== 'sol' ? 'combo' : hst.p1 !== 'none' ? 'p1' : 'p2';
  let rows = items.map((it) => ({ id: it.id, qty: it.qty }));
  let warn = '';
  const line = (id, qty) => ({ id, title: P[id].title, qty, price: P[id].price || 0 });
  const fromHm = () => {
    const ids = hm.linesFor(hst).filter((id) => !/^gift-/.test(id) || P[id]);
    const miss = ids.filter((id) => !P[id]);
    if (miss.length) { warn = `এই বাছাইয়ের প্রোডাক্ট দোকানে নেই: ${miss.join(', ')}`; return; }
    warn = ''; items = ids.map((id) => line(id, 1)); rows = items.map((it) => ({ id: it.id, qty: 1 }));
  };
  const fromRows = () => { warn = ''; items = rows.filter((r) => P[r.id]).map((r) => line(r.id, Math.max(1, r.qty || 1))); };
  const sub = () => items.reduce((a, x) => a + (x.price || 0) * (x.qty || 1), 0);
  const sorted = prods.slice().sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'bn'));
  // the offer page's cards: the same titles, prices, "% কম" and what is inside
  const off = (now, was) => toBn(Math.round((1 - now / was) * 100));
  const INC_IC = { m: 'book', s: 'checkCircle', v: 'play' };
  const incHtml = (inc) => (inc && inc.length ? `<span class="hmo-inc">${inc.map(([k, t]) => `<i class="${k}">${ic(INC_IC[k])}${t}</i>`).join('')}</span>` : '');
  const opt = (key, on, title, s, now, was, badge = '', inc = null) => `<button type="button" class="hmo-opt ${on ? 'on' : ''} ${badge ? 'has-bd' : ''}" data-k="${key}" aria-pressed="${on}">
      ${badge ? `<em class="hmo-badge">${ic('star')}${badge}</em>` : ''}<span class="hmo-radio" aria-hidden="true"></span>
      <span class="hmo-ot"><b>${title}</b><small>${s}</small></span>
      <span class="hmo-pr"><b>${fmtTk(now)}</b>${was > now ? `<span class="hmo-was"><s>${fmtTk(was)}</s><em class="hmo-off">${off(now, was)}% কম</em></span>` : ''}</span>${incHtml(inc)}</button>`;
  const hmHtml = () => {
    const { BOOK, ALL_SET, MAINS, COURSE, WITH, PICK, nVids, vid } = hm.HM_PICK; const v = hst.ver;
    const vt = (n) => `${toBn(n)}টি ভিডিও`;
    const isAll = hst.p1 === 'both' && hst.p2 === 'both';
    const INC_MAINS = [['m', '১ম পত্র · মূল বই'], ['m', '২য় পত্র · মূল বই']];
    const INC_ALL = [['m', '১ম পত্র · মূল বই'], ['s', '১ম পত্র · সমাধান বই'], ['m', '২য় পত্র · মূল বই'], ['s', '২য় পত্র · সমাধান বই']];
    const crsCost = (x) => hm.linesFor(x).filter((id) => /^(crs|cpl)-/.test(id)).reduce((a, id) => a + price(id), 0);
    const partTab = (p, n) => `<div class="hmo-sec"><h3>${n} পত্র — কোনটা নেবে?</h3>
      ${PICK.map(([k, t, s]) => opt(`${p}:${k}`, hst[p] === k, t, s, price(vid(BOOK[p][k], v)), k === 'both' ? mrpOf(vid(BOOK[p].both, v)) : 0, k === 'both' ? 'সবচেয়ে জনপ্রিয়' : '', [...(k !== 'sol' ? [['m', `${n} পত্র · মূল বই`]] : []), ...(k !== 'main' ? [['s', `${n} পত্র · সমাধান বই`]] : [])])).join('')}
      ${hst[p] !== 'none' ? `<button type="button" class="linkbtn small" data-clear="${p}">${ic('trash')} ${n} পত্রের বই বাদ দিন</button>` : ''}</div>`;
    return `<div class="hmo-vsw" role="radiogroup">${[['bv', 'বাংলা ভার্সন'], ['ev', 'English Version']].map(([k, n]) => `<button type="button" class="${v === k ? 'on' : ''}" data-ver="${k}">${n}</button>`).join('')}</div>
      <div class="hmo-tabs" role="tablist">${[['combo', 'কম্বো'], ['p1', '১ম পত্র'], ['p2', '২য় পত্র'], ['course', 'কোর্স']].map(([k, n]) => `<button type="button" class="${tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
      ${tab === 'combo' ? `<div class="hmo-sec"><h3>দুই পত্র একসাথে — সবচেয়ে বেশি সাশ্রয়</h3>
        ${opt('combo:mains', hst.p1 === 'main' && hst.p2 === 'main', 'দুই পত্রের মূল বই', 'শুধু মূল বই — সমাধান বই নেই', price(vid(MAINS, v)), mrpOf(vid(MAINS, v)), '', INC_MAINS)}
        ${opt('combo:books', isAll && !hst.c1 && !hst.c2, 'দুই পত্রের মূল বই + সমাধান বই', 'মোট ৪টি বই', price(vid(ALL_SET, v)), mrpOf(vid(ALL_SET, v)), '', INC_ALL)}
        ${opt('combo:all', isAll && hst.c1 && hst.c2, '৪টি বই + দুই পত্রের ভিডিও কোর্স', `সব একসাথে · ${vt(nVids('p1') + nVids('p2'))}`, price(vid(ALL_SET, v)) + price(WITH.both), mrpOf(vid(ALL_SET, v)) + price(COURSE.both), 'সবচেয়ে ভালো', [...INC_ALL, ['v', 'দুই পত্রের ভিডিও কোর্স']])}</div>` : ''}
      ${tab === 'p1' ? partTab('p1', '১ম') : ''}${tab === 'p2' ? partTab('p2', '২য়') : ''}
      ${tab === 'course' ? `<div class="hmo-sec"><h3>ভিডিও কোর্স — বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া</h3>
        ${opt('course:p1', hst.c1 && !hst.c2, '১ম পত্রের কোর্স', `${vt(nVids('p1'))} · ১০টি অধ্যায়${hst.p1 === 'none' ? ' · মূল বই + সমাধান বই ফ্রি' : ''}`, crsCost({ ...hst, c1: true, c2: false }), hst.p1 !== 'none' ? price(COURSE.p1) : 0)}
        ${opt('course:p2', hst.c2 && !hst.c1, '২য় পত্রের কোর্স', `${vt(nVids('p2'))} · ১০টি অধ্যায়${hst.p2 === 'none' ? ' · মূল বই + সমাধান বই ফ্রি' : ''}`, crsCost({ ...hst, c1: false, c2: true }), hst.p2 !== 'none' ? price(COURSE.p2) : 0)}
        ${opt('course:both', hst.c1 && hst.c2, 'দুই পত্রের কোর্স', `${vt(nVids('p1') + nVids('p2'))} · ২০টি অধ্যায়${hst.p1 === 'none' && hst.p2 === 'none' ? ' · ৪টি বই ফ্রি' : ''}`, crsCost({ ...hst, c1: true, c2: true }), price(COURSE.p1) + price(COURSE.p2), 'দুটো একসাথে কম')}
        ${hst.c1 || hst.c2 ? `<button type="button" class="linkbtn small" data-clear="course">${ic('trash')} কোর্স বাদ দিন</button>` : ''}</div>` : ''}`;
  };
  const draw = () => {
    box.innerHTML = `<div class="dd-items${mode === 'hm' ? ' dd-hm' : ''}"><b>🛒 প্রোডাক্ট</b>
      ${mode === 'hm' ? hmHtml()
    : `${rows.map((r, i) => `<div class="dd-row"><select class="input" data-ip="${i}" style="flex:1;min-width:0"><option value="">— প্রোডাক্ট বাছুন —</option>${sorted.map((p) => `<option value="${esc(p.id)}"${p.id === r.id ? ' selected' : ''}>${esc(p.title || p.id)} — ${fmtTk(p.price || 0)}</option>`).join('')}</select>
        <input class="input" data-iq="${i}" inputmode="numeric" value="${r.qty}" style="width:56px" title="কয়টি"><button type="button" class="od-ib" data-ix="${i}" title="বাদ দিন">✕</button></div>`).join('')}
        <button type="button" class="btn small ghost" id="ddAdd">➕ প্রোডাক্ট যোগ করুন</button>`}
      ${warn ? `<p class="small bad-text">${esc(warn)}</p>` : ''}
      <div class="dd-lines"><small class="muted">অর্ডারে যা থাকবে</small>${items.map((it) => `<div class="txrow"><span>${/^gift-/.test(it.id) ? '🎁 ' : ''}${esc(it.title)} × ${toBn(it.qty)}</span><b>${it.price ? fmtTk(it.price * it.qty) : 'ফ্রি'}</b></div>`).join('') || '<p class="small bad-text">কোনো প্রোডাক্ট নেই</p>'}
        <div class="txrow"><span>উপমোট</span><b>${fmtTk(sub())}</b></div></div>
      ${hm && mode === 'free' && hmStateOf(rows.map((r) => r.id).filter(Boolean)) ? '<button type="button" class="btn small ghost" id="ddHm">📘 অফার পাতার মতো বাছুন</button>' : ''}
      ${mode === 'hm' ? '<button type="button" class="btn small ghost" id="ddFree">অন্য প্রোডাক্ট (পুরো তালিকা)</button>' : ''}</div>`;
    const go = (f) => () => { f(); if (mode === 'hm') fromHm(); else fromRows(); draw(); onChange(); };
    $$('[data-ver]', box).forEach((b) => b.onclick = go(() => { hst.ver = b.dataset.ver; }));
    $$('[data-tab]', box).forEach((b) => b.onclick = () => { tab = b.dataset.tab; draw(); });
    $$('[data-clear]', box).forEach((b) => b.onclick = go(() => { if (b.dataset.clear === 'course') { hst.c1 = false; hst.c2 = false; } else hst[b.dataset.clear] = 'none'; }));
    // a card pressed: the same choice as on the offer page
    $$('.hmo-opt', box).forEach((b) => b.onclick = go(() => {
      const [grp, k] = b.dataset.k.split(':');
      if (grp === 'combo') Object.assign(hst, k === 'mains' ? { p1: 'main', p2: 'main' } : { p1: 'both', p2: 'both', c1: k === 'all', c2: k === 'all' });
      else if (grp === 'course') Object.assign(hst, { c1: k === 'p1' || k === 'both', c2: k === 'p2' || k === 'both' });
      else hst[grp] = hst[grp] === k ? 'none' : k;
    }));
    $$('[data-ip]', box).forEach((s) => s.onchange = go(() => { rows[+s.dataset.ip].id = s.value; }));
    $$('[data-iq]', box).forEach((q) => q.onchange = go(() => { rows[+q.dataset.iq].qty = Math.min(99, Number(q.value.replace(/[^\d]/g, '')) || 1); }));
    $$('[data-ix]', box).forEach((x) => x.onclick = go(() => { rows.splice(+x.dataset.ix, 1); }));
    if ($('#ddAdd', box)) $('#ddAdd', box).onclick = go(() => { rows.push({ id: '', qty: 1 }); });
    if ($('#ddFree', box)) $('#ddFree', box).onclick = () => { mode = 'free'; draw(); };
    if ($('#ddHm', box)) $('#ddHm', box).onclick = go(() => { hst = hmStateOf(rows.map((r) => r.id).filter(Boolean)); mode = 'hm'; });
  };
  draw();
  return { get items() { return items; }, sub, get ok() { return !warn && items.length > 0; } };
}
// an order taken by hand (Messenger, phone, in person): name, number, address and the products picked like on
// the offer page; it is saved as a cash-on-delivery order from a visitor, marked "অফলাইন", and then goes on as any other
async function offlineWindow(prods, cfg, onDone, sf, more) {
  const hm = await import('./hm-offer.js').catch(() => null);
  const P = Object.fromEntries(prods.map((x) => [x.id, x]));
  const st0 = { ver: 'bv', p1: 'main', p2: 'main', c1: false, c2: false };
  const rec = hm && hm.linesFor ? { items: hm.linesFor(st0).filter((id) => P[id]).map((id) => ({ id, qty: 1, title: P[id].title, price: P[id].price || 0 })) } : { items: [] };
  const md = modal(`<h2>💬 অফলাইন পার্সেল যোগ করুন</h2>
    <p class="small muted">মেসেঞ্জার, ফোন বা সরাসরি পাওয়া অর্ডার। সেভ করলে অন্য অর্ডারের মতো তালিকায় আসবে, তারপর কুরিয়ারে পাঠাতে পারবেন।</p>
    <label class="field"><span>নাম</span><input class="input" id="ofN" maxlength="80" autocomplete="off"></label>
    <label class="field"><span>মোবাইল নম্বর</span><input class="input" id="ofP" inputmode="tel" maxlength="14" placeholder="01XXXXXXXXX" autocomplete="off"></label>
    <p class="small" id="ofPh" hidden></p>
     <div class="of-fc" id="ofFc" hidden></div>
    <label class="field"><span>জেলা</span><input class="input" id="ofD" maxlength="60" autocomplete="off"></label>
    <label class="field"><span>পূর্ণ ঠিকানা</span><textarea class="input" id="ofA" rows="2" maxlength="300"></textarea></label>
    <div id="ofIt"></div>
    <div class="dd-lines"><div class="txrow"><span>ডেলিভারি চার্জ</span><input class="input" id="ofF" inputmode="numeric" style="width:90px;text-align:right"></div>
      <div class="txrow"><span>ছাড় (থাকলে)</span><input class="input" id="ofX" inputmode="numeric" value="0" style="width:90px;text-align:right"></div>
      <div class="txrow"><span><b>মোট দাম (ক্রেতা দেবে)</b></span><input class="input" id="ofT" inputmode="numeric" style="width:90px;text-align:right;font-weight:700"></div></div>
    <label class="field"><span>পেমেন্ট</span><select class="input" id="ofY"><option value="cod">ক্যাশ অন ডেলিভারি</option><option value="advance">অগ্রিম টাকা পাওয়া গেছে (বিকাশ/নগদ)</option></select></label>
    <label class="field" id="ofTw" hidden><span>ট্রানজেকশন আইডি / কোন নম্বর থেকে</span><input class="input" id="ofTr" maxlength="40" autocomplete="off"></label>
    <label class="field"><span>নোট (ঐচ্ছিক, শুধু অ্যাডমিনরা দেখবেন)</span><input class="input" id="ofO" maxlength="200" autocomplete="off"></label>
    <div class="row-end" style="gap:8px;margin-top:12px"><button class="btn ghost" id="ofNo">বাতিল</button><button class="btn ok" id="ofGo">✅ অর্ডার সেভ করুন</button></div>`, { locked: true, wide: true });
  const $m = (q) => $(q, md.el);
  const num = (q) => Number(String($m(q).value).replace(/[^\d]/g, '')) || 0;
  const en = (x) => String(x || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
  let feeTouched = false; let totTouched = false;
  const fee = () => feeFor(ed.sub(), cfg, $m('#ofY').value, $m('#ofD').value);
  const recalc = () => { if (!feeTouched) $m('#ofF').value = String(fee()); if (!totTouched) $m('#ofT').value = String(Math.max(0, ed.sub() + num('#ofF') - num('#ofX'))); };
  const ed = itemsEditor($m('#ofIt'), rec, prods, hm && hm.HM_PICK ? hm : null, recalc);
  recalc();
  $m('#ofF').oninput = () => { feeTouched = true; totTouched = false; recalc(); };
  $m('#ofX').oninput = () => { totTouched = false; recalc(); };
  $m('#ofT').oninput = () => { totTouched = true; };
  $m('#ofD').oninput = recalc;
  $m('#ofY').onchange = () => { $m('#ofTw').hidden = $m('#ofY').value !== 'advance'; recalc(); };
  // the number's courier (Steadfast) report, as soon as a full number is typed
  const showFc = async (ph) => {
    const fc = $m('#ofFc'); if (fc.dataset.ph === ph) return; fc.dataset.ph = ph; fc.hidden = false;
    if (!sf) { fc.innerHTML = '<span class="small muted">🛡️ কুরিয়ার রিপোর্ট দেখতে আগে Steadfast যুক্ত করুন (কুরিয়ার ও ফাইল ট্যাব)।</span>'; return; }
    fc.innerHTML = '<span class="small muted">🛡️ কুরিয়ার রিপোর্ট খোঁজা হচ্ছে…</span>';
    let rep = null, err = '';
    try { rep = await fraud.check(S(), sf, ph); } catch (e) { err = e.message; }
    if (fc.dataset.ph !== ph) return;
    const pc = (n) => (n === null || n === undefined ? '—' : `${toBn(Math.round(n))}%`);
    fc.innerHTML = err ? `<span class="small muted">🛡️ ${esc(err)}</span>` : !rep ? '<span class="small muted">🛡️ রিপোર্ট পাওয়া যায়নি।</span>'
      : `<div class="row-between" style="gap:8px;flex-wrap:wrap"><b>🛡️ কুরিয়ার রিপোর্ট</b>${fraud.chip(rep)}</div>
        ${rep.band === 'none' || rep.del === null ? '<p class="small muted" style="margin:6px 0 0">এই নম্বরে আগে কোনো পার্সেল যায়নি — নতুন ক্রেতা হতে পারে, ফোনে নিশ্চিত হয়ে নিন।</p>'
        : `<div class="in-mini" style="margin-top:6px"><span>পৌঁছেছে <b>${pc(rep.del)}</b></span><span>বাতিল <b>${pc(rep.can)}</b></span><span>ফেরত <b>${pc(rep.ret)}</b></span></div>`}
        <button type="button" class="btn small ghost" id="ofFcD" style="margin-top:6px">বিস্তারিত রিপোর্ট</button>`;
    const d = fc.querySelector('#ofFcD'); if (d) d.onclick = () => fraud.detail(S(), sf, ph, $m('#ofN').value.trim(), null, more ? () => more(ph) : null);
  };
  // the number's past orders, as soon as it is typed
  $m('#ofP').oninput = async () => {
    const ph = en($m('#ofP').value).replace(/\D/g, '').replace(/^880/, '0'); const box = $m('#ofPh');
    if (!/^01[3-9]\d{8}$/.test(ph)) { box.hidden = true; $m('#ofFc').hidden = true; $m('#ofFc').dataset.ph = ''; return; }
    const k = ph.slice(-10);
    showFc(ph);
    const all = [...(await S().list('orders').catch(() => [])), ...(await S().list('guestOrders').catch(() => []))].filter((x) => String(x.phone || '').replace(/\D/g, '').slice(-10) === k);
    const bl = await S().getOne('blocked', ph).catch(() => null);
    box.hidden = !all.length && !bl;
    box.innerHTML = `${bl ? '<span class="chip bad">ব্লক করা নম্বর</span> ' : ''}${all.length ? `এই নম্বরে আগে ${toBn(all.length)}টি অর্ডার: ${all.map((x) => `${OSTAT[x.status] || 'নতুন'}`).join(', ')}` : ''}`;
    if (!$m('#ofN').value && all[0]) { $m('#ofN').value = all[0].name || ''; $m('#ofD').value = all[0].district || ''; $m('#ofA').value = all[0].address || ''; recalc(); }
  };
  const dirty = () => ['#ofN', '#ofP', '#ofA'].some((q) => $m(q).value.trim());
  md.el.addEventListener('click', (e) => { if (e.target.closest('.modal-x') && dirty()) { e.stopPropagation(); e.preventDefault(); toast('লেখা আছে — "অর্ডার সেভ করুন" বা "বাতিল" চাপুন', 'bad'); } }, true);
  $m('#ofNo').onclick = async () => { if (dirty() && !(await confirmBox('যা লিখেছেন তা বাদ দিয়ে বন্ধ করবেন?', 'হ্যাঁ, বাদ দিন'))) return; md.close(); };
  $m('#ofGo').onclick = once($m('#ofGo'), async () => {
    const name = $m('#ofN').value.trim(); const phone = en($m('#ofP').value).replace(/\D/g, '').replace(/^880/, '0');
    const district = $m('#ofD').value.trim(); const address = $m('#ofA').value.trim();
    if (!name) return toast('নাম লিখুন', 'bad');
    if (!/^01[3-9]\d{8}$/.test(phone)) return toast('মোবাইল নম্বর ঠিক নেই (01 দিয়ে ১১ সংখ্যা)', 'bad');
    if (address.length < 5) return toast('পূর্ণ ঠিকানা লিখুন', 'bad');
    if (!ed.ok) return toast('প্রোডাক্ট ঠিক করে বাছুন', 'bad');
    const total = num('#ofT'); if (!(total > 0)) return toast('মোট দাম লিখুন', 'bad');
    const items = ed.items; const payment = $m('#ofY').value;
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = 'OA' + Array.from(crypto.getRandomValues(new Uint8Array(7)), (b) => A[b % A.length]).join('');
    const title = titleOf(items); const now = Date.now(); const by = C.adminName();
    const data = { name, phone, district, address, items, title, qty: items.reduce((a, x) => a + x.qty, 0), subtotal: ed.sub(), delivery: num('#ofF'), ...(num('#ofX') ? { discount: num('#ofX') } : {}), total,
      payment, ...(payment === 'advance' ? { trx: $m('#ofTr').value.trim() || 'অফলাইন', payFrom: 'অফলাইন', advOk: true } : {}), status: 'new', guest: true, src: '', code, ch: 'offline', offline: true, offlineBy: by,
      confirmed: true, confirmedBy: `${by} (অফলাইন অর্ডার)`, confirmedAt: now, ...($m('#ofO').value.trim() ? { note: $m('#ofO').value.trim() } : {}), createdAt: now };
    const id = S().newId('guestOrders');
    try { await S().setOne('guestOrders', id, data, false); } catch (e) { return toast('সেভ হলো না: ' + e.message, 'bad'); }
    S().setOne('track', code, { title, status: 'new', p2: phone.slice(-2), total, createdAt: now }, false).catch(() => {});
    md.close(); toast(`অর্ডার যোগ হয়েছে · কোড ${code}`, 'ok'); onDone();
  });
}
function detailsWindow(rec, { col, id, fields, head, info, onDone, prods, hm }) {
  const cur = (k) => (k === 'price' ? (rec.price ?? rec.value ?? '') : (rec[k] ?? ''));
  const inp = (k, t, max) => (t === 'area' ? `<textarea class="input" data-dk="${k}" rows="3" maxlength="${max}">${esc(cur(k))}</textarea>`
    : `<input class="input" data-dk="${k}" ${t === 'num' ? 'inputmode="numeric"' : t === 'tel' ? 'inputmode="tel"' : ''} maxlength="${max}" value="${esc(cur(k))}">`);
  const oldTxt = rec.orig ? [...fields.filter(([k]) => String(rec.orig[k] ?? '') !== String(cur(k))).map(([k, n]) => `${n}: <s>${esc(String(rec.orig[k] ?? (k === 'price' ? rec.value || '' : '')) || 'ছিল না')}</s>`),
    ...('items' in rec.orig && rec.orig.title !== rec.title ? [`প্রোডাক্ট: <s>${esc(rec.orig.title || 'ছিল না')}</s>`] : [])].join(' · ') : '';
  const md = modal(`<h2>📋 ${head}</h2>${info}${prods ? '<div id="ddIt"></div>' : ''}
    ${fields.map(([k, n, t, max]) => `<label class="field"><span>${n}</span>${inp(k, t, max)}</label>`).join('')}
    ${rec.orig ? `<p class="small muted">✏️ ${esc(rec.editedBy || '')} ${fmtAt(rec.editedAt)}-এ বদলেছেন${oldTxt ? ` · আগে ছিল — ${oldTxt}` : ''}</p>` : ''}
    <div class="row-between" style="margin-top:12px;gap:8px;flex-wrap:wrap"><span>${rec.orig ? '<button class="btn ghost" id="ddBack">↩️ আগের অবস্থায় ফিরিয়ে আনুন</button>' : ''}</span>
    <span style="display:flex;gap:8px"><button class="btn ghost" id="ddNo">বাতিল</button><button class="btn ok" id="ddSave" disabled>সেভ করুন</button></span></div>`, { locked: true });
  // a new choice of products puts the new price in "মোট দাম" (delivery and discounts as they were); it can still be typed over
  const fees = (rec.delivery || 0) - (rec.discount || 0) - (rec.onlineOff || 0);
  const ed = prods ? itemsEditor($('#ddIt', md.el), rec, prods, hm, () => {
    const t = $('[data-dk="total"]', md.el); if (t && ed.ok) t.value = String(Math.max(0, ed.sub() + fees));
    md.el.dispatchEvent(new Event('input'));
  }) : null;
  const read = () => ({ ...Object.fromEntries(fields.map(([k, , t]) => { const x = $(`[data-dk="${k}"]`, md.el).value.trim(); return [k, t === 'num' ? (x === '' ? '' : Number(x.replace(/[^\d]/g, '')) || 0) : x]; })),
    ...(ed ? { items: JSON.stringify(ed.items) } : {}) });
  const start = read();
  const changed = () => { const r = read(); return Object.keys(r).filter((k) => String(r[k]) !== String(start[k])); };
  md.el.addEventListener('click', (e) => { if (e.target.closest('.modal-x') && changed().length) { e.stopPropagation(); e.preventDefault(); toast('বদল করেছেন — আগে "সেভ করুন" বা "বাতিল" চাপুন', 'bad'); } }, true);
  md.el.addEventListener('input', () => { $('#ddSave', md.el).disabled = !changed().length; });
  $('#ddNo', md.el).onclick = async () => { if (changed().length && !(await confirmBox('যা বদলেছেন তা বাদ দিয়ে বন্ধ করবেন?', 'হ্যাঁ, বাদ দিন'))) return; md.close(); };
  $('#ddSave', md.el).onclick = once($('#ddSave', md.el), async () => {
    const r = read(); const ks = changed(); if (!ks.length) return md.close();
    if ('name' in r && !r.name) return toast('নাম খালি রাখা যাবে না', 'bad');
    if ('phone' in r && !/^01[3-9]\d{8}$/.test(r.phone)) return toast('মোবাইল নম্বর ঠিক নেই (01 দিয়ে ১১ সংখ্যা)', 'bad');
    if ('total' in r && !(r.total > 0)) return toast('মোট দাম লিখুন', 'bad');
    const newItems = ks.includes('items');
    if (newItems && !ed.ok) return toast('প্রোডাক্ট ঠিক করে বাছুন', 'bad');
    const patch = Object.fromEntries(ks.filter((k) => k !== 'items').map((k) => [k, r[k] === '' ? null : r[k]]));
    const IK = ['items', 'title', 'qty', 'subtotal'];
    if (newItems) {
      const its = ed.items;
      Object.assign(patch, { items: its, title: titleOf(its), qty: its.reduce((a, x) => a + x.qty, 0), subtotal: ed.sub() });
      // a course already waiting to be added: the wait list follows the new products
      if (rec.courseDue && !rec.smsCourse) patch.courseIds = [...new Set(its.flatMap((it) => (prods.find((p) => p.id === it.id) || {}).courses || []))];
    }
    const orig = { ...(rec.orig || Object.fromEntries(fields.map(([k]) => [k, rec[k] ?? null]))),
      ...(newItems && !(rec.orig && 'items' in rec.orig) ? Object.fromEntries(IK.map((k) => [k, rec[k] ?? null])) : {}) };
    const all = { ...patch, orig, edited: true, editedBy: C.adminName(), editedAt: Date.now() };
    try { await S().setOne(col, id, all); } catch (e) { return toast('সেভ হলো না: ' + e.message, 'bad'); }
    md.close(); toast('সেভ হয়েছে', 'ok'); onDone(patch);
  });
  if (rec.orig) $('#ddBack', md.el).onclick = once($('#ddBack', md.el), async () => {
    if (!(await confirmBox('সব বদল মুছে অর্ডারের আগের তথ্যে ফিরিয়ে আনবেন?', 'হ্যাঁ, ফিরিয়ে আনুন'))) return;
    const patch = Object.fromEntries([...new Set([...fields.map(([k]) => k), ...Object.keys(rec.orig)])].map((k) => [k, rec.orig[k] ?? null]));
    try { await S().setOne(col, id, { ...patch, orig: null, edited: false, revertedBy: C.adminName(), revertedAt: Date.now() }); } catch (e) { return toast('হলো না: ' + e.message, 'bad'); }
    md.close(); toast('আগের অবস্থায় ফিরেছে', 'ok'); onDone(patch);
  });
}
// why the order button did not go through, as the offer page reports it
const LSTUCK = { empty: 'কিছু বাছেনি', agree: 'শর্তে টিক দেয়নি', save: 'অর্ডার সেভ হয়নি', form: 'নাম বা পুরো ঠিকানা দেয়নি' };
const needsCall = (o) => o.status === 'new' && !o.confirmed && o.payment !== 'wallet' && !(o.payment === 'advance' && o.advOk);
export const CANCEL_REASONS = { nocall: 'ফোন ধরেনি', fake: 'ভুয়া/মজা করে অর্ডার', price: 'দাম বেশি মনে হয়েছে', late: 'দেরি হয়েছে', mind: 'মত বদলেছে', wrong: 'ভুল বই/ঠিকানা', dup: 'একই অর্ডার দুবার', stock: 'স্টক নেই', other: 'অন্য কারণ' };
function askCancel(o) {
  return new Promise((res) => {
    const md = modal(`<h2>নিশ্চিত? অর্ডার বাতিল — কারণ</h2><p class="small muted">${esc(o.name || '')} · ${esc(o.title || '')}</p><p class="small">বাতিল অর্ডার মুছে যায় না — নিচে "🗑️ রিসাইকেল বিন"-এ ৩০ দিন থাকবে, চাইলে ফিরিয়ে আনা যাবে।</p>
      <div class="cr-pick">${Object.entries(CANCEL_REASONS).map(([k, n], i) => `<label><input type="radio" name="cr" value="${k}" ${i === 0 ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      <label class="field"><span>ক্রেতাকে যা জানাবেন (ঐচ্ছিক)</span><input id="crN" maxlength="150"></label>
      <div class="row-end"><button class="btn bad" id="crGo">হ্যাঁ, বাতিল করুন</button></div>`, { onClose: () => res(null) });
    md.el.querySelector('#crGo').onclick = () => { const reason = (md.el.querySelector('input[name=cr]:checked') || {}).value || 'other'; const note = md.el.querySelector('#crN').value.trim(); res({ reason, note }); md.close(); };
  });
}
async function cancelOrder(o, reason, note) {
  const back = o.payment === 'wallet' && !o.refunded;
  const patch = { status: 'cancelled', note, cancelReason: reason, cancelledBy: C.adminName(), cancelledAt: Date.now() };
  if (back) await refundOnce(o.uid, o.total, `অর্ডার বাতিল: ${o.title}`, 'orders', o.id, patch);
  else await S().setOne(o._col || 'orders', o.id, patch);
  syncTrack(o, { status: 'cancelled' });
  S().notify(o.uid, 'অর্ডার বাতিল হয়েছে', `${o.title}${note ? ' — ' + note : ''}${back ? ` · ${fmtTk(o.total)} ওয়ালেটে ফেরত এসেছে` : ''}`, '#/orders');
}
async function shipOrder(o, create) {
  const col = o._col || 'orders';
  const fresh0 = await S().getOne(col, o.id);
  const fresh = fresh0 && { ...fresh0, id: o.id, _col: col };
  if (!fresh || fresh.cid) throw new Error('আগেই কুরিয়ারে গেছে');
  if (fresh.status === 'cancelled') throw new Error('অর্ডারটা বাতিল');
  if (confirmOn && needsCall(fresh)) throw new Error('আগে ফোন করে অর্ডারটা কনফার্ম করুন');
  if (fresh.payment === 'advance' && !fresh.advOk) throw new Error('অ্যাডভান্স টাকা আগে মিলিয়ে "টাকা পেয়েছি" চাপুন');
  const phone = String(fresh.phone || '').replace(/\D/g, '').replace(/^88/, '');
  if (!/^01\d{9}$/.test(phone)) throw new Error('মোবাইল নম্বর ঠিক নেই');
  const sent = await create(fresh, phone, fresh.payment === 'cod' ? fresh.total : 0);
  await takeStock(fresh);
  await S().setOne(col, fresh.id, { ...sent, status: 'shipped', shippedBy: C.adminName(), shippedAt: Date.now() });
  syncTrack(fresh, { status: 'shipped', tracking: sent.tracking, courier: sent.courier });
  S().notify(fresh.uid, 'অর্ডার কুরিয়ারে পাঠানো হয়েছে', `${fresh.title} · ${courierName(sent)} ট্র্যাকিং ${sent.tracking}`, '#/orders');
}
const sendToSteadfast = (k, o) => shipOrder(o, async (fresh, phone, cod) => {
  const j = await sfCall(k, '/create_order', {
    invoice: fresh.id, recipient_name: String(fresh.name || '').slice(0, 100), recipient_phone: phone,
    recipient_address: [fresh.address, fresh.district].filter(Boolean).join(', ').slice(0, 250), cod_amount: cod, note: `${fresh.title} × ${fresh.qty}`.slice(0, 200),
  });
  const c = j.consignment || {};
  if (!c.consignment_id) throw new Error(j.message || 'Steadfast কনসাইনমেন্ট দেয়নি');
  return { courier: 'steadfast', cid: c.consignment_id, tracking: c.tracking_code || '', courierStatus: c.status || 'pending' };
});
// asks both couriers about parcels on the way, at most once in half an hour; a delivered book then
// gets everything a delivered order gets, without anyone pressing a button
let syncing = false;
export async function autoSyncCouriers() {
  if (syncing || !C || Date.now() - (+localStorage.getItem('orbit_sync_at') || 0) < 30 * 60000) return 0;
  syncing = true;
  let n = 0;
  try {
    // parcels the Google script marked delivered still owe their referral, cashback, commission and
    // practice unlock: those are money rules and stay here
    const due = (await Promise.all(['orders', 'guestOrders'].map((col) => S().list(col, 'rewardsDue', true).then((l) => l.map((o) => ({ ...o, _col: col }))).catch(() => [])))).flat();
    for (const o of due) { try { await payReferral(o); await payCashback(o); await noteCommission(o); await grantUnlocks(o); await S().setOne(o._col, o.id, { rewardsDue: !!o.courseWait }); n += 1; } catch { /* next time */ } }
    const cour = await S().getOne('secrets', 'courier').catch(() => null);
    const sf = cour && cour.sfKey && cour.sfSecret ? cour : null;
    const rx = rxConfig(cour);
    pth = pthConfig(cour);
    if (!sf && !rx && !pth) return n;
    localStorage.setItem('orbit_sync_at', String(Date.now()));
    const [mine, guests] = await Promise.all([S().list('orders').catch(() => []), S().list('guestOrders').catch(() => [])]);
    const onWay = [...mine, ...guests.map((o) => ({ ...o, _col: 'guestOrders' }))].filter((o) => o.cid && !['delivered', 'cancelled', 'returned'].includes(o.status));
    for (const o of onWay) { try { if (await syncCourier(sf, rx, o)) n += 1; } catch { /* try the rest */ } }
  } finally { syncing = false; }
  return n;
}
let pth = null;
async function syncCourier(sf, rx, o) {
  let st = '';
  if (o.courier === 'pathao') { if (!pth) return false; st = await pathaoStatus(S(), o.cid); } else if (o.courier === 'redx') { if (!rx) return false; st = await redxStatus(rx, o.cid); } else { if (!sf) return false; st = (await sfCall(sf, `/status_by_cid/${encodeURIComponent(o.cid)}`)).delivery_status; }
  if (!st || st === o.courierStatus) return false;
  const done = st === 'delivered' || st === 'partial_delivered' || (o.courier === 'redx' && st === 'paid' && o.status !== 'delivered') || (o.courier === 'pathao' && pthDone(st));
  await S().setOne(o._col || 'orders', o.id, { courierStatus: st, ...(done ? { status: 'delivered', deliveredAt: Date.now() } : {}) });
  if (done && o.status !== 'delivered') { S().notify(o.uid, 'অর্ডার পৌঁছেছে', `${o.title} × ${toBn(o.qty)}`, '#/orders'); syncTrack(o, { status: 'delivered' }); await payReferral(o); await payCashback(o); await noteCommission(o); await grantUnlocks(o); await giveDays(o); }
  return true;
}
function courierSettings(cur, done) {
  const md = modal(`<h2>${ic('send')} Steadfast কুরিয়ার যুক্ত করুন</h2>
    <ol class="steps small"><li>steadfast.com.bd-এ মার্চেন্ট অ্যাকাউন্টে লগইন করুন।</li><li>উপরের মেনু → <b>API</b> (বা Settings → API) থেকে API Key ও Secret Key কপি করুন। না পেলে Steadfast সাপোর্টকে বলুন "API access চাই"।</li><li>নিচে বসিয়ে "চেক করে সেভ" চাপুন — ঠিক হলে আপনার Steadfast ব্যালেন্স দেখাবে।</li></ol>
    <label class="field"><span>API Key</span><input id="sfK" value="${esc((cur && cur.sfKey) || '')}" autocomplete="off"></label>
    <label class="field"><span>Secret Key</span><input id="sfS" type="password" value="${esc((cur && cur.sfSecret) || '')}" autocomplete="off"></label>
    <p class="small muted">এই চাবি শুধু মালিকের অ্যাকাউন্ট পড়তে পারে (শিক্ষক বা ছাত্র নয়)।</p>
    <div class="row-between">${cur && cur.sfKey ? `<button class="btn ghost small" id="sfDel">সংযোগ মুছুন</button>` : '<span></span>'}<button class="btn" id="sfGo">${ic('check')} চেক করে সেভ</button></div>`);
  $('#sfGo', md.el).onclick = once($('#sfGo', md.el), async () => {
    const k = { sfKey: $('#sfK', md.el).value.trim(), sfSecret: $('#sfS', md.el).value.trim() };
    if (!k.sfKey || !k.sfSecret) return toast('দুটো চাবিই দিন', 'bad');
    try {
      const j = await sfCall(k, '/get_balance');
      await S().setOne('secrets', 'courier', k);
      toast(`যুক্ত হয়েছে · Steadfast ব্যালেন্স ৳${toBn(j.current_balance ?? 0)}`, 'ok'); md.close(); done();
    } catch (e) { toast(e.message, 'bad'); }
  });
  if ($('#sfDel', md.el)) $('#sfDel', md.el).onclick = once($('#sfDel', md.el), async () => { await S().setOne('secrets', 'courier', { sfKey: '', sfSecret: '' }); toast('মুছে ফেলা হয়েছে', 'ok'); md.close(); done(); });
}
// the orders page's part on screen (kept while the page is drawn again)
let odTab = '';
export async function renderShopAdmin(v) {
  // an order packer (staff with only "pack"): orders only — no prices, products, landing pages or files
  const packOnly = !!(C.perms && !C.perms.includes('shop'));
  if (packOnly) shopSub = 'orders';
  v.innerHTML = packOnly ? '<div id="sv"></div>' : `<div class="seg"><button data-ss="orders" class="${shopSub === 'orders' ? 'on' : ''}">${ic('list')} অর্ডার</button><button data-ss="products" class="${shopSub === 'products' ? 'on' : ''}">${ic('book')} বই ও ম্যাটেরিয়াল</button><button data-ss="landing" class="${shopSub === 'landing' ? 'on' : ''}">${ic('send')} ল্যান্ডিং পেজ ও Pixel</button></div><div id="sv"></div>`;
  $$('[data-ss]', v).forEach((b) => b.onclick = () => { shopSub = b.dataset.ss; renderShopAdmin(v); });
  const sv = $('#sv', v);
  if (packOnly) sv.classList.add('packonly');
  sv.innerHTML = '<div class="spinner"></div>';
  if (shopSub === 'products') return books.renderProducts(sv, C, () => renderShopAdmin(v));
  if (shopSub === 'landing') return import('./admin-lp.js').then((m) => m.renderLanding(sv, C, () => renderShopAdmin(v)));
  const [mine, guests, cour, lps] = await Promise.all([S().list('orders').catch(() => []), S().list('guestOrders').catch(() => []), S().getOne('secrets', 'courier').catch(() => null), S().list('landings').catch(() => [])]);
  // orders from accounts, and cash-on-delivery orders from visitors / ad landing pages
  const list0 = [...mine, ...guests.map((o) => ({ ...o, _col: 'guestOrders' }))];
  const lpName = (id) => { const l = lps.find((x) => x.id === id); return l ? l.name || l.headline : ''; };
  const list = list0.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  // fake-order guard: the same phone's history (orders, cancelled/returned), many orders in a day, blocked numbers
  const pkey = (p) => String(p || '').replace(/\D/g, '').slice(-10);
  const byPhone = {}; for (const o of list) (byPhone[pkey(o.phone)] = byPhone[pkey(o.phone)] || []).push(o);
  const blocked = new Set((await S().list('blocked').catch(() => [])).map((b) => pkey(b.id)));
  const riskChip = (o) => {
    const l = byPhone[pkey(o.phone)] || [];
    const bad = l.filter((x) => ['cancelled', 'returned'].includes(x.status)).length;
    const day = l.filter((x) => Math.abs((x.createdAt || 0) - (o.createdAt || 0)) < 86400000).length;
    return `${blocked.has(pkey(o.phone)) ? ' <span class="chip bad">ব্লক করা নম্বর</span>' : ''}${bad ? ` <span class="chip bad">আগে ${toBn(bad)} বার বাতিল/ফেরত</span>` : ''}${day > 1 ? ` <span class="chip warn">২৪ ঘণ্টায় ${toBn(day)}টি অর্ডার</span>` : ''}${l.length > 1 && !bad ? ` <span class="chip ok">পুরনো ক্রেতা (${toBn(l.length)})</span>` : ''}`;
  };
  const open = list.filter((o) => !['delivered', 'cancelled'].includes(o.status));
  // the same number with more than one running order: each of them is marked, so a repeat is seen before it is sent twice
  // repeat: the same number has more than one order not yet delivered (cancelled and returned ones do not count)
  const live = (x) => !['delivered', 'cancelled', 'returned'].includes(x.status);
  const dupN = {}; list.filter(live).forEach((o) => { const k = pkey(o.phone); if (k) dupN[k] = (dupN[k] || 0) + 1; });
  const dupChip = (o) => (live(o) && dupN[pkey(o.phone)] > 1 ? ` <button type="button" class="chip bad chip-btn" data-cust="${esc(o.phone)}" title="একই নম্বরে ডেলিভারি না হওয়া একাধিক অর্ডার · সব অর্ডার দেখুন">🔁 রিপিট অর্ডার · এই নম্বরে ${toBn(dupN[pkey(o.phone)])}টি</button>` : '');
  // old customer: an earlier order from the same number was delivered; the chip opens the past orders
  const custChip = (o) => { const k = pkey(o.phone); const before = k ? list.filter((x) => x !== o && pkey(x.phone) === k && (x.createdAt || 0) < (o.createdAt || 0) && x.status === 'delivered').length : 0;
    const n = k ? (byPhone[k] || []).length : 1;
    if (before) return ` <button type="button" class="chip chip-btn" data-cust="${esc(o.phone)}" title="সব অর্ডারের বিস্তারিত দেখুন">⭐ পুরোনো কাস্টমার · ${toBn(n)}টি অর্ডার রেকর্ডে · আগে ${toBn(before)}টি ডেলিভারি</button>`;
    if (live(o) && dupN[k] > 1) return '';
    return ` <button type="button" class="chip ok chip-btn" data-cust="${esc(o.phone)}" title="অর্ডারের বিস্তারিত দেখুন">👤 ${toBn(n)}টি অর্ডার রেকর্ডে${n === 1 ? ' · প্রথম অর্ডার' : ''}</button>`; };
  const sf = cour && cour.sfKey && cour.sfSecret ? cour : null;
  const rx = rxConfig(cour);
  pth = pthConfig(cour);
  confirmOn = (await S().getAppSettings().catch(() => ({}))).codConfirm !== false;
  // the newest order first: a fresh buyer still remembers ordering and picks up the phone
  const calls = confirmOn ? open.filter(needsCall).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)) : [];
  const toSend = open.filter((o) => !o.cid && !(confirmOn && needsCall(o)));
  const onWay = open.filter((o) => o.cid);
  // people who typed a name and number on the offer page but never pressed order: called like an order,
  // and once they agree the offer page makes the real order (already confirmed) for the courier list
  const lastOrd = {}; for (const o of list) { const k = pkey(o.phone); if ((o.createdAt || 0) > (lastOrd[k] || 0)) lastOrd[k] = o.createdAt || 0; }
  let allLeads = [];
  const leads = packOnly ? [] : (allLeads = await S().list('leads').catch(() => [])).filter((l) => !l.done && l.st !== 'no' && Date.now() - (l.at || 0) < 60 * 864e5 && (lastOrd[pkey(l.phone)] || 0) < (l.at || 0) - 3600e3).sort((a, b) => (b.at || 0) - (a.at || 0));
  const LST = { na: 'ফোন ধরেনি', later: 'পরে কিনবে' };
  const effP = (x) => (x.salePrice > 0 && (x.saleFrom || 0) <= Date.now() && Date.now() < (x.saleUntil || 0) ? x.salePrice : x.price);
  const leadItems = (l) => {
    let rest = String(l.title || ''); const items = [];
    for (const x of prodList.filter((q) => q.published && !q.demo && q.title).sort((a, b) => b.title.length - a.title.length)) {
      if (!rest.includes(x.title)) continue;
      rest = rest.replace(x.title, ''); items.push({ id: x.id, title: x.title, qty: 1, price: effP(x) });
    }
    if (!items.length || items.length > 4 || rest.replace(/[\s,]/g, '')) return null;
    items.sort((a, b) => (/^gift-/.test(a.id) ? 1 : 0) - (/^gift-/.test(b.id) ? 1 : 0)); // a gift comes after its course
    return items;
  };
  const appCfg = await S().getAppSettings().catch(() => ({}));
  // does the buyer of each running order have an account? (decides: days by themselves, or a code)
  const prodList = await S().list('products').catch(() => []);
  // the Higher Math combined books: how many copies of each of the 8 books are ordered, by where the parcel is.
  // A set counts each book inside it (products[id].includes), a free gift book too.
  const BOOKS = ['hm1-bv', 'hm1-sol-bv', 'hm2-bv', 'hm2-sol-bv', 'hm1-ev', 'hm1-sol-ev', 'hm2-ev', 'hm2-sol-ev'];
  const PB = Object.fromEntries(prodList.map((x) => [x.id, x]));
  const booksOf = (o) => { const n = {}; for (const it of books.itemsOf(o)) { const inc = (PB[it.id] && PB[it.id].includes && PB[it.id].includes.length) ? PB[it.id].includes : [it.id]; for (const b of inc) if (BOOKS.includes(b)) n[b] = (n[b] || 0) + (it.qty || 1); } return n; };
  const stageOf = (o) => {
    const cs = String(o.courierStatus || '');
    if (o.status === 'cancelled') return 'cancel';
    if (o.status === 'returned' || /cancel|return/.test(cs)) return 'return';
    if (o.status === 'delivered' || /^(partial_)?delivered/.test(cs)) return 'done';
    if (!o.cid) return 'notsent';
    if (cs === 'in_review' || !cs) return 'review';
    return 'withcourier';
  };
  const STAGES = [['all', 'সব (বাতিল ছাড়া)'], ['notsent', 'কুরিয়ারে দেওয়া হয়নি'], ['review', 'কুরিয়ারের রিভিউতে'], ['withcourier', 'কুরিয়ার নিয়েছে · পথে'], ['done', 'ডেলিভারি হয়েছে'], ['return', 'ফেরত'], ['cancel', 'বাতিল']];
  const bookRows = list.map((o) => ({ st: stageOf(o), n: booksOf(o) })).filter((x) => Object.keys(x.n).length);
  const bookTable = (f) => {
    const rows = bookRows.filter((x) => (f === 'all' ? !['cancel', 'return'].includes(x.st) : x.st === f));
    const sum = Object.fromEntries(BOOKS.map((b) => [b, rows.reduce((a, x) => a + (x.n[b] || 0), 0)]));
    const half = (v) => BOOKS.filter((b) => b.endsWith(v));
    const tot = (v) => half(v).reduce((a, b) => a + sum[b], 0);
    const nm = (b) => (b.includes('-sol') ? 'সমাধান বই' : 'মূল বই');
    const part = (b) => (b.startsWith('hm1') ? '১ম পত্র' : '২য় পত্র');
    const col = (v, head) => `<div class="bs-col"><h4>${head} <em>${toBn(tot(v))}টি</em></h4>${half(v).map((b) => `<div class="bs-row"><span>${part(b)} · ${nm(b)}</span><b>${toBn(sum[b])}</b></div>`).join('')}</div>`;
    return `<div class="bs-grid">${col('-bv', 'বাংলা ভার্সন')}${col('-ev', 'English Version')}</div><p class="small muted" style="margin:8px 2px 0">${toBn(rows.length)}টি অর্ডার · মোট ${toBn(tot('-bv') + tot('-ev'))}টি বই</p>`;
  };
  const stageN = (f) => bookRows.filter((x) => (f === 'all' ? !['cancel', 'return'].includes(x.st) : x.st === f)).length;
  const bookSum = bookRows.length ? `<details class="card bs-card" open><summary><b>📊 HM কম্বাইন্ড বুক — কোন বই কতটা অর্ডার হয়েছে</b></summary>
    <div class="bs-f" role="tablist">${STAGES.map(([k, n], i) => `<button type="button" data-bsf="${k}" class="${i ? '' : 'on'}">${n} <em>${toBn(stageN(k))}</em></button>`).join('')}</div>
    <div id="bsT">${bookTable('all')}</div></details>` : '';
  const hasAcc = new Set();
  await Promise.all(open.map(async (o) => { if (o.uid) { hasAcc.add(o.id); return; } if (await uidOfPhone(phoneOf(o))) hasAcc.add(o.id); }));
  const giftRow = (o) => {
    const days = orderDays(o, prodList);
    if (o.daysGiven) return `<br><span class="chip ok">${toBn(o.daysGiven)} দিন যোগ হয়েছে</span>`;
    if (!days || o.status === 'cancelled') return '';
    const card = o.giftCode ? `<span class="chip">কার্ড ${esc(o.giftCode)}</span> <button class="linkbtn small" data-code="${esc(o.id)}">দেখুন/ডাউনলোড</button>` : `<button class="linkbtn small" data-code="${esc(o.id)}">কার্ড দিন</button>`;
    return `<br>${hasAcc.has(o.id) ? `<span class="chip ok">অ্যাকাউন্ট আছে — পৌঁছালে ${toBn(days)} দিন নিজে যোগ হবে</span>` : `<span class="chip warn">নতুন ক্রেতা — ${toBn(days)} দিনের কার্ড দিন</span>`} ${card}`;
  };
  // today's count and money (cancelled left out), for the numbers at the top
  const dayKey = dk(Date.now());
  const todays = list.filter((o) => o.createdAt && dk(o.createdAt) === dayKey && o.status !== 'cancelled');
  const stGroup = (s) => (s === 'returned' ? 'cancelled' : s || 'new');
  const stCount = (g) => list.filter((o) => stGroup(o.status) === g).length;
  const FILTERS = [['all', 'সব', list.length], ['new', 'নতুন', stCount('new')], ['packed', 'প্যাকিং', stCount('packed')], ['shipped', 'পথে', stCount('shipped')], ['delivered', 'পৌঁছেছে', stCount('delivered')], ['cancelled', 'বাতিল/ফেরত', stCount('cancelled')]];
  FILTERS.push(['offline', '💬 অফলাইন', list.filter((o) => o.offline).length]);
  const initial = (n) => esc(String(n || '?').trim().slice(0, 1).toUpperCase());
  const payChip = (o) => `<span class="chip ${o.payment === 'wallet' ? 'ok' : 'warn'}">${o.payment === 'wallet' ? 'ওয়ালেটে পেইড' : o.payment === 'advance' ? (o.advOk ? 'অ্যাডভান্স পাওয়া গেছে' : `অ্যাডভান্স চেক বাকি · TrxID ${esc(o.trx || '')} · ${esc(o.payFrom || '')}`) : 'ক্যাশ অন ডেলিভারি'}</span>`;
  const fcSpot = (o) => `<span class="fc" data-fc="${pkey(o.phone)}" data-fcn="${esc(o.name)}" data-fcp="${esc(o.phone)}"></span>`;
  const odTabNow = odTab || (calls.length ? 'calls' : 'orders');
  sv.innerHTML = `
    <div class="od-search"><button type="button" class="btn small od-add" id="ofAdd">💬 অফলাইন পার্সেল যোগ করুন</button><input class="input" id="odQ" type="search" inputmode="search" autocomplete="off" placeholder="🔎 মোবাইল নম্বর দিয়ে অর্ডার খুঁজুন (নাম বা কোডও চলবে)"><button type="button" class="btn small ghost" id="odQx" style="display:none">✕ মুছুন</button><p class="small" id="odQr" hidden></p></div>
    <div class="od-kpis">
      <button type="button" data-go="calls" class="od-kpi ${calls.length ? 'hot' : ''}"><span>📞</span><b>${toBn(calls.length)}</b><small>ফোনে নিশ্চিত বাকি${leads.length ? ` · আরও ${toBn(leads.length)} জন অর্ডার দেয়নি` : ''}</small></button>
      <button type="button" data-go="orders:new" class="od-kpi ${toSend.length ? 'go' : ''}"><span>📦</span><b>${toBn(toSend.length)}</b><small>কুরিয়ারে পাঠানো বাকি</small></button>
      <button type="button" data-go="orders:shipped" class="od-kpi"><span>🚚</span><b>${toBn(onWay.length)}</b><small>পথে আছে</small></button>
      <button type="button" data-go="orders:all" class="od-kpi"><span>🛒</span><b>${toBn(todays.length)}</b><small>আজকের অর্ডার · ${fmtTk(todays.reduce((a, o) => a + (o.total || 0), 0))}</small></button>
    </div>
    <nav class="od-main-tabs" role="tablist">${[['calls', '📞 ফোনে নিশ্চিত', calls.length], ['orders', '📦 সব অর্ডার', list.length], ['leads', '📝 অর্ডার দেয়নি', leads.length], ['books', '📊 বইয়ের হিসাব', null], ['courier', '🚚 কুরিয়ার ও ফাইল', null], ['bin', '🗑️ রিসাইকেল বিন', null]].filter(([k]) => !packOnly || ['calls', 'orders'].includes(k)).map(([k, n, c]) => `<button type="button" data-odt="${k}" class="${odTabNow === k ? 'on' : ''}">${n}${c !== null ? ` <em>${toBn(c)}</em>` : ''}</button>`).join('')}</nav>
    <div class="od-sec" data-ods="calls" ${odTabNow === 'calls' ? '' : 'hidden'}>
    ${calls.length || !confirmOn ? `<section class="od-panel od-calls"><div class="od-ph"><h3>ফোনে কনফার্ম করুন ${calls.length ? `<em>${toBn(calls.length)}</em>` : ''}</h3><label class="check small"><input type="checkbox" id="cfOn" ${confirmOn ? 'checked' : ''}> কুরিয়ারের আগে ফোনে নিশ্চিত বাধ্যতামূলক</label></div>
      ${calls.length ? `<p class="od-hint">ক্যাশ অন ডেলিভারির নতুন অর্ডার — ফোন করে নিশ্চিত হলে "নিশ্চিত" চাপুন; তবেই কুরিয়ারে পাঠানো যাবে। ৩ বার না ধরলে বাতিল বিবেচনা করুন।</p>${calls.map((o) => `<div class="od-call"><i class="od-av">${initial(o.name)}</i>
        <div class="od-who"><b>${esc(o.name)}${custChip(o)}${dupChip(o)}</b><span><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a> ${fcSpot(o)} · ${esc(o.district || '')}</span><small>${esc(o.title || '')} · <b>${fmtTk(o.total)}</b>${unpaidOnline(o) ? ' · <span class="bad-text">💳 অনলাইন পেমেন্ট হয়নি</span>' : ''} · ${fmtAt(o.createdAt)}${editedChip(o)}${o.calls ? ` · <span class="bad-text">📵 ${toBn(o.calls)} বার ধরেনি</span>` : ''}</small></div>
        <div class="od-acts"><a class="btn small od-callbtn" href="tel:${esc(o.phone)}" title="${esc(o.phone)} নম্বরে কল করুন">📞 কল করুন</a><a class="od-ib" target="_blank" rel="noopener" title="WhatsApp" href="https://wa.me/88${esc(String(o.phone).replace(/^\+?88/, ''))}?text=${encodeURIComponent(`আসসালামু আলাইকুম, Orbit Academy থেকে বলছি। আপনার অর্ডার "${o.title}" (মোট ${o.total} টাকা, ক্যাশ অন ডেলিভারি) নিশ্চিত করতে চাইছি — ঠিক থাকলে "হ্যাঁ" লিখুন।`)}">🟢</a>${unpaidOnline(o) ? `<button class="btn small" data-tocod="${esc(o.id)}">💵 ক্যাশ অন ডেলিভারিতে বদলান</button>` : ''}<button class="btn small ghost" data-odet="${esc(o.id)}">📋 বিস্তারিত</button><button class="btn small ok" data-cf="${esc(o.id)}">${ic('check')} নিশ্চিত</button><button class="btn small ghost" data-nc="${esc(o.id)}">ধরেনি</button><button class="od-ib bad" data-cx="${esc(o.id)}" title="বাতিল">✕</button></div></div>`).join('')}` : '<p class="od-hint" style="margin:0">ফোনে নিশ্চিত করা বন্ধ — নতুন অর্ডার সরাসরি কুরিয়ারে পাঠানো যাবে।</p>'}</section>` : ''}
    ${calls.length || !confirmOn ? '' : '<div class="card empty-state od-empty">🎉 ফোনে নিশ্চিত করার মতো কোনো অর্ডার বাকি নেই।</div>'}
    </div>
    <div class="od-sec" data-ods="orders" ${odTabNow === 'orders' ? '' : 'hidden'}>
    <div class="od-bar">
      <nav class="od-tabs" aria-label="অর্ডারের অবস্থা">${FILTERS.map(([k, n, c], i) => `<button type="button" data-of="${k}" class="${i ? '' : 'on'}">${n} <em>${toBn(c)}</em></button>`).join('')}</nav>
      <input class="input od-find" id="odFind" type="search" placeholder="নাম, নম্বর বা অর্ডার কোড খুঁজুন" autocomplete="off">
    </div>
    <p class="od-hint" style="margin:0 2px 10px">চলমান ${toBn(open.length)}টি · মোট ${toBn(list.length)}টি। ওয়ালেটে পেইড অর্ডার বাতিল করলে টাকা নিজে থেকে একবার ফেরত যায়।</p>
    <div class="od-list">
    ${list.length ? list.map((o) => `<article class="od-card" data-st="${stGroup(o.status)}" data-off="${o.offline ? 1 : 0}" data-q="${esc(`${o.name || ''} ${o.phone || ''} ${o.no || ''} ${o.code || ''} ${o.district || ''}`.toLowerCase())}">
      <header class="od-ch"><span class="od-st s-${esc(o.status || 'new')}">${OSTAT[o.status] || 'নতুন'}</span>${o.no ? `<b class="od-no" title="অর্ডার নম্বর">#${esc(o.no)}</b>` : ''}<small>${fmtAt(o.createdAt)}${o.code ? ` · ${esc(o.code)}` : ''}${o.orig ? ' · ✏️ বদলানো' : ''}${o.refunded ? ' · টাকা ফেরত দেওয়া হয়েছে' : ''}</small><b class="od-tot">${fmtTk(o.total)}</b></header>
      <div class="od-items">${books.itemsOf(o).map((it) => `<b>${esc(it.title)}</b> <span>× ${toBn(it.qty)}</span>`).join('<br>')}</div>
      <div class="od-cust"><i class="od-av sm">${initial(o.name)}</i><div class="od-cw"><b>${esc(o.name)}${custChip(o)}${dupChip(o)}</b><span><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>${['delivered', 'cancelled'].includes(o.status) ? '' : ` ${fcSpot(o)}`} · ${esc(o.district)}</span><small>${esc(o.address)}</small></div></div>
      <div class="od-chips">${o.offline ? ` <span class="chip warn" title="${esc(o.offlineBy || '')} হাতে যোগ করেছেন">💬 অফলাইন পার্সেল</span> ` : ''}${payChip(o)}${o._col === 'guestOrders' ? ` <span class="chip">${ic('user')} অ্যাকাউন্ট ছাড়া</span>${o.src ? ` <span class="chip ok">${ic('send')} ল্যান্ডিং: ${esc(lpName(o.src) || 'মুছে ফেলা পেজ')}</span>` : ''}` : ''}${o.confirmed ? ' <span class="chip ok">নিশ্চিত</span>' : confirmOn && needsCall(o) ? ' <span class="chip warn">নিশ্চিত বাকি</span>' : ''}${o.cancelReason ? ` <span class="chip bad">${CANCEL_REASONS[o.cancelReason] || ''}</span>` : ''}${riskChip(o)}${o.preorder ? ' <span class="chip warn">প্রি-অর্ডার</span>' : ''}${o.combo ? ` <span class="chip ok">কম্বো −${fmtTk(o.discount || 0)}</span>` : ''}${o.coupon ? `${o.pgift ? ` <span class="chip warn">🎁 সাথে দিন: ${esc(o.pgift)}</span>` : ''} <span class="chip">🎟️ ${esc(o.coupon)}${o.discount ? ` −${fmtTk(o.discount)}` : ''}${o.refPaid ? ' · রেফার পুরস্কার দেওয়া' : ''}</span>` : ''}${o.ch && o.ch !== 'direct' ? ` <span class="chip">${{ fb: 'Facebook', fbad: 'FB অ্যাড', google: 'Google', search: 'সার্চ', refer: 'রেফার', youtube: '▶️ YouTube', other: 'অন্য সাইট' }[o.ch] || esc(o.ch)}</span>` : ''}${giftRow(o).replace(/^<br>/, ' ')}</div>
      ${o.cid ? `<div class="od-ship">${ic('send')} ${courierName(o)} · কনসাইনমেন্ট ${esc(String(o.cid))} · <a href="${esc(courierUrl(o))}" target="_blank" rel="noopener">ট্র্যাক ${esc(o.tracking || '')}</a>${o.courierStatus ? ` · <b>${esc((o.courier === 'redx' ? RX_NAME : o.courier === 'pathao' ? PTH_NAME : SF_NAME)[o.courierStatus] || o.courierStatus)}</b>` : ''}</div>` : ''}
      <footer class="od-foot"><span class="od-main">${sf && !o.cid && !['delivered', 'cancelled'].includes(o.status) ? `<button class="btn small" data-sf="${esc(o.id)}">${ic('send')} Steadfast-এ পাঠান</button>` : ''}${(rx || pth) && !o.cid && !['delivered', 'cancelled'].includes(o.status) ? `<details class="od-more"><summary class="btn small ghost">আরও ▾</summary><div class="od-more-m"><small class="muted">অন্য কুরিয়ারে পাঠাতে চাইলে</small>${rx ? `<button type="button" class="btn small ghost" data-rx="${esc(o.id)}">${ic('send')} RedX-এ পাঠান</button>` : ''}${pth ? `<button type="button" class="btn small ghost" data-pth="${esc(o.id)}">${ic('send')} Pathao-তে পাঠান</button>` : ''}</div></details>` : ''}<select class="input od-sel" data-os="${esc(o.id)}" ${o.status === 'cancelled' ? 'disabled' : ''}>${Object.entries(OSTAT).map(([k, n]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select>${o.payment === 'advance' && !o.advOk ? `<button class="btn small ok" data-av="${esc(o.id)}">টাকা পেয়েছি</button>${['new', 'packed'].includes(o.status) ? `<button class="btn small" data-tocod="${esc(o.id)}">💵 ক্যাশ অন ডেলিভারিতে বদলান</button>` : ''}` : ''}</span>
        <span class="od-icons"><button class="od-ib" data-odet="${esc(o.id)}" title="বিস্তারিত দেখুন ও বদলান">📋</button><button class="od-ib" data-cust="${esc(o.phone)}" title="ক্রেতার ইতিহাস">👤</button><a class="od-ib" href="tel:${esc(o.phone)}" title="ফোন">📞</a><button class="od-ib" data-pr="${esc(o.id)}" title="ইনভয়েস প্রিন্ট">🖨️</button><a class="od-ib" href="${smsLink(o)}" title="SMS">💬</a><a class="od-ib" target="_blank" rel="noopener" href="${waLink(o)}" title="WhatsApp">🟢</a></span></footer>
    </article>`).join('') : '<div class="card empty-state">এখনো কোনো অর্ডার নেই।</div>'}
    </div>
    <p class="od-none" id="odNone" hidden>এই ফিল্টারে কোনো অর্ডার নেই।</p>
    </div>
    <div class="od-sec" data-ods="leads" ${odTabNow === 'leads' ? '' : 'hidden'}>
    ${leads.length ? `<section class="od-panel od-calls od-leads"><div class="od-ph"><h3>📝 নম্বর দিয়েছে, অর্ডার দেয়নি <em>${toBn(leads.length)}</em></h3></div>
      <p class="od-hint">অফার পাতার ফর্মে নাম-নম্বর লিখেছে কিন্তু অর্ডার চাপেনি। ফোন করুন; রাজি হলে <b>কুরিয়ারে পাঠান</b> চাপুন — ঠিকানা আর দাম একবার দেখে নিলেই অর্ডার তৈরি হয়ে সরাসরি Steadfast-এ চলে যাবে।</p>
      ${leads.map((l) => `<div class="od-call"><i class="od-av">${initial(l.name)}</i>
        <div class="od-who"><b>${esc(l.name || 'নাম দেয়নি')}</b><span><a href="tel:${esc(l.phone)}">${esc(l.phone)}</a> ${fcSpot(l)}${l.dist ? ` · ${esc(l.dist)}` : ''}</span><small>${esc(l.title || '')}${(l.price ?? l.value) ? ` · <b>${fmtTk(l.price ?? l.value)}</b>` : ''} · ${fmtAt(l.at)}${editedChip(l)}${LST[l.st] ? ` · <span class="bad-text">${LST[l.st]}</span>` : ''}${LSTUCK[l.stuck] ? ` · <span class="bad-text">⛔ অর্ডার চেপেছিল: ${LSTUCK[l.stuck]}</span>` : ''}</small>${l.addr ? `<small>📍 ${esc(l.addr)}</small>` : ''}</div>
        <div class="od-acts"><a class="btn small od-callbtn" href="tel:${esc(l.phone)}" title="${esc(l.phone)} নম্বরে কল করুন">📞 কল করুন</a><a class="od-ib" target="_blank" rel="noopener" title="WhatsApp" href="https://wa.me/88${esc(l.phone)}?text=${encodeURIComponent(`আসসালামু আলাইকুম, Orbit Academy থেকে বলছি। আপনি "${l.title || 'আমাদের বই'}" নিতে চেয়েছিলেন — অর্ডারটা কি করে দেব?`)}">🟢</a><button class="btn small ghost" data-ldet="${esc(l.phone)}">📋 বিস্তারিত</button>${sf && leadItems(l) ? `<button class="btn small ok" data-lsf="${esc(l.phone)}">${ic('send')} কুরিয়ারে পাঠান</button>` : (l.src || '') === 'hm-offer' ? `<a class="btn small ok" target="_blank" rel="noopener" data-lo="1" href="/hm?lead=${esc(l.phone)}">📦 অর্ডার বানান</a>` : ''}<button class="btn small ghost" data-lna="${esc(l.phone)}">ধরেনি</button><button class="od-ib bad" data-lx="${esc(l.phone)}" title="কিনবে না — তালিকা থেকে সরান">✕</button></div></div>`).join('')}</section>` : ''}
    ${leads.length ? '' : '<div class="card empty-state od-empty">কেউ নম্বর দিয়ে অর্ডার না দিয়ে চলে যায়নি।</div>'}
    </div>
    <div class="od-sec" data-ods="books" ${odTabNow === 'books' ? '' : 'hidden'}>
    ${bookSum}
    ${bookSum ? '' : '<div class="card empty-state od-empty">এখনো HM কম্বাইন্ড বুকের অর্ডার নেই।</div>'}
    </div>
    <div class="od-sec" data-ods="courier" ${odTabNow === 'courier' ? '' : 'hidden'}>
    <section class="od-panel od-courier">
      <div class="od-cr"><span class="od-cr-n">${ic('send')} <b>Steadfast</b> ${sf ? '<span class="chip ok">যুক্ত</span>' : '<span class="chip warn">যুক্ত নয়</span>'}</span>
        <span class="od-cr-a">${sf && toSend.length ? `<button class="btn small" id="sfAll">${ic('send')} সব নতুন (${toBn(toSend.length)}) পাঠান</button>` : ''}${(sf || rx || pth) && onWay.length ? `<button class="btn small ghost" id="sfSync">${ic('refresh')} অবস্থা আনুন (${toBn(onWay.length)})</button>` : ''}<button class="btn small ghost" id="sfSet">${ic('sliders')} ${sf ? 'সেটিংস' : 'যুক্ত করুন'}</button></span>
        ${sf ? '' : '<small class="od-cr-h">Steadfast মার্চেন্ট প্যানেল → API থেকে API Key ও Secret Key এনে বসান (না পেলে Steadfast সাপোর্টের কাছে চাইবেন)।</small>'}</div>
      <div class="od-cr"><span class="od-cr-n">${ic('send')} <b>RedX</b> ${rx ? `<span class="chip ok">যুক্ত</span>${rx.test ? ' <span class="chip warn">টেস্ট মোড</span>' : ''}` : '<span class="chip warn">যুক্ত নয়</span>'}</span>
        <span class="od-cr-a">${rx && toSend.length ? `<button class="btn small" id="rxAll">${ic('send')} নতুনগুলো (${toBn(toSend.length)}) RedX-এ</button>` : ''}<button class="btn small ghost" id="rxSet">${ic('sliders')} ${rx ? 'সেটিংস' : 'যুক্ত করুন'}</button></span>
        ${rx ? '' : '<small class="od-cr-h">RedX মার্চেন্ট প্যানেল → Developer APIs থেকে টোকেন এনে বসান।</small>'}</div>
      <div class="od-cr"><span class="od-cr-n">${ic('send')} <b>Pathao</b> ${pth ? `<span class="chip ok">যুক্ত</span>${pth.test ? ' <span class="chip warn">টেস্ট মোড</span>' : ''}` : '<span class="chip warn">যুক্ত নয়</span>'}</span>
        <span class="od-cr-a"><button class="btn small ghost" id="pthSet">${ic('sliders')} ${pth ? 'সেটিংস' : 'যুক্ত করুন'}</button></span>
        ${pth ? '' : '<small class="od-cr-h">Pathao মার্চেন্ট প্যানেল → Developers API থেকে Client ID ও Client Secret এনে বসান।</small>'}</div>
    </section>
    <div class="od-tools"><button class="od-tool" id="prNew">🧾 নতুন/প্যাকিং অর্ডারের স্লিপ</button><button class="od-tool" id="csvO">⬇️ সব অর্ডার (CSV)</button><button class="od-tool" id="csvC">⬇️ ক্রেতার লিস্ট (CSV)</button><button class="od-tool" id="qList">📚 বেশি কপির রিকোয়েস্ট</button><button class="od-tool" id="pthO">⬇️ Pathao ফাইল</button><button class="od-tool" id="rdxO">⬇️ RedX ফাইল</button></div>
    </div>
    <div class="od-sec" data-ods="bin" ${odTabNow === 'bin' ? '' : 'hidden'}>
    ${(() => {
      if (packOnly) return '';
      const since = Date.now() - 30 * 864e5;
      const gone = list.filter((o) => o.status === 'cancelled' && (o.cancelledAt || o.updatedAt || o.createdAt || 0) > since).sort((a, b) => (b.cancelledAt || 0) - (a.cancelledAt || 0));
      const goneL = allLeads.filter((l) => l.st === 'no' && (l.stAt || 0) > since).sort((a, b) => (b.stAt || 0) - (a.stAt || 0));
      const n = gone.length + goneL.length;
      if (!n) return '';
      return `<details class="od-panel od-calls od-bin"><summary class="od-ph"><h3>🗑️ রিসাইকেল বিন <em>${toBn(n)}</em></h3><span class="small muted">গত ৩০ দিনে ✕ দিয়ে সরানো — চাপলে খুলবে</span></summary>
        <p class="od-hint">ভুল করে সরিয়ে ফেললে "ফিরিয়ে আনুন" চাপুন — অর্ডার আবার "ফোনে কনফার্ম করুন" তালিকায়, আর নম্বর আবার "অর্ডার দেয়নি" তালিকায় চলে যাবে।</p>
        ${gone.map((o) => `<div class="od-call"><i class="od-av">${initial(o.name)}</i>
          <div class="od-who"><b>${esc(o.name || '—')}</b><span><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a> · অর্ডার</span><small>${esc(o.title || '')} · <b>${fmtTk(o.total)}</b> · বাতিল ${fmtDate(o.cancelledAt || o.updatedAt)}${o.cancelReason ? ` · <span class="bad-text">${esc(CANCEL_REASONS[o.cancelReason] || o.cancelReason)}</span>` : ''}${o.cancelledBy ? ` · ${esc(o.cancelledBy)}` : ''}</small></div>
          <div class="od-acts">${o.payment === 'wallet' ? '<span class="small muted">ওয়ালেটে টাকা ফেরত গেছে — ফেরানো যায় না</span>' : `<button class="btn small" data-ub="${esc(o.id)}">↩ ফিরিয়ে আনুন</button>`}</div></div>`).join('')}
        ${goneL.map((l) => `<div class="od-call"><i class="od-av">${initial(l.name)}</i>
          <div class="od-who"><b>${esc(l.name || 'নাম দেয়নি')}</b><span><a href="tel:${esc(l.phone)}">${esc(l.phone)}</a> · অর্ডার দেয়নি</span><small>${esc(l.title || '')} · সরানো ${fmtDate(l.stAt)}</small></div>
          <div class="od-acts"><button class="btn small" data-ul="${esc(l.phone)}">↩ ফিরিয়ে আনুন</button></div></div>`).join('')}
      </details>`;
    })()}
    <p class="od-hint od-bin-empty">গত ৩০ দিনে বাতিল করা অর্ডার ও নম্বর এখানে থাকে, চাইলে ফিরিয়ে আনা যায়।</p>
    </div>`;
  const showOd = (k) => { odTab = k; $$('[data-odt]', sv).forEach((x) => x.classList.toggle('on', x.dataset.odt === k)); $$('[data-ods]', sv).forEach((x) => { x.hidden = x.dataset.ods !== k; }); };
  $$('[data-odt]', sv).forEach((b) => b.onclick = () => showOd(b.dataset.odt));
  $$('[data-go]', sv).forEach((b) => b.onclick = () => {
    const [k, f] = b.dataset.go.split(':'); showOd(k);
    if (f) { const t = $(`.od-tabs [data-of="${f}"]`, sv) || $('.od-tabs [data-of="all"]', sv); if (t) t.click(); }
    if (f === 'all' && $('#odFind', sv)) { $('#odFind', sv).value = ''; }
    sv.querySelector('.od-main-tabs').scrollIntoView({ block: 'nearest' });
  });
  // the status tabs and the search box (on the page only, nothing is loaded again)
  const odFilter = () => {
    const tab = ($('.od-tabs .on', sv) || {}).dataset?.of || 'all';
    const q = String(($('#odFind', sv) || {}).value || '').trim();
    let shown = 0;
    $$('.od-card', sv).forEach((c) => { const ok = (tab === 'all' || (tab === 'offline' ? c.dataset.off === '1' : c.dataset.st === tab)) && qHit(c.dataset.q, q); c.hidden = !ok; if (ok) shown++; });
    if ($('#odNone', sv)) $('#odNone', sv).hidden = shown > 0 || !list.length;
  };
  $$('.od-tabs [data-of]', sv).forEach((b) => b.onclick = () => { $$('.od-tabs [data-of]', sv).forEach((x) => x.classList.toggle('on', x === b)); odFilter(); });
  if ($('#odFind', sv)) $('#odFind', sv).oninput = odFilter;
  $$('[data-bsf]', sv).forEach((b) => b.onclick = () => { $$('[data-bsf]', sv).forEach((x) => x.classList.toggle('on', x === b)); $('#bsT', sv).innerHTML = bookTable(b.dataset.bsf); });
  if ($('#ofAdd', sv)) $('#ofAdd', sv).onclick = () => offlineWindow(prodList, appCfg, () => renderShopAdmin(v), sf, (ph) => courierMore(ph));
  // the search at the top: one number (or name / code) through every list on the page
  if ($('#odQ', sv)) {
    const rowsOf = () => $$('.od-calls:not(.od-bin) .od-call, .od-card', sv);
    const run = () => {
      const q = $('#odQ', sv).value.trim();
      $('#odQx', sv).style.display = q ? '' : 'none';
      if ($('#odFind', sv)) $('#odFind', sv).value = '';
      $$('.od-tabs [data-of]', sv).forEach((x, i) => x.classList.toggle('on', i === 0));
      let n = 0;
      rowsOf().forEach((r) => { const ok = qHit(r.dataset.q || r.innerText, q); r.hidden = !ok; if (ok && q) n++; });
      // a search looks in the calls, the numbers and the orders at once; cleared, the chosen part comes back
      if (q) $$('[data-ods]', sv).forEach((x) => { x.hidden = !['calls', 'leads', 'orders'].includes(x.dataset.ods); }); else showOd(odTab || (calls.length ? 'calls' : 'orders'));
      $$('.od-calls', sv).forEach((p) => { p.hidden = !!q && !$$('.od-call', p).some((r) => !r.hidden); if (q && !p.hidden && p.tagName === 'DETAILS') p.open = true; });
      if ($('#odNone', sv)) $('#odNone', sv).hidden = true;
      const out = $('#odQr', sv); out.hidden = !q;
      out.innerHTML = q ? (n ? `✅ ${toBn(n)}টি পাওয়া গেছে — নিচে শুধু এগুলো দেখাচ্ছে` : '<span class="bad-text">এই নম্বরে কোনো অর্ডার বা নম্বর পাওয়া যায়নি</span>') : '';
    };
    $('#odQ', sv).oninput = run;
    $('#odQx', sv).onclick = () => { $('#odQ', sv).value = ''; run(); $('#odQ', sv).focus(); };
  }
  $('#sfSet', sv).onclick = () => courierSettings(cour, () => renderShopAdmin(v));
  $('#rxSet', sv).onclick = () => redxSettings(S(), cour, () => renderShopAdmin(v));
  if ($('#pthSet', sv)) $('#pthSet', sv).onclick = () => pathaoSettings(S(), cour, () => renderShopAdmin(v));
  $$('[data-pth]', sv).forEach((b) => b.onclick = () => pathaoSend(S(), pth, list.filter((x) => x.id === b.dataset.pth), shipOrder, () => renderShopAdmin(v)));
  if ($('#rxAll', sv)) $('#rxAll', sv).onclick = () => redxSend(rx, toSend, shipOrder, () => renderShopAdmin(v));
  $$('[data-rx]', sv).forEach((b) => b.onclick = () => redxSend(rx, list.filter((x) => x.id === b.dataset.rx), shipOrder, () => renderShopAdmin(v)));
  if ($('#sfAll', sv)) $('#sfAll', sv).onclick = once($('#sfAll', sv), async () => {
    if (!(await confirmBox(`${toBn(toSend.length)}টি অর্ডার Steadfast-এ পাঠানো হবে। নিশ্চিত?`, 'পাঠান'))) return;
    let ok = 0; const bad = [];
    for (const o of toSend) { try { await sendToSteadfast(sf, o); ok++; } catch (e) { bad.push(`${o.name}: ${e.message}`); } }
    toast(`${toBn(ok)}টি পাঠানো হয়েছে${bad.length ? ` · ${toBn(bad.length)}টি হয়নি — ${bad.join('; ')}` : ''}`, bad.length ? 'bad' : 'ok');
    renderShopAdmin(v);
  });
  if ($('#sfSync', sv)) $('#sfSync', sv).onclick = once($('#sfSync', sv), async () => {
    let n = 0;
    for (const o of onWay) { try { if (await syncCourier(sf, rx, o)) n++; } catch { /* try the rest */ } }
    toast(n ? `${toBn(n)}টি অর্ডারের অবস্থা বদলেছে` : 'নতুন কিছু নেই', 'ok');
    renderShopAdmin(v);
  });
  const tools = () => import('./admin-tools.js');
  $('#prNew', sv).onclick = () => tools().then((m) => m.printInvoices(list.filter((o) => ['new', 'packed'].includes(o.status))));
  $('#csvO', sv).onclick = () => tools().then((m) => m.ordersCSV(list));
  $('#csvC', sv).onclick = () => tools().then((m) => m.customersCSV(list));
  $('#qList', sv).onclick = () => tools().then((m) => m.quotesPanel(S(), modal));
  $('#pthO', sv).onclick = () => tools().then((m) => m.courierCSV(list, 'pathao'));
  $('#rdxO', sv).onclick = () => tools().then((m) => m.courierCSV(list, 'redx'));
  $$('[data-pr]', sv).forEach((b) => b.onclick = () => tools().then((m) => m.printInvoices([list.find((x) => x.id === b.dataset.pr)])));
  // one customer's whole story: every order by this phone, a note for the team, block/unblock
  // an order's steps, each with its time: placed, confirmed, packed, sent to the courier, delivered / cancelled / returned
  const stepsOf = (x) => {
    const at = (t) => (t ? fmtAt(t) : '');
    const st = [['🕒 অর্ডার', at(x.createdAt)],
      x.confirmed || x.confirmedAt ? ['✅ নিশ্চিত', `${at(x.confirmedAt)}${x.confirmedBy ? ` · ${esc(x.confirmedBy)}` : ''}`] : null,
      x.packedAt ? ['📦 প্যাক', at(x.packedAt)] : null,
      x.cid || x.shippedAt ? ['🚚 কুরিয়ারে', `${at(x.shippedAt)}${x.cid ? ` · ${courierName(x)} ${esc(String(x.cid))}` : ''}${x.courierStatus ? ` · ${esc((x.courier === 'redx' ? RX_NAME : x.courier === 'pathao' ? PTH_NAME : SF_NAME)[x.courierStatus] || x.courierStatus)}` : ''}`] : null,
      x.status === 'delivered' ? ['📬 ডেলিভারি হয়েছে', at(x.deliveredAt)] : null,
      x.status === 'returned' ? ['↩️ ফেরত', at(x.returnedAt)] : null,
      x.status === 'cancelled' ? ['❌ বাতিল', `${at(x.cancelledAt)}${x.cancelReason ? ` · ${CANCEL_REASONS[x.cancelReason] || ''}` : ''}`] : null].filter(Boolean);
    return `<span class="cu-steps">${st.map(([n, t]) => `<i>${n}${t ? ` <small>${t}</small>` : ''}</i>`).join('')}${x.updatedAt ? `<i class="muted">শেষ আপডেট <small>${at(x.updatedAt)}</small></i>` : ''}</span>`;
  };
  $$('[data-cust]', sv).forEach((b) => b.onclick = async () => {
    const ph = b.dataset.cust; const k = pkey(ph);
    const l = (byPhone[k] || []).sort((a, c) => (c.createdAt || 0) - (a.createdAt || 0));
    const note = await S().getOne('custnotes', k).catch(() => null);
    const spent = l.filter((x) => x.status !== 'cancelled').reduce((a, x) => a + (x.total || 0), 0);
    const md = modal(`<h2>👤 ${esc(l[0] ? l[0].name : '')} · ${esc(ph)}</h2>
      <div class="in-mini"><span>অর্ডার <b>${toBn(l.length)}</b></span><span>মোট কেনা <b>${fmtTk(spent)}</b></span><span>বাতিল/ফেরত <b>${toBn(l.filter((x) => ['cancelled', 'returned'].includes(x.status)).length)}</b></span></div>
      ${l.map((x) => `<div class="txrow cu-row"><span><b>${books.itemsOf(x).map((it) => `${esc(it.title || '')} × ${toBn(it.qty || 1)}`).join('<br>') || esc(x.title || '')}</b><br><span class="small muted">${x.no ? `<b>#${esc(x.no)}</b> · ` : ''}${fmtAt(x.createdAt)}${x.code ? ` · ${esc(x.code)}` : ''} · <b>${OSTAT[x.status] || x.status || 'নতুন'}</b></span> ${payChip(x)}<br><span class="small muted">${esc(x.name || '')} · ${esc(x.address || '')}${x.district ? `, ${esc(x.district)}` : ''}</span>${stepsOf(x)}</span><span class="cu-end"><b>${fmtTk(x.total)}</b>${sv.querySelector(`[data-odet="${CSS.escape(x.id)}"]`) ? `<button type="button" class="btn small ghost" data-cuo="${esc(x.id)}">📋 বিস্তারিত</button>` : ''}</span></div>`).join('')}
      <label class="field" style="margin-top:10px"><span>টিমের নোট (শুধু অ্যাডমিনরা দেখবেন)</span><textarea id="cnT" rows="3">${esc((note && note.text) || '')}</textarea></label>
      <div class="row-between"><button class="btn ghost ${blocked.has(k) ? '' : 'bad'}" id="cnB">${blocked.has(k) ? 'ব্লক তুলে দিন' : 'এই নম্বর ব্লক করুন'}</button><button class="btn" id="cnS">নোট সেভ</button></div>
      <p class="small muted">ব্লক করা নম্বর থেকে আর অর্ডার নেওয়া যাবে না (ডেটাবেস নিজে আটকায়)।</p>`, { wide: true });
    $$('[data-cuo]', md.el).forEach((x) => x.onclick = () => { const t = sv.querySelector(`[data-odet="${CSS.escape(x.dataset.cuo)}"]`); md.close(); if (t) t.click(); });
    $('#cnS', md.el).onclick = once($('#cnS', md.el), async () => { await S().setOne('custnotes', k, { text: $('#cnT', md.el).value.trim().slice(0, 1000), by: C.adminName() }); toast('নোট সেভ হয়েছে', 'ok'); });
    $('#cnB', md.el).onclick = once($('#cnB', md.el), async () => {
      const id = '0' + k;
      if (blocked.has(k)) await S().delOne('blocked', id); else { if (!(await confirmBox(`${esc(ph)} ব্লক করবেন?`, 'ব্লক'))) return; await S().setOne('blocked', id, { by: C.adminName(), at: Date.now() }, false); }
      toast('হয়েছে', 'ok'); md.close(); renderShopAdmin(v);
    });
  });
  // below Steadfast's record: this number's parcels with us by courier, and Pathao's own record of the buyer
  const courierMore = async (ph) => {
    const mine = byPhone[pkey(ph)] || [];
    const by = {}; for (const o of mine.filter((x) => x.cid)) { const c = courierName(o); const b = by[c] || (by[c] = { n: 0, ok: 0, back: 0 }); b.n++; if (o.status === 'delivered') b.ok++; if (o.status === 'returned') b.back++; }
    const rows = Object.entries(by).map(([c, b]) => `<div class="txrow"><span>${c}</span><b>${toBn(b.n)}টি পাঠানো · ${toBn(b.ok)}টি পৌঁছেছে${b.back ? ` · ${toBn(b.back)}টি ফেরত` : ''}</b></div>`).join('');
    let pt = '';
    if (pth) {
      try { const r = await pathaoSuccess(S(), ph); pt = r.total ? `<div class="txrow"><span>Pathao-র হিসাব (সব দোকান মিলিয়ে)</span><b>${toBn(r.total)}টি পার্সেল · ${toBn(Math.round((r.ok / r.total) * 100))}% পৌঁছেছে</b></div>` : '<div class="txrow"><span>Pathao-র হিসাব</span><b>Pathao-তে আগে কোনো পার্সেল নেই</b></div>'; }
      catch (e) { pt = `<p class="small muted">Pathao-র হিসাব আনা গেল না: ${esc(e.message)}</p>`; }
    }
    return `<h3 style="margin:14px 0 6px;font-size:15px">আমাদের কাছে এই নম্বরের পার্সেল</h3>${rows || '<p class="small muted">আমাদের কোনো পার্সেল এখনো কুরিয়ারে যায়নি।</p>'}${pt}
      <p class="small muted" style="margin-top:8px">RedX অন্য দোকানের সাথে কারো ডেলিভারির হিসাব দেয় না, তাই RedX-এর শুধু আমাদের নিজেদের পার্সেলের হিসাব দেখানো যায়।</p>`;
  };
  sv.addEventListener('click', (e) => { const f = e.target.closest('[data-fc]'); if (f && f.innerHTML) fraud.detail(S(), sf, f.dataset.fcp, f.dataset.fcn, () => fraud.fill(S(), null, sv), () => courierMore(f.dataset.fcp)); });
  fraud.fill(S(), sf, sv);
  if ($('#cfOn', sv)) $('#cfOn', sv).onchange = async (e) => { await S().saveAppSettings({ codConfirm: e.target.checked }); toast('সেভ হয়েছে', 'ok'); renderShopAdmin(v); };
  const byId = (id) => list.find((x) => x.id === id);
  // back from the offer page after making the order: the page draws itself again with the new order
  $$('[data-lo]', sv).forEach((a) => a.addEventListener('click', () => {
    const back = () => { if (document.visibilityState !== 'visible') return; document.removeEventListener('visibilitychange', back); if (sv.isConnected) renderShopAdmin(v); };
    setTimeout(() => document.addEventListener('visibilitychange', back), 500);
  }));
  // agreed on the phone: the order is made from what they picked (prices checked by the database), marked
  // confirmed, and handed to Steadfast in one go
  $$('[data-lsf]', sv).forEach((b) => b.onclick = () => {
    const l = leads.find((x) => x.phone === b.dataset.lsf); const items = leadItems(l);
    if (!l || !items) return;
    const sub = items.reduce((a, x) => a + x.price, 0);
    const feeOf = (dist) => (items[1] && /^gift-/.test(items[1].id) ? 0 : feeFor(sub, appCfg, 'cod', dist));
    const md = modal(`<h2>🚚 Steadfast-এ পাঠান</h2>
      <p class="small muted">ফোনে যা বলেছে মিলিয়ে নিন; দরকার হলে ঠিক করুন।</p>
      <label class="field"><span>নাম</span><input class="input" id="lfN" maxlength="80" value="${esc(l.name || '')}"></label>
      <label class="field"><span>মোবাইল</span><input class="input" value="${esc(l.phone)}" disabled></label>
      <label class="field"><span>জেলা (না দিলেও চলবে)</span><input class="input" id="lfD" maxlength="60" value="${esc(l.dist || '')}"></label>
      <label class="field"><span>পূর্ণ ঠিকানা</span><textarea class="input" id="lfA" rows="3" maxlength="300">${esc(l.addr || '')}</textarea></label>
      <div class="txrow"><span>${items.map((x) => esc(x.title)).join('<br>')}</span><b>${fmtTk(sub)}</b></div>
      <div class="txrow"><span>ডেলিভারি চার্জ</span><b id="lfF"></b></div>
      <div class="txrow"><span><b>ক্যাশ অন ডেলিভারি — মোট</b></span><b id="lfT"></b></div>
      <div class="row-between" style="margin-top:12px"><button class="btn ghost" id="lfX">থাক</button><button class="btn ok" id="lfGo">${ic('send')} অর্ডার করে Steadfast-এ পাঠান</button></div>`);
    const showT = () => { const f = feeOf($('#lfD', md.el).value.trim()); $('#lfF', md.el).textContent = f ? fmtTk(f) : 'ফ্রি'; $('#lfT', md.el).textContent = l.price ? `${fmtTk(l.price)} (বদলানো দাম)` : fmtTk(sub + f); };
    showT(); $('#lfD', md.el).oninput = showT;
    $('#lfX', md.el).onclick = () => md.close();
    $('#lfGo', md.el).onclick = once($('#lfGo', md.el), async () => {
      const name = $('#lfN', md.el).value.trim(); const district = $('#lfD', md.el).value.trim(); const address = $('#lfA', md.el).value.trim();
      // the district may be left out, as on the offer page's own form
      if (!name || address.length < 8) return toast('নাম আর পূর্ণ ঠিকানা দিন', 'bad');
      const fee = feeOf(district);
      const title = items.length > 1 ? `${items[0].title} + আরও ${toBn(items.length - 1)}টি` : items[0].title;
      const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const code = 'OA' + Array.from(crypto.getRandomValues(new Uint8Array(7)), (x) => A[x % A.length]).join('');
      const id = S().newId('guestOrders');
      const data = { name, phone: l.phone, district, address, items, title, qty: items.length, subtotal: sub, delivery: fee, total: sub + fee, payment: 'cod', status: 'new', guest: true, src: String(l.src || 'hm-offer').slice(0, 40), code, ch: 'call' };
      try {
        await S().createWithLocks({ create: [{ col: 'guestOrders', id, data }, { col: 'track', id: code, data: { title, status: 'new', p2: l.phone.slice(-2), total: sub + fee } }] });
      } catch (e) { return toast('অর্ডার তৈরি হলো না: ' + e.message, 'bad'); }
      await S().setOne('guestOrders', id, { confirmed: true, confirmedBy: C.adminName(), confirmedAt: Date.now() });
      if (l.price && Number(l.price) !== data.total) { // the price agreed on the phone, set in the lead's details
        const was = data.total; data.total = Number(l.price);
        await S().setOne('guestOrders', id, { total: data.total, orig: { name, phone: l.phone, district, address, total: was }, edited: true, editedBy: C.adminName(), editedAt: Date.now() }).catch(() => {});
        S().setOne('track', code, { total: data.total }).catch(() => {});
      }
      await S().setOne('leads', l.phone, { done: true, stAt: Date.now() }).catch(() => {});
      try { await sendToSteadfast(sf, { ...data, id, _col: 'guestOrders' }); toast(`অর্ডার ${code} তৈরি হয়ে Steadfast-এ চলে গেছে`, 'ok'); }
      catch (e) { toast(`অর্ডার ${code} তৈরি হয়েছে, কিন্তু Steadfast-এ যায়নি: ${e.message} — নিচের অর্ডারের তালিকা থেকে আবার পাঠান`, 'bad'); }
      md.close(); renderShopAdmin(v);
    });
  });
  $$('[data-odet]', sv).forEach((b) => b.onclick = async () => {
    const o0 = byId(b.dataset.odet); if (!o0) return;
    const col = o0._col || 'orders';
    const o = { ...o0, ...(await S().getOne(col, o0.id).catch(() => ({}))), id: o0.id, _col: col };
    const info = `<p class="small muted">${o.no ? `<b>#${esc(o.no)}</b> · ` : ''}🕒 ${fmtAt(o.createdAt)}${o.code ? ` · কোড ${esc(o.code)}` : ''} · ${OSTAT[o.status] || 'নতুন'} · ${payChip(o)}</p>
      <div class="txrow"><span>ডেলিভারি চার্জ</span><b>${o.delivery ? fmtTk(o.delivery) : 'ফ্রি'}</b></div>
      ${o.discount ? `<div class="txrow"><span>ছাড়</span><b>− ${fmtTk(o.discount)}</b></div>` : ''}${o.onlineOff ? `<div class="txrow"><span>অনলাইন পেমেন্টের ছাড়</span><b>− ${fmtTk(o.onlineOff)}</b></div>` : ''}
      ${o.src ? `<p class="small muted">ল্যান্ডিং: ${esc(lpName(o.src) || o.src)}</p>` : ''}${o.cid ? '<p class="small bad-text">এটা কুরিয়ারে চলে গেছে — এখানে বদলালে কুরিয়ারের কাছে বদলাবে না, ওদের প্যানেলেও বদলে নিন।</p>' : ''}`;
    const hm = await import('./hm-offer.js').catch(() => null);
    detailsWindow(o, { col, id: o.id, fields: ORD_F, head: 'অর্ডারের বিস্তারিত', info, prods: prodList, hm: hm && hm.HM_PICK ? hm : null, onDone: (p) => {
      const t = {}; if ('total' in p) t.total = p.total; if (p.title) t.title = p.title; if (p.phone) t.p2 = String(p.phone).slice(-2);
      if (Object.keys(t).length) syncTrack(o, t);
      renderShopAdmin(v);
    } });
  });
  $$('[data-ldet]', sv).forEach((b) => b.onclick = async () => {
    const l0 = leads.find((x) => x.phone === b.dataset.ldet); if (!l0) return;
    const l = { ...l0, ...(await S().getOne('leads', l0.phone).catch(() => ({}))) };
    const info = `<p class="small muted">🕒 ${fmtAt(l.at)} · 📞 <a href="tel:${esc(l.phone)}">${esc(l.phone)}</a>${l.src ? ` · ${esc(lpName(l.src) || l.src)}` : ''}${LSTUCK[l.stuck] ? ` · <span class="bad-text">⛔ ${LSTUCK[l.stuck]}</span>` : ''}</p>
      <p class="small muted">এখানে দাম বদলালে "কুরিয়ারে পাঠান" চাপলে অর্ডার এই দামেই হবে।</p>`;
    detailsWindow(l, { col: 'leads', id: l.phone, fields: LEAD_F, head: 'নম্বরের বিস্তারিত', info, onDone: () => renderShopAdmin(v) });
  });
  $$('[data-lna]', sv).forEach((b) => b.onclick = once(b, async () => { await S().setOne('leads', b.dataset.lna, { st: 'na', stAt: Date.now() }); toast('লেখা হলো — পরে আবার চেষ্টা করুন', 'ok'); renderShopAdmin(v); }));
  $$('[data-lx]', sv).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox('নিশ্চিত? কিনবে না বলে নামটা তালিকা থেকে সরিয়ে রিসাইকেল বিনে রাখা হবে (৩০ দিন, চাইলে ফিরিয়ে আনা যাবে)।', 'হ্যাঁ, সরান'))) return; await S().setOne('leads', b.dataset.lx, { st: 'no', stAt: Date.now(), done: true }); toast('সরানো হলো', 'ok'); renderShopAdmin(v); }));
  $$('[data-cf]', sv).forEach((b) => b.onclick = once(b, async () => { const o = byId(b.dataset.cf); await S().setOne(o._col || 'orders', o.id, { confirmed: true, confirmedBy: C.adminName(), confirmedAt: Date.now() }); toast('নিশ্চিত — এখন কুরিয়ারে পাঠাতে পারেন', 'ok'); renderShopAdmin(v); }));
  $$('[data-nc]', sv).forEach((b) => b.onclick = once(b, async () => { const o = byId(b.dataset.nc); await S().setOne(o._col || 'orders', o.id, { calls: (o.calls || 0) + 1, lastCall: Date.now() }); toast('লেখা হলো — পরে আবার চেষ্টা করুন', 'ok'); renderShopAdmin(v); }));
  $$('[data-ub]', sv).forEach((b) => b.onclick = once(b, async () => {
    const o = byId(b.dataset.ub);
    if (!o || o.payment === 'wallet') return;
    await S().setOne(o._col || 'orders', o.id, { status: 'new', confirmed: false, restoredAt: Date.now(), restoredBy: C.adminName() });
    syncTrack(o, { status: 'new' });
    toast('অর্ডার ফিরে এসেছে — "ফোনে কনফার্ম করুন" তালিকায় দেখুন', 'ok');
    renderShopAdmin(v);
  }));
  $$('[data-ul]', sv).forEach((b) => b.onclick = once(b, async () => { await S().setOne('leads', b.dataset.ul, { st: '', done: false, stAt: Date.now() }); toast('নম্বর আবার তালিকায় ফিরেছে', 'ok'); renderShopAdmin(v); }));
  $$('[data-cx]', sv).forEach((b) => b.onclick = once(b, async () => { const o = byId(b.dataset.cx); const r = await askCancel(o); if (!r) return; await cancelOrder(o, r.reason, r.note); toast('বাতিল হয়েছে', 'ok'); renderShopAdmin(v); }));
  $$('[data-code]', sv).forEach((b) => b.onclick = once(b, async () => { await cardWindow(list.find((x) => x.id === b.dataset.code), prodList, v); }));
  $$('[data-av]', sv).forEach((b) => b.onclick = once(b, async () => {
    const o = list.find((x) => x.id === b.dataset.av);
    if (!(await confirmBox(o.trx === 'ONLINE' ? `এই অর্ডারের অনলাইন পেমেন্ট হয়নি। তবু ${fmtTk(o.total)} পেয়েছেন বলে নিশ্চিত করবেন?` : `বিকাশ/নগদে ${fmtTk(o.total)} এসেছে তো? TrxID ${esc(o.trx || '')} (${esc(o.payFrom || '')}) মিলিয়ে দেখেছেন?`, 'হ্যাঁ, পেয়েছি'))) return;
    await S().setOne(o._col || 'orders', o.id, { advOk: true });
    S().notify(o.uid, 'অ্যাডভান্স টাকা পাওয়া গেছে ✅', `${o.title} — শিগগিরই পাঠানো হবে।`, '#/orders');
    toast('অ্যাডভান্স নিশ্চিত — এখন কুরিয়ারে পাঠাতে পারেন', 'ok'); renderShopAdmin(v);
  }));
  $$('[data-tocod]', sv).forEach((b) => b.onclick = once(b, async () => {
    const o0 = list.find((x) => x.id === b.dataset.tocod); if (!o0) return;
    const col = o0._col || 'orders';
    const o = { ...(await S().getOne(col, o0.id)), id: o0.id, _col: col };
    if (!unpaidOnline(o)) { toast('এই অর্ডারের টাকা এর মধ্যে এসে গেছে', 'ok'); renderShopAdmin(v); return; }
    if (!['new', 'packed'].includes(o.status)) { toast('শুধু নতুন বা প্যাক হওয়া অর্ডার বদলানো যায়', 'bad'); return; }
    const off = Number(o.onlineOff) || 0; const total = (Number(o.total) || 0) + off;
    if (!(await confirmBox(`অনলাইন পেমেন্ট হয়নি, তাই অর্ডারটা ক্যাশ অন ডেলিভারি হবে।${off ? ` অনলাইন পেমেন্টের ছাড় ${fmtTk(off)} বাদ যাবে।` : ''} মোট <b>${fmtTk(total)}</b> ক্রেতা বই হাতে পেয়ে দেবেন।`, 'হ্যাঁ, বদলান'))) return;
    await S().setOne(col, o.id, { payment: 'cod', total, onlineOff: 0, trx: '', payFrom: '', toCodBy: C.adminName(), toCodAt: Date.now(), toCodFrom: Number(o.total) || 0 });
    syncTrack(o, { total });
    toast(`ক্যাশ অন ডেলিভারি করা হয়েছে · মোট ${fmtTk(total)}`, 'ok'); renderShopAdmin(v);
  }));
  $$('[data-sf]', sv).forEach((b) => b.onclick = once(b, async () => {
    try { const o = list.find((x) => x.id === b.dataset.sf); await sendToSteadfast(sf, o); toast('কুরিয়ারে পাঠানো হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); }
    renderShopAdmin(v);
  }));
  $$('[data-os]', sv).forEach((sel) => sel.onchange = async () => {
    const o = list.find((x) => x.id === sel.dataset.os);
    const st = sel.value;
    sel.disabled = true;
    try {
      if (st === 'cancelled') {
        const r = await askCancel(o);
        if (!r) { sel.value = o.status; sel.disabled = false; return; }
        await cancelOrder(o, r.reason, r.note);
      } else {
        await S().setOne(o._col || 'orders', o.id, { status: st, [st + 'By']: C.adminName(), [st + 'At']: Date.now() });
        if (st === 'returned' && o.stockTaken) { for (const it of books.itemsOf(o)) { const p = await S().getOne('products', it.id).catch(() => null); if (p && p.stock >= 0) await S().setOne('products', p.id, { stock: p.stock + (it.qty || 0) }); } await S().setOne(o._col || 'orders', o.id, { stockTaken: false }); }
        if (st !== 'new' && st !== 'returned') await takeStock(o);
        syncTrack(o, { status: st });
        if (st === 'delivered') { await payReferral(o); await payCashback(o); await noteCommission(o); await grantUnlocks(o); await giveDays(o); }
        S().notify(o.uid, `অর্ডার: ${OSTAT[st]}`, `${o.title} × ${toBn(o.qty)}`, '#/orders');
      }
      toast('অবস্থা বদলানো হয়েছে', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
    renderShopAdmin(v);
  });
}
// =================== live classes: money ===================
// A class counts as earned once it is over (marked done, or its day has passed) or, for monthly
// tuition, once the teacher accepts it. The academy keeps a share (setting "tutorCut", 20% unless
// changed); the rest is the teacher's. Withdrawals asked for or paid come off the balance.
const BST = { confirmed: ['ok', 'নিশ্চিত'], pending: ['warn', 'রিকোয়েস্ট'], accepted: ['ok', 'চালু টিউশন'], declined: ['bad', 'ফিরিয়ে দেওয়া'], cancelled: ['bad', 'বাতিল'], done: ['gray', 'শেষ'] };
const WST = { open: ['warn', 'অপেক্ষায়'], paid: ['ok', 'পাঠানো হয়েছে'], rejected: ['bad', 'বাতিল'] };
const bookingLine = (b) => { const dt = new Date(b.date + 'T12:00:00'); return b.type === 'tuition' ? `মাসিক টিউশন · ${(b.days || []).map((i) => WEEK[i]).join(', ')} · ${hhmm(b.time)}` : `${WEEK[dt.getDay()]} ${fmtDate(dt.getTime())} · ${hhmm(b.start)} · ${durName(b.dur)}`; };
const isEarned = (b, today) => !b.refunded && (b.status === 'done' || b.status === 'accepted' || (b.status === 'confirmed' && b.date < today));
const cutOf = (cfg) => Math.min(90, Math.max(0, cfg.tutorCut ?? 20));
export function tutorMoney(bookings, withdrawals, cut) {
  const today = dk(Date.now());
  const earned = bookings.filter((b) => isEarned(b, today));
  const gross = earned.reduce((a, b) => a + (b.price || 0), 0);
  const net = Math.floor(earned.reduce((a, b) => a + (b.price || 0) * (100 - cut) / 100, 0));
  const upcoming = Math.floor(bookings.filter((b) => b.status === 'confirmed' && b.date >= today && !b.refunded).reduce((a, b) => a + (b.price || 0) * (100 - cut) / 100, 0));
  const paid = withdrawals.filter((w) => w.status === 'paid').reduce((a, w) => a + w.amount, 0);
  const waiting = withdrawals.filter((w) => w.status === 'open').reduce((a, w) => a + w.amount, 0);
  return { earned, gross, net, upcoming, paid, waiting, available: Math.max(0, net - paid - waiting) };
}
const notifyStudent = (b, title, body) => S().notify(b.uid, title, `${b.tname} · ${bookingLine(b)}${body ? ' — ' + body : ''}`, '#/classes');

// =================== live classes: owner's overview ===================
export async function renderTutoringAdmin(v) {
  v.innerHTML = '<div class="spinner"></div>';
  const [tutors, bookings, staff, wds, cfg] = await Promise.all([S().list('tutors').catch(() => []), S().list('bookings').catch(() => []), S().listStaff().catch(() => []), S().list('withdrawals').catch(() => []), S().getAppSettings()]);
  // counsellors have their own page (admin-counsel.js)
  tutors.splice(0, tutors.length, ...tutors.filter((t) => t.kind !== 'counsel'));
  bookings.splice(0, bookings.length, ...bookings.filter((b) => b.kind !== 'counsel'));
  const cut = cutOf(cfg);
  const toRefund = bookings.filter((b) => ['declined', 'cancelled'].includes(b.status) && b.price > 0 && !b.refunded);
  const openW = wds.filter((w) => w.status === 'open').sort((a, b) => a.createdAt - b.createdAt);
  const money = (tid) => tutorMoney(bookings.filter((b) => b.tid === tid), wds.filter((w) => w.tid === tid), cut);
  const all = tutorMoney(bookings, wds, cut);
  const noProfile = staff.filter((s) => !tutors.some((t) => t.id === s.uid));
  bookings.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  v.innerHTML = `<div class="kpi-mini"><span>মোট বিক্রি <b>${fmtTk(all.gross)}</b></span><span>একাডেমির অংশ (${toBn(cut)}%) <b>${fmtTk(all.gross - all.net)}</b></span><span>শিক্ষকদের পাওনা <b>${fmtTk(all.net - all.paid)}</b></span><span>শিক্ষকদের দেওয়া হয়েছে <b>${fmtTk(all.paid)}</b></span></div>
    ${openW.length ? `<div class="card" style="background:var(--warn-soft)"><h3>${ic('bank')} টাকা তোলার রিকোয়েস্ট (${toBn(openW.length)})</h3><p class="small muted">নিজের বিকাশ/নগদ থেকে শিক্ষককে টাকা পাঠিয়ে তারপর "পাঠিয়েছি" চাপুন।</p>
      ${openW.map((w) => { const m = money(w.tid); return `<div class="txrow"><span><b>${esc(w.tname)}</b> · ${fmtTk(w.amount)} → ${esc(w.method)} <b>${esc(w.number)}</b><br><span class="small muted">${fmtDate(w.createdAt)} · মোট আয় ${fmtTk(m.net)}, আগে পেয়েছেন ${fmtTk(m.paid)}</span></span>
        <span class="row"><button class="btn small ok" data-wp="${esc(w.id)}">${ic('check')} পাঠিয়েছি</button><button class="btn small ghost" data-wr="${esc(w.id)}">বাতিল</button></span></div>`; }).join('')}</div>` : ''}
    ${toRefund.length ? `<div class="card" style="background:var(--warn-soft)"><h3>${ic('alert')} ছাত্রকে টাকা ফেরত দিতে হবে (${toBn(toRefund.length)})</h3>
      ${toRefund.map((b) => `<div class="txrow"><span><b>${esc(b.sname)}</b> → ${esc(b.tname)} · ${fmtTk(b.price)}<br><span class="small muted">${BST[b.status][1]} · ${bookingLine(b)}${b.note ? ` · ${esc(b.note)}` : ''}</span></span><button class="btn small ok" data-rf="${esc(b.id)}">${ic('undo')} ফেরত দিন</button></div>`).join('')}</div>` : ''}
    <div class="card"><div class="row-between"><h3 style="margin:0">${ic('users')} শিক্ষক</h3>
      <span class="row"><label class="small">একাডেমির অংশ <input id="cut" type="number" min="0" max="90" value="${cut}" style="width:64px" class="input">%</label><button class="btn small ghost" id="cutGo">সেভ</button></span></div>
      <p class="muted small">"সেটিংস ও শিক্ষক" থেকে শিক্ষক যোগ করুন; তারপর তিনি নিজে "আমার শিক্ষক-প্রোফাইল"-এ বিষয়, দাম ও সময় দেবেন। এখানে চালু/বন্ধ করা যায়।</p>
      ${tutors.length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>শিক্ষক</th><th>বিষয়</th><th>ক্লাস</th><th>আয়</th><th>পাওনা</th><th></th></tr></thead><tbody>
        ${tutors.map((t) => { const m = money(t.id); return `<tr><td><b>${esc(t.name || '—')}</b> ${t.active ? '<span class="chip ok">চালু</span>' : '<span class="chip">বন্ধ</span>'}</td><td>${esc(subjList(t).join(', '))}</td><td>${toBn(m.earned.length)}</td><td>${fmtTk(m.net)}</td><td>${fmtTk(m.net - m.paid)}</td><td><button class="btn small ghost" data-ta="${esc(t.id)}">${t.active ? 'বন্ধ করুন' : 'চালু করুন'}</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">এখনো কেউ প্রোফাইল দেননি।</p>'}
      ${noProfile.length ? `<p class="small muted" style="margin-top:8px">প্রোফাইল দেননি: ${noProfile.map((s) => esc(s.name || s.uid.slice(0, 6))).join(', ')}</p>` : ''}</div>
    <div class="card"><h3>${ic('calendar')} সব বুকিং</h3>
      ${bookings.length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>ছাত্র</th><th>শিক্ষক</th><th>কখন</th><th>টাকা</th><th>অবস্থা</th></tr></thead><tbody>
        ${bookings.slice(0, 200).map((b) => `<tr><td>${esc(b.sname)}<br><span class="small muted">${esc(b.sphone || '')}</span></td><td>${esc(b.tname)}</td><td>${bookingLine(b)}</td><td>${fmtTk(b.price)}${b.refunded ? '<br><span class="small muted">ফেরত</span>' : ''}</td><td><span class="chip ${BST[b.status][0]}">${BST[b.status][1]}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">এখনো কোনো বুকিং নেই।</p>'}</div>
    ${wds.length ? `<div class="card"><h3>${ic('bank')} শিক্ষকদের টাকা তোলার ইতিহাস</h3>${wds.sort((a, b) => b.createdAt - a.createdAt).slice(0, 100).map((w) => `<div class="txrow"><span>${esc(w.tname)} · ${fmtTk(w.amount)} · ${esc(w.method)} ${esc(w.number)}<br><span class="small muted">${fmtDate(w.createdAt)}${w.trx ? ` · TrxID ${esc(w.trx)}` : ''}${w.note ? ` · ${esc(w.note)}` : ''}</span></span><span class="chip ${WST[w.status][0]}">${WST[w.status][1]}</span></div>`).join('')}</div>` : ''}`;
  $('#cutGo', v).onclick = once($('#cutGo', v), async () => { await S().saveAppSettings({ tutorCut: Math.min(90, Math.max(0, Math.round(+$('#cut', v).value || 0))) }); toast('সেভ হয়েছে', 'ok'); renderTutoringAdmin(v); });
  $$('[data-ta]', v).forEach((b) => b.onclick = once(b, async () => { const t = tutors.find((x) => x.id === b.dataset.ta); await S().setOne('tutors', t.id, { active: !t.active }); renderTutoringAdmin(v); }));
  $$('[data-rf]', v).forEach((b) => b.onclick = once(b, async () => {
    const bk = toRefund.find((x) => x.id === b.dataset.rf);
    if (!(await confirmBox(`${esc(bk.sname)}-কে ${fmtTk(bk.price)} ফেরত দেওয়া হবে। নিশ্চিত?`, 'ফেরত দিন'))) return;
    try { await refundOnce(bk.uid, bk.price, `লাইভ ক্লাস ফেরত: ${bk.tname}`, 'bookings', bk.id, {}); notifyStudent(bk, 'টাকা ফেরত এসেছে', `${fmtTk(bk.price)} ওয়ালেটে`); toast('ফেরত দেওয়া হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); }
    renderTutoringAdmin(v);
  }));
  $$('[data-wp]', v).forEach((b) => b.onclick = once(b, async () => {
    const w = openW.find((x) => x.id === b.dataset.wp);
    const trx = prompt(`${w.tname}-কে ${w.amount} টাকা ${w.method} ${w.number}-এ পাঠিয়েছেন? TrxID লিখুন (ঐচ্ছিক):`, '');
    if (trx === null) return;
    const now2 = await S().getOne('withdrawals', w.id);
    if (!now2 || now2.status !== 'open') { toast('এটা আগেই মীমাংসা হয়েছে', 'bad'); return renderTutoringAdmin(v); }
    await S().setOne('withdrawals', w.id, { status: 'paid', trx: trx.trim(), paidAt: Date.now(), by: C.adminName() });
    S().notify(w.tid, 'টাকা পাঠানো হয়েছে', `${fmtTk(w.amount)} → ${w.method} ${w.number}${trx.trim() ? ` · TrxID ${trx.trim()}` : ''}`, 'myearn');
    toast('হয়ে গেছে', 'ok'); renderTutoringAdmin(v);
  }));
  $$('[data-wr]', v).forEach((b) => b.onclick = once(b, async () => {
    const w = openW.find((x) => x.id === b.dataset.wr);
    const note = prompt('বাতিলের কারণ (শিক্ষক দেখবেন):', '');
    if (note === null) return;
    await S().setOne('withdrawals', w.id, { status: 'rejected', note, by: C.adminName() });
    S().notify(w.tid, 'টাকা তোলার রিকোয়েস্ট বাতিল', `${fmtTk(w.amount)}${note ? ' — ' + note : ''}`, 'myearn');
    renderTutoringAdmin(v);
  }));
}

// =================== a teacher's own profile, subjects, prices & free time ===================
const baseSubject = (n) => n.replace(/\s*(১ম|২য়|১|২)\s*পত্র\s*$/, '').trim();
export async function renderMyTutor(v) {
  v.innerHTML = '<div class="spinner"></div>';
  const me = C.user.uid;
  const t0 = (await S().getOne('tutors', me).catch(() => null)) || { name: C.user.name || '', prices: {}, monthly: {}, avail: {}, tuitionMinutes: 60, levels: [], active: false };
  const cut = cutOf(await S().getAppSettings());
  const t = { ...t0, education: lines2(t0.education), achievements: lines2(t0.achievements) };
  const known = [...new Set(Object.values(C.cur.levels || {}).flatMap((lv) => (lv.subjects || []).map((s) => baseSubject(s.name))))];
  const mine = subjList(t0);
  const extra = mine.filter((x) => !known.includes(x));
  const avail = {};
  for (let d = 0; d < 7; d++) avail[d] = ((t0.avail || {})[d] || []).map((w) => ({ ...w }));
  let photo = t0.photo || '';
  const tOpt = (sel) => Array.from({ length: 73 }, (_, i) => 360 + i * 15).filter((m) => m <= 1440).map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${hhmm(m)}</option>`).join('');
  v.innerHTML = `<div class="tp-prof">
    <div class="tp-form">
      <div class="card"><h3>${ic('user')} ছবি ও পরিচয়</h3>
        <div class="tp-photo"><label class="tp-ph" id="phBox" title="ছবি দিন"><input type="file" accept="image/*" id="phIn" hidden><span id="phImg"></span><em>${ic('image')} ছবি বদলান</em></label>
          <div class="grow"><label class="field"><span>নাম (ছাত্ররা দেখবে) *</span><input id="uN" value="${esc(t0.name || '')}"></label>
            <label class="field"><span>এক লাইনে পরিচয়</span><input id="uH" maxlength="90" value="${esc(t0.headline || '')}" placeholder="যেমন: বুয়েট (EEE) · HSC পদার্থবিজ্ঞানে ৮ বছর"></label>
            <button class="linkbtn small" id="phDel" ${photo ? '' : 'hidden'}>ছবি সরান</button></div></div>
        <div class="form-row3"><label class="field"><span>অভিজ্ঞতা (বছর)</span><input id="uY" type="number" min="0" max="60" value="${t0.expYears || ''}"></label>
          <label class="field" style="grid-column:span 2"><span>বর্তমান প্রতিষ্ঠান / কর্মস্থল</span><input id="uI" value="${esc(t0.institution || '')}" placeholder="যেমন: ঢাকা কলেজ (প্রভাষক)"></label></div>
        <label class="field"><span>নিজের সম্পর্কে — কীভাবে পড়ান, কেন আপনার কাছে পড়বে</span><textarea id="uB" rows="4" placeholder="সহজ ভাষায় ধারণা পরিষ্কার করি, প্রতিটি ক্লাসে ছোট পরীক্ষা…">${esc(t0.bio || '')}</textarea></label></div>
      <div class="card"><h3>${ic('book')} যোগ্যতা ও সাফল্য</h3>
        <label class="field"><span>শিক্ষাগত যোগ্যতা — প্রতি লাইনে একটা</span><textarea id="uE" rows="3" placeholder="বিএসসি (EEE), বুয়েট — ২০১৬&#10;এইচএসসি, নটর ডেম কলেজ — জিপিএ ৫">${esc(t.education.join('\n'))}</textarea></label>
        <label class="field"><span>সাফল্য — প্রতি লাইনে একটা (ঐচ্ছিক)</span><textarea id="uS2" rows="3" placeholder="আমার ৪০+ ছাত্র মেডিকেল/বুয়েটে চান্স পেয়েছে&#10;জাতীয় বিজ্ঞান অলিম্পিয়াড — বিচারক">${esc(t.achievements.join('\n'))}</textarea></label>
        <label class="field"><span>${ic('video')} পরিচিতি ভিডিও (YouTube লিংক, ঐচ্ছিক) — ১–২ মিনিটে নিজেকে পরিচয় করিয়ে দিন</span><input id="uV" value="${esc(t0.video || '')}" placeholder="https://youtu.be/..."></label></div>
      <div class="card"><h3>${ic('book')} আমি যেসব বিষয় পড়াই *</h3><p class="muted small">একাধিক বাছাই করা যায়। ছাত্ররা বিষয় দিয়ে শিক্ষক খোঁজে।</p>
        <div class="pills" id="subjP">${known.map((x) => `<button type="button" data-sb="${esc(x)}" class="${mine.includes(x) ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>
        <label class="field" style="margin-top:10px"><span>অন্য বিষয় (কমা দিয়ে, ঐচ্ছিক)</span><input id="uX" value="${esc(extra.join(', '))}" placeholder="যেমন: স্পোকেন ইংলিশ"></label>
        <div class="row"><span class="small muted">কোন লেভেল:</span><label class="check"><input type="checkbox" data-lv="ssc" ${(t0.levels || []).includes('ssc') ? 'checked' : ''}> SSC</label><label class="check"><input type="checkbox" data-lv="hsc" ${(t0.levels || []).includes('hsc') ? 'checked' : ''}> HSC</label></div></div>
      <div class="card"><h3>${ic('video')} ক্লাস কোথায় হবে</h3>
        <div class="form-row"><label class="field"><span>মাধ্যম</span><select id="uM">${['Google Meet', 'Zoom', 'Google Meet / Zoom'].map((x) => `<option ${t0.platform === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label class="field"><span>ক্লাসের লিংক (Meet/Zoom) *</span><input id="uL" value="${esc(t0.meet || '')}" placeholder="https://meet.google.com/..."></label></div>
        <p class="small muted" style="margin:0">বুক করা ছাত্ররা ক্লাসের সময় এই লিংকে ঢুকবে।</p></div>
      <div class="card"><h3>${ic('clock')} একবারের ক্লাসের দাম (৳) — আপনি নিজেই ঠিক করুন</h3><p class="muted small">যে দৈর্ঘ্য দিতে চান না সেটা খালি রাখুন। একাডেমি রাখে ${toBn(cut)}%, বাকিটা আপনার — নিচে দেখাবে আপনি কত পাবেন।</p>
        <div class="price-grid">${DURS.map((d) => `<label class="field"><span>${durName(d)}</span><input type="number" min="0" data-pr="${d}" value="${(t0.prices || {})[d] || ''}"><small class="muted" data-pn="${d}"></small></label>`).join('')}</div></div>
      <div class="card"><h3>${ic('calendar')} মাসিক টিউশন (৳/মাস)</h3>
        <div class="form-row3"><label class="field"><span>সপ্তাহে ৩ দিন</span><input type="number" min="0" id="m3" value="${(t0.monthly || {})['3'] || ''}"></label><label class="field"><span>সপ্তাহে ৪ দিন</span><input type="number" min="0" id="m4" value="${(t0.monthly || {})['4'] || ''}"></label>
          <label class="field"><span>প্রতি ক্লাস কত সময়</span><select id="tm">${DURS.map((d) => `<option value="${d}" ${d === (t0.tuitionMinutes || 60) ? 'selected' : ''}>${durName(d)}</option>`).join('')}</select></label></div></div>
      <div class="card"><h3>${ic('calendar')} সপ্তাহে কখন ফাঁকা *</h3><p class="muted small">এই সময়ের মধ্যেই ছাত্ররা বুক করতে পারবে (সামনের ১৪ দিন)। একই সময় দুজন কখনো পাবে না। মাঝে বিরতি রাখতে একই দিনে দুটি আলাদা সময় দিন। কোনো এক দিনের ছুটি "ক্লাস" পাতার "বিরতি নিন" থেকে।</p><div id="avail"></div></div>
    </div>
    <aside class="tp-side"><div class="tp-sticky">
      <div class="card tp-score"><div class="row-between"><b>${ic('sparkle')} প্রোফাইল <span id="pct"></span> পুরো</b></div><div class="bar"><i id="pctBar"></i></div><div class="t-checks" id="checks"></div></div>
      <p class="small muted" style="margin:10px 2px 6px">${ic('eye')} ছাত্ররা যেমন দেখবে</p>
      <div class="tp-preview" id="pv"></div>
      <div class="card tp-save"><label class="check"><input type="checkbox" id="uA" ${t0.active ? 'checked' : ''}> ছাত্রদের কাছে আমার প্রোফাইল দেখাও (চালু)</label>
        <button class="btn big block" id="uGo">${ic('check')} সেভ</button></div>
    </div></aside></div>`;
  const val = () => {
    const subjects = [...new Set([...$$('[data-sb].on', v).map((b) => b.dataset.sb), ...$('#uX', v).value.split(/[,،]/).map((x) => x.trim()).filter(Boolean)])];
    const prices = {};
    $$('[data-pr]', v).forEach((i) => { const n = Math.round(+i.value || 0); if (n > 0) prices[i.dataset.pr] = n; });
    const monthly = {};
    for (const n of ['3', '4']) { const x = Math.round(+$('#m' + n, v).value || 0); if (x > 0) monthly[n] = x; }
    return { name: $('#uN', v).value.trim(), headline: $('#uH', v).value.trim(), photo, expYears: Math.max(0, Math.min(60, Math.round(+$('#uY', v).value || 0))), institution: $('#uI', v).value.trim(),
      bio: $('#uB', v).value.trim(), education: lines2($('#uE', v).value), achievements: lines2($('#uS2', v).value), video: $('#uV', v).value.trim(), subjects,
      levels: $$('[data-lv]', v).filter((x) => x.checked).map((x) => x.dataset.lv), platform: $('#uM', v).value, meet: $('#uL', v).value.trim(), prices, monthly, tuitionMinutes: +$('#tm', v).value, avail, active: $('#uA', v).checked };
  };
  // what makes a profile students trust, and how much is done
  const CHECK = [['ছবি', (d) => !!d.photo, 15], ['এক লাইনে পরিচয়', (d) => !!d.headline, 10], ['বিষয়', (d) => d.subjects.length > 0, 15], ['নিজের সম্পর্কে', (d) => d.bio.length >= 40, 10], ['যোগ্যতা', (d) => d.education.length > 0, 10], ['অভিজ্ঞতা', (d) => d.expYears > 0, 5], ['দাম', (d) => Object.keys(d.prices).length > 0 || Object.keys(d.monthly).length > 0, 15], ['ফাঁকা সময়', (d) => Object.values(d.avail).some((w) => w.length), 10], ['ক্লাসের লিংক', (d) => /^https?:\/\//.test(d.meet), 5], ['পরিচিতি ভিডিও', (d) => !!d.video, 5]];
  const refresh = () => {
    const d = val();
    const pct = CHECK.reduce((a, [, f, w]) => a + (f(d) ? w : 0), 0);
    $('#pct', v).textContent = `${toBn(pct)}%`;
    $('#pctBar', v).style.width = pct + '%';
    $('#pctBar', v).style.background = pct >= 80 ? 'var(--ok)' : pct >= 50 ? 'var(--warn)' : 'var(--bad)';
    $('#checks', v).innerHTML = CHECK.map(([n, f]) => `<span class="${f(d) ? 'ok' : ''}">${ic(f(d) ? 'check' : 'close')} ${n}</span>`).join('');
    $('#phImg', v).innerHTML = photo ? `<img src="${esc(photo)}" alt="">` : `<span class="tp-ph-empty">${icon('user')}<b>ছবি দিন</b></span>`;
    $('#phDel', v).hidden = !photo;
    $$('[data-pn]', v).forEach((s) => { const p = d.prices[s.dataset.pn]; s.textContent = p ? `আপনি পাবেন ${fmtTk(Math.floor(p * (100 - cut) / 100))}` : ''; });
    $('#pv', v).innerHTML = `${tutorProfileHtml(d, { preview: true })}
      <div class="card small"><b>দাম:</b> ${Object.keys(d.prices).length ? Object.entries(d.prices).map(([m, p]) => `${durName(+m)} ${fmtTk(p)}`).join(' · ') : '—'}${Object.keys(d.monthly).length ? `<br><b>মাসিক টিউশন:</b> ${Object.entries(d.monthly).map(([n, p]) => `সপ্তাহে ${toBn(n)} দিন ${fmtTk(p)}`).join(' · ')}` : ''}</div>`;
    bindTutorProfile($('#pv', v), d);
  };
  const drawAvail = () => {
    $('#avail', v).innerHTML = WEEK.map((w, d) => `<div class="av-row"><b>${w}বার</b><div class="grow">${avail[d].map((win, k) => `<span class="av-win"><select class="input" data-aa="${d}_${k}">${tOpt(win.a)}</select> — <select class="input" data-ab="${d}_${k}">${tOpt(win.b)}</select><button class="linkbtn" data-ax="${d}_${k}" aria-label="সরান">${ic('close')}</button></span>`).join('') || '<span class="muted small">ফাঁকা নেই</span>'}</div>
      <button class="btn small ghost" data-add="${d}">${ic('plus')} সময়</button></div>`).join('') + `<div class="row" style="margin-top:8px"><button class="btn small ghost" id="copyMon">${ic('copy')} সোমবারের সময় সব কর্মদিবসে বসান</button></div>`;
    $$('[data-add]', v).forEach((b) => b.onclick = () => { const d = +b.dataset.add; const last = avail[d][avail[d].length - 1]; avail[d].push(last ? { a: Math.min(1380, last.b + 60), b: Math.min(1440, last.b + 180) } : { a: 960, b: 1200 }); drawAvail(); refresh(); });
    $$('[data-ax]', v).forEach((b) => b.onclick = () => { const [d, k] = b.dataset.ax.split('_').map(Number); avail[d].splice(k, 1); drawAvail(); refresh(); });
    $$('[data-aa]', v).forEach((s) => s.onchange = () => { const [d, k] = s.dataset.aa.split('_').map(Number); avail[d][k].a = +s.value; });
    $$('[data-ab]', v).forEach((s) => s.onchange = () => { const [d, k] = s.dataset.ab.split('_').map(Number); avail[d][k].b = +s.value; });
    $('#copyMon', v).onclick = () => { if (!avail[1].length) return toast('আগে সোমবারের সময় দিন', 'bad'); for (const d of [0, 2, 3, 4, 6]) avail[d] = avail[1].map((w) => ({ ...w })); drawAvail(); refresh(); toast('শুক্রবার বাদে সব দিনে বসানো হয়েছে', 'ok'); };
  };
  drawAvail();
  refresh();
  $$('input,textarea,select', v).forEach((i) => { if (i.type !== 'file') i.addEventListener('input', refresh); i.addEventListener('change', refresh); });
  $$('[data-sb]', v).forEach((b) => b.onclick = () => { b.classList.toggle('on'); refresh(); });
  $('#phIn', v).onchange = async (e) => { try { photo = await compressImage(e.target.files[0], 400, 70000); refresh(); } catch (er) { toast(er.message, 'bad'); } };
  $('#phDel', v).onclick = () => { photo = ''; refresh(); };
  $('#uGo', v).onclick = once($('#uGo', v), async () => {
    const d = val();
    if (!d.name) return toast('নাম দিন', 'bad');
    if (!d.subjects.length) return toast('অন্তত একটি বিষয় বাছুন', 'bad');
    for (let k = 0; k < 7; k++) if (avail[k].some((w) => w.b <= w.a)) return toast(`${WEEK[k]}বারের সময়ে শেষ সময় শুরুর পরে হতে হবে`, 'bad');
    if (d.active && !Object.keys(d.prices).length && !Object.keys(d.monthly).length) return toast('চালু করতে অন্তত একটা দাম দিন', 'bad');
    if (d.video && !/^https?:\/\//.test(d.video)) return toast('পরিচিতি ভিডিওর পুরো লিংক দিন', 'bad');
    // keep what is not edited here (sample flags, "online" time)
    const keep = {};
    for (const k of ['demo', 'demoOnline', 'lastSeen']) if (t0[k] !== undefined) keep[k] = t0[k];
    try { await S().setOne('tutors', me, { ...keep, ...d }, false); toast('সেভ হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  });
}
const lines2 = (x) => (Array.isArray(x) ? x : String(x || '').split('\n')).map((s) => s.trim()).filter(Boolean);

// =================== a teacher's classes & breaks ===================
export async function renderMyClasses(v) {
  v.innerHTML = '<div class="spinner"></div>';
  const me = C.user.uid;
  const [list0, locks] = await Promise.all([S().list('bookings', 'tid', me).catch(() => []), S().list('locks', 'tid', me).catch(() => [])]);
  const list = list0.sort((a, b) => (a.date + String(a.start).padStart(4, '0')).localeCompare(b.date + String(b.start).padStart(4, '0')));
  const today = dk(Date.now());
  const reqs = list.filter((b) => b.type === 'tuition' && b.status === 'pending');
  const tuition = list.filter((b) => b.type === 'tuition' && b.status === 'accepted');
  const soon = list.filter((b) => b.type === 'session' && b.status === 'confirmed' && b.date >= today);
  const past = list.filter((b) => b.type === 'session' && (b.status !== 'confirmed' || b.date < today)).reverse().slice(0, 30);
  // breaks: runs of 15-minute locks the teacher made, joined into "from – to"
  const brk = {};
  for (const l of locks.filter((x) => x.brk && x.date >= today)) (brk[l.date] = brk[l.date] || []).push(l.min);
  const runs = Object.entries(brk).sort().flatMap(([date, ms]) => { ms.sort((a, b) => a - b); const out = []; for (const m of ms) { const r = out[out.length - 1]; if (r && r.b === m) r.b = m + 15; else out.push({ date, a: m, b: m + 15 }); } return out; });
  const card = (b, acts) => `<div class="card"><div class="row-between"><div><b>${esc(b.sname)}</b> <span class="small muted">${esc(b.sphone || '')}</span><br><span class="small">${bookingLine(b)} · ${fmtTk(b.price)}</span></div><span class="row">${acts}</span></div></div>`;
  const dayOpts = Array.from({ length: 30 }, (_, i) => dk(Date.now() + i * 86400000)).map((d) => { const dt = new Date(d + 'T12:00:00'); return `<option value="${d}">${WEEK[dt.getDay()]}বার ${fmtDate(dt.getTime())}</option>`; }).join('');
  const tOpt = (sel) => Array.from({ length: 97 }, (_, i) => i * 15).map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${m === 1440 ? 'রাত ১২:০০' : hhmm(m)}</option>`).join('');
  v.innerHTML = `<div class="kpi-mini"><span>সামনের ক্লাস <b>${toBn(soon.length)}</b></span><span>চালু টিউশন <b>${toBn(tuition.length)}</b></span><span>নতুন রিকোয়েস্ট <b>${toBn(reqs.length)}</b></span><span>বিরতি <b>${toBn(runs.length)}</b></span></div>
    ${reqs.length ? `<div class="section-h"><h3>টিউশনের রিকোয়েস্ট</h3></div>${reqs.map((b) => card(b, `<button class="btn small ok" data-acc="${esc(b.id)}">${ic('check')} গ্রহণ</button><button class="btn small ghost" data-dec="${esc(b.id)}">ফিরিয়ে দিন</button>`)).join('')}` : ''}
    <div class="section-h"><h3>সামনের ক্লাস</h3></div>${soon.length ? soon.map((b) => card(b, `${b.meet ? `<a class="btn small" href="${esc(b.meet)}" target="_blank" rel="noopener">${ic('video')} শুরু</a>` : ''}<button class="btn small ghost" data-done="${esc(b.id)}">শেষ</button><button class="btn small ghost" data-cx="${esc(b.id)}">বাতিল</button>`)).join('') : '<div class="card muted">সামনে কোনো ক্লাস নেই।</div>'}
    ${tuition.length ? `<div class="section-h"><h3>চালু টিউশন</h3></div>${tuition.map((b) => card(b, `${b.meet ? `<a class="btn small" href="${esc(b.meet)}" target="_blank" rel="noopener">${ic('video')} লিংক</a>` : ''}<button class="btn small ghost" data-tend="${esc(b.id)}">শেষ করুন</button>`)).join('')}` : ''}
    <div class="card"><h3>${ic('coffee')} বিরতি নিন</h3><p class="muted small">যে দিন/সময়ে পড়াবেন না সেটা দিন — ছাত্ররা তখন বুক করতে পারবে না। আগে থেকে বুক করা ক্লাস থাকলে সেটা উপরে আলাদা করে বাতিল করুন।</p>
      <div class="form-row"><label class="field"><span>দিন</span><select id="bD" class="input">${dayOpts}</select></label>
        <label class="field"><span>শুরু</span><select id="bA" class="input">${tOpt(960)}</select></label><label class="field"><span>শেষ</span><select id="bB" class="input">${tOpt(1080)}</select></label></div>
      <div class="row-between"><label class="check"><input type="checkbox" id="bAll"> পুরো দিন ছুটি</label><button class="btn" id="bGo">${ic('plus')} বিরতি যোগ করুন</button></div>
      ${runs.length ? `<div class="spacer"></div>${runs.map((r) => { const dt = new Date(r.date + 'T12:00:00'); return `<div class="txrow"><span>${ic('coffee')} ${WEEK[dt.getDay()]}বার ${fmtDate(dt.getTime())} · ${r.a === 0 && r.b === 1440 ? 'পুরো দিন' : `${hhmm(r.a)} – ${r.b === 1440 ? 'রাত ১২:০০' : hhmm(r.b)}`}</span><button class="btn small ghost" data-bx="${r.date}_${r.a}_${r.b}">${ic('close')} সরান</button></div>`; }).join('')}` : ''}</div>
    ${past.length ? `<div class="section-h"><h3>আগের ক্লাস</h3></div><div class="card">${past.map((b) => `<div class="txrow"><span>${esc(b.sname)} · ${bookingLine(b)}</span><span class="chip ${BST[b.status === 'confirmed' ? 'done' : b.status][0]}">${BST[b.status === 'confirmed' ? 'done' : b.status][1]}</span></div>`).join('')}</div>` : ''}`;
  $('#bAll', v).onchange = (e) => { $('#bA', v).disabled = $('#bB', v).disabled = e.target.checked; };
  $('#bGo', v).onclick = once($('#bGo', v), async () => {
    const date = $('#bD', v).value;
    const all = $('#bAll', v).checked;
    const a = all ? 0 : +$('#bA', v).value, b = all ? 1440 : +$('#bB', v).value;
    if (b <= a) return toast('শেষ সময় শুরুর পরে হতে হবে', 'bad');
    const taken = new Set(locks.filter((l) => l.date === date).map((l) => l.min));
    const add = [];
    for (let m = a; m < b; m += 15) if (!taken.has(m)) add.push({ id: `${me}_${date}_${m}`, data: { tid: me, date, min: m, uid: me, brk: true } });
    const clash = soon.filter((x) => x.date === date && x.start < b && x.start + x.dur > a);
    try {
      if (add.length) await S().createWithLocks({ locks: add });
      toast(clash.length ? `বিরতি যোগ হয়েছে। এই সময়ে ${toBn(clash.length)}টি বুক করা ক্লাস আছে — দরকার হলে সেগুলো বাতিল করুন।` : 'বিরতি যোগ হয়েছে', clash.length ? 'bad' : 'ok');
    } catch (e) { toast(e.message, 'bad'); }
    renderMyClasses(v);
  });
  $$('[data-bx]', v).forEach((x) => x.onclick = once(x, async () => {
    const [date, a, b] = x.dataset.bx.split('_');
    for (let m = +a; m < +b; m += 15) await S().delOne('locks', `${me}_${date}_${m}`).catch(() => {});
    toast('বিরতি সরানো হয়েছে', 'ok'); renderMyClasses(v);
  }));
  const setStatus = async (bk, status, note) => { await S().setOne('bookings', bk.id, { status, ...(note != null ? { note } : {}) }); };
  const find = (id) => list.find((x) => x.id === id);
  $$('[data-acc]', v).forEach((b) => b.onclick = once(b, async () => { const bk = find(b.dataset.acc); await setStatus(bk, 'accepted'); notifyStudent(bk, 'টিউশন গ্রহণ করা হয়েছে', 'ক্লাসের লিংক "আমার লাইভ ক্লাস"-এ'); toast('গ্রহণ করা হয়েছে', 'ok'); renderMyClasses(v); }));
  $$('[data-dec]', v).forEach((b) => b.onclick = once(b, async () => { const bk = find(b.dataset.dec); const n = prompt('কারণ (ছাত্র দেখবে):', 'এই সময়ে সম্ভব নয়'); if (n === null) return; await setStatus(bk, 'declined', n); notifyStudent(bk, 'টিউশনের রিকোয়েস্ট গ্রহণ হয়নি', `${n} · টাকা ফেরত আসবে`); toast('ফিরিয়ে দেওয়া হয়েছে — অ্যাডমিন টাকা ফেরত দেবেন', 'ok'); renderMyClasses(v); }));
  $$('[data-done]', v).forEach((b) => b.onclick = once(b, async () => { await setStatus(find(b.dataset.done), 'done'); renderMyClasses(v); }));
  $$('[data-tend]', v).forEach((b) => b.onclick = once(b, async () => { const bk = find(b.dataset.tend); if (!(await confirmBox('এই টিউশন শেষ হিসেবে চিহ্নিত হবে (মাস পূর্ণ হয়েছে)। নিশ্চিত?', 'শেষ করুন'))) return; await setStatus(bk, 'done'); notifyStudent(bk, 'টিউশনের মাস শেষ', 'আবার চালাতে নতুন করে রিকোয়েস্ট পাঠাও'); renderMyClasses(v); }));
  $$('[data-cx]', v).forEach((b) => b.onclick = once(b, async () => {
    const bk = find(b.dataset.cx);
    const n = prompt('বাতিলের কারণ (ছাত্র দেখবে):', '');
    if (n === null) return;
    await setStatus(bk, 'cancelled', n);
    // free the time again
    for (let m = bk.start; m < bk.start + bk.dur; m += 15) await S().delOne('locks', `${bk.tid}_${bk.date}_${m}`).catch(() => {});
    notifyStudent(bk, 'শিক্ষক ক্লাস বাতিল করেছেন', `${n ? n + ' · ' : ''}টাকা ফেরত আসবে`);
    toast('বাতিল হয়েছে — অ্যাডমিন টাকা ফেরত দেবেন', 'ok');
    renderMyClasses(v);
  }));
}

// =================== a teacher's balance & withdrawals ===================
export async function renderMyEarnings(v) {
  v.innerHTML = '<div class="spinner"></div>';
  const me = C.user.uid;
  const [bookings, wds, cfg, prof] = await Promise.all([S().list('bookings', 'tid', me).catch(() => []), S().list('withdrawals', 'tid', me).catch(() => []), S().getAppSettings(), S().getOne('tutors', me).catch(() => null)]);
  const cut = cutOf(cfg);
  const m = tutorMoney(bookings, wds, cut);
  const share = (b) => Math.floor((b.price || 0) * (100 - cut) / 100);
  // last 6 months, by the class date
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const MN = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুলা', 'আগ', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
  const per = months.map((k) => m.earned.filter((b) => (b.date || '').slice(0, 7) === k).reduce((a, b) => a + share(b), 0));
  const top = Math.max(1, ...per);
  const last = JSON.parse(localStorage.getItem('orbit_wd_last') || '{}');
  v.innerHTML = `<div class="earn-hero"><div><span>তোলা যাবে</span><b>${fmtTk(m.available)}</b><small>মোট আয় ${fmtTk(m.net)} · তোলা হয়েছে ${fmtTk(m.paid)}${m.waiting ? ` · অপেক্ষায় ${fmtTk(m.waiting)}` : ''}</small></div>
      <button class="btn big gold" id="wdBtn" ${m.available < 100 ? 'disabled' : ''}>${ic('bank')} টাকা তুলুন</button></div>
    ${m.available < 100 ? `<p class="small muted" style="margin:-4px 4px 12px">কমপক্ষে ৳১০০ হলে তোলা যায়।</p>` : ''}
    <div class="kpi-mini"><span>শেষ হওয়া ক্লাস <b>${toBn(m.earned.length)}</b></span><span>সামনের ক্লাস থেকে আসবে <b>${fmtTk(m.upcoming)}</b></span><span>আপনার অংশ <b>${toBn(100 - cut)}%</b></span><span>প্রোফাইল <b>${prof && prof.active ? 'চালু' : 'বন্ধ'}</b></span></div>
    <div class="card"><h3>${ic('chart')} গত ৬ মাসের আয়</h3><div class="earn-bars">${months.map((k, i) => `<div class="eb" title="${fmtTk(per[i])}"><span class="ebv">${per[i] ? fmtTk(per[i]) : ''}</span><i style="height:${Math.round(per[i] / top * 100)}%"></i><span class="ebl">${MN[+k.slice(5) - 1]}</span></div>`).join('')}</div></div>
    <div class="card"><h3>${ic('list')} কোন ক্লাস থেকে কত</h3>${m.earned.length ? m.earned.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 50).map((b) => `<div class="txrow"><span>${esc(b.sname)} · ${bookingLine(b)}</span><span><b>${fmtTk(share(b))}</b><br><span class="small muted">${fmtTk(b.price)} − ${toBn(cut)}%</span></span></div>`).join('') : '<p class="muted">ক্লাস শেষ হলে এখানে আয় দেখাবে।</p>'}</div>
    <div class="card"><h3>${ic('bank')} টাকা তোলার ইতিহাস</h3>${wds.length ? wds.sort((a, b) => b.createdAt - a.createdAt).map((w) => `<div class="txrow"><span>${fmtTk(w.amount)} → ${esc(w.method)} ${esc(w.number)}<br><span class="small muted">${fmtDate(w.createdAt)}${w.trx ? ` · TrxID ${esc(w.trx)}` : ''}${w.note ? ` · ${esc(w.note)}` : ''}</span></span><span class="chip ${WST[w.status][0]}">${WST[w.status][1]}</span></div>`).join('') : '<p class="muted">এখনো টাকা তোলেননি।</p>'}</div>`;
  $('#wdBtn', v).onclick = () => {
    const md = modal(`<h2>${ic('bank')} টাকা তুলুন</h2><p class="muted">তোলা যাবে: <b>${fmtTk(m.available)}</b>। অ্যাডমিন চেক করে আপনার নম্বরে পাঠাবেন, তখন নোটিফিকেশন পাবেন।</p>
      <label class="field"><span>কত টাকা</span><input id="wA" type="number" min="100" max="${m.available}" value="${m.available}"></label>
      <div class="form-row"><label class="field"><span>মাধ্যম</span><select id="wM">${['বিকাশ', 'নগদ', 'রকেট'].map((x) => `<option ${last.method === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="field"><span>নম্বর</span><input id="wN" inputmode="tel" value="${esc(last.number || '')}" placeholder="01XXXXXXXXX"></label></div>
      <div class="row-end"><button class="btn" id="wGo">${ic('send')} রিকোয়েস্ট পাঠান</button></div>`);
    $('#wGo', md.el).onclick = once($('#wGo', md.el), async () => {
      const amount = Math.round(+$('#wA', md.el).value || 0);
      const number = $('#wN', md.el).value.replace(/[^\d]/g, '');
      const method = $('#wM', md.el).value;
      if (amount < 100 || amount > m.available) return toast(`৳১০০ থেকে ${fmtTk(m.available)} পর্যন্ত তোলা যায়`, 'bad');
      if (!/^01\d{9}$/.test(number)) return toast('সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)', 'bad');
      localStorage.setItem('orbit_wd_last', JSON.stringify({ method, number }));
      await S().setOne('withdrawals', S().newId('withdrawals'), { tid: me, tname: (prof && prof.name) || C.adminName(), amount, method, number, status: 'open', createdAt: Date.now() });
      toast('রিকোয়েস্ট পাঠানো হয়েছে', 'ok'); md.close(); renderMyEarnings(v);
    });
  };
}

// =================== a teacher's own dashboard ===================
const STAFF_TILES = [['tickets', 'ticket', 'টিকেট'], ['reports', 'alert', 'ভুলের রিপোর্ট'], ['students', 'users', 'ছাত্র'], ['chapters', 'layers', 'অধ্যায় ও আপলোড'], ['dupes', 'compare', 'মিল রিভিউ'], ['success', 'award', 'পরীক্ষার মিল'], ['courses', 'video', 'কোর্স'], ['shop', 'book', 'বই ও অর্ডার'], ['tutoring', 'users', 'লাইভ ক্লাস'], ['money', 'wallet', 'ওয়ালেট ও রিচার্জ'], ['campaigns', 'megaphone', 'ক্যাম্পেইন'], ['trash', 'trash', 'রিসাইকেল বিন']];
export async function renderTeacherDash(v) {
  const perms = C.perms || [];
  if (!perms.includes('tutor')) {
    // staff who do not teach live: a simple home with their own parts
    const hr = new Date().getHours();
    v.innerHTML = `<div class="t-hero"><div><span>${hr < 12 ? 'শুভ সকাল' : hr < 17 ? 'শুভ দুপুর' : 'শুভ সন্ধ্যা'},</span><h2>${esc(C.user.name || 'স্টাফ')}</h2><span class="small">আপনি যেসব অংশ সামলান:</span></div></div>
      <div class="t-quick big">${STAFF_TILES.filter(([k]) => perms.includes(k)).map(([k, icn, n]) => `<button data-go="${k}">${ic(icn)} ${n}</button>`).join('')}<button data-go="notifs">${ic('bell')} নোটিফিকেশন</button></div>`;
    $$('[data-go]', v).forEach((b) => b.onclick = () => C.goTab(b.dataset.go));
    return;
  }
  v.innerHTML = '<div class="spinner"></div>';
  const me = C.user.uid;
  const [t, bookings, wds, cfg, tickets] = await Promise.all([S().getOne('tutors', me).catch(() => null), S().list('bookings', 'tid', me).catch(() => []), S().list('withdrawals', 'tid', me).catch(() => []), S().getAppSettings(), S().allTickets().catch(() => [])]);
  const cut = cutOf(cfg);
  const m = tutorMoney(bookings, wds, cut);
  const now = new Date();
  const today = dk(Date.now());
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const share = (b) => Math.floor((b.price || 0) * (100 - cut) / 100);
  const month = today.slice(0, 7);
  const monthNet = m.earned.filter((b) => (b.date || '').slice(0, 7) === month).reduce((a, b) => a + share(b), 0);
  // what happens on a given day: one-time classes on that date + accepted tuition on that weekday
  const dayList = (d) => { const wd = new Date(d + 'T12:00:00').getDay();
    return [...bookings.filter((b) => b.type === 'session' && ['confirmed', 'done'].includes(b.status) && b.date === d).map((b) => ({ b, at: b.start })),
      ...bookings.filter((b) => b.type === 'tuition' && b.status === 'accepted' && (b.days || []).includes(wd)).map((b) => ({ b, at: b.time }))].sort((a, b) => a.at - b.at); };
  const todays = dayList(today);
  const upcoming = [];
  for (let k = 0; k < 8 && upcoming.length < 1; k++) { const d = dk(Date.now() + k * 86400000); for (const x of dayList(d)) if (x.b.status !== 'done' && (k > 0 || x.at + (x.b.dur || 60) > nowMin)) { upcoming.push({ ...x, d, k }); break; } }
  const next = upcoming[0];
  const week = Array.from({ length: 7 }, (_, k) => { const d = dk(Date.now() + k * 86400000); return { d, n: dayList(d).length }; });
  const wkMax = Math.max(1, ...week.map((x) => x.n));
  const reqs = bookings.filter((b) => b.status === 'pending');
  const students = new Set(bookings.filter((b) => !['declined', 'cancelled'].includes(b.status)).map((b) => b.uid)).size;
  const openTk = tickets.filter((x) => x.status === 'open' && (!x.assignedTo || x.assignedTo === me)).length;
  const checks = [['বিষয়', subjList(t || {}).length], ['দাম', t && (Object.keys(t.prices || {}).length || Object.keys(t.monthly || {}).length)], ['ফাঁকা সময়', t && Object.values(t.avail || {}).some((w) => w.length)], ['ক্লাসের লিংক', t && t.meet], ['ছবি', t && t.photo], ['পরিচয়', t && t.bio], ['চালু', t && t.active]];
  const done = checks.filter(([, ok]) => ok).length;
  const hr = now.getHours();
  const hello = hr < 12 ? 'শুভ সকাল' : hr < 17 ? 'শুভ দুপুর' : 'শুভ সন্ধ্যা';
  let countdown = '';
  if (next) { const mins = next.k * 1440 + next.at - nowMin; countdown = mins <= 0 ? 'এখন চলছে' : mins < 60 ? `${toBn(mins)} মিনিট পরে` : mins < 1440 ? `${toBn(Math.floor(mins / 60))} ঘণ্টা ${toBn(mins % 60)} মিনিট পরে` : `${toBn(next.k)} দিন পরে`; }
  const canJoin = next && next.k === 0 && next.at - nowMin <= 10;
  v.innerHTML = `<div class="t-hero"><div><span>${hello},</span><h2>${esc((t && t.name) || C.user.name || 'শিক্ষক')}</h2><span class="small">${WEEK[now.getDay()]}বার ${fmtDate(Date.now())} · ${t && t.active ? 'প্রোফাইল চালু — ছাত্ররা বুক করতে পারছে' : 'প্রোফাইল বন্ধ — ছাত্ররা আপনাকে দেখছে না'}</span></div>
      <div class="t-bal"><span>তোলা যাবে</span><b>${fmtTk(m.available)}</b><button class="btn small gold" data-go="myearn">${ic('bank')} আয় ও টাকা তোলা</button></div></div>
    ${done < checks.length ? `<div class="card t-setup"><div class="row-between"><b>${ic('sparkle')} প্রোফাইল ${toBn(Math.round(done / checks.length * 100))}% পুরো</b><button class="btn small" data-go="mytutor">ঠিক করুন</button></div>
      <div class="bar"><i style="width:${Math.round(done / checks.length * 100)}%"></i></div><div class="t-checks">${checks.map(([n, ok]) => `<span class="${ok ? 'ok' : ''}">${ic(ok ? 'check' : 'close')} ${n}</span>`).join('')}</div></div>` : ''}
    <div class="card t-next">${next ? `<div class="row-between"><div><span class="small muted">পরের ক্লাস · ${countdown}</span><h3 style="margin:2px 0">${esc(next.b.sname)}</h3><span class="small">${next.k ? `${WEEK[new Date(next.d + 'T12:00:00').getDay()]}বার · ` : 'আজ · '}${hhmm(next.at)} · ${durName(next.b.dur || 60)} · ${next.b.type === 'tuition' ? 'মাসিক টিউশন' : 'একবারের ক্লাস'}${next.b.sphone ? ` · ${esc(next.b.sphone)}` : ''}</span></div>
      ${(t && t.meet) || next.b.meet ? `<a class="btn ${canJoin ? '' : 'ghost'}" href="${esc(next.b.meet || t.meet)}" target="_blank" rel="noopener">${ic('video')} ${canJoin ? 'ক্লাস শুরু করুন' : 'লিংক'}</a>` : `<button class="btn ghost small" data-go="mytutor">লিংক দিন</button>`}</div>`
      : `<div class="row-between"><span class="muted">সামনের ৭ দিনে কোনো ক্লাস নেই।</span><button class="btn small ghost" data-go="mytutor">ফাঁকা সময় দিন</button></div>`}</div>
    <div class="t-kpis">
      <button data-go="myclasses"><b>${toBn(todays.length)}</b><span>আজকের ক্লাস</span></button>
      <button data-go="myclasses"><b>${toBn(week.reduce((a, x) => a + x.n, 0))}</b><span>৭ দিনে ক্লাস</span></button>
      <button data-go="myclasses" class="${reqs.length ? 'warn' : ''}"><b>${toBn(reqs.length)}</b><span>নতুন রিকোয়েস্ট</span></button>
      <button data-go="myearn"><b>${fmtTk(monthNet)}</b><span>এই মাসের আয়</span></button>
      <button data-go="myearn"><b>${fmtTk(m.upcoming)}</b><span>সামনে আসবে</span></button>
      <button data-go="tickets" class="${openTk ? 'warn' : ''}"><b>${toBn(openTk)}</b><span>খোলা টিকেট</span></button>
      <button data-go="myclasses"><b>${toBn(students)}</b><span>মোট ছাত্র</span></button>
      <button data-go="myclasses"><b>${toBn(m.earned.length)}</b><span>শেষ হওয়া ক্লাস</span></button></div>
    <div class="t-cols"><div class="card"><h3>${ic('clock')} আজকের সময়সূচি</h3>${todays.length ? `<div class="t-line">${todays.map(({ b, at }) => { const end = at + (b.dur || 60); const st = end <= nowMin ? 'past' : at <= nowMin ? 'now' : ''; return `<div class="t-slot ${st}"><b>${hhmm(at)}</b><span><b>${esc(b.sname)}</b><br><span class="small muted">${durName(b.dur || 60)} · ${b.type === 'tuition' ? 'টিউশন' : 'একবারের'}${st === 'now' ? ' · এখন চলছে' : ''}</span></span></div>`; }).join('')}</div>` : '<p class="muted">আজ কোনো ক্লাস নেই।</p>'}</div>
      <div class="card"><h3>${ic('calendar')} সামনের ৭ দিন</h3><div class="t-week">${week.map(({ d, n }) => { const dt = new Date(d + 'T12:00:00'); return `<div class="${d === today ? 'today' : ''}"><span class="small">${toBn(n)}</span><i style="height:${Math.max(4, Math.round(n / wkMax * 80))}px"></i><b>${WEEK[dt.getDay()]}</b><span class="small muted">${toBn(dt.getDate())}</span></div>`; }).join('')}</div></div></div>
    ${reqs.length ? `<div class="card" style="background:var(--warn-soft)"><div class="row-between"><b>${ic('alert')} ${toBn(reqs.length)}টি টিউশনের রিকোয়েস্ট উত্তরের অপেক্ষায়</b><button class="btn small" data-go="myclasses">দেখুন</button></div><p class="small muted" style="margin:6px 0 0">${reqs.slice(0, 3).map((b) => `${esc(b.sname)} — ${(b.days || []).map((i) => WEEK[i]).join(', ')} ${hhmm(b.time)}`).join(' · ')}</p></div>` : ''}
    <div class="t-quick"><button data-go="myclasses">${ic('calendar')} আমার ক্লাস</button><button data-go="myclasses">${ic('coffee')} বিরতি নিন</button><button data-go="mytutor">${ic('user')} প্রোফাইল ও দাম</button><button data-go="myearn">${ic('wallet')} আয়</button><button data-go="notifs">${ic('bell')} নোটিফিকেশন</button><button data-go="tickets">${ic('ticket')} টিকেট</button></div>`;
  $$('[data-go]', v).forEach((b) => b.onclick = () => C.goTab(b.dataset.go));
}
