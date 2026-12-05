// Admin: send a notification to exactly the students it is for.
// Who: everyone, or any mix of level (SSC/HSC), version (বাংলা/English), group (বিজ্ঞান/ব্যবসায়/মানবিক),
// what they bought (a course, any book, a plan, nothing yet), how active they are, how new they are.
// The count updates as filters change; the note lands in each student's bell (and as a phone
// notification while the app or tab is open, if the student allowed it). History is kept.
// Real "app closed" phone push needs a server (Firebase Blaze + Cloud Messaging) — not used here.
import { $, $$, esc, toBn, toast, ic, once, fmtDate, confirmBox } from './ui.js';

const DAY = 86400000;
const TEMPLATES = [
  ['⚡ ফ্ল্যাশ সেল চলছে!', 'আজই শেষ — বাছাই করা বইয়ে বিশেষ ছাড়। এখনই দেখে নাও।', '#/shop'],
  ['📚 নতুন বই এসেছে', 'তোমার জন্য নতুন বই যোগ হয়েছে — একটু পড়ে দেখো।', '#/shop'],
  ['🔥 আজ প্র্যাকটিস করেছ?', 'মাত্র ১০ মিনিট — ধারা ধরে রাখো, লিডারবোর্ডে উঠে যাও!', '#/'],
  ['🎯 সাপ্তাহিক চ্যালেঞ্জ', 'এই সপ্তাহের লিডারবোর্ডে কে প্রথম হবে? তুমিও পারবে!', '#/growth'],
  ['📝 মডেল টেস্ট দাও', 'পরীক্ষার আগে নিজেকে যাচাই করে নাও — একটা মডেল টেস্ট দাও।', '#/'],
];

