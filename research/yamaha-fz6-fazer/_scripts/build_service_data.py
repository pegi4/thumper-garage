# Build research/yamaha-fz6-fazer/service-data.json from the parsed SM tables + curated rows.
# usage: python3 -I build_service_data.py <bike_dir>
import json,re,sys,os,datetime
B=sys.argv[1]; D=os.path.join(B,'data')
def L(f): return json.load(open(os.path.join(D,f)))
SRC={
 'SM04':{'id':'SM04','title':'Yamaha FZ6-SS/FZ6-SSC Service Manual','partNo':'LIT-11616-17-50 (5VX-28197-10)','edition':'1st ed., November 2003, Yamaha Motor Corporation U.S.A.','covers':'FZ6-SS 2004 USA 5VX3 / FZ6-SSC California 5VX4 (half-faired FZ6 = Fazer body); base manual for all S1 FZ6-S/N','lang':'EN','pages':432,'url':'https://www.fazer-hispania.com/manuales/5vx-28197-10.zip','localPath':'raw/unz-5vx-28197-10/5vx-28197-10.pdf','nature':'oem-manual','pageConvention':'pdfPage = PDF page; printedPage = manual page (e.g. 2-1 = PDF 28)'},
 'SM05':{'id':'SM05','title':'Yamaha FZ6-ST/FZ6-STC Supplementary Service Manual','partNo':'LIT-11616-18-43 (5VX-28197-11)','edition':'1st ed., August 2004','covers':'2005 USA 5VX8 / CAL 5VX9; PDF also embeds the full 2004 base manual (PDF p.35 onward)','lang':'EN','pages':469,'url':'https://www.fazer-hispania.com/manuales/5vx-28197-11.pdf','localPath':'raw/fazer-hispania/5vx-28197-11.pdf','nature':'oem-manual'},
 'SM06A':{'id':'SM06A','title':'Yamaha FZ6-SA 2006 Manual de taller suplementario','partNo':'5VX-28197-S3','edition':'1st ed., December 2005','covers':'FZ6-SA (ABS) 4P51/4P52 EUR','lang':'ES','pages':113,'url':'https://www.fazer-hispania.com/manuales/5vx-28197-s3.pdf','localPath':'raw/fazer-hispania/5vx-28197-s3.pdf','nature':'oem-manual'},
 'SM04N':{'id':'SM04N','title':'Yamaha FZ6-N 2004 Manual de taller suplementario','partNo':'1B31-AS1','edition':'2004','covers':'FZ6-N 1B31 EUR / 1B32 AUS (naked sibling)','lang':'ES','pages':77,'url':'https://www.fazer-hispania.com/manuales/1b31-as1.zip','localPath':'raw/unz-1b31-as1/1b31-as1.pdf','nature':'oem-manual'},
 'OM04':{'id':'OM04','title':'Yamaha FZ6-S Manual del propietario 2004','partNo':'5VX-28199-S1','edition':'2004 (file dated 12 Feb 2004)','covers':'FZ6-S 2004 Europe (Spanish edition)','lang':'ES','pages':90,'url':'https://www.fazer-hispania.com/manuales/manual_del_propietario/fz6-s_2004_u5vxs1_2.pdf','localPath':'raw/fazer-hispania/fz6-s_2004_u5vxs1_2.pdf','nature':'oem-manual'},
 'OM06':{'id':'OM06','title':'Yamaha FZ6-S/FZ6-SS Manual del propietario 2006','partNo':'5VX-28199-S3','edition':'2005','covers':'FZ6-S 2006 / FZ6-SS (immobilizer) Europe','lang':'ES','pages':90,'url':'https://www.fazer-hispania.com/manuales/manual_del_propietario/fz6-s___fz6-ss_2006_u5vxs3.pdf','localPath':'raw/fazer-hispania/fz6-s___fz6-ss_2006_u5vxs3.pdf','nature':'oem-manual'},
 'BRO04':{'id':'BRO04','title':'Yamaha FZ6 Fazer 2004 brochure (English, Yamaha Motor Europe)','partNo':'3MC-IMB07001-04E','edition':'Jan 2004','lang':'EN','pages':4,'url':'https://www.fazer-hispania.com/historico_versiones/2004-fz6_fazer-english.pdf','localPath':'raw/fazer-hispania-brochures/2004-fz6_fazer-english.pdf','nature':'oem-brochure'},
 'PR03':{'id':'PR03','title':'Yamaha Motor Co. press information, Tokyo Motor Show 2003 (FZ6-S Fazer / FZ6-N spec table)','edition':'22 Oct 2003','lang':'EN','url':'https://global.yamaha-motor.com/news/2003/1022/tms-03.html','localPath':'raw/yamaha-global-press/2003_1022_tms-03.html','nature':'oem-brochure'},
 'CLUBSPD':{'id':'CLUBSPD','title':'Fazer Hispania "Tabla de velocidades Yamaha FZ6" (club-computed speed per gear/rpm)','edition':'2008','lang':'ES','url':'https://www.fazer-hispania.com/manuales/tabla_de_velocidad_yamaha_fz6.pdf','localPath':'raw/fazer-hispania/tabla_de_velocidad_yamaha_fz6.pdf','nature':'secondary'},
}
NUM=r'-?\d+(?:,\d{3})*(?:\.\d+)?'
def clean(s):
    if s is None: return None
    s=re.sub(r'(\d)_(?=\s|$|/|\))',r'\1°',s); s=s.replace('5_C','5°C').replace('_C','°C').replace('_F','°F')
    s=re.sub(r'(\d) X (\d)',r'\1 – \2',s)
    return s
