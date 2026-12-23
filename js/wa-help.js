// Floating WhatsApp help: on the home page and the pages where people decide (courses, books, wallet,
// admission). Never on practice, exams or games. It suggests messages that fit the page: on a book,
// questions about that book; on a course, about that course; on the wallet, about payments.
// (Class names start with "wh-": never "ad-", ad blockers hide those.)
import { ORG } from './config.js';

const DAY = 86400000;
// pages where the button shows (first part of the hash); everything else is study, so no button
const SHOW = new Set(['', 'courses', 'course', 'cl', 'shop', 'book', 'lp', 'cart', 'orders', 'admission', 'wallet', 'app', 'plan', 'rules', 'page', 'learn', 'free', 'counsel', 'tutors']);
const pageOf = () => (location.hash.replace(/^#\/?/, '').split('/')[0] || '');
// a course's lesson room is study too
const isStudy = () => /^#\/course\/[^/]+\/./.test(location.hash) && !/^#\/course\/[^/]+\/?$/.test(location.hash);
// the item's own name: the page's main heading, else the tab title
const title = () => { const h = document.querySelector('#root h1, #root .bk-title, #root .cp-title, #root h2'); const t = (h && h.textContent.trim()) || (document.title || '').replace(/\s*[—|-]\s*Orbit Academy.*$/, '').trim(); return t.length > 60 ? `${t.slice(0, 57)}…` : t; };

function context() {
  const p = pageOf(); const t = title(); const logged = document.body.classList.contains('has-bnav');
  const q = (s) => `«${s}»`;
  if (p === 'book' || p === 'lp') return { hint: 'এটা নিয়ে প্রশ্ন?', list: [`${t ? q(t) + ' ' : ''}অর্ডার করতে চাই`, 'ডেলিভারি কত দিনে আসবে, চার্জ কত?', 'ক্যাশ অন ডেলিভারি করা যাবে?', 'ভেতরের কয়েকটা পাতা বা ছবি দেখতে চাই'] };
  if (p === 'cart' || p === 'orders') return { hint: 'অর্ডার নিয়ে প্রশ্ন?', list: ['আমার অর্ডার কোথায় আছে জানতে চাই', 'অর্ডার করতে সমস্যা হচ্ছে', 'ডেলিভারি ঠিকানা বদলাতে চাই', 'অর্ডার বাতিল করতে চাই'] };
  if (p === 'counsel' || p === 'tutors') return { hint: 'শিক্ষক বা পরামর্শ নিয়ে জানতে চাও?', list: ['আমার জন্য কোন শিক্ষক ভালো হবে?', 'ক্লাসের সময় আর দাম জানতে চাই', 'বুকিং করতে সমস্যা হচ্ছে'] };
  if (p === 'shop') return { hint: 'কোন বই নেবে, বুঝতে পারছ না?', list: ['আমার জন্য কোন বইটা ভালো হবে?', 'ডেলিভারি চার্জ আর সময় কত?', 'আমার অর্ডার কোথায় আছে জানতে চাই', 'একসাথে কয়েকটা বই নিলে ছাড় আছে?'] };
  if (p === 'course' || p === 'cl') return { hint: 'কোর্সটা নিয়ে জানতে চাও?', list: [`${t ? q(t) + ' ' : ''}কোর্সে কী কী আছে?`, 'কোর্স কিনতে চাই — পেমেন্ট কিভাবে করব?', 'ক্লাস কখন হয়, রেকর্ড পাওয়া যাবে?', 'কোনো ছাড় বা কুপন আছে?'] };
  if (p === 'courses' || p === 'learn') return { hint: 'কোন কোর্স নেবে?', list: ['আমার জন্য কোন কোর্সটা ভালো হবে?', 'লাইভ ক্লাস আছে কি?', 'কোর্সের দাম আর পেমেন্টের নিয়ম জানতে চাই', 'ফ্রি ক্লাস দেখতে চাই'] };
  if (p === 'wallet' || p === 'plan') return { hint: 'পেমেন্টে সমস্যা?', list: ['রিচার্জ করেছি কিন্তু টাকা আসেনি', 'প্ল্যান কিনতে সমস্যা হচ্ছে', 'কোন প্ল্যান নিলে ভালো হবে?', 'টাকা ফেরত চাই'] };
  if (p === 'admission') return { hint: 'ভর্তি নিয়ে প্রশ্ন?', list: [`${t && t !== 'ভর্তি প্রস্তুতি' ? q(t) + ' ' : ''}ভর্তি প্রস্তুতি নিয়ে জানতে চাই`, 'আমার GPA দিয়ে কোথায় আবেদন করতে পারব?', 'ইউনিটের কোর্স কবে আসবে?', 'আবেদন করতে সমস্যা হচ্ছে'] };
  if (p === 'app') return { hint: 'অ্যাপ ইনস্টলে সমস্যা?', list: ['অ্যাপ ইনস্টল করতে পারছি না', 'অ্যাপের ২০০ টাকা গিফট পাইনি', 'আইফোনে কিভাবে চালাব?'] };
  if (logged) return { hint: 'কোনো সমস্যা? জিজ্ঞেস করো', list: ['পেমেন্টে সমস্যা হচ্ছে', 'অধ্যায় খুলছে না', 'প্ল্যান নিতে চাই, কোনটা ভালো?', 'অন্য একটা বিষয়ে জানতে চাই'] };
  return { hint: 'কিছু জানতে চাও?', list: ['কিভাবে শুরু করব?', 'ফ্রি কী কী পাওয়া যায়?', 'সাবস্ক্রিপশনের দাম কত?', 'কোর্স আর বই সম্পর্কে জানতে চাই'] };
}

// which page the message came from, kept short: a book or a course gets its short link (it also shows
// a preview card in WhatsApp); other pages just their name. WhatsApp always shows the whole text to the
// sender before sending: nothing in a wa.me message can be hidden from them.
const NAMES = { '': 'হোম', courses: 'কোর্স', learn: 'শিখো', shop: 'বইয়ের দোকান', cart: 'কার্ট', orders: 'অর্ডার', wallet: 'ওয়ালেট', plan: 'প্ল্যান', admission: 'ভর্তি প্রস্তুতি', app: 'অ্যাপ', rules: 'নিয়মকানুন', page: 'তথ্য', free: 'ফ্রি টেস্ট', counsel: 'পরামর্শ', tutors: 'শিক্ষক' };
function from() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const site = 'https://orbitacademyonline.com';
  if ((parts[0] === 'book' || parts[0] === 'lp') && parts[1]) return `\n${site}/b/${parts[1]}`;
  if ((parts[0] === 'course' || parts[0] === 'cl') && parts[1]) return `\n${site}/c/${parts[1]}`;
  return NAMES[parts[0]] != null ? ` (${NAMES[parts[0]]} থেকে)` : '';
}
// counted in the day's visit counters (stats/{day}); the admin sees them in বিক্রির বিশ্লেষণ
const count = (keys, always = false) => import('./analytics.js').then((a) => a.hit(keys, { always })).catch(() => {});
const pkey = () => pageOf() || 'home';
const send = (msg) => {
  count(['wa_send', `wa_s_${pkey()}`], true);
  const n = String(ORG.whatsapp || '01940397703').replace(/\D/g, '');
  const text = `আসসালামু আলাইকুম, ${msg}${from()}`;
  window.open(`https://wa.me/${n.startsWith('88') ? n : '88' + n}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
};

const ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3Zm0 23.6a10.6 10.6 0 0 1-5.4-1.5l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6Zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7.1a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5.9-1.7a.6.6 0 0 0 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.7 3.7 0 0 0-1.1 2.7 6.4 6.4 0 0 0 1.3 3.4 14.6 14.6 0 0 0 5.6 5c2.1.9 2.9 1 4 .8a3.4 3.4 0 0 0 2.2-1.6 2.8 2.8 0 0 0 .2-1.6c-.1-.2-.3-.3-.6-.4Z"/></svg>';

let box = null; let tipTimer = 0;
function build() {
  box = document.createElement('div');
  box.className = 'wh-wrap';
  box.innerHTML = `<div class="wh-panel" role="dialog" aria-label="WhatsApp-এ জিজ্ঞেস করো" hidden>
      <div class="wh-head"><span class="wh-av">${ICON}</span><span class="wh-ht"><b>Orbit Academy</b><small><i></i> সাধারণত কয়েক মিনিটে উত্তর দিই</small></span><button type="button" class="wh-x" aria-label="বন্ধ">✕</button></div>
      <div class="wh-body"><div class="wh-msg">আসসালামু আলাইকুম! 👋 কী জানতে চাও? নিচের যেকোনোটায় চাপ দিলে WhatsApp-এ মেসেজ তৈরি হয়ে যাবে।</div><div class="wh-sugs"></div></div>
      <form class="wh-form"><input class="wh-in" maxlength="300" placeholder="নিজের প্রশ্ন লেখো…" aria-label="নিজের প্রশ্ন"><button class="wh-send" aria-label="WhatsApp-এ পাঠাও">${ICON}</button></form>
    </div>
    <div class="wh-tip" hidden><span></span><button type="button" class="wh-tipx" aria-label="বন্ধ">✕</button></div>
    <span class="wh-fab"><button type="button" class="wh-btn" aria-label="WhatsApp-এ জিজ্ঞেস করো">${ICON}</button><button type="button" class="wh-off" aria-label="বোতামটা লুকাও" title="লুকাও">✕</button></span>`;
  document.body.appendChild(box);
  const panel = box.querySelector('.wh-panel'); const tip = box.querySelector('.wh-tip');
  const open = (on) => { panel.hidden = !on; box.classList.toggle('open', on); if (on) { tip.hidden = true; fill(); count(['wa_open', `wa_o_${pkey()}`]); } };
  box.querySelector('.wh-btn').onclick = () => open(panel.hidden);
  box.querySelector('.wh-x').onclick = () => open(false);
  box.querySelector('.wh-off').onclick = () => { count('wa_off'); localStorage.setItem('whOff', String(Date.now())); open(false); update(); };
  tip.querySelector('span').onclick = () => open(true);
  box.querySelector('.wh-tipx').onclick = () => { tip.hidden = true; localStorage.setItem('whTipOff', String(Date.now())); };
  box.querySelector('.wh-form').onsubmit = (e) => { e.preventDefault(); const v = box.querySelector('.wh-in').value.trim(); if (v) { send(v); box.querySelector('.wh-in').value = ''; } };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
}
function fill() {
  const c = context();
  box.querySelector('.wh-sugs').innerHTML = c.list.map((m) => `<button type="button" class="wh-sug">${m.replace(/</g, '&lt;')}</button>`).join('');
  box.querySelectorAll('.wh-sug').forEach((b) => b.onclick = () => send(b.textContent));
}
// after a few seconds on a page, a short line that fits it (at most once a day once closed)
function hint() {
  clearTimeout(tipTimer);
  const tip = box.querySelector('.wh-tip');
  tip.hidden = true;
  if (Date.now() - Number(localStorage.getItem('whTipOff') || 0) < DAY) return;
  tipTimer = setTimeout(() => { if (box.hidden || !box.querySelector('.wh-panel').hidden) return; tip.querySelector('span').textContent = context().hint; tip.hidden = false; }, 6000);
}
function update() {
  if (!box) build();
  const off = Date.now() - Number(localStorage.getItem('whOff') || 0) < 7 * DAY; // closed with the x: hidden for a week
  const on = SHOW.has(pageOf()) && !isStudy() && !off;
  box.hidden = !on;
  box.classList.toggle('with-nav', document.body.classList.contains('has-bnav'));
  if (!on) { box.querySelector('.wh-panel').hidden = true; box.classList.remove('open'); clearTimeout(tipTimer); return; }
  if (!box.querySelector('.wh-panel').hidden) fill();
  hint();
}

export function initWaHelp() {
  update();
  window.addEventListener('hashchange', () => setTimeout(update, 300));
  // the bottom bar appears after sign-in: keep the button above it
  new MutationObserver(() => { if (box) box.classList.toggle('with-nav', document.body.classList.contains('has-bnav')); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
