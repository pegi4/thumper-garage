#!/usr/bin/env python3
"""Build research/aprilia-sx125/parts.json (+ fiche/ diagram copies) from the saved
motorcyclespareparts.eu (MSP) assembly pages. Downloaded HTML is treated as untrusted text.

Usage (from research/aprilia-sx125):  python3 -I _scripts/build_parts.py
"""
import hashlib, html, json, os, re, shutil, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
RAW = os.path.join(ROOT, 'raw', 'msp')
FICHE = os.path.join(ROOT, 'fiche')
BASE = 'https://www.motorcyclespareparts.eu/en/aprilia-parts/'
TODAY = '2026-12-17'

# variant-year slugs crawled -> metadata. Type codes from RDW / Giannelli / Louis (see SOURCES.md).
VARIANTS = {
    '2018-sx-125-e4-emea-off-road': dict(model='SX 125', gen='E4', market='EMEA', year=2018, typeCode='KX (VIN ZD4KXB00...)'),
    '2018-sx-125-e4-eu-off-road':   dict(model='SX 125', gen='E4', market='EU',   year=2018, typeCode='KX (VIN ZD4KXB00...)'),
    '2019-sx-125-e4-eu-off-road':   dict(model='SX 125', gen='E4', market='EU',   year=2019, typeCode='KX (VIN ZD4KXB00...)'),
    '2020-sx-125-e4-eu-off-road':   dict(model='SX 125', gen='E4', market='EU',   year=2020, typeCode='KX (VIN ZD4KXB00...)'),
    '2019-sx-125-e4-asia-off-road': dict(model='SX 125', gen='E4', market='ASIA', year=2019, typeCode='KX'),
    '2021-sx-125-e5-eu-off-road':   dict(model='SX 125', gen='E5', market='EU',   year=2021, typeCode='KT (KTB00)'),
    '2022-sx-125-e5-eu-off-road':   dict(model='SX 125', gen='E5', market='EU',   year=2022, typeCode='KT (KTB00)'),
    '2023-sx-125-e5-eu-off-road':   dict(model='SX 125', gen='E5', market='EU',   year=2023, typeCode='KT (KTB00)'),
    '2024-sx-125-e5-eu-off-road':   dict(model='SX 125', gen='E5', market='EU',   year=2024, typeCode='KT (KTB00)'),
    '2021-sx-125-e5-asia-off-road': dict(model='SX 125', gen='E5', market='ASIA', year=2021, typeCode='KT'),
    '2018-rx-125-e4-eu-off-road':   dict(model='RX 125', gen='E4', market='EU',   year=2018, typeCode='KX (VIN ZD4KXJA0... per Giannelli listing)'),
    '2021-rx-125-e5-eu-off-road':   dict(model='RX 125', gen='E5', market='EU',   year=2021, typeCode='KT (KTA00)'),
}

