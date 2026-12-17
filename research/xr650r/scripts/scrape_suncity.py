# Scrape Sun City Motorcycles (Honda Australia fiche) XR650R assemblies for given years.
import sys, os, re, json, html, time, subprocess
BASE="https://shop.suncitymotorcycles.com.au"
UA="Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
R="/home/pegi4/Documents/motors3d/research/xr650r"
def get(url, out):
    if not os.path.exists(out) or os.path.getsize(out)<1000:
        subprocess.run(["curl","-sL","-A",UA,"-o",out,url],check=False)
        time.sleep(0.4)
    return open(out,encoding="utf-8",errors="replace").read()
def clean(x): return html.unescape(re.sub(r'<[^>]+>','',x)).strip()
def scrape(year, dl_images):
    raw=f"{R}/raw/suncity-fiche-{year}"; os.makedirs(raw,exist_ok=True)
    idx=get(f"{BASE}/partFinder/fiche/honda-motorcycles/{year}/xr650r/frame-body", f"{raw}/frame-body.html")
    slugs=sorted(set(re.findall(rf'href="/partFinder/fiche/honda-motorcycles/{year}/xr650r/([^"#]+)#content"',idx)))
    # names
    names=dict(re.findall(rf'href="/partFinder/fiche/honda-motorcycles/{year}/xr650r/([^"#]+)#content"[^>]*>([^<]+)<',idx))
    out=[]
    for slug in slugs:
        url=f"{BASE}/partFinder/fiche/honda-motorcycles/{year}/xr650r/{slug}"
        s=get(url, f"{raw}/{slug}.html")
        m=re.search(r'<img src="(/img/fiche/[^"]+)"',s)
        img=m.group(1) if m else None
        title=re.search(r'<title>([^<]*)',s); title=clean(title.group(1)) if title else slug
        rows=[]
        for tr in re.findall(r'<tr data-line="\d+" data-part="[^"]*">(.*?)</tr>',s,flags=re.S):
            tds=re.findall(r'<td[^>]*>(.*?)</td>',tr,flags=re.S)
            if len(tds)<3: continue
            ref=clean(tds[0]); pn=clean(tds[1]); desc=clean(tds[2])
            qty=clean(tds[4]).lstrip('x') if len(tds)>=8 else ''
            notes=clean(tds[7]) if len(tds)>=8 else ('kit component (no qty listed)' if len(tds)<8 else '')
            rows.append(dict(ref=ref,partNo=pn,name=desc,qty=qty,notes=notes))
        diag=None
        if img and dl_images:
            ext=os.path.splitext(img)[1]
            code=f"{year}_{slug}"
            diag=f"fiche/{code}{ext}"
            p=f"{R}/{diag}"
            if not os.path.exists(p):
                subprocess.run(["curl","-sL","-A",UA,"-o",p,BASE+img]); time.sleep(0.3)
        out.append(dict(slug=slug,name=names.get(slug,slug).strip(),title=title,url=url,image=(BASE+img if img else None),diagram=diag,parts=rows))
        print(year,slug,len(rows),file=sys.stderr)
    json.dump(out,open(f"{R}/scripts/suncity_{year}.json","w"),indent=1)
if __name__=="__main__":
    for y in sys.argv[1:]:
        scrape(int(y), True)
