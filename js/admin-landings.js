// Admin "ল্যান্ডিং পেজ": every page made for ads, in one place.
// - The ready-made offer pages (now: উচ্চতর গণিত কম্বাইন্ড বুক, /hm): the link to put in an ad (copy, open,
//   WhatsApp, Facebook), and its last 30 days: visits, orders, sales.
// - Below: the landing pages built for one book (the builder that also lives in "বই ও অর্ডার").
import { $, $$, esc, toBn, toast, ic } from './ui.js';

const SITE = 'https://orbitacademyonline.com';
const OFFERS = [
  { id: 'hm', title: 'উচ্চতর গণিত কম্বাইন্ড বুক', sub: '৮টি বই, সেট আর ভিডিও কোর্স · ১ম ও ২য় পত্র', link: `${SITE}/hm`, open: '#/hm', src: 'hm-offer', visitKey: 'hm_offer_open', img: 'icons/share-hm.jpg' },
];
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const bdDay = (back) => new Date(Date.now() + 216e5 - back * 864e5).toISOString().slice(0, 10);

async function copy(t) {
  try { await navigator.clipboard.writeText(t); toast('লিংক কপি হয়েছে', 'ok'); } catch { prompt('লিংকটা কপি করুন', t); }
}

// visits from the daily counters (stats/{day}.c), orders and sales from the guest orders the page made
async function numbers(S, o, days = 30) {
  const stats = await Promise.all(Array.from({ length: days }, (_, i) => S.getOne('stats', bdDay(i)).catch(() => null)));
  const visits = stats.reduce((a, d) => a + ((d && d.c && d.c[o.visitKey]) || 0), 0);
  const today = (stats[0] && stats[0].c && stats[0].c[o.visitKey]) || 0;
  const since = Date.now() - days * 864e5;
  const orders = (await S.list('guestOrders', 'src', o.src).catch(() => [])).filter((x) => (x.createdAt || x.at || Date.now()) >= since);
  const live = orders.filter((x) => x.status !== 'cancelled');
  const sales = live.reduce((a, x) => a + (x.total || 0), 0);
  return { visits, today, orders: live.length, cancelled: orders.length - live.length, sales, rate: visits ? Math.round((live.length / visits) * 1000) / 10 : 0 };
}

export async function renderLandings(v, { S, builder }) {
  v.innerHTML = `<h3 class="al-h">তৈরি অফার পাতা <small class="muted">— লিংক কপি করে Facebook অ্যাড বা পোস্টে বসান</small></h3>
    <div class="al-list">${OFFERS.map((o) => `<div class="card al-card" data-o="${o.id}">
      <img class="al-img" src="${esc(o.img)}" alt="" loading="lazy">
      <div class="al-body"><div class="al-t">${esc(o.title)}</div><div class="al-s">${esc(o.sub)}</div>
        <div class="al-link"><code>${esc(o.link.replace('https://', ''))}</code></div>
        <div class="al-btns"><button class="btn small" data-copy="${esc(o.link)}">${ic('copy')} লিংক কপি</button>
          <a class="btn small ghost" href="index.html${esc(location.search)}${esc(o.open)}" target="_blank" rel="noopener">${ic('eye')} খুলে দেখুন</a>
          <a class="btn small ghost" href="https://wa.me/?text=${encodeURIComponent(`${o.title} — ${o.link}`)}" target="_blank" rel="noopener">WhatsApp</a>
          <a class="btn small ghost" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(o.link)}" target="_blank" rel="noopener">Facebook</a></div>
        <div class="al-num" id="aln_${o.id}"><span class="muted small">হিসাব আসছে…</span></div>
        <p class="small muted al-tip">অ্যাডে কোন অ্যাড থেকে কত লোক এল জানতে লিংকের শেষে <code>?utm_campaign=নাম</code> যোগ করুন, যেমন <code>${esc(o.link)}?utm_campaign=dec-hm</code></p>
      </div></div>`).join('')}</div>
    <h3 class="al-h">নাম/নম্বর দিয়েছে, অর্ডার দেয়নি <small class="muted">— ফোন করুন, অথবা Facebook-এ এদের আবার অ্যাড দেখান</small></h3>
    <div class="card al-leads" id="alLeads"><div class="spinner"></div></div>
    <h3 class="al-h">একটা বইয়ের ল্যান্ডিং পেজ</h3>
    <div id="alBuilder"><div class="spinner"></div></div>`;
  $$('[data-copy]', v).forEach((b) => b.onclick = () => copy(b.dataset.copy));
  for (const o of OFFERS) {
    numbers(S, o).then((n) => {
      const el = $(`#aln_${o.id}`, v); if (!el) return;
      el.innerHTML = `<span><b>${toBn(n.visits)}</b><small>ভিজিট (৩০ দিন)</small></span><span><b>${toBn(n.today)}</b><small>আজ</small></span>
        <span><b>${toBn(n.orders)}</b><small>অর্ডার</small></span><span><b>${fmtTk(n.sales)}</b><small>বিক্রি</small></span><span><b>${toBn(n.rate)}%</b><small>ভিজিট → অর্ডার</small></span>`;
    }).catch((e) => { const el = $(`#aln_${o.id}`, v); if (el) el.innerHTML = `<span class="small muted">হিসাব আনা যায়নি: ${esc(e.message)}</span>`; });
  }
  drawLeads($('#alLeads', v), S);
  if (builder) builder($('#alBuilder', v)); else $('#alBuilder', v).innerHTML = '';
}

