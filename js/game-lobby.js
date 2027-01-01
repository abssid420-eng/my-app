// The game zone's front page. On a computer it is two columns (the games, and beside them who you
// are, today's missions and the season); on a phone the same parts stack. Every number shown is the
// student's own record.
import { chAttr } from './chars.js';
import { liveStreak, flame, shieldOn } from './streak.js';
import { $, $$, esc, toBn, ic, progressBar, modal } from './ui.js';
import { art, crest } from './game-art.js';
import { dailyStrip } from './daily.js';
import { buddy } from './fx.js';

const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);

// what this student has already done in each game
function records(p) {
  const top = (o) => Math.max(0, ...Object.values(o || {}).filter((x) => typeof x === 'number'));
  const stars = (o) => Object.values(o || {}).reduce((a, m) => a + sum(m), 0);
  const n = (v, text) => (v ? text(toBn(v)) : '');
  return {
    boss: n(Object.keys(p.boss || {}).length, (v) => `${v}টি ব্যাজ`),
    survival: n(top(p.surv), (v) => `সেরা ${v}টি টানা`),
    rapid: n(top(p.rapid), (v) => `সেরা ${v}`),
    vault: n(top(p.vault), (v) => `সেরা ${v}`),
    levels: n(stars({ ...p.lv, ...p.lv20 }), (v) => `★ ${v}`),
    map: n(stars(p.map), (v) => `★ ${v}`),
  };
}

// the last seven days, today on the right; a lit day is one with real study
const week = (prog) => {
  const days = prog.good || prog.days || {};
  const names = ['র', 'সো', 'ম', 'বু', 'বৃ', 'শু', 'শ'];
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    const on = (days[d.toLocaleDateString('en-CA')] || 0) > 0;
    return `<li class="${on ? 'on' : ''} ${i === 6 ? 'now' : ''}"><i>${on ? '🔥' : ''}</i><span>${names[d.getDay()]}</span></li>`;
  }).join('');
};

const card = (x, best) => `<button type="button" class="gz-g" ${x.go ? `data-go="${x.go}"` : `data-solo="${x.solo}"`} style="--c:${x.c}">
  <span class="gz-ic">${art(x.art)}</span><span class="gz-g-t"><b>${x.name}</b><small>${x.note}</small>${x.solo && best[x.solo] ? `<em class="gz-best">${best[x.solo]}</em>` : ''}</span></button>`;

const AGAIN = { boss: ['বস ফাইট', 'boss', '#f43f5e'], survival: ['সারভাইভাল', 'shield', '#8b5cf6'], rapid: ['র‍্যাপিড ফায়ার', 'bolt', '#f59e0b'], penalty: ['পেনাল্টি শুটআউট', 'ball', '#10b981'], ladder: ['ল্যাডার', 'ladder', '#06b6d4'], vault: ['ভল্ট', 'chest', '#fb923c'], match: ['জোড়া মিলাও', 'cards', '#f472b6'], truefalse: ['সত্যি না ধোঁকা', 'ask', '#fbbf24'], levels: ['লেভেল ম্যাপ', 'map', '#818cf8'], map: ['বোর্ড ম্যাপ', 'star', '#a5b4fc'], hunt: ['ভুল শিকার', 'ghost', '#c084fc'] };

const greeting = (r) => {
  if (r.daily && r.daily.score === null) return 'আজকের ডেইলি ৫ এখনো বাকি — চলো খেলি!';
  if (r.gems !== null && r.gems !== undefined && r.gems < r.gemCost) return 'জেম ফুরিয়েছে! কয়েকটা MCQ করলেই আবার জমবে।';
  if (r.streak > 1) return `টানা ${toBn(r.streak)}টা জিতেছ, থেমো না!`;
  return 'জিতলে জেম পাবে। কোনটা দিয়ে শুরু করবে?';
};

