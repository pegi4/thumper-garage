#!/usr/bin/env python3
"""verify-aprilia-sx125 (2026-12-17): apply the adversarial-verification marks and corrections
to dimensions.json, service-data.json, parts.json and colours.json.

Idempotent: every change sets a field to a fixed value, so running it twice gives the same files.
Usage (from anywhere):  python3 -I research/aprilia-sx125/_scripts/verify_update.py research/aprilia-sx125
Reads only the project JSON (no downloaded files are executed or imported).
"""
import json, os, sys

B = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'))
TAG = '[2026-12-17 verify-aprilia-sx125]'


def load(n):
    return json.load(open(os.path.join(B, n), encoding='utf-8'))


def save(n, d):
    with open(os.path.join(B, n), 'w', encoding='utf-8') as f:
        json.dump(d, f, indent=1, ensure_ascii=False)
        f.write('\n')


REFETCH = 're-fetched by the verifier on 2026-12-17 and the value matches the page text ' + TAG

# ---------------------------------------------------------------- dimensions.json
dim = load('dimensions.json')
E = {e['key']: e for e in dim['entries']}

# DATA-MODEL parameter tag enum: oem-manual | oem-brochure | aftermarket-spec | owner-measured | derived | estimated
TAGMAP = {
    'homologation': ('oem-brochure', 'manufacturer-declared type-approval data, read from the RDW register (official, not a brochure)'),
    'press': ('oem-brochure', 'SECONDARY: magazine reproduction of the maker data sheet / claimed figures; prefer RDW or press-release values'),
    'oem-brochure': ('oem-brochure', None),
    'oem-manual': ('oem-manual', None),
    'derived': ('derived', None),
    'estimated': ('estimated', None),
}
for e in dim['entries']:
    t, note = TAGMAP[e['source']['type']]
    e['tag'] = t
    if note:
        e['tagNote'] = note
    else:
        e.pop('tagNote', None)

# press values re-fetched and confirmed by the verifier
confirmed = {
    'vehicle.overall_length.e5.press': 'Visordown 2021 spec list: SX length 2075 mm (RX 2145); Young Machine 2023/2024 SX 2,075 mm',
    'vehicle.overall_width.e5.press': 'Visordown 2021: width 820 mm (both)',
    'vehicle.overall_height.e5.press': 'Visordown 2021: SX height 1140 mm (RX 1180)',
    'vehicle.wheelbase.e5.press': 'Visordown 2021: SX wheelbase 1425 mm (RX 1430); Young Machine 2023/2024 SX 1,425 mm',
    'vehicle.seat_height.e5': 'Visordown 2021: SX 880 mm (RX 905); Young Machine 2023/2024/2026: 880 mm',
    'vehicle.seat_height.e4': 'Bennetts 2018 spec table: "SX125: 870mm" / "RX125: 905mm" (SX value, not RX)',
    'vehicle.kerb_mass.e5': 'Visordown 2021: 134 kg kerb with full tank (both); Young Machine 2023: 134 kg',
    'vehicle.wet_mass.e4': 'Bennetts 2018: "Wet weight (claimed) 135kg" (both models)',
    'vehicle.overall_length.e5plus.press': 'Young Machine 16 May 2026: "2050mm / 820mm / 1140mm"',
    'vehicle.wheelbase.e5plus.press': 'Young Machine 16 May 2026: "880mm / 1430mm" (seat / wheelbase)',
    'vehicle.kerb_mass.e5plus': 'Young Machine 16 May 2026: "136kg"',
    'wheel.front.rim': 'Young Machine 2024 SX table "(F)2.50 x 17"; Bennetts 2018 "SX125: 2.5 x 17in"; Visordown 2021 "2.5 x 17 in" (SX)',
    'wheel.rear.rim': 'Young Machine 2024 "(R)3.50 x 17"; Bennetts 2018 "SX125: 3.5 x 17in"; OEM fiche 2R000434 "Hinterrad 3.5x17\'" (all SX variant-years 2018-2024)',
}
for k, why in confirmed.items():
    e = E[k]
    e['verified'] = True
    e['verification'] = REFETCH + ' - ' + why

