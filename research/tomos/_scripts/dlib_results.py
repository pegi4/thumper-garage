#!/usr/bin/env python3
"""List items (URN, title, year, type) from a saved dlib.si results page. Run with python3 -I.
usage: dlib_results.py <results.html> [...]
"""
import html
import re
import sys

seen = set()
for path in sys.argv[1:]:
    t = open(path, encoding="utf-8", errors="replace").read()
    # split on result blocks keyed by a details link
    for m in re.finditer(r'href="[^"]*details/(URN:NBN:SI:[A-Z]+-[A-Z0-9]+)[^"]*"[^>]*>(.*?)</a>', t, flags=re.S):
        urn, inner = m.group(1), m.group(2)
        title = html.unescape(re.sub(r"<[^>]+>", " ", inner))
        title = re.sub(r"\s+", " ", title).strip()
        if not title or (urn, title) in seen:
            continue
        seen.add((urn, title))
        ctx = t[m.end(): m.end() + 1500]
        ctx = html.unescape(re.sub(r"<[^>]+>", " ", ctx))
        ctx = re.sub(r"\s+", " ", ctx)
        yr = re.search(r"\b(19[4-9]\d|20[0-2]\d)\b", ctx)
        print(f"{urn}\t{title[:110]}\t{yr.group(1) if yr else ''}\t{ctx[:140]}")
