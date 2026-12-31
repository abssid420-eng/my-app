// The partner's own link for every product on sale: the price, what one sale earns them, copy and share.
// Whoever opens such a link on any page is remembered for 7 days on that device (js/coupon.js clickOf).
import { $, $$, esc, ic, toast } from './ui.js';
import { isEn } from './i18n.js';
import { effective } from './coupon.js';
import { priceNow } from './course-data.js';
import { tk } from './partner.js';

const L = (bn, en) => (isEn() ? en : bn);
const HM = { 'set-all': ['পুরো সেট: ৪টি বই', 'Full set: 4 books'], 'set-main': ['দুই পত্রের মূল বই', 'Main books, both papers'], 'set-hm1': ['১ম পত্র: মূল বই + সমাধান', '1st Paper: main + solutions'], 'set-hm2': ['২য় পত্র: মূল বই + সমাধান', '2nd Paper: main + solutions'],
  hm1: ['১ম পত্র মূল বই', '1st Paper main book'], hm2: ['২য় পত্র মূল বই', '2nd Paper main book'], 'hm1-sol': ['১ম পত্র সমাধান বই', '1st Paper solutions'], 'hm2-sol': ['২য় পত্র সমাধান বই', '2nd Paper solutions'],
  'hm1-course': ['উচ্চতর গণিত ১ম পত্র কোর্স', 'Higher Math 1st Paper course'], 'hm2-course': ['উচ্চতর গণিত ২য় পত্র কোর্স', 'Higher Math 2nd Paper course'] };
const KINDS = [['bv', 'বাংলা ভার্সন', 'Bangla Version'], ['ev', 'English Version', 'English Version'], ['c', 'কোর্স', 'Courses']];
export const nameOf = (p) => { const x = HM[p.id.replace(/-(bv|ev)$/, '')]; return x ? L(...x) : p.title; };
let kept = null; // { at, list }: the same list while the tabs are changed

