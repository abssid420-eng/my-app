// "কীভাবে অ্যাপ ইনস্টল করবে": a short animated video drawn in the page (no video file to download): a phone,
// the taps and a line of caption for each step, with play / pause, replay and a step bar. Android (Chrome) and
// iPhone (Safari) have their own steps; the phone in the student's hand is shown first.
import { $, $$, modal, ic, toBn } from './ui.js';

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const DL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// each step: what the phone shows (scene), where the finger taps (tap: x,y in % of the screen) and the caption
const STEPS = (gift) => ({
  android: [
    { scene: 'site', caption: 'Chrome-এ orbitacademyonline.com খোলো', ms: 3200 },
    { scene: 'site', tap: [80, 22], caption: 'উপরে হলুদ "⬇ অ্যাপ" বোতামে চাপো', ms: 3200 },
    { scene: 'prompt', tap: [74, 88], caption: '"ইনস্টল" চাপো — ব্যস, আর কিছু লাগবে না', ms: 3600 },
    { scene: 'home', tap: [47, 32], caption: 'হোম স্ক্রিনে Orbit Academy আইকন এসে গেছে — চাপো', ms: 3400 },
    { scene: 'gift', caption: `অ্যাপে লগইন করলেই ওয়ালেটে ৳${toBn(gift)} উপহার`, ms: 3800 },
  ],
  ios: [
    { scene: 'safari', caption: 'Safari-তে orbitacademyonline.com খোলো', ms: 3200 },
    { scene: 'safari', tap: [50, 84], caption: 'নিচে Share বোতাম (বাক্স থেকে ওপরে তীর) চাপো', ms: 3400 },
    { scene: 'sheet', tap: [50, 81], caption: '"Add to Home Screen" চাপো', ms: 3400 },
    { scene: 'add', tap: [86, 13], caption: 'উপরে ডানে "Add" চাপো', ms: 3000 },
    { scene: 'home', tap: [47, 32], caption: 'হোম স্ক্রিনে Orbit Academy আইকন — চাপো', ms: 3200 },
    { scene: 'gift', caption: `অ্যাপে লগইন করলেই ওয়ালেটে ৳${toBn(gift)} উপহার`, ms: 3800 },
  ],
});

// the phone's screen for each scene
const SCREEN = `
  <div class="iv-scr iv-site"><div class="iv-bar"><span class="iv-url">orbitacademyonline.com</span></div>
    <div class="iv-top"><img src="icons/logo-192.png" alt=""><b>Orbit Academy</b><span class="iv-inst">${DL}<i>অ্যাপ</i></span></div>
    <div class="iv-hero"><b>HSC ও SSC MCQ</b><span>অধ্যায়ভিত্তিক প্র্যাকটিস</span></div><div class="iv-lines"><i></i><i></i><i></i></div></div>
  <div class="iv-scr iv-safari"><div class="iv-top"><img src="icons/logo-192.png" alt=""><b>Orbit Academy</b></div>
    <div class="iv-hero"><b>HSC ও SSC MCQ</b><span>অধ্যায়ভিত্তিক প্র্যাকটিস</span></div><div class="iv-lines"><i></i><i></i><i></i></div>
    <div class="iv-sbar"><span class="iv-url">orbitacademyonline.com</span><span class="iv-share">${SHARE}</span></div></div>
  <div class="iv-scr iv-prompt"><div class="iv-dim"></div><div class="iv-dlg"><img src="icons/icon-192.png" alt=""><b>অ্যাপ ইনস্টল করবে?</b><small>Orbit Academy · orbitacademyonline.com</small><div class="iv-dlg-b"><span>বাতিল</span><span class="on">ইনস্টল</span></div></div></div>
  <div class="iv-scr iv-sheet"><div class="iv-dim"></div><div class="iv-sh"><b>orbitacademyonline.com</b><span>Copy</span><span class="on">${'＋'} Add to Home Screen</span><span>Add to Favourites</span></div></div>
  <div class="iv-scr iv-add"><div class="iv-addbar"><span>Cancel</span><b>Add to Home Screen</b><span class="on">Add</span></div><div class="iv-addrow"><img src="icons/icon-192.png" alt=""><b>Orbit Academy</b></div></div>
  <div class="iv-scr iv-home"><div class="iv-grid">${'<i></i>'.repeat(5)}<span class="iv-app"><img src="icons/icon-192.png" alt=""><small>Orbit</small></span>${'<i></i>'.repeat(6)}</div></div>
  <div class="iv-scr iv-gift"><img src="icons/icon-192.png" alt=""><b class="iv-amt">৳<span>০</span></b><small>ওয়ালেটে উপহার যোগ হয়েছে</small></div>`;

