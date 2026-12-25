// The bar at the top of the home page: শ্রেণি (SSC / HSC / ভর্তি), বিভাগ, ভার্সন (বাংলা / English), and for ভর্তি its kind
// (মেডিকেল / ভার্সিটি / ইঞ্জিনিয়ারিং / বিভাগ পরিবর্তন) and the university unit. The whole app follows
// it: subjects, chapters and the standard of the questions.
import { $, $$, esc, toBn, icon } from './ui.js';
import { ADM_TYPES, loadAdmission, examTime } from './admission.js';

const GROUPS = { science: 'বিজ্ঞান', humanities: 'মানবিক', business: 'ব্যবসায় শিক্ষা' };
const KINDS = ['medical', 'varsity', 'engineering', 'unitchange'];
// question standard of each admission kind (a change of unit is practised at varsity level)
export const KIND_TRACK = { medical: 'medical', varsity: 'varsity', engineering: 'engineering', unitchange: 'varsity' };
const kindsFor = (group) => (group === 'science' || !group ? KINDS : ['varsity', 'unitchange']);
const DAY = 86400000;

export const modeOf = (p) => (p.level === 'ssc' ? 'ssc' : p.mode === 'adm' || (p.track && p.track !== 'board') ? 'adm' : 'hsc');
export const kindOf = (p) => (kindsFor(p.group).includes(p.admType) ? p.admType : (p.track && p.track !== 'board' ? Object.keys(KIND_TRACK).find((k) => KIND_TRACK[k] === p.track) : '') || kindsFor(p.group)[0]);
const ofKind = (e, kind) => (e.types || []).includes(kind) || (kind === 'varsity' && (e.types || []).includes('gst'));
const fitsGroup = (e, g) => !g || !(e.groups || []).length || e.groups.includes(g);

// which of our subjects a unit asks for, read from its marks table (none found = all subjects)
const WORDS = [['পদার্থ', /পদার্থ|physics/i], ['রসায়ন', /রসায়ন|chemistry/i], ['গণিত', /গণিত|math/i], ['জীববিজ্ঞান', /জীব|biology/i],
  ['ইংরেজি', /ইংরেজি|english/i], ['বাংলা', /বাংলা|bangla/i], ['তথ্য', /আইসিটি|ict|তথ্য ও যোগাযোগ/i]];
export function unitSubjects(e) {
  if (!e) return null;
  const text = (e.tables || []).flatMap((t) => (t.rows || []).map((r) => (r.c || r).join(' '))).join(' ');
  const t = text.normalize('NFD');
  const want = WORDS.filter(([, re]) => new RegExp(re.source.normalize('NFD'), 'i').test(t)).map(([w]) => w);
  return want.length ? want : null;
}
// য় is written two ways (one code point or য + nukta); compare in one form
export const subjectInUnit = (want, name) => !want || want.some((w) => String(name).normalize('NFD').includes(w.normalize('NFD')));

