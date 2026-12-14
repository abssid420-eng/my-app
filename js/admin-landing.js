// The landing page editor: pick a design, then change blocks on the left and watch the page on the
// right. Nothing is visible to students until "সংরক্ষণ ও প্রকাশ".
import { $, $$, esc, toBn, toast, confirmBox, ic, once, compressImage } from './ui.js';
import { BLOCKS, TEMPLATES, FONTS, pageFrom, newBlock, pageHtml, bindPage, loadFont } from './lp-course.js';

const dtv = (t) => (t ? new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const clone = (x) => JSON.parse(JSON.stringify(x));

export async function editLanding(S, c) {
  loadFont();
  const [saved, reviews] = await Promise.all([S.getOne('courseLanding', c.id).catch(() => null), S.list('courseReviews', 'cid', c.id).catch(() => [])]);
  const draftKey = `lpd_${c.id}`;
  let page = saved && saved.page ? saved.page : pageFrom('academic', c);
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(draftKey) || 'null'); } catch { /* no draft */ }
  if (draft && (!saved || draft.at > (saved.updatedAt || 0)) && (await confirmBox('আগের বার সংরক্ষণ না করা একটা খসড়া আছে। সেটা খুলবেন?', 'খসড়া খুলুন', 'না'))) page = draft.page;

  let tab = saved ? 'blocks' : 'design'; let sel = null; let phone = window.innerWidth > 860; let dirty = false;
  const undo = [];
  const wrap = document.createElement('div');
  wrap.className = 'ed';
  wrap.innerHTML = `<div class="ed-top"><button class="btn small ghost" id="eBack">${ic('back')} ফিরুন</button><span class="grow">ল্যান্ডিং পেজ: ${esc(c.title)}</span>
    <div class="seg"><button data-dev="phone">মোবাইল</button><button data-dev="desk">কম্পিউটার</button></div>
    <button class="btn small ghost" id="eUndo">${ic('undo')} আগের অবস্থা</button><a class="btn small ghost" id="eView" href="index.html${location.search}#/cl/${esc(c.id)}" target="_blank" rel="noopener">${ic('eye')} পেজ দেখুন</a>
    <button class="btn small" id="eSave">${ic('check')} সংরক্ষণ ও প্রকাশ</button></div>
    <div class="ed-body"><div class="ed-side"></div><div class="ed-stage"><div class="ed-frame"></div></div></div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const side = $('.ed-side', wrap); const frame = $('.ed-frame', wrap);

  // keep a copy before a change, so it can be taken back
  let lastMark = 0;
  const mark = (force) => { if (force || Date.now() - lastMark > 1500) { undo.push(clone(page)); if (undo.length > 30) undo.shift(); } lastMark = Date.now(); };
  const changed = () => { dirty = true; try { localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), page })); } catch { /* too big for a draft */ } };

  let pt = null;
  const preview = (now) => {
    clearTimeout(pt);
    const draw = () => {
      const st = $('.ed-stage', wrap); const y = st.scrollTop;
      frame.className = `ed-frame ${phone ? 'phone' : ''}`;
      frame.innerHTML = pageHtml(page, c, { reviews, edit: true });
      bindPage(frame);
      const lead = $('[data-lead]', frame);
      if (lead) lead.innerHTML = '<div class="card lead"><input class="input" placeholder="তোমার নাম"><input class="input" placeholder="মোবাইল নম্বর"><button type="button" class="lpx-btn block">আমাকে ফোন করুন</button></div>';
      // links do not leave the editor; a tap on a part opens its settings
      frame.onclick = (e) => { const a = e.target.closest('a'); if (a) e.preventDefault(); const s = e.target.closest('[data-bid]'); if (s) select(s.dataset.bid, false); };
      $$('[data-bid]', frame).forEach((s) => s.classList.toggle('sel', s.dataset.bid === sel));
      st.scrollTop = y;
    };
    if (now) draw(); else pt = setTimeout(draw, 200);
    $$('[data-dev]', wrap).forEach((b) => b.classList.toggle('on', (b.dataset.dev === 'phone') === phone));
  };
  function select(id, scroll = true) {
    sel = id; tab = 'blocks'; panel();
    $$('[data-bid]', frame).forEach((s) => s.classList.toggle('sel', s.dataset.bid === id));
    const s = $(`[data-bid="${id}"]`, frame); if (scroll && s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const row = $(`[data-row="${id}"]`, side); if (row) row.scrollIntoView({ block: 'nearest' });
  }

  const field = (b, [k, label, type]) => {
    const v = b.d[k];
    if (type === 'a') return `<label class="field"><span>${label}</span><textarea class="input" rows="${k === 'items' ? 6 : 3}" data-f="${k}">${esc(v || '')}</textarea></label>`;
    if (type === 'date') return `<label class="field"><span>${label}</span><input class="input" type="datetime-local" data-f="${k}" value="${dtv(v)}"></label>`;
    if (type === 'img') return `<div class="field"><span>${label}</span>${v ? `<div class="ed-imgs"><span><img src="${esc(v)}" alt=""><button type="button" data-rmimg="${k}">✕</button></span></div>` : ''}<input type="file" accept="image/*" data-img="${k}"></div>`;
    if (type === 'imgs') return `<div class="field"><span>${label}</span><div class="ed-imgs">${(v || []).map((x, i) => `<span><img src="${esc(x)}" alt=""><button type="button" data-rmat="${k}.${i}">✕</button></span>`).join('')}</div><input type="file" accept="image/*" multiple data-imgs="${k}"></div>`;
    return `<label class="field"><span>${label}</span><input class="input" data-f="${k}" value="${esc(v || '')}" ${type === 'url' ? 'inputmode="url" placeholder="https://"' : ''}></label>`;
  };

  function panel() {
    const tabs = `<div class="seg">${[['design', 'ডিজাইন'], ['blocks', 'সেকশন'], ['style', 'রং ও ফন্ট']].map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    let body = '';
    if (tab === 'design') body = `<p class="small muted">একটা ডিজাইন বাছুন। আপনার লেখা ও ভিডিও নতুন ডিজাইনেও থাকবে।</p><div class="ed-tpls">${Object.entries(TEMPLATES).map(([k, t]) => `<div role="button" tabindex="0" class="ed-tpl ${page.tpl === k ? 'on' : ''}" data-tpl="${k}"><div class="ed-thumb"><div>${pageHtml(pageFrom(k, c, page), c, { reviews })}</div></div><b>${t.n}</b><small>${t.for}</small></div>`).join('')}</div>`;
    if (tab === 'style') body = `<label class="field"><span>প্রধান রং (বোতাম ও চিহ্ন)</span><input type="color" id="sC" value="${esc(page.color)}" style="width:100%;height:44px"></label>
      <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:12px">${['#2457c5', '#0f766e', '#6d28d9', '#1e40af', '#be123c', '#e8b44c', '#111827'].map((x) => `<button type="button" data-col="${x}" style="width:34px;height:34px;border-radius:50%;border:2px solid var(--line);background:${x};cursor:pointer" aria-label="${x}"></button>`).join('')}</div>
      <label class="field"><span>বাংলা ফন্ট</span><select class="input" id="sF">${Object.entries(FONTS).map(([k, f]) => `<option value="${k}" ${page.font === k ? 'selected' : ''}>${f[0]}</option>`).join('')}</select></label>
      <p class="small muted">গাঢ় বা হালকা পটভূমি ডিজাইন থেকে আসে — "ডিজাইন" ট্যাবে বদলান।</p>`;
    if (tab === 'blocks') body = `<p class="small muted">নাম চাপলে লেখা বদলানোর ঘর খোলে। ⠿ ধরে টেনে বা ↑↓ দিয়ে সাজান।</p>${page.blocks.map((b, i) => `<div class="ed-blk ${sel === b.id ? 'sel' : ''}" data-row="${b.id}"><div class="ed-blk-h"><span class="ed-grip" draggable="true" data-grip="${i}">⠿</span><b data-open="${b.id}">${esc(BLOCKS[b.type].n)}</b>
        <button type="button" data-up="${i}" title="উপরে">↑</button><button type="button" data-down="${i}" title="নিচে">↓</button><button type="button" data-eye="${i}" title="${b.hide ? 'দেখান' : 'লুকান'}">${ic(b.hide ? 'hide' : 'eye')}</button><button type="button" data-dup="${i}" title="কপি">${ic('copy')}</button><button type="button" data-del="${i}" title="মুছুন">${ic('trash')}</button></div>
        ${sel === b.id ? `<div class="ed-fields">${BLOCKS[b.type].tip ? `<p class="small muted">${BLOCKS[b.type].tip}</p>` : ''}${BLOCKS[b.type].f.map((f) => field(b, f)).join('')}</div>` : ''}</div>`).join('')}
      <label class="field"><span>+ নতুন সেকশন যোগ করুন</span><select class="input" id="addB"><option value="">বাছুন…</option>${Object.entries(BLOCKS).map(([k, b]) => `<option value="${k}">${b.n}</option>`).join('')}</select></label>`;
    const y = side.scrollTop;
    side.innerHTML = tabs + body;
    side.scrollTop = y;
    bindPanel();
  }

  function bindPanel() {
    $$('[data-tab]', side).forEach((b) => b.onclick = () => { tab = b.dataset.tab; panel(); });
    $$('[data-tpl]', side).forEach((b) => b.onclick = () => { mark(true); page = pageFrom(b.dataset.tpl, c, page); sel = null; changed(); panel(); preview(true); $('.ed-stage', wrap).scrollTop = 0; });
    const style = () => { changed(); preview(); };
    if ($('#sC', side)) $('#sC', side).oninput = (e) => { mark(); page.color = e.target.value; style(); };
    $$('[data-col]', side).forEach((b) => b.onclick = () => { mark(true); page.color = b.dataset.col; style(); panel(); });
    if ($('#sF', side)) $('#sF', side).onchange = (e) => { mark(true); page.font = e.target.value; style(); };
    $$('[data-open]', side).forEach((b) => b.onclick = () => { if (sel === b.dataset.open) { sel = null; panel(); preview(true); } else select(b.dataset.open); });
    const redo = () => { changed(); panel(); preview(true); };
    const move = (i, j) => { if (j < 0 || j >= page.blocks.length || i === j) return; mark(true); const [x] = page.blocks.splice(i, 1); page.blocks.splice(j, 0, x); redo(); };
    $$('[data-up]', side).forEach((b) => b.onclick = () => move(+b.dataset.up, +b.dataset.up - 1));
    $$('[data-down]', side).forEach((b) => b.onclick = () => move(+b.dataset.down, +b.dataset.down + 1));
    $$('[data-eye]', side).forEach((b) => b.onclick = () => { mark(true); const x = page.blocks[+b.dataset.eye]; x.hide = !x.hide; redo(); });
    $$('[data-dup]', side).forEach((b) => b.onclick = () => { mark(true); const i = +b.dataset.dup; const x = clone(page.blocks[i]); x.id = newBlock(x.type, c).id; page.blocks.splice(i + 1, 0, x); sel = x.id; redo(); });
    $$('[data-del]', side).forEach((b) => b.onclick = () => { mark(true); page.blocks.splice(+b.dataset.del, 1); redo(); toast('মুছে ফেলা হলো — "আগের অবস্থা" চাপলে ফিরবে', 'ok'); });
    // drag a section to another place
    let from = null;
    $$('[data-grip]', side).forEach((g) => { g.ondragstart = (e) => { from = +g.dataset.grip; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(from)); g.closest('.ed-blk').classList.add('drag'); }; g.ondragend = () => g.closest('.ed-blk')?.classList.remove('drag'); });
    $$('.ed-blk', side).forEach((r, i) => { r.ondragover = (e) => e.preventDefault(); r.ondrop = (e) => { e.preventDefault(); if (from !== null) move(from, i); }; });
    if ($('#addB', side)) $('#addB', side).onchange = (e) => { if (!e.target.value) return; mark(true); const x = newBlock(e.target.value, c); const at = page.blocks.findIndex((b) => b.id === sel); page.blocks.splice(at >= 0 ? at + 1 : page.blocks.length, 0, x); sel = x.id; redo(); select(x.id); };

    const b = page.blocks.find((x) => x.id === sel);
    if (!b) return;
    $$('[data-f]', side).forEach((x) => x.oninput = () => { mark(); b.d[x.dataset.f] = x.type === 'datetime-local' ? (x.value ? new Date(x.value).getTime() : 0) : x.value; changed(); preview(); });
    $$('[data-img]', side).forEach((x) => x.onchange = async () => { try { const url = await compressImage(x.files[0], 1100, 90000); mark(true); b.d[x.dataset.img] = url; redo(); } catch (e) { toast(e.message, 'bad'); } });
    $$('[data-imgs]', side).forEach((x) => x.onchange = async () => { const k = x.dataset.imgs; const have = b.d[k] || []; mark(true); for (const f of [...x.files].slice(0, 8 - have.length)) { try { have.push(await compressImage(f, 700, 70000)); } catch (e) { toast(e.message, 'bad'); } } b.d[k] = have; redo(); });
    $$('[data-rmimg]', side).forEach((x) => x.onclick = () => { mark(true); b.d[x.dataset.rmimg] = ''; redo(); });
    $$('[data-rmat]', side).forEach((x) => x.onclick = () => { const [k, i] = x.dataset.rmat.split('.'); mark(true); b.d[k].splice(+i, 1); redo(); });
  }

  const close = () => { wrap.remove(); document.body.classList.remove('no-scroll'); };
  $('#eBack', wrap).onclick = async () => { if (dirty && !(await confirmBox('সংরক্ষণ না করে বের হবেন? (খসড়া এই কম্পিউটারে থাকবে)', 'বের হন', 'থাকুন'))) return; close(); };
  $('#eUndo', wrap).onclick = () => { const x = undo.pop(); if (!x) return toast('আর আগের অবস্থা নেই', 'bad'); page = x; lastMark = 0; changed(); panel(); return preview(true); };
  $$('[data-dev]', wrap).forEach((b) => b.onclick = () => { phone = b.dataset.dev === 'phone'; preview(true); });
  $('#eSave', wrap).onclick = once($('#eSave', wrap), async () => {
    const size = new Blob([JSON.stringify(page)]).size;
    if (size > 900000) return toast(`ছবি বেশি হয়ে গেছে (${toBn(Math.round(size / 1024))} KB) — কয়েকটা ছবি সরান`, 'bad');
    try {
      await S.setOne('courseLanding', c.id, { page }, false);
      dirty = false; localStorage.removeItem(draftKey);
      toast(c.published ? 'প্রকাশ হয়েছে — "পেজ দেখুন" চাপুন' : 'সংরক্ষণ হয়েছে। কোর্সটা প্রকাশ করলে পেজ সবাই দেখবে।', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
    return null;
  });
  panel(); preview(true);
}
