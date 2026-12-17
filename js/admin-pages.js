// Admin page "ওয়েবসাইটের পাতা": write and publish About, Contact, Terms, Refund ... with pictures.
import { $, $$, esc, toast, once, ic, compressImage } from './ui.js';
import { PAGE_IDS, draftOf, titleOf, hasBlanks, siteInfo } from './pages.js';

const MAX_IMAGES = 3;

export async function renderPagesAdmin(v, { S }) {
  v.innerHTML = '<div class="spinner"></div>';
  const site = await siteInfo(S, true);
  const saved = {};
  await Promise.all(PAGE_IDS.map(async (id) => { saved[id] = await S.getOne('config', `page_${id}`).catch(() => null); }));
  let open = PAGE_IDS[0];
  let images = [];
  let banner = site.banner || '';

  const draw = () => {
    const p = saved[open] || draftOf(open);
    images = [...(p.images || [])];
    v.innerHTML = `<div class="metric-tabs">${PAGE_IDS.map((id) => `<button type="button" data-p="${id}" class="${id === open ? 'on' : ''}">${titleOf(id)}${(saved[id] || {}).published ? ' ✓' : ''}</button>`).join('')}</div>
      <div class="card"><div class="row-between"><h2>${ic('file')} ${titleOf(open)}</h2><span class="chip ${p.published ? 'ok' : 'warn'}">${p.published ? 'প্রকাশিত' : 'খসড়া'}</span></div>
        <label class="field"><span>শিরোনাম</span><input id="pgT"></label>
        <label class="field"><span>লেখা ("## " দিলে শিরোনাম, "- " দিলে তালিকা)</span><textarea id="pgB" rows="16"></textarea></label>
        <p class="muted small">[ ] চিহ্নের জায়গাগুলো আপনার তথ্য দিয়ে বদলান। একটাও বাকি থাকলে প্রকাশ হবে না।</p>
        <div id="pgImgs" class="doc-thumbs"></div>
        <label class="btn small ghost">${ic('image')} ছবি যোগ করুন<input type="file" id="pgFile" accept="image/*" hidden></label>
        <label class="check"><input type="checkbox" id="pgOn" ${p.published ? 'checked' : ''}> প্রকাশ করুন (ছাত্র ও ভিজিটর দেখবে)</label>
        <div class="row-end"><a class="btn ghost" href="index.html#/page/${open}" target="_blank" rel="noopener">দেখুন</a><button type="button" class="btn" id="pgSave">সেভ</button></div></div>
      <div class="card"><h2>${ic('tag')} সব পাতার নিচে যা থাকবে</h2>
        <label class="field"><span>ট্রেড লাইসেন্স নম্বর</span><input id="stL"></label>
        <label class="field"><span>প্রতিষ্ঠানের ইমেইল</span><input id="stE" type="email"></label>
        <p class="muted small">পেমেন্ট ব্যানার (SSLCommerz যে ছবি দেয়)</p><div id="stB" class="doc-thumbs"></div>
        <label class="btn small ghost">${ic('image')} ব্যানার বাছুন<input type="file" id="stFile" accept="image/*" hidden></label>
        <div class="row-end"><button type="button" class="btn" id="stSave">সেভ</button></div></div>`;
    $('#pgT', v).value = p.title || '';
    $('#pgB', v).value = p.body || '';
    $('#stL', v).value = site.licence || '';
    $('#stE', v).value = site.email || '';
    const thumbs = () => {
      $('#pgImgs', v).innerHTML = images.map((src, i) => `<span><img src="${esc(src)}" alt=""><button type="button" data-x="${i}" aria-label="ছবি সরান">×</button></span>`).join('');
      $$('[data-x]', v).forEach((b) => b.onclick = () => { images.splice(+b.dataset.x, 1); thumbs(); });
      $('#stB', v).innerHTML = banner ? `<span><img src="${esc(banner)}" alt=""><button type="button" id="stBx" aria-label="ব্যানার সরান">×</button></span>` : '';
      if ($('#stBx', v)) $('#stBx', v).onclick = () => { banner = ''; thumbs(); };
    };
    thumbs();
    $$('[data-p]', v).forEach((b) => b.onclick = () => { open = b.dataset.p; draw(); });
    $('#pgFile', v).onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (images.length >= MAX_IMAGES) return toast('একটা পাতায় সর্বোচ্চ ৩টা ছবি', 'bad');
      try { images.push(await compressImage(f, 1100, 220000)); thumbs(); } catch (er) { toast(er.message, 'bad'); }
    };
    $('#stFile', v).onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { banner = await compressImage(f, 1200, 200000); thumbs(); } catch (er) { toast(er.message, 'bad'); }
    };
    $('#pgSave', v).onclick = once($('#pgSave', v), async () => {
      const data = { title: $('#pgT', v).value.trim() || titleOf(open), body: $('#pgB', v).value.trim(), images, published: $('#pgOn', v).checked };
      if (data.published && hasBlanks(data.body)) return toast('[ ] জায়গাগুলো পূরণ করে তারপর প্রকাশ করুন', 'bad');
      try {
        await S.setOne('config', `page_${open}`, data, false);
        saved[open] = data;
        site.published = PAGE_IDS.filter((id) => (saved[id] || {}).published);
        await S.setOne('config', 'siteinfo', { published: site.published });
        toast('সংরক্ষণ হয়েছে', 'ok');
        draw();
      } catch (e) { toast(e.message, 'bad'); }
    });
    $('#stSave', v).onclick = once($('#stSave', v), async () => {
      try {
        Object.assign(site, { licence: $('#stL', v).value.trim(), email: $('#stE', v).value.trim(), banner });
        await S.setOne('config', 'siteinfo', { licence: site.licence, email: site.email, banner });
        toast('সংরক্ষণ হয়েছে', 'ok');
      } catch (e) { toast(e.message, 'bad'); }
    });
  };
  draw();
}
