// Counsellors (BUET / medical students) and their bookings. The counsellor's own phone number is kept in
// secrets/counsel (staff only), never in the public profile.
import { $, $$, esc, toBn, toast, modal, confirmBox, once, ic, fmtDate, compressImage } from './ui.js';
import { hhmm, WEEK } from './shop.js';
import { MIN_FEE } from './counsel.js';

const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const key = (b) => `${b.date}${String(b.start).padStart(4, '0')}`;
const wa = (phone, text) => `https://wa.me/${/^01\d{9}$/.test(phone || '') ? `88${phone}` : ''}?text=${encodeURIComponent(text)}`;

export async function renderCounselAdmin(v, ctx) {
  const { S, refund } = ctx;
  v.innerHTML = '<div class="spinner"></div>';
  let tutors;
  let bookings;
  let phones;
  try {
    [tutors, bookings, phones] = await Promise.all([S.list('tutors'), S.list('bookings'), S.getOne('secrets', 'counsel').catch(() => null)]);
  } catch (e) { v.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  phones = phones || {};
  const people = tutors.filter((t) => t.kind === 'counsel');
  const mine = bookings.filter((b) => b.kind === 'counsel').sort((a, b) => key(a).localeCompare(key(b)));
  const open = mine.filter((b) => b.status === 'confirmed');
  const sold = mine.filter((b) => !['cancelled', 'declined'].includes(b.status));
  const month = dk(Date.now()).slice(0, 7);
  const when = (b) => `${WEEK[new Date(`${b.date}T12:00:00`).getDay()]}বার ${fmtDate(new Date(`${b.date}T12:00:00`).getTime())}, ${hhmm(b.start)}`;
  const again = () => renderCounselAdmin(v, ctx);
  v.innerHTML = `<div class="kpi-mini"><span>অপেক্ষায় <b>${toBn(open.length)}</b></span><span>মোট বিক্রি <b>৳${toBn(sold.reduce((a, b) => a + b.price, 0))}</b></span><span>এ মাসে <b>${toBn(sold.filter((b) => b.date.startsWith(month)).length)}</b>টি</span></div>
    <div class="card"><h3>${ic('calendar')} সামনের বুকিং</h3>${open.length ? open.map((b) => `<div class="ex-sub"><span class="grow"><b>${when(b)}</b> · ${esc(b.tname)}<br><small class="muted">${esc(b.sname)} (${b.who === 'guardian' ? 'অভিভাবক' : 'ছাত্র'}) · ${esc(b.sphone || '')}${b.note ? `<br>সমস্যা: ${esc(b.note)}` : ''}${b.summary ? `<br>${esc(b.summary)}` : ''}</small></span>
      <a class="btn small ${b.told ? 'ghost' : ''}" target="_blank" rel="noopener" data-told="${esc(b.id)}" href="${wa(phones[b.tid], `কাউন্সেলিং: ${when(b)} (১০ মিনিট)\nছাত্র: ${b.sname} — কথা বলবেন ${b.who === 'guardian' ? 'অভিভাবক' : 'ছাত্র নিজে'}\n${b.note ? `সমস্যা: ${b.note}\n` : ''}${b.summary}\nভিডিও: ${b.meet}`)}">${b.told ? 'আবার জানান' : 'কাউন্সেলরকে জানান'}</a>
      <button type="button" class="btn small ghost" data-done="${esc(b.id)}">হয়ে গেছে</button><button type="button" class="btn small ghost" data-cancel="${esc(b.id)}">বাতিল ও ফেরত</button></div>`).join('') : '<p class="muted">কোনো বুকিং অপেক্ষায় নেই।</p>'}</div>
    <div class="card"><div class="row-between"><h3 style="margin:0">${ic('users')} কাউন্সেলর</h3><button type="button" class="btn small" id="cnAdd">${ic('plus')} নতুন কাউন্সেলর</button></div>
      ${people.length ? people.map((t) => `<div class="ex-sub"><span class="grow"><b>${esc(t.name)}</b> <span class="chip ${t.active ? 'ok' : ''}">${t.active ? 'চালু' : 'বন্ধ'}</span><br><small class="muted">${esc(t.headline || '')} · ৳${toBn((t.prices || {})[10] || 0)} · করেছেন ${toBn(sold.filter((b) => b.tid === t.id && b.status === 'done').length)}টি</small></span><button type="button" class="btn small ghost" data-edit="${esc(t.id)}">${ic('edit')} বদলান</button></div>`).join('') : '<p class="muted">এখনো কেউ নেই। "নতুন কাউন্সেলর" চাপুন।</p>'}</div>`;
  $$('[data-told]', v).forEach((a) => a.addEventListener('click', () => { S.setOne('bookings', a.dataset.told, { told: true }).catch(() => {}); }));
  $$('[data-done]', v).forEach((b) => b.onclick = once(b, async () => { await S.setOne('bookings', b.dataset.done, { status: 'done' }); again(); }));
  $$('[data-cancel]', v).forEach((b) => b.onclick = once(b, async () => {
    const bk = open.find((x) => x.id === b.dataset.cancel);
    if (!(await confirmBox(`${esc(bk.sname)}-এর বুকিং বাতিল করে ৳${toBn(bk.price)} ওয়ালেটে ফেরত দেবেন?`, 'বাতিল ও ফেরত'))) return;
    try {
      await refund(bk); // marks the booking cancelled and returns the money together, or neither
      S.notify(bk.uid, 'কাউন্সেলিং বাতিল হয়েছে', `${when(bk)} — ৳${toBn(bk.price)} ওয়ালেটে ফেরত`, '#/counsel');
      toast('বাতিল ও ফেরত হয়েছে', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
    again();
  }));
  $('#cnAdd', v).onclick = () => edit(S, null, phones, again);
  $$('[data-edit]', v).forEach((b) => b.onclick = () => edit(S, people.find((t) => t.id === b.dataset.edit), phones, again));
}

function edit(S, t0, phones, done) {
  const t = t0 || { name: '', headline: '', meet: '', avail: {}, prices: { 10: MIN_FEE }, active: true };
  const days = Object.keys(t.avail || {}).filter((d) => (t.avail[d] || []).length).map(Number);
  const first = days.length ? t.avail[days[0]][0] : { a: 20 * 60, b: 21 * 60 };
  const opts = (sel) => Array.from({ length: 73 }, (_, i) => 360 + i * 15).filter((m) => m <= 1440).map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${hhmm(m)}</option>`).join('');
  let photo = t.photo || '';
  const md = modal(`<h2>${t0 ? 'কাউন্সেলর বদলান' : 'নতুন কাউন্সেলর'}</h2>
    <label class="field"><span>নাম *</span><input id="cnN" value="${esc(t.name || '')}"></label>
    <label class="field"><span>পরিচয় (যেমন: বুয়েট, CSE ৩য় বর্ষ)</span><input id="cnH" maxlength="90" value="${esc(t.headline || '')}"></label>
    <label class="field"><span>ছবি (ঐচ্ছিক)</span><input id="cnP" type="file" accept="image/*"></label>
    <label class="field"><span>Google Meet লিংক *</span><input id="cnL" value="${esc(t.meet || '')}" placeholder="https://meet.google.com/..."></label>
    <label class="field"><span>কাউন্সেলরের WhatsApp নম্বর (শুধু আপনি দেখবেন)</span><input id="cnW" type="tel" value="${esc(phones[t0 && t0.id] || '')}" placeholder="01XXXXXXXXX"></label>
    <label class="field"><span>ফি, ১০ মিনিট (কমপক্ষে ৳${toBn(MIN_FEE)})</span><input id="cnF" type="number" min="${MIN_FEE}" value="${(t.prices || {})[10] || MIN_FEE}"></label>
    <p class="small muted">কোন কোন দিন ফাঁকা</p><div class="pills">${WEEK.map((w, i) => `<button type="button" data-wd="${i}" class="${days.includes(i) ? 'on' : ''}">${w}</button>`).join('')}</div>
    <div class="form-row"><label class="field"><span>শুরু</span><select id="cnA">${opts(first.a)}</select></label><label class="field"><span>শেষ</span><select id="cnB">${opts(first.b)}</select></label></div>
    <label class="check"><input type="checkbox" id="cnOn" ${t.active ? 'checked' : ''}> ছাত্রদের দেখাও</label>
    <button type="button" class="btn block" id="cnSave">সেভ</button>`);
  $$('[data-wd]', md.el).forEach((b) => b.onclick = () => b.classList.toggle('on'));
  $('#cnP', md.el).onchange = async (e) => { try { photo = await compressImage(e.target.files[0], 400, 70000); toast('ছবি নেওয়া হয়েছে', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
  const save = $('#cnSave', md.el);
  save.onclick = once(save, async () => {
    const name = $('#cnN', md.el).value.trim();
    const meet = $('#cnL', md.el).value.trim();
    const fee = Math.round(Number($('#cnF', md.el).value) || 0);
    const a = Number($('#cnA', md.el).value);
    const b = Number($('#cnB', md.el).value);
    const picked = $$('[data-wd].on', md.el).map((x) => x.dataset.wd);
    const phone = $('#cnW', md.el).value.replace(/\D/g, '').replace(/^88/, '');
    if (!name) return toast('নাম দিন', 'bad');
    if (!/^https:\/\//.test(meet)) return toast('ভিডিও কলের পুরো লিংক দিন (https://…)', 'bad');
    if (fee < MIN_FEE) return toast(`ফি কমপক্ষে ৳${toBn(MIN_FEE)}`, 'bad');
    if (!picked.length || b <= a) return toast('দিন আর সময় ঠিক করে দিন', 'bad');
    const id = t0 ? t0.id : `c_${S.newId('tutors')}`;
    try {
      await S.setOne('tutors', id, { kind: 'counsel', name, headline: $('#cnH', md.el).value.trim(), photo, meet, platform: 'Google Meet', prices: { 10: fee }, avail: Object.fromEntries(picked.map((d) => [d, [{ a, b }]])), active: $('#cnOn', md.el).checked, subjects: ['কাউন্সেলিং'] }, false);
      if (phone) await S.setOne('secrets', 'counsel', { [id]: phone });
      md.close();
      toast('সেভ হয়েছে', 'ok');
      done();
    } catch (e) { toast(e.message, 'bad'); }
  });
}
