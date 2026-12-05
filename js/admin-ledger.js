// Admin: the business book.
// - Expenses (rent, printing, salary, ads, packing…) by month and category
// - Stock bought: which book, how many, at what price, from whom — the shelf count goes up and the
//   book's cost price becomes the average (used by the profit numbers)
// - Staff work: who packed / sent / delivered how many orders
// - Returns from the courier: count, rate and the money lost
import { $, $$, esc, toBn, toast, once, fmtDate, confirmBox } from './ui.js';

const tk = (n) => `৳${toBn(Math.round(n || 0))}`;
const CATS = { print: '🖨️ ছাপা', rent: '🏠 ভাড়া', salary: '👥 বেতন', ads: '📢 বিজ্ঞাপন', courier: '🚚 কুরিয়ার', pack: '📦 প্যাকেজিং', net: '🌐 ইন্টারনেট/সফটওয়্যার', other: '🧾 অন্যান্য' };
const today = () => new Date().toISOString().slice(0, 10);
const monthOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

export async function renderLedger(v, X) {
  const S = X.S;
  v.innerHTML = '<div class="spinner"></div>';
  const [exps, buys, prods, orders, guests, costsDoc, cfg] = await Promise.all([S.list('expenses').catch(() => []), S.list('purchases').catch(() => []), S.list('products').catch(() => []), S.list('orders').catch(() => []), S.list('guestOrders').catch(() => []), S.getOne('secrets', 'costs').catch(() => null), S.getAppSettings()]);
  const costs = (costsDoc && costsDoc.c) || {};
  const all = [...orders, ...guests];
  const books = prods.filter((p) => !p.demo && p.type !== 'bundle').sort((a, b) => a.title.localeCompare(b.title));
  const mNow = monthOf(Date.now());
  const months = [...new Set([mNow, ...exps.map((e) => monthOf(e.at))])].sort().reverse().slice(0, 12);
  const byMonth = (m) => exps.filter((e) => monthOf(e.at) === m);
  // staff: who moved orders forward
  const staff = {};
  for (const o of all) for (const [k, n] of [['packedBy', 'প্যাক'], ['shippedBy', 'পাঠানো'], ['deliveredBy', 'পৌঁছানো'], ['returnedBy', 'ফেরত'], ['cancelledBy', 'বাতিল']]) if (o[k]) { const s = staff[o[k]] || (staff[o[k]] = {}); s[n] = (s[n] || 0) + 1; }
  // returns
  const sent = all.filter((o) => ['shipped', 'delivered', 'returned'].includes(o.status));
  const ret = all.filter((o) => o.status === 'returned');
  const retLoss = ret.length * (cfg.returnCost ?? 120);
  const suppliers = {};
  for (const b of buys) { const s = suppliers[b.supplier || '—'] || (suppliers[b.supplier || '—'] = { n: 0, qty: 0, money: 0, last: 0 }); s.n++; s.qty += b.qty; s.money += b.qty * b.cost; s.last = Math.max(s.last, b.at); }
  v.innerHTML = `<div class="in-grid">
    <div class="card"><h3>🧾 খরচ লিখুন</h3>
      <div class="form-row"><label class="field"><span>খাত</span><select class="input" id="eC">${Object.entries(CATS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label><label class="field"><span>টাকা</span><input id="eA" type="number" min="1"></label></div>
      <div class="form-row"><label class="field"><span>তারিখ</span><input id="eD" type="date" value="${today()}"></label><label class="field"><span>নোট</span><input id="eN" placeholder="যেমন: ডিসেম্বরের দোকান ভাড়া"></label></div>
      <div class="row-end"><button class="btn" id="eGo">যোগ করুন</button></div></div>
    <div class="card"><h3>📊 মাসের খরচ</h3><select class="input" id="eM" style="width:auto">${months.map((m) => `<option>${m}</option>`).join('')}</select><div id="eSum"></div></div></div>
    <div class="card"><h3>📦 স্টক কেনা (বই এল)</h3><p class="small muted">সংরক্ষণ করলে বইয়ের স্টক বাড়বে আর কেনা দাম গড় হয়ে লাভের হিসাবে বসবে।</p>
      <div class="form-row"><label class="field"><span>বই</span><select class="input" id="bP">${books.map((p) => `<option value="${esc(p.id)}">${esc(p.title)} (স্টক ${p.stock >= 0 ? toBn(p.stock) : '∞'})</option>`).join('')}</select></label><label class="field"><span>কত কপি</span><input id="bQ" type="number" min="1"></label></div>
      <div class="form-row"><label class="field"><span>প্রতি কপির কেনা দাম (৳)</span><input id="bCo" type="number" min="0"></label><label class="field"><span>সরবরাহকারী / প্রেস</span><input id="bS" list="bSl"><datalist id="bSl">${Object.keys(suppliers).map((s) => `<option value="${esc(s)}">`).join('')}</datalist></label></div>
      <div class="row-end"><button class="btn" id="bGo">স্টকে যোগ করুন</button></div>
      ${buys.length ? `<h4>সাম্প্রতিক কেনা</h4>${buys.sort((a, b) => b.at - a.at).slice(0, 10).map((b) => `<div class="txrow"><span><b>${esc(b.title)}</b> × ${toBn(b.qty)}<br><span class="small muted">${esc(b.supplier || '')} · ${fmtDate(b.at)}</span></span><b>${tk(b.qty * b.cost)}</b></div>`).join('')}
        <h4>সরবরাহকারী</h4><table class="tbl"><thead><tr><th>নাম</th><th>চালান</th><th>কপি</th><th>টাকা</th><th>শেষ</th></tr></thead><tbody>${Object.entries(suppliers).map(([n, s]) => `<tr><td>${esc(n)}</td><td>${toBn(s.n)}</td><td>${toBn(s.qty)}</td><td>${tk(s.money)}</td><td>${fmtDate(s.last)}</td></tr>`).join('')}</tbody></table>` : ''}</div>
    <div class="in-grid">
      <div class="card"><h3>👥 স্টাফের কাজ</h3>${Object.keys(staff).length ? `<table class="tbl"><thead><tr><th>নাম</th><th>প্যাক</th><th>পাঠানো</th><th>পৌঁছানো</th><th>ফেরত/বাতিল</th></tr></thead><tbody>${Object.entries(staff).map(([n, s]) => `<tr><td>${esc(n)}</td><td>${toBn(s['প্যাক'] || 0)}</td><td>${toBn(s['পাঠানো'] || 0)}</td><td>${toBn(s['পৌঁছানো'] || 0)}</td><td>${toBn((s['ফেরত'] || 0) + (s['বাতিল'] || 0))}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small" style="margin:0">অর্ডারের অবস্থা বদলালে কে বদলাল তা এখানে জমা হবে।</p>'}</div>
      <div class="card"><h3>↩️ কুরিয়ার থেকে ফেরত</h3><div class="in-mini"><span>ফেরত এসেছে <b>${toBn(ret.length)}</b></span><span>ফেরতের হার <b>${toBn(sent.length ? Math.round((ret.length / sent.length) * 100) : 0)}%</b></span><span>ক্ষতি (আনুমানিক) <b>${tk(retLoss)}</b></span></div>
        <label class="field"><span>প্রতি ফেরতে ক্ষতি (দুই দিকের কুরিয়ার খরচ, ৳)</span><input id="rC" type="number" min="0" value="${cfg.returnCost ?? 120}"></label><div class="row-end"><button class="btn small" id="rGo">সংরক্ষণ</button></div>
        <p class="small muted">অর্ডারের অবস্থা "ফেরত এসেছে" করলে বই নিজে থেকে স্টকে ফেরত যায়।</p></div></div>`;
  const drawMonth = () => {
    const m = $('#eM', v).value; const l = byMonth(m).sort((a, b) => b.at - a.at);
    const by = {}; for (const e of l) by[e.cat] = (by[e.cat] || 0) + e.amount;
    $('#eSum', v).innerHTML = `<p style="margin:8px 0"><b>মোট ${tk(l.reduce((a, e) => a + e.amount, 0))}</b></p>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<div class="row-between small"><span>${CATS[c] || c}</span><b>${tk(n)}</b></div>`).join('')}
      ${l.slice(0, 20).map((e) => `<div class="txrow"><span>${CATS[e.cat] || ''} ${esc(e.note || '')}<br><span class="small muted">${fmtDate(e.at)}</span></span><span class="row"><b>${tk(e.amount)}</b><button class="linkbtn" data-ed="${esc(e.id)}">✕</button></span></div>`).join('')}`;
    $$('[data-ed]', v).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox('এই খরচটা মুছবেন?', 'মুছুন'))) return; await S.delOne('expenses', b.dataset.ed); renderLedger(v, X); }));
  };
  $('#eM', v).onchange = drawMonth; drawMonth();
  $('#eGo', v).onclick = once($('#eGo', v), async () => {
    const amount = Math.round(+$('#eA', v).value || 0);
    if (amount < 1) return toast('টাকার অঙ্ক দিন', 'bad');
    await S.setOne('expenses', S.newId('expenses'), { cat: $('#eC', v).value, amount, note: $('#eN', v).value.trim().slice(0, 100), at: new Date($('#eD', v).value + 'T12:00:00').getTime() || Date.now(), by: X.adminName ? X.adminName() : '' }, false);
    toast('খরচ যোগ হয়েছে', 'ok'); renderLedger(v, X);
  });
  if ($('#bGo', v)) $('#bGo', v).onclick = once($('#bGo', v), async () => {
    const p = books.find((x) => x.id === $('#bP', v).value);
    const qty = Math.round(+$('#bQ', v).value || 0); const cost = Math.round(+$('#bCo', v).value || 0);
    if (!p || qty < 1) return toast('বই আর কপির সংখ্যা দিন', 'bad');
    const old = p.stock >= 0 ? p.stock : 0;
    const oldCost = costs[p.id];
    const avg = oldCost != null && old > 0 ? Math.round((oldCost * old + cost * qty) / (old + qty)) : cost;
    await S.setOne('purchases', S.newId('purchases'), { pid: p.id, title: p.title, qty, cost, supplier: $('#bS', v).value.trim().slice(0, 60), at: Date.now(), by: X.adminName ? X.adminName() : '' }, false);
    if (p.stock >= 0) await S.setOne('products', p.id, { stock: old + qty });
    if (cost) await S.setOne('secrets', 'costs', { c: { ...costs, [p.id]: avg } });
    toast(`${toBn(qty)} কপি যোগ হলো${p.stock >= 0 ? ` — এখন স্টক ${toBn(old + qty)}` : ''}`, 'ok'); renderLedger(v, X);
  });
  $('#rGo', v).onclick = once($('#rGo', v), async () => { await S.saveAppSettings({ returnCost: Math.max(0, Math.round(+$('#rC', v).value || 0)) }); toast('সংরক্ষণ হয়েছে', 'ok'); renderLedger(v, X); });
}
