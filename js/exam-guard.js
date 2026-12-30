// Every timed test and every live game is taken on its own screen. Watched while it runs: going to
// another app or tab (also a split screen or a floating window that keeps focus), closing or reloading
// the page, screenshot keys, copying, printing.
// - a test (guardExam / guardRun): the first time away is a warning; the second hands the test in by itself
// - a live game question (watchAway): leaving loses that question at once, so looking it up gains nothing
// A live game carries the student's name and number faintly, so a shared screenshot shows whose it was.
// A test carries no such mark (owner, 2026-12-30: it disturbs reading).
import { esc, toast } from './ui.js';

export const OUT_LIMIT = 2;
const GRACE = 2000; // a quick look at the notification shade is not leaving; Google Lens / Circle to Search takes longer
let MARK = '';
// the student's name and number for the faint mark (set once the account is known)
export const setMark = (m) => { MARK = String(m || '').trim(); };

const WHY = {
  hide: 'অন্য অ্যাপ, ট্যাব বা হোম স্ক্রিনে গিয়েছিলে।',
  blur: 'পাতা থেকে চোখ সরিয়েছিলে (Google Lens / Circle to Search, স্প্লিট স্ক্রিন বা ভাসমান জানালা)।',
  shot: 'স্ক্রিনশট নেওয়ার চেষ্টা করেছিলে।',
  reload: 'টেস্ট চলার সময় পাতা বন্ধ বা রিলোড করেছিলে।',
};

// the parts both kinds share: the faint name, no copying, and the signs of leaving
function watch({ root, onAway, mark = false }) {
  let off = false;
  let blurT = null;
  let allow = false; // a photo is being picked or taken: leaving for the camera is fine
  const body = document.body;
  body.classList.add('exam-on');
  const wm = document.createElement('div');
  wm.className = 'eg-wm';
  wm.setAttribute('aria-hidden', 'true');
  wm.innerHTML = mark && MARK ? Array.from({ length: 18 }, () => `<span>${esc(MARK)}</span>`).join('') : '';
  root.prepend(wm);
  const away = (k) => { if (!off && !allow) onAway(k); };
  const onVis = () => { if (document.visibilityState === 'hidden') away('hide'); else allow = false; };
  const onBlur = () => { clearTimeout(blurT); blurT = setTimeout(() => { if (document.visibilityState === 'visible' && !document.hasFocus()) away('blur'); }, GRACE); };
  const onFocus = () => { clearTimeout(blurT); allow = false; };
  const onKey = (e) => {
    const k = String(e.key || '');
    const ctl = e.ctrlKey || e.metaKey;
    if (k === 'PrintScreen' || (e.metaKey && e.shiftKey && /^[345sS]$/.test(k))) {
      e.preventDefault();
      body.classList.add('eg-hide'); setTimeout(() => body.classList.remove('eg-hide'), 1500);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText('').catch(() => {});
      away('shot');
      return;
    }
    if (ctl && /^[cCxXpPsSuUaA]$/.test(k)) e.preventDefault();
    if (k === 'F12' || (ctl && e.shiftKey && /^[iIjJcC]$/.test(k))) e.preventDefault();
  };
  const stopEv = (e) => { if (!e.target.closest || !e.target.closest('input, textarea')) e.preventDefault(); };
  // a file or camera input in the page: picking a photo is not leaving
  const onPick = (e) => { const t = e.target; if (!t.closest) return; const lab = t.closest('label'); if (t.closest('input[type=file], .eg-allow') || (lab && (lab.htmlFor || lab.querySelector('input[type=file]')))) allow = true; };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);
  document.addEventListener('keydown', onKey, true);
  root.addEventListener('click', onPick, true);
  ['copy', 'cut', 'contextmenu', 'selectstart', 'dragstart'].forEach((t) => root.addEventListener(t, stopEv));
  // another page of the app: the watch ends with it
  const onNav = () => api.stop();
  window.addEventListener('hashchange', onNav);
  const api = {
    stop() {
      if (off) return;
      off = true;
      clearTimeout(blurT);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('keydown', onKey, true);
      root.removeEventListener('click', onPick, true);
      window.removeEventListener('hashchange', onNav);
      ['copy', 'cut', 'contextmenu', 'selectstart', 'dragstart'].forEach((t) => root.removeEventListener(t, stopEv));
      body.classList.remove('exam-on', 'eg-hide');
      wm.remove();
    },
  };
  return api;
}

