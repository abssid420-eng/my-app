// Admin: students' success stories (shown on the homepage and landing pages) and the
// "someone just bought" popups switch. A story is published only with the student's or parent's
// permission — the form asks for it every time.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, once, compressImage, savingText } from './ui.js';

export async function renderStories(v, X) {
  const S = X.S;
  v.innerHTML = '<div class="spinner"></div>';
  const [list, cfg] = await Promise.all([S.list('stories').catch(() => []), S.getAppSettings()]);
  list.sort((a, b) => (b.at || 0) - (a.at || 0));
  v.innerHTML = `<div class="card"><div class="row-between"><div><h3 style="margin:0">🛒 "এইমাত্র কিনেছেন" পপআপ</h3><span class="small muted">দোকান, বই ও ল্যান্ডিং পেজে আসল অর্ডার থেকে ছোট নোটিফিকেশন — শুধু জেলা আর নামের প্রথম অক্ষর (যেমন "খুলনা থেকে স. কিনেছেন")। গত ৩ দিনের অর্ডার থাকলেই দেখায়।</span></div>
      <label class="check"><input type="checkbox" id="bpOn" ${cfg.buyPop !== false ? "checked" : ""}> চালু</label></div>
      <div class="row" style="margin-top:10px"><label class="field" style="margin:0"><span>⚠️ "মাত্র Xটি বাকি" দেখাবে যখন স্টক এর সমান বা কম</span><input id="lowS" type="number" min="1" max="100" value="${cfg.lowShow || 10}" style="max-width:120px"></label><button class="btn small ghost" id="lowGo" style="align-self:end">সংরক্ষণ</button></div></div>
    <div class="row-between" style="margin:12px 2px"><h3 style="margin:0">⭐ ছাত্রদের সাফল্যের গল্প</h3><button class="btn" id="stNew">${ic('plus')} নতুন গল্প</button></div>
    <p class="small muted" style="margin:0 2px 10px">আসল ছাত্রদের ফল, কয়েক লাইনের কথা আর চাইলে ভিডিও (YouTube লিংক)। হোমপেজ ও প্রতিটা ল্যান্ডিং পেজে দেখায় — Facebook থেকে আসা মানুষের আস্থার সবচেয়ে বড় কারণ। মনগড়া গল্প দেবেন না।</p>
    ${list.length ? `<div class="bk-admin">${list.map((s) => `<div class="bk-row"><span class="bk-thumb" style="${s.photo ? `background-image:url('${esc(s.photo)}')` : ''}"></span>
      <div class="grow"><b>${esc(s.name)}</b> ${s.published ? '<span class="chip ok">দেখাচ্ছে</span>' : '<span class="chip">লুকানো</span>'}<br><span class="small muted">${esc(s.school || '')}${s.result ? ' · ' + esc(s.result) : ''}${s.video ? ' · 🎬 ভিডিও' : ''}</span><br><span class="small">${esc((s.text || '').slice(0, 90))}</span></div>
      <span class="row"><button class="btn small ghost" data-se="${esc(s.id)}">${ic('edit')}</button><button class="btn small ghost" data-sp="${esc(s.id)}">${s.published ? 'লুকাও' : 'দেখাও'}</button><button class="btn small ghost" data-sd="${esc(s.id)}">${ic('trash')}</button></span></div>`).join('')}</div>`
      : '<div class="card empty-state">এখনো কোনো গল্প নেই। ভালো ফল করা ছাত্রদের অনুমতি নিয়ে যোগ করুন।</div>'}`;
  const reload = () => renderStories(v, X);
  $('#lowGo', v).onclick = once($('#lowGo', v), async () => { await S.saveAppSettings({ lowShow: Math.max(1, Math.round(+$('#lowS', v).value || 10)) }); toast('সংরক্ষণ হয়েছে', 'ok'); });
  $('#bpOn', v).onchange = async (e) => { await S.saveAppSettings({ buyPop: e.target.checked }); toast('সংরক্ষণ হয়েছে', 'ok'); };
  $('#stNew', v).onclick = () => edit(S, null, reload);
  $$('[data-se]', v).forEach((b) => b.onclick = () => edit(S, list.find((x) => x.id === b.dataset.se), reload));
  $$('[data-sp]', v).forEach((b) => b.onclick = once(b, async () => { const s = list.find((x) => x.id === b.dataset.sp); await S.setOne('stories', s.id, { published: !s.published }); reload(); }));
  $$('[data-sd]', v).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox('গল্পটা মুছবেন?', 'মুছুন'))) return; await S.delOne('stories', b.dataset.sd); reload(); }));
}

