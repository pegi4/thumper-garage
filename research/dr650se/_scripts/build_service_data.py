# Builds research/dr650se/service-data.json from hand-transcribed values (verified against page images)
# plus automatic extraction of dimension-bearing rows from the parsed parts catalogues.
# Run: python3 -I build_service_data.py
import json, re, os

BASE = '/home/pegi4/Documents/motors3d/research/dr650se'

sources = [
    {"id": "SM", "title": "Suzuki DR650SE Service Manual (base 1996 'T' model, (c) Suzuki Motor Corp. 1995) with bound-in supplements: DR650SEV/W/X/Y ('97-'00, sect. 9), DR650SEK1 ('01, sect. 10), DR650SEK2-K7 ('02-'08, sect. 11), DR650SEK9 ('09, sect. 12)",
     "edition": "compiled OCR PDF (Suzuki document no. not printed in this copy; commonly catalogued as 99500-42110-01E)", "language": "en",
     "url": "https://en.enduro.team/images/a/aa/SuzukiDr650se96-09ShopManual.pdf",
     "file": "raw/enduroteam-sm-96-09/SuzukiDr650se96-09ShopManual.pdf", "pages": 277, "nature": "oem-manual (owner-club wiki upload)",
     "page_ref_format": "manual page (e.g. 7-28) + pdf page"},
    {"id": "SM-scan01", "title": "Suzuki DR650SE Service Manual (base + supplements to DR650SEK1 '01), high-quality colour scan, no text layer",
     "edition": "scan dated 2003-07-19", "language": "en",
     "url": "https://en.enduro.team/images/f/fe/DR650manual.pdf",
     "file": "raw/enduroteam-sm-96-01/DR650manual.pdf", "pages": 264, "nature": "oem-manual (owner-club wiki upload)"},
    {"id": "OM2008", "title": "Suzuki DR650SE Owner's Manual, Part No. 99011-32E63-03A, June 2008, EN",
     "edition": "99011-32E63-03A", "language": "en",
     "url": "https://en.enduro.team/images/e/ef/DR650_OwnersManual_96_up.pdf",
     "file": "raw/enduroteam-owners-96up/DR650_OwnersManual_96_up.pdf", "pages": 116, "nature": "oem-manual (owner-club wiki upload)"},
    {"id": "OM2020", "title": "Suzuki DR650S (2020) Owner's Manual (pdf2htmlEX rendering on manua.ls)",
     "edition": "2020 model year (part no. not shown)", "language": "en",
     "url": "https://www.manua.ls/suzuki/dr650s-2020/manual",
     "file": "raw/manua-ls-dr650s-2020-owners/", "pages": 129, "nature": "oem-manual (manual archive site)"},
    {"id": "PC-K6", "title": "Suzuki Parts Catalogue (SP46A) DR650SEK6, 2005-9 1st edition",
     "edition": "2005-9 1st edition", "language": "en",
     "url": "http://mxrob.com/DR650Parts_05-09.pdf",
     "file": "raw/mxrob-partscat-05-09/DR650Parts_05-09.pdf", "pages": 86, "nature": "oem-parts-catalogue (personal site upload)"},
    {"id": "PC-K7L0", "title": "Suzuki Parts Catalogue DR650 K7/K8/K9/L0, 2010-4 5th edition (Spanish preface, English tables)",
     "edition": "2010-4 5th edition", "language": "es/en",
     "url": "https://www.moto4.ru/downloads/Suzuki-DR650SE-parts-catalog.pdf",
     "file": "raw/moto4ru-partscat-10-14/Suzuki-DR650SE-parts-catalog.pdf", "pages": 91, "nature": "oem-parts-catalogue (dealer/forum site upload)"},
    {"id": "BR2025", "title": "Suzuki Motor USA 2025 DR650S product brochure / spec sheet",
     "edition": "2025", "language": "en",
     "url": "https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2025/dualsport/2025dualsportdr650sosr30.pdf",
     "file": "raw/suzukicycles-brochure-2025/2025dualsportdr650sosr30.pdf", "pages": 4, "nature": "oem-brochure (official)"},
    {"id": "BR2026", "title": "Suzuki Motor USA 2026 DR650S product brochure / spec sheet",
     "edition": "2026", "language": "en",
     "url": "https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2026/dualsport/2026dualsportdr650spbr20.pdf",
     "file": "raw/suzukicycles-brochure-2026/2026dualsportdr650spbr20.pdf", "pages": 4, "nature": "oem-brochure (official)"},
    {"id": "AFT-WRP", "title": "WRP fork oil seal kit WY-55-122 listing for DR650SE 1996-2020 (43x55x10.5)",
     "edition": "retail listing", "language": "en",
     "url": "https://www.threepiece.us/bikemaster-fork-seal-43-x-55-x-10-5-429022", "file": None, "pages": None, "nature": "aftermarket-spec"},
]

def E(item, value=None, unit='mm', standard=None, limit=None, doc='SM', page=None, kind='oem-manual', applies=None, note=None):
    d = {"item": item, "value": value, "unit": unit, "standard": standard, "service_limit": limit,
         "source": {"doc": doc, "page": page}, "kind": kind}
    if applies: d["applies"] = applies
    if note: d["note"] = note
    return d

SD = '7-28..7-35 (pdf 229-236); same in 9-3..9-10 (pdf 244-251), 10-2..10-9 (pdf 255-262), 11-3..11-10 (pdf 267-274)'
def sd(p): return f'{p}'

S = {}

