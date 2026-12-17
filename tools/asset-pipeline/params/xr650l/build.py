#!/usr/bin/env python3
"""Build the XR650L parameter tables (MODELING-PLAN stage 0.1 + 0.3).

Reads   research/xr650l/dimensions.json, research/xr650l/service-data.json
        + follow-up research 2026-12-16 (research/xr650l/FOLLOWUP.md, OWNER-MEASUREMENTS.md and the two research/*-SUMMARY.md
          files): values with no dimensions.json entry are entered here with FU(...) and a SOURCES id (raw paths in refs);
          the merge log (old -> new) is written to index.json "followupMerge".
Writes  tools/asset-pipeline/params/xr650l/{keymap.json, index.json, <assembly>.json, geometry.js}

Every value is pulled from the research JSON by key (no retyping) or is computed here with its formula and
inputs, or is an explicit estimate with a tolerance. Record format (task spec):
    { value, unit, tag, source, tol?, verified, min?, max?, limit?, note?, formula?, inputs?, components? }
tag  in oem-manual | oem-brochure | aftermarket-spec | owner-measured | derived | estimated
Coordinates: project frame, metres, +X forward, +Y up, +Z rider's right, rear axle x = 0, ground y = 0.

Run:  python3 -I tools/asset-pipeline/params/xr650l/build.py      (then check.py)
"""
import json, math, os, re, sys, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
RES = os.path.join(ROOT, 'research', 'xr650l')
BIKE = 'xr650l'

DIMS = {e['key']: e for e in json.load(open(os.path.join(RES, 'dimensions.json')))['entries']}
SD_RAW = json.load(open(os.path.join(RES, 'service-data.json')))
SD = {f'{sec}[{i}]': r for sec, rows in SD_RAW['sections'].items() for i, r in enumerate(rows)}

TAGS = {'oem-manual', 'oem-brochure', 'aftermarket-spec', 'owner-measured', 'derived', 'estimated'}

# ───────────────────────────── source registry ─────────────────────────────
SOURCES = {
    'SM93': {'title': 'Honda XR650L Service Manual 1993 MY (61MY600?)', 'nature': 'oem-manual',
             'url': 'https://archive.org/details/honda-xr-650-l-service-manual',
             'local': 'research/xr650l/raw/archive-org-honda-xr650l-sm/Honda_XR650L_Service_Manual.pdf (page renders research/xr650l/pages/sm1993-p-*.png)'},
    'OM02': {'title': 'Honda XR650L Owner\'s Manual 2002 (US)', 'nature': 'oem-manual',
             'local': 'research/xr650l/raw/gdrive-enduroteam-xr650l-om/XR650L-2002.pdf'},
    'OM18': {'title': 'Honda XR650L Owner\'s Manual 2018 (31MGW660)', 'nature': 'oem-manual',
             'url': 'https://2rom-prd-data.hondamotopub.com/om/AHM/XR650L/2018/XR650L_31MGW660_0.pdf',
             'local': 'research/xr650l/raw/hondamotopub-om-2018/XR650L_31MGW660_0.pdf'},
    'OM18-ILL': {'title': 'OM18 p.16 "Parts Location" right-side vector illustration, rendered 600 dpi and scaled '
                          'wheelbase 1455 mm = 1106.9 px (1.3145 mm/px); rear tyre drawn ~6% small (perspective)',
                 'nature': 'oem-manual (geometry read off a drawing => tag estimated)',
                 'local': 'research/xr650l/pages/om2018-p-020_rightside_mmgrid.png'},
    'OM21': {'title': 'Honda XR650L Owner\'s Manual 2021', 'nature': 'oem-manual',
             'local': 'research/xr650l/raw/jimdo-2021-owners-manual/2021-XR650L-owners-manual.pdf'},
    'HN': {'title': 'American Honda XR650L press spec sheets 2008/2012/2017/2020/2021/2024', 'nature': 'oem-brochure',
           'local': 'research/xr650l/text/hondanews-*.txt'},
    'CMS06': {'title': 'Honda parts catalogue 2001-2006 (CMSNL 2006 USA listing) - primary BOM', 'nature': 'oem-manual',
              'url': 'https://www.cmsnl.com/honda-xr650l-2006-6-usa_model35344/partslist/',
              'local': 'research/xr650l/parts.json, research/xr650l/fiche/E_*.gif F_*.gif'},
    'CMS98': {'title': 'Honda parts catalogue 1993-2000 (CMSNL 1998 W USA listing)', 'nature': 'oem-manual',
              'url': 'https://www.cmsnl.com/honda-xr650l-1998-w-usa_model7794/partslist/',
              'local': 'research/xr650l/fiche/cmsnl-xr650l-1998-usa-partslist.json, fiche/cms98_*.gif'},
    'PZ': {'title': 'partzilla Honda fiche 2009-2018 (Wayback copies)', 'nature': 'oem-manual',
           'local': 'research/xr650l/data/wayback_partzilla.json'},
    'JT': {'title': 'JT Sprockets JTF1309 / JTR301 drawings', 'nature': 'aftermarket-spec',
           'local': 'research/xr650l/raw/jtsprockets/'},
    'WRS': {'title': 'WRS HO03FI front disc listing (256/144/4, 4 holes 10.5, spacing 166)', 'nature': 'aftermarket-spec',
            'url': 'https://www.wrs.it/en/used-showcase/186760-ho03fi-left-braking-front-disc-r-fix-honda-xr-l-650-1993-2017.html'},
    'PROX': {'title': 'ProX 03.1660 con-rod kit listing (oro2u; HTTP 403 on re-fetch). Superseded as the citation by PROX-WB + PE-0923 '
                      '(follow-up 2026-12-16)', 'nature': 'aftermarket-spec',
             'url': 'https://oro2u.com/connecting-rod-xr650l-nx650-prox-03-1660'},
    # ── follow-up research 2026-12-16 (research/xr650l/FOLLOWUP.md, OWNER-MEASUREMENTS.md, research/*-SUMMARY.md) ──
    'PROX-WB': {'title': 'ProX 03.1660 complete con-rod kit page, Wayback 2024-09-16 (readable): c-c 132.00, BE bore 45.00, BE width 23.00, '
                         'overall 179.00, pin-end bore 24.00, pin-end width 23.00, shaft 97.50. Fitment XR650L 93-20, FMX650, SLR650, NX650',
                'nature': 'aftermarket-spec',
                'url': 'http://web.archive.org/web/20240916032300/https://www.pro-x.com/product/engine/bottom-end/connecting-rod-kit/prox-complete-connecting-rod-kit-30/',
                'local': 'research/xr650l/raw/followup-prox-wayback-rodkit-031660/'},
    'PE-0923': {'title': 'Parts Europe 0923-0241 (= ProX 03.1660) product page, same numbers as PROX-WB; Offroad 2026 catalogue p.1223 '
                         'fitment XR 650L 93-16 / NX650 88-02 / FMX650 / SLR650', 'nature': 'aftermarket-spec',
                'url': 'https://www.partseurope.eu/en/product/connecting-rod/09230241',
                'local': 'research/xr650l/raw/followup-partseurope-prox-031660/'},
    'WOESSNER': {'title': 'Woessner Powersports Catalogue 2022 pp.86-87: 8564D200 XR 650 L 1993-2021, 100.00 bore, 82.00 stroke, '
                          'compression height 29.00, 8.3:1, flat top, pin WP057-SP', 'nature': 'aftermarket-spec',
                 'url': 'https://www.woessner-kolben.de/fileadmin/Downloads/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf',
                 'local': 'research/xr650r/raw/followup-woessner-powersports-catalogue-2022/'},
    'WISECO03': {'title': 'Wiseco 2003 catalogue: XR650L 1996-98 100 x 82 (stroke cross-check)', 'nature': 'aftermarket-spec',
                 'url': 'https://www.mpsracing.com/instructions/Wiseco/2003_CB.pdf',
                 'local': 'research/xr650r/raw/followup-mpsracing-wiseco-2003-catalog/'},
    'TEK': {'title': 'Teknik Motorsport XR650L (electric start) suspension spec pages 1993/94/95/98/2000/2005 (identical): stock Showa '
                     'eye-to-eye 375 mm, stroke 83 mm, shaft 14 mm, body ID 46 mm, wheel travel 280 mm, N2 285 psi (does NOT match '
                     'OEM 1471 kPa = 213 psi -> medium confidence). No page after 2005.', 'nature': 'aftermarket-spec',
            'url': 'https://www.teknikmotorsport.com/bike-suspension-parts/honda/xr650l-electric-start/1995/',
            'local': 'research/xr650l/raw/followup-teknikmotorsport/'},
    'ADV-MCCOYBOY': {'title': 'ADVrider thread 857578, MCCOYBOY 22 Jan 2013 (search extract; page behind bot-check, not archived): '
                              '1993-94 shock 14.5 in (368 mm), 1995-on 14.88 in (378 mm) eye-to-eye, 46 mm body',
                     'nature': 'owner-measured', 'url': 'https://www.advrider.com/f/threads/rear-shock-needed-for-a-xrl650-what-fits.857578/',
                     'local': 'research/xr650l/OWNER-MEASUREMENTS.md (quote only)'},
    'BIA-1999': {'title': 'Back in Action Powersports used-part listing: 1999 XR650L shock 52410-MY6-771 "measures 15 in from eye to eye" (381 mm)',
                 'nature': 'owner-measured',
                 'url': 'https://backinactionpowersports.com/products/1999-honda-xr650l-rear-shock-damper-showa-52410-my6-771-coilover-coil-over',
                 'local': 'research/xr650l/OWNER-MEASUREMENTS.md (quote only)'},
    'STEBBINS': {'title': 'thestebbins.com lowering-link blog: "Stock link is 3 1/4 in" (rounded; c-c not stated; no year)', 'nature': 'owner-measured',
                 'url': 'https://thestebbins.com/michael/which-is-the-best-lowering-link-for-xr650l/',
                 'local': 'research/xr650l/raw/followup-thestebbins/'},
    'TWTEX': {'title': 'Two Wheeled Texans RSW triples thread post #6: stock XRL offset "22mm from what I have read" (hearsay)',
              'nature': 'owner-measured (downgraded: hearsay)',
              'url': 'https://www.twtex.com/forums/threads/rsw-xr650l-conversion-triples-complete.110554/',
              'local': 'research/xr650l/raw/followup-twtex-rsw-conversion-triples/'},
    'EBC-6010': {'title': 'EBC MD6010D fixed disc (brixiamoto listing): OD 256, ID 144.2, "PCD 166 mm", 4 x 10.5 holes, 4 mm; fits '
                          'NX650 1988-2000, XL600V 1997-2000, XR L 650 1993-1996, XR600R 1985-87', 'nature': 'aftermarket-spec',
                 'url': 'https://www.brixiamoto.com (EBC MD6010D page)', 'local': 'research/nx650/raw/followup-ebc-brixia/'},
    'MCN-ADV': {'title': 'MCN comparison chart relayed on ADVrider ("Flagger, Mar 2008): XR peg-to-ground 16 in, seat 37.0 in (magazine figure)',
                'nature': 'owner-measured (magazine relay)',
                'url': 'https://www.advrider.com/f/threads/which-bike-has-more-room-between-pegs-and-seat.317741/',
                'local': 'research/xr650l/OWNER-MEASUREMENTS.md'},
    'HDR-SELLERS': {'title': 'Header size seller claims: Dirt Bike Africa "standard header 27 mm inside diameter"; torqueandthrottle '
                             '"approximately 29 mm" (no method). No owner caliper.', 'nature': 'aftermarket-spec',
                    'url': 'https://dirtbikeafrica.com/product/header-pipe-for-1993-2019-honda-xr650l',
                    'local': 'research/xr650l/OWNER-MEASUREMENTS.md'},
    'VALVE-AM2': {'title': 'Rams Head KPMI head kit 30-33490 (stock size: IN head 36.00, EX head 31.00) and Ferrea F0137 (36 mm stock-size '
                           'intake, XR650L 1993-99) - links only, not archived', 'nature': 'aftermarket-spec',
                  'local': 'research/xr650l/OWNER-MEASUREMENTS.md'},
    'OM18-P81': {'title': 'OM18 p.81 "Adjusting the Rear Suspension - Rebound Damping" figure: adjuster at the LOWER end of the shock '
                          '(below the spring, at the lower clevis)', 'nature': 'oem-manual',
                 'local': 'research/xr650l/raw/hondamotopub-om-2018/XR650L_31MGW660_0.pdf (pdf p.85)'},
    'SM93-12-6': {'title': 'SM93 p.12-6 "Shock Absorber Removal/Installation" figure (pages/sm1993-p-138.png): upper bolt in a bracket on '
                           'the cross-member at the top of the rear frame uprights; shock link + shock arm directly under the bottom of '
                           'the uprights; lower bolt reached after dropping the link ("raise the swingarm slowly")', 'nature': 'oem-manual',
                  'local': 'research/xr650l/pages/sm1993-p-138.png'},
    'KPMI': {'title': 'Kibblewhite 30-3003 / 30-3004 valves, 30-33490 head kit listings (unconfirmed)', 'nature': 'aftermarket-spec'},
    'EBAY-RIM': {'title': 'Excel rim listings 21x1.60 / 18x2.15 (eBay category page only, low confidence)', 'nature': 'aftermarket-spec'},
    'MTX': {'title': 'MTX rear disc listing (firestorm; 404 on re-fetch)', 'nature': 'aftermarket-spec'},
    'ALLBALLS': {'title': 'All Balls 22-1021 / 28-1020 bearing kit listings', 'nature': 'aftermarket-spec'},
    'HF113': {'title': 'HiFlo HF113 oil filter listing', 'nature': 'aftermarket-spec'},
    'HOTCAMS': {'title': 'Hot Cams 1004-1 stage 1 listing (NOT stock)', 'nature': 'aftermarket-spec'},
    'WISECO': {'title': 'Wiseco 4562M piston listings', 'nature': 'aftermarket-spec'},
    'NGK': {'title': 'NGK designation system (not fetched)', 'nature': 'aftermarket-spec'},
    'THIS': {'title': 'params-xr650l task 2026-12-16: computed or read here (formula/method in the record)', 'nature': 'derived'},
}


def doc_of_dims(e):
    s = e.get('source') or {}
    u, n, t = s.get('url') or '', s.get('note') or '', s.get('type')
    if 'archive.org/details/honda-xr-650-l' in u:
        doc = 'SM93'
    elif 'hondamotopub' in u:
        doc = 'OM18-ILL' if (t in ('estimated', 'derived') and ('illustration' in n or 'p.16' in n or 'Parts Location' in n)) else 'OM18'
    elif 'hondanews' in u:
        doc = 'HN'
    elif 'honda-xr650l-2006' in u:
        doc = 'CMS06'
    elif 'honda-xr650l-1998' in u:
        doc = 'CMS98'
    elif 'partzilla' in u:
        doc = 'PZ'
    elif 'jtsprockets' in u:
        doc = 'JT'
    elif 'wrs.it' in u:
        doc = 'WRS'
    elif 'prox' in u:
        doc = 'PROX'
    elif 'kibblewhite' in u or 'lutzka' in u or 'ramshead' in u:
        doc = 'KPMI'
    elif 'ebay' in u:
        doc = 'EBAY-RIM'
    elif 'firestorm' in u:
        doc = 'MTX'
    elif 'all-balls' in u:
        doc = 'ALLBALLS'
    elif 'hf113' in u.lower():
        doc = 'HF113'
    elif 'hot-cams' in u:
        doc = 'HOTCAMS'
    elif 'wis' in u:
        doc = 'WISECO'
    elif 'ngk' in u:
        doc = 'NGK'
    else:
        doc = u.split('/')[2] if '//' in u else 'unknown'
    if 'Owner\'s Manual 2018' in n and doc == 'SM93':
        doc = 'OM18'
    if doc == 'OM18-ILL':
        return doc, '16 (pdf p.20)'
    m = re.search(r'page (\d+-\d+)', n) or re.search(r'\bp\.\s?(\d+(?:-\d+)?)', n)
    return doc, (m.group(1) if m else None)


SD_NATURE = {'SM93': 'oem-manual', 'SM93-ZIP': 'oem-manual', 'OM02': 'oem-manual', 'OM18': 'oem-manual',
             'OM21': 'oem-manual', 'HN08': 'oem-brochure', 'HN12': 'oem-brochure', 'HN17': 'oem-brochure',
             'HN24': 'oem-brochure', 'CMS98': 'oem-manual', 'KPMI': 'aftermarket-spec', 'EBAY-RIM': 'aftermarket-spec'}

# ───────────────────────────── record builders ─────────────────────────────
KEYMAP = {}      # canonical key -> {assembly, sources[], ...}
ALL = {}         # canonical key -> record (for derivations)
ASM = {}         # assembly -> {key: record}
GAPS = {}        # assembly -> [ {key, note} ]
CUR = [None]     # current assembly


def asm(name):
    CUR[0] = name
    ASM.setdefault(name, {})
    GAPS.setdefault(name, [])


def put(key, rec, refs=()):
    assert key not in ALL, f'duplicate canonical key {key}'
    assert rec['tag'] in TAGS, (key, rec['tag'])
    if rec['tag'] == 'estimated':
        assert rec.get('tol') is not None, f'estimated key {key} lacks tol'
    rec.setdefault('verified', False)
    ASM[CUR[0]][key] = rec
    ALL[key] = rec
    srcs = list(refs)
    ref = (rec.get('source') or {}).get('ref')
    if ref and ref not in srcs:
        srcs.insert(0, ref)
    for r in rec.get('also', []):
        if r not in srcs:
            srcs.append(r)
    KEYMAP[key] = {'assembly': CUR[0], 'sources': srcs, 'tag': rec['tag'],
                   **({'inputs': rec['inputs']} if rec.get('inputs') else {})}
    return rec


