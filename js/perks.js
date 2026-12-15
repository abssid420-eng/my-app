// Shared by the course and book pages: the free app subscription that comes with a purchase, and
// the class sections (SSC, HSC, admission, skill, accessories) with the student's own class first.
import { esc, toBn } from './ui.js';

export const FREE_DAYS = 3; // the same number is written in firestore.rules (courseGiftOk)
// days of the app that come with this course or book; the owner can set it per item (0 = none)
export const freeDays = (x) => {
  const n = x && x.subDays;
  if (n === 0 || n > 0) return Math.min(365, Math.round(n));
  return x && x.type === 'accessory' ? 0 : FREE_DAYS;
};
export const freeDaysLine = (x, when) => (freeDays(x) ? `সাথে ${toBn(freeDays(x))} দিন অ্যাপ সাবস্ক্রিপশন ফ্রি${when ? ` (${when})` : ''}` : '');

export const CATS = { ssc: 'SSC', hsc: 'HSC', admission: 'ভর্তি প্রস্তুতি', skill: 'স্কিল ডেভেলপমেন্ট', junior: 'ক্লাস ৬–৯', common: 'সবার জন্য', accessory: 'এক্সেসরিজ' };
export const catOf = (x) => {
  if (x.type === 'accessory') return 'accessory';
  const l = String(x.level || '').toLowerCase();
  if (l.startsWith('class')) return 'junior';
  return CATS[l] ? l : 'common';
};
// the student's class first, then what goes with it, then the rest
export function catOrder(mine) {
  const near = { ssc: ['ssc', 'junior'], hsc: ['hsc', 'admission'], admission: ['admission', 'hsc'] }[mine] || (String(mine || '').startsWith('class') ? ['junior', 'ssc'] : []);
  return [...near, ...['ssc', 'hsc', 'admission', 'skill', 'junior', 'common', 'accessory'].filter((c) => !near.includes(c))];
}
export function catTabs(items, mine, on) {
  const have = catOrder(mine).filter((c) => items.some((x) => catOf(x) === c));
  if (have.length < 2) return '';
  return `<div class="cat-tabs">${[['', 'সব'], ...have.map((c) => [c, CATS[c]])].map(([k, n]) => `<button type="button" data-cat="${k}" class="${on === k ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>`;
}
// all of them, one block per class
export function bySection(items, mine, gridClass, card) {
  const parts = catOrder(mine).map((c) => [c, items.filter((x) => catOf(x) === c)]).filter(([, l]) => l.length);
  return parts.map(([c, l]) => `<div class="section-h cat-h"><h3>${esc(CATS[c])}</h3><span class="muted small">${toBn(l.length)}টি</span></div><div class="${gridClass}">${l.map(card).join('')}</div>`).join('');
}
