#!/usr/bin/env python3
"""Build dimensions.json for the Husqvarna Vitpilen 401 (Gen 1 / Gen 2).
Run: python3 -I _scripts/build_dimensions.py   (after build_service_data.py, build_parts.py)
Entry: {key, component, value, unit, gen, source{type,url,note}, verified, verification[, tol]}
Keys: vehicle.* (OM/RDW/web), derived.*, cat.<ficheCode>.<ref>.<partNo> (sizes printed in catalogue names),
photo.* (estimates from official right-side press images; project frame: metres, +X forward from rear axle, +Y up from ground).
"""
import json, math, os, re
ROOT = '/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401'
SD = json.load(open(f'{ROOT}/service-data.json', encoding='utf-8'))
PJ = json.load(open(f'{ROOT}/parts.json', encoding='utf-8'))
SRC = {s['id']: s for s in SD['sources']}
E = []

def add(key, comp, value, unit, gen, stype, url, note, verified, verification, **kw):
    e = {'key': key, 'component': comp, 'value': value, 'unit': unit, 'gen': gen,
         'source': {'type': stype, 'url': url, 'note': note}, 'verified': verified, 'verification': verification}
    e.update(kw); E.append(e)

def rows(item):
    for sec in SD['sections'].values():
        for r in sec:
            if r['item'] == item:
                yield r

GEN1 = {'OM18', 'OM19', 'OM20', 'OM21', 'OM22', 'OM23'}
# ---- vehicle.* from owner's manuals (one entry per distinct value) ----
OMKEYS = [('Wheelbase', 'vehicle.wheelbase', 'wheelbase', 'mm'), ('Seat height, unloaded', 'vehicle.seat_height', 'seat height unloaded', 'mm'),
          ('Ground clearance, unloaded', 'vehicle.ground_clearance', 'ground clearance unloaded', 'mm'),
          ('Steering head angle', 'vehicle.steering_head_angle', 'steering head angle to horizontal', 'deg'),
          ('Suspension travel front', 'front.fork.travel', 'front wheel travel', 'mm'), ('Suspension travel rear', 'rear.wheel.travel', 'rear wheel travel', 'mm'),
          ('Brake disc diameter front', 'brake.front.disc.od', 'front brake disc diameter', 'mm'), ('Brake disc diameter rear', 'brake.rear.disc.od', 'rear brake disc diameter', 'mm'),
          ('Brake disc wear limit front', 'brake.front.disc.min_thickness', 'front disc wear limit', 'mm'), ('Brake disc wear limit rear', 'brake.rear.disc.min_thickness', 'rear disc wear limit', 'mm'),
          ('Fork length', 'front.fork.length', 'fork length (OM)', 'mm'), ('Shock inbuilt (eye-to-eye) length', 'rear.shock.eye_to_eye', 'shock installed length', 'mm'),
          ('Shock spring length', 'rear.shock.spring_length', 'shock spring free length', 'mm'), ('Weight without fuel, approx.', 'vehicle.mass_dry_no_fuel', 'weight without fuel', 'kg'),
          ('Total fuel tank capacity, approx.', 'fuel.tank.capacity', 'fuel tank capacity', 'l'), ('Bore', 'engine.bore', 'bore', 'mm'), ('Stroke', 'engine.stroke', 'stroke', 'mm'),
          ('Valve diameter, intake', 'engine.valve.in.d', 'intake valve head diameter', 'mm'), ('Valve diameter, exhaust', 'engine.valve.ex.d', 'exhaust valve head diameter', 'mm'),
          ('Displacement', 'engine.displacement', 'displacement', 'cm3')]
for item, key, comp, unit in OMKEYS:
    for r in rows(item):
        docs = [s['doc'] for s in r['source']]
        g = 'gen1' if set(docs) <= GEN1 else ('gen2' if not set(docs) & GEN1 else 'both')
        v = r['value']
        tol = None
        if isinstance(v, dict) and 'v' in v:
            tol = v.get('tol'); v = v['v']
        d0 = docs[0]
        extra = {'tol': tol} if tol else {}
        if r.get('conflict'): extra['conflict'] = r['conflict']
        yrs = sorted({SRC[d]['title'][16:20] for d in docs if d in SRC})
        add(f'{key}.{g}.{"-".join(d.lower() for d in docs[:1])}' if any(e['key'].startswith(f'{key}.{g}') for e in E) else f'{key}.{g}',
            comp, v, unit, g, 'oem-manual', SRC[d0]['url'],
            f"owner's manual technical data, {', '.join(f'{s['doc']} {s['page']}' for s in r['source'][:6])}", r['verified'], r['verification'], **extra)

