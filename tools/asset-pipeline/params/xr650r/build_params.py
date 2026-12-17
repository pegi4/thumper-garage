#!/usr/bin/env python3
"""Build the XR650R parameter tables (MODELING-PLAN stage 0.3).

Reads   research/xr650r/dimensions.json, research/xr650r/service-data.json, research/xr650r/data/layout.json,
        research/xr650r/data/followup.json (follow-up merge: aftermarket-spec / owner-measured values)
Writes  tools/asset-pipeline/params/xr650r/{sources,keymap,<assembly>}.json and geometry.js

Run:    python3 -I tools/asset-pipeline/params/xr650r/build_params.py
Check:  python3 -I tools/asset-pipeline/params/xr650r/validate_params.py

Every value is pulled from its research entry by key (nothing is retyped), or computed here from
other parameters (tag "derived", with the formula and the input keys), or is an explicit estimate
(tag "estimated", with a tolerance and the reasoning). Units: hard points and lengths in chassis.json
are metres in project coordinates (+X forward, +Y up, +Z rider's right, rear axle x = 0, ground y = 0);
part dimensions elsewhere are millimetres unless the record says otherwise.

Record format:
  { value, unit, tag, source, tol?, verified, min?, max?, limit?, formula?, inputs?, alt?, appliesTo?,
    partNo?, note? }
  tag    oem-manual | oem-brochure | aftermarket-spec | owner-measured | derived | estimated
  tol    same unit as value; scalar or [tx, ty, tz] for points; mandatory for estimated values
  source {doc, page?, entry?, url?, note?} or a list of those; doc ids are listed in sources.json
"""
import json
import math
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
RES = os.path.join(ROOT, 'research', 'xr650r')
BIKE = 'xr650r'
GENERATED_BY = 'tools/asset-pipeline/params/xr650r/build_params.py (params-xr650r + merge-xr650r follow-up, 2026-12-16)'
BASELINE = ('USA/Canada 2005-07 (OM 2007 31MBN670): 80/100-21 + 110/100-18 tyres, wheelbase 1475, '
            'caster 27deg47min, trail 111, 14/48 sprockets. ED/DK/U values are kept as alt/appliesTo.')

DIMS_RAW = json.load(open(os.path.join(RES, 'dimensions.json'), encoding='utf-8'))
DIMS = {e['key']: e for e in DIMS_RAW['entries']}
SVC = json.load(open(os.path.join(RES, 'service-data.json'), encoding='utf-8'))['sections']
LAYOUT = json.load(open(os.path.join(RES, 'data', 'layout.json'), encoding='utf-8'))
# follow-up research merge (2026-12-16): FOLLOWUP.md / OWNER-MEASUREMENTS.md values, evaluated one by one;
# dimensions.json itself is left untouched (its retired *_est keys are listed in followup.json "retired").
FUP_RAW = json.load(open(os.path.join(RES, 'data', 'followup.json'), encoding='utf-8'))
FUP = {e['key']: e for e in FUP_RAW['entries']}

# ── source registry ──────────────────────────────────────────────────────────────────────────────
SOURCES = {
    'SM-2000-ED': {'title': 'Honda XR650R Service Manual, types ED/U/DK, Feb 2000', 'nature': 'oem-manual',
                   'url': 'https://www.cyclechaos.com/images/3/30/Honda_XR650R_service_manual.pdf',
                   'localPath': 'research/xr650r/raw/cyclechaos-sm/Honda_XR650R_service_manual.pdf'},
    'OM-2005': {'title': '2005 Honda XR650R Owner\'s Manual 31MBN650 (USA/CA)', 'nature': 'oem-manual',
                'url': 'https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2005/2005_XR650R.pdf',
                'localPath': 'research/xr650r/raw/honda-owners-om-2005/2005_XR650R.pdf'},
    'OM-2007': {'title': '2007 Honda XR650R Owner\'s Manual 31MBN670 (USA/CA)', 'nature': 'oem-manual',
                'url': 'https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2007/2007_XR650R.pdf',
                'localPath': 'research/xr650r/raw/honda-owners-om-2007/2007_XR650R.pdf'},
    'OM-2007-ART': {'title': 'OM 2007 p.56 (RIGHT side) / p.57 (LEFT side) line art, scaled by wheelbase 1475 mm, '
                             'heights x0.975 (MODELING-SHEET.md section 2); ILL readings +/-25-40 mm',
                    'nature': 'oem-manual',
                    'localPath': 'research/xr650r/pages/om2007_p065_LH_400dpi.png (p.56 = RIGHT side), '
                                 'research/xr650r/pages/om2007_p066_RH_400dpi.png (p.57 = LEFT side)',
                    'tools': 'research/xr650r/verify/om_lh_px_to_mm.py, om_rh_px_to_mm.py, circle_fit.py'},
    'HN-2004-SPEC': {'title': 'American Honda 2004 XR650R specifications press release', 'nature': 'oem-brochure',
                     'url': 'https://hondanews.com/en-US/powersports/releases/release-a7ce51a7682d3f2ab47fbb004c34c554-2004-honda-xr650r-specifications'},
    'HN-2005-SPEC': {'title': 'American Honda 2005 XR650R specifications press release', 'nature': 'oem-brochure',
                     'url': 'https://hondanews.com/en-US/releases/release-830e7f8b6c3ae5cc542e50004c34c3f1-2005-honda-xr650r-specifications'},
    'HN-2006-FB': {'title': 'American Honda 2006 XR650R features & benefits release', 'nature': 'oem-brochure',
                   'url': 'https://hondanews.com/en-US/releases/release-e7a5bf17005e902bb7dcd3004c34c203-2006-honda-xr650r-features-benefits'},
    'FICHE-AU-2004': {'title': 'Honda parts catalogue XR650R 2004 Australia (Sun City fiche; size in part name)',
                      'nature': 'dealer-fiche',
                      'url': 'https://shop.suncitymotorcycles.com.au/partFinder/fiche/honda-motorcycles/2004/xr650r/',
                      'localPath': 'research/xr650r/parts.json, research/xr650r/fiche/'},
    'FICHE-USA-2004': {'title': 'Honda parts catalogue XR650R USA (partscatalog.eu)', 'nature': 'dealer-fiche',
                       'url': 'https://partscatalog.eu/en/honda/oem/motorcycle-parts/xr650r-2004-4-usa'},
    'FICHE-CMSNL-2004-ED': {'title': 'Honda parts catalogue XR650R 2004 ED (CMSNL)', 'nature': 'dealer-fiche',
                            'url': 'https://www.cmsnl.com/honda-xr650r-2004-4-european-direct-sales_model6946/partslist/'},
    'JT': {'title': 'JT Sprockets catalogue drawings JTF1307 / JTR210', 'nature': 'aftermarket-spec',
           'url': 'https://www.jtsprockets.com/catalogue/model/s1131'},
    'WEB-OFFROAD-2000': {'title': 'Off-Road.com 2000 Honda launch article (search snippet only)', 'nature': 'secondary',
                         'url': 'https://off-road.com/dirtbike/2000-honda-offroad-motorcycles-22438.html'},
    'STD': {'title': 'Standard dimensions: ISO 15 bearing tables, ISO 606/ANSI B29.1 roller chain (#520 = 5/8 in '
                     'pitch, 1/4 in inner width, 0.400 in roller), ETRTO/ISO nominal tyre and rim sizes',
            'nature': 'secondary'},
    'DER': {'title': 'computed in build_params.py from other parameters (formula and inputs on each record)',
            'nature': 'secondary'},
    'EST': {'title': 'engineering estimate made for modelling; reasoning on each record; replace when a source appears',
            'nature': 'secondary'},
    'SPECS-JS': {'title': 'src/data/specs.js (specs agent); listed there under "estimated"', 'nature': 'secondary',
                 'localPath': 'src/data/specs.js'},
}

for _d, _s in FUP_RAW['sources'].items():
    assert _d not in SOURCES, _d
    SOURCES[_d] = _s

URL2DOC = {
    'cyclechaos.com': 'SM-2000-ED', '2007_XR650R.pdf': 'OM-2007', '2005_XR650R.pdf': 'OM-2005',
    'a7ce51a7682d3f2ab47fbb004c34c554': 'HN-2004-SPEC', 'e7a5bf17005e902bb7dcd3004c34c203': 'HN-2006-FB',
    'suncitymotorcycles': 'FICHE-AU-2004', 'partscatalog.eu': 'FICHE-USA-2004', 'jtsprockets': 'JT',
}


def _doc_for_url(url):
    if not url:
        return None
    for frag, doc in URL2DOC.items():
        if frag in url:
            return doc
    return None


def _page_from_note(note):
    m = re.search(r'\bp\.\s*([0-9]+(?:-[0-9]+)?)', note or '')
    return m.group(1) if m else None


def dsrc(key, note=None):
    """Source record for a dimensions.json entry."""
    e = DIMS[key]
    s = e.get('source') or {}
    doc = _doc_for_url(s.get('url'))
    if doc is None:
        doc = {'derived': 'DER', 'estimated': 'OM-2007-ART'}.get(s.get('type'), 'EST')
        if s.get('type') == 'estimated' and 'om2007' not in (s.get('note') or ''):
            doc = 'EST'
    out = {'doc': doc, 'entry': 'dimensions.json#' + key}
    pg = _page_from_note(s.get('note'))
    if pg:
        out['page'] = pg
    if doc in ('FICHE-AU-2004', 'FICHE-USA-2004', 'JT') and s.get('url'):
        out['url'] = s['url']
    if note:
        out['note'] = note
    return out


def fsrc(key, note=None):
    """Source record for a research/xr650r/data/followup.json entry (follow-up merge)."""
    e = FUP[key]
    out = {'doc': e['doc'], 'entry': 'followup.json#' + key, 'verdict': e['verdict']}
    if e.get('checkedRaw'):
        out['quote'] = e['checkedRaw']
    if note:
        out['note'] = note
    return out


def falt(key, scale=1.0):
    """alt list of a followup entry (other sources for the same quantity)."""
    out = []
    for a in FUP[key].get('alt', []) or []:
        v = a['value'] * scale if isinstance(a['value'], (int, float)) else a['value']
        rec = {'value': v, 'source': {'doc': a['doc'], 'entry': 'followup.json#' + key}}
        if a.get('note'):
            rec['note'] = a['note']
        out.append(rec)
    return out or None


def ssrc(sec, idx, must, note=None):
    """Source record for a service-data.json row; `must` guards against index drift."""
    r = SVC[sec][idx]
    assert must.lower() in (r.get('item') or '').lower(), (sec, idx, must, r.get('item'))
    s = r.get('source') or {}
    out = {'doc': s.get('doc'), 'entry': f'service-data.json#sections.{sec}[{idx}]', 'item': r['item']}
    if s.get('page'):
        out['page'] = str(s['page'])
    if r.get('applies_to'):
        out['appliesTo'] = r['applies_to']
    if note:
        out['note'] = note
    return out


def svc_row(sec, idx):
    return SVC[sec][idx]


def dverified(key):
    return DIMS[key].get('verified') is True


def dtag(key):
    return DIMS[key]['source']['type']


def num(v):
    return float(v) if isinstance(v, (int, float)) else None


def rng(text):
    """'26.900-26.950' -> (min, max, mid)."""
    a, b = re.findall(r'[0-9]+(?:\.[0-9]+)?', str(text))[:2]
    a, b = float(a), float(b)
    return a, b, round((a + b) / 2, 6)


def nums(text):
    return [float(x) for x in re.findall(r'[0-9]+(?:\.[0-9]+)?', str(text))]


# ── tables ───────────────────────────────────────────────────────────────────────────────────────
TABLES = {}
OWNER = {}   # canonical key -> table name
ASSEMBLY_META = {
    'chassis': ('Hard-point skeleton (MODELING-PLAN 5.2 step 1)', 'F-26 frame + OM 2007 p.56/57 art'),
    'front_wheel': ('Front wheel: rim, hub, spokes, tyre, axle (step 2)', 'F-10'),
    'rear_wheel': ('Rear wheel: rim, hub, spokes, tyre, axle (step 3)', 'F-13'),
    'brakes': ('Discs, calipers, master cylinders (steps 2-3)', 'F-4-1, F-9-1, F-10, F-11, F-12, F-13'),
    'fork': ('Front fork (step 4)', 'F-8'),
    'triple_clamp': ('Top bridge, steering stem, head bearings (step 4)', 'F-5, F-6'),
    'swingarm': ('Swingarm, pivot, chain guides (step 5)', 'F-20'),
    'shock_linkage': ('Rear shock and Pro-Link linkage (step 5)', 'F-21'),
    'frame': ('Aluminium frame, oil tank in down tube, subframe, engine hangers, skid plate (step 6)', 'F-26'),
    'engine_exterior': ('Crankcase, covers, cylinder, head, envelope (step 7)', 'E-1, E-2, E-5, E-6, E-10, E-12'),
    'engine_internals': ('Crank, rod, piston, valves, cams, gearbox, clutch, kick, oil pump (step 8)',
                         'E-3, E-4, E-7, E-8, E-11, E-13, E-14, E-15, E-16'),
    'cooling': ('Radiators, water pump, thermostat (XR650R-specific, with step 7)', 'E-9, F-27'),
    'drivetrain': ('Sprockets, chain, chain line (step 9)', 'E-14 (drive sprocket), F-13 (driven), F-20'),
    'intake_fuel': ('Carburettor, air cleaner, fuel tank system (step 10)', 'E-17, F-14, F-16'),
    'exhaust': ('Head pipes, muffler, spark arrester (step 11)', 'F-17'),
    'bodywork': ('Tank, seat, shrouds, side covers, fenders, plates: envelopes (step 12)',
                 'F-7, F-14, F-15, F-22-1'),
    'electrical': ('Lighting, ignition, charging (step 13)', 'E-11, F-1-1, F-2-1, F-23-1, F-24-1, F-25-1'),
    'controls': ('Handlebar, levers, pedals, footpegs, stand (step 13)', 'F-3-1, F-5, F-18, F-19'),
    'fasteners': ('Thread sizes, lengths and torques (step 15)', 'SM 1-12..1-15 + fiche part names'),
}
for t in ASSEMBLY_META:
    TABLES[t] = {}
GAPS = {t: [] for t in TABLES}
CHECKS = []


def P(table, key, value, unit, tag, source, tol=None, verified=None, **kw):
    assert key not in OWNER, f'duplicate canonical key {key}'
    assert tag in ('oem-manual', 'oem-brochure', 'aftermarket-spec', 'owner-measured', 'derived', 'estimated'), tag
    if tag == 'estimated':
        assert tol is not None, f'{key}: estimated needs tol'
    rec = {'value': value, 'unit': unit, 'tag': tag, 'source': source}
    if tol is not None:
        rec['tol'] = tol
    if verified is None:
        verified = False
    rec['verified'] = bool(verified)
    for k, v in kw.items():
        if v is not None:
            rec[k] = v
    TABLES[table][key] = rec
    OWNER[key] = table
    return rec


def D(table, key, dimkey, unit=None, value=None, tag=None, note=None, **kw):
    """Parameter straight from a dimensions.json entry."""
    e = DIMS[dimkey]
    v = e['value'] if value is None else value
    extra = {}
    if isinstance(e.get('value'), str) and value is None and re.fullmatch(r'\s*[0-9.]+\s*-\s*[0-9.]+\s*', e['value']):
        mn, mx, mid = rng(e['value'])
        v = mid
        extra.update(min=mn, max=mx)
    if 'serviceLimit' in e:
        extra['limit'] = e['serviceLimit']
    if 'partNo' in e:
        extra['partNo'] = e['partNo']
    if 'qty' in e and 'qty' not in kw:
        extra['qty'] = e['qty']
    if 'appliesTo' in e and 'appliesTo' not in kw:
        extra['appliesTo'] = e['appliesTo']
    extra.update(kw)
    if (tag or dtag(dimkey)) == 'derived' and 'formula' not in extra:
        extra['formula'] = (e.get('source') or {}).get('note')
        extra.setdefault('inputs', [])
    return P(table, key, v, unit or e.get('unit'), tag or dtag(dimkey), dsrc(dimkey, note),
             verified=dverified(dimkey), **extra)


def FU(table, key, fkey, unit=None, value=None, tag=None, note=None, srcnote=None, scale=1.0, **kw):
    """Parameter from a followup.json entry; tag = nature of its source (aftermarket-spec / owner-measured)."""
    e = FUP[fkey]
    v = e['value'] if value is None else value
    t = tag or SOURCES[e['doc']]['nature']
    kw.setdefault('alt', falt(fkey, scale))
    parts = [p for p in (e.get('note'), note) if p]
    return P(table, key, v, unit or e.get('unit'), t, fsrc(fkey, srcnote), verified=e.get('verified') is True,
             note=' '.join(parts) or None, **kw)


