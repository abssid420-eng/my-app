// "আগ্রহীদের খাতা": the partner's own list of who wants which book, what they agreed to pay and what is paid; one tap
// turns the open names into a partner order. And "ক্রেতার হয়ে অর্ডার": the partner gives a buyer's address and we
// send the books straight to them. The server part is functions/partnerplan.js.
import { $, $$, esc, ic, toast, toBn, modal, confirmBox } from './ui.js';
import { isEn } from './i18n.js';
import { DISTRICTS } from './districts.js';
import { feeFor } from './coupon.js';
import { load, nameOf } from './partner-products.js';
import { noText } from './partner-account.js';
import { tk } from './partner.js';

const L = (bn, en) => (isEn() ? en : bn);
const N = (n) => (isEn() ? String(n) : toBn(n));
const digit = (s) => Number(String(s).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '')) || 0;
const label = (p) => `${nameOf(p)}${/-ev$/.test(p.id) ? ' (English Version)' : ''}`;

// rows of "which book, how many": get() → [{ id, qty }]
function pick(box, books, items, max, onChange = () => {}) {
  let l = items.length ? items.map((x) => ({ ...x })) : [{ id: (books[0] || {}).id, qty: 1 }];
  const paint = () => {
    box.innerHTML = `${l.map((x, i) => `<div class="bk-it"><select data-i="${i}" aria-label="${L('বই', 'Book')}">${books.map((p) => `<option value="${esc(p.id)}" ${p.id === x.id ? 'selected' : ''}>${esc(label(p))}</option>`).join('')}</select><input data-n="${i}" inputmode="numeric" maxlength="3" value="${N(x.qty)}" aria-label="${L('কয়টা', 'How many')}">${l.length > 1 ? `<button type="button" class="pt-x" data-r="${i}" aria-label="${L('সরান', 'Remove')}">${ic('close')}</button>` : ''}</div>`).join('')}${l.length < Math.min(max, books.length) ? `<button type="button" class="pt-link" data-more>${ic('plus')} ${L('আরেকটা বই', 'Another book')}</button>` : ''}`;
    $$('[data-i]', box).forEach((s) => { s.onchange = () => { l[s.dataset.i].id = s.value; onChange(); }; });
    $$('[data-n]', box).forEach((s) => { s.onfocus = () => s.select(); s.oninput = () => { l[s.dataset.n].qty = digit(s.value); onChange(); }; });
    $$('[data-r]', box).forEach((s) => { s.onclick = () => { l.splice(Number(s.dataset.r), 1); paint(); }; });
    const m = $('[data-more]', box); if (m) m.onclick = () => { l.push({ id: (books.find((p) => !l.some((x) => x.id === p.id)) || books[0]).id, qty: 1 }); paint(); };
    onChange();
  };
  paint();
  // the same book chosen twice is one line
  return () => { const o = {}; for (const x of l) if (x.id && x.qty > 0) o[x.id] = (o[x.id] || 0) + x.qty; return Object.entries(o).map(([id, qty]) => ({ id, qty })); };
}

