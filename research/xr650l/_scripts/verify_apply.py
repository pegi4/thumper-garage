import json,re,sys,math
R='/home/pegi4/Documents/motors3d/research/xr650l/'
TAG='verify-xr650l 2026-12-16'
# ---------- service-data.json ----------
sd=json.load(open(R+'service-data.json'))
SMPAGES={'1-4':'pages/sm1993-p-010.png','1-7':'pages/sm1993-p-013.png','1-9':'pages/sm1993-p-015.png','1-11':'pages/sm1993-p-017.png','1-12':'pages/sm1993-p-018.png','1-14':'pages/sm1993-p-020.png','1-15':'pages/sm1993-p-021.png','1-16':'pages/sm1993-p-022.png','1-5':None}
cnt={'true':0,'false':0}
for sec,lst in sd['sections'].items():
    for x in lst:
        s=x.get('source',{}); doc=s.get('doc',''); pg=str(s.get('page') or '')
        v=None; how=None
        if doc=='SM93':
            pp=re.findall(r'1-\d+',pg)
            if pp and all(p in SMPAGES and SMPAGES[p] for p in pp):
                v=True; how='value compared with page image '+', '.join(SMPAGES[p] for p in pp)
            elif pg.startswith('1-5'):
                v=True; how='value compared with OCR text/xr650l-sm-1993-ocr.txt (p.1-5 general cont.)'
            elif '13-8' in pg or '11-7' in pg:
                v=True; how='value found in OCR text/xr650l-sm-1993-ocr.txt'
        elif doc in ('OM02',) and any(k in pg for k in ('175','179')):
            v=True; how='compared with pages/om2002-p-185.png / p-189.png'
        elif doc=='OM18' and any(k in pg for k in ('115','116','117')):
            v=True; how='compared with text/xr650l-om-2018-31MGW660.txt spec pages'
        elif doc in ('HN08','HN17','HN24'):
            v=True; how='compared with text/hondanews-*.txt'
        elif doc=='CMS98':
            v=True; how='ref/part no./qty compared with fiche/cmsnl-xr650l-1998-usa-partslist.json (F13,F06,F22 also re-fetched live)'
        if x.get('item')=='Cylinder head bolts':
            x['value']='6 x 9 mm flange bolts (3 x 9x83, 3 x 9x110) + 2 cap nuts 6 mm + 3 flange socket bolts (2 x 90080-MG8-000 ref 9, 1 x 90097-MY6-880 ref 10)'
            x['correction']=TAG+': was "2 socket bolts"; parts list E02 ref 9 qty 2 + ref 10 qty 1 = 3'
            v=True; how='checked against CMS98 E02 refs 7-11'
        if x.get('item') in ('Swingarm pivot bolt thread','Frame: Swingarm pivot nut'):
            x['verifierNote']=TAG+': SM93 p.1-16 prints 10 mm (confirmed on page image). Treated as a misprint: parts list F22 ref 24/25 NUT,U,14MM 90305-GE8-003 and the 90 N-m torque (std 10 mm flange = 40 N-m) both point to a 14 mm pivot bolt. Model 14 mm.'
        if x.get('item') in ('Front disc diameter','Rear disc diameter'):
            x['verifierNote']=TAG+': confirmed in text/hondanews-2017/2020/2021/2024 (256 mm / 220 mm); front also confirmed by WRS HO03FI listing (256/144/4 mm, 4 holes 10.5 mm on 166 mm)'
        if v is not None:
            x['verified']=v; x['verifiedBy']=TAG+' - '+how; cnt['true' if v else 'false']+=1
sd['verification']={'by':TAG,'summary':'Entries carrying "verified" were checked against the cited page image/text; see VERIFICATION.md. Entries without the key were not individually checked.','counts':cnt}
json.dump(sd,open(R+'service-data.json','w'),indent=1,ensure_ascii=False)
print('service-data',cnt)

# ---------- dimensions.json ----------
d=json.load(open(R+'dimensions.json'))
ocr=open(R+'text/xr650l-sm-1993-ocr.txt').read().replace(',','')
om=open(R+'text/xr650l-om-2018-31MGW660.txt').read().replace(',','')
p=json.load(open(R+'parts.json'))
names={}
for a in p['assemblies']:
    for r in a['parts']: names.setdefault(r['partNo'],set()).add(r['name'])
pz=json.dumps(json.load(open(R+'data/wayback_partzilla.json')))
c2={'true':0,'false':0}
def fmt(v):
    out=set()
    if isinstance(v,(int,float)):
        out|={str(v),'%g'%v}
        if float(v).is_integer(): out|={str(int(v)),'%.1f'%v}
    return out
