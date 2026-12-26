// ভর্তি প্রস্তুতি: a target picker (engineering / varsity / medical / unit change), the admission
// exam calendar (config/admission, kept by the admin) and the preparation packages (courses of
// level "admission"). An exam's page shows seats, fee, marks, eligibility and the official links.
import { $, $$, esc, toBn, icon, modal } from './ui.js';

export const ADM_TYPES = {
  engineering: { name: 'ইঞ্জিনিয়ারিং', ico: 'sliders', hue: 24 },
  varsity: { name: 'ভার্সিটি', ico: 'cap', hue: 255 },
  medical: { name: 'মেডিকেল', ico: 'plus', hue: 150 },
  unitchange: { name: 'বিভাগ পরিবর্তন', ico: 'shuffle', hue: 330 },
  gst: { name: 'গুচ্ছ', ico: 'layers', hue: 45 },
};
const PICK = ['engineering', 'varsity', 'medical', 'unitchange']; // gst is a kind of varsity exam
const KEY = 'admTargets';
const MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const DAY = 86400000;

let cache = null;
export async function loadAdmission(S) {
  if (cache) return cache;
  const d = (await S.getOne('config', 'admission').catch(() => null)) || {};
  cache = { exams: Array.isArray(d.exams) ? d.exams : [], updatedAt: d.updatedAt || 0 };
  return cache;
}
export const dropAdmissionCache = () => { cache = null; };

