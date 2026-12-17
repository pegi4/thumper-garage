# Build service-data.json, dimensions.json, colours.json for research/tomos/bt50_ctx.
# All values were hand-read from page images (see SOURCES.md). python3 -I build_data.py
import json, os
from collections import OrderedDict as O
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

SOURCES = [
 O(id='WM', title='TOMOS Navodilo za popravilo / Workshop manual AT 50, BT 50, ATX 50, NTX 50 (factory, SL+EN)', lang='sl/en', pages=62,
   url='https://wiki.tomosforum.nl/images/8/83/Workshopmanual_NTX_ATX.pdf', localPath='raw/tomosforum/Workshopmanual_NTX_ATX.pdf',
   nature='oem-manual', note='page numbers below are the manual page numbers printed on the sheet (= pdf page - 2); key pages copied to pages/wm_*'),
 O(id='OM', title='TOMOS AT 50 / ATX 50 Instruction manual (EN)', lang='en', pages=11,
   url='https://wiki.tomosforum.nl/images/d/d4/Instruction_manual_AT50%2CATX.pdf', localPath='raw/tomosforum/Instruction_manual_AT50,ATX.pdf', nature='oem-manual'),
 O(id='L85', title='TOMOS BT 50 leaflet T-01-030-SH (1985, sr-hr)', lang='sh', pages=2,
   url='https://www.dlib.si/details/URN:NBN:SI:IMG-FLKE8JYG', localPath='raw/dlib/bt50_1985_T-01-030-SH.pdf', nature='oem-brochure'),
 O(id='L88', title='TOMOS BT 50 S - ATX 50 C leaflet T-01-044-SL (1988, sl)', lang='sl', pages=2,
   url='https://www.dlib.si/details/URN:NBN:SI:IMG-WXYNCRAW', localPath='raw/dlib/bt50s_atx50c_1988_T-01-044-SL.pdf', nature='oem-brochure'),
 O(id='L73', title='TOMOS Cross 50 Junior launch leaflet (Primorski tisk Koper 1973, sl)', lang='sl', pages=2,
   url='https://www.dlib.si/details/URN:NBN:SI:IMG-MJEO4GJE', localPath='raw/dlib/cross50junior_1973.pdf', nature='oem-brochure'),
 O(id='L78', title='TOMOS Cross 50 Junior / Senior leaflet "Pot 3/1978" (Soča Nova Gorica, sl)', lang='sl', pages=4,
   url='https://www.dlib.si/details/URN:NBN:SI:IMG-DXZFWZHH', localPath='raw/dlib/cross50_junior_senior_1978.pdf', nature='oem-brochure'),
 O(id='NL89', title='Tomos Nederland (Epe) snorfiets/bromfiets brochure 1989 (A3, AT 50, ATX, NTX; nl)', lang='nl', pages=7,
   url='https://www.dlib.si/details/URN:NBN:SI:IMG-ARV7CDV6', localPath='raw/dlib/nl_snorfiets_a3_atx_1989.pdf', nature='oem-brochure (importer)'),
 O(id='TMS', title='Brovinsky B. (2015) Motorcycles from Koper, Technical Museum of Slovenia, ISBN 978-961-6464-45-1 (appendix spec tables)', lang='en',
   url='https://www.dlib.si/details/URN:NBN:SI:DOC-8N2BUC8S', localPath='../raw/dlib/brovinsky.txt', nature='secondary (museum, from factory brochures)'),
 O(id='CAT_CTX', title='TOMOS CTX 80 (221.900) Rezervni deli', lang='sl', pages=38,
   url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20CTX%2080.pdf', localPath='raw/obnovi/katalog_CTX_80.pdf', nature='oem-parts-catalogue'),
 O(id='CAT_BT', title='TOMOS BT 50 S Rezervni deli', lang='sl', pages=32,
   url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20BT%2050%20S.pdf', localPath='raw/obnovi/katalog_BT_50_S.pdf', nature='oem-parts-catalogue'),
 O(id='CAT_ATX', title='TOMOS ATX 50 C Katalog rezervnih delov (models A-D, sl/en/hr)', lang='sl/en/hr', pages=48,
   url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20ATX%2050C.pdf', localPath='raw/obnovi/katalog_ATX_50C.pdf', nature='oem-parts-catalogue'),
]
KIND = {'WM':'oem-manual','OM':'oem-manual','L85':'oem-brochure','L88':'oem-brochure','L73':'oem-brochure','L78':'oem-brochure',
        'NL89':'oem-brochure','TMS':'secondary','CAT_CTX':'oem-parts-catalogue','CAT_BT':'oem-parts-catalogue','CAT_ATX':'oem-parts-catalogue'}

def row(item, value, unit, src, page, quote, applies, verified=False, std=None, limit=None, kind=None, note=None, alt=None):
    if isinstance(src, list):
        # list form: row(item, value, unit, [(doc,page,quote),...], None, applies, verified, ...)
        srcs, applies, verified = src, quote, (applies if isinstance(applies, bool) else verified)
    else:
        srcs = [(src, page, quote)]
    r = O(item=item, value=value, unit=unit, standard=std, service_limit=limit,
          source=O(doc=srcs[0][0], page=str(srcs[0][1]), quote=srcs[0][2]),
          kind=kind or KIND[srcs[0][0]], applies=applies, verified=verified)
    if len(srcs) > 1:
        r['alsoIn'] = [O(doc=d, page=str(p), quote=q) for d, p, q in srcs[1:]]
    r['verification'] = (('agrees across %d sources: %s' % (len(srcs), ', '.join(s[0] for s in srcs))) if verified and len(srcs) > 1
                         else ('read from scan image; single source' if not verified else 'read from scan image'))
    if note: r['note'] = note
    if alt is not None: r['conflictsWith'] = alt
    return r

S = O()
S['engine'] = [
 row('Bore', 38, 'mm', [('WM', 8, '38 x 43 mm'), ('L85', 2, '38 x 43'), ('L88', 2, '38 x 43'), ('NL89', '4-6', 'Boring Ø 38 mm'), ('L73', 2, '38 x 43')],
     None, 'bt_50, at_50, atx_50, ntx_50, cross_50_junior, cross_50_senior', True),
 row('Stroke', 43, 'mm', [('WM', 8, '38 x 43 mm'), ('NL89', '4-6', 'Slag 43 mm'), ('L85', 2, '38 x 43')], None, 'all 50 cc members', True),
 row('Displacement', 49, 'cm3', [('WM', 8, '49 cm3'), ('L85', 2, '49 ccm')], None, 'all 50 cc members', True),
 row('Bore (CTX 80)', 46, 'mm', 'CAT_CTX', 6, 'BAT D46X54/14 KPL 219132 (piston Ø46, length 54, pin Ø14)', 'ctx_80', False,
     kind='derived', note='derived from piston designation; same convention as BT 50 S "BAT D38X50/12" whose bore 38 is confirmed by WM'),
 row('Stroke (CTX 80)', 48, 'mm', 'TMS', 'appendix CTX 80 table', 'bore/stroke cells left blank in TMS table; 48 mm only on sl.wikipedia (see LINEUP.md)',
     'ctx_80', False, kind='estimated', note='UNVERIFIED: no factory document found; 46 x 48 = 79.8 cm3 consistent with "80 cm3"'),
 row('Compression ratio BT 50 (YU)', '11:1', '', [('WM', 6, 'BT 50 YU 4 kW 8000 11:1 80 km/h'), ('L85', 2, 'kompresija 11:1'), ('L88', 2, 'BT 50 S 11:1')], None, 'bt_50', True),
 row('Compression ratio AT/ATX/NTX GB, N, YU', '9:1', '', [('WM', 6, '1.6 kW 5000 9:1 50 km/h'), ('OM', 3, '9:1'), ('L88', 2, 'ATX 50 C 9:1')], None, 'at_50, atx_50, ntx_50 (GB/N/YU)', True),
 row('Compression ratio AT 50 NL', '7.5:1', '', 'WM', 6, 'AT 50 NL 1.3 kW 4750 7.5:1 40 km/h', 'at_50 NL', False,
     alt='NL89 p4 prints 7:1 for AT-50'),
 row('Compression ratio ATX/NTX NL, AT/NTX I', '7:1', '', [('WM', 6, 'ATX 50 NL, NTX 50 NL 1.3 kW 4500 7:1'), ('NL89', '4-6', 'Compressieverh. 7:1')], None, 'atx_50 NL, ntx_50 NL, at_50 I, ntx_50 I', True),
 row('Compression ratio Cross 50 Junior', '10:1', '', [('L73', 2, 'kompresija 10:1'), ('L78', 2, 'kompresijsko razmerje 10:1')], None, 'cross_50_junior', True),
 row('Compression ratio Cross 50 Senior', '12:1', '', 'L78', 2, 'kompresija 12:1', 'cross_50_senior'),
 row('Power BT 50 (YU)', 4.0, 'kW', [('WM', 6, '4 kW / 8000'), ('L85', 2, '4 kW pri 8000 o/min'), ('L88', 2, '4 kW / 8000'), ('TMS', 'appendix', '4 kW/8000')], None, 'bt_50', True, note='rpm 8000'),
 row('Power AT/ATX/NTX GB, N, YU', 1.6, 'kW', [('WM', 6, '1.6 kW 5000'), ('L88', 2, 'ATX 50 C 1,6 kW / 5500'), ('OM', 3, '1.63 kW @ 5500')], None, 'at_50, atx_50, ntx_50', True,
     note='rpm: WM 5000, OM and L88 5500'),
 row('Power AT 50 NL / ATX 50 NL / NTX 50 NL', 1.3, 'kW', 'WM', 6, 'ATX 50 NL, NTX 50 NL 1.3 kW 4500; AT 50 NL 1.3 kW 4750', 'NL versions (40 km/h)'),
 row('Power AT 50 I / NTX 50 I', 1.09, 'kW', 'WM', 6, 'AT 50 I, NTX 50 I 1.09 kW 4500 7:1 40 km/h', 'Italy versions'),
 row('Power CTX 80', 5.5, 'kW', 'TMS', 'appendix CTX 80', '5.5 kW / 6000', 'ctx_80', note='rpm 6000'),
 row('Power Cross 50 Junior (1973)', 7.5, 'KS (hp)', [('L73', 2, '7,5 KS pri 7500 o/min'), ('TMS', 'appendix', '5.51 kW 7.5 KM/7500 (7.8 KM)')], None, 'cross_50_junior 1973', True),
 row('Power Cross 50 Junior (1978)', 5.7, 'kW', 'L78', 2, '5,7 kW (7,8 KM) pri 8000 o/min', 'cross_50_junior 1978'),
 row('Power Cross 50 Senior', 7.8, 'kW', [('L78', 2, '7,8 kW (10,6 KM) pri 9800 o/min'), ('TMS', 'appendix', '7.8 (10.6)/9800')], None, 'cross_50_senior', True),
 row('Torque BT 50', 5, 'Nm', 'L85', 2, '5 Nm pri 7500 o/min', 'bt_50', note='rpm 7500'),
 row('Torque AT 50 / ATX 50', 3.39, 'Nm', 'OM', 3, '3.39 Nm at 3000 rpm', 'at_50, atx_50', note='rpm 3000'),
 row('Fuel/oil mixture BT 50', '1:25', '', [('WM', 8, 'BT 1:25'), ('L88', 2, 'mešanica 4 %')], None, 'bt_50', True),
 row('Fuel/oil mixture AT/ATX/NTX', '1:50', '', [('WM', 8, 'AT, ATX, NTX 1:50'), ('NL89', '4-6', 'Mengverhouding 1:50')], None, 'at_50, atx_50, ntx_50', True,
     alt='L88 prints 25:1 (4 %) for ATX 50 C'),
 row('Fuel/oil mixture Cross 50 Junior', '1:25', '', 'L73', 2, 'super bencin 98-100 oktanov, mešanica 1:25', 'cross_50_junior'),
 row('Port timing', None, 'deg', 'WM', '-', 'not given in any document found', 'all', kind='estimated', note='GAP: no factory port timing; Junior got its extra power "via port timing and a larger main jet" (TMS narrative)'),
]
S['cylinder_piston'] = [
 row('Cylinder bore class A', '38.01 +0.01', 'mm', 'WM', 21, 'A 38,01 +0,01', '50 cc (38 mm) engines'),
 row('Cylinder bore class B', '38.02 +0.01', 'mm', 'WM', 21, 'B 38,02 +0,01', '50 cc (38 mm) engines'),
 row('Cylinder taper/out-of-round max', 0.012, 'mm', 'WM', 21, 'max 0,012; ovalnost 0,006', '50 cc', limit=0.012, note='ovality 0.006'),
 row('Piston Ø d1 / d2 / d3 / d4, class a', '37.95 / 37.91 / 37.86 / 37.84', 'mm', 'WM', 21, 'a 37,95 37,91 37,86 37,84', '50 cc'),
 row('Piston Ø d1 / d2 / d3 / d4, class b', '37.95 / 37.92 / 37.87 / 37.85', 'mm', 'WM', 21, 'b 37,95 37,92 37,87 37,85', '50 cc'),
 row('Piston length L', '50 / 55', 'mm', 'WM', 21, 'L = 50 / 55', '50 cc', note='50 mm piston = "D38X50/12" in CAT_BT/CAT_ATX'),
 row('1st oversize', 38.5, 'mm', [('WM', 21, '1. nadmera Ø38,50; A 38,51 / B 38,52'), ('CAT_BT', 6, 'BAT D38,5X50/12 KPL 1.NADMERA 208075'), ('CAT_ATX', 11, '221743 / 208075')], None, '50 cc', True),
 row('Small-end bush / pin', '10 or 12 (+0.01/+0.02)', 'mm', 'WM', 22, 'Ø10 ali Ø12', '50 cc', note='BT 50 S, ATX: pin 12 (D38X50/12); CTX 80 pin 14'),
 row('Crankshaft run-out', '0.01 (pts 1,4) / 0.02 (pts 2,3)', 'mm', 'WM', 22, '0,01 / 0,02', 'all', limit='0.01/0.02'),
 row('Crankshaft axial clearance', '0.1-0.3', 'mm', 'WM', 24, '0,1 - 0,3', 'all'),
 row('Piston (BT 50 S / ATX D)', '208207 D38X50/12', 'partNo', [('CAT_BT', 6, 'BAT D38X50/12 KPL 208207'), ('CAT_ATX', 11, 'model D 208207')], None, 'bt_50, atx_50 D', True),
 row('Piston (ATX 50 C A-C)', '221456 D38x50/12', 'partNo', 'CAT_ATX', 11, 'BAT D38x50/12 KPL 221456 (A,B,C)', 'atx_50 A-C'),
 row('Cylinder+piston kit', '211640 (BT 50 S, ATX D) / 221715 (ATX A-C) / 226005 (CTX 80)', 'partNo',
     [('CAT_BT', 6, 'VALJ Z BATOM KPL 211640'), ('CAT_ATX', 11, '221715 A-C; 211640 D'), ('CAT_CTX', 6, 'VALJ Z BATOM KPL 226005')], None, 'bt_50, atx_50, ctx_80', True),
]
S['carburettor_intake'] = [
 row('Carburettor AT/ATX/NTX', 'BING 18/12/110', '', 'WM', 36, 'BING 18/12/110, 12 mm', 'at_50, atx_50, ntx_50', note='venturi 12 mm'),
 row('Main jet AT/ATX/NTX', 58, '', 'WM', 36, 'glavna šoba 58 (56, 60, 62, 64, 66, 68)', 'at_50, atx_50, ntx_50', std='58', note='optional 56/60/62/64/66/68'),
 row('Carburettor BT 50 (WM)', 'BING 1/19/23', '', 'WM', 36, 'BT 50: BING 1/19/23, 18 mm, glavna šoba 75', 'bt_50', alt='CAT_BT p16: BING 1/18/109/II'),
 row('Main jet BT 50 (WM)', 75, '', 'WM', 36, 'glavna šoba 75', 'bt_50', alt='CAT_BT p16: GLAVNA ŠOBA 88'),
 row('Carburettor BT 50 S (catalogue)', 'BING 1/18/109/II (221504)', '', 'CAT_BT', 16, 'UPLINJAČ BING 1/18/109/II 221504', 'bt_50 S'),
 row('Main jet BT 50 S', 88, '', 'CAT_BT', 16, 'GLAVNA ŠOBA 88 (221682)', 'bt_50 S'),
 row('Idle jet BT 50 S', 40, '', 'CAT_BT', 16, 'ŠOBA PROSTEGA TEKA 40', 'bt_50 S'),
 row('Slide BT 50 S', 'No. 5 (219018)', '', 'CAT_BT', 16, 'DRSNIK ŠT. 5', 'bt_50 S'),
 row('Carburettor CTX 80', 'BING 21/20/128 (221898)', '', 'CAT_CTX', 16, 'UPLINJAČ BING 21/20/128', 'ctx_80', note='20 mm bore'),
 row('Main jet CTX 80', '(ST.6203) as printed', '', 'CAT_CTX', 16, 'GLAVNA ŠOBA (ST.6203) 226015', 'ctx_80', note='size not legible as a plain jet number'),
 row('Idle jet CTX 80', 40, '', 'CAT_CTX', 16, 'ŠOBA PROSTEGA TEKA (ST.40) 226017', 'ctx_80'),
 row('Carburettor Cross 50 Senior', 'Dell\'Orto VHB 26 BS (26 mm)', '', 'L78', 2, 'uplinjač Dell\'Orto VHB 26 BS', 'cross_50_senior'),
 row('Main jet Cross 50 Senior', 105, '', 'L78', 2, 'glavna šoba 105 (95, 100)', 'cross_50_senior', note='alternatives 95, 100'),
 row('Idle mixture screw', '1 1/4 - 1 1/2 turns out', '', 'WM', 36, '1 1/4 - 1 1/2 obrata', 'at_50, bt_50, atx_50, ntx_50'),
 row('Air filter element', 'Donit paper, 221017', '', 'WM', 36, 'filter 221017 Donit', 'at_50, bt_50, atx_50, ntx_50', note='intake silencer PVC'),
]
S['ignition_electrical'] = [
 row('Magneto options', 'CEV contact 100641 50W/12V; ISKRA contact AVJ 1207 50W/12V; ISKRA breakerless AVJ 5106 90W/12V', '', 'WM', 26, 'as listed', 'at_50, bt_50, atx_50, ntx_50'),
 row('Magneto BT 50 / BT 50 S', 'ISKRA AVJ 5106 12V 90W (221640)', '', [('CAT_BT', 14, 'MAGNETNI VŽIGALNIK 12V 90W ISKRA AVJ 5106'), ('L85', 2, 'elektronski 12V 90W'), ('L88', 2, 'elektronski 12V 90W')], None, 'bt_50', True),
 row('Magneto ATX 50 C', '12V 50W contact', '', [('L88', 2, 'magnetni vžig 12V 50W'), ('NL89', 5, 'C.E.V. Magneetontsteking met spanningsregelaar 12 V/50 W')], None, 'atx_50', True,
     alt='OM p4: 12V 90W for AT/ATX'),
 row('Magneto CTX 80', 'ISKRA AVJ 1217 12V 80W (222704)', '', [('CAT_CTX', 14, 'MAGNETNI VŽIGALNIK 12V 80W ISKRA AVJ 1217'), ('TMS', 'appendix', 'magneto 12V 80W')], None, 'ctx_80', True),
 row('Ignition Cross 50 Junior 1978', 'DUCATI capacitor (breakerless) magneto', '', 'L78', 2, 'kondenzatorski vžig DUCATI brez prekinjala', 'cross_50_junior'),
 row('Ignition Cross 50 Senior', 'DUCATI thyristor', '', 'L78', 2, 'tiristorski vžig DUCATI', 'cross_50_senior'),
 row('Ignition timing, contact-breaker', '1.8 ± 0.1', 'mm BTDC', 'WM', 28, '1,8 ± 0,1 mm pred GMT', 'at_50, atx_50, ntx_50', alt='OM p4: 1.5 ± 0.1 mm BTDC'),
 row('Ignition timing, breakerless BT 50', '0.8 ± 0.25', 'mm BTDC', [('WM', 30, '0,8 ± 0,25 mm'), ('WM', 31, 'fig. 1,8±0,1 / 0,8±0,25')], None, 'bt_50', True),
 row('Contact-breaker gap', '0.35-0.45', 'mm', 'WM', 26, '0,35 - 0,45', 'contact magnetos'),
 row('Spark plug 1.09-1.3 kW', 'BOSNA F75 / BOSCH W5AC T1 / MARELLI CV225', '', 'WM', 26, 'as listed', 'restricted versions'),
 row('Spark plug 1.6 kW', 'BOSNA F80 / BOSCH W4AC', '', [('WM', 26, 'F80 / W4AC'), ('OM', 4, 'BOSNA F80')], None, 'at_50, atx_50, ntx_50 (1.6 kW)', True,
     alt='CAT_ATX p11: F75 for models A-C'),
 row('Spark plug BT 50 / CTX 80 / ATX D', 'BOSNA F100 / BOSCH W3AC', '', [('WM', 26, 'F100 / W3AC for 4 kW'), ('CAT_BT', 6, 'SVEČKA BOSNA F 100'), ('CAT_CTX', 6, 'SVEČKA BOSNA F 100')], None, 'bt_50, ctx_80, atx_50 D', True),
 row('Spark plug Cross 50 Senior', 'BOSCH 260 T1', '', 'L78', 2, 'svečka BOSCH 260 T1', 'cross_50_senior'),
 row('Spark plug gap', 0.5, 'mm', [('WM', 26, '0,5 mm'), ('OM', 4, '0.5 mm')], None, 'all', True),
 row('Headlamp bulb', '15W / 25/25W / 45/40W (square "E")', '', 'WM', 26, 'žarnica 15W, 25/25W ali 45/40W', 'at/bt/atx/ntx by market'),
 row('Headlamp BT 50 / BT 50 S', '12V 45/40W + 3W', '', [('L85', 2, '45/40W + 3W'), ('L88', 2, '45/40 + 3 W'), ('CAT_BT', 32, 'ŽARNICA 12V 45/40W')], None, 'bt_50', True),
 row('Headlamp ATX 50 C / CTX 80', '12V 25/25W', '', [('L88', 2, 'ATX 50 C 25/25 + 3 W'), ('OM', 4, 'CEV 25/25W'), ('CAT_CTX', 38, 'ŽARNICA 12V 25/25W')], None, 'atx_50, ctx_80, at_50', True),
 row('Tail / stop bulbs', '4-5 W / 10-15 W', '', [('WM', 26, 'zadnja 4/5W, stop 10/15W'), ('OM', 4, 'tail 12V 4W / stop 10W')], None, 'all road models', True),
 row('Indicator bulbs', '12V 10W BA15S', '', [('WM', 26, 'smerniki 10W'), ('OM', 4, '12V 10W BA15S'), ('CAT_CTX', 38, '4x ŽARNICA 12V 10W')], None, 'all road models', True),
]
S['transmission'] = [
 row('Gearbox', '5-speed, foot shift', '', [('WM', 8, '4 ali 5 prestav'), ('NL89', '4-6', '5 versnellingen voetschakeling'), ('L85', 2, '5 prestav'), ('L73', 2, '5 prestav nožno')], None, 'all members (WM also lists 4-speed variants)', True),
 row('Primary ratio', '61:15 = 4.066', '', [('WM', 8, '61:15 = 4,066'), ('L78', 2, '15-61 i = 4,066')], None, 'all 50 cc', True),
 row('1st gear', '38:10 = 3.800', '', [('WM', 8, '38:10 = 3,800'), ('L78', 2, '10-38 = 3,80')], None, '5-speed', True),
 row('2nd gear', '34:15 = 2.266', '', [('WM', 8, '34:15 = 2,266'), ('L78', 2, '15-34 = 2,27')], None, '5-speed', True),
 row('3rd gear', '35:22 = 1.590', '', [('WM', 8, '35:22 = 1,590'), ('L78', 2, '22-35 = 1,59')], None, '5-speed', True),
 row('4th gear', '31:25 = 1.240', '', [('WM', 8, '31:25 = 1,240'), ('L78', 2, '25-31 = 1,24')], None, '5-speed', True),
 row('5th gear', '29:27 = 1.074', '', [('WM', 8, '29:27 = 1,074'), ('L78', 2, '27-29 = 1,073')], None, '5-speed', True),
 row('Gearbox shafts CTX = BT 50 S', 'same gear part numbers (205639, 206118, 206121, 209994, 205655, 205656, 206120, 206124)', '',
     [('CAT_CTX', 8, 'group 3'), ('CAT_BT', 8, 'group 3')], None, 'ctx_80, bt_50', True, kind='derived'),
 row('Clutch', 'wet multi-plate, 3 friction plates, 4 or 6 springs', '', [('WM', 8, 'trolamelna v olju, 4 ali 6 vzmeti'), ('L85', 2, 'trolamelna v oljni kopeli')], None, 'at/bt/atx/ntx', True),
 row('Clutch Cross', '4 inner + 3 outer plates', '', 'L78', 2, '4 notranje + 3 zunanje lamele', 'cross_50'),
 row('Gearbox oil', 'SAE 30, 400 cm3', '', 'WM', 8, 'SAE 30, 400 cm3', 'at/bt/atx/ntx'),
 row('Chain', '1/2 x 3/16 in, 100 links', '', 'WM', 8, '1/2" x 3/16", 100 členov', 'at/bt/atx/ntx (generic)', alt='catalogues: BT 50 S 101, ATX A-C 101, ATX D 102, CTX 118 rollers'),
 row('Chain BT 50 S', '101 rollers (221836)', '', 'CAT_BT', 30, 'VERIGA 101 VALJČEK', 'bt_50 S'),
 row('Chain ATX 50 C', '101 rollers (A-C) / 102 (D)', '', 'CAT_ATX', 43, 'VERIGA -101 VALJČEK 221836; -102 221711', 'atx_50'),
 row('Chain CTX 80', '118 rollers (221723)', '', 'CAT_CTX', 36, 'VERIGA 118 VALJČKOV', 'ctx_80'),
 row('Chain Cross', '12.7 x 5.20 x 7.8', 'mm', 'L78', 2, 'veriga 12,7 x 5,20 x 7,8', 'cross_50'),
 row('Front sprocket range', 'Z10-15', '', 'WM', 8, 'Z 10-15', 'at/bt/atx/ntx'),
 row('Rear sprocket range', 'Z30-33', '', 'WM', 8, 'Z 30-33', 'at/bt/atx/ntx', alt='ATX 50 C catalogue Z35'),
 row('Sprockets BT 50 S', '14 / 33', '', [('CAT_BT', 8, 'VERIŽNIK Z14 207829'), ('CAT_BT', 30, 'VERIŽNIK Z33 221595')], None, 'bt_50 S', True, kind='oem-parts-catalogue'),
 row('Rear sprocket ATX 50 C', 'Z35 (206461)', '', 'CAT_ATX', 43, 'VERIŽNIK Z35 206461', 'atx_50', kind='oem-parts-catalogue',
     note='front sprocket not read (ATX group 3 not transcribed). "POGONSKI ZOBNIK Z15 221972" on p11 is the 15-tooth PRIMARY pinion (61:15), not the chain sprocket'),
 row('Sprockets CTX 80', '13 / 49 (alt. 47, 46, 42)', '', [('CAT_CTX', 8, 'VERIŽNIK Z13 207130'), ('CAT_CTX', 36, 'VERIŽNIK Z49; Z47; Z46; Z42')], None, 'ctx_80', True, kind='oem-parts-catalogue'),
 row('Sprockets Cross 50 Junior', '15 / 50 (i = 3.33)', '', 'L78', 2, 'verižnika 15/50 = 1:3,33, ~75 km/h; 6 dodatnih verižnikov za 12 kombinacij', 'cross_50_junior'),
 row('Sprockets Cross 50 (factory race)', '12 / 50', '', 'L78', 2, 'tovarniško 12:50', 'cross_50_senior (as read)'),
]
S['chassis_suspension'] = [
 row('Frame', 'welded square-section tube', '', 'WM', 40, 'okvir iz varjenih kvadratnih cevi', 'at/bt/atx/ntx', note='L85: "cevni profilirani okvir"; Cross: Imperl frame (TMS narrative)'),
 row('Handlebar diameter', 22, 'mm', 'WM', 40, 'krmilo Ø22', 'at/bt/atx/ntx'),
 row('Fork', 'Marzocchi telescopic, oil 2 x 130 cm3 SAE 30', '', 'WM', 42, 'Marzocchi, olje 2 x 130 cm3 SAE 30', 'at/bt/atx/ntx'),
 row('Fork travel BT 50', 90, 'mm', [('WM', 6, 'BT 90'), ('WM', 42, 'BT 90'), ('L85', 2, 'hod 90 mm'), ('L88', 2, 'BT 50 S 90')], None, 'bt_50', True),
 row('Fork travel AT 50', '100 (WM) / 90 (OM)', 'mm', [('WM', 6, 'AT/ATX 100'), ('OM', 3, 'AT 90')], None, 'at_50', False, alt='WM 100 vs OM 90'),
 row('Fork travel ATX 50', '140 (OM, L88) / 100 (WM)', 'mm', [('OM', 3, 'ATX 140'), ('L88', 2, 'ATX 50 C 140'), ('WM', 6, 'AT/ATX 100')], None, 'atx_50', False,
     alt='WM probably describes early ATX; ATX 50 C = 140'),
 row('Fork travel NTX 50', 160, 'mm', [('WM', 6, 'NTX 160'), ('WM', 42, 'NTX 160')], None, 'ntx_50', True),
 row('Fork tube diameter BT 50 S', 28, 'mm', 'CAT_BT', 24, 'TESNILNI OBROČ 28X38X7', 'bt_50', kind='derived'),
 row('Fork tube diameter CTX 80', 30, 'mm', 'CAT_CTX', 28, 'TESNILNI OBROČ 30X40X8', 'ctx_80', kind='derived'),
 row('Fork Cross 50', 'max travel 175', 'mm', 'L78', 2, 'hod do 175 mm', 'cross_50 (1978)'),
 row('Rear suspension AT/BT/ATX', 'twin Marzocchi shocks, 60 mm travel', '', [('WM', 6, '60 mm'), ('WM', 44, '60 mm'), ('L85', 2, 'hod 60 mm')], None, 'at_50, bt_50, atx_50 (early)', True,
     alt='OM p3 and L88: ATX 95 mm'),
 row('Rear shock travel ATX 50 C', 95, 'mm', [('OM', 3, 'ATX 95'), ('L88', 2, 'ATX 50 C 95')], None, 'atx_50', True),
 row('Rear suspension NTX', 'central (mono) shock, 35 mm travel (as printed)', '', [('WM', 6, 'centralni 35 mm'), ('WM', 44, '35 mm'), ('NL89', 6, 'mono-vering, traploos verstelbaar')], None, 'ntx_50', True,
     note='35 mm is probably shock stroke, not wheel travel'),
 row('Rear suspension CTX 80', 'single central shock 295515 ("SINGLE SHOCK" decal)', '', [('CAT_CTX', 20, 'BLAŽILEC 295515 x1'), ('TMS', 'appendix', 'centrally sprung rear')], None, 'ctx_80', True),
 row('Rear shocks Cross 50', '2 x pneumo-hydraulic, 100 mm, 12° inclined, 5-step', '', 'L78', 2, 'nagnjena 12°, hod 100 mm, 5-stopenjska', 'cross_50 (1978)'),
 row('Shock mounting bolts torque', 35, 'Nm', 'WM', 44, '35 Nm', 'at/bt/atx/ntx'),
 row('Swingarm pivot nut torque', 50, 'Nm', 'WM', 40, '50 Nm', 'at/bt/atx/ntx'),
]
S['wheels_brakes'] = [
 row('Tyres AT 50 / BT 50', 'F 2.50-17, R 2.75-17', '', [('WM', 7, '2,5x17 / 2,75x17'), ('L85', 2, '2,5x17 / 2,75x17'), ('NL89', 4, 'Voor 17 x 2,5 Achter 17 x 2,75'), ('CAT_BT', '28/30', 'PLAŠČ 2 1/2-17; 2 3/4-17')], None, 'at_50, bt_50', True),
 row('Tyres ATX 50 C', 'F 2.50-18, R 2.75-18', '', [('OM', 3, 'ATX 2.5x18 / 2.75x18'), ('L88', 2, '2,5x18 / 2,75x18'), ('CAT_ATX', '41/43', '295053 2.50-18; 295054 2.75-18')], None, 'atx_50', True,
     alt='WM p7 prints 2.5x17 / 2.75x17 for ATX'),
 row('Tyres NTX 50', 'F 2.75-18, R 3.00-18', '', 'WM', 7, '2,75x18 / 3,00x18', 'ntx_50'),
 row('Tyres CTX 80', 'F 2.75-18, R 3.00-18', '', [('CAT_CTX', 34, 'PLAŠČ 2.75-18'), ('CAT_CTX', 36, 'PLAŠČ 3.00-18'), ('TMS', 'appendix', '2.75x18 / 3x18')], None, 'ctx_80', True),
 row('Tyres Cross 50 Junior', 'F 2.50-19, R 3.00-17 (1973) / 3.00-18 (TMS)', '', [('L73', 2, '2,5" x 19" spredaj, 3" x 17" zadaj'), ('TMS', 'appendix', '19"x2.5 / 18"x3')], None, 'cross_50_junior', False, alt='rear 17 vs 18 in'),
 row('Tyres Cross 50 Senior', 'F 2.50-21, R 3.50-18', '', [('L78', 2, '2,50x21 / 3,50x18'), ('TMS', 'appendix', '21"x2.5 / 18"x3.5')], None, 'cross_50_senior', True),
 row('Rims AT/BT (cast alloy)', 'F 1.35x17, R 1.60x17', 'in', [('WM', 46, 'lito 1/1,35x17; 1/1,6x17'), ('L85', 2, '1/1,35-17; 1/1,6-17')], None, 'at_50, bt_50', True),
 row('Rims ATX 50 C (spoked)', '1.50A x 18 front and rear', 'in', 'CAT_ATX', '41/43', 'PLATIŠČE 1,50Ax18 221674 / 226798', 'atx_50', note='36 spokes Ø2.75 (A,B) / Ø3.00 (C,D)'),
 row('Rims NTX / CTX (spoked)', '1.60 x 18', 'in', [('WM', 46, 'NTX 1,6x18'), ('CAT_CTX', 34, 'PLATIŠČE 1.60X18')], None, 'ntx_50, ctx_80', True, note='NL89: NTX Velgen Aluminium'),
 row('Spokes CTX 80', 'F 36 x 3.5x193; R 18 x 3.5x173 + 18 x 3.5x205', 'mm', 'CAT_CTX', '34/36', 'NAPERA 3,5X193 / 3,5X173 / 3,5X205', 'ctx_80'),
 row('Tyre pressure front / rear', '1.7 / 1.9 (2.1 two-up)', 'bar', [('WM', 46, '1,7 / 1,9 (2,1)'), ('OM', 3, '1.7 / 1.9')], None, 'at/bt/atx/ntx', True),
 row('Tyre pressure Cross Junior', '1.2 / 1.4', 'atm', 'L73', 2, '1,2 / 1,4 atm', 'cross_50_junior'),
 row('Tyre pressure Cross Senior', '1.2 / 1.0', 'at', 'L78', 2, '1,2 at / 1 at', 'cross_50_senior'),
 row('Front brake AT/BT/NTX/CTX', 'hydraulic disc Ø220', 'mm', [('WM', 7, 'disk Ø220'), ('L85', 2, 'hidravlična disk Ø220'), ('NL89', 4, 'Schijfrem Ø 220 mm'), ('TMS', 'appendix', 'CTX disc 220')], None, 'at_50, bt_50, ntx_50, ctx_80', True),
 row('Front brake ATX', 'drum Ø105', 'mm', [('WM', 7, 'boben 105'), ('NL89', 5, 'Voor en achter Ø 105 mm')], None, 'atx_50', True),
 row('Rear brake AT 50', 'drum Ø90', 'mm', [('WM', 7, 'boben Ø90'), ('NL89', 4, 'Trommelrem Ø 90 mm')], None, 'at_50', True),
 row('Rear brake BT 50', 'drum Ø125', 'mm', [('WM', 7, 'boben 125'), ('L85', 2, 'Ø125'), ('L88', 2, '125')], None, 'bt_50', True),
 row('Rear brake ATX', 'drum Ø125 (WM, L88) / Ø105 (NL89)', 'mm', [('WM', 7, '125'), ('NL89', 5, 'Voor en achter Ø 105 mm')], None, 'atx_50', False, alt='NL89 105'),
 row('Rear brake NTX / CTX', 'drum Ø110', 'mm', [('WM', 7, 'NTX boben 110'), ('TMS', 'appendix', 'CTX drum 110')], None, 'ntx_50, ctx_80', True),
 row('Brakes Cross 50', 'drums: Junior 136 (TMS) ; Senior F125 / R136', 'mm', [('L78', 2, 'bobni 125 / 136'), ('TMS', 'appendix', 'drum 136 / 125/136')], None, 'cross_50', True),
 row('Brake lining area front / rear', '21 / 24', 'cm2', 'WM', 50, '21 cm2 / 24 cm2', 'at/bt/atx/ntx'),
 row('Brake lining thickness', '4 new / 2 min', 'mm', 'WM', 50, '4 mm / min 2 mm', 'all', std='4', limit='2'),
 row('Brake disc scoring limit', 0.3, 'mm', 'WM', 50, 'raze do 0,3 mm', 'disc models', limit=0.3),
 row('Brake fluid', 'U2 (as printed)', '', 'WM', 50, 'zavorna tekočina U2', 'disc models'),
 row('Brake pipe union torque', 25, 'Nm', 'WM', 52, '25 Nm', 'disc models'),
 row('Caliper screws torque', '10 (M6) / 20 (M8)', 'Nm', 'WM', 52, 'M6 10 / M8 20 Nm', 'disc models'),
 row('Disc screws torque', 12, 'Nm', 'WM', 48, '12 Nm', 'disc models'),
 row('Wheel axle nuts torque', '50-55', 'Nm', 'WM', 48, '50 - 55 Nm', 'at/bt/atx/ntx'),
 row('Rear sprocket screws torque', '15-18', 'Nm', 'WM', 48, '15 - 18 Nm', 'at/bt/atx/ntx'),
]
S['engine_torques'] = [
 row('Crankcase screws M6', 10, 'Nm', 'WM', 24, 'M6 10 Nm', 'all 50 cc'),
 row('Cylinder head nuts M7', '12-15', 'Nm', 'WM', 24, 'M7 12-15 Nm', 'all 50 cc'),
 row('Magneto rotor nut', 30, 'Nm', 'WM', 24, '30 Nm', 'all 50 cc'),
 row('Clutch nut', 30, 'Nm', 'WM', 24, '30 Nm', 'all 50 cc'),
 row('Front sprocket nut', 35, 'Nm', 'WM', 24, '35 Nm', 'all 50 cc'),
 row('Engine mounting bolts', '20-25', 'Nm', 'WM', 24, '20 - 25 Nm', 'all 50 cc'),
]
S['adjustments'] = [
 row('Chain slack', '±10', 'mm', 'WM', 54, '±10 mm', 'at/bt/atx/ntx'),
 row('Brake/clutch lever free play', '10-15', 'mm', 'WM', 54, '10 - 15 mm', 'at/bt/atx/ntx'),
 row('Ignition check interval', 6000, 'km', 'WM', 28, 'vsakih 6000 km', 'contact magnetos'),
]
S['capacities_performance'] = [
 row('Fuel tank AT/BT/ATX', 9.5, 'l', [('WM', 7, '9,5 l'), ('WM', 52, '9,5 / 16 l'), ('OM', 3, '9.5 l (reserve 0.5)'), ('L88', 2, '9,5 l'), ('NL89', '4-5', '9,5 dm3')], None, 'at_50, bt_50, atx_50', True),
 row('Fuel tank NTX', 16, 'l', [('WM', 7, '16 l'), ('NL89', 6, '16 Liter')], None, 'ntx_50', True),
 row('Fuel tank CTX 80', 19, 'l', 'TMS', 'appendix CTX 80', '19 l', 'ctx_80', note='CTX uses its own tank 221792 (not the NTX one?) - not cross-checked'),
 row('Fuel tank Cross 50', 8, 'l', [('L73', 2, 'rezervoar 8 l'), ('L78', 2, '~8 l'), ('TMS', 'appendix', '8 l')], None, 'cross_50_junior, cross_50_senior', True),
 row('Top speed BT 50', 80, 'km/h', [('WM', 6, '80 km/h'), ('L85', 2, '80 km/h'), ('L88', 2, '80 km/h')], None, 'bt_50', True),
 row('Top speed AT/ATX/NTX 1.6 kW (GB/N/YU)', 50, 'km/h', [('WM', 6, '50 km/h'), ('L88', 2, 'ATX 50 C 50 km/h')], None, 'at_50, atx_50, ntx_50', True),
 row('Top speed NL / I versions', 40, 'km/h', 'WM', 6, '40 km/h', 'NL, I versions'),
 row('Top speed CTX 80', 85, 'km/h', 'TMS', 'appendix', '85 km/h', 'ctx_80'),
 row('Top speed Cross 50 Junior', '75 (std sprockets) / up to 110 (road sprockets)', 'km/h', [('L73', 2, '75 km/h'), ('L78', 2, '~75 km/h'), ('TMS', 'narrative', 'up to 110 km/h with road sprockets')], None, 'cross_50_junior', True),
 row('Fuel consumption BT 50', 2.8, 'l/100km', [('L85', 2, '~2,8 l'), ('L88', 2, '2,8')], None, 'bt_50', True),
 row('Fuel consumption ATX 50 C', 2.1, 'l/100km', [('L88', 2, '2,1'), ('TMS', 'appendix', '2.1 l')], None, 'atx_50', True),
 row('Fuel consumption CTX 80', 3.3, 'l/100km', 'TMS', 'appendix', '3.3 l', 'ctx_80'),
 row('Climbing ability', 'BT 30 %, ATX 25 %, CTX 35 %, Junior 80 %, Senior 100 %', '', [('TMS', 'appendix', 'as listed'), ('L73', 2, 'Junior 80 %')], None, 'per model', True),
]
S['weights_loads'] = [
 row('Dry weight AT 50', 68, 'kg', [('WM', 7, '68'), ('OM', 4, '68'), ('NL89', 4, 'Eigengewicht 68 kg')], None, 'at_50', True),
 row('Dry weight BT 50', 70, 'kg', [('WM', 7, '70'), ('L85', 2, '~70'), ('L88', 2, '70')], None, 'bt_50', True),
 row('Dry weight ATX 50', 70, 'kg', [('WM', 7, '70'), ('OM', 4, '70'), ('L88', 2, '70'), ('NL89', 5, '70 kg')], None, 'atx_50', True, note='TMS: 70 (75)'),
 row('Dry weight NTX 50', 74, 'kg', [('WM', 7, '74'), ('NL89', 6, '74 kg')], None, 'ntx_50', True),
 row('Dry weight CTX 80', 74, 'kg', 'TMS', 'appendix', '74 kg', 'ctx_80'),
 row('Dry weight Cross 50 Junior', 65, 'kg', [('L73', 2, '65 kg'), ('L78', 2, '65 kg'), ('TMS', 'appendix', '65 kg')], None, 'cross_50_junior', True),
 row('Dry weight Cross 50 Senior', 67, 'kg', 'TMS', 'appendix', '67 kg', 'cross_50_senior'),
 row('Payload', 150, 'kg', [('WM', 7, '150'), ('OM', 4, '150'), ('L85', 2, '150')], None, 'at/bt/atx/ntx', True, note='Junior 100, Senior 133 (TMS)'),
 row('Gross vehicle weight', '220 (BT, L85) / 225 (AT/ATX/NTX, NL89)', 'kg', [('L85', 2, '220'), ('NL89', '5-6', 'Toelaatbaar totaal gewicht 225 kg')], None, 'per model', True),
 row('NL type approval numbers', 'AT-50 K 0012, ATX K 0013, NTX K 0018', '', 'NL89', '4-6', 'Rijkskeurnummer K 0012 / K 0013 / K 0018', 'NL versions'),
]
n = sum(len(v) for v in S.values())
doc = O(bike='Tomos BT 50 / AT 50 / ATX 50 / NTX 50 / CTX 80 / Cross 50 Junior & Senior (5-speed sport & enduro, 1973-1999)',
        generated_by='_scripts/build_data.py (values hand-read from page images; no OCR)',
        conventions="Units as given. source.quote = the cell or phrase as read from the scan image (transcribed or abbreviated, not byte-exact OCR). 'standard'/'service_limit' only where the WM gives them. source.page = printed manual/leaflet page (WM: = pdf page - 2). kind: oem-manual | oem-brochure | oem-parts-catalogue | secondary | derived | estimated. verified=true only when >=2 independent documents agree; conflictsWith records disagreeing documents. applies uses LINEUP member ids.",
        sources=SOURCES, sections=S, totals=O(rows=n, verifiedTrue=sum(r['verified'] for v in S.values() for r in v)))
json.dump(doc, open(os.path.join(R, 'service-data.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('service rows', n, 'verified', doc['totals']['verifiedTrue'])

# ---------------- dimensions.json ----------------
SRCURL = {s['id']: s['url'] for s in SOURCES}
E = []
def d(key, comp, value, unit, src, note, verified=False, tag=None, tol=None, partNo=None, applies=None):
    srcs = src if isinstance(src, list) else [src]
    e = O(key=key, component=comp, value=value, unit=unit, applies=applies,
          source=O(type=tag or KIND[srcs[0]], url=SRCURL.get(srcs[0]), docs=srcs, note=note), verified=verified,
          verification=('agrees across ' + ', '.join(srcs)) if verified and len(srcs) > 1 else ('single source, read from scan' if tag not in ('derived', 'estimated') else 'computed; see note'))
    if tol is not None: e['tol'] = tol
    if partNo: e['partNo'] = partNo
    E.append(e)
# overall
d('vehicle.overall_length', 'overall length AT 50 / BT 50', 1815, 'mm', ['WM', 'L85', 'L88'], 'WM p3; L85; L88 BT 50 S 1815', True, applies='at_50, bt_50')
d('vehicle.overall_length.at50_nl', 'overall length AT-50 (NL)', 1850, 'mm', 'NL89', 'NL89 p4 "Totale lengte 1850 mm"', applies='at_50 NL')
d('vehicle.overall_height', 'overall height AT 50 / BT 50', 1125, 'mm', 'WM', 'WM p3 1125 (NL89 AT-50: 1120)', applies='at_50, bt_50')
d('vehicle.overall_width', 'overall width AT 50 / BT 50', 670, 'mm', 'WM', 'WM p3 670 (NL89 AT-50: 695)', applies='at_50, bt_50')
d('vehicle.overall_length.atx', 'overall length ATX 50', '1950 (OM, NL89) / 1860 (L88, TMS: ATX 50 C) / 2010 (WM)', 'mm', ['OM', 'NL89', 'L88', 'WM'], 'three different values in factory docs; 1950 has two sources', applies='atx_50')
d('vehicle.overall_height.atx', 'overall height ATX 50', 1120, 'mm', ['WM', 'NL89'], 'WM p4 1120; NL89 1125', True, applies='atx_50')
d('vehicle.overall_width.atx', 'overall width ATX 50', '760 (WM) / 745 (NL89)', 'mm', ['WM', 'NL89'], '', applies='atx_50')
d('vehicle.overall_length.ntx', 'overall length NTX 50', '2010 (WM) / 2080 (NL89)', 'mm', ['WM', 'NL89'], 'WM p5; NL89 p6', applies='ntx_50')
d('vehicle.overall_height.ntx', 'overall height NTX 50', '1120 (WM) / 1110 (NL89)', 'mm', ['WM', 'NL89'], '', applies='ntx_50')
d('vehicle.overall_width.ntx', 'overall width NTX 50', '760 (WM) / 750 (NL89)', 'mm', ['WM', 'NL89'], '', applies='ntx_50')
d('vehicle.overall_length.ctx', 'overall length CTX 80', 2010, 'mm', 'TMS', 'TMS appendix', applies='ctx_80')
d('vehicle.overall_lwh.junior', 'L x W x H Cross 50 Junior', '1900 x 820 x 1070', 'mm', 'TMS', 'TMS appendix', applies='cross_50_junior')
d('vehicle.overall_lwh.senior', 'L x W x H Cross 50 Senior', '1930 x 820 x 1120', 'mm', 'TMS', 'TMS appendix', applies='cross_50_senior')
d('vehicle.wheelbase', 'wheelbase AT 50 / BT 50', 1225, 'mm', ['WM', 'OM'], 'WM p7 1225; OM p4 AT 1225', True, applies='at_50, bt_50')
d('vehicle.wheelbase.atx', 'wheelbase ATX 50', '1235 (OM) / 1320 (WM)', 'mm', ['OM', 'WM'], 'conflict; OM is model-specific (AT/ATX booklet), prefer 1235 for ATX 50 C', applies='atx_50')
d('vehicle.wheelbase.ntx', 'wheelbase NTX 50', 1225, 'mm', 'WM', 'WM p7 (same as AT/BT as printed; NTX has 18" wheels - suspicious)', applies='ntx_50')
d('vehicle.wheelbase.junior', 'wheelbase Cross 50 Junior', 1240, 'mm', 'L73', 'photo-derived from 1973 leaflet side view: axle distance 1588 px; scale from overall length 1900 mm (2365 px) -> 1276 mm, from tyre ODs -> 1150-1250 mm', tag='estimated', tol=60, applies='cross_50_junior')
# tyres / wheels
def tyre_od(rim_in, w_in, ar=0.95):
    return round(rim_in * 25.4 + 2 * w_in * 25.4 * ar)
for key, comp, rim, w, ap in [('wheel.front.tyre.od', 'front tyre 2.50-17 OD', 17, 2.5, 'at_50, bt_50'),
                              ('wheel.rear.tyre.od', 'rear tyre 2.75-17 OD', 17, 2.75, 'at_50, bt_50'),
                              ('wheel.front.tyre.od.atx', 'front tyre 2.50-18 OD', 18, 2.5, 'atx_50'),
                              ('wheel.rear.tyre.od.atx', 'rear tyre 2.75-18 OD', 18, 2.75, 'atx_50, ctx_80 front, ntx_50 front'),
                              ('wheel.rear.tyre.od.ntx', 'rear tyre 3.00-18 OD', 18, 3.0, 'ntx_50, ctx_80'),
                              ('wheel.front.tyre.od.junior', 'front tyre 2.50-19 OD', 19, 2.5, 'cross_50_junior'),
                              ('wheel.rear.tyre.od.junior', 'rear tyre 3.00-17 OD (1973 leaflet)', 17, 3.0, 'cross_50_junior'),
                              ('wheel.front.tyre.od.senior', 'front tyre 2.50-21 OD', 21, 2.5, 'cross_50_senior'),
                              ('wheel.rear.tyre.od.senior', 'rear tyre 3.50-18 OD', 18, 3.5, 'cross_50_senior')]:
    d(key, comp, tyre_od(rim, w), 'mm', 'WM', 'derived: rim x 25.4 + 2 x section(in) x 25.4 x 0.95 (inch-series aspect ~95 %); size from service-data tyres', tag='derived', tol=12, applies=ap)
d('wheel.front.rim', 'front rim AT/BT cast', '1.35 x 17', 'in', ['WM', 'L85'], 'WM p46; L85', True, applies='at_50, bt_50')
d('wheel.rear.rim', 'rear rim AT/BT cast', '1.60 x 17', 'in', ['WM', 'L85'], 'WM p46; L85', True, applies='at_50, bt_50')
d('wheel.rim.atx', 'rims ATX 50 C', '1.50A x 18', 'in', 'CAT_ATX', 'p41/43 PLATIŠČE 1,50Ax18', partNo='221674 / 226798', applies='atx_50')
d('wheel.rim.ctx', 'rims CTX 80', '1.60 x 18', 'in', 'CAT_CTX', 'p34/36 PLATIŠČE 1.60X18', partNo='295596', applies='ctx_80')
d('brake.front.disc.od', 'front brake disc', 220, 'mm', ['WM', 'L85', 'NL89'], 'WM p7; L85; NL89', True, partNo='221330 (BT 50 S) / 295595 (CTX 80)', applies='at_50, bt_50, ntx_50, ctx_80')
d('brake.front.drum.od.atx', 'front drum ATX', 105, 'mm', ['WM', 'NL89'], '', True, applies='atx_50')
d('brake.rear.drum.od', 'rear drum BT 50', 125, 'mm', ['WM', 'L85', 'L88'], '', True, applies='bt_50')
d('brake.rear.drum.od.at', 'rear drum AT 50', 90, 'mm', ['WM', 'NL89'], '', True, applies='at_50')
d('brake.rear.drum.od.ntx', 'rear drum NTX / CTX', 110, 'mm', ['WM', 'TMS'], '', True, applies='ntx_50, ctx_80')
# engine
d('engine.bore', 'bore', 38, 'mm', ['WM', 'L85', 'NL89'], '', True, applies='50 cc members')
d('engine.stroke', 'stroke', 43, 'mm', ['WM', 'L85', 'NL89'], '', True, applies='50 cc members')
d('engine.bore.ctx', 'bore CTX 80', 46, 'mm', 'CAT_CTX', 'piston D46X54/14 (p6)', tag='derived', partNo='219132', applies='ctx_80')
d('engine.stroke.ctx', 'stroke CTX 80', 48, 'mm', 'TMS', 'not in any factory doc found; sl.wikipedia value', tag='estimated', tol=3, applies='ctx_80')
d('engine.piston.length', 'piston length', 50, 'mm', ['WM', 'CAT_BT'], 'WM p21 L=50/55; D38X50/12', True, applies='50 cc')
d('engine.piston.pin', 'piston pin Ø', 12, 'mm', ['CAT_BT', 'CAT_ATX'], 'D38X50/12; CTX D46X54/14 -> 14', True, applies='bt_50, atx_50')
d('drive.sprocket.front.teeth', 'front sprocket', '14 (BT 50 S) / ? (ATX 50 C, not read) / 13 (CTX 80) / 15 (Junior)', '', ['CAT_BT', 'CAT_ATX', 'CAT_CTX', 'L78'], 'see service-data transmission', applies='per model')
d('drive.sprocket.rear.teeth', 'rear sprocket', '33 (BT 50 S) / 35 (ATX 50 C) / 49 (CTX 80; alt 47/46/42) / 50 (Junior)', '', ['CAT_BT', 'CAT_ATX', 'CAT_CTX', 'L78'], '', applies='per model')
d('drive.chain.links', 'chain links', '101 (BT 50 S, ATX A-C) / 102 (ATX D) / 118 (CTX 80) / 100 (WM generic)', '', ['CAT_BT', 'CAT_ATX', 'CAT_CTX', 'WM'], '', applies='per model')
d('drive.chain.pitch', 'chain size', '1/2 x 3/16', 'in', ['WM', 'L78'], 'L78: 12,7 x 5,20 x 7,8 mm', True)
d('chassis.fork.tube.od', 'fork tube Ø', '28 (BT 50 S) / 30 (CTX 80) / 32 (Cross, as printed "32 mm")', 'mm', ['CAT_BT', 'CAT_CTX', 'L78'], 'from fork seal sizes 28X38X7, 30X40X8', tag='derived')
d('chassis.handlebar.od', 'handlebar Ø', 22, 'mm', 'WM', 'WM p40')
d('chassis.fork.travel', 'fork travel', 'BT 90 / AT 90-100 / ATX 140 (ATX 50 C) / NTX 160 / Cross 175', 'mm', ['WM', 'OM', 'L88', 'L78'], 'see service-data')
d('chassis.rear.travel', 'rear shock travel', 'AT/BT 60 / ATX 50 C 95 / NTX 35 (shock) / Cross 100', 'mm', ['WM', 'OM', 'L88', 'L78'], '')
# photo-derived hard points (BT 50, Commons CC0 side view, scale from wheelbase)
s = 926/1225
d('chassis.head.rake', 'steering axis angle from vertical BT 50', 31, 'deg', 'WM', 'photo-derived: references/ref_bt50_commons_Shabicht_CC0_left_side.jpg fork line vs axle line (2.2° tilt corrected)', tag='estimated', tol=3, applies='bt_50')
d('chassis.head.top', 'steering head top (x fwd of rear axle, y above ground) BT 50', [907, 815], 'mm', 'WM', 'photo-derived; scale 0.756 px/mm from wheelbase 1225 (926 px); head hidden by fairing -> top yoke position', tag='estimated', tol=40, applies='bt_50')
d('chassis.swingarm.pivot', 'swingarm pivot (x fwd of rear axle, y above ground) BT 50', [390, 370], 'mm', 'WM', 'photo-derived, pivot hidden behind engine/side cover: ~295 px fwd, ~63 px above rear axle; ground y = axle + 286 mm (2.75-17 radius)', tag='estimated', tol=40, applies='bt_50')
d('rider.seat.height', 'seat top height BT 50', 745, 'mm', 'WM', 'photo-derived seat top ~346 px above rear axle', tag='estimated', tol=30, applies='bt_50')
d('chassis.fork.rake.junior', 'fork angle from vertical Cross 50 Junior', 24.5, 'deg', 'L73', 'photo-derived from 1973 leaflet side view (axle (475,2708) to top clamp)', tag='estimated', tol=3, applies='cross_50_junior')
from collections import Counter
dim = O(bike='Tomos BT50/AT/ATX/NTX/CTX 80/Cross 50 family', notes='Canonical keys per research/DATA-MODEL.md; per-model suffixes (.atx, .ntx, .ctx, .junior, .senior). Tyre ODs derived; hard points photo-derived (estimated, tol given). Coordinate convention for hard points: [x forward of rear axle, y above ground] in mm.',
        entries=E, totals=O(entries=len(E), bySourceType=dict(Counter(e['source']['type'] for e in E)),
                            verifiedTrue=sum(1 for e in E if e['verified']), verifiedFalse=sum(1 for e in E if not e['verified'])))
json.dump(dim, open(os.path.join(R, 'dimensions.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('dimensions', len(E))

# ---------------- colours.json ----------------
C = O(bike='Tomos BT50/CTX family',
 colourCodeSystem='No paint codes found in any Tomos document of this family. Catalogues name the finish only: LAKIRAN (painted, e.g. "OKVIR - LAKIRAN ČRNO" = frame painted black) vs GRUNDIRAN (primed). Painted bodywork parts have one part number per finish, not per colour, so colour variants are not identifiable from the part numbers.',
 sources=['WM p52', 'NL89 KLEUR boxes p4-6', 'L85 photo', 'L88 photos', 'L73/L78 photos', 'Wikimedia Commons photos (references/)'],
 modelYearColours=[
  O(model='AT 50 / BT 50 (fuel tank)', years='1983-1990 (WM)', bodyColours=['black', 'white', 'silver'], source='WM p52 "rezervoar: črna, bela, srebrna (AT/BT 50)"', verified=False),
  O(model='ATX 50 (fuel tank)', years='WM era', bodyColours=['red', 'black', 'white'], source='WM p52', verified=False),
  O(model='NTX 50 (fuel tank)', years='WM era', bodyColours=['white', 'green', 'red'], source='WM p52', verified=False),
  O(model='AT 50 (NL)', years=1989, bodyColours=['metallic zilver (metallic silver)'], trim='red/blue/light-blue stripes; black seat; black frame; silver cast wheels', source='NL89 p4 KLEUR box', verified=True, verification='KLEUR box + photo'),
  O(model='ATX (NL)', years=1989, bodyColours=['Rood (red)', 'Wit (white)'], trim='red tank/side panels with blue/pink stripe, black seat with "ATX", black frame, chrome spoked rims', source='NL89 p5 KLEUR box', verified=True, verification='KLEUR box + photo'),
  O(model='NTX (NL)', years=1989, bodyColours=['Rood (red)', 'Army-green', 'Wit (white)'], trim='photo: white tank/panels with blue graphics and blue seat; army-green version shown', source='NL89 p6 KLEUR box', verified=True, verification='KLEUR box + 2 photos; WM p52 "green" = army green'),
  O(model='BT 50', years=1985, bodyColours=['silver/grey'], trim='blue/red stripes, black frame, fairing in body colour, silver cast wheels', source='L85 cover photo; Commons Tomos_BT_50_02.jpg (CC0)', verified=False),
  O(model='BT 50 S', years=1988, bodyColours=['white'], trim='red/blue stripes', source='L88 photo', verified=False, note='Commons BT 50s photo (CC0) shows silver with red/blue/light-blue stripes'),
  O(model='ATX 50 C', years=1988, bodyColours=['red'], source='L88 photo; Commons Tomos_ATX_50.jpg shows a blue ATX 50C (CC0, restoration colour not verified)', verified=False),
  O(model='CTX 80', years='1988-1993', bodyColours=['white with blue'], trim='"CTX" on blue side panel, white tank', source='Commons Tomos_CTX_80.webp (CC0, dated 1984?) and Tomos_CTX_80.jpg (CC BY-SA 4.0)', verified=False),
  O(model='Cross 50 Junior', years='1973-1978', bodyColours=['yellow (tank/seat/rear mudguard one-piece unit)'], frame='green', source='L73 (b/w on yellow paper), L78 colour photo p3, Commons Tomos_Cross_50_Junior.jpg (CC0) yellow + green frame', verified=True, verification='L78 colour photo + Commons restored bike'),
  O(model='Cross 50 Senior', years=1978, bodyColours=['red tank', 'blue seat', 'yellow number plates'], frame='green? (Commons: orange tank + green frame)', source='L78 colour photo p2; Commons TOMOS_50_Cross_senior.jpg (CC0) orange tank, green frame', verified=False),
 ],
 perPartAllocation=[
  O(part='frame', ATX='226542 (A,B) / 226763 (C,D) "LAKIRAN ČRNO" = black', source='CAT_ATX p27'),
  O(part='fuel tank', ATX='221055 LAKIRAN / 221056 GRUNDIRAN (same numbers in BT 50 S catalogue: 221055)', source='CAT_ATX p27, CAT_BT p20'),
  O(part='swingarm', ATX='295111 "ČRNE" (black)', source='CAT_ATX p27'),
  O(part='headlamp brackets BT 50 S', BT='221137/221134 LAKIRAN vs 221138/221135 GRUNDIRAN', source='CAT_BT p24'),
  O(part='front mask ATX', ATX='221780 PREDNJA MASKA - LAKIRANA', source='CAT_ATX p29'),
 ],
 decals=O(
  bt50s=['226093 NALEPKA TOMOS-REZERVOAR (pair)', '226091 NALEPKA BT 50 S (pair)', '226094 TOMOS rear mudguard', '226097 front fairing (pair)', '226098 rear mudguard (pair)', '226099 triangular (pair)'],
  atx50c=['221397 TOMOS (pair)', '221557 TOMOS rear', '221398 side front (pair)', '221399 side rear (pair)', '221732 decorative x2', '226101 "50 C" x2'],
  ctx80=['221857 TOMOS x2', '221858 tank (pair)', '221859 "80" (pair)', '221860 cover (pair)', '221861 rear (pair)', '221862 "SINGLE SHOCK" x2']),
 notes=['WM p52: tank is drawn sheet steel, enamelled; side covers and mudguards PVC, lacquered; seat sewn imitation leather doubling as toolbox cover.',
        'Gap: no RAL/paint codes; dealers/restorers would need to match from originals. TMS photo collection may hold colour slides (contact museum).'])
json.dump(C, open(os.path.join(R, 'colours.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('colour entries', len(C['modelYearColours']))
