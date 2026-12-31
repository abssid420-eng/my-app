// The partner's account: what is finished in it (the bar on the home tab and the list on the account page),
// the photo, the details and the SMS check of the number. The server keeps it (functions/promo.js promoMe).
import { $, $$, esc, ic, toast, toBn, modal } from './ui.js';
import { isEn } from './i18n.js';

const L = (bn, en) => (isEn() ? en : bn);
const N = (n) => (isEn() ? String(n) : toBn(n));
const STEPS = {
  photo: ['image', 'প্রোফাইল ছবি', 'Profile photo', 'আপনার নিজের বা পেজের ছবি', 'Yours, or your page’s'],
  info: ['user', 'আপনার তথ্য', 'Your details', 'পুরো নাম, জেলা আর পেজের লিংক', 'Full name, district and page link'],
  phone: ['phone', 'মোবাইল নম্বর যাচাই', 'Check your number', 'SMS-এ একটা কোড যাবে', 'A code comes by SMS'],
  acct: ['wallet', 'টাকা নেওয়ার নম্বর', 'Receiving account', 'বিকাশ, নগদ, রকেট বা ব্যাংক', 'bKash, Nagad, Rocket or bank'],
  guide: ['bulb', 'কাজের নিয়ম শেখা', 'Learn how it works', '৬টা ছোট পাঠ, ৫ মিনিট', '6 short lessons, 5 minutes'],
  agree: ['file', 'পার্টনার চুক্তি', 'Partner agreement', 'পড়ে রাজি হোন', 'Read and accept it'],
};
export const stepsOf = (b) => Object.keys(STEPS).filter((k) => k in b.check).map((k) => ({ k, ok: b.check[k], wait: k === 'agree' && !!b.pending }));
export const allDone = (b) => stepsOf(b).every((x) => x.ok);
export const noText = (n) => (n ? `OA-${n}` : '');
export const face = (photo, cls = '') => (photo ? `<img class="pt-face ${cls}" src="${esc(photo)}" alt="">` : `<i class="pt-face ${cls}">${ic('user')}</i>`);
const bar = (l) => { const n = l.filter((x) => x.ok).length; return `<div class="pt-bar" role="img" aria-label="${N(n)}/${N(l.length)}"><i style="width:${Math.round((n / l.length) * 100)}%"></i></div>`; };

const ring = (n, all) => `<span class="pt-ring" style="--p:${Math.round((n / all) * 100)}"><b>${N(n)}/${N(all)}</b></span>`;
// on the home tab, until everything is finished
export function progressCard(b) {
  const l = stepsOf(b); const left = l.filter((x) => !x.ok); if (!left.length) return '';
  const next = left.find((x) => !x.wait);
  return `<section class="card pt-prog"><div class="pt-rg">${ring(l.length - left.length, l.length)}<span><h3>${L('অ্যাকাউন্ট সম্পূর্ণ করুন', 'Complete your account')}</h3><button type="button" class="pt-link" data-tab="me">${L('সব ধাপ দেখুন', 'See all steps')}</button></span></div>
    ${next ? `<button type="button" class="pt-step" data-step="${next.k}">${ic(STEPS[next.k][0])}<span><small>${L('পরের ধাপ', 'Next step')}</small><b>${L(STEPS[next.k][1], STEPS[next.k][2])}</b></span>${ic('next')}</button>` : `<p>${L('আপনার দিক থেকে সব শেষ। অনুমোদনের পর চুক্তিতে রাজি হলেই কাজ শুরু।', 'You are done for now. Accept the agreement after the approval and start.')}</p>`}
</section>`;
}