export const myTargets = () => { try { const t = JSON.parse(localStorage.getItem(KEY) || 'null'); return Array.isArray(t) ? t : null; } catch { return null; } };
const setTargets = (t) => localStorage.setItem(KEY, JSON.stringify(t));
// exams the student keeps in "আমার লিস্ট" (shown first and on the home banner)
const saved = () => { try { return new Set(JSON.parse(localStorage.getItem('admSaved') || '[]')); } catch { return new Set(); } };
// the list is also kept in the student's account, so the server can remind them of deadlines
let ctx = null;
const syncSaved = (s) => { if (ctx && ctx.user && ctx.S) ctx.S.saveProfile(ctx.user.uid, { admSaved: [...s].slice(0, 60) }).catch(() => {}); };
const toggleSaved = (id) => { const s = saved(); s.has(id) ? s.delete(id) : s.add(id); localStorage.setItem('admSaved', JSON.stringify([...s])); syncSaved(s); return s.has(id); };
const myGpa = () => { try { return JSON.parse(localStorage.getItem('admGpa') || 'null'); } catch { return null; } };
// eligibility by GPA: minEach (each of SSC and HSC) and minTotal (both together), read from the rules
const GRP = { science: 'বিজ্ঞান', humanities: 'মানবিক', business: 'ব্যবসায় শিক্ষা' };
const f2 = (n) => toBn(Number(n).toFixed(2).replace(/\.?0+$/, ''));
function whyNot(e, g) {
  const r = [];
  if (g.group && (e.groups || []).length && !e.groups.includes(g.group)) r.push({ k: 'group', t: `${GRP[g.group]} বিভাগ আবেদন করতে পারে না` });
  if (g.year && (e.hscYears || []).length && !e.hscYears.includes(g.year)) r.push({ k: 'year', t: `${toBn(g.year)} সালের HSC আবেদন করতে পারে না (${e.hscYears.map(toBn).join(', ')})` });
  if (e.minEach && Math.min(g.ssc, g.hsc) < e.minEach) r.push({ k: 'gpa', short: e.minEach - Math.min(g.ssc, g.hsc), t: `SSC ও HSC প্রতিটিতে কমপক্ষে ${f2(e.minEach)} লাগে` });
  if (e.minTotal && g.ssc + g.hsc < e.minTotal) r.push({ k: 'gpa', short: e.minTotal - (g.ssc + g.hsc), t: `দুটো মিলিয়ে কমপক্ষে ${f2(e.minTotal)} লাগে (তোমার ${f2(g.ssc + g.hsc)})` });
  return r;
}
const canApply = (e, g) => !g || !whyNot(e, g).length;
const gcal = (e) => { const d = e.date.replace(/-/g, ''); const d2 = new Date(Date.parse(`${e.date}T00:00:00Z`) + 864e5).toISOString().slice(0, 10).replace(/-/g, ''); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`ভর্তি পরীক্ষা: ${e.name}`)}&dates=${d}/${d2}&details=${encodeURIComponent(`সময়: ${e.time || ''}\nকেন্দ্র: ${e.centres || ''}`)}`; };
// an exam belongs to my targets when it carries one of them (gst counts as varsity)
const mine = (e, t) => !t || !t.length || (e.types || []).some((x) => t.includes(x) || (x === 'gst' && t.includes('varsity')));

const startOfDay = (ms) => ms - ((ms + 216e5) % 864e5); // Bangladesh midnight
// an admission date-time typed in Bangladesh time ("2026-12-10T23:59" or "2026-12-10"), as a timestamp on any phone
const bdAt = (v) => { if (!v) return 0; const x = String(v); if (/[zZ]|[+-]\d\d:\d\d$/.test(x)) return Date.parse(x); return Date.parse(`${(x.length <= 10 ? `${x}T00:00` : x).slice(0, 16)}:00+06:00`); };
export const examTime = (e) => new Date(`${e.date}T00:00:00+06:00`).getTime(); // midnight in Bangladesh
const daysLeft = (e) => Math.round((examTime(e) - startOfDay(Date.now())) / DAY);
const bnDate = (iso, year = false) => { if (!iso) return ''; const d = new Date(`${iso}T00:00:00`); return `${toBn(d.getDate())} ${MONTHS[d.getMonth()]}${year ? `, ${toBn(d.getFullYear())}` : ''}`; };
const leftChip = (e) => {
  const n = daysLeft(e);
  if (n < 0) return '<span class="vt-left done">শেষ হয়েছে</span>';
  if (n === 0) return `<span class="vt-left hot">${icon('clock')} আজ</span>`;
  return `<span class="vt-left ${n <= 7 ? 'hot' : ''}">${icon('clock')} ${toBn(n)} দিন বাকি</span>`;
};
const tags = (e) => (e.types || []).map((t) => ADM_TYPES[t] ? `<span class="vt-tag" style="--h:${ADM_TYPES[t].hue}">${ADM_TYPES[t].name}</span>` : '').join('');
// application window: before, open (with days left), or over
function appState(e) {
  const now = Date.now();
  const s = bdAt(e.appStart); const f = bdAt(e.appEnd);
  if (f && now > f) return { k: 'over', t: 'আবেদনের সময় শেষ' };
  if (s && now < s) return { k: 'soon', t: `আবেদন শুরু ${bnDate(e.appStart.slice(0, 10))}` };
  if (f) return { k: 'open', t: `আবেদন চলছে · ${toBn(Math.max(0, Math.ceil((f - now) / DAY)))} দিন বাকি`, pct: s ? Math.min(100, Math.max(0, ((now - s) / (f - s)) * 100)) : 50 };
  return null;
}

// the application window as a small line on a card
const appChip = (e) => {
  const a = appState(e);
  if (!a) return '';
  return `<span class="tl-app ${a.k}">${icon(a.k === 'open' ? 'clock' : a.k === 'over' ? 'lock' : 'calendar')} ${esc(a.t)}</span>`;
};

// Picks the targets the first time (and from "লক্ষ্য বদলাও"); resolves with the list.
export function pickTargets(force = false) {
  const had = myTargets();
  if (had && !force) return Promise.resolve(had);
  return new Promise((done) => {
    const sel = new Set(had || []);
    const m = modal(`<div class="vt-pick"><h2>ভর্তিতে তুমি কিসের প্রস্তুতি নিচ্ছো?</h2>
      <p class="muted small">এক বা একাধিক বেছে নাও — সেই অনুযায়ী পরীক্ষা আর প্রস্তুতি দেখাবে।</p>
      <div class="vt-opts">${PICK.map((k) => `<button type="button" data-t="${k}" style="--h:${ADM_TYPES[k].hue}" class="${sel.has(k) ? 'on' : ''}"><span class="vt-oi">${icon(ADM_TYPES[k].ico)}</span><b>${ADM_TYPES[k].name}</b><span class="vt-ck">${icon('check')}</span></button>`).join('')}</div>
      <button class="btn block big" id="vtOk" ${sel.size ? '' : 'disabled'}>ঠিক আছে</button>
      <p class="muted small center">পরে যেকোনো সময় বদলাতে পারবে।</p></div>`, { onClose: () => done(myTargets() || []) });
    $$('[data-t]', m.el).forEach((b) => b.onclick = () => { sel.has(b.dataset.t) ? sel.delete(b.dataset.t) : sel.add(b.dataset.t); b.classList.toggle('on'); $('#vtOk', m.el).disabled = !sel.size; });
    $('#vtOk', m.el).onclick = () => { setTargets([...sel]); m.close(); done([...sel]); };
  });
}

// Small banner for the home page: the next exam of my targets with its countdown.
export async function admissionBanner(slot, S) {
  if (!slot) return;
  let next = null;
  try { const { exams } = await loadAdmission(S); const t = myTargets(); const sv = saved(); const up = exams.filter((e) => daysLeft(e) >= 0).sort((a, b) => examTime(a) - examTime(b)); next = up.find((e) => sv.has(e.id)) || up.find((e) => mine(e, t)); } catch { /* offline */ }
  slot.innerHTML = `<a class="vt-banner" href="#/admission">
    <span class="vt-b-ico">${icon('cap')}</span>
    <span class="grow"><b>ভর্তি প্রস্তুতি ২০২৬-২৭</b><small>${next ? `পরের পরীক্ষা: ${esc(next.name)} · ${daysLeft(next) ? `${toBn(daysLeft(next))} দিন বাকি` : 'আজ'}` : 'ভর্তি পরীক্ষার ক্যালেন্ডার, সার্কুলার ও প্রস্তুতি'}</small></span>
    <span class="vt-b-go">${icon('next')}</span></a>`;
}

const ST = { tab: 'cal', q: '', show: 15, past: false, on: null, okOnly: false, f: {} };
// the filter sheet: what each choice keeps
const CITIES = ['ঢাকা', 'চট্টগ্রাম', 'রাজশাহী', 'খুলনা', 'সিলেট', 'রংপুর', 'বরিশাল', 'ময়মনসিংহ', 'কুমিল্লা'];
const FILTERS = {
  when: { name: 'পরীক্ষা', opts: [['up', 'সামনের'], ['over', 'শেষ হওয়া']], ok: (e, v) => (v === 'up' ? daysLeft(e) >= 0 : daysLeft(e) < 0) },
  app: { name: 'আবেদন', opts: [['open', 'চলছে'], ['soon', 'শুরু হয়নি'], ['over', 'শেষ']], ok: (e, v) => (appState(e) || {}).k === v },
  grp: { name: 'যে বিভাগ আবেদন করতে পারে', opts: [['science', 'বিজ্ঞান'], ['humanities', 'মানবিক'], ['business', 'ব্যবসায় শিক্ষা']], ok: (e, v) => !(e.groups || []).length || e.groups.includes(v) },
  city: { name: 'পরীক্ষাকেন্দ্র', opts: CITIES.map((c) => [c, c]), ok: (e, v) => String(e.centres || '').normalize('NFD').includes(v.normalize('NFD')) },
  month: { name: 'মাস', opts: [['2026-11', 'নভেম্বর'], ['2026-12', 'ডিসেম্বর'], ['2027-01', 'জানুয়ারি'], ['2027-02', 'ফেব্রুয়ারি'], ['2027-03', 'মার্চ'], ['2027-04', 'এপ্রিল']], ok: (e, v) => String(e.date).startsWith(v) },
};
const passFilters = (e) => Object.entries(ST.f).every(([k, v]) => !v || !FILTERS[k] || FILTERS[k].ok(e, v));
const nFilters = () => Object.values(ST.f).filter(Boolean).length;

// never a blank page: show what went wrong and a way to try again
export async function renderAdmission(C, sub = '', id = '') {
  try { await renderAdmissionInner(C, sub, id); } catch (e) {
    console.error('admission', e);
    C.root.innerHTML = `<div class="card empty-state"><div class="big">${icon('alert')}</div>পাতাটা খোলা যায়নি।<br><small class="muted">${esc(e && e.message || e)}</small><br><button class="btn" id="vtRetry">আবার চেষ্টা করো</button></div>`;
    const b = document.getElementById('vtRetry'); if (b) b.onclick = () => location.reload();
  }
}
async function renderAdmissionInner(C, sub = '', id = '') {
  ctx = C;
  const { root, setTop, S, go } = C;
  setTop('ভর্তি প্রস্তুতি', true);
  root.innerHTML = '<div class="vt-wrap"><div class="card skel" style="height:140px"></div><div class="card skel" style="height:300px"></div></div>';
  let data;
  const here = location.hash;
  // the student may have left while the list was loading: then nothing is drawn or asked on the other page
  const left = () => location.hash !== here;
  try { data = await loadAdmission(S); } catch (e) { if (!left()) root.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  if (left()) return;
  if (sub === 'e') return renderExam(C, data.exams.find((x) => x.id === id));
  if (sub === 'prep' || sub === 'elig') ST.tab = sub;
  let t = myTargets();
  if (!t) { root.innerHTML = '<div class="vt-wrap"></div>'; t = await pickTargets(); if (left()) return; }
  if (!ST.on) ST.on = new Set(t.length ? t : PICK);
  const draw = async () => {
    const tnames = (t.length ? t : PICK).map((k) => ADM_TYPES[k] && ADM_TYPES[k].name).filter(Boolean).join(' · ');
    const sv = saved();
    const up = data.exams.filter((e) => daysLeft(e) >= 0).sort((a, b) => examTime(a) - examTime(b));
    const next = up.find((e) => sv.has(e.id)) || up.find((e) => mine(e, t));
    const n = next ? daysLeft(next) : null;
    root.innerHTML = `<div class="vt-wrap">
      <section class="vt-hero2">
        <div class="ah-top"><span class="ah-k">${icon('cap')} ভর্তি ২০২৬-২৭</span><button type="button" class="vt-change" id="vtChange">${esc(tnames || 'লক্ষ্য বাছো')} ${icon('edit')}</button></div>
        ${next ? `<a class="ah-next" href="#/admission/e/${esc(next.id)}">
          <span class="ah-num ${n ? '' : 'today'}"><b>${n ? toBn(n) : 'আজ'}</b>${n ? '<small>দিন</small>' : ''}</span>
          <span class="ah-txt"><small>${sv.has(next.id) ? 'আমার লিস্টের পরের পরীক্ষা' : 'তোমার লক্ষ্যের পরের পরীক্ষা'}</small><b>${esc(next.name)}</b><em>${bnDate(next.date)} · ${esc(next.time || '')}</em></span>
          <span class="ah-go">${icon('next')}</span></a>` : '<p class="ah-none">সামনে কোনো পরীক্ষা নেই</p>'}
        <div class="ah-stats"><span><b>${toBn(up.length)}</b>সামনের পরীক্ষা</span><span><b>${toBn(sv.size)}</b>আমার লিস্টে</span><span><b>${toBn(up.filter((e) => { const f = bdAt(e.appEnd); return f > Date.now(); }).length)}</b>আবেদন চলছে</span></div>
      </section>
      <div class="vt-tabs2" role="tablist"><button type="button" data-tab="cal" class="${ST.tab === 'cal' ? 'on' : ''}">${icon('calendar')}<span>ক্যালেন্ডার</span></button><button type="button" data-tab="elig" class="${ST.tab === 'elig' ? 'on' : ''}">${icon('checkCircle')}<span>যোগ্যতা</span></button><button type="button" data-tab="prep" class="${ST.tab === 'prep' ? 'on' : ''}">${icon('target')}<span>প্রস্তুতি</span></button></div>
      <div id="vtBody"></div></div>`;
    $('#vtChange', root).onclick = async () => { t = await pickTargets(true); ST.on = new Set(t.length ? t : PICK); draw(); };
    $$('[data-tab]', root).forEach((b) => b.onclick = () => { ST.tab = b.dataset.tab; history.replaceState(null, '', ST.tab === 'cal' ? '#/admission' : `#/admission/${ST.tab}`); draw(); });
    if (ST.tab === 'prep') return drawPrep(C, $('#vtBody', root), t);
    if (ST.tab === 'elig') return drawElig(C, $('#vtBody', root), data.exams, () => { ST.tab = 'cal'; ST.okOnly = true; draw(); });
    drawCal(C, $('#vtBody', root), data.exams);
  };
  await draw();
  void go;
}

