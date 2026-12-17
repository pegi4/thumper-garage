#!/usr/bin/env python3
"""DR650SE parameter tables (MODELING-PLAN stage 0.1 + 0.3).

Reads   research/dr650se/dimensions.json, research/dr650se/service-data.json (read-only, data only)
Writes  tools/asset-pipeline/params/dr650se/
          keymap.json            canonical key -> source entry ids
          decisions.json         stage 0.1: errata / conflicts touching this bike, chosen values
          <assembly>.json        one parameter table per MODELING-PLAN 5.2 assembly
          geometry.js            ES module: BikeModel.geometry + engineParams + provenance
Then runs the validation checks and prints the results (exit 1 on failure).

usage: python3 -I tools/asset-pipeline/params/dr650se/build_params.py [--check-only]

Record format (every value):
  { "value": number | [x,y,z] | string, "unit": str, "tag": oem-manual|oem-brochure|aftermarket-spec|
    owner-measured|derived|estimated, "source": {doc, page?, url?, note?, ids[]}, "tol"?: number (same unit,
    mandatory for estimated), "verified": bool, "min"?/"max"? (tolerance band), "limit"? (service limit),
    "formula"? (derived), "note"?, "partNo"?, "appliesTo"? }
Source ids:  "dim:<key>" = research/dr650se/dimensions.json entries[].key
             "sd:<section>/<index>" = research/dr650se/service-data.json sections.<section>[index]
             "img:<file>@px(x,y)" = pixel measurement on a research/dr650se/pages image (done in this script's notes)
             "fu:<key>" = 2026-12-16 follow-up / owner-measurement finding, registry FU below (research/dr650se/FOLLOWUP.md,
                          research/dr650se/OWNER-MEASUREMENTS.md; not yet merged into dimensions.json)
             "cgi:@px(x,y)" = pixel measurement on research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png
Coordinates: metres, +X forward, +Y up, +Z rider's right, rear axle x = 0, ground y = 0 (ARCHITECTURE.md).
"""
import cmath, json, math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
RES = os.path.join(REPO, 'research', 'dr650se')
OUT = HERE
BIKE = 'dr650se'
TAGS = {'oem-manual', 'oem-brochure', 'aftermarket-spec', 'owner-measured', 'derived', 'estimated'}
GENERATED = ('2026-12-16 by tools/asset-pipeline/params/dr650se/build_params.py (task params-dr650se; follow-up + owner '
             'measurements merged by task merge-dr650se)')

DIMS = json.load(open(os.path.join(RES, 'dimensions.json')))
SDATA = json.load(open(os.path.join(RES, 'service-data.json')))
DIM = {e['key']: e for e in DIMS['entries']}

# brochure side view used for photo-scaled points (research/dr650se/_scripts/sideview_points.py)
IMG = 'pages/brochure2026-img/img-004.jpg'
IMG_RA, IMG_FA = (151.23, 316.41), (558.66, 310.48)
IMG_S = 1490.0 / math.hypot(IMG_FA[0] - IMG_RA[0], IMG_FA[1] - IMG_RA[1])  # mm/px
IMG_GY0, IMG_GSL = 404.08, (405.26 - 404.08) / (IMG_FA[0] - IMG_RA[0])


def img_mm(px, py):
    """pixel on IMG -> (x, y) mm in project frame (same transform as sideview_points.py)."""
    return ((px - IMG_RA[0]) * IMG_S, (IMG_GY0 + (px - IMG_RA[0]) * IMG_GSL - py) * IMG_S)


# ----------------------------------------------------------------------------------------------
# hub-centre calibrated side views (task merge-dr650se, 2026-12-16)
# The tyre-silhouette circle fits (IMG_RA/IMG_FA above, scales.json for the CGI) put the axle 8-13 px too high on
# both images: the flattened contact patch pulls the fitted centre up, and the right-hand axle ends sit nearer the
# camera than the tyre centre-plane. Here the axles are the hub centres picked by eye on the RIGHT-hand axle ends
# (rear axle nut, front hollow-axle bore; +/-2 px), i.e. the same depth plane as the RH swingarm-pivot plug and the
# RH cushion-rod bolts measured below. Similarity transform pixel -> mm that puts those two pixels on the SM axles
# (0, R_r) / (1490, R_f), R = OE tyre OD/2 (TW42 647.7, TW41 698.5).
# ----------------------------------------------------------------------------------------------
CGI = 'research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png'   # 2400x1500, Suzuki USA 2027 CGI, RH
CGI_HUB = {'rear': (492.1, 1100.9), 'front': (1867.0, 1075.0)}  # scales.json tyre fit: (503.0,1088.4) / (1863.0,1066.7)
BR_HUB = {'rear': (147.9, 318.75), 'front': (559.9, 311.9)}     # IMG tyre fit: IMG_RA / IMG_FA


def hub_cal(hub):
    ra_mm, fa_mm = complex(0.0, -323.85), complex(1490.0, -349.25)   # (x, -y): image y points down
    a = (complex(*hub['front']) - complex(*hub['rear'])) / (fa_mm - ra_mm)
    b = complex(*hub['rear']) - a * ra_mm

    def to_mm(px, py):
        w = (complex(px, py) - b) / a
        return (w.real, -w.imag)
    to_mm.mm_per_px = 1 / abs(a)
    to_mm.rot_deg = math.degrees(cmath.phase(a))
    return to_mm


CGI_MM, BR_MM = hub_cal(CGI_HUB), hub_cal(BR_HUB)
# pixel picks (centre of the feature, by eye on 4-8x zooms; +/-2 px CGI, +/-1.5 px brochure)
PX_CGI = {'F': (992.8, 981.0),    # swingarm-pivot plug 43585-32E00 (RH frame boss)
          'E': (841.0, 1066.0),   # cushion rod <-> swingarm bracket bolt (14x112, 22 mm nut), rear end of the RH rod plate
          'C': (933.6, 1114.4),   # cushion rod <-> lever bolt (14x109), front end of the RH rod plate
          'D': (974.0, 1066.0)}   # cushion-lever frame pivot (12x65) boss, partly behind the brake-pedal bracket (lower confidence)
PX_BR = {'F': (296.25, 283.75), 'E': (251.9, 308.75), 'C': (280.6, 322.5)}
W_CGI, W_BR = 0.8, 0.2   # inverse-variance weights: CGI 1.08 mm/px vs brochure 3.62 mm/px (sigma ~3 vs ~6 mm)


# ----------------------------------------------------------------------------------------------
# follow-up / owner-measurement registry (research 2026-12-16; recommendations evaluated, not applied blindly)
# Each entry: value, unit, tag, tol? (owner-measured / ambiguous values), doc, url, raw (saved file), file (research
# write-up + section), verdict (as given by the research: confirmed / found-by-verifier / owner high|medium), note.
# `verified` is True only for values the follow-up's verifier pass confirmed from a saved raw file.
# ----------------------------------------------------------------------------------------------
FUF, OMF = 'research/dr650se/FOLLOWUP.md', 'research/dr650se/OWNER-MEASUREMENTS.md'
TEKNIK_STOCK = ('https://www.teknikmotorsport.com/bike-suspension-parts/suzuki/dr650se/2019/?pgnum=4',
                'research/dr650se/raw/followup-teknik-stockdata/dr650se-2019-pgnum4.html (+ raw/followup-verify-teknik-stockdata-years/)')
XPERIENCE = ('https://www.teknikmotorsport.com/46su96-t4115-tr-suzuki-dr650-se-rear-shock',
             'research/dr650se/raw/followup-verify-teknik-xperience-live/46su96-t4115-tr-suzuki-dr650-se-rear-shock.html')
YSS = ('https://www.brixiamoto.com/en/yss-rear-shock-absorber-mz456-460trl-10-x-357855.html',
       'research/dr650se/raw/followup-brixiamoto-yss-bitubo/yss-mz456-460trl-10-x-357855.html')
STOPP = ('https://www.s3performance.com.au/disc-rotor-rear-dr650-96-08/DBRSDR696',
         'research/dr650se/raw/followup-s3performance-dbrsdr696/page.html')
XC_R = ('https://www.cross-center.com/en/spokes-and-spoke-sets/all-spoke-sets/spoke-set-suzuki-dr-650-se-17x250-96-rear-wheel.html',
        'research/dr650se/raw/followup-crosscenter-jsonrpc-dr650-spokes/article-161952235-rear-17x250-96.json')
XC_F = ('https://www.cross-center.com/backend/jsonrpc/v1/?webshop=39518&language=en (Article.list "50-0213")',
        'research/dr650se/raw/followup-crosscenter-jsonrpc-dr650-spokes/articlelist-search-50-0213.json')
WOESS = ('https://www.woessner-kolben.de/fileadmin/Downloads/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf',
         'research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf (p.244-245)')
DRR_SHOCK = 'https://drriders.com/shock-swap-on-the-cheap-husqvarna-sm610-shock-onto-t32550-s30.html'
DRR_LINK = 'https://drriders.com/rear-suspension-connecting-links-calculations-t8128.html'
DRR_BONES = 'https://drriders.com/raising-links-dog-bones-t7274-s10.html'


def _fu(value, unit, tag, doc, src, file, verdict, note, tol=None, verified=False):
    url, raw = src if isinstance(src, tuple) else (src, None)
    return {'value': value, 'unit': unit, 'tag': tag, 'tol': tol, 'doc': doc, 'url': url, 'raw': raw, 'file': file,
            'verdict': verdict, 'note': note, 'verified': verified}


FU = {
    # --- rear shock (KYB 62100-32E21) ---
    'shock.e2e.owner': _fu(454.0, 'mm', 'owner-measured', 'OWNER-DRRIDERS', DRR_SHOCK, OMF + ' "Rear shock, eye to eye"',
        'high (barefoot_thumper_dumper 18 May 2026, re-measured stock shock, +/-1 mm; repeated by DReader01 and Wizbyu 22 Sep 2026)',
        'stock shock eye-to-eye, centre to centre, UPPER clevis hole = standard ride height', tol=1.0),
    'shock.e2e.owner.low_hole': _fu(440.0, 'mm', 'owner-measured', 'OWNER-DRRIDERS', DRR_SHOCK, OMF + ' "Rear shock, eye to eye"',
        'high (same tape)', 'LOWER clevis hole = factory lowering position (SM 5-47/5-56 low-seat kit 42300-32820/-32810)', tol=1.0),
    'shock.overall_length.owner': _fu(485.0, 'mm', 'owner-measured', 'OWNER-DRRIDERS', DRR_SHOCK, OMF + ' "Rear shock, eye to eye"',
        'high (same tape)', 'overall length incl. eye and clevis ends', tol=1.0),
    'shock.stroke_to_bumper.owner': _fu(70.0, 'mm', 'owner-measured', 'OWNER-DRRIDERS', DRR_SHOCK, OMF + ' "Rear shock, eye to eye"',
        'high (same tape)', 'exposed shaft stroke before the bump rubber (NOT the 123 mm full stroke)', tol=2.0),
    'shock.e2e.stock.teknik': _fu(456.0, 'mm', 'aftermarket-spec', 'AFT-TEKNIK', TEKNIK_STOCK, FUF + ' 2a',
        'confirmed (same block on the 1996/1997/2010/2019 pages; one shop)', 'stock KYB eye-to-eye, hole not stated',
        verified=True),
    'shock.e2e.tractive': _fu(455.0, 'mm', 'aftermarket-spec', 'AFT-TRACTIVE', XPERIENCE, FUF + ' 2a',
        'found-by-verifier (corrects the dead X-CITE URL)', 'TracTive X-PERIENCE 46SU96-T4115-TR; Ohlins SU602 455.0 (+0/-12); '
        'YSS TUV 450-460, MZ456-460TRL-10 455-465', verified=True),
    'shock.stroke.spread': _fu('123 stock (Teknik) / 126 TracTive / 128 Ohlins (metal to metal)', 'mm', 'aftermarket-spec',
        'AFT-TEKNIK', TEKNIK_STOCK, FUF + ' 2a', 'confirmed', 'stock value 123 kept for the stock shock', verified=True),
    'shock.n2_pressure': _fu(142, 'psi', 'aftermarket-spec', 'AFT-TEKNIK', TEKNIK_STOCK, FUF + ' 2a', 'confirmed',
        'stock KYB reservoir nitrogen pressure (not geometry)', verified=True),
    'shock.shaft_blank': _fu(230.0, 'mm', 'aftermarket-spec', 'AFT-TEKNIK',
        ('https://teknikmotorsport.com/Suzuki-DR650-SE-new-replacement-shock-shaft',
         'research/dr650se/raw/followup-teknik-shock-shaft/Suzuki-DR650-SE-new-replacement-shock-shaft.html'), FUF + ' 2a',
        'confirmed', 'OEM-replacement shaft blank D14 x 230 (SKU 22-004-38): blank length, NOT the exposed length', verified=True),
    'shock.upper_eye_id': _fu(10.0, 'mm', 'aftermarket-spec', 'AFT-YSS', YSS, FUF + ' 2a', 'confirmed',
        'YSS MZ456-460TRL-10 upper eye ID; matches the OEM M10x48 mount bolt', verified=True),
    'shock.lower_clevis_width': _fu(30.0, 'mm', 'aftermarket-spec', 'AFT-YSS', YSS, FUF + ' 2a', 'confirmed (replacement part)',
        'YSS drop-in clevis inner width; the clevis TYPE is OEM (SM 5-56 lowering illustration), the width is not OEM-confirmed',
        verified=True),
    'sag.rider': _fu(85.0, 'mm', 'aftermarket-spec', 'AFT-TEKNIK', TEKNIK_STOCK, FUF + ' 2a',
        'confirmed (Cogent Dynamics Mojave manual: "about 85 mm")', 'standard rear rider (race) sag, wheel, from top-out', verified=True),
    # --- linkage / swingarm ---
    'swingarm.length.owner': _fu(553.0, 'mm', 'owner-measured', 'OWNER-DRRIDERS', DRR_LINK, OMF + ' "Swingarm and linkage"',
        'medium (Mi_ka 4 May 2013: used as length (B) in a linkage calculation, no tape described; chain-adjuster position unknown)',
        'swingarm pivot to rear axle', tol=10.0),
    'linkage.rod.owner': _fu(113.0, 'mm', 'owner-measured', 'OWNER-DRRIDERS', DRR_BONES, OMF + ' "Swingarm and linkage"',
        'high (Mi_ka 8 May 2013 "Measured mine at 113mm"; foaminsert ~112 on the bike)',
        'stock cushion rods (dogbones) 62510-32E00, hole centre to hole centre; holes 14 (swingarm) / 15 (lever), plate 8 thick',
        tol=1.0),
    'linkage.rod.holes.owner': _fu([14.0, 15.0, 8.0], 'mm', 'owner-measured', 'OWNER-DRRIDERS', DRR_BONES,
        OMF + ' "Swingarm and linkage"', 'high', 'rod hole swingarm side / lever side / plate thickness', tol=0.5),
    'swingarm.pivot_spacer.owner': _fu(150.0, 'mm', 'owner-measured', 'OWNER-DRRIDERS', 'https://drriders.com/dr650-swingarm-torque-t11856.html',
        OMF + ' "Swingarm and linkage"', 'high (Dobbo 22 Jun 2014)', 'inner swingarm pivot spacer length; with the bearing '
        'sleeves it protrudes ~1 mm beyond the swingarm pivot housing -> pivot housing width ~148 mm', tol=1.0),
    'swingarm.mika_E.owner': _fu(189.0, 'mm', 'owner-measured', 'OWNER-DRRIDERS', DRR_LINK, OMF + ' "Swingarm and linkage"',
        'medium ("not too coarsely measured"); the figure defining (E) is not saved', 'Mi_ka linkage dimension (E); matches '
        'pivot -> rod/swingarm bolt on the CGI (189.0 mm) - definition assumed, NOT used as an input', tol=5.0),
    # --- front end ---
    'fork.spacing.owner': _fu(185.7, 'mm', 'owner-measured', 'OWNER-REDDIT',
        'https://www.reddit.com/r/dr650/comments/ddrlkc/advice_please_dr650_fork_centres_width/', OMF + ' "Fork spacing and offset"',
        'high (anoninor 6 Oct 2019, 7 5/16 in tape; Joerg/dr-650.de 20 May 2020: 185 mm vernier on the 41 mm SP44/SR41 forks)',
        'fork tube centre to centre (SE, 43 mm tubes); +/-1/16 in', tol=1.6),
    'fork.axle_cl_to_head_cl.owner': _fu(60.0, 'mm', 'owner-measured', 'OWNER-ADVRIDER',
        'https://www.advrider.com/f/threads/bergdonks-dr650s-and-the-odd-tangent.646076/page-31', OMF + ' "Fork spacing and offset"',
        'medium (BergDonk 31 Dec 2013; perpendicular or horizontal not stated)', 'axle CL to steering-head CL. NOT ADOPTED: '
        'contradicts the SM-derived total offset 69.1 (trail 111 / caster 28.5 / TW41 radius); kept as a recorded conflict', tol=5.0),
    # --- wheels ---
    'wheel.front.spokes': _fu(36, 'count', 'aftermarket-spec', 'AFT-CROSSCENTER', XC_F, FUF + ' 2a', 'found-by-verifier',
        'Cross-Center 50-0213 (hub 54111-31D00/31D01/31D10, OEM ref 55320-31D00): 18 x 3.6x225 outer + 18 x 3.6x227 inner, '
        'nipple 7.0x20 (9G)', verified=True),
    'wheel.rear.spokes': _fu(36, 'count', 'aftermarket-spec', 'AFT-CROSSCENTER', XC_R, FUF + ' 2a', 'confirmed',
        'Cross-Center 50-0235 (hub 64111-15D10, 4-bolt disc, OEM ref 65320-32E00): 18 x 4x161 left + 18 x 4x171 right, '
        'nipple 7.6x20 (8G)', verified=True),
    # --- brakes ---
    'brake.rear.disc.id': _fu(118.0, 'mm', 'aftermarket-spec', 'AFT-STOPP', STOPP, FUF + ' 2a', 'confirmed (saved page)',
        'Stopp DBRSDR696 "Inner Diameter: 118mm"; fitment DR650SE 1996-2012', verified=True),
    'brake.rear.disc.pcd': _fu(142.0, 'mm', 'aftermarket-spec', 'AFT-STOPP', STOPP, FUF + ' 2a', 'confirmed (saved page)',
        'Stopp DBRSDR696 "Bolt Centre: 142mm" (same PCD as the front)', verified=True),
    'brake.rear.disc.bolt_hole': _fu(8.0, 'mm', 'aftermarket-spec', 'AFT-STOPP', STOPP, FUF + ' 2a', 'confirmed, meaning ambiguous',
        '"Bolt Diameter: 8mm" - hole or bolt not stated (front Stopp page says 10 for M8); OEM bolts M8x20 -> hole taken '
        'as 8.5 clearance', tol=1.5),
    'header.od.sellers': _fu(38.1, 'mm', 'estimated', 'SELLERS', 'https://procycle.us/product/2059-headpipe-procycle-ss-pro-flow',
        OMF + ' "Header pipe"', 'medium (seller text, not a caliper photo)', 'stock header OD 1.5 in / 38 mm', tol=2.5),
    # --- engine ---
    'engine.piston.compression_height': _fu(28.70, 'mm', 'aftermarket-spec', 'AFT-WOESSNER', WOESS, FUF + ' 2a',
        'confirmed (Woessner 8591 "DR 650 SE 1996-2009"; same row stroke 82.00 and pin 23)', 'forged replacement piston; '
        'OEM compression height not published, replacement pistons keep it to hold the 9.5:1 ratio', verified=True),
    'engine.piston.pin.woessner': _fu([23.0, 17.0, 55.5], 'mm', 'aftermarket-spec', 'AFT-WOESSNER', WOESS, FUF + ' 2a',
        'confirmed', 'Woessner pin WP024-SP OD x ID x L (OD = OEM 23)', verified=True),
}


def fsrc(*keys, note=None, extra_ids=()):
    """source block from one or more FU entries."""
    e = FU[keys[0]]
    out = {'doc': e['doc']}
    if e['url']:
        out['url'] = e['url']
    if e['raw']:
        out['raw'] = e['raw']
    out['file'] = e['file']
    out['verdict'] = e['verdict']
    n = note or e['note']
    if n:
        out['note'] = n
    out['ids'] = ['fu:' + k for k in keys] + list(extra_ids)
    for k in keys:
        assert k in FU, k
    return out


def from_fu(asm, key, fkey, unit=None, scale=1.0, **kw):
    e = FU[fkey]
    v = e['value']
    if isinstance(v, (int, float)) and not isinstance(v, bool) and scale != 1.0:
        v = round(v * scale, 6)
    tol = kw.pop('tol', None)
    if tol is None and e['tol'] is not None:
        tol = round(e['tol'] * scale, 6)
    return put(asm, key, v, unit or e['unit'], kw.pop('tag', e['tag']), kw.pop('source', None) or fsrc(fkey),
               tol=tol, verified=kw.pop('verified', e['verified']), **kw)


