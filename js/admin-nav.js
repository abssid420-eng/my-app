// Finding one's way in the admin panel: a search box and folding groups in the menu, big "quick work"
// buttons on the dashboard, and a bottom bar on phones.
import { $$, esc, ic, toBn } from './ui.js';

const CLOSED = 'orbit_admin_closed';
const closed = () => { try { return new Set(JSON.parse(localStorage.getItem(CLOSED) || '[]')); } catch { return new Set(); } };
let query = '';

const QUICK = [
  ['content', 'গেম ও কন্টেন্ট', 170],
  ['studio', 'লাইভ অ্যানালিটিক্স', 200],
  ['missed', 'ভুল প্রশ্ন', 15],
  ['counsel', 'কাউন্সেলিং', 320],
  ['xp', 'XP-র নিয়ম', 45],
  ['exams', 'পরীক্ষা অনুমোদন', 40],
  ['advice', 'পরামর্শ', 285],
  ['chapters', 'প্রশ্ন আপলোড', 215], ['courses', 'কোর্স', 265], ['shop', 'অর্ডার', 25], ['money', 'রিচার্জ ও টাকা', 150],
  ['students', 'ছাত্র', 195], ['tickets', 'টিকেট', 340], ['push', 'নোটিফিকেশন', 45], ['pages', 'ওয়েবসাইট', 100],
];
const BAR = [['dash', 'হোম'], ['chapters', 'প্রশ্ন'], ['shop', 'অর্ডার'], ['students', 'ছাত্র']];

const item = (nav, id) => nav.flatMap(([, items]) => items).find((x) => x[0] === id);
const badge = (badges, id) => (badges[id] ? `<span class="nbadge">${toBn(badges[id])}</span>` : '');

export function drawMenu(side, { nav, tab, badges, can, open }) {
  const shut = closed();
  const typed = document.activeElement && document.activeElement.id === 'sideFind';
  side.innerHTML = `<label class="side-find">${ic('search')}<input id="sideFind" type="search" placeholder="মেনু খোঁজো" autocomplete="off" value="${esc(query)}"></label>${nav.map(([g, items]) => {
    const vis = items.filter((it) => can(it[0]));
    if (!vis.length) return '';
    const isOpen = !shut.has(g) || vis.some((it) => it[0] === tab);
    const waiting = vis.reduce((a, it) => a + (badges[it[0]] || 0), 0);
    return `<section class="side-sec ${isOpen ? '' : 'shut'}"><button type="button" class="side-g" data-g="${esc(g)}" aria-expanded="${isOpen}"><span>${g}</span>${!isOpen && waiting ? `<span class="nbadge">${toBn(waiting)}</span>` : ''}<i></i></button>
      ${vis.map(([id, , l, d]) => { const it = item(nav, id); return `<button data-t="${id}" class="${id === tab ? 'on' : ''}" title="${esc(d)}" data-find="${esc(`${l} ${d} ${g}`.toLowerCase())}"><span class="e">${ic(it[1])}</span><span class="l">${l}</span>${badge(badges, id)}</button>`; }).join('')}</section>`;
  }).join('')}<p class="side-none" hidden>এই নামে কোনো মেনু নেই।</p>`;
  const find = side.querySelector('#sideFind');
  const filter = () => {
    query = find.value;
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let any = false;
    side.querySelectorAll('.side-sec').forEach((sec) => {
      let shown = 0;
      sec.querySelectorAll('[data-t]').forEach((b) => { b.hidden = !words.every((w) => b.dataset.find.includes(w)); if (!b.hidden) shown += 1; });
      sec.classList.toggle('finding', !!words.length);
      sec.hidden = !shown;
      any = any || !!shown;
    });
    side.querySelector('.side-none').hidden = any;
  };
  find.oninput = filter;
  find.onkeydown = (e) => { if (e.key === 'Enter') side.querySelector('.side-sec:not([hidden]) [data-t]:not([hidden])')?.click(); };
  if (query) filter();
  if (typed) { find.focus(); find.setSelectionRange(find.value.length, find.value.length); }
  $$('[data-t]', side).forEach((b) => b.onclick = () => { query = ''; open(b.dataset.t); });
  $$('[data-g]', side).forEach((b) => b.onclick = () => {
    const now = closed();
    const sec = b.parentElement;
    sec.classList.toggle('shut');
    if (sec.classList.contains('shut')) now.add(b.dataset.g); else now.delete(b.dataset.g);
    b.setAttribute('aria-expanded', String(!sec.classList.contains('shut')));
    try { localStorage.setItem(CLOSED, JSON.stringify([...now])); } catch { /* private mode */ }
  });
}

export function quickGrid(el, { nav, badges, can, open }) {
  const list = QUICK.filter(([id]) => can(id) && item(nav, id));
  if (!list.length) return;
  const box = document.createElement('nav');
  box.className = 'quick-grid';
  box.setAttribute('aria-label', 'দ্রুত কাজ');
  box.innerHTML = list.map(([id, label, hue]) => `<button type="button" data-q="${id}" style="--h:${hue}"><span>${ic(item(nav, id)[1])}</span><b>${label}</b>${badge(badges, id)}</button>`).join('');
  el.prepend(box);
  $$('[data-q]', box).forEach((b) => b.onclick = () => open(b.dataset.q));
}

