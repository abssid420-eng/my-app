// "Partner order": a partner buys books from us at a lower price to sell in their own area. The server works out
// every price again (functions/partnerbuy.js); quote() here is the same sum, for the page. Also the admin's part.
import { $, $$, esc, ic, toast, toBn, modal, once } from './ui.js';
import { isEn } from './i18n.js';
import { DISTRICTS } from './districts.js';
import { drawLoss, leastPct } from './admin-partnerplan.js';
import { load, nameOf } from './partner-products.js';
import { tk, day } from './partner.js';

const L = (bn, en) => (isEn() ? en : bn);
const N = (n) => (isEn() ? String(n) : toBn(n));
export const BUY = { at: [10000, 50000, 100000], pct: [20, 25, 30], own: {} };
const rates = (cfg, id) => cfg.own[id] || cfg.pct;
const ST = { new: ['কনফার্ম হওয়া বাকি', 'Waiting for our call'], ok: ['কনফার্ম, টাকা বাকি', 'Confirmed, to be paid'], paid: ['টাকা পেয়েছি, প্যাক হচ্ছে', 'Paid, being packed'], sent: ['কুরিয়ারে', 'With the courier'], done: ['পৌঁছেছে', 'Delivered'], no: ['বাতিল', 'Cancelled'] };
const digit = (s) => Number(String(s).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '')) || 0;

export function quote(lines, cfg) {
  const one = (l, t) => { const pct = (cfg.own[l.id] || cfg.pct)[t]; return { pct, price: Math.round((l.mrp * (100 - pct)) / 100) }; };
  const base = lines.reduce((a, l) => a + one(l, 0).price * l.qty, 0);
  const step = base >= cfg.at[2] ? 2 : base >= cfg.at[1] ? 1 : 0; const out = lines.map((l) => ({ ...l, ...one(l, step) }));
  return { lines: out, base, step, sum: out.reduce((a, l) => a + l.price * l.qty, 0), student: out.reduce((a, l) => a + l.student * l.qty, 0), mrp: out.reduce((a, l) => a + l.mrp * l.qty, 0) };
}

// the same as functions/partnerbuy.js: the coupon an order can use, what a small order misses, how many books may come back
export const couponFor = (orders, base, now = Date.now()) => orders.filter((o) => o.gift && o.gift.amt > 0 && !o.gift.used && o.gift.until > now && base >= o.gift.need).sort((a, b) => b.gift.amt - a.gift.amt)[0] || null;
export function missed(lines, cfg, cut = 0) { return Math.max(0, lines.reduce((a, l) => a + Math.max(0, Math.round((l.mrp * (100 - l.pct)) / 100) - Math.round((l.mrp * (100 - (cfg.own[l.id] || cfg.pct)[2])) / 100)) * l.qty, 0) - cut); }
const backMax = (o, rule) => (rule.pct > 0 ? Math.max(1, Math.floor((o.lines.reduce((a, l) => a + l.qty, 0) * rule.pct) / 100)) : 0);
const BST = { new: ['ফেরতের অনুরোধ দেখা হচ্ছে', 'Return being checked'], come: ['বইগুলো আমাদের পাঠান', 'Send the books to us'], paid: ['ফেরতের টাকা পাঠানো হয়েছে', 'Refund sent'], no: ['ফেরত নেওয়া গেল না', 'Return not accepted'] };