S['general_dimensions'] = [
    E('Overall length', 2255, standard='2255', page='1-7 (pdf 14); 12-2 (pdf 276)', applies='all markets except E-17/18/22 (and E-28 from 2001)'),
    E('Overall length (low seat)', 2235, page='1-7 (pdf 14)'),
    E('Overall length (E-17, E-18, E-22 / E-28 long rear fender version)', 2345, page='1-7 (pdf 14); 10-1 (pdf 254); 11-2 (pdf 266)', applies='1996: E-18,22; 1997-2000: E-17,18,22; 2001: E-17,22,28; 2002-08: E-17,28'),
    E('Overall length (E-17/18/22/28, low seat)', 2325, page='1-7 (pdf 14)'),
    E('Overall width', 865, page='1-7 (pdf 14)'),
    E('Overall height', 1205, page='1-7 (pdf 14); 9-1; 10-1', applies='1996-2001'),
    E('Overall height (low seat)', 1165, page='1-7 (pdf 14)', applies='1996-2001'),
    E('Overall height', 1195, page='11-2 (pdf 266, marked * = changed); 12-2 (pdf 276)', applies='2002 onward (also OM2020 p.125, BR2026)'),
    E('Overall height (low seat)', 1155, page='11-2 (pdf 266); 12-2 (pdf 276)', applies='2002 onward'),
    E('Wheelbase', 1490, page='1-7 (pdf 14)'),
    E('Wheelbase (low seat)', 1475, page='1-7 (pdf 14)'),
    E('Ground clearance', 265, page='1-7 (pdf 14)'),
    E('Ground clearance (low seat)', 225, page='1-7 (pdf 14)'),
    E('Seat height', 885, page='1-7 (pdf 14)'),
    E('Seat height (low seat)', 845, page='1-7 (pdf 14)', note='lowered 40 mm by relocating fork/shock internals + shorter silver side stand (SM 5-47)'),
    E('Dry mass', 147, unit='kg', page='1-7 (pdf 14)', applies='1996-2008'),
    E('Curb mass', 166, unit='kg', page='12-2 (pdf 276)', applies='2009+ E-03/28/33 (165 kg E-24); OM2008 p.110 also 166 kg; BR2026 166 kg'),
    E('Caster (rake)', '28 deg 30 min', unit='deg', page='1-8 (pdf 15)'),
    E('Trail', 111, page='1-8 (pdf 15)'),
    E('Steering angle (each side)', 43, unit='deg', page='1-8 (pdf 15); 12-2'),
    E('Turning radius', 2.5, unit='m', page='1-8 (pdf 15)'),
    E('Front fork stroke', 260, page='1-8 (pdf 15)'),
    E('Front fork stroke (low seat)', 220, page='1-8 (pdf 15)'),
    E('Rear wheel travel', 260, page='1-8 (pdf 15)'),
    E('Rear wheel travel (low seat)', 220, page='1-8 (pdf 15)'),
    E('Brake pedal height (pedal top below footrest top face)', 5, standard='5', page='2-11 (pdf 28); 7-33'),
]

S['engine_general'] = [
    E('Type', 'four-stroke, air-cooled (oil-cooled head, "SACS" in 1996-2000 text), OHC (SOHC 4-valve, rocker arms)', unit=None, page='1-7 (pdf 14); 10-1 drops "SACS"'),
    E('Number of cylinders', 1, unit=None, page='1-7 (pdf 14)'),
    E('Bore', 100, page='1-7 (pdf 14)'),
    E('Stroke', 82, page='1-7 (pdf 14)'),
    E('Displacement', 644, unit='cm3', page='1-7 (pdf 14)'),
    E('Compression ratio', '9.5:1', unit=None, page='1-7 (pdf 14)'),
    E('Spark plugs per cylinder', 2, unit='pcs', page='3-9 "Remove the two spark plugs" (pdf 46); PC-K6 B-3 ref 20 qty 2', note='twin-plug head, one ignition coil with two HT leads (secondary resistance measured plug cap - plug cap)'),
    E('Compression pressure (auto decomp actuated)', 850, unit='kPa', standard='approx. 850 kPa (120 psi)', page='7-29 (pdf 230)'),
    E('Idle speed', '1500 +/- 100', unit='r/min', page='7-32 (pdf 233)', note='E-18: 1500 +/- 50'),
    E('Ignition timing', '10 deg BTDC at 1500 r/min', unit=None, page='7-33 (pdf 234)'),
    E('Starter system', 'electric, automatic decompression on camshaft', unit=None, page='1-7; 3-26 (pdf 63)'),
    E('Lubrication', 'wet sump, trochoid oil pump, oil cooler, oil jets to piston', unit=None, page='1-7; 4-15 (pdf 110)'),
    E('Generator rotor bolt tool', '36 mm offset wrench used on generator rotor bolt (=> bolt head 36 mm across flats)', unit=None, page='3-11 (pdf 48); 3-52 (pdf 89)', kind='derived'),
]

S['engine_mounting'] = [
    E('Engine mounting bolt (1) length', 53, page='3-6 (pdf 43)'),
    E('Engine mounting bolt (2) length', 100, page='3-6 (pdf 43)'),
    E('Engine mounting bolt (3) length (long through-bolt, inserted from left)', 235, page='3-6 (pdf 43)'),
    E('Engine mounting bolt (4) length (long through-bolt, inserted from left)', 235, page='3-6 (pdf 43)'),
    E('Engine mounting bolt (5) length', 130, page='3-6 (pdf 43)'),
    E('Engine mounting spacer (6) length', 27, page='3-6 (pdf 43)'),
    E('Engine mounting spacer (7) length', 65, page='3-6 (pdf 43)'),
    E('Engine mounting nut A torque', 40, unit='N*m', page='3-6 (pdf 43)'),
    E('Engine mounting nuts B,C,D,E torque (10 mm)', 65, unit='N*m', page='3-6 (pdf 43)'),
    E('Engine mounting nuts F,G torque', 40, unit='N*m', page='3-6 (pdf 43)'),
    E('Engine mounting bracket bolts H torque', 23, unit='N*m', page='3-6 (pdf 43)'),
]

