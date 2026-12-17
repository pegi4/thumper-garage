# Cross-check: CMSNL scraped fiche vs Yamaha PDF catalogue (same model code). usage: compare_cmsnl_pdf.py <cmsnl.json> <catalogue.json> <model>
import json,sys,re,collections
c=json.load(open(sys.argv[1])); p=json.load(open(sys.argv[2])); model=sys.argv[3]
def norm(pn): return re.sub(r'[^0-9A-Z]','',pn.upper())
def strip00(n): # CMSNL omits '00' colour group? keep raw and variants
    return n
cm=collections.defaultdict(list)
for b in c['blocks']:
    try: fig=int(b['code'])-2
    except: continue
    for r in b['parts']: cm[(fig,r['ref'].lstrip('0'))].append((norm(r['partNo']),r['qty'],r['name']))
pm=collections.defaultdict(list)
for r in p['rows']:
    q=r['qty'].get(model)
    if q is None: continue
    pm[(int(re.match(r'\d+',r['fig']).group(0)),r['ref'])].append((norm(r['partNo']),q,r['desc']))
keys=set(cm)|set(pm); ok=0; bad=[]
for k in sorted(keys):
    a=sorted((x[0],x[1]) for x in cm.get(k,[])); b=sorted((x[0],x[1]) for x in pm.get(k,[]))
    # CMSNL drops trailing '00' colour code sometimes: normalise by removing trailing 00 when len 12
    na=sorted((x[0][:10] if len(x[0])==12 and x[0].endswith('00') else x[0],x[1]) for x in cm.get(k,[]))
    nb=sorted((x[0][:10] if len(x[0])==12 and x[0].endswith('00') else x[0],x[1]) for x in pm.get(k,[]))
    if na==nb: ok+=1
    else: bad.append((k,na,nb))
print('refs equal:',ok,'differ:',len(bad))
for x in bad[:60]: print(x)