// b: the dashboard; run: sends to the server and draws the page again
export async function drawBuy(el, { S, b, view, run, later }) {
  const cfg = b.buy || BUY; let all;
  try { all = (await load(S)).filter((p) => p.kind !== 'c'); } catch { el.innerHTML = `<section class="card"><p>${L('বইয়ের তালিকা আনা গেল না। ইন্টারনেট দেখে আবার খুলুন।', 'The books could not be loaded. Check your internet and open this again.')}</p></section>`; return; }
  const kinds = [['bv', 'বাংলা ভার্সন', 'Bangla Version'], ['ev', 'English Version', 'English Version']].filter(([k]) => all.some((p) => p.kind === k));
  const wa = `88${String(((await S.getAppSettings().catch(() => ({}))) || {}).waNumber || '01940397703').replace(/\D/g, '').replace(/^88/, '')}`;
  // the percent of a step: one number, or from–to when the books differ
  const span = (t) => { const l = all.map((p) => rates(cfg, p.id)[t]); const a = Math.min(...l); const z = Math.max(...l); return a === z ? `${N(a)}%` : `${N(a)}–${N(z)}%`; };
  const qty = view.bq || (view.bq = {}); const kind = () => view.bk || (kinds[0] || [])[0];
  const picked = () => all.filter((p) => qty[p.id] > 0).map((p) => ({ id: p.id, qty: qty[p.id], student: p.price, mrp: p.mrp }));
  const old = b.buys || []; const plan = b.plan || { back: { pct: 0, days: 0 }, next: { on: false } };
  const gotAt = (o) => ((o.log || []).filter((l) => l.st === 'done').pop() || o).at; const canBack = (o) => o.st === 'done' && (!o.back || o.back.st === 'no') && plan.back.pct > 0 && Date.now() < gotAt(o) + plan.back.days * 864e5;
  const gifts = old.filter((o) => o.gift && o.gift.amt > 0 && !o.gift.used && o.gift.until > Date.now());
  const extra = (o) => `${o.cut ? `<p class="pt-tip">${L(`PO-${N(o.cutNo)}-এর কুপনে ${tk(o.cut)} কম`, `${tk(o.cut)} off by the coupon of PO-${o.cutNo}`)}</p>` : ''}${o.back ? `<p class="pb-bk"><b>${L(...BST[o.back.st])}</b> ${o.back.items.map((i) => `${esc(nameOf(o.lines.find((l) => l.id === i.id) || { id: i.id, title: '' }))} × ${N(i.qty)}`).join(', ')}${o.back.st === 'no' ? '' : ` · ${tk(o.back.amt)}`}${o.back.trx ? ` · ${esc(o.back.trx)}` : ''}${o.back.why ? ` · ${esc(o.back.why)}` : ''}</p>${o.back.st === 'new' ? `<button type="button" class="pt-link" data-bs="${esc(o.id)}">${L('ফেরতের অনুরোধ বাতিল', 'Cancel the return')}</button>` : ''}` : ''}${canBack(o) ? `<button type="button" class="pt-link" data-bb="${esc(o.id)}">${ic('undo')} ${L(`অবিক্রীত বই ফেরত, ${day(gotAt(o) + plan.back.days * 864e5)} পর্যন্ত`, `Return unsold books, until ${day(gotAt(o) + plan.back.days * 864e5)}`)}</button>` : ''}`;
  el.innerHTML = `<button type="button" class="pt-link pt-back" data-tab="home">${ic('back')} ${L('হোমে ফিরুন', 'Back to home')}</button>
    <section class="pt-hd"><h2>${L('কম দামে বই কিনুন, এলাকায় বিক্রি করুন', 'Buy books for less, sell in your area')}</h2><p>${L('কলেজ, কোচিং বা লাইব্রেরিতে নিজে বই পৌঁছে দিন। লাভ পুরোটাই আপনার।', 'Take the books to colleges, coaching centres or shops yourself. The whole profit is yours.')}</p>
      <dl class="pb-tier">${cfg.at.map((a, t) => `<div><dt>${L(`${tk(a)} থেকে`, `From ${tk(a)}`)}</dt><dd>${span(t)}</dd></div>`).join('')}</dl><p class="pb-ask">${L('ছাড় বইয়ের গায়ের দামের ওপর। এর চেয়ে বড় অর্ডারে আরও ছাড়ের জন্য আমাদের সাথে কথা বলুন।', 'Off the printed price. For a larger order, talk to us about a better rate.')}</p><a class="pt-b line" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(L(`আসসালামু আলাইকুম, আমি পার্টনার ${b.name}। বড় Partner order নিয়ে কথা বলতে চাই।`, `Hello, I am ${b.name}, a partner. I would like to talk about a large partner order.`))}">${ic('chat')} ${L('WhatsApp-এ কথা বলুন', 'Talk on WhatsApp')}</a></section>
    ${gifts.map((o) => `<section class="pt-cpn">${ic('gift')}<span><b>${L(`${tk(o.gift.amt)} কুপন`, `${tk(o.gift.amt)} coupon`)}</b><small>${L(`${day(o.gift.until)}-এর মধ্যে কমপক্ষে ${tk(o.gift.need)}-এর অর্ডারে নিজে থেকেই কাটা যাবে।`, `Taken off an order of ${tk(o.gift.need)} or more by ${day(o.gift.until)}.`)}</small></span></section>`).join('')}
    ${old.length ? `<section class="card pb-old"><h3>${L('আমার Partner order', 'My partner orders')}</h3><ul>${old.map((o) => `<li><div class="pt-h"><b>PO-${N(o.no)}</b><span class="pb-st s-${o.st}">${o.self ? L('আপনি বাতিল করেছেন', 'You cancelled it') : L(...ST[o.st])}</span></div><p>${o.lines.map((l) => `${esc(nameOf(l))}${/-ev$/.test(l.id) ? ' (English Version)' : ''} × ${N(l.qty)}`).join(', ')}</p>
      <p><b>${tk(o.total)}</b> <small>${day(o.at)}${o.fee ? L(` · কুরিয়ার ${tk(o.fee)} সহ`, ` · with ${tk(o.fee)} courier`) : ''}${o.track ? ` · ${L('ট্র্যাকিং', 'Tracking')} ${esc(o.track)}` : ''}${o.trx ? ` · ${esc(o.trx)}` : ''}</small></p>${o.why ? `<p class="pt-tip">${esc(o.why)}</p>` : ''}${o.st === 'new' ? `<button type="button" class="pt-link" data-bx="${esc(o.id)}">${L('বাতিল করুন', 'Cancel')}</button>` : ''}${extra(o)}</li>`).join('')}</ul></section>` : ''}
    <section class="card pb-list"><h3>${L('কোন বই কয়টা নেবেন', 'Which books, how many')}</h3>${kinds.length > 1 ? `<div class="pt-tabs">${kinds.map(([k, n, e]) => `<button type="button" data-bk="${k}">${L(n, e)}</button>`).join('')}</div>` : ''}<ul></ul></section>
    <div class="pb-side"><section class="card pb-sum" aria-live="polite"></section>
    <form class="card pt-form pb-form" novalidate><h3>${L('বই কোথায় পাঠাব', 'Where to send the books')}</h3>
      <div class="pt-2"><label>${L('নাম', 'Name')}<input name="name" maxlength="60" autocomplete="name"></label><label>${L('মোবাইল নম্বর', 'Mobile number')}<input name="phone" type="tel" inputmode="tel" maxlength="16"></label></div>
      <label>${L('জেলা', 'District')}<input name="district" maxlength="30" list="pbD"></label><datalist id="pbD">${isEn() ? '' : DISTRICTS.map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
      <label>${L('পুরো ঠিকানা', 'Full address')}<input name="address" maxlength="300" autocomplete="street-address"></label>
      <label>${L('কোথায় বিক্রি করবেন (ঐচ্ছিক)', 'Where you will sell (optional)')}<input name="note" maxlength="300" placeholder="${L('যেমন কলেজের নাম', 'e.g. the college')}"></label>
      <button class="pt-b navy">${L('অর্ডার পাঠান', 'Send the order')}</button>
      <p class="pt-tip">${L('এখন টাকা দিতে হবে না। আমরা ফোন করে কুরিয়ার খরচসহ মোট টাকা জানাব, তারপর টাকা দেবেন।', 'You pay nothing now. We call you with the total, courier included, and you pay after that.')}</p></form></div>`;
  el.insertAdjacentHTML('beforeend', `<div class="pb-bar" hidden><span><small></small><b></b></span><button type="button" class="pt-b gold">${L('ঠিকানা দিন', 'Address')}</button></div>`);
  $('.pb-bar button', el).onclick = () => $('.pb-side', el).scrollIntoView({ behavior: 'smooth' });
  const f = $('.pb-form', el); const w = view.bf || { name: b.info ? b.info.full : b.name, phone: b.phone || '', district: (b.info || {}).district || '', address: '', note: '' }; view.bf = w;
  for (const k of Object.keys(w)) { f.elements[k].value = w[k] || ''; f.elements[k].oninput = (e) => { w[k] = e.target.value; }; }
  const sum = () => {
    const q = quote(picked(), cfg); const g = couponFor(old, q.base); q.cut = g ? Math.min(g.gift.amt, q.sum) : 0; q.sum -= q.cut; const more = plan.next.on && q.base >= cfg.at[0] ? missed(q.lines, cfg, q.cut) : 0; const next = q.base < cfg.at[0] ? 0 : q.step < 2 ? q.step + 1 : -1;
    $$('[data-pp]', el).forEach((x) => { const p = all.find((y) => y.id === x.dataset.pp); const pc = rates(cfg, p.id)[q.step]; const v = tk(Math.round((p.mrp * (100 - pc)) / 100)); x.innerHTML = `${L(`আপনার ${v}`, `Yours ${v}`)} <mark>−${N(pc)}%</mark>`; });
    const bar = next < 0 ? 100 : Math.round((q.base / cfg.at[next]) * 100); const left = next < 0 ? 0 : cfg.at[next] - q.base;
    $('.pb-sum', el).innerHTML = `<h3>${L('হিসাব', 'Total')}</h3><div class="pt-led"><div><span>${L('গায়ের দাম', 'Printed price')}</span><b>${tk(q.mrp)}</b></div>${q.cut ? `<div><span>${L('কুপন', 'Coupon')}</span><b>−${tk(q.cut)}</b></div>` : ''}<div><span>${L('আপনি দেবেন', 'You pay')}</span><b>${tk(q.sum)}</b></div><div class="sum"><span>${q.mrp > q.student ? L('গায়ের দামে বিক্রি করলে লাভ', 'Profit at the printed price') : L('সব বিক্রি হলে লাভ', 'Profit when all are sold')}</span><b>${tk(q.mrp - q.sum)}</b></div>${q.mrp > q.student ? `<div><span>${L('ওয়েবসাইটের দামে বিক্রি করলে', 'At the website’s price')}</span><b${q.student < q.sum ? ' class="pb-minus"' : ''}>${q.student < q.sum ? `${L('ক্ষতি', 'Loss')} ${tk(q.sum - q.student)}` : tk(q.student - q.sum)}</b></div>` : ''}</div>
      ${next < 0 ? '' : `<div class="pt-bar" role="img" aria-label="${N(bar)}%"><i style="width:${bar}%"></i></div><p>${next ? L(`আর ${tk(left)}-এর বই নিলে ছাড় ${span(next)}।`, `Add ${tk(left)} more for ${span(next)} off.`) : L(`আর ${tk(left)}-এর বই নিলে অর্ডার করা যাবে।`, `Add ${tk(left)} more to be able to order.`)}</p>`}${more >= 50 ? `<p class="pb-gift">${ic('gift')} ${L(`টাকা দিলে পরের অর্ডারের জন্য ${tk(more)} কুপন পাবেন, মেয়াদ ${N(plan.next.days)} দিন।`, `Once paid, you get a ${tk(more)} coupon for your next order, good for ${plan.next.days} days.`)}</p>` : ''}<p class="pt-tip">${L('কুরিয়ার খরচ এর বাইরে।', 'The courier charge is extra.')}</p>`;
    const bb = $('.pb-bar', el); bb.hidden = !q.sum; $('b', bb).textContent = tk(q.sum); $('small', bb).textContent = q.base < cfg.at[0] ? L(`আর ${tk(left)} হলে অর্ডার`, `${tk(left)} more to order`) : L(`লাভ ${tk(q.mrp - q.sum)} পর্যন্ত`, `Up to ${tk(q.mrp - q.sum)} profit`);
    $('button.navy', f).disabled = q.base < cfg.at[0]; return q;
  };
  const rows = () => {
    $$('[data-bk]', el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.bk === kind()));
    $('.pb-list ul', el).innerHTML = all.filter((p) => p.kind === kind()).map((p) => `<li>${p.img ? `<img src="${esc(p.img)}" alt="" width="54" height="72" loading="lazy">` : `<i>${ic('book')}</i>`}<span><b>${esc(nameOf(p))}</b><small>${L('গায়ের দাম', 'Printed price')} ${tk(p.mrp)}${p.mrp > p.price ? `<br>${L('ওয়েবসাইটে', 'On the website')} ${tk(p.price)}` : ''}</small><em data-pp="${esc(p.id)}"></em></span>
      <span class="pb-q"><button type="button" data-q="-1" data-i="${esc(p.id)}" aria-label="${L('একটা কমান', 'One less')}">−</button><input inputmode="numeric" maxlength="4" data-qi="${esc(p.id)}" aria-label="${esc(nameOf(p))}: ${L('কয়টা', 'how many')}" value="${N(qty[p.id] || 0)}"><button type="button" data-q="1" data-i="${esc(p.id)}" aria-label="${L('একটা বাড়ান', 'One more')}">+</button></span></li>`).join('');
    const set = (id, n) => { qty[id] = Math.max(0, Math.min(1000, n)); sum(); };
    $$('[data-q]', el).forEach((x) => { x.onclick = () => { const id = x.dataset.i; set(id, (qty[id] || 0) + Number(x.dataset.q)); $(`[data-qi="${id}"]`, el).value = N(qty[id]); }; });
    $$('[data-qi]', el).forEach((x) => { x.onfocus = () => x.select(); x.oninput = () => set(x.dataset.qi, digit(x.value)); x.onblur = () => { x.value = N(qty[x.dataset.qi] || 0); }; });
    sum();
  };
  $$('[data-bk]', el).forEach((x) => { x.onclick = () => { view.bk = x.dataset.bk; rows(); }; });
  $$('[data-bx]', el).forEach((x) => { x.onclick = once(x, () => run({ do: 'promoBuyStop', id: x.dataset.bx }, L('অর্ডার বাতিল হয়েছে', 'Order cancelled'))); });
  $$('[data-bs]', el).forEach((x) => { x.onclick = once(x, () => run({ do: 'promoBuyBackStop', id: x.dataset.bs }, L('অনুরোধ বাতিল হয়েছে', 'Request cancelled'))); });
  $$('[data-bb]', el).forEach((x) => { x.onclick = () => {
    const o = old.find((y) => y.id === x.dataset.bb); const max = backMax(o, plan.back);
    const md = modal(`<form class="pt pt-in pt-form" data-notr novalidate><h2>${L('অবিক্রীত বই ফেরত', 'Return unsold books')}</h2><p>${L(`এই অর্ডারের সর্বোচ্চ ${N(max)}টা অক্ষত বই ফেরত দিতে পারবেন। কুরিয়ার খরচ আপনার।`, `At most ${max} unharmed books of this order. You pay the courier.`)}</p>${o.lines.map((l, i) => `<label class="pb-bl"><span>${esc(nameOf(l))}${/-ev$/.test(l.id) ? ' (English Version)' : ''}<small>${L(`কিনেছেন ${N(l.qty)}টা`, `You bought ${l.qty}`)}</small></span><input data-b="${i}" inputmode="numeric" maxlength="4" value="${N(0)}"></label>`).join('')}<label>${L('কারণ (ঐচ্ছিক)', 'Reason (optional)')}<input name="note" maxlength="200"></label><button class="pt-b navy">${L('অনুরোধ পাঠান', 'Send the request')}</button><p class="pt-tip">${L('আমরা রাজি হলে বই পাঠাবেন। বই অক্ষত পেলে টাকা ফেরত পাঠাব।', 'Send the books after we agree. We refund you when they arrive unharmed.')}</p></form>`);
    const fm = $('form', md.el); fm.onsubmit = async (e) => { e.preventDefault(); const go = $('button.navy', fm); if (go.disabled) return; go.disabled = true; const items = o.lines.map((l, i) => ({ id: l.id, qty: digit($(`[data-b="${i}"]`, fm).value) })).filter((i) => i.qty > 0); if (await run({ do: 'promoBuyBack', id: o.id, data: { items, note: fm.elements.note.value.trim() } }, L('অনুরোধ পাঠানো হয়েছে', 'Request sent'))) md.close(); else go.disabled = false; };
  }; });
  f.onsubmit = async (e) => {
    e.preventDefault(); const go = $('button.navy', f); if (go.disabled) return; if (b.pending) { later(); return; } go.disabled = true; const q = sum(); go.disabled = true;
    const had = { ...qty }; view.bq = {}; // the page is drawn again after a good order, empty
    const r = await run({ do: 'promoBuy', data: { ...w, items: picked().map(({ id, qty: n }) => ({ id, qty: n })) }, total: q.sum }, L('অর্ডার পাঠানো হয়েছে। আমরা ফোন করব।', 'Order sent. We will call you.'));
    if (r) window.scrollTo(0, 0); else { view.bq = had; Object.assign(qty, had); go.disabled = false; }
  };
  rows();
}

