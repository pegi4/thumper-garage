"""Independent verification pass (verify-nx650, 2026-12-16).
Marks checked entries with verified true/false + verifiedBy note, applies corrections,
adds derived/estimated geometry entries. Reads/writes only research/nx650/*.json."""
import json, math, shutil
B='/home/pegi4/Documents/motors3d/research/nx650/'
TAG='verify-nx650 2026-12-16'
# ---------------- service-data.json ----------------
sd=json.load(open(B+'service-data.json'))
checked_pages={  # (doc, page-prefix) -> page image used
 ('SM88','1-3'):'pages/sm8889_p005-005.png',
 ('SM88','1-4'):'pages/sm8889_p006-006.png',
 ('SM88','1-5'):'pages/sm8889_p007-007.png',
 ('SM88','1-6'):'pages/sm8889_p008-008.png',
 ('SM88','6-1'):'pages/sm8889_p079-079.png',
 ('SM88','7-1'):'pages/sm8889_p100-100.png',
 ('SM88','12-1'):'pages/sm8889_p141-141.png',
 ('SM88','13-1'):'pages/sm8889_p163-163.png',
 ('SM88','14-1'):'pages/sm8889_p186-186.png',
 ('OM','81'):'pages/om_nx500-650_p41-41.png',
 ('OM','82'):'pages/om_nx500-650_p42-42.png',
 ('OM','83'):'pages/om_nx500-650_p42-42.png',
 ('HDE','NX650_RD02_88_89.pdf p1'):'pages/hondade_leistungsumruestung_RD02_88_89-1.png',
}
n_sd=0
CHECKED_SECTIONS={'general_dimensions','frame','engine','carburetor','drive_train','electrical','front_wheel_suspension_steering','rear_wheel_brake_suspension','hydraulic_brake','cylinder_piston','cylinder_head_valves','torque_frame','torque_engine','power_versions_germany'}
for sec,entries in sd['sections'].items():
    if sec not in CHECKED_SECTIONS: continue
    for e in entries:
        doc=e['source'].get('doc'); page=str(e['source'].get('page',''))
        for (d0,p0),img in checked_pages.items():
            if doc==d0 and (page==p0 or page.startswith(p0+' ') or page.startswith(p0+'(')):
                e['verified']=True
                e['verifiedBy']=f'{TAG}: value re-read on {img}'
                n_sd+=1
                break
# specific notes / corrections
for e in sd['sections']['engine']:
    if e['item']=='Cylinder compression':
        e['note']=(e.get('note') or '')+' | VERIFY: page 1-3 literally prints "125 kPa (12.5 kg/cm2, 178 psi)" - a misprint; 12.5 kg/cm2 = 1226 kPa, 6-1 gives 10.5-12.5 kg/cm2. 1250 kPa kept.'
for e in sd['sections']['front_wheel_suspension_steering']:
    if e['item']=='Torque fork cap bolt':
        e['note']=(e.get('note') or '')+' | VERIFY: SM 12-16 (pdf p156) prints "34 N.m (2.3 kg-m, 17 ft-lb)" - misprint, kg-m/ft-lb confirm 23 N.m (also 1-5 and 12-1 = 23).'
    if e['item'].startswith('Front spokes'):
        e['note']=(e.get('note') or '')+' | VERIFY: qty 32 confirmed on live cmsnl F__1000 page (ref 4, qty 32); photo count inconclusive at available resolution.'
for e in sd['sections']['general_dimensions']:
    if e['item']=='Fuel tank':
        e['note']=(e.get('note') or '')+' | VERIFY/derived: tank part number changes from 17500-MN9-000/-010 (1988-89 catalogues) to 17510-MN9-872 TANK COMP. in the 1990 (L) and 1991 (M) England catalogues (colours.json perCatalogue) - the 16 L capacity in this c.1991 OM most likely belongs to the 1990+ tank; 13 L (SM88) to the 1988-89 tank. Not proven by an OEM statement.'
sd.setdefault('notes',[]).append(f'{TAG}: {n_sd} entries re-read against page images and marked verified:true (0 transcription errors found); see VERIFICATION.md.')
json.dump(sd,open(B+'service-data.json','w'),indent=1,ensure_ascii=False)
print('service-data verified',n_sd)