def gap(key, note):
    GAPS[CUR[0]].append({'key': key, 'note': note})


def num(x):
    return round(x, 6) if isinstance(x, float) else x


def scale(v, f):
    if f == 1:
        return v
    if isinstance(v, list):
        return [scale(x, f) for x in v]
    return num(v * f) if isinstance(v, (int, float)) else v


def D(key, canon=None, f=1.0, unit=None, tag=None, tol=None, note=None, also=(), **extra):
    """Record pulled from dimensions.json by its key (the entry id)."""
    e = DIMS[key]
    doc, page = doc_of_dims(e)
    src = {'doc': doc, 'ref': f'dimensions.json#{key}'}
    if page:
        src['page'] = page
    if e['source'].get('note'):
        src['note'] = e['source']['note']
    if e['source'].get('url'):
        src['url'] = e['source']['url']
    if e.get('partNo'):
        src['partNo'] = e['partNo']
    orig_tag = e['source'].get('type')
    rec = {'value': scale(e['value'], f), 'unit': unit or e.get('unit'), 'tag': tag or orig_tag, 'source': src}
    v = e.get('verified')
    rec['verified'] = bool(v)
    if v is None:
        rec['verification'] = 'unchecked by verify-xr650l'
    elif v is False:
        rec['verification'] = (e.get('verifiedBy') or 'verified:false')
    if tag and tag != orig_tag:
        rec['sourceTag'] = orig_tag
    unc = e.get('uncertainty')
    if tol is not None:
        rec['tol'] = tol
    elif unc:
        m = re.search(r'([\d.]+)', unc)
        rec['tol'] = num(float(m.group(1)) * f)
    if note:
        rec['note'] = note
    if e.get('verifierNote'):
        rec['verifierNote'] = e['verifierNote']
    if also:
        rec['also'] = list(also)
    rec.update(extra)
    put(canon or key, rec)
    return rec


RANGE = re.compile(r'^\s*([\d.]+)\s*-\s*([\d.]+)\s*$')


def S(ref, canon, f=1.0, unit=None, tag=None, tol=None, note=None, value=None, also=(), **extra):
    """Record pulled from service-data.json (ref = 'section[i]'). Ranges become {min,max,value=midpoint}."""
    r = SD[ref]
    s = r.get('source') or {}
    doc = s.get('doc')
    src = {'doc': doc, 'ref': f'service-data.json#{ref}', 'item': r.get('item')}
    if s.get('page'):
        src['page'] = s['page']
    rec = {}
    raw = r.get('value') if r.get('value') is not None else r.get('standard')
    if value is not None:
        rec['value'] = value
        rec['printed'] = raw
    elif isinstance(raw, str) and RANGE.match(raw):
        a, b = map(float, RANGE.match(raw).groups())
        rec['value'] = num((a + b) / 2 * f)
        rec['min'] = num(a * f)
        rec['max'] = num(b * f)
    else:
        rec['value'] = scale(raw, f) if isinstance(raw, (int, float)) else raw
    lim = r.get('service_limit')
    if lim is not None:
        rec['limit'] = lim
    rec['unit'] = unit or r.get('unit')
    rec['tag'] = tag or SD_NATURE.get(doc, 'oem-manual')
    rec['source'] = src
    rec['verified'] = bool(r.get('verified'))
    if r.get('verified') is None:
        rec['verification'] = 'unchecked by verify-xr650l'
    if tol is not None:
        rec['tol'] = tol
    n = ' '.join(x for x in [r.get('note'), note] if x)
    if n:
        rec['note'] = n
    if also:
        rec['also'] = list(also)
    rec.update(extra)
    put(canon, rec)
    return rec


def DER(canon, value, unit, formula, inputs, tol=None, note=None, tag=None, **extra):
    """Derived record. tag = estimated if any input is estimated (then tol is required), else derived."""
    ins = [ALL[k] for k in inputs if k in ALL]
    est = any(i['tag'] == 'estimated' for i in ins)
    t = tag or ('estimated' if est else 'derived')
    rec = {'value': num(value) if not isinstance(value, list) else [num(x) for x in value], 'unit': unit, 'tag': t,
           'source': {'doc': 'THIS', 'note': 'computed in build.py'}, 'formula': formula, 'inputs': list(inputs),
           'verified': all(i.get('verified') for i in ins) and not est and t != 'estimated'}
    if tol is not None:
        rec['tol'] = tol
    if note:
        rec['note'] = note
    rec.update(extra)
    return put(canon, rec)


def EST(canon, value, unit, tol, doc, note, page=None, refs=(), **extra):
    src = {'doc': doc, 'note': note}
    if page:
        src['page'] = page
    rec = {'value': value, 'unit': unit, 'tag': 'estimated', 'tol': tol, 'source': src, 'verified': False}
    rec.update(extra)
    return put(canon, rec, refs)


def FU(canon, value, unit, tag, doc, note, verified, tol=None, refs=(), verdict=None, page=None, **extra):
    """Follow-up research value (2026-12-16) that has no research/xr650l/dimensions.json entry. doc = SOURCES id;
    refs = research raw paths (resolved by check.py); verdict = the follow-up verifier's status (confirmed / single-source / ...)."""
    src = {'doc': doc, 'note': note}
    if page:
        src['page'] = page
    if SOURCES.get(doc, {}).get('url'):
        src['url'] = SOURCES[doc]['url']
    if verdict:
        src['verdict'] = verdict
    rec = {'value': value, 'unit': unit, 'tag': tag, 'source': src, 'verified': verified}
    if tol is not None:
        rec['tol'] = tol
    rec.update(extra)
    return put(canon, rec, refs)


def LIT(canon, value, unit, tag, doc, page=None, note=None, refs=(), verified=True, tol=None, **extra):
    """Literal value that is not a numeric entry in the research JSON (side layout, text facts) with its evidence."""
    src = {'doc': doc}
    if page:
        src['page'] = page
    if note:
        src['note'] = note
    rec = {'value': value, 'unit': unit, 'tag': tag, 'source': src, 'verified': verified}
    if tol is not None:
        rec['tol'] = tol
    rec.update(extra)
    return put(canon, rec, refs)


V = lambda k: ALL[k]['value']
S27 = None  # set below
DEG = math.pi / 180

# ═════════════════════════════════ CHASSIS (hard points, metres) ═════════════════════════════════
asm('chassis')
D('overall.wheelbase', 'vehicle.wheelbase', f=0.001, unit='m',
  also=['service-data.json#general_dimensions[3]', 'service-data.json#general_dimensions[23]'],
  note='Same in SM93 p.1-4 and OM18 p.115 (1993-2024 unchanged).')
D('overall.length_2018', 'vehicle.length', f=0.001, unit='m',
  also=['service-data.json#general_dimensions[18]', 'service-data.json#general_dimensions[19]', 'dimensions.json#overall.length'],
  note='2002+ value (OM02/OM18/OM21). 1993 SM prints 2185.')
D('overall.width', 'vehicle.width', f=0.001, unit='m', also=['service-data.json#general_dimensions[21]'],
  note='Handlebar width (no handguards stock).')
D('overall.height', 'vehicle.height', f=0.001, unit='m', also=['service-data.json#general_dimensions[22]'],
  note='Excludes mirrors: OM18 illustration shows mirror tops at about 1.48 m.')
D('overall.ground_clearance', 'vehicle.ground_clearance', f=0.001, unit='m', also=['service-data.json#general_dimensions[24]'])
D('mass.curb', 'vehicle.mass_curb', also=['service-data.json#general_dimensions[30]'],
  note='Curb = full fuel and oil; used as BikeModel.geometry.massKg.')
S('general_dimensions[29]', 'vehicle.mass_dry', note='2002 OM; SM93 prints 147 kg (dimensions.json#mass.dry).',
  also=['dimensions.json#mass.dry'])
EST('vehicle.com_height', 0.62, 'm', 0.08, 'THIS',
    'No source. Placeholder for the ride simulator: mass-weighted guess from crank centre y 0.48, tank 0.64-1.10, '
    'frame/oil tank 0.5-1.0 and wheels 0.33 for a 157 kg tall dual-sport. Replace with a CAD mass roll-up later.')

D('chassis.caster_angle_2018', 'chassis.caster_deg', unit='deg',
  also=['service-data.json#general_dimensions[25]', 'service-data.json#general_dimensions[27]'],
  note='2002+ (OM02 p.179, OM18 p.115, HN 2008-2024). 1993 SM: 63deg35\' from horizontal = 26.42 deg (not used).')
D('chassis.trail_2018', 'chassis.trail', f=0.001, unit='m',
  also=['service-data.json#general_dimensions[26]', 'service-data.json#general_dimensions[28]'],
  note='2002+ value. 1993 SM: 97 mm (used only as a cross-check).')

# wheel radii from tyre sizes
D('geometry.tyre_front_od_model', 'chassis.tyre.front.od_used', f=0.001, unit='m', tol=0.010,
  note='3.00-21 bias tyre (inch series, nominal aspect ~100%): nominal OD = 533.4 + 2*76.2 = 685.8 mm; '
       'OM18 illustration circle fit reads 692.7 mm; 688 used. No tyre-maker OD obtained (Dunlop K850 / Bridgestone TW301).',
  also=['dimensions.json#tyre.front.rim_diameter', 'dimensions.json#tyre.front.section_width_nominal',
        'dimensions.json#tyre.front.overall_diameter_est'])
D('geometry.tyre_rear_od_model', 'chassis.tyre.rear.od_used', f=0.001, unit='m', tol=0.015,
  note='4.60-18 bias tyre: nominal OD = 457.2 + 2*0.88*116.8 = 662.8 mm (aspect 0.88 assumed; 0.90 gives 667.4, 1.00 gives 690.8); '
       'illustration reads 628 (rear drawn ~6% small, perspective). 664 used.',
  also=['dimensions.json#tyre.rear.rim_diameter', 'dimensions.json#tyre.rear.section_width_nominal',
        'dimensions.json#tyre.rear.overall_diameter_est'])
Rf = V('chassis.tyre.front.od_used') / 2
Rr = V('chassis.tyre.rear.od_used') / 2
DER('chassis.wheel.front.radius', Rf, 'm', 'od_used/2 (unladen, static)', ['chassis.tyre.front.od_used'], tol=0.005)
DER('chassis.wheel.rear.radius', Rr, 'm', 'od_used/2 (unladen, static)', ['chassis.tyre.rear.od_used'], tol=0.0075)

WB = V('vehicle.wheelbase')
eps = V('chassis.caster_deg') * DEG
TR = V('chassis.trail')
sE, cE, tE = math.sin(eps), math.cos(eps), math.tan(eps)

DER('chassis.axle.rear', [0.0, Rr, 0.0], 'm', '(0, R_rear, 0) by definition of the project frame', ['chassis.wheel.rear.radius'], tol=0.0075,
    components={'x': 'definition', 'y': 'estimated (tyre OD)', 'z': 'definition'})
DER('chassis.axle.front', [WB, Rf, 0.0], 'm', '(wheelbase, R_front, 0)', ['vehicle.wheelbase', 'chassis.wheel.front.radius'], tol=0.005,
    components={'x': 'oem-manual (wheelbase)', 'y': 'estimated (tyre OD)', 'z': 'definition'})
DER('chassis.contact.rear', [0.0, 0.0, 0.0], 'm', 'ground point under rear axle', ['chassis.axle.rear'], tag='derived', note='definition')
DER('chassis.contact.front', [WB, 0.0, 0.0], 'm', 'ground point under front axle', ['vehicle.wheelbase'])
xg = WB + TR
DER('chassis.steering_axis.ground_x', xg, 'm', 'wheelbase + trail (trail measured from the front contact point)',
    ['vehicle.wheelbase', 'chassis.trail'], also=['dimensions.json#geometry.steering_axis_ground_x'])
DER('chassis.steering_axis.dir', [-sE, cE, 0.0], 'unit', '(-sin caster, cos caster, 0), pointing up', ['chassis.caster_deg'])
OFF = Rf * sE - TR * cE
DER('chassis.fork_offset_total', OFF, 'm', 'R_front*sin(caster) - trail*cos(caster) (perpendicular steering axis -> front axle)',
    ['chassis.wheel.front.radius', 'chassis.caster_deg', 'chassis.trail'], tol=0.0025,
    note='dOffset/dR_front = sin27 = 0.454, so the +/-5 mm tyre-radius tolerance gives +/-2.3 mm.',
    also=['dimensions.json#geometry.fork_total_offset'])
D('geometry.triple_clamp_offset_est', 'chassis.clamp_offset', f=0.001, unit='m',
  note='Steering axis -> fork-tube axis. = total offset - axle lead. Re-checked here: slider centre-line on the OM18 '
       'illustration is 40.7 mm (perpendicular) behind the axle, leaving 24.6 mm for the clamps. '
       'Follow-up 2026-12-16 evaluated, NOT applied: TWTEX "22mm from what I have read" is hearsay (verifier downgraded it), '
       'and ThumperTalk 850724 "20.5 mm clamp + ~38 mm lead" (sum 58.5, 7 mm short of the trail-derived 65.3 total) is a '
       'blocked snippet. Both lie inside the +/-10 mm band; 24 kept because it closes the trail check with the measured lead.',
  also=['research/xr650l/raw/followup-twtex-rsw-conversion-triples'])
D('geometry.fork_axle_lead_est', 'chassis.fork_axle_lead', f=0.001, unit='m',
  note='Leading-axle offset, fork-tube axis -> axle. Re-measured here on the illustration (perpendicular scan of the '
       'slider edges at 13 stations): slider width 55 px*1.3145 = 55 mm, centre-line 40.7 mm behind the axle.')
EST('chassis.fork_spacing', 0.210, 'm', 0.015, 'THIS',
    'Fork-leg centre spacing (z = +/-0.105). MODELING-SHEET uses +/-0.105 without a source; consistent with a 43 mm fork '
    'clearing a 256 mm disc + twin-piston caliper on a 21 in hub. Needs a triple-clamp listing or measurement.')


def on_axis(y):
    return [xg - tE * y, y, 0.0]


D('geometry.top_clamp_top_est', 'chassis.top_clamp.top_y', f=0.001, unit='m')
D('geometry.lower_clamp_est', 'chassis.lower_clamp.y', f=0.001, unit='m')
DER('chassis.head.top', on_axis(V('chassis.top_clamp.top_y')), 'm',
    'steering-axis point at the top-clamp top surface: x = ground_x - tan(caster)*y', ['chassis.steering_axis.ground_x', 'chassis.caster_deg', 'chassis.top_clamp.top_y'],
    tol=0.028, note='tol = 0.025 along y projected on the axis (0.025/cos27).')
DER('chassis.head.bottom', on_axis(V('chassis.lower_clamp.y')), 'm',
    'steering-axis point at the lower-clamp (bottom bridge) top surface', ['chassis.steering_axis.ground_x', 'chassis.caster_deg', 'chassis.lower_clamp.y'],
    tol=0.034)
EST('chassis.head_tube.length', 0.150, 'm', 0.03, 'OM18-ILL', 'MODELING-SHEET 3.3 (head tube ~0.15 along the axis); hidden behind the visor on the drawing.')
DER('chassis.head_tube.centre', on_axis(1.030), 'm', 'steering-axis point at y = 1.030 (MODELING-SHEET 3.3 head-tube centre)',
    ['chassis.steering_axis.ground_x', 'chassis.caster_deg'], tol=0.03, tag='estimated')
fork_g = xg + V('chassis.clamp_offset') / cE
DER('chassis.fork_axis.ground_x', fork_g, 'm', 'ground_x + clamp_offset/cos(caster) (fork-tube axis parallel to the steering axis)',
    ['chassis.steering_axis.ground_x', 'chassis.clamp_offset', 'chassis.caster_deg'], tol=0.012)
FS = V('chassis.fork_spacing') / 2
DER('chassis.fork.cap_top_r', [fork_g - tE * V('chassis.top_clamp.top_y'), V('chassis.top_clamp.top_y'), FS], 'm',
    'right fork-tube axis at the top-clamp top surface (mirror z for left)', ['chassis.fork_axis.ground_x', 'chassis.top_clamp.top_y', 'chassis.fork_spacing'],
    tol=0.03)
# rear
D('geometry.swingarm_pivot_x', 'chassis.swingarm.pivot_x', f=0.001, unit='m')
D('geometry.swingarm_pivot_y', 'chassis.swingarm.pivot_y', f=0.001, unit='m')
px_, py_ = V('chassis.swingarm.pivot_x'), V('chassis.swingarm.pivot_y')
DER('chassis.swingarm.pivot', [px_, py_, 0.0], 'm', '(pivot_x, pivot_y, 0)', ['chassis.swingarm.pivot_x', 'chassis.swingarm.pivot_y'], tol=0.025,
    note='OM18 illustration: large concentric boss directly above the right footpeg. Pivot bolt 14 mm (C5).')
SA = math.hypot(px_, py_ - Rr)
DER('chassis.swingarm.length', SA, 'm', 'hypot(pivot_x, pivot_y - R_rear)', ['chassis.swingarm.pivot', 'chassis.axle.rear'], tol=0.03,
    also=['dimensions.json#geometry.swingarm_length_est'])
DER('chassis.swingarm.static_angle_deg', math.degrees(math.atan2(py_ - Rr, px_)), 'deg', 'atan2(pivot_y - R_rear, pivot_x), axle below pivot',
    ['chassis.swingarm.pivot', 'chassis.axle.rear'], tol=3.5)
