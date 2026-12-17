# Build parts.json for Yamaha FZ6-S Fazer S1 (target 2005 5VX6). usage: python3 -I build_parts.py <bike_dir>
import json,sys,re,collections,os
B=sys.argv[1]; D=os.path.join(B,'data')
def L(f): return json.load(open(os.path.join(D,f)))
def norm(pn): return re.sub(r'[^0-9A-Z]','',(pn or '').upper())
def n10(n): return n[:10] if len(n)==12 and n.endswith('00') else n
def fmt(n):
    if len(n)==10: return (n[:5]+'-'+n[5:]) if n[0]=='9' else n[:3]+'-'+n[3:8]+'-'+n[8:]
    if len(n)==12: return (n[:5]+'-'+n[5:10]+'-'+n[10:]) if n[0]=='9' else n[:3]+'-'+n[3:8]+'-'+n[8:10]+'-'+n[10:]
    return n
CMS={'5VX1':('cmsnl_fz6s-2004-5vx1-england.json','FZ6-S 2004 5VX1 England (CMSNL x_model45346)'),
     '5VX6':('cmsnl_fz6s-2005-5vx6-england.json','FZ6-S 2005 5VX6 England (CMSNL x_model45361)'),
     '5VXB':('cmsnl_fz6s-2006-5vxb-england.json','FZ6-S 2006 5VXB England (CMSNL x_model45375)'),
     '5VXD':('cmsnl_fz6ss-2006-5vxd-england.json','FZ6-SS 2006 5VXD England (CMSNL x_model45391)'),
     '5VXL':('cmsnl_fz6s-2007-5vxl-england.json','FZ6-S 2007 5VXL England (CMSNL x_model45406)'),
     '1B33':('cmsnl_fz6n-2005-1b33-england.json','FZ6-N 2005 1B33 England (CMSNL x_model43060)')}
PDF={'5VX6':('catalogue_fz6fazer_2005_5vx6.json','1D5VX-352S1 FZ6-S 2005 5VX6 (Spanish-language catalogue)'),
     '5VX8':('catalogue_fz6fazer_2005_EEUU_Canada_5vx8.json','1D5VX-100E1 FZ6 2005 5VX8/5VX9(CAL)/5VXA(CDN), English'),
     '5VXB':('catalogue_fz6fazer_2006_5vxb_Europa_Surafrica_Australia.json','1E5VX-300E1 FZ6-S 2006 5VXB/5VXC, English'),
     '4P51':('catalogue_fz6fazerabs_2006_4p51.json','1E4P5-352S1 FZ6-SA ABS 2006 4P51/4P52 (Spanish)'),
     '5VXL':('catalogue_fz6fazer_2007_5vxl.json','1F5VX-352S1 FZ6-S 2007 5VXL (Spanish)'),
     '4P53':('catalogue_fz6fazerabs_2007_4p53.json','1F4P5-352S1 FZ6-SA ABS 2007 4P53/4P54 (Spanish)'),
     '1B31':('catalogue_fz6_2004_1b31.json','FZ6-N 2004 1B31 (Spanish)'),
     '1B33':('catalogue_fz6_2005_1b33.json','FZ6-N 2005 1B33 (Spanish)'),
     '1B37':('catalogue_fz6_2006_1b37.json','FZ6-N 2006 1B37 (Spanish)'),
     '1B39':('catalogue_fz6_2006_1b39.json','FZ6-N 2006 1B39 (Spanish)')}
YEAR={'5VX1':2004,'5VX6':2005,'5VXB':2006,'5VXD':2006,'5VXL':2007,'1B33':2005,'5VX8':2005,'4P51':2006,'4P53':2007,'1B31':2004,'1B37':2006,'1B39':2006}
cms={k:L(v[0]) for k,v in CMS.items()}; pdf={k:L(v[0]) for k,v in PDF.items()}
# part sets per catalogue
sets={}
for k,c in cms.items(): sets['CMSNL:'+k]={n10(norm(r['partNo'])) for b in c['blocks'] for r in b['parts']}
for k,p in pdf.items(): sets['PDF:'+k]={n10(norm(r['partNo'])) for r in p['rows']}
# PDF 5VX6 index by (fig,ref)
def pidx(p):
    m=collections.defaultdict(list)
    for r in p['rows']: m[(int(re.match(r'\d+',r['fig']).group(0)),r['ref'])].append(r)
    return m
