// Admin: the bookshop. A list of books/materials with cover, price, stock and sales, and a full
// editor: cover and "look inside" pages uploaded from the computer, all book details, printed and
// selling price with the discount worked out, and a live preview of how students will see it.
import { freeDays } from './perks.js';
import { $, $$, esc, toBn, toast, ic, icon, once, compressImage, modal, fmtDate } from './ui.js';
import { typeDelete, toBin } from './admin-plus.js';

export const TYPES = { book: 'বই', bundle: 'বইয়ের সেট (বান্ডেল)', notes: 'নোট/শীট', paper: 'মডেল টেস্ট পেপার', accessory: 'স্টেশনারি ও এক্সেসরিজ', other: 'অন্যান্য' };
const BINDING = ['পেপারব্যাক', 'হার্ডকভার', 'স্পাইরাল বাইন্ডিং'];
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const offPct = (p) => (p.mrp > p.price ? Math.round((p.mrp - p.price) / p.mrp * 100) : 0);
const coverOf = (p) => p.cover || p.image || '';
const MAX_PAGES = 30;

// how many of each was sold (from orders that were not cancelled; old orders have one item)
export const itemsOf = (o) => (Array.isArray(o.items) && o.items.length ? o.items : o.productId ? [{ id: o.productId, title: o.title, qty: o.qty, price: o.price }] : []);
function soldMap(orders) {
  const m = {};
  for (const o of orders) if (o.status !== 'cancelled') for (const it of itemsOf(o)) m[it.id] = (m[it.id] || 0) + (it.qty || 0);
  return m;
}