# ── rear shock length (follow-up 2026-12-16) -> mount points that fit it at rest ──
# The sourced shock records live in shock_linkage.json (mm); they are put here because the chassis mounts depend on them.
asm('shock_linkage')
S('rear_suspension[1]', 'shock.wheel_travel', also=['dimensions.json#shock.travel'])
FU('shock.eye_to_eye', 378.0, 'mm', 'owner-measured', 'ADV-MCCOYBOY',
   'Fully extended (topped-out) eye-to-eye of the stock Showa, 1995-on. Chosen as the middle of three 1995-on figures: '
   'TEK 375 (aftermarket-spec, raw saved, single source, gas pressure mismatch), ADV-MCCOYBOY 378 (14.88 in, stated, search extract), '
   'BIA-1999 381 (15 in, used shock 52410-MY6-771). tol +/-4 covers all three. 1993-94 shocks are shorter (368, '
   'shock.eye_to_eye_1993_94); AZ TOM in the same thread disputes the 1995 split. Model-year basis here is 2002-2024.',
   False, tol=4.0, verdict='found-single-source (TEK) + owner reports (search extracts)',
   refs=['research/xr650l/raw/followup-teknikmotorsport', 'research/xr650l/OWNER-MEASUREMENTS.md'],
   alternatives=[{'value': 375, 'tag': 'aftermarket-spec', 'doc': 'TEK', 'years': '1993-2005 pages'},
                 {'value': 378, 'tag': 'owner-measured', 'doc': 'ADV-MCCOYBOY', 'years': '1995-on'},
                 {'value': 381, 'tag': 'owner-measured', 'doc': 'BIA-1999', 'years': '1999'}])
FU('shock.eye_to_eye_1993_94', 368.0, 'mm', 'owner-measured', 'ADV-MCCOYBOY',
   '14.5 in, 1993-94 only (shorter early shock). Not used by the model (2002-2024 basis); kept for a 1993 variant.',
   False, tol=4.0, verdict='single owner statement (search extract), medium')
FU('shock.stroke', 83.0, 'mm', 'aftermarket-spec', 'TEK',
   'Damper stroke of the stock Showa (Teknik 1993-2005 pages). The OEM manuals publish no damper length or stroke '
   '(FOLLOWUP 2: only wheel travel and spring lengths).', True, verdict='confirmed (single source, medium)',
   refs=['research/xr650l/raw/followup-teknikmotorsport'])
FU('shock.shaft_od', 14.0, 'mm', 'aftermarket-spec', 'TEK', 'Damper shaft OD (Teknik page).', True, verdict='single source')
FU('shock.body_id', 46.0, 'mm', 'aftermarket-spec', 'TEK', 'Damper body bore (Teknik); MCCOYBOY also says "46 mm body".', True,
   verdict='single source + owner statement')
DER('linkage.avg_ratio', V('shock.wheel_travel') / V('shock.stroke'), 'ratio',
    'shock.wheel_travel (SM93 280) / shock.stroke (TEK 83)', ['shock.wheel_travel', 'shock.stroke'],
    note='Average Pro-Link motion ratio; the linkage points must compress the shock ~83 mm over 280 mm of wheel travel. '
         'XR650R by the same method ~2.95.', tag='derived')
FU('linkage.link_cc_est', 82.6, 'mm', 'estimated', 'STEBBINS',
   'Shock link (dog-bone) length: "Stock link is 3 1/4 in" (= 82.55 mm). Rounded figure, centre-to-centre not stated, no year '
   '-> tagged estimated (sourceTag owner-measured).', False, tol=6.0, sourceTag='owner-measured',
   refs=['research/xr650l/raw/followup-thestebbins'])
FU('shock.static_compression_est', 9.0, 'mm', 'estimated', 'THIS',
   'Shock compression at the model pose (bike on its wheels at curb mass, no rider = the pose of the press seat height and the '
   'unladen tyre radii). No XR650L sag figure exists in any source. 9 mm shock ~ 30 mm wheel at the 3.37 average ratio '
   '(about 11% of the 280 mm travel; the DR650SE table uses the same convention, ~8 mm). tol +/-6 mm covers 10-50 mm '
   'of free sag.', False, tol=6.0)
asm('chassis')
DER('chassis.shock.length_free', V('shock.eye_to_eye') / 1000, 'm', 'shock.eye_to_eye / 1000 (topped out)', ['shock.eye_to_eye'],
    tol=0.004, tag='owner-measured')
L_STATIC = (V('shock.eye_to_eye') - V('shock.static_compression_est')) / 1000
DER('chassis.shock.length_static', L_STATIC, 'm', '(shock.eye_to_eye - shock.static_compression_est) / 1000',
    ['shock.eye_to_eye', 'shock.static_compression_est'], tol=0.0072,
    note='tol = sqrt(4^2 + 6^2) mm. This is the eye distance the mount points must have at the model pose.')
# frame upright (rear frame tube from the pivot boss up-forward), read on the OM18 illustration; also frame.rear_upright.top
UPRIGHT_TOP = [0.60, 0.79, 0.0]
# Shock mount solve. No drawing shows the shock (hidden behind the side covers on OM18 p.16 and on every photo), so the two
# eyes are placed by four stated constraints instead of two free guesses:
SHK = {'below_arm': 0.050,       # lower eye below the swingarm centre-line (shock arm hangs under the arm; SM93 12-6)
       'pivot_clear': 0.055,     # shock axis passes behind the swingarm pivot centre (pivot boss r~20 + clevis r~25 + 10 mm)
       'behind_upright': 0.040}  # upper eye behind the rear-frame upright line (bracket under the air-cleaner case front)
_ux = lambda y: px_ + (UPRIGHT_TOP[0] - px_) * (y - py_) / (UPRIGHT_TOP[1] - py_)   # upright line x at height y
_sa = lambda x: Rr + (py_ - Rr) * x / px_                                          # swingarm centre-line y at x


def _shock_from_lower_x(xl):
    yl = _sa(xl) - SHK['below_arm']
    wx, wy = px_ - xl, py_ - yl
    th = math.acos(SHK['pivot_clear'] / math.hypot(wx, wy)) - math.atan2(wy, wx)   # wx*cos(th) - wy*sin(th) = clearance
    up = (xl + L_STATIC * math.sin(th), yl + L_STATIC * math.cos(th))
    return (xl, yl), up, th, _ux(up[1]) - up[0] - SHK['behind_upright']


_a, _b = 0.30, px_ - 0.01
for _ in range(80):                       # bisection on the lower-eye x
    _m = (_a + _b) / 2
    if (_shock_from_lower_x(_a)[3] > 0) == (_shock_from_lower_x(_m)[3] > 0):
        _a = _m
    else:
        _b = _m
(_xl, _yl), (_xu, _yu), _th, _res = _shock_from_lower_x((_a + _b) / 2)
assert abs(_res) < 1e-6, _res
SH_LO, SH_UP = [_xl, _yl, 0.0], [_xu, _yu, 0.0]
_shk_note = ('Solved in build.py from: |upper - lower| = chassis.shock.length_static; lower eye {below_arm} m under the swingarm '
             'centre-line; shock axis {pivot_clear} m behind the pivot centre; upper eye {behind_upright} m behind the rear-frame '
             'upright line (pivot -> frame.rear_upright.top). Evidence: SM93 12-6 (upper bolt on the cross-member at the top of the '
             'uprights, reached after removing the air-cleaner case, shock end slides out rearward; shock link + shock arm at the '
             'bottom of the uprights under the swingarm). Lean from vertical (top forward) {lean:.1f} deg. Replaces the MODELING-SHEET '
             '6.1 placeholders (0.58, 0.80) / (0.47, 0.40): those were 0.415 m apart, 37 mm LONGER than the topped-out 378 mm shock '
             '(FOLLOWUP 7 item 15), and their axis ran through the swingarm pivot.').format(lean=math.degrees(_th), **SHK)
DER('chassis.shock.eye_lower', SH_LO, 'm', 'constraint solve, see note (lower = Pro-Link shock-arm eye, 10 mm bolt 35 N-m)',
    ['chassis.swingarm.pivot', 'chassis.axle.rear', 'chassis.shock.length_static', 'frame.rear_upright.top'], tol=0.04, tag='estimated',
    note=_shk_note, constraints=dict(SHK), also=['research/xr650l/pages/sm1993-p-138.png'])
DER('chassis.shock.eye_upper', SH_UP, 'm', 'constraint solve, see note (upper = frame bracket, 10 mm bolt 45 N-m)',
    ['chassis.swingarm.pivot', 'chassis.shock.eye_lower', 'chassis.shock.length_static', 'frame.rear_upright.top'], tol=0.04,
    tag='estimated', note=_shk_note, constraints=dict(SHK))
DER('chassis.shock.eye_to_eye', math.dist(V('chassis.shock.eye_upper')[:2], V('chassis.shock.eye_lower')[:2]), 'm',
    '|eye_upper - eye_lower| at the model pose (static, unladen)', ['chassis.shock.eye_upper', 'chassis.shock.eye_lower'], tol=0.0072,
    tag='estimated', note='Equals chassis.shock.length_static by construction (cross-check in chassis.json crossChecks). '
                          'Topped-out length is chassis.shock.length_free (0.378).')
# engine and drive hard points
D('geometry.crank_centre_est', 'engine.crank_centre', f=0.001, unit='m')
ALL['engine.crank_centre']['value'] = ALL['engine.crank_centre']['value'] + [0.0]
ALL['engine.crank_centre']['note'] = ('Cross-check (this task): clutch-cover circle fit gives the mainshaft at (0.612, 0.523); '
                                      'crank-mainshaft = 0.098 m, plausible for a 34/69 primary. The right-side small round cover '
                                      '(oil filter, OM18 label) fits at (0.746, 0.519) r 28.6 mm.')
EST('engine.mainshaft_centre', [0.612, 0.523, 0.0], 'm', 0.012, 'OM18-ILL',
    'Least-squares circle fit (119 edge points, mean residual 2.6 px = 3.4 mm) to the right crankcase (clutch) cover '
    'outline: centre px (1196.3, 907.0) on om2018-p-020_rightside_mmgrid.png, r = 71.7 mm. Clutch = mainshaft axis.')
D('geometry.countershaft_to_axle', 'drive.countershaft_to_axle', f=0.001, unit='m', tol=0.005,
  note='Taut chain. D2 check tolerance +/-5 mm; real slack 35-45 mm puts the axle 5-10 mm closer.')
CS_Y = 0.470
CS_X = math.sqrt(V('drive.countershaft_to_axle') ** 2 - (CS_Y - Rr) ** 2)
EST('drive.countershaft.y', CS_Y, 'm', 0.015, 'OM18-ILL',
    'MODELING-SHEET 3.4 (countershaft hidden behind the L cover). Cross-check: on the 0.6304 m circle about the axle, the '
    'point 55-61 mm from the fitted mainshaft (gear pairs sum to 44-46 teeth) is (0.615-0.617, 0.462-0.468).')
EST('drive.chain.line_z', -0.090, 'm', 0.015, 'THIS',
    'Chain line (sprocket mid-planes), LEFT side. MODELING-SHEET 3.4 value, no source. Rear sprocket sits on the '
    'left hub flange (hub-to-rim offset 19.0 mm, SM93 p.1-11).')
DER('drive.countershaft', [CS_X, CS_Y, V('drive.chain.line_z')], 'm',
    'x = sqrt(C^2 - (y - R_rear)^2) with C = countershaft_to_axle, y estimated; z = chain line',
    ['drive.countershaft_to_axle', 'drive.countershaft.y', 'chassis.wheel.rear.radius', 'drive.chain.line_z'], tol=0.015)
# rider / lamps / outlets
D('chassis.seat_height_2024', 'rider.seat_height', f=0.001, unit='m',
  also=['service-data.json#general_dimensions[33]', 'service-data.json#general_dimensions[34]', 'dimensions.json#overall.seat_height'],
  note='37.0 in (HN 2008-2024). SM93 1993: 950 mm.')
D('geometry.seat_profile_est', 'rider.seat_profile', f=0.001, unit='m',
  note='[x, y] rear -> front on the centre plane; low point matched to the press seat height.')
LOW = min(V('rider.seat_profile'), key=lambda p: p[1])
DER('rider.seat_low_point', [LOW[0], V('rider.seat_height'), 0.0], 'm',
    'x of the profile minimum (illustration), y = OEM seat height', ['rider.seat_profile', 'rider.seat_height'], tol=0.020,
    components={'x': 'estimated +/-0.020', 'y': 'oem-brochure', 'z': 'centre plane'},
    note='Used as BikeModel.geometry.seat (rider hip point on the seat surface, unladen).')
D('overall.footpeg_height', 'rider.footpeg_height', f=0.001, unit='m', also=['service-data.json#general_dimensions[5]'],
  note='OEM kept. Follow-up 2026-12-16: an MCN chart relayed on ADVrider (MCN-ADV) gives 16 in = 406 mm (magazine figure, '
       'not a tape; 9 mm lower, laden/unladen not stated) - not applied. Same chart seat 37.0 in agrees with rider.seat_height.')
D('geometry.footpeg_x_est', 'rider.footpeg_x', f=0.001, unit='m')
EST('rider.footpeg_z', 0.19, 'm', 0.03, 'THIS', 'Right footpeg centre z; MODELING-SHEET 3.4 value, no source.')
DER('rider.footpeg', [V('rider.footpeg_x'), V('rider.footpeg_height'), V('rider.footpeg_z')], 'm',
    '(footpeg_x est, footpeg_height OEM, footpeg_z est) RIGHT peg; mirror z for left', ['rider.footpeg_x', 'rider.footpeg_height', 'rider.footpeg_z'],
    tol=0.03, components={'x': 'estimated +/-0.020', 'y': 'oem-manual', 'z': 'estimated +/-0.030'})
D('geometry.grip_end_est', 'rider.grip_xy', f=0.001, unit='m')
DER('rider.grip', [V('rider.grip_xy')[0], V('rider.grip_xy')[1], 0.400], 'm',
    'RIGHT throttle-grip outer end: (x, y) illustration; z = width/2 - 0.0275 (bar-end/lever overhang, estimated)',
    ['rider.grip_xy', 'vehicle.width'], tol=0.025)
EST('rider.handlebar_clamp', [0.97, 1.13, 0.0], 'm', 0.025, 'OM18-ILL', 'Handlebar clamp centre (MODELING-SHEET 3.3).')
EST('lamp.headlight', [1.150, 1.140, 0.0], 'm', 0.03, 'OM18-ILL',
    'Headlight lens front centre inside the number-plate visor. Visor outline read here x 1.004-1.162, y 1.012-1.253 '
    '(MODELING-SHEET: x 1.065-1.150, y 1.015-1.240).')
EST('lamp.tail', [-0.365, 0.992, 0.0], 'm', 0.03, 'OM18-ILL',
    'Tail-lamp lens centre. Drawn at x -0.337, 26 mm ahead of the drawn rear end (-0.363); anchored to the OEM-length rear end '
    '-0.391: x = -0.391 + 0.026. y read directly (rear of drawing ~1-3% small).', refs=['dimensions.json#geometry.rear_end_x'])
D('geometry.muffler_est', 'exhaust.muffler_est', f=0.001, unit='m',
  note='[end-cap centre x, y, front joint x, body diameter]; RIGHT side.')
EST('exhaust.outlet', [-0.265, 0.835, 0.13], 'm', 0.03, 'OM18-ILL',
    'Muffler end-cap (spark arrester) centre, RIGHT side. x, y from geometry.muffler_est (drawn end at -0.264, centre y ~0.827 re-read); '
    'z = +0.13 MODELING-SHEET estimate.', refs=['dimensions.json#geometry.muffler_est'])
EST('tank.filler_cap', [0.78, 1.09, 0.0], 'm', 0.03, 'OM18-ILL', 'Fuel filler cap (geometry.tank_envelope_est note).',
    refs=['dimensions.json#geometry.tank_envelope_est'])
DER('vehicle.front_end_x', WB + Rf, 'm', 'wheelbase + R_front (front tyre is the front-most point)', ['vehicle.wheelbase', 'chassis.wheel.front.radius'], tol=0.005)
DER('vehicle.rear_end_x', WB + Rf - V('vehicle.length'), 'm', 'front_end_x - overall length', ['vehicle.front_end_x', 'vehicle.length'], tol=0.015,
    also=['dimensions.json#geometry.rear_end_x'], note='Illustration reads -0.363 (perspective).')
# side layout (G6 / stage 0.1 gate)
LIT('layout.side.chain', 'L', None, 'oem-manual', 'CMS06', 'F 13 / F 22 / E 16',
    'Drive chain, both sprockets and chain case on the LEFT (-Z): countershaft seal/sprocket on the left case (E 16), '
    'chain slider/guide on the left swingarm arm (F 22); OM18 p.16 right view shows no chain. Agrees with ARCHITECTURE.md.')
LIT('layout.side.disc_front', 'L', None, 'aftermarket-spec', 'WRS', None,
    'Front disc and twin-piston caliper on the LEFT fork leg: WRS HO03FI is listed as the "left braking front disc" for XR650L '
    '1993-2017; the OM18 right view shows no disc on the front hub.')
LIT('layout.side.disc_rear', 'R', None, 'oem-manual', 'OM18-ILL', '16',
    'Rear disc + single-piston caliper on the RIGHT (+Z): drawn on the OM18 p.16 right-side view (caliper above the axle, '
    'disc with drillings); rear brake reservoir/master cylinder also labelled on the right.')
