// Real pages for search engines (and for people who arrive from them): /classes/…, /about, /contact and
// /sitemap.xml. They are built from the same data as the app, so a new chapter or a new question shows
// up by itself. curriculum.mjs and config.mjs are copies of ../js, made before every deploy (firebase.json).
const { onRequest } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

const SITE = 'https://orbitacademyonline.com';
const SAMPLES = 3;
const TEST_SIZE = 20; // questions in the open model test: always the same ones, the rest need an account
const KEEP = 10 * 60 * 1000; // one read of the data serves every visitor for ten minutes

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

const memo = new Map();
async function cached(key, load) {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < KEEP) return hit.value;
  const value = await load();
  memo.set(key, { at: Date.now(), value });
  return value;
}
const docData = async (path) => { const d = await getFirestore().doc(path).get(); return d.exists ? d.data() : null; };

// every subject that has questions, with its chapters that have questions
async function catalog() {
  return cached('catalog', async () => {
    const { defaultCurriculum, chapterKey } = await import('./curriculum.mjs');
    const saved = await docData('config/curriculum');
    const cur = saved && saved.json ? JSON.parse(saved.json) : defaultCurriculum();
    const index = ((await docData('index/main')) || {}).chapters || {};
    const out = [];
    for (const [level, lv] of Object.entries(cur.levels || cur)) {
      for (const s of (lv && lv.subjects) || []) {
        const chapters = (s.chapters || []).map((c, i) => {
          const key = chapterKey(level, s.id, c.id);
          return { id: c.id, key, no: i + 1, name: c.name, count: (index[key] || {}).count || 0 };
        }).filter((c) => c.count);
        if (chapters.length) out.push({ level, levelName: lv.name || level.toUpperCase(), id: s.id, name: s.name, chapters, count: chapters.reduce((a, c) => a + c.count, 0) });
      }
    }
    return out;
  });
}

async function facts() {
  return cached('facts', async () => {
    const { ORG } = await import('./config.mjs');
    const info = (await docData('config/siteinfo')) || {};
    const org = { ...ORG, ...Object.fromEntries(Object.entries(info.contact || {}).filter(([, v]) => v)), email: info.email || '' };
    return { org, published: info.published || [] };
  });
}

