// Small windows of the partner's dashboard: one order with its sum, "this order is mine", a sample book for a
// video, and the picture with the code and a QR to post. The server part is functions/partnerhelp.js.
import { $, $$, esc, ic, toast, toBn, modal, confirmBox } from './ui.js';
import { isEn } from './i18n.js';
import { tk, day, stateName } from './partner.js';
import { nameOf } from './partner-products.js';

const L = (bn, en) => (isEn() ? en : bn);
const N = (n) => (isEn() ? String(n) : toBn(n));
const bn = (s) => /[\u0980-\u09FF]/.test(s || '');
const HST = { claim: { new: ['দেখা হচ্ছে', 'Being checked'], yes: ['আপনার নামে যোগ হয়েছে', 'Added to you'], no: ['যোগ হয়নি', 'Not added'] }, sample: { new: ['দেখা হচ্ছে', 'Being checked'], yes: ['বই পাঠানো হচ্ছে', 'On its way'], no: ['এবার হয়নি', 'Not this time'] } };

export const helpList = (b, type) => { const l = (b.helps || []).filter((h) => h.type === type).slice(0, 5); return l.length ? `<ul class="ph-l">${l.map((h) => `<li><span><b>${type === 'claim' ? esc(h.phone) : esc(h.item)}</b><small>${day(h.at)}${h.why ? ` · ${esc(h.why)}` : ''}</small></span><em class="h-${h.st}">${L(...HST[type][h.st])}</em></li>`).join('')}</ul>` : ''; };