export async function renderProducts(sv, X, reload) {
  const S = X.S;
  sv.innerHTML = '<div class="spinner"></div>';
  const [list, cfg, orders, wait] = await Promise.all([S.list('products').catch(() => []), S.getAppSettings(), Promise.all([S.list('orders').catch(() => []), S.list('guestOrders').catch(() => [])]).then(([a, b]) => [...a, ...b]), S.list('waitlist').catch(() => [])]);
  const waitN = (pid) => wait.filter((w) => w.pid === pid).length;
  const sold = soldMap(orders);
  list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const low = list.filter((p) => p.published && p.stock >= 0 && p.stock <= 5);
  sv.innerHTML = `<div class="kpi-mini"><span>মোট <b>${toBn(list.length)}</b></span><span>প্রকাশিত <b>${toBn(list.filter((p) => p.published).length)}</b></span><span>বিক্রি হয়েছে <b>${toBn(Object.values(sold).reduce((a, b) => a + b, 0))}</b> কপি</span><span>স্টক কম <b>${toBn(low.length)}</b></span></div>
    <div class="card"><div class="row-between"><div class="row"><label class="field" style="margin:0"><span>ডেলিভারি চার্জ (৳)</span><input id="dFee" type="number" min="0" value="${cfg.deliveryFee ?? 60}" style="max-width:120px"></label><button class="btn small ghost" id="dSave">সংরক্ষণ</button></div>
      <span class="row"><input class="input" id="pQ" placeholder="খুঁজুন: নাম/লেখক" style="width:200px"><button class="btn ghost" id="pQr">অধ্যায়ের QR শিট</button><button class="btn ghost" id="pDemo">${ic('sparkle')} নমুনা ডেটা</button><button class="btn" id="pNew">${ic('plus')} নতুন বই/ম্যাটেরিয়াল</button></span></div></div>
    <div id="pList"></div>`;
  const draw = () => {
    const q = $('#pQ', sv).value.trim().toLowerCase();
    const shown = list.filter((p) => !q || `${p.title} ${p.author || ''} ${p.publisher || ''}`.toLowerCase().includes(q));
    $('#pList', sv).innerHTML = shown.length ? `<div class="bk-admin">${shown.map((p) => `<div class="bk-row">
      <span class="bk-thumb" style="${coverOf(p) ? `background-image:url('${esc(coverOf(p))}')` : ''}">${coverOf(p) ? '' : icon('book')}</span>
      <div class="grow"><b>${esc(p.title)}</b> ${p.demo ? '<span class="demo-tag">নমুনা</span> ' : ''}${p.published ? '<span class="chip ok">প্রকাশিত</span>' : '<span class="chip">খসড়া</span>'}${p.featured ? ' <span class="chip warn">বিশেষ</span>' : ''}
        <br><span class="small muted">${esc(TYPES[p.type] || '')}${p.author ? ' · ' + esc(p.author) : ''}${p.publisher ? ' · ' + esc(p.publisher) : ''}</span>
        <br><span class="small"><b>${fmtTk(p.price)}</b>${offPct(p) ? ` <s class="muted">${fmtTk(p.mrp)}</s> <span class="off-chip">${toBn(offPct(p))}% ছাড়</span>` : ''} · স্টক ${p.stock === -1 || p.stock == null ? 'অসীম' : `<b class="${p.stock <= 5 ? 'bad-text' : ''}">${toBn(p.stock)}</b>`} · বিক্রি ${toBn(sold[p.id] || 0)} · প্রিভিউ ${toBn(p.previewCount || 0)} পৃষ্ঠা</span>${waitN(p.id) ? ` <button class="chip warn" data-wl="${esc(p.id)}">🔔 ${toBn(waitN(p.id))} জন অপেক্ষায়</button>` : ''}</div>
      <span class="row"><button class="btn small" data-pe="${esc(p.id)}">${ic('edit')} এডিট</button><button class="btn small ghost" data-pp="${esc(p.id)}">${p.published ? 'প্রকাশ বন্ধ' : 'প্রকাশ'}</button>${p.published && !p.demo ? `<button class="btn small ghost" data-adl="${esc(p.id)}" title="বিজ্ঞাপনের লিংক কপি">${ic('share')} লিংক</button>` : ''}<button class="btn small ghost" data-pc="${esc(p.id)}" title="কপি">${ic('copy')}</button><button class="btn small ghost" data-pd="${esc(p.id)}" title="মুছুন">${ic('trash')}</button></span></div>`).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('book')}</div>${list.length ? 'কিছু মেলেনি।' : 'এখনো কোনো বই নেই। "নতুন বই/ম্যাটেরিয়াল" চাপুন।'}</div>`;
    const find = (id) => list.find((x) => x.id === id);
    $$('[data-adl]', sv).forEach((b) => b.onclick = () => import('./admin-lp.js').then((m) => m.copyText(m.bookLink(b.dataset.adl))));
    $$('[data-wl]', sv).forEach((b) => b.onclick = () => { const ws = wait.filter((w) => w.pid === b.dataset.wl).sort((a, c) => a.at - c.at); modal(`<h2>স্টকে এলে জানতে চেয়েছে</h2><p class="small muted">অ্যাকাউন্ট থাকলে স্টক বাড়ালেই অ্যাপে নোটিফিকেশন যায়। বাকিদের ফোন/SMS দিন।</p>${ws.map((w) => `<div class="txrow"><span>${esc(w.name || (w.uid ? 'ছাত্র' : 'ভিজিটর'))}<br><span class="small muted">${fmtDate(w.at)}${w.uid ? ' · অ্যাকাউন্ট আছে' : ''}</span></span>${w.phone ? `<a class="btn small ghost" href="tel:${esc(w.phone)}">${esc(w.phone)}</a>` : ''}</div>`).join('')}`); });
    $$('[data-pe]', sv).forEach((b) => b.onclick = () => editBook(sv, X, find(b.dataset.pe), reload));
    $$('[data-pp]', sv).forEach((b) => b.onclick = once(b, async () => { const p = find(b.dataset.pp); await S.setOne('products', p.id, { published: !p.published }); reload(); }));
    $$('[data-pc]', sv).forEach((b) => b.onclick = () => { const p = find(b.dataset.pc); editBook(sv, X, { ...p, id: null, title: p.title + ' (কপি)', published: false, copyFrom: p.id }, reload); });
    $$('[data-pd]', sv).forEach((b) => b.onclick = once(b, async () => {
      const p = find(b.dataset.pd);
      if (!(await typeDelete(`"${esc(p.title)}"`, `এর ${toBn(p.previewCount || 0)}টি প্রিভিউ পৃষ্ঠাসহ। আগের অর্ডারগুলো থেকে যাবে।`))) return;
      const pages = await S.list('productPages', 'pid', p.id).catch(() => []);
      const { id, ...data } = p;
      if (!(await toBin('product', p.title, { product: { id, ...data }, pages }))) return;
      for (const pg of pages) await S.delOne('productPages', pg.id).catch(() => {});
      await S.delOne('products', p.id);
      toast('রিসাইকেল বিনে গেছে', 'ok'); reload();
    }));
  };
  $('#pQ', sv).oninput = draw;
  draw();
  $('#dSave', sv).onclick = once($('#dSave', sv), async () => { await S.saveAppSettings({ deliveryFee: Math.max(0, Math.round(+$('#dFee', sv).value || 0)) }); toast('সংরক্ষণ হয়েছে', 'ok'); });
  $('#pNew', sv).onclick = () => editBook(sv, X, null, reload);
  $('#pQr', sv).onclick = () => { const subs = Object.entries(X.cur.levels || {}).flatMap(([lv, L]) => (L.subjects || []).map((s) => [lv, s])); const md = modal(`<h2>কোন বইয়ের অধ্যায়ের QR?</h2><select class="input" id="qrS">${subs.map(([lv, s]) => `<option value="${lv}|${esc(s.id)}">${lv.toUpperCase()} — ${esc(s.name)}</option>`).join('')}</select><div class="row-end" style="margin-top:10px"><button class="btn" id="qrGo">প্রিন্ট শিট</button></div>`); $('#qrGo', md.el).onclick = () => { const [lv, sid] = $('#qrS', md.el).value.split('|'); import('./admin-tools.js').then((m) => m.qrSheet(X.cur, lv, sid, location.origin + location.pathname.replace(/[^/]*$/, ''))); }; };
  $('#pDemo', sv).onclick = () => import('./admin-demo.js').then((m) => m.demoPanel(X, reload));
}