P6=pidx(pdf['5VX6']); PB=pidx(pdf['5VXB'])
pdf_by_pn6={}
for r in pdf['5VX6']['rows']: pdf_by_pn6.setdefault(n10(norm(r['partNo'])),r)
pdf_by_pnB={}
for r in pdf['5VXB']['rows']: pdf_by_pnB.setdefault(n10(norm(r['partNo'])),r)
COL={'P1':'DPBML Galaxy Blue (0865) - 2005 colour type A','P4':'DNMB Diamond Black (0853) - 2005 colour type B','P5':'BS4 Silver Storm (0820) - 2005 colour type C'}
REM_ES={'AZUL':'BLUE','NEGRO':'BLACK','MARRON':'BROWN','VERDE':'GREEN','BLANCO':'WHITE','ROJO':'RED','PARA':'FOR'}
def tr(s):
    if not s: return s
    return ' '.join(REM_ES.get(w,w) for w in s.split())
asm=[]; tot=collections.Counter(); uniq=set()
for b in cms['5VX6']['blocks']:
    try: fig=int(b['code'])-2
    except: fig=None
    parts=[]
    for r in b['parts']:
        n=norm(r['partNo']); k=n10(n)
        ref=r['ref'].lstrip('0') or r['ref']
        prow=None
        if fig is not None:
            for x in P6.get((fig,ref),[]):
                if n10(norm(x['partNo']))==k: prow=x
        if prow is None: prow=pdf_by_pn6.get(k)
        remark=prow['remarks'] if prow else None
        brow=pdf_by_pnB.get(k)
        colour=None
        CN={'DPBML':'DPBML Galaxy Blue 0865','DNMB':'DNMB Diamond Black 0853','BS4':'BS4 Silver Storm 0820','LGB':'LGB low gloss black 0098','SL':'SL silver 0035','MBL2':'MBL2 matt black 2 0582','DPBMC':'DPBMC Yamaha Blue 0564','DRMK':'DRMK Lava Red 0918'}
        rm=tr(remark) or ''
        txt=rm+' '+(r.get('notes') or '')
        found=[CN[c] for c in CN if re.search(r'\b'+c+r'\b',txt)]
        m=re.match(r'^[0-9A-Z]{10}(P\d)$',n)
        if found: colour=' / '.join(found)+(' (suffix -'+m.group(1)+')' if m else '')
        elif m: colour='colour suffix -'+m.group(1)+' (no colour remark; suffix allocation is per part, see colours.json)'
        app=[s.split(':')[1]+('(PDF)' if s.startswith('PDF') else '') for s,v in sets.items() if k in v]
        appl={'CMSNL':sorted(s.split(':')[1] for s,v in sets.items() if s.startswith('CMSNL') and k in v),
              'PDF':sorted(s.split(':')[1] for s,v in sets.items() if s.startswith('PDF') and k in v)}
        yrs=sorted({YEAR[x] for x in appl['CMSNL']+appl['PDF']})
        # verification against 5VX6 PDF at the same fig/ref
        v=None; vt='not found at same FIG/ref in PDF 1D5VX-352S1 (market difference or ref shift; see verification.marketDifferences)'
        if prow and fig is not None and int(re.match(r'\d+',prow['fig']).group(0))==fig and prow['ref']==ref:
            q=prow['qty'].get('5VX6')
            if q==r['qty']: v=True; vt='CMSNL 5VX6 England row matches PDF catalogue 1D5VX-352S1 FIG %s ref %s (partNo+qty), pdf p.%s'%(fig,ref,prow['pdfPage'])
            else: vt='partNo matches PDF FIG %s ref %s but qty differs (CMSNL %s vs PDF %s)'%(fig,ref,r['qty'],q)
        elif prow:
            vt='partNo present in PDF 1D5VX-352S1 FIG %s ref %s (different FIG/ref than CMSNL numbering)'%(prow['fig'],prow['ref']); v=True
        notes=[]
        if r.get('notes'): notes.append(r['notes'])
        if r.get('supersededBy'): notes.append('superseded by '+fmt(norm(r['supersededBy'])))
        if r.get('serialFrom') or r.get('serialTo'): notes.append('serial %s-%s'%(r.get('serialFrom') or '',r.get('serialTo') or ''))
        if remark: notes.append('PDF remark (1D5VX-352S1): '+remark+(' [= '+rm+']' if rm!=remark else ''))
        if brow and brow.get('remarks') and brow['remarks']!=remark: notes.append('PDF remark (1E5VX-300E1 2006): '+brow['remarks'])
        if prow: notes.append('ES name: '+prow['desc'])
        parts.append({'ref':r['ref'],'partNo':fmt(n),'name':r['name'],'qty':r['qty'],'colour':colour,
            'years':'-'.join(map(str,[yrs[0],yrs[-1]])) if len(yrs)>1 else (str(yrs[0]) if yrs else '2005'),
            'appliesTo':appl,'notes':'; '.join(notes) or None,
            'appliesToTargetBike':True,'verified':v,'verification':vt})
        tot['partRows']+=1; uniq.add(k); tot['verifiedTrue']+= (v is True)
    asm.append({'code':'5VX6-ENG05-'+b['code'],'catalogueRef':b['code'],'pdfFig':fig,'name':b['name'],'group':b.get('group'),
        'diagram':('fiche/fz6s-2005-5vx6-england/'+b['diagram']) if b.get('diagram') else None,
        'source':b['url'],'diagramSourceUrl':b.get('diagramUrl'),
        'marketScope':'England (UK) 5VX6; PDF 1D5VX-352S1 is the Spain-market print of the same model code','parts':parts})
