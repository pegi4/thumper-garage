# Parse saved Freesound search-result HTML pages (untrusted data; read only).
# Usage: python3 -I fs_search_parse.py <html>...   -> TSV: id query user licence dur_s title | description
import sys, re, html
seen = {}
for fn in sys.argv[1:]:
    t = open(fn, encoding='utf-8', errors='replace').read()
    blocks = t.split('class="bw-search__result"')[1:]
    for b in blocks:
        sid = re.search(r'data-sound-id="(\d+)"', b)
        if not sid: continue
        sid = sid.group(1)
        if sid in seen: continue
        user = re.search(r'data-username="([^"]+)"', b)
        title = re.search(r'data-title="([^"]*)"', b)
        dur = re.search(r'data-duration="([\d.]+)"', b)
        lic = re.search(r'title="License: ([^"]+)"', b)
        desc = re.search(r'overflow-hidden v-spacing-1" title="([^"]*)"', b)
        mp3 = re.search(r'data-mp3="([^"]+)"', b)
        seen[sid] = dict(q=fn.split('/')[-1][2:-5], user=user.group(1) if user else '', title=html.unescape(title.group(1)) if title else '',
                         dur=float(dur.group(1)) if dur else 0, lic=lic.group(1) if lic else '?',
                         desc=html.unescape(html.unescape(desc.group(1)))[:220].replace('\n', ' ') if desc else '', mp3=mp3.group(1) if mp3 else '')
for sid, v in seen.items():
    print(f"{sid}\t{v['q']}\t{v['user']}\t{v['lic']}\t{v['dur']:.1f}\t{v['title'][:70]} | {v['desc']}\t{v['mp3']}")
