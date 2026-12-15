// Word equations (OMML) -> MathML, which phones and browsers render natively.
import { bijoyToUnicode, isBijoyFont } from './bijoy.js';

const FUNCS = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'cosec', 'csc', 'log', 'ln', 'lim', 'exp', 'det', 'adj', 'max', 'min', 'arg', 'mod']);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// combining accent -> spacing accent that MathML places centred above the base
const ACCENT_SPACING = {
  '̂': '^', // hat  (î, ĵ, k̂)
  '̃': '~', // tilde
  '̄': '¯', // macron
  '̇': '˙', // dot above
  '̈': '¨', // two dots above
  '⃗': '→', // vector arrow
  '̌': 'ˇ', // caron
  '́': '´', // acute
  '̀': '`', // grave
};

function kids(el, name) {
  const out = [];
  for (const c of el.children) if (!name || c.localName === name) out.push(c);
  return out;
}
const kid = (el, name) => kids(el, name)[0] || null;
function prop(el, prName, child) {
  const pr = kid(el, prName);
  if (!pr) return null;
  const c = kid(pr, child);
  if (!c) return null;
  return c.getAttribute('m:val') ?? c.getAttribute('val') ?? '';
}

// variant: '' (default italic letters) or a MathML mathvariant such as normal, bold, double-struck
function tokenize(text, plain, variant = '') {
  if (/[ঀ-৿]/.test(text) || plain) return text.trim() ? `<mtext>${esc(text)}</mtext>` : '<mspace width="0.25em"/>';
  let out = '';
  const re = /(\d+(?:\.\d+)?)|([A-Za-zͰ-Ͽ]+)|(\s+)|([\s\S])/g;
  const mv = variant ? ` mathvariant="${variant}"` : '';
  let m;
  while ((m = re.exec(text))) {
    if (m[1]) out += `<mn${variant && variant !== 'normal' ? mv : ''}>${m[1]}</mn>`;
    else if (m[2]) {
      if (FUNCS.has(m[2]) && !variant) out += `<mi mathvariant="normal">${m[2]}</mi>`;
      else for (const ch of m[2]) out += `<mi${mv}>${esc(ch)}</mi>`;
    } else if (m[3]) { /* spaces ignored in math */ }
    else out += `<mo>${esc(m[4])}</mo>`;
  }
  return out;
}

// m:sty (p = upright, b = bold, bi = bold italic) and m:scr (double-struck, script, fraktur ...)
function runVariant(mrpr) {
  if (!mrpr) return '';
  const val = (name) => { const e = kid(mrpr, name); return e ? e.getAttribute('m:val') ?? e.getAttribute('val') ?? '' : null; };
  const scr = val('scr');
  const sty = val('sty');
  const scrMap = { 'double-struck': 'double-struck', script: 'script', fraktur: 'fraktur', 'sans-serif': 'sans-serif', monospace: 'monospace' };
  if (scr && scrMap[scr]) return sty === 'b' ? `bold-${scrMap[scr]}`.replace('bold-double-struck', 'double-struck') : scrMap[scr];
  if (sty === 'p') return 'normal';
  if (sty === 'b') return 'bold';
  if (sty === 'bi') return 'bold-italic';
  return '';
}

function runText(r) {
  let text = '';
  let font = '';
  const rpr = kids(r).find((c) => c.localName === 'rPr' && c.namespaceURI && c.namespaceURI.includes('wordprocessingml'));
  if (rpr) {
    const f = kid(rpr, 'rFonts');
    if (f) font = f.getAttribute('w:ascii') || f.getAttribute('w:hAnsi') || '';
  }
  for (const c of r.children) if (c.localName === 't') text += c.textContent;
  if (isBijoyFont(font)) text = bijoyToUnicode(text);
  const mrpr = kids(r).find((c) => c.localName === 'rPr' && !(c.namespaceURI || '').includes('wordprocessingml'));
  const plain = !!(mrpr && kid(mrpr, 'nor'));
  return { text, plain, variant: runVariant(mrpr) };
}

const row = (el) => (el ? `<mrow>${convChildren(el)}</mrow>` : '<mrow></mrow>');

function convChildren(el) {
  let out = '';
  for (const c of el.children) out += conv(c);
  return out;
}

