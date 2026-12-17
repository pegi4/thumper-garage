#!/usr/bin/env python3
"""Corrections from the adversarial verification pass (verify-vitpilen401, 2026-12-17). Idempotent.
Run: python3 -I _scripts/adversarial_fixes.py
Evidence for every change: VERIFICATION.md (this pass) and text/adversarial-report.json.
"""
import json, os, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
TAG = '[verify 2026-12-17]'
MF = 'https://husqvarna-motorcycles.com/language-masters/en/bikefolders/2024-eicma/Husqvarna-Vitpilen-Svartpilen-Folder.pdf'
BA26_URL = 'https://azwecdnepstoragewebsiteuploads.azureedge.net/26_3402936_en_BA.pdf'

def load(f): return json.load(open(f'{ROOT}/{f}', encoding='utf-8'))
def save(f, d): json.dump(d, open(f'{ROOT}/{f}', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)

# ---------------- service-data.json ----------------
sd = load('service-data.json'); S = sd['sections']
td = S['transmission_drive']
sec = next(r for r in td if r['item'].startswith('Secondary ratio'))
sec['applies'] = 'Gen 1 (all six Gen 1 OMs + MY2018/2020/2023 fiches). For Gen 2 only OM24/OM24US/OM25 (and Svartpilen OMS24) print it - superseded, see the Gen 2 final-drive row'
sec['verification'] = ("same printed value in 6 Gen 1 owner's-manual editions; Gen 1 fiches 15T 90833029044 / 45T 95810051045 / kit 15Z/45Z agree. "
                       f"{TAG} NOT valid for Gen 2: BA26 (MY2026) prints \"Final drive 14:43\" (pdf p.134) like both MY2024 fiches")
sec['conflict'] = 'Gen 2: OM24/OM24US/OM25/OMS24 15:45 vs BA26 + MY2024 Vitpilen and Svartpilen fiches 14:43'
g2 = next(r for r in td if r['item'].startswith('Gen 2 final-drive') or r['item'].startswith('Final drive Gen 2'))
g2['item'] = 'Final drive Gen 2 (sprockets) - BA26 owner\'s manual + MY2024 Vitpilen and Svartpilen parts catalogues'
g2['printed'] = '14:43'
srcs = [s for s in g2['source'] if s.get('doc') not in ('BA26', 'C8-WCM-2024-SVA')]
srcs.append({'doc': 'BA26', 'page': 'pdf p.134 (printed 134)', 'quote': 'Final drive 14:43', 'url': BA26_URL})
srcs.append({'doc': 'C8-WCM-2024-SVA', 'page': 'rear-wheel \"rear sprocket 43T\" 96310051043; \"drivetrain kit 14Z/43Z\" SPA214G433K118B; \"SPROCKET DRIVE\" 96333029014 (same numbers as the Vitpilen)'})
g2['source'] = srcs
g2['kind'] = 'oem-manual'
g2['kindNote'] = 'BA26 = owner\'s manual (MY2026 edition, new layout); the two others are dealer reproductions of the OEM parts catalogue'
g2['verified'] = True
g2['verification'] = (f"{TAG} three OEM documents agree on 14:43 (BA26 pdf p.134; C8-WCM-2024-VIT rear-wheel ref 23/98 + countershaft ref 17; "
                      "C8-WCM-2024-SVA same part numbers). The earlier note 'contradicts BA26 15:45' was wrong: BA26 prints 14:43. "
                      "OM24/OM24US/OM25/OMS24 still print 15:45; they also carry the Gen 1 spoked-wheel note 'Hoses must be used in the tubeless "
                      "tires' on the cast-wheel Gen 2, so a Gen 1 template carry-over is the likely cause. Use 14:43 for Gen 2; owner tooth count still welcome.")
g2['conflict'] = 'OM24/OM24US/OM25/OMS24 print 15:45 (3.000); BA26 + both MY2024 fiches 14:43 (3.0714, +2.4 % overall ratio)'

mf = S['media_folder_2024']
PAGEFIX = {'Gen 2 power and torque (media folder)': 'pdf p.9', 'Gen 2 gearbox ratios unchanged vs Gen 1': 'pdf p.10',
           'Gen 2 exhaust layout': 'pdf p.10', 'Gen 2 throttle body': 'pdf p.9', 'Gen 2 airbox': 'pdf p.9',
           'Gen 2 seat height': 'pdf p.3', 'Gen 2 cylinder coating': 'pdf p.9', 'Gen 2 front disc side': 'pdf p.6',
           'Gen 2 rear disc': 'pdf p.6', 'Gen 2 fork / shock travel': 'pdf p.5', 'Gen 2 tank': 'pdf p.7'}
for r in mf:
    if r['item'] in PAGEFIX:
        for s in r['source']:
            if s.get('doc') == 'MF24' and s.get('page') != PAGEFIX[r['item']]:
                r.setdefault('pageNote', f"{TAG} page corrected from {s.get('page')} (pdftotext page split of the saved PDF)")
                s['page'] = PAGEFIX[r['item']]
if not any(r['item'].startswith('Gen 2 Vitpilen wheel design') for r in mf):
    mf.append({'item': 'Gen 2 Vitpilen wheel design', 'value': 'cast aluminium, 6 spokes, black; rims 3.00 x 17 / 4.00 x 17 (WEB25)', 'unit': None,
               'source': [{'doc': 'MF24', 'page': 'pdf p.3', 'quote': 'Cast aluminium 17" wheels with 6-spoke aero design and premium Michelin Power 6 tyres (Vitpilen 125 and Vitpilen 401)', 'url': MF},
                          {'doc': 'MF24', 'page': 'pdf p.6', 'quote': 'the 17" cast aluminium 6-spoke aero wheels'},
                          {'doc': 'WEB25', 'page': 'model page spec + text', 'quote': 'The six-spoke, 17" wheels are a design highlight of the Vitpilen 401; Wheels 3 x 17"; 4 x 17"'}],
               'kind': 'oem-brochure', 'applies': 'Gen 2 (399 cc, 2024+) Vitpilen only (Svartpilen Gen 2: spoked)', 'verified': True,
               'verification': f'{TAG} two OEM documents; MF24 p.6 also has one bullet "5-spoke aero wheels" (typo, outvoted 3:1); MY24/MY25 press photos show 6 spokes',
               'note': 'replaces the "10-spoke" wording that was in colours.json'})
rdw2 = next(r for r in S['homologation_rdw'] if r['item'].endswith('*00064*02'))
rdw2['note'] = f'{TAG} stationary noise is not single-valued in this approval: 82 dB(A) on 7 registrations, 85 dB(A) on 2 (raw/rdw re-count)'
tyr2 = next(r for r in S['wheels_tyres'] if r['item'].startswith('Tyres front / rear') and r.get('applies') == 'Gen 2')
tyr2['note'] = (f'{TAG} OM24 (pdf p.132) also prints "Hoses must be used in the tubeless tires on this vehicle" - a carry-over of the Gen 1 '
                'spoked-wheel note; the Gen 2 Vitpilen has cast wheels (MF24, WEB25, photos). BA26 drops the sentence.')
for r in S['engine_general']:
    if r['item'].startswith('Shift light RPM2'):
        r['note'] = f'{TAG} Gen 2 only. Gen 1 OMs (OM21-OM23) describe RPM1/RPM2 but print no settable range; do not use 10,000 as Gen 1 evidence'
rows = sum(len(v) for v in S.values())
sd['totals']['rows'] = rows
sd['totals']['verifiedTrue'] = sum(1 for v in S.values() for r in v if r.get('verified') is True)
sd['totals']['bySection'] = {k: len(v) for k, v in S.items()}
save('service-data.json', sd)

# ---------------- sound-exhaust.json ----------------
se = load('sound-exhaust.json'); E = se['engine']
G1, G2 = E['gen1_2018_2023'], E['gen2_2024_on']
G2['bore']['src'] = 'OM tech data: OM24 pdf p.128; OM24US pdf p.132; OM25 pdf p.128; BA26 pdf p.132 (89 mm in every Gen 1 and Gen 2 edition)'
G2['sparkPlug']['src'] = 'OM tech data: OM24 pdf p.128; OM24US pdf p.132; OM25 pdf p.128; BA26 pdf p.132'
G1['sparkPlug']['note'] = f'{TAG} OM18/OM19/OM21 print VR5NEU; OM20 "BOSCH SUPER R6 VR6NEU"; OM22/OM23 VR6NEU (later Gen 1 editions moved to the colder-numbered VR6NEU)'
G1['redlineRpm']['note'] = (f'{TAG} evidence: Gen 1 OMs print no shift-light range (the 7,000-10,000 RPM2 range is printed only in the Gen 2 OMs); '
                           'dyno run ends at ~10,160 rpm (Motorcyclist 2018); rated-power speed 9,000 rpm (RDW noise-test speed x 2)')
G1['ratedPowerRpm']['src'] = 'RDW open data stationary-noise test speed 4,500 rpm = 50 % of rated-power speed (Reg. (EU) 168/2013 / UN R41; S > 5,000 rpm rule)'
G1['throttleBody']['note'] = (f'46 mm verified (two model-year pages). {TAG} ride-by-wire confirmed by the MY2018 parts catalogue: 28511012044 '
                             '"ride by wire throttle cpl. w/o heater" and 28541001000 "body throttle assly-electronic" (handlebar-controls / throttle-body)')
fd = {'teeth': '14:43', 'ratio': round(43 / 14, 4), 'chain': '520 X-ring, 118 links (fiche: chain DID 118 roll 76910065118, kit SPA214G433K118B)'}
G2['finalDrive'] = {'v': fd, 'unit': None,
                    'src': 'BA26 pdf p.134 "Final drive 14:43"; MY2024 Vitpilen fiche rear-wheel ref 23 96310051043 "rear sprocket 43T", ref 98 SPA214G433K118B "drivetrain kit 14Z/43Z", countershaft ref 17 96333029014; MY2024 Svartpilen fiche same numbers',
                    'tag': 'oem-manual', 'verified': True,
                    'conflict': f'{TAG} OM24/OM24US/OM25 and Svartpilen OMS24 print 15:45 (likely a Gen 1 template carry-over). The first build used 15:45 and wrongly listed BA26 among the 15:45 editions.',
                    'previousValue': {'teeth': '15:45', 'ratio': 3.0}}
TYRE_C = 1.922  # m, nominal 150/60 R17 (611.8 mm OD)
def overall(primary, final):
    out = []
    for g in G2['gearRatios']['v']:
        o = primary * g['ratio'] * final
        out.append({'gear': g['gear'], 'overall': round(o, 3), 'kmh_per_1000rpm': round(1000 / o * TYRE_C * 60 / 1000, 2)})
    return out
G2['overallRatios']['v'] = overall(86 / 33, 43 / 14)
G2['overallRatios']['src'] = f'derived: primary 33:86 x gear x final 14:43 (corrected {TAG}); road speed with nominal 150/60 R17 rolling circumference 1.922 m (no tyre growth/squat)'
for blk in (G1, G2):
    for k, v in blk.items():
        if isinstance(v, dict) and isinstance(v.get('src'), str):
            v['src'] = v['src'].replace('media folder 2024 p.8 "Dell\'Orto throttle body"', 'media folder 2024 pdf p.9 "Dell\'Orto throttle body"') \
                               .replace('media folder 2024 p.8 "new intake channel', 'media folder 2024 pdf p.9 "new intake channel') \
                               .replace('(Gen 2 media folder p.8:', '(Gen 2 media folder pdf p.10:') \
                               .replace('media folder 2024 p.8 "39 Nm', 'media folder 2024 pdf p.9 "39 Nm')
txt = json.dumps(se, ensure_ascii=False)
txt = txt.replace('media folder 2024 p.8: double catalyser', 'media folder 2024 pdf p.10: double catalyser') \
         .replace('media folder 2024 p.8 + MY25 right-side press photo', 'media folder 2024 pdf p.10 + MY25 right-side press photo') \
         .replace('media folder 2024 p.8', 'media folder 2024 pdf p.9-10').replace('media folder p.8', 'media folder pdf p.10')
se = json.loads(txt)
ig1 = se['exhaust']['intake']['gen1_2018_2023']['throttleBody']
ig1['note'] = se['engine']['gen1_2018_2023']['throttleBody']['note']
# ready-to-voice single-cylinder synth parameters (proposal; field names of src/audio/physical/bikes.js BIKE_ENGINES)
se['synthParamsProposal'] = {
 'note': f'{TAG} proposal for the sound owner (src/ not edited). Field names as in src/audio/physical/bikes.js. tag per field; every estimated value carries a tolerance. Calibrate cal.* with the Engine Lab like sx125 / sm610.',
 'vit401g1': {
  'name': 'Husqvarna Vitpilen 401 (Gen 1, 2018-23)', 'cylinders': 1, 'firing': [0], 'exPorts': 1, 'exPortsPerCyl': 1,
  'bore': 89, 'stroke': 60, 'rod': 115, 'cr': 12.6,
  'valves': {'nIn': 2, 'nEx': 2, 'dIn': 36, 'dEx': 29, 'liftIn': 9.0, 'liftEx': 8.0, 'lashIn': 0.125, 'lashEx': 0.175},
  'timing': {'ivo': 15, 'ivc': 50, 'evo': 50, 'evc': 15}, 'advance': [[1680, 8], [9000, 34]],
  'idle': 1680, 'redline': 9500, 'limiter': 10200,
  'fuel': 'efi', 'throttle': {'type': 'rbw', 'bores': [46]}, 'carb': {'type': 'efi', 'boreMm': 46, 'pump': False},
  'cooling': 'liquid', 'J': 0.012, 'mRec': 0.40, 'primaryTeeth': [30, 80], 'primaryRatio': round(80 / 30, 4), 'balanceShafts': 1,
  'starter': 'electric', 'decomp': 'auto',
  'pos': {'outlet': [-0.047, 0.481, 0.15], 'outletB': None, 'intake': [0.95, 0.85, 0.0], 'engine': [0.73, 0.35, 0.0]},
  'specs': {'torqueNm': 37, 'torqueRpm': 7000, 'powerKw': 32, 'powerRpm': 9000, 'ratios': [2.6667, 1.8571, 1.4211, 1.1429, 0.9565, 0.84], 'finalDrive': {'front': 15, 'rear': 45}},
  'tags': {'bore/stroke/cr/idle/valve heads/lash/primary/ratios/final': 'oem-manual (OM18-OM23, verified)', 'rod': 'estimated 115 +-10 mm (not published)',
           'lift': 'estimated +-1 mm', 'timing': 'estimated +-10 deg (not published)', 'advance': 'estimated', 'redline': 'estimated 9,500 +-500 (no OEM redline; rated 9,000)',
           'limiter': 'estimated 10,200 +-300 (dyno pull end)', 'J': 'estimated +-40 %', 'mRec': 'estimated +-25 %', 'decomp': 'estimated (type not documented)',
           'throttle': 'oem-brochure 46 mm (WEB21/23); rbw oem fiche MY2018', 'balanceShafts': 'oem fiche balancer-shaft assembly',
           'pos': 'outlet E-photo +-0.035 m (z estimated); intake/engine estimated +-0.08 m',
           'specs': 'oem-brochure 32 kW (Euro 5; 31 kW Euro 4) / 37 Nm; rpm: rated from RDW, torque rpm secondary (dyno peak 6,880)'},
  'acceptance': {'AC1_firingHz_idle': 14.0, 'AC2': 'idle 1,680 / limiter EST 10,200', 'AC4_curve': 'text/dyno-digitised.json gen1 (rear-wheel hp; shape only, 2,750-10,000 rpm)',
                 'AC5_level': 'RDW stationary 85 dB(A) @ 4,500 (Euro 4 *00) / 82 dB(A) (*01-*03), drive-by 75'},
  'exhaustNetwork': '1 port -> header (OD <= 51 at the D54 clamp, EST 38-45; L 0.90 +-0.15 m) -> [2018-19: separate cat can + D60 clamp] -> under-engine premuffler box (x 0.42-0.97 m, EST volume 3 +-1.5 l) -> short link -> short absorptive silencer (0.34 x 0.088 m, ~2 l EST) -> outlet right, behind/above the rear axle'},
 'vit401g2': {
  'name': 'Husqvarna Vitpilen 401 (Gen 2, 2024+)', 'cylinders': 1, 'firing': [0], 'exPorts': 1, 'exPortsPerCyl': 1,
  'bore': 89, 'stroke': 64, 'rod': 115, 'cr': 12.59,
  'valves': {'nIn': 2, 'nEx': 2, 'dIn': 36, 'dEx': 29, 'liftIn': 9.0, 'liftEx': 8.0, 'lashIn': 0.125, 'lashEx': 0.175},
  'timing': {'ivo': 15, 'ivc': 50, 'evo': 50, 'evc': 15}, 'advance': [[1600, 8], [8500, 34]],
  'idle': 1600, 'redline': 9500, 'limiter': 10400,
  'fuel': 'efi', 'throttle': {'type': 'rbw', 'bores': [46]}, 'carb': {'type': 'efi', 'boreMm': 46, 'pump': False},
  'cooling': 'liquid', 'J': 0.012, 'mRec': 0.42, 'primaryTeeth': [33, 86], 'primaryRatio': round(86 / 33, 4), 'balanceShafts': 1,
  'starter': 'electric', 'decomp': 'auto',
  'pos': {'outlet': [0.354, 0.234, 0.12], 'outletB': None, 'intake': [1.05, 0.80, 0.0], 'engine': [0.71, 0.37, 0.0]},
  'specs': {'torqueNm': 39, 'torqueRpm': 7000, 'powerKw': 33, 'powerRpm': 8500, 'ratios': [2.6667, 1.8571, 1.4211, 1.1429, 0.9565, 0.84], 'finalDrive': {'front': 14, 'rear': 43}},
  'tags': {'bore/stroke/cr/idle/valve heads/lash/primary/ratios': 'oem-manual (OM24/OM25/BA26, verified)', 'final': 'oem-manual BA26 + fiche 14:43 (OM24/25 print 15:45)',
           'rod': 'estimated 115 +-10 mm', 'lift/timing/advance': 'estimated (+-1 mm, +-10 deg)', 'redline': 'estimated 9,500 +-500 (shift light settable to 10,000)',
           'limiter': 'estimated 10,400 +-300 (dyno pull end)', 'J/mRec': 'estimated +-40 % / +-25 %', 'throttle': 'oem-brochure Dell\'Orto 46 mm RBW (MF24 p.9, WEB25)',
           'pos': 'outlet E-photo +-0.035 m (z estimated); intake duct at the front per MF24 p.9 (position estimated +-0.08 m)',
           'specs': 'oem-brochure 33 kW (45 hp) / 39 Nm (MF24 p.9, WEB25, RDW 33 kW); rated rpm from RDW 4,250 x 2; torque rpm EST (dyno peak 6,670)'},
  'acceptance': {'AC1_firingHz_idle': 13.33, 'AC2': 'idle 1,600 / limiter EST 10,400', 'AC4_curve': 'text/dyno-digitised.json gen2, valid only from 5,500 rpm',
                 'AC5_level': 'RDW stationary 93 dB(A) @ 4,250 (approval *00362*00)'},
  'exhaustNetwork': '1 port -> PIPE ASSEMBLY A with cat (2 O2 sensors; L 0.75 +-0.15 m EST) -> one-piece under-engine silencer box (x 0.29-0.61 m, EST 4 +-1.5 l, matt-black cover) -> outlet low on the right ahead of the rear wheel; no end can'},
}
se['date'] = '2026-12-17'
save('sound-exhaust.json', se)

# ---------------- dimensions.json ----------------
dm = load('dimensions.json'); ents = dm['entries']
def upsert(e):
    for i, x in enumerate(ents):
        if x['key'] == e['key']: ents[i] = e; return
    ents.append(e)
rt = next(e for e in ents if e['key'] == 'rear.wheel.travel.both')
rt['note'] = f'{TAG} "both" = Gen 1 MY2018-19 (OM18/OM19) and Gen 2. Gen 1 MY2020-23 prints 142 mm: use rear.wheel.travel.gen1 for those years'
upsert({'key': 'drive.sprockets.gen1', 'component': 'final drive sprockets front/rear (teeth)', 'value': [15, 45], 'unit': 'teeth', 'gen': 'gen1',
        'source': {'type': 'oem-manual', 'url': 'https://azwecdnepstoragewebsiteuploads.azureedge.net/18_3402206_en_OM.pdf',
                   'note': 'OM18-OM23 "Secondary ratio 15:45" (OM18 pdf p.228); fiche MY2018/2020/2023 90833029044 "SPROCKET 15T", 95810051045 "Rear sprocket 45T", kit "15Z/45Z"'},
        'verified': True, 'verification': f'{TAG} 6 OMs + 3 catalogues agree'})
upsert({'key': 'drive.sprockets.gen2', 'component': 'final drive sprockets front/rear (teeth)', 'value': [14, 43], 'unit': 'teeth', 'gen': 'gen2',
        'source': {'type': 'oem-manual', 'url': BA26_URL,
                   'note': 'BA26 pdf p.134 "Final drive 14:43"; MY2024 Vitpilen + Svartpilen fiches 96333029014 drive sprocket, 96310051043 "rear sprocket 43T", kit "14Z/43Z"'},
        'verified': True, 'verification': f'{TAG} 3 OEM documents agree', 'conflict': 'OM24/OM24US/OM25/OMS24 print 15:45'})
upsert({'key': 'drive.chain.links.both', 'component': 'chain links (520 X-ring)', 'value': 118, 'unit': 'links', 'gen': 'both',
        'source': {'type': 'oem-manual', 'url': 'https://westcoastmotorcycles.com.au/partFinder/fiche/husqvarna/2024/vitpilen-401-eu/rear-wheel',
                   'note': 'fiche "chain DID 118 roll" 76910065118 (MY2018, MY2020, MY2023, MY2024); kits SPA2151453K118B / SPA214G433K118B; OM "5/8 x 1/4 (520) X-ring"'},
        'verified': True, 'verification': f'{TAG} 4 catalogues + kit names'})
upsert({'key': 'wheels.rim.gen2', 'component': 'rim size front / rear (cast aluminium, 6 spokes, black)', 'value': ['3.00x17', '4.00x17'], 'unit': 'in', 'gen': 'gen2',
        'source': {'type': 'oem-brochure', 'url': 'https://www.husqvarna-motorcycles.com/en-ee/models/naked/vitpilen/vitpilen-401-2025.html',
                   'note': 'WEB25 "Wheels 3 x 17"; 4 x 17""; spoke count: MF24 pdf p.3 and p.6 "6-spoke", WEB25 "six-spoke"'},
        'verified': False, 'verification': f'{TAG} rim widths printed in one OEM document only; spoke count 2 documents + photos'})
upsert({'key': 'wheels.rim.gen1', 'component': 'rim size front / rear (spoked, beige-gray anodised, tube type)', 'value': ['3.00x17', '4.00x17'], 'unit': 'in', 'gen': 'gen1',
        'source': {'type': 'estimated', 'url': 'https://westcoastmotorcycles.com.au/partFinder/fiche/husqvarna/2018/svartpilen-401-eu',
                   'note': 'Svartpilen 401 MY2018 fiche "Front wheel 3x17" cmpl." 2850900104401A / "Rear wheel 4x17"" 2851000104401A (sibling, same hub/spoke family); no Vitpilen document prints the rim width'},
        'verified': False, 'verification': f'{TAG} sibling value; same tyre sizes 110/70-17 and 150/60-17 on both', 'tol': 0.5})
dm['totals']['entries'] = len(ents)
dm['totals']['verifiedTrue'] = sum(1 for e in ents if e.get('verified') is True)
dm['totals']['verifiedFalse'] = sum(1 for e in ents if e.get('verified') is False)
bt = {}
for e in ents: bt[e['source']['type']] = bt.get(e['source']['type'], 0) + 1
dm['totals']['bySourceType'] = bt
save('dimensions.json', dm)

# ---------------- colours.json ----------------
co = load('colours.json')
for s in co['modelYearColours']:
    if s['generation'] == 2:
        s['description'] = s['description'].replace('black cast 10-spoke wheels', 'black cast 6-spoke wheels')
        if 'radiator' not in s['description']:
            s['description'] += '; radiator side covers (shrouds) blue-black "moonshine" CCB with decal (A61735031000CCB / A61735032000CCB)'
        s['years'] = '2024-2025 (2026 assumed: no 2026 catalogue, photo or colour text was read)'
        if TAG not in s['verification']:
            s['verification'] = s['verification'] + f'; {TAG} wheel spoke count corrected 10 -> 6 (MF24 pdf p.3/p.6, WEB25); 2026 not evidenced'
    if s['years'] == '2020-2021':
        s['description'] = s['description'].replace('and silver gloss tank top cover', 'and adventure-silver-gloss ignition-lock cover 28108057000BG')
        s['note'] = (f'{TAG} 28108057000BG ("HUSKVERNA COVER TOP-ADVENT.SILVER GLOSS", tank-seat ref 16) has the same base number as the MY2023 '
                     '"Ignition lock cover" 28108057000BH and the same ref as the MY2018 "Cover, ignition lock" 28508057000ABB: it is the ignition-lock cover, not a tank top cover. '
                     'MY2021 catalogue not fetched; MY21 left press photo shows the same silver/bronze scheme')
for c in co['colourCodes']:
    if c['code'] == 'CCA':
        c['name'] = 'blue-black "moonshine" family (Svartpilen; name printed only in the MY2024 Svartpilen fiche "BLK BLUE MSHINE" A61708041000CCA)'
        if TAG not in c['nameSource']: c['nameSource'] = c['nameSource'] + f'; {TAG} name from MY2024 Svartpilen fiche (same suffix), inference for MY2018'
    if c['code'] == 'BG':
        if TAG not in c['nameSource']: c['nameSource'] = c['nameSource'] + f' - {TAG} the part is the ignition-lock cover (same base number as MY2023 "Ignition lock cover" 28108057000BH)'
    if c['code'] == 'CCB':
        if TAG not in c['nameSource']: c['nameSource'] = c['nameSource'] + f'; {TAG} also Gen 2 Vitpilen radiator covers A61735031000CCB / A61735032000CCB'
    if c['code'] == 'C1':
        c['note'] = (f'{TAG} the Gen 2 swing arm 96304030000C1 is named "KIT SWING ARM ASSLY D-390 EL ORG" in the dealer catalogue (KTM 390 Duke naming of a shared '
                     'part). Do NOT take a colour from that name: MY24 swing-arm detail photo and MY25 right photo show a black swing arm.')
save('colours.json', co)

# ---------------- parts.json ----------------
pj = load('parts.json')
for a in pj['assemblies']:
    for it in a['items']:
        if it['partNo'] == '96304030000C1':
            it['partNoNote'] = (f'{TAG} catalogue name refers to the KTM 390 Duke ("D-390 EL ORG"); shared part. Vitpilen Gen 2 press photos show a black '
                                'swing arm - use the photo colour, not the name')
        if it['partNo'] in ('96310051043', '96333029014', 'SPA214G433K118B'):
            it['partNoNote'] = f'{TAG} Gen 2 final drive 14:43 confirmed by BA26 pdf p.134 (OM24/OM25 print 15:45)'
pj['verification']['adversarialPass'] = {'date': '2026-12-17', 'script': '_scripts/adversarial_verify.py (html.parser, third independent parser)',
    'rowsRefAndPartNoFound': '2681/2681', 'rowsCheckedNameAndQty': '49 (24 random seed 401 + 25 targeted: exhaust, sprockets, wheels, colour parts, frames)',
    'result': 'all 49 match ref, part number, name and # On Img', 'report': 'text/adversarial-report.json'}
save('parts.json', pj)
print('fixes applied')
