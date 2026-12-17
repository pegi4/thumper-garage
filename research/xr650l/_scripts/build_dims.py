import json,re,os
R='/home/pegi4/Documents/motors3d/research/xr650l/'
ns={}; exec(open(R+'_scripts/dims_manual.py').read(),ns); E=ns['E']
parts=json.load(open(R+'parts.json'))
c98=json.load(open(R+'fiche/cmsnl-xr650l-1998-usa-partslist.json'))
pz=json.load(open(R+'data/wayback_partzilla.json'))
ISO={'6001':(12,28,8),'6201':(12,32,10),'6202':(15,35,11),'6203':(17,40,12),'6204':(20,47,14),'6205':(25,52,15),'6301':(12,37,12),'6302':(15,42,13),'6303':(17,47,14),'6304':(20,52,15),'6305':(25,62,17),'6904':(20,37,9),'6002':(15,32,9),'6003':(17,35,10),'6004':(20,42,12),'6005':(25,47,12),'6205':(25,52,15),'6206':(30,62,16),'6305':(25,62,17),'6306':(30,72,19)}
seen=set(); auto=[]
ns2={}; exec(open(R+'_scripts/build_parts.py').read().split('c06=json.load')[0]+'\n',ns2)
def fmt(s):
    s=s.replace('-','').strip()
    if len(s)<10: return s
    if re.search('[A-Z]',s[5:8]): return '-'.join(x for x in [s[:5],s[5:8],s[8:11],s[11:]] if x)
    if len(s)==10: return s[:5]+'-'+s[5:]
    if len(s)==11: return s[:5]+'-'+s[5:8]+'-'+s[8:]
    if len(s)==12: return s[:5]+'-'+s[5:10]+'-'+s[10:]
    if len(s)==13: return s[:5]+'-'+s[5:8]+'-'+s[8:11]+'-'+s[11:]
    return s
byPn={}
def add(key,comp,val,src,pn,typ='oem-manual',note=''):
    pnf=fmt(pn)
    if pnf in byPn:
        e=byPn[pnf]
        if note.split(',')[0] not in e['source']['note']: e['source'].setdefault('alsoListedIn',[]).append(note.split(';')[0])
        return
    key='partsbook.'+key.split('.')[1].replace('pz','')+'.'+pnf
    if 'X55' in comp and 'SEAL' in comp: note+='; printed 20X35X55 - width probably 5.5 mm (decimal point omitted in abbreviated description)'
    e=dict(key=key,component=comp,value=val,unit='mm',source=dict(type=typ,url=src,note=note),partNo=pnf)
    byPn[pnf]=e; auto.append(e); return
    auto.append(dict(key=key,component=comp,value=val,unit='mm',source=dict(type=typ,url=src,note=note),partNo=pn))