const WD = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const MS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const dOf = (iso) => new Date(`${iso}T00:00:00`);
const mainType = (e) => (e.types || []).find((x) => x !== 'unitchange' && ADM_TYPES[x]) || (e.types || [])[0] || 'varsity';
const hueOf = (e) => (ADM_TYPES[mainType(e)] || ADM_TYPES.varsity).hue;
// first letters of a unit, for its small badge: "জবি(A)- বিজ্ঞান (JnU-A)" -> JnU-A
const STOP = /^(unit|change|gen|second|time|and|of|the|science|engineering|architecture|urp|urban|regional|planning|faculty|group)$/i;
const badge = (e) => {
  const n = String(e.name);
  const br = [...n.matchAll(/\(([A-Za-z][A-Za-z0-9\- ]{0,9})\)/g)].map((m) => m[1].replace(/\s+/g, '')).filter((x) => !STOP.test(x)).pop(); // "(JnU-A)"
  if (br && (/-/.test(br) || br.length >= 3)) return br;
  // otherwise the first one or two codes in the name: "BUP FSSS Unit Change" -> BUP FSSS
  const codes = (n.match(/[A-Za-z][A-Za-z0-9\-]+/g) || []).filter((x) => !STOP.test(x) && /[A-Z]/.test(x[0]));
  if (codes.length) return codes.slice(0, codes[0].length + (codes[1] || '').length <= 9 ? 2 : 1).join(' ');
  return br || n.replace(/[^\u0980-\u09FFA-Za-z]/g, '').slice(0, 3);
};

