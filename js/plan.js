// A day-by-day study plan worked out from the exam date: what is left, how much a day, and which
// chapters to do today. Nothing extra is stored; it follows the student's own progress.
import { $$, esc, toBn, ic, icon, fmtDate, progressBar } from './ui.js';
import { readinessHtml } from './extras.js';

const DAY = 86400000;
const REVISE = 0.15; // the last part of the time is kept for revision and model tests

export const daysLeft = (examDate) => (examDate ? Math.ceil((new Date(`${examDate}T09:00:00`).getTime() - Date.now()) / DAY) : null);

// chapters: [{ key, name, subject, count, solved, passed }] in book order
export function makePlan(chapters, days) {
  const left = chapters.filter((c) => !c.passed);
  const mcqLeft = left.reduce((a, c) => a + Math.max(0, c.count - c.solved), 0);
  const studyDays = Math.max(1, Math.floor(days * (1 - REVISE)));
  // today: one chapter at a time from each subject in turn, the ones already started first
  const bySubject = new Map();
  for (const c of left) { if (!bySubject.has(c.subject)) bySubject.set(c.subject, []); bySubject.get(c.subject).push(c); }
  for (const list of bySubject.values()) list.sort((a, b) => Number(b.solved > 0) - Number(a.solved > 0));
  const order = [];
  for (let i = 0; order.length < left.length; i += 1) for (const list of bySubject.values()) if (list[i]) order.push(list[i]);
  const perDay = Math.max(1, Math.ceil(left.length / studyDays));
  return {
    left: left.length, done: chapters.length - left.length, total: chapters.length,
    mcqPerDay: Math.ceil(mcqLeft / studyDays), studyDays, reviseDays: Math.max(0, days - studyDays),
    perWeek: Math.min(left.length, Math.ceil((left.length / studyDays) * 7)),
    today: order.slice(0, Math.min(6, Math.max(2, perDay))),
  };
}

export function planCardHtml(examDate, chapters) {
  const days = daysLeft(examDate);
  if (days === null || days < 0 || !chapters.length) return '';
  const p = makePlan(chapters, Math.max(1, days));
  return `<a class="plan-card" href="#/plan"><span class="plan-ico">${icon('target')}</span>
    <span class="grow"><b>আজকের পড়ার প্ল্যান</b><small>${p.left ? `${toBn(p.mcqPerDay)}টি MCQ · সপ্তাহে ${toBn(p.perWeek)}টি অধ্যায়` : 'সব অধ্যায় শেষ — এখন রিভিশন'}</small></span>${ic('next')}</a>`;
}

export function renderPlan(root, { examDate, examName, chapters, go, setDate }) {
  const days = daysLeft(examDate);
  if (days === null || days < 0) {
    root.innerHTML = `<div class="card empty-state"><div class="big">${icon('calendar')}</div>পরীক্ষার তারিখ দিলে রোজকার পড়ার প্ল্যান বানিয়ে দেব।<div class="spacer"></div><button class="btn" id="cdSet">${ic('calendar')} তারিখ দাও</button></div>${readinessHtml(chapters)}`;
    setDate();
    return;
  }
  const p = makePlan(chapters, Math.max(1, days));
  const stat = (n, label) => `<span><b>${toBn(n)}</b>${label}</span>`;
  root.innerHTML = `
    <section class="plan-hero"><p>${esc(examName || 'পরীক্ষা')} · ${fmtDate(new Date(`${examDate}T09:00:00`).getTime())}</p>
      <h1>${days ? `${toBn(days)} দিন বাকি` : 'আজ পরীক্ষা'}</h1>
      <div class="plan-stats">${stat(p.mcqPerDay, 'MCQ রোজ')}${stat(p.perWeek, 'অধ্যায় সপ্তাহে')}${stat(p.left, 'অধ্যায় বাকি')}</div>
      <button class="cd-chip" id="cdSet">${ic('calendar')} তারিখ বদলাও</button></section>
    <div class="card"><div class="row-between"><b>অধ্যায় শেষ</b><span class="muted small">${toBn(p.done)} / ${toBn(p.total)}</span></div>${progressBar(p.total ? (p.done / p.total) * 100 : 0)}</div>
    ${readinessHtml(chapters)}
    ${p.today.length ? `<div class="section-h"><h3>আজ এগুলো পড়ো</h3></div>${p.today.map((c, i) => `<button class="chap" data-pk="${esc(c.key)}">
      <span class="no">${toBn(i + 1)}</span><span class="body"><span class="nm">${esc(c.name)}</span><span class="meta"><span>${esc(c.subject)} · ${toBn(c.solved)}/${toBn(c.count)} MCQ</span></span></span>${ic('next')}</button>`).join('')}` : '<div class="card center">সব অধ্যায় শেষ। এখন মডেল টেস্ট আর ভুলগুলো রিভিশন করো।</div>'}
    <div class="card plan-way"><b>কীভাবে এগোবে</b>
      <ol><li>প্রথম ${toBn(p.studyDays)} দিন: অধ্যায় ধরে প্র্যাকটিস, তারপর মডেল টেস্ট</li>${p.reviseDays ? `<li>শেষ ${toBn(p.reviseDays)} দিন: শুধু রিভিশন আর পুরো বইয়ের পরীক্ষা</li>` : ''}<li>প্রতি শুক্রবার ভুল প্রশ্নগুলো আবার করো</li></ol></div>`;
  $$('[data-pk]', root).forEach((b) => b.onclick = () => go(`#/c/${b.dataset.pk}`));
  setDate();
}

export function planTodo(examDate, chapters) {
  const days = daysLeft(examDate);
  if (days === null || days < 0 || !chapters.length) return { href: '#/plan', icon: 'calendar', title: 'পরীক্ষার তারিখ দাও', note: 'রোজকার পড়ার প্ল্যান বানিয়ে দেব' };
  const p = makePlan(chapters, Math.max(1, days));
  return { href: '#/plan', icon: 'target', title: 'আজকের পড়ার প্ল্যান', note: p.left ? `${toBn(p.mcqPerDay)}টি MCQ · পরীক্ষার ${toBn(days)} দিন বাকি` : 'সব অধ্যায় শেষ — এখন রিভিশন' };
}
