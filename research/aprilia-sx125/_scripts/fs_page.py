#!/usr/bin/env python3
"""Summarise saved Freesound sound pages (untrusted HTML read as text). Usage: python3 -I fs_page.py file..."""
import re, sys, html
for f in sys.argv[1:]:
    t = open(f, encoding='utf-8', errors='replace').read()
    s = re.sub(r'<script.*?</script>|<style.*?</style>', '', t, flags=re.S)
    s = re.sub(r'<[^>]+>', '\n', s); s = re.sub(r'\n\s*\n+', '\n', html.unescape(s))
    lines = [l.strip() for l in s.split('\n') if l.strip()]
    title = lines[0] if lines else ''
    try:
        i = lines.index('Random sound'); j = lines.index('Comments') if 'Comments' in lines else len(lines)
    except ValueError:
        i, j = 0, 60
    body = lines[i+10:j]
    lic = [l for l in lines if l.startswith('Creative Commons') or l.startswith('Attribution')][:2]
    print('===', f); print(title); print(' | '.join(body)[:1200]); print('LICENCE:', lic)