def S(table, key, sec, idx, must, unit=None, value=None, tag=None, note=None, **kw):
    """Parameter from a service-data.json row (standard value preferred; limit kept as metadata)."""
    r = svc_row(sec, idx)
    extra = {}
    v = value
    if v is None:
        if r.get('standard') not in (None, ''):
            st = r['standard']
            if isinstance(st, str) and '-' in st:
                mn, mx, v = rng(st)
                extra.update(min=mn, max=mx)
            else:
                v = float(st)
        else:
            v = r.get('value')
    if r.get('service_limit') not in (None, ''):
        extra['limit'] = r['service_limit']
        if v is None:  # the manual prints only a service limit: use it as the modelling value
            v = r['service_limit']
            extra['valueIs'] = 'service limit (no standard value printed)'
    extra.update(kw)
    return P(table, key, v, unit or r.get('unit'), tag or r.get('nature'), ssrc(sec, idx, must, note),
             verified=r.get('verified') is True, **extra)


def get(key):
    return TABLES[OWNER[key]][key]['value']


def DER(table, key, value, unit, formula, inputs, tol=None, note=None, **kw):
    ver = all(TABLES[OWNER[i]][i]['verified'] for i in inputs) and all(
        TABLES[OWNER[i]][i]['tag'] != 'estimated' for i in inputs)
    return P(table, key, value, unit, 'derived', {'doc': 'DER', 'formula': formula, 'inputs': inputs},
             tol=tol, verified=ver, formula=formula, inputs=inputs, note=note, **kw)


def EST(table, key, value, unit, tol, why, doc='EST', page=None, entry=None, **kw):
    src = {'doc': doc, 'note': why}
    if page:
        src['page'] = page
    if entry:
        src['entry'] = entry
    return P(table, key, value, unit, 'estimated', src, tol=tol, verified=False, **kw)


def ILL(table, key, dimkey_or_none, xy_mm, z, unit_tol, why, z_tol=None, tag_y=None, **kw):
    """Point read from the OM line art (estimated). xy_mm already y-corrected (x0.975)."""
    x, y = xy_mm
    tol = [unit_tol, unit_tol, z_tol if z_tol is not None else 0.0005]
    src = {'doc': 'OM-2007-ART', 'note': why}
    if dimkey_or_none:
        src['entry'] = 'dimensions.json#' + dimkey_or_none
    return P(table, key, [round(x / 1000, 4), round(y / 1000, 4), z], 'm', 'estimated', src, tol=tol,
             verified=False, **kw)


def r4(v):
    return round(v, 4)


def r6(v):
    return round(v, 6)


def deg(dms_str):
    m = re.findall(r'[0-9]+', dms_str)
    return int(m[0]) + int(m[1]) / 60


# ═════════════════════════════════════ CHASSIS (hard points) ═════════════════════════════════════
C = 'chassis'
# vehicle-level OEM figures (US baseline)
D(C, 'vehicle.wheelbase', 'vehicle.wheelbase_us', unit='mm', tol=1.0,
  alt=[{'value': 1485, 'appliesTo': 'ED/DK', 'source': dsrc('vehicle.wheelbase_ed')},
       {'value': 1490, 'appliesTo': 'U (Australia, 15/41, 108 links)', 'source': dsrc('vehicle.wheelbase_u')},
       {'value': round(58.3 * 25.4, 1), 'appliesTo': 'US press 58.3 in (rounding +/-1.3 mm)',
        'source': dsrc('vehicle.wheelbase_us_press')}],
  note='C4: market-dependent. Modelling baseline US 1475 (horizontal distance between axle centres).')
D(C, 'vehicle.length', 'vehicle.overall_length_us', unit='mm', tol=1.0,
  alt=[{'value': 2255, 'appliesTo': 'ED/DK/U', 'source': dsrc('vehicle.overall_length')}])
D(C, 'vehicle.width', 'vehicle.overall_width', unit='mm', tol=1.0, note='at the handguards (OM/SM)')
D(C, 'vehicle.height', 'vehicle.overall_height_us', unit='mm', tol=1.0,
  alt=[{'value': 1245, 'appliesTo': 'ED/DK/U', 'source': dsrc('vehicle.overall_height')}])
P(C, 'vehicle.seat_height', round(36.8 * 25.4, 1), 'mm', 'oem-brochure',
  dsrc('vehicle.seat_height_us', '36.8 in x 25.4'), tol=1.3, verified=dverified('vehicle.seat_height_us'),
  alt=[{'value': 939, 'appliesTo': 'ED/DK/U', 'source': dsrc('vehicle.seat_height')}])
D(C, 'vehicle.ground_clearance', 'vehicle.ground_clearance', unit='mm', tol=1.0)
D(C, 'vehicle.footpeg_height', 'vehicle.footpeg_height', unit='mm', tol=1.0,
  note='SM ED/DK/U figure; US not printed (same frame and pegs)')
P(C, 'vehicle.mass_dry', 125.5, 'kg', 'oem-manual', ssrc('general_dimensions', 25, 'Dry weight'),
  verified=True, alt=[{'value': 131, 'appliesTo': 'ED/DK', 'source': dsrc('vehicle.dry_weight_ed')},
                      {'value': 127, 'appliesTo': 'US California', 'source': ssrc('general_dimensions', 25, 'Dry weight')}])
fluids = round(10.0 * 0.74 + 2.0 * 0.88 + 1.72 * 1.07, 1)
DER(C, 'vehicle.mass_wet', round(125.5 + fluids, 1), 'kg',
    f'dry 125.5 + fuel 10.0 L x 0.74 + oil 2.0 L x 0.88 + coolant 1.72 L x 1.07 = 125.5 + {fluids}',
    ['vehicle.mass_dry'], tol=2.0,
    note=f'Same fluid allowance on the ED figures gives 131 + {fluids} = {131 + fluids:.1f} vs OEM ED curb 142 '
         f'(residual {131 + fluids - 142:+.1f} kg), so the method reproduces the published curb mass.')
EST(C, 'vehicle.com_height', 0.60, 'm', 0.06,
    'no source; typical 21/18-inch enduro single, bike only, wet. Crank at 0.445, tank cap 1.10, wheels 0.34; '
    'mass-weighted guess. Simulator use only.')

# steering geometry
cas_us = deg('27 47')
P(C, 'chassis.caster_deg', r4(cas_us), 'deg', 'oem-manual', ssrc('frame_chassis', 20, 'Caster'), tol=0.1,
  verified=True, alt=[{'value': r4(deg('27 32')), 'appliesTo': 'ED/DK/U', 'source': ssrc('frame_chassis', 18, 'Caster')}],
  note='27deg47min (OM 2007 p.161). Steering axis angle from vertical.')
D(C, 'chassis.trail', 'chassis.trail_us', unit='mm', tol=1.0,
  alt=[{'value': 108, 'appliesTo': 'ED/DK/U', 'source': dsrc('chassis.trail')}])
D(C, 'chassis.travel.front', 'chassis.front_travel', unit='mm', tol=2.0, note='fork stroke (SM 1-4); same in US OM')
D(C, 'chassis.travel.rear', 'chassis.rear_travel_us', unit='mm', tol=2.0,
  alt=[{'value': 307, 'appliesTo': 'ED/DK/U', 'source': dsrc('chassis.rear_travel')}])

# wheels from ISO sizes
bead_f, bead_r = 21 * 25.4, 18 * 25.4
P(C, 'wheel.front.rim.bead_seat_dia', bead_f, 'mm', 'derived',
  {'doc': 'STD', 'note': '21 in nominal rim diameter x 25.4', 'entry': 'dimensions.json#front.wheel.rim_size'},
  tol=0.5, verified=True, formula='21 x 25.4', inputs=[])
P(C, 'wheel.rear.rim.bead_seat_dia', bead_r, 'mm', 'derived',
  {'doc': 'STD', 'note': '18 in nominal rim diameter x 25.4', 'entry': 'dimensions.json#rear.wheel.rim_size'},
  tol=0.5, verified=True, formula='18 x 25.4', inputs=[])
P(C, 'wheel.front.tyre.size', '80/100-21 M/C 51M', 'text', 'oem-manual', dsrc('front.tyre.size_us'), verified=True,
  alt=[{'value': '3.00-21 51P (IRC TR8)', 'appliesTo': 'ED/DK/U', 'source': dsrc('front.tyre.size_ed')}])
P(C, 'wheel.rear.tyre.size', '110/100-18 M/C 64M', 'text', 'oem-manual', dsrc('rear.tyre.size_us'), verified=True,
  alt=[{'value': '4.50-18 70P (IRC TR8)', 'appliesTo': 'ED/DK/U', 'source': dsrc('rear.tyre.size_ed')}])
P(C, 'wheel.front.tyre.section_width', 80.0, 'mm', 'derived', dsrc('front.tyre.section_width', 'ISO 80/100-21'),
  tol=3.0, verified=False, formula='ISO section width of 80/100-21', inputs=['wheel.front.tyre.size'])
P(C, 'wheel.rear.tyre.section_width', 110.0, 'mm', 'derived', dsrc('rear.tyre.section_width', 'ISO 110/100-18'),
  tol=3.0, verified=False, formula='ISO section width of 110/100-18', inputs=['wheel.rear.tyre.size'])
od_f = bead_f + 2 * 80 * 1.00
od_r = bead_r + 2 * 110 * 1.00
DER(C, 'wheel.front.tyre.od', r4(od_f), 'mm', '533.4 + 2 x 80 x 100% (nominal, unladen)',
    ['wheel.front.rim.bead_seat_dia', 'wheel.front.tyre.section_width'], tol=round(od_f * 0.01, 1),
    note='Nominal ISO OD; real tyres vary about +/-1% (check W3). Matches dimensions.json front.tyre.overall_dia.',
    sourceEntry='dimensions.json#front.tyre.overall_dia')
DER(C, 'wheel.rear.tyre.od', r4(od_r), 'mm', '457.2 + 2 x 110 x 100% (nominal, unladen)',
    ['wheel.rear.rim.bead_seat_dia', 'wheel.rear.tyre.section_width'], tol=round(od_r * 0.01, 1),
    note='Matches dimensions.json rear.tyre.overall_dia.', sourceEntry='dimensions.json#rear.tyre.overall_dia')
R_f, R_r = od_f / 2, od_r / 2
DER(C, 'wheel.front.radius', r6(R_f / 1000), 'm', 'tyre OD / 2', ['wheel.front.tyre.od'], tol=0.0035)
DER(C, 'wheel.rear.radius', r6(R_r / 1000), 'm', 'tyre OD / 2', ['wheel.rear.tyre.od'], tol=0.0034)

WB = float(get('vehicle.wheelbase'))
TR = float(get('chassis.trail'))
th = math.radians(cas_us)
s_, c_ = math.sin(th), math.cos(th)
DER(C, 'chassis.axle.rear', [0.0, r6(R_r / 1000), 0.0], 'm', 'origin x = 0; y = rear wheel radius',
    ['wheel.rear.radius'], tol=[0.0, 0.0034, 0.0])
DER(C, 'chassis.axle.front', [r6(WB / 1000), r6(R_f / 1000), 0.0], 'm', 'x = wheelbase; y = front wheel radius',
    ['vehicle.wheelbase', 'wheel.front.radius'], tol=[0.001, 0.0035, 0.0])
DER(C, 'chassis.contact.rear', [0.0, 0.0, 0.0], 'm', 'below the rear axle (upright, unladen)', ['chassis.axle.rear'],
    tol=0.0)
DER(C, 'chassis.contact.front', [r6(WB / 1000), 0.0, 0.0], 'm', 'below the front axle', ['chassis.axle.front'],
    tol=[0.001, 0.0, 0.0])
xg = WB + TR
DER(C, 'chassis.head.axis_ground', [r6(xg / 1000), 0.0, 0.0], 'm',
    f'x = wheelbase + trail = {WB:.0f} + {TR:.0f} = {xg:.0f} mm', ['vehicle.wheelbase', 'chassis.trail'],
    tol=[0.0015, 0.0, 0.0])
DER(C, 'chassis.head.axis_dir', [r6(-s_), r6(c_), 0.0], 'unit',
    f'(-sin(caster), cos(caster), 0), caster {cas_us:.4f} deg; points up and back', ['chassis.caster_deg'],
    tol=0.0)
offs = R_f * s_ - TR * c_
DER(C, 'chassis.fork_offset_total', r4(offs), 'mm',
    f'R_front x sin(caster) - trail x cos(caster) = {R_f:.1f} x {s_:.5f} - {TR:.0f} x {c_:.5f} = '
    f'{R_f * s_:.2f} - {TR * c_:.2f} = {offs:.2f}',
    ['wheel.front.radius', 'chassis.caster_deg', 'chassis.trail'], tol=1.7,
    note='Perpendicular distance from the front axle to the steering axis (clamp offset + axle lead). '
         'tol propagates the +/-3.5 mm tyre-radius uncertainty (x sin 27.8) and +/-1 mm trail. '
         'dimensions.json chassis.total_fork_offset_us gives 63.5 (rounded).',
    sourceEntry='dimensions.json#chassis.total_fork_offset_us')
CLAMP = float(FUP['chassis.triple_clamp_offset']['value'])
FU(C, 'chassis.clamp_offset', 'chassis.triple_clamp_offset', unit='mm', tol=1.0,
  note='Replaces the OM-art estimate 45 +/-10 (dimensions.json chassis.triple_clamp_offset_est, refuted). '
       'The art reading most likely followed the front edge of the 46 mm tube (24 + 23 = 47) - merge '
       'hypothesis, not verified.',
  supersedes={'old': 45.0, 'tag': 'estimated', 'entry': 'dimensions.json#chassis.triple_clamp_offset_est'})
lead = offs - CLAMP
lead_owner = [float(FUP['chassis.axle_lead_tt']['value']), float(FUP['chassis.axle_lead_tacan']['value'])]
DER(C, 'chassis.axle_lead', r4(lead), 'mm', f'fork_offset_total - clamp_offset = {offs:.2f} - {CLAMP:g}',
    ['chassis.fork_offset_total', 'chassis.clamp_offset'], tol=round(math.hypot(1.7, 1.0), 1),
    note=f'Leading-axle fork: axle ahead of the fork-tube axis. Kept derived so that clamp offset + lead = the '
         f'OEM-trail total exactly (G3b). Owner tapes: {lead_owner[0]} (ThumperTalk 402662, re-read) and '
         f'{lead_owner[1]:g} (TACAN, search extract): residuals {lead - lead_owner[0]:+.2f} / {lead - lead_owner[1]:+.2f} mm.',
    sourceEntry='followup.json#chassis.axle_lead_tt',
    alt=[{'value': lead_owner[0], 'tag': 'owner-measured', 'source': fsrc('chassis.axle_lead_tt')},
         {'value': lead_owner[1], 'tag': 'owner-measured', 'source': fsrc('chassis.axle_lead_tacan')}],
    supersedes={'old': 18.5, 'tag': 'estimated', 'entry': 'dimensions.json#chassis.axle_lead_est'})
CHECKS.append(('axle lead: derived (OEM trail total - 24) vs owner tape ThumperTalk 402662', lead, lead_owner[0], 'mm', 2.5))
CHECKS.append(('axle lead: derived vs owner tape TACAN (SMJ 26379)', lead, lead_owner[1], 'mm', 2.5))
CHECKS.append(('total fork offset: OEM-trail derived vs owner sum 24 + 37.75', offs, CLAMP + lead_owner[0], 'mm', 2.5))
EST(C, 'chassis.fork_spacing', 210.0, 'mm', 20.0,
    'fork-tube centre-to-centre; not published. Sheet places the tube axes at z +/-0.105 (EST) for 46 mm tubes, '
    '110 mm rear / 80 mm front tyre, 240 mm disc and caliper inside the left leg.')


def axis_point(y_m):
    return [r6((xg / 1000) - y_m * s_ / c_), r6(y_m), 0.0]


hb = DIMS['chassis.steering_head_clamps_est']
EST(C, 'chassis.head.bottom_y', 0.900, 'm', 0.03,
    'bottom-clamp height on the steering axis, OM art x0.975 (dimensions.json chassis.steering_head_clamps_est)',
    doc='OM-2007-ART', entry='dimensions.json#chassis.steering_head_clamps_est')
EST(C, 'chassis.head.top_y', 1.058, 'm', 0.03,
    'top-clamp height on the steering axis, OM art x0.975', doc='OM-2007-ART',
    entry='dimensions.json#chassis.steering_head_clamps_est')