// question text may carry simple formatting and MathML formulas: those tags pass (without any
// attributes, except the one that sets a formula on its own line), everything else is shown as text
const TAGS = 'b|i|u|br|sub|sup|math|mi|mo|mn|mrow|msub|msup|msubsup|mfrac|msqrt|mroot|mover|munder|munderover|mtext|mtable|mtr|mtd|mspace|mstyle';
const rich = (s) => esc(s).replace(new RegExp(`&lt;(/?)(${TAGS})(?:\\s+display=&quot;block&quot;)?\\s*(/?)&gt;`, 'g'), '<$1$2$3>').replace(/&amp;(#\d+|[a-z]+);/g, '&$1;');

// the questions of a chapter that a bare page can show (no pictures, no shared stem)
async function questions(key) {
  return cached(`q:${key}`, async () => {
    const d = await docData(`chapters/${key}/parts/0`);
    const all = d && d.json ? JSON.parse(d.json) : [];
    const plain = (t) => typeof t === 'string' && t.trim() && !/<img|<table|data:|\$|\\\(|\\frac/i.test(t);
    return all.filter((q) => !q.stim && !q.img && !q.fig && plain(q.stem) && Array.isArray(q.opts) && q.opts.length >= 2 && q.opts.every(plain) && q.opts[q.ans] != null).slice(0, TEST_SIZE);
  });
}
const CSS = `*{box-sizing:border-box}body{margin:0;font-family:'Hind Siliguri','Noto Sans Bengali',system-ui,sans-serif;background:#f5f7fb;color:#16213a;line-height:1.65}
a{color:#1d4ed8;text-decoration:none}header{background:#0b2b55;color:#fff;padding:14px 16px}header a{color:#fff;font-weight:700}
.w{max-width:760px;margin:0 auto}main{padding:16px}h1{font-size:1.45rem;margin:.4em 0}h2{font-size:1.1rem;margin:1.2em 0 .5em}
.crumb{font-size:.85rem;color:#526077}.card{display:block;background:#fff;border:1px solid #e3e8f2;border-radius:14px;padding:14px 16px;margin:10px 0;color:inherit}
.card b{display:block}.card small{color:#526077}.btn{display:block;text-align:center;background:#1d4ed8;color:#fff;font-weight:700;border-radius:12px;padding:13px;margin:16px 0}
.wa{background:#128c4b}ol{padding-left:22px}.ans{color:#127a3e;font-weight:700}footer{font-size:.85rem;color:#526077;border-top:1px solid #e3e8f2;padding:16px;text-align:center}footer a{margin:0 6px}`;

function page({ path, title, desc, crumbs, body, org, published }) {
  const trail = [['Orbit Academy', '/'], ...crumbs];
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + href })) };
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE}${path}">
<meta name="theme-color" content="#0b2b55"><link rel="icon" href="/favicon.ico">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${SITE}/icons/share-1200x630.jpg">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script><style>${CSS}</style></head><body>
<header><div class="w"><a href="/">Orbit Academy</a></div></header><main class="w">
<div class="crumb">${trail.map(([n, h], i) => (i === trail.length - 1 ? esc(n) : `<a href="${h}">${esc(n)}</a>`)).join(' › ')}</div>
${body}</main><footer class="w"><a href="/classes/">সব বিষয়</a>${published.includes('about') ? '<a href="/about">আমাদের সম্পর্কে</a>' : ''}<a href="/contact">যোগাযোগ</a>
<div>Orbit Academy (অরবিট একাডেমি) · ${esc(org.address)}<br>${bn(org.phone)}</div></footer></body></html>`;
}

const START = '<a class="btn" href="/#/signup">ফ্রি অ্যাকাউন্ট খুলে প্র্যাকটিস শুরু করো</a>';
const card = (href, title, note) => `<a class="card" href="${href}"><b>${esc(title)}</b><small>${esc(note)}</small></a>`;
const subjectNote = (s) => `${bn(s.chapters.length)}টি অধ্যায় · ${bn(s.count)}টি MCQ`;

// the page asked for, or null when there is no such page
async function build(path) {
  const { org, published } = await facts();
  const make = (o) => page({ path, org, published, ...o });
  if (path === '/free-test') return freeTest(make);

  if (path === '/contact' || path === '/about') {
    const id = path.slice(1);
    const saved = published.includes(id) ? await docData(`config/page_${id}`) : null;
    if (id === 'about' && !saved) return null;
    const words = { 'ফোন': bn(org.phone), 'হোয়াটসঅ্যাপ': bn(org.whatsapp), 'ইমেইল': org.email, 'ঠিকানা': org.address, 'সময়': org.hours };
    const text = String((saved && saved.body) || '').replace(/\{([^{}]{1,20})\}/g, (m, k) => words[k] || m).split(/\n/)
      .map((l) => (l.startsWith('## ') ? `<h2>${esc(l.slice(3))}</h2>` : l.startsWith('- ') ? `<div>• ${esc(l.slice(2))}</div>` : l.trim() ? `<p>${esc(l)}</p>` : '')).join('');
    const title = (saved && saved.title) || (id === 'contact' ? 'যোগাযোগ' : 'আমাদের সম্পর্কে');
    const reach = id !== 'contact' ? '' : `<a class="btn wa" href="https://wa.me/88${esc(org.whatsapp)}">WhatsApp-এ মেসেজ দাও</a>
      <div class="card">ফোন: <a href="tel:+88${esc(org.phone)}">${bn(org.phone)}</a><br>${org.email ? `ইমেইল: <a href="mailto:${esc(org.email)}">${esc(org.email)}</a><br>` : ''}ঠিকানা: ${esc(org.address)}<br>${esc(org.hours)}<br>
      <a href="${esc(org.map)}">ম্যাপ</a> · <a href="${esc(org.facebook)}">Facebook</a> · <a href="${esc(org.youtube)}">YouTube</a></div>`;
    return make({ title: `${title} | Orbit Academy`, desc: `Orbit Academy (অরবিট একাডেমি), সাভার — ${title}। ফোন ${org.phone}।`, crumbs: [[title, path]], body: `<h1>${esc(title)}</h1>${reach}${text}` });
  }

  const m = path.match(/^\/classes\/(?:([a-z0-9-]+)\/(?:([a-z0-9-]+)\/(?:([a-z0-9-]+)\/)?)?)?$/);
  if (!m) return null;
  const [, level, sid, cid] = m;
  const all = await catalog();

  if (!level) {
    const levels = [...new Set(all.map((s) => s.level))];
    return make({
      title: 'HSC ও SSC অধ্যায়ভিত্তিক MCQ প্রশ্ন — সব বিষয় | Orbit Academy', desc: 'Orbit Academy-তে HSC ও SSC-এর বিষয় ও অধ্যায় ধরে MCQ প্র্যাকটিস আর মডেল টেস্ট।',
      crumbs: [['সব বিষয়', path]],
      body: `<h1>HSC ও SSC অধ্যায়ভিত্তিক MCQ</h1>${levels.map((lv) => { const list = all.filter((s) => s.level === lv); return `<h2><a href="/classes/${lv}/">${esc(list[0].levelName)}</a></h2>${list.map((s) => card(`/classes/${lv}/${s.id}/`, s.name, subjectNote(s))).join('')}`; }).join('')}${START}`,
    });
  }
  const inLevel = all.filter((s) => s.level === level);
  if (!inLevel.length) return null;
  const ln = inLevel[0].levelName;
  const crumbs = [['সব বিষয়', '/classes/'], [ln, `/classes/${level}/`]];
  if (!sid) {
    return make({
      title: `${ln} MCQ প্রশ্ন ও মডেল টেস্ট — বিষয়ভিত্তিক | Orbit Academy`, desc: `${ln} শিক্ষার্থীদের জন্য ${inLevel.map((s) => s.name).join(', ')} বিষয়ের অধ্যায়ভিত্তিক MCQ।`,
      crumbs, body: `<h1>${esc(ln)} অধ্যায়ভিত্তিক MCQ</h1>${inLevel.map((s) => card(`/classes/${level}/${s.id}/`, s.name, subjectNote(s))).join('')}${START}`,
    });
  }
  const s = inLevel.find((x) => x.id === sid);
  if (!s) return null;
  crumbs.push([s.name, `/classes/${level}/${sid}/`]);
  if (!cid) {
    return make({
      title: `${ln} ${s.name} MCQ — অধ্যায়ভিত্তিক প্রশ্ন ও মডেল টেস্ট | Orbit Academy`, desc: `${ln} ${s.name}: ${subjectNote(s)}, ব্যাখ্যা ও মডেল টেস্ট।`,
      crumbs, body: `<h1>${esc(`${ln} ${s.name} MCQ`)}</h1><p>${esc(subjectNote(s))}</p>${s.chapters.map((c) => card(`/classes/${level}/${sid}/${c.id}/`, `${bn(c.no)}. ${c.name}`, `${bn(c.count)}টি MCQ`)).join('')}${START}`,
    });
  }
  const c = s.chapters.find((x) => x.id === cid);
  if (!c) return null;
  crumbs.push([c.name, path]);
  const qs = (await questions(c.key)).slice(0, SAMPLES);
  const shown = qs.map((q) => `<li><p>${rich(q.stem)}</p>${q.opts.map((o, i) => `<div>${'কখগঘঙ'[i]}) ${rich(o)}</div>`).join('')}<div class="ans">উত্তর: ${'কখগঘঙ'[q.ans]}</div></li>`).join('');
  return make({
    title: `${c.name} MCQ — ${ln} ${s.name} অধ্যায় ${bn(c.no)} | Orbit Academy`, desc: `${ln} ${s.name}-এর "${c.name}" অধ্যায়ের ${bn(c.count)}টি MCQ প্রশ্ন, উত্তর ও মডেল টেস্ট।`,
    crumbs, body: `<h1>${esc(c.name)} — MCQ প্রশ্ন</h1><p>${esc(`${ln} · ${s.name} · অধ্যায় ${bn(c.no)} · ${bn(c.count)}টি প্রশ্ন`)}</p>${shown ? `<h2>নমুনা প্রশ্ন</h2><div class="card"><ol>${shown}</ol></div>` : ''}${START}`,
  });
}

// one model test anyone can take, without an account; the owner picks the chapter in the admin panel
async function freeTest(make) {
  const all = await catalog();
  const chapters = all.flatMap((s) => s.chapters.map((c) => ({ ...c, subject: s })));
  const wanted = ((await docData('config/siteinfo')) || {}).freeTest;
  let pick = null;
  let qs = [];
  // only the chapter the owner has chosen: no choice, no test
  for (const c of chapters.filter((x) => x.key === wanted)) {
    qs = await questions(c.key);
    if (qs.length >= 5) { pick = c; break; }
  }
  if (!pick) return make({ title: 'ফ্রি মডেল টেস্ট | Orbit Academy', desc: 'Orbit Academy-র ফ্রি মডেল টেস্ট।', crumbs: [['ফ্রি মডেল টেস্ট', '/free-test']], body: `<h1>ফ্রি মডেল টেস্ট</h1><p>এই মুহূর্তে কোনো ফ্রি টেস্ট খোলা নেই। শিগগিরই আবার আসবে।</p>${START}` });
  const title = `ফ্রি মডেল টেস্ট — ${pick.subject.levelName} ${pick.subject.name}: ${pick.name}`;
  const list = qs.map((q, i) => `<div class="card q" data-a="${q.ans}"><p>${bn(i + 1)}. ${rich(q.stem)}</p>${q.opts.map((o, j) => `<label><input type="radio" name="q${i}" value="${j}"> <span>${rich(o)}</span></label>`).join('')}</div>`).join('');
  return make({
    title: `${title} | Orbit Academy`, desc: `লগইন ছাড়াই ${bn(qs.length)}টি MCQ-এর পরীক্ষা দাও, সাথে সাথে ফল দেখো। ${pick.subject.name} — ${pick.name}।`,
    crumbs: [['ফ্রি মডেল টেস্ট', '/free-test']],
    body: `<style>.q label{display:flex;gap:10px;padding:9px 10px;border:1px solid #e3e8f2;border-radius:10px;margin:7px 0;cursor:pointer}.q label.ok{background:#e7f6ec;border-color:#127a3e}.q label.no{background:#fdecec;border-color:#c62828}
.btn{border:0;width:100%;font:inherit;cursor:pointer}#res{display:none;text-align:center;font-size:1.6rem;font-weight:700}#clock{position:sticky;top:0;background:#0b2b55;color:#fff;text-align:center;padding:8px;border-radius:10px;font-weight:700}</style>
<h1>${esc(title)}</h1><p>${bn(qs.length)}টি প্রশ্ন · ${bn(qs.length)} মিনিট · লগইন লাগবে না</p><div id="clock"></div>${list}
<div class="card" id="res"></div><button class="btn" id="go" type="button">জমা দিয়ে ফল দেখো</button><button class="btn wa" id="share" type="button">বন্ধুকে পাঠাও</button>${START}
<script>(function(){var bn=function(n){return String(n).replace(/\\d/g,function(d){return '০১২৩৪৫৬৭৮৯'[d]})},qs=document.querySelectorAll('.q'),end=Date.now()+qs.length*60000,done=false,t;
function submit(){if(done)return;done=true;clearInterval(t);var s=0;qs.forEach(function(q){var a=+q.dataset.a;q.querySelectorAll('input').forEach(function(r){r.disabled=true;var l=r.parentNode;if(+r.value===a)l.className='ok';else if(r.checked)l.className='no';if(r.checked&&+r.value===a)s++})});
var res=document.getElementById('res');window.__mine=bn(s)+' / '+bn(qs.length);res.style.display='block';res.textContent='তোমার নম্বর: '+bn(s)+' / '+bn(qs.length);document.getElementById('go').style.display='none';res.scrollIntoView({behavior:'smooth',block:'center'})}
function tick(){var left=Math.max(0,Math.round((end-Date.now())/1000));document.getElementById('clock').textContent='বাকি সময় '+bn(Math.floor(left/60))+':'+bn(('0'+left%60).slice(-2));if(!left)submit()}
t=setInterval(tick,1000);tick();document.getElementById('go').onclick=submit;
document.getElementById('share').onclick=function(){var u=location.origin+'/free-test',m=(window.__mine?'আমি পেয়েছি '+window.__mine+'! তুমি কত পাও দেখি: ':'Orbit Academy-র ফ্রি মডেল টেস্ট দাও: ')+u;if(navigator.share)navigator.share({title:document.title,text:m.replace(u,''),url:u}).catch(function(){});else location.href='https://wa.me/?text='+encodeURIComponent(m)}})();</script>`,
  });
}

// courses and books that are really on sale (not samples)
const published1 = async (col, kind) => (await getFirestore().collection(col).where('published', '==', true).limit(500).get()).docs.filter((d) => !d.data().demo).map((d) => `/${kind}/${d.id}`);
async function sitemap() {
  const { published } = await facts();
  const all = await catalog();
  const urls = ['/', '/classes/', '/free-test', '/contact', ...(published.includes('about') ? ['/about'] : []),
    ...[...new Set(all.map((s) => `/classes/${s.level}/`))],
    ...all.flatMap((s) => [`/classes/${s.level}/${s.id}/`, ...s.chapters.map((c) => `/classes/${s.level}/${s.id}/${c.id}/`)]),
    ...(await published1('courses', 'c')), ...(await published1('products', 'b'))];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}\n</urlset>\n`;
}

