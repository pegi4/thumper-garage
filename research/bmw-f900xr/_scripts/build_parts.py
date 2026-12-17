"""Build parts.json from the dealer-fiche crawls (fiche/<model>/fiche.json) for the BMW F 900 XR.

Usage: python3 -I build_parts.py <bike-dir>
Inputs are JSON written by crawl_bobs_fiche.py (parsed from saved HTML); nothing downloaded is executed.
Verification: a seeded random sample of rows is re-located in the cached raw HTML (part number + qty in the same line item).
"""
import json, os, re, sys, random, datetime, collections

ROOT = sys.argv[1]
CATS = [
    ('f-900-xr-0k21-0k23-ece', '0K21/0K23 (ECE + USA catalogue view), MY2020-2024 (production 11/2019-10/2024)', 'MY2020-2024'),
    ('f-900-xr-25-0r01-0r03-ece', '0R01/0R03 (ECE + USA), model revision MY2025+ (production from 10/2024)', 'MY2025+'),
]
COLOUR_WORDS = re.compile(r'(RACING|LIGHTWHITE|LIGHT WHITE|BLACKSTORM|BLACK STORM|GALVANIC|GRANIT|MINERAL|SCHWARZ|BLACK|SILVER|GREY|GRAY|WHITE|RED|BLUE|GOLD|MATT|MET\b|MET\.|UNI\b|ANODI|TITAN|CARBON|CHROM)', re.I)

def fmt(pn):
    return f'{pn[0:2]} {pn[2:4]} {pn[4]} {pn[5:8]} {pn[8:11]}' if re.fullmatch(r'[0-9A-Z]{11}', pn) else pn

def load(slug):
    p = os.path.join(ROOT, 'fiche', slug, 'fiche.json')
    return json.load(open(p)) if os.path.exists(p) else None

fiches = {slug: load(slug) for slug, _, _ in CATS}
pn_sets = {slug: collections.defaultdict(set) for slug, _, _ in CATS}   # partNo -> diagram ids
for slug, f in fiches.items():
    if not f: continue
    for g in f['groups']:
        for d in g['diagrams']:
            for r in d['rows']:
                pn_sets[slug][r['partNo']].add(d['id'])

A, OLD, NEW = [], CATS[0][0], CATS[1][0]
for slug, label, yrs in CATS:
    f = fiches[slug]
    if not f: continue
    other = NEW if slug == OLD else OLD
    for g in f['groups']:
        for d in g['diagrams']:
            img = f'fiche/{slug}/{d["id"]}.jpg'
            parts = []
            for r in d['rows']:
                painted = g['group'] == '51' and 'aint' in d['title'] or (r['supplement'] and COLOUR_WORDS.search(r['supplement'] or '') and g['group'] in ('46', '51', '52', '77', '32', '36'))
                in_other = r['partNo'] in pn_sets[other] if fiches.get(other) else None
                years = [yrs]
                if in_other: years.append(('MY2025+' if slug == OLD else 'MY2020-2024') + ' (same P/N in other catalogue)')
                notes = []
                if r['nla']: notes.append('NLA at dealer (no longer available)')
                parts.append({'ref': r['ref'], 'partNo': fmt(r['partNo']), 'name': r['name'], 'supplement': r['supplement'] or None,
                              'subOf': None, 'qty': int(r['qty']) if str(r['qty']).isdigit() else None,
                              'colour': (r['supplement'] if painted else None), 'years': years,
                              'notes': '; '.join(notes) or None})
            A.append({'code': d['id'], 'catalogue': slug, 'catalogueCodes': [g['group'], d['id']], 'group': f'{g["group"]} {g["name"]}',
                      'name': d['title'], 'diagram': img if os.path.exists(os.path.join(ROOT, img)) else None,
                      'diagrams': [img] if os.path.exists(os.path.join(ROOT, img)) else [], 'pdfPages': None, 'sourceUrl': d['url'],
                      'parts': parts})