export function lobbyHtml({ r, me, prog, labs, sound, current, lastGame }) {
  const g = AGAIN[lastGame];
  const recent = g ? { solo: lastGame, name: g[0], art: g[1], c: g[2] } : null;
  const t = r.tier;
  const toNext = t.next ? Math.min(100, ((r.rp - t.floor) / (t.next - t.floor)) * 100) : 100;
  const best = records(prog);
  const price = r.gems === null || r.gems === undefined || !r.gemCost ? 'ফ্রি' : `💎 ${toBn(r.gemCost)}`;
  const GROUPS = [
    ['hot', '⚡ চ্যালেঞ্জ', [
      { solo: 'boss', art: 'boss', name: 'বস ফাইট', note: '৫টা লাইফ, ২০টা প্রশ্ন', c: '#f43f5e' },
      { solo: 'survival', art: 'shield', name: 'সারভাইভাল', note: 'এক ভুলেই আউট', c: '#8b5cf6' },
      { solo: 'rapid', art: 'bolt', name: 'র‍্যাপিড ফায়ার', note: '৫ মিনিটের ঝড়', c: '#f59e0b' },
      { solo: 'penalty', art: 'ball', name: 'পেনাল্টি শুটআউট', note: '১৫টা শট, ২০ সেকেন্ড করে', c: '#10b981' },
      { solo: 'ladder', art: 'ladder', name: 'ল্যাডার', note: '২০ ধাপে চূড়ায়', c: '#06b6d4' },
      { solo: 'vault', art: 'chest', name: 'ভল্ট', note: 'থামবে, নাকি ঝুঁকি?', c: '#fb923c' },
    ]],
    ['calm', '🌿 শান্ত', [
      { solo: 'match', art: 'cards', name: 'জোড়া মিলাও', note: 'প্রশ্ন আর উত্তর', c: '#f472b6' },
      { solo: 'truefalse', art: 'ask', name: 'সত্যি না ধোঁকা', note: 'ডানে বা বামে টানো', c: '#fbbf24' },
      { solo: 'hunt', art: 'ghost', name: 'ভুল শিকার', note: 'নিজের ভুলগুলো শোধরাও', c: '#c084fc' },
      { go: '#/battle/garden', art: 'flower', name: 'আমার বাগান', note: 'পড়লে ফুল ফোটে', c: '#2dd4bf' },
      { solo: 'levels', art: 'map', name: 'লেভেল ম্যাপ', note: 'ধাপে ধাপে এগোও', c: '#818cf8' },
      { solo: 'map', art: 'star', name: 'বোর্ড ম্যাপ', note: 'সাল ধরে ৩ তারা', c: '#a5b4fc' },
    ]],
    ['own', '⭐ নিজের', [
      { go: '#/battle/card', art: 'badge', name: 'আমার কার্ড', note: 'রেটিং ও শেয়ার', c: '#60a5fa' },
      labs ? { go: '#/battle/lab', art: 'flask', name: 'সাবজেক্ট গেম', note: `${toBn(labs)}টি খেলা`, c: '#22d3ee' } : null,
    ]],
  ].map(([k, l, items]) => [k, l, items.filter(Boolean)]);
  // a tab with one game alone looks empty: its game goes to the calm ones
  if (GROUPS[2][2].length < 2) { GROUPS[1][2].push(...GROUPS[2][2]); GROUPS.pop(); }
  const [first, second, third] = r.top;
  const step = (x, n) => (x ? `<div class="gz-step p${n} ${x.me ? 'me' : ''}"><i class="${x.frame ? `gz-ring-on ${esc(x.frame)}` : ''}"${chAttr(x.ch)}>${esc(x.name.slice(0, 1))}</i><b>${esc(x.name.split(' ')[0])}</b>${x.title ? `<em class="gm-title">${esc(x.title)}</em>` : ''}<small>${toBn(x.rp)}</small><span>${toBn(n)}</span></div>` : `<div class="gz-step p${n} empty"><i>?</i><b>সিট ফাঁকা</b><small>তুমি বসো!</small><span>${toBn(n)}</span></div>`);
  const streak = liveStreak(prog);
  const fl = flame(streak);
  const wb = r.wboss;
  const wbPct = wb && wb.hp ? Math.round((100 * Math.max(0, wb.hp - wb.hit)) / wb.hp) : 0;
  const rv = r.rev;
  const rvOn = !!(rv && !rv.played && (rv.waiting || (rv.run && rv.run.q)));

  return `<div class="gz-layout">
  <aside class="gz-side">
    <section class="gz-hero">
      <div class="gz-who"><span class="gz-ring gz-frame ${esc((r.style || {}).frame || '')}" style="--p:${Math.round(toNext)}"><span class="gz-av">${esc(String(me || 'ত').trim().slice(0, 1))}</span></span>
        <div class="grow"><b>${esc(String(me || '').split(' ')[0] || 'খেলোয়াড়')}</b><small>${(r.style || {}).title ? `<em class="gm-title">${esc(r.style.title)}</em> ` : ''}${esc(t.name)} · ${toBn(r.rp)} RP</small></div>
        ${r.gems === null || r.gems === undefined ? '' : `<a class="gz-gem" href="#/battle/gems" aria-label="জেম">${art('gem')}<b>${toBn(r.gems)}</b><em>+</em></a>`}</div>
      <div class="gz-next gz-tier">${crest(t.name)}<div class="grow">${progressBar(toNext)}<small>${t.next ? `${esc(t.nextName)} হতে আর ${toBn(t.next - r.rp)} RP` : 'সবচেয়ে ওপরের র‍্যাঙ্কে আছ'}</small></div></div>
      <ul class="gz-stats"><li><b>${toBn(r.w)}</b><span>জয়</span></li><li><b>${toBn(r.streak)}</b><span>টানা জয়</span></li><li class="gz-flame ${fl.cls}"><b>🔥 ${toBn(streak)}</b><span>দিনের স্ট্রিক${(prog.streak || {}).shield ? ` · 🛡️${toBn(prog.streak.shield)}` : ''}</span></li></ul>
      ${r.style ? `<a class="gz-chest ${r.style.chests ? 'ready' : ''}" href="#/battle/gems">${art('chest')}<span class="grow"><b>${r.style.chests ? `সিন্দুক খোলো! (${toBn(r.style.chests)}টি)` : 'জয়ের সিন্দুক'}</b><i><u style="width:${(r.style.wins3 / 3) * 100}%"></u></i></span><small>${toBn(r.style.wins3)}/৩ জয়</small></a>` : ''}
      <a class="gz-trophy ${r.prizes ? 'ready' : ''}" href="#/battle/trophies"><span>🏆</span><b class="grow">${r.prizes ? `${toBn(r.prizes)}টি পুরস্কার অপেক্ষায়!` : 'ট্রফি ও র‍্যাঙ্কের রাস্তা'}</b><i>→</i></a>
      <ul class="gz-week" aria-label="গত ৭ দিন">${week(prog)}</ul>
    </section>
    <section class="gz-panel gz-mis"><h3>আজকের মিশন</h3>${r.missions.map((m) => `<div class="bt-mis ${m.got ? 'got' : ''}"><span class="grow"><b>${m.got ? '✅ ' : ''}${esc(m.label)}</b>${progressBar((m.have / m.need) * 100, m.got ? 'ok' : '')}</span><em>${toBn(m.have)}/${toBn(m.need)}<br>+${toBn(m.rp)}</em></div>`).join('')}</section>
    <section class="gz-panel gz-season"><h3>এই মাসের সেরা <small>RP</small></h3>
      <div class="gz-podium">${step(second, 2)}${step(first, 1)}${step(third, 3)}</div>
      ${r.top.slice(3, 8).map((x, i) => `<div class="bt-row ${x.me ? 'me' : ''}"><em>${toBn(i + 4)}</em><span class="grow">${esc(x.name)}${x.me ? ' (তুমি)' : ''}</span><b>${toBn(x.rp)}</b></div>`).join('')}
      ${r.above ? `<p class="small center gz-above">ওপরের জনকে টপকাতে আর মাত্র ${toBn(r.above)} RP!</p>` : ''}
      ${r.myPlace > 8 ? `<p class="small center">তোমার অবস্থান ${toBn(r.myPlace)} নম্বরে।</p>` : r.myPlace === -1 ? '<p class="small center">তুমি এখন সেরা ১০০ জনের পরে — আরও জেতো, তালিকায় ওঠো!</p>' : ''}</section>
    ${r.log.length ? `<section class="gz-panel gz-log"><h3>আগের ম্যাচ</h3>${r.log.slice(0, 4).map((x) => `<a class="bt-row" href="#/battle/${esc(x.id)}"><em>${x.res === 'w' ? '🏆' : x.res === 'l' ? '✖' : '🤝'}</em><span class="grow">${esc(x.vs)}<small>${esc(x.title)}</small></span><b>${toBn(x.mine)}–${toBn(x.theirs)}</b></a>`).join('')}</section>` : ''}
  </aside>

  <div class="gz-main">
    <div class="gz-buddy">${buddy(r.daily && r.daily.score === null ? 'wow' : 'happy')}<p><b>${greeting(r)}</b></p></div>
    <input type="hidden" id="btCh" value="${esc(current ? current.key : '')}">
    <button type="button" class="gz-pick ${current ? '' : 'need'}" id="btPick"><span class="gz-pick-ic">${ic('book')}</span>
      <span class="grow"><small>কোন অধ্যায়ে খেলবে</small><b>${current ? `${esc(current.subject)} — ${esc(current.name)}` : 'অধ্যায় বেছে নাও'}</b></span><em>বদলাও</em></button>

    <section class="gz-modes ${rvOn ? 'n3' : 'n2'}">
    <section class="gz-duel">
      <span class="gz-mode">👥 ডুও · দুইজন</span>
      <div class="gz-duel-art">${art('vs')}</div>
      <h2>বন্ধুর সাথে 1v1</h2>
      <p>একই প্রশ্ন, একই সময়। তাড়াতাড়ি ঠিক দিলে বেশি পয়েন্ট।</p>
      <div class="gz-duel-btns"><button type="button" id="btQuick">⚡ কুইক ম্যাচ</button><button type="button" class="line" id="btFriend">${ic('users')} বন্ধুকে ডাকো</button></div>
      <small><i></i>${r.left ? `আজ আরও ${toBn(r.left)}টি ম্যাচে জয়ের বোনাস` : 'আজকের জয়ের বোনাস শেষ'}</small>
    </section>
    <a class="gz-tile big" href="#/battle/squad" style="--c:#38bdf8"><span class="gz-tile-ic">🎮</span><small>CUSTOM ROOM</small><b>SQUAD ROOM</b><em>দল বনাম দল · ১–৫ জন করে</em><i>→</i></a>
    ${wb ? `<a class="gz-tile big boss ${wb.down ? 'down' : ''}" href="#/battle/wboss" style="--c:#f43f5e"><span class="gz-tile-ic">${wb.down ? '💀' : '👹'}</span><small>WORLD BOSS · সবাই মিলে</small><b>${esc(wb.name)}</b><span class="wb-hp sm"><u style="width:${wbPct}%"></u></span><em>${wb.down ? '💀 DEFEATED' : `HP ${toBn(Math.max(0, wb.hp - wb.hit))}/${toBn(wb.hp)}`}${wb.canClaim || wb.lastClaim ? ' · 🎁 পুরস্কার নাও' : ` · তোমার আঘাত ${toBn(wb.mine)}`}</em><i>→</i></a>` : '<a class="gz-tile big boss" href="#/battle/wboss" style="--c:#f43f5e"><span class="gz-tile-ic">👹</span><small>WORLD BOSS · সবাই মিলে</small><b>WORLD BOSS</b><em>সবাই মিলে এক বসকে হারাও</em><i>→</i></a>'}
    <a class="gz-tile" href="#/battle/league" style="--c:#fbbf24"><span class="gz-tile-ic">🏆</span><small>MONTHLY LEAGUE</small><b>LEAGUE</b><em>দেশ · জেলা · কলেজ · SEASON PASS</em><i>→</i></a>
    <a class="gz-tile" href="#/battle/friends" style="--c:#34d399"><span class="gz-tile-ic">🤝</span><small>FRIENDS</small><b>FRIENDS</b><em>বন্ধুদের লিগ · খোঁজো · চ্যালেঞ্জ</em>${r.frIn ? `<span class="gz-badge">${toBn(r.frIn)}</span>` : ''}<i>→</i></a>
    <a class="gz-tile" href="#/battle/report" style="--c:#f472b6"><span class="gz-tile-ic">📊</span><small>REPORT CARD</small><b>MY MONTH</b><em>মাসের হিসাব · Facebook-এ শেয়ার</em><i>→</i></a>
    <a class="gz-tile" href="#/battle/chars" style="--c:#a78bfa"><span class="gz-tile-ic">🦸</span><small>HEROES</small><b>MY HERO</b><em>ক্যারেক্টার · লেভেল · গিয়ার</em><i>→</i></a>
    ${rvOn ? `<a class="gz-tile hot" href="#/battle/revenge" style="--c:#fb7185"><span class="gz-tile-ic">⚔️</span><small>REVENGE ROUND</small><b>ভুলের প্রতিশোধ</b><em>${toBn(Math.min(10, rv.waiting || rv.run.n))}টি প্রশ্ন অপেক্ষায়</em><i>→</i></a>` : ''}
    </section>
    ${shieldOn(prog) ? '<p class="gz-shield">🛡️ গতকাল খেলা/পড়া বাদ গেছে — STREAK SHIELD তোমার ধারা ধরে রেখেছে। আজ একটা প্রশ্ন করলেই ধারা চলবে।</p>' : ''}
    ${dailyStrip(r.daily)}
    ${recent ? `<button type="button" class="gz-again" data-solo="${recent.solo}"><span class="gz-ic" style="--c:${recent.c}">${art(recent.art)}</span><span class="grow"><small>শেষ খেলেছ</small><b>${recent.name}</b></span><em>আবার খেলো ▶</em></button>` : ''}
    <section class="gz-solo">
      <div class="gz-solo-h"><h3>একা খেলো <small>${price === 'ফ্রি' ? 'সব খেলা ফ্রি' : `প্রতি খেলা ${price}`}</small></h3>
        <nav class="gz-tabs" aria-label="একা খেলার ধরন">${GROUPS.map(([k, label], i) => `<button type="button" data-tab="${k}" class="${i ? '' : 'on'}">${label}</button>`).join('')}</nav></div>
      ${GROUPS.map(([k, , items], i) => `<div class="gz-gg" data-grp="${k}" ${i ? 'hidden' : ''}>${items.filter(Boolean).map((x) => card(x, best)).join('')}</div>`).join('')}
    </section>
    <p class="muted small center"><button type="button" class="linkbtn small" id="btSound">${sound ? '🔊 সাউন্ড চালু' : '🔇 সাউন্ড বন্ধ'}</button></p>
  </div></div>`;
}

