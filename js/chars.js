// The game's characters for a student (#/battle/chars): the one worn in a big showcase with its look of this
// level, the next look, the road of all 20 levels, the four pieces of gear, the milestones, the daily gift,
// the week's missions and a card to share. The rules and the gems: functions/chars.js.
import { $, $$, esc, toBn, toast } from './ui.js';
import { sound } from './sound.js';

const RARE = { common: ['সাধারণ', '#94a3b8'], rare: ['বিরল', '#38bdf8'], legend: ['কিংবদন্তি', '#f59e0b'] };
const SKILL = { time: ['⏱', 'বাড়তি সময়', '+৩০ সেকেন্ড প্রশ্ন ধরে রাখা, 1v1-এ আরেকবার +১০ সে.'], shield: ['🛡️', 'শিল্ড', 'খেলায় একটা ভুল মাফ'], sharp: ['🎯', 'তীক্ষ্ণ', 'প্রতি খেলায় +১ হিন্ট'] };
const GEAR = {
  watch: ['⌚', 'ঘড়ি', (n) => `প্রশ্ন ধরে রাখার সময় +${toBn(n * 3)} সে.${n >= 5 ? ' · 1v1-এ আরেকবার +১০ সে.' : ''}`],
  glass: ['👓', 'চশমা', (n) => `প্রতি ১০০ প্রশ্নে +${toBn(Math.floor(n / 3))} হিন্ট (লেভেল ৩, ৬, ৯-এ বাড়ে)`],
  armor: ['🛡️', 'বর্ম', (n) => `প্রতি খেলায় ${toBn(n >= 2 ? Math.floor((n + 2) / 4) : 0)}টি ভুল মাফ (লেভেল ২, ৬, ১০-এ বাড়ে)`],
  boots: ['👟', 'জুতা', (n) => `খেলার জেমে +${toBn(n)}% বোনাস`],
};
const MILES = [[5, '১ম ক্ষমতা'], [10, '২য় ক্ষমতা'], [15, '💥 সুপার মোড'], [20, '👑 জাগরণ']];
const pad = (n) => String(n).padStart(2, '0');

// the catalog and the pictures (one a level), kept while the app is open
let cat = null;
const catalog = (S) => (cat = cat || S.list('characters', 'published', true).then((l) => Object.fromEntries(l.map((c) => [c.id, c]))).catch(() => ({})));
const art = new Map();
export async function picOf(S, ch) {
  if (!ch || !(ch.lvl > 0)) return '';
  const c = (await catalog(S))[ch.id];
  if (!c) return '';
  const L = Math.min(20, ch.lvl);
  // pictures served with the site (the first characters), or uploaded by the owner (charArt/ID_L)
  if (c.base) return `${c.base}lv${pad(L)}.webp`;
  const k = `${ch.id}_${L}`;
  if (!art.has(k)) art.set(k, S.getOne('charArt', k).then((x) => (x && x.img) || '').catch(() => ''));
  return art.get(k);
}
// put the pictures into every [data-ch] place: data-ch="id|level"
export function fillPics(S, root) {
  $$('[data-ch]', root).forEach(async (el) => {
    const [id, lvl] = el.dataset.ch.split('|');
    const src = await picOf(S, { id, lvl: Number(lvl) });
    if (src) { el.style.backgroundImage = `url('${src}')`; el.classList.add('has-ch'); }
  });
}
export const chAttr = (ch) => (ch && ch.lvl > 0 ? ` data-ch="${esc(ch.id)}|${ch.lvl}"` : '');