# sprockets: the teeth come from the part NAME, not only the part number
E['sprocket.front.teeth']['verification'] = ('raw MSP HTML re-read: "Pinion Z=13" B044264 (E4 pages) and 1A011741 (E5 pages); '
                                             'Visordown 2021 data sheet "13/62" (SX) agrees ' + TAG)
E['sprocket.rear.teeth']['verification'] = ('raw MSP HTML re-read: "Zahnkranz Z=62" 2R000371 on all 10 SX variant-year rear-wheel pages 2018-2024; '
                                            'RX pages list 2R000478 "L. Zahnkranz 58" instead ' + TAG)

# valve stem 4.0 is an inference, not a printed value
e = E['engine.valve_stem_d']
e['source']['type'] = 'derived'
e['tag'] = 'derived'
e['tol'] = 0.05
e['source']['note'] = ('Derived, not printed: SSM 2Q000273 ENG-209 "Intake guide - standard diameter 4.012 mm" and ENG-206 '
                       '"Minimum diameter allowed - Intake 3.96 mm / Exhaust 3.95 mm"; the nominal stem is therefore ~4.0 mm')
e['verified'] = True
e['verification'] = 'bounds re-read on SSM pdf pages 206 and 209; value is an inference between them ' + TAG

e = E['engine.cam_bearing_d']
e['note'] = 'value is the midpoint of the printed range 19.959-19.980 mm (SSM ENG-205)'

e = E['engine.main_journal_d']
e['note'] = 'class 1 minimum; class 1 = 32.480-32.485, class 2 = 32.485-32.490 mm (SSM ENG-194, re-read)'

# conflicts found by the verifier
E['rear.travel.e5']['conflict'] = ('Young Machine 16 May 2026 (2026 SX, Japan) prints rear travel 220 mm; Piaggio PR2021 and PR2024 both say 210 mm. '
                                   'Use 210 (maker press releases) for E5/E5+; 220 is the E4 value.')
E['brake.rear.disc_d']['conflict'] = ('Young Machine 2026 prints rear disc 218 mm (Young Machine 2024 prints 220). The RS 125 E4 SSM also gives 218 mm '
                                      'for the RS. Piaggio PR2019/2021/2024 and Bennetts 2018 give 220 mm for the SX. Fiche part 864732 has no size. '
                                      'Use 220 (+/- 2).')
E['vehicle.wheelbase.e4']['note'] = ('RDW KX1 (E4) 141 cm vs KT/XS 143 cm. No E4 maker figure found to confirm the 20 mm difference '
                                     '(Bennetts 2018 gives no wheelbase). Kept as RDW-declared.')

dim['totals']['verifiedTrue'] = sum(1 for x in dim['entries'] if x.get('verified') is True)
dim['totals']['verifiedFalse'] = sum(1 for x in dim['entries'] if x.get('verified') is False)
dim['totals']['verified'] = dim['totals']['verifiedTrue']
dim['verificationPass'] = {'id': 'verify-aprilia-sx125', 'date': '2026-12-17', 'report': 'VERIFICATION.md',
                           'script': '_scripts/verify_update.py'}
save('dimensions.json', dim)

# ---------------------------------------------------------------- service-data.json
sd = load('service-data.json')
S = sd['sections']


def row(sec, item):
    for r in S[sec]:
        if r.get('item') == item:
            return r
    raise KeyError((sec, item))


