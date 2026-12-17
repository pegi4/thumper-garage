#!/usr/bin/env python3
"""Validate tools/asset-pipeline/params/xr650l (MODELING-PLAN 0.3 gate).

Checks
  1. every record has value/unit/tag/source/verified; tag in the vocabulary; estimated => tol > 0
  2. canonical keys unique across files; keymap covers every key; every keymap source id resolves
     (dimensions.json key, service-data.json section[i], or a canonical key for derived inputs)
  3. DATA-MODEL 4.6 hard-point set (wildcards expanded front/rear) + the task's chassis hard points are present
  4. points are [x,y,z] in metres; side layout agrees with ARCHITECTURE.md (chain/front disc LEFT, rear disc/exhaust RIGHT)
  5. independent recomputation: trail from rake + offset + wheel radius, wheelbase from axle points, head-point angle,
     chain links, swingarm length -> residuals vs published within tolerance
  6. geometry.js imports in node, has every BikeModel.geometry field (parsed from src/core/bike-model.js) with the right
     shape, engineParams fields, and values equal to the JSON tables
Run: python3 -I tools/asset-pipeline/params/xr650l/check.py   (exit 1 on any failure)
"""
import json, math, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
RES = os.path.join(ROOT, 'research', 'xr650l')
TAGS = {'oem-manual', 'oem-brochure', 'aftermarket-spec', 'owner-measured', 'derived', 'estimated'}
FAIL, OK = [], []


def ok(c, msg):
    (OK if c else FAIL).append(msg)
    return c


index = json.load(open(os.path.join(HERE, 'index.json')))
files = [f for f in index['files'] if f.endswith('.json') and f != 'keymap.json']
ALL, WHERE = {}, {}
for f in files:
    d = json.load(open(os.path.join(HERE, f)))
    ok(d.get('bike') == 'xr650l', f'{f}: bike id')
    for k, r in d['params'].items():
        ok(k not in ALL, f'duplicate key {k} in {f} and {WHERE.get(k)}')
        ALL[k], WHERE[k] = r, f
        for fld in ('value', 'unit', 'tag', 'source', 'verified'):
            ok(fld in r, f'{k}: has {fld}')
        ok(r.get('tag') in TAGS, f'{k}: tag {r.get("tag")} in vocabulary')
        ok(isinstance(r.get('verified'), bool), f'{k}: verified is bool')
        ok(bool(r.get('source')) and bool(r['source'].get('doc') or r['source'].get('ref')), f'{k}: source has doc/ref')
        if r.get('tag') == 'estimated':
            t = r.get('tol')
            ok(t is not None and (t > 0 if isinstance(t, (int, float)) else True), f'{k}: estimated has tol>0')
        if r.get('tag') == 'derived' and r['source'].get('doc') == 'THIS':
            ok(bool(r.get('formula')), f'{k}: derived has formula')
        ok(r.get('value') is not None, f'{k}: value not null')
print(f'records: {len(ALL)} in {len(files)} files')

# 2. keymap
km = json.load(open(os.path.join(HERE, 'keymap.json')))
dims = {e['key'] for e in json.load(open(os.path.join(RES, 'dimensions.json')))['entries']}
sd = json.load(open(os.path.join(RES, 'service-data.json')))['sections']
ok(set(km['keys']) == set(ALL), f'keymap covers exactly the param keys ({len(km["keys"])} vs {len(ALL)})')
unresolved = []
for k, m in km['keys'].items():
    for s in m['sources']:
        if s.startswith('dimensions.json#'):
            good = s.split('#', 1)[1] in dims
        elif s.startswith('service-data.json#'):
            mm = re.match(r'(\w+)\[(\d+)\]$', s.split('#', 1)[1])
            good = bool(mm) and mm.group(1) in sd and int(mm.group(2)) < len(sd[mm.group(1)])
        elif s.startswith(('research/', 'tools/')):
            good = os.path.exists(os.path.join(ROOT, s))   # follow-up raw files / pages (merge-xr650l 2026-12-16)
        else:
            good = False
        if not good:
            unresolved.append((k, s))
    for i in m.get('inputs', []):
        if i not in ALL:
            unresolved.append((k, 'input:' + i))
    ok(m['assembly'] + '.json' == WHERE[k], f'keymap assembly of {k}')
