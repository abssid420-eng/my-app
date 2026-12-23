// Admin > গেম ও কন্টেন্ট: one page that says where every kind of content is added and what it does,
// and the forms for the subject games (saved as config/puzzles and config/pz_{id}).
import { $, $$, esc, toBn, toast, ic, confirmBox, once } from './ui.js';
import { chapterKey } from './curriculum.js';
import { TYPES } from './lab.js';

const app = (hash) => `index.html${location.search}${hash}`;

// [title, what to add, what happens in the app, admin tab, page to look at]
const PLACES = [
  ['MCQ প্রশ্ন', 'অধ্যায় ধরে Word ফাইল আপলোড (প্রশ্ন, ৪ অপশন, উত্তর, ব্যাখ্যা)।', 'প্র্যাকটিস, মডেল টেস্ট, 1v1 ব্যাটল, বস ফাইট, র‍্যাপিড ফায়ার, পেনাল্টি — সব এখান থেকেই চলে। অধ্যায়ে ৫টার কম প্রশ্ন থাকলে খেলা চলে না, বস ফাইটে ১০টা লাগে।', 'chapters', '#/'],
  ['বোর্ড-সালের ট্যাগ', 'প্রশ্নের শেষে বোর্ড ও সাল লিখুন, যেমন [দি. বো. ২৫; রা. বো. ২৩]।', '"বোর্ড ম্যাপ" খেলায় প্রতিটা সাল একটা লেভেল হয়ে যায়। ট্যাগ না থাকলে ম্যাপ ফাঁকা থাকবে।', 'chapters', '#/battle'],
  ['টপিকের নাম', 'Word ফাইলে প্রশ্নগুলো টপিক ধরে সাজান।', 'খেলায় ভুল হলে ছাত্রকে ঠিক সেই টপিকের প্র্যাকটিসে পাঠানো হয়; টপিকভিত্তিক দক্ষতাও দেখা যায়।', 'chapters', '#/'],
  ['ভিডিও লেকচার', 'অধ্যায়ের পাশে YouTube লিংক।', 'ছাত্র "অধ্যায়ে গিয়ে পড়ো" চাপলে ভিডিও পায়।', 'videos', '#/'],
  ['সাবজেক্ট গেম', 'নিচের ফর্ম থেকে (ভুল ধরো, সাজাও, ডিফিউজ, ঠিক না ভুল, ছবিতে খোঁজো)।', 'ব্যাটল পাতায় "সাবজেক্ট গেম"-এ দেখায়। অন্তত একটা প্রকাশ না করলে বোতামটাই দেখায় না।', '', '#/battle/lab'],
  ['অরবিট জেম', 'খেলার দাম, প্রতি MCQ/টেস্টে কত জেম, দিনের সীমা, ১ টাকায় কয় জেম।', 'ছাত্র পড়ে জেম পায় বা ওয়ালেট থেকে কেনে; প্রতিটা খেলায় কাটে। নতুন প্রকাশ করা অধ্যায় ও প্রশ্ন নিজে থেকেই সব খেলায় চলে আসে।', 'xp', '#/battle/gems'],
  ['খেলার নিয়ম', 'ব্যাটল চালু/বন্ধ, ম্যাচে প্রশ্ন, সময়, দিনে কয়টা ম্যাচে র‍্যাঙ্ক বাড়ে।', 'সাথে সাথে সব ছাত্রের খেলায় খাটে।', 'xp', '#/battle'],
  ['সাপ্তাহিক পরীক্ষা', 'শুক্রবারের পরীক্ষা অনুমোদন।', 'অনুমোদন না দিলে ছাত্ররা পরীক্ষা পায় না।', 'exams', '#/'],
  ['ভর্তি ক্যালেন্ডার', 'ভর্তি পরীক্ষার তারিখ, সময়, কেন্দ্র, আসন, ফি, আবেদনের সময়, মানবণ্টন, যোগ্যতা, সার্কুলার ও আবেদনের লিংক।', 'HSC ছাত্রের হোমে "ভর্তি প্রস্তুতি" বক্স আর ক্যালেন্ডার; আবেদন শেষ হওয়ার আগে সতর্ক করে।', 'admission', '#/admission'],
  ['ভর্তি প্রস্তুতি প্যাকেজ', 'কোর্স মেনুতে শ্রেণি "ভর্তি প্রস্তুতি" দিয়ে কোর্স (দাম, বিষয়ভিত্তিক লেসন, কুইজ), সাথে ভর্তির লক্ষ্য।', '"ভর্তি প্রস্তুতি → প্রস্তুতি" ট্যাবে আর মিলে যাওয়া পরীক্ষার পাতায় দেখায়; ছাত্র কিনে প্র্যাকটিস করে।', 'courses', '#/admission/prep'],
  ['কোর্স', 'লেসন (ভিডিও/PDF), দাম, প্রকাশ।', 'কোর্সের পাতায় ও হোমে দেখায়।', 'courses', '#/courses'],
  ['বই ও শীট', 'কভার, দাম, স্টক, প্রকাশ।', 'বইয়ের দোকানে দেখায়।', 'shop', '#/shop'],
  ['ক্যাম্পেইন ও ঘোষণা', 'বিশেষ পরীক্ষা, পুরস্কার, খবর।', 'হোমে ঘোষণা দেখায়।', 'campaigns', '#/'],
  ['সাফল্যের গল্প', 'ছাত্রের আসল ফল ও কথা।', 'ওয়েবসাইটে দেখায়।', 'stories', '#/'],
  ['ওয়েবসাইটের পাতা', 'আমাদের সম্পর্কে, শর্ত, রিফান্ড, যোগাযোগ, ছবি।', 'ফুটারের লিংকে দেখায়।', 'pages', '#/page/about'],
  ['কাউন্সেলর', 'নাম, পরিচয়, ফি, ফাঁকা সময়।', '"পরামর্শ" পাতায় সময় বুক করা যায়।', 'counsel', '#/counsel'],
];

