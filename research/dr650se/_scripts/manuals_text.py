# usage: python3 -I manuals_text.py rawdir out.txt  -- extract pdf2htmlEX page text from manua.ls pages
import re, sys, os, html
d, out = sys.argv[1], sys.argv[2]
with open(out, 'w') as o:
    for fn in sorted(os.listdir(d)):
        if not fn.endswith('.html'): continue
        t = open(os.path.join(d, fn), encoding='utf-8', errors='replace').read()
        m = re.search(r'<div id="pf\w+" class="pf[^>]*data-page-no="(\d+)">(.*?)</div></div></div>\s*</div>', t, re.S)
        i = t.find('id="pf'); j = t.find('viewer-page', i + 10)
        seg = t[i: (t.find('</div></div></div></div>', i) + 24) if i >= 0 else 0]
        lines = re.findall(r'<(h\d|div|p|span)[^>]*class="t [^"]*"[^>]*>(.*?)</\1>', seg, re.S)
        o.write(f'==== PAGE {fn[1:4].lstrip("0")} ====\n')
        for _, x in lines:
            x = html.unescape(re.sub(r'<[^>]+>', '', x))
            o.write(x.strip() + '\n')
        bg = re.findall(r"url\('(/viewer/[^']+bg[^']+)'\)", seg)
        o.write('[bg] ' + ' '.join(bg) + '\n')
