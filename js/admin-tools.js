// Admin tools: printable invoices / packing slips, CSV (opens in Excel) downloads, the monthly report.
// Everything is made in the browser from data the admin already sees; nothing is sent anywhere.
import { esc, toBn, toast } from './ui.js';

const tk = (n) => `৳${toBn(Math.round(n || 0))}`;
const dt = (t) => (t ? new Date(t).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const PAY = { cod: 'ক্যাশ অন ডেলিভারি', wallet: 'ওয়ালেটে পেইড', advance: 'অ্যাডভান্স (বিকাশ/নগদ)' };

export function printWin(title, body) {
  const w = window.open('', '_blank');
  if (!w) { toast('পপ-আপ আটকানো — ব্রাউজারে এই সাইটের পপ-আপ চালু করুন', 'bad'); return; }
  w.document.write(`<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body{font-family:'Noto Sans Bengali','Hind Siliguri',system-ui,sans-serif;color:#111;margin:0;padding:18px;font-size:13px}
    .inv{border:1.5px solid #111;border-radius:10px;padding:14px 16px;margin:0 0 16px;page-break-inside:avoid}
    .top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px dashed #999;padding-bottom:8px;margin-bottom:8px}
    .brand{font-size:18px;font-weight:800}.code{font-size:16px;font-weight:800;letter-spacing:1px;border:1.5px solid #111;padding:2px 8px;border-radius:6px}
    table{width:100%;border-collapse:collapse;margin:6px 0}th,td{border-bottom:1px solid #ddd;padding:5px 4px;text-align:left}th:last-child,td:last-child{text-align:right}
    .sum td{border:0;padding:2px 4px}.big{font-size:16px;font-weight:800}.cod{margin-top:8px;padding:8px;border:2px solid #111;border-radius:8px;text-align:center;font-size:17px;font-weight:800}
    .muted{color:#555}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}.box{border:1px solid #ccc;border-radius:8px;padding:8px}.box b{display:block;font-size:18px}
    h1{margin:0 0 4px}h2{margin:18px 0 6px;font-size:15px}@media print{body{padding:0}.noprint{display:none}}</style></head><body>
    <button class="noprint" id="pb" style="padding:8px 14px;margin-bottom:12px">প্রিন্ট করুন</button>${body}</body></html>`);
  w.document.close();
  const pb = w.document.getElementById('pb'); if (pb) pb.onclick = () => w.print();
  setTimeout(() => { try { w.focus(); w.print(); } catch { /* the button is there */ } }, 400);
}

// one invoice / packing slip per order (several on one print)
export function printInvoices(orders, brand = 'Orbit Academy') {
  if (!orders.length) return toast('প্রিন্ট করার মতো অর্ডার নেই', 'bad');
  const body = orders.map((o) => {
    const items = Array.isArray(o.items) && o.items.length ? o.items : [{ title: o.title, qty: o.qty, price: o.price }];
    const collect = o.payment === 'cod' || (o.payment === 'advance' && !o.advOk) ? o.total : 0;
    return `<div class="inv"><div class="top"><div><div class="brand">${esc(brand)}</div><div class="muted">বই ও পড়াশোনার সাথী · ${dt(o.createdAt)}</div></div><div class="code">${o.no ? `${esc(o.no)}<br><small>` : ''}${esc(o.code || String(o.id).slice(-8).toUpperCase())}${o.no ? '</small>' : ''}</div></div>
      <div><b>প্রাপক:</b> ${esc(o.name || '')} · <b>${esc(o.phone || '')}</b><br>${esc(o.address || '')}, ${esc(o.district || '')}</div>
      <table><thead><tr><th>বই</th><th>সংখ্যা</th><th>দাম</th><th>মোট</th></tr></thead><tbody>${items.map((i) => `<tr><td>${esc(i.title || '')}</td><td>${toBn(i.qty || 1)}</td><td>${tk(i.price)}</td><td>${tk((i.price || 0) * (i.qty || 1))}</td></tr>`).join('')}</tbody></table>
      <table class="sum"><tr><td>বইয়ের দাম</td><td>${tk(o.subtotal)}</td></tr>${o.discount ? `<tr><td>কুপন ছাড় (${esc(o.coupon || '')})</td><td>−${tk(o.discount)}</td></tr>` : ''}${o.pgift ? `<tr><td>🎁 গিফট: ${esc(o.pgift)}</td><td>ফ্রি</td></tr>` : ''}<tr><td>ডেলিভারি</td><td>${o.delivery ? tk(o.delivery) : 'ফ্রি'}</td></tr><tr class="big"><td>মোট</td><td>${tk(o.total)}</td></tr></table>
      <div class="muted">পেমেন্ট: ${PAY[o.payment] || esc(o.payment || '')}${o.trx ? ` · TrxID ${esc(o.trx)}` : ''}</div>
      <div class="cod">${collect ? `ডেলিভারিতে নিতে হবে: ${tk(collect)}` : 'টাকা পেইড — কিছু নিতে হবে না'}</div></div>`;
  }).join('');
  printWin(`ইনভয়েস (${toBn(orders.length)})`, body);
}

// CSV with a BOM so Excel shows Bangla correctly
export function downloadCSV(name, header, rows) {
  const cell = (v) => { let s = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?[\d.]+$/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = '﻿' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function ordersCSV(orders) {
  downloadCSV(`orders-${new Date().toISOString().slice(0, 10)}.csv`,
    ['তারিখ', 'অর্ডার নম্বর', 'নাম', 'মোবাইল', 'জেলা', 'ঠিকানা', 'বই', 'সংখ্যা', 'বইয়ের দাম', 'ছাড়', 'কুপন', 'ডেলিভারি', 'মোট', 'পেমেন্ট', 'অবস্থা', 'উৎস', 'কুরিয়ার ট্র্যাকিং', 'ধরন'],
    orders.map((o) => [new Date(o.createdAt || 0).toLocaleString('en-GB'), o.code || o.id, o.name, o.phone, o.district, o.address, (o.items || []).map((i) => `${i.title} x${i.qty}`).join('; '), o.qty, o.subtotal, o.discount || 0, o.coupon || '', o.delivery, o.total, o.payment, o.status, o.ch || '', o.tracking || '', o._col === 'guestOrders' ? 'অ্যাকাউন্ট ছাড়া' : 'অ্যাকাউন্ট']));
}
export function customersCSV(orders) {
  const m = {};
  for (const o of orders.filter((x) => x.status !== 'cancelled')) {
    const k = String(o.phone || '').slice(-10); if (!k) continue;
    const c = m[k] || (m[k] = { name: o.name, phone: o.phone, district: o.district, n: 0, spent: 0, first: o.createdAt, last: o.createdAt });
    c.n++; c.spent += o.total || 0; c.first = Math.min(c.first, o.createdAt || 0); c.last = Math.max(c.last, o.createdAt || 0); c.name = o.name || c.name;
  }
  const rows = Object.values(m).sort((a, b) => b.spent - a.spent);
  downloadCSV(`customers-${new Date().toISOString().slice(0, 10)}.csv`, ['নাম', 'মোবাইল', 'জেলা', 'অর্ডার', 'মোট কেনা (৳)', 'প্রথম অর্ডার', 'শেষ অর্ডার'],
    rows.map((c) => [c.name, c.phone, c.district, c.n, c.spent, new Date(c.first).toLocaleDateString('en-GB'), new Date(c.last).toLocaleDateString('en-GB')]));
}

// one printable page for a month
export function monthlyReport({ month, orders, stats, prods, costs, cfg }) {
  const [y, m] = month.split('-').map(Number);
  const a = new Date(y, m - 1, 1).getTime(); const b = new Date(y, m, 1).getTime();
  const os = orders.filter((o) => (o.createdAt || 0) >= a && (o.createdAt || 0) < b);
  const live = os.filter((o) => o.status !== 'cancelled');
  const rev = live.reduce((s, o) => s + (o.total || 0), 0);
  const c = {}; for (const s of stats) { const t = new Date(s.id + 'T00:00:00+06:00').getTime(); if (t >= a && t < b) for (const [k, n] of Object.entries(s.c || {})) c[k] = (c[k] || 0) + n; }
  const costOf = (id) => { const v = (costs || {})[id]; if (v != null) return v; const p = prods.find((x) => x.id === id); return p && p.type === 'bundle' ? (p.includes || []).reduce((s, x) => s + ((costs || {})[x] || 0), 0) : 0; };
  const cogs = live.reduce((s, o) => s + (o.items || []).reduce((t, i) => t + costOf(i.id) * (i.qty || 1), 0), 0);
  const courier = live.length * (cfg.courierCost || 0);
  const ads = (cfg.adSpend || {})[month] || 0;
  const sold = {}; for (const o of live) for (const i of (o.items || [])) sold[i.title] = (sold[i.title] || 0) + (i.qty || 0);
  const top = Object.entries(sold).sort((p, q) => q[1] - p[1]).slice(0, 10);
  const dist = {}; for (const o of live) dist[o.district || '—'] = (dist[o.district || '—'] || 0) + 1;
  const mName = new Date(y, m - 1, 1).toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' });
  const box = (n, v) => `<div class="box">${n}<b>${v}</b></div>`;
  printWin(`মাসিক রিপোর্ট — ${mName}`, `<h1>মাসিক রিপোর্ট — ${mName}</h1><div class="muted">${esc(cfg.brand || 'Orbit Academy')} · তৈরি ${dt(Date.now())}</div>
    <h2>বিক্রি</h2><div class="grid">${box('অর্ডার', toBn(os.length))}${box('বাতিল', toBn(os.length - live.length))}${box('বিক্রি', tk(rev))}${box('গড় অর্ডার', tk(live.length ? rev / live.length : 0))}${box('পৌঁছেছে', toBn(os.filter((o) => o.status === 'delivered').length))}${box('কুপন ছাড়', tk(live.reduce((s, o) => s + (o.discount || 0), 0)))}</div>
    <h2>লাভ-ক্ষতি (আনুমানিক)</h2><table class="sum"><tr><td>বিক্রি</td><td>${tk(rev)}</td></tr><tr><td>বইয়ের কেনা দাম</td><td>−${tk(cogs)}</td></tr><tr><td>কুরিয়ার খরচ (${toBn(live.length)} × ${tk(cfg.courierCost || 0)})</td><td>−${tk(courier)}</td></tr><tr><td>অ্যাড খরচ</td><td>−${tk(ads)}</td></tr><tr class="big"><td>লাভ</td><td>${tk(rev - cogs - courier - ads)}</td></tr></table>
    <h2>ভিজিট ও ফানেল</h2><div class="grid">${box('ভিজিট', toBn(c.ses || 0))}${box('বই দেখা', toBn((c.pv_book || 0) + (c.pv_lp || 0)))}${box('কার্টে যোগ', toBn(c.add || 0))}${box('ফর্ম শুরু', toBn(c.chk || 0))}${box('কনভার্সন', toBn(c.ses ? Math.round((os.length / c.ses) * 1000) / 10 : 0) + '%')}${box('Facebook থেকে ভিজিট', toBn((c.ch_fb || 0) + (c.ch_fbad || 0)))}</div>
    <h2>সেরা বই</h2><table><thead><tr><th>বই</th><th>কপি</th></tr></thead><tbody>${top.map(([t, n]) => `<tr><td>${esc(t)}</td><td>${toBn(n)}</td></tr>`).join('') || '<tr><td colspan="2">—</td></tr>'}</tbody></table>
    <h2>জেলা</h2><table><tbody>${Object.entries(dist).sort((p, q) => q[1] - p[1]).slice(0, 10).map(([d, n]) => `<tr><td>${esc(d)}</td><td>${toBn(n)}</td></tr>`).join('') || '<tr><td>—</td></tr>'}</tbody></table>
    <h2>ছাত্রদের প্র্যাকটিস</h2><div class="grid">${box('নতুন অ্যাকাউন্ট', toBn(c.signup || 0))}${box('মডেল টেস্ট', toBn(c.mt || 0))}${box('পাস', toBn(c.mtpass || 0))}${box('পুরো বইয়ের পরীক্ষা', toBn(c.fbx || 0))}${box('কুইজ', toBn(c.quiz || 0))}${box('পাসের হার', toBn(c.mt ? Math.round(((c.mtpass || 0) / c.mt) * 100) : 0) + '%')}</div>`);
}

// students who asked "tell me when the price drops" for this book: tell those whose price was higher
export async function notifyPriceDrop(S, pid, price, title) {
  try {
    const w = await S.list('pricewatch', 'pid', pid);
    const hit = w.filter((x) => x.price > price);
    for (const x of hit) { await S.notify(x.uid, 'দাম কমেছে!', `${title} এখন ${tk(price)} (আগে ছিল ${tk(x.price)}) — এখনই নিয়ে নাও।`, '#/book/' + pid); await S.setOne('pricewatch', x.id, { price }); }
    return hit.length;
  } catch { return 0; }
}

// requests for many copies (schools, coaching centres)
const QST = { new: 'নতুন', talk: 'কথা হয়েছে', won: 'অর্ডার পেয়েছি', lost: 'হয়নি' };
export async function quotesPanel(S, modal) {
  const list = (await S.list('quotes').catch(() => [])).sort((a, b) => b.at - a.at);
  const md = modal(`<h2>বেশি কপির রিকোয়েস্ট</h2>${list.length ? list.map((q) => `<div class="card" style="margin:8px 0"><div class="row-between"><b>${esc(q.inst)}</b><select class="input" data-qs="${esc(q.id)}" style="width:auto">${Object.entries(QST).map(([k, n]) => `<option value="${k}" ${q.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <span class="small">${esc(q.name)} · <a href="tel:${esc(q.phone)}">${esc(q.phone)}</a> · ${esc(q.district || '')} · ${dt(q.at)}</span>
    <div class="small">${(q.items || []).map((i) => `${esc(i.title)} × <b>${toBn(i.qty)}</b>`).join(' · ')} — মোট <b>${toBn((q.items || []).reduce((a, i) => a + i.qty, 0))}</b> কপি</div>${q.note ? `<p class="small muted" style="margin:4px 0 0">${esc(q.note)}</p>` : ''}
    <a class="btn small ghost" style="margin-top:6px" target="_blank" rel="noopener" href="https://wa.me/88${esc(String(q.phone).replace(/^\+?88/, ''))}?text=${encodeURIComponent(`আসসালামু আলাইকুম, Orbit Academy থেকে বলছি। ${q.inst}-এর জন্য বইয়ের রিকোয়েস্ট পেয়েছি — বিশেষ দাম জানাতে যোগাযোগ করছি।`)}">WhatsApp</a></div>`).join('') : '<p class="muted">এখনো কোনো রিকোয়েস্ট নেই। দোকানের "🏫 বেশি কপি" বোতাম থেকে স্কুল/কোচিং রিকোয়েস্ট পাঠাতে পারে।</p>'}`, { wide: true });
  md.el.querySelectorAll('[data-qs]').forEach((s) => s.onchange = async () => { await S.setOne('quotes', s.dataset.qs, { status: s.value }); toast('বদলানো হয়েছে', 'ok'); });
}

// ---------------- Facebook: catalog file (Commerce Manager) and customer list (Custom Audience) ----------------
const strip = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
export function catalogCSV(prods, base) {
  const rows = prods.filter((p) => p.published && !p.demo).map((p) => {
    const img = p.cover || p.image || '';
    const sale = p.salePrice > 0 && (p.saleUntil || 0) > Date.now() ? p.salePrice : 0;
    return [p.id, p.title, strip(p.desc || (p.highlights || []).join(' · ') || p.title).slice(0, 4900), p.preorder ? 'preorder' : p.stock === 0 ? 'out of stock' : 'in stock', 'new',
      `${Math.max(p.mrp || 0, p.price)} BDT`, sale ? `${sale} BDT` : (p.mrp > p.price ? `${p.price} BDT` : ''), `${base}#/book/${p.id}`, /^https?:/.test(img) ? img : '', p.publisher || 'Orbit Academy',
      'Media > Books', [p.level && p.level.toUpperCase(), p.subject].filter(Boolean).join(' > ') || 'বই'];
  });
  downloadCSV(`facebook-catalog-${new Date().toISOString().slice(0, 10)}.csv`, ['id', 'title', 'description', 'availability', 'condition', 'price', 'sale_price', 'link', 'image_link', 'brand', 'google_product_category', 'product_type'], rows);
  const noImg = rows.filter((r) => !r[8]).length;
  toast(noImg ? `ফাইল তৈরি — ${toBn(noImg)}টি বইয়ে ছবির লিংক নেই, সেগুলো Facebook নেবে না` : 'ক্যাটালগ ফাইল তৈরি হয়েছে', noImg ? 'bad' : 'ok');
}
export function audienceCSV(list, kind) {
  const seen = new Set();
  const rows = [];
  for (const x of list) {
    const ph = String(x.phone || '').replace(/\D/g, '').replace(/^0/, '880');
    if (!/^8801\d{9}$/.test(ph) || seen.has(ph)) continue;
    seen.add(ph);
    const parts = String(x.name || '').trim().split(/\s+/).filter(Boolean);
    rows.push([ph, parts[0] || '', parts.length > 1 ? parts[parts.length - 1] : '', String(x.district || '').trim(), 'BD', x.email || '']);
  }
  if (!rows.length) return toast('মোবাইল নম্বরসহ কেউ নেই', 'bad');
  downloadCSV(`facebook-audience-${kind}-${new Date().toISOString().slice(0, 10)}.csv`, ['phone', 'fn', 'ln', 'ct', 'country', 'email'], rows);
  toast(`${toBn(rows.length)} জনের লিস্ট তৈরি হয়েছে`, 'ok');
}

// ---------------- other couriers: bulk-upload files for Pathao and RedX merchant panels ----------------
export function courierCSV(orders, kind) {
  const live = orders.filter((o) => ['new', 'packed'].includes(o.status) && !o.cid);
  if (!live.length) return toast('পাঠানোর মতো নতুন/প্যাক অর্ডার নেই', 'bad');
  const cod = (o) => (o.payment === 'cod' || (o.payment === 'advance' && !o.advOk) ? o.total : 0);
  const desc = (o) => (o.items || []).map((i) => `${i.title} x${i.qty}`).join(', ').slice(0, 200);
  if (kind === 'pathao') {
    downloadCSV(`pathao-${new Date().toISOString().slice(0, 10)}.csv`, ['ItemType', 'StoreName', 'MerchantOrderId', 'RecipientName', 'RecipientPhone', 'RecipientCity', 'RecipientZone', 'RecipientArea', 'RecipientAddress', 'AmountToCollect', 'ItemQuantity', 'ItemWeight', 'ItemDesc', 'SpecialInstruction'],
      live.map((o) => ['Parcel', 'Orbit Academy', o.code || o.id, o.name, o.phone, o.district, '', '', o.address, cod(o), o.qty || 1, 0.5, desc(o), '']));
  } else {
    downloadCSV(`redx-${new Date().toISOString().slice(0, 10)}.csv`, ['Invoice Number', 'Customer Name', 'Contact No.', 'Customer Address', 'District', 'Area', 'Cash Collection Amount', 'Parcel Weight', 'Instruction', 'Product Details'],
      live.map((o) => [o.code || o.id, o.name, o.phone, o.address, o.district, '', cod(o), 500, '', desc(o)]));
  }
  toast(`${toBn(live.length)}টি অর্ডারের ফাইল তৈরি — ${kind === 'pathao' ? 'Pathao' : 'RedX'} প্যানেলের "Bulk upload"-এ দিন (Zone/Area ঘর মিলিয়ে নিন)`, 'ok');
}

// ---------------- QR codes for a book's chapters (scan → that chapter's MCQ practice) ----------------
export function qrSheet(cur, level, sid, base) {
  const L = cur.levels[level]; const s = L && L.subjects.find((x) => x.id === sid);
  if (!s) return;
  const qr = (u) => `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=4&data=${encodeURIComponent(u)}`;
  printWin(`QR — ${s.name}`, `<h1>${esc(s.name)} — অধ্যায়ের QR</h1><div class="muted">বইয়ের প্রতিটা অধ্যায়ের শেষে ছাপুন: স্ক্যান করলেই সেই অধ্যায়ের MCQ প্র্যাকটিস খুলবে।</div>
    <div class="grid" style="grid-template-columns:repeat(4,1fr)">${s.chapters.map((c, i) => `<div class="box" style="text-align:center"><img src="${qr(`${base}#/qr/${level}_${sid}_${c.id}`)}" width="150" height="150" alt=""><b style="font-size:13px">${toBn(i + 1)}. ${esc(c.name)}</b><small>Orbit Academy · স্ক্যান করো, প্র্যাকটিস করো</small></div>`).join('')}</div>`);
}
