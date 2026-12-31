// FRIENDS (#/battle/friends): the friends' league (this week / this month), the friends with the score
// between two, requests, and finding classmates (search by name or the exact mobile number, suggestions
// from the same college, the same district, friends in common and opponents played). A friend's card opens
// a sheet from below: the score, a 1v1 challenge, a nudge, unfriend or block. Server: functions/friends.js.
// A friend link (#/battle/friends?f=CODE) makes two students friends at once.
import { $, $$, esc, toBn, toast, ic, confirmBox } from './ui.js';
import { chAttr, fillPics } from './chars.js';
import { shareSheet } from './challenge.js';
import { DISTRICTS } from './districts.js';

const POKES = ['চলো আজ একসাথে পড়ি! 📚', 'আজকের মিশন শেষ করেছ? আমি করেছি 😎', 'লিগে তোমাকে টপকে যাচ্ছি কিন্তু! 🏃', 'একটা ব্যাটল হয়ে যাক? ⚔️'];
const WHY = { met: '⚔️ একসাথে খেলেছ', col: '🏫 তোমার কলেজ/স্কুল', dist: '📍 তোমার জেলা', mutual: '🤝 কমন বন্ধু' };
const first = (n) => String(n || '').trim().split(/\s+/)[0] || 'বন্ধু';
const av = (x, cls = '') => `<i class="fr-av ${cls} ${x.frame ? `gz-ring-on ${esc(x.frame)}` : ''}"${chAttr(x.ch)}>${esc(String(x.name || '?').trim().slice(0, 1))}</i>`;
const where = (x) => esc([x.col, x.dist].filter(Boolean).join(' · '));
const h2hText = (h) => (h && h.w + h.l + h.d ? `H2H ${toBn(h.w)} – ${toBn(h.l)}${h.d ? ` · ড্র ${toBn(h.d)}` : ''}` : '');
// a line with a name in it, in the site's language (the dictionary cannot hold every name)
const en = () => localStorage.getItem('orbit-lang') === 'en';
const tr = (bn, enText) => (en() ? enText : bn);