P(C, 'chassis.head.bottom', axis_point(0.900), 'm', 'estimated',
  {'doc': 'DER', 'note': 'x on the derived steering axis at the ILL bottom-clamp height', 'entry': 'dimensions.json#chassis.steering_head_clamps_est'},
  tol=[r4(0.03 * s_ / c_ + 0.0015), 0.03, 0.0], verified=False,
  formula='x = axis_ground.x - y tan(caster); y = head.bottom_y', inputs=['chassis.head.axis_ground', 'chassis.head.bottom_y'],
  note='On the axis by construction (exact in x for a given y); only the height is an illustration reading.')
P(C, 'chassis.head.top', axis_point(1.058), 'm', 'estimated',
  {'doc': 'DER', 'note': 'x on the derived steering axis at the ILL top-clamp height', 'entry': 'dimensions.json#chassis.steering_head_clamps_est'},
  tol=[r4(0.03 * s_ / c_ + 0.0015), 0.03, 0.0], verified=False,
  formula='x = axis_ground.x - y tan(caster); y = head.top_y', inputs=['chassis.head.axis_ground', 'chassis.head.top_y'])

# swingarm, shock (ILL)
pv = (512.0, 460.0)
P(C, 'chassis.swingarm.pivot', [pv[0] / 1000, pv[1] / 1000, 0.0], 'm', 'estimated',
  [dsrc('chassis.swingarm_pivot_x'), dsrc('chassis.swingarm_pivot_y')], tol=[0.025, 0.025, 0.0], verified=False,
  note='= rear engine mount (M18 pivot bolt through frame, swingarm and crankcase). Mean of both OM views '
       '(516/468 raw on p.56, 509/477 raw on p.57), y x0.975.')
sw_len = math.hypot(pv[0], pv[1] - R_r)
DER(C, 'chassis.swingarm.length', r4(sw_len / 1000), 'm',
    f'hypot(pivot.x - 0, pivot.y - R_rear) = hypot({pv[0]:.0f}, {pv[1]:.0f} - {R_r:.1f})',
    ['chassis.swingarm.pivot', 'chassis.axle.rear'], tol=0.025, sourceEntry='dimensions.json#chassis.swingarm_length_est')
DER(C, 'chassis.swingarm.angle_static_deg', round(math.degrees(math.atan2(pv[1] - R_r, pv[0])), 2), 'deg',
    'atan2(pivot.y - R_rear, pivot.x): axle below pivot (nose-up angle of the pivot-axle line), unladen',
    ['chassis.swingarm.pivot', 'chassis.axle.rear'], tol=3.0)
# Shock eyes, re-read 2026-12-16 (merge-xr650r) on the 400 dpi p.57 file (bike LEFT side) with
# research/xr650r/verify/om_rh_px_to_mm.py, heights x0.975 like every other ILL point (the previous upper eye
# 0.790 had skipped the x0.975). Both eyes are identified by OM callouts: "rear suspension compression damping
# adjuster" points at the top clevis (eye px 1953,1259.5 -> raw 476,792) and "rear suspension rebound damping
# adjuster" at the bottom clevis lug below the swingarm (eye px 2023.75,1595 -> raw 378,355). The old lower
# eye (394, 372) sat at the callout arrow tip on the chain guard, ~30 mm from the drawn clevis eye.
EU = (0.476, round(0.792 * 0.975, 4))
EL = (0.378, round(0.355 * 0.975, 4))
P(C, 'chassis.shock.eye_upper', [EU[0], EU[1], 0.0], 'm', 'estimated',
  {'doc': 'OM-2007-ART', 'entry': 'dimensions.json#rear.shock.eye_to_eye_est',
   'note': 'upper eye (frame), OM p.57 px (1953, 1259.5), callout "rear suspension compression damping adjuster"'},
  tol=[0.025, 0.025, 0.0], verified=False,
  note='M10 x 48 bolt, 44 N.m. Was [0.477, 0.790] (y not scaled x0.975).')
P(C, 'chassis.shock.eye_lower', [EL[0], EL[1], 0.0], 'm', 'estimated',
  {'doc': 'OM-2007-ART', 'entry': 'dimensions.json#rear.shock.eye_to_eye_est',
   'note': 'lower eye (shock arm), OM p.57 px (2023.75, 1595), callout "rear suspension rebound damping adjuster"'},
  tol=[0.025, 0.025, 0.0], verified=False,
  note='M10 x 43.5 bolt, 44 N.m. Was [0.394, 0.372] (callout arrow tip, ~30 mm off). The two eyes are read on the '
       'same small region of one drawing, so their DISTANCE is better than the +/-25 mm absolute tol.')
E2E = float(FUP['rear.shock.eye_to_eye']['value'])
FU(C, 'chassis.shock.eye_to_eye', 'rear.shock.eye_to_eye', unit='m', value=E2E / 1000, tol=0.003, scale=1 / 1000,
  note='Fully extended (topped-out) length. Spring installed length 236.5 (SM) fits inside it.',
  supersedes={'old': 0.430, 'tag': 'estimated', 'entry': 'dimensions.json#rear.shock.eye_to_eye_est'})
mount_d = math.hypot(EU[0] - EL[0], EU[1] - EL[1])
DER(C, 'chassis.shock.mount_distance', r4(mount_d), 'm', '|eye_upper - eye_lower| (unladen, as drawn)',
    ['chassis.shock.eye_upper', 'chassis.shock.eye_lower'], tol=0.012,
    note='Eye-centre distance of the modelled (unladen, bike on its wheels) state. Must be <= the extended '
         'shock length and leave a small free-sag compression; see shock.static_compression.')

# engine + drive hard points
D(C, 'engine.cyl_tilt_deg', 'engine.cylinder_incline', unit='deg', tol=0.2,
  note='forward from vertical (SM 1-4 "single cylinder inclined 13 deg")')
tilt = math.radians(13.0)
DER(C, 'engine.cyl_axis', [r6(math.sin(tilt)), r6(math.cos(tilt)), 0.0], 'unit', '(sin 13, cos 13, 0): crank -> head',
    ['engine.cyl_tilt_deg'], tol=0.0)
D(C, 'engine.crank_centre', 'engine.crank_centre_est', unit='m', value=[0.760, 0.445, 0.0], tol=[0.03, 0.03, 0.0],
  note='E2 corrected (was 0.667, 0.531 = clutch cover). Alternator-cover centre on OM p.57 (LEFT side), circle '
       'fit, y x0.975. The 13 deg axis through it bisects the drawn cylinder block.', erratum='E2')
P(C, 'drive.countershaft_ill', [0.594, 0.475, 0.0], 'm', 'estimated',
  dsrc('drive.countershaft_centre_est', 'drive-sprocket hub circle fit on OM p.57 (LEFT side)'),
  tol=[0.03, 0.03, 0.0], verified=False)
# drive.countershaft (chain-consistent) is defined after the drivetrain inputs, below.

# rider / lights / exhaust / bodywork points
P(C, 'rider.seat_low_point', [0.515, round(36.8 * 25.4 / 1000, 4), 0.0], 'm', 'estimated',
  [{'doc': 'OM-2007-ART', 'note': 'x of the lowest seat point, ILL (MODELING-SHEET 3)'},
   dsrc('vehicle.seat_height_us', 'y = OEM seat height 36.8 in (US press)')],
  tol=[0.03, 0.0013, 0.0], verified=False, note='ED/DK/U seat height 0.939. Seat surface, not the hip joint.')
EST(C, 'rider.h_point', [0.560, 1.020, 0.0], 'm', [0.05, 0.03, 0.0],
    'rider hip joint for a seated 50th-percentile rider: about 45 mm behind and 85 mm above the uncompressed '
    'seat low point (foam compression ~ 20 mm, hip joint ~ 100 mm above the compressed surface). No source.')
EST(C, 'rider.footpeg', [0.578, 0.411, 0.180], 'm', [0.03, 0.001, 0.03],
    'RIGHT footpeg centre: y = OEM footpeg height 411 (SM 1-4); x ILL (MODELING-SHEET 3); z estimated '
    '(not published; frame width at the pegs + peg length). Mirror z for the left peg.',
    doc='OM-2007-ART', entry='dimensions.json#vehicle.footpeg_height')
P(C, 'rider.grip', [0.915, 1.177, 0.400], 'm', 'estimated',
  dsrc('rider.grip_end_est', 'RIGHT grip outer end; x/y from both OM views (bar-end circle), z = half the '
                             'estimated bar width 0.80'),
  tol=[0.03, 0.03, 0.03], verified=False,
  note='Handguard tips are at z = +/-0.4125 (OEM overall width 825) and the bar/handguard top at y = 1.240 '
       '(OEM overall height), so the bar end must sit inside those.')
P(C, 'rider.handguard_tip', [0.93, 1.20, 0.4125], 'm', 'estimated',
  [dsrc('vehicle.overall_width', 'z = 825 / 2 (OEM)'), {'doc': 'OM-2007-ART', 'note': 'x/y near the bar end'}],
  tol=[0.04, 0.04, 0.001], verified=False)
P(C, 'lights.headlight', [1.110, 1.108, 0.0], 'm', 'estimated',
  dsrc('electrical.front_plate_headlight_centre_est', 'US front number plate with 12 V 35 W headlight; '
                                                       'ED/DK/U use the F-1-1 headlight case at a similar spot'),
  tol=[0.04, 0.04, 0.0], verified=False)
EST(C, 'lights.tail', [-0.340, 0.920, 0.0], 'm', [0.05, 0.05, 0.0],
    'tail light under the rear fender near its tip (fender tip at x -0.373 derived / -0.386 ILL, y ~0.95). '
    'The 2007 OM art shows no lamp; fiche F-22/F-23-1 mount it on the fender. US 3.4 W, ED 21/5 W.',
    doc='OM-2007-ART')
P(C, 'exhaust.outlet', [-0.198, 0.890, 0.150], 'm', 'estimated',
  {'doc': 'OM-2007-ART', 'note': 'spark-arrester end cap: p.56 (-191, 918) raw, p.57 (-204, 909) raw, mean, '
                                 'y x0.975; z estimated (muffler on the RIGHT, under the R side cover)'},
  tol=[0.03, 0.03, 0.03], verified=False, side='R')
EST(C, 'bodywork.fuel_cap_top', [0.871, 1.101, 0.0], 'm', [0.03, 0.03, 0.0],
    'fuel cap dome on both OM views, mean, y x0.975', doc='OM-2007-ART',
    entry='dimensions.json#bodywork.fuel_cap_top_est')
DER(C, 'bodywork.front_tyre_front', [r6((WB + R_f) / 1000), r6(R_f / 1000), 0.0], 'm', 'front axle x + R_front',
    ['chassis.axle.front', 'wheel.front.radius'], tol=[0.0035, 0.0035, 0.0])
rear_tip_x = (float(get('vehicle.length')) - WB - R_f)
DER(C, 'bodywork.rear_fender_tip', [r4(-rear_tip_x / 1000), 0.950, 0.0], 'm',
    f'x = -(length - wheelbase - R_front) = -({get("vehicle.length")} - {WB:.0f} - {R_f:.1f}); y ILL (0.96-0.973 raw)',
    ['vehicle.length', 'vehicle.wheelbase', 'wheel.front.radius'], tol=[0.004, 0.03, 0.0],
    note='Rearmost point (US short fender). ILL reads -0.387 (p.56) / -0.386 (p.57): residual ~13 mm.',
    sourceEntry='dimensions.json#vehicle.rear_overhang_us')
CHECKS.append(('rear fender tip x: OEM-length derived vs ILL', -rear_tip_x, -386.5, 'mm', 30.0))

# side layout (E1)
for k, v in LAYOUT['side'].items():
    P(C, f'layout.side.{k}', v, 'side', 'oem-manual', dsrc(f'layout.side.{k}'), verified=True,
      zSign=-1 if v == 'L' else 1, erratum='E1')

# ═════════════════════════════════════ FRONT WHEEL ═════════════════════════════════════
F = 'front_wheel'
P(F, 'wheel.front.rim.size', '1.60 x 21', 'text', 'derived',
  dsrc('front.wheel.rim_width', 'bead stopper 44715-MA0-770 "STOPPER, BEAD, 1.60"; rim flap 1.4x21'),
  verified=False, formula='rim width code from the bead-stopper part name', inputs=[])
P(F, 'wheel.front.rim.width', round(1.60 * 25.4, 2), 'mm', 'derived', dsrc('front.wheel.rim_width', '1.60 in x 25.4'),
  tol=0.5, verified=False, formula='1.60 in x 25.4', inputs=['wheel.front.rim.size'],
  note='Inside bead-seat width (rim size code). Single-source (part name).')
D(F, 'wheel.front.spokes', 'front.wheel.spokes', unit='pcs',
  note='SPOKE SET,FR x36 (fiche F-10 ref 1); SM 1-14 lists 68 spokes total = 36 + 32. '
       'src/data/specs.js says 32 front / 36 rear: that is swapped.')
D(F, 'wheel.front.spoke.marking', 'front.wheel.spoke_marking', unit='text',
  note='"249" = spoke length in mm (confirmed by Cross-Center 50-0217, see wheel.front.spoke.size).')
FU(F, 'wheel.front.spoke.size', 'front.wheel.spoke_size', unit='mm', tol=0.1,
  note='d = 3.6 mm shank (nipple thread BC3.5 per SM 1-14 is the thread, not the shank).')
D(F, 'wheel.front.spoke.nipple_thread', 'wheels.spoke_thread', unit='text')
D(F, 'wheel.front.hub_to_rim_offset', 'front.wheel.hub_to_rim', unit='mm', tol=0.3,
  note='SM 1-10 "wheel hub-to-rim distance"; lacing offset of the rim centre plane from the hub reference face')
D(F, 'wheel.front.rim.runout_limit', 'front.wheel.rim_runout', unit='mm')
P(F, 'wheel.front.bearing', {'designation': '6003', 'd': 17, 'D': 35, 'B': 10, 'qty': 2}, 'mm', 'derived',
  dsrc('front.wheel.bearing', 'ISO 15 dimensions for the 6003 designation in the catalogue part name'),
  verified=False, formula='ISO 15 table', inputs=[], partNo=DIMS['front.wheel.bearing'].get('partNo'))
D(F, 'wheel.front.dust_seal_1', 'front.wheel.dust_seal_1', unit='mm',
  value={'d': 40, 'D': 50, 'B': 5}, note='size printed in the part name (d x D x B)')
D(F, 'wheel.front.dust_seal_2', 'front.wheel.dust_seal_2', unit='mm', value={'d': 24, 'D': 37, 'B': 7})
D(F, 'wheel.front.axle.thread', 'front.axle.diameter', unit='mm', value=16,
  note='SM torque table "front axle 16 mm, 88 N.m". Bearing bore is 17 (6003): the axle body/collar '
       'diameter at the bearings is not printed. Model a 16 mm thread and 17 mm bearing seats with collars; flagged.')
S(F, 'wheel.front.axle.torque', 'torque_values', 71, 'Front axle', unit='N.m')
D(F, 'wheel.front.axle.holder_nut', 'front.axle.holder_nuts', unit='mm', value=6, qty=4,
  note='4 x M6 nuts, 12 N.m (leading-axle holder caps)')
D(F, 'wheel.front.speedo_drive', 'front.speedo_drive', unit='text', appliesTo='ED/DK/U (road-equipped)')
D(F, 'wheel.front.tyre.pressure', 'front.tyre.pressure_us', unit='kPa',
  alt=[{'value': 175, 'appliesTo': 'ED/DK/U', 'source': dsrc('front.tyre.pressure')}])
D(F, 'wheel.front.tube', 'front.tube', unit='text')
D(F, 'wheel.front.rim.flap', 'front.wheel.rim_size', unit='text')
GAPS[F] += ['hub flange PCD and spoke-hole layout (not published; fit to fiche F-10 and photos)',
            'hub width / bearing spacing; disc mounting-face z',
            'spoke head / bend geometry (shank 3.6 x 249 is aftermarket-spec)']

# ═════════════════════════════════════ REAR WHEEL ═════════════════════════════════════
Rw = 'rear_wheel'
RIMW_R = float(FUP['rear.wheel.rim_width_inferred']['value'])
FU(Rw, 'wheel.rear.rim.size', 'rear.wheel.rim_width_inferred', unit='text', value=f'{RIMW_R:.2f} x 18 (WM profile)',
   tol=0.15, note='tol in inches of rim width. Rim 42701-MN1-682 width is not printed; the flap is 1.85x18. '
                  'The old estimate (2.15, flap-width guess, +/-0.30) is now backed by the matching-rim inference.',
   supersedes={'old': '2.15 x 18 (est)', 'tag': 'estimated', 'entry': 'dimensions.json#rear.wheel.rim_width_est'})
