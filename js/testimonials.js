// What buyers of the Higher Math Combined Book said (real messages the owner collected), kept in
// config/featuredReviews.hm as [{ n: name, r: 'শিক্ষার্থী' | 'অভিভাবক', t: text }]. Shown on the offer page
// (#/hm) and on the two book courses. The texts stay in the buyer's own words and language.
import { esc, toBn } from './ui.js';
import { isEn } from './i18n.js';
const ROLE_EN = { 'শিক্ষার্থী': 'Student', 'অভিভাবক': 'Parent' };
// the English page shows no Bangla: each review's English, by the buyer's name as stored (a review not here
// and not already in English letters is left out of the English page)
const EN = {
  'তানভীর হাসান': ['Tanvir Hasan', 'Got the books today. Alhamdulillah, the packaging was good and the printing inside is very clear.'],
  'Arpita Saha': ['Arpita Saha', 'I used to sit with both Ketab and Ruponti and still felt some problems were being missed. Here everything is arranged by type, which makes studying much easier. Once you finish one type, you can solve the rest of that rule\'s problems on your own.'],
  'রাফিউল ইসলাম': ['Rafiul Islam', 'Good book. I ordered after seeing the free demo on the website, and got exactly what I saw.'],
  'মাহফুজুর রহমান': ['Mahfuzur Rahman', 'My son is in HSC first year. Every few days he would say his teacher wanted another writer\'s math book. After I got him this set of 4 books, he went through it himself and said every book\'s problems are here — no more separate books needed.'],
  'সাদিয়া আক্তার': ['Sadia Akter', 'The solution book\'s question numbers match the main book exactly — that\'s what I like most. Nothing is hard to find, and the steps are written just like an exam script.'],
  'Sourav Das': ['Sourav Das', 'Delivery took 3 days, but I\'m happy with the books. With the 4 books I also took the video course for the 63 exercises. When I get stuck studying alone at home, I watch the video and understand it.'],
  'মেহেদী হাসান': ['Mehedi Hasan', 'A really useful book. Every problem shows which board it came in, so revising before the exam is easier.'],
  'জুবায়ের আহমেদ': ['Jubayer Ahmed', 'The price felt a bit high at first, but 4 books plus the full video course of both papers for ৳3,498 is actually less. After I paid online the SMS came right away and the course started.'],
  'রোকসানা বেগম': ['Rokshana Begum', 'We could not keep a separate tutor at home, so I got my daughter the video course with the books. The course started as soon as the books arrived by cash on delivery. Now she understands it nicely at home.'],
  'ফারহানা ইয়াসমিন': ['Farhana Yasmin', 'Alhamdulillah, I liked it. The theory is written simply, so you can follow it even studying alone.'],
  'Nafis Iqbal': ['Nafis Iqbal', 'Six books\' math in one book — it saves a lot of time. Recommended.'],
  'অনন্যা রায়': ['Ananya Roy', 'My college teacher teaches from one book and my coaching uses another, so I was stuck in between. Since getting the combined book I follow just one. The important problems come first, so it is easy to see what matters most.'],
  'ইশতিয়াক মাহমুদ': ['Ishtiaq Mahmud', 'In an earlier exam my teacher cut marks because I wrote too few steps, even though my answer was right. The solution book gives every step in exam-script style, and that has helped a lot.'],
  'তাসনিম তাবাসসুম': ['Tasnim Tabassum', 'I first read Chapter 1 free on the website. I liked it, ordered with cash on delivery, and got the books today.'],
  'রিফাত হোসেন': ['Rifat Hossain', 'Took it for HSC second year. The 2025 and 2026 board questions are at the end, and the admission test problems are in a separate part, so I am preparing for both together.'],
  'Lamia Islam': ['Lamia Islam', 'The books are good and the print is clear. The chapter-wise exams and model tests help me check myself.'],
  'শামীমা নাসরিন': ['Shamima Nasrin', 'I was a bit worried about buying books online, but with the 7-day return and paying only after the books arrive, I ordered. My son is very happy with the books.'],
  'মাহমুদুল হাসান': ['Mahmudul Hasan', 'In a word, outstanding. No more doing the same problem again and again from different books.'],
};
const bnText = /[\u0980-\u09FF]/;
// the review as this page shows it: on the English page its English, or null when there is none
const shown = (x) => {
  if (!isEn()) return x;
  const e = EN[String(x.n || '').trim()];
  if (e) return { ...x, n: e[0], t: e[1] };
  return bnText.test(x.n + x.t) || /\b(boi|valo|ase|korsi|hoise|lagse)\b/i.test(x.t) ? null : x;
};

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

export function testimonialsHtml(list0, { title = 'শিক্ষার্থী ও অভিভাবকেরা যা বলছে', sub = 'কম্বাইন্ড বুক ও কোর্সের ক্রেতাদের কিছু মতামত', slide = false } = {}) {
  const list = (list0 || []).map(shown).filter(Boolean);
  if (!list.length) return '';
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
