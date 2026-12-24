// The preparation parts of the admission page:
//   পরামর্শ      — advice from students who got in (text and videos), in config/admTips, edited by the admin
//   প্র্যাকটিস    — practice by subject at the admission standard (medical / varsity / engineering)
//   প্রশ্ন ব্যাংক  — admission courses marked admPart 'qbank' (each lesson: one year's paper)
//   মডেল টেস্ট   — admission courses marked admPart 'special' (each lesson: a full model test)
import { $, $$, esc, toBn, icon, ic, toast, modal, confirmBox, embedUrl, openVideo } from './ui.js';

const KINDS = { medical: 'মেডিকেল', varsity: 'ভার্সিটি', engineering: 'ইঞ্জিনিয়ারিং' };
export const PARTS = {
  qbank: { name: 'প্রশ্ন ব্যাংক', lead: 'আগের বছরগুলোর আসল ভর্তি প্রশ্ন — বিশ্ববিদ্যালয় আর বছর ধরে সাজানো। প্রতিটা প্রশ্নের উত্তর ও ব্যাখ্যা আছে।', empty: 'প্রশ্ন ব্যাংক শিগগিরই আসছে।' },
  special: { name: 'স্পেশাল মডেল টেস্ট', lead: 'পুরো সিলেবাসের পূর্ণাঙ্গ মডেল টেস্ট — আসল পরীক্ষার মতো সময়, নম্বর আর নেগেটিভ মার্কিং; শেষে মেরিট লিস্ট আর প্রতিটা প্রশ্নের ব্যাখ্যা।', empty: 'স্পেশাল মডেল টেস্ট শিগগিরই আসছে।' },
};

// ---------- advice from toppers ----------
let tipsCache = null;
export async function loadTips(S) {
  if (tipsCache) return tipsCache;
  const d = await S.getOne('config', 'admTips').catch(() => null);
  tipsCache = d && Array.isArray(d.items) ? d.items : [];
  return tipsCache;
}
export const dropTipsCache = () => { tipsCache = null; };
const ytId = (url) => { const e = embedUrl(url) || ''; const m = e.match(/youtube-nocookie\.com\/embed\/([\w-]+)/); return m ? m[1] : ''; };
const safeUrl = (u) => (/^https:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
const paras = (t) => String(t || '').split(/\n\s*\n/).map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');

export async function drawTips(C, el) {
  el.innerHTML = '<div class="card skel" style="height:220px"></div>';
  const items = (await loadTips(C.S)).filter((x) => !x.hidden);
  let uni = '';
  const unis = [...items.reduce((m, x) => m.set(x.uni, (m.get(x.uni) || 0) + 1), new Map())].filter(([u]) => u);
  const draw = () => {
    const list = items.filter((x) => !uni || x.uni === uni);
    el.innerHTML = `<p class="vt-lead">${icon('star')} যারা আগে চান্স পেয়েছে, তাদের অভিজ্ঞতা আর পরামর্শ — কীভাবে পড়েছে, পরীক্ষার হলে কী করেছে, কী ভুল এড়াতে হবে।</p>
      ${unis.length > 1 ? `<div class="tp-unis"><button type="button" data-u="" class="${uni ? '' : 'on'}">সব</button>${unis.map(([u, n]) => `<button type="button" data-u="${esc(u)}" class="${uni === u ? 'on' : ''}">${esc(u)} <span>${toBn(n)}</span></button>`).join('')}</div>` : ''}
      ${list.length ? list.map((x, i) => {
        const vids = (x.videos || []).map(safeUrl).filter(Boolean);
        const photo = safeUrl(x.photo);
        return `<article class="card tp-card">
          <header><span class="tp-av">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : esc((x.name || '?').trim().charAt(0))}</span>
            <span class="tp-who"><b>${esc(x.name || '')}</b>${x.feat ? `<small>${esc(x.feat)}</small>` : ''}</span>${x.uni ? `<span class="tp-uni">${esc(x.uni)}</span>` : ''}</header>
          ${vids.length ? `<div class="tp-vids">${vids.map((u, j) => { const id = ytId(u); return id
            ? `<button type="button" class="tp-vid" data-i="${i}" data-j="${j}" aria-label="ভিডিও দেখো"><img src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg" alt="" loading="lazy"><span class="tp-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg></span></button>`
            : `<button type="button" class="btn ghost small" data-i="${i}" data-j="${j}">${icon('play')} ভিডিও ${vids.length > 1 ? toBn(j + 1) : ''} দেখো</button>`; }).join('')}</div>` : ''}
          ${x.text ? `<div class="tp-text">${paras(x.text)}</div><button type="button" class="linkbtn tp-more" hidden>আরও পড়ো</button>` : ''}
        </article>`;
      }).join('') : `<div class="card empty-state"><div class="big">${icon('star')}</div>${items.length ? 'এই বিশ্ববিদ্যালয়ের পরামর্শ এখনো নেই।' : 'চান্সপ্রাপ্তদের পরামর্শ শিগগিরই আসছে।'}</div>`}`;
    $$('[data-u]', el).forEach((b) => b.onclick = () => { uni = b.dataset.u; draw(); });
    $$('[data-j]', el).forEach((b) => b.onclick = () => { const x = list[+b.dataset.i]; const u = (x.videos || []).map(safeUrl).filter(Boolean)[+b.dataset.j]; openVideo(u, `${x.name || ''} — পরামর্শ`); });
    // long advice: show the start, "আরও পড়ো" opens the rest
    $$('.tp-card', el).forEach((card) => {
      const t = $('.tp-text', card), more = $('.tp-more', card);
      if (!t || !more) return;
      if (t.scrollHeight > t.clientHeight + 4) { more.hidden = false; more.onclick = () => { const open = t.classList.toggle('open'); more.textContent = open ? 'কম দেখাও' : 'আরও পড়ো'; }; }
    });
  };
  draw();
}

