#!/usr/bin/env python3
"""Adversarial verification pass for the Vitpilen 401 research files (independent of the build parsers).
Run: python3 -I _scripts/verify_update.py   -> text/verify-report.json (+ summary on stdout)
Checks:
 1. all JSON outputs load
 2. key numbers re-read with fresh regexes from the raw OM text layers (not via om_parse.py)
 3. every parts.json row re-parsed from the saved HTML with a different regex (tags split on '<td')
 4. RDW figures recomputed from raw/rdw/*.json
 5. dyno curves: P(hp) vs T(lb-ft) x rpm / 5252 consistency
 6. LeoVince weights / dB re-read from saved pages; brochure quotes re-found
"""
import glob, html, json, os, re
ROOT = '/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401'
R = {'json': {}, 'om': [], 'parts': {}, 'rdw': [], 'dyno': {}, 'aftermarket': [], 'brochure': []}

# 1
for f in ['service-data.json', 'parts.json', 'dimensions.json', 'colours.json', 'sound-exhaust.json']:
    try:
        json.load(open(f'{ROOT}/{f}', encoding='utf-8')); R['json'][f] = 'ok'
    except Exception as e:
        R['json'][f] = f'FAIL {e}'

# 2 fresh OM regexes
def txt(doc):
    return open(f'{ROOT}/text/{doc}.txt', encoding='utf-8').read()
CHECKS = [  # (doc, label, regex, expected)
 ('18_3402206_en_OM', 'bore', r'Bore\s+(\d+) mm', '89'), ('18_3402206_en_OM', 'stroke', r'Stroke\s+(\d+) mm', '60'),
 ('18_3402206_en_OM', 'displacement', r'Displacement\s+(\d+) cm', '373'), ('18_3402206_en_OM', 'primary', r'Primary transmission\s+(\d+:\d+)', '30:80'),
 ('18_3402206_en_OM', 'idle', r'Idle speed\s+([\d,]+ ± \d+) rpm', '1,680 ± 50'), ('18_3402206_en_OM', 'secondary', r'Secondary ratio\s+(\d+:\d+)', '15:45'),
 ('18_3402206_en_OM', '1st gear', r'1st gear\s+(\d+:\d+)', '12:32'), ('18_3402206_en_OM', '6th gear', r'6th gear\s+(\d+:\d+)', '25:21'),
 ('18_3402206_en_OM', 'head angle', r'Steering head angle\s+([\d.]+)°', '65'), ('18_3402206_en_OM', 'wheelbase', r'Wheelbase\s+([\d,]+ ± [\d.]+) mm', '1,357 ± 15.5'),
 ('18_3402206_en_OM', 'compression', r'Compression ratio\s+([\d.]+):1', '12.6'), ('18_3402206_en_OM', 'tank', r'Total fuel tank capacity,\s+approx\.\s+([\d.]+) l', '9.5'),
 ('23_3402689_en_OM', 'compression 2023', r'Compression ratio\s+([\d.]+):1', '12.54'), ('21_3402476_en_OM', 'compression 2021', r'Compression ratio\s+([\d.]+):1', '12.4'),
 ('24_3402764_en_OM', 'bore', r'(?:Bore|Hole)\s+(\d+) mm', '89'), ('24_3402764_en_OM', 'stroke', r'Stroke\s+(\d+) mm', '64'),
 ('24_3402764_en_OM', 'displacement', r'Displacement\s+(\d+) cm', '398'), ('24_3402764_en_OM', 'primary', r'Primary transmission\s+(\d+:\d+)', '33:86'),
 ('24_3402764_en_OM', 'idle', r'(?i)idle speed\s+([\d,]+ ± \d+) rpm', '1,600 ± 50'), ('24_3402764_en_OM', 'secondary', r'Secondary ratio\s+(\d+:\d+)', '15:45'),
 ('24_3402764_en_OM', 'compression', r'Compression ratio\s+([\d.]+):1', '12.59'), ('24_3402764_en_OM', 'head angle', r'Steering head angle\s+([\d.]+)°', '66'),
 ('24_3402764_en_OM', 'wheelbase', r'Wheelbase\s+([\d,]+ ± [\d.]+) mm', '1,368 ± 15.5'), ('24_3402764_en_OM', 'tank', r'Total fuel tank capacity,\s+approx\.\s+([\d.]+) l', '13'),
 ('24_3402764_en_OM', '1st gear', r'1st gear\s+(\d+:\d+)', '12:32'), ('24_3402764_en_OM', '6th gear', r'6th gear\s+(\d+:\d+)', '25:21'),
 ('25_3402857_en_OM', 'fork length', r'Fork length\s+(\d+) mm', '753'), ('18_3402206_en_OM', 'fork length', r'Fork length\s+(\d+) mm', '744'),
 ('18_3402208_en_OM', 'Svartpilen tyre', r'(Pirelli SCORPION RALLY STR)', 'Pirelli SCORPION RALLY STR'),
]
for doc, lab, rx, exp in CHECKS:
    m = re.search(rx, txt(doc))
    got = m.group(1) if m else None
    R['om'].append({'doc': doc, 'item': lab, 'expected': exp, 'found': got, 'ok': got == exp})

