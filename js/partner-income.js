// "How to earn 50,000 to 1,00,000 a month" (#/partner/income, open to everyone, and inside the dashboard):
// a calculator with the partner's real rates, then short articles. Sums, not promises: the page says so.
import { $, $$, ic, toBn } from './ui.js';
import { isEn } from './i18n.js';
import { quote, BUY } from './partner-buy.js';
import { tk } from './partner.js';

const L = (bn, en) => (isEn() ? en : bn);
const N = (n) => (isEn() ? String(n) : toBn(n));
const SET = { id: 'set-all-bv', student: 2499 }; // the full set of 4 books, as on /hm
const BOOK = { id: 'hm1-bv', student: 799, mrp: 799 }; // one book: the same price on the cover and on the website
const li = (l) => `<ol class="pi-ol">${l.map((x) => `<li>${x}</li>`).join('')}</ol>`;

// on = sets sold online with the code or link, off = single books bought from us and sold by hand
export function income(on, off, { pct = 8, cfg = BUY, bonus = { n: 50, amt: 1000 }, steps = [{ n: 50, add: 1 }, { n: 100, add: 2 }] } = {}) {
  const up = [...steps].sort((a, b) => a.n - b.n); let com = 0; // the month's steps raise the rate of the orders after them
  for (let i = 0, from = 0; i <= up.length; i += 1) { const to = up[i] ? up[i].n : Infinity; com += Math.max(0, Math.min(on, to) - from) * Math.floor((SET.student * (pct + (i ? up[i - 1].add : 0))) / 100); from = to; }
  const online = com + (bonus.n ? Math.floor(on / bonus.n) * bonus.amt : 0);
  const q = quote(off ? [{ qty: off, ...BOOK }] : [], cfg);
  return { online, hand: off ? q.student - q.sum : 0, cost: q.sum, small: off > 0 && q.base < cfg.at[0], each: off ? (q.student - q.sum) / off : 0 };
}
// the fewest books by hand (or, with none by hand, sets online) that reach the goal
export function handFor(goal, on, o) { let n = 0; while (n < 1000) { const r = income(on, n, o); if (!r.small && r.online + r.hand >= goal) return n; n += 1; } return n; }
export function onlineFor(goal, o) { let n = 0; while (n < 2000 && income(n, 0, o).online < goal) n += 1; return n; }