# ----------------------------------------------------------------------------------------------
# source helpers
# ----------------------------------------------------------------------------------------------
def _doc_of(key, s):
    note, url = s.get('note') or '', s.get('url') or ''
    if key.startswith('cat.') or 'parts catalogue' in note.lower() or 'DR650SEM1' in note:
        return 'PC-M1'
    if 'mxrob' in url or 'PC-K6' in note:
        return 'PC-K6'
    if '2026dualsport' in url:
        return 'BR2026' if s.get('type') != 'estimated' else 'BR2026-photo'
    if '2025dualsport' in url:
        return 'BR2025'
    if 'brochure-2013' in url:
        return 'BR2013'
    if 'teknik' in url and 'TracTive' in url:
        return 'AFT-TRACTIVE'
    if 'teknik' in url:
        return 'AFT-TEKNIK'
    if 'jtsprockets' in url:
        return 'AFT-JT'
    if 'ebc' in url:
        return 'AFT-EBC'
    if 'Bridgestone' in url:
        return 'AFT-BRIDGESTONE'
    if 's3performance' in url:
        return 'AFT-STOPP'
    if 'YTX9' in url:
        return 'AFT-YUASA'
    if 'fortnine' in url:
        return 'AFT-DID'
    if 'wemoto' in url:
        return 'AFT-WEMOTO'
    if 'manua.ls' in url or 'OM2020' in note:
        return 'OM2020'
    if s.get('type') == 'derived':
        return 'derived'
    return 'SM'


def _page_of(note):
    m = re.search(r'\bp(?:age|\.)\s*([0-9]+-[0-9]+|[0-9]+)', note or '')
    return m.group(1) if m else None


USED = {}  # canonical key -> list of ids (keymap)


def dsrc(*keys, note=None):
    """source block from one or more dimensions.json entries."""
    e = DIM[keys[0]]
    s = e['source']
    out = {'doc': _doc_of(keys[0], s)}
    pg = _page_of(s.get('note'))
    if pg:
        out['page'] = pg
    if s.get('url'):
        out['url'] = s['url']
    n = note or s.get('note')
    if n:
        out['note'] = n
    out['ids'] = ['dim:' + k for k in keys]
    for k in keys:
        assert k in DIM, k
    return out


def sd_find(section, needle, nth=0):
    rows = SDATA['sections'][section]
    hits = [i for i, r in enumerate(rows) if needle.lower() in r['item'].lower()]
    if len(hits) <= nth:
        raise KeyError(f'service-data {section}: {needle!r}')
    return hits[nth]


def ssrc(section, needle, nth=0, note=None, extra_ids=()):
    i = sd_find(section, needle, nth)
    r = SDATA['sections'][section][i]
    src = r['source'] if isinstance(r['source'], dict) else {}
    out = {'doc': src.get('doc', 'SM')}
    if src.get('page'):
        out['page'] = src['page']
    out['item'] = r['item']
    if note:
        out['note'] = note
    out['ids'] = [f'sd:{section}/{i}'] + list(extra_ids)
    return out


def sd_row(section, needle, nth=0):
    return SDATA['sections'][section][sd_find(section, needle, nth)]


def dverified(*keys):
    vals = [DIM[k].get('verified') for k in keys]
    return all(v is True for v in vals)


# ----------------------------------------------------------------------------------------------
# record builder
# ----------------------------------------------------------------------------------------------
TABLES = {}
META = {}


def put(asm, key, value, unit, tag, source, tol=None, verified=False, **kw):
    assert tag in TAGS, (key, tag)
    assert source, key
    if tag == 'estimated':
        assert tol is not None, f'{key}: estimated without tol'
    rec = {'value': value, 'unit': unit, 'tag': tag, 'source': source}
    if tol is not None:
        rec['tol'] = tol
    rec['verified'] = bool(verified)
    for k, v in kw.items():
        if v is not None:
            rec[k] = v
    t = TABLES.setdefault(asm, {})
    assert key not in t, f'duplicate {asm}:{key}'
    t[key] = rec
    ids = list(source.get('ids', []))
    u = USED.setdefault(key, {'assemblies': [], 'ids': [], 'mode': None})
    if asm not in u['assemblies']:
        u['assemblies'].append(asm)
    u['ids'] += [i for i in ids if i not in u['ids']]
    if u['mode'] is None:  # first (primary) definition wins; later copies are cross-references
        u['mode'] = ('direct' if tag not in ('derived', 'estimated') else tag)
    return rec


def rng(v):
    """[min,max] -> midpoint, min, max"""
    if isinstance(v, list) and len(v) == 2 and all(isinstance(x, (int, float)) for x in v):
        return round((v[0] + v[1]) / 2, 6), v[0], v[1]
    return v, None, None


def from_dim(asm, key, dkey, unit=None, scale=1.0, **kw):
    e = DIM[dkey]
    v, mn, mx = rng(e['value'])
    if isinstance(v, (int, float)):
        v = round(v * scale, 6)
    if mn is not None:
        mn, mx = round(mn * scale, 6), round(mx * scale, 6)
    tag = e['source']['type']
    ver = e.get('verified') is True
    if tag == 'derived' and e.get('verified') is None:
        ver = False
    mn = kw.pop('min', mn)
    mx = kw.pop('max', mx)
    return put(asm, key, v, unit or e['unit'], tag, kw.pop('source', None) or dsrc(dkey), verified=kw.pop('verified', ver),
               min=mn, max=mx, **kw)


def ids_of(*keys):
    return [i for k in keys for i in USED[k]['ids']]


def val(asm, key):
    return TABLES[asm][key]['value']


def meta(asm, fiche, title, units, note=None):
    META[asm] = {'bike': BIKE, 'assembly': asm, 'title': title, 'fiche': fiche, 'units': units,
                 'schema': 'thumper-garage/params@1 {value,unit,tag,source,tol?,verified,min?,max?,limit?,formula?,note?}',
                 'generated': GENERATED,
                 'coordinates': 'metres; +X forward, +Y up, +Z rider right; rear axle x=0; ground y=0 (ARCHITECTURE.md)',
                 'loadState': 'unladen, standard (not low-seat) suspension, rear axle at mid chain adjustment, tyres TW41/TW42',
                 'variant': 'DR650SE/DR650S 1996-2027 (geometry unchanged); BOM basis DR650SEM1 2021 E24; colours 2025-27',
                 'note': note}


R2D = 180 / math.pi
C = 28.5  # caster deg, checked below against DIM
SINC, COSC, TANC = math.sin(math.radians(C)), math.cos(math.radians(C)), math.tan(math.radians(C))

# ==============================================================================================
# chassis.json  (hard points, metres)
# ==============================================================================================
A = 'chassis'
meta(A, ['FIG.401A', 'FIG.524A', 'FIG.541A', 'FIG.543A'], 'Hard-point skeleton (MODELING-PLAN 5.2 step 1)',
     'm, deg, kg (unless the record says otherwise)')

wb = DIM['vehicle.wheelbase']['value'] / 1000
assert DIM['chassis.caster']['value'] == C
trail = DIM['chassis.trail']['value'] / 1000
odF, odR = DIM['tyres.front.overall_diameter']['value'], DIM['tyres.rear.overall_diameter']['value']
odF_iso, odR_iso = DIM['tyres.front.overall_diameter_iso']['value'], DIM['tyres.rear.overall_diameter_iso']['value']
rF, rR = odF / 2000, odR / 2000

from_dim(A, 'vehicle.wheelbase', 'vehicle.wheelbase', unit='m', scale=1e-3, tol=0.001,
         note='SM vehicle-level figure, rounded to mm; plan G1 tolerance +/-1 mm')
put(A, 'vehicle.wheelbase.low_seat', DIM['vehicle.wheelbase.low_seat']['value'] / 1000, 'm', 'oem-manual',
    dsrc('vehicle.wheelbase.low_seat'), verified=dverified('vehicle.wheelbase.low_seat'),
    appliesTo='option seat_height=low (kit 42300-32820/-32810)')
from_dim(A, 'vehicle.length', 'vehicle.overall_length.us', unit='m', scale=1e-3,
         appliesTo='all markets except E-17/18/22/28 (long rear fender)')
from_dim(A, 'vehicle.length.long_fender', 'vehicle.overall_length.e28', unit='m', scale=1e-3,
         appliesTo='E-17/18/22/28 long rear fender')
from_dim(A, 'vehicle.width', 'vehicle.overall_width', unit='m', scale=1e-3,
         note='across handlebar / lever ends incl. bar-end balancers')
from_dim(A, 'vehicle.height', 'vehicle.overall_height', unit='m', scale=1e-3, appliesTo='2002-2027',
         note='excludes mirrors (photo mirror top 1.382 m); 1996-2001 = 1.205 m')
from_dim(A, 'vehicle.height.1996_2001', 'vehicle.overall_height.1996', unit='m', scale=1e-3, appliesTo='1996-2001')
from_dim(A, 'vehicle.ground_clearance', 'vehicle.ground_clearance', unit='m', scale=1e-3)
from_dim(A, 'vehicle.seat_height', 'vehicle.seat_height', unit='m', scale=1e-3)
from_dim(A, 'vehicle.mass_dry', 'vehicle.dry_mass')
from_dim(A, 'vehicle.mass_curb', 'vehicle.curb_mass')
put(A, 'vehicle.com_height', 0.60, 'm', 'estimated',
    {'doc': 'none', 'note': 'no source; typical unladen dual-sport CoM height (engine ~0.40-0.75 m, tank 0.85-1.07 m); '
     'simulator input only', 'ids': []}, tol=0.05)

from_dim(A, 'chassis.caster_deg', 'chassis.caster', note='28 deg 30 min (SM 1-8)')
from_dim(A, 'chassis.trail', 'chassis.trail', unit='m', scale=1e-3, tol=0.001)
from_dim(A, 'chassis.steering_lock_deg', 'chassis.steering_angle')
from_dim(A, 'chassis.turning_radius', 'chassis.turning_radius', unit='m', scale=1e-3)

# wheel radii (unladen, tyre-maker OD of the OE tyres)
put(A, 'wheel.front.radius', round(rF, 5), 'm', 'aftermarket-spec', dsrc('tyres.front.overall_diameter'), tol=0.0015,
    verified=True, formula='OD/2, Bridgestone TW41 90/90-21 OD 698.5 mm', note='ISO nominal radius 0.3477 (OD 695.4) - see crossChecks')
put(A, 'wheel.rear.radius', round(rR, 5), 'm', 'aftermarket-spec', dsrc('tyres.rear.overall_diameter'), tol=0.0015,
    verified=True, formula='OD/2, Bridgestone TW42 120/90-17 OD 647.7 mm', note='ISO nominal radius 0.3239 (OD 647.8)')
put(A, 'wheel.front.radius_iso', round(odF_iso / 2000, 5), 'm', 'derived', dsrc('tyres.front.overall_diameter_iso'),
    verified=True, formula='(21*25.4 + 2*0.90*90)/2 mm')
put(A, 'wheel.rear.radius_iso', round(odR_iso / 2000, 5), 'm', 'derived', dsrc('tyres.rear.overall_diameter_iso'),
    verified=True, formula='(17*25.4 + 2*0.90*120)/2 mm')

rear_axle = [0.0, round(rR, 5), 0.0]
front_axle = [round(wb, 5), round(rF, 5), 0.0]
src_axles = {'doc': 'derived', 'note': 'x from SM wheelbase 1490; y = OE tyre radius (TW41/TW42 OD/2)',
             'ids': ['dim:vehicle.wheelbase', 'dim:tyres.front.overall_diameter', 'dim:tyres.rear.overall_diameter']}
put(A, 'chassis.rear_axle', rear_axle, 'm', 'derived', src_axles, tol=0.0015, verified=True,
    formula='(0, R_rear, 0) by definition of the project frame', note='photo circle fit: y 0.321 (tyre OD 641 vs 647.7)')
put(A, 'chassis.front_axle', front_axle, 'm', 'derived', src_axles, tol=0.0015, verified=True,
    formula='(wheelbase, R_front, 0)', note='photo circle fit: y 0.347 (tyre OD 693 vs 698.5)')
put(A, 'chassis.rear_contact', [0.0, 0.0, 0.0], 'm', 'derived', src_axles, verified=True, formula='below rear axle')
put(A, 'chassis.front_contact', [round(wb, 5), 0.0, 0.0], 'm', 'derived', src_axles, verified=True,
    formula='below front axle (wheelbase)')

# steering axis
xg = wb + trail
put(A, 'chassis.steering_axis.ground_point', [round(xg, 5), 0.0, 0.0], 'm', 'derived',
    {'doc': 'derived', 'ids': ['dim:vehicle.wheelbase', 'dim:chassis.trail', 'dim:geometry.steering_axis.ground_x.derived']},
    tol=0.0015, verified=True, formula='x = wheelbase + trail = 1.490 + 0.111')
put(A, 'chassis.steering_axis.direction', [round(-SINC, 6), round(COSC, 6), 0.0], 'unit vector', 'derived',
    {'doc': 'derived', 'ids': ['dim:chassis.caster']}, verified=True,
    formula='(-sin caster, cos caster, 0); points up and back; x_axis(y) = x_ground - y*tan(caster)')
off_total = rF * SINC - trail * COSC
put(A, 'chassis.fork_offset_total', round(off_total, 5), 'm', 'derived',
    {'doc': 'derived', 'ids': ['dim:geometry.fork_offset_total.derived', 'dim:tyres.front.overall_diameter',
                               'dim:chassis.caster', 'dim:chassis.trail']}, tol=0.0015, verified=True,
    formula='R_f*sin(caster) - trail*cos(caster) = 0.34925*0.47716 - 0.111*0.87882',
    note='perpendicular distance front axle -> steering axis = clamp offset + axle lead; +/-1.5 mm from tyre radius uncertainty')

# axle lead measured on the brochure photo (gold slider centre-line, px rows 270..302)
gold_rows = [(270, 525.5), (302, 543.0)]
slope = (gold_rows[1][1] - gold_rows[0][1]) / (gold_rows[1][0] - gold_rows[0][0])
x_leg_at_axle = gold_rows[1][1] + (IMG_FA[1] - gold_rows[1][0]) * slope
lead_px_h = IMG_FA[0] - x_leg_at_axle
lead_mm = lead_px_h * IMG_S * COSC
fork_angle_photo = math.degrees(math.atan(slope))
put(A, 'chassis.axle_lead', 0.042, 'm', 'estimated',
    {'doc': 'BR2026-photo', 'ids': [f'img:{IMG}@px(525.5,270)', f'img:{IMG}@px(543.0,302)', f'img:{IMG}@px(558.66,310.48)'],
     'note': f'visible gold slider centre-line extrapolated to axle height passes {lead_px_h:.1f} px behind the axle '
             f'centre -> {lead_mm:.0f} mm perpendicular (lower bound: the lit gold band is narrower than the ~60 mm slider); '
             f'fork-top point (432,108) on the same image gives ~55 mm. Chosen 42 mm.'},
    tol=0.015, formula='perpendicular distance fork-tube axis -> axle centre (axle ahead of the tube axis)')
clamp_off = off_total - 0.042
put(A, 'chassis.clamp_offset', round(clamp_off, 4), 'm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('chassis.fork_offset_total', 'chassis.axle_lead')}, tol=0.015,
    formula='fork_offset_total - axle_lead', note='triple-clamp offset (stem axis -> fork-tube axis, perpendicular). '
    'Owner measurement wanted (MODELING-PLAN 8.1); sheet assumed lead 0 (clamp 69 mm) which the photo contradicts. '
    '2026-12-16 follow-up: no stock clamp offset found; BergDonk "axle CL to steering-head CL 60 mm" (owner, medium, '
    'undefined direction) contradicts the SM-derived 69.1 total and is not adopted (decisions new-10)')
fork_sp = FU['fork.spacing.owner']['value'] / 1000
from_fu(A, 'chassis.fork_spacing', 'fork.spacing.owner', unit='m', scale=1e-3, formula='fork-tube centre to centre (lateral)',
        note='owner tape 7 5/16 in = 185.7 mm on a DR650SE (43 mm tubes); replaces the MODELING-SHEET assumption 0.200 +/-0.020 '
             '(task merge-dr650se). Tube gap 185.7 - 43 = 142.7 mm; front tyre section 90 mm')

# head / clamps on the steering axis
def on_axis(y):
    return xg - y * TANC

y_top = DIM['geometry.top_clamp_top_y.estimated']['value'] / 1000
head_top = [round(on_axis(y_top), 4), round(y_top, 4), 0.0]
s_lc = 0.170  # top of upper clamp -> bottom of lower clamp, along axis (sheet E)
head_bot = [round(head_top[0] + s_lc * SINC, 4), round(head_top[1] - s_lc * COSC, 4), 0.0]
put(A, 'chassis.head.top', head_top, 'm', 'estimated',
    dsrc('geometry.top_clamp_top_y.estimated', note='y photo-scaled (partly hidden by headlamp housing); x placed on the '
         'derived steering axis'), tol=0.030, formula='(x_ground - y*tan(caster), y_photo, 0)',
    note='top face of upper triple clamp, on the steering axis')
put(A, 'chassis.head.bottom', head_bot, 'm', 'estimated',
    {'doc': 'MODELING-SHEET', 'note': 'bottom face of lower clamp assumed 0.170 m below head.top along the axis (E)',
     'ids': ['dim:geometry.top_clamp_top_y.estimated']}, tol=0.030, formula='head.top - 0.170*axis_dir')
ht_top = [round(on_axis(1.060), 4), 1.060, 0.0]
ht_bot = [round(on_axis(0.950), 4), 0.950, 0.0]
put(A, 'chassis.head_tube.top', ht_top, 'm', 'estimated',
    {'doc': 'MODELING-SHEET', 'note': 'frame head tube spans between the clamps; y E', 'ids': []}, tol=0.030)
put(A, 'chassis.head_tube.bottom', ht_bot, 'm', 'estimated',
    {'doc': 'MODELING-SHEET', 'note': 'frame head tube spans between the clamps; y E', 'ids': []}, tol=0.030)
hz = clamp_off / COSC
fork_top = [round(on_axis(y_top) + hz, 4), round(y_top, 4), 0.0]
put(A, 'chassis.fork_tube_top', fork_top, 'm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('chassis.head.top', 'chassis.clamp_offset')}, tol=0.035,
    formula='steering-axis point at head.top height + clamp_offset/cos(caster) in x; z = +/- fork_spacing/2',
    note=f'centre-plane projection of each fork-tube top (z = +/-{fork_sp / 2:.5f})')
# axle projection on fork-tube axis -> leg length
u = (-SINC, COSC)
p_top = (fork_top[0], fork_top[1])
d = (front_axle[0] - p_top[0], front_axle[1] - p_top[1])
along = d[0] * u[0] + d[1] * u[1]
put(A, 'chassis.fork_leg_length', round(-along, 4), 'm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('chassis.fork_tube_top', 'chassis.front_axle')}, tol=0.035,
    formula='(fork_tube_top - front_axle) . axis_dir', note='tube top to axle, measured along the fork axis at rest (unladen); '
    'sheet value 0.839 assumed lead 0')

# swingarm pivot (task merge-dr650se): RH pivot-plug centre on two hub-calibrated side views (see hub_cal above)
F_cgi, F_br = CGI_MM(*PX_CGI['F']), BR_MM(*PX_BR['F'])
pv_mm = (W_CGI * F_cgi[0] + W_BR * F_br[0], W_CGI * F_cgi[1] + W_BR * F_br[1])
pvx, pvy = round(pv_mm[0] / 1000, 4), round(pv_mm[1] / 1000, 4)
pv_mm = (pvx * 1000, pvy * 1000)
pivot = [pvx, pvy, 0.0]
pv_old = (DIM['geometry.swingarm.pivot_x.estimated']['value'], DIM['geometry.swingarm.pivot_y.estimated']['value'])
put(A, 'chassis.swingarm.pivot', pivot, 'm', 'estimated',
    {'doc': 'CGI-2027 + BR2026-photo', 'file': CGI,
     'ids': [f'cgi:@px{PX_CGI["F"]}', f'img:{IMG}@px{PX_BR["F"]}', 'dim:vehicle.wheelbase', 'dim:geometry.swingarm.pivot_x.estimated',
             'dim:geometry.swingarm.pivot_y.estimated'],
     'note': f'RH frame pivot-plug centre: Suzuki USA 2027 CGI px {PX_CGI["F"]} -> ({F_cgi[0]:.1f}, {F_cgi[1]:.1f}) mm at '
             f'{CGI_MM.mm_per_px:.4f} mm/px; 2026 brochure photo px {PX_BR["F"]} -> ({F_br[0]:.1f}, {F_br[1]:.1f}) mm at '
             f'{BR_MM.mm_per_px:.4f} mm/px; both calibrated on the RH hub centres to the SM wheelbase / OE tyre radii, '
             f'weighted {W_CGI}/{W_BR}. Replaces the research key ({pv_old[0]}, {pv_old[1]}) +/-15, which used the same brochure '
             f'pixel with the tyre-fit calibration. +/-8 mm = pick +/-2 px plus image suspension state vs SM unladen (both '
             f'images read the seat ~20 mm above SM 885)'},
    tol=0.008, partNo='43585-32E00 / 43595-32E00 (pivot plugs)')
sa_len_mm = math.hypot(pv_mm[0], pv_mm[1] - rR * 1000)
put(A, 'chassis.swingarm.length', round(sa_len_mm / 1000, 4), 'm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('chassis.swingarm.pivot', 'chassis.rear_axle') + ['fu:swingarm.length.owner',
                                                                                        'dim:geometry.swingarm.length.estimated']},
    tol=0.008, formula='|pivot - rear_axle| (rear axle at the SM-wheelbase chain-adjuster position)',
    note='cross-checks (S1): owner 553 +/-10 (Mi_ka 2013, medium), research photo key 542 +/-15 (tyre-fit calibration)')
put(A, 'chassis.swingarm.angle_deg', round(math.degrees(math.atan2(pvy - rR, pvx)), 2), 'deg', 'estimated',
    {'doc': 'derived', 'ids': ids_of('chassis.swingarm.pivot', 'chassis.rear_axle')}, tol=0.9,
    formula='atan2(pivot.y - axle.y, pivot.x - axle.x)', note='rising to the front; tol from +/-8 mm pivot')

