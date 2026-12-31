// What a partner needs to make a video: pictures of the books, the facts, and ready scripts with their code.
// Facts only, the same ones as on /hm; prices are left out because they can change.
import { $$, esc, ic } from './ui.js';
import { isEn } from './i18n.js';

const L = (bn, en) => (isEn() ? en : bn);
const PICS = [['hm1-bv', '১ম পত্র মূল বই', '1st Paper, Bangla Version'], ['hm2-bv', '২য় পত্র মূল বই', '2nd Paper, Bangla Version'], ['hm1-sol-bv', '১ম পত্র সমাধান', '1st Paper solutions, Bangla Version'], ['hm2-sol-bv', '২য় পত্র সমাধান', '2nd Paper solutions, Bangla Version'], ['hm1-ev', '১ম পত্র English Version', '1st Paper, English Version'], ['hm2-ev', '২য় পত্র English Version', '2nd Paper, English Version']];
const FACTS = () => L([
  'HSC উচ্চতর গণিত ১ম ও ২য় পত্র: দুই পত্রের মূল বই আর সমাধান বই, মোট ৪টি।',
  'বাজারের ছয়টা জনপ্রিয় বইয়ের অঙ্ক এক জায়গায়, তাই একই অঙ্ক বারবার করতে হয় না।',
  '২০টি অধ্যায়, ৬৩টি অনুশীলনী। টাইপ ধরে সাজানো, জরুরি অঙ্ক আগে।',
  'কোন অঙ্ক কোন বোর্ডে এসেছে, পাশেই লেখা। ভর্তি পরীক্ষার প্রশ্ন আলাদা অংশে।',
  'সমাধান বইয়ে প্রতিটি অঙ্কের পূর্ণ সমাধান, ধাপে ধাপে।',
  'সারাদেশে হোম ডেলিভারি, বই হাতে পেয়ে টাকা।',
], [
  'HSC Higher Math 1st and 2nd Paper: main and solution books for both papers, 4 books in all.',
  'The sums of six popular books in one place, so you never repeat the same sum.',
  '20 chapters, 63 exercises. Sorted by type, with the important sums first.',
  'Board years are written beside each sum. Admission questions have their own part.',
  'The solution books solve every sum in full, step by step.',
  'Home delivery all over Bangladesh, cash on delivery.',
]);
const SCRIPTS = (code, gift) => L([
  ['ছোট ভিডিও, ৩০ সেকেন্ড', `HSC উচ্চতর গণিতের জন্য কয়টা বই কিনেছ? দুইটা? তিনটা?\nছয়টা জনপ্রিয় বইয়ের বেশিরভাগ অঙ্কই কিন্তু এক। তাহলে একই অঙ্ক বারবার কেন করবে?\nOrbit Academy-র কম্বাইন্ড বুকে সেই ছয় বইয়ের অঙ্ক এক জায়গায়, টাইপ ধরে সাজানো।\nঅর্ডারের সময় কোড দাও ${code}${gift ? `, সাথে পাবে ${gift}` : ''}।\nলিংক ডেসক্রিপশনে। এটা একটা পার্টনারশিপ ভিডিও।`],
  ['বইয়ের রিভিউ, ১ মিনিট', `এটা Orbit Academy-র উচ্চতর গণিত কম্বাইন্ড বুক। চলো ভেতরটা দেখি।\n[সূচিপত্র দেখান] দুই পত্রে ২০টা অধ্যায়, ৬৩টা অনুশীলনী।\n[একটা অনুশীলনী দেখান] অঙ্কগুলো টাইপ ধরে সাজানো। এক টাইপ শেষ মানে ওই ধরনের অঙ্ক শেষ।\n[পাশের লেখা দেখান] কোন অঙ্ক কোন বোর্ডে এসেছে, পাশেই লেখা।\n[সমাধান বই দেখান] আটকে গেলে সমাধান বইয়ে প্রতিটা ধাপ আছে।\nআমার যেটা ভালো লেগেছে: [নিজের কথা বলুন]।\nকোড ${code} দিয়ে অর্ডার করতে পারো${gift ? `, ${gift} ফ্রি পাবে` : ''}। লিংক ডেসক্রিপশনে। ভিডিওটা Orbit Academy-র সাথে পার্টনারশিপে বানানো।`],
  ['ভর্তি পরীক্ষার্থীদের জন্য, ৪৫ সেকেন্ড', `কলেজের পড়া আর ভর্তি প্রস্তুতি, গণিতে দুটো আলাদা বই লাগবে?\nকম্বাইন্ড বুকে বোর্ডের অঙ্কের সাথে ভর্তি পরীক্ষার প্রশ্ন আলাদা অংশে আছে, সমাধানসহ।\nকলেজে যে অধ্যায় চলছে, সেটা শেষ করে সেই অধ্যায়ের ভর্তির প্রশ্নগুলো করে ফেলো।\nঅর্ডারের সময় কোড ${code}${gift ? `, সাথে ${gift} ফ্রি` : ''}। বই হাতে পেয়ে টাকা দেবে। পার্টনারশিপ ভিডিও, লিংক ডেসক্রিপশনে।`],
], [
  ['Short video, 30 seconds', `How many books have you bought for HSC Higher Math? Two? Three?\nMost sums in the six popular books are the same. So why do them again and again?\nThe Combined Book by Orbit Academy brings those six books together, sorted by type.\nUse my code ${code} when you order${gift ? ` and get ${gift}` : ''}.\nThe link is in the description. This is a partnership video.`],
  ['Book review, 1 minute', `This is the Higher Math Combined Book by Orbit Academy. Let’s look inside.\n[Show the contents] 20 chapters and 63 exercises in two papers.\n[Show an exercise] The sums are sorted by type. Finish a type and you have done that kind.\n[Show the margin] The board and year are written beside the sum.\n[Show the solution book] Every step is there when you get stuck.\nWhat I liked: [say it in your own words].\nOrder with my code ${code}${gift ? ` and get ${gift}` : ''}. The link is in the description. Made in partnership with Orbit Academy.`],
  ['For admission candidates, 45 seconds', `Do you need two different math books for college and for admission?\nThe Combined Book has the admission questions in their own part, with solutions.\nFinish the chapter you are on in college, then do its admission questions.\nUse my code ${code}${gift ? ` and get ${gift}` : ''}. Pay when the books arrive. A partnership video; the link is in the description.`],
]);