# MSP slug -> canonical assembly id + group (DATA-MODEL §4.3 groups)
CANON = {
    'abs-brake-system': ('abs_brake_system', 'ABS BRAKE SYSTEM', 'brakes'),
    'air-box': ('air_box', 'AIR BOX', 'fuel'),
    'big-fork': ('swingarm', 'SWINGARM', 'rear'),
    'cdi-magnets-assembly-ignition-unit': ('cdi_magneto_ignition', 'CDI MAGNETO ASSY / IGNITION UNIT', 'electrical'),
    'cdi-magneto-assy-ignition-unit': ('cdi_magneto_ignition', 'CDI MAGNETO ASSY / IGNITION UNIT', 'electrical'),
    'clutch': ('clutch', 'CLUTCH', 'drivetrain'),
    'clutch-cover': ('clutch_cover', 'CLUTCH COVER', 'engine'),
    'cooler-pump': ('water_pump', 'WATER PUMP ("COOLER PUMP")', 'cooling'),
    'water-pump': ('water_pump', 'WATER PUMP ("COOLER PUMP")', 'cooling'),
    'cooling-system': ('cooling_system', 'COOLING SYSTEM', 'cooling'),
    'crankcase-i': ('crankcase', 'CRANKCASE', 'engine'),
    'crankcases-i': ('crankcase', 'CRANKCASE', 'engine'),
    'cranckshaft': ('crankshaft', 'CRANKSHAFT (+ BALANCE SHAFT)', 'engine'),
    'swing-arm': ('swingarm', 'SWINGARM', 'rear'),
    'front-fork': ('fork', 'FRONT FORK', 'front'),
    'frame-bodywork': ('frame', 'FRAME', 'frame'),
    'footrests-stands': ('stand_footrests', 'STAND / FOOTRESTS', 'controls'),
    'crankshaft': ('crankshaft', 'CRANKSHAFT (+ BALANCE SHAFT)', 'engine'),
    'cylinder-head-cover': ('cylinder_head_cover', 'CYLINDER HEAD COVER', 'engine'),
    'cylinder-head-valves': ('cylinder_head_valves', 'CYLINDER HEAD - VALVES (+ CAMSHAFTS)', 'engine'),
    'cylinder-piston': ('cylinder_piston', 'CYLINDER - PISTON', 'engine'),
    'decals': ('decals', 'DECALS', 'bodywork'),
    'decal': ('decals', 'DECALS', 'bodywork'),
    'electrical-equipment': ('electrical_system', 'ELECTRICAL SYSTEM', 'electrical'),
    'electrical-system': ('electrical_system', 'ELECTRICAL SYSTEM', 'electrical'),
    'engine-completing-part-lever': ('engine_completing_lever', 'ENGINE / COMPLETING PART / LEVER (engine assy, front sprocket, gear lever)', 'drivetrain'),
    'flywheel-cover': ('flywheel_cover', 'FLYWHEEL COVER', 'engine'),
    'fork': ('fork', 'FRONT FORK', 'front'),
    'frame': ('frame', 'FRAME', 'frame'),
    'front-body': ('front_body', 'FRONT BODY', 'bodywork'),
    'front-cylinder-timing-system': ('timing_system', 'CYLINDER TIMING SYSTEM (cam chain)', 'engine'),
    'front-wheel': ('front_wheel', 'FRONT WHEEL', 'wheels'),
    'fuel-vapour-recover-system': ('evap_system', 'FUEL VAPOUR RECOVERY SYSTEM', 'fuel'),
    'gear-box-gear-assembly': ('gearbox_gears', 'GEARBOX - GEAR ASSEMBLY', 'drivetrain'),
    'gear-box-selector-shift-cam': ('gearbox_selector', 'GEARBOX - SELECTOR / SHIFT CAM', 'drivetrain'),
    'handle-lever-and-controls': ('handlebar_controls', 'HANDLEBAR, LEVERS AND CONTROLS', 'controls'),
    'hand-lever-and-controls': ('handlebar_controls', 'HANDLEBAR, LEVERS AND CONTROLS', 'controls'),
    'instruments': ('instruments', 'INSTRUMENTS', 'electrical'),
    'lights': ('lights', 'LIGHTS', 'electrical'),
    'locks': ('locks', 'LOCKS', 'electrical'),
    'oil-pump': ('oil_pump', 'OIL PUMP', 'cooling'),
    'rear-body': ('rear_body', 'REAR BODY', 'bodywork'),
    'rear-brake-system': ('rear_brake_system', 'REAR BRAKE SYSTEM', 'brakes'),
    'rear-wheel': ('rear_wheel', 'REAR WHEEL', 'wheels'),
    'saddle': ('saddle', 'SADDLE', 'bodywork'),
    'service-1': ('service_kit', 'SERVICE 1 (passenger footrests / side stand page, 2018 EMEA + RX E4 only)', 'controls'),
    'shock-absorber': ('shock_absorber', 'SHOCK ABSORBER', 'rear'),
    'silencer': ('exhaust', 'SILENCER / EXHAUST', 'exhaust'),
    'starter-electric-starter': ('starter', 'STARTER / ELECTRIC STARTER', 'electrical'),
    'tank': ('fuel_tank', 'FUEL TANK', 'fuel'),
    'throttle-body': ('throttle_body', 'THROTTLE BODY', 'fuel'),
    'trestle-footboards': ('stand_footrests', 'STAND / FOOTRESTS', 'controls'),
}

ROW_RE = re.compile(r'<tr class="quantity prod-sc-info device-part-row" ref="([^"]*)"(.*?)</tr>', re.S)
IMG_RE = re.compile(r'https://static\.motorcyclespareparts\.eu/msp_devices/jpg/[0-9]+/[A-Za-z0-9_()\-]+\.jpg')


def attr(block, name):
    m = re.search(r'%s="([^"]*)"' % re.escape(name), block)
    return html.unescape(m.group(1)) if m else None


