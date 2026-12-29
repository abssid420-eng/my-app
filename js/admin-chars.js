// Admin: the game's characters. A character is unlocked with gems (level 1) and every next level is bought
// with gems, up to 20; each level has its own picture and name. The rarity brings balanced prices (they can
// be changed); the bonus a level gives, the hints, a base hint and two skills (levels 5 and 10).
// The rules: functions/chars.js. A level's picture is kept in charArt/{id}_{level}.
import { $, $$, esc, toBn, toast, ic, once, compressImage, confirmBox } from './ui.js';
import { defaultCurriculum } from './curriculum.js';
import { CHAR_PACK } from './char-pack.js';

// every subject once (an id shared by both levels is one subject), for the character's own subjects
const SUBJECTS = (() => { const m = new Map(); for (const [lv, L] of Object.entries(defaultCurriculum().levels)) for (const s of L.subjects) { const x = m.get(s.id) || { id: s.id, name: s.name, lv: [] }; x.lv.push(lv.toUpperCase()); m.set(s.id, x); } return [...m.values()]; })();

// game words, as students know them (a power-4 character shows as MYTHIC to students)
const RARITY = [['common', 'EPIC'], ['rare', 'LEGENDARY'], ['legend', 'MYTHIC']];
const TCOL = { common: '#a855f7', rare: '#f59e0b', legend: '#ef4444' };
const SKILL = [['time', '⏱ TIME WARP — বাড়তি সময়'], ['shield', '🛡️ IRON SHIELD — একটা ভুল মাফ'], ['sharp', '🎯 SHARP EYE — +১ হিন্ট']];
const tierName = (c) => ((c.power || 1) >= 4 ? 'MYTHIC' : (RARITY.find((r) => r[0] === c.rarity) || RARITY[0])[1]);
const tierCol = (c) => ((c.power || 1) >= 4 ? TCOL.legend : TCOL[c.rarity] || TCOL.common);
const picUrl = (c, l) => (c.base ? `${c.base}lv${String(l).padStart(2, '0')}.webp` : '');
// the level prices of a rare character (as in the Pir plan: 4,960 after a 500 unlock); common ×0.6, legendary ×1.5
const RARE_COST = [40, 55, 70, 90, 110, 130, 150, 175, 200, 230, 260, 290, 320, 360, 400, 440, 480, 540, 620];
const SCALE = { common: 0.6, rare: 1, legend: 1.5 };
const PRESET = {
  common: { unlock: 300, bonusPer: 1, hintMax: 2, hintBase: 0, skill1: 'time', skill2: 'shield' },
  rare: { unlock: 500, bonusPer: 1, hintMax: 4, hintBase: 0, skill1: 'time', skill2: 'sharp' },
  legend: { unlock: 900, bonusPer: 2, hintMax: 4, hintBase: 1, skill1: 'shield', skill2: 'sharp' },
};
const costs = (r) => RARE_COST.map((x) => Math.round((x * SCALE[r]) / 5) * 5);
const DEF = { name: '', rarity: 'rare', gender: 'm', desc: '', ...PRESET.rare, cost: costs('rare'), looks: [], published: false, order: 0 };

