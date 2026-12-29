// ডেইলি ৫: everyone's same five, once a day, with a score card to send to friends.
import { $, $$, esc, toBn, toast, questionHtml } from './ui.js';
import { sound } from './sound.js';
import { watchAway } from './exam-guard.js';

const squares = (marks) => `<div class="dy-sq">${marks.map((m) => `<i class="${m ? 'ok' : 'no'}"></i>`).join('')}</div>`;

export async function dailyFive(root, ctx, here) {
  const v = await ctx.S.battle({ do: 'daily' });
  if (!here()) return;
  if (v.done) { show(root, v); return; }
  root.innerHTML = `<section class="bt-end"><div class="bt-big">📅</div><h2>ডেইলি ৫ · #${toBn(v.num)}</h2><p>আজ সবার জন্য একই ৫টা প্রশ্ন। একবারই খেলা যায়, জেম লাগে না। প্রতি সঠিক উত্তরে ১ জেম।</p></section>
    <button type="button" class="btn big block" id="dyGo">শুরু করো</button><a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
  $('#dyGo').onclick = async () => {
    const picks = [];
    for (let i = 0; i < v.qs.length; i += 1) {
      // nothing is marked right or wrong until all five are in
      const pick = await new Promise((done) => {
        root.innerHTML = `<div class="bt-game"><div class="bt-head"><b>ডেইলি ৫ · ${toBn(i + 1)}/${toBn(v.qs.length)}</b></div><div id="btQ">${questionHtml(v.qs[i])}</div></div>`;
        window.scrollTo(0, 0);
        const w = watchAway({ root, onAway: () => { w.stop(); $$('#btQ .opt').forEach((x) => { x.disabled = true; }); done(-1); } });
        $$('#btQ .opt').forEach((b) => { b.onclick = () => { w.stop(); $$('#btQ .opt').forEach((x) => { x.disabled = true; }); b.classList.add('picked'); setTimeout(() => done(Number(b.dataset.opt)), 250); }; });
      });
      if (!here()) return;
      picks.push(pick);
    }
    root.innerHTML = '<div class="spinner"></div>';
    try {
      const out = await ctx.S.battle({ do: 'daily', picks });
      // wrong ones go to revision, like any practice
      for (const q of out.review) ctx.record(q.key, [{ id: q.id, pick: q.pick }]).catch(() => {});
      if (here()) { sound(out.score >= 3 ? 'win' : 'right'); show(root, out); }
    } catch (e) { toast(e.message, 'bad'); }
  };
}

function show(root, v) {
  const secs = Math.round(v.ms / 1000);
  const text = `অরবিট ডেইলি ৫ #${toBn(v.num)} — ${toBn(v.score)}/${toBn(v.marks.length)} · ${toBn(secs)} সেকেন্ড\n${v.marks.map((m) => (m ? '🟩' : '🟥')).join('')}\nতুমি পারবে? ${location.origin}${location.pathname}#/battle/daily`;
  root.innerHTML = `<section class="dy-card"><small>অরবিট ডেইলি ৫ · #${toBn(v.num)}</small><h2>${toBn(v.score)}/${toBn(v.marks.length)}</h2>${squares(v.marks)}<p>${toBn(secs)} সেকেন্ড</p></section>
    <button type="button" class="btn big block" id="dyShare">👥 বন্ধুদের দেখাও</button>
    <p class="muted small center">নতুন ৫টা প্রশ্ন আসবে কাল।</p>
    <details class="card sec"><summary>উত্তর ও ব্যাখ্যা দেখো</summary>${v.review.map((q, i) => questionHtml(q, { number: i + 1, picked: q.pick, reveal: true, showExpl: true })).join('')}</details>
    <a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
  window.scrollTo(0, 0);
  $('#dyShare').onclick = async () => {
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('কপি হয়েছে, বন্ধুদের পাঠাও', 'ok'); } } catch { /* closed */ }
  };
}

// the strip on the game zone's front page
export const dailyStrip = (d) => (!d ? '' : `<button type="button" class="dy-strip" data-go="#/battle/daily"><span class="dy-ic">📅</span><span class="grow"><b>ডেইলি ৫ · #${toBn(d.num)}</b><small>${d.score === null ? 'সবার একই প্রশ্ন · ফ্রি · দিনে একবার' : `আজ পেয়েছ ${toBn(d.score)}/৫ — কার্ড দেখো`}</small></span><em>${esc(d.score === null ? 'খেলো' : 'দেখো')}</em></button>`);
