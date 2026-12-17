"""Crawl the BMW ETK reproduction on bobsmotorcycles.com (public dealer microfiche, no login) for one model.
Saves raw HTML under raw/bobs-<model>/, diagram images under fiche/<model>/, and a parsed JSON
fiche/<model>/fiche.json. Polite: 1.2 s between requests, resumable (skips files already on disk).
Downloaded HTML is parsed as text only.
Usage: python3 -I crawl_bobs_fiche.py <model-slug> <bike-root-dir>"""
import sys, os, re, time, json, html, urllib.request
model, root = sys.argv[1], sys.argv[2]
BASE = 'https://www.bobsmotorcycles.com'
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'
rawd = os.path.join(root, 'raw', 'bobs-' + model); figd = os.path.join(root, 'fiche', model)
os.makedirs(rawd, exist_ok=True); os.makedirs(figd, exist_ok=True)
def get(url, path, binary=False):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return open(path, 'rb').read() if binary else open(path, encoding='utf-8', errors='replace').read()
    for attempt in range(3):
        try:
            time.sleep(1.2)
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            data = urllib.request.urlopen(req, timeout=60).read()
            open(path, 'wb').write(data)
            return data if binary else data.decode('utf-8', 'replace')
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(5)
    return None
txt = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
series = get(f'{BASE}/microfiche/bike-series/{model}/', os.path.join(rawd, 'series.html'))
groups = []
for g, name in re.findall(r'href="/microfiche/diagrams/' + re.escape(model) + r'/([^/"]+)/">([^<]*)</a>', series):
    if (g, name) not in groups: groups.append((g, txt(name)))
out = {'model': model, 'source': f'{BASE}/microfiche/bike-series/{model}/', 'fetched': time.strftime('%Y-%m-%d'),
       'groups': []}
for g, gname in groups:
    gh = get(f'{BASE}/microfiche/diagrams/{model}/{g}/', os.path.join(rawd, f'group_{g}.html'))
    if gh is None: continue
    diags = []
    for d in re.findall(r'href="/microfiche/parts/' + re.escape(model) + '/' + re.escape(g) + r'/([^/"]+)/"', gh):
        if d not in diags: diags.append(d)
    gout = {'group': g, 'name': gname, 'diagrams': []}
    for d in diags:
        url = f'{BASE}/microfiche/parts/{model}/{g}/{d}/'
        ph = get(url, os.path.join(rawd, f'parts_{d}.html'))
        if ph is None: continue
        m = re.search(r'<h2 class="toptitle">(.*?)</h2>', ph, re.S)
        title = txt(m.group(1)) if m else ''
        sec = re.search(r'Section\s*:\s*(.*)$', title); title = sec.group(1).strip() if sec else title
        img = re.search(r'src="(/assets/microfiche/[^"]+)"', ph)
        imgfile = None
        if img:
            imgfile = os.path.join(figd, os.path.basename(img.group(1)))
            get(BASE + img.group(1), imgfile, binary=True)
        rows = []
        for seg in re.split(r'<div class="row lineitemcell', ph)[1:]:
            seg = seg.split('<a id=')[0]
            ref = re.search(r'class="viewdiagram[^"]*">\s*([^<]*)<', seg)
            pn = re.search(r'itemprop="mpn" content="([^"]*)"', seg)
            name = re.search(r'itemprop="name">(.*?)<(?:span|meta)', seg, re.S)
            cells = re.findall(r'<div class="cell[^"]*"[^>]*>(.*?)</div>', seg, re.S)
            qty = re.search(r'Required qty:</div>\s*([^<]*)<', seg)
            backorder = 'class="backorder"' in seg
            nla = re.search(r'(No Longer Available|Not available|discontinued)', seg, re.I)
            # supplement = the plain cell after the name cell
            sup = ''
            plain = [txt(c) for c in cells]
            for i, c in enumerate(cells):
                if 'itemprop="name"' in seg and c.strip() and 'fichelabel' not in c and txt(c) and name and txt(c) != txt(name.group(1)):
                    pass
            msup = re.search(r'itemprop="name">.*?</div><div class="cell">(.*?)</div>', seg, re.S)
            if msup: sup = txt(msup.group(1))
            rows.append({'ref': txt(ref.group(1)) if ref else '', 'partNo': pn.group(1) if pn else '',
                         'name': txt(name.group(1)) if name else '', 'supplement': sup,
                         'qty': txt(qty.group(1)) if qty else '', 'nla': bool(nla)})
        gout['diagrams'].append({'id': d, 'title': title, 'url': url,
                                 'image': os.path.relpath(imgfile, root) if imgfile else None, 'rows': rows})
        print(g, d, title, len(rows), flush=True)
    out['groups'].append(gout)
    json.dump(out, open(os.path.join(figd, 'fiche.json'), 'w'), indent=1)
json.dump(out, open(os.path.join(figd, 'fiche.json'), 'w'), indent=1)
print('done', sum(len(d['rows']) for g in out['groups'] for d in g['diagrams']), 'rows')