S['lubrication'] = [
    E('Engine oil type', 'SAE 10W-40, API SF or SG (OM2020: API SF/SG or SH/SJ with JASO MA)', unit=None, page='7-35 (pdf 236)'),
    E('Engine oil capacity, oil change', 2300, unit='ml', page='1-8 (pdf 15)'),
    E('Engine oil capacity, with filter change', 2400, unit='ml', page='1-8 (pdf 15)'),
    E('Engine oil capacity, overhaul', 2600, unit='ml', page='1-8 (pdf 15)'),
    E('Oil pump reduction ratio', '1.633 (61/28 x 30/20 x 15/30)', unit=None, page='7-30 (pdf 231)'),
    E('Oil pressure at 60 degC, 3000 r/min', '30-70', unit='kPa', standard='above 30 kPa, below 70 kPa', page='7-30 (pdf 231)'),
    E('Oil drain plug torque', 23, unit='N*m', page='7-25 (pdf 226)', note='2-8 (pdf 25) text says 24 N*m - table value 23 used'),
]

carb_common = '7-32 (pdf 233); 9-7 (pdf 248); 10-6 (pdf 259, verified from image); 11-7 (pdf 271)'
S['fuel_system_carburetor'] = [
    E('Carburetor type', 'MIKUNI BST40SS (CV, 40 mm)', unit=None, page=carb_common),
    E('Bore size', 40, page=carb_common),
    E('I.D. No.', '32E1 (E-03; E-28 from 2001), 32E6 (E-33), 32E5 (E-28 1996-2000), 32E2 (E-18), 32E0 (E-02/04/34), 32E8 (E-37), 32E3 (E-17/22/24), 32E4 (U-type E-22)', unit=None, page=carb_common),
    E('Float height', 14.7, standard='14.7 +/- 1.0', page=carb_common),
    E('Main jet (E-03/E-33; E-28 2001+)', '#140', unit=None, page='10-6 (pdf 259) image', note='OCR of 7-32 garbles as "#JLIO"; image of 10-6 reads #140'),
    E('Main jet (E-28 1996-2000; E-02/04/34/37/17/22/24)', '#140', unit=None, page=carb_common),
    E('Main jet (E-18)', '#137.5', unit=None, page=carb_common),
    E('Jet needle (E-03/E-33)', '6F23 (non-adjustable)', unit=None, page=carb_common),
    E('Jet needle (E-28 1996-2000 and Europe/Australia)', '6F19, 3rd clip', unit=None, page=carb_common),
    E('Jet needle (E-18)', '6H21, 4th clip', unit=None, page=carb_common),
    E('Needle jet', 'Y-5M (E-03/33), Y-5 (others)', unit=None, page=carb_common),
    E('Throttle valve', '#95', unit=None, page=carb_common),
    E('Pilot jet', '#42.5', unit=None, page=carb_common),
    E('Starter jet (G.S.)', '#40', unit=None, page=carb_common),
    E('Pilot screw', 'PRE-SET (E-03/28/33 plugged); 1-1/2 turns back E-02/04/34; 1.0 turn E-17/22/24/18; 1-1/8 turns U-type E-22', unit=None, page=carb_common),
    E('Throttle cable play', '0.5-1.0', page='7-32 (pdf 233)', applies='1996-2001'),
    E('Throttle cable play', '2.0-4.0', page='11-7 (pdf 271)', applies='2002-2008+'),
    E('Starter (choke) cable play', '0.5-1.0', page='7-32 (pdf 233)', applies='1996-2001 (not listed 2002+)'),
    E('Fuel tank capacity incl. reserve', 13.0, unit='L', page='1-8 (pdf 15)', note='12.0 L California E-33; BR2026 lists 12.0 L for all US 2026'),
    E('Fuel reserve', 3.0, unit='L', page='1-8 (pdf 15)'),
    E('Fuel type', 'unleaded, >= 87 pump octane (R+M)/2 (US); 85-95 RON (1996-2001 others), 91 RON (2002+ others)', unit=None, page='7-35 (pdf 236); 11-10'),
]

S['valves_guides_springs'] = [
    E('Valve head diameter IN', 33, standard='33', page='7-28 (pdf 229)'),
    E('Valve head diameter EX', 28, standard='28', page='7-28 (pdf 229)'),
    E('Valves per cylinder', '4 (2 IN, 2 EX)', unit=None, doc='PC-K6', page='B-10 refs 16,17 qty 2 each (pdf 26)'),
    E('Valve clearance IN (cold)', '0.08-0.13', standard='0.08-0.13', page='7-28 (pdf 229)'),
    E('Valve clearance EX (cold)', '0.17-0.22', standard='0.17-0.22', page='7-28 (pdf 229)'),
    E('Valve guide to stem clearance IN', '0.010-0.037', standard='0.010-0.037', page='7-28 (pdf 229)'),
    E('Valve guide to stem clearance EX', '0.030-0.057', standard='0.030-0.057', page='7-28 (pdf 229)'),
    E('Valve stem deflection IN & EX', None, limit='0.35', page='7-28 (pdf 229)'),
    E('Valve guide I.D. IN & EX', '5.500-5.512', standard='5.500-5.512', page='7-28 (pdf 229)'),
    E('Valve stem O.D. IN', '5.475-5.490', standard='5.475-5.490', page='7-28 (pdf 229)'),
    E('Valve stem O.D. EX', '5.455-5.470', standard='5.455-5.470', page='7-28 (pdf 229)'),
    E('Valve stem runout', None, limit='0.05', page='7-28 (pdf 229)'),
    E('Valve head thickness', None, limit='0.5', page='7-28 (pdf 229)'),
    E('Valve stem end length', None, limit='2.7', page='7-28 (pdf 229)'),
    E('Valve seat width IN & EX', '0.9-1.1', standard='0.9-1.1', page='7-28 (pdf 229)'),
    E('Valve head radial runout', None, limit='0.03', page='7-28 (pdf 229)'),
    E('Valve spring free length INNER', None, limit='34.4', page='7-28 (pdf 229)'),
    E('Valve spring free length OUTER', None, limit='38.1', page='7-28 (pdf 229)'),
    E('Valve spring tension INNER', '5.9-6.7 kgf at 27.5 mm', unit='kgf', standard='5.9-6.7 @ 27.5 mm', page='7-28 (pdf 229)'),
    E('Valve spring tension OUTER', '13.8-15.8 kgf at 31.0 mm', unit='kgf', standard='13.8-15.8 @ 31.0 mm', page='7-28 (pdf 229)'),
    E('Valve stem oil seal', '5.5 x 11 x 8.2', doc='PC-K6', page='B-10 ref 22 (pdf 26)'),
    E('Valve guide oversize available', 'OS 0.3', doc='PC-K6', page='B-3 ref 5 (pdf 19)'),
]

