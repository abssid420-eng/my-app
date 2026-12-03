// Builds the "final" Word file of a chapter from the questions in the app, including
// every correction made by the admin. Equations become real Word equations again,
// pictures and tables are kept, and the layout is the one docx-parser.js reads, so the
// file can be uploaded again later.

const NS = {
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  pic: 'http://schemas.openxmlformats.org/drawingml/2006/picture',
  m: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
};
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const toBn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

// ---------------- MathML -> OMML ----------------
const mrun = (text, opts = {}) => {
  if (!text) return '';
  let rpr = '';
  if (opts.plain) rpr = '<m:rPr><m:nor/></m:rPr>';
  else if (opts.sty) rpr = `<m:rPr><m:sty m:val="${opts.sty}"/></m:rPr>`;
  return `<m:r>${rpr}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${x(text)}</m:t></m:r>`;
};
const elKids = (el) => Array.from(el.children);
const isLargeOp = (el) => el && el.localName === 'mo' && (el.getAttribute('largeop') === 'true' || /^[∑∏∫∬∭∮⋃⋂]$/.test(el.textContent.trim()));
const VARIANT_STY = { normal: 'p', bold: 'b', 'bold-italic': 'bi' };

// an empty slot shows as a dotted box in Word: fill it with an invisible character
function arg(el) { const r = el ? omml(el) : ''; return r || mrun('\u200B'); }

function seq(children) {
  let out = '';
  for (let i = 0; i < children.length; i++) {
    const c = children[i];
    // n-ary operator: its body is the next element
    const base = c.firstElementChild;
    if (['munderover', 'msubsup', 'munder', 'mover', 'msub', 'msup'].includes(c.localName) && isLargeOp(base)) {
      const k = elKids(c);
      const under = c.localName.startsWith('mu') || c.localName.startsWith('mo');
      let sub = '', sup = '', subHide = false, supHide = false;
      if (c.localName === 'munderover' || c.localName === 'msubsup') { sub = arg(k[1]); sup = arg(k[2]); }
      else if (c.localName === 'munder' || c.localName === 'msub') { sub = arg(k[1]); supHide = true; }
      else { sup = arg(k[1]); subHide = true; }
      const body = children[i + 1] ? omml(children[++i]) : '';
      out += `<m:nary><m:naryPr><m:chr m:val="${x(base.textContent.trim())}"/><m:limLoc m:val="${under ? 'undOvr' : 'subSup'}"/>${subHide ? '<m:subHide m:val="1"/>' : ''}${supHide ? '<m:supHide m:val="1"/>' : ''}</m:naryPr><m:sub>${sub}</m:sub><m:sup>${sup}</m:sup><m:e>${body}</m:e></m:nary>`;
      continue;
    }
    if (c.localName === 'mo' && c.textContent === '\u2061') continue; // function application marker
    out += omml(c);
  }
  return out;
}