function drawCal(C, el, exams) {
  const listOf = () => {
    const q = ST.q.trim().toLowerCase();
    const g = ST.okOnly ? myGpa() : null;
    return exams.filter((e) => ST.mine ? saved().has(e.id) : (e.types || []).some((x) => ST.on.has(x) || (x === 'gst' && ST.on.has('varsity'))))
      .filter((e) => canApply(e, g))
      .filter(passFilters)
      .filter((e) => !q || `${e.name} ${e.uni || ''} ${e.faculty || ''} ${e.centres || ''}`.toLowerCase().includes(q))
      .sort((a, b) => examTime(a) - examTime(b) || String(a.name).localeCompare(b.name));
  };
  const card = (e, um, me) => {
    const n = daysLeft(e); const c = um.get(e.id);
    return `<a class="tl-card ${n < 0 ? 'over' : ''}" href="#/admission/e/${esc(e.id)}" style="--h:${hueOf(e)}">
      <span class="tl-badge">${esc(badge(e))}</span>
      <span class="tl-body">
        <span class="tl-row"><span class="tl-time">${icon('clock')} ${esc(e.time || '—')}</span>${n < 0 ? '<span class="tl-left done">শেষ</span>' : n === 0 ? '<span class="tl-left hot">আজ</span>' : `<span class="tl-left ${n <= 7 ? 'hot' : ''}">${toBn(n)} দিন</span>`}</span>
        <b class="tl-name">${esc(e.name)}</b>
        <span class="tl-loc">${icon('pin')} ${esc(e.centres || '—')}</span>
        ${n >= 0 ? appChip(e) : e.resultLink ? `<span class="tl-app res">${icon('award')} ফল প্রকাশ হয়েছে</span>` : ''}
        <span class="tl-tags">${tags(e)}${n >= 0 && me && canApply(e, me) ? `<span class="tl-ok">${icon('check')} আবেদন করতে পারবে</span>` : ''}${c ? `<span class="vt-course">${icon('target')} কোর্স · ${taka(c.salePrice && c.saleUntil > Date.now() ? c.salePrice : c.price)}</span>` : ''}</span>
      </span>${saved().has(e.id) ? `<span class="tl-star">${icon('star')}</span>` : ''}</a>`;
  };
  const groupsOf = (arr) => { const gs = []; for (const e of arr) { const g = gs[gs.length - 1]; if (g && g.date === e.date) g.items.push(e); else gs.push({ date: e.date, items: [e] }); } return gs; };
  const dayHtml = (g, um, me, over) => { const d = dOf(g.date); return `<section class="tl-day ${over ? 'over' : ''}" id="d-${g.date}">
        <div class="tl-date"><b>${toBn(d.getDate())}</b><span>${MS[d.getMonth()]}</span><small>${WD[d.getDay()]}</small></div>
        <div class="tl-items">${g.items.map((e) => card(e, um, me)).join('')}</div></section>`; };
  const body = () => {
    const um = unitMap || new Map(); const me = myGpa();
    const all = listOf();
    const up = all.filter((e) => daysLeft(e) >= 0);
    const over = all.filter((e) => daysLeft(e) < 0).sort((a, b) => examTime(b) - examTime(a)); // latest finished first
    const shown = up.slice(0, ST.show);
    // finished exams come after all the upcoming ones are on screen
    const overShown = shown.length < up.length ? [] : over.slice(0, Math.max(0, ST.show - up.length) + 10);
    const list = up.concat(over);
    return `${groupsOf(shown).map((g) => dayHtml(g, um, me, false)).join('')}
      ${overShown.length ? `<h3 class="tl-over-h">${icon('check')} শেষ হওয়া পরীক্ষা <small>${toBn(over.length)}টি</small></h3>${groupsOf(overShown).map((g) => dayHtml(g, um, me, true)).join('')}` : ''}
      ${shown.length || overShown.length ? '' : `<div class="card empty-state"><div class="big">${icon(ST.mine ? 'star' : 'calendar')}</div>${ST.mine ? 'এখনো কোনো পরীক্ষা লিস্টে রাখোনি — পরীক্ষার পাতায় "লিস্টে রাখো" চাপো' : exams.length ? 'এই খোঁজে কোনো পরীক্ষা নেই' : 'ক্যালেন্ডার শীঘ্রই আসছে'}</div>`}
      ${shown.length + overShown.length < list.length ? `<button type="button" class="btn ghost block" id="vtMore">আরও ${toBn(list.length - shown.length - overShown.length)}টি দেখো</button>` : ''}${ST.show > 15 ? '<button type="button" class="btn ghost block" id="vtLess">কম দেখাও</button>' : ''}`;
  };
  // the strip of exam days: tap one to jump there
  const strip = () => {
    const days = [...new Set(listOf().filter((e) => daysLeft(e) >= 0).map((e) => e.date))];
    return days.map((iso) => { const d = dOf(iso); const k = listOf().filter((e) => e.date === iso).length;
      return `<button type="button" class="ds-day" data-day="${iso}"><small>${WD[d.getDay()]}</small><b>${toBn(d.getDate())}</b><span>${MS[d.getMonth()]}</span><i>${'•'.repeat(Math.min(3, k))}</i></button>`; }).join('');
  };
  const now = Date.now();
  const closing = exams.filter((e) => { const f = bdAt(e.appEnd); const s = bdAt(e.appStart); return f > now && f - now < 10 * DAY && (!s || s <= now); })
    .sort((a, b) => bdAt(a.appEnd) - bdAt(b.appEnd));
  const g0 = myGpa();
  el.innerHTML = `${closing.length ? `<section class="dl-box"><div class="dl-h"><span class="dl-ico">${icon('alert')}</span><b>আবেদন শেষ হচ্ছে</b><small>${toBn(closing.length)}টি</small></div>
      <div class="dl-row">${closing.map((e) => { const left = Math.max(0, Math.ceil((bdAt(e.appEnd) - now) / DAY)); return `<a href="#/admission/e/${esc(e.id)}" class="dl-item"><span class="dl-ring" style="--p:${Math.max(6, 100 - left * 10)}"><b>${toBn(left)}</b></span><span><b>${esc(e.name)}</b><small>দিন বাকি</small></span></a>`; }).join('')}</div></section>` : ''}
    <div class="cal-tools has-f">
      <button type="button" class="f-btn ${nFilters() ? 'on' : ''}" id="vtFilter">${icon('sliders')}<span>ফিল্টার</span>${nFilters() ? `<b>${toBn(nFilters())}</b>` : ''}</button>
      <label class="vt-search">${icon('search')}<input id="vtQ" placeholder="বিশ্ববিদ্যালয় বা ইউনিট খোঁজো" value="${esc(ST.q)}"></label>
      <div class="vt-seg2"><button type="button" data-m="0" class="${ST.mine ? '' : 'on'}">সব</button><button type="button" data-m="1" class="${ST.mine ? 'on' : ''}">${icon('star')} আমার (${toBn(saved().size)})</button></div>
    </div>
    <div class="chip-row">${g0 ? `<button type="button" class="fchip okc ${ST.okOnly ? 'on' : ''}" id="vtOk" title="SSC ${f2(g0.ssc)} · HSC ${f2(g0.hsc)}">${icon('checkCircle')} আমি যোগ্য</button>` : `<button type="button" class="fchip okc" id="vtGoElig">${icon('checkCircle')} যোগ্যতা যাচাই</button>`}${Object.entries(ADM_TYPES).map(([k, v]) => `<button type="button" data-f="${k}" style="--h:${v.hue}" class="fchip ${ST.on.has(k) ? 'on' : ''}"><i></i>${v.name}</button>`).join('')}</div>
    <div class="date-strip" id="vtStrip"></div>
    <div id="vtList"></div>`;
  const refresh = () => {
    $('#vtStrip', el).innerHTML = strip();
    $('#vtList', el).innerHTML = body();
    const m = $('#vtMore', el); if (m) m.onclick = () => { ST.show += 20; refresh(); };
    const ls = $('#vtLess', el); if (ls) ls.onclick = () => { ST.show = 15; refresh(); $('#vtList', el).scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    $$('[data-day]', el).forEach((b) => b.onclick = () => {
      $$('[data-day]', el).forEach((x) => x.classList.toggle('on', x === b));
      // load enough of the list to reach that day, then scroll to it
      const idx = listOf().findIndex((e) => e.date === b.dataset.day);
      if (idx >= ST.show) { ST.show = idx + 10; $('#vtList', el).innerHTML = body(); const mm = $('#vtMore', el); if (mm) mm.onclick = () => { ST.show += 20; refresh(); }; }
      const sec = document.getElementById(`d-${b.dataset.day}`); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };
  refresh();
  if (!unitMap) unitCourses(C).then(() => { if ($('#vtList', el)) refresh(); }).catch(() => {});
  $$('[data-m]', el).forEach((b) => b.onclick = () => { ST.mine = b.dataset.m === '1'; drawCal(C, el, exams); });
  $('#vtFilter', el).onclick = () => openFilters(exams, listOf, () => drawCal(C, el, exams));
  if ($('#vtOk', el)) $('#vtOk', el).onclick = (ev) => { ST.okOnly = !ST.okOnly; ev.currentTarget.classList.toggle('on', ST.okOnly); refresh(); };
  if ($('#vtGoElig', el)) $('#vtGoElig', el).onclick = () => { const b = document.querySelector('[data-tab="elig"]'); if (b) b.click(); };
  $('#vtQ', el).oninput = (ev) => { ST.q = ev.target.value; ST.show = 15; refresh(); };
  $$('[data-f]', el).forEach((b) => b.onclick = () => { const k = b.dataset.f; ST.on.has(k) ? ST.on.delete(k) : ST.on.add(k); b.classList.toggle('on'); refresh(); });
}

// the filter sheet: pick one option in any group; the button shows how many would be left
function openFilters(exams, listOf, done) {
  const f = { ...ST.f };
  const m = modal(`<div class="f-sheet"><h2>${icon('sliders')} ফিল্টার</h2>
    ${Object.entries(FILTERS).map(([k, g]) => `<section><h4>${g.name}</h4><div class="f-opts">${g.opts.map(([v, n]) => `<button type="button" data-k="${k}" data-v="${esc(v)}" class="${f[k] === v ? 'on' : ''}">${esc(n)}</button>`).join('')}</div></section>`).join('')}
    <div class="f-foot"><button type="button" class="btn ghost" id="fReset">সব মুছে দাও</button><button type="button" class="btn" id="fGo">দেখাও</button></div></div>`);
  const count = () => { const keep = ST.f; ST.f = f; const n = listOf().length; ST.f = keep; $('#fGo', m.el).textContent = `${toBn(n)}টি পরীক্ষা দেখাও`; };
  $$('[data-k]', m.el).forEach((b) => b.onclick = () => {
    const k = b.dataset.k; f[k] = f[k] === b.dataset.v ? '' : b.dataset.v;
    $$(`[data-k="${k}"]`, m.el).forEach((x) => x.classList.toggle('on', f[k] === x.dataset.v)); count();
  });
  $('#fReset', m.el).onclick = () => { Object.keys(f).forEach((k) => { f[k] = ''; }); $$('[data-k]', m.el).forEach((x) => x.classList.remove('on')); count(); };
  $('#fGo', m.el).onclick = () => { ST.f = f; ST.show = 15; m.close(); done(); };
  count();
  void exams;
}

// যোগ্যতা যাচাই: GPA + group + HSC year -> where the student can apply, where it is close, and why not
function drawElig(C, el, exams, showInCalendar) {
  const g0 = myGpa() || {};
  const upcoming = exams.filter((e) => daysLeft(e) >= 0);
  el.innerHTML = `<section class="card vt-eform"><h3>${icon('checkCircle')} তোমার ফলাফল দাও</h3>
      <p class="muted small">সার্কুলারের শর্ত (ন্যূনতম GPA, বিভাগ, HSC-র সাল) মিলিয়ে দেখাবে কোথায় কোথায় আবেদন করতে পারবে।</p>
      <div class="vt-egrid">
        <label><span>SSC GPA</span><input id="eS" type="number" inputmode="decimal" step="0.01" min="1" max="5" placeholder="যেমন ৪.৫০" value="${g0.ssc || ''}"></label>
        <label><span>HSC GPA</span><input id="eH" type="number" inputmode="decimal" step="0.01" min="1" max="5" placeholder="যেমন ৪.০০" value="${g0.hsc || ''}"></label>
        <label><span>বিভাগ</span><select id="eG">${Object.entries(GRP).map(([k, n]) => `<option value="${k}" ${(g0.group || 'science') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label><span>HSC পাশের সাল</span><select id="eY">${[2025, 2026, 2027].map((y) => `<option value="${y}" ${(g0.year || 2026) === y ? 'selected' : ''}>${toBn(y)}</option>`).join('')}</select></label>
      </div>
      <button class="btn block big" id="eGo">${icon('search')} যাচাই করো</button></section>
    <div id="eOut"></div>`;
  const show = (g) => {
    const res = upcoming.map((e) => ({ e, r: whyNot(e, g) }));
    const ok = res.filter((x) => !x.r.length).map((x) => x.e).sort((a, b) => examTime(a) - examTime(b));
    // close: only GPA stands in the way, and by half a point or less
    const close = res.filter((x) => x.r.length && x.r.every((y) => y.k === 'gpa' && y.short <= 0.5)).sort((a, b) => examTime(a.e) - examTime(b.e));
    const no = res.filter((x) => x.r.length && !close.includes(x));
    const byType = Object.keys(ADM_TYPES).map((k) => [k, ok.filter((e) => (e.types || []).includes(k)).length]).filter(([, n]) => n);
    const row = (e, extra = '') => `<a class="vt-erow" href="#/admission/e/${esc(e.id)}"><span class="vt-tags">${tags(e)}</span><b>${esc(e.name)}</b><small>${bnDate(e.date)} · ${esc(e.time || '')}</small>${extra}</a>`;
    $('#eOut', el).innerHTML = `<section class="vt-eres">
        <div class="vt-ebig"><b>${toBn(ok.length)}</b><span>টি পরীক্ষায় তুমি আবেদন করতে পারবে<small>সামনের ${toBn(upcoming.length)}টি পরীক্ষার মধ্যে · SSC ${f2(g.ssc)} + HSC ${f2(g.hsc)} = ${f2(g.ssc + g.hsc)}</small></span></div>
        ${byType.length ? `<div class="vt-etypes">${byType.map(([k, n]) => `<span class="vt-tag" style="--h:${ADM_TYPES[k].hue}">${ADM_TYPES[k].name} ${toBn(n)}টি</span>`).join('')}</div>` : ''}
        ${ok.length ? `<div class="row"><button type="button" class="btn" id="eSave">${icon('star')} সবগুলো আমার লিস্টে রাখো</button><button type="button" class="btn ghost" id="eCal">${icon('calendar')} ক্যালেন্ডারে দেখো</button></div>` : ''}
      </section>
      ${ok.length ? `<section class="card vt-sec"><h3>${icon('checkCircle')} যেখানে আবেদন করতে পারবে</h3>${ok.map((e) => row(e)).join('')}</section>` : ''}
      ${close.length ? `<section class="card vt-sec vt-close"><h3>${icon('alert')} অল্পের জন্য হচ্ছে না</h3><p class="muted small">শুধু GPA-তে সামান্য (০.৫ বা কম) কম পড়ছে — সার্কুলারে কোটা বা বিশেষ শর্ত থাকলে দেখে নাও।</p>${close.map((x) => row(x.e, `<em>${esc(x.r.map((y) => y.t).join(' · '))}</em>`)).join('')}</section>` : ''}
      ${no.length ? `<details class="card vt-sec"><summary><b>যেখানে আবেদন করা যাবে না (${toBn(no.length)}টি)</b></summary>${no.map((x) => row(x.e, `<em>${esc(x.r.map((y) => y.t).join(' · '))}</em>`)).join('')}</details>` : ''}
      <p class="muted small vt-src">বিষয়ভিত্তিক শর্ত (যেমন পদার্থে A, ইংরেজিতে GPA ৪) এখানে ধরা হয়নি — আবেদনের আগে পরীক্ষার পাতায় যোগ্যতা অংশটা মিলিয়ে নাও।</p>`;
    if ($('#eSave', el)) $('#eSave', el).onclick = (ev) => { const sv = saved(); ok.forEach((e) => sv.add(e.id)); localStorage.setItem('admSaved', JSON.stringify([...sv])); syncSaved(sv); ev.currentTarget.textContent = `${toBn(ok.length)}টি লিস্টে রাখা হয়েছে ✓`; };
    if ($('#eCal', el)) $('#eCal', el).onclick = showInCalendar;
  };
  $('#eGo', el).onclick = () => {
    const ssc = +$('#eS', el).value; const hsc = +$('#eH', el).value;
    if (!(ssc >= 1 && ssc <= 5 && hsc >= 1 && hsc <= 5)) { $('#eS', el).focus(); return; }
    const g = { ssc, hsc, group: $('#eG', el).value, year: +$('#eY', el).value };
    localStorage.setItem('admGpa', JSON.stringify(g)); show(g);
    $('#eOut', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  if (g0.ssc && g0.hsc) show({ year: 2026, group: 'science', ...g0 });
}

async function prepCourses(C) {
  try { return (await C.S.listCached('courses', 'published', true)).filter((c) => c.level === 'admission' && !c.hidden); } catch { return []; }
}
// exam id -> its published unit course (only units the team launched a course for)
let unitMap = null;
async function unitCourses(C) {
  if (unitMap) return unitMap;
  const all = await prepCourses(C);
  unitMap = new Map(all.filter((c) => c.admExam).map((c) => [c.admExam, c]));
  return unitMap;
}
const taka = (n) => `৳${toBn(Math.round(n || 0))}`;
async function drawPrep(C, el, t) {
  el.innerHTML = '<div class="card skel" style="height:200px"></div>';
  const [{ courseCard }, all] = await Promise.all([import('./course-card.js'), prepCourses(C)]);
  const list = all.filter((c) => !(c.adm || []).length || (c.adm || []).some((x) => !t.length || t.includes(x)));
  const { exams } = await loadAdmission(C.S);
  const when = (c) => { const e = exams.find((x) => x.id === c.admExam); return e ? examTime(e) : Infinity; };
  const units = list.filter((c) => c.admExam).sort((a, b) => when(a) - when(b));
  const general = list.filter((c) => !c.admExam);
  el.innerHTML = `<p class="vt-lead">${icon('target')} যে ইউনিটের কোর্স আছে, সেটা কিনে ভেতরে মডেল টেস্ট আর প্র্যাকটিস করো। বাকি ইউনিটের কোর্স আস্তে আস্তে আসছে।</p>
    ${units.length ? `<h3 class="vt-h3">ইউনিটের কোর্স</h3><div class="course-grid">${units.map(courseCard).join('')}</div>` : ''}
    ${general.length ? `<h3 class="vt-h3">অন্য ভর্তি কোর্স</h3><div class="course-grid">${general.map(courseCard).join('')}</div>` : ''}
    ${list.length ? '' : `<div class="card empty-state"><div class="big">${icon('target')}</div>ইউনিটের কোর্স শীঘ্রই আসছে।<br><a class="rules-link" href="#/courses">এখনকার সব কোর্স দেখো →</a></div>`}`;
  $$('[data-c]', el).forEach((b) => b.onclick = () => C.go(`#/course/${b.dataset.c}`));
}

// in the last two weeks before the exam: what to take and do (ticks are kept on this phone)
function checklist(e) {
  const n = daysLeft(e);
  if (n < 0 || n > 14) return '';
  const admit = (e.links || []).find((l) => /প্রবেশপত্র/.test(l.t) && safeUrl(l.u));
  const calc = /হ্যাঁ/.test(e.calc || '');
  const items = [
    ['admit', `প্রবেশপত্র ডাউনলোড করে রঙিন প্রিন্ট${admit ? ` — <a href="${esc(safeUrl(admit.u))}" target="_blank" rel="noopener">প্রবেশপত্রের লিংক</a>` : ''}`],
    ['seat', 'সিট প্ল্যান দেখে কেন্দ্র আর রুম আগে থেকে চিনে রাখো'],
    ['pen', 'কালো কালির বলপয়েন্ট কলম (দুটো)'],
    ['calc', calc ? 'সাধারণ (non-programmable) ক্যালকুলেটর নেওয়া যাবে' : 'ক্যালকুলেটর নেওয়া যাবে না'],
    ['time', 'পরীক্ষা শুরুর অন্তত ৩০–৪৫ মিনিট আগে কেন্দ্রে পৌঁছাও'],
    ['phone', 'মোবাইল, স্মার্টওয়াচ বা কোনো ইলেকট্রনিক যন্ত্র নেওয়া যাবে না'],
  ];
  const done = new Set(JSON.parse(localStorage.getItem(`vtChk_${e.id}`) || '[]'));
  return `<section class="card vt-sec vt-chk" data-eid="${esc(e.id)}"><h3>${icon('checkCircle')} পরীক্ষার দিনের চেকলিস্ট <small>${n ? `${toBn(n)} দিন বাকি` : 'আজ পরীক্ষা'}</small></h3>
    ${items.map(([k, t]) => `<label class="vt-ci"><input type="checkbox" data-ck="${k}" ${done.has(k) ? 'checked' : ''}><span>${t}</span></label>`).join('')}
    <p class="muted small">সাধারণ নিয়ম — বিশ্ববিদ্যালয়ের নির্দেশনা আর প্রবেশপত্রের নিয়ম মিলিয়ে নাও।</p></section>`;
}

const table = (tb) => `<div class="vt-tbl">${tb.cap ? `<h4>${esc(tb.cap)}</h4>` : ''}<table>${(tb.rows || []).map((row, i) => { const r = row.c || row; return `<tr class="${i === 0 ? 'hd' : /^মোট/.test(r[0] || '') ? 'tot' : ''}">${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`; }).join('')}</table></div>`;
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');

async function renderExam(C, e) {
  const { root, setTop } = C;
  if (!e) { root.innerHTML = '<div class="card empty-state">এই পরীক্ষাটি আর নেই। <a href="#/admission">ক্যালেন্ডারে ফিরে যাও</a></div>'; return; }
  setTop(e.name, true);
  const ap = appState(e);
  const apply = (e.links || []).find((l) => /আবেদন/.test(l.t) && safeUrl(l.u));
  const circ = safeUrl(e.circular) || (apply && safeUrl(apply.u)) || '';
  const others = (e.links || []).filter((l) => l !== apply && safeUrl(l.u));
  const facts = [['পরীক্ষা', bnDate(e.date, true)], ['আসন', e.seats], ['আবেদন ফি', e.fee]].filter(([, v]) => v);
  const info = [['সেকেন্ড টাইম', e.second], ['নেগেটিভ মার্ক', e.neg], ['ক্যালকুলেটর', e.calc]].filter(([, v]) => v);
  root.innerHTML = `<div class="vt-wrap vt-ex">
    <div class="vt-ex-bar"><a class="linkbtn vt-back" href="#/admission">${icon('back')} ক্যালেন্ডার</a>
      <span class="vt-acts"><button type="button" class="vt-act ${saved().has(e.id) ? 'on' : ''}" id="vtSave">${icon('star')}<span>${saved().has(e.id) ? 'লিস্টে আছে' : 'লিস্টে রাখো'}</span></button>
      <a class="vt-act" href="${gcal(e)}" target="_blank" rel="noopener">${icon('calendar')}<span>ক্যালেন্ডারে</span></a>
      <button type="button" class="vt-act" id="vtShare">${icon('share')}<span>শেয়ার</span></button></span></div>
    <section class="card vt-ex-top">
      <div class="vt-ex-row"><span class="vt-tags">${tags(e)}</span>${leftChip(e)}</div>
      <h2>${esc(e.name)}</h2>${e.faculty ? `<p class="muted">${esc(e.faculty)}</p>` : ''}
      <div class="vt-facts">${facts.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>
      <p class="adm-meta">${icon('clock')} পরীক্ষার সময়: ${esc(e.time || '—')}</p>
      <p class="adm-meta">${icon('pin')} <span>${esc(String(e.centres || '—').replace(/\s*,\s*/g, ', '))}</span></p>
      ${ap ? `<div class="vt-app ${ap.k}"><b>${esc(ap.t)}</b>${ap.pct != null ? `<span class="vt-bar"><i style="width:${ap.pct}%"></i></span>` : ''}
        <small>${e.appStart ? `শুরু: ${esc(e.appStartText || bnDate(e.appStart.slice(0, 10)))}` : ''}${e.appEnd ? ` · শেষ: ${esc(e.appEndText || bnDate(e.appEnd.slice(0, 10)))}` : ''}</small></div>` : ''}
    </section>
    ${(e.tables || []).length || (e.notes || []).length ? `<section class="card vt-sec"><h3>${icon('list')} মানবণ্টন</h3>${(e.tables || []).map(table).join('')}
      ${(e.notes || []).map((n) => `<p class="vt-note">${esc(n)}</p>`).join('')}
      ${info.length ? `<div class="vt-info">${info.map(([k, v]) => `<span><small>${k}</small><b>${esc(v)}</b></span>`).join('')}</div>` : ''}</section>` : ''}
    ${circ ? `<a class="card vt-circ" href="${esc(circ)}" target="_blank" rel="noopener"><span class="vt-c-ico">${icon('file')}</span><span class="grow"><b>${e.circular ? 'অফিসিয়াল সার্কুলার দেখো' : 'সার্কুলার ও আবেদনের অফিসিয়াল সাইট'}</b><small>${esc(circ.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</small></span>${icon('share')}</a>` : ''}
    ${e.resultLink ? `<a class="card vt-res" href="${esc(safeUrl(e.resultLink))}" target="_blank" rel="noopener"><span class="vt-res-ico">${icon('award')}</span><span class="grow"><b>ফল প্রকাশ হয়েছে</b><small>${e.resultDate ? bnDate(e.resultDate, true) : 'অফিসিয়াল সাইটে ফল দেখো'}</small></span>${icon('share')}</a>` : ''}
    ${(e.cutoff || []).length ? `<section class="card vt-sec"><h3>${icon('target')} আগের বছরের কাটমার্ক</h3><ul class="vt-elig">${e.cutoff.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    ${checklist(e)}
    ${(e.elig || []).length ? `<section class="card vt-sec"><h3>${icon('checkCircle')} আবেদনের যোগ্যতা</h3><ul class="vt-elig">${e.elig.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    <section class="card vt-sec vt-prep" id="vtPrep" hidden></section>
    ${others.length ? `<section class="card vt-sec"><h3>${icon('file')} দরকারি লিংক</h3>${others.map((l) => `<a class="vt-link" href="${esc(safeUrl(l.u))}" target="_blank" rel="noopener">${esc(l.t || 'লিংক')} ${icon('share')}</a>`).join('')}</section>` : ''}
    <p class="muted small vt-src">তথ্য বিশ্ববিদ্যালয়ের সার্কুলার থেকে নেওয়া। আবেদনের আগে অফিসিয়াল সাইটে মিলিয়ে নাও।</p>
    ${apply ? `<div class="vt-sticky"><a class="btn block big" href="${esc(safeUrl(apply.u))}" target="_blank" rel="noopener">${ap && ap.k === 'over' ? 'অফিসিয়াল সাইটে যাও' : 'আবেদন করো'} ${icon('share')}</a></div>` : ''}
  </div>`;
  $$('.vt-chk [data-ck]', root).forEach((c) => c.onchange = () => { const k = `vtChk_${e.id}`; const set = new Set(JSON.parse(localStorage.getItem(k) || '[]')); c.checked ? set.add(c.dataset.ck) : set.delete(c.dataset.ck); localStorage.setItem(k, JSON.stringify([...set])); });
  $('#vtSave', root).onclick = (ev) => { const on = toggleSaved(e.id); const b = ev.currentTarget; b.classList.toggle('on', on); $('span', b).textContent = on ? 'লিস্টে আছে' : 'লিস্টে রাখো'; };
  $('#vtShare', root).onclick = async () => { const url = `${location.origin}${location.pathname}#/admission/e/${e.id}`; const text = `${e.name} — ভর্তি পরীক্ষা ${bnDate(e.date)}, ${e.time || ''}`; try { if (navigator.share) await navigator.share({ title: e.name, text, url }); else { await navigator.clipboard.writeText(`${text}\n${url}`); $('#vtShare span', root).textContent = 'কপি হয়েছে'; } } catch { /* cancelled */ } };
  const box = $('#vtPrep', root);
  const [{ courseCard }, um] = await Promise.all([import('./course-card.js'), unitCourses(C)]);
  const c = um.get(e.id);
  if (!c) return;
  box.hidden = false;
  box.innerHTML = `<h3>${icon('target')} এই ইউনিটের প্রস্তুতি কোর্স</h3><p class="muted small">মডেল টেস্ট আর প্র্যাকটিস — এই ইউনিটের মানবণ্টন অনুযায়ী।</p><div class="course-grid">${courseCard(c)}</div>`;
  $$('[data-c]', box).forEach((b) => b.onclick = () => C.go(`#/course/${b.dataset.c}`));
}