# shock / linkage (task merge-dr650se)
#   frame-fixed points A (shock upper eye) and D (lever frame pivot): SM 5-45 left-side sketch, mirrored, placed at the
#     pivot, scaled by the owner-measured 113 mm cushion rod (sketch C-E). The CGI shows D within ~1 mm of this.
#   swingarm-fixed point E (rod <-> swingarm bolt): both photos, relative to each photo's own pivot pick. The sketch draws
#     E ~21 mm lower (swingarm hanging, i.e. drawn near full extension), so sketch E / C / B are NOT used as positions.
#   C, B: lever kinematics (circle D-C from the sketch lever x circle E-C = rod 113), lever triangle D-C-B from the sketch.
#   A: kept on the sketch's shock line but slid along it so that the 454 mm shock (owner, upper clevis hole) is exactly at
#     full extension when the wheel hangs SAG_STATIC below the modelled unladen position -> the shock fits between its
#     mounts at the unladen static sag by construction; the residual vs the raw sketch A is reported (check S3).
SK = 'pages/sm9609-p158_5-45_rear-susp-reassembly-info.png'
skF = (181.7, 442.3)
sk = {'A': (159.3, 286.7), 'B': (240.0, 498.3), 'C': (209.3, 522.3), 'D': (191.7, 488.3), 'E': (260.7, 498.3)}
ROD = FU['linkage.rod.owner']['value']
L_FREE = FU['shock.e2e.owner']['value']
sk_scale = ROD / math.hypot(sk['C'][0] - sk['E'][0], sk['C'][1] - sk['E'][1])  # mm/px; LH view: bike faces image-left


def _d(p, q):
    return math.hypot(p[0] - q[0], p[1] - q[1])


def sk_mm(lab):
    p = sk[lab]
    return (pv_mm[0] - (p[0] - skF[0]) * sk_scale, pv_mm[1] - (p[1] - skF[1]) * sk_scale)


def _rel(cal, px, lab):
    p, f = cal(*px[lab]), cal(*px['F'])
    return (p[0] - f[0], p[1] - f[1])


E_rel_cgi, E_rel_br = _rel(CGI_MM, PX_CGI, 'E'), _rel(BR_MM, PX_BR, 'E')
C_rel_cgi, C_rel_br = _rel(CGI_MM, PX_CGI, 'C'), _rel(BR_MM, PX_BR, 'C')
D_rel_cgi = _rel(CGI_MM, PX_CGI, 'D')
E_pt = (pv_mm[0] + W_CGI * E_rel_cgi[0] + W_BR * E_rel_br[0], pv_mm[1] + W_CGI * E_rel_cgi[1] + W_BR * E_rel_br[1])
C_photo = (pv_mm[0] + W_CGI * C_rel_cgi[0] + W_BR * C_rel_br[0], pv_mm[1] + W_CGI * C_rel_cgi[1] + W_BR * C_rel_br[1])
A_sk, B_sk, C_sk, D_pt, E_sk = (sk_mm(k) for k in 'ABCDE')
L_DC, L_DB, L_CB = _d(D_pt, C_sk), _d(D_pt, B_sk), _d(C_sk, B_sk)
SAG_STATIC = 20.0  # mm wheel, unladen bike-only sag (estimated +/-10; no DR650SE source)


def _circles(p0, r0, p1, r1, near):
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    dd = math.hypot(dx, dy)
    a_ = (r0 ** 2 - r1 ** 2 + dd ** 2) / (2 * dd)
    h2 = r0 ** 2 - a_ ** 2
    if h2 < 0:
        return None
    h = math.sqrt(h2)
    xm, ym = p0[0] + a_ * dx / dd, p0[1] + a_ * dy / dd
    s1, s2 = (xm + h * dy / dd, ym - h * dx / dd), (xm - h * dy / dd, ym + h * dx / dd)
    return min((s1, s2), key=lambda q: _d(q, near))


def lever(e_pt):
    """lever pose for a rod/swingarm bolt position -> (C, B) or None (linkage locked)."""
    c = _circles(D_pt, L_DC, e_pt, ROD, C_sk)
    if c is None:
        return None
    r = math.atan2(c[1] - D_pt[1], c[0] - D_pt[0]) - math.atan2(C_sk[1] - D_pt[1], C_sk[0] - D_pt[0])
    vx, vy = B_sk[0] - D_pt[0], B_sk[1] - D_pt[1]
    return c, (D_pt[0] + vx * math.cos(r) - vy * math.sin(r), D_pt[1] + vx * math.sin(r) + vy * math.cos(r))


def swing(p, ang):
    x, y = p[0] - pv_mm[0], p[1] - pv_mm[1]
    return (pv_mm[0] + x * math.cos(ang) - y * math.sin(ang), pv_mm[1] + x * math.sin(ang) + y * math.cos(ang))


def wheel_angle(rise):
    """swingarm rotation (rad, about the pivot) that lifts the rear axle by `rise` mm from the modelled position."""
    lo, hi = -0.8, 0.8
    for _ in range(80):
        m = (lo + hi) / 2
        lo, hi = (lo, m) if swing((0.0, rR * 1000), m)[1] - rR * 1000 < rise else (m, hi)
    return (lo + hi) / 2


C_top, B_top = lever(swing(E_pt, wheel_angle(-SAG_STATIC)))
u_ab = ((A_sk[0] - B_top[0]) / _d(A_sk, B_top), (A_sk[1] - B_top[1]) / _d(A_sk, B_top))
A_pt = (B_top[0] + u_ab[0] * L_FREE, B_top[1] + u_ab[1] * L_FREE)
C_pt, B_pt = lever(E_pt)
L_STATIC = _d(A_pt, B_pt)


def shock_len(rise):
    """shock eye-to-eye (upper hole) for a rear-axle rise (mm) from the modelled unladen position; None = locked."""
    r = lever(swing(E_pt, wheel_angle(rise)))
    return None if r is None else _d(A_pt, r[1])


def m3(p):
    return [round(p[0] / 1000, 4), round(p[1] / 1000, 4), 0.0]


LINK = {'A': A_pt, 'B': B_pt, 'C': C_pt, 'D': D_pt, 'E': E_pt}
SKN = (f'SM 5-45 (pdf 158) "Reassembling information" left-side sketch, mirrored, placed at the pivot, scaled '
       f'{sk_scale:.3f} mm/px by the owner-measured 113 mm cushion rod (sketch C-E). Sketch level (CGI F->D direction agrees '
       f'within 1 deg).')
put(A, 'chassis.shock.eye_upper', m3(A_pt), 'm', 'estimated',
    {'doc': 'SM', 'page': '5-45', 'ids': [f'img:{SK}@px{sk["A"]}', f'img:{SK}@px{sk["B"]}', 'fu:shock.e2e.owner', 'fu:linkage.rod.owner'],
     'note': SKN + f' Raw sketch A ({A_sk[0]:.1f}, {A_sk[1]:.1f}) slid {_d(A_pt, A_sk):.1f} mm along the shock line so the 454 mm '
             f'shock is at full extension at -{SAG_STATIC:.0f} mm wheel (static sag); hidden behind the side cover on both photos'},
    tol=0.030, note='shock upper eye (frame), bolt 10x48, 55 N.m. MODELING-SHEET estimate was (0.55,0.79) +/-0.04')
put(A, 'chassis.shock.eye_lower', m3(B_pt), 'm', 'estimated',
    {'doc': 'derived', 'ids': [f'img:{SK}@px{sk["B"]}', f'cgi:@px{PX_CGI["E"]}', f'img:{IMG}@px{PX_BR["E"]}', 'fu:linkage.rod.owner'],
     'note': 'lever kinematics: rod/swingarm bolt E from the photos, rod 113 (owner), lever triangle D-C-B from the sketch'},
    tol=0.020, note='shock lower clevis, UPPER (standard) hole, on the cushion lever; bolt 10x48, 55 N.m. Clevis per SM 5-56')
from_fu(A, 'chassis.shock.eye_to_eye', 'shock.e2e.owner', unit='m', scale=1e-3,
        note='stock KYB free (topped-out) length at the upper (standard) clevis hole, owner tape; Teknik stock data 456, '
             'TracTive/Ohlins 455 (check S2). Lower (lowering) hole 440. Static unladen length: chassis.shock.length_static')
put(A, 'chassis.shock.length_static', round(L_STATIC / 1000, 4), 'm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('chassis.shock.eye_upper', 'chassis.shock.eye_lower')}, tol=0.004,
    formula='|eye_upper - eye_lower| at the modelled unladen position', note=f'= free {L_FREE:.0f} minus the static '
    f'compression for {SAG_STATIC:.0f} +/-10 mm wheel sag (~{(L_FREE - L_STATIC) / SAG_STATIC:.2f} wheel/shock near top-out)')
put(A, 'chassis.rear_sag.static', SAG_STATIC / 1000, 'm', 'estimated',
    {'doc': 'none', 'note': 'unladen (bike-only) rear sag, wheel, from top-out: no DR650SE figure found; typical 15-30 mm for '
     'a 260 mm travel dual-sport. Sets the shock upper-eye position along its axis', 'ids': []}, tol=0.010)
from_fu(A, 'chassis.rear_sag.rider', 'sag.rider', unit='m', scale=1e-3,
        note='standard rider (race) sag, wheel, from top-out (Teknik stock block; Cogent manual "about 85 mm"); check S7')

# countershaft (front sprocket) from chain length
p = DIM['drivetrain.chain.pitch']['value']
n1, n2, links = DIM['drivetrain.front_sprocket.teeth']['value'], DIM['drivetrain.rear_sprocket.teeth']['value'], DIM['drivetrain.chain.links']['value']
D1, D2 = p / math.sin(math.pi / n1), p / math.sin(math.pi / n2)
L = links * p


def chain_len(Cc):
    a = math.asin((D2 - D1) / (2 * Cc))
    return 2 * Cc * math.cos(a) + (math.pi + 2 * a) * D2 / 2 + (math.pi - 2 * a) * D1 / 2


lo, hi = 400.0, 900.0
for _ in range(80):
    mid = (lo + hi) / 2
    lo, hi = (mid, hi) if chain_len(mid) < L else (lo, mid)
C_exact = (lo + hi) / 2
slack_mid = sum(DIM['drivetrain.chain.slack']['value']) / 2  # total up-down play, mm
sag = slack_mid / 2
dL = 8 * sag ** 2 / (3 * C_exact)  # extra length absorbed by the sagging lower run (parabola)
C_slack = C_exact - dL / 2
cs_y = 0.400
cs_x = math.sqrt((C_slack / 1000) ** 2 - (cs_y - rR) ** 2)
cs_z = -0.080
put(A, 'drive.countershaft_to_axle', round(C_slack / 1000, 4), 'm', 'derived',
    {'doc': 'derived', 'ids': ['dim:drivetrain.chain.links', 'dim:drivetrain.chain.pitch', 'dim:drivetrain.front_sprocket.teeth',
                               'dim:drivetrain.rear_sprocket.teeth', 'dim:drivetrain.chain.slack', 'dim:geometry.chain.centre_distance.derived']},
    tol=0.005, verified=True,
    formula=f'exact open-belt length 2C cos a + (pi+2a)D2/2 + (pi-2a)D1/2 = 110 x 15.875 -> C = {C_exact:.1f} mm (taut); '
            f'minus half the sag allowance 8s^2/(3C) at mid slack {slack_mid} mm -> {C_slack:.1f} mm',
    note='research value 642.7 used the approximate formula; plan D2 check +/-5 mm')
put(A, 'drive.countershaft', [round(cs_x, 4), cs_y, cs_z], 'm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('drive.countershaft_to_axle') + ['dim:geometry.swingarm.pivot_x.estimated'],
     'note': 'front-sprocket (Suzuki "drive shaft") centre. y estimated 0.400 (sheet E, typical ~0.04-0.05 below the pivot; '
             'with the 2026-12-16 pivot (0.541, 0.452) it sits ~0.10 ahead of / 0.05 below it); x from the derived centre '
             'distance; z = chain line (estimated). Not visible on the RH photos (chain on the left)'},
    tol=0.025, formula='x = sqrt(C^2 - (y - R_rear)^2)')
put(A, 'drive.chain_line_z', cs_z, 'm', 'estimated',
    {'doc': 'MODELING-SHEET', 'note': 'chain plane LH; no lateral source (VERIFICATION 7.2)', 'ids': []}, tol=0.015)

# engine position: crank and cylinder tilt
# 2026-12-17 (task dr-engine-exterior): fitted on the calibrated 2027 CGI side view by geom_engine.py
# (_geom_engine_exterior.json): fins / fin-block edges give 16.0 +/-1 deg; the fin-tip and split-line centres give the
# axis line; the head/cylinder joint minus the deck height (stroke/2 + rod 136 E + compression height 28.7) gives the
# crank. Supersedes the brochure construction (3 +/-5 deg, crank (0.837, 0.418) +/-0.03: 47 mm ahead, outside its tol).
GEO_ENG = json.load(open(os.path.join(HERE, '_geom_engine_exterior.json')))['params']
head_top_pt = [v / 1000 for v in DIM['geometry.cylinder_head_top.estimated']['value']]
tilt = GEO_ENG['geom.engine.tilt_deg']['value']
CH = FU['engine.piston.compression_height']['value']
h_crank_to_cover = round((41.0 + 136.0 + CH + 140.0) / 1000, 4)  # old construction, kept for the record (DECISIONS new-4)
crank = [round(v, 4) for v in GEO_ENG['geom.engine.crank_fit']['value'][:2]] + [0.0]
CGI_ENG = 'research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png'
put(A, 'engine.cyl_tilt_deg', tilt, 'deg', 'estimated',
    {'doc': 'derived', 'ids': ['cgi:@px(1210..1360,740..850)', 'geo:_geom_engine_exterior.json#geom.engine.tilt_deg'],
     'note': 'orientation scan of the fin field on the calibrated 2027 CGI (' + CGI_ENG + '): fins 16.0 deg down to the front '
             'and the fin-block / stud edges 16.0 deg from vertical in the same windows (geom_engine.py). Was 3 +/-5 from the '
             '2026 brochure fin rows (684 px wide image) until 2026-12-17. Not printed by Suzuki (E2 check)'},
    tol=GEO_ENG['geom.engine.tilt_deg']['tol'], formula='forward tilt of the cylinder axis from vertical (top toward +X)')
put(A, 'engine.crank_centre', crank, 'm', 'estimated',
    {'doc': 'derived', 'ids': ['geo:_geom_engine_exterior.json#geom.engine.crank_fit', 'dim:engine.stroke',
                               'fu:engine.piston.compression_height'] + ids_of('engine.cyl_tilt_deg'),
     'note': 'CGI fit (geom_engine.py): on the fitted cylinder axis, head/cylinder joint (fin split lines start) minus the deck '
             f'height stroke/2 + rod ~136 E + pin-to-crown {CH} (Woessner 8591). Cross-check: clutch-dome centre 113 mm from the '
             'crank = 28/61 primary at module ~2.5. Was (0.837, 0.418) +/-0.03 (brochure cam-cover top minus a stack along a 3 deg '
             'axis) until 2026-12-17'},
    tol=GEO_ENG['geom.engine.crank_fit']['tol'])
_ttol = round(math.radians(GEO_ENG['geom.engine.tilt_deg']['tol']), 4)
put(A, 'engine.cylinder_axis', [round(math.sin(math.radians(tilt)), 5), round(math.cos(math.radians(tilt)), 5), 0.0],
    'unit vector', 'estimated', {'doc': 'derived', 'ids': ids_of('engine.cyl_tilt_deg')}, tol=_ttol,
    formula='(sin tilt, cos tilt, 0)', note=f'tol in vector components (= {GEO_ENG["geom.engine.tilt_deg"]["tol"]} deg)')

# rider and light/exhaust points
fp = DIM['geometry.footpeg.estimated']['value']
put(A, 'rider.footpeg', [fp[0] / 1000, fp[1] / 1000, 0.170], 'm', 'estimated',
    dsrc('geometry.footpeg.estimated', note='x,y photo-scaled (peg seen end-on behind the brake pedal) +/-25 mm; '
         'z = right peg centre, sheet E +/-30 mm (mirror for left)'), tol=0.025, tolZ=0.030)
gr = DIM['geometry.handlebar_grip_end.estimated']['value']
put(A, 'rider.grip', [gr[0] / 1000, gr[1] / 1000, round(DIM['vehicle.overall_width']['value'] / 2000, 4)], 'm', 'estimated',
    {'doc': 'BR2026-photo', 'ids': ['dim:geometry.handlebar_grip_end.estimated', 'dim:vehicle.overall_width'],
     'note': 'right grip outer end incl. bar-end balancer: x,y photo +/-20 mm; z = overall width/2 (SM 865 mm) +/-5 mm'},
    tol=0.020, tolZ=0.005)
sl = DIM['geometry.seat_lowest_point.photo']['value']
put(A, 'rider.seat_low_point', [sl[0] / 1000, DIM['vehicle.seat_height']['value'] / 1000, 0.0], 'm', 'estimated',
    {'doc': 'SM+BR2026-photo', 'ids': ['dim:geometry.seat_lowest_point.photo', 'dim:vehicle.seat_height'],
     'note': 'y = SM seat height 885 (photo reads 905, bike topped out); x photo-scaled +/-20 mm'}, tol=0.020, tolY=0.001)
put(A, 'rider.seat_h_point', [round(sl[0] / 1000 - 0.015, 3), round(DIM['vehicle.seat_height']['value'] / 1000 + 0.065, 3), 0.0],
    'm', 'estimated', {'doc': 'derived', 'ids': ids_of('rider.seat_low_point'),
                       'note': 'rider hip point: seat low point + ~90 mm above the compressed cushion - ~25 mm cushion '
                               'compression, 15 mm aft. Generic anthropometry, no DR source.'}, tol=0.040)
hl = img_mm(492, 130)
put(A, 'lights.headlight', [round(hl[0] / 1000, 3), round(hl[1] / 1000, 3), 0.0], 'm', 'estimated',
    {'doc': 'BR2026-photo', 'ids': [f'img:{IMG}@px(492,130)'],
     'note': 'headlamp lens centre inside the housing front face (housing front edge px (497,107) = (1.264,1.090))'}, tol=0.025)
put(A, 'lights.tail', [v / 1000 for v in DIM['geometry.tail_lamp.estimated']['value']] + [0.0], 'm', 'estimated',
    dsrc('geometry.tail_lamp.estimated'), tol=0.015)
mu = DIM['geometry.muffler_axis.estimated']['value']
put(A, 'exhaust.outlet', [round(mu[0][0] / 1000 - 0.005, 3), round(mu[0][1] / 1000 - 0.003, 3), 0.150], 'm', 'estimated',
    dsrc('geometry.muffler_axis.estimated', note='muffler rear end on the axis (photo) extended 5 mm along the axis; '
         'z = +0.15 (RH, sheet E +/-30 mm)'), tol=0.020, tolZ=0.030)
put(A, 'bodywork.tank_cap_top', [v / 1000 for v in DIM['geometry.tank_cap_top.estimated']['value']] + [0.0], 'm',
    'estimated', dsrc('geometry.tank_cap_top.estimated'), tol=0.015)

for k, v, desc in [('layout.side.chain', 'L', 'drive chain + both sprockets'),
                   ('layout.side.disc_front', 'L', 'front disc + caliper ("CALIPER ASSY,FRONT LH" 59300-13E01)'),
                   ('layout.side.disc_rear', 'R', 'rear disc + caliper + rear master cylinder'),
                   ('layout.side.exhaust', 'R', 'header + muffler'),
                   ('layout.side.brake_pedal', 'R', 'rear brake pedal 43110-32E00'),
                   ('layout.side.shift_lever', 'L', 'gear-shift lever'),
                   ('layout.side.sidestand', 'L', 'prop stand 42310-32E20'),
                   ('layout.side.clutch_cover', 'R', 'clutch cover (round dome, photo px (337,281))'),
                   ('layout.side.generator_cover', 'L', 'magneto cover')]:
    put(A, k, v, 'side (L = -Z, R = +Z)', 'oem-manual',
        {'doc': 'PC-M1 + BR2026-photo', 'note': 'MODELING-SHEET "Sides of the bike": catalogue part names, SM figures, RH '
         'studio photo; matches ARCHITECTURE.md (chain on -Z). Errata E1/E2 concern the XR650R only.', 'ids': []},
        verified=True, note=desc)

put(A, 'chassis.travel.front', DIM['suspension.front.stroke']['value'] / 1000, 'm', 'oem-manual',
    dsrc('suspension.front.stroke'), verified=True, note='C9: Teknik shop data 240 mm, SM 260 used; low seat 220')
put(A, 'chassis.travel.rear', DIM['suspension.rear.wheel_travel']['value'] / 1000, 'm', 'oem-manual',
    dsrc('suspension.rear.wheel_travel'), verified=True, note='low seat 220')

# ==============================================================================================
# front_wheel.json / rear_wheel.json (mm)
# ==============================================================================================
A = 'front_wheel'
meta(A, ['FIG.530A'], 'Front wheel: hub, rim, spokes, tyre, axle (pilot assembly)', 'mm unless stated')
put(A, 'wheel.front.rim.size', '21 x 1.85 (J21 x 1.85, aluminium)', 'in', 'oem-manual', ssrc('wheels', 'Front rim size'),
    verified=True, partNo='55311-44B00')
