// The game's characters for a student (#/battle/chars): the one worn, every character with its stages,
// buying the next stage, a level for gems, awakening, the daily gift, the week's missions and a card to share.
// The rules and the gems: functions/chars.js (through the battle function).
import { $, $$, esc, toBn, toast } from './ui.js';
import { sound } from './sound.js';

const RARE = { common: ['সাধারণ', '#94a3b8'], rare: ['বিরল', '#38bdf8'], legend: ['কিংবদন্তি', '#f59e0b'] };
const PART = ['মুখ', 'শরীর', 'হাত-পা', 'পোশাক'];
const SKILL = { time: ['⏱', 'বাড়তি সময়', 'স্কোয়াডে প্রশ্ন ধরে রাখার সময় +৩০ সে., 1v1-এ +১০ সে. দুইবার'], shield: ['🛡️', 'শিল্ড', 'খেলার প্রথম ভুল মাফ'], sharp: ['🎯', 'তীক্ষ্ণ', 'প্রতি খেলায় +১টি হিন্ট'] };

// the pictures, kept while the app is open (they are large)
const art = new Map();
export async function artOf(S, id) {
  if (!id) return null;
  if (!art.has(id)) art.set(id, S.getOne('charArt', id).then((x) => (x && x.imgs) || []).catch(() => []));
  return art.get(id);
}
// the picture of a character as far as it is bought (st 1..4), awakened if so
export async function picOf(S, ch) {
  if (!ch || !ch.st) return '';
  const imgs = await artOf(S, ch.id);
  return (ch.awake && imgs[4]) || imgs[Math.min(3, ch.st - 1)] || '';
}
// put the pictures into every [data-ch] place of a page: data-ch="id|stage|awake"
export function fillPics(S, root) {
  $$('[data-ch]', root).forEach(async (el) => {
    const [id, st, aw] = el.dataset.ch.split('|');
    const src = await picOf(S, { id, st: Number(st), awake: aw === '1' });
    if (src) { el.style.backgroundImage = `url('${src}')`; el.classList.add('has-ch'); }
  });
}
export const chAttr = (ch) => (ch && ch.st ? ` data-ch="${esc(ch.id)}|${ch.st}|${ch.awake ? 1 : 0}"` : '');

