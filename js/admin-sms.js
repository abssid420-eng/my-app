// Money page: the owner saves the BulkSMSBD API key, used for the "forgot password" SMS code.
// The key goes straight to the server and is never sent back to any browser.
import { $, toast, once, ic } from './ui.js';

export async function smsCard(el, S) {
  if (!el || !S.smsKeys) return;
  let st;
  try { st = await S.smsKeys({}); } catch { return; } // not the owner, or the server part is not there
  const draw = () => {
    el.innerHTML = `<div class="card"><h2>${ic('send')} SMS OTP (BulkSMSBD)</h2>
      <p class="muted small">পাসওয়ার্ড ভুললে ছাত্রের ফোনে কোড যাবে। ${st.hasKey ? `API key সংরক্ষিত আছে${st.on ? ' · <b>চালু</b>' : ' · <b>বন্ধ</b>'}${st.balance != null ? ' · ব্যালেন্স <b id="smsBal"></b>' : ''}` : 'এখনো সংরক্ষণ করা হয়নি।'}</p>
      <label class="field"><span>API Key ${st.hasKey ? '(বদলাতে না চাইলে খালি রাখুন)' : ''}</span><input id="smsKey" autocomplete="off" spellcheck="false" placeholder="key অথবা পুরো API লিংক পেস্ট করুন"></label>
      <p class="muted small" id="smsLen"></p>
      <label class="field"><span>Sender ID</span><input id="smsFrom" autocomplete="off" inputmode="numeric"></label>
      <label class="check"><input type="checkbox" id="smsOn" ${st.on || !st.hasKey ? 'checked' : ''}> লগইন পাতায় SMS দিয়ে পাসওয়ার্ড ফেরত চালু</label>
      <label class="check"><input type="checkbox" id="smsSignup" ${st.signup || !st.hasKey ? 'checked' : ''}> নতুন অ্যাকাউন্ট খুলতে OTP লাগবে (SMS ব্যালেন্স ফুরালে বন্ধ করে দিন)</label>
      <div class="row-end"><button type="button" class="btn" id="smsGo">সেভ করে পরীক্ষা করুন</button></div></div>`;
    $('#smsFrom', el).value = st.senderId || '8809604902876';
    const bal = $('#smsBal', el);
    if (bal) bal.textContent = st.balance;
    // a whole API link may be pasted: only the key inside it is kept
    $('#smsKey', el).oninput = () => {
      const box = $('#smsKey', el);
      const inLink = box.value.match(/api_?key=([^&\s]+)/i);
      const clean = (inLink ? inLink[1] : box.value).replace(/[\s"'<>]/g, '');
      if (clean !== box.value) box.value = clean;
      $('#smsLen', el).textContent = clean ? `key-তে ${clean.length}টি অক্ষর` : '';
    };
    $('#smsGo', el).onclick = once($('#smsGo', el), async () => {
      try {
        st = await S.smsKeys({ save: { apiKey: $('#smsKey', el).value.trim(), senderId: $('#smsFrom', el).value.trim(), on: $('#smsOn', el).checked, signup: $('#smsSignup', el).checked } });
        toast('BulkSMSBD-র সাথে সংযোগ ঠিক আছে, সংরক্ষণ হয়েছে', 'ok');
        draw();
      } catch (e) { toast(e.message, 'bad'); }
    });
  };
  draw();
}