ok(not unresolved, f'all keymap source ids resolve ({len(unresolved)} unresolved: {unresolved[:5]})')
ok(set(m['tag'] for m in km['keys'].values()) <= TAGS, 'keymap tags')

# 3. hard-point set
HP = ['vehicle.wheelbase', 'vehicle.length', 'vehicle.width', 'vehicle.height',
      'chassis.caster_deg', 'chassis.trail', 'chassis.fork_offset_total', 'chassis.clamp_offset', 'chassis.fork_spacing',
      'chassis.head.top', 'chassis.head.bottom', 'chassis.swingarm.pivot', 'chassis.swingarm.length',
      'chassis.shock.eye_upper', 'chassis.shock.eye_lower', 'chassis.shock.eye_to_eye',
      'engine.crank_centre', 'engine.cyl_tilt_deg', 'engine.bore', 'engine.stroke', 'engine.rod_cc',
      'drive.countershaft', 'drive.sprocket.front.teeth', 'drive.sprocket.rear.teeth', 'drive.chain.pitch', 'drive.chain.links',
      'wheel.front.tyre.od', 'wheel.rear.tyre.od', 'wheel.*.rim.bead_seat_dia', 'wheel.*.rim.width', 'wheel.*.spokes',
      'wheel.*.hub_to_rim_offset', 'brake.*.disc.od', 'brake.*.disc.id', 'brake.*.disc.thk', 'brake.*.disc.bolts', 'brake.*.disc.bolt_pcd',
      'rider.seat_low_point', 'rider.footpeg', 'rider.grip',
      'layout.side.chain', 'layout.side.disc_front', 'layout.side.disc_rear', 'layout.side.exhaust',
      # task chassis list
      'chassis.axle.rear', 'chassis.axle.front', 'chassis.wheel.front.radius', 'chassis.wheel.rear.radius',
      'chassis.steering_axis.ground_x', 'lamp.headlight', 'lamp.tail', 'exhaust.outlet', 'tank.filler_cap', 'bodywork.tank.envelope_side']
missing = []
for k in HP:
    for kk in ([k.replace('*', 'front'), k.replace('*', 'rear')] if '*' in k else [k]):
        if kk not in ALL:
            missing.append(kk)
ok(not missing, f'hard-point keys present (missing: {missing})')
chassis_est_no_tol = [k for k, r in ALL.items() if WHERE[k] == 'chassis.json' and r['tag'] == 'estimated' and r.get('tol') is None]
ok(not chassis_est_no_tol, 'chassis estimated keys have tol')

# 4. points / sides
for k in ['chassis.axle.rear', 'chassis.axle.front', 'chassis.head.top', 'chassis.head.bottom', 'chassis.swingarm.pivot',
          'chassis.shock.eye_upper', 'chassis.shock.eye_lower', 'engine.crank_centre', 'drive.countershaft', 'rider.footpeg',
          'rider.grip', 'rider.seat_low_point', 'lamp.headlight', 'lamp.tail', 'exhaust.outlet', 'tank.filler_cap']:
    v = ALL[k]['value']
    ok(isinstance(v, list) and len(v) == 3 and all(isinstance(x, (int, float)) for x in v) and ALL[k]['unit'] == 'm',
       f'{k} is [x,y,z] m')
    ok(-1.0 < v[0] < 2.3 and -0.01 <= v[1] < 1.6 and abs(v[2]) < 0.5, f'{k} within the bike envelope')
want = {'layout.side.chain': 'L', 'layout.side.disc_front': 'L', 'layout.side.disc_rear': 'R', 'layout.side.exhaust': 'R'}
for k, s in want.items():
    ok(ALL[k]['value'] == s, f'{k} = {s} (ARCHITECTURE.md / INDEX E1 convention)')
ok(ALL['drive.countershaft']['value'][2] < 0, 'countershaft sprocket on -Z (left)')
ok(ALL['exhaust.outlet']['value'][2] > 0, 'exhaust outlet on +Z (right)')