# ---------------- parts.json (rows tagged by check_bom.py) ----------------
pt=json.load(open(B+'_scripts/verify/parts_tagged.json'))
nv=sum(1 for a in pt['assemblies'] for r in a['parts'] if 'verified' in r)
pt['verification']={'by':TAG,'method':'40 random rows from 8 assemblies (F__0800,F__1000,F__1400,F__2900,F__2300,E__1200,F__2400,F__1500) compared with freshly re-fetched cmsnl pages (raw/verify-cmsnl-refetch/); full part-number set of those 8 assemblies also compared','rowsChecked':nv,'rowsMatching':sum(1 for a in pt['assemblies'] for r in a['parts'] if r.get('verified') is True),'assemblySetDiffs':'none (all part numbers on live pages present in parts.json and vice versa)'}
json.dump(pt,open(B+'parts.json','w'),indent=1,ensure_ascii=False)
print('parts rows tagged',nv)

# ---------------- dimensions.json ----------------
dm=json.load(open(B+'dimensions.json'))
pages_ok=['p1-3','p1-4','p6-1','p7-1','p12-1','p13-1','p14-1']
nd=0
for x in dm['entries']:
    s=x['source']; n=s.get('note') or ''; k=x['key']
    s_url=s.get('url') or ''
    if s['type']=='oem-manual' and 'enduro.team' in s_url and any(n.startswith(p) for p in pages_ok):
        x['verified']=True; x['verifiedBy']=f'{TAG}: re-read on SM page image'; nd+=1
    if k.startswith('final.') and 'jtsprockets' in s_url and k in ('final.front_sprocket.jt_part_1988','final.rear_sprocket.teeth_1988','final.rear_sprocket.jt_part','final.chain.pitch','final.chain.links_1988'):
        x['verified']=True; x['verifiedBy']=f'{TAG}: re-fetched https://www.jtsprockets.com/catalogue/model/s619 (JTF306 15T, JTR245/3 45T, 520, length 108)'; nd+=1
    if 'ng-brakes' in s_url and k in ('brake.front.disc.od','brake.front.disc.id','brake.front.disc.thickness_aftermarket','brake.front.disc.bolt_hole_dia','brake.front.disc.hole_spacing_a','brake.front.disc.hole_spacing_b'):
        x['verified']=True; x['verifiedBy']=f'{TAG}: re-fetched NG Brakes 046 listing (256/144/4 mm, 4 holes D10, A118, B166; applications NX650 88/92 and 92/04)'; nd+=1
    if k in ('brake.front.disc.bolt_count','wheel.front.spoke_count','wheel.rear.spoke_count','wheel.rear.cush_rubbers','final.rear_sprocket.oem_fix','final.front_sprocket.teeth'):
        if 'cmsnl' in s_url:
            x['verified']=True; x['verifiedBy']=f'{TAG}: re-fetched cmsnl page, ref/qty match'; nd+=1
    # corrections
    if k=='brake.front.disc.hole_pcd':
        x['value']=203.7; x['verified']=False
        x['correction']=f'{TAG}: was 203.1; sqrt(118^2+166^2)=203.67 mm. Only valid if the 4 holes sit on a 118x166 rectangle (assumption).'
    if k=='final.ratio_eu_1988':
        x['verified']=False
        x['correction']=(f'{TAG}: JT page s619 confirms 15/45 for "NX650 J 1988" but does not say Europe; key name "eu" is unsupported. '
            'OM (c.1991, EU codes) gives 3.133 = 47/15 for all EU except SW (3.000) and IIG (3.333). JT lists 47T only from 1991 (s621). '
            'Best reading: 1988-90 45/15 + 108-link chain; 1991-94 47/15 + 110 links. Treat 1988 EU 45T as aftermarket-spec, unconfirmed by OEM.')
    if k=='fork.front_wheel_bearing_tools':
        x['verified']=False
        x['correction']=f'{TAG}: parts catalogue F__1000 ref 24 = 96140-62020-10 = 6202 (15x35x11), not 6302. Tool list only implies 15 mm bore; 32x35 attachment matches 6202 OD 35. Note "6302" was wrong.'
    if k=='fork.tube.od':
        x['source']['type']='secondary-web'
        x['verified']=False
        x['correction']=f'{TAG}: Wikipedia states "41mm tubes" with no inline citation (checked 2026-12-16). Not an aftermarket maker spec and not in any OEM doc found. Plausible but UNVERIFIED; fork seal set 51490-KF0-305 / dust seal 91254-KF0-003 carry no size in their names.'
    if k=='electrical.headlight.bulb_type':
        x['source']['type']='estimated'; x['verified']=False
    if k=='overall.seat_height':
        x['note2']=f'{TAG}: 1991 (M) EU studio photo suggests seat-top silhouette ~0.92-0.95 m; inflated by camera elevation (far edge of wide seat top). 1990+ seat is a different part (77200-MW2-000). Keep 870 as OEM value for 1988-89.'

