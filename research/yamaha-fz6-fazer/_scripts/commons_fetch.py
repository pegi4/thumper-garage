# Download selected Wikimedia Commons FZ6 photos (free licences) into references/commons/ with attribution metadata.
# usage: python3 -I commons_fetch.py <commons_info.json> <outdir>
import json,urllib.request,urllib.parse,os,re,time,sys
d=json.load(open(sys.argv[1])); out=sys.argv[2]
keep=["File:2005 Yamaha FZ6.jpg","File:Yamaha Fz 6 2004.jpg","File:Yamaha-fz6-rj07.jpg","File:Fz6.jpg","File:2005 Yamaha FZ6 motorcycle getting maintained (HPIM0733).jpg","File:2007 FZ6 by NR.jpg","File:2009-02-10 2008 Yamaha FZ6 on stand.jpg","File:2005 FZ6N by SG.jpg","File:Fz6n2005dnmb.jpg","File:Yamaha FZ6.jpg","File:2008 Yamaha FZ6 rear with North Carolina 30-day tag.jpg"]
UA='ThumperGarageResearch/1.0 (offline reference collection; contact via project maintainer)'
meta=[]
for x in d:
    if x['title'] not in keep: continue
    u=x['url'].split('?')[0]; name=u.rsplit('/',1)[1]
    if x['w']>1920:
        p=u.split('/commons/'); u=p[0]+'/commons/thumb/'+p[1]+'/1920px-'+name
    fn=re.sub(r'[^A-Za-z0-9._-]+','_',urllib.parse.unquote(name)); path=os.path.join(out,fn)
    for attempt in range(4):
        if os.path.exists(path): break
        try:
            b=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':UA}),timeout=60).read()
            open(path,'wb').write(b)
        except Exception as e:
            print('ERR',fn,e,flush=True); time.sleep(60*(attempt+1))
        time.sleep(15)
    x['localFile']='references/commons/'+fn if os.path.exists(path) else None; x['downloadedUrl']=u
    x['artist']=re.sub(r'<[^>]+>','',x['artist']).strip(); x['desc']=re.sub(r'<[^>]+>','',x['desc']).strip()
    meta.append(x); print(fn, os.path.exists(path), flush=True)
json.dump(meta,open(os.path.join(out,'ATTRIBUTION.json'),'w'),indent=1,ensure_ascii=False)