export async function charPage(root, ctx, here) {
  let v;
  const load = async (d) => {
    try { v = await ctx.S.battle(d); } catch (e) { toast(e.message, 'bad'); return false; }
    return true;
  };
  if (!(await load({ do: 'charList' })) || !here()) return;
  const draw = async () => {
    const mine = v.chars.find((c) => c.id === v.equip && c.st);
    const card = (c) => {
      const [rn, rc] = RARE[c.rarity] || RARE.common;
      const price = c.st < 4 ? c.prices[c.st] : 0;
      return `<div class="ch-card ${c.st ? 'own' : ''} ${c.id === v.equip ? 'on' : ''}" style="--rc:${rc}">
        <div class="ch-pic"${chAttr(c.st ? { id: c.id, st: c.st, awake: c.awake } : null)}>${c.st ? '' : `<i class="ch-lock" data-ch="${esc(c.id)}|1|0"></i>`}</div>
        <span class="ch-rare">${rn}${c.awake ? ' · জাগ্রত' : ''}</span><b>${esc(c.name)}</b>
        <div class="ch-steps">${PART.map((p, i) => `<s class="${c.st > i ? 'got' : ''}" title="${p}"></s>`).join('')}</div>
        <small>${c.st ? `লেভেল ${toBn(c.lvl)}/${toBn(c.cap)} · বোনাস ${toBn(c.bonus)}% · হিন্ট ${toBn(c.per100)}/১০০` : `লেভেলপ্রতি ${toBn(c.bonusPer)}% বোনাস · সর্বোচ্চ ${toBn(c.hintMax)} হিন্ট`}${c.skill ? ` · ${SKILL[c.skill][0]} ${SKILL[c.skill][1]}` : ''}</small>
        <div class="ch-btns">${c.st < 4 ? `<button type="button" class="sq-btn hot" data-buy="${esc(c.id)}">${PART[c.st]} কেনো · 💎 ${toBn(price)}</button>` : ''}
          ${c.st && c.id !== v.equip ? `<button type="button" class="sq-btn line" data-wear="${esc(c.id)}">পরো</button>` : ''}</div></div>`;
    };
    const skill = mine && mine.skill ? SKILL[mine.skill] : null;
    root.innerHTML = `<div class="ch-page">
      <section class="ch-hero">${mine ? `
        <div class="ch-big ${mine.awake ? 'awake' : ''}"${chAttr({ id: mine.id, st: mine.st, awake: mine.awake })}></div>
        <div class="ch-info"><span class="ch-rare" style="--rc:${(RARE[mine.rarity] || RARE.common)[1]}">${(RARE[mine.rarity] || RARE.common)[0]}${mine.awake ? ' · ★ জাগ্রত' : ''}</span><h1>${esc(mine.name)}</h1>
          <div class="ch-lvl"><b>লেভেল ${toBn(mine.lvl)}</b><small>${mine.lvl >= mine.cap ? (mine.cap < 20 ? `এই ধাপে সর্বোচ্চ — ${PART[mine.st]} কিনলে আরও ৫ লেভেল` : 'সর্বোচ্চ লেভেল!') : `পরের লেভেলে ${toBn(mine.next - mine.xp)} XP`}</small><i><u style="width:${mine.lvl >= mine.cap ? 100 : Math.round((mine.xp / mine.next) * 100)}%"></u></i></div>
          <ul class="ch-pow"><li><b>💎 +${toBn(mine.bonus)}%</b><span>খেলার জেমে বোনাস</span></li><li><b>💡 ${toBn(mine.per100)}</b><span>হিন্ট, প্রতি ১০০ প্রশ্নে</span></li>${skill ? `<li><b>${skill[0]} ${skill[1]}</b><span>${skill[2]}</span></li>` : `<li><b>—</b><span>${mine.skill ? 'শরীর কিনলে বিশেষ ক্ষমতা' : 'বিশেষ ক্ষমতা নেই'}</span></li>`}</ul>
          <div class="ch-btns">${mine.lvl < mine.cap ? `<button type="button" class="sq-btn hot" id="chBoost">⚡ এক লেভেল বাড়াও · 💎 ${toBn(mine.boost * mine.lvl)}</button>` : ''}
            ${mine.st === 4 && mine.lvl >= 20 && !mine.awake ? `<button type="button" class="sq-btn hot" id="chAwake">★ জাগাও · 💎 ${toBn(mine.awaken)}</button>` : ''}
            <button type="button" class="sq-btn line" id="chShare">ছবি শেয়ার করো</button></div>
          <p class="small muted">পড়ে আর খেলে যত জেম পাও, তত XP পায় তোমার ক্যারেক্টার।</p></div>`
    : `<div class="ch-info"><h1>তোমার ক্যারেক্টার বেছে নাও</h1><p>প্রথমে মুখ কেনো — তারপর শরীর, হাত-পা, পোশাক। প্রতিটা অংশে ৫টা লেভেল খোলে; লেভেল যত বাড়ে, খেলার জেমে তত বোনাস আর হিন্ট।</p></div>`}</section>
      <section class="gz-panel ch-daily"><div><b>🎁 আজকের উপহার</b><small>${v.daily.got ? `নেওয়া হয়েছে · টানা ${toBn(v.daily.streak)} দিন` : `টানা নিলে বাড়ে — আজ ${toBn(10 * Math.min(7, v.daily.streak + 1))} XP`}</small></div>${v.daily.got ? '<span class="chip ok">✓</span>' : `<button type="button" class="sq-btn hot" id="chGift" ${mine ? '' : 'disabled title="আগে একটা ক্যারেক্টার কেনো"'}>নাও</button>`}</section>
      <section class="gz-panel"><h3>এই সপ্তাহের মিশন</h3>${v.missions.map((m) => `<div class="bt-mis ${m.done ? 'got' : ''}"><span class="grow"><b>${m.done ? '✅ ' : ''}${esc(m.label)}</b><i class="ch-bar"><u style="width:${(m.have / m.goal) * 100}%"></u></i></span><em>${toBn(m.have)}/${toBn(m.goal)}<br>+${toBn(m.xp)} XP</em></div>`).join('')}</section>
      <section><div class="ch-h"><h3>সব ক্যারেক্টার</h3><span class="gz-gem-n">💎 ${toBn(v.balance)}</span></div>
        ${v.chars.length ? `<div class="ch-grid">${v.chars.map(card).join('')}</div>` : '<p class="muted center">শিগগিরই নতুন ক্যারেক্টার আসছে!</p>'}</section>
      <a class="btn ghost block" href="#/battle">← গেম জোন</a></div>`;
    fillPics(ctx.S, root);
    const run = async (d, done) => { if (await load(d)) { if (done) { toast(done, 'ok'); sound('win'); } draw(); } };
    $$('[data-buy]', root).forEach((b) => { b.onclick = () => run({ do: 'charBuy', char: b.dataset.buy }, 'কেনা হয়েছে!'); });
    $$('[data-wear]', root).forEach((b) => { b.onclick = () => run({ do: 'charEquip', char: b.dataset.wear }, 'পরানো হয়েছে'); });
    if ($('#chBoost')) $('#chBoost').onclick = () => run({ do: 'charBoost', char: mine.id }, 'লেভেল বেড়েছে!');
    if ($('#chAwake')) $('#chAwake').onclick = () => run({ do: 'charAwaken', char: mine.id }, '★ জেগে উঠেছে!');
    if ($('#chGift')) $('#chGift').onclick = () => run({ do: 'charGift' }, 'উপহার নেওয়া হয়েছে');
    if ($('#chShare')) $('#chShare').onclick = () => shareCard(ctx, mine);
  };
  draw();
}

