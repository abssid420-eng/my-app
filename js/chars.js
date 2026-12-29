// The game's characters for a student (#/battle/chars), as a game's character select: the one on show with its
// look of this level and its stats, the other heroes, the milestones, the skills, the gear, the 20-level road,
// the daily drop, the week's missions and a card to share. The rules and the gems: functions/chars.js.
// Game words stay in English on purpose (EPIC, LEGENDARY, LEVEL UP …): students know them from their games.
import { $, $$, esc, toBn, toast } from './ui.js';
import { sound } from './sound.js';
import { defaultCurriculum } from './curriculum.js';
import { liveStreak, flame } from './streak.js';

// subject id → its name (both levels; the same id is the same subject)
let SUBJ = null;
export const subjName = (id) => {
  if (!SUBJ) { SUBJ = {}; for (const lv of Object.values(defaultCurriculum().levels)) for (const s of lv.subjects) SUBJ[s.id] = SUBJ[s.id] || s.name; }
  return SUBJ[id] || id;
};

// rarity as games call it; a character with power 4 is MYTHIC whatever its rarity
const TIER = { common: ['EPIC', '#a855f7'], rare: ['LEGENDARY', '#f59e0b'], legend: ['MYTHIC', '#ef4444'] };
const tierOf = (c) => (c.power >= 4 ? TIER.legend : TIER[c.rarity] || TIER.common);
const SKILL = { time: ['⏱', 'TIME WARP', 'প্রশ্ন ধরে রাখার সময় +৩০ সে., 1v1-এ আরেকবার +১০ সে.'], shield: ['🛡️', 'IRON SHIELD', 'খেলায় একটা ভুল মাফ'], sharp: ['🎯', 'SHARP EYE', 'প্রতি খেলায় +১ হিন্ট'] };
const GEAR = {
  watch: ['⌚', 'CHRONO WATCH', (n) => `প্রশ্ন ধরে রাখার সময় +${toBn(n * 3)} সে.${n >= 5 ? ' · 1v1-এ আরেকবার +১০ সে.' : ''}`],
  glass: ['👓', 'VISOR', (n) => `প্রতি ১০০ প্রশ্নে +${toBn(Math.floor(n / 3))} হিন্ট (লেভেল ৩, ৬, ৯-এ বাড়ে)`],
  armor: ['🛡️', 'ARMOR', (n) => `প্রতি খেলায় ${toBn(n >= 2 ? Math.floor((n + 2) / 4) : 0)}টি ভুল মাফ (লেভেল ২, ৬, ১০-এ বাড়ে)`],
  boots: ['👟', 'BOOTS', (n) => `খেলার জেমে +${toBn(n)}% বোনাস`],
};
const MILES = [[5, 'SKILL 1'], [10, 'SKILL 2'], [15, 'SUPER MODE'], [20, 'AWAKEN']];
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

// a stat as a bar, like a game's character screen
const stat = (icon, label, val, shown, max, hint) => `<div class="hq-stat" title="${esc(hint)}"><em>${icon}</em><b>${shown}</b><span>${label}</span><i><u style="width:${Math.max(3, Math.min(100, (val / max) * 100))}%"></u></i></div>`;