// ---------- admin: the partners' orders and their rates (Bangla only, like the rest of the admin) ----------
export function adminBuy(list, cfg) {
  const row = (o) => `<article class="card pa-req pa-buy"><div class="pa-hd"><h3>PO-${toBn(o.no)}</h3><b>${tk(o.total)}</b><span class="chip ${o.st === 'new' ? 'warn' : ''}">${ST[o.st][0]}</span><span>${esc(o.who)} (OA-${toBn(o.pno)})</span><small>${day(o.at)}</small></div>
      <p>${o.lines.map((l) => `${esc(l.title)} × <b>${toBn(l.qty)}</b> (${tk(l.price)}, ${toBn(l.pct)}% ছাড়)`).join('<br>')}</p>
      <p>${esc(o.name)}, <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>, ${esc(o.address)}, ${esc(o.district)}${o.note ? `<br><small>${esc(o.note)}</small>` : ''}</p>
      <p class="pa-note">${o.special != null ? 'আলোচনা করে ঠিক করা ছাড় · ' : ''}গায়ের দামে ${tk(o.mrp)}, ওয়েবসাইটের দামে ${tk(o.student)}${o.cut ? ` · কুপনে ${tk(o.cut)} কম` : ''}${o.gift ? ` · পরের অর্ডারের কুপন ${tk(o.gift.amt)}${o.gift.used ? ' (ব্যবহার হয়েছে)' : ''}` : ''}${o.fee ? ` · কুরিয়ার ${tk(o.fee)}` : ''}${o.trx ? ` · ${esc(o.trx)}` : ''}${o.track ? ` · ট্র্যাকিং ${esc(o.track)}` : ''}${o.self ? ' · পার্টনার নিজে বাতিল করেছেন' : o.why ? ` · ${esc(o.why)}` : ''}</p>
      ${o.back ? `<p class="pa-bk"><b>${{ new: 'বই ফেরত দিতে চান', come: 'ফেরত বইয়ের অপেক্ষা', paid: 'বই ফেরত নিয়ে টাকা দেওয়া হয়েছে', no: 'বই ফেরত নেওয়া হয়নি' }[o.back.st]}:</b> ${o.back.items.map((i) => `${esc((o.lines.find((l) => l.id === i.id) || {}).title || i.id)} × ${toBn(i.qty)}`).join(', ')} · ${tk(o.back.amt)}${o.back.note ? ` · ${esc(o.back.note)}` : ''}${o.back.trx ? ` · ${esc(o.back.trx)}` : ''}${o.back.why ? ` · ${esc(o.back.why)}` : ''}</p>` : ''}
      <div class="pa-act">${o.back && o.back.st === 'new' ? `<button class="btn small" data-kc="${esc(o.id)}">${ic('check')} রাজি, বই পাঠাতে বলুন</button>` : o.back && o.back.st === 'come' ? `<button class="btn small" data-kp="${esc(o.id)}">${ic('send')} বই পেয়েছি, টাকা পাঠিয়েছি</button>` : ''}${o.back && ['new', 'come'].includes(o.back.st) ? `<button class="btn small ghost" data-kn="${esc(o.id)}">ফেরত নেব না</button>` : ''}${{ new: 'কনফার্ম করুন', ok: 'টাকা পেয়েছি', paid: 'কুরিয়ারে দিয়েছি', sent: 'পৌঁছেছে' }[o.st] ? `<button class="btn small" data-bo="${esc(o.id)}">${ic('check')} ${{ new: 'কনফার্ম করুন', ok: 'টাকা পেয়েছি', paid: 'কুরিয়ারে দিয়েছি', sent: 'পৌঁছেছে' }[o.st]}</button>` : ''}${['new', 'ok'].includes(o.st) ? `<button class="btn small ghost" data-bn="${esc(o.id)}">বাতিল</button>` : ''}</div></article>`;
  const live = (o) => !['done', 'no'].includes(o.st) || (o.back && ['new', 'come'].includes(o.back.st)); const open = list.filter(live); const old = list.filter((o) => !live(o));
  return `<div class="pa-top pa-offh"><h3 class="pa-h">Partner order${open.length ? ` (${toBn(open.length)})` : ''}</h3><button class="btn small ghost" id="pbCfg">${ic('edit')} ছাড়ের নিয়ম</button></div>
    <p class="pa-note">${cfg.at.map((a, t) => `${tk(a)} থেকে ${toBn(cfg.pct[t])}%`).join(', ')} ছাড়, গায়ের দামের ওপর${Object.keys(cfg.own).length ? ` (${toBn(Object.keys(cfg.own).length)}টা পণ্যে আলাদা হার)` : ''}।</p>
    <div id="pbLoss"></div>${open.map(row).join('')}${old.length ? `<details><summary>আগের Partner order (${toBn(old.length)})</summary>${old.map(row).join('')}</details>` : ''}`;
}
export function wireAdminBuy(v, { S, list, cfg, reload }) {
  const send = async (d, md) => { try { await S.battle(d); toast('সেভ হয়েছে', 'ok'); if (md) md.close(); reload(); } catch (e) { toast(e.message, 'bad'); } };
  const of = (id) => list.find((o) => o.id === id);
  const ask = (o, st, title, body, read) => { const md = modal(`<h2>${title}</h2>${body}<div class="row-end"><button class="btn" id="pbGo">${ic('check')} সেভ</button></div>`); $('#pbGo', md.el).onclick = once($('#pbGo', md.el), () => send({ do: 'promoBuySet', id: o.id, st, data: read(md.el) }, md)); };
  $$('[data-bo]', v).forEach((x) => { x.onclick = () => { const o = of(x.dataset.bo); const t = `PO-${toBn(o.no)}`;
    if (o.st === 'new') ask(o, 'ok', `${t} কনফার্ম করুন`, `<p>আগে ${esc(o.phone)} নম্বরে কথা বলে নিন। মোট টাকা পার্টনারের কাছে নোটিফিকেশনে যাবে।</p><div class="form-row"><label class="field"><span>কুরিয়ার খরচ (৳)</span><input id="pbF" type="number" min="0" value="0"></label><label class="field"><span>আলাদা ছাড় ঠিক হলে, সব বইয়ে (%)</span><input id="pbB" type="number" min="0" max="50" placeholder="খালি = নিয়মের ছাড়"></label></div>`, (m) => ({ fee: +$('#pbF', m).value, special: $('#pbB', m).value.trim() }));
    else if (o.st === 'ok') ask(o, 'paid', `${t}: ${tk(o.total)} পেয়েছি`, '<label class="field"><span>TrxID বা কীভাবে পেয়েছেন</span><input id="pbT" maxlength="60" autocomplete="off"></label>', (m) => ({ trx: $('#pbT', m).value }));
    else if (o.st === 'paid') ask(o, 'sent', `${t} কুরিয়ারে দিয়েছি`, '<label class="field"><span>ট্র্যাকিং নম্বর (থাকলে)</span><input id="pbK" maxlength="80" autocomplete="off"></label>', (m) => ({ track: $('#pbK', m).value }));
    else send({ do: 'promoBuySet', id: o.id, st: 'done', data: {} }); }; });
  $$('[data-bn]', v).forEach((x) => { x.onclick = () => { const o = of(x.dataset.bn); ask(o, 'no', `PO-${toBn(o.no)} বাতিল`, '<label class="field"><span>কারণ (পার্টনার দেখবেন)</span><input id="pbW" maxlength="160"></label>', (m) => ({ why: $('#pbW', m).value })); }; });
  const back = (o, st, title, body, read) => { const md = modal(`<h2>${title}</h2>${body}<div class="row-end"><button class="btn" id="pbGo">${ic('check')} সেভ</button></div>`); $('#pbGo', md.el).onclick = once($('#pbGo', md.el), () => send({ do: 'promoBuyBackSet', id: o.id, st, data: read(md.el) }, md)); };
  $$('[data-kc]', v).forEach((x) => { x.onclick = once(x, () => send({ do: 'promoBuyBackSet', id: x.dataset.kc, st: 'come', data: {} })); });
  $$('[data-kp]', v).forEach((x) => { x.onclick = () => { const o = of(x.dataset.kp); back(o, 'paid', `ফেরত বইয়ের ${tk(o.back.amt)}`, `<p>আগে গুনে দেখুন বইগুলো অক্ষত আছে কি না। তারপর ${esc(o.phone)} নম্বরে কথা বলে টাকা পাঠিয়ে এখানে লিখুন। এই বোতাম নিজে টাকা পাঠায় না।</p><label class="field"><span>TrxID বা কীভাবে পাঠিয়েছেন</span><input id="pbT" maxlength="60" autocomplete="off"></label>`, (m) => ({ trx: $('#pbT', m).value, amt: o.back.amt })); }; });
  $$('[data-kn]', v).forEach((x) => { x.onclick = () => back(of(x.dataset.kn), 'no', 'বই ফেরত নেব না', '<label class="field"><span>কারণ (পার্টনার দেখবেন)</span><input id="pbW" maxlength="160"></label>', (m) => ({ why: $('#pbW', m).value })); });
  drawLoss($('#pbLoss', v), { S, cfg, fix: () => $('#pbCfg', v).click() });
  $('#pbCfg', v).onclick = once($('#pbCfg', v), async () => {
    const all = (await load(S)).filter((p) => p.kind !== 'c'); const box = (k, i, val, ph = '') => `<input class="input" type="number" min="0" ${k === 'at' ? '' : 'max="50"'} data-k="${esc(k)}" data-n="${i}" value="${val}" placeholder="${ph}" aria-label="${esc(k)} ${i + 1}">`;
    const md = modal(`<h2>Partner order-এর ছাড়</h2><p class="pa-note">ছাড় বইয়ের গায়ের দামের ওপর, সর্বোচ্চ ৫০%। লাল ঘর মানে সেই ছাড়ে পার্টনারের দাম ওয়েবসাইটের দামের সমান বা বেশি। কোনো পণ্যের ঘর খালি রাখলে "সব পণ্য" সারির হার খাটবে।</p>
      <div class="pa-rate"><b>কত টাকার অর্ডার থেকে (৳)</b>${cfg.at.map((a, i) => box('at', i, a)).join('')}<b>সব পণ্য (%)</b>${cfg.pct.map((a, i) => box('pct', i, a)).join('')}
      ${all.map((p) => `<span>${esc(nameOf(p))}${p.kind === 'ev' ? ' (English Version)' : ''}<small>গায়ে ${tk(p.mrp)}${p.mrp > p.price ? `, ওয়েবসাইটে ${tk(p.price)} · কমপক্ষে ${toBn(leastPct(p))}% দিন` : ''}</small></span>${[0, 1, 2].map((i) => box(p.id, i, cfg.own[p.id] ? cfg.own[p.id][i] : '', cfg.pct[i])).join('')}`).join('')}</div>
      <div class="row-end"><button class="btn" id="pcG">${ic('check')} সেভ</button></div>`, { wide: true });
    const red = () => { for (const p of all) for (const i of [0, 1, 2]) { const x = md.el.querySelector(`[data-k="${p.id}"][data-n="${i}"]`); const pc = Number(x.value.trim() || md.el.querySelector(`[data-k="pct"][data-n="${i}"]`).value); x.classList.toggle('pa-red', Math.round((p.mrp * (100 - pc)) / 100) >= p.price); } };
    md.el.addEventListener('input', red); red();
    $('#pcG', md.el).onclick = once($('#pcG', md.el), () => {
      const raw = (k) => [0, 1, 2].map((i) => md.el.querySelector(`[data-k="${k}"][data-n="${i}"]`).value.trim()); const pct = raw('pct').map(Number);
      const own = { ...cfg.own }; // a product not on sale now keeps its own rates
      for (const p of all) { const l = raw(p.id); if (l.every((x) => x === '')) delete own[p.id]; else own[p.id] = l.map((x, i) => (x === '' ? pct[i] : Number(x))); }
      return send({ do: 'promoBuyCfg', data: { at: raw('at').map(Number), pct, own } }, md);
    });
  });
}
