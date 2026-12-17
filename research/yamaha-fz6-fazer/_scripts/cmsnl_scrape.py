# Adapted from research/xr650l/_scripts/cmsnl_scrape.py. usage: python3 -I cmsnl_scrape.py <modelslug> <rawdir> <outjson> <fichedir or - for none> <prefix>
import json,sys,re,os,time,urllib.request,urllib.parse
slug,rawdir,outjson,fichedir,prefix=sys.argv[1:6]
UA="Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
def get(url,binary=False):
    for i in range(3):
        try:
            req=urllib.request.Request(url,headers={'User-Agent':UA})
            with urllib.request.urlopen(req,timeout=60) as r:
                b=r.read()
            return b if binary else b.decode('utf-8','replace')
        except Exception as e:
            print('ERR',url,e,file=sys.stderr); time.sleep(5)
    return None
def nd(html):
    m=re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>',html,re.S)
    return json.loads(m.group(1))
base=f"https://www.cmsnl.com/{slug}/partslist/"
os.makedirs(rawdir,exist_ok=True)
if fichedir!='-': os.makedirs(fichedir,exist_ok=True)
idx=get(base); open(os.path.join(rawdir,'index.html'),'w').write(idx)
d=nd(idx); blocks=[e['node'] for e in d['props']['pageProps']['parts']]
out={'slug':slug,'indexUrl':base,'blocks':[]}
for b in blocks:
    code=b['blockCode']
    url=base+urllib.parse.quote(code)+'.html'
    fn=re.sub(r'\s+','_',code)
    html=get(url)
    if not html: continue
    open(os.path.join(rawdir,fn+'.html'),'w').write(html)
    try: dd=nd(html)
    except Exception as e: print('noNEXT',code,file=sys.stderr); continue
    ap=dd['props']['pageProps'].get('__APOLLO_STATE__',{})
    prods={}
    for k,v in ap.items():
        if k.startswith('Product:'):
            sup=(v.get('displayAttributes') or {}).get('supersession')
            prods[v['sku']]={'name':v['name'],'supersededBy':sup['sku'] if sup else None,'supName':sup['name'] if sup else None}
    refs=[]
    rq=ap.get('ROOT_QUERY',{})
    for k,v in rq.items():
        if k.startswith('getCMSPartBlockListing'):
            for e in v['edges']:
                refs=e['node'].get('partReferences') or []
    imgs=re.findall(r'src="(https://images\.cmsnl\.com/img/partslists/[^"]+)"',html)
    img=imgs[0] if imgs else None
    local=None
    if img and fichedir!='-':
        ext=os.path.splitext(img)[1]
        namepart=re.sub(r'[^A-Za-z0-9]+','-',b['description']).strip('-')
        local=f"{prefix}{fn}_{namepart}{ext}"
        if not os.path.exists(os.path.join(fichedir,local)):
            bb=get(img,True)
            if bb: open(os.path.join(fichedir,local),'wb').write(bb)
        time.sleep(1)
    rows=[]
    for r in refs:
        pc=r['partCode']; p=prods.get(pc,{})
        rows.append({'ref':r['reference'],'seq':r['sequence'],'partNo':pc,'name':p.get('name'),'qty':r['quantity'],
                     'serialFrom':r.get('serialNumberFrom'),'serialTo':r.get('serialNumberTo'),'notes':r.get('notes'),
                     'supersededBy':p.get('supersededBy')})
    out['blocks'].append({'code':code,'name':b['description'],'group':b.get('assemblygroup'),'url':url,'diagramUrl':img,'diagram':local,'parts':rows})
    print(code,b['description'],len(rows),file=sys.stderr)
    time.sleep(1)
json.dump(out,open(outjson,'w'),indent=1)
