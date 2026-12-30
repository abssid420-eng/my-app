// Information pages (about, contact, terms, refund ...). The owner edits them in the admin panel;
// until a page is published, visitors do not see it. Saved as config/page_{id}; the shared facts and
// the list of published pages are in config/siteinfo.
import { esc, ic, toBn } from './ui.js';
import { ORG, CONTACT_KEYS, applyContact, paintContact, waLink } from './config.js';

const DRAFT = {
  about: ['আমাদের সম্পর্কে (About Us)', `অরবিট একাডেমি (Orbit Academy) একটি আধুনিক এডটেক (EdTech) প্ল্যাটফর্ম, একাডেমিক কোচিং এবং প্রকাশনা প্রতিষ্ঠান, যা SSC ও HSC শিক্ষার্থীদের জন্য গণিত, পদার্থবিজ্ঞান, রসায়ন, জীববিজ্ঞান এবং আইসিটি (ICT) বিষয়ে মানসম্মত শিক্ষার সুযোগ তৈরি করে। আমরা বাংলা ও ইংরেজি উভয় ভার্সনের শিক্ষার্থীদের জন্য বোর্ড-ভিত্তিক প্রশ্নব্যাংক, অধ্যায়ভিত্তিক লেকচার শিট, একাডেমিক বই এবং ইন্টারঅ্যাক্টিভ অনলাইন কোর্স সরবরাহ করে থাকি।

আমাদের মূল লক্ষ্য হলো গতানুগতিক মুখস্থবিদ্যার বাইরে গিয়ে সহজ, নির্ভুল ও প্রযুক্তি-নির্ভর শিক্ষণ পদ্ধতির মাধ্যমে শিক্ষার্থীদের দক্ষতা বৃদ্ধি করা।

## আমরা কী দিই
- বোর্ড-ভিত্তিক প্রশ্নব্যাংক ও অধ্যায়ভিত্তিক MCQ প্র্যাকটিস, ব্যাখ্যাসহ
- অধ্যায়ভিত্তিক লেকচার শিট ও একাডেমিক বই
- মডেল টেস্ট, মেরিট লিস্ট ও প্রোগ্রেসের হিসাব
- ইন্টারঅ্যাক্টিভ অনলাইন কোর্স ও ভিডিও ক্লাস
- বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি

## পরিচালক ও প্রতিষ্ঠাতার পরিচিতি
ইঞ্জিনিয়ার আবু বকর সিদ্দিক
প্রতিষ্ঠাতা ও প্রধান নির্বাহী কর্মকর্তা (Founder & CEO), অরবিট একাডেমি
- শিক্ষাগত যোগ্যতা: বিএসসি ইঞ্জিনিয়ারিং (ওয়েট প্রসেস ইঞ্জিনিয়ারিং — WPE), বাংলাদেশ টেক্সটাইল বিশ্ববিদ্যালয় (BUTEX)।
- নেতৃত্ব: সভাপতি (Chairman), সাভার সায়েন্স সোসাইটি (Savar Science Society)।
- অভিজ্ঞতা: গণিত শিক্ষক, চিফ ম্যাথ মেন্টর ও ম্যাথ অলিম্পিয়াড কোচ হিসেবে ৮ বছরেরও বেশি সময় ধরে শিক্ষকতা ও একাডেমিক কনটেন্ট ডেভেলপমেন্টের সাথে যুক্ত। এর আগে উদ্ভাস (Udvash), মেসন একাডেমি (Meson Academy) এবং সুইট এডু (Suite Edu)-তে ফ্যাকাল্টি মেম্বার হিসেবে দায়িত্ব পালন করেছেন।
- অবস্থান: সাভার, ঢাকা।

## প্রতিষ্ঠানের নিবন্ধন (ট্রেড লাইসেন্স অনুযায়ী)
- ব্যবসার নাম (Business Name): TOUR SHONGI
- মালিক (Owner Name): MD ABU BAAKR SIDDIQUE
- ট্রেড লাইসেন্স নং (Trade License No): 20242617278003838
- ব্যবসার ঠিকানা (Business Address): CHAPAIN CRP, CRP-1343, SAVAR, DHAKA
- ব্যবসার ধরন (Type of Business): IT BUSINESS

## যোগাযোগ
- ঠিকানা: {ঠিকানা}
- ফোন ও WhatsApp: {ফোন}
- ইমেইল: {ইমেইল}
- আমরা {সময়} খোলা থাকি।

## About Us (English)
Orbit Academy (orbitacademyonline.com) is a modern EdTech platform, coaching center, and academic publishing initiative dedicated to supporting SSC and HSC students across Bangladesh. We provide comprehensive, board-sorted question banks, structured lecture sheets, academic books, and interactive online courses in Mathematics, Physics, Chemistry, Biology, and ICT for both Bangla and English version students.

Our mission is to make quality education accessible, engaging, and effective through clear concepts and modern learning tools.

## About the Founder & Director
Engineer Abu Baakr Siddique
Founder & CEO, Orbit Academy
- Education: B.Sc. in Wet Process Engineering (WPE), Bangladesh University of Textiles (BUTEX).
- Leadership: Chairman, Savar Science Society.
- Experience: Over 8 years in teaching, problem-solving, Math Olympiad coaching, and educational content development. Previously a faculty member at Udvash, Meson Academy, and Suite Edu.
- Location: Savar, Dhaka, Bangladesh.

## Company Registration (as on the Trade License)
- Business Name: TOUR SHONGI
- Owner Name: MD ABU BAAKR SIDDIQUE
- Trade License No: 20242617278003838 (Savar Union Parishad, Savar, Dhaka)
- Business Address: CHAPAIN CRP, CRP-1343, SAVAR, DHAKA
- Type of Business: IT BUSINESS`],
  contact: ['যোগাযোগ (Contact Us)', `যেকোনো প্রশ্ন, অর্ডার বা রিফান্ডের জন্য আমাদের জানাও।

## অফিসের ঠিকানা
{ঠিকানা}

## ফোন ও WhatsApp
{ফোন}

## ইমেইল
{ইমেইল}

## খোলা থাকে
{সময়}

## নিবন্ধিত তথ্য (ট্রেড লাইসেন্স অনুযায়ী)
- ব্যবসার নাম (Business Name): TOUR SHONGI
- মালিক (Owner Name): MD ABU BAAKR SIDDIQUE
- ট্রেড লাইসেন্স নং (Trade License No): 20242617278003838
- ব্যবসার ঠিকানা (Business Address): CHAPAIN CRP, CRP-1343, SAVAR, DHAKA
- ব্যবসার ধরন (Type of Business): IT BUSINESS
- লাইসেন্স প্রদানকারী: Savar Union Parishad, Savar, Dhaka`],
  terms: ['শর্তাবলি (Terms & Conditions)', `Orbit Academy (orbitacademyonline.com) পরিচালনা করে TOUR SHONGI। এই ওয়েবসাইট বা অ্যাপ ব্যবহার করলে, অ্যাকাউন্ট খুললে বা কিছু কিনলে নিচের শর্তগুলো মেনে নিচ্ছ বলে ধরা হবে।

## সেবাদাতা
- ব্যবসার নাম (Business Name): TOUR SHONGI
- মালিক (Owner Name): MD ABU BAAKR SIDDIQUE
- ট্রেড লাইসেন্স নং (Trade License No): 20242617278003838
- ব্যবসার ঠিকানা (Business Address): CHAPAIN CRP, CRP-1343, SAVAR, DHAKA
- ব্যবসার ধরন (Type of Business): IT BUSINESS
- লাইসেন্স প্রদানকারী: Savar Union Parishad, Savar, Dhaka

## অ্যাকাউন্ট
- সঠিক নাম ও নিজের মোবাইল নম্বর দিতে হবে।
- একটি অ্যাকাউন্ট একজনের ব্যবহারের জন্য; অন্যকে দেওয়া বা ভাগ করা যাবে না।
- পাসওয়ার্ড গোপন রাখার দায়িত্ব ব্যবহারকারীর।

## পণ্য ও সেবা
- আমাদের সেবা: অনলাইন কোর্স, MCQ প্র্যাকটিস ও মডেল টেস্টের সাবস্ক্রিপশন, ভর্তি প্রস্তুতি এবং ছাপা বই ও শিক্ষা উপকরণ।
- প্রতিটি পণ্যের দাম, মেয়াদ ও কী কী পাওয়া যাবে তা কেনার আগে পণ্যের পাতায় লেখা থাকে।
- সব দাম বাংলাদেশি টাকায় (৳)।

## পেমেন্ট
- পেমেন্ট নেওয়া হয় SSLCommerz পেমেন্ট গেটওয়ের মাধ্যমে (বিকাশ, নগদ, রকেট, কার্ড ইত্যাদি) এবং বইয়ের ক্ষেত্রে ক্যাশ অন ডেলিভারিতে।
- অর্ডার বা পেমেন্টের আগে শর্তাবলি, প্রাইভেসি পলিসি ও রিটার্ন-রিফান্ড পলিসিতে সম্মতি দিতে হয়।
- ওয়ালেটের টাকা (গিফট ও বোনাসসহ) দিয়ে শুধু অ্যাপের সাবস্ক্রিপশন কেনা যায়। কোর্স, বই, জেম বা লাইভ ক্লাস ওয়ালেট দিয়ে কেনা যায় না — এগুলোর পেমেন্ট SSLCommerz-এ (বিকাশ, নগদ, রকেট, কার্ড), আর বই ক্যাশ অন ডেলিভারিতেও নেওয়া যায়। ওয়ালেটের টাকা নগদে তোলা যায় না।
- অরবিট জেম অ্যাপের খেলা, ক্যারেক্টার আর সাজের জন্য; খেলতে কারো জেম কাটে না, জিতলে পুরস্কারের জেম অরবিট দেয়। জেম টাকায় ফেরত বা তোলা যায় না।

## ডেলিভারি
- ডিজিটাল পণ্য (কোর্স, সাবস্ক্রিপশন) পেমেন্ট নিশ্চিত হলে সাথে সাথে অ্যাকাউন্টে চালু হয়।
- বই কুরিয়ারে সারা বাংলাদেশে পাঠানো হয়; ডেলিভারি চার্জ অর্ডারের সময় দেখানো হয়।

## রিফান্ড ও বাতিল
রিফান্ড, রিটার্ন ও অর্ডার বাতিলের নিয়ম "রিটার্ন ও রিফান্ড পলিসি" পাতায় আছে। অনুমোদিত রিফান্ড ৭–১০ কর্মদিবসের মধ্যে সম্পন্ন হয়।

## কনটেন্ট
আমাদের প্রশ্ন, ব্যাখ্যা, ভিডিও, শিট ও বইয়ের লেখা অনুমতি ছাড়া কপি, বিক্রি বা শেয়ার করা যাবে না।

## স্বয়ংক্রিয় সংগ্রহ ও AI ব্যবহার নিষেধ
- কোনো বট, স্ক্রিপ্ট, স্ক্র্যাপার, ক্রলার বা AI এজেন্ট দিয়ে আমাদের প্রশ্ন, ব্যাখ্যা, নোট, বই বা অন্য কনটেন্ট স্বয়ংক্রিয়ভাবে সংগ্রহ, ডাউনলোড বা কপি করা নিষেধ।
- আমাদের কনটেন্ট কোনো AI মডেল প্রশিক্ষণে, AI দিয়ে প্রশ্ন বানাতে বা অন্য কোনো প্ল্যাটফর্মে প্রকাশ করতে ব্যবহার করা যাবে না।
- নিজের অ্যাকাউন্ট অন্যকে বা কোনো স্বয়ংক্রিয় টুলকে ব্যবহার করতে দেওয়া যাবে না।
- অস্বাভাবিকভাবে অনেক অধ্যায় খোলা বা দ্রুত কনটেন্ট নামানো হলে অ্যাকাউন্ট সীমিত বা বন্ধ করা হতে পারে, টাকা ফেরত ছাড়া।
- এই নিয়ম ভাঙলে প্রযোজ্য আইন অনুযায়ী (কপিরাইট আইন ও ডিজিটাল নিরাপত্তা সংক্রান্ত আইন) ব্যবস্থা নেওয়া হবে।

## থার্ড-পার্টি বিজ্ঞাপন ও তথ্য
- আমাদের ওয়েবসাইট ও অ্যাপে কোনো থার্ড-পার্টি (অন্য প্রতিষ্ঠানের) বিজ্ঞাপন দেখানো হয় না।
- কখনো কোনো থার্ড-পার্টি বিজ্ঞাপন দেখানো হলে তার সম্পূর্ণ দায় Orbit Academy (TOUR SHONGI)-এর।
- গ্রাহকের কোনো তথ্য কোনো তৃতীয় পক্ষের সাথে শেয়ার হলে তার সম্পূর্ণ দায়ও Orbit Academy (TOUR SHONGI)-এর। কী তথ্য কেন শেয়ার হয়, তা প্রাইভেসি পলিসিতে লেখা আছে।

## অ্যাকাউন্ট বন্ধ
শর্ত ভাঙলে আমরা অ্যাকাউন্ট সাময়িক বা স্থায়ীভাবে বন্ধ করতে পারি।

## যোগাযোগ
ফোন ও WhatsApp: {ফোন} · ইমেইল: {ইমেইল}

সর্বশেষ আপডেট: ২৭ ডিসেম্বর ২০২৬`],
  refund: ['রিটার্ন ও রিফান্ড পলিসি (Return & Refund Policy)', `## কোর্স ও সাবস্ক্রিপশন (ডিজিটাল পণ্য)
- কেনার ৩ দিনের মধ্যে রিফান্ড চাওয়া যাবে, যদি কোর্স বা সাবস্ক্রিপশনের ১০%-এর বেশি ব্যবহার না হয়ে থাকে।
- ভুলে একই জিনিস দুবার কেনা হলে বা টাকা কেটে গেলেও পণ্য চালু না হলে পুরো টাকা ফেরত দেওয়া হবে।
- এর বাইরে ব্যবহার শুরু হওয়া ডিজিটাল পণ্যের টাকা ফেরত দেওয়া হয় না।

## বই ও শিক্ষা উপকরণ
- ভুল বই, ছেঁড়া বা ছাপায় ত্রুটিপূর্ণ বই পেলে হাতে পাওয়ার ৩ দিনের মধ্যে ছবিসহ জানালে বিনা খরচে বদলে দেওয়া হবে, অথবা ফেরত নিয়ে পুরো টাকা দেওয়া হবে।
- পড়া, দাগ দেওয়া বা নষ্ট করা বই ফেরত নেওয়া হয় না।
- কুরিয়ারে পাঠানোর আগে অর্ডার বাতিল করা যায়; অগ্রিম পেমেন্ট থাকলে পুরো টাকা ফেরত দেওয়া হবে।

## ওয়ালেট
ভুলে বেশি টাকা পাঠালে যাচাই করে বাড়তি টাকা ফেরত দেওয়া হবে। গিফট বা বোনাস টাকা ফেরতযোগ্য নয়।

## রিফান্ডের সময়সীমা
রিফান্ডের অনুরোধ অনুমোদিত হওয়ার পর ৭–১০ কর্মদিবসের মধ্যে রিফান্ড সম্পন্ন করা হয়। টাকা যে মাধ্যমে দেওয়া হয়েছিল (বিকাশ, নগদ, রকেট বা কার্ড), সেই মাধ্যমেই ফেরত পাঠানো হয়।

## কীভাবে রিফান্ড চাইবে
অর্ডার নম্বর বা পেমেন্টের তথ্যসহ যোগাযোগ করো — ফোন ও WhatsApp: {ফোন}, ইমেইল: {ইমেইল}। আমরা ২ কর্মদিবসের মধ্যে উত্তর দিই।

## In English
- Courses and subscriptions: a refund can be requested within 3 days of purchase if no more than 10% has been used; duplicate or failed payments are refunded in full.
- Books: wrong, torn or misprinted books reported within 3 days of delivery are replaced free or refunded in full. Orders can be cancelled before dispatch.
- Timeline: once a refund request is approved, the refund is completed within 7–10 working days, to the same payment method.

সর্বশেষ আপডেট: ২৩ ডিসেম্বর ২০২৬`],
  delivery: ['ডেলিভারি পলিসি', `## বই ও উপকরণ
- কুরিয়ারে সারা বাংলাদেশে পাঠানো হয়।
- ঢাকার ভেতরে [কত] দিন, বাইরে [কত] দিন।
- ডেলিভারি চার্জ অর্ডারের সময় দেখানো হয়।

## ডিজিটাল পণ্য
কোর্স ও সাবস্ক্রিপশন পেমেন্ট নিশ্চিত হলে সাথে সাথে অ্যাকাউন্টে চালু হয়।`],
  privacy: ['প্রাইভেসি পলিসি (Privacy Policy)', `Orbit Academy (TOUR SHONGI) তোমার তথ্য কীভাবে নেয়, রাখে ও ব্যবহার করে, তা এখানে লেখা।

## কী তথ্য নিই
নাম, মোবাইল নম্বর, ইমেইল (দিলে), পড়ার প্রোগ্রেস, আর বই অর্ডারের জন্য ঠিকানা।

## কেন নিই
অ্যাকাউন্ট চালানো, পণ্য পৌঁছানো, রেজাল্ট ও প্রোগ্রেস দেখানো আর দরকারি খবর জানানোর জন্য।

## পেমেন্টের তথ্য
কার্ড, বিকাশ বা নগদের নম্বর-পিন আমরা দেখি না বা রাখি না — পেমেন্ট সম্পূর্ণ হয় SSLCommerz-এর নিরাপদ পাতায়।

## কার সাথে শেয়ার হয়
শুধু সেবা দেওয়ার জন্য যতটুকু দরকার:
- বই পৌঁছাতে কুরিয়ার সার্ভিস (নাম, ফোন, ঠিকানা)
- পেমেন্টের জন্য SSLCommerz পেমেন্ট গেটওয়ে
- SMS পাঠাতে SMS সেবাদাতা
- সাইট ও অ্যাকাউন্ট চালাতে Google Firebase
- আমাদের বিজ্ঞাপনের ফল মাপতে Meta Pixel

## থার্ড-পার্টি বিজ্ঞাপন ও দায়
- আমাদের সাইট ও অ্যাপে কোনো থার্ড-পার্টি বিজ্ঞাপন দেখানো হয় না। কখনো দেখানো হলে তার সম্পূর্ণ দায় Orbit Academy (TOUR SHONGI)-এর।
- গ্রাহকের তথ্য কোনো তৃতীয় পক্ষের সাথে শেয়ার হলে তার সম্পূর্ণ দায় Orbit Academy (TOUR SHONGI)-এর।
- আমরা তোমার তথ্য কখনো বিক্রি করি না।

## তথ্যের নিরাপত্তা
তথ্য সুরক্ষিত সার্ভারে রাখা হয়; শুধু অনুমতিপ্রাপ্ত কর্মীরা কাজের প্রয়োজনে দেখতে পারেন।

## তোমার অধিকার
নিজের তথ্য দেখা, ঠিক করা বা অ্যাকাউন্ট মুছে ফেলার জন্য জানাও — ফোন ও WhatsApp: {ফোন}, ইমেইল: {ইমেইল}।

সর্বশেষ আপডেট: ২৩ ডিসেম্বর ২০২৬`],
  delete: ['অ্যাকাউন্ট মুছে ফেলা (Delete Account)', `Orbit Academy-র অ্যাপ বা ওয়েবসাইটের অ্যাকাউন্ট মুছে ফেলতে চাইলে নিচের যেকোনো একভাবে জানাও।

## কীভাবে অনুরোধ করবে
- অ্যাপ বা ওয়েবসাইটে: "আমি" (প্রোফাইল) → "অ্যাকাউন্ট মুছে ফেলার অনুরোধ" চাপো। তোমার আইডি সহ WhatsApp মেসেজ তৈরি হয়ে যাবে, পাঠিয়ে দাও।
- WhatsApp বা ফোন: {হোয়াটসঅ্যাপ} — অ্যাকাউন্টের মোবাইল নম্বর জানাও।
- ইমেইল: {ইমেইল}

## কী মুছে যাবে
নাম, মোবাইল নম্বর, ইমেইল, পড়ার প্রোগ্রেস, পরীক্ষার ফল, গেমের তথ্য আর ওয়ালেট। অনুরোধ পাওয়ার পর ৩০ দিনের মধ্যে মুছে ফেলা হয়, আর হয়ে গেলে জানিয়ে দেওয়া হয়।

## কী রাখা হতে পারে
আইন ও হিসাবের প্রয়োজনে কেনাকাটা ও পেমেন্টের রসিদ (অর্ডার নম্বর, টাকার পরিমাণ, তারিখ)। এগুলো আর কোনো কাজে ব্যবহার হয় না।

## মনে রাখো
অ্যাকাউন্ট মুছে গেলে কেনা কোর্স, প্ল্যান আর ওয়ালেটের টাকা আর ফেরত আনা যায় না।`],
  faq: ['সাধারণ প্রশ্ন', `## অ্যাকাউন্ট কীভাবে খুলব?
"নতুন অ্যাকাউন্ট" চেপে নাম, মোবাইল নম্বর ও পাসওয়ার্ড দাও, তারপর SMS-এর কোড বসাও।

## পাসওয়ার্ড ভুলে গেলে?
লগইন পাতার "পাসওয়ার্ড ভুলে গেছি" চাপো।

## টাকা কীভাবে যোগ করব?
ওয়ালেট পাতায় অঙ্ক লিখে "পেমেন্ট করো" চাপো। বিকাশ, নগদ বা কার্ডে দিলে টাকা সাথে সাথে যোগ হয়।

## প্ল্যান কিনলে কী খুলবে?
সব বিষয়ের প্র্যাকটিসের অধ্যায় ও মডেল টেস্ট।`],
};
export const PAGE_IDS = Object.keys(DRAFT);
// About Us starts with the founder's photo (icons/founder.jpg, served with the site)
export const draftOf = (id) => ({ title: DRAFT[id][0], body: DRAFT[id][1], images: id === 'about' ? ['https://orbitacademyonline.com/icons/founder.jpg'] : [], published: id === 'delete' });
export const titleOf = (id) => (DRAFT[id] || [id])[0];
export const hasBlanks = (text) => /\[[^\]]{1,60}\]/.test(String(text || ''));