// ---------------- the editor ----------------
async function editBook(sv, X, p0, reload) {
  const S = X.S;
  const isNew = !p0 || !p0.id;
  const p = { type: 'book', level: '', language: 'বাংলা', binding: BINDING[0], stock: -1, published: false, ...(p0 || {}) };
  sv.innerHTML = '<div class="spinner"></div>';
  const srcPages = p.id || p.copyFrom ? (await S.list('productPages', 'pid', p.id || p.copyFrom).catch(() => [])).sort((a, b) => a.i - b.i) : [];
  const allP = await S.list('products').catch(() => []);
  const costs = (await S.getOne('secrets', 'costs').catch(() => null)) || {};
  let pages = srcPages.map((x) => x.img);
  let cover = coverOf(p);
  const subjects = [...new Set(Object.values(X.cur.levels || {}).flatMap((lv) => (lv.subjects || []).map((s) => s.name.replace(/\s*(১ম|২য়)\s*পত্র\s*$/, '').trim())))];
  const opt = (arr, v) => arr.map((x) => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  sv.innerHTML = `<div class="row-between" style="margin-bottom:10px"><button class="btn ghost small" id="bkBack">${ic('back')} সব বই</button><b>${isNew ? 'নতুন বই / ম্যাটেরিয়াল' : 'এডিট: ' + esc(p.title)}</b><span></span></div>
  <div class="bk-edit">
    <div class="bk-form">
      <div class="card"><h3>${ic('image')} কভার ও "একটু পড়ে দেখুন"</h3>
        <div class="bk-media">
          <label class="drop cover-drop" id="cvDrop"><input type="file" accept="image/*" id="cvIn" hidden><span id="cvBox"></span></label>
          <div class="grow"><p class="small muted" style="margin-top:0">কভার: সামনের পাতার ছবি (ফোনে তোলা ছবিও চলবে, নিজে থেকে ছোট হয়ে যায়)। অথবা লিংক:</p>
            <input class="input" id="cvUrl" placeholder="https://... (ঐচ্ছিক)" value="${esc(/^https?:/.test(cover) ? cover : '')}">
            <p class="small muted">"একটু পড়ে দেখুন" — সূচিপত্র, ভূমিকা, কয়েকটি নমুনা পাতার ছবি (সর্বোচ্চ ${toBn(MAX_PAGES)}টি, একসাথে অনেকগুলো বাছা যায়, ক্রম বদলানো যায়)।</p>
            <label class="btn small" style="cursor:pointer">${ic('file')} PDF আপলোড করুন<input type="file" accept="application/pdf,.pdf" id="pdfIn" hidden></label> <label class="btn ghost small" style="cursor:pointer">${ic('plus')} পাতার ছবি যোগ<input type="file" accept="image/*" multiple id="pgIn" hidden></label>
            <p class="small muted">PDF দিলে বাছাই করা পাতাগুলো ওয়েবসাইটেই পড়া যাবে — ফোনেও, ডাউনলোড ছাড়া।</p>
            <label class="field" style="margin-top:8px"><span>${ic('video')} ডেমো ভিডিও — বইটা/পণ্যটা ভিডিওতে বুঝিয়ে দিন (YouTube বা Google Drive লিংক, ঐচ্ছিক)</span><input id="bV" value="${esc(p.video || '')}" placeholder="https://youtu.be/..."></label>
            <label class="field"><span>অথবা নমুনা PDF-এর লিংক (Google Drive, ঐচ্ছিক)</span><input id="pdf" value="${esc(p.previewPdf || '')}" placeholder="https://drive.google.com/..."></label></div></div>
        <div class="pg-strip" id="pgStrip"></div></div>
      <div class="card"><h3>${ic('book')} বইয়ের তথ্য</h3>
        <label class="field"><span>নাম *</span><input id="bT" value="${esc(p.title || '')}" placeholder="যেমন: HSC পদার্থবিজ্ঞান ১ম পত্র — MCQ ও সৃজনশীল"></label>
        <div class="form-row"><label class="field"><span>লেখক / ব্র্যান্ড</span><input id="bA" value="${esc(p.author || '')}"></label><label class="field"><span>প্রকাশনী</span><input id="bP" value="${esc(p.publisher || 'Orbit Academy')}"></label></div>
        <div class="form-row3"><label class="field"><span>ধরন</span><select id="bY">${Object.entries(TYPES).map(([k, n]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="field"><span>লেভেল</span><select id="bL"><option value="">সব লেভেল</option><option value="ssc" ${p.level === 'ssc' ? 'selected' : ''}>SSC</option><option value="hsc" ${p.level === 'hsc' ? 'selected' : ''}>HSC</option>${[['admission', 'ভর্তি প্রস্তুতি'], ['skill', 'স্কিল ডেভেলপমেন্ট'], ['class6', 'ষষ্ঠ'], ['class7', 'সপ্তম'], ['class8', 'অষ্টম'], ['class9', 'নবম']].map(([k, n]) => `<option value="${k}" ${p.level === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="field"><span>কিনলে কয়দিন সাবস্ক্রিপশন ফ্রি (বই পৌঁছালে; ০ = না)</span><input id="bDays" type="number" min="0" max="365" value="${freeDays(p)}"></label>
          <label class="field"><span>বিষয়</span><input id="bS" list="bSl" value="${esc(p.subject || '')}"><datalist id="bSl">${subjects.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></label></div>
        <div class="form-row3"><label class="field"><span>সংস্করণ</span><input id="bE" value="${esc(p.edition || '')}" placeholder="যেমন: ২০২৭ সংস্করণ"></label><label class="field"><span>পৃষ্ঠা</span><input id="bN" type="number" min="0" value="${p.pages || ''}"></label><label class="field"><span>ISBN</span><input id="bI" value="${esc(p.isbn || '')}"></label></div>
        <div class="form-row"><label class="field"><span>ভাষা</span><select id="bG">${opt(['বাংলা', 'English', 'বাংলা ও English'], p.language)}</select></label><label class="field"><span>বাঁধাই</span><select id="bB">${opt(BINDING, p.binding)}</select></label></div></div>
      <div class="card"><h3>${ic('wallet')} দাম ও স্টক</h3>
        <div class="form-row3"><label class="field"><span>মুদ্রিত মূল্য (৳)</span><input id="bM" type="number" min="0" value="${p.mrp || ''}" placeholder="বইয়ের গায়ে লেখা"></label>
          <label class="field"><span>বিক্রয় মূল্য (৳) *</span><input id="bR" type="number" min="1" value="${p.price || ''}"></label>
          <label class="field"><span>কেনা দাম (৳, শুধু আপনি দেখবেন — লাভের হিসাবে)</span><input id="bC" type="number" min="0" value="${(costs.c || {})[p.id] ?? ''}"></label><label class="field"><span>স্টক (খালি = অসীম)</span><input id="bK" type="number" min="0" value="${p.stock >= 0 ? p.stock : ''}"></label></div>
        <p class="small" id="offLine"></p></div>
      <div class="card" id="bunCard" style="display:none"><h3>এই সেটে যে বইগুলো থাকবে</h3><p class="small muted">সেট কিনলে সবগুলো একসাথে যাবে; স্টক থেকে প্রতিটা বই কমবে। কভারে সব বইয়ের ছবি একসাথে দিন।</p>
        <div class="lp-extras" id="bunList">${allP.filter((q) => q.id !== p.id && q.type !== 'bundle' && !q.demo).map((q) => `<label class="check"><input type="checkbox" value="${esc(q.id)}" ${(p.includes || []).includes(q.id) ? 'checked' : ''}> ${esc(q.title)} <span class="muted small">${fmtTk(q.price)}</span></label>`).join('') || '<span class="muted small">আগে আলাদা বই যোগ করুন।</span>'}</div><p class="small" id="bunSum"></p></div>
      <div class="card"><h3>${ic('list')} বিবরণ</h3>
        <label class="field"><span>সারসংক্ষেপ (বইটা কেন কিনবে)</span><textarea id="bD" rows="4">${esc(p.desc || '')}</textarea></label>
        <label class="field"><span>যা থাকছে — প্রতি লাইনে একটা</span><textarea id="bH" rows="4" placeholder="সব অধ্যায়ের বোর্ড প্রশ্ন ও সমাধান&#10;২০টি মডেল টেস্ট&#10;সংক্ষিপ্ত সূত্র ও টিপস">${esc((p.highlights || []).join('\n'))}</textarea></label>
        <div class="form-row"><label class="check"><input type="checkbox" id="bPre" ${p.preorder ? 'checked' : ''}> 📅 প্রি-অর্ডার (বই এখনো আসেনি — স্টক ছাড়াই অর্ডার নেওয়া যাবে)</label><label class="field"><span>কবে আসবে (যেমন: ১৫ জানুয়ারি)</span><input id="bRel" value="${esc(p.release || '')}"></label></div>
        <div class="field"><span>এই বই কিনলে (পৌঁছানোর পর) যে বিষয়ের MCQ প্র্যাকটিস ফ্রি খুলে যাবে</span><div class="lp-extras" id="bUnl">${Object.entries(X.cur.levels || {}).flatMap(([lv, L]) => (L.subjects || []).map((s) => `<label class="check"><input type="checkbox" value="${lv}_${esc(s.id)}" ${(p.unlocks || []).includes(lv + '_' + s.id) ? 'checked' : ''}> ${lv.toUpperCase()} ${esc(s.name)}</label>`)).join('')}</div></div>
        <label class="check"><input type="checkbox" id="bF" ${p.featured ? 'checked' : ''}> "বিশেষ / বেস্টসেলার" সারিতে দেখাও</label>
        <label class="check"><input type="checkbox" id="bPub" ${p.published ? 'checked' : ''}> ছাত্রদের জন্য প্রকাশ করুন</label>
        <div class="row-end"><button class="btn big" id="bGo">${ic('check')} সংরক্ষণ</button></div></div>
    </div>
    <div class="bk-side"><div class="bk-sticky"><p class="small muted" style="margin:0 0 6px">${ic('eye')} ছাত্ররা যেভাবে দেখবে</p><div id="pv"></div></div></div>
  </div>`;
  const val = () => ({
    subDays: Math.max(0, Math.min(365, Math.round(+$('#bDays', sv).value || 0))),
    title: $('#bT', sv).value.trim(), author: $('#bA', sv).value.trim(), publisher: $('#bP', sv).value.trim(), type: $('#bY', sv).value, level: $('#bL', sv).value, subject: $('#bS', sv).value.trim(),
    edition: $('#bE', sv).value.trim(), pages: Math.max(0, Math.round(+$('#bN', sv).value || 0)), isbn: $('#bI', sv).value.trim(), language: $('#bG', sv).value, binding: $('#bB', sv).value,
    mrp: Math.max(0, Math.round(+$('#bM', sv).value || 0)), price: Math.max(0, Math.round(+$('#bR', sv).value || 0)), stock: $('#bK', sv).value.trim() === '' ? -1 : Math.max(0, Math.round(+$('#bK', sv).value)),
    unlocks: $$('#bUnl input:checked', sv).map((x) => x.value), preorder: $('#bPre', sv).checked, release: $('#bRel', sv).value.trim().slice(0, 40), desc: $('#bD', sv).value.trim(), highlights: $('#bH', sv).value.split('\n').map((x) => x.trim()).filter(Boolean), featured: $('#bF', sv).checked, published: $('#bPub', sv).checked,
    previewPdf: $('#pdf', sv).value.trim(), video: $('#bV', sv).value.trim(), includes: $('#bY', sv).value === 'bundle' ? $$('#bunList input:checked', sv).map((x) => x.value) : [],
  });
  const drawCover = () => { const c = $('#cvUrl', sv).value.trim() || cover; $('#cvBox', sv).innerHTML = c ? `<img src="${esc(c)}" alt="">` + `<em>${ic('edit')} বদলান</em>` : `${icon('image')}<b>কভার দিন</b><span class="small muted">ক্লিক করুন বা ছবি টেনে আনুন</span>`; };
  const drawPages = () => {
    $('#pgStrip', sv).innerHTML = pages.map((img, i) => `<div class="pg-th"><img src="${esc(img)}" alt=""><span class="pg-no">${toBn(i + 1)}</span><span class="pg-act"><button data-pl="${i}" ${i ? '' : 'disabled'} aria-label="আগে">‹</button><button data-px="${i}" aria-label="সরান">✕</button><button data-pr="${i}" ${i < pages.length - 1 ? '' : 'disabled'} aria-label="পরে">›</button></span></div>`).join('') || '<p class="small muted" style="margin:0">এখনো কোনো প্রিভিউ পাতা নেই।</p>';
    $$('[data-pl]', sv).forEach((b) => b.onclick = () => { const i = +b.dataset.pl; [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]]; drawPages(); preview(); });
    $$('[data-pr]', sv).forEach((b) => b.onclick = () => { const i = +b.dataset.pr; [pages[i + 1], pages[i]] = [pages[i], pages[i + 1]]; drawPages(); preview(); });
    $$('[data-px]', sv).forEach((b) => b.onclick = () => { pages.splice(+b.dataset.px, 1); drawPages(); preview(); });
  };
  const preview = () => {
    const d = val();
    const c = $('#cvUrl', sv).value.trim() || cover;
    const off = d.mrp > d.price && d.price ? Math.round((d.mrp - d.price) / d.mrp * 100) : 0;
    $('#offLine', sv).innerHTML = d.price ? (off ? `ছাত্র দেখবে: <b>${fmtTk(d.price)}</b> <s class="muted">${fmtTk(d.mrp)}</s> <span class="off-chip">${toBn(off)}% ছাড়</span> — ${fmtTk(d.mrp - d.price)} সাশ্রয়` : 'মুদ্রিত মূল্য বিক্রয় মূল্যের চেয়ে বেশি দিলে ছাড় (%) দেখাবে।') + (d.mrp && d.mrp < d.price ? ' <span class="bad-text">মুদ্রিত মূল্য বিক্রয় মূল্যের চেয়ে কম!</span>' : '') : '';
    $('#pv', sv).innerHTML = `<div class="bk-card demo">${off ? `<span class="bk-off">${toBn(off)}%<br>ছাড়</span>` : ''}
        <span class="bk-cover" style="${c ? `background-image:url('${esc(c)}')` : ''}">${c ? '' : icon('book')}${pages.length || d.previewPdf ? '<span class="bk-peek">একটু পড়ে দেখুন</span>' : ''}</span>
        <span class="bk-info"><b class="bk-title">${esc(d.title || 'বইয়ের নাম')}</b><span class="bk-author">${esc(d.author || TYPES[d.type])}</span>
        <span class="bk-price">${off ? `<s>${fmtTk(d.mrp)}</s> ` : ''}<b>${fmtTk(d.price)}</b></span></span></div>
      <div class="card small" style="margin-top:10px">
        <table class="spec">${[['লেখক', d.author], ['প্রকাশনী', d.publisher], ['সংস্করণ', d.edition], ['পৃষ্ঠা', d.pages ? toBn(d.pages) : ''], ['ISBN', d.isbn], ['ভাষা', d.language], ['বাঁধাই', d.type === 'book' ? d.binding : '']].filter(([, x]) => x).map(([k, x]) => `<tr><th>${k}</th><td>${esc(String(x))}</td></tr>`).join('')}</table>
        ${d.highlights.length ? `<ul class="bk-hl">${d.highlights.slice(0, 6).map((h) => `<li>${ic('check')} ${esc(h)}</li>`).join('')}</ul>` : ''}
        <p class="muted" style="margin:6px 0 0">প্রিভিউ পাতা: ${toBn(pages.length)}টি${d.previewPdf ? ' + PDF' : ''}${d.video ? ' · ডেমো ভিডিও আছে' : ''}</p></div>`;
  };
  const setCover = async (file) => {
    try { cover = await compressImage(file, 520, 90000); $('#cvUrl', sv).value = ''; drawCover(); preview(); } catch (e) { toast(e.message, 'bad'); }
  };
  $('#cvIn', sv).onchange = (e) => e.target.files[0] && setCover(e.target.files[0]);
  const drop = $('#cvDrop', sv);
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) setCover(e.dataTransfer.files[0]); };
  $('#pgIn', sv).onchange = async (e) => {
    const files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    e.target.value = '';
    if (pages.length + files.length > MAX_PAGES) toast(`সর্বোচ্চ ${toBn(MAX_PAGES)}টি পাতা — প্রথম ${toBn(MAX_PAGES - pages.length)}টি নেওয়া হলো`, 'bad');
    for (const f of files.slice(0, MAX_PAGES - pages.length)) { try { pages.push(await compressImage(f, 1000, 260000)); drawPages(); } catch (err) { toast(`${f.name}: ${err.message}`, 'bad'); } }
    preview();
  };
  $('#pdfIn', sv).onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { const { addPdfPages } = await import('./pdfpages.js'); await addPdfPages(file, MAX_PAGES - pages.length, (img) => { pages.push(img); drawPages(); preview(); }); } catch (err) { toast(err.message, 'bad'); }
  };
  $$('input,select,textarea', sv).forEach((i) => { if (i.type !== 'file') i.addEventListener('input', () => { if (i.id === 'cvUrl') drawCover(); preview(); }); });
  $('#bkBack', sv).onclick = () => reload();
  drawCover(); drawPages(); preview();
  // bundle: which books are in the set; the printed price is what they cost one by one
  const drawBun = () => {
    const on = $('#bY', sv).value === 'bundle';
    $('#bunCard', sv).style.display = on ? '' : 'none';
    if (!on) return;
    const ids = $$('#bunList input:checked', sv).map((x) => x.value);
    const sum = ids.reduce((a, x) => a + ((allP.find((q) => q.id === x) || {}).price || 0), 0);
    $('#bunSum', sv).innerHTML = ids.length ? `${toBn(ids.length)}টি বই · আলাদা কিনলে <b>${fmtTk(sum)}</b>। সেটের বিক্রয় মূল্য এর চেয়ে কম রাখুন — মুদ্রিত মূল্যের ঘরে ${fmtTk(sum)} বসানো হলো।` : 'অন্তত ২টি বই বাছুন।';
    if (ids.length) $('#bM', sv).value = sum;
  };
  $('#bY', sv).addEventListener('change', () => { drawBun(); preview(); });
  $$('#bunList input', sv).forEach((x) => x.addEventListener('change', () => { drawBun(); preview(); }));
  drawBun();
  $('#bGo', sv).onclick = once($('#bGo', sv), async () => {
    const d = val();
    if (!d.title) return toast('বইয়ের নাম দিন', 'bad');
    if (d.price < 1) return toast('বিক্রয় মূল্য দিন', 'bad');
    if (d.type === 'bundle' && d.includes.length < 2) return toast('সেটে অন্তত ২টি বই বাছুন', 'bad');
    if (d.type === 'bundle' && d.price >= d.includes.reduce((a, x) => a + ((allP.find((q) => q.id === x) || {}).price || 0), 0)) return toast('সেটের দাম আলাদা আলাদা কেনার মোট দামের চেয়ে কম রাখুন — তবেই ছাত্রের লাভ', 'bad');
    if (d.mrp && d.mrp < d.price) return toast('মুদ্রিত মূল্য বিক্রয় মূল্যের চেয়ে কম হতে পারে না', 'bad');
    if (d.published && !(cover || $('#cvUrl', sv).value.trim())) return toast('প্রকাশ করতে কভারের ছবি দিন', 'bad');
    const id = isNew ? S.newId('products') : p.id;
    const old = isNew ? [] : srcPages;
    try {
      for (let i = 0; i < pages.length; i++) if (!old[i] || old[i].img !== pages[i] || isNew) await S.setOne('productPages', `${id}_${i}`, { pid: id, i, img: pages[i] }, false);
      for (let i = pages.length; i < old.length; i++) await S.delOne('productPages', `${id}_${i}`).catch(() => {});
      if ($('#bC', sv).value.trim() !== '') await S.setOne('secrets', 'costs', { c: { ...(costs.c || {}), [id]: Math.max(0, Math.round(+$('#bC', sv).value || 0)) } });
      await S.setOne('products', id, { ...d, cover: $('#cvUrl', sv).value.trim() || cover, image: '', previewCount: pages.length, ...(p.demo ? { demo: true } : {}), createdAt: (!isNew && p.createdAt) || Date.now() }, false);
      if (!isNew && d.price < (p.price || 0)) { const n = await (await import('./admin-tools.js')).notifyPriceDrop(S, id, d.price, d.title); if (n) toast(`${toBn(n)} জনকে দাম কমার খবর পাঠানো হলো`, 'ok'); }
      // back in stock: tell everyone who asked
      if (!isNew && p.stock === 0 && d.stock !== 0) {
        const wl = await S.list('waitlist', 'pid', id).catch(() => []);
        for (const w of wl.filter((x) => x.uid)) S.notify(w.uid, 'বই আবার স্টকে!', `${d.title} এখন পাওয়া যাচ্ছে — দেরি না করে অর্ডার করো।`, '#/book/' + id);
        const phones = wl.filter((x) => !x.uid && x.phone).map((x) => x.phone);
        if (wl.length) toast(`${toBn(wl.filter((x) => x.uid).length)} জনকে অ্যাপে জানানো হলো${phones.length ? `; ${toBn(phones.length)}টি নম্বরে ফোন/SMS দিন (বইয়ের তালিকায় "অপেক্ষায়" চাপুন)` : ''}`, 'ok');
      }
      toast('সংরক্ষণ হয়েছে', 'ok'); reload();
    } catch (e) { toast(e.message, 'bad'); }
  });
}
