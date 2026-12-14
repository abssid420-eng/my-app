// Default SSC / HSC subject and chapter list.
// Science, math and ICT chapters carry their textbook names; other subjects start as
// "অধ্যায় ১, ২ ..." and can be renamed, added or removed from the admin panel.

const gen = (n) => Array.from({ length: n }, (_, i) => `অধ্যায় ${toBn(i + 1)}`);
// also never lets a value open an HTML tag: numbers typed by others are printed with this
export const toBn = (n) => String(n).replace(/</g, '‹').replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

const RAW = {
  ssc: {
    name: 'SSC',
    subjects: [
      { id: 'bangla1', name: 'বাংলা ১ম পত্র', group: 'common', chapters: gen(20) },
      { id: 'bangla2', name: 'বাংলা ২য় পত্র', group: 'common', chapters: gen(15) },
      {
        id: 'math', name: 'গণিত', group: 'common', chapters: [
          'বাস্তব সংখ্যা', 'সেট ও ফাংশন', 'বীজগাণিতিক রাশি', 'সূচক ও লগারিদম', 'এক চলকবিশিষ্ট সমীকরণ',
          'রেখা, কোণ ও ত্রিভুজ', 'ব্যবহারিক জ্যামিতি', 'বৃত্ত', 'ত্রিকোণমিতিক অনুপাত', 'দূরত্ব ও উচ্চতা',
          'বীজগাণিতিক অনুপাত ও সমানুপাত', 'দুই চলকবিশিষ্ট সরল সহসমীকরণ', 'সসীম ধারা', 'অনুপাত, সদৃশতা ও প্রতিসমতা',
          'ক্ষেত্রফল সম্পর্কিত উপপাদ্য ও সম্পাদ্য', 'পরিমিতি', 'পরিসংখ্যান',
        ],
      },
      { id: 'ict', name: 'তথ্য ও যোগাযোগ প্রযুক্তি', group: 'common', chapters: gen(6) },
      { id: 'bgs', name: 'বাংলাদেশ ও বিশ্বপরিচয়', group: 'common', chapters: gen(15) },
      { id: 'islam', name: 'ইসলাম ও নৈতিক শিক্ষা', group: 'common', chapters: gen(5) },
      { id: 'hindu', name: 'হিন্দুধর্ম ও নৈতিক শিক্ষা', group: 'common', chapters: gen(10) },
      { id: 'science', name: 'বিজ্ঞান', group: 'common', chapters: gen(14) },
      {
        id: 'physics', name: 'পদার্থবিজ্ঞান', group: 'science', chapters: [
          'ভৌত রাশি ও পরিমাপ', 'গতি', 'বল', 'কাজ, ক্ষমতা ও শক্তি', 'পদার্থের অবস্থা ও চাপ',
          'বস্তুর উপর তাপের প্রভাব', 'তরঙ্গ ও শব্দ', 'আলোর প্রতিফলন', 'আলোর প্রতিসরণ', 'স্থির তড়িৎ',
          'চল তড়িৎ', 'তড়িতের চৌম্বক ক্রিয়া', 'আধুনিক পদার্থবিজ্ঞান ও ইলেকট্রনিক্স', 'জীবন বাঁচাতে পদার্থবিজ্ঞান',
        ],
      },
      {
        id: 'chemistry', name: 'রসায়ন', group: 'science', chapters: [
          'রসায়নের ধারণা', 'পদার্থের অবস্থা', 'পদার্থের গঠন', 'পর্যায় সারণি', 'রাসায়নিক বন্ধন',
          'মোলের ধারণা ও রাসায়নিক গণনা', 'রাসায়নিক বিক্রিয়া', 'রসায়ন ও শক্তি', 'এসিড-ক্ষার সমতা',
          'খনিজ সম্পদ: ধাতু-অধাতু', 'খনিজ সম্পদ: জীবাশ্ম', 'আমাদের জীবনে রসায়ন',
        ],
      },
      {
        id: 'biology', name: 'জীববিজ্ঞান', group: 'science', chapters: [
          'জীবন পাঠ', 'জীবকোষ ও টিস্যু', 'কোষ বিভাজন', 'জীবনীশক্তি', 'খাদ্য, পুষ্টি এবং পরিপাক',
          'জীবে পরিবহন', 'গ্যাসীয় বিনিময়', 'রেচন প্রক্রিয়া', 'দৃঢ়তা প্রদান ও চলন', 'সমন্বয়',
          'জীবের প্রজনন', 'জীবের বংশগতি ও বিবর্তন', 'জীবের পরিবেশ', 'জীবপ্রযুক্তি',
        ],
      },
      {
        id: 'hmath', name: 'উচ্চতর গণিত', group: 'science', chapters: [
          'সেট ও ফাংশন', 'বীজগাণিতিক রাশি', 'জ্যামিতি', 'জ্যামিতিক অঙ্কন', 'সমীকরণ', 'অসমতা', 'অসীম ধারা',
          'ত্রিকোণমিতি', 'সূচকীয় ও লগারিদমীয় ফাংশন', 'দ্বিপদী বিস্তৃতি', 'স্থানাঙ্ক জ্যামিতি', 'সমতলীয় ভেক্টর',
          'ঘন জ্যামিতি', 'সম্ভাবনা',
        ],
      },
      { id: 'history', name: 'বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা', group: 'humanities', chapters: gen(11) },
      { id: 'geography', name: 'ভূগোল ও পরিবেশ', group: 'humanities', chapters: gen(12) },
      { id: 'civics', name: 'পৌরনীতি ও নাগরিকতা', group: 'humanities', chapters: gen(10) },
      { id: 'economics', name: 'অর্থনীতি', group: 'humanities', chapters: gen(10) },
      { id: 'accounting', name: 'হিসাববিজ্ঞান', group: 'business', chapters: gen(12) },
      { id: 'finance', name: 'ফিন্যান্স ও ব্যাংকিং', group: 'business', chapters: gen(14) },
      { id: 'business', name: 'ব্যবসায় উদ্যোগ', group: 'business', chapters: gen(12) },
      { id: 'agri', name: 'কৃষিশিক্ষা', group: 'common', chapters: gen(5) },
    ],
  },
  hsc: {
    name: 'HSC',
    subjects: [
      { id: 'bangla1', name: 'বাংলা ১ম পত্র', group: 'common', chapters: gen(26) },
      { id: 'bangla2', name: 'বাংলা ২য় পত্র', group: 'common', chapters: gen(10) },
      {
        id: 'ict', name: 'তথ্য ও যোগাযোগ প্রযুক্তি', group: 'common', chapters: [
          'তথ্য ও যোগাযোগ প্রযুক্তি: বিশ্ব ও বাংলাদেশ প্রেক্ষিত', 'কমিউনিকেশন সিস্টেমস ও নেটওয়ার্কিং',
          'সংখ্যা পদ্ধতি ও ডিজিটাল ডিভাইস', 'ওয়েব ডিজাইন পরিচিতি এবং HTML', 'প্রোগ্রামিং ভাষা', 'ডেটাবেজ ম্যানেজমেন্ট সিস্টেম',
        ],
      },
      {
        id: 'physics1', name: 'পদার্থবিজ্ঞান ১ম পত্র', group: 'science', chapters: [
          'ভৌতজগৎ ও পরিমাপ', 'ভেক্টর', 'গতিবিদ্যা', 'নিউটনিয়ান বলবিদ্যা', 'কাজ, শক্তি ও ক্ষমতা',
          'মহাকর্ষ ও অভিকর্ষ', 'পদার্থের গাঠনিক ধর্ম', 'পর্যাবৃত্ত গতি', 'তরঙ্গ', 'আদর্শ গ্যাস ও গ্যাসের গতিতত্ত্ব',
        ],
      },
      {
        id: 'physics2', name: 'পদার্থবিজ্ঞান ২য় পত্র', group: 'science', chapters: [
          'তাপগতিবিদ্যা', 'স্থির তড়িৎ', 'চল তড়িৎ', 'তড়িৎ প্রবাহের চৌম্বক ক্রিয়া ও চুম্বকত্ব',
          'তাড়িতচৌম্বকীয় আবেশ ও পরিবর্তী প্রবাহ', 'জ্যামিতিক আলোকবিজ্ঞান', 'ভৌত আলোকবিজ্ঞান',
          'আধুনিক পদার্থবিজ্ঞানের সূচনা', 'পরমাণুর মডেল এবং নিউক্লিয়ার পদার্থবিজ্ঞান', 'সেমিকন্ডাক্টর ও ইলেকট্রনিক্স', 'জ্যোতির্বিজ্ঞান',
        ],
      },
      {
        id: 'chemistry1', name: 'রসায়ন ১ম পত্র', group: 'science', chapters: [
          'ল্যাবরেটরির নিরাপদ ব্যবহার', 'গুণগত রসায়ন', 'মৌলের পর্যায়বৃত্ত ধর্ম ও রাসায়নিক বন্ধন', 'রাসায়নিক পরিবর্তন', 'কর্মমুখী রসায়ন',
        ],
      },
      {
        id: 'chemistry2', name: 'রসায়ন ২য় পত্র', group: 'science', chapters: [
          'পরিবেশ রসায়ন', 'জৈব রসায়ন', 'পরিমাণগত রসায়ন', 'তড়িৎ রসায়ন', 'অর্থনৈতিক রসায়ন',
        ],
      },
      {
        id: 'biology1', name: 'জীববিজ্ঞান ১ম পত্র', group: 'science', chapters: [
          'কোষ ও এর গঠন', 'কোষ বিভাজন', 'কোষ রসায়ন', 'অণুজীব', 'শৈবাল ও ছত্রাক', 'ব্রায়োফাইটা ও টেরিডোফাইটা',
          'নগ্নবীজী ও আবৃতবীজী উদ্ভিদ', 'টিস্যু ও টিস্যুতন্ত্র', 'উদ্ভিদ শারীরতত্ত্ব', 'উদ্ভিদ প্রজনন', 'জীবপ্রযুক্তি',
          'জীবের পরিবেশ, বিস্তার ও সংরক্ষণ',
        ],
      },
      {
        id: 'biology2', name: 'জীববিজ্ঞান ২য় পত্র', group: 'science', chapters: [
          'প্রাণীর বিভিন্নতা ও শ্রেণিবিন্যাস', 'প্রাণীর পরিচিতি', 'মানব শারীরতত্ত্ব: পরিপাক ও শোষণ',
          'মানব শারীরতত্ত্ব: রক্ত ও সঞ্চালন', 'মানব শারীরতত্ত্ব: শ্বসন ও শ্বাসক্রিয়া', 'মানব শারীরতত্ত্ব: বর্জ্য ও নিষ্কাশন',
          'মানব শারীরতত্ত্ব: চলন ও অঙ্গচালনা', 'মানব শারীরতত্ত্ব: সমন্বয় ও নিয়ন্ত্রণ', 'মানব জীবনের ধারাবাহিকতা',
          'মানবদেহের প্রতিরক্ষা', 'জিনতত্ত্ব ও বিবর্তন', 'প্রাণীর আচরণ',
        ],
      },
      {
        id: 'hmath1', name: 'উচ্চতর গণিত ১ম পত্র', group: 'science', chapters: [
          'ম্যাট্রিক্স ও নির্ণায়ক', 'ভেক্টর', 'সরলরেখা', 'বৃত্ত', 'বিন্যাস ও সমাবেশ', 'ত্রিকোণমিতিক অনুপাত',
          'সংযুক্ত কোণের ত্রিকোণমিতিক অনুপাত', 'ফাংশন ও ফাংশনের লেখচিত্র', 'অন্তরীকরণ', 'যোগজীকরণ',
        ],
      },
      {
        id: 'hmath2', name: 'উচ্চতর গণিত ২য় পত্র', group: 'science', chapters: [
          'বাস্তব সংখ্যা ও অসমতা', 'যোগাশ্রয়ী প্রোগ্রাম', 'জটিল সংখ্যা', 'বহুপদী ও বহুপদী সমীকরণ', 'দ্বিপদী বিস্তৃতি',
          'কণিক', 'বিপরীত ত্রিকোণমিতিক ফাংশন ও ত্রিকোণমিতিক সমীকরণ', 'স্থিতিবিদ্যা', 'সমতলে বস্তুকণার গতি',
          'বিস্তার পরিমাপ ও সম্ভাবনা',
        ],
      },
      { id: 'accounting1', name: 'হিসাববিজ্ঞান ১ম পত্র', group: 'business', chapters: gen(10) },
      { id: 'accounting2', name: 'হিসাববিজ্ঞান ২য় পত্র', group: 'business', chapters: gen(10) },
      { id: 'management1', name: 'ব্যবসায় সংগঠন ও ব্যবস্থাপনা ১ম পত্র', group: 'business', chapters: gen(10) },
      { id: 'management2', name: 'ব্যবসায় সংগঠন ও ব্যবস্থাপনা ২য় পত্র', group: 'business', chapters: gen(10) },
      { id: 'finance1', name: 'ফিন্যান্স, ব্যাংকিং ও বিমা ১ম পত্র', group: 'business', chapters: gen(10) },
      { id: 'finance2', name: 'ফিন্যান্স, ব্যাংকিং ও বিমা ২য় পত্র', group: 'business', chapters: gen(10) },
      { id: 'marketing1', name: 'উৎপাদন ব্যবস্থাপনা ও বিপণন ১ম পত্র', group: 'business', chapters: gen(10) },
      { id: 'marketing2', name: 'উৎপাদন ব্যবস্থাপনা ও বিপণন ২য় পত্র', group: 'business', chapters: gen(10) },
      { id: 'economics1', name: 'অর্থনীতি ১ম পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'economics2', name: 'অর্থনীতি ২য় পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'civics1', name: 'পৌরনীতি ও সুশাসন ১ম পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'civics2', name: 'পৌরনীতি ও সুশাসন ২য় পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'history1', name: 'ইতিহাস ১ম পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'history2', name: 'ইতিহাস ২য় পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'ihistory1', name: 'ইসলামের ইতিহাস ও সংস্কৃতি ১ম পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'ihistory2', name: 'ইসলামের ইতিহাস ও সংস্কৃতি ২য় পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'geography1', name: 'ভূগোল ১ম পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'geography2', name: 'ভূগোল ২য় পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'sociology1', name: 'সমাজবিজ্ঞান ১ম পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'sociology2', name: 'সমাজবিজ্ঞান ২য় পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'logic1', name: 'যুক্তিবিদ্যা ১ম পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'logic2', name: 'যুক্তিবিদ্যা ২য় পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'statistics1', name: 'পরিসংখ্যান ১ম পত্র', group: 'humanities', chapters: gen(10) },
      { id: 'statistics2', name: 'পরিসংখ্যান ২য় পত্র', group: 'humanities', chapters: gen(10) },
    ],
  },
};

