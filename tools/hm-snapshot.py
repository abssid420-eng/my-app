# Makes hm/offer.json: the Higher Math offer page's products and edited texts, read from the live
# database (public read), so the page can draw at once and check the live data behind it.
# Run after changing a price or a text of the offer:  python -I tools/hm-snapshot.py
import json, os, re, time, urllib.request

BASE = 'https://firestore.googleapis.com/v1/projects/orbit-academy-4f898/databases/(default)/documents'
DROP = {'desc', 'description', 'body', 'html', 'long', 'reviews', 'createdAt', 'updatedAt'}


def val(v):
    if 'stringValue' in v: return v['stringValue']
    if 'integerValue' in v: return int(v['integerValue'])
    if 'doubleValue' in v: return v['doubleValue']
    if 'booleanValue' in v: return v['booleanValue']
    if 'nullValue' in v: return None
    if 'arrayValue' in v: return [val(x) for x in v['arrayValue'].get('values', [])]
    if 'mapValue' in v: return {k: val(x) for k, x in v['mapValue'].get('fields', {}).items()}
    if 'timestampValue' in v: return v['timestampValue']
    return None


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.load(r)


# the offer's own products, one by one (the products list itself is only open to a "published" query)
ALL = ['cpl-hm1', 'cpl-hm12', 'cpl-hm2', 'crs-hm1', 'crs-hm12', 'crs-hm2', 'gift-hm1-bv', 'gift-hm1-ev', 'gift-hm2-bv', 'gift-hm2-ev'] + [f'{b}-{v}' for b in ('hm1', 'hm1-sol', 'hm2', 'hm2-sol', 'set-all', 'set-hm1', 'set-hm2', 'set-main') for v in ('bv', 'ev')]
prods = []
for pid in ALL:
    try: doc = get(f'{BASE}/products/{pid}')
    except Exception as e: print('skip', pid, e); continue
    f = {k: val(x) for k, x in doc.get('fields', {}).items()}
    if f.get('published'): prods.append({'id': pid, **{k: x for k, x in f.items() if k not in DROP}})
try:
    tx = val({'mapValue': {'fields': get(f'{BASE}/config/offerText').get('fields', {})}}).get('hm', {})
except Exception:
    tx = {}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hm', 'offer.json')
# the Pixel's id, so the page can start the Pixel before the bigger start.json arrives
try:
    st = get('https://orbitacademyonline.com/start.json').get('settings', {})
    px = {'id': str(st.get('metaPixel') or ''), 'am': bool(st.get('pxAM'))} if st.get('metaPixel') else None
except Exception as e:
    print('no pixel id', e); px = None
json.dump({'at': int(time.time() * 1000), 'prods': sorted(prods, key=lambda p: p['id']), 'tx': tx, **({'px': px} if px else {})}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('products', len(prods), 'texts', len(tx), '->', os.path.normpath(out))
