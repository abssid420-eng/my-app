// Updates the chapter's ORIGINAL Word file instead of making a new one, so the file keeps
// its own look (banner, topic table, fonts, numbering, K/L/M/N option marks, creative
// questions ...). Only the MCQs that changed are touched:
//   removed from the app  -> deleted from the file (and its shared stem if none is left)
//   only tags changed     -> the [ ... ] text is updated in place
//   only answer changed   -> the answer line is rewritten
//   other changes         -> the question is rewritten in the file's own format
//   new in the app        -> written in the same format under its topic
import { parseDocx } from './docx-parser.js';
import { htmlToBlocks, textRun, makeCtx, measureImages } from './docx-writer.js';
import { isBijoyFont } from './bijoy.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const BN = ['ক', 'খ', 'গ', 'ঘ'];
const EN = ['a', 'b', 'c', 'd'];
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// compare by meaning, not by markup
const norm = (h) => (h || '').replace(/&nbsp;/g, ' ').replace(/<img[^>]*>/g, '[IMG]').replace(/<math[\s\S]*?<\/math>/g, (m) => '[M:' + m.replace(/<[^>]+>/g, '') + ']').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/[\s ]+/g, '');
const sameExceptTagsAndAnswer = (a, b) => norm(a.stem) === norm(b.stem) && norm(a.stim) === norm(b.stim) && a.opts.map(norm).join('|') === b.opts.map(norm).join('|') && norm(a.expl) === norm(b.expl) && (a.topic || '') === (b.topic || '');

function childrenNS(el, name) { return Array.from(el.childNodes).filter((n) => n.nodeType === 1 && n.namespaceURI === W && n.localName === name); }
const ser = new XMLSerializer();

// inner XML of an element's children (e.g. what's inside <w:pPr>), with Bijoy fonts replaced
function innerXml(el, dropNames = []) {
  if (!el) return '';
  let out = '';
  for (const c of el.childNodes) {
    if (c.nodeType !== 1 || dropNames.includes(c.localName)) continue;
    out += ser.serializeToString(c);
  }
  return out.replace(/ xmlns(:\w+)?="[^"]*"/g, '');
}
function cleanRPr(rPr) {
  if (!rPr) return '';
  const clone = rPr.cloneNode(true);
  for (const f of clone.getElementsByTagNameNS(W, 'rFonts')) {
    for (const a of ['ascii', 'hAnsi', 'cs']) {
      const v = f.getAttributeNS(W, a) || f.getAttribute('w:' + a);
      if (v && isBijoyFont(v)) f.setAttributeNS(W, 'w:' + a, 'Kalpurush'); // the text we write is Unicode
    }
  }
  // drop marks that should not leak into new text
  for (const n of ['vertAlign', 'highlight', 'rStyle']) for (const e of Array.from(clone.getElementsByTagNameNS(W, n))) e.remove();
  return innerXml(clone);
}
const runsOf = (p) => (p ? Array.from(p.getElementsByTagNameNS(W, 'r')) : []);
const runText = (r) => Array.from(r.getElementsByTagNameNS(W, 't')).map((t) => t.textContent).join('');
const fontOf = (r) => { const f = r.getElementsByTagNameNS(W, 'rFonts')[0]; return f ? f.getAttribute('w:ascii') || f.getAttribute('w:hAnsi') || '' : ''; };
const rPrOf = (r) => (r ? r.getElementsByTagNameNS(W, 'rPr')[0] || null : null);