// a card of the character to keep or share
async function shareCard(ctx, c) {
  const src = await picOf(ctx.S, { id: c.id, st: c.st, awake: c.awake });
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d');
  const font = "'Hind Siliguri', 'Noto Sans Bengali', sans-serif";
  try { await document.fonts.load(`700 60px ${font}`); } catch (e) { /* system font */ }
  g.fillStyle = '#0b1122'; g.fillRect(0, 0, 1080, 1350);
  const rc = (RARE[c.rarity] || RARE.common)[1];
  g.strokeStyle = rc; g.lineWidth = 14; g.strokeRect(40, 40, 1000, 1270);
  if (src) { const im = new Image(); im.src = src; await new Promise((r) => { im.onload = r; im.onerror = r; }); const h = 820; const w = (im.width / (im.height || 1)) * h; g.drawImage(im, 540 - w / 2, 120, w, h); }
  const line = (t, y, size, color = '#fff') => { g.font = `700 ${size}px ${font}`; g.fillStyle = color; g.textAlign = 'center'; g.fillText(t, 540, y, 940); };
  line(c.name, 1030, 72);
  line(`লেভেল ${toBn(c.lvl)} · বোনাস ${toBn(c.bonus)}% · হিন্ট ${toBn(c.per100)}${c.awake ? ' · ★ জাগ্রত' : ''}`, 1110, 42, rc);
  line(`${esc(ctx.name || '')} · Orbit Academy গেম জোন`, 1190, 36, '#cbd5ff');
  line('orbitacademyonline.com', 1270, 32, '#ff9f1c');
  cv.toBlob(async (b) => {
    const f = new File([b], 'orbit-character.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: c.name }); return; } } catch (e) { return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'orbit-character.png'; a.click();
  }, 'image/png');
}
