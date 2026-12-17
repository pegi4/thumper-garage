#!/usr/bin/env python3
"""Extract the positioned text layer + background-image URL from one saved ManualsLib page (untrusted HTML).

Usage: python3 -I ml_extract.py <page.html> <out.json> <pageno>
Writes {"page": n, "bg": url, "w":.., "h":.., "lines": [[left, top, size, text], ...], "text": "..."}
"""
import html
import json
import re
import sys


def main(src, dst, pageno):
    s = open(src, encoding="utf-8", errors="replace").read()
    title = re.search(r"<title>(.*?)</title>", s, re.S)
    bg = re.search(r"background:\s*url\(([^)]+_bg\.[a-z]+)\)", s)
    wh = re.search(r"div\.pdf\s*\{[^}]*width:\s*(\d+)px;[^}]*height:\s*(\d+)px", s, re.S)
    start = s.find('<div class="pdf"')
    end = s.find("</script>", start)
    block = s[start:end] if start >= 0 else ""
    lines = []
    for m in re.finditer(r'<div style="left:(-?\d+)px;top:(-?\d+)px;font-size:(\d+)px;">(.*?)</div>', block, re.S):
        t = html.unescape(re.sub(r"<[^>]+>", "", m.group(4))).strip()
        if t:
            lines.append([int(m.group(1)), int(m.group(2)), int(m.group(3)), t])
    # reading order: by top then left
    rows = {}
    for l, t, fs, txt in sorted(lines, key=lambda x: (x[1], x[0])):
        key = round(t / 6)
        rows.setdefault(key, []).append((l, txt))
    text = "\n".join("  ".join(x[1] for x in sorted(v)) for k, v in sorted(rows.items()))
    out = {
        "page": int(pageno),
        "title": html.unescape(title.group(1)).strip() if title else None,
        "bg": ("https:" + bg.group(1)) if bg and bg.group(1).startswith("//") else (bg.group(1) if bg else None),
        "w": int(wh.group(1)) if wh else None,
        "h": int(wh.group(2)) if wh else None,
        "lines": lines,
        "text": text,
    }
    json.dump(out, open(dst, "w"), ensure_ascii=False)


if __name__ == "__main__":
    main(*sys.argv[1:4])
