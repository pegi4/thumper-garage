import sys,re,html,os,json
out=[]
for f in sorted(os.listdir(sys.argv[1])):
    s=open(os.path.join(sys.argv[1],f),encoding='utf-8',errors='replace').read()
    t=re.sub(r'<script.*?</script>|<style.*?</style>','',s,flags=re.S)
    t=html.unescape(re.sub(r'<[^>]+>','\n',t))
    L=[l.strip() for l in t.split('\n') if l.strip()]
    def after(k):
        for i,l in enumerate(L):
            if l==k and i+1<len(L): return L[i+1]
    title=None
    for i,l in enumerate(L):
        if l=='Kopiraj': title=L[i+2] if L[i+1]=='-->' else L[i+1]
    files=[l for l in L if re.match(r'\d+\. (PDF|TXT|JPG|ZIP)',l)]
    streams=sorted(set(re.findall(r'stream/(URN:NBN:SI:[^/]+/[0-9a-f-]+/(?:PDF|TEXT|JPG))',s)))
    d=dict(id=f[:-5],title=title,year=after('Leto'),vir=after('Vir'),izvor=after('Izvor'),avtor=after('Avtor'),
           zalozba=after('Založnik'),opis=after('Opis'),kljucne=after('Ključne besede'),access=('Prost dostop' in L),files=files,streams=streams)
    out.append(d)
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
for d in out: print(d['id'],'|',d['title'],'|',d['year'],'|',d['vir'],'|',(d['izvor'] or '')[:40],'|',d['files'])