UNITS={'mm','kPa','L','N','r/min','kg','V','A','W','kW','°','cm3','N/mm','N·m','Nm','k','kΩ','Ω','Ah','%','cycles/min.','km/h','s','min','°C','mL','cc','in','g'}
def parse_val(s):
    """Numeric value only when the standard is 'num[–num] unit' with a known unit, or a gear ratio 'a/b (r)'.
    Model codes, tyre/rim sizes, chain models and missing-glyph pairs (a × b) return None (text stays in 'standard')."""
    if not s: return None,None,None,None
    f=lambda x: float(x.replace(',',''))
    m=re.match(r'^\s*\d+/\d+(?:\s+\d+/\d+)?\s*\((\d+\.\d+)\)\s*$',s)
    if m: return f(m.group(1)),None,None,'ratio'
    if re.match(r'^\s*\d+[A-Z]',s) or re.match(r'^\s*\d+/\d+',s): return None,None,None,None
    m=re.match(r'^\s*('+NUM+r')\s*[–~-]\s*('+NUM+r')\s*(\S+)?',s)
    if m:
        u=(m.group(3) or '').rstrip(',;')
        if u in UNITS or not u:
            a,b=f(m.group(1)),f(m.group(2)); return round((a+b)/2,6),a,b,(u or None)
        return None,None,None,None
    m=re.match(r'^\s*('+NUM+r')\s*(\S+)?(.*)$',s)
    if m:
        u=(m.group(2) or '').rstrip(',;'); rest=m.group(3) or ''
        if u in UNITS and not re.match(r'^\s+'+NUM+r'\s*(mm|in)',rest): return f(m.group(1)),None,None,u
    return None,None,None,None
def src(doc,pdf,printed=None,quote=None):
    d={'doc':doc,'pdfPage':pdf,'nature':SRC[doc]['nature']}
    if printed: d['page']=printed
    if quote: d['quote']=quote
    return d
GLYPH={'Bore stroke','Diameter thickness','Dimensions (B T)'}
def sm_rows(rows,doc,skip_pages=()):
    out=[]
    for r in rows:
        if r['pdfPage'] in skip_pages or r['item'] in ('Item',): continue
        std=clean(r['standard']); lim=clean(r['limit']); item=clean(r['item'])
        v,mn,mx,u=parse_val(std); lv,_,_,lu=parse_val(lim)
        note=None
        if any(g in (item+' '+(std or '')) for g in ('stroke','thickness','(B T)','(B  T)')) and '×' not in (std or ''):
            note='The multiplication sign (×) is a symbol glyph that is missing from the PDF text layer; the two numbers are "a × b". Read on the page image.'
        row={'item':item,'group':'/'.join(clean(p) for p in r['path']),'standard':std,'value':v,'min':mn,'max':mx,'unit':u,
             'service_limit':lim,'limit_value':lv,'source':src(doc,r['pdfPage'],r.get('printedPage'),quote=' / '.join(x.strip() for x in r['raw'])[:300])}
        if note: row['notes']=note
        out.append(row)
    return out
def tq_rows(rows,doc,kind):
    out=[]
    for r in rows:
        nm=r['Nm']; v,_,_,_=parse_val((nm.replace('1st ','').split(' /')[0].strip()+' Nm') if nm else None)
        out.append({'item':r['item'],'group':kind+' tightening torques','fastener':r['fastener'],'thread':r['thread'],'qty':r['qty'],
                    'standard':(nm+' Nm') if nm else None,'value':v,'unit':'N·m','mkgf':r['mkg'],'ftlbf':r['ftlb'],'remarks':r['remarks'],
                    'source':src(doc,r['pdfPage'],quote=' / '.join(x.strip() for x in r['raw'])[:300])})
    return out
S={}
spec=L('sm2004_spec_rows.json')
S['general_specs']=sm_rows([r for r in spec if r['pdfPage']==28],'SM04')
# p29 (engine/fuel/oil) is mis-aligned in the original layout -> curated by reading the page image
def C(item,group,std,doc,pdf,printed,quote,value=None,unit=None,mn=None,mx=None,notes=None,verified=None,ver=None):
    v,a,b,u=parse_val(std) if value is None else (value,mn,mx,unit)
    r={'item':item,'group':group,'standard':std,'value':v,'min':a if mn is None else mn,'max':b if mx is None else mx,'unit':unit or u,'service_limit':None,'source':src(doc,pdf,printed,quote)}
    if notes: r['notes']=notes
    if verified is not None: r['verified']=verified; r['verification']=ver
    return r