# tyres
for r in rows('Tyres front / rear'):
    docs = [s['doc'] for s in r['source']]; g = 'gen1' if set(docs) <= GEN1 else 'gen2'
    add(f'wheels.tyres.{g}', 'tyre sizes front / rear', r['value'], None, g, 'oem-manual', SRC[docs[0]]['url'], 'OM tech data ' + ', '.join(docs), r['verified'], r['verification'])
    for pos in ('front', 'rear'):
        m = re.match(r'(\d+)/(\d+) Z?R ?(\d+)', r['value'][pos])
        if m:
            w, ar, rim = map(int, m.groups())
            dia = rim * 25.4 + 2 * w * ar / 100
            add(f'derived.tyre.{pos}.diameter.{g}', f'{pos} tyre nominal outside diameter ({r["value"][pos]})', round(dia, 1), 'mm', g, 'derived', None,
                'rim x 25.4 + 2 x width x aspect (ISO nominal; real tyres +/-2 %)', True, 'arithmetic from OM tyre size')
            add(f'derived.tyre.{pos}.section_width.{g}', f'{pos} tyre nominal section width', w, 'mm', g, 'derived', None, 'from the tyre size', True, 'from OM size')

# ---- RDW ----
for r in SD['sections']['homologation_rdw']:
    v = r['value']
    if not isinstance(v, dict) or 'typeApproval' not in v: continue
    g = 'gen2' if v['cylinderCapacity_cc'] == '399' else 'gen1'
    ta = v['typeApproval']
    for f, comp, unit, scale in [('length_cm', 'overall length (CoC)', 'mm', 10), ('width_cm', 'overall width (CoC)', 'mm', 10), ('height_cm', 'overall height (CoC)', 'mm', 10),
                                 ('wheelbase_cm', 'wheelbase (CoC, rounded to cm)', 'mm', 10), ('massEmpty_kg', 'mass empty (CoC)', 'kg', 1), ('massRunningOrder_kg', 'mass in running order (CoC)', 'kg', 1)]:
        if v.get(f):
            add(f'vehicle.rdw.{f.split("_")[0]}.{g}.{ta.split("*")[-2]}_{ta.split("*")[-1]}', f'{comp}, approval {ta}', int(v[f]) * scale, unit, g, 'oem-brochure',
                'https://opendata.rdw.nl/resource/m9d7-ebf2.json', f'RDW registration data (manufacturer CoC values), {v["registrations"]} registrations, first registered {v["firstRegistrationYears"][:1]}..{v["firstRegistrationYears"][-1:]}',
                r['verified'], r['verification'], **({'remark': 'RDW height is without mirrors (photo shows mirror tops ~1,180-1,290 mm)'} if f == 'height_cm' else {}))

# ---- official web ----
for r in SD['sections']['official_web_spec']:
    if r['unit'] in ('mm', 'kg', 'l', 'deg'):
        m = re.match(r'([\d.,]+)', r['value'])
        if m:
            g = 'gen2' if 'Gen 2' in r['applies'] else 'gen1'
            key = 'web.' + re.sub(r'[^a-z0-9]+', '_', r['item'].lower()).strip('_')
            add(key, r['item'], float(m.group(1).replace(',', '')), r['unit'], g, 'oem-brochure', r['source'][0]['page'], 'official model page spec table (' + r['source'][0]['local'] + ')',
                None, 'single official web document; see VERIFICATION.md cross-checks')

# ---- derived chassis geometry ----
for g, ha, wb, src in [('gen1', 65, 1357, 'OM18-OM23'), ('gen2', 66, 1368, 'OM24/OM25/BA26')]:
    add(f'derived.rake.{g}', 'rake (caster) = 90 deg - steering head angle', 90 - ha, 'deg', g, 'derived', None, f'from {src} steering head angle {ha} deg', True, 'arithmetic')
