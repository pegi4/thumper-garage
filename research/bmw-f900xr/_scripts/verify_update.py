"""Adversarial verification pass (verify-bmw-f900xr, 2026-12-17): corrections and verification marks.

Idempotent. Run: python3 -I verify_update.py <bike-dir>
Reads/writes only the JSON files of this folder; executes nothing from raw/.
Findings and methods are documented in VERIFICATION.md.
"""
import json, math, os, sys

B = sys.argv[1]
TAG = 'verify pass 2026-12-17'


def load(n):
    with open(os.path.join(B, n), encoding='utf-8') as f:
        return json.load(f)


def save(n, d):
    with open(os.path.join(B, n), 'w', encoding='utf-8') as f:
        json.dump(d, f, indent=1, ensure_ascii=False)
        f.write('\n')


# ---------------------------------------------------------------- dimensions
D = load('dimensions.json')
E = {e['key']: e for e in D['entries']}


def upsert(entry):
    if entry['key'] in E:
        E[entry['key']].clear()
        E[entry['key']].update(entry)
    else:
        D['entries'].append(entry)
        E[entry['key']] = entry


# 1. head angle 60.5: quote correct, value physically inconsistent with BMW's own offset/trail
e = E['chassis.head_angle_2020_24']
e['verified'] = True
e['verification'] = ('quote re-found on PK2019 pdf p.38 and in the p.15 table (F 900 R and XR both 60.5) [' + TAG + ']. '
                     'VALUE DISPUTED: with BMW\'s own offsets/trails (R 23 mm/114.3 mm, XR 31 mm/105.2 mm) and the nominal 120/70 ZR17 '
                     'radius both bikes solve to a head angle of 65.0 deg, not 60.5; both studio photos show the fork front edge at ~24 deg '
                     'from vertical; PK2024 gives 64. Treat 60.5 as a press-kit error or a different convention. Do not model with it; '
                     'use chassis.head_angle_model.')
e['modellingUse'] = 'do not use; see chassis.head_angle_model'

e = E['chassis.head_angle_2025']
e['verification'] = ('quote re-found on PK2024 pdf p.18 [' + TAG + ']; the same value (64 deg, trail 105 mm) is on 1000ps.com and '
                     'motorradundreisen.de for MY2025-27 (fetched 2026-12-17). Consistent with the photo (fork ~24-25.6 deg from vertical).')

# 2. photo fork angle: re-measured
upsert({
    'key': 'chassis.fork_angle_photo_2025',
    'component': 'chassis',
    'value': 65.2,
    'unit': 'deg',
    'source': {'type': 'estimated', 'url': None,
               'note': 'P90579160 (2025, RH): front edge of the RH fork outer tube against the white background, image rows 1413-1553, '
                       '24.0 deg from vertical (two sub-windows both 24.0); front edge of the RH fork leg against the red mudguard, '
                       'rows 1613-1812, 25.6 deg (residual sd 0.35 px). Mean 24.8 deg from vertical = 65.2 deg from horizontal. '
                       'Cross-check on P90373128 (2020, gold tube): front edge 23.8-24.3 deg (sd 0.3 px).'},
    'verified': False,
    'verification': ('re-measured in ' + TAG + '. The earlier value 62.4 deg (27.6 deg from vertical, rows 1455-1545) was NOT '
                     'reproduced on either photo. Tube taper and render perspective not modelled -> tol 1.5 deg.'),
    'tol': 1.5,
})

R = 299.9


def trail(eps_deg, d):
    r = math.radians(90 - eps_deg)
    return (R * math.sin(r) - d) / math.cos(r)


def eps_for(d, t):
    lo, hi = 55.0, 75.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if trail(mid, d) > t:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


for name, d, t in (('xr2019', 31, 105.2), ('r2019', 23, 114.3)):
    upsert({
        'key': 'chassis.geometry_check.head_angle_for_%s_offset_trail' % name,
        'component': 'chassis',
        'value': round(eps_for(d, t), 1),
        'unit': 'deg',
        'source': {'type': 'derived', 'url': None,
                   'note': 'head angle (from horizontal) that makes PK2019 offset %d mm give PK2019 trail %.1f mm with R = %.1f mm '
                           '(nominal 120/70 ZR17): solve t = (R cos(eps) - d)/sin(eps)' % (d, t, R)},
        'verified': True,
        'verification': 'computed by _scripts/verify_update.py [' + TAG + ']',
    })
