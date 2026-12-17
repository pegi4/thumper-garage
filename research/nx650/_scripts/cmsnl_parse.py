# Parse a saved CMSNL partslist assembly HTML page -> JSON (refs, part numbers, names, qty, diagram image url)
import sys, re, json, html
def parse(path):
    t = open(path, encoding='utf-8', errors='replace').read()
    # unescape the embedded JSON-in-JS quoting
    u = t.replace('\\"', '"')
    out = {}
    m = re.search(r'"blockId":"([^"]+)","catalogId":(\d+),"description":"([^"]*)","imageName":"([^"]*)"', u)
    if m:
        out['blockId'], out['catalogId'], out['assembly'], out['imageName'] = m.group(1), m.group(2), m.group(3), m.group(4)
    img = re.search(r'https://images\.cmsnl\.com/img/partslists/[^"\s]+?_big[^"\s]+?\.(?:gif|png|jpg)', t)
    out['diagram_url'] = img.group(0) if img else None
    names = {}
    for pm in re.finditer(r'"__typename":"Product","id":"[^"]+","name":"([^"]*)","url":"[^"]*","sku":"([^"]+)"', u):
        names.setdefault(pm.group(2), html.unescape(pm.group(1)))
    refs = []
    seen = set()
    pr = re.search(r'"partReferences":\[(.*?)\]\}', u, re.S)
    if pr:
        for r in re.finditer(r'\{"__typename":"fieldcollection_CMSPartBlockList","hotspots":[^,]*,"partCode":"([^"]+)","quantity":([^,]+),"reference":"([^"]*)","sequence":(\d+),"serialNumberFrom":"([^"]*)","serialNumberTo":([^,]+),"notes":"([^"]*)"\}', pr.group(1)):
            code = r.group(1)
            pn = code[:5] + '-' + code[5:8] + '-' + code[8:] if len(code) >= 10 else code
            key = (r.group(3), code, r.group(4))
            if key in seen: continue
            seen.add(key)
            refs.append({'ref': r.group(3), 'part_number': pn, 'part_code': code, 'name': names.get(code), 'qty': r.group(2),
                         'seq': int(r.group(4)), 'serial_from': r.group(5) or None,
                         'serial_to': None if r.group(6) == 'null' else r.group(6).strip('"'), 'notes': r.group(7) or None})
    out['parts'] = refs
    return out
if __name__ == '__main__':
    res = {}
    for p in sys.argv[2:]:
        res[p.split('/')[-1]] = parse(p)
    json.dump(res, open(sys.argv[1], 'w'), indent=1, ensure_ascii=False)
    for k, v in res.items():
        print(k, v.get('assembly'), len(v['parts']), v.get('diagram_url'))