rf = (17 * 25.4 + 2 * 110 * 0.70) / 2
tr1 = (rf * math.sin(math.radians(25)) - 33) / math.cos(math.radians(25))
add('derived.trail.gen1', 'trail Gen 1 = (Rf sin(rake) - offset) / cos(rake), offset 33 mm assumed from the catalogue name "Triple clamp under cpl. X=33mm"', round(tr1, 1), 'mm', 'gen1', 'estimated', None,
    'rake 25 deg (OM head angle 65), nominal front tyre radius %.1f mm (110/70 R17), offset X=33 mm (MY2018 fiche front-fork-triple-clamp ref 7 2850103203330S; X read as fork offset - assumption)' % rf, False,
    'derived from OM + catalogue; offset meaning of X not confirmed', tol=8)
add('secondary.trail.gen2', 'trail Gen 2 (secondary source)', 95, 'mm', 'gen2', 'estimated', 'https://www.1000ps.com/en-gb/model/8781/husqvarna-vitpilen-401/2025',
    '1000ps model data (not an OEM document)', False, 'secondary; no OEM trail figure found', tol=5)
add('cat.ktm.fork.tube_d', 'fork inner tube (stanchion) diameter, both generations', 43, 'mm', 'both', 'oem-manual', None,
    'parts catalogue "Shaft seal SKF 43x52,9x11,4", "Fork protection ring d43", "Stroke indicator d43" (MY2020/MY2024); media folder 2024 "43 mm diameter fork"', True, 'two catalogues + brochure')

# ---- catalogue sizes ----
SIZE = re.compile(r'(DIA\.?\s*\d+|D=\d|\d+\s*[xX]\s*\d+|\bM\d+|\d+T\b|\d+Z\b|L=\d+|X=\d+|\d+MM\b|\d+"|\bd\d\d\b|DN\d+|\b6\d{3}\b|HTZ|ETZ|D\d\d\b|\b\d{3}\b roll)', re.I)
n_cat = 0
for a in PJ['assemblies']:
    g = 'gen2' if a['generation'] == 2 else 'gen1'
    for i in a['items']:
        if not SIZE.search(i['oemName']):
            continue
        n_cat += 1
        add(f"cat.{a['ficheCode']}.{i['ref']}.{i['partNo']}", f"{i['oemName']} ({a['slug']}, MY{a['catalogue'][7:11]})", i.get('stdSpec') or i['oemName'], None, g,
            'oem-manual', a['sourceUrl'], f"size as printed in the parts-catalogue name; {a['catalogue']} ref {i['ref']}", True,
            'printed in the catalogue row (parts.json); parsed stdSpec where available', partNo=i['partNo'])

# ---- photo estimates (official right-side press images) ----
PH = {
 'gen1': {'img': 'raw/press/PHO_BIKE_90_RE_HQV-22-Vitpilen-401.png (MY2022, 918x629)', 'rear': (183, 486), 'front': (765, 486), 'wb': 1357},
 'gen2': {'img': 'raw/press/PHO_BIKE_90_RE_HQV-Naked-Vitpilen-401-MY25-90-right-PMW.png (MY2025, 918x629)', 'rear': (180, 481), 'front': (768, 480), 'wb': 1368},
}
AXLE_H = {'gen1': 0.306, 'gen2': 0.306}  # nominal 150/60 R17 radius; the photos read ~4-6 % low
PTS = {  # name: (px x, px y, comment)
 'gen1': {'headlight_centre': (705, 245, 'round LED headlight centre'), 'tank_top_highest': (560, 210, 'tank cover crest'),
          'seat_lowest_rider': (390, 245, 'rider seat surface lowest point (OM seat height 835 mm)'), 'tail_tip': (150, 262, 'rear end of seat cowl'),
          'mirror_top': (665, 105, 'top of right mirror'),
          'engine_cover_centre': (497, 468, 'right (clutch) cover Husqvarna logo centre'), 'front_fender_top': (760, 355, 'front fender crest')},
 'gen2': {'headlight_centre': (722, 230, 'round LED headlight centre'), 'tank_top_highest': (560, 200, 'tank crest'),
          'seat_lowest_rider': (330, 245, 'rider seat lowest point (OM seat height 820 mm)'), 'tail_tip': (110, 255, 'rear end of seat'),
          'handlebar_grip_end': (600, 180, 'right grip end (roadster bar)'), 'mirror_top': (565, 50, 'top of right mirror'),
          'engine_cover_centre': (487, 455, 'right (clutch) cover centre'),
          'front_fender_top': (790, 375, 'front fender crest')},
}
for g, cfg in PH.items():
    (rx, ry), (fx, fy) = cfg['rear'], cfg['front']
    mmpx = cfg['wb'] / math.hypot(fx - rx, fy - ry)
    add(f'photo.scale.{g}', f'photo scale {g}', round(mmpx, 3), 'mm/px', g, 'estimated', None, cfg['img'] + f'; axle centres rear {cfg["rear"]} front {cfg["front"]} px; scaled on OM wheelbase', False,
        'axle centres picked on a 50 px grid overlay (_scripts/grid_overlay.py)', tol=0.03)
    for name, (px, py, c) in PTS[g].items():
        x = (px - rx) * mmpx / 1000
        y = (ry - py) * mmpx / 1000 + AXLE_H[g]
        add(f'photo.{name}.{g}', f'{c} - side-view position [x, y]', [round(x, 3), round(y, 3)], 'm', g, 'estimated', None,
            cfg['img'] + '; y = axle height (nominal tyre radius 0.306 m) + pixel offset', False, 'grid-overlay reading, right-side view', tol=0.04)

