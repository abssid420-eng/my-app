// Admin: make Facebook carousel ads — several swipeable picture cards, one product on each.
// The cards are drawn on a canvas (1080px) from the shop's own books and courses, downloaded as PNG
// files and put into Ads Manager's "Carousel" format with the headline and link written here.
// The work is kept in this browser (localStorage).
import { $, $$, esc, toBn, toast, confirmBox, ic, icon, once, compressImage } from './ui.js';
import { lpLink, bookLink } from './admin-lp.js';
import { priceNow, oldPrice } from './course-data.js';

const KEY = 'orbit_ads';
const FONT = '"Hind Siliguri", "Noto Sans Bengali", sans-serif';
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const uid = () => 's' + Math.random().toString(36).slice(2, 8);
const THEMES = {
  navy: { n: 'গাঢ় নীল', a: '#1b2a47', b: '#0c1222', glow: '#d9922e', text: '#ffffff', dim: '#b9c4da', line: '#f2b63d', cta: '#f2b63d', ctaText: '#111322' },
  blue: { n: 'রয়্যাল ব্লু', a: '#2453d6', b: '#112a75', glow: '#6d9bff', text: '#ffffff', dim: '#d3ddfb', line: '#ffd166', cta: '#ffffff', ctaText: '#112a75' },
  green: { n: 'বোর্ড সবুজ', a: '#11513f', b: '#06261d', glow: '#2fbf83', text: '#ffffff', dim: '#bfe3d3', line: '#ffd166', cta: '#ffd166', ctaText: '#06261d' },
  black: { n: 'কালো প্রিমিয়াম', a: '#1c1d22', b: '#050506', glow: '#8a6d2f', text: '#ffffff', dim: '#a9acb6', line: '#e8b44c', cta: '#e8b44c', ctaText: '#111111' },
  light: { n: 'সাদা পরিষ্কার', a: '#ffffff', b: '#e9eefb', glow: '#9db4f5', text: '#111322', dim: '#535a6e', line: '#3056d3', cta: '#3056d3', ctaText: '#ffffff' },
};
const LAYOUTS = [['book', 'বই (কভার)'], ['screen', 'স্ক্রিন/বোর্ড (স্লাইড, ভিডিও)'], ['pages', 'ভেতরের ৩টা পৃষ্ঠা'], ['full', 'বড় ছবি'], ['text', 'শুধু লেখা']];

const blank = () => ({ id: uid(), kicker: '', title: 'এখানে বড় লেখা', badge: '', layout: 'book', images: [], price: 0, mrp: 0, cta: 'অর্ডার করুন', headline: '', desc: '', url: '' });
const fresh = () => ({ brand: 'Orbit Academy', site: '', theme: 'navy', ratio: '1:1', primary: '', slides: [] });

// pictures are loaded once; one from another website that does not allow drawing is reported
const cache = new Map();
function picture(src) {
  if (!src) return Promise.resolve(null);
  if (!cache.has(src)) {
    cache.set(src, new Promise((res) => {
      const im = new Image();
      if (/^https?:/i.test(src)) im.crossOrigin = 'anonymous';
      im.onload = () => res(im); im.onerror = () => res(null);
      im.src = src;
    }));
  }
  return cache.get(src);
}

