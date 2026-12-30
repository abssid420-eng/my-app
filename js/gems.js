// অরবিট জেম on the phone: the wallet page of gems and the screen shown when there is not enough.
import { $, $$, esc, toBn, toast, fmtDate, once } from './ui.js';
import { payDirect, canPayDirect } from './directpay.js';
import { inApp, APP_NO } from './playapp.js';
import { art } from './game-art.js';
import { openChest } from './fx.js';

// shown instead of a game when the gems do not reach
export function shortScreen(root, ctx, x) {
  root.innerHTML = `<section class="bt-end"><div class="bt-big">💎</div><h2>জেম কম পড়েছে</h2><p>এই খেলায় ${toBn(x.cost)} জেম লাগে, তোমার আছে ${toBn(Math.max(0, x.balance))}।</p></section>
    <button type="button" class="btn big block" id="gmStudy">📚 MCQ প্র্যাকটিস করে আয় করো</button>
    <button type="button" class="btn ghost big block" id="gmBuy">💎 জেম কিনো</button>
    <a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
  $('#gmStudy').onclick = () => ctx.go('#/');
  $('#gmBuy').onclick = () => ctx.go('#/battle/gems');
  window.scrollTo(0, 0);
}

export async function gemPage(root, ctx, here) {
  await ctx.flush();
  const g = await ctx.S.battle({ do: 'gems' });
  if (!here()) return;
  root.innerHTML = `<section class="bt-rank"><span class="bt-badge">💎</span><div class="grow"><b>${toBn(g.balance)} অরবিট জেম</b><small>${g.on && g.cost ? `প্রতিটা খেলায় ${toBn(g.cost)} জেম` : 'সব খেলা ফ্রি — জিতলে জেম দেয় Orbit'}</small></div></section>
    <div class="card"><h3>📚 পড়ে আয় করো</h3>
      <p class="small">প্রতিটা প্র্যাকটিস MCQ = <b>${toBn(g.perMcq)} জেম</b> · প্রতিটা মডেল টেস্ট = আরও <b>${toBn(g.perTest)} জেম</b></p>
      <p class="small muted">আজ পেয়েছ ${toBn(g.today.mcq)}/${toBn(g.cap)} (প্র্যাকটিস) + ${toBn(g.today.test)} (টেস্ট)। আন্দাজে দ্রুত চাপলে বা খেলার ভেতরের উত্তরে জেম আসে না।</p>
      <button type="button" class="btn block" id="gmStudy">প্র্যাকটিস করতে যাই</button></div>
    <div class="card gm-chest"><div class="gm-box ${g.chests ? 'ready' : ''}">${art('chest')}</div><div class="grow"><h3>জয়ের সিন্দুক${g.chests ? ` · ${toBn(g.chests)}টি` : ''}</h3><p class="small muted">${g.chests ? 'খোলার অপেক্ষায়!' : `আর ${toBn(3 - g.wins3)}টা জিতলেই একটা সিন্দুক (১০–২৫ জেম)`}</p>${g.chests ? '<button type="button" class="btn small" id="gmChest">খোলো</button>' : ''}</div></div>
    <div class="card"><h3>🛍️ জেম শপ</h3><p class="small muted">শুধু সাজের জিনিস: কিনলে খেলা সহজ হয় না, তবে সবাই দেখবে।</p>
      <div class="gm-shop">${g.shop.filter((x) => !x.earned || g.owned.includes(x.id)).map((x) => { const has = g.owned.includes(x.id); const on = x.kind === 'frame' ? g.frame === x.id : x.kind === 'effect' ? g.effect === x.id : g.titleId === x.id; return `<button type="button" data-item="${x.id}" data-kind="${x.kind}" class="${on ? 'on' : ''}">${x.kind === 'frame' ? `<span class="gz-frame ${x.id}"><span class="gz-av">অ</span></span>` : x.kind === 'effect' ? `<span class="gm-fx">${x.id === 'e_stars' ? '🌟' : '⚡'}</span>` : `<span class="gm-title">${esc(x.name)}</span>`}<small>${x.kind === 'frame' ? esc(x.name) : x.kind === 'effect' ? `জয়ের ইফেক্ট: ${esc(x.name)}` : 'খেতাব'}</small><b>${on ? '✔ পরা আছে' : has ? 'পরো' : `💎 ${toBn(x.price)}`}</b></button>`; }).join('')}</div></div>
    <div class="card"><h3>🏆 খেলে জেতো</h3><p class="small">দিনের প্রথম জয়ে <b>দ্বিগুণ</b> জেম!</p><p class="small">একা খেলায় জিতলে <b>${toBn(g.winSolo)} জেম</b> · র‍্যাঙ্ক 1v1 জিতলে <b>${toBn(g.winDuel)} জেম</b></p><p class="small muted">আজ জিতেছ ${toBn(g.winToday)}/${toBn(g.winCap)}। দিনে এর বেশি পুরস্কার নেই।</p></div>
    <div class="card"><h3>💎 জেম কিনো</h3><p class="small muted">১ টাকা = ${toBn(g.perTaka)} জেম। ওয়ালেটে আছে ৳${toBn(Math.round(g.wallet))}।</p>
      ${inApp() ? appNote() : ''}<div class="gm-packs">${g.packs.map((p) => `<button type="button" data-taka="${p.taka}"><b>💎 ${toBn(p.gems)}</b><span>৳${toBn(p.taka)}</span></button>`).join('')}</div>
      <p class="small muted">জেম শুধু খেলার জন্য; টাকায় ফেরত বা অন্যকে পাঠানো যায় না। <a class="rules-link" href="#/rules/gems">নিয়ম দেখে নাও →</a></p></div>
    ${g.log.length ? `<div class="card"><h3>হিসাব</h3>${g.log.map((l) => `<div class="bt-row"><span class="grow">${esc(l.what)}<small>${fmtDate(l.at)}</small></span><b class="${l.amount > 0 ? 'ok-text' : ''}">${l.amount > 0 ? '+' : '−'}${toBn(Math.abs(l.amount))}</b></div>`).join('')}</div>` : ''}
    <a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
  $('#gmStudy').onclick = () => ctx.go('#/');
  const again = () => gemPage(root, ctx, here);
  if ($('#gmChest')) $('#gmChest').onclick = once($('#gmChest'), async () => { await openChest(ctx.S, $('.gm-box')); if (here()) setTimeout(again, 2400); });
  $$('[data-item]').forEach((b) => {
    b.onclick = once(b, async () => {
      const x = g.shop.find((i) => i.id === b.dataset.item);
      const worn = b.classList.contains('on');
      try {
        if (!g.owned.includes(x.id) && !window.confirm(`${x.name} — ${toBn(x.price)} জেম দিয়ে কিনবে?`)) return;
        await ctx.S.battle({ do: 'shop', item: worn ? '' : x.id, kind: x.kind });
        await again();
      } catch (e) { toast(e.message, 'bad'); }
    });
  });
  $$('[data-taka]').forEach((b) => {
    b.onclick = once(b, async () => {
      const taka = Number(b.dataset.taka);
      const C = ctx.pay_ctx;
      try {
        { // gems are paid only straight through the gateway (wallet money buys only a plan)
          if (!canPayDirect(C)) { toast(inApp() ? APP_NO : 'অনলাইন পেমেন্ট এই মুহূর্তে বন্ধ আছে। একটু পরে চেষ্টা করো, বা WhatsApp-এ জানাও।', 'bad'); return; }
          await payDirect(C, { price: taka, title: `${toBn(taka * g.perTaka)} অরবিট জেম`, run: { type: 'gems', taka }, back: '#/battle/gems', done: 'জেম যোগ হয়েছে' });
          return;
        }
        if (!window.confirm(`ওয়ালেট থেকে ৳${toBn(taka)} কেটে ${toBn(taka * g.perTaka)} জেম নেবে?`)) return;
        await ctx.S.battle({ do: 'buy', taka });
        toast('জেম যোগ হয়েছে', 'ok');
        await ctx.refreshWallet();
        await gemPage(root, ctx, here);
      } catch (e) { toast(e.message, 'bad'); }
    });
  });
}
