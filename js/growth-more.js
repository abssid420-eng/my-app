// More on "আমার অগ্রগতি": the daily-challenge reward, a focus timer, the mistake notebook (print),
// certificates, the student's school (for the school leaderboard), study groups, and the
// "install the app" prompt.
import { $, $$, esc, toBn, toast, once, modal } from './ui.js';
import { findChapter } from './curriculum.js';
import { celebrate } from './celebrate.js';

let C = null;
export const setMoreCtx = (ctx) => { C = ctx; };
const DAY = 86400000;
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const firstName = () => String((C.profile || {}).name || 'শিক্ষার্থী').trim();

// ---------------- the sections on the growth page ----------------
export function fill(el) {
  const prof = C.profile || {};
  const cfg = C.settings || {};
  // daily challenge streak (days in a row with the daily challenge done)
  const dh = (C.prog && C.prog.dh) || {};
  let run = 0; for (let t = Date.now(); run < 400; t -= DAY) { if (dh[dk(t)]) run++; else if (dk(t) !== dk(Date.now())) break; }
  const need = (cfg.dailyReward || {}).days || 7;
  const code = (cfg.dailyReward || {}).code || '';
  const passed = Object.entries((C.prog && C.prog.ch) || {}).filter(([, c]) => Object.values(c.ex || {}).some((e) => e.passed)).map(([k]) => ({ k, loc: findChapter(C.cur, k) })).filter((x) => x.loc);
  el.innerHTML = `${code ? `<div class="card gm-daily"><h3>🎁 দৈনিক চ্যালেঞ্জ পুরস্কার</h3><p class="small muted">টানা ${toBn(need)} দিন "আজকের চ্যালেঞ্জ" শেষ করলে বই কেনায় ছাড়ের কোড পাবে।</p>
      <div class="gm-dots">${Array.from({ length: need }, (_, i) => `<span class="${i < run ? 'on' : ''}">${i < run ? '✓' : toBn(i + 1)}</span>`).join('')}</div>
      ${run >= need ? `<div class="gm-code">🎉 তোমার পুরস্কার কোড: <b>${esc(code)}</b> <span class="small">(কার্টে দাও)</span></div>` : `<p class="small" style="margin:6px 0 0">আর <b>${toBn(need - run)}</b> দিন!</p>`}</div>` : ''}
    <div class="in-grid">
      <div class="card"><h3>⏱️ মনোযোগ টাইমার</h3><p class="small muted">২৫ মিনিট পড়া, ৫ মিনিট বিশ্রাম — প্রতি সেশনে XP। আজ ${toBn(((C.prog.focus || {})[dk(Date.now())]) || 0)} মিনিট।</p><button class="btn" id="gmFocus">শুরু করো</button></div>
      <div class="card"><h3>📕 আমার ভুলের খাতা</h3><p class="small muted">যেসব প্রশ্নে ভুল করেছ, সঠিক উত্তর আর ব্যাখ্যাসহ এক জায়গায় — প্রিন্ট করে পড়ো।</p><button class="btn" id="gmWrong">🖨️ বানাও ও প্রিন্ট</button></div>
    </div>
    <div class="card"><h3>🎓 আমার সার্টিফিকেট</h3>${passed.length ? `<div class="gm-certs">${passed.slice(0, 30).map((x) => `<button class="gm-cert" data-cert="${esc(x.k)}">🎓 <b>${esc(x.loc.chapter.name)}</b><small>${esc(x.loc.subject.name)}</small></button>`).join('')}</div>` : '<p class="small muted" style="margin:0">কোনো অধ্যায়ের মডেল টেস্টে পাস করলেই নামসহ সার্টিফিকেট পাবে — বন্ধুদের সাথে শেয়ার করতে পারবে।</p>'}</div>
    <div class="card"><h3>👥 পড়ার গ্রুপ</h3><p class="small muted">বন্ধুদের নিয়ে গ্রুপ বানাও, সপ্তাহের লক্ষ্য ঠিক করো — সবাই মিলে পূরণ করো।</p><div id="gmGroups"><div class="spinner"></div></div>
      <div class="row" style="margin-top:8px"><button class="btn small" id="gmNewG">➕ নতুন গ্রুপ</button><button class="btn small ghost" id="gmJoinG">🔑 কোড দিয়ে যোগ দাও</button></div></div>
    <div class="card"><h3>🏫 আমার স্কুল/কলেজ</h3><p class="small muted">দিলে লিডারবোর্ডে নিজের স্কুলের তালিকাও দেখতে পাবে।</p><div class="row"><input class="input" id="gmSchool" value="${esc(prof.school || '')}" placeholder="যেমন: ঢাকা কলেজিয়েট স্কুল"><button class="btn small" id="gmSchoolGo">সংরক্ষণ</button></div></div>`;
  $('#gmFocus').onclick = () => C.go('#/focus');
  $('#gmWrong').onclick = once($('#gmWrong'), () => printMistakes());
  $$('[data-cert]').forEach((b) => b.onclick = () => { const loc = findChapter(C.cur, b.dataset.cert); certificate(`"${loc.chapter.name}" অধ্যায়ের মডেল টেস্টে সফলভাবে উত্তীর্ণ`, loc.subject.name); });
  $('#gmSchoolGo').onclick = once($('#gmSchoolGo'), async () => { const s = $('#gmSchool').value.trim().slice(0, 60); prof.school = s; await C.S.saveProfile(C.user.uid, { school: s }).catch(() => {}); toast('সংরক্ষণ হয়েছে', 'ok'); });
  drawGroups();
  $('#gmNewG').onclick = newGroup;
  $('#gmJoinG').onclick = joinGroup;
}

