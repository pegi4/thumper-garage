# Build research/dr650se/dimensions.json from curated OEM-manual / brochure / aftermarket values + values embedded in parts-catalogue descriptions.
import json, re, math
B='/home/pegi4/Documents/motors3d/research/dr650se/'
SM_URL='https://archive.org/details/suzuki-dr-650-s-se-all-manuals'
SM='Suzuki DR650SE Service Manual (1996 base, with 97-00/01/02-08/09 supplements); local text copy raw/enduroteam-sm-96-09/SuzukiDr650se96-09ShopManual.pdf (forum/club upload), same content scanned in archive.org all-manuals PDF'
CAT_URL='https://archive.org/details/suzuki-dr-650-s-se-all-manuals'
OM20='Suzuki DR650S owner\'s manual (2020 US); local copy raw/manua-ls-dr650s-2020-owners (manua.ls manual archive)'
BRO25='https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2025/dualsport/2025dualsportdr650sosr30.pdf'
BRO26='https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2026/dualsport/2026dualsportdr650spbr20.pdf'
BRO14='https://archive.org/details/suzuki-dr650se-motorcycle-brochure-2013'
E=[]
def add(key,component,value,unit,stype,url,note,partNo=None,**kw):
    d=dict(key=key,component=component,value=value,unit=unit,source=dict(type=stype,url=url,note=note))
    if partNo: d['partNo']=partNo
    d.update(kw); E.append(d)
def sm(key,comp,val,unit,page,note='',partNo=None,**kw):
    add(key,comp,val,unit,'oem-manual',SM_URL,f'{SM}; page {page}'+(f'; {note}' if note else ''),partNo,**kw)