export function drawKit(box, b, copy) {
  const gift = L(b.offer.gift || '', b.offer.gift ? b.offer.giftEn || 'a gift' : '');
  const S = SCRIPTS(b.code, gift);
  box.innerHTML = `<section class="card pt-kit"><h3>${L('ভিডিওর জিনিসপত্র', 'For your video')}</h3>
    <div class="pt-pics">${PICS.map(([k, n, e]) => `<a href="bookprev/${k}/cover.jpg" download="orbit-${k}.jpg"><img src="bookprev/${k}/cover-s.jpg" alt="" loading="lazy"><small>${L(n, e)}</small><b>${ic('download')} ${L('নামান', 'Save')}</b></a>`).join('')}</div>
    <h4>${L('বই নিয়ে যা বলতে পারেন', 'What you can say about the books')}</h4><ul class="pt-facts">${FACTS().map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <h4>${L('নমুনা স্ক্রিপ্ট', 'Sample scripts')}</h4>${S.map(([t, x], i) => `<details><summary>${esc(t)}</summary><p>${esc(x).replace(/\n/g, '<br>')}</p><button type="button" class="pt-b soft" data-sc="${i}">${ic('copy')} ${L('কপি', 'Copy')}</button></details>`).join('')}
    <p class="pt-tip">${L('নিজের মতো করে বলুন। দাম বদলাতে পারে, তাই দাম না বলে লিংকে দেখতে বলুন।', 'Say it your own way. Prices can change, so send viewers to the link for them.')}</p></section>`;
  $$('[data-sc]', box).forEach((x) => { x.onclick = () => copy(S[Number(x.dataset.sc)][1], L('স্ক্রিপ্ট কপি হয়েছে', 'Script copied')); });
}