// ---------- people who gave a name and number on an order form but did not order ----------
// (leads/{phone}, kept by leads.js; one that later ordered from that number drops out by itself)
const SRC_NAME = { 'hm-offer': 'উচ্চতর গণিত অফার' };
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${toBn(Math.max(1, m))} মিনিট আগে` : m < 1440 ? `${toBn(Math.round(m / 60))} ঘণ্টা আগে` : `${toBn(Math.round(m / 1440))} দিন আগে`; };
const intl = (ph) => String(ph || '').replace(/\D/g, '').replace(/^0/, '880');
let leadSrc = 'all';

async function drawLeads(box, S) {
  if (!box) return;
  const [leads, guests, orders] = await Promise.all([
    S.list('leads').catch(() => []), S.list('guestOrders').catch(() => []), S.list('orders').catch(() => []),
  ]);
  const lastOrder = {};
  for (const o of [...guests, ...orders]) { const ph = o.phone || ''; const t = o.createdAt || o.at || 0; if (ph && t > (lastOrder[ph] || 0)) lastOrder[ph] = t; }
  const all = leads.filter((l) => !l.done && Date.now() - (l.at || 0) < 30 * 864e5 && (lastOrder[l.phone] || 0) < (l.at || 0) - 3600e3).sort((a, b) => b.at - a.at);
  const srcs = [...new Set(all.map((l) => l.src || 'other'))];
  const list = leadSrc === 'all' ? all : all.filter((l) => (l.src || 'other') === leadSrc);
  box.innerHTML = `<div class="al-lt">
      <div class="seg al-seg"><button data-ls="all" class="${leadSrc === 'all' ? 'on' : ''}">সব (${toBn(all.length)})</button>${srcs.map((x) => `<button data-ls="${esc(x)}" class="${leadSrc === x ? 'on' : ''}">${esc(SRC_NAME[x] || x)} (${toBn(all.filter((l) => (l.src || 'other') === x).length)})</button>`).join('')}</div>
      <button class="btn small ghost" id="alCsv" ${list.length ? '' : 'disabled'}>${ic('download')} Facebook-এর জন্য তালিকা (CSV)</button></div>
    ${list.length ? `<div class="al-rows">${list.map((l) => `<div class="al-row">
        <div class="al-who"><b>${esc(l.name || '—')}</b><a href="tel:${esc(l.phone)}">${esc(l.phone)}</a><small class="muted">${ago(l.at)} · ${esc(SRC_NAME[l.src] || l.src || '')}</small></div>
        <div class="al-what"><small>${esc(l.title || '')}</small>${l.value ? `<b>${fmtTk(l.value)}</b>` : ''}</div>
        <div class="al-act"><a class="btn small" href="tel:${esc(l.phone)}">${ic('phone')} ফোন</a>
          <a class="btn small ghost" target="_blank" rel="noopener" href="https://wa.me/${intl(l.phone)}?text=${encodeURIComponent(`আসসালামু আলাইকুম ${l.name || ''}, Orbit Academy থেকে বলছি। আপনি ${l.title ? `"${l.title}"` : 'আমাদের বই'} অর্ডার করতে গিয়েছিলেন — কোনো সমস্যা হয়েছে? অর্ডার করতে চাইলে বলুন, আমরা করে দিচ্ছি।`)}">WhatsApp</a>
          <button class="btn small ghost" data-ld="${esc(l.phone)}">${ic('check')} হয়ে গেছে</button></div></div>`).join('')}</div>`
      : '<p class="muted small" style="margin:8px 2px">এখনো কেউ নেই। যে নাম আর সঠিক নম্বর লিখে অর্ডার না দিয়ে চলে যায়, সে এখানে আসবে।</p>'}
    <details class="al-fb"><summary>${ic('megaphone')} Facebook-এ এদের আবার অ্যাড দেখাবেন কীভাবে</summary>
      <ol>
        <li><b>নিজে থেকেই (Pixel):</b> কেউ এই ফর্মে নাম আর নম্বর দিলেই Facebook Pixel-এ "InitiateCheckout" আর "Lead" যায়। অর্ডার দিলে "Purchase" যায়। "অ্যাডভান্সড ম্যাচিং" চালু থাকলে নম্বরটা গোপন কোড (হ্যাশ) হয়ে যায়, যাতে Facebook মানুষটাকে চেনে।</li>
        <li>Ads Manager → <b>Audiences → Create audience → Custom audience → Website</b> → আমাদের Pixel → "InitiateCheckout" (শেষ ৭ দিন) বেছে নিন। তারপর <b>Exclude</b> করুন: "Purchase" (শেষ ৭ দিন)। নাম দিন, যেমন "ফর্ম পূরণ, কেনেনি"।</li>
        <li>নতুন অ্যাড সেটে এই অডিয়েন্স দিন, বাজেট কম রাখুন। <b>Frequency cap</b> দিনে ৪–৫ বার করুন (Reach objective বা Advantage+ এ "frequency" সেটিং)। ২–৩ দিনের একটা অফার বা কাউন্টডাউন দেখালে বেশি কাজ করে।</li>
        <li><b>হাতে তালিকা দিয়েও করা যায়:</b> উপরের "CSV" ডাউনলোড করে Custom audience → <b>Customer list</b>-এ আপলোড করুন (ফোন নম্বর +880 আকারে দেওয়া আছে)।</li>
      </ol></details>`;
  $$('[data-ls]', box).forEach((b) => b.onclick = () => { leadSrc = b.dataset.ls; drawLeads(box, S); });
  $$('[data-ld]', box).forEach((b) => b.onclick = async () => { try { await S.setOne('leads', b.dataset.ld, { done: true }); toast('তালিকা থেকে সরানো হলো', 'ok'); drawLeads(box, S); } catch (e) { toast(e.message, 'bad'); } });
  const csv = $('#alCsv', box);
  if (csv) csv.onclick = () => {
    // Facebook customer list columns: phone, fn, ln, ct, country
    const rows = [['phone', 'fn', 'ln', 'country']].concat(list.map((l) => { const p = String(l.name || '').trim().split(/\s+/); return [`+${intl(l.phone)}`, p[0] || '', p.length > 1 ? p[p.length - 1] : '', 'BD']; }));
    const text = rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }));
    a.download = `orbit-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
}