S['camshaft_rocker_cylinder_head'] = [
    E('Cam lobe height IN', '33.710-33.750', standard='33.710-33.750', limit='33.410', page='7-29 (pdf 230)'),
    E('Cam lobe height EX', '33.700-33.740', standard='33.700-33.740', limit='33.400', page='7-29 (pdf 230)'),
    E('Camshaft journal oil clearance right & center', '0.032-0.066', standard='0.032-0.066', limit='0.150', page='7-29 (pdf 230)'),
    E('Camshaft journal oil clearance left', '0.028-0.059', standard='0.028-0.059', limit='0.150', page='7-29 (pdf 230)'),
    E('Camshaft journal holder I.D. right & center', '22.012-22.025', standard='22.012-22.025', page='7-29 (pdf 230)'),
    E('Camshaft journal holder I.D. left', '17.512-17.525', standard='17.512-17.525', page='7-29 (pdf 230)'),
    E('Camshaft journal O.D. right & center', '21.959-21.980', standard='21.959-21.980', page='7-29 (pdf 230)'),
    E('Camshaft journal O.D. left', '17.466-17.484', standard='17.466-17.484', page='7-29 (pdf 230)'),
    E('Camshaft runout', None, limit='0.10', page='7-29 (pdf 230)'),
    E('Rocker arm I.D.', '12.000-12.018', standard='12.000-12.018', page='7-29 (pdf 230)'),
    E('Rocker arm shaft O.D.', '11.973-11.984', standard='11.973-11.984', page='7-29 (pdf 230)'),
    E('Cylinder head distortion', None, limit='0.05', page='7-29 (pdf 230)'),
    E('Cylinder head cover distortion', None, limit='0.05', page='7-29 (pdf 230)'),
    E('Cam sprocket teeth', 38, unit='teeth', doc='PC-K6', page='B-10 ref 2 (pdf 26)'),
    E('Cylinder head bolts', '10x180 (2), 10x190 (1), 10x200 (1), 6x115 (2), 6x55 (4, cover), nuts 8 mm (2), studs 8x30 (2)', unit=None, doc='PC-K6', page='B-3 (pdf 19)'),
    E('Head bolt install positions', 'A: 200 mm bolt, B: 190 mm bolt, C: 180 mm bolt', unit=None, page='3-54 (pdf 91)'),
    E('Head gasket sealant (K1+)', 'SUZUKI BOND 1215 or 1207B on cylinder head cover / head mating face', unit=None, page='10-10 (pdf 263)'),
]

S['cylinder_piston_rings'] = [
    E('Piston to cylinder clearance', '0.020-0.030', standard='0.020-0.030', limit='0.120', page='7-29 (pdf 230)'),
    E('Cylinder bore', '100.000-100.015', standard='100.000-100.015', limit='nicks or scratches', page='7-29 (pdf 230)'),
    E('Piston diameter (measured 21 mm from skirt end)', '99.975-99.990', standard='99.975-99.990', limit='99.880', page='7-29 (pdf 230)'),
    E('Cylinder distortion', None, limit='0.05', page='7-29 (pdf 230)'),
    E('Piston ring free end gap 1st', 13.5, standard='approx. 13.5', limit='10.8', page='7-29 (pdf 230)'),
    E('Piston ring free end gap 2nd', 11.4, standard='approx. 11.4', limit='9.1', page='7-29 (pdf 230)'),
    E('Piston ring end gap 1st', '0.30-0.45', standard='0.30-0.45', limit='0.50', page='7-29 (pdf 230)'),
    E('Piston ring end gap 2nd', '0.45-0.60', standard='0.45-0.60', limit='1.00', page='7-29 (pdf 230)'),
    E('Piston ring to groove clearance 1st', None, limit='0.180', page='7-30 (pdf 231)'),
    E('Piston ring to groove clearance 2nd', None, limit='0.150', page='7-30 (pdf 231)'),
    E('Piston ring groove width 1st', '1.230-1.250', standard='1.230-1.250', page='7-30 (pdf 231)'),
    E('Piston ring groove width 2nd', '1.210-1.230', standard='1.210-1.230', page='7-30 (pdf 231)'),
    E('Piston ring groove width oil', '2.810-2.830', standard='2.810-2.830', page='7-30 (pdf 231)'),
    E('Piston ring thickness 1st', '1.170-1.190', standard='1.170-1.190', page='7-30 (pdf 231)'),
    E('Piston ring thickness 2nd', '1.150-1.170', standard='1.150-1.170', page='7-30 (pdf 231)'),
    E('Piston pin bore', '23.002-23.008', standard='23.002-23.008', limit='23.030', page='7-30 (pdf 231)'),
    E('Piston pin O.D.', '22.996-23.000', standard='22.996-23.000', limit='22.980', page='7-30 (pdf 231)'),
    E('Cylinder construction', 'aluminium cylinder with SCEM plated bore', unit=None, doc='BR2026', page='p.2', kind='oem-brochure'),
]

