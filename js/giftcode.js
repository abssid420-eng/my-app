// Gift code printed inside every book (a card or a sticker with a code and a QR).
// The book can be bought cash on delivery, so nothing is given when an order is placed: the student
// gets the gift only after the book is in hand and the code is typed (or the QR scanned).
// bookcodes/{CODE} = { r: 'plan' | 'money', days, amount, batch, used, by, usedAt }
import { $, esc, toBn, toast, fmtDate, ic, once } from './ui.js';

export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const showCode = (c) => cleanCode(c).replace(/^(..)(....)(....)$/, '$1-$2-$3');
// what the homepage, shop and book pages promise (the admin writes it; default: one free month)
// what the site promises with a book: the owner's own words, else the automatic days (perks.js)
export const giftText = (st) => (st || {}).giftText || 'বইয়ের সাথে অ্যাপ সাবস্ক্রিপশন ফ্রি — অ্যাকাউন্ট থাকলে বই পৌঁছালে নিজে থেকে যোগ হয়, নতুন হলে বইয়ের কোড বসাও';
export const giftWhat = (d) => (d.r === 'course' ? `“${d.course || 'কোর্স'}” কোর্স ফ্রি` : d.r === 'money' ? `৳${toBn(d.amount)} ওয়ালেটে` : `${toBn(d.days)} দিন সব অধ্যায় ফ্রি`);

// the redeem box: on the gift page and in the wallet
export function codeBox(el, X, code = '') {
  if (!el) return;
  el.innerHTML = `<div class="card gift-box"><div class="gift-ico">🎁</div><h3>বইয়ের গিফট কোড</h3>
    <p class="small muted">Orbit Academy-র বইয়ের ভেতরের কার্ডে একটা কোড আছে। এখানে লেখো — উপহার সাথে সাথে তোমার অ্যাকাউন্টে যোগ হবে।</p>
    <div class="gift-in"><input class="input" id="gcIn" maxlength="16" autocomplete="off" spellcheck="false" placeholder="OB-XXXX-XXXX" value="${esc(showCode(code))}"><button class="btn" id="gcGo">${ic('check')} ব্যবহার করো</button></div>
    <div id="gcOut"></div></div>`;
  const inp = $('#gcIn', el);
  inp.oninput = () => { const c = cleanCode(inp.value).slice(0, 10); const v = showCode(c); if (c.length === 10 && inp.value !== v) inp.value = v; };
  $('#gcGo', el).onclick = once($('#gcGo', el), async () => {
    const c = cleanCode(inp.value);
    if (c.length < 6) return toast('কোডটি পুরো লেখো', 'bad');
    try {
      const r = await X.S.redeemCode(X.user.uid, c);
      const d = r.gift;
      $('#gcOut', el).innerHTML = `<div class="gift-ok"><b>অভিনন্দন! ${esc(giftWhat(d))}</b><span>${d.r === 'course' ? `কোর্সটি খুলে গেছে। <a href="#/course/${esc(d.cid)}">ক্লাস শুরু করো →</a>` : d.r === 'money' ? `গিফট বোনাস ৳${toBn(r.w.bonus || 0)} — প্ল্যান বা কোর্সে খরচ করো (বই কেনা যায় না)।` : `${fmtDate(r.w.planUntil)} পর্যন্ত সব বিষয়ের MCQ প্র্যাকটিস, মডেল টেস্ট আর পুরো বইয়ের পরীক্ষা খোলা।`}</span>
        <div class="row"><a class="btn small" href="#/">প্র্যাকটিস শুরু করো</a><a class="btn small ghost" href="#/wallet">ওয়ালেট দেখো</a></div></div>`;
      inp.value = ''; inp.disabled = true;
      import('./celebrate.js').then((m) => m.celebrate({ level: 'pass', name: 'উপহার পেয়েছ!', sub: giftWhat(d) })).catch(() => {});
      import('./analytics.js').then((m) => m.hit('gift', { always: true })).catch(() => {});
      if (X.after) X.after();
    } catch (e) { toast(e.message, 'bad'); }
  });
}

// #/gift or #/gift/CODE (the QR on the card opens this; a visitor signs in first)
export function renderGift(code, X) {
  X.setTop('বইয়ের গিফট কোড', true);
  X.root.innerHTML = `<div class="gift-page"><div class="hero gift-hero"><h1>তোমার বইয়ের উপহার</h1><p class="sub">${esc(giftText(X.settings))}</p></div><div id="gcSlot"></div>
    <div class="card small muted"><b>কোড কোথায়?</b> বইয়ের ভেতরের প্রথম পাতায়/কার্ডে "গিফট কোড" লেখা ঘরে। প্রতিটা কোড একবারই ব্যবহার করা যায়। কোড না পেলে বা কাজ না করলে টিকেট দাও।</div></div>`;
  codeBox($('#gcSlot'), X, code || '');
}