# exhaust estimates already in sound-exhaust.json - mirrored here for modelling
for g, k, v, note in [('gen1', 'photo.exhaust.outlet_xy', [-0.047, 0.481], 'silencer outlet centre (behind/above rear axle)'), ('gen2', 'photo.exhaust.outlet_xy', [0.354, 0.234], 'under-engine silencer outlet, right side'),
                      ('gen1', 'photo.exhaust.silencer_front_xy', [0.238, 0.325], 'silencer canister front end'), ('gen2', 'photo.exhaust.header_front_bend_xy', [0.977, 0.304], 'header front bend'),
                      ('gen1', 'photo.exhaust.silencer_len', 0.34, 'silencer canister length along axis'), ('gen1', 'photo.exhaust.silencer_od', 0.088, 'silencer canister diameter'),
                      ('gen1', 'photo.exhaust.silencer_tilt', 29, 'silencer axis tilt, rear end up (deg)'), ('gen1', 'photo.exhaust.premuffler_x', [0.42, 0.97], 'premuffler box x range (under crankcase)'),
                      ('gen1', 'photo.exhaust.premuffler_y', [0.17, 0.28], 'premuffler box y range'), ('gen2', 'photo.exhaust.silencer_box_x', [0.291, 0.605], 'under-engine silencer box x range'),
                      ('gen2', 'photo.exhaust.silencer_box_y', [0.192, 0.285], 'under-engine silencer box y range')]:
    add(f'{k}.{g}', note, v, 'deg' if 'tilt' in k else 'm', g, 'estimated', None, 'press photo estimate, see sound-exhaust.json exhaust.stock', False, 'photo estimate', tol=5 if 'tilt' in k else 0.035)

out = {
 'bike': 'Husqvarna Vitpilen 401 (gen1 = 2018-2023 373 cc; gen2 = 2024+ 399 cc)',
 'notes': ['value may be a number, [min,max] range or [x,y] pair; strings for size designations',
           'keys cat.<ficheCode>.<ref>.<partNo> are sizes printed in parts-catalogue names (MY2018, MY2020, MY2024 BOMs in parts.json)',
           'photo.* entries are estimates from official right-side press images; coordinates in metres, x forward from rear axle, y up from ground; +Z right applies in MODELING-SHEET.md',
           'vehicle.rdw.* are CoC values from the Dutch register (cm-rounded lengths)'],
 'entries': E,
}
by = {}
for e in E: by[e['source']['type']] = by.get(e['source']['type'], 0) + 1
out['totals'] = {'entries': len(E), 'bySourceType': by, 'catalogueDimensionEntries': n_cat,
                 'verifiedTrue': sum(1 for e in E if e['verified'] is True), 'verifiedFalse': sum(1 for e in E if e['verified'] is False)}
json.dump(out, open(f'{ROOT}/dimensions.json', 'w'), indent=1, ensure_ascii=False)
print(out['totals'])
for e in E:
    if e['key'].startswith(('photo.', 'vehicle.rdw', 'derived.', 'web.')): print(e['key'], e['value'])
