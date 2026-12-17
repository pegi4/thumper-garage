#!/usr/bin/env python3
"""Second, adversarial verification pass (verify-vitpilen401, 2026-12-17).

Independent of the build parsers AND of _scripts/verify_update.py:
  * OM numbers are re-extracted from the raw PDFs with `pdftotext -layout` into a scratch dir given on the
    command line (the researcher's text/ layer is NOT used), then matched with new regexes.
  * Parts rows are re-parsed from the saved dealer HTML with html.parser (a third parser: the build used
    cell regexes, verify_update.py used the data-part attribute).
  * RDW values are recomputed from raw/rdw/*.json.
Run (from anywhere outside raw/):
  python3 -I _scripts/adversarial_verify.py <scratch_dir>   -> text/adversarial-report.json
Downloads are only read as data; nothing in raw/ is executed.
"""
import glob, html, json, os, random, re, subprocess, sys
from html.parser import HTMLParser
from collections import Counter, defaultdict

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SCR = sys.argv[1] if len(sys.argv) > 1 else '/tmp/vit401-adv'
os.makedirs(SCR, exist_ok=True)
REP = {'om': [], 'parts_sample': [], 'parts_targeted': [], 'parts_full': {}, 'rdw': {}, 'json': {}, 'findings': []}

# ---------- 1. OM numbers from the raw PDFs ----------
DOCS = {'OM18': '18_3402206_en_OM', 'OM19': '19_3402278_en_OM', 'OM20': '20_3402397_en_OM', 'OM21': '21_3402476_en_OM',
        'OM22': '22_3402597_en_OM', 'OM23': '23_3402689_en_OM', 'OM24': '24_3402764_en_OM', 'OM24US': '24_3402765_en_OM',
        'OM25': '25_3402857_en_OM', 'BA26': '26_3402936_en_BA', 'OMS18': '18_3402208_en_OM', 'OMS24': '24_3402768_en_OM'}
PAGES = {}
for k, f in DOCS.items():
    out = f'{SCR}/{f}.txt'
    if not os.path.exists(out):
        subprocess.run(['pdftotext', '-layout', f'{ROOT}/raw/om/{f}.pdf', out], check=True)
    PAGES[k] = open(out, encoding='utf-8', errors='replace').read().split('\f')

def find(doc, rx):
    """first match in the technical-data chapter (searched from the back of the manual); returns (value, pdf page)"""
    pages = PAGES[doc]
    for i in range(len(pages) - 1, -1, -1):
        m = re.search(rx, pages[i])
        if m:
            return re.sub(r'\s+', ' ', m.group(1)).strip(), i + 1
    return None, None