const pad = (n) => String(n).padStart(2, '0');

// Turns the plain lists above into objects with stable chapter ids (c01, c02 ...).
export function defaultCurriculum() {
  const out = { version: 1, levels: {} };
  for (const [lv, data] of Object.entries(RAW)) {
    out.levels[lv] = {
      name: data.name,
      subjects: data.subjects.map((s) => ({
        id: s.id,
        name: s.name,
        group: s.group,
        chapters: s.chapters.map((name, i) => ({ id: 'c' + pad(i + 1), no: i + 1, name })),
      })),
    };
  }
  return out;
}

export const chapterKey = (level, subjectId, chapterId) => `${level}_${subjectId}_${chapterId}`;

export function nextChapterId(subject) {
  let max = 0;
  for (const c of subject.chapters) max = Math.max(max, parseInt(c.id.slice(1), 10) || 0);
  return 'c' + pad(max + 1);
}

export function findChapter(cur, key) {
  const [level, subjectId, chapterId] = String(key).split('.')[0].split('_');
  const lv = cur.levels[level];
  if (!lv) return null;
  const subject = lv.subjects.find((s) => s.id === subjectId);
  if (!subject) return null;
  const chapter = subject.chapters.find((c) => c.id === chapterId);
  if (!chapter) return null;
  return { level, levelName: lv.name, subject, chapter };
}