FU(Rw, 'wheel.rear.rim.width', 'rear.wheel.rim_width_inferred', unit='mm', value=round(RIMW_R * 25.4, 2), tol=3.8,
   note='2.15 in x 25.4. Inference, verified=false.',
   supersedes={'old': 54.61, 'tag': 'estimated', 'tol': 7.6})
FU(Rw, 'wheel.rear.spoke.size', 'rear.wheel.spoke_size', unit='mm', tol=0.1,
   note='Lengths for the original WM rim; sprocket side = LEFT (E1).')
D(Rw, 'wheel.rear.spokes', 'rear.wheel.spokes', unit='pcs',
  note='16 x spoke set A 06420-MBN-670 + 16 x set B 06421-MBN-670 (fiche F-13)')
D(Rw, 'wheel.rear.spoke.nipple_thread', 'wheels.spoke_thread', unit='text')
D(Rw, 'wheel.rear.hub_to_rim_offset', 'rear.wheel.hub_to_rim', unit='mm', tol=0.3)
S(Rw, 'wheel.rear.rim.runout_limit', 'rear_wheel_suspension', 4, 'rim runout', unit='mm', value=2.0)
P(Rw, 'wheel.rear.bearing_l', {'designation': '6004', 'd': 20, 'D': 42, 'B': 12, 'qty': 1}, 'mm', 'derived',
  dsrc('rear.wheel.bearing_6004'), verified=False, formula='ISO 15 table', inputs=[],
  partNo=DIMS['rear.wheel.bearing_6004'].get('partNo'),
  note='which side carries which bearing is not printed; 6204 (wider) usually on the sprocket side (LEFT)')
P(Rw, 'wheel.rear.bearing_r', {'designation': '6204', 'd': 20, 'D': 47, 'B': 14, 'qty': 1}, 'mm', 'derived',
  dsrc('rear.wheel.bearing_6204'), verified=False, formula='ISO 15 table', inputs=[],
  partNo=DIMS['rear.wheel.bearing_6204'].get('partNo'), note='see wheel.rear.bearing_l about sides')
D(Rw, 'wheel.rear.seal_1', 'rear.wheel.seal_1', unit='mm', value={'d': 28, 'D': 42, 'B': 7})
D(Rw, 'wheel.rear.seal_2', 'rear.wheel.seal_2', unit='mm', value={'d': 28, 'D': 47.2, 'B': 7})
P(Rw, 'wheel.rear.axle.thread', 18, 'mm', 'oem-manual',
  [{'doc': 'FICHE-AU-2004', 'note': 'rear-wheel fiche F-13: 18 mm U-nut 90305-KZ4-891 and 18 x 32 x 2 washer',
    'entry': 'dimensions.json#rear.axle.thread'}], verified=False,
  alt=[{'value': 16, 'source': dsrc('rear.axle.thread', 'SM 1-14 torque table prints 16 mm'),
        'verified': False}],
  note='C1 unresolved: SM 1-14 prints 16 mm, fiche hardware is 18 mm ("large-diameter rear axle", PRESS 2006). '
       'Modelled as 18 per MODELING-PLAN section 7; flagged.', conflict='C1')
S(Rw, 'wheel.rear.axle.torque', 'torque_values', 85, 'Rear axle nut', unit='N.m')
D(Rw, 'wheel.rear.tyre.pressure', 'rear.tyre.pressure_us', unit='kPa',
  alt=[{'value': 125, 'appliesTo': 'ED/DK/U', 'source': dsrc('rear.tyre.pressure')}])
D(Rw, 'wheel.rear.tube', 'rear.tube_au', unit='text')
D(Rw, 'wheel.rear.rim.flap', 'rear.wheel.rim_size', unit='text')
GAPS[Rw] += ['rear rim width 2.15 is inferred from the matching replacement rim, not printed by Honda', 'hub flange PCD, hub width, cush drive (none on XR650R?)',
             'which side carries the 6004 vs 6204 bearing']

# ═════════════════════════════════════ BRAKES ═════════════════════════════════════
B = 'brakes'
for end, dk in (('front', 'front'), ('rear', 'rear')):
    D(B, f'brake.{end}.disc.od', f'{dk}.brake.disc_od', unit='mm', tol=0.5,
      note='American Honda spec "240 mm disc" (brochure rounding)')
    db = DIMS[f'{dk}.brake.disc_bolts']
    P(B, f'brake.{end}.disc.bolts', 4, 'pcs', 'oem-manual', dsrc(f'{dk}.brake.disc_bolts', 'BOLT 6 x 17, qty 4'),
      verified=False, partNo=db.get('partNo'))
    P(B, f'brake.{end}.disc.bolt_size', 'M6 x 17', 'text', 'oem-manual', dsrc(f'{dk}.brake.disc_bolts'),
      verified=False, note='SM torque table: disc bolt 20 N.m')
D(B, 'brake.front.disc.thk', 'front.brake.disc_thickness_ed', unit='mm',
  appliesTo='ED/DK (US assumed the same disc); U type 3.3-3.7 / limit 3.0',
  alt=[{'value': 3.5, 'min': 3.3, 'max': 3.7, 'limit': 3.0, 'appliesTo': 'U',
        'source': dsrc('front.brake.disc_thickness_u')}])
D(B, 'brake.rear.disc.thk', 'rear.brake.disc_thickness_ed', unit='mm',
  appliesTo='ED/DK (US assumed the same disc); U type 4.3-4.7 / limit 4.0',
  alt=[{'value': 4.5, 'min': 4.3, 'max': 4.7, 'limit': 4.0, 'appliesTo': 'U',
        'source': dsrc('rear.brake.disc_thickness_u')}])
for end in ('front', 'rear'):
    pos = '' if end == 'front' else ' Rear position INFERRED (EBC gives none; MD6181 fits the XR650R only).'
    FU(B, f'brake.{end}.disc.id', f'{end}.brake.disc_id', unit='mm', tol=0.5, note=pos or None,
      supersedes={'old': 100.0, 'tag': 'estimated', 'tol': 20.0})
    FU(B, f'brake.{end}.disc.bolt_pcd', f'{end}.brake.disc_pcd', unit='mm', tol=0.5, note=pos or None,
      supersedes={'old': 116.0, 'tag': 'estimated', 'tol': 15.0})
    FU(B, f'brake.{end}.disc.bolt_hole', f'{end}.brake.disc_hole', unit='mm', tol=0.1,
      note='4 holes for the OEM 6 x 17 disc bolts.' + pos)
    # disc ligament check (bore -> bolt hole -> braking band): validate_params.py B1
S(B, 'brake.front.caliper.piston_bore', 'hydraulic_brakes', 6, 'Front caliper cylinder', unit='mm', pistons=2)
S(B, 'brake.front.caliper.piston_od', 'hydraulic_brakes', 7, 'Front caliper piston', unit='mm',
  appliesTo='ED/DK; U 26.935-26.968',
  alt=[{'min': 26.935, 'max': 26.968, 'limit': 26.91, 'appliesTo': 'U', 'source': ssrc('hydraulic_brakes', 8, 'Front caliper piston')}])
P(B, 'brake.front.caliper.pistons', 2, 'pcs', 'oem-brochure', dsrc('front.brake.caliper'), verified=False,
  note='twin-piston (2 x 27 mm)')
S(B, 'brake.rear.caliper.piston_bore', 'hydraulic_brakes', 14, 'Rear caliper cylinder', unit='mm', pistons=1)
S(B, 'brake.rear.caliper.piston_od', 'hydraulic_brakes', 15, 'Rear caliper piston', unit='mm')
P(B, 'brake.rear.caliper.pistons', 1, 'pcs', 'oem-manual', ssrc('frame_chassis', 14, 'Rear brake'), verified=True)
S(B, 'brake.front.master.bore', 'hydraulic_brakes', 4, 'Front master cylinder', unit='mm',
  note='front master cylinder is the CR250R unit (PRESS 2006)')
S(B, 'brake.front.master.piston_od', 'hydraulic_brakes', 5, 'Front master piston', unit='mm')
S(B, 'brake.rear.master.bore', 'hydraulic_brakes', 12, 'Rear master cylinder', unit='mm')
S(B, 'brake.rear.master.piston_od', 'hydraulic_brakes', 13, 'Rear master piston', unit='mm')
S(B, 'brake.front.disc.runout_limit', 'hydraulic_brakes', 3, 'Front disc runout', unit='mm')
S(B, 'brake.rear.disc.runout_limit', 'hydraulic_brakes', 11, 'Rear disc runout', unit='mm')
S(B, 'brake.fluid', 'hydraulic_brakes', 0, 'Brake fluid', unit='text')
EST(B, 'brake.front.disc.z', -0.062, 'm', 0.015,
    'front disc mid-plane, LEFT (layout E1). Inside the left fork leg: fork tube at z -0.105 (EST) minus slider '
    'and caliper body. Not published.')
EST(B, 'brake.rear.disc.z', 0.068, 'm', 0.015,
    'rear disc mid-plane, RIGHT (layout E1). Hub half-width + disc carrier. Not published.')
GAPS[B] += ['disc drilling / slot pattern (ID, PCD, holes are aftermarket-spec; rear position inferred)', 'caliper bracket geometry and mount points',
            'pad sizes (no EBC/aftermarket pad drawing collected)']

# ═════════════════════════════════════ FORK ═════════════════════════════════════
Fk = 'fork'
D(Fk, 'fork.tube.od', 'front.fork.tube_od', unit='mm', tol=0.1, note='46 mm KYB leading-axle cartridge fork')
D(Fk, 'fork.type', 'front.fork.type', unit='text',
  note='Maker conflict (FOLLOWUP.md item 18) resolved: KYB/Kayaba. See fork.make.')
FU(Fk, 'fork.make', 'front.fork.make', unit='text')
D(Fk, 'fork.spring.free_length', 'front.fork.spring_free', unit='mm')
D(Fk, 'fork.oil.capacity', 'front.fork.oil_capacity', unit='cm3', note='per leg')
D(Fk, 'fork.oil.level', 'front.fork.oil_level', unit='mm',
  alt=[{'min': 90, 'max': 155, 'appliesTo': 'adjustable range (US OM)', 'source': dsrc('front.fork.oil_level_range')}])
D(Fk, 'fork.cap.thread', 'front.fork.cap_thread', unit='mm', value=43, note='M43 cap, 30 N.m')
D(Fk, 'fork.centre_bolt.thread', 'front.fork.centre_bolt_thread', unit='mm', value=27, note='M27, 54 N.m')
D(Fk, 'fork.damper_rod.thread', 'front.fork.damper_rod_thread', unit='mm', value=12, note='M12, 15 N.m')
D(Fk, 'fork.tube.runout_limit', 'front.fork.tube_runout', unit='mm')
D(Fk, 'fork.clicks.compression', 'front.fork.comp_clicks', unit='clicks out')
D(Fk, 'fork.clicks.rebound', 'front.fork.reb_clicks', unit='clicks out')
P(Fk, 'fork.length', 0.860, 'm', 'estimated', dsrc('chassis.fork_length_est'), tol=0.040, verified=False,
  note='axle-holder bottom to cap top along the tube axis')
DER(Fk, 'fork.tube_axis.offset_from_steer', r6(CLAMP / 1000), 'm', '= chassis.clamp_offset (perpendicular, forward)',
    ['chassis.clamp_offset'], tol=0.001)


def tube_x(y_m):
    """x of the fork-tube axis at height y: steering axis shifted forward by the clamp offset (parallel)."""
    return r6(xg / 1000 - y_m * s_ / c_ + CLAMP / 1000 / c_)


# ILL heights kept; x placed on the fork-tube axis (the old ILL x readings sat ~45 mm ahead of the steering axis,
# i.e. on the front edge of the tube, see chassis.clamp_offset).
P(Fk, 'fork.cap_top', [tube_x(1.070), 1.070, 0.105], 'm', 'estimated',
  {'doc': 'OM-2007-ART', 'note': 'fork tube top (cap) height, MODELING-SHEET 3; x on the tube axis '
                                 '(derived from steering axis + clamp offset); z = fork_spacing / 2 (EST)'},
  tol=[r4(0.03 * s_ / c_ + 0.0012), 0.03, 0.01], verified=False,
  formula='x = axis_ground.x - y tan(caster) + clamp_offset / cos(caster)',
  inputs=['chassis.head.axis_ground', 'chassis.clamp_offset'], note='Was [1.073, 1.070] (ILL x, 45 mm clamp).')
P(Fk, 'fork.axle_holder_bottom', [tube_x(0.298), 0.298, 0.105], 'm', 'estimated',
  {'doc': 'OM-2007-ART', 'note': 'fork-leg bottom height; "minimal fork protrusion below the axle" (PRESS 2006); '
                                 'x on the tube axis'},
  tol=[r4(0.03 * s_ / c_ + 0.0012), 0.03, 0.01], verified=False,
  formula='x = axis_ground.x - y tan(caster) + clamp_offset / cos(caster)',
  inputs=['chassis.head.axis_ground', 'chassis.clamp_offset'], note='Was [1.480, 0.298].')
fl = math.hypot(tube_x(1.070) - tube_x(0.298), 1.070 - 0.298)
CHECKS.append(('fork length cap top -> axle-holder bottom along the tube axis vs fork.length EST 860', fl * 1000,
               860.0, 'mm', 40.0))
GAPS[Fk] += ['slider (outer tube) OD and length', 'axle-holder shape, caliper mount lugs', 'fork guard outline']

# ═════════════════════════════════════ TRIPLE CLAMP ═════════════════════════════════════
T = 'triple_clamp'
D(T, 'triple.top_pinch.thread', 'front.triple.top_pinch', unit='mm', value=8, qty=4, note='27 N.m')
D(T, 'triple.bottom_pinch.thread', 'front.triple.bottom_pinch', unit='mm', value=8, qty=4, note='32 N.m')
D(T, 'steering.stem_nut.thread', 'front.steering.stem_nut', unit='mm', value=24, note='98 N.m')
D(T, 'steering.bearings', 'front.steering.bearings', unit='text')
DER(T, 'steering.head.clamp_spacing', r4((1.058 - 0.900) / c_), 'm', '(head.top_y - head.bottom_y) / cos(caster)',
    ['chassis.head.top_y', 'chassis.head.bottom_y', 'chassis.caster_deg'], tol=0.04,
    note='distance between the clamps along the steering axis (~ head-tube length + bearing stacks)')
P(T, 'triple.part.top_bridge', '53230-MBN-670', 'text', 'oem-manual',
  {'doc': 'FICHE-AU-2004', 'note': 'F-5 handlebar / top bridge (MODELING-SHEET 4)'}, verified=False)
P(T, 'triple.part.stem', '53219-MBN-640', 'text', 'oem-manual',
  {'doc': 'FICHE-AU-2004', 'note': 'F-6 steering stem (MODELING-SHEET 4)'}, verified=False)
GAPS[T] += ['clamp offset is owner-measured 24 +/-1 (chassis.clamp_offset); no OEM drawing', 'stem OD, clamp thickness and outline',
            'tapered-bearing sizes (part numbers only)']

# ═════════════════════════════════════ SWINGARM ═════════════════════════════════════
Sw = 'swingarm'
D(Sw, 'swingarm.material', 'rear.swingarm.material', unit='text')
D(Sw, 'swingarm.pivot_bolt.thread', 'rear.swingarm.pivot_thread', unit='mm', value=18, note='108 N.m')
D(Sw, 'swingarm.pivot_adjust.thread', 'rear.swingarm.pivot_adjust', unit='mm', value=28,
  note='adjusting bolt M28, lock nut 64 N.m')
D(Sw, 'swingarm.pivot.needles', 'rear.swingarm.needles', unit='pcs', value=4)
D(Sw, 'swingarm.pivot.dust_seal', 'rear.swingarm.dust_seal', unit='mm', value={'d': 25, 'D': 32, 'B': 4})
D(Sw, 'swingarm.pivot.washer', 'rear.swingarm.pivot_washer', unit='mm', value={'d': 18, 'D': 32, 'B': 2})
S(Sw, 'swingarm.pivot.needle_depth', 'rear_wheel_suspension', 23, 'Swingarm pivot needle', unit='mm')
S(Sw, 'swingarm.chain_slider_screw.torque', 'torque_values', 84, 'Drive chain slider', unit='N.m')
D(Sw, 'swingarm.chain_guide.roller', 'drive.chain_guide.roller', unit='text')
GAPS[Sw] += ['section heights/widths along the arm', 'chain-adjuster slot length (axle adjustment range)',
             'pivot boss width (frame inner width at the pivot)']

