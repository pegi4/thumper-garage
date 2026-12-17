#!/usr/bin/env python3
"""Strip an untrusted HTML file to plain text. Usage: python3 -I html2text.py in.html out.txt"""
import html, re, sys
t = open(sys.argv[1], encoding='utf-8', errors='replace').read()
t = re.sub(r'(?is)<(script|style|noscript)[^>]*>.*?</\1>', ' ', t)
t = re.sub(r'(?i)<br\s*/?>|</p>|</li>|</h\d>|</tr>|</div>', '\n', t)
t = re.sub(r'<[^>]+>', ' ', t)
t = html.unescape(t)
t = '\n'.join(re.sub(r'[ \t\xa0]+', ' ', l).strip() for l in t.split('\n'))
t = re.sub(r'\n{3,}', '\n\n', t)
open(sys.argv[2], 'w').write(t)
