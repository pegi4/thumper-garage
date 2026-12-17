# Build research/dr650se/parts.json  (main year: 2021 DR650SEM1 E24 catalogue) with cross-refs to K6 (2006), K7-L0 (2007-2010) catalogues and 2020 M0 E01 fiche.
import json, re, collections
B='/home/pegi4/Documents/motors3d/research/dr650se/'
m1=json.load(open(B+'parts/partscat-M1-E24-2020-5-1st.json'))
k6=json.load(open(B+'parts/partscat-K6-1st-ed-2005.json'))['figures']
l0=json.load(open(B+'parts/partscat-K7-L0-5th-ed-2010.json'))['figures']
m0=json.load(open(B+'parts/bikepartssuz-2020-M0-E01.scrape.json'))
COL={}
for l in open(B+'text/partscat-M1-E24-2020-5-1st.paged.txt',errors='replace'):
    m=re.match(r'^\s*([0-9A-Z]{3})\s{3,}(\S.*?)(?:\s{3,}([0-9A-Z]{3})\s{3,}(\S.*?))?\s*$',l)
    if m and ('.' in m.group(2) or ',' in m.group(2) or m.group(2) in('BLACK',)):
        COL[m.group(1)]=m.group(2)
        if m.group(3): COL[m.group(3)]=m.group(4)
def base(pn): 
    p=pn.split('-'); return '-'.join(p[:2])
def suffix(pn):
    p=pn.split('-'); return p[2] if len(p)>2 and p[2]!='000' else None
def norm(s): return re.sub(r'[^A-Z0-9]','',(s or '').upper().lstrip('.'))
def index(figs, key_pn='part_no', key_name='description'):
    by_pn=collections.defaultdict(list); by_name=collections.defaultdict(list)
    for f in figs:
        for p in f['parts']:
            by_pn[base(p[key_pn])].append((f,p)); by_name[norm(p[key_name])].append((f,p))
    return by_pn, by_name
k6pn,k6nm=index(k6); l0pn,l0nm=index(l0)
m0pn=collections.defaultdict(list); m0nm=collections.defaultdict(list)
for a in m0:
    for r in a['rows']:
        nm=(r['catalogueName'] or '').split('<br />')[-1]
        m0pn[base(r['partNo'])].append((a,r)); m0nm[norm(nm)].append((a,r))
GEN={'BOLT','NUT','WASHER','SCREW','CLAMP','CUSHION','SPACER','O RING','ORING','O-RING','GASKET','PIN','COLLAR','SPRING','PLUG','CLIP','BAND','GROMMET','HOSE','SEAL','BUSH','RIVET','BEARING','SHIM','KEY','CIRCLIP','STUD'}
def generic(name):
    w=re.split(r'[ ,(]',name.lstrip('.').strip().upper())[0]
    return w in GEN or name.lstrip('.').upper().startswith(('O RING','O-RING','OIL SEAL','SNAP RING','CIRCLIP'))
def compat(t1,t2):
    w1,w2=words(t1),words(t2)
    for side in ('FRONT','REAR'):
        if (side in w1)!=(side in w2) and ({'FRONT','REAR'}&w1) and ({'FRONT','REAR'}&w2): return False
    return bool((w1&w2)-{'FRONT','REAR','ASSY','LAMP','COVER'})
def words(t): return set(re.findall(r'[A-Z]{4,}',t.upper()))
def xref(pn,name,title,bypn,bynm,code):
    if base(pn) in bypn:
        f,p=bypn[base(pn)][0]; return {'partNo':p['part_no'],'same':True,'fig':f['code'],'remarks':p.get('remarks','')}
    if generic(name): return None
    cands=[(f,p) for f,p in bynm.get(norm(name),[]) if compat(f['title'],title)]
    if cands:
        f,p=cands[0]; return {'partNo':p['part_no'],'same':False,'fig':f['code'],'remarks':p.get('remarks','')}
    return None