def num(x): return float(x) if '.' in x else int(x)
def handle(asm,pn,name,src,srcnote):
    n=(name or '').upper().replace(' X ','X')
    pnk=pn
    base='partsbook.%s.%s'%(asm.replace(' ',''),pn)
    m=re.search(r'(?<![\d.])(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)(?:X(\d+(?:\.\d+)?))?',n)
    if re.search(r'BOLT|SCREW|STUD',n) and m and not m.group(3):
        add(base,'fastener thread dia x length: '+name,[num(m.group(1)),num(m.group(2))],src,pn,note=srcnote+'; Honda description gives nominal thread dia x underhead length'); return
    if re.search(r'O-RING|ORING',n) and m:
        add(base,'O-ring ID x cross-section: '+name,[num(m.group(1)),num(m.group(2))],src,pn,note=srcnote); return
    if re.search(r'SEAL',n) and m and m.group(3):
        add(base,'seal ID x OD x width: '+name,[num(m.group(1)),num(m.group(2)),num(m.group(3))],src,pn,note=srcnote); return
    if re.search(r'BRG|BEARING',n) and m and m.group(3):
        add(base,'bearing ID x OD x width: '+name,[num(m.group(1)),num(m.group(2)),num(m.group(3))],src,pn,note=srcnote); return
    if re.search(r'DOWEL|PIN|COLLAR|WASHER|ROLLER|CLIP|SPRING',n) and m:
        vals=[num(g) for g in m.groups() if g]
        add(base,'size (as listed) of '+name,vals,src,pn,note=srcnote+'; numbers as printed in Honda description'); return
    mb=re.search(r'\((6\d{3})\)',n)
    if mb and mb.group(1) in ISO:
        add(base,'ball bearing %s ID x OD x width (ISO 15): %s'%(mb.group(1),name),list(ISO[mb.group(1)]),src,pn,'derived',srcnote+'; designation in Honda description, dims from ISO 15 standard table'); return
    ms=re.match(r'961[04]0-?6(\d{3})0',pn.replace('-',''))
    if ms or re.match(r'961[04]06\d{3}0',pn.replace('-','')):
        des='6'+pn.replace('-','')[6:9]
        if des in ISO:
            add(base,'ball bearing %s (decoded from Honda std part no. 961x0-%s0) ID x OD x width'%(des,des),list(ISO[des]),src,pn,'derived',srcnote+'; Honda standard bearing numbering 96100/96140-6xxx0 encodes ISO designation (confirmed e.g. 96100-62010-00 = 6201 on partzilla); dims from ISO 15'); return
    mn=re.search(r'NUT.*?(\d+)\s*MM',n)
    if mn: add(base,'nut thread size: '+name,num(mn.group(1)),src,pn,note=srcnote); return
    mt=re.search(r'(\d+\.\d+-\d+|\d+/\d+-\d+)',n)
    if re.search(r'TIRE|TUBE|FLAP',n) and mt: add(base,'tyre/tube size: '+name,mt.group(1),src,pn,note=srcnote); return
for a in parts['assemblies']:
    if a['code'].startswith('COLOR'): continue
    for p in a['parts']: handle(a['code'],p['partNo'],p['name'],a['sourceUrl'],'Honda parts catalogue 2001-2006 (CMSNL 2006 listing), assembly %s %s'%(a['code'],a['name']))
for a in c98['assemblies']:
    for p in a['parts']:
        pn=p['part_no']; handle(a['code'],pn,p['name'],a['page_url'],'Honda parts catalogue 1993-2000 (CMSNL 1998 listing), assembly %s'%a['code'])
for k,v in pz.items():
    yr,_,asm=k.partition('__'); asm=k.split('__')[-1]
    for r in v['rows']:
        handle('pz'+yr+'.'+asm,r['partNo'],r['name'],'https://web.archive.org/web/2019*/https://www.partzilla.com/catalog/honda/motorcycle/'+k.replace('__','/'),'partzilla %s %s (archived)'%(yr,asm))
allE=[e for e in E]+auto
out={'bike':'Honda XR650L','modelYearBasis':'1993 service manual + 2001-2006 parts catalogue; values valid 1993-2024 unless noted',
 'unitsNote':'unit mm unless stated; list values are [d, L] for fasteners, [ID, section] for O-rings, [ID, OD, width] for seals/bearings',
 'sourceTypes':{'oem-manual':'Honda service manual / owner manual / parts catalogue description','oem-brochure':'Honda press spec sheet','aftermarket-spec':'replacement-part maker/retailer published data','derived':'computed or decoded','estimated':'estimate, not published'},
 'entries':allE}
out['counts']={'total':len(allE),'manual':len(E),'fromPartsBookNames':len(auto),'byType':{t:sum(1 for e in allE if e['source']['type']==t) for t in ['oem-manual','oem-brochure','aftermarket-spec','derived','estimated','owner-measured']}}
json.dump(out,open(R+'dimensions.json','w'),indent=1,ensure_ascii=False)
print(out['counts'])