SECONDARY = 'SECONDARY (magazine reproduction of maker claims); kind kept as oem-brochure for the pipeline'
for sec, item, why in [
    ('performance_rated', 'Max power (E4)', 'Bennetts 2018 spec table "Claimed power 15bhp @ 10,700rpm" (both models)'),
    ('performance_rated', 'Max torque (E4)', 'Bennetts 2018 "Claimed torque 8.3 lb-ft @ 8000rpm"'),
    ('performance_rated', 'Max power rpm change E4 -> E5', 'motorradonline 2021: "700 Umdrehungen frueher bei 10.000 Touren"; "Statt bislang 11,3 stehen nur 11,2 Nm bei 8.000 Touren an"'),
    ('performance_rated', 'Max power (E5)', 'Visordown 2021: 11 kW at 10,000 rpm; Young Machine 2024: 11 kW (15HP) / 10,000 rpm'),
    ('performance_rated', 'Max torque (E5)', 'Visordown 2021: 11.2 Nm at 8,000 rpm; Young Machine 2024: 11.2 Nm / 8,000 rpm'),
    ('performance_rated', 'Fuel consumption WMTC (E5)', 'Visordown 2021: WMTC 2.6 l/100 km'),
    ('performance_rated', 'CO2 WMTC (E5)', 'Visordown 2021: CO2 60 g/km'),
    ('engine_general', 'Compression ratio (E5, 2021 data sheet)', 'Visordown 2021: 12.0 to 12.6:1'),
    ('engine_general', 'Throttle body bore', 'Visordown 2021: "Magneti Marelli MIUG4 ECU, 32 mm throttle body"'),
    ('capacities', 'Fuel tank (2021 data sheet)', 'Visordown 2021: 7 litres; Young Machine 2026: 7L'),
    ('capacities', 'Fuel tank (2018 review)', 'Bennetts 2018: "Tank size 7.5 litres"'),
    ('capacities', 'Fuel tank (Japan spec 2023-2024)', 'Young Machine 2023 article and 2024 model page: 6.2 L'),
    ('chassis_sx', 'Rim front', 'Young Machine 2024 "(F)2.50 x 17"; Bennetts 2018 and Visordown 2021 2.5 x 17 in (SX)'),
    ('chassis_sx', 'Rim rear', 'Young Machine 2024 "(R)3.50 x 17"; Bennetts/Visordown 3.5 x 17 in; OEM fiche 2R000434 "Hinterrad 3.5x17\'"'),
]:
    r = row(sec, item)
    r['verified'] = True
    r['verification'] = REFETCH + ' - ' + why
    if 'fiche' not in why or sec != 'chassis_sx':
        r['sourceClass'] = SECONDARY

r = row('transmission_drive', 'Final drive ratio (SX)')
r['verified'] = True
r['verification'] = ('OEM fiche part names re-read in raw HTML ("Pinion Z=13", "Zahnkranz Z=62", all SX pages 2018-2024) and Visordown 2021 '
                     '"13/62" (SX) agree ' + TAG)
r['kind'] = 'oem-manual'
r['conflict'] = ('Visordown 2021 gives RX final drive 13/69, but the RX fiche pages (2018 E4, 2021 E5) list rear sprocket 2R000478 '
                 '"L. Zahnkranz 58". RX only; does not affect the SX.')

r = row('transmission_drive', 'Primary reduction')
r['verified'] = True
r['verification'] = ('two independent secondary sources re-fetched and agree: Visordown 2021 SX/RX data sheet "straight-cut gears, 29/69" '
                     'and moto-data.net Aprilia RS4 125 2017-2018 (same E4 engine) "Primary Drive: 69/29 (2.38)". No OEM document '
                     'prints it (the RS/Tuono E4 SSM does not) ' + TAG)
r['applies'] = 'SX 125 E4 and E5 engine (E5 data sheet; RS 125 4T E4 spec listing gives the same 69/29)'
r['sourceClass'] = 'SECONDARY (two agreeing spec listings; no OEM print)'

for g in range(1, 7):
    r = row('transmission_drive', f'Gear {g} ratio')
    r['applies'] = ('SX 125 E4 2018-2020 (SSM, same engine as RS/Tuono 125 E4) and E5 2021-2024: the Visordown 2021 data sheet lists the '
                    'same 11/33, 15/30, 18/27, 20/24, 25/27, 23/22 and every gearbox-gear fiche part number is common to E4 and E5 '
                    'pages. E5+ 2025+: not documented.')

