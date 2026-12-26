// The student's classroom, drawn: the course home (progress ring, numbers, "continue"), the
// curriculum with search and filters, the overview, notes & files, and the reviews.
// course.js keeps the data and the clicks; this file only builds the pieces.
import { esc, toBn, ic } from './ui.js';
import { flat, certOf } from './course-data.js';
import { pointsOf } from './course-more.js';

const L = (n) => toBn(Math.round(n || 0));
// a plain filled triangle (the app's round play icon would fill into a disc)
export const PLAY = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const mmss = (s) => `${toBn(Math.floor(s / 60))}:${toBn(String(Math.floor(s % 60)).padStart(2, '0'))}`;

// 95 -> "১ ঘ ৩৫ মি.", 40 -> "৪০ মি."
export function hhmm(min) {
  min = Math.max(0, Math.round(min || 0));
  const h = Math.floor(min / 60); const m = min % 60;
  if (!h) return `${toBn(m)} মি.`;
  return `${toBn(h)} ঘ${m ? ` ${toBn(m)} মি.` : ''}`;
}

export const ring = (pct, cls = '') => {
  const c = 2 * Math.PI * 30;
  return `<div class="ring ${cls}"><svg viewBox="0 0 72 72" aria-hidden="true"><circle class="ring-bg" cx="36" cy="36" r="30"/><circle class="ring-fg" cx="36" cy="36" r="30" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - Math.min(100, pct) / 100)).toFixed(1)}" transform="rotate(-90 36 36)"/></svg><b>${L(pct)}%</b></div>`;
};

// consecutive study days up to today (or yesterday, so the day is not lost before the evening)
export function streakOf(pg) {
  const days = new Set(Object.values(pg.done || {}).map((t) => t - ((t + 216e5) % 864e5)));
  const day = 86400000;
  let d = (Date.now() - ((Date.now() + 216e5) % 864e5));
  if (!days.has(d)) d -= day;
  let n = 0;
  while (days.has(d)) { n++; d -= day; }
  return n;
}

export function statsOf(all, pg) {
  const done = all.filter((l) => pg.done[l.id]);
  const quiz = Object.values(pg.quiz || {}).filter((r) => r && r.n);
  const avg = quiz.length ? Math.round((quiz.reduce((a, r) => a + r.s / r.n, 0) / quiz.length) * 100) : null;
  return {
    n: done.length,
    total: all.length,
    minDone: done.reduce((a, l) => a + (l.dur || 0), 0),
    minAll: all.reduce((a, l) => a + (l.dur || 0), 0),
    quizN: all.filter((l) => (l.quiz || []).length).length,
    quizDone: quiz.length,
    avg,
    streak: streakOf(pg),
    points: pointsOf(pg),
  };
}

export function heroHtml(c, st, pct) {
  const cover = c.cover ? `style="background-image:url('${esc(c.cover)}')"` : '';
  const left = Math.max(0, st.minAll - st.minDone);
  return `<section class="cr-hero">
    <div class="cr-cover" ${cover}>${c.cover ? '' : ic('video')}</div>
    <div class="cr-meta">
      <span class="cr-eyebrow">${esc([c.subject, c.level ? c.level.toUpperCase() : ''].filter(Boolean).join(' · ') || 'কোর্স')}</span>
      <h2>${esc(c.title)}</h2>
      <p class="cr-teacher">${ic('user')} ${esc(c.teacher || 'Orbit Academy')}</p>
      <div class="cr-chips"><span>${ic('video')} ${L(st.total)}টি লেসন</span>${st.minAll ? `<span>${ic('clock')} ${hhmm(st.minAll)}</span>` : ''}${st.quizN ? `<span>${ic('exam')} ${L(st.quizN)}টি পরীক্ষা</span>` : ''}${certOf(c) ? `<span>${ic('award')} সার্টিফিকেট</span>` : ''}</div>
    </div>
    <div class="cr-prog">${ring(pct)}<small>${st.n >= st.total && st.total ? 'কোর্স শেষ!' : left ? `আর ${hhmm(left)} বাকি` : `${L(st.n)}/${L(st.total)} শেষ`}</small></div>
  </section>`;
}