// one order: what was bought, how the commission was worked out, where it is now
export function orderSheet(r, { admin, act }) {
  const at = r.st === 'lost' ? -1 : ['new', 'sent', 'done'].indexOf(r.st); const sum = r.items.reduce((a, i) => a + i.price * i.qty, 0);
  const course = r.items.length && r.items.every((i) => /^course:/.test(i.id));
  const by = r.ad ? L('Orbit-এর বিজ্ঞাপনে আপনার ভিডিও থেকে', 'From Orbit’s ad with your video') : r.by === 'link' ? L('আপনার লিংকে ঢুকে', 'By your link') : r.by === 'claim' ? L('আপনার জানানোর পর যাচাই করে', 'Added after you told us') : r.by === 'hand' ? L('আপনি ক্রেতার হয়ে অর্ডার দিয়েছেন', 'You ordered for the buyer') : L('আপনার প্রোমো কোডে', 'By your promo code');
  const up = r.up ? L(` (${[r.up.m ? `মাসের ধাপে +${N(r.up.m)}` : '', r.up.b ? `অফারে +${N(r.up.b)}` : ''].filter(Boolean).join(', ')})`, ` (${[r.up.m ? `month’s step +${r.up.m}` : '', r.up.b ? `offer +${r.up.b}` : ''].filter(Boolean).join(', ')})`) : '';
  const md = modal(`<div class="pt pt-in po" data-notr><small>${day(r.at)}</small><h2>${isEn() && bn(r.who) ? 'Student' : esc(r.who)}${r.area && !(isEn() && bn(r.area)) ? `, ${esc(r.area)}` : ''}</h2>
    ${at < 0 ? `<p class="pt-warn">${ic('undo')} ${L('অর্ডারটা বাতিল বা ফেরত হয়েছে, তাই কমিশন নেই।', 'The order was cancelled or returned, so there is no commission.')}</p>` : course ? '' : `<ol class="po-way">${[['new', 'cart'], ['sent', 'truck'], ['done', 'checkCircle']].map(([k, i], n) => `<li class="${n <= at ? 'on' : ''}">${ic(i)}<small>${stateName(k)}</small></li>`).join('')}</ol>`}
    <div class="pt-led">${r.items.map((i) => `<div><span>${esc(nameOf({ id: i.id.replace(/^course:/, ''), title: i.title }))}${/-ev$/.test(i.id) ? ' (English Version)' : ''}${i.qty > 1 ? ` × ${N(i.qty)}` : ''}</span><b>${tk(i.price * i.qty)}</b></div>`).join('')}
      ${sum - r.base > 0 ? `<div><span>${L('কোডের ছাড়', 'Discount of the code')}</span><b>−${tk(sum - r.base)}</b></div>` : ''}
      <div><span>${L('কমিশনের হার', 'Commission rate')}${up}</span><b>${N(r.pct)}%</b></div><div class="sum"><span>${L('আপনার কমিশন', 'Your commission')}</span><b>${r.st === 'lost' ? tk(0) : tk(r.amt)}</b></div></div>
    <p class="pt-tip">${by}${r.v ? L(`, ভিডিও ${N(r.v)}`, `, video ${r.v}`) : ''}। ${L('ডেলিভারি চার্জ এই হিসাবে নেই।', 'The delivery charge is not in this sum.')}</p>
    ${admin && r.sid ? `<button type="button" class="pt-b soft" id="poBack">${r.st === 'lost' ? 'ভুলে হয়েছে, কমিশন ফিরিয়ে দিন' : 'কোর্সের টাকা ফেরত দিয়েছি, কমিশন বাদ দিন'}</button>` : ''}</div>`.replace('। The delivery', '. The delivery'));
  const x = $('#poBack', md.el); if (x) x.onclick = async () => { if (!await confirmBox(r.st === 'lost' ? 'এই বিক্রির কমিশন আবার আয়ে যোগ করবেন?' : 'এই বিক্রির কমিশন পার্টনারের আয় থেকে বাদ দেবেন?', 'হ্যাঁ', 'না')) return; try { await act({ do: 'promoHelpSale', id: r.sid, back: r.st !== 'lost' }); md.close(); toast('সেভ হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); } };
}

const formWin = (html, send) => {
  const md = modal(`<form class="pt pt-in pt-form" data-notr novalidate>${html}</form>`); const f = $('form', md.el);
  f.onsubmit = async (e) => { e.preventDefault(); const go = $('button.navy', f); if (go.disabled) return; go.disabled = true; if (await send(Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()])))) md.close(); else go.disabled = false; };
};
export const claimForm = (run) => formWin(`<h2>${L('অর্ডারটা কি আপনার?', 'Is an order yours?')}</h2><p>${L('কেউ আপনার কথায় বই কিনেছে কিন্তু তালিকায় নেই? ক্রেতার নম্বর দিন, আমরা মিলিয়ে দেখব।', 'Someone bought because of you, but the order is not on your list? Give the buyer’s number and we will check.')}</p>
  <label>${L('ক্রেতার মোবাইল নম্বর', 'Buyer’s mobile number')}<input name="phone" type="tel" inputmode="tel" maxlength="16" placeholder="01XXXXXXXXX"></label><label>${L('কীভাবে জানলেন (ঐচ্ছিক)', 'How you know (optional)')}<input name="note" maxlength="300" placeholder="${L('যেমন ইনবক্সে বলেছে', 'e.g. they told me in a message')}"></label>
  <button class="pt-b navy">${L('জানান', 'Tell us')}</button><p class="pt-tip">${L('গত ৬০ দিনের অর্ডার, যেটায় অন্য পার্টনারের কোড বা লিংক নেই।', 'Orders of the last 60 days without another partner’s code or link.')}</p>`, (data) => run({ do: 'promoHelpClaim', data }, L('জানানো হয়েছে, আমরা দেখছি', 'Sent. We are checking')));