def clean_name(raw):
    """Split MSP description into the catalogue name and carried-over applicability text."""
    note = None
    m = re.search(r'\s*((?:Year|Model|Country|Technical specifications?|Technical specification|Vehicle colour|Colour|Version)\s*:.*)$', raw)
    if m:
        note = m.group(1).strip(); raw = raw[:m.start()].strip()
    return raw.strip(), note


STD_RES = [
    (re.compile(r'\bM(\d+(?:[.,]\d+)?)\s*[X×x]\s*(\d+(?:[.,]\d+)?)'), 'thread'),
    (re.compile(r'\b(?:D)?(\d+(?:[.,]\d+)?)\s*[X×x]\s*(\d+(?:[.,]\d+)?)\s*[X×x]\s*(\d+(?:[.,]\d+)?)'), 'dxDxB'),
    (re.compile(r'#(\d+(?:\.\d+)?)×#(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?)'), 'washer#'),
    (re.compile(r'\bZ\s*=\s*(\d+)'), 'teeth'),
    (re.compile(r'BC(\d+(?:\.\d+)?)\s*[×x]\s*(\d+)'), 'spoke'),
]


def std_spec(name, pn):
    n = name
    kind = None
    low = n.lower()
    for k, kw in [('bolt-hex', 'hexagonal-head screw'), ('bolt-flange', 'screw w/ flange'), ('bolt-socket', 'hex socket'),
                  ('nut', 'nut'), ('nut', 'mutter'), ('washer', 'washer'), ('washer', 'scheibe'), ('oil-seal', 'dichtring'),
                  ('oil-seal', 'oil seal'), ('o-ring', 'o-ring'), ('bearing-ball', 'lager'), ('bearing-ball', 'bearing'),
                  ('circlip', 'circlip'), ('pin', 'dowel'), ('pin', 'pin'), ('spring', 'spring'), ('clip', 'clip'), ('screw', 'screw'),
                  ('screw', 'schraube'), ('other', 'speiche'), ('other', 'spoke')]:
        if kw in low:
            kind = k; break
    out = {}
    for rx, t in STD_RES:
        m = rx.search(n)
        if not m:
            continue
        f = [float(x.replace(',', '.')) for x in m.groups()]
        if t == 'thread':
            out = {'kind': kind or 'screw', 'd': f[0], 'L': f[1], 'designation': m.group(0)}
        elif t == 'dxDxB':
            out = {'kind': kind or 'other', 'd': f[0], 'D': f[1], 'B': f[2], 'designation': m.group(0)}
        elif t == 'washer#':
            out = {'kind': 'washer', 'd': f[0], 'D': f[1], 'B': f[2], 'designation': m.group(0)}
        elif t == 'teeth':
            out = {'kind': 'other', 'teeth': int(f[0]), 'designation': m.group(0)}
        elif t == 'spoke':
            out = {'kind': 'other', 'd': f[0], 'L': f[1], 'designation': 'spoke ' + m.group(0)}
        break
    return out or None


COLOUR_SUFFIX = re.compile(r'^(\d{6,})(?:000)?(W[0-9][A-Z])$')  # Derbi-style colour suffix, e.g. 86693000W5R


