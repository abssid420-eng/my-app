// "Forgot password" on the login page, one step at a time like other sites:
// 1) mobile number (or e-mail)  2) the code from the SMS  3) a new password.
import { $, toast, modal, esc } from './ui.js';
import { looksLikePhone, normalizePhone } from './store.js';

export function smsReset(S, typed, onDone) {
  const md = modal('<div id="rsBody"></div>', { locked: true });
  const body = $('#rsBody', md.el);
  const q = (s) => $(s, body);
  let phone = '';
  let code = '';
  let again = null; // countdown for "send again"

  const head = (step, title, note) => `<p class="muted small">ধাপ ${step}/৩</p><h2>${title}</h2><p class="muted">${note}</p>`;
  const field = (id, label, attrs) => `<label class="field"><span>${label}</span><input id="${id}" ${attrs}></label>`;
  const button = (id, text) => `<button type="button" class="btn block big" id="${id}">${text}</button>`;
  // one press at a time, and Enter works like the button
  const bind = (id, input, run) => {
    const b = q(id);
    const go = async () => {
      if (b.disabled) return;
      b.disabled = true;
      try { await run(); } catch (e) { toast(e.message, 'bad'); }
      b.disabled = false;
    };
    b.onclick = go;
    q(input).onkeydown = (e) => { if (e.key === 'Enter') go(); };
  };

  function askNumber() {
    clearInterval(again);
    body.innerHTML = head('১', 'পাসওয়ার্ড ভুলে গেছ?', 'যে মোবাইল নম্বরে অ্যাকাউন্ট খুলেছ সেটা লেখো।')
      + field('rsId', 'মোবাইল নম্বর (বা ইমেইল)', 'autocomplete="username" placeholder="01XXXXXXXXX"')
      + button('rsSend', 'কোড পাঠাও');
    q('#rsId').value = phone || typed || '';
    q('#rsId').focus();
    bind('#rsSend', '#rsId', async () => {
      const v = q('#rsId').value.trim();
      if (v.includes('@')) {
        await S.resetPassword(v);
        md.el.querySelector('.modal-x')?.click();
        return toast('পাসওয়ার্ড বদলানোর লিংক ইমেইলে পাঠানো হয়েছে', 'ok');
      }
      const p = looksLikePhone(v) && normalizePhone(v);
      if (!p) return toast('সঠিক মোবাইল নম্বর লেখো', 'bad');
      await S.sendOtp(p);
      phone = p;
      askCode();
    });
  }

  function askCode() {
    body.innerHTML = head('২', 'কোড লেখো', `<b>${esc(phone)}</b> নম্বরে SMS-এ ৬ অঙ্কের কোড পাঠানো হয়েছে।`)
      + field('rsCode', 'কোড', 'inputmode="numeric" autocomplete="one-time-code" maxlength="6"')
      + button('rsNext', 'পরের ধাপ')
      + '<div class="row-between"><button type="button" class="linkbtn" id="rsBack">নম্বর বদলাও</button><button type="button" class="linkbtn" id="rsAgain"></button></div>';
    q('#rsCode').focus();
    q('#rsBack').onclick = askNumber;
    let left = 60;
    const tick = () => {
      const b = q('#rsAgain');
      if (!b) return clearInterval(again);
      b.disabled = left > 0;
      b.textContent = left > 0 ? `আবার পাঠাও (${left.toLocaleString('bn-BD')})` : 'আবার পাঠাও';
      left -= 1;
    };
    clearInterval(again);
    again = setInterval(tick, 1000);
    tick();
    q('#rsAgain').onclick = async () => {
      q('#rsAgain').disabled = true;
      try { await S.sendOtp(phone); toast('কোড আবার পাঠানো হয়েছে', 'ok'); left = 60; } catch (e) { toast(e.message, 'bad'); }
    };
    bind('#rsNext', '#rsCode', async () => {
      const v = q('#rsCode').value.trim();
      if (!/^\d{6}$/.test(v)) return toast('৬ অঙ্কের কোড লেখো', 'bad');
      await S.resetWithOtp(phone, v, ''); // only checks the code
      code = v;
      askPassword();
    });
  }

  function askPassword() {
    clearInterval(again);
    body.innerHTML = head('৩', 'নতুন পাসওয়ার্ড দাও', 'কমপক্ষে ৬ অক্ষর। মনে থাকে এমন কিছু দাও।')
      + field('rsPw', 'নতুন পাসওয়ার্ড', 'type="password" autocomplete="new-password"')
      + field('rsPw2', 'আবার লেখো', 'type="password" autocomplete="new-password"')
      + button('rsSave', 'পাসওয়ার্ড বদলাও');
    q('#rsPw').focus();
    bind('#rsSave', '#rsPw2', async () => {
      const pw = q('#rsPw').value;
      if (pw.length < 6) return toast('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দাও', 'bad');
      if (pw !== q('#rsPw2').value) return toast('দুটো পাসওয়ার্ড মিলছে না', 'bad');
      try { await S.resetWithOtp(phone, code, pw); } catch (e) { askNumber(); throw e; }
      md.el.querySelector('.modal-x')?.click();
      toast('পাসওয়ার্ড বদলানো হয়েছে, লগইন হচ্ছে', 'ok');
      await onDone(phone, pw);
    });
  }

  askNumber();
}

// sign-up: the code goes out at once; resolves true when it matches, false when the window is closed
// verify = checking one's own number later, from the profile
export async function signupOtp(S, phone, verify = false) {
  await S.sendOtp(phone, true, verify);
  return new Promise((done) => {
    let ok = false;
    let again = null;
    const md = modal(`<h2>কোড লেখো</h2><p class="muted"><b>${esc(phone)}</b> নম্বরে SMS-এ ৬ অঙ্কের কোড পাঠানো হয়েছে।</p>
      <label class="field"><span>কোড</span><input id="suCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>
      <button type="button" class="btn block big" id="suGo">${verify ? 'যাচাই করো' : 'অ্যাকাউন্ট খোলো'}</button>
      <div class="row-between"><button type="button" class="linkbtn" id="suBack">${verify ? 'পরে করব' : 'নম্বর বদলাও'}</button><button type="button" class="linkbtn" id="suAgain"></button></div>`,
    { locked: true, onClose: () => { clearInterval(again); done(ok); } });
    const q = (s) => $(s, md.el);
    const close = () => md.el.querySelector('.modal-x')?.click();
    let left = 60;
    const tick = () => {
      const b = q('#suAgain');
      b.disabled = left > 0;
      b.textContent = left > 0 ? `আবার পাঠাও (${left.toLocaleString('bn-BD')})` : 'আবার পাঠাও';
      left -= 1;
    };
    again = setInterval(tick, 1000);
    tick();
    q('#suAgain').onclick = async () => {
      q('#suAgain').disabled = true;
      try { await S.sendOtp(phone, true, verify); toast('কোড আবার পাঠানো হয়েছে', 'ok'); left = 60; } catch (e) { toast(e.message, 'bad'); }
    };
    q('#suBack').onclick = close;
    const go = async () => {
      const v = q('#suCode').value.trim();
      if (!/^\d{6}$/.test(v)) return toast('৬ অঙ্কের কোড লেখো', 'bad');
      q('#suGo').disabled = true;
      try { await S.checkSignupOtp(phone, v, verify); ok = true; close(); } catch (e) { q('#suGo').disabled = false; toast(e.message, 'bad'); }
    };
    q('#suGo').onclick = go;
    q('#suCode').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    q('#suCode').focus();
  });
}
