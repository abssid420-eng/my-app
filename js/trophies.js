// The trophy room (#/battle/trophies): the road from bronze to master and six trophies, each with a
// one-time gem prize. And the small ceremony when a student climbs a rank.
import { $$, esc, toBn, toast, once, progressBar } from './ui.js';
import { crest, art } from './game-art.js';
import { confetti, gemRain } from './fx.js';
import { sound } from './sound.js';

export async function trophyRoom(root, ctx, here) {
  const x = await ctx.S.battle({ do: 'trophies' });
  if (here()) draw(root, ctx, x, here);
}

function draw(root, ctx, x, here) {
  const take = (t) => (t.taken ? '<em class="tr-got">✔ নেওয়া হয়েছে</em>' : t.done && t.gems ? `<button type="button" class="btn small" data-claim="${t.id}">নাও 💎 ${toBn(t.gems)}</button>` : t.gems ? `<em>💎 ${toBn(t.gems)}</em>` : '<em>শুরু</em>');
  root.innerHTML = `<div class="card"><h3>🏅 র‍্যাঙ্কের রাস্তা</h3><p class="small muted">তোমার সেরা মাসের RP ${toBn(x.rp)}। কোনো মাসে একটা র‍্যাঙ্কে প্রথমবার উঠলে একবার পুরস্কার।</p>
      ${x.ranks.map((t) => `<div class="tr-rank ${t.done ? 'done' : ''}">${crest(t.name)}<span class="grow"><b>${esc(t.name)}</b><small>${toBn(t.at)} RP থেকে</small></span>${take(t)}</div>`).join('')}</div>
    <div class="card"><h3>🏆 ট্রফি</h3>${x.trophies.map((t) => `<div class="tr-row ${t.done ? 'done' : ''}"><span class="tr-cup">🏆</span><span class="grow"><b>${esc(t.name)}</b><small>${esc(t.how)}${t.need > 1 ? ` · ${toBn(t.have)}/${toBn(t.need)}` : ''}</small>${progressBar((t.have / t.need) * 100, t.done ? 'ok' : '')}</span>${take(t)}</div>`).join('')}</div>
    <a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
  $$('[data-claim]').forEach((b) => {
    b.onclick = once(b, async () => {
      try {
        const out = await ctx.S.battle({ do: 'claim', item: b.dataset.claim });
        if (out.gems) { confetti(50); gemRain(out.gems); }
        if (here()) draw(root, ctx, out, here);
      } catch (e) { toast(e.message, 'bad'); }
    });
  });
}

// shown once, the first time the lobby sees a higher rank than before
export function rankUp(tier) {
  const seen = localStorage.getItem('orbit_tier');
  localStorage.setItem('orbit_tier', String(tier.i));
  if (seen === null || tier.i <= Number(seen)) return;
  const el = document.createElement('div');
  el.className = 'rk-up';
  el.innerHTML = `<i class="fx-rays"></i><div class="rk-crest">${crest(tier.name)}</div><h2>র‍্যাঙ্ক আপ!</h2><p>তুমি এখন <b>${esc(tier.name)}</b></p><a class="btn big" href="#/battle/trophies">পুরস্কার নাও ${art('gem')}</a><button type="button" class="linkbtn">পরে</button>`;
  document.body.appendChild(el);
  el.onclick = (e) => { if (e.target.closest('a, button')) el.remove(); };
  confetti(120);
  sound('win');
}