export async function charPage(root, ctx, here) {
  let v;
  let sel = ''; // the character on show (the one worn, or one looked at)
  const load = async (d) => { try { v = await ctx.S.battle(d); return true; } catch (e) { toast(e.message, 'bad'); return false; } };
  if (!(await load({ do: 'charList' })) || !here()) return;
  const draw = () => {
    const c = v.chars.find((x) => x.id === sel) || v.chars.find((x) => x.id === v.equip) || v.chars[0];
    if (!c) { root.innerHTML = '<div class="ch-page"><div class="ch-hero ch-empty"><h1>শিগগিরই নতুন ক্যারেক্টার আসছে!</h1></div><a class="btn ghost block" href="#/battle">← গেম জোন</a></div>'; return; }
    sel = c.id;
    const [rn, rc] = RARE[c.rarity] || RARE.common;
    const owned = c.lvl > 0;
    const L = Math.max(1, c.lvl);
    const look = (l) => c.looks[l - 1] || `লেভেল ${toBn(l)}`;
    const nextMile = MILES.find(([m]) => m > c.lvl);
    const k = c.kit;
    const skills = [c.skill1, c.skill2].map((s, i) => ({ s, on: c.lvl >= (i ? 10 : 5) }));
    root.innerHTML = `<div class="ch-page" style="--rc:${rc}">
      <div class="ch-wallet"><span>💎 <b>${toBn(v.balance)}</b> জেম</span><span>🔷 <b>${toBn(v.shard)}</b> জ্ঞান-শার্ড</span><span>⭐ <b>${toBn(v.star)}</b> তারকা-শার্ড</span></div>
      ${v.chars.length > 1 ? `<div class="ch-pick">${v.chars.map((x) => `<button type="button" class="${x.id === c.id ? 'on' : ''}" data-sel="${esc(x.id)}" style="--rc:${(RARE[x.rarity] || RARE.common)[1]}"><i${chAttr({ id: x.id, lvl: Math.max(1, x.lvl) })} class="${x.lvl ? '' : 'locked'}"></i><span>${esc(x.name)}</span><small>${x.lvl ? `লেভেল ${toBn(x.lvl)}` : '🔒'}</small></button>`).join('')}</div>` : ''}
      <section class="ch-hero">
        <div class="ch-stage ${c.lvl >= 20 ? 'awake' : ''} ${owned ? '' : 'locked'}"><div class="ch-big"${chAttr({ id: c.id, lvl: L })}></div><span class="ch-lv">LV. ${toBn(L)}</span></div>
        <div class="ch-info"><span class="ch-rare">${rn} · ${c.gender === 'f' ? 'মেয়ে' : 'ছেলে'}${c.lvl >= 20 ? ' · 👑 জাগ্রত' : ''}</span>${c.power > 1 ? `<span class="ch-power">⚡ ${toBn(c.power)}× শক্তি — সব সুবিধা ${toBn(c.power)} গুণ</span>` : ''}<h1>${esc(c.name)}</h1><p class="ch-look">${esc(look(L))}</p>${c.desc ? `<p class="small muted">${esc(c.desc)}</p>` : ''}
          <ul class="ch-pow"><li><b>💎 +${toBn(owned ? c.bonus : c.bonusPer)}%</b><span>${owned ? 'খেলার জেমে বোনাস' : 'লেভেল ১-এ জেম বোনাস'}</span></li><li><b>💡 ${toBn(c.per100)}</b><span>হিন্ট / ১০০ প্রশ্ন</span></li><li><b>🛡️ ${toBn(k.shields)}</b><span>ভুল মাফ / খেলা</span></li></ul>
          <div class="ch-miles">${MILES.map(([m, t]) => `<span class="${c.lvl >= m ? 'got' : ''}"><b>${toBn(m)}</b>${t}</span>`).join('')}</div>
          <div class="ch-btns">${!owned ? `<button type="button" class="sq-btn hot big" id="chUnlock">🔓 আনলক করো · 💎 ${toBn(c.unlock)}</button>`
            : `${c.lvl < 20 ? `<button type="button" class="sq-btn hot big" id="chLevel">⬆ লেভেল ${toBn(c.lvl + 1)} · 💎 ${toBn(c.next)}</button>` : ''}${c.id !== v.equip ? '<button type="button" class="sq-btn line" id="chWear">পরো</button>' : '<span class="chip ok">পরানো আছে</span>'}<button type="button" class="sq-btn line" id="chShare">ছবি শেয়ার</button>`}</div>
          ${owned && nextMile ? `<p class="ch-goal">🎯 আর ${toBn(nextMile[0] - c.lvl)} লেভেল পরে: <b>${nextMile[1]}</b></p>` : ''}</div>
        ${owned && c.lvl < 20 ? `<div class="ch-next"><small>পরের লুক</small><div class="ch-mini"${chAttr({ id: c.id, lvl: c.lvl + 1 })}></div><b>${esc(look(c.lvl + 1))}</b></div>` : ''}
      </section>
      <section class="gz-panel"><h3>বিশেষ ক্ষমতা</h3><div class="ch-skills">${skills.map(({ s, on }, i) => `<div class="${on ? 'on' : ''}"><b>${SKILL[s][0]} ${SKILL[s][1]}</b><small>${SKILL[s][2]}</small><em>${on ? '✓ চালু' : `লেভেল ${toBn(i ? 10 : 5)}-এ খুলবে`}</em></div>`).join('')}<div class="${c.lvl >= 15 ? 'on' : ''}"><b>💥 সুপার মোড</b><small>টানা ৫টা ঠিক হলে পরের ৩টা ঠিক উত্তরে দ্বিগুণ পয়েন্ট (1v1) বা +১ জেম করে (স্কোয়াড)</small><em>${c.lvl >= 15 ? '✓ চালু' : 'লেভেল ১৫-এ খুলবে'}</em></div></div></section>
      ${owned ? `<section class="gz-panel"><h3>গিয়ার <small>· ক্যারেক্টারের লেভেলের অর্ধেক পর্যন্ত (এখন ${toBn(c.gearCap)})</small></h3><div class="ch-gear">${Object.entries(GEAR).map(([g, [icn, name, eff]]) => { const n = c.gear[g]; const nx = c.gearNext[g]; return `<div class="ch-g"><span class="ch-g-ic">${icn}</span><b>${name} <em>লেভেল ${toBn(n)}/১০</em></b><i class="ch-bar"><u style="width:${n * 10}%"></u></i><small>${eff(n)}</small>${nx ? `<button type="button" class="sq-btn line" data-gear="${g}" ${n >= c.gearCap ? 'disabled' : ''}>${n >= c.gearCap ? 'ক্যারেক্টারের লেভেল বাড়াও' : `⬆ 🔷 ${toBn(nx.shard)} · 💎 ${toBn(nx.gems)}${nx.star ? ` · ⭐ ${toBn(nx.star)}` : ''}`}</button>` : '<span class="chip ok">সর্বোচ্চ</span>'}</div>`; }).join('')}</div><p class="small muted">🔷 জ্ঞান-শার্ড আসে প্রশ্ন ঠিক করে: খেলায় প্রতিটা ঠিক উত্তরে ১টা, প্র্যাকটিসে প্রতি ২টা জেমে ১টা। ⭐ তারকা-শার্ড আসে মিশন, স্কোয়াড জয় আর ৭ দিনের টানা উপহারে।</p></section>` : ''}
      <section class="gz-panel"><h3>২০ লেভেলের রোডম্যাপ</h3><div class="ch-road">${Array.from({ length: 20 }, (_, i) => i + 1).map((l) => `<div class="ch-step ${c.lvl >= l ? 'got' : ''} ${l === c.lvl ? 'now' : ''} ${l % 5 === 0 ? 'mile' : ''}"><div class="ch-thumb"${chAttr({ id: c.id, lvl: l })}></div><b>LV. ${toBn(l)}</b><small>${esc(look(l))}</small><em>${l === 1 ? `💎 ${toBn(c.unlock)}` : `💎 ${toBn(c.cost[l - 2])}`}</em></div>`).join('')}</div></section>
      <section class="gz-panel ch-daily"><div><b>🎁 আজকের উপহার</b><small>${v.daily.got ? `নেওয়া হয়েছে · টানা ${toBn(v.daily.streak)} দিন` : `আজ ${toBn(10 * Math.min(7, v.daily.streak + 1))}টি জ্ঞান-শার্ড${v.daily.streak + 1 >= 7 ? ' + ১ তারকা-শার্ড' : ''} · টানা নিলে বাড়ে`}</small></div>${v.daily.got ? '<span class="chip ok">✓</span>' : '<button type="button" class="sq-btn hot" id="chGift">নাও</button>'}</section>
      <section class="gz-panel"><h3>এই সপ্তাহের মিশন</h3>${v.missions.map((m) => `<div class="bt-mis ${m.done ? 'got' : ''}"><span class="grow"><b>${m.done ? '✅ ' : ''}${esc(m.label)}</b><i class="ch-bar"><u style="width:${(m.have / m.goal) * 100}%"></u></i></span><em>${toBn(m.have)}/${toBn(m.goal)}<br>+${toBn(m.star)} ⭐</em></div>`).join('')}</section>
      <a class="btn ghost block" href="#/battle">← গেম জোন</a></div>`;
    fillPics(ctx.S, root);
    const run = async (d, done) => { if (await load(d)) { if (done) { toast(done, 'ok'); sound('win'); } draw(); } };
    $$('[data-sel]', root).forEach((b) => { b.onclick = () => { sel = b.dataset.sel; draw(); }; });
    if ($('#chUnlock')) $('#chUnlock').onclick = () => run({ do: 'charUnlock', char: c.id }, `${c.name} তোমার!`);
    if ($('#chLevel')) $('#chLevel').onclick = () => run({ do: 'charLevel', char: c.id }, `লেভেল ${toBn(c.lvl + 1)}: ${look(c.lvl + 1)}!`);
    if ($('#chWear')) $('#chWear').onclick = () => run({ do: 'charEquip', char: c.id }, 'পরানো হয়েছে');
    if ($('#chGift')) $('#chGift').onclick = () => run({ do: 'charGift' }, 'উপহার নেওয়া হয়েছে');
    if ($('#chShare')) $('#chShare').onclick = () => shareCard(ctx, c);
    $$('[data-gear]', root).forEach((b) => { b.onclick = () => run({ do: 'charGear', char: c.id, gear: b.dataset.gear }, `${GEAR[b.dataset.gear][1]} উন্নত হয়েছে!`); });
  };
  draw();
}

