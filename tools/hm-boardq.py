# The HSC Higher Math board MCQ papers of every year (2018–2026), from the Combined Book project
# (antigravity/hsc math combined board all years/work/p{1,2}/all_full[_en].txt), made into the course's
# question bank: one JSON per paper and language in _test/boardq/ (read by _test/hm-boardq.js, which turns the
# LaTeX into MathML in the browser and writes the courseContent documents), the figures into img/boardq/.
#   python -I -X utf8 tools/hm-boardq.py
import json, os, re, shutil

SRC = r'D:/ClaudeData/claude/antigravity/hsc math combined board all years/work'
BASE_FIG = [r'D:/ClaudeData/claude/0. HSC/math combined book/work/board/fig', r'D:/ClaudeData/claude/0. HSC/math combined book/work2/board/fig',
            r'D:/ClaudeData/claude/0. HSC/math combined book/work/board/ev/fig_ev', r'D:/ClaudeData/claude/0. HSC/math combined book/work2/board/ev/fig_ev']
OUT = r'D:/ClaudeData/my-app/_test/boardq'
IMG = r'D:/ClaudeData/my-app/img/boardq'
BN = str.maketrans('০১২৩৪৫৬৭৮৯', '0123456789')
LET = {'ক': 0, 'খ': 1, 'গ': 2, 'ঘ': 3, 'a': 0, 'b': 1, 'c': 2, 'd': 3}
os.makedirs(OUT, exist_ok=True)
FIXES = {}
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hm-boardq-fix.py'), encoding='utf-8').read(), FIXES)
FIX = FIXES['FIX']


def fig_path(d, en, name):
    for f in [os.path.join(SRC, d, 'fig_en' if en else 'fig', name)] + [os.path.join(b, name) for b in BASE_FIG]:
        if os.path.exists(f):
            return f
    raise SystemExit(f'no figure {name}')


def parse_names(d):
    L = open(os.path.join(SRC, d, 'all_full.txt'), encoding='utf-8-sig').read().splitlines()
    return [{'name': [x.strip() for x in l[6:].split('|')][0], 'kind': [x.strip() for x in l[6:].split('|')][1]} for l in L if l.startswith('@PAPER')]