assemblies=[]; byfig=collections.OrderedDict()
for f in m1:
    if f['fig'] in byfig:
        a=byfig[f['fig']]; a['diagrams'].append(f['diagram']); a['catalogueCodes'].append(f['code']); a['pdfPages'].append(f['pdf_page'])
    else:
        a=dict(code='FIG.'+f['fig'],catalogueCodes=[f['code']],name=f['title'],diagram=f['diagram'],diagrams=[f['diagram']],pdfPages=[f['pdf_page']],parts=[])
        byfig[f['fig']]=a; assemblies.append(a)
    for p in f['parts']:
        sfx=suffix(p['partNo']); colour=None
        if sfx and sfx in COL:
            colour={'code':sfx,'name':COL.get(sfx),'composition':([{'code':c,'name':COL.get(c)} for c in COL[sfx].split(',')] if re.fullmatch(r'[0-9A-Z]{3}(,[0-9A-Z]{3})+',COL[sfx]) else None)}
        elif sfx:
            colour=None
        mcol=re.search(r'BODY COLOR:([0-9A-Z]{3})',p['remarks'] or '')
        years=['2021 (M1, E24)']
        x6=xref(p['partNo'],p['name'],f['title'],k6pn,k6nm,'K6')
        x10=xref(p['partNo'],p['name'],f['title'],l0pn,l0nm,'L0')
        x20=None
        if base(p['partNo']) in m0pn:
            aa,r=m0pn[base(p['partNo'])][0]; x20={'partNo':r['partNo'],'same':True,'assembly':aa['assembly']}
        elif not generic(p['name']):
            c=[(aa,r) for aa,r in m0nm.get(norm(p['name']),[]) if compat(aa['assembly'].replace('-',' '),f['title'])]
            if c: aa,r=c[0]; x20={'partNo':r['partNo'],'same':False,'assembly':aa['assembly']}
        notes=[]
        if p['remarks']: notes.append(p['remarks'])
        if sfx and sfx not in COL: notes.append(f'P/N suffix -{sfx} is a variant/grade/length code, not a colour (e.g. 0F0/0C0 size grade, 999 complete assy, 110 = chain links, H01 = finish variant)')
        if p.get('hashMark'): notes.append('# mark in catalogue (alternative/optional item per catalogue convention)')
        if mcol: notes.append('applies to bike body colour '+mcol.group(1)+' ('+COL.get(mcol.group(1),'?')+')')
        if x6 and x6['same']: years.append('2006 K6 (same P/N)')
        elif x6: notes.append(f"2006 K6 catalogue P/N {x6['partNo']} (fig {x6['fig']})")
        if x10 and x10['same']: years.append('2007-2010 K7-L0 (same P/N'+(', '+x10['remarks'] if x10['remarks'] else '')+')')
        elif x10: notes.append(f"2007-2010 catalogue P/N {x10['partNo']} (fig {x10['fig']}{', '+x10['remarks'] if x10['remarks'] else ''})")
        if x20 and x20['same']:
            years.append('2020 M0 E01 (same P/N)')
        elif x20: notes.append(f"2020 M0 E01 fiche P/N {x20['partNo']}")
        a['parts'].append(dict(ref=p['ref'],partNo=p['partNo'],name=p['name'].lstrip('.').strip(),
            subOf=('assembly above (dot-prefixed in catalogue = component of preceding ASSY, also sold separately)' if p['name'].startswith('.') else None),
            qty=(int(p['qty']) if p['qty'] and p['qty'].isdigit() else p['qty']),
            colour=colour, years=years, notes='; '.join(notes) or None))
uniq=set(p['partNo'] for a in assemblies for p in a['parts'])
autodiff=[]
for a in assemblies:
    for p in a['parts']:
        if p['notes'] and ('catalogue P/N' in p['notes'] or 'fiche P/N' in p['notes']):
            autodiff.append({'assembly':a['code']+' '+a['name'],'ref':p['ref'],'partNo2021':p['partNo'],'name':p['name'],'earlierOrOther':[x for x in p['notes'].split('; ') if 'P/N' in x]})
SMREF='Service manual (archive.org all-manuals / enduroteam copy)'
yearDifferences=dict(
 summary=[
  {'years':'1996 (T)','change':'DR650SE introduced (replaces DR650RSE): new engine 100x82 mm, single balancer, new frame/suspension','source':'https://www.suzukicycles.org/DR-series/DR650.shtml (enthusiast reference)'},
  {'years':'1996-2001 vs 2002+','change':'drive chain DID 525V9 (1996-01) -> DID 525V8 (2002-08 manual, K6/L0 catalogues 27600-32C10-110 DID525V8X110LE) -> DID 525V11 listed in 2020 US owner manual; M1 catalogue 27600-32C90-110','source':SMREF+' p.1-7, 11-2; 2020 OM spec page; catalogues'},
  {'years':'1996-2001 vs 2002+','change':'overall height 1205 -> 1195 mm; speedometer bulb 3 W -> 1.7 W; throttle cable play spec 0.5-1.0 -> 2.0-4.0 mm','source':SMREF+' p.1-7 vs 11-2/11-7/11-8'},
  {'years':'2006 (K6)','change':'revised 3rd gear (3rd-gear failures 1999-2005); K6 catalogue 24231-12D20 -> M1 24231-12D21 GEAR,3RD DRIVE (NT:21)','source':'suzukicycles.org + catalogue comparison'},
  {'years':'2007-2009 vs 2010+','change':'frame colour code YU8 (FLINT GRAY METALLIC, 41100-32E30-YU8, K7-K9) -> YPT (MET.THUNDER GRAY NO.2, 41100-32E20-YPT L0; 41100-32E50-YPT M1); rear grips YU8 -> YPT','source':'K7-L0 parts catalogue FIG.30 (E-2), FIG.33 (E-7); M1 FIG.401A'},
  {'years':'2010 vs 2021','change':'cylinder head assy 11100-32E20 -> 11100-32E22; carburettor assy 13200-32E12 -> 13200-32E31 (E24); exhaust pipe 14150-32E10 -> 14150-32E20; muffler body 14310-32E31-H01 -> 14310-32E21; stator 32101-32E00 -> 32101-32E01; swingarm 61000-32E00 -> 61000-32E30; front master cylinder 59600-31D00/31D01 -> 59600-31D50; front caliper 59300-13E00-999 -> 59300-13E01-999; fuel tank 44100-32Exx -> 49100-32E60; speedometer 34120-32E12 -> 34120-32E20; tail lamp 35710-32E30 -> 35710-32E01 (E24); license lamp 35910-32E30 -> 35910-32E00 (see autoDiffs for all)','source':'catalogue comparison (this file, autoDiffs)'},
  {'years':'2022+ (US DR650S) / 2024+','change':'cylinder head assy 11100-32E30 appears on RevZilla OEM diagrams for 2022, 2023 and 2025 DR650S (vs 11100-32E22 in 2020 M0 E01 and 2021 M1 E24); 2024 (M4) and 2025 (M5) E28 fiche exist on bike-parts-suz but could not be fetched (verification wall) - full 2024+ delta NOT verified','source':'RevZilla OEM diagrams (via web search result listing); https://www.bike-parts-suz.com/suzuki-motorcycle/650-MOTO/DR/2025/DR650SE-2025-M5-E28-/ENGINE-TRANSMISSION/CYLINDER-HEAD/3127000000/3127316919/M/12815'},
  {'years':'2025 US brochure','change':'spark plug listed as NGK DR8EA / DENSO X24ESR-U (12 mm thread type) vs CR10E/U31ESR-N in 2020 OM and M1 catalogue; unconfirmed - may correlate with new head 11100-32E30 or be a brochure error','source':'https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2025/dualsport/2025dualsportdr650sosr30.pdf'},
  {'years':'2013+','change':'curb mass quoted 166 kg (leaflets/OM) vs dry mass 147 kg in service manual','source':'2014 leaflet archive.org; 2020 OM'}],
 autoDiffs=autodiff)