# ═════════════════════════════════════ SHOCK / LINKAGE ═════════════════════════════════════
Sh = 'shock_linkage'
D(Sh, 'shock.type', 'rear.shock.type', unit='text')
D(Sh, 'shock.body_dia', 'rear.shock.body_dia', unit='mm', tol=0.5)
D(Sh, 'shock.spring.installed_length', 'rear.shock.spring_installed', unit='mm',
  min=230.5, max=244.0, note='standard 236.5; adjustable range 230.5-244 (OM 2007 p.104)')
D(Sh, 'shock.spring.free_length_limit', 'rear.shock.spring_free_limit', unit='mm')
D(Sh, 'shock.gas_pressure', 'rear.shock.gas_pressure', unit='kPa')
D(Sh, 'shock.rod_end.thread', 'rear.shock.rod_end_thread', unit='mm', value=12)
D(Sh, 'shock.spring_locknut', 'rear.shock.spring_locknut', unit='mm', value=56)
D(Sh, 'shock.mount_bolts', 'rear.shock.mount_bolts', unit='mm', value=10,
  note='upper 10 x 48 socket 90126-MBN-670, lower 10 x 43.5 90153-KZ4-710; 44 N.m')
D(Sh, 'shock.preload_per_turn', 'rear.shock.preload_per_turn', unit='mm')
D(Sh, 'shock.clicks.compression', 'rear.shock.comp_clicks', unit='clicks out')
D(Sh, 'shock.clicks.rebound', 'rear.shock.reb_clicks', unit='clicks out')
P(Sh, 'shock.spring.rate', 93.5, 'N/mm', 'derived', dsrc('rear.shock.spring_rate'), verified=False,
  formula='OM p.104: 1 turn = 1.5 mm / 14.3 kg', inputs=[],
  alt=[{'value': FUP['rear.shock.spring_rate_aftermarket']['value'], 'tag': 'aftermarket-spec',
        'source': fsrc('rear.shock.spring_rate_aftermarket'), 'note': 'Teknik claimed 9.5 kgf/mm (header 9.2)'},
       *falt('rear.shock.spring_rate_aftermarket')],
  note='C2 resolved by the follow-up merge: Teknik lists the stock KYB spring at 9.2-9.5 kgf/mm and the Ohlins '
       'bolt-in standard spring is 95.0 N/mm, so the OM-derived 93.5 N/mm is the real spring rate (the "typical '
       '50-60" warning ignored the ~3:1 Pro-Link ratio: wheel rate ~ 93.5 / 2.96^2 ~ 10.7 N/mm).',
  conflict='C2 (resolved 2026-12-16)')
SST = float(FUP['rear.shock.stroke']['value'])
FU(Sh, 'shock.stroke', 'rear.shock.stroke', unit='mm', tol=1.0)
DER(Sh, 'shock.length_compressed', E2E - SST, 'mm', f'eye_to_eye - stroke = {E2E:g} - {SST:g}',
    ['chassis.shock.eye_to_eye', 'shock.stroke'], tol=3.2,
    note='Fully compressed (bump-stop ignored). Ohlins figures give 442 - 105 = 337.')
TRAV_R = float(get('chassis.travel.rear'))
ratio = TRAV_R / SST
DER(Sh, 'linkage.ratio_avg', round(ratio, 3), 'ratio', f'rear wheel travel / shock stroke = {TRAV_R:g} / {SST:g}',
    ['chassis.travel.rear', 'shock.stroke'], tol=0.05,
    note='Average Pro-Link motion ratio over the full travel (the real ratio rises through the stroke). ED 307 / 104 '
         '= 2.95; Ohlins 105 gives 2.93. Sanity value for pivot placement only.')
FU(Sh, 'shock.sag.rider', 'rear.shock.rider_sag', unit='mm', tol=5.0)
static_c = E2E - mount_d * 1000
DER(Sh, 'shock.static_compression', round(static_c, 2), 'mm',
    f'eye_to_eye - mount_distance = {E2E:g} - {mount_d * 1000:.1f}', ['chassis.shock.eye_to_eye',
                                                                      'chassis.shock.mount_distance'], tol=12.5,
    note=f'Shock compression in the modelled unladen state. x avg ratio {ratio:.2f} -> about '
         f'{static_c * ratio:.0f} mm of free sag at the wheel (bike only); must lie between 0 (topped out) and the '
         f'{FUP["rear.shock.rider_sag"]["value"]} mm rider sag (Teknik).')
# shock-fit checks (extended / compressed / rider sag) live in validate_params.py (SH*)
D(Sh, 'linkage.needle_20x26x20', 'rear.linkage.needle_20x26x20', unit='mm', value={'d': 20, 'D': 26, 'B': 20})
D(Sh, 'linkage.needle_19x26x15', 'rear.linkage.needle_19x26x15', unit='mm', value={'d': 19, 'D': 26, 'B': 15})
D(Sh, 'linkage.needle_16x22x12', 'rear.linkage.needle_16x22x12', unit='mm', value={'d': 16, 'D': 22, 'B': 12})
D(Sh, 'linkage.seal_20x26x4_5', 'rear.linkage.seal_20x26x4.5', unit='mm', value={'d': 20, 'D': 26, 'B': 4.5})
D(Sh, 'linkage.seal_17x26x3', 'rear.linkage.seal_17x26x3', unit='mm', value={'d': 17, 'D': 26, 'B': 3})
D(Sh, 'linkage.bolts', 'rear.linkage.bolts', unit='mm', value=[{'d': 12, 'L': 81}, {'d': 12, 'L': 99}, {'d': 12, 'L': 104}])
S(Sh, 'linkage.shock_arm_nut_swingarm.torque', 'torque_values', 89, 'Shock arm nut (swingarm', unit='N.m')
S(Sh, 'linkage.shock_arm_nut_link.torque', 'torque_values', 90, 'Shock arm nut (shock link', unit='N.m')
S(Sh, 'linkage.shock_link_nut.torque', 'torque_values', 91, 'Shock link nut', unit='N.m')
GAPS[Sh] += ['linkage pivot coordinates (shock arm on swingarm, link to frame): not measured; S3 travel check '
             'needs them', 'shock body / reservoir / clevis lengths (eye-to-eye 445 and stroke 104 are aftermarket-spec)',
             'free (unladen) sag not published: shock.static_compression comes from the OM-art eyes']

# ═════════════════════════════════════ FRAME ═════════════════════════════════════
Fr = 'frame'
D(Fr, 'frame.type', 'chassis.frame_type', unit='text')
D(Fr, 'frame.oil_tank', 'engine.oil.system', unit='text', note='dry sump; oil carried in the frame down tube')
D(Fr, 'frame.oil_strainer.thread', 'frame.oil_strainer.thread', unit='mm', value=27, note='M27, 54 N.m')
D(Fr, 'frame.oil_strainer.oring', 'frame.oil_strainer.oring', unit='mm', value={'id': 25, 'cs': 3})
D(Fr, 'frame.oil_drain_bolt.thread', 'frame.oil_drain_bolt.thread', unit='mm', value=8,
  note='39 N.m (SM) / 26 N.m (US OM 2007)')
D(Fr, 'frame.oil_breather_tube', 'frame.oil_breather_tube', unit='mm', value={'d': 7.3, 'L': 335})
D(Fr, 'frame.engine_hangers', 'frame.engine_hangers', unit='text')
D(Fr, 'frame.engine_bolt_lengths', 'frame.engine_bolts_lengths', unit='mm',
  value=[{'d': 10, 'L': 109}, {'d': 10, 'L': 111}, {'d': 10, 'L': 114}, {'d': 8, 'L': 72, 'qty': 2},
         {'d': 8, 'L': 101, 'qty': 2}, {'d': 8, 'L': 65, 'qty': 2}, {'d': 8, 'L': 115}])
D(Fr, 'frame.sidestand_bolts', 'frame.sidestand_bolts', unit='text')
P(Fr, 'frame.part.main', '50100-MBN-670ZA (US) / 50100-MBN-650ZA (AU), NH146M silver', 'text', 'oem-manual',
  {'doc': 'FICHE-AU-2004', 'note': 'F-26 frame body (MODELING-SHEET 4)'}, verified=False)
P(Fr, 'frame.part.subframe', '50300-MBN-650 (removable aluminium subframe)', 'text', 'oem-manual',
  {'doc': 'FICHE-AU-2004', 'note': 'F-26 (MODELING-SHEET 4)'}, verified=False)
GAPS[Fr] += ['tube/spar centre-lines and sections (fit to OM art + photos)',
             'engine-mount coordinates other than the swingarm pivot (hanger plates hidden in the side views)',
             'subframe mount points', 'skid-plate outline (ground clearance 305 gives its lowest point)']

# ═════════════════════════════════════ ENGINE EXTERIOR ═════════════════════════════════════
Ee = 'engine_exterior'
D(Ee, 'engine.dry_weight', 'engine.dry_weight', unit='kg')
D(Ee, 'engine.cylinder.stud', 'engine.cylinder.stud', unit='mm', value={'d': 12, 'L': 187, 'qty': 4})
D(Ee, 'engine.cylinder.stud_projection', 'engine.cylinder.stud_projection', unit='mm', tol=1.0,
  note='stud projection above the crankcase deck, 167 +/- 1 (SM 1-13): bounds the cylinder + head stack height')
D(Ee, 'engine.cylinder.dowel', 'engine.cylinder.dowel', unit='mm', value={'d': 14, 'L': 20, 'qty': 2})
D(Ee, 'engine.head.nut', 'engine.cylinder_head.nut', unit='mm', value=10, qty=4, note='67 N.m')
D(Ee, 'engine.head.washer', 'engine.cylinder_head.washer', unit='mm', value={'d': 10.5, 'D': 24})
D(Ee, 'engine.spark_plug.thread', 'engine.spark_plug.thread', unit='mm', value=14)
D(Ee, 'engine.spark_plug.reach', 'engine.spark_plug.reach', unit='mm')
D(Ee, 'engine.spark_plug.hex', 'engine.spark_plug.hex', unit='mm')
D(Ee, 'engine.spark_plug.model', 'engine.spark_plug.model', unit='text')
D(Ee, 'engine.crankcase.drain_bolt', 'engine.crankcase.drain_bolt', unit='mm', value=12, note='25 N.m')
D(Ee, 'engine.crankcase.dowel', 'engine.crankcase.dowel', unit='mm', value={'d': 8, 'L': 14, 'qty': 2})
P(Ee, 'engine.clutch_cover_centre', [0.664, 0.490, 0.0], 'm', 'estimated', dsrc('engine.clutch_cover_centre_est'),
  tol=[0.04, 0.04, 0.0], verified=False, side='R',
  note='RIGHT crankcase (clutch) cover centre, ~ mainshaft axis; the old (wrong) crank reading (E2)')
crank = (760.0, 445.0)
cc = (664.0, 490.0)
cdist = math.hypot(crank[0] - cc[0], crank[1] - cc[1])
CHECKS.append(('crank-to-clutch-cover distance vs 43/71 primary pair (module ~1.9)', cdist,
               (43 + 71) * 1.875 / 2, 'mm', 25.0))
EST(Ee, 'engine.alternator_cover.od', 150.0, 'mm', 15.0,
    'circle fit r = 57.6 px x 1.305 mm/px on OM p.57 (LEFT side)', doc='OM-2007-ART',
    entry='dimensions.json#engine.crank_centre_est')
EST(Ee, 'engine.clutch_cover.od', 151.0, 'mm', 15.0,
    'circle fit r = 56.5 px x 1.339 mm/px on OM p.56 (RIGHT side)', doc='OM-2007-ART',
    entry='dimensions.json#engine.clutch_cover_centre_est')
EST(Ee, 'engine.oil_filter_cover.centre', [0.810, 0.512, 0.0], 'm', [0.04, 0.04, 0.0],
    'oil filter cover on p.56 (RIGHT side): circle fit px (1806.7, 1431.8) -> (810, 539) raw, y x0.975',
    doc='OM-2007-ART', side='R')
pts = {'case_bottom': (671, 369), 'skid_bottom': (670, 318), 'case_front': (880, 461), 'case_rear': (542, 528),
       'head_visible_top_front': (877, 761)}
for k, (x, y) in pts.items():
    EST(Ee, f'engine.envelope.{k}', [x / 1000, y / 1000, 0.0], 'm', [0.035, 0.035, 0.0],
        'OM p.57 line art (LEFT side), y x0.975', doc='OM-2007-ART', entry='dimensions.json#engine.envelope_points_est')
EST(Ee, 'engine.envelope.head_top', [0.830, 0.800, 0.0], 'm', [0.04, 0.05, 0.0],
    'head-cover top hidden by the tank in both views; x on the 13 deg axis through the crank; y above the visible '
    'top-front corner (0.761) and below the tank top', doc='OM-2007-ART')
GAPS[Ee] += ['crankcase width and cover depths (z)', 'cylinder/head outline and port positions',
             'head-cover height (hidden by the tank in the OM art)', 'water-pump cover outline (right side)']

# ═════════════════════════════════════ ENGINE INTERNALS ═════════════════════════════════════
Ei = 'engine_internals'
D(Ei, 'engine.bore', 'engine.bore', unit='mm', tol=0.0, note='nominal; cylinder ID 100.000-100.015 below')
D(Ei, 'engine.stroke', 'engine.stroke', unit='mm', tol=0.0,
  note='Cross-checked 2026-12-16 against Wiseco 2003 and Woessner 2022 (82.6); see followup.json#engine.stroke_check.')
D(Ei, 'engine.displacement', 'engine.displacement', unit='cm3')
DER(Ei, 'engine.displacement_calc', round(math.pi / 4 * 100.0 ** 2 * 82.6 / 1000, 1), 'cm3', 'pi/4 x bore^2 x stroke',
    ['engine.bore', 'engine.stroke'], tol=0.1)
D(Ei, 'engine.compression_ratio', 'engine.compression_ratio', unit='ratio')
FU(Ei, 'engine.rod_cc', 'engine.conrod.cc_length', unit='mm', tol=0.1,
  note='Fills dimensions.json gap engine.conrod.cc_length_est.',
  supersedes={'old': 140.0, 'tag': 'estimated', 'tol': 10.0, 'doc': 'SPECS-JS'})
FU(Ei, 'engine.conrod.big_end_bore', 'engine.conrod.big_end_bore', unit='mm', tol=0.01)
FU(Ei, 'engine.conrod.big_end_width', 'engine.conrod.big_end_width', unit='mm', tol=0.1,
  note='OEM big-end side clearance (engine.conrod.big_end_side_clearance) applies to this width.')
FU(Ei, 'engine.conrod.small_end_width', 'engine.conrod.small_end_width', unit='mm', tol=0.1)
FU(Ei, 'engine.conrod.overall_length', 'engine.conrod.overall_length', unit='mm', tol=0.2,
  note='Aftermarket rod outline; use for the eye outer radii (sum 49.75), not as an OEM figure.')
FU(Ei, 'engine.crank.pin_dia', 'engine.crank.pin_dia', unit='mm', tol=0.5)
FU(Ei, 'engine.crank.pin_length', 'engine.crank.pin_length', unit='mm', tol=1.0)
D(Ei, 'engine.cylinder.id', 'engine.cylinder.bore_id', unit='mm')
D(Ei, 'engine.cylinder.liner', 'engine.cylinder.liner', unit='text')
D(Ei, 'engine.piston.od', 'engine.piston.od', unit='mm', note='measured 20 mm from the skirt bottom')
D(Ei, 'engine.piston.pin_bore', 'engine.piston.pin_bore', unit='mm')
D(Ei, 'engine.piston.pin_od', 'engine.piston.pin_od', unit='mm')
D(Ei, 'engine.piston.pin_clip', 'engine.piston.pin_clip', unit='mm', value=23)
D(Ei, 'engine.piston.ring_gap_top', 'engine.piston.ring_gap_top', unit='mm')
D(Ei, 'engine.piston.ring_gap_second', 'engine.piston.ring_gap_second', unit='mm')
D(Ei, 'engine.piston.ring_gap_oil', 'engine.piston.ring_gap_oil', unit='mm')
FU(Ei, 'engine.piston.compression_height', 'engine.piston.compression_height_aftermarket', unit='mm', tol=1.0,
  supersedes={'old': 30.0, 'tag': 'estimated', 'tol': 5.0})
DER(Ei, 'engine.piston.crown_at_tdc', round(get('engine.rod_cc') + float(get('engine.stroke')) / 2 + get('engine.piston.compression_height'), 2),
    'mm', 'rod c-c + stroke/2 + compression height (along the cylinder axis, from the crank axis)',
    ['engine.rod_cc', 'engine.stroke', 'engine.piston.compression_height'], tol=1.1,
    note='Piston crown edge at TDC; the head-gasket face sits just above (deck clearance not published).')
