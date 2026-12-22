// Reads an MCQ Word (.docx) file in the browser and turns it into questions.
// Understands the MCQ Pro book format: numbered stems, "K/L/M/N" option labels in the
// A-Objective font, "উত্তর:", "ব্যাখ্যা:", board tags in [ ], "Type-N: topic" headings,
// "উদ্দীপকের আলোকে ..." shared stems, Word equations, pictures and SutonnyMJ (Bijoy) text.
// Also accepts plain formats like "১. প্রশ্ন", "ক) ... খ) ...", "উত্তর: ক".
import { bijoyToUnicode, isBijoyFont } from './bijoy.js';
import { ommlToMathML } from './omml.js';

const LABELS = ['ক', 'খ', 'গ', 'ঘ'];
const OBJ_MAP = { K: 'ক', L: 'খ', M: 'গ', N: 'ঘ' };
const LATIN_MAP = { a: 'ক', b: 'খ', c: 'গ', d: 'ঘ', A: 'ক', B: 'খ', C: 'গ', D: 'ঘ', 'ⓐ': 'ক', 'ⓑ': 'খ', 'ⓒ': 'গ', 'ⓓ': 'ঘ', 'Ⓐ': 'ক', 'Ⓑ': 'খ', 'Ⓒ': 'গ', 'Ⓓ': 'ঘ' };
const SYMBOL_MAP = {
  F0B4: '×', F0B8: '÷', F0AE: '→', F0AC: '←', F0AB: '↔', F0DE: '⇒', F0DB: '⇔', F0B1: '±', F0B0: '°', F0A3: '≤', F0B3: '≥',
  F0B9: '≠', F0BB: '≈', F070: 'π', F061: 'α', F062: 'β', F067: 'γ', F064: 'δ', F071: 'θ', F06D: 'μ', F06C: 'λ', F077: 'ω',
  F057: 'Ω', F044: 'D', F0D6: '√', F0A5: '∞', F0B6: '∂', F0E5: 'Σ', F073: 'σ', F072: 'ρ', F065: 'ε', F066: 'φ', F0D7: '·',
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const toBnNum = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

const RE = {
  answer: /^[\s►▶•*]*(উত্তর|সঠিক উত্তর|Ans(?:wer)?|Correct\s+answer)\s*[:ঃ\-–]/i,
  expl: /^[\s►▶•*]*(ব্যাখ্যা|সমাধান|Explanation|Solution|Explain|Exp)\s*[:ঃ\-–]/i,
  topic: /^\s*(?:Type|Topic|টাইপ|টপিক)\s*[-–—]?\s*[0-9০-৯]+\s*[:：ঃ]\s*(.*?)\s*$/i,
  tagOnly: /^\s*\[[^\[\]]{2,}\]\s*$/,
  stimIntro: /(উদ্দীপক|অনুচ্ছেদ|তথ্যের|চিত্রের|চিত্রটি|নিচের.*পড়).*(উত্তর\s*দাও)|\b(read|observe|study|look\s+at|see|consider)\b.*\banswer\b.*\bquestions?\b|\banswer\s+the\s+(following|next)\b.*\bquestions?\b/i,
  correctLineEn: /which\s+(one\s+)?of\s+the\s+following\s+is\s+correct/i,
  statement: /^\s*\(?(?:i|ii|iii|iv|v)\s*[\.\)]\s*/,
  correctLine: /নিচের\s*কোনটি\s*সঠিক/,
  textNum: /^\s*[০-৯0-9]{1,3}\s*[.।)]\s+/,
  sectionTable: /Type\s*No|Topic\s*Name/i,
};

function kids(el, name) {
  const out = [];
  if (!el) return out;
  for (const c of el.children) if (!name || c.localName === name) out.push(c);
  return out;
}
const kid = (el, name) => kids(el, name)[0] || null;
function desc(el, name) {
  return el ? el.getElementsByTagNameNS('*', name) : [];
}
const attr = (el, name) => (el ? el.getAttribute('w:' + name) ?? el.getAttribute(name) : null);

// ---------- package helpers ----------
async function readText(zip, path) {
  const f = zip.file(path);
  return f ? f.async('string') : '';
}
function parseXml(text) {
  return new DOMParser().parseFromString(text, 'application/xml');
}

function readRels(xml) {
  const map = {};
  if (!xml) return map;
  for (const r of parseXml(xml).getElementsByTagName('Relationship')) {
    map[r.getAttribute('Id')] = r.getAttribute('Target');
  }
  return map;
}

function readNumbering(xml) {
  // numId -> { ilvl -> numFmt }
  const res = {};
  if (!xml) return res;
  const doc = parseXml(xml);
  const abs = {};
  for (const a of desc(doc, 'abstractNum')) {
    const id = attr(a, 'abstractNumId');
    const lv = {};
    for (const l of kids(a, 'lvl')) lv[attr(l, 'ilvl')] = attr(kid(l, 'numFmt'), 'val') || 'decimal';
    abs[id] = lv;
  }
  for (const n of desc(doc, 'num')) {
    if (n.parentNode && n.parentNode.localName !== 'numbering') continue;
    res[attr(n, 'numId')] = abs[attr(kid(n, 'abstractNumId'), 'val')] || {};
  }
  return res;
}

