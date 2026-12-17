# Scrape bike-parts-suz.com fiche pages: parse rows (ref, part no, name, alt name) and diagram image URL.
import re, html, json, sys, os, subprocess, time
UA="Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
BASE="https://www.bike-parts-suz.com"
def fetch(url, out):
    if not os.path.exists(out) or os.path.getsize(out) < 10000:
        subprocess.run(["curl","-sL","-A",UA,"-o",out,url],check=False)
        time.sleep(0.7)
    return open(out,encoding='utf-8',errors='replace').read()

def parse(s):
    img = re.search(r'id="img_microfiche_img"[^>]*src="([^"]+)"', s)
    title = re.search(r'<h1[^>]*titre_cat[^>]*>\s*([^<]+)</h1>', s)
    rows=[]
    blocks = s.split('itemtype="http://schema.org/Product">')[1:]
    for b in blocks:
        ref = re.search(r'ref-libelle[^"]*">([^<]*)</span>', b)
        name = re.search(r'itemprop="name">\s*([^<]*?)\s*</span>', b)
        pn = re.search(r'JS_ref_link[^"]*">\s*([0-9A-Z\-]+)\s*</span>', b)
        alt = re.search(r'name="libelle_piece" value="([^"]*)"', b)
        desc = re.search(r'<meta itemprop="description" content="The spare ([^"]*?) part number', b)
        price = re.search(r'itemprop="price" content="([^"]*)"', b)
        notavail = 'Not available' in b[:6000]
        rem = re.findall(r'class="[^"]*(?:remarque|info_parts|small)[^"]*"[^>]*>([^<]{2,200})<', b)
        if not pn: continue
        rows.append(dict(ref=ref.group(1).strip() if ref else None,
                         partNo=pn.group(1).strip(),
                         name=html.unescape(name.group(1)).strip() if name else None,
                         catalogueName=html.unescape(alt.group(1)).split('<br/>')[0].strip() if alt else (html.unescape(desc.group(1)) if desc else None),
                         priceGBP=price.group(1) if price else None,
                         extra=[html.unescape(r).strip() for r in rem if r.strip()]))
    return (img.group(1) if img else None, html.unescape(title.group(1)).strip() if title else None, rows)

if __name__=="__main__":
    idx_url, workdir, outjson = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(workdir, exist_ok=True)
    s = fetch(idx_url, os.path.join(workdir,"index.html"))
    path = idx_url.replace(BASE,"")
    prefix = path.rsplit('/',1)[0]
    links = sorted(set(re.findall(r'href="('+re.escape(prefix)+r'/[A-Z\-]+/[^"]+)"', s)))
    res=[]
    for l in links:
        parts=l.split('/')
        cat, asm = parts[-6], parts[-5]
        fn=os.path.join(workdir, f"{cat}__{asm}.html")
        p = fetch(BASE+l, fn)
        img,title,rows = parse(p)
        res.append(dict(category=cat, assembly=asm, url=BASE+l, image=(BASE+img) if img else None, title=title, rows=rows))
        print(cat, asm, len(rows), file=sys.stderr)
    json.dump(res, open(outjson,'w'), indent=1)