// ---------- a share page for one course or book: Facebook reads its own title, price and picture,
// and a visitor goes straight into the app (the tracking words of the ad are kept) ----------
const KIND = { c: ['courses', 'course', 'কোর্স', 'Course'], b: ['products', 'book', 'বই', 'Product'] };
async function item(kind, id) {
  if (!/^[\w-]{3,60}$/.test(id)) return null;
  const x = (await getFirestore().doc(`${KIND[kind][0]}/${id}`).get()).data();
  return x && x.published === true && !x.demo ? x : null;
}
async function sharePage(req, res, kind, id) {
  const x = await item(kind, id);
  const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  if (!x) { res.status(404).type('html').send('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><p>পাতাটি পাওয়া যায়নি। <a href="/">Orbit Academy</a></p>'); return; }
  const price = Number(x.salePrice) > 0 && (!x.saleUntil || x.saleUntil > Date.now()) ? Number(x.salePrice) : Number(x.price) || 0;
  const title = `${x.title}`.slice(0, 90);
  const bits = [price ? `৳${price.toLocaleString('bn-BD')}` : 'ফ্রি', ...(x.highlights || []).slice(0, 2)];
  const desc = `${bits.join(' · ')} — Orbit Academy`.slice(0, 200);
  const to = `/${query}#/${KIND[kind][1]}/${id}`;
  const img = String(x.cover || '').startsWith('data:image/') ? `${SITE}/og/${kind}/${id}.jpg?v=${x.updatedAt || 0}` : /^https:/.test(x.cover || '') ? x.cover : `${SITE}/icons/share-1200x630.jpg`;
  const ld = { '@context': 'https://schema.org', '@type': KIND[kind][3], name: x.title, description: String(x.desc || desc).slice(0, 500), image: img, ...(kind === 'c' ? { provider: { '@type': 'Organization', name: 'Orbit Academy', url: SITE } } : {}), offers: { '@type': 'Offer', price, priceCurrency: 'BDT', url: `${SITE}/${kind}/${id}` } };
  res.type('html').send(`<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | Orbit Academy</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE}/${kind}/${id}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Orbit Academy"><meta property="og:locale" content="bn_BD">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}/${kind}/${id}"><meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<link rel="preload" href="/item/${kind}/${id}.json" as="fetch" crossorigin="anonymous"><script src="/js/go.js" data-to="${esc(to)}" defer></script></head>
<body style="font-family:sans-serif;max-width:520px;margin:30px auto;padding:0 16px;text-align:center">
<h1 style="font-size:1.3rem">${esc(x.title)}</h1><p>${esc(desc)}</p><p><a href="${esc(to)}">${KIND[kind][2]}টি দেখুন →</a></p></body></html>`);
}
async function shareImage(res, kind, id, field = 'cover') {
  const x = await item(kind, id);
  const [f, n] = String(field).split('.');
  const raw = x && (n === undefined ? x[f] : (x[f] || [])[Number(n)]);
  const m = x && /^[a-zA-Z]{1,30}$/.test(f) && String(raw || '').match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) { res.redirect(302, '/icons/share-1200x630.jpg'); return; }
  res.set('Cache-Control', 'public, max-age=86400').type(m[1]).send(Buffer.from(m[2], 'base64'));
}

