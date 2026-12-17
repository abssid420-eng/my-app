// Information pages (about, contact, terms, refund ...). The owner edits them in the admin panel;
// until a page is published, visitors do not see it. Saved as config/page_{id}; the shared facts and
// the list of published pages are in config/siteinfo.
import { esc, ic, toBn } from './ui.js';
import { ORG, CONTACT_KEYS, applyContact, paintContact, waLink } from './config.js';

const DRAFT = {
  about: ['আমাদের সম্পর্কে', `Orbit Academy সাভারের একটি শিক্ষা প্রতিষ্ঠান। ২০২৪ সাল থেকে আমরা HSC ও SSC শিক্ষার্থীদের অফলাইন ক্লাস নিচ্ছি। এই ওয়েবসাইট আমাদের অনলাইন প্ল্যাটফর্ম।

## আমরা কী দিই
- অধ্যায়ভিত্তিক MCQ প্র্যাকটিস ও ব্যাখ্যা
- মডেল টেস্ট ও প্রোগ্রেসের হিসাব
- অনলাইন কোর্স ও ভিডিও ক্লাস
- বই ও শিক্ষা উপকরণ

## আমাদের লক্ষ্য
[আপনার ভাষায় ২-৩ লাইন]

## শিক্ষক
[শিক্ষকদের নাম, বিষয় ও অভিজ্ঞতা]`],
  contact: ['যোগাযোগ', `যেকোনো প্রশ্ন বা সমস্যায় আমাদের জানাও।

## ঠিকানা
{ঠিকানা}

## ফোন ও WhatsApp
{ফোন}

## ইমেইল
{ইমেইল}

## খোলা থাকে
{সময়}`],
  terms: ['ব্যবহারের শর্ত', `এই ওয়েবসাইট বা অ্যাপ ব্যবহার করলে নিচের শর্তগুলো প্রযোজ্য।

## অ্যাকাউন্ট
- সঠিক নাম ও নিজের মোবাইল নম্বর দিতে হবে।
- একটি অ্যাকাউন্ট একজনের, একসাথে একটি ডিভাইসে চলে।
- পাসওয়ার্ড গোপন রাখার দায়িত্ব ব্যবহারকারীর।

## পেমেন্ট
- সব দাম বাংলাদেশি টাকায়।
- সাবস্ক্রিপশনে প্র্যাকটিসের অধ্যায় ও মডেল টেস্ট খোলে। কোর্স, বই ও লাইভ ক্লাস আলাদা।
- ওয়ালেটের গিফট বা বোনাস টাকা শুধু ডিজিটাল পণ্যে খরচ করা যায়।
- অরবিট জেম শুধু খেলার জন্য। পড়ে পাওয়া যায় বা কেনা যায়; টাকায় ফেরত, তোলা বা অন্যকে পাঠানো যায় না।

## কনটেন্ট
আমাদের প্রশ্ন, ব্যাখ্যা, ভিডিও ও শিট অনুমতি ছাড়া কপি, বিক্রি বা শেয়ার করা যাবে না।

## অ্যাকাউন্ট বন্ধ
শর্ত ভাঙলে আমরা অ্যাকাউন্ট সাময়িক বা স্থায়ীভাবে বন্ধ করতে পারি।

সর্বশেষ আপডেট: [তারিখ]`],
  refund: ['রিফান্ড ও রিটার্ন পলিসি', `## কোর্স ও সাবস্ক্রিপশন
ডিজিটাল পণ্য কেনার [কত] দিনের মধ্যে, ব্যবহার শুরু না হলে, টাকা ফেরত চাওয়া যাবে।

## বই
- ভুল, ছেঁড়া বা ত্রুটিপূর্ণ বই পেলে [কত] দিনের মধ্যে জানালে বদলে দেওয়া হবে।
- পড়া বা দাগ দেওয়া বই ফেরত নেওয়া হয় না।

## ওয়ালেট
ভুলে বেশি টাকা পাঠালে চেক করে ফেরত দেওয়া হবে।

## টাকা ফেরত
অনুমোদনের পর [কত] কর্মদিবসের মধ্যে একই মাধ্যমে টাকা পাঠানো হবে।

যোগাযোগ: {ফোন}`],
  delivery: ['ডেলিভারি পলিসি', `## বই ও উপকরণ
- কুরিয়ারে সারা বাংলাদেশে পাঠানো হয়।
- ঢাকার ভেতরে [কত] দিন, বাইরে [কত] দিন।
- ডেলিভারি চার্জ অর্ডারের সময় দেখানো হয়।

## ডিজিটাল পণ্য
কোর্স ও সাবস্ক্রিপশন পেমেন্ট নিশ্চিত হলে সাথে সাথে অ্যাকাউন্টে চালু হয়।`],
  privacy: ['প্রাইভেসি পলিসি', `## কী তথ্য নিই
নাম, মোবাইল নম্বর, ইমেইল (দিলে), পড়ার প্রোগ্রেস আর অর্ডারের ঠিকানা।

## কেন নিই
অ্যাকাউন্ট চালানো, পণ্য পৌঁছানো, রেজাল্ট দেখানো আর দরকারি খবর জানানোর জন্য।

## কার সাথে শেয়ার হয়
- ডেলিভারির জন্য কুরিয়ার
- পেমেন্টের জন্য পেমেন্ট গেটওয়ে
- SMS পাঠাতে SMS সেবাদাতা
- সাইট চালাতে Google Firebase
- অ্যাডের ফল মাপতে Meta Pixel

আমরা তোমার তথ্য বিক্রি করি না।

## তোমার অধিকার
তথ্য দেখা, ঠিক করা বা মুছে ফেলার জন্য আমাদের জানাও: {ফোন}`],
  faq: ['সাধারণ প্রশ্ন', `## অ্যাকাউন্ট কীভাবে খুলব?
"নতুন অ্যাকাউন্ট" চেপে নাম, মোবাইল নম্বর ও পাসওয়ার্ড দাও, তারপর SMS-এর কোড বসাও।

## পাসওয়ার্ড ভুলে গেলে?
লগইন পাতার "পাসওয়ার্ড ভুলে গেছি" চাপো।

## টাকা কীভাবে যোগ করব?
ওয়ালেট পাতায় অঙ্ক লিখে "পেমেন্ট করো" চাপো। বিকাশ, নগদ বা কার্ডে দিলে টাকা সাথে সাথে যোগ হয়।

## প্ল্যান কিনলে কী খুলবে?
সব বিষয়ের প্র্যাকটিসের অধ্যায় ও মডেল টেস্ট।`],
};
export const PAGE_IDS = Object.keys(DRAFT);
export const draftOf = (id) => ({ title: DRAFT[id][0], body: DRAFT[id][1], images: [], published: false });
export const titleOf = (id) => (DRAFT[id] || [id])[0];
export const hasBlanks = (text) => /\[[^\]]{1,60}\]/.test(String(text || ''));

