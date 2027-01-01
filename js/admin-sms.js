// Money page: the owner saves the keys of the two SMS companies (BulkSMSBD, Alpha SMS). The main one
// sends; when it refuses, the server sends by the other one.
// The key goes straight to the server and is never sent back to any browser.
import { $, toast, once, ic } from './ui.js';

export async function smsCard(el, S) {
  if (!el || !S.smsKeys) return;
  let st;
  try { st = await S.smsKeys({}); } catch { return; } // not the owner, or the server part is not there
  const draw = () => {
    el.innerHTML = `<div class="card"><h2>${ic('send')} SMS — দুই কোম্পানি</h2>
      <p class="muted small">পাসওয়ার্ড ভুললে ছাত্রের ফোনে কোড যাবে। ${st.hasKey ? `API key সেভ করা আছে${st.on ? ' · <b>চালু</b>' : ' · <b>বন্ধ</b>'}` : 'এখনো সেভ করা হয়নি।'}</p>
      <p class="small">মূল কোম্পানি SMS না নিলে (ব্যালেন্স শেষ, অ্যাকাউন্ট বন্ধ, সার্ভার ডাউন) সাথে সাথে অন্যটা দিয়ে যাবে। দুটোতেই key রাখলে SMS বন্ধ হবে না।</p>
      <label class="field"><span>মূল কোম্পানি (আগে এটা দিয়ে যাবে)</span><select class="input" id="smsMain"><option value="bulk">BulkSMSBD</option><option value="alpha">Alpha SMS</option></select></label>
      <h3 style="margin:14px 0 4px">১. BulkSMSBD ${st.hasBulk ? `<span class="chip ok">key আছে · ${st.balBulk == null ? 'জানা যায়নি' : '৳' + st.balBulk}</span>` : '<span class="chip">key নেই</span>'}</h3>
      <label class="field"><span>API Key ${st.hasKey ? '(বদলাতে না চাইলে খালি রাখুন)' : ''}</span><input id="smsKey" autocomplete="off" spellcheck="false" placeholder="key অথবা পুরো API লিংক পেস্ট করুন"></label>
      <p class="muted small" id="smsLen"></p>
      <label class="field"><span>Sender ID</span><input id="smsFrom" autocomplete="off" inputmode="numeric"></label>
      <h3 style="margin:14px 0 4px">২. Alpha SMS (sms.net.bd) ${st.hasAlpha ? `<span class="chip ok">key আছে · ${st.balAlpha == null ? 'জানা যায়নি' : '৳' + st.balAlpha}</span>` : '<span class="chip">key নেই</span>'}</h3>
      <label class="field"><span>API Key ${st.hasAlpha ? '(বদলাতে না চাইলে খালি রাখুন)' : '(sms.net.bd প্যানেলের API পাতা থেকে)'}</span><input id="smsAKey" autocomplete="off" spellcheck="false" placeholder="key অথবা পুরো API লিংক পেস্ট করুন"></label>
      <label class="field"><span>Sender ID (অনুমোদিত থাকলে; না থাকলে খালি রাখুন)</span><input id="smsASender" autocomplete="off"></label>
      <h3 style="margin:14px 0 4px">SMS-এর লেখা</h3>
      <label class="field"><span>অ্যাকাউন্ট খোলার SMS</span><input id="smsMsg1" maxlength="140"></label>
      <label class="field"><span>পাসওয়ার্ড ভোলার SMS</span><input id="smsMsg2" maxlength="140"></label>
      <p class="muted small">{code} লেখা জায়গায় কোড বসবে। বাংলা লিখলে SMS-এর খরচ বেশি হতে পারে।</p>
      <label class="check"><input type="checkbox" id="smsOn" ${st.on || !st.hasKey ? 'checked' : ''}> লগইন পাতায় SMS দিয়ে পাসওয়ার্ড ফেরত চালু</label>
      <label class="check"><input type="checkbox" id="smsSignup" ${st.signup || !st.hasKey ? 'checked' : ''}> ছাত্ররা চাইলে প্রোফাইল থেকে নম্বর যাচাই করতে পারবে (ঐচ্ছিক — অ্যাকাউন্ট খোলা বা কেনায় কোনো বাধা নেই)</label>
      <label class="check"><input type="checkbox" id="smsTx" ${st.tx ? 'checked' : ''}> রিচার্জ, কোর্স আর বই কেনার SMS পাঠাও</label>
      <label class="check"><input type="checkbox" id="smsGuard"> অভিভাবককে সাপ্তাহিক রিপোর্ট SMS (প্রতি শুক্রবার রাত ৮টা; যত অভিভাবক, তত SMS খরচ)</label>
      <div class="card" style="margin:10px 0;padding:12px"><b>🛒 নতুন অর্ডার এলে আমাকে জানাও</b><p class="muted small" style="margin:4px 0 8px">প্রতিটা নতুন অর্ডারে এই নম্বরে ছোট SMS যাবে: "New order" (ছাত্রদের SMS বন্ধ থাকলেও)। অ্যাপের ঘণ্টায় নোটিফিকেশনও আসবে। কমা দিয়ে ৩টা পর্যন্ত নম্বর।</p>
        <label class="field"><span>নম্বর</span><input id="oaPh" inputmode="tel" autocomplete="off" placeholder="01XXXXXXXXX"></label>
        <div class="row-between"><label class="check"><input type="checkbox" id="oaOn"> চালু</label><button type="button" class="btn small" id="oaGo">সেভ</button></div></div>
      <div class="row-end"><button type="button" class="btn" id="smsGo">সেভ করে পরীক্ষা করুন</button></div></div>`;
    $('#smsFrom', el).value = st.senderId || '8809604902876';
    $('#smsMain', el).value = st.primary || 'bulk';
    $('#smsASender', el).value = st.alphaSender || '';
    $('#smsMsg1', el).value = st.msgSignup || 'Your Orbit Academy OTP is {code}';
    $('#smsMsg2', el).value = st.msgReset || 'Your Orbit Academy OTP is {code}';
    S.getAppSettings().then((c) => { const b = $('#smsGuard', el); if (b) b.checked = !!c.guardianSms; });
    $('#smsGuard', el).onchange = async (e) => { try { await S.saveAppSettings({ guardianSms: e.target.checked }); toast(e.target.checked ? 'সাপ্তাহিক রিপোর্ট চালু' : 'সাপ্তাহিক রিপোর্ট বন্ধ', 'ok'); } catch (er) { toast(er.message, 'bad'); } };
    S.getOne('ledgerCfg', 'orderAlert').then((a) => { if (!a) return; $('#oaPh', el).value = (a.phones || []).join(', '); $('#oaOn', el).checked = !!a.on; }).catch(() => {});
    $('#oaGo', el).onclick = once($('#oaGo', el), async () => {
      const phones = $('#oaPh', el).value.split(/[,\s]+/).map((x) => x.replace(/\D/g, '').replace(/^88/, '')).filter(Boolean);
      if (phones.some((x) => !/^01[3-9]\d{8}$/.test(x))) return toast('নম্বর ঠিক নেই (01 দিয়ে শুরু, ১১ সংখ্যা)', 'bad');
      try { await S.setOne('ledgerCfg', 'orderAlert', { phones: phones.slice(0, 3), on: $('#oaOn', el).checked && phones.length > 0 }, false); toast('সেভ হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); }
    });
    // a whole API link may be pasted: only the key inside it is kept
    const keyBox = (id, len) => () => {
      const box = $(id, el);
      const inLink = box.value.match(/api_?key=([^&\s]+)/i);
      const clean = (inLink ? inLink[1] : box.value).replace(/[\s"'<>]/g, '');
      if (clean !== box.value) box.value = clean;
      if (len) $(len, el).textContent = clean ? `key-তে ${clean.length}টি অক্ষর` : '';
    };
    $('#smsKey', el).oninput = keyBox('#smsKey', '#smsLen');
    $('#smsAKey', el).oninput = keyBox('#smsAKey');
    $('#smsGo', el).onclick = once($('#smsGo', el), async () => {
      try {
        st = await S.smsKeys({ save: { apiKey: $('#smsKey', el).value.trim(), senderId: $('#smsFrom', el).value.trim(), alphaKey: $('#smsAKey', el).value.trim(), alphaSender: $('#smsASender', el).value.trim(), primary: $('#smsMain', el).value, on: $('#smsOn', el).checked, signup: $('#smsSignup', el).checked, msgSignup: $('#smsMsg1', el).value, msgReset: $('#smsMsg2', el).value, tx: $('#smsTx', el).checked } });
        toast('সংযোগ ঠিক আছে, সেভ হয়েছে', 'ok');
        draw();
      } catch (e) { toast(e.message, 'bad'); }
    });
  };
  draw();
}