# year differences: per group, P/N added/removed between catalogues; diagrams identical
yd = {}
if fiches[OLD] and fiches[NEW]:
    o, n = set(pn_sets[OLD]), set(pn_sets[NEW])
    grp = lambda slug, pn: sorted({i.split('_')[0] for i in pn_sets[slug][pn]})
    names = {}
    for slug in (OLD, NEW):
        for g in fiches[slug]['groups']:
            for d in g['diagrams']:
                for r in d['rows']: names.setdefault(r['partNo'], r['name'])
    by = collections.defaultdict(lambda: {'only2020_24': 0, 'only2025': 0, 'shared': 0})
    for pn in o | n:
        for gg in set(grp(OLD, pn) if pn in o else []) | set(grp(NEW, pn) if pn in n else []):
            by[gg]['shared' if pn in o and pn in n else ('only2020_24' if pn in o else 'only2025')] += 1
    keyparts = {}
    for key in ['Exhaust manifold', 'Rear silencer', 'End muffler', 'Silencer', 'Wheel', 'Rim', 'Brake disc', 'Telescopic fork', 'Fork', 'Spring strut',
                'Swing', 'Fuel tank', 'Windshield', 'Battery', 'Chain', 'Sprocket', 'Pinion', 'Crankshaft', 'Camshaft', 'Piston', 'Connecting rod', 'Throttle']:
        rows = []
        for pn in sorted(o | n):
            nm = names.get(pn, '')
            if nm.lower().startswith(key.lower()):
                rows.append({'partNo': fmt(pn), 'name': nm, 'in2020_24': pn in o, 'in2025': pn in n})
        if rows: keyparts[key] = rows[:40]
    yd = {'method': 'set comparison of 11-digit part numbers between the two dealer-fiche catalogues (all groups)',
          'counts': {'uniqueP/N_2020_24': len(o), 'uniqueP/N_2025': len(n), 'shared': len(o & n), 'only2020_24': len(o - n), 'only2025': len(n - o)},
          'byGroup': dict(sorted(by.items())), 'keyParts': keyparts}

rows_total = sum(len(a['parts']) for a in A)
uniq = len({p['partNo'] for a in A for p in a['parts']})

# verification: sample rows and re-locate in raw HTML line item
rnd = random.Random(7)
sample = [(a, p) for a in A for p in a['parts']]
sample = rnd.sample(sample, min(40, len(sample)))
ok, bad = 0, []
for a, p in sample:
    raw = os.path.join(ROOT, 'raw', 'bobs-' + a['catalogue'], f'parts_{a["code"]}.html')
    s = open(raw, errors='replace').read() if os.path.exists(raw) else ''
    pn = p['partNo'].replace(' ', '')
    items = s.split('<div class="row lineitemcell')
    hit = any(f'content="{pn}"' in it and (p['qty'] is None or re.search(r'Required qty:</div>\s*%d\s*<' % p['qty'], it)) for it in items)
    ok += bool(hit)
    if not hit: bad.append((a['catalogue'], a['code'], pn))

out = {
    'bike': 'BMW F 900 XR (K84)',
    'modelYear': 'MY2020-2024 (types 0K21/0K23) and MY2025+ (types 0R01/0R03)',
    'catalogueSources': [{'catalogue': slug, 'covers': label, 'url': f'https://www.bobsbmw.com/microfiche/series/{slug}',
                          'nature': 'BMW ETK-derived dealer parts fiche (public web pages, no login); diagrams are the BMW ETK illustrations',
                          'fetched': (fiches[slug] or {}).get('fetched'),
                          'groups': len((fiches[slug] or {}).get('groups', [])),
                          'diagrams': sum(len(g['diagrams']) for g in (fiches[slug] or {}).get('groups', []))} for slug, label, _ in CATS],
    'partNumberConventions': {
        'format': 'BMW 11-digit part number, shown grouped "GG GG D DDD DDD"; first two digits = main group (11 engine, 18 exhaust, 46 frame/bodywork, 51 body equipment, 77 accessories)',
        'colour': 'painted body parts have distinct P/Ns per colour; the colour is given in the catalogue supplement text (e.g. RACING BLUE, LIGHTWHITE UNI, GRANIT-GREY). Painted-part diagrams in group 51 are titled with the 4-character BMW paint code (WN2L, YNA5, ...)',
        'ref': 'diagram callout number as printed in the fiche; several rows can share a ref (left/right, variants)',
        'supplement': 'catalogue supplementary info: thread/size (M6X20-8.8-ZNS3), length, type (EU5), colour',
        'nla': 'flag from dealer page: no longer available',
        'sides': 'left/right per catalogue names ("left" = rider left)'},
    'yearDifferences': yd,
    'assemblies': A,
    'totals': {'assemblies': len(A), 'partRows': rows_total, 'uniqueParts': uniq,
               'byCatalogue': {slug: {'assemblies': sum(1 for a in A if a['catalogue'] == slug),
                                      'partRows': sum(len(a['parts']) for a in A if a['catalogue'] == slug)} for slug, _, _ in CATS}},
    'verification': {'pass': f'{datetime.date.today().isoformat()} build_parts.py', 'rowsChecked': len(sample), 'rowsConfirmed': ok, 'failures': bad,
                     'method': 'seeded (7) random sample; part number and required qty re-located inside the same line-item block of the cached dealer HTML'},
}
json.dump(out, open(os.path.join(ROOT, 'parts.json'), 'w'), indent=1, ensure_ascii=False)
print(json.dumps(out['totals']), json.dumps(out['verification']))
if yd: print(json.dumps(yd['counts']))
