// The game zone's WORLD BOSS page (the whole level fights one boss a week) and the REVENGE ROUND
// (yesterday's wrong answers from 1v1 and squad rooms, once a day). The server keeps both:
// functions/boss.js and functions/revenge.js, reached through the battle function.
import { $, $$, esc, toBn, toast, questionHtml } from './ui.js';
import { watchAway } from './exam-guard.js';

const left = (ms) => { const h = Math.max(0, Math.floor((ms - Date.now()) / 3600000)); return h >= 24 ? `${toBn(Math.floor(h / 24))} দিন ${toBn(h % 24)} ঘণ্টা` : `${toBn(h)} ঘণ্টা`; };

function bossBody(x, prize) {
  const hpLeft = Math.max(0, x.hp - x.hit);
  const pct = x.hp ? Math.round((100 * hpLeft) / x.hp) : 0;
  return `<section class="wb-hero ${x.down ? 'down' : ''}">
      <small class="wb-kick">WORLD BOSS · ${x.endsAt ? `শেষ হতে ${left(x.endsAt)}` : 'গত সপ্তাহ'}</small>
      <div class="wb-face" aria-hidden="true">${x.down ? '💀' : '👹'}</div>
      <h2>${esc(x.name)}</h2><p class="wb-bn">${esc(x.bn)}</p>
      <div class="wb-hp" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><u style="width:${pct}%"></u><b>${x.down ? 'DEFEATED' : `HP ${toBn(hpLeft)} / ${toBn(x.hp)}`}</b></div>
      <div class="wb-me"><span><b>${toBn(x.mine)}</b>তোমার আঘাত</span><span><b>${toBn(x.need)}</b>পুরস্কারের জন্য লাগবে</span><span><b>${toBn(x.hit)}</b>সবার আঘাত</span></div>
      ${x.canClaim ? `<button type="button" class="hq-btn wb-claim" data-claim>🎁 পুরস্কার নাও — ${toBn(prize.shard)} শার্ড · ${toBn(prize.star)} স্টার শার্ড · 💎 ${toBn(prize.gems)}</button>`
    : x.got ? '<p class="wb-note">✅ এই বসের পুরস্কার নেওয়া হয়ে গেছে।</p>'
      : x.down ? `<p class="wb-note">${x.mine >= x.need ? '' : `বস হেরেছে, কিন্তু তোমার আঘাত ${toBn(x.need)}টির কম ছিল — পরের সপ্তাহে আরও খেলো।`}</p>`
        : `<p class="wb-note">১v১, স্কোয়াড রুম আর প্রতিশোধ রাউন্ডের প্রতিটা সঠিক উত্তরে বসের ১ HP কমে। সবাই মিলে হারাতে পারলে যারা অন্তত ${toBn(x.need)}টি আঘাত করেছে, সবাই পুরস্কার পাবে।</p>`}
    </section>
    <section class="gz-panel wb-top"><h3>TOP DAMAGE — সবচেয়ে বেশি আঘাত</h3>
      ${x.top.length ? x.top.map((t, i) => `<div class="bt-row ${t.me ? 'me' : ''}"><em>${i < 3 ? ['🥇', '🥈', '🥉'][i] : toBn(i + 1)}</em><span class="grow">${esc(t.name)}${t.me ? ' (তুমি)' : ''}</span><b>${toBn(t.n)}</b></div>`).join('') : '<p class="muted small">এখনো কেউ আঘাত করেনি — প্রথম আঘাতটা তোমার হোক!</p>'}
    </section>`;
}

export async function wbossPage(root, ctx, here) {
  const draw = (v) => {
    if (!here()) return;
    root.innerHTML = `<div class="wb-page">
      ${bossBody(v.cur, v.prize)}
      ${v.last && v.last.canClaim ? `<section class="gz-panel"><h3>গত সপ্তাহের বস</h3>${bossBody(v.last, v.prize)}</section>` : ''}
      <div class="wb-go"><a class="hq-btn" href="#/battle">⚔️ খেলতে যাও — প্রতিটা সঠিক উত্তরে আঘাত</a></div>
    </div>`;
    $$('[data-claim]', root).forEach((b) => { b.onclick = async () => {
      b.disabled = true;
      try { const x = await ctx.S.battle({ do: 'bossClaim' }); toast(x.paid ? '🎁 WORLD BOSS-এর পুরস্কার তোমার!' : 'পুরস্কারটি আগেই নেওয়া হয়েছে।', 'ok'); draw(x); } catch (e) { toast(e.message, 'bad'); b.disabled = false; }
    }; });
  };
  draw(await ctx.S.battle({ do: 'bossView' }));
}