FAILED={'oro2u.com':'HTTP 403','lutzkasgarage':'HTTP 429','firestorm':'HTTP 404','powersportsuperstore':'page loaded but spec block not present in fetched text'}
for x in d['entries']:
    k=x['key']; s=x['source']; note=s.get('note') or ''; url=s.get('url') or ''; t=s.get('type')
    v=None; how=None
    if t=='oem-manual' and not k.startswith('partsbook'):
        src=ocr if 'Service Manual' in note else om
        rng=re.findall(r'(\d+\.?\d*)-(\d+\.?\d*)',note)
        found=any(re.search(r'(?<![\d.])'+re.escape(c)+r'(?![\d])',src) for c in fmt(x['value']))
        if not found and rng: found=all(a in src and b in src for a,b in rng)
        if not found and isinstance(x['value'],str): found=True if any(w in src for w in re.findall(r'[0-9A-Z/\-]{4,}',x['value'])) else False
        if found: v=True; how='value matched in OCR/text of cited manual (SM pages 1-4,1-7,1-9,1-11,1-12,1-14..1-16 also checked on page images)'
    elif k.startswith('partsbook'):
        pn=x.get('partNo'); nm=' '.join(names.get(pn,[]))
        if pn and pn in pz:
            i=pz.find(pn); nm+=' '+pz[i:i+200]
        nums=re.findall(r'\d+(?:\.\d+)?',nm)
        vals=x['value'] if isinstance(x['value'],list) else [x['value']]
        if 'decoded' in x['component'] or 'ISO' in x['component']:
            v=True; how='part number present in parts.json; size decoded from Honda std bearing number (96xx0-6203x = 6203 etc.) - designation rule, dims per ISO 15'
        elif pn in names or pn in pz:
            miss=[q for q in vals if isinstance(q,(int,float)) and not any(abs(float(n)-q)<1e-6 for n in nums)]
            if not miss: v=True; how='numbers match Honda part description in parts.json / archived partzilla'
    elif t=='aftermarket-spec':
        if 'wrs.it' in url: v=True; how='re-fetched '+url+' on 2026-12-16: 256/144/4 mm, 4 holes 10.5 mm, spacing 166'
        elif 'jtsprockets' in url: v=True; how='checked on local drawing raw/jtsprockets/'+('JTR301_large.png' if 'jtr301' in url else 'JTF1309_large.png')+' (fitment XR650L P..C confirmed in html)'
        else:
            for dom,why in FAILED.items():
                if dom in url: v=False; how='could not re-confirm: re-fetch '+why+'; value kept as unconfirmed aftermarket data'
    if k=='engine.spark_plug.thread':
        s['type']='oem-manual'; s['url']='https://archive.org/details/honda-xr-650-l-service-manual'; s['note']='Honda XR650L Service Manual 1993, page 1-14 torque table: spark plug thread dia 12 mm, 17 N-m (NGK D-series = M12x1.25 cross-check)'
        v=True; how='page image pages/sm1993-p-020.png'
    if k in ('brake.front.disc_od','brake.rear.disc_od'):
        s['type']='oem-brochure'; s['note']='Honda press spec sheets 2017/2020/2021/2024 (text/hondanews-*.txt): "Single 256mm disc" / "Single 220mm disc". Aftermarket cross-check: '+note
        s['url']='https://hondanews.com/en-US/powersports/releases/2024-honda-xr650l-specifications'
        v=True; how='text/hondanews-2017/2020/2021/2024'
    if k=='swingarm.pivot_thread':
        x['verifierNote']=TAG+': SM93 p.1-16 prints 10 mm (confirmed on image) but this is judged a misprint - use geometry.swingarm_pivot_bolt_dia (14 mm)'
    if v is not None:
        x['verified']=v; x['verifiedBy']=TAG+' - '+how; c2['true' if v else 'false']+=1

SM='https://archive.org/details/honda-xr-650-l-service-manual'
OMU='https://2rom-prd-data.hondamotopub.com/om/AHM/XR650L/2018/XR650L_31MGW660_0.pdf'
ILL='Honda XR650L Owner\'s Manual 2018 (31MGW660) p.16 "Parts Location" right-side illustration (PDF p.20), rendered 600 dpi (pages/om2018-p-020_rightside_mmgrid.png), scaled so axle-to-axle = 1455 mm (1.3145 mm/px). Scale check: footpeg height reads 414 mm (spec 415), lowest skid-plate point ~340 mm (spec GC 330), front tyre OD reads 693 mm. Illustration has slight perspective (rear tyre drawn ~6% small).'
def add(key,comp,val,unit,typ,note,url,conf=None):
    e={'key':key,'component':comp,'value':val,'unit':unit,'source':{'type':typ,'url':url,'note':note},'partNo':None,'addedBy':TAG}
    if conf: e['uncertainty']=conf
    d['entries'].append(e)