# ---------- general / chassis geometry ----------
sm('vehicle.overall_length.us','overall length (E-03 USA / others)',2255,'mm','1-7 (1996) & 11-2 (02-08)','E-17/28 (Sweden/Canada, longer rear fender): 2345 mm; low-seat versions -20 mm')
sm('vehicle.overall_length.e28','overall length (E-17, E-28)',2345,'mm','11-2')
sm('vehicle.overall_width','overall width',865,'mm','1-7 / 11-2')
sm('vehicle.overall_height','overall height',1195,'mm','11-2 (2002-08)','1996-01: 1205 mm; low seat 1155 mm')
sm('vehicle.overall_height.1996','overall height 1996-2001',1205,'mm','1-7')
sm('vehicle.wheelbase','wheelbase',1490,'mm','1-7 / 11-2','low-seat setting 1475 mm')
sm('vehicle.wheelbase.low_seat','wheelbase (low seat)',1475,'mm','1-7')
sm('vehicle.ground_clearance','ground clearance',265,'mm','1-7','low seat 225 mm')
sm('vehicle.ground_clearance.low_seat','ground clearance (low seat)',225,'mm','1-7')
sm('vehicle.seat_height','seat height',885,'mm','1-7','low seat 845 mm')
sm('vehicle.seat_height.low_seat','seat height (low seat)',845,'mm','1-7')
sm('vehicle.dry_mass','dry mass',147,'kg','1-7 / 11-2')
add('vehicle.curb_mass','curb mass',166,'kg','oem-manual','',f'{OM20}; spec page (PDF p.125)')
sm('chassis.caster','caster angle',28.5,'deg','1-8','28 deg 30 min')
sm('chassis.trail','trail',111,'mm','1-8')
sm('chassis.steering_angle','steering lock angle each side',43,'deg','1-8')
sm('chassis.turning_radius','turning radius',2500,'mm','1-8')
sm('suspension.front.stroke','front fork stroke',260,'mm','1-8 / 7-34','low seat 220 mm')
sm('suspension.rear.wheel_travel','rear wheel travel',260,'mm','1-8 / 7-35','low seat 220 mm')
sm('suspension.front.spring_free_length_limit','fork spring free length (service limit)',548,'mm','7-34')
sm('suspension.front.oil_level','fork oil level (std)',164,'mm','7-34','low seat 150 mm')
sm('suspension.front.oil_level.low_seat','fork oil level (low seat)',150,'mm','7-34')
sm('suspension.front.oil_capacity','fork oil capacity each leg',565,'ml','7-35','#10 fork oil; low seat 563 ml')
sm('suspension.rear.spring_preset_length','rear shock spring pre-set length',247.5,'mm','7-35')
sm('suspension.rear.swingarm_pivot_runout_limit','swingarm pivot shaft runout limit',0.3,'mm','7-35')
# ---------- engine ----------
sm('engine.bore','cylinder bore (nominal)',100,'mm','1-7')
sm('engine.stroke','crank stroke',82,'mm','1-7')
sm('engine.displacement','displacement',644,'cm3','1-7')
sm('engine.compression_ratio','compression ratio',9.5,'ratio','1-7')
sm('engine.cylinder.bore_std','cylinder bore standard',[100.000,100.015],'mm','7-29')
sm('engine.cylinder.distortion_limit','cylinder distortion limit',0.05,'mm','7-29')
sm('engine.piston.diameter','piston diameter (measured 21 mm from skirt end)',[99.975,99.990],'mm','7-29','service limit 99.880')
sm('engine.piston.measure_height_from_skirt','piston diameter measuring point above skirt end',21,'mm','7-29')
sm('engine.piston.clearance','piston-to-cylinder clearance',[0.020,0.030],'mm','7-29','limit 0.120')
sm('engine.piston.pin_bore','piston pin bore',[23.002,23.008],'mm','7-30','limit 23.030')
sm('engine.piston.pin_od','piston pin OD',[22.996,23.000],'mm','7-30','limit 22.980')
sm('engine.piston.ring1.groove_width','1st ring groove width',[1.230,1.250],'mm','7-30')
sm('engine.piston.ring2.groove_width','2nd ring groove width',[1.210,1.230],'mm','7-30')
sm('engine.piston.oil_ring.groove_width','oil ring groove width',[2.810,2.830],'mm','7-30')
sm('engine.piston.ring1.thickness','1st ring thickness',[1.170,1.190],'mm','7-30')
sm('engine.piston.ring2.thickness','2nd ring thickness',[1.150,1.170],'mm','7-30')
sm('engine.piston.ring1.free_gap','1st ring free end gap (approx.)',13.5,'mm','7-29','limit 10.8')
sm('engine.piston.ring2.free_gap','2nd ring free end gap (approx.)',11.4,'mm','7-29','limit 9.1')
sm('engine.piston.ring1.end_gap','1st ring end gap installed',[0.30,0.45],'mm','7-29','limit 0.50')
sm('engine.piston.ring2.end_gap','2nd ring end gap installed',[0.45,0.60],'mm','7-29','limit 1.00')
sm('engine.conrod.small_end_id','conrod small end ID',[23.006,23.014],'mm','7-30','limit 23.040')
sm('engine.conrod.big_end_width','conrod big end width',[24.95,25.00],'mm','7-30')
sm('engine.conrod.big_end_side_clearance','conrod big end side clearance',[0.10,0.65],'mm','7-30','limit 1.00')
sm('engine.crank.web_to_web','crank web-to-web width',71.0,'mm','7-30','tolerance +/-0.1')
sm('engine.crank.runout_limit','crankshaft runout limit',0.05,'mm','7-30')
sm('engine.valve.intake.head_diameter','intake valve head diameter',33,'mm','7-28')
sm('engine.valve.exhaust.head_diameter','exhaust valve head diameter',28,'mm','7-28')
add('engine.valve.count','valves (2 intake + 2 exhaust, 4-valve SOHC)',4,'count','oem-manual',CAT_URL,'M1 catalogue FIG.126A VALVE,INTAKE x2 / VALVE,EXHAUST x2')
sm('engine.valve.intake.stem_od','intake valve stem OD',[5.475,5.490],'mm','7-28')
sm('engine.valve.exhaust.stem_od','exhaust valve stem OD',[5.455,5.470],'mm','7-28')
sm('engine.valve.guide_id','valve guide ID (IN & EX)',[5.500,5.512],'mm','7-28')
sm('engine.valve.intake.clearance_cold','intake valve clearance (cold)',[0.08,0.13],'mm','7-28')
sm('engine.valve.exhaust.clearance_cold','exhaust valve clearance (cold)',[0.17,0.22],'mm','7-28')
sm('engine.valve.seat_width','valve seat contact width',[0.9,1.1],'mm','7-28')
sm('engine.valve.head_thickness_limit','valve head margin thickness limit',0.5,'mm','7-28')
sm('engine.valve.stem_end_length_limit','valve stem end length limit',2.7,'mm','7-28')
sm('engine.valve_spring.inner.free_length_limit','inner valve spring free length limit',34.4,'mm','7-28')
sm('engine.valve_spring.outer.free_length_limit','outer valve spring free length limit',38.1,'mm','7-28')
sm('engine.valve_spring.inner.load','inner valve spring load at 27.5 mm',[5.9,6.7],'kgf','7-28')
sm('engine.valve_spring.inner.test_length','inner valve spring test length',27.5,'mm','7-28')
sm('engine.valve_spring.outer.load','outer valve spring load at 31.0 mm',[13.8,15.8],'kgf','7-28')
sm('engine.valve_spring.outer.test_length','outer valve spring test length',31.0,'mm','7-28')
sm('engine.camshaft.intake.lobe_height','intake cam lobe height',[33.710,33.750],'mm','7-29','limit 33.410')
sm('engine.camshaft.exhaust.lobe_height','exhaust cam lobe height',[33.700,33.740],'mm','7-29','limit 33.400')
sm('engine.camshaft.journal_od.right_center','camshaft journal OD right & centre',[21.959,21.980],'mm','7-29')
sm('engine.camshaft.journal_od.left','camshaft journal OD left',[17.466,17.484],'mm','7-29')
sm('engine.camshaft.journal_holder_id.right_center','camshaft journal holder ID right & centre',[22.012,22.025],'mm','7-29')
sm('engine.camshaft.journal_holder_id.left','camshaft journal holder ID left',[17.512,17.525],'mm','7-29')
sm('engine.camshaft.runout_limit','camshaft runout limit',0.10,'mm','7-29')
sm('engine.rocker.arm_id','rocker arm bore ID',[12.000,12.018],'mm','7-29')
sm('engine.rocker.shaft_od','rocker arm shaft OD',[11.973,11.984],'mm','7-29')
sm('engine.head.distortion_limit','cylinder head distortion limit',0.05,'mm','7-29')
sm('engine.compression_pressure','compression pressure (auto decomp active)',850,'kPa','7-29')
sm('engine.oil_pump.reduction_ratio','oil pump reduction ratio 61/28 x 30/20 x 15/30',1.633,'ratio','7-30')
sm('engine.oil_pressure','oil pressure at 60 C, 3000 rpm',[30,70],'kPa','7-30')
sm('engine.clutch.lever_play','clutch lever play',[10,15],'mm','7-31')
sm('engine.clutch.drive_plate_thickness','clutch drive (friction) plate No.1 & No.2 thickness',[2.9,3.1],'mm','7-31','limit 2.6')
sm('engine.clutch.driven_plate_distortion_limit','clutch driven plate distortion limit',0.10,'mm','7-31')
sm('engine.clutch.spring_free_length_limit','clutch spring free length limit',33.0,'mm','7-31')
sm('drivetrain.primary_reduction','primary reduction 61/28',2.178,'ratio','7-31')
for g,(r,t) in {'1st':(2.416,'29/12'),'2nd':(1.625,'26/16'),'3rd':(1.238,'26/21'),'4th':(1.000,'21/21'),'5th':(0.826,'19/23')}.items():
    sm(f'drivetrain.gear_ratio.{g}',f'gear ratio {g} ({t})',r,'ratio','7-31')