export async function revengePage(root, ctx, here) {
  let v = await ctx.S.battle({ do: 'revView' });
  if (!here()) return;
  const intro = () => {
    root.innerHTML = `<div class="rv-page"><section class="rv-hero"><small>REVENGE ROUND</small><h2>⚔️ ভুল প্রশ্নের প্রতিশোধ</h2>
      <p>ব্যাটল আর স্কোয়াড রুমে যেগুলো ভুল হয়েছিল, পরদিন সেগুলো এখানে ফিরে আসে। এবার ঠিক করলে <b>ডাবল শার্ড</b> আর WORLD BOSS-এ আঘাত। ভুল হলে প্রশ্নটা আরেকদিন আবার আসবে।</p>
      ${v.played ? '<p class="rv-note">✅ আজকের রাউন্ড শেষ — কাল আবার এসো।</p>'
    : v.waiting ? `<button type="button" class="hq-btn" id="rvGo">শুরু করো — ${toBn(Math.min(10, v.waiting))}টি প্রশ্ন</button>`
      : '<p class="rv-note">এখনো কোনো প্রশ্ন অপেক্ষায় নেই। ব্যাটল বা স্কোয়াড রুম খেলো — যেগুলো ভুল হবে, কাল এখানে আসবে।</p>'}
      ${v.total > v.waiting ? `<small class="muted">আরও ${toBn(v.total - v.waiting)}টি প্রশ্ন কাল থেকে আসবে।</small>` : ''}</section>
      <div class="wb-go"><a class="hq-btn line" href="#/battle">গেম জোনে ফিরে যাও</a></div></div>`;
    if ($('#rvGo')) $('#rvGo').onclick = async () => { $('#rvGo').disabled = true; try { v = await ctx.S.battle({ do: 'revStart' }); play(); } catch (e) { toast(e.message, 'bad'); intro(); } };
  };
  let right = 0;
  const play = () => {
    if (!here()) return;
    const r = v.run;
    if (!r || !r.q) return done();
    right = r.right;
    root.innerHTML = `<div class="rv-page"><div class="rv-bar"><span>REVENGE ${toBn(r.i + 1)}/${toBn(r.n)}</span><span>✅ ${toBn(r.right)}</span></div>
      <div class="card rv-q" id="rvQ">${questionHtml(r.q, { number: r.i + 1 })}</div></div>`;
    const w = watchAway({ root, onAway: () => { const fake = { dataset: { opt: '-1' } }; answer.call(fake); } });
    async function answer() {
      w.stop();
      if (!here()) return;
      $$('[data-opt]', root).forEach((x) => { x.disabled = true; });
      const pick = Number(this.dataset.opt);
      try {
        const x = await ctx.S.battle({ do: 'revAnswer', i: r.i, pick });
        if (!here()) return;
        const q = { ...r.q, ans: x.last ? x.last.ans : -1, expl: x.last ? x.last.expl : '' };
        $('#rvQ').innerHTML = questionHtml(q, { number: r.i + 1, picked: pick, reveal: !!x.last, showExpl: true })
          + `<p class="rv-said ${x.last && x.last.right ? 'ok' : 'bad'}">${x.last && x.last.right ? `💥 প্রতিশোধ নেওয়া হলো! +${toBn(x.shards)} শার্ড · বসে ১ আঘাত` : '😤 এবারও ভুল — প্রশ্নটা আরেকদিন আবার আসবে'}</p>`
          + `<button type="button" class="hq-btn" id="rvNext">${x.run && x.run.q ? 'পরের প্রশ্ন →' : 'ফল দেখো'}</button>`;
        v = x;
        $('#rvNext').onclick = play;
      } catch (e) { toast(e.message, 'bad'); }
    }
    $$('[data-opt]', root).forEach((b) => { b.onclick = answer; });
  };
  const done = () => {
    const r = v.run || { n: 0, right };
    root.innerHTML = `<div class="rv-page"><section class="rv-hero"><small>REVENGE COMPLETE</small><h2>${r.right === r.n ? '🏆 পুরো প্রতিশোধ!' : '⚔️ রাউন্ড শেষ'}</h2>
      <p class="rv-score"><b>${toBn(r.right)}/${toBn(r.n)}</b> ঠিক · +${toBn(r.right * 2)} শার্ড · বসে ${toBn(r.right)} আঘাত</p>
      ${r.right < r.n ? '<p>যেগুলো এবারও ভুল হলো, সেগুলো আরেকদিন আবার আসবে।</p>' : ''}</section>
      <div class="wb-go"><a class="hq-btn" href="#/battle/wboss">👹 WORLD BOSS দেখো</a><a class="hq-btn line" href="#/battle">গেম জোন</a></div></div>`;
  };
  if (v.run && v.run.q) play(); else intro();
}