// the chapter chooser: a searchable list, grouped by subject
export function pickChapter(chapters, current, onPick) {
  const list = chapters.filter((c) => c.count >= 5);
  const subjects = [...new Set(list.map((c) => c.subject))];
  const m = modal(`<h2>${ic('book')} অধ্যায় বেছে নাও</h2><input class="input" id="gzFind" type="search" placeholder="অধ্যায় বা বিষয় খোঁজো" autocomplete="off">
    <div class="gz-list">${list.length ? subjects.map((s) => `<div class="gz-grp"><h4>${esc(s)}</h4>${list.filter((c) => c.subject === s).map((c) => `<button type="button" data-k="${esc(c.key)}" class="${c.key === current ? 'on' : ''}" data-find="${esc(`${s} ${c.name}`.toLowerCase())}"><span class="grow">${esc(c.name)}</span>${c.mark || ''}<small>${toBn(c.count)} প্রশ্ন</small>${c.locked ? ic('lock') : ''}</button>`).join('')}</div>`).join('') : '<p class="muted">এখনো কোনো অধ্যায়ে প্রশ্ন নেই।</p>'}</div>`);
  $('#gzFind', m.el).oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    $$('[data-k]', m.el).forEach((b) => { b.hidden = !!q && !b.dataset.find.includes(q); });
    $$('.gz-grp', m.el).forEach((g) => { g.hidden = !$$('[data-k]', g).some((b) => !b.hidden); });
  };
  $$('[data-k]', m.el).forEach((b) => { b.onclick = () => { m.close(); onPick(list.find((c) => c.key === b.dataset.k)); }; });
}
