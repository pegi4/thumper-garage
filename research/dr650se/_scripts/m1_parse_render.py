# Parse DR650SEM1 E24 parts catalogue (2020-5 1st ed.) text + render figure pages to fiche/.
import re, json, subprocess, sys, os
BASE='/home/pegi4/Documents/motors3d/research/dr650se'
PDF=BASE+'/raw/archive-org-suzuki-dr-650-s-se-all-manuals/all_manuals.pdf'
T=open(BASE+'/text/partscat-M1-E24-2020-5-1st.paged.txt',encoding='utf-8',errors='replace').read().replace('\f','')
pages=re.split(r'==== PDF PAGE (\d+) ====\n',T)
hdr=re.compile(r'FIG\.(\d+[A-Z]?) \((\d-[A-Z]-\d+)\) (.+?)\s*(?:Q.TY)?\s*$')
row=re.compile(r'(?:^|\s{2,})(\d{1,3}(?:-\d{1,2})?)\s+(#?)(\d{5}-[0-9A-Z]{5}(?:-[0-9A-Z]{3})?)\s+(\S.*?)\s*$')
figs=[]
render='--render' in sys.argv
for i in range(1,len(pages),2):
    pg=int(pages[i]); body=pages[i+1]
    if not (391<=pg<=446): continue
    cur=None
    for line in body.splitlines():
        m=hdr.search(line)
        if m and cur is None:
            name=re.sub(r'\s+Q.TY.*','',m.group(3)).strip()
            slug=re.sub(r'[^a-z0-9]+','-',name.lower()).strip('-')
            cur=dict(fig=m.group(1),code=m.group(2),title=name,pdf_page=pg,
                     diagram=f"fiche/M1_{m.group(1)}_{m.group(2)}_{slug}.png",parts=[])
            figs.append(cur); continue
        if cur is None: continue
        m=row.search(line)
        if m:
            ref,hashm,pn,rest=m.groups()
            toks=re.split(r'\s{2,}',rest.strip())
            desc=toks[0]; tail=toks[1:]
            qty=None; rem=''
            if tail:
                mq=re.match(r'^(\d{1,3}|AR)(?:\s+(.*))?$',tail[0])
                if mq: qty=mq.group(1); rem=' '.join([mq.group(2) or '']+tail[1:]).strip()
                else: rem=' '.join(tail)
            else:
                mq=re.match(r'^(.*?)\s+(\d{1,3}|AR)$',desc)
                if mq: desc,qty=mq.group(1),mq.group(2)
            # qty glued to description e.g. "BOLT (6X55) 4"
            if qty is None:
                mq=re.match(r'^(.*\S)\s+(\d{1,3})$',desc)
                if mq: desc,qty=mq.group(1),mq.group(2)
            cur['parts'].append(dict(ref=ref,partNo=pn,name=desc.strip(),qty=qty,remarks=rem,hashMark=bool(hashm)))
    if render and cur:
        out=BASE+'/'+cur['diagram'][:-4]
        if not os.path.exists(out+'.png'):
            subprocess.run(['pdftoppm','-r','150','-png','-singlefile','-f',str(pg),'-l',str(pg),PDF,out],check=True)
# merge continuation pages with same fig no.
json.dump(figs,open(sys.argv[1],'w'),indent=1,ensure_ascii=False)
for f in figs: print(f['pdf_page'],f['fig'],f['code'],f['title'],len(f['parts']),sum(1 for p in f['parts'] if p['qty'] is None))
print(len(figs),sum(len(f['parts']) for f in figs))