function readStyles(xml) {
  const styles = {};
  let defFont = '';
  if (!xml) return { styles, defFont };
  const doc = parseXml(xml);
  const dd = desc(doc, 'docDefaults')[0];
  if (dd) {
    const f = desc(dd, 'rFonts')[0];
    if (f) defFont = attr(f, 'ascii') || attr(f, 'hAnsi') || '';
  }
  for (const s of desc(doc, 'style')) {
    const id = attr(s, 'styleId');
    const rpr = kid(s, 'rPr');
    const f = rpr && kid(rpr, 'rFonts');
    const ppr = kid(s, 'pPr');
    const np = ppr && kid(ppr, 'numPr');
    styles[id] = {
      basedOn: attr(kid(s, 'basedOn'), 'val'),
      font: f ? attr(f, 'ascii') || attr(f, 'hAnsi') || '' : '',
      numId: np ? attr(kid(np, 'numId'), 'val') : null,
    };
  }
  return { styles, defFont };
}

function styleChain(styles, id, key) {
  let guard = 0;
  while (id && styles[id] && guard++ < 20) {
    if (styles[id][key]) return styles[id][key];
    id = styles[id].basedOn;
  }
  return null;
}

// ---------- paragraph tokens ----------
function runTokens(r, ctx, toks, pFont) {
  const rpr = kid(r, 'rPr');
  let font = '';
  let b = false, i = false, va = '';
  if (rpr) {
    const f = kid(rpr, 'rFonts');
    if (f) font = attr(f, 'ascii') || attr(f, 'hAnsi') || attr(f, 'cs') || '';
    if (!font) {
      const rs = attr(kid(rpr, 'rStyle'), 'val');
      if (rs) font = styleChain(ctx.styles, rs, 'font') || '';
    }
    const bEl = kid(rpr, 'b');
    b = !!bEl && attr(bEl, 'val') !== '0' && attr(bEl, 'val') !== 'false';
    const iEl = kid(rpr, 'i');
    i = !!iEl && attr(iEl, 'val') !== '0' && attr(iEl, 'val') !== 'false';
    va = attr(kid(rpr, 'vertAlign'), 'val') || '';
  }
  if (!font) font = pFont;
  const bijoy = isBijoyFont(font);
  const objective = /A-?Objective/i.test(font);

  for (const c of r.children) {
    switch (c.localName) {
      case 't': {
        let s = c.textContent.replace(/​/g, '');
        if (!s) break;
        if (objective) {
          // option labels: K L M N -> ক খ গ ঘ
          let buf = '';
          for (const ch of s) {
            if (OBJ_MAP[ch]) {
              if (buf) { toks.push({ t: 'text', s: buf, b, i, va }); buf = ''; }
              toks.push({ t: 'label', ch: OBJ_MAP[ch] });
            } else buf += ch;
          }
          if (buf) toks.push({ t: 'text', s: buf, b, i, va });
          break;
        }
        if (bijoy) s = bijoyToUnicode(s);
        toks.push({ t: 'text', s, b, i, va });
        break;
      }
      case 'tab': case 'ptab': toks.push({ t: 'tab' }); break;
      case 'br': case 'cr': toks.push({ t: 'br' }); break;
      case 'noBreakHyphen': toks.push({ t: 'text', s: '-', b, i, va }); break;
      case 'sym': {
        const code = (attr(c, 'char') || '').toUpperCase();
        const ch = SYMBOL_MAP[code] || (code ? String.fromCharCode(parseInt(code, 16) & 0xff) : '');
        if (ch) toks.push({ t: 'text', s: ch, b, i, va });
        break;
      }
      case 'drawing': imageTok(c, ctx, toks); break;
      case 'pict': case 'object': imageTok(c, ctx, toks, true); break;
      case 'AlternateContent': {
        const choice = kid(c, 'Choice') || kid(c, 'Fallback');
        if (choice) imageTok(choice, ctx, toks);
        break;
      }
      default: break;
    }
  }
}

function imageTok(el, ctx, toks, vml) {
  let id = null;
  const blip = desc(el, 'blip')[0];
  if (blip) id = blip.getAttribute('r:embed');
  if (!id) {
    const im = desc(el, 'imagedata')[0];
    if (im) id = im.getAttribute('r:id');
  }
  if (!id || !ctx.rels[id]) return;
  let target = ctx.rels[id];
  const path = target.startsWith('/') ? target.slice(1) : 'word/' + target.replace(/^\.\//, '');
  const tok = { t: 'img', path, src: null, bad: false, vml: !!vml };
  // the size the picture has in Word (points), so a sheet prints it as big as the book does
  const ext = desc(el, 'extent')[0];
  if (ext && +ext.getAttribute('cx') > 0) { tok.w = Math.round(+ext.getAttribute('cx') / 12700); tok.h = Math.round(+ext.getAttribute('cy') / 12700); }
  else {
    const sh = desc(el, 'shape')[0];
    const st = (sh && sh.getAttribute('style')) || '';
    const pt = (k) => { const m = st.match(new RegExp(k + '\\s*:\\s*([\\d.]+)(pt|in|px)?', 'i')); if (!m) return 0; const v = +m[1]; return Math.round(m[2] === 'in' ? v * 72 : m[2] === 'px' ? v * 0.75 : v); };
    if (pt('width')) { tok.w = pt('width'); tok.h = pt('height'); }
  }
  ctx.images.push(tok);
  toks.push(tok);
}

function walkInline(node, ctx, toks, pFont) {
  for (const c of node.children) {
    switch (c.localName) {
      case 'r': runTokens(c, ctx, toks, pFont); break;
      case 'oMath': case 'oMathPara':
        try { toks.push({ t: 'math', html: ommlToMathML(c) }); } catch { toks.push({ t: 'text', s: '[সমীকরণ]' }); }
        break;
      case 'hyperlink': case 'smartTag': case 'ins': case 'fldSimple': case 'customXml': case 'sdt': case 'sdtContent':
        walkInline(c, ctx, toks, pFont);
        break;
      default: break;
    }
  }
}

function plainOf(toks) {
  let s = '';
  for (const t of toks) {
    if (t.t === 'text') s += t.s;
    else if (t.t === 'tab') s += '\t';
    else if (t.t === 'br') s += '\n';
    else if (t.t === 'label') s += t.ch;
    else if (t.t === 'math') s += '⧫';
    else if (t.t === 'img') s += '▣';
  }
  return s;
}

// Split plain-text option labels like "ক) ...  খ) ..." or "(a) ..." into label tokens.
function splitTextLabels(toks) {
  const out = [];
  let atStart = true;
  for (const t of toks) {
    if (t.t !== 'text') {
      out.push(t);
      if (t.t === 'tab' || t.t === 'br') atStart = true;
      else atStart = false;
      continue;
    }
    const parts = t.s.split(/(\s{2,}|\t)(?=\(?[কখগঘ]\s*[\)\.]\s|[ⓐ-ⓓⒶ-Ⓓ])/);
    for (const part of parts) {
      if (!part) continue;
      if (/^(\s{2,}|\t)$/.test(part)) { out.push({ t: 'tab' }); atStart = true; continue; }
      let s = part;
      if (atStart) {
        const m = s.match(/^\s*\(?([কখগঘ])\s*[\)\.]\s*/) || s.match(/^\s*([ⓐ-ⓓⒶ-Ⓓ])\s*/) || s.match(/^\s*\(([a-dA-D])\)\s*/) || s.match(/^\s*([a-d])\)\s*/);
        if (m) {
          out.push({ t: 'label', ch: LABELS.includes(m[1]) ? m[1] : LATIN_MAP[m[1]] });
          s = s.slice(m[0].length);
        }
      }
      if (s) {
        out.push({ ...t, s });
        if (s.trim()) atStart = false;
      }
    }
  }
  return out;
}