// "continue where you left off"
export function resumeHtml(next, pg, st, c) {
  if (!next) return '';
  const pos = pg.pos[next.id] || 0;
  const full = (next.dur || 0) * 60;
  const pct = full && pos ? Math.min(98, Math.round((pos / full) * 100)) : 0;
  const started = !!pg.last || st.n > 0;
  return `<section class="cr-resume">
    <button class="cr-play" data-l="${esc(next.id)}" aria-label="চালাও">${PLAY}</button>
    <div class="grow"><span class="cr-eyebrow">${started ? 'যেখানে ছিলে' : 'এখান থেকে শুরু'}</span>
      <b class="cr-rt">${esc(next.title)}</b>
      <small class="muted">${next.dur ? hhmm(next.dur) : ''}${pos > 20 ? ` · ${mmss(pos)} এ ছিলে` : ''}</small>
      ${pct ? `<div class="cr-minibar"><i style="width:${pct}%"></i></div>` : ''}</div>
    <button class="btn" data-l="${esc(next.id)}">${started ? 'চালিয়ে যাও' : 'শুরু করো'} ${ic('next')}</button>
  </section>`;
}

export function statsHtml(st) {
  const tile = (icon, v, label, tone = '') => `<div class="cr-stat ${tone}"><span class="si">${ic(icon)}</span><b>${v}</b><small>${label}</small></div>`;
  return `<section class="cr-stats">
    ${tile('check', `${L(st.n)}<em>/${L(st.total)}</em>`, 'লেসন শেষ', 'ok')}
    ${tile('clock', st.minDone ? hhmm(st.minDone) : '—', 'পড়া হয়েছে')}
    ${tile('target', st.avg === null ? '—' : `${L(st.avg)}%`, st.quizDone ? `পরীক্ষার গড় (${L(st.quizDone)}টি)` : 'পরীক্ষার গড়')}
    ${tile('fire', `${L(st.streak)}<em> দিন</em>`, 'টানা পড়া', st.streak >= 3 ? 'hot' : '')}
  </section>`;
}

// ---------------- curriculum ----------------
const kind = (l) => [
  l.video ? ['video', 'ভিডিও'] : null,
  (l.quiz || []).length ? ['exam', `${L(l.quiz.length)}টি প্রশ্ন`] : null,
  l.pdf ? ['file', 'শিট'] : null,
  l.task ? ['edit', 'লিখিত'] : null,
].filter(Boolean);

