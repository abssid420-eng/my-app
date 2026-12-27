// Admin: the game's characters. Each has four pictures, one for every stage a student buys (face →
// body with a wrap → hands and legs → dress), and one for the awakened look; the prices of the stages,
// the rarity, the bonus a level gives, the most hints and a skill. The rules: functions/chars.js.
import { $, $$, esc, toBn, toast, ic, once, compressImage, confirmBox } from './ui.js';

const STAGES = ['১. মুখ', '২. শরীর (চাদর পরানো)', '৩. হাত-পা', '৪. পোশাক — পুরো ক্যারেক্টার', '★ জাগরণের চেহারা'];
const RARITY = [['common', 'সাধারণ'], ['rare', 'বিরল'], ['legend', 'কিংবদন্তি']];
const SKILL = [['', 'নেই'], ['time', '⏱ বাড়তি সময় (স্কোয়াডে প্রশ্ন ধরে রাখার সময় +৩০ সে., 1v1-এ +১০ সে. দুইবার)'], ['shield', '🛡️ শিল্ড (খেলার প্রথম ভুল মাফ)'], ['sharp', '🎯 তীক্ষ্ণ (প্রতি খেলায় +১টি হিন্ট)']];
// the balance by rarity, for a student who studies about 60 MCQ (about 60 gems) a day: the face of the common
// one on the first day, the whole common one in about a week, the rare one in about three weeks, the
// legendary one in six or seven; level 20 (about 4,560 XP) stays a goal of two to three months
const PRESET = {
  common: { prices: [40, 80, 120, 160], bonusPer: 1, hintMax: 2, skill: 'time', boost: 10, awaken: 600 },
  rare: { prices: [100, 200, 300, 400], bonusPer: 2, hintMax: 3, skill: 'sharp', boost: 15, awaken: 1000 },
  legend: { prices: [200, 400, 600, 800], bonusPer: 2, hintMax: 4, skill: 'shield', boost: 20, awaken: 1500 },
};
const DEF = { name: '', rarity: 'common', ...PRESET.common, published: false, order: 0, desc: '' };

export async function renderChars(v, { S }) {
  v.innerHTML = '<div class="spinner"></div>';
  const list = (await S.list('characters').catch(() => [])).sort((a, b) => (a.order || 0) - (b.order || 0));
  v.innerHTML = `<div class="card"><h3 style="margin-top:0">${ic('user')} গেমের ক্যারেক্টার</h3>
    <p class="small muted">প্রতিটা ক্যারেক্টারের ৪টা ধাপের ৪টা পুরো ছবি দিন (ধাপে ধাপে আরও সম্পূর্ণ), আর চাইলে জাগরণের একটা ছবি। স্বচ্ছ ব্যাকগ্রাউন্ডের PNG সবচেয়ে ভালো দেখায়। শরীরের ধাপের ছবিতে চাদর পরানো থাকবে।</p>
    <p class="small"><b>নিয়ম:</b> প্রতিটা ধাপ কিনলে ৫ লেভেল খোলে (সর্বোচ্চ ২০)। পড়ে আর খেলে যত জেম পায়, পরানো ক্যারেক্টার তত XP পায়; জেম দিয়ে এক লেভেল কেনাও যায় (দাম = লেভেলের দাম × এখনকার লেভেল)। বোনাস = লেভেল × "লেভেলপ্রতি বোনাস"%। হিন্ট = সর্বোচ্চ হিন্ট × লেভেল ÷ ২০, প্রতি ১০০ প্রশ্নে।</p>
    <p class="small"><b>দাম কীভাবে ঠিক করা:</b> যে ছাত্র দিনে প্রায় ৬০টা MCQ করে (দিনে প্রায় ৬০ জেম), সে প্রথম দিনেই সাধারণ ক্যারেক্টারের মুখ পাবে, পুরো সাধারণটা প্রায় ১ সপ্তাহে, বিরলটা প্রায় ৩ সপ্তাহে, কিংবদন্তিটা ৬–৭ সপ্তাহে। লেভেল ২০ (প্রায় ৪,৫৬০ XP) দুই-তিন মাসের লক্ষ্য। বিরলতা বাছলে এই হিসাবের দাম নিজে থেকে বসে যায়, চাইলে বদলাতে পারেন।</p>
    <button class="btn" id="chNew">${ic('plus')} নতুন ক্যারেক্টার</button></div>
    <div id="chList">${list.length ? list.map((c) => `<div class="card row-between"><div><b>${esc(c.name)}</b> <span class="chip">${esc((RARITY.find((r) => r[0] === c.rarity) || RARITY[0])[1])}</span> ${c.published ? '<span class="chip ok">চালু</span>' : '<span class="chip">লুকানো</span>'}<br><span class="small muted">দাম ${(c.prices || []).map((p) => toBn(p)).join(' · ')} জেম · লেভেলপ্রতি ${toBn(c.bonusPer || 0)}% · সর্বোচ্চ হিন্ট ${toBn(c.hintMax || 0)}${c.skill ? ` · ${esc((SKILL.find((s) => s[0] === c.skill) || ['', ''])[1].split(' (')[0])}` : ''}</span></div><button class="btn small ghost" data-ed="${esc(c.id)}">এডিট</button></div>`).join('') : '<div class="card muted">এখনো কোনো ক্যারেক্টার নেই।</div>'}</div>
    <div id="chEd"></div>`;
  $('#chNew', v).onclick = () => edit(v, S, { ...DEF, id: S.newId('characters') }, [], true);
  $$('[data-ed]', v).forEach((b) => { b.onclick = async () => {
    const c = list.find((x) => x.id === b.dataset.ed);
    const art = (await S.getOne('charArt', c.id).catch(() => null)) || {};
    edit(v, S, { ...DEF, ...c }, art.imgs || [], false);
  }; });
}

