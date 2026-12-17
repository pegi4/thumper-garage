# usage: python3 -I build_dimensions.py <bike_dir>
import json,sys,os,math
B=sys.argv[1]
sd=json.load(open(os.path.join(B,'service-data.json'))); SRC={s['id']:s for s in sd['sources']}
def row(sec,item,group=None,idx=None):
    rows=sd['sections'][sec]
    if idx is not None: return rows[idx]
    for r in rows:
        if r['item']==item and (group is None or r.get('group')==group): return r
    raise KeyError((sec,item,group))
def S(r):
    s=r['source']; doc=SRC[s['doc']]
    return {'type':s['nature'],'doc':doc['title']+' '+doc.get('partNo',''),'docId':s['doc'],'page':s.get('page'),'pdf_page':s.get('pdfPage'),'url':doc.get('url'),'quote':s.get('quote')}
E=[]
def add(key,comp,value,unit,source,tag,verified=None,ver=None,tol=None,notes=None,**kw):
    e={'key':key,'component':comp,'value':value,'unit':unit,'tag':tag,'source':source}
    if tol is not None: e['tol']=tol
    if notes: e['notes']=notes
    e['verified']=verified; e['verification']=ver or ('transcribed from SM text layer; not yet re-read on page image' if tag=='oem-manual' else None)
    e.update(kw); E.append(e)
def oem(key,comp,sec,item,value,unit,group=None,idx=None,verified=None,ver=None,notes=None,**kw):
    r=row(sec,item,group,idx)
    v=verified if verified is not None else r.get('verified'); vt=ver or r.get('verification')
    add(key,comp,value,unit,S(r),'oem-manual' if r['source']['nature'] in ('oem-manual',) else ('oem-brochure' if r['source']['nature']=='oem-brochure' else 'secondary'),v,vt,notes=notes,**kw)
