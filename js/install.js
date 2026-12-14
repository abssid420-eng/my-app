// "অ্যাপ ডাউনলোড": the site installs on the phone straight from the browser (no Play Store). It gets
// its own icon, opens full screen, works on a weak connection and updates by itself.
import { $, toast, once, toBn } from './ui.js';

export function renderInstall(X) {
  X.setTop('অ্যাপ ডাউনলোড', true);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const inApp = /FBAN|FBAV|Instagram|Messenger/i.test(navigator.userAgent); // Facebook's own browser cannot install
  const draw = () => {
    const el = $('#instBox');
    if (!el) return;
    el.innerHTML = standalone ? '<p class="ok-text"><b>অ্যাপ ইনস্টল করা আছে — তুমি এখন অ্যাপেই আছ।</b></p>'
      : X.evt ? '<button class="btn big block cta" id="instGo">ফোনে ইনস্টল করো</button><p class="small muted">কয়েক সেকেন্ডের কাজ · জায়গা নেয় খুব অল্প</p>'
        : inApp ? '<p><b>Facebook-এর ভেতর থেকে ইনস্টল হয় না।</b><br><span class="small muted">উপরের ⋮ চেপে "Open in browser" (Chrome) দিয়ে খোলো, তারপর আবার এই পাতায় আসো।</span></p>'
          : `<p class="small muted">${ios ? 'iPhone-এ নিচের ধাপগুলো অনুসরণ করো।' : 'বোতাম না এলে নিচের ধাপগুলো অনুসরণ করো (অথবা অ্যাপ আগেই ইনস্টল করা আছে)।'}</p>`;
    if ($('#instGo')) $('#instGo').onclick = once($('#instGo'), async () => { const e = X.evt; if (!e) return; e.prompt(); const r = await e.userChoice; X.used(); if (r.outcome === 'accepted') toast('ইনস্টল হচ্ছে — হোম স্ক্রিনে আইকন দেখো', 'ok'); draw(); });
  };
  const steps = (title, list) => `<div class="card inst-steps"><h3>${title}</h3><ol>${list.map((x) => `<li>${x}</li>`).join('')}</ol></div>`;
  const android = steps('Android ফোনে', ['<b>Chrome</b> দিয়ে এই সাইট খোলো', 'উপরে ডানে <b>⋮</b> মেনু চাপো', '<b>"Install app"</b> অথবা <b>"Add to Home screen"</b> চাপো', '<b>Install</b> — হোম স্ক্রিনে Orbit Academy আইকন চলে আসবে']);
  const apple = steps('iPhone-এ', ['<b>Safari</b> দিয়ে এই সাইট খোলো', 'নিচের <b>Share</b> বোতাম (উপরমুখী তীর) চাপো', '<b>"Add to Home Screen"</b> বাছো', '<b>Add</b> চাপো']);
  const st = X.settings || {}; const g = st.appGift ?? 200; const m = st.appMatch ?? 200; const min = st.appMatchMin ?? 200;
  const gift = g > 0 ? `<div class="card inst-steps"><h3>${toBn(g)} টাকা নিশ্চিত উপহার</h3><ol><li>ইনস্টল করা অ্যাপ খুলে লগইন করো — ওয়ালেটে ৳${toBn(g)} যোগ হবে।</li>${m > 0 ? `<li>এরপর ৳${toBn(min)} রিচার্জ করলে আরও ৳${toBn(m)} পাবে।</li>` : ''}</ol><p class="small muted">উপহারের টাকা শুধু কোর্স ও প্ল্যানে খরচ করা যায়, বই কেনা যায় না। প্রতি অ্যাকাউন্টে একবার।</p></div>` : '';
  X.root.innerHTML = `<div class="card inst-card"><img src="icons/icon-192.png" alt=""><h2>Orbit Academy অ্যাপ</h2><p class="muted">Play Store ছাড়াই, সরাসরি এই সাইট থেকে। নিজে থেকে আপডেট হয়।</p><div id="instBox"></div></div>${gift}${ios ? apple + android : android + apple}`;
  draw();
  const again = () => { if (!$('#instBox')) return window.removeEventListener('orbit-install', again); return draw(); };
  window.addEventListener('orbit-install', again);
}
