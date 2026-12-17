import re, json, sys, random
base='/home/pegi4/Documents/motors3d/research/nx650/'
P=json.load(open(base+'parts.json'))
codes=sys.argv[1:]
random.seed(7)
res=[]
for c in codes:
    h=open(base+'raw/verify-cmsnl-refetch/%s.html'%c,encoding='utf-8',errors='replace').read()
    live={}
    for m in re.finditer(r'"partCode":"([0-9A-Z]+)","quantity":(\d+),"reference":"([^"]*)"',h):
        live.setdefault(m.group(1),[]).append((m.group(3),int(m.group(2))))
    names={}
    for m in re.finditer(r'id="product-([0-9A-Z]+)".{0,3000}?<h3[^>]*title="([^"]*)"',h,re.S):
        names[m.group(1)]=m.group(2)
    asm=[a for a in P['assemblies'] if a['code']==c][0]
    rows=asm['parts']
    pick=random.sample(rows,min(5,len(rows)))
    for r in pick:
        pc=r['partNo'].replace('-','')
        L=live.get(pc)
        ok = L is not None and any(ref==r['ref'] and q==r['qty'] for ref,q in L)
        nm=names.get(pc,'?').replace('&amp;','&')
        nameok = nm=='?' or nm.startswith(r['name'][:12].strip()) or r['name'][:12].strip() in nm
        res.append(dict(asm=c,ref=r['ref'],partNo=r['partNo'],name=r['name'],qty=r['qty'],live=L,liveName=nm,match=bool(ok and nameok)))
        # tag in parts.json
        r['verified']=bool(ok and nameok)
        r['verifiedNote']='re-fetched cmsnl page 2026-12-16 (raw/verify-cmsnl-refetch/%s.html): live ref/qty=%s name=%s'%(c,L,nm)
    print(c,'live parts',len(live),'json rows',len(rows), 'live-not-in-json',sorted(set(live)-{x['partNo'].replace('-','') for x in rows})[:10], 'json-not-live', sorted({x['partNo'].replace('-','') for x in rows}-set(live))[:10])
for x in res: print(('OK ' if x['match'] else 'BAD'),x['asm'],x['ref'],x['partNo'],x['name'],x['qty'],'| live',x['live'],x['liveName'])
print(sum(x['match'] for x in res),'/',len(res))
if '--write' in open('/proc/self/cmdline').read(): pass
json.dump(res,open(base+'_scripts/verify/bom_check_result.json','w'),indent=1)
json.dump(P,open(base+'_scripts/verify/parts_tagged.json','w'),indent=1,ensure_ascii=False)