function paragraphBlock(p, ctx) {
  const ppr = kid(p, 'pPr');
  const pStyle = ppr ? attr(kid(ppr, 'pStyle'), 'val') : null;
  let pFont = '';
  if (ppr) {
    const rpr = kid(ppr, 'rPr');
    const f = rpr && kid(rpr, 'rFonts');
    if (f) pFont = attr(f, 'ascii') || attr(f, 'hAnsi') || '';
  }
  if (!pFont) pFont = styleChain(ctx.styles, pStyle, 'font') || ctx.defFont || '';

  let numId = null, ilvl = '0';
  const np = ppr && kid(ppr, 'numPr');
  if (np) {
    numId = attr(kid(np, 'numId'), 'val');
    ilvl = attr(kid(np, 'ilvl'), 'val') || '0';
  } else if (pStyle) {
    numId = styleChain(ctx.styles, pStyle, 'numId');
  }
  let isNum = false, isBullet = false;
  if (numId && numId !== '0') {
    const fmt = (ctx.numbering[numId] || {})[ilvl] || 'decimal';
    if (fmt === 'bullet' || fmt === 'none') isBullet = true;
    else isNum = true;
  }

  let raw = [];
  walkInline(p, ctx, raw, pFont);
  // "(", "ক", ") text" in separate runs: join them so the label is seen
  let k = 0;
  while (k < raw.length && k < 5 && raw[k].t === 'text') k++;
  if (k > 1) {
    const lead = raw.slice(0, k).map((t) => t.s).join('');
    const m = lead.match(/^\s*\(?\s*[কখগঘ]\s*[\)\.]/);
    if (m) {
      let n = 0;
      let len = 0;
      while (n < k && len < m[0].length) { len += raw[n].s.length; n++; }
      if (n > 1) raw = [{ ...raw[n - 1], s: raw.slice(0, n).map((t) => t.s).join('') }, ...raw.slice(n)];
    }
  }
  const toks = splitTextLabels(raw);
  let plain = plainOf(toks);
  // a typed number like "১." is removed later, only if the line really starts a question
  // (explanations also have numbered lines that must stay as they are)
  if (!isNum && RE.textNum.test(plain) && !RE.answer.test(plain)) isNum = true;
  return { type: 'p', toks, plain, isNum, isBullet, numId: isNum ? numId || 'text' : null, startsTab: /^[\t ]*\t/.test(plain) || /^\s{3,}/.test(plain) };
}

function tableBlock(tbl, ctx) {
  const rows = [];
  for (const tr of kids(tbl, 'tr')) {
    const cells = [];
    let col = 0;
    for (const tc of kids(tr, 'tc')) {
      const pr = kid(tc, 'tcPr');
      const span = parseInt(attr(kid(pr, 'gridSpan'), 'val') || '1', 10) || 1;
      const vmEl = kid(pr, 'vMerge');
      const vm = vmEl ? (attr(vmEl, 'val') === 'restart' ? 'restart' : 'continue') : null;
      const paras = [];
      for (const c of tc.children) {
        if (c.localName === 'p') paras.push(paragraphBlock(c, ctx));
        else if (c.localName === 'tbl') paras.push(tableBlock(c, ctx));
      }
      cells.push({ col, span, vm, paras });
      col += span;
    }
    rows.push(cells);
  }
  const text = tbl.textContent || '';
  return { type: 'tbl', rows, plain: text };
}