// the hero on the stage, like a game's character screen:
// - with 8 turn pictures (img/characters/<id>/turn/tN/a000…a315.webp, N = look tier) the finger turns the hero all the way round, front and back
// - without them the hero leans in 3D after the finger
const ANG = ['000', '045', '090', '135', '180', '225', '270', '315'];
// the 360° turn of the level on screen, in the clothes of that level: its own set turn/lvNN/, or for the
// levels 5, 10, 15 and 20 the set made first for them (turn/t1..t4/). A level without its own set keeps
// its own picture and leans, so a turn never shows clothes from another level.
const turnSets = (base, L) => {
  if (!base) return [];
  const own = ANG.map((a) => `${base}turn/lv${String(L).padStart(2, '0')}/a${a}.webp`);
  return L % 5 === 0 ? [own, ANG.map((a) => `${base}turn/t${L / 5}/a${a}.webp`)] : [own];
};
const okImg = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(true); i.onerror = () => r(false); i.src = u; });
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function lean(art) {
  if (still()) return;
  art.classList.add('tilt');
  const set = (x, y) => { art.style.setProperty('--ry', `${(x * 34).toFixed(1)}deg`); art.style.setProperty('--rx', `${(-y * 12).toFixed(1)}deg`); art.style.setProperty('--gx', `${(50 + x * 90).toFixed(0)}%`); };
  const move = (e) => { const r = art.getBoundingClientRect(); set(Math.max(-.5, Math.min(.5, (e.clientX - r.left) / r.width - .5)), Math.max(-.5, Math.min(.5, (e.clientY - r.top) / r.height - .5))); };
  art.addEventListener('pointermove', move);
  ['pointerleave', 'pointerup', 'pointercancel'].forEach((ev) => art.addEventListener(ev, () => set(0, 0)));
}
export async function stage(S, art, c, L) {
  if (!art) return;
  let urls = null;
  for (const set of turnSets(((await catalog(S))[c.id] || {}).base, L)) {
    if ((await okImg(set[0])) && (await Promise.all(set.slice(1).map(okImg))).every(Boolean)) { urls = set; break; }
  }
  if (!urls) { if (art.isConnected) lean(art); return; }
  if (!art.isConnected) return;
  art.classList.add('spin');
  const box = document.createElement('div');
  box.className = 'hq-spin';
  box.innerHTML = `<img alt="${esc(c.name)}" draggable="false" src="${urls[0]}"><button type="button" class="hq-turn l" data-turn="-1" aria-label="বাঁয়ে ঘোরাও">⟲</button><button type="button" class="hq-turn r" data-turn="1" aria-label="ডানে ঘোরাও">⟳</button><span class="hq-hint">◀ টেনে ৩৬০° ঘোরাও ▶</span>`;
  art.querySelector('.hq-img').after(box);
  const im = box.querySelector('img');
  let f = 0, auto = 0, sx = 0, sf = 0, down = false;
  const show = (n) => { f = ((n % 8) + 8) % 8; im.src = urls[f]; };
  const stop = () => { if (auto) { clearInterval(auto); auto = 0; } };
  // one slow turn when the hero comes on, then it waits for the finger
  if (!still()) auto = setInterval(() => { show(f + 1); if (!f || !art.isConnected) stop(); }, 280);
  box.querySelectorAll('[data-turn]').forEach((b) => { b.onclick = () => { stop(); show(f + Number(b.dataset.turn)); }; });
  art.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; stop(); down = true; sx = e.clientX; sf = f; art.classList.add('held'); try { art.setPointerCapture(e.pointerId); } catch {} });
  art.addEventListener('pointermove', (e) => { if (down) show(sf + Math.round((e.clientX - sx) / 26)); });
  ['pointerup', 'pointercancel'].forEach((ev) => art.addEventListener(ev, () => { down = false; art.classList.remove('held'); }));
}

