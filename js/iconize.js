// One modern line-icon style for the whole app.
// Older screens write small emoji or text signs (🔔 ✅ ↑ ↓ ▲ ✕ ★ ...) where an icon belongs.
// Those look different from each other and from the line icons. This file swaps each of them,
// as it appears on screen, for a drawn icon of the same look as the rest.
// Only the screen changes: no saved question, order, book or setting is touched, and
// question text (.q, .stem, options, explanations) and typed text (inputs) are left alone.
const P = {
  arrowUp: '<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14"/><path d="M6 13l6 6 6-6"/>',
  arrowRight: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
  chevUp: '<path d="M6 15l6-6 6 6"/>',
  chevDown: '<path d="M6 9l6 6 6-6"/>',
  chevRight: '<path d="M9 6l6 6-6 6"/>',
  triUp: '<path d="M12 7.5l6 9H6z"/>',
  triDown: '<path d="M12 16.5l-6-9h12z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.8 2.8L16.2 9.5"/>',
  xCircle: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  play: '<path d="M8 5.5v13l11-6.5z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  megaphone: '<path d="M3 10v4h3l8 4.5v-13L6 10z"/><path d="M17.5 9a4 4 0 0 1 0 6"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.6-.8-1.5-1.2-2.6-1.2-1.6 0-2.6.8-2.6 2s1 1.6 2.7 2 2.7.9 2.7 2.1-1.1 2-2.7 2c-1.2 0-2.2-.5-2.8-1.4"/><path d="M12 6.5v1.5M12 16v1.5"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12.5h6M9 16.5h6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.8c1.8.7 3 2.4 3.5 5.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M3 20h18"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  ruler: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8"/><path d="M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
  book: '<path d="M4 5c3-1.5 5.5-1.5 8 0v14c-2.5-1.5-5-1.5-8 0z"/><path d="M12 5c2.5-1.5 5-1.5 8 0v14c-3-1.5-5.5-1.5-8 0"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  gift: '<rect x="3.5" y="8" width="17" height="4.5" rx="1"/><path d="M5 12.5V21h14v-8.5"/><path d="M12 8v13"/><path d="M12 8C10.5 4 6.5 4 6.5 6.3S10 8 12 8zM12 8c1.5-4 5.5-4 5.5-1.7S14 8 12 8z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  trendUp: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  trendDown: '<path d="M3 7l6 6 4-4 8 8"/><path d="M15 17h6v-6"/>',
  thumb: '<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7c1.5 0 2.5 1 2.2 2.5L12.6 10H19a2 2 0 0 1 2 2.3l-1 6A2 2 0 0 1 18 20H7"/>',
  swap: '<path d="M7 4L3 8l4 4"/><path d="M3 8h14"/><path d="M17 20l4-4-4-4"/><path d="M21 16H7"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  clip: '<path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7L9.2 17.2a1.7 1.7 0 0 1-2.4-2.4L14 7.5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4"/><path d="M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4"/><path d="M8 20h8"/>',
  fire: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
  medal: '<circle cx="12" cy="15" r="5.5"/><path d="M8.5 3.5L11 9.7M15.5 3.5L13 9.7"/><path d="M12 12.8l.8 1.6 1.7.2-1.3 1.2.3 1.7-1.5-.8-1.5.8.3-1.7-1.3-1.2 1.7-.2z"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="M8.6 13.8L7 22l5-2.8 5 2.8-1.6-8.2"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2"/><path d="M14 4c3.5-1 6-1 6-1s0 2.5-1 6c-1.5 4-5 6.5-8 7l-4-4c.5-3 3-6.5 7-8z"/><circle cx="15" cy="9" r="1.3"/>',
  ticket: '<path d="M4 6h16v3.5a2.5 2.5 0 0 0 0 5V18H4v-3.5a2.5 2.5 0 0 0 0-5z"/><path d="M14.5 6v12" stroke-dasharray="2 2.5"/>',
  school: '<path d="M3 21h18"/><path d="M5 21V9l7-5 7 5v12"/><path d="M10 21v-6h4v6"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  bulb: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  flask: '<path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/>',
  bank: '<path d="M3 10h18L12 4z"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
  printer: '<path d="M7 9V3h10v6"/><path d="M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7z"/>',
  chat: '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12z"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  box: '<path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9"/>',
  truck: '<path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3.5V16h-7"/><circle cx="7" cy="17.5" r="1.7"/><circle cx="17.5" cy="17.5" r="1.7"/>',
  cart: '<path d="M3 4h2.5l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.3a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  leaf: '<path d="M5 19c0-8 5-13 15-14 0 10-5 15-13 14"/><path d="M5 19c2-4 5-7 9-9"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  pin: '<path d="M12 21.5s6.5-6 6.5-11.5a6.5 6.5 0 0 0-13 0c0 5.5 6.5 11.5 6.5 11.5z"/><circle cx="12" cy="10" r="2.4"/>',
  tag: '<path d="M3.5 12.5V4h8.5l8.5 8.5-8 8z"/><circle cx="8" cy="8.5" r="1.4"/>',
  download: '<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 16v4h16v-4"/>',
  dot: '<circle cx="12" cy="12" r="5"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5.5M14 11v5.5"/>',
};

