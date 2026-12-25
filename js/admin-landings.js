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
  if (builder) builder($('#alBuilder', v)); else $('#alBuilder', v).innerHTML = '';
}
