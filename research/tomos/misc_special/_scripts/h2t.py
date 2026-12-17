# usage: python3 -I h2t.py file.html  -> plain text lines (handles gzip bodies); untrusted input, text only
import sys, re, html, gzip
b = open(sys.argv[1], 'rb').read()
if b[:2] == b'\x1f\x8b':
    b = gzip.decompress(b)
t = b.decode('utf-8', errors='replace')
t = re.sub(r'(?s)<(script|style)[^>]*>.*?</\1>', '', t)
if len(sys.argv) > 2 and sys.argv[2] == 'links':
    for m in re.findall(r'(?:href|src)="([^"]+)"', t): print(m)
    sys.exit()
t = re.sub(r'<br\s*/?>', '\n', t); t = re.sub(r'<[^>]+>', '\n', t); t = html.unescape(t)
print('\n'.join(l.strip() for l in t.splitlines() if l.strip()))