VIS='visual 2026-12-17: read on page image pages/SM-5VX-28197-10_p-029.png'
p29=[
 C('Engine type','Engine','Liquid-cooled, 4-stroke, DOHC','SM04',29,'2-2','Engine type Liquid-cooled, 4-stroke, DOHC',verified=True,ver=VIS),
 C('Displacement','Engine','600 cm3 (36.61 cu.in)','SM04',29,'2-2','Displacement 600 cm3 (36.61 cu.in)',value=600,unit='cm3',verified=True,ver=VIS,notes='Geometric 4 × π/4 × 65.5² × 44.5 = 599.8 cm3 (derived)'),
 C('Cylinder arrangement','Engine','Forward-inclined parallel 4-cylinder','SM04',29,'2-2','Cylinder arrangement Forward-inclined parallel 4-cylinder',verified=True,ver=VIS),
 C('Bore','Engine','65.5 mm','SM04',29,'2-2','Bore × stroke 65.5 × 44.5 mm (2.58 × 1.75 in)',value=65.5,unit='mm',verified=True,ver=VIS),
 C('Stroke','Engine','44.5 mm','SM04',29,'2-2','Bore × stroke 65.5 × 44.5 mm (2.58 × 1.75 in)',value=44.5,unit='mm',verified=True,ver=VIS),
 C('Compression ratio','Engine','12.2 : 1','SM04',29,'2-2','Compression ratio 12.2 : 1',value=12.2,unit=':1',verified=True,ver=VIS),
 C('Engine idling speed','Engine','1,250 – 1,350 r/min','SM04',29,'2-2','Engine idling speed 1,250 ~ 1,350 r/min',verified=True,ver=VIS),
 C('Vacuum pressure at engine idling speed','Engine','29 kPa (218 mmHg, 8.6 inHg)','SM04',29,'2-2','Vacuum pressure at engine idling speed 29 kPa (218 mmHg, 8.6 inHg)',verified=True,ver=VIS),
 C('Standard compression pressure (at sea level)','Engine','1,550 kPa (15.50 kg/cm2, 15.50 bar, 220.46 psi) at 400 r/min','SM04',29,'2-2','Standard compression pressure (at sea level) 1,550 kPa (15.50 kg/cm2,15.50 bar, 220.46 psi) at 400 r/min',verified=True,ver=VIS),
 C('Recommended fuel','Fuel','Unleaded gasoline only','SM04',29,'2-2','Recommended fuel Unleaded gasoline only',verified=True,ver=VIS),
 C('Fuel tank capacity, total (including reserve)','Fuel','19.4 L (4.25 Imp gal, 5.1 US gal)','SM04',29,'2-2','Total (including reserve) 19.4 L',verified=True,ver=VIS),
 C('Fuel tank capacity, reserve only','Fuel','3.6 L (0.79 Imp gal, 0.9 US gal)','SM04',29,'2-2','Reserve only 3.6 L',verified=True,ver=VIS),
 C('Lubrication system','Engine oil','Wet sump','SM04',29,'2-2','Lubrication system Wet sump',verified=True,ver=VIS),
 C('Recommended oil (USA manual)','Engine oil','At 5 °C or higher: Yamalube 4 (20W40) or SAE 20W40 type SE; at 15 °C or lower: Yamalube 4 (10W30) or SAE 10W30 type SE','SM04',29,'2-2','At 5°C (40°F) or higher Yamalube 4 (20W40) ... At 15°C (60°F) or lower Yamalube 4 (10W30)',verified=True,ver=VIS),
 C('Oil quantity, total amount','Engine oil','3.4 L (2.99 Imp qt, 3.59 US qt)','SM04',29,'2-2','Quantity Total amount 3.4 L',verified=True,ver=VIS),
 C('Oil quantity, without oil filter cartridge replacement','Engine oil','2.5 L (2.20 Imp qt, 2.64 US qt)','SM04',29,'2-2','Without oil filter cartridge replacement 2.5 L (row is printed one line high on the page)',verified=True,ver=VIS+'; the original table is misaligned by one line from here down, values assigned in printed order'),
 C('Oil quantity, with oil filter cartridge replacement','Engine oil','2.8 L (2.47 Imp qt, 2.96 US qt)','SM04',29,'2-2','With oil filter cartridge replacement 2.8 L',verified=True,ver=VIS),
 C('Oil pressure','Engine oil','240 kPa at 6,600 r/min (2.4 kg/cm2, 2.4 bar, 34.1 psi) at oil temperature 96 °C (205 °F)','SM04',29,'2-2','Oil pressure 240 kPa at 6,600 r/min ... Engine oil temperature 96°C (205°F)',value=240,unit='kPa',verified=True,ver=VIS),
 C('Relief valve opening pressure','Engine oil','450 – 550 kPa (4.5 – 5.5 kg/cm2, 4.5 – 5.5 bar, 65.3 – 79.8 psi)','SM04',29,'2-2','Relief valve opening pressure 450 ~ 550 kPa',verified=True,ver=VIS),
]
S['engine_specs']=p29+sm_rows([r for r in spec if 30<=r['pdfPage']<=36],'SM04')
S['chassis_specs']=sm_rows([r for r in spec if 37<=r['pdfPage']<=40],'SM04')
S['electrical_specs']=sm_rows([r for r in spec if 41<=r['pdfPage']<=43],'SM04')
S['engine_tightening_torques']=tq_rows(L('sm2004_torques_engine.json'),'SM04','engine')
S['chassis_tightening_torques']=tq_rows(L('sm2004_torques_chassis.json'),'SM04','chassis')
S['torque_notes']=[
 C('Crankcase main-journal bolts M8 x10 (NOTE 2)','engine tightening torques','12 Nm, then 25 Nm, then loosen one by one and tighten to 27 Nm','SM04',46,'2-19','NOTE 2: 1. First, tighten the bolts to approximately 12 Nm ... 2. Retighten the bolts 25 Nm ... 3. Loosen the all bolts one by one ... tighten them to 27 Nm',value=27,unit='N·m'),
 C('Muffler joint / catalyst joint bolts (NOTE 1)','engine tightening torques','Retighten the bolt at 1000 km (600 mi)','SM04',46,'2-19','NOTE 1: Retighten the bolt at 1000 km (600 ml).'),
 C('Exhaust system exploded-view torques','exhaust','exhaust pipe nuts 20 Nm; stays 20 Nm; exhaust stay to frame 34 Nm; protector screws 9 Nm; 16 Nm (one fastener, not labelled in the text layer)','SM04',222,'5-2','EXHAUST PIPE: 20 Nm (2.0 m·kg) ... 9 Nm (0.9 m·kg) ... 34 Nm (3.4 m·kg) ... 16 Nm (1.6 m·kg)'),
]
# 2005 supplement changes
S['changes_2005_FZ6-ST_supplement']=[
 C('Model code (2005 USA)','general','5VX8 (USA except for CAL), 5VX9 (CAL)','SM05',7,'1','Model code 5VX8 (USA except for CAL) 5VX9 (CAL)'),
 C('Piston diameter D (2005)','engine/piston','65.475 – 65.490 mm','SM05',7,'1','Diameter D 65.475 ~ 65.490 mm'),
 C('Piston height H (2005)','engine/piston','5 mm (0.20 in)','SM05',7,'1','Height H 5 mm (0.20 in)',notes='2004 manual: 4 mm (SM04 PDF p.34). Changed measuring point or changed piston for 2005.'),
 C('Drive chain model (2005)','chassis/drive chain','50V4 (DAIDO), 118 links','SM05',7,'1','Model (manufacturer) 50V4 (DAIDO) / Link quantity 118'),
 C('Drive chain maximum 15-link section (2005)','chassis/drive chain','limit 239.3 mm (9.42 in)','SM05',7,'1','Maximum 15-link section ... 239.3 mm (9.42 in)',value=239.3,unit='mm',notes='Replaces the 2004 "maximum ten-link section 150.1 mm" check.'),
 C('T.C.I. unit model (2005)','electrical/ignition','F8T812 (MITSUBISHI) (USA), F8T813 (MITSUBISHI) (CAL)','SM05',7,'1','T.C.I. unit model (manufacturer) F8T812 (MITSUBISHI) (USA) F8T813 (MITSUBISHI) (CAL)'),
 C('Starting circuit cut-off relay (2005)','electrical','G8R-30Y-V3 (OMRON), coil 162 – 198 Ω','SM05',7,'1','Model (manufacture) G8R-30Y-V3 (OMRON) Coil resistance 162 ~ 198 Ω'),
 C('Connecting rod caps (2005, all markets)','engine tightening torques','Bolt M7 x8: 15 Nm + 120°','SM05',8,'2','Connecting rod caps Bolt M7 8 15+120° 1.5+120° 11+120°',value=15,unit='N·m',notes='2004: nut 15 Nm + 150° (except CAL), bolt 15 Nm + 120° (CAL).'),
 C('Pivot shaft and frame (2005)','chassis tightening torques','M18: 125 Nm','SM05',8,'2','Pivot shaft and frame M18 125 12.5 90',value=125,unit='N·m',notes='2004: 120 Nm.'),
 C('Sidestand switch nut (2005)','chassis tightening torques','M5: 4 Nm','SM05',8,'2','Sidestand switch nut M5 4 0.4 2.9',value=4,unit='N·m'),
 C('Shift rod and shift arm bolt (2005)','chassis tightening torques','M6: 10 Nm','SM05',8,'2','Shift rod and shift arm bolt M6 10 1.0 7.2',value=10,unit='N·m'),
 C('Footrest bracket and footrest cover plate (2005)','chassis tightening torques','M5: 7 Nm','SM05',8,'2','Footrest bracket and footrest cover plate M5 7 0.7 5.1',value=7,unit='N·m'),
]
S['changes_2006_FZ6-SA_ABS_supplement']=[
 C('Model code (FZ6-SA 2006)','general','4P51, 4P52 (EUR)','SM06A',10,'2','Código de modelo 4P51, 4P52 (EUR)'),
 C('Wet weight (FZ6-SA, with oil and full tank)','general','212 kg (467 lb)','SM06A',10,'2','Húmedo (con aceite y el depósito de combustible lleno) 212 kg (467 lb)'),
 C('Maximum load (FZ6-SA)','general','185 kg (408 lb)','SM06A',10,'2','Carga máxima (sin contar el vehículo) 185 kg (408 lb)'),
 C('Recommended oil (EU)','engine','SAE 10W30 / 10W40 / 15W40 / 20W40 / 20W50, API SE, SF, SG or higher','SM06A',10,'2','SAE10W30 ó SAE10W40 ó SAE15W40 ó SAE20W40 ó SAE20W50 Servicio API de tipo SE, SF, SG o superior'),
 C('Rectifier capacity (FZ6-SA)','electrical','25 A','SM06A',11,'3','Capacidad del rectificador 25 A',notes='2004 base: 18 A'),
 C('Battery manufacturer (FZ6-SA)','electrical','GYM','SM06A',11,'3','Fabricante GYM'),
 C('ABS front wheel sensor','electrical/ABS','OELACG (SUMITOMO)','SM06A',11,'3','Sensor de la rueda delantera Modelo (fabricante) OELACG (SUMITOMO)'),
 C('ABS rear wheel sensor','electrical/ABS','OELACH (SUMITOMO)','SM06A',11,'3','Sensor de la rueda trasera Modelo (fabricante) OELACH (SUMITOMO)'),
 C('ABS motor relay','electrical/ABS','ACM 33211 M05 (MATSUSHITA)','SM06A',11,'3','Relé del motor del ABS ACM 33211 M05 (MATSUSHITA)'),
 C('ABS fuses','electrical/ABS','ABS control unit 10 A × 1; ABS motor 30 A × 1','SM06A',11,'3','Fusible de la unidad de control del ABS 10 A × 1 / Fusible del motor del ABS 30 A × 1'),
 C('Fuel level sender resistance (FZ6-SA)','electrical','full 19 – 21 Ω; empty 139 – 141 Ω','SM06A',11,'3','Resistencia de la unidad del sensor (depósito lleno) 19 ~ 21 Ω ... (depósito vacío) 139 ~ 141 Ω'),
]
S['FZ6-N_2004_naked_supplement']=[
 C('Model code (FZ6-N)','general','1B31 (EUR), 1B32 (AUS)','SM04N',9,None,'Código de modelo 1B31 (EUR), 1B32 (AUS)'),
 C('Overall height (FZ6-N)','general','1,085 mm (42.7 in)','SM04N',9,None,'Altura total 1.085 mm (42,7 in)',value=1085,unit='mm'),
 C('Wet weight (FZ6-N)','general','201 kg (443 lb)','SM04N',9,None,'Húmedo (con aceite y el depósito de combustible lleno) 201 kg (443 lb)'),
]
S['owners_manual_EU_2004']=[
 C('Overall length / width / height (EU FZ6-S)','general','2095 / 750 / 1215 mm','OM04',82,'8-1','Longitud total 2095 mm; Anchura total 750 mm; Altura total 1215 mm',value=2095,unit='mm'),
 C('Seat height (EU)','general','795 mm','OM04',82,'8-1','Altura del asiento: 795 mm (31.3 in)'),
 C('Wheelbase (EU)','general','1440 mm','OM04',82,'8-1','Distancie entre ejes: 1440 mm (56.7 in)'),
 C('Minimum ground clearance (EU)','general','145 mm','OM04',82,'8-1','Holgura mínima al suelo: 145 mm (5.71 in)'),
 C('Wet weight with oil and fuel (EU FZ6-S 2004)','general','207.0 kg','OM04',82,'8-1','Con aceite y combustible: 207.0 kg (456 lb)'),
 C('Displacement (OM)','engine','600.0 cm³','OM04',82,'8-1','Cilindrada: 600.0 cm³ (36.61 cu.in)'),
 C('Bore × stroke (OM)','engine','65.5 × 44.5 mm','OM04',82,'8-1','Calibre × Carrera: 65.5 × 44.5 mm',value=65.5,unit='mm'),
 C('Compression ratio (OM)','engine','12.20 : 1','OM04',82,'8-1','Relación de compresión: 12.20 :1',value=12.2,unit=':1'),
 C('Throttle bodies (OM)','fuel','MIKUNI 36EIDW × 2','OM04',82,'8-1','Fabricante: MIKUNI Modelo: 36EIDW x 2'),
 C('Spark plug (OM)','engine','NGK CR9EK, gap 0.6 – 0.7 mm','OM04',82,'8-1','NGK/CR9EK ... 0.6–0.7 mm'),
 C('Primary / secondary reduction (OM)','drivetrain','86/44 (1.955); 46/16 (2.875)','OM04',82,'8-1','Relación de reducción primaria: 86/44 (1.955) ... secundaria: 46/16 (2.875)'),
 C('Gear ratios (OM)','drivetrain','1st 37/13 (2.846); 2nd 37/19 (1.947); 3rd 28/18 (1.556); 4th 32/24 (1.333); 5th 25/21 (1.190); 6th 26/24 (1.083)','OM04',83,'8-2','1a: 37/13 (2.846) ... 6a: 26/24 (1.083)'),
 C('Caster / trail (OM)','chassis','25.0° / 97.5 mm','OM04',83,'8-2','Ángulo del eje delantero: 25.0 ° Base del ángulo de inclinación: 97.5 mm',value=25.0,unit='°'),
 C('Front turn signal bulbs (EU)','electrical','12 V 10 W × 2 (EU) — USA manual: 21 W/5 W','OM04',84,'8-3','Luz de intermitencia delantera: 12 V, 10.0 W × 2'),
 C('Auxiliary (position) lights (EU)','electrical','12 V 5 W × 2','OM04',84,'8-3','Luz auxiliar: 12 V, 5.0 W × 2'),
 C('Tachometer red zone (EU 2006 OM)','engine','from 14,000 r/min','OM06',None,None,'Zona roja: a partir de 14000 rpm',value=14000,unit='r/min',notes='Owner-manual text, tachometer section (OM06 text line ~645). Rev-limiter rpm itself is not published.'),
 C('Running-in limits (EU 2006 OM)','engine','0–1000 km: avoid > 7000 r/min; 1000–1600 km: avoid > 8400 r/min','OM06',None,None,'... de 7000 r/min. ... de 8400 r/min.'),
]
S['brochure_and_press']=[
 C('Maximum power (brochure 2004)','engine','72 kW (98 HP) @ 12,000 rpm','BRO04',1,None,'Max. power 72 kW (98 HP) @ 12,000 rpm',value=72,unit='kW'),
 C('Maximum torque (brochure 2004)','engine','63.1 Nm (6.4 kg-m) @ 10,000 rpm','BRO04',1,None,'Max. torque 63.1 Nm (6.4 kg-m) @ 10,000 rpm',value=63.1,unit='N·m'),
 C('Dry weight (brochure 2004 Fazer)','general','187 kg','BRO04',1,None,'Dry weight 187 kg',value=187,unit='kg',notes='Press release PR03 says 186 kg (Fazer) / 180 kg (FZ6) — conflict of 1 kg.'),
 C('Min. ground clearance (brochure 2004)','general','130 mm','BRO04',1,None,'Min. ground clearance 130 mm',value=130,unit='mm',notes='Conflicts with SM04/OM04 145 mm. Use 145 (manuals).'),
 C('Brake discs (brochure)','chassis','front dual Ø298 mm; rear single Ø245 mm','BRO04',1,None,'Front brake Dual discs, Ø 298 mm / Rear brake Single disc, Ø 245 mm'),
 C('Rear suspension (brochure)','chassis','Swinging arm (Linkless-type monocross), 130 mm wheel travel','BRO04',1,None,'Rear suspension Swinging arm (Linkless-type monocross)'),
 C('Oil capacity (brochure)','engine','3.4 litres','BRO04',1,None,'Oil tank capacity 3.4 litres'),
 C('Exhaust description (brochure)','exhaust','"great-sounding upswept pipes with a catalyzer"','BRO04',2,None,'great-sounding upswept pipes with a catalyzer for cleaner emissions'),
 C('Maximum power (press)','engine','72 kW (97.9 PS) / 12,000 rpm','PR03',None,None,'Maximum power 72kW(97.9PS)/12,000rpm',value=72,unit='kW'),
 C('Maximum torque (press)','engine','63.1 N·m (6.43 kgf·m) / 10,000 rpm','PR03',None,None,'Maximum torque 63.1N-m(6.43kgf-m)/10,000rpm',value=63.1,unit='N·m'),
 C('Exhaust layout (press)','exhaust','4-into-2-into-1 "up-muffler"','PR03',None,None,'4-into-2-into-1 "up-muffler"'),
 C('Weight distribution (press)','general','front 51 %','PR03',None,None,'optimized front-rear weight distribution (front 51%)',value=51,unit='%'),
 C('Fuel injection type (press)','fuel','group injection','PR03',None,None,'The fuel injection system adopted is a so-called group injection type'),
 C('Engine origin (press)','engine','developed directly from the YZF-R6 engine','PR03',None,None,'a new power unit that has been developed directly from the supersport YZF-R6 engine'),
 C('Frame (press)','chassis','CF aluminium die-cast main frame','PR03',None,None,"The new main frame is made with Yamaha's exclusive CF aluminum die casting technology"),
 C('Dimensions (press, export model)','general','L × W × H 2,095 × 750 × 1,215 mm (FZ6-N height 1,085 mm)','PR03',None,None,'Length x Width x Height: 2,095mm x 750mm x 1,215[1,085]mm'),
 C('Dry weight (press)','general','186 kg (Fazer) / 180 kg (FZ6)','PR03',None,None,'Dry weight 186kg(Fazer)/180kg(FZ6)',value=186,unit='kg'),
]
# firing order / derived engine data for sound
cyl=4; b=65.5; s=44.5
vd=cyl*3.141592653589793/4*(b/10)**2*(s/10)
vc1=(vd/cyl)/(12.2-1)
S['engine_sound_derived']=[
 {'item':'Firing order','group':'engine/sound','standard':'1-2-4-3','value':None,'unit':None,
  'source':src('SM04',89,'3-12','Valve clearance measuring sequence Cylinder #1 → #2 → #4 → #3 ... Degrees that the crankshaft is turned counterclockwise: Cylinder #2 180°, Cylinder #4 360°, Cylinder #3 540°'),
  'notes':'The SM gives this as the combustion-cycle sequence used for valve-clearance checking: starting with #1 at TDC compression, #2 reaches TDC compression after 180° of crank rotation, #4 after 360°, #3 after 540°. That is the firing order 1-2-4-3 at even 180° intervals. The page image also shows the combustion-cycle chart (D marks at #1 0°, #2 180°, #4 360°, #3 540°) and a top view with cylinders #1-#4 numbered left to right with the front arrow up.','tag':'oem-manual','verified':True,'verification':'visual 2026-12-17: pages/SM-5VX-28197-10_p-089.png (text and combustion-cycle chart)'},
 {'item':'Firing interval','group':'engine/sound','standard':'180° crank (even), 4 firings per 720°','value':180,'unit':'° crank','tag':'derived',
  'source':src('SM04',89,'3-12','Cylinder #2 180°, Cylinder #4 360°, Cylinder #3 540°'),'formula':'720° / 4 cylinders; matches the 180° steps in the SM table'},
 {'item':'Crank layout','group':'engine/sound','standard':'flat-plane (180°) crank: pins 1 & 4 in phase, pins 2 & 3 in phase, 180° apart (implied by even 180° firing of an inline-4 with order 1-2-4-3)','value':None,'unit':None,'tag':'derived',
  'source':src('SM04',89,'3-12','firing sequence table'),'notes':'Not stated in words in any document found; derived. SM 3-12 top-view figure (front arrow up) numbers the cylinders #1-#4 from the left side of the bike to the right.','verified':True,'verification':'visual 2026-12-17: pages/SM-5VX-28197-10_p-089.png'},
 {'item':'Swept volume (geometric)','group':'engine/sound','standard':f'{vd:.1f} cm3','value':round(vd,1),'unit':'cm3','tag':'derived','formula':'4 × π/4 × 6.55² × 4.45','source':src('SM04',29,'2-2','Bore × stroke 65.5 × 44.5 mm')},
 {'item':'Clearance volume per cylinder','group':'engine/sound','standard':f'{vc1:.2f} cm3','value':round(vc1,2),'unit':'cm3','tag':'derived','formula':'Vd1 / (CR − 1) with CR 12.2','source':src('SM04',29,'2-2','Compression ratio 12.2 : 1'),
  'notes':'SM also gives cylinder-head (combustion chamber) volume 10.3 – 10.9 cm3 (PDF p.30); the difference is the piston crown / gasket volume.'},
 {'item':'Cam lobe lift (base-circle estimate)','group':'engine/sound','standard':'intake ≈ exhaust ≈ 7.5 mm (lobe height A 32.45–32.55 minus base-circle B 24.95–25.05)','value':7.5,'unit':'mm','tag':'derived',
  'source':src('SM04',31,'2-4','Intake/Exhaust camshaft lobe dimensions Measurement A 32.45 ~ 32.55 mm, Measurement B 24.95 ~ 25.05 mm'),
  'notes':'Direct-acting bucket tappets (shims, "COJIN AJUSTADOR" in the catalogue), so valve lift ≈ lobe lift − valve clearance ≈ 7.3 mm (intake) / 7.2 mm (exhaust). Valve timing (open/close angles) is NOT published in any document found.'},
 {'item':'Valve timing (IVO/IVC/EVO/EVC)','group':'engine/sound','standard':None,'value':None,'unit':None,'tag':None,'source':None,
  'notes':'Not published in the FZ6 service manuals (checked SM04 chapter 2 and 5 CAMSHAFTS). Gap.'},
 {'item':'Ignition timing at idle','group':'engine/sound','standard':'5° BTDC at 1,300 r/min (digital advancer)','value':5,'unit':'° BTDC','tag':'oem-manual','source':src('SM04',41,'2-14','Ignition timing 5_ BTDC at 1,300 r/min / Advancer type Digital')},
 {'item':'Overall gear ratio, 1st … 6th','group':'drivetrain','standard':'; '.join(f'{g}: {1.955*r*2.875:.3f}' for g,r in zip(['1st','2nd','3rd','4th','5th','6th'],[37/13,37/19,28/18,32/24,25/21,26/24])),
  'value':None,'unit':None,'tag':'derived','formula':'(86/44) × gear × (46/16)','source':src('SM04',36,'2-9','Primary 86/44 (1.955); Secondary 46/16 (2.875); gears 37/13 … 26/24')},
 {'item':'Road speed at 12,000 r/min in 6th (club table, 180/55-17 rear)','group':'drivetrain','standard':'234.0 km/h (computed, no slip)','value':234.0,'unit':'km/h','tag':'derived',
  'source':{'doc':'CLUBSPD','pdfPage':1,'nature':'secondary','quote':'6ª ... 12.000 ... 234,0 (A - 180/55-17, 629,8 mm)'},'notes':'Club-computed from the OEM ratios with tyre diameter 629.8 mm; a calculation, not a measured top speed.'},
]
# numeric-friendly firing frequencies
S['engine_sound_derived'].append({'item':'Firing frequency idle → peak power → red zone','group':'engine/sound','standard':'1,300 r/min → 43.3 Hz; 12,000 → 400 Hz; 14,000 → 466.7 Hz','value':None,'unit':'Hz','tag':'derived','formula':'f = rpm/60 × 4/2 (4-stroke inline-4 = 2 firings per crank revolution)','source':src('SM04',29,'2-2','Engine idling speed 1,250 ~ 1,350 r/min')})
# verification defaults
VISPAGES={28,30,31,32,33,35,36,37,38,39,40}  # spec pages read on the page image
for sec,rows in S.items():
    for r in rows:
        if 'verified' in r: continue
        doc=(r.get('source') or {}).get('doc')
        pdfp=(r.get('source') or {}).get('pdfPage')
        if doc=='SM04' and pdfp in VISPAGES and sec in ('general_specs','engine_specs','chassis_specs'):
            r['verified']=True; r['verification']='visual 2026-12-17: transcribed row compared with page image pages/SM-5VX-28197-10_p-%03d.png'%pdfp + ('; "×" glyph restored by reading the image' if r.get('notes','').startswith('The multiplication') else '')
            continue
        if doc in ('SM04','SM05','SM06A','SM04N','OM04','OM06','BRO04','PR03'):
            r['verified']=None; r['verification']='transcribed from the born-digital PDF/HTML text layer by script (_scripts/parse_spec_tables.py / parse_torques.py) or by hand; not yet re-read on the page image'
        elif r.get('tag')=='derived':
            r['verified']=True; r['verification']='arithmetic recomputed in build script'
