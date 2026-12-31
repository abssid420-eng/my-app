// A partner's monthly statement as an A4 PDF. The pages are drawn on a canvas (the browser joins Bangla
// letters rightly there) and put into the PDF as pictures, so it saves on every phone without printing.
import { isEn } from './i18n.js';
import { toBn } from './ui.js';
import { tk, day, monthName, stateName } from './partner.js';

const L = (bn, en) => (isEn() ? en : bn);
const W = 1240; const H = 1754; const M = 90;
const FONT = '"Noto Sans Bengali","Hind Siliguri","Nirmala UI",sans-serif';

function pdfOf(jpgs) {
  const enc = new TextEncoder(); const parts = []; const at = []; let len = 0;
  const put = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; };
  const obj = (n, head, data) => { at[n] = len; put(`${n} 0 obj\n${head}`); if (data) { put('\nstream\n'); put(data); put('\nendstream'); } put('\nendobj\n'); };
  put('%PDF-1.4\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, `<</Type/Pages/Count ${jpgs.length}/Kids[${jpgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  jpgs.forEach((j, i) => {
    const n = 3 + i * 3; const c = 'q 595 0 0 842 0 0 cm /I Do Q';
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`);
    obj(n + 1, `<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>`, j);
    obj(n + 2, `<</Length ${c.length}>>`, enc.encode(c));
  });
  const x = len; const n = 3 + jpgs.length * 3;
  put(`xref\n0 ${n}\n0000000000 65535 f \n${Array.from({ length: n - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function makePdf(d) {
  await (document.fonts && document.fonts.ready);
  const pages = []; let c; let y;
  const text = (s, x, yy, size, { bold, color = '#14213d', right, max } = {}) => { c.font = `${bold ? 700 : 400} ${size}px ${FONT}`; c.fillStyle = color; c.textAlign = right ? 'right' : 'left'; let t = String(s); if (max) { while (t.length > 3 && c.measureText(t).width > max) t = `${t.slice(0, -2)}…`; } c.fillText(t, x, yy); };
  const line = (yy, color = '#d9dee6') => { c.fillStyle = color; c.fillRect(M, yy, W - 2 * M, 2); };
  const page = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); pages.push(cv); y = M + 30; };
  const X = [M, M + 190, M + 470, M + 760];
  const head = () => { [L('তারিখ', 'Date'), L('ক্রেতা', 'Buyer'), L('অবস্থা', 'Status')].forEach((t, i) => text(t, X[i], y, 24, { bold: true, color: '#5b6678' })); text(L('বইয়ের দাম', 'Books'), X[3] + 100, y, 24, { bold: true, color: '#5b6678', right: true }); text(L('কমিশন', 'Commission'), W - M, y, 24, { bold: true, color: '#5b6678', right: true }); y += 16; line(y); y += 42; };
  const room = (h, again) => { if (y + h > H - M - 40) { page(); if (again) head(); } };
  page();
  c.fillStyle = '#062b58'; c.fillRect(0, 0, W, 210);
  text('Orbit Academy', M, 95, 46, { bold: true, color: '#fff' }); text(L('পার্টনারের মাসিক হিসাব', 'Partner’s monthly statement'), M, 150, 30, { color: '#c4d6ee' }); text(monthName(d.m), W - M, 115, 40, { bold: true, color: '#febf32', right: true });
  y = 290; text(d.name, M, y, 36, { bold: true, max: 700 }); text(L(`প্রোমো কোড ${d.code}`, `Promo code ${d.code}`), W - M, y, 30, { right: true }); y += 70;
  const sum = (s) => d.rows.filter((r) => s.includes(r.st)).reduce((a, r) => a + r.amt, 0); const n = (x) => (isEn() ? String(x) : toBn(x));
  const box = [[L('মোট অর্ডার', 'Orders'), n(d.rows.length)], [L('পৌঁছানো অর্ডারের কমিশন', 'Commission, delivered'), tk(sum(['done']))], [L('চলমান', 'On the way'), tk(sum(['new', 'sent']))], [L('এই মাসে পেয়েছেন', 'Paid this month'), tk(d.pays.reduce((a, p) => a + p.amt, 0) + (d.advance || 0))]];
  for (const [k, v] of box) { text(k, M, y, 28); text(v, W - M, y, 30, { bold: true, right: true }); y += 22; line(y); y += 46; }
  y += 24; text(L('এই মাসের অর্ডার', 'Orders of this month'), M, y, 32, { bold: true }); y += 54;
  if (!d.rows.length) { text(L('এই মাসে কোনো অর্ডার নেই।', 'No orders this month.'), M, y, 26); y += 50; } else head();
  for (const r of d.rows) { room(50, true); const bnName = isEn() && /[\u0980-\u09FF]/.test(r.who); text(day(r.at), X[0], y, 25); text(bnName ? 'Student' : r.who, X[1], y, 25, { max: 260 }); text(stateName(r.st), X[2], y, 25, { color: r.st === 'done' ? '#15803d' : r.st === 'lost' ? '#b42318' : '#14213d', max: 250 }); text(tk(r.base), X[3] + 100, y, 25, { right: true }); text(r.st === 'lost' ? '–' : `${n(r.pct)}% · ${tk(r.amt)}`, W - M, y, 25, { bold: true, right: true }); y += 46; }
  if (d.pays.length || d.advance) {
    room(180); y += 40; text(L('এই মাসে পাওয়া টাকা', 'Money paid this month'), M, y, 32, { bold: true }); y += 54;
    for (const p of [...d.pays, ...(d.advance ? [{ amt: d.advance, note: L('অগ্রিম', 'Advance') }] : [])]) { room(50); text(p.at ? day(p.at) : '', X[0], y, 25); text(isEn() && /[\u0980-\u09FF]/.test(p.note || '') ? 'Commission' : p.note || L('কমিশন', 'Commission'), X[1], y, 25, { max: 620 }); text(tk(p.amt), W - M, y, 25, { bold: true, right: true }); y += 46; }
  }
  pages.forEach((cv, i) => { c = cv.getContext('2d'); line(H - 92); text(L(`${day(Date.now())} তারিখে অর্ডারের যে অবস্থা ছিল সেই হিসাব।`, `As the orders stood on ${day(Date.now())}.`), M, H - 50, 22, { color: '#5b6678' }); text(`${n(i + 1)}/${n(pages.length)}`, W - M, H - 50, 22, { color: '#5b6678', right: true }); });
  const jpgs = await Promise.all(pages.map((cv) => new Promise((ok, no) => { cv.toBlob((x) => (x ? x.arrayBuffer().then((a) => ok(new Uint8Array(a))) : no(new Error(L('PDF বানানো গেল না', 'The PDF could not be made')))), 'image/jpeg', 0.88); })));
  return pdfOf(jpgs);
}
export async function savePdf(d) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(await makePdf(d)); a.download = `orbit-partner-${d.code}-${d.m}.pdf`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
