import re,sys,json
parts=json.load(open(sys.argv[1]))
code=sys.argv[3]
s=open(sys.argv[2],encoding='utf-8',errors='replace').read()
live=[]
seen=set()
for m in re.finditer(r'"partCode":"([0-9A-Z]+)","quantity":(\d+),"reference":"([^"]*)"',s):
    k=(m.group(3),m.group(1))
    if k in seen: continue
    seen.add(k); live.append((m.group(3),m.group(1),int(m.group(2))))
asm=[a for a in parts['assemblies'] if a['code']==code][0]
mine={(r['ref'],r['partNoRaw']):r for r in asm['parts']}
ok=bad=0
for ref,pn,q in live:
    r=mine.get((ref,pn))
    if r is None: print('MISSING in parts.json',ref,pn,q); bad+=1
    elif r['qty']!=q: print('QTY MISMATCH',ref,pn,'live',q,'json',r['qty']); bad+=1
    else: ok+=1
livek={(a,b) for a,b,c in live}
for k in mine:
    if k not in livek: print('EXTRA in parts.json',k)
print(code,'live rows',len(live),'match',ok,'problems',bad)
