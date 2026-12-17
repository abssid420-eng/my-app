// 1v1 battle screens: lobby (#/battle), a match (#/battle/ID) and a friend's invitation
// (#/battle/join/ID). Questions, timing, score and rank come from the server (functions/battle.js).
import { $, $$, esc, toBn, toast, ic, icon, progressBar, questionHtml } from './ui.js';
import { bossFight, rapidFire, replayWrong } from './arcade.js';
import { sound, soundOn, setSound } from './sound.js';
import { weakCard } from './weak.js';
import { boardMap, penalty, playerCard, formOf, survival, levels, hunt, ladder, vault } from './modes.js';
import { labHome, labPlay, puzzleList } from './lab.js';
import { gemPage, shortScreen } from './gems.js';

const ICON = { 'ব্রোঞ্জ': '🥉', 'সিলভার': '🥈', 'গোল্ড': '🥇', 'প্লাটিনাম': '💠', 'ডায়মন্ড': '💎', 'মাস্টার': '👑' };
const REACT = ['ভালো খেলেছ 👏', 'আবার হবে? 🔁', 'দারুণ 🔥', 'কাছাকাছি ছিল 😅'];
let run = 0; // a new screen stops the timers of the old one

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const badge = (t) => `<span class="bt-tier">${ICON[t] || ''} ${esc(t || '')}</span>`;

// the whole section wears the game look; it comes off on leaving
const dress = () => document.body.classList.toggle('gaming', location.hash.startsWith('#/battle'));
window.addEventListener('hashchange', dress);

export async function renderBattle(root, ctx, a, b) {
  const me = ++run;
  dress();
  const here = () => me === run && location.hash.startsWith('#/battle');
  if (!ctx.S.battle) { root.innerHTML = '<div class="card">ব্যাটল এখানে চালু নেই।</div>'; return; }
  root.innerHTML = '<div class="spinner"></div>';
  // every game asks for its price here, just before it starts
  ctx.pay = async (what) => {
    await ctx.flush();
    const x = await ctx.S.battle({ do: 'pay', what });
    if (!x.ok && here()) shortScreen(root, ctx, x);
    return x.ok && here();
  };
  try {
    if (a === 'gems') return await gemPage(root, ctx, here);
    if (a === 'join' && b) return await invite(root, ctx, b, here);
    if (a === 'boss' && b) return await bossFight(root, ctx, b, here);
    if (a === 'rapid' && b) return await rapidFire(root, ctx, b, here);
    if (a === 'map' && b) return await boardMap(root, ctx, b, here);
    if (a === 'penalty' && b) return await penalty(root, ctx, b, here);
    if (a === 'card') return await playerCard(root, ctx, here);
    if (a === 'survival' && b) return await survival(root, ctx, b, here);
    if (a === 'levels' && b) return await levels(root, ctx, b, here);
    if (a === 'hunt' && b) return await hunt(root, ctx, b, here);
    if (a === 'ladder' && b) return await ladder(root, ctx, b, here);
    if (a === 'vault' && b) return await vault(root, ctx, b, here);
    if (a === 'lab') return await (b ? labPlay(root, ctx, b, here) : labHome(root, ctx, here));
    if (a) return await match(root, ctx, await ctx.S.battle({ do: 'poll', id: a }), here);
    return await lobby(root, ctx, here);
  } catch (e) {
    if (here()) root.innerHTML = `<div class="card"><p>${esc(e.message)}</p><a class="btn" href="#/battle">ব্যাটল পাতা</a></div>`;
  }
  return null;
}