r = row('chassis_sx', 'Rear brake disc')
r['conflict'] = E['brake.rear.disc_d']['conflict']
r = row('chassis_sx', 'Rear wheel travel (E5)')
r['conflict'] = E['rear.travel.e5']['conflict']
r = row('chassis_sx', 'Front brake disc')
r['note'] = ('OEM fiche confirms: 865533 "Brake Disc Ant.D300" on SX pages 2019-2021. The 2018 SX EMEA page lists 865801 '
             '(the RX 260 mm wave disc) at ref 5 - catalogue copy error, see VERIFICATION.md')
r = row('chassis_sx', 'Tyres')
r['note'] = 'OEM fiche confirms: 2R000354 "Vorderreifen 100/80-17", 2R000355 "Hinterreifen 130/70-17" (all SX pages 2018-2024)'

r = row('performance_rated', 'Max torque (E5+)')
r['conflict'] = 'Young Machine 16 May 2026 (2026 Japan spec) prints "11.4Nm / 8500rpm"; PR2024 says 11.5 Nm. Use 11.5 (maker).'

for item, why in [('2018', 'Piaggio Wide June 2018: "Aprilia SX 125 is available in the graphic variations Red Fun and Black Drift". '
                           'Type/VIN codes KX / ZD4KXB00 / ZD4KXJA0 come from the easyparts Giannelli 73831B6KZ fitment list, not from Wide'),
                  ('2022', 'Piaggio Wide 3 Mar 2022: "SX 125 is available with a Red Flash livery ... Silver Alien ... Yellow Stark"'),
                  ('2026', 'Young Machine 16 May 2026: Tarantula Blue new; black and white carried over')]:
    r = row('model_year_changes', item)
    r['verified'] = True
    r['verification'] = REFETCH + ' - ' + why
r = row('model_year_changes', '2023-2024')
r['value_text'] = ('Japan 2023 (Young Machine 5 Apr 2023): Yellow Stark new, Silver Alien and Red Flash carried over (black x red x yellow, '
                   'black x silver, black x red); 6.2 L tank (JP). Japan 2024 (Young Machine model page): White Wonder and Black Spider, '
                   'shipping from about April 2024. EU colour list for 2023-2024 not found; MSP EU pages 2022-2024 are identical, decals included.')
r['verified'] = True
r['verification'] = REFETCH + ' (corrected: the earlier text said White Wonder was introduced in late 2023; no source found for that)'

tot = 0
ver = 0
for sec, rows in S.items():
    tot += len(rows)
    ver += sum(1 for x in rows if x.get('verified') is True)
sd['totals']['all'] = tot
sd['totals']['verified'] = ver
sd['verificationPass'] = {'id': 'verify-aprilia-sx125', 'date': '2026-12-17', 'report': 'VERIFICATION.md',
                          'script': '_scripts/verify_update.py'}
save('service-data.json', sd)

# ---------------------------------------------------------------- parts.json
pj = load('parts.json')
A = {a['id']: a for a in pj['assemblies']}


def prow(aid, ref, pn):
    for r in A[aid]['parts']:
        if r['ref'] == ref and r['partNo'] == pn:
            return r
    raise KeyError((aid, ref, pn))


# SX spokes: MSP pre-fills 1 on every SX page; per vehicle = 18 + 18 per wheel (36 nipples per wheel on the same pages; the RX pages give 18)
for aid, ref, pn in [('a_front_wheel', '13', '2R000445'), ('a_front_wheel', '14', '2R000443'),
                     ('a_rear_wheel', '19', '2R000458'), ('a_rear_wheel', '20', '2R000459')]:
    r = prow(aid, ref, pn)
    r['qty'] = 18
    r['qtyMsp'] = 1
    r['qtySource'] = 'derived'
    r['qtyNote'] = ('corrected by verify-aprilia-sx125: MSP shows 1 on all 10 SX pages, but the same pages list 36 nipples per wheel '
                    '(2R000467 front, 2R000452 rear) and two spoke part numbers, and the RX pages give 18 per spoke number. '
                    'Per vehicle = 18 of each (36 spokes per wheel). Not printed by Aprilia; derived.')