// ---------- html ----------
function tokHtml(t) {
  if (t.t === 'text') {
    let h = esc(t.s);
    if (t.va === 'superscript') h = `<sup>${h}</sup>`;
    else if (t.va === 'subscript') h = `<sub>${h}</sub>`;
    if (t.b) h = `<b>${h}</b>`;
    if (t.i) h = `<i>${h}</i>`;
    return h;
  }
  if (t.t === 'math') return t.html;
  if (t.t === 'label') return `(${t.ch})`;
  if (t.t === 'br') return '<br>';
  if (t.t === 'img') {
    if (t.src) return t.w ? `<img src="${t.src}" alt="" data-pt="${t.w}" style="width:${t.w}pt;max-width:100%;height:auto">` : `<img src="${t.src}" alt="">`;
    return '<span class="img-missing">[ছবি দেখানো যাচ্ছে না]</span>';
  }
  return '';
}

// Joins neighbouring text runs that share formatting, so "<b>ব্যাখ্যা</b><b>:</b>" becomes one run.
function mergeText(toks) {
  const out = [];
  for (const t of toks) {
    const p = out[out.length - 1];
    if (t.t === 'text' && p && p.t === 'text' && p.b === t.b && p.i === t.i && p.va === t.va) out[out.length - 1] = { ...p, s: p.s + t.s };
    else out.push(t);
  }
  return out;
}

function toksToHtml(toks) {
  toks = mergeText(toks);
  let out = '';
  let started = false;
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.t === 'tab') {
      if (!started) continue;
      const next = toks.slice(k + 1).find((x) => x.t !== 'tab');
      if (next && next.t === 'text' && RE.statement.test(next.s)) out += '<br>';
      else out += ' &nbsp; ';
      continue;
    }
    if (!started && t.t === 'text' && !t.s.trim()) continue;
    if (!started && t.t === 'text') { out += tokHtml({ ...t, s: t.s.replace(/^\s+/, '') }); started = true; continue; }
    out += tokHtml(t);
    started = true;
  }
  return out.replace(/(\s|&nbsp;)+$/g, '').trim();
}

function blockHtml(b) {
  if (b.type === 'p') return toksToHtml(b.toks);
  const rows = b.rows;
  // rowspan for vertically merged cells
  const spanAt = (r, col) => {
    let n = 1;
    for (let k = r + 1; k < rows.length; k++) {
      const c = rows[k].find((x) => x.col === col);
      if (c && c.vm === 'continue') n++;
      else break;
    }
    return n;
  };
  let h = '<div class="tbl-wrap"><table>';
  rows.forEach((cells, r) => {
    h += '<tr>';
    for (const c of cells) {
      if (c.vm === 'continue') continue;
      const rs = c.vm === 'restart' ? spanAt(r, c.col) : 1;
      const inner = c.paras.map(blockHtml).filter(Boolean).join('<br>');
      h += `<td${c.span > 1 ? ` colspan="${c.span}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}>${inner}</td>`;
    }
    h += '</tr>';
  });
  return h + '</table></div>';
}

// ---------- images ----------
async function resolveImages(zip, images, onProgress) {
  const cache = {};
  let done = 0;
  for (const tok of images) {
    const ext = (tok.path.split('.').pop() || '').toLowerCase();
    if (!['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'].includes(ext)) {
      tok.bad = true;
      continue;
    }
    if (!(tok.path in cache)) {
      const f = zip.file(tok.path);
      cache[tok.path] = f ? await compressImage(await f.async('blob'), ext) : null;
    }
    tok.src = cache[tok.path];
    if (!tok.src) tok.bad = true;
    done++;
    if (onProgress) onProgress(done, images.length);
  }
}

async function compressImage(blob, ext) {
  try {
    const bmp = await createImageBitmap(blob);
    const max = 900;
    const scale = Math.min(1, max / bmp.width);
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.drawImage(bmp, 0, 0, w, h);
    return cv.toDataURL('image/jpeg', 0.82);
  } catch {
    return null;
  }
}

// For the admin: turn a picked/pasted image into the same compressed data URL.
export async function imageFileToDataUrl(file) {
  const ext = (file.type.split('/')[1] || 'png').toLowerCase();
  const url = await compressImage(file, ext);
  if (!url) throw new Error('ছবিটা পড়া যায়নি');
  return url;
}
export const MISSING_IMG = '<span class="img-missing">[ছবি দেখানো যাচ্ছে না]</span>';

// ---------- ids ----------
export function hashId(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return 'q' + (h >>> 0).toString(36);
}
const stripTags = (h) => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// ---------- main ----------
// keepDom: also return the XML document, its blocks and the zip, plus each question's
// place in the document (q.src, q.stimSrc) — used to update the original file later.
export async function parseDocx(arrayBuffer, { onProgress, keepDom = false } = {}) {
  const JSZip = window.JSZip;
  if (!JSZip) throw new Error('JSZip লোড হয়নি। ইন্টারনেট সংযোগ দেখুন।');
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docXml = await readText(zip, 'word/document.xml');
  if (!docXml) throw new Error('এটা বৈধ Word (.docx) ফাইল নয়।');
  const ctx = {
    rels: readRels(await readText(zip, 'word/_rels/document.xml.rels')),
    numbering: readNumbering(await readText(zip, 'word/numbering.xml')),
    ...readStyles(await readText(zip, 'word/styles.xml')),
    images: [],
  };

  const doc = parseXml(docXml);
  const body = desc(doc, 'body')[0];
  const blocks = [];
  const collect = (node) => {
    for (const c of node.children) {
      if (c.localName === 'p') blocks.push({ ...paragraphBlock(c, ctx), el: c });
      else if (c.localName === 'tbl') {
        const cells = kids(c, 'tr').flatMap((tr) => kids(tr, 'tc'));
        const cellText = (tc) => (tc.textContent || '').trim();
        // a question in a box (one cell holding the question, its options, "উত্তর:" and the explanation):
        // read what is inside the box as if it were on the page
        if (cells.length === 1 && kids(cells[0], 'p').some((p) => RE.answer.test((p.textContent || '').trim()))) { collect(cells[0]); continue; }
        // options laid out in a grid: (ক) (খ) / (গ) (ঘ), one per cell -> one option line each
        const lab = cells.map((tc) => (cellText(tc).match(/^\(?\s*([কখগঘ])\s*[)\.।]/) || [])[1]).filter(Boolean);
        if (cells.length === 4 && lab.join('') === LABELS.join('')) { for (const tc of cells) collect(tc); continue; }
        blocks.push({ ...tableBlock(c, ctx), el: c });
      } else if (c.localName === 'sdt') { const sc = kid(c, 'sdtContent'); if (sc) collect(sc); }
    }
  };
  collect(body);
  blocks.forEach((b, i) => { b.idx = i; });

  await resolveImages(zip, ctx.images, onProgress);

  const result = buildQuestions(blocks);
  if (keepDom) Object.assign(result, { _doc: doc, _blocks: blocks, _zip: zip, _rels: ctx.rels });
  else for (const q of result.questions) { delete q.src; delete q.stimSrc; }
  return result;
}

