// Gift cards as pictures: one card for one order, or A4 sheets of a batch to cut out, to download
// or print. The QR is drawn here in the browser, so the codes are never sent to another website.
import { toast, toBn, fmtDate } from './ui.js';
import { showCode, giftWhat } from './giftcode.js';

const QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
const QR_HASH = 'sha384-mZT2gIty7ZDdOGkxfP6joZcYdMW1Jvj9dRlfpTmaJAKKXTqzygtB22k7FLe+KZC1';
const FONT = "'Hind Siliguri', 'Noto Sans Bengali', sans-serif";
const site = () => location.origin + location.pathname.replace(/[^/]*$/, '');

let lib = null;
function loadQr() {
  if (!lib) {
    lib = new Promise((ok, no) => {
      const s = document.createElement('script');
      if (QR_HASH) { s.integrity = QR_HASH; s.crossOrigin = 'anonymous'; }
      s.src = QR_LIB; s.onload = () => ok(window.qrcode);
      s.onerror = () => { s.remove(); lib = null; no(new Error('QR বানানোর যন্ত্র আনা গেল না — ইন্টারনেট দেখুন')); };
      document.head.appendChild(s);
    });
  }
  return lib;
}

// words that must fit one line get smaller until they do
function line(x, text, l, t, width, size, weight = 600) {
  let s = size;
  for (; s > 14; s -= 2) { x.font = `${weight} ${s}px ${FONT}`; if (x.measureText(text).width <= width) break; }
  x.fillText(text, l, t);
}

// one card, 1050 x 600 (credit-card shape at print quality)
function drawCard(x, qrcode, c) {
  const W = 1050; const H = 600;
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#15172b'; x.fillRect(0, 0, W, 130);
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  x.fillStyle = '#ffffff'; line(x, 'Orbit Academy', 40, 82, 600, 52, 700);
  x.fillStyle = '#f2b63d'; x.textAlign = 'right'; line(x, 'বইয়ের গিফট', W - 40, 80, 340, 38, 700); x.textAlign = 'left';
  x.fillStyle = '#15172b'; line(x, c.r === 'plan' || !c.r ? `${toBn(c.days)} দিন অ্যাপ সাবস্ক্রিপশন ফ্রি` : giftWhat(c), 40, 200, 640, 46, 700);
  x.fillStyle = '#eef1fd'; x.fillRect(40, 232, 640, 110);
  x.strokeStyle = '#15172b'; x.lineWidth = 3; x.strokeRect(40, 232, 640, 110);
  x.fillStyle = '#15172b'; x.font = '700 66px Consolas, "Courier New", monospace'; x.textAlign = 'center'; x.fillText(showCode(c.id), 360, 312); x.textAlign = 'left';
  x.fillStyle = '#c62828'; line(x, c.expires ? `মেয়াদ: ${fmtDate(c.expires)} পর্যন্ত — এরপর চলবে না` : 'মেয়াদের সীমা নেই', 40, 388, 640, 30, 700);
  x.fillStyle = '#111322';
  line(x, c.phone ? `শুধু ${c.phone} নম্বরের অ্যাকাউন্টে চলবে` : c.bound ? 'অর্ডারে দেওয়া মোবাইল নম্বরের অ্যাকাউন্টে চলবে' : 'যেকোনো একটা অ্যাকাউন্টে, একবার চলবে', 40, 434, 640, 30, 700);
  x.fillStyle = '#555b6e';
  line(x, 'অ্যাপ → ওয়ালেট → গিফট কোড-এ লেখো, অথবা QR স্ক্যান করো', 40, 480, 640, 27, 500);
  if (c.bound || c.phone) line(x, 'অ্যাকাউন্ট থাকলে বই পৌঁছালে দিন নিজে যোগ হয় — তখন কোড লাগবে না', 40, 522, 640, 26, 500);
  line(x, site().replace(/^https?:\/\//, '').replace(/\/$/, ''), 40, 570, 640, 26, 600);
  const q = qrcode(0, 'M'); q.addData(`${site()}#/gift/${c.id}`); q.make();
  const n = q.getModuleCount(); const box = 300; const cell = Math.floor(box / n); const off = (box - cell * n) / 2;
  x.fillStyle = '#000000';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(715 + off + k * cell, 180 + off + r * cell, cell, cell);
  x.strokeStyle = '#999999'; x.lineWidth = 2; x.setLineDash([10, 8]); x.strokeRect(2, 2, W - 4, H - 4); x.setLineDash([]);
}

export async function ready() {
  const qrcode = await loadQr();
  if (document.fonts) await Promise.all([500, 600, 700].map((w) => document.fonts.load(`${w} 30px "Hind Siliguri"`, 'অআ৳০১').catch(() => {})));
  return qrcode;
}
function save(canvas, name) {
  return new Promise((ok) => canvas.toBlob((b) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); ok();
  }, 'image/png'));
}

export async function cardCanvas(c) {
  const qrcode = await ready();
  const cv = document.createElement('canvas'); cv.width = 1050; cv.height = 600;
  drawCard(cv.getContext('2d'), qrcode, c);
  return cv;
}
export async function downloadCard(c) {
  try { await save(await cardCanvas(c), `orbit-card-${c.id}.png`); toast('কার্ড ডাউনলোড হলো', 'ok'); } catch (e) { toast(e.message, 'bad'); }
}

// A4 pages with ten cards each
export async function sheetCanvases(codes) {
  const qrcode = await ready();
  const pages = [];
  for (let p = 0; p * 10 < codes.length; p++) {
    const cv = document.createElement('canvas'); cv.width = 2160; cv.height = 3060;
    const x = cv.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height);
    codes.slice(p * 10, p * 10 + 10).forEach((c, i) => { x.save(); x.translate(20 + (i % 2) * 1070, 20 + Math.floor(i / 2) * 610); drawCard(x, qrcode, c); x.restore(); });
    pages.push(cv);
  }
  return pages;
}
export async function downloadSheets(codes, name) {
  try {
    const pages = await sheetCanvases(codes);
    for (const [i, cv] of pages.entries()) { await save(cv, `${name}-${i + 1}.png`); await new Promise((r) => setTimeout(r, 400)); }
    toast(`${toBn(pages.length)}টি পাতা ডাউনলোড হলো (প্রতি পাতায় ১০টা কার্ড)`, 'ok');
  } catch (e) { toast(e.message, 'bad'); }
}
export async function printSheets(codes, title) {
  try {
    const pages = await sheetCanvases(codes);
    const { printWin } = await import('./admin-tools.js');
    printWin(title, `<style>.pg{width:100%;page-break-after:always;display:block}</style>${pages.map((cv) => `<img class="pg" src="${cv.toDataURL('image/png')}" alt="">`).join('')}`);
  } catch (e) { toast(e.message, 'bad'); }
}
