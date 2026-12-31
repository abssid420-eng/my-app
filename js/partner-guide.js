// Six short lessons for a new partner (#/partner/guide, open to everyone; also inside the dashboard, where the
// last button marks the step as finished). The sums use the real rule: 8% of the price of the products.
import { $, $$, ic, toBn } from './ui.js';
import { isEn } from './i18n.js';

const L = (bn, en) => (isEn() ? en : bn);
const N = (n) => (isEn() ? String(n) : toBn(n));
const list = (cls, l) => `<ul class="${cls}">${l.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const flow = (l) => `<ol class="pg-flow">${l.map(([i, t, s]) => `<li>${ic(i)}<span><b>${t}</b><small>${s}</small></span></li>`).join('')}</ol>`;

const LESSONS = (p, ad) => [
  [L('আয় হয় কীভাবে', 'How you earn'), `${flow([
    ['share', L('আপনি শেয়ার করেন', 'You share'), L('নিজের প্রোমো কোড বা লিংক', 'your promo code or link')],
    ['cart', L('শিক্ষার্থী অর্ডার করে', 'A student orders'), L('বই বা কোর্স', 'books or a course')],
    ['truck', L('বই পৌঁছায়', 'The books arrive'), L('কোর্সে টাকা জমা হলেই', 'a course counts once it is paid')],
    ['wallet', L('কমিশন যোগ হয়', 'You are paid'), L('আপনার ড্যাশবোর্ডে', 'on your dashboard')]])}
    <div class="pg-sum"><p><span>${L('৪টি বইয়ের পুরো সেট', 'Full set of 4 books')}</span><b>৳${N('2,499')}</b></p><p><span>${L(`আপনার ${N(p)}%`, `Your ${p}%`)}</span><b>৳${N(Math.floor(2499 * p / 100))}</b></p></div>
    <p>${L('ডেলিভারি চার্জের ওপর কমিশন নেই। কোডে ছাড় থাকলে ছাড়ের পরের দামে হিসাব হয়।', 'The delivery charge does not count. If your code gives a discount, the price after it counts.')}</p>`],
  [L('কোড আর লিংক', 'Code and link'), `<p>${L('দুটোর যেকোনো একটা দিয়েই বিক্রি আপনার নামে আসে।', 'Either one puts the sale in your name.')}</p>
    <div class="pg-two"><div><h4>${ic('ticket')} ${L('প্রোমো কোড', 'Promo code')}</h4><p>${L('ভিডিওতে মুখে বলুন, পর্দায় লিখে দেখান। শিক্ষার্থী অর্ডারের সময় লিখে Apply চাপে।', 'Say it and show it on screen. The student types it on the order and taps Apply.')}</p></div>
    <div><h4>${ic('share')} ${L('লিংক', 'Link')}</h4><p>${L('কমেন্ট বা বর্ণনায় দিন। ঢুকে ৭ দিনের মধ্যে একই ফোন ও ব্রাউজার থেকে অর্ডার করলে কোড ছাড়াও আপনার।', 'Put it in a comment or description. An order within 7 days from the same phone and browser is yours, even without the code.')}</p></div></div>
    <p class="pg-key"><b>${L('সবসময় দুটোই দিন।', 'Always give both.')}</b> ${L('কেউ Facebook-এ লিংক খুলে পরে Chrome থেকে অর্ডার করলে লিংক ধরা যায় না, কিন্তু কোড দিলে বিক্রি আপনারই। একজনের লিংকে ঢুকে আরেকজনের কোড দিলে কোড যার, কমিশন তার।', 'If someone opens the link in Facebook and later orders from Chrome, the link is lost, but the code still counts. If a buyer uses one partner’s link and another’s code, the code wins.')}</p>`],
  [L('লিংক কোথায় দেবেন', 'Where to put the link'), `${list('pg-where', [
    `<b>Facebook</b> ${L('প্রথম কমেন্টে লিংক দিয়ে কমেন্টটা পিন করুন। রিলের বর্ণনায় কোডটাও লিখুন।', 'Put the link in the first comment and pin it. Write the code in the reel’s caption too.')}`,
    `<b>YouTube</b> ${L('বর্ণনার প্রথম দুই লাইনে লিংক, আর পিন করা কমেন্টে আবার।', 'In the first two lines of the description, and again in a pinned comment.')}`,
    `<b>TikTok / Instagram</b> ${L('প্রোফাইলের বায়োতে লিংক, ভিডিওতে কোড।', 'The link in your bio, the code in the video.')}`,
    `<b>WhatsApp / Telegram</b> ${L('গ্রুপে "লেখাসহ কপি" বোতামের মেসেজটা দিন।', 'Send the message from the “Copy with text” button.')}`])}
    <p class="pg-key">${L('ড্যাশবোর্ডের "ভিডিও" ট্যাবে প্রতি ভিডিওর আলাদা লিংক আছে। সেটা দিলে কোন ভিডিও থেকে কত বিক্রি হলো, জানতে পারবেন।', 'Each video has its own link in the “Videos” tab. Use it to see which video sells.')}</p>`],
  [L('ভালো ভিডিও', 'A good video'), `${flow([
    ['alert', L('প্রথম ৩ সেকেন্ডে সমস্যা', 'The problem in 3 seconds'), L('"উচ্চতর গণিতে কয়টা বই কিনেছ?"', '“How many Higher Math books did you buy?”')],
    ['book', L('বই হাতে নিয়ে দেখান', 'Show the book in your hands'), L('সূচিপত্র, একটা অনুশীলনী, একটা সমাধান', 'the contents, an exercise, a solution')],
    ['chat', L('নিজের মতামত', 'Your own opinion'), L('কার কাজে লাগবে, কেন', 'who it helps, and why')],
    ['ticket', L('শেষে কোড', 'The code at the end'), L('মুখে বলুন, পর্দায়ও রাখুন', 'say it and keep it on screen')]])}
    <p>${L('"ভিডিও" ট্যাবে বইয়ের ছবি আর ৩টা নমুনা স্ক্রিপ্ট আছে।', 'Pictures of the books and 3 sample scripts are in the “Videos” tab.')}</p>`],
  [L('টাকা কখন, কীভাবে', 'When and how you are paid'), `${flow([
    ['cart', L('অর্ডার এলো', 'An order comes'), L('তালিকায় সাথে সাথে দেখা যায়, আয়ে এখনো নয়', 'listed at once, not income yet')],
    ['truck', L('বই পৌঁছাল', 'Delivered'), L('কমিশন আয়ে যোগ হলো; অগ্রিম নিয়ে থাকলে আগে সেটা সমন্বয় হয়', 'added to your income; an advance is settled first')],
    ['send', L('"টাকা তুলুন" চাপুন', 'Tap “Withdraw”'), L('কমপক্ষে ৳৫০০ হলে', 'from ৳500')],
    ['checkCircle', L('৩ কর্মদিবসের মধ্যে টাকা', 'Money in 3 working days'), L('TrxID ড্যাশবোর্ডেই পাবেন', 'the TrxID is on your dashboard')]])}
    <p class="pg-key">${L(`Orbit নিজের পেজ থেকে আপনার ভিডিও দিয়ে বিজ্ঞাপন চালালে, সেই বিজ্ঞাপনের অর্ডারে কমিশন ${N(ad)}%। তালিকায় সেগুলো আলাদা করে লেখা থাকে।`, `When Orbit runs an ad with your video from its own page, orders from that ad earn ${ad}%. They are marked in your list.`)}</p>`],
  [L('যা করবেন, যা করবেন না', 'Do and don’t'), `<div class="pg-two"><div class="yes"><h4>${ic('checkCircle')} ${L('করবেন', 'Do')}</h4>${list('', [L('ভিডিওটা পার্টনারশিপ, তা জানান', 'Say it is a partnership'), L('বই নিয়ে সত্যি কথা বলুন', 'Say what is true about the books'), L('প্রশ্নের উত্তর কমেন্টে দিন', 'Answer questions in the comments')])}</div>
    <div class="no"><h4>${ic('xCircle')} ${L('করবেন না', 'Don’t')}</h4>${list('', [L('নম্বর বা চান্সের নিশ্চয়তা দেওয়া', 'Promise marks or admission'), L('নিজের কোড দিয়ে বা ভুয়া নামে অর্ডার করা', 'Order with your own code or fake names'), L('PIN বা OTP কাউকে দেওয়া', 'Give anyone a PIN or OTP')])}</div></div>
    <p>${L('নিজের বা ভুয়া অর্ডারে কমিশন নেই। নিজে বই কিনতে চাইলে হোমের "কম দামে বই কিনুন" দিয়ে নিন। কোনো হিসাব না মিললে WhatsApp-এ জানান।', 'Your own or fake orders earn nothing. To buy books yourself, use “Buy books for less” on the home tab. If a sum looks wrong, tell us on WhatsApp.')}</p>`],
];

// onDone: inside a partner's dashboard, called by the last button; done = finished before
export function drawGuide(el, { view, pct = 8, adPct = 1, onDone, onBack, done = false }) {
  const all = LESSONS(pct, adPct);
  const draw = () => {
    const i = Math.min(view.gi || 0, all.length - 1); const last = i === all.length - 1; const [t, h] = all[i];
    el.innerHTML = `<section class="card pt-guide"><div class="pt-h"><small>${L(`পাঠ ${N(i + 1)}/${N(all.length)}`, `Lesson ${i + 1} of ${all.length}`)}</small><button type="button" class="pt-link" data-gx>${L('বন্ধ করুন', 'Close')}</button></div>
      <div class="pg-dots">${all.map((x, k) => `<button type="button" data-gi="${k}" aria-label="${x[0]}" ${k === i ? 'aria-current="step"' : ''} class="${k <= i ? 'on' : ''}"></button>`).join('')}</div>
      <h2>${t}</h2><div class="pg-body">${h}</div>
      <div class="pg-go">${i ? `<button type="button" class="pt-b soft" data-gi="${i - 1}">${L('আগের পাঠ', 'Back')}</button>` : ''}${last ? `<button type="button" class="pt-b navy" id="pgEnd">${done || !onDone ? L('শেষ', 'Finish') : L('বুঝেছি, শেষ করলাম', 'I understand, finish')}</button>` : `<button type="button" class="pt-b navy" data-gi="${i + 1}">${L('পরের পাঠ', 'Next')}: ${all[i + 1][0]}</button>`}</div></section>`;
    $$('[data-gi]', el).forEach((x) => { x.onclick = () => { view.gi = Number(x.dataset.gi); draw(); if (el.getBoundingClientRect().top < 0) window.scrollTo(0, 0); }; });
    $('[data-gx]', el).onclick = onBack;
    if (last) $('#pgEnd', el).onclick = async (e) => { e.target.disabled = true; if (onDone && !done) { if (await onDone()) return; e.target.disabled = false; } else onBack(); };
  };
  draw();
}