upsert({
    'key': 'chassis.geometry_check.trail_at_60.5_offset31',
    'component': 'chassis',
    'value': round(trail(60.5, 31), 1),
    'unit': 'mm',
    'source': {'type': 'derived', 'url': None,
               'note': 'trail implied by PK2019 head angle 60.5 deg and offset 31 mm, R = 299.9 mm; BMW states 105.2 mm'},
    'verified': True,
    'verification': 'computed by _scripts/verify_update.py [' + TAG + ']',
})
upsert({
    'key': 'chassis.head_angle_model',
    'component': 'chassis',
    'value': 65.0,
    'unit': 'deg',
    'source': {'type': 'derived', 'url': None,
               'note': 'modelling value for BOTH generations: PK2019 offset/trail pairs of F 900 R and XR both solve to 65.0 deg; '
                       'photos 2020 and 2025 give 64.4-66.0 deg; PK2024 states 64 deg. With offset 31 mm this gives 105.7 mm trail '
                       '(BMW: 105.2 / 105). PK2019 60.5 deg rejected.'},
    'verified': False,
    'verification': 'derived in ' + TAG + '; no BMW drawing available',
    'tol': 1.0,
})

e = E['chassis.geometry_check.offset_for_trail105_at_62.4']
e['verification'] = ('computed by build_dimensions.py; arithmetic re-checked [' + TAG + ']. NOTE: the 62.4 deg photo angle in the '
                     'source note was not reproduced (re-measured ~65 deg, see chassis.fork_angle_photo_2025)')

# 3. wheelbase
e = E['chassis.wheelbase_photo_2025']
e['verification'] = ('circle fits sd < 1 px. ' + TAG + ': tyre-to-tyre length on the same scale is 2146 mm vs RM 2160 mm '
                     '(-0.65 %); rescaled to 2160 the wheelbase would be 1541 mm. Photo range 1531-1541 supports PK2024 1535, not 1523.')
e = E['chassis.wheelbase_secondary_2025']
e['verified'] = False
e['verification'] = ('page re-fetched 2026-12-17: "1.523 mm" for MY2025-2027 and "1.521 mm" for MY2020-2024 (also 60,5 deg / 105 mm '
                     'for 2020-24, 64 deg / 105 mm for 2025+). Conflicts with PK2024 1535 (also 1000ps.com 1535; motorcyclespecs.co.za '
                     '1534) and with the photo. Do not use.')
e = E['chassis.wheelbase_2025']
e['verification'] = ('quote re-found on PK2024 pdf p.18 [' + TAG + ']. Best-supported 2025+ value: matches 1000ps.com (1535), '
                     'motorcyclespecs.co.za (1534) and the photo (1531-1541).')

# 4. 775 mm seat: meaning changed in 2025
e = E['vehicle.seat_height_lowered']
e['source']['note'] = ('RM-0K21-1119 pdf p.229: "with low-slungOE 775 mm, without rider, at DIN unladen weight" (2020-24: lowered '
                       'suspension with standard seat). RM-0R01-1124 pdf p.235: 775 mm is listed for "with low-slungOE with seat, lowOE" '
                       '(2025+: lowered suspension AND low seat)')
e['verification'] = 'both quotes re-read on the cited pages [' + TAG + ']; applicability corrected'

# 5. engine-curve applicability
for k, e in E.items():
    if k.startswith('engine.curve_'):
        e['applies'] = 'MY2020-2024 (A24A09A, 77 kW/92 Nm). MY2025+ has 93 Nm @ 6750 rpm (RM 0R01): curve not published'
        if TAG not in e['verification']:
            e['verification'] += '; spot-read off pages/presskit2019-EN-p36 at 3000/6000/6500/9000 rpm within 0.5 Nm/0.4 kW, P = T*omega holds within 0.4 kW [' + TAG + ']'