from_dim(A, 'wheel.front.rim.bead_seat_dia', 'wheels.front.rim_bead_dia', formula='ETRTO 21 in bead seat = 533.4 mm')
from_dim(A, 'wheel.front.rim.width', 'wheels.front.rim_width', formula='1.85 in x 25.4')
from_dim(A, 'wheel.front.tyre.od', 'tyres.front.overall_diameter', partNo='55110-32E00 TIRE,FRONT (90/90-21 54S)')
from_dim(A, 'wheel.front.tyre.od_iso', 'tyres.front.overall_diameter_iso')
from_dim(A, 'wheel.front.tyre.tread_width', 'tyres.front.tread_width')
from_dim(A, 'wheel.front.tyre.section_width', 'tyres.front.section_width_nominal')
put(A, 'wheel.front.tyre.size', DIM['tyres.front.size']['value_text'], 'text', 'oem-manual', dsrc('tyres.front.size'), verified=True,
    note='OE Bridgestone Trail Wing TW41')
from_fu(A, 'wheel.front.spokes', 'wheel.front.spokes', partNo='55320-31D00 SPOKE SET (Cross-Center 50-0213)',
        note='36 = 18 outer + 18 inner; was estimated 36 +/-4 (plan W5 flag) until the 2026-12-16 follow-up')
put(A, 'wheel.front.spoke.d', 3.6, 'mm', 'aftermarket-spec', fsrc('wheel.front.spokes'), verified=True,
    note='spoke wire 3.6 mm (9G) per Cross-Center 50-0213; OEM gauge not printed')
put(A, 'wheel.front.spoke.length', {'outer': 225.0, 'inner': 227.0}, 'mm', 'aftermarket-spec', fsrc('wheel.front.spokes'),
    verified=True, note='18 of each; outer / inner spokes on both sides (Cross-Center wording)')
put(A, 'wheel.front.spoke.nipple', [7.0, 20.0], 'mm (head d x L)', 'aftermarket-spec', fsrc('wheel.front.spokes'), verified=True)
put(A, 'wheel.front.hub_to_rim_offset', 0.0, 'mm', 'estimated',
    {'doc': 'none', 'note': 'defined here as rim centre-plane minus wheel (bearing-span) centre-plane, +Z right. Rim assumed '
     'on the bike centre-plane; no Suzuki figure', 'ids': []}, tol=5.0)
for k, d_ in [('id', 'bearing_id'), ('od', 'bearing_od'), ('width', 'bearing_width')]:
    from_dim(A, f'wheel.front.hub.bearing.{k}', f'cat.530A.3.bearing_front_hub.{d_}', partNo='08123-6003B (6003) x2')
for k, d_ in [('id', 'id'), ('od', 'od'), ('width', 'thickness_or_length')]:
    from_dim(A, f'wheel.front.hub.seal_lh.{k}', f'cat.530A.4.oil_seal.{d_}', partNo='09284-23001')
put(A, 'wheel.front.axle.dia', 17.0, 'mm', 'derived', {'doc': 'derived', 'ids': ['dim:cat.530A.3.bearing_front_hub.bearing_id']},
    verified=True, formula='= 6003 bearing bore', partNo='54711-05D01 AXLE,FRONT (hollow, BR2026)')
