import json,re,os,collections
R='/home/pegi4/Documents/motors3d/research/xr650l/'
c06=json.load(open(R+'data/cmsnl_2006.json'))
c98=json.load(open(R+'fiche/cmsnl-xr650l-1998-usa-partslist.json'))
pz=json.load(open(R+'data/wayback_partzilla.json'))
def fmt(s):
    s=s.replace('-','').strip()
    if len(s)<10: return s
    if re.search('[A-Z]',s[5:8]): return '-'.join(x for x in [s[:5],s[5:8],s[8:11],s[11:]] if x)
    if len(s)==10: return s[:5]+'-'+s[5:]
    if len(s)==11: return s[:5]+'-'+s[5:8]+'-'+s[8:]
    if len(s)==12: return s[:5]+'-'+s[5:10]+'-'+s[10:]
    if len(s)==13: return s[:5]+'-'+s[5:8]+'-'+s[8:11]+'-'+s[11:]
    return s
norm=lambda s:(s or '').replace('-','').strip().upper()
COLOURS={'R134':'Fighting Red','R-134':'Fighting Red','NH1':'Black','NH196':'Ross White','NH146M':'Accurate Silver Metallic',
 'NH138':'Shasta White','NH-138':'Shasta White','NH106':'(name not given in sources; heat-shield finish)','NH333':'(frame colour, name not given in sources)','NH157R':'(name not given in sources)'}
FILL={'31500HN1003':'BATTERY (YTX9-BS) [name from partzilla 2018 battery page]','31500MN4677':'BATTERY [name inferred from 31500 base no.]','31500MN4678':'BATTERY [name inferred from 31500 base no.]',
 '93500040140A':'SCREW, PAN (4X14) [name inferred from Honda std part no. 93500-04014]','93500040141A':'SCREW, PAN (4X14) [inferred]',
 '9405006000':'NUT, FLANGE (6MM) [name inferred from Honda std part no. 94050-06000]','17520MY6A60ZA':'TANK SET, FUEL (WL) [name from 2006 colour table]',
 '87565MY6A60ZA':'LABEL, COLOR [name from 2006 colour table]','87123MY6A60ZA':'MARK, R. FUEL TANK [name from 2006 colour table]','87124MY6A60ZA':'MARK, L. FUEL TANK [name from 2006 colour table]'}