export const sampleForm = (b, run) => formWin(`<h2>${L('ভিডিওর জন্য বই চান', 'Ask for a book for your video')}</h2><p>${L('বই হাতে নিয়ে দেখালে ভিডিও বেশি বিশ্বাসযোগ্য হয়। আমরা দেখে জানাব।', 'A video is more convincing with the book in your hands. We will look at it and tell you.')}</p>
  <label>${L('কোন বই', 'Which book')}<select name="item">${[['পুরো সেট, বাংলা ভার্সন', 'Full set, Bangla Version'], ['পুরো সেট, English Version', 'Full set, English Version'], ['১ম পত্র মূল বই', '1st Paper main book'], ['২য় পত্র মূল বই', '2nd Paper main book']].map((x) => `<option value="${esc(x[0])}">${L(...x)}</option>`).join('')}</select></label>
  <div class="pt-2"><label>${L('নাম', 'Name')}<input name="name" maxlength="60" value="${esc((b.info || {}).full || b.name)}"></label><label>${L('মোবাইল', 'Mobile')}<input name="phone" type="tel" inputmode="tel" maxlength="16" value="${esc(b.phone || '')}"></label></div>
  <label>${L('জেলাসহ পুরো ঠিকানা', 'Full address with district')}<input name="address" maxlength="300"></label><label>${L('কী ভিডিও করবেন (ঐচ্ছিক)', 'What the video will be (optional)')}<input name="note" maxlength="300"></label><button class="pt-b navy">${L('অনুরোধ পাঠান', 'Send the request')}</button>`, (data) => run({ do: 'promoHelpSample', data }, L('অনুরোধ পাঠানো হয়েছে', 'Request sent')));