D(Ei, 'engine.conrod.small_end_id', 'engine.conrod.small_end_id', unit='mm')
D(Ei, 'engine.conrod.big_end_side_clearance', 'engine.conrod.big_end_side_clearance', unit='mm')
D(Ei, 'engine.crank.runout_limit', 'engine.crank.runout_limit', unit='mm')
P(Ei, 'engine.crank.bearing_left', {'designation': '6308', 'd': 40, 'D': 90, 'B': 23}, 'mm', 'derived',
  dsrc('engine.crank.bearing_left'), verified=False, formula='ISO 15 table for the catalogue designation', inputs=[],
  partNo=DIMS['engine.crank.bearing_left'].get('partNo'))
D(Ei, 'engine.balancer.bearing', 'engine.crank.bearing_balancer', unit='mm', value={'d': 16, 'D': 44, 'B': 13})
D(Ei, 'engine.crank.seal_left', 'engine.crank.seal_left', unit='mm', value={'d': 34, 'D': 54, 'B': 6})
D(Ei, 'engine.crank.timing_sprocket', 'engine.crank.timing_sprocket', unit='teeth')
D(Ei, 'engine.cam.sprocket', 'engine.camshaft.sprocket', unit='teeth')
D(Ei, 'engine.cam.chain_links', 'engine.cam_chain.links', unit='links')
D(Ei, 'engine.cam.lobe_height_in', 'engine.camshaft.lobe_in', unit='mm')
D(Ei, 'engine.cam.lobe_height_ex', 'engine.camshaft.lobe_ex', unit='mm')
P(Ei, 'engine.cam.bearing', {'designation': '6904', 'd': 20, 'D': 37, 'B': 9, 'qty': 2}, 'mm', 'derived',
  [dsrc('engine.camshaft.bearing_r'), dsrc('engine.camshaft.bearing_l')], verified=False,
  formula='ISO 15 table', inputs=[])
D(Ei, 'engine.valve.in.head_dia', 'engine.valve.in_head_dia', unit='mm', tol=0.05, qty=2)
D(Ei, 'engine.valve.ex.head_dia', 'engine.valve.ex_head_dia', unit='mm', tol=0.05, qty=2)
D(Ei, 'engine.valve.in.stem_od', 'engine.valve.in_stem_od', unit='mm')
D(Ei, 'engine.valve.ex.stem_od', 'engine.valve.ex_stem_od', unit='mm')
D(Ei, 'engine.valve.guide_id', 'engine.valve.guide_id', unit='mm')
D(Ei, 'engine.valve.guide_projection', 'engine.valve.guide_projection', unit='mm')
D(Ei, 'engine.valve.seat_width_in', 'engine.valve.seat_width_in', unit='mm')
D(Ei, 'engine.valve.seat_width_ex', 'engine.valve.seat_width_ex', unit='mm')
D(Ei, 'engine.valve.seat_angle', 'engine.valve.seat_angle', unit='deg')
D(Ei, 'engine.valve.clearance_in', 'engine.valve.clearance_in', unit='mm')
D(Ei, 'engine.valve.clearance_ex', 'engine.valve.clearance_ex', unit='mm')
D(Ei, 'engine.valve.spring_inner_free', 'engine.valve_spring.inner_free', unit='mm')
D(Ei, 'engine.valve.spring_outer_free', 'engine.valve_spring.outer_free', unit='mm')
D(Ei, 'engine.rocker.id', 'engine.rocker.id', unit='mm')
D(Ei, 'engine.rocker.shaft_od', 'engine.rocker.shaft_od', unit='mm')
D(Ei, 'engine.rocker.roller', 'engine.rocker.roller', unit='mm', value={'d': 4, 'L': 10})
EST(Ei, 'engine.valve.in.lift', 9.5, 'mm', 1.5,
    'not published. src/data/specs.js estimate 9.5; L/D 0.25-0.27 for a 37 mm valve. Cam lobe heights '
    '(41.158-41.398) cannot give lift without the base circle and rocker ratio.', doc='SPECS-JS')
EST(Ei, 'engine.valve.ex.lift', 9.0, 'mm', 1.5,
    'not published. src/data/specs.js estimate 9.0; L/D ~0.28 for a 32 mm valve.', doc='SPECS-JS')
for k, dk in (('ivo_btdc', 'in_open'), ('ivc_abdc', 'in_close'), ('evo_bbdc', 'ex_open'), ('evc_atdc', 'ex_close')):
    D(Ei, f'engine.timing.{k}', f'engine.valve_timing.{dk}', unit='deg', note='at 1 mm lift (SM 1-4)')
ivo, ivc, evo, evc = 15, 45, 45, 15
DER(Ei, 'engine.timing.crank_deg', {'ivo': -ivo, 'ivc': 180 + ivc, 'evo': 540 - evo, 'evc': 720 + evc}, 'deg',
    'BikeModel.engineParams convention (bike-model.js defaults ivo -10 / ivc 220 / evo 500 / evc 730): '
    'ivo = -IVO_BTDC, ivc = 180 + IVC_ABDC, evo = 540 - EVO_BBDC, evc = 720 + EVC_ATDC',
    ['engine.timing.ivo_btdc', 'engine.timing.ivc_abdc', 'engine.timing.evo_bbdc', 'engine.timing.evc_atdc'], tol=0.0,
    note='0 deg = the TDC at which the intake opens, as the contract defaults imply.')
D(Ei, 'engine.ignition.initial', 'electrical.timing_initial', unit='deg BTDC', note='at 1,300 rpm')
D(Ei, 'engine.ignition.full', 'electrical.timing_full', unit='deg BTDC', note='at 3,500 rpm')
D(Ei, 'engine.primary.drive_teeth', 'engine.primary.drive_teeth', unit='teeth')
D(Ei, 'engine.primary.driven_teeth', 'engine.primary.driven_teeth', unit='teeth')
D(Ei, 'engine.primary.ratio', 'engine.primary.ratio', unit='ratio')
for g in range(1, 6):
    suf = {1: 'st', 2: 'nd', 3: 'rd'}.get(g, 'th')
    t = nums(DIMS[f'engine.gearbox.{g}{suf}_teeth']['value'])
    D(Ei, f'engine.gear.{g}.teeth', f'engine.gearbox.{g}{suf}_teeth', unit='teeth',
      value={'countershaft': int(t[0]), 'mainshaft': int(t[1])})
    D(Ei, f'engine.gear.{g}.ratio', f'engine.gearbox.{g}{suf}_ratio', unit='ratio')
    CHECKS.append((f'gear {g} ratio from teeth', t[0] / t[1], float(DIMS[f'engine.gearbox.{g}{suf}_ratio']['value']),
                   'ratio', 0.0015))
CHECKS.append(('primary ratio from teeth', 71 / 43, 1.651, 'ratio', 0.0006))
S(Ei, 'engine.gearbox.type', 'drive_train', 2, 'Transmission', unit='text')
S(Ei, 'engine.gearbox.shift_pattern', 'drive_train', 11, 'Gearshift pattern', unit='text')
for k, dk in (('mainshaft_od_m4', 'engine.gearbox.mainshaft_od_m4'), ('countershaft_od_c1', 'engine.gearbox.countershaft_od_c1'),
              ('countershaft_od_c2', 'engine.gearbox.countershaft_od_c2'), ('countershaft_od_c3', 'engine.gearbox.countershaft_od_c3'),
              ('gear_id_m4m5c2', 'engine.gearbox.gear_id_m4m5c2'), ('gear_id_c1', 'engine.gearbox.gear_id_c1'),
              ('gear_id_c3', 'engine.gearbox.gear_id_c3')):
    D(Ei, f'engine.gearbox.{k}', dk, unit='mm')
D(Ei, 'engine.gearbox.bearing_6204', 'engine.gearbox.bearing_6204', unit='mm', value={'designation': '6204', 'd': 20, 'D': 47, 'B': 14})
D(Ei, 'engine.gearbox.bearing_6305', 'engine.gearbox.bearing_6305', unit='mm', value={'designation': '6305', 'd': 25, 'D': 62, 'B': 17})
D(Ei, 'engine.gearbox.bearing_5205', 'engine.gearbox.bearing_5205', unit='mm', value={'designation': '5205', 'd': 25, 'D': 52, 'B': 20.6})
D(Ei, 'engine.gearbox.countershaft_seal', 'engine.gearbox.countershaft_seal', unit='mm', value={'d': 25, 'D': 36, 'B': 5})
D(Ei, 'engine.shift.fork_id', 'engine.shift.fork_id', unit='mm')
D(Ei, 'engine.shift.fork_claw', 'engine.shift.fork_claw_thickness', unit='mm')
D(Ei, 'engine.shift.fork_shaft_od', 'engine.shift.fork_shaft_od', unit='mm')
D(Ei, 'engine.shift.drum_od_r', 'engine.shift.drum_od_r', unit='mm')
D(Ei, 'engine.shift.drum_od_l', 'engine.shift.drum_od_l', unit='mm')
D(Ei, 'engine.clutch.friction_a', 'engine.clutch.friction_A_thickness', unit='mm', qty=6)
D(Ei, 'engine.clutch.friction_b', 'engine.clutch.friction_B_thickness', unit='mm', qty=1)
D(Ei, 'engine.clutch.plates', 'engine.clutch.plates', unit='pcs', value=6)
D(Ei, 'engine.clutch.spring_free', 'engine.clutch.spring_free', unit='mm')
D(Ei, 'engine.clutch.outer_id', 'engine.clutch.outer_id', unit='mm')
D(Ei, 'engine.clutch.outer_guide_od', 'engine.clutch.outer_guide_od', unit='mm')
D(Ei, 'engine.mainshaft.od_at_clutch', 'engine.mainshaft.od_at_clutch', unit='mm')
D(Ei, 'engine.kick.idle_gear_teeth', 'engine.kick.idle_gear_teeth', unit='teeth', value={'large': 36, 'small': 24})
D(Ei, 'engine.kick.spindle_od', 'engine.kick.spindle_od', unit='mm')
D(Ei, 'engine.oil_pump.tip_clearance', 'engine.oil_pump.tip_clearance', unit='mm')
D(Ei, 'engine.oil_pump.body_clearance', 'engine.oil_pump.body_clearance', unit='mm')
D(Ei, 'engine.oil.capacity_total', 'engine.oil.capacity_total', unit='L')
GAPS[Ei] += ['valve lift is EST; rod c-c / rod eyes / piston compression height are aftermarket-part figures (OEM rod and piston not published)', 'crank web/flywheel diameters and widths',
             'valve included angles and cam/rocker geometry of the radial head', 'gear module/face widths',
             'balancer shaft position']

# ═════════════════════════════════════ COOLING ═════════════════════════════════════
Co = 'cooling'
D(Co, 'cooling.capacity', 'cooling.capacity', unit='L')
D(Co, 'cooling.reserve', 'cooling.reserve', unit='L')
D(Co, 'cooling.cap_pressure', 'cooling.cap_pressure', unit='kPa')
D(Co, 'cooling.thermostat_open', 'cooling.thermostat_open', unit='degC')
D(Co, 'cooling.radiators', 'cooling.radiators', unit='text', note='one each side of the down tube, behind the shrouds')
D(Co, 'cooling.water_pump.bearing', 'cooling.water_pump.bearing', unit='mm', value={'designation': '6001', 'd': 12, 'D': 28, 'B': 8})
D(Co, 'cooling.water_pump.seal', 'cooling.water_pump.seal', unit='mm', value={'d': 12, 'D': 22, 'B': 5})
D(Co, 'cooling.thermostat_oring', 'cooling.thermostat_oring', unit='mm', value={'id': 47.5, 'cs': 2})
P(Co, 'cooling.coolant_reserve.side', 'L', 'side', 'oem-manual', dsrc('layout.side.coolant_reserve'), verified=True)
GAPS[Co] += ['radiator core sizes and positions (not published)', 'hose routing (SM 1-20..1-22 figures only)']

# ═════════════════════════════════════ DRIVETRAIN ═════════════════════════════════════
Dr = 'drivetrain'
D(Dr, 'drive.sprocket.front.teeth', 'drive.sprocket.front_teeth_us', unit='teeth',
  alt=[{'value': 15, 'appliesTo': 'U (Australia)', 'source': dsrc('drive.sprocket.front_teeth_u')}])
D(Dr, 'drive.sprocket.rear.teeth', 'drive.sprocket.rear_teeth_us', unit='teeth',
  alt=[{'value': 41, 'appliesTo': 'U (Australia)', 'source': dsrc('drive.sprocket.rear_teeth_u')}])
D(Dr, 'drive.chain.size', 'drive.chain.size', unit='text', value='520')
D(Dr, 'drive.chain.pitch', 'drive.chain.pitch', unit='mm', tol=0.0)
P(Dr, 'drive.chain.links', 110, 'links', 'oem-manual', dsrc('drive.chain.links_ed'), verified=True,
  appliesTo='ED/DK printed; US uses the same 14/48 sprockets and the same chain part (assumed 110)',
  alt=[{'value': 108, 'appliesTo': 'U (15/41)', 'source': dsrc('drive.chain.links_u')}])
P(Dr, 'drive.chain.roller_dia', 10.16, 'mm', 'derived', {'doc': 'STD', 'note': '#520 roller 0.400 in'},
  tol=0.05, verified=True, formula='0.400 in x 25.4', inputs=['drive.chain.size'])
P(Dr, 'drive.chain.inner_width', 6.35, 'mm', 'derived', {'doc': 'STD', 'note': '#520 inner width 1/4 in'},
  tol=0.05, verified=True, formula='0.25 in x 25.4', inputs=['drive.chain.size'])
D(Dr, 'drive.chain.model', 'drive.chain.oem_model', unit='text')
D(Dr, 'drive.chain.slack', 'drive.chain.slack', unit='mm')
D(Dr, 'drive.chain.length_41pins_new', 'drive.chain.length_41pins_new', unit='mm')
D(Dr, 'drive.chain.length_41pins_limit', 'drive.chain.length_41pins_limit', unit='mm')
D(Dr, 'drive.final_ratio', 'drive.final_ratio_ed', unit='ratio', note='48/14, ED/DK and USA')
for n, dk in ((14, 'drive.sprocket.front_14_pitch_dia'), (48, 'drive.sprocket.rear_48_pitch_dia')):
    end = 'front' if n == 14 else 'rear'
    pdv = float(get('drive.chain.pitch')) / math.sin(math.pi / n)
    DER(Dr, f'drive.sprocket.{end}.pitch_dia', round(pdv, 3), 'mm', f'p / sin(180/{n}) = 15.875 / sin({180 / n:.4f})',
        [f'drive.sprocket.{end}.teeth', 'drive.chain.pitch'], tol=0.05, sourceEntry='dimensions.json#' + dk)
for k, dk in (('spline_count', 'drive.sprocket.front.spline_count'), ('spline_major', 'drive.sprocket.front.spline_major'),
              ('spline_minor', 'drive.sprocket.front.spline_minor'), ('boss_dia', 'drive.sprocket.front.boss_dia'),
              ('width', 'drive.sprocket.front.width')):
    D(Dr, f'drive.sprocket.front.{k}', dk, unit='pcs' if k == 'spline_count' else 'mm', tol=0.5 if k != 'spline_count' else None)
D(Dr, 'drive.sprocket.front.bolts', 'drive.sprocket.front.bolts', unit='text', value='2 x M6',
  note='drive sprocket bolt 12 N.m (SM 1-12)')
for k, dk in (('pcd', 'drive.sprocket.rear.pcd'), ('centre_bore', 'drive.sprocket.rear.centre_bore'),
              ('bolt_hole', 'drive.sprocket.rear.bolt_hole'), ('bolt_count', 'drive.sprocket.rear.bolt_count')):
    D(Dr, f'drive.sprocket.rear.{k}', dk, unit='pcs' if k == 'bolt_count' else 'mm', tol=0.5 if k != 'bolt_count' else None)
S(Dr, 'drive.sprocket.rear.nut_torque', 'torque_values', 83, 'Driven sprocket nut', unit='N.m')
N1, N2 = int(get('drive.sprocket.front.teeth')), int(get('drive.sprocket.rear.teeth'))
LINKS, PITCH_ = int(get('drive.chain.links')), float(get('drive.chain.pitch'))
A = ((N2 - N1) / (2 * math.pi)) ** 2
cp = ((LINKS - (N1 + N2) / 2) + math.sqrt((LINKS - (N1 + N2) / 2) ** 2 - 8 * A)) / 4
Cdist = cp * PITCH_
DER(Dr, 'drive.chain.centre_distance', round(Cdist, 1), 'mm',
    f'solve 2c + (N1+N2)/2 + ((N2-N1)/2pi)^2 / c = links (c in pitches): c = {cp:.3f} -> {Cdist:.1f} mm',
    ['drive.chain.links', 'drive.sprocket.front.teeth', 'drive.sprocket.rear.teeth', 'drive.chain.pitch'], tol=8.0,
    note='tight-chain approximation; 20-30 mm slack shortens it by ~1.5 mm. tol = half a pitch.')