# 6. fiche-inferred engine sizes: add interpretation caveat
for k in ('engine.main_bearing_journal', 'engine.big_end_journal', 'engine.balancer_bearing', 'wheel.front_bearing'):
    e = E[k]
    if TAG not in e['verification']:
        e['verification'] = ('catalogue size string re-found in parts.json / cached dealer HTML [' + TAG + ']. The journal/axle '
                             'diameter is an interpretation of the shell/bearing size code, not a stated dimension.')

# 7. general re-verification marks
CHECKED = ['vehicle.length', 'vehicle.seat_height_2020_24', 'vehicle.seat_height_2025', 'vehicle.mass_kerb_2020_24',
           'vehicle.mass_kerb_2025', 'vehicle.wheel_load_front', 'vehicle.wheel_load_rear', 'vehicle.gvw', 'fuel.tank_capacity',
           'chassis.wheelbase_2020_24', 'chassis.fork_offset_2020_24', 'chassis.trail_2020_24', 'chassis.trail_2025',
           'chassis.travel_front', 'chassis.travel_rear', 'fork.tube_diameter', 'wheel.front_rim', 'wheel.rear_rim', 'tyre.front',
           'tyre.rear', 'brake.front_disc_od', 'brake.rear_disc_od', 'engine.bore', 'engine.stroke', 'engine.displacement',
           'engine.compression_ratio', 'engine.valve_inlet', 'engine.valve_exhaust', 'engine.throttle_diameter',
           'engine.crankpin_offset', 'engine.firing_interval', 'engine.rpm_max_2020_24', 'engine.rpm_max_2025', 'engine.rpm_idle',
           'drive.primary_ratio', 'drive.gear_1', 'drive.gear_2', 'drive.gear_3', 'drive.gear_4', 'drive.gear_5', 'drive.gear_6',
           'drive.final_sprockets', 'drive.chain_links', 'exhaust.manifold_clamp', 'intake.airbox_clamp']
for k in CHECKED:
    e = E[k]
    e['adversarialCheck'] = TAG + ': value re-read in the cited document page (pdftotext -raw per page, or live dealer page for fiche rows)'

E['drive.chain_links']['adversarialCheck'] = TAG + ': live page bobsmotorcycles.com .../33/33_2083/ re-fetched: "Chain 122", "M Endurance chain 122GL", "Sprocket Z=44"'
E['vehicle.mass_kerb_2020_24']['adversarialCheck'] += '; 112 + 107 = 219 kg wheel-load sum checks'

vt = sum(1 for e in D['entries'] if e.get('verified') is True)
vf = sum(1 for e in D['entries'] if e.get('verified') is False)
by = {}
for e in D['entries']:
    t = e['source'].get('type')
    by[t] = by.get(t, 0) + 1
D['totals'] = {'entries': len(D['entries']), 'byType': by, 'verified': vt, 'verifiedFalse': vf,
               'withTol': sum(1 for e in D['entries'] if 'tol' in e),
               'adversarialChecked': sum(1 for e in D['entries'] if 'adversarialCheck' in e)}
note = ('Chassis geometry (' + TAG + '): model with head angle 65 +/-1 deg (chassis.head_angle_model), offset 31 mm, trail 105 mm '
        'for both generations; wheelbase 1521 (2020-24) and 1535 (2025+). PK2019 60.5 deg is rejected (see VERIFICATION.md).')
D['notes'] = [n for n in D['notes'] if not n.startswith('Chassis geometry: BMW numbers conflict')]
D['notes'] = [n for n in D['notes'] if not n.startswith('Chassis geometry (' + TAG)] + [note]
save('dimensions.json', D)