async function lobby(root, ctx, here) {
  const [r, labs] = await Promise.all([ctx.S.battle({ do: 'home' }), puzzleList(ctx.S, ctx.level)]);
  if (!here()) return;
  const list = ctx.chapters.filter((c) => c.count >= 5 && ctx.access(c.key)).sort((x, y) => y.solved - x.solved);
  const last = localStorage.getItem('orbit_battle_ch');
  const t = r.tier;
  const toNext = t.next ? Math.min(100, ((r.rp - t.floor) / (t.next - t.floor)) * 100) : 100;
  root.innerHTML = `
    ${r.gems === null || r.gems === undefined ? '' : `<a class="gm-bar" href="#/battle/gems"><b>💎 ${toBn(r.gems)} জেম</b><span>প্রতি খেলা ${toBn(r.gemCost)} · পড়ে আয় করো বা কিনো</span><em>＋</em></a>`}
    <section class="bt-rank">
      <span class="bt-badge">${ICON[t.name]}</span>
      <div class="grow"><b>${esc(t.name)}</b><small>${toBn(r.rp)} পয়েন্ট${t.next ? ` · ${esc(t.nextName)} হতে আর ${toBn(t.next - r.rp)}` : ''}</small>${progressBar(toNext)}
        <small>${toBn(r.w)} জয় · ${toBn(r.l)} হার${r.streak > 1 ? ` · 🔥 টানা ${toBn(r.streak)} জয়` : ''}</small></div>
    </section>
    <div class="card bt-play">
      <label class="field"><span>কোন অধ্যায়ে খেলবে?</span><select id="btCh">${list.length ? list.map((c) => `<option value="${esc(c.key)}" ${c.key === last ? 'selected' : ''}>${esc(c.subject)} — ${esc(c.name)}${formOf(ctx.prog.ch[c.key]) ? ` ${formOf(ctx.prog.ch[c.key]).mark}` : ''}</option>`).join('') : '<option value="">আগে একটা অধ্যায় খোলো</option>'}</select></label>
    </div>
    <div class="bt-tabs" role="tablist"><button type="button" data-tab="solo">🎮 একা খেলো</button><button type="button" data-tab="duo">👥 বন্ধুর সাথে</button></div>
    <div data-pane="solo">
      <div class="bt-modes">
        <button type="button" data-solo="levels" style="--h:215" ${list.length ? '' : 'disabled'}><span>🗺️</span><b>লেভেল ম্যাপ</b><small>লেভেল খুলে এগোও</small></button>
        <button type="button" data-solo="boss" style="--h:0" ${list.length ? '' : 'disabled'}><span>👹</span><b>বস ফাইট</b><small>৩ লাইফ${Object.keys(ctx.prog.boss || {}).length ? ` · 🏅 ${toBn(Object.keys(ctx.prog.boss).length)}` : ''}</small></button>
        <button type="button" data-solo="survival" style="--h:280" ${list.length ? '' : 'disabled'}><span>🛡️</span><b>সারভাইভাল</b><small>এক ভুলেই আউট</small></button>
        <button type="button" data-solo="ladder" style="--h:100" ${list.length ? '' : 'disabled'}><span>🪜</span><b>লেভেল-আপ ল্যাডার</b><small>১০ ধাপে চূড়ায়</small></button>
        <button type="button" data-solo="vault" style="--h:25" ${list.length ? '' : 'disabled'}><span>💰</span><b>ভল্ট</b><small>থামবে, নাকি ঝুঁকি?</small></button>
        <button type="button" data-solo="rapid" style="--h:40" ${list.length ? '' : 'disabled'}><span>⚡</span><b>র‍্যাপিড ফায়ার</b><small>৬০ সেকেন্ড, কম্বো</small></button>
        <button type="button" data-solo="penalty" style="--h:140" ${list.length ? '' : 'disabled'}><span>🥅</span><b>পেনাল্টি শুটআউট</b><small>৫ শট, ৮ সেকেন্ড</small></button>
        <button type="button" data-solo="hunt" style="--h:320" ${list.length ? '' : 'disabled'}><span>👾</span><b>ভুল শিকার</b><small>নিজের ভুলগুলো হারাও</small></button>
        <button type="button" data-solo="map" style="--h:185" ${list.length ? '' : 'disabled'}><span>📜</span><b>বোর্ড ম্যাপ</b><small>সাল ধরে ৩ তারা</small></button>
        ${labs.length ? `<button type="button" data-go="#/battle/lab" style="--h:255"><span>🧪</span><b>সাবজেক্ট গেম</b><small>${toBn(labs.length)}টি খেলা</small></button>` : ''}
        <button type="button" data-go="#/battle/card" style="--h:48"><span>🪪</span><b>আমার কার্ড</b><small>রেটিং ও শেয়ার</small></button>
      </div>
    </div>
    <div data-pane="duo">
      <div class="card bt-play">
        <button type="button" class="btn big block" id="btQuick" ${list.length ? '' : 'disabled'}>⚡ কুইক ম্যাচ (1v1)</button>
        <button type="button" class="btn ghost big block" id="btFriend" ${list.length ? '' : 'disabled'}>${ic('users')} বন্ধুকে চ্যালেঞ্জ দাও</button>
        <p class="muted small">${r.left ? `আজ আরও ${toBn(r.left)}টি ম্যাচে র‍্যাঙ্ক বাড়বে।` : 'আজকের র‍্যাঙ্ক ম্যাচ শেষ। খেলা যাবে, তবে র‍্যাঙ্ক বদলাবে না।'} তাড়াতাড়ি সঠিক দিলে বেশি পয়েন্ট, শেষ প্রশ্নে দ্বিগুণ।</p>
      </div>
    </div>
    <p class="muted small center"><button type="button" class="linkbtn small" id="btSound">${soundOn() ? '🔊 সাউন্ড চালু' : '🔇 সাউন্ড বন্ধ'}</button></p>
    <div class="card"><h3>${ic('target')} ডেইলি মিশন</h3>${r.missions.map((m) => `<div class="bt-mis ${m.got ? 'got' : ''}"><span class="grow"><b>${m.got ? '✅ ' : ''}${esc(m.label)}</b>${progressBar((m.have / m.need) * 100, m.got ? 'ok' : '')}</span><em>${toBn(m.have)}/${toBn(m.need)}<br>+${toBn(m.rp)}</em></div>`).join('')}</div>
    <div class="card"><h3>${ic('trophy')} এই মাসের সিজন</h3>${r.top.length ? r.top.map((x, i) => `<div class="bt-row ${x.me ? 'me' : ''}"><em>${toBn(i + 1)}</em><span class="grow">${esc(x.name)}${x.me ? ' (তুমি)' : ''}</span>${badge(x.tier)}<b>${toBn(x.rp)}</b></div>`).join('') : '<p class="muted small">এখনো কেউ খেলেনি। প্রথম ম্যাচটা তোমার হোক!</p>'}
      ${r.myPlace > 10 ? `<p class="small">তোমার অবস্থান ${toBn(r.myPlace)} নম্বরে।</p>` : ''}</div>
    ${r.log.length ? `<div class="card"><h3>${ic('list')} আগের ম্যাচ</h3>${r.log.map((x) => `<a class="bt-row" href="#/battle/${esc(x.id)}"><em>${x.res === 'w' ? '🏆' : x.res === 'l' ? '✖' : '🤝'}</em><span class="grow">${esc(x.vs)}<small>${esc(x.title)}</small></span><b>${toBn(x.mine)}–${toBn(x.theirs)}</b></a>`).join('')}</div>` : ''}`;
  const start = async (mode, btn) => {
    const key = $('#btCh').value;
    if (!key) return;
    localStorage.setItem('orbit_battle_ch', key);
    btn.disabled = true;
    try {
      await ctx.flush();
      const v = await ctx.S.battle({ do: 'start', key, mode });
      if (!here()) return;
      if (v.short) { shortScreen(root, ctx, v); return; }
      history.replaceState(null, '', `${location.pathname}${location.search}#/battle/${v.id}`);
      await match(root, ctx, v, here, true);
    } catch (e) { toast(e.message, 'bad'); btn.disabled = false; }
  };
  $('#btQuick').onclick = () => start('quick', $('#btQuick'));
  $$('[data-solo]').forEach((x) => { x.onclick = () => { const key = $('#btCh').value; if (!key) return; localStorage.setItem('orbit_battle_ch', key); ctx.go(`#/battle/${x.dataset.solo}/${key}`); }; });
  const tab = (k) => {
    localStorage.setItem('orbit_battle_tab', k);
    $$('[data-tab]').forEach((x) => x.classList.toggle('on', x.dataset.tab === k));
    $$('[data-pane]').forEach((x) => { x.hidden = x.dataset.pane !== k; });
  };
  $$('[data-tab]').forEach((x) => { x.onclick = () => tab(x.dataset.tab); });
  tab(localStorage.getItem('orbit_battle_tab') === 'duo' ? 'duo' : 'solo');
  $$('[data-go]').forEach((x) => { x.onclick = () => ctx.go(x.dataset.go); });
  $('#btSound').onclick = () => { setSound(!soundOn()); $('#btSound').textContent = soundOn() ? '🔊 সাউন্ড চালু' : '🔇 সাউন্ড বন্ধ'; sound('right'); };
  $('#btFriend').onclick = () => start('friend', $('#btFriend'));
}

