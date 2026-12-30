// The Higher Math offer page (opened from ads): its top part shows at once, before the app has arrived,
// and its code starts loading now. hm-offer.js keeps this shell up until the real page is drawn.
(function () {
  try {
    if (!(/^#\/hm(\?|$)/.test(location.hash) || /^\/hm\/?$/.test(location.pathname)) || localStorage.getItem('orbit-lang') === 'en') return;
    var l = document.createElement('link'); l.rel = 'modulepreload'; l.href = '/js/hm-offer.js'; document.head.appendChild(l);
    // the offer's products and texts, asked for now (hm-offer.js draws from them at once)
    if (!localStorage.getItem('hm_snap')) window.__hmSnap = fetch('/hm/offer.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    var v = /"ver":"e[nv]"/.test(sessionStorage.getItem('hm_offer') || '') ? 'ev' : 'bv';
    var on = function (k) { return v === k ? ' class="on"' : ''; };
    document.getElementById('root').innerHTML = '<div class="hmo hm-shell"><section class="hmg"><div class="hmg-top"><div class="hmg-ver"><button type="button"' + on('bv') + '>বাংলা ভার্সন</button><button type="button"' + on('ev') + '>English Version</button></div>'
      + '<p class="hmg-vs">দুই ভার্সনেই আছে, তোমারটা বেছে নাও</p><p class="hmg-hook"><i>HSC উচ্চতর গণিতের</i><b>তুমি পড়ো একটা বই।</b><em>বাকি <mark>৫টা</mark> কে পড়বে?</em></p>'
      + '<img class="hmg-im" src="/img/hm/stage-' + v + '.webp" width="780" height="867" alt="" fetchpriority="high"><p class="hmg-ln">ছয় বইয়ের সব অঙ্ক, <em>এই এক বইয়ে।</em></p><h1 class="hmg-nm"><span>উচ্চতর গণিত</span> <mark>কম্বাইন্ড বুক</mark></h1></div></section>'
      + '<div class="hm-sk" aria-label="লোড হচ্ছে"><i></i><i></i><i></i></div></div>';
  } catch (e) { /* the app draws the page itself */ }
})();
