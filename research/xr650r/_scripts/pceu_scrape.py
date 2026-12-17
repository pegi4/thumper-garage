# usage: python3 -I pceu_scrape.py <model-slug> <outslug> <outroot>
import sys, re, json, time, urllib.request, os, html as H
mslug, slug, root = sys.argv[1], sys.argv[2], sys.argv[3]
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
base = f"https://partscatalog.eu/en/honda/oem/motorcycle-parts/{mslug}"
rawdir = os.path.join(root, 'raw', f'partscatalog-eu-{slug}'); fichedir = os.path.join(root, 'fiche', slug)
os.makedirs(rawdir, exist_ok=True); os.makedirs(fichedir, exist_ok=True)
def get(url):
    for i in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60).read()
        except Exception as e:
            err = e; time.sleep(2)
    raise err
idx = get(base).decode('utf-8'); open(os.path.join(rawdir, 'index.html'), 'w').write(idx)
links = [base + '/' + x for x in dict.fromkeys(re.findall(r'href="' + re.escape(mslug) + r'/([^"]+)"', idx, re.I))]
out = {'source': base, 'blocks': []}
for url in links:
    sub = url.rsplit('/', 1)[1]
    h = get(url).decode('utf-8'); open(os.path.join(rawdir, sub + '.html'), 'w').write(h)
    title = H.unescape(re.search(r'<h1>\s*(.*?)\s*</h1>', h, re.S).group(1)).strip()
    img = re.search(r'id="schematicImg" src="([^"]+)"', h)
    img = img.group(1) if img else None
    # split rows
    parts = []
    for row in re.split(r'<span class="secondary label">', h)[1:]:
        ref = row.split('<', 1)[0].strip()
        pn = re.search(r'/p/([0-9A-Z]+)-', row)
        area = re.search(r'title="area: ([^"]*)"', row)
        name = re.search(r'<strong>\s*(.*?)\s*</strong>', row, re.S)
        qty = re.search(r'name="quantity"[^>]*value="(\d+)"', row)
        parts.append({'ref': ref, 'part_number': pn and pn.group(1), 'name': name and H.unescape(name.group(1)).strip(), 'qty': qty and int(qty.group(1)), 'area': area and area.group(1)})
    toks = sub.split('-')
    code = (toks[-2] + '-' + toks[-1]).upper() if len(toks) > 1 and len(toks[-2]) == 1 else toks[-1].upper()
    e = {'code': code, 'title': title, 'url': url, 'image_url': img, 'parts': parts}
    if img and 'cmsnl' in img:
        ext = img.rsplit('.', 1)[1]
        fn = f"{code}_{re.sub(r'[^A-Za-z0-9]+','-',title).strip('-').lower()}.{ext}"
        open(os.path.join(fichedir, fn), 'wb').write(get(img)); e['image_file'] = f'fiche/{slug}/{fn}'
    out['blocks'].append(e); print(code, title, len(parts), flush=True); time.sleep(0.7)
json.dump(out, open(os.path.join(fichedir, 'parts.json'), 'w'), indent=1)
with open(os.path.join(fichedir, 'parts.md'), 'w') as f:
    f.write(f"# {mslug}\n\nSource: {base} (partscatalog.eu dealer fiche; diagrams hosted by cmsnl; Honda USA parts catalogue, covers XR650R '00-'06 colour tables)\n\nNote: qty = value in the shop's quantity box, which on this site equals the catalogue quantity.\n\n")
    for e in out['blocks']:
        f.write(f"## {e['code']} {e['title']}\n\nURL: {e['url']}  \nImage: {e.get('image_file') or e['image_url']}\n\n| Ref | Part # | Name | Qty | Area |\n|---|---|---|---|---|\n")
        for p in e['parts']:
            f.write(f"| {p['ref']} | {p['part_number']} | {p['name']} | {p['qty']} | {p['area']} |\n")
        f.write('\n')