# ---------------------------------------------------------------- service data
S = load('service-data.json')
n = 0
for sec, rows in S['sections'].items():
    for r in rows:
        n += 1
        r['adversarialCheck'] = (TAG + ': quote independently re-found on the cited PDF page with pdftotext -raw '
                                 '(whitespace/soft-hyphen normalised)')
        it = r['item']
        if it == 'Wheels 2025 lighter':
            r['value'] = 'approx. 1.8 kg lighter than the 2020-24 wheels'
            r['valueNote'] = ('corrected in ' + TAG + ': the earlier text "(from S 1000 R per US press)" has no source in this '
                              'folder and was removed')
        if it == 'Battery (2025+)':
            r['valueNote'] = ('"12 V" and "AGM" are in the same RM table; "0.8 kg lighter" is from PK2024 ("New battery, approx. '
                              '0.8 kg lighter"), not from the RM')
        if it == 'Steering head angle (2019 kit)':
            r['valueNote'] = ('quote correct but value disputed: BMW offset/trail data and both studio photos give ~65 deg; '
                              'see dimensions.json chassis.head_angle_model and VERIFICATION.md')
        if it.startswith('Wheelbase (2024 kit)'):
            r['valueNote'] = 'secondary sources: 1000ps.com 1535, motorcyclespecs.co.za 1534, motorradundreisen.de 1523; photo 1531-1541'
        if it in ('Running-in check', 'Valve clearance check', 'Spark plugs replace', 'Air filter element replace',
                  'Fork oil change'):
            r['adversarialCheck'] = (TAG + ': interval read from the chart image pages/rm0623-p245_maintenance-schedule-251.png '
                                     '(text layer holds only the legend): running-in 500-1200 km; items 4-6 at 20/40/60/80/100 '
                                     'thousand km; item 7 at 30/60/90 thousand km')
S['adversarialVerification'] = {
    'pass': TAG,
    'rowsRequoted': n,
    'rowsQuoteOnCitedPage': n,
    'note': '185 exact matches; 3 differ only by a line-break hyphen ("ex-changer", "en-gine"). Values cross-read against '
            'the quote for all rows; corrections: 1 unsupported annotation removed (Wheels 2025 lighter). Head angle 60.5 '
            'flagged as disputed.',
}
save('service-data.json', S)

# ---------------------------------------------------------------- colours
C = load('colours.json')
for r in C['modelYearColours']:
    if r.get('code') == 'YNB5':
        r['year'] = 'MY2020-2023 (11/2019 to about 07/2023)'
        r['yearCorrection'] = (TAG + ': was "MY2020-2021". The MY2024 release (T0422235EN) says "Version Basic: Lightwhite uni 2. '
                               'Lightwhite uni no longer available", so Lightwhite uni stayed the basic colour until MY2024; '
                               'MODELING-SHEET already listed it for 2022 and 2023.')
    if r.get('variant') == 'Sport' and r.get('year', '').startswith('MY2025'):
        r['photoCheck'] = (TAG + ': P90579158 viewed: white/blue bodywork, red wheels, gold-coloured fork outer tubes, '
                           'blue engine spoiler. Fork colour not stated in PK2024.')
C['adversarialVerification'] = {
    'pass': TAG,
    'paintCodeTitles': 'all 11 group-51 painted-parts diagram titles re-read from parts.json (8 in 2020-24, 3 in 2025+)',
    'perPartAllocation': '84/84 rows match a parts.json row with the same catalogue, P/N and colour supplement',
    'corrections': ['YNB5 year range MY2020-2021 -> MY2020-2023'],
}
save('colours.json', C)

# ---------------------------------------------------------------- parts
P = load('parts.json')
P['verification']['adversarial'] = {
    'pass': TAG,
    'method': ('independent HTML parser (not build_parts.py) over the cached dealer pages: ref, P/N, name, supplement and '
               'required qty compared for 20 rows drawn with seed 20261217 plus 12 chosen rows (con-rod bolt, muffler, clamp '
               'D=53, chain 122, sprocket Z=44, in both catalogues); 15 rows of 33_2083 (0K21) re-fetched live from '
               'bobsmotorcycles.com on 2026-12-17'),
    'rowsChecked': 32,
    'rowsConfirmed': 32,
    'liveRowsConfirmed': 15,
    'notes': ['2 rows (77_1046 handlebar extension, 11_6703 adjusting plate 2,26 MM) have an empty required qty on the dealer '
              'page; parts.json stores null, which is correct',
              'bobsbmw.com URLs now 301-redirect to bobsmotorcycles.com (sourceUrl fields already use the new host)'],
}
save('parts.json', P)
print('ok', len(D['entries']), n)
