// The book's landing page as a list of blocks (built by dragging in the admin's builder, drawn here
// both for the real page #/lp/{id} and for the builder's preview).
// landings/{id}.page = { tpl, color, font, blocks: [{ id, type, hide, s: {bg,pad,al,show}, d: {} }] }
import { esc, toBn, ic, icon } from './ui.js';
import { FONTS, rows, ytId, styleCls } from './lp-course.js';

export { FONTS };
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const uid = () => 'b' + Math.random().toString(36).slice(2, 8);
const list = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
const phoneOf = (s) => String(s || '').replace(/\D/g, '').replace(/^88/, '');
const BUTTON_TO = [['order', 'অর্ডার ফর্মে নিয়ে যাবে'], ['link', 'একটা লিংকে যাবে'], ['wa', 'WhatsApp খুলবে'], ['call', 'ফোন করবে']];

export const GROUPS = { main: 'মূল অংশ', book: 'বই সম্পর্কে', trust: 'বিশ্বাস ও প্রমাণ', sell: 'বিক্রি বাড়াতে', basic: 'লেখা, ছবি ও ভিডিও' };

// field types: t (one line), a (several lines), url, img, imgs, date, sel
export const BLOCKS = {
  hero: { g: 'main', i: 'image', n: 'উপরের অংশ (হিরো)', f: [['kicker', 'উপরের ছোট লেখা', 't'], ['title', 'বড় শিরোনাম (খালি = বইয়ের নাম)', 'a'], ['sub', 'নিচের লাইন', 'a'], ['cta', 'বোতামের লেখা', 't'], ['layout', 'বইয়ের ছবি কোথায়', 'sel', [['left', 'বামে'], ['right', 'ডানে'], ['top', 'মাঝখানে, উপরে']]], ['image', 'অন্য ছবি (না দিলে বইয়ের কভার)', 'img']] },
  order: { g: 'main', i: 'cart', n: 'অর্ডার ফর্ম', f: [], tip: 'নাম, নম্বর, জেলা, ঠিকানা আর মোট দাম — ফর্মটা নিজে থেকে বসে। এটা সরানো যায়, মোছা যায় না।' },
  price: { g: 'main', i: 'card', n: 'দামের বাক্স', f: [['title', 'শিরোনাম', 't'], ['items', 'দামের সাথে যা পাবে — প্রতি লাইনে একটা', 'a'], ['cta', 'বোতামের লেখা', 't']], tip: 'দাম বইয়ের তথ্য থেকে আসে।' },
  products: { g: 'main', i: 'book', n: 'প্যাকেজ বেছে নাও', f: [['title', 'শিরোনাম', 't'], ['popular', '"জনপ্রিয়" লেখা থাকবে কোনটায়', 'sel', [['', 'কোনোটায় না'], ['1', '১ম'], ['2', '২য়'], ['3', '৩য়'], ['4', '৪র্থ']]]], tip: 'মূল বই আর "সাথে অফার" বইগুলো দেখায় (সেটিং থেকে বাছুন)। ক্রেতা যেটা বাছবে, সেটা ফর্মে বসবে।' },
  stack: { g: 'main', i: 'gift', n: 'অফারে যা যা পাচ্ছ', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে: নাম | আলাদা কিনলে দাম (সংখ্যা; ফ্রি হলে ০)', 'a'], ['cta', 'বোতামের লেখা', 't']], tip: 'আসল দামই লিখুন। মোট নিজে যোগ হয়, পাশে আপনার অফার মূল্য দেখায়।' },

  features: { g: 'book', i: 'sparkle', n: 'বইয়ে যা পাবে', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে: নাম | এক লাইনের বর্ণনা', 'a']] },
  stats: { g: 'book', i: 'chart', n: 'সংখ্যায় বই', f: [['items', 'প্রতি লাইনে: সংখ্যা | কী (যেমন: ১২০০+ | MCQ)', 'a']] },
  toc: { g: 'book', i: 'list', n: 'সূচিপত্র', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে একটা অধ্যায়', 'a']] },
  look: { g: 'book', i: 'eye', n: 'ভেতরের পৃষ্ঠা', f: [['title', 'শিরোনাম', 't'], ['sub', 'নিচের লাইন', 't']], tip: 'বইয়ের "ভেতরে পড়ে দেখো" পৃষ্ঠাগুলো আসে (বই ও ম্যাটেরিয়াল থেকে যোগ করুন)।' },
  forwhom: { g: 'book', i: 'user', n: 'কার জন্য', f: [['title', 'শিরোনাম', 't'], ['items', 'যাদের জন্য — প্রতি লাইনে একটা', 'a'], ['not', 'যাদের জন্য নয় (ঐচ্ছিক)', 'a']] },
  compare: { g: 'book', i: 'list', n: 'তুলনা', f: [['title', 'শিরোনাম', 't'], ['a', 'বাম কলামের নাম', 't'], ['b', 'ডান কলামের নাম', 't'], ['items', 'প্রতি লাইনে: বিষয় | বাম | ডান', 'a']] },
  author: { g: 'book', i: 'user', n: 'লেখক', f: [['title', 'শিরোনাম', 't'], ['name', 'নাম', 't'], ['bio', 'পরিচয়', 'a'], ['photo', 'ছবি', 'img']] },

  reviews: { g: 'trust', i: 'chat', n: 'পাঠকের রিভিউ', f: [['title', 'শিরোনাম', 't'], ['items', 'নিজে যোগ করতে — প্রতি লাইনে: নাম | কথা', 'a']], tip: 'বইয়ের আসল রিভিউ নিজে থেকে আসে। হাতে লিখলে শুধু আসল পাঠকের আসল কথা দিন।' },
  vreviews: { g: 'trust', i: 'play', n: 'ভিডিও রিভিউ', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে একটা YouTube লিংক (সর্বোচ্চ ৬টা)', 'a']], tip: 'শুধু আসল পাঠকের ভিডিও, অনুমতি নিয়ে।' },
  press: { g: 'trust', i: 'megaphone', n: 'গণমাধ্যম ও স্বীকৃতি', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে: নাম | খবরের লিংক', 'a'], ['images', 'লোগো বা পেপার কাটিং', 'imgs']], tip: 'যা সত্যিই প্রকাশিত হয়েছে, শুধু সেটা।' },
  guarantee: { g: 'trust', i: 'check', n: 'গ্যারান্টি / রিটার্ন', f: [['title', 'শিরোনাম', 't'], ['text', 'শর্তসহ লিখুন', 'a']], tip: 'যে সুবিধা সত্যিই দেবেন, শুধু সেটা লিখুন।' },
  shots: { g: 'trust', i: 'image', n: 'রিভিউয়ের স্ক্রিনশট', f: [['title', 'শিরোনাম', 't'], ['images', 'ছবি (সর্বোচ্চ ৮টা)', 'imgs']], tip: 'শুধু আসল ছবি, অনুমতি নিয়ে।' },
  stories: { g: 'trust', i: 'medal', n: 'সাফল্যের গল্প', f: [], tip: 'অ্যাডমিনের "সাফল্যের গল্প" থেকে আসে।' },
  trust: { g: 'trust', i: 'check', n: 'ভরসার ব্যাজ', f: [['items', 'প্রতি লাইনে: নাম | ছোট বর্ণনা', 'a']], tip: 'যে সুবিধা সত্যিই দেন, শুধু সেটা লিখুন।' },
  steps: { g: 'trust', i: 'target', n: 'যেভাবে হাতে পাবে', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে: ধাপ | বর্ণনা', 'a']] },
  faq: { g: 'trust', i: 'bulb', n: 'সাধারণ প্রশ্ন', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রতি লাইনে: প্রশ্ন | উত্তর', 'a']] },

  notice: { g: 'sell', i: 'pin', n: 'অফারের ফিতা', f: [['text', 'লেখা', 't']] },
  countdown: { g: 'sell', i: 'clock', n: 'কাউন্টডাউন', f: [['title', 'লেখা', 't'], ['until', 'অফার শেষ (খালি = সেটিংয়ের সময়)', 'date']], tip: 'আসল শেষ সময় দিন। সময় পার হলে নিজে থেকে লুকিয়ে যায়।' },
  stock: { g: 'sell', i: 'alert', n: 'কম স্টকের সতর্কতা', f: [], tip: 'বইয়ের আসল স্টক কম থাকলেই শুধু দেখায়।' },
  gift: { g: 'sell', i: 'gift', n: 'ফ্রি সাবস্ক্রিপশনের লেখা', f: [] },
  cta: { g: 'sell', i: 'send', n: 'অর্ডারের আহ্বান', f: [['title', 'শিরোনাম', 't'], ['sub', 'নিচের লাইন', 't'], ['cta', 'বোতামের লেখা', 't']] },
  contact: { g: 'sell', i: 'chat', n: 'যোগাযোগ (WhatsApp/ফোন)', f: [['title', 'শিরোনাম', 't'], ['wa', 'WhatsApp নম্বর', 't'], ['phone', 'ফোন নম্বর', 't']] },

  heading: { g: 'basic', i: 'edit', n: 'শিরোনাম', f: [['title', 'শিরোনাম', 't'], ['sub', 'নিচের লাইন', 't']] },
  text: { g: 'basic', i: 'file', n: 'লেখা', f: [['title', 'শিরোনাম', 't'], ['text', 'লেখা', 'a']] },
  image: { g: 'basic', i: 'image', n: 'ছবি / ব্যানার', f: [['image', 'ছবি', 'img'], ['caption', 'ছবির নিচের লেখা', 't'], ['size', 'মাপ', 'sel', [['full', 'পুরো চওড়া'], ['mid', 'মাঝারি'], ['small', 'ছোট']]], ['link', 'চাপলে যাবে (ঐচ্ছিক লিংক)', 'url']] },
  imgtext: { g: 'basic', i: 'image', n: 'ছবি + লেখা', f: [['image', 'ছবি', 'img'], ['title', 'শিরোনাম', 't'], ['text', 'লেখা', 'a'], ['side', 'ছবি কোন পাশে', 'sel', [['left', 'বামে'], ['right', 'ডানে']]], ['cta', 'বোতাম (খালি = নেই)', 't']] },
  slider: { g: 'basic', i: 'image', n: 'ছবির স্লাইডার', f: [['title', 'শিরোনাম', 't'], ['images', 'ছবি (সর্বোচ্চ ৮টা)', 'imgs']], tip: 'আঙুল দিয়ে সরানো যায়, নিচে ছোট ছবি থাকে।' },
  gallery: { g: 'basic', i: 'image', n: 'ছবির গ্যালারি', f: [['title', 'শিরোনাম', 't'], ['images', 'ছবি (সর্বোচ্চ ৮টা)', 'imgs']] },
  video: { g: 'basic', i: 'play', n: 'ভিডিও', f: [['title', 'শিরোনাম', 't'], ['url', 'YouTube লিংক', 'url']] },
  button: { g: 'basic', i: 'target', n: 'বোতাম', f: [['text', 'বোতামের লেখা', 't'], ['to', 'চাপলে কী হবে', 'sel', BUTTON_TO], ['link', 'লিংক বা নম্বর (অর্ডার হলে লাগবে না)', 't']] },
  columns: { g: 'basic', i: 'layers', n: 'পাশাপাশি কলাম', f: [['n', 'কয়টা কলাম', 'sel', [['2', '২টা'], ['3', '৩টা']]], ['h1', 'কলাম ১ — শিরোনাম', 't'], ['t1', 'কলাম ১ — লেখা', 'a'], ['img1', 'কলাম ১ — ছবি', 'img'], ['h2', 'কলাম ২ — শিরোনাম', 't'], ['t2', 'কলাম ২ — লেখা', 'a'], ['img2', 'কলাম ২ — ছবি', 'img'], ['h3', 'কলাম ৩ — শিরোনাম', 't'], ['t3', 'কলাম ৩ — লেখা', 'a'], ['img3', 'কলাম ৩ — ছবি', 'img']] },
  table: { g: 'basic', i: 'list', n: 'টেবিল', f: [['title', 'শিরোনাম', 't'], ['items', 'প্রথম লাইন কলামের নাম; ঘরগুলো | দিয়ে আলাদা', 'a']] },
  quote: { g: 'basic', i: 'chat', n: 'উক্তি', f: [['text', 'কথা', 'a'], ['by', 'কার কথা', 't']] },
  divider: { g: 'basic', i: 'minus', n: 'দাগ', f: [] },
  spacer: { g: 'basic', i: 'layers', n: 'ফাঁকা জায়গা', f: [['size', 'উচ্চতা', 'sel', [['s', 'ছোট'], ['m', 'মাঝারি'], ['l', 'বড়']]]] },
};
export const LOCKED = ['order'];                 // can move, cannot be removed
export const SINGLE = ['hero', 'order', 'look', 'stories']; // only one of each on a page

// what a new block starts with; only real facts are filled in by themselves
export function blankData(type, c) {
  const p = c.main || {}; const lp = c.lp || {}; const fee = Number((c.settings || {}).deliveryFee ?? 60);
  return {
    hero: { kicker: [(p.level || '').toUpperCase(), p.subject].filter(Boolean).join(' · '), title: lp.headline || '', sub: lp.sub || '', cta: 'এখনই অর্ডার করো', layout: 'left', image: lp.image || '' },
    order: {},
    price: { title: 'আজই অর্ডার করো', items: 'ক্যাশ অন ডেলিভারি\nসারাদেশে হোম ডেলিভারি', cta: 'অর্ডার করো' },
    products: { title: 'কোনটা নেবে?', popular: '' },
    stack: { title: 'অফারে যা যা পাচ্ছ', items: p.title ? `${p.title} | ${p.mrp || p.price || 0}` : '', cta: 'এই অফারটা নাও' },
    vreviews: { title: 'পাঠকেরা যা বলছে', items: '' },
    press: { title: 'গণমাধ্যমে আমরা', items: '', images: [] },
    guarantee: { title: 'আমাদের প্রতিশ্রুতি', text: '' },
    slider: { title: '', images: [p.cover || p.image].filter(Boolean) },
    features: { title: 'এই বইয়ে যা পাবে', items: (lp.bullets && lp.bullets.length ? lp.bullets : p.highlights || []).join('\n') },
    stats: { items: lp.nums || (p.pages ? `${toBn(p.pages)} | পৃষ্ঠা` : '') },
    toc: { title: 'কোন কোন অধ্যায় আছে', items: lp.toc || '' },
    look: { title: 'কেনার আগে পড়ে দেখো', sub: 'ছাপা আর ব্যাখ্যা নিজেই দেখে নাও' },
    forwhom: { title: 'এই বই কার কাজে লাগবে', items: lp.who || '', not: '' },
    compare: { title: 'সাধারণ বই আর এই বই', a: 'সাধারণ বই', b: 'এই বই', items: lp.compare || '' },
    author: { title: 'লেখক', name: p.author || '', bio: lp.authorBio || '', photo: lp.authorPhoto || '' },
    reviews: { title: 'যারা বইটি নিয়েছে', items: '' },
    shots: { title: 'পাঠকদের পাঠানো বার্তা', images: [] },
    stories: {},
    trust: { items: 'ক্যাশ অন ডেলিভারি | বই হাতে পেয়ে টাকা\nহোম ডেলিভারি | সারাদেশে\nফোনে নিশ্চিত | পাঠানোর আগে কল' },
    steps: { title: 'অর্ডার থেকে হাতে পাওয়া', items: 'অর্ডার করো | নাম, নম্বর আর ঠিকানা দাও\nফোনে নিশ্চিত | আমাদের প্রতিনিধি কল করবেন\nকুরিয়ারে পাঠানো | ট্র্যাকিং নম্বরসহ\nহাতে পেয়ে টাকা | অগ্রিম কিছু লাগবে না' },
    faq: { title: 'সাধারণ প্রশ্ন', items: (lp.faqs && lp.faqs.length ? lp.faqs.map((f) => `${f.q} | ${f.a}`) : ['টাকা কখন দিতে হবে? | বই হাতে পাওয়ার পর ডেলিভারিম্যানকে দেবেন।', `ডেলিভারি চার্জ কত? | ${(c.settings || {}).feeIn > 0 ? `ঢাকার ভেতরে ${fmtTk(c.settings.feeIn)}, বাইরে ${fmtTk(fee)}` : `সারাদেশে ${fmtTk(fee)}`}।`]).join('\n') },
    notice: { text: lp.offer || 'বিশেষ অফার চলছে' },
    countdown: { title: 'অফার শেষ হতে বাকি', until: 0 },
    stock: {},
    gift: {},
    cta: { title: 'আজই তোমার কপিটা নিয়ে নাও', sub: 'অগ্রিম টাকা লাগবে না।', cta: 'অর্ডার করো' },
    contact: { title: 'কিছু জানার আছে?', wa: (c.settings || {}).waNumber || '', phone: '' },
    heading: { title: 'নতুন শিরোনাম', sub: '' },
    text: { title: 'বইটি সম্পর্কে', text: lp.body || p.desc || '' },
    image: { image: '', caption: '', size: 'full', link: '' },
    imgtext: { image: '', title: '', text: '', side: 'left', cta: '' },
    gallery: { title: '', images: [] },
    video: { title: 'ভিডিওতে দেখো', url: lp.video || p.video || '' },
    button: { text: 'অর্ডার করো', to: 'order', link: '' },
    columns: { n: '3', h1: '', t1: '', img1: '', h2: '', t2: '', img2: '', h3: '', t3: '', img3: '' },
    table: { title: '', items: '' },
    quote: { text: '', by: '' },
    divider: {},
    spacer: { size: 'm' },
  }[type] || {};
}
export const newBlock = (type, c) => ({ id: uid(), type, s: {}, d: blankData(type, c) });

export const TEMPLATES = {
  academic: { n: 'সম্পূর্ণ বিক্রয় পেজ', for: 'সব তথ্যসহ বড় পেজ', color: '#1d4ed8', font: 'hind', blocks: ['notice', 'hero', 'stats', 'features', 'look', 'toc', 'forwhom', 'compare', 'author', 'reviews', 'steps', 'order', 'faq', 'cta'] },
  cinema: { n: 'ডার্ক প্রিমিয়াম', for: 'নতুন বই বা বিশেষ সংস্করণ', color: '#e8b44c', font: 'hind', blocks: ['hero', 'countdown', 'video', 'features', 'look', 'author', 'reviews', 'price', 'order', 'faq'] },
  funnel: { n: 'Facebook বিজ্ঞাপন', for: 'ফোনে দ্রুত অর্ডার', color: '#1e40af', font: 'hind', blocks: ['countdown', 'hero', 'trust', 'features', 'cta', 'look', 'reviews', 'gift', 'order', 'faq', 'contact'] },
  minimal: { n: 'ছোট ও পরিষ্কার', for: 'অল্প কথায় সোজা অর্ডার', color: '#0f766e', font: 'noto', blocks: ['hero', 'features', 'look', 'order', 'faq'] },
  long: { n: 'লম্বা সেলস পেজ', for: 'ছবি, ভিডিও রিভিউ আর অফারের হিসাবসহ', css: 'funnel', color: '#146c43', font: 'hind', top: true, blocks: ['notice', 'hero', 'trust', 'slider', 'features', 'forwhom', 'stats', 'vreviews', 'reviews', 'stack', 'products', 'guarantee', 'order', 'faq', 'contact'] },
  simple: { n: 'মাঝখানে শিরোনাম', for: 'একটা বইয়ের সোজাসাপটা পেজ', css: 'minimal', color: '#c2410c', font: 'hind', top: true, blocks: ['hero', 'price', 'stats', 'features', 'order'] },
};
export function pageFrom(tpl, c, old) {
  const t = TEMPLATES[tpl] || TEMPLATES.academic;
  const have = {};
  for (const b of (old && old.blocks) || []) (have[b.type] = have[b.type] || []).push(b);
  const blocks = t.blocks.map((type) => {
    if (have[type] && have[type].length) return have[type].shift();
    const b = newBlock(type, c);
    if (type === 'hero' && t.top) b.d.layout = 'top';
    return b;
  });
  return { tpl: TEMPLATES[tpl] ? tpl : 'academic', color: t.color, font: t.font, blocks };
}

// ---------------- drawing ----------------
const head = (t, sub) => (t ? `<h2>${esc(t)}</h2>${sub ? `<p class="lpx-muted">${esc(sub)}</p>` : ''}` : '');
const offOf = (p) => (p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0);
const priceTag = (p) => `<span class="lpx-price"><b>${fmtTk(p.price)}</b>${offOf(p) ? `<s>${fmtTk(p.mrp)}</s><em>${toBn(offOf(p))}% ছাড়</em>` : ''}</span>`;
const buy = (x, text, cls = 'big') => (x.out ? '<p class="lpg-out">স্টক শেষ — শিগগিরই আবার আসছে।</p>' : `<button type="button" class="lpx-btn lpg-cta ${cls}" data-go>${ic('cart')} ${esc(text || 'অর্ডার করো')}</button>`);
const img = (src, cls = 'lpx-img', alt = '') => (src ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : '');
const linkOf = (to, v) => {
  if (to === 'link') return safeUrl(v);
  const n = phoneOf(v);
  if (!/^01\d{9}$/.test(n)) return '';
  return to === 'wa' ? `https://wa.me/88${n}` : `tel:+88${n}`;
};
const star = (n) => `<span class="bp-stars">${'★'.repeat(Math.round(n))}<i>${'★'.repeat(5 - Math.round(n))}</i></span>`;
const videoBox = (url, title) => (safeUrl(url) ? `<button type="button" class="lpx-video" data-video="${esc(url)}" data-t="${esc(title || '')}"${ytId(url) ? ` style="background-image:url('https://img.youtube.com/vi/${ytId(url)}/hqdefault.jpg')"` : ''}><span class="lpx-play"></span></button>` : '');
const until = (d, x) => d.until || x.lp.deadline || 0;

const DRAW = {
  hero: (d, x) => {
    const p = x.main; const rated = x.reviews.filter((r) => r.stars); const avg = rated.length ? rated.reduce((a, r) => a + r.stars, 0) / rated.length : 0;
    const art = `<div class="bp-art" id="lpStage">${p.previewCount ? '<button type="button" class="peek-tag" data-read>একটু পড়ে দেখুন <span>⤵</span></button>' : ''}${d.image ? x.art(d.image) : x.art()}<div class="lpg-floor"></div>${offOf(p) ? `<span class="bp-off"><b>${toBn(offOf(p))}%</b>ছাড়</span>` : ''}</div>`;
    return `<div class="bpb-hero ${d.layout || 'left'}">${art}<div class="bpb-copy lpg-copy">${d.kicker ? `<span class="lpx-kicker">${esc(d.kicker)}</span>` : ''}<h1>${esc(d.title || p.title)}</h1>${d.sub ? `<p class="lpx-sub">${esc(d.sub)}</p>` : ''}${rated.length ? `<p class="bp-rate">${star(avg)} <b>${toBn(avg.toFixed(1))}</b> · ${toBn(rated.length)} জন পাঠকের রিভিউ</p>` : ''}${p.author ? `<p class="bp-by">লেখক: <b>${esc(p.author)}</b></p>` : ''}<div class="lpx-buy">${priceTag(p)}${buy(x, d.cta)}</div><ul class="bp-trust"><li>${ic('check')} ক্যাশ অন ডেলিভারি</li><li>${ic('check')} সারাদেশে হোম ডেলিভারি</li></ul></div></div>`;
  },
  order: (d, x) => (x.out ? '<p class="lpg-out">স্টক শেষ — শিগগিরই আবার আসছে।</p>' : x.orderHtml),
  price: (d, x) => `${head(d.title)}<div class="lpx-pricecard"><p>${esc(x.main.title)}</p>${priceTag(x.main)}${offOf(x.main) ? `<p class="bpb-saved">তুমি বাঁচাচ্ছ ${fmtTk(x.main.mrp - x.main.price)}</p>` : ''}<ul class="lpx-check">${list(d.items).map((t) => `<li>${ic('check')}<span>${esc(t)}</span></li>`).join('')}</ul>${buy(x, d.cta, 'big block')}</div>`,
  products: (d, x) => `${head(d.title)}<div class="lpx-grid bpb-prods">${x.prods.map((p, i) => `<div class="lpx-card ${String(i + 1) === d.popular ? 'hot' : ''}">${String(i + 1) === d.popular ? '<span class="bpb-hot">জনপ্রিয়</span>' : ''}${img(p.cover || p.image, 'bpb-cover', p.title) || `<span class="bpb-cover bpb-nocover">${icon('book')}</span>`}<b>${esc(p.title)}</b>${priceTag(p)}${p.stock === 0 ? '<p class="lpg-out">স্টক শেষ</p>' : `<button type="button" class="lpx-btn block" ${i ? `data-pick="${esc(p.id)}"` : 'data-go'}>${i ? 'এটা নেব' : 'অর্ডার করো'}</button>`}</div>`).join('')}</div>`,
  stack: (d, x) => {
    const l = rows(d.items).map(([n, v]) => [n, Math.max(0, Math.round(+String(v || '').replace(/[০-৯]/g, (c) => '০১২৩৪৫৬৭৮৯'.indexOf(c)).replace(/[^\d.]/g, '') || 0))]);
    const total = l.reduce((a, [, v]) => a + v, 0);
    return l.length ? `${head(d.title)}<div class="bpb-stack"><ul>${l.map(([n, v]) => `<li>${ic('check')}<span>${esc(n)}</span><b>${v ? fmtTk(v) : 'ফ্রি'}</b></li>`).join('')}</ul>${total > x.main.price ? `<p class="bpb-total">আলাদা কিনলে <s>${fmtTk(total)}</s></p>` : ''}<p class="bpb-offer">অফার মূল্য <b>${fmtTk(x.main.price)}</b></p>${total > x.main.price ? `<p class="bpb-saved">তুমি বাঁচাচ্ছ ${fmtTk(total - x.main.price)}</p>` : ''}${buy(x, d.cta, 'big block')}</div>` : '';
  },
  vreviews: (d) => { const l = list(d.items).filter((u) => safeUrl(u)).slice(0, 6); return l.length ? `${head(d.title)}<div class="bpb-vids">${l.map((u) => videoBox(u, d.title)).join('')}</div>` : ''; },
  press: (d) => { const l = rows(d.items); const pics = d.images || []; return l.length || pics.length ? `${head(d.title)}${pics.length ? `<div class="bpb-logos">${pics.map((u) => img(u, '')).join('')}</div>` : ''}${l.length ? `<div class="bpb-center">${l.map(([n, u]) => (safeUrl(u) ? `<a class="lpx-btn line" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>` : `<span class="bpb-chip">${esc(n)}</span>`)).join('')}</div>` : ''}` : ''; },
  guarantee: (d) => (d.text ? `<div class="bpb-guard">${ic('lock')}<div><h3>${esc(d.title)}</h3><p class="lpx-pre">${esc(d.text)}</p></div></div>` : ''),
  slider: (d) => { const l = d.images || []; return l.length ? `${head(d.title)}<div class="bpb-slider"><div class="bpb-track">${l.map((u) => img(u, '')).join('')}</div>${l.length > 1 ? `<div class="bpb-dots">${l.map((u, i) => `<button type="button" data-slide="${i}" class="${i ? '' : 'on'}">${img(u, '')}</button>`).join('')}</div>` : ''}</div>` : ''; },
  features: (d) => (list(d.items).length ? `${head(d.title)}<div class="bp-feats">${rows(d.items).map(([t, ...r]) => `<div class="bp-feat"><i>${ic('check')}</i><div><b>${esc(t)}</b>${r.length ? `<p>${esc(r.join(' | '))}</p>` : ''}</div></div>`).join('')}</div>` : ''),
  stats: (d) => (rows(d.items).length ? `<div class="lpx-stats">${rows(d.items).map(([n, k]) => `<div><b>${esc(n)}</b><span>${esc(k || '')}</span></div>`).join('')}</div>` : ''),
  toc: (d) => (list(d.items).length ? `${head(d.title)}<ol class="bp-toc">${list(d.items).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''),
  look: (d, x) => (x.main.previewCount ? `${head(d.title, d.sub)}<div class="bpb-look" id="lpLook"><div class="lpg-fan" id="lpPages"><div class="spinner"></div></div><button type="button" class="lpx-btn line" id="lpRead">${ic('eye')} ${toBn(x.main.previewCount)} পৃষ্ঠা খুলে পড়ো</button></div>` : ''),
  forwhom: (d) => (list(d.items).length ? `${head(d.title)}<div class="lpx-two"><ul class="lpx-check">${list(d.items).map((t) => `<li>${ic('check')}<span>${esc(t)}</span></li>`).join('')}</ul>${list(d.not).length ? `<ul class="lpx-check no">${list(d.not).map((t) => `<li>${ic('close')}<span>${esc(t)}</span></li>`).join('')}</ul>` : ''}</div>` : ''),
  compare: (d) => (rows(d.items).length ? `${head(d.title)}<div class="lpx-table"><table><tr><th></th><th>${esc(d.a)}</th><th class="us">${esc(d.b)}</th></tr>${rows(d.items).map(([k, a, b]) => `<tr><td>${esc(k)}</td><td>${esc(a || '')}</td><td class="us">${esc(b || '')}</td></tr>`).join('')}</table></div>` : ''),
  author: (d) => (d.bio ? `${head(d.title)}<div class="lpx-teacher">${d.photo ? `<img src="${esc(d.photo)}" alt="${esc(d.name)}">` : `<span class="lpx-ava">${esc(String(d.name || 'O').trim().slice(0, 1))}</span>`}<div><h3>${esc(d.name)}</h3><p>${esc(d.bio)}</p></div></div>` : ''),
  reviews: (d, x) => {
    const all = [...x.reviews.map((r) => [r.name || 'পাঠক', r.text, r.stars || 0]), ...rows(d.items).map(([n, t]) => [n, t, 0])].filter((r) => r[1]).slice(0, 9);
    return all.length ? `${head(d.title)}<div class="lpx-grid">${all.map(([n, t, s]) => `<blockquote>${s ? star(s) : ''}<p>${esc(t)}</p><cite>${esc(n)}</cite></blockquote>`).join('')}</div>` : '';
  },
  shots: (d) => ((d.images || []).length ? `${head(d.title)}<div class="lpx-gal">${d.images.map((u) => img(u, '')).join('')}</div>` : ''),
  stories: (d, x) => (x.edit ? '<div class="lpx-empty">সাফল্যের গল্প — আসল পেজে দেখাবে (গল্প যোগ করা থাকলে)</div>' : '<div id="lpStories"></div>'),
  trust: (d) => (rows(d.items).length ? `<div class="bpb-trust">${rows(d.items).map(([t, r]) => `<div>${ic('check')}<span><b>${esc(t)}</b>${r ? `<small>${esc(r)}</small>` : ''}</span></div>`).join('')}</div>` : ''),
  steps: (d) => (rows(d.items).length ? `${head(d.title)}<ol class="bp-way">${rows(d.items).map(([t, r], i) => `<li><b>${toBn(i + 1)}</b><span><strong>${esc(t)}</strong>${esc(r || '')}</span></li>`).join('')}</ol>` : ''),
  faq: (d) => (rows(d.items).length ? `${head(d.title)}${rows(d.items).map(([q, ...a]) => `<details class="lpx-acc"><summary><span>${esc(q)}</span></summary><p>${esc(a.join(' | '))}</p></details>`).join('')}` : ''),
  notice: (d) => (d.text ? `<div class="bpb-notice">${esc(d.text)}</div>` : ''),
  countdown: (d, x) => (until(d, x) > Date.now() ? `<div class="lpx-count"><span>${esc(d.title || 'অফার শেষ হতে বাকি')}</span><b data-until="${until(d, x)}"></b></div>` : ''),
  stock: (d, x) => { const low = x.settings.lowShow || 10; return !x.main.preorder && x.main.stock > 0 && x.main.stock <= low ? `<p class="bpb-stock">${ic('alert')} মাত্র ${toBn(x.main.stock)}টি কপি বাকি</p>` : ''; },
  gift: (d, x) => (['book', 'bundle', 'notes', 'paper'].includes(x.main.type || 'book') && x.gift ? `<div class="bp-gift">${ic('gift')}<span>${esc(x.gift)}</span></div>` : ''),
  cta: (d, x) => `<div class="lpx-cta">${head(d.title)}${d.sub ? `<p>${esc(d.sub)}</p>` : ''}${priceTag(x.main)}${buy(x, d.cta)}</div>`,
  contact: (d) => { const wa = linkOf('wa', d.wa); const tel = linkOf('call', d.phone); return wa || tel ? `${head(d.title)}<div class="bpb-center">${wa ? `<a class="lpx-btn" href="${wa}" target="_blank" rel="noopener">${ic('chat')} WhatsApp করো</a>` : ''}${tel ? `<a class="lpx-btn line" href="${tel}">ফোন করো: ${toBn(phoneOf(d.phone))}</a>` : ''}</div>` : ''; },
  heading: (d) => head(d.title, d.sub),
  text: (d) => (d.text ? `${head(d.title)}<p class="lpx-pre">${esc(d.text)}</p>` : ''),
  image: (d) => { if (!d.image) return ''; const pic = img(d.image, 'lpx-img', d.caption); return `<figure class="bpb-fig ${d.size || 'full'}">${safeUrl(d.link) ? `<a href="${esc(d.link)}" target="_blank" rel="noopener">${pic}</a>` : pic}${d.caption ? `<figcaption>${esc(d.caption)}</figcaption>` : ''}</figure>`; },
  imgtext: (d, x) => (d.image || d.text || d.title ? `<div class="bpb-split ${d.side || 'left'}">${img(d.image, 'lpx-img', d.title)}<div>${d.title ? `<h3>${esc(d.title)}</h3>` : ''}<p>${esc(d.text || '')}</p>${d.cta ? buy(x, d.cta, '') : ''}</div></div>` : ''),
  gallery: (d) => ((d.images || []).length ? `${head(d.title)}<div class="lpx-gal">${d.images.map((u) => img(u, '')).join('')}</div>` : ''),
  video: (d) => (safeUrl(d.url) ? `${head(d.title)}<div class="bpb-video">${videoBox(d.url, d.title)}</div>` : ''),
  button: (d, x) => {
    if ((d.to || 'order') === 'order') return `<div class="bpb-center">${buy(x, d.text)}</div>`;
    const u = linkOf(d.to, d.link);
    return u ? `<div class="bpb-center"><a class="lpx-btn big" href="${esc(u)}" ${d.to === 'call' ? '' : 'target="_blank" rel="noopener"'}>${esc(d.text || 'দেখুন')}</a></div>` : '';
  },
  columns: (d) => { const n = d.n === '2' ? 2 : 3; const cols = [1, 2, 3].slice(0, n).map((i) => [d[`h${i}`], d[`t${i}`], d[`img${i}`]]); return cols.some((c) => c.some(Boolean)) ? `<div class="bpb-cols c${n}">${cols.map(([h, t, u]) => `<div class="lpx-card">${img(u, 'lpx-img', h)}${h ? `<b>${esc(h)}</b>` : ''}${t ? `<p class="lpx-pre">${esc(t)}</p>` : ''}</div>`).join('')}</div>` : ''; },
  table: (d) => { const r = rows(d.items); return r.length ? `${head(d.title)}<div class="lpx-table"><table>${r.map((cells, i) => `<tr>${cells.map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join('')}</tr>`).join('')}</table></div>` : ''; },
  quote: (d) => (d.text ? `<blockquote class="bpb-quote"><p>${esc(d.text)}</p>${d.by ? `<cite>— ${esc(d.by)}</cite>` : ''}</blockquote>` : ''),
  divider: () => '<hr class="bpb-hr">',
  spacer: (d) => `<div class="bpb-space ${d.size || 'm'}"></div>`,
};

// thumbnails under a picture slider
export function bindSliders(el) {
  el.querySelectorAll('.bpb-slider').forEach((s) => {
    const track = s.querySelector('.bpb-track'); const dots = [...s.querySelectorAll('[data-slide]')];
    dots.forEach((d) => { d.onclick = (e) => { e.stopPropagation(); track.scrollTo({ left: track.clientWidth * +d.dataset.slide, behavior: 'smooth' }); }; });
    track.onscroll = () => { const i = Math.round(track.scrollLeft / track.clientWidth); dots.forEach((d, k) => d.classList.toggle('on', k === i)); };
  });
}

// x = { lp, main, prods, reviews, settings, gift, out, orderHtml, art(image), edit, color, headline, sub }
export function bookPageHtml(page, x) {
  const t = TEMPLATES[page.tpl] ? page.tpl : 'academic';
  const color = /^#[0-9a-f]{6}$/i.test(x.color || page.color) ? x.color || page.color : TEMPLATES[t].color;
  const blocks = [...(page.blocks || [])];
  if (!x.edit && !blocks.some((b) => b.type === 'order')) blocks.push({ id: 'auto', type: 'order', d: {} });
  const body = blocks.map((b) => {
    if (!DRAW[b.type] || (b.hide && !x.edit && b.type !== 'order')) return '';
    // an A/B version may change the headline
    const d = b.type === 'hero' ? { ...b.d, ...(x.headline ? { title: x.headline } : {}), ...(x.sub ? { sub: x.sub } : {}) } : b.d || {};
    const inner = DRAW[b.type](d, x);
    if (!inner && !x.edit) return '';
    return `<section class="lpx-s s-${b.type} ${styleCls(b)} ${b.hide ? 'lpx-hidden' : ''}" data-bid="${esc(b.id)}"><div class="lpx-w">${inner || `<div class="lpx-empty">${esc(BLOCKS[b.type].n)} — এখনো কিছু নেই; চাপ দিয়ে লিখুন</div>`}</div></section>`;
  }).join('');
  return `<div class="lpx lpx-book tpl-${TEMPLATES[t].css || t}" style="--lp:${color};font-family:${(FONTS[page.font] || FONTS.noto)[1].replace(/"/g, "'")}">${body || '<div class="lpx-empty">পেজটা খালি — বাম পাশ থেকে উপাদান টেনে আনুন</div>'}</div>`;
}