export function curriculumHtml(secs, pg, locks, nextId, f = 'all', q = '') {
  const all = flat(secs);
  const match = (l) => {
    if (q && !`${l.title} ${l.note || ''}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (f === 'todo') return !pg.done[l.id];
    if (f === 'done') return !!pg.done[l.id];
    if (f === 'quiz') return (l.quiz || []).length > 0;
    return true;
  };
  let no = 0;
  const num = new Map(all.map((l) => [l.id, ++no]));
  const chips = [['all', 'সব', all.length], ['todo', 'বাকি', all.filter((l) => !pg.done[l.id]).length], ['done', 'শেষ', all.filter((l) => pg.done[l.id]).length], ['quiz', 'পরীক্ষা', all.filter((l) => (l.quiz || []).length).length]];
  const bar = `<div class="cr-tools"><label class="cr-search">${ic('search')}<input id="crq" type="search" placeholder="লেসন খোঁজো" value="${esc(q)}" autocomplete="off"></label>
    <div class="cr-filter">${chips.map(([k, n, c]) => `<button type="button" data-cf="${k}" class="${f === k ? 'on' : ''}">${n} <em>${L(c)}</em></button>`).join('')}</div></div>`;
  const body = secs.map((s) => {
    const rows = s.lessons.filter(match);
    if (!rows.length) return '';
    const d = s.lessons.filter((l) => pg.done[l.id]).length;
    const mins = s.lessons.reduce((a, l) => a + (l.dur || 0), 0);
    const p = s.lessons.length ? (d / s.lessons.length) * 100 : 0;
    return `<details class="cr-sec" open><summary><span class="grow"><b>${esc(s.t || 'লেসন')}</b><small class="muted">${L(d)}/${L(s.lessons.length)} শেষ${mins ? ` · ${hhmm(mins)}` : ''}</small></span><span class="cr-sp"><i style="width:${p}%"></i></span>${ic('next', 'chev')}</summary>
      ${rows.map((l) => {
        const done = !!pg.done[l.id]; const lock = locks[l.id]; const cur = l.id === nextId;
        const pos = pg.pos[l.id] || 0; const full = (l.dur || 0) * 60; const pp = !done && full && pos > 20 ? Math.min(98, Math.round((pos / full) * 100)) : 0;
        const qz = pg.quiz[l.id];
        const st = done ? ic('check') : lock ? ic('lock') : cur ? PLAY : `<span>${L(num.get(l.id))}</span>`;
        return `<button type="button" class="cr-les ${done ? 'done' : ''} ${lock ? 'locked' : ''} ${cur ? 'next' : ''}" data-l="${esc(l.id)}">
          <span class="st">${st}</span>
          <span class="lt"><b>${esc(l.title)}</b>
            <small>${kind(l).map(([i, t]) => `<span>${ic(i)} ${t}</span>`).join('')}${l.dur ? `<span>${ic('clock')} ${hhmm(l.dur)}</span>` : ''}${lock ? `<span class="lk">${esc(lock)}</span>` : ''}</small>
            ${pp ? `<span class="cr-minibar"><i style="width:${pp}%"></i></span>` : ''}</span>
          <span class="end">${qz ? `<span class="chip ok">${L(qz.s)}/${L(qz.n)}</span>` : cur ? '<span class="chip">পরের</span>' : l.free ? '<span class="chip gray">ফ্রি</span>' : ''}</span>
        </button>`;
      }).join('')}</details>`;
  }).join('');
  return `${bar}${body || '<div class="card muted center">কিছু মেলেনি।</div>'}`;
}

// ---------------- overview ----------------
export function overviewHtml(c, st, content) {
  const list = (arr, icon) => (arr && arr.length ? `<ul class="cr-list">${arr.map((x) => `<li>${ic(icon)}<span>${esc(x)}</span></li>`).join('')}</ul>` : '');
  const faq = (c.faq || []).filter((f) => f.q);
  const lives = ((content && content.live) || []).length;
  return `<div class="cr-ov">
    ${c.desc ? `<div class="card"><h3>কোর্স সম্পর্কে</h3><p class="pre">${esc(c.desc)}</p></div>` : ''}
    ${(c.highlights || []).length ? `<div class="card"><h3>যা শিখবে</h3>${list(c.highlights, 'check')}</div>` : ''}
    <div class="cr-two">
      ${(c.forWhom || []).length ? `<div class="card"><h3>কাদের জন্য</h3>${list(c.forWhom, 'target')}</div>` : ''}
      ${(c.requirements || []).length ? `<div class="card"><h3>যা লাগবে</h3>${list(c.requirements, 'bulb')}</div>` : ''}
    </div>
    <div class="card cr-teach">${c.teacherPhoto ? `<img src="${esc(c.teacherPhoto)}" alt="">` : `<span class="av">${ic('user')}</span>`}<div><b>${esc(c.teacher || 'Orbit Academy')}</b><p class="small muted pre">${esc(c.teacherBio || '')}</p></div></div>
    <div class="card"><h3>এক নজরে</h3><div class="cr-facts">
      <div><small>লেসন</small><b>${L(st.total)}টি</b></div>
      ${st.minAll ? `<div><small>মোট সময়</small><b>${hhmm(st.minAll)}</b></div>` : ''}
      <div><small>পরীক্ষা</small><b>${L(st.quizN)}টি</b></div>
      ${lives ? `<div><small>লাইভ ক্লাস</small><b>${L(lives)}টি</b></div>` : ''}
      <div><small>সার্টিফিকেট</small><b>${certOf(c) ? 'আছে' : 'নেই'}</b></div>
    </div></div>
    ${faq.length ? `<div class="card"><h3>সাধারণ প্রশ্ন</h3>${faq.map((f) => `<details class="cr-faq"><summary>${esc(f.q)}</summary><p class="pre">${esc(f.a)}</p></details>`).join('')}</div>` : ''}
  </div>`;
}

// ---------------- notes & files ----------------
export function filesData(secs, pg) {
  const sheets = []; const notes = []; const marks = [];
  for (const s of secs) {
    for (const l of s.lessons) {
      if (l.pdf) sheets.push({ id: l.id, title: l.title, url: l.pdf });
      const n = (pg.marks || {})[`${l.id}_n`];
      if (n && String(n).trim()) notes.push({ id: l.id, title: l.title, text: String(n) });
      for (const m of ((pg.marks || {})[l.id] || [])) marks.push({ id: l.id, title: l.title, t: m.t, x: m.x || '' });
    }
  }
  return { sheets, notes, marks };
}
export function filesHtml(secs, pg) {
  const { sheets, notes, marks } = filesData(secs, pg);
  const empty = (t) => `<p class="muted small">${t}</p>`;
  return `<div class="cr-files">
    <div class="card"><h3>${ic('file')} লেকচার শিট</h3>${sheets.length ? sheets.map((s) => `<a class="cr-file" href="${esc(s.url)}" target="_blank" rel="noopener"><span class="fi">${ic('file')}</span><span class="grow">${esc(s.title)}</span>${ic('download')}</a>`).join('') : empty('এই কোর্সে এখনো আলাদা শিট নেই।')}</div>
    <div class="card"><div class="row-between"><h3>${ic('edit')} আমার নোট</h3>${notes.length || marks.length ? '<button class="btn small ghost" id="exNotes">' + ic('download') + ' নামাও</button>' : ''}</div>
      ${notes.length ? notes.map((n) => `<button class="cr-note" data-l="${esc(n.id)}"><b>${esc(n.title)}</b><span class="pre">${esc(n.text.slice(0, 220))}${n.text.length > 220 ? '…' : ''}</span></button>`).join('') : empty('লেসনের "আমার নোট" ট্যাবে যা লিখবে, সব এখানে জমা হবে।')}</div>
    <div class="card"><h3>${ic('bookmark')} বুকমার্ক</h3>${marks.length ? marks.map((m) => `<button class="cr-mark" data-l="${esc(m.id)}"><span class="chip">${mmss(m.t)}</span><span class="grow"><b>${esc(m.title)}</b>${m.x ? `<small class="muted"> — ${esc(m.x)}</small>` : ''}</span>${ic('next')}</button>`).join('') : empty('ভিডিও চলার সময় "বুকমার্ক" চাপলে এখানে জমা হবে।')}</div>
  </div>`;
}
export function notesText(c, secs, pg) {
  const { notes, marks } = filesData(secs, pg);
  const out = [`${c.title}`, `আমার নোট`, ''];
  for (const n of notes) out.push(`## ${n.title}`, n.text, '');
  if (marks.length) { out.push('--- বুকমার্ক ---'); for (const m of marks) out.push(`${m.title} — ${mmss(m.t)}${m.x ? ` — ${m.x}` : ''}`); }
  return out.join('\n');
}

// ---------------- reviews ----------------
export function reviewsHtml(list, mine) {
  const rs = list.filter((r) => r.stars);
  const avg = rs.length ? rs.reduce((a, r) => a + r.stars, 0) / rs.length : 0;
  const dist = [5, 4, 3, 2, 1].map((s) => [s, rs.filter((r) => r.stars === s).length]);
  const star = (n) => `<span class="stars">${'★'.repeat(Math.round(n))}<i>${'★'.repeat(5 - Math.round(n))}</i></span>`;
  const date = (t) => { const d = new Date(t); return t ? `${toBn(d.getDate())}/${toBn(d.getMonth() + 1)}/${toBn(d.getFullYear())}` : ''; };
  return `<div class="card cr-rate">${rs.length ? `<div class="cr-avg"><b>${toBn(avg.toFixed(1))}</b>${star(avg)}<small class="muted">${L(rs.length)}টি রিভিউ</small></div>
      <div class="cr-dist">${dist.map(([s, n]) => `<div><span>${toBn(s)}</span><i><u style="width:${rs.length ? (n / rs.length) * 100 : 0}%"></u></i><em>${L(n)}</em></div>`).join('')}</div>` : '<p class="muted">এখনো কোনো রিভিউ নেই। প্রথম রিভিউটা তুমিই দাও!</p>'}</div>
    ${rs.filter((r) => r.text).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 12).map((r) => `<div class="card cr-rev"><div class="row-between"><b>${esc(r.name || 'শিক্ষার্থী')}</b>${star(r.stars)}</div><p class="pre">${esc(r.text)}</p><small class="muted">${date(r.at)}</small></div>`).join('')}
    <div class="card"><h3>তোমার রিভিউ</h3><select class="input" id="rs">${[5, 4, 3, 2, 1].map((s) => `<option value="${s}" ${mine && mine.stars === s ? 'selected' : ''}>${'★'.repeat(s)}</option>`).join('')}</select>
      <textarea class="input" id="rt" rows="3" maxlength="500" placeholder="কোর্সটা কেমন লাগছে?">${esc((mine && mine.text) || '')}</textarea><button class="btn small" id="rgo">জমা দাও</button></div>`;
}

// ---------------- lesson page: the list on the side and the "next" card ----------------
export function sideList(secs, pg, locks, curId) {
  return `<aside class="ls-aside"><div class="ls-aside-h"><b>কোর্সের লেসন</b><small class="muted">${L(flat(secs).filter((l) => pg.done[l.id]).length)}/${L(flat(secs).length)} শেষ</small></div>
    ${secs.map((s) => `<div class="ls-sec">${esc(s.t || 'লেসন')}</div>${s.lessons.map((l) => `<button type="button" class="ls-item ${l.id === curId ? 'cur' : ''} ${pg.done[l.id] ? 'done' : ''} ${locks[l.id] ? 'locked' : ''}" data-l="${esc(l.id)}"><span class="st">${pg.done[l.id] ? ic('check') : locks[l.id] ? ic('lock') : l.id === curId ? PLAY : ''}</span><span class="grow">${esc(l.title)}</span>${l.dur ? `<small class="muted">${hhmm(l.dur)}</small>` : ''}</button>`).join('')}`).join('')}</aside>`;
}
export function nextCard(nextLesson, locked) {
  if (!nextLesson) return '';
  return `<button type="button" class="ls-next ${locked ? 'locked' : ''}" id="nextCard"><span class="cr-play sm">${(locked ? ic('lock') : PLAY)}</span><span class="grow"><small class="muted">পরের লেসন</small><b>${esc(nextLesson.title)}</b>${locked ? `<small class="muted">${esc(locked)}</small>` : nextLesson.dur ? `<small class="muted">${hhmm(nextLesson.dur)}</small>` : ''}</span>${ic('next')}</button>`;
}

// the rating summary and the written reviews, without the "write your own" form (for the sales page)
export const ratingHtml = (list) => reviewsHtml(list, null).split('<div class="card"><h3>তোমার রিভিউ</h3>')[0];