// Learn the file's own format from one complete original question.
function learnTemplate(oq, blocks) {
  const full = oq.find((q) => q.src && blocks.slice(q.src.from, q.src.to + 1).some((b) => b.kind === 'answer') && blocks.slice(q.src.from, q.src.to + 1).some((b) => b.kind === 'option'));
  if (!full) return null;
  const range = blocks.slice(full.src.from, full.src.to + 1);
  const stemP = blocks[full.src.from].el;
  const optP = range.find((b) => b.kind === 'option').el;
  const ansB = range.find((b) => b.kind === 'answer');
  const explB = range.find((b) => b.kind === 'expl');
  const explIdx = explB ? range.indexOf(explB) : -1;
  const contB = explIdx >= 0 ? range.slice(explIdx + 1).find((b) => b.type === 'p' && b.kind === 'other') : null;
  const stmtB = oq.map((q) => q.src && blocks.slice(q.src.from + 1, q.src.to + 1).find((b) => b.type === 'p' && b.kind === 'other' && /^\s*\(?(i|ii|iii)\s*[.)]/.test(b.plain.trim()))).find(Boolean);
  const topicB = blocks.find((b) => b.kind === 'topic');
  const stimQ = oq.find((q) => q.stimSrc);
  const stimIntroB = stimQ ? blocks[stimQ.stimSrc.from] : null;

  const textRun0 = (p) => runsOf(p).find((r) => /[ঀ-৿A-Za-z]/.test(runText(r)) && !/A-?Objective/i.test(fontOf(r)));
  const labelRun = runsOf(optP).find((r) => /A-?Objective/i.test(fontOf(r)));
  const optPlain = optP.textContent;
  const labelStyle = labelRun ? 'obj' : /[ⓐ-ⓓ]/.test(optPlain) ? 'circ' : /\([a-d]\)/.test(optPlain) ? 'paren-en' : 'paren-bn';
  const tagRun = runsOf(stemP).find((r) => runText(r).includes('['));
  const prefixOf = (b, fallback) => {
    if (!b) return fallback;
    const m = b.plain.replace(/^[\t ]+/, '').match(/^([^:ঃ]{1,20}[:ঃ]\s*)/);
    return m ? m[1] : fallback;
  };
  const pPrOf = (p) => innerXml(p && childrenNS(p, 'pPr')[0], ['rPr']);
  const stemPPr = pPrOf(stemP);
  return {
    stemPPr,
    stmtPPr: stmtB ? pPrOf(stmtB.el) : pPrOf(optP),
    optPPr: pPrOf(optP),
    ansPPr: pPrOf(ansB.el),
    explPPr: explB ? pPrOf(explB.el) : pPrOf(ansB.el),
    contPPr: contB ? pPrOf(contB.el) : explB ? pPrOf(explB.el) : pPrOf(ansB.el),
    topicP: topicB ? topicB.el : null,
    stimIntroPPr: stimIntroB ? pPrOf(stimIntroB.el) : pPrOf(stemP).replace(/<w:numPr>[\s\S]*?<\/w:numPr>/, ''),
    stimIntroEl: stimIntroB ? stimIntroB.el : null,
    stimPPr: stimQ && blocks[stimQ.stimSrc.from + 1] && stimQ.stimSrc.to > stimQ.stimSrc.from ? pPrOf(blocks[stimQ.stimSrc.from + 1].el) : null,
    stimTextRPr: (() => { const b = stimQ && stimQ.stimSrc.to > stimQ.stimSrc.from ? blocks[stimQ.stimSrc.from + 1] : null; const r = b && b.el && runsOf(b.el).find((r2) => rPrOf(r2) && /[\u0980-\u09FFA-Za-z]/.test(runText(r2))); return r ? cleanRPr(rPrOf(r)) : ''; })(),
    textRPr: cleanRPr(rPrOf(textRun0(stemP))),
    stmtRPr: stmtB ? cleanRPr(rPrOf(runsOf(stmtB.el).filter((r) => /[\u0980-\u09FFA-Za-z]/.test(runText(r)))[1] || textRun0(stmtB.el))) : '',
    // option text: a letter run if there is one, else the run right after the K/L/M/N mark
    optTextRPr: cleanRPr(rPrOf(textRun0(optP) || runsOf(optP).find((r) => rPrOf(r) && !/A-?Objective/i.test(fontOf(r)) && !r.getElementsByTagNameNS(W, 'sym').length))),
    labelRPr: labelRun ? innerXml(rPrOf(labelRun)) : cleanRPr(rPrOf(textRun0(optP))),
    labelStyle,
    tagRPr: tagRun ? cleanRPr(rPrOf(tagRun)) : cleanRPr(rPrOf(textRun0(stemP))),
    ansPrefix: prefixOf(ansB, 'উত্তর: '),
    ansPrefixRPr: cleanRPr(rPrOf(runsOf(ansB.el).find((r) => runText(r).trim()))),
    explPrefix: prefixOf(explB, 'ব্যাখ্যা: '),
    explPrefixRPr: explB ? cleanRPr(rPrOf(runsOf(explB.el).find((r) => runText(r).trim()))) : '',
    // the look most explanation text has (not the "ব্যাখ্যা:" mark), counted over all explanations
    explTextRPr: (() => {
      const count = new Map();
      for (const q of oq) {
        if (!q.src) continue;
        const bs = blocks.slice(q.src.from, q.src.to + 1);
        const e = bs.findIndex((b) => b.kind === 'expl');
        if (e < 0) continue;
        bs.slice(e).forEach((b, k) => {
          if (!b.el || b.type !== 'p') return;
          const rs = runsOf(b.el).filter((r) => r.parentNode && r.parentNode.localName !== 'oMath' && runText(r).trim());
          rs.forEach((r, i) => {
            if (k === 0 && i === 0) return; // the prefix
            const key = cleanRPr(rPrOf(r));
            count.set(key, (count.get(key) || 0) + runText(r).length);
          });
        });
        if (count.size && [...count.values()].reduce((a, b2) => a + b2, 0) > 3000) break;
      }
      const best = [...count.entries()].sort((a, b2) => b2[1] - a[1])[0];
      return best ? best[0] : explB ? cleanRPr(rPrOf(runsOf(explB.el)[0])) : cleanRPr(rPrOf(textRun0(stemP)));
    })(),
    // room for one option when two share a line (twips between the option tab stops)
    optGap: (() => {
      const pos = Array.from((childrenNS(optP, 'pPr')[0] || optP).getElementsByTagNameNS(W, 'tab')).map((tb) => +tb.getAttribute('w:pos')).filter((n) => n > 0).sort((a, b2) => a - b2);
      return pos.length >= 2 ? pos[pos.length - 1] - pos[0] : 4000;
    })(),
  };
}