// Where the "... উত্তর দাও:" intro ends in a line (index after the colon), or -1.
function stimIntroEnd(plain) {
  const m = plain.match(/উত্তর\s*দাও\s*[:ঃ।]?|\bquestions?\s*[:.]?(?=\s|$)|\banswer\b[^:]{0,80}:/i);
  if (!m) return -1;
  return m.index + m[0].length;
}

// The part of a paragraph after plain-text position `cut`, as its own block (null if empty).
function blockAfter(b, cut) {
  if (cut < 0 || cut >= b.plain.length) return null;
  const toks = [];
  let pos = 0;
  for (const t of b.toks) {
    const len = t.t === 'text' ? t.s.length : t.t === 'math' || t.t === 'img' || t.t === 'label' || t.t === 'tab' || t.t === 'br' ? 1 : 0;
    if (pos + len <= cut) { pos += len; continue; }
    if (t.t === 'text' && pos < cut) toks.push({ ...t, s: t.s.slice(cut - pos) });
    else toks.push(t);
    pos += len;
  }
  const plain = plainOf(toks);
  if (!plain.trim()) return null;
  return { type: 'p', toks, plain, isNum: false, isBullet: false, numId: null, kind: 'other' };
}

function classify(b) {
  if (b.type === 'tbl') return RE.sectionTable.test(b.plain) ? 'section' : 'table';
  const p = b.plain.replace(/​/g, '');
  const trimmed = p.replace(/^[\s\t]+/, '');
  if (!trimmed.trim()) return b.toks.some((t) => t.t === 'img' || t.t === 'math') ? 'other' : 'empty';
  if (RE.answer.test(trimmed)) return 'answer';
  if (RE.expl.test(trimmed)) return 'expl';
  if (RE.topic.test(trimmed)) return 'topic';
  const first = b.toks.find((t) => !(t.t === 'tab' || (t.t === 'text' && !t.s.trim())));
  if (first && first.t === 'label') return 'option';
  // the intro sits at the start; the stem itself may follow on the same line
  if (!b.isNum && RE.stimIntro.test(trimmed.slice(0, 160)) && stimIntroEnd(trimmed) >= 0) return 'stim';
  if (RE.tagOnly.test(trimmed)) return 'tag';
  if (b.isNum && !b.isBullet) return 'qstart';
  return 'other';
}