// how each game is written; `example` fills the boxes so the team can see the shape
const FORMS = {
  impostor: {
    help: 'প্রতি লাইনে একটা করে ধাপ/বাক্য/কোড লিখুন (৩–৬টা)। ঠিক একটা লাইনে ইচ্ছা করে ভুল রাখুন আর তার নম্বর দিন। ছাত্র ৩০ সেকেন্ডে ভুল লাইনে চাপ দেবে। উপযোগী: গণিত (ভুল ধাপ), ICT (কোডের বাগ), ইংরেজি (ভুল বাক্য)।',
    fields: [['lines', 'লাইনগুলো (প্রতি লাইনে একটা)', 'area'], ['bad', 'কত নম্বর লাইনটা ভুল', 'num'], ['why', 'ব্যাখ্যা: ভুলটা কী আর ঠিক কী হতো', 'area']],
    example: { title: 'সরল সমীকরণে ভুল ধরো', lines: '2x + 6 = 10\n2x = 10 + 6\n2x = 16\nx = 8', bad: 2, why: 'পক্ষান্তর করলে চিহ্ন বদলায়: 2x = 10 − 6 = 4, তাই x = 2' },
    read: (f) => { const lines = f.lines.split('\n').map((x) => x.trim()).filter(Boolean); const bad = Number(f.bad) - 1; if (lines.length < 3) throw new Error('কমপক্ষে ৩টা লাইন দিন'); if (!(bad >= 0 && bad < lines.length)) throw new Error('ভুল লাইনের নম্বর ঠিক করুন'); return { lines, bad, why: f.why.trim() }; },
    write: (d) => ({ lines: (d.lines || []).join('\n'), bad: (d.bad ?? 0) + 1, why: d.why || '' }),
  },
  order: {
    help: 'ধাপগুলো সঠিক ক্রমে, প্রতি লাইনে একটা (৩–৮টা)। অ্যাপ নিজে এলোমেলো করে দেবে। উপযোগী: জৈব রূপান্তর, পর্যায় ক্রম, জীববিজ্ঞানের ধাপ, অঙ্কের সমাধানের ধাপ।',
    fields: [['intro', 'নির্দেশ (ঐচ্ছিক)', 'text'], ['steps', 'সঠিক ক্রমে ধাপগুলো', 'area'], ['why', 'ব্যাখ্যা (ঐচ্ছিক)', 'area']],
    example: { title: 'ইথিন থেকে ইথানয়িক এসিড', intro: 'রূপান্তরের ক্রম সাজাও', steps: 'ইথিন\nইথানল\nইথান্যাল\nইথানয়িক এসিড', why: 'ইথিনে পানি যোগে ইথানল; জারণে প্রথমে ইথান্যাল, তারপর ইথানয়িক এসিড' },
    read: (f) => { const steps = f.steps.split('\n').map((x) => x.trim()).filter(Boolean); if (steps.length < 3) throw new Error('কমপক্ষে ৩টা ধাপ দিন'); return { intro: f.intro.trim(), steps, why: f.why.trim() }; },
    write: (d) => ({ intro: d.intro || '', steps: (d.steps || []).join('\n'), why: d.why || '' }),
  },
  steps: {
    help: 'আগে অঙ্ক/প্রশ্নটা লিখুন। তারপর "ধাপগুলো" ঘরে প্রতি ধাপে: প্রথম লাইনে কী জিজ্ঞেস করবে, তার নিচে ২–৪টা অপশন, সঠিকটার আগে * দিন। দুই ধাপের মাঝে একটা ফাঁকা লাইন। ছাত্র ৯০ সেকেন্ডে সব ধাপ শেষ করবে। উপযোগী: ফিজিক্স/কেমিস্ট্রি/ম্যাথের অঙ্ক (সূত্র → মান → উত্তর), বিক্রিয়ার প্রভাবক। সূত্র $...$ এর ভেতরে লিখতে পারেন।',
    fields: [['intro', 'অঙ্ক / প্রশ্ন', 'area'], ['wires', 'ধাপগুলো', 'area'], ['why', 'পুরো সমাধান (ঐচ্ছিক)', 'area']],
    example: { title: 'গতির অঙ্ক ডিফিউজ', intro: 'স্থির অবস্থা থেকে 2 m/s² ত্বরণে চলা একটি বস্তু 5 s-এ কত দূর যাবে?', wires: 'কোন সূত্র লাগবে?\n*$s = ut + \\frac{1}{2}at^2$\n$v = u + at$\n$s = vt$\n\nমান বসাও\n*s = 0×5 + ½×2×5²\ns = 2×5 + ½×0×5²\ns = 0×2 + ½×5×2²\n\nউত্তর কত?\n*25 m\n50 m\n10 m', why: 's = ½ × 2 × 25 = 25 m' },
    read: (f) => {
      const wires = f.wires.split(/\n\s*\n/).map((block) => block.split('\n').map((x) => x.trim()).filter(Boolean)).filter((x) => x.length).map((x) => {
        const opts = x.slice(1);
        const ans = opts.findIndex((o) => o.startsWith('*'));
        if (opts.length < 2 || ans < 0) throw new Error(`"${x[0]}" ধাপে কমপক্ষে ২টা অপশন দিন, সঠিকটার আগে *`);
        return { ask: x[0], opts: opts.map((o) => o.replace(/^\*\s*/, '')), ans };
      });
      if (!wires.length) throw new Error('কমপক্ষে একটা ধাপ দিন');
      if (!f.intro.trim()) throw new Error('অঙ্ক/প্রশ্নটা লিখুন');
      return { intro: f.intro.trim(), wires, why: f.why.trim() };
    },
    write: (d) => ({ intro: d.intro || '', wires: (d.wires || []).map((w) => [w.ask, ...w.opts.map((o, i) => (i === w.ans ? `*${o}` : o))].join('\n')).join('\n\n'), why: d.why || '' }),
  },
  swipe: {
    help: 'প্রতি লাইনে একটা কথা। সত্যি হলে আগে +, মিথ্যা হলে - দিন (কমপক্ষে ৫টা, ১০–১৫টা ভালো)। ছাত্র ৪৫ সেকেন্ডে "ঠিক/ভুল" বাছবে। উপযোগী: একক ও মাত্রা, বিকারক, Preposition, Synonym, সংখ্যা পদ্ধতি।',
    fields: [['cards', 'কথাগুলো (+ সত্যি, - মিথ্যা)', 'area']],
    example: { title: 'মাত্রা মিলাও', cards: '+ বল : MLT⁻²\n+ কাজ : ML²T⁻²\n- ক্ষমতা : ML²T⁻²\n+ চাপ : ML⁻¹T⁻²\n- ভরবেগ : MLT⁻²' },
    read: (f) => { const cards = f.cards.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { if (!/^[+-]/.test(x)) throw new Error(`"${x}" এর আগে + বা - দিন`); return { ok: x[0] === '+', t: x.slice(1).trim() }; }); if (cards.length < 5) throw new Error('কমপক্ষে ৫টা লাইন দিন'); return { cards }; },
    write: (d) => ({ cards: (d.cards || []).map((c) => `${c.ok ? '+' : '-'} ${c.t}`).join('\n') }),
  },
  pin: {
    help: 'নিজের আঁকা বা ব্যবহারের অনুমতি আছে এমন পরিষ্কার ছবি দিন (নাম লেখা ছাড়া)। তারপর ছবির যে জায়গায় চাপ দেবেন সেটা একটা প্রশ্ন হবে — কী জিজ্ঞেস করবে লিখুন। উপযোগী: কোষ, হৃৎপিণ্ড, নেফ্রন, গ্রাফ, সার্কিট।',
    fields: [['why', 'ব্যাখ্যা (ঐচ্ছিক)', 'area']],
  },
};

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const shrink = (file) => new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    ok(c.toDataURL('image/jpeg', 0.72));
  };
  img.onerror = () => no(new Error('ছবিটা খোলা গেল না'));
  img.src = URL.createObjectURL(file);
});

