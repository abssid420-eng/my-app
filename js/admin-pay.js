// Money page: the owner saves the SSLCommerz store id and password. The password goes straight to the
// server and is never sent back to any browser.
import { $, toast, once, ic } from './ui.js';

export async function payCard(el, S) {
  if (!el || !S.payKeys) return;
  let st;
  try { st = await S.payKeys({}); } catch { return; } // not the owner, or the server part is not there
  const draw = () => {
    el.innerHTML = `<div class="card"><h2>${ic('card')} অনলাইন পেমেন্ট (SSLCommerz)</h2>
      <p class="muted small">${st.hasPass ? `সংরক্ষিত আছে। স্টোর: <b id="sslId"></b>${st.on ? ' · ছাত্রদের জন্য <b>চালু</b>' : ' · <b>বন্ধ</b>'}` : 'এখনো সংরক্ষণ করা হয়নি।'}</p>
      <label class="field"><span>Store ID</span><input id="sid" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span>Store Password ${st.hasPass ? '(বদলাতে না চাইলে খালি রাখুন)' : ''}</span><input id="spw" type="password" autocomplete="new-password"></label>
      <label class="check"><input type="checkbox" id="ssb" ${st.sandbox ? 'checked' : ''}> টেস্ট (sandbox) স্টোর</label>
      <label class="check"><input type="checkbox" id="son" ${st.on || !st.hasPass ? 'checked' : ''}> ছাত্রদের ওয়ালেটে "অনলাইনে রিচার্জ" দেখাও</label>
      <div class="row-end"><button type="button" class="btn" id="sgo">সেভ করে পরীক্ষা করুন</button></div></div>`;
    $('#sid', el).value = st.storeId || '';
    const shown = $('#sslId', el);
    if (shown) shown.textContent = st.storeId;
    $('#sgo', el).onclick = once($('#sgo', el), async () => {
      try {
        st = await S.payKeys({ save: { storeId: $('#sid', el).value.trim(), storePass: $('#spw', el).value.trim(), sandbox: $('#ssb', el).checked, on: $('#son', el).checked } });
        toast('SSLCommerz-এর সাথে সংযোগ ঠিক আছে, সংরক্ষণ হয়েছে', 'ok');
        draw();
      } catch (e) { toast(e.message, 'bad'); }
    });
  };
  draw();
}
