"""Build colours.json for the BMW F 900 XR from (a) painted-parts diagrams (group 51) of both dealer-fiche catalogues,
(b) BMW press kits and model-year press releases, (c) photo-sampled approximate sRGB from studio press photos.
Usage: python3 -I build_colours.py <bike-dir>
"""
import json, os, re, sys, subprocess
ROOT = sys.argv[1]
CATS = ['f-900-xr-0k21-0k23-ece', 'f-900-xr-25-0r01-0r03-ece']

charts = {}
alloc = []
for slug in CATS:
    p = os.path.join(ROOT, 'fiche', slug, 'fiche.json')
    if not os.path.exists(p): continue
    f = json.load(open(p))
    for g in f['groups']:
        for d in g['diagrams']:
            if g['group'] != '51' or not re.search(r'pain', d['title'], re.I): continue
            m = re.search(r'\b([A-Z0-9]{4})\b[ ,]+(.*)$', d['title'].replace('Pain parts', 'Painted parts'))
            code, name = (m.group(1), m.group(2).strip(' ,')) if m else (None, d['title'])
            key = f'{code}'
            charts.setdefault(key, {'code': code, 'catalogueName': name, 'catalogues': [], 'diagrams': []})
            charts[key]['catalogues'].append(slug); charts[key]['diagrams'].append({'catalogue': slug, 'id': d['id'], 'image': f'fiche/{slug}/{d["id"]}.jpg', 'url': d['url']})
            for r in d['rows']:
                alloc.append({'paintCode': code, 'catalogue': slug, 'ref': r['ref'], 'partNo': r['partNo'], 'part': r['name'], 'colour': r['supplement'], 'nla': r['nla']})

