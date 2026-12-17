// The receipt of a payment or an order: shown on the screen, saved as a picture (works on every phone)
// or printed / saved as PDF. Drawn on a canvas so the Bangla text looks the same everywhere.
import { esc, toast, toBn, modal, ic, fmtDate } from './ui.js';
import { ORG } from './config.js';

const W = 800;
const NAVY = '#0b2b55';
const GOLD = '#f2b632';
const FONT = "'Hind Siliguri', 'Noto Sans Bengali', sans-serif";
// a number is written as taka; a text (already formatted) is kept as it is
const tk = (n) => (typeof n === 'number' ? `৳${toBn(Math.round(n).toLocaleString('en-IN'))}` : String(n == null ? '' : n));

const picture = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

// splits a long line so that it fits the width
function wrap(c, text, width) {
  const out = [];
  let line = '';
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (c.measureText(next).width > width && line) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}

// r: { no, at, name, phone, items: [[label, amount]], total, how, trx, paid }
export async function drawReceipt(r) {
  const logo = await picture('icons/logo-192.png');
  try { await Promise.all([document.fonts.load(`700 30px ${FONT}`), document.fonts.load(`400 24px ${FONT}`)]); } catch (e) { /* the system font will do */ }
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `500 24px ${FONT}`;
  const items = (r.items || []).map(([label, amount]) => ({ lines: wrap(probe, label, 500), amount }));
  const info = [['রসিদ নম্বর', r.no], ['তারিখ', r.at ? fmtDate(r.at) : ''], ['নাম', r.name], ['মোবাইল', r.phone], ['পেমেন্ট', r.how], ['ট্রানজেকশন আইডি', r.trx]].filter(([, v]) => v);
  const H = 200 + info.length * 44 + 70 + items.reduce((a, x) => a + x.lines.length * 34 + 20, 0) + 300;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  const text = (t, x, y, { size = 24, weight = 400, color = '#16213a', align = 'left' } = {}) => { c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.fillText(String(t), x, y); };
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, H);
  c.fillStyle = NAVY;
  c.fillRect(0, 0, W, 160);
  c.fillStyle = GOLD;
  c.fillRect(0, 160, W, 6);
  if (logo) { c.fillStyle = '#fff'; c.beginPath(); c.arc(90, 80, 46, 0, 7); c.fill(); c.drawImage(logo, 52, 42, 76, 76); }
  text('Orbit Academy', 156, 74, { size: 36, weight: 700, color: '#fff' });
  text('পেমেন্ট রসিদ', 156, 114, { size: 24, color: GOLD, weight: 600 });
  const paid = r.paid !== false;
  const tone = paid ? '#3ddc84' : GOLD;
  c.strokeStyle = tone;
  c.lineWidth = 3;
  c.strokeRect(W - 200, 52, 160, 56);
  text(paid ? 'পরিশোধিত' : 'বাকি', W - 120, 90, { size: 28, weight: 700, color: tone, align: 'center' });
  let y = 214;
  for (const [k, v] of info) {
    text(k, 44, y, { color: '#64748b' });
    text(v, W - 44, y, { weight: 600, align: 'right' });
    y += 44;
  }
  y += 10;
  c.fillStyle = '#f1f5fb';
  c.fillRect(28, y - 26, W - 56, 48);
  text('বিবরণ', 44, y + 7, { weight: 700 });
  text('টাকা', W - 44, y + 7, { weight: 700, align: 'right' });
  y += 62;
  for (const it of items) {
    text(it.amount === null || it.amount === undefined ? '' : tk(it.amount), W - 44, y, { weight: 600, align: 'right' });
    for (const line of it.lines) { text(line, 44, y, { weight: 500 }); y += 34; }
    y += 6;
    c.fillStyle = '#e3e8f2';
    c.fillRect(44, y - 24, W - 88, 1);
    y += 14;
  }
  y += 16;
  c.fillStyle = NAVY;
  c.fillRect(28, y - 34, W - 56, 66);
  text(paid ? 'মোট পরিশোধ' : 'মোট দিতে হবে', 48, y + 8, { size: 28, weight: 700, color: '#fff' });
  text(tk(r.total), W - 48, y + 9, { size: 34, weight: 700, color: GOLD, align: 'right' });
  y += 92;
  text('ধন্যবাদ! কোনো প্রশ্ন থাকলে যোগাযোগ করুন।', W / 2, y, { align: 'center', weight: 600 });
  text(`ফোন/WhatsApp ${toBn(ORG.phone)}${ORG.email ? `  ·  ${ORG.email}` : ''}`, W / 2, y + 36, { size: 20, color: '#64748b', align: 'center' });
  c.font = `400 19px ${FONT}`;
  wrap(c, ORG.address, W - 120).forEach((line, i) => text(line, W / 2, y + 68 + i * 28, { size: 19, color: '#64748b', align: 'center' }));
  text('orbitacademyonline.com', W / 2, H - 22, { size: 19, color: NAVY, weight: 700, align: 'center' });
  return cv;
}

export async function showReceipt(r) {
  let url;
  try { url = (await drawReceipt(r)).toDataURL('image/png'); } catch (e) { toast('রসিদ বানানো গেল না', 'bad'); return; }
  const file = `orbit-receipt-${String(r.no).replace(/[^\w-]+/g, '').slice(0, 30) || 'x'}.png`;
  const md = modal(`<h2>${ic('file')} রসিদ</h2><img class="rc-view" src="${url}" alt="রসিদ ${esc(String(r.no))}">
    <div class="row-end"><button type="button" class="btn ghost" id="rcPrint">PDF / প্রিন্ট</button><a class="btn" download="${file}" href="${url}">${ic('download')} ডাউনলোড</a></div>`);
  md.el.querySelector('#rcPrint').onclick = () => {
    const w = window.open('', '_blank');
    if (!w) return toast('ব্রাউজার নতুন জানালা আটকেছে — অনুমতি দিন', 'bad');
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${file}</title><style>body{margin:0;text-align:center}img{max-width:100%}@page{margin:10mm}</style><img src="${url}" onload="setTimeout(function(){print()},300)">`);
    w.document.close();
    return null;
  };
}

// the admin and course screens call this with one item
export function printInvoice({ no, at, name, phone, item, amount, how }) {
  return showReceipt({ no, at, name, phone, items: [[item || 'পেমেন্ট', amount]], total: amount, how, paid: true });
}
