// A small printable receipt for a course purchase (also "save as PDF" from the print window).
import { esc, toast, fmtDate } from './ui.js';

export function printInvoice({ no, at, name, phone, item, amount, how }) {
  const w = window.open('', '_blank');
  if (!w) return toast('ব্রাউজার নতুন জানালা আটকেছে — অনুমতি দিন', 'bad');
  const row = (k, v) => (v ? `<tr><th>${k}</th><td>${esc(String(v))}</td></tr>` : '');
  w.document.write(`<!doctype html><meta charset="utf-8"><title>রসিদ ${esc(String(no))}</title>
    <style>body{font-family:'Hind Siliguri','Noto Sans Bengali',sans-serif;max-width:620px;margin:30px auto;padding:0 18px;color:#111}h1{margin:0;font-size:24px}p{color:#555;margin:4px 0 20px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #ddd;font-size:15px}th{width:38%;color:#555;font-weight:600}.t{font-size:22px;font-weight:700}</style>
    <h1>Orbit Academy</h1><p>পেমেন্ট রসিদ</p><table>${row('রসিদ নম্বর', no)}${row('তারিখ', at ? fmtDate(at) : '')}${row('নাম', name)}${row('মোবাইল', phone)}${row('কোর্স', item)}${row('পেমেন্ট', how)}<tr><th>মোট</th><td class="t">${esc(amount)}</td></tr></table>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 400);
  return null;
}