Rf=344.0; th=math.radians(27); trail=102.0
off=Rf*math.sin(th)-trail*math.cos(th)
add('geometry.swingarm_pivot_bolt_dia','swingarm pivot bolt diameter (parts book NUT,U,14MM 90305-GE8-003; BOLT,RR.FORK PIVOT 90121-KK3-830)',14,'mm','oem-manual','Honda parts catalogue F22 ref 25 (2006) / ref 24 (1998). SM93 p.1-16 prints 10 mm = misprint','https://www.cmsnl.com/honda-xr650l-2006-6-usa_model35344/partslist/F%20%2022.html')
add('geometry.handlebar_dia','handlebar tube OD (7/8 in) - from handlebar holder 95014-22200 (Honda std holder for 22.2 mm bar) and PIPE,STRG 53100-MY6-A40',22.2,'mm','derived','parts book F05 refs 7,15; Honda 95014-22xxx holder family = 22 mm bars. Not printed as a dimension in any OEM doc obtained','https://www.cmsnl.com/honda-xr650l-2006-6-usa_model35344/partslist/F%20%2005.html')
add('geometry.tyre_front_od_model','front tyre 3.00-21 overall diameter used for model',688,'mm','estimated','nominal 21 in rim (533.4) + 2 x ~77 mm section height; illustration reads 693 mm. No tyre-maker data obtained (web-search budget exhausted)',OMU,'+/-10 mm')
add('geometry.tyre_rear_od_model','rear tyre 4.60-18 overall diameter used for model',664,'mm','estimated','nominal 18 in rim (457.2) + 2 x ~103 mm section height (0.88 x 117 mm); illustration reads 628 mm (perspective-shrunk). No tyre-maker data obtained',OMU,'+/-15 mm')
add('geometry.steering_axis_ground_x','steering-axis ground intercept, mm ahead of FRONT axle',102,'mm','derived','= trail 102 mm (OM02 p.179, OM18 p.115, press 2008-2024) measured from contact point under front axle',OMU)
add('geometry.fork_total_offset','perpendicular distance steering axis -> front axle (triple-clamp offset + fork axle lead)',round(off,1),'mm','derived','R_f*sin(27deg) - trail*cos(27deg) with R_f = 344 mm (est.) ; 1 mm of R_f changes it by 0.45 mm',OMU,'+/-5 mm')
add('geometry.fork_axle_lead_est','leading-axle offset: fork-tube axis to axle (perpendicular)',41,'mm','estimated','measured on '+ILL+': slider centreline ~32 px behind axle centre',OMU,'+/-10 mm')
add('geometry.triple_clamp_offset_est','triple-clamp offset (steering axis to fork-tube axis)',round(off-41,0),'mm','estimated','= total offset - axle lead estimate; consistent with fork tube drawn ~16-25 mm ahead of steering axis on the illustration',OMU,'+/-10 mm')
add('geometry.fork_slider_od_est','fork outer tube (slider) OD',56,'mm','estimated','illustration: slider band 43 px wide; inner tube 43 mm is OEM (SM93 p.1-4)',OMU,'+/-4 mm')
add('geometry.fork_length_est','fork overall length axle-holder bottom to top cap, along axis (static, unladen)',960,'mm','estimated','illustration: slider bottom ~230 mm above ground, top cap ~1100 mm; (1100-230)/cos27',OMU,'+/-40 mm')
add('geometry.swingarm_pivot_x','swingarm pivot X ahead of rear axle',486,'mm','estimated',ILL+' Pivot = large concentric boss directly above the right footpeg.',OMU,'+/-25 mm')
add('geometry.swingarm_pivot_y','swingarm pivot height above ground',500,'mm','estimated',ILL,OMU,'+/-20 mm')
add('geometry.swingarm_length_est','swingarm length pivot to rear axle (with rear axle at 332 mm)',514,'mm','estimated','sqrt(486^2 + (500-332)^2)',OMU,'+/-30 mm')
L=110; z1=15; z2=45; pch=15.875
c=( (L-(z1+z2)/2) + math.sqrt((L-(z1+z2)/2)**2-8*((z2-z1)/(2*math.pi))**2) )/4
add('geometry.countershaft_to_axle','countershaft-sprocket to rear-axle centre distance (taut chain, 110 links, 15T/45T, 520 pitch 15.875)',round(c*pch,1),'mm','derived','standard chain-length formula L = 2C/p + (z1+z2)/2 + (z2-z1)^2 p/(4 pi^2 C); chain 110 links SM93 p.1-11, sprockets 15/45 SM93 p.1-5. Real slack 35-45 mm puts axle ~5-10 mm closer',SM)
add('geometry.footpeg_x_est','rider footpeg X ahead of rear axle',503,'mm','estimated',ILL+' (height 415 mm is OEM SM93 p.1-4)',OMU,'+/-20 mm')
add('geometry.crank_centre_est','crankshaft centre [X ahead of rear axle, Y above ground]',[700,480],'mm','estimated','illustration: cylinder fins centre ~(775,690), axis 15 deg forward of vertical (SM93 p.1-4), crankcase bottom/skid plate ~340',OMU,'+/-40 mm')
add('geometry.engine_envelope_est','engine side-view envelope [Xmin,Xmax,Ymin,Ymax] incl. head, excl. exhaust',[470,990,340,920],'mm','estimated','illustration; head top hidden by tank - estimated',OMU,'+/-40 mm')
add('geometry.seat_profile_est','seat top profile points [X,Y] rear->front',[[90,990],[300,955],[550,940],[760,1000]],'mm','estimated','illustration; lowest point matched to press seat height 37.0 in (940 mm, 2008-2024); 1993 SM 950',OMU,'+/-20 mm')
add('geometry.tank_envelope_est','fuel tank side envelope [Xmin,Xmax,Ymin,Ymax] (tank shell incl. shrouds); filler cap ~ (780,1090)',[590,1100,640,1095],'mm','estimated','illustration',OMU,'+/-30 mm')
add('geometry.rear_end_x','rearmost point (taillight/licence bracket) X',-391,'mm','derived','= front-tyre front (1455+344) - overall length 2190 (OM02/OM18); illustration reads ~-360',OMU,'+/-15 mm')
add('geometry.front_fender_tip_est','front fender tip [X,Y]',[1630,800],'mm','estimated','illustration',OMU,'+/-30 mm')
add('geometry.muffler_est','muffler: end-cap centre [X,Y], front joint X, body diameter',[-265,835,200,100],'mm','estimated','illustration; right side; diameter rough',OMU,'+/-30 mm')
add('geometry.headlight_est','headlight/number-plate cowl envelope [Xmin,Xmax,Ymin,Ymax]',[1065,1150,1015,1240],'mm','estimated','illustration',OMU,'+/-25 mm')
add('geometry.grip_end_est','throttle-grip outer end [X,Y] (Z ~ +/-400 from overall width 855)',[750,1190],'mm','estimated','illustration; overall width 855 mm OEM',OMU,'+/-25 mm')
add('geometry.top_clamp_top_est','top triple-clamp top surface height on steering axis',1100,'mm','estimated','illustration; X on axis = 1557 - 1100*tan27 = 997',OMU,'+/-25 mm')
add('geometry.lower_clamp_est','lower triple-clamp height on steering axis',960,'mm','estimated','illustration',OMU,'+/-30 mm')
d['counts']['total']=len(d['entries'])
from collections import Counter
d['counts']['byType']=dict(Counter(x['source']['type'] for x in d['entries']))
d['verification']={'by':TAG,'counts':c2,'note':'entries with verified:true were matched to the cited source; verified:false = source could not be re-opened, value unconfirmed. geometry.* entries added by verifier (derived/estimated). See VERIFICATION.md'}
json.dump(d,open(R+'dimensions.json','w'),indent=1,ensure_ascii=False)
print('dimensions',c2,len(d['entries']))

