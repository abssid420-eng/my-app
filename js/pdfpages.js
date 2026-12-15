// Turn chosen pages of a PDF into pictures for the "look inside" reader. The PDF is read here in the
// browser; only the pictures of the chosen pages are saved, never the PDF file itself.
import { $, esc, toBn, toast, modal, ic, once, compressImage } from './ui.js';

const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
// the exact files expected: the browser refuses anything else
const HASH = { 'pdf.min.js': 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e', 'pdf.worker.min.js': 'sha384-SnzOobpRMLXZ52iJvZm/C0fYw0OQemTXzTjIsdsfMcrCtCEe9qgzxTd3RSklO5x2' };
const script = (file) => new Promise((ok, no) => {
  const s = document.createElement('script');
  s.integrity = HASH[file]; s.crossOrigin = 'anonymous';
  s.src = CDN + file; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('PDF পড়ার যন্ত্র আনা গেল না — ইন্টারনেট দেখুন')); };
  document.head.appendChild(s);
});
let lib = null;
async function pdfjs() {
  if (!lib) {
    lib = (async () => {
      await script('pdf.min.js');
      await script('pdf.worker.min.js'); // loaded as a plain script, so it works on this page
      return window.pdfjsLib;
    })().catch((e) => { lib = null; throw e; });
  }
  return lib;
}

// asks which pages to show, then calls add(dataUrl) for each of them
export async function addPdfPages(file, room, add) {
  if (room < 1) return toast('আর পাতা নেওয়া যাবে না — কিছু সরান', 'bad');
  if (file.size > 60 * 1024 * 1024) return toast('PDF-টা ৬০MB-এর বেশি — নমুনা অংশটুকু আলাদা PDF করে দিন', 'bad');
  const js = await pdfjs();
  const doc = await js.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const n = doc.numPages;
  const md = modal(`<h2>${ic('file')} কোন পৃষ্ঠাগুলো পড়তে দেবেন?</h2>
    <p class="small muted">${esc(file.name)} — মোট ${toBn(n)} পৃষ্ঠা। সবাই বিনামূল্যে দেখবে, তাই শুধু সূচিপত্র, ভূমিকা আর কয়েকটা নমুনা পাতা দিন (আরও ${toBn(room)}টি নেওয়া যাবে)।</p>
    <label class="field"><span>পৃষ্ঠা নম্বর — যেমন: 1-8 বা 1-4, 12, 20-23</span><input class="input" id="pdfR" value="1-${Math.min(n, room)}"></label>
    <p class="small muted" id="pdfS"></p>
    <div class="row-end"><button class="btn" id="pdfGo">${ic('check')} যোগ করুন</button></div>`);
  $('#pdfGo', md.el).onclick = once($('#pdfGo', md.el), async () => {
    const want = [];
    const text = $('#pdfR', md.el).value.replace(/[০-৯]/g, (c) => '০১২৩৪৫৬৭৮৯'.indexOf(c));
    for (const part of text.split(',')) {
      const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!m) continue;
      for (let i = +m[1]; i <= Math.min(n, +(m[2] || m[1])); i++) if (i >= 1 && !want.includes(i)) want.push(i);
    }
    if (!want.length) return toast('পৃষ্ঠা নম্বর ঠিকভাবে লিখুন', 'bad');
    const list = want.slice(0, room);
    try {
      for (const [k, num] of list.entries()) {
        $('#pdfS', md.el).textContent = `পৃষ্ঠা তৈরি হচ্ছে… ${toBn(k + 1)} / ${toBn(list.length)}`;
        const page = await doc.getPage(num);
        const view = page.getViewport({ scale: 1100 / page.getViewport({ scale: 1 }).width });
        const cv = document.createElement('canvas');
        cv.width = Math.round(view.width); cv.height = Math.round(view.height);
        const x = cv.getContext('2d');
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height);
        await page.render({ canvasContext: x, viewport: view }).promise;
        const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.9));
        await add(await compressImage(new File([blob], `p${num}.jpg`, { type: 'image/jpeg' }), 1000, 220000));
      }
      toast(`${toBn(list.length)}টি পৃষ্ঠা যোগ হলো${want.length > room ? ' (বাকিগুলো ধরেনি)' : ''} — নিচে "সংরক্ষণ" চাপতে ভুলবেন না`, 'ok');
      md.close();
    } catch (e) { toast('PDF থেকে পৃষ্ঠা বানানো গেল না: ' + e.message, 'bad'); }
    return null;
  });
  return null;
}