G='general_specs'; EN='engine_specs'; CH='chassis_specs'
# vehicle
oem('vehicle.length','vehicle',G,'Overall length',2095,'mm')
oem('vehicle.width','vehicle',G,'Overall width',750,'mm')
oem('vehicle.height','vehicle',G,'Overall height',1215,'mm',notes='FZ6-S (half fairing, to screen top). FZ6-N naked: 1085 mm (SM04N). Photo check: screen top of a US FZ6 on centre stand scales to ~1225 mm.')
oem('vehicle.seat_height','vehicle',G,'Seat height',795,'mm')
oem('vehicle.wheelbase','vehicle',G,'Wheelbase',1440,'mm')
oem('vehicle.ground_clearance','vehicle',G,'Minimum ground clearance',145,'mm',notes='Brochure 3MC-IMB07001-04E prints 130 mm; manuals (SM04 2-1, OM04 8-1) give 145 mm - use 145.')
oem('vehicle.turning_radius','vehicle',G,'Minimum turning radius',2800,'mm')
oem('vehicle.mass_wet','vehicle',G,'Wet (with oil and a full fuel tank)',207,'kg',notes='FZ6-SA ABS 212 kg (SM06A); FZ6-N 201 kg (SM04N); dry 187 kg (brochure) / 186 kg (press)')
oem('vehicle.mass_dry','vehicle','brochure_and_press','Dry weight (brochure 2004 Fazer)',187,'kg')
oem('vehicle.weight_distribution_front','vehicle','brochure_and_press','Weight distribution (press)',51,'%')
# chassis
oem('chassis.caster_deg','frame',CH,'Caster angle',25.0,'deg')
oem('chassis.trail','frame',CH,'Trail',97.5,'mm')
oem('chassis.frame_type','frame',CH,'Frame type','Diamond (die-cast aluminium "CF" main frame per press PR03)',None)
oem('chassis.fork.stanchion_dia','front fork',CH,'Inner tube outer diameter',43,'mm')
oem('chassis.fork.travel','front fork',CH,'Front fork travel',130,'mm')
oem('chassis.fork.spring_free_length','front fork',CH,'Free length',354.0,'mm',group='Front suspension/Spring')
oem('chassis.fork.oil_level','front fork',CH,'Quantity (each front fork leg)',0.467,'L')
oem('chassis.rear.wheel_travel','rear suspension',CH,'Wheel travel',130,'mm',group='Rear wheel')
oem('chassis.shock.stroke','rear shock',CH,'Rear shock absorber assembly travel',50,'mm',notes='130 mm wheel travel / 50 mm shock stroke -> mean linkage ratio ~2.6 (derived)')
oem('chassis.shock.spring_free_length','rear shock',CH,'Free length',185.0,'mm',group='Rear suspension/Spring')
oem('chassis.shock.spring_installed_length','rear shock',CH,'Installed length',172.0,'mm',group='Rear suspension/Spring')
# engine
oem('engine.bore','cylinder',EN,'Bore',65.5,'mm')
oem('engine.stroke','crankshaft',EN,'Stroke',44.5,'mm')
oem('engine.displacement','engine',EN,'Displacement',600,'cm3')
oem('engine.compression_ratio','engine',EN,'Compression ratio',12.2,':1',group=None,idx=None)
oem('engine.crank.width_B','crankshaft',EN,'Width B',269.4,'mm',notes='268.8-270.0 mm, crankshaft overall width (SM 2-8 figure "Width B")')
oem('engine.valve.intake.head_dia','valve',EN,'Intake',25.0,'mm',idx=52,notes='24.9-25.1 mm')
oem('engine.valve.exhaust.head_dia','valve',EN,'Exhaust',22.0,'mm',idx=53,notes='21.9-22.1 mm')
oem('engine.cam.lobe_height_A','camshaft',EN,'Measurement A',32.5,'mm',idx=42,notes='32.45-32.55 mm (intake); exhaust same')
oem('engine.cam.lobe_base_B','camshaft',EN,'Measurement B',25.0,'mm',idx=43,notes='24.95-25.05 mm; lobe lift ~ A-B = 7.5 mm (derived)')
oem('engine.throttle_body','intake',EN,'Model (manufacturer) quantity','Mikuni 36EIDW x2 (dual-bore bodies, 36 mm), throttle valve #50',None)
oem('engine.radiator.core_width','cooling',EN,'Width',300,'mm',idx=26)
oem('engine.radiator.core_height','cooling',EN,'Height',188,'mm',idx=27)
oem('engine.radiator.core_depth','cooling',EN,'Depth',24,'mm',idx=28)
oem('engine.fuel_tank.capacity','fuel tank',EN,'Fuel tank capacity, total (including reserve)',19.4,'L')
oem('engine.oil.total','lubrication',EN,'Oil quantity, total amount',3.4,'L')
add('engine.rod_cc','connecting rod',None,'mm',{'type':'none'},'estimated',None,'not published in any obtained FZ6 document (SM gives only bearing clearances); value must come from a measured/aftermarket rod spec',notes='GAP')
add('engine.cyl_tilt_deg','engine',None,'deg',{'type':'none'},'estimated',None,'not published; no dimensioned engine side drawing found',notes='GAP')
# drive
oem('drive.primary.ratio','primary drive',EN,'Primary reduction ratio',1.955,'ratio',notes='86/44')
oem('drive.sprocket.front.teeth','sprocket',EN,'Secondary reduction ratio',16,'teeth',notes='46/16 (2.875)')
oem('drive.sprocket.rear.teeth','sprocket',EN,'Secondary reduction ratio',46,'teeth',notes='46/16 (2.875)')
for i,(g,t) in enumerate([('1st','37/13 (2.846)'),('2nd','37/19 (1.947)'),('3rd','28/18 (1.556)'),('4th','32/24 (1.333)'),('5th','25/21 (1.190)'),('6th','26/24 (1.083)')]):
    oem(f'drive.gear.{i+1}.ratio','transmission',EN,f'{g} gear',float(t.split('(')[1][:-1]),'ratio',notes=t)
