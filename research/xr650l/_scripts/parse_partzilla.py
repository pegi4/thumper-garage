import sys,re,os,json,glob
D=sys.argv[1]; out={}
for f in sorted(glob.glob(os.path.join(D,'*.html'))):
    h=open(f,encoding='utf-8',errors='replace').read()
    rows=re.findall(r'<td>\s*(\d{3}[A-Z]?|[A-Z]?\d+)\s*</td>\s*<td><a href="/product/honda/([^"]+)" class="ref-link"[^>]*>\s*<strong>(.*?)</strong>',h,re.S)
    if not rows:
        rows2=re.findall(r'<td>\s*([0-9A-Z]{1,4})\s*</td>\s*<td>\s*<button onclick="sendEventToFusion\(\'click\', \'[^\']*\', \'product/honda/([^\']+)\'[^>]*>\s*<strong>(.*?)</strong>',h,re.S)
        rows=[(a,b,re.sub(r'<[^>]+>',' ',c)) for a,b,c in rows2]
    imgs=re.findall(r'(https?://[^"\']*(?:cdn|images?)[^"\']*\.(?:gif|png|jpg))',h)
    imgs=[i for i in imgs if 'cdn.partzilla.com' in i]
    if rows:
        out[os.path.basename(f)[:-5]]={'rows':[{'ref':r[0],'partNo':r[1],'name':re.sub(r'\s+',' ',r[2]).strip()} for r in rows],'imgs':sorted(set(imgs))[:3]}
json.dump(out,open(sys.argv[2],'w'),indent=1)
for k,v in out.items(): print(k,len(v['rows']),v['imgs'][:1])