// plain text: "## " a heading, "- " a list line, an empty line a new paragraph. Everything is escaped.
export function bodyHtml(body) {
  return String(body || '').replace(/\r/g, '').split(/\n{2,}/).map((block) => {
    let html = '';
    let list = [];
    let para = [];
    const flush = () => {
      if (list.length) { html += `<ul>${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`; list = []; }
      if (para.length) { html += `<p>${para.map(esc).join('<br>')}</p>`; para = []; }
    };
    for (const line of block.split('\n')) {
      if (line.startsWith('## ')) { flush(); html += `<h3>${esc(line.slice(3))}</h3>`; } else if (line.startsWith('- ')) { if (para.length) flush(); list.push(line.slice(2)); } else if (line.trim()) { if (list.length) flush(); para.push(line); }
    }
    flush();
    return html;
  }).join('');
}

let info = null;
export async function siteInfo(S, fresh = false) {
  if (!info || fresh) {
    info = (await S.getOne('config', 'siteinfo').catch(() => null)) || {};
    const values = { ...(info.contact || {}), email: info.email || '' };
    applyContact(values);
    try { localStorage.setItem('orbit_contact', JSON.stringify(Object.fromEntries(CONTACT_KEYS.map((k) => [k, ORG[k]])))); } catch (e) { /* private mode */ }
    paintContact();
  }
  return info;
}

