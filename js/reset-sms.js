// Login page "forgot password" for a mobile number: get a code by SMS, then set a new password.
import { $, toast, modal, esc } from './ui.js';

export function smsReset(S, phone, onDone) {
  const md = modal(`<h2>পাসওয়ার্ড ভুলে গেছ?</h2>
    <p class="muted"><b>${esc(phone)}</b> নম্বরে ৬ অঙ্কের একটা কোড পাঠানো হবে।</p>
    <button type="button" class="btn block big" id="otpSend">কোড পাঠাও</button>
    <div id="otpStep" hidden>
      <label class="field"><span>SMS-এ পাওয়া কোড</span><input id="otpCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>
      <label class="field"><span>নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</span><input id="otpPw" type="password" autocomplete="new-password"></label>
      <button type="button" class="btn block big" id="otpSave">পাসওয়ার্ড বদলাও</button>
    </div>`, { locked: true });
  const q = (s) => $(s, md.el);
  q('#otpSend').onclick = async () => {
    const b = q('#otpSend');
    b.disabled = true;
    try {
      await S.sendOtp(phone);
      q('#otpStep').hidden = false;
      b.textContent = 'আবার পাঠাও (১ মিনিট পর)';
      b.className = 'linkbtn';
      setTimeout(() => { b.disabled = false; }, 60000);
      q('#otpCode').focus();
      toast('কোড পাঠানো হয়েছে', 'ok');
    } catch (e) { b.disabled = false; toast(e.message, 'bad'); }
  };
  q('#otpSave').onclick = async () => {
    const code = q('#otpCode').value.trim();
    const pw = q('#otpPw').value;
    if (!/^\d{6}$/.test(code)) return toast('৬ অঙ্কের কোড লেখো', 'bad');
    if (pw.length < 6) return toast('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দাও', 'bad');
    const b = q('#otpSave');
    b.disabled = true;
    try {
      await S.resetWithOtp(phone, code, pw);
      md.el.querySelector('.modal-x')?.click();
      toast('পাসওয়ার্ড বদলানো হয়েছে, লগইন হচ্ছে', 'ok');
      await onDone(pw);
    } catch (e) { b.disabled = false; toast(e.message, 'bad'); }
  };
}
