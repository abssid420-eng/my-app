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
      <label class="field"><span>অ্যাকাউন্ট খোলার SMS</span><input id="smsMsg1" maxlength="140"></label>
      <label class="field"><span>পাসওয়ার্ড ভোলার SMS</span><input id="smsMsg2" maxlength="140"></label>
      <p class="muted small">{code} লেখা জায়গায় কোড বসবে। বাংলা লিখলে SMS-এর খরচ বেশি হতে পারে।</p>
      <label class="check"><input type="checkbox" id="smsOn" ${st.on || !st.hasKey ? 'checked' : ''}> লগইন পাতায় SMS দিয়ে পাসওয়ার্ড ফেরত চালু</label>
      <label class="check"><input type="checkbox" id="smsSignup" ${st.signup || !st.hasKey ? 'checked' : ''}> নতুন অ্যাকাউন্ট খুলতে OTP লাগবে (SMS ব্যালেন্স ফুরালে বন্ধ করে দিন)</label>
      <label class="check"><input type="checkbox" id="smsTx" ${st.tx ? 'checked' : ''}> রিচার্জ, কোর্স আর বই কেনার SMS পাঠাও</label>
      <label class="check"><input type="checkbox" id="smsGuard"> অভিভাবককে সাপ্তাহিক রিপোর্ট SMS (প্রতি শুক্রবার রাত ৮টা; যত অভিভাবক, তত SMS খরচ)</label>
      <div class="row-end"><button type="button" class="btn" id="smsGo">সেভ করে পরীক্ষা করুন</button></div></div>`;
    $('#smsFrom', el).value = st.senderId || '8809604902876';
    $('#smsMsg1', el).value = st.msgSignup || 'Your Orbit Academy OTP is {code}';
    $('#smsMsg2', el).value = st.msgReset || 'Your Orbit Academy OTP is {code}';
    S.getAppSettings().then((c) => { const b = $('#smsGuard', el); if (b) b.checked = !!c.guardianSms; });
    $('#smsGuard', el).onchange = async (e) => { try { await S.saveAppSettings({ guardianSms: e.target.checked }); toast(e.target.checked ? 'সাপ্তাহিক রিপোর্ট চালু' : 'সাপ্তাহিক রিপোর্ট বন্ধ', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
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
        st = await S.smsKeys({ save: { apiKey: $('#smsKey', el).value.trim(), senderId: $('#smsFrom', el).value.trim(), on: $('#smsOn', el).checked, signup: $('#smsSignup', el).checked, msgSignup: $('#smsMsg1', el).value, msgReset: $('#smsMsg2', el).value, tx: $('#smsTx', el).checked } });
        toast('BulkSMSBD-র সাথে সংযোগ ঠিক আছে, সংরক্ষণ হয়েছে', 'ok');
        draw();
      } catch (e) { toast(e.message, 'bad'); }
    });
  };
  draw();
}
