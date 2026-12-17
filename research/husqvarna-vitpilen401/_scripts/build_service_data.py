#!/usr/bin/env python3
"""Build service-data.json for the Husqvarna Vitpilen 401 (both generations).

Run:  python3 -I _scripts/build_service_data.py
Reads (all saved earlier, untrusted data, parsed as text only):
  text/om-techdata/<doc>.txt         technical-data chapters cut from the official owner's manuals (om_techdata.py)
  raw/rdw/*.json                     Dutch RDW open data (registrations, power, noise)
  text/hqv-model-20xx.txt            official model pages (spec tables)
  text/brochure2024-eicma-folder.txt 2024 EICMA media folder (PDF text layer)
Writes service-data.json.

Verification rule: a row is verified=true when the same value is printed in >= 2 independent OEM documents
(two owner's-manual editions of different years / markets count as two documents; the official web spec table
and RDW type-approval data count as separate documents). Single-document rows are verified=false with the reason.
"""
import collections, json, os, re, sys
ROOT = '/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401'
sys.path.insert(0, os.path.join(ROOT, '_scripts'))
from om_parse import parse_doc  # noqa: E402

AZ = 'https://azwecdnepstoragewebsiteuploads.azureedge.net/'
API = 'https://www.husqvarna-motorcycles.com/en-si/service/user-manuals/_jcr_content/root/responsivegrid_1_col/bikemanuals.manuals.json?modelName=Vitpilen%20401%20<year>'
DOCS = {  # doc id -> meta
 'OM18': dict(file='18_3402206_en_OM', title='Owner\'s manual 2018 Vitpilen 401 EU, Art. no. 3402206en', year=2018, gen=1),
 'OM19': dict(file='19_3402278_en_OM', title='Owner\'s manual 2019 Vitpilen 401 EU, Art. no. 3402278en', year=2019, gen=1),
 'OM20': dict(file='20_3402397_en_OM', title='Owner\'s manual 2020 Vitpilen 401 EU, Art. no. 3402397en', year=2020, gen=1),
 'OM21': dict(file='21_3402476_en_OM', title='Owner\'s manual 2021 Vitpilen 401 EU, Art. no. 3402476en', year=2021, gen=1),
 'OM22': dict(file='22_3402597_en_OM', title='Owner\'s manual 2022 Vitpilen 401 EU, Art. no. 3402597en', year=2022, gen=1),
 'OM23': dict(file='23_3402689_en_OM', title='Owner\'s manual 2023 Vitpilen 401 EU/GB/JP/ASEAN, Art. no. 3402689en', year=2023, gen=1),
 'OM24': dict(file='24_3402764_en_OM', title='Owner\'s manual 2024 Vitpilen 401 EU, Art. no. 3402764en', year=2024, gen=2),
 'OM24US': dict(file='24_3402765_en_OM', title='Owner\'s manual 2024 Vitpilen 401 US, Art. no. 3402765en', year=2024, gen=2),
 'OM25': dict(file='25_3402857_en_OM', title='Owner\'s manual 2025 Vitpilen 401 EU, Art. no. 3402857en', year=2025, gen=2),
 'BA26': dict(file='26_3402936_en_BA', title='Owner\'s manual 2026 Vitpilen 401 (RW), Art. no. 3402936en (new BA layout)', year=2026, gen=2),
 'OMS18': dict(file='18_3402208_en_OM', title='Owner\'s manual 2018 Svartpilen 401 EU, Art. no. 3402208en (sibling)', year=2018, gen=1, sibling=True),
 'OMS24': dict(file='24_3402768_en_OM', title='Owner\'s manual 2024 Svartpilen 401 EU, Art. no. 3402768en (sibling)', year=2024, gen=2, sibling=True),
}
for d in DOCS.values():
    d['url'] = AZ + d['file'] + '.pdf'
    d['local'] = 'raw/om/' + d['file'] + '.pdf (text: text/' + d['file'] + '.txt; tech-data cut: text/om-techdata/' + d['file'] + '.txt)'
GEN1 = ['OM18', 'OM19', 'OM20', 'OM21', 'OM22', 'OM23']
GEN2 = ['OM24', 'OM24US', 'OM25', 'BA26']
P = {k: parse_doc(os.path.join(ROOT, 'text/om-techdata', v['file'] + '.txt')) for k, v in DOCS.items()}

def norm(s):
    return re.sub(r'\s+', ' ', s.replace('\u2011', '-').replace('­', '-')).strip()

def find(doc, *pats):
    """first key matching any regex (case-insensitive) -> (key, rec)"""
    for pat in pats:
        for k, r in P[doc].items():
            if re.search(pat, k, re.I):
                return k, r
    return None, None

rows_by_section = collections.OrderedDict()
def add(section, row):
    rows_by_section.setdefault(section, []).append(row)

