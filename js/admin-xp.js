// XP rules: every number the engagement score is built from, editable by the owner (functions/xp.js).
import { $, $$, esc, toBn, toast, once, ic } from './ui.js';

// [key, label, default]
const GROUPS = [
  ['প্র্যাকটিস ও রোজ পড়া', [['per10', 'প্রতি ১০ MCQ-তে XP', 5], ['mcqCap', 'দিনে সর্বোচ্চ কত MCQ গোনা হবে', 200], ['daily', 'রোজ পড়ার XP', 10], ['dailyMin', 'রোজ পড়া ধরতে কমপক্ষে MCQ', 5]]],
  ['মডেল টেস্ট ও অধ্যায়', [['test', 'টেস্ট দিলে XP', 10], ['testMax', 'দিনে কয়টা টেস্ট গোনা হবে', 3], ['testGood', 'ভালো নম্বরের XP', 40], ['testGoodPct', 'ভালো নম্বর মানে কত %', 80], ['testGoodMax', 'দিনে কয়বার ভালো নম্বর', 2], ['pass', 'অধ্যায় পাস', 100]]],
  ['শুক্রবারের পরীক্ষা ও গুণক', [['exam', 'পরীক্ষা দিলে XP', 50], ['examGood', 'ভালো করলে বাড়তি XP', 30], ['examGoodPct', 'ভালো মানে কত %', 60], ['weeks2Need', 'প্রথম গুণক: টানা কত শুক্রবার', 2], ['weeks2', 'প্রথম গুণক (যেমন 1.1)', 1.1], ['weeks4Need', 'বড় গুণক: টানা কত শুক্রবার', 4], ['weeks4', 'বড় গুণক (যেমন 1.25)', 1.25]]],
  ['কোয়েস্ট ও ক্যাম্পেইন', [['quest20Need', 'কোয়েস্ট: আজ কত MCQ', 20], ['quest20', 'তার XP', 25], ['quest75Pct', 'কোয়েস্ট: টেস্টে কত %', 75], ['quest75', 'তার XP', 50], ['campaign', 'ক্যাম্পেইনে যোগ (১× হলে)', 30]]],
  ['স্ট্রিক ও ফিরে আসা', [['streak1Days', 'প্রথম ধাপ: টানা দিন', 7], ['streak7', 'প্রথম ধাপের XP', 50], ['streak2Days', 'দ্বিতীয় ধাপ: টানা দিন', 14], ['streak14', 'দ্বিতীয় ধাপের XP', 100], ['streak3Days', 'তৃতীয় ধাপ: টানা দিন', 30], ['streak30', 'তৃতীয় ধাপের XP', 300], ['freezeEvery', 'কত দিন পড়লে ১টা স্ট্রিক বাঁচানো (০ = বন্ধ)', 7], ['freezeMax', 'সর্বোচ্চ কয়টা জমবে', 2], ['comebackDays', 'কত দিন পরে ফিরলে', 7], ['comeback', 'ফিরে আসার XP', 30]]],
  ['লেভেল ও চারটি দিকের লক্ষ্য', [['levelDays', 'লেভেল গোনা হবে শেষ কত দিনের XP-তে', 60], ['levelBase', 'লেভেল ধাপ (ভিত্তি)', 100], ['levelStep', 'লেভেল কত দ্রুত কঠিন হবে', 20], ['repeatDays', 'ঠিক হওয়া প্রশ্ন কত দিন পরে আবার গোনা হবে', 7], ['daysTarget', '৩০ দিনে কত দিন = নিয়মিততা পূর্ণ', 24], ['volumeTarget', '৩০ দিনে কত MCQ = প্র্যাকটিস পূর্ণ', 900], ['campaignTarget', '৯০ দিনে কত ক্যাম্পেইন = পূর্ণ', 3]]],
];
GROUPS.push(['ফাঁকি ধরা (সৎ ছাত্রের কিছু কাটে না)', [['fastSec', 'এর চেয়ে দ্রুত ভুল উত্তর গোনা হবে না (সেকেন্ড, ০ = বন্ধ)', 4], ['idleSec', 'না ছুঁয়ে ফেলে রাখলে কত সেকেন্ড পর সময় গোনা বন্ধ', 180], ['testMinPct', 'টেস্টে এর কম % পেলে XP নেই', 30]]]);
GROUPS.push(['খেলা ও চ্যালেঞ্জ (১ = চালু, ০ = বন্ধ)', [['onBox', 'মিস্ট্রি বক্স (১/০)', 1], ['onRival', 'প্রতিদ্বন্দ্বী (১/০)', 1], ['onDuel', 'বন্ধুর চ্যালেঞ্জ XP (১/০)', 1], ['duelXp', 'চ্যালেঞ্জ জিতলে XP', 20], ['duelMax', 'দিনে কয়টা জয় গোনা হবে', 3], ['onBattle', '১v১ ব্যাটল (১/০)', 1], ['onGems', 'খেলতে জেম লাগবে (১/০)', 1], ['gemCost', 'প্রতি খেলায় জেম', 5], ['gemPerMcq', 'প্রতি প্র্যাকটিস MCQ-তে জেম', 1], ['gemDayCap', 'দিনে প্র্যাকটিস থেকে সর্বোচ্চ জেম', 200], ['gemPerTest', 'প্রতি মডেল টেস্টে জেম', 10], ['gemWelcome', 'নতুনদের উপহার জেম', 50], ['gemPerTaka', '১ টাকায় কয় জেম', 10], ['gemWinSolo', 'একা খেলায় জিতলে জেম', 3], ['gemWinDuel', '1v1 জিতলে জেম', 8], ['gemWinCap', 'দিনে পুরস্কার জেমের সীমা', 30], ['battleQ', 'ম্যাচে প্রশ্ন', 10], ['battleSec', 'প্রতি প্রশ্নে সেকেন্ড', 20], ['battleRanked', 'দিনে কয়টা ম্যাচে র‍্যাঙ্ক বাড়ে', 10], ['onSquad', 'দলীয় বোনাস (১/০)', 1], ['squadBonus', 'দলীয় বোনাসের হার (০.২ = ২০%)', 0.2], ['onRedeem', 'ভুল ঠিক করার XP (১/০)', 1], ['redeemXp', 'প্রতিটা ঠিক করলে XP', 2], ['redeemCap', 'দিনে কয়টা গোনা হবে', 30]]]);
const TIERS = ['ব্রোঞ্জ', 'সিলভার', 'গোল্ড', 'প্লাটিনাম', 'লিজেন্ড'];

