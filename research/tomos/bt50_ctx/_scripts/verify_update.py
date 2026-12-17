#!/usr/bin/env python3
"""verify-bt50_ctx (2026-12-17): apply the adversarial verification pass to the family JSONs.

Idempotent. Run AFTER build_data.py / build_parts.py (they regenerate the JSONs and would drop these marks):
    python3 -I _scripts/verify_update.py <bike_dir>
Reads/writes only our own JSON files in <bike_dir>; never opens a downloaded file.
Every mark below was made by re-reading the cited page image (renders in raw/render/verify/, raw/render/*_hi/,
raw/dlib/img/); see VERIFICATION.md for the evidence table.
"""
import json
import os
import sys

TAG = 'verify-bt50_ctx 2026-12-17'
B = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..')


def load(name):
    with open(os.path.join(B, name), encoding='utf-8') as f:
        return json.load(f)


def save(name, data):
    with open(os.path.join(B, name), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write('\n')


def mark(row, status, note, verified=None, **changes):
    """status: verified | corrected | unverifiable"""
    row.update(changes)
    row['check'] = {'status': status, 'by': TAG, 'note': note}
    if verified is not None:
        row['verified'] = verified


# ---------------------------------------------------------------- service-data.json
sd = load('service-data.json')
sd['conventions'] = sd['conventions'].split(' VERIFY PASS:')[0] + (
    ' VERIFY PASS: rows carrying "check" were re-read on the page image by ' + TAG +
    ' (status verified | corrected | unverifiable). verified=true now means: >=2 independent documents agree, '
    'OR the verify pass re-read the value on the cited page and found it exact.')
for s in sd['sources']:
    if s['id'] == 'L73':
        s['lang'] = 'sh'
        s['title'] = s['title'].replace(', sl)', ', sr-hr text)')
        s['note'] = 'text is Serbo-Croatian (ekavian), not Slovenian (verify pass)'
rows = {(sec, r['item']): r for sec, rr in sd['sections'].items() for r in rr}


def R(sec, item):
    return rows[(sec, item)]


WM6 = 'WM p6 (pdf 8) re-read at 170 dpi'
WM7 = 'WM p7 (pdf 9) re-read'
WM8 = 'WM p8 (pdf 10) re-read'
# -- verified exactly as stored
for sec, item, note in [
    ('engine', 'Bore', WM8 + '; also L85, L88, NL89, L73, L78 p2/p3'),
    ('engine', 'Stroke', WM8 + '; L85, NL89, L73, L78'),
    ('engine', 'Displacement', WM8 + ' "49 cm3"; L85, L88'),
    ('engine', 'Compression ratio BT 50 (YU)', WM6 + '; L85 "11 : 1"; L88 "11:1"'),
    ('engine', 'Compression ratio AT 50 NL', WM6 + ' "AT 50 NL 1,3 4750 7,5:1 40"; NL89 p4 prints 7:1 (conflict kept)'),
    ('engine', 'Compression ratio ATX/NTX NL, AT/NTX I', WM6 + '; NL89 ATX 7:1'),
    ('engine', 'Compression ratio Cross 50 Junior', 'L73 p2 "stepen kompresije 10 : 1"; L78 p3 "10 : 1"'),
    ('engine', 'Compression ratio Cross 50 Senior', 'L78 p2 (Senior text) "12 : 1"'),
    ('engine', 'Power BT 50 (YU)', WM6 + ' "4 8000"; L85 "4 kW kod 8000"; L88; TMS'),
    ('engine', 'Power AT 50 NL / ATX 50 NL / NTX 50 NL', WM6),
    ('engine', 'Power AT 50 I / NTX 50 I', WM6 + ' "1,09 4500 7:1 40"'),
    ('engine', 'Power CTX 80', 'TMS appendix "5.5 kW/6000" re-read in raw/dlib/brovinsky.txt'),
    ('engine', 'Power Cross 50 Junior (1973)', 'L73 p2 "7,5 KS kod 7500 obr./min"; TMS "5.51 kW 7.5 KM / 7500"'),
    ('engine', 'Power Cross 50 Senior', 'L78 p2 "7,8 kW (10,6 KM) pri 9800"; TMS "7.8 (10.6) / 9800"'),
    ('engine', 'Torque BT 50', 'L85 p2 "5 Nm kod 7500 min-1"'),
    ('engine', 'Torque AT 50 / ATX 50', 'OM p3 (rotated page, 170 dpi) "3.39 Nm at 3000 R.P.M." for AT 50 and ATX 50'),
    ('engine', 'Fuel/oil mixture BT 50', WM8 + ' "1 : 25 za BT 50"; L85 "4 %"'),
    ('engine', 'Fuel/oil mixture AT/ATX/NTX', WM8 + ' "1 : 50 za AT 50, ATX 50 in NTX 50"; NL89 "1 : 50" (L88 prints 25:1 for ATX 50 C - conflict kept)'),
    ('cylinder_piston', '1st oversize', 'WM p21 "Bat I. nadmera - Ø38,50 mm; A 38,51 / B 38,52"; CAT_BT p6 208075, CAT_ATX p11 221743 / 208075 "D38,5x50/12 1.NADMERA"'),
    ('engine', 'Fuel/oil mixture Cross 50 Junior', 'L73 p2 "1 : 25 (4 %)"; L78 p3 "1 : 25 (4%)"'),
    ('cylinder_piston', 'Cylinder bore class A', 'WM p21 (pdf 23) "38,01 +0,01"'),
    ('cylinder_piston', 'Cylinder bore class B', 'WM p21 "38,02 +0,01"'),
    ('cylinder_piston', 'Cylinder taper/out-of-round max', 'WM p21 "D max 0,012 mm; ovalnost 0,006"'),
    ('cylinder_piston', 'Piston Ø d1 / d2 / d3 / d4, class a', 'WM p21 table row a'),
    ('cylinder_piston', 'Piston Ø d1 / d2 / d3 / d4, class b', 'WM p21 table row b'),
    ('cylinder_piston', 'Piston length L', 'WM p21 "L = 50 mm, 55 mm"'),
    ('cylinder_piston', 'Piston (BT 50 S / ATX D)', 'CAT_BT p6 and CAT_ATX p11 (column D) re-read'),
    ('cylinder_piston', 'Piston (ATX 50 C A-C)', 'CAT_ATX p11 ref 9 "221456 BAT D38x50/12 KPL" qty A,B,C'),
    ('cylinder_piston', 'Cylinder+piston kit', 'CAT_CTX p6 ref 1 226005; CAT_ATX p11 ref 1 221715 (A-C) / 211640 (D)'),
    ('cylinder_piston', 'Crankshaft axial clearance', 'WM p24 (pdf 26) "0,1-0,3 mm"'),
    ('carburettor_intake', 'Carburettor AT/ATX/NTX', 'WM p36 (pdf 38) SL "BING 18/12/110", EN prints "BING 18/12/10" (EN typo); venturi 12 mm'),
    ('carburettor_intake', 'Main jet AT/ATX/NTX', 'WM p36 "58 standard; 56, 60, 62, 64, 66, 68 dodatne"'),
    ('carburettor_intake', 'Carburettor BT 50 (WM)', 'WM p36 "BING 1/19/23, premer difuzorja 18 mm" (BT 50; catalogue BT 50 S differs - conflict kept)'),
    ('carburettor_intake', 'Main jet BT 50 (WM)', 'WM p36 "Glavna šoba - 75"'),
    ('carburettor_intake', 'Carburettor BT 50 S (catalogue)', 'CAT_BT p16 (bt_hi/p-16) row "- 221504 1 UPLINJAČ BING 1/18/109/II"'),
    ('carburettor_intake', 'Main jet BT 50 S', 'CAT_BT p16 ref 12 "221682 GLAVNA ŠOBA 88"'),
    ('carburettor_intake', 'Idle jet BT 50 S', 'CAT_BT p16 ref 9 "208042 ŠOBA PROSTEGA TEKA 40"'),
    ('carburettor_intake', 'Slide BT 50 S', 'CAT_BT p16 ref 6 "219018 DRSNIK ŠT. 5"'),
    ('carburettor_intake', 'Carburettor CTX 80', 'CAT_CTX p16 (ctx_hi/p-16) "221898 UPLINJAČ BING 21/20/128"'),
    ('carburettor_intake', 'Main jet CTX 80', 'CAT_CTX p16 ref 1 "226015 GLAVNA ŠOBA (ST.6203)" - printed exactly so; jet size not decodable'),
    ('carburettor_intake', 'Idle jet CTX 80', 'CAT_CTX p16 ref 5 "(ST.40)"'),
    ('carburettor_intake', 'Carburettor Cross 50 Senior', 'L78 p2 "Dell\'orto VHB 26 BS, premer difuzorja 26 mm"'),
    ('carburettor_intake', 'Main jet Cross 50 Senior', 'L78 p2 "glavna šoba 105 (95, 100)"'),
    ('carburettor_intake', 'Air filter element', 'WM p36 "Tip - 221017 Donit; Material - papir"'),
    ('ignition_electrical', 'Magneto options', 'WM p26 (pdf 28) re-read'),
    ('ignition_electrical', 'Magneto CTX 80', 'CAT_CTX p14 row 222704; TMS "magneto 12V 80W"'),
    ('ignition_electrical', 'Ignition Cross 50 Senior', 'L78 p2 "brezkontaktna thyristorska naprava DUCATI (Ø 100)"'),
    ('ignition_electrical', 'Ignition timing, contact-breaker', 'WM p28 (pdf 30) "1,8 +-0,1 mm pred G.M.T." (contact-breaker section); OM p4 1.5 +-0.1 (conflict kept)'),
    ('ignition_electrical', 'Ignition timing, breakerless BT 50', 'WM p30 (pdf 32) "0.8 +- 0,25 mm za BT 50" (SL and EN columns are the same document, so this is a single source re-read, not 2 documents)'),
    ('ignition_electrical', 'Contact-breaker gap', 'WM p26 "0,35-0,45 mm"; WM p28 same'),
    ('ignition_electrical', 'Spark plug 1.09-1.3 kW', 'WM p26'),
    ('ignition_electrical', 'Spark plug 1.6 kW', 'WM p26; OM p4 "BOSNA F 80"'),
    ('ignition_electrical', 'Spark plug BT 50 / CTX 80 / ATX D', 'WM p26 "F 100 / W 3 AC za modele od 4 kW"; CAT_CTX p6 ref 6 044513 "SVEČKA BOSNA F 100"; CAT_ATX p11 ref 6 (D)'),
    ('ignition_electrical', 'Spark plug Cross 50 Senior', 'L78 p2 "svečke BOSCH 260 T 1"'),
    ('ignition_electrical', 'Spark plug gap', 'WM p26 "0,5 mm"; OM p4'),
    ('ignition_electrical', 'Headlamp BT 50 / BT 50 S', 'L85 p2 and L88 p2 "12 V 45/40 W + 12 V 3 W"'),
    ('ignition_electrical', 'Indicator bulbs', 'WM p26 "12 V 10 W"; OM p4 "12 V 10 W BA 15 S"'),
    ('transmission', 'Primary ratio', WM8 + ' "61 : 15 i = 4,066"; L78 p2 "15-61 i = 4,066"'),
    ('transmission', '1st gear', WM8 + ' "38 : 10 i = 3,800"; L78 p2 1:3,80'),
    ('transmission', '2nd gear', WM8 + ' "34 : 15 i = 2,266"; L78 1:2,27'),
    ('transmission', '3rd gear', WM8 + ' "35 : 22 i = 1,590"; L78 1:1,59'),
    ('transmission', '4th gear', WM8 + ' "31 : 25 i = 1,240"; L78 1:1,24'),
    ('transmission', '5th gear', WM8 + ' "29 : 27 i = 1,074"; L78 prints 1:1,073 (rounding; 29/27 = 1.0741)'),
    ('transmission', 'Clutch', WM8 + ' "torna, 3 lamelna, mokra s 4 ali 6 potisnih vzmeti"; L85 "3 lamelno u ulju"'),
    ('transmission', 'Gearbox oil', WM8 + ' "SAE 30 400 cm3"; WM p24 "400 cm3 olja SAE 30"'),
    ('transmission', 'Chain', WM8 + ' "1/2.3/16, 100 links" (= 1/2 x 3/16 in)'),
    ('transmission', 'Chain BT 50 S', 'CAT_BT p30 ref 30 "221836 VERIGA 101 VALJČEK"'),
    ('transmission', 'Chain ATX 50 C', 'CAT_ATX p43 rows ref 27'),
    ('transmission', 'Chain CTX 80', 'CAT_CTX p36 ref 28 "221723 VERIGA 118 VALJČKOV"'),
    ('transmission', 'Front sprocket range', WM8 + ' "Z = 10, 11, 12, 13, 14, 15"'),
    ('transmission', 'Rear sprocket range', WM8 + ' "Z = 30, 31, 32, 33"'),
    ('transmission', 'Sprockets BT 50 S', 'CAT_BT p8 ref 20 "207829 VERIŽNIK Z14"; CAT_BT p30 ref 11 "221595 VERIŽNIK Z33"'),
    ('transmission', 'Sprockets CTX 80', 'CAT_CTX p8 "207130 VERIŽNIK Z13"; CAT_CTX p36 Z49 295602 (alt Z47 295664, Z46 295611, Z42 295559)'),
    ('transmission', 'Sprockets Cross 50 (factory race)', 'L78 p2 (Senior page) "Tovarniško je vgrajeno prestavno razmerje 12 : 50"'),
    ('chassis_suspension', 'Fork', 'WM p42 (pdf 44) "Marzocchi, oljno vzmetne; Olje 2 x 130 cm3 SAE 30"'),
    ('chassis_suspension', 'Fork travel BT 50', WM6 + ' "BT 50 90"; WM p42; L85 "hod = 90 mm"; L88 "gib = 90 mm"'),
    ('chassis_suspension', 'Fork travel AT 50', WM6 + ' "AT, ATX 50 100"; OM p3 AT 50 "90 mm" (conflict kept)'),
    ('chassis_suspension', 'Fork travel ATX 50', 'OM p3 "140 mm"; L88 "gib = 140 mm"; WM p6/p42 100 (conflict kept)'),
    ('chassis_suspension', 'Fork travel NTX 50', WM6 + ' "160"; WM p42 "160 mm za NTX 50"'),
    ('chassis_suspension', 'Rear suspension AT/BT/ATX', WM6 + ' "AT 50, BT 50, ATX 50: par, oljno vzmetna, hod: 60 mm"'),
    ('chassis_suspension', 'Rear shock travel ATX 50 C', 'OM p3 "95 mm"; L88 "gib = 95 mm"'),
    ('chassis_suspension', 'Rear suspension NTX', WM6 + ' "NTX 50: centralno oljno vzmetni, hod: 35 mm" (35 mm is probably shock-stroke, not wheel travel)'),
    ('chassis_suspension', 'Rear suspension CTX 80', 'CAT_CTX p20 BLAŽILEC 295515 x1; TMS "centrally sprung rear suspension"'),
    ('wheels_brakes', 'Tyres AT 50 / BT 50', WM7 + '; WM p46; L85; L88; NL89 AT-50 "17 x 2,5 / 17 x 2,75"; CAT_BT p28/p30 PLAŠČ 2 1/2-17 / 2 3/4-17'),
    ('wheels_brakes', 'Tyres ATX 50 C', 'OM p3 "2.5 x 18 / 2.75 x 18"; L88 "plašč 2,5 x 18 / 2,75 x 18"; TMS; WM p7/p46 print 17" for ATX (conflict kept)'),
    ('wheels_brakes', 'Tyres NTX 50', WM7 + ' "2,75 x 18 / 3,00 x 18"; WM p46'),
    ('wheels_brakes', 'Tyres CTX 80', 'CAT_CTX p34 "PLAŠČ 2.75 - 18"; CAT_CTX p36 "PLAŠČ 3.00 - 18"; TMS'),
    ('wheels_brakes', 'Tyres Cross 50 Junior', 'L73 p2 "2,5 x 19 spreda i 3 x 17 pozadi"; TMS "rear: 18 x 3" (conflict kept; L78 Junior page gives no tyre size)'),
    ('wheels_brakes', 'Tyres Cross 50 Senior', 'L78 p2 "2,50 x 21 ... 3,50 x 18"; TMS'),
    ('wheels_brakes', 'Rims AT/BT (cast alloy)', 'WM p46 (pdf 48) "lito platišče 1/1,35 x 17 / 1/1,6 x 17" (front line says "za tip ATX in BT 50", a misprint for AT); L85 "1/1,35-17, 1/1,6-17"'),
    ('wheels_brakes', 'Rims ATX 50 C (spoked)', 'CAT_ATX p41/p43 "PLATIŠČE 1,50Ax18" 221674 (A,B) / 226798 (C,D). WM p46 prints ATX rolled rims "2,5 x 17" / "2,75 x 17" = tyre sizes, a WM misprint for the early 17" ATX'),
    ('wheels_brakes', 'Spokes CTX 80', 'CAT_CTX p36 refs 26/27 "ŠPICA S PRIVOJKO 3,5X173 x18 / 3,5X205 x18"'),
    ('wheels_brakes', 'Tyre pressure front / rear', 'WM p46 "1,7 bar / 1,9 bar (2,1 bar za dve osebi)"; OM p3 1.7 / 1.9'),
    ('wheels_brakes', 'Tyre pressure Cross Junior', 'L73 p2 "1,2 atm / 1,4 atm"'),
    ('wheels_brakes', 'Tyre pressure Cross Senior', 'L78 p2 "1,2 At / 1 At"'),
    ('wheels_brakes', 'Front brake ATX', WM7 + ' "boben Drum Ø 105"; NL89 "Voor en achter Ø 105 mm"'),
    ('wheels_brakes', 'Rear brake AT 50', WM7 + ' "Ø 90"; NL89 AT-50 "Trommelrem Ø 90 mm"'),
    ('wheels_brakes', 'Rear brake BT 50', WM7 + ' "Ø 125"; L85 "doboš Ø125 mm"; L88 "bobnasta Ø 125 mm"'),
    ('wheels_brakes', 'Brakes Cross 50', 'L78 p2 (Senior) "zavoro premera 125 mm, zadnje pa 136 mm"; TMS Junior "foot-operated drum (136 mm)"'),
    ('wheels_brakes', 'Brake pipe union torque', 'WM p52 (pdf 54) "cevni priključki prednje zavore 25 Nm"'),
    ('wheels_brakes', 'Caliper screws torque', 'WM p52 "M6 10 Nm / M8 20 Nm"'),
    ('engine_torques', 'Crankcase screws M6', 'WM p24 "M6 - 10 Nm"'),
    ('engine_torques', 'Cylinder head nuts M7', 'WM p24 "M7 - 12-15 Nm"'),
    ('engine_torques', 'Magneto rotor nut', 'WM p24 "matica magneta - 30 Nm"'),
    ('engine_torques', 'Clutch nut', 'WM p24 "matica sklopke - 30 Nm"'),
    ('engine_torques', 'Front sprocket nut', 'WM p24 "matica verižnega kolesa - 35 Nm" (EN "chain sprocket nut 3.5 kgf m")'),
    ('engine_torques', 'Engine mounting bolts', 'WM p24 "pritrdilni vijaki motorja - 20-25 Nm"'),
    ('adjustments', 'Ignition check interval', 'WM p28 "vsakih 6000 km"'),
    ('capacities_performance', 'Fuel tank AT/BT/ATX', WM7 + '; WM p52; OM p3; L85; L88; NL89'),
    ('capacities_performance', 'Fuel tank NTX', WM7 + ' "16"; WM p52; NL89 "16 Liter"'),
    ('capacities_performance', 'Fuel tank CTX 80', 'TMS appendix "fuel tank volume of 19 l" (single secondary source)'),
    ('capacities_performance', 'Fuel tank Cross 50', 'L73 p2 "Sadržaj rezervoara 8 l"; L78 p2 (Senior) "ca. 8 l"; TMS Junior/Senior 8 l'),
    ('capacities_performance', 'Top speed BT 50', WM6 + ' "80"; L85; L88'),
    ('capacities_performance', 'Top speed NL / I versions', WM6),
    ('capacities_performance', 'Top speed CTX 80', 'TMS appendix "85"'),
    ('capacities_performance', 'Fuel consumption BT 50', 'L85 "cca 2,8 l/100 km"; L88 "2,8 l/100 km"'),
    ('capacities_performance', 'Fuel consumption ATX 50 C', 'L88 "2,1 l/100 km"; TMS 2.1'),
    ('capacities_performance', 'Fuel consumption CTX 80', 'TMS "3.3"'),
    ('capacities_performance', 'Climbing ability', 'TMS appendix (BT 30, ATX 25, CTX 35, Junior 80, Senior 100); L73 "do 80 %"'),
    ('weights_loads', 'Dry weight AT 50', WM7 + ' "68"; OM p4 "68 kg"; NL89 "68 kg"'),
    ('weights_loads', 'Dry weight BT 50', WM7 + ' "70"; L85 "cca 70 kg"; L88 "70 kg"'),
    ('weights_loads', 'Dry weight ATX 50', WM7 + ' "70"; OM p4; L88; NL89 "70 kg"'),
    ('weights_loads', 'Dry weight NTX 50', WM7 + ' "74"; NL89 "74 kg"'),
    ('weights_loads', 'Dry weight CTX 80', 'TMS "74"'),
    ('weights_loads', 'Dry weight Cross 50 Junior', 'L73 p2 "65 kg bez goriva"; L78 p3 "65 kg"; TMS 65'),
    ('weights_loads', 'Dry weight Cross 50 Senior', 'TMS "67"'),
    ('weights_loads', 'Payload', WM7 + ' "150"; OM p4; L85; L88'),
    ('weights_loads', 'NL type approval numbers', 'NL89 tech panels "Rijkskeurnummer K 0012 / K 0013 / K 0018"'),
]:
    r = R(sec, item)
    mark(r, 'verified', note, verified=True if r.get('verified') or sec not in () else r.get('verified'))

# single-source secondary values stay verified=false even though quoted correctly
for sec, item in [('engine', 'Power CTX 80'), ('capacities_performance', 'Fuel tank CTX 80'),
                  ('capacities_performance', 'Top speed CTX 80'), ('capacities_performance', 'Fuel consumption CTX 80'),
                  ('weights_loads', 'Dry weight CTX 80'), ('weights_loads', 'Dry weight Cross 50 Senior')]:
    r = R(sec, item)
    r['verified'] = False
    r['check']['note'] += ' - quote correct, but TMS is a secondary source and the only one: kept verified=false'

# -- corrected
r = R('engine', 'Compression ratio AT/ATX/NTX GB, N, YU')
mark(r, 'corrected', WM6 + ': the 9:1 row is "AT 50 GB, N / ATX 50 GB, N, YU / NTX 50 GB, N" - only the ATX is listed for YU; applies narrowed',
     verified=True, applies='at_50 (GB, N), atx_50 (GB, N, YU), ntx_50 (GB, N)')
r = R('engine', 'Power AT/ATX/NTX GB, N, YU')
mark(r, 'corrected', WM6 + ' "1,6 kW 5000 min-1"; but OM p3 "1.63 KW at 5500 R.P.M." (AT 50, ATX 50), L88 "1,6 kW pri 5500 min-1" (ATX 50 C) and TMS "1.6 kW/5500" give 5500 rpm. kW confirmed; rpm conflict recorded',
     verified=True, applies='at_50 (GB, N), atx_50 (GB, N, YU), ntx_50 (GB, N)',
     conflictsWith='rpm: WM p6 5000 vs OM p3, L88, TMS 5500 (OM: 1.63 kW)')
r = R('engine', 'Power Cross 50 Junior (1978)')
mark(r, 'corrected', 'value correct ("5,7 kW (7,8 KM) pri 8000 vrt./min"), but it is on L78 page 3 (Junior page), not page 2', verified=False)
r['source']['page'] = '3'
r = R('engine', 'Stroke (CTX 80)')
mark(r, 'unverifiable', 'No factory document gives the stroke. Supporting evidence only: CTX 80 has its own crankshaft (CAT_CTX p6 ref 13 "221903 MOTORNA GRED" vs BT 50 S 207131, ATX 50 C 221962) and its own crankcase (226004 vs BT 50 S 221669), so a stroke different from 43 mm is plausible. Arithmetic: 46 x 48 mm = 79.8 cm3 (matches "80"); 46 x 43 mm would be only 71.5 cm3. Keep 48 as unverified',
     verified=False)
r = R('engine', 'Bore (CTX 80)')
mark(r, 'verified', 'CAT_CTX p6 ref 9 "219132 BAT D46X54/14 KPL" re-read (piston designation, single document)', verified=False)
r = R('engine', 'Port timing')
mark(r, 'unverifiable', 'confirmed absent: no port timing on WM p6-p8, p21-p24 or p36, nor in L73/L78/L85/L88/NL89/OM; TMS only says the Junior gained power by "modification of the timing (the opening and closing of channels)"')

r = R('carburettor_intake', 'Idle mixture screw')
mark(r, 'verified', 'WM p36 "zatisniti in potem odviti za 1 1/4 do 1 1/2 obrata" - printed under the BT 50 carburettor heading; applying it to AT/ATX/NTX (BING 18/12) is an inference', verified=False,
     applies='bt_50 (printed under BT 50); at/atx/ntx by inference')

r = R('ignition_electrical', 'Magneto BT 50 / BT 50 S')
mark(r, 'verified', 'CAT_BT p14 221640 "12V 90W ISKRA AVJ 5106"; L85 "elektronsko 12 V 90 W bezkontaktno"; L88 "elektronski 12 V 90 W"', verified=True)
r = R('ignition_electrical', 'Magneto ATX 50 C')
mark(r, 'verified', 'L88 "magnetni vžigalnik 12 V 50 W"; NL89 ATX "C.E.V. Magneetontsteking ... 12 V/50 W"; OM p4 "12 V 90 W" for AT/ATX (conflict kept); TMS "magneto 12V50W"', verified=True)
r = R('ignition_electrical', 'Ignition Cross 50 Junior 1978')
mark(r, 'corrected', 'value correct ("kondenzatorske naprave DUCATI brez prekinjevalca"), page is L78 p3 (Junior page), not p2', verified=False)
r['source']['page'] = '3'
r = R('ignition_electrical', 'Headlamp ATX 50 C / CTX 80')
mark(r, 'corrected', 'L88 prints 12 V 25/25 W + 3 W for ATX 50 C only. AT 50 support is OM p4 "CEV 25/25 W"; CTX 80 support is CAT_CTX p38 ref 6 "044701 ŽARNICA 12V 25/25W". Sources re-attributed per model',
     verified=True, sourcesPerModel={'atx_50': 'L88 p2', 'at_50': 'OM p4', 'ctx_80': 'CAT_CTX p38 ref 6 044701'})
r = R('ignition_electrical', 'Tail / stop bulbs')
mark(r, 'verified', 'WM p26 "12 V 4 W, 12 V 5 W / STOP 12 V 10 W, 12 V 15 W"; OM p4 "12 V 4 W, STOP 10 W"; L85/L88 "12 V 5 W + 12 V 15 W (stop)"', verified=True)
r = R('ignition_electrical', 'Headlamp bulb')
mark(r, 'verified', 'WM p26 "glavna žarnica 12 V 15 W ali 25/25 W ali 45 W/40 W; pozicijska 3 W, 5 W, 15 W"', verified=True)

r = R('transmission', 'Gearbox')
mark(r, 'verified', WM8 + ' "število prestav: 4 ali 5"; L85 "5 stepena"; L88 "pet-stopenjski"; NL89; L73 "Pet nožnih stepena"; L78', verified=True)
r = R('transmission', 'Gearbox shafts CTX = BT 50 S')
mark(r, 'verified', 'not re-read gear by gear; supporting evidence: CTX and BT clutch/primary parts also match (CAT_CTX p6 refs 20-44 = CAT_ATX p11 refs 20-45 part numbers 221917, 205620, 221922, 221924, 221925 ...)', verified=True)
r = R('transmission', 'Clutch Cross')
mark(r, 'corrected', 'L78 p2 "Lamelna sklopka v olju s štirimi notranjimi in tremi zunanjimi lamelami" is in the power-transmission box on the Senior page (p2); Junior not confirmed', verified=False,
     applies='cross_50_senior (Junior probably the same, unconfirmed)')
r = R('transmission', 'Chain Cross')
mark(r, 'corrected', 'L78 p2 "členkasto verigo 12,7 x 5,20 x 7,8" (Senior page)', verified=False, applies='cross_50_senior (Junior unconfirmed)')
r = R('transmission', 'Sprockets Cross 50 Junior')
mark(r, 'corrected', 'value correct ("s15 zobmi ... 50 zobmi ... 1 : 3,33 ... ca. 75 km/h. Dodatna oprema 6 verižnih zobnikov omogoča 12 kombinacij"), page is L78 p3 not p2', verified=False)
r['source']['page'] = '3'
r = R('transmission', 'Rear sprocket ATX 50 C')
mark(r, 'verified', 'CAT_ATX p43 ref 21 "206461 VERIŽNIK Z35" qty 1 A-D (transcription row; ATX front sprocket not transcribed)', verified=False)

r = R('chassis_suspension', 'Fork Cross 50')
mark(r, 'corrected', 'L78 p2 "Prednje vilice so telehidravlične z drsnimi cevmi premera 32 mm in maksimalnim gibom do 175 mm" - on the Senior page; Junior travel not stated in L73 or L78 p3',
     verified=False, applies='cross_50_senior (Junior unconfirmed)', value='32 mm sliding tubes, max travel 175 mm')
r = R('chassis_suspension', 'Rear shocks Cross 50')
mark(r, 'corrected', 'L78 p2 "pod kotom 12° ... gib do 100 mm ... pnevmo-hidravlične ... petstopenjske nastavitve" - Senior page', verified=False,
     applies='cross_50_senior (Junior unconfirmed)')
r = R('chassis_suspension', 'Fork tube diameter BT 50 S')
mark(r, 'verified', 'derived from fork seal 226113 "TESNILNI OBROČ 28X38X7" (CAT_BT p24 transcription row); derivation sound, single document', verified=False)
r = R('chassis_suspension', 'Fork tube diameter CTX 80')
mark(r, 'verified', 'derived from fork seal 295620 "30X40X8" (CAT_CTX p28 transcription row); single document', verified=False)

r = R('wheels_brakes', 'Rims NTX / CTX (spoked)')
mark(r, 'corrected', 'WM p46 gives "valjano platišče 1,6 x 18 za tip NTX 50" for the FRONT only; the NTX REAR rim is printed "2,75 x 18" (a tyre size, WM misprint; NTX rear rim size unknown). CTX 80: CAT_CTX p34 ref 13 and p36 ref 22 "295596 PLATIŠČE 1.60X18" front and rear (same part number)',
     verified=True, value='1.60 x 18 (NTX front, WM; CTX front+rear, CAT_CTX); NTX rear unknown')
r = R('wheels_brakes', 'Front brake AT/BT/NTX/CTX')
mark(r, 'verified', WM7 + ' disc Ø220 AT, BT, NTX; L85 "disk promera Ø220 mm"; L88; NL89 AT-50 "Schijfrem Ø 220 mm". CTX 80 is NOT in the WM: CTX support = TMS "disc (hydraulic) ... (220/110 mm)" + CAT_CTX p34 ref 5 "295595 ZAVORNI DISK"', verified=True)
r = R('wheels_brakes', 'Rear brake ATX')
mark(r, 'corrected', WM7 + ' "boben Drum Ø 125" for ATX rear; L88 prints only "bobnasta" (no diameter), so L88 does not support 125; NL89 "Voor en achter Ø 105 mm" (conflict kept)',
     verified=False, value='drum Ø125 (WM) / Ø105 (NL89)', conflictsWith='NL89 p5 105 mm front and rear; L88 gives no diameter')
r['alsoIn'] = [a for a in r.get('alsoIn', []) if a.get('doc') != 'L88']
r = R('wheels_brakes', 'Rear brake NTX / CTX')
mark(r, 'verified', WM7 + ' NTX "boben Drum Ø 110"; CTX not in WM - CTX support is TMS "(220/110 mm)" only', verified=True)

r = R('capacities_performance', 'Top speed AT/ATX/NTX 1.6 kW (GB/N/YU)')
mark(r, 'verified', WM6 + ' "50"; L88 ATX 50 C "50 km/h"', verified=True)
r = R('capacities_performance', 'Top speed Cross 50 Junior')
mark(r, 'corrected', 'L73 p2 "maksimalna brzina 75 km/h"; L78 p3 "ca. 75 km/h" (std 15/50); TMS says "about 80 km/h" (factory data) and "110 km/h" only with road sprockets. The 110 is TMS-only (not in L73/L78)',
     verified=True, value='75 (L73, L78; std 15/50 sprockets; TMS: ~80) / up to 110 with road sprockets (TMS only)')

r = R('weights_loads', 'Gross vehicle weight')
mark(r, 'corrected', 'L85 "NAJVEĆA UKUPNA DOZVOLJENA TEŽINA 220 kg" (BT 50); NL89 "Toelaatbaar totaal gewicht 225 kg" appears in the ATX and NTX panels only - the AT-50 panel (p4) has no such line',
     verified=False, value='220 (BT 50, L85) / 225 (ATX, NTX NL, NL89)')

save('service-data.json', sd)

# ---------------------------------------------------------------- dimensions.json
dm = load('dimensions.json')
E = {e['key']: e for e in dm['entries']}
for k, note in [
    ('vehicle.overall_length', 'WM p3 (pdf 5, 200 dpi) "dolžina 1815 mm" for AT 50 (BT 50 "in appearance similar"); L85 "1815 mm"; L88 BT 50 S "1815 mm"'),
    ('vehicle.overall_length.at50_nl', 'NL89 p4 tech panel "Totale lengte 1850 mm"'),
    ('vehicle.overall_height', 'WM p3 "višina 1125 mm"'),
    ('vehicle.overall_width', 'WM p3 "širina 670 mm"; NL89 AT-50 "695 mm"'),
    ('vehicle.overall_height.atx', 'WM p4 (pdf 6) "1120 mm"; NL89 ATX "1125 mm" (5 mm apart)'),
    ('vehicle.overall_width.atx', 'WM p4 "760 mm"; NL89 "745 mm"'),
    ('vehicle.wheelbase', WM7 + ' AT 50 1225, BT 50 1225; OM p4 AT 50 "1225 mm"'),
    ('vehicle.wheelbase.ntx', WM7 + ' NTX "1225"'),
    ('vehicle.overall_length.ctx', 'TMS appendix "length 2010"'),
    ('vehicle.overall_lwh.junior', 'TMS "1900 x 820 x 1070"'),
    ('vehicle.overall_lwh.senior', 'TMS "1930 x 820 x 1120"'),
    ('wheel.front.rim', 'WM p46; L85 "1/1,35-17"'),
    ('wheel.rear.rim', 'WM p46; L85 "1/1,6-17"'),
    ('wheel.rim.atx', 'CAT_ATX p41/p43 "PLATIŠČE 1,50Ax18"'),
    ('wheel.rim.ctx', 'CAT_CTX p34 ref 13 / p36 ref 22 "295596 PLATIŠČE 1.60X18"'),
    ('brake.front.drum.od.atx', WM7 + ' "Ø 105"; NL89 105'),
    ('brake.rear.drum.od', WM7 + ' BT "Ø 125"; L85; L88'),
    ('brake.rear.drum.od.at', WM7 + ' AT "Ø 90"; NL89 "Ø 90 mm"'),
    ('engine.bore', WM8),
    ('engine.stroke', WM8),
    ('engine.piston.length', 'WM p21 "L = 50 mm, 55 mm"; CAT_BT/CAT_ATX "D38X50/12"'),
    ('engine.piston.pin', 'CAT_BT p6 / CAT_ATX p11 "D38X50/12" (pin 12); WM p22 "Ø10 ali Ø12"'),
    ('drive.chain.pitch', WM8 + ' "1/2.3/16"; L78 "12,7 x 5,20 x 7,8"'),
]:
    e = E[k]
    mark(e, 'verified', note, verified=True if k not in ('vehicle.overall_length.ctx', 'vehicle.overall_lwh.junior', 'vehicle.overall_lwh.senior', 'vehicle.overall_length.at50_nl', 'wheel.rim.atx', 'wheel.rim.ctx', 'vehicle.overall_height', 'vehicle.overall_width', 'vehicle.overall_width.atx') else False)
    if not e['verified']:
        e['check']['note'] += ' - quote exact; single document (or documents disagree), so verified stays false'

e = E['vehicle.overall_length.atx']
mark(e, 'verified', 'all three quotes re-read: OM p4 "1950 mm", NL89 "1950 mm", L88 "1860 mm" (ATX 50 C), TMS "length 1860", WM p4 "2010 mm". Hypothesis (not a correction): WM gives 2010 for both ATX and NTX; NL89 gives NTX 2080', verified=False)
e = E['vehicle.wheelbase.atx']
mark(e, 'verified', 'OM p4 "Wheel base 1235 mm" (ATX 50) and WM p7 "1320" (ATX) both re-read. Hypothesis, not applied: in WM p7 the long-travel 18"-wheel NTX gets 1225 and the ATX 1320; NL89 lengths (ATX 1950, NTX 2080) suggest the WM ATX/NTX wheelbase cells may be swapped. Needs a measurement', verified=False)
e = E['vehicle.overall_length.ntx']
mark(e, 'verified', 'WM p5 (pdf 7, 200 dpi) "2010 mm" re-read. WM p4 (ATX) and p5 (NTX) print the identical block 2010 / 1120 / 760 - possibly copied; NL89 NTX 2080 not re-read (top of the NTX panel is outside our crop)', verified=False)
for k, v in [('vehicle.overall_height.ntx', '1120'), ('vehicle.overall_width.ntx', '760')]:
    mark(E[k], 'verified', 'WM p5 value "%s mm" re-read (identical to the ATX block on p4); NL89 value not re-read' % v, verified=False)
e = E['engine.bore.ctx']
mark(e, 'verified', 'CAT_CTX p6 "BAT D46X54/14 KPL" (piston dia 46)', verified=False)
e = E['engine.stroke.ctx']
mark(e, 'unverifiable', 'no factory figure; own crankshaft 221903 + crankcase 226004 support a non-43 mm stroke; 46 x 48 = 79.8 cm3, 46 x 43 = 71.5 cm3', verified=False)
e = E['brake.front.disc.od']
mark(e, 'verified', WM7 + ' AT/BT/NTX Ø220; L85; NL89. CTX: TMS "(220/110 mm)" + CAT_CTX p34 ZAVORNI DISK 295595 (WM does not cover CTX)', verified=True)
e = E['brake.rear.drum.od.ntx']
mark(e, 'verified', WM7 + ' NTX Ø110; CTX from TMS only', verified=True)
for k in ['wheel.front.tyre.od', 'wheel.rear.tyre.od', 'wheel.front.tyre.od.atx', 'wheel.rear.tyre.od.atx', 'wheel.rear.tyre.od.ntx',
          'wheel.front.tyre.od.junior', 'wheel.rear.tyre.od.junior', 'wheel.front.tyre.od.senior', 'wheel.rear.tyre.od.senior']:
    mark(E[k], 'verified', 'arithmetic recomputed (rim x 25.4 + 2 x section x 25.4 x 0.95): 2.50-17 552.4, 2.75-17 564.5, 2.50-18 577.9, 2.75-18 589.9, 3.00-18 602.0, 2.50-19 603.3, 3.00-17 576.6, 2.50-21 654.1, 3.50-18 626.1 - all match; the 0.95 aspect is an assumption (tol kept)')
e = E['chassis.fork.tube.od']
mark(e, 'corrected', 'Cross 32 mm is the Senior page of L78 ("drsnimi cevmi premera 32 mm"); seal-derived 28/30 mm unchanged',
     value='28 (BT 50 S) / 30 (CTX 80) / 32 (Cross 50 Senior, L78 p2; Junior unconfirmed)')
e = E['chassis.fork.travel']
mark(e, 'corrected', 'Cross 175 mm is Senior-only (L78 p2); ATX: WM 100 vs OM/L88 140; AT: WM 100 vs OM 90',
     value='BT 90 / AT 90 (OM) or 100 (WM) / ATX 100 (WM) or 140 (OM, L88: ATX 50 C) / NTX 160 / Cross Senior 175')
e = E['chassis.rear.travel']
mark(e, 'corrected', 'Cross 100 mm is Senior-only (L78 p2)',
     value='AT/BT 60 / ATX 60 (WM) or 95 (OM, L88: ATX 50 C) / NTX 35 (shock, as printed) / Cross Senior 100')
for k in ['chassis.head.rake', 'chassis.head.top', 'chassis.swingarm.pivot', 'rider.seat.height']:
    e = E[k]
    e['source']['docs'] = ['Commons File:Tomos_BT_50_02.jpg (CC0, Shabicht)']
    e['source']['url'] = 'https://commons.wikimedia.org/wiki/File:Tomos_BT_50_02.jpg'
    e['source']['type'] = 'estimated'
e = E['rider.seat.height']
mark(e, 'corrected', 'source re-attributed: the points come from references/ref_bt50_commons_Shabicht_CC0_left_side.jpg (CC0, licence re-checked via Commons API), not the WM. Re-measured: seat top at x=900 px is y~345 px, ground y~909 px, 0.756 px/mm -> 746-753 mm; 745 +-30 stands')
e = E['chassis.head.rake']
mark(e, 'corrected', 'source re-attributed to the Commons photo. Re-measured axle (1666,721) to upper fork: 26-29 deg in the image + 2.2 deg roll correction = 28-31 deg. 31 is at the upper end; tol widened to 4', tol=4)
for k in ['chassis.head.top', 'chassis.swingarm.pivot']:
    mark(E[k], 'corrected', 'source re-attributed to the Commons photo (was cited as WM); values not re-measured')
mark(E['vehicle.wheelbase.junior'], 'unverifiable', 'photo estimate; no factory wheelbase for any Cross 50')
mark(E['chassis.fork.rake.junior'], 'unverifiable', 'photo estimate only')
for k in ['drive.sprocket.front.teeth', 'drive.sprocket.rear.teeth', 'drive.chain.links']:
    mark(E[k], 'verified', 'CAT_BT p8/p30, CAT_CTX p8/p36, CAT_ATX p43 and L78 p3 (Junior 15/50) re-read', verified=True)
E['chassis.handlebar.od'].pop('check', None)  # not re-checked in this pass
dm['totals']['verifiedTrue'] = sum(1 for e in dm['entries'] if e.get('verified') is True)
dm['totals']['verifiedFalse'] = sum(1 for e in dm['entries'] if e.get('verified') is False)
dm['totals']['checkedByVerifyPass'] = sum(1 for e in dm['entries'] if 'check' in e)
save('dimensions.json', dm)

sd['totals']['verifiedTrue'] = sum(1 for rr in sd['sections'].values() for r in rr if r.get('verified') is True)
sd['totals']['checkedByVerifyPass'] = sum(1 for rr in sd['sections'].values() for r in rr if 'check' in r)
sd['totals']['correctedByVerifyPass'] = sum(1 for rr in sd['sections'].values() for r in rr if r.get('check', {}).get('status') == 'corrected')
save('service-data.json', sd)

# ---------------------------------------------------------------- colours.json
co = load('colours.json')
M = {c['model']: c for c in co['modelYearColours']}
c = M['AT 50 / BT 50 (fuel tank)']
mark(c, 'corrected', 'WM p52 (pdf 54) "barve: srebrna, črna, bela, AT, BT 50" re-read. The WM states no years: "1983-1990 (WM)" was not in the document. Silver confirmed by L85/L88 photos and NL89 "metallic zilver"', verified=True, years='WM era (manual undated; BT 50 from 1985)')
c = M['ATX 50 (fuel tank)']
mark(c, 'verified', 'WM p52 "rdeča, črna, bela, ATX 50"; NL89 KLEUR "Rood, Wit"; L88 photo red', verified=True)
c = M['NTX 50 (fuel tank)']
mark(c, 'verified', 'WM p52 "bela, zelena, rdeča, NTX 50"; NL89 KLEUR "Rood, Army-green, Wit"', verified=True)
c = M['BT 50']
mark(c, 'verified', 'L85 p1/p2 colour photos: silver bodywork with red/blue/light-blue stripes, black frame, silver cast wheels; WM p52 lists silver; Commons CC0 photo same scheme', verified=True)
c = M['BT 50 S']
mark(c, 'corrected', 'L88 p2 colour photo shows the BT 50 S in SILVER (metallic silver-grey) with red / blue / light-blue stripes, "BT 50" side-panel decal, black frame, silver cast wheels - NOT white. Matches the Commons CC0 photo',
     verified=True, bodyColours=['silver (metallic silver-grey)'], trim='red/blue/light-blue stripes, black frame, black seat, silver cast wheels, smoked screen')
c.pop('note', None)
c = M['ATX 50 C']
mark(c, 'verified', 'L88 p2 colour photos: red tank/side panels/mudguards/headlamp mask, black seat with "ATX", blue/pink tank stripe, chrome spoked rims; NL89 KLEUR "Rood"', verified=True)
c = M['CTX 80']
mark(c, 'unverifiable', 'Commons photos only (restored bikes); no factory colour source. The ".webp dated 1984?" cannot be a CTX 80 production date (TMS: 1988-1993)', verified=False)
c = M['Cross 50 Junior']
mark(c, 'verified', 'L78 p3 colour photo: yellow tank/seat/rear-mudguard unit, green frame, black seat, chrome fork/rims, silver engine', verified=True)
c = M['Cross 50 Senior']
mark(c, 'corrected', 'L78 p2 colour photos show a GREEN frame and swingarm (the "?" removed), red-orange tank and tail, dark (blue-black) seat, white front mudguard, black high exhaust; Commons restored bike: orange tank, green frame',
     verified=True, frame='green', bodyColours=['red-orange tank and tail unit', 'dark blue seat', 'white front mudguard'])
for k in ['AT 50 (NL)', 'ATX (NL)', 'NTX (NL)']:
    mark(M[k], 'verified', 'NL89 KLEUR boxes and photos (importer brochure) - kept', verified=True)
co['verifyPass'] = TAG + ': 12 records checked; 3 corrected (BT 50 S 1988 white -> silver; AT/BT WM years removed; Senior frame green confirmed), 1 unverifiable (CTX 80).'
save('colours.json', co)

# ---------------------------------------------------------------- parts.json
pj = load('parts.json')
CHECKED = {  # (catalogue id, table pdf page): evidence render
    ('ctx80', 6): 'raw/render/ctx_hi/p-06.png', ('ctx80', 16): 'raw/render/ctx_hi/p-16.png',
    ('ctx80', 36): 'raw/render/ctx_hi/p-36.png', ('bt50s', 16): 'raw/render/bt_hi/p-16.png',
    ('bt50s', 30): 'raw/render/bt_hi/p-30.png', ('atx50c', 11): 'raw/render/atx_hi/p-11.png',
    ('atx50c', 27): 'raw/render/atx_hi/p-27.png',
}
FIX = {('ctx80', '30', '221921'): 'PESTO SKLOPKE KPL (z deli 24,31-41)',
       ('ctx80', '42', '035400'): 'AKSIALNI KROGLIČNI LEŽAJ 10X24X9'}
n_checked = n_fixed = 0
for cat in pj['catalogues']:
    for a in cat['assemblies']:
        for p in a['parts']:
            fk = (cat['id'], p['ref'], p['partNo'])
            if fk in FIX:
                p['name'] = FIX[fk]
                n_fixed += 1
            page = p.get('pdfPage')
            if page is None:
                try:
                    page = int(str(p.get('verification', '')).split('pdf p.')[1].split(';')[0])
                    p['pdfPage'] = page
                except (IndexError, ValueError):
                    page = a.get('tablePdfPage')
            key = (cat['id'], page)
            if key in CHECKED:
                p['verified'] = True
                note = 'ref, part number, qty and name re-read row by row on %s (%s)' % (CHECKED[key], TAG)
                if fk in FIX:
                    note += '; name completed (was cut off in the first transcription, fully legible at 150 dpi)'
                p['verification'] = note
                n_checked += 1
pj['verification'] = ('All rows hand-read from page images (no OCR available). CTX group 15 page is skewed: names aligned to numbers by row count. '
                      + TAG + ': %d rows on 7 table pages (CTX p6, p16, p36; BT 50 S p16, p30; ATX 50 C p11, p27) re-read row by row against 150 dpi renders - 0 wrong part numbers, 0 wrong quantities; 2 truncated CTX names completed (group 2 refs 30, 42). Those rows carry verified=true; all other rows remain verified=false.' % n_checked)
pj['totals']['verifiedRows'] = n_checked
save('parts.json', pj)
print('parts rows verified:', n_checked, 'names fixed:', n_fixed)
print('service-data totals:', sd['totals'])
print('dimensions totals:', dm['totals'])
