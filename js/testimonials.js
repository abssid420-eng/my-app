// What buyers of the Higher Math Combined Book said (real messages the owner collected), kept in
// config/featuredReviews.hm as [{ n: name, r: 'শিক্ষার্থী' | 'অভিভাবক', t: text }]. Shown on the offer page
// (#/hm) and on the two book courses. The texts stay in the buyer's own words and language.
import { esc, toBn } from './ui.js';
import { isEn } from './i18n.js';
const ROLE_EN = { 'শিক্ষার্থী': 'Student', 'অভিভাবক': 'Parent' };

let cache = null;
export async function featured(S) {
  if (cache) return cache;
  try { const d = await S.getOne('config', 'featuredReviews'); cache = ((d && d.hm) || []).filter((x) => x && x.n && x.t); } catch { cache = []; }
  return cache;
}

const COL = ['#6d5df6', '#e4572e', '#2a9d8f', '#3a6ea5', '#d4a017', '#8e44ad', '#c0392b'];
const card = (x, i) => `<figure class="tm-card${i >= 6 ? ' tm-more' : ''}">
    <blockquote><span class="tm-q" aria-hidden="true">“</span>${esc(x.t)}</blockquote>
    <figcaption><i class="tm-av" style="background:${COL[i % COL.length]}" aria-hidden="true">${esc([...x.n.trim()][0] || '?')}</i>
      <span><b>${esc(x.n)}</b><small>${esc(isEn() ? (ROLE_EN[x.r || 'শিক্ষার্থী'] || x.r) : (x.r || 'শিক্ষার্থী'))}</small></span></figcaption>
  </figure>`;

export function testimonialsHtml(list, { title = 'শিক্ষার্থী ও অভিভাবকেরা যা বলছে', sub = 'কম্বাইন্ড বুক ও কোর্সের ক্রেতাদের কিছু মতামত', slide = false } = {}) {
  if (!list || !list.length) return '';
  // the course page: one sliding row, every card the same height, arrows on a computer
  if (slide) {
    const en = isEn();
    return `<div class="tm tm-slide">
    <div class="tm-hd"><span><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</span>
      <span class="tm-nav"><button type="button" data-tm-go="-1" aria-label="${en ? 'Previous' : 'আগের'}">‹</button><button type="button" data-tm-go="1" aria-label="${en ? 'Next' : 'পরের'}">›</button></span></div>
    <div class="tm-row" data-notr>${list.map((x, i) => card(x, i).replace(' tm-more', '')).join('')}</div>
    <p class="tm-hint">${en ? `${list.length} reviews · swipe to read more` : `${toBn(list.length)}টি মতামত · সরিয়ে আরও পড়ো`}</p>
  </div>`;
  }
  const rest = Math.max(0, list.length - 6);
  return `<div class="tm">
    <div class="tm-hd"><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div>
    <div class="tm-grid" data-notr>${list.map(card).join('')}</div>
    ${rest ? `<button type="button" class="tm-btn" data-tm-more>আরও ${toBn(rest)}টি মতামত দেখো</button>` : ''}
  </div>`;
}

// the "show more" button opens the rest
export function wireTestimonials(root) {
  for (const b of root.querySelectorAll('[data-tm-more]')) {
    const more = b.textContent; const box = b.closest('.tm');
    b.onclick = () => { const open = box.classList.toggle('tm-open'); b.textContent = open ? (isEn() ? 'Show less' : 'কম দেখাও') : more; if (!open) box.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  }
  for (const b of root.querySelectorAll('[data-tm-go]')) {
    const row = b.closest('.tm').querySelector('.tm-row');
    b.onclick = () => { const w = (row.querySelector('.tm-card') || row).getBoundingClientRect().width + 14; row.scrollBy({ left: Number(b.dataset.tmGo) * w, behavior: 'smooth' }); };
  }
}
