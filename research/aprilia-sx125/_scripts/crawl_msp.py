#!/usr/bin/env python3
"""Polite crawler for motorcyclespareparts.eu (public, no login) Aprilia SX/RX 125 fiche pages.
Usage: python3 -I crawl_msp.py <rawdir> <variant-year-slug> [...]
Saves <rawdir>/<slug>/index.html, <slug>/<assembly>.html and full-size diagram jpgs to <slug>/img/.
Files are data only; nothing downloaded is executed."""
import os, re, sys, time, urllib.request
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
BASE = 'https://www.motorcyclespareparts.eu'
def get(url, path, binary=False):
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return open(path, 'rb').read()
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            data = urllib.request.urlopen(req, timeout=60).read()
            open(path, 'wb').write(data)
            time.sleep(1.2)
            return data
        except Exception as e:
            print('ERR', url, e, file=sys.stderr); time.sleep(5)
    return b''
raw = sys.argv[1]
for slug in sys.argv[2:]:
    d = os.path.join(raw, slug); os.makedirs(os.path.join(d, 'img'), exist_ok=True)
    idx = get(f'{BASE}/en/aprilia-parts/{slug}', os.path.join(d, 'index.html')).decode('utf-8', 'replace')
    asms = sorted(set(re.findall(r'href="/en/aprilia-parts/%s/([a-z0-9-]+)"' % re.escape(slug), idx)))
    print(slug, len(asms), 'assemblies', flush=True)
    for a in asms:
        h = get(f'{BASE}/en/aprilia-parts/{slug}/{a}', os.path.join(d, a + '.html')).decode('utf-8', 'replace')
        for img in sorted(set(re.findall(r'https://static\.motorcyclespareparts\.eu/msp_devices/jpg/[0-9]+/[A-Za-z0-9_()\-]+\.jpg', h))):
            get(img, os.path.join(d, 'img', img.rsplit('/', 1)[1]), binary=True)
    print(slug, 'done', flush=True)