oem('drive.chain.model','chain',CH,'Model (manufacturer)','DAIDO 50V4 (530 / 5/8 in pitch)',None)
oem('drive.chain.links','chain',CH,'Link quantity',118,'links')
p=15.875
add('drive.chain.pitch','chain',p,'mm',{'type':'derived','doc':'530 (50) chain = 5/8 in pitch, ANSI/ISO 50','quote':'50V4'},'derived',True,'standard pitch of size-50/530 chain')
pd=lambda n: p/math.sin(math.pi/n)
add('drive.sprocket.front.pcd','sprocket',round(pd(16),2),'mm',{'type':'derived','formula':'p/sin(180/N)'},'derived',True,'computed from pitch 15.875 and 16 T')
add('drive.sprocket.rear.pcd','sprocket',round(pd(46),2),'mm',{'type':'derived','formula':'p/sin(180/N)'},'derived',True,'computed from pitch 15.875 and 46 T')
L,N1,N2=118,16,46
a=2*L-N1-N2; C=p/8*(a+math.sqrt(a*a-8/math.pi**2*(N2-N1)**2))
add('drive.countershaft_to_axle','chain',round(C,1),'mm',{'type':'derived','formula':'C = p/8 [2L-N1-N2 + sqrt((2L-N1-N2)^2 - 8/pi^2 (N2-N1)^2)], L=118, N1=16, N2=46'},'derived',True,'tight-chain centre distance; real value at 45-55 mm slack slightly shorter (chain sag) and depends on adjuster position',tol='+-10 mm')
# wheels
add('wheel.front.tyre.od','tyre',round(17*25.4+2*0.70*120,1),'mm',{'type':'derived','doc':'nominal from size 120/70 ZR17 (SM04 2-10)','formula':'431.8 + 2*0.70*120'},'derived',True,'nominal ETRTO geometry; real tyres ~1-2 % smaller; photo scale check 591 mm',tol='+-8 mm')
add('wheel.rear.tyre.od','tyre',round(17*25.4+2*0.55*180,1),'mm',{'type':'derived','doc':'nominal from size 180/55 ZR17 (SM04 2-11)','formula':'431.8 + 2*0.55*180'},'derived',True,'nominal; club speed table uses the same 629.8 mm; photo scale check 620 mm',tol='+-10 mm')
oem('wheel.front.tyre.size','tyre',CH,'Size','120/70 ZR17 M/C (58W) - BT020F GG / D252F','',group='Front tire')
oem('wheel.rear.tyre.size','tyre',CH,'Size','180/55 ZR17 M/C (73W) - BT020R GG / D252','',group='Rear tire')
oem('wheel.front.rim.size','rim',CH,'Size','17 M/C x MT3.50 cast aluminium',None,group='Front wheel/Rim')
oem('wheel.rear.rim.size','rim',CH,'Size','17 M/C x MT5.50 cast aluminium',None,group='Rear wheel/Rim')
add('wheel.front.rim.bead_seat_dia','rim',431.8,'mm',{'type':'derived','doc':'17 in nominal rim diameter'},'derived',True,'17 x 25.4')
add('wheel.rear.rim.bead_seat_dia','rim',431.8,'mm',{'type':'derived','doc':'17 in nominal rim diameter'},'derived',True,'17 x 25.4')
add('wheel.front.rim.width','rim',88.9,'mm',{'type':'derived','doc':'MT3.50 = 3.50 in'},'derived',True,'3.50 x 25.4')
add('wheel.rear.rim.width','rim',139.7,'mm',{'type':'derived','doc':'MT5.50 = 5.50 in'},'derived',True,'5.50 x 25.4')
add('wheel.front.spokes','wheel','cast, 5 Y-split spokes (photo)',None,{'type':'owner-measured','doc':'press photos raw/fazer-hispania-historico + Commons side view'},'estimated',None,'counted on photos',tol='n/a')
# brakes
oem('brake.front.disc.od','brake',CH,'Diameter thickness',298,'mm',group='Front brakes/Brake discs',notes='298 x 5 mm, dual discs, floating per press')
oem('brake.front.disc.thk','brake',CH,'Diameter thickness',5,'mm',group='Front brakes/Brake discs')
oem('brake.rear.disc.od','brake',CH,'Diameter thickness',245,'mm',group='Rear brake/Brake discs')
oem('brake.rear.disc.thk','brake',CH,'Diameter thickness',5,'mm',group='Rear brake/Brake discs')
oem('brake.front.caliper.pistons','brake',CH,'Caliper cylinder inside diameter','4-piston: 30.2 mm and 25.4 mm',None,group=None)
oem('brake.rear.caliper.piston','brake',CH,'Caliper cylinder inside diameter','1-piston 38.1 mm',None,idx=49)
# derived geometry
R=299.9; c=math.radians(25)
off=R*math.sin(c)-97.5*math.cos(c)
add('chassis.fork_offset_total','steering',round(off,1),'mm',{'type':'derived','formula':'offset = R sin(caster) - trail cos(caster), R = 299.9 mm (nominal front tyre radius), caster 25 deg, trail 97.5 mm'},'derived',None,'derived; real loaded radius ~293 mm would give 35.6 mm',tol='+-5 mm')
add('chassis.steer_axis.ground_x','steering',round(1440+97.5,1),'mm',{'type':'derived','formula':'front axle x (1440) + trail'},'derived',True,'rear axle at x=0; contact patch assumed directly below the axle')
PR={'type':'oem-brochure','doc':'Yamaha Motor Co. news release 21 Aug 2003 "Release of the 2004 Yamaha Sports FZ6-S Fazer and FZ6-N FZ6"','url':'https://global.yamaha-motor.com/news/2003/0821/fz6.html','localPath':'raw/yamaha-global-press/2003_0821_fz6.html'}
def pr(key,comp,v,u,quote,notes=None,**kw): add(key,comp,v,u,dict(PR,quote=quote),'oem-brochure',True,'quote read in saved HTML text',notes=notes,**kw)
pr('chassis.swingarm.length','swingarm',590,'mm','The rear arm has been lengthened from 516.5mm to 590mm.',notes='OEM figure; photo estimate 597 +-30 agrees. Pivot-to-axle presumably (not stated) - axle position depends on chain adjuster.')
pr('chassis.fork_spacing','front fork',210,'mm','the pitch in the fork has been increased from 190mm to 210mm')
pr('chassis.steering_lock_deg','steering',35,'deg','the handle bar turning angle is expanded to a generous 35 degrees')
pr('chassis.rear.suspension_type','rear suspension','Monocross, link-less (shock direct to swingarm)',None,'Although it is a link-less type was chosen, optimizing the designs of the damper valve and the oil passages ...')
pr('chassis.frame.construction','frame','CF aluminium die-cast main frame, two halves (L/R) bolted at head pipe and pivot; engine rigid-mounted at 5 points (4 crankcase, 1 left side of head)',None,'a simple two-part (right-left) structure that is bolted together at two points, the head pipe assembly in the front and the pivot assembly in the rear. The engine is mounted to the frame by means of a 5-point rigid mount system')
pr('engine.crank_position_vs_FZS600','engine','crank axis 10 mm further rearward and 5 mm higher than FZS600 Fazer',None,'The new engine position brings the crank axis 10mm farther to the rear and 5mm higher than that of the existing model')
pr('vehicle.width_FZ6N','vehicle',755,'mm','2,095mm x 750mm x 1,215mm [2,095mm x 755mm x 1,085mm]',notes='bracketed = FZ6-N')
pr('layout.side.exhaust','exhaust','4-into-2-into-1 under-engine collector, catalyst pipe rising behind engine on the right, underseat "up-muffler" (shell-type silencer) with a protector giving a twin-pipe appearance; balance pipe between No.2 and No.3 header pipes',None,'4-into-2-into-1 "up-muffler" ... features a connecting pipe between the No. 2 and No. 3 pipes ... the silencer adopts a shell type structure and is outfitted with a protector with a twin pipe appearance')
# photo-scaled estimates (Commons side view)
PH={'type':'owner-measured','doc':'references/commons/2009-02-10_2008_Yamaha_FZ6_on_stand.jpg (1920x1280, CC BY-SA 4.0; US FZ6 2008 with S1 body/chassis, right side, on centre stand)',
    'method':'scale 1.271 mm/px from wheelbase 1440 mm between tyre-outline centres (u=411, u=1544); ground line through both contact patches; near-side features corrected for perspective with magnification m = 1 + dz/1.9 m (camera distance calibrated from axle-nut parallax)'}