out={'bike':'Yamaha FZ6-S Fazer (S1, RJ07; model codes 5VX1 2004, 5VX6 2005, 5VXB/5VXD 2006, 4P51/4P52 FZ6-SA ABS 2006, 5VXL/4P53 2007; USA FZ6 5VX3/5VX4 2004, 5VX8/9/A 2005). Target: 2005 FZ6-S Fazer (5VX6), Europe/UK.',
     'generated':datetime.date(2026,12,17).isoformat(),
     'notes':['The base workshop manual found is the US FZ6-SS/SSC manual (LIT-11616-17-50). The US 2004 "FZ6" is the half-faired bike, i.e. the same body as the European FZ6-S Fazer; the European 5VX1-AS1 base manual (Spanish) exists on the same site but was not downloaded.',
              'US-only rows (CAL evaporative canister, CAL con-rod bolts, US tyre-load wording) are kept and labelled; EU values come from the EU owner\'s manuals and the FZ6-SA supplement.',
              'Text layers are born-digital (FrameMaker/Distiller); the multiplication sign, degree sign and some symbols are missing glyphs in the text layer and are restored by hand where noted.',
              'Power and torque curves were NOT found in any OEM document: only the peak values (72 kW @ 12,000 r/min; 63.1 N·m @ 10,000 r/min).'],
     'sources':list(SRC.values()),'sections':S}
n=sum(len(v) for v in S.values())
out['totals']={'rows':n,'bySection':{k:len(v) for k,v in S.items()}}
import collections as _c
out['verification']={'date':'2026-12-17','counts':dict(_c.Counter(str(r.get('verified')) for v in S.values() for r in v)),
  'method':'SM04 spec pages 2-1, 2-3..2-6, 2-8..2-13 (pdf 28,30-33,35-40) and p.29 / p.89 read on rendered page images (pages/); remaining rows transcribed from text layer by script',
  'crossCheck':'SM05 (2005 supplement PDF) embeds the same base-manual spec tables: 331 common rows identical to SM04 (same source text, not independent)',
  'conflicts':['ground clearance 145 (SM/OM) vs 130 (brochure)','dry weight 187 (brochure) vs 186 (press)','piston height H 4 mm (2004) vs 5 mm (2005)','swingarm pivot torque 120 (2004) vs 125 Nm (2005)','con-rod caps 15 Nm+150 deg nut (2004 ex-CAL) vs 15 Nm+120 deg bolt (2005 all)','front turn signal bulbs EU 10 W vs US 21/5 W']}
json.dump(out,open(os.path.join(B,'service-data.json'),'w'),indent=1,ensure_ascii=False)
print('rows',n)