S = {
 'PK2019': 'press kit 11/2019 (T0301997EN) pp.6, 28-29: text/presskit-2019-EN.raw.txt',
 'MY2022': 'BMW model revision measures MY2022 (T0336232EN, page no longer served; quoted via paultan.org 2021-07-02 and motorradonline.de)',
 'MY2023': 'BMW Motorrad model maintenance measures for model year 2023 (T0401533EN): text/press-MY2023-T0401533EN.txt',
 'MY2024': 'BMW Motorrad model update measures for model year 2024 (T0422235EN): text/press-MY2024-T0422235EN.txt',
 'PK2024': 'press kit 11/2024 (T0446319EN) model revision MY2025: text/presskit-2024-EN.raw.txt',
 'MY2027': 'BMW Motorrad model update for model year 2027 (T0458673EN): no F 900 XR colour change listed',
}
MY = [
 {'year': 'MY2020-2021 (from 11/2019)', 'variant': 'Basic', 'name': 'Light White (Lightwhite uni)', 'code': 'YNB5', 'secondary': 'Granite Grey metallic matt tank centre cover and radiator trim; silver rims',
  'source': 'PK2019', 'quote': 'In addition to Light White, the new F 900 XR offers the two Style variants Style Exclusive in Galvanic Gold metallic and Sport in Racing Red.',
  'codeEvidence': 'fiche 51_z010 "Painted parts YNB5 light-white unicolor": tank cover centre GRANIT-GREY'},
 {'year': 'MY2020-2021', 'variant': 'Style Exclusive', 'name': 'Galvanic Gold metallic', 'code': 'WN2Z', 'secondary': 'Granite Grey metallic matt tank cover/radiator trim, Midnight Black rims, hand protectors, "Exclusive" inscription',
  'source': 'PK2019', 'quote': 'Style Exclusive in Galvanic Gold metallic gives the new F 900 XR a particularly refined appearance.', 'codeEvidence': 'fiche 51_a898 "Painted parts WN2Z galvanic gold"',
  'until': 'dropped for MY2022 ("Style Exclusive in Galvanic Gold metallic no longer an option", paultan.org; "muss aber auf den Style Exclusive in Galvanic Gold metallic verzichten", motorradonline.de)'},
 {'year': 'MY2020-2022', 'variant': 'Style Sport', 'name': 'Racing Red (uni)', 'code': 'YNA5', 'secondary': 'Granite Grey metallic matt tank cover/radiator trim, black rims, gold anodised fork slider tubes, tinted Sport windscreen, "Sport" inscription',
  'source': 'PK2019', 'quote': 'Style Sport variant in Racing Red brings out the sporty DNA of the new F 900 XR.', 'codeEvidence': 'fiche 51_a906 "Painted parts YNA5 racing-red unicolor"; fiche 31_1410 "Fork tube, gold"',
  'until': 'MY2023: "New Style Sport Racing blue metallic with engine spoiler. Racing red no longer available." (T0401533EN)'},
 {'year': 'MY2022-2023 (from 07/2021)', 'variant': 'Style Triple Black', 'name': 'Blackstorm metallic', 'code': 'WND2', 'secondary': 'hand protectors included; black engine/wheels',
  'source': 'MY2022', 'quote': 'the F900XR adventure-tourer gets Style Triple Black with Black Storm Metallic 2 and hand protectors (paultan.org); "im neuen Style Triple Black in Blackstorm metallic inklusive Handschutz" (motorradonline.de)',
  'codeEvidence': 'fiche 51_c401 "Painted parts WND2 black-storm met."; MY2024 release: "Black: Blackstorm met. No longer available" -> the pre-2024 Triple Black paint was "Blackstorm met." (WND2); paultan\'s "2" suffix conflicts'},
 {'year': 'MY2023 (from 06/2022)', 'variant': 'Style Sport', 'name': 'Racing blue metallic', 'code': 'WN2L', 'secondary': 'Mineral grey metallic tank cover/radiator trim; engine spoiler',
  'source': 'MY2023', 'quote': 'New Style Sport Racing blue metallic with engine spoiler. Racing red no longer available.', 'codeEvidence': 'fiche 51_b695 "Painted parts WN2L Racing blue" (tank cover MINERALGRAU MET); T0401533EN colour list "BMW F 900 XR, Racing blue metallic (06/2022)"'},
 {'year': 'MY2024', 'variant': 'Basic', 'name': 'Lightwhite uni 2', 'code': 'YN4B', 'secondary': 'Mineral grey met. matt radiator/middle cover; engine Avus Black met. matt; wheels Night Black; fork tube black',
  'source': 'MY2024', 'quote': 'BMW F 900 XR. Version Basic: Lightwhite uni 2. Lightwhite uni no longer available.', 'codeEvidence': 'fiche 51_c400 "Painted parts YN4B light white" (tank cover MINERALGRAU MET)'},
 {'year': 'MY2024', 'variant': 'Triple Black', 'name': 'Blackstorm metallic 2', 'code': 'WN2U', 'secondary': 'Mineral grey grill cover',
  'source': 'MY2024', 'quote': 'Version Triple Black: Blackstorm met 2. Black: Blackstorm met. No longer available.', 'codeEvidence': 'fiche 51_z984 "Painted parts WN2U black storm met. 2"'},
 {'year': 'MY2024', 'variant': 'Sport', 'name': 'Racingblue metallic 2', 'code': 'WN4C', 'secondary': 'Mineral grey met. tank cover',
  'source': 'MY2024', 'quote': 'Version Sport: Racingblue met 2. Racingblue met. No longer available.', 'codeEvidence': 'fiche 51_c402 "Pain parts, WN4C, Racing Blue, met. 2"'},
 {'year': 'MY2025-2027 (model revision, from 10/2024)', 'variant': 'Basic', 'name': 'Racing Red', 'code': None, 'secondary': 'black engine, seat and wheels; matt Mineral Grey radiator grille',
  'source': 'PK2024', 'quote': 'The basic version in Racing Red with black for the engine, seat and wheels and a matt Mineral Grey radiator grille emphasises the dynamic character of the F 900 XR.'},
 {'year': 'MY2025-2027', 'variant': 'Triple Black', 'name': 'Blackstorm metallic', 'code': None, 'secondary': 'black engine, seat and wheels; radiator grille Mineralgrey metallic matt',
  'source': 'PK2024', 'quote': 'The Triple Black variant features Blackstorm metallic with black for the engine, seat and wheels. The radiator grille in Mineralgrey metallic matt adds a subtle accent.'},
 {'year': 'MY2025-2027', 'variant': 'Sport', 'name': 'Lightwhite with Racingblue metallic', 'code': None, 'secondary': 'black drivetrain and seat; engine spoiler and radiator grille in Racing Blue metallic; red-painted wheels (photo P90579158)',
  'source': 'PK2024', 'quote': 'The Lightwhite with Racingblue metallic paint finish is complemented by the black drivetrain and black seat. The engine spoiler and radiator grille in Racing Blue metallic blend in harmoniously.'},
]
# attach 2025 codes from the 0R01 catalogue where the names match
for m in MY:
    if m['code'] is None:
        want = {'Racing Red': r'red', 'Blackstorm metallic': r'black', 'Lightwhite with Racingblue metallic': r'blue|white'}[m['name']]
        hits = [c for c in charts.values() if CATS[1] in c['catalogues'] and re.search(want, c['catalogueName'], re.I)]
        m['codeCandidates2025'] = [f"{c['code']} {c['catalogueName']}" for c in hits]

# verification of quotes against local text where available
def present(path, q):
    try:
        t = re.sub(r'\s+', '', open(os.path.join(ROOT, path), errors='replace').read())
        return re.sub(r'\s+', '', q) in t
    except OSError:
        return None
