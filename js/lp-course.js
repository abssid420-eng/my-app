// Course landing page: a list of blocks drawn in one of four designs. The same code draws the real
// page (#/cl/{course}) and the live preview in the admin's editor.
// courseLanding/{courseId} = { page: { tpl, color, font, blocks: [{ id, type, hide, d: {} }] } }
import { esc, toBn, ic, icon, openVideo } from './ui.js';
import { LEVELS, CTYPES, outlineOf, flat, priceNow, oldPrice } from './course-data.js';

export const FONTS = { noto: ['Noto Sans Bengali', '"Noto Sans Bengali", "Hind Siliguri", sans-serif'], hind: ['Hind Siliguri', '"Hind Siliguri", "Noto Sans Bengali", sans-serif'], system: ['ফোনের নিজের ফন্ট', 'system-ui, sans-serif'] };
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const uid = () => 'b' + Math.random().toString(36).slice(2, 8);
export const rows = (s) => String(s || '').split('\n').map((x) => x.split('|').map((y) => y.trim())).filter((x) => x[0]);
const list = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
export const ytId = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/); return m ? m[1] : ''; };
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');

// ---------------- the kinds of blocks and what can be edited in each ----------------
// field types: t (one line), a (several lines), url, img, imgs, date
export const BLOCKS = {
  hero: { n: 'উপরের অংশ (হিরো)', f: [['kicker', 'উপরের ছোট লেখা', 't'], ['title', 'বড় শিরোনাম', 'a'], ['sub', 'নিচের লাইন', 'a'], ['video', 'পরিচিতি ভিডিও (YouTube লিংক)', 'url'], ['image', 'ভিডিও না থাকলে ছবি', 'img'], ['cta', 'বোতামের লেখা', 't'], ['note', 'বোতামের নিচের লেখা', 't']] },
  stats: { n: 'সংখ্যায় কোর্স', f: [['items', 'প্রতি লাইনে: সংখ্যা | কী (খালি রাখলে কোর্স থেকে নিজে গোনা হবে)', 'a']] },
  countdown: { n: 'অফারের কাউন্টডাউন', f: [['title', 'লেখা', 't'], ['until', 'অফার শেষ (খালি = কোর্সের অফারের সময়)', 'date']], tip: 'আসল শেষ সময় দিন। সময় পার হলে অংশটা নিজে থেকে লুকিয়ে যায়।' },
  features: { n: 'কোর্সে যা থাকছে', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে: নাম | এক লাইনের বর্ণনা', 'a']] },
  outcomes: { n: 'যা শিখবে', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে একটা', 'a']] },
  forwhom: { n: 'কার জন্য', f: [['title', 'শিরোনাম', 't'], ['items', 'যাদের জন্য — প্রতি লাইনে একটা', 'a'], ['not', 'যাদের জন্য নয় (ঐচ্ছিক)', 'a']] },
  video: { n: 'ভিডিও', f: [['title', 'শিরোনাম', 't'], ['url', 'YouTube লিংক', 'url']] },
  curriculum: { n: 'অধ্যায় ও লেসন', f: [['title', 'শিরোনাম', 't']], tip: 'অধ্যায়ের লিস্ট কোর্স থেকে নিজে আসে।' },
  freeclass: { n: 'ফ্রি ডেমো ক্লাস', f: [['title', 'শিরোনাম', 't']], tip: 'কোর্সে যে লেসনগুলো "ফ্রি ডেমো" চিহ্নিত, সেগুলো দেখায়।' },
  teacher: { n: 'শিক্ষক', f: [['title', 'শিরোনাম', 't'], ['name', 'নাম', 't'], ['bio', 'পরিচয় ও যোগ্যতা', 'a'], ['photo', 'ছবি', 'img'], ['video', 'শিক্ষকের ভিডিও (ঐচ্ছিক)', 'url']] },
  compare: { n: 'তুলনা (আগে / পরে)', f: [['title', 'শিরোনাম', 't'], ['a', 'বাম কলামের নাম', 't'], ['b', 'ডান কলামের নাম', 't'], ['items', 'প্রতি লাইনে: বিষয় | বাম | ডান', 'a']] },
  gallery: { n: 'ছবি / রেজাল্টের স্ক্রিনশট', f: [['title', 'শিরোনাম', 't'], ['images', 'ছবি (সর্বোচ্চ ৮টা)', 'imgs']], tip: 'শুধু আসল ছবি দিন, ছাত্রের অনুমতি নিয়ে।' },
  reviews: { n: 'ছাত্রদের কথা', f: [['title', 'শিরোনাম', 't'], ['items', 'নিজে যোগ করতে — প্রতি লাইনে: নাম | কথা', 'a']], tip: 'কোর্সের আসল রিভিউ (৪★+) নিজে থেকে আসে। হাতে লিখলে শুধু আসল ছাত্রের আসল কথা দিন।' },
  routine: { n: 'ক্লাস রুটিন', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে: দিন | সময় | বিষয়', 'a'], ['pdf', 'রুটিন PDF লিংক (ঐচ্ছিক)', 'url']] },
  price: { n: 'দাম ও ভর্তি', f: [['title', 'শিরোনাম', 't'], ['items', 'দামের সাথে যা পাবে — প্রতি লাইনে একটা', 'a'], ['cta', 'বোতামের লেখা', 't']], tip: 'দাম কোর্সের "দাম ও কুপন" থেকে আসে।' },
  faq: { n: 'সাধারণ প্রশ্ন', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে: প্রশ্ন | উত্তর', 'a']] },
  lead: { n: '"আমাকে ফোন করুন" ফর্ম', f: [['title', 'শিরোনাম', 't']], tip: 'নম্বরগুলো "বই ও অর্ডার → বাল্ক রিকোয়েস্ট"-এ আসে।' },
  text: { n: 'নিজের লেখা', f: [['title', 'শিরোনাম', 't'], ['text', 'লেখা', 'a']] },
  banner: { n: 'ব্যানার ছবি', f: [['image', 'ছবি', 'img'], ['link', 'চাপলে যাবে (ঐচ্ছিক লিংক)', 'url']] },
  cta: { n: 'ভর্তির আহ্বান', f: [['title', 'শিরোনাম', 't'], ['sub', 'নিচের লাইন', 't'], ['cta', 'বোতামের লেখা', 't']] },
};

// words a new block starts with (taken from the course where possible)
export function blankData(type, c) {
  const lv = LEVELS[c.level || ''] || '';
  return {
    hero: { kicker: `${lv ? `${lv} · ` : ''}${CTYPES[c.type || 'recorded']}`, title: c.title, sub: `${c.subject || 'পুরো বিষয়'} ধাপে ধাপে — ক্লাস, পরীক্ষা আর প্রশ্নের উত্তর এক জায়গায়।`, video: c.trailer || '', image: c.cover || '', cta: 'এখনই ভর্তি হও', note: 'বিকাশ/নগদে রিচার্জ করে ভর্তি' },
    stats: { items: '' },
    countdown: { title: 'অফার শেষ হতে বাকি', until: 0 },
    features: { title: 'এই কোর্সে যা থাকছে', items: 'রেকর্ডেড ভিডিও ক্লাস | যতবার খুশি দেখো\nঅধ্যায়ভিত্তিক পরীক্ষা | সময় ধরে MCQ, সাথে ব্যাখ্যা\nলেকচার শিট | প্রতিটা ক্লাসের সাথে\nপ্রশ্ন করার সুযোগ | শিক্ষক উত্তর দেন\nভুল খাতা | যা ভুল হলো, আবার প্র্যাকটিস\nসার্টিফিকেট | কোর্স শেষ করলে' },
    outcomes: { title: 'কোর্স শেষে তুমি পারবে', items: (c.highlights || []).join('\n') },
    forwhom: { title: 'এই কোর্স কার জন্য', items: (c.forWhom || []).join('\n') || `${lv || 'বোর্ড'} পরীক্ষার্থী`, not: '' },
    video: { title: 'ক্লাস কেমন হয় দেখো', url: c.trailer || '' },
    curriculum: { title: 'অধ্যায় ও লেসন' },
    freeclass: { title: 'কেনার আগে ফ্রিতে ক্লাস দেখো' },
    teacher: { title: 'তোমার শিক্ষক', name: c.teacher || '', bio: c.teacherBio || '', photo: c.teacherPhoto || '', video: '' },
    compare: { title: 'একা পড়া বনাম এই কোর্স', a: 'একা পড়লে', b: 'এই কোর্সে', items: 'পড়ার পরিকল্পনা | নিজে বানাতে হয় | দিন ধরে সাজানো\nপরীক্ষা | নিয়মিত হয় না | প্রতি অধ্যায়ে সময় ধরে\nআটকে গেলে | উত্তর খুঁজে পাওয়া কঠিন | শিক্ষককে প্রশ্ন\nপ্রোগ্রেস | বোঝা যায় না | শতকরা হিসাব' },
    gallery: { title: 'আমাদের ছাত্রদের রেজাল্ট', images: [] },
    reviews: { title: 'ছাত্ররা যা বলছে', items: '' },
    routine: { title: 'ক্লাস রুটিন', items: '', pdf: c.routinePdf || '' },
    price: { title: 'আজই শুরু করো', items: 'সব ভিডিও ক্লাস\nসব পরীক্ষা ও লেকচার শিট\nপ্রশ্ন-উত্তর সুবিধা', cta: 'ভর্তি হও' },
    faq: { title: 'সাধারণ প্রশ্ন', items: (c.faq || []).map((f) => `${f.q} | ${f.a}`).join('\n') || 'কীভাবে ভর্তি হব? | অ্যাকাউন্ট খুলে ওয়ালেটে রিচার্জ করো, তারপর "ভর্তি হও" চাপো।\nফোনে ক্লাস করা যাবে? | হ্যাঁ, যেকোনো স্মার্টফোনের ব্রাউজারে।' },
    lead: { title: 'কিছু জানতে চাও? আমরা ফোন করব' },
    text: { title: '', text: '' },
    banner: { image: '', link: '' },
    cta: { title: 'দেরি না করে শুরু করো', sub: 'আজকের একটা ক্লাসই পার্থক্য গড়ে দেয়।', cta: 'এখনই ভর্তি হও' },
  }[type] || {};
}
export const newBlock = (type, c) => ({ id: uid(), type, d: blankData(type, c) });

export const TEMPLATES = {
  academic: { n: 'একাডেমিক প্রো', for: 'HSC/SSC পূর্ণ কোর্স ও ব্যাচ', color: '#1d4ed8', font: 'hind', blocks: ['hero', 'stats', 'features', 'outcomes', 'curriculum', 'freeclass', 'teacher', 'routine', 'reviews', 'price', 'faq', 'lead'] },
  cinema: { n: 'মাস্টারক্লাস ডার্ক', for: 'ক্র্যাশ কোর্স ও স্পেশাল ব্যাচ', color: '#e8b44c', font: 'hind', blocks: ['hero', 'countdown', 'teacher', 'features', 'video', 'outcomes', 'curriculum', 'reviews', 'price', 'faq', 'cta'] },
  funnel: { n: 'ভর্তি ফানেল', for: 'পরীক্ষা/মডেল টেস্ট ব্যাচ, Facebook অ্যাড', color: '#1e40af', font: 'hind', blocks: ['countdown', 'hero', 'stats', 'compare', 'features', 'cta', 'freeclass', 'gallery', 'teacher', 'reviews', 'price', 'faq', 'lead', 'cta'] },
  minimal: { n: 'মিনিমাল', for: 'সিলেবাস দেখে কেনে এমন ছাত্র ও অভিভাবক', color: '#0f766e', font: 'noto', blocks: ['hero', 'outcomes', 'curriculum', 'freeclass', 'teacher', 'forwhom', 'price', 'faq'] },
};
export function pageFrom(tpl, c, old) {
  const t = TEMPLATES[tpl] || TEMPLATES.academic;
  // what was already written is kept when the design changes
  const have = {};
  for (const b of (old && old.blocks) || []) (have[b.type] = have[b.type] || []).push(b.d);
  return { tpl: TEMPLATES[tpl] ? tpl : 'academic', color: t.color, font: t.font, blocks: t.blocks.map((type) => { const b = newBlock(type, c); if (have[type] && have[type].length) b.d = have[type].shift(); return b; }) };
}

// ---------------- drawing ----------------
const ICONS = ['play', 'exam', 'file', 'chat', 'bookmark', 'medal', 'clock', 'target'];
const btn = (c, text, cls = '') => `<a class="lpx-btn ${cls}" href="#/course/${esc(c.id)}">${esc(text || 'ভর্তি হও')}</a>`;
const priceTag = (c) => { const p = priceNow(c); const old = oldPrice(c); return `<span class="lpx-price"><b>${p ? fmtTk(p) : 'ফ্রি'}</b>${old ? `<s>${fmtTk(old)}</s><em>${toBn(Math.round(((old - p) / old) * 100))}% ছাড়</em>` : ''}</span>`; };
const videoBox = (url, image, title) => {
  const id = ytId(url);
  const pic = id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : image;
  if (url && safeUrl(url)) return `<button type="button" class="lpx-video" data-video="${esc(url)}" data-t="${esc(title || '')}"${pic ? ` style="background-image:url('${esc(pic)}')"` : ''}><span class="lpx-play">${icon('play')}</span></button>`;
  return image ? `<img class="lpx-img" src="${esc(image)}" alt="">` : '';
};
const head = (t) => (t ? `<h2>${esc(t)}</h2>` : '');
const until = (d, c) => d.until || c.saleUntil || 0;

const DRAW = {
  hero: (d, c) => { const media = videoBox(d.video, d.image, c.title); return `<div class="lpx-hero ${media ? '' : 'solo'}"><div class="lpx-hero-t">${d.kicker ? `<span class="lpx-kicker">${esc(d.kicker)}</span>` : ''}<h1>${esc(d.title || c.title)}</h1>${d.sub ? `<p class="lpx-sub">${esc(d.sub)}</p>` : ''}<div class="lpx-buy">${priceTag(c)}${btn(c, d.cta, 'big')}</div>${d.note ? `<small>${esc(d.note)}</small>` : ''}</div>${media ? `<div class="lpx-hero-m">${media}</div>` : ''}</div>`; },
  stats: (d, c) => {
    const secs = outlineOf(c); const all = flat(secs);
    const auto = [[toBn(secs.length), 'অধ্যায়'], [toBn(all.length || c.lessonsCount || 0), 'লেসন'], [toBn(all.filter((l) => l.hasQuiz).length), 'পরীক্ষা'], [toBn(all.filter((l) => l.hasPdf).length), 'লেকচার শিট']].filter(([n]) => n !== '০');
    const items = rows(d.items).length ? rows(d.items) : auto;
    return items.length ? `<div class="lpx-stats">${items.map(([n, k]) => `<div><b>${esc(n)}</b><span>${esc(k || '')}</span></div>`).join('')}</div>` : '';
  },
  countdown: (d, c) => (until(d, c) > Date.now() ? `<div class="lpx-count"><span>${esc(d.title || 'অফার শেষ হতে বাকি')}</span><b data-until="${until(d, c)}"></b></div>` : ''),
  features: (d) => `${head(d.title)}<div class="lpx-grid">${rows(d.items).map(([t, x], i) => `<div class="lpx-card"><i>${icon(ICONS[i % ICONS.length])}</i><b>${esc(t)}</b>${x ? `<p>${esc(x)}</p>` : ''}</div>`).join('')}</div>`,
  outcomes: (d) => (list(d.items).length ? `${head(d.title)}<ul class="lpx-check two">${list(d.items).map((x) => `<li>${ic('check')}<span>${esc(x)}</span></li>`).join('')}</ul>` : ''),
  forwhom: (d) => `${head(d.title)}<div class="lpx-two"><ul class="lpx-check">${list(d.items).map((x) => `<li>${ic('check')}<span>${esc(x)}</span></li>`).join('')}</ul>${list(d.not).length ? `<ul class="lpx-check no">${list(d.not).map((x) => `<li>${ic('close')}<span>${esc(x)}</span></li>`).join('')}</ul>` : ''}</div>`,
  video: (d) => (safeUrl(d.url) ? `${head(d.title)}${videoBox(d.url, '', d.title)}` : ''),
  curriculum: (d, c) => { const secs = outlineOf(c); return secs.length ? `${head(d.title)}<p class="lpx-muted">${toBn(secs.length)}টি অধ্যায় · ${toBn(flat(secs).length)}টি লেসন</p>${secs.map((s, i) => `<details class="lpx-acc" ${i === 0 ? 'open' : ''}><summary><span>${esc(s.t || 'লেসন')}</span><small>${toBn(s.lessons.length)}টি</small></summary><ul>${s.lessons.map((l) => `<li>${l.free && l.video ? `<button type="button" class="lpx-free" data-video="${esc(l.video)}" data-t="${esc(l.title)}">${ic('play')}<span>${esc(l.title)}</span><em>ফ্রি</em></button>` : `${ic(l.hasQuiz ? 'exam' : 'lock')}<span>${esc(l.title)}</span>`}</li>`).join('')}</ul></details>`).join('')}` : ''; },
  freeclass: (d, c) => { const f = flat(outlineOf(c)).filter((l) => l.free && l.video).slice(0, 6); return f.length ? `${head(d.title)}<div class="lpx-grid vids">${f.map((l) => `<figure>${videoBox(l.video, '', l.title)}<figcaption>${esc(l.title)}</figcaption></figure>`).join('')}</div>` : ''; },
  teacher: (d) => (d.name ? `${head(d.title)}<div class="lpx-teacher">${d.photo ? `<img src="${esc(d.photo)}" alt="${esc(d.name)}">` : `<span class="lpx-ava">${esc(d.name.trim().slice(0, 1))}</span>`}<div><h3>${esc(d.name)}</h3><p>${esc(d.bio || '')}</p></div></div>${safeUrl(d.video) ? videoBox(d.video, '', d.name) : ''}` : ''),
  compare: (d) => `${head(d.title)}<div class="lpx-table"><table><tr><th></th><th>${esc(d.a)}</th><th class="us">${esc(d.b)}</th></tr>${rows(d.items).map(([k, a, b]) => `<tr><td>${esc(k)}</td><td>${esc(a || '')}</td><td class="us">${esc(b || '')}</td></tr>`).join('')}</table></div>`,
  gallery: (d) => ((d.images || []).length ? `${head(d.title)}<div class="lpx-gal">${d.images.map((x) => `<img src="${esc(x)}" alt="" loading="lazy">`).join('')}</div>` : ''),
  reviews: (d, c, x) => {
    const all = [...(x.reviews || []).filter((r) => !r.hidden && r.stars >= 4).map((r) => [r.name, r.text, r.stars]), ...rows(d.items).map(([n, t]) => [n, t, 0])].filter((r) => r[1]).slice(0, 9);
    return all.length ? `${head(d.title)}<div class="lpx-grid">${all.map(([n, t, s]) => `<blockquote>${s ? `<div class="lpx-stars">${'★'.repeat(s)}</div>` : ''}<p>${esc(t)}</p><cite>${esc(n)}</cite></blockquote>`).join('')}</div>` : '';
  },
  routine: (d) => (rows(d.items).length || safeUrl(d.pdf) ? `${head(d.title)}${rows(d.items).length ? `<div class="lpx-table"><table><tr><th>দিন</th><th>সময়</th><th>বিষয়</th></tr>${rows(d.items).map(([a, b, t]) => `<tr><td>${esc(a)}</td><td>${esc(b || '')}</td><td>${esc(t || '')}</td></tr>`).join('')}</table></div>` : ''}${safeUrl(d.pdf) ? `<a class="lpx-btn line" href="${esc(d.pdf)}" target="_blank" rel="noopener">রুটিন PDF</a>` : ''}` : ''),
  price: (d, c) => `${head(d.title)}<div class="lpx-pricecard"><p>${esc(c.title)}</p>${priceTag(c)}<ul class="lpx-check">${list(d.items).map((x) => `<li>${ic('check')}<span>${esc(x)}</span></li>`).join('')}</ul>${btn(c, d.cta, 'big block')}</div>`,
  faq: (d) => (rows(d.items).length ? `${head(d.title)}${rows(d.items).map(([q, ...a]) => `<details class="lpx-acc"><summary><span>${esc(q)}</span></summary><p>${esc(a.join(' | '))}</p></details>`).join('')}` : ''),
  lead: (d) => `${head(d.title)}<div class="lpx-lead" data-lead></div>`,
  text: (d) => (d.title || d.text ? `${head(d.title)}<p class="lpx-pre">${esc(d.text)}</p>` : ''),
  banner: (d) => (d.image ? (safeUrl(d.link) ? `<a href="${esc(d.link)}" target="_blank" rel="noopener"><img class="lpx-img" src="${esc(d.image)}" alt=""></a>` : `<img class="lpx-img" src="${esc(d.image)}" alt="">`) : ''),
  cta: (d, c) => `<div class="lpx-cta">${head(d.title)}${d.sub ? `<p>${esc(d.sub)}</p>` : ''}${priceTag(c)}${btn(c, d.cta, 'big')}</div>`,
};

// how one section looks: background, spacing, text side, which screens show it
export const STYLE_FIELDS = [['bg', 'পটভূমি', [['', 'ডিজাইনের মতো'], ['white', 'সাদা/মূল'], ['soft', 'হালকা'], ['dark', 'গাঢ়'], ['color', 'প্রধান রং']]], ['pad', 'উপরে-নিচে ফাঁকা', [['', 'মাঝারি'], ['s', 'কম'], ['l', 'বেশি']]], ['al', 'লেখার দিক', [['', 'ডিজাইনের মতো'], ['left', 'বামে'], ['center', 'মাঝে'], ['right', 'ডানে']]], ['show', 'কোথায় দেখাবে', [['', 'ফোন ও কম্পিউটার'], ['phone', 'শুধু ফোনে'], ['desk', 'শুধু কম্পিউটারে']]]];
export const styleCls = (b) => STYLE_FIELDS.map(([k, , o]) => { const v = (b.s || {})[k]; return v && o.some(([x]) => x === v) ? `${k}-${v}` : ''; }).join(' ');
export function pageHtml(page, c, extra = {}) {
  const t = TEMPLATES[page.tpl] ? page.tpl : 'academic';
  const color = /^#[0-9a-f]{6}$/i.test(page.color) ? page.color : TEMPLATES[t].color;
  const body = (page.blocks || []).map((b) => {
    if (!DRAW[b.type] || (b.hide && !extra.edit)) return '';
    const inner = DRAW[b.type](b.d || {}, c, extra);
    if (!inner && !extra.edit) return '';
    return `<section class="lpx-s s-${b.type} ${styleCls(b)} ${b.hide ? 'lpx-hidden' : ''}" data-bid="${esc(b.id)}"><div class="lpx-w">${inner || `<div class="lpx-empty">${esc(BLOCKS[b.type].n)} — এখনো কিছু নেই, বাম পাশ থেকে লিখুন</div>`}</div></section>`;
  }).join('');
  const hero = (page.blocks || []).find((b) => b.type === 'hero');
  return `<div class="lpx tpl-${t}" style="--lp:${color};font-family:${(FONTS[page.font] || FONTS.noto)[1].replace(/"/g, "'")}">${body}
    <div class="lpx-bar"><div class="lpx-w"><div><small>${esc(c.title)}</small>${priceTag(c)}</div>${btn(c, hero && hero.d.cta)}</div></div></div>`;
}

export function loadFont() {
  if (document.getElementById('lpFont')) return;
  const l = document.createElement('link'); l.id = 'lpFont'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;500;600;700;800&display=swap';
  document.head.appendChild(l);
}
// videos load only when tapped (fast on a slow phone); the countdown ticks
export function bindPage(el) {
  el.querySelectorAll('[data-video]').forEach((b) => b.onclick = (e) => {
    e.stopPropagation();
    const id = ytId(b.dataset.video);
    if (b.classList.contains('lpx-video') && id) { b.outerHTML = `<div class="lpx-video on"><iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`; return; }
    openVideo(b.dataset.video, b.dataset.t || 'ভিডিও');
  });
  const tick = () => {
    const els = el.querySelectorAll('[data-until]');
    if (!els.length || !document.body.contains(els[0])) return;
    els.forEach((x) => { const s = Math.max(0, Math.round((+x.dataset.until - Date.now()) / 1000)); const p = [[Math.floor(s / 86400), 'দিন'], [Math.floor(s / 3600) % 24, 'ঘণ্টা'], [Math.floor(s / 60) % 60, 'মিনিট'], [s % 60, 'সেকেন্ড']]; x.innerHTML = p.map(([n, k]) => `<span><i>${toBn(String(n).padStart(2, '0'))}</i>${k}</span>`).join(''); });
    setTimeout(tick, 1000);
  };
  tick();
}