export async function renderChars(v, { S }) {
  v.innerHTML = '<div class="spinner"></div>';
  const list = (await S.list('characters').catch(() => [])).sort((a, b) => (a.order || 0) - (b.order || 0));
  const pack = CHAR_PACK.filter((p) => !list.some((x) => x.id === p.id)); // finished characters not added yet
  const total = (c) => (c.unlock || 0) + (c.cost || []).reduce((a, x) => a + x, 0);
  const card = (c) => `<article class="cxa-card ${c.published ? '' : 'off'}" style="--rc:${tierCol(c)}">
      <div class="cxa-pics"><div data-pic="${esc(c.id)}|1"${picUrl(c, 1) ? ` style="background-image:url('${picUrl(c, 1)}')"` : ''}><span>LV.1</span></div><em>→</em><div data-pic="${esc(c.id)}|20"${picUrl(c, 20) ? ` style="background-image:url('${picUrl(c, 20)}')"` : ''}><span>LV.20</span></div></div>
      <div class="cxa-body"><div class="cxa-tags"><span class="cxa-tier">${tierName(c)}</span>${(c.power || 1) > 1 ? `<span class="cxa-pow">⚡ x${toBn(c.power)} POWER</span>` : ''}<span class="cxa-st ${c.published ? 'on' : ''}">${c.published ? '● LIVE' : '○ লুকানো'}</span></div>
        <h3>${esc(c.name)}</h3><p class="small muted">${c.gender === 'f' ? '♀ HEROINE' : '♂ HERO'}${c.desc ? ` · ${esc(c.desc)}` : ''}</p>
        <div class="cxa-nums"><span><b>💎 ${toBn(c.unlock || 0)}</b><small>UNLOCK</small></span><span><b>💎 ${toBn(total(c))}</b><small>LV.২০ পর্যন্ত মোট</small></span><span><b>+${toBn((c.bonusPer || 0) * (c.power || 1))}%</b><small>BONUS / LV</small></span><span><b>${toBn((c.hintMax || 0) * (c.power || 1))}</b><small>HINTS @LV.২০</small></span></div>
        <button class="btn small" data-ed="${esc(c.id)}">${ic('edit')} এডিট</button></div></article>`;
  v.innerHTML = `<div class="card cxa-help"><h3 style="margin-top:0">${ic('user')} গেমের ক্যারেক্টার</h3>
    <p class="small"><b>নিয়ম:</b> ক্যারেক্টার জেম দিয়ে আনলক হয় (লেভেল ১), তারপর প্রতিটা লেভেল জেম দিয়ে কেনা, ২০ পর্যন্ত। প্রতি লেভেলের নিজের ছবি আর নাম থাকে — প্রতি লেভেলে চোখে পড়ার মতো বদল দিন। লেভেল ৫-এ ১ম ক্ষমতা, ১০-এ ২য়, ১৫-এ সুপার মোড, ২০-এ জাগরণ (+৫% বোনাস, +১ হিন্ট)।</p>
    <p class="small"><b>দাম:</b> LEGENDARY ক্যারেক্টার ৫০০ জেমে UNLOCK, বাকি ১৯ লেভেলে মোট ৪,৯৬০ — দিনে ৬০টা MCQ করা ছাত্রের প্রায় ৩ মাস। EPIC ৬০%, MYTHIC দেড় গুণ (POWER x4 দিলে সবসময় MYTHIC দেখায়)। TIER বাছলে দাম নিজে বসে যায়।</p>
    <p class="small muted">ছবি: ৩:৪ মাপের (যেমন ৮৬৪×১১৫২) পুরো শরীরের ছবি, অন্ধকার বা স্বচ্ছ ব্যাকগ্রাউন্ড। ছেলে আর মেয়ে দুই ধরনের ক্যারেক্টার রাখুন।</p>
    <button class="btn" id="chNew">${ic('plus')} নতুন ক্যারেক্টার</button></div>
    ${pack.length ? `<div class="card"><h3 style="margin-top:0">তৈরি ক্যারেক্টার (${toBn(pack.length)}টি)</h3>
      <p class="small">২০ লেভেলের ছবি, নাম ও দামসহ তৈরি। "যোগ করুন" চাপলে লুকানো অবস্থায় তালিকায় আসে; পরে এডিট থেকে চালু করবেন। এগুলো আসল মানুষের চেহারা, তাই তাঁর অনুমতি নিয়ে তবেই চালু করুন।</p>
      <div class="cxa-pack">${pack.map((p) => `<div><img loading="lazy" src="img/characters/${p.id}/lv20.webp" alt=""><b>${esc(p.name)}</b><small>${esc(p.desc)} · ${tierName(p)}</small><button class="btn small" data-pack="${p.id}">যোগ করুন</button></div>`).join('')}</div></div>` : ''}
    <div id="chList" class="cxa-list">${list.length ? list.map(card).join('') : '<div class="card muted">এখনো কোনো ক্যারেক্টার নেই।</div>'}</div>
    <div id="chEd"></div>`;
  // an uploaded character's first and last look (pictures kept in charArt)
  $$('[data-pic]', v).forEach(async (el) => {
    if (el.style.backgroundImage) return;
    const [id, l] = el.dataset.pic.split('|');
    const x = await S.getOne('charArt', `${id}_${l}`).catch(() => null);
    if (x && x.img) el.style.backgroundImage = `url('${x.img}')`;
  });
  $('#chNew', v).onclick = () => edit(v, S, { ...DEF, id: S.newId('characters') }, true);
  $$('[data-pack]', v).forEach((b) => { b.onclick = once(b, async () => {
    const p = CHAR_PACK.find((x) => x.id === b.dataset.pack);
    const { id, ...d } = p;
    try {
      await S.setOne('characters', id, { ...DEF, ...PRESET[p.rarity], cost: costs(p.rarity), ...d, base: `img/characters/${id}/`, published: false, updatedAt: Date.now() }, false);
      toast(`${p.name} যোগ হয়েছে (লুকানো)`, 'ok');
      renderChars(v, { S });
    } catch (e) { toast(e.message, 'bad'); }
  }); });
  $$('[data-ed]', v).forEach((b) => { b.onclick = () => edit(v, S, { ...DEF, ...list.find((x) => x.id === b.dataset.ed) }, false); });
}