# 2006 colour table transcription (COLOR6 image), suffix per basic part no.
CT06=[('1','BOOT, FR. FORK','51611-MN1-671','ZD',''),('2','COVER SET, L. SIDE (WL)','83620-MY6-920','ZB',''),('3','COVER SET, R. SIDE (WL)','83520-MY6-920','ZB',''),
('4','FENDER, FR.','61105-MY6-770','ZB',''),('5','FENDER, RR.','80100-KV6-000','ZD',''),('6','FRAME','50100-MY6-A00','ZA','A'),('7','FRAME','50100-MY6-L00','ZA','AC'),
('8','GUARD, L. KNUCKLE','53185-MK5-000','ZB',''),('9','GUARD, R. KNUCKLE','53180-KF0-770','ZD',''),('10','HANDLEBAR','53100-MY6-A40','ZA',''),('11','LABEL, COLOR','87565-MY6-A60','ZA',''),
('12','LABEL, ENGINE OIL CAUTION','87515-MY6-770','ZA',''),('13','MARK, L. FUEL TANK','87124-MY6-A60','ZA',''),('14','MARK, R. FUEL TANK','87123-MY6-A60','ZA',''),
('15','PANEL, L. SHROUD (INNER)','19060-MY6-700','ZB','A'),('16','PANEL, L. SHROUD (INNER)','19065-MY6-690','ZB','AC'),('17','PANEL, R. SHROUD (INNER)','19050-MY6-700','ZB',''),
('18','PIPE, RR. FENDER','80110-MY6-670','ZB',''),('19','PIPE, SKID','50360-MY6-670','ZB',''),('20','PROTECTOR, EX. PIPE','18325-MY6-670','ZA',''),('21','SEAT','77200-MY6-A20','ZA',''),
('22','SHROUD, L.','19040-MY6-700','ZB',''),('23','SHROUD, R.','19030-MY6-700','ZB',''),('24','STAY, L. RR. TURN SIGNAL','33606-MY6-670','ZB',''),('25','STAY, R. RR. TURN SIGNAL','33605-MY6-670','ZB',''),
('26','TANK SET, FUEL (WL)','17520-MY6-A60','ZA',''),('27','VISOR SET, FR. (WL)','87125-MY6-A20','ZA','')]
CT93=[('1','BOOT, FR. FORK','51611-MN1-671','ZB',''),('2','COVER SET, AIR CLEANER HOUSING (WL)','83603-MY6-670','ZA',''),('3','COVER SET, R. SIDE','83610-MY6-670','ZA',''),
('4','FENDER COMP., FR.','61105-MY6-670','ZA',''),('5','FENDER, RR.','80100-KV6-000','ZA',''),('6','FORK ASSY., L. FR.','51500-MY6-671','ZA',''),('7','FORK ASSY., R. FR.','51400-MY6-671','ZA',''),
('8','FRAME COMP.','50100-MY6-670','ZB','A'),('9','FRAME COMP.','50100-MY6-680','ZB','AC'),('10','GUARD, L. KNUCKLE','53185-MK5-000','ZA',''),('11','GUARD, R. KNUCKLE','53180-KF0-770','ZB',''),
('12','LABEL, COLOR','87565-MY6-670','ZA',''),('13','LABEL, DRIVE','87560-MW0-670','ZA',''),('14','LABEL, ENGINE OIL CAUTION','87515-MN9-870','ZB',''),('15','LABEL, FUEL','87586-MR6-670','ZF',''),
('16','LABEL, HELMET HOLDER','87511-MW0-670','ZA',''),('17','MARK, L. FUEL TANK','87124-MY6-670','ZA',''),('18','MARK, R. FUEL TANK','87123-MY6-670','ZA',''),
('19','PANEL COMP., L. SHROUD (INNER)','19065-MY6-680','ZA','AC'),('20','PANEL, L. SHROUD (INNER)','19060-MY6-670','ZA','A'),('21','PANEL, R. SHROUD (INNER)','19050-MY6-670','ZA',''),
('22','PIPE COMP., SKID','50360-MY6-670','ZA',''),('23','PIPE, RR. FENDER','80110-MY6-670','ZA',''),('24','PROTECTOR, EX. PIPE','18325-MY6-670','ZA',''),('25','SHROUD, L.','19040-MY6-670','ZA',''),
('26','SHROUD, R.','19030-MY6-670','ZA',''),('27','STAY, L. RR. TURN SIGNAL','33606-MY6-670','ZA',''),('28','STAY, R. RR. TURN SIGNAL','33605-MY6-670','ZA',''),('29','TANK SET, FUEL (WL)','17520-MY6-670','ZA',''),('30','VISOR SET, FR. (WL)','87125-KV6-670','ZA','')]
# known colour per full part number (from names in any source)
colour_by_pn={}
def grab(pn,name):
    m=re.search(r'\*\s*([A-Z]{1,2}-?\d+[A-Z]?)\s*\*',name or '')
    if m: colour_by_pn[norm(pn)]=m.group(1).replace('-','') if m.group(1).startswith('NH-') or m.group(1).startswith('R-') else m.group(1)
for b in c06['blocks']:
    for p in b['parts']: grab(p['partNo'],p['name'])
for a in c98['assemblies']:
    for p in a['parts']: grab(p['part_no'],p['name'])
for k,v in pz.items():
    for r in v['rows']: grab(r['partNo'],r['name'])
# 1998 index
a98={a['code']:a for a in c98['assemblies']}
pn98=collections.defaultdict(set)
for a in c98['assemblies']:
    for p in a['parts']: pn98[norm(p['part_no'])].add(a['code'])