function buildQuestions(blocks) {
  const questions = [];
  const warnings = [];
  const topics = [];
  let topic = '';
  let q = null;
  let phase = 'idle'; // idle | stem | opts | ans
  let buf = [];
  let stim = null; // { id, blocks: [], tags: [], remaining }
  let stimOpen = false;
  let stimSeq = 0;
  let seq = 0; // running question number, as Word shows it
  const attempts = []; // every question-like block, kept or not

  const newQ = (stemBlocks, no) => {
    const nq = { no: no || ++seq, topic, tags: [], stemBlocks: [...stemBlocks], opts: [], ans: -1, expl: [], stim: null, flags: new Set() };
    if (stim && stim.remaining > 0) {
      nq.stim = stim;
      stim.qs = (stim.qs || 0) + 1;
      stim.remaining--;
      if (stim.remaining <= 0) stimOpen = false;
    }
    return nq;
  };

  const finalize = () => {
    if (!q) return;
    const cur = q;
    q = null;
    phase = 'idle';
    const fail = (reason, snip) => attempts.push({ no: cur.no, ok: false, reason, snippet: snip, opts: cur.opts.length, sawAnswer: !!cur.sawAnswer });
    if (cur.opts.length === 0) { // not an MCQ (theory, short question, CQ part) unless it sits among MCQs
      fail('অপশন পাওয়া যায়নি', stripTags(cur.stemBlocks.map(blockHtml).join(' ')).slice(0, 80));
      return;
    }
    if (cur.opts.some((o) => typeof o !== 'string')) { // options seen but no "উত্তর:" line followed
      const stemTxt = stripTags(cur.stemBlocks.map(blockHtml).join(' '));
      if (/^উদ্দীপক\s*[:：]/.test(stemTxt)) return; // creative-question stimulus with (ক)(খ)(গ)(ঘ) parts, not an MCQ
      fail('উত্তর লাইন পাওয়া যায়নি', stemTxt.slice(0, 80));
      return;
    }
    const stemParts = [];
    for (const b of cur.stemBlocks) {
      let h = blockHtml(b);
      // "[tag]" at the line's end, bold/italic or not
      h = h.replace(/(?:\s|&nbsp;)*(?:<(?:b|i|u|strong|em)>)*\[([^\[\]<>]{2,})\](?:<\/(?:b|i|u|strong|em)>)*\s*$/g, (m, tag) => { cur.tags.push(unesc(tag).trim()); return ''; });
      h = h.replace(/(\s|&nbsp;)+$/g, '');
      if (h.trim()) stemParts.push(h);
    }
    let stem = stemParts.join('<br>');
    // a board tag that wraps onto the next line
    stem = stem.replace(/(?:\s|&nbsp;)*\[((?:[^\[\]<>]|<br>){2,})\]\s*$/, (m, tag) => { cur.tags.push(unesc(tag.replace(/<br>/g, ' ')).trim()); return ''; })
      .replace(/(\s|&nbsp;|<br>)+$/g, '');
    const snippet = stripTags(stem).slice(0, 80) || stripTags(cur.opts.join(' ')).slice(0, 80);
    if (cur.opts.length !== 4) {
      fail(`অপশন ${toBnNum(cur.opts.length)}টি পাওয়া গেছে (৪টি লাগে)`, snippet);
      return;
    }
    if (!stem) {
      fail('প্রশ্নের লেখা পাওয়া যায়নি', snippet);
      return;
    }
    const allBlocks = [...cur.stemBlocks, ...(cur.stim ? cur.stim.blocks : []), ...cur.optBlocks, ...cur.expl];
    const hasBadImg = allBlocks.some((b) => blockHasBadImage(b));
    const stimHtml = cur.stim ? cur.stim.blocks.map(blockHtml).filter(Boolean).join('<br>') : '';
    let tags = cur.tags.length ? cur.tags : cur.stim ? cur.stim.tags : [];
    const expl = cur.expl.map(blockHtml).filter(Boolean).join('<br>').replace(EXPL_PREFIX, '$1$3').replace(/^(<b><\/b>|<i><\/i>|<strong><\/strong>)+/, '');
    // a creative-question block: its four parts (ক)(খ)(গ)(ঘ) look like options and its answers start with "(ক)"
    if (cur.ans < 0 && cur.sawAnswer && /^\s*\(?\s*ক\s*\)/.test(stripTags(expl))) return;
    const item = {
      id: hashId(stripTags(stimHtml) + '|' + stripTags(stem) + '|' + cur.opts.map(stripTags).join('|')),
      no: cur.no,
      topic: cur.topic,
      tags: tags.join('; '),
      stim: stimHtml,
      stem,
      opts: cur.opts,
      ans: cur.ans,
      expl,
    };
    const warn = [];
    if (item.ans < 0) warn.push('উত্তর পাওয়া যায়নি');
    if (item.opts.some((o) => !stripTags(o) && !/<(img|math)/.test(o))) warn.push('কোনো অপশন ফাঁকা');
    if (hasBadImg) warn.push('কিছু ছবি (EMF/পুরনো সমীকরণ) দেখানো যাবে না');
    if (warn.length) item.warn = warn;
    if (cur.stim) item.grp = 'g' + cur.stim.id;
    // where it sits in the document (from first stem line to last explanation line)
    const idxs = [...cur.stemBlocks, ...cur.optBlocks, ...(cur.ansBlock ? [cur.ansBlock] : []), ...cur.expl].map((x) => x.idx).filter((n) => n !== undefined);
    if (idxs.length) item.src = { from: Math.min(...idxs), to: Math.max(...idxs) };
    if (cur.stim) item.stimSrc = { from: cur.stim.introIdx, to: Math.max(cur.stim.introIdx, ...cur.stim.blocks.map((x) => x.idx).filter((n) => n !== undefined)) };
    attempts.push({ no: cur.no, ok: true });
    questions.push(item);
  };

  // a heading of the next part of the book (knowledge / comprehension / creative questions)
  const PART_HEAD = /(knowledge|comprehension|creative|application|higher[- ]order)[- ]?based|topic[- ]wise|short questions?|জ্ঞানমূলক|অনুধাবনমূলক|সৃজনশীল প্রশ্ন|প্রয়োগমূলক|উচ্চতর দক্ষতা|টপিকভিত্তিক|অধ্যায়ভিত্তিক/i;
  const flushBufToExpl = () => {
    if (q && phase === 'ans') {
      const cut = buf.findIndex((x2) => x2.plain && x2.plain.trim().length < 90 && PART_HEAD.test(x2.plain));
      q.expl.push(...(cut >= 0 ? buf.slice(0, cut) : buf));
    }
    buf = [];
  };

  // Take a stem from the end of the buffer (for files without Word numbering).
  const stemFromBuf = () => {
    let k = buf.length - 1;
    while (k >= 0) {
      const b = buf[k];
      const c = b.kind;
      if (c === 'tag' || c === 'empty' || (b.type === 'p' && (RE.statement.test(b.plain.trim()) || RE.correctLine.test(b.plain) || RE.correctLineEn.test(b.plain)))) { k--; continue; }
      break;
    }
    if (k < 0) return null;
    const stemBlocks = buf.slice(k);
    const rest = buf.slice(0, k);
    return { stemBlocks, rest };
  };

  // Pre-pass: which numbering lists hold the questions? (Explanations can have their own numbered lists.)
  blocks.forEach((b) => { b.kind = classify(b); });
  // "Solution: ⓓ …" right after the options is the answer line (some books write the answer that way)
  blocks.forEach((b, i) => {
    if (b.kind !== 'expl' || !/^[\s►▶•*]*(সমাধান|Solution)\s*[:ঃ\-–]/i.test(b.plain)) return;
    let k = i - 1;
    while (k >= 0 && blocks[k].kind === 'empty') k--;
    if (k < 0 || blocks[k].kind !== 'option') return;
    const rest = b.plain.replace(RE.expl, '').trim();
    if (/^(\(?[কখগঘa-dA-D]\)|[ⓐ-ⓓⒶ-Ⓓ])/.test(rest)) b.kind = 'answer';
  });
  const hits = {};
  blocks.forEach((b, i) => {
    if (b.kind !== 'qstart') return;
    for (let k = i + 1; k < Math.min(blocks.length, i + 14); k++) {
      const kk = blocks[k].kind;
      if (kk === 'option') { hits[b.numId] = (hits[b.numId] || 0) + 1; break; }
      if (kk === 'qstart' || kk === 'answer' || kk === 'topic' || kk === 'section') break;
    }
  });
  const qLists = new Set(Object.keys(hits).filter((k) => hits[k] >= 2));
  if (qLists.size) blocks.forEach((b) => { if (b.kind === 'qstart' && !qLists.has(b.numId)) b.kind = 'other'; });

  // A real option run has the labels ক খ গ ঘ in order and is followed by an answer line.
  // Explanations often list "(খ) ... (গ) ..." too, which must not start a new question.
  const realOptionRun = (start) => {
    const labels = [];
    let k = start;
    for (; k < blocks.length; k++) {
      const kb = blocks[k];
      if (kb.kind === 'empty') continue;
      if (kb.kind !== 'option') break;
      for (const t of kb.toks) if (t.t === 'label') labels.push(t.ch);
    }
    while (k < blocks.length && blocks[k].kind === 'empty') k++;
    return labels.join('') === LABELS.join('') && k < blocks.length && blocks[k].kind === 'answer';
  };

  let topicPending = false;
  let emptyRun = 0;
  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi];
    const kind = b.kind;
    if (topicPending && kind === 'other' && b.type === 'p' && b.plain.trim()) {
      topic = b.plain.trim();
      if (topic && !topics.includes(topic)) topics.push(topic);
      topicPending = false;
      continue;
    }
    if (kind !== 'empty') topicPending = false;
    emptyRun = kind === 'empty' ? emptyRun + 1 : 0;
    switch (kind) {
      case 'empty':
        // a long gap after an explanation ends that question (what follows is another part)
        if (emptyRun === 2 && q && phase === 'ans') { flushBufToExpl(); finalize(); }
        break;
      case 'section':
        flushBufToExpl();
        finalize();
        stim = null; stimOpen = false; buf = [];
        break;
      case 'topic': {
        flushBufToExpl();
        finalize();
        stim = null; stimOpen = false; buf = [];
        topic = b.plain.replace(/^[\s\t]+/, '').match(RE.topic)[1].trim();
        if (topic && !topics.includes(topic)) topics.push(topic);
        if (!topic) topicPending = true; // name is on the next line
        break;
      }
      case 'stim': {
        flushBufToExpl();
        finalize();
        buf = [];
        stim = { id: ++stimSeq, introIdx: b.idx, blocks: [], tags: [], remaining: stimCount(b.plain.slice(0, 200)) };
        // "… উত্তর দাও: <the stem text>" on one line: keep the text after the colon
        const rest = blockAfter(b, stimIntroEnd(b.plain));
        if (rest) stim.blocks.push(rest);
        stimOpen = true;
        break;
      }
      case 'qstart':
        if (b.numId === 'text') {
          // the typed number may be split over runs ("১", ".", tab): remove that many characters from the start
          const m = b.plain.match(RE.textNum);
          let cut = m ? m[0].length : 0;
          while (cut > 0 && b.toks.length) {
            const t = b.toks[0];
            if (t.t === 'tab' || t.t === 'br') { b.toks.shift(); cut--; continue; }
            if (t.t !== 'text') break;
            if (t.s.length <= cut) { cut -= t.s.length; b.toks.shift(); continue; }
            t.s = t.s.slice(cut); cut = 0;
          }
          b.plain = plainOf(b.toks);
        }
        if (phase === 'ans') flushBufToExpl();
        else if (stimOpen && stim && phase === 'idle') { stim.blocks.push(...buf); }
        buf = [];
        finalize();
        q = newQ([b]);
        q.optBlocks = [];
        phase = 'stem';
        break;
      case 'option': {
        // With Word numbering, questions start only at numbered paragraphs; "(খ) ..." lines
        // after an answer are part of the explanation.
        if (q && phase === 'ans' && !realOptionRun(bi)) { buf.push(b); break; }
        if (!q || phase === 'ans' || phase === 'idle') {
          const got = stemFromBuf();
          if (!got) {
            // a single "(গ)" line is usually a creative-question part, not an MCQ
            if (b.toks.filter((t) => t.t === 'label').length >= 2) attempts.push({ no: null, ok: false, reason: 'প্রশ্ন ছাড়া অপশন পাওয়া গেছে', snippet: stripTags(blockHtml(b)).slice(0, 80), opts: 2 });
            break;
          }
          if (phase === 'ans') { q.expl.push(...got.rest); }
          else if (stimOpen && stim) { stim.blocks.push(...got.rest); }
          buf = [];
          finalize();
          q = newQ(got.stemBlocks);
          q.optBlocks = [];
        }
        // split by labels
        let cur = null;
        for (const t of b.toks) {
          if (t.t === 'label') {
            cur = { ch: t.ch, toks: [] };
            q.opts.push(cur);
          } else if (cur) cur.toks.push(t);
        }
        q.optBlocks.push(b);
        phase = 'opts';
        break;
      }
      case 'answer': {
        if (q && phase === 'opts') {
          q.sawAnswer = true;
          q.ansBlock = b;
          // normalise options to html, in label order
          const opts = q.opts;
          const order = opts.map((o) => o.ch);
          if (opts.length === 4 && order.join('') !== LABELS.join('')) q.flags.add('order');
          const html = opts.map((o) => toksToHtml(o.toks));
          // answer label
          let ans = -1;
          const afterIdx = b.toks.findIndex((t) => t.t === 'label');
          if (afterIdx >= 0) ans = LABELS.indexOf(b.toks[afterIdx].ch);
          if (ans < 0) {
            const txt = b.plain.replace(RE.answer, '').replace(RE.expl, '').trim();
            const m = txt.match(/^\(?([কখগঘ])(?=[\s\)\.।:]|$)/) || txt.match(/^([ⓐ-ⓓⒶ-Ⓓ])/) || txt.match(/^\(?([a-dA-D])(?=[\s\)\.:]|$)/);
            if (m) ans = LABELS.indexOf(LABELS.includes(m[1]) ? m[1] : LATIN_MAP[m[1]]);
            if (ans < 0 && txt) {
              const t2 = txt.replace(/\s+/g, ' ');
              const hit = html.findIndex((h) => stripTags(h) && stripTags(h) === t2);
              if (hit >= 0) ans = hit;
            }
          }
          q.opts = html;
          q.ans = ans;
          phase = 'ans';
          buf = [];
        } else {
          // an answer without options: short/knowledge question -> not an MCQ
          if (q && phase === 'stem') q = null;
          phase = 'idle';
          buf = [];
        }
        break;
      }
      case 'expl':
        if (q && phase === 'ans') {
          q.expl.push(...buf, b);
          buf = [];
        }
        break;
      case 'tag':
        if (q && phase === 'stem') q.tags.push(b.plain.trim().replace(/^\[|\]$/g, '').trim());
        else if (stimOpen && stim && phase === 'idle' && !stim.qs) stim.tags.push(b.plain.trim().replace(/^\[|\]$/g, '').trim());
        else buf.push(b);
        break;
      default: // other / table
        if (q && phase === 'stem') q.stemBlocks.push(b);
        else if (q && phase === 'opts') { /* stray line between options */ }
        else buf.push(b);
        break;
    }
  }
  flushBufToExpl();
  finalize();

  // de-duplicate ids
  const seen = new Map();
  for (const it of questions) {
    if (seen.has(it.id)) {
      const n = seen.get(it.id) + 1;
      seen.set(it.id, n);
      it.id = `${it.id}_${n}`;
    } else seen.set(it.id, 1);
  }

  // Failures worth reporting: those that sit among the real MCQs (theory before and
  // creative questions after the MCQ part are not MCQs at all).
  const firstOk = attempts.findIndex((a) => a.ok);
  let lastOk = -1;
  attempts.forEach((a, i) => { if (a.ok) lastOk = i; });
  attempts.forEach((a, i) => {
    if (a.ok || firstOk < 0 || i < firstOk || i > lastOk) return;
    warnings.push({ level: 'drop', no: a.no, msg: a.reason, snippet: a.snippet });
  });

  const usedTopics = [];
  for (const q of questions) if (q.topic && !usedTopics.includes(q.topic)) usedTopics.push(q.topic);

  return {
    questions,
    topics: usedTopics,
    warnings,
    stats: {
      total: questions.length,
      noAnswer: questions.filter((x) => x.ans < 0).length,
      withWarn: questions.filter((x) => x.warn).length,
      dropped: warnings.filter((w) => w.level === 'drop').length,
    },
  };
}