function edit(S, s, done) {
  let photo = (s && s.photo) || '';
  const md = modal(`<h2>⭐ ${s ? 'গল্প এডিট' : 'নতুন সাফল্যের গল্প'}</h2>
    <div class="c-edit-top"><label class="drop c-drop" style="width:110px;height:110px"><input type="file" accept="image/*" id="sF" hidden><span id="sBox"></span></label>
      <div class="grow"><label class="field"><span>নাম *</span><input id="sN" value="${esc((s && s.name) || '')}"></label><label class="field"><span>স্কুল/কলেজ</span><input id="sSc" value="${esc((s && s.school) || '')}"></label></div></div>
    <label class="field"><span>ফল (যেমন: SSC ২০২৬ — GPA 5)</span><input id="sR" value="${esc((s && s.result) || '')}"></label>
    <label class="field"><span>ছাত্র/অভিভাবকের কথা (তাঁর নিজের ভাষায়)</span><textarea id="sT" rows="3" maxlength="300">${esc((s && s.text) || '')}</textarea></label>
    <label class="field"><span>ভিডিও (YouTube লিংক, ঐচ্ছিক)</span><input id="sV" value="${esc((s && s.video) || '')}"></label>
    <label class="check"><input type="checkbox" id="sOk" ${s && s.consent ? 'checked' : ''}> ছাত্র/অভিভাবকের অনুমতি নেওয়া হয়েছে — নাম, ছবি ও কথা ওয়েবসাইটে দেখানো যাবে *</label>
    <label class="check"><input type="checkbox" id="sPub" ${!s || s.published ? 'checked' : ''}> ওয়েবসাইটে দেখাও</label>
    <div class="row-end"><button class="btn" id="sGo">${ic('check')} সংরক্ষণ</button></div>`, { wide: true });
  const draw = () => { $('#sBox', md.el).innerHTML = photo ? `<img src="${esc(photo)}" alt="">` : '<span class="small muted">ছবি দিন</span>'; };
  draw();
  $('#sF', md.el).onchange = async (e) => { try { photo = await compressImage(e.target.files[0], 360, 60000); draw(); toast(`ছবি ছোট করা হলো (${savingText()})`, 'ok'); } catch (er) { toast(er.message, 'bad'); } };
  $('#sGo', md.el).onclick = once($('#sGo', md.el), async () => {
    const name = $('#sN', md.el).value.trim();
    if (!name) return toast('নাম দিন', 'bad');
    if (!$('#sOk', md.el).checked) return toast('অনুমতি ছাড়া গল্প দেওয়া যাবে না', 'bad');
    const data = { name: name.slice(0, 50), school: $('#sSc', md.el).value.trim().slice(0, 60), result: $('#sR', md.el).value.trim().slice(0, 60), text: $('#sT', md.el).value.trim().slice(0, 300), video: $('#sV', md.el).value.trim(), photo, consent: true, published: $('#sPub', md.el).checked };
    await S.setOne('stories', s ? s.id : S.newId('stories'), s ? data : { ...data, at: Date.now() });
    toast('সংরক্ষণ হয়েছে', 'ok'); md.close(); done();
  });

}
