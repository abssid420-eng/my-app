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
  const sum = (k) => stats.reduce((a, d) => a + ((d && d.c && d.c[k]) || 0), 0);
  const f = { open: sum('hmf_open'), pick: sum('hmf_pick'), form: sum('hmf_form'), lead: sum('hmf_lead'), order: sum('hmf_order'), demo: sum('hm_demo'), cod: sum('hmf_cod'), online: sum('hmf_online') };
  const chans = {};
  for (const d of stats) for (const [k, n] of Object.entries((d && d.c) || {})) { const m = k.match(/^hmf_(open|order|lead)_([a-z]+)$/); if (m) { chans[m[2]] = chans[m[2]] || { open: 0, lead: 0, order: 0 }; chans[m[2]][m[1]] += n; } }
  const picks = {};
  for (const d of stats) for (const [k, n] of Object.entries((d && d.c) || {})) { const m = k.match(/^hmf_pick_(.+)$/); if (m) picks[m[1]] = (picks[m[1]] || 0) + n; }
  return { visits, today, orders: live.length, cancelled: orders.length - live.length, sales, rate: visits ? Math.round((live.length / visits) * 1000) / 10 : 0, f, chans, picks, days };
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
        <div class="al-fun" id="alf_${o.id}"></div>
        <p class="small muted al-tip">অ্যাডে কোন অ্যাড থেকে কত লোক এল জানতে লিংকের শেষে <code>?utm_campaign=নাম</code> যোগ করুন, যেমন <code>${esc(o.link)}?utm_campaign=dec-hm</code></p>
      </div></div>`).join('')}</div>
    <h3 class="al-h">একটা বইয়ের ল্যান্ডিং পেজ</h3>
    <div id="alBuilder"><div class="spinner"></div></div>`;
  $$('[data-copy]', v).forEach((b) => b.onclick = () => copy(b.dataset.copy));
  for (const o of OFFERS) {
    // the Higher Math offer has its full report (unique people, devices, hours, ads, spend)
    if (o.id === 'hm') { const el = $(`#aln_${o.id}`, v); if (el) el.remove(); const fe0 = $(`#alf_${o.id}`, v); const wrap = document.createElement('div'); wrap.className = 'card hr-card'; wrap.innerHTML = '<h3 class="al-h" style="margin-top:0">উচ্চতর গণিত অফারের অ্যাড রিপোর্ট</h3><div class="hr-body"></div>'; fe0.closest('.al-card').after(wrap); fe0.remove(); import('./admin-hmreport.js').then((m) => m.renderHmReport($('.hr-body', wrap), S)).catch((e) => { const fe = $('.hr-body', v); if (fe) fe.innerHTML = `<p class="small muted">রিপোর্ট খোলা যায়নি: ${esc(e.message)}</p>`; }); continue; }
    numbers(S, o).then((n) => {
      const el = $(`#aln_${o.id}`, v); if (!el) return;
      el.innerHTML = `<span><b>${toBn(n.visits)}</b><small>ভিজিট (৩০ দিন)</small></span><span><b>${toBn(n.today)}</b><small>আজ</small></span>
        <span><b>${toBn(n.orders)}</b><small>অর্ডার</small></span><span><b>${fmtTk(n.sales)}</b><small>বিক্রি</small></span><span><b>${toBn(n.rate)}%</b><small>ভিজিট → অর্ডার</small></span>`;
      const fe = $(`#alf_${o.id}`, v); if (fe && o.id === 'hm') { fe.innerHTML = funnelHtml(n); const cb = $('[data-rep]', fe); if (cb) cb.onclick = () => copyReport(o, n); }
    }).catch((e) => { const el = $(`#aln_${o.id}`, v); if (el) el.innerHTML = `<span class="small muted">হিসাব আনা যায়নি: ${esc(e.message)}</span>`; });
  }
  if (builder) builder($('#alBuilder', v)); else $('#alBuilder', v).innerHTML = '';
}

