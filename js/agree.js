// The checkbox the payment gateway (SSLCommerz) requires right before an order or a payment:
// it starts blank, the customer ticks it, and it links to the Terms, the Privacy Policy and the
// Return & Refund Policy (each opens in a new tab, so the form being filled is not lost).
const link = (id, name) => `<a href="/#/page/${id}" target="_blank" rel="noopener">${name}</a>`;

export const agreeHtml = () => `<label class="agree"><input type="checkbox" class="agree-cb">
  <span>আমি ${link('terms', 'শর্তাবলি')}, ${link('privacy', 'প্রাইভেসি পলিসি')} ও ${link('refund', 'রিটার্ন ও রিফান্ড পলিসি')} পড়েছি এবং মেনে নিচ্ছি।</span></label>`;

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