// a record's pictures (stored inside it) are given as addresses, so the data itself stays small
function pictures(kind, id, x) {
  const out = { ...x };
  const url = (f) => `/og/${kind}/${id}.jpg?f=${f}&v=${x.updatedAt || 0}`;
  for (const [k, v] of Object.entries(x)) {
    if (typeof v === 'string' && v.startsWith('data:image/')) out[k] = url(k);
    else if (Array.isArray(v) && v.some((s) => typeof s === 'string' && s.startsWith('data:image/'))) out[k] = v.map((s, i) => (typeof s === 'string' && s.startsWith('data:image/') ? url(`${k}.${i}`) : s));
  }
  return out;
}
// /item/c/ID.json and /item/b/ID.json: one course or book for a visitor's page (from an ad, mostly)
async function itemJson(kind, id) {
  return cached(`item:${kind}:${id}`, async () => {
    const x = await item(kind, id);
    if (!x) return null;
    const out = { item: pictures(kind, id, { id, ...x }) };
    if (kind === 'c') {
      const rv = await getFirestore().collection('courseReviews').where('cid', '==', id).limit(200).get();
      out.reviews = rv.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => !r.hidden);
    }
    return JSON.stringify(out);
  });
}

// ---------- /start.json: everything a visitor's home page shows, in one small answer that the CDN keeps,
// so a new visitor does not wait for the database. Pictures stay out of it (they come by address). ----------
async function start() {
  return cached('start', async () => {
    const db = getFirestore();
    const [app, idx, cs, ps] = await Promise.all([docData('config/app'), docData('index/main'), db.collection('courses').where('published', '==', true).get(), db.collection('products').where('published', '==', true).get()]);
    const pic = (kind, id, x) => (String(x.cover || '').startsWith('data:image/') ? `/og/${kind}/${id}.jpg?v=${x.updatedAt || 0}` : /^https:/.test(x.cover || '') ? x.cover : '');
    const pick = (x, keys) => Object.fromEntries(keys.filter((k) => x[k] !== undefined).map((k) => [k, x[k]]));
    const courses = cs.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => !x.demo).map((x) => ({
      ...pick(x, ['id', 'title', 'subject', 'level', 'type', 'badge', 'teacher', 'price', 'mrp', 'salePrice', 'saleUntil', 'flashPrice', 'flashHours', 'billing', 'accessUntil', 'createdAt', 'lessonsCount', 'inBundles']),
      teacherBio: String(x.teacherBio || '').split('\n')[0].slice(0, 120),
      outline: (x.outline || []).map((s) => ({ l: ((s && s.l) || []).map((l) => ({ ...(l.p ? { p: 1 } : {}), ...(l.q ? { q: 1 } : {}) })) })),
      cover: pic('c', x.id, x),
    }));
    const products = ps.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => !x.demo).map((x) => ({
      ...pick(x, ['id', 'title', 'author', 'type', 'price', 'mrp', 'salePrice', 'saleFrom', 'saleUntil', 'featured', 'createdAt', 'stock', 'subject', 'level', 'pairs', 'includes', 'preorder', 'published', 'publisher', 'freeDays', 'sold', 'subDays', 'release', 'previewCount']),
      cover: pic('b', x.id, x),
    }));
    const index = Object.fromEntries(Object.entries((idx && idx.chapters) || {}).map(([k, v]) => [k, { count: (v && v.count) || 0 }]));
    return JSON.stringify({ at: Date.now(), settings: app || {}, index, courses, products });
  });
}

