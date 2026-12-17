#!/usr/bin/env python3
"""html -> plain text (data only). usage: python3 -I html2txt.py in.html > out.txt"""
import html, re, sys
t = open(sys.argv[1], encoding='utf-8', errors='replace').read()
t = re.sub(r'<script.*?</script>|<style.*?</style>|<!--.*?-->', ' ', t, flags=re.S | re.I)
t = re.sub(r'<br\s*/?>|</p>|</div>|</td>|</tr>|</li>|</h\d>|</th>', '\n', t, flags=re.I)
t = re.sub(r'<td[^>]*>|<th[^>]*>', ' | ', t, flags=re.I)
t = re.sub(r'<[^>]+>', ' ', t)
t = html.unescape(t).replace('\xa0', ' ')
lines = [re.sub(r'[ \t]+', ' ', l).strip() for l in t.splitlines()]
print('\n'.join(l for l in lines if l and l != '|'))