// ---------------- drawing one card ----------------
function box(x, l, t, w, h, r) {
  x.beginPath();
  x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r);
  x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
}
// break words into lines; make the letters smaller until it fits in `max` lines
function fit(x, text, width, max, size, weight = 700) {
  for (let s = size; ; s -= 3) {
    x.font = `${weight} ${s}px ${FONT}`;
    const lines = [];
    for (const part of String(text).split('\n')) {
      let line = '';
      for (const word of part.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && x.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
      }
      if (line) lines.push(line);
    }
    if ((lines.length <= max && lines.every((l) => x.measureText(l).width <= width)) || s <= 22) return { lines: lines.slice(0, max), size: s };
  }
}
// draw a picture inside a box, either filling it (cropped) or whole
function place(x, im, l, t, w, h, fill) {
  const k = fill ? Math.max(w / im.width, h / im.height) : Math.min(w / im.width, h / im.height);
  const dw = im.width * k; const dh = im.height * k;
  x.save(); x.beginPath(); x.rect(l, t, w, h); x.clip();
  x.drawImage(im, l + (w - dw) / 2, t + (h - dh) / 2, dw, dh);
  x.restore();
}
function drawnCover(x, s, l, t, w, h) {
  const g = x.createLinearGradient(l, t, l + w, t + h);
  g.addColorStop(0, '#2f63e8'); g.addColorStop(1, '#152f82');
  x.fillStyle = g; x.fillRect(l, t, w, h);
  x.fillStyle = '#ffffff'; x.textAlign = 'center';
  const f = fit(x, s.headline || s.title, w - 60, 4, Math.round(w * 0.12));
  f.lines.forEach((line, i) => x.fillText(line, l + w / 2, t + h * 0.3 + i * f.size * 1.35));
  x.textAlign = 'left';
}
async function drawCard(canvas, s, set, logo) {
  const W = 1080; const H = set.ratio === '4:5' ? 1350 : 1080;
  const th = THEMES[set.theme] || THEMES.navy;
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d');
  const ims = (await Promise.all((s.images || []).slice(0, 3).map(picture))).filter(Boolean);
  const bg = x.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, th.a); bg.addColorStop(1, th.b);
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const gl = x.createRadialGradient(0, H * 0.55, 0, 0, H * 0.55, W * 0.8);
  gl.addColorStop(0, `${th.glow}66`); gl.addColorStop(1, `${th.glow}00`);
  x.fillStyle = gl; x.fillRect(0, 0, W, H);
  x.textBaseline = 'alphabetic';

  // words at the top
  let y = 66;
  if (s.kicker) { const k = fit(x, s.kicker, W - 330, 1, 34, 500); x.fillStyle = th.dim; x.fillText(k.lines[0] || '', 64, y + 14); y += 62; }
  const big = s.layout === 'text';
  // the title keeps clear of the round badge
  const t = fit(x, s.title, W - (s.badge ? 380 : 128), big ? 5 : s.badge ? 3 : 2, big ? 112 : 74);
  if (big) y = H * 0.28;
  x.fillStyle = th.text;
  t.lines.forEach((line) => { y += t.size * 1.2; x.fillText(line, 64, y); });
  if (t.lines.length) {
    const w = x.measureText(t.lines[t.lines.length - 1]).width;
    x.strokeStyle = th.line; x.lineWidth = 9; x.lineCap = 'round';
    x.beginPath(); x.moveTo(68, y + 30); x.quadraticCurveTo(64 + w / 2, y + 14, 64 + w, y + 26); x.stroke();
  }

  // the picture in the middle
  const top = y + 66;
  const bottom = H - 180 - (s.price ? 100 : 0);
  const ah = bottom - top; const aw = W - 128;
  if (s.layout === 'screen') {
    const h = Math.min(ah - 34, aw * 0.58); const w = Math.min(aw, h / 0.58); const l = (W - w) / 2; const tp = top + (ah - 34 - h) / 2;
    x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 50; x.shadowOffsetY = 26;
    x.fillStyle = '#2b2f3a'; box(x, l, tp, w, h, 14); x.fill(); x.restore();
    x.fillStyle = '#0b0d10'; x.fillRect(l + 16, tp + 16, w - 32, h - 32);
    if (ims[0]) place(x, ims[0], l + 16, tp + 16, w - 32, h - 32, false);
    else { const f = fit(x, s.headline || s.title, w - 120, 3, 58); x.fillStyle = '#ffffff'; x.textAlign = 'center'; f.lines.forEach((line, i) => x.fillText(line, W / 2, tp + h / 2 - ((f.lines.length - 1) * f.size * 1.35) / 2 + i * f.size * 1.35 + f.size * 0.33)); x.textAlign = 'left'; }
    x.fillStyle = '#4b505e'; box(x, W / 2 - w * 0.16, tp + h, w * 0.32, 20, 8); x.fill();
  } else if (s.layout === 'book') {
    const ratio = ims[0] ? ims[0].width / ims[0].height : 0.72;
    let h = ah - 20; let w = h * ratio; if (w > aw * 0.72) { w = aw * 0.72; h = w / ratio; }
    const l = (W - w) / 2; const tp = top + (ah - h) / 2;
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 60; x.shadowOffsetX = 26; x.shadowOffsetY = 30;
    x.fillStyle = '#e8e4da'; x.fillRect(l + 14, tp + 8, w, h - 4); x.restore();
    for (let i = 3; i < 14; i += 4) { x.fillStyle = '#c9c4b8'; x.fillRect(l + w + i, tp + 10, 1.5, h - 8); }
    if (ims[0]) place(x, ims[0], l, tp, w, h, true); else drawnCover(x, s, l, tp, w, h);
    x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(l + 16, tp, 5, h);
  } else if (s.layout === 'pages') {
    const h = ah - 40; const w = Math.min(h * 0.7, aw * 0.42);
    const list = ims.length ? ims : [null, null, null];
    const n = list.length; const order = n === 3 ? [0, 2, 1] : list.map((_, i) => i);
    for (const i of order) {
      const off = i - (n - 1) / 2;
      x.save(); x.translate(W / 2 + off * w * 0.62, top + ah / 2 + Math.abs(off) * 26); x.rotate(off * 0.13);
      x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 36; x.shadowOffsetY = 18;
      x.fillStyle = '#ffffff'; box(x, -w / 2, -h / 2, w, h, 10); x.fill(); x.shadowColor = 'transparent';
      if (list[i]) place(x, list[i], -w / 2 + 10, -h / 2 + 10, w - 20, h - 20, true);
      x.restore();
    }
  } else if (s.layout === 'full') {
    x.save(); box(x, 64, top, aw, ah, 28); x.clip();
    x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(64, top, aw, ah);
    if (ims[0]) place(x, ims[0], 64, top, aw, ah, true);
    x.restore();
  }

  // round badge at the top right
  if (s.badge) {
    x.fillStyle = '#157f43'; x.beginPath(); x.arc(W - 146, 146, 96, 0, Math.PI * 2); x.fill();
    const b = fit(x, s.badge, 150, 2, 52);
    x.fillStyle = '#ffffff'; x.textAlign = 'center';
    b.lines.forEach((line, i) => x.fillText(line, W - 146, 146 - ((b.lines.length - 1) * b.size * 1.15) / 2 + i * b.size * 1.15 + b.size * 0.33));
    x.textAlign = 'left';
  }

  // price
  if (s.price) {
    x.font = `700 68px ${FONT}`; x.fillStyle = th.text;
    const p = fmtTk(s.price); const pw = x.measureText(p).width;
    const old = s.mrp > s.price ? fmtTk(s.mrp) : '';
    x.font = `500 42px ${FONT}`; const ow = old ? x.measureText(old).width + 24 : 0;
    const l = (W - pw - ow) / 2; const by = H - 190;
    x.font = `700 68px ${FONT}`; x.fillText(p, l, by);
    if (old) { x.font = `500 42px ${FONT}`; x.fillStyle = th.dim; x.fillText(old, l + pw + 24, by); x.fillRect(l + pw + 20, by - 15, ow - 16, 4); }
  }

  // foot: logo and name on the left, the button and website on the right
  const fy = H - 92;
  if (logo) { x.save(); x.beginPath(); x.arc(108, fy, 44, 0, Math.PI * 2); x.clip(); x.drawImage(logo, 64, fy - 44, 88, 88); x.restore(); }
  x.fillStyle = th.text; const br = fit(x, set.brand, 420, 1, 40); x.fillText(br.lines[0] || '', logo ? 172 : 64, fy + br.size * 0.33);
  if (s.cta) {
    x.font = `700 38px ${FONT}`;
    const w = Math.min(430, x.measureText(s.cta).width + 72); const l = W - 64 - w; const tp = fy - (set.site ? 60 : 42);
    x.fillStyle = th.cta; box(x, l, tp, w, 80, 16); x.fill();
    x.fillStyle = th.ctaText; x.textAlign = 'center'; x.fillText(s.cta, l + w / 2, tp + 53, w - 30); x.textAlign = 'left';
  }
  if (set.site) { x.font = `500 28px ${FONT}`; x.fillStyle = th.dim; x.textAlign = 'right'; x.fillText(set.site, W - 64, fy + 58, 520); x.textAlign = 'left'; }
  return { missing: (s.images || []).length > ims.length };
}