exports.seo = onRequest({ region: 'asia-south1', maxInstances: 2, invoker: 'public' }, async (req, res) => {
  try {
    let path = req.path;
    res.set('Cache-Control', 'public, max-age=600');
    if (path === '/sitemap.xml') { res.type('application/xml').send(await sitemap()); return; }
    if (path === '/start.json') { res.set('Cache-Control', 'public, max-age=60, s-maxage=300').type('application/json').send(await start()); return; }
    const share = path.match(/^\/(c|b)\/([\w-]+)\/?$/);
    if (share) { await sharePage(req, res, share[1], share[2]); return; }
    const pic = path.match(/^\/og\/(c|b)\/([\w-]+)\.jpg$/);
    if (pic) { await shareImage(res, pic[1], pic[2], String(req.query.f || 'cover')); return; }
    const one = path.match(/^\/item\/(c|b)\/([\w-]+)\.json$/);
    if (one) {
      const body = await itemJson(one[1], one[2]);
      if (!body) { res.status(404).set('Cache-Control', 'public, max-age=60').type('application/json').send('null'); return; }
      res.set('Cache-Control', 'public, max-age=60, s-maxage=300').type('application/json').send(body);
      return;
    }
    // one address for each page: /classes/... ends with a slash, /about and /contact do not
    const want = path.startsWith('/classes') ? path.replace(/\/*$/, '/') : path.replace(/(.)\/+$/, '$1');
    if (want !== path) { res.redirect(301, want); return; }
    const html = await build(path);
    if (html) res.type('html').send(html);
    else res.status(404).type('html').send('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><p>পাতাটি পাওয়া যায়নি। <a href="/classes/">সব বিষয়</a></p>');
  } catch (e) {
    console.error('seo', e);
    res.status(500).set('Cache-Control', 'no-store').type('text').send('error');
  }
});