// ---------- an order for a buyer ----------
export async function forForm(b, { S, run, given = null }) {
  let books; let cfg;
  try { [books, cfg] = await Promise.all([load(S).then((l) => l.filter((p) => p.kind !== 'c')), S.getAppSettings()]); cfg = cfg || {}; } catch { toast(L('বইয়ের তালিকা আনা গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'The books could not be loaded. Check your internet and try again.'), 'bad'); return; }
  const g = given || {}; const md = modal(`<form class="pt pt-in pt-form" data-notr novalidate><h2>${L('ক্রেতার হয়ে অর্ডার দিন', 'Order for a buyer')}</h2><p>${L('আমরা ক্রেতার ঠিকানায় বই পাঠাব। তিনি বই হাতে পেয়ে টাকা দেবেন, কমিশন আপনার।', 'We send the books to the buyer, who pays on delivery. The commission is yours.')}</p>
    <div class="pt-lab">${L('কোন বই, কয়টা', 'Which books, how many')}<div class="bk-its"></div></div>
    <div class="pt-2"><label>${L('ক্রেতার নাম', 'Buyer’s name')}<input name="name" maxlength="60" autocomplete="off" value="${esc(g.name || '')}"></label><label>${L('ক্রেতার মোবাইল', 'Buyer’s mobile')}<input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="off" value="${esc(g.phone || '')}"></label></div>
    <label>${L('জেলা', 'District')}<input name="district" maxlength="30" list="bkD" autocomplete="off"></label><datalist id="bkD">${isEn() ? '' : DISTRICTS.map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
    <label>${L('পুরো ঠিকানা (বাড়ি, রোড, এলাকা, থানা)', 'Full address (house, road, area, thana)')}<input name="address" maxlength="300" autocomplete="off"></label>
    <div class="pt-led bk-sum" aria-live="polite"></div>
    <label class="bk-ok"><input type="checkbox" name="ok"> <span>${L('ক্রেতা অর্ডারটায় রাজি আছেন। Orbit তাঁকে ফোন করে কনফার্ম করবে।', 'The buyer has agreed to this order. Orbit will phone them to confirm.')}</span></label>
    <button class="pt-b navy">${L('অর্ডার দিন', 'Place the order')}</button></form>`);
  const f = $('form', md.el); let sum = 0; let items = () => [];
  const paint = () => {
    const l = items(); const sub = l.reduce((a, i) => a + (books.find((p) => p.id === i.id) || { price: 0 }).price * i.qty, 0); const o = b.offer;
    const raw = o.kind === 'pct' ? Math.floor((sub * o.value) / 100) : o.value; const off = Math.min(sub, o.max > 0 ? Math.min(raw, o.max) : raw); const fee = feeFor(sub, cfg, 'cod', f.elements.district.value); sum = sub + fee - off;
    $('.bk-sum', f).innerHTML = `<div><span>${L('বইয়ের দাম', 'Books')}</span><b>${tk(sub)}</b></div>${off ? `<div><span>${L('আপনার কোডের ছাড়', 'Your code’s discount')}</span><b>−${tk(off)}</b></div>` : ''}<div><span>${L('ডেলিভারি', 'Delivery')}</span><b>${fee ? tk(fee) : L('ফ্রি', 'Free')}</b></div><div class="sum"><span>${L('ক্রেতা দেবেন', 'The buyer pays')}</span><b>${tk(sum)}</b></div><div><span>${L('বই পৌঁছালে আপনার কমিশন', 'Your commission once delivered')}</span><b>${tk(Math.floor(((sub - off) * b.pct) / 100))}</b></div>`;
  };
  items = pick($('.bk-its', f), books, (g.items || []).filter((i) => books.some((p) => p.id === i.id)).slice(0, 4), 4, () => paint()); paint();
  f.elements.district.oninput = paint;
  f.onsubmit = async (e) => {
    e.preventDefault(); const go = $('button.navy', f); if (go.disabled) return; const v = (k) => f.elements[k].value.trim();
    if (!f.elements.ok.checked) { toast(L('ক্রেতা রাজি আছেন কি না জেনে টিক দিন', 'Tick that the buyer has agreed'), 'bad'); return; }
    go.disabled = true;
    const r = await run({ do: 'promoFor', total: sum, data: { name: v('name'), phone: v('phone'), district: v('district'), address: v('address'), items: items(), ok: true }, ...(g.id ? { book: g.id } : {}) }, L('অর্ডার হয়েছে। "অর্ডার" ট্যাবে দেখবেন।', 'Order placed. See it in the Orders tab.'));
    if (r) md.close(); else go.disabled = false;
  };
}

// ---------- the book of names ----------
// toBuy(quantities): opens the partner order page with them filled in
export async function drawBook(el, { S, b, run, demo, later, toBuy }) {
  const back = `<button type="button" class="pt-link pt-back" data-tab="home">${ic('back')} ${L('হোমে ফিরুন', 'Back to home')}</button>`;
  let books; let rows;
  try { [books, rows] = await Promise.all([load(S).then((l) => l.filter((p) => p.kind !== 'c')), demo || b.pending ? [] : S.battle({ do: 'promoBook' }).then((r) => r.rows)]); } catch { el.innerHTML = `${back}<section class="card"><p>${L('খাতা আনা গেল না। ইন্টারনেট দেখে আবার খুলুন।', 'The book could not be loaded. Check your internet and open it again.')}</p></section>`; return; }
  if (demo && books.length) rows = [{ id: '1', name: L('রাকিব (নমুনা)', 'Rakib (sample)'), phone: '01XXXXXXXXX', items: [{ id: books[0].id, qty: 1 }], total: books[0].mrp, paid: 500, note: L('কলেজ, বিজ্ঞান শাখা', 'College, science section'), done: false }];
  const name = (id) => { const p = books.find((x) => x.id === id); return p ? label(p) : id; }; let f = 'open';
  // S.battle and not run: the book is drawn again here, not the whole dashboard
  const save = async (d, ok) => { if (demo) { toast(L('এটা নমুনা, এখানে কিছু সেভ হয় না', 'This is a sample; nothing is saved here')); return false; } try { rows = (await S.battle(d)).rows; toast(ok || L('সেভ হয়েছে', 'Saved'), 'ok'); draw(); return true; } catch (e) { toast(e.message, 'bad'); return false; } };
  const receipt = (x) => { const due = x.total - x.paid; const l = x.items.map((i) => `${name(i.id)} × ${N(i.qty)}`).join('\n'); return L(`আসসালামু আলাইকুম ${x.name},\nআপনার বইয়ের হিসাব:\n${l}\nমোট ${tk(x.total)}, পেয়েছি ${tk(x.paid)}, বাকি ${tk(due)}।\n\n${b.name}, Orbit Academy পার্টনার ${noText(b.no)}`, `Hello ${x.name},\nYour books:\n${l}\nTotal ${tk(x.total)}, received ${tk(x.paid)}, due ${tk(due)}.\n\n${b.name}, Orbit Academy partner ${noText(b.no)}`); };
  const form = (x = null) => {
    if (b.pending) { later(); return; }
    const md = modal(`<form class="pt pt-in pt-form" data-notr novalidate><h2>${x ? L('হিসাব বদলান', 'Edit') : L('নতুন নাম', 'New name')}</h2><div class="pt-2"><label>${L('নাম', 'Name')}<input name="name" maxlength="60" autocomplete="off" value="${esc(x ? x.name : '')}"></label><label>${L('মোবাইল (ঐচ্ছিক)', 'Mobile (optional)')}<input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="off" value="${esc(x ? x.phone : '')}"></label></div>
      <div class="pt-lab">${L('কোন বই, কয়টা', 'Which books, how many')}<div class="bk-its"></div></div>
      <div class="pt-2"><label>${L('মোট কত নেবেন (৳)', 'You will charge (৳)')}<input name="total" inputmode="numeric" maxlength="7" value="${x ? N(x.total) : ''}"></label><label>${L('পেয়েছেন (৳)', 'Received (৳)')}<input name="paid" inputmode="numeric" maxlength="7" value="${x ? N(x.paid) : N(0)}"></label></div>
      <label>${L('কলেজ বা নোট (ঐচ্ছিক)', 'College or note (optional)')}<input name="note" maxlength="120" value="${esc(x ? x.note : '')}"></label><button class="pt-b navy">${L('সেভ', 'Save')}</button>${x ? `<button type="button" class="pt-link" data-del>${ic('trash')} ${L('খাতা থেকে মুছুন', 'Remove from the book')}</button>` : ''}</form>`);
    const fm = $('form', md.el); let touched = !!x; let items = () => [];
    // the printed price until the partner writes their own
    const auto = () => { if (!touched) fm.elements.total.value = N(items().reduce((a, i) => a + (books.find((p) => p.id === i.id) || { mrp: 0 }).mrp * i.qty, 0)); };
    items = pick($('.bk-its', fm), books, x ? x.items : [], 10, () => auto()); auto(); fm.elements.total.oninput = () => { touched = true; };
    fm.onsubmit = async (e) => { e.preventDefault(); const go = $('button.navy', fm); if (go.disabled) return; go.disabled = true; const v = (k) => fm.elements[k].value.trim(); if (await save({ do: 'promoBookSave', id: x ? x.id : '', data: { name: v('name'), phone: v('phone'), items: items(), total: digit(v('total')), paid: digit(v('paid')), note: v('note'), done: !!(x && x.done) } })) md.close(); else go.disabled = false; };
    const del = $('[data-del]', fm); if (del) del.onclick = async () => { if (await confirmBox(L(`${x.name}-এর হিসাব মুছবেন? আর ফেরত আনা যাবে না।`, `Remove ${x.name}? This cannot be undone.`), L('মুছুন', 'Remove'), L('না', 'No')) && await save({ do: 'promoBookDel', id: x.id }, L('মুছে গেছে', 'Removed'))) md.close(); };
  };
  function draw() {
    const open = rows.filter((x) => !x.done); const list = f === 'open' ? open : rows.filter((x) => x.done); const due = open.reduce((a, x) => a + x.total - x.paid, 0); const n = open.reduce((a, x) => a + x.items.reduce((c, i) => c + i.qty, 0), 0);
    el.innerHTML = `${back}<section class="pt-hd bk-hd"><h2>${L('আগ্রহীদের খাতা', 'Your order book')}</h2><p>${L('কে কোন বই নেবে, কত টাকা দিয়েছে, এখানে লিখে রাখুন। শুধু আপনি দেখতে পান।', 'Write down who wants which book and what they paid. Only you can see it.')}</p>
        <dl class="bk-fig"><div><dt>${L('বই লাগবে', 'Books needed')}</dt><dd>${N(n)}</dd></div><div><dt>${L('টাকা পেয়েছেন', 'Received')}</dt><dd>${tk(open.reduce((a, x) => a + x.paid, 0))}</dd></div><div><dt>${L('এখনো পাবেন', 'Still due')}</dt><dd>${tk(due)}</dd></div></dl>
        <div class="pt-acts"><button type="button" class="pt-b gold" data-new>${ic('plus')} ${L('নাম লিখুন', 'Add a name')}</button><button type="button" class="pt-b line" data-buy ${n ? '' : 'disabled'}>${ic('cart')} ${L('সবার বই কিনুন', 'Buy all these')}</button></div></section>
      <section class="card bk-list"><div class="pt-tabs">${[['open', L('বাকি আছে', 'Open'), open.length], ['done', L('বই দেওয়া হয়েছে', 'Handed over'), rows.length - open.length]].map(([k, t, c]) => `<button type="button" data-bf="${k}" aria-pressed="${f === k}">${t} ${N(c)}</button>`).join('')}</div>
      ${list.length ? `<ul>${list.map((x) => `<li><div class="pt-h"><b>${esc(x.name)}</b><span class="${x.paid >= x.total ? 'bk-full' : 'bk-due'}">${x.paid >= x.total ? L('পুরো টাকা পেয়েছেন', 'Paid in full') : L(`বাকি ${tk(x.total - x.paid)}`, `${tk(x.total - x.paid)} due`)}</span></div><p>${x.items.map((i) => `${esc(name(i.id))} × ${N(i.qty)}`).join(', ')}</p><p><small>${[esc(x.phone), esc(x.note), `${L('মোট', 'Total')} ${tk(x.total)}`].filter(Boolean).join(' · ')}</small></p>
        <div class="bk-act"><button type="button" class="pt-link" data-e="${esc(x.id)}">${ic('edit')} ${L('বদলান', 'Edit')}</button>${x.phone ? `<a class="pt-link" target="_blank" rel="noopener" href="https://wa.me/88${esc(x.phone)}?text=${encodeURIComponent(receipt(x))}">${ic('chat')} ${L('হিসাব পাঠান', 'Send the bill')}</a>` : ''}${x.done ? '' : `<button type="button" class="pt-link" data-send="${esc(x.id)}">${ic('truck')} ${L('Orbit পাঠাক', 'Orbit delivers')}</button>`}<button type="button" class="pt-link" data-dn="${esc(x.id)}">${ic(x.done ? 'undo' : 'check')} ${x.done ? L('আবার বাকিতে', 'Reopen') : L('বই দিয়েছি', 'Handed over')}</button></div></li>`).join('')}</ul>` : `<p class="pt-none">${f === 'open' ? L('এখনো কোনো নাম নেই। কলেজ বা ব্যাচে কেউ বই চাইলে সাথে সাথে লিখে রাখুন।', 'No names yet. When someone at a college or batch wants a book, write it down at once.') : L('বই দেওয়ার পর নামগুলো এখানে আসবে।', 'Names move here once the books are handed over.')}</p>`}</section>`;
    const of = (id) => rows.find((x) => x.id === id); const on = (q, fn) => $$(q, el).forEach((x) => { x.onclick = () => fn(x); });
    on('[data-tab]', () => toBuy(null)); on('[data-new]', () => form()); on('[data-bf]', (x) => { f = x.dataset.bf; draw(); }); on('[data-e]', (x) => form(of(x.dataset.e)));
    on('[data-dn]', (x) => { const r = of(x.dataset.dn); save({ do: 'promoBookSave', id: r.id, data: { ...r, done: !r.done } }); });
    on('[data-send]', (x) => { const r = of(x.dataset.send); forForm(b, { S, run, given: r }); });
    on('[data-buy]', () => { const q = {}; for (const x of open) for (const i of x.items) q[i.id] = (q[i.id] || 0) + i.qty; toBuy(q); });
  }
  draw();
}
