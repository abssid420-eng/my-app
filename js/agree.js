// The checkbox the payment gateway (SSLCommerz) requires right before an order or a payment:
// it starts blank, the customer ticks it, and it links to the Terms, the Privacy Policy and the
// Return & Refund Policy (each opens in a new tab, so the form being filled is not lost).
import { isEn } from './i18n.js';

const link = (id, name) => `<a href="/#/page/${id}" target="_blank" rel="noopener">${name}</a>`;

// in English the sentence's order differs, so it is written whole (the page translator would not reorder it)
// pre = ticked from the start (cash on delivery only: no gateway is involved there)
export const agreeHtml = (pre) => `<label class="agree"><input type="checkbox" class="agree-cb"${pre ? ' checked' : ''}>
  ${isEn() ? `<span data-notr>I accept the ${link('terms', 'Terms')}, ${link('privacy', 'Privacy')} and ${link('refund', 'Refund Policy')}</span>`
    : `<span>${link('terms', 'শর্তাবলি')}, ${link('privacy', 'প্রাইভেসি')} ও ${link('refund', 'রিফান্ড পলিসি')} মেনে নিচ্ছি</span>`}</label>`;

// true when ticked; otherwise the box is highlighted and the student is told why nothing happened
export function agreed(scope, toast) {
  const box = scope && scope.querySelector('.agree');
  if (!box) return true;
  if (box.querySelector('.agree-cb').checked) { box.classList.remove('agree-need'); return true; }
  box.classList.add('agree-need');
  box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (toast) toast('আগে শর্তাবলি, প্রাইভেসি ও রিফান্ড পলিসিতে টিক দাও', 'bad');
  return false;
}
// clicking the box after a warning clears the warning
export function bindAgree(scope) {
  const box = scope && scope.querySelector('.agree');
  if (box) box.querySelector('.agree-cb').addEventListener('change', () => box.classList.remove('agree-need'));
}