async function invite(root, ctx, id, here) {
  root.innerHTML = `<div class="card center"><div class="bt-big">⚔️</div><h2>তোমাকে চ্যালেঞ্জ করা হয়েছে!</h2><p class="muted">একই প্রশ্ন, একই সময়। কে বেশি পয়েন্ট পায় দেখা যাক।</p><button type="button" class="btn big block" id="btJoin">খেলা শুরু করো</button></div>`;
  $('#btJoin').onclick = async () => {
    $('#btJoin').disabled = true;
    try {
      await ctx.flush();
      const v = await ctx.S.battle({ do: 'join', id });
      if (v.short) { shortScreen(root, ctx, v); return; }
      history.replaceState(null, '', `${location.pathname}${location.search}#/battle/${v.id}`);
      if (here()) await match(root, ctx, v, here, true);
    } catch (e) { toast(e.message, 'bad'); $('#btJoin').disabled = false; }
  };
}

const share = async (id) => {
  const url = `${location.origin}${location.pathname}${location.search}#/battle/join/${id}`;
  const text = 'আমার সাথে ১v১ MCQ ব্যাটল খেলবে? Orbit Academy-তে:';
  try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); toast('লিংক কপি হয়েছে, বন্ধুকে পাঠাও', 'ok'); } } catch { /* closed */ }
};

