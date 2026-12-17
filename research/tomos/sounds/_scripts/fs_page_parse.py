# Parse a saved Freesound sound page (untrusted; read only). Prints id, licence, duration, sr, type, description.
import sys, re, html
for fn in sys.argv[1:]:
    t = open(fn, encoding='utf-8', errors='replace').read()
    sid = re.search(r'fs_(\d+)', fn).group(1)
    lic = re.search(r'href="(https?://creativecommons.org/[^"]+)"', t)
    title = re.search(r'<title>([^<]*)</title>', t)
    desc = re.search(r'id="soundDescriptionSection"[^>]*>(.*?)</div>', t, re.S)
    d = re.sub(r'<[^>]+>', ' ', desc.group(1)) if desc else ''
    d = re.sub(r'\s+', ' ', html.unescape(d)).strip()
    meta = re.findall(r'<dt[^>]*>\s*([^<]+?)\s*</dt>\s*<dd[^>]*>\s*([^<]+?)\s*</dd>', t)
    hq = re.search(r'(https://cdn\.freesound\.org/previews/\d+/\d+_\d+-hq\.mp3)', t)
    lq = re.search(r'(https://cdn\.freesound\.org/previews/\d+/\d+_\d+-lq\.mp3)', t)
    tags = re.findall(r'href="/browse/tags/([^/"]+)/"', t)
    print('==', sid, '|', html.unescape(title.group(1)).strip() if title else '', '|', lic.group(1) if lic else '?')
    print('   meta:', '; '.join(f'{a}={b}' for a, b in meta[:8]))
    print('   tags:', ' '.join(dict.fromkeys(tags))[:200])
    print('   prev:', hq.group(1) if hq else (lq.group(1).replace('-lq', '-hq') if lq else ''))
    print('   desc:', d[:700])