EST(Dr, 'drive.chain.line_z', -0.090, 'm', 0.015,
    'chain/sprocket mid-plane, LEFT (E1). Must clear the 110 mm tyre: half-width 55 + >=20 clearance + half chain '
    '~9 => >= 84 mm. Typical big-single chain line 85-100 mm. Not published.')
GAPS[Dr] += ['exact chain line (z) and sprocket offsets', 'chain guide / slider / roller positions (F-20 diagram)']

# chassis hard point: countershaft on the ILL direction from the rear axle, at the chain-derived centre distance
ill = get('drive.countershaft_ill')
ill = (ill[0] * 1000, ill[1] * 1000)
dx, dy = ill[0], ill[1] - R_r
dl = math.hypot(dx, dy)
cs = (dx / dl * Cdist, R_r + dy / dl * Cdist)
DER(C, 'drive.countershaft', [r4(cs[0] / 1000), r4(cs[1] / 1000), 0.0], 'm',
    f'rear axle + unit(countershaft_ill - rear axle) x C, C = drive.chain.centre_distance = {Cdist:.1f} mm',
    ['chassis.axle.rear', 'drive.countershaft_ill', 'drive.chain.centre_distance'],
    tol=[0.03, 0.03, 0.0],
    note=f'Shaft axis (z = 0; the sprocket plane is drive.chain.line_z). The ILL reading is {dl:.0f} mm from the '
         f'axle; {LINKS} links on {N1}/{N2} T need {Cdist:.0f} mm at the published wheelbase, so the point is '
         f'moved {Cdist - dl:+.0f} mm along the same line (inside the +/-30 mm ILL tolerance) so that check D2 holds.')
CHECKS.append(('countershaft-to-axle: OM art vs chain-derived centre distance', dl, Cdist, 'mm', 30.0))

# ═════════════════════════════════════ INTAKE / FUEL ═════════════════════════════════════
I = 'intake_fuel'
D(I, 'fuel.carb.model', 'fuel.carb.model_ed', unit='text',
  alt=[{'value': 'Keihin PE78D', 'appliesTo': 'U', 'source': dsrc('fuel.carb.model_u')}])
D(I, 'fuel.carb.bore', 'fuel.carb.bore', unit='mm', tol=0.0,
  alt=[{'value': 40, 'appliesTo': 'US press release', 'source': dsrc('fuel.carb.bore_us')}],
  note='C3: SM 42 mm throttle bore vs press "Keihin 40 mm"; SM value used for geometry.', conflict='C3')
D(I, 'fuel.carb.main_jet', 'fuel.carb.main_jet_ed', unit='text')
D(I, 'fuel.carb.slow_jet', 'fuel.carb.slow_jet', unit='text')
D(I, 'fuel.carb.float_level', 'fuel.carb.float_level', unit='mm')
D(I, 'fuel.carb.idle_rpm', 'fuel.carb.idle', unit='rpm', tol=100)
D(I, 'fuel.carb.insulator_clamp_gap', 'fuel.carb.insulator_clamp_gap', unit='mm', tol=1.0)
D(I, 'fuel.throttle_freeplay', 'fuel.throttle_freeplay', unit='mm')
D(I, 'fuel.tank.capacity', 'fuel_tank.capacity', unit='L', tol=0.0)
D(I, 'fuel.tank.reserve', 'fuel_tank.reserve_us', unit='L',
  alt=[{'value': 4.5, 'appliesTo': 'SM ED/DK/U as printed (probably an error)', 'source': dsrc('fuel_tank.reserve')}],
  conflict='C3')
D(I, 'air.filter', 'air.filter', unit='text')
D(I, 'air.connecting_tube_band', 'air.connecting_tube_band', unit='mm', value=68,
  note='band 95018-68250: airbox-to-carb boot clamp diameter ~68 mm')
D(I, 'air.vinyl_tube', 'air.vinyl_tube', unit='mm', value={'id': 11, 'od': 15, 'L': 45})
EST(I, 'fuel.carb.centre', [0.674, 0.667, 0.0], 'm', [0.04, 0.04, 0.02],
    'carburettor body behind the cylinder, OM p.57 (choke-lever / idle-speed arrows) px (1800, 1340) -> '
    '(674, 684) raw, y x0.975', doc='OM-2007-ART')
GAPS[I] += ['airbox outline and volume', 'tank outer dimensions (only the cap top and the seat junction are read)',
            'carb body dimensions (no Keihin PE drawing collected)']

# ═════════════════════════════════════ EXHAUST ═════════════════════════════════════
X = 'exhaust'
D(X, 'exhaust.layout', 'exhaust.headers', unit='text', note='two stainless head pipes (R 18320-MBN-670, '
  'L 18420-MBN-670) into one; single muffler with spark arrester, RIGHT side')
D(X, 'exhaust.joint_nut', 'exhaust.joint_nut', unit='mm', value=8, qty=4, note='18 N.m')
D(X, 'exhaust.gasket', 'exhaust.gasket', unit='pcs', value=2)
S(X, 'exhaust.clamp_bolt.torque', 'torque_values', 53, 'Exhaust pipe clamp', unit='N.m')
S(X, 'exhaust.muffler_mount.torque', 'torque_values', 55, 'Muffler mounting', unit='N.m')
S(X, 'exhaust.spark_arrester_bolt.torque', 'torque_values', 62, 'Spark arrester', unit='N.m')
P(X, 'exhaust.muffler.end', [-0.198, 0.890, 0.150], 'm', 'estimated',
  {'doc': 'OM-2007-ART', 'note': 'spark-arrester end cap, both views (see chassis exhaust.outlet)'},
  tol=[0.03, 0.03, 0.03], verified=False, side='R')
P(X, 'exhaust.muffler.front', [0.05, 0.89, 0.14], 'm', 'estimated',
  {'doc': 'OM-2007-ART', 'note': 'canister front (MODELING-SHEET 3)'}, tol=[0.04, 0.04, 0.03], verified=False, side='R')
EST(X, 'exhaust.header.od', 38.0, 'mm', 6.0, 'header pipe OD not published (MODELING-PLAN: unknown, EST)')
EST(X, 'exhaust.muffler.body_dia', 110.0, 'mm', 20.0, 'oval aluminium canister; size not published; fit to photos')
GAPS[X] += ['header routing (ports, bends) and OD', 'muffler canister dimensions']

# ═════════════════════════════════════ BODYWORK ═════════════════════════════════════
Bw = 'bodywork'
P(Bw, 'bodywork.tank.capacity', 10.0, 'L', 'oem-manual', dsrc('fuel_tank.capacity'), verified=True,
  note='BW2 check target for a closed tank model')
P(Bw, 'bodywork.seat.rear_top', [0.182, 0.992, 0.0], 'm', 'estimated', {'doc': 'OM-2007-ART', 'note': 'MODELING-SHEET 3'},
  tol=[0.03, 0.03, 0.0], verified=False)
P(Bw, 'bodywork.seat.front_at_tank', [0.799, 1.048, 0.0], 'm', 'estimated',
  {'doc': 'OM-2007-ART', 'note': 'MODELING-SHEET 3; re-read on both views 2026-12-16: (0.812, 1.051) p.56, (0.789, 1.041) p.57'},
  tol=[0.03, 0.03, 0.0], verified=False)
EST(Bw, 'bodywork.tank.front_top', [1.027, 1.066, 0.0], 'm', [0.04, 0.04, 0.0],
    'tank front-top corner on p.56: (1027, 1093) raw, y x0.975', doc='OM-2007-ART')
EST(Bw, 'bodywork.tank.width', 0.30, 'm', 0.05, 'max tank/shroud width not published; narrow 10 L MX-style tank')
EST(Bw, 'bodywork.shroud.bottom', [0.936, 0.728, 0.0], 'm', [0.04, 0.04, 0.0],
    'radiator-shroud lower edge on p.57: (936, 747) raw, y x0.975', doc='OM-2007-ART')
P(Bw, 'bodywork.front_fender.tip', [1.667, 0.923, 0.0], 'm', 'estimated', {'doc': 'OM-2007-ART', 'note': 'MODELING-SHEET 3'},
  tol=[0.03, 0.03, 0.0], verified=False)
EST(Bw, 'bodywork.front_plate.span_y', [0.955, 1.248], 'm', 0.04,
    'US front number plate vertical extent on p.57, y x0.975', doc='OM-2007-ART')
GAPS[Bw] += ['tank, seat, shroud, side-cover outlines in plan view (widths)', 'rear fender (ED long fender + plate)']

# ═════════════════════════════════════ ELECTRICAL ═════════════════════════════════════
El = 'electrical'
D(El, 'electrical.ignition', 'electrical.ignition', unit='text')
D(El, 'electrical.headlight', 'electrical.headlight_bulb_us', unit='text',
  alt=[{'value': '12V 35/35W', 'appliesTo': 'ED/DK/U', 'source': dsrc('electrical.headlight_bulb')}])
D(El, 'electrical.tail', 'electrical.tail_bulb_us', unit='text',
  alt=[{'value': '12V 21/5W', 'appliesTo': 'ED/DK/U', 'source': dsrc('electrical.tail_bulb')}])
D(El, 'electrical.turn_signals', 'electrical.turn_bulb', unit='text', appliesTo='DK/U')
D(El, 'electrical.meter_bulb', 'electrical.meter_bulb', unit='text', appliesTo='ED/DK/U')
D(El, 'electrical.alternator_output', 'electrical.alternator_output_us', unit='kW')
D(El, 'electrical.regulated_voltage', 'electrical.regulated_voltage', unit='V')
S(El, 'electrical.battery', 'electrical', 25, 'Battery', unit='text')
D(El, 'electrical.horn', 'electrical.horn', unit='text', appliesTo='ED/DK/U')
D(El, 'electrical.spark_plug_gap', 'engine.spark_plug.gap', unit='mm')
GAPS[El] += ['lamp housing dimensions', 'harness routing (SM 1-20..1-22 figures)']

# ═════════════════════════════════════ CONTROLS ═════════════════════════════════════
Ct = 'controls'
D(Ct, 'controls.handlebar', 'controls.handlebar', unit='text')
EST(Ct, 'controls.handlebar.width', 0.80, 'm', 0.03,
    'not published; must be below the 0.825 OEM overall width measured over the handguards (MODELING-SHEET 4)')
D(Ct, 'controls.handlebar.clamp_bolts', 'controls.handlebar_clamp_bolts', unit='mm', value={'d': 8, 'L': 42, 'qty': 4})
D(Ct, 'controls.brake_pedal.height', 'controls.brake_pedal_height', unit='mm')
D(Ct, 'controls.brake_pedal.pivot_bolt', 'controls.brake_pedal_bolt', unit='mm', value=8,
  note='25 N.m (SM 1-15) / 26 N.m (chapter text)')
D(Ct, 'controls.footpeg.bolts', 'controls.footpeg_bolts', unit='mm', value=10, qty=2, note='54 N.m')
D(Ct, 'controls.pedal_seal', 'controls.pedal_seal', unit='mm', value={'d': 15, 'D': 20, 'B': 2.5})
D(Ct, 'controls.clutch_lever.freeplay', 'engine.clutch.lever_freeplay', unit='mm')
D(Ct, 'controls.decomp_lever.freeplay', 'engine.decomp.lever_freeplay', unit='mm')
D(Ct, 'controls.kick_pedal.bolt', 'engine.kick.pedal_bolt', unit='mm', value=8, note='37 N.m')
GAPS[Ct] += ['handlebar bend (rise, sweep)', 'lever and pedal shapes', 'sidestand geometry (F-18)']

# ═════════════════════════════════════ FASTENERS ═════════════════════════════════════
Fa = 'fasteners'
std = [(0, '5 mm hex'), (1, '6 mm hex'), (2, '8 mm hex'), (3, '10 mm hex'), (4, '12 mm hex'), (5, '5 mm screw'),
       (6, '6 mm screw'), (7, '6 mm flange bolt (8 mm head)'), (8, '6 mm flange bolt (10 mm head)'),
       (9, '8 mm flange'), (10, '10 mm flange')]
for idx, label in std:
    slug = re.sub(r'[^a-z0-9]+', '_', label.lower()).strip('_')
    S(Fa, f'fastener.std_torque.{slug}', 'torque_values', idx, label.split(' (')[0], unit='N.m')
joints = [
    ('front_axle', 71, 'Front axle'), ('rear_axle_nut', 85, 'Rear axle nut'), ('swingarm_pivot_nut', 86, 'Swingarm pivot nut'),
    ('swingarm_pivot_lock_nut', 96, 'Swingarm pivot lock nut'), ('shock_upper_nut', 87, 'Shock absorber mounting nut (upper)'),
    ('shock_lower_nut', 88, 'Shock absorber mounting nut (lower)'), ('steering_stem_nut', 81, 'Steering stem nut'),
    ('top_bridge_pinch', 76, 'Top bridge pinch'), ('bottom_bridge_pinch', 77, 'Bottom bridge pinch'),
    ('fork_cap', 75, 'Fork cap bolt'), ('fork_centre_bolt', 73, 'Fork center bolt'),
    ('axle_holder_nut', 72, 'Axle holder nut'), ('front_disc_bolt', 70, 'Front brake disc bolt'),
    ('rear_disc_bolt', 82, 'Rear brake disc bolt'), ('front_caliper_mount', 104, 'Front caliper mounting'),
    ('brake_hose_oil_bolt', 99, 'Brake hose oil bolt'), ('driven_sprocket_nut', 83, 'Driven sprocket nut'),
    ('drive_sprocket_bolt', 28, 'Drive sprocket bolt'), ('engine_hanger_8', 67, 'Engine hanger plate nut (8'),
    ('engine_hanger_10', 68, 'Engine hanger plate nut (10'), ('footpeg_mount', 69, 'Right footpeg'),
    ('cylinder_head_nut', 29, 'Cylinder head 10 mm nut'), ('flywheel_bolt', 44, 'Flywheel bolt'),
    ('clutch_centre_nut', 38, 'Clutch center lock nut'), ('primary_gear_nut', 39, 'Primary drive gear nut'),
    ('spark_plug', 14, 'Spark plug'), ('exhaust_joint_nut', 52, 'Exhaust pipe joint nut'),
    ('muffler_mount', 55, 'Muffler mounting'), ('spoke_nipple', 63, 'Spoke'), ('rim_lock', 64, 'Rim lock'),
    ('sidestand_pivot_nut', 61, 'Side stand pivot nut'), ('oil_strainer', 65, 'Down tube oil strainer'),
    ('frame_drain_bolt', 58, 'Down tube (frame oil tank) drain'), ('crankcase_drain_bolt', 12, 'Crankcase oil drain'),
]
for slug, idx, must in joints:
    S(Fa, f'fastener.torque.{slug}', 'torque_values', idx, must, unit='N.m')
P(Fa, 'fastener.bolt.disc', {'d': 6, 'L': 17, 'qty_front': 4, 'qty_rear': 4}, 'mm', 'oem-manual',
  [dsrc('front.brake.disc_bolts'), dsrc('rear.brake.disc_bolts')], verified=False)
P(Fa, 'fastener.bolt.engine_hangers', get('frame.engine_bolt_lengths'), 'mm', 'oem-manual',
  dsrc('frame.engine_bolts_lengths'), verified=False, note='same list as frame.engine_bolt_lengths')
GAPS[Fa] += ['bolt-head standard (Honda flange bolt across-flats per size) comes from the shared std_parts table '
             '(MODELING-PLAN 0.5)']