const HERO_LINE = () => ({ about: 'HSC ও SSC-এর প্রস্তুতি, সাভার থেকে সারা দেশে', contact: `আমরা ${ORG.hours} আছি` });
const tiles = () => [
  ['phone', 'কল করো', `tel:+88${ORG.phone}`],
  ['mail', 'ইমেইল', ORG.email && `mailto:${ORG.email}`],
  ['pin', 'ম্যাপ', ORG.map],
  ['users', 'Facebook', ORG.facebook],
  ['video', 'YouTube', ORG.youtube],
].filter((t) => t[2]);
// words in a page's text that always show the current contact details
export const fill = (text) => {
  const v = { 'ফোন': toBn(ORG.phone), 'হোয়াটসঅ্যাপ': toBn(ORG.whatsapp), 'ইমেইল': ORG.email || '[ইমেইল]', 'ঠিকানা': ORG.address, 'সময়': ORG.hours };
  return String(text || '').replace(/\{([^{}]{1,20})\}/g, (m, k) => v[k] || m);
};// real numbers from the question bank: they grow on their own as questions are added
async function showStats(S, el) {
  const idx = await S.getIndex().catch(() => null);
  if (!el || !idx) return;
  const keys = Object.keys(idx);
  const n = [keys.reduce((a, k) => a + (idx[k].count || 0), 0), new Set(keys.map((k) => k.split('.')[0])).size, new Set(keys.map((k) => k.split('.')[0].split('_').slice(0, 2).join('_'))).size];
  if (!n[0]) return;
  el.innerHTML = ['MCQ প্রশ্ন', 'অধ্যায়', 'বিষয়'].map((l, i) => `<span><b>${toBn(n[i])}</b>${l}</span>`).join('');
  el.hidden = false;
}