// a timed test: a warning the first time, handed in the second; `state` keeps the count across reloads
export function guardExam({ root, state, persist, submit }) {
  state.out = state.out || 0;
  let shown = null;
  let off = false;
  const body = document.body;
  const warn = (why) => {
    if (shown) shown.remove();
    shown = document.createElement('div');
    shown.className = 'eg-warn';
    shown.setAttribute('role', 'alertdialog');
    shown.innerHTML = `<div class="eg-card"><div class="eg-ic">⚠️</div><h2>সতর্কবার্তা: টেস্টের নিয়ম ভেঙেছ</h2>
      <p>${esc(why)}</p><p><b>আর একবার বাইরে গেলে টেস্ট নিজে থেকে জমা হয়ে যাবে।</b> যা উত্তর দিয়েছ শুধু সেটুকুই ধরা হবে।</p>
      <button class="btn big" type="button">বুঝেছি, টেস্টে ফিরে যাই</button></div>`;
    shown.querySelector('button').onclick = () => { shown.remove(); shown = null; full(); };
    body.append(shown);
  };
  const strike = (k) => {
    if (off) return;
    state.out++;
    state.why = WHY[k];
    if (k === 'hide') state.live = false; // a reload after this is the same leave, not a second one
    persist();
    if (state.out >= OUT_LIMIT) { stop(); state.forced = true; persist(); submit(true); return; }
    warn(WHY[k]);
  };
  const w = watch({ root, onAway: strike });
  const onVisBack = () => { if (document.visibilityState === 'visible' && !off) { state.live = true; persist(); } };
  document.addEventListener('visibilitychange', onVisBack);
  const bar = document.createElement('button');
  bar.type = 'button';
  bar.className = 'eg-full';
  bar.hidden = true;
  bar.textContent = '⛶ পূর্ণ স্ক্রিনে টেস্ট দাও';
  bar.onclick = () => full();
  body.append(bar);
  const onFull = () => { bar.hidden = !!document.fullscreenElement || off || !document.documentElement.requestFullscreen; };
  document.addEventListener('fullscreenchange', onFull);
  // closed or reloaded without the browser first saying it was hidden: a leave not yet counted
  if (state.live) strike('reload');
  if (!off) { state.live = true; persist(); }
  function stop() {
    if (off) return;
    off = true;
    w.stop();
    document.removeEventListener('visibilitychange', onVisBack);
    document.removeEventListener('fullscreenchange', onFull);
    if (shown) shown.remove();
    bar.remove();
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
  return { stop, state };
}

// the same, keeping its own count in this browser under `key` (tests whose answers live elsewhere)
export function guardRun({ root, key, submit }) {
  const k = 'orbit_eg_' + key;
  let state = {};
  try { state = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { state = {}; }
  const persist = () => { try { localStorage.setItem(k, JSON.stringify(state)); } catch { /* full */ } };
  const g = guardExam({ root, state, persist, submit });
  return { state, stop: g.stop, done() { g.stop(); localStorage.removeItem(k); } };
}

// a live game: leaving (or a screenshot key) costs the question on screen; `onAway` gives it up
export function watchAway({ root, onAway, tail = 'তাই এই প্রশ্নটা বাতিল হলো।' }) {
  return watch({ root, mark: true, onAway: (k) => { toast(`⚠️ ${WHY[k] === WHY.reload ? WHY.hide : WHY[k]} ${tail}`, 'bad'); onAway(k); } });
}

// full screen keeps the status bar and other apps out of sight (Android, computer; an iPhone has none)
export function full() {
  const d = document.documentElement;
  if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
