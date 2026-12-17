// How the game zone's front page looks: who you are, a big card for playing with a friend, then the
// games in three rows of picture cards, the season's top three and today's missions.
import { esc, toBn, ic, progressBar } from './ui.js';
import { art } from './game-art.js';

const card = (x, off) => `<button type="button" class="gz-card ${x.wide ? 'wide' : ''}" ${x.go ? `data-go="${x.go}"` : `data-solo="${x.solo}" ${off ? 'disabled' : ''}`} style="--h:${x.h}">
  <span class="gz-art">${art(x.art)}</span><b>${x.name}</b><small>${x.note}</small></button>`;

export function lobbyHtml({ r, list, last, me, boss, labs, formMark, sound }) {
  const t = r.tier;
  const toNext = t.next ? Math.min(100, ((r.rp - t.floor) / (t.next - t.floor)) * 100) : 100;
  const off = !list.length;
  const row = (title, note, items) => `<section class="gz-sec"><h3>${title}<small>${note}</small></h3><div class="gz-grid">${items.filter(Boolean).map((x) => card(x, off)).join('')}</div></section>`;
  const [first, second, third] = r.top;
  const step = (x, n) => (x ? `<div class="gz-step p${n} ${x.me ? 'me' : ''}"><i>${esc(x.name.slice(0, 1))}</i><b>${esc(x.name.split(' ')[0])}</b><small>${toBn(x.rp)}</small><span>${toBn(n)}</span></div>` : `<div class="gz-step p${n} empty"><i>?</i><b>খালি</b><small>—</small><span>${toBn(n)}</span></div>`);
  return `
    <header class="gz-hero">
      <span class="gz-av">${esc(String(me || 'ত').trim().slice(0, 1))}</span>
      <div class="grow"><b>${esc(String(me || '').split(' ')[0] || 'খেলোয়াড়')}</b><small>${esc(t.name)} · ${toBn(r.rp)} পয়েন্ট${r.streak > 1 ? ` · টানা ${toBn(r.streak)} জয়` : ''}</small></div>
      ${r.gems === null || r.gems === undefined ? '' : `<a class="gz-gem" href="#/battle/gems">${art('gem')}<b>${toBn(r.gems)}</b><em>+</em></a>`}
      <div class="gz-next">${progressBar(toNext)}<small>${t.next ? `${esc(t.nextName)} হতে আর ${toBn(t.next - r.rp)}` : 'সবচেয়ে ওপরের র‍্যাঙ্কে আছ'}</small></div>
    </header>

    <label class="gz-pick"><span>${ic('book')} কোন অধ্যায়ে খেলবে</span><select id="btCh">${list.length ? list.map((c) => `<option value="${esc(c.key)}" ${c.key === last ? 'selected' : ''}>${esc(c.subject)} — ${esc(c.name)}${formMark(c.key)}</option>`).join('') : '<option value="">আগে একটা অধ্যায় খোলো</option>'}</select></label>

    <section class="gz-duel">
      <div class="gz-duel-art">${art('duel')}</div>
      <h2>বন্ধুর সাথে 1v1</h2>
      <p>একই প্রশ্ন, একই সময়। তাড়াতাড়ি ঠিক দিলে বেশি পয়েন্ট।</p>
      <div class="gz-duel-btns"><button type="button" id="btQuick" ${off ? 'disabled' : ''}>কুইক ম্যাচ</button><button type="button" class="line" id="btFriend" ${off ? 'disabled' : ''}>বন্ধুকে ডাকো</button></div>
      <small>${r.left ? `আজ আরও ${toBn(r.left)}টি ম্যাচে র‍্যাঙ্ক বাড়বে` : 'আজকের র‍্যাঙ্ক ম্যাচ শেষ'}</small>
    </section>

    ${row('চ্যালেঞ্জ', 'সাহস থাকলে', [
    { solo: 'boss', art: 'boss', name: 'বস ফাইট', note: boss ? `${toBn(boss)}টি ব্যাজ পেয়েছ` : '৩টা লাইফ', h: 352 },
    { solo: 'survival', art: 'shield', name: 'সারভাইভাল', note: 'এক ভুলেই আউট', h: 265 },
    { solo: 'rapid', art: 'bolt', name: 'র‍্যাপিড ফায়ার', note: '৬০ সেকেন্ড', h: 32 },
    { solo: 'penalty', art: 'ball', name: 'পেনাল্টি শুটআউট', note: '৫টা শট', h: 150 },
    { solo: 'ladder', art: 'ladder', name: 'ল্যাডার', note: '১০ ধাপে চূড়ায়', h: 195 },
    { solo: 'vault', art: 'chest', name: 'ভল্ট', note: 'থামবে, নাকি ঝুঁকি?', h: 18 },
  ])}
    ${row('শান্ত খেলা', 'তাড়া নেই, মন দিয়ে', [
    { solo: 'match', art: 'cards', name: 'জোড়া মিলাও', note: 'প্রশ্ন আর উত্তর', h: 330 },
    { go: '#/battle/garden', art: 'flower', name: 'আমার বাগান', note: 'পড়লে ফুল ফোটে', h: 165 },
    { solo: 'levels', art: 'map', name: 'লেভেল ম্যাপ', note: 'ধাপে ধাপে', h: 215 },
    { solo: 'map', art: 'star', name: 'বোর্ড ম্যাপ', note: 'সাল ধরে ৩ তারা', h: 46 },
  ])}
    ${row('তোমার নিজের', 'নিজেকে ছাড়িয়ে যাও', [
    { solo: 'hunt', art: 'ghost', name: 'ভুল শিকার', note: 'নিজের ভুলগুলো', h: 285 },
    { go: '#/battle/card', art: 'badge', name: 'আমার কার্ড', note: 'রেটিং ও শেয়ার', h: 228 },
    labs ? { go: '#/battle/lab', art: 'flask', name: 'সাবজেক্ট গেম', note: `${toBn(labs)}টি খেলা`, h: 178, wide: true } : null,
  ])}

    <section class="gz-sec"><h3>ডেইলি মিশন<small>রোজ নতুন</small></h3><div class="card">${r.missions.map((m) => `<div class="bt-mis ${m.got ? 'got' : ''}"><span class="grow"><b>${m.got ? '✅ ' : ''}${esc(m.label)}</b>${progressBar((m.have / m.need) * 100, m.got ? 'ok' : '')}</span><em>${toBn(m.have)}/${toBn(m.need)}<br>+${toBn(m.rp)}</em></div>`).join('')}</div></section>

    <section class="gz-sec"><h3>এই মাসের সেরা<small>সিজন</small></h3>
      <div class="gz-podium">${step(second, 2)}${step(first, 1)}${step(third, 3)}</div>
      ${r.top.length > 3 ? `<div class="card">${r.top.slice(3).map((x, i) => `<div class="bt-row ${x.me ? 'me' : ''}"><em>${toBn(i + 4)}</em><span class="grow">${esc(x.name)}${x.me ? ' (তুমি)' : ''}</span><b>${toBn(x.rp)}</b></div>`).join('')}</div>` : ''}
      ${r.myPlace > 10 ? `<p class="small center">তোমার অবস্থান ${toBn(r.myPlace)} নম্বরে।</p>` : ''}</section>

    ${r.log.length ? `<section class="gz-sec"><h3>আগের ম্যাচ<small>ফল দেখো</small></h3><div class="card">${r.log.slice(0, 5).map((x) => `<a class="bt-row" href="#/battle/${esc(x.id)}"><em>${x.res === 'w' ? '🏆' : x.res === 'l' ? '✖' : '🤝'}</em><span class="grow">${esc(x.vs)}<small>${esc(x.title)}</small></span><b>${toBn(x.mine)}–${toBn(x.theirs)}</b></a>`).join('')}</div></section>` : ''}
    <p class="muted small center"><button type="button" class="linkbtn small" id="btSound">${sound ? '🔊 সাউন্ড চালু' : '🔇 সাউন্ড বন্ধ'}</button></p>`;
}
