// Small shared UI helpers.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const toBn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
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
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

// Modal dialog. Returns { el, close }.
export function modal(html, { wide = false, onClose } = {}) {
  const wrap = h(`<div class="modal-back"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
    <button class="modal-x" aria-label="বন্ধ করুন">✕</button>${html}</div></div>`);
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const close = () => {
    wrap.remove();
    if (!$('.modal-back')) document.body.classList.remove('no-scroll');
    if (onClose) onClose();
  };
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  $('.modal-x', wrap).addEventListener('click', close);
  return { el: $('.modal', wrap), close };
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

export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return toBn(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
}

export function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return toBn(`${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`);
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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
    <div class="qhead">${number ? `<span class="qno">${toBn(number)}.</span>` : ''}<div class="stem">${q.stem}</div></div>
    ${q.tags ? `<div class="qtag">[${esc(q.tags)}]</div>` : ''}
    <div class="opts">${optsHtml}</div>
    ${showExpl ? explHtml(q, picked) : ''}
  </div>`;
}

export function explHtml(q, picked) {
  const ok = picked === q.ans;
  const head = picked < 0 ? '' : ok ? '<div class="verdict ok">✅ সঠিক উত্তর</div>' : `<div class="verdict bad">❌ ভুল হয়েছে। সঠিক উত্তর: (${labelsFor(q)[q.ans]})</div>`;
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
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4"/><path d="M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4"/><path d="M8 20h8"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 9h14a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-3"/><circle cx="16" cy="12" r=".6"/><path d="M6 6l9-3 1 3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z"/>',
  fire: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
};
export const icon = (name, cls = 'ico-line') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;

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
  const t = localStorage.getItem('mcqpro_theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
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