sm('drivetrain.final_reduction','final reduction 42/15 (E-03, E-28, E-33)',2.800,'ratio','7-31','others 41/15 = 2.733')
sm('drivetrain.final_reduction.others','final reduction 41/15 (other markets, 1996-2008 manual)',2.733,'ratio','7-31')
sm('drivetrain.shift_fork.groove_width','shift fork groove width',[5.0,5.1],'mm','7-31')
sm('drivetrain.shift_fork.thickness','shift fork thickness',[4.8,4.9],'mm','7-31')
sm('drivetrain.chain.links','drive chain links (DID 525V9 1996-01; 525V8 2002-08)',110,'links','7-31 / 11-6')
sm('drivetrain.chain.20_pitch_length_limit','drive chain 20-pitch length service limit',319.4,'mm','7-31')
sm('drivetrain.chain.slack','drive chain slack',[30,45],'mm','7-31')
add('drivetrain.chain.type_2020','drive chain type 2020 US',None,'','oem-manual','',f'{OM20}; spec page: D.I.D.525V11, 110 links',value_text='DID 525V11')
sm('fuel.carburetor.bore','Mikuni BST40SS carburettor bore',40,'mm','7-32')
sm('fuel.carburetor.float_height','float height',14.7,'mm','7-32','+/-1.0')
sm('fuel.carburetor.main_jet','main jet (E-02/04/34 etc; E-03 uses emission #140 close-tolerance)',140,'size','7-32')
sm('fuel.carburetor.pilot_jet','pilot jet',42.5,'size','7-32')
sm('fuel.carburetor.starter_jet','starter jet',40,'size','7-32')
sm('fuel.carburetor.throttle_valve','throttle valve cutaway #',95,'size','7-32')
sm('fuel.carburetor.throttle_cable_play','throttle cable play (02-08)',[2.0,4.0],'mm','11-7','1996: 0.5-1.0 mm')
sm('fuel.tank_capacity','fuel tank capacity incl. reserve',13.0,'L','1-8','California 12.0 L')
sm('fuel.tank_reserve','fuel reserve',3.0,'L','1-8')
sm('engine.oil_capacity.change','engine oil, oil change',2300,'ml','1-8')
sm('engine.oil_capacity.filter','engine oil, with filter change',2400,'ml','1-8')
sm('engine.oil_capacity.overhaul','engine oil, overhaul',2600,'ml','1-8')
sm('electrical.ignition_timing','ignition timing BTDC at 1500 rpm',10,'deg','7-33')
sm('electrical.spark_plug.gap','spark plug gap',[0.7,0.8],'mm','7-33')
sm('electrical.generator.max_output','generator max output at 5000 rpm',200,'W','7-33')
sm('electrical.regulated_voltage','regulated voltage',[13.0,16.0],'V','7-33')
sm('electrical.battery.capacity','battery capacity YTX9-BS',8,'Ah','7-33')
sm('electrical.fuse.main','main fuse',30,'A','7-33')
sm('electrical.headlight.wattage','headlight HI/LO',[60,55],'W','7-33','H4 per 2020 OM')
sm('electrical.tail_brake.wattage','tail/brake bulb',[5,21],'W','7-33')
sm('electrical.turn_signal.wattage','turn signal bulb',21,'W','7-33')
sm('electrical.license.wattage','licence plate bulb',5,'W','7-33')
sm('electrical.speedo_light.wattage','speedometer light (02-08)',1.7,'W','11-8','1996: 3 W')
# ---------- brakes / wheels ----------
sm('brakes.front.disc_thickness','front disc thickness',4.0,'mm','7-33','+/-0.2; limit 3.5')
sm('brakes.rear.disc_thickness','rear disc thickness',4.5,'mm','7-33','+/-0.2; limit 4.0')
sm('brakes.disc_runout_limit','disc runout limit',0.30,'mm','7-33')
sm('brakes.front.master_cylinder_bore','front master cylinder bore',[12.700,12.743],'mm','7-34')
sm('brakes.rear.master_cylinder_bore','rear master cylinder bore',[12.700,12.743],'mm','7-34')
sm('brakes.front.master_piston_od','front master cylinder piston OD',[12.657,12.684],'mm','7-34')
sm('brakes.front.caliper_bore','front caliper cylinder bore',[27.000,27.050],'mm','7-34')
sm('brakes.rear.caliper_bore','rear caliper cylinder bore',[30.23,30.28],'mm','7-34')
sm('brakes.front.caliper_piston_od','front caliper piston OD',[26.90,26.95],'mm','7-34')
sm('brakes.rear.caliper_piston_od','rear caliper piston OD',[30.16,30.18],'mm','7-34')
sm('brakes.rear.pedal_height','rear brake pedal height',5,'mm','7-33')
sm('wheels.front.rim_size','front rim 21 x 1.85',[21,1.85],'in','7-34')
sm('wheels.rear.rim_size','rear rim 17M/C x MT2.50',[17,2.50],'in','7-34')
sm('wheels.rim_runout_limit','rim runout limit axial/radial',2.0,'mm','7-34')
sm('wheels.axle_runout_limit','wheel axle runout limit',0.25,'mm','7-34')
sm('tyres.front.size','front tyre 90/90-21 M/C 54S tube type',None,'','7-34',value_text='90/90-21 M/C 54S TT')
sm('tyres.rear.size','rear tyre 120/90-17 M/C 64S tube type',None,'','7-34',value_text='120/90-17 M/C 64S TT')
sm('tyres.tread_depth_limit','tyre tread depth limit F/R',3.0,'mm','7-34')
sm('tyres.front.pressure_solo','front cold pressure solo',150,'kPa','7-35','dual 175')
sm('tyres.rear.pressure_solo','rear cold pressure solo',175,'kPa','7-35','dual 200')
add('tyres.oem_model','OEM tyres Bridgestone Trail Wing TW41 (F) / TW42 (R)',None,'','oem-manual','',f'{OM20}; tyre information label (PDF p.123)',value_text='Bridgestone Trail Wing TW41 / TW42')
# ---------- brochures ----------
for url,yr in ((BRO25,'2025'),(BRO26,'2026')):
    add(f'brakes.front.disc_od.brochure{yr}','front brake disc OD (floating, stainless)',290,'mm','oem-brochure',url,f'{yr} US DR650S brochure: "290mm (11.4-inch) stainless steel floating-disc with a two-piston caliper"')
    add(f'brakes.rear.disc_od.brochure{yr}','rear brake disc OD',240,'mm','oem-brochure',url,f'{yr} US DR650S brochure: "240mm (9.4-inch) rear disc with a two-piston brake caliper"')
