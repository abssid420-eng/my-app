// The Combined Book courses' classroom drawn like the admission course room: one path of steps.
//   ধাপ ১ ভিডিও ক্লাস ও অনুশীলনীর পরীক্ষা — the chapters as cards; a card opens its lessons
//   ধাপ ২ প্রশ্নব্যাংক থেকে পরীক্ষা — each chapter's whole bank
//   ধাপ ৩ পূর্ণাঙ্গ মডেল টেস্ট — the ten board-pattern tests
//   ধাপ ৪ নিজের মডেল টেস্ট বানাও — the own-test maker (classroom tab "mine")
import { $$, esc, toBn, modal, ic, icon, progressBar } from './ui.js';

const isBank = (l) => /c\d+bank$/.test(l.id || '');
const isMt = (l) => /mt\d+$/.test(l.id || '');
const isFull = (l) => /c\d+full$/.test(l.id || '');
const TONES = ['lav', 'mint', 'coral', 'sun'];
const HUES = [250, 165, 30, 340, 210, 190, 120, 15, 280, 45];
const name = (t) => String(t || '').replace(/^অধ্যায়\s*[০-৯\d]+\s*:\s*/, '');

export function pathHtml(c, secs, pg) {
  const chapters = secs.map((s, i) => ({ s, i })).filter(({ s }) => s.lessons.some((l) => !isBank(l) && !isMt(l)));
  const bank = secs.flatMap((s) => s.lessons).filter(isBank);
  const tests = secs.flatMap((s) => s.lessons).filter(isMt);
  const best = (l) => (pg.quiz && pg.quiz[l.id] != null ? pg.quiz[l.id] : null);
  const step = (n, tone, title, sub, count, body) => `<section class="ac-step" data-tone="${tone}"><div class="ac-node">${toBn(n)}</div>
    <div class="ac-card"><div class="ac-head"><div><span class="ac-kick">ধাপ ${toBn(n)}</span><h2>${title}</h2><p>${sub}</p></div>${count ? `<span class="ac-count">${count}</span>` : ''}</div>${body}</div></section>`;
  const test = (l, kind) => {
    const b = best(l);
    return `<button class="ac-test" data-l="${esc(l.id)}"><span class="ac-test-ic">${icon(kind === 'b' ? 'layers' : 'trophy')}</span>
      <span class="ac-test-t"><b>${esc(kind === 'b' ? name(l.title) : l.title)}</b><small>${kind === 'b' ? `${toBn(l.qcount || 0)}টি প্রশ্ন থেকে নিজে বেছে` : `${toBn(l.qcount || 25)}টি প্রশ্ন · ${toBn(l.qtime || 25)} মিনিট`}</small></span>
      ${b != null ? `<span class="ac-best">সেরা ${toBn(Math.round(b * 100) / 100)}</span>` : `<span class="ac-go">শুরু ${ic('next')}</span>`}</button>`;
  };
  const card = ({ s, i }, k) => {
    const ls = s.lessons.filter((l) => !isBank(l));
    const d = ls.filter((l) => pg.done[l.id]).length;
    const pct = ls.length ? Math.round((d / ls.length) * 100) : 0;
    return `<button class="subj ac-subj" data-ch="${i}" style="--h:${HUES[k % HUES.length]}"><span class="ico" aria-hidden="true">${toBn(k + 1)}</span>
      <span class="nm">${esc(name(s.t))}</span><span class="subj-meta"><span>${toBn(ls.filter((l) => !isFull(l)).length)}টি ক্লাস</span><b>${toBn(pct)}%</b></span>${progressBar(pct)}</button>`;
  };
  return `<div class="ac cp-path"><button type="button" class="btn ghost cp-demo" id="bkDemo2">${icon('book')} কম্বাইন্ড বুকের ডেমো পড়ুন</button><div class="ac-path">
    ${step(1, TONES[0], 'ভিডিও ক্লাস ও অনুশীলনীর পরীক্ষা', 'অধ্যায় বেছে নাও: প্রতিটা অনুশীলনীর ক্লাস, তার পরীক্ষা আর অধ্যায় শেষে পূর্ণাঙ্গ পরীক্ষা', `${toBn(chapters.length)}টি অধ্যায়`,
      `<div class="grid subjects ac-subgrid">${chapters.map(card).join('')}</div>`)}
    ${bank.length ? step(2, TONES[1], 'প্রশ্নব্যাংক থেকে পরীক্ষা', 'অধ্যায়ের পুরো প্রশ্নব্যাংক থেকে যতগুলো খুশি প্রশ্ন — প্রতিবার নতুন', `${toBn(bank.reduce((a, l) => a + (l.qcount || 0), 0).toLocaleString('en-US'))}টি প্রশ্ন`,
      `<div class="ac-tests">${bank.map((l) => test(l, 'b')).join('')}</div>`) : ''}
    ${tests.length ? step(bank.length ? 3 : 2, TONES[2], 'পূর্ণাঙ্গ মডেল টেস্ট', 'বোর্ড পরীক্ষার ধাঁচে — সবগুলো দিলে বইয়ের কোনো টাইপ বাদ থাকে না', `${toBn(tests.length)}টি টেস্ট`,
      `<div class="ac-tests">${tests.map((l) => test(l, 't')).join('')}</div>`) : ''}
    ${c.admLink ? step((bank.length ? 3 : 2) + (tests.length ? 1 : 0), TONES[1], 'ভর্তি পরীক্ষার উচ্চতর গণিত — ফ্রি', 'এই কোর্স কেনায় ভর্তি প্রস্তুতির উচ্চতর গণিত অংশও তোমার: অধ্যায় ধরে ভর্তি প্রশ্ন, প্র্যাকটিস আর মডেল টেস্ট', '',
      `<a class="ac-test ac-own" href="${esc(c.admLink)}"><span class="ac-test-ic">${icon('cap')}</span><span class="ac-test-t"><b>ভর্তি প্রস্তুতির উচ্চতর গণিত</b><small>বিশ্ববিদ্যালয় ভর্তি প্রশ্ন · অধ্যায়ভিত্তিক · ফ্রি</small></span><span class="ac-go">খোলো ${ic('next')}</span></a>`) : ''}
    ${step((bank.length ? 3 : 2) + (tests.length ? 1 : 0) + (c.admLink ? 1 : 0), TONES[3], 'নিজের মডেল টেস্ট বানাও', 'অধ্যায়, প্রশ্নসংখ্যা, সময় আর নেগেটিভ নিজে ঠিক করো', '',
      `<button class="ac-test ac-own" data-mine="1"><span class="ac-test-ic">${icon('sliders')}</span><span class="ac-test-t"><b>টেস্ট বানাও</b><small>সব প্রশ্ন · না দেখা · শুধু আমার ভুলগুলো</small></span><span class="ac-go">শুরু ${ic('next')}</span></button>`)}
  </div></div>`;
}