C = [  # id, doc, regex, value stored in the JSON files
 ('bore', 'OM18', r'\bBore\s+(\d+) mm', '89'), ('bore', 'OM24', r'\bBore\s+(\d+) mm', '89'),
 ('stroke', 'OM18', r'\bStroke\s+(\d+) mm', '60'), ('stroke', 'OM23', r'\bStroke\s+(\d+) mm', '60'),
 ('stroke', 'OM24', r'\bStroke\s+(\d+) mm', '64'), ('stroke', 'BA26', r'\bStroke\s+(\d+) mm', '64'),
 ('displacement', 'OM18', r'Displacement\s+(\d+) cm', '373'), ('displacement', 'OM25', r'Displacement\s+(\d+) cm', '398'),
 ('compression', 'OM18', r'Compression ratio\s+([\d.]+):1', '12.6'), ('compression', 'OM21', r'Compression ratio\s+([\d.]+):1', '12.4'),
 ('compression', 'OM23', r'Compression ratio\s+([\d.]+):1', '12.54'), ('compression', 'OM24', r'Compression ratio\s+([\d.]+):1', '12.59'),
 ('primary', 'OM18', r'Primary transmission\s+(\d+:\d+)', '30:80'), ('primary', 'OM24', r'Primary transmission\s+(\d+:\d+)', '33:86'),
 ('gear1', 'OM18', r'1st gear\s+(\d+:\d+)', '12:32'), ('gear2', 'OM18', r'2nd gear\s+(\d+:\d+)', '14:26'),
 ('gear3', 'OM18', r'3rd gear\s+(\d+:\d+)', '19:27'), ('gear4', 'OM18', r'4th gear\s+(\d+:\d+)', '21:24'),
 ('gear5', 'OM18', r'5th gear\s+(\d+:\d+)', '23:22'), ('gear6', 'OM18', r'6th gear\s+(\d+:\d+)', '25:21'),
 ('gear1', 'OM25', r'1st gear\s+(\d+:\d+)', '12:32'), ('gear6', 'OM25', r'6th gear\s+(\d+:\d+)', '25:21'),
 ('final', 'OM18', r'(?:Secondary ratio|Final drive)\s+(\d+:\d+)', '15:45'), ('final', 'OM23', r'(?:Secondary ratio|Final drive)\s+(\d+:\d+)', '15:45'),
 ('final', 'OM24', r'(?:Secondary ratio|Final drive)\s+(\d+:\d+)', '15:45'), ('final', 'OM25', r'(?:Secondary ratio|Final drive)\s+(\d+:\d+)', '15:45'),
 ('final', 'BA26', r'(?:Secondary ratio|Final drive)\s+(\d+:\d+)', '14:43 (first build stored 15:45)'), ('final', 'OMS24', r'(?:Secondary ratio|Final drive)\s+(\d+:\d+)', '15:45'),
 ('idle', 'OM18', r'(?i)idle speed\s+([\d,]+ ± \d+) rpm', '1,680 ± 50'), ('idle', 'OM24', r'(?i)idle speed\s+([\d,]+ ± \d+) rpm', '1,600 ± 50'),
 ('head angle', 'OM18', r'Steering head angle\s+([\d.]+)°', '65'), ('head angle', 'OM24', r'Steering head angle\s+([\d.]+)°', '66'),
 ('wheelbase', 'OM18', r'Wheelbase\s+([\d,]+ ± ?[\d.]+) mm', '1,357 ± 15.5'), ('wheelbase', 'OM24', r'Wheelbase\s+([\d,]+ ± ?[\d.]+) mm', '1,368 ± 15.5'),
 ('seat height', 'OM18', r'Seat height, unloaded\s+(\d+) mm', '835'), ('seat height', 'OM24', r'Seat height, unloaded\s+(\d+) mm', '820'),
 ('ground clearance', 'OM18', r'Ground clearance, unloaded\s+(\d+) mm', '170'), ('ground clearance', 'OM21', r'Ground clearance, unloaded\s+(\d+) mm', '145'),
 ('weight', 'OM18', r'Weight without fuel,? approx\.\s+([\d.]+) kg', '148'), ('weight', 'OM21', r'Weight without fuel,? approx\.\s+([\d.]+) kg', '151'),
 ('weight', 'OM24', r'Weight without fuel,? approx\.\s+([\d.]+) kg', '159.37'), ('weight', 'OMS18', r'Weight without fuel,? approx\.\s+([\d.]+) kg', '150 (Svartpilen; not stored as Vitpilen value)'),
 ('tank', 'OM18', r'Total fuel tank capacity, approx\.\s+([\d.]+) l', '9.5'), ('tank', 'OM24', r'Total fuel tank capacity, approx\.\s+([\d.]+) l', '13'),
 ('tyres', 'OM18', r'(110/70 Z?R 17 M/C \d+\w TL\s+150/60 Z?R 17 M/C \d+\w TL)', '110/70 R 17 M/C 54H TL 150/60 R 17 M/C 66H TL'),
 ('tyres', 'OM24', r'(110/70 Z?R 17 M/C \d+\w TL\s+150/60 Z?R 17 M/C \d+\w TL)', '110/70 ZR 17 M/C 54W TL 150/60 ZR 17 M/C 66W TL'),
 ('tyre make', 'OM18', r'(Metzeler Sportec M5 Interact)', 'Metzeler Sportec M5 Interact'), ('tyre make', 'OM24', r'(Michelin Power 6)', 'Michelin Power 6'),
 ('tyre make', 'OMS18', r'(Pirelli SCORPION RALLY STR)', 'Pirelli SCORPION RALLY STR'),
 ('rear disc', 'OM18', r'Brake discs - diameter\s+front\s+\d+ mm \([\d.]+ in\)\s+rear\s+(\d+) mm', '230'),
 ('rear disc', 'OM24', r'Brake discs - diameter\s+Front\s+\d+ mm \([\d.]+ in\)\s+Rear\s+(\d+) mm', '240'),
 ('travel front/rear', 'OM18', r'Suspension travel\s+front\s+(\d+) mm \([\d.]+ in\)\s+rear\s+\d+ mm', '142'),
 ('travel rear', 'OM18', r'Suspension travel\s+front\s+\d+ mm \([\d.]+ in\)\s+rear\s+(\d+) mm', '150'),
 ('travel rear', 'OM21', r'Suspension travel\s+front\s+\d+ mm \([\d.]+ in\)\s+rear\s+(\d+) mm', '142'),
 ('travel front', 'OM24', r'Suspension travel\s+Front\s+(\d+) mm', '150'),
 ('rear caliper', 'OM24', r'rear\s+(Disc brake with [\w-]+ brake caliper)', 'Disc brake with single-pot brake caliper'),
 ('fork length', 'OM18', r'Fork length\s+(\d+) mm', '744'), ('fork length', 'OM25', r'Fork length\s+(\d+) mm', '753'),
 ('shock length', 'OM18', r'(?:Installed|Built-in|Inbuilt|Install(?:ed|ation)) length\s+(\d+) mm', '304'),
 ('run-in limit', 'OM18', r'During the first: 1,000 km \(620 mi\)\s+([\d,]+) rpm', '7,500'),
 ('run-in limit', 'OM24', r'During (?:the )?first: 1,000 km \(620 mi\)\s+([\d,]+) rpm', '7,500'),
 ('RPM2 upper limit (Gen 2 only)', 'OM24', r'RPM2 can be set in intervals of 500 between [\d,]+\s+and ([\d,]+) rpm', '10,000'),
 ('RPM2 upper limit (Gen 1: none printed)', 'OM21', r'RPM2 can be set in intervals of 500 between [\d,]+\s+and ([\d,]+) rpm', 'None'),
 ('tube note on cast wheels', 'OM24', r'(Hoses must be used in the tubeless tires on this vehicle\.)', 'Hoses must be used in the tubeless tires on this vehicle. (copy of the Gen 1 spoked-wheel note on a cast-wheel bike)'),
]
for cid, doc, rx, exp in C:
    v, pg = find(doc, rx)
    expv = exp.split(' (')[0]
    if expv == 'None': expv = None
    REP['om'].append({'item': cid, 'doc': doc, 'pdfPage': pg, 'found': v, 'stored': exp, 'match': v == expv})