function edit(v, S, c, imgs0, isNew) {
  const imgs = imgs0.slice();
  const box = $('#chEd', v);
  const num = (id, label, val, min, max) => `<label class="field"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" value="${val}"></label>`;
  box.innerHTML = `<div class="card"><h3 style="margin-top:0">${isNew ? 'নতুন ক্যারেক্টার' : `এডিট: ${esc(c.name)}`}</h3>
    <div class="form-row"><label class="field"><span>নাম</span><input id="cN" maxlength="40" value="${esc(c.name)}"></label>
      <label class="field"><span>বিরলতা</span><select id="cR">${RARITY.map(([k, n]) => `<option value="${k}" ${c.rarity === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <label class="field"><span>ছোট পরিচয় (ঐচ্ছিক)</span><input id="cD" maxlength="120" value="${esc(c.desc || '')}"></label>
    <div class="ch-up">${STAGES.map((t, i) => `<label class="ch-slot"><span>${t}</span><img id="cI${i}" alt="" ${imgs[i] ? `src="${imgs[i]}"` : ''}><input type="file" accept="image/*" data-img="${i}"><small>${i < 4 ? `দাম <input class="ch-p" id="cP${i}" type="number" min="0" value="${(c.prices || [])[i] ?? DEF.prices[i]}"> জেম` : `দাম <input class="ch-p" id="cAw" type="number" min="0" value="${c.awaken}"> জেম`}</small></label>`).join('')}</div>
    <div class="form-row3">${num('cB', 'লেভেলপ্রতি বোনাস (%)', c.bonusPer, 0, 5)}${num('cH', 'সর্বোচ্চ হিন্ট (প্রতি ১০০ প্রশ্নে, লেভেল ২০-এ)', c.hintMax, 0, 6)}${num('cL', 'এক লেভেল কেনার দাম (জেম)', c.boost, 1, 10000)}</div>
    <label class="field"><span>বিশেষ ক্ষমতা (শরীর কেনার পর থেকে কাজ করে)</span><select id="cS">${SKILL.map(([k, n]) => `<option value="${k}" ${c.skill === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div class="form-row">${num('cO', 'তালিকায় ক্রম', c.order || 0, 0, 999)}<label class="field"><span>অবস্থা</span><select id="cPub"><option value="0" ${c.published ? '' : 'selected'}>লুকানো</option><option value="1" ${c.published ? 'selected' : ''}>চালু — ছাত্ররা দেখবে</option></select></label></div>
    <div class="row-end">${isNew ? '' : '<button class="btn small ghost" id="cDel">মুছুন</button>'}<button class="btn" id="cSave">সেভ</button></div></div>`;
  // a rarity brings its balanced numbers (they can still be changed by hand)
  $('#cR', box).onchange = () => {
    const p = PRESET[$('#cR', box).value];
    [0, 1, 2, 3].forEach((i) => { $(`#cP${i}`, box).value = p.prices[i]; });
    $('#cAw', box).value = p.awaken; $('#cB', box).value = p.bonusPer; $('#cH', box).value = p.hintMax; $('#cL', box).value = p.boost; $('#cS', box).value = p.skill;
  };
  $$('[data-img]', box).forEach((inp) => { inp.onchange = async (e) => {
    const i = Number(inp.dataset.img);
    try { imgs[i] = await compressImage(e.target.files[0], 640, 150000); $(`#cI${i}`, box).src = imgs[i]; } catch (er) { toast(er.message, 'bad'); }
  }; });
  box.scrollIntoView({ behavior: 'smooth' });
  $('#cSave', box).onclick = once($('#cSave', box), async () => {
    const name = $('#cN', box).value.trim();
    if (!name) return toast('নাম লিখুন', 'bad');
    const pub = $('#cPub', box).value === '1';
    if (pub && [0, 1, 2, 3].some((i) => !imgs[i])) return toast('চালু করার আগে ৪টা ধাপের ছবিই দিন', 'bad');
    const data = {
      name, rarity: $('#cR', box).value, desc: $('#cD', box).value.trim(), skill: $('#cS', box).value,
      prices: [0, 1, 2, 3].map((i) => Math.max(0, Math.round(Number($(`#cP${i}`, box).value) || 0))),
      awaken: Math.max(0, Math.round(Number($('#cAw', box).value) || 0)),
      bonusPer: Number($('#cB', box).value) || 0, hintMax: Number($('#cH', box).value) || 0, boost: Number($('#cL', box).value) || 1,
      order: Number($('#cO', box).value) || 0, published: pub, updatedAt: Date.now(),
    };
    try {
      await S.setOne('charArt', c.id, { imgs: imgs.map((x) => x || ''), updatedAt: Date.now() }, false);
      await S.setOne('characters', c.id, data, !isNew);
      toast('সেভ হয়েছে', 'ok');
      renderChars(v, { S });
    } catch (e) { toast(e.message, 'bad'); }
  });
  if ($('#cDel', box)) $('#cDel', box).onclick = async () => {
    if (!(await confirmBox(`"${esc(c.name)}" মুছবেন? যারা কিনেছে তাদের কাছ থেকেও সরে যাবে।`, 'মুছুন', 'না'))) return;
    await S.setOne('characters', c.id, { published: false, updatedAt: Date.now() }, true);
    toast('লুকানো হয়েছে (যারা কিনেছে তাদের হিসাব থেকে যায়)', 'ok');
    renderChars(v, { S });
  };
}