def main():
    os.makedirs(FICHE, exist_ok=True)
    asm = {}       # canonical id -> dict
    rowmap = {}    # (asmId, ref, partNo) -> row dict
    variant_info = []
    fiche_by_hash = {}
    for slug, meta in VARIANTS.items():
        d = os.path.join(RAW, slug)
        if not os.path.isdir(d):
            print('missing', slug, file=sys.stderr); continue
        n_asm = n_rows = 0
        for fn in sorted(os.listdir(d)):
            if not fn.endswith('.html') or fn == 'index.html':
                continue
            mslug = fn[:-5]
            if mslug not in CANON:
                print('unmapped assembly', slug, mslug, file=sys.stderr); continue
            aid, title, group = CANON[mslug]
            t = open(os.path.join(d, fn), encoding='utf-8', errors='replace').read()
            tm = re.findall(r'itemprop="name" content="([^"]*)"', t)
            msp_title = html.unescape(tm[5]) if len(tm) > 5 else mslug
            stated = re.search(r'There are (\d+) parts belonging', t)
            a = asm.setdefault(aid, {'id': 'a_' + aid, 'mspSlugs': [], 'title': title, 'mspTitles': [], 'group': group,
                                     'diagrams': [], 'sourceUrls': [], 'appliesTo': [], 'statedRowCounts': {}, 'parts': []})
            if mslug not in a['mspSlugs']: a['mspSlugs'].append(mslug)
            if msp_title not in a['mspTitles']: a['mspTitles'].append(msp_title)
            a['sourceUrls'].append(BASE + slug + '/' + mslug)
            a['appliesTo'].append(slug)
            a['statedRowCounts'][slug] = int(stated.group(1)) if stated else None
            # diagram(s)
            for url in sorted(set(IMG_RE.findall(t))):
                local = os.path.join(d, 'img', url.rsplit('/', 1)[1])
                entry = {'variant': slug, 'url': url}
                pg = re.search(r'page_(\d{4})', url)
                if pg: entry['cataloguePdfPage'] = int(pg.group(1))
                if os.path.exists(local):
                    h = hashlib.md5(open(local, 'rb').read()).hexdigest()
                    if h not in fiche_by_hash:
                        base = url.rsplit('/', 1)[1].replace('(', '').replace(')', '').lower()
                        base = re.sub(r'^aprilia_', '', base)
                        fname = f"{aid}__{base}"
                        shutil.copyfile(local, os.path.join(FICHE, fname))
                        fiche_by_hash[h] = 'fiche/' + fname
                    entry['local'] = fiche_by_hash[h]
                else:
                    entry['local'] = None
                a['diagrams'].append(entry)
            n_asm += 1
            for m in ROW_RE.finditer(t):
                ref, body = m.group(1), m.group(2)
                pn = attr(body, 'data-dl-item-id')
                q = attr(body, 'data-dl-quantity'); q = int(q) if q and q.isdigit() else None
                price = attr(body, 'data-dl-price')
                cat3 = attr(body, 'data-dl-item-category-3') or ''
                desc = re.search(r'<td class="description p-description">(.*?)</td>', body, re.S)
                unavailable = 'NO LONGER AVAILABLE' in body.upper()
                raw = None
                if desc:
                    x = re.sub(r'<p class="p-number-visible-mobile">.*?</p>', '', desc.group(1), flags=re.S)
                    x = re.sub(r'<[^>]+>', ' ', x); raw = re.sub(r'\s+', ' ', html.unescape(x)).strip()
                if not raw or raw.upper().startswith('NO LONGER AVAILABLE'):
                    raw = cat3
                name, note = clean_name(raw)
                key = (aid, ref, pn)
                r = rowmap.get(key)
                if r is None:
                    r = {'ref': ref, 'partNo': pn, 'name': name, 'qty': q, 'appliesTo': [], 'models': [], 'gens': [],
                         'years': [], 'markets': []}
                    cs = COLOUR_SUFFIX.match(pn or '')
                    if cs:
                        r['partNoBase'] = cs.group(1); r['colourSuffix'] = cs.group(2)
                    ss = std_spec(name, pn)
                    if ss: r['stdSpec'] = ss
                    if note: r['catalogueNote'] = note
                    if unavailable: r['mspStatus'] = 'no longer available from manufacturer (MSP, ' + TODAY + ')'
                    rowmap[key] = r
                    a['parts'].append(r)
                n_rows += 1
                r.setdefault('_q', {})[slug] = q
                if price and 'priceEUR' not in r:
                    try: r['priceEUR'] = float(price); r['priceDate'] = 'MSP crawl 2026-12'
                    except ValueError: pass
                if slug not in r['appliesTo']:
                    r['appliesTo'].append(slug)
                for k, v in (('models', meta['model']), ('gens', meta['gen']), ('years', meta['year']), ('markets', meta['market'])):
                    if v not in r[k]: r[k].append(v)
        variant_info.append({'id': slug.replace('-off-road', '').replace('-', '_'), 'mspSlug': slug, 'label': f"{meta['model']} {meta['gen']} ({meta['market']}) {meta['year']}",
                             'model': meta['model'], 'emission': meta['gen'], 'market': meta['market'], 'years': [meta['year']],
                             'typeCode': meta['typeCode'], 'catalogue': 'MSP-' + slug, 'assemblies': n_asm, 'rows': n_rows,
                             'url': BASE + slug})
    # alternatives + sorting
    def refkey(r):
        m = re.match(r'(\d+)', r['ref'] or '')
        return (int(m.group(1)) if m else 9999, r['ref'] or '', r['partNo'] or '')
    n_alt = 0
    for a in asm.values():
        a['parts'].sort(key=refkey)
        byref = {}
        for r in a['parts']:
            byref.setdefault(r['ref'], []).append(r)
        for ref, rs in byref.items():
            if len(rs) > 1:
                n_alt += 1
                for r in rs:
                    r['alternativeGroup'] = f"{a['id']}__r{ref}"
        for r in a['parts']:
            qs = r.pop('_q', {})
            vals = [v for v in qs.values() if v is not None]
            r['qty'] = max(vals) if vals else None
            if len(set(vals)) > 1:
                r['qtyByVariant'] = qs
                r['qtyNote'] = 'MSP default quantity differs between variant-year pages; qty = maximum (the 2018 EMEA/EU pages often show 1 where later pages show the per-vehicle count).'
            r['years'].sort(); r['src'] = {'doc': 'MSP', 'urls': [BASE + s + '/' + [x for x in a['mspSlugs']][0] for s in r['appliesTo'][:1]]}
            r['sx'] = 'SX 125' in r['models']
            r['verified'] = True
            r['verification'] = f'automated: transcribed from saved MSP page HTML (raw/msp/<variant>/<assembly>.html) [{TODAY} res-aprilia-sx125]'
            del r['sx']
    assemblies = sorted(asm.values(), key=lambda a: (a['group'], a['id']))
    ydiff = {}
    for a in assemblies:
        sx = [r for a2 in [a] for r in a2['parts'] if 'SX 125' in r['models']]
        e4 = {r['partNo']: r['name'] for r in sx if r['gens'] == ['E4']}
        e5 = {r['partNo']: r['name'] for r in sx if r['gens'] == ['E5']}
        both = sum(1 for r in sx if 'E4' in r['gens'] and 'E5' in r['gens'])
        if e4 or e5:
            ydiff[a['id']] = {'sharedE4E5': both, 'onlyE4': [f'{k} {v}' for k, v in sorted(e4.items())],
                              'onlyE5': [f'{k} {v}' for k, v in sorted(e5.items())]}
    curated = {
        'E4_to_E5_engine': 'cylinder head 1A007103 -> 1A020310; camshafts AP3CBA000675/677 -> 1A017388/1A017389; valves AP3CLA000636/637 -> 1A017492 (intake "D21") / 1A017493; valve springs AP3CHA000237 -> 1A020414; buckets CM1582xx/CM2227xx -> CM3141xx "Calibrated Cup"; piston 1A0075210A-D -> 1A0175050M-P; throttle body CM275602 -> CM316209 (with ECU); engine assy CM276804 -> CM316503',
        'E4_to_E5_intake_exhaust': 'air box 2B004169 -> 2B007500; exhaust collector 2B004713 + silencer 2B004244 + lambda B044699 -> complete exhaust pipe 2B007781 + silencer 2B007007 (+ silencer protection 2B008359)',
        'E4_to_E5_other': 'fuel tank 2B004526 -> 2B007270; decal sets per colour year (see colours.json)',
        'E4_2018_vs_2019': 'valve buckets CM2227xx (2018 lists) and CM1582xx (2018-2020) both listed under ref 8 - supersession, same thickness range 2.20-2.75 mm',
        'E5plus_2025': 'no public fiche; press release 5 Nov 2024 lists new bodywork, shorter exhaust with matt black cover, LED lighting, colour TFT, same engine output',
        'method': 'onlyE4/onlyE5 lists are computed automatically from MSP applicability (SX rows only). Because MSP lists subsets per year (see partNumberConventions.mspRowSubsets) a part listed only for E4 may still fit E5. Treat as indicative.'
    }
    sx_rows = sum(1 for a in assemblies for r in a['parts'] if 'SX 125' in r['models'])
    out = {
        'bike': 'Aprilia SX 125 (4-stroke, liquid-cooled, 2018-on; Euro 4 type KX 2018-20, Euro 5 type KT 2021-24, Euro 5+ type XS 2025-on); RX 125 sibling rows included for comparison',
        'generated_by': '_scripts/build_parts.py',
        'generated': TODAY,
        'catalogueSources': [
            {'id': 'MSP', 'url': 'https://www.motorcyclespareparts.eu/en/aprilia-parts/off-road', 'nature': 'dealer-fiche',
             'note': 'motorcyclespareparts.eu (Netherlands) online reproduction of the Aprilia/Piaggio parts catalogue: exploded diagram per assembly + ref/part no./description. Diagram file names of the 2018 EMEA set carry the source catalogue PDF page (page_00NN). Pages are public (no login). Descriptions are partly German/Spanish (Piaggio master-data text, untranslated), and some rows carry applicability text inherited from donor models (Derbi Mulhacen/Senda/GPR 125 4T); that text is kept in catalogueNote and is NOT applicability for the SX.',
             'role': 'PRIMARY BOM (refs, part numbers, descriptions, per-year applicability)'},
            {'id': 'MSP-partuse', 'url': 'https://www.motorcyclespareparts.eu/en/piaggio-parts/<partno>', 'nature': 'dealer-fiche',
             'note': 'part-number "fits" pages: used to prove engine commonality (cylinder head 1A007103 and camshafts AP3CBA000675/677 are shared by SX/RX 125 E4 and RS/Tuono 125 E4 2017-2020)'},
        ],
        'partNumberConventions': {
            'piaggioNumbers': 'Piaggio group numbers are not structured by assembly: 1Axxxxxx/1Lxxxxxx (engine, Piaggio Pontedera), 2Bxxxxxx/2Rxxxxxx/2Hxxxxxx (vehicle, 2H = decals, 2Q = documents), APxxxxxxx (ex-Aprilia Noale), CMxxxxxx (engine, Spain), 00Hxxxxxxxx/86xxxx/87xxxx (ex-Derbi, Martorelles). No maker colour code is encoded in most numbers.',
            'colourSuffix': 'Ex-Derbi body parts carry a colour suffix after the base number: W0N (black), W0B (white), W5R (red); the 2B004218000W0N style inserts 000 before the suffix. Mapping deduced from the MSP descriptions ("Front Mudguard. Red" = 86693000W5R; "Front Mudguard. Black" = 86693000W0N; "Tapa Lat.Iz.Dpsto.Blnc." = 86596100W0B, Blnc = blanco) - see colours.json.',
            'sameRefAlternatives': 'Several part numbers under one ref are alternatives: colour (decals, panels), size/class (valve buckets 2.20-2.75 mm, thrust washers 1.6-2.2 mm, piston classes M/N/O/P or A/B/C/D, crankshaft Cat.1/Cat.2) or supersession. They carry alternativeGroup.',
            'qty': 'qty = maximum over variant-years of the manufacturer quantity per vehicle that MSP pre-fills in the order field (data-dl-quantity; page text: "Each part has a recommended quantity provided by the manufacturer ... already defaulted in the quantity field"). Where a later variant-year shows a different value it is kept in qtyByVariant. Cross-check for engine fasteners: RS 125 E4 service manual torque tables (service-data.json, field qty).',
            'mspRowSubsets': 'The 2018 EMEA catalogue lists every ref; the EU/ASIA years and all E5 years list fewer rows per figure (MSP only shows rows it can supply). A part missing from a later year is therefore NOT proof that it changed; check the ref against the 2018 EMEA figure and the diagram.'
        },
        'variants': variant_info,
        'notFetched': {
            'note': 'MSP also lists these variant-years; not crawled because they are colour/market repeats of crawled years (same figure set): 2020-sx-125-e4-asia, 2022/2023/2024-sx-125-e5-asia, 2019/2020-rx-125-e4-eu, 2022-2024-rx-125-e5-eu, rx-125-e4-apac/asia/emea, rx-125-e5-asia.',
            'euro5plus_2025_on': 'No public fiche found for the 2025-on Euro 5+ SX 125 (type XS, VIN code XSB00; RX = XSA00). MSP stops at 2024. Gap.'
        },
        'yearDifferences': {'curated': curated, 'perAssembly': ydiff},
        'assemblies': assemblies,
        'totals': {
            'assemblies': len(assemblies),
            'partRows': sum(len(a['parts']) for a in assemblies),
            'partRowsSX': sx_rows,
            'uniquePartNumbers': len({r['partNo'] for a in assemblies for r in a['parts']}),
            'alternativeGroups': n_alt,
            'rowsPerVariant': {v['mspSlug']: v['rows'] for v in variant_info},
            'ficheImages': len(fiche_by_hash),
        },
    }
    json.dump(out, open(os.path.join(ROOT, 'parts.json'), 'w'), indent=1, ensure_ascii=False)
    print(json.dumps(out['totals'], indent=1))


if __name__ == '__main__':
    main()
