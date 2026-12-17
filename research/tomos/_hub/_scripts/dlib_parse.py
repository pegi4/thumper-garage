import sys,re,html
s=open(sys.argv[1],encoding='utf-8',errors='replace').read()
# find result blocks: look for details links with titles
for m in re.finditer(r'href="(/details/URN:NBN:SI:[A-Z]+-[A-Z0-9]+)[^"]*"[^>]*>(.*?)</a>',s,re.S):
    t=re.sub(r'<[^>]+>','',m.group(2)); t=html.unescape(' '.join(t.split()))
    if t: print(m.group(1),'|',t[:150])
m=re.search(r'([\d\.]+)\s*(zadetkov|results|zadetki)',s)
print('COUNT',m.group(0) if m else None)