// clicks: a chapter card opens its lessons; a test opens its lesson; "টেস্ট বানাও" opens the maker
export function bindPath(root, { c, secs, pg, locks, go, toast, mine, S }) {
  const open = (id) => (locks[id] ? toast(locks[id], 'bad') : go(`#/course/${c.id}/${id}`));
  $$('.cp-path [data-l]', root).forEach((b) => b.onclick = () => open(b.dataset.l));
  $$('.cp-path [data-mine]', root).forEach((b) => b.onclick = () => mine());
  const dm = root.querySelector('#bkDemo2');
  if (dm) dm.onclick = async () => {
    const pid = `${c.hmBook === 'p2' ? 'hm2' : 'hm1'}-${document.documentElement.lang === 'en' ? 'ev' : 'bv'}`;
    const prod = await S.getOne('products', pid).catch(() => null);
    if (!prod) return toast('ডেমো খোলা যায়নি', 'bad');
    (await import('./bookshop.js')).openReader({ id: pid, ...prod });
  };
  $$('.cp-path [data-ch]', root).forEach((b) => b.onclick = () => {
    const s = secs[+b.dataset.ch];
    const ls = s.lessons.filter((l) => !isBank(l));
    const md = modal(`<h2>${esc(name(s.t))}</h2><div class="ac-tests cp-chls">${ls.map((l) => {
      const done = pg.done[l.id]; const b2 = pg.quiz && pg.quiz[l.id];
      return `<button class="ac-test" data-cl="${esc(l.id)}"><span class="ac-test-ic">${icon(isFull(l) ? 'exam' : done ? 'check' : 'video')}</span>
        <span class="ac-test-t"><b>${esc(l.title)}</b><small>${isFull(l) ? `পূর্ণাঙ্গ পরীক্ষা · ${toBn(l.qcount || 20)}টি প্রশ্ন` : `ভিডিও ক্লাস${(l.qcount || (l.quiz || []).length) ? ' · পরীক্ষা' : ''}`}</small></span>
        ${b2 != null ? `<span class="ac-best">সেরা ${toBn(Math.round(b2 * 100) / 100)}</span>` : locks[l.id] ? `<span class="ac-lock">${icon('lock')}</span>` : `<span class="ac-go">${ic('next')}</span>`}</button>`;
    }).join('')}</div>`);
    $$('[data-cl]', md.el).forEach((x) => x.onclick = () => { md.close(); open(x.dataset.cl); });
  });
}