async function match(root, ctx, first, here, fresh = false) {
  let v = first;
  if (v.done) return result(root, ctx, v, here);
  // quick match: wait a little for a real opponent, then take a recorded run
  if (v.kind === 'quick' && !v.opp) {
    root.innerHTML = `<div class="card center"><div class="spinner"></div><h3>প্রতিপক্ষ খোঁজা হচ্ছে…</h3><p class="muted small">${esc(v.title)}</p></div>`;
    for (let i = 0; i < 5 && !v.opp; i += 1) {
      await sleep(2000);
      if (!here()) return null;
      v = await ctx.S.battle({ do: 'poll', id: v.id });
    }
    if (!v.opp) v = await ctx.S.battle({ do: 'ghost', id: v.id });
    if (!here()) return null;
    if (!v.opp) {
      root.innerHTML = `<div class="card center"><div class="bt-big">🚩</div><h3>এই অধ্যায়ে এখনো কেউ খেলেনি</h3><p class="muted">তুমি আগে খেলে বন্ধুকে পাঠাও — সে একই প্রশ্নে তোমাকে হারানোর চেষ্টা করবে।</p><button type="button" class="btn big block" id="btSolo">আমি আগে খেলি</button><a class="btn ghost block" href="#/battle">অন্য অধ্যায় বাছি</a></div>`;
      $('#btSolo').onclick = async () => {
        $('#btSolo').disabled = true;
        try {
          const n = await ctx.S.battle({ do: 'start', key: v.key, mode: 'friend' });
          if (n.short) { shortScreen(root, ctx, n); return; }
          history.replaceState(null, '', `${location.pathname}${location.search}#/battle/${n.id}`);
          if (here()) await match(root, ctx, n, here, true);
        } catch (e) { toast(e.message, 'bad'); }
      };
      return null;
    }
    fresh = true;
  }
  if (fresh) {
    root.innerHTML = `<div class="bt-vs"><div><span class="bt-av">${esc(v.me.name.slice(0, 1))}</span><b>${esc(v.me.name)}</b>${badge(v.me.tier)}</div><em>VS</em>
      <div>${v.opp ? `<span class="bt-av two">${esc(v.opp.name.slice(0, 1))}</span><b>${esc(v.opp.name)}</b>${badge(v.opp.tier)}${v.opp.ghost ? '<small class="muted">আগের খেলার রেকর্ড</small>' : ''}` : '<span class="bt-av two">?</span><b>তোমার বন্ধু</b><small class="muted">তুমি আগে খেলো</small>'}</div></div>`;
    await sleep(1800);
    if (!here()) return null;
  }
  return question(root, ctx, v, here);
}