const ARTICLES = (o) => {
  const c = Math.floor((SET.student * o.pct) / 100); const buy = (o.cfg.own[BOOK.id] || o.cfg.pct).map((x) => Math.round((BOOK.mrp * (100 - x)) / 100));
  return [
    [L('আয়ের ৮টা পথ', 'Eight ways to earn'), li([
      L('<b>নিজের ভিডিও:</b> ভিডিওতে কোড বলুন, বর্ণনা আর পিন করা কমেন্টে লিংক দিন।', '<b>Your videos:</b> Say the code, and put the link in the description and a pinned comment.'),
      L('<b>স্টোরি আর পোস্ট:</b> কোড আর QR সহ ছবিটা নামিয়ে দিন।', '<b>Stories and posts:</b> Use the picture with your code and QR.'),
      L('<b>গ্রুপ আর ইনবক্স:</b> পড়াশোনার গ্রুপে প্রশ্নের উত্তর দিন, দরকারি বইয়ের লিংক দিন।', '<b>Groups and messages:</b> Answer study questions and share the link of the right book.'),
      L('<b>অন্য পণ্য:</b> "লিংক" ট্যাবে আলাদা বই, সেট আর কোর্সেরও লিংক আছে।', '<b>Other products:</b> The “Links” tab has every book, set and course in your deal.'),
      L('<b>ক্রেতার হয়ে অর্ডার:</b> পরিচিত কেউ বই চাইলে তার ঠিকানা দিন, বই আমরা পাঠাব।', '<b>Orders for buyers:</b> Give us the address of someone who wants the books, and we deliver.'),
      L('<b>কলেজে বিক্রি:</b> কম দামে বই কিনে নিজের এলাকার কলেজে দিন।', '<b>Colleges:</b> Buy books for less and sell them at colleges in your area.'),
      L('<b>কোচিং আর ব্যাচ:</b> একজন শিক্ষকের পুরো ব্যাচের অর্ডার একসাথে নিন।', '<b>Coaching batches:</b> Take one order for a teacher’s whole batch.'),
      L('<b>লাইব্রেরি:</b> এলাকার বইয়ের দোকানে বই দিন, লাভ ভাগ করে নিন।', '<b>Bookshops:</b> Supply a shop in your area and share the profit.')])],
    [L('প্রথম ৩০ দিন: সপ্তাহ ধরে কাজ', 'The first 30 days, week by week'), li([
      L('<b>১ম সপ্তাহ:</b> অ্যাকাউন্টের ধাপ শেষ করুন। বইয়ের পরিচয় নিয়ে প্রথম ভিডিও দিন, পিন করা কমেন্টে লিংক আর ভিডিওতে কোড রাখুন।', '<b>Week 1:</b> Finish your account. Post a first video that introduces the books, with the link in a pinned comment and the code in the video.'),
      L('<b>২য় সপ্তাহ:</b> কমেন্টে যে প্রশ্ন বেশি আসছে, সেটা নিয়ে দ্বিতীয় ভিডিও। কাছের দুটো কলেজ বা কোচিংয়ে বইয়ের নমুনা নিয়ে যান।', '<b>Week 2:</b> Make a second video on the question you are asked most. Take a sample to two colleges or coaching centres nearby.'),
      L('<b>৩য় সপ্তাহ:</b> ড্যাশবোর্ডের "খাতা"-য় আগ্রহীদের নাম লিখুন। সেখান থেকে এক চাপে প্রথম Partner order দিন, আন্দাজে নয়।', '<b>Week 3:</b> Write interested students in the “Order book” on your dashboard. Place your first partner order from it with one tap, not from a guess.'),
      L('<b>৪র্থ সপ্তাহ:</b> "ভিডিও" ট্যাবে দেখুন কোন ভিডিও বেশি বিক্রি আনছে। পরের মাসে সেই ধরনের ভিডিও বাড়ান।', '<b>Week 4:</b> See in the “Videos” tab which video sells. Make more of that kind next month.')])],
    [L('কলেজে বই পৌঁছে দেওয়া', 'Taking the books to a college'), `${li([
      L('বিভাগের শিক্ষক বা লাইব্রেরিয়ানের সাথে আগে কথা বলুন, অনুমতি নিয়ে ক্লাসে যান।', 'Talk to the subject teacher or the librarian first, and go to a class only with permission.'),
      L('একটা সেট হাতে নিয়ে একটা কঠিন অঙ্ক খুলে দেখান। শিক্ষার্থী নিজে পাতা উল্টালে বেশি কাজ হয়।', 'Bring one set and open it at a hard sum. It works best when students turn the pages themselves.'),
      L('প্রতি শাখায় একজন ক্লাস প্রতিনিধি ঠিক করুন, যিনি নাম লিখে রাখবেন।', 'Find one class representative per section who keeps the list of names.'),
      L('নাম আর অল্প অগ্রিম নিয়ে তারপর অর্ডার দিন। তাহলে বই পড়ে থাকবে না।', 'Take names and a small advance, then order. No book is left unsold.'),
      L('বই দেওয়ার সময় খাতার "হিসাব পাঠান" বোতামে হিসাবটা WhatsApp-এ দিন, আর সমস্যা হলে যোগাযোগের নম্বর দিন।', 'Send the bill on WhatsApp from your order book when you hand over the books, and a number to call if anything is wrong.')])}
      <div class="pg-sum"><p><span>${L('একটা বইয়ের গায়ের দাম', 'Printed price of one book')}</span><b>${tk(BOOK.mrp)}</b></p>${buy.map((x, t) => `<p><span>${L(`আপনি কেনেন (${tk(o.cfg.at[t])} থেকে)`, `You pay (from ${tk(o.cfg.at[t])})`)}</span><b>${tk(x)}</b></p>`).join('')}</div>`],
    [L('কোচিং আর প্রাইভেট শিক্ষকদের সাথে কাজ', 'Working with coaching centres and tutors'), li([
      L('একজন শিক্ষকের একটা ব্যাচে অনেক শিক্ষার্থী। তাই একজন শিক্ষককে রাজি করানো মানে একবারে অনেক সেট।', 'One teacher has a whole batch, so one teacher who likes the books means many sets at once.'),
      L('শিক্ষককে আগে সূচিপত্র আর দুটো অধ্যায় দেখতে দিন। তাঁর পছন্দ হলে তিনিই বলবেন।', 'Let the teacher look at the contents and two chapters. A teacher who likes them will recommend them.'),
      L('ব্যাচের জন্য একসাথে অর্ডার নিন, একদিনে সব বই পৌঁছে দিন।', 'Take one order for the batch and bring all the books on one day.'),
      L('পরের ব্যাচ শুরুর আগে আবার যোগাযোগ করুন।', 'Get in touch again before the next batch starts.')])],
    [L('অনলাইনে নিয়মিত বিক্রি', 'Steady sales online'), li([
      L(`প্রতি পুরো সেটে আপনার কমিশন ${tk(c)}। একবার ভিডিও দিলে সেটা মাসের পর মাস অর্ডার আনতে পারে।`, `You earn ${tk(c)} on each full set. One video can bring orders for months.`),
      L('সপ্তাহে ২টা ছোট ভিডিও: একটা অঙ্ক সমাধান, একটা পড়ার পরামর্শ। বইয়ের কথা শেষের ১০ সেকেন্ডে।', 'Two short videos a week: one solved sum, one study tip. The books get the last 10 seconds.'),
      L('পরীক্ষার রুটিন, টেস্ট পরীক্ষা আর ভর্তির সময় শিক্ষার্থীরা বই বেশি খোঁজে। তখন ভিডিও বাড়ান।', 'Students look for books around exam routines, test exams and admission season. Post more then.'),
      L('কমেন্ট আর ইনবক্সের উত্তর সেদিনই দিন। উত্তরের সাথে নিজের লিংক দিন।', 'Answer comments and messages the same day, with your link.')])],
    [L('যে ভুলে টাকা আটকে যায়', 'Mistakes that lock up your money'), li([
      L('শুধু বেশি ছাড়ের জন্য বড় অর্ডার দেওয়া। আগে ছোট অর্ডারে দেখুন কত দ্রুত বিক্রি হয়।', 'Placing a big order only for the bigger discount. Try a small one first and see how fast it sells.'),
      L('বাকিতে বই দেওয়া। টাকা হাতে পেলে বই দিন।', 'Selling on credit. Hand over the books when you are paid.'),
      L('গায়ের দামের চেয়ে বেশি চাওয়া। সেটে ওয়েবসাইটের দাম গায়ের দামের চেয়ে কম, তাই শিক্ষার্থী মিলিয়ে দেখবে; আগে সেই দামটা জেনে নিন।', 'Asking more than the printed price. Sets cost less on the website than on the cover, and students compare, so know that price first.'),
      L('যাতায়াত আর কুরিয়ার খরচ না ধরা। প্রতি সেটে কত খরচ হলো, লিখে রাখুন।', 'Forgetting travel and courier costs. Write down what each set cost you.')])],
  ];
};

