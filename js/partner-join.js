// Becoming a partner (#/partner/join, and #/partner for someone who is not one yet): name, mobile number and
// channel make the Orbit account and send the application. The dashboard opens at once; the promo code and the
// links work after the shop's approval (functions/promo.js promoAsk, admin → ইনফ্লুয়েন্সার).
import { $, esc, ic, toast } from './ui.js';
import { isEn } from './i18n.js';
import { normalizePhone } from './phone.js';

const L = (bn, en) => (isEn() ? en : bn);
const KEEP = 'orbit_partner_ask'; // the application waits here while the new account opens

const field = (name, label, attrs, tip = '') => `<label>${label}<input name="${name}" ${attrs}>${tip ? `<small>${tip}</small>` : ''}</label>`;
const top = () => `<section class="pt-hd"><h2>${L('Orbit Academy-র পার্টনার হোন', 'Be an Orbit Academy partner')}</h2>
  <p>${L('আপনার কোড বা লিংক থেকে বই বা কোর্স বিক্রি হলে প্রতি বিক্রিতে কমিশন পাবেন।', 'Earn a commission on every book or course sold with your code or link.')}</p>
  <ul class="pj-get">${[['wallet', L('প্রতি বিক্রিতে ৮%', '8% on every sale')], ['share', L('নিজের কোড, লিংক আর QR', 'Your own code, links and QR')], ['cart', L('নিজে বিক্রির জন্য কম দামে বই', 'Books at a lower price to sell yourself')]].map(([i, t]) => `<li>${ic(i)} ${t}</li>`).join('')}</ul>
  <nav class="pj-nav"><a href="#/partner/guide">${L('কীভাবে কাজ করে', 'How it works')}</a><a href="#/partner/income">${L('মাসে কত আয় সম্ভব', 'What you can earn')}</a><a href="#/partner/demo">${L('নমুনা ড্যাশবোর্ড', 'Sample dashboard')}</a></nav></section>`;

// signUp: makes the account (js/app.js); login: opens the login page and comes back here
export function drawJoin(root, { S, user, name = '', ask = null, signUp, login, reload }) {
  const no = ask && ask.st === 'no';
  root.innerHTML = `<div class="pt pt-ask" data-notr>${top()}
    <form class="card pt-form" id="ptAsk" novalidate><h3>${L('পার্টনার অ্যাকাউন্ট খুলুন', 'Open a partner account')}</h3>
      ${no ? `<p class="pt-warn">${L('আগের আবেদনটা এবার নেওয়া যায়নি। এক মাস পর আবার আবেদন করতে পারবেন।', 'We could not take your last application. You can apply again after a month.')}</p>` : ''}
      ${field('name', L('আপনার নাম', 'Your name'), `maxlength="60" autocomplete="name" value="${esc(name)}"`)}
      ${user ? '' : field('phone', L('মোবাইল নম্বর', 'Mobile number'), 'type="tel" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="01XXXXXXXXX"')}
      ${field('ch', L('পেজ বা চ্যানেলের নাম', 'Name of your page or channel'), 'maxlength="60" autocomplete="off"')}
      ${user ? '' : field('pass', L('পাসওয়ার্ড দিন', 'Choose a password'), 'type="password" minlength="6" autocomplete="new-password"', L('কমপক্ষে ৬ অক্ষর। পরে এই নম্বর আর পাসওয়ার্ড দিয়ে লগইন করবেন।', 'At least 6 characters. You will log in with this number and password.'))}
      <button class="pt-b navy">${user ? L('আবেদন পাঠান', 'Send application') : L('অ্যাকাউন্ট খুলুন', 'Open account')}</button>
      <p class="pt-tip">${L('ড্যাশবোর্ড সাথে সাথে খুলবে। আমরা অনুমোদন দিলে আপনার কোড আর লিংক চালু হবে।', 'Your dashboard opens at once. Your code and links start after our approval.')}</p>
      ${user ? '' : `<p class="pt-have">${L('আগেই অ্যাকাউন্ট আছে?', 'Have an account already?')} <button type="button" class="pt-link" id="ptLogin">${L('লগইন করুন', 'Log in')}</button></p>`}</form></div>`;
  const f = $('#ptAsk', root);
  if ($('#ptLogin', f)) $('#ptLogin', f).onclick = login;
  f.onsubmit = async (e) => {
    e.preventDefault(); const go = $('button.navy', f); if (go.disabled) return;
    const v = (k) => (f.elements[k] ? f.elements[k].value.trim() : ''); const stop = (m, k) => { toast(m, 'bad'); f.elements[k].focus(); };
    if (v('name').length < 2) return stop(L('আপনার নাম লিখুন', 'Write your name'), 'name');
    const phone = user ? '' : normalizePhone(v('phone'));
    if (!user && !phone) return stop(L('সঠিক মোবাইল নম্বর দিন, যেমন 01712345678', 'Write a correct mobile number, like 01712345678'), 'phone');
    if (v('ch').length < 2) return stop(L('পেজ বা চ্যানেলের নাম লিখুন', 'Write the name of your page or channel'), 'ch');
    if (!user && f.elements.pass.value.length < 6) return stop(L('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন', 'The password needs at least 6 characters'), 'pass');
    go.disabled = true; const data = { name: v('name'), ch: v('ch') };
    try {
      if (user) { await S.battle({ do: 'promoAsk', data }); toast(L('আবেদন পাঠানো হয়েছে', 'Application sent'), 'ok'); reload(); return; }
      sessionStorage.setItem(KEEP, JSON.stringify(data));
      await signUp({ name: data.name, phone, pass: f.elements.pass.value }); // the page is drawn again, logged in
    } catch (x) { sessionStorage.removeItem(KEEP); toast(x.message, 'bad'); go.disabled = false; }
  };
}

// just after the account opened: the application goes out by itself. true = sent
export async function sendKept(S) {
  let d = null; try { d = JSON.parse(sessionStorage.getItem(KEEP) || 'null'); sessionStorage.removeItem(KEEP); } catch { /* private mode */ }
  if (!d) return false;
  await S.battle({ do: 'promoAsk', data: d }); return true;
}