put(A, 'wheel.front.axle.torque', 65, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Front axle'), verified=True)
put(A, 'wheel.front.axle_holder_nut.torque', 10, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Front axle holder nut'),
    verified=True, note='4 nuts 51168-32E40 per side clamp')
put(A, 'wheel.spoke_nipple.torque', 4.5, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Spoke nipple'), verified=True)
from_dim(A, 'wheel.front.rim.runout_limit', 'wheels.rim_runout_limit')
from_dim(A, 'wheel.front.balancer_mass.alt1', 'cat.530A.15-1.balancer_wheel.mass', note='qty AR - not modelled')

A = 'rear_wheel'
meta(A, ['FIG.550A'], 'Rear wheel: hub, cush drum, rim, spokes, tyre, axle', 'mm unless stated')
put(A, 'wheel.rear.rim.size', '17 x MT2.50 (J17M/C x MT2.50)', 'in', 'oem-manual', ssrc('wheels', 'Rear rim size'),
    verified=True, partNo='65311-32E01')
from_dim(A, 'wheel.rear.rim.bead_seat_dia', 'wheels.rear.rim_bead_dia', formula='ETRTO 17 in bead seat = 431.8 mm')
from_dim(A, 'wheel.rear.rim.width', 'wheels.rear.rim_width', formula='2.50 in x 25.4')
from_dim(A, 'wheel.rear.tyre.od', 'tyres.rear.overall_diameter', partNo='65110-32E00 TIRE,REAR (120/90-17 64S)')
from_dim(A, 'wheel.rear.tyre.od_iso', 'tyres.rear.overall_diameter_iso')
from_dim(A, 'wheel.rear.tyre.tread_width', 'tyres.rear.tread_width')
from_dim(A, 'wheel.rear.tyre.section_width', 'tyres.rear.section_width_nominal')
put(A, 'wheel.rear.tyre.size', DIM['tyres.rear.size']['value_text'], 'text', 'oem-manual', dsrc('tyres.rear.size'), verified=True,
    note='OE Bridgestone Trail Wing TW42')
from_fu(A, 'wheel.rear.spokes', 'wheel.rear.spokes', partNo='65320-32E00 SPOKE SET (Cross-Center 50-0235)',
        note='36 = 18 left + 18 right; was estimated 36 +/-4 until the 2026-12-16 follow-up')
put(A, 'wheel.rear.spoke.d', 4.0, 'mm', 'aftermarket-spec', fsrc('wheel.rear.spokes'), verified=True,
    note='spoke wire 4.0 mm (8G) per Cross-Center 50-0235')
put(A, 'wheel.rear.spoke.length', {'left': 161.0, 'right': 171.0}, 'mm', 'aftermarket-spec', fsrc('wheel.rear.spokes'),
    verified=True, note='18 per side; unequal lengths = dished hub (sprocket/cush drum left, disc right)')
put(A, 'wheel.rear.spoke.nipple', [7.6, 20.0], 'mm (head d x L)', 'aftermarket-spec', fsrc('wheel.rear.spokes'), verified=True)
put(A, 'wheel.rear.hub_to_rim_offset', 0.0, 'mm', 'estimated',
    {'doc': 'none', 'note': 'rim centre-plane minus bearing-span centre-plane, +Z right; rim assumed on bike centre-plane', 'ids': []},
    tol=8.0)
for k, d_ in [('id', 'bearing_id'), ('od', 'bearing_od'), ('width', 'bearing_width')]:
    from_dim(A, f'wheel.rear.hub.bearing.{k}', f'cat.550A.3.bearing_rear_wheel_hub.{d_}', partNo='08123-6204B (6204) x2')
    from_dim(A, f'wheel.rear.drum.bearing.{k}', f'cat.550A.20.bearing_rear_wheel.{d_}', partNo='08123-6205B (6205) x1')
for k, d_ in [('id', 'id'), ('od', 'od'), ('width', 'thickness_or_length')]:
    from_dim(A, f'wheel.rear.hub.seal_rh.{k}', f'cat.550A.4.oil_seal.{d_}')
    from_dim(A, f'wheel.rear.drum.seal.{k}', f'cat.550A.21.oil_seal.{d_}')
    from_dim(A, f'wheel.rear.axle_washer.{k}', f'cat.550A.10.washer.{d_}')
put(A, 'wheel.rear.axle.dia', 20.0, 'mm', 'derived', {'doc': 'derived', 'ids': ['dim:cat.550A.3.bearing_rear_wheel_hub.bearing_id']},
    verified=True, formula='= 6204 bearing bore', partNo='64710-32E00 AXLE,REAR (hollow)',
    note='axle nut 08319-2118A and washer ID 19 suggest an M18 thread end (unverified)')
put(A, 'wheel.rear.cush_rubbers', 6, 'count', 'oem-manual', ssrc('wheels', 'cush rubbers'), verified=True, partNo='64651-32E00')
put(A, 'wheel.rear.axle.torque', 100, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Rear axle nut (Canada'),
    verified=True, appliesTo='E-03/E-28 (USA, Canada); others 110 N.m')

# ==============================================================================================
# brakes.json
# ==============================================================================================
A = 'brakes'
meta(A, ['FIG.530A', 'FIG.535A', 'FIG.537A', 'FIG.550A', 'FIG.555A', 'FIG.558A'], 'Discs, calipers, master cylinders', 'mm unless stated')
from_dim(A, 'brake.front.disc.od', 'brakes.front.disc_od.brochure2026', partNo='59220-32E00',
         note='also Stopp DBFSDR696 290 mm (aftermarket, verified); floating stainless')
from_dim(A, 'brake.front.disc.id', 'brakes.front.disc_id')
put(A, 'brake.front.disc.thk', 4.0, 'mm', 'oem-manual', ssrc('brakes', 'Front brake disc thickness'), verified=True,
    min=3.8, max=4.2, limit=3.5)
from_dim(A, 'brake.front.disc.bolts', 'brakes.front.disc_bolts', note='BOLT (8X20) 09106-08155 x6')
from_dim(A, 'brake.front.disc.bolt_pcd', 'brakes.front.disc_bolt_circle')
from_dim(A, 'brake.front.disc.bolt_hole', 'brakes.front.disc_bolt_hole')
from_dim(A, 'brake.rear.disc.od', 'brakes.rear.disc_od.brochure2026', partNo='69211-32E01')
put(A, 'brake.rear.disc.id', 118, 'mm', 'aftermarket-spec', fsrc('brake.rear.disc.id'), verified=True,
    note='C8b resolved 2026-12-16: saved Stopp DBRSDR696 page; the earlier MTX snippet (research key brakes.rear.disc_id, '
         'verified:false, not used as an input) agrees')
put(A, 'brake.rear.disc.thk', 4.5, 'mm', 'oem-manual', ssrc('brakes', 'Rear brake disc thickness'), verified=True,
    min=4.3, max=4.7, limit=4.0, note='an eBay replacement lists 5 mm; SM value used')
from_dim(A, 'brake.rear.disc.bolts', 'brakes.rear.disc_bolts', note='BOLT (8X20) 09106-08155 x4')
from_fu(A, 'brake.rear.disc.bolt_pcd', 'brake.rear.disc.pcd',
        note='was estimated 141 +/-5 from geometric bounds (139..145: holes clear the 118 ID and stay inside the 158 mm pad band); '
             'the sourced 142 lies inside them')
put(A, 'brake.rear.disc.bolt_hole', 8.5, 'mm', 'estimated', fsrc('brake.rear.disc.bolt_hole'), tol=1.5,
    note='M8x20 bolts (09106-08155); Stopp "Bolt Diameter 8mm" ambiguous (hole or bolt) -> 8.5 clearance hole assumed')
put(A, 'brake.front.caliper.pistons', 2, 'count', 'oem-manual',
    {'doc': 'PC-K6', 'page': 'H-6', 'note': 'fiche fiche/H-6_front-caliper_K6.png piston set shows 2 pistons; sliding caliper', 'ids': []},
    verified=True, partNo='59300-13E01-999 CALIPER ASSY,FRONT LH')
put(A, 'brake.front.caliper.bore', 27.025, 'mm', 'oem-manual', ssrc('brakes', 'Front caliper cylinder bore'), verified=True,
    min=27.0, max=27.05)
put(A, 'brake.front.caliper.piston_od', 26.925, 'mm', 'oem-manual', ssrc('brakes', 'Front caliper piston diameter'),
    verified=True, min=26.9, max=26.95)
put(A, 'brake.rear.caliper.pistons', 1, 'count', 'oem-manual',
    {'doc': 'PC-K6', 'page': 'H-11', 'note': 'fiche/H-11_rear-caliper_K6.png: one piston, two seals. C8: BR2025/2026 '
     '"two-piston rear caliper" is wrong', 'ids': []}, verified=True, partNo='69100-32E00-999')
put(A, 'brake.rear.caliper.bore', 30.255, 'mm', 'oem-manual', ssrc('brakes', 'Rear caliper cylinder bore'), verified=True,
    min=30.23, max=30.28)
put(A, 'brake.rear.caliper.piston_od', 30.17, 'mm', 'oem-manual', ssrc('brakes', 'Rear caliper piston diameter'),
    verified=True, min=30.16, max=30.18)
for side, pad in [('front', 'FA185'), ('rear', 'FA152')]:
    for k in ('width', 'height', 'thickness'):
        from_dim(A, f'brake.{side}.pad.{k}', f'brakes.{side}.pad.{k}', note=f'EBC {pad}')
from_dim(A, 'brake.front.master_cyl.bore', 'brakes.front.master_cylinder_bore')
from_dim(A, 'brake.rear.master_cyl.bore', 'brakes.rear.master_cylinder_bore')
from_dim(A, 'brake.master_cyl.piston_od', 'brakes.front.master_piston_od', note='front and rear')
put(A, 'brake.front.caliper.mount_bolt', [8, 40], 'mm (d x L)', 'oem-manual', dsrc('cat.535A.15.bolt.thread_dia', 'cat.535A.15.bolt.length'),
    verified=True, note='M1 2021 catalogue 8x40; K6 2005 catalogue reads 8x41 (service-data) - use 8x40 for M1', conflict='K6: 8x41')
put(A, 'brake.disc_bolt.torque', 23, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Brake disc mounting bolt'), verified=True)
put(A, 'brake.front.caliper.mount_torque', 26, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Front brake caliper mounting'), verified=True)
from_dim(A, 'brake.disc.runout_limit', 'brakes.disc_runout_limit')
from_dim(A, 'brake.rear.pedal_height', 'brakes.rear.pedal_height', note='pedal top 5 mm below footrest top face')

# ==============================================================================================
# fork.json / triple_clamp.json
# ==============================================================================================
A = 'fork'
meta(A, ['FIG.521A'], 'Front fork (KYB conventional, rubber gaiters)', 'mm unless stated')
from_dim(A, 'fork.tube.od', 'suspension.front.fork_tube_od', partNo='51110-32E00 TUBE,INNER x2',
         note='also from fork seal 43x55x10.5 (AFT-WRP)')
put(A, 'fork.slider.bore', 55.0, 'mm', 'derived', {'doc': 'AFT-WRP', 'note': 'fork oil seal 43x55x10.5 OD = slider seal bore',
    'ids': [f'sd:front_suspension/{sd_find("front_suspension", "inner tube diameter")}']}, verified=True)
put(A, 'fork.slider.od', 60.0, 'mm', 'estimated', {'doc': 'derived', 'note': 'seal bore 55 + ~2.5 mm wall; photo slider '
    'reads 50-60 mm wide', 'ids': ids_of('fork.slider.bore')}, tol=4.0, partNo='51130-32E00 RH / 51140-32E00 LH')
from_dim(A, 'fork.stroke', 'suspension.front.stroke', note='C9: Teknik 240 mm; SM 260 used. Low seat 220')
put(A, 'fork.oil_level', 164, 'mm', 'oem-manual', ssrc('front_suspension', 'Fork oil level'), verified=True,
    note='spring removed, fork compressed; C9 Teknik 130 mm; low seat 150')
put(A, 'fork.oil_capacity', 565, 'ml', 'oem-manual', ssrc('front_suspension', 'Fork oil capacity'), verified=True)
put(A, 'fork.spring.free_length_limit', 548, 'mm', 'oem-manual', ssrc('front_suspension', 'spring free length'),
    verified=True, note='service limit; new length not printed')
put(A, 'fork.leg_length', round(val('chassis', 'chassis.fork_leg_length') * 1000, 1), 'mm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('chassis.fork_leg_length')}, tol=35.0, note='= chassis.fork_leg_length')
put(A, 'fork.axle_lead', 42.0, 'mm', 'estimated', {'doc': 'derived', 'ids': ids_of('chassis.axle_lead')}, tol=15.0,
    note='= chassis.axle_lead (axle holder 51132-32E00 clamps the axle ahead of the tube axis)')
from_fu(A, 'fork.spacing', 'fork.spacing.owner', note='= chassis.fork_spacing (owner tape 185.7; was assumed 200 +/-20)')
from_dim(A, 'fork.cylinder_bolt', 'cat.521A.19.bolt_fork_cylinder.length', note='BOLT,FORK CYLINDER (10X25)')
put(A, 'fork.damper_rod_bolt.torque', 30, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'damper rod bolt'), verified=True)
put(A, 'fork.cap_bolt.torque', 23, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Front fork cap bolt'), verified=True)
put(A, 'fork.gaiters', True, 'bool', 'oem-manual', ssrc('front_suspension', 'Type'), verified=True,
    note='BOOT,FRONT FORK 51571-32E01 x2')

A = 'triple_clamp'
meta(A, ['FIG.524A', 'FIG.462A'], 'Steering stem, triple clamps, handlebar holders', 'mm unless stated')
put(A, 'chassis.clamp_offset.mm', round(clamp_off * 1000, 1), 'mm', 'estimated', {'doc': 'derived', 'ids': ids_of('chassis.clamp_offset')},
    tol=15.0, note='= chassis.clamp_offset; the split total offset 69.1 = clamp + lead is the largest front-end uncertainty')
put(A, 'stem.length_clamp_to_clamp', 170.0, 'mm', 'estimated', {'doc': 'MODELING-SHEET', 'note': 'top of upper clamp to '
    'bottom of lower clamp along the axis (E)', 'ids': []}, tol=30.0)
from_dim(A, 'stem.head_washer.id', 'cat.524A.9.washer_stem_head.id', note='stem top thread ~24 mm (derived)')
from_dim(A, 'stem.head_washer.od', 'cat.524A.9.washer_stem_head.od')
from_dim(A, 'stem.head_washer.thk', 'cat.524A.9.washer_stem_head.thickness_or_length')
put(A, 'stem.bearing.bore', 30, 'mm', 'derived',
    {'doc': 'PC-M1', 'note': 'BEARING 09265-30035 x2: Suzuki 0926x-NN### part numbers carry the bore in NN (cf. 09263-20071 = '
     '20x27x23.5, 09263-22017 = 22x29x30). Pattern inference, OD/width unknown', 'ids': []}, verified=False,
    partNo='09265-30035 x2')
put(A, 'stem.head_nut.torque', 90, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Steering stem head nut'), verified=True)
put(A, 'clamp.upper_bolt.torque', 29, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'upper clamp bolt'), verified=True)
put(A, 'clamp.lower_bolt.torque', 26, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'lower clamp bolt'), verified=True)
put(A, 'handlebar.holder.torque', 23, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Handlebar clamp bolt'), verified=True,
    note='holders 56211-29320-291 / 56221-14330-291 rubber-mounted (dampers 56241-14A00)')
put(A, 'handlebar.dia', 22.2, 'mm', 'estimated', {'doc': 'none', 'note': '7/8 in steel bar assumed (sheet E); 56110-32E00-291', 'ids': []},
    tol=0.5, partNo='56110-32E00-291')

# ==============================================================================================
# swingarm.json / shock_linkage.json
# ==============================================================================================
A = 'swingarm'
meta(A, ['FIG.541A'], 'Aluminium swingarm 61000-32E30', 'mm unless stated')
put(A, 'swingarm.length', round(sa_len_mm, 1), 'mm', 'estimated', {'doc': 'derived', 'ids': ids_of('chassis.swingarm.length')},
    tol=8.0, note='= chassis.swingarm.length (pivot -> axle at the SM-wheelbase adjuster position); owner 553 +/-10, '
    'research photo key 542 +/-15')
from_fu(A, 'swingarm.length.owner', 'swingarm.length.owner', note='cross-check only (chassis.json S1)')
from_dim(A, 'swingarm.beam_height', 'geometry.swingarm.beam_height.estimated', tol=8.0)
for ref, nm in [('6', 'pivot_bearing_outer'), ('7', 'pivot_bearing_inner')]:
    for k, d_ in [('id', 'id'), ('od', 'od'), ('width', 'thickness_or_length')]:
        from_dim(A, f'swingarm.{nm}.{k}', f'cat.541A.{ref}.bearing.{d_}', note='needle bearing x2 (naming outer/inner is a guess)')
for k, d_ in [('id', 'id'), ('od', 'od'), ('width', 'thickness_or_length')]:
    from_dim(A, f'swingarm.pivot_seal.{k}', f'cat.541A.8.oil_seal.{d_}')
put(A, 'swingarm.pivot_shaft.dia', 16, 'mm', 'derived',
    {'doc': 'PC-M1', 'note': 'pivot shaft 64711-08D00 ("AXLE,REAR" in FIG.541A) with NUT 09159-16007 and WASHER 08322-0116A: '
     'both part numbers encode 16 mm; inner needle races ride on 20/22 mm spacers', 'ids': []}, verified=False)
put(A, 'swingarm.pivot_nut.torque', 77, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Swingarm pivot nut'), verified=True)
from_dim(A, 'swingarm.pivot_shaft.runout_limit', 'suspension.rear.swingarm_pivot_runout_limit')
from_fu(A, 'swingarm.pivot_spacer.length', 'swingarm.pivot_spacer.owner')
put(A, 'swingarm.pivot_width_outer', 205.0, 'mm', 'estimated',
    {'doc': 'none', 'note': 'outer width over the swingarm pivot bosses incl. dust seals/caps; no source. Must hold 2 x 23.5 + '
     '2 x 30 mm needle bearings plus seals and fit inside the frame pivot plates (frame lower outer width ~215-220 mm from the '
     '235 mm engine through-bolts). NOT the 150 mm inner spacer (owner) - that sets the pivot-housing length ~148 mm', 'ids': []},
    tol=15.0)
put(A, 'swingarm.axle_slot_travel', 30.0, 'mm', 'estimated', {'doc': 'none', 'note': 'chain-adjuster slot length not '
    'documented; typical; axle modelled at mid adjustment', 'ids': []}, tol=10.0)

A = 'shock_linkage'
meta(A, ['FIG.543A'], 'Rear cushion lever, rods, KYB shock 62100-32E21-019', 'mm unless stated')
from_fu(A, 'shock.eye_to_eye', 'shock.e2e.owner', note='free length (topped out), upper (standard) clevis hole; replaces Teknik '
        'stock-data 456 (kept as shock.eye_to_eye.teknik, residual 2 mm)')
from_dim(A, 'shock.eye_to_eye.teknik', 'suspension.rear.shock.eye_to_eye.stock',
         source=dict(dsrc('suspension.rear.shock.eye_to_eye.stock'), raw=TEKNIK_STOCK[1]),
         note='stock KYB, shop data (same block on the 1996/1997/2010/2019 pages); clevis hole not stated')
from_fu(A, 'shock.eye_to_eye.low_hole', 'shock.e2e.owner.low_hole', appliesTo='option seat_height=low (lower clevis hole)')
put(A, 'shock.clevis.hole_spacing', round(FU['shock.e2e.owner']['value'] - FU['shock.e2e.owner.low_hole']['value'], 1), 'mm',
    'derived', {'doc': 'derived', 'ids': ['fu:shock.e2e.owner', 'fu:shock.e2e.owner.low_hole']}, verified=False, tol=1.4,
    formula='454 - 440 (two owner tapes, +/-1 each)', note='centre distance of the two lower-clevis holes along the shock axis')
put(A, 'shock.lower_mount.type', 'clevis (two holes: upper = standard, lower = lowering; plug 09248-10006 + plate 62184-32E00 '
    'in the low-seat kit)', 'text', 'oem-manual',
    {'doc': 'SM', 'page': '5-56', 'note': 'SM 5-56 lowering illustration (pages/sm9609-p169_5-56_rear-shock-lowering.png) draws the '
     'lower mounting part of the shock as a clevis; SM 5-47 kit list. Resolves the FOLLOWUP.md open point "clevis or eye"',
     'ids': ['img:pages/sm9609-p169_5-56_rear-shock-lowering.png', 'img:pages/sm9609-p160_5-47_lowering-seat-height.png']},
    verified=True)
from_fu(A, 'shock.lower_clevis.width', 'shock.lower_clevis_width')
from_fu(A, 'shock.upper_eye.id', 'shock.upper_eye_id')
from_fu(A, 'shock.overall_length', 'shock.overall_length.owner')
put(A, 'shock.eye_to_eye_static', round(L_STATIC, 1), 'mm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('chassis.shock.length_static')}, tol=4.0,
    note=f'= chassis.shock.length_static: free {L_FREE:.0f} minus the static compression at {SAG_STATIC:.0f} +/-10 mm '
         f'unladen wheel sag (linkage kinematics); was 448 +/-8 (456 - 8)')
from_dim(A, 'shock.stroke', 'suspension.rear.shock.stroke.stock',
         source=dict(dsrc('suspension.rear.shock.stroke.stock'), raw=TEKNIK_STOCK[1]),
         note='stock KYB full stroke (Teknik); replacements 126 (TracTive) / 128 (Ohlins) metal-to-metal')
from_fu(A, 'shock.stroke_to_bumper', 'shock.stroke_to_bumper.owner')
from_dim(A, 'shock.shaft_od', 'suspension.rear.shock.shaft_od.stock')
from_fu(A, 'shock.shaft.blank_length', 'shock.shaft_blank')
from_dim(A, 'shock.body_id', 'suspension.rear.shock.body_id.stock')
from_fu(A, 'shock.n2_pressure', 'shock.n2_pressure')
put(A, 'shock.body_od', 50.0, 'mm', 'estimated', {'doc': 'derived', 'note': 'body ID 40 + ~5 mm wall (aluminium, piggyback '
    'reservoir); SM 5-45 sketch body width ~28 px x 2.0 mm/px = 56 mm incl. collar', 'ids': ['dim:suspension.rear.shock.body_id.stock']}, tol=6.0)
from_dim(A, 'shock.spring.set_length', 'suspension.rear.spring_preset_length', min=238.5, max=253.5,
         note='range: stiffest 238.5 .. softest 253.5 (SM 5-46)')
put(A, 'shock.spring.id', 59, 'mm', 'aftermarket-spec',
    dict(dsrc('suspension.rear.shock.spring_id'), url=XPERIENCE[0], raw=XPERIENCE[1]), verified=True,
    note='TracTive X-PERIENCE replacement spring ID (live page re-cited 2026-12-16; the X-CITE URL is dead); stock assumed equal')
put(A, 'shock.mount_bolt', [10, 48], 'mm (d x L)', 'oem-manual', dsrc('suspension.rear.shock.mount_bolt'), verified=True,
    note='upper and lower, 55 N.m')
WT = DIM['suspension.rear.wheel_travel']['value']
LEV0 = (L_FREE - shock_len(-SAG_STATIC + 10.0)) / 10.0
comp_260 = L_FREE - shock_len(WT - SAG_STATIC)
put(A, 'linkage.leverage_mean', round(WT / comp_260, 3), 'ratio', 'estimated',
    {'doc': 'derived', 'ids': ['dim:suspension.rear.wheel_travel'] + ids_of('chassis.shock.eye_upper', 'chassis.shock.eye_lower')},
    tol=0.25, formula=f'rear wheel travel {WT} / shock compression over that travel from top-out ({comp_260:.1f} mm, linkage '
                      'kinematics of the hard points)',
    note=f'top-out rate {LEV0:.2f}; the earlier 260 / 123 = 2.11 assumed the full 123 mm stroke is used - the owner reports '
         f'only 70 mm of shaft before the bump rubber, so 260 mm of wheel travel ends on the bumper (check S8)')
for lab, key, desc, bolt, tol_ in [
        ('D', 'linkage.lever_frame_pivot', 'cushion lever pivot on the frame (bolt 12x65, nut 80 N.m)', '12x65', 0.010),
        ('C', 'linkage.lever_rod_pivot', 'cushion lever <-> rods (bolt 14x109, nut 100 N.m)', '14x109', 0.012),
        ('E', 'linkage.rod_swingarm_pivot', 'rods <-> swingarm bracket (bolt 14x112, nut 100 N.m)', '14x112', 0.008),
        ('B', 'linkage.shock_lower', 'shock lower clevis (upper hole) on the lever (bolt 10x48, 55 N.m)', '10x48', 0.020)]:
    how = {'D': f'SM 5-45 sketch relative to the pivot ({SKN}); CGI boss px {PX_CGI["D"]} lies {_d(D_pt, (pv_mm[0] + D_rel_cgi[0], pv_mm[1] + D_rel_cgi[1])):.1f} mm away',
           'C': f'solved: circle |D-C| {L_DC:.1f} (sketch lever) x circle |E-C| = rod {ROD:.0f} (owner); photo bolt {_d(C_pt, C_photo):.1f} mm away',
           'E': f'photos: CGI px {PX_CGI["E"]} and brochure px {PX_BR["E"]}, relative to each image\'s own pivot pick, weighted '
                f'{W_CGI}/{W_BR}; the two agree within {_d(E_rel_cgi, E_rel_br):.1f} mm. Sketch E is {_d(E_pt, E_sk):.1f} mm lower/aft '
                f'(sketch drawn near full extension)',
           'B': f'lever triangle D-C-B from the sketch rotated to the solved C'}[lab]
    ids = {'D': [f'img:{SK}@px{sk["D"]}', f'cgi:@px{PX_CGI["D"]}'],
           'C': [f'img:{SK}@px{sk["C"]}', 'fu:linkage.rod.owner', f'cgi:@px{PX_CGI["C"]}', f'img:{IMG}@px{PX_BR["C"]}'],
           'E': [f'cgi:@px{PX_CGI["E"]}', f'img:{IMG}@px{PX_BR["E"]}'],
           'B': [f'img:{SK}@px{sk["B"]}', f'img:{SK}@px{sk["C"]}', f'img:{SK}@px{sk["D"]}']}[lab]
    put(A, key, m3(LINK[lab]), 'm', 'estimated',
        {'doc': 'SM 5-45 + CGI-2027 + BR2026-photo', 'page': '5-45', 'note': how + '. Topology from torque table (front 80, centre '
         '100, rod 100) and bolt list PC-K6 H-9.', 'ids': ids + [f'sd:rear_suspension/{sd_find("rear_suspension", "Cushion lever / rod bolts")}']},
        tol=tol_, note=desc)
for lab_a, lab_b, key in [('D', 'C', 'linkage.lever.frame_to_rod'), ('D', 'B', 'linkage.lever.frame_to_shock'),
                          ('C', 'B', 'linkage.lever.rod_to_shock')]:
    put(A, key, round(_d(LINK[lab_a], LINK[lab_b]), 1), 'mm', 'estimated',
        {'doc': 'SM', 'page': '5-45', 'note': f'distance {lab_a}-{lab_b} on the sketch scaled by the 113 mm rod', 'ids': [f'img:{SK}']},
        tol=12.0)
from_fu(A, 'linkage.rod.length', 'linkage.rod.owner', partNo='62510-32E00 ROD,CUSHION LEVER x2',
        note='was 114.2 +/-12 from the 456-scaled sketch; the photos read 113 (CGI) / 115 (brochure)')
from_fu(A, 'linkage.rod.holes', 'linkage.rod.holes.owner', unit='mm (swingarm hole, lever hole, plate t)')
for ref, nm in [('2', 'rear'), ('3', 'centre'), ('4', 'front')]:
    for k, d_ in [('id', 'id'), ('od', 'od'), ('width', 'thickness_or_length')]:
        from_dim(A, f'linkage.bearing_{nm}.{k}', f'cat.543A.{ref}.bearing.{d_}', note='per sd rear_suspension: front 20x27x30, centre 21x27x20 (x2), rear 17x24x20')
put(A, 'linkage.spacers', 'front 12x20x34, centre 15x21x74, rear 10x17x30, rod 14x20x74', 'mm (ID x OD x L)', 'oem-manual',
    ssrc('rear_suspension', 'Cushion lever spacers'), verified=True)
put(A, 'linkage.torque.front_nut', 80, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'cushion lever nut (front)'), verified=True)
put(A, 'linkage.torque.centre_nut', 100, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'cushion lever nut (center)'), verified=True)
put(A, 'linkage.torque.rod_nut', 100, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'cushion rod nut'), verified=True)
put(A, 'shock.mount_torque', 55, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Rear shock absorber bolt'), verified=True)

# ==============================================================================================
# frame.json
# ==============================================================================================
A = 'frame'
meta(A, ['FIG.401A', 'FIG.407A', 'FIG.415A'], 'Steel semi-double cradle frame 41100-32E50-YPT, mounts, footrests, stand',
     'm for points, mm otherwise')
put(A, 'frame.head_tube.top', ht_top, 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('chassis.head_tube.top')}, tol=0.030)
put(A, 'frame.head_tube.bottom', ht_bot, 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('chassis.head_tube.bottom')}, tol=0.030)
put(A, 'frame.swingarm_pivot', pivot, 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('chassis.swingarm.pivot')}, tol=0.008)
put(A, 'frame.shock_upper_mount', val('chassis', 'chassis.shock.eye_upper'), 'm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('chassis.shock.eye_upper')}, tol=0.030)
put(A, 'frame.lever_pivot', val('shock_linkage', 'linkage.lever_frame_pivot'), 'm', 'estimated',
    {'doc': 'derived', 'ids': ids_of('linkage.lever_frame_pivot')}, tol=0.010)
lw = DIM['cat.108A.19.bolt.length']['value']
put(A, 'frame.lower_mount.outer_width', 0.218, 'm', 'estimated',
    {'doc': 'derived', 'ids': ['dim:cat.108A.19.bolt.length', f'sd:engine_mounting/{sd_find("engine_mounting", "bolt (3)")}'],
     'note': f'235 mm through-bolts (x2, inserted from the left): grip length = 235 - flange-nut height (~10) - protrusion '
             '(~2-4 p) ~= 215-220 mm (plan FR1)'}, tol=0.005)
for i, (nm, xy, bolt) in enumerate([
        ('frame.engine_mount.head', (0.800, 0.735), 'bolt (1) 8x53 (1996) / 8x55 (2021, C9) through head hanger plates, nut A 40 N.m'),
        ('frame.engine_mount.front_upper', (0.975, 0.500), 'bolt (5) 10x130 through front brackets'),
        ('frame.engine_mount.front_lower', (0.950, 0.300), 'long bolt (3) 10x235'),
        ('frame.engine_mount.rear_upper', (0.580, 0.520), 'long bolt (4) 10x235 with spacer (7) 65 mm'),
        ('frame.engine_mount.rear_lower', (0.585, 0.320), 'bolt (2) 10x100 with spacer (6) 27 mm')]):
    put(A, nm, [xy[0], xy[1], 0.0], 'm', 'estimated',
        {'doc': 'SM', 'page': '3-6', 'note': 'mount topology from SM 3-6 exploded view (pages/sm9609-p43_3-6_engine-mounting-bolts.png); '
         'positions placed on the photo engine envelope (crankcase x 0.544-0.975, bottom 0.273, head top 0.763). No dimensioned '
         'drawing - fit to the CGI ortho in stage 0.6', 'ids': [f'sd:engine_mounting/{j}' for j in range(5)]},
        tol=0.040, note=bolt)
put(A, 'frame.engine_mount.bolt_lengths', {'1': 53, '2': 100, '3': 235, '4': 235, '5': 130}, 'mm', 'oem-manual',
    ssrc('engine_mounting', 'bolt (1) length', extra_ids=[f'sd:engine_mounting/{j}' for j in range(1, 5)]), verified=True,
    note='C9: bolt 1 = 53 (SM 1996) vs 8x55 (M1 2021 FIG.401A ref 7); 2021 model uses 55')
put(A, 'frame.engine_mount.spacers', {'6': 27, '7': 65}, 'mm', 'oem-manual',
    ssrc('engine_mounting', 'spacer (6)', extra_ids=[f'sd:engine_mounting/{sd_find("engine_mounting", "spacer (7)")}']), verified=True)
put(A, 'frame.engine_mount.torque_10mm', 65, 'N.m', 'oem-manual', ssrc('engine_mounting', 'nuts B,C,D,E'), verified=True)
from_dim(A, 'frame.pivot_plug.od', 'cat.401A.11.plug.od', note='frame boss plug')
put(A, 'frame.tube.downtube_od', 38.0, 'mm', 'estimated', {'doc': 'none', 'note': 'tube ODs undocumented (INDEX 10.4); '
    'typical steel cradle; fit to photo', 'ids': []}, tol=6.0)
put(A, 'frame.tube.cradle_od', 28.0, 'mm', 'estimated', {'doc': 'none', 'note': 'twin lower cradle rails; undocumented', 'ids': []}, tol=5.0)
put(A, 'frame.tube.backbone_od', 45.0, 'mm', 'estimated', {'doc': 'none', 'note': 'large single backbone; undocumented', 'ids': []}, tol=8.0)
put(A, 'frame.lowest_point', [0.617, DIM['vehicle.ground_clearance']['value'] / 1000, 0.0], 'm', 'estimated',
    {'doc': 'SM+BR2026-photo', 'ids': ['dim:geometry.lowest_point_under_engine.photo', 'dim:vehicle.ground_clearance'],
     'note': 'x photo (cradle / skid plate); y = SM ground clearance 265 (photo 276)'}, tol=0.020, tolY=0.001)
put(A, 'footrest.position_r', val('chassis', 'rider.footpeg'), 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('rider.footpeg')},
    tol=0.025, note='right peg; left = mirror')
from_dim(A, 'footrest.bracket_bolt.length', 'cat.415A.8.bolt.length', note='BOLT 10x50, footrest bolt 39 N.m')
put(A, 'footrest.bolt.torque', 39, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Front footrest bolt'), verified=True)
put(A, 'sidestand.bolt.torque', 50, 'N.m', 'oem-manual', ssrc('tightening_torque_chassis', 'Side stand bolt'))
from_dim(A, 'sidestand.bolt.length', 'cat.407A.4.bolt.length', note='BOLT 10x30')

# ==============================================================================================
# engine_exterior.json / engine_internals.json
# ==============================================================================================
A = 'engine_exterior'
meta(A, ['FIG.103A', 'FIG.107A', 'FIG.108A', 'FIG.112A', 'FIG.178A'], 'Engine envelope: crankcase, covers, cylinder, head', 'm for points, mm otherwise')
cx = DIM['geometry.crankcase_extent_x.estimated']['value']
put(A, 'engine.crankcase.extent_x', [cx[0] / 1000, cx[1] / 1000], 'm', 'estimated', dsrc('geometry.crankcase_extent_x.estimated'), tol=0.020,
    note='[rear, front]')
cb = img_mm(350, 330)
put(A, 'engine.crankcase.bottom_y', round(cb[1] / 1000, 3), 'm', 'estimated',
    {'doc': 'BR2026-photo', 'ids': [f'img:{IMG}@px(350,330)'], 'note': 'MODELING-SHEET "bottom 0.273"'}, tol=0.020)
put(A, 'engine.head_cover.top', head_top_pt + [0.0], 'm', 'estimated', dsrc('geometry.cylinder_head_top.estimated'), tol=0.020)
f0, f1 = img_mm(357, 250), img_mm(416, 205)
put(A, 'engine.cylinder.fin_envelope', [[round(f0[0] / 1000, 3), round(f0[1] / 1000, 3)], [round(f1[0] / 1000, 3), round(f1[1] / 1000, 3)]],
    'm', 'estimated', {'doc': 'BR2026-photo', 'ids': [f'img:{IMG}@px(357..416,205..250)'],
                       'note': 'side-view box [x,y] lower-rear -> upper-front of the visible cylinder fins'}, tol=0.015)
put(A, 'engine.clutch_cover.centre', [v / 1000 for v in DIM['geometry.clutch_cover_centre.estimated']['value']] + [0.15], 'm',
    'estimated', dsrc('geometry.clutch_cover_centre.estimated', note='photo +/-15 mm; z outer face ~+0.15 (E)'), tol=0.015, tolZ=0.03)
put(A, 'engine.width_covers', 0.36, 'm', 'estimated', {'doc': 'none', 'note': 'generator cover to clutch cover; no source '
    '(VERIFICATION 7.2); bounded by 235 mm through-bolts at the lower mounts and the 865 mm overall width', 'ids': []}, tol=0.04)
put(A, 'engine.spark_plugs', 2, 'count', 'oem-manual', ssrc('engine_general', 'Spark plugs per cylinder'), verified=True,
    note='twin plug head')
put(A, 'engine.spark_plug.type', 'NGK CR10E (M10) 1996-2020 manuals; DR8EA (M12) per BR2025/26', 'text', 'oem-manual',
    ssrc('electrical', 'Spark plug'), verified=True, conflict='C8 unresolved (2022+ head 11100-32E30?); model the 1996-2021 head')
put(A, 'engine.head_bolts', '10x180 (2), 10x190 (1), 10x200 (1), 6x115 (2); cover 6x55 (4)', 'mm', 'oem-manual',
    ssrc('camshaft_rocker_cylinder_head', 'Cylinder head bolts'), verified=True)
from_dim(A, 'engine.head.intake_pipe_oring.id', 'cat.103A.26.o_ring.id', note='O-ring on intake pipe 13110-32E00 -> carb spigot ~46 mm')
put(A, 'engine.cooling', 'air/oil (SACS), oil cooler FIG.178A', 'text', 'oem-manual', ssrc('engine_general', 'Type'), verified=True)
put(A, 'engine.oil_capacity', 2400, 'ml', 'oem-manual', ssrc('lubrication', 'with filter change'), verified=True, note='wet sump')

A = 'engine_internals'
meta(A, ['FIG.120A', 'FIG.122A', 'FIG.124A', 'FIG.126A', 'FIG.127A', 'FIG.170A', 'FIG.201A', 'FIG.206A', 'FIG.212A'],
     'Crank train, valvetrain, clutch, gearbox', 'mm unless stated')
from_dim(A, 'engine.bore', 'engine.bore')
from_dim(A, 'engine.stroke', 'engine.stroke')
from_dim(A, 'engine.displacement', 'engine.displacement')
from_dim(A, 'engine.compression_ratio', 'engine.compression_ratio')
put(A, 'engine.rod_cc', 136.0, 'mm', 'estimated',
    {'doc': 'none', 'note': 'NOT published for the DR650 (INDEX 10.8; 2026-12-16 searches found no rod kit length). Estimate = '
     '1.66 x stroke, between the ProX values for the same-stroke Honda singles: XR650L/NX650 132.00 (03.1660) and XR650R '
     '140.25 (03.1661, 82.6 stroke). Plan E4 must flag it.', 'ids': ['dim:engine.stroke']}, tol=8.0, partNo='12161-32E00 CONNROD')
put(A, 'engine.piston.pin_dia', 22.998, 'mm', 'oem-manual', dsrc('engine.piston.pin_od'), verified=True, min=22.996, max=23.0,
    limit=22.98, partNo='12151-14A01')
from_dim(A, 'engine.conrod.small_end_id', 'engine.conrod.small_end_id')
from_dim(A, 'engine.conrod.big_end_width', 'engine.conrod.big_end_width')
for k, d_ in [('id', 'id'), ('od', 'od'), ('width', 'thickness_or_length')]:
    from_dim(A, f'engine.conrod.big_end_bearing.{k}', f'cat.120A.4.bearing.{d_}', note='needle 37x47x25')
put(A, 'engine.crank.pin_dia', 37.0, 'mm', 'derived', {'doc': 'derived', 'ids': ['dim:cat.120A.4.bearing.id']}, verified=True,
    formula='= big-end needle bearing ID', partNo='12211-32E00 PIN,CRANK')
from_dim(A, 'engine.crank.web_to_web', 'engine.crank.web_to_web', min=70.9, max=71.1)
put(A, 'engine.crank.web_dia', 150.0, 'mm', 'estimated', {'doc': 'none', 'note': 'flywheel web diameter not documented; must '
    'clear 41 mm crank radius + 37 pin; typical 145-155 for 100x82 singles', 'ids': []}, tol=10.0)
for ref, nm in [('8', 'main_bearing_rh'), ('9', 'main_bearing_ref9')]:
    for k, d_ in [('id', 'id'), ('od', 'od'), ('width', 'thickness_or_length')]:
        from_dim(A, f'engine.crank.{nm}.{k}', f'cat.120A.{ref}.bearing.{d_}',
                 note='ref 8 = RH 40x80x18 (sd conrod_crankshaft_balancer); ref 9 45x85x19 presumably LH (side not printed)')
put(A, 'engine.piston.diameter', 99.9825, 'mm', 'oem-manual', dsrc('engine.piston.diameter'), verified=True, min=99.975, max=99.99,
    limit=99.88, note='measured 21 mm from skirt end')
for k in ('ring1.groove_width', 'ring2.groove_width', 'oil_ring.groove_width', 'ring1.thickness', 'ring2.thickness'):
    from_dim(A, f'engine.piston.{k}', f'engine.piston.{k}')
from_fu(A, 'engine.piston.compression_height', 'engine.piston.compression_height',
        note='pin centre to crown; was estimated 38 +/-5 until 2026-12-16 (outside the sourced value: chassis engine.crank_centre '
             'moved up 9 mm with it)')
from_fu(A, 'engine.piston.pin.woessner', 'engine.piston.pin.woessner', unit='mm (OD x ID x L)',
        note='aftermarket pin WP024-SP; OEM pin OD 23 (engine.piston.pin_dia), OEM ID/length not printed')
from_dim(A, 'engine.valve.intake.head_dia', 'engine.valve.intake.head_diameter', partNo='12911-19B00 x2')
from_dim(A, 'engine.valve.exhaust.head_dia', 'engine.valve.exhaust.head_diameter', partNo='12912-42A00 x2')
from_dim(A, 'engine.valve.intake.stem_od', 'engine.valve.intake.stem_od')
from_dim(A, 'engine.valve.exhaust.stem_od', 'engine.valve.exhaust.stem_od')
from_dim(A, 'engine.valve.guide_id', 'engine.valve.guide_id')
from_dim(A, 'engine.valve.intake.clearance', 'engine.valve.intake.clearance_cold')
from_dim(A, 'engine.valve.exhaust.clearance', 'engine.valve.exhaust.clearance_cold')
WEBCAM = {'doc': 'AFT-WEBCAM', 'url': 'https://webcamshafts.com/pages_vehicles/motorcycle/suzuki/1615.html',
          'note': 'stock lift/timing not published. Upper bound: Web Cam DR650SE performance grind 223 = .355/.335 in lift '
                  '(9.0/8.5 mm), 264/264 deg advertised (search summary 2026-12-16, page not fetched). Stock assumed '
                  '~1 mm less lift and ~30 deg less duration.', 'ids': ['dim:engine.camshaft.intake.lobe_height']}
put(A, 'engine.valve.intake.lift', 8.0, 'mm', 'estimated', WEBCAM, tol=1.0)
put(A, 'engine.valve.exhaust.lift', 7.5, 'mm', 'estimated', dict(WEBCAM, ids=['dim:engine.camshaft.exhaust.lobe_height']), tol=1.0)
from_dim(A, 'engine.cam.intake.lobe_height', 'engine.camshaft.intake.lobe_height', limit=33.41,
         note='base circle not printed, so lift cannot be derived from it')
from_dim(A, 'engine.cam.exhaust.lobe_height', 'engine.camshaft.exhaust.lobe_height', limit=33.40)
from_dim(A, 'engine.cam.journal_od.right_centre', 'engine.camshaft.journal_od.right_center')
from_dim(A, 'engine.cam.journal_od.left', 'engine.camshaft.journal_od.left')
from_dim(A, 'engine.rocker.shaft_od', 'engine.rocker.shaft_od', note='SOHC with rocker arms 12840/12850-32E00')
TIM = {'doc': 'none', 'note': 'valve timing not in the SM (only ignition 10 deg BTDC). Typical stock 4-valve single, '
       '230 deg advertised each (below Web Cam 264 deg performance grind)', 'ids': []}
put(A, 'engine.timing.ivo_btdc', 5, 'deg crank', 'estimated', TIM, tol=10)
put(A, 'engine.timing.ivc_abdc', 45, 'deg crank', 'estimated', TIM, tol=10)
put(A, 'engine.timing.evo_bbdc', 45, 'deg crank', 'estimated', TIM, tol=10)
put(A, 'engine.timing.evc_atdc', 5, 'deg crank', 'estimated', TIM, tol=10)
from_dim(A, 'engine.ignition_timing_btdc', 'electrical.ignition_timing', note='at 1500 r/min')
from_dim(A, 'engine.cam_sprocket.teeth', 'engine.cam_sprocket.teeth', partNo='12741-32E00')
put(A, 'engine.cam_drive_sprocket.teeth', 19, 'teeth', 'derived', {'doc': 'derived', 'ids': ['dim:engine.cam_sprocket.teeth']},
    verified=True, formula='38 / 2 (cam turns at half crank speed)')
from_dim(A, 'engine.cam_chain.links', 'engine.cam_chain.links')
put(A, 'engine.primary.drive_teeth', 28, 'teeth', 'oem-manual', dsrc('cat.120A.14.gear_primary_drive.teeth'), verified=True, partNo='21111-32E00')
put(A, 'engine.primary.driven_teeth', 61, 'teeth', 'oem-manual', ssrc('clutch', 'Primary driven gear teeth'), verified=True)
from_dim(A, 'engine.primary.ratio', 'drivetrain.primary_reduction', formula='61/28 = 2.1786')
put(A, 'engine.balancer.driven_teeth', 43, 'teeth', 'oem-manual', dsrc('cat.124A.4.gear_crk_bal_driven.teeth'), verified=True)
put(A, 'engine.balancer.drive_teeth', 43, 'teeth', 'derived', {'doc': 'derived', 'ids': ['dim:cat.124A.4.gear_crk_bal_driven.teeth']},
    verified=False, formula='primary balancer runs at crank speed -> drive = driven (assumed 1:1)')
put(A, 'engine.starter_clutch.teeth', 73, 'teeth', 'oem-manual', dsrc('cat.122A.6.clutch_set_starter.teeth'), verified=True)
put(A, 'engine.oil_pump.ratio', 1.633, 'ratio', 'oem-manual', dsrc('engine.oil_pump.reduction_ratio'), verified=True,
    formula='61/28 x 30/20 x 15/30')
gears = [('1st', 12, 29), ('2nd', 16, 26), ('3rd', 21, 26), ('4th', 21, 21), ('5th', 23, 19)]
cat_drive = {'1st': 'cat.206A.1.shaft_set_cntr.teeth', '2nd': 'cat.206A.2.gear_2nd_drive.teeth', '3rd': 'cat.206A.3.gear_3rd_drive.teeth',
             '4th': 'cat.206A.4.gear_4th_drive.teeth', '5th': 'cat.206A.6.gear_5th_drive.teeth'}
cat_driven = {'1st': 'cat.206A.16.gear_1st_driven.teeth', '2nd': 'cat.206A.19.gear_2nd_driven.teeth', '3rd': 'cat.206A.22.gear_3rd_driven.teeth',
              '4th': 'cat.206A.27.gear_4th_driven.teeth', '5th': 'cat.206A.28.gear_5th_driven.teeth'}
for g, zd, zn in gears:
    assert DIM[cat_drive[g]]['value'] == zd and DIM[cat_driven[g]]['value'] == zn
    put(A, f'gearbox.{g}.drive_teeth', zd, 'teeth', 'oem-manual', dsrc(cat_drive[g]), verified=True, note='countershaft (input)')
    put(A, f'gearbox.{g}.driven_teeth', zn, 'teeth', 'oem-manual', dsrc(cat_driven[g]), verified=True, note='drive shaft (output)')
    from_dim(A, f'gearbox.{g}.ratio', f'drivetrain.gear_ratio.{g}', formula=f'{zn}/{zd}')
put(A, 'gearbox.shift_pattern', '1-down 4-up, 5 speed constant mesh', 'text', 'oem-manual', ssrc('transmission_drive', 'Transmission'), verified=True)
put(A, 'clutch.friction_plates', 8, 'count', 'oem-manual', ssrc('clutch', 'drive (friction) plates'), verified=True, note='7 x No.1 + 1 x No.2')
put(A, 'clutch.steel_plates', 8, 'count', 'oem-manual', ssrc('clutch', 'driven (steel) plates'), verified=True, note='7 x 1.6 + 1 x 2.0 mm')
from_dim(A, 'clutch.friction_plate.thk', 'engine.clutch.drive_plate_thickness', limit=2.6)
put(A, 'clutch.judder_washer', [117, 132.5, 1.2], 'mm (ID x OD x T)', 'oem-manual', ssrc('clutch', 'Judder washer'), verified=True,
    note='approximates the friction-plate ring size')
put(A, 'clutch.springs', 4, 'count', 'oem-manual', ssrc('clutch', 'Clutch type'), verified=True, note='4 coil springs, bolts 6x16')
for k, d_ in [('id', 'id'), ('od', 'od'), ('width', 'thickness_or_length')]:
    from_dim(A, f'gearbox.countershaft.bearing_rh.{k}', f'cat.206A.10.bearing.{d_}')
    from_dim(A, f'gearbox.driveshaft.bearing_lh.{k}', f'cat.206A.30.bearing.{d_}')
from_dim(A, 'gearbox.shift_fork.thk', 'drivetrain.shift_fork.thickness')
from_dim(A, 'gearbox.shift_fork_shaft.length_a', 'cat.212A.4.shaft_gear_shift_fork.length')
from_dim(A, 'gearbox.shift_fork_shaft.length_b', 'cat.212A.5.shaft_gear_shift_fork.length')

# ==============================================================================================
# drivetrain.json
# ==============================================================================================
A = 'drivetrain'
meta(A, ['FIG.206A', 'FIG.550A', 'FIG.541A'], 'Final drive: sprockets, chain, chain line', 'mm unless stated')
from_dim(A, 'drive.sprocket.front.teeth', 'drivetrain.front_sprocket.teeth', partNo='27511-31D00')
from_dim(A, 'drive.sprocket.rear.teeth', 'drivetrain.rear_sprocket.teeth', partNo='64511-32E00',
         appliesTo='E-03/28/33 (USA, Canada, California); 41T other markets 1996-2008')
from_dim(A, 'drive.final_ratio', 'drivetrain.final_reduction', formula='42/15')
from_dim(A, 'drive.chain.pitch', 'drivetrain.chain.pitch', verified=True, formula='525 = 5/8 in pitch')
from_dim(A, 'drive.chain.links', 'drivetrain.chain.links', partNo='27600-32C90-110')
from_dim(A, 'drive.chain.inner_width', 'drivetrain.chain.inner_width', verified=True, formula='525 = 5/16 in')
from_dim(A, 'drive.chain.roller_dia', 'drivetrain.chain.roller_dia', verified=False)
put(A, 'drive.chain.type', 'DID 525V11 (2020 US); 525V9/V8 earlier (O-ring)', 'text', 'oem-manual', dsrc('drivetrain.chain.type_2020'), verified=True)
from_dim(A, 'drive.chain.slack', 'drivetrain.chain.slack')
from_dim(A, 'drive.sprocket.front.pitch_dia', 'drivetrain.front_sprocket.pitch_diameter', formula='p / sin(180/15)')
from_dim(A, 'drive.sprocket.rear.pitch_dia', 'drivetrain.rear_sprocket.pitch_diameter', formula='p / sin(180/42)')
from_dim(A, 'drive.sprocket.front.od', 'drivetrain.front_sprocket.outside_diameter_approx', verified=False)
from_dim(A, 'drive.sprocket.rear.od', 'drivetrain.rear_sprocket.outside_diameter_approx', verified=False)
from_dim(A, 'drive.sprocket.rear.centre_bore', 'drivetrain.rear_sprocket.centre_bore')
from_dim(A, 'drive.sprocket.rear.bolt_pcd', 'drivetrain.rear_sprocket.pcd')
from_dim(A, 'drive.sprocket.rear.bolts', 'drivetrain.rear_sprocket.bolt_holes', note='bolt 8x30.5 x6, nut 27 N.m')
from_dim(A, 'drive.sprocket.rear.bolt_hole', 'drivetrain.rear_sprocket.bolt_hole_dia')
from_dim(A, 'drive.sprocket.front.spline_major', 'drivetrain.front_sprocket.spline_major_dia')
from_dim(A, 'drive.sprocket.front.spline_minor', 'drivetrain.front_sprocket.spline_minor_dia')
from_dim(A, 'drive.sprocket.front.thk', 'drivetrain.front_sprocket.thickness')
put(A, 'drive.countershaft_to_axle', round(C_slack, 1), 'mm', 'derived', {'doc': 'derived', 'ids': ids_of('drive.countershaft_to_axle')},
    tol=5.0, verified=True, note='= chassis drive.countershaft_to_axle (mid slack)')
put(A, 'drive.countershaft_to_axle_taut', round(C_exact, 1), 'mm', 'derived', {'doc': 'derived', 'ids': ids_of('drive.countershaft_to_axle')},
    verified=True, formula='exact open-belt solution, zero slack')
put(A, 'drive.chain_line_z_mm', -80.0, 'mm', 'estimated', {'doc': 'derived', 'ids': ids_of('drive.chain_line_z')}, tol=15.0)
put(A, 'drive.sprocket.front.bolt.torque', 6, 'N.m', 'oem-manual', ssrc('tightening_torque_engine', 'Engine sprocket bolt'), verified=True)

# ==============================================================================================
# intake_fuel.json
# ==============================================================================================
A = 'intake_fuel'
meta(A, ['FIG.130A', 'FIG.155A', 'FIG.420A', 'FIG.421A'], 'Carburettor, air box, fuel tank, fuel cock', 'mm unless stated')
from_dim(A, 'carb.bore', 'fuel.carburetor.bore', partNo='13200-32E31 CARBURETOR ASSY (Mikuni BST40SS CV)')
put(A, 'carb.type', 'Mikuni BST40SS (CV)', 'text', 'oem-manual', ssrc('fuel_system_carburetor', 'Carburetor type'), verified=True)
from_dim(A, 'carb.float_height', 'fuel.carburetor.float_height', min=13.7, max=15.7)
put(A, 'carb.position', [0.700, 0.680, 0.0], 'm', 'estimated', {'doc': 'none', 'note': 'behind the cylinder, under the tank/seat '
    'join; hidden by side cover on the photo; fit in stage 0.6 (SM 7-17 hose routing p218)', 'ids': []}, tol=0.040)
put(A, 'carb.body_envelope', [130, 110, 150], 'mm (L x W x H)', 'estimated', {'doc': 'none', 'note': 'BST40 envelope incl. '
    'diaphragm top; typical, no source', 'ids': []}, tol=20)
put(A, 'airbox.envelope_x', [0.30, 0.65], 'm', 'estimated', {'doc': 'none', 'note': 'under seat behind carb (CLEANER ASSY '
    '13700-32E00); hidden by side covers', 'ids': []}, tol=0.05)
from_dim(A, 'fuel.tank.capacity', 'fuel.tank_capacity', note='12.0 L California E-33; BR2026 lists 12.0 L for all US 2026')
from_dim(A, 'fuel.tank.reserve', 'fuel.tank_reserve')
put(A, 'fuel.tank.cap_top', val('chassis', 'bodywork.tank_cap_top'), 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('bodywork.tank_cap_top')}, tol=0.015)
put(A, 'fuel.tank.span_x', [0.77, 1.05], 'm', 'estimated', {'doc': 'MODELING-SHEET', 'note': 'E-photo', 'ids': []}, tol=0.02)
put(A, 'fuel.tank.width', 0.33, 'm', 'estimated', {'doc': 'none', 'note': 'width not documented; must hold 13 L over x 0.77-1.05 '
    'with the backbone tunnel; fit to front/top views (_3d-references ortho)', 'ids': []}, tol=0.04)
from_dim(A, 'fuel.tank.mount_clamp', 'cat.420A.14.clamp.length')
from_dim(A, 'fuel.cock_hose', 'cat.421A.5.hose.dims_axbxc', note='ID x OD x L')

# ==============================================================================================
# exhaust.json
# ==============================================================================================
A = 'exhaust'
meta(A, ['FIG.163A'], 'Header 14150-32E20, muffler 14310-32E21, heat covers', 'm for points, mm otherwise')
put(A, 'exhaust.side', 'R', 'side', 'oem-manual', {'doc': 'derived', 'ids': ids_of('layout.side.exhaust')}, verified=True)
put(A, 'exhaust.header.front_bend', [0.975, 0.398, 0.09], 'm', 'estimated',
    {'doc': 'BR2026-photo', 'note': 'header front low bend (photo px (418,296)); z E', 'ids': [f'img:{IMG}@px(418,296)']}, tol=0.020, tolZ=0.03)
put(A, 'exhaust.port', [0.905, 0.640, 0.0], 'm', 'estimated', {'doc': 'none', 'note': 'single exhaust port at the front of '
    'the head, centre-plane; from the cylinder axis + head geometry, fit to photo', 'ids': ids_of('engine.crank_centre')}, tol=0.030)
mu0, mu1 = mu
put(A, 'exhaust.muffler.axis', [[mu1[0] / 1000, mu1[1] / 1000, 0.15], [mu0[0] / 1000, mu0[1] / 1000, 0.15]], 'm', 'estimated',
    dsrc('geometry.muffler_axis.estimated'), tol=0.020, note='[front end, rear end]; z E +/-0.03')
put(A, 'exhaust.outlet', val('chassis', 'exhaust.outlet'), 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('exhaust.outlet')}, tol=0.020)
put(A, 'exhaust.header.od', 38.1, 'mm', 'estimated',
    {'doc': 'SELLERS + BR2026-photo', 'file': OMF + ' "Header pipe"', 'url': 'https://procycle.us/product/2059-headpipe-procycle-ss-pro-flow',
     'note': 'stock header OD 1 1/2 in per ProCycle (seller, medium) and "the original header is 38mm" (NZ listing quoted on '
             'DRRiders 17 Jul 2013, low); ER70S-2 (ADVrider 2012): a 1.5 in tube slips into the stock joint. No caliper reading. '
             'Photo estimate 38-42. Was 40 +/-3 until 2026-12-16', 'ids': ['fu:header.od.sellers']}, tol=2.5)