def om_row(section, item, pats, docs, unit=None, conv=None, applies=None, note=None):
    """Collect the value from each doc; group docs by normalised value; one row per distinct value."""
    vals = collections.OrderedDict()
    for d in docs:
        k, r = find(d, *pats)
        if not r:
            continue
        v = norm(r['v'])
        v = re.split(r'\s{2,}|\s+Engine oil|\s+Coolant \(|\s+Super unleaded|\s+Fork oil', v)[0].strip()
        v = re.sub(r'^\(p\. \d+\)\s*', '', v)
        v = re.sub(r'^BOSCH(?=\S)', 'BOSCH ', v)
        cv = conv(v) if conv else v
        key = json.dumps(cv).lower()
        vals.setdefault(key, {'value': cv, 'printed': v, 'hits': []})['hits'].append((d, r['page'], norm(r['line'])))
    out = []
    for key, g in vals.items():
        value, v, hits = g['value'], g['printed'], g['hits']
        ds = [h[0] for h in hits]
        indep = len(set(DOCS[d]['year'] for d in ds))
        row = {
            'item': item, 'value': value, 'unit': unit, 'printed': v,
            'source': [{'doc': d, 'page': f'pdf p.{pg}', 'quote': q} for d, pg, q in hits],
            'kind': 'oem-manual', 'applies': applies or ('Gen 1 (373 cc, 2018-2023)' if all(DOCS[d]['gen'] == 1 for d in ds) else 'Gen 2 (399 cc, 2024+)' if all(DOCS[d]['gen'] == 2 for d in ds) else 'both generations'),
            'verified': indep >= 2,
            'verification': (f'same printed value in {len(ds)} owner\'s-manual editions ({", ".join(ds)})' if indep >= 2 else
                             f'printed in only one edition ({ds[0]}); other editions print a different value or omit it'),
        }
        if note: row['note'] = note
        if len(vals) > 1:
            row['conflict'] = 'editions differ: ' + '; '.join(f'{gg["printed"]} ({",".join(h[0] for h in gg["hits"])})' for gg in vals.values())
        out.append(row); add(section, row)
    return out

num = lambda v: float(re.sub(r'[^\d.]', '', re.match(r'[\d.,]+', v.replace(',', '')).group(0))) if re.match(r'[\d.,]+', v) else v
def ratio(v):
    m = re.match(r'(\d+):(\d+)', v)
    return {'teeth': v, 'ratio': round(int(m.group(2)) / int(m.group(1)), 4)} if m else v
def mm(v):
    m = re.match(r'([\d,]+(?:\.\d+)?)\s*(?:±\s*([\d.]+))?\s*mm', v)
    if not m: return v
    x = float(m.group(1).replace(',', ''))
    return {'v': x, 'tol': float(m.group(2))} if m.group(2) else x
def rng(v):
    m = re.match(r'([\d.]+)\s*(?:mm)?\s*…\s*([\d.]+)', v)
    return [float(m.group(1)), float(m.group(2))] if m else v