export async function renderCampaign(v, X) {
  const S = X.S;
  v.innerHTML = '<div class="spinner"></div>';
  const [users, wallets, orders, courses, hist] = await Promise.all([S.listStudents().catch(() => []), S.allWallets().catch(() => ({})), S.list('orders').catch(() => []), S.list('courses').catch(() => []), S.list('pushLog').catch(() => [])]);
  const now = Date.now();
  const bookBuyers = new Set(orders.filter((o) => o.status !== 'cancelled').map((o) => o.uid));
  const studs = users.filter((u) => !u.staff && u.uid);
  const f = { level: '', ver: '', group: '', buy: '', course: '', act: '', join: '' };
  const match = (u) => {
    const w = wallets[u.uid] || {};
    const paid = w.paid || {};
    const last = u.lastActive || u.createdAt || 0;
    if (f.level && u.level !== f.level) return false;
    if (f.ver && (u.ver === 'en' ? 'en' : 'bn') !== f.ver) return false;
    if (f.group && u.group !== f.group) return false;
    if (f.buy === 'course' && !Object.keys(paid).some((k) => k.startsWith('course_') && (!f.course || k === 'course_' + f.course))) return false;
    if (f.buy === 'book' && !bookBuyers.has(u.uid)) return false;
    if (f.buy === 'plan' && !((w.planUntil || 0) > now)) return false;
    if (f.buy === 'none' && (Object.keys(paid).length || bookBuyers.has(u.uid) || (w.planUntil || 0) > now)) return false;
    if (f.act === 'on7' && now - last > 7 * DAY) return false;
    if (f.act === 'off7' && now - last <= 7 * DAY) return false;
    if (f.act === 'off30' && now - last <= 30 * DAY) return false;
    if (f.join && now - (u.createdAt || 0) > +f.join * DAY) return false;
    return true;
  };
  const sel = (id, label, opts) => `<label class="field"><span>${label}</span><select class="input" data-f="${id}">${opts.map(([val, n]) => `<option value="${val}">${n}</option>`).join('')}</select></label>`;
  v.innerHTML = `<div class="card"><h3>🎯 কাকে পাঠাবেন?</h3><p class="small muted">সব ঘর খালি = সব ছাত্র। একাধিক বাছলে সবগুলো মিলে যায় এমন ছাত্ররাই পাবে (যেমন: SSC + English + বিজ্ঞান)।</p>
      <div class="cp-grid">
        ${sel('level', 'লেভেল', [['', 'সব'], ['ssc', 'SSC'], ['hsc', 'HSC']])}
        ${sel('ver', 'ভার্সন', [['', 'সব'], ['bn', 'বাংলা ভার্সন'], ['en', 'English Version']])}
        ${sel('group', 'বিভাগ', [['', 'সব'], ['science', 'বিজ্ঞান'], ['business', 'ব্যবসায় শিক্ষা'], ['humanities', 'মানবিক']])}
        ${sel('buy', 'কেনাকাটা', [['', 'যেকোনো'], ['course', 'কোর্স কিনেছে'], ['book', 'বই কিনেছে'], ['plan', 'সাবস্ক্রিপশন চালু'], ['none', 'এখনো কিছু কেনেনি']])}
        <label class="field cp-course hidden"><span>কোন কোর্স</span><select class="input" data-f="course"><option value="">যেকোনো কোর্স</option>${courses.map((c) => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('')}</select></label>
        ${sel('act', 'কার্যকলাপ', [['', 'যেকোনো'], ['on7', 'গত ৭ দিনে সক্রিয়'], ['off7', '৭ দিনের বেশি আসেনি'], ['off30', '৩০ দিনের বেশি আসেনি']])}
        ${sel('join', 'যোগ দিয়েছে', [['', 'যেকোনো সময়'], ['1', 'আজ'], ['7', 'গত ৭ দিনে'], ['30', 'গত ৩০ দিনে']])}
      </div>
      <div class="cp-count" id="cpN"></div></div>
    <div class="card"><h3>✉️ কী লিখবেন?</h3>
      <div class="cp-tpl">${TEMPLATES.map((t, i) => `<button class="btn small ghost" data-t="${i}">${esc(t[0])}</button>`).join('')}</div>
      <label class="field"><span>শিরোনাম (সর্বোচ্চ ১২০ অক্ষর)</span><input id="cpT" maxlength="120"></label>
      <label class="field"><span>বার্তা (সর্বোচ্চ ৪০০ অক্ষর)</span><textarea id="cpB" rows="3" maxlength="400"></textarea></label>
      <label class="field"><span>চাপলে কোথায় যাবে</span><select class="input" id="cpL"><option value="#/">হোম</option><option value="#/shop">বইয়ের দোকান</option><option value="#/growth">আমার অগ্রগতি / লিডারবোর্ড</option><option value="#/courses">কোর্স</option><option value="#/wallet">ওয়ালেট</option>${courses.filter((c) => c.published).map((c) => `<option value="#/course/${esc(c.id)}">কোর্স: ${esc(c.title)}</option>`).join('')}<option value="custom">অন্য লিংক…</option></select></label>
      <input class="input hidden" id="cpLc" placeholder="#/book/… বা #/lp/…">
      <div class="cp-prev" id="cpPrev"></div>
      <div class="row-end"><button class="btn big" id="cpGo">📣 পাঠান</button></div>
      <p class="small muted">ছাত্ররা বেল আইকনে পাবে; অ্যাপ/ট্যাব খোলা থাকলে (অনুমতি দিলে) ফোনের নোটিফিকেশনও দেখাবে। অ্যাপ বন্ধ থাকলেও ফোনে পাঠাতে সার্ভার লাগে (Firebase ব্লেজ প্ল্যান) — চাইলে পরে যোগ করা যাবে।</p></div>
    <div class="card"><h3>🕘 আগে পাঠানো</h3>${hist.length ? hist.sort((a, b) => b.at - a.at).slice(0, 30).map((h) => `<div class="txrow"><span><b>${esc(h.title)}</b><br><span class="small muted">${esc(h.who || 'সবাই')} · ${fmtDate(h.at)} · ${esc(h.by || '')}</span></span><b>${toBn(h.count)} জন</b></div>`).join('') : '<p class="muted small" style="margin:0">এখনো পাঠানো হয়নি।</p>'}</div>`;
  const who = () => [f.level && f.level.toUpperCase(), f.ver && (f.ver === 'en' ? 'English Version' : 'বাংলা ভার্সন'), f.group && { science: 'বিজ্ঞান', business: 'ব্যবসায়', humanities: 'মানবিক' }[f.group], f.buy && { course: f.course ? `কোর্স: ${(courses.find((c) => c.id === f.course) || {}).title || ''}` : 'কোর্স কিনেছে', book: 'বই কিনেছে', plan: 'সাবস্ক্রিপশন চালু', none: 'কিছু কেনেনি' }[f.buy], f.act && { on7: '৭ দিনে সক্রিয়', off7: '৭+ দিন আসেনি', off30: '৩০+ দিন আসেনি' }[f.act], f.join && `গত ${toBn(f.join)} দিনে যোগ`].filter(Boolean).join(' · ') || 'সব ছাত্র';
  const count = () => { const n = studs.filter(match).length; $('#cpN', v).innerHTML = `<b>${toBn(n)}</b> জন পাবে <span class="small muted">— ${esc(who())}</span>`; return n; };
  const prev = () => { $('#cpPrev', v).innerHTML = `<div class="cp-note"><span>🔔</span><div><b>${esc($('#cpT', v).value || 'শিরোনাম')}</b><p>${esc($('#cpB', v).value || 'বার্তা এখানে দেখাবে')}</p></div></div>`; };
  $$('[data-f]', v).forEach((s) => s.onchange = () => { f[s.dataset.f] = s.value; if (s.dataset.f === 'buy') v.querySelector('.cp-course').classList.toggle('hidden', s.value !== 'course'); count(); });
  $$('[data-t]', v).forEach((b) => b.onclick = () => { const t = TEMPLATES[+b.dataset.t]; $('#cpT', v).value = t[0]; $('#cpB', v).value = t[1]; $('#cpL', v).value = t[2]; prev(); });
  $('#cpL', v).onchange = () => $('#cpLc', v).classList.toggle('hidden', $('#cpL', v).value !== 'custom');
  ['#cpT', '#cpB'].forEach((s) => $(s, v).oninput = prev);
  count(); prev();
  $('#cpGo', v).onclick = once($('#cpGo', v), async () => {
    const title = $('#cpT', v).value.trim(); const body = $('#cpB', v).value.trim();
    const link = $('#cpL', v).value === 'custom' ? $('#cpLc', v).value.trim() : $('#cpL', v).value;
    if (!title) return toast('শিরোনাম লিখুন', 'bad');
    const tos = studs.filter(match).map((u) => u.uid);
    if (!tos.length) return toast('এই বাছাইয়ে কেউ নেই', 'bad');
    if (!(await confirmBox(`${toBn(tos.length)} জন ছাত্রকে পাঠানো হবে (${esc(who())})। নিশ্চিত?`, 'পাঠান'))) return;
    try {
      await S.notifyMany(tos, title, body, link);
      await S.setOne('pushLog', S.newId('pushLog'), { title, body, link, who: who(), count: tos.length, by: X.adminName ? X.adminName() : '', at: Date.now(), kind: 'note' });
      toast(`📣 ${toBn(tos.length)} জনকে পাঠানো হয়েছে`, 'ok'); renderCampaign(v, X);
    } catch (e) { toast('পাঠানো গেল না: ' + e.message, 'bad'); }
  });

}
