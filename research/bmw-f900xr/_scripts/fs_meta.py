import re,sys,html,json,glob,os
out={}
for p in sorted(glob.glob(os.path.join(sys.argv[1],'raw/sounds/fs-*/page.html'))):
    s=open(p,errors='replace').read()
    g=lambda pat: (lambda m: html.unescape(m.group(1)).strip() if m else None)(re.search(pat,s,re.S))
    i=p.split('fs-')[1].split('/')[0]
    out[i]=dict(title=g(r'<meta property="og:title" content="([^"]*)"'), author=g(r'<meta property="og:audio:artist" content="([^"]*)"') or g(r'/people/([^/"]+)/'),
        licence=g(r'(creativecommons\.org/[a-z/.0-9-]+)'), desc=(g(r'<meta property="og:description" content="([^"]*)"') or '')[:300],
        url=g(r'<meta property="og:url" content="([^"]*)"'), dur=g(r'Duration</dt>\s*<dd[^>]*>([^<]*)'), sr=g(r'Samplerate</dt>\s*<dd[^>]*>([^<]*)'),
        type=g(r'Type</dt>\s*<dd[^>]*>([^<]*)'), tags=re.findall(r'/browse/tags/([a-z0-9-]+)/',s)[:15])
print(json.dumps(out,indent=1,ensure_ascii=False))