LIT('layout.side.exhaust', 'R', None, 'oem-manual', 'OM18-ILL', '16',
    'Single muffler on the RIGHT (+Z), drawn on the right-side view; SM93 cable routing p.1-23 agrees.')
LIT('layout.side.brake_pedal', 'R', None, 'oem-manual', 'OM18-ILL', '16', 'Rear brake pedal + master cylinder right (illustration).')
LIT('layout.side.shift_pedal', 'L', None, 'oem-manual', 'service-data.json', None, '5-speed, 1-N-2-3-4-5 left foot (SM93 p.1-5).',
    refs=['service-data.json#transmission[0]'])
LIT('layout.side.side_stand', 'L', None, 'oem-manual', 'SM93', '1-23', 'Side stand + switch on the left (SM93 cable routing p.1-23).')
LIT('layout.side.alternator', 'L', None, 'oem-manual', 'CMS06', 'E 09 / E 10', 'Left crankcase cover = alternator/starter clutch; right cover = clutch + oil pump (E 06-E 08).')
LIT('layout.side.clutch', 'R', None, 'oem-manual', 'CMS06', 'E 06 / E 07', 'Clutch under the right crankcase cover.')

# ═════════════════════════════════ FRONT WHEEL (mm) ═════════════════════════════════
asm('front_wheel')
S('wheels_tires[0]', 'wheel.front.tyre.size', also=['dimensions.json#tyre.front.size', 'dimensions.json#partsbook.F10.44711-MY6-673'])
DER('wheel.front.tyre.od', V('chassis.tyre.front.od_used') * 1000, 'mm', '= chassis.tyre.front.od_used (see derivation there)',
    ['chassis.tyre.front.od_used'], tol=10)
D('tyre.front.section_width_nominal', 'wheel.front.tyre.section_width', tol=3,
  note='Nominal 3.00 in; real K850/TW301 width not obtained (W3 uses +/-1% nominal or tol).', tag='derived')
D('tyre.front.rim_diameter', 'wheel.front.rim.bead_seat_dia', tag='derived', note='21 in rim code; ETRTO 21 in = 533 mm nominal (533.4).')
D('wheel.front.rim_width', 'wheel.front.rim.width', tag='estimated', tol=6.4,
  note='C6: 1.60 in from an eBay rim listing only (verified:false). Overridden to estimated, tol +/-0.25 in. DID rim 44701-MY6-671 width unconfirmed.',
  also=['dimensions.json#wheel.front.rim_size', 'service-data.json#wheels_tires[15]'])
D('wheel.front.spokes', 'wheel.front.spokes', also=['service-data.json#wheels_tires[12]'])
D('wheel.front.hub_to_rim', 'wheel.front.hub_to_rim_offset', also=['service-data.json#wheels_tires[6]'],
  note='SM93 p.1-11 "hub-to-rim distance" (lacing offset, measured from the hub flange face side per Honda procedure).')
S('wheels_tires[10]', 'wheel.front.bearing', value='6003', unit=None, note='17 x 35 x 10 (ISO 15 6003).')
LIT('wheel.front.bearing.dims', [17, 35, 10], 'mm', 'derived', 'THIS', None, 'ISO 15 deep-groove 6003: d x D x B.', refs=['service-data.json#wheels_tires[10]'], formula='ISO 15 dimension series 00, bore code 03 => 17 x 35 x 10')
LIT('wheel.front.bearing.qty', 2, 'pcs', 'oem-manual', 'SM93', '11-7', 'CMS98 F 10 ref 21: 91065-KA3-832 x2.', refs=['service-data.json#wheels_tires[10]'])
D('wheel.front.axle_thread', 'wheel.front.axle.thread', also=['service-data.json#wheels_tires[17]'])
DER('wheel.front.axle.body_dia', 17.0, 'mm', '= 6003 bearing bore (W6: bearing bore = axle dia)', ['wheel.front.bearing.dims'],
    note='OPEN: SM93 torque table lists the front axle as 16 mm thread while 6003 has a 17 mm bore; body dia not printed. '
         'Check SM93 11-x axle runout figure / fiche F 10 axle 44301-xxx.', tag='estimated', tol=1.0)
S('torque_values[66]', 'wheel.front.axle.torque', note='OM18: 85 N-m.')
D('partsbook.F10.91258-410-013', 'wheel.front.dust_seal_a', note='DUST SEAL 40x50x5 [ID, OD, width].')
D('partsbook.F10.91259-KS6-831', 'wheel.front.dust_seal_b', note='DUST SEAL 24x37x7.')
S('wheels_tires[2]', 'wheel.front.tyre.pressure')
D('tyre.models', 'wheel.tyre.models', note='front and rear')
S('wheels_tires[5]', 'wheel.rim.runout_limit', value=2.0, unit='mm', note='service limit radial/axial')
gap('wheel.front.spoke.gauge', 'Spoke gauge / length not documented (INDEX 4.2 gap 3).')
gap('wheel.front.hub.flange_pcd', 'Spoke-flange PCD and hub width not documented: fit to fiche F 10 + photos (estimated).')

# ═════════════════════════════════ REAR WHEEL (mm) ═════════════════════════════════
asm('rear_wheel')
S('wheels_tires[1]', 'wheel.rear.tyre.size', also=['dimensions.json#tyre.rear.size'])
DER('wheel.rear.tyre.od', V('chassis.tyre.rear.od_used') * 1000, 'mm', '= chassis.tyre.rear.od_used', ['chassis.tyre.rear.od_used'], tol=15)
D('tyre.rear.section_width_nominal', 'wheel.rear.tyre.section_width', tol=4, tag='derived')
D('tyre.rear.rim_diameter', 'wheel.rear.rim.bead_seat_dia', tag='derived', note='18 in rim code (457.2).')
D('wheel.rear.rim_width', 'wheel.rear.rim.width', tag='estimated', tol=6.4,
  note='C6: 2.15 in from an Excel XS9-11187 eBay listing only (verified:false). Overridden to estimated, tol +/-0.25 in.',
  also=['dimensions.json#wheel.rear.rim_size', 'service-data.json#wheels_tires[16]'])
D('wheel.rear.spokes', 'wheel.rear.spokes', also=['service-data.json#wheels_tires[13]'], note='16 A (inner) + 16 B (outer).')
D('wheel.rear.hub_to_rim', 'wheel.rear.hub_to_rim_offset', also=['service-data.json#wheels_tires[7]'])
D('partsbook.F13.96140-62030-10', 'wheel.rear.bearing_r', note='6203 RIGHT (disc side) per SM93 12-5 / MODELING-SHEET 4.1.')
D('partsbook.F13.96140-63030-10', 'wheel.rear.bearing_l', note='6303 LEFT (sprocket side).')
D('wheel.rear.axle_thread', 'wheel.rear.axle.thread', also=['dimensions.json#partsbook.F13.90305-GW2-711'])
DER('wheel.rear.axle.body_dia', 17.0, 'mm', '= 6203/6303 bearing bore', ['wheel.rear.bearing_r'], tag='estimated', tol=1.0,
    note='OPEN as for the front: 16 mm U-nut vs 17 mm bearing bores.')
S('torque_values[68]', 'wheel.rear.axle.torque', note='OM02/OM18: 88 N-m.')
D('partsbook.F13.91216-729-921', 'wheel.rear.oil_seal', note='OIL SEAL 25x40x7 (x2 incl. 91252-428-000).',
  also=['dimensions.json#partsbook.F13.91252-428-000'])
S('wheels_tires[14]', 'wheel.rear.sprocket_fixing', note='6 bolts + 6 U-nuts 10 mm', also=['dimensions.json#wheel.rear.sprocket_bolts'])
S('torque_values[69]', 'wheel.rear.sprocket_nut.torque')
gap('wheel.rear.cush_drive', 'No cush-drive rubber listed in F 13 (sprocket bolts to the hub); confirm on fiche.')
gap('wheel.rear.hub.flange_pcd', 'Spoke-flange PCD / hub width not documented.')

# ═════════════════════════════════ BRAKES (mm) ═════════════════════════════════
asm('brakes')
D('brake.front.disc_od', 'brake.front.disc.od', also=['service-data.json#brakes[1]'])
D('brake.front.disc_id', 'brake.front.disc.id', note='WRS HO03FI re-fetched.')
S('brakes[3]', 'brake.front.disc.thk', also=['dimensions.json#brake.front.disc_thickness'], note='limit 3.5')
D('brake.front.disc_holes', 'brake.front.disc.bolts', also=['dimensions.json#partsbook.F10.90105-ML0-730'],
  note='4 x BOLT,RR.DISK 8x22 (F 10 90105-ML0-730).')
D('brake.front.disc_hole_spacing', 'brake.front.disc.bolt_pcd', also=['research/nx650/raw/followup-ebc-brixia'],
  secondSource='EBC-6010: printed "PCD 166 mm", fits XR L 650 1993-1996 (research/nx650/raw/followup-ebc-brixia)',
  note='Confirmed as the PCD by the 2026-12-16 follow-up: EBC MD6010D (fits XR L 650 1993-1996; same 256/144.2/4 x 10.5 disc as '
       'WRS HO03FI) prints "PCD 166 mm" explicitly (FOLLOWUP-SUMMARY 3.3). Published by WRS as "hole spacing 166"; read as the PCD. Check: a square pattern of side 166 would need a 234.8 mm bolt '
       'circle on a 256 mm disc (impossible); PCD 166 leaves a 5.6 mm ligament to the 144 mm ID with 10.5 mm holes.')
D('brake.front.disc_hole_dia', 'brake.front.disc.bolt_hole_dia')
S('brakes[4]', 'brake.front.disc.runout_limit', value=0.3, unit='mm', note='service limit')
S('torque_values[86]', 'brake.front.disc_bolt.torque')
S('brakes[7]', 'brake.front.caliper.bore', also=['dimensions.json#brake.front.caliper_bore'])
S('brakes[8]', 'brake.front.caliper.piston_od')
LIT('brake.front.caliper.pistons', 2, 'pcs', 'oem-manual', 'CMS98', 'F 09', 'Twin-piston sliding caliper (SM93 p.1-4).', refs=['service-data.json#brakes[0]'])
LIT('brake.front.caliper.side', 'L', None, 'aftermarket-spec', 'WRS', None, 'see layout.side.disc_front')
D('partsbook.F09.90131-MY6-670', 'brake.front.caliper.bracket_bolt_a', note='BOLT,FLANGE,8X35')
D('partsbook.F09.90132-MY6-670', 'brake.front.caliper.bracket_bolt_b', note='BOLT,FLANGE,8X45')
S('torque_values[78]', 'brake.front.caliper.bracket_bolt.torque')
S('brakes[5]', 'brake.front.master.bore', also=['dimensions.json#brake.front.master_bore'])
S('brakes[6]', 'brake.front.master.piston_od')
D('brake.rear.disc_od', 'brake.rear.disc.od', also=['service-data.json#brakes[2]'])
D('brake.rear.disc_id', 'brake.rear.disc.id', tag='estimated', tol=10,
  note='C6: MTX listing only, 404 on re-fetch (verified:false). Overridden to estimated +/-10.')
S('brakes[9]', 'brake.rear.disc.thk', also=['dimensions.json#brake.rear.disc_thickness'], note='limit 4.0')
LIT('brake.rear.disc.bolts', 4, 'pcs', 'oem-manual', 'SM93', '1-15/1-16', 'Brake disc bolt rear x4 8 mm (torque table); F 13 BOLT,DISK,8X22.',
    refs=['service-data.json#torque_values[87]', 'dimensions.json#partsbook.F13.90105-MK5-010'])
DER('brake.rear.disc.bolt_pcd', V('brake.rear.disc.id') + 2 * (10.5 / 2 + 5.6), 'mm',
    'ID + 2*(hole radius 5.25 + ligament 5.6, as on the front disc)', ['brake.rear.disc.id', 'brake.front.disc.bolt_hole_dia'],
    tol=10, tag='estimated', note='No source for the rear PCD; geometric placeholder.')
S('torque_values[87]', 'brake.rear.disc_bolt.torque')
S('brakes[10]', 'brake.rear.disc.runout_limit', value=0.4, unit='mm', note='service limit')
S('brakes[13]', 'brake.rear.caliper.bore', also=['dimensions.json#brake.rear.caliper_bore'])
S('brakes[14]', 'brake.rear.caliper.piston_od')
LIT('brake.rear.caliper.pistons', 1, 'pcs', 'oem-manual', 'CMS98', 'F 12', 'Single-piston caliper.', refs=['service-data.json#brakes[0]'])
EST('brake.rear.caliper.angle_deg', 83, 'deg', 10, 'OM18-ILL',
    'Caliper centre direction from the rear axle, measured CCW from +X in the right-side view: drawn above the axle, '
    'slightly forward (piston centre ~ +13 mm x, +112 mm y from the axle).')
S('brakes[11]', 'brake.rear.master.bore')
S('brakes[12]', 'brake.rear.master.piston_od')
S('brakes[16]', 'brake.rear.master.pushrod_length')
EST('brake.rear.master.centre', [0.36, 0.52, 0.10], 'm', 0.03, 'OM18-ILL',
    'Rear master cylinder body centre, right side behind the footpeg (drawn x 0.330-0.393, y 0.467-0.569); z estimated.')
EST('brake.rear.reservoir', [0.586, 0.740, 0.10], 'm', 0.03, 'OM18-ILL', 'OM18 p.16 leader "Rear brake fluid reservoir" tip; z estimated.')
S('brakes[15]', 'brake.fluid')
gap('brake.front.caliper.position', 'Front caliper angular position on the left leg not visible on the right-side drawing; use fiche F 09/F 08 and photos.')
gap('brake.pads', 'Pad dimensions not obtained (EBC listing would give them).')

# ═════════════════════════════════ FORK (mm) ═════════════════════════════════
asm('fork')
S('front_suspension[1]', 'fork.tube_od', also=['dimensions.json#fork.inner_tube_od'])
D('geometry.fork_slider_od_est', 'fork.slider_od', note='Re-measured here: 55 mm (42 px).')
S('front_suspension[2]', 'fork.travel', also=['dimensions.json#fork.travel'])
S('front_suspension[3]', 'fork.spring.free_length', also=['dimensions.json#fork.spring_free_length'], note='limit 570')
S('front_suspension[7]', 'fork.oil_level')
S('front_suspension[8]', 'fork.oil_capacity')
S('front_suspension[9]', 'fork.air_pressure')
S('front_suspension[12]', 'fork.cap.thread', also=['dimensions.json#fork.cap_thread'])
D('fork.bottom_bolt_thread', 'fork.bottom_bolt.thread')
D('fork.damper_locknut_thread', 'fork.damper_locknut.thread')
D('fork.oil_seal_size', 'fork.seal.size', tag='derived', note='SEAL SET 51490-KA4-831 for 43 mm tube.')
D('fork.oring_cap', 'fork.cap.oring')
S('torque_values[63]', 'fork.cap.torque')
S('torque_values[62]', 'fork.bottom_bolt.torque')
S('torque_values[65]', 'fork.bottom_piece_retainer.thread', value=22, unit='mm', note='thread dia 22 mm; 4.5 N-m')
S('torque_values[67]', 'fork.axle_holder_nut.torque', note='4 x 6 mm U-nuts')
D('geometry.fork_length_est', 'fork.length')
EST('fork.slider.bottom_y', 0.23, 'm', 0.03, 'OM18-ILL', 'Axle-holder bottom height (static, unladen).')
EST('fork.slider.top_y', 0.60, 'm', 0.03, 'OM18-ILL', 'Top of the outer tube / start of the fork boot (static).')
S('front_suspension[0]', 'fork.type')
gap('fork.stanchion_exposed_length', 'Exposed inner-tube length and boot length not documented; fit to the illustration.')

# ═════════════════════════════════ TRIPLE CLAMP + STEM (mm) ═════════════════════════════════
asm('triple_clamp')
S('front_suspension[13]', 'steering.stem_nut.thread', also=['dimensions.json#steering.stem_nut_thread'])
S('torque_values[58]', 'steering.stem_nut.torque')
S('front_suspension[14]', 'steering.adjust_nut.thread', also=['dimensions.json#steering.adjust_nut_thread'])
S('front_suspension[11]', 'steering.bearing.type', also=['dimensions.json#steering.bearing_type'],
  note='F 06 ref 12: 91015-425-832 x2 (tapered roller). Sizes not published (All Balls 22-1021).')
S('front_suspension[10]', 'steering.bearing.preload')
S('torque_values[60]', 'steering.top_pinch.torque', note='4 x 8 mm')
S('torque_values[61]', 'steering.bottom_pinch.torque', note='2 x 8 mm')
D('geometry.handlebar_dia', 'handlebar.dia')
S('torque_values[57]', 'handlebar.holder_bolt.torque', note='4 x 8 mm')
D('partsbook.F05.90103-MM0-620', 'handlebar.holder_bolt', note='BOLT,FLANGE,8X53 x4 (F 05 ref 12)')
D('partsbook.F06.90107-KF0-000', 'steering.bottom_bridge_bolt', note='BOLT,FLANGE,8X40 x4 (F 06 ref 11)')
gap('steering.stem.length', 'Stem length and bearing sizes (cup/cone dims) not documented.')
gap('triple_clamp.thickness', 'Top/bottom bridge thickness: fit to the illustration (top surface y 1.100, lower clamp y 0.960).')