r = prow('a_front_wheel', '5', '865801')
r['verifierNote'] = ('SX applicability is only the 2018 SX E4 EMEA page; every other SX page (2019-2021 where ref 5 is listed) has 865533 '
                     '"Brake Disc Ant.D300", and 865801 is the RX front disc on both RX pages. PR2019/2021/2024, Bennetts 2018 and '
                     'Young Machine all give the SX a 300 mm disc. Treat the 2018 EMEA SX entry as a catalogue copy error; model the SX with 865533.')
r = prow('a_front_wheel', '18', '2R000463')
r['verifierNote'] = ('Listed for the 2018 SX pages (EMEA and EU) and both RX pages; 2019-2024 SX pages list 2R000442. Possibly a 2018 '
                     'supersession or the same RX copy error as ref 5; size not printed for either. Prefer 2R000442 for the SX.')
r = prow('a_clutch', '21', '847043')
r['verifierNote'] = ('3 driven plates here + 1 at ref 4 (873627 E4 / 1A007879 E5, MSP name "Bremsscheibe") = 4 driven plates, matching '
                     'SSM ENG-183 "Number of driven plates 4"; ref 3 qty 5 matches "Number of driving plates 5".')
for pn in ['1A0075210A', '1A0075210B', '1A0075210C', '1A0075210D']:
    r = prow('a_cylinder_piston', '2', pn)
    r['verifierNote'] = ('E4 SX pistons carry class suffixes A-D, while the RS/Tuono E4 SSM (ENG-214) lists piston classes M, N, O, P '
                         '(57.963-57.991 mm) and the E5 SX pistons are 1A0175050M-P. The mapping A-D -> M-P is not documented; '
                         'the SSM class diameters are therefore unconfirmed for the E4 SX piston.')

# recompute E4/E5 difference lists on a part-number basis (the build compared (ref, partNo) pairs, so a part that
# moved to another ref number between years was reported as E4-only and E5-only at the same time)
for aid, v in pj['yearDifferences']['perAssembly'].items():
    a = A[aid]
    names, e4, e5 = {}, set(), set()
    for r in a['parts']:
        if 'SX 125' not in r['models']:
            continue
        names.setdefault(r['partNo'], r['name'])
        sxv = [x for x in r['appliesTo'] if '-sx-' in x]
        if any('-e4-' in x for x in sxv):
            e4.add(r['partNo'])
        if any('-e5-' in x for x in sxv):
            e5.add(r['partNo'])
    v['sharedE4E5'] = len(e4 & e5)
    v['onlyE4'] = [f'{p} {names[p]}' for p in sorted(e4 - e5)]
    v['onlyE5'] = [f'{p} {names[p]}' for p in sorted(e5 - e4)]
pj['yearDifferences']['curated']['method'] = (
    'onlyE4/onlyE5 lists recomputed by verify-aprilia-sx125 on a part-number basis over SX variant pages only (a part counts for a '
    'generation if any SX page of that generation lists it, under any ref). Because MSP lists subsets per year a part listed only '
    'for E4 may still fit E5. Treat as indicative.')
pj['yearDifferences']['curated']['E4_to_E5_intake_exhaust'] = (
    'air box 2B004169 -> 2B007500; exhaust collector 2B004713 + silencer 2B004244 + lambda B044699 -> complete exhaust pipe 2B007781 '
    '+ silencer 2B007007 (+ muffler protection 2B008170 and silencer protection 2B008359 on the SX E5 pages; heat shield 2B004444 '
    'carries over, E4 ref 11 -> E5 ref 17)')

