// Passwords and logging out, shared by the student app, the admin panel and the teacher portal.
// Someone who signed up with Google has no password yet: they can make one here and then log in
// with the email (or mobile number) as well.
import { $, $$, esc, toast, modal, confirmBox, ic, once } from './ui.js';

// the power button is easy to touch by mistake, so it asks first
export const askLogout = () => confirmBox('<b>লগআউট করবেন?</b><br><span class="small muted">আবার ঢুকতে ইমেইল/মোবাইল ও পাসওয়ার্ড (বা Google) লাগবে।</span>', 'লগআউট', 'না, থাকি');

// an eye beside every password box inside `root`
export function showable(root = document) {
  $$('input[type=password]', root).forEach((inp) => {
    if (inp.dataset.eye) return;
    inp.dataset.eye = '1';
    const wrap = document.createElement('span');
    wrap.className = 'pw-wrap';
    inp.replaceWith(wrap);
    wrap.appendChild(inp);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pw-eye'; b.innerHTML = ic('eye'); b.setAttribute('aria-label', 'পাসওয়ার্ড দেখুন');
    b.onclick = (e) => { e.preventDefault(); inp.type = inp.type === 'password' ? 'text' : 'password'; b.classList.toggle('on', inp.type === 'text'); };
    wrap.appendChild(b);
  });
}

export async function passwordWindow(S, email, done) {
  const how = await S.loginMethods();
  const has = how.includes('password');
  const google = how.includes('google.com');
  const field = (id, label, auto) => `<label class="field"><span>${label}</span><input class="input" id="${id}" type="password" autocomplete="${auto}"></label>`;
  const md = modal(`<h2>${ic('lock')} ${has ? 'পাসওয়ার্ড বদলান' : 'পাসওয়ার্ড বানান'}</h2>
    <p class="small muted">${esc(email || '')}${google ? ' · Google দিয়ে যুক্ত' : ''}${has ? ' · পাসওয়ার্ড আছে' : ''}</p>
    ${has ? '' : '<p class="small">পাসওয়ার্ড বানালে Google ছাড়াও ইমেইল বা মোবাইল নম্বর দিয়ে ঢোকা যাবে।</p>'}
    ${has ? field('pwOld', 'এখনকার পাসওয়ার্ড', 'current-password') : ''}
    ${field('pwNew', 'নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর, অক্ষর ও সংখ্যা মিলিয়ে)', 'new-password')}
    ${field('pwAgain', 'নতুন পাসওয়ার্ড আবার', 'new-password')}
    <div class="row-between">${has ? '<button class="linkbtn" id="pwForgot" type="button">এখনকারটা মনে নেই?</button>' : '<span></span>'}<button class="btn" id="pwGo">${ic('check')} সংরক্ষণ</button></div>`);
  showable(md.el);
  $('#pwGo', md.el).onclick = once($('#pwGo', md.el), async () => {
    const a = $('#pwNew', md.el).value;
    if (a.length < 8 || !/\d/.test(a) || !/[^\d\s]/.test(a)) return toast('কমপক্ষে ৮ অক্ষর দিন, অক্ষর আর সংখ্যা দুটোই রাখুন', 'bad');
    if (a !== $('#pwAgain', md.el).value) return toast('দুই ঘরের পাসওয়ার্ড মিলছে না', 'bad');
    if (has && !$('#pwOld', md.el).value) return toast('এখনকার পাসওয়ার্ড দিন', 'bad');
    try {
      if (has) await S.changePassword($('#pwOld', md.el).value, a); else await S.makePassword(a);
      md.close();
      toast(has ? 'পাসওয়ার্ড বদলেছে' : 'পাসওয়ার্ড তৈরি হয়েছে — এখন ইমেইল দিয়েও ঢোকা যাবে', 'ok');
      if (done) done();
    } catch (e) { toast(e.message, 'bad'); }
    return null;
  });
  if ($('#pwForgot', md.el)) $('#pwForgot', md.el).onclick = async () => {
    try { await S.resetPassword(email); toast('পাসওয়ার্ড বদলানোর লিংক ইমেইলে গেছে — Spam ফোল্ডারও দেখুন', 'ok'); md.close(); } catch (e) { toast(e.message, 'bad'); }
  };
}