function conv(el) {
  switch (el.localName) {
    case 'r': {
      const { text, plain, variant } = runText(el);
      return tokenize(text, plain, variant);
    }
    case 'f': {
      const type = prop(el, 'fPr', 'type');
      const num = row(kid(el, 'num'));
      const den = row(kid(el, 'den'));
      if (type === 'lin') return `<mrow>${num}<mo>/</mo>${den}</mrow>`;
      if (type === 'noBar') return `<mfrac linethickness="0">${num}${den}</mfrac>`;
      return `<mfrac>${num}${den}</mfrac>`;
    }
    case 'sSup': return `<msup>${row(kid(el, 'e'))}${row(kid(el, 'sup'))}</msup>`;
    case 'sSub': return `<msub>${row(kid(el, 'e'))}${row(kid(el, 'sub'))}</msub>`;
    case 'sSubSup': return `<msubsup>${row(kid(el, 'e'))}${row(kid(el, 'sub'))}${row(kid(el, 'sup'))}</msubsup>`;
    case 'sPre': return `<mmultiscripts>${row(kid(el, 'e'))}<mprescripts/>${row(kid(el, 'sub'))}${row(kid(el, 'sup'))}</mmultiscripts>`;
    case 'rad': {
      const hide = prop(el, 'radPr', 'degHide');
      const deg = kid(el, 'deg');
      const e = row(kid(el, 'e'));
      if (hide === '1' || hide === 'on' || hide === 'true' || !deg || !deg.textContent.trim()) return `<msqrt>${e}</msqrt>`;
      return `<mroot>${e}${row(deg)}</mroot>`;
    }
    case 'd': {
      let beg = prop(el, 'dPr', 'begChr');
      let end = prop(el, 'dPr', 'endChr');
      let sep = prop(el, 'dPr', 'sepChr');
      if (beg === null) beg = '(';
      if (end === null) end = ')';
      if (sep === null) sep = '|';
      const es = kids(el, 'e').map(row);
      let inner = es.join(`<mo>${esc(sep)}</mo>`);
      return `<mrow>${beg ? `<mo fence="true" stretchy="true" form="prefix">${esc(beg)}</mo>` : ''}${inner}${end ? `<mo fence="true" stretchy="true" form="postfix">${esc(end)}</mo>` : ''}</mrow>`;
    }
    case 'nary': {
      const chr = prop(el, 'naryPr', 'chr') || '∫';
      const loc = prop(el, 'naryPr', 'limLoc');
      const subHide = prop(el, 'naryPr', 'subHide') === '1';
      const supHide = prop(el, 'naryPr', 'supHide') === '1';
      const op = `<mo largeop="true">${esc(chr)}</mo>`;
      const sub = row(kid(el, 'sub'));
      const sup = row(kid(el, 'sup'));
      let head;
      const under = loc === 'undOvr' || (loc === null && chr !== '∫');
      if (subHide && supHide) head = op;
      else if (supHide) head = under ? `<munder>${op}${sub}</munder>` : `<msub>${op}${sub}</msub>`;
      else if (subHide) head = under ? `<mover>${op}${sup}</mover>` : `<msup>${op}${sup}</msup>`;
      else head = under ? `<munderover>${op}${sub}${sup}</munderover>` : `<msubsup>${op}${sub}${sup}</msubsup>`;
      return `<mrow>${head}${row(kid(el, 'e'))}</mrow>`;
    }
    case 'func': return `<mrow>${row(kid(el, 'fName'))}<mo>&#x2061;</mo>${row(kid(el, 'e'))}</mrow>`;
    case 'acc': {
      // A combining mark alone has no base, so browsers draw it off to the left of the letter.
      // Use the spacing look-alike, which MathML centres over the letter.
      const raw = prop(el, 'accPr', 'chr') || '̂';
      const chr = ACCENT_SPACING[raw] || raw;
      let base = row(kid(el, 'e'));
      // î ĵ: the letter's own dot would sit under the hat, so use the dotless letter
      if (raw === '̂') base = base.replace(/^<mrow><mi>i<\/mi><\/mrow>$/, '<mrow><mi>ı</mi></mrow>').replace(/^<mrow><mi>j<\/mi><\/mrow>$/, '<mrow><mi>ȷ</mi></mrow>');
      return `<mover accent="true">${base}<mo stretchy="false">${esc(chr)}</mo></mover>`;
    }
    case 'bar': {
      const pos = prop(el, 'barPr', 'pos');
      return pos === 'top'
        ? `<mover accent="true">${row(kid(el, 'e'))}<mo>&#x203E;</mo></mover>`
        : `<munder>${row(kid(el, 'e'))}<mo>_</mo></munder>`;
    }
    case 'groupChr': {
      const chr = prop(el, 'groupChrPr', 'chr') || '⏟';
      const pos = prop(el, 'groupChrPr', 'pos');
      return pos === 'top'
        ? `<mover>${row(kid(el, 'e'))}<mo>${esc(chr)}</mo></mover>`
        : `<munder>${row(kid(el, 'e'))}<mo>${esc(chr)}</mo></munder>`;
    }
    case 'limLow': return `<munder>${row(kid(el, 'e'))}${row(kid(el, 'lim'))}</munder>`;
    case 'limUpp': return `<mover>${row(kid(el, 'e'))}${row(kid(el, 'lim'))}</mover>`;
    case 'eqArr': return `<mtable columnalign="left">${kids(el, 'e').map((e) => `<mtr><mtd>${row(e)}</mtd></mtr>`).join('')}</mtable>`;
    case 'm': return `<mtable>${kids(el, 'mr').map((r) => `<mtr>${kids(r, 'e').map((e) => `<mtd>${row(e)}</mtd>`).join('')}</mtr>`).join('')}</mtable>`;
    case 'box': case 'borderBox': case 'phant': return row(kid(el, 'e'));
    case 'e': case 'num': case 'den': case 'sub': case 'sup': case 'deg': case 'fName': case 'lim': case 'oMath':
      return `<mrow>${convChildren(el)}</mrow>`;
    default:
      return '';
  }
}

// el is an m:oMath or m:oMathPara element.
export function ommlToMathML(el) {
  if (el.localName === 'oMathPara') {
    const parts = kids(el, 'oMath').map((m) => `<math display="block">${convChildren(m)}</math>`);
    return parts.join('');
  }
  return `<math>${convChildren(el)}</math>`;
}
