// কাউন্সেলিং: a 10-minute video talk with a BUET / medical student. A counsellor is a tutors/{id}
// entry with kind 'counsel'; booking, payment and the one-person-per-slot lock are the live-class ones.
import { $, $$, esc, toBn, toast, confirmBox, ic, icon, once, fmtDate } from './ui.js';
import { payDirect, canPayDirect } from './directpay.js';
import { freeStarts, hhmm, WEEK } from './shop.js';
import { loadXp } from './engage.js';

export const MIN_FEE = 50;
const DUR = 10;
const DAY = 86400000;
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const av = (t) => `<span class="tutor-av" style="${t.photo ? `background-image:url('${esc(t.photo)}')` : ''}">${t.photo ? '' : esc((t.name || '?').slice(0, 1))}</span>`;
let pick = { id: '', date: '', who: 'guardian', note: '' };

export async function renderCounsel(C) {
  C.setTop('কাউন্সেলিং', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  let list = [];
  let mine = [];
  try {
    [list, mine] = await Promise.all([C.S.list('tutors', 'active', true), C.S.list('bookings', 'uid', C.user.uid).catch(() => [])]);
  } catch (e) { C.root.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  if (!location.hash.startsWith('#/counsel')) return;
  list = list.filter((t) => t.kind === 'counsel' && (!t.demo || C.staff) && Number((t.prices || {})[DUR]) >= MIN_FEE);
  const t = list.find((x) => x.id === pick.id) || list[0];
  const upcoming = mine.filter((b) => b.kind === 'counsel' && b.status === 'confirmed' && b.date >= dk(Date.now())).sort((a, b) => (a.date + String(a.start).padStart(4, '0')).localeCompare(b.date + String(b.start).padStart(4, '0')));
  const head = `<section class="plan-hero"><p>১০ মিনিটের ভিডিও কল</p><h1>পড়াশোনার পরামর্শ</h1><p class="small">BUET ও মেডিকেলের ভাইয়া-আপুদের সাথে — অভিভাবক বা ছাত্র যে কেউ</p></section>
    ${upcoming.map((b) => { const d = new Date(`${b.date}T12:00:00`); return `<div class="card"><h3>${ic('calendar')} তোমার বুকিং</h3><p><b>${esc(b.tname)}</b> · ${WEEK[d.getDay()]}বার ${fmtDate(d.getTime())} · ${hhmm(b.start)}</p>${b.meet ? `<a class="btn block" target="_blank" rel="noopener" href="${esc(b.meet)}">${ic('video')} সময় হলে ভিডিও কলে ঢোকো</a>` : '<p class="small muted">ভিডিও লিংক সময়ের আগে জানানো হবে।</p>'}</div>`; }).join('')}`;
  if (!t) { C.root.innerHTML = `${head}<div class="card empty-state"><div class="big">${icon('users')}</div>কাউন্সেলররা শিগগিরই যোগ দিচ্ছেন।</div>`; return; }
  pick.id = t.id;
  const fee = Number(t.prices[DUR]);
  const locks = await C.S.list('locks', 'tid', t.id).catch(() => []);
  // only days that still have a free time
  const days = Array.from({ length: 14 }, (_, i) => dk(Date.now() + i * DAY)).filter((d) => freeStarts(t, d, DUR, new Set(locks.filter((l) => l.date === d).map((l) => l.min))).length);
  if (!days.includes(pick.date)) pick.date = days[0] || '';
  const taken = new Set(locks.filter((l) => l.date === pick.date).map((l) => l.min));
  const starts = pick.date ? freeStarts(t, pick.date, DUR, taken) : [];
  C.root.innerHTML = `${head}
    <div class="card"><h3>কার সাথে কথা বলবে?</h3>${list.map((x) => `<button type="button" class="tutor ${x.id === t.id ? 'on' : ''}" data-c="${esc(x.id)}">${av(x)}<span class="grow"><b>${esc(x.name)}</b><span class="small t-head">${esc(x.headline || x.institution || '')}</span><span class="small">১০ মিনিট · ৳${toBn(x.prices[DUR])}</span></span></button>`).join('')}</div>
    <div class="card"><h3>কোন দিন?</h3>${days.length ? `<div class="pills days">${days.map((d) => { const x = new Date(`${d}T12:00:00`); return `<button data-day="${d}" class="${d === pick.date ? 'on' : ''}"><b>${WEEK[x.getDay()]}</b>${toBn(x.getDate())}/${toBn(x.getMonth() + 1)}</button>`; }).join('')}</div>` : '<p class="muted">সামনে কোনো ফাঁকা দিন নেই।</p>'}</div>
    <div class="card"><h3>কথা বলবেন কে, কী নিয়ে?</h3><div class="pills"><button type="button" data-who="guardian" class="${pick.who === 'guardian' ? 'on' : ''}">অভিভাবক</button><button type="button" data-who="student" class="${pick.who === 'student' ? 'on' : ''}">ছাত্র নিজে</button></div>
      <label class="field"><span>পড়ার এখনকার অবস্থা বা সমস্যা (ঐচ্ছিক)</span><textarea id="cnNote" rows="3" maxlength="500" placeholder="যেমন: পড়ে কিন্তু পরীক্ষায় নম্বর কম আসে, পদার্থে ভয় পায়">${esc(pick.note)}</textarea></label>
      <p class="small muted">গত ৩০ দিনের পড়ার সারাংশ কাউন্সেলরকে জানানো হবে, যাতে ১০ মিনিট কাজে লাগে।</p></div>
    <div class="card"><h3>কখন? (ফি ৳${toBn(fee)})</h3>${starts.length ? `<div class="pills times">${starts.map((s) => `<button data-start="${s}">${hhmm(s)}</button>`).join('')}</div><p class="small muted">সময় চাপলেই বুকিংয়ের ধাপ আসবে।</p>` : '<p class="muted">এই দিনে ফাঁকা সময় নেই — অন্য দিন দেখো।</p>'}</div>`;
  const again = () => { pick.note = $('#cnNote')?.value || pick.note; renderCounsel(C); };
  $$('[data-c]').forEach((b) => b.onclick = () => { pick.id = b.dataset.c; again(); });
  $$('[data-day]').forEach((b) => b.onclick = () => { pick.date = b.dataset.day; again(); });
  $$('[data-who]').forEach((b) => b.onclick = () => { pick.who = b.dataset.who; $$('[data-who]').forEach((x) => x.classList.toggle('on', x === b)); });
  $$('[data-start]').forEach((b) => { b.onclick = once(b, () => book(C, t, fee, +b.dataset.start)); });
}

async function book(C, t, price, start) {
  const w = C.wallet();
  const direct = !w || w.balance < price;
  if (direct && !canPayDirect(C)) { toast(`ওয়ালেটে ৳${toBn(price - ((w && w.balance) || 0))} কম আছে। আগে রিচার্জ করো।`, 'bad'); return C.go('#/wallet'); }
  const day = new Date(`${pick.date}T12:00:00`);
  const when = `${WEEK[day.getDay()]}বার ${fmtDate(day.getTime())}, ${hhmm(start)}`;
  if (!direct && !(await confirmBox(`<b>${esc(t.name)}</b>-এর সাথে ১০ মিনিট — ${when}।<br>৳${toBn(price)} ওয়ালেট থেকে কাটা হবে।`, 'বুক করো', 'না'))) return;
  const note = ($('#cnNote')?.value || '').trim().slice(0, 500);
  const x = C.S.engage ? await loadXp(C.S, C.user.uid).catch(() => null) : null;
  const summary = x ? `৩০ দিনে ${toBn(x.stats.days30)} দিন পড়েছে, ${toBn(x.stats.mcq30)} MCQ${x.stats.tested ? `, সঠিক ${toBn(x.stats.accuracy)}%` : ''}, লেভেল ${toBn(x.level.n)}${x.weak.length ? `; দুর্বল: ${x.weak.map((q) => q.topic).join(', ')}` : ''}` : '';
  const id = C.S.newId('bookings');
  const locks = [{ id: `${t.id}_${pick.date}_${start}`, data: { tid: t.id, date: pick.date, min: start, uid: C.user.uid, booking: id } }];
  const data = { uid: C.user.uid, sname: C.profile.name || '', sphone: C.profile.phone || '', tid: t.id, tname: t.name || '', type: 'session', kind: 'counsel', who: pick.who, note, summary, date: pick.date, start, dur: DUR, price, status: 'confirmed', meet: t.meet || '' };
  const args = { uid: C.user.uid, ref: `booking_${id}`, price, note: `কাউন্সেলিং: ${t.name}`, create: [{ col: 'bookings', id, data }], locks };
  if (direct) return void payDirect(C, { price, title: `কাউন্সেলিং: ${esc(t.name)}`, back: '#/counsel', done: 'কাউন্সেলিং বুক হয়েছে!', run: { type: 'purchase', args } });
  try {
    await C.S.purchase(args);
    await C.refreshWallet();
    pick.note = '';
    toast('কাউন্সেলিং বুক হয়েছে!', 'ok');
    renderCounsel(C);
  } catch (e) { toast(e.message, 'bad'); renderCounsel(C); }
}
