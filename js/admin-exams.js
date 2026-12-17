// "পরীক্ষা অনুমোদন": no exam reaches a student until the owner has seen its questions and approved it.
import { $, $$, esc, toBn, toast, confirmBox, once, ic, fmtDate } from './ui.js';

const day = (week) => fmtDate(new Date(`${week}T09:00:00`).getTime());
let when = 'this';

export async function renderExamDesk(v, { S }) {
  v.innerHTML = '<div class="spinner"></div>';
  let r;
  try { r = await S.weekly({ do: 'desk', when }); } catch (e) { v.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (!v.isConnected) return;
  v.innerHTML = `<div class="metric-tabs">${[['this', 'এই শুক্রবার'], ['next', 'আগামী শুক্রবার']].map(([k, t]) => `<button type="button" data-wh="${k}" class="${k === when ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="card"><div class="row-between"><h2>${ic('trophy')} শুক্রবারের পরীক্ষা · ${day(r.week)}</h2><span class="chip ${r.approved ? 'ok' : 'warn'}">${r.approved ? 'পরীক্ষা হবে' : 'অনুমোদন হয়নি'}</span></div>
      <p class="muted small">প্রত্যেক ছাত্রের প্রশ্ন তার নিজের এ সপ্তাহের পড়া থেকে আসবে, তাই প্রশ্ন দেখে অনুমোদনের দরকার নেই। যোগ্য হতে ${toBn(r.need)}টির বেশি MCQ লাগবে।</p>
      <p>${when === 'this' ? `এখন পর্যন্ত যোগ্য <b>${toBn(r.ready)}</b> জন · পড়ছে কিন্তু এখনো যোগ্য নয় <b>${toBn(r.practising)}</b> জন${r.joined ? ` · পরীক্ষা দিয়েছে <b>${toBn(r.joined)}</b> জন` : ''}` : 'আগেই ঠিক করে রাখতে পারেন।'}</p>
      <div class="row-end">${r.approved ? '<button type="button" class="btn ghost" id="exOff">পরীক্ষা বন্ধ করুন</button>' : `<button type="button" class="btn ok" id="exOk">${ic('check')} পরীক্ষা হবে — অনুমোদন দিন</button>`}</div></div>
    ${rewardCard(r)}${settingsCard(r.config || {})}<div id="xpSlot"></div>
    <div class="card"><h3>${ic('pencil')} লগইন-ছাড়া ফ্রি মডেল টেস্ট</h3><p class="muted small">অ্যাডমিন → ওয়েবসাইটের পাতা থেকে অধ্যায় বেছে সেভ করলেই চালু হয়; "বন্ধ" রাখলে কোনো টেস্ট দেখা যায় না।</p><button type="button" class="btn ghost" id="exFree">ওয়েবসাইটের পাতা খুলুন</button></div>`;
  const again = () => renderExamDesk(v, { S });
  $$('[data-wh]', v).forEach((b) => b.onclick = () => { when = b.dataset.wh; again(); });
  $('#exFree', v).onclick = () => document.querySelector('.side button[data-t="pages"]')?.click();
  const run = (id, action, ask, done) => {
    const btn = $(id, v);
    if (btn) btn.onclick = once(btn, async () => {
      if (!(await confirmBox(ask, 'হ্যাঁ', 'না'))) return;
      try { await S.weekly({ do: action, when }); toast(done, 'ok'); again(); } catch (e) { toast(e.message, 'bad'); }
    });
  };
  bindRewards(v, r, S, again);
  xpRules($('#xpSlot', v), S);
  run('#exOk', 'approve', `${day(r.week)} শুক্রবার পরীক্ষা হবে — অনুমোদন দেবেন?`, 'অনুমোদন হয়েছে');
  run('#exOff', 'cancel', 'এই শুক্রবারের পরীক্ষা বন্ধ করবেন?', 'পরীক্ষা বন্ধ করা হয়েছে');
}
// the last exam: what will be given, and the button that puts it into the winners' wallets
function rewardCard(r) {
  const x = r.last;
  if (!x || !x.joined) return `<div class="card"><h3>${ic('gift')} পুরস্কার</h3><p class="muted small">এখনো কোনো পরীক্ষা কেউ দেয়নি।</p></div>`;
  return `<div class="card"><div class="row-between"><h3>${ic('gift')} ${day(x.week)}-এর পুরস্কার</h3><span class="chip ${x.paid ? 'ok' : 'warn'}">${x.paid ? 'পাঠানো হয়েছে' : 'পাঠানো হয়নি'}</span></div>
    <p class="small">দিয়েছে <b>${toBn(x.joined)}</b> জন · বাজেট <b>${toBn(x.budget)}</b> পয়েন্ট · ভাগ হবে <b>${toBn(x.spent)}</b></p>
    ${x.winners.map((w, i) => `<div class="ex-sub"><span class="grow"><b>${toBn(i + 1)}. ${esc(w.name || '—')}</b><small>ইউনিভার্সাল ${toBn(w.universal)} + ক্লাস ${toBn(w.class)}</small></span><b>${toBn(w.total)}</b></div>`).join('') || '<p class="muted small">কেউ ন্যূনতম শর্ত পূরণ করেনি।</p>'}
    ${!x.paid && !x.open && x.winners.length ? `<div class="row-end"><button type="button" class="btn ok" id="exPay">${ic('send')} পয়েন্ট ওয়ালেটে পাঠান</button></div>` : ''}${x.open ? '<p class="muted small">শুক্রবার শেষ হলে পাঠানো যাবে।</p>' : ''}</div>`;
}

const FIELDS = [['budget', 'প্রতি পরীক্ষার্থী পয়েন্ট (টাকার সমান)'], ['pointsPerTaka', '১ টাকায় কত পয়েন্ট'], ['universalPct', 'ইউনিভার্সাল লিডারবোর্ডের ভাগ (%)'], ['minAccuracy', 'পুরস্কারের ন্যূনতম নম্বর (%)'], ['minMcq', 'যোগ্যতার MCQ (এর বেশি)'], ['size', 'প্রশ্ন সংখ্যা (প্রতিটায় ১ মিনিট)']];
const TIERS = [['r1', '১ম (%)'], ['r2', '২য় (%)'], ['r3', '৩য় (%)'], ['top10', '৪–১০ম (%)'], ['a', 'টপ ১% (%)'], ['b', '১–২% (%)'], ['c', '২–৩% (%)'], ['d', '৩–৪% (%)'], ['e', '৪–৫% (%)']];
function settingsCard(c) {
  const field = ([k, label], value) => `<label class="field"><span>${label}</span><input type="number" min="0" step="any" data-cfg="${k}" value="${esc(String(value ?? ''))}"></label>`;
  return `<details class="card"><summary><b>${ic('sliders')} পুরস্কার ও পরীক্ষার নিয়ম</b></summary>
    <div class="ex-grid">${FIELDS.map((f) => field(f, c[f[0]])).join('')}</div><p class="muted small">ধাপের ভাগ</p>
    <div class="ex-grid three">${TIERS.map((f) => field(f, (c.weights || {})[f[0]])).join('')}</div>
    <div class="row-end"><button type="button" class="btn" id="exSave">সেভ</button></div></details>`;
}

function bindRewards(v, r, S, again) {
  const save = $('#exSave', v);
  if (save) save.onclick = once(save, async () => {
    const value = (k) => Number($(`[data-cfg="${k}"]`, v).value);
    const exam = Object.fromEntries(FIELDS.map(([k]) => [k, value(k)]));
    exam.weights = Object.fromEntries(TIERS.map(([k]) => [k, value(k)]));
    if (Object.values({ ...exam, weights: 0 }).some((x) => !Number.isFinite(x) || x < 0)) return toast('সব ঘরে সঠিক সংখ্যা দিন', 'bad');
    try { await S.saveAppSettings({ exam }); toast('সেভ হয়েছে', 'ok'); again(); } catch (e) { toast(e.message, 'bad'); }
    return null;
  });
  const pay = $('#exPay', v);
  if (pay) pay.onclick = once(pay, async () => {
    if (!(await confirmBox(`${toBn(r.last.spent)} পয়েন্ট বিজয়ীদের ওয়ালেটে গিফট টাকা হিসেবে যোগ হবে। এটা ফেরানো যায় না। পাঠাবেন?`, 'পাঠান', 'না'))) return;
    try { const x = await S.weekly({ do: 'pay' }); toast(`${toBn(x.people)} জনকে ৳${toBn(x.total)} পাঠানো হয়েছে`, 'ok'); again(); } catch (e) { toast(e.message, 'bad'); }
  });
}

// what each kind of study earns in engagement XP, and how important each campaign is
const XP = [['per10', 'প্রতি ১০ MCQ', 5], ['daily', 'রোজ পড়া', 10], ['test', 'মডেল টেস্ট দেওয়া', 10], ['testGood', '৮০%+ নম্বর', 40], ['pass', 'অধ্যায় পাস', 100], ['exam', 'শুক্রবারের পরীক্ষা', 50], ['examGood', '৬০%+ বোনাস', 30], ['quest20', 'কোয়েস্ট: ২০ MCQ', 25], ['quest75', 'কোয়েস্ট: ৭৫%+', 50], ['comeback', 'ফিরে আসা', 30], ['campaign', 'ক্যাম্পেইন (১× হলে)', 30], ['streak7', '৭ দিন স্ট্রিক', 50], ['streak14', '১৪ দিন স্ট্রিক', 100], ['streak30', '৩০ দিন স্ট্রিক', 300]];
async function xpRules(slot, S) {
  if (!slot) return;
  const [cfg, events] = await Promise.all([S.getAppSettings().then((c) => c.xp || {}), S.listEvents().catch(() => [])]);
  const weight = cfg.weight || {};
  slot.innerHTML = `<details class="card"><summary><b>${ic('sparkle')} XP-র নিয়ম ও ক্যাম্পেইনের গুরুত্ব</b></summary>
    <div class="ex-grid three">${XP.map(([k, label, d]) => `<label class="field"><span>${label}</span><input type="number" min="0" data-xp="${k}" value="${esc(String(cfg[k] ?? d))}"></label>`).join('')}</div>
    ${events.length ? `<p class="muted small">ক্যাম্পেইন যত গুরুত্বপূর্ণ, XP তত গুণ</p>${events.slice(0, 20).map((e) => `<div class="ex-sub"><span class="grow"><b>${esc(e.title || e.id)}</b></span><select data-w="${esc(e.id)}">${[1, 2, 3, 5].map((n) => `<option value="${n}" ${Number(weight[e.id] || 1) === n ? 'selected' : ''}>${toBn(n)}×</option>`).join('')}</select></div>`).join('')}` : ''}
    <div class="row-end"><button type="button" class="btn" id="xpSave">সেভ</button></div></details>`;
  const save = $('#xpSave', slot);
  save.onclick = once(save, async () => {
    const xp = Object.fromEntries($$('[data-xp]', slot).map((i) => [i.dataset.xp, Math.max(0, Number(i.value) || 0)]));
    xp.weight = Object.fromEntries($$('[data-w]', slot).map((i) => [i.dataset.w, Number(i.value)]));
    try { await S.saveAppSettings({ xp }); toast('সেভ হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  });
}
