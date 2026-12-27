// Admin: the game's characters. A character is unlocked with gems (level 1) and every next level is bought
// with gems, up to 20; each level has its own picture and name. The rarity brings balanced prices (they can
// be changed); the bonus a level gives, the hints, a base hint and two skills (levels 5 and 10).
// The rules: functions/chars.js. A level's picture is kept in charArt/{id}_{level}.
import { $, $$, esc, toBn, toast, ic, once, compressImage, confirmBox } from './ui.js';

const RARITY = [['common', 'সাধারণ'], ['rare', 'বিরল'], ['legend', 'কিংবদন্তি']];
const SKILL = [['time', '⏱ বাড়তি সময়'], ['shield', '🛡️ শিল্ড (একটা ভুল মাফ)'], ['sharp', '🎯 তীক্ষ্ণ (+১ হিন্ট)']];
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
  v.innerHTML = `<div class="card"><h3 style="margin-top:0">${ic('user')} গেমের ক্যারেক্টার</h3>
    <p class="small"><b>নিয়ম:</b> ক্যারেক্টার জেম দিয়ে আনলক হয় (লেভেল ১), তারপর প্রতিটা লেভেল জেম দিয়ে কেনা, ২০ পর্যন্ত। প্রতি লেভেলের নিজের ছবি আর নাম থাকে — প্রতি লেভেলে চোখে পড়ার মতো বদল দিন। লেভেল ৫-এ ১ম ক্ষমতা, ১০-এ ২য়, ১৫-এ সুপার মোড, ২০-এ জাগরণ (+৫% বোনাস, +১ হিন্ট)।</p>
    <p class="small"><b>দাম:</b> বিরল ক্যারেক্টার ৫০০ জেমে আনলক, বাকি ১৯ লেভেলে মোট ৪,৯৬০ — দিনে ৬০টা MCQ করা ছাত্রের প্রায় ৩ মাস। সাধারণ ৬০%, কিংবদন্তি দেড় গুণ। বিরলতা বাছলে দাম নিজে বসে যায়।</p>
    <p class="small muted">ছবি: ৩:৪ মাপের (যেমন ৮৬৪×১১৫২) পুরো শরীরের ছবি, অন্ধকার বা স্বচ্ছ ব্যাকগ্রাউন্ড। ছেলে আর মেয়ে দুই ধরনের ক্যারেক্টার রাখুন।</p>
    <button class="btn" id="chNew">${ic('plus')} নতুন ক্যারেক্টার</button></div>
    <div id="chList">${list.length ? list.map((c) => `<div class="card row-between"><div><b>${esc(c.name)}</b> <span class="chip">${esc((RARITY.find((r) => r[0] === c.rarity) || RARITY[0])[1])}</span> <span class="chip">${c.gender === 'f' ? 'মেয়ে' : 'ছেলে'}</span> ${c.published ? '<span class="chip ok">চালু</span>' : '<span class="chip">লুকানো</span>'}${c.base ? ' <span class="chip">ছবি সাইটের সাথে</span>' : ''}<br><span class="small muted">আনলক ${toBn(c.unlock || 0)} · মোট লেভেলের দাম ${toBn((c.cost || []).reduce((a, x) => a + x, 0))} জেম · লেভেলপ্রতি ${toBn(c.bonusPer || 0)}% · সর্বোচ্চ হিন্ট ${toBn(c.hintMax || 0)}</span></div><button class="btn small ghost" data-ed="${esc(c.id)}">এডিট</button></div>`).join('') : '<div class="card muted">এখনো কোনো ক্যারেক্টার নেই।</div>'}</div>
    <div id="chEd"></div>`;
  $('#chNew', v).onclick = () => edit(v, S, { ...DEF, id: S.newId('characters') }, true);
  $$('[data-ed]', v).forEach((b) => { b.onclick = () => edit(v, S, { ...DEF, ...list.find((x) => x.id === b.dataset.ed) }, false); });
}

