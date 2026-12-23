// নিয়মকানুন: every rule of the app on one page. A "নিয়ম দেখে নাও" link anywhere opens it at that part's rules
// (#/rules/<part>); the other parts stay on the same page below and above. Numbers come from the app's own
// settings, so the page never says something the app does not do.
import { esc, toBn, icon } from './ui.js';

// a small link to put under any note that has a rule behind it
export const rulesLink = (part, text = 'নিয়ম দেখে নাও') => `<a class="rules-link" href="#/rules/${part}">${text} →</a>`;

export async function renderRules(C, part = '') {
  const { root, setTop, EXAM, TRACKS, tracksFor, profile, settings, freeLimit, S } = C;
  setTop('নিয়মকানুন', true);
  const level = profile.level || 'ssc';
  const tracks = tracksFor(level, profile.group);
  const free = freeLimit(settings);
  const goal = profile.goal || 30;
  const ex = (t) => EXAM(t.id);
  const list = (items) => `<ul class="rl-list">${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  const parts = [
    ['exam', 'exam', 'মডেল টেস্ট ও অধ্যায় পাস', 335, list([
      ...tracks.map((t) => `<b>${esc(t.short)}</b>: ${toBn(ex(t).questions)}টি প্রশ্ন, ${toBn(ex(t).minutes)} মিনিট। ${toBn(ex(t).questions)}-এ <b>${toBn(ex(t).pass)}</b> পেলে অধ্যায় পাস।`),
      'টেস্ট চলার সময় উত্তর দেখা যায় না; শেষ হলে সব উত্তর ও ব্যাখ্যা দেখবে।',
      'পাস করার পর পরের লক্ষ্য একটু বাড়ে (যেমন বোর্ডে ২৪), যাতে আরও ভালো করতে পারো।',
      'যতবার ইচ্ছা মডেল টেস্ট দেওয়া যায়; সবচেয়ে ভালো নম্বরটা "সেরা" হিসেবে থাকে।',
    ])],
    ['lock', 'lock', 'এক বিষয়ে একটা করে টেস্ট (টেস্ট লক)', 25, list([
      'কোনো অধ্যায়ের মডেল টেস্ট শুরু করলে সেটা পাস না করা পর্যন্ত <b>ওই বিষয়ের</b> অন্য অধ্যায়ের মডেল টেস্ট বন্ধ থাকে।',
      'অন্য বিষয়ের টেস্ট আর সব অধ্যায়ের <b>প্র্যাকটিস সবসময় খোলা</b>।',
      'উদ্দেশ্য: একটা অধ্যায় ভালো করে শেষ করে তারপর পরেরটায় যাওয়া।',
      'লক খুলতে: চলমান অধ্যায়ে প্র্যাকটিস করে আবার মডেল টেস্ট দাও, পাস করলেই খুলে যাবে।',
    ])],
    ['practice', 'practice', 'প্র্যাকটিস', 220, list([
      'সময়ের চাপ নেই; প্রতিটা উত্তর দিলেই সাথে সাথে ঠিক-ভুল আর ব্যাখ্যা দেখবে।',
      'বেছে নেওয়া যায়: সব প্রশ্ন, যেগুলো করোনি, ভুলগুলো, বুকমার্ক, এলোমেলো, টপিক ধরে বা বোর্ডের সাল ধরে।',
      'যেখানে থেমেছিলে, পরের বার সেখান থেকেই শুরু হয়।',
      'অধ্যায়ের সব প্রশ্ন কাগজে পড়তে চাইলে "প্র্যাকটিস শীট" নামাও (A4)।',
    ])],
    ['free', 'gift', 'ফ্রি অধ্যায় ও প্ল্যান', 150, list([
      `নতুন অ্যাকাউন্টে <b>${toBn(free)}টি অধ্যায় ফ্রি</b>। যেকোনো অধ্যায় খুললে সেটা ফ্রি অধ্যায় হিসেবে গোনা হয়।`,
      'একবার খোলা ফ্রি অধ্যায়ের প্র্যাকটিস আর মডেল টেস্ট সবসময়ের জন্য ফ্রি থাকে।',
      'ফ্রি অধ্যায় শুধু SSC ও HSC-র (বোর্ড-মানের) জন্য — ভর্তি প্রস্তুতির অধ্যায় ফ্রি নয়।',
      `বন্ধুকে নিজের রেফার লিংক পাঠাও — সে নতুন অ্যাকাউন্ট খুললে <b>দুজনেই আরও ${toBn(Math.round(settings.refFree ?? 2))}টি ফ্রি অধ্যায়</b> পাবে (একজন একবারই)।`,
      'বাকি অধ্যায়ের জন্য ওয়ালেট থেকে মাসিক/বার্ষিক প্ল্যান নিতে হয়; প্ল্যান চালু থাকলে সব অধ্যায় খোলা।',
    ])],
    ['full', 'book', 'পুরো বইয়ের পরীক্ষা', 40, list([
      'একটা বিষয়ের কয়েকটা বা সব অধ্যায় মিলিয়ে একটা বড় মডেল টেস্ট — বোর্ড পরীক্ষার মতো প্রস্তুতি।',
      'শুধু যে অধ্যায়গুলো তোমার জন্য খোলা (ফ্রি বা প্ল্যানে), সেগুলোই বেছে নেওয়া যায়।',
    ])],
    ['revise', 'refresh', 'রিভিশন ও ভুল প্রশ্ন', 260, list([
      'যে প্রশ্ন ভুল করো, সেটা "ভুলগুলো" তালিকায় জমা হয়।',
      'নির্দিষ্ট দিন পর পর সেগুলো "আজকের রিভিশন"-এ আবার আসে; ঠিক করলে বাড়তি XP।',
      '"সব ভুল আবার করো"-তে ঠিক উত্তর দিলে প্রশ্নটা তালিকা থেকে সরে যায়।',
      'বুকমার্ক করা প্রশ্ন আলাদা তালিকায় থাকে, যতক্ষণ না নিজে সরাও।',
    ])],
    ['goal', 'target', 'আজকের লক্ষ্য, ধারা ও XP', 45, list([
      `প্রতিদিনের লক্ষ্য <b>${toBn(goal)}টি MCQ</b> (প্রোফাইল থেকে বদলানো যায়)।`,
      'টানা যত দিন অন্তত কিছু প্র্যাকটিস করো, সেটাই তোমার "ধারা" (🔥)। একদিন বাদ গেলে ধারা আবার শুরু হয়।',
      'প্রশ্ন, মডেল টেস্ট, রিভিশন আর চ্যালেঞ্জে XP মেলে; XP দিয়ে লেভেল আর লিডারবোর্ডে জায়গা ঠিক হয়।',
    ])],
    ['gems', 'trophy', 'গেম জোন ও অরবিট জেম 💎', 280, `<div id="rlGems">${list([
      'গেম জোনে প্রতিটা খেলায় কিছু জেম লাগে।',
      'জেম আয় করা যায় পড়ে: প্রতিটা প্র্যাকটিস MCQ আর মডেল টেস্টে জেম মেলে (দিনে একটা সীমা পর্যন্ত)। জিতলেও জেম মেলে।',
      'জেম ওয়ালেটের টাকা দিয়েও কেনা যায়।',
      'জেম শুধু খেলার জন্য — টাকায় ফেরত বা অন্যকে পাঠানো যায় না।',
      'আন্দাজে খুব দ্রুত চাপলে জেম গোনা হয় না।',
    ])}</div>`],
    ['wallet', 'wallet', 'ওয়ালেট, পেমেন্ট ও গিফট কোড', 200, list([
      'রিচার্জ শুধু অনলাইনে (বিকাশ, নগদ, রকেট, কার্ড — SSLCommerz)। পেমেন্ট হলেই টাকা ওয়ালেটে যোগ হয়।',
      'ওয়ালেটের টাকা দিয়ে প্ল্যান, কোর্স, বই আর জেম কেনা যায়।',
      'ছাপা বইয়ের ভেতরের গিফট কোড দিলে ফ্রি দিনের সাবস্ক্রিপশন মেলে।',
      'রেফার কোড: তোমার কোডে বন্ধু কিনলে সে ছাড় পায়, আর তুমিও পাও — কত, তা ওয়ালেটের "বন্ধুকে বলো" অংশে লেখা থাকে।',
    ])],
    ['standard', 'layers', 'স্ট্যান্ডার্ড (বোর্ড / ভর্তি)', 190, list([
      'একই অধ্যায়ের প্রশ্ন আলাদা স্ট্যান্ডার্ডে থাকতে পারে: বোর্ড, মেডিকেল, বিশ্ববিদ্যালয়, ইঞ্জিনিয়ারিং।',
      'উপরের বোতাম থেকে স্ট্যান্ডার্ড বদলালে সেই মানের প্রশ্ন আর মডেল টেস্টের নিয়ম আসে।',
      ...tracks.length > 1 ? [`তোমার জন্য খোলা: ${tracks.map((t) => esc(t.short)).join(', ')}।`] : [],
    ])],
  ];
  root.innerHTML = `<section class="rl-hero"><h2>${icon('book')} নিয়মকানুন</h2><p>অ্যাপের সব নিয়ম এক জায়গায়। যেকোনো অংশে চাপ দিলে সেখানে চলে যাবে।</p></section>
    <nav class="rl-index">${parts.map(([id, , t]) => `<a href="#/rules/${id}" data-rl="${id}">${esc(t)}</a>`).join('')}</nav>
    ${parts.map(([id, ico, t, h, body]) => `<section class="rl-sec" id="rl-${id}" style="--rh:${h}"><h3><span class="rl-i">${icon(ico)}</span>${esc(t)}</h3>${body}</section>`).join('')}
    <p class="muted small" style="text-align:center;margin:18px 0">আরও প্রশ্ন থাকলে মেনু থেকে "যোগাযোগ"-এ লেখো।</p>`;
  const jump = (id, smooth) => {
    const el = root.querySelector(`#rl-${id}`);
    if (!el) return;
    root.querySelectorAll('.rl-sec.hit').forEach((x) => x.classList.remove('hit'));
    el.classList.add('hit');
    el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  };
  root.querySelectorAll('[data-rl]').forEach((a) => a.onclick = (e) => { e.preventDefault(); history.replaceState(null, '', `#/rules/${a.dataset.rl}`); jump(a.dataset.rl, true); });
  if (part) setTimeout(() => jump(part, false), 30);
  // the real gem numbers from the server, when the game zone is on
  if (S.battle) {
    try {
      const g = await S.battle({ do: 'gems' });
      const box = root.querySelector('#rlGems');
      if (box && g) {
        box.innerHTML = list([
          g.on ? `প্রতিটা খেলায় <b>${toBn(g.cost)} জেম</b> লাগে।` : 'এখন খেলায় জেম লাগে না।',
          `প্রতিটা প্র্যাকটিস MCQ = <b>${toBn(g.perMcq)} জেম</b>, প্রতিটা মডেল টেস্ট = আরও <b>${toBn(g.perTest)} জেম</b> (প্র্যাকটিসে দিনে সর্বোচ্চ ${toBn(g.cap)})। দিনের প্রথম জয়ে দ্বিগুণ জেম।`,
          `ওয়ালেট থেকে কেনা যায়: ১ টাকা = ${toBn(g.perTaka)} জেম।`,
          'জেম শুধু খেলার জন্য — টাকায় ফেরত বা অন্যকে পাঠানো যায় না।',
          'আন্দাজে খুব দ্রুত চাপলে জেম গোনা হয় না।',
        ]);
      }
    } catch { /* the plain wording stays */ }
  }
}