add('electrical.spark_plug.brochure2025','spark plug listed in 2025 US brochure (NGK DR8EA / DENSO X24ESR-U) - conflicts with 2020 OM (CR10E/U31ESR-N); unverified',None,'','oem-brochure',BRO25,'2025 brochure spec table; may reflect 2022+ US head 11100-32E30 (12 mm plug) or a brochure error',value_text='NGK DR8EA')
add('vehicle.curb_mass.brochure2014','curb mass (2014 global leaflet)',166,'kg','oem-brochure',BRO14,'DR650SE L4 leaflet 99999-A1104-141, Jul 2013')
add('fuel.carburetor.bore.brochure2014','carburettor (Mikuni 40 mm)',40,'mm','oem-brochure',BRO14,'"Large MIKUNI 40mm (1.6 in) carburetor"')
# ---------- aftermarket ----------
JT='https://www.jtsprockets.com/catalogue/part/'
add('drivetrain.front_sprocket.teeth','front sprocket teeth (stock)',15,'teeth','oem-manual',CAT_URL,'DR650SEM1 parts catalogue FIG.206A ref 32 SPROCKET,ENGINE (NT:15), PDF p.409',partNo='27511-31D00')
add('drivetrain.rear_sprocket.teeth','rear sprocket teeth (stock M1)',42,'teeth','oem-manual',CAT_URL,'DR650SEM1 parts catalogue FIG.550A ref 12 SPROCKET,REAR (NT:42), PDF p.444',partNo='64511-32E00')
add('drivetrain.front_sprocket.spline_major_dia','front sprocket spline major diameter (JTF1448)',25,'mm','aftermarket-spec',JT+'JTF1448','JT diagram JTF1448.png (raw/jtsprockets/JTF1448_diagram.png); fits DR650SE 96-26',partNo='JTF1448')
add('drivetrain.front_sprocket.spline_minor_dia','front sprocket spline minor diameter (JTF1448)',21,'mm','aftermarket-spec',JT+'JTF1448','JT diagram',partNo='JTF1448')
add('drivetrain.front_sprocket.spline_width','front sprocket spline tooth width (JTF1448)',5,'mm','aftermarket-spec',JT+'JTF1448','JT diagram',partNo='JTF1448')
add('drivetrain.front_sprocket.thickness','front sprocket overall width (JTF1448)',10.0,'mm','aftermarket-spec',JT+'JTF1448','JT diagram side view "10.0 mm"',partNo='JTF1448')
add('drivetrain.front_sprocket.hub_dim_17_5','front sprocket side-view dimension 17.5 mm (JT diagram; likely boss/retainer bolt-hole offset)',17.5,'mm','aftermarket-spec',JT+'JTF1448','JT diagram; meaning not labelled',partNo='JTF1448')
add('drivetrain.rear_sprocket.centre_bore','rear sprocket centre bore (JTR1791)',136,'mm','aftermarket-spec',JT+'JTR1791','JT diagram JTR1791.png; fits DR650SE 96-26 (41/42T)',partNo='JTR1791')
add('drivetrain.rear_sprocket.pcd','rear sprocket bolt PCD (JTR1791)',156,'mm','aftermarket-spec',JT+'JTR1791','JT diagram',partNo='JTR1791')
add('drivetrain.rear_sprocket.bolt_holes','rear sprocket bolt holes (JTR1791)',6,'count','aftermarket-spec',JT+'JTR1791','JT diagram; matches catalogue FIG.550A BOLT (8X30.5) x6',partNo='JTR1791')
add('drivetrain.rear_sprocket.bolt_hole_dia','rear sprocket bolt hole diameter (JTR1791)',8.5,'mm','aftermarket-spec',JT+'JTR1791','JT diagram',partNo='JTR1791')
p=15.875
add('drivetrain.chain.pitch','525 chain pitch (5/8 in)',p,'mm','derived','', 'ISO/ANSI 525 standard pitch = 0.625 in')
add('drivetrain.chain.inner_width','525 chain inner width (5/16 in)',7.94,'mm','derived','','ANSI 525 standard inner width 0.3125 in')
add('drivetrain.chain.roller_dia','525 chain roller diameter',10.16,'mm','aftermarket-spec','https://fortnine.ca/en/did-525-standard-roller-chain','D.I.D 525 standard chain listing; V9/V11 O-ring chains share roller size (assumption)')
add('drivetrain.chain.pin_length_std525','525 standard chain pin length (non O-ring, reference only)',18.6,'mm','aftermarket-spec','https://fortnine.ca/en/did-525-standard-roller-chain','O-ring/X-ring V9/V11 will be wider (~21-22 mm, estimated)')
for n,name in ((15,'front'),(42,'rear'),(41,'rear_41T')):
    add(f'drivetrain.{name}_sprocket.pitch_diameter','sprocket pitch circle diameter p/sin(180/N)',round(p/math.sin(math.pi/n),2),'mm','derived','',f'N={n}, p=15.875 mm')
    add(f'drivetrain.{name}_sprocket.outside_diameter_approx','sprocket tip diameter approx p*(0.6+cot(180/N))',round(p*(0.6+1/math.tan(math.pi/n)),1),'mm','derived','',f'N={n}; standard approximation')
