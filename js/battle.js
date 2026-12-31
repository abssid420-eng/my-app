// 1v1 battle screens: lobby (#/battle), a match (#/battle/ID) and a friend's invitation
// (#/battle/join/ID). Questions, timing, score and rank come from the server (functions/battle.js).
import { $, $$, esc, toBn, toast, ic, icon, progressBar, questionHtml } from './ui.js';
import { bossFight, rapidFire, replayWrong } from './arcade.js';
import { sound, soundOn, setSound } from './sound.js';
import { weakCard } from './weak.js';
import { hooks } from './hooks.js';
import { boardMap, penalty, playerCard, formOf, survival, levels, hunt, ladder, vault } from './modes.js';
import { labHome, labPlay, puzzleList } from './lab.js';
import { gemPage, shortScreen } from './gems.js';
import { lobbyHtml, pickChapter } from './game-lobby.js';
import { matchPairs, garden, trueFalse } from './calm.js';
import { dailyFive } from './daily.js';
import { crest } from './game-art.js';
import { initFx } from './fx.js';
import { trophyRoom, rankUp } from './trophies.js';
import { squad } from './squad.js';
import { charPage, fillPics } from './chars.js';
import { wbossPage, revengePage } from './worldboss.js';
import { leaguePage } from './league.js';
import { watchAway } from './exam-guard.js';
import { challengeOf, challengeHtml, shareSheet } from './challenge.js';
import { referCodeOf } from './coupon.js';
import { friendsPage } from './friends.js';
import { reportPage } from './report.js';

const REACT = ['ভালো খেলেছ 👏', 'আবার হবে? 🔁', 'দারুণ 🔥', 'কাছাকাছি ছিল 😅'];
let run = 0; // a new screen stops the timers of the old one

const EN = () => localStorage.getItem('orbit-lang') === 'en';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const badge = (t) => `<span class="bt-tier">${crest(t)} ${esc(t || '')}</span>`;

// the whole section wears the game look; it comes off on leaving
// game fonts, fetched only when the game zone opens: Chakra Petch (English game words) + Baloo Da 2 (Bangla)
const gameFonts = () => {
  if (document.getElementById('gzFonts')) return;
  const l = document.createElement('link');
  l.id = 'gzFonts'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@500;700;800&family=Chakra+Petch:wght@500;600;700&display=swap';
  document.head.append(l);
};
const dress = () => { const on = location.hash.startsWith('#/battle'); document.body.classList.toggle('gaming', on); if (on) gameFonts(); };
window.addEventListener('hashchange', dress);