// ---------- practice by subject ----------
export function drawPractice(C, el, targets = []) {
  if (!C.user || !C.admSubjects) {
    el.innerHTML = `<div class="card empty-state"><div class="big">${icon('target')}</div>বিষয় ধরে ভর্তি-মানের প্রশ্ন প্র্যাকটিস করতে লগইন করো।<br><button type="button" class="btn" id="apLogin" style="margin-top:10px">লগইন / অ্যাকাউন্ট খোলো</button></div>`;
    $('#apLogin', el).onclick = () => C.go('#/login');
    return;
  }
  const p = C.profile || {};
  const kinds = p.group && p.group !== 'science' ? ['varsity'] : Object.keys(KINDS);
  // start on the kind the student studies at, else their admission target, else the first
  const want = [p.track, p.admType, ...targets].map((k) => (k === 'unitchange' ? 'varsity' : k));
  let kind = want.find((k) => kinds.includes(k)) || kinds[0];
  const draw = () => {
    const subs = C.admSubjects(kind);
    const now = p.track === kind;
    el.innerHTML = `<p class="vt-lead">${icon('book')} বিষয় আর অধ্যায় ধরে ভর্তি পরীক্ষার মানের MCQ — ভুলগুলো রিভিশনে জমা হয়, অধ্যায় শেষে মডেল টেস্ট।</p>
      ${kinds.length > 1 ? `<div class="tp-unis">${kinds.map((k) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}">${KINDS[k]}</button>`).join('')}</div>` : ''}
      ${subs.length ? `<div class="ap-grid">${subs.map((s) => `<button type="button" class="ap-subj" data-s="${esc(s.id)}"><span class="ap-ico">${icon('book')}</span><span class="grow"><b>${esc(s.name)}</b><small>${toBn(s.chapters)}টি অধ্যায় · ${toBn(s.qs)}টি প্রশ্ন</small></span>${icon('next')}</button>`).join('')}</div>
        <p class="small muted" style="margin:8px 4px">${now ? `তুমি এখন <b>${KINDS[kind]}</b> মানের প্রশ্নে পড়ছ।` : `বিষয়ে চাপ দিলে পুরো অ্যাপ <b>${KINDS[kind]}</b> মানের প্রশ্নে চলে যাবে — হোম থেকে যেকোনো সময় বদলাতে পারবে।`}</p>`
        : `<div class="card empty-state"><div class="big">${icon('book')}</div>${KINDS[kind]} মানের প্রশ্ন শিগগিরই আসছে।</div>`}`;
    $$('[data-k]', el).forEach((b) => b.onclick = () => { kind = b.dataset.k; draw(); });
    $$('[data-s]', el).forEach((b) => b.onclick = async () => { b.disabled = true; await C.openAdmSubject(kind, b.dataset.s); });
  };
  draw();
}

// ---------- question bank and special model tests: admission courses marked with a part ----------
export async function drawPartCourses(C, el, part, targets = []) {
  el.innerHTML = '<div class="card skel" style="height:200px"></div>';
  const P = PARTS[part];
  let all = [];
  try { all = (await C.S.listCached('courses', 'published', true)).filter((c) => c.level === 'admission' && !c.hidden && c.admPart === part); } catch { /* offline */ }
  const list = all.filter((c) => !(c.adm || []).length || (c.adm || []).some((x) => !targets.length || targets.includes(x)));
  const { courseCard } = await import('./course-card.js');
  el.innerHTML = `<p class="vt-lead">${icon(part === 'qbank' ? 'book' : 'clock')} ${P.lead}</p>
    ${list.length ? `<div class="course-grid">${list.map(courseCard).join('')}</div>` : `<div class="card empty-state"><div class="big">${icon(part === 'qbank' ? 'book' : 'clock')}</div>${P.empty}</div>`}`;
  $$('[data-c]', el).forEach((b) => b.onclick = () => C.go(`#/course/${b.dataset.c}`));
}

// ---------- admin: advice editor (in the admission calendar page) ----------
export async function renderTipsAdmin(el, { S, exams, app }) {
  let items = [];
  const load = async () => { const d = await S.getOne('config', 'admTips').catch(() => null); items = d && Array.isArray(d.items) ? d.items : []; };
  const save = async () => { await S.setOne('config', 'admTips', { items }, false); dropTipsCache(); toast('সেভ হয়েছে ✅', 'ok'); draw(); };
  const unis = [...new Set(exams.map((e) => String(e.name || '').split(/\s+/)[0]).filter(Boolean))];
  const draw = () => {
    el.innerHTML = `<div class="card"><h3>${ic('star')} চান্সপ্রাপ্তদের পরামর্শ</h3>
      <p class="small">ছাত্ররা <b>ভর্তি প্রস্তুতি → পরামর্শ</b> ট্যাবে দেখে। প্রতিটা পরামর্শে থাকে: বিশ্ববিদ্যালয়, যিনি পরামর্শ দিচ্ছেন তার নাম ও অর্জন (যেমন "ক ইউনিট — মেধাক্রম ৭, ২০২৫"), লেখা পরামর্শ আর এক বা একাধিক ভিডিও (YouTube বা Google Drive লিংক — অ্যাপের ভেতরেই চলে)। লেখা বা ভিডিও — যেকোনো একটা থাকলেই হবে। বিশ্ববিদ্যালয় অনুযায়ী ছাত্ররা ছাঁকতে পারে।</p>
      <div class="row"><button class="btn" id="tpNew">${ic('plus')} নতুন পরামর্শ</button><a class="btn ghost" href="${app('#/admission/tips')}" target="_blank">${ic('eye')} লাইভ দেখুন</a></div>
      ${items.length ? items.map((x, i) => `<div class="row-between" style="padding:8px 0;border-top:1px solid var(--line)"><span><b>${esc(x.name || '—')}</b>${x.hidden ? ' <span class="chip gray">লুকানো</span>' : ''}<br><span class="small muted">${esc(x.uni || '')}${x.feat ? ' · ' + esc(x.feat) : ''} · ${toBn((x.videos || []).length)}টি ভিডিও${x.text ? ' · লেখা আছে' : ''}</span></span>
        <span class="row">${i ? `<button class="btn small ghost" data-up="${i}" title="উপরে">↑</button>` : ''}<button class="btn small ghost" data-hd="${i}">${x.hidden ? 'দেখাও' : 'লুকাও'}</button><button class="btn small ghost" data-ed="${i}">${ic('edit')}</button><button class="btn small ghost" data-del="${i}">${ic('trash')}</button></span></div>`).join('') : '<p class="small muted">এখনো কোনো পরামর্শ নেই।</p>'}</div>`;
    $('#tpNew', el).onclick = () => edit(-1);
    $$('[data-ed]', el).forEach((b) => b.onclick = () => edit(+b.dataset.ed));
    $$('[data-hd]', el).forEach((b) => b.onclick = async () => { const x = items[+b.dataset.hd]; x.hidden = !x.hidden; await save(); });
    $$('[data-up]', el).forEach((b) => b.onclick = async () => { const i = +b.dataset.up; [items[i - 1], items[i]] = [items[i], items[i - 1]]; await save(); });
    $$('[data-del]', el).forEach((b) => b.onclick = async () => { const i = +b.dataset.del; if (!(await confirmBox(`"${esc(items[i].name || '')}"-এর পরামর্শ মুছে ফেলবেন?`, 'মুছুন'))) return; items.splice(i, 1); await save(); });
  };
  const edit = (i) => {
    const x = i >= 0 ? items[i] : {};
    const m = modal(`<h2>${i >= 0 ? 'পরামর্শ এডিট' : 'নতুন পরামর্শ'}</h2>
      <div class="form-row"><label class="field"><span>বিশ্ববিদ্যালয় (যেমন ঢাবি, বুয়েট, মেডিকেল)</span><input id="tU" list="tUl" value="${esc(x.uni || '')}"><datalist id="tUl">${unis.map((u) => `<option value="${esc(u)}">`).join('')}</datalist></label>
        <label class="field"><span>নাম</span><input id="tN" value="${esc(x.name || '')}"></label></div>
      <label class="field"><span>অর্জন (যেমন: ক ইউনিট — মেধাক্রম ৭, ২০২৫)</span><input id="tF" value="${esc(x.feat || '')}"></label>
      <label class="field"><span>লেখা পরামর্শ (অনুচ্ছেদের মাঝে একটা ফাঁকা লাইন)</span><textarea id="tT" rows="8">${esc(x.text || '')}</textarea></label>
      <label class="field"><span>ভিডিও লিংক — প্রতি লাইনে একটা (YouTube / Google Drive)</span><textarea id="tV" rows="3" placeholder="https://youtu.be/...">${esc((x.videos || []).join('\n'))}</textarea></label>
      <label class="field"><span>ছবির লিংক (ইচ্ছা হলে, https://…)</span><input id="tP" value="${esc(x.photo || '')}"></label>
      <div class="row-end"><button class="btn" id="tS">${ic('check')} সেভ</button></div>`);
    $('#tS', m.el).onclick = async () => {
      const v = (id) => $(id, m.el).value.trim();
      const videos = v('#tV').split(/\s*\n\s*/).map(safeUrl).filter(Boolean);
      const next = { uni: v('#tU'), name: v('#tN'), feat: v('#tF'), text: v('#tT'), videos, photo: safeUrl(v('#tP')), hidden: !!x.hidden };
      if (!next.name) return toast('নাম দিন', 'bad');
      const bad = v('#tV').split(/\s*\n\s*/).filter((u) => u && !safeUrl(u));
      if (bad.length) return toast('ভিডিও লিংক পুরোটা দিন — https:// দিয়ে শুরু', 'bad');
      if (!next.text && !videos.length) return toast('লেখা পরামর্শ বা অন্তত একটা ভিডিও লিংক দিন', 'bad');
      if (i >= 0) items[i] = next; else items.unshift(next);
      m.close();
      await save();
    };
  };
  await load();
  draw();
}
