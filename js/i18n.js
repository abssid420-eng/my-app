// The site's language (UI only). Bangla is the default; English swaps every UI text on the page through
// i18n/en.json, including what is drawn later. Questions, options, explanations and notes are content:
// they follow the student's version (বাংলা ভার্সন / English Version) and are never touched here.
const KEY = 'orbit-lang';
export const uiLang = () => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'bn'; } catch { return 'bn'; } };
export const isEn = () => uiLang() === 'en';
export function setLang(l) {
  try { localStorage.setItem(KEY, l === 'en' ? 'en' : 'bn'); localStorage.setItem(KEY + '-own', '1'); } catch { /* private mode: this visit only */ }
  location.reload();
}
// The app's language and the student's version are separate choices. Until the student picks a language
// with the EN / বাং button, it follows the version: বাংলা ভার্সন → Bangla, English Version → English.
export function followVersion(ver, { chosen = false } = {}) {
  try { if (chosen) localStorage.removeItem(KEY + '-own'); else if (localStorage.getItem(KEY + '-own')) return; } catch { return; }
  const want = ver === 'en' ? 'en' : 'bn';
  // a version picked by hand also fixes the language: the account's saved version must not switch it back on the next load
  if (chosen) try { localStorage.setItem(KEY + '-own', '1'); } catch { /* private mode */ }
  if (uiLang() === want) return;
  try { localStorage.setItem(KEY, want); } catch { return; }
  location.reload();
}

const BN = '০১২৩৪৫৬৭৮৯';
const ascii = (s) => s.replace(/[০-৯]/g, (d) => BN.indexOf(d)).replace(/।/g, '.');
const HAS = /[\u0980-\u09E5\u09F0-\u09F2\u09F4-\u09FF]/; // a Bangla letter (digits and ৳ are not letters: they only change to 0-9)
// content stays in its own version; a heading inside it (উদ্দীপক, ব্যাখ্যা) is UI and is translated
const SKIP = '.stem,.otext,.lab,.qz-q,.cp-q .pre,.expl-b,.qtag,.stim,.ac-note,.sh-q,.qz-opts,.cp-opt,.qopt,.notr,[data-notr],script,style,textarea,code,pre,[contenteditable]';
const UI_IN = '.stim-h,.expl-h,.verdict';
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-tip'];

let dict = null; let re = null; let done = new WeakMap();
// the /hm offer page loads only its own part of the dictionary (i18n/hm-en.json, tools/hm-dict.py); the first
// text it does not cover brings the whole one, so nothing stays in Bangla on the English page
const SMALL = typeof location !== 'undefined' && /^\/hm(\.html)?\/?$/.test(location.pathname);
let fullAsked = false;
let run = () => {};
function buildRe() {
  const parts = Object.keys(dict).filter((k) => k.length >= 3 && !k.includes('#')).sort((a, b) => b.length - a.length);
  re = parts.length ? new RegExp(`(?<![\\u0980-\\u09E5\\u09F0-\\u09FF])(?:${parts.map(esc).join('|')})(?![\\u0980-\\u09E5\\u09F0-\\u09FF])`, 'g') : null;
}
function wantFull() {
  if (!SMALL || fullAsked) return;
  fullAsked = true;
  fetch('i18n/en.json', { cache: 'no-cache' }).then((r) => r.json()).then((full) => { dict = { ...full, ...dict }; buildRe(); done = new WeakMap(); run(); }).catch(() => {});
}
// texts still missing from the dictionary (window.__langMiss in the console, to add them)
const miss = new Set(); if (typeof window !== 'undefined') window.__langMiss = miss;

function skipped(el) {
  if (!el || el.nodeType !== 1) return false;
  const s = el.closest(SKIP);
  if (!s) return false;
  const u = el.closest(UI_IN);
  return !(u && s.contains(u));
}