# ═════════════════════════════════ SWINGARM (mm) ═════════════════════════════════
asm('swingarm')
D('geometry.swingarm_pivot_bolt_dia', 'swingarm.pivot_bolt.dia',
  also=['service-data.json#rear_suspension[8]', 'dimensions.json#partsbook.F22.90305-GE8-003'],
  note='C5 resolved: 14 mm (parts book U-nut 14 mm + 90 N-m). SM93 p.1-16 "10 mm" kept only as swingarm.pivot_thread_printed (verified:false).')
D('swingarm.pivot_thread', 'swingarm.pivot_thread_printed', verified=False,
  note='C5: printed 10 mm judged a Honda misprint. Do NOT use for geometry.')
ALL['swingarm.pivot_thread_printed']['verified'] = False
S('torque_values[71]', 'swingarm.pivot_nut.torque', note='90 N-m (14 mm, see C5)')
S('rear_suspension[10]', 'swingarm.pivot.bearings', note='F 22 ref 28: 91070-GC4-601 NEEDLE BRG x2; ref 9 BUSH,PIVOT THRUST x2.')
D('swingarm.bearing_kit', 'swingarm.bearing_kit')
LIT('swingarm.chain_adjuster', 'pin type (PIN,CHAIN ADJUSTER x2)', None, 'oem-manual', 'CMS06', 'F 22 ref 14', 'PIN,CHAIN ADJUSTER x2 (52156-KV6-000).')
gap('swingarm.section', 'Arm section, width at pivot/axle and material not in obtained sources (MODELING-SHEET says steel without a source).')

# ═════════════════════════════════ SHOCK + LINKAGE (mm) ═════════════════════════════════
asm('shock_linkage')
# shock.wheel_travel, shock.eye_to_eye, shock.stroke, ... are put in the CHASSIS block (mount points depend on them)
S('rear_suspension[2]', 'shock.spring.free_length', also=['dimensions.json#shock.spring_free_length'], note='limit 223.1')
S('rear_suspension[3]', 'shock.spring.installed_length', also=['dimensions.json#shock.spring_installed_length'])
S('rear_suspension[4]', 'shock.spring.installed_range')
S('rear_suspension[5]', 'shock.gas_pressure')
S('rear_suspension[6]', 'shock.damper_rod_force_10mm')
S('rear_suspension[7]', 'shock.adjuster_locknut.thread', also=['dimensions.json#shock.adjuster_locknut_thread'])
S('torque_values[72]', 'shock.upper_bolt.torque', note='10 mm, U-nut')
S('torque_values[73]', 'shock.lower_bolt.torque', note='10 mm')
S('torque_values[75]', 'linkage.shock_arm_swingarm_bolt.torque', note='12 mm')
S('torque_values[76]', 'linkage.link_frame_bolt.torque', note='10 mm')
S('torque_values[77]', 'linkage.link_arm_bolt.torque', note='10 mm')
D('partsbook.F23.90103-KE8-003', 'linkage.bolt_10x45', note='x2 (F 23 ref 21)')
D('partsbook.F23.90151-MG3-000', 'linkage.bolt_10x65')
D('partsbook.F23.90129-KF0-000', 'linkage.bolt_10x77')
D('partsbook.F23.90306-KF0-003', 'linkage.nut_12')
S('rear_suspension[11]', 'linkage.bearings')
S('rear_suspension[0]', 'shock.type')
EST('shock.rebound_adjuster_marker', [0.363, 0.589, 0.10], 'm', 0.03, 'OM18-ILL',
    'OM18 p.16 leader "Rear suspension rebound damping adjuster" tip (px 1007, 857). Marks where the adjuster is reached '
    'from the right. OM18 p.81 (OM18-P81) now shows the rebound adjuster at the LOWER clevis, but a lower eye near this '
    'leader would sit ~0.13 m above the swingarm centre-line, which contradicts the Pro-Link layout of SM93 12-6 (link and '
    'shock arm under the frame-upright bottoms). The adjuster of the shock fitted in chassis.shock.* is ~0.14 m from this point '
    '(chassis.json crossChecks): the leader is read as an access hint, NOT as a position (open item).', refs=['research/xr650l/pages/sm1993-p-138.png'])
gap('shock.eye_to_eye', 'RESOLVED by the 2026-12-16 follow-up (378 +/- 4 mm, 1995-on; 368 for 1993-94). Still wanted: an owner tape of a '
    '2002+ shock (Teknik covers only 1993-2005 and its gas pressure disagrees with OEM).')
gap('linkage.points', 'Shock-arm and shock-link pivot positions undocumented. Targets now known: average ratio 3.37 (280/83), '
    'dog-bone ~82.6 c-c (linkage.link_cc_est, rounded), shock eyes chassis.shock.eye_upper/lower. S3 rear travel 280 mm must be '
    'tuned with them.')

# ═════════════════════════════════ FRAME (mm / m) ═════════════════════════════════
asm('frame')
S('general_dimensions[15]', 'frame.type')
S('lubrication[4]', 'frame.oil_tank', note='Dry sump: oil reservoir in the frame down tube.')
S('torque_values[13]', 'frame.oil_drain_plug', note='12 mm; torque 25 (1993) -> 34 (2002) -> 39 N-m (2018).')
S('lubrication[9]', 'frame.oil_strainer_nut.thread')
S('torque_values[54]', 'frame.engine_hanger_8.torque', note='6 x 8 mm')
S('torque_values[55]', 'frame.engine_hanger_10.torque', note='5 x 10 mm')
D('partsbook.F29.90057-671-000', 'frame.engine_bolt_10x115')
D('partsbook.F29.90112-KN5-670', 'frame.engine_bolt_8x82', note='x2')
D('partsbook.F29.96400-08065-00', 'frame.engine_bolt_8x65', note='x2')
D('partsbook.F29.96300-08018-00', 'frame.plate_bolt_8x18', note='x2')
D('partsbook.F29.90116-MN1-670', 'frame.engine_bolt_90116', note='Name "BOLT,FLANGE,10X10" is truncated at 17 characters '
  'by the catalogue: length unreliable (probably 10x10x).', verified=False)
ALL['frame.engine_bolt_90116']['verified'] = False
D('partsbook.F29.90117-MN1-670', 'frame.engine_bolt_90117', note='"BOLT FLANGE 10X11" truncated name: length unreliable.')
ALL['frame.engine_bolt_90117']['verified'] = False
LIT('frame.engine_bolt_10x65', [10, 65], 'mm', 'derived', 'CMS06', 'F 29 ref 39', 'Honda std part 96400-10065-00 = flange bolt 10 x 65 (DDLLL code).', verified=False, formula='Honda standard part number 9xxxx-DDLLL: DD = thread dia, LLL = length')
LIT('frame.engine_bolt_10x75', [10, 75], 'mm', 'derived', 'CMS06', 'F 29 ref 40', 'Honda std part 96400-10075-00 = flange bolt 10 x 75 (DDLLL code).', verified=False, formula='Honda standard part number 9xxxx-DDLLL: DD = thread dia, LLL = length')
LIT('frame.engine_plates', 'R front, L front, upper x2, R rear', None, 'oem-manual', 'CMS06', 'F 29 refs 9-12', '50221/50222/50223/50224 plates.')
LIT('frame.skid_pipe', '50360-MY6-670 PIPE COMP *NH146M*', None, 'oem-manual', 'CMS06', 'F 29 ref 13', 'Separate bolt-on skid pipe (cradle bottom).')
DER('frame.head_tube.axis', [V('chassis.head.bottom'), V('chassis.head.top')], 'm', 'head-tube axis = steering axis (FR2)',
    ['chassis.head.bottom', 'chassis.head.top'], tol=0.03)
EST('frame.rear_upright.top', UPRIGHT_TOP, 'm', 0.03, 'OM18-ILL', 'Top of the rear frame upright behind the engine (drawn tube from the pivot boss up-forward).')
gap('frame.tube_od', 'No tube ODs documented (main, down/oil tube, cradle, seat rails); fit to photos (estimated).')
gap('frame.engine_mounts.positions', 'Engine-mount bolt positions: SM93 pdf p.74-79 figures, not dimensioned.')

# ═════════════════════════════════ ENGINE EXTERIOR (mm / m) ═════════════════════════════════
asm('engine_exterior')
D('engine.cylinder_incline', 'engine.cyl_tilt_deg', also=['service-data.json#general_dimensions[16]'], note='Forward of vertical.')
DER('engine.cylinder_axis', [math.sin(V('engine.cyl_tilt_deg') * DEG), math.cos(V('engine.cyl_tilt_deg') * DEG), 0.0], 'unit',
    '(sin tilt, cos tilt, 0)', ['engine.cyl_tilt_deg'])
D('geometry.engine_envelope_est', 'engine.envelope_side', f=0.001, unit='m', note='[xmin, xmax, ymin, ymax] incl. head, excl. exhaust.')
EST('engine.head_top_along_axis', 0.385, 'm', 0.03, 'OM18-ILL', 'Head-cover top along the axis; hidden by the tank (MODELING-SHEET 3.5).')
EST('engine.clutch_cover.radius', 71.7, 'mm', 5, 'OM18-ILL', 'Circle fit to the right cover bulge (see engine.mainshaft_centre).')
EST('engine.oil_filter_cover.centre', [0.746, 0.519, 0.0], 'm', 0.01, 'OM18-ILL',
    'Circle fit (101 points, residual 1.7 px) to the small round right-side cover labelled "Engine oil filter" (OM18 p.16).')
EST('engine.oil_filter_cover.radius', 28.6, 'mm', 3, 'OM18-ILL', 'same fit')
DER('engine.skid_plate.bottom_y', V('vehicle.ground_clearance'), 'm', '= ground clearance (lowest point under the engine)', ['vehicle.ground_clearance'],
    note='Illustration reads ~0.340.')
S('general_dimensions[17]', 'engine.mass_dry')
D('engine.spark_plug.thread', 'engine.spark_plug.thread')
S('torque_values[27]', 'engine.head_bolt.torque', note='6 x 9 mm flange bolts (3 x 9x83, 3 x 9x110)')
D('partsbook.E02.90081-MN9-000', 'engine.head_bolt_9x83')
D('partsbook.E02.90082-MN9-000', 'engine.head_bolt_9x110')
S('torque_values[29]', 'engine.cylinder_bolt.torque', note='4 x 10 mm')
D('partsbook.E05.90085-MG3-000', 'engine.cylinder_bolt_10x66')
S('torque_values[37]', 'engine.crankcase_bolt.torque', note='11 x 6 mm')
S('torque_values[15]', 'engine.oil_outlet_pipe.thread', value=16, unit='mm', note='flare nut 16 mm, 40 N-m')
S('torque_values[16]', 'engine.oil_outlet_hose.thread', value=18, unit='mm', note='flare nut 18 mm, 40 N-m')
S('torque_values[17]', 'engine.oil_inlet_hose.thread', value=14, unit='mm', note='flare nut 14 mm, 40 N-m')
S('torque_values[11]', 'engine.crankcase_drain.thread', value=12, unit='mm', note='12 mm, 25 N-m')
gap('engine.width', 'Crankcase/cover/head widths not documented anywhere (INDEX 4.2 gap 3).')
gap('engine.head.fin_geometry', 'Fin count/pitch: fit to SM figures and photos.')

# ═════════════════════════════════ ENGINE INTERNALS (mm / deg) ═════════════════════════════════
asm('engine_internals')
D('engine.bore', 'engine.bore', also=['service-data.json#cylinder_piston[0]'])
D('engine.stroke', 'engine.stroke', also=['service-data.json#cylinder_piston[0]',
  'research/xr650r/raw/followup-mpsracing-wiseco-2003-catalog', 'research/xr650r/raw/followup-woessner-powersports-catalogue-2022'],
  note='Follow-up 2026-12-16 cross-checks agree: Wiseco 2003 (XR650L 1996-98, 100 x 82) and Woessner 2022 (82.00).')
D('engine.displacement', 'engine.displacement', also=['dimensions.json#engine.displacement_check'])
D('engine.compression_ratio', 'engine.compression_ratio')
S('cylinder_piston[3]', 'engine.cylinder.id')
S('cylinder_piston[8]', 'engine.piston.od', note='measured 25 mm from the skirt bottom')
S('cylinder_piston[10]', 'engine.piston.pin_bore')
S('cylinder_piston[12]', 'engine.piston.pin_od')
D('engine.piston.wiseco_pin', 'engine.piston.pin_length', tag='estimated', tol=2.0,
  note='Value [24, 63.5, 4.0] = pin OD x length x wall from a Wiseco listing (unverified); length 63.5 used as estimate.')
ALL['engine.piston.pin_length']['value'] = 63.5
ALL['engine.piston.pin_length']['printed'] = [24, 63.5, 4.0]
S('crankshaft_conrod[1]', 'engine.conrod.small_end_id')
D('engine.conrod.c2c', 'engine.rod_cc', tag='aftermarket-spec',
  also=['research/xr650l/raw/followup-prox-wayback-rodkit-031660', 'research/xr650l/raw/followup-partseurope-prox-031660'],
  note='Follow-up 2026-12-16: read on two readable pages of the same ProX 03.1660 kit (PROX-WB Wayback 2024-09-16 and PE-0923 Parts '
       'Europe 0923-0241); internal check 132 - 45/2 - 24/2 = 97.5 = published shaft length. One maker only; OEM crank '
       '13000-MN9-000 is shared with the NX650 (same rod). C6 override to estimated +/-3 lifted.')
D('engine.conrod.end_width', 'engine.conrod.eye_width', tag='aftermarket-spec',
  also=['research/xr650l/raw/followup-prox-wayback-rodkit-031660', 'research/xr650l/raw/followup-partseurope-prox-031660'],
  note='Both eyes 23.00 wide (PROX-WB, PE-0923). C6 override lifted.')
for _k in ('engine.rod_cc', 'engine.conrod.eye_width'):
    ALL[_k]['verified'] = True
    ALL[_k]['verification'] = 'merge-xr650l 2026-12-16: re-read on PROX-WB + PE-0923 (follow-up verdict confirmed)'
    ALL[_k]['source'].update({'doc': 'PROX-WB', 'url': SOURCES['PROX-WB']['url'], 'superseded_url': SOURCES['PROX']['url']})
D('engine.conrod.small_end_bore', 'engine.conrod.small_end_bore_am', tag='aftermarket-spec',
  also=['research/xr650l/raw/followup-prox-wayback-rodkit-031660'],
  note='ProX pin-end bore 24.00 (PROX-WB, PE-0923); OEM small-end ID is engine.conrod.small_end_id, pin OD 23.994.')
ALL['engine.conrod.small_end_bore_am']['verified'] = True
ALL['engine.conrod.small_end_bore_am']['source'].update({'doc': 'PROX-WB', 'url': SOURCES['PROX-WB']['url']})
FU('engine.conrod.big_end_bore', 45.0, 'mm', 'aftermarket-spec', 'PROX-WB',
   'Rod big-end eye bore (houses the needle cage) - NOT the crankpin diameter.', True, verdict='confirmed',
   refs=['research/xr650l/raw/followup-prox-wayback-rodkit-031660', 'research/xr650l/raw/followup-partseurope-prox-031660'])
FU('engine.conrod.length_overall', 179.0, 'mm', 'aftermarket-spec', 'PROX-WB', 'Rod overall length (eye edge to eye edge).', True,
   verdict='confirmed', refs=['research/xr650l/raw/followup-prox-wayback-rodkit-031660'])
FU('engine.conrod.shaft_length', 97.5, 'mm', 'aftermarket-spec', 'PROX-WB', 'Shank length between the eyes (= 132 - 45/2 - 24/2).',
   True, verdict='confirmed', refs=['research/xr650l/raw/followup-prox-wayback-rodkit-031660'])
D('engine.crank.crankpin', 'engine.crank.crankpin', tag='estimated', tol=1.0,
  note='[dia, length] ProX kit, unconfirmed. Follow-up 2026-12-16: the readable ProX pages give the big-end BORE 45 (rod eye), '
       'not the pin, so Ø36 stays unconfirmed; the owner-measurement pass saw "big-end pin 36 x 71" in a ProX table only as a '
       'search extract ("only an indication").')
FU('engine.piston.compression_height', 29.0, 'mm', 'aftermarket-spec', 'WOESSNER',
   'Pin centre to crown, Woessner 8564D200 (XR 650 L 1993-2021, 8.3:1 = OEM ratio, flat top). Aftermarket piston: OEM may differ '
   'slightly (tol +/-1).', True, tol=1.0, verdict='confirmed (medium)',
   refs=['research/xr650r/raw/followup-woessner-powersports-catalogue-2022'])
D('engine.crank.crankpin_throw', 'engine.crank.throw', note='stroke / 2')
DER('engine.pin_height_tdc', V('engine.rod_cc') + V('engine.stroke') / 2, 'mm', 'rod_cc + stroke/2 (wrist-pin distance from crank centre at TDC)',
    ['engine.rod_cc', 'engine.stroke'], also=['dimensions.json#engine.crank.piston_deck_height_est'])
DER('engine.piston.crown_height_tdc', V('engine.pin_height_tdc') + V('engine.piston.compression_height'), 'mm',
    'pin_height_tdc + compression_height (crown distance from crank centre at TDC, along the cylinder axis)',
    ['engine.pin_height_tdc', 'engine.piston.compression_height'], tol=1.0)
