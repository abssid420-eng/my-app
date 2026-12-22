// The top of a student's home page, the way an app does it: one box to find a chapter or a topic, and
// four shortcuts to what is used every day. Also the keyboard for practising on a computer.
import { $, $$, esc, toBn, ic, icon } from './ui.js';

const flat = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

export const homeFindHtml = () => `<div class="home-find"><label>${ic('search')}<input id="hfQ" type="search" placeholder="অধ্যায় বা টপিক খোঁজো" autocomplete="off" enterkeyhint="search"></label><div id="hfOut" hidden></div></div>`;
// a row of shortcut tiles; a tile is [id or #link, icon, label, note, hue]
export function tilesHtml(list) {
  return `<nav class="qa-row" aria-label="শর্টকাট">${list.map(([id, ico, label, note, hue]) => (id.startsWith('#')
    ? `<a class="qa-tile" href="${id}" style="--h:${hue}"><span>${icon(ico)}</span><b>${label}</b><small>${note}</small></a>`
    : `<button type="button" class="qa-tile" data-qa="${id}" style="--h:${hue}"><span>${icon(ico)}</span><b>${label}</b><small>${note}</small></button>`)).join('')}</nav>`;
}

export function homeToolsHtml({ wrong, marked }) {
  const tile = (id, ico, label, note, hue) => `<button type="button" class="qa-tile" data-qa="${id}" style="--h:${hue}"><span>${icon(ico)}</span><b>${label}</b><small>${note}</small></button>`;
  return `<div class="home-find"><label>${ic('search')}<input id="hfQ" type="search" placeholder="অধ্যায় বা টপিক খোঁজো" autocomplete="off" enterkeyhint="search"></label><div id="hfOut" hidden></div></div>
    <nav class="qa-row" aria-label="শর্টকাট">
      ${tile('test', 'clock', 'মডেল টেস্ট', 'সময় ধরে', 220)}
      ${tile('wrong', 'refresh', 'ভুল রিভিশন', wrong ? `${toBn(wrong)}টি` : 'খালি', 8)}
      ${tile('bm', 'bookmark', 'বুকমার্ক', marked ? `${toBn(marked)}টি` : 'খালি', 40)}
      ${tile('growth', 'trophy', 'প্রোগ্রেস', 'লেভেল, ব্যাজ', 160)}
    </nav>`;
}

// chapters: [{ key, name, subject, topics }]
export function bindHomeTools({ chapters, go, testKey, openReview }) {
  const q = $('#hfQ');
  const out = $('#hfOut');
  if (!q) return;
  const rows = [];
  for (const c of chapters) {
    rows.push({ text: flat(`${c.name} ${c.subject}`), title: c.name, note: c.subject, path: `#/c/${c.key}` });
    (c.topics || []).forEach((t, i) => rows.push({ text: flat(t), title: t, note: `টপিক · ${c.name} · ${c.subject}`, path: `#/practice/${c.key}/topic-${i}` }));
  }
  const find = () => {
    const words = flat(q.value).split(' ').filter(Boolean);
    if (!words.length) { out.hidden = true; return []; }
    const hits = rows.filter((r) => words.every((w) => r.text.includes(w))).slice(0, 8);
    out.hidden = false;
    out.innerHTML = hits.length ? hits.map((r) => `<button type="button" data-go="${esc(r.path)}"><b>${esc(r.title)}</b><small>${esc(r.note)}</small></button>`).join('') : '<p>কিছু পাওয়া যায়নি। অন্য শব্দ দিয়ে দেখো।</p>';
    $$('button', out).forEach((b) => b.onclick = () => go(b.dataset.go));
    return hits;
  };
  q.oninput = find;
  q.onkeydown = (e) => { if (e.key === 'Enter') { const [first] = find(); if (first) go(first.path); } };
  $$('[data-qa]').forEach((b) => b.onclick = () => {
    const id = b.dataset.qa;
    if (id === 'test') {
      if (testKey) return go(`#/c/${testKey}/exam`);
      return $('#subjH')?.scrollIntoView({ behavior: 'smooth' }); // nothing started yet: pick a subject first
    }
    if (id === 'growth') return go('#/growth');
    openReview(id === 'bm' ? 'bm' : 'wrong');
    return go('#/review');
  });
}

// computer keyboard while practising: 1–4 (or ক খ গ ঘ as a b c d) answers, ← → moves
export function bindPracticeKeys() {
  document.addEventListener('keydown', (e) => {
    if (!location.hash.startsWith('#/practice/') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('.modal') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') return $('#next')?.click();
    if (e.key === 'ArrowLeft') return $('#prev')?.click();
    const n = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
    if (e.key.length === 1 && n >= 0) $$('#qbox .opt')[n]?.click();
    return undefined;
  });
}