function omml(el) {
  const k = elKids(el);
  switch (el.localName) {
    case 'math': case 'mrow': case 'mstyle': case 'mpadded': case 'mphantom': case 'menclose': {
      // fenced group made by the parser: ( ... ) [ ... ] | ... |
      const first = k[0], last = k[k.length - 1];
      if (el.localName === 'mrow' && k.length >= 2 && first.localName === 'mo' && first.getAttribute('fence') === 'true' && last.localName === 'mo' && last.getAttribute('fence') === 'true') {
        const inner = k.slice(1, -1);
        const table = inner.length === 1 ? (inner[0].localName === 'mtable' ? inner[0] : inner[0].localName === 'mrow' && inner[0].children.length === 1 && inner[0].firstElementChild.localName === 'mtable' ? inner[0].firstElementChild : null) : null;
        const body = table ? matrix(table) : seq(inner);
        return `<m:d><m:dPr><m:begChr m:val="${x(first.textContent)}"/><m:endChr m:val="${x(last.textContent)}"/></m:dPr><m:e>${body}</m:e></m:d>`;
      }
      return seq(k);
    }
    case 'mi': return mrun(el.textContent, { sty: VARIANT_STY[el.getAttribute('mathvariant')] || (el.textContent.length > 1 ? 'p' : '') });
    case 'mn': return mrun(el.textContent, { sty: VARIANT_STY[el.getAttribute('mathvariant')] || '' });
    case 'mo': return mrun(el.textContent);
    case 'mtext': return mrun(el.textContent, { plain: true });
    case 'mspace': return mrun(' ', { plain: true });
    case 'mfrac': {
      const nobar = el.getAttribute('linethickness') === '0';
      return `<m:f>${nobar ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : ''}<m:num>${arg(k[0])}</m:num><m:den>${arg(k[1])}</m:den></m:f>`;
    }
    case 'msup': return `<m:sSup><m:e>${arg(k[0])}</m:e><m:sup>${arg(k[1])}</m:sup></m:sSup>`;
    case 'msub': return `<m:sSub><m:e>${arg(k[0])}</m:e><m:sub>${arg(k[1])}</m:sub></m:sSub>`;
    case 'msubsup': return `<m:sSubSup><m:e>${arg(k[0])}</m:e><m:sub>${arg(k[1])}</m:sub><m:sup>${arg(k[2])}</m:sup></m:sSubSup>`;
    case 'mmultiscripts': {
      const pre = k.findIndex((c) => c.localName === 'mprescripts');
      return `<m:sPre><m:sub>${arg(k[pre + 1])}</m:sub><m:sup>${arg(k[pre + 2])}</m:sup><m:e>${arg(k[0])}</m:e></m:sPre>`;
    }
    case 'msqrt': return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${seq(k)}</m:e></m:rad>`;
    case 'mroot': return `<m:rad><m:deg>${arg(k[1])}</m:deg><m:e>${arg(k[0])}</m:e></m:rad>`;
    case 'mover': {
      const top = k[1] ? k[1].textContent : '';
      if (top === '\u203E' || top === '¯') return `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr><m:e>${arg(k[0])}</m:e></m:bar>`;
      if (el.getAttribute('accent') === 'true' && k[1] && k[1].localName === 'mo') return `<m:acc><m:accPr><m:chr m:val="${x(top)}"/></m:accPr><m:e>${arg(k[0])}</m:e></m:acc>`;
      return `<m:limUpp><m:e>${arg(k[0])}</m:e><m:lim>${arg(k[1])}</m:lim></m:limUpp>`;
    }
    case 'munder': {
      if (k[1] && k[1].textContent === '_') return `<m:bar><m:barPr><m:pos m:val="bot"/></m:barPr><m:e>${arg(k[0])}</m:e></m:bar>`;
      return `<m:limLow><m:e>${arg(k[0])}</m:e><m:lim>${arg(k[1])}</m:lim></m:limLow>`;
    }
    case 'munderover': return `<m:limUpp><m:e><m:limLow><m:e>${arg(k[0])}</m:e><m:lim>${arg(k[1])}</m:lim></m:limLow></m:e><m:lim>${arg(k[2])}</m:lim></m:limUpp>`;
    case 'mtable': return el.getAttribute('columnalign') === 'left' && elKids(el).every((r) => r.children.length === 1)
      ? `<m:eqArr>${elKids(el).map((r) => `<m:e>${seq(elKids(r.firstElementChild))}</m:e>`).join('')}</m:eqArr>`
      : matrix(el);
    default: return seq(k);
  }
}

function matrix(table) {
  const rows = elKids(table).filter((r) => r.localName === 'mtr');
  const cols = Math.max(1, ...rows.map((r) => r.children.length));
  return `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${cols}"/><m:mcJc m:val="center"/></m:mcPr></m:mc></m:mcs></m:mPr>${rows.map((r) => `<m:mr>${elKids(r).map((c) => `<m:e>${seq(elKids(c))}</m:e>`).join('')}</m:mr>`).join('')}</m:m>`;
}

export function mathmlToOmml(mathEl) {
  const inner = omml(mathEl);
  return mathEl.getAttribute('display') === 'block' ? `<m:oMathPara><m:oMath>${inner}</m:oMath></m:oMathPara>` : `<m:oMath>${inner}</m:oMath>`;
}

// ---------------- HTML -> paragraphs ----------------
// prefix keeps new picture names/ids apart from those already in a document being updated
export function makeCtx(prefix = 'Img', drawStart = 1) { return { media: [], mediaByUrl: new Map(), drawId: drawStart, prefix }; }

// base: rPr children copied from a template run (used when updating an existing file)
export function textRun(text, fmt, font, base = '') {
  if (!text) return '';
  let rpr = base;
  if (font && !base) rpr += `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`;
  if (fmt.b) rpr += '<w:b/><w:bCs/>';
  if (fmt.i) rpr += '<w:i/><w:iCs/>';
  if (fmt.va) rpr += `<w:vertAlign w:val="${fmt.va}"/>`;
  // keep tabs as real tabs
  return text.split('\t').map((part, i) => (i ? `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:tab/></w:r>` : '') + (part ? `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${x(part)}</w:t></w:r>` : '')).join('');
}

function imageRun(img, ctx) {
  const src = img.getAttribute('src') || '';
  let media = ctx.mediaByUrl.get(src);
  if (!media) {
    const m = src.match(/^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/i);
    if (!m) return '';
    const ext = m[1].toLowerCase() === 'jpg' ? 'jpeg' : m[1].toLowerCase();
    const n = ctx.media.length + 1;
    const [w, h] = ctx.size ? ctx.size(src) : [300, 200];
    media = { rid: `rId${ctx.prefix}${n}`, name: `media/${ctx.prefix.toLowerCase()}_image${n}.${ext === 'webp' ? 'png' : ext}`, b64: m[2], w, h, ext };
    ctx.media.push(media);
    ctx.mediaByUrl.set(src, media);
  }
  const maxW = 5486400; // 6 inch in EMU
  let cx = Math.round(media.w * 9525), cy = Math.round(media.h * 9525);
  if (cx > maxW) { cy = Math.round((cy * maxW) / cx); cx = maxW; }
  const id = ctx.drawId++;
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="image${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${media.rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

// Returns block XML (paragraphs and tables). prefix = runs put at the start of the first
// paragraph, suffix = runs added to the end of the first paragraph, pPr = paragraph properties.
export function htmlToBlocks(html, ctx, { prefix = '', suffix = '', pPr = '', firstPPr = null, font = '', base = '' } = {}) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html || '';
  const blocks = [];
  let runs = prefix;
  let firstDone = false;
  const flush = (force) => {
    if (!runs && !force) return;
    let r = runs;
    let pp = pPr;
    if (!firstDone) { r += suffix; firstDone = true; if (firstPPr !== null) pp = firstPPr; }
    blocks.push(`<w:p>${pp ? `<w:pPr>${pp}</w:pPr>` : ''}${r}</w:p>`);
    runs = '';
  };
  const walk = (node, fmt) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { runs += textRun(n.textContent.replace(/\u00a0/g, ' '), fmt, font, base); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.localName;
      if (tag === 'br') { flush(true); continue; }
      if (tag === 'math') { try { runs += mathmlToOmml(n); } catch { runs += textRun(n.textContent, fmt, font, base); } continue; }
      if (tag === 'img') { runs += imageRun(n, ctx); continue; }
      if (tag === 'table') { flush(false); blocks.push(tableXml(n, ctx, font, base)); continue; }
      if (tag === 'span' && n.classList.contains('img-missing')) { runs += textRun('[ছবি]', fmt, font, base); continue; }
      const f2 = { ...fmt };
      if (tag === 'b' || tag === 'strong') f2.b = true;
      if (tag === 'i' || tag === 'em') f2.i = true;
      if (tag === 'sup') f2.va = 'superscript';
      if (tag === 'sub') f2.va = 'subscript';
      walk(n, f2);
    }
  };
  walk(tpl.content, {});
  flush(!firstDone);
  return blocks;
}