// ---------------- the page ----------------
export async function renderAds(v, { S }) {
  v.innerHTML = '<div class="spinner"></div>';
  const [products, courses, landings] = await Promise.all(['products', 'courses', 'landings'].map((c) => S.list(c).catch(() => [])));
  const prods = products.filter((p) => !p.demo);
  let set = fresh();
  try { set = { ...set, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* start again */ }
  let sel = set.slides[0] ? set.slides[0].id : null;
  const logo = await picture('icons/logo.png');
  if (document.fonts) await Promise.all([500, 700].map((w) => document.fonts.load(`${w} 40px "Hind Siliguri"`, 'অআ৳০১').catch(() => {})));
  let warned = false;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { if (!warned) { warned = true; toast('ছবি বেশি বড় — এই খসড়া ব্রাউজারে রাখা যাচ্ছে না; পেজ ছাড়ার আগে ডাউনলোড করে নিন', 'bad'); } } };
  const cur = () => set.slides.find((s) => s.id === sel);
  const tag = (url) => { if (!url) return ''; const [a, h] = url.split('#'); return `${a}${a.includes('?') ? '&' : '?'}utm_source=facebook&utm_medium=paid&utm_campaign=carousel${h !== undefined ? '#' + h : ''}`; };

  function fromProduct(p) {
    const lp = landings.find((l) => l.published && (l.pids || [])[0] === p.id);
    const off = p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
    const img = p.cover || p.image || '';
    return { ...blank(), ref: p.id, kicker: [(p.level || '').toUpperCase(), p.subject].filter(Boolean).join(' · '), title: p.title, badge: off ? `${toBn(off)}% ছাড়` : '', layout: 'book', images: img ? [img] : [], price: p.price || 0, mrp: p.mrp || 0, cta: 'অর্ডার করুন', headline: p.title, desc: `${fmtTk(p.price)} · ক্যাশ অন ডেলিভারি`, url: tag(lp ? lpLink(lp.id) : bookLink(p.id)) };
  }
  function fromCourse(c) {
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    const price = priceNow(c); const img = c.cover || '';
    return { ...blank(), kicker: [(c.level || '').toUpperCase(), c.subject].filter(Boolean).join(' · '), title: c.title, layout: 'screen', images: img ? [img] : [], price, mrp: oldPrice(c), cta: 'ভর্তি হও', headline: c.title, desc: price ? fmtTk(price) : 'ফ্রি', url: tag(`${base}#/cl/${c.id}`) };
  }

  v.innerHTML = `<div class="card"><div class="ad-set">
      <label class="field"><span>ব্র্যান্ডের নাম</span><input class="input" id="adBrand" value="${esc(set.brand)}"></label>
      <label class="field"><span>ওয়েবসাইট (ঐচ্ছিক, ছবিতে লেখা থাকবে)</span><input class="input" id="adSite" value="${esc(set.site)}"></label>
      <label class="field"><span>রং</span><select class="input" id="adTheme">${Object.entries(THEMES).map(([k, t]) => `<option value="${k}" ${set.theme === k ? 'selected' : ''}>${t.n}</option>`).join('')}</select></label>
      <label class="field"><span>ছবির মাপ</span><select class="input" id="adRatio"><option value="1:1" ${set.ratio === '1:1' ? 'selected' : ''}>বর্গ ১:১</option><option value="4:5" ${set.ratio === '4:5' ? 'selected' : ''}>লম্বা ৪:৫ (ফোনে বড় দেখায়)</option></select></label>
    </div></div>
    <div class="card"><div class="row-between"><h3 style="margin:0">স্লাইড <span id="adN"></span></h3>
      <select class="input" id="adAdd" style="max-width:320px"><option value="">+ স্লাইড যোগ করুন…</option>
        ${prods.length ? `<optgroup label="বই ও পণ্য">${prods.map((p) => `<option value="p:${esc(p.id)}">${esc(p.title)}</option>`).join('')}</optgroup>` : ''}
        ${courses.length ? `<optgroup label="কোর্স">${courses.map((c) => `<option value="c:${esc(c.id)}">${esc(c.title)}</option>`).join('')}</optgroup>` : ''}
        <option value="all">সব বই একসাথে</option><option value="blank">খালি স্লাইড</option></select></div>
      <p class="small muted">পাশে টেনে দেখুন — বিজ্ঞাপনে ঠিক এভাবে সরবে। কোনো স্লাইডে চাপ দিলে নিচে তার লেখা ও ছবি বদলাতে পারবেন।</p>
      <div class="ad-strip" id="adStrip"></div></div>
    <div id="adEdit"></div>
    <div class="card"><h3>পোস্টের লেখা (Primary text)</h3><textarea class="input" id="adPrimary" rows="3" placeholder="যেমন: HSC পরীক্ষার্থীদের জন্য আমাদের বই — ডানে সরিয়ে সবগুলো দেখুন।">${esc(set.primary)}</textarea>
      <div class="row" style="margin-top:10px;flex-wrap:wrap"><button class="btn" id="adAll">${ic('download')} সব ছবি ডাউনলোড</button><button class="btn ghost" id="adCopy">${ic('copy')} সব লেখা ও লিংক কপি</button><button class="btn ghost" id="adClear">${ic('trash')} সব মুছে নতুন</button></div>
      <details class="px-help"><summary>${ic('bulb')} Facebook-এ carousel বিজ্ঞাপন কীভাবে দেবেন</summary><ol class="steps small">
        <li>এখান থেকে সব ছবি ডাউনলোড করুন (ব্রাউজার একাধিক ফাইল নামাতে অনুমতি চাইলে দিন)।</li>
        <li><b>Ads Manager</b> → Create → উদ্দেশ্য বাছুন (বিক্রি চাইলে <b>Sales</b>, লিংকে লোক আনতে <b>Traffic</b>)।</li>
        <li>বিজ্ঞাপন ধাপে <b>Ad format → Carousel</b> বেছে প্রতিটা কার্ডে একটা করে ছবি দিন (২ থেকে ১০টা)।</li>
        <li>প্রতিটা কার্ডে এখানকার Headline, Description আর লিংক বসান; পোস্টের লেখাটা Primary text-এ দিন।</li>
        <li>স্লাইডের ক্রম ঠিক রাখতে চাইলে "Automatically show the best performing cards first" বন্ধ রাখুন।</li>
      </ol></details></div>`;

  const strip = $('#adStrip', v);
  async function paint(id) {
    const s = set.slides.find((q) => q.id === id); const cv = strip.querySelector(`[data-s="${id}"] canvas`);
    if (!s || !cv) return;
    const r = await drawCard(cv, s, set, logo);
    const w = strip.querySelector(`[data-s="${id}"] .ad-warn`); if (w) w.hidden = !r.missing;
    const n = strip.querySelector(`[data-s="${id}"] .ad-meta b`); if (n) n.textContent = s.headline || s.title;
    const d = strip.querySelector(`[data-s="${id}"] .ad-meta span`); if (d) d.textContent = s.desc;
  }
  function drawStrip() {
    $('#adN', v).textContent = set.slides.length ? `(${toBn(set.slides.length)}/১০)` : '';
    strip.innerHTML = set.slides.length ? set.slides.map((s, i) => `<figure class="ad-card ${s.id === sel ? 'on' : ''}" data-s="${s.id}"><canvas></canvas><figcaption class="ad-meta"><div><b></b><span></span></div><em>${esc(s.cta || 'দেখুন')}</em></figcaption><p class="small bad-text ad-warn" hidden>ছবিটা আনা যায়নি — ফাইল আপলোড করে দিন</p><small>স্লাইড ${toBn(i + 1)}</small></figure>`).join('') : `<div class="empty-state"><div class="big">${icon('image')}</div>উপরের তালিকা থেকে বই বা কোর্স বেছে স্লাইড যোগ করুন।</div>`;
    $$('[data-s]', strip).forEach((f) => f.onclick = () => { sel = f.dataset.s; $$('[data-s]', strip).forEach((x) => x.classList.toggle('on', x === f)); drawEdit(); });
    set.slides.forEach((s) => paint(s.id));
  }
  let timer = null;
  const changed = (all) => { keep(); clearTimeout(timer); timer = setTimeout(() => (all ? drawStrip() : paint(sel)), 250); };

  async function download(s, i) {
    const cv = document.createElement('canvas');
    await drawCard(cv, s, set, logo);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    if (!blob) throw new Error('এই স্লাইডের ছবি অন্য ওয়েবসাইটের — ফাইল আপলোড করে দিন');
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `orbit-slide-${i + 1}.png`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  function drawEdit() {
    const s = cur(); const el = $('#adEdit', v);
    if (!s) { el.innerHTML = ''; return; }
    const i = set.slides.indexOf(s);
    const f = (k, label, ph = '', type = 'text') => `<label class="field"><span>${label}</span><input class="input" type="${type}" data-f="${k}" value="${esc(String(s[k] || ''))}" placeholder="${esc(ph)}"></label>`;
    const pages = s.ref && (prods.find((p) => p.id === s.ref) || {}).previewCount;
    el.innerHTML = `<div class="card"><div class="row-between"><h3 style="margin:0">স্লাইড ${toBn(i + 1)}</h3><span class="row">
        <button class="btn small ghost" data-a="left" ${i ? '' : 'disabled'}>← আগে</button><button class="btn small ghost" data-a="right" ${i < set.slides.length - 1 ? '' : 'disabled'}>পরে →</button>
        <button class="btn small ghost" data-a="dup">${ic('copy')} কপি</button><button class="btn small ghost" data-a="del">${ic('trash')} মুছুন</button><button class="btn small" data-a="dl">${ic('download')} এই ছবি</button></span></div>
      <div class="ad-set" style="margin-top:12px">
        <label class="field"><span>ছবির ধরন</span><select class="input" data-f="layout">${LAYOUTS.map(([k, n]) => `<option value="${k}" ${s.layout === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        ${f('kicker', 'উপরের ছোট লেখা', 'যেমন: HSC · রসায়ন')}${f('title', 'বড় লেখা')}${f('badge', 'গোল ব্যাজ', 'যেমন: ২০% ছাড়')}
        ${f('price', 'দাম (০ = দেখাবে না)', '', 'number')}${f('mrp', 'আগের দাম', '', 'number')}${f('cta', 'বোতামের লেখা')}</div>
      <label class="field"><span>ছবি ${s.layout === 'pages' ? '(সর্বোচ্চ ৩টা)' : ''}</span><input type="file" accept="image/*" id="adImg" ${s.layout === 'pages' ? 'multiple' : ''}></label>
      <div class="row" style="flex-wrap:wrap">${pages ? `<button class="btn small ghost" data-a="pages">${ic('eye')} এই বইয়ের ভেতরের পৃষ্ঠা আনুন</button>` : ''}${(s.images || []).length ? '<button class="btn small ghost" data-a="noimg">ছবি সরান</button>' : ''}</div>
      <h4 style="margin:14px 0 8px">Facebook-এ ছবির নিচে যা থাকবে</h4>
      <div class="ad-set">${f('headline', 'Headline')}${f('desc', 'Description')}</div>${f('url', 'এই স্লাইডের লিংক', 'https://')}</div>`;
    $$('[data-f]', el).forEach((x) => x.oninput = () => { s[x.dataset.f] = x.type === 'number' ? Math.max(0, Math.round(+x.value || 0)) : x.value; changed(false); if (x.dataset.f === 'cta') { const c = strip.querySelector(`[data-s="${s.id}"] em`); if (c) c.textContent = x.value || 'দেখুন'; } if (x.dataset.f === 'layout') drawEdit(); });
    $('#adImg', el).onchange = async (e) => {
      try {
        const files = [...e.target.files].slice(0, s.layout === 'pages' ? 3 : 1);
        s.images = [];
        for (const file of files) s.images.push(await compressImage(file, 1080, 200000));
        changed(false); drawEdit();
      } catch (er) { toast(er.message, 'bad'); }
    };
    $$('[data-a]', el).forEach((b) => b.onclick = async () => {
      const a = b.dataset.a;
      if (a === 'dl') { try { await download(s, i); } catch (e) { toast(e.message, 'bad'); } return; }
      if (a === 'left' || a === 'right') { const j = i + (a === 'left' ? -1 : 1); [set.slides[i], set.slides[j]] = [set.slides[j], set.slides[i]]; }
      if (a === 'dup') { if (set.slides.length >= 10) return toast('সর্বোচ্চ ১০টা স্লাইড', 'bad'); const c = { ...s, id: uid(), images: [...(s.images || [])] }; set.slides.splice(i + 1, 0, c); sel = c.id; }
      if (a === 'del') { set.slides.splice(i, 1); sel = set.slides.length ? set.slides[Math.min(i, set.slides.length - 1)].id : null; }
      if (a === 'noimg') s.images = [];
      if (a === 'pages') {
        const pg = (await S.list('productPages', 'pid', s.ref).catch(() => [])).sort((m, n) => m.i - n.i).slice(0, 3);
        if (!pg.length) return toast('পৃষ্ঠা পাওয়া যায়নি', 'bad');
        s.images = pg.map((q) => q.img); s.layout = 'pages';
      }
      keep(); drawStrip(); drawEdit();
    });
  }

  $('#adAdd', v).onchange = (e) => {
    const val = e.target.value; e.target.value = '';
    if (!val) return;
    const add = val === 'blank' ? [blank()] : val === 'all' ? prods.filter((p) => p.published && !set.slides.some((s) => s.ref === p.id)).map(fromProduct)
      : val.startsWith('p:') ? [fromProduct(prods.find((p) => p.id === val.slice(2)))] : [fromCourse(courses.find((c) => c.id === val.slice(2)))];
    const room = 10 - set.slides.length;
    if (room <= 0) return toast('সর্বোচ্চ ১০টা স্লাইড', 'bad');
    if (!add.length) return toast('যোগ করার মতো নতুন বই নেই', 'bad');
    set.slides.push(...add.slice(0, room));
    sel = add[0].id; keep(); drawStrip(); drawEdit();
  };
  for (const [id, k] of [['#adBrand', 'brand'], ['#adSite', 'site'], ['#adTheme', 'theme'], ['#adRatio', 'ratio']]) $(id, v).oninput = (e) => { set[k] = e.target.value; keep(); clearTimeout(timer); timer = setTimeout(() => set.slides.forEach((s) => paint(s.id)), 250); };
  $('#adPrimary', v).oninput = (e) => { set.primary = e.target.value; keep(); };
  $('#adAll', v).onclick = once($('#adAll', v), async () => {
    if (!set.slides.length) return toast('আগে স্লাইড যোগ করুন', 'bad');
    try { for (const [i, s] of set.slides.entries()) { await download(s, i); await new Promise((r) => setTimeout(r, 500)); } toast(`${toBn(set.slides.length)}টি ছবি ডাউনলোড হলো`, 'ok'); } catch (e) { toast(e.message, 'bad'); }
    return null;
  });
  $('#adCopy', v).onclick = async () => {
    const text = `Primary text:\n${set.primary}\n\n${set.slides.map((s, i) => `স্লাইড ${i + 1}\nHeadline: ${s.headline || s.title}\nDescription: ${s.desc}\nলিংক: ${s.url}`).join('\n\n')}`;
    try { await navigator.clipboard.writeText(text); toast('কপি হয়েছে', 'ok'); } catch { toast('কপি করা গেল না', 'bad'); }
  };
  $('#adClear', v).onclick = async () => { if (!(await confirmBox('সব স্লাইড মুছে নতুন করে শুরু করবেন?', 'মুছুন'))) return; set = { ...fresh(), brand: set.brand, site: set.site }; sel = null; keep(); renderAds(v, { S }); };
  drawStrip(); drawEdit();
}