export async function friendsPage(root, ctx, here, { duel }) {
  let v = null;
  let tab = 'league';
  let span = 'wk';
  let found = null; // the last search's result
  let q = '';
  const call = async (d) => { try { return await ctx.S.battle(d); } catch (e) { toast(e.message, 'bad'); return null; } };
  const load = async () => { const r = await call({ do: 'frHome' }); if (r) v = r; return !!r; };

  // a friend link opened (here, or before signing up): friends at once
  const code = (location.hash.match(/[?&]f=([A-Za-z0-9]{4,10})/) || [])[1] || localStorage.getItem('orbit_frcode');
  if (code) {
    localStorage.removeItem('orbit_frcode');
    history.replaceState(null, '', `${location.pathname}${location.search}#/battle/friends`);
    const r = await call({ do: 'frLink', code });
    if (r && r.done === 'new') toast(tr(`🤝 এখন তুমি আর ${first(r.name)} বন্ধু!`, `🤝 You and ${first(r.name)} are friends now!`), 'ok');
    else if (r && r.done === 'friends') toast(tr(`${first(r.name)} আগে থেকেই তোমার বন্ধু`, `${first(r.name)} is already your friend`));
  }

  root.innerHTML = '<div class="fr-page"><div class="card center"><div class="spinner"></div></div></div>';
  if (!(await load()) || !here()) return;

  const boardRows = () => {
    const all = [{ ...v.me, me: true }, ...v.friends].map((x) => ({ ...x, n: span === 'wk' ? x.wk : x.mo }));
    return all.sort((a, b) => b.n - a.n || String(a.name).localeCompare(String(b.name)));
  };
  const myPlace = () => boardRows().findIndex((x) => x.me) + 1;

  const leagueHtml = () => {
    const rows = boardRows();
    if (!v.friends.length) return emptyFriends();
    const step = (x, n) => (x ? `<div class="gz-step p${n} ${x.me ? 'me' : ''}" ${x.me ? '' : `data-open="${esc(x.uid)}"`}>${av(x)}<b>${esc(x.me ? 'YOU' : first(x.name))}</b><small>${toBn(x.n)} RP</small><span>${toBn(n)}</span></div>` : '<div></div>');
    return `${v.champ ? `<div class="fr-champ">👑 <span class="grow">LAST WEEK MVP: <b>${esc(v.champ.me ? 'তুমি!' : v.champ.name)}</b></span><em>${toBn(v.champ.n)} RP</em></div>` : ''}
      <div class="fr-seg" role="tablist"><button type="button" data-span="wk" class="${span === 'wk' ? 'on' : ''}">WEEKLY</button><button type="button" data-span="mo" class="${span === 'mo' ? 'on' : ''}">MONTHLY</button></div>
      <div class="gz-podium fr-podium">${step(rows[1], 2)}${step(rows[0], 1)}${step(rows[2], 3)}</div>
      <div class="fr-rows">${rows.map((x, i) => `<div class="lg-row ${x.me ? 'me' : ''}" ${x.me ? '' : `data-open="${esc(x.uid)}"`}><em>${i < 3 ? ['🥇', '🥈', '🥉'][i] : toBn(i + 1)}</em>${av(x, 'sm')}
        <span class="grow"><b>${esc(x.me ? first(x.name) : x.name)}${x.me ? ' <small class="lg-you">YOU</small>' : ''}</b><small>${x.me ? (span === 'wk' ? 'শনিবার থেকে নতুন সপ্তাহ' : 'মাসের ১ তারিখে নতুন শুরু') : h2hText(x.h2h) || where(x)}</small></span>
        <strong>${toBn(x.n)}</strong>${x.me ? '' : `<button type="button" class="fr-mini" data-duel="${esc(x.uid)}" aria-label="চ্যালেঞ্জ করো">⚔️</button>`}</div>`).join('')}</div>
      <p class="small center muted">সব খেলার RP: প্রতিটা সঠিক উত্তর +২, জয় +১০। বন্ধুকে টপকাতে খেলতে থাকো!</p>`;
  };

  const emptyFriends = () => `<div class="fr-empty"><div class="fr-empty-art">🤝</div><h3>এখনো কোনো বন্ধু নেই</h3>
    <p class="muted">ক্লাসের বন্ধুদের খুঁজে নাও, বা তোমার লিংক পাঠাও। লিংক খুললেই সে তোমার বন্ধু হয়ে যাবে।</p>
    <div class="fr-cta"><button type="button" class="fr-btn" data-tabgo="find">${ic('search')} বন্ধু খোঁজো</button><button type="button" class="fr-btn line" id="frInvite2">${ic('send')} INVITE লিংক</button></div></div>`;

  const friendsHtml = () => (v.friends.length ? `<div class="fr-list">${v.friends.slice().sort((a, b) => b.wk - a.wk).map((x) => `<div class="fr-card" data-open="${esc(x.uid)}">${av(x)}
      <span class="grow"><b>${esc(x.name)}</b><small>${where(x) || '&nbsp;'}</small>${h2hText(x.h2h) ? `<em class="fr-h2h">${h2hText(x.h2h)}</em>` : ''}</span>
      <span class="fr-acts"><button type="button" class="fr-mini" data-duel="${esc(x.uid)}" aria-label="চ্যালেঞ্জ">⚔️</button><button type="button" class="fr-mini" data-poke="${esc(x.uid)}" ${x.poked ? 'disabled' : ''} aria-label="NUDGE">👋</button></span></div>`).join('')}</div>` : emptyFriends());

  const requestsHtml = () => `${v.inn.length ? `<h4 class="fr-h">তোমার কাছে এসেছে</h4><div class="fr-list">${v.inn.map((x) => `<div class="fr-card">${av(x)}<span class="grow"><b>${esc(x.name)}</b><small>${where(x) || 'বন্ধু হতে চায়'}</small></span>
      <span class="fr-acts"><button type="button" class="fr-btn sm" data-yes="${esc(x.uid)}">Accept</button><button type="button" class="fr-btn sm line" data-no="${esc(x.uid)}">না</button></span></div>`).join('')}</div>` : '<div class="fr-empty sm"><p class="muted">নতুন কোনো অনুরোধ নেই।</p></div>'}
    ${v.out.length ? `<h4 class="fr-h">তুমি পাঠিয়েছ</h4><div class="fr-list">${v.out.map((x) => `<div class="fr-card">${av(x)}<span class="grow"><b>${esc(x.name)}</b><small>উত্তরের অপেক্ষায়</small></span><button type="button" class="fr-btn sm line" data-cancel="${esc(x.uid)}">বাতিল</button></div>`).join('')}</div>` : ''}
    ${v.blocked.length ? `<details class="fr-blocked"><summary>BLOCKED (${toBn(v.blocked.length)})</summary>${v.blocked.map((x) => `<div class="fr-card">${av(x)}<span class="grow"><b>${esc(x.name)}</b></span><button type="button" class="fr-btn sm line" data-unblock="${esc(x.uid)}">Unblock</button></div>`).join('')}</details>` : ''}`;

  const personRow = (x) => {
    const st = x.state || '';
    const btn = st === 'friend' ? '<span class="fr-tag ok">বন্ধু ✓</span>' : st === 'sent' ? '<span class="fr-tag">পাঠানো হয়েছে</span>' : st === 'asked' ? `<button type="button" class="fr-btn sm" data-yes="${esc(x.uid)}">Accept</button>` : `<button type="button" class="fr-btn sm" data-ask="${esc(x.uid)}">${ic('plus')} Add Friend</button>`;
    const badge = x.why ? `<em class="fr-why ${esc(x.why)}">${x.why === 'mutual' && x.mutual ? `🤝 ${toBn(x.mutual)} জন কমন বন্ধু` : WHY[x.why]}</em>` : '';
    return `<div class="fr-card">${av(x)}<span class="grow"><b>${esc(x.name)}</b><small>${where(x) || '&nbsp;'}</small>${badge}</span>${btn}</div>`;
  };
  const findHtml = () => `<form class="fr-search" id="frFind"><span>${ic('search')}</span><input id="frQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="নাম বা মোবাইল নম্বর লেখো" value="${esc(q)}"><button type="submit" class="fr-btn sm">খোঁজো</button></form>
    ${found ? `<h4 class="fr-h">${found.byPhone ? 'এই নম্বরের ছাত্র' : 'খোঁজার ফল'}</h4>${found.list.length ? `<div class="fr-list">${found.list.map(personRow).join('')}</div>` : `<div class="fr-empty sm"><p class="muted">${found.byPhone ? 'এই নম্বরে কাউকে পাওয়া যায়নি, বা সে নম্বর দিয়ে খোঁজা বন্ধ রেখেছে।' : 'এই নামে কাউকে পাওয়া যায়নি। পুরো নামের প্রথম অংশ লিখে দেখো।'}</p></div>`}` : ''}
    ${!v.me.col || !v.me.dist ? `<section class="fr-ask"><b>🏫 তোমার কলেজ/স্কুল আর জেলা দাও</b><p class="small muted">দিলে ক্লাসমেট আর আশেপাশের ছাত্ররা সাজেশনে আসবে।</p>
      <div class="fr-form"><select id="frDist"><option value="">জেলা বেছে নাও</option>${DISTRICTS.map((d) => `<option ${v.me.dist === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select><input id="frCol" maxlength="60" placeholder="কলেজ/স্কুলের পুরো নাম" value="${esc(v.me.col || '')}"><button type="button" class="fr-btn sm" id="frSaveP">সেভ</button></div></section>` : ''}
    <h4 class="fr-h">তোমার জন্য সাজেশন</h4>${v.suggest.length ? `<div class="fr-list">${v.suggest.map(personRow).join('')}</div>` : '<div class="fr-empty sm"><p class="muted">এখনো সাজেশন নেই। বন্ধুদের লিংক পাঠাও, তারা যোগ দিলেই এখানে আসবে।</p></div>'}
    <label class="fr-priv"><input type="checkbox" id="frPh" ${v.me.noPhone ? '' : 'checked'}><span>আমার মোবাইল নম্বর দিয়ে কেউ খুঁজলে আমাকে দেখাবে <small>(নম্বর কেউ দেখতে পায় না, শুধু নাম আর কলেজ)</small></span></label>`;

  const draw = () => {
    if (!here()) return;
    const me = v.me;
    const place = myPlace();
    root.innerHTML = `<div class="fr-page">
      <section class="fr-hero"><small>FRIENDS</small>
        <div class="fr-me">${av(me, 'lg')}<span class="grow"><b>${esc(me.name)}</b><small>${where(me) || 'কলেজ আর জেলা দিলে ক্লাসমেট খুঁজে পাবে'}</small></span></div>
        <div class="fr-stats"><span><b>${toBn(v.friends.length)}</b>বন্ধু</span><span><b>${toBn(me.wk)}</b>WEEKLY RP</span><span><b>${v.friends.length ? `#${toBn(place)}` : '—'}</b>FRIENDS RANK</span></div>
        <button type="button" class="fr-btn block" id="frInvite">${ic('send')} INVITE লিংক পাঠাও</button></section>
      <nav class="fr-tabs" role="tablist">
        <button type="button" data-tab="league" class="${tab === 'league' ? 'on' : ''}">🏆 LEAGUE</button>
        <button type="button" data-tab="friends" class="${tab === 'friends' ? 'on' : ''}">বন্ধুরা${v.friends.length ? ` <i>${toBn(v.friends.length)}</i>` : ''}</button>
        <button type="button" data-tab="req" class="${tab === 'req' ? 'on' : ''}">অনুরোধ${v.inn.length ? ` <i class="hot">${toBn(v.inn.length)}</i>` : ''}</button>
        <button type="button" data-tab="find" class="${tab === 'find' ? 'on' : ''}">${ic('search')} খোঁজো</button></nav>
      <section class="fr-body">${tab === 'league' ? leagueHtml() : tab === 'friends' ? friendsHtml() : tab === 'req' ? requestsHtml() : findHtml()}</section>
      <a class="btn ghost block" href="#/battle">← গেম জোন</a></div>`;
    fillPics(ctx.S, root);
    wire();
  };

  const busy = async (b, fn) => { if (b) b.disabled = true; try { await fn(); } finally { if (b && b.isConnected) b.disabled = false; } };
  const again = async (msg) => { if (msg) toast(msg, 'ok'); if (await load()) draw(); };
  const friendOf = (uid) => v.friends.find((x) => x.uid === uid);

  const invite = async (btn) => {
    const r = await call({ do: 'frCode' });
    if (!r) return;
    const url = `${location.origin}${location.pathname}#/battle/friends?f=${r.code}`;
    shareSheet(btn, { url, text: tr('Orbit Academy-তে আমার বন্ধু হও! একসাথে MCQ খেলব, লিগে দেখা হবে ⚔️', 'Be my friend on Orbit Academy! We will play MCQs together, see you in the league ⚔️') });
  };

  function wire() {
    $$('[data-tab]', root).forEach((b) => { b.onclick = () => { tab = b.dataset.tab; draw(); }; });
    $$('[data-tabgo]', root).forEach((b) => { b.onclick = () => { tab = b.dataset.tabgo; draw(); }; });
    $$('[data-span]', root).forEach((b) => { b.onclick = () => { span = b.dataset.span; draw(); }; });
    $('#frInvite', root).onclick = (e) => invite(e.currentTarget);
    if ($('#frInvite2', root)) $('#frInvite2', root).onclick = (e) => invite(e.currentTarget);
    $$('[data-open]', root).forEach((el) => { el.onclick = (e) => { if (e.target.closest('button')) return; const f = friendOf(el.dataset.open); if (f) sheet(f); }; });
    $$('[data-duel]', root).forEach((b) => { b.onclick = () => { const f = friendOf(b.dataset.duel); if (f) duel(f); }; });
    $$('[data-poke]', root).forEach((b) => { b.onclick = () => { const f = friendOf(b.dataset.poke); if (f) pokeSheet(f); }; });
    $$('[data-ask]', root).forEach((b) => { b.onclick = () => busy(b, async () => {
      const r = await call({ do: 'frAsk', to: b.dataset.ask });
      if (!r) return;
      if (found) found.list = found.list.map((x) => (x.uid === b.dataset.ask ? { ...x, state: r.done === 'accept' ? 'friend' : 'sent' } : x));
      await again(r.done === 'accept' ? '🤝 এখন তোমরা বন্ধু!' : '👋 অনুরোধ পাঠানো হয়েছে');
    }); });
    $$('[data-yes]', root).forEach((b) => { b.onclick = () => busy(b, async () => { if (await call({ do: 'frYes', from: b.dataset.yes })) await again('🤝 নতুন বন্ধু যোগ হলো!'); }); });
    $$('[data-no]', root).forEach((b) => { b.onclick = () => busy(b, async () => { if (await call({ do: 'frNo', from: b.dataset.no })) await again(); }); });
    $$('[data-cancel]', root).forEach((b) => { b.onclick = () => busy(b, async () => { if (await call({ do: 'frDrop', uid: b.dataset.cancel })) await again('অনুরোধ বাতিল হলো'); }); });
    $$('[data-unblock]', root).forEach((b) => { b.onclick = () => busy(b, async () => { if (await call({ do: 'frBlock', uid: b.dataset.unblock, on: false })) await again('আনব্লক হলো'); }); });
    const form = $('#frFind', root);
    if (form) form.onsubmit = (e) => { e.preventDefault(); const b = form.querySelector('button'); busy(b, async () => {
      q = $('#frQ', root).value.trim();
      if (!q) return;
      const r = await call({ do: 'frSearch', q });
      if (r) { found = r; draw(); }
    }); };
    if ($('#frPh', root)) $('#frPh', root).onchange = async (e) => { if (await call({ do: 'frPrivacy', noPhone: !e.target.checked })) { v.me.noPhone = !e.target.checked; toast(e.target.checked ? 'নম্বর দিয়ে খোঁজা চালু' : 'নম্বর দিয়ে খোঁজা বন্ধ', 'ok'); } };
    if ($('#frSaveP', root)) $('#frSaveP', root).onclick = (e) => busy(e.currentTarget, async () => {
      const district = $('#frDist', root).value; const college = $('#frCol', root).value.trim().slice(0, 60);
      if (!district || !college) { toast('জেলা আর কলেজ/স্কুল দুটোই দাও', 'bad'); return; }
      try { await ctx.S.saveProfile(ctx.uid, { district, college }); } catch (err) { toast(err.message, 'bad'); return; }
      await again('সেভ হয়েছে — এখন ক্লাসমেটরা সাজেশনে আসবে');
    });
  }

  // a friend's card, from below
  function openSheet(html) {
    const back = document.createElement('div');
    back.className = 'fr-sheet-back';
    back.innerHTML = `<div class="fr-sheet" role="dialog" aria-modal="true"><span class="fr-grab"></span>${html}</div>`;
    document.body.appendChild(back);
    requestAnimationFrame(() => back.classList.add('on'));
    const close = () => { back.classList.remove('on'); setTimeout(() => back.remove(), 220); };
    back.onclick = (e) => { if (e.target === back || e.target.closest('[data-close]')) close(); };
    addEventListener('hashchange', close, { once: true });
    fillPics(ctx.S, back);
    return { el: back, close };
  }
  function sheet(f) {
    const h = f.h2h || { w: 0, l: 0, d: 0 };
    const games = h.w + h.l + h.d;
    const s = openSheet(`<div class="fr-sh-top">${av(f, 'xl')}<b>${esc(f.name)}</b><small>${where(f) || '&nbsp;'}</small></div>
      <p class="fr-h center">H2H RECORD</p><div class="fr-vs"><span><b>${toBn(h.w)}</b>YOU</span><em>VS</em><span><b>${toBn(h.l)}</b><i class="fr-nm">${esc(first(f.name))}</i></span></div>
      <p class="small center muted">${games ? (h.d ? `দুজনে ${toBn(games)}টা ম্যাচ খেলেছ, ড্র ${toBn(h.d)}টা` : `দুজনে ${toBn(games)}টা ম্যাচ খেলেছ`) : 'এখনো দুজনে কোনো ম্যাচ খেলোনি — প্রথমটা হয়ে যাক!'}</p>
      <div class="fr-stats"><span><b>${toBn(f.wk)}</b>WEEKLY RP</span><span><b>${toBn(f.mo)}</b>MONTHLY RP</span></div>
      <button type="button" class="fr-btn block big" id="shDuel">⚔️ ${games ? 'REMATCH' : '1v1 CHALLENGE'}</button>
      <button type="button" class="fr-btn block line" id="shPoke" ${f.poked ? 'disabled' : ''}>👋 ${f.poked ? 'আজ NUDGE দিয়েছ' : 'NUDGE'}</button>
      <div class="fr-sh-low"><button type="button" class="linkbtn" id="shDrop">Unfriend</button><button type="button" class="linkbtn bad" id="shBlock">Block</button></div>`);
    $('#shDuel', s.el).onclick = () => { s.close(); duel(f); };
    $('#shPoke', s.el).onclick = () => { s.close(); pokeSheet(f); };
    $('#shDrop', s.el).onclick = async () => { if (!(await confirmBox(tr(`${f.name}-কে বন্ধু তালিকা থেকে সরাবে?`, `Remove ${f.name} from your friends?`), tr('সরাও', 'Remove'), tr('না', 'No')))) return; s.close(); if (await call({ do: 'frDrop', uid: f.uid })) await again(tr('বন্ধু তালিকা থেকে সরানো হলো', 'Removed from friends')); };
    $('#shBlock', s.el).onclick = async () => { if (!(await confirmBox(tr(`${f.name}-কে Block করবে? সে আর তোমাকে অনুরোধ পাঠাতে পারবে না।`, `Block ${f.name}? They will not be able to send you requests.`), 'Block', tr('না', 'No')))) return; s.close(); if (await call({ do: 'frBlock', uid: f.uid, on: true })) await again(tr('Block করা হলো', 'Blocked')); };
  }
  function pokeSheet(f) {
    const s = openSheet(`<div class="fr-sh-top">${av(f, 'lg')}<b>NUDGE</b><small>দিনে একবার, বন্ধুর ফোনে নোটিফিকেশন যাবে</small></div>
      <div class="fr-pokes">${POKES.map((p, i) => `<button type="button" class="fr-poke" data-k="${i}">${esc(p)}</button>`).join('')}</div>`);
    $$('[data-k]', s.el).forEach((b) => { b.onclick = async () => {
      $$('[data-k]', s.el).forEach((x) => { x.disabled = true; });
      if (await call({ do: 'frPoke', to: f.uid, k: Number(b.dataset.k) })) { s.close(); f.poked = true; toast(tr(`👋 ${first(f.name)}-কে পাঠানো হলো`, `👋 Sent to ${first(f.name)}`), 'ok'); draw(); } else s.close();
    }; });
  }

  draw();
}
