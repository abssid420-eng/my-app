// The game zone's monthly LEAGUE (#/battle/league): the country's, the district's and the colleges' boards,
// the SEASON PASS (30 steps), a RIVAL and last month's champions. Points are right answers in 1v1, squad
// rooms and revenge rounds; the server keeps them (functions/league.js).
import { $, $$, esc, toBn, toast } from './ui.js';
import { DISTRICTS } from './districts.js';

const MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const monthName = (m) => { const [y, mo] = String(m || '').split('-').map(Number); return mo ? `${MONTHS[mo - 1]} ${toBn(y)}` : ''; };
const medal = (i) => (i < 3 ? ['🥇', '🥈', '🥉'][i] : toBn(i + 1));
const prizeText = (p) => [p.shard ? `${toBn(p.shard)} শার্ড` : '', p.star ? `${toBn(p.star)} স্টার` : '', p.gems ? `💎 ${toBn(p.gems)}` : '', p.title ? 'SEASON HERO টাইটেল' : ''].filter(Boolean).join(' · ');

export async function leaguePage(root, ctx, here) {
  let tab = 'country';
  let v = null;
  const load = async (d) => { try { v = await ctx.S.battle({ tab, ...d }); return true; } catch (e) { toast(e.message, 'bad'); return false; } };
  const draw = () => {
    if (!here()) return;
    const me = v.me;
    const p = v.pass;
    const nextAt = Math.min(p.steps, p.reached + 1) * p.per;
    const toNext = p.reached >= p.steps ? 100 : Math.round(((me.n - p.reached * p.per) / p.per) * 100);
    const c = v.champ || { top: [] };
    const needProfile = !me.dist || !me.col;
    const rows = (v.list || []).map((x, i) => `<div class="lg-row ${x.me ? 'me' : ''} ${x.rival ? 'rv' : ''}"><em>${medal(i)}</em><i>${esc(String(x.name || '?').slice(0, 1))}</i>
      <span class="grow"><b>${esc(x.name)}${x.me ? ' <small class="lg-you">YOU</small>' : ''}</b><small>${esc([x.dist, x.col].filter(Boolean).join(' · '))}</small></span>
      <strong>${toBn(x.n)}</strong>${x.me ? '' : `<button type="button" class="lg-rv ${x.rival ? 'on' : ''}" data-rival="${x.rival ? '' : esc(x.uid)}">${x.rival ? 'RIVAL ✓' : '⚔️ RIVAL'}</button>`}</div>`).join('');
    const cols = (v.cols || []).map((x, i) => `<div class="lg-row ${x.me ? 'me' : ''}"><em>${medal(i)}</em><i>🏫</i><span class="grow"><b>${esc(x.name)}</b><small>${toBn(x.players)} জন খেলেছে</small></span><strong>${toBn(x.n)}</strong></div>`).join('');
    root.innerHTML = `<div class="lg-page">
      <section class="lg-hero"><small>MONTHLY LEAGUE · <span>${esc(monthName(v.month))}</span></small><h1>LEAGUE <span>& SEASON</span></h1>
        <p>সব খেলায় একটাই RP: প্রতিটা সঠিক উত্তর +২ · 1v1 জয় +১০, ড্র +৪ · স্কোয়াড জয় +১০ · আজকের প্রতিটা মিশন +১০। হারলে কিছু কাটে না। মাস শেষে সেরা তিনজন চ্যাম্পিয়ন।</p>
        <div class="lg-me"><span><b>${toBn(me.n)}</b>এ মাসের RP</span><span><b>${me.place > 0 ? `#${toBn(me.place)}` : '—'}</b>${tab === 'college' ? 'দেশে' : tab === 'district' ? 'জেলায়' : 'দেশে'} অবস্থান</span>
          <span><b>${toBn(p.reached)}/${toBn(p.steps)}</b>SEASON ধাপ</span></div></section>
      ${c.top.length ? `<section class="lg-champ"><small>👑 CHAMPIONS · <span>${esc(monthName(c.month))}</span></small><div>${c.top.map((x, i) => `<span class="p${i + 1} ${x.me ? 'me' : ''}"><em>${medal(i)}</em><b>${esc(x.name)}</b><small><span>${toBn(x.n)} RP</span>${x.dist ? ` <span>${esc(x.dist)}</span>` : ''}</small></span>`).join('')}</div>
        ${c.place && !c.got ? `<button type="button" class="hq-btn" id="lgChamp">🏆 পুরস্কার নাও — 💎 ${toBn(c.prize)}${c.place === 1 ? ' + MONTHLY CHAMPION টাইটেল' : ''}</button>` : c.place ? '<p class="lg-note">✅ চ্যাম্পিয়নের পুরস্কার নেওয়া হয়ে গেছে।</p>' : ''}</section>` : ''}
      ${v.rival ? `<section class="lg-rival"><span>⚔️ তোমার RIVAL</span><b>${esc(v.rival.name)}</b><em>${v.rival.n > me.n ? `তোমার চেয়ে ${toBn(v.rival.n - me.n)} RP এগিয়ে — ধরে ফেলো!` : v.rival.n < me.n ? `তুমি ${toBn(me.n - v.rival.n)} RP এগিয়ে` : 'দুজন সমান!'}</em><button type="button" class="lg-rv on" data-rival="">বাদ দাও</button></section>` : ''}
      <section class="gz-panel lg-pass"><h3>SEASON PASS <small>প্রতি ${toBn(p.per)} RP-তে এক ধাপ · পরের ধাপ ${toBn(nextAt)} RP-তে</small></h3>
        <div class="lg-bar"><u style="width:${toNext}%"></u></div>
        <div class="lg-steps">${p.prizes.map((x, i) => { const k = i + 1; const got = p.got.includes(k); const can = k <= p.reached && !got; return `<div class="lg-step ${got ? 'got' : can ? 'can' : ''} ${k % 5 === 0 ? 'big' : ''}"><em>${toBn(k)}</em><small>${prizeText(x)}</small>${can ? `<button type="button" data-step="${k}">CLAIM</button>` : got ? '<b>✓</b>' : ''}</div>`; }).join('')}</div></section>
      <nav class="lg-tabs"><button type="button" data-tab="country" class="${tab === 'country' ? 'on' : ''}">🇧🇩 বাংলাদেশ</button><button type="button" data-tab="district" class="${tab === 'district' ? 'on' : ''}">📍 জেলা${me.dist ? `<small> ${esc(me.dist)}</small>` : ''}</button><button type="button" data-tab="college" class="${tab === 'college' ? 'on' : ''}">🏫 কলেজ</button></nav>
      ${needProfile && tab !== 'country' ? `<section class="gz-panel lg-ask"><h3>তোমার জেলা আর কলেজ দাও</h3><p class="small">জেলার আর কলেজের বোর্ডে নাম উঠবে, তোমার RP কলেজের RP-তে যোগ হবে।</p>
        <div class="lg-form"><select id="lgDist"><option value="">জেলা বেছে নাও</option>${DISTRICTS.map((d) => `<option ${me.dist === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select><input id="lgCol" maxlength="60" placeholder="কলেজ / স্কুলের নাম" value="${esc(me.col)}"><button type="button" class="hq-btn" id="lgSave">সেভ</button></div></section>` : ''}
      <section class="gz-panel lg-board">${tab === 'college'
    ? `${v.myCol ? `<p class="lg-note"><span>তোমার কলেজ</span> <b>${esc(v.myCol.name)}</b> <span>${toBn(v.myCol.n)} RP</span>${v.myCol.place > 0 ? ` <b>#${toBn(v.myCol.place)}</b>` : ''}</p>` : ''}${cols || '<p class="muted small">এ মাসে এখনো কোনো কলেজ তালিকায় ওঠেনি।</p>'}`
    : rows || `<p class="muted small">${tab === 'district' && !me.dist ? 'উপরে তোমার জেলা দাও।' : 'এ মাসে এখনো কেউ RP পায়নি — প্রথম জন তুমিই হও!'}</p>`}</section>
      <p class="small center muted">নতুন RP খেলা শেষ হলে যোগ হয়। RP প্রতি মাসের ১ তারিখে শূন্য থেকে শুরু।</p>
      <a class="btn ghost block" href="#/battle">← গেম জোন</a></div>`;
    $$('[data-tab]', root).forEach((b) => { b.onclick = async () => { tab = b.dataset.tab; if (await load({ do: 'lgView' })) draw(); }; });
    $$('[data-rival]', root).forEach((b) => { b.onclick = async () => { b.disabled = true; if (await load({ do: 'lgRival', rival: b.dataset.rival })) { toast(b.dataset.rival ? '⚔️ RIVAL ঠিক হলো — সে তোমাকে টপকালে জানাব' : 'RIVAL বাদ দেওয়া হলো', 'ok'); draw(); } }; });
    $$('[data-step]', root).forEach((b) => { b.onclick = async () => { b.disabled = true; if (await load({ do: 'lgPass', step: Number(b.dataset.step) })) { toast('🎁 SEASON PASS-এর পুরস্কার নেওয়া হলো', 'ok'); draw(); } }; });
    if ($('#lgChamp', root)) $('#lgChamp', root).onclick = async () => { $('#lgChamp', root).disabled = true; if (await load({ do: 'lgChamp' })) { toast('🏆 চ্যাম্পিয়নের পুরস্কার তোমার!', 'ok'); draw(); } };
    if ($('#lgSave', root)) $('#lgSave', root).onclick = async () => {
      const district = $('#lgDist', root).value; const college = $('#lgCol', root).value.trim().slice(0, 60);
      if (!district || !college) return toast('জেলা আর কলেজ দুটোই দাও', 'bad');
      try { await ctx.S.saveProfile(ctx.uid, { district, college }); } catch (e) { return toast(e.message, 'bad'); }
      toast('সেভ হয়েছে — পরের খেলা থেকে তোমার জেলা আর কলেজে RP যোগ হবে', 'ok');
      if (await load({ do: 'lgView' })) draw();
    };
  };
  if (await load({ do: 'lgView' })) draw();
}