pj['verification'] = {
    'pass': 'verify-aprilia-sx125', 'date': '2026-12-17', 'report': 'VERIFICATION.md',
    'randomSample': {'seed': 11, 'rows': 25, 'method': 'independent regex parse of raw/msp/<variant>/<assembly>.html; partNo, ref, every '
                     'listed variant, and qty (max of data-dl-quantity, which always equals the largest option of the qty drop-down: '
                     '6669/6669 rows with a drop-down)', 'wrongRows': 0},
    'targetedRows': ['sprockets 13/62 and RX 58', 'front disc 865533/865801', 'front rim 2R000442/2R000463', 'rear wheel 3.5x17',
                     'tyres 100/80-17 and 130/70-17', 'head 1A007103/1A020310 and cams (part-use pages)', 'head bolt M8X166 x4',
                     'clutch plates 5 + 3 + 1', 'valve buckets 2.20-2.75', 'swingarm 2B004739/2B009344', 'fuel tank 2B004526/2B005696/2B007270',
                     'exhaust 2B004713/2B004244/2B007781/2B007007', 'spokes (qty corrected)'],
    'corrections': ['4 SX spoke rows qty 1 -> 18 (derived)', 'yearDifferences recomputed on part-number basis (11 inconsistent list entries removed)',
                    'verifierNote on 865801, 2R000463, clutch 847043, E4 pistons 1A0075210A-D'],
}
save('parts.json', pj)

# ---------------------------------------------------------------- colours.json
co = load('colours.json')
Y = {m['year']: m for m in co['modelYearColours']}
for yr, why in [(2018, 'Piaggio Wide June 2018: "Aprilia SX 125 is available in the graphic variations Red Fun and Black Drift, while the RX 125 '
                       'will be available in Red Fun." MSP E4 decal/saddle rows also carry "Colour:BLACK DRIFT[Black]" (2H00234x set, saddle 2R000387)'),
                (2022, 'Piaggio Wide 3 Mar 2022: SX in Red Flash, Silver Alien or Yellow Stark; RX in Red Flash or Silver Alien'),
                (2024, 'Young Machine SX125 model page (2024): ホワイトワンダー / ブラックスパイダー; Japan market only'),
                (2026, 'Young Machine 16 May 2026: タランチュラブルー new; black and white carried over')]:
    Y[yr]['verified'] = True
    Y[yr]['verification'] = REFETCH + ' - ' + why
m = Y[2023]
m['schemes'] = ['Yellow Stark (new for 2023 in Japan)', 'Silver Alien (carry-over)', 'Red Flash (carry-over)']
m['note'] = ('Japanese market. Young Machine 5 Apr 2023: "黒×赤×黄、黒×銀、黒×赤" = Yellow Stark (new), Silver Alien and Red Flash '
             '(carried over). Corrected by verify-aprilia-sx125: the earlier list had "White Wonder (late 2023)", which no source supports.')
m['verified'] = True
m['verification'] = REFETCH
Y[2024]['note'] = ('Japanese market names. EU 2024 colour list not found; MSP EU 2024 pages list the same decal sets as 2022-2023 '
                   '(three 2H0047xx sticker sets plus two 2H0059xx sets; which set is which scheme is not stated).')
for s in co['schemes']:
    if s['id'] == 'white_wonder':
        s['years'] = [2024]
        s['description'] = 'Japanese-market name (ホワイトワンダー), Young Machine 2024 model page; 2023 introduction not confirmed'
    if s['id'] in ('red_flash', 'silver_alien', 'yellow_stark'):
        s['yearsNote'] = '2022 (Piaggio Wide, EU) and 2023 (Young Machine, Japan) confirmed; 2024 inferred from identical MSP 2024 decal sets'
    if s['id'] == 'silver_speedway':
        s['reference'] = ('raw/press-piaggio/img/171485_7.jpg (MY2020 SX, black/grey/silver graphics; PR2019 lists only Red Raceway and '
                          'Silver Speedway for the SX, and this bike is not red, so Silver Speedway by elimination)')
co['verificationPass'] = {'id': 'verify-aprilia-sx125', 'date': '2026-12-17', 'report': 'VERIFICATION.md',
                          'checked': 'all 9 model-year entries (3 against saved press text, 6 re-fetched), 3 reference photos viewed, '
                                     'MSP colour annotations re-extracted'}
save('colours.json', co)
print('ok', dim['totals'], sd['totals']['all'], sd['totals']['verified'])