def parse(d, en):
    L = open(os.path.join(SRC, d, 'all_full_en.txt' if en else 'all_full.txt'), encoding='utf-8-sig').read().splitlines()
    papers, cur, q, stim, stim_for = [], None, None, None, set()
    imgdir = f'{d}{"en" if en else ""}'
    os.makedirs(os.path.join(IMG, imgdir), exist_ok=True)

    def img(name):
        shutil.copyfile(fig_path(d, en, name), os.path.join(IMG, imgdir, name))
        return f'img/boardq/{imgdir}/{name}'

    def close_q():
        nonlocal q
        if q and cur is not None:
            cur['qs'].append(q)
        q = None

    mode = None
    for raw in L:
        line = raw.rstrip()
        if line.startswith('@PAPER'):
            close_q()
            parts = [x.strip() for x in line[6:].split('|')]
            cur = {'name': parts[0], 'kind': parts[1], 'qs': [], 'key': [], 'expl': {}}
            papers.append(cur); stim = None; stim_for = set(); mode = None
            continue
        if cur is None or cur['kind'] != 'mcq':
            continue
        if line.startswith('@MS'):
            close_q()
            text = line[3:].strip()
            nums = [int(x) for x in re.findall(r'\d+', text.translate(BN))]
            stim = {'text': '', 'figs': []}
            stim_for = set(range(nums[0], nums[-1] + 1)) if len(nums) >= 2 else {len(cur['qs']) + 1, len(cur['qs']) + 2}
            mode = 'stim'
            continue
        if line.startswith('@M'):
            close_q()
            n = len(cur['qs']) + 1
            q = {'q': line[2:].strip(), 'st': [], 'o': [], 'figs': [], 'stim': stim if (stim and n in stim_for) else None}
            mode = 'q'
            continue
        if line.startswith('@KEY'):
            close_q()
            cur['key'] = [LET.get(x.strip().lower(), -1) for x in line[4:].split(',')]
            mode = None
            continue
        if line.startswith('@'):
            close_q(); mode = None
            continue
        m = re.match(r'^x:\s*(\d+)\s*\|\s*(.*)$', line)
        if m:
            cur['expl'][int(m.group(1))] = m.group(2)
            continue
        if line.startswith('fig:'):
            name = line[4:].strip().split()[0]
            if mode == 'stim' and stim is not None: stim['figs'].append(img(name))
            elif q is not None: q['figs'].append(img(name))
            continue
        if mode == 'stim' and stim is not None and line.startswith('+'):
            stim['text'] += (' ' if stim['text'] else '') + line[1:].strip()
            continue
        if q is not None:
            if line.startswith('i:'): q['st'].append(line[2:].strip())
            elif line.startswith('o:'): q['o'] = [x.strip() for x in line[2:].split(' | ')]
            elif line.strip() and not line.startswith('//'): q['q'] += ' ' + line.strip()
    close_q()
    out = []
    bn_names = [p['name'] for p in parse_names(d) if p['kind'] == 'mcq'] if en else None
    mcq = [p for p in papers if p['kind'] == 'mcq']
    for pi, p in enumerate(mcq):
        # the starred questions, corrected (tools/hm-boardq-fix.py); the English paper has the same place as the Bangla one
        pname = bn_names[pi] if en else p['name']
        for f in FIX:
            if f['d'] != d or f['name'] != pname: continue
            x = p['qs'][f['n'] - 1]
            if f.get('pics'):
                x['o'] = (['(a) graph', '(b) graph', '(c) graph', '(d) graph'] if en else ['(ক) নং লেখচিত্র', '(খ) নং লেখচিত্র', '(গ) নং লেখচিত্র', '(ঘ) নং লেখচিত্র'])
            ch = f.get('en' if en else 'bn') or {}
            if 'q' in ch: x['q'] = ch['q']
            if 's' in ch and x['stim'] is not None: x['stim']['text'] = ch['s']
            for k, t in (ch.get('st') or {}).items(): x['st'][k] = t
            for k, t in (ch.get('o') or {}).items(): x['o'][k] = t
            while len(p['key']) < f['n']: p['key'].append(-1)
            p['key'][f['n'] - 1] = f['a']
            e = f.get('e_en' if en else 'e_bn')
            if e: p['expl'][f['n']] = e
            f.setdefault('_done', set()).add(en)
    for p in mcq:
        if False:
            continue
        y = re.search(r'(\d{4})', p['name'].translate(BN))
        qs = []
        for i, x in enumerate(p['qs']):
            a = p['key'][i] if i < len(p['key']) else -1
            if len(x['o']) != 4 or a < 0:
                continue
            qs.append({'q': re.sub(r'\s*L:\s*\d+\s*$', '', x['q']), 'st': x['st'], 'o': x['o'], 'a': a, 'e': p['expl'].get(i + 1, ''), 'figs': x['figs'],
                       's': ({'text': x['stim']['text'], 'figs': x['stim']['figs']} if x['stim'] else None)})
        out.append({'name': p['name'], 'year': int(y.group(1)) if y else 0, 'qs': qs, 'n': len(p['qs'])})
    return out


summary = {}
for d in ('p1', 'p2'):
    for en in (False, True):
        ps = parse(d, en)
        tag = f'{d}{"en" if en else ""}'
        json.dump(ps, open(os.path.join(OUT, f'{tag}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
        summary[tag] = (len(ps), sum(len(p['qs']) for p in ps), sum(p['n'] for p in ps), sum(1 for p in ps for q in p['qs'] if q['e']))
print(summary)
left = [(f['d'], f['name'], f['n'], sorted(f.get('_done', set()))) for f in FIX if f.get('_done') != {False, True}]
print('not applied in both versions:', left)
