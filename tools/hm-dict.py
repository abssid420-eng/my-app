# Builds i18n/hm-en.json: the part of i18n/en.json the /hm offer page uses, so its English version loads
# fast (the whole dictionary is ~480 KB). A text is kept when it appears in the offer page's own files or
# in its saved snapshot (hm/offer.json: product titles, offer texts). A text missed here still turns
# English on the page: js/i18n.js fetches the whole dictionary the first time it meets one.
# Run after changing the offer page's texts or i18n:  python -I -X utf8 tools/hm-dict.py
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ['hm.html', 'js/hm-main.js', 'js/hm-shell.js', 'js/hm-offer.js', 'js/testimonials.js', 'js/ui.js', 'js/bookshop.js',
         'js/agree.js', 'js/coupon.js', 'js/directpay.js', 'js/analytics.js', 'js/pixel.js', 'js/leads.js', 'js/trust.js', 'hm/offer.json']
src = ''
for f in FILES:
    p = ROOT / f
    if p.exists():
        src += '\n' + p.read_text(encoding='utf-8')
# json snapshot texts are escaped (\\uXXXX in some writers): read them as real text too
try:
    src += '\n' + json.dumps(json.loads((ROOT / 'hm/offer.json').read_text(encoding='utf-8')), ensure_ascii=False)
except Exception:
    pass
flat = re.sub(r'\s+', ' ', src)
full = json.loads((ROOT / 'i18n/en.json').read_text(encoding='utf-8'))
out = {}
for k, v in full.items():
    if '#' not in k:
        if k in flat:
            out[k] = v
        continue
    # a text with a number in it: '#' stands for digits or a ${…} in the code
    parts = [re.escape(x) for x in k.split('#')]
    pat = r'(?:[0-9০-৯]+|\$\{[^}]{1,80}\})'.join(parts)
    if len(k.replace('#', '').strip()) >= 3 and re.search(pat, flat):
        out[k] = v
# texts the page builds from pieces that the search above cannot see (found with window.__langMiss)
ALWAYS = ['সব একসাথে · #টি ভিডিও', 'উচ্চতর গণিত কম্বাইন্ড বুক — #টি বই এক মলাটে | Orbit Academy', 'বিকাশ · নগদ · রকেট · কার্ড। কোর্স খুলবে সাথে সাথে, আর মোট থেকে #% কম।',
          'তুমি মোট ৳# বাঁচাচ্ছ', 'অনলাইনে পেমেন্ট করলে আরও ৳# কম লাগবে', 'অনলাইন পেমেন্ট বোনাস #%', 'অনলাইনে পেমেন্ট করলে ৳# (#%) কম লাগবে', '(#% কম)',
          'উপহার: উচ্চতর গণিত কম্বাইন্ড বুক ১ম পত্র — মূল বই + সমাধান বই (English Version)', 'উপহার: উচ্চতর গণিত কম্বাইন্ড বুক ২য় পত্র — মূল বই + সমাধান বই (English Version)',
          'উপহার: উচ্চতর গণিত কম্বাইন্ড বুক ১ম পত্র — মূল বই + সমাধান বই (বাংলা ভার্সন)', 'উপহার: উচ্চতর গণিত কম্বাইন্ড বুক ২য় পত্র — মূল বই + সমাধান বই (বাংলা ভার্সন)']
for k in ALWAYS:
    if k in full:
        out[k] = full[k]
(ROOT / 'i18n/hm-en.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f'hm-en.json: {len(out)} of {len(full)} texts, {len(json.dumps(out, ensure_ascii=False).encode()) // 1024} KB')
