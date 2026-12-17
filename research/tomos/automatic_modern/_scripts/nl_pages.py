#!/usr/bin/env python3
"""Extract model name, spec block, description text and image URLs from Wayback tomos.nl model pages.
Run: python3 -I _scripts/nl_pages.py <family_dir>   (reads raw/tomos-nl/*.html; data only, nothing executed)
Writes _work/nl_pages.json
"""
import glob, html, json, os, re, sys

FAM = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
KEYS = ['Koeling', 'Tankinhoud', 'Remsysteem', 'Startsysteem', 'Snelheid', 'Bandenmaat', 'Gewicht', 'Prijs',
        'Kleuren', 'Kleur', 'Motor', 'Cilinderinhoud', 'Vermogen', 'Zithoogte', 'Wielbasis', 'Lengte', 'Versnelling',
        'Inhoud olietank', 'Olietank', 'Smering', 'Vering', 'Remmen', 'Banden', 'Verbruik', 'Maximum snelheid']


def text_of(h):
    h = re.sub(r'<script.*?</script>|<style.*?</style>|<!--.*?-->', ' ', h, flags=re.S)
    h = re.sub(r'<br\s*/?>|</p>|</div>|</td>|</tr>|</li>|</h\d>', '\n', h, flags=re.I)
    h = re.sub(r'<[^>]+>', ' ', h)
    h = html.unescape(h).replace('\xa0', ' ')
    lines = [re.sub(r'[ \t]+', ' ', l).strip() for l in h.splitlines()]
    return [l for l in lines if l]


out = []
for f in sorted(glob.glob(os.path.join(FAM, 'raw/tomos-nl/*.html'))):
    b = os.path.basename(f)
    m = re.match(r'(.+)_(\d{14})\.html$', b)
    if not m:
        continue
    raw = open(f, encoding='utf-8', errors='replace').read()
    if len(raw) < 1000:
        continue
    lines = text_of(raw)
    spec = {}
    for i, l in enumerate(lines):
        k = l.rstrip(':').strip()
        if l.endswith(':') and k in KEYS and i + 1 < len(lines):
            spec[k] = lines[i + 1]
    desc = max((l for l in lines if len(l) > 120), key=len, default='')
    imgs = sorted(set(re.findall(r'src="(/upload/[^"]+\.(?:jpg|png|gif))"', raw)))
    title = re.search(r'<title>(.*?)</title>', raw, re.S)
    out.append({'slug': m.group(1), 'timestamp': m.group(2), 'file': 'raw/tomos-nl/' + b,
                'wayback': f'https://web.archive.org/web/{m.group(2)}/http://www.tomos.nl/pages/model/{m.group(1)}',
                'title': html.unescape(title.group(1).strip()) if title else None,
                'spec': spec, 'description': desc, 'images': imgs})
json.dump(out, open(os.path.join(FAM, '_work/nl_pages.json'), 'w'), ensure_ascii=False, indent=1)
for r in out:
    print(r['slug'], r['timestamp'], json.dumps(r['spec'], ensure_ascii=False))
    print('    ', r['description'][:600])
    print('    imgs', r['images'][:4])