add('drivetrain.chain.length_110_links','chain length 110 links x 15.875',round(110*p,1),'mm','derived','','')
S3='https://www.s3performance.com.au/disc-rotor-front-dr650-1996-2014/DBFSDR696'
add('brakes.front.disc_od','front disc OD',290,'mm','aftermarket-spec',S3,'Stopp DBFSDR696 replacement (DR650SE 96-17)',partNo='DBFSDR696')
add('brakes.front.disc_id','front disc inner (centre) diameter',121,'mm','aftermarket-spec',S3,'Stopp DBFSDR696',partNo='DBFSDR696')
add('brakes.front.disc_bolt_circle','front disc bolt circle (bolt centre)',142,'mm','aftermarket-spec',S3,'Stopp DBFSDR696 "Bolt Centre: 142mm"',partNo='DBFSDR696')
add('brakes.front.disc_bolt_hole','front disc bolt hole/bolt diameter (as listed)',10,'mm','aftermarket-spec',S3,'listed "Bolt Diameter 10mm"; OEM bolts are M8 (catalogue BOLT 8X20)',partNo='DBFSDR696')
add('brakes.front.disc_bolts','front disc bolts M8x20 qty',6,'count','oem-manual',CAT_URL,'M1 catalogue FIG.530A ref 9 BOLT (8X20) x6',partNo='09106-08155')
add('brakes.rear.disc_bolts','rear disc bolts M8x20 qty',4,'count','oem-manual',CAT_URL,'M1 catalogue FIG.550A ref 6 BOLT (8X20) x4',partNo='09106-08155')
add('brakes.rear.disc_id','rear disc inner diameter',118,'mm','aftermarket-spec','https://firestormmotorcycles.com.au/suzuki-dr650se-1996-2024-mtx-rear-brake-disc~2553759','MTX rear disc listing (ID 118 mm) via search summary; also motozone.co.nz Moto-Master listing')
EBC='https://www.ebcbrakes.com/wp-content/uploads/2023/11/EBC_UK_PAD_BUYERS_GUIDE_203.pdf'
add('brakes.front.pad.width','front pad (EBC FA185) width',94,'mm','aftermarket-spec',EBC,'EBC UK pad buyers guide issue 203, FA185 94 x 34 x 7 mm; DR 650 SE 96-22 F (text/ebc-uk-pad-buyers-guide.txt l.4350/4405)',partNo='FA185')
add('brakes.front.pad.height','front pad (EBC FA185) height',34,'mm','aftermarket-spec',EBC,'as above',partNo='FA185')
add('brakes.front.pad.thickness','front pad (EBC FA185) thickness incl. backplate',7,'mm','aftermarket-spec',EBC,'as above',partNo='FA185')
add('brakes.rear.pad.width','rear pad (EBC FA152) width',62,'mm','aftermarket-spec',EBC,'FA152 62 x 41 x 9 mm; DR 650 SE 96-22 R (l.3352/3403)',partNo='FA152')
add('brakes.rear.pad.height','rear pad (EBC FA152) height',41,'mm','aftermarket-spec',EBC,'as above',partNo='FA152')
add('brakes.rear.pad.thickness','rear pad (EBC FA152) thickness',9,'mm','aftermarket-spec',EBC,'as above',partNo='FA152')
TT='https://www.teknikmotorsport.com/46SU96-T4115-TR-TracTive-X-PERIENCE-Shock-SUZUKI-DR650-SE'
add('suspension.rear.shock.eye_to_eye','rear shock eye-to-eye length (OEM-length replacement)',455.0,'mm','aftermarket-spec',TT,'TracTive X-Perience 46SU96-T4115-TR for DR650SE 1995-2026',partNo='46SU96-T4115-TR')
add('suspension.rear.shock.stroke','rear shock stroke metal-to-metal',126.0,'mm','aftermarket-spec',TT,'TracTive',partNo='46SU96-T4115-TR')
add('suspension.rear.shock.piston_dia','rear shock damper piston diameter',46,'mm','aftermarket-spec',TT,'TracTive (aftermarket shock, not OEM)')
add('suspension.rear.shock.spring_id','rear shock spring ID',59,'mm','aftermarket-spec',TT,'TracTive spring 75/80-235')
add('suspension.rear.shock.spring_free_length','rear shock spring free length',235,'mm','aftermarket-spec',TT,'TracTive spring (aftermarket)')
add('suspension.rear.shock.spring_rate_tractive','rear spring rate (TracTive standard)',[75,80],'N/mm','aftermarket-spec',TT,'')
add('suspension.front.fork_tube_od','fork inner tube OD (KYB conventional)',43,'mm','aftermarket-spec','https://www.teknikmotorsport.com/bike-suspension-parts/suzuki/dr650se/2019/?pgnum=4','Teknik Motorsport suspension data "KYB Conventional 43 mm OD", stock spring 0.4 kg/mm progressive (via search summary)')
TM='https://www.totalmotorcycle.com/photos/tire-tyre-guide/Bridgestone-'
add('tyres.front.overall_diameter','Bridgestone TW41 90/90-21 overall diameter 27.5 in',698.5,'mm','aftermarket-spec',TM+'TW41','art. 142700, O.E. DR650; converted from inches',partNo='142700')
add('tyres.front.tread_width','TW41 90/90-21 tread width 3.6 in',91.4,'mm','aftermarket-spec',TM+'TW41','converted',partNo='142700')
add('tyres.front.tread_depth_new','TW41 tread depth 9/32 in',7.1,'mm','aftermarket-spec',TM+'TW41','converted',partNo='142700')
add('tyres.front.max_load','TW41 max load',467,'lb','aftermarket-spec',TM+'TW41','',partNo='142700')
add('tyres.rear.overall_diameter','Bridgestone TW42 120/90-17 overall diameter 25.5 in',647.7,'mm','aftermarket-spec',TM+'TW42','art. 142735, O.E. DR650; converted',partNo='142735')
add('tyres.rear.tread_width','TW42 120/90-17 tread width 4.9 in',124.5,'mm','aftermarket-spec',TM+'TW42','converted',partNo='142735')
add('tyres.rear.tread_depth_new','TW42 tread depth 11/32 in',8.7,'mm','aftermarket-spec',TM+'TW42','converted',partNo='142735')
add('tyres.rear.max_load','TW42 max load',617,'lb','aftermarket-spec',TM+'TW42','',partNo='142735')
add('tyres.front.overall_diameter_iso','90/90-21 nominal OD = 21x25.4 + 2x0.9x90',695.4,'mm','derived','','ISO nominal')
add('tyres.rear.overall_diameter_iso','120/90-17 nominal OD = 17x25.4 + 2x0.9x120',647.8,'mm','derived','','ISO nominal')
add('tyres.front.section_width_nominal','front tyre nominal section width',90,'mm','derived','','from size designation')
add('tyres.rear.section_width_nominal','rear tyre nominal section width',120,'mm','derived','','from size designation')
add('wheels.front.rim_bead_dia','21 in rim bead seat diameter (nominal)',533.4,'mm','derived','','21 x 25.4')
add('wheels.rear.rim_bead_dia','17 in rim bead seat diameter (nominal)',431.8,'mm','derived','','17 x 25.4')
add('wheels.front.rim_width','front rim width 1.85 in',47.0,'mm','derived','','1.85 x 25.4')
add('wheels.rear.rim_width','rear rim width 2.50 in',63.5,'mm','derived','','2.50 x 25.4')
YU='https://cdn.shopify.com/s/files/1/0550/4227/7628/files/YTX9-BS_DATASHEET.pdf'
add('electrical.battery.length','battery YTX9-BS length',152,'mm','aftermarket-spec',YU,'Yuasa datasheet (via search summary) 152 x 87 x 107 mm +/-2; retailers quote 150 x 87 x 105',partNo='YTX9-BS')
add('electrical.battery.width','battery YTX9-BS width',87,'mm','aftermarket-spec',YU,'',partNo='YTX9-BS')
add('electrical.battery.height','battery YTX9-BS height',107,'mm','aftermarket-spec',YU,'',partNo='YTX9-BS')
add('electrical.battery.mass','battery YTX9-BS mass with acid',3.1,'kg','aftermarket-spec',YU,'',partNo='YTX9-BS')
WM='https://www.wemoto.com.au/parts/ab9560'
add('electrical.spark_plug.thread','spark plug NGK CR10E thread M10 x 1.0',10,'mm','aftermarket-spec',WM,'pitch 1.0 mm',partNo='CR10E')
add('electrical.spark_plug.reach','spark plug CR10E reach',19,'mm','aftermarket-spec',WM,'',partNo='CR10E')
add('electrical.spark_plug.hex','spark plug CR10E hex',16,'mm','aftermarket-spec',WM,'',partNo='CR10E')
add('engine.cam_chain.links','cam chain links',120,'links','oem-manual',CAT_URL,'M1 catalogue FIG.127A CHAIN,CAM SHAFT DRIVE (120LE)',partNo='12760-32E00')
add('engine.cam_sprocket.teeth','camshaft sprocket teeth',38,'teeth','oem-manual',CAT_URL,'M1 catalogue FIG.126A SPROCKET,CAM SHAFT (NT:38)',partNo='12741-32E00')
# ---------- values embedded in parts-catalogue descriptions (DR650SEM1 E24) ----------
P=json.load(open(B+'parts.json'))
def slug(t): return re.sub(r'[^a-z0-9]+','_',t.lower()).strip('_')
auto=0; seen=set()
BRG={'6003':(17,35,10),'6204':(20,47,14),'6205':(25,52,15)}
for a in P['assemblies']:
    pg=a['pdfPages'][0]
    for r in a['parts']:
        nm=r['name']; base=f"cat.{a['code'][4:]}.{r['ref']}.{slug(re.sub(r'[(].*','',nm))}"
        note=f"DR650SEM1 E24 parts catalogue (2020-5 1st ed.) {a['code']} {a['name']} ref {r['ref']} '{nm}', archive.org all-manuals PDF p.{pg}"
        comp=f"{a['name'].lower()} / {re.sub(r'[(].*','',nm).strip().lower()}"
        def A(dim,val,unit='mm',typ='oem-manual',n=note):
            global auto
            k=base+'.'+dim
            if k in seen: return
            seen.add(k); add(k,comp,val,unit,typ,CAT_URL,n,r['partNo']); auto+=1
        m=re.search(r'\(D:\s*([\d.]+)[, ]+ID:\s*([\d.]+)\)',nm)
        if m: A('cross_section',float(m.group(1))); A('id',float(m.group(2))); continue
        m=re.search(r'\((OD|ID|L|NT|T):\s*([\d.]+)\)',nm)
        if m:
            k={'OD':'od','ID':'id','L':'length','NT':'teeth','T':'thickness'}[m.group(1)]
            A(k,float(m.group(2)),'teeth' if k=='teeth' else 'mm')
        m=re.search(r'\((\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)\)',nm.replace(' ',''))
        if m:
            x,y,z=map(float,m.groups())
            first=nm.split(',')[0].split(' (')[0].strip().upper()
            if first.startswith(('BOLT','SCREW','STUD')): A('dims_3',[x,y,z])
            elif first.startswith('PIN'): A('dims_axbxc',[x,y,z],n=note+'; catalogue convention ID x OD x T(or W/L) - for pins usually ID x OD x length, verify')
            elif first.startswith(('CUSHION','SPACER','COLLAR','WASHER','GASKET','BEARING','OIL SEAL','SEAL','BUSH','GROMMET','STOPPER','SNAP','RING','O RING','SHIM')):
                A('id',x); A('od',y); A('thickness_or_length',z)
            else: A('dims_axbxc',[x,y,z])
            continue
        m=re.search(r'\((\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)\)',nm.replace(' ',''))
        if m:
            x,y=map(float,m.groups())
            first=nm.split(',')[0].split(' (')[0].strip().upper()
            if first.startswith(('BOLT','SCREW','STUD','PLUG')): A('thread_dia',x); A('length',y)
            elif first.startswith(('SNAP RING','RING,SNAP','CIRCLIP')): A('dims_axb',[x,y])
            else: A('dims_axb',[x,y])
        m=re.search(r'\((\d+)LE\)',nm)
        if m: A('links',int(m.group(1)),'links')
        m=re.search(r'\(([\d.]+)G\)',nm)
        if m: A('mass',float(m.group(1)),'g')
        if r['partNo'].startswith('08123-'):
            d=r['partNo'][6:10]
            if d in BRG:
                i,o,w=BRG[d]; n2=note+f'; bearing designation {d} (Suzuki 08123-{d}x = standard deep-groove ball bearing) -> ISO 15 dims'
                A('bearing_id',i,typ='derived',n=n2); A('bearing_od',o,typ='derived',n=n2); A('bearing_width',w,typ='derived',n=n2)
        m=re.search(r'\((\d+)X([\d.]+)\)',nm.replace(' ',''))
        if 'RIM' in nm.upper(): pass
print('auto',auto)
out=dict(bike='Suzuki DR650SE / DR650S (1996-present; catalogue basis DR650SEM1 2021)',
  notes=['value may be a number or [min,max] range (standard tolerance band); value null with value_text for non-numeric specs',
         'keys prefixed cat.<FIG>.<ref> come from dimensions printed in the official parts-catalogue descriptions (ID x OD x thickness, thread x length etc., catalogue convention: ID OD T(or W/L))',
         'SM page refs are printed section-page numbers (e.g. 7-28), valid for both the enduroteam text PDF and the archive.org scan'],
  entries=E,totals=dict(entries=len(E),bySourceType={t:sum(1 for e in E if e['source']['type']==t) for t in sorted(set(e['source']['type'] for e in E))}))
json.dump(out,open(B+'dimensions.json','w'),indent=1,ensure_ascii=False)
print(out['totals'])
print(len(E))