# 5. independent recomputation from the tables
V = lambda k: ALL[k]['value']
eps = math.radians(V('chassis.caster_deg'))
R = V('chassis.wheel.front.radius')
fa, ra = V('chassis.axle.front'), V('chassis.axle.rear')
res = []
trail1 = (R * math.sin(eps) - V('chassis.fork_offset_total')) / math.cos(eps)
res.append(('trail from rake+total offset+R', trail1, V('chassis.trail'), 0.001))
trail2 = (R * math.sin(eps) - (V('chassis.clamp_offset') + V('chassis.fork_axle_lead'))) / math.cos(eps)
res.append(('trail from rake+(clamp est+lead est)+R', trail2, V('chassis.trail'), 0.001))
ht, hb = V('chassis.head.top'), V('chassis.head.bottom')
gx = ht[0] - (ht[1]) * (ht[0] - hb[0]) / (ht[1] - hb[1])
res.append(('trail from head points (ground intercept - front contact)', gx - fa[0], V('chassis.trail'), 0.001))
res.append(('wheelbase from axle points', fa[0] - ra[0], V('vehicle.wheelbase'), 0.001))
ang = math.degrees(math.atan2(hb[0] - ht[0], ht[1] - hb[1]))
res.append(('caster from head points (deg)', ang, V('chassis.caster_deg'), 0.1))
res.append(('front axle y = R_front', fa[1], R, 0.002))
res.append(('rear axle y = R_rear', ra[1], V('chassis.wheel.rear.radius'), 0.002))
C = math.dist(V('drive.countershaft')[:2], ra[:2]) * 1000
p, z1, z2 = V('drive.chain.pitch'), V('drive.sprocket.front.teeth'), V('drive.sprocket.rear.teeth')
L = 2 * C / p + (z1 + z2) / 2 + (z2 - z1) ** 2 * p / (4 * math.pi ** 2 * C)
res.append(('chain links over the countershaft/axle points', L, V('drive.chain.links'), 1.0))
res.append(('swingarm length from points', math.dist(V('chassis.swingarm.pivot')[:2], ra[:2]), V('chassis.swingarm.length'), 0.001))
pin = [V('engine.crank_centre')[i] + V('engine.cylinder_axis')[i] * (V('engine.pin_height_tdc') / 1000) for i in range(2)]
res.append(('piston pin at TDC above crank (m, along axis)', math.dist(pin, V('engine.crank_centre')[:2]),
            (V('engine.rod_cc') + V('engine.stroke') / 2) / 1000, 1e-6))
# shock fit at rest (follow-up merge 2026-12-16): eyes from the tables vs free length - static compression
e2e = math.dist(V('chassis.shock.eye_upper')[:2], V('chassis.shock.eye_lower')[:2])
res.append(('shock eye distance from points vs length_static (m)', e2e, V('chassis.shock.length_static'), 0.001))
res.append(('shock length_static vs (eye_to_eye - static compression)/1000 (m)', V('chassis.shock.length_static'),
            (V('shock.eye_to_eye') - V('shock.static_compression_est')) / 1000, 1e-6))
ok(V('shock.eye_to_eye') - V('shock.stroke') < e2e * 1000 < V('shock.eye_to_eye'), 'shock at rest between bottomed and topped-out length')
ok(V('chassis.shock.eye_upper')[1] > V('chassis.shock.eye_lower')[1] > V('vehicle.ground_clearance'), 'shock eyes ordered above ground clearance')
res.append(('ProX rod: c-c - BE/2 - pin bore/2 = shaft (mm)', V('engine.rod_cc') - V('engine.conrod.big_end_bore') / 2
            - V('engine.conrod.small_end_bore_am') / 2, V('engine.conrod.shaft_length'), 0.01))
res.append(('crown at TDC = rod + stroke/2 + CH (mm)', V('engine.rod_cc') + V('engine.stroke') / 2 + V('engine.piston.compression_height'),
            V('engine.piston.crown_height_tdc'), 1e-6))