export function accountPage(b, { admin = false } = {}) {
  const l = stepsOf(b); const i = b.info;
  return `<section class="card pt-me"><div class="pt-id">${face(b.photo, 'big')}<span><b>${esc(b.name)}</b><small>${esc(b.ch || '')}</small><em>${L('পার্টনার নম্বর', 'Partner no.')} ${noText(b.no)}</em></span></div>
      ${allDone(b) ? `<p class="pt-okd">${ic('checkCircle')} ${L('অ্যাকাউন্ট যাচাই সম্পূর্ণ', 'Account complete')}</p>` : `<div class="pt-h"><span>${L('অ্যাকাউন্ট সম্পূর্ণ হয়েছে', 'Finished')}</span><b>${N(l.filter((x) => x.ok).length)}/${N(l.length)}</b></div>${bar(l)}<p class="pt-tip">${L('সব ধাপ শেষ হলে টাকা তোলা চালু হবে।', 'Withdrawals open when every step is finished.')}</p>`}</section>
    <section class="card pt-steps"><h3>${L('অ্যাকাউন্টের ধাপ', 'Account steps')}</h3><ul>${l.map(({ k, ok, wait }) => { const [icon, n, e, t, te] = STEPS[k]; return `<li class="${ok ? 'ok' : ''}"><button type="button" data-step="${k}" ${admin || wait || (ok && k === 'phone') ? 'disabled' : ''}>${ic(ok ? 'checkCircle' : icon)}<span><b>${L(n, e)}</b><small>${wait ? L('অনুমোদনের পর খুলবে', 'Opens after the approval') : L(t, te)}</small></span><em>${ok ? (k === 'phone' ? L('হয়েছে', 'Done') : L('দেখুন', 'Open')) : wait ? ic('lock') : L('করুন', 'Do it')}</em></button></li>`; }).join('')}</ul></section>
    ${i ? `<section class="card pt-inf"><h3>${L('আপনার তথ্য', 'Your details')}</h3><dl>${[[L('পুরো নাম', 'Full name'), i.full], [L('মোবাইল', 'Mobile'), b.phone], [L('জেলা', 'District'), i.district], [L('ফলোয়ার', 'Followers'), i.fans ? N(i.fans.toLocaleString('en-IN')) : ''], [L('পেজ বা চ্যানেল', 'Page or channel'), i.page]].filter((x) => x[1]).map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>` : ''}`;
}

// a square picture small enough to sit in the partners' list
export async function small(file) {
  const bmp = await createImageBitmap(file); const s = Math.min(bmp.width, bmp.height); const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 128, 128);
  return cv.toDataURL('image/jpeg', 0.82);
}
export function photoForm(b, run) {
  const md = modal(`<div class="pt pt-in pt-form" data-notr><h2>${L('প্রোফাইল ছবি', 'Profile photo')}</h2><div class="pt-pick">${face(b.photo, 'huge')}</div><p class="pt-tip">${L('নিজের পরিষ্কার ছবি দিন, পেজের লোগোও চলবে।', 'A clear photo of yourself, or your page’s logo.')}</p><label class="pt-b soft">${ic('image')} ${L('ছবি বাছুন', 'Choose a photo')}<input type="file" accept="image/*" hidden></label><button type="button" class="pt-b navy" disabled>${L('সেভ করুন', 'Save')}</button></div>`);
  let photo = ''; const go = $('button.navy', md.el);
  $('input', md.el).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { photo = await small(f); $('.pt-pick', md.el).innerHTML = face(photo, 'huge'); go.disabled = false; } catch { toast(L('ছবিটা খোলা গেল না, অন্য একটা ছবি দিন', 'The picture could not be opened. Try another one'), 'bad'); } };
  go.onclick = async () => { go.disabled = true; if (await run({ do: 'promoMe', photo })) md.close(); else go.disabled = false; };
}
export function infoForm(b, run) {
  const i = b.info || {}; const v = (x) => esc(x == null ? '' : x);
  const md = modal(`<form class="pt pt-in pt-form" data-notr novalidate><h2>${L('আপনার তথ্য', 'Your details')}</h2>
    <label>${L('পুরো নাম (আইডি কার্ডে যেমন)', 'Full name (as on your ID card)')}<input name="full" maxlength="60" autocomplete="name" value="${v(i.full || b.name)}"></label>
    <label>${L('জেলা', 'District')}<input name="district" maxlength="30" value="${v(i.district)}"></label>
    <label>${L('পেজ বা চ্যানেলের নাম', 'Name of your page or channel')}<input name="ch" maxlength="60" value="${v(b.ch)}"></label>
    <label>${L('পেজ বা চ্যানেলের লিংক', 'Link of your page or channel')}<input name="page" type="url" inputmode="url" placeholder="https://" value="${v(i.page || b.page)}"></label>
    <label>${L('ফলোয়ার বা সাবস্ক্রাইবার (ঐচ্ছিক)', 'Followers or subscribers (optional)')}<input name="fans" inputmode="numeric" maxlength="12" value="${v(i.fans || '')}"></label>
    <p class="pt-tip">${L('এই তথ্য শুধু Orbit Academy দেখে।', 'Only Orbit Academy sees this.')}</p><button class="pt-b navy">${L('সেভ করুন', 'Save')}</button></form>`);
  const f = $('form', md.el);
  f.onsubmit = async (e) => {
    e.preventDefault(); const go = $('button', f); if (go.disabled) return; go.disabled = true;
    const x = Object.fromEntries(['full', 'district', 'ch', 'page', 'fans'].map((k) => [k, f.elements[k].value.trim()]));
    x.fans = Number(x.fans.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '')) || 0;
    if (x.page && !/^https?:\/\//i.test(x.page)) x.page = `https://${x.page}`;
    if (await run({ do: 'promoMe', info: x })) md.close(); else go.disabled = false;
  };
}
// the site's own SMS check of a number (functions/otp.js); true = checked
export async function phoneCheck(S, b) {
  if (!S.sendOtp || !b.phone) { toast(L('এখন নম্বর যাচাই করা যাচ্ছে না, একটু পরে চেষ্টা করুন', 'The number cannot be checked now. Try again soon'), 'bad'); return false; }
  const { signupOtp } = await import('./reset-sms.js');
  return signupOtp(S, b.phone, true);
}