// ---------------- focus timer ----------------
let ft = null;
export function renderFocus() {
  C.setTop('মনোযোগ টাইমার', true);
  const FOCUS = 25 * 60, REST = 5 * 60;
  let left = FOCUS, mode = 'focus', run = false, done = 0;
  C.root.innerHTML = `<div class="card gm-focus"><div class="gm-mode" id="fMode">📖 পড়ার সময়</div><div class="gm-ring" id="fRing"><b id="fT">২৫:০০</b></div>
    <div class="row" style="justify-content:center"><button class="btn big" id="fGo">▶️ শুরু</button><button class="btn ghost" id="fReset">আবার</button></div>
    <p class="small muted">পড়ার সময় ফোন দূরে রাখো 📵 · প্রতি ২৫ মিনিটে +২৫ XP · আজ <b id="fToday">${toBn(((C.prog.focus || {})[dk(Date.now())]) || 0)}</b> মিনিট</p></div>`;
  const fmt = (s) => `${toBn(String(Math.floor(s / 60)).padStart(2, '0'))}:${toBn(String(s % 60).padStart(2, '0'))}`;
  const draw = () => { $('#fT').textContent = fmt(left); const all = mode === 'focus' ? FOCUS : REST; $('#fRing').style.setProperty('--p', `${(1 - left / all) * 100}%`); $('#fMode').textContent = mode === 'focus' ? '📖 পড়ার সময়' : '☕ বিশ্রাম'; $('#fRing').classList.toggle('rest', mode !== 'focus'); };
  const stop = () => { clearInterval(ft); ft = null; run = false; $('#fGo').textContent = '▶️ চালাও'; };
  const tick = () => {
    if (!document.body.contains($('#fT'))) return stop();
    left--;
    if (left <= 0) {
      if (mode === 'focus') {
        done++;
        const d = dk(Date.now()); C.prog.focus = C.prog.focus || {}; C.prog.focus[d] = (C.prog.focus[d] || 0) + 25; C.saveNow();
        $('#fToday').textContent = toBn(C.prog.focus[d]);
        celebrate({ level: 'good', name: firstName(), sub: `২৫ মিনিট মনোযোগ দিয়ে পড়েছ! এবার ৫ মিনিট বিশ্রাম।`, badges: [`⏱️ আজ ${toBn(C.prog.focus[d])} মিনিট`] });
        mode = 'rest'; left = REST;
      } else { mode = 'focus'; left = FOCUS; toast('বিশ্রাম শেষ — আবার শুরু করো! 💪'); }
      try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch { /* none */ }
    }
    draw();
  };
  $('#fGo').onclick = () => { if (run) return stop(); run = true; $('#fGo').textContent = '⏸️ থামাও'; ft = setInterval(tick, 1000); };
  $('#fReset').onclick = () => { stop(); mode = 'focus'; left = FOCUS; draw(); };
  draw(); void done;
}