put(A, 'exhaust.muffler.body_height', 130.0, 'mm', 'estimated', {'doc': 'BR2026-photo', 'note': '120-140 incl. shield (E-photo)', 'ids': []}, tol=15.0)
put(A, 'exhaust.mount_torque', 26, 'N.m', 'oem-manual', ssrc('tightening_torque_engine', 'Muffler mounting bolt'), verified=True)
from_dim(A, 'exhaust.muffler_bolt.length', 'cat.163A.15.bolt.length', note='BOLT 8x30')

# ==============================================================================================
# bodywork.json
# ==============================================================================================
A = 'bodywork'
meta(A, ['FIG.420A', 'FIG.445A', 'FIG.451A', 'FIG.474A', 'FIG.505A'], 'Bodywork envelopes (photo-scaled side view)', 'm')
put(A, 'bodywork.tank_cap_top', val('chassis', 'bodywork.tank_cap_top'), 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('bodywork.tank_cap_top')}, tol=0.015)
put(A, 'bodywork.tank.span_x', [0.77, 1.05], 'm', 'estimated', {'doc': 'MODELING-SHEET', 'note': 'E-photo', 'ids': []}, tol=0.02)
put(A, 'bodywork.seat.rear_top', [0.050, 0.940, 0.0], 'm', 'estimated', {'doc': 'BR2026-photo', 'note': 'shifted -0.02 for '
    'topped-out photo bike', 'ids': [f'img:{IMG}@px(165,141)']}, tol=0.020)
put(A, 'bodywork.seat.front_top', [0.771, 1.020, 0.0], 'm', 'estimated', {'doc': 'BR2026-photo', 'note': 'seat front / tank join, '
    'shifted -0.02', 'ids': [f'img:{IMG}@px(362,120)']}, tol=0.020)
put(A, 'bodywork.seat.low_point', val('chassis', 'rider.seat_low_point'), 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('rider.seat_low_point')}, tol=0.020)
put(A, 'bodywork.seat.width', 0.24, 'm', 'estimated', {'doc': 'none', 'note': 'not documented; fit to rear ortho', 'ids': []}, tol=0.04)
for nm, pxy, tol_ in [('bodywork.headlamp_housing.top', (447, 74), 0.02), ('bodywork.headlamp_housing.front', (497, 107), 0.02),
                      ('bodywork.front_fender.tip', (615, 190), 0.015), ('bodywork.rear_fender.tip', (40, 165), 0.02),
                      ('bodywork.mirror.top', (410, 27), 0.02)]:
    xm, ym = img_mm(*pxy)
    put(A, nm, [round(xm / 1000, 3), round(ym / 1000, 3), 0.0], 'm', 'estimated',
        {'doc': 'BR2026-photo', 'ids': [f'img:{IMG}@px{pxy}']}, tol=tol_)
put(A, 'bodywork.front_extreme_x', round(wb + rF, 4), 'm', 'derived', {'doc': 'derived', 'ids': ids_of('chassis.front_axle')},
    verified=True, formula='front axle x + front tyre radius (photo 1.838)')