export async function renderXpRules(v, { S }) {
  v.innerHTML = '<div class="spinner"></div>';
  let cfg;
  let events;
  let nudge = {};
  try { [cfg, events] = await Promise.all([S.getAppSettings().then((c) => { nudge = c.nudge || {}; return c.xp || {}; }), S.listEvents().catch(() => [])]); } catch (e) { v.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  const weight = cfg.weight || {};
  const tiers = cfg.tiers || TIERS;
  const LADDER = [0, 2, 4, 6, 10, 14, 18, 23, 28, 35, 42, 50, 60, 72, 85, 100, 120, 145, 170, 200];
  const gifts = LADDER.map((x, i) => (cfg.ladder || [])[i] ?? x);
  v.innerHTML = `<div id="xpClaims"></div><div id="xpCost"></div>
    <div class="card"><h3>${ic('bell')} নিজে থেকে নোটিফিকেশন</h3><p class="small muted">ছাত্র যে সময়ে পড়ে সেই সময়ে, অবস্থা দেখে একটা বার্তা যায় (স্ট্রিক, রিভিশন, পরীক্ষা, লেভেল, না আসা)। দিনে সর্বোচ্চ ১টা।</p>
      <label class="check"><input type="checkbox" id="nudgeOn" ${nudge.on === false ? '' : 'checked'}> চালু</label>
      <label class="field"><span>সপ্তাহে সর্বোচ্চ কয়টা</span><input type="number" id="nudgeWeek" min="1" max="7" value="${nudge.perWeek || 4}"></label></div>
    <div class="card"><h3>${ic('gift')} লেভেল পুরস্কার</h3><p class="small muted">প্রতি মাসে ছাত্র তার তখনকার লেভেলের গিফট চাইতে পারে; অনুরোধ ওপরে আসবে, আপনি পাঠালে তবেই ওয়ালেটে যাবে (শুধু অ্যাপের ভেতরে খরচযোগ্য)। লেভেল ২০-এর ওপরে শেষ সংখ্যাটাই থাকবে।</p>
      <div class="xp-ladder">${gifts.map((x, i) => `<label class="field"><span>লেভেল ${toBn(i + 1)} ৳</span><input type="number" min="0" max="5000" data-lad data-d="${LADDER[i]}" value="${x}"></label>`).join('')}</div>
      <div class="ex-grid three"><label class="field"><span>অ্যাকাউন্টের বয়স (দিন)</span><input type="number" min="0" data-xp="rewardAccountDays" data-d="30" value="${cfg.rewardAccountDays ?? 30}"></label><label class="field"><span>পরীক্ষায় কমপক্ষে %</span><input type="number" min="0" data-xp="rewardAccuracy" data-d="50" value="${cfg.rewardAccuracy ?? 50}"></label><label class="field"><span>এক ছাত্র মাসে সর্বোচ্চ কত টাকা</span><input type="number" min="0" data-xp="rewardMonthMax" data-d="200" value="${cfg.rewardMonthMax ?? 200}"></label><label class="field"><span>সবাই মিলে মাসে সর্বোচ্চ (০ = সীমা নেই)</span><input type="number" min="0" data-xp="rewardCap" data-d="0" value="${cfg.rewardCap ?? 0}"></label></div></div>
    <div class="card"><p class="small muted">XP ছাত্রকে নিয়মিত রাখার পয়েন্ট। লেভেল গোনা হয় সাম্প্রতিক দিনের XP দিয়ে, তাই ঢিল দিলে নামে; সর্বমোট XP কমে না। কোনো সংখ্যা <b>বাড়ালে</b> আগের দিনগুলোতেও যোগ হবে, <b>কমালে</b> শুধু নতুন দিনে লাগবে — কারও XP কমে না।</p>
      <p class="small" id="xpEg"></p></div>
    ${GROUPS.map(([title, list]) => `<div class="card"><h3>${title}</h3><div class="ex-grid three">${list.map(([k, label, d]) => `<label class="field"><span>${label}</span><input type="number" min="0" step="any" data-xp="${k}" data-d="${d}" value="${esc(String(cfg[k] ?? d))}"></label>`).join('')}</div></div>`).join('')}
    <div class="card"><h3>লেভেলের ধাপের নাম</h3><div class="ex-grid three">${TIERS.map((d, i) => `<label class="field"><span>লেভেল ${toBn(i ? i * 10 : 1)} থেকে</span><input data-tier data-d="${d}" maxlength="30" value="${esc(tiers[i] || d)}"></label>`).join('')}</div></div>
    ${events.length ? `<div class="card"><h3>কোন ক্যাম্পেইন কত গুরুত্বপূর্ণ</h3>${events.slice(0, 30).map((e) => `<div class="ex-sub"><span class="grow"><b>${esc(e.title || e.id)}</b></span><select data-w="${esc(e.id)}">${[1, 2, 3, 5].map((n) => `<option value="${n}" ${Number(weight[e.id] || 1) === n ? 'selected' : ''}>${toBn(n)}×</option>`).join('')}</select></div>`).join('')}</div>` : ''}
    <div class="row-end"><button type="button" class="btn ghost" id="xpReset">${ic('refresh')} আগের মানে ফেরান</button><button type="button" class="btn" id="xpSave">সেভ</button></div>`;
  claims($('#xpClaims', v), S);
  if (S.engage) S.engage({ do: 'forecast' }).then((f) => { const el = $('#xpCost', v); if (el) el.innerHTML = `<div class="card"><h3>${ic('chart')} খরচের পূর্বাভাস</h3><p>আজকের লেভেল ধরে <b>${toBn(f.people)} জন</b> এ মাসে চাইতে পারে সর্বোচ্চ <b>৳${toBn(f.taka)}</b>।</p><p class="small muted">হিসাবে আছে ${toBn(f.students)} জন ছাত্র, যারা পয়েন্ট পাতা খুলেছে। শর্ত পূরণ না করলে বা না চাইলে খরচ কম হবে।</p></div>`; }).catch(() => {});
  const val = (k) => Number($(`[data-xp="${k}"]`, v).value) || 0;
  const example = () => {
    const day = Math.floor(Math.min(30, val('mcqCap')) / 10) * val('per10') + (val('dailyMin') <= 30 ? val('daily') : 0) + (val('quest20Need') <= 30 ? val('quest20') : 0) + val('test');
    $('#xpEg', v).innerHTML = `উদাহরণ: দিনে ৩০টি MCQ আর একটা টেস্ট দিলে প্রায় <b>${toBn(day)} XP</b>; মাসে প্রায় <b>${toBn(day * 30)} XP</b>। লেভেল ১০-এ লাগবে <b>${toBn(val('levelStep') * 81 + val('levelBase') * 9)} XP</b>।`;
  };
  v.querySelectorAll('[data-xp]').forEach((i) => i.oninput = example);
  example();
  $('#xpReset', v).onclick = () => { $$('[data-d]', v).forEach((i) => { i.value = i.dataset.d; }); example(); toast('আগের মান বসানো হলো — সেভ চাপুন', 'ok'); };
  const save = $('#xpSave', v);
  save.onclick = once(save, async () => {
    const xp = Object.fromEntries($$('[data-xp]', v).map((i) => [i.dataset.xp, Math.max(0, Number(i.value) || 0)]));
    xp.ladder = $$('[data-lad]', v).map((i) => Math.max(0, Number(i.value) || 0));
    xp.tiers = $$('[data-tier]', v).map((i) => i.value.trim() || i.dataset.d);
    xp.weight = Object.fromEntries($$('[data-w]', v).map((i) => [i.dataset.w, Number(i.value)]));
    try { await S.saveAppSettings({ xp, nudge: { on: $('#nudgeOn', v).checked, perWeek: Math.min(7, Math.max(1, Number($('#nudgeWeek', v).value) || 4)) } }); toast('সেভ হয়েছে — ছাত্ররা পাতা খুললেই নতুন নিয়ম দেখবে', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  });
}

// reward requests waiting for the owner
async function claims(slot, S) {
  if (!S.engage) return;
  let list;
  try { list = (await S.engage({ do: 'claims' })).claims; } catch (e) { return; }
  if (!slot.isConnected || !list.length) return;
  slot.innerHTML = `<div class="card"><h3>পুরস্কারের অনুরোধ <span class="nbadge">${toBn(list.length)}</span></h3><button type="button" class="btn block" data-all>সবগুলো পাঠান — মোট ৳${toBn(list.reduce((a, c) => a + c.taka, 0))}</button>${list.map((c) => `<div class="ex-sub"><span class="grow"><b>${esc(c.name || '—')}</b><small class="muted"> ${esc(c.phone)} · লেভেল ${toBn(c.level)} · ৳${toBn(c.taka)}<br>৩০ দিনে ${toBn(c.days30)} দিন · সঠিক ${toBn(c.accuracy)}% · গত ৭ দিনে না-গোনা ${toBn(c.junk || 0)}</small></span><button type="button" class="btn small" data-ok="${esc(c.id)}">ওয়ালেটে পাঠান</button><button type="button" class="btn ghost small" data-no="${esc(c.id)}">বাতিল</button></div>`).join('')}</div>`;
  const act = (id, ok) => async (e) => {
    const c = list.find((x) => x.id === id);
    if (!confirm(ok ? `${c.name}-এর ওয়ালেটে ৳${c.taka} গিফট পাঠাবেন? এটা ফেরত নেওয়া যাবে না।` : 'অনুরোধটি বাতিল করবেন?')) return;
    e.target.disabled = true;
    try { await S.engage({ do: 'decide', id, ok }); toast(ok ? 'পাঠানো হয়েছে' : 'বাতিল হয়েছে', 'ok'); claims(slot, S); slot.innerHTML = ''; } catch (err) { toast(err.message, 'bad'); e.target.disabled = false; }
  };
  $('[data-all]', slot).onclick = async (e) => {
    if (!confirm(` জনের ওয়ালেটে মোট ৳${list.reduce((a, c) => a + c.taka, 0)} গিফট পাঠাবেন? এটা ফেরত নেওয়া যাবে না।`)) return;
    e.target.disabled = true;
    let bad = 0;
    for (const c of list) { try { await S.engage({ do: 'decide', id: c.id, ok: true }); } catch (err) { bad += 1; toast(`: ${err.message}`, 'bad'); } }
    toast(` জনকে পাঠানো হয়েছে`, 'ok');
    slot.innerHTML = '';
    claims(slot, S);
  };
  $$('[data-ok]', slot).forEach((b) => { b.onclick = act(b.dataset.ok, true); });
  $$('[data-no]', slot).forEach((b) => { b.onclick = act(b.dataset.no, false); });
}
