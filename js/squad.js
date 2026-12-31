// Squad room: a custom room for two teams (1 to 5 a side) on one chapter's questions.
// #/battle/squad (create, join by code, the country's leaderboard), #/battle/squad/ID (the room),
// #/battle/squad/cCODE (an invitation link). All rules and gems: functions/room.js.
import { $, $$, esc, toBn, toast, ic, questionHtml } from './ui.js';
import { pickChapter } from './game-lobby.js';
import { sound } from './sound.js';
import { fillPics, chAttr } from './chars.js';
import { watchAway } from './exam-guard.js';

const TEAM = { A: 'BLUE TEAM', B: 'RED TEAM' };
const SIZES = [10, 20, 30, 50, 100];
const MINUTES = [3, 5, 10, 15, 20, 30];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${toBn(Math.floor(s / 60))}:${toBn(String(s % 60).padStart(2, '0'))}`; };
const av = (name) => esc(String(name || '?').trim().slice(0, 1));
const call = (ctx, d) => ctx.S.battle(d);

export async function squad(root, ctx, b, here) {
  if (b && /^c\d{6}$/.test(b)) {
    try {
      const v = await call(ctx, { do: 'roomJoin', code: b.slice(1) });
      history.replaceState(null, '', `${location.pathname}${location.search}#/battle/squad/${v.id}`);
      return room(root, ctx, v.id, here, v);
    } catch (e) { toast(e.message, 'bad'); }
  } else if (b) return room(root, ctx, b, here);
  return hub(root, ctx, here);
}