export async function renderContent(v, ctx) {
  const { S, cur, open } = ctx;
  v.innerHTML = '<div class="spinner"></div>';
  const idx = (await S.getOne('config', 'puzzles').catch(() => null)) || {};
  const items = idx.items || {};
  if (!v.isConnected) return;
  const list = Object.entries(items).map(([id, x]) => ({ id, ...x })).sort((a, b) => b.at - a.at);
  const count = (t) => list.filter((x) => x.type === t && x.on).length;
  v.innerHTML = `<div class="card"><h3>${ic('list')} কোথায় কী যোগ করবেন</h3><p class="small muted">প্রতিটার নিচে "এখানে যান" চাপলে যোগ করার পাতা খুলবে, "লাইভে দেখুন" চাপলে ছাত্র যেভাবে দেখে সেভাবে খুলবে।</p>
      ${PLACES.map(([t, what, effect, tab, look]) => `<div class="ct-place"><b>${t}</b><p><em>কী যোগ করবেন:</em> ${what}</p><p><em>কী হবে:</em> ${effect}</p><span class="row">${tab ? `<button type="button" class="btn small" data-go="${tab}">এখানে যান</button>` : '<button type="button" class="btn small" data-scroll>নিচে যোগ করুন</button>'}<a class="btn small ghost" href="${app(look)}" target="_blank" rel="noopener">লাইভে দেখুন</a></span></div>`).join('')}</div>
    <div class="card" id="ctGames"><h3>${ic('sparkle')} সাবজেক্ট গেম</h3>
      <p class="small muted">কোনটা বানাবেন চাপুন। ফর্মে নিয়ম লেখা আছে, "উদাহরণ বসান" চাপলে একটা নমুনা দেখতে পাবেন। <b>প্রকাশ করার আগে প্রতিটা উত্তর নিজে মিলিয়ে নিন</b> — ছাত্র এখান থেকেই শিখবে।</p>
      <div class="ct-types">${Object.entries(TYPES).map(([k, [e, n]]) => `<button type="button" data-new="${k}"><span>${e}</span><b>${n}</b><small>${toBn(count(k))}টি চালু</small></button>`).join('')}</div>
      <div id="ctForm"></div>
      ${list.length ? list.map((x) => `<div class="txrow"><span><b>${TYPES[x.type] ? TYPES[x.type][0] : ''} ${esc(x.title)}</b><br><span class="small muted">${x.level.toUpperCase()} · ${esc(x.subject)}</span></span><span class="row">${x.on ? '<span class="chip ok">চালু</span>' : '<span class="chip">খসড়া</span>'}<a class="btn small ghost" href="${app(`#/battle/lab/${x.id}`)}" target="_blank" rel="noopener">লাইভে দেখুন</a><button class="btn small ghost" data-edit="${x.id}">${ic('edit')}</button><button class="btn small ghost" data-del="${x.id}">${ic('trash')}</button></span></div>`).join('') : '<p class="muted small">এখনো কোনো গেম বানানো হয়নি।</p>'}</div>`;
  const reload = () => renderContent(v, ctx);
  $$('[data-go]', v).forEach((b) => b.onclick = () => open(b.dataset.go));
  $$('[data-scroll]', v).forEach((b) => b.onclick = () => $('#ctGames', v).scrollIntoView({ behavior: 'smooth' }));
  const saveIndex = (next) => S.setOne('config', 'puzzles', { items: next }, false);

  async function form(type, id) {
    const F = FORMS[type];
    const old = id ? await S.getOne('config', `pz_${id}`) : null;
    const meta = old || { level: 'hsc', title: '', key: '', subject: '', on: false, data: {} };
    let img = (meta.data || {}).img || '';
    let spots = ((meta.data || {}).spots || []).slice();
    const box = $('#ctForm', v);
    box.innerHTML = `<div class="ct-form"><h4>${TYPES[type][0]} ${TYPES[type][1]}</h4><p class="small">${F.help}</p>
      <div class="form-row"><label class="field"><span>শ্রেণি</span><select id="ctLv"><option value="hsc">HSC</option><option value="ssc">SSC</option></select></label><label class="field"><span>বিষয়</span><select id="ctSub"></select></label></div>
      <label class="field"><span>অধ্যায় (ছাত্র "পড়ো" চাপলে সেখানে যাবে)</span><select id="ctCh"></select></label>
      <label class="field"><span>খেলার নাম</span><input id="ctTitle" maxlength="80" value="${esc(meta.title)}"></label>
      ${type === 'pin' ? '<label class="field"><span>ছবি</span><input id="ctImg" type="file" accept="image/*"></label><div class="lab-pin" id="ctPin"></div><div id="ctSpots"></div>' : ''}
      ${F.fields.map(([k, n, kind]) => `<label class="field"><span>${n}</span>${kind === 'area' ? `<textarea data-f="${k}" rows="${k === 'why' ? 3 : 7}"></textarea>` : `<input data-f="${k}" ${kind === 'num' ? 'type="number" min="1"' : ''}>`}</label>`).join('')}
      <label class="check"><input type="checkbox" id="ctOn" ${meta.on ? 'checked' : ''}> প্রকাশ করুন (ছাত্ররা দেখবে)</label>
      <div class="row-end">${F.example ? '<button type="button" class="btn small ghost" id="ctEx">উদাহরণ বসান</button>' : ''}<button type="button" class="btn small ghost" id="ctNo">বাতিল</button><button type="button" class="btn small" id="ctSave">${ic('check')} সেভ</button></div></div>`;
    const fill = (vals) => $$('[data-f]', box).forEach((x) => { if (vals[x.dataset.f] !== undefined) x.value = vals[x.dataset.f]; });
    fill(F.write ? (old ? F.write(meta.data) : {}) : { why: (meta.data || {}).why || '' });
    const lv = $('#ctLv', box);
    lv.value = meta.level;
    const subs = () => ((cur.levels[lv.value] || {}).subjects || []);
    const drawCh = () => {
      const s = subs().find((x) => x.id === $('#ctSub', box).value);
      $('#ctCh', box).innerHTML = `<option value="">— কোনো অধ্যায় না —</option>${s ? s.chapters.map((c) => `<option value="${esc(chapterKey(lv.value, s.id, c.id))}">${esc(c.name)}</option>`).join('') : ''}`;
      $('#ctCh', box).value = meta.key || '';
    };
    const drawSub = () => {
      $('#ctSub', box).innerHTML = subs().map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
      const s = subs().find((x) => x.name === meta.subject);
      if (s) $('#ctSub', box).value = s.id;
      drawCh();
    };
    lv.onchange = drawSub;
    $('#ctSub', box).onchange = drawCh;
    drawSub();
    if (type === 'pin') {
      const draw = () => {
        $('#ctPin', box).innerHTML = img ? `<img src="${esc(img)}" alt="">${spots.map((s, i) => `<i class="ok" style="left:${s.x}%;top:${s.y}%">${toBn(i + 1)}</i>`).join('')}` : '';
        $('#ctSpots', box).innerHTML = spots.map((s, i) => `<div class="txrow"><span>${toBn(i + 1)}. ${esc(s.ask)}</span><button type="button" class="btn small ghost" data-rm="${i}">${ic('trash')}</button></div>`).join('');
        $$('[data-rm]', box).forEach((b) => b.onclick = () => { spots.splice(Number(b.dataset.rm), 1); draw(); });
        const el = $('#ctPin img', box);
        if (el) el.onclick = (e) => {
          const r = el.getBoundingClientRect();
          const q = prompt('এই জায়গাটার জন্য কী জিজ্ঞেস করবে? (যেমন: মাইটোকন্ড্রিয়ায় চাপ দাও)');
          if (q && q.trim()) { spots.push({ x: Math.round(((e.clientX - r.left) / r.width) * 1000) / 10, y: Math.round(((e.clientY - r.top) / r.height) * 1000) / 10, ask: q.trim() }); draw(); }
        };
      };
      $('#ctImg', box).onchange = async (e) => { try { img = await shrink(e.target.files[0]); spots = []; draw(); } catch (err) { toast(err.message, 'bad'); } };
      draw();
    }
    if ($('#ctEx', box)) $('#ctEx', box).onclick = () => { fill(F.example); $('#ctTitle', box).value = F.example.title; };
    $('#ctNo', box).onclick = () => { box.innerHTML = ''; };
    $('#ctSave', box).onclick = once($('#ctSave', box), async () => {
      try {
        const f = Object.fromEntries($$('[data-f]', box).map((x) => [x.dataset.f, x.value]));
        const title = $('#ctTitle', box).value.trim();
        if (!title) throw new Error('খেলার নাম দিন');
        let data;
        if (type === 'pin') {
          if (!img || !spots.length) throw new Error('ছবি দিন আর ছবিতে অন্তত একটা জায়গা চাপুন');
          if (img.length > 700000) throw new Error('ছবিটা অনেক বড়, ছোট ছবি দিন');
          data = { img, spots, why: (f.why || '').trim() };
        } else data = F.read(f);
        const sub = subs().find((x) => x.id === $('#ctSub', box).value);
        const nid = id || newId();
        const head = { type, level: lv.value, subject: sub ? sub.name : '', key: $('#ctCh', box).value, title, on: $('#ctOn', box).checked, at: Date.now() };
        await S.setOne('config', `pz_${nid}`, { ...head, data }, false);
        await saveIndex({ ...items, [nid]: head });
        toast(head.on ? 'সেভ ও প্রকাশ হয়েছে' : 'খসড়া সেভ হয়েছে', 'ok');
        reload();
      } catch (e) { toast(e.message, 'bad'); }
    });
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $$('[data-new]', v).forEach((b) => b.onclick = () => form(b.dataset.new));
  $$('[data-edit]', v).forEach((b) => b.onclick = () => form(items[b.dataset.edit].type, b.dataset.edit));
  $$('[data-del]', v).forEach((b) => b.onclick = once(b, async () => {
    if (!(await confirmBox(`"${esc(items[b.dataset.del].title)}" মুছে ফেলবেন?`, 'হ্যাঁ, মুছুন'))) return;
    const next = { ...items };
    delete next[b.dataset.del];
    await saveIndex(next);
    await S.delOne('config', `pz_${b.dataset.del}`);
    reload();
  }));
}