// ---------------- the mistake notebook ----------------
async function printMistakes() {
  const chs = Object.entries((C.prog && C.prog.ch) || {}).filter(([, c]) => Object.keys(c.w || {}).length).sort((a, b) => Object.keys(b[1].w).length - Object.keys(a[1].w).length).slice(0, 8);
  if (!chs.length) return toast('এখনো কোনো ভুল জমা নেই — দারুণ! 🎉', 'ok');
  const parts = [];
  for (const [k, c] of chs) {
    if (!C.access(k)) continue;
    let qs = []; try { qs = await C.getQs(k); } catch { continue; }
    const wrong = qs.filter((q) => c.w[q.id]).sort((a, b) => c.w[b.id] - c.w[a.id]).slice(0, 15);
    const loc = findChapter(C.cur, k);
    if (wrong.length) parts.push({ title: loc ? `${loc.subject.name} — ${loc.chapter.name}` : k, wrong });
  }
  if (!parts.length) return toast('ভুলের প্রশ্নগুলো এখন খোলা যাচ্ছে না', 'bad');
  const w = window.open('', '_blank'); if (!w) return toast('পপ-আপ চালু করো', 'bad');
  const L = ['ক', 'খ', 'গ', 'ঘ', 'ঙ'];
  w.document.write(`<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8"><title>আমার ভুলের খাতা</title><style>body{font-family:'Noto Sans Bengali','Hind Siliguri',system-ui,sans-serif;margin:18px;font-size:13px;color:#111}h1{margin:0}h2{font-size:15px;border-bottom:2px solid #333;padding-bottom:3px;margin-top:18px}.q{page-break-inside:avoid;margin:10px 0;padding:8px 10px;border:1px solid #ccc;border-radius:8px}.o{margin:2px 0 0 10px}.ok{font-weight:700;color:#0a7d33}.x{font-size:12px;color:#444;margin-top:4px;border-top:1px dashed #bbb;padding-top:4px}.n{color:#b91c1c;font-size:11px}img{max-width:260px}@media print{.np{display:none}}</style></head><body>
    <button class="np" onclick="print()">🖨️ প্রিন্ট</button><h1>📕 আমার ভুলের খাতা</h1><div>${esc(firstName())} · ${new Date().toLocaleDateString('bn-BD')} · Orbit Academy</div>
    ${parts.map((p) => `<h2>${esc(p.title)}</h2>${p.wrong.map((q, i) => `<div class="q"><b>${toBn(i + 1)}.</b> ${q.stem}${q.opts.map((o, j) => `<div class="o ${j === q.ans ? 'ok' : ''}">${L[j] || j + 1}) ${o}${j === q.ans ? ' ✓' : ''}</div>`).join('')}${q.expl ? `<div class="x">ব্যাখ্যা: ${q.expl}</div>` : ''}</div>`).join('')}`).join('')}
    <script>setTimeout(()=>print(),500)<\/script></body></html>`);
  w.document.close();
}

// ---------------- certificate (drawn on a canvas; download or share) ----------------
export function certificate(what, sub) {
  const name = firstName();
  const code = 'OA-' + Date.now().toString(36).toUpperCase().slice(-6);
  const font = getComputedStyle(document.body).fontFamily;
  const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 850;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 1200, 850); grad.addColorStop(0, '#fff8e7'); grad.addColorStop(1, '#fdf2ff');
  g.fillStyle = grad; g.fillRect(0, 0, 1200, 850);
  g.strokeStyle = '#b45309'; g.lineWidth = 14; g.strokeRect(30, 30, 1140, 790);
  g.strokeStyle = '#f59e0b'; g.lineWidth = 3; g.strokeRect(55, 55, 1090, 740);
  g.textAlign = 'center'; g.fillStyle = '#7c2d12';
  g.font = `700 34px ${font}`; g.fillText('Orbit Academy', 600, 140);
  g.font = `800 64px ${font}`; g.fillStyle = '#b45309'; g.fillText('সাফল্যের সনদ', 600, 230);
  g.font = `400 28px ${font}`; g.fillStyle = '#444'; g.fillText('এই সনদ দেওয়া হলো', 600, 300);
  g.font = `800 60px ${font}`; g.fillStyle = '#111'; g.fillText(name, 600, 385);
  g.fillStyle = '#b45309'; g.fillRect(380, 410, 440, 3);
  g.font = `600 30px ${font}`; g.fillStyle = '#333';
  const wrap = (t, y) => { const words = t.split(' '); let line = ''; for (const w of words) { const test = line ? line + ' ' + w : w; if (g.measureText(test).width > 900) { g.fillText(line, 600, y); y += 44; line = w; } else line = test; } g.fillText(line, 600, y); return y; };
  let y = wrap(what, 480);
  if (sub) { g.font = `400 26px ${font}`; g.fillStyle = '#555'; g.fillText(sub, 600, y + 46); }
  g.font = '110px serif'; g.fillText('🏅', 600, 700);
  g.font = `400 22px ${font}`; g.fillStyle = '#555'; g.textAlign = 'left'; g.fillText(new Date().toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' }), 110, 760);
  g.textAlign = 'right'; g.fillText('সনদ নং ' + code, 1090, 760);
  cv.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const md = modal(`<h2>🎓 তোমার সার্টিফিকেট</h2><img src="${url}" style="width:100%;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.2)"><div class="row" style="justify-content:center;margin-top:10px"><a class="btn" href="${url}" download="Orbit-certificate-${code}.png">⬇️ ডাউনলোড</a>${navigator.canShare ? '<button class="btn ghost" id="crtSh">📤 শেয়ার</button>' : ''}</div>`, { wide: true });
    const sh = $('#crtSh', md.el);
    if (sh) sh.onclick = () => { const f = new File([blob], `certificate-${code}.png`, { type: 'image/png' }); if (navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'Orbit Academy সার্টিফিকেট', text: `আমি ${what}! 🎓` }).catch(() => {}); };
  }, 'image/png');
}

