import json,re,sys,random
base=sys.argv[1]
P=json.load(open(base+'/parts.json'))
def norm(p): return re.sub(r'[^A-Z0-9]','',p.upper())
def load_cms(path):
    d=json.load(open(path)); m={}
    for b in d['blocks']:
        for r in b['parts']:
            m.setdefault(norm(r['part_number']),[]).append((b['code'],b['title'],r['ref'],r['qty'],r['name']))
    return m
ed=load_cms(base+'/fiche/xr650r-2004-ed/parts.json')
au6=load_cms(base+'/fiche/xr650r-2006-aus/parts.json')
ge=load_cms(base+'/fiche/xr650r-2004-genexport-kph/parts.json')
tot=0;found=0;qmis=[];missing=[]
for a in P['assemblies']:
    for r in a['parts']:
        tot+=1
        k=norm(r['partNo'])
        hit=ed.get(k) or ge.get(k) or au6.get(k)
        if hit:
            found+=1
            qs=[h[3] for h in hit]
            # same-ref match
            same=[h for h in hit if h[2]==r['ref']]
            if same and all(str(h[3])!=str(r['qty']) for h in same): qmis.append((a['code'],a['name'],r['ref'],r['partNo'],r['qty'],[(h[0],h[2],h[3]) for h in same]))
        else: missing.append((a['code'],a['name'],r['ref'],r['partNo'],r['name'],r.get('years')))
print('rows',tot,'found in cmsnl 2004ED/2004GE/2006AUS',found)
print('qty mismatches',len(qmis))
for q in qmis[:40]: print(' ',q)
print('not found',len(missing))
for m in missing[:60]: print(' ',m)