// ---------- About Us: its own layout, built from the page's text (so it stays editable in admin) ----------
// intro paragraphs -> hero; "## আমরা কী দিই" list -> icon cards; a founder part -> spotlight with the photo;
// "## যোগাযোগ" -> contact tiles; English parts -> folded under "Read in English"; anything else -> a plain card.
const OFFER_ICONS = ['book', 'list', 'trophy', 'video', 'cap', 'target'];
const POINT_ICON = (label) => (/শিক্ষা|Education/i.test(label) ? 'cap' : /নেতৃত্ব|Leader/i.test(label) ? 'trophy' : /অভিজ্ঞতা|Experience/i.test(label) ? 'clock' : /অবস্থান|Location/i.test(label) ? 'pin' : 'check');
const isEnglish = (s) => /^## .*[A-Za-z]/.test(s) && !/[\u0980-\u09FF]/.test(s.split('\n')[0]);
function founderHtml(sec, photo, withPhoto) {
  const [h, name = '', role = '', ...rest] = sec.split('\n');
  const points = rest.filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
  const other = rest.filter((l) => l.trim() && !l.startsWith('- ')).join('\n');
  return `<section class="ab-founder">
    ${withPhoto && photo ? `<div class="ab-fphoto"><img src="${esc(photo)}" alt="${esc(name)}" loading="lazy"></div>` : ''}
    <div class="ab-fbody"><small class="ab-k">${esc(h.slice(3))}</small><h2>${esc(name)}</h2><p class="ab-role">${esc(role)}</p>
      ${other ? `<p>${esc(other)}</p>` : ''}
      <ul class="ab-points">${points.map((p) => { const i = p.indexOf(':'); const label = i > 0 ? p.slice(0, i) : ''; return `<li><span class="ab-pi">${ic(POINT_ICON(label))}</span><span>${label ? `<b>${esc(label)}</b>${esc(p.slice(i + 1))}` : esc(p)}</span></li>`; }).join('')}</ul></div>
  </section>`;
}
function aboutHtml(page) {
  const text = fill(page.body).replace(/\r/g, '');
  const parts = text.split(/\n(?=## )/).filter((s) => s.trim());
  const intro = parts[0] && !parts[0].startsWith('## ') ? parts.shift() : '';
  const okSrc = (src) => /^(data:image\/|https:\/\/)/.test(src || '');
  const photo = (page.images || []).find(okSrc) || '';
  const founderOf = (s) => /^## .*(প্রতিষ্ঠাতা|পরিচালক|Founder|Director)/i.test(s);
  const bn = parts.filter((s) => !isEnglish(s));
  const en = parts.filter(isEnglish);
  const founder = bn.find(founderOf);
  // floating badges on the photo: years of experience and the university in brackets, when the text says them
  const fl = founder ? founder.split('\n') : [];
  const years = (fl.find((l) => /অভিজ্ঞতা/.test(l)) || '').match(/([০-৯\d]+)\s*বছর/);
  const uni = (fl.find((l) => /শিক্ষা/.test(l)) || '').match(/\(([A-Z]{2,})\)/);
  const name = fl[1] || '';
  const paras = intro.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const hero = `<section class="ab-hero">
      <div class="ab-htext"><span class="ab-kick">${ic('sparkle')} আমাদের সম্পর্কে</span>
        <h1>মুখস্থ নয় — <em>বুঝে পড়া</em>, প্রযুক্তির সাহায্যে</h1>
        ${paras[0] ? `<p>${esc(paras[0])}</p>` : ''}
        <div class="ab-cta"><a class="btn big" href="#/signup">ফ্রি শুরু করো</a><a class="btn big ghost" href="#/courses">কোর্স দেখো</a></div></div>
      ${photo ? `<div class="ab-hphoto"><img src="${esc(photo)}" alt="${esc(name)}">${years ? `<span class="ab-chip c1">${ic('clock')} ${esc(years[1])}+ বছরের শিক্ষকতা</span>` : ''}${uni ? `<span class="ab-chip c2">${ic('cap')} ${esc(uni[1])} ইঞ্জিনিয়ার</span>` : ''}</div>` : ''}
    </section>
    <div class="ab-stats" id="docStats" hidden></div>
    ${paras.slice(1).map((p) => `<section class="ab-mission">${ic('target')}<p>${esc(p)}</p></section>`).join('')}`;
  const body = bn.map((s) => {
    if (founderOf(s)) return founderHtml(s, photo, true);
    if (/^## .*(আমরা কী দিই|কী পাবে|সেবা)/.test(s)) {
      const [h, ...rest] = s.split('\n');
      const items = rest.filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
      return `<section class="ab-sec"><h2 class="ab-h">${esc(h.slice(3))}</h2><div class="ab-offer">${items.map((x, i) => `<div class="ab-card"><span class="ab-oi">${ic(OFFER_ICONS[i % OFFER_ICONS.length])}</span><span>${esc(x)}</span></div>`).join('')}</div></section>`;
    }
    if (/^## .*যোগাযোগ/.test(s)) {
      return `<section class="ab-sec"><h2 class="ab-h">${esc(s.split('\n')[0].slice(3))}</h2><div class="card doc-body">${bodyHtml(s.split('\n').slice(1).join('\n'))}</div>
        <nav class="doc-acts">${tiles().map(([ico, label, href]) => `<a href="${esc(href)}" ${href.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}><span>${ic(ico)}</span><b>${label}</b></a>`).join('')}</nav></section>`;
    }
    return `<section class="card doc-body">${bodyHtml(s)}</section>`;
  }).join('');
  const english = en.length ? `<details class="ab-en"><summary>${ic('chat')} Read in English</summary>${en.map((s) => (founderOf(s) ? founderHtml(s, photo, false) : `<section class="card doc-body">${bodyHtml(s)}</section>`)).join('')}</details>` : '';
  return hero + body + english;
}

export async function renderPage(S, root, id, { setTop, staff = false }) {
  if (!DRAFT[id]) { root.innerHTML = '<div class="card">পাতাটি পাওয়া যায়নি।</div>'; return; }
  const saved = await S.getOne('config', `page_${id}`).catch(() => null);
  const page = saved || draftOf(id);
  const site = await siteInfo(S);
  if (!page.published && !staff) { root.innerHTML = '<div class="card muted">পাতাটি শিগগিরই আসছে।</div>'; return; }
  setTop(page.title || titleOf(id), true);
  const head = `<header class="doc-hero"><img src="icons/logo-192.png" alt=""><h1>${esc(page.title || titleOf(id))}</h1>${HERO_LINE()[id] ? `<p>${esc(HERO_LINE()[id])}</p>` : ''}</header>`;
  // each "## " part gets its own card
  // About: a part whose heading names the founder is drawn as a card with the page's first picture
  const okSrc = (src) => /^(data:image\/|https:\/\/)/.test(src || '');
  const photo = id === 'about' ? (page.images || []).find(okSrc) : '';
  let photoUsed = false;
  const cards = fill(page.body).replace(/\r/g, '').split(/\n(?=## )/).filter((s) => s.trim()).map((s) => {
    if (id === 'about' && /^## .*(প্রতিষ্ঠাতা|পরিচালক|Founder|Director)/i.test(s)) {
      const [h, name = '', role = '', ...rest] = s.split('\n');
      const pic = photo && !photoUsed ? (photoUsed = true, `<img class="fd-photo" src="${esc(photo)}" alt="${esc(name)}" loading="lazy">`) : '';
      return `<section class="card doc-body fd-card"><h3>${esc(h.slice(3))}</h3><div class="fd-top">${pic}<div class="fd-who"><b>${esc(name)}</b><span>${esc(role)}</span></div></div>${bodyHtml(rest.join('\n'))}</section>`;
    }
    return `<section class="card doc-body">${bodyHtml(s)}</section>`;
  }).join('');
  const pics = (page.images || []).filter((src) => okSrc(src) && src !== photo).map((src) => `<img class="doc-img" src="${esc(src)}" alt="">`).join('');
  if (id === 'about') {
    root.innerHTML = `<article class="doc ab-page">${page.published ? '' : '<div class="card demo-note small">ড্রাফট — শুধু আপনি দেখছেন। অ্যাডমিন থেকে পাবলিশ করলে সবাই দেখবে।</div>'}${aboutHtml(page)}</article>`;
    showStats(S, root.querySelector('#docStats'));
    footer(root.querySelector('.doc'), site);
    return;
  }
  root.innerHTML = `<article class="doc">
    ${page.published ? '' : '<div class="card demo-note small">ড্রাফট — শুধু আপনি দেখছেন। অ্যাডমিন থেকে পাবলিশ করলে সবাই দেখবে।</div>'}
    ${head}
    ${id === 'contact' || id === 'about' ? `<a class="wa-big" href="${waLink()}" target="_blank" rel="noopener">${ic('chat')}<span><b>WhatsApp-এ মেসেজ দাও</b><small>চাপলেই সরাসরি আমাদের ইনবক্স · ${toBn(ORG.whatsapp)}</small></span></a>` : ''}
    ${id === 'about' ? '<div class="doc-stats" id="docStats" hidden></div>' : ''}
    ${id === 'contact' ? `<nav class="doc-acts">${tiles().map(([ico, label, href]) => `<a href="${esc(href)}" ${href.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}><span>${ic(ico)}</span><b>${label}</b></a>`).join('')}</nav>` : ''}
    ${pics}
    ${cards}
    ${id === 'about' ? '<a class="btn block big" href="#/">প্র্যাকটিস শুরু করো</a>' : ''}
    ${id === 'faq' || id === 'refund' ? '<a class="btn block big ghost" href="#/page/contact">আরও প্রশ্ন? যোগাযোগ করো</a>' : ''}
  </article>`;
  if (id === 'about') showStats(S, root.querySelector('#docStats'));
  footer(root.querySelector('.doc'), site);
}

// links to the published pages, the company facts and the payment methods, under any page
export function footer(el, site) {
  if (!el) return;
  el.querySelector(':scope > .site-foot')?.remove();
  const live = PAGE_IDS.filter((p) => (site.published || []).includes(p));
  const banner = /^(data:image\/|https:\/\/)/.test(site.banner || '') ? `<img class="pay-banner" src="${esc(site.banner)}" alt="Payment Channels — Verified by SSLCommerz" loading="lazy" decoding="async">` : '';
  // the first page has its own footer with the contact details: only add what it does not have
  const own = !!el.querySelector(':scope > .lp-foot2');
  if (own && !live.length && !banner && !site.licence && !site.legalName) return;
  el.insertAdjacentHTML('beforeend', `<footer class="site-foot">
    ${live.length ? `<nav>${live.map((p) => `<a href="#/page/${p}">${titleOf(p)}</a>`).join('')}</nav>` : ''}
    ${banner}
    ${site.legalName ? `<small class="sf-legal">Orbit Academy পরিচালিত হয় <b>${esc(site.legalName)}</b>${site.regAddress ? ` · নিবন্ধিত ঠিকানা: ${esc(site.regAddress)}` : ''}</small>` : ''}
    <small>${[site.licence ? `ট্রেড লাইসেন্স নং: ${esc(site.licence)}` : '', site.email && !own ? `${ic('mail')} ${esc(site.email)}` : ''].filter(Boolean).join(' · ')}</small>
    ${own ? '' : `<small>© ${new Date().getFullYear()} Orbit Academy</small>`}</footer>`);
}