# variant differences: parts in other catalogues not in 5VX6 (CMSNL or PDF)
base=sets['CMSNL:5VX6']|sets['PDF:5VX6']
diffs={}
for k,c in cms.items():
    if k=='5VX6': continue
    lst=[]
    for b in c['blocks']:
        for r in b['parts']:
            if n10(norm(r['partNo'])) not in base: lst.append({'assembly':b['name'],'ref':r['ref'],'partNo':fmt(norm(r['partNo'])),'name':r['name'],'qty':r['qty']})
    diffs['CMSNL '+CMS[k][1]]=lst
for k,p in pdf.items():
    if k=='5VX6': continue
    lst=[]; seen=set()
    for r in p['rows']:
        kk=n10(norm(r['partNo']))
        if kk in base or (r['fig'],kk) in seen: continue
        seen.add((r['fig'],kk))
        lst.append({'fig':r['fig'],'figTitle':r['figTitle'],'ref':r['ref'],'partNo':r['partNo'],'name':r['desc'],'qty':r['qty'],'remarks':r['remarks'],'pdfPage':r['pdfPage']})
    diffs['PDF '+PDF[k][1]]=lst
# cross-check stats
def cmp(cmsj,pj,model):
    cm=collections.defaultdict(list); pm=collections.defaultdict(list)
    for b in cmsj['blocks']:
        try: fig=int(b['code'])-2
        except: continue
        for r in b['parts']: cm[(fig,r['ref'].lstrip('0'))].append((n10(norm(r['partNo'])),r['qty']))
    for r in pj['rows']:
        q=r['qty'].get(model)
        if q is None: continue
        pm[(int(re.match(r'\d+',r['fig']).group(0)),r['ref'])].append((n10(norm(r['partNo'])),q))
    ks=set(cm)|set(pm); ok=sum(1 for k in ks if sorted(cm.get(k,[]))==sorted(pm.get(k,[])))
    return {'refGroups':len(ks),'identical':ok,'differ':len(ks)-ok}
xc={'5VX6 CMSNL-England vs PDF 1D5VX-352S1':cmp(cms['5VX6'],pdf['5VX6'],'5VX6'),
    '5VXB CMSNL-England vs PDF 1E5VX-300E1':cmp(cms['5VXB'],pdf['5VXB'],'5VXB'),
    '5VXL CMSNL-England vs PDF 1F5VX-352S1':cmp(cms['5VXL'],pdf['5VXL'],'5VXL'),
    '1B33 CMSNL-England vs PDF 1B33':cmp(cms['1B33'],pdf['1B33'],'1B33')}