# ---------- 2. parts rows with html.parser ----------
class Rows(HTMLParser):
    def __init__(self):
        super().__init__(); self.rows = []; self.in_tbl = False; self.cur = None; self.cell = None; self.td_class = None
    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag == 'table' and a.get('id') == 'partlist': self.in_tbl = True
        if not self.in_tbl: return
        if tag == 'tr' and 'data-line' in a: self.cur = []
        if tag == 'td' and self.cur is not None: self.cell = []; self.td_class = a.get('class')
    def handle_endtag(self, tag):
        if tag == 'table' and self.in_tbl: self.in_tbl = False
        if tag == 'td' and self.cell is not None and self.cur is not None:
            self.cur.append((self.td_class, ' '.join(''.join(self.cell).split()))); self.cell = None
        if tag == 'tr' and self.cur is not None:
            self.rows.append(self.cur); self.cur = None
    def handle_data(self, d):
        if self.cell is not None: self.cell.append(d)

def parse_html(path):
    p = Rows(); p.feed(open(path, encoding='utf-8', errors='replace').read())
    out = []
    for r in p.rows:
        if len(r) < 5: continue
        ref, pn, name = r[0][1], r[1][1], r[2][1]
        qty = next((c for cls, c in r if cls and 'md-up' in cls), '')
        note = r[7][1] if len(r) > 7 else ''
        out.append({'ref': ref, 'partNo': pn, 'name': html.unescape(name), 'onImg': qty, 'note': note})
    return out

PJ = json.load(open(f'{ROOT}/parts.json', encoding='utf-8'))
cache = {}
allrows = []
for a in PJ['assemblies']:
    for it in a['items']:
        allrows.append((a, it))
full_ok = 0; full_bad = []
for a, it in allrows:
    raw = f"{ROOT}/{it['src']['raw']}"
    if raw not in cache: cache[raw] = parse_html(raw)
    hits = [r for r in cache[raw] if r['ref'] == it['ref'] and r['partNo'] == it['partNo']]
    if hits: full_ok += 1
    else: full_bad.append({'assembly': a['slug'], 'cat': a['catalogue'], 'ref': it['ref'], 'partNo': it['partNo']})
REP['parts_full'] = {'rows': len(allrows), 'refAndPartNoFound': full_ok, 'missing': full_bad[:30]}

