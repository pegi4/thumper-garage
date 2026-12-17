# Extract product name, price, dimension lines and short spec text from saved shop pages (untrusted; read only).
import sys, re, html
for fn in sys.argv[1:]:
    t = open(fn, encoding='utf-8', errors='replace').read()
    title = re.search(r'<title>([^<]*)</title>', t)
    txt = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', t, flags=re.S)
    txt = html.unescape(re.sub(r'<[^>]+>', '\n', txt))
    lines = [l.strip() for l in txt.split('\n') if l.strip()]
    keep = [l for l in lines if re.match(r'^[A-H]\s*:\s*\d', l) or re.search(r'(diameter|weight|gewicht|price|€|cc|km/h|rpm|length|lengte|mm\b|homolog|EAN|MPN|Model)', l, re.I)]
    seen = []; [seen.append(k) for k in keep if k not in seen and len(k) < 160]
    print('==', fn, '|', html.unescape(title.group(1)).strip()[:120] if title else '')
    for k in seen[:28]: print('   ', k)