// ---------- people who gave a name and number on an order form but did not order ----------
// (leads/{phone}, kept by leads.js; one that later ordered from that number drops out by itself)
const SRC_NAME = { 'hm-offer': 'উচ্চতর গণিত অফার' };
// why the order stopped after "confirm" was pressed (js/hm-offer.js)
const STUCK = { agree: 'কনফার্ম চেপেছিল, শর্তে টিক দেয়নি', empty: 'কনফার্ম চেপেছিল, কিছু বাছেনি', save: 'কনফার্ম চেপেছিল, অর্ডার সেভ হয়নি (ঘর ফাঁকা?)' };
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${toBn(Math.max(1, m))} মিনিট আগে` : m < 1440 ? `${toBn(Math.round(m / 60))} ঘণ্টা আগে` : `${toBn(Math.round(m / 1440))} দিন আগে`; };
const intl = (ph) => String(ph || '').replace(/\D/g, '').replace(/^0/, '880');
let leadSrc = 'all';
let leadSt = 'todo';
// what happened on the call, kept on the lead (staff only): '' not called yet
const ST = [['', 'কল বাকি'], ['na', 'ফোন ধরেনি'], ['later', 'পরে কিনবে'], ['no', 'কিনবে না']];
const stName = (x) => (ST.find(([k]) => k === (x || '')) || ST[0])[1];
// the inbox: not called yet; "did not pick up" comes back after a day, "will buy later" after three
const AGAIN = { na: 864e5, later: 3 * 864e5 };
const back = (l) => !!(AGAIN[l.st] && Date.now() - (l.stAt || 0) > AGAIN[l.st]);
const todo = (l) => !l.st || back(l);

export async function drawLeads(box, S) {
  if (!box) return;
  const [leads, guests, orders] = await Promise.all([
    S.list('leads').catch(() => []), S.list('guestOrders').catch(() => []), S.list('orders').catch(() => []),
  ]);
  const lastOrder = {};
  const pastOrders = {}; // every order of a number (not cancelled): a lead with one before it is an old customer
  for (const o of [...guests, ...orders]) { const ph = o.phone || ''; const t = o.createdAt || o.at || 0; if (ph && t > (lastOrder[ph] || 0)) lastOrder[ph] = t; if (ph && o.status !== 'cancelled') (pastOrders[ph] = pastOrders[ph] || []).push(t); }
  const before = (l) => (pastOrders[l.phone] || []).filter((t) => t < (l.at || 0) - 3600e3).length;
  const all = leads.filter((l) => !l.done && Date.now() - (l.at || 0) < 60 * 864e5 && (lastOrder[l.phone] || 0) < (l.at || 0) - 3600e3).sort((a, b) => b.at - a.at);
  const srcs = [...new Set(all.map((l) => l.src || 'other'))];
  const bySrc = leadSrc === 'all' ? all : all.filter((l) => (l.src || 'other') === leadSrc);
  const list = leadSt === 'all' ? bySrc : leadSt === 'todo' ? bySrc.filter(todo) : bySrc.filter((l) => (l.st || '') === leadSt);
  box.innerHTML = `<div class="al-lt">
      <div class="seg al-seg"><button data-ls="all" class="${leadSrc === 'all' ? 'on' : ''}">সব (${toBn(all.length)})</button>${srcs.map((x) => `<button data-ls="${esc(x)}" class="${leadSrc === x ? 'on' : ''}">${esc(SRC_NAME[x] || x)} (${toBn(all.filter((l) => (l.src || 'other') === x).length)})</button>`).join('')}</div>
      <div class="seg al-seg"><button data-lst="todo" class="${leadSt === 'todo' ? 'on' : ''}">📥 কাজ বাকি (${toBn(bySrc.filter(todo).length)})</button><button data-lst="all" class="${leadSt === 'all' ? 'on' : ''}">সব অবস্থা</button>${ST.filter(([k]) => k).map(([k, t]) => `<button data-lst="${k}" class="${leadSt === k ? 'on' : ''}">${t} (${toBn(bySrc.filter((l) => (l.st || '') === k).length)})</button>`).join('')}</div>
      <button class="btn small ghost" id="alCsv" ${list.length ? '' : 'disabled'}>${ic('download')} Facebook-এর জন্য তালিকা (CSV)</button></div>
    ${list.length ? `<div class="al-rows">${list.map((l) => `<div class="al-row">
        <i class="al-av" aria-hidden="true">${esc(String(l.name || '?').trim().slice(0, 1).toUpperCase())}</i><div class="al-who"><b>${esc(l.name || '—')}</b>${back(l) ? `<span class="chip warn">🔁 আবার ফোন করুন — ${esc(stName(l.st))}</span>` : ''}<a href="tel:${esc(l.phone)}">${esc(l.phone)}</a>${before(l) ? `<span class="chip ok">🔁 পুরোনো কাস্টমার — আগে ${toBn(before(l))}টা অর্ডার</span>` : '<span class="chip">🆕 নতুন কাস্টমার</span>'}${STUCK[l.stuck] ? `<span class="chip warn">⚠️ ${STUCK[l.stuck]}</span>` : ''}<small class="muted">${ago(l.at)} · ${esc(SRC_NAME[l.src] || l.src || '')}</small>${l.addr || l.dist ? `<small class="al-addr">${esc([l.addr, l.dist].filter(Boolean).join(', '))}</small>` : ''}</div>
        <div class="al-what"><small>${esc(l.title || '')}</small>${l.value ? `<b>${fmtTk(l.value)}</b>` : ''}</div>
        <div class="al-act"><a class="btn small" href="tel:${esc(l.phone)}">${ic('phone')} ফোন</a>
          ${(l.src || '') === 'hm-offer' ? `<a class="btn small" target="_blank" rel="noopener" href="/hm?lead=${esc(l.phone)}" title="ফোনে রাজি হয়েছে: অফার পাতা তার নাম-নম্বর-ঠিকানা দিয়ে খুলবে, প্যাকেজ বেছে অর্ডার দিন">📦 অর্ডার বানান</a>` : ''}
          <a class="btn small ghost" target="_blank" rel="noopener" href="https://wa.me/${intl(l.phone)}?text=${encodeURIComponent(`আসসালামু আলাইকুম ${l.name || ''}, Orbit Academy থেকে বলছি। আপনি ${l.title ? `"${l.title}"` : 'আমাদের বই'} অর্ডার করতে গিয়েছিলেন — কোনো সমস্যা হয়েছে? অর্ডার করতে চাইলে বলুন, আমরা করে দিচ্ছি।`)}">WhatsApp</a>
          <button class="btn small ghost" data-ld="${esc(l.phone)}" title="অর্ডার নিয়েছেন বা আর লাগবে না — তালিকা থেকে সরবে">${ic('check')} অর্ডার নিয়েছি</button></div>
        <div class="al-call"><select data-lstph="${esc(l.phone)}" aria-label="কলের ফল">${ST.map(([k, t]) => `<option value="${k}" ${(back(l) ? '' : (l.st || '')) === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <input data-lnote="${esc(l.phone)}" maxlength="200" placeholder="নোট (যেমন: সন্ধ্যায় ফোন করতে বলেছে)" value="${esc(l.note || '')}">${l.stAt ? `<small class="muted">${stName(l.st)} · ${ago(l.stAt)}</small>` : ''}</div></div>`).join('')}</div>`
      : leadSt === 'todo' && all.length ? '<p class="al-clear">✅ সব কাজ শেষ! নতুন কেউ নম্বর দিলে, অথবা "ফোন ধরেনি" (১ দিন পর) বা "পরে কিনবে" (৩ দিন পর) আবার ফোন করার সময় হলে এখানে আসবে।</p>'
      : '<p class="muted small" style="margin:8px 2px">এখনো কেউ নেই। যে নাম আর সঠিক নম্বর লিখে অর্ডার না দিয়ে চলে যায়, সে এখানে আসবে।</p>'}
    <details class="al-fb"><summary>${ic('megaphone')} Facebook-এ এদের আবার অ্যাড দেখাবেন কীভাবে</summary>
      <ol>
        <li><b>নিজে থেকেই (Pixel):</b> কেউ এই ফর্মে নাম আর নম্বর দিলেই Facebook Pixel-এ "InitiateCheckout" আর "Lead" যায়। অর্ডার দিলে "Purchase" যায়। "অ্যাডভান্সড ম্যাচিং" চালু থাকলে নম্বরটা গোপন কোড (হ্যাশ) হয়ে যায়, যাতে Facebook মানুষটাকে চেনে।</li>
        <li>Ads Manager → <b>Audiences → Create audience → Custom audience → Website</b> → আমাদের Pixel → "InitiateCheckout" (শেষ ৭ দিন) বেছে নিন। তারপর <b>Exclude</b> করুন: "Purchase" (শেষ ৭ দিন)। নাম দিন, যেমন "ফর্ম পূরণ, কেনেনি"।</li>
        <li>নতুন অ্যাড সেটে এই অডিয়েন্স দিন, বাজেট কম রাখুন। <b>Frequency cap</b> দিনে ৪–৫ বার করুন (Reach objective বা Advantage+ এ "frequency" সেটিং)। ২–৩ দিনের একটা অফার বা কাউন্টডাউন দেখালে বেশি কাজ করে।</li>
        <li><b>হাতে তালিকা দিয়েও করা যায়:</b> উপরের "CSV" ডাউনলোড করে Custom audience → <b>Customer list</b>-এ আপলোড করুন (ফোন নম্বর +880 আকারে দেওয়া আছে)।</li>
      </ol></details>`;
  $$('[data-ls]', box).forEach((b) => b.onclick = () => { leadSrc = b.dataset.ls; drawLeads(box, S); });
  $$('[data-lst]', box).forEach((b) => b.onclick = () => { leadSt = b.dataset.lst; drawLeads(box, S); });
  $$('[data-lstph]', box).forEach((el) => el.onchange = async () => { try { await S.setOne('leads', el.dataset.lstph, { st: el.value, stAt: Date.now() }); toast(`রাখা হলো: ${stName(el.value)}`, 'ok'); drawLeads(box, S); } catch (e) { toast(e.message, 'bad'); } });
  $$('[data-lnote]', box).forEach((el) => el.onchange = async () => { try { await S.setOne('leads', el.dataset.lnote, { note: el.value.trim().slice(0, 200), stAt: Date.now() }); toast('নোট রাখা হলো', 'ok'); } catch (e) { toast(e.message, 'bad'); } });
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

// ---------- the ad report: where visitors from the ads go, step by step ----------
const CH = { fbad: 'Facebook অ্যাড', fb: 'Facebook (পোস্ট/শেয়ার)', direct: 'সরাসরি লিংক', google: 'Google অ্যাড', search: 'গুগল সার্চ', youtube: 'YouTube', refer: 'রেফার', other: 'অন্য' };
const PK = { combo_mains: 'দুই পত্রের মূল বই', combo_books: 'মূল বই + সমাধান (দুই পত্র)', combo_all: '৪টি বই + কোর্স', p1_main: '১ম পত্র মূল বই', p1_sol: '১ম পত্র সমাধান', p1_both: '১ম পত্র বই+সমাধান', p2_main: '২য় পত্র মূল বই', p2_sol: '২য় পত্র সমাধান', p2_both: '২য় পত্র বই+সমাধান', course_p1: '১ম পত্র কোর্স', course_p2: '২য় পত্র কোর্স', course_both: 'দুই পত্রের কোর্স' };
const pc = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export function funnelHtml(n) {
  const f = n.f;
  if (!f.open) return '<p class="small muted">ধাপের হিসাব শুরু হয়েছে ২৫ ডিসেম্বর থেকে — নতুন ভিজিট এলে এখানে দেখাবে।</p>';
  const steps = [['পাতা খুলেছে', f.open], ['কিছু বেছেছে', f.pick], ['অর্ডার ফর্ম পর্যন্ত এসেছে', f.form], ['নাম-নম্বর দিয়েছে', f.lead], ['অর্ডার করেছে', f.order]];
  const ch = Object.entries(n.chans).sort((a, b) => b[1].open - a[1].open);
  const pk = Object.entries(n.picks).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return `<h4 class="al-fh">বিজ্ঞাপনের রিপোর্ট <small class="muted">— গত ৩০ দিন</small> <button class="btn small ghost" data-rep>${ic('copy')} রিপোর্ট কপি</button></h4>
    <ol class="al-steps">${steps.map(([t, c], i) => `<li><span>${t}</span><i style="width:${Math.max(3, pc(c, f.open))}%"></i><b>${toBn(c)}</b><small>${i ? `${toBn(pc(c, steps[i - 1][1]))}% আগের ধাপ থেকে` : '১০০%'}</small></li>`).join('')}</ol>
    ${ch.length ? `<table class="al-tb"><thead><tr><th>কোথা থেকে এসেছে</th><th>ভিজিট</th><th>নম্বর দিয়েছে</th><th>অর্ডার</th></tr></thead><tbody>${ch.map(([k, x]) => `<tr><td>${CH[k] || k}</td><td>${toBn(x.open)}</td><td>${toBn(x.lead)}</td><td>${toBn(x.order)} <small class="muted">(${toBn(pc(x.order, x.open))}%)</small></td></tr>`).join('')}</tbody></table>` : ''}
    ${pk.length ? `<p class="small"><b>সবচেয়ে বেশি বাছা:</b> ${pk.map(([k, c]) => `${PK[k] || k} (${toBn(c)})`).join(' · ')}</p>` : ''}
    <p class="small muted">ডেমো খুলেছে ${toBn(f.demo)} বার · ক্যাশ অন ডেলিভারি ${toBn(f.cod)} · অনলাইন পেমেন্ট ${toBn(f.online)}</p>`;
}
async function copyReport(o, n) {
  const f = n.f;
  const lines = [`${o.title} — গত ৩০ দিনের রিপোর্ট`, `ভিজিট ${toBn(n.visits)} · অর্ডার ${toBn(n.orders)} · বিক্রি ${fmtTk(n.sales)} · ভিজিট→অর্ডার ${toBn(n.rate)}%`,
    `ধাপ: খুলেছে ${toBn(f.open)} → বেছেছে ${toBn(f.pick)} → ফর্মে এসেছে ${toBn(f.form)} → নম্বর দিয়েছে ${toBn(f.lead)} → অর্ডার ${toBn(f.order)}`,
    ...Object.entries(n.chans).map(([k, x]) => `${CH[k] || k}: ভিজিট ${toBn(x.open)}, নম্বর ${toBn(x.lead)}, অর্ডার ${toBn(x.order)}`)];
  try { await navigator.clipboard.writeText(lines.join('\n')); toast('রিপোর্ট কপি হয়েছে', 'ok'); } catch { prompt('রিপোর্ট', lines.join(' | ')); }
}