out=dict(bike='Suzuki DR650SE (US: DR650S from MY2017+ naming); frame prefix JS1SP46A',
  modelYear='2021 (DR650SEM1, spec code E24 Australia) - Suzuki Parts Catalogue 2020-5 1st edition; parts largely common to 2010-2023 (US E03/E28/E33 differ only in lighting/emission/labels/final drive)',
  catalogueSources=[
   {'url':'https://archive.org/details/suzuki-dr-650-s-se-all-manuals','file':'raw/archive-org-suzuki-dr-650-s-se-all-manuals/all_manuals.pdf (PDF pages 383-452)','nature':'archive.org upload; contains official SUZUKI PARTS CATALOGUE DR650SEM1 (JS1SP46A) E24, 2020-5 1st edition, plus scanned 1996-01 service manual and 2008 owner manual (99011-32E63-03A)','role':'PRIMARY BOM (qty, refs, colour suffixes, colour chart)'},
   {'url':'https://www.moto4.ru/downloads/Suzuki-DR650SE-parts-catalog.pdf','file':'raw/moto4ru-partscat-10-14/Suzuki-DR650SE-parts-catalog.pdf','nature':'Russian dealer site mirror of official Suzuki Parts Catalogue DR650SE K7/K8/K9/L0, 2010-4 5th edition','role':'cross-reference 2007-2010'},
   {'url':'http://mxrob.com/DR650Parts_05-09.pdf','file':'raw/mxrob-partscat-05-09/DR650Parts_05-09.pdf','nature':'personal site mirror of official Suzuki Parts Catalogue DR650SEK6 (SP46A), 2005-9 1st edition','role':'cross-reference 2006'},
   {'url':'(see per-row notes)','file':'parts/partscat-*.json','nature':'parsed JSON of each catalogue (K6 and K7-L0 parsed by parallel docs agent, M1 by _scripts/m1_parse_render.py)','role':'machine-readable intermediate'},
   {'url':'https://www.bike-parts-suz.com/suzuki-motorcycle/650-MOTO/DR/2020/DR650SE-M0-E01-/9179','file':'raw/bike-parts-suz-2020-M0-E01/*.html','nature':'official-dealer online fiche (Suzuki EU dealer network), 2020 DR650SE M0 E01; 44 of 53 assembly pages fetched before the site imposed a verification wall (suspension/wheels/brakes pages not fetched)','role':'cross-reference 2020'}],
  partNumberConventions={'colourSuffix':'3-character suffix after the base number (e.g. -019, -30H, -YPT) = Suzuki colour code; see colours.json','dotPrefix':'a leading dot in the catalogue description marks a component of the preceding ASSY','refSubIndex':'refs like 1-1 / 1-2 are alternatives (usually per body colour); only one is fitted','AR':'quantity As Required'},
  yearDifferences=yearDifferences,
  assemblies=assemblies,
  totals=dict(assemblies=len(assemblies),partRows=sum(len(a['parts']) for a in assemblies),uniqueParts=len(uniq)))
json.dump(out,open(B+'parts.json','w'),indent=1,ensure_ascii=False)
print(out['totals'])
print(len(COL),'colours', COL)
