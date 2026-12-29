# The finished game characters (antigravity/game character/0. FINAL) -> img/characters/ID/lvNN.webp (600x800) and js/char-pack.js.
# Run from my-app:  python -X utf8 tools/char-pack.py [id id ...]
# (no ids: every finished one but Pir and Abu Baakr, who are in the app already)
import glob
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

G = 'D:/ClaudeData/claude/antigravity/game character'
F = G + '/0. FINAL'
spec = {e['id']: e for e in json.load(open(G + '/toolkit/educators_specs.json', encoding='utf-8'))}

# Fahad sir's looks are in a table of his own instructions file
looks_f = []
for line in open(G + '/fahad sir bio/INSTRUCTIONS.md', encoding='utf-8'):
    c = [x.strip() for x in line.split('|')]
    if len(c) > 4 and re.match('[০-৯]', c[1]) and re.match('[A-Z]', c[3]):
        looks_f.append(c[2])
assert len(looks_f) == 20, len(looks_f)
spec['fahad'] = dict(name_bn='ফাহাদ স্যার', subject_bn='জীববিজ্ঞান', subj=['biology', 'biology1', 'biology2'], rarity='legend',
                     power=3, unlock=900, skill1='sharp', skill2='shield', levels=[[0, x] for x in looks_f])

want = sys.argv[1:]
out, jobs = [], []
dirs = [d for d in os.listdir(F) if re.match(r'[1-9]\d*\. ', d)]
for d in sorted(dirs, key=lambda x: int(x.split('.')[0])):
    fs = sorted(glob.glob(glob.escape(F + '/' + d + '/levels') + '/*_lv*.png'))
    i = os.path.basename(fs[0]).split('_lv')[0]
    if i in ('pir', 'abs') or (want and i not in want):
        continue
    assert len(fs) == 20, d
    s = spec[i]
    looks = [x[1] for x in s['levels']]
    assert len(looks) == 20 and max(map(len, looks)) <= 40, i
    out.append(dict(id=i, name=s['name_bn'], desc=s['subject_bn'], subj=s['subj'], rarity=s['rarity'], power=s['power'],
                    unlock=s['unlock'], bonusPer=1, hintMax=2, hintBase=0, skill1=s['skill1'], skill2=s['skill2'], order=10 + int(d.split('.')[0]), looks=looks))
    os.makedirs('img/characters/' + i, exist_ok=True)
    jobs += [(f, 'img/characters/%s/lv%02d.webp' % (i, n)) for n, f in enumerate(fs, 1)]


def conv(j):
    Image.open(j[0]).convert('RGB').resize((600, 800), Image.LANCZOS).save(j[1], quality=80, method=5)


with ThreadPoolExecutor(4) as p:
    list(p.map(conv, jobs))
with open('js/char-pack.js', 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Made by tools/char-pack.py: finished characters whose pictures are kept with the site (img/characters/ID/).\n')
    f.write('// The owner adds each from admin > characters; it starts hidden.\nexport const CHAR_PACK = [\n')
    for o in out:
        f.write('  ' + json.dumps(o, ensure_ascii=False) + ',\n')
    f.write('];\n')
print(len(out), 'characters', len(jobs), 'pictures', sum(os.path.getsize(j[1]) for j in jobs) // 1024, 'KB')
for o in out:
    print(o['id'], '|', o['name'], '|', o['rarity'], o['power'], o['unlock'], '|', o['looks'][0], '|', o['looks'][19])
