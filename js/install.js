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
// the app's settings (gift amounts), given by the app before an install starts
let SET = {};
export const setInstallSettings = (s) => { SET = s || {}; };
function how(steps, extra = '') {
  const g = SET.appGift ?? 200;
  const md = modal(`<h2>আর ২টা চাপ বাকি</h2>${g > 0 ? `<p class="inst-gift">🎁 ইনস্টল করে অ্যাপে লগইন করলেই ওয়ালেটে <b>৳${toBn(g)} উপহার</b></p>` : ''}<ol class="inst-how">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>${extra}
    <button type="button" class="btn ghost block inst-vid" id="instVid">${ic('play')} বুঝতে না পারলে ছোট ভিডিওটা দেখো</button>`);
  $('#instVid', md.el).onclick = () => { md.close(); import('./install-video.js').then((m) => m.openInstallVideo(SET)); };
}

// "installed" - what to do next, so nobody keeps using the browser tab and wonders where the app went
export function installedModal(already = false) {
  if (window.__instShown) return;
  window.__instShown = true;
  const md = modal(`<div class="inst-done"><img src="icons/icon-192.png" alt=""><h2>${ic('checkCircle')} ${already ? 'অ্যাপ আগেই ইনস্টল করা আছে' : 'অ্যাপ ইনস্টল হয়েছে!'}</h2>
    <p>এখন এই ব্রাউজারটা <b>বন্ধ করো</b>, তারপর অ্যাপটা এভাবে খোলো:</p>
    <ol class="inst-where"><li>ফোনের <b>হোম স্ক্রিনে</b> বা <b>অ্যাপের লিস্টে</b> (নিচ থেকে ওপরে সোয়াইপ) যাও</li><li><b>Orbit Academy</b> আইকনে চাপ দাও</li></ol>
    <p class="small muted">কম্পিউটারে হলে ডেস্কটপ বা স্টার্ট মেনু থেকে খোলো।</p>
    <button class="btn big block" id="instOk">বুঝেছি</button></div>`, { onClose: () => { window.__instShown = false; } });
  const ok = $('#instOk', md.el); if (ok) ok.onclick = () => md.close();
}
const isFirefox = () => /firefox|fxios/i.test(ua()) && !/seamonkey/i.test(ua());
const isSamsung = () => /samsungbrowser/i.test(ua());

export async function installNow() {
  // already on this phone (Chrome can tell, when the app was installed from this site)
  try { const rel = navigator.getInstalledRelatedApps ? await navigator.getInstalledRelatedApps() : []; if (rel && rel.length && !isInstalled()) return installedModal(true); } catch { /* not supported */ }
  if (!window.__install && isAndroid() && !inApp()) {
    // the browser's offer can arrive a moment late
    await new Promise((res) => { const done = () => { window.removeEventListener('orbit-install', done); res(); }; window.addEventListener('orbit-install', done); setTimeout(done, 1500); });
  }
  const e = window.__install;
  if (e) {
    window.__install = null;
    e.prompt();
    const r = await e.userChoice.catch(() => ({}));
    if (r.outcome === 'accepted') { toast('ইনস্টল হচ্ছে…', 'ok'); setTimeout(() => installedModal(), 900); } else window.__install = e;
    return;
  }
  if (isAndroid() && isFirefox()) { how(['উপরে ডানে <b>⋮</b> মেনু চাপো', '<b>Install</b> চাপো (না পেলে <b>Add to Home screen</b>)']); return; }
  if (isAndroid() && isSamsung()) { how(['নিচে বা উপরে <b>≡</b> মেনু চাপো', '<b>Add page to</b> → <b>Home screen</b> চাপো']); return; }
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
  const gift = g > 0 ? `<div class="card inst-steps"><h3>${toBn(g)} টাকা নিশ্চিত গিফট</h3><ol><li>ইনস্টল করা অ্যাপ খুলে লগইন করো — ওয়ালেটে ৳${toBn(g)} যোগ হবে।</li>${m > 0 ? `<li>এরপর ৳${toBn(min)} রিচার্জ করলে আরও ৳${toBn(m)} পাবে।</li>` : ''}</ol><p class="small muted">শুধু কোর্স ও প্ল্যানে, একবার।</p></div>` : '';
  X.root.innerHTML = `<div class="card inst-card"><img src="icons/icon-192.png" alt=""><h2>Orbit Academy অ্যাপ</h2><p class="muted">Play Store ছাড়াই, সরাসরি এই সাইট থেকে। নিজে থেকে আপডেট হয়।</p>
    ${installed ? '<p class="ok-text"><b>অ্যাপ ইনস্টল করা আছে — তুমি এখন অ্যাপেই আছ।</b></p>' : `<button class="btn big block cta" id="instGo">${ic('download')} অ্যাপ ইনস্টল করো</button><p class="small muted">কয়েক সেকেন্ডের কাজ · জায়গা নেয় খুব অল্প</p>`}</div>${gift}`;
  if ($('#instGo')) $('#instGo').onclick = once($('#instGo'), installNow);
  // the short "how to install" video, on the page too
  const box = $('#instGo') || $('.inst-card .ok-text');
  if (box && !installed) {
    box.insertAdjacentHTML('afterend', `<button type="button" class="btn ghost block inst-vid" id="instVid2">${ic('play')} কীভাবে ইনস্টল করবে — ছোট ভিডিও</button>`);
    $('#instVid2').onclick = () => import('./install-video.js').then((m) => m.openInstallVideo(st, { onInstall: installNow }));
  }
}
