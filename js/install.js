// "অ্যাপ ডাউনলোড": the site installs on the phone straight from the browser (no Play Store). The
// button is always there. Where the browser allows it, one tap installs; where it does not (iPhone,
// Facebook's browser, some Android phones) the tap shows the two taps needed on that very phone.
import { $, toast, modal, ic, once, toBn } from './ui.js';

const ua = () => navigator.userAgent;
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
const isIos = () => /iphone|ipad|ipod/i.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1);
const isAndroid = () => /android/i.test(ua());
const inApp = () => /FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\//i.test(ua()); // these browsers cannot install

const share = '<svg class="inst-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function how(steps, extra = '') {
  modal(`<h2>আর ২টা চাপ বাকি</h2><ol class="inst-how">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>${extra}`);
}

export async function installNow() {
  if (!window.__install && isAndroid() && !inApp()) {
    // the browser's offer can arrive a moment late
    await new Promise((res) => { const done = () => { window.removeEventListener('orbit-install', done); res(); }; window.addEventListener('orbit-install', done); setTimeout(done, 1500); });
  }
  const e = window.__install;
  if (e) {
    window.__install = null;
    e.prompt();
    const r = await e.userChoice.catch(() => ({}));
    if (r.outcome === 'accepted') toast('ইনস্টল হচ্ছে — হোম স্ক্রিনে আইকন দেখো', 'ok');
    else window.__install = e;
    return;
  }
  if (inApp() && isAndroid()) {
    // open the same page in Chrome, where it can be installed
    location.href = `intent://${location.host}${location.pathname}?go=app#Intent;scheme=https;package=com.android.chrome;end`;
    setTimeout(() => how(['উপরে ডানে <b>⋮</b> চাপো', '<b>Open in Chrome</b> (বা Open in browser) চাপো, তারপর আবার ইনস্টল বোতাম']), 1200);
    return;
  }
  if (isIos()) {
    if (inApp()) how(['উপরে বা নিচে <b>⋯</b> চাপো', '<b>Open in Safari</b> চাপো, তারপর আবার ইনস্টল বোতাম']);
    else how([`${share} <b>Share</b> বোতাম চাপো (নিচে বা উপরে)`, '<b>Add to Home Screen</b> → <b>Add</b>'], '<p class="small muted">iPhone-এ Apple এটুকু নিজে চাপতে বলে।</p>');
    return;
  }
  how(['ব্রাউজারের <b>⋮</b> মেনু চাপো', '<b>Install app</b> / <b>Add to Home screen</b> চাপো'], '<p class="small muted">মেনুতে "Open app" দেখালে অ্যাপ আগে থেকেই ইনস্টল করা আছে — হোম স্ক্রিন থেকে খোলো।</p>');
}

export function renderInstall(X) {
  X.setTop('অ্যাপ ডাউনলোড', true);
  const st = X.settings || {}; const g = st.appGift ?? 200; const m = st.appMatch ?? 200; const min = st.appMatchMin ?? 200;
  const installed = isInstalled();
  const gift = g > 0 ? `<div class="card inst-steps"><h3>${toBn(g)} টাকা নিশ্চিত উপহার</h3><ol><li>ইনস্টল করা অ্যাপ খুলে লগইন করো — ওয়ালেটে ৳${toBn(g)} যোগ হবে।</li>${m > 0 ? `<li>এরপর ৳${toBn(min)} রিচার্জ করলে আরও ৳${toBn(m)} পাবে।</li>` : ''}</ol><p class="small muted">উপহারের টাকা শুধু কোর্স ও প্ল্যানে খরচ করা যায়, বই কেনা যায় না। প্রতি অ্যাকাউন্টে একবার।</p></div>` : '';
  X.root.innerHTML = `<div class="card inst-card"><img src="icons/icon-192.png" alt=""><h2>Orbit Academy অ্যাপ</h2><p class="muted">Play Store ছাড়াই, সরাসরি এই সাইট থেকে। নিজে থেকে আপডেট হয়।</p>
    ${installed ? '<p class="ok-text"><b>অ্যাপ ইনস্টল করা আছে — তুমি এখন অ্যাপেই আছ।</b></p>' : `<button class="btn big block cta" id="instGo">${ic('download')} অ্যাপ ইনস্টল করো</button><p class="small muted">কয়েক সেকেন্ডের কাজ · জায়গা নেয় খুব অল্প</p>`}</div>${gift}`;
  if ($('#instGo')) $('#instGo').onclick = once($('#instGo'), installNow);
}