// plain text: "## " a heading, "- " a list line, an empty line a new paragraph. Everything is escaped.
export function bodyHtml(body) {
  return String(body || '').replace(/\r/g, '').split(/\n{2,}/).map((block) => {
    let html = '';
    let list = [];
    let para = [];
    const flush = () => {
      if (list.length) { html += `<ul>${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`; list = []; }
      if (para.length) { html += `<p>${para.map(esc).join('<br>')}</p>`; para = []; }
    };
    for (const line of block.split('\n')) {
      if (line.startsWith('## ')) { flush(); html += `<h3>${esc(line.slice(3))}</h3>`; } else if (line.startsWith('- ')) { if (para.length) flush(); list.push(line.slice(2)); } else if (line.trim()) { if (list.length) flush(); para.push(line); }
    }
    flush();
    return html;
  }).join('');
}

let info = null;
export async function siteInfo(S, fresh = false) {
  if (!info || fresh) {
    info = (await S.getOne('config', 'siteinfo').catch(() => null)) || {};
    const values = { ...(info.contact || {}), email: info.email || '' };
    applyContact(values);
    try { localStorage.setItem('orbit_contact', JSON.stringify(Object.fromEntries(CONTACT_KEYS.map((k) => [k, ORG[k]])))); } catch (e) { /* private mode */ }
    paintContact();
  }
  return info;
}

const HERO_LINE = () => ({ about: 'HSC ও SSC-এর প্রস্তুতি, সাভার থেকে সারা দেশে', contact: `আমরা ${ORG.hours} আছি` });
const tiles = () => [
  ['phone', 'কল করো', `tel:+88${ORG.phone}`],
  ['mail', 'ইমেইল', ORG.email && `mailto:${ORG.email}`],
  ['pin', 'ম্যাপ', ORG.map],
  ['users', 'Facebook', ORG.facebook],
  ['video', 'YouTube', ORG.youtube],
].filter((t) => t[2]);
// words in a page's text that always show the current contact details
export const fill = (text) => {
  const v = { 'ফোন': toBn(ORG.phone), 'হোয়াটসঅ্যাপ': toBn(ORG.whatsapp), 'ইমেইল': ORG.email || '[ইমেইল]', 'ঠিকানা': ORG.address, 'সময়': ORG.hours };
  return String(text || '').replace(/\{([^{}]{1,20})\}/g, (m, k) => v[k] || m);
};// real numbers from the question bank: they grow on their own as questions are added
async function showStats(S, el) {
  const idx = await S.getIndex().catch(() => null);
  if (!el || !idx) return;
  const keys = Object.keys(idx);
  const n = [keys.reduce((a, k) => a + (idx[k].count || 0), 0), new Set(keys.map((k) => k.split('.')[0])).size, new Set(keys.map((k) => k.split('.')[0].split('_').slice(0, 2).join('_'))).size];
  if (!n[0]) return;
  el.innerHTML = ['MCQ প্রশ্ন', 'অধ্যায়', 'বিষয়'].map((l, i) => `<span><b>${toBn(n[i])}</b>${l}</span>`).join('');
  el.hidden = false;
}