# ═════════════════════════════════════ HARD-POINT SET + KEYMAP ═════════════════════════════════════
HARD_POINTS = [
    'vehicle.wheelbase', 'vehicle.length', 'vehicle.width', 'vehicle.height',
    'chassis.caster_deg', 'chassis.trail', 'chassis.fork_offset_total', 'chassis.clamp_offset', 'chassis.fork_spacing',
    'chassis.head.top', 'chassis.head.bottom', 'chassis.swingarm.pivot', 'chassis.swingarm.length',
    'chassis.shock.eye_upper', 'chassis.shock.eye_lower', 'chassis.shock.eye_to_eye',
    'engine.crank_centre', 'engine.cyl_tilt_deg', 'engine.bore', 'engine.stroke', 'engine.rod_cc',
    'drive.countershaft', 'drive.sprocket.front.teeth', 'drive.sprocket.rear.teeth', 'drive.chain.pitch',
    'drive.chain.links',
    'wheel.front.tyre.od', 'wheel.rear.tyre.od',
    *[f'wheel.{e}.{k}' for e in ('front', 'rear') for k in ('rim.bead_seat_dia', 'rim.width', 'spokes', 'hub_to_rim_offset')],
    *[f'brake.{e}.disc.{k}' for e in ('front', 'rear') for k in ('od', 'id', 'thk', 'bolts', 'bolt_pcd')],
    'rider.seat_low_point', 'rider.footpeg', 'rider.grip',
    'layout.side.chain', 'layout.side.disc_front', 'layout.side.disc_rear', 'layout.side.exhaust',
]
# task extras (MODELING-PLAN 0.3 brief): also required in chassis.json
CHASSIS_REQUIRED = ['chassis.axle.rear', 'chassis.axle.front', 'chassis.head.axis_ground', 'wheel.front.radius',
                    'wheel.rear.radius', 'rider.h_point', 'lights.headlight', 'lights.tail', 'exhaust.outlet',
                    'bodywork.fuel_cap_top', 'chassis.travel.front', 'chassis.travel.rear']


def entries_of(rec, alts=False):
    out = []
    if alts:
        for a in rec.get('alt', []) or []:
            s = a.get('source') or {}
            if isinstance(s, dict) and s.get('entry'):
                out.append(s['entry'])
        return out
    srcs = rec['source'] if isinstance(rec['source'], list) else [rec['source']]
    for s in srcs:
        if s.get('entry'):
            out.append(s['entry'])
    if rec.get('sourceEntry'):
        out.append(rec['sourceEntry'])
    return out


def keymap():
    km = {}
    for key, table in OWNER.items():
        rec = TABLES[table][key]
        direct = entries_of(rec)
        via = []
        stack = list(rec.get('inputs') or [])
        seen = set()
        while stack:
            k = stack.pop()
            if k in seen or k not in OWNER:
                continue
            seen.add(k)
            r = TABLES[OWNER[k]][k]
            via += entries_of(r)
            stack += list(r.get('inputs') or [])
        km[key] = {'file': table + '.json', 'tag': rec['tag'], 'entries': sorted(set(direct)),
                   'viaInputs': sorted(set(via) - set(direct))}
        alt = entries_of(rec, alts=True)
        if alt:
            km[key]['altEntries'] = sorted(set(alt))
        if rec.get('inputs'):
            km[key]['inputs'] = rec['inputs']
        if key in HARD_POINTS:
            km[key]['hardPoint'] = True
    return km


# ═════════════════════════════════════ geometry.js ═════════════════════════════════════
def gv(key):
    return get(key)


def m(key):  # mm -> m for scalar mm params
    return round(float(gv(key)) / 1000, 6)


def build_geometry():
    fa = gv('chassis.axle.front')
    geo = {
        'wheelbase': m('vehicle.wheelbase'),
        'frontWheelRadius': gv('wheel.front.radius'),
        'rearWheelRadius': gv('wheel.rear.radius'),
        'frontAxle': fa,
        'rearAxle': gv('chassis.axle.rear'),
        'swingarmPivot': gv('chassis.swingarm.pivot'),
        'rakeDeg': gv('chassis.caster_deg'),
        'trail': m('chassis.trail'),
        'frontTravel': m('chassis.travel.front'),
        'rearTravel': m('chassis.travel.rear'),
        'seat': gv('rider.seat_low_point'),
        'footpeg': gv('rider.footpeg'),
        'grip': gv('rider.grip'),
        'headlight': gv('lights.headlight'),
        'tailLight': gv('lights.tail'),
        'exhaustOutlet': gv('exhaust.outlet'),
        'massKg': gv('vehicle.mass_wet'),
        'comHeight': gv('vehicle.com_height'),
    }
    prov_map = {
        'wheelbase': 'vehicle.wheelbase', 'frontWheelRadius': 'wheel.front.radius', 'rearWheelRadius': 'wheel.rear.radius',
        'frontAxle': 'chassis.axle.front', 'rearAxle': 'chassis.axle.rear', 'swingarmPivot': 'chassis.swingarm.pivot',
        'rakeDeg': 'chassis.caster_deg', 'trail': 'chassis.trail', 'frontTravel': 'chassis.travel.front',
        'rearTravel': 'chassis.travel.rear', 'seat': 'rider.seat_low_point', 'footpeg': 'rider.footpeg',
        'grip': 'rider.grip', 'headlight': 'lights.headlight', 'tailLight': 'lights.tail',
        'exhaustOutlet': 'exhaust.outlet', 'massKg': 'vehicle.mass_wet', 'comHeight': 'vehicle.com_height',
    }
    t = gv('engine.timing.crank_deg')
    eng = {
        'crankCenter': gv('engine.crank_centre'),
        'cylinderAxis': gv('engine.cyl_axis'),
        'stroke': m('engine.stroke'),
        'rodLength': m('engine.rod_cc'),
        'valveLiftIn': m('engine.valve.in.lift'),
        'valveLiftEx': m('engine.valve.ex.lift'),
        'ivo': t['ivo'], 'ivc': t['ivc'], 'evo': t['evo'], 'evc': t['evc'],
        'bore': m('engine.bore'),
        'cylinderTiltDeg': gv('engine.cyl_tilt_deg'),
        'valveHeadIn': m('engine.valve.in.head_dia'),
        'valveHeadEx': m('engine.valve.ex.head_dia'),
        'pinDia': round(23.0 / 1000, 6),
    }
    eng_prov = {
        'crankCenter': 'engine.crank_centre', 'cylinderAxis': 'engine.cyl_axis', 'stroke': 'engine.stroke',
        'rodLength': 'engine.rod_cc', 'valveLiftIn': 'engine.valve.in.lift', 'valveLiftEx': 'engine.valve.ex.lift',
        'ivo': 'engine.timing.crank_deg', 'ivc': 'engine.timing.crank_deg', 'evo': 'engine.timing.crank_deg',
        'evc': 'engine.timing.crank_deg', 'bore': 'engine.bore', 'cylinderTiltDeg': 'engine.cyl_tilt_deg',
        'valveHeadIn': 'engine.valve.in.head_dia', 'valveHeadEx': 'engine.valve.ex.head_dia',
        'pinDia': 'engine.piston.pin_od',
    }
    hp = {
        'steeringAxisGround': gv('chassis.head.axis_ground'), 'steeringAxisDir': gv('chassis.head.axis_dir'),
        'headTop': gv('chassis.head.top'), 'headBottom': gv('chassis.head.bottom'),
        'forkOffsetTotal': m('chassis.fork_offset_total'), 'clampOffset': m('chassis.clamp_offset'),
        'axleLead': m('chassis.axle_lead'), 'forkSpacing': m('chassis.fork_spacing'),
        'swingarmLength': gv('chassis.swingarm.length'),
        'shockEyeUpper': gv('chassis.shock.eye_upper'), 'shockEyeLower': gv('chassis.shock.eye_lower'),
        'shockEyeToEye': gv('chassis.shock.eye_to_eye'),
        'shockMountDistance': gv('chassis.shock.mount_distance'), 'shockStroke': m('shock.stroke'),
        'linkageRatioAvg': gv('linkage.ratio_avg'),
        'countershaft': gv('drive.countershaft'), 'chainLineZ': gv('drive.chain.line_z'),
        'sprocketTeeth': [gv('drive.sprocket.front.teeth'), gv('drive.sprocket.rear.teeth')],
        'chainLinks': gv('drive.chain.links'), 'chainPitch': m('drive.chain.pitch'),
        'crankCentre': gv('engine.crank_centre'), 'clutchCoverCentre': gv('engine.clutch_cover_centre'),
        'riderHPoint': gv('rider.h_point'), 'handguardTip': gv('rider.handguard_tip'),
        'fuelCapTop': gv('bodywork.fuel_cap_top'), 'frontTyreFront': gv('bodywork.front_tyre_front'),
        'rearFenderTip': gv('bodywork.rear_fender_tip'), 'frontDiscZ': gv('brake.front.disc.z'),
        'rearDiscZ': gv('brake.rear.disc.z'),
        'length': m('vehicle.length'), 'width': m('vehicle.width'), 'height': m('vehicle.height'),
        'seatHeight': m('vehicle.seat_height'), 'groundClearance': m('vehicle.ground_clearance'),
    }
    hp_prov = {
        'steeringAxisGround': 'chassis.head.axis_ground', 'steeringAxisDir': 'chassis.head.axis_dir',
        'headTop': 'chassis.head.top', 'headBottom': 'chassis.head.bottom', 'forkOffsetTotal': 'chassis.fork_offset_total',
        'clampOffset': 'chassis.clamp_offset', 'axleLead': 'chassis.axle_lead', 'forkSpacing': 'chassis.fork_spacing',
        'swingarmLength': 'chassis.swingarm.length', 'shockEyeUpper': 'chassis.shock.eye_upper',
        'shockEyeLower': 'chassis.shock.eye_lower', 'shockEyeToEye': 'chassis.shock.eye_to_eye',
        'shockMountDistance': 'chassis.shock.mount_distance', 'shockStroke': 'shock.stroke',
        'linkageRatioAvg': 'linkage.ratio_avg',
        'countershaft': 'drive.countershaft', 'chainLineZ': 'drive.chain.line_z',
        'sprocketTeeth': 'drive.sprocket.front.teeth', 'chainLinks': 'drive.chain.links', 'chainPitch': 'drive.chain.pitch',
        'crankCentre': 'engine.crank_centre', 'clutchCoverCentre': 'engine.clutch_cover_centre',
        'riderHPoint': 'rider.h_point', 'handguardTip': 'rider.handguard_tip', 'fuelCapTop': 'bodywork.fuel_cap_top',
        'frontTyreFront': 'bodywork.front_tyre_front', 'rearFenderTip': 'bodywork.rear_fender_tip',
        'frontDiscZ': 'brake.front.disc.z', 'rearDiscZ': 'brake.rear.disc.z', 'length': 'vehicle.length',
        'width': 'vehicle.width', 'height': 'vehicle.height', 'seatHeight': 'vehicle.seat_height',
        'groundClearance': 'vehicle.ground_clearance',
    }

    def prov(key):
        r = TABLES[OWNER[key]][key]
        out = {'key': key, 'file': OWNER[key] + '.json', 'tag': r['tag'], 'verified': r['verified']}
        if 'tol' in r:
            out['tol'] = r['tol']
        out['unitInTable'] = r['unit']
        return out

    provenance = {}
    for k, key in prov_map.items():
        provenance['geometry.' + k] = prov(key)
    for k, key in eng_prov.items():
        provenance['engineParams.' + k] = prov(key)
    for k, key in hp_prov.items():
        provenance['hardPoints.' + k] = prov(key)
    sides = {k.split('.')[-1]: TABLES['chassis'][k]['value'] for k in TABLES['chassis'] if k.startswith('layout.side.')}
    return geo, eng, hp, provenance, sides


def js(obj):
    txt = json.dumps(obj, indent=2, ensure_ascii=False)
    # put short numeric arrays ([x, y, z] points) on one line
    return re.sub(r'\[\s*(-?[0-9.e+-]+(?:,\s*-?[0-9.e+-]+)*)\s*\]',
                  lambda mm: '[' + ', '.join(x.strip() for x in mm.group(1).split(',')) + ']', txt)


def write_geometry_js(geo, eng, hp, provenance, sides):
    s = f"""// AUTO-GENERATED by {GENERATED_BY}. Do not edit by hand: change the research data or build_params.py
// and re-run `python3 -I tools/asset-pipeline/params/xr650r/build_params.py`.
//
// Honda XR650R sourced geometry for BikeModel (src/core/bike-model.js). Baseline: {BASELINE}
// Coordinates: metres, +X forward, +Y up, +Z rider's right, rear axle at x = 0, ground y = 0.
// Points are plain [x, y, z] arrays (convert with new THREE.Vector3(...p) when assigning to model.geometry).
// `provenance` maps every field to its canonical parameter key, table file, tag (oem-manual | oem-brochure |
// aftermarket-spec | owner-measured | derived | estimated), tolerance and verified flag. Estimated fields carry a tol.
// Follow-up merge 2026-12-16: clamp offset 24 (owner-measured), axle lead derived 39.4, shock 445/104
// (aftermarket-spec) between re-read OM-art eyes, rod c-c 140.25 (aftermarket-spec).
// Sides follow erratum E1: chain/sprockets and front disc LEFT (-Z); rear disc, brake pedal, muffler RIGHT (+Z).
// engineParams are in bike-root space (use them as engine-group space when the engine group is untransformed).
// Valve timing uses the BikeModel convention: 0 deg = TDC where the intake opens; ivo = -15 (15 BTDC),
// ivc = 225 (45 ABDC), evo = 495 (45 BBDC), evc = 735 (15 ATDC); SM figures at 1 mm lift.

export const geometry = {js(geo)};

export const engineParams = {js(eng)};

/** Extra hard points not in BikeModel.geometry (steering axis, shock eyes, countershaft, ...). */
export const hardPoints = {js(hp)};

/** Side layout: L = -Z, R = +Z. */
export const sides = {js(sides)};

export const provenance = {js(provenance)};

export default {{ geometry, engineParams, hardPoints, sides, provenance }};
"""
    open(os.path.join(HERE, 'geometry.js'), 'w', encoding='utf-8').write(s)


def main():
    meta_common = {
        'bike': BIKE, 'generatedBy': GENERATED_BY, 'baseline': BASELINE,
        'coordinates': 'metres for points: +X forward, +Y up, +Z rider right, rear axle x = 0, ground y = 0',
        'recordFormat': '{value, unit, tag, source, tol?, verified, min?, max?, limit?, formula?, inputs?, alt?, '
                        'appliesTo?, partNo?, note?}; tol mandatory for estimated; range values use the midpoint',
        'researchFiles': ['research/xr650r/dimensions.json', 'research/xr650r/service-data.json',
                          'research/xr650r/data/layout.json', 'research/xr650r/data/followup.json',
                          'research/xr650r/MODELING-SHEET.md'],
        'errataApplied': ['E1 sides (chain/front disc LEFT, rear disc/pedal/muffler RIGHT)',
                          'E2 crank centre re-measured on OM p.57 (left side)'],
    }
    for t, params in TABLES.items():
        title, fiche = ASSEMBLY_META[t]
        doc = dict(meta_common)
        doc.update({'assembly': t, 'title': title, 'fiche': fiche, 'count': len(params), 'params': params,
                    'gaps': GAPS[t]})
        if t == 'chassis':
            doc['hardPointSet'] = HARD_POINTS
            doc['crossChecks'] = 'see validate_params.py output (residuals vs published trail/wheelbase)'
        open(os.path.join(HERE, t + '.json'), 'w', encoding='utf-8').write(json.dumps(doc, indent=1, ensure_ascii=False) + '\n')
    km = keymap()
    open(os.path.join(HERE, 'keymap.json'), 'w', encoding='utf-8').write(json.dumps({
        'bike': BIKE, 'generatedBy': GENERATED_BY,
        'about': 'canonical parameter key -> table file + source entry ids. "entries" are the research entries the '
                 'value is read from (dimensions.json#<key>, service-data.json#sections.<section>[<index>] or '
                 'followup.json#<key> = research/xr650r/data/followup.json); '
                 '"viaInputs" are the entries behind the inputs of derived values.',
        'hardPointSet': HARD_POINTS, 'chassisRequired': CHASSIS_REQUIRED, 'keys': km,
    }, indent=1, ensure_ascii=False) + '\n')
    open(os.path.join(HERE, 'sources.json'), 'w', encoding='utf-8').write(
        json.dumps({'bike': BIKE, 'generatedBy': GENERATED_BY, 'sources': SOURCES}, indent=1, ensure_ascii=False) + '\n')
    geo, eng, hp, prov, sides = build_geometry()
    write_geometry_js(geo, eng, hp, prov, sides)
    open(os.path.join(HERE, '_checks.json'), 'w', encoding='utf-8').write(json.dumps(
        [{'name': n, 'model': a, 'reference': b, 'unit': u, 'tol': tl, 'residual': round(a - b, 4)} for n, a, b, u, tl in CHECKS],
        indent=1) + '\n')
    n = sum(len(v) for v in TABLES.values())
    tags = {}
    for v in TABLES.values():
        for r in v.values():
            tags[r['tag']] = tags.get(r['tag'], 0) + 1
    print(f'wrote {len(TABLES)} tables, {n} params, tags {tags}')


if __name__ == '__main__':
    main()