const bars = (v, max) => {
  const row = (name, score, cls, marks) => `<div class="bt-bar ${cls}"><span><b>${esc(name)}</b><em>${toBn(score)}</em></span><i><u style="width:${Math.min(100, (score / max) * 100)}%"></u></i><div class="bt-dots">${Array.from({ length: v.n }, (_, i) => `<s class="${marks[i] === true ? 'ok' : marks[i] === false ? 'no' : ''}"></s>`).join('')}</div></div>`;
  return `${row('তুমি', v.me.score, 'me', v.me.marks)}${v.opp ? row(v.opp.name, v.opp.score, 'them', v.opp.marks) : ''}`;
};

async function question(root, ctx, v, here) {
  if (!here()) return null;
  if (v.done) return result(root, ctx, v, here);
  const q = v.q;
  if (!q) { v = await ctx.S.battle({ do: 'poll', id: v.id }); await sleep(1500); return question(root, ctx, v, here); }
  const i = v.me.n;
  const max = (v.n + 1) * 230;
  const last = i === v.n - 1;
  let limit = v.sec;
  const streak = v.me.marks.length - 1 - v.me.marks.lastIndexOf(false);
  root.innerHTML = `<div class="bt-game">
    <div class="bt-board" id="btBoard">${bars(v, max)}</div>
    <div class="bt-head"><b>${toBn(i + 1)}/${toBn(v.n)}</b>${last ? '<span class="bt-x2">২ গুণ</span>' : streak > 1 ? `<span class="bt-x2">🔥 টানা ${toBn(streak)}</span>` : ''}<span class="grow"></span><button type="button" class="bt-fifty" id="btMore" ${v.me.more ? 'disabled' : ''}>+১০ সে.</button><button type="button" class="bt-fifty" id="btFifty" ${v.me.fifty ? 'disabled' : ''}>৫০:৫০</button><b class="bt-sec" id="btSec">${toBn(v.sec)}</b></div>
    <div class="bt-time"><u id="btTime"></u></div>
    <label class="bt-sure"><input type="checkbox" id="btSure"><span>আমি নিশ্চিত — ঠিক হলে +১০০, ভুল হলে −১০০</span></label>
    <div id="btQ">${questionHtml(q)}</div>
    <div class="bt-pts" id="btPts" aria-live="polite"></div></div>`;
  window.scrollTo(0, 0);
  const began = Date.now();
  let sent = false;
  let timer = 0;
  const answer = async (pick) => {
    if (sent) return;
    sent = true;
    clearInterval(timer);
    $$('#btQ .opt').forEach((b) => { b.disabled = true; if (Number(b.dataset.opt) === pick) b.classList.add('picked'); });
    let out;
    try { out = await ctx.S.battle({ do: 'answer', id: v.id, i, pick, sure: $('#btSure').checked }); } catch (e) {
      if (!here()) return;
      toast(e.message, 'bad'); sent = false; $$('#btQ .opt').forEach((b) => { b.disabled = false; });
      return;
    }
    if (!here()) return;
    if (!out.stale) {
      $$('#btQ .opt').forEach((b) => {
        const n = Number(b.dataset.opt);
        b.classList.remove('picked');
        if (n === out.right) b.classList.add('correct'); else if (n === pick) b.classList.add('wrong');
      });
      sound(out.ok ? (streak > 1 ? 'combo' : 'right') : 'wrong');
      $('#btPts').innerHTML = out.ok ? `<b class="ok-text">+${toBn(out.pts)}</b> ${out.pts >= 180 ? '⚡ বিদ্যুৎ গতি!' : 'সঠিক!'}` : `<b class="bad-text">${pick < 0 ? 'সময় শেষ' : out.pts < 0 ? `ভুল ${toBn(out.pts)}` : 'ভুল'}</b>`;
      if (!out.ok && navigator.vibrate) navigator.vibrate(120);
      $('#btBoard').innerHTML = bars(out, max);
      await sleep(1300);
    }
    const next = out.stale ? await ctx.S.battle({ do: 'poll', id: v.id }) : out;
    await question(root, ctx, next, here);
  };
  $$('#btQ .opt').forEach((b) => b.addEventListener('click', () => answer(Number(b.dataset.opt))));
  $('#btFifty').onclick = async () => {
    $('#btFifty').disabled = true;
    try {
      const x = await ctx.S.battle({ do: 'fifty', id: v.id, i });
      (x.hide || []).forEach((n) => { const b = $(`#btQ .opt[data-opt="${n}"]`); if (b) { b.disabled = true; b.classList.add('bt-hidden'); } });
      v.me.fifty = true;
    } catch (e) { toast(e.message, 'bad'); }
  };
  $('#btMore').onclick = async () => {
    $('#btMore').disabled = true;
    try { await ctx.S.battle({ do: 'more', id: v.id, i }); limit += 10; v.me.more = true; } catch (e) { toast(e.message, 'bad'); }
  };
  timer = setInterval(() => {
    if (!here() || !$('#btTime')) { clearInterval(timer); return; }
    const left = limit - (Date.now() - began) / 1000;
    $('#btTime').style.width = `${Math.max(0, Math.min(100, (left / v.sec) * 100))}%`;
    $('#btTime').classList.toggle('low', left < 6);
    $('#btSec').textContent = toBn(Math.max(0, Math.ceil(left)));
    if (left <= 0) answer(-1);
  }, 200);
  return null;
}