export async function load(S) {
  if (kept && Date.now() - kept.at < 300000) return kept.list;
  const [ps, cs] = await Promise.all(['products', 'courses'].map((c) => S.listCached(c, 'published', true)));
  const pic = (x) => (/^(https:|img\/|data:image\/)/.test(x.cover || '') ? x.cover : '');
  const list = [
    ...ps.filter((p) => !p.hidden && !p.demo && p.type !== 'course' && !(p.courses || []).length).map(effective).map((p) => ({ id: p.id, title: p.title, price: Number(p.price) || 0, mrp: Math.max(Number(p.mrp) || 0, Number(p.price) || 0), kind: /-ev$/.test(p.id) ? 'ev' : 'bv', path: `/b/${p.id}`, img: pic(p) })),
    ...cs.filter((c) => !c.demo).map((c) => ({ id: c.id, title: c.title, price: priceNow(c), kind: 'c', path: `/c/${c.id}`, img: pic(c) })),
  ].filter((p) => p.price > 0).sort((a, b) => b.price - a.price);
  kept = { at: Date.now(), list };
  return list;
}
// any page of our site → the same page with the partner's code; '' when it is not our page
export function ownLink(raw, code) {
  let u; try { u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`); } catch { return ''; }
  if (![location.host, 'orbitacademyonline.com', 'www.orbitacademyonline.com'].includes(u.host)) return '';
  const h = u.hash.split('?')[0]; const m = h.match(/^#\/(book|course)\/([\w-]+)/);
  const path = m ? `/${m[1] === 'book' ? 'b' : 'c'}/${m[2]}` : u.pathname;
  return `${location.origin}${path}?c=${code}${m ? '' : h}`;
}

// ready-made messages: the partner's code and link are already in them
const MSG = (b, url) => L([
  ['পড়াশোনার গ্রুপে', `HSC উচ্চতর গণিতের জন্য আলাদা আলাদা বই না কিনে কম্বাইন্ড বুকটা দেখতে পারো। ছয়টা জনপ্রিয় বইয়ের অঙ্ক টাইপ ধরে এক জায়গায়, সাথে পূর্ণ সমাধান বই।\nদাম আর ভেতরের পাতা: ${url}\nঅর্ডারে আমার কোড ${b.code} দিও। (আমি Orbit Academy-র পার্টনার)`],
  ['পরিচিত কাউকে', `তোমার উচ্চতর গণিতের বই কেনা হয়েছে? না হলে এটা দেখো: ${url}\nদুই পত্রের মূল বই আর সমাধান। বই হাতে পেয়ে টাকা দেওয়া যায়।\nকোড ${b.code}। কিছু জানতে চাইলে আমাকে লিখো। (আমি তাদের পার্টনার)`],
  ['শিক্ষক বা কোচিংয়ে', `আসসালামু আলাইকুম স্যার, আমি Orbit Academy-র পার্টনার ${b.name}। HSC উচ্চতর গণিতের কম্বাইন্ড বুকটা আপনার ব্যাচের কাজে লাগতে পারে। ৬৩টি অনুশীলনী টাইপ ধরে সাজানো, বোর্ড ও ভর্তি পরীক্ষার প্রশ্নসহ।\nভেতরের পাতা: ${url}\nচাইলে একটা কপি এনে দেখাতে পারি।`],
], [
  ['For a study group', `Before you buy several HSC Higher Math books, have a look at the Combined Book: the sums of six popular books, sorted by type, with full solutions.\nPrices and sample pages: ${url}\nUse my code ${b.code}. (I am an Orbit Academy partner.)`],
  ['For someone you know', `Have you bought your Higher Math books? If not, see this: ${url}\nMain and solution books for both papers, and you pay on delivery.\nMy code is ${b.code}. Ask me anything. (I am their partner.)`],
  ['For a teacher or coaching centre', `Hello Sir, I am ${b.name}, a partner of Orbit Academy. The HSC Higher Math Combined Book may help your batch: 63 exercises sorted by type, with board and admission questions.\nSample pages: ${url}\nI can bring you a copy to look at.`],
]);

export async function drawProducts(el, { S, b, view, share }) {
  let list;
  try { list = await load(S); } catch { el.innerHTML = `<section class="card"><p>${L('পণ্যের তালিকা আনা গেল না। ইন্টারনেট দেখে আবার এই ট্যাবে আসুন।', 'The products could not be loaded. Check your internet and open this tab again.')}</p></section>`; return; }
  if (!b.course) list = list.filter((p) => p.kind !== 'c'); // courses are not in this partner's deal
  const kinds = KINDS.filter(([k]) => list.some((p) => p.kind === k));
  const draw = () => {
    const k = kinds.some((x) => x[0] === view.pk) ? view.pk : (kinds[0] || [])[0];
    el.innerHTML = `<section class="pt-hd pl-all"><div><small>${L('সবচেয়ে সহজ', 'Easiest')}</small><h2>${L('এক লিংকে সব প্যাকেজ', 'Every package in one link')}</h2><p>${L('উচ্চতর গণিত কম্বাইন্ড বুকের অর্ডারের পাতা খোলে।', 'Opens the order page of the Higher Math Combined Book.')}</p><button type="button" class="pt-b gold" data-p="">${ic('share')} ${L('লিংক নিন', 'Get the link')}</button></div><span class="pl-bk"><img src="bookprev/hm2-bv/cover-s.jpg" alt=""><img src="bookprev/hm1-bv/cover-s.jpg" alt=""></span></section>
    <section class="pl-list"><div class="pt-h"><h3>${L('পণ্য ধরে লিংক', 'A link for each product')}</h3></div>
      ${kinds.length > 1 ? `<div class="pt-tabs">${kinds.map(([x, n, e]) => `<button type="button" data-pk="${x}" aria-pressed="${x === k}">${L(n, e)}</button>`).join('')}</div>` : ''}
      <ul class="pt-prods">${list.filter((p) => p.kind === k).map((p) => `<li class="card">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" class="${p.kind === 'c' ? 'w' : ''}">` : `<i>${ic(p.kind === 'c' ? 'video' : 'book')}</i>`}<b>${esc(nameOf(p))}</b><small>${tk(p.price)}</small><em>${L(`আপনার ${tk(Math.floor((p.price * b.pct) / 100))}`, `You earn ${tk(Math.floor((p.price * b.pct) / 100))}`)}</em><button type="button" class="pt-b soft" data-p="${esc(p.id)}">${ic('share')} ${L('লিংক', 'Link')}</button></li>`).join('') || `<li>${L('এখন কোনো পণ্য নেই।', 'No products now.')}</li>`}</ul></section>
    ${b.code ? `<section class="card pt-kit"><h3>${L('পাঠানোর মতো লেখা', 'Ready to send')}</h3>${MSG(b, `${location.origin}/hm?c=${b.code}`).map(([t, x], i) => `<details><summary>${esc(t)}</summary><p>${esc(x).replace(/\n/g, '<br>')}</p><div class="pt-acts"><button type="button" class="pt-b soft" data-mc="${i}">${ic('copy')} ${L('কপি', 'Copy')}</button><a class="pt-b soft" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(x)}">${ic('chat')} WhatsApp</a></div></details>`).join('')}</section>` : ''}
    <form class="card pt-form pt-make"><h3>${L('অন্য পাতার লিংক তৈরি করুন', 'Make a link for any other page')}</h3><label>${L('Orbit Academy-র যেকোনো পাতার ঠিকানা', 'Address of any Orbit Academy page')}<input name="u" type="text" inputmode="url" autocomplete="off" placeholder="orbitacademyonline.com/…"></label><button class="pt-b soft">${L('লিংক তৈরি করুন', 'Make my link')}</button></form>`;
    $$('[data-mc]', el).forEach((x) => { x.onclick = async () => { const t = MSG(b, `${location.origin}/hm?c=${b.code}`)[Number(x.dataset.mc)][1]; try { await navigator.clipboard.writeText(t); toast(L('কপি হয়েছে', 'Copied'), 'ok'); } catch { toast(t); } }; });
    $$('[data-pk]', el).forEach((x) => { x.onclick = () => { view.pk = x.dataset.pk; draw(); }; });
    $$('[data-p]', el).forEach((x) => { x.onclick = () => { const p = list.find((y) => y.id === x.dataset.p); share(0, p ? { url: `${location.origin}${p.path}?c=${b.code}`, name: nameOf(p) } : null); }; });
    $('.pt-make', el).onsubmit = (e) => { e.preventDefault(); if (b.pending) { share(0); return; } const url = ownLink(e.target.elements.u.value, b.code); if (!url) { toast(L('Orbit Academy-র পাতার লিংক দিন', 'Give the link of an Orbit Academy page'), 'bad'); return; } share(0, { url, name: '' }); };
  };
  draw();
}
