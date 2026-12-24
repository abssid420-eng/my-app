// Admin page "ওয়েবসাইটের পাতা": write and publish About, Contact, Terms, Refund ... with pictures.
import { $, $$, esc, toast, once, ic, compressImage } from './ui.js';
import { PAGE_IDS, draftOf, titleOf, hasBlanks, siteInfo, fill } from './pages.js';
import { ORG } from './config.js';

const MAX_IMAGES = 3;
// [key, label, kind]
const FIELDS = [
  ['phone', 'ফোন নম্বর (কল)', 'num'],
  ['whatsapp', 'WhatsApp নম্বর', 'num'],
  ['email', 'ইমেইল', 'email'],
  ['address', 'ঠিকানা', 'text'],
  ['hours', 'কখন খোলা থাকে', 'text'],
  ['map', 'Google Map লিংক', 'url'],
  ['facebook', 'Facebook পেজ লিংক', 'url'],
  ['youtube', 'YouTube চ্যানেল লিংক', 'url'],
];
// "০১৯৪০-৩৯৭৭০৩" or "+8801940397703" → "01940397703"
const cleanNum = (v) => v.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[\s-]/g, '').replace(/^\+?88/, '');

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
      <div class="card"><div class="row-between"><h2>${ic('file')} ${titleOf(open)}</h2><span class="chip ${p.published ? 'ok' : 'warn'}">${p.published ? 'পাবলিশড' : 'ড্রাফট'}</span></div>
        <label class="field"><span>শিরোনাম</span><input id="pgT"></label>
        <label class="field"><span>লেখা ("## " দিলে শিরোনাম, "- " দিলে লিস্ট)</span><textarea id="pgB" rows="16"></textarea></label>
        <p class="muted small">[ ] চিহ্নের জায়গাগুলো আপনার তথ্য দিয়ে বদলান। একটাও বাকি থাকলে পাবলিশ হবে না।</p>
        <div id="pgImgs" class="doc-thumbs"></div>
        <label class="btn small ghost">${ic('image')} ছবি যোগ করুন<input type="file" id="pgFile" accept="image/*" hidden></label>
        <label class="check"><input type="checkbox" id="pgOn" ${p.published ? 'checked' : ''}> পাবলিশ করুন (ছাত্র ও ভিজিটর দেখবে)</label>
        <div class="row-end"><a class="btn ghost" href="index.html#/page/${open}" target="_blank" rel="noopener">দেখুন</a><button type="button" class="btn" id="pgSave">সেভ</button></div></div>
      <div class="card"><h2>${ic('phone')} যোগাযোগের তথ্য</h2>
        <p class="muted small">এখানে বদলালে হেডারের WhatsApp, যোগাযোগ পাতা, পাতার নিচের অংশ — সব জায়গায় বদলে যাবে। পাতার লেখায় {ফোন}, {হোয়াটসঅ্যাপ}, {ইমেইল}, {ঠিকানা}, {সময়} লিখলে সেখানেও নিজে বসবে।</p>
        ${FIELDS.map(([k, label]) => `<label class="field"><span>${label}</span><input data-ct="${k}"></label>`).join('')}
        <div class="row-end"><button type="button" class="btn" id="ctSave">সেভ</button></div></div>
      <div class="card"><h2>${ic('pencil')} ফ্রি মডেল টেস্ট (লগইন ছাড়া)</h2>
        <p class="muted small">যে কেউ এই লিংকে পরীক্ষা দিতে পারবে — Facebook-এ শেয়ার করুন। বাছাই করা অধ্যায়ের ২০টি প্রশ্ন দেখানো হবে (ছবিওয়ালা প্রশ্ন বাদ)। বদল দেখা যেতে ১০ মিনিট লাগতে পারে।</p>
        <label class="field"><span>অধ্যায়</span><select id="ftKey"><option value="">বন্ধ — কোনো ফ্রি টেস্ট নেই</option></select></label>
        <div class="row-end"><a class="btn ghost" href="https://orbitacademyonline.com/free-test" target="_blank" rel="noopener">দেখুন</a><button type="button" class="btn ghost" id="ftCopy">${ic('copy')} লিংক কপি</button><button type="button" class="btn" id="ftSave">সেভ</button></div></div>
      <div class="card"><h2>${ic('tag')} সব পাতার নিচে যা থাকবে</h2>
        <label class="field"><span>ট্রেড লাইসেন্স নম্বর</span><input id="stL"></label>
        <div class="form-row"><label class="field"><span>লাইসেন্সে প্রতিষ্ঠানের নাম (যেমন TOUR SHONGI)</span><input id="stN"></label><label class="field"><span>লাইসেন্সে লেখা নিবন্ধিত ঠিকানা</span><input id="stA"></label></div>
        <p class="muted small">পেমেন্ট ব্যানার (SSLCommerz যে ছবি দেয়)</p><div id="stB" class="doc-thumbs"></div>
        <label class="btn small ghost">${ic('image')} ব্যানার বাছুন<input type="file" id="stFile" accept="image/*" hidden></label>
        <div class="row-end"><button type="button" class="btn" id="stSave">সেভ</button></div></div>`;
    $('#pgT', v).value = p.title || '';
    $('#pgB', v).value = p.body || '';
    $('#stL', v).value = site.licence || '';
    $('#stN', v).value = site.legalName || '';
    $('#stA', v).value = site.regAddress || '';
    Promise.all([S.getCurriculum(), S.getIndex()]).then(([cur, idx]) => {
      const sel = $('#ftKey', v);
      if (!sel) return;
      for (const [lv, L] of Object.entries(cur.levels || cur)) {
        for (const s of L.subjects || []) {
          for (const c of s.chapters) {
            const key = `${lv}_${s.id}_${c.id}`;
            if ((idx[key] || {}).count) sel.add(new Option(`${L.name} · ${s.name} · ${c.name}`, key, false, key === site.freeTest));
          }
        }
      }
    });
    $('#ftSave', v).onclick = once($('#ftSave', v), async () => {
      try { site.freeTest = $('#ftKey', v).value; await S.setOne('config', 'siteinfo', { freeTest: site.freeTest }); toast('সেভ হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); }
    });
    $('#ftCopy', v).onclick = async () => { const u = 'https://orbitacademyonline.com/free-test'; try { await navigator.clipboard.writeText(u); toast('লিংক কপি হয়েছে', 'ok'); } catch { toast(u); } };
    $$('[data-ct]', v).forEach((i) => { i.value = ORG[i.dataset.ct] || ''; });
    $('#ctSave', v).onclick = once($('#ctSave', v), async () => {
      const c = {};
      for (const [k, label, kind] of FIELDS) {
        let val = $(`[data-ct="${k}"]`, v).value.trim();
        if (kind === 'num') { val = cleanNum(val); if (!/^01\d{9}$/.test(val)) return toast(`${label}: ১১ সংখ্যার মোবাইল নম্বর দিন`, 'bad'); }
        if (kind === 'url' && val && !/^https:\/\//.test(val)) return toast(`${label}: https:// দিয়ে শুরু হতে হবে`, 'bad');
        if (kind === 'email' && val && !/^\S+@\S+\.\S+$/.test(val)) return toast('ইমেইলটা ঠিক নেই', 'bad');
        c[k] = val;
      }
      try {
        const { email, ...contact } = c;
        await S.setOne('config', 'siteinfo', { email, contact });
        await siteInfo(S, true);
        Object.assign(site, { email, contact });
        toast('সেভ হয়েছে', 'ok');
      } catch (e) { toast(e.message, 'bad'); }
    });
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
      if (data.published && hasBlanks(fill(data.body))) return toast('[ ] জায়গাগুলো পূরণ করে তারপর পাবলিশ করুন', 'bad');
      try {
        await S.setOne('config', `page_${open}`, data, false);
        saved[open] = data;
        site.published = PAGE_IDS.filter((id) => (saved[id] || {}).published);
        await S.setOne('config', 'siteinfo', { published: site.published });
        toast('সেভ হয়েছে', 'ok');
        draw();
      } catch (e) { toast(e.message, 'bad'); }
    });
    $('#stSave', v).onclick = once($('#stSave', v), async () => {
      try {
        Object.assign(site, { licence: $('#stL', v).value.trim(), legalName: $('#stN', v).value.trim(), regAddress: $('#stA', v).value.trim(), banner });
        await S.setOne('config', 'siteinfo', { licence: site.licence, legalName: site.legalName, regAddress: site.regAddress, banner });
        toast('সেভ হয়েছে', 'ok');
      } catch (e) { toast(e.message, 'bad'); }
    });
  };
  draw();
}
