import sys,re,html,os,json
out=[]
for f in sorted(sys.argv[1:]):
    s=open(f,encoding='utf-8',errors='replace').read()
    def m(p):
        x=re.search(p,s,re.S); return html.unescape(re.sub('<[^>]+>','',x.group(1))).strip() if x else None
    title=m(r'<meta property="og:title" content="([^"]+)"')
    desc=m(r'<meta property="og:description" content="([^"]*)"')
    lic=re.search(r'href="(https?://creativecommons.org/[^"]+)"',s)
    url=m(r'<meta property="og:url" content="([^"]+)"')
    dur=re.search(r'(\d+:\d+(?:\.\d+)?)\s*</',s)
    tags=re.findall(r'href="/browse/tags/([^/"]+)/',s)
    out.append(dict(file=os.path.basename(f),title=title,url=url,licence=lic.group(1) if lic else None,desc=(desc or '')[:300],tags=sorted(set(tags))[:15]))
json.dump(out,open('freesound_tomos_index.json','w'),indent=1,ensure_ascii=False)
for o in out: print(o['url'],'|',o['title'],'|',o['licence'],'|',o['desc'][:140])
