// Sample data so the owner can see how everything looks: books with drawn covers and "look inside"
// pages, stationery, courses and live teachers. Every sample has demo: true — only staff see it in
// the student app (marked নমুনা), and the database refuses to sell it. One click removes them all.
import { $, esc, toBn, toast, modal, ic, once } from './ui.js';
import { publicOutline } from './course-data.js';

let fontReady = null;
const loadFont = () => (fontReady = fontReady || (async () => {
  try { const f = new FontFace('Kalpurush', 'url(fonts/kalpurush.ttf)'); await f.load(); document.fonts.add(f); } catch { /* falls back to system Bangla */ }
})());
const FONT = "'Kalpurush', 'Noto Sans Bengali', sans-serif";

function wrap(g, text, maxW) {
  const words = text.split(' '); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}
const jpeg = (cv, q = 0.82) => cv.toDataURL('image/jpeg', q);
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

// a book cover: colour band, title, subtitle, level, author
function drawCover({ title, sub, level, author, c1, c2, mark }) {
  const [cv, g] = canvas(600, 800);
  const gr = g.createLinearGradient(0, 0, 600, 800); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.fillRect(0, 0, 600, 800);
  g.globalAlpha = 0.12; g.fillStyle = '#fff';
  g.beginPath(); g.arc(520, 140, 220, 0, 7); g.fill(); g.beginPath(); g.arc(60, 700, 160, 0, 7); g.fill();
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, 26, 800); // spine shadow
  g.fillStyle = '#febf32'; g.fillRect(60, 210, 120, 8);
  if (level) { g.font = `700 24px ${FONT}`; const w = g.measureText(level).width + 32; g.fillStyle = '#febf32'; g.beginPath(); g.roundRect(600 - 60 - w, 88, w, 44, 22); g.fill(); g.fillStyle = '#062b58'; g.fillText(level, 600 - 60 - w + 16, 119); }
  g.fillStyle = '#fff'; g.font = `700 58px ${FONT}`;
  let y = 290; for (const l of wrap(g, title, 480)) { g.fillText(l, 60, y); y += 72; }
  if (sub) { g.font = `400 30px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.9)'; y += 6; for (const l of wrap(g, sub, 480)) { g.fillText(l, 60, y); y += 42; } }
  if (mark) { g.font = '120px sans-serif'; g.globalAlpha = 0.9; g.fillText(mark, 400, 640); g.globalAlpha = 1; }
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 700, 600, 100);
  g.fillStyle = '#fff'; g.font = `600 30px ${FONT}`; g.fillText(author || '', 60, 762);
  g.font = `600 22px ${FONT}`; g.textAlign = 'right'; g.fillStyle = '#febf32'; g.fillText('Orbit Academy', 560, 760); g.textAlign = 'left';
  return jpeg(cv);
}
// a sample inside page: chapter heading, paragraphs, one MCQ
function drawPage({ book, chapter, para, n, mcq }) {
  const [cv, g] = canvas(800, 1100);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 1100);
  g.fillStyle = '#062b58'; g.font = `400 20px ${FONT}`; g.fillText(book, 60, 50); g.fillRect(60, 64, 680, 2);
  g.font = `700 38px ${FONT}`; g.fillText(chapter, 60, 130);
  g.fillStyle = '#febf32'; g.fillRect(60, 148, 90, 6);
  g.fillStyle = '#222'; g.font = `400 25px ${FONT}`;
  let y = 210;
  for (const p of para) { for (const l of wrap(g, p, 680)) { g.fillText(l, 60, y); y += 40; } y += 18; }
  if (mcq) {
    g.fillStyle = '#eef4fb'; g.fillRect(60, y, 680, 230); g.fillStyle = '#0b65bb'; g.fillRect(60, y, 8, 230);
    g.fillStyle = '#062b58'; g.font = `700 24px ${FONT}`; g.fillText('প্র্যাকটিস', 90, y + 40);
    g.fillStyle = '#222'; g.font = `400 24px ${FONT}`; let yy = y + 82;
    for (const l of wrap(g, mcq[0], 620)) { g.fillText(l, 90, yy); yy += 36; }
    mcq.slice(1).forEach((o, i) => g.fillText(`${'কখগঘ'[i]}) ${o}`, 90 + (i % 2) * 320, yy + Math.floor(i / 2) * 40));
  }
  g.fillStyle = '#062b58'; g.fillRect(0, 1050, 800, 50); g.fillStyle = '#fff'; g.font = `600 22px ${FONT}`; g.fillText(`পৃষ্ঠা ${toBn(n)}`, 360, 1083);
  return jpeg(cv, 0.72);
}
// a product photo stand-in for stationery
function drawThing({ label, mark, c1, c2 }) {
  const [cv, g] = canvas(600, 800);
  const gr = g.createRadialGradient(300, 330, 40, 300, 400, 520); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.fillRect(0, 0, 600, 800);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(300, 600, 190, 30, 0, 0, 7); g.fill();
  g.font = '260px sans-serif'; g.textAlign = 'center'; g.fillText(mark, 300, 520);
  g.fillStyle = '#062b58'; g.font = `700 40px ${FONT}`; let y = 700; for (const l of wrap(g, label, 520)) { g.fillText(l, 300, y); y += 48; }
  return jpeg(cv);
}
function drawCourse({ title, sub, c1, c2, level }) {
  const [cv, g] = canvas(800, 450);
  const gr = g.createLinearGradient(0, 0, 800, 450); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.fillRect(0, 0, 800, 450);
  g.globalAlpha = 0.12; g.fillStyle = '#fff'; g.beginPath(); g.arc(700, 80, 200, 0, 7); g.fill(); g.globalAlpha = 1;
  g.fillStyle = '#febf32'; g.fillRect(48, 64, 90, 7);
  g.fillStyle = '#fff'; g.font = `700 50px ${FONT}`; let y = 160; for (const l of wrap(g, title, 640)) { g.fillText(l, 48, y); y += 62; }
  g.font = `400 26px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText(sub, 48, y + 10);
  return jpeg(cv);
}
function drawFace(name, c1, c2) {
  const [cv, g] = canvas(240, 240);
  const gr = g.createLinearGradient(0, 0, 240, 240); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.fillRect(0, 0, 240, 240);
  g.fillStyle = '#fff'; g.font = `700 110px ${FONT}`; g.textAlign = 'center'; g.fillText(name.slice(0, 1), 120, 158);
  return jpeg(cv, 0.85);
}

