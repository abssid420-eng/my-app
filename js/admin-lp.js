// Admin: Facebook ad landing pages and the Meta Pixel.
// - The site-wide Pixel ID (config/app.metaPixel): every page, book, cart and order reports to it.
// - Landing pages (landings/{id}): one book (+ up to 3 add-ons), headline, offer, countdown, video,
//   bullet points, FAQ, colour, and its own Pixel ID if a campaign needs one. Visitors order cash on
//   delivery right on the page (guestOrders, src = page id) and the order lands in "অর্ডার", ready
//   for Steadfast in one click.
// - Per page: visits (lpstats/{id}), orders, sales and conversion.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, compressImage } from './ui.js';
import { LP_COLORS } from './lpage.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const COLOR_NAME = { blue: 'নীল', green: 'সবুজ', red: 'লাল', purple: 'বেগুনি', orange: 'কমলা', teal: 'টিল' };
const siteBase = () => location.origin + location.pathname.replace(/[^/]*$/, '');
export const lpLink = (id) => `${siteBase()}#/lp/${id}`;
export const bookLink = (id) => `${siteBase()}#/book/${id}`;
export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('লিংক কপি হয়েছে — বিজ্ঞাপনের "Website URL"-এ বসান', 'ok'); return; } catch { /* no clipboard: show it */ }
  const md = modal(`<h2>${ic('share')} বিজ্ঞাপনের লিংক</h2><p class="small muted">এটা কপি করে Facebook বিজ্ঞাপনের "Website URL"-এ বসান।</p>
    <input class="input" id="cpL" readonly value="${esc(t)}"><div class="row-end" style="margin-top:10px"><button class="btn" id="cpGo">${ic('copy')} কপি</button></div>`);
  const inp = $('#cpL', md.el);
  inp.focus(); inp.select();
  $('#cpGo', md.el).onclick = () => { inp.select(); try { document.execCommand('copy'); toast('কপি হয়েছে', 'ok'); md.close(); } catch { toast('লিংকটি নিজে সিলেক্ট করে কপি করুন', 'bad'); } };
}
const toLocal = (ms) => { if (!ms) return ''; const d = new Date(ms - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };

export async function renderLanding(sv, X, reload) {
  const S = X.S;
  sv.innerHTML = '<div class="spinner"></div>';
  const [lps, stats, orders, prods, cfg, dayStats] = await Promise.all([S.list('landings').catch(() => []), S.list('lpstats').catch(() => []), S.list('guestOrders').catch(() => []), S.list('products').catch(() => []), S.getAppSettings(), S.list('stats').catch(() => [])]);
  const abOf = (id) => { const s = { va: 0, vb: 0, oa: 0, ob: 0 }; for (const d of dayStats) { const c = d.c || {}; s.va += c['lva_' + id] || 0; s.vb += c['lvb_' + id] || 0; s.oa += c['loa_' + id] || 0; s.ob += c['lob_' + id] || 0; } return s; };
  const abLine = (l) => { if (!l.abOn) return ''; const s = abOf(l.id); const ca = s.va ? s.oa / s.va : 0; const cb = s.vb ? s.ob / s.vb : 0; const win = s.va + s.vb >= 60 ? (ca > cb * 1.15 ? 'A এগিয়ে' : cb > ca * 1.15 ? 'B এগিয়ে' : 'প্রায় সমান') : 'আরও ভিজিট দরকার'; return `<br><span class="small">A: ${toBn(s.va)} ভিজিট / ${toBn(s.oa)} অর্ডার · B: ${toBn(s.vb)} / ${toBn(s.ob)} — <b>${win}</b></span>`; };
  const real = prods.filter((p) => !p.demo);
  const visits = (id) => ((stats.find((s) => s.id === id) || {}).v || 0);
  const ordOf = (id) => orders.filter((o) => o.src === id && o.status !== 'cancelled');
  lps.sort((a, b) => (b.createdAt || b.updatedAt || 0) - (a.createdAt || a.updatedAt || 0));
  const totV = lps.reduce((a, l) => a + visits(l.id), 0);
  const totO = lps.reduce((a, l) => a + ordOf(l.id).length, 0);
  const totT = lps.reduce((a, l) => a + ordOf(l.id).reduce((s, o) => s + (o.total || 0), 0), 0);
  sv.innerHTML = `<div class="card pixel-card"><div class="row-between"><div><h3 style="margin:0">${ic('target')} Meta (Facebook) Pixel</h3>
      <span class="small muted">${cfg.metaPixel ? `<span class="chip ok">চালু</span> সব পেজ, বই, কার্ট আর অর্ডার Facebook-এ রিপোর্ট হচ্ছে` : '<span class="chip warn">যুক্ত নয়</span> Pixel ID দিলে বিজ্ঞাপন থেকে কে দেখল, কে কিনল — Facebook জানবে'}</span></div>
      <span class="row"><input class="input" id="pxId" inputmode="numeric" placeholder="Pixel ID (শুধু সংখ্যা)" value="${esc(cfg.metaPixel || '')}" style="width:210px"><button class="btn" id="pxSave">${ic('check')} সংরক্ষণ</button></span></div>
    <details class="px-help"><summary>${ic('bulb')} Pixel ID কোথায় পাবেন, কীভাবে মিলিয়ে দেখবেন</summary>
      <ol class="steps small">
        <li><b>business.facebook.com</b> → <b>Events Manager</b> খুলুন।</li>
        <li><b>Connect data sources → Web → Meta Pixel</b> → একটা নাম দিন (যেমন "Orbit Academy") → Create।</li>
        <li>"Install code manually" বা "Set up later" — কোডের দরকার নেই, শুধু উপরের <b>Pixel ID</b> (১৫–১৬ অঙ্কের সংখ্যা) কপি করে এখানে বসান।</li>
        <li>যাচাই: Events Manager → আপনার Pixel → <b>Test events</b> → এই সাইটের লিংক দিন → একটা বই খুলুন। কয়েক সেকেন্ডে PageView, ViewContent দেখাবে।</li>
        <li>বিজ্ঞাপন বানানোর সময়: Campaign objective <b>Sales</b> → Conversion location <b>Website</b> → এই Pixel → Conversion event <b>Purchase</b>। Website URL-এ নিচের কোনো ল্যান্ডিং পেজ বা বইয়ের লিংক দিন।</li>
      </ol>
      <p class="small muted">যে ঘটনাগুলো যায়: PageView (প্রতিটা পেজ), ViewContent (বই/কোর্স/ল্যান্ডিং পেজ দেখা), AddToCart, InitiateCheckout (অর্ডার ফর্ম শুরু), Purchase (অর্ডার হলে — টাকার অঙ্কসহ), CompleteRegistration (নতুন অ্যাকাউন্ট)। কারো নাম, ফোন বা ঠিকানা Facebook-এ যায় না।</p></details></div>
    <div class="card"><h3>Facebook সংযোগ — আরও ভালো ম্যাচিং</h3>
      <label class="check"><input type="checkbox" id="pxAM" ${cfg.pxAM ? 'checked' : ''}> <b>অ্যাডভান্সড ম্যাচিং চালু</b> — অর্ডার/লগইনের সময় ক্রেতার ফোন, নাম ও জেলা Pixel নিজেই ব্রাউজারে <i>হ্যাশ (গোপন কোড)</i> করে Facebook-এ পাঠায়। এতে Facebook বেশি ক্রেতাকে বিজ্ঞাপনের সাথে মেলাতে পারে, বিজ্ঞাপন সস্তা ও কার্যকর হয়। (চালু করলে "গোপনীয়তা নীতি"-তে উল্লেখ থাকবে।)</label>
      <div class="form-row"><label class="field"><span>Facebook পেজের ইউজারনেম (Messenger বোতামের জন্য)</span><input id="fbPage" value="${esc(cfg.fbPage || '')}" placeholder="যেমন: OrbitAcademyBD"></label><label class="field"><span>WhatsApp নম্বর (চ্যাট বোতাম)</span><input id="waNum" value="${esc(cfg.waNumber || '')}" placeholder="01XXXXXXXXX"></label></div>
      <div class="row-end"><button class="btn small" id="fbSave">সংরক্ষণ</button></div></div>
    <div class="in-grid">
      <div class="card"><h3>Pixel পরীক্ষা (এই ব্রাউজার)</h3><p class="small muted">এই ব্রাউজারে সাইট খুলে একটা বই দেখুন/কার্টে দিন, তারপর এখানে "আবার দেখুন" চাপুন — কোন ঘটনা Facebook-এ গেছে দেখাবে। Facebook-এর দিক থেকে মিলিয়ে নিতে: Events Manager → Test events।</p>
        <div id="pxLogBox"></div><div class="row"><a class="btn small ghost" href="${esc(siteBase())}#/shop" target="_blank" rel="noopener">সাইট খুলুন</a><button class="btn small ghost" id="pxRe">আবার দেখুন</button></div></div>
      <div class="card"><h3>বিজ্ঞাপনের লিংক বানান</h3>
        <label class="field"><span>কোথায় নেবে</span><select class="input" id="ulTo"><option value="#/shop">পুরো দোকান</option>${lps.map((l) => `<option value="#/lp/${esc(l.id)}">ল্যান্ডিং: ${esc(l.name || l.headline || '')}</option>`).join('')}${real.map((p) => `<option value="#/book/${esc(p.id)}">বই: ${esc(p.title)}</option>`).join('')}</select></label>
        <div class="form-row"><label class="field"><span>ক্যাম্পেইনের নাম</span><input id="ulC" placeholder="যেমন: dec-physics-guide"></label><label class="field"><span>বিজ্ঞাপনের নাম</span><input id="ulA" placeholder="যেমন: video-1"></label></div>
        <input class="input" id="ulOut" readonly><div class="row-end" style="margin-top:6px"><button class="btn small" id="ulCopy">${ic('copy')} কপি</button></div>
        <p class="small muted">Ads Manager-এর "URL parameters"-এ {{campaign.name}} দিলে নাম নিজে থেকে বসে — তখন এখানে নাম না দিলেও চলে।</p></div>
    </div>
    <div class="in-grid">
      <div class="card"><h3>ক্যাটালগ (Dynamic Ads)</h3><p class="small muted">Commerce Manager → Catalog → Data sources → "Upload a file"-এ এই ফাইল দিন। তারপর "Advantage+ catalog ads" দিয়ে যে বই দেখেছে তাকে সেই বইয়ের বিজ্ঞাপন নিজে থেকে দেখাবে (Pixel-এর content_ids মিলে যায়)। <b>কভারের ছবি লিংক (https://…) থাকতে হবে</b> — ফোন থেকে আপলোড করা কভার ক্যাটালগে যায় না।</p>
        <button class="btn" id="catDl">⬇️ ক্যাটালগ ফাইল (CSV)</button> <span class="small muted">${toBn(real.filter((p) => /^https?:/.test(p.cover || p.image || '')).length)}/${toBn(real.length)} বইয়ে ছবির লিংক আছে</span></div>
      <div class="card"><h3>কাস্টম অডিয়েন্স (Lookalike)</h3><p class="small muted">Audiences → Create → Custom audience → Customer list-এ দিন; তারপর Lookalike বানালে এদের মতো নতুন মানুষের কাছে বিজ্ঞাপন যাবে। ফাইলটা নিরাপদে রাখুন, কাজ শেষে মুছে ফেলুন।</p>
        <div class="row"><button class="btn" id="audB">⬇️ যারা কিনেছে</button><button class="btn ghost" id="audS">⬇️ সব ছাত্র (ফোন আছে)</button></div></div>
    </div>
    <div class="kpi-mini"><span>ল্যান্ডিং পেজ <b>${toBn(lps.length)}</b></span><span>ভিজিট <b>${toBn(totV)}</b></span><span>অর্ডার <b>${toBn(totO)}</b></span><span>বিক্রি <b>${fmtTk(totT)}</b></span><span>কনভার্সন <b>${totV ? toBn((totO / totV * 100).toFixed(1)) : '০'}%</b></span></div>
    <div class="row-between" style="margin:0 2px 12px"><p class="muted small" style="flex:1;min-width:220px">প্রতিটা বিজ্ঞাপনের জন্য আলাদা পেজ বানান: ভিজিটর অ্যাকাউন্ট ছাড়াই পেজেই অর্ডার দেবে (ক্যাশ অন ডেলিভারি)। অর্ডার "অর্ডার" ট্যাবে আসবে — সেখান থেকে এক ক্লিকে Steadfast-এ।</p>
      <button class="btn" id="lpNew">${ic('plus')} নতুন ল্যান্ডিং পেজ</button></div>
    ${lps.length ? `<div class="bk-admin">${lps.map((l) => { const p = prods.find((x) => x.id === (l.pids || [])[0]); const os = ordOf(l.id); const v = visits(l.id); return `<div class="bk-row">
      <span class="bk-thumb" style="${l.image || (p && (p.cover || p.image)) ? `background-image:url('${esc(l.image || p.cover || p.image)}')` : ''};border-bottom:4px solid ${LP_COLORS[l.color] || LP_COLORS.blue}"></span>
      <div class="grow"><b>${esc(l.name || l.headline || 'ল্যান্ডিং পেজ')}</b> ${l.published ? '<span class="chip ok">চালু</span>' : '<span class="chip">খসড়া</span>'}${l.pixelId ? ' <span class="chip">নিজস্ব Pixel</span>' : ''}${l.deadline && l.deadline < Date.now() ? ' <span class="chip warn">অফারের সময় শেষ</span>' : ''}${abLine(l)}
        <br><span class="small muted">${p ? esc(p.title) : '<span class="bad-text">বই নেই</span>'}${(l.pids || []).length > 1 ? ` + ${toBn(l.pids.length - 1)}টি সাথে` : ''}</span>
        <br><span class="small">ভিজিট <b>${toBn(v)}</b> · অর্ডার <b>${toBn(os.length)}</b> · বিক্রি <b>${fmtTk(os.reduce((a, o) => a + (o.total || 0), 0))}</b> · কনভার্সন <b>${v ? toBn((os.length / v * 100).toFixed(1)) : '০'}%</b></span></div>
      <span class="row"><button class="btn small" data-lc="${esc(l.id)}">${ic('copy')} বিজ্ঞাপনের লিংক</button><a class="btn small ghost" href="${esc(lpLink(l.id))}" target="_blank" rel="noopener">${ic('eye')} দেখুন</a><button class="btn small ghost" data-le="${esc(l.id)}">${ic('edit')}</button><button class="btn small ghost" data-lp="${esc(l.id)}">${l.published ? 'বন্ধ' : 'চালু'}</button><button class="btn small ghost" data-ld="${esc(l.id)}" title="মুছুন">${ic('trash')}</button></span></div>`; }).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('send')}</div>এখনো কোনো ল্যান্ডিং পেজ নেই। "নতুন ল্যান্ডিং পেজ" চাপুন — ১ মিনিটে তৈরি।</div>`}`;
  const find = (id) => lps.find((x) => x.id === id);
  $('#pxSave', sv).onclick = once($('#pxSave', sv), async () => {
    const id = $('#pxId', sv).value.replace(/\s/g, '');
    if (id && !/^\d{6,20}$/.test(id)) return toast('Pixel ID শুধু সংখ্যা (সাধারণত ১৫–১৬ অঙ্ক)', 'bad');
    await S.saveAppSettings({ metaPixel: id });
    toast(id ? 'Pixel যুক্ত হয়েছে' : 'Pixel সরানো হয়েছে', 'ok'); reload();
  });
  $('#fbSave', sv).onclick = once($('#fbSave', sv), async () => {
    const wa = $('#waNum', sv).value.replace(/\D/g, '').replace(/^88/, '');
    if (wa && !/^01\d{9}$/.test(wa)) return toast('সঠিক WhatsApp নম্বর দিন', 'bad');
    await S.saveAppSettings({ pxAM: $('#pxAM', sv).checked, fbPage: $('#fbPage', sv).value.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?facebook\.com\//, '').slice(0, 60), waNumber: wa });
    toast('সংরক্ষণ হয়েছে', 'ok'); reload();
  });
  const drawLog = async () => {
    const { pxLog } = await import('./pixel.js');
    const l = pxLog();
    $('#pxLogBox', sv).innerHTML = l.length ? `<div class="px-log">${l.slice(0, 15).map((e) => `<div><b>${esc(e.ev)}</b><span>${esc(e.page)}${e.v ? ' · ৳' + toBn(e.v) : ''}</span><small>${new Date(e.at).toLocaleTimeString('bn-BD')}</small></div>`).join('')}</div>` : '<p class="small muted">এই ব্রাউজারে এখনো কোনো ঘটনা নেই।</p>';
  };
  drawLog();
  $('#pxRe', sv).onclick = drawLog;
  const mkLink = () => {
    const to = $('#ulTo', sv).value; const c = $('#ulC', sv).value.trim(); const a = $('#ulA', sv).value.trim();
    const q = ['utm_source=facebook', 'utm_medium=paid', c && 'utm_campaign=' + encodeURIComponent(c), a && 'utm_content=' + encodeURIComponent(a)].filter(Boolean).join('&');
    $('#ulOut', sv).value = `${siteBase()}?${q}${to}`;
  };
  ['#ulTo', '#ulC', '#ulA'].forEach((s) => $(s, sv).addEventListener('input', mkLink));
  $('#ulTo', sv).onchange = mkLink; mkLink();
  $('#ulCopy', sv).onclick = () => copyText($('#ulOut', sv).value);
  $('#catDl', sv).onclick = () => import('./admin-tools.js').then((m) => m.catalogCSV(real, siteBase()));
  $('#audB', sv).onclick = once($('#audB', sv), async () => { const [o, g] = await Promise.all([S.list('orders').catch(() => []), S.list('guestOrders').catch(() => [])]); (await import('./admin-tools.js')).audienceCSV([...o, ...g].filter((x) => x.status !== 'cancelled'), 'buyers'); });
  $('#audS', sv).onclick = once($('#audS', sv), async () => { const u = await S.listStudents().catch(() => []); (await import('./admin-tools.js')).audienceCSV(u, 'students'); });
  $('#lpNew', sv).onclick = () => startLp(X, real, reload);
  $$('[data-lc]', sv).forEach((b) => b.onclick = () => { const l = find(b.dataset.lc); if (!l.published) toast('পেজটা এখনো খসড়া — চালু না করলে ভিজিটর দেখবে না', 'bad'); copyText(lpLink(l.id)); });
  $$('[data-le]', sv).forEach((b) => b.onclick = once(b, () => designLp(X, find(b.dataset.le), real, reload)));
  $$('[data-lp]', sv).forEach((b) => b.onclick = once(b, async () => { const l = find(b.dataset.lp); await S.setOne('landings', l.id, { published: !l.published }); reload(); }));
  $$('[data-ld]', sv).forEach((b) => b.onclick = once(b, async () => {
    const l = find(b.dataset.ld);
    if (!(await confirmBox(`"${esc(l.name || l.headline)}" মুছবেন? এর লিংকে চলা বিজ্ঞাপন আর কাজ করবে না। আগের অর্ডারগুলো থেকে যাবে।`, 'মুছুন'))) return;
    await S.delOne('landings', l.id); toast('মুছে ফেলা হয়েছে', 'ok'); reload();
  }));
}

// a new page: pick a book (or add one right here), then the builder opens
function startLp(X, prods, reload) {
  const S = X.S;
  const md = modal(`<h2>${ic('send')} নতুন ল্যান্ডিং পেজ</h2>
    <label class="field"><span>কোন বইয়ের পেজ?</span><select class="input" id="sB">${prods.map((p) => `<option value="${esc(p.id)}">${esc(p.title)} — ${fmtTk(p.price)}${p.published ? '' : ' (অপ্রকাশিত)'}</option>`).join('')}<option value="">+ নতুন বই যোগ করুন</option></select></label>
    <div id="sNew"><p class="small muted">বইটা দোকানেও দেখাবে। বাকি তথ্য পরে "বই ও ম্যাটেরিয়াল" থেকে যোগ করতে পারবেন।</p>
      <label class="field"><span>বইয়ের নাম *</span><input class="input" id="sT"></label>
      <div class="form-row"><label class="field"><span>বিক্রয় মূল্য (৳) *</span><input class="input" id="sP" type="number" min="1" inputmode="numeric"></label><label class="field"><span>আগের দাম (ঐচ্ছিক)</span><input class="input" id="sM" type="number" min="0" inputmode="numeric"></label></div>
      <label class="field"><span>কভারের ছবি (ঐচ্ছিক)</span><input type="file" accept="image/*" id="sC"></label></div>
    <div class="row-end"><button class="btn" id="sGo">${ic('check')} বানানো শুরু করুন</button></div>`);
  const sync = () => { $('#sNew', md.el).hidden = !!$('#sB', md.el).value; };
  $('#sB', md.el).onchange = sync; sync();
  let cover = '';
  $('#sC', md.el).onchange = async (e) => { try { cover = await compressImage(e.target.files[0], 900, 140000); } catch (er) { toast(er.message, 'bad'); } };
  $('#sGo', md.el).onclick = once($('#sGo', md.el), async () => {
    try {
      let p = prods.find((x) => x.id === $('#sB', md.el).value);
      if (!p) {
        const title = $('#sT', md.el).value.trim(); const price = Math.round(+$('#sP', md.el).value || 0); const mrp = Math.round(+$('#sM', md.el).value || 0);
        if (!title) return toast('বইয়ের নাম দিন', 'bad');
        if (price < 1) return toast('বিক্রয় মূল্য দিন', 'bad');
        if (mrp && mrp < price) return toast('আগের দাম বিক্রয় মূল্যের চেয়ে কম হতে পারে না', 'bad');
        const data = { title, price, mrp, type: 'book', stock: -1, published: true, cover, highlights: [], createdAt: Date.now() };
        const pid = S.newId('products');
        await S.setOne('products', pid, data, false);
        p = { id: pid, ...data }; prods.push(p);
      }
      const data = { name: p.title, pids: [p.id], color: 'blue', published: false, createdAt: Date.now() };
      const id = S.newId('landings');
      await S.setOne('landings', id, data);
      md.close();
      await designLp(X, { id, ...data }, prods, reload);
    } catch (e) { toast(e.message, 'bad'); }
    return null;
  });
}

// the drag-and-drop builder for one page
async function designLp(X, l0, prods, reload) {
  const S = X.S;
  const [kit, builder, lpage, { effective }, { freeDaysLine }] = await Promise.all([import('./lp-book.js'), import('./admin-landing.js'), import('./lpage.js'), import('./coupon.js'), import('./perks.js')]);
  let l = l0; const settings = (await S.getAppSettings()) || {};
  let c;
  const load = async () => {
    const main0 = prods.find((p) => p.id === (l.pids || [])[0]) || prods[0];
    if (!main0) throw new Error('এই পেজের বইটা পাওয়া যাচ্ছে না — আগে একটা বই যোগ করুন');
    const main = effective(main0);
    const extras = (l.pids || []).slice(1).map((id) => prods.find((p) => p.id === id)).filter(Boolean).map(effective);
    const reviews = (await S.list('reviews', 'pid', main.id).catch(() => [])).filter((r) => !r.hidden && r.text);
    c = { main, lp: l, extras, reviews, settings };
  };
  try { await load(); } catch (e) { return toast(e.message, 'bad'); }
  const ctx = (edit) => ({ lp: l, main: c.main, prods: [c.main, ...c.extras], reviews: c.reviews, settings, gift: freeDaysLine(c.main, 'বই হাতে পাওয়ার পর'), out: c.main.stock === 0, orderHtml: lpage.orderSection(c.main, c.extras, {}, {}, l.extrasTitle), art: (pic) => lpage.book3d(c.main, pic || l.image || c.main.cover || c.main.image || ''), edit });
  return builder.openBuilder({
    title: l.name || c.main.title, viewHref: `index.html${location.search}#/lp/${encodeURIComponent(l.id)}`, draftKey: `lpb_${l.id}`,
    saved: l.page ? l : null, firstPage: kit.pageFrom('academic', c), locked: kit.LOCKED, single: kit.SINGLE,
    kit: {
      BLOCKS: kit.BLOCKS, TEMPLATES: kit.TEMPLATES, FONTS: kit.FONTS, GROUPS: kit.GROUPS,
      pageFrom: (t, old) => kit.pageFrom(t, c, old), newBlock: (t) => kit.newBlock(t, c),
      html: (page, edit) => `<div class="lpg bp lpb">${kit.bookPageHtml(page, ctx(edit))}</div>`,
      after: (frame) => {
        kit.bindSliders(frame);
        const pages = frame.querySelector('#lpPages');
        if (pages) S.list('productPages', 'pid', c.main.id).then((pg) => { pages.innerHTML = pg.sort((a, b) => a.i - b.i).slice(0, 5).map((x, i, a) => `<button type="button" style="--i:${i - (a.length - 1) / 2}"><img src="${esc(x.img)}" alt=""></button>`).join(''); }).catch(() => {});
      },
    },
    save: async (page) => {
      await S.setOne('landings', l.id, { page, published: true });
      l = { ...l, page, published: true };
    },
    savedMsg: c.main.published ? 'প্রকাশ হয়েছে — "পেজ দেখুন" চাপুন' : 'সংরক্ষণ হয়েছে। বইটা অপ্রকাশিত — "বই ও ম্যাটেরিয়াল" থেকে প্রকাশ করুন।',
    settings: (redraw) => editLp(X, l, prods, async () => { l = { ...((await S.getOne('landings', l.id)) || l), id: l.id }; await load(); redraw(); }),
    onClose: reload,
  });
}

function editLp(X, l0, prods, reload) {
  const S = X.S;
  const l = { color: 'blue', published: true, pids: [prods[0].id], bullets: [], faqs: [], ...(l0 || {}) };
  let image = l.image || '';
  const pOpt = (v) => prods.map((p) => `<option value="${esc(p.id)}" ${p.id === v ? 'selected' : ''}>${esc(p.title)} — ${fmtTk(p.price)}</option>`).join('');
  const md = modal(`<h2>${ic('send')} ${l0 ? 'ল্যান্ডিং পেজ এডিট' : 'নতুন ল্যান্ডিং পেজ'}</h2>
    <label class="field"><span>পেজের নাম (শুধু আপনি দেখবেন) *</span><input id="lN" value="${esc(l.name || '')}" placeholder="যেমন: পদার্থবিজ্ঞান গাইড — ডিসেম্বর অফার"></label>
    <label class="field"><span>মূল বই *</span><select id="lP">${pOpt(l.pids[0])}</select></label>
    <div class="field"><span>সাথে অফার করবেন (ঐচ্ছিক, সর্বোচ্চ ৩টি — ক্রেতা টিক দিয়ে যোগ করবে)</span><div class="lp-extras" id="lX">${prods.map((p) => `<label class="check"><input type="checkbox" value="${esc(p.id)}" ${l.pids.slice(1).includes(p.id) ? 'checked' : ''}> ${esc(p.title)} <span class="muted small">${fmtTk(p.price)}</span></label>`).join('')}</div></div>
    <p class="small muted">পেজের লেখা, ছবি আর অংশগুলো বিল্ডারে পেজের উপরেই বদলান।</p><div hidden>
    <div class="row-between"><b>লেখা</b><button class="btn small ghost" id="lFill" type="button">${ic('sparkle')} বইয়ের তথ্য থেকে ভরে দিন</button></div>
    <label class="field"><span>বড় শিরোনাম (খালি থাকলে বইয়ের নাম)</span><input id="lH" value="${esc(l.headline || '')}" placeholder="যেমন: HSC পদার্থবিজ্ঞানে A+ পেতে একটা বই-ই যথেষ্ট"></label>
    <label class="field"><span>ছোট লাইন</span><input id="lS" value="${esc(l.sub || '')}" placeholder="যেমন: বোর্ড প্রশ্নের সমাধান, শর্টকাট আর মডেল টেস্ট — এক মলাটে"></label>
    <div class="form-row"><label class="field"><span>অফার ব্যাজ (ঐচ্ছিক)</span><input id="lO" value="${esc(l.offer || '')}" placeholder="যেমন: সীমিত সময়ের ছাড়"></label>
      <label class="field"><span>অফার শেষ (ঐচ্ছিক — কাউন্টডাউন দেখাবে)</span><input id="lE" type="datetime-local" value="${toLocal(l.deadline)}"></label></div>
    <label class="field"><span>"যা পাবেন" — প্রতি লাইনে একটা (চাইলে: শিরোনাম | বর্ণনা)</span><textarea id="lB" rows="4">${esc((l.bullets || []).join('\n'))}</textarea></label>
    <label class="field"><span>বইটি সম্পর্কে (খালি থাকলে বইয়ের সারসংক্ষেপ)</span><textarea id="lD" rows="3">${esc(l.body || '')}</textarea></label>
    <details class="lp-more" open><summary><b>বিস্তারিত অংশ</b> — যেগুলো লিখবেন, শুধু সেগুলো পেজে দেখাবে</summary>
    <label class="field"><span>সূচিপত্র — প্রতি লাইনে একটা অধ্যায়</span><textarea id="lToc" rows="4">${esc(l.toc || '')}</textarea></label>
    <label class="field"><span>সংখ্যায় বই — প্রতি লাইনে: সংখ্যা | কী (যেমন: ১২০০+ | MCQ)</span><textarea id="lNums" rows="2">${esc(l.nums || '')}</textarea></label>
    <label class="field"><span>কার জন্য — প্রতি লাইনে একটা</span><textarea id="lWho" rows="2">${esc(l.who || '')}</textarea></label>
    <label class="field"><span>তুলনা — প্রতি লাইনে: বিষয় | সাধারণ বই | এই বই</span><textarea id="lCmp" rows="3">${esc(l.compare || '')}</textarea></label>
    <label class="field"><span>লেখক পরিচিতি</span><textarea id="lBio" rows="3">${esc(l.authorBio || '')}</textarea></label>
    <label class="field"><span>লেখকের ছবি (ঐচ্ছিক)</span><input type="file" accept="image/*" id="lAph"></label></details>
    <label class="field"><span>সাধারণ প্রশ্ন — প্রতি লাইনে: প্রশ্ন | উত্তর</span><textarea id="lF" rows="3" placeholder="কত দিনে পাব? | ঢাকায় ১–২ দিন, ঢাকার বাইরে ২–৪ দিন।">${esc((l.faqs || []).map((f) => `${f.q} | ${f.a}`).join('\n'))}</textarea></label>
    <div class="form-row"><label class="field"><span>ভিডিও (YouTube লিংক, ঐচ্ছিক)</span><input id="lV" value="${esc(l.video || '')}"></label>
      <div class="field"><span>রং</span><div class="lp-colors">${Object.entries(LP_COLORS).map(([k, c]) => `<label title="${COLOR_NAME[k]}"><input type="radio" name="lC" value="${k}" ${l.color === k ? 'checked' : ''}><i style="background:${c}"></i></label>`).join('')}</div></div></div>
    <div class="field"><span>বড় ছবি (ঐচ্ছিক — না দিলে বইয়ের কভার)</span><label class="drop lp-drop"><input type="file" accept="image/*" id="lI" hidden><span id="lIb"></span></label></div>
    </div>
    <div class="card" style="background:var(--surface-2,#f6f7fb)"><label class="field" style="margin:0"><span>${ic('send')} এই পেজের নিজস্ব Meta Pixel ID (ঐচ্ছিক)</span><input id="lX2" inputmode="numeric" value="${esc(l.pixelId || '')}" placeholder="খালি থাকলে সাইটের মূল Pixel-ই কাজ করবে"></label>
      <p class="small muted" style="margin:6px 0 0">অন্য বিজ্ঞাপন অ্যাকাউন্ট বা আলাদা Pixel দিয়ে এই ক্যাম্পেইন মাপতে চাইলে দিন। দুটোই থাকলে ঘটনা দুটোতেই যাবে।</p></div>
    <details class="card ab-box" ${l.abOn ? 'open' : ''}><summary><b>A/B টেস্ট</b> — দুটো ভার্সনের কোনটায় বেশি বিক্রি</summary><p class="small muted">চালু করলে অর্ধেক ভিজিটর দেখবে ভার্সন B (নিচের যেটুকু দেবেন শুধু সেটুকু বদলাবে)। কোনটা জিতছে তালিকায় দেখাবে।</p>
      <label class="check"><input type="checkbox" id="abOn" ${l.abOn ? 'checked' : ''}> A/B টেস্ট চালু</label>
      <label class="field"><span>B — বড় শিরোনাম</span><input id="bH" value="${esc((l.b || {}).headline || '')}"></label><label class="field"><span>B — ছোট লাইন</span><input id="bS" value="${esc((l.b || {}).sub || '')}"></label>
      <div class="form-row"><label class="field"><span>B — অফার ব্যাজ</span><input id="bO" value="${esc((l.b || {}).offer || '')}"></label><label class="field"><span>B — রং</span><select class="input" id="bC"><option value="">একই</option>${Object.entries(COLOR_NAME).map(([k, n]) => `<option value="${k}" ${(l.b || {}).color === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div></details>
    <label class="check"><input type="checkbox" id="lPub" ${l.published ? 'checked' : ''}> চালু (লিংকে গেলে সবাই দেখবে)</label>
    <div class="row-end"><button class="btn" id="lGo">${ic('check')} সংরক্ষণ</button></div>`, { wide: true });
  const drawImg = () => { $('#lIb', md.el).innerHTML = image ? `<img src="${esc(image)}" alt=""><em>${ic('edit')} বদলান</em> <button class="linkbtn small" id="lIx" type="button">সরান</button>` : `${icon('image')}<span class="small muted">ছবি দিন</span>`; if ($('#lIx', md.el)) $('#lIx', md.el).onclick = (e) => { e.preventDefault(); image = ''; drawImg(); }; };
  drawImg();
  $('#lI', md.el).onchange = async (e) => { try { image = await compressImage(e.target.files[0], 900, 140000); drawImg(); } catch (er) { toast(er.message, 'bad'); } };
  $('#lX', md.el).onchange = (e) => { const on = $$('#lX input:checked', md.el); if (on.length > 3) { e.target.checked = false; toast('সর্বোচ্চ ৩টি', 'bad'); } };
  $('#lFill', md.el).onclick = () => {
    const p = prods.find((x) => x.id === $('#lP', md.el).value);
    if (!p) return;
    if (!$('#lH', md.el).value) $('#lH', md.el).value = p.title;
    if (!$('#lS', md.el).value && p.author) $('#lS', md.el).value = `${p.author}${p.publisher ? ' · ' + p.publisher : ''}`;
    if (!$('#lB', md.el).value && (p.highlights || []).length) $('#lB', md.el).value = p.highlights.join('\n');
    if (!$('#lD', md.el).value && p.desc) $('#lD', md.el).value = p.desc;
    if (!$('#lN', md.el).value) $('#lN', md.el).value = p.title;
    toast('বইয়ের তথ্য বসানো হয়েছে — নিজের মতো বদলান', 'ok');
  };
  let authorPhoto = (l0 && l0.authorPhoto) || '';
  $('#lAph', md.el).onchange = async (e) => { try { authorPhoto = await compressImage(e.target.files[0], 300, 40000); toast('ছবি নেওয়া হলো', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
  $('#lGo', md.el).onclick = once($('#lGo', md.el), async () => {
    const name = $('#lN', md.el).value.trim();
    if (!name) return toast('পেজের একটা নাম দিন', 'bad');
    const main = $('#lP', md.el).value;
    const pixelId = $('#lX2', md.el).value.replace(/\s/g, '');
    if (pixelId && !/^\d{6,20}$/.test(pixelId)) return toast('Pixel ID শুধু সংখ্যা', 'bad');
    const dl = $('#lE', md.el).value ? new Date($('#lE', md.el).value).getTime() : 0;
    const faqs = $('#lF', md.el).value.split('\n').map((x) => x.split('|')).filter((x) => x.length >= 2 && x[0].trim() && x.slice(1).join('|').trim()).map((x) => ({ q: x[0].trim(), a: x.slice(1).join('|').trim() })).slice(0, 12);
    const data = {
      name, pids: [main, ...$$('#lX input:checked', md.el).map((x) => x.value).filter((x) => x !== main)].slice(0, 4),
      headline: $('#lH', md.el).value.trim(), sub: $('#lS', md.el).value.trim(), offer: $('#lO', md.el).value.trim(), deadline: dl,
      bullets: $('#lB', md.el).value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 15), body: $('#lD', md.el).value.trim(), faqs,
      abOn: $('#abOn', md.el).checked, b: { headline: $('#bH', md.el).value.trim(), sub: $('#bS', md.el).value.trim(), offer: $('#bO', md.el).value.trim(), color: $('#bC', md.el).value },
      toc: $('#lToc', md.el).value.trim(), nums: $('#lNums', md.el).value.trim(), who: $('#lWho', md.el).value.trim(), compare: $('#lCmp', md.el).value.trim(), authorBio: $('#lBio', md.el).value.trim(), authorPhoto,
      video: $('#lV', md.el).value.trim(), color: ($('input[name=lC]:checked', md.el) || {}).value || 'blue', image, pixelId, published: $('#lPub', md.el).checked,
    };
    const id = l0 ? l0.id : S.newId('landings');
    try {
      await S.setOne('landings', id, l0 ? data : { ...data, createdAt: Date.now() });
      md.close();
      reload();
      if (!l0 && data.published) copyText(lpLink(id));
      else toast('সংরক্ষণ হয়েছে', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
  });
}