def check_row(a, it):
    raw = f"{ROOT}/{it['src']['raw']}"
    hits = [r for r in cache[raw] if r['ref'] == it['ref'] and r['partNo'] == it['partNo']]
    h = hits[0] if hits else None
    nm_ok = bool(h) and ' '.join(h['name'].split()).lower() == ' '.join((it['oemName'] or '').split()).lower()
    q_ok = bool(h) and h['onImg'].lstrip('x') == str(it['qty'])
    return {'catalogue': a['catalogue'], 'assembly': a['slug'], 'ref': it['ref'], 'partNo': it['partNo'], 'storedName': it['oemName'],
            'htmlName': h and h['name'], 'storedQty': it['qty'], 'htmlOnImg': h and h['onImg'], 'colourSuffix': it.get('colourSuffix'),
            'ok': bool(h) and nm_ok and q_ok, 'nameOk': nm_ok, 'qtyOk': q_ok}

random.seed(401)
for a, it in random.sample(allrows, 24):
    REP['parts_sample'].append(check_row(a, it))
TARGET = ['93805007000', '93605008000', '93505050000', '28505083000', '94305007031', '28105050044', '28605083033',
          '96305107000', '96305050000', '90833029044', '95810051045', '96333029014', '96310051043', 'SPA214G433K118B',
          '28609001033JAA', 'A61609001044C1', 'A61610001044C1', '28508050000ABB', '28608050044BGA',
          'A61708062010ACA', 'A61735031000CCB', '28108057000BG', '2850300100030', '96303001000C1', '28108041000KDA']
for pn in TARGET:
    for a, it in allrows:
        if it['partNo'] == pn:
            REP['parts_targeted'].append(check_row(a, it)); break
    else:
        REP['parts_targeted'].append({'partNo': pn, 'ok': False, 'note': 'not in parts.json'})

# sprocket rows in every saved catalogue (incl. the Svartpilen and 2025 cross-check sites)
spr = {}
for d in sorted(glob.glob(f'{ROOT}/raw/c8-*/*/')):
    rows = []
    for f in sorted(glob.glob(d + '*.html')):
        for r in parse_html(f):
            if re.search(r'(?i)sprocket (\d+T|drive)|rear sprocket|drive ?train (set|kit)', r['name']) and 'crank' not in r['name'].lower():
                rows.append(f"{r['partNo']} {r['name']}")
    spr[os.path.relpath(d, ROOT)] = sorted(set(rows))
REP['sprocketRows'] = spr

# ---------- 3. RDW ----------
V = json.load(open(f'{ROOT}/raw/rdw/voertuigen-pilen.json', encoding='utf-8'))
B = {x['kenteken']: x for x in json.load(open(f'{ROOT}/raw/rdw/brandstof-401.json', encoding='utf-8'))}
agg = defaultdict(lambda: defaultdict(Counter))
for r in V:
    if 'VIT' not in (r.get('handelsbenaming') or '').upper() or r.get('cilinderinhoud') not in ('373', '399'): continue
    k = r.get('typegoedkeuringsnummer') or '(none)'
    b = B.get(r['kenteken'], {})
    for f, v in [('n', 1), ('cc', r.get('cilinderinhoud')), ('wheelbase_cm', r.get('wielbasis')), ('massEmpty', r.get('massa_ledig_voertuig')),
                 ('massRunning', r.get('massa_rijklaar')), ('length_cm', r.get('lengte')), ('kW', b.get('nettomaximumvermogen')),
                 ('dB_stat', b.get('geluidsniveau_stationair')), ('rpm_noise', b.get('toerental_geluidsniveau'))]:
        agg[k][f][str(v)] += 1
REP['rdw'] = {k: {f: dict(c) for f, c in v.items()} for k, v in agg.items()}

# ---------- 4. JSON validity ----------
for f in ['service-data.json', 'parts.json', 'dimensions.json', 'colours.json', 'sound-exhaust.json']:
    try: json.load(open(f'{ROOT}/{f}', encoding='utf-8')); REP['json'][f] = 'ok'
    except Exception as e: REP['json'][f] = f'FAIL {e}'

json.dump(REP, open(f'{ROOT}/text/adversarial-report.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
om_ok = sum(x['match'] for x in REP['om'])
print(f"OM checks: {om_ok}/{len(REP['om'])} match")
for x in REP['om']:
    if not x['match']: print('  MISMATCH', x)
print('parts full ref+partNo:', REP['parts_full']['refAndPartNoFound'], '/', REP['parts_full']['rows'])
for grp in ('parts_sample', 'parts_targeted'):
    ok = sum(1 for x in REP[grp] if x.get('ok'))
    print(grp, ok, '/', len(REP[grp]))
    for x in REP[grp]:
        if not x.get('ok'): print('  ', x)
for k, v in spr.items(): print(k, v)
for k, v in sorted(REP['rdw'].items()): print(k, v)
print(REP['json'])
