# Parse a Yamaha parts-catalogue PDF text layer (pdftotext -layout) into structured rows.
# usage: python3 -I parse_catalogue_pdf.py <catalogue.txt> <out.json>
# Row: fig, figTitle, pdfPage, printedPage, ref, partNo (with '-'), desc, qty{modelCode: n}, remarks, isComponent ('.' prefix)
import sys,re,json
txt=open(sys.argv[1],encoding='utf-8',errors='replace').read().replace('\u2013','-').replace('\u2014','-')
pages=txt.split('\f')
PN=r'(?:[0-9A-Z]{3,5}-[0-9A-Z]{5}(?:-[0-9A-Z]{2}){0,2})'
rowre=re.compile(r'^(\s*)(\d{1,3})?(\s+)('+PN+r')(\s+)(.*)$')
figre=re.compile(r'^\s*FIG\.\s*(\d+[A-Z]?)\s+(.+?)\s*$')
hdrre=re.compile(r'(?:DESCRIPTION|DESCRIPCION)\s+((?:[0-9][A-Z0-9]{3}\s+)+)')
rows=[];fig=None;figT=None;cols=None;lastref=None
for pi,pg in enumerate(pages,1):
    lines=pg.split('\n')
    printed=None
    for l in lines[::-1]:
        if re.match(r'^\s*[A-Z]\d{1,2}\s*$',l): printed=l.strip();break
    for l in lines:
        m=figre.match(l)
        if m and 'FIG' in l and len(l.strip())<70:
            if m.group(1)!=fig: lastref=None
            fig,figT=m.group(1),m.group(2); continue
        h=re.search(r'(DESCRIPTION|DESCRIPCION)',l)
        if h:
            codes=[(mm.start(),mm.group(0)) for mm in re.finditer(r'\b[0-9][A-Z0-9]{2}[0-9A-Z]\b',l[h.end():])]
            codes=[(p+h.end(),c) for p,c in codes if re.match(r'^[0-9][A-Z0-9]{3}$',c)]
            if codes: cols=codes
            continue
        if cols is None:
            # header may be on a separate line above (ABS catalogue): codes-only line
            pass
        mc=re.match(r'^\s+([0-9][A-Z0-9]{3}(?:\s+[0-9][A-Z0-9]{3}){0,7})\s*$',l)
        if mc and fig and re.search(r'[A-Z]',mc.group(1)):
            cs=[(mm.start(),mm.group(0)) for mm in re.finditer(r'[0-9][A-Z0-9]{3}',l)]
            if cs: cols=cs; continue
        m=rowre.match(l)
        if not m or fig is None or cols is None: continue
        ref=m.group(2) or lastref
        if m.group(2): lastref=m.group(2)
        pn=m.group(4); rest=m.group(6); off=m.start(6)
        # description = text until 2+ spaces
        dm=re.match(r'(\S.*?)(?=\s{2,}|$)',rest)
        desc=dm.group(1) if dm else rest.strip()
        tail_off=off+(dm.end() if dm else len(rest))
        tail=l[tail_off:]
        qty={};remarks=[]
        lastcol=cols[-1][0]+6
        for tm in re.finditer(r'\S+',tail):
            x=tail_off+tm.start(); tok=tm.group(0)
            if re.match(r'^\d{1,3}$',tok) and x<=lastcol:
                # nearest column
                c=min(cols,key=lambda c:abs((c[0]+2)-(x+len(tok)/2)))
                qty[c[1]]=int(tok)
            else: remarks.append((x,tok))
        rem=' '.join(t for x,t in remarks)
        # desc might end with a number (e.g. 'MUFFLER ASSY 1') when single-spaced before qty: keep as printed
        rows.append({'fig':fig,'figTitle':figT,'pdfPage':pi,'printedPage':printed,'ref':ref,'refPrinted':bool(m.group(2)),
                     'partNo':pn,'desc':desc.strip(),'isComponent':desc.strip().startswith('.'),'qty':qty,'remarks':rem or None,
                     'models':[c for _,c in cols]})
json.dump({'source':sys.argv[1],'rows':rows},open(sys.argv[2],'w'),indent=1,ensure_ascii=False)
figs=sorted(set(r['fig'] for r in rows),key=lambda f:int(re.match(r'\d+',f).group(0)))
print(len(rows),'rows',len(figs),'figs; models',sorted(set(tuple(r['models']) for r in rows)))