S['conrod_crankshaft_balancer'] = [
    E('Conrod small end I.D.', '23.006-23.014', standard='23.006-23.014', limit='23.040', page='7-30 (pdf 231)'),
    E('Conrod deflection', None, limit='3.0', page='7-30 (pdf 231)'),
    E('Conrod big end side clearance', '0.10-0.65', standard='0.10-0.65', limit='1.00', page='7-30 (pdf 231)'),
    E('Conrod big end width', '24.95-25.00', standard='24.95-25.00', page='7-30 (pdf 231)'),
    E('Crankshaft runout', None, limit='0.05', page='7-30 (pdf 231)'),
    E('Crank web to web width', '71.0 +/- 0.1', standard='71.0 +/- 0.1', page='7-30 (pdf 231); 3-43 (pdf 80)'),
    E('Big-end needle bearing', '37 x 47 x 25', doc='PC-K6', page='B-7 ref 4 (pdf 23)'),
    E('Crank main bearing RH', '40 x 80 x 18', doc='PC-K6', page='B-7 ref 8 (pdf 23)'),
    E('Crank oil seal RH', '16 x 30 x 6', doc='PC-K6', page='B-7 ref 10 (pdf 23)'),
    E('Primary drive gear teeth', 28, unit='teeth', doc='PC-K6', page='B-7 ref 14 (pdf 23)'),
    E('Balancer bearings', 'RH 22 x 56 x 16, LH 20 x 47 x 14', doc='PC-K6', page='B-9 refs 2,3 (pdf 25)'),
    E('Balancer driven gear teeth', 43, unit='teeth', doc='PC-K6', page='B-9 ref 4 (pdf 25)'),
    E('Crankshaft bearing ring nut torque', 80, unit='N*m', page='7-25 (pdf 226)'),
]

S['clutch'] = [
    E('Clutch type', 'wet multi-plate, rack-and-pinion push release, 4 coil springs', unit=None, page='3-49 (pdf 86); PC-K6 C-9'),
    E('Clutch drive (friction) plates', '7 x No.1 + 1 x No.2 = 8', unit='pcs', page='3-49 (pdf 86)'),
    E('Clutch driven (steel) plates', '7 x No.1 (T 1.6) + 1 x No.2 thicker (T 2.0) = 8', unit='pcs', page='3-49 (pdf 86); PC-K6 C-9 refs 11,15'),
    E('Drive plate thickness No.1 & No.2', '2.9-3.1', standard='2.9-3.1', limit='2.6', page='7-31 (pdf 232)'),
    E('Driven plate distortion', None, limit='0.10', page='7-31 (pdf 232)'),
    E('Clutch spring free length', None, limit='33.0', page='7-31 (pdf 232)'),
    E('Clutch lever play', '10-15', standard='10-15', page='7-31 (pdf 232)'),
    E('Clutch spring bolts', '6 x 16 (4)', doc='PC-K6', page='C-9 ref 18 (pdf 35)'),
    E('Judder washer / seat plate', '117 x 132.5 x 1.2', doc='PC-K6', page='C-9 refs 14,15 (pdf 35)'),
    E('Primary driven gear teeth', '61 (and 20 = oil pump drive)', unit='teeth', doc='PC-K6', page='C-9 ref 1 "NT:61/20" (pdf 35)'),
    E('Primary reduction ratio', '2.178 (61/28)', unit=None, page='7-31 (pdf 232)'),
]

S['transmission_drive'] = [
    E('Transmission', '5-speed constant mesh, 1-down 4-up', unit=None, page='1-7 (pdf 14)'),
    E('1st (Low) ratio', '2.416 (29/12)', unit=None, page='7-31 (pdf 232)'),
    E('2nd ratio', '1.625 (26/16)', unit=None, page='7-31 (pdf 232)'),
    E('3rd ratio', '1.238 (26/21)', unit=None, page='7-31 (pdf 232)'),
    E('4th ratio', '1.000 (21/21)', unit=None, page='7-31 (pdf 232)'),
    E('5th (Top) ratio', '0.826 (19/23)', unit=None, page='7-31 (pdf 232)'),
    E('Countershaft tooth counts 1st..5th drive', '12 (integral), 16, 21, 21, 23', unit='teeth', doc='PC-K6', page='C-10 (pdf 36)'),
    E('Driveshaft tooth counts 1st..5th driven', '29, 26, 26, 21, 19', unit='teeth', doc='PC-K6', page='C-10/C-11 (pdf 36-37)'),
    E('Countershaft bearings', 'RH 22 x 56 x 16, LH 17 x 40 x 12', doc='PC-K6', page='C-10 (pdf 36)'),
    E('Driveshaft bearings', 'RH 20 x 42 x 12, LH 25 x 62 x 17; LH oil seal 25 x 44 x 7', doc='PC-K6', page='C-11 (pdf 37)'),
    E('Final reduction ratio', '2.800 (42/15) E-03/28/33; 2.733 (41/15) others', unit=None, page='7-31 (pdf 232)'),
    E('Engine (front) sprocket', 15, unit='teeth', doc='PC-K6', page='C-11 ref 31 (pdf 37)'),
    E('Rear sprocket', '42 (E-03/28/33); 41 others', unit='teeth', doc='PC-K6', page='H-10 ref 12 (pdf 73)'),
    E('Drive chain', 'DID 525V9 (1996-2000), DID 525V8 (2001-2008), DID 525V9 (2009, OM2008, BR2025/2026), DID 525V11 (OM2020); 110 links', unit=None, page='1-7; 10-1; 11-2; 12-2'),
    E('Drive chain 20-pitch length', None, limit='319.4', page='7-31 (pdf 232)'),
    E('Drive chain slack', '30-45', standard='30-45', page='7-31 (pdf 232)'),
]

S['gearshift'] = [
    E('Shift fork to groove clearance', '0.10-0.30', standard='0.10-0.30', limit='0.50', page='7-31 (pdf 232)'),
    E('Shift fork groove width', '5.0-5.1', standard='5.0-5.1', page='7-31 (pdf 232)'),
    E('Shift fork thickness', '4.8-4.9', standard='4.8-4.9', page='7-31 (pdf 232)'),
    E('Gearshift arm stopper torque', 19, unit='N*m', page='7-25 (pdf 226)'),
]

S['starter_kick'] = [
    E('Kickstarter', 'none (electric start only)', unit=None, page='1-7 (pdf 14)'),
    E('Starter clutch slip (torque limiter) torque', '42-64', unit='N*m', page='3-35 (pdf 72)'),
    E('Starter clutch bolt torque', 25, unit='N*m', page='7-25 (pdf 226)'),
    E('Starter relay resistance', '3-5', unit='ohm', page='7-33 (pdf 234)'),
]

