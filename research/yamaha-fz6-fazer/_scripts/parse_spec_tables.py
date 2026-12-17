# Parse Yamaha service-manual SPEC tables ("Item / Standard / Limit") from pdftotext -layout output.
# usage: python3 -I parse_spec_tables.py <sm.txt> <first_pdf_page> <last_pdf_page> <out.json>
# Output rows: {section, path[], item, standard, limit, pdfPage, printedPage, raw[]}
import sys,re,json,statistics
txt=open(sys.argv[1],encoding='utf-8',errors='replace').read()
pages=txt.split('\f'); a,b=int(sys.argv[2]),int(sys.argv[3])
LIMTOK=('SSS','•••','• • •')
def segs(l):
    return [(m.start(),m.group(0).strip()) for m in re.finditer(r'\S(?:.*?\S)?(?=\s{2,}|\s*$)',l)]
rows=[]
for pi in range(a,b+1):
    pg=pages[pi-1]; lines=pg.split('\n')
    printed=None
    for l in lines[::-1]:
        if re.match(r'^\s*\d{1,2}-\d{1,2}\s*$',l) or re.match(r'^\s*\d{1,3}\s*$',l): printed=l.strip();break
    sec=None
    for l in lines[:4]:
        m=re.search(r'(GENERAL|ENGINE|CHASSIS|ELECTRICAL) SPECIFICATIONS',l)
        if m: sec=m.group(1).lower(); break
    xs=[];Ls=[]
    hdr=None
    for i,l in enumerate(lines):
        if re.search(r'\bItem\b',l) and 'Standard' in l and 'Limit' in l: hdr=i; break
    if hdr is None: continue
    for l in lines[hdr+1:]:
        s=segs(l)
        for x,t in s:
            if t in LIMTOK or t.startswith('SSS'): Ls.append(x)
        if len(s)>=3 and s[-1][1] in LIMTOK and s[0][0]<30: xs.append(s[1][0])
    if not Ls or not xs: continue
    mx=max(Ls); L=min(x for x in Ls if x>=mx-12)
    med=statistics.median(xs); S=min(x for x in xs if abs(x-med)<=10)
    stack=[];last=None
    for l in lines[hdr+1:]:
        if not l.strip() or re.match(r'^\s*\d{1,2}-\d{1,2}\s*$',l): continue
        s=segs(l)
        it=[(x,t) for x,t in s if x<S-2]; st=[t for x,t in s if S-2<=x<L-3]; li=[t for x,t in s if x>=L-3]
        item=' '.join(t for x,t in it); ind=it[0][0] if it else None
        std=' '.join(st); lim=' '.join(li)
        if item and not std and not lim:
            if last and last['_ind']==ind and item[:1].islower():
                last['item']+=' '+item; last['raw'].append(l.rstrip()); continue
            while stack and stack[-1][0]>=ind: stack.pop()
            stack.append((ind,item)); continue
        if not item and (std or lim) and last:
            if std: last['standard']+=' '+std
            if lim: last['limit']=(last['limit']+' '+lim).strip()
            last['raw'].append(l.rstrip()); continue
        if item and last and ind==last['_ind'] and (last['item'].endswith('-') or item[:1].islower()) and (not std or std.startswith('(')):
            last['item']+=('' if last['item'].endswith('-') else ' ')+item
            if std: last['standard']+=' '+std
            if lim: last['limit']=(last['limit']+' '+lim).strip()
            last['raw'].append(l.rstrip()); continue
        if item:
            while stack and stack[-1][0]>=ind: stack.pop()
            last={'section':sec,'path':[t for _,t in stack],'item':item,'standard':std,'limit':lim,'pdfPage':pi,'printedPage':printed,'_ind':ind,'raw':[l.rstrip()]}
            rows.append(last)
for r in rows:
    r.pop('_ind',None)
    for k in ('standard','limit'):
        v=r[k].replace(' X ',' – ').replace('~','–')
        v=re.sub(r'(?:\bSSS\b|•••|• • •)','',v)
        v=re.sub(r'\s+',' ',v).strip()
        if v in ('SSS','•••','• • •',''): v=None
        r[k]=v
json.dump(rows,open(sys.argv[4],'w'),indent=1,ensure_ascii=False)
print(len(rows),'rows')