// ---------------- what is added ----------------
const P = [['#062b58', '#0b65bb'], ['#7c2d12', '#ea580c'], ['#14532d', '#16a34a'], ['#4c1d95', '#7c3aed'], ['#831843', '#db2777'], ['#134e4a', '#0d9488'], ['#1e3a8a', '#0ea5e9'], ['#713f12', '#ca8a04']];
const BOOKS = [
  { title: 'পদার্থবিজ্ঞান ১ম পত্র', sub: 'সৃজনশীল ও MCQ — অধ্যায়ভিত্তিক', level: 'HSC', subject: 'পদার্থবিজ্ঞান', type: 'book', mrp: 650, price: 520, pages: 480, featured: true, topics: ['ভৌতজগৎ ও পরিমাপ', 'ভেক্টর', 'গতিবিদ্যা'] },
  { title: 'রসায়ন ২য় পত্র', sub: 'বোর্ড প্রশ্ন ও ব্যাখ্যাসহ সমাধান', level: 'HSC', subject: 'রসায়ন', type: 'book', mrp: 600, price: 480, pages: 420, topics: ['পরিবেশ রসায়ন', 'জৈব রসায়ন', 'পরিমাণগত রসায়ন'] },
  { title: 'উচ্চতর গণিত ১ম পত্র', sub: 'উদাহরণ, প্র্যাকটিস ও শর্টকাট', level: 'HSC', subject: 'উচ্চতর গণিত', type: 'book', mrp: 700, price: 560, pages: 520, featured: true, topics: ['ম্যাট্রিক্স ও নির্ণায়ক', 'সরলরেখা', 'বৃত্ত'] },
  { title: 'মেডিকেল ভর্তি প্রস্তুতি', sub: 'বিষয়ভিত্তিক MCQ ব্যাংক', level: 'HSC', subject: 'জীববিজ্ঞান', type: 'book', mrp: 900, price: 720, pages: 640, featured: true, topics: ['কোষ ও কোষবিভাজন', 'মানব শারীরতত্ত্ব', 'জিনতত্ত্ব'] },
  { title: 'জীববিজ্ঞান ১ম পত্র', sub: 'চিত্রসহ সংক্ষিপ্ত নোট', level: 'HSC', subject: 'জীববিজ্ঞান', type: 'notes', mrp: 400, price: 320, pages: 180, topics: ['কোষ ও এর গঠন', 'অণুজীব', 'শৈবাল ও ছত্রাক'] },
  { title: 'গণিত টেস্ট পেপার', sub: 'শীর্ষ স্কুলের নির্বাচনী প্রশ্ন', level: 'SSC', subject: 'গণিত', type: 'paper', mrp: 350, price: 280, pages: 260, topics: ['বীজগাণিতিক রাশি', 'জ্যামিতি', 'পরিমিতি'] },
  { title: 'বিজ্ঞান সংক্ষিপ্ত নোট', sub: 'এক নজরে সব অধ্যায়', level: 'SSC', subject: 'বিজ্ঞান', type: 'notes', mrp: 250, price: 200, pages: 140, topics: ['খাদ্য ও পুষ্টি', 'আলোর প্রতিফলন', 'অম্ল ও ক্ষারক'] },
  { title: 'English Grammar Practice', sub: 'Rules, examples and board questions', level: 'SSC', subject: 'English', type: 'book', mrp: 300, price: 250, pages: 220, language: 'English', topics: ['Tense', 'Voice', 'Narration'] },
];
// one of each kind the site has, so it is clear which does what
BOOKS.push(
  { title: 'ভর্তি প্রশ্নব্যাংক', sub: 'বিশ্ববিদ্যালয় ভর্তির বিগত প্রশ্ন', level: 'admission', subject: 'সাধারণ', type: 'book', mrp: 800, price: 640, pages: 560, topics: ['পদার্থবিজ্ঞান', 'রসায়ন', 'গণিত'] },
  { title: 'কম্পিউটার বেসিক হ্যান্ডবুক', sub: 'অফিস ও ইন্টারনেট ব্যবহার', level: 'skill', subject: 'কম্পিউটার', type: 'book', mrp: 350, price: 290, pages: 200, topics: ['কম্পিউটার পরিচিতি', 'ওয়ার্ড', 'ইন্টারনেট'] },
);
const THINGS = [
  { title: 'সায়েন্টিফিক ক্যালকুলেটর', mark: '🧮', mrp: 1450, price: 1250, brand: 'নমুনা ব্র্যান্ড', desc: 'পরীক্ষার হলে অনুমোদিত মডেলের মতো সায়েন্টিফিক ক্যালকুলেটর।', hl: ['ম্যাট্রিক্স, ভেক্টর ও সমীকরণ সমাধান', 'সৌর ও ব্যাটারি — দুটোতেই চলে', '১ বছরের ওয়ারেন্টি'] },
  { title: 'জ্যামিতি বক্স', mark: '📐', mrp: 220, price: 180, brand: 'নমুনা ব্র্যান্ড', desc: 'কম্পাস, চাঁদা, সেট স্কয়ার, স্কেল — জ্যামিতির সব একসাথে।', hl: ['ধাতব কম্পাস', 'স্বচ্ছ চাঁদা ও সেট স্কয়ার'] },
  { title: 'OMR প্র্যাকটিস শীট (৫০টি)', mark: '📝', mrp: 150, price: 120, brand: 'Orbit Academy', desc: 'বোর্ড পরীক্ষার মতো OMR শীট — বৃত্ত ভরাটের অভ্যাস করো।', hl: ['বোর্ডের হুবহু মাপ', '৫০টি শীট'] },
  { title: 'জেল পেন সেট (১০টি)', mark: '🖊️', mrp: 200, price: 160, brand: 'নমুনা ব্র্যান্ড', desc: 'মসৃণ লেখার জেল পেন — নীল ৬, কালো ৪।', hl: ['০.৫ মিমি টিপ', 'দ্রুত শুকায়'] },
  { title: 'Orbit নোটখাতা (২০০ পাতা)', mark: '📓', mrp: 180, price: 140, brand: 'Orbit Academy', desc: 'মোটা কাগজের রুলটানা খাতা, পেছনে সূত্রের লিস্ট।', hl: ['২০০ পাতা, ৮০ জিএসএম', 'পেছনে গুরুত্বপূর্ণ সূত্র'] },
];
const COURSES = [
  { title: 'পদার্থবিজ্ঞান ক্র্যাশ কোর্স', sub: '১ম ও ২য় পত্র — ৯০ দিনে শেষ', level: 'hsc', subject: 'পদার্থবিজ্ঞান', price: 1200, mrp: 2000, hours: 18, teacher: 'মাহফুজ রহমান', n: 24, hl: ['প্রতিটি অধ্যায়ের ধারণা শুরু থেকে', 'গাণিতিক সমস্যার শর্টকাট', 'বোর্ড প্রশ্নের লাইভ সমাধান', 'প্রতি অধ্যায় শেষে মডেল টেস্ট'] },
  { title: 'গণিত মাস্টার কোর্স', sub: 'সাধারণ ও উচ্চতর গণিত', level: 'ssc', subject: 'গণিত', price: 1500, mrp: 2500, hours: 26, teacher: 'তানভীর হাসান', n: 30, hl: ['বীজগণিত থেকে জ্যামিতি — সব', 'সৃজনশীলের লেখার কৌশল', 'প্রতিদিনের হোমওয়ার্ক'] },
  { title: 'মেডিকেল ভর্তি — জীববিজ্ঞান', sub: 'ভর্তি পরীক্ষার পূর্ণ প্রস্তুতি', level: 'hsc', subject: 'জীববিজ্ঞান', price: 2500, mrp: 4000, hours: 32, teacher: 'নুসরাত জাহান', n: 20, hl: ['বিগত বছরের প্রশ্ন অ্যানালাইসিস', 'চিত্রভিত্তিক কৌশল', 'সাপ্তাহিক মডেল টেস্ট'] },
  { title: 'ICT হাতে-কলমে (ফ্রি)', sub: 'প্রোগ্রামিং ও HTML শুরু থেকে', level: '', subject: 'তথ্য ও যোগাযোগ প্রযুক্তি', price: 0, mrp: 0, hours: 6, teacher: 'Orbit Academy', n: 8, hl: ['C প্রোগ্রামিংয়ের ভিত্তি', 'HTML দিয়ে ওয়েবপেজ', 'সংখ্যাপদ্ধতি'] },
];
COURSES.push(
  { title: 'বিশ্ববিদ্যালয় ভর্তি ব্যাচ (লাইভ)', sub: 'লাইভ ক্লাস + রেকর্ডিং + মডেল টেস্ট', level: 'admission', subject: 'ভর্তি', price: 3000, mrp: 4500, hours: 40, teacher: 'নুসরাত জাহান', n: 8, type: 'live', hl: ['সপ্তাহে ৩টি লাইভ ক্লাস', 'রেকর্ডিং সবসময়', 'ভর্তি মানের মডেল টেস্ট'] },
  { title: 'গ্রাফিক ডিজাইন হাতেখড়ি', sub: 'স্কিল কোর্স — ফোন বা কম্পিউটারে', level: 'skill', subject: 'গ্রাফিক ডিজাইন', price: 900, mrp: 1500, hours: 12, teacher: 'তানভীর হাসান', n: 8, hl: ['পোস্টার ও ব্যানার বানানো', 'হাতে-কলমে কাজ', 'সার্টিফিকেট'] },
);
const TUTORS = [
  { id: 'demo_tutor_1', name: 'মাহফুজ রহমান', subjects: ['পদার্থবিজ্ঞান', 'উচ্চতর গণিত'], levels: ['hsc'], bio: 'বুয়েট থেকে পাস, ৮ বছর ধরে HSC পদার্থবিজ্ঞান পড়াই। ধারণা পরিষ্কার করে গাণিতিক সমস্যা সহজ করাই আমার কাজ।', prices: { 30: 250, 60: 450, 90: 650 }, monthly: { 3: 3500, 4: 4500 }, c: ['#062b58', '#0b65bb'] },
  { id: 'demo_tutor_2', name: 'নুসরাত জাহান', subjects: ['জীববিজ্ঞান', 'রসায়ন'], levels: ['hsc'], bio: 'মেডিকেল ভর্তি পরীক্ষায় সফল, ৫ বছরের শিক্ষকতা। চিত্র এঁকে জীববিজ্ঞান মনে রাখার কৌশল শেখাই।', prices: { 30: 300, 60: 500 }, monthly: { 3: 4000 }, c: ['#831843', '#db2777'] },
  { id: 'demo_tutor_3', name: 'তানভীর হাসান', subjects: ['গণিত', 'বিজ্ঞান', 'English'], levels: ['ssc'], bio: 'SSC গণিত ও বিজ্ঞানে বিশেষ যত্ন। দুর্বল শিক্ষার্থীদের ধাপে ধাপে এগিয়ে নিই।', prices: { 15: 100, 30: 180, 45: 250, 60: 320 }, monthly: { 3: 2500, 4: 3200 }, c: ['#14532d', '#16a34a'] },
];
const para = (topic, subj) => [
  `এই অধ্যায়ে আমরা ${topic}-এর মূল ধারণা, গুরুত্বপূর্ণ সংজ্ঞা ও সূত্রগুলো সহজ ভাষায় আলোচনা করব। প্রতিটি অংশ শেষে ছোট উদাহরণ দেওয়া আছে, যাতে পড়ার সাথে সাথে বুঝে নেওয়া যায়।`,
  `${subj}-এর বোর্ড পরীক্ষায় এই অধ্যায় থেকে প্রায় প্রতি বছর সৃজনশীল ও বহুনির্বাচনি প্রশ্ন আসে। তাই আগে ধারণাগুলো পরিষ্কার করে নিয়ে তারপর প্র্যাকটিসর প্রশ্নগুলো সমাধান করো।`,
  'মনে রাখার কৌশল: প্রতিটি সূত্র লিখে তার পাশে একটি করে বাস্তব উদাহরণ লিখে রাখো। পরীক্ষার আগের রাতে শুধু এই পাতাগুলো দেখলেই পুরো অধ্যায় মনে পড়বে।',
];

