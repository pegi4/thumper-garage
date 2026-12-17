# Random sample of 40 BOM rows: check name appears in CMSNL product block for that sku.
import json, re, sys, os, random
base = sys.argv[1]
p = json.load(open(os.path.join(base, 'parts.json')))
rawdir = os.path.join(base, 'raw', 'cmsnl-xt600-1987-2kf-europe')
random.seed(7)
rows = [(a['catalogueRef'], i, r) for a in p['assemblies'] for i, r in enumerate(a['parts'])]
sample = random.sample(rows, 40)
out = []
for cat, i, r in sample:
    t = open(os.path.join(rawdir, cat + '.html'), encoding='utf-8', errors='replace').read()
    sku = r['partNo'].replace('-', '')
    if sku.endswith('00') and len(sku) == 12 and sku not in t: sku = sku[:-2]
    m = re.search(r'"sku":"%s"' % re.escape(sku), t)
    names = set(re.findall(r'"name":"([^"]{2,80})","sku":"%s"' % re.escape(sku), t)) | set(re.findall(r'"sku":"%s"[^{}]{0,400}?"name":"([^"]{2,80})"' % re.escape(sku), t))
    names |= set(re.findall(r'href="/[^"]*_%s/"><h3[^>]*title="([^"]{2,80})"' % sku.lower(), t))
    names |= set(re.findall(r'_%s/"><img[^>]*alt="([^"]{2,80})"' % sku.lower(), t))
    ok = any(r['name'].replace(' ','').upper()[:12] in n.replace(' ','').upper() for n in names)
    out.append(dict(asm=cat, idx=i, ref=r['ref'], partNo=r['partNo'], name=r['name'], qty=r['qty'], cmsnl_names=sorted(names)[:3], name_ok=ok))
    print(cat, r['ref'], r['partNo'], r['name'][:30], r['qty'], '|', sorted(names)[:2], ok)
json.dump(out, open(sys.argv[2], 'w'), indent=1)