# cylinder deck (engine_exterior) re-derived from the crown height (replaces the 0.215 OM18-ILL estimate)
asm('engine_exterior')
DECK_CLEAR = 0.5
DER('engine.deck_along_axis', (V('engine.piston.crown_height_tdc') + DECK_CLEAR) / 1000, 'm',
    f'(crown_height_tdc + {DECK_CLEAR} mm deck clearance est) / 1000', ['engine.piston.crown_height_tdc'], tol=0.003, tag='estimated',
    note='Cylinder top face along the axis from the crank centre. Was EST 0.215 +/- 0.02 (OM18-ILL, MODELING-SHEET 3.5; hidden on '
         'the drawing) - 12.5 mm above the crown at TDC, too much for a flat-top 8.3:1 engine (FOLLOWUP 7 item 14). Deck clearance '
         '0.5 +/- 1 mm is a generic assumption (no XR650L squish figure); tol also covers the AM piston CH (+/-1).')
asm('engine_internals')
S('crankshaft_conrod[2]', 'engine.conrod.big_end_side_clearance')
S('crankshaft_conrod[3]', 'engine.conrod.big_end_radial_clearance')
S('crankshaft_conrod[0]', 'engine.crank.type')
S('crankshaft_conrod[6]', 'engine.crank.main_bearings')
S('crankshaft_conrod[5]', 'engine.balancer')
D('engine.valve.in_head_dia', 'engine.valve.in.head_dia', tag='estimated', tol=1.0,
  note='C6: Kibblewhite 30-3003 replacement for the stock head (verified:false). Seat cutter 40 mm (SM93 1-17) bounds it. '
       'Follow-up 2026-12-16 (VALVE-AM2): Rams Head KPMI kit 30-33490 lists 36.00 as stock size and Ferrea F0137 lists 36 mm '
       'as the XR650L 1993-99 stock-size intake (independent maker). Links only, not archived -> kept estimated.',
  also=['service-data.json#cylinder_head_valves[30]', 'dimensions.json#engine.valve.seat_cutter_in'])
D('engine.valve.ex_head_dia', 'engine.valve.ex.head_dia', tag='estimated', tol=1.0,
  note='C6: Kibblewhite 30-3004 (verified:false). Seat cutter 35 mm bounds it. Follow-up 2026-12-16: Rams Head KPMI kit '
       '30-33490 lists 31.00 as stock size (same maker, not archived) -> kept estimated.',
  also=['service-data.json#cylinder_head_valves[31]', 'dimensions.json#engine.valve.seat_cutter_ex'])
S('cylinder_head_valves[11]', 'engine.valve.in.stem_od', also=['dimensions.json#engine.valve.stem_od_in'])
S('cylinder_head_valves[12]', 'engine.valve.ex.stem_od', also=['dimensions.json#engine.valve.stem_od_ex'])
S('cylinder_head_valves[13]', 'engine.valve.guide_id')
S('cylinder_head_valves[34]', 'engine.valve.guide_od', tag='estimated', tol=0.1, note='KPMI kit listing, unconfirmed.')
D('engine.valve.in_overall_length', 'engine.valve.in.length', tag='estimated', tol=2.0, note='Kibblewhite, unconfirmed.')
D('engine.valve.ex_overall_length', 'engine.valve.ex.length', tag='estimated', tol=2.0, note='Kibblewhite, unconfirmed.')
D('engine.valve.in_tulip', 'engine.valve.in.tulip_deg', tag='estimated', tol=3)
D('engine.valve.ex_tulip', 'engine.valve.ex.tulip_deg', tag='estimated', tol=3)
S('cylinder_head_valves[17]', 'engine.valve.seat_width')
S('cylinder_head_valves[18]', 'engine.valve.spring_outer.free_length', note='limit 35.0')
S('cylinder_head_valves[19]', 'engine.valve.spring_inner.free_length', note='limit 34.1')
S('cylinder_head_valves[35]', 'engine.valve.spring.installed_height', tag='estimated', tol=1.0, note='KPMI kit value, not OEM.')
S('cylinder_head_valves[4]', 'engine.valve.in.clearance', value=0.10, unit='mm', note='0.10 +/- 0.02')
S('cylinder_head_valves[5]', 'engine.valve.ex.clearance', value=0.12, unit='mm', note='0.12 +/- 0.02')
S('cylinder_head_valves[29]', 'engine.valves.qty')
S('cylinder_head_valves[0]', 'engine.valvetrain')
S('cylinder_head_valves[7]', 'engine.cam.lobe_in', note='limit 30.48')
S('cylinder_head_valves[8]', 'engine.cam.lobe_ex', note='limit 30.45')
S('cylinder_head_valves[10]', 'engine.cam.bearings')
D('partsbook.2009.91002-MN1-671', 'engine.cam.bearing_a', note='18x37x9')
D('partsbook.2009.91003-KF0-008', 'engine.cam.bearing_b', note='6904 20x37x9')
S('cylinder_head_valves[20]', 'engine.rocker.arm_id')
S('cylinder_head_valves[23]', 'engine.rocker.shaft_od')
S('cylinder_head_valves[21]', 'engine.rocker.sub_arm_id_in')
S('cylinder_head_valves[22]', 'engine.rocker.sub_arm_id_ex')
S('cylinder_head_valves[24]', 'engine.rocker.sub_shaft_od_in')
S('cylinder_head_valves[25]', 'engine.rocker.sub_shaft_od_ex')
S('cylinder_head_valves[28]', 'engine.rocker.arms')
# timing (crank degrees at 1 mm lift)
D('engine.valve_timing.intake_opens_BTDC', 'engine.timing.ivo_btdc', unit='deg')
D('engine.valve_timing.intake_closes_ABDC', 'engine.timing.ivc_abdc', unit='deg')
D('engine.valve_timing.exhaust_opens_BBDC', 'engine.timing.evo_bbdc', unit='deg')
D('engine.valve_timing.exhaust_closes_ATDC', 'engine.timing.evc_atdc', unit='deg')
DER('engine.timing.ivo', -V('engine.timing.ivo_btdc'), 'deg', 'BikeModel convention: ivo = -IVO_BTDC', ['engine.timing.ivo_btdc'],
    note='Crank degrees, 0 = TDC at the start of the intake stroke (overlap TDC); same convention as the xt600/nx650/dr650se modules.')
DER('engine.timing.ivc', 180 + V('engine.timing.ivc_abdc'), 'deg', '180 + IVC_ABDC', ['engine.timing.ivc_abdc'])
DER('engine.timing.evo', 540 - V('engine.timing.evo_bbdc'), 'deg', '540 - EVO_BBDC', ['engine.timing.evo_bbdc'])
DER('engine.timing.evc', 720 + V('engine.timing.evc_atdc'), 'deg', '720 + EVC_ATDC', ['engine.timing.evc_atdc'])
EST('engine.valve.in.lift', 8.0, 'mm', 1.2, 'THIS',
    'NO SOURCE for stock lift (SM93 gives lobe heights only, no base circle). Placeholder for animation; Hot Cams stage 1 '
    '(NOT stock) is 8.8 mm, so stock is below that.', refs=['dimensions.json#engine.camshaft.aftermarket_stage1_lift'])
EST('engine.valve.ex.lift', 7.5, 'mm', 1.2, 'THIS', 'NO SOURCE; placeholder (see engine.valve.in.lift).')
S('electrical[8]', 'engine.ignition.timing', note='8 deg BTDC idle; 28 deg BTDC full advance at 4000 rpm')
D('engine.idle_speed', 'engine.idle_rpm')
# primary + gearbox
for k, c in [('primary_drive', 'engine.gear.primary.drive'), ('primary_driven', 'engine.gear.primary.driven')]:
    D(f'engine.gear_teeth.{k}', c)
for i in range(1, 6):
    D(f'engine.gear_teeth.m{i}', f'engine.gear.m{i}', note='M2: disassembly table prints 16T, ratio 28/17 => 17T (misprint)' if i == 2 else None)
    D(f'engine.gear_teeth.c{i}', f'engine.gear.c{i}')
    D(f'drivetrain.ratio.gear{i}', f'engine.ratio.gear{i}', also=[f'service-data.json#transmission[{i}]'])
D('drivetrain.ratio.primary', 'engine.ratio.primary', also=['service-data.json#clutch[12]'])
for i in range(1, 6):
    m, c = V(f'engine.gear.m{i}'), V(f'engine.gear.c{i}')
    DER(f'engine.ratio.gear{i}.check', c / m, 'ratio', f'C{i}/M{i} teeth', [f'engine.gear.m{i}', f'engine.gear.c{i}'],
        note=f'printed {V(f"engine.ratio.gear{i}")}')
S('transmission[0]', 'engine.gearbox.type')
S('transmission[8]', 'engine.gearbox.m4_gear_id')
S('transmission[25]', 'engine.gearbox.mainshaft_od_m4')
S('transmission[26]', 'engine.gearbox.countershaft_od_c1')
S('transmission[27]', 'engine.gearbox.countershaft_od_c2')
S('transmission[28]', 'engine.gearbox.countershaft_od_c3')
S('transmission[31]', 'engine.shift_fork.claw_thickness')
S('transmission[32]', 'engine.shift_fork.id')
S('transmission[34]', 'engine.shift_fork.shaft_od')
S('clutch[0]', 'engine.clutch.type')
S('clutch[9]', 'engine.clutch.friction_discs')
S('clutch[10]', 'engine.clutch.steel_plates')
S('clutch[11]', 'engine.clutch.springs')
S('clutch[7]', 'engine.clutch.disc_thickness', note='limit 2.6')
S('clutch[6]', 'engine.clutch.spring.free_length', note='limit 43.1')
S('clutch[2]', 'engine.clutch.outer_id')
S('clutch[3]', 'engine.clutch.outer_guide_od')
S('clutch[5]', 'engine.clutch.mainshaft_od')
S('lubrication[5]', 'engine.oil_pump.type')
S('lubrication[1]', 'engine.oil.capacity_total')
S('starter[0]', 'engine.starter.type')
S('starter[1]', 'engine.starter.driven_gear_od')
S('starter[2]', 'engine.starter.clutch_outer_id')
D('partsbook.2018.91061-MN9-003', 'engine.starter.needle_bearing', note='34x40x23.7')
D('engine.alternator.output', 'engine.alternator.output')
D('engine.oil_filter.od', 'engine.oil_filter.od', note='HF113 cartridge (aftermarket listing, unchecked).', tag='estimated', tol=1.0)
D('engine.oil_filter.height', 'engine.oil_filter.height', tag='estimated', tol=1.0)
gap('engine.valve.included_angles', 'RFVC radial valve angles (included / radial tilt) not documented; estimate from SM head figures.')
gap('engine.cam.base_circle', 'Cam base-circle dia not printed => stock valve lift unknown (placeholder used).')
gap('engine.crank.web_dims', 'Flywheel/web diameter and width not documented.')
gap('engine.gear.module', 'Gear module/face widths not documented.')

# ═════════════════════════════════ DRIVETRAIN (mm) ═════════════════════════════════
asm('drivetrain')
D('sprocket.front.teeth', 'drive.sprocket.front.teeth', also=['service-data.json#transmission[35]'])
D('sprocket.rear.teeth', 'drive.sprocket.rear.teeth', also=['service-data.json#transmission[35]'])
D('chain.pitch', 'drive.chain.pitch')
D('chain.links', 'drive.chain.links', also=['dimensions.json#chain.size', 'service-data.json#wheels_tires[9]'])
LIT('drive.chain.size', '520', None, 'oem-manual', 'SM93', '1-11', 'DID 520V8 / RK 520MOZ6, 110 links.', refs=['dimensions.json#chain.size'])
LIT('drive.chain.inner_width', 6.35, 'mm', 'derived', 'THIS', None, '520 designation: 2/8 in inner width = 6.35 mm.', verified=False, formula='520: last two digits = inner width in 1/8 in => 2/8 in * 25.4')
LIT('drive.chain.roller_dia', 10.16, 'mm', 'derived', 'THIS', None, '520 = 5/8 in pitch chain, roller 0.400 in (ANSI #50 roller) = 10.16 mm; standard, not fetched.', verified=False, formula='0.400 in * 25.4')
S('wheels_tires[8]', 'drive.chain.slack')
D('sprocket.front.pitch_diameter', 'drive.sprocket.front.pitch_dia', note='p / sin(180/z)')
D('sprocket.rear.pitch_diameter', 'drive.sprocket.rear.pitch_dia', note='p / sin(180/z); corrected by verifier from 227.48')
for z, k in [(V('drive.sprocket.front.teeth'), 'front'), (V('drive.sprocket.rear.teeth'), 'rear')]:
    DER(f'drive.sprocket.{k}.pitch_dia.check', V('drive.chain.pitch') / math.sin(math.pi / z), 'mm', 'p / sin(180 deg / z)',
        ['drive.chain.pitch', f'drive.sprocket.{k}.teeth'])
D('sprocket.rear.pcd', 'drive.sprocket.rear.bolt_pcd')
D('sprocket.rear.centre_bore', 'drive.sprocket.rear.centre_bore')
D('sprocket.rear.bolt_hole', 'drive.sprocket.rear.bolt_hole_dia', note='6 holes')
D('sprocket.front.spline_major', 'drive.sprocket.front.spline_major')
D('sprocket.front.spline_minor', 'drive.sprocket.front.spline_minor')
D('sprocket.front.spline_count', 'drive.sprocket.front.spline_count', note='JT label "Z-13" interpreted as the spline count.')
D('sprocket.front.hub_dia', 'drive.sprocket.front.boss_dia')
D('sprocket.front.width', 'drive.sprocket.front.boss_width')
S('transmission[36]', 'drive.countershaft.seal', note='25x45x7')
D('drivetrain.ratio.final', 'drive.ratio.final', also=['service-data.json#transmission[6]'])
C = V('drive.countershaft_to_axle') * 1000
p = V('drive.chain.pitch')
z1, z2 = V('drive.sprocket.front.teeth'), V('drive.sprocket.rear.teeth')
links = 2 * C / p + (z1 + z2) / 2 + (z2 - z1) ** 2 * p / (4 * math.pi ** 2 * C)
DER('drive.chain.links.check', links, 'links', 'L = 2C/p + (z1+z2)/2 + (z2-z1)^2 p/(4 pi^2 C) at C = countershaft_to_axle',
    ['drive.countershaft_to_axle', 'drive.chain.pitch', 'drive.sprocket.front.teeth', 'drive.sprocket.rear.teeth'], tol=1.0)
for i in range(1, 6):
    DER(f'drive.overall_ratio.gear{i}', V('engine.ratio.primary') * V(f'engine.ratio.gear{i}') * V('drive.ratio.final'), 'ratio',
        'primary * gear * final', ['engine.ratio.primary', f'engine.ratio.gear{i}', 'drive.ratio.final'])
gap('drive.chain_guide.positions', 'Chain slider / guide / roller positions: fiche F 22 refs 7, 12-15; fit to swingarm.')

# ═════════════════════════════════ INTAKE + FUEL ═════════════════════════════════
asm('intake_fuel')
S('fuel_system[1]', 'intake.carb.throttle_bore', also=['dimensions.json#engine.carburetor.throttle_bore'])
S('fuel_system[0]', 'intake.carb.type')
S('fuel_system[2]', 'intake.carb.id')
S('fuel_system[4]', 'intake.carb.main_jet')
S('fuel_system[8]', 'intake.carb.slow_jet')
S('fuel_system[11]', 'intake.carb.float_level')
D('fuel.tank_capacity', 'fuel.tank.capacity', also=['service-data.json#general_dimensions[13]'])
D('fuel.reserve_capacity', 'fuel.tank.reserve', also=['service-data.json#general_dimensions[14]'])
S('fuel_system[16]', 'fuel.valve_locknut.thread')
S('fuel_system[17]', 'intake.air_filter')
S('fuel_system[14]', 'intake.aicv_vacuum')
gap('intake.carb.position', 'Carburettor and air-box positions hidden on the drawing; carb sits between head intake port and air box under the R side cover.')
gap('intake.airbox.envelope', 'Air-box envelope not documented (side cover F 16 outline only).')

# ═════════════════════════════════ EXHAUST ═════════════════════════════════
asm('exhaust')
LIT('exhaust.ports', 2, 'pcs', 'oem-manual', 'CMS06', 'F 18', '2 exhaust ports: JOINT,EX.PIPE x4, GASKET x2 into one pipe (18320-MY6-670).')
DER('exhaust.muffler.end_cap', V('exhaust.muffler_est')[:2], 'm', 'geometry.muffler_est[0:2] /1000', ['exhaust.muffler_est'], tol=0.03)
DER('exhaust.muffler.front_joint_x', V('exhaust.muffler_est')[2], 'm', 'geometry.muffler_est[2]', ['exhaust.muffler_est'], tol=0.03)
DER('exhaust.muffler.body_dia', V('exhaust.muffler_est')[3] * 1000, 'mm', 'geometry.muffler_est[3]', ['exhaust.muffler_est'], tol=30, note='diameter rough')
S('torque_values[51]', 'exhaust.joint_nut.torque', note='4 x 8 mm')
S('torque_values[48]', 'exhaust.band_bolt.torque')
S('torque_values[49]', 'exhaust.muffler_mount_front.torque')
S('torque_values[50]', 'exhaust.muffler_mount_rear.torque')
D('partsbook.F18.90154-KZ3-000', 'exhaust.mount_bolt_8x44')
D('partsbook.F18.90212-MN1-670', 'exhaust.mount_bolt_8x28')
FU('exhaust.header.id_est', 28.0, 'mm', 'estimated', 'HDR-SELLERS',
   'Primary pipe inside diameter. Seller claims only: 27 mm ID (Dirt Bike Africa) and "approximately 29 mm" (blog, no method); '
   'ThumperTalk: XR600R and XR650L share the small primary. No owner caliper.', False, tol=2.0, sourceTag='aftermarket-spec',
   refs=['research/xr650l/OWNER-MEASUREMENTS.md'])