S['electrical'] = [
    E('Ignition type', 'CDI (DC-CDI per BR2026)', unit=None, page='1-8 (pdf 15)'),
    E('Spark plug', 'NGK CR10E or DENSO U31ESR-N (BR2025/2026 list NGK DR8EA / DENSO X24ESR-U - unverified, conflicts with OM2020)', unit=None, page='7-33 (pdf 234)'),
    E('Spark plug gap', '0.7-0.8', standard='0.7-0.8', page='7-33 (pdf 234)'),
    E('Spark performance', 'over 8 mm at 1 atm', unit=None, page='7-33 (pdf 234)'),
    E('Ignition coil primary resistance', '0.07-0.12', unit='ohm', page='7-33 (pdf 234)'),
    E('Ignition coil secondary resistance (plug cap - plug cap)', '23-25', unit='kohm', page='7-33 (pdf 234)'),
    E('Generator charging coil resistance (Y-Y)', '0.5-0.9', unit='ohm', page='7-33 (pdf 234)'),
    E('Generator power source coil resistance (B-W)', '0.1-0.2', unit='ohm', page='7-33 (pdf 234)'),
    E('Pick-up coil resistance (Bl-G)', '170-256', unit='ohm', page='7-33 (pdf 234)'),
    E('Generator no-load voltage', '> 75 V AC at 5000 r/min', unit=None, page='7-33 (pdf 234)'),
    E('Generator max output', 'approx. 200 W at 5000 r/min (three-phase AC)', unit=None, page='7-33 (pdf 234)'),
    E('Regulated voltage', '13.0-16.0 V at 5000 r/min', unit=None, page='7-33 (pdf 234)'),
    E('Battery', 'YTX9-BS, 12 V 28.8 kC (8 Ah)/10HR', unit=None, page='7-33 (pdf 234)'),
    E('Fuses', 'main 30 A; headlight HI 10 A; headlight LO 10 A', unit=None, page='7-33 (pdf 234)'),
    E('Headlight', '12 V 60/55 W (H4)', unit=None, page='7-33 (pdf 234); OM2020 p.126'),
    E('Parking/position light', '12 V 4 W (except E-03/24/28/33)', unit=None, page='7-33 (pdf 234)'),
    E('Turn signal light', '12 V 21 W', unit=None, page='7-33'),
    E('Tail/brake light', '12 V 5/21 W', unit=None, page='7-33'),
    E('License plate light', '12 V 5 W', unit=None, page='7-33'),
    E('Speedometer light', '12 V 3 W (1996-2000), 12 V 1.7 W (2001+)', unit=None, page='7-33; 10-1; 11-8'),
    E('Indicator lights (neutral, high beam, turn)', '12 V 2 W each', unit=None, page='7-33'),
]

S['wheels'] = [
    E('Front rim size', 'J21 x 1.85 (aluminium rim, steel/stainless spokes)', unit=None, page='7-34 (pdf 235)'),
    E('Rear rim size', 'J17 x MT2.50', unit=None, page='7-34 (pdf 235)'),
    E('Wheel rim runout axial', None, limit='2.0', page='7-34 (pdf 235)'),
    E('Wheel rim runout radial', None, limit='2.0', page='7-34 (pdf 235)'),
    E('Wheel axle runout front', None, limit='0.25', page='7-34 (pdf 235)'),
    E('Wheel axle runout rear', None, limit='0.25', page='7-34 (pdf 235)'),
    E('Front hub seal LH', '23 x 35 x 6', doc='PC-K6', page='H-5 ref 4 (pdf 68)'),
    E('Rear hub seal RH', '26 x 47 x 5', doc='PC-K6', page='H-10 ref 4 (pdf 73)'),
    E('Rear sprocket drum bearing', '25 x 52 x 15; dust seal 34 x 52 x 6', doc='PC-K6', page='H-10 refs 20,21 (pdf 73)'),
    E('Rear hub cush rubbers', 6, unit='pcs', doc='PC-K6', page='H-10 ref 18 (pdf 73)'),
    E('Rear sprocket bolts', '8 x 30.5 (6)', doc='PC-K6', page='H-10 ref 13 (pdf 73)'),
    E('Front disc bolts', '8 x 20 (6)', doc='PC-K6', page='H-5 ref 9 (pdf 68)'),
    E('Rear disc bolts', '4 pcs (09106-08155 = same part no. as front 8 x 20 bolt)', doc='PC-K6', page='H-10 ref 6 (pdf 73)', kind='derived'),
    E('Spoke nipple torque', 4.5, unit='N*m', page='7-26 (pdf 227)'),
    E('Axles', 'hollow front and rear axles', unit=None, doc='BR2026', page='p.2', kind='oem-brochure'),
]

S['tyres'] = [
    E('Front tyre', '90/90-21 (M/C) 54S, tube type', unit=None, page='7-34 (pdf 235)'),
    E('Rear tyre', '120/90-17 (M/C) 64S, tube type', unit=None, page='7-34 (pdf 235)'),
    E('OE tyre make (2005-2010 catalogue, 2020 OM)', 'Bridgestone Trail Wing TW41 front / TW42 rear', unit=None, doc='OM2020', page='p.123 (tyre label)'),
    E('Tread depth limit', None, limit='3.0', page='7-34 (pdf 235)'),
    E('Cold pressure solo F/R', '150 / 175', unit='kPa', page='7-35 (pdf 236)'),
    E('Cold pressure dual F/R', '175 / 200', unit='kPa', page='7-35 (pdf 236)'),
]