// How many questions a shared stem ("উদ্দীপকের আলোকে ...") belongs to.
function stimCount(text) {
  const t = text.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  let m = t.match(/(\d+)\s*(?:-|–|থেকে|হতে)\s*(\d+)\s*(?:নং|নম্বর)/);
  if (m) return Math.min(6, Math.max(1, +m[2] - +m[1] + 1));
  m = t.match(/((?:\d+\s*(?:,|ও|এবং)\s*)*\d+)\s*(?:নং|নম্বর)/);
  if (m) return Math.min(6, (m[1].match(/\d+/g) || []).length || 1);
  m = t.match(/questions?\s+(?:no\.?\s*)?(\d+)\s*(?:and|&|to|-|–)\s*(\d+)/i);
  if (m) return Math.min(6, Math.max(1, +m[2] - +m[1] + 1));
  if (/\b(three)\b/i.test(t)) return 3;
  if (/\b(two|both)\b/i.test(t)) return 2;
  if (/তিনটি|তিনটির|3টি/.test(t)) return 3;
  if (/চারটি|চারটির|4টি/.test(t)) return 4;
  if (/দুটি|দুইটি|দুটির|2টি|2 টি/.test(t)) return 2;
  if (/প্রশ্নটির|প্রশ্নটি/.test(t)) return 1;
  return 2;
}

const EXPL_PREFIX = /^((?:\s|<(?:b|i|strong|span|sup|sub)[^>]*>)*)(ব্যাখ্যা|সমাধান|Explanation|Solution|Explain|Exp)\s*[:ঃ\-–]\s*((?:<\/(?:b|i|strong|span|sup|sub)>)*)\s*/i;

function blockHasBadImage(b) {
  if (!b) return false;
  if (b.type === 'p') return b.toks.some((t) => t.t === 'img' && (t.bad || !t.src));
  return b.rows.some((r) => r.some((c) => c.paras.some(blockHasBadImage)));
}