export function drawIncome(el, { b = null, view, onBack, onBuy }) {
  const o = { ...(b && b.plan ? { steps: b.plan.steps } : {}), pct: b ? b.pct : 8, cfg: (b && b.buy) || BUY, bonus: b && b.bonus ? b.bonus : { n: 50, amt: 1000 } };
  const plan = () => { const g = view.goal; view.on = view.way === 'link' ? onlineFor(g, o) : view.way === 'buy' ? 0 : g === 50000 ? 80 : 150; view.off = view.way === 'link' ? 0 : handFor(g, view.on, o); };
  view.goal = view.goal ?? 50000; view.way = view.way || 'link'; if (view.on === undefined) plan();
  const arts = ARTICLES(o);
  el.innerHTML = `<button type="button" class="pt-link pt-back" id="piB">${ic('back')} ${L('ফিরে যান', 'Back')}</button>
    <section class="pt-hd pi-hd"><h2>${L('মাসে ৫০ হাজার থেকে ১ লাখ: কীভাবে সম্ভব', '50,000 to 1,00,000 a month: how it can be done')}</h2><p>${L('শুধু লিংক শেয়ার করে, শুধু বই কিনে বিক্রি করে, অথবা দুটো মিলিয়ে। আপনার সুবিধার পথটা বাছুন।', 'Only by sharing links, only by buying and selling books, or both. Pick the way that suits you.')}</p></section>
    <section class="card pi-calc"><h3>${L('কোন পথে করবেন', 'Which way')}</h3><div class="pt-seg big">${[50000, 100000].map((g) => `<button type="button" data-goal="${g}">${L(`লক্ষ্য ${g === 50000 ? '৫০ হাজার' : '১ লাখ'}`, `Goal ${g === 50000 ? '50,000' : '1,00,000'}`)}</button>`).join('')}</div>
      <div class="pi-ways">${[['link', 'share', L('শুধু লিংক ও কোড', 'Links and code only'), L('কোনো টাকা লাগে না', 'No money needed')], ['buy', 'cart', L('শুধু বই কিনে বিক্রি', 'Buying and selling only'), L('নিজের এলাকায়, টাকা লাগবে', 'In your area, with money')], ['both', 'layers', L('দুটো মিলিয়ে', 'Both together'), L('লক্ষ্যে পৌঁছানো সহজ', 'An easier goal')]].map(([k, i, t, d]) => `<button type="button" data-way="${k}">${ic(i)}<b>${t}</b><small>${d}</small></button>`).join('')}</div>
      ${[['on', L('অনলাইনে মাসে কত সেট', 'Sets a month online'), 600], ['off', L('নিজে কিনে মাসে কত বই', 'Books a month sold by hand'), 600]].map(([k, t, mx]) => `<label class="pi-r"><span>${t}<b data-v="${k}"></b></span><input type="range" min="0" max="${mx}" step="1" data-r="${k}"></label>`).join('')}
      <div class="pi-out" aria-live="polite"></div></section>
    <section class="card pi-arts"><h3>${L('কীভাবে করবেন', 'How to do it')}</h3>${arts.map(([t, h], i) => `<details${i ? '' : ' open'}><summary>${t}</summary><div class="pg-body">${h}</div></details>`).join('')}</section>`;
  const paint = () => {
    const r = income(view.on, view.off, o);
    for (const k of ['on', 'off']) { $(`[data-r=${k}]`, el).value = view[k]; $(`[data-v=${k}]`, el).textContent = k === 'on' ? L(`${N(view[k])} সেট`, `${view[k]} sets`) : L(`${N(view[k])}টা`, `${view[k]}`); $(`[data-r=${k}]`, el).closest('label').hidden = view.way === (k === 'on' ? 'buy' : 'link'); }
    $$('[data-way]', el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.way === view.way)); const day30 = Math.ceil((view.on || view.off) / 30);
    $$('[data-goal]', el).forEach((x) => x.setAttribute('aria-pressed', Number(x.dataset.goal) === view.goal));
    $('.pi-out', el).innerHTML = `<div class="pt-led">${view.way === 'buy' ? '' : `<div><span>${L('অনলাইন কমিশন ও বোনাস', 'Online commission and bonus')}</span><b>${tk(r.online)}</b></div>`}${view.way === 'link' ? '' : `<div><span>${L('নিজে বিক্রির লাভ', 'Profit from books you sell')}</span><b>${tk(r.hand)}</b></div>`}<div class="sum"><span>${L('মাসে মোট', 'In a month')}</span><b>${tk(r.online + r.hand)}</b></div></div>
      ${view.off ? `<p>${r.small ? L(`${tk(o.cfg.at[0])}-এর কম অর্ডার হয় না, আরও কয়েকটা বই নিন।`, `Orders start at ${tk(o.cfg.at[0])}; add a few books.`) : L(`বই কিনতে লাগবে ${tk(r.cost)}, প্রতি বইয়ে লাভ ${tk(r.each)}।`, `You need ${tk(r.cost)} for the books and earn ${tk(r.each)} on each.`)}</p>` : ''}${view.way === 'both' ? '' : `<p>${view.on ? L(`মানে দিনে প্রায় ${N(day30)} সেট।`, `About ${day30} sets a day.`) : L(`মানে দিনে প্রায় ${N(day30)}টা বই।`, `About ${day30} books a day.`)}</p>`}
      <p class="pt-tip">${view.way === 'buy' ? '' : `${L(`অনলাইনে পুরো সেট ${tk(SET.student)} ধরে।`, `Online: full sets at ${tk(SET.student)}.`)} `}${view.way === 'link' ? '' : `${L(`নিজে বিক্রি একটা বই ${tk(BOOK.mrp)} ধরে, সব বই এক অর্ডারে কিনলে; যাতায়াত আর কুরিয়ার খরচ বাদ যাবে।`, `By hand: single books at ${tk(BOOK.mrp)}, bought in one order; travel and courier costs come off it.`)} `}${L('এটা হিসাব, আয়ের নিশ্চয়তা নয়; আয় নির্ভর করে আপনি কত বিক্রি করলেন তার ওপর।', 'This is a sum, not a promise: your income depends on how much you sell.')}</p>
      ${onBuy ? view.way === 'link' ? '' : `<button type="button" class="pt-b navy" id="piGo">${ic('cart')} ${L('কম দামে বই কিনুন', 'Buy books for less')}</button>` : `<a class="pt-b navy" href="#/partner/join">${L('পার্টনার অ্যাকাউন্ট খুলুন', 'Open a partner account')}</a>`}`;
    if ($('#piGo', el)) $('#piGo', el).onclick = onBuy;
  };
  $$('[data-r]', el).forEach((x) => { x.oninput = () => { view[x.dataset.r] = Number(x.value); view.goal = 0; paint(); }; });
  $$('[data-goal]', el).forEach((x) => { x.onclick = () => { view.goal = Number(x.dataset.goal); plan(); paint(); }; });
  $$('[data-way]', el).forEach((x) => { x.onclick = () => { view.way = x.dataset.way; view.goal = view.goal || 50000; plan(); paint(); }; });
  $('#piB', el).onclick = onBack; paint();
}