S['brakes'] = [
    E('Front brake disc thickness', '4.0 +/- 0.2', standard='4.0 +/- 0.2', limit='3.5', page='7-33 (pdf 234)'),
    E('Rear brake disc thickness', '4.5 +/- 0.2', standard='4.5 +/- 0.2', limit='4.0', page='7-33 (pdf 234)'),
    E('Brake disc runout', None, limit='0.30', page='7-33 (pdf 234)'),
    E('Front brake disc outer diameter', 290, doc='BR2026', page='p.2 "290mm stainless floating disc"', kind='oem-brochure'),
    E('Rear brake disc outer diameter', 240, doc='BR2026', page='p.2', kind='oem-brochure'),
    E('Front master cylinder bore', '12.700-12.743', standard='12.700-12.743', page='7-34 (pdf 235)'),
    E('Rear master cylinder bore', '12.700-12.743', standard='12.700-12.743', page='7-34 (pdf 235)'),
    E('Master cylinder piston diameter F & R', '12.657-12.684', standard='12.657-12.684', page='7-34 (pdf 235)'),
    E('Front caliper cylinder bore', '27.000-27.050', standard='27.000-27.050', page='7-34 (pdf 235)', note='front caliper = 2-piston sliding (BR2026 "two-piston")'),
    E('Front caliper piston diameter', '26.90-26.95', standard='26.90-26.95', page='7-34 (pdf 235)'),
    E('Rear caliper cylinder bore', '30.23-30.28', standard='30.23-30.28', page='7-34 (pdf 235)', note='sliding caliper; brochure says two-piston - SM lists one bore value'),
    E('Rear caliper piston diameter', '30.16-30.18', standard='30.16-30.18', page='7-34 (pdf 235)'),
    E('Front caliper mounting bolts', '8 x 41 (2)', doc='PC-K6', page='H-6 ref 15 (pdf 69)'),
    E('Brake fluid', 'DOT 4', unit=None, page='7-35 (pdf 236)'),
]

S['front_suspension'] = [
    E('Type', 'telescopic, coil spring, oil damped, rubber gaiters', unit=None, page='1-8 (pdf 15)'),
    E('Fork stroke', 260, page='7-34 (pdf 235)'),
    E('Fork spring free length', None, limit='548', page='7-34 (pdf 235)'),
    E('Fork oil level (spring removed, fork compressed)', 164, standard='164', page='7-34 (pdf 235)', note='150 mm low seat'),
    E('Fork oil type', 'fork oil #10', unit=None, page='7-35 (pdf 236)'),
    E('Fork oil capacity each leg', 565, unit='ml', page='7-35 (pdf 236)', note='563 ml low seat'),
    E('Fork inner tube diameter', 43, kind='aftermarket-spec', doc='AFT-WRP', page='seal 43x55x10.5 listed for DR650SE 1996-2020', note='derived from fork seal ID'),
    E('Damper rod bolt', '8 mm hex socket; 30 N*m', unit=None, page='5-15 (pdf 128); 7-26'),
]

S['rear_suspension'] = [
    E('Type', 'link type (cushion lever + 2 rods), coil spring, oil damped (gas/oil 1996-2000), preload & compression adjustable, piggyback aluminium body', unit=None, page='1-8 (pdf 15); 11-2; BR2026'),
    E('Rear wheel travel', 260, page='7-35 (pdf 236)'),
    E('Shock spring pre-set length standard', 247.5, standard='247.5', page='5-46 (pdf 159); 7-35'),
    E('Shock spring pre-set length softest', 253.5, page='5-46 (pdf 159)'),
    E('Shock spring pre-set length stiffest (minimum allowed)', 238.5, page='5-46 (pdf 159)'),
    E('Compression damping standard', '8 clicks out from full stiff', unit=None, page='5-46 (pdf 159); OM2008 3-17'),
    E('Swingarm pivot shaft runout', None, limit='0.3', page='7-35 (pdf 236)'),
    E('Cushion lever bearings', 'front 20x27x30 (1), center 21x27x20 (2), rear 17x24x20 (1)', doc='PC-K6', page='H-9 (pdf 72)'),
    E('Cushion lever spacers', 'front 12x20x34, center 15x21x74, rear 10x17x30, rod 14x20x74', doc='PC-K6', page='H-9 (pdf 72)'),
    E('Cushion lever / rod bolts', 'front 12x65, center 14x109, rod 14x112; shock bolts 10x48 (2)', doc='PC-K6', page='H-9 (pdf 72)'),
]

S['tightening_torque_engine'] = []
eng_t = [('Cylinder head cover bolt', 10), ('Camshaft sprocket bolt', 15), ('Cylinder head bolt (10 mm)', 38), ('Cylinder head nut', 25),
         ('Cylinder base nut', 10), ('Cam drive chain tensioner fitting bolt', 13), ('Generator rotor bolt', 160), ('Cam drive chain adjuster mounting bolt', 10),
         ('Spark plug', 11), ('Crankcase bolt', 11), ('T.D.C. plug', 23), ('Oil gallery plug', 23), ('Oil nozzle bolt', 10), ('Generator cover plug', 15),
         ('Starter clutch bolt', 25), ('Primary drive gear nut', 100), ('Clutch spring mounting bolt', 10), ('Clutch sleeve hub nut', 50),
         ('Gearshift arm stopper', 19), ('Engine oil drain plug', 23), ('Engine sprocket bolt', 6), ('Engine mounting bolt 8 mm', 40),
         ('Engine mounting bolt 10 mm', 65), ('Engine mounting bracket bolt (upper and front)', 40), ('Engine mounting bracket bolt (rear)', 23),
         ('Exhaust pipe bolt', 26), ('Muffler mounting bolt', 26), ('Crankshaft bearing ring nut', 80), ('Oil pipe union bolt (cylinder head)', 23),
         ('Oil pipe union bolt (crankcase)', 20), ('Oil cooler hose bolt', 10), ('Cam drive chain adjuster cap bolt', 6)]