// ---------- the hub: create, join, leaderboard ----------
async function hub(root, ctx, here) {
  let all = false;
  const draw = async () => {
    root.innerHTML = '<div class="spinner"></div>';
    let top = null;
    try { top = await call(ctx, { do: 'roomTop', all }); } catch (e) { top = null; }
    if (!here()) return;
    const list = (top && top.top) || [];
    root.innerHTML = `<div class="sq-hub">
      <section class="sq-hero"><div class="sq-hero-txt"><span class="sq-tag">🎮 CUSTOM ROOM</span><h1>SQUAD <span>ROOM</span></h1><p>দল বনাম দল · প্রতি দলে ১–৫ জন · একই অধ্যায়, একই সময়</p></div>
        <div class="sq-crest" aria-hidden="true"><i class="A">🛡️</i><b>VS</b><i class="B">⚔️</i></div></section>
      <div class="sq-actions"><button type="button" class="sq-tile hot" id="sqNew"><span class="sq-tile-ic">➕</span><b>CREATE ROOM</b><em>HOST · INVITE · PLAY</em></button>
        <div class="sq-tile join"><span class="sq-tile-ic">🔑</span><b>JOIN ROOM</b><div class="sq-join"><input class="input" id="sqCode" inputmode="numeric" maxlength="6" placeholder="৬ অঙ্কের রুম কোড"><button type="button" class="sq-btn hot" id="sqJoin">JOIN</button></div></div></div>
      <section class="gz-panel sq-how"><h3>HOW TO PLAY</h3><ol>
        <li>রুম খুলে কোড বা লিংক বন্ধুদের পাঠাও — নীল আর লাল, যে যার দলে বসো।</li>
        <li>রুমের মালিক অধ্যায়, প্রশ্নের সংখ্যা আর সময় ঠিক করবে। সবাই রেডি হলে শুরু।</li>
        <li>দলের প্রশ্ন এলোমেলো করে একজন একজন করে আসে। কেউ উত্তর দিলে দলের আর কারো কাছে যাবে না; না পারলে স্কিপ করো — দলের অন্য কেউ ধরবে।</li>
        <li>সব শেষ হলে স্কিপ করা প্রশ্ন আবার আসবে। ঘড়ি শেষ হওয়ার আগে যত পারো ঠিক করো।</li>
        <li>🎁 কারো জেম কাটে না — প্রতি প্রশ্নে প্রত্যেক খেলোয়াড়ের জন্য ১টা করে জেম পুরস্কার দেয় Orbit। দুই দলই পারলে যে যার দলের অংশ পায়; এক দল পারলে সেই উত্তরদাতা পুরো জেম নেয়; কেউ না পারলে কেউ পায় না।</li></ol></section>
      <section class="gz-panel sq-board"><div class="sq-top-h"><h3>🇧🇩 BANGLADESH TOP</h3><div class="sq-tabs"><button type="button" data-all="0" class="${all ? '' : 'on'}">THIS MONTH</button><button type="button" data-all="1" class="${all ? 'on' : ''}">ALL TIME</button></div></div>
        <p class="small muted">স্কোয়াড রুমে যত জেম জিতেছে, দেওয়া জেম বাদ দিয়ে।</p>
        ${list.length ? list.map((x, i) => `<div class="bt-row sq-row ${x.me ? 'me' : ''}"><em>${i < 3 ? ['🥇', '🥈', '🥉'][i] : toBn(i + 1)}</em><i class="sq-av"${chAttr(x.ch)}>${av(x.name)}</i><span class="grow">${esc(x.name)}${x.me ? ' (তুমি)' : ''}${x.title ? ` <em class="gm-title">${esc(x.title)}</em>` : ''}<small>${toBn(x.wins)} জয় · ${toBn(x.played)} খেলা</small></span><b>💎 ${toBn(x.net)}</b></div>`).join('') : '<p class="muted center">এখনো কেউ তালিকায় ওঠেনি — প্রথম জন তুমিই হও!</p>'}
        ${top && top.me && !top.place ? `<p class="small center">তোমার হিসাব: 💎 ${toBn(top.me.net)} · ${toBn(top.me.played)} খেলা</p>` : ''}</section>
      <a class="btn ghost block" href="#/battle">← গেম জোন</a></div>`;
    fillPics(ctx.S, root);
    $$('[data-all]', root).forEach((x) => { x.onclick = () => { all = x.dataset.all === '1'; draw(); }; });
    $('#sqNew', root).onclick = async () => {
      $('#sqNew', root).disabled = true;
      try {
        const v = await call(ctx, { do: 'roomNew' });
        history.replaceState(null, '', `${location.pathname}${location.search}#/battle/squad/${v.id}`);
        room(root, ctx, v.id, here, v);
      } catch (e) { toast(e.message, 'bad'); $('#sqNew', root).disabled = false; }
    };
    const join = async () => {
      const code = $('#sqCode', root).value.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '');
      if (code.length !== 6) return toast('৬ অঙ্কের কোড লেখো', 'bad');
      try {
        const v = await call(ctx, { do: 'roomJoin', code });
        history.replaceState(null, '', `${location.pathname}${location.search}#/battle/squad/${v.id}`);
        room(root, ctx, v.id, here, v);
      } catch (e) { toast(e.message, 'bad'); }
    };
    $('#sqJoin', root).onclick = join;
    $('#sqCode', root).onkeydown = (e) => { if (e.key === 'Enter') join(); };
  };
  draw();
}