export function tr(s) {
  if (!dict || !s) return s;
  const lead = s.match(/^\s*/)[0]; const trail = s.match(/\s*$/)[0];
  // য় is typed two ways; the dictionary keys are in the same (NFC) form
  const t = s.replace(/\s+/g, ' ').trim().normalize('NFC');
  if (!t) return s;
  if (!HAS.test(t)) return /[০-৯]/.test(t) ? ascii(s) : s;
  let out = dict[t];
  if (out == null) {
    const nums = t.match(/[০-৯]+/g);
    if (nums) { const v = dict[t.replace(/[০-৯]+/g, '#')]; if (v != null) { let i = 0; out = v.replace(/#/g, () => nums[i++] || ''); } }
  }
  if (out == null && re) {
    const n = t.replace(/([০-৯])\s?টি(?![\u0980-\u09E5\u09F0-\u09FF])/g, '$1').replace(/([০-৯])\s?টা(?![\u0980-\u09E5\u09F0-\u09FF])/g, '$1').replace(/([০-৯])\s?জন(?![\u0980-\u09E5\u09F0-\u09FF])/g, '$1 people');
    out = t.replace(re, (m) => dict[m]);
    if (HAS.test(out) && n !== t) out = n.replace(re, (m) => dict[m]);
  }
  // half Bangla, half English reads worse than either: a text not fully covered stays as it was
  if (out == null || HAS.test(out)) { miss.add(t); wantFull(); return s; }
  return lead + ascii(out) + trail;
}

function node(n) {
  if (n.nodeType === 3) {
    const p = n.parentElement;
    if (!p || skipped(p) || done.get(n) === n.data) return;
    const v = tr(n.data);
    if (v !== n.data) n.data = v;
    done.set(n, n.data);
    return;
  }
  if (n.nodeType !== 1 || skipped(n)) return;
  for (const a of ATTRS) {
    const v = n.getAttribute(a);
    if (v && (HAS.test(v) || /[০-৯]/.test(v))) { const t = tr(v); if (t !== v) n.setAttribute(a, t); }
  }
  if ((n.tagName === 'INPUT' && /^(button|submit)$/i.test(n.type)) && n.value) { const t = tr(n.value); if (t !== n.value) n.value = t; }
  // a content block (a question, a note) is passed over whole, except the UI headings inside it
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (c) => (c.nodeType === 1 && c.matches(SKIP) && !c.querySelector(UI_IN) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let c = w.nextNode(); c; c = w.nextNode()) {
    if (c.nodeType === 1) {
      if (skipped(c)) continue;
      for (const a of ATTRS) { const v = c.getAttribute(a); if (v && (HAS.test(v) || /[০-৯]/.test(v))) { const t = tr(v); if (t !== v) c.setAttribute(a, t); } }
      if (c.tagName === 'INPUT' && /^(button|submit)$/i.test(c.type) && c.value) { const t = tr(c.value); if (t !== c.value) c.value = t; }
    } else if (done.get(c) !== c.data && !skipped(c.parentElement)) {
      const v = tr(c.data); if (v !== c.data) c.data = v; done.set(c, c.data);
    }
  }
}

function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export async function initLang() {
  document.documentElement.lang = uiLang();
  const b = document.getElementById('langBtn');
  // on the English page the button to Bangla is written in English letters too (no Bangla on that page)
  if (b) { b.textContent = isEn() ? 'BN' : 'EN'; b.title = isEn() ? 'Switch to Bangla' : 'ইংরেজিতে দেখুন (English)'; b.setAttribute('aria-label', isEn() ? 'Language: switch to Bangla' : 'ভাষা: ইংরেজি'); b.onclick = () => setLang(isEn() ? 'bn' : 'en'); }
  if (!isEn()) return;
  try {
    dict = await (await fetch(SMALL ? 'i18n/hm-en.json' : 'i18n/en.json', { cache: 'no-cache' })).json();
  } catch { return; }
  // the pieces of a sentence that has numbers or names put into it: longest first, whole words only
  buildRe();
  document.documentElement.classList.add('lang-en');
  run = () => { node(document.body); if (HAS.test(document.title)) document.title = tr(document.title); };
  run();
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'characterData') { if (m.target.parentElement && done.get(m.target) !== m.target.data) node(m.target); continue; }
      if (m.type === 'attributes') { if (!skipped(m.target)) { const v = m.target.getAttribute(m.attributeName); if (v && HAS.test(v)) { const t = tr(v); if (t !== v) m.target.setAttribute(m.attributeName, t); } } continue; }
      for (const a of m.addedNodes) node(a);
    }
    if (HAS.test(document.title)) { const t = tr(document.title); if (t !== document.title) document.title = t; }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

// a confirm/alert/prompt box is drawn by the browser, outside the page: translate its text too
for (const f of ['alert', 'confirm', 'prompt']) {
  const o = window[f];
  window[f] = function (msg, ...rest) { return o.call(window, isEn() && dict ? tr(String(msg ?? '')) : msg, ...rest); };
}

// the page loads this file itself (index.html); it starts at once
if (typeof document !== 'undefined' && !window.__orbitLang) { window.__orbitLang = true; initLang(); }