# partzilla index by year
PZMAP={'camshaft':'E  03','rear-brake-caliper':'F  12','rear-brake-master-cylinder':'F  11','side-cover':'F  16','starter-motor':'E  12','starting-motor':'E  12','starting-clutch':'E  11','steering-stem':'F  06','battery':'F  27','cylinder-head-cover':'E  01','handlebar':'F  05','wire-harness':'F  28','carburetor':'E  19','front-brake-caliper':'F  09','fuel-tank':'F  14','rear-fender':'F  24'}
pzyears=collections.defaultdict(set); pzcov=collections.defaultdict(set); pzrows=collections.defaultdict(list)
for k,v in pz.items():
    parts=k.split('__'); yr=parts[0]; asm=parts[-1]; code=PZMAP.get(asm)
    if not code: continue
    pzcov[code].add(yr)
    for r in v['rows']:
        pzyears[(code,norm(r['partNo']))].add(yr); pzrows[(code,yr)].append(r)
out={'bike':'Honda XR650L','modelYear':'2006 (6) USA, 49-state model (XR650L6) with California (AC) variant parts flagged; Honda parts catalogue covering 2001-2006 (CMSNL catalogue id 7415). Cross-checked against the 1998 (W) USA listing of the 1993-2000 catalogue (id 6771) and archived partzilla pages for 2009/2015/2018/2021.',
 'notes':['Rows are transcribed from the CMSNL rendering of the Honda parts catalogue (ref no., Honda part no., Honda abbreviated description, qty). partNo is shown in Honda dash format; partNoRaw is as listed by CMSNL.',
  'years: "verified" lists model-year listings in which this exact part number appears for the same assembly. 2001-2006 catalogue rows are valid for the 2006 model; earlier/later years are only claimed where a listing was actually checked.',
  'Colour codes come from the *CODE* in Honda descriptions; colour names from CMSNL colour tables (NH138 Shasta White, R134 Fighting Red) and partzilla descriptions (NH196 Ross White, NH146M Accurate Silver Metallic, NH1 Black).',
  'Part numbers ending ZA/ZB/ZD etc. are colour-suffixed; the suffix-to-colour assignment per year is in the COLOR TABLE assemblies and in colours.json.',
  'Ref numbers with letters or repeated refs indicate alternatives (serial-number splits / California AC parts / supersessions).'],
 'catalogueSources':['https://www.cmsnl.com/honda-xr650l-2006-6-usa_model35344/partslist/ (CMSNL, dealer fiche of Honda catalogue 7415, 2001-2006) - main',
  'https://www.cmsnl.com/honda-xr650l-1998-w-usa_model7794/partslist/ (CMSNL, Honda catalogue 6771, 1993-2000; scraped by parallel agent into fiche/cmsnl-xr650l-1998-usa-partslist.json)',
  'https://web.archive.org/web/*/https://www.partzilla.com/catalog/honda/motorcycle/20*/xr650l* (archived partzilla dealer fiche pages 2009-2022, partial; raw/wayback-partzilla/)'],
 'assemblies':[]}
def years_for(code,pn):
    y=['2006 (cat. 2001-2006)']
    if code in a98 and pn in {norm(p['part_no']) for p in a98[code]['parts']}: y.insert(0,'1998 (cat. 1993-2000)')
    elif pn in pn98: y.insert(0,'1998 (listed in other assembly %s)'%','.join(sorted(pn98[pn])))
    for yr in sorted(pzyears.get((code,pn),[])): y.append(yr+' (partzilla archive)')
    return y