export async function renderPage(S, root, id, { setTop, staff = false }) {
  if (!DRAFT[id]) { root.innerHTML = '<div class="card">পাতাটি পাওয়া যায়নি।</div>'; return; }
  const saved = await S.getOne('config', `page_${id}`).catch(() => null);
  const page = saved || draftOf(id);
  const site = await siteInfo(S);
  if (!page.published && !staff) { root.innerHTML = '<div class="card muted">পাতাটি শিগগিরই আসছে।</div>'; return; }
  setTop(page.title || titleOf(id), true);
  const head = `<header class="doc-hero"><img src="icons/logo-192.png" alt=""><h1>${esc(page.title || titleOf(id))}</h1>${HERO_LINE()[id] ? `<p>${esc(HERO_LINE()[id])}</p>` : ''}</header>`;
  // each "## " part gets its own card
  const cards = fill(page.body).replace(/\r/g, '').split(/\n(?=## )/).filter((s) => s.trim()).map((s) => `<section class="card doc-body">${bodyHtml(s)}</section>`).join('');
  const pics = (page.images || []).map((src) => (/^(data:image\/|https:\/\/)/.test(src) ? `<img class="doc-img" src="${esc(src)}" alt="">` : '')).join('');
  root.innerHTML = `<article class="doc">
    ${page.published ? '' : '<div class="card demo-note small">ড্রাফট — শুধু আপনি দেখছেন। অ্যাডমিন থেকে পাবলিশ করলে সবাই দেখবে।</div>'}
    ${head}
    ${id === 'contact' || id === 'about' ? `<a class="wa-big" href="${waLink()}" target="_blank" rel="noopener">${ic('chat')}<span><b>WhatsApp-এ মেসেজ দাও</b><small>চাপলেই সরাসরি আমাদের ইনবক্স · ${toBn(ORG.whatsapp)}</small></span></a>` : ''}
    ${id === 'about' ? '<div class="doc-stats" id="docStats" hidden></div>' : ''}
    ${id === 'contact' ? `<nav class="doc-acts">${tiles().map(([ico, label, href]) => `<a href="${esc(href)}" ${href.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}><span>${ic(ico)}</span><b>${label}</b></a>`).join('')}</nav>` : ''}
    ${pics}
    ${cards}
    ${id === 'about' ? '<a class="btn block big" href="#/">প্র্যাকটিস শুরু করো</a>' : ''}
    ${id === 'faq' || id === 'refund' ? '<a class="btn block big ghost" href="#/page/contact">আরও প্রশ্ন? যোগাযোগ করো</a>' : ''}
  </article>`;
  if (id === 'about') showStats(S, root.querySelector('#docStats'));
  footer(root.querySelector('.doc'), site);
}

// links to the published pages, the company facts and the payment methods, under any page
export function footer(el, site) {
  if (!el) return;
  el.querySelector(':scope > .site-foot')?.remove();
  const live = PAGE_IDS.filter((p) => (site.published || []).includes(p));
  const banner = /^(data:image\/|https:\/\/)/.test(site.banner || '') ? `<img class="pay-banner" src="${esc(site.banner)}" alt="পেমেন্ট মাধ্যম">` : '';
  // the first page has its own footer with the contact details: only add what it does not have
  const own = !!el.querySelector(':scope > .lp-foot2');
  if (own && !live.length && !banner && !site.licence) return;
  el.insertAdjacentHTML('beforeend', `<footer class="site-foot">
    ${live.length ? `<nav>${live.map((p) => `<a href="#/page/${p}">${titleOf(p)}</a>`).join('')}</nav>` : ''}
    ${banner}
    <small>${[site.licence ? `ট্রেড লাইসেন্স: ${esc(site.licence)}` : '', site.email && !own ? `${ic('mail')} ${esc(site.email)}` : ''].filter(Boolean).join(' · ')}</small>
    ${own ? '' : `<small>© ${new Date().getFullYear()} Orbit Academy</small>`}</footer>`);
}