// ---------- writing one question in the file's format ----------
function labelRuns(T, k, en) {
  const run = (txt, rpr) => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${x(txt)}</w:t></w:r>`;
  if (T.labelStyle === 'obj') return run('KLMN'[k], T.labelRPr) + run(' ', T.optTextRPr);
  if (T.labelStyle === 'circ') return run('ⓐⓑⓒⓓ'[k] + ' ', T.labelRPr);
  return run(`(${(en || T.labelStyle === 'paren-en' ? EN : BN)[k]}) `, T.optTextRPr);
}
const tabRun = (rpr) => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:tab/></w:r>`;
// inline content of an html piece as runs (first paragraph only)
const inlineRuns = (html, ctx, base) => htmlToBlocks(html, ctx, { base }).join('').replace(/<\/w:p><w:p>(<w:pPr>.*?<\/w:pPr>)?/g, '').replace(/^<w:p>(<w:pPr>.*?<\/w:pPr>)?|<\/w:p>$/g, '');

function questionXml(q, T, ctx, en) {
  let out = '';
  const tag = q.tags ? tabRun(T.tagRPr) + `<w:r>${T.tagRPr ? `<w:rPr>${T.tagRPr}</w:rPr>` : ''}<w:t xml:space="preserve">[${x(q.tags)}]</w:t></w:r>` : '';
  // "i. … ii. … iii." lines take the file's own statement look, the rest the stem's
  const lines = q.stem.split(/<br\s*\/?>/);
  const isStmt = (h) => /^\s*(?:<[^>]+>)*\s*\(?(i{1,3}|iv)\s*[.)]/.test(h);
  lines.forEach((h, k) => {
    if (!h.trim() && k) return;
    out += htmlToBlocks(h, ctx, { base: isStmt(h) ? T.stmtRPr || T.textRPr : T.textRPr, firstPPr: k ? T.stmtPPr : T.stemPPr, pPr: T.stmtPPr, suffix: k ? '' : tag }).join('');
  });
  out += answerOptionsXml(q, T, ctx, en);
  out += answerXml(q, T, ctx, en);
  if (q.expl) {
    const pre = `<w:r>${T.explPrefixRPr ? `<w:rPr>${T.explPrefixRPr}</w:rPr>` : ''}<w:t xml:space="preserve">${x(T.explPrefix)}</w:t></w:r>`;
    out += htmlToBlocks(q.expl, ctx, { base: T.explTextRPr, prefix: pre, firstPPr: T.explPPr, pPr: T.contPPr }).join('');
  }
  return out;
}
function answerOptionsXml(q, T, ctx, en) {
  // two options share a line only when each fits in the room the file gives them (~110 twips a letter)
  const room = Math.max(8, Math.floor((T.optGap || 4000) / 110) - 3);
  const simple = q.opts.every((o) => !/<br>|<table|<img/.test(o) && o.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ').length <= room);
  if (simple) {
    return [[0, 1], [2, 3]].map((pair) => `<w:p><w:pPr>${T.optPPr}</w:pPr>${pair.map((k) => tabRun(T.optTextRPr) + labelRuns(T, k, en) + inlineRuns(q.opts[k], ctx, T.optTextRPr)).join('')}</w:p>`).join('');
  }
  return q.opts.map((o, k) => htmlToBlocks(o, ctx, { base: T.optTextRPr, prefix: tabRun(T.optTextRPr) + labelRuns(T, k, en), firstPPr: T.optPPr, pPr: T.optPPr }).join('')).join('');
}
function answerXml(q, T, ctx, en) {
  const ansText = q.opts[q.ans] || '';
  const short = ansText.replace(/<[^>]+>/g, '').length < 60 && !/<table|<img/.test(ansText);
  return `<w:p><w:pPr>${T.ansPPr}</w:pPr><w:r>${T.ansPrefixRPr ? `<w:rPr>${T.ansPrefixRPr}</w:rPr>` : ''}<w:t xml:space="preserve">${x(T.ansPrefix)}</w:t></w:r>${labelRuns(T, q.ans, en)}${short ? inlineRuns(ansText, ctx, T.ansPrefixRPr || T.optTextRPr) : ''}</w:p>`;
}
// change the "how many questions" words of a shared-stem intro line, in place
function setIntroCount(el, n, en) {
  const bn = { 1: 'নিচের প্রশ্নটির', 2: 'নিচের প্রশ্ন দুটির', 3: 'নিচের প্রশ্ন তিনটির', 4: 'নিচের প্রশ্ন চারটির' };
  const enW = { 1: 'the following question', 2: 'the following two questions', 3: 'the following three questions', 4: 'the following four questions' };
  const ts = Array.from(el.getElementsByTagNameNS(W, 't'));
  const full = ts.map((t) => t.textContent).join('');
  const phrase = en ? (enW[n] || `the following ${n} questions`) : (bn[n] || `নিচের ${n}টি প্রশ্নের`);
  const re = en ? /the\s+following(\s+\w+)?\s+questions?|the\s+next(\s+\w+)?\s+questions?/i : /নিচের\s*(প্রশ্নটির|প্রশ্ন\s*\S+টির|[০-৯\d]+\s*ও\s*[০-৯\d]+\s*নং\s*প্রশ্নের|[০-৯\d]+\s*নং\s*প্রশ্নের)|[০-৯\d]+\s*(ও|থেকে|-|–)\s*[০-৯\d]+\s*নং\s*প্রশ্নের/;
  if (!ts.length || !re.test(full)) return false;
  const nextText = full.replace(re, phrase).replace(/(\S+)(\s+\1)+(?=\s|$)/g, '$1');
  // the whole line goes into the last text run (keeps its formatting); the others are cleared
  ts.forEach((t) => { t.textContent = ''; });
  ts[ts.length - 1].textContent = nextText;
  ts[ts.length - 1].setAttribute('xml:space', 'preserve');
  return true;
}
function stimXml(n, q, T, ctx, en) {
  const bn = { 1: 'নিচের প্রশ্নটির', 2: 'নিচের প্রশ্ন দুটির', 3: 'নিচের প্রশ্ন তিনটির', 4: 'নিচের প্রশ্ন চারটির' };
  const enW = { 1: 'the following question', 2: 'the following two questions', 3: 'the following three questions', 4: 'the following four questions' };
  let intro = '';
  if (T.stimIntroEl) {
    // the file's own intro line, only its "how many questions" words changed
    const clone = T.stimIntroEl.cloneNode(true);
    if (setIntroCount(clone, n, en)) intro = ser.serializeToString(clone);
  }
  if (!intro) {
    const txt = en ? `Read the stem and answer ${enW[n] || `the following ${n} questions`}:` : `উদ্দীপকের আলোকে ${bn[n] || `নিচের ${n}টি প্রশ্নের`} উত্তর দাও:`;
    intro = `<w:p><w:pPr>${T.stimIntroPPr}</w:pPr>${textRun('\t' + txt, {}, '', T.textRPr)}</w:p>`;
  }
  const bodyPPr = T.stimPPr || T.stimIntroPPr.replace(/<w:numPr>[\s\S]*?<\/w:numPr>/, '');
  const bodyRPr = T.stimTextRPr || T.textRPr.replace(/<w:b\/>|<w:bCs\/>/g, '');
  return intro + htmlToBlocks(q.stim, ctx, { base: bodyRPr, pPr: bodyPPr }).join('');
}
// ---------- the update ----------
export async function patchDocx(origBuf, bankQs, info = {}) {
  const res = await parseDocx(origBuf, { keepDom: true });
  const { questions: oq, _doc: doc, _blocks: blocks, _zip: zip } = res;
  const en = info.ver === 'en';
  const T = learnTemplate(oq, blocks);
  if (!T) throw new Error('মূল ফাইলে কোনো সম্পূর্ণ MCQ পাওয়া যায়নি');

  // namespaces of the original document, for parsing new pieces
  const root = doc.documentElement;
  const NS = {
    'xmlns:w': W, 'xmlns:r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'xmlns:wp': 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
    'xmlns:a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'xmlns:pic': 'http://schemas.openxmlformats.org/drawingml/2006/picture',
    'xmlns:m': 'http://schemas.openxmlformats.org/officeDocument/2006/math',
    'xmlns:w14': 'http://schemas.microsoft.com/office/word/2010/wordml',
  };
  for (const a of Array.from(root.attributes)) if (a.name.startsWith('xmlns')) NS[a.name] = a.value;
  const nsDecl = Object.entries(NS).map(([k, v]) => `${k}="${v}"`).join(' ');
  const parseNodes = (xml) => {
    const d = new DOMParser().parseFromString(`<w:wrap ${nsDecl}>${xml}</w:wrap>`, 'application/xml');
    if (d.getElementsByTagName('parsererror').length) { console.warn('bad xml', d.getElementsByTagName('parsererror')[0].textContent, xml.slice(0, 2000)); throw new Error('নতুন অংশ তৈরি করতে সমস্যা হয়েছে'); }
    return Array.from(d.documentElement.childNodes).map((n) => doc.importNode(n, true));
  };
  const insertAfter = (anchor, nodes) => { let ref = anchor; for (const n of nodes) { ref.parentNode.insertBefore(n, ref.nextSibling); ref = n; } return ref; };
  const insertBefore = (anchor, nodes) => { for (const n of nodes) anchor.parentNode.insertBefore(n, anchor); };
  const removeRange = (from, to) => { for (let i = from; i <= to; i++) { const el = blocks[i].el; if (el && el.parentNode) el.parentNode.removeChild(el); } };

  // pictures in new text get their own names, apart from the file's
  const ctx = makeCtx('Oa', 9000);
  const sizes = await measureImages(bankQs);
  ctx.size = (src) => sizes.get(src) || [300, 200];

  const bankById = new Map(bankQs.map((q) => [q.id, q]));
  const origById = new Map(oq.map((q) => [q.id, q]));
  const stats = { kept: 0, deleted: 0, edited: 0, tags: 0, answers: 0, added: 0 };
  const lastElByTopic = new Map();
  const lastPlainElByTopic = new Map(); // after the last question with no shared stem
  let lastMcqEl = null;

  // 1) original questions: keep, update or delete
  const deletedByGroup = new Map();
  for (const q of oq) {
    if (!q.src) continue;
    const b = bankById.get(q.id);
    const first = blocks[q.src.from].el;
    if (!b) {
      removeRange(q.src.from, q.src.to);
      stats.deleted++;
      if (q.grp) deletedByGroup.set(q.grp, (deletedByGroup.get(q.grp) || 0) + 1);
      continue;
    }
    let lastEl = blocks[q.src.to].el;
    if (!sameExceptTagsAndAnswer(q, b)) {
      const nodes = parseNodes(questionXml(b, T, ctx, en));
      insertBefore(first, nodes);
      removeRange(q.src.from, q.src.to);
      lastEl = nodes[nodes.length - 1];
      stats.edited++;
    } else {
      if ((q.tags || '') !== (b.tags || '')) { if (replaceTag(blocks, q, b.tags)) stats.tags++; else { stats.edited++; } }
      if (q.ans !== b.ans) {
        const ansB = blocks.slice(q.src.from, q.src.to + 1).find((x2) => x2.kind === 'answer');
        if (ansB) { const nodes = parseNodes(answerXml(b, T, ctx, en)); insertBefore(ansB.el, nodes); ansB.el.parentNode.removeChild(ansB.el); if (ansB.el === lastEl) lastEl = nodes[0]; stats.answers++; }
      }
      if ((q.tags || '') === (b.tags || '') && q.ans === b.ans) stats.kept++;
    }
    lastElByTopic.set(b.topic || '', lastEl);
    if (!q.grp) lastPlainElByTopic.set(b.topic || '', lastEl);
    lastMcqEl = lastEl;
  }
  // a shared stem whose questions were all deleted goes too
  const groupSize = new Map();
  for (const q of oq) if (q.grp) groupSize.set(q.grp, (groupSize.get(q.grp) || 0) + 1);
  for (const [g, n] of deletedByGroup) {
    if (n !== groupSize.get(g)) continue;
    const q = oq.find((y) => y.grp === g && y.stimSrc);
    if (q) removeRange(q.stimSrc.from, q.stimSrc.to);
  }
  // a shared stem that lost some of its questions: its intro now names the right count
  for (const [g, n] of deletedByGroup) {
    const left = groupSize.get(g) - n;
    if (left <= 0) continue;
    const q = oq.find((y) => y.grp === g && y.stimSrc);
    const el = q && blocks[q.stimSrc.from].el;
    if (el && el.parentNode) setIntroCount(el, left, en);
  }

  // 2) new questions, under their topic (a new topic gets its own heading)
  const added = bankQs.filter((q) => !origById.has(q.id));
  let typeNo = blocks.filter((b) => b.kind === 'topic').length;
  for (let i = 0; i < added.length; i++) {
    const q = added[i];
    const topic = q.topic || '';
    // a question without a stem never goes right after a shared stem's questions (it would read as one of them)
    let anchor = (!q.grp && lastPlainElByTopic.get(topic)) || lastElByTopic.get(topic);
    const atEnd = anchor && anchor === lastElByTopic.get(topic);
    let xml = '';
    if (!anchor) {
      anchor = lastMcqEl || blocks[blocks.length - 1].el;
      if (topic && T.topicP) {
        typeNo++;
        const h = T.topicP.cloneNode(true);
        const ts = Array.from(h.getElementsByTagNameNS(W, 't'));
        ts.forEach((t, k) => { t.textContent = k === 0 ? `Type-${typeNo}: ${topic}` : ''; });
        anchor = insertAfter(anchor, [h]);
      }
    }
    const prev = added[i - 1];
    if (q.grp && q.stim && !(prev && prev.grp === q.grp)) {
      let n = 1;
      while (added[i + n] && added[i + n].grp === q.grp) n++;
      xml += stimXml(n, q, T, ctx, en);
    }
    xml += questionXml(q, T, ctx, en);
    const last = insertAfter(anchor, parseNodes(xml));
    if (!anchor || atEnd || !lastElByTopic.has(topic)) lastElByTopic.set(topic, last);
    if (!q.grp) lastPlainElByTopic.set(topic, last);
    if (!lastMcqEl || anchor === lastMcqEl) lastMcqEl = last;
    stats.added++;
  }

  // 3) save: new pictures, relationships, content types
  zip.file('word/document.xml', ser.serializeToString(doc));
  if (ctx.media.length) {
    const relsPath = 'word/_rels/document.xml.rels';
    let rels = await zip.file(relsPath).async('string');
    const add = ctx.media.map((m) => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.name}"/>`).join('');
    rels = rels.replace('</Relationships>', add + '</Relationships>');
    zip.file(relsPath, rels);
    let ct = await zip.file('[Content_Types].xml').async('string');
    for (const e of new Set(ctx.media.map((m) => m.name.split('.').pop()))) {
      if (!new RegExp(`Extension="${e}"`, 'i').test(ct)) ct = ct.replace('<Default ', `<Default Extension="${e}" ContentType="image/${e === 'jpg' ? 'jpeg' : e}"/><Default `);
    }
    zip.file('[Content_Types].xml', ct);
    for (const m of ctx.media) zip.file(`word/${m.name}`, m.b64, { base64: true });
  }
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
  return { blob, stats };
}

// Put new tag text into the existing "[...]" of a question, keeping its formatting.
function replaceTag(blocks, q, tags) {
  const ps = blocks.slice(q.src.from, q.src.to + 1).filter((b) => b.type === 'p' && (b.kind === 'qstart' || b.kind === 'tag' || b.kind === 'other') && b.plain.includes('[')).map((b) => b.el);
  for (const p of ps) {
    const ts = Array.from(p.getElementsByTagNameNS(W, 't'));
    const full = ts.map((t) => t.textContent).join('');
    const open = full.lastIndexOf('[');
    const close = full.indexOf(']', open);
    if (open < 0 || close < 0) continue;
    // write the new text in the run holding "[", clear the old tag text from the rest
    let pos = 0;
    let written = false;
    for (const t of ts) {
      const s = t.textContent;
      const a = pos, b = pos + s.length;
      pos = b;
      if (b <= open || a > close) continue;
      const keepBefore = open > a ? s.slice(0, open - a) : '';
      const keepAfter = close < b - 1 ? s.slice(close - a + 1) : '';
      t.textContent = keepBefore + (written ? '' : `[${tags}]`) + keepAfter;
      t.setAttribute('xml:space', 'preserve');
      written = true;
    }
    if (written) return true;
  }
  return false;
}