// ---------- one room ----------
async function room(root, ctx, id, here0, first) {
  const uid = ctx.uid || (ctx.S.uid && ctx.S.uid());
  let pub = first ? first.room : null;
  let mineQ = first ? first.q || null : null;
  let teamLeft = first ? first.teamLeft : null;
  let review = first ? first.review || null : null;
  let hints = first ? first.hints || 0 : 0;
  let busy = false;
  let shown = ''; // which screen is drawn: lobby / count / play / end
  let tick = 0;
  let unwatch = null;
  let poller = 0;
  let lastFeed = '';
  const here = () => here0() && location.hash.includes(id);
  const stop = () => { clearInterval(tick); clearInterval(poller); if (unwatch) unwatch(); };
  const me = () => (pub && pub.players[uid]) || null;

  const got = (v) => {
    if (!v) return;
    if (v.room) pub = v.room;
    if ('q' in v) mineQ = v.q || null;
    if ('teamLeft' in v) teamLeft = v.teamLeft;
    if (v.review) review = v.review;
    if ('hints' in v) hints = v.hints;
  };
  const act = async (d) => {
    try { const v = await call(ctx, { ...d, id }); got(v); paint(); return v; } catch (e) { toast(e.message, 'bad'); return null; }
  };

  // live: the public face of the room; if listening is not possible, ask every 2 seconds
  if (ctx.S.watchRoom) {
    unwatch = ctx.S.watchRoom(id, (x) => {
      if (!here()) { stop(); return; }
      if (x === undefined) { if (!poller) poller = setInterval(() => act({ do: 'roomPoll' }), 2500); return; }
      if (!x) return;
      pub = x;
      paint();
    });
  } else poller = setInterval(() => { if (!here()) { stop(); return; } act({ do: 'roomPoll' }); }, 2500);
  if (!pub) await act({ do: 'roomPoll' });

  function paint() {
    if (!here()) { stop(); return; }
    if (!pub) { root.innerHTML = '<div class="spinner"></div>'; return; }
    if (!me()) { stop(); root.innerHTML = `<div class="card center"><p>তুমি এই রুমে নেই।</p><a class="btn" href="#/battle/squad">স্কোয়াড রুম</a></div>`; return; }
    if (pub.status === 'closed') { stop(); root.innerHTML = '<div class="card center"><p>রুমটি বন্ধ হয়ে গেছে।</p><a class="btn" href="#/battle/squad">স্কোয়াড রুম</a></div>'; return; }
    if (pub.status === 'lobby') return lobby();
    if (pub.status === 'play') return Date.now() < pub.startAt ? countdown() : play();
    return end();
  }

  // ---- the lobby: like a game's custom room ----
  function lobby() {
    shown = 'lobby';
    const host = pub.host === uid;
    const p = me();
    const ids = Object.keys(pub.players);
    const team = (t) => ids.filter((u) => pub.players[u].team === t);
    const slot = (t) => {
      const list = team(t);
      const dots = Array.from({ length: pub.size }, (_, i) => `<i class="${i < list.length ? 'on' : ''}"></i>`).join('');
      return `<div class="sq-team ${t}"><h3><em class="sq-emb">${t === 'A' ? '🛡️' : '⚔️'}</em><span>${TEAM[t]}</span><small>${toBn(list.length)}/${toBn(pub.size)}</small></h3><div class="sq-dots">${dots}</div>
        ${list.map((u, k) => { const x = pub.players[u]; return `<div class="sq-slot ${x.ready ? 'ready' : ''} ${u === uid ? 'me' : ''}"><span class="sq-no">${toBn(k + 1)}</span><i${chAttr(x.ch)}>${av(x.name)}</i><span class="grow"><b>${esc(x.name)}${u === uid ? ' <em class="sq-you">YOU</em>' : ''}</b><small>${u === pub.host ? '👑 রুমের মালিক' : x.ready ? '✅ রেডি' : '⏳ অপেক্ষা'}</small></span><span class="sq-st">${u === pub.host ? 'HOST' : x.ready ? 'READY' : 'WAITING'}</span>${host && u !== uid ? `<button type="button" class="sq-kick" data-kick="${esc(u)}" aria-label="বের করো">✕</button>` : ''}</div>`; }).join('')}
        ${Array.from({ length: Math.max(0, pub.size - list.length) }, (_, k) => `<div class="sq-slot empty"><span class="sq-no">${toBn(list.length + k + 1)}</span><i>+</i><span class="grow"><b>OPEN SLOT</b><small>খালি</small></span></div>`).join('')}
        ${p.team !== t && list.length < pub.size ? `<button type="button" class="sq-btn line" data-team="${t}">এই দলে যাও</button>` : ''}</div>`;
    };
    const ready = ids.every((u) => pub.players[u].ready) && team('A').length && team('B').length && pub.key;
    const link = `${location.origin}${location.pathname}#/battle/squad/c${pub.code}`;
    const chip = (name, list, cur, unit) => `<div class="sq-chips" data-set="${name}">${list.map((n) => `<button type="button" data-v="${n}" class="${n === cur ? 'on' : ''}" ${host ? '' : 'disabled'}>${toBn(n)}${unit}</button>`).join('')}</div>`;
    root.innerHTML = `<div class="sq-room">
      <header class="sq-head"><span class="sq-tag">🎮 কাস্টম রুম</span>
        <div class="sq-code"><small>রুম কোড</small><b>${toBn(pub.code)}</b></div>
        <div class="sq-meta"><span>${toBn(pub.nq)}টি প্রশ্ন</span><span>${toBn(pub.min)} মিনিট</span><span><b>${toBn(pub.size)}v${toBn(pub.size)}</b></span>${pub.key ? `<span class="sq-meta-ch">${esc(pub.title)}</span>` : ''}</div><div class="sq-code-b"><button type="button" class="sq-btn line" id="sqCopy">${ic('copy')} কোড কপি</button><button type="button" class="sq-btn line" id="sqShare">${ic('send')} লিংক পাঠাও</button><button type="button" class="sq-btn line" id="sqFriends">🤝 বন্ধুদের ডাকো</button></div><button type="button" class="sq-x" id="sqLeave">বেরিয়ে যাও</button></header>
      <div class="sq-arena">${slot('A')}<div class="sq-mid"><div class="sq-vs"><b>VS</b></div>
        <div class="sq-pool"><small>PRIZE POOL</small><b>💎 ${toBn(pub.nq * ids.length)}</b></div>
      <section class="gz-panel sq-set"><h3>সেটিং ${host ? '' : '<small>(রুমের মালিক ঠিক করবে)</small>'}</h3>
        <button type="button" class="gz-pick ${pub.key ? '' : 'need'}" id="sqCh" ${host ? '' : 'disabled'}><span class="gz-pick-ic">${ic('book')}</span><span class="grow"><small>অধ্যায়</small><b>${pub.key ? esc(pub.title) : 'অধ্যায় বেছে নাও'}</b></span>${host ? '<em>বদলাও</em>' : ''}</button>
        <label class="sq-lab">প্রশ্নের সংখ্যা</label>${chip('nq', SIZES, pub.nq, 'টি')}
        <label class="sq-lab">সময়</label>${chip('min', MINUTES, pub.min, ' মিনিট')}
        <label class="sq-lab">প্রতি দলে সর্বোচ্চ</label>${chip('size', [1, 2, 3, 4, 5], pub.size, ' জন')}
        <p class="sq-stake">🎁 কারো জেম কাটবে না · পুরস্কারের ${toBn(pub.nq * ids.length)}টি জেম দেবে Orbit</p></section></div>${slot('B')}</div>
      <ul class="sq-check"><li class="${pub.key ? 'ok' : ''}">অধ্যায় বাছা</li><li class="${team('A').length && team('B').length ? 'ok' : ''}">দুই দলেই খেলোয়াড়</li><li class="${ids.every((u) => pub.players[u].ready) ? 'ok' : ''}">সবাই রেডি</li></ul>
      <div class="sq-go">${host ? `<button type="button" class="sq-btn hot big" id="sqStart" ${ready ? '' : 'disabled'}>🔥 START MATCH</button><small>${ready ? 'সবাই রেডি!' : !pub.key ? 'আগে অধ্যায় বেছে নাও' : !team('A').length || !team('B').length ? 'দুই দলেই কমপক্ষে একজন লাগবে' : 'সবাই রেডি হলে শুরু করা যাবে'}</small>` : `<button type="button" class="sq-btn ${p.ready ? 'line' : 'hot'} big" id="sqReady">${p.ready ? 'CANCEL READY' : '✅ READY'}</button>`}</div>
      ${feedHtml()}</div>`;
    fillPics(ctx.S, root);
    $('#sqLeave').onclick = async () => { await act({ do: 'roomLeave' }); stop(); ctx.go('#/battle/squad'); };
    $('#sqCopy').onclick = () => { navigator.clipboard.writeText(pub.code); toast('কোড কপি হয়েছে', 'ok'); };
    $('#sqFriends').onclick = () => callFriends(ctx, pub.code, Object.keys(pub.players));
    $('#sqShare').onclick = async () => {
      const text = `চলো Orbit Academy-তে স্কোয়াড রুমে খেলি! রুম কোড ${pub.code}`;
      try { if (navigator.share) await navigator.share({ title: 'স্কোয়াড রুম', text, url: link }); else { await navigator.clipboard.writeText(`${text}\n${link}`); toast('লিংক কপি হয়েছে', 'ok'); } } catch (e) { /* closed */ }
    };
    $$('[data-team]').forEach((x) => { x.onclick = () => act({ do: 'roomTeam', team: x.dataset.team }); });
    $$('[data-kick]').forEach((x) => { x.onclick = () => act({ do: 'roomKick', who: x.dataset.kick }); });
    if ($('#sqReady')) $('#sqReady').onclick = () => act({ do: 'roomReady' });
    if (host) {
      $$('[data-set] [data-v]').forEach((x) => { x.onclick = () => act({ do: 'roomSet', [x.closest('[data-set]').dataset.set]: Number(x.dataset.v) }); });
      $('#sqCh').onclick = () => pickChapter(ctx.chapters.map((c) => ({ ...c, locked: !ctx.access(c.key) })), pub.key, async (c) => {
        if (!ctx.access(c.key) && !(await ctx.unlock(c.key))) return;
        act({ do: 'roomSet', key: c.key, title: `${c.subject} — ${c.name}` });
      });
      $('#sqStart').onclick = async () => {
        if (busy) return;
        busy = true;
        $('#sqStart').disabled = true;
        await ctx.flush();
        await act({ do: 'roomStart' });
        busy = false;
      };
    }
  }

  function feedHtml() {
    const f = pub.feed || [];
    return f.length ? `<section class="gz-panel sq-feed"><h3>লাইভ</h3>${f.slice(0, 8).map((x) => `<p>${esc(x.t)}</p>`).join('')}</section>` : '';
  }
  // sounds for news in the feed
  const news = () => { const top = (pub.feed || [])[0]; const k = top ? `${top.at}|${top.t}` : ''; if (k && k !== lastFeed) { if (lastFeed && shown === 'play') sound(/🏁|🏆/.test(top.t) ? 'win' : 'right'); lastFeed = k; } };

  function countdown() {
    if (shown === 'count') return;
    shown = 'count';
    clearInterval(tick);
    const draw = () => {
      const left = pub.startAt - Date.now();
      if (left <= 0) { clearInterval(tick); shown = ''; act({ do: 'roomNext' }); return; }
      root.innerHTML = `<div class="sq-count"><small>${esc(pub.title)}</small><b>${toBn(Math.ceil(left / 1000))}</b><p>${TEAM[me().team]} — তৈরি হও!</p></div>`;
    };
    draw();
    tick = setInterval(draw, 250);
  }

  // ---- playing ----
  function bars() {
    const t = (k) => { const x = pub.prog[k]; return `<div class="sq-bar ${k} ${me().team === k ? 'mine' : ''}"><span><b>${TEAM[k]}</b><em>${toBn(x.ok)} ঠিক · ${toBn(x.done)}/${toBn(pub.nq)}</em></span><i><u style="width:${(x.done / pub.nq) * 100}%"></u><s style="width:${(x.ok / pub.nq) * 100}%"></s></i></div>`; };
    return `${t('A')}${t('B')}`;
  }
  function play() {
    news();
    const q = mineQ;
    const key = q ? `q${q.i}` : `w${teamLeft}`;
    // only the top part changes while a question stays on screen
    if (shown === key && $('#sqBars')) {
      $('#sqBars').innerHTML = bars();
      if ($('#sqFeed')) $('#sqFeed').innerHTML = (pub.feed || []).slice(0, 3).map((x) => `<p>${esc(x.t)}</p>`).join('');
      return;
    }
    shown = key;
    clearInterval(tick);
    const mates = Object.values(pub.players).filter((x) => x.team === me().team && !x.out).map((x) => `<span class="sq-mate"${chAttr(x.ch)}>${av(x.name)}<em>${toBn(x.ok)}</em></span>`).join('');
    root.innerHTML = `<div class="sq-play">
      <div class="sq-top"><b id="sqClock">${clock(pub.endAt - Date.now())}</b><span class="sq-mates">${mates}</span><button type="button" class="sq-x" id="sqQuit">ছেড়ে দাও</button></div>
      <div id="sqBars">${bars()}</div>
      <div class="sq-ticker" id="sqFeed">${(pub.feed || []).slice(0, 3).map((x) => `<p>${esc(x.t)}</p>`).join('')}</div>
      ${q ? `<div class="sq-q"><div class="sq-q-h"><b>প্রশ্ন ${toBn(q.n)}</b>${q.rival === 'ok' ? '<span class="sq-rival ok">⚠️ অন্য দল এটা পেরেছে — না পারলে পুরো জেম ওদের</span>' : q.rival === 'bad' ? '<span class="sq-rival bad">🎯 অন্য দল পারেনি — ঠিক করলে পুরো জেম তোমার</span>' : ''}<span class="grow"></span><em id="sqHold"></em></div>
        <div id="sqQ">${questionHtml(q)}</div>
        <div class="sq-q-b">${hints ? `<button type="button" class="sq-btn line" id="sqHint" ${(q.cut || []).length >= 2 ? 'disabled' : ''}>💡 হিন্ট (${toBn(hints)})</button>` : ''}<button type="button" class="sq-btn line" id="sqSkip">⏭ স্কিপ — দলের কেউ ধরবে</button></div><div class="sq-flash" id="sqFlash" aria-live="polite"></div></div>`
    : `<div class="sq-wait"><b>${teamLeft ? '⏳' : '🏁'}</b><p>${teamLeft ? `দলের বাকি ${toBn(teamLeft)}টি প্রশ্ন এখন সতীর্থদের হাতে। কেউ স্কিপ করলে তোমার কাছে আসবে।` : 'তোমার দল সব প্রশ্ন শেষ করেছে! অন্য দল শেষ করলে বা ঘড়ি শেষ হলে ফল আসবে।'}</p></div>`}</div>`;
    window.scrollTo(0, 0);
    fillPics(ctx.S, root);
    if (q) (q.cut || []).forEach((n) => { const o = $(`#sqQ .opt[data-opt="${n}"]`); if (o) { o.disabled = true; o.classList.add('bt-hidden'); } });
    if ($('#sqHint')) $('#sqHint').onclick = async () => { $('#sqHint').disabled = true; const v2 = await act({ do: 'roomHint', i: q.i }); if (v2) { shown = ''; paint(); } };
    $('#sqQuit').onclick = async () => { if (!window.confirm('খেলা ছেড়ে দেবে? দেওয়া জেম ফেরত আসবে না।')) return; await act({ do: 'roomLeave' }); stop(); ctx.go('#/battle/squad'); };
    const holdEnd = q ? Date.now() + q.left : 0;
    tick = setInterval(() => {
      if (!here() || !$('#sqClock')) { clearInterval(tick); if (window.__sqAway) window.__sqAway.stop(); return; }
      const left = pub.endAt - Date.now();
      $('#sqClock').textContent = clock(left);
      $('#sqClock').classList.toggle('low', left < 30000);
      if ($('#sqHold')) $('#sqHold').textContent = `⏱ ${toBn(Math.max(0, Math.ceil((holdEnd - Date.now()) / 1000)))}`;
      if (left <= 0) { clearInterval(tick); act({ do: 'roomPoll' }); }
      else if (q && holdEnd - Date.now() <= 0) { clearInterval(tick); act({ do: 'roomNext' }); }
    }, 250);
    // no question in hand: ask again now and then (a teammate's skip may have freed one)
    if (!q) { const t2 = setInterval(() => { if (!here() || shown !== key) { clearInterval(t2); return; } act({ do: 'roomNext' }); }, 4000); }
    if (!q) return;
    let sent = false;
    // leaving the room's screen gives the question in hand back (skipped), so a look-up gains nothing
    const w = watchAway({ root, onAway: async () => { w.stop(); if (sent) return; sent = true; await act({ do: 'roomSkip', i: q.i }); } });
    $$('#sqQ .opt').forEach((x) => { x.onclick = async () => {
      if (sent) return;
      sent = true;
      w.stop();
      const pick = Number(x.dataset.opt);
      $$('#sqQ .opt').forEach((y) => { y.disabled = true; });
      x.classList.add('picked');
      try {
        const v = await call(ctx, { do: 'roomAnswer', id, i: q.i, pick });
        const ok = v.last && v.last.ok;
        if (v.last) { $$('#sqQ .opt').forEach((y) => { if (Number(y.dataset.opt) === v.last.right) y.classList.add('right'); }); if (!ok) x.classList.add('wrong'); }
        $('#sqFlash').innerHTML = ok ? '<b class="ok-text">✓ ঠিক!</b>' : v.last && v.last.shield ? '<b class="ok-text">🛡️ শিল্ড! ভুলটা মাফ — প্রশ্ন দলে ফিরে গেল</b>' : '<b class="bad-text">✗ ভুল</b>';
        sound(ok ? 'right' : 'wrong');
        await sleep(ok ? 700 : 1300);
        got(v); shown = ''; paint();
      } catch (e) { toast(e.message, 'bad'); sent = false; $$('#sqQ .opt').forEach((y) => { y.disabled = false; }); }
    }; });
    window.__sqAway = w;
    $('#sqSkip').onclick = async () => { if (sent) return; sent = true; w.stop(); await act({ do: 'roomSkip', i: q.i }); };
  }

  // ---- the end: booyah, gems and the full report ----
  function end() {
    if (shown === `end${pub.paid}`) return;
    shown = `end${pub.paid}`;
    clearInterval(tick);
    const r = pub.result;
    if (!r) { root.innerHTML = '<div class="spinner"></div>'; act({ do: 'roomPoll' }); return; }
    if (!review) act({ do: 'roomPoll' });
    const p = me();
    const won = r.winner === p.team;
    const gain = r.gain[uid] || 0;
    const net = gain - r.stake;
    const name = (u) => esc((pub.players[u] || {}).name || '—');
    const side = (x) => (x ? `<span class="${x.ok ? 'ok' : 'bad'}">${x.ok ? '✓' : '✗'} ${name(x.by)}</span>` : '<span class="none">—</span>');
    const people = Object.entries(pub.players).sort(([a], [b]) => (r.gain[b] || 0) - (r.gain[a] || 0));
    root.innerHTML = `<div class="sq-end ${r.winner === 'draw' ? 'd' : won ? 'w' : 'l'}">
      <section class="sq-boo"><small>${esc(pub.title)}</small><h1>${r.winner === 'draw' ? '🤝 ড্র!' : won ? '🏆 বুইয়াহ!' : '🔥 পরের বার!'}</h1>
        <p>${r.winner === 'draw' ? 'দুই দল সমান' : `${TEAM[r.winner]} জিতেছে`}</p>
        <div class="sq-score"><span class="A"><b>${toBn(r.ok.A)}</b>${TEAM.A}</span><em>ঠিক উত্তর</em><span class="B"><b>${toBn(r.ok.B)}</b>${TEAM.B}</span></div>
        <div class="sq-mine"><b>💎 ${gain ? `+${toBn(gain)}` : '০'}</b><small>${r.stake ? `দিয়েছিলে ${toBn(r.stake)} · ${net >= 0 ? `লাভ ${toBn(net)}` : `ক্ষতি ${toBn(-net)}`}` : 'Orbit-এর পুরস্কার — কোনো জেম কাটেনি'}${pub.paid ? '' : ' · জেম যোগ হচ্ছে…'}</small></div>
        ${r.mvp ? `<p class="sq-mvp">⭐ MVP: <b>${name(r.mvp)}</b> · 💎 ${toBn(r.gain[r.mvp] || 0)}</p>` : ''}</section>
      <section class="gz-panel"><h3>খেলোয়াড়দের হিসাব</h3><div class="sr-scroll"><table class="tbl sq-tbl"><thead><tr><th>নাম</th><th>দল</th><th>ঠিক</th><th>উত্তর</th><th>জেম</th></tr></thead><tbody>
        ${people.map(([u, x]) => `<tr class="${u === uid ? 'me' : ''}"><td>${esc(x.name)}${x.out ? ' <small>(ছেড়ে গেছে)</small>' : ''}</td><td><span class="sq-dot ${x.team}"></span>${TEAM[x.team]}</td><td>${toBn(x.ok)}</td><td>${toBn(x.n)}</td><td>💎 ${toBn(r.gain[u] || 0)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="gz-panel"><h3>প্রতিটা প্রশ্নের রিপোর্ট</h3><p class="small muted">কোন দল পেরেছে, কে উত্তর দিয়েছে, জেম কে পেয়েছে।</p><div class="sr-scroll"><table class="tbl sq-tbl sq-rep"><thead><tr><th>#</th><th>প্রশ্ন</th><th>${TEAM.A}</th><th>${TEAM.B}</th><th>জেম</th></tr></thead><tbody>
        ${r.q.map((x, i) => { const give = Object.entries(x.give || {}); const back = give.length === Object.keys(pub.players).length && give.every(([, n]) => n === 1); return `<tr><td>${toBn(i + 1)}</td><td class="sq-stem">${esc(x.stem)}<small>উত্তর: ${esc(x.right)}</small></td><td>${side(x.A)}</td><td>${side(x.B)}</td><td>${back ? '<small>সবাই ফেরত</small>' : give.map(([u, n]) => `${name(u)} +${toBn(n)}`).join('<br>')}</td></tr>`; }).join('')}</tbody></table></div></section>
      ${review ? `<details class="gz-panel"><summary>প্রশ্ন ও ব্যাখ্যা দেখো</summary>${review.map((q, i) => questionHtml(q, { number: i + 1, reveal: true, showExpl: true })).join('')}</details>` : ''}
      <div class="sq-again"><button type="button" class="sq-btn hot big" id="sqAgain">🔁 নতুন রুম</button><a class="btn ghost block" href="#/battle/squad">স্কোয়াড রুম</a></div></div>`;
    window.scrollTo(0, 0);
    if (won) sound('win');
    $('#sqAgain').onclick = async () => { stop(); try { const v = await call(ctx, { do: 'roomNew' }); ctx.go(`#/battle/squad/${v.id}`); } catch (e) { toast(e.message, 'bad'); } };
  }

  paint();
}


// call friends into this room: a list from below, one tap a friend (they get a notification with the room's link)
async function callFriends(ctx, code, inRoom) {
  let v;
  try { v = await ctx.S.battle({ do: 'frHome' }); } catch (e) { toast(e.message, 'bad'); return; }
  const list = v.friends.filter((x) => !inRoom.includes(x.uid));
  const back = document.createElement('div');
  back.className = 'fr-sheet-back';
  back.innerHTML = `<div class="fr-sheet" role="dialog" aria-modal="true"><span class="fr-grab"></span><div class="fr-sh-top"><b>কাকে রুমে ডাকবে?</b><small>বন্ধুর ফোনে নোটিফিকেশন যাবে, চাপলেই রুমে ঢুকবে</small></div>
    ${list.length ? `<div class="fr-list">${list.map((x) => `<div class="fr-card"><i class="fr-av">${esc(String(x.name).slice(0, 1))}</i><span class="grow"><b>${esc(x.name)}</b><small>${esc(x.col || '')}</small></span><button type="button" class="fr-btn sm" data-call="${esc(x.uid)}">ডাকো</button></div>`).join('')}</div>`
    : '<div class="fr-empty sm"><p class="muted">ডাকার মতো বন্ধু নেই।</p><a class="fr-btn" href="#/battle/friends">বন্ধু খোঁজো</a></div>'}</div>`;
  document.body.appendChild(back);
  requestAnimationFrame(() => back.classList.add('on'));
  const close = () => { back.classList.remove('on'); setTimeout(() => back.remove(), 220); };
  back.onclick = (e) => { if (e.target === back) close(); };
  addEventListener('hashchange', close, { once: true });
  back.querySelectorAll('[data-call]').forEach((b) => { b.onclick = async () => {
    b.disabled = true;
    try { await ctx.S.battle({ do: 'frRoom', to: b.dataset.call, code }); b.textContent = 'ডাকা হয়েছে ✓'; } catch (e) { toast(e.message, 'bad'); b.disabled = false; }
  }; });
}