gap('exhaust.header.od', 'Header pipe OD NOT FOUND (gasket 18291-MN5-650 has no size). Seller IDs 27-29 mm (exhaust.header.id_est) '
    'suggest OD ~30-32 with a 1.2-2 mm wall; confirm from photos (X1 check).')
gap('exhaust.routing', 'Header routing radii: follow SM93 pdf p.42-43 exploded view + right-side illustration.')

# ═════════════════════════════════ BODYWORK ═════════════════════════════════
asm('bodywork')
D('geometry.tank_envelope_est', 'bodywork.tank.envelope_side', f=0.001, unit='m', note='[xmin, xmax, ymin, ymax] tank shell incl. shrouds.')
DER('bodywork.seat.low_point', V('rider.seat_low_point'), 'm', '= rider.seat_low_point', ['rider.seat_low_point'], tol=0.02)
D('geometry.front_fender_tip_est', 'bodywork.front_fender.tip', f=0.001, unit='m', note='High fender under the lower clamp (4 bolts).')
D('geometry.headlight_est', 'bodywork.visor.envelope_side', f=0.001, unit='m', note='Headlight / number-plate cowl [xmin,xmax,ymin,ymax].')
D('geometry.rear_end_x', 'bodywork.rear_end_x_sheet', f=0.001, unit='m', tag='derived', note='MODELING-SHEET value (= vehicle.rear_end_x).')
EST('bodywork.mirror_top_y', 1.48, 'm', 0.03, 'OM18-ILL', 'Mirror tops (MODELING-SHEET 2: excluded from OEM height 1.245).')
EST('bodywork.turn_signal.rear', [-0.100, 0.925, 0.12], 'm', 0.03, 'OM18-ILL', 'Rear turn-signal (hexagon) centre read on the drawing; z estimated.')
DER('bodywork.tank.volume_check', V('fuel.tank.capacity'), 'L', '= fuel.tank.capacity (BW2)', ['fuel.tank.capacity'])
gap('bodywork.side_cover.outline', 'Side covers, rear fender and shroud outlines: trace from the illustration (no dimensions).')

# ═════════════════════════════════ ELECTRICAL ═════════════════════════════════
asm('electrical')
D('electrical.battery', 'electrical.battery', also=['service-data.json#electrical[4]'])
EST('electrical.battery.case', [150, 87, 105], 'mm', 3, 'THIS',
    'YTX9-BS case L x W x H as commonly catalogued by Yuasa; NOT fetched in the research (recalled) - verify before CAD.')
D('electrical.headlight_bulb', 'electrical.headlight.bulb', also=['service-data.json#electrical[13]'])
D('electrical.tail_bulb', 'electrical.tail.bulb')
D('electrical.turn_bulbs', 'electrical.turn.bulbs')
D('electrical.main_fuse', 'electrical.main_fuse')
S('electrical[0]', 'electrical.ignition')
S('electrical[1]', 'electrical.alternator')
S('electrical[17]', 'electrical.wiring_diagram')
D('engine.spark_plug.type', 'electrical.spark_plug')
EST('electrical.turn_signal.front', [1.053, 1.142, 0.13], 'm', 0.03, 'OM18-ILL', 'Front turn signal on the visor side (hexagon) read on the drawing; z estimated.')
gap('electrical.meter.position', 'Speedometer position: behind the visor, not visible; use F 02 + photos.')

# ═════════════════════════════════ CONTROLS ═════════════════════════════════
asm('controls')
S('clutch[1]', 'controls.clutch_lever.free_play')
S('fuel_system[13]', 'controls.throttle.free_play')
S('torque_values[88]', 'controls.brake_lever.pivot.torque', note='6 mm')
S('torque_values[89]', 'controls.front_master.holder_bolt.torque')
S('torque_values[35]', 'controls.shift_pedal.pinch_bolt.torque')
S('torque_values[46]', 'controls.footpeg_bracket.torque', note='10 mm ALOC')
D('partsbook.F20.90211-KF0-770', 'controls.footpeg_bracket_bolt')
EST('controls.brake_pedal.tip', [0.656, 0.392, 0.17], 'm', 0.03, 'OM18-ILL', 'Rear brake pedal tip (right), drawn in front of the footpeg; z estimated.')
EST('controls.side_stand.pivot', [0.47, 0.38, -0.10], 'm', 0.03, 'OM18-ILL', 'MODELING-SHEET 3.4 (left side stand pivot).')
EST('controls.side_stand.foot', [0.57, 0.0, -0.10], 'm', 0.03, 'OM18-ILL', 'MODELING-SHEET 3.4 (stand foot, extended).')
gap('controls.levers.geometry', 'Lever lengths/shapes from fiche F 03-F 05 + photos.')

# ═════════════════════════════════ FASTENERS ═════════════════════════════════
asm('fasteners')
USED = {r.get('source', {}).get('ref') for r in ALL.values()}
for k, e in DIMS.items():
    if not k.startswith('partsbook.') or f'dimensions.json#{k}' in USED:
        continue
    comp = (e.get('component') or '')
    if comp.startswith('tyre/tube'):
        continue
    canon = 'fastener.' + k[len('partsbook.'):].replace('.', '_').lower()
    rec = D(k, canon)
    name = comp.split(':', 1)[-1].strip()
    vals = e['value'] if isinstance(e['value'], list) else []
    if len(name) >= 17 and len(vals) == 2 and isinstance(vals[1], (int, float)) and vals[1] < 1.5 * vals[0]:
        rec['verified'] = False
        rec['note'] = 'Catalogue name truncated at 17 characters: length unreliable.'
for i in range(0, 11):
    item = SD[f'torque_values[{i}]']['item'].split(':', 1)[-1].strip().lower()
    S(f'torque_values[{i}]', 'fastener.std_torque.' + re.sub(r'[^a-z0-9]+', '_', item).strip('_'))
gap('fastener.std_table', 'Head across-flats / flange dia per size come from the shared std-parts table (stage 0.5), not from this bike.')

# ═════════════════════════════════ write files ═════════════════════════════════
OUT = HERE
STAMP = '2026-12-16'
COORD = 'metres unless unit says otherwise; +X forward, +Y up, +Z rider right, rear axle x=0, ground y=0, centre plane z=0'
FICHE = {
    'chassis': ['F 29', 'OM18 p.16'], 'front_wheel': ['F 10'], 'rear_wheel': ['F 13'], 'brakes': ['F 04', 'F 09', 'F 10', 'F 11', 'F 12', 'F 13'],
    'fork': ['F 08'], 'triple_clamp': ['F 05', 'F 06'], 'swingarm': ['F 22'], 'shock_linkage': ['F 23'], 'frame': ['F 29'],
    'engine_exterior': ['E 01', 'E 02', 'E 05', 'E 06', 'E 09', 'E 13'], 'engine_internals': ['E 02', 'E 03', 'E 04', 'E 05', 'E 07', 'E 08', 'E 10', 'E 11', 'E 12', 'E 14', 'E 15', 'E 16', 'E 17'],
    'drivetrain': ['E 16', 'F 13', 'F 22'], 'intake_fuel': ['E 18', 'E 19', 'F 14', 'F 17', 'F 31'], 'exhaust': ['F 18'],
    'bodywork': ['F 07', 'F 14', 'F 15', 'F 16', 'F 24'], 'electrical': ['F 01', 'F 02', 'F 25', 'F 26', 'F 27', 'F 28'],
    'controls': ['F 03', 'F 04', 'F 05', 'F 11', 'F 19', 'F 20', 'F 21'], 'fasteners': ['all'],
}
PLAN_STEP = {'chassis': 1, 'front_wheel': 2, 'brakes': 2, 'rear_wheel': 3, 'fork': 4, 'triple_clamp': 4, 'swingarm': 5,
             'shock_linkage': 5, 'frame': 6, 'engine_exterior': 7, 'engine_internals': 8, 'drivetrain': 9, 'intake_fuel': 10,
             'exhaust': 11, 'bodywork': 12, 'electrical': 13, 'controls': 13, 'fasteners': 15}


def clean(rec):
    rec = dict(rec)
    rec.pop('also', None)
    return rec


# ── cross-checks (chassis) ──
CHECKS = []


def chk(name, model, published, tol, unit, note):
    res = model - published
    kind = 'drawing' if name.startswith(('illustration', 'overall length: front tyre front - drawn')) else 'model'
    CHECKS.append({'check': name, 'kind': kind, 'model': round(model, 5), 'published': published, 'residual': round(res, 5),
                   'tol': tol, 'unit': unit, 'pass': abs(res) <= tol, 'note': note})


ax = V('chassis.axle.front')
trail_model = (xg - ax[0])  # ground intercept - front contact
chk('G3 trail from model points (axis ground intercept - front contact)', trail_model, TR, 0.001, 'm',
    'Identity by construction (ground_x = wheelbase + trail); kept as a regression guard.')
off_split = V('chassis.clamp_offset') + V('chassis.fork_axle_lead')
trail_split = (Rf * sE - off_split) / cE
chk('trail from rake + (clamp offset est + axle lead est) + R_front', trail_split, TR, 0.001, 'm',
    'Independent of the derived total offset: uses the two illustration estimates 24 + 41 mm.')
e93 = (90 - (63 + 35 / 60)) * DEG
trail93 = (Rf * math.sin(e93) - OFF) / math.cos(e93)
chk('1993 geometry: trail with SM93 rake 26.42 deg, same offset and R_front', trail93, 0.097, 0.0015, 'm',
    'Independent: SM93 (63deg35\' / 97 mm) vs OM02/OM18 (27 deg / 102 mm) reproduce each other within 1 mm with one fork offset.')
chk('G1 wheelbase from axle points', ax[0] - V('chassis.axle.rear')[0], WB, 0.001, 'm', 'Identity.')
chk('G2 steering-axis angle from vertical (head.bottom -> head.top)',
    math.degrees(math.atan2(V('chassis.head.bottom')[0] - V('chassis.head.top')[0], V('chassis.head.top')[1] - V('chassis.head.bottom')[1])),
    V('chassis.caster_deg'), 0.1, 'deg', 'From the two head points.')
chk('fork offset: derived total vs clamp est + lead est', off_split, OFF, 0.0025, 'm', 'Residual 0.3 mm.')
chk('fork axle lead re-measured on the illustration (this task) vs dimensions.json', 0.0407, V('chassis.fork_axle_lead'), 0.010, 'm',
    'Perpendicular scan of the slider edges, 13 stations; slider width 55 mm.')
chk('D2 chain links over countershaft_to_axle', links, V('drive.chain.links'), 1.0, 'links', 'Chain formula.')
chk('countershaft point distance to rear axle', math.dist(V('drive.countershaft')[:2], V('chassis.axle.rear')[:2]), V('drive.countershaft_to_axle'), 0.005, 'm', 'Identity.')
chk('G4 front axle height = R_front', ax[1], Rf, 0.002, 'm', 'Identity.')
chk('illustration front-tyre OD vs model OD', 0.6927, V('chassis.tyre.front.od_used'), 0.010, 'm', 'Circle fit R 263.5 px.')
chk('illustration front axle height (circle fit) vs model', 0.341, Rf, 0.010, 'm', 'Circle fit of the front axle boss on the mmgrid image.')
chk('illustration rear axle height (circle fit) vs model', 0.320, Rr, 0.015, 'm', 'Rear of the drawing ~6% small (perspective).')
chk('illustration footpeg height vs OEM 415', 0.414, V('rider.footpeg_height'), 0.010, 'm', 'From VERIFICATION.md 5.')
chk('illustration ground clearance vs OEM 330', 0.340, V('vehicle.ground_clearance'), 0.015, 'm', 'Lowest skid-plate point drawn.')
chk('overall length: front tyre front - drawn rear end vs OEM 2190', (WB + Rf) - (-0.363), V('vehicle.length'), 0.022, 'm',
    'G5 +/-1%. Fails by 6 mm: drawing perspective at the rear; model uses the OEM-derived rear end -0.391.')
chk('G5 overall length from model end points', V('vehicle.front_end_x') - V('vehicle.rear_end_x'), V('vehicle.length'), 0.022, 'm',
    'Identity (rear end derived from OEM length); tail lamp is anchored to it.')
chk('G5 seat low point height vs OEM seat height', V('rider.seat_low_point')[1], 0.9398, 0.010, 'm', 'Identity.')
chk('G5 footpeg height vs OEM', V('rider.footpeg')[1], 0.415, 0.010, 'm', 'Identity.')
chk('C1 grip span (2 x grip z) vs OEM width 855 (grip ends inside the overall width)', 2 * V('rider.grip')[2], V('vehicle.width'), 0.06, 'm',
    'Grip ends 27.5 mm inboard of the half-width each side (lever/bar-end overhang, estimated).')
chk('swingarm length from points vs dimensions.json estimate', SA, 0.514, 0.002, 'm', 'Consistency.')


def chk_range(name, model, lo, hi, unit, note):
    CHECKS.append({'check': name, 'kind': 'model', 'model': round(model, 5), 'published': [lo, hi], 'residual': None,
                   'tol': None, 'unit': unit, 'pass': lo <= model <= hi, 'note': note})


# ── shock / linkage fit (follow-up merge 2026-12-16) ──
_up, _lo = V('chassis.shock.eye_upper'), V('chassis.shock.eye_lower')
_e2e = math.dist(_up[:2], _lo[:2])
chk('shock fits its mounts at rest: eye distance from points vs free length - static compression',
    _e2e, V('chassis.shock.length_static'), 0.001, 'm', 'Construction (upper eye solved on the upright line); regression guard.')
chk('shock compression at rest from the mount points vs static-compression estimate',
    (V('chassis.shock.length_free') - _e2e) * 1000, V('shock.static_compression_est'), 6.0, 'mm',
    'Free 378 (owner/aftermarket) minus the point distance; must stay within the 3-15 mm unladen-sag band.')
chk_range('shock length at rest lies between fully compressed (free - stroke) and topped out (free)', _e2e * 1000,
          V('shock.eye_to_eye') - V('shock.stroke'), V('shock.eye_to_eye'), 'mm',
          'Old placeholder mounts (0.58,0.80)/(0.47,0.40) gave 414.8 mm = 36.8 mm beyond topped-out: FAILED this check.')
_sa_y = V('chassis.axle.rear')[1] + (py_ - Rr) * _lo[0] / px_
chk_range('Pro-Link lower eye below the swingarm centre-line (m below)', _sa_y - _lo[1], 0.04, 0.12, 'm',
          'Shock arm hangs under the swingarm (SM93 12-6); 0.04-0.12 m below the arm centre-line.')
chk_range('Pro-Link lower eye behind the swingarm pivot (m)', px_ - _lo[0], 0.0, 0.15, 'm', 'Shock arm pivots on the swingarm behind the pivot.')
chk_range('lower eye above the ground-clearance line (m)', _lo[1] - V('vehicle.ground_clearance'), 0.03, 0.2, 'm', 'Linkage must not hang below the skid plate line.')
chk_range('upper eye below the seat low point (m)', V('rider.seat_low_point')[1] - _up[1], 0.12, 0.30, 'm',
          'Room for seat foam/base, frame rail and air-box above the upper eye.')
_ax = ((_up[0] - _lo[0]) / _e2e, (_up[1] - _lo[1]) / _e2e)
chk_range('shock axis passes behind the swingarm pivot centre (perpendicular clearance, m)',
          (px_ - _lo[0]) * _ax[1] - (py_ - _lo[1]) * _ax[0], 0.045, 0.10, 'm',
          'Pivot boss r ~20 mm + shock clevis/adjuster r ~25 mm. The old placeholders gave 0.001 m (axis through the pivot bolt).')
chk_range('upper eye behind the rear-frame upright line (m)', _ux(_up[1]) - _up[0], 0.0, 0.08, 'm',
          'Bracket on the cross-member between the uprights, under the air-cleaner case (SM93 12-6).')
_mk = V('shock.rebound_adjuster_marker')
_adj = (_lo[0] + 0.045 * _ax[0], _lo[1] + 0.045 * _ax[1])
CHECKS.append({'check': 'OM18 p.16 rebound-adjuster leader vs adjuster on the fitted shock (~45 mm above the lower eye)', 'kind': 'drawing',
               'model': [round(_adj[0], 4), round(_adj[1], 4)], 'published': _mk[:2], 'residual': round(math.dist(_adj, _mk[:2]), 4),
               'tol': 0.03, 'unit': 'm', 'pass': math.dist(_adj, _mk[:2]) <= 0.03,
               'note': 'OPEN: OM18 p.81 puts the rebound adjuster at the lower clevis; a lower eye at the leader would sit above the '
                       'swingarm, against SM93 12-6. Leader treated as an access hint.'})
chk_range('shock lean from vertical, top forward (deg)', math.degrees(math.atan2(_up[0] - _lo[0], _up[1] - _lo[1])), 5.0, 30.0, 'deg',
          'Typical Pro-Link range; the rear-frame uprights lean ~21 deg on the OM18 drawing.')
chk('average linkage ratio from wheel travel / damper stroke', V('shock.wheel_travel') / V('shock.stroke'), V('linkage.avg_ratio'), 0.001,
    'ratio', 'Identity; use as the target when the linkage points are placed.')
chk('ProX rod internal consistency: c-c - BE bore/2 - pin bore/2 vs shaft length', V('engine.rod_cc') - V('engine.conrod.big_end_bore') / 2
    - V('engine.conrod.small_end_bore_am') / 2, V('engine.conrod.shaft_length'), 0.01, 'mm', 'Same page; guards against a mis-typed value.')