PATH = {'PK2019': 'text/presskit-2019-EN.raw.txt', 'MY2023': 'text/press-MY2023-T0401533EN.txt', 'MY2024': 'text/press-MY2024-T0422235EN.txt', 'PK2024': 'text/presskit-2024-EN.raw.txt'}
for m in MY:
    v = present(PATH[m['source']], m['quote']) if m['source'] in PATH else None
    m['verified'] = bool(v); m['verification'] = 'quote found in ' + PATH[m['source']] if v else ('secondary web sources (WebFetch 2026-12-17), BMW page not served' if m['source'] == 'MY2022' else 'quote NOT found')

photo = {
 'note': 'approximate sRGB, median of 25x25 px patches on BMW studio press photos (lit, JPEG, not a paint specification); script _scripts/sample_colours.py. Use as starting albedo only.',
 'samples': [
  {'paint': 'Racing Red (MY2025 basic)', 'srgb': '#db2d2b', 'image': 'P90579160', 'px': [2150, 1075], 'patch_sd': 7.4},
  {'paint': 'Mineral Grey metallic matt (radiator grille, MY2025)', 'srgb': '#515254', 'image': 'P90579160', 'px': [2620, 1330], 'patch_sd': 2.4},
  {'paint': 'engine black (drivetrain, MY2025)', 'srgb': '#1f1f1f', 'image': 'P90579160', 'px': [2150, 1800], 'patch_sd': 10.2},
  {'paint': 'Lightwhite (MY2025 Sport)', 'srgb': '#e7e7e7', 'image': 'P90579158', 'px': [2150, 1075], 'patch_sd': 3.9},
  {'paint': 'Racingblue metallic (MY2025 Sport)', 'srgb': '#2b6acc', 'image': 'P90579158', 'px': [2500, 1480], 'patch_sd': 2.9},
  {'paint': 'Blackstorm metallic (MY2025 Triple Black)', 'srgb': '#242422', 'image': 'P90579159', 'px': [2150, 1075], 'patch_sd': 6.1}]}

out = {
 'bike': 'BMW F 900 XR (K84) MY2020-2027',
 'colourCodeSystem': 'BMW Motorrad 4-character paint codes (e.g. YNB5, WN2Z) as used in ETK painted-parts diagrams; painted parts get colour-specific 11-digit part numbers with the colour in the supplement text. Y-prefix codes are uni (solid), W-prefix metallic (observed pattern, not documented).',
 'sources': [{'id': k, 'ref': v} for k, v in S.items()] + [{'id': 'FICHE', 'ref': 'parts.json / fiche/<catalogue>/fiche.json group 51 painted-parts diagrams'}],
 'colourCharts': charts,
 'modelYearColours': MY,
 'perPartAllocation': alloc,
 'nonBodyFinishes': [
  {'item': 'Frame', 'finish': 'black (steel bridge frame, mostly hidden under panels)', 'source': 'press photos', 'verified': False},
  {'item': 'Engine', 'finish': 'MY2020-23 black/grey with silver covers; MY2024 basic "Engine Avus Black met. mat"; MY2025 all versions black drivetrain', 'source': 'MY2024 release; PK2024', 'verified': True},
  {'item': 'Wheels', 'finish': 'MY2020 basic silver rims, Exclusive/Sport Midnight Black; MY2024 basic Night Black uni; MY2025 black (basic, Triple Black) / red (Sport, photo)', 'source': 'PK2019, MY2024, PK2024, P90579158', 'verified': True},
  {'item': 'Fork', 'finish': 'Style Sport MY2020-22 gold anodised fixed tubes (fiche "Fork tube, gold"); others black', 'source': 'PK2019; fiche 31_1410', 'verified': True},
  {'item': 'Exhaust', 'finish': 'brushed stainless headers/box/silencer, dark end cap', 'source': 'press photos', 'verified': False},
  {'item': 'Seat', 'finish': 'black', 'source': 'PK2024', 'verified': True}],
 'photoSampledApprox': photo,
 'notes': ['MY2022 BMW release (T0336232EN) is no longer served by press.bmwgroup.com; colour facts for MY2022 come from two press-derived secondary sources.',
           'The years a paint code was valid are inferred by matching catalogue colour names to dated press releases; dealer fiche does not show production dates.',
           'Engine spoiler accessory: body colour, Racing Red or Granite Grey metallic matt (PK2019).']}
json.dump(out, open(os.path.join(ROOT, 'colours.json'), 'w'), indent=1, ensure_ascii=False)
print(len(charts), 'paint codes;', len(MY), 'model-year colour rows;', len(alloc), 'allocation rows;', sum(m['verified'] for m in MY), 'verified')
for c in charts.values(): print(' ', c['code'], c['catalogueName'], [x[:12] for x in c['catalogues']])
for m in MY:
    if 'codeCandidates2025' in m: print(m['name'], m['codeCandidates2025'])
    if not m['verified']: print('unverified:', m['year'], m['name'], m['verification'])
