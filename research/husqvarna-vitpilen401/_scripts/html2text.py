#!/usr/bin/env python3
"""Strip a saved (untrusted) HTML page to plain text. Usage: python3 -I html2text.py <in.html> [out.txt]"""
import html, re, sys
s = open(sys.argv[1], encoding='utf-8', errors='replace').read()
s = re.sub(r'<script.*?</script>|<style.*?</style>|<noscript.*?</noscript>', ' ', s, flags=re.S | re.I)
s = re.sub(r'<br\s*/?>|</p>|</div>|</li>|</tr>|</h\d>', '\n', s, flags=re.I)
s = html.unescape(re.sub(r'<[^>]+>', ' ', s))
s = '\n'.join(re.sub(r'[ \t]+', ' ', l).strip() for l in s.split('\n'))
s = re.sub(r'\n{3,}', '\n\n', s)
(open(sys.argv[2], 'w').write(s) if len(sys.argv) > 2 else print(s))