put(A, 'bodywork.rear_extreme_x', round(wb + rF - DIM['vehicle.overall_length.us']['value'] / 1000, 4), 'm', 'derived',
    {'doc': 'derived', 'ids': ['dim:vehicle.overall_length.us'] + ids_of('chassis.front_axle')}, verified=True,
    formula='front extreme - overall length 2.255 (licence-plate bracket, US); long fender: -0.506')
put(A, 'bodywork.side_cover.panel', 'COVER,FRAME RH/LH 47111/47211-32E10 (-019 black / -30H white)', 'text', 'oem-manual',
    {'doc': 'PC-M1', 'page': 'FIG.445A', 'ids': []}, verified=True)

# ==============================================================================================
# electrical.json
# ==============================================================================================
A = 'electrical'
meta(A, ['FIG.301A', 'FIG.303A', 'FIG.310A', 'FIG.312A', 'FIG.330A', 'FIG.333A', 'FIG.334A', 'FIG.339A', 'FIG.350A'],
     'Lamps, meter, battery, generator, harness', 'mm unless stated')
put(A, 'lights.headlight', val('chassis', 'lights.headlight'), 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('lights.headlight')}, tol=0.025)
put(A, 'lights.tail', val('chassis', 'lights.tail'), 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('lights.tail')}, tol=0.015)
put(A, 'lights.headlight.bulb', '12 V 60/55 W H4', 'text', 'oem-manual', ssrc('electrical', 'Headlight'), verified=True)
put(A, 'lights.tail.bulb', '12 V 5/21 W', 'text', 'oem-manual', ssrc('electrical', 'Tail/brake light'), verified=True)
put(A, 'lights.turn.bulb', '12 V 21 W', 'text', 'oem-manual', ssrc('electrical', 'Turn signal light'), verified=True)
for k in ('length', 'width', 'height', 'mass'):
    from_dim(A, f'battery.{k}', f'electrical.battery.{k}', note='YTX9-BS (33630-32C00)')
put(A, 'battery.position', [0.40, 0.72, 0.05], 'm', 'estimated', {'doc': 'none', 'note': 'under the seat behind the RH side cover '
    '(SM 6-3 component locations p174); fit in stage 0.6', 'ids': []}, tol=0.06)
from_dim(A, 'generator.max_output', 'electrical.generator.max_output', note='three-phase AC at 5000 r/min')
put(A, 'generator.rotor_bolt', [14, 43], 'mm (d x L)', 'oem-manual', dsrc('cat.303A.4.bolt.thread_dia', 'cat.303A.4.bolt.length'), verified=True,
    note='160 N.m; 36 mm head (SM tool)')
from_dim(A, 'fuse.main', 'electrical.fuse.main')

# ==============================================================================================
# controls.json
# ==============================================================================================
A = 'controls'
meta(A, ['FIG.462A', 'FIG.468A', 'FIG.469A', 'FIG.355A', 'FIG.407A', 'FIG.415A', 'FIG.558A'], 'Handlebar, levers, pedal, shifter', 'm for points, mm otherwise')
put(A, 'rider.grip_r', val('chassis', 'rider.grip'), 'm', 'estimated', {'doc': 'derived', 'ids': ids_of('rider.grip')}, tol=0.020)
put(A, 'handlebar.span', DIM['vehicle.overall_width']['value'], 'mm', 'oem-manual', dsrc('vehicle.overall_width'), verified=True,
    note='= overall width (bar ends incl. balancers 56200-29832 x2)')
put(A, 'controls.clutch_lever_play', 12.5, 'mm', 'oem-manual', dsrc('engine.clutch.lever_play'), verified=True, min=10, max=15)
put(A, 'controls.throttle_cable_play', 3.0, 'mm', 'oem-manual', dsrc('fuel.carburetor.throttle_cable_play'), verified=False, min=2.0, max=4.0,
    appliesTo='2002+')
put(A, 'controls.brake_pedal.top_below_peg', 5, 'mm', 'oem-manual', dsrc('brakes.rear.pedal_height'), verified=True)
put(A, 'controls.brake_pedal.side', 'R', 'side', 'oem-manual', {'doc': 'derived', 'ids': ids_of('layout.side.brake_pedal')}, verified=True)
put(A, 'controls.shift_lever.side', 'L', 'side', 'oem-manual', {'doc': 'derived', 'ids': ids_of('layout.side.shift_lever')}, verified=True)
put(A, 'controls.knuckle_guards', 'COVER,KNUCKLE RH 57341-05D10 / LH 57541-31D20 (-019 / -30H)', 'text', 'oem-manual',
    {'doc': 'PC-M1', 'page': 'FIG.468A/469A', 'ids': []}, verified=True)

# ==============================================================================================
# fasteners.json (standard-part sizes used by the chassis, instanced)
# ==============================================================================================
A = 'fasteners'
meta(A, ['all'], 'Key fasteners with sizes/torques (full std-part table is stage 0.5)', 'mm, N.m')
F = [('fastener.disc_bolt_front', [8, 20], 6, 'cat.530A.9.bolt.length', 'BOLT (8X20) 09106-08155, 23 N.m'),
     ('fastener.disc_bolt_rear', [8, 20], 4, 'cat.550A.6.bolt.length', 'same P/N as front, 23 N.m'),
     ('fastener.rear_sprocket_bolt', [8, 30.5], 6, 'cat.550A.13.bolt.length', 'nut 27 N.m'),
     ('fastener.front_caliper_bolt', [8, 40], 2, 'cat.535A.15.bolt.length', '26 N.m; K6 8x41'),
     ('fastener.engine_through_bolt', [10, 235], 2, 'cat.108A.19.bolt.length', '65 N.m'),
     ('fastener.engine_bolt_130', [10, 130], 1, 'cat.108A.18.bolt.length', '65 N.m'),
     ('fastener.engine_bolt_100', [10, 100], 1, 'cat.108A.17.bolt.length', '65 N.m'),
     ('fastener.engine_head_hanger_bolt', [8, 55], 1, 'cat.401A.7.bolt.length', '40 N.m; 1996 SM 53 mm (C9)'),
     ('fastener.footrest_bolt', [10, 50], 2, 'cat.415A.8.bolt.length', '39 N.m'),
     ('fastener.head_bolt_180', [10, 180], 2, 'cat.103A.12.bolt.length', '38 N.m'),
     ('fastener.head_bolt_190', [10, 190], 1, 'cat.103A.14.bolt.length', '38 N.m'),
     ('fastener.head_bolt_200', [10, 200], 1, 'cat.103A.15.bolt.length', '38 N.m'),
     ('fastener.generator_rotor_bolt', [14, 43], 1, 'cat.303A.4.bolt.length', '160 N.m')]
for key, dl, qty, dk, note in F:
    put(A, key, dl, 'mm (d x L)', 'oem-manual', dsrc(dk), verified=dverified(dk), qty=qty, note=note)
put(A, 'fastener.shock_bolt', [10, 48], 'mm (d x L)', 'oem-manual', dsrc('suspension.rear.shock.mount_bolt'), verified=True, qty=2, note='55 N.m')
put(A, 'fastener.cushion_lever_bolts', 'front 12x65, centre 14x109, rod 14x112', 'mm (d x L)', 'oem-manual',
    ssrc('rear_suspension', 'Cushion lever / rod bolts'), verified=True)
put(A, 'fastener.swingarm_pivot', 'M16 shaft 64711-08D00, nut 09159-16007, 77 N.m', 'text', 'derived',
    {'doc': 'derived', 'ids': ids_of('swingarm.pivot_shaft.dia')}, verified=False,
    formula='= swingarm.pivot_shaft.dia (part-number inference) + SM 7-26 torque 77 N.m')
put(A, 'fastener.torque_chart_generic', 'SM 7-27: M6 5.5/10, M8 13/23, M10 29/50, M12 45/85, M14 65/135 N.m (conventional / "7"-marked)',
    'text', 'oem-manual', ssrc('torque_chart_generic', 'Bolt diameter 8 mm'), verified=True)

# ==============================================================================================
# derived cross-checks (residuals) -> chassis meta
# ==============================================================================================
def axis_ground_x(p_top, p_bot):
    (x1, y1), (x2, y2) = p_top[:2], p_bot[:2]
    return x1 + (0 - y1) * (x2 - x1) / (y2 - y1)


T = TABLES['chassis']
fa, ra = T['chassis.front_axle']['value'], T['chassis.rear_axle']['value']
ht, hb = T['chassis.head.top']['value'], T['chassis.head.bottom']['value']
gx = axis_ground_x(ht, hb)
caster_model = math.degrees(math.atan2(hb[0] - ht[0], ht[1] - hb[1]))
trail_model = gx - fa[0]
ax_dir = ((ht[0] - hb[0]), (ht[1] - hb[1]))
nrm = math.hypot(*ax_dir)
ax_dir = (ax_dir[0] / nrm, ax_dir[1] / nrm)
v = (fa[0] - gx, fa[1] - 0.0)
off_model = abs(v[0] * ax_dir[1] - v[1] * ax_dir[0])
pv = T['chassis.swingarm.pivot']['value']
sa_len = math.hypot(pv[0] - ra[0], pv[1] - ra[1])
eu, el = T['chassis.shock.eye_upper']['value'], T['chassis.shock.eye_lower']['value']
e2e = math.hypot(eu[0] - el[0], eu[1] - el[1])
cs = T['drive.countershaft']['value']
c_model = math.hypot(cs[0] - ra[0], cs[1] - ra[1])
trail_iso = (odF_iso / 2000 * SINC - off_total) / COSC
xr_photo = img_mm(40, 165)[0] / 1000
checks = [
    ('G1 wheelbase (front - rear axle x) vs SM 1490', fa[0] - ra[0], wb, 0.001),
    ('G2 caster from head.top/head.bottom vs SM 28.5 deg', caster_model, C, 0.1),
    ('G3 trail from model (axis ground x - front contact) vs SM 111', trail_model, trail, 0.001),
    ('F3 total fork offset from model vs derived 69.1 mm', off_model, off_total, 0.001),
    ('G4 front axle height = TW41 radius', fa[1], rF, 0.002),
    ('G4 rear axle height = TW42 radius', ra[1], rR, 0.002),
    ('S1 swingarm length from pivot/axle points vs owner 553 (+/-10 owner, +/-8 pivot)', sa_len,
     FU['swingarm.length.owner']['value'] / 1000, 0.0128),
    ('S1b swingarm length vs research photo key 542 (tyre-fit calibration, +/-15)', sa_len, 0.542, 0.017),
    ('S1c pivot: CGI-only vs brochure-only reading (hub-calibrated), distance', _d(F_cgi, F_br) / 1000, 0.0, 0.010),
    ('S2 shock free length owner 454 (upper hole) vs Teknik stock data 456', L_FREE / 1000,
     DIM['suspension.rear.shock.eye_to_eye.stock']['value'] / 1000, 0.003),
    ('S2b shock eyes at full extension (wheel -static sag) = owner free length 454', _d(A_pt, B_top) / 1000, L_FREE / 1000, 0.0005),
    ('S2c shock eyes at the modelled unladen position = chassis.shock.length_static', e2e, L_STATIC / 1000, 0.0001),
    ('S3 shock upper eye: slide along the shock line vs raw SM 5-45 sketch point (<= tol 30 mm)', _d(A_pt, A_sk) / 1000, 0.0, 0.030),
    ('S3b shock upper eye vs CGI candidate bolt px (1030,710) at the backbone/seat-rail junction (NOT confirmed as the shock '
     'mount; may be a seat-rail bolt)', _d(A_pt, CGI_MM(1030.0, 710.0)) / 1000, 0.0, 0.030),
    ('S4 lever/rod bolt C: kinematic solution vs photo bolt (CGI 0.8 / brochure 0.2)', _d(C_pt, C_photo) / 1000, 0.0, 0.012),
    ('S5 lever frame pivot D: SM sketch (rod-scaled) vs CGI boss', _d(D_pt, (pv_mm[0] + D_rel_cgi[0], pv_mm[1] + D_rel_cgi[1])) / 1000,
     0.0, 0.010),
    ('S6 cushion rod C-E on the CGI vs owner 113', _d(CGI_MM(*PX_CGI['C']), CGI_MM(*PX_CGI['E'])) / 1000, ROD / 1000, 0.004),
    ('S6b cushion rod C-E on the brochure photo vs owner 113', _d(BR_MM(*PX_BR['C']), BR_MM(*PX_BR['E'])) / 1000, ROD / 1000, 0.008),
    ('S6c rod/swingarm bolt E relative to the pivot: CGI vs brochure', _d(E_rel_cgi, E_rel_br) / 1000, 0.0, 0.010),
    ('D2 countershaft-to-axle from points vs derived', c_model, C_slack / 1000, 0.005),
    ('D2 research value 642.7 (approx formula) vs exact taut', 0.6427, C_exact / 1000, 0.005),
    ('trail with ISO-nominal front radius 347.7 instead of TW41 (sensitivity)', trail_iso, trail, 0.002),
    ('photo: fork-leg angle from slider centre-line vs caster', fork_angle_photo, C, 1.0),
    ('photo: rear extreme x (rear fender tip px 40) vs derived -0.416', xr_photo, wb + rF - 2.255, 0.020),
    ('photo: overall length 2271 vs SM 2255', 2.271, 2.255, 0.0226),
    ('photo: seat low point y 0.905 vs SM 885 (topped-out photo bike)', 0.905, 0.885, 0.025),
    ('CGI 2027 (hub-calibrated): seat low point y 0.909 (alpha silhouette, x 0.53-0.54) vs SM 885', 0.909, 0.885, 0.025),
    ('photo: lowest point y 0.276 vs SM ground clearance 265', 0.276, 0.265, 0.015),
    ('C1 overall width = 2 x grip z', 2 * T['rider.grip']['value'][2], DIM['vehicle.overall_width']['value'] / 1000, 0.005),
    ('E1 displacement pi/4 B^2 S vs SM 644 cc', math.pi / 4 * 100 ** 2 * 82 / 1000, 644, 1.0),
]
cc = []
for name, got, ref, tol_ in checks:
    cc.append({'check': name, 'model': round(got, 5), 'reference': round(ref, 5), 'residual': round(got - ref, 5),
               'tolerance': tol_, 'pass': abs(got - ref) <= tol_ + 1e-9})
# range checks (model must lie inside [lo, hi]; residual = distance outside the band)
FOD = TABLES['fork']['fork.slider.od']['value']
TSW = DIM['tyres.front.section_width_nominal']['value']
STROKE = DIM['suspension.rear.shock.stroke.stock']['value']
BUMP = FU['shock.stroke_to_bumper.owner']['value']
RSAG = FU['sag.rider']['value']
comp = lambda wheel_from_top: L_FREE - shock_len(wheel_from_top - SAG_STATIC)  # noqa: E731
rpcd, rid, rhole = TABLES['brakes']['brake.rear.disc.bolt_pcd']['value'], 118.0, TABLES['brakes']['brake.rear.disc.bolt_hole']['value']
ranges = [
    ('S9 static shock length inside [free - stroke, free] = [331, 454] mm', L_STATIC, L_FREE - STROKE, L_FREE),
    (f'S7 shock compression at the {RSAG:.0f} mm rider sag (from top-out) inside [0, {BUMP:.0f}] (before the bump rubber, owner)',
     comp(RSAG), 0.0, BUMP),
    (f'S8 shock compression over the SM {WT} mm wheel travel inside [{BUMP:.0f} bumper start, {STROKE} stroke]', comp(WT), BUMP, STROKE),
    ('S8b linkage not locked over the owner 270 mm fender-limited arc (shock removed); compression <= stroke + 10',
     comp(270.0) if shock_len(270.0 - SAG_STATIC) else 999.0, 0.0, STROKE + 10.0),
    ('F4 front tyre to fork-slider clearance (spacing/2 - slider OD/2 - section/2) >= 5 mm', fork_sp * 500 - FOD / 2 - TSW / 2, 5.0, 999.0),
    ('B1 rear disc PCD inside the geometric bounds [139, 145] (hole clears the 118 ID; inside the pad band)', rpcd, 139.0, 145.0),
    ('B2 rear disc bolt-hole edge to disc ID >= 3 mm', rpcd / 2 - rhole / 2 - rid / 2, 3.0, 999.0),
]
for name, got, lo, hi in ranges:
    out = max(lo - got, 0.0, got - hi)
    cc.append({'check': name, 'model': round(got, 3), 'reference': [lo, hi], 'residual': round(out, 3), 'tolerance': 0.0,
               'pass': out <= 1e-9})
for g, zd, zn in gears:
    r = DIM[f'drivetrain.gear_ratio.{g}']['value']
    cc.append({'check': f'gear {g} {zn}/{zd} vs SM ratio', 'model': round(zn / zd, 4), 'reference': r,
               'residual': round(zn / zd - r, 4), 'tolerance': 0.001, 'pass': 0 <= zn / zd - r < 0.001,
               'note': 'SM prints ratios truncated to 3 decimals'})
for nm, n_, ref in [('front', n1, DIM['drivetrain.front_sprocket.pitch_diameter']['value']),
                    ('rear', n2, DIM['drivetrain.rear_sprocket.pitch_diameter']['value'])]:
    got = p / math.sin(math.pi / n_)
    cc.append({'check': f'D1 {nm} sprocket pitch dia p/sin(180/N)', 'model': round(got, 3), 'reference': ref,
               'residual': round(got - ref, 3), 'tolerance': 0.05, 'pass': abs(got - ref) <= 0.05})
META['chassis']['crossChecks'] = cc
META['chassis']['derivations'] = {
    'axles': 'rear (0, R_r, 0); front (WB, R_f, 0); R from OE Bridgestone TW41/TW42 ODs 698.5/647.7 mm',
    'steering_axis': 'meets ground at x = WB + trail = 1.601; direction (-sin 28.5, cos 28.5); x(y) = 1.601 - 0.54296 y',
    'fork_offset_total': 'R_f sin c - t cos c = 69.10 mm = clamp_offset (~27) + axle_lead (~42, photo)',
    'fork_tubes': 'parallel to the steering axis, clamp_offset ahead of it (perpendicular); axle sits axle_lead ahead of the tube axis',
    'countershaft': f'exact chain-length solve C = {C_exact:.1f} mm taut, {C_slack:.1f} mm at mid slack; y estimated 0.400',
    'swingarm_pivot': 'RH pivot plug on the 2027 CGI and 2026 brochure, both calibrated on the RH hub centres to the SM wheelbase',
    'shock_linkage': 'frame points A, D from the SM 5-45 sketch scaled by the 113 mm owner-measured rod; rod/swingarm bolt E from '
                     'the photos; C, B by lever kinematics; A slid along the shock line so the 454 mm shock tops out at '
                     f'-{SAG_STATIC:.0f} mm wheel. Static length {L_STATIC:.1f} mm',
    'crank': f'CGI fit (geom_engine.py, 2026-12-17): {tilt} deg tilt, crank one deck height below the head/cylinder joint; '
             f'was photo cam-cover top minus {h_crank_to_cover} m along a 3 deg axis',
}