export function pickBarHtml(p) {
  const mode = modeOf(p);
  const sel = (id, label, opts, val) => `<label class="pk"><span>${label}</span><select id="${id}">${opts.map(([v, n]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  return `<section class="pick-bar ${mode === 'adm' ? 'pk-adm' : ''}" id="pickBar">
    ${sel('pkLevel', 'শ্রেণি', [['ssc', 'SSC'], ['hsc', 'HSC'], ['adm', 'ভর্তি প্রস্তুতি']], mode)}
    ${sel('pkGroup', 'বিভাগ', Object.entries(GROUPS), p.group || 'science')}
    ${sel('pkVer', 'ভার্সন', [['bn', 'বাংলা ভার্সন'], ['en', 'English Version']], p.ver === 'en' ? 'en' : 'bn').replace('class="pk"', 'class="pk pk-ver"')}
    ${mode === 'adm' ? sel('pkKind', 'ভর্তির ধরন', kindsFor(p.group).map((k) => [k, ADM_TYPES[k].name]), kindOf(p)) : ''}
    ${mode === 'adm' ? `<label class="pk pk-unit"><span>বিশ্ববিদ্যালয় / ইউনিট</span><select id="pkUnit"><option value="">সব ইউনিট</option></select></label>` : ''}
  </section>`;
}

// fills the unit list, and calls save(patch) when anything changes
export async function bindPickBar({ S, profile, save, hasTrack }) {
  const bar = $('#pickBar'); if (!bar) return;
  const put = async (patch) => { bar.classList.add('busy'); await save(patch); };
  const trackFor = (kind) => (hasTrack(KIND_TRACK[kind]) ? KIND_TRACK[kind] : 'board');
  $('#pkLevel', bar).onchange = (ev) => {
    const v = ev.target.value;
    if (v === 'ssc') return put({ level: 'ssc', track: 'board', mode: 'ssc' });
    if (v === 'hsc') return put({ level: 'hsc', track: 'board', mode: 'hsc' });
    const kind = kindOf(profile); return put({ level: 'hsc', mode: 'adm', admType: kind, track: trackFor(kind), admUnit: '' });
  };
  $('#pkGroup', bar).onchange = (ev) => {
    const g = ev.target.value; const patch = { group: g };
    if (modeOf(profile) === 'adm' && !kindsFor(g).includes(profile.admType)) { const k = kindsFor(g)[0]; Object.assign(patch, { admType: k, track: trackFor(k), admUnit: '' }); }
    return put(patch);
  };
  // the version of the questions, notes and chapters (বাংলা ভার্সন / English Version)
  $('#pkVer', bar).onchange = (ev) => put({ ver: ev.target.value === 'en' ? 'en' : 'bn' });
  if ($('#pkKind', bar)) $('#pkKind', bar).onchange = (ev) => put({ mode: 'adm', admType: ev.target.value, track: trackFor(ev.target.value), admUnit: '' });
  const us = $('#pkUnit', bar);
  if (us) {
    const { exams } = await loadAdmission(S).catch(() => ({ exams: [] }));
    const kind = kindOf(profile); const now = Date.now() - DAY;
    const list = exams.filter((e) => ofKind(e, kind) && fitsGroup(e, profile.group) && examTime(e) >= now).sort((a, b) => examTime(a) - examTime(b));
    us.innerHTML = `<option value="">সব ইউনিট (${toBn(list.length)}টি)</option>${list.map((e) => `<option value="${esc(e.id)}" ${e.id === profile.admUnit ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}`;
    us.onchange = () => put({ admUnit: us.value });
  }
}

// the chosen unit on the home page: countdown, its package and its page
export async function unitCard(slot, { S, profile, go }) {
  if (!slot) return;
  const { exams } = await loadAdmission(S).catch(() => ({ exams: [] }));
  const e = exams.find((x) => x.id === profile.admUnit);
  if (!e) { slot.innerHTML = `<a class="vt-banner" href="#/admission"><span class="vt-b-ico">${icon('cap')}</span><span class="grow"><b>${esc(ADM_TYPES[kindOf(profile)].name)} ভর্তি প্রস্তুতি</b><small>উপরে বিশ্ববিদ্যালয়/ইউনিট বেছে নাও — তারিখ, মানবণ্টন আর প্রস্তুতি প্যাকেজ দেখাবে</small></span><span class="vt-b-go">${icon('next')}</span></a>`; return; }
  const left = Math.round((examTime(e) - (Date.now() - ((Date.now() + 216e5) % 864e5))) / DAY);
  let course = null;
  if (e.prepCourse) { try { course = await S.getOne('courses', e.prepCourse); } catch { /* offline */ } }
  const buyable = course && course.published;
  slot.innerHTML = `<section class="unit-card">
    <div class="uc-top"><span class="uc-k">${icon('cap')} আমার ইউনিট</span><span class="uc-left">${left > 0 ? `${toBn(left)} দিন বাকি` : left === 0 ? 'আজ পরীক্ষা' : 'পরীক্ষা হয়ে গেছে'}</span></div>
    <b class="uc-name">${esc(e.name)}</b>
    <small class="uc-meta">${esc(e.time || '')}${e.seats ? ` · আসন ${esc(e.seats)}` : ''}</small>
    <div class="uc-acts">
      ${buyable ? `<a class="btn" href="#/course/${esc(course.id)}">${icon('target')} প্রস্তুতি কোর্স · ৳${toBn(course.salePrice && course.saleUntil > Date.now() ? course.salePrice : course.price)}</a>` : ''}
      <a class="btn ghost" href="#/admission/e/${esc(e.id)}">${icon('list')} মানবণ্টন ও সার্কুলার</a>
    </div></section>`;
  void go;
}