async function edit(v, S, c, isNew) {
  const box = $('#chEd', v);
  const imgs = {}; // level → a new picture
  const pad = (n) => String(n).padStart(2, '0');
  const src = async (l) => (c.base ? `${c.base}lv${pad(l)}.webp` : ((await S.getOne('charArt', `${c.id}_${l}`).catch(() => null)) || {}).img || '');
  const num = (id, label, val, min, max) => `<label class="field"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" value="${val}"></label>`;
  box.innerHTML = `<div class="card"><h3 style="margin-top:0">${isNew ? 'নতুন ক্যারেক্টার' : `এডিট: ${esc(c.name)}`}</h3>
    <div class="form-row3"><label class="field"><span>নাম</span><input id="cN" maxlength="40" value="${esc(c.name)}"></label>
      <label class="field"><span>বিরলতা</span><select id="cR">${RARITY.map(([k, n]) => `<option value="${k}" ${c.rarity === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="field"><span>ধরন</span><select id="cG"><option value="m" ${c.gender === 'f' ? '' : 'selected'}>ছেলে</option><option value="f" ${c.gender === 'f' ? 'selected' : ''}>মেয়ে</option></select></label></div>
    <label class="field"><span>ছোট পরিচয় (ঐচ্ছিক)</span><input id="cD" maxlength="140" value="${esc(c.desc || '')}"></label>
    <div class="form-row3">${num('cU', 'আনলকের দাম (জেম)', c.unlock, 0, 100000)}${num('cB', 'লেভেলপ্রতি বোনাস (%)', c.bonusPer, 0, 5)}${num('cH', 'সর্বোচ্চ হিন্ট (প্রতি ১০০ প্রশ্নে, লেভেল ২০-এ)', c.hintMax, 0, 6)}</div>
    <div class="form-row">${num('cPw', 'শক্তির গুণ (১–৪) — সব সুবিধা এত গুণ: বোনাস, হিন্ট, ভুল মাফ, সময়', c.power || 1, 1, 4)}</div><div class="form-row3">${num('cHB', 'লেভেল ১ থেকেই হিন্ট', c.hintBase || 0, 0, 2)}<label class="field"><span>১ম ক্ষমতা (লেভেল ৫)</span><select id="cS1">${SKILL.map(([k, n]) => `<option value="${k}" ${c.skill1 === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="field"><span>২য় ক্ষমতা (লেভেল ১০)</span><select id="cS2">${SKILL.map(([k, n]) => `<option value="${k}" ${c.skill2 === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <h4>২০ লেভেল — ছবি, নাম, দাম</h4>
    <div class="ch-up">${Array.from({ length: 20 }, (_, i) => i + 1).map((l) => `<label class="ch-slot"><span>লেভেল ${toBn(l)}${l % 5 === 0 ? ' ★' : ''}</span><img id="cI${l}" alt=""><input type="file" accept="image/*" data-img="${l}" ${c.base ? 'disabled title="এই ক্যারেক্টারের ছবি সাইটের সাথে রাখা"' : ''}><input class="input" id="cL${l}" maxlength="40" placeholder="লুকের নাম" value="${esc((c.looks || [])[l - 1] || '')}"><small>${l === 1 ? 'আনলকের দামে' : `দাম <input class="ch-p" id="cC${l}" type="number" min="0" value="${(c.cost || [])[l - 2] ?? costs(c.rarity)[l - 2]}"> জেম`}</small></label>`).join('')}</div>
    <div class="form-row">${num('cO', 'তালিকায় ক্রম', c.order || 0, 0, 999)}<label class="field"><span>অবস্থা</span><select id="cPub"><option value="0" ${c.published ? '' : 'selected'}>লুকানো</option><option value="1" ${c.published ? 'selected' : ''}>চালু — ছাত্ররা দেখবে</option></select></label></div>
    <div class="row-end">${isNew ? '' : '<button class="btn small ghost" id="cDel">লুকিয়ে ফেলুন</button>'}<button class="btn" id="cSave">সেভ</button></div></div>`;
  for (let l = 1; l <= 20; l += 1) src(l).then((s) => { if (s) $(`#cI${l}`, box).src = s; });
  $('#cR', box).onchange = () => {
    const r = $('#cR', box).value;
    const p = PRESET[r];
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