async function result(root, ctx, v, here) {
  // the answers count as practice too (revision of the wrong ones, XP), once
  const mark = `orbit_bt_${v.id}`;
  if (v.review && !localStorage.getItem(mark)) {
    localStorage.setItem(mark, '1');
    ctx.record(v.key, v.review).catch(() => {});
  }
  const o = v.opp;
  const waiting = !o || !o.finished;
  const res = v.result ? v.result.res : waiting ? '' : v.me.score > o.score ? 'w' : v.me.score < o.score ? 'l' : 'd';
  const head = { w: ['🏆', 'তুমি জিতেছ!'], l: ['💪', 'এবার হলো না'], d: ['🤝', 'সমান সমান!'], '': ['⏳', 'ফল বাকি'] }[res];
  const right = v.me.marks.filter(Boolean).length;
  const gain = v.result ? v.result.delta + v.result.bonus : 0;
  root.innerHTML = `<section class="bt-end ${res}"><div class="bt-big">${head[0]}</div><h2>${head[1]}</h2>
      ${right === v.n ? '<span class="bt-mvp">⭐ ক্লিন সুইপ</span>' : res === 'w' && o && v.me.score - o.score <= 150 ? '<span class="bt-mvp">🎯 ক্লাচ জয়</span>' : ''}
      ${v.result ? `<p>${gain > 0 ? `+${toBn(gain)}` : gain < 0 ? `−${toBn(-gain)}` : '০'} র‍্যাঙ্ক পয়েন্ট${v.result.bonus ? ' (মিশন সহ)' : ''}${!v.result.ranked ? ' · আজকের র‍্যাঙ্ক সীমা শেষ' : ''}</p>` : `<p>${o ? `${esc(o.name)} এখনো খেলছে।` : 'বন্ধুকে লিংক পাঠাও। সে খেললে ফল আর নোটিফিকেশন পাবে।'}</p>`}</section>
    <div class="card">${bars(v, (v.n + 1) * 230)}<p class="small muted">${esc(v.title)} · সঠিক ${toBn(right)}/${toBn(v.n)}</p>
      ${o && o.react !== null && o.react !== undefined ? `<p class="bt-said"><b>${esc(o.name)}:</b> ${REACT[o.react]}</p>` : ''}
      ${o && !o.ghost ? `<div class="pills">${REACT.map((x, i) => `<button type="button" data-react="${i}">${x}</button>`).join('')}</div>` : ''}</div>
    ${v.kind === 'friend' && !o ? `<button type="button" class="btn big block" id="btShare">${ic('send')} বন্ধুকে লিংক পাঠাও</button>` : ''}
    ${right < v.n ? `<button type="button" class="btn ghost big block" id="btFix">📘 ভুল ${toBn(v.n - right)}টি আবার খেলো</button>` : ''}
    <button type="button" class="btn ${v.kind === 'friend' && !o ? 'ghost ' : ''}big block" id="btAgain">🔁 আরেক ম্যাচ</button>
    <a class="btn ghost block" href="#/battle">${icon('trophy')} ব্যাটল পাতা</a>
    <details class="card sec"><summary>প্রশ্ন ও ব্যাখ্যা দেখো${v.n - right ? ` (${toBn(v.n - right)}টি ভুল রিভিশনে গেল)` : ''}</summary>${v.review.map((q, i) => questionHtml(q, { number: i + 1, picked: q.pick, reveal: true, showExpl: true })).join('')}</details>`;
  window.scrollTo(0, 0);
  if ($('#btShare')) $('#btShare').onclick = () => share(v.id);
  if (res === 'w') sound('win');
  weakCard($('#btAgain'), ctx, v.key, v.review.filter((q) => q.pick !== q.ans).map((q) => q.id)).catch(() => {});
  if ($('#btFix')) $('#btFix').onclick = () => { const mine = ++run; replayWrong(root, v.review.filter((q) => q.pick !== q.ans), () => mine === run && location.hash.startsWith('#/battle')); };
  $('#btAgain').onclick = async () => {
    $('#btAgain').disabled = true;
    try {
      await ctx.flush();
      const n = await ctx.S.battle({ do: 'start', key: v.key, mode: 'quick' });
      if (n.short) { shortScreen(root, ctx, n); return; }
      history.replaceState(null, '', `${location.pathname}${location.search}#/battle/${n.id}`);
      if (here()) await match(root, ctx, n, here, true);
    } catch (e) { toast(e.message, 'bad'); $('#btAgain').disabled = false; }
  };
  $$('[data-react]').forEach((b) => b.onclick = async () => { $$('[data-react]').forEach((x) => { x.disabled = true; }); b.classList.add('on'); await ctx.S.battle({ do: 'react', id: v.id, r: Number(b.dataset.react) }).catch(() => {}); });
  // the other is still playing: look again for a while
  if (waiting && o) {
    for (let k = 0; k < 60; k += 1) {
      await sleep(4000);
      if (!here() || !$('#btAgain')) return null;
      const n = await ctx.S.battle({ do: 'poll', id: v.id }).catch(() => null);
      if (n && n.opp && n.opp.finished) return result(root, ctx, n, here);
    }
  }
  return null;
}