// a card of the character to keep or share
async function shareCard(ctx, c) {
  const src = await picOf(ctx.S, { id: c.id, lvl: c.lvl });
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d');
  const font = "'Hind Siliguri', 'Noto Sans Bengali', sans-serif";
  try { await document.fonts.load(`700 60px ${font}`); } catch (e) { /* system font */ }
  g.fillStyle = '#0b1122'; g.fillRect(0, 0, 1080, 1350);
  const rc = (RARE[c.rarity] || RARE.common)[1];
  g.strokeStyle = rc; g.lineWidth = 14; g.strokeRect(40, 40, 1000, 1270);
  if (src) { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; await new Promise((r) => { im.onload = r; im.onerror = r; }); const h = 860; const w = (im.width / (im.height || 1)) * h; if (im.width) g.drawImage(im, 540 - w / 2, 90, w, h); }
  const line = (t, y, size, color = '#fff') => { g.font = `700 ${size}px ${font}`; g.fillStyle = color; g.textAlign = 'center'; g.fillText(t, 540, y, 940); };
  line(`${c.name} · LV. ${toBn(c.lvl)}`, 1030, 70);
  line(`${c.looks[c.lvl - 1] || ''} · বোনাস ${toBn(c.bonus)}% · হিন্ট ${toBn(c.per100)}`, 1110, 40, rc);
  line(`${ctx.name || ''} · Orbit Academy গেম জোন`, 1190, 36, '#cbd5ff');
  line('orbitacademyonline.com', 1270, 32, '#ff9f1c');
  cv.toBlob(async (b) => {
    if (!b) return;
    const f = new File([b], 'orbit-character.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: c.name }); return; } } catch (e) { return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'orbit-character.png'; a.click();
  }, 'image/png');
}