def ph(key,comp,x,y,tol,note): add(key,comp,{'x':x,'y':y},'mm',PH,'estimated',None,'photo-scaled; '+note,tol=tol)
ph('chassis.swingarm.pivot','swingarm',583,438,'+-25 mm','pivot bolt cap visible behind gearbox at px (870,795)')
add('chassis.swingarm.length_photo','swingarm',597,'mm',PH,'estimated',None,'from rear axle (0,311) to pivot estimate; cross-check of OEM 590 mm',tol='+-30 mm')
ph('drive.countershaft','sprocket',674,440,'+-30 mm','hidden on left side; placed on the 686.4 mm chain-centre circle around the rear axle at ~pivot height (typical layout)')
ph('engine.crank_centre','crankshaft',880,350,'+-40 mm','assumed = centre of small round right-side cover (pickup-coil cover at the crank end) at px (1103,862); identification of the cover not confirmed')
ph('rider.seat_low_point','seat',444,790,'+-20 mm','photo y 790 vs OEM seat height 795 (consistency check)')
ph('rider.footpeg','footrest',473,352,'+-35 mm','right footpeg, perspective-corrected (dz~190 mm)')
ph('rider.grip','handlebar',953,1045,'+-50 mm','right grip centre, perspective-corrected (dz~330 mm)')
ph('layout.side.exhaust.muffler_rear_end','muffler',-249,887,'+-40 mm','underseat muffler rear end-cap centre (twin outlets), right side; side panel visible from x~-250 to x~-60')
ph('layout.side.exhaust.collector_low','exhaust',939,159,'+-25 mm','lowest point of header/collector under the engine (OEM ground clearance 145 mm)')
ph('vehicle.screen_top','windscreen',1222,1225,'+-30 mm','screen top; consistent with overall height 1215')
out={'bike':'Yamaha FZ6-S Fazer S1 (target 2005 5VX6)','notes':['Coordinates: +X forward, +Y up, +Z right, ground y=0, rear axle x=0 (project standard).',
 'OEM values from the FZ6-SS 2004 service manual (base manual for all S1 models; 2005-2007 supplements change no dimension used here). Dimensions of EU FZ6-S identical in OM 2004 (8-1).',
 'Photo-scaled entries are estimates with tol; the reference is a US-market 2008 FZ6 which kept the S1 Fazer body (longer US licence-plate bracket - do not use its rear overhang).',
 'Gaps: rod length, cylinder tilt, head tube points, shock eye positions, clamp offset, disc ID/PCD - none published in obtained documents.'],
 'entries':E,'verification':{'entries':len(E),'oemVerifiedTrue':sum(1 for e in E if e['verified'] is True and e['tag'] in('oem-manual','oem-brochure')),
   'derived':sum(1 for e in E if e['tag']=='derived'),'estimated':sum(1 for e in E if e['tag']=='estimated'),
   'photoCalibrationChecks':{'seat_height_photo_vs_oem':'790 vs 795 mm','front_tyre_od_photo_vs_nominal':'591 vs 599.8 mm','rear_tyre_od_photo_vs_nominal':'620 vs 629.8 mm','screen_top_vs_overall_height':'1225 vs 1215 mm'}}}
json.dump(out,open(os.path.join(B,'dimensions.json'),'w'),indent=1,ensure_ascii=False)
print(len(E),out['verification'])
