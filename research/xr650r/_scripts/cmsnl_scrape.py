# usage: python3 -I cmsnl_scrape.py <modelId> <slug> <outroot> [images:0/1]
import sys, re, json, time, urllib.request, os
mid, slug, root = sys.argv[1], sys.argv[2], sys.argv[3]
want_img = len(sys.argv) > 4 and sys.argv[4] == '1'
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
base = f"https://www.cmsnl.com/x_model{mid}/partslist/"
rawdir = os.path.join(root, 'raw', f'cmsnl-{slug}')
fichedir = os.path.join(root, 'fiche', slug)
os.makedirs(rawdir, exist_ok=True); os.makedirs(fichedir, exist_ok=True)
def get(url):
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            return urllib.request.urlopen(req, timeout=60).read()
        except Exception as e:
            err = e; time.sleep(2)
    raise err
def nextdata(html):
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    return json.loads(m.group(1))
idx = get(base).decode('utf-8')
open(os.path.join(rawdir, 'index.html'), 'w').write(idx)
blocks = list(dict.fromkeys(re.findall(r'/partslist/([A-Z_0-9]+)\.html', idx)))
d = nextdata(idx)
model = d['props']['pageProps'].get('model')
out = {'source': base, 'model': model and {k: model.get(k) for k in ('name', 'modelId', 'description', 'info')}, 'blocks': []}
for b in blocks:
    url = base + b + '.html'
    try:
        h = get(url).decode('utf-8')
    except Exception as e:
        print('FAIL', url, e); continue
    open(os.path.join(rawdir, b + '.html'), 'w').write(h)
    dd = nextdata(h)['props']['pageProps']['data']
    node = dd['getCMSPartBlockListing']['edges'][0]['node']
    prods = {p['sku']: p for p in dd['getPartsList']['results']}
    imgs = list(dict.fromkeys(re.findall(r'https://images\.cmsnl\.com/img/partslists/[^"\s]*_big[^"\s]*?\.(?:gif|jpg|png)', h)))
    parts = []
    for r in node['partReferences']:
        p = prods.get(r['partCode'], {})
        sup = (p.get('displayAttributes') or {}).get('supersession')
        parts.append({'ref': r['reference'], 'part_number': r['partCode'], 'name': p.get('name'), 'qty': r['quantity'],
                      'serial_from': r['serialNumberFrom'], 'serial_to': r['serialNumberTo'], 'notes': r['notes'], 'superseded_by': sup})
    entry = {'code': b, 'title': node['description'], 'url': url, 'image_url': imgs[0] if imgs else None, 'parts': parts}
    if want_img and imgs:
        ext = imgs[0].rsplit('.', 1)[1]
        name = re.sub(r'[^A-Za-z0-9]+', '-', node['description']).strip('-').lower()
        fn = f"{b}_{name}.{ext}"
        open(os.path.join(fichedir, fn), 'wb').write(get(imgs[0]))
        entry['image_file'] = f"fiche/{slug}/{fn}"
    out['blocks'].append(entry)
    print(b, node['description'], len(parts), flush=True)
    time.sleep(0.7)
json.dump(out, open(os.path.join(fichedir, 'parts.json'), 'w'), indent=1)
with open(os.path.join(fichedir, 'parts.md'), 'w') as f:
    f.write(f"# {out['model']['name'] if out['model'] else slug}\n\nSource: {base} (cmsnl.com dealer fiche, mirrors Honda parts catalogue)\n\n")
    if out['model']: f.write(f"Model info: `{json.dumps(out['model']['info'])}`\n\n{out['model']['description']}\n\n")
    for e in out['blocks']:
        f.write(f"## {e['code']} {e['title']}\n\nURL: {e['url']}  \nImage: {e.get('image_file') or e['image_url']}\n\n| Ref | Part # | Name | Qty | Serial from | Serial to | Notes |\n|---|---|---|---|---|---|---|\n")
        for p in e['parts']:
            f.write(f"| {p['ref']} | {p['part_number']} | {p['name']} | {p['qty']} | {p['serial_from'] or ''} | {p['serial_to'] or ''} | {p['notes'] or ''} |\n")
        f.write('\n')
