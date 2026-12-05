// What makes a visitor from a Facebook ad trust the shop:
// - real success stories of students (photo, result, a few words, optional video) — added by the
//   admin only with the student's/parent's permission
// - "someone from Khulna bought this a few minutes ago" — from real orders only (first letter of
//   the name and the district; nothing else)
import { esc, toBn, openVideo } from './ui.js';

let S = null;
let cfg = {};
export const setTrust = (store, settings) => { S = store; cfg = settings || {}; };
const ytId = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ''; };

// ---------------- success stories ----------------
let storyCache = null;
export async function stories() {
  if (!storyCache) storyCache = await S.list('stories', 'published', true).then((l) => l.sort((a, b) => (b.at || 0) - (a.at || 0))).catch(() => []);
  return storyCache;
}
export async function storiesSection(el, title = 'আমাদের ছাত্রদের সাফল্য') {
  if (!el || !S) return;
  const list = await stories();
  if (!list.length || !document.body.contains(el)) { if (el) el.innerHTML = ''; return; }
  el.innerHTML = `<section class="st-sec"><span class="lpg-tag">সত্যিকারের গল্প</span><h2>${esc(title)}</h2>
    <div class="st-row">${list.slice(0, 12).map((s) => `<article class="st-card">
      <div class="st-top">${s.photo ? `<img src="${esc(s.photo)}" alt="" loading="lazy">` : `<span class="st-av">${esc((s.name || '?').trim()[0] || '?')}</span>`}<div><b>${esc(s.name || '')}</b><small>${esc(s.school || '')}</small></div></div>
      ${s.result ? `<div class="st-res">🏆 ${esc(s.result)}</div>` : ''}
      ${s.text ? `<p>“${esc(s.text)}”</p>` : ''}
      ${ytId(s.video) ? `<button class="st-vid" data-v="${esc(s.video)}" style="background-image:url('https://img.youtube.com/vi/${ytId(s.video)}/mqdefault.jpg')"><span>▶</span></button>` : ''}
    </article>`).join('')}</div></section>`;
  el.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => openVideo(b.dataset.v, 'ছাত্রের কথা'));
}

// ---------------- "just bought" popups ----------------
// the order writes buys/{id} = {n: first letter, d: district, t: book title, at}
export function buyNote(name, district, title) {
  const n = String(name || '').trim();
  return { n: n ? n[0] + '.' : '', d: String(district || '').trim().slice(0, 30), t: String(title || '').slice(0, 50), at: Date.now() };
}
let popT = null;
export async function startBuyPopups() {
  if (!S || cfg.buyPop === false || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  stopBuyPopups();
  let list = [];
  try { list = (await S.recent('buys', 12)).filter((b) => Date.now() - (b.at || 0) < 3 * 86400000); } catch { return; }
  if (!list.length) return;
  let i = 0, shown = 0;
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${toBn(Math.max(1, m))} মিনিট আগে` : m < 1440 ? `${toBn(Math.round(m / 60))} ঘণ্টা আগে` : `${toBn(Math.round(m / 1440))} দিন আগে`; };
  const show = () => {
    if (!/^#\/(shop|book|lp|cart)/.test(location.hash) || shown >= 4) return stopBuyPopups();
    const b = list[i++ % list.length]; shown++;
    const el = document.createElement('div');
    el.className = 'buy-pop';
    el.innerHTML = `<span>🛒</span><div><b>${esc(b.d || 'একজন')}${b.n ? ' থেকে ' + esc(b.n) : ''}</b> কিনেছেন<small>${esc(b.t)} · ${ago(b.at)}</small></div>`;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('out'), 5200);
    setTimeout(() => el.remove(), 5800);
  };
  popT = setInterval(show, 16000);
  setTimeout(show, 6000);
}
export function stopBuyPopups() { if (popT) clearInterval(popT); popT = null; }
