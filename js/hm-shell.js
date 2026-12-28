// The Higher Math offer page (opened from ads): its top part shows at once, before the app has arrived,
// and its code starts loading now. hm-offer.js keeps this shell up until the real page is drawn.
(function () {
  try {
    if (!(/^#\/hm(\?|$)/.test(location.hash) || /^\/hm\/?$/.test(location.pathname)) || localStorage.getItem('orbit-lang') === 'en') return;
    var l = document.createElement('link'); l.rel = 'modulepreload'; l.href = '/js/hm-offer.js'; document.head.appendChild(l);
    // the offer's products and texts, asked for now (hm-offer.js draws from them at once)
    if (!localStorage.getItem('hm_snap')) window.__hmSnap = fetch('/hm/offer.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    var f = document.createElement('link'); f.id = 'hmFonts'; f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@600;700;800&family=Hind+Siliguri:wght@400;500;600;700&family=Tiro+Bangla:ital@0;1&display=swap'; document.head.appendChild(f);
    var v = /"ver":"e[nv]"/.test(sessionStorage.getItem('hm_offer') || '') ? 'ev' : 'bv';
    var ck = '<svg class="i" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    var cv = ['hm1', 'hm1-sol', 'hm2', 'hm2-sol'].map(function (b, i) { return '<span class="hmo-cv c' + i + '" style="background-image:url(\'/bookprev/' + b + '-' + v + '/cover-s.jpg\')"></span>'; }).join('');
    document.getElementById('root').innerHTML = '<div class="hmo hm-shell"><section class="hmo-hero"><div class="hmo-copy"><span class="hmo-kick">HSC উচ্চতর গণিত · ১ম ও ২য় পত্র</span>'
      + '<h1>উচ্চতর গণিত <mark>কম্বাইন্ড বুক</mark></h1><p>মূল বই আর সমাধান বই — সাথে বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া ভিডিও কোর্স। যেটা দরকার সেটাই নাও।</p>'
      + '<ul class="hmo-pts"><li>' + ck + ' ক্যাশ অন ডেলিভারি — বই হাতে পেয়ে টাকা</li><li>' + ck + ' সারাদেশে হোম ডেলিভারি</li><li>' + ck + ' একসাথে নিলে ৭০০ টাকা পর্যন্ত কম</li></ul></div>'
      + '<div class="hmo-books" aria-hidden="true">' + cv + '</div></section><div class="hm-sk" aria-label="লোড হচ্ছে"><i></i><i></i><i></i></div></div>';
  } catch (e) { /* the app draws the page itself */ }
})();