# new derived / estimated geometry entries (see MODELING-SHEET.md for derivation)
PH='fiche/model-photos/cmsnl-nx650-1991-m-england-3898.jpg (cmsnl studio side photo, 1991 M England white/blue; scale 3.369 mm/px from EU wheelbase 1442 mm; pixel coords in MODELING-SHEET.md)'
OMs='OM p.81-82 (EU)'
def add(key,comp,val,unit,typ,note,unc=None):
    e={'key':key,'component':comp,'value':val,'unit':unit,'source':{'type':typ,'note':note},'addedBy':TAG}
    if unc is not None: e['uncertainty_mm']=unc
    dm['entries'].append(e)
R_f=21*25.4/2+0.9*90; R_r=17*25.4/2+0.9*120
cas=math.radians(28.5); trail=115; WB=1442
off=R_f*math.sin(cas)-trail*math.cos(cas)
add('geometry.fork_offset_total','steering',round(off,1),'mm','derived',f'offset = R_f*sin(caster) - trail*cos(caster); R_f={R_f:.1f} (nominal 90/90-21), caster 28.5 deg, trail 115 ({OMs}). With US trail 117: {R_f*math.sin(cas)-117*math.cos(cas):.1f}. Sum of triple-clamp offset + any axle offset.',5)
add('geometry.steering_axis_ground_x','steering',WB+trail,'mm','derived','x where steering axis meets ground = wheelbase + trail (rear axle x=0)',3)
add('geometry.front_axle_height_nominal','front wheel',round(R_f,1),'mm','derived','unloaded nominal tyre radius 90/90-21; photo-measured loaded radius ~337 mm',10)
add('geometry.rear_axle_height_nominal','rear wheel',round(R_r,1),'mm','derived','unloaded nominal tyre radius 120/90-17; photo-measured loaded radius ~315 mm',10)
add('geometry.swingarm_pivot_x','frame',510,'mm','estimated','pivot cap 90302-MN9-000 located at px (327.5,385) in '+PH+'; cross-check 1988 US photo (perspective) gives ~529 mm swingarm length',20)
add('geometry.swingarm_pivot_height','frame',408,'mm','estimated','photo: 83 mm above rear axle (+10 mm tyre-squish correction) - '+PH,20)
add('geometry.swingarm_length_axle_to_pivot','swingarm',517,'mm','estimated','sqrt(510^2+83^2); chain-adjuster position as photographed; 1990+ swingarm 52100-MW2-780 differs from 1988 52100-MN9-000',20)
add('geometry.bottom_bridge_underside_height','steering',862,'mm','estimated','fork-boot tops (SM 12-16: boots pulled up to bottom bridge) at photo y=250 px; on steering axis x~1089 mm - '+PH,25)
add('geometry.windscreen_top_height_photo','cowl',1246,'mm','estimated','photo px (515,136); OEM overall height 1223 (OM) / 1220 (SM) = top of screen. Use OEM.',15)
add('geometry.overall_length_photo','vehicle',2207,'mm','estimated','photo px 52..707 (tail-plate stay tip to front tyre); OEM 2185 (OM EU) - photo scale ~1% high',20)
add('geometry.ground_clearance_photo','vehicle',256,'mm','estimated','skid plate bottom at photo y=430 px; OEM 255 (SM 1-3) - validates photo scale',10)
add('geometry.clutch_cover_centre','engine',{'x':681,'y':465},'mm','estimated','large round right-crankcase-cover boss centre at photo px (378,368), r~84 mm - '+PH,25)
add('geometry.engine_mount_width','frame/engine',220,'mm','estimated','rear-lower engine through-bolt 90117-KK0-000 BOLT FLNG 10X242 (F__2900 ref 33) minus ~22 mm nut/flange -> ~220 mm across outer frame plates',15)
add('tyre.front.rim_size_typical','front wheel','1.60x21 (WM1)','text','estimated','ETRTO standard rim for 90/90-21; rim 44701-MN9-003 carries no size in name - NOT verified',None)
add('tyre.rear.rim_size_typical','rear wheel','2.15x17 (MT2.15)','text','estimated','ETRTO standard rim for 120/90-17; rim 42701-MN9-003 carries no size - NOT verified',None)
dm['counts']={'entries':len(dm['entries']),'byType':{}}
for x in dm['entries']:
    t=x['source']['type']; dm['counts']['byType'][t]=dm['counts']['byType'].get(t,0)+1
dm['verification']={'by':TAG,'entriesMarkedVerifiedTrue':sum(1 for x in dm['entries'] if x.get('verified') is True),'entriesMarkedVerifiedFalse':sum(1 for x in dm['entries'] if x.get('verified') is False)}
json.dump(dm,open(B+'dimensions.json','w'),indent=1,ensure_ascii=False)
print('dimensions verified', dm['verification'], 'offset',round(off,1))
