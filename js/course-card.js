// A course's card in a list. Kept apart from course.js (which is large) so a visitor's home page can
// draw the cards before the rest of the app has arrived.
import { esc, toBn, icon } from './ui.js';
import { LEVELS, CTYPES, priceNow, oldPrice, classCount } from './course-data.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
let owns = () => false; // course.js tells this file which courses the student has bought
export const setOwns = (fn) => { owns = fn; };

export const courseCard = (c) => {
  const p = priceNow(c); const old = oldPrice(c); const off = old ? Math.round(((old - p) / old) * 100) : 0;
  const all = (c.outline || []).flatMap((x) => (x && x.l) || []);
  const meta = [`${toBn(classCount(all) || c.lessonsCount || 0)}টি ক্লাস`, all.filter((l) => l.p).length ? `${toBn(all.filter((l) => l.p).length)}টি শিট` : '', all.filter((l) => l.q).length ? `${toBn(all.filter((l) => l.q).length)}টি পরীক্ষা` : ''].filter(Boolean);
  const who = [c.teacher, String(c.teacherBio || '').split('\n')[0]].filter(Boolean).join(' · ');
  return `<button class="course" data-c="${esc(c.id)}">
  <span class="course-cover" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.cover ? '' : icon('video')}${c.level ? `<span class="lvl">${esc(LEVELS[c.level] || c.level)}</span>` : ''}${c.badge ? `<span class="cbadge">${esc(c.badge)}</span>` : ''}${c.demo ? '<span class="demo-tag">নমুনা</span>' : ''}</span>
  <span class="course-body"><span class="cc-tag">${esc([c.subject, c.type && c.type !== 'recorded' ? CTYPES[c.type] : ''].filter(Boolean).join(' · ') || 'কোর্স')}</span><b>${esc(c.title)}</b><span class="cc-teacher">${esc(who || 'Orbit Academy')}</span>
  <span class="cc-meta">${meta.map((x) => `<span>${x}</span>`).join('')}</span>
  <span class="cc-foot">${owns(c) ? '<span class="chip ok">কেনা হয়েছে</span>' : `<span><b>${p ? fmtTk(p) : 'ফ্রি'}</b>${old ? `<s>${fmtTk(old)}</s><em class="cc-off">${toBn(off)}%</em>` : ''}</span>`}<span class="cc-go">ডিটেইলস দেখুন</span></span></span></button>`;
};
