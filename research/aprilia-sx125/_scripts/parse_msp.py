#!/usr/bin/env python3
"""Parse saved motorcyclespareparts.eu assembly pages (untrusted HTML, read as text only).
Usage: python3 -I parse_msp.py <rawdir/msp> <out.json>
Output: {variantSlug: {assemblySlug: {title, listId, diagram, mapAreas:[{ref,shape,coords}], rows:[...]}}}"""
import html, json, os, re, sys
raw, out = sys.argv[1], sys.argv[2]
res = {}
row_re = re.compile(r'<tr class="quantity prod-sc-info device-part-row" ref="([^"]*)"(.*?)</tr>', re.S)
def attr(block, name):
    m = re.search(r'%s="([^"]*)"' % re.escape(name), block)
    return html.unescape(m.group(1)) if m else None
for slug in sorted(os.listdir(raw)):
    d = os.path.join(raw, slug)
    if not os.path.isdir(d): continue
    v = {}
    for fn in sorted(os.listdir(d)):
        if not fn.endswith('.html') or fn == 'index.html': continue
        t = open(os.path.join(d, fn), encoding='utf-8', errors='replace').read()
        a = fn[:-5]
        title = re.search(r'<meta itemprop="name" content="([^"]*)" />\s*<meta itemprop="position" content="5"', t)
        diag = sorted(set(re.findall(r'https://static\.motorcyclespareparts\.eu/msp_devices/jpg/[0-9]+/[A-Za-z0-9_()\-]+\.jpg', t)))
        n = re.search(r'There are (\d+) parts belonging', t)
        areas = []
        for m in re.finditer(r'<area([^>]*)>', t):
            s = m.group(1)
            areas.append({'ref': attr(s, 'data-ref') or attr(s, 'ref') or attr(s, 'alt') or attr(s, 'title'),
                          'shape': attr(s, 'shape'), 'coords': attr(s, 'coords')})
        rows = []
        for m in row_re.finditer(t):
            ref, body = m.group(1), m.group(2)
            pn = attr(body, 'data-dl-item-id')
            name = attr(body, 'data-dl-item-category-3')
            qty = attr(body, 'data-dl-quantity')
            price = attr(body, 'data-dl-price')
            desc = re.search(r'<td class="description p-description">(.*?)</td>', body, re.S)
            dtxt = None
            if desc:
                x = re.sub(r'<p class="p-number-visible-mobile">.*?</p>', '', desc.group(1), flags=re.S)
                x = re.sub(r'<[^>]+>', ' ', x); dtxt = re.sub(r'\s+', ' ', html.unescape(x)).strip()
            unavailable = 'no longer available' in body.lower() or 'not available' in body.lower()
            rows.append({'ref': ref, 'partNo': pn, 'name': dtxt or name, 'qty': int(qty) if qty and qty.isdigit() else qty,
                         'priceEUR': float(price) if price else None, 'unavailable': unavailable})
        # rows without cart (superseded / not sold) may use a different class
        other = re.findall(r'<tr class="([^"]*)" ref="([^"]*)"', t)
        v[a] = {'title': html.unescape(title.group(1)) if title else a, 'listId': attr(t, 'data-dl-item-list-id'),
                'statedPartCount': int(n.group(1)) if n else None, 'diagram': diag, 'mapAreas': areas, 'rows': rows,
                'otherRowClasses': sorted(set(c for c, r in other if 'device-part-row' not in c))}
    res[slug] = v
json.dump(res, open(out, 'w'), indent=1, ensure_ascii=False)
for s, v in res.items():
    print(s, len(v), 'assemblies', sum(len(x['rows']) for x in v.values()), 'rows', sum((x['statedPartCount'] or 0) for x in v.values()), 'stated')