export async function seedDemo(S, onStep) {
  await loadFont();
  const now = Date.now();
  let k = 0;
  for (const [i, b] of BOOKS.entries()) {
    onStep(`বই: ${b.title}`);
    const id = 'demo_book_' + (i + 1);
    const [c1, c2] = P[i % P.length];
    const pages = b.topics.map((t, j) => drawPage({ book: `${b.title} · ${b.level}`, chapter: `অধ্যায় ${toBn(j + 1)}: ${t}`, para: para(t, b.subject), n: j + 2, mcq: [`${t} সম্পর্কে নিচের কোনটি সঠিক?`, 'প্রথম বিকল্প', 'দ্বিতীয় বিকল্প', 'তৃতীয় বিকল্প', 'চতুর্থ বিকল্প'] }));
    pages.unshift(drawPage({ book: `${b.title} · ${b.level}`, chapter: 'সূচিপত্র', para: b.topics.map((t, j) => `অধ্যায় ${toBn(j + 1)} — ${t} ........ ${toBn(1 + j * 40)}`).concat(['… এবং আরও অনেক অধ্যায়']), n: 1 }));
    for (const [j, img] of pages.entries()) await S.setOne('productPages', `${id}_${j}`, { pid: id, i: j, img }, false);
    await S.setOne('products', id, { demo: true, title: `${({ admission: 'ভর্তি', skill: 'স্কিল' })[b.level] || b.level} ${b.title}`, author: 'নমুনা লেখক', publisher: 'Orbit Academy', type: b.type, level: b.level.toLowerCase(), subject: b.subject, edition: '২০২৭ সংস্করণ', pages: b.pages, isbn: '', language: b.language || 'বাংলা', binding: 'পেপারব্যাক',
      mrp: b.mrp, price: b.price, stock: 30 + i * 7, desc: `${b.sub}। পাঠ্যবইয়ের সব অধ্যায় সহজ ভাষায়, বোর্ড প্রশ্ন ও প্র্যাকটিসসহ। (এটা নমুনা বই — শুধু দেখার জন্য।)`,
      highlights: ['সব অধ্যায়ের সহজ ব্যাখ্যা', 'বিগত বছরের বোর্ড প্রশ্ন ও সমাধান', 'অধ্যায় শেষে প্র্যাকটিস', 'পরীক্ষার আগের রিভিশন নোট'], featured: !!b.featured, published: true,
      cover: drawCover({ title: b.title, sub: b.sub, level: b.level, author: 'নমুনা লেখক', c1, c2 }), image: '', previewPdf: '', previewCount: pages.length, createdAt: now - (k++) * 3600e3 }, false);
  }
  for (const [i, t] of THINGS.entries()) {
    onStep(`এক্সেসরিজ: ${t.title}`);
    const [c1, c2] = [['#fff7e0', '#febf32'], ['#e6f0fb', '#5aa2ec'], ['#e8f8ee', '#4ade80'], ['#fdecec', '#f87171'], ['#f3e8ff', '#a78bfa']][i];
    await S.setOne('products', 'demo_acc_' + (i + 1), { demo: true, title: t.title, author: t.brand, publisher: '', type: 'accessory', level: '', subject: '', edition: '', pages: 0, isbn: '', language: '', binding: '',
      mrp: t.mrp, price: t.price, stock: 50, desc: t.desc + ' (নমুনা পণ্য।)', highlights: t.hl, featured: i === 0, published: true, cover: drawThing({ label: t.title, mark: t.mark, c1, c2 }), image: '', previewPdf: '', previewCount: 0, createdAt: now - (k++) * 3600e3 }, false);
  }
  for (const [i, c] of COURSES.entries()) {
    onStep(`কোর্স: ${c.title}`);
    const id = 'demo_course_' + (i + 1);
    const [c1, c2] = P[(i + 3) % P.length];
    const lessons = Array.from({ length: c.n }, (_, j) => ({ title: j === 0 ? 'পরিচিতি ও কোর্স পরিকল্পনা' : j === c.n - 1 ? 'চূড়ান্ত মডেল টেস্ট ও সমাধান' : `লেসন ${toBn(j)}: ${c.subject} — অংশ ${toBn(j)}`, video: '', pdf: '' }));
    const sections = [{ t: 'অধ্যায় ১', lessons: lessons.map((l, j) => ({ ...l, id: `l${j + 1}`, free: j === 0 })) }];
    await S.setOne('courseContent', id, { sections, keys: [`course_${id}`], live: [] }, false);
    await S.setOne('courses', id, { demo: true, title: c.title, subject: c.subject, level: c.level, price: c.price, mrp: c.mrp, hours: c.hours, teacher: c.teacher, highlights: c.hl,
      desc: `${c.sub}। রেকর্ড করা ভিডিও লেসন, প্রতিটির সাথে PDF নোট। যতবার খুশি দেখা যায়। (এটা নমুনা কোর্স — শুধু দেখার জন্য।)`,
      cover: drawCourse({ title: c.title, sub: c.sub, c1, c2, level: c.level ? c.level.toUpperCase() : 'সবার জন্য' }), outline: publicOutline(sections), type: c.type || 'recorded', subDays: 3, lessonsCount: lessons.length, published: true, createdAt: now - (k++) * 3600e3 }, false);
  }
  for (const t of TUTORS) {
    onStep(`শিক্ষক: ${t.name}`);
    const avail = {}; for (let d = 0; d < 7; d++) avail[d] = d === 5 ? [] : [{ a: 960, b: 1140 }, { a: 1200, b: 1320 }];
    await S.setOne('tutors', t.id, { demo: true, name: t.name, photo: drawFace(t.name, ...t.c), subjects: t.subjects, levels: t.levels, bio: t.bio, platform: 'Google Meet / Zoom', meet: '', prices: t.prices, monthly: t.monthly, tuitionMinutes: 60, avail, active: true, demoOnline: t.id !== 'demo_tutor_3' }, false);
  }
}