chk('cylinder deck vs piston crown at TDC (deck clearance, mm)', V('engine.deck_along_axis') * 1000 - V('engine.piston.crown_height_tdc'),
    DECK_CLEAR, 1.0, 'mm', 'Construction; the old 0.215 estimate gave 12.5 mm (FAIL).')

for name, recs in ASM.items():
    doc = {'bike': BIKE, 'assembly': name, 'planStep': PLAN_STEP.get(name), 'fiche': FICHE.get(name, []), 'units': COORD,
           'generated': f'{STAMP} by tools/asset-pipeline/params/xr650l/build.py from research/xr650l/dimensions.json + service-data.json '
                        '+ follow-up 2026-12-16 values (FU records, see keymap.json sources)',
           'recordFormat': '{value, unit, tag, source{doc,page,ref,...}, tol?, verified, min?, max?, limit?, formula?, inputs?, note?}',
           'params': {k: clean(r) for k, r in recs.items()}, 'gaps': GAPS.get(name, [])}
    if name == 'chassis':
        doc['crossChecks'] = CHECKS
    with open(os.path.join(OUT, f'{name}.json'), 'w') as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write('\n')

with open(os.path.join(OUT, 'keymap.json'), 'w') as fh:
    json.dump({'bike': BIKE, 'generated': STAMP,
               'note': 'canonical key -> source entry ids. dimensions.json entries are identified by their unique "key"; '
                       'service-data.json rows by sections.<section>[index]. Derived keys list their canonical inputs.',
               'sources': SOURCES, 'keys': KEYMAP}, fh, indent=1, ensure_ascii=False)
    fh.write('\n')

# ── geometry.js ──
G = {
    'wheelbase': ('vehicle.wheelbase', 1), 'frontWheelRadius': ('chassis.wheel.front.radius', 1),
    'rearWheelRadius': ('chassis.wheel.rear.radius', 1), 'frontAxle': ('chassis.axle.front', 1), 'rearAxle': ('chassis.axle.rear', 1),
    'swingarmPivot': ('chassis.swingarm.pivot', 1), 'rakeDeg': ('chassis.caster_deg', 1), 'trail': ('chassis.trail', 1),
    'frontTravel': ('fork.travel', 0.001), 'rearTravel': ('shock.wheel_travel', 0.001), 'seat': ('rider.seat_low_point', 1),
    'footpeg': ('rider.footpeg', 1), 'grip': ('rider.grip', 1), 'headlight': ('lamp.headlight', 1), 'tailLight': ('lamp.tail', 1),
    'exhaustOutlet': ('exhaust.outlet', 1), 'massKg': ('vehicle.mass_curb', 1), 'comHeight': ('vehicle.com_height', 1),
}
H = {
    'steeringAxisGroundX': 'chassis.steering_axis.ground_x', 'steeringAxisDir': 'chassis.steering_axis.dir',
    'headTop': 'chassis.head.top', 'headBottom': 'chassis.head.bottom', 'forkOffsetTotal': 'chassis.fork_offset_total',
    'clampOffset': 'chassis.clamp_offset', 'forkAxleLead': 'chassis.fork_axle_lead', 'forkSpacing': 'chassis.fork_spacing',
    'swingarmLength': 'chassis.swingarm.length', 'shockEyeUpper': 'chassis.shock.eye_upper', 'shockEyeLower': 'chassis.shock.eye_lower',
    'shockEyeToEye': 'chassis.shock.eye_to_eye', 'crankCentre': 'engine.crank_centre', 'mainshaftCentre': 'engine.mainshaft_centre',
    'countershaft': 'drive.countershaft', 'chainLineZ': 'drive.chain.line_z', 'handlebarClamp': 'rider.handlebar_clamp',
    'tankFillerCap': 'tank.filler_cap', 'frontEndX': 'vehicle.front_end_x', 'rearEndX': 'vehicle.rear_end_x',
    'length': 'vehicle.length', 'width': 'vehicle.width', 'height': 'vehicle.height', 'groundClearance': 'vehicle.ground_clearance',
    'seatHeight': 'rider.seat_height', 'footpegHeight': 'rider.footpeg_height', 'cylinderTiltDeg': 'engine.cyl_tilt_deg',
    'shockLengthFree': 'chassis.shock.length_free', 'shockLengthStatic': 'chassis.shock.length_static',
    'cylinderDeckAlongAxis': 'engine.deck_along_axis',
}
E = {
    'crankCenter': ('engine.crank_centre', 1), 'cylinderAxis': ('engine.cylinder_axis', 1), 'stroke': ('engine.stroke', 0.001),
    'rodLength': ('engine.rod_cc', 0.001), 'valveLiftIn': ('engine.valve.in.lift', 0.001), 'valveLiftEx': ('engine.valve.ex.lift', 0.001),
    'ivo': ('engine.timing.ivo', 1), 'ivc': ('engine.timing.ivc', 1), 'evo': ('engine.timing.evo', 1), 'evc': ('engine.timing.evc', 1),
}


def js(v):
    return json.dumps(v)


def prov(key, f):
    r = ALL[key]
    p = {'key': key, 'tag': r['tag'], 'verified': r['verified']}
    if r.get('tol') is not None:
        p['tol'] = scale(r['tol'], f) if not isinstance(r['tol'], list) else r['tol']
        p['tolUnit'] = 'm' if f != 1 or r['unit'] == 'm' else r['unit']
    s = r.get('source', {})
    p['source'] = ' '.join(x for x in [s.get('doc'), ('p.' + s['page']) if s.get('page') else None, s.get('ref')] if x)
    if r.get('formula'):
        p['formula'] = r['formula']
    return p


lines = ['// GENERATED by tools/asset-pipeline/params/xr650l/build.py — do not edit by hand.',
         '// Honda XR650L (RD06, 2002-2024 geometry) sourced geometry for the BikeModel contract (src/core/bike-model.js).',
         '// Units: metres, degrees for angles. Points are [x, y, z]: +X forward, +Y up, +Z rider right, rear axle x = 0, ground y = 0.',
         '// engineParams.crankCenter is in BIKE-ROOT space (= engine-group space when the engine group is untransformed);',
         '// if a module puts the engine group origin at the crank, use [0,0,0] there and translate the group by crankCenter.',
         '// Timing convention: crank degrees, 0 = TDC at the start of the intake stroke (ivo = -BTDC, ivc = 180+ABDC,',
         '// evo = 540-BBDC, evc = 720+ATDC), as used by the existing bike modules. SM93 timing is quoted at 1 mm lift.',
         '// Provenance: every field maps to a canonical key in tools/asset-pipeline/params/xr650l/*.json with tag/tol/source.',
         '']
geo = {k: scale(V(key), f) for k, (key, f) in G.items()}
eng = {k: scale(V(key), f) for k, (key, f) in E.items()}
hp = {k: V(key) for k, key in H.items()}
pv = {f'geometry.{k}': prov(key, f) for k, (key, f) in G.items()}
pv.update({f'engineParams.{k}': prov(key, f) for k, (key, f) in E.items()})
pv.update({f'hardPoints.{k}': prov(key, 1) for k, key in H.items()})
def jdump(o):
    t = json.dumps(o, indent=2)
    return re.sub(r'\[\s*([-0-9.e,\s]+?)\s*\]', lambda m: '[' + ', '.join(x.strip() for x in m.group(1).split(',')) + ']', t)


lines.append('export const geometry = ' + jdump(geo) + ';\n')
lines.append('export const engineParams = ' + jdump(eng) + ';\n')
lines.append('/** Extra sourced hard points (not BikeModel.geometry fields), same units/frame. */')
lines.append('export const hardPoints = ' + jdump(hp) + ';\n')
lines.append('/** field -> { key, tag, verified, tol?, tolUnit?, source, formula? } */')
lines.append('export const provenance = ' + json.dumps(pv, indent=2) + ';\n')
lines.append('''/**
 * Copy the sourced values onto a BikeModel (Vector3 fields are set from the arrays). Pure data otherwise.
 * @param {import('../../../../src/core/bike-model.js').BikeModel} model
 * @param {{engineAtCrank?: boolean}} [opts] engineAtCrank: engine group origin is at the crank centre
 */
export function applyToModel(model, opts = {}) {
  const g = model.geometry;
  for (const [k, v] of Object.entries(geometry)) {
    if (Array.isArray(v) && g[k] && typeof g[k].set === 'function') g[k].set(v[0], v[1], v[2]);
    else g[k] = v;
  }
  const e = model.engineParams;
  for (const [k, v] of Object.entries(engineParams)) {
    if (Array.isArray(v) && e[k] && typeof e[k].set === 'function') e[k].set(v[0], v[1], v[2]);
    else e[k] = v;
  }
  if (opts.engineAtCrank && e.crankCenter && e.crankCenter.set) e.crankCenter.set(0, 0, 0);
  return model;
}

export default { geometry, engineParams, hardPoints, provenance, applyToModel };
''')
with open(os.path.join(OUT, 'geometry.js'), 'w') as fh:
    fh.write('\n'.join(lines))

# ── follow-up merge log (2026-12-16): old values = the params tables generated before this merge ──
_OLD = {  # key: (old value, old tag, old tol, old verified)
    'chassis.shock.eye_upper': ([0.58, 0.80, 0.0], 'estimated', 0.05, False),
    'chassis.shock.eye_lower': ([0.47, 0.40, 0.0], 'estimated', 0.05, False),
    'chassis.shock.eye_to_eye': (0.414849, 'estimated', 0.06, False),
    'engine.rod_cc': (132.0, 'estimated', 3.0, False),
    'engine.conrod.eye_width': (23.0, 'estimated', 1.0, False),
    'engine.pin_height_tdc': (173.0, 'estimated', 3.0, False),
    'engine.deck_along_axis': (0.215, 'estimated', 0.02, False),
    'brake.front.disc.bolt_pcd': (166, 'aftermarket-spec', None, True),
}
_NEW = ['shock.eye_to_eye', 'shock.eye_to_eye_1993_94', 'shock.stroke', 'shock.shaft_od', 'shock.body_id', 'shock.static_compression_est',
        'linkage.avg_ratio', 'linkage.link_cc_est', 'chassis.shock.length_free', 'chassis.shock.length_static',
        'engine.conrod.small_end_bore_am', 'engine.conrod.big_end_bore', 'engine.conrod.length_overall', 'engine.conrod.shaft_length',
        'engine.piston.compression_height', 'engine.piston.crown_height_tdc', 'exhaust.header.id_est']
_NOTED = {'chassis.clamp_offset': 'kept 0.024: TWTEX 22 mm is hearsay, TT850724 20.5+38 is a blocked snippet (both inside +/-10)',
          'rider.footpeg_height': 'kept OEM 415: MCN 406 is a magazine figure',
          'engine.crank.crankpin': 'kept estimated: ProX pages give the rod big-end bore 45, not the pin',
          'engine.valve.in.head_dia': 'kept estimated 36: two more makers list 36 as stock size, links not archived',
          'engine.valve.ex.head_dia': 'kept estimated 31: same maker (KPMI) only',
          'engine.stroke': 'no change; Wiseco 2003 + Woessner 2022 agree (82.0)',
          'shock.rebound_adjuster_marker': 'kept; conflict with the fitted shock documented (open item)'}


def _src(k):
    r = ALL[k]
    return r['source'].get('doc')


FOLLOWUP_LOG = {
    'inputs': ['research/xr650l/FOLLOWUP.md', 'research/xr650l/OWNER-MEASUREMENTS.md', 'research/FOLLOWUP-SUMMARY.md',
               'research/OWNER-MEASUREMENTS-SUMMARY.md'],
    'changed': [{'key': k, 'old': o[0], 'oldTag': o[1], 'oldTol': o[2], 'oldVerified': o[3], 'new': ALL[k]['value'], 'tag': ALL[k]['tag'],
                 'tol': ALL[k].get('tol'), 'verified': ALL[k]['verified'], 'source': _src(k)} for k, o in _OLD.items()],
    'added': [{'key': k, 'value': ALL[k]['value'], 'unit': ALL[k]['unit'], 'tag': ALL[k]['tag'], 'tol': ALL[k].get('tol'),
               'verified': ALL[k]['verified'], 'source': _src(k)} for k in _NEW],
    'evaluatedNotApplied': _NOTED,
    'notForThisBike': 'DR650SE / XR650R / NX650 / XT600 items of the summaries belong to the other bikes\' params.',
}

# ── index.json: stage 0.1 decisions + file list ──
INDEX = {
    'bike': BIKE, 'generated': STAMP, 'modelYearBasis': '2002-2024 (OM02/OM18/HN): caster 27.0 deg, trail 102 mm, length 2190, seat 940. '
    'Mechanically unchanged 1993-2024 except 1993 caster 26.42 deg / trail 97 / length 2185 / seat 950.',
    'files': sorted([f'{n}.json' for n in ASM]) + ['keymap.json', 'geometry.js'],
    'counts': {n: len(r) for n, r in ASM.items()},
    'stage0_1': {
        'errata': [
            {'id': 'E4', 'status': 'decided (lead)', 'decision': 'Colour scheme: start with R-134 Fighting Red 2000-2021 (colours.json). '
             'Geometry is unaffected (no 2007+ mechanical change found).',
             'followup2026_12_16': '2022-2025 = NH196 Ross White with black rims (RevZilla 2022 OEM label "ROSS WHITE" + Honda press '
             '"White"; code NH196 single-source via ZC shrouds); tank stripes red/black 2022-23, red/blue 2024. colours.json '
             'not edited here (not a parameter table).'},
            {'id': 'E1/E2', 'status': 'not applicable', 'note': 'XR650R only. XR650L sides checked against ARCHITECTURE.md: chain L, front disc L, rear disc R, exhaust R (chassis.json layout.side.*).'},
            {'id': 'E3/E5', 'status': 'not applicable', 'note': 'NX650 / XT600 only.'},
        ],
        'conflicts': [
            {'id': 'C5', 'status': 'chosen', 'value': 'swingarm pivot bolt 14 mm', 'keys': ['swingarm.pivot_bolt.dia', 'swingarm.pivot_thread_printed'],
             'note': 'SM93 p.1-16 prints 10 mm (kept as swingarm.pivot_thread_printed, verified:false). Parts book NUT,U,14MM 90305-GE8-003 and 90 N-m agree on 14.'},
            {'id': 'C6', 'status': 'overridden to estimated', 'keys': ['wheel.front.rim.width', 'wheel.rear.rim.width', 'engine.valve.in.head_dia',
             'engine.valve.ex.head_dia', 'brake.rear.disc.id'],
             'note': 'Unconfirmed aftermarket values kept as tag estimated with tol (DATA-MODEL 5 rule); originals in sourceTag/verification. '
                     'engine.rod_cc and engine.conrod.eye_width left this list on 2026-12-16 (ProX 03.1660 read on two readable pages).'},
            {'id': 'C1-C4, C7-C12', 'status': 'not applicable', 'note': 'Other bikes.'},
        ],
        'newOpenItems': [
            'Axle body diameter: SM93 torque table lists 16 mm axle threads, but the hub bearings (6003, 6203, 6303) have 17 mm bores. Body dia set to 17 (estimated) pending the SM wheel chapter figure.',
            'Front disc "hole spacing 166" (WRS) read as the PCD; the square-pattern reading is geometrically impossible on a 256 mm disc.',
            'Shock eye-to-eye now 378 +/- 4 (1995-on; follow-up 2026-12-16). Shock mounts re-placed so the shock fits at rest '
            '(0.369 m) by a 4-constraint solve; linkage pivots still unsourced. OM18 p.16 rebound-adjuster leader (0.363, 0.589) is ~0.14 m '
            'from the adjuster of the fitted shock although OM18 p.81 puts the adjuster at the lower clevis - unresolved; a right-side '
            'photo with the side cover off would settle the shock position.',
            'Stock valve lift and cam base circle: no source; animation placeholders 8.0 / 7.5 mm.',
            'COM height: no source; placeholder 0.62 +/- 0.08 m.',
            'Catalogue names truncated at 17 characters (e.g. BOLT,FLANGE,10X10 90116-MN1-670): such fastener lengths are flagged verified:false.',
            'HN12 press sheet prints a 39.5 mm carburettor; SM93 and HN08/17/24 print 42.5 mm (42.5 used).',
        ],
        'otherAgentsNote': 'The current src/bikes/xr650l.js uses pivot (0.565, 0.455), crank (0.78, 0.50), footpeg x 0.598 and '
                           'axle lead 0.020 - see the residual table in the params-xr650l report before adopting geometry.js.',
    },
    'followupMerge': FOLLOWUP_LOG,
    'recordFormatNote': 'Task spec uses {value, source}; DATA-MODEL 4.6 sketches {v, src}. Same meaning; a converter is trivial.',
}
with open(os.path.join(OUT, 'index.json'), 'w') as fh:
    json.dump(INDEX, fh, indent=1, ensure_ascii=False)
    fh.write('\n')

mc = [c for c in CHECKS if c['kind'] == 'model']
print('wrote', len(ASM), 'assembly files,', len(ALL), 'keys;', sum(1 for c in mc if c['pass']), '/', len(mc), 'model cross-checks pass;',
      sum(1 for c in CHECKS if c['kind'] == 'drawing' and c['pass']), '/', len(CHECKS) - len(mc), 'drawing checks within tol')
for c in CHECKS:
    print(('PASS ' if c['pass'] else ('INFO ' if c['kind'] == 'drawing' else 'FAIL ')) + f"[{c['kind']}] " + c['check'], c['model'], c['published'], 'res', c['residual'], c['unit'])
if not all(c['pass'] for c in mc):
    sys.exit(1)