async function edit(v, S, c, isNew) {
  const box = $('#chEd', v);
  const imgs = {}; // level → a new picture
  const pad = (n) => String(n).padStart(2, '0');
  const src = async (l) => (c.base ? `${c.base}lv${pad(l)}.webp` : ((await S.getOne('charArt', `${c.id}_${l}`).catch(() => null)) || {}).img || '');
  const num = (id, label, val, min, max) => `<label class="field"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" value="${val}"></label>`;
  // a tile: a big number with what it does under it
  const tile = (id, label, val, min, max, help) => `<label class="cxe-tile"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" value="${val}"><small>${help}</small></label>`;
  // the subjects as pills: those of both levels, then SSC, then HSC
  const pill = (x) => `<label class="cxe-pill"><input type="checkbox" data-subj="${esc(x.id)}" ${(c.subj || []).includes(x.id) ? 'checked' : ''}><span>${esc(x.name)}</span></label>`;
  const group = (title, list) => (list.length ? `<div class="cxe-sg"><b>${title}</b><div>${list.map(pill).join('')}</div></div>` : '');
  const both = SUBJECTS.filter((x) => x.lv.length > 1);
  const ssc = SUBJECTS.filter((x) => x.lv.length === 1 && x.lv[0] === 'SSC');
  const hsc = SUBJECTS.filter((x) => x.lv.length === 1 && x.lv[0] === 'HSC');
  const tierOf = (k) => (RARITY.find(([x]) => x === k) || [k, k])[1];
  box.innerHTML = `<div class="card cxe">
    <div class="cxe-head"><div><small>CHARACTER EDITOR</small><h3>${isNew ? 'নতুন ক্যারেক্টার' : esc(c.name)}</h3></div>
      <span class="cxe-tier ${esc(c.rarity || 'rare')}" id="cTierTag">${esc(tierOf(c.rarity))}</span>
      <span class="cxe-state ${c.published ? 'on' : ''}">${c.published ? '● LIVE' : '○ লুকানো'}</span></div>
    <section class="cxe-sec"><h4><em>০১</em> পরিচয়</h4>
      <div class="form-row3"><label class="field"><span>নাম</span><input id="cN" maxlength="40" value="${esc(c.name)}"></label>
        <label class="field"><span>TIER (বিরলতা)</span><select id="cR">${RARITY.map(([k, n]) => `<option value="${k}" ${c.rarity === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="field"><span>ধরন</span><select id="cG"><option value="m" ${c.gender === 'f' ? '' : 'selected'}>ছেলে</option><option value="f" ${c.gender === 'f' ? 'selected' : ''}>মেয়ে</option></select></label></div>
      <label class="field"><span>ছোট পরিচয় (ঐচ্ছিক)</span><input id="cD" maxlength="140" value="${esc(c.desc || '')}"></label></section>
    <section class="cxe-sec"><h4><em>০২</em> দাম ও সুবিধা <small>TIER বদলালে এগুলো সেই মানে বসে যায়, তারপর হাতে বদলানো যায়</small></h4>
      <div class="cxe-tiles">${tile('cU', 'আনলকের দাম', c.unlock, 0, 100000, 'জেম · প্রথমবার খুলতে')}${tile('cB', 'লেভেলপ্রতি বোনাস', c.bonusPer, 0, 5, '% · প্রতি লেভেলে জেতা জেমে')}${tile('cH', 'সর্বোচ্চ হিন্ট', c.hintMax, 0, 6, 'প্রতি ১০০ প্রশ্নে, লেভেল ২০-এ')}${tile('cHB', 'শুরুর হিন্ট', c.hintBase || 0, 0, 2, 'লেভেল ১ থেকেই')}${tile('cPw', 'শক্তির গুণ', c.power || 1, 1, 4, '১–৪ · সব সুবিধা এত গুণ')}</div></section>
    <section class="cxe-sec"><h4><em>০৩</em> ক্ষমতা</h4>
      <div class="form-row"><label class="field"><span>১ম ক্ষমতা · লেভেল ৫</span><select id="cS1">${SKILL.map(([k, n]) => `<option value="${k}" ${c.skill1 === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="field"><span>২য় ক্ষমতা · লেভেল ১০</span><select id="cS2">${SKILL.map(([k, n]) => `<option value="${k}" ${c.skill2 === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div></section>
    <section class="cxe-sec"><h4><em>০৪</em> SUBJECT POWER — নিজের বিষয় <small>এই বিষয়ের ১v১ ও স্কোয়াড রুমে জেম বোনাস +২০% × শক্তির গুণ · সর্বোচ্চ ৬টি</small><span class="cxe-count" id="cSubjN"></span></h4>
      <div class="cxa-subj">${group('SSC ও HSC দুই স্তরেই', both)}${group('SSC', ssc)}${group('HSC', hsc)}</div></section>
    <section class="cxe-sec"><h4><em>০৫</em> ২০ লেভেল — ছবি, নাম, দাম <small>★ = মাইলফলক লেভেল</small></h4>
    <div class="ch-up">${Array.from({ length: 20 }, (_, i) => i + 1).map((l) => `<label class="ch-slot"><span>লেভেল ${toBn(l)}${l % 5 === 0 ? ' ★' : ''}</span><img id="cI${l}" alt=""><input type="file" accept="image/*" data-img="${l}" ${c.base ? 'disabled title="এই ক্যারেক্টারের ছবি সাইটের সাথে রাখা"' : ''}><input class="input" id="cL${l}" maxlength="40" placeholder="লুকের নাম" value="${esc((c.looks || [])[l - 1] || '')}"><small>${l === 1 ? 'আনলকের দামে' : `দাম <input class="ch-p" id="cC${l}" type="number" min="0" value="${(c.cost || [])[l - 2] ?? costs(c.rarity)[l - 2]}"> জেম`}</small></label>`).join('')}</div></section>
    <section class="cxe-sec"><h4><em>০৬</em> অবস্থা</h4>
      <div class="form-row">${num('cO', 'তালিকায় ক্রম', c.order || 0, 0, 999)}<label class="field"><span>অবস্থা</span><select id="cPub"><option value="0" ${c.published ? '' : 'selected'}>লুকানো</option><option value="1" ${c.published ? 'selected' : ''}>চালু — ছাত্ররা দেখবে</option></select></label></div></section>
    <div class="cxe-bar">${isNew ? '' : '<button class="btn small ghost" id="cDel">লুকিয়ে ফেলুন</button>'}<span class="grow"></span><button class="btn" id="cSave">সেভ</button></div></div>`;
  // the number of subjects chosen, kept up to date (at most 6 are kept)
  const subjN = () => { const n = $$('[data-subj]:checked', box).length; $('#cSubjN', box).textContent = n ? `${toBn(n)}টি বাছা${n > 6 ? ' — প্রথম ৬টি থাকবে' : ''}` : ''; };
  $$('[data-subj]', box).forEach((x) => { x.onchange = subjN; });
  subjN();
  for (let l = 1; l <= 20; l += 1) src(l).then((s) => { if (s) $(`#cI${l}`, box).src = s; });
  $('#cR', box).onchange = () => {
    const r = $('#cR', box).value;
    const p = PRESET[r];
    $('#cTierTag', box).textContent = tierOf(r); $('#cTierTag', box).className = `cxe-tier ${r}`;
    $('#cU', box).value = p.unlock; $('#cB', box).value = p.bonusPer; $('#cH', box).value = p.hintMax; $('#cHB', box).value = p.hintBase; $('#cS1', box).value = p.skill1; $('#cS2', box).value = p.skill2;
    costs(r).forEach((x, i) => { $(`#cC${i + 2}`, box).value = x; });
  };
  $$('[data-img]', box).forEach((inp) => { inp.onchange = async (e) => {
    const l = Number(inp.dataset.img);
    try { imgs[l] = await compressImage(e.target.files[0], 600, 120000); $(`#cI${l}`, box).src = imgs[l]; } catch (er) { toast(er.message, 'bad'); }
  }; });
  box.scrollIntoView({ behavior: 'smooth' });
  $('#cSave', box).onclick = once($('#cSave', box), async () => {
    const name = $('#cN', box).value.trim();
    if (!name) return toast('নাম লিখুন', 'bad');
    const pub = $('#cPub', box).value === '1';
    const have = await Promise.all(Array.from({ length: 20 }, (_, i) => (imgs[i + 1] ? Promise.resolve(true) : src(i + 1).then(Boolean))));
    if (pub && have.some((x) => !x)) return toast('চালু করার আগে ২০টা লেভেলের ছবিই দিন', 'bad');
    const data = {
      name, rarity: $('#cR', box).value, gender: $('#cG', box).value, desc: $('#cD', box).value.trim(),
      unlock: Math.max(0, Math.round(Number($('#cU', box).value) || 0)),
      cost: Array.from({ length: 19 }, (_, i) => Math.max(0, Math.round(Number($(`#cC${i + 2}`, box).value) || 0))),
      looks: Array.from({ length: 20 }, (_, i) => $(`#cL${i + 1}`, box).value.trim()),
      bonusPer: Number($('#cB', box).value) || 0, hintMax: Number($('#cH', box).value) || 0, hintBase: Number($('#cHB', box).value) || 0, power: Math.max(1, Math.min(4, Number($('#cPw', box).value) || 1)),
      subj: $$('[data-subj]:checked', box).map((x) => x.dataset.subj).slice(0, 6),
      skill1: $('#cS1', box).value, skill2: $('#cS2', box).value, order: Number($('#cO', box).value) || 0, published: pub, updatedAt: Date.now(),
    };
    try {
      for (const [l, img] of Object.entries(imgs)) await S.setOne('charArt', `${c.id}_${l}`, { img, updatedAt: Date.now() }, false);
      await S.setOne('characters', c.id, data, !isNew);
      toast('সেভ হয়েছে', 'ok');
      renderChars(v, { S });
    } catch (e) { toast(e.message, 'bad'); }
  });
  if ($('#cDel', box)) $('#cDel', box).onclick = async () => {
    if (!(await confirmBox(`"${esc(c.name)}" লুকিয়ে ফেলবেন? যারা কিনেছে তাদের হিসাব থেকে যাবে।`, 'লুকান', 'না'))) return;
    await S.setOne('characters', c.id, { published: false, updatedAt: Date.now() }, true);
    toast('লুকানো হয়েছে', 'ok');
    renderChars(v, { S });
  };
}
