// Small shared UI helpers.
import './mathfix.js'; // draws î ĵ k̂ and vector arrows centred over the letter
import './iconize.js'; // swaps emoji and text signs (🔔 ✅ ↑ ★ ...) for the app's line icons
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// also never lets a value open an HTML tag: numbers typed by others are printed with this
export const toBn = (n) => String(n).replace(/</g, '‹').replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
export const LABELS = ['ক', 'খ', 'গ', 'ঘ'];
export const LABELS_EN = ['a', 'b', 'c', 'd'];
// option letters: English Version questions use a b c d
export const labelsFor = (q) => (q && q.lang === 'en' ? LABELS_EN : LABELS);

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

let toastTimer = null;
export function toast(msg, type = '') {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.className = 'toast show ' + type;
  const ico = type === 'ok' ? 'checkCircle' : type === 'bad' ? 'alert' : '';
  el.innerHTML = (ico ? `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[ico]}</svg> ` : '') + esc(String(msg)).replace(/\s*[✅🎉]\s*$/u, '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

// Modal dialog. Returns { el, close }.
export function modal(html, { wide = false, locked = false, onClose } = {}) {
  const wrap = h(`<div class="modal-back"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
    <button class="modal-x" aria-label="বন্ধ করুন">${ic('close')}</button>${html}</div></div>`);
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const onKey = (e) => { if (e.key === 'Escape' && !locked && document.querySelector('.modal-back:last-of-type') === wrap) close(); };
  const close = () => {
    removeEventListener('keydown', onKey);
    wrap.remove();
    if (!$('.modal-back')) document.body.classList.remove('no-scroll');
    if (onClose) onClose();
  };
  addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => { if (e.target === wrap && !locked) close(); });
  $('.modal-x', wrap).addEventListener('click', close);
  return { el: $('.modal', wrap), close };
}

// A button that works once at a time: while its job runs it is disabled and extra taps are ignored.
export function once(btn, fn) {
  return async (e) => {
    if (!btn || btn.dataset.busy) return;
    btn.dataset.busy = '1';
    btn.disabled = true;
    try { await fn(e); } finally { delete btn.dataset.busy; if (document.body.contains(btn)) btn.disabled = false; }
  };
}

export function confirmBox(text, okText = 'হ্যাঁ', cancelText = 'না') {
  return new Promise((resolve) => {
    const m = modal(`<p class="confirm-text">${text}</p><div class="row-end">
      <button class="btn ghost" data-a="no">${cancelText}</button><button class="btn" data-a="yes">${okText}</button></div>`, {
      onClose: () => resolve(false),
    });
    m.el.querySelector('[data-a=yes]').onclick = () => { resolve(true); m.close(); };
    m.el.querySelector('[data-a=no]').onclick = () => { resolve(false); m.close(); };
  });
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- option order in model tests ----------
// Options may be moved around only when no option depends on the others' places:
// not "i ও ii / i, ii ও iii" sets (kept in their usual order), not "ক ও খ উভয়",
// "সবগুলো", "কোনোটিই নয়", "উপরের সবগুলো", "all/none of the above", "both a and b".
const optText = (h) => (h || '').replace(/<math[\s\S]*?<\/math>/g, ' M ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const RELATIVE = /সবগুলো|সবকয়টি|সবকটি|সবগুলোই|উপরের|উপরোক্ত|কোনোটিই|কোনটিই|কোনোটি নয়|কোনটি নয়|উভয়|দুটোই|দুটিই|all of|none of|both|neither|above/i;
const LETTER_REF = /(^|[\s(])[কখগঘ]\s*(ও|,|এবং|\))|(^|[\s(])[a-d]\s*(and|&|,)\s*[a-d]\b/i;
const ROMAN_SET = /^\(?\s*(i{1,3}|iv)\s*\)?(\s*(,|ও|and|&|এবং)\s*\(?\s*(i{1,3}|iv)\s*\)?)+$/i;
export function canShuffle(q) {
  if (!q || !Array.isArray(q.opts) || q.opts.length !== 4 || q.ans < 0) return false;
  const t = q.opts.map(optText);
  if (t.some((x) => RELATIVE.test(x) || LETTER_REF.test(x))) return false;
  if (t.filter((x) => ROMAN_SET.test(x) || /^(i{1,3}|iv)$/i.test(x)).length >= 2) return false;
  return true;
}
// a random order for each question of a test ([0,1,2,3] when it must stay as it is)
export const optionOrder = (q) => (canShuffle(q) ? shuffle([0, 1, 2, 3]) : [0, 1, 2, 3]);
// the question as shown: options in the given order, the answer moved with them
export function permuteOpts(q, perm) {
  if (!perm || perm.length !== 4 || perm.every((k, i) => k === i)) return q;
  return { ...q, opts: perm.map((k) => q.opts[k]), ans: perm.indexOf(q.ans), perm, orig: q };
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return toBn(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
}

export function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(new Date(ts).getTime() + 216e5); // Bangladesh date, whatever the phone's time zone
  return toBn(`${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`);
}

// today's date in Bangladesh (UTC+6), the same day the server counts, whatever the phone's time zone
export const today = () => new Date(Date.now() + 216e5).toISOString().slice(0, 10);

// Renders one question. opts: { number, picked, reveal, showExpl, interactive }
// Questions that share one উদ্দীপক stay together, in their original order.
export function stimUnits(list) {
  const units = [];
  const byGrp = new Map();
  for (const q of list) {
    if (q.grp) {
      if (!byGrp.has(q.grp)) { const u = []; byGrp.set(q.grp, u); units.push(u); }
      byGrp.get(q.grp).push(q);
    } else units.push([q]);
  }
  return units;
}

// Shuffled units until n questions; a shared stem's questions go in together when they fit,
// and a question taken alone still carries its own উদ্দীপক.
export function pickGrouped(list, n) {
  const units = stimUnits(list);
  const out = [];
  if (!units.length) return out;
  while (out.length < n) {
    for (const u of shuffle(units)) {
      if (out.length >= n) break;
      out.push(...u.slice(0, n - out.length));
    }
  }
  return out;
}

// Exam order: two questions of the same topic do not come one after another when it can be
// avoided. A shared stem's questions stay together as one block. Blocks are placed one by one,
// always from the topic with the most blocks left that is not the previous one's topic.
export function spreadTopics(list) {
  const units = stimUnits(list);
  const byT = new Map();
  shuffle(units).forEach((u, i) => {
    const t = u[0].topic ? 't:' + u[0].topic : 'u:' + i; // untagged questions count as different topics
    if (!byT.has(t)) byT.set(t, []);
    byT.get(t).push(u);
  });
  const out = [];
  let prev = null;
  while (byT.size) {
    let best = null;
    for (const [t, arr] of byT) {
      if (t === prev && byT.size > 1) continue;
      if (!best || arr.length > byT.get(best).length || (arr.length === byT.get(best).length && Math.random() < 0.5)) best = t;
    }
    const arr = byT.get(best);
    out.push(...arr.pop());
    if (!arr.length) byT.delete(best);
    prev = best;
  }
  return out;
}

// For a list on one page: show each উদ্দীপক once, above the first of its questions.
export function stimLayout(list) {
  return list.map((q, i) => {
    if (!q.grp || !q.stim) return {};
    if (i > 0 && list[i - 1].grp === q.grp) return { hideStim: true };
    let j = i;
    while (j + 1 < list.length && list[j + 1].grp === q.grp) j++;
    if (j === i) return {};
    const nums = [];
    for (let k = i; k <= j; k++) nums.push(toBn(k + 1));
    return { stimNote: `উদ্দীপকটি পড়ে ${nums.slice(0, -1).join(', ')} ও ${nums[nums.length - 1]} নং প্রশ্নের উত্তর দাও` };
  });
}

export function questionHtml(q, { number, picked = -1, reveal = false, showExpl = false, hideStim = false, stimNote = '' } = {}) {
  const optsHtml = q.opts.map((o, i) => {
    let cls = 'opt';
    if (reveal) {
      if (i === q.ans) cls += ' correct';
      else if (i === picked) cls += ' wrong';
    } else if (i === picked) cls += ' picked';
    return `<button class="${cls}" data-opt="${i}"><span class="lab">${labelsFor(q)[i]}</span><span class="otext">${o}</span></button>`;
  }).join('');
  return `<div class="q" data-qid="${esc(q.id)}">
    ${q.stim && !hideStim ? `<div class="stim"><div class="stim-h">${stimNote || 'উদ্দীপক'}</div>${q.stim}</div>` : ''}
    <div class="qhead">${number ? `<span class="qno">${q.lang === 'en' ? number : toBn(number)}.</span>` : ''}<div class="stem">${q.stem}</div></div>
    ${q.tags ? `<div class="qtag">[${esc(String(q.tags).replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'))}]</div>` : ''}
    <div class="opts">${optsHtml}</div>
    ${showExpl ? explHtml(q, picked) : ''}
  </div>`;
}

export function explHtml(q, picked) {
  const ok = picked === q.ans;
  const head = picked < 0 ? '' : ok ? `<div class="verdict ok">${ic('checkCircle')} সঠিক উত্তর</div>` : `<div class="verdict bad">${ic('xCircle')} ভুল হয়েছে। সঠিক উত্তর: (${labelsFor(q)[q.ans]})</div>`;
  return `<div class="expl">${head}${q.expl ? `<div class="expl-h">ব্যাখ্যা / সমাধান</div><div class="expl-b">${q.expl}</div>` : ''}</div>`;
}

// Simple line icons (instead of emoji), drawn to match the logo's plain style.
const ICON_PATHS = {
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>',
  practice: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  exam: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9 2h6"/>',
  book: '<path d="M4 5c3-1.5 5.5-1.5 8 0v14c-2.5-1.5-5-1.5-8 0z"/><path d="M12 5c2.5-1.5 5-1.5 8 0v14c-3-1.5-5.5-1.5-8 0"/>',
  bulb: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M3 20h18"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  game: '<rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="15.5" cy="11.5" r="1"/><circle cx="18" cy="13.5" r="1"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4"/><path d="M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4"/><path d="M8 20h8"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 9h14a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-3"/><circle cx="16" cy="12" r=".6"/><path d="M6 6l9-3 1 3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
  fire: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
  // navigation & chrome
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  cart: '<path d="M3 4h2.5l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.3a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  minus: '<path d="M5 12h14"/>',
  truck: '<path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3.5V16h-7"/><circle cx="7" cy="17.5" r="1.7"/><circle cx="17.5" cy="17.5" r="1.7"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  coffee: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3.5c0 1 1 1 1 2s-1 1-1 2M12 3.5c0 1 1 1 1 2s-1 1-1 2"/>',
  bank: '<path d="M3 10h18L12 4z"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  power: '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  compare: '<rect x="3" y="4" width="8" height="12" rx="2"/><rect x="13" y="8" width="8" height="12" rx="2"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="M8.6 13.8L7 22l5-2.8 5 2.8-1.6-8.2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.8c1.8.7 3 2.4 3.5 5.2"/>',
  ticket: '<path d="M4 6h16v3.5a2.5 2.5 0 0 0 0 5V18H4v-3.5a2.5 2.5 0 0 0 0-5z"/><path d="M14.5 6v12" stroke-dasharray="2 2.5"/>',
  alert: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4"/><path d="M12 17.2v.3"/>',
  megaphone: '<path d="M3 10v4h3l8 4.5v-13L6 10z"/><path d="M17.5 9a4 4 0 0 1 0 6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5.5M14 11v5.5"/>',
  gift: '<rect x="3.5" y="8" width="17" height="4.5" rx="1"/><path d="M5 12.5V21h14v-8.5"/><path d="M12 8v13"/><path d="M12 8C10.5 4 6.5 4 6.5 6.3S10 8 12 8zM12 8c1.5-4 5.5-4 5.5-1.7S14 8 12 8z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  pin: '<path d="M12 21.5s6.5-6 6.5-11.5a6.5 6.5 0 0 0-13 0c0 5.5 6.5 11.5 6.5 11.5z"/><circle cx="12" cy="10" r="2.4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.8 2.8L16.2 9.5"/>',
  xCircle: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
  download: '<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 16v4h16v-4"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12.5h6M9 16.5h6"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  bookmark: '<path d="M6 3.5h12V21l-6-4-6 4z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 10h18"/><path d="M7 15h3"/>',
  send: '<path d="M21 3L3 10.5l7.5 3L14 21z"/><path d="M10.5 13.5L21 3"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  shuffle: '<path d="M3 7h4l10 10h4"/><path d="M3 17h4l3-3M14 10l3-3h4"/><path d="M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4.5h-4.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.6-.8-1.5-1.2-2.6-1.2-1.6 0-2.6.8-2.6 2s1 1.6 2.7 2 2.7.9 2.7 2.1-1.1 2-2.7 2c-1.2 0-2.2-.5-2.8-1.4"/><path d="M12 6.5v1.5M12 16v1.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  chat: '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12z"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.5" r="1.8"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  tag: '<path d="M3.5 12.5V4h8.5l8.5 8.5-8 8z"/><circle cx="8" cy="8.5" r="1.4"/>',
  hide: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-3 3.6M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 18 12 18c1.6 0 3-.4 4.2-1"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  medal: '<circle cx="12" cy="15" r="5.5"/><path d="M8.5 3.5L11 9.7M15.5 3.5L13 9.7"/><path d="M12 12.8l.8 1.6 1.7.2-1.3 1.2.3 1.7-1.5-.8-1.5.8.3-1.7-1.3-1.2 1.7-.2z"/>',
};
export const icon = (name, cls = 'ico-line') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
// a small icon that sits in a line of text
// which courier carries an order, and its public tracking page
export const courierName = (o) => (o && o.courier === 'redx' ? 'RedX' : o && o.courier === 'pathao' ? 'Pathao' : 'Steadfast');
export const courierUrl = (o) => (o && o.courier === 'redx' ? `https://redx.com.bd/track-global-parcel/?trackingId=${encodeURIComponent(o.tracking || '')}` : o && o.courier === 'pathao' ? `https://merchant.pathao.com/tracking?consignment_id=${encodeURIComponent(o.tracking || o.cid || '')}&phone=${encodeURIComponent(String(o.phone || '').replace(/\D/g, '').slice(-11))}` : `https://steadfast.com.bd/t/${encodeURIComponent((o && o.tracking) || '')}`);
export const ic = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
// a round rank badge (gold / silver / bronze) instead of medal emoji
export const rankBadge = (n) => `<span class="rankb r${n <= 3 ? n : 'x'}">${String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])}</span>`;

// ---------- video ----------
// YouTube and Google Drive links play inside the app; other links open in a new tab.
export function embedUrl(url) {
  if (!url) return null;
  let u;
  try { u = new URL(url.trim()); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host.endsWith('youtube.com')) {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else { const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/); if (m) id = m[1]; }
  }
  if (id) {
    const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
    let start = 0;
    const m = String(t).match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?/);
    if (m) start = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1${start ? `&start=${start}` : ''}`;
  }
  if (host === 'drive.google.com') {
    const m = u.pathname.match(/\/file\/d\/([\w-]+)/);
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  }
  return null;
}

export function openVideo(url, title = 'ভিডিও') {
  const src = embedUrl(url);
  const safe = /^https?:\/\//i.test(url || '') ? url : '';
  modal(`<h2>${esc(title)}</h2>
    ${src ? `<div class="video-box"><iframe src="${esc(src)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
      : `<p class="muted">ভিডিওটি নতুন ট্যাবে খুলবে।</p>`}
    ${safe ? `<div class="row-end"><a class="btn ghost small" href="${esc(safe)}" target="_blank" rel="noopener">নতুন ট্যাবে খুলুন</a></div>` : ''}`, { wide: true });
}

export function progressBar(pct, extraCls = '') {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return `<div class="pbar ${extraCls}" title="${toBn(p)}%"><div style="width:${p}%"></div></div>`;
}

export function setTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem('mcqpro_theme', t);
}
export function initTheme() {
  // light unless the person turned dark on themself
  const t = localStorage.getItem('mcqpro_theme') || 'light';
  document.documentElement.dataset.theme = t;
}

// ---------- safety net ----------
// Any unexpected error: show a calm message instead of a broken screen, and keep a
// short report (max 5 per visit) so the admin can see and fix it.
export function installErrorNet(getStore, getUser, page) {
  let sent = 0;
  const report = (msg, stack) => {
    msg = String(msg || '').slice(0, 500);
    if (!msg || /ResizeObserver|Script error\.?$|vibrate|NotAllowedError/i.test(msg)) return;
    toast('কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করো — সমস্যা থাকলে পেজ রিফ্রেশ করো।', 'bad');
    const S = getStore();
    if (!S || !S.logError || sent >= 5) return;
    sent++;
    const u = getUser();
    S.logError({ page, msg, stack: String(stack || '').slice(0, 1500), where: location.hash || location.pathname, uid: u ? u.uid : '', ua: navigator.userAgent.slice(0, 200) });
  };
  window.addEventListener('error', (e) => report(e.message, e.error && e.error.stack));
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    report(r && r.message ? r.message : r, r && r.stack);
  });
}
// A picture from the phone/computer, made small before it is saved — every upload goes through here
// (book covers and pages, teacher photos, students' answer-script photos, gallery pictures):
// - at most maxW pixels on the long side, shrunk in halves first so text and handwriting stay sharp
// - WebP where the browser can make it (about 30% smaller than JPEG at the same look), else JPEG
// - quality lowered step by step only until it fits maxBytes (good quality first)
// lastSaving() tells how much it saved, for a short "made smaller" note.
let saving = null;
export const lastSaving = () => saving;
const canWebp = (() => { try { return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp'); } catch { return false; } })();
export function compressImage(file, maxW = 1000, maxBytes = 250000) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('ছবির ফাইল দিন (JPG/PNG/WebP)'));
    if (file.size > 40 * 1024 * 1024) return reject(new Error('ছবিটা ৪০MB-এর বেশি — অন্য ছবি দিন'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const nw = img.naturalWidth, nh = img.naturalHeight;
      // the long side decides (a tall answer-script photo keeps its height readable)
      const scale0 = Math.min(1, maxW / Math.max(nw, nh) * (nh > nw ? 1.4 : 1));
      let w = Math.max(1, Math.round(nw * scale0)), h = Math.max(1, Math.round(nh * scale0));
      // step down by halves from the original — sharper than one big jump
      let src = img, sw = nw, sh = nh;
      while (sw / 2 >= w * 1.5) {
        const c = document.createElement('canvas'); c.width = Math.round(sw / 2); c.height = Math.round(sh / 2);
        const cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(src, 0, 0, c.width, c.height);
        src = c; sw = c.width; sh = c.height;
      }
      const types = canWebp ? ['image/webp', 'image/jpeg'] : ['image/jpeg'];
      const cv = document.createElement('canvas');
      for (let round = 0; round < 6; round++) {
        cv.width = w; cv.height = h;
        const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h);
        for (const q of [0.86, 0.78, 0.7, 0.62, 0.54]) {
          for (const t of types) {
            const d = cv.toDataURL(t, q);
            if (d.length * 0.75 <= maxBytes) { saving = { from: file.size, to: Math.round(d.length * 0.75) }; return resolve(d); }
          }
        }
        w = Math.round(w * 0.82); h = Math.round(h * 0.82);
      }
      reject(new Error('ছবিটা অনেক বড় — ছোট ছবি দিন'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ছবিটা খোলা গেল না (iPhone-এর HEIC হলে ক্যামেরা সেটিং "Most Compatible" করুন)')); };
    img.src = url;
  });
}
// "3.2MB → 180KB" for a toast
export const savingText = () => { if (!saving) return ''; const f = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.round(b / 1024)}KB`); return `${f(saving.from)} → ${f(saving.to)}`; };

// the small copy of our own book covers (bookprev/…/cover-s.jpg, sets/…-s.jpg) for cards and lists;
// any other picture is returned as it is
export const smallImg = (u) => String(u || '').replace(/(\/bookprev\/[^/?#]+)\/cover\.jpg$/, '$1/cover-s.jpg').replace(/(\/bookprev\/sets\/[^/?#]+?)(?<!-s)\.jpg$/, '$1-s.jpg');

// the extra bonus every online payment earns (config/app.onlineBonusPct, default 2): "" when it is off
export const onlineBonus = (st) => { const n = Number((st || {}).onlineBonusPct ?? 2) || 0; return n > 0 ? `${toBn(n)}% বোনাস` : ''; };