// ---------------- study groups ----------------
// groups/{id}: {name, code, by, goal (MCQ a week), mem: [uid], members: {uid: name}}
async function drawGroups() {
  const box = $('#gmGroups'); if (!box) return;
  let list = [];
  try { list = await C.S.listHas('groups', 'mem', C.user.uid); } catch { list = []; }
  if (!$('#gmGroups')) return;
  box.innerHTML = list.length ? list.map((gr) => `<button class="gr-today" data-grp="${esc(gr.id)}"><span>👥 ${esc(gr.name)}</span><small>${toBn((gr.mem || []).length)} জন · লক্ষ্য ${toBn(gr.goal)} MCQ/সপ্তাহ</small></button>`).join('') : '<p class="small muted" style="margin:0">এখনো কোনো গ্রুপে নেই।</p>';
  $$('[data-grp]', box).forEach((b) => b.onclick = () => C.go('#/group/' + b.dataset.grp));
}
function newGroup() {
  const md = modal(`<h2>👥 নতুন পড়ার গ্রুপ</h2><label class="field"><span>গ্রুপের নাম</span><input id="ngN" maxlength="40" placeholder="যেমন: বিজ্ঞানের যোদ্ধারা"></label><label class="field"><span>সবাই মিলে সপ্তাহে কত MCQ (লক্ষ্য)</span><input id="ngG" type="number" min="50" value="500"></label><div class="row-end"><button class="btn" id="ngGo">বানাও</button></div>`);
  $('#ngGo', md.el).onclick = once($('#ngGo', md.el), async () => {
    const name = $('#ngN', md.el).value.trim(); if (!name) return toast('নাম দাও', 'bad');
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => A[b % A.length]).join('');
    const id = C.S.newId('groups');
    try { await C.S.setOne('groups', id, { name: name.slice(0, 40), code, by: C.user.uid, goal: Math.max(50, Math.round(+$('#ngG', md.el).value || 500)), mem: [C.user.uid], members: { [C.user.uid]: firstName().slice(0, 24) }, at: Date.now() }, false); md.close(); C.go('#/group/' + id); } catch (e) { toast(e.message, 'bad'); }
  });
}
function joinGroup() {
  const md = modal(`<h2>🔑 গ্রুপে যোগ দাও</h2><label class="field"><span>বন্ধুর দেওয়া ৬ অক্ষরের কোড</span><input id="jgC" maxlength="6" style="text-transform:uppercase;letter-spacing:3px"></label><div class="row-end"><button class="btn" id="jgGo">যোগ দাও</button></div>`);
  $('#jgGo', md.el).onclick = once($('#jgGo', md.el), async () => {
    const code = $('#jgC', md.el).value.trim().toUpperCase();
    const found = (await C.S.list('groups', 'code', code).catch(() => []))[0];
    if (!found) return toast('এই কোডের গ্রুপ পাওয়া যায়নি', 'bad');
    if ((found.mem || []).length >= 30) return toast('গ্রুপটা ভরে গেছে (৩০ জন)', 'bad');
    if (!(found.mem || []).includes(C.user.uid)) await C.S.setOne('groups', found.id, { mem: [...(found.mem || []), C.user.uid], members: { ...(found.members || {}), [C.user.uid]: firstName().slice(0, 24) } });
    md.close(); C.go('#/group/' + found.id);
  });
}
export async function renderGroup(id) {
  C.setTop('পড়ার গ্রুপ', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const [gr, wk] = await Promise.all([C.S.getOne('groups', id).catch(() => null), C.S.getOne('lbw', C.weekId()).catch(() => null)]);
  if (!gr || !(gr.mem || []).includes(C.user.uid)) { C.root.innerHTML = '<div class="card">গ্রুপটা পাওয়া যায়নি বা তুমি এর সদস্য নও।</div>'; return; }
  const u = (wk && wk.u) || {};
  const rows = (gr.mem || []).map((uid) => ({ uid, n: (gr.members || {})[uid] || 'সদস্য', p: (u[uid] || {}).p || 0 })).sort((a, b) => b.p - a.p);
  const tot = rows.reduce((a, r) => a + r.p, 0);
  const link = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#/growth`;
  C.root.innerHTML = `<div class="card ch-head"><span class="ch-vs">👥</span><h2>${esc(gr.name)}</h2><p class="small muted">কোড <b class="cpn-code">${esc(gr.code)}</b> · ${toBn(rows.length)} জন</p>
      <p style="margin:10px 0 4px">এই সপ্তাহে সবাই মিলে <b>${toBn(tot)}</b> / ${toBn(gr.goal)} MCQ</p><div class="gr-xp"><i style="width:${Math.min(100, Math.round((tot / gr.goal) * 100))}%"></i></div>
      ${tot >= gr.goal ? '<p class="ok-text"><b>🎉 লক্ষ্য পূরণ! দারুণ টিমওয়ার্ক!</b></p>' : `<p class="small muted">আর ${toBn(gr.goal - tot)}টি — চালিয়ে যাও!</p>`}
      <div class="row" style="justify-content:center"><a class="btn small" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`আমাদের পড়ার গ্রুপ "${gr.name}"-এ যোগ দাও! Orbit Academy-তে "আমার অগ্রগতি" → "কোড দিয়ে যোগ দাও" → ${gr.code} ${link}`)}">🟢 বন্ধুকে ডাকো</a><button class="btn small ghost" id="grLeave">গ্রুপ ছাড়ো</button></div></div>
    <div class="card"><h3>🏆 এই সপ্তাহে কে কত</h3><ol class="lb-list">${rows.map((r, i) => `<li class="${r.uid === C.user.uid ? 'me' : ''}"><span class="lb-r">${['🥇', '🥈', '🥉'][i] || toBn(i + 1)}</span><b>${esc(r.n)}</b><span>${toBn(r.p)} MCQ</span></li>`).join('')}</ol></div>`;
  $('#grLeave').onclick = once($('#grLeave'), async () => {
    const m = { ...(gr.members || {}) }; delete m[C.user.uid];
    const { id: _i, ...rest } = gr; void _i;
    await C.S.setOne('groups', id, { ...rest, mem: (gr.mem || []).filter((x) => x !== C.user.uid), members: m }, false);
    toast('গ্রুপ ছেড়েছ', 'ok'); C.go('#/growth');
  });
}

// ---------------- "install the app" ----------------
let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
export function installBanner(el) {
  if (!el) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone || localStorage.getItem('orbit_inst_no') > Date.now()) { el.innerHTML = ''; return; }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (!deferred && !ios) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="inst-bar"><span>📲</span><div class="grow"><b>অ্যাপ হিসেবে ইনস্টল করো</b><small>${ios ? 'Safari-তে নিচের Share ⬆️ চাপো → "Add to Home Screen"' : 'এক ট্যাপে খুলবে, দ্রুত চলবে'}</small></div>${ios ? '' : '<button class="btn small" id="instGo">ইনস্টল</button>'}<button class="linkbtn" id="instNo" aria-label="পরে">✕</button></div>`;
  if ($('#instGo', el)) $('#instGo', el).onclick = async () => { deferred.prompt(); const r = await deferred.userChoice.catch(() => ({})); deferred = null; el.innerHTML = ''; if (r && r.outcome === 'accepted') toast('ইনস্টল হচ্ছে 🎉', 'ok'); };
  $('#instNo', el).onclick = () => { localStorage.setItem('orbit_inst_no', String(Date.now() + 7 * DAY)); el.innerHTML = ''; };
}