export async function clearDemo(S, onStep) {
  for (const col of ['products', 'courses', 'tutors']) {
    const list = (await S.list(col, 'demo', true).catch(() => []));
    for (const x of list) {
      onStep(`মুছছি: ${x.title || x.name}`);
      if (col === 'products') for (const pg of await S.list('productPages', 'pid', x.id).catch(() => [])) await S.delOne('productPages', pg.id).catch(() => {});
      if (col === 'courses') await S.delOne('courseContent', x.id).catch(() => {});
      await S.delOne(col, x.id).catch(() => {});
    }
  }
}

export async function demoPanel(X, done) {
  const S = X.S;
  const count = async () => { const r = await Promise.all(['products', 'courses', 'tutors'].map((c) => S.list(c, 'demo', true).catch(() => []))); return r.map((x) => x.length); };
  const [p, c, t] = await count();
  const md = modal(`<h2>${ic('sparkle')} নমুনা ডেটা</h2>
    <p>সবকিছু দেখতে কেমন হয় বোঝার জন্য প্রতিটা ধরনের নমুনা যোগ হবে — SSC, HSC, ভর্তি ও স্কিল।</p>
    <ul class="small">
      <li><b>বই / নোট / টেস্ট পেপার:</b> ছাপা জিনিস, কুরিয়ারে যায়। "একটু পড়ে দেখুন" থাকে।</li>
      <li><b>এক্সেসরিজ:</b> ক্যালকুলেটর, খাতা, কলম — কুরিয়ারে যায়।</li>
      <li><b>রেকর্ডেড কোর্স:</b> ভিডিও যখন খুশি দেখা যায়; প্রথম ক্লাস ফ্রি প্রিভিউ।</li>
      <li><b>লাইভ ব্যাচ:</b> ঠিক করা সময়ে ক্লাস, রেকর্ডিং থাকে।</li>
      <li><b>ফ্রি কোর্স:</b> টাকা ছাড়া ভর্তি।</li>
      <li><b>লাইভ শিক্ষক:</b> ছাত্র সময় বুক করে একা বা ছোট দলে পড়ে।</li>
    </ul>
    <div class="card demo-note small"><b>নিরাপদ:</b> নমুনাগুলো শুধু আপনি ও শিক্ষকরা ছাত্রদের অ্যাপে দেখবেন, "নমুনা" লেখাসহ। আসল ছাত্ররা দেখবে না, আর কেউ কিনতে বা বুক করতে পারবে না (ডেটাবেসের নিয়মেও আটকানো)। কাজ শেষে এক ক্লিকে সব মুছে ফেলা যায়।</div>
    <p class="small muted">এখন আছে: বই/পণ্য ${toBn(p)}টি · কোর্স ${toBn(c)}টি · শিক্ষক ${toBn(t)} জন</p>
    <p class="small" id="dmStep"></p>
    <div class="row-between">${p + c + t ? `<button class="btn ghost" id="dmDel">${ic('trash')} সব নমুনা মুছুন</button>` : '<span></span>'}<button class="btn" id="dmAdd">${ic('plus')} ${p + c + t ? 'আবার যোগ করুন (নতুন করে)' : 'নমুনা যোগ করুন'}</button></div>`);
  const step = (x) => { $('#dmStep', md.el).textContent = x; };
  $('#dmAdd', md.el).onclick = once($('#dmAdd', md.el), async () => {
    try { await seedDemo(S, step); toast('নমুনা যোগ হয়েছে — ছাত্রদের অ্যাপে "শিখো" ট্যাবে দেখুন', 'ok'); md.close(); done(); } catch (e) { toast(e.message, 'bad'); step('থেমে গেছে: ' + e.message); }
  });
  if ($('#dmDel', md.el)) $('#dmDel', md.el).onclick = once($('#dmDel', md.el), async () => {
    try { await clearDemo(S, step); toast('সব নমুনা মুছে ফেলা হয়েছে', 'ok'); md.close(); done(); } catch (e) { toast(e.message, 'bad'); }
  });
}
