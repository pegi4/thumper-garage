"""Apply errata E1/E2 (research/INDEX.md section 2.1) to xr650r/dimensions.json and
write xr650r/data/layout.json.  Idempotent: re-running leaves the files unchanged.

Run:  python3 -I research/xr650r/verify/apply_errata_e1_e2.py

E1  The OM 2007 "Maintenance Component Locations" pages were labelled the wrong way
    round.  p.56 (pages/om2007_p065*.png, file name says "LH") draws the bike facing
    RIGHT, i.e. it shows the bike's RIGHT side (rear brake pedal, rear brake reservoir,
    rear caliper, spark arrester, oil filter).  p.57 (pages/om2007_p066*.png, file name
    says "RH") faces LEFT and shows the LEFT side (drive chain, front brake caliper,
    coolant reserve tank).  Sides therefore are: chain + both sprockets LEFT (-Z),
    front disc + caliper LEFT (-Z), rear disc + caliper + brake pedal RIGHT (+Z),
    muffler RIGHT (+Z).  x/y readings are unaffected (both pixel->mm transforms are
    side-agnostic).
E2  The crank centre (667, 531) was the centre of the big round cover on p.56, which
    is the RIGHT (clutch) cover.  Re-measured on p.57 (left / alternator side) by a
    least-squares circle fit to the alternator-cover centre plug:
      px (1731.9, 1514.4) on pages/om2007_p066_RH_400dpi.png
      -> verify/om_rh_px_to_mm.py -> (760, 456) mm raw -> y x 0.975 -> (760, 445) mm.
    Cross-checks: the 13 deg cylinder axis drawn through this point runs through the
    middle of the drawn cylinder block; the right-side clutch-cover centre (old reading)
    lies 107 mm behind/above it, consistent with a 43/71 primary pair.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
BIKE = os.path.dirname(HERE)
DIM = os.path.join(BIKE, 'dimensions.json')
LAYOUT_DIR = os.path.join(BIKE, 'data')
LAYOUT = os.path.join(LAYOUT_DIR, 'layout.json')

BY = 'params-xr650r 2026-12-16 (MODELING-PLAN stage 0.1, errata E1/E2)'
ART = ('pages/om2007_p065_LH_400dpi.png (= OM 2007 p.56, bike RIGHT side) & '
       'pages/om2007_p066_RH_400dpi.png (= OM 2007 p.57, bike LEFT side); '
       'OEM OM 2007 31MBN670 line art, scaled by wheelbase 1475 mm, heights x0.975 '
       '(see MODELING-SHEET.md section 2)')
OM07 = 'https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2007/2007_XR650R.pdf'


def est(key, component, value, note, extra=None):
    e = {
        'key': key,
        'component': component,
        'value': value,
        'unit': 'mm',
        'source': {'type': 'estimated', 'url': None, 'note': note + ' | ' + ART},
        'addedBy': BY,
    }
    if extra:
        e.update(extra)
    return e


NEW_ENTRIES = [
    est('engine.clutch_cover_centre_est', 'right crankcase (clutch) cover centre, RIGHT side',
        '664, 490',
        'centre of the large round cover on OM p.56 (right side): circle fit px (1697.8, 1461.4) r=56.5 px '
        '-> (664, 503) raw -> y x0.975; this is the reading that was wrongly used as the crank centre (E2); '
        'approximately the mainshaft/clutch axis; +/-40 mm'),
    est('drive.countershaft_centre_est', 'countershaft (drive sprocket) centre, LEFT side',
        '594, 475',
        'drive-sprocket hub circle fit on OM p.57 (left side) px (1859.4, 1492.0) -> (594, 487) raw -> y x0.975; '
        '+/-30 mm. Check: 14T/48T, 110 links gives 621 mm sprocket centre distance; drawing gives 609 mm '
        '(residual -12 mm, inside tolerance)'),
    est('bodywork.fuel_cap_top_est', 'fuel filler cap top',
        '871, 1101',
        'ridged cap dome on tank top, both views: p.56 (867, 1126) raw, p.57 (875, 1132) raw, mean, y x0.975; '
        '+/-30 mm. Supersedes MODELING-SHEET value (934, 1087)'),
    est('rider.grip_end_est', 'handlebar grip outer end (side-view projection)',
        '915, 1177',
        'bar-end circle, both views: p.56 (922, 1203) raw, p.57 (908, 1210) raw, mean, y x0.975; +/-30 mm. '
        'Supersedes MODELING-SHEET grip centre (970, 1170)'),
    est('electrical.front_plate_headlight_centre_est', 'front number plate / headlight centre (US)',
        '1110, 1108',
        'number-plate outline centre on p.57 px (1470, 990) -> (1110, 1136) raw -> y x0.975; plate spans y '
        '0.955-1.248; +/-40 mm'),
    est('engine.envelope_points_est', 'crankcase envelope points (left view)',
        'case bottom 671, 369; skid-plate bottom 670, 318; case front 880, 461; case rear 542, 528; '
        'cylinder-head visible top-front 877, 761 (head top hidden by tank)',
        'OM p.57 px (1800,1575) (1800,1615) (1640,1500) (1900,1450) (1645,1265), y x0.975; +/-35 mm. '
        'Skid-plate bottom vs OEM ground clearance 305: +13 mm'),
]
LAYOUT_ENTRIES = [
    ('layout.side.chain', 'L', 'drive chain labelled on p.57 (left-side view)'),
    ('layout.side.sprocket_front', 'L', 'drive sprocket visible on p.57 (left-side view)'),
    ('layout.side.sprocket_rear', 'L', 'driven sprocket under chain on p.57'),
    ('layout.side.disc_front', 'L', 'front brake caliper labelled on p.57 (left-side view); disc on the same side'),
    ('layout.side.caliper_front', 'L', 'front brake caliper labelled on p.57'),
    ('layout.side.disc_rear', 'R', 'rear brake caliper labelled on p.56 (right-side view); disc on the same side'),
    ('layout.side.caliper_rear', 'R', 'rear brake caliper labelled on p.56'),
    ('layout.side.brake_pedal', 'R', 'rear brake pedal labelled on p.56'),
    ('layout.side.rear_master_cyl', 'R', 'rear brake fluid reservoir labelled on p.56'),
    ('layout.side.exhaust', 'R', 'spark arrester / muffler labelled on p.56'),
    ('layout.side.oil_filter', 'R', 'engine oil filter labelled on p.56'),
    ('layout.side.alternator', 'L', 'alternator (left crankcase) cover drawn on p.57'),
    ('layout.side.clutch_cover', 'R', 'right crankcase (clutch) cover drawn on p.56'),
    ('layout.side.coolant_reserve', 'L', 'coolant reserve tank labelled on p.57'),
    ('layout.side.shift_lever', 'L', 'Honda gearshift pattern left foot (SM p.1-5); lever drawn on p.57'),
    ('layout.side.kickstarter', 'R', 'kickstarter spindle in the right crankcase cover (fiche E-16 / E-6)'),
]


def main():
    raw = open(DIM, encoding='utf-8').read()
    d = json.loads(raw)
    entries = d['entries']
    by_key = {e['key']: e for e in entries}

    # E2: crank centre
    c = by_key['engine.crank_centre_est']
    if c['value'] != '760, 445':
        c['supersedes'] = {
            'value': c['value'],
            'reason': 'E2: read on OM p.56, which shows the bike RIGHT side; that round cover is the clutch '
                      '(right crankcase) cover, not the alternator cover. Kept as engine.clutch_cover_centre_est.',
        }
        c['value'] = '760, 445'
        c['component'] = 'crankshaft centre (x from rear axle, y above ground) = alternator-cover centre, LEFT side'
        c['source']['note'] = (
            'alternator-cover centre plug on OM p.57 (left side), least-squares circle fit px (1731.9, 1514.4) '
            'r=12.9 px (outer cover r=57.6 px ~ 150 mm OD) -> verify/om_rh_px_to_mm.py (760, 456) raw -> '
            'y x0.975 = (760, 445); +/-30 mm. 13 deg cylinder axis through it bisects the drawn cylinder block. | '
            + ART)
        c['revisedBy'] = BY
        c['erratum'] = 'E2'

    for e in NEW_ENTRIES:
        if e['key'] not in by_key:
            entries.append(e)
            by_key[e['key']] = e
    for key, side, why in LAYOUT_ENTRIES:
        if key not in by_key:
            e = {
                'key': key,
                'component': key.split('.')[-1].replace('_', ' ') + ' side',
                'value': side,
                'unit': 'side',
                'source': {'type': 'oem-manual', 'url': OM07,
                           'note': '2007 Honda XR650R Owner\'s Manual 31MBN670 p.56/57 "Maintenance Component '
                                   'Locations": ' + why + '. L = -Z, R = +Z (ARCHITECTURE.md).'},
                'verified': True,
                'verifiedAgainst': 'OM 2007 p.56 (right side, pages/om2007_p065*.png) and p.57 (left side, '
                                   'pages/om2007_p066*.png) page images, re-read 2026-12-16',
                'addedBy': BY,
                'erratum': 'E1',
            }
            entries.append(e)
            by_key[key] = e

    d['count'] = len(entries)
    errata = d.setdefault('errata', [])
    if not any(x.get('id') == 'E1' for x in errata):
        errata.append({'id': 'E1', 'by': BY,
                       'what': 'side layout was mirrored (chain RIGHT / rear disc LEFT / front disc RIGHT). '
                               'Corrected: chain + sprockets LEFT, front disc + caliper LEFT, rear disc + caliper + '
                               'brake pedal + muffler RIGHT. Added layout.side.* entries. The page files named '
                               '"_LH_" (p.56) actually show the RIGHT side and "_RH_" (p.57) the LEFT side; entries '
                               'that say "LH view"/"RH view" refer to those file names.'})
    if not any(x.get('id') == 'E2' for x in errata):
        errata.append({'id': 'E2', 'by': BY,
                       'what': 'engine.crank_centre_est 667,531 -> 760,445 (re-measured on p.57, alternator side). '
                               'Old value kept as engine.clutch_cover_centre_est (664,490 after x0.975). Added '
                               'drive.countershaft_centre_est, bodywork.fuel_cap_top_est, rider.grip_end_est, '
                               'electrical.front_plate_headlight_centre_est, engine.envelope_points_est.'})
    out = json.dumps(d, indent=1, ensure_ascii=False)
    if out != raw:
        open(DIM, 'w', encoding='utf-8').write(out)
        print('dimensions.json updated, count', d['count'])
    else:
        print('dimensions.json unchanged')

    os.makedirs(LAYOUT_DIR, exist_ok=True)
    layout = {
        'bike': 'xr650r',
        'about': 'Side layout (stage 0.1 of research/MODELING-PLAN.md). L = -Z (rider left), R = +Z (rider right), '
                 'C = centre plane. Agrees with ARCHITECTURE.md (chain/sprockets on the LEFT).',
        'erratum': 'E1 (research/INDEX.md section 2.1): the earlier MODELING-SHEET / VERIFICATION text had chain RIGHT, '
                   'rear disc LEFT, front disc RIGHT. Corrected here.',
        'source': {'doc': 'OM-2007', 'page': '56-57', 'url': OM07,
                   'pageImages': ['pages/om2007_p065-065.png (p.56, bike faces right = RIGHT side)',
                                  'pages/om2007_p066-066.png (p.57, bike faces left = LEFT side)']},
        'side': {k.split('.')[-1]: v for k, v, _ in LAYOUT_ENTRIES},
        'evidence': {k.split('.')[-1]: why for k, _, why in LAYOUT_ENTRIES},
        'tag': 'oem-manual',
        'verified': True,
        'by': BY,
    }
    lout = json.dumps(layout, indent=1, ensure_ascii=False)
    old = open(LAYOUT, encoding='utf-8').read() if os.path.exists(LAYOUT) else None
    if old != lout:
        open(LAYOUT, 'w', encoding='utf-8').write(lout)
        print('data/layout.json written')
    else:
        print('data/layout.json unchanged')


if __name__ == '__main__':
    main()
