import sys, json
from playwright.sync_api import sync_playwright
JS = r"""
async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 150 && !document.querySelector('.hmo [data-k]'); i++) await wait(200);
  await wait(1500);
  const rules = [];
  const walk = (list, wrap) => { for (const r of list) {
    if (r instanceof CSSStyleRule && /\.hmg|#root \.hmo \*|\.to-top/.test(r.selectorText)) continue; // hm.html has these between its hmg marks
    else if (r instanceof CSSStyleRule) rules.push({ r, wrap, hit: false });
    else if (r instanceof CSSMediaRule) walk(r.cssRules, (wrap||[]).concat('@media ' + r.conditionText));
    else if (r instanceof CSSSupportsRule) walk(r.cssRules, (wrap||[]).concat('@supports ' + r.conditionText));
    else if (!/Hm (Latin|Bangla)/.test(r.cssText)) rules.push({ raw: r.cssText, wrap });
  } };
  const files = [];
  for (const s of document.styleSheets) { if (!s.href || !s.href.includes('/css/')) continue; files.push(s.href); try { walk(s.cssRules, null); } catch (e) {} }
  const test = (sel) => sel.split(',').some((p) => {
    let q = p.replace(/:not\(\[data-theme="?dark"?\]\)/g, '').replace(/\[data-theme="?(dark|light)"?\]/g, '')
      .replace(/::?(before|after|placeholder|selection|-webkit-[\w-]+|-moz-[\w-]+|marker|backdrop|first-letter|first-line)/g, '')
      .replace(/:(hover|focus|focus-visible|focus-within|active|visited|checked|disabled|link|target|empty|placeholder-shown|invalid|valid|indeterminate|autofill)/g, '').trim();
    if (!q) q = '*';
    try { return !!document.querySelector(q); } catch (e) { return false; }
  });
  const pass = () => { for (const x of rules) if (x.r && !x.hit && test(x.r.selectorText)) x.hit = true; };
  pass();
  // the first-screen shell that hm-shell.js draws, then matched again
  const sc = document.createElement('script'); sc.src = '/js/hm-shell.js?c=' + Date.now(); document.body.appendChild(sc);
  await wait(1500); pass();
  // group by wrapper
  let out = ''; let lastW = '';
  const open = [];
  for (const x of rules) {
    if (x.r && !x.hit) continue;
    if (x.raw && !/^@(font-face|keyframes|-webkit-keyframes)/.test(x.raw)) continue;
    const w = (x.wrap || []).join('|');
    if (w !== lastW) { out += '}'.repeat(open.length); open.length = 0; for (const c of (x.wrap || [])) { out += c + '{'; open.push(c); } lastW = w; }
    out += x.r ? x.r.cssText : x.raw;
  }
  out += '}'.repeat(open.length);
  return { files, n: rules.length, kept: rules.filter(x => x.hit).length, css: out };
}
"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='C:/Program Files/Google/Chrome/Application/chrome.exe', headless=True)
    pg = b.new_page(viewport={'width': 400, 'height': 860}, user_agent='Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36')
    pg.goto((sys.argv[1] if len(sys.argv) > 1 else 'https://orbitacademyonline.com') + '/#/hm', wait_until='load')
    r = pg.evaluate(JS)
    open('crit.css', 'w', encoding='utf8').write(r['css'])
    print(r['files'], r['n'], r['kept'], len(r['css']))
    b.close()