out={'bike':'Yamaha FZ6-S Fazer (FZ6 Fazer / Fazer 600, first series S1 2004-2006(07), RJ07 frame family) - target: 2005 model 5VX6 (EU/UK)',
 'modelYear':'2005 parts catalogue 1D5VX-300E1 (CMSNL England, 48 blocks) cross-checked against Yamaha PDF 1D5VX-352S1 (Spain print of the same 5VX6 catalogue)',
 'targetVariant':{'modelCode':'5VX6','marketName':'FZ6-S / FZ6 Fazer','year':2005,'colourTypes':{'A':'DPBML Galaxy Blue (0865)','B':'DNMB Diamond Black (0853)','C':'BS4 Silver Storm (0820)'},'note':'colour type not fixed; per-row colour-suffix rows list all three'},
 'catalogueSources':[{'id':'CMSNL:'+k,'desc':v[1],'url':cms[k].get('indexUrl') or ('https://www.cmsnl.com/'+cms[k].get('slug','')+'/partslist/'),'nature':'dealer-fiche'} for k,v in CMS.items()]+
   [{'id':'PDF:'+k,'desc':v[1],'file':'raw/fazer-hispania/'+v[0].replace('catalogue_','').replace('.json','.pdf'),'url':'https://www.fazer-hispania.com (biblia FZ6 section)','nature':'oem-manual (Yamaha parts catalogue PDF, hosted by owners club)'} for k,v in PDF.items()],
 'legend':{'partNoFormat':'XXX-XXXXX-XX[-XX] for model parts, XXXXX-XXXXX[-XX] for 9xxxx standard parts; the last 2-char group is the Yamaha colour suffix (P1/P4/P5 = 2005 bodywork colours, see colours.json)',
   'colourSuffixes2005':'allocated per part, not global: e.g. side visors 5VX-2830C/D -P1 DPBML, -P3 DNMB, -P4 BS4; front fender/handle seat -P1 DPBML, -P4 DNMB, -P5 BS4 (from catalogue remarks); see colours.json',
   'remarkCodes':{'UR':'Yamaha catalogue remark column - selection/colour-coded or market-specific item; meaning given by the following word (e.g. UR BLUE = blue-coded bearing shell selection, UR DPBML = for colour DPBML)','PARA / FOR':'applies to colour/market','LGB':'0098 low gloss black','SL':'0035 silver','MBL2':'0582 matt black 2','AP':'unclear remark code, transcribed verbatim'},
   'pdfFig':'Yamaha PDF FIG number = CMSNL block code - 2',
   'appliesTo':'catalogues (CMSNL England fiches and Yamaha PDF catalogues) in which the same part number (colour suffix 00 ignored) appears anywhere'},
 'totals':{'assemblies':len(asm),'partRows':tot['partRows'],'uniqueParts':len(uniq),'rowsApplyingToTargetBike':tot['partRows'],'rowsVerifiedAgainstPdf':tot['verifiedTrue'],
   'variantDifferenceRows':{k:len(v) for k,v in diffs.items()},'qtySource':'CMSNL embedded fiche data (Apollo state), cross-checked with PDF qty column'},
 'assemblies':asm,
 'variantDifferences':diffs,
 'verification':{'method':'automatic per (FIG, ref) comparison of partNo+qty between CMSNL England fiche and Yamaha PDF catalogue of the same model code; script _scripts/build_parts.py + _scripts/compare_cmsnl_pdf.py',
   'crossChecks':xc,
   'marketDifferences':'5VX6: 25 ref groups differ - FIG 21 FENDER refs 33-38 exist only in Spain print (licence plate parts), shifting later England refs; meter/headlight refs carry UK alternates (mph speedometer -10 etc.). 5VXB: muffler stays 5VX-21446-00/-10 swapped between refs 24/29. 5VXL: CMSNL lists both old/new numbers for ECU/meter/headlight (supersession), PDF one.',
   'notVerified':'rows with verified=null were not found in the PDF catalogue at the same FIG/ref; most are England-only alternates'}}
json.dump(out,open(os.path.join(B,'parts.json'),'w'),indent=1,ensure_ascii=False)
print(json.dumps(out['totals'],indent=1)); print(xc)
