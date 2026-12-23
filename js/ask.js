// ভাইয়া-আপুকে প্রশ্ন: any question a student is stuck on, typed or photographed. It is a support ticket
// (kind 'doubt'), so the team answers it from the same ticket page; three a day.
import { $, $$, esc, toBn, toast, once, ic, fmtDate, compressImage } from './ui.js';

const PER_DAY = 3;
const chip = (s) => (s === 'open' ? ['warn', 'অপেক্ষমাণ'] : s === 'answered' ? ['ok', 'উত্তর এসেছে'] : ['gray', 'বন্ধ']);

export async function renderAsk(root, { S, user, profile, subjects, notifyTeam }) {
  root.innerHTML = '<div class="spinner"></div>';
  let mine = [];
  try { mine = (await S.myTickets(user.uid)).filter((t) => t.kind === 'doubt'); } catch (e) { root.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  if (!location.hash.startsWith('#/ask')) return;
  const bdDay = (t) => new Date(new Date(t).getTime() + 216e5).toISOString().slice(0, 10);
  const today = bdDay(Date.now());
  const left = PER_DAY - mine.filter((t) => bdDay(t.createdAt || 0) === today).length;
  let img = '';
  root.innerHTML = `<section class="plan-hero"><p>কোনো অংক বা প্রশ্নে আটকে গেছ?</p><h1>ভাইয়া-আপুকে প্রশ্ন করো</h1></section>
    ${left > 0 ? `<div class="card"><label class="field"><span>বিষয়</span><select id="akS">${subjects.map((s) => `<option>${esc(s)}</option>`).join('')}<option>অন্যান্য</option></select></label>
      <label class="field"><span>প্রশ্নটা লেখো</span><textarea id="akT" rows="4" maxlength="1500" placeholder="যেমন: এই অংকের দ্বিতীয় লাইনটা কীভাবে এলো"></textarea></label>
      <label class="btn ghost block">${ic('image')} <span id="akL">প্রশ্নের ছবি দাও (ঐচ্ছিক)</span><input id="akP" type="file" accept="image/*" hidden></label>
      <img id="akV" alt="" class="ak-img" hidden>
      <button type="button" class="btn block big" id="akGo">${ic('send')} পাঠাও</button>
      <p class="muted small center">আজ আরও ${toBn(left)}টি প্রশ্ন করতে পারবে</p></div>`
    : '<div class="card center"><b>আজকের ৩টি প্রশ্ন করা হয়ে গেছে।</b><p class="muted small">কাল আবার করতে পারবে।</p></div>'}
    ${mine.length ? '<div class="section-h"><h3>আমার প্রশ্ন</h3></div>' : ''}${mine.map((t) => `<div class="card"><div class="row-between"><span class="small muted">${esc(t.subject || '')} · ${fmtDate(t.createdAt)}</span><span class="chip ${chip(t.status)[0]}">${chip(t.status)[1]}</span></div>
      <p>${esc(t.message || '')}</p>${t.img && t.img.startsWith('data:image/') ? `<img class="ak-img" alt="" src="${esc(t.img)}">` : ''}
      ${t.reply ? `<div class="expl"><div class="expl-h">উত্তর${t.repliedByName ? ` — ${esc(t.repliedByName)}` : ''}</div><div>${esc(t.reply).replace(/\n/g, '<br>')}</div></div>` : ''}
      ${t.videoLink && /^https?:\/\//.test(t.videoLink) ? `<a class="btn small" target="_blank" rel="noopener" href="${esc(t.videoLink)}">ভিডিও দেখো</a>` : ''}</div>`).join('')}`;
  if (left <= 0) return;
  $('#akP').onchange = async (e) => {
    try { img = await compressImage(e.target.files[0], 1000, 220000); $('#akV').src = img; $('#akV').hidden = false; $('#akL').textContent = 'ছবি বদলাও'; } catch (er) { toast(er.message, 'bad'); }
  };
  const go = $('#akGo');
  go.onclick = once(go, async () => {
    const message = $('#akT').value.trim();
    if (message.length < 5 && !img) return toast('প্রশ্নটা লেখো বা ছবি দাও', 'bad');
    const subject = $('#akS').value;
    try {
      await S.createTicket({ uid: user.uid, name: profile.name || '', email: profile.email || '', kind: 'doubt', subject, chapterKey: '', message, img, wantsVideo: false });
      notifyTeam(subject);
      toast('প্রশ্ন পাঠানো হয়েছে। উত্তর এলে জানানো হবে।', 'ok');
      renderAsk(root, { S, user, profile, subjects, notifyTeam });
    } catch (e) { toast(`পাঠানো যায়নি: ${e.message}`, 'bad'); }
  });
}