let lastCtx = null;
export async function renderBattle(root, ctx, a, b) {
  const me = ++run;
  lastCtx = ctx;
  dress();
  initFx(root, () => lastCtx);
  const here = () => me === run && location.hash.startsWith('#/battle');
  if (!ctx.S.battle) { root.innerHTML = '<div class="card">ব্যাটল এখানে চালু নেই।</div>'; return; }
  root.innerHTML = '<div class="spinner"></div>';
  // every game asks for its price here, just before it starts
  ctx.pay = async (what) => {
    await ctx.flush();
    const x = await ctx.S.battle({ do: 'pay', what });
    if (!x.ok && here()) shortScreen(root, ctx, x);
    // a paid solo game: leaving it (another app, Google Lens, a screenshot) keeps the game going
    // but loses its gem prize (js/fx.js asks for the prize only when this game stayed clean)
    if (x.ok && here()) {
      if (window.__soloWatch) window.__soloWatch.stop();
      window.__soloAway = false;
      window.__soloWatch = watchAway({ root, tail: 'তাই এই খেলার জেম পুরস্কার বাতিল হলো।', onAway: () => { window.__soloAway = true; window.__soloWatch.stop(); } });
    }
    return x.ok && here();
  };
  try {
    if (a === 'squad') return await squad(root, ctx, b, here);
    if (a === 'friends') return await friendsPage(root, ctx, here, { duel: (f) => friendDuel(root, ctx, here, f) });
    if (a === 'report') return await reportPage(root, ctx, here);
    if (a === 'chars') return await charPage(root, ctx, here);
    if (a === 'wboss') return await wbossPage(root, ctx, here);
    if (a === 'league') return await leaguePage(root, ctx, here);
    if (a === 'revenge') return await revengePage(root, ctx, here);
    if (a === 'gems') return await gemPage(root, ctx, here);
    if (a === 'trophies') return await trophyRoom(root, ctx, here);
    if (a === 'garden') return garden(root, ctx);
    if (a === 'daily') return await dailyFive(root, ctx, here);
    if (a === 'truefalse' && b) return await trueFalse(root, ctx, b, here);
    if (a === 'match' && b) return await matchPairs(root, ctx, b, here);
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
  // a new student has opened nothing yet: every chapter with questions can be chosen, and a locked
  // one is opened (as a free chapter, or through the plans) at the moment of playing
  const playable = ctx.chapters.filter((c) => c.count >= 5);
  const last = localStorage.getItem('orbit_battle_ch');
  const current = playable.find((c) => c.key === last) || playable.filter((c) => ctx.access(c.key)).sort((x, y) => y.solved - x.solved)[0] || null;
  root.innerHTML = lobbyHtml({ r, me: ctx.name, prog: ctx.prog, labs: labs.length, sound: soundOn(), current, lastGame: localStorage.getItem('orbit_battle_last') });
  fillPics(ctx.S, root);
  // the solo games' tabs: challenge, calm, own
  $$('.gz-tabs [data-tab]').forEach((x) => { x.onclick = () => {
    $$('.gz-tabs [data-tab]').forEach((y) => y.classList.toggle('on', y === x));
    $$('[data-grp]').forEach((g) => { g.hidden = g.dataset.grp !== x.dataset.tab; });
  }; });
  const choose = () => pickChapter(playable.map((c) => { const f = formOf(ctx.prog.ch[c.key]); return { ...c, locked: !ctx.access(c.key), mark: f ? `<span class="fa ${f.cls}">${f.mark}</span>` : '' }; }), $('#btCh').value, (c) => {
    localStorage.setItem('orbit_battle_ch', c.key);
    $('#btCh').value = c.key;
    $('#btPick').classList.remove('need');
    $('#btPick b').textContent = `${c.subject} — ${c.name}`;
  });
  $('#btPick').onclick = choose;
  localStorage.setItem('orbit_fx', (r.style || {}).effect || '');
  rankUp(r.tier);
  // the chapter for a game, opened if need be; '' when the student has not chosen or said no
  const ready = async () => {
    const key = $('#btCh').value;
    if (!key) { choose(); return ''; }
    if (!ctx.access(key) && !(await ctx.unlock(key))) return '';
    localStorage.setItem('orbit_battle_ch', key);
    return key;
  };
  const start = async (mode, btn) => {
    const key = await ready();
    if (!key) return;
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
  $$('[data-solo]').forEach((x) => { x.onclick = async () => { const key = await ready(); if (!key) return; localStorage.setItem('orbit_battle_last', x.dataset.solo); ctx.go(`#/battle/${x.dataset.solo}/${key}`); }; });
  $$('[data-go]').forEach((x) => { x.onclick = () => ctx.go(x.dataset.go); });
  $('#btSound').onclick = () => { setSound(!soundOn()); $('#btSound').textContent = soundOn() ? '🔊 সাউন্ড চালু' : '🔇 সাউন্ড বন্ধ'; sound('right'); };
  $('#btFriend').onclick = () => start('friend', $('#btFriend'));
}

// a 1v1 challenge for one friend: choose the chapter, play first, and the friend is told inside the app
function friendDuel(root, ctx, here, f) {
  const playable = ctx.chapters.filter((c) => c.count >= 5);
  if (!playable.length) { toast('খেলার মতো অধ্যায় এখনো নেই', 'bad'); return; }
  pickChapter(playable.map((c) => { const fm = formOf(ctx.prog.ch[c.key]); return { ...c, locked: !ctx.access(c.key), mark: fm ? `<span class="fa ${fm.cls}">${fm.mark}</span>` : '' }; }), localStorage.getItem('orbit_battle_ch') || '', async (c) => {
    if (!ctx.access(c.key) && !(await ctx.unlock(c.key))) return;
    localStorage.setItem('orbit_battle_ch', c.key);
    try {
      await ctx.flush();
      const v = await ctx.S.battle({ do: 'start', key: c.key, mode: 'friend' });
      if (!here()) return;
      if (v.short) { shortScreen(root, ctx, v); return; }
      localStorage.setItem('orbit_chal_to', JSON.stringify({ uid: f.uid, name: f.name, id: v.id }));
      toast(EN() ? `Play first — the challenge goes to ${String(f.name).split(' ')[0]} when you finish` : `আগে তুমি খেলো — শেষ হলেই ${String(f.name).split(' ')[0]}-এর কাছে চ্যালেঞ্জ যাবে`, 'ok');
      history.replaceState(null, '', `${location.pathname}${location.search}#/battle/${v.id}`);
      await match(root, ctx, v, here, true);
    } catch (e) { toast(e.message, 'bad'); }
  });
}

async function invite(root, ctx, id, here) {
  const fcode = (location.hash.match(/[?&]f=([A-Za-z0-9]{4,10})/) || [])[1] || '';
  root.innerHTML = '<div class="card center fc-card"><div class="spinner"></div></div>';
  const c = await challengeOf(id);
  if (!here()) return;
  root.innerHTML = `<div class="card center fc-card"><div class="bt-big">⚔️</div>${c && c.name ? challengeHtml(c) : '<h2>তোমাকে চ্যালেঞ্জ করা হয়েছে!</h2>'}<p class="muted">একই প্রশ্ন, একই সময়। কে বেশি পয়েন্ট পায় দেখা যাক।</p><button type="button" class="btn big block" id="btJoin">খেলা শুরু করো</button></div>`;
  $('#btJoin').onclick = async () => {
    $('#btJoin').disabled = true;
    try {
      await ctx.flush();
      const v = await ctx.S.battle({ do: 'join', id });
      if (v.short) { shortScreen(root, ctx, v); return; }
      const fr = fcode || localStorage.getItem('orbit_frcode');
      if (fr) { localStorage.removeItem('orbit_frcode'); ctx.S.battle({ do: 'frLink', code: fr }).catch(() => {}); }
      history.replaceState(null, '', `${location.pathname}${location.search}#/battle/${v.id}`);
      if (here()) await match(root, ctx, v, here, true);
    } catch (e) { toast(e.message, 'bad'); $('#btJoin').disabled = false; }
  };
}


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
  document.body.classList.toggle('clutch', i >= v.n - 2);
  let limit = v.sec;
  const streak = v.me.marks.length - 1 - v.me.marks.lastIndexOf(false);
  root.innerHTML = `<div class="bt-game">
    <div class="bt-board" id="btBoard">${bars(v, max)}</div>
    <div class="bt-head"><b>${toBn(i + 1)}/${toBn(v.n)}</b>${i >= v.n - 2 ? '<span class="bt-clutch">⚡ ক্লাচ জোন · ১.৫x</span>' : streak > 1 ? `<span class="bt-x2">🔥 টানা ${toBn(streak)}</span>` : ''}<span class="grow"></span><button type="button" class="bt-fifty" id="btMore" ${v.me.more ? 'disabled' : ''}>+১০ সে.</button><button type="button" class="bt-fifty" id="btFifty" ${v.me.fifty ? 'disabled' : ''}>৫০:৫০</button>${v.me.hints ? `<button type="button" class="bt-fifty" id="btHint">💡 ${toBn(v.me.hints)}</button>` : ''}<b class="bt-sec" id="btSec">${toBn(v.sec)}</b></div>
    <div class="bt-time"><u id="btTime"></u></div>
    <label class="bt-sure"><input type="checkbox" id="btSure"><span>আমি নিশ্চিত — ঠিক হলে +১০০, ভুল হলে −১০০</span></label>
    <div id="btQ">${questionHtml(q)}</div>
    <div class="bt-pts" id="btPts" aria-live="polite"></div></div>`;
  window.scrollTo(0, 0);
  const began = Date.now();
  let sent = false;
  let timer = 0;
  let away = null;
  const answer = async (pick) => {
    if (sent) return;
    sent = true;
    clearInterval(timer);
    if (away) away.stop();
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
  // options a character's hint has already taken away on this question
  (v.me.cut || []).forEach((n) => { const x = $(`#btQ .opt[data-opt="${n}"]`); if (x) { x.disabled = true; x.classList.add('bt-hidden'); } });
  if ($('#btHint')) $('#btHint').onclick = async () => {
    $('#btHint').disabled = true;
    try {
      const x = await ctx.S.battle({ do: 'hint', id: v.id, i });
      (x.hide || []).forEach((n) => { const o = $(`#btQ .opt[data-opt="${n}"]`); if (o) { o.disabled = true; o.classList.add('bt-hidden'); } });
      v.me.hints = x.hints;
      $('#btHint').textContent = `💡 ${toBn(x.hints)}`;
      $('#btHint').disabled = !x.hints || (x.hide || []).length >= 2;
    } catch (e) { toast(e.message, 'bad'); }
  };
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
  away = watchAway({ root, onAway: () => answer(-1) });
  timer = setInterval(() => {
    if (!here() || !$('#btTime')) { clearInterval(timer); away.stop(); return; }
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
  document.body.classList.remove('clutch');
  const right = v.me.marks.filter(Boolean).length;
  const gapPts = o ? Math.abs(o.score - v.me.score) : 0;
  const lateWin = o && v.me.marks.slice(-2).every(Boolean) && gapPts <= 300;
  const head = { w: ['🏆', right === v.n ? 'নিখুঁত জয়!' : lateWin ? 'অবিশ্বাস্য কামব্যাক!' : 'দারুণ জয়!'], l: ['🔥', gapPts <= 300 ? 'একটুর জন্য মিস!' : 'এবার ঘুরে দাঁড়াও!'], d: ['🤝', 'সমান সমান!'], '': ['⏳', 'ফল বাকি'] }[res];
  const share100 = right / v.n;
  const grade = share100 === 1 ? 'S+' : share100 >= 0.9 ? 'S' : share100 >= 0.7 ? 'A' : 'B';
  const missed = v.review.filter((q) => q.pick !== q.ans);
  const gapQ = o ? Math.max(1, o.marks.filter(Boolean).length - right) : 1;
  const near = res === 'l' && o ? `<div class="bt-near"><p><b>${o.marks.filter(Boolean).length > right ? (gapQ <= 2 ? `মাত্র ${toBn(gapQ)}টি প্রশ্নের ব্যবধান!` : `${toBn(gapQ)}টি প্রশ্নের ব্যবধান — ভুলগুলো ধরলেই পারবে`) : 'উত্তরে সমান, গতিতে পিছিয়ে!'}</b></p>
      <div class="bt-gap"><span>তুমি</span><i><u style="width:${Math.min(100, (v.me.score / Math.max(1, o.score)) * 100)}%"></u></i><b>${toBn(v.me.score)}</b></div>
      <div class="bt-gap them"><span>${esc(o.name.split(' ')[0])}</span><i><u style="width:100%"></u></i><b>${toBn(o.score)}</b></div></div>
      ${missed.length ? `<div class="card bt-turn"><h3>ম্যাচ ঘোরানো ভুল</h3>${missed.slice(-2).map((q) => `<details><summary>${q.stem}</summary><p><b class="ok-text">ঠিক উত্তর:</b> ${q.opts[q.ans]}</p>${q.expl ? `<p class="small">${q.expl}</p>` : ''}</details>`).join('')}</div>` : ''}` : '';
  const gain = v.result ? (v.result.rp ?? v.result.delta + v.result.bonus) : 0;
  root.innerHTML = `<section class="bt-end ${res}" ${v.result && v.result.gems ? `data-gems="${v.result.gems}"` : ''}><div class="bt-big">${head[0]}</div><h2>${head[1]}</h2>
      ${res ? `<span class="bt-grade g-${grade[0]}">${grade}</span>` : ''}
      ${v.result && v.result.comeback ? '<span class="bt-mvp">🔥 কামব্যাক চ্যাম্পিয়ন!</span>' : ''}
      ${v.result ? `<p>${gain > 0 ? `+${toBn(gain)}` : gain < 0 ? `−${toBn(-gain)}` : '০'} RP <span class="small">(সঠিক উত্তর${v.result.delta ? (res === 'w' ? ' + জয়' : ' + ড্র') : ''}${v.result.bonus ? ' + মিশন' : ''})</span>${!v.result.ranked ? ' · আজ জয়ের বোনাসের সীমা শেষ' : ''}</p>${v.result.gems ? `<p class="fx-won">+${toBn(v.result.gems)} জেম জিতেছ 💎</p>` : ''}` : `<p>${o ? `${esc(o.name)} এখনো খেলছে।` : 'বন্ধুকে লিংক পাঠাও। সে খেললে ফল আর নোটিফিকেশন পাবে।'}</p>`}</section>
    ${near}
    <div class="card">${bars(v, (v.n + 1) * 230)}<p class="small muted">${esc(v.title)} · সঠিক ${toBn(right)}/${toBn(v.n)}</p>
      ${o && o.react !== null && o.react !== undefined ? `<p class="bt-said"><b>${esc(o.name)}:</b> ${REACT[o.react]}</p>` : ''}
      ${o && !o.ghost ? `<div class="pills">${REACT.map((x, i) => `<button type="button" data-react="${i}">${x}</button>`).join('')}</div>` : ''}</div>
    ${v.kind === 'friend' && !o ? `<button type="button" class="btn big block" id="btShare">${ic('send')} বন্ধুকে লিংক পাঠাও</button>` : ''}
    ${right < v.n ? `<button type="button" class="btn ghost big block" id="btFix">📘 ভুল ${toBn(v.n - right)}টি আবার খেলো</button>` : ''}
    <button type="button" class="btn ${v.kind === 'friend' && !o ? 'ghost ' : ''}big block" id="btAgain">${res === 'l' ? (v.result && v.result.ranked ? '⚔️ রিভেঞ্জ ম্যাচ — ৩০ মিনিটের মধ্যে জিতলে এন্ট্রি জেম ফেরত' : '⚔️ রিভেঞ্জ ম্যাচ') : '🔁 আরেক ম্যাচ'}</button>
    <button type="button" class="btn ghost block" id="btCard">${ic('send')} ফলের ছবি শেয়ার করো</button>
    <a class="btn ghost block" href="#/battle">${icon('trophy')} ব্যাটল পাতা</a>
    <details class="card sec"><summary>প্রশ্ন ও ব্যাখ্যা দেখো${v.n - right ? ` (${toBn(v.n - right)}টি ভুল রিভিশনে গেল)` : ''}</summary>${v.review.map((q, i) => questionHtml(q, { number: i + 1, picked: q.pick, reveal: true, showExpl: true }) + `<button type="button" class="linkbtn report-btn" data-rp="${i}">${ic('alert')} প্রশ্নে ভুল আছে?</button>`).join('')}</details>`;
  window.scrollTo(0, 0);
  // a challenge made for one friend: sent to them as soon as the challenger has played
  const to = (() => { try { return JSON.parse(localStorage.getItem('orbit_chal_to') || 'null'); } catch { return null; } })();
  if (to && to.id === v.id && v.kind === 'friend' && !o) {
    localStorage.removeItem('orbit_chal_to');
    ctx.S.battle({ do: 'frSend', to: to.uid, id: v.id }).then(() => toast(EN() ? `⚔️ Challenge sent to ${String(to.name).split(' ')[0]}` : `⚔️ ${String(to.name).split(' ')[0]}-এর কাছে চ্যালেঞ্জ পাঠানো হলো`, 'ok')).catch((e) => toast(e.message, 'bad'));
  }
  if ($('#btShare')) $('#btShare').onclick = async () => shareSheet($('#btShare'), { id: v.id, code: ctx.sid ? referCodeOf(ctx.sid) : '', fr: ((await ctx.S.battle({ do: 'frCode' }).catch(() => ({}))) || {}).code || '', text: EN() ? `I scored ${right}/${v.n} in "${v.title}" on Orbit Academy. Beat me if you can! ⚔️` : `আমি Orbit Academy-তে "${v.title}" অধ্যায়ে ${toBn(right)}/${toBn(v.n)} পেয়েছি। পারলে আমাকে হারাও! ⚔️` });
  $('#btCard').onclick = () => hooks.share && hooks.share(`আমি গেম জোনে ${v.title}-এ ${toBn(right)}/${toBn(v.n)} সঠিক করেছি!`, { title: head[1], big: `${toBn(right)}/${toBn(v.n)}`, sub: v.title });
  $$('[data-rp]', root).forEach((b) => b.onclick = () => hooks.report && hooks.report(v.key, v.review[+b.dataset.rp], v.review[+b.dataset.rp].pick));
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