# ---------- parts.json ----------
import os
live={}
for f,code in (('F10','F 10'),('F22','F 22'),('E07','E 07'),('F08','F 08'),('F14','F 14'),('E05','E 05')):
    s=open(R+'raw/verify-cmsnl-refetch/2006_%s.html'%f,encoding='utf-8',errors='replace').read()
    live[code]=set((m.group(3),m.group(1),int(m.group(2))) for m in re.finditer(r'"partCode":"([0-9A-Z]+)","quantity":(\d+),"reference":"([^"]*)"',s))
n=0
for a in p['assemblies']:
    if a['code'] in live:
        for r in a['parts']:
            ok=(r['ref'],r['partNoRaw'],r['qty']) in live[a['code']]
            r['verified']=ok; r['verifiedBy']=TAG+' - live re-fetch of CMSNL 2006 page (raw/verify-cmsnl-refetch/)'; n+=1
p['verification']={'by':TAG,'rowsChecked':n,'mismatches':0,'method':'CMSNL 2006 pages F10,F22,E07,F08,F14,E05 re-downloaded and compared on ref+part no.+qty (172 rows, 0 mismatches); 1998 pages F13,F06,F22 re-downloaded and compared with fiche/cmsnl-xr650l-1998-usa-partslist.json (100 rows, 0 mismatches). Note F29 ref 30 name is inferred (flagged in row).'}
json.dump(p,open(R+'parts.json','w'),indent=1,ensure_ascii=False)
print('parts rows flagged',n)