// glyph -> [icon, kind]  kind: f = filled, s = soft outline star, g/si/br = gold/silver/bronze medal colours
const G = {
  '↑': ['arrowUp'], '↓': ['arrowDown'], '⬇': ['download'], '⬆': ['arrowUp'], '←': ['arrowLeft'],
  '▲': ['triUp', 'f'], '▼': ['triDown', 'f'], '▾': ['chevDown'], '▸': ['chevRight'], '▴': ['chevUp'],
  '▶': ['play', 'f'], '✕': ['close'], '✖': ['close'], '✓': ['check'], '✔': ['check'],
  '✅': ['checkCircle'], '❌': ['xCircle'], '★': ['star', 'f'], '☆': ['star'], '⭐': ['star', 'f'],
  '⇄': ['swap'], '↩': ['undo'],
  '🔔': ['bell'], '📅': ['calendar'], '🗓': ['calendar'], '📣': ['megaphone'], '📢': ['megaphone'],
  '⚡': ['bolt'], '💰': ['coin'], '💵': ['coin'], '🎬': ['video'], '📄': ['file'], '📝': ['file'], '🧾': ['file'],
  '✍': ['edit'], '🖊': ['edit'], '👥': ['users'], '👤': ['user'], '👨': ['user'], '👩': ['user'], '👧': ['user'],
  '📊': ['chart'], '💹': ['trendUp'], '📈': ['trendUp'], '📉': ['trendDown'], '🔗': ['link'], '📐': ['ruler'], '🧮': ['calc'],
  '📓': ['book'], '📘': ['book'], '📕': ['book'], '📖': ['book'], '📚': ['book'], '🔍': ['search'],
  '🎁': ['gift'], '🌐': ['globe'], '👍': ['thumb'], '📎': ['clip'],
  '🏆': ['trophy'], '🔥': ['fire'], '🏅': ['medal'], '🎖': ['medal'], '💯': ['award'],
  '🥇': ['medal', 'g'], '🥈': ['medal', 'si'], '🥉': ['medal', 'br'],
  '✨': ['sparkle'], '🎉': ['sparkle'], '🚀': ['rocket'], '🎟': ['ticket'], '🏷': ['tag'],
  '🏫': ['school'], '🏢': ['school'], '🎓': ['cap'], '💡': ['bulb'], '🧪': ['flask'], '🏦': ['bank'],
  '📞': ['phone'], '📲': ['phone'], '📵': ['xCircle'], '🖨': ['printer'], '💬': ['chat'],
  '🙏': ['heart'], '💙': ['heart'], '📦': ['box'], '🚚': ['truck'], '🛒': ['cart'], '🌱': ['leaf'],
  '🌓': ['moon'], '🎙': ['mic'], '🎯': ['target'], '🏹': ['target'], '⚙': ['gear'], '🏔': ['flag'], '👣': ['pin'],
  '🟢': ['dot', 'f', 'ok'], '🗑': ['trash'], '💪': ['bolt'], '🧘': ['heart'], '😎': ['star'], '⚔': ['target'],
};
const COLOR = { g: '#d4a017', si: '#8a94a6', br: '#b8743b', ok: '#16a34a' };

const keys = Object.keys(G).sort((a, b) => b.length - a.length);
const RE = new RegExp('(' + keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\uFE0F?', 'gu');
// "→" is plain text in many sentences ("অ্যাডমিন → সেটিংস"), so only a trailing arrow on a button or link becomes an icon
const TRAIL_ARROW = /\s*→\s*$/;

const SKIP = 'script,style,noscript,textarea,input,select,option,code,pre,svg,math,title,[contenteditable="true"],[data-noicon],.q,.stem,.otext,.stim,.expl,.expl-b,.qno';

function svg(name, kind) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('class', 'i' + (kind === 'f' || kind === 'ok' ? ' filled' : '') + ' gi');
  if (COLOR[kind]) el.style.color = COLOR[kind];
  el.innerHTML = P[name] || '';
  return el;
}

function inSkipped(node) {
  const p = node.parentElement;
  return !p || !!p.closest(SKIP);
}

function swapText(t) {
  const txt = t.nodeValue;
  let trailing = false;
  if (TRAIL_ARROW.test(txt) && t.parentElement && t.parentElement.closest('button,a,.btn')) {
    const isLast = !t.nextSibling || (t.nextSibling.nodeType === 3 && !t.nextSibling.nodeValue.trim());
    trailing = isLast;
  }
  RE.lastIndex = 0;
  if (!RE.test(txt) && !trailing) return;
  RE.lastIndex = 0;
  const frag = document.createDocumentFragment();
  let body = txt;
  if (trailing) body = txt.replace(TRAIL_ARROW, '');
  let last = 0;
  let m;
  while ((m = RE.exec(body))) {
    if (m.index > last) frag.appendChild(document.createTextNode(body.slice(last, m.index)));
    const [name, kind] = G[m[1]];
    frag.appendChild(svg(name, kind));
    last = m.index + m[0].length;
  }
  if (last < body.length) frag.appendChild(document.createTextNode(body.slice(last)));
  if (trailing) { frag.appendChild(document.createTextNode(' ')); frag.appendChild(svg('arrowRight')); }
  t.parentNode.replaceChild(frag, t);
}

export function iconize(root = document.body) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const v = n.nodeValue;
    if (!v || v.length > 4000) continue;
    RE.lastIndex = 0;
    if (RE.test(v) || (v.includes('→') && TRAIL_ARROW.test(v))) list.push(n);
  }
  for (const n of list) { if (n.parentNode && !inSkipped(n)) swapText(n); }
}

if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined' && !window.__iconize) {
  window.__iconize = true;
  const pending = new Set();
  let queued = false;
  const flush = () => { queued = false; const items = [...pending]; pending.clear(); for (const n of items) { if (n.isConnected) iconize(n.nodeType === 3 ? n.parentNode : n); } };
  const queue = (n) => { pending.add(n); if (!queued) { queued = true; requestAnimationFrame(flush); } };
  const start = () => {
    iconize(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') queue(m.target);
        else for (const n of m.addedNodes) if (n.nodeType === 1 || n.nodeType === 3) queue(n);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
}