# 3 parts re-parse
PJ = json.load(open(f'{ROOT}/parts.json', encoding='utf-8'))
def reparse(path):
    s = open(path, encoding='utf-8', errors='replace').read()
    s = s.split('id="partlist"', 1)[1].split('</table>', 1)[0]
    out = []
    for tr in re.split(r'<tr ', s)[1:]:
        dp = re.match(r'data-line="\d+" data-part="[^/"]*/([^"]+)"', tr)   # the row's data-part attribute (independent of the cells)
        cells = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', c.split('>', 1)[1] if '>' in c else c))).strip() for c in tr.split('<td')[1:]]
        if dp and len(cells) >= 5:
            out.append((cells[0], dp.group(1), cells[2]))
    return out
tot = ok = 0; bad = []
for a in PJ['assemblies']:
    raw = os.path.join(ROOT, a['items'][0]['src']['raw']) if a['items'] else None
    if not raw: continue
    rows = set(reparse(raw))
    for i in a['items']:
        tot += 1
        if any(r[0] == i['ref'] and r[1] == i['partNo'] for r in rows):
            ok += 1
        else:
            bad.append(i['id'])
R['parts'] = {'rowsChecked': tot, 'rowsFoundIndependently': ok, 'notFound': bad[:50]}

# 4 RDW
veh = json.load(open(f'{ROOT}/raw/rdw/voertuigen-pilen.json'))
fuel = {b['kenteken']: b for b in json.load(open(f'{ROOT}/raw/rdw/brandstof-401.json'))}
for ta in ['e1*168/2013*00064*00', 'e1*168/2013*00064*03', 'e1*168/2013*00362*00']:
    vs = [v for v in veh if v.get('typegoedkeuringsnummer') == ta and 'VITPILEN 401' in (v.get('handelsbenaming') or '')]
    rpm = sorted({fuel[v['kenteken']].get('toerental_geluidsniveau') for v in vs if v['kenteken'] in fuel})
    kw = sorted({fuel[v['kenteken']].get('nettomaximumvermogen') for v in vs if v['kenteken'] in fuel})
    db = sorted({fuel[v['kenteken']].get('geluidsniveau_stationair') for v in vs if v['kenteken'] in fuel})
    wb = sorted({v.get('wielbasis') for v in vs})
    R['rdw'].append({'typeApproval': ta, 'n': len(vs), 'noiseRpm': rpm, 'kW': kw, 'stationary_dB': db, 'wheelbase_cm': wb})

# 5 dyno
DY = json.load(open(f'{ROOT}/text/dyno-digitised.json'))
for k, d in DY.items():
    P = dict(d['power']['samples250rpm']); T = dict(d['torque']['samples250rpm'])
    errs = [(r, round(100 * (T[r] * r / 5252 - P[r]) / P[r], 1)) for r in sorted(set(P) & set(T))]
    R['dyno'][k] = {'pctErr_T_vs_P': errs, 'maxAbsErrAbove5500': max(abs(e) for r, e in errs if r >= 5500)}

# 6 aftermarket + brochure
for f, pats in [('lv-1811-4086*', ['3.62 lb', '-0.90 lb vs the OEM', '85.50 dB(A) @ 4500 rpm with dB-Killer', '88.50 dB(A) @ 4500 rpm without dB-Killer', 'AISI 304']),
                ('lv-1811-4087*', ['2.84 lb', '-1.68 lb vs the OEM', '96.80 dB(A) @ 4500 rpm']),
                ('lv-1811-4089*', ['1.98 lb', '-2.54 lb vs the OEM', '93.00 dB(A) @ 4500 rpm', 'Titanium Grade 1']),
                ('lv-1811-4135*', ['2.43 lb', '-2.09 lb vs the OEM', '96.80 dB(A)']),
                ('lv-1812-0531*', ['2.27 lb', '-3.33 lb vs the OEM'])]:
    t = open(glob.glob(f'{ROOT}/raw/exhaust-pages/{f}.txt')[0], encoding='utf-8').read()
    for p in pats:
        R['aftermarket'].append({'file': f, 'quote': p, 'found': p in t})
br = re.sub(r'\s+', ' ', open(f'{ROOT}/text/brochure2024-eicma-folder.txt', encoding='utf-8').read())
for q in ['39 Nm of torque', 'peak horsepower of 45 hp', 'keeps the same ratios as in the previous generation', 'front brake disc has been moved to the right',
          'double catalyser', 'under-engine silencer', 'draws air from the front of the motorcycle', '13l fuel tank', '820 mm']:
    R['brochure'].append({'quote': q, 'found': q.lower() in br.lower()})

json.dump(R, open(f'{ROOT}/text/verify-report.json', 'w'), indent=1, ensure_ascii=False)
print('json', R['json'])
print('om', sum(c['ok'] for c in R['om']), '/', len(R['om']), [c for c in R['om'] if not c['ok']])
print('parts', {k: (v if not isinstance(v, list) else len(v)) for k, v in R['parts'].items()})
print('rdw', R['rdw'])
print('dyno', {k: v['maxAbsErrAbove5500'] for k, v in R['dyno'].items()})
print('aftermarket', sum(c['found'] for c in R['aftermarket']), '/', len(R['aftermarket']), [c for c in R['aftermarket'] if not c['found']])
print('brochure', sum(c['found'] for c in R['brochure']), '/', len(R['brochure']), [c for c in R['brochure'] if not c['found']])
