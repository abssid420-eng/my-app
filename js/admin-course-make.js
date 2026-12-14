// One click: a draft course built from the app's own chapters, chapter videos and question bank.
// It is saved unpublished, so the team adds what is missing and publishes it.
import { $, esc, toBn, toast, modal, once, ic } from './ui.js';
import { publicOutline, flat } from './course-data.js';
import { chapterKey } from './curriculum.js';

const uid6 = () => 'l' + Math.random().toString(36).slice(2, 8);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export async function makeFromApp(C, done) {
  const S = C.S;
  const metas = await S.getAllChapterMeta().catch(() => ({}));
  const keysOf = (ck) => Object.keys(metas).filter((k) => (k === ck || k.startsWith(`${ck}.`)) && !k.endsWith('.en') && metas[k].published && metas[k].count).sort((a, b) => a.length - b.length);
  const subs = Object.entries(C.cur.levels || {}).flatMap(([lv, L]) => (L.subjects || []).map((s) => ({ lv, s, n: s.chapters.reduce((a, c) => a + keysOf(chapterKey(lv, s.id, c.id)).reduce((x, k) => x + metas[k].count, 0), 0) })))
    .sort((a, b) => b.n - a.n);
  const md = modal(`<h2>✨ অ্যাপের বিষয় থেকে কোর্স সাজাও</h2>
    <p class="small muted">অধ্যায়গুলো থেকে কোর্সের কাঠামো তৈরি হবে; যেসব অধ্যায়ে ভিডিও লেকচার আর MCQ আছে সেগুলো নিজে থেকে বসবে। খসড়া হিসেবে থাকবে — দেখে নিয়ে প্রকাশ করবেন।</p>
    <label class="field"><span>বিষয়</span><select id="mS">${subs.map((x, i) => `<option value="${i}">${x.lv.toUpperCase()} — ${esc(x.s.name)} (${toBn(x.n)}টি MCQ)</option>`).join('')}</select></label>
    <div class="form-row3"><label class="field"><span>দাম (৳)</span><input id="mP" type="number" min="0" value="1200"></label><label class="field"><span>প্রতি অধ্যায়ের পরীক্ষায় প্রশ্ন</span><input id="mQ" type="number" min="5" max="50" value="25"></label><label class="field"><span>শিক্ষকের নাম</span><input id="mT" value="Orbit Academy"></label></div>
    <div class="row-end"><span class="small muted" id="mMsg"></span><button class="btn" id="mGo">${ic('sparkle')} সাজাও</button></div>`, { wide: true });
  $('#mGo', md.el).onclick = once($('#mGo', md.el), async () => {
    const { lv, s } = subs[+$('#mS', md.el).value];
    const per = Math.max(5, Math.min(50, +$('#mQ', md.el).value || 25));
    const sections = []; let qTotal = 0; let vTotal = 0;
    for (let i = 0; i < s.chapters.length; i++) {
      const ch = s.chapters[i];
      $('#mMsg', md.el).textContent = `${toBn(i + 1)}/${toBn(s.chapters.length)} অধ্যায়…`;
      const ck = chapterKey(lv, s.id, ch.id);
      const vids = ((await S.getOne('chvideos', ck).catch(() => null)) || {}).list || [];
      const lessons = vids.map((v, j) => ({ id: uid6(), title: v.t || `ভিডিও ক্লাস ${toBn(j + 1)}`, video: v.url, ...(i === 0 && j === 0 ? { free: true } : {}) }));
      vTotal += vids.length;
      if (!lessons.length) lessons.push({ id: uid6(), title: `${ch.name} — ভিডিও ক্লাস`, note: 'ক্লাসের ভিডিও শিগগিরই যোগ হবে।' });
      const key = keysOf(ck)[0];
      if (key) {
        const bank = await S.getQuestions(key).catch(() => []);
        const quiz = shuffle(bank.filter((q) => q.opts && q.opts.length === 4 && q.ans >= 0)).slice(0, per)
          .map((q) => ({ q: q.stem, ...(q.stim ? { s: q.stim } : {}), o: q.opts, a: q.ans, e: q.expl || '', h: 1 }));
        if (quiz.length) { qTotal += quiz.length; lessons.push({ id: uid6(), title: `${ch.name} — অধ্যায় পরীক্ষা`, quiz, neg: 0.25, qtime: quiz.length }); }
      }
      sections.push({ t: `অধ্যায় ${toBn(i + 1)}: ${ch.name}`, lessons });
    }
    const id = S.newId('courses');
    const all = flat(sections);
    const price = Math.max(0, Math.round(+$('#mP', md.el).value || 0));
    try {
      await S.setOne('courseContent', id, { sections, live: [], keys: [`course_${id}`] }, false);
      await S.setOne('courses', id, {
        title: `${lv.toUpperCase()} ${s.name} — সম্পূর্ণ কোর্স`, subject: s.name, level: lv, group: '', type: 'recorded', badge: 'নতুন', teacher: $('#mT', md.el).value.trim(), price, mrp: 0, certificate: true, published: false, includes: [], inBundles: [],
        highlights: s.chapters.slice(0, 8).map((c) => c.name), forWhom: [`${lv.toUpperCase()} পরীক্ষার্থী`], requirements: ['স্মার্টফোন বা কম্পিউটার আর ইন্টারনেট'],
        desc: `${s.name} বিষয়ের ${toBn(s.chapters.length)}টি অধ্যায় ধাপে ধাপে: ভিডিও ক্লাস, প্রতি অধ্যায়ে সময় ধরে MCQ পরীক্ষা, ভুল খাতা, প্রশ্নোত্তর আর শেষে সার্টিফিকেট।`,
        faq: [{ q: 'কোর্স কতদিন দেখা যাবে?', a: 'ভর্তি হওয়ার পর যতবার খুশি দেখা যাবে।' }, { q: 'প্রশ্ন থাকলে কী করব?', a: 'প্রতিটা লেসনের নিচে প্রশ্ন করার জায়গা আছে।' }],
        outline: publicOutline(sections), lessonsCount: all.length, hours: 0, createdAt: Date.now(),
      });
      toast(`খসড়া কোর্স তৈরি: ${toBn(all.length)}টি লেসন, ${toBn(qTotal)}টি MCQ, ${toBn(vTotal)}টি ভিডিও`, 'ok'); md.close(); done();
    } catch (e) { toast(e.message, 'bad'); }
  });
}