# ==============================================================================================
# stage 0.1 decisions for this bike
# ==============================================================================================
DECISIONS = {
    'bike': BIKE, 'generated': GENERATED, 'stage': 'MODELING-PLAN 0.1',
    'errata': [
        {'id': 'E1', 'applies': False, 'note': 'XR650R only. DR650SE sides re-checked: chain/sprockets, front disc+caliper, shift '
         'lever, side stand, magneto cover LEFT (-Z); rear disc+caliper+master cyl, brake pedal, exhaust/muffler, clutch cover '
         'RIGHT (+Z). Matches ARCHITECTURE.md; keys layout.side.* in chassis.json.'},
        {'id': 'E2', 'applies': False, 'note': 'XR650R only. DR650SE crank centre is independently estimated (chassis.json engine.crank_centre).'},
        {'id': 'E3', 'applies': False, 'note': 'NX650 only.'},
        {'id': 'E4', 'applies': False, 'note': 'XR650L only.'},
    ],
    'conflicts': [
        {'id': 'C8a', 'topic': 'spark plug CR10E (M10, manuals) vs DR8EA (M12, BR2025/26)', 'chosen': 'model the 1996-2021 head '
         '(11100-32E22, CR10E); thread/reach/hex values verified:false', 'keys': ['engine_exterior:engine.spark_plug.type'], 'verified': False},
        {'id': 'C8b', 'topic': 'rear disc ID 118 mm (aftermarket snippet only)', 'chosen': 'RESOLVED 2026-12-16: Stopp DBRSDR696 '
         '(saved page) ID 118, PCD 142 (was estimated 141 +/-5, inside the bounds), aftermarket-spec; thickness stays OEM 4.5 '
         '(Stopp 4 rejected for OEM use)', 'keys': ['brakes:brake.rear.disc.id', 'brakes:brake.rear.disc.bolt_pcd'], 'verified': True},
        {'id': 'C8c', 'topic': 'colour codes YUD, A8W, GY8 enthusiast-only', 'chosen': 'not a geometry parameter; left to the catalogue '
         'converter (colours.json flags)', 'keys': [], 'verified': False},
        {'id': 'C8d', 'topic': 'brochure "two-piston rear caliper"', 'chosen': 'rear caliper 1 piston (fiche H-11); front 2 pistons',
         'keys': ['brakes:brake.rear.caliper.pistons'], 'verified': True},
        {'id': 'C9a', 'topic': 'fork travel / oil level / grade: SM 260/164/#10 vs Teknik 240/130/7.5', 'chosen': 'SM',
         'keys': ['fork:fork.stroke', 'fork:fork.oil_level', 'chassis:chassis.travel.front'], 'verified': True},
        {'id': 'C9b', 'topic': 'upper engine-mount bolt 53 (SM 1996) vs 8x55 (M1 2021)', 'chosen': '55 for the 2021-basis build; 53 noted',
         'keys': ['fasteners:fastener.engine_head_hanger_bolt', 'frame:frame.engine_mount.bolt_lengths'], 'verified': True},
        {'id': 'new-1', 'topic': 'front caliper mount bolt 8x40 (M1 2021) vs 8x41 (K6 2005, service-data)', 'chosen': '8x40',
         'keys': ['brakes:brake.front.caliper.mount_bolt'], 'verified': True},
        {'id': 'new-2', 'topic': 'total fork offset split: sheet assumed axle lead 0 (clamp offset 69 mm); brochure photo shows the '
         'axle ~35-55 mm ahead of the slider axis', 'chosen': 'axle_lead 42 +/-15, clamp_offset 27 +/-15 (sum fixed at derived 69.1)',
         'keys': ['chassis:chassis.axle_lead', 'chassis:chassis.clamp_offset'], 'verified': False},
        {'id': 'new-3', 'topic': 'shock eyes: sheet (0.55,0.79)/(0.47,0.34) +/-0.04 vs SM 5-45 sketch', 'chosen': 'superseded '
         '2026-12-16 (see new-9): frame points from the sketch scaled by the owner 113 mm rod, rod/swingarm bolt from the photos, '
         'lever by kinematics, upper eye slid along the shock line so the 454 mm shock tops out at -20 mm wheel',
         'keys': ['chassis:chassis.shock.eye_upper', 'chassis:chassis.shock.eye_lower'], 'verified': False},
        {'id': 'new-4', 'topic': 'crank centre: sheet (0.82,0.40) vs this pass', 'chosen': 'superseded 2026-12-17 (task '
         'dr-engine-exterior): CGI fit 16 +/-1 deg, crank (0.7909, 0.4293) +/-0.010 (geom_engine.py); the first pass (photo head '
         'top, tilt 3 +/-5) was 47 mm off, outside its +/-0.03', 'keys': ['chassis:engine.crank_centre', 'chassis:engine.cyl_tilt_deg'], 'verified': False},
        {'id': 'new-5', 'topic': 'fuel tank 13.0 L (SM, OM) vs 12.0 L (California E-33; BR2026 all US 2026)', 'chosen': '13.0 L for '
         'BW2; 12.0 L as a market variant', 'keys': ['intake_fuel:fuel.tank.capacity'], 'verified': True},
        {'id': 'new-6', 'topic': 'chain centre distance 642.7 (approximate formula) vs exact', 'chosen': f'exact {C_exact:.1f} taut / '
         f'{C_slack:.1f} at mid slack', 'keys': ['drivetrain:drive.countershaft_to_axle'], 'verified': True},
        # ---- 2026-12-16 follow-up / owner-measurement merge (task merge-dr650se) ----
        {'id': 'new-7', 'topic': 'fork spacing: MODELING-SHEET assumed 200 +/-20 vs owner tape 185.7 (anoninor, r/dr650, 7 5/16 in; '
         'Joerg measured 185 on the earlier 41 mm forks)', 'chosen': '185.7 +/-1.6 owner-measured (both tables)',
         'keys': ['chassis:chassis.fork_spacing', 'fork:fork.spacing'], 'verified': False,
         'consequence': 'geom.front_fork.lug_inner_lat (params/geom_front_wheel.py) 70 -> 62.85; front-wheel GLB built with 70 is stale'},
        {'id': 'new-8', 'topic': 'swingarm pivot / length: research photo key (529,441) -> 542 +/-15 (brochure, tyre-fit axles) vs '
         'owner 553 (medium)', 'chosen': f'pivot re-read on the 2027 CGI + 2026 brochure with hub-centre calibration -> '
         f'({pvx}, {pvy}) +/-8, length {sa_len_mm:.1f}; owner 553 within tolerance (S1)', 'keys': ['chassis:chassis.swingarm.pivot',
         'chassis:chassis.swingarm.length', 'swingarm:swingarm.length'], 'verified': False},
        {'id': 'new-9', 'topic': 'shock eye-to-eye: Teknik stock data 456 vs owner tape 454 (upper clevis hole) / 440 (lower)',
         'chosen': '454 owner-measured for the standard bike (Teknik does not name the hole; residual 2 mm), 440 for the low-seat '
                   'option; lower mount is a clevis (SM 5-56); 1990-95 DR650 shocks (~385 mm) are a different part - never use',
         'keys': ['chassis:chassis.shock.eye_to_eye', 'shock_linkage:shock.eye_to_eye', 'shock_linkage:shock.eye_to_eye.low_hole'],
         'verified': False},
        {'id': 'new-10', 'topic': 'BergDonk "axle CL to steering-head CL 60 mm" vs SM-derived total offset 69.1', 'chosen': 'not '
         'adopted (direction undefined, medium confidence, contradicts SM trail/caster/tyre radius); clamp/lead split stays 27/42 +/-15',
         'keys': ['chassis:chassis.clamp_offset', 'chassis:chassis.axle_lead'], 'verified': False},
        {'id': 'new-11', 'topic': 'piston compression height: estimated 38 +/-5 vs Woessner 8591 28.70', 'chosen': '28.70 '
         'aftermarket-spec; crank-centre construction updated (crank 9 mm higher, inside its +/-30)',
         'keys': ['engine_internals:engine.piston.compression_height', 'chassis:engine.crank_centre'], 'verified': True},
        {'id': 'new-12', 'topic': 'rear leverage: 260 / 123 = 2.11 assumed the full stroke is used', 'chosen': 'kinematic value from '
         'the hard points; the owner 70 mm shaft-to-bumper figure means the last part of the 260 mm travel is on the bump rubber (S7/S8)',
         'keys': ['shock_linkage:linkage.leverage_mean'], 'verified': False},
        {'id': 'rejected-2026-12-16', 'topic': 'not adopted from the follow-up', 'chosen': 'Teknik fork travel 240 (C9a, SM 260 kept); '
         'Stopp rear disc 4 mm (OEM 4.5 kept); DRRiders 453/455 shock snippets (unverifiable; the 454 tape is used instead); '
         'Cross-Center 50-0298 front set (wrong part); task text stroke 80 (SM 82)', 'keys': [], 'verified': True},
    ],
    'openAfterFollowup': ['conrod centre distance (engine.rod_cc stays 136 +/-8 E)', 'cylinder tilt', 'stock triple-clamp offset '
                          '(only the 69.1 total is sourced)', 'exhaust header OD (sellers say 38 / 1.5 in, medium -> 38.1 +/-2.5 E; '
                          'no caliper reading)',
                          'shock upper-eye position (hidden on both photos)', 'unladen static sag (20 +/-10 E)'],
    'notForThisBike': ['C1-C7, C10-C12 concern XR650R, XR650L, XT600 or NX650'],
    'contractNote': 'src/core/bike-model.js comments say crank angle 0 = TDC compression, but the default timing (ivo -10, ivc 220, '
                    'evo 500, evc 730) and the lift() window maths treat 0 as the overlap TDC at the start of the intake stroke. '
                    'geometry.js follows the code (pose) convention; both are given in provenance.',
}

# ==============================================================================================
# write files
# ==============================================================================================
def write_json(name, obj):
    with open(os.path.join(OUT, name), 'w') as f:
        json.dump(obj, f, indent=1, ensure_ascii=False)
        f.write('\n')


def build_outputs():
    for asm, params in TABLES.items():
        write_json(f'{asm}.json', {'meta': META[asm], 'params': params})
    km = {'meta': {'bike': BIKE, 'generated': GENERATED,
                   'note': 'canonical key -> source entry ids. dim:<key> = research/dr650se/dimensions.json entries[].key; '
                           'sd:<section>/<i> = research/dr650se/service-data.json sections.<section>[i]; img:<file>@px(..) = '
                           'pixel measurement made by build_params.py. mode: direct (copied), derived (computed), estimated.'},
          'map': {k: {'assemblies': v['assemblies'], 'mode': v['mode'], 'ids': v['ids']} for k, v in sorted(USED.items())}}
    write_json('keymap.json', km)
    write_json('decisions.json', DECISIONS)
    write_geometry_js()


def write_geometry_js():
    T = TABLES['chassis']
    EI = TABLES['engine_internals']

    def g(key):
        return T[key]

    def prov(key, asm='chassis', **extra):
        r = TABLES[asm][key]
        o = {'param': f'{asm}:{key}', 'tag': r['tag'], 'tol': r.get('tol'), 'verified': r['verified'],
             'source': r['source'].get('doc'), 'ids': r['source'].get('ids', [])}
        o.update(extra)
        return o

    seat = g('rider.seat_h_point')['value']
    geometry = {
        'wheelbase': g('vehicle.wheelbase')['value'],
        'frontWheelRadius': g('wheel.front.radius')['value'],
        'rearWheelRadius': g('wheel.rear.radius')['value'],
        'frontAxle': g('chassis.front_axle')['value'],
        'rearAxle': g('chassis.rear_axle')['value'],
        'swingarmPivot': g('chassis.swingarm.pivot')['value'],
        'rakeDeg': g('chassis.caster_deg')['value'],
        'trail': g('chassis.trail')['value'],
        'frontTravel': g('chassis.travel.front')['value'],
        'rearTravel': g('chassis.travel.rear')['value'],
        'seat': seat,
        'footpeg': g('rider.footpeg')['value'],
        'grip': g('rider.grip')['value'],
        'headlight': g('lights.headlight')['value'],
        'tailLight': g('lights.tail')['value'],
        'exhaustOutlet': g('exhaust.outlet')['value'],
        'massKg': g('vehicle.mass_curb')['value'],
        'comHeight': g('vehicle.com_height')['value'],
    }
    gp = {'wheelbase': prov('vehicle.wheelbase'), 'frontWheelRadius': prov('wheel.front.radius'),
          'rearWheelRadius': prov('wheel.rear.radius'), 'frontAxle': prov('chassis.front_axle'), 'rearAxle': prov('chassis.rear_axle'),
          'swingarmPivot': prov('chassis.swingarm.pivot'), 'rakeDeg': prov('chassis.caster_deg'), 'trail': prov('chassis.trail'),
          'frontTravel': prov('chassis.travel.front'), 'rearTravel': prov('chassis.travel.rear'),
          'seat': prov('rider.seat_h_point', meaning='rider hip point'), 'footpeg': prov('rider.footpeg', meaning='RIGHT peg'),
          'grip': prov('rider.grip', meaning='RIGHT grip end'), 'headlight': prov('lights.headlight'), 'tailLight': prov('lights.tail'),
          'exhaustOutlet': prov('exhaust.outlet'), 'massKg': prov('vehicle.mass_curb', meaning='curb (wet) mass 166 kg'),
          'comHeight': prov('vehicle.com_height')}
    tilt_ = T['engine.cyl_tilt_deg']['value']
    ivo, ivc, evo, evc = (EI['engine.timing.ivo_btdc']['value'], EI['engine.timing.ivc_abdc']['value'],
                          EI['engine.timing.evo_bbdc']['value'], EI['engine.timing.evc_atdc']['value'])
    engine = {
        'crankCenter': T['engine.crank_centre']['value'],
        'cylinderAxis': T['engine.cylinder_axis']['value'],
        'cylinderTiltDeg': tilt_,
        'bore': EI['engine.bore']['value'] / 1000,
        'stroke': EI['engine.stroke']['value'] / 1000,
        'rodLength': EI['engine.rod_cc']['value'] / 1000,
        'pinDia': EI['engine.piston.pin_dia']['value'] / 1000,
        'valveLiftIn': EI['engine.valve.intake.lift']['value'] / 1000,
        'valveLiftEx': EI['engine.valve.exhaust.lift']['value'] / 1000,
        'ivo': -ivo, 'ivc': 180 + ivc, 'evo': 540 - evo, 'evc': 720 + evc,
    }
    ep = {'crankCenter': prov('engine.crank_centre', space='bike root (= engine group space when the engine group is untransformed)'),
          'cylinderAxis': prov('engine.cylinder_axis'), 'cylinderTiltDeg': prov('engine.cyl_tilt_deg'),
          'bore': prov('engine.bore', 'engine_internals'), 'stroke': prov('engine.stroke', 'engine_internals'),
          'rodLength': prov('engine.rod_cc', 'engine_internals'), 'pinDia': prov('engine.piston.pin_dia', 'engine_internals'),
          'valveLiftIn': prov('engine.valve.intake.lift', 'engine_internals'),
          'valveLiftEx': prov('engine.valve.exhaust.lift', 'engine_internals'),
          'timing': {'convention': 'BikeModel._poseEngine code: 0 = TDC at the start of the intake stroke (overlap TDC); '
                                   'intake 0-180, compression 180-360, power 360-540, exhaust 540-720 (crank deg). '
                                   'Source values: IVO %d BTDC, IVC %d ABDC, EVO %d BBDC, EVC %d ATDC.' % (ivo, ivc, evo, evc),
                     **prov('engine.timing.ivo_btdc', 'engine_internals')}}
    hard = {k: T[k]['value'] for k in ['chassis.steering_axis.ground_point', 'chassis.steering_axis.direction', 'chassis.head.top',
                                       'chassis.head.bottom', 'chassis.fork_tube_top', 'chassis.fork_offset_total', 'chassis.clamp_offset',
                                       'chassis.axle_lead', 'chassis.fork_spacing', 'chassis.swingarm.length', 'chassis.shock.eye_upper',
                                       'chassis.shock.eye_lower', 'chassis.shock.eye_to_eye', 'chassis.shock.length_static',
                                       'chassis.rear_sag.static', 'chassis.rear_sag.rider', 'drive.countershaft', 'drive.chain_line_z',
                                       'rider.seat_low_point', 'bodywork.tank_cap_top']}
    hard['linkage'] = {k.split('.', 1)[1]: TABLES['shock_linkage'][k]['value'] for k in
                       ['linkage.lever_frame_pivot', 'linkage.lever_rod_pivot', 'linkage.rod_swingarm_pivot', 'linkage.shock_lower']}
    hard['layout'] = {k.split('.')[-1]: T[k]['value'] for k in T if k.startswith('layout.side.')}
    hard['variants'] = {'lowSeat': {'wheelbase': T['vehicle.wheelbase.low_seat']['value'], 'seatDrop': 0.040, 'groundClearance': 0.225,
                                    'frontTravel': 0.220, 'rearTravel': 0.220,
                                    'shockEyeToEye': TABLES['shock_linkage']['shock.eye_to_eye.low_hole']['value'] / 1000,
                                    'src': 'SM 1-7/1-8, 5-47, 5-56; shock lower clevis hole 440 mm (owner tape, DRRiders 2026)'}}
    js = ['// GENERATED by tools/asset-pipeline/params/dr650se/build_params.py - do not edit by hand.',
          '// Suzuki DR650SE / DR650S sourced geometry for the BikeModel contract (src/core/bike-model.js).',
          '// Units: metres / degrees / kg. Frame: +X forward, +Y up, +Z rider right, rear axle x = 0, ground y = 0.',
          '// Points are plain [x, y, z] arrays: convert with new THREE.Vector3(...p) when assigning to model.geometry.',
          '// Every value has a provenance entry (tag, tol, source ids) -> see params/dr650se/*.json for the full records.',
          '// Usage:  import dr from "../../tools/asset-pipeline/params/dr650se/geometry.js";',
          '//         for (const [k, v] of Object.entries(dr.geometry)) model.geometry[k] = Array.isArray(v) ? new THREE.Vector3(...v) : v;',
          '',
          'export const geometry = ' + json.dumps(geometry, indent=2) + ';',
          '',
          'export const engineParams = ' + json.dumps(engine, indent=2) + ';',
          '',
          '/** extra hard points for generators / rigs (not part of the BikeModel.geometry contract) */',
          'export const hardPoints = ' + json.dumps(hard, indent=2) + ';',
          '',
          'export const provenance = ' + json.dumps({'geometry': gp, 'engineParams': ep}, indent=2) + ';',
          '',
          'export default { id: "dr650se", geometry, engineParams, hardPoints, provenance };', '']
    with open(os.path.join(OUT, 'geometry.js'), 'w') as f:
        f.write('\n'.join(js))


# ==============================================================================================
# validation
# ==============================================================================================
REQUIRED = ['vehicle.wheelbase', 'vehicle.length', 'vehicle.width', 'vehicle.height', 'chassis.caster_deg', 'chassis.trail',
            'chassis.fork_offset_total', 'chassis.clamp_offset', 'chassis.fork_spacing', 'chassis.head.top', 'chassis.head.bottom',
            'chassis.swingarm.pivot', 'chassis.swingarm.length', 'chassis.shock.eye_upper', 'chassis.shock.eye_lower',
            'chassis.shock.eye_to_eye', 'engine.crank_centre', 'engine.cyl_tilt_deg', 'engine.bore', 'engine.stroke', 'engine.rod_cc',
            'drive.countershaft', 'drive.sprocket.front.teeth', 'drive.sprocket.rear.teeth', 'drive.chain.pitch', 'drive.chain.links',
            'wheel.front.tyre.od', 'wheel.rear.tyre.od'] + \
           [f'wheel.{s}.{k}' for s in ('front', 'rear') for k in ('rim.bead_seat_dia', 'rim.width', 'spokes', 'hub_to_rim_offset')] + \
           [f'brake.{s}.disc.{k}' for s in ('front', 'rear') for k in ('od', 'id', 'thk', 'bolts', 'bolt_pcd')] + \
           ['rider.seat_low_point', 'rider.footpeg', 'rider.grip'] + \
           [f'layout.side.{k}' for k in ('chain', 'disc_front', 'disc_rear', 'exhaust')]
ASSEMBLIES = ['chassis', 'front_wheel', 'rear_wheel', 'brakes', 'fork', 'triple_clamp', 'swingarm', 'shock_linkage', 'frame',
              'engine_exterior', 'engine_internals', 'drivetrain', 'intake_fuel', 'exhaust', 'bodywork', 'electrical', 'controls', 'fasteners']


def validate():
    fails, n = [], 0
    tabs = {}
    for a in ASSEMBLIES:
        path = os.path.join(OUT, f'{a}.json')
        if not os.path.exists(path):
            fails.append(f'missing table {a}.json')
            continue
        tabs[a] = json.load(open(path))['params']
    allkeys = {k: a for a, t in tabs.items() for k in t}
    for k in REQUIRED:
        if k not in allkeys:
            fails.append(f'required hard-point key missing: {k}')
    km = json.load(open(os.path.join(OUT, 'keymap.json')))['map']
    for a, t in tabs.items():
        for k, r in t.items():
            n += 1
            for f in ('value', 'unit', 'tag', 'source', 'verified'):
                if f not in r:
                    fails.append(f'{a}:{k} lacks {f}')
            if r.get('tag') not in TAGS:
                fails.append(f'{a}:{k} bad tag {r.get("tag")}')
            if r.get('tag') == 'estimated' and r.get('tol') is None:
                fails.append(f'{a}:{k} estimated without tol')
            if r.get('tag') == 'owner-measured' and r.get('tol') is None:
                fails.append(f'{a}:{k} owner-measured without tol')
            if r.get('tag') == 'estimated' and r.get('verified'):
                fails.append(f'{a}:{k} estimated but verified')
            if r.get('tag') == 'derived' and not (r.get('formula') or r['source'].get('ids') or r['source'].get('note')):
                fails.append(f'{a}:{k} derived without formula/inputs')
            if not isinstance(r.get('source'), dict) or not r['source'].get('doc'):
                fails.append(f'{a}:{k} source lacks doc')
            if k not in km:
                fails.append(f'{a}:{k} not in keymap')
            for i in r['source'].get('ids', []):
                if i.startswith('dim:') and i[4:] not in DIM:
                    fails.append(f'{a}:{k} unknown id {i}')
                if i.startswith('fu:') and i[3:] not in FU:
                    fails.append(f'{a}:{k} unknown id {i}')
                if i.startswith('sd:'):
                    sec, idx = i[3:].split('/')
                    if sec not in SDATA['sections'] or int(idx) >= len(SDATA['sections'][sec]):
                        fails.append(f'{a}:{k} unknown id {i}')
            # a research entry with verified:false may only feed a non-estimated record when flagged verified:false too
            for i in r['source'].get('ids', []):
                if i.startswith('dim:') and DIM[i[4:]].get('verified') is False and r.get('tag') != 'estimated' and r.get('verified'):
                    fails.append(f'{a}:{k} uses verified:false input {i} without override')
    cc = json.load(open(os.path.join(OUT, 'chassis.json')))['meta']['crossChecks']
    for c in cc:
        if not c['pass']:
            fails.append(f'cross-check failed: {c["check"]} residual {c["residual"]}')
    return n, fails, cc


if __name__ == '__main__':
    if '--check-only' not in sys.argv:
        build_outputs()
    n, fails, cc = validate()
    print(f'params-dr650se: {len(TABLES)} tables, {n} records, {len(USED)} keymap keys')
    for c in cc:
        print(('PASS ' if c['pass'] else 'FAIL ') + f'{c["check"]}: model {c["model"]} ref {c["reference"]} '
              f'residual {c["residual"]} (tol {c["tolerance"]})')
    tags = {}
    for t in TABLES.values():
        for r in t.values():
            tags[r['tag']] = tags.get(r['tag'], 0) + 1
    print('tags:', tags)
    if fails:
        print('VALIDATION FAILED:')
        for f in fails:
            print('  -', f)
        sys.exit(1)
    print('VALIDATION OK: all required hard-point keys present; every estimated value has tol; derived checks within tolerance')