// ---------- the picture to post: the books, the code, a QR that opens the partner's own link ----------
const FONT = "'Hind Siliguri', 'Noto Sans Bengali', sans-serif";
const img = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
function fit(x, t, cx, y, w, size, weight = 700) { let s = size; for (; s > 20; s -= 2) { x.font = `${weight} ${s}px ${FONT}`; if (x.measureText(t).width <= w) break; } x.fillText(t, cx, y); }
// a book standing at an angle: front cover, a spine beside it, a shadow under it
function book(x, im, cx, base, w, turn) {
  const h = (w * im.height) / im.width; x.save(); x.translate(cx, base); x.transform(1, turn, 0, 1, 0, 0);
  x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(-w / 2 + 14, -h + 18, w + 12, h); x.fillStyle = '#e9e4d6'; x.fillRect(w / 2, -h + 6, 20, h - 8); x.fillStyle = '#c9c2ae'; for (let i = 4; i < 20; i += 4) x.fillRect(w / 2 + i, -h + 6, 1, h - 8);
  x.drawImage(im, -w / 2, -h, w, h); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(-w / 2 + 10, -h, 3, h); x.restore();
}
export async function poster(b, url, offer, tall) {
  const { ready } = await import('./cards.js'); const qrcode = await ready(); const ev = isEn() ? 'ev' : 'bv';
  const [a, c, d, e] = await Promise.all(['hm1', 'hm1-sol', 'hm2', 'hm2-sol'].map((k) => img(`bookprev/${k}-${ev}/cover.jpg`)));
  const W = 1080; const H = tall ? 1920 : 1350; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const y0 = tall ? 230 : 90; const shelf = tall ? 1090 : 800; const bw = tall ? 380 : 300;
  x.fillStyle = '#062b58'; x.fillRect(0, 0, W, H); x.fillStyle = '#febf32'; x.beginPath(); x.moveTo(0, shelf - 210); x.lineTo(W, shelf - 330); x.lineTo(W, H); x.lineTo(0, H); x.fill();
  x.fillStyle = '#febf32'; fit(x, L('HSC উচ্চতর গণিত', 'HSC Higher Math'), W / 2, y0, 900, 56); x.fillStyle = '#fff'; fit(x, L('কম্বাইন্ড বুক', 'Combined Book'), W / 2, y0 + 134, 980, 122);
  x.fillStyle = '#c4d6ee'; fit(x, L('ছয় বইয়ের অঙ্ক এক বইয়ে, সাথে পূর্ণ সমাধান', 'The sums of six books in one, fully solved'), W / 2, y0 + 208, 940, 42, 600);
  book(x, c, W * 0.2, shelf - 30, bw * 0.86, 0.05); book(x, e, W * 0.79, shelf - 30, bw * 0.86, -0.05); book(x, d, W * 0.61, shelf + 14, bw, -0.02); book(x, a, W * 0.39, shelf + 30, bw, 0.02);
  const top = shelf + 90; const ch = tall ? 440 : 390; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(70, top, W - 140, ch, 36); x.fill();
  const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(); const s = Math.floor(290 / n); const qx = W - 130 - s * n; const qy = top + (ch - s * n) / 2 - 18; x.fillStyle = '#000'; for (let r = 0; r < n; r += 1) for (let k = 0; k < n; k += 1) if (q.isDark(r, k)) x.fillRect(qx + k * s, qy + r * s, s, s);
  x.fillStyle = '#4a5568'; fit(x, L('স্ক্যান করে অর্ডার করো', 'Scan to order'), qx + (s * n) / 2, qy + s * n + 46, 330, 30, 600);
  const lx = (110 + qx - 40) / 2; const lw = qx - 160; x.fillStyle = '#4a5568'; fit(x, L('অর্ডারের সময় প্রোমো কোড', 'Promo code on your order'), lx, top + 92, lw, 38, 600);
  x.fillStyle = '#062b58'; fit(x, b.code, lx, top + 212, lw, 118, 800); x.strokeStyle = '#febf32'; x.lineWidth = 8; x.beginPath(); x.moveTo(lx - lw * 0.4, top + 242); x.lineTo(lx + lw * 0.4, top + 242); x.stroke();
  if (offer) { x.fillStyle = '#0f6b35'; fit(x, L(`পাবে ${offer}`, `Get ${offer}`), lx, top + 314, lw, 40, 700); }
  x.fillStyle = '#062b58'; fit(x, 'Orbit Academy · orbitacademyonline.com', W / 2, top + ch + (tall ? 96 : 62), 940, 36, 700);
  return cv;
}
// the partner's card for college visits: name, number, photo, a QR that opens their link
export async function card(b, url) {
  const { ready } = await import('./cards.js'); const qrcode = await ready(); const W = 1200; const H = 756; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.textBaseline = 'alphabetic';
  const ph = b.photo ? await img(b.photo).catch(() => null) : null;
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#062b58'; x.fillRect(0, 0, W, 190); x.fillStyle = '#febf32'; x.fillRect(0, 190, W, 14);
  x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = `800 72px ${FONT}`; x.fillText('Orbit Academy', 60, 96); x.fillStyle = '#febf32'; x.font = `700 38px ${FONT}`; x.fillText(L('স্বাধীন পার্টনার', 'Independent partner'), 60, 154);
  x.save(); x.beginPath(); x.roundRect(60, 256, 230, 230, 28); x.clip(); x.fillStyle = '#e8eef6'; x.fillRect(60, 256, 230, 230); if (ph) { const s = Math.min(ph.width, ph.height); x.drawImage(ph, (ph.width - s) / 2, (ph.height - s) / 2, s, s, 60, 256, 230, 230); } else { x.fillStyle = '#062b58'; x.textAlign = 'center'; x.font = `800 120px ${FONT}`; x.fillText([...new Intl.Segmenter('bn', { granularity: 'grapheme' }).segment(b.name)][0].segment, 175, 414); } x.restore();
  x.textAlign = 'left'; x.fillStyle = '#062b58'; fit(x, (b.info || {}).full || b.name, 326, 322, 470, 58, 800); x.fillStyle = '#4a5568'; fit(x, L('পার্টনার নম্বর', 'Partner number'), 326, 382, 470, 32, 600); x.fillStyle = '#062b58'; fit(x, `OA-${b.no}`, 326, 446, 470, 56, 800);
  x.fillStyle = '#4a5568'; x.font = `600 32px ${FONT}`; x.fillText(L('প্রোমো কোড', 'Promo code'), 60, 564); x.fillStyle = '#062b58'; fit(x, b.code, 60, 642, 720, 74, 800); x.fillStyle = '#4a5568'; fit(x, `orbitacademyonline.com${b.phone ? ` · ${b.phone}` : ''}`, 60, 706, 730, 32, 600);
  const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(); const s = Math.floor(320 / n); const qx = W - 60 - s * n; x.fillStyle = '#000'; for (let r = 0; r < n; r += 1) for (let k = 0; k < n; k += 1) if (q.isDark(r, k)) x.fillRect(qx + k * s, 262 + r * s, s, s);
  x.textAlign = 'center'; x.fillStyle = '#4a5568'; fit(x, L('স্ক্যান করে বই দেখুন', 'Scan to see the books'), qx + (s * n) / 2, 262 + s * n + 48, 330, 30, 600); x.strokeStyle = '#062b58'; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6);
  return cv;
}
export function posterWin(b, url, offer) {
  let tall = '1'; let blob = null;
  const md = modal(`<div class="pt pt-in ph-p" data-notr><h2>${L('শেয়ার করার ছবি', 'A picture to share')}</h2><div class="pt-seg big">${[[1, 'স্টোরি', 'Story'], [0, 'পোস্ট', 'Post'], ['c', 'আমার কার্ড', 'My card']].map(([k, n, e]) => `<button type="button" data-t="${k}">${L(n, e)}</button>`).join('')}</div><div class="ph-pic"><div class="spinner"></div></div>
    <button type="button" class="pt-b navy" id="phS" disabled>${ic('download')} ${L('ছবি সেভ করুন', 'Save the picture')}</button><button type="button" class="pt-b soft" id="phG" hidden>${ic('share')} ${L('সরাসরি শেয়ার', 'Share now')}</button></div>`);
  const draw = async () => {
    const t = tall; $$('[data-t]', md.el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.t === t)); $('#phS', md.el).disabled = true;
    try { const cv = t === 'c' ? await card(b, url) : await poster(b, url, offer, t === '1'); const bl = await new Promise((ok) => { cv.toBlob(ok, 'image/png'); }); if (t !== tall) return; blob = bl; const i = new Image(); i.alt = L(`${b.code} কোডের ছবি`, `Picture with the code ${b.code}`); i.src = URL.createObjectURL(blob); $('.ph-pic', md.el).replaceChildren(i); $('#phS', md.el).disabled = false; const f = new File([blob], 'orbit.png', { type: 'image/png' }); $('#phG', md.el).hidden = !(navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { $('.ph-pic', md.el).textContent = L('ছবিটা তৈরি করা গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'The picture could not be made. Check your internet and try again.'); }
  };
  $$('[data-t]', md.el).forEach((x) => { x.onclick = () => { tall = x.dataset.t; draw(); }; });
  $('#phS', md.el).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `orbit-${b.code}-${{ 1: 'story', 0: 'post', c: 'card' }[tall]}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  $('#phG', md.el).onclick = () => navigator.share({ files: [new File([blob], `orbit-${b.code}.png`, { type: 'image/png' })], text: url }).catch(() => { /* closed */ });
  draw();
}

// ---------- admin ----------
export function adminHelp(helps, news) {
  const row = (h) => `<article class="card pa-req"><div class="pa-hd"><h3>${h.type === 'claim' ? '"অর্ডারটা আমার"' : 'ভিডিওর জন্য বই'}</h3><span>${esc(h.who)}</span><code>${esc(h.code)}</code><small>${day(h.at)}</small></div>
    <p>${h.type === 'claim' ? `ক্রেতার নম্বর <b>${esc(h.phone)}</b>` : `<b>${esc(h.item)}</b><br>${esc(h.name)}, <a href="tel:${esc(h.phone)}">${esc(h.phone)}</a>, ${esc(h.address)}`}${h.note ? `<br><small>${esc(h.note)}</small>` : ''}</p>
    <div class="pa-act"><button class="btn small" data-hy="${esc(h.id)}">${ic('check')} ${h.type === 'claim' ? 'অর্ডার মিলিয়ে দেখুন' : 'বই পাঠাচ্ছি'}</button><button class="btn small ghost" data-hn="${esc(h.id)}">ফেরত দিন</button></div></article>`;
  return `${helps.length ? `<h3 class="pa-h">পার্টনারদের অনুরোধ (${toBn(helps.length)})</h3>${helps.map(row).join('')}` : ''}<div class="pa-news"><span>${ic('megaphone')} ${news ? `পার্টনারদের খবর: <b>${esc(news.text)}</b>` : 'পার্টনারদের ড্যাশবোর্ডে কোনো খবর দেখানো হচ্ছে না।'}</span><button class="btn small ghost" id="hpNews">${ic('edit')} খবর লিখুন</button></div>`;
}
export function wireAdminHelp(v, { S, helps, news, reload }) {
  const send = async (d, md) => { try { await S.battle(d); toast('সেভ হয়েছে', 'ok'); md.close(); reload(); } catch (e) { toast(e.message, 'bad'); } };
  const foot = (t) => `<div class="row-end"><button class="btn" id="hpG">${ic('check')} ${t}</button></div>`; const of = (id) => helps.find((h) => h.id === id);
  $('#hpNews', v).onclick = () => { const md = modal(`<h2>পার্টনারদের জন্য খবর</h2><p class="pa-note">সবার ড্যাশবোর্ডের ওপরে দেখাবে। খালি করে সেভ করলে সরে যাবে।</p><label class="field"><span>বাংলায়</span><textarea id="hpT" maxlength="400" rows="3">${esc(news ? news.text : '')}</textarea></label><label class="field"><span>English (ঐচ্ছিক)</span><textarea id="hpE" maxlength="400" rows="2">${esc(news ? news.en : '')}</textarea></label>${foot('সেভ')}`); $('#hpG', md.el).onclick = () => send({ do: 'promoHelpNews', data: { text: $('#hpT', md.el).value, en: $('#hpE', md.el).value } }, md); };
  $$('[data-hn]', v).forEach((x) => { x.onclick = () => { const md = modal(`<h2>অনুরোধ ফেরত দিন</h2><label class="field"><span>কারণ (পার্টনার দেখবেন)</span><input id="hpW" maxlength="200"></label>${foot('ফেরত দিন')}`); $('#hpG', md.el).onclick = () => send({ do: 'promoHelpSet', id: x.dataset.hn, st: 'no', data: { why: $('#hpW', md.el).value } }, md); }; });
  $$('[data-hy]', v).forEach((x) => { x.onclick = async () => {
    const h = of(x.dataset.hy);
    if (h.type === 'sample') { const md = modal(`<h2>${esc(h.item)} পাঠাচ্ছি</h2><p>নিজে কুরিয়ারে দিন। এখানে সেভ করলে পার্টনার খবর পাবেন।</p><label class="field"><span>ট্র্যাকিং বা কথা (ঐচ্ছিক)</span><input id="hpW" maxlength="200"></label>${foot('সেভ')}`); $('#hpG', md.el).onclick = () => send({ do: 'promoHelpSet', id: h.id, st: 'yes', data: { why: $('#hpW', md.el).value } }, md); return; }
    let l; try { l = (await S.battle({ do: 'promoHelpFind', id: h.id })).list; } catch (e) { toast(e.message, 'bad'); return; }
    const md = modal(`<h2>${esc(h.phone)} নম্বরের অর্ডার</h2>${l.length ? `<ul class="pa-pick">${l.map((o, i) => `<li><span><b>${esc(o.title)}</b><small>${esc(o.name)} · ${day(o.at)} · ${tk(o.total)}${o.owner ? ` · ${esc(o.owner)} কোডের` : ''}</small></span><button class="btn small" data-pick="${i}" ${o.owner ? 'disabled' : ''}>${esc(h.code)}-এ যোগ করুন</button></li>`).join('')}</ul>` : '<p>৬০ দিনের মধ্যে এই নম্বরে কোনো অর্ডার নেই। "ফেরত দিন" চেপে পার্টনারকে জানান।</p>'}`, { wide: true });
    $$('[data-pick]', md.el).forEach((y) => { y.onclick = () => { const o = l[Number(y.dataset.pick)]; send({ do: 'promoHelpSet', id: h.id, st: 'yes', data: { col: o.col, order: o.id } }, md); }; });
  }; });
}
export const WARN = { phone: (n) => `এক নম্বর থেকে ${toBn(n)}টা অর্ডার`, addr: (n) => `এক ঠিকানায় ${toBn(n)}টা অর্ডার`, back: (n) => `${toBn(n)}% অর্ডার বাতিল বা ফেরত` };