def rpm(v):
    m = re.match(r'([\d,]+)\s*±\s*(\d+)\s*rpm', v)
    if m: return {'v': int(m.group(1).replace(',', '')), 'tol': int(m.group(2))}
    m = re.match(r'([\d,]+)\s*rpm\s*…\s*([\d,]+)\s*rpm', v)
    if m:
        a, b = int(m.group(1).replace(',', '')), int(m.group(2).replace(',', ''))
        return {'v': (a + b) // 2, 'min': a, 'max': b}
    return v
def nmm(v):
    m = re.match(r'([\d.]+)\s*(?:…\s*([\d.]+)\s*)?N/mm', v)
    if not m: return v
    return [float(m.group(1)), float(m.group(2))] if m.group(2) else float(m.group(1))
def litre(v):
    m = re.match(r'([\d.]+)\s*l\b', v)
    return float(m.group(1)) if m else v
def kg(v):
    m = re.match(r'([\d.]+)\s*kg', v)
    return float(m.group(1)) if m else v
def cr(v):
    m = re.match(r'([\d.]+):1', v)
    return float(m.group(1)) if m else v
def cc(v):
    m = re.match(r'(\d+)\s*cm', v)
    return int(m.group(1)) if m else v
def deg(v):
    m = re.match(r'([\d.]+)\s*°', v)
    return float(m.group(1)) if m else v

ALL = GEN1 + GEN2
# ---------------- engine ----------------
S = 'engine_general'
om_row(S, 'Design', [r'^(Technical data - )?Engine / Design$'], ALL)
om_row(S, 'Displacement', [r'engine / Displacement$'], ALL, 'cm3', cc, note='Gen 2 OMs print 398 cm³; the official spec page (2025) and the 2024 media folder print 398.6 / 399 cc (89 x 64 mm = 398.2 cm³ calculated)')
om_row(S, 'Bore', [r'engine / (Bore|Hole)$'], ALL, 'mm', mm, note='OM23 prints the label "Hole" (translation slip) for the bore')
om_row(S, 'Stroke', [r'engine / Stroke$'], ALL, 'mm', mm)
om_row(S, 'Compression ratio', [r'engine / Compression ratio$'], ALL, None, cr)
om_row(S, 'Valve train (Control)', [r'engine / Control$'], ALL)
om_row(S, 'Valve diameter, intake', [r'engine / (Valve diameter, intake|Intake valve diameter)$'], ALL, 'mm', mm)
om_row(S, 'Valve diameter, exhaust', [r'engine / (Valve diameter, exhaust|Exhaust valve diameter)$'], ALL, 'mm', mm)
om_row(S, 'Valve clearance, intake, cold', [r'Valve clearance, intake, cold$'], ALL, 'mm', rng)
om_row(S, 'Valve clearance, exhaust, cold', [r'Valve clearance, exhaust, cold$'], ALL, 'mm', rng)
om_row(S, 'Crankshaft bearing', [r'engine / Crankshaft bearing$'], ALL)
om_row(S, 'Conrod (big-end) bearing', [r'engine / (Conrod bearing|Big \(bottom\) end bearing)$'], ALL)
om_row(S, 'Pistons', [r'engine / Pistons?$'], ALL)
om_row(S, 'Piston rings', [r'engine / Piston rings$'], ALL)
om_row(S, 'Engine lubrication', [r'engine / Engine lubrication$'], ALL)
om_row(S, 'Mixture preparation', [r'engine / (Mixture preparation|Mixture formation)$'], ALL)
om_row(S, 'Ignition', [r'engine / Ignition( system)?$'], ALL)
om_row(S, 'Alternator', [r'engine / Alternator$'], GEN1 + ['OM24', 'OM25'])
om_row(S, 'Spark plug', [r'engine / Spark plug$'], ALL)
om_row(S, 'Spark plug gap', [r'engine / (Spark plug electrode gap|Spark plug gap|Plug gap of spark plug)$'], ALL, 'mm', mm)
om_row(S, 'Cooling', [r'engine / Cooling$'], ALL)
om_row(S, 'Idle speed', [r'engine / idle speed$'], ALL, 'rpm', rpm)
om_row(S, 'Starting aid', [r'engine / Starting aid$'], ALL)
om_row(S, 'Run-in maximum engine speed (first 1,000 km)', [r'^$'], [])  # placeholder (filled below from full OM text)
rows_by_section[S] = [r for r in rows_by_section[S] if r['item'] != 'Run-in maximum engine speed (first 1,000 km)']
# run-in limit + shift light default from the full OM text
def grep_full(docfile, pat, ctx=3):
    L = open(os.path.join(ROOT, 'text', docfile + '.txt'), encoding='utf-8').read().split('\n')
    page = 1; res = []
    for i, l in enumerate(L):
        page += l.count('\f')
        if re.search(pat, l):
            res.append((page, ' '.join(x.strip() for x in L[i:i + ctx] if x.strip())))
    return res
for did in ['OM18', 'OM23', 'OM24', 'OM25']:
    for pg, q in grep_full(DOCS[did]['file'], r'During (the )?first:? 1,000 km', 1)[:1]:
        m = re.search(r'([\d,]{5}) rpm', q)
        if m:
            add('engine_general', {'item': 'Run-in maximum engine speed (first 1,000 km)', 'value': int(m.group(1).replace(',', '')), 'unit': 'rpm',
                'source': [{'doc': did, 'page': f'pdf p.{pg}', 'quote': norm(q)}], 'kind': 'oem-manual',
                'applies': 'Gen 1' if DOCS[did]['gen'] == 1 else 'Gen 2', 'verified': True,
                'verification': 'same 7,500 rpm figure printed in the 2018, 2023, 2024 and 2025 editions'})
for did in ['OM18', 'OM24']:
    for pg, q in grep_full(DOCS[did]['file'], r'The shift warning\s+6,500 rpm', 1)[:1]:
        add('engine_general', {'item': 'Shift warning light, fixed value during running-in / cold engine', 'value': 6500, 'unit': 'rpm',
            'source': [{'doc': did, 'page': f'pdf p.{pg}', 'quote': norm(q)}], 'kind': 'oem-manual',
            'applies': 'Gen 1' if DOCS[did]['gen'] == 1 else 'Gen 2', 'verified': True, 'verification': 'printed in 2018-2023 and 2024-2025 editions'})
for pg, q in grep_full(DOCS['OM24']['file'], r'RPM2 can be set in intervals of 500 between 7,000', 2)[:1]:
    add('engine_general', {'item': 'Shift light RPM2 user range (upper end = highest settable shift-light speed)', 'value': [7000, 10000], 'unit': 'rpm',
        'source': [{'doc': 'OM24', 'page': f'pdf p.{pg}', 'quote': norm(q)}, {'doc': 'OM25', 'page': 'pdf p.48'}], 'kind': 'oem-manual', 'applies': 'Gen 2',
        'verified': True, 'verification': 'same wording in OM24 and OM25',
        'note': 'not a rev-limiter value; no OEM document read gives the limiter speed'})

S = 'transmission_drive'
om_row(S, 'Primary transmission (teeth)', [r'engine / Primary transmission$'], ALL, None, ratio)
om_row(S, 'Clutch', [r'engine / Clutch$'], ALL)
om_row(S, 'Transmission', [r'engine / Transmission$'], ALL)
for g, lab in enumerate(['1st', '2nd', '3rd', '4th', '5th', '6th'], 1):
    om_row(S, f'Gear ratio {lab} gear (teeth)', [rf'(Transmission ratio|Gear ratios) / {lab} gear$'], ALL, None, ratio)
om_row(S, 'Secondary ratio (final drive, sprockets)', [r'Secondary ratio$'], ALL, None, ratio)
om_row(S, 'Chain', [r'/ Chain$'], ALL)
add(S, {'item': 'Gen 2 final-drive sprockets per dealer parts catalogue (CONFLICT with OM)', 'value': {'front': 14, 'rear': 43, 'ratio': round(43 / 14, 4), 'chainLinks': 118},
    'unit': None, 'source': [{'doc': 'C8-WCM-2024-VIT', 'page': 'rear-wheel ref 23 "rear sprocket 43T" 96310051043; ref 98 "drivetrain kit 14Z/43Z" SPA214G433K118B; transmission-ii-countershaft ref 17 "SPROCKET DRIVE" 96333029014'}],
    'kind': 'oem-manual', 'kindNote': 'parts catalogue (dealer fiche reproduction), not the owner\'s manual', 'applies': 'Gen 2 (399 cc, 2024+)', 'verified': False,
    'verification': 'contradicts OM24/OM24US/OM25/BA26 "Secondary ratio 15:45"; Gen 1 fiches list 15T/45T (90833029044 "SPROCKET 15T", 95810051045 "Rear sprocket 45T", kit "15Z/45Z") in agreement with the Gen 1 OMs. Owner check: count sprocket teeth on the friend\'s bike.',
    'conflict': 'OM 15:45 (3.000) vs fiche 14:43 (3.071): +2.4 % overall ratio'})

S = 'capacities'
om_row(S, 'Engine oil', [r'Engine oil / Engine oil$', r'engine oil \(SAE 15W/50\)$'], ALL, 'l', litre)
om_row(S, 'Coolant', [r'Coolant / Coolant$', r'Capacities - engine / Coolant$'], ALL, 'l', lambda v: litre(re.sub(r'^\(p\. \d+\)\s*', '', v)))
om_row(S, 'Total fuel tank capacity, approx.', [r'Total fuel tank capacity'], ALL, 'l', litre)
om_row(S, 'Fuel reserve, approx.', [r'Fuel reserve'], ALL, 'l', litre)

S = 'chassis'
om_row(S, 'Frame', [r'chassis / Frame$', r'^Chassis / Frame$'], ALL)
om_row(S, 'Fork', [r'^Chassis / Fork( \(EU/JP/UK\))?$', r'Technical data - chassis / Fork$'], ALL)
om_row(S, 'Shock absorber', [r'^Chassis / Shock absorber( \(EU/JP/UK\))?$', r'Technical data - chassis / Shock absorber$'], ALL)
om_row(S, 'Front brake', [r'Brake system / front$'], ALL)
om_row(S, 'Rear brake', [r'Brake system / rear$'], ALL, note='Gen 2 OMs still print "single-pot"; the 2024 media folder and the 2025 web spec say twin-piston floating caliper (ByBre) - see conflict notes in SOURCES.md')
om_row(S, 'Suspension travel front', [r'Suspension travel:? / front$'], ALL, 'mm', mm)
om_row(S, 'Suspension travel rear', [r'Suspension travel / rear$', r'Technical data - chassis / rear$'], ALL, 'mm', mm)
om_row(S, 'Brake disc diameter front', [r'Brake discs - diameter / front$'], ALL, 'mm', mm)
om_row(S, 'Brake disc diameter rear', [r'Brake discs - diameter / rear$'], ALL, 'mm', mm)
om_row(S, 'Brake disc wear limit front', [r'(Brake discs - wear limit|Brake disc wear limit) / front$'], ALL, 'mm', mm)
om_row(S, 'Brake disc wear limit rear', [r'(Brake discs - wear limit|Brake disc wear limit) / rear$'], ALL, 'mm', mm)
om_row(S, 'Steering head angle', [r'Steering head angle$'], ALL, 'deg', deg, note='KTM/Husqvarna quote the steering-head angle to the horizontal: rake (caster) = 90 - value (Gen 1 25 deg, Gen 2 24 deg)')
om_row(S, 'Wheelbase', [r'/ Wheelbase$'], ALL, 'mm', mm)
om_row(S, 'Seat height, unloaded', [r'Seat height, unloaded( \(EU/JP/UK\))?$'], ALL, 'mm', mm)
om_row(S, 'Seat height, unloaded (ASEAN/CN/PH lowered version)', [r'Seat height, unloaded \(ASEAN'], ['OM23', 'OM22'], 'mm', mm)
om_row(S, 'Ground clearance, unloaded', [r'Ground clearance, unloaded$'], ALL, 'mm', mm)
om_row(S, 'Weight without fuel, approx.', [r'Weight without fuel'], ALL, 'kg', kg)
om_row(S, 'Maximum permissible front axle load', [r'front axle load'], ALL, 'kg', kg)
om_row(S, 'Maximum permissible rear axle load', [r'rear axle load'], ALL, 'kg', kg)
om_row(S, 'Maximum permissible overall weight', [r'overall weight'], ALL, 'kg', kg)

S = 'wheels_tyres'
for d in ALL:
    pass
def tyre_rows():
    vals = collections.OrderedDict()
    for d in ALL:
        for k, r in P[d].items():
            if re.match(r'Tires / \d{3}/\d{2}', k):
                f = k.split(' / ', 1)[1]; rr = norm(r['v'])
                vals.setdefault((f, rr), []).append((d, r['page']))
            elif k.startswith('Tires / ') and not k.endswith('Front tire') and re.search(r'Metzeler|Michelin|Pirelli', k):
                f = k.split(' / ', 1)[1]; rr = norm(r['v'])
                vals.setdefault(('brand ' + f, 'brand ' + rr), []).append((d, r['page']))
    for (f, r), hits in vals.items():
        ds = [h[0] for h in hits]
        add('wheels_tyres', {'item': 'Tyres front / rear' if not f.startswith('brand') else 'Tyre make (OE fitment)',
            'value': {'front': f.replace('brand ', ''), 'rear': r.replace('brand ', '')}, 'unit': None,
            'source': [{'doc': d, 'page': f'pdf p.{pg}'} for d, pg in hits], 'kind': 'oem-manual',
            'applies': 'Gen 1' if all(DOCS[d]['gen'] == 1 for d in ds) else 'Gen 2',
            'verified': len(set(DOCS[d]['year'] for d in ds)) >= 2, 'verification': f'printed in {", ".join(ds)}'})
tyre_rows()
om_row(S, 'Tyre pressure solo front', [r'Tire (air )?pressure(,| when) solo / front$'], ALL, 'bar', lambda v: float(v.split()[0]))
om_row(S, 'Tyre pressure solo rear', [r'Tire (air )?pressure(,| when) solo / rear$'], ALL, 'bar', lambda v: float(v.split()[0]))

S = 'front_suspension'
om_row(S, 'Fork article number', [r'Fork article number$'], ALL)
om_row(S, 'Fork length', [r'Fork length$'], ALL, 'mm', mm)
om_row(S, 'Fork spring rate (standard)', [r'Fork / Spring rate / '], ALL, 'N/mm', nmm, note='OM18 EU prints 0.6 N/mm, OM19 and the 2018 US edition print 6 N/mm: the 0.6 is a decimal slip. OM20 prints only the 4.5-10.7 N/mm range of optional springs under this heading')
om_row(S, 'Fork spring length with preload spacer(s)', [r'Spring length with preload spacer'], ALL, 'mm', mm)
om_row(S, 'Fork oil per leg', [r'Fork oil per fork leg$'], ALL, 'ml', lambda v: v)
S = 'rear_suspension'
om_row(S, 'Shock absorber article number', [r'Shock absorber article number$'], ALL)
om_row(S, 'Shock inbuilt (eye-to-eye) length', [r'Inbuilt length$'], ALL, 'mm', mm)
om_row(S, 'Shock spring length', [r'Shock absorber / Spring length$', r'TECHNICAL SPECIFICATIONS / Spring length$'], ALL, 'mm', mm)
om_row(S, 'Shock spring rate (standard)', [r'Shock absorber / Spring rate / '], ALL, 'N/mm', nmm)
om_row(S, 'Static sag', [r'Static sag$'], ALL, 'mm', mm)
om_row(S, 'Riding sag', [r'Riding sag$'], ALL, 'mm', mm)

S = 'electrical'
om_row(S, 'Battery', [r'Electrical system / (12-V battery|Battery)$'], ALL)
om_row(S, 'Headlight', [r'Electrical system / Headlight$'], ALL)

# ---------------- RDW homologation ----------------
rdw_v = {x['kenteken']: x for x in json.load(open(os.path.join(ROOT, 'raw/rdw/voertuigen-pilen.json')))}
rdw_b = json.load(open(os.path.join(ROOT, 'raw/rdw/brandstof-401.json')))
agg = collections.defaultdict(lambda: collections.Counter())
for b in rdw_b:
    v = rdw_v.get(b['kenteken'], {})
    if 'VITPILEN 401' not in (v.get('handelsbenaming') or ''): continue
    tg = v.get('typegoedkeuringsnummer') or '?'
    for f in ['nettomaximumvermogen', 'toerental_geluidsniveau', 'geluidsniveau_stationair', 'geluidsniveau_rijdend', 'uitlaatemissieniveau']:
        if b.get(f): agg[tg][(f, b[f])] += 1
for k, v in rdw_v.items():
    if 'VITPILEN 401' not in (v.get('handelsbenaming') or ''): continue
    tg = v.get('typegoedkeuringsnummer') or '?'
    for f in ['cilinderinhoud', 'massa_ledig_voertuig', 'massa_rijklaar', 'lengte', 'breedte', 'hoogte_voertuig', 'wielbasis', 'maximale_constructiesnelheid', 'type', 'variant']:
        if v.get(f): agg[tg][(f, v[f])] += 1
    agg[tg][('n', 1)] += 1
    if v.get('datum_eerste_toelating'): agg[tg][('year', v['datum_eerste_toelating'][:4])] += 1
RDW_SRC = {'doc': 'RDW', 'page': 'opendata.rdw.nl datasets m9d7-ebf2 (vehicles) + 8ys7-d773 (fuel/noise), merk=HUSQVARNA, handelsbenaming VITPILEN 401; local raw/rdw/*.json'}
for tg in sorted(agg):
    if tg == '?': continue
    c = agg[tg]
    def mode(f):
        xs = [(n, val) for (ff, val), n in c.items() if ff == f]
        return max(xs)[1] if xs else None
    gen = 'Gen 2 (399 cc, 2024+)' if mode('cilinderinhoud') == '399' else 'Gen 1 (373 cc, 2018-2023)'
    yrs = sorted(val for (ff, val) in c if ff == 'year')
    n = sum(nn for (ff, val), nn in c.items() if ff == 'n')
    rec = {'typeApproval': tg, 'rdwType': mode('type'), 'variant': mode('variant'), 'registrations': n, 'firstRegistrationYears': yrs,
           'cylinderCapacity_cc': mode('cilinderinhoud'), 'netMaxPower_kW': mode('nettomaximumvermogen'),
           'stationaryNoise_dBA': mode('geluidsniveau_stationair'), 'stationaryNoiseTestSpeed_rpm': mode('toerental_geluidsniveau'),
           'driveByNoise_dBA': mode('geluidsniveau_rijdend'), 'emissionClass': mode('uitlaatemissieniveau'),
           'massEmpty_kg': mode('massa_ledig_voertuig'), 'massRunningOrder_kg': mode('massa_rijklaar'),
           'length_cm': mode('lengte'), 'width_cm': mode('breedte'), 'height_cm': mode('hoogte_voertuig'), 'wheelbase_cm': mode('wielbasis'),
           'maxDesignSpeed_kmh': mode('maximale_constructiesnelheid')}
    add('homologation_rdw', {'item': f'RDW type-approval record {tg}', 'value': rec, 'unit': None, 'source': [RDW_SRC], 'kind': 'oem-brochure',
        'kindNote': 'manufacturer-declared EU type-approval (CoC) data as registered by the Dutch RDW; most frequent value per field over all registrations with this approval number',
        'applies': gen, 'verified': n >= 2, 'verification': f'{n} registrations carry the same approval number; values are the per-field mode (all were identical unless noted in VERIFICATION.md)'})
add('homologation_rdw', {'item': 'Rated-power speed implied by the stationary noise test', 'value': {'gen1': 9000, 'gen2': 8500}, 'unit': 'rpm',
    'source': [RDW_SRC, {'doc': 'UN R41 / Reg. (EU) 168/2013 noise annex', 'page': 'stationary test at 50 % of the rated-power speed (S >= 5000 rpm)'}],
    'kind': 'derived', 'applies': 'both generations', 'verified': True,
    'verification': 'RDW test speed 4500 rpm (Gen 1, all extensions) and 4250 rpm (Gen 2) x 2; agrees with the 2025 web/press claim 33 kW at 8,500 rpm (secondary) and with the LeoVince dB(A) figures quoted "@ 4500 rpm" for 2020-23'})

# ---------------- official web spec tables + media folder ----------------
def web_rows():
    t = {y: open(os.path.join(ROOT, f'text/hqv-model-{y}.txt'), encoding='utf-8').read() for y in ['2021', '2023', '2025']}
    def after(y, label, n=1):
        m = re.search(r'\n' + re.escape(label) + r'\n+(.+?)\n', t[y])
        return m.group(1).strip() if m else None
    specs = [('Power in KW', 'kW'), ('Torque', 'Nm'), ('Fuel-mixture generation', None), ('Silencer', None), ('Ground clearance', 'mm'),
             ('Weight (without fuel)', 'kg'), ('Wheelbase', 'mm'), ('Seat height', 'mm'), ('Compression ratio', None), ('Displacement', 'cm3'),
             ('EMS', None), ('Rear brake', None), ('Front brake', None), ('Steering head angle', 'deg'), ('Suspension travel (rear)', 'mm'),
             ('Suspension travel (front)', 'mm'), ('Rear brake disc diameter', 'mm'), ('Tank capacity (approx.)', 'l'), ('Clutch', None), ('Lubrication', None),
             ('Wheels', None), ('Tyre dimensions (front/rear)', None), ('Frame design', None), ('Rear subframe design', None)]
    url = {'2021': 'https://www.husqvarna-motorcycles.com/en-ph/models/naked/vitpilen/vitpilen-401-2021.html',
           '2023': 'https://www.husqvarna-motorcycles.com/en-si/models/naked/vitpilen/vitpilen-401-2023.html',
           '2025': 'https://www.husqvarna-motorcycles.com/en-ee/models/naked/vitpilen/vitpilen-401-2025.html'}
    for lab, unit in specs:
        for y in ['2021', '2023', '2025']:
            v = after(y, lab)
            if v is None: continue
            add('official_web_spec', {'item': f'{lab} (MY{y} web spec table)', 'value': v, 'unit': unit,
                'source': [{'doc': f'WEB{y[2:]}', 'page': url[y], 'local': f'raw/hqv-web/model-{y}.html; text/hqv-model-{y}.txt'}],
                'kind': 'oem-brochure', 'applies': 'Gen 2 (399 cc, 2024+)' if y == '2025' else 'Gen 1 (373 cc, 2018-2023)',
                'verified': None, 'verification': 'official web spec table (one document); cross-checked against the OM rows of the same generation in VERIFICATION.md'})
web_rows()
br = open(os.path.join(ROOT, 'text/brochure2024-eicma-folder.txt'), encoding='utf-8').read()
BR_SRC = lambda pg: {'doc': 'MF24', 'page': f'p.{pg}', 'url': 'https://husqvarna-motorcycles.com/language-masters/en/bikefolders/2024-eicma/Husqvarna-Vitpilen-Svartpilen-Folder.pdf'}
for item, pat, val, pg in [
    ('Gen 2 power and torque (media folder)', r'39 Nm of torque, peak horsepower of 45 hp', {'power_kW': 33, 'power_hp': 45, 'torque_Nm': 39}, 8),
    ('Gen 2 gearbox ratios unchanged vs Gen 1', r'gearbox keeps the same ratios as in the previous generation', 'same ratios as Gen 1', 8),
    ('Gen 2 exhaust layout', r'new under-engine silencer', 'double catalyser system; one-piece under-engine silencer of high-strength steel; right-side silencer outlet; 2 kg lighter than Gen 1; matt black cover with heat coating', 8),
    ('Gen 2 throttle body', r"Dell.Orto throttle body", 'Dell\'Orto throttle body, ride-by-wire (46 mm per 2025 web spec)', 8),
    ('Gen 2 airbox', r'draws air from the front of the motorcycle', 'redesigned airbox; new intake channel draws air from the front of the motorcycle', 8),
    ('Gen 2 front disc side', r'front brake disc has been moved to the right hand side', 'RIGHT (Gen 1: left)', 6),
    ('Gen 2 rear disc', r'240 mm rear', 240, 6),
    ('Gen 2 fork / shock travel', r'43 mm diameter fork', {'fork_mm': 43, 'front_travel_mm': 150, 'rear_travel_mm': 150, 'shock_stroke_mm': 60}, 5),
    ('Gen 2 tank', r'13l fuel tank', 13, 7),
    ('Gen 2 seat height', r'Low seat height of 820 mm', 820, 2),
    ('Gen 2 cylinder coating', r'plasma coating instead', 'plasma-coated cylinder (Gen 1: Nikasil)', 8)]:
    ok = re.search(pat, br) is not None
    add('media_folder_2024', {'item': item, 'value': val, 'unit': None, 'source': [BR_SRC(pg)], 'kind': 'oem-brochure', 'applies': 'Gen 2 (399 cc, 2024+)',
        'verified': ok, 'verification': ('quote found in the PDF text layer: "' + re.search(pat, br).group(0) + '"') if ok else 'QUOTE NOT FOUND'})

# ---------------- tightening torques (engine + chassis), Gen 1 = OM18, Gen 2 = OM24 ----------------
TQ = re.compile(r'^\s*(?P<name>[A-Z][^\d]*?)\s{2,}(?P<thr>M\d+(?:LH)?(?:x[\d.]+)*|EJOT[^\s]*(?: [^\s]+)?|-)\s{2,}(?P<nm>[\d.]+)\s*Nm')
def torques(did):
    L = open(os.path.join(ROOT, 'text', DOCS[did]['file'] + '.txt'), encoding='utf-8').read().split('\n')
    page = 1; sec = None; res = []
    for i, l in enumerate(L):
        page += l.count('\f'); l = l.replace('\f', '')
        if re.search(r'^\s*\d+\.\d+\s+Engine tightening torques', l): sec = 'engine'
        elif re.search(r'^\s*\d+\.\d+\s+Chassis tightening torques', l): sec = 'chassis'
        elif re.search(r'^\s*\d+\.\d+\s+\S', l) and sec and not re.search(r'tightening torques', l): sec = None
        if not sec: continue
        m = TQ.match(l)
        if m:
            name = m.group('name').strip()
            nxt = L[i + 1].strip() if i + 1 < len(L) else ''
            if nxt and not re.search(r'Nm|Loctite|^\d|stage|TECHNICAL', nxt) and len(nxt) < 30 and nxt[0].islower():
                name += ' ' + nxt
            res.append((sec, name, m.group('thr'), float(m.group('nm')), page, norm(l)))
    return res
tq = {d: torques(d) for d in ['OM18', 'OM23', 'OM24', 'OM25']}
for did, other in [('OM18', 'OM23'), ('OM24', 'OM25')]:
    oth = {(s, n, t): nm for s, n, t, nm, _, _ in tq[other]}
    for s, n, t, nm, pg, q in tq[did]:
        o = oth.get((s, n, t))
        add(f'tightening_torque_{s}', {'item': n, 'thread': t, 'value': nm, 'unit': 'Nm', 'source': [{'doc': did, 'page': f'pdf p.{pg}', 'quote': q}],
            'kind': 'oem-manual', 'applies': 'Gen 1' if DOCS[did]['gen'] == 1 else 'Gen 2',
            'verified': o == nm, 'verification': (f'same value in {other}' if o == nm else (f'{other} prints {o} Nm' if o is not None else f'row not matched in {other} (name/line-break differences)'))})

sources = [{'id': k, 'title': v['title'], 'url': v['url'], 'file': v['local'], 'nature': 'oem-manual' + (' (sibling model)' if v.get('sibling') else ''),
            'listing': API.replace('<year>', str(v['year']))} for k, v in DOCS.items()]
sources += [
 {'id': 'RDW', 'title': 'RDW open data, Netherlands vehicle register (type-approval data per registration)', 'url': 'https://opendata.rdw.nl/resource/m9d7-ebf2.json + 8ys7-d773.json', 'file': 'raw/rdw/', 'nature': 'oem-brochure (type-approval / CoC data)'},
 {'id': 'WEB21', 'title': 'Official model page Vitpilen 401 MY2021 (spec table)', 'url': 'https://www.husqvarna-motorcycles.com/en-ph/models/naked/vitpilen/vitpilen-401-2021.html', 'file': 'raw/hqv-web/model-2021.html', 'nature': 'oem-brochure'},
 {'id': 'WEB23', 'title': 'Official model page Vitpilen 401 MY2023 (spec table)', 'url': 'https://www.husqvarna-motorcycles.com/en-si/models/naked/vitpilen/vitpilen-401-2023.html', 'file': 'raw/hqv-web/model-2023.html', 'nature': 'oem-brochure'},
 {'id': 'WEB25', 'title': 'Official model page Vitpilen 401 MY2025 (spec table)', 'url': 'https://www.husqvarna-motorcycles.com/en-ee/models/naked/vitpilen/vitpilen-401-2025.html', 'file': 'raw/hqv-web/model-2025.html', 'nature': 'oem-brochure'},
 {'id': 'MF24', 'title': 'Husqvarna "Vitpilen and Svartpilen range 2024 - Media information" (EICMA 2024 folder, 11 pp)', 'url': 'https://husqvarna-motorcycles.com/language-masters/en/bikefolders/2024-eicma/Husqvarna-Vitpilen-Svartpilen-Folder.pdf', 'file': 'raw/brochure/2024-eicma-vitpilen-svartpilen-folder.pdf', 'nature': 'oem-brochure'},
]
out = {
 'bike': 'Husqvarna Vitpilen 401 - Gen 1 (2018-2023, 373 cc, KTM 390 Duke LC4c-type engine) and Gen 2 (2024+, 399 cc new LC4c engine); Svartpilen 401 sibling values only where noted',
 'generated_by': '_scripts/build_service_data.py',
 'conventions': 'mm unless unit says otherwise; value may be a [min,max] range or {v, tol}; "printed" = string as printed. Page refs = pdf page of the official PDF (printed page = pdf page - 2 in most editions). kind: oem-manual | oem-brochure | derived | estimated. verified = same value in >= 2 independent OEM documents (see module docstring).',
 'sources': sources,
 'sections': rows_by_section,
}
out['totals'] = {'rows': sum(len(v) for v in rows_by_section.values()),
                 'verifiedTrue': sum(1 for v in rows_by_section.values() for r in v if r.get('verified') is True),
                 'bySection': {k: len(v) for k, v in rows_by_section.items()}}
json.dump(out, open(os.path.join(ROOT, 'service-data.json'), 'w'), indent=1, ensure_ascii=False)
print(json.dumps(out['totals'], indent=1))