for b in sorted(c06['blocks'],key=lambda b:(b['code'][0], b['code'])):
    code=b['code']; rows=[]
    refs98={}
    pn06all={norm(q['partNo']) for q in b['parts']}
    if code in a98:
        for p in a98[code]['parts']: refs98.setdefault(p['ref'],[]).append(p)
    for p in b['parts']:
        pn=norm(p['partNo']); name=p['name'] or FILL.get(pn,'(name not provided by source)')
        col=colour_by_pn.get(pn)
        notes=[]
        if p['supersededBy']: notes.append('superseded by '+fmt(p['supersededBy']))
        if p['serialFrom'] or p['serialTo']: notes.append('serial %s-%s'%(p['serialFrom'],p['serialTo']))
        if p['notes']: notes.append(p['notes'])
        if pn.endswith('AC') is False and 'L00' in pn: pass
        if code in a98 and pn not in {norm(x['part_no']) for x in a98[code]['parts']}:
            o98=[x for x in a98[code]['parts'] if norm(x['part_no'])[:5]==pn[:5] and norm(x['part_no']) not in pn06all]
            if o98: notes.append('1998 listing uses: '+'; '.join(fmt(x['part_no'])+' '+(x['name'] or '') for x in o98))
            else: notes.append('not in 1998 listing of this assembly')
        later=[yr for yr in sorted(pzcov.get(code,[])) if (code,pn) in pzyears and yr not in pzyears[(code,pn)]]
        if later: notes.append('not found in archived partzilla listing for '+','.join(later)+' (part no. may have changed or page incomplete)')
        rows.append({'ref':p['ref'],'partNo':fmt(pn),'partNoRaw':p['partNo'],'name':name,'qty':p['qty'],
                     'colour':(col+' '+COLOURS.get(col,'')).strip() if col else None,
                     'years':years_for(code,pn),'notes':'; '.join(notes) or None})
    # later-year differences from partzilla pages: rows whose pn not in 2006
    diffs=[]
    pn06={norm(p['partNo']) for p in b['parts']}
    for (cc,yr),rr in sorted(pzrows.items()):
        if cc!=code: continue
        for r in rr:
            if norm(r['partNo']) not in pn06: diffs.append({'year':yr,'ref':r['ref'].lstrip('0'),'partNo':r['partNo'],'name':r['name']})
    asm={'code':code.replace('  ',' ').strip(),'name':b['name'],'group':b['group'],'diagram':('fiche/'+b['diagram']) if b['diagram'] else None,
         'diagram1998':(('fiche/'+os.path.basename(a98[code]['image_file'])) if code in a98 and a98[code].get('image_file') else None),
         'sourceUrl':b['url'],'parts':rows}
    if diffs: asm['laterYearDifferences']=diffs
    if code in a98:
        only98=[{'ref':x['ref'],'partNo':fmt(x['part_no']),'name':x['name'],'qty':x['qty']} for x in a98[code]['parts'] if norm(x['part_no']) not in pn06all]
        if only98: asm['only1998Listing']=only98
    if code=='COLOR6':
        asm['parts']=[{'ref':r[0],'partNo':r[2],'name':r[1],'qty':None,'colour':'suffix '+r[3]+' for colour code R134 (Fighting Red) scheme','years':['2006'],'notes':('area '+r[4]) if r[4] else None} for r in CT06]
        asm['transcribedFrom']='fiche/COLOR6_COLOR-TABLE-XR650L-06.gif'
    out['assemblies'].append(asm)
out['assemblies'].append({'code':'COLOR1-1993','name':"COLOR TABLE XR650L '93 (from 1993-2000 catalogue)",'group':'colour','diagram':'fiche/cms98_COLOR1_color-table-xr650l-93.gif','sourceUrl':'https://www.cmsnl.com/honda-xr650l-1998-w-usa_model7794/partslist/COLOR1.html',
  'parts':[{'ref':r[0],'partNo':r[2],'name':r[1],'qty':None,'colour':'suffix '+r[3]+' for colour code NH138 (Shasta White) scheme','years':['1993'],'notes':('area '+r[4]) if r[4] else None} for r in CT93]})
pr=sum(len(a['parts']) for a in out['assemblies'])
up=len({norm(p['partNo']) for a in out['assemblies'] for p in a['parts'] if not a['code'].startswith('COLOR')})
out['totals']={'assemblies':len(out['assemblies']),'assembliesWithParts':sum(1 for a in out['assemblies'] if a['parts']),'partRows':pr,'uniqueParts':up}
json.dump(out,open(R+'parts.json','w'),indent=1,ensure_ascii=False)
print(out['totals'])