export async function charPage(root, ctx, here) {
  let v;
  let sel = ''; // the character on show (the one worn, or one looked at)
  const load = async (d) => { try { v = await ctx.S.battle(d); return true; } catch (e) { toast(e.message, 'bad'); return false; } };
  if (!(await load({ do: 'charList' })) || !here()) return;
  const draw = () => {
    const c = v.chars.find((x) => x.id === sel) || v.chars.find((x) => x.id === v.equip) || v.chars[0];
    if (!c) { root.innerHTML = '<div class="ch-page"><div class="hq-hero hq-empty"><h1>NEW HEROES COMING SOON</h1><p>শিগগিরই নতুন ক্যারেক্টার আসছে!</p></div><a class="btn ghost block" href="#/battle">← গেম জোন</a></div>'; return; }
    sel = c.id;
    const [tier, rc] = tierOf(c);
    const owned = c.lvl > 0;
    const L = Math.max(1, c.lvl);
    const look = (l) => c.looks[l - 1] || `LEVEL ${l}`;
    const nextMile = MILES.find(([m]) => m > c.lvl);
    const k = c.kit;
    const P = c.power || 1;
    const skills = [c.skill1, c.skill2].map((s, i) => ({ s, on: c.lvl >= (i ? 10 : 5), at: i ? 10 : 5 }));
    root.innerHTML = `<div class="ch-page hq" style="--rc:${rc}">
      <div class="hq-wallet"><span>💎 <b>${toBn(v.balance)}</b><small>GEMS</small></span><span>🔷 <b>${toBn(v.shard)}</b><small>SHARDS</small></span><span>⭐ <b>${toBn(v.star)}</b><small>STAR SHARDS</small></span></div>
      ${v.chars.length > 1 ? `<div class="hq-roster">${v.chars.map((x) => { const [t, col] = tierOf(x); return `<button type="button" class="${x.id === c.id ? 'on' : ''} ${x.lvl ? '' : 'locked'}" data-sel="${esc(x.id)}" style="--rc:${col}"><i${chAttr({ id: x.id, lvl: Math.max(1, x.lvl) })}></i><span>${esc(x.name)}</span><small>${t} · ${x.lvl ? `LV.${toBn(x.lvl)}` : '🔒'}</small></button>`; }).join('')}</div>` : ''}
      <section class="hq-hero">
        <div class="hq-bg" aria-hidden="true"><b>${tier}</b><b>${tier}</b></div>
        <div class="hq-art ${c.lvl >= 20 ? 'awake' : ''} ${owned ? '' : 'locked'}">
          <div class="hq-glow"></div><div class="hq-img"${chAttr({ id: c.id, lvl: L })}></div>
          <span class="hq-tier">${tier}</span><span class="hq-lv"><small>LV</small>${toBn(L)}</span>
          ${owned && c.lvl < 20 ? `<div class="hq-next"><small>NEXT LOOK</small><div class="hq-mini"${chAttr({ id: c.id, lvl: c.lvl + 1 })}></div><b>${esc(look(c.lvl + 1))}</b></div>` : ''}
        </div>
        <div class="hq-info">
          <div class="hq-tags"><span class="hq-chip">${c.gender === 'f' ? '♀ HEROINE' : '♂ HERO'}</span>${P > 1 ? `<span class="hq-chip hot">⚡ x${toBn(P)} POWER</span>` : ''}${c.lvl >= 20 ? '<span class="hq-chip gold">👑 AWAKENED</span>' : ''}${c.id === v.equip && owned ? '<span class="hq-chip ok">✔ EQUIPPED</span>' : ''}</div>
          <h1 class="hq-name">${esc(c.name)}</h1>
          <p class="hq-look">${esc(look(L))}</p>
          ${c.desc ? `<p class="hq-desc">${esc(c.desc)}</p>` : ''}
          ${(c.subj || []).length ? `<p class="hq-subj"><b>SUBJECT POWER +${toBn(20 * P)}%</b> ${c.subj.map((x) => `<span class="hq-subj-n">${esc(subjName(x))}</span>`).join(' ')} <small>এই বিষয়ের ১v১ আর স্কোয়াড রুমে জেতা জেমে বাড়তি</small></p>` : ''}
          <div class="hq-stats">
            ${stat('💎', 'GEM BONUS', owned ? c.bonus : c.bonusPer * P, `+${toBn(owned ? c.bonus : c.bonusPer * P)}%`, 100, 'খেলায় জেতা জেমে বাড়তি')}
            ${stat('💡', 'HINTS', c.per100, `${toBn(c.per100)}/১০০`, 20, 'প্রতি ১০০ প্রশ্নে কতটা ভুল অপশন কাটা যাবে')}
            ${stat('🛡️', 'SHIELDS', k.shields, toBn(k.shields), 12, 'প্রতি খেলায় কতটা ভুল মাফ')}
            ${stat('⚡', 'POWER', P, `x${toBn(P)}`, 4, 'সব সুবিধা কত গুণ')}
          </div>
          <div class="hq-track">${MILES.map(([m, t]) => `<span class="${c.lvl >= m ? 'got' : ''}"><i>${toBn(m)}</i><small>${t}</small></span>`).join('')}<u style="width:${Math.min(100, ((L - 1) / 19) * 100)}%"></u></div>
          <div class="hq-btns">${!owned ? `<button type="button" class="hq-btn" id="chUnlock">UNLOCK <em>💎 ${toBn(c.unlock)}</em></button>`
            : `${c.lvl < 20 ? `<button type="button" class="hq-btn" id="chLevel">LEVEL UP → ${toBn(c.lvl + 1)} <em>💎 ${toBn(c.next)}</em></button>` : '<span class="hq-max">MAX LEVEL 👑</span>'}${c.id !== v.equip ? '<button type="button" class="hq-btn line" id="chWear">EQUIP</button>' : ''}<button type="button" class="hq-btn line" id="chShare">SHARE</button>`}</div>
          ${owned && nextMile ? `<p class="hq-goal">🎯 আর ${toBn(nextMile[0] - c.lvl)} লেভেল পরে: <b>${nextMile[1]}</b></p>` : ''}
        </div>
      </section>
      <section class="gz-panel hq-sec"><h3>SKILLS</h3><div class="ch-skills">${skills.map(({ s, on, at }) => `<div class="${on ? 'on' : ''}"><b>${SKILL[s][0]} ${SKILL[s][1]}</b><small>${SKILL[s][2]}${P > 1 ? ` · x${toBn(P)}` : ''}</small><em>${on ? '✔ ACTIVE' : `🔒 LV.${toBn(at)}`}</em></div>`).join('')}<div class="${c.lvl >= 15 ? 'on' : ''}"><b>💥 SUPER MODE</b><small>টানা ৫টা ঠিক হলে পরের ৩টা ঠিক উত্তরে দ্বিগুণ পয়েন্ট (1v1) বা +১ জেম করে (স্কোয়াড)</small><em>${c.lvl >= 15 ? '✔ ACTIVE' : '🔒 LV.১৫'}</em></div></div></section>
      ${owned ? `<section class="gz-panel hq-sec"><h3>GEAR <small>· ক্যারেক্টারের লেভেলের অর্ধেক পর্যন্ত (এখন ${toBn(c.gearCap)})</small></h3><div class="ch-gear">${Object.entries(GEAR).map(([g, [icn, name, eff]]) => { const n = c.gear[g]; const nx = c.gearNext[g]; return `<div class="ch-g"><span class="ch-g-ic">${icn}</span><b>${name} <em>LV.${toBn(n)}/১০</em></b><i class="ch-bar"><u style="width:${n * 10}%"></u></i><small>${eff(n)}</small>${nx ? `<button type="button" class="sq-btn line" data-gear="${g}" ${n >= c.gearCap ? 'disabled' : ''}>${n >= c.gearCap ? 'আগে ক্যারেক্টারের LEVEL UP' : `UPGRADE · 🔷 ${toBn(nx.shard)} · 💎 ${toBn(nx.gems)}${nx.star ? ` · ⭐ ${toBn(nx.star)}` : ''}`}</button>` : '<span class="chip ok">MAX</span>'}</div>`; }).join('')}</div><p class="small muted">🔷 SHARDS আসে প্রশ্ন ঠিক করে: খেলায় প্রতিটা ঠিক উত্তরে ১টা, প্র্যাকটিসে প্রতি ২টা জেমে ১টা। ⭐ STAR SHARDS আসে মিশন, স্কোয়াড জয় আর ৭ দিনের টানা ডেইলি ড্রপে।</p></section>` : ''}
      <section class="gz-panel hq-sec"><h3>ROADMAP · LV.১ → ২০</h3><div class="ch-road">${Array.from({ length: 20 }, (_, i) => i + 1).map((l) => `<div class="ch-step ${c.lvl >= l ? 'got' : ''} ${l === c.lvl ? 'now' : ''} ${l % 5 === 0 ? 'mile' : ''}"><div class="ch-thumb"${chAttr({ id: c.id, lvl: l })}></div><b>LV.${toBn(l)}</b><small>${esc(look(l))}</small><em>💎 ${toBn(l === 1 ? c.unlock : c.cost[l - 2])}</em></div>`).join('')}</div></section>
      <section class="gz-panel ch-daily hq-sec"><div><b>🎁 DAILY DROP</b><small>${v.daily.got ? `নেওয়া হয়েছে · STREAK ${toBn(v.daily.streak)}` : `আজ ${toBn(10 * Math.min(7, v.daily.streak + 1))}টি SHARDS${v.daily.streak + 1 >= 7 ? ' + ১ STAR SHARD' : ''} · টানা নিলে বাড়ে`}</small></div>${v.daily.got ? '<span class="chip ok">✔</span>' : '<button type="button" class="hq-btn sm" id="chGift">CLAIM</button>'}</section>
      <section class="gz-panel hq-sec"><h3>WEEKLY MISSIONS</h3>${v.missions.map((m) => `<div class="bt-mis ${m.done ? 'got' : ''}"><span class="grow"><b>${m.done ? '✅ ' : ''}${esc(m.label)}</b><i class="ch-bar"><u style="width:${(m.have / m.goal) * 100}%"></u></i></span><em>${toBn(m.have)}/${toBn(m.goal)}<br>+${toBn(m.star)} ⭐</em></div>`).join('')}</section>
      <a class="btn ghost block" href="#/battle">← গেম জোন</a></div>`;
    fillPics(ctx.S, root);
    stage(ctx.S, root.querySelector('.hq-art'), c, L);
    // the road strip (phones) opens at the level the hero is on now
    const now = root.querySelector('.ch-step.now');
    if (now && now.parentElement.scrollWidth > now.parentElement.clientWidth) now.parentElement.scrollLeft = now.offsetLeft - now.parentElement.offsetLeft - 12;
    const run = async (d, done, big) => {
      if (!(await load(d))) return;
      if (done) { toast(done, 'ok'); sound('win'); }
      draw();
      if (big) celebrate(root, ctx, { ...big, share: () => { const now = (v.chars || []).find((x) => x.id === big.id); if (now) shareCard(ctx, now); } });
    };
    $$('[data-sel]', root).forEach((b) => { b.onclick = () => { sel = b.dataset.sel; draw(); }; });
    if ($('#chUnlock')) $('#chUnlock').onclick = () => run({ do: 'charUnlock', char: c.id }, `${c.name} তোমার!`, { title: 'UNLOCKED!', id: c.id, lvl: 1, sub: look(1) });
    if ($('#chLevel')) $('#chLevel').onclick = () => run({ do: 'charLevel', char: c.id }, '', { title: `LEVEL ${c.lvl + 1}!`, id: c.id, lvl: c.lvl + 1, sub: look(c.lvl + 1) });
    if ($('#chWear')) $('#chWear').onclick = () => run({ do: 'charEquip', char: c.id }, 'EQUIPPED');
    if ($('#chGift')) $('#chGift').onclick = () => run({ do: 'charGift' }, 'DAILY DROP নেওয়া হয়েছে');
    if ($('#chShare')) $('#chShare').onclick = () => shareCard(ctx, c);
    $$('[data-gear]', root).forEach((b) => { b.onclick = () => run({ do: 'charGear', char: c.id, gear: b.dataset.gear }, `${GEAR[b.dataset.gear][1]} UPGRADED!`); });
  };
  draw();
}