res.append(('front sprocket pitch dia', V('drive.sprocket.front.pitch_dia.check'), V('drive.sprocket.front.pitch_dia'), 0.05))
res.append(('rear sprocket pitch dia (D1: 227.58)', V('drive.sprocket.rear.pitch_dia.check'), V('drive.sprocket.rear.pitch_dia'), 0.05))
res.append(('displacement from bore/stroke (cm3)', math.pi / 4 * V('engine.bore') ** 2 * V('engine.stroke') / 1000, V('engine.displacement'), 0.5))
for i in range(1, 6):
    res.append((f'gear {i} ratio from teeth', V(f'engine.ratio.gear{i}.check'), V(f'engine.ratio.gear{i}'), 0.0015))
print('\nindependent recomputation (residual = model - published):')
for name, m, pub, tol in res:
    r = m - pub
    good = abs(r) <= tol
    print(f'  {"PASS" if good else "FAIL"} {name}: {m:.5f} vs {pub} residual {r:+.5f} (tol {tol})')
    ok(good, f'recompute: {name}')
cc = json.load(open(os.path.join(HERE, 'chassis.json')))['crossChecks']
ok(all(c['pass'] for c in cc if c['kind'] == 'model'), 'build.py model cross-checks pass')

# 6. geometry.js
bm = open(os.path.join(ROOT, 'src', 'core', 'bike-model.js')).read()
gblock = bm[bm.index('this.geometry = {'):]
gblock = gblock[:gblock.index('};')]
gfields = re.findall(r'^\s+(\w+):\s*(new THREE\.Vector3|[-\d.]+)', gblock, re.M)
eblock = bm[bm.index('this.engineParams = {'):]
eblock = eblock[:eblock.index('};')]
efields = re.findall(r'(\w+):\s*(new THREE\.Vector3|[-\d.]+)', eblock)
url = 'file://' + os.path.join(HERE, 'geometry.js')
out = subprocess.run(['node', '--input-type=module', '-e', f"import('{url}').then(m=>{{const o={{...m.default}};delete o.applyToModel;"
                      f"console.log(JSON.stringify({{...o, hasApply: typeof m.applyToModel==='function'}}))}})"],
                     capture_output=True, text=True, cwd=ROOT)
ok(out.returncode == 0, f'geometry.js imports in node ({out.stderr.strip()[:200]})')
if out.returncode == 0:
    G = json.loads(out.stdout)
    ok(G['hasApply'], 'applyToModel exported')
    for name, kind in gfields:
        v = G['geometry'].get(name)
        if kind.startswith('new'):
            ok(isinstance(v, list) and len(v) == 3 and all(math.isfinite(x) for x in v), f'geometry.{name} is [x,y,z]')
        else:
            ok(isinstance(v, (int, float)) and math.isfinite(v), f'geometry.{name} is a number')
    ok(len(gfields) == len(G['geometry']), f'geometry.js has exactly the {len(gfields)} BikeModel.geometry fields')
    for name, kind in efields:
        ok(name in G['engineParams'], f'engineParams.{name} present')
    for k in G['geometry']:
        ok(f'geometry.{k}' in G['provenance'], f'provenance for geometry.{k}')
    for k in G['engineParams']:
        ok(f'engineParams.{k}' in G['provenance'], f'provenance for engineParams.{k}')
    for k, p in G['provenance'].items():
        ok(p['key'] in ALL and p['tag'] == ALL[p['key']]['tag'], f'provenance {k} -> {p["key"]} tag matches')
        if p['tag'] == 'estimated':
            ok('tol' in p, f'provenance {k} carries tol')
    ok(abs(G['geometry']['trail'] - V('chassis.trail')) < 1e-9 and G['geometry']['frontAxle'] == V('chassis.axle.front'),
       'geometry.js values equal the JSON tables')
    ep = G['engineParams']
    ok(abs(ep['stroke'] - 0.082) < 1e-9 and abs(ep['rodLength'] - 0.132) < 1e-9, 'engineParams stroke/rod in metres')
    ok(ep['ivo'] < 0 < ep['ivc'] < ep['evo'] < 720 < ep['evc'], 'timing order ivo<0<ivc<evo<720<evc')
    ok(abs(math.hypot(*ep['cylinderAxis'][:2]) - 1) < 1e-5, 'cylinderAxis is unit length')

print(f'\n{len(OK)} checks passed, {len(FAIL)} failed')
for f in FAIL[:40]:
    print('  FAIL', f)
sys.exit(1 if FAIL else 0)