function tableXml(table, ctx, font, base = '') {
  const rows = Array.from(table.querySelectorAll(':scope > tr, :scope > tbody > tr'));
  const pending = []; // rowspans still open: { col, left, span }
  let gridCols = 0;
  const out = rows.map((tr) => {
    let col = 0;
    let cells = '';
    const fillMerged = () => {
      let hit;
      while ((hit = pending.find((p) => p.col === col && p.left > 0))) {
        cells += `<w:tc><w:tcPr>${hit.span > 1 ? `<w:gridSpan w:val="${hit.span}"/>` : ''}<w:vMerge/></w:tcPr><w:p/></w:tc>`;
        hit.left--;
        col += hit.span;
      }
    };
    for (const td of Array.from(tr.children)) {
      fillMerged();
      const span = parseInt(td.getAttribute('colspan') || '1', 10) || 1;
      const rs = parseInt(td.getAttribute('rowspan') || '1', 10) || 1;
      const inner = htmlToBlocks(td.innerHTML, ctx, { font, base }).join('') || '<w:p/>';
      cells += `<w:tc><w:tcPr>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${rs > 1 ? '<w:vMerge w:val="restart"/>' : ''}</w:tcPr>${inner}</w:tc>`;
      if (rs > 1) pending.push({ col, left: rs - 1, span });
      col += span;
    }
    fillMerged();
    gridCols = Math.max(gridCols, col);
    return `<w:tr>${cells}</w:tr>`;
  });
  const border = '<w:top w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:left w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:right w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="808080"/>';
  const grid = Array.from({ length: Math.max(1, gridCols) }, () => '<w:gridCol w:w="1800"/>').join('');
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${border}</w:tblBorders></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${out.join('')}</w:tbl>`;
}

// Natural sizes of every picture, so they keep their proportions in Word.
export async function measureImages(questions) {
  const urls = new Set();
  const re = /<img[^>]+src="([^"]+)"/g;
  for (const q of questions) for (const h of [q.stim, q.stem, ...(q.opts || []), q.expl]) { let m; while (h && (m = re.exec(h))) urls.add(m[1]); }
  const sizes = new Map();
  await Promise.all([...urls].map((u) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { sizes.set(u, [im.naturalWidth, im.naturalHeight]); res(); };
    im.onerror = () => res();
    im.src = u.replace(/&amp;/g, '&');
  })));
  return sizes;
}

// ---------------- the document ----------------
export async function buildDocx(questions, info) {
  const JSZip = window.JSZip;
  const en = info.ver === 'en';
  const font = en ? 'Times New Roman' : 'Kalpurush';
  const L = en ? ['a', 'b', 'c', 'd'] : ['ক', 'খ', 'গ', 'ঘ'];
  const num = (n) => (en ? String(n) : toBn(n));
  const ctx = makeCtx();
  const sizes = await measureImages(questions);
  // pictures keep their own proportions
  ctx.size = (src) => sizes.get(src) || [300, 200];

  const body = [];
  const para = (text, { b = false, size = 0, center = false, color = '' } = {}) => {
    let rpr = `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`;
    if (b) rpr += '<w:b/><w:bCs/>';
    if (color) rpr += `<w:color w:val="${color}"/>`;
    if (size) rpr += `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`;
    return `<w:p><w:pPr>${center ? '<w:jc w:val="center"/>' : ''}<w:spacing w:after="80"/></w:pPr><w:r><w:rPr>${rpr}</w:rPr><w:t xml:space="preserve">${x(text)}</w:t></w:r></w:p>`;
  };
  body.push(para(`${info.subject} — ${info.chapter}`, { b: true, size: 32, center: true, color: '062B58' }));
  body.push(para(`Orbit Academy · ${info.trackName} · ${en ? 'English Version' : 'বাংলা ভার্সন'} · ${en ? 'Total' : 'মোট'} ${num(questions.length)} MCQ · ${en ? 'Updated' : 'হালনাগাদ'} ${info.date}`, { size: 18, center: true, color: '5F6B7A' }));

  let topic = null;
  let typeNo = 0;
  let qno = 0;
  // numbered first line hangs; every other line of a question sits at the same indent
  const qIndent = '<w:ind w:left="450"/>';
  const optTabs = '<w:tabs><w:tab w:val="left" w:pos="450"/><w:tab w:val="left" w:pos="4950"/></w:tabs><w:ind w:left="0"/>';
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    if ((q.topic || '') !== topic) {
      topic = q.topic || '';
      if (topic) { typeNo++; body.push(para(`Type-${typeNo}: ${topic}`, { b: true, size: 26, color: '0B65BB' })); }
    }
    // shared stem: once, before the first question of the group
    if (q.grp && q.stim && !(i > 0 && questions[i - 1].grp === q.grp)) {
      let n = 1;
      while (questions[i + n] && questions[i + n].grp === q.grp) n++;
      const words = en ? { 1: 'the following question', 2: 'the following two questions', 3: 'the following three questions', 4: 'the following four questions' }
        : { 1: 'নিচের প্রশ্নটির', 2: 'নিচের প্রশ্ন দুটির', 3: 'নিচের প্রশ্ন তিনটির', 4: 'নিচের প্রশ্ন চারটির' };
      body.push(para(en ? `Read the stem and answer ${words[n] || `the following ${n} questions`}:` : `উদ্দীপকের আলোকে ${words[n] || `নিচের ${toBn(n)}টি প্রশ্নের`} উত্তর দাও:`, { b: true }));
      body.push(...htmlToBlocks(q.stim, ctx, { font }));
    }
    qno++;
    const tag = q.tags ? textRun(`\t[${q.tags}]`, {}, font) : '';
    // question number = Word's own list numbering (as in the original files), so numbered
    // lines inside explanations stay explanations when the file is read again
    body.push(...htmlToBlocks(q.stem, ctx, { suffix: tag, pPr: qIndent, firstPPr: '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:ind w:left="450" w:hanging="450"/>', font }));
    const simple = q.opts.every((o) => !/<br>|<table|<img/.test(o) && o.replace(/<[^>]+>/g, '').length < 40);
    if (simple) {
      for (const pair of [[0, 1], [2, 3]]) {
        let runs = '';
        for (const k of pair) {
          runs += textRun(`\t(${L[k]}) `, {}, font);
          runs += htmlToBlocks(q.opts[k], ctx, { font }).join('').replace(/^<w:p>(?:<w:pPr>.*?<\/w:pPr>)?|<\/w:p>$/g, '');
        }
        body.push(`<w:p><w:pPr>${optTabs}</w:pPr>${runs}</w:p>`);
      }
    } else {
      q.opts.forEach((o, k) => body.push(...htmlToBlocks(o, ctx, { prefix: textRun(`\t(${L[k]}) `, {}, font), pPr: optTabs, font })));
    }
    const ansText = q.opts[q.ans] ? ' ' + q.opts[q.ans].replace(/<math[\s\S]*?<\/math>|<img[^>]*>|<table[\s\S]*?<\/table>/g, '').replace(/<[^>]+>/g, '').trim() : '';
    body.push(`<w:p><w:pPr>${qIndent}</w:pPr>${textRun(`${en ? 'Ans' : 'উত্তর'}: (${L[q.ans] || '?'})${ansText.length < 60 ? ansText : ''}`, { b: true }, font)}</w:p>`);
    if (q.expl) body.push(...htmlToBlocks(q.expl, ctx, { prefix: textRun(en ? 'Exp: ' : 'ব্যাখ্যা: ', { b: true }, font), pPr: qIndent, font }));
  }

  const xml = body.join('');

  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${NS.w}" xmlns:r="${NS.r}" xmlns:wp="${NS.wp}" xmlns:a="${NS.a}" xmlns:pic="${NS.pic}" xmlns:m="${NS.m}"><w:body>${xml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${NS.w}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:bidi="bn-BD"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="40" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style></w:styles>`;

  const exts = [...new Set(ctx.media.map((m) => m.name.split('.').pop()))];
  const ctypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${exts.map((e) => `<Default Extension="${e}" ContentType="image/${e === 'jpg' ? 'jpeg' : e}"/>`).join('')}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${ctx.media.map((m) => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.name}"/>`).join('')}</Relationships>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', ctypes);
  zip.file('_rels/.rels', rels);
  zip.file('word/document.xml', doc);
  zip.file('word/styles.xml', styles);
  zip.file('word/numbering.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="${NS.w}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="450" w:hanging="450"/></w:pPr><w:rPr><w:b/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`);
  zip.file('word/_rels/document.xml.rels', docRels);
  for (const m of ctx.media) {
    if (m.ext === 'webp') {
      // Word can't show webp: convert to png
      const blob = await (await fetch(`data:image/webp;base64,${m.b64}`)).blob();
      const bmp = await createImageBitmap(blob);
      const cv = document.createElement('canvas');
      cv.width = bmp.width; cv.height = bmp.height;
      cv.getContext('2d').drawImage(bmp, 0, 0);
      zip.file(`word/${m.name}`, cv.toDataURL('image/png').split(',')[1], { base64: true });
    } else zip.file(`word/${m.name}`, m.b64, { base64: true });
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