// the moment of a new level: the new look, large, for a second and a half
async function celebrate(root, ctx, x) {
  const el = document.createElement('div');
  el.className = 'hq-boom';
  el.innerHTML = `<div class="hq-boom-in"><div class="hq-boom-img"${chAttr({ id: x.id, lvl: x.lvl })}></div><b>${esc(x.title)}</b><small>${esc(x.sub || '')}</small>
    ${x.share ? '<button type="button" class="hq-btn hq-boom-share">📤 SHARE — বন্ধুদের দেখাও</button>' : ''}</div>`;
  document.body.appendChild(el);
  fillPics(ctx.S, el);
  // a tap anywhere closes it; the share button shares first (a moment of pride is when people share)
  el.onclick = (e) => { if (x.share && e.target.closest('.hq-boom-share')) x.share(); el.remove(); };
  setTimeout(() => el.classList.add('out'), x.share ? 4200 : 1700);
  setTimeout(() => el.remove(), x.share ? 4700 : 2200);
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
  const [tier, rc] = tierOf(c);
  g.strokeStyle = rc; g.lineWidth = 14; g.strokeRect(40, 40, 1000, 1270);
  if (src) { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; await new Promise((r) => { im.onload = r; im.onerror = r; }); const h = 860; const w = (im.width / (im.height || 1)) * h; if (im.width) g.drawImage(im, 540 - w / 2, 90, w, h); }
  const line = (t, y, size, color = '#fff') => { g.font = `700 ${size}px ${font}`; g.fillStyle = color; g.textAlign = 'center'; g.fillText(t, 540, y, 940); };
  line(`${c.name} · LV.${c.lvl}`, 1030, 70);
  line(`${tier} · ${c.looks[c.lvl - 1] || ''} · BONUS +${c.bonus}% · HINTS ${c.per100}`, 1110, 38, rc);
  const days = liveStreak(ctx.prog);
  line(`${ctx.name || ''}${days ? ` · 🔥 ${toBn(days)} দিনের ধারা${flame(days).name ? ` (${flame(days).name})` : ''}` : ''}`, 1190, 36, '#cbd5ff');
  line('Orbit Academy GAME ZONE — পড়ো, খেলো, জেতো', 1232, 28, '#94a3d8');
  line('orbitacademyonline.com', 1292, 30, '#ff9f1c');
  cv.toBlob(async (b) => {
    if (!b) return;
    const f = new File([b], 'orbit-character.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: c.name }); return; } } catch (e) { return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'orbit-character.png'; a.click();
  }, 'image/png');
}