export function bottomBar({ nav, tab, badges, can, open, menu }) {
  let bar = document.querySelector('.abar');
  if (!bar) { bar = document.createElement('nav'); bar.className = 'abar'; document.body.appendChild(bar); }
  const list = BAR.filter(([id]) => can(id) && item(nav, id));
  bar.innerHTML = `${list.map(([id, label]) => `<button type="button" data-b="${id}" class="${id === tab ? 'on' : ''}">${ic(item(nav, id)[1])}<small>${label}</small>${badge(badges, id)}</button>`).join('')}<button type="button" data-b="">${ic('menu')}<small>সব মেনু</small></button>`;
  $$('[data-b]', bar).forEach((b) => b.onclick = (e) => { e.stopPropagation(); if (b.dataset.b) open(b.dataset.b); else menu(); });
}

// a friendly line on top of the dashboard
export function greet(el) {
  const now = new Date();
  const h = new Date(now.getTime() + 216e5).getUTCHours();
  const hello = h < 5 ? 'শুভ রাত্রি' : h < 12 ? 'শুভ সকাল' : h < 17 ? 'শুভ দুপুর' : 'শুভ সন্ধ্যা';
  const day = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'][now.getDay()];
  const box = document.createElement('div');
  box.className = 'a-hello';
  box.innerHTML = `<b>${hello}</b><small>${day}, ${toBn(`${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`)}</small>`;
  el.prepend(box);
}

// every table gets its column names on the cells, so a phone can show each row as a small card
export function watchTables(root) {
  if (!root || root.dataset.tables) return;
  root.dataset.tables = '1';
  const label = () => root.querySelectorAll('table.tbl, table.table').forEach((t) => {
    const heads = [...t.querySelectorAll('tr:first-child th')].map((th) => th.textContent.trim());
    if (heads.length < 3) return;
    t.classList.add('stack');
    t.querySelectorAll('tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (td.tagName === 'TD' && !td.dataset.label) td.dataset.label = heads[i] || ''; }));
  });
  let due = 0;
  new MutationObserver(() => { if (due) return; due = requestAnimationFrame(() => { due = 0; label(); }); }).observe(root, { childList: true, subtree: true });
  label();
}

// a box to find a student by name or number, and the latest orders and sign-ups
export async function dashExtras(el, { students, openStudent, orders, open, can }) {
  if (!can('students')) return;
  const find = document.createElement('div');
  find.className = 'a-find';
  find.innerHTML = `<label>${ic('search')}<input id="aFind" type="search" placeholder="ছাত্রের নাম বা মোবাইল লেখো" autocomplete="off"></label><div class="a-hits" hidden></div>`;
  el.prepend(find);
  const out = find.querySelector('.a-hits');
  let list = null;
  find.querySelector('input').oninput = async (e) => {
    const q = e.target.value.trim().toLowerCase();
    if (q.length < 2) { out.hidden = true; return; }
    list = list || await students().catch(() => []);
    const hits = list.filter((u) => `${u.name || ''} ${u.phone || ''} ${u.email || ''}`.toLowerCase().includes(q)).slice(0, 6);
    out.hidden = false;
    out.innerHTML = hits.length ? hits.map((u, i) => `<button type="button" data-h="${i}"><b>${esc(u.name || '—')}</b><small>${esc(u.phone || u.email || '')}</small></button>`).join('') : '<p>কাউকে পাওয়া যায়নি।</p>';
    $$('[data-h]', out).forEach((b) => b.onclick = () => openStudent(hits[+b.dataset.h]));
  };
  const box = document.createElement('div');
  box.className = 'a-latest';
  el.appendChild(box);
  const [us, os] = await Promise.all([students().catch(() => []), can('shop') ? orders().catch(() => []) : []]);
  list = us;
  const day = (t) => (t ? toBn(`${new Date(t).getDate()}/${new Date(t).getMonth() + 1}`) : '');
  const newest = (a) => [...a].sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)).slice(0, 5);
  const block = (title, tab, rows) => `<div class="card"><div class="row-between"><h3>${title}</h3><button type="button" class="linkbtn small" data-all="${tab}">সব দেখুন</button></div>${rows || '<p class="muted small">এখনো কিছু নেই।</p>'}</div>`;
  box.innerHTML = block('নতুন ছাত্র', 'students', newest(us).map((u, i) => `<button type="button" class="a-row" data-u="${i}"><i>${esc((u.name || '?').trim().slice(0, 1))}</i><span><b>${esc(u.name || '—')}</b><small>${esc(u.phone || u.email || '')}</small></span><em>${day(u.createdAt)}</em></button>`).join(''))
    + (can('shop') ? block('সাম্প্রতিক অর্ডার', 'shop', newest(os).map((o) => `<div class="a-row"><i>${ic('book')}</i><span><b>${esc(o.name || '—')}</b><small>${esc(o.title || '')}</small></span><em>৳${toBn(Math.round(o.total || 0))}</em></div>`).join('')) : '');
  const top = newest(us);
  $$('[data-u]', box).forEach((b) => b.onclick = () => openStudent(top[+b.dataset.u]));
  $$('[data-all]', box).forEach((b) => b.onclick = () => open(b.dataset.all));
}