export function openInstallVideo(settings = {}, { onInstall } = {}) {
  const gift = settings.appGift ?? 200;
  const all = STEPS(gift);
  let kind = isIos() ? 'ios' : 'android';
  const md = modal(`<div class="iv">
      <div class="iv-head"><h2>কীভাবে অ্যাপ ইনস্টল করবে</h2>
        <div class="iv-kind" role="radiogroup"><button type="button" data-k="android">Android</button><button type="button" data-k="ios">iPhone</button></div></div>
      <div class="iv-stage" id="ivStage"><div class="iv-phone"><div class="iv-notch"></div>${SCREEN}<span class="iv-tap" id="ivTap"></span></div>
        <button type="button" class="iv-big" id="ivBig" aria-label="চালাও">${ic('play')}</button></div>
      <p class="iv-cap" id="ivCap" aria-live="polite"></p>
      <div class="iv-ctl"><button type="button" class="iv-pp" id="ivPP" aria-label="চালাও / থামাও">${ic('play')}</button>
        <div class="iv-steps" id="ivSteps"></div><span class="iv-time" id="ivTime"></span></div>
      ${onInstall ? `<button type="button" class="btn big block" id="ivGo">${ic('download')} এখনই ইনস্টল করো · ৳${toBn(gift)} উপহার</button>` : ''}
    </div>`, { wide: true, onClose: () => stop() });
  const el = md.el;
  let i = 0, t0 = 0, run = false, raf = 0, at = 0; // at: ms played inside the current step
  const steps = () => all[kind];
  const total = () => steps().reduce((a, s) => a + s.ms, 0);
  const drawSteps = () => { $('#ivSteps', el).innerHTML = steps().map((_, k) => `<button type="button" data-s="${k}" aria-label="ধাপ ${toBn(k + 1)}"><i></i></button>`).join(''); $$('[data-s]', el).forEach((b) => b.onclick = () => { go(+b.dataset.s); play(); }); };
  const show = () => {
    const s = steps()[i];
    $('#ivStage', el).dataset.scene = s.scene;
    const tap = $('#ivTap', el);
    tap.className = 'iv-tap'; void tap.offsetWidth;
    if (s.tap) { tap.style.left = s.tap[0] + '%'; tap.style.top = s.tap[1] + '%'; tap.className = 'iv-tap on'; }
    $('#ivCap', el).innerHTML = `<b>${toBn(i + 1)}</b> ${s.caption}`;
    if (s.scene === 'gift') countUp();
  };
  const countUp = () => { const sp = $('.iv-amt span', el); let n = 0; const step = () => { if (!run && n) return; n = Math.min(gift, n + Math.ceil(gift / 24)); sp.textContent = toBn(n); if (n < gift) setTimeout(step, 40); }; step(); };
  const bar = () => {
    const done = steps().slice(0, i).reduce((a, s) => a + s.ms, 0) + at;
    $$('[data-s] i', el).forEach((x, k) => { const s = steps()[k]; const from = steps().slice(0, k).reduce((a, y) => a + y.ms, 0); x.style.width = `${Math.max(0, Math.min(1, (done - from) / s.ms)) * 100}%`; });
    $('#ivTime', el).textContent = `${toBn(Math.round(done / 1000))}/${toBn(Math.round(total() / 1000))} সে.`;
  };
  const tick = (now) => {
    if (!run) return;
    at = now - t0;
    if (at >= steps()[i].ms) {
      if (i + 1 >= steps().length) { at = steps()[i].ms; bar(); pause(true); return; }
      i++; at = 0; t0 = now; show();
    }
    bar(); raf = requestAnimationFrame(tick);
  };
  const play = () => { if (run) return; if (i >= steps().length - 1 && at >= steps()[i].ms) { i = 0; at = 0; show(); } run = true; t0 = performance.now() - at; el.classList.add('iv-run'); $('#ivPP', el).innerHTML = ic('pause'); $('#ivBig', el).hidden = true; raf = requestAnimationFrame(tick); };
  const pause = (end = false) => { run = false; cancelAnimationFrame(raf); el.classList.remove('iv-run'); $('#ivPP', el).innerHTML = ic(end ? 'refresh' : 'play'); $('#ivBig', el).hidden = false; $('#ivBig', el).classList.toggle('end', end); $('#ivBig', el).innerHTML = ic(end ? 'refresh' : 'play'); };
  const stop = () => { run = false; cancelAnimationFrame(raf); };
  const go = (k) => { i = k; at = 0; t0 = performance.now(); show(); bar(); };
  const setKind = (k) => { kind = k; $$('[data-k]', el).forEach((b) => { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); drawSteps(); go(0); };
  $$('[data-k]', el).forEach((b) => b.onclick = () => { const was = run; pause(); setKind(b.dataset.k); if (was) play(); });
  $('#ivPP', el).onclick = () => (run ? pause() : play());
  $('#ivBig', el).onclick = play;
  $('#ivStage', el).onclick = (e) => { if (e.target.closest('#ivBig')) return; run ? pause() : play(); };
  if ($('#ivGo', el)) $('#ivGo', el).onclick = () => { md.close(); onInstall(); };
  setKind(kind);
  play();
  return md;
}

// the header button: what the student gets, the install, and the video
export function installSheet(settings = {}, installNow) {
  const g = settings.appGift ?? 200; const m = settings.appMatch ?? 200; const min = settings.appMatchMin ?? 200;
  const md = modal(`<div class="is-sheet"><img src="icons/icon-192.png" alt="" width="64" height="64">
      <h2>অ্যাপ ইনস্টল করো, ৳${toBn(g)} উপহার নাও</h2>
      <ol class="is-gift"><li><b>৳${toBn(g)}</b><span>ইনস্টল করা অ্যাপ খুলে লগইন করলেই ওয়ালেটে যোগ হবে</span></li>${m > 0 ? `<li><b>+৳${toBn(m)}</b><span>এরপর ৳${toBn(min)} রিচার্জ করলে আরও</span></li>` : ''}</ol>
      <p class="small muted">উপহারের টাকা কোর্স ও প্ল্যানে খরচ করা যায়, একবারই। Play Store লাগে না, এক মিনিটের কাজ।</p>
      <button type="button" class="btn big block" id="isGo">${ic('download')} এখনই ইনস্টল করো</button>
      <button type="button" class="btn ghost block" id="isVid">${ic('play')} কীভাবে করবে — ছোট ভিডিও দেখো</button></div>`);
  $('#isGo', md.el).onclick = () => { md.close(); installNow(); };
  $('#isVid', md.el).onclick = () => { md.close(); openInstallVideo(settings, { onInstall: installNow }); };
  return md;
}
