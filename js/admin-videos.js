// Admin: video lectures for each chapter — YouTube (or Drive) links shown on the chapter page next
// to the practice. Nothing is uploaded: YouTube stores and compresses the videos, so it costs nothing.
import { $, $$, esc, toBn, toast, once } from './ui.js';
import { chapterKey } from './curriculum.js';

let pick = '';
export async function renderVideos(v, X) {
  const S = X.S;
  const subs = Object.entries(X.cur.levels || {}).flatMap(([lv, L]) => (L.subjects || []).map((s) => ({ lv, s })));
  if (!pick && subs[0]) pick = `${subs[0].lv}|${subs[0].s.id}`;
  const [lv, sid] = pick.split('|');
  const sub = (subs.find((x) => x.lv === lv && x.s.id === sid) || {}).s;
  v.innerHTML = '<div class="spinner"></div>';
  const keys = sub ? sub.chapters.map((c) => chapterKey(lv, sid, c.id)) : [];
  const docs = await Promise.all(keys.map((k) => S.getOne('chvideos', k).catch(() => null)));
  v.innerHTML = `<div class="card"><p class="small muted" style="margin-top:0">প্রতিটা অধ্যায়ে ভিডিও লেকচার যোগ করুন — ছাত্ররা অধ্যায়ের পাতায় প্র্যাকটিসের ঠিক উপরে দেখবে। প্রতি লাইনে: <b>শিরোনাম | YouTube লিংক</b>। ভিডিও YouTube-এ (Unlisted রাখলেও চলে) আপলোড করুন — এতে আমাদের কোনো স্টোরেজ খরচ নেই, আর ভিডিও নিজে থেকে ছোট হয়ে দ্রুত চলে।</p>
      <select class="input" id="vSub">${subs.map((x) => `<option value="${x.lv}|${esc(x.s.id)}" ${pick === `${x.lv}|${x.s.id}` ? 'selected' : ''}>${x.lv.toUpperCase()} — ${esc(x.s.name)}</option>`).join('')}</select></div>
    ${sub ? sub.chapters.map((c, i) => { const list = ((docs[i] && docs[i].list) || []); return `<div class="card vd-ch"><div class="row-between"><b>${toBn(i + 1)}. ${esc(c.name)}</b><span class="small muted">${list.length ? `🎬 ${toBn(list.length)}টি ভিডিও` : 'ভিডিও নেই'}</span></div>
      <textarea class="input" rows="${Math.max(2, list.length + 1)}" data-vk="${esc(keys[i])}" placeholder="অধ্যায়ের মূল ধারণা | https://youtu.be/...">${esc(list.map((x) => `${x.t} | ${x.url}`).join('\n'))}</textarea></div>`; }).join('') : '<div class="card">কোনো বিষয় নেই।</div>'}
    ${sub ? '<div class="row-end"><button class="btn big" id="vSave">সব সংরক্ষণ</button></div>' : ''}`;
  $('#vSub', v).onchange = (e) => { pick = e.target.value; renderVideos(v, X); };
  if ($('#vSave', v)) $('#vSave', v).onclick = once($('#vSave', v), async () => {
    let n = 0, bad = 0;
    for (const ta of $$('[data-vk]', v)) {
      const list = ta.value.split('\n').map((l) => l.split('|')).filter((p) => p.length >= 2 && p.slice(1).join('|').trim()).map((p) => ({ t: p[0].trim().slice(0, 80), url: p.slice(1).join('|').trim() }));
      bad += list.filter((x) => !/^https?:\/\//.test(x.url)).length;
      const good = list.filter((x) => /^https?:\/\//.test(x.url)).slice(0, 20);
      const had = docs[keys.indexOf(ta.dataset.vk)];
      if (!good.length && !had) continue;
      await S.setOne('chvideos', ta.dataset.vk, { list: good }, false); n++;
    }
    toast(`${toBn(n)}টি অধ্যায় হালনাগাদ হলো${bad ? ` · ${toBn(bad)}টি লাইনে লিংক ঠিক নেই (https:// দিয়ে শুরু হতে হবে)` : ''}`, bad ? 'bad' : 'ok');
    renderVideos(v, X);
  });
}