for n, v in eng_t: S['tightening_torque_engine'].append(E(n, v, unit='N*m', page='7-25 (pdf 226)'))
S['tightening_torque_chassis'] = []
ch_t = [('Front axle', 65), ('Front axle holder nut', 10), ('Front fork damper rod bolt', 30), ('Front fork lower clamp bolt', 26), ('Front fork upper clamp bolt', 29),
        ('Front fork cap bolt', 23), ('Steering stem head nut', 90), ('Steering stem nut (pre-load, then back off)', 45), ('Handlebar clamp bolt', 23), ('Handlebar holder nut', 25),
        ('Front brake master cylinder mounting bolt', 10), ('Front brake caliper mounting bolt', 26), ('Brake caliper axle bolt F&R (front 23 / 13)', 23),
        ('Brake hose union bolt F&R', 23), ('Brake pad mounting pin F&R', 18), ('Front brake pad mounting pin plug', 2.5), ('Brake air bleeder valve', 8),
        ('Brake disc mounting bolt F&R', 23), ('Swingarm pivot nut', 77), ('Front footrest bolt', 39), ('Chain roller mounting bolt', 40),
        ('Rear brake master cylinder mounting bolt', 10), ('Rear brake rod lock nut', 18), ('Rear shock absorber bolt upper & lower', 55),
        ('Rear cushion lever nut (front)', 80), ('Rear cushion lever nut (center)', 100), ('Rear cushion rod nut', 100),
        ('Rear axle nut (Canada, USA)', 100), ('Rear axle nut (others)', 110), ('Rear sprocket mounting nut', 27), ('Spoke nipple', 4.5),
        ('Side stand bolt', 50), ('Side stand nut', 55)]
for n, v in ch_t:
    pg = '7-26 (pdf 227)' if 'Side stand' not in n else '5-57 (pdf 170)'
    if 'pre-load' in n: pg = '5-25 (pdf 138)'
    S['tightening_torque_chassis'].append(E(n, v, unit='N*m', page=pg))
S['torque_chart_generic'] = []
for d, a, b in [(4, 1.5, 2.3), (5, 3, 4.5), (6, 5.5, 10), (8, 13, 23), (10, 29, 50), (12, 45, 85), (14, 65, 135), (16, 105, 210), (18, 160, 240)]:
    S['torque_chart_generic'].append(E(f'Bolt diameter {d} mm', d, unit='mm', standard=f'conventional/"4": {a} N*m; "7" marked: {b} N*m', page='7-27 (pdf 228)'))

S['capacities'] = [
    E('Fuel tank incl. reserve', 13.0, unit='L', page='1-8 (pdf 15)', note='12.0 L E-33 (and US 2026 per BR2026)'),
    E('Engine oil (change / filter / overhaul)', '2300 / 2400 / 2600', unit='ml', page='1-8 (pdf 15)'),
    E('Front fork oil each leg', 565, unit='ml', page='1-8 (pdf 15)'),
]

S['model_year_changes'] = [
    E('1996 (T)', 'base manual; dry mass 147 kg; gas/oil shock; SACS wording; speedo light 3 W; DID525V9', unit=None, page='sect.1, 7'),
    E('1997-2000 (V/W/X/Y)', 'specs unchanged vs 1996 (supplement 9); overall length 2345 for E-17 added', unit=None, page='9-1..9-11 (pdf 241-252)'),
    E('2001 (K1)', 'SACS dropped from type text; separate main fuse 30 A + 10/10 A; speedometer light 1.7 W; DID525V8 chain; E-28 adopts E-03 carb (32E1); shock "oil damped"; liquid gasket on head cover', unit=None, page='10-1..10-10 (pdf 253-263)'),
    E('2002-2008 (K2-K8)', 'overall height 1195 (low 1155); tyres M/C marked; throttle cable play 2.0-4.0 mm; fuel 91 RON for non-US', unit=None, page='11-2..11-10 (pdf 265-274)'),
    E('2009 (K9)', 'curb mass 166 kg (E-03/28/33), 165 kg (E-24); DID525V9; service data same as K8', unit=None, page='12-1..12-3 (pdf 275-277)'),
    E('2007-2010 parts', 'fuel tank, frame covers, headlamp housing, left lever, rear wheel variants per model (K7 / K8-K9 / L0)', unit=None, doc='PC-K7L0', page='figs 34/34A/34B, 36/36A, 37/37A, 40/40A, 51/51A'),
    E('2017+ US name DR650S', 'same specs in OM2020; chain DID525V11; H4 headlight; Bridgestone TW41/TW42', unit=None, doc='OM2020', page='pp.123-126'),
    E('2024-2027', 'colour/graphics changes only per Suzuki USA brochures and press; BR2026 lists 12.0 L tank and NGK DR8EA plug (unconfirmed by manuals)', unit=None, doc='BR2026', page='p.3-4', kind='oem-brochure'),
]

# automatic: dimension-bearing rows from the K6 parts catalogue (fastener sizes, bearings, seals, O-rings, tooth counts)
pc = json.load(open(os.path.join(BASE, 'parts/partscat-K6-1st-ed-2005.json')))
pat = re.compile(r'\(([^)]*(?:\d+(?:\.\d+)?X\d+(?:\.\d+)?[^)]*|NT:[^)]*|D:[^)]*|ID:[^)]*|T:[^)]*))\)|\b(T:\d+(?:\.\d+)?)')
rows = []
for f in pc['figures']:
    for p in f['parts']:
        txt = p['description'] + ' ' + p['remarks']
        for m in pat.finditer(txt):
            val = m.group(1) or m.group(2)
            rows.append(E(f"{f['code']} {f['title']} ref {p['ref']} {p['part_no']} {p['description']}", val, unit='mm (ID x OD x T / dia x length) or teeth',
                          standard=None, doc='PC-K6', page=f"{f['code']} (pdf {f['pdf_page']})", kind='oem-manual', note=f"qty {p['qty']}"))
S['parts_catalogue_dimensions'] = rows

out = {"bike": "Suzuki DR650SE / DR650S (SP46A frame), 1996-present",
       "generated_by": "_scripts/build_service_data.py",
       "conventions": "All values in mm unless unit says otherwise. 'standard' = Suzuki STANDARD column, 'service_limit' = LIMIT column. Page refs: manual page + pdf page of source file. kind: oem-manual | oem-brochure | aftermarket-spec | owner-measured | derived | estimated. OCR'd tables were cross-checked against the born-digital K1/K2 supplement text and page images.",
       "sources": sources, "sections": S}
json.dump(out, open(os.path.join(BASE, 'service-data.json'), 'w'), indent=1, ensure_ascii=False)
print({k: len(v) for k, v in S.items()})
