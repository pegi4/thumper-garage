#!/usr/bin/env python3
"""Validate the XR650R parameter tables (MODELING-PLAN stage 0.3 gate) and report geometry residuals.

Run:  python3 -I tools/asset-pipeline/params/xr650r/validate_params.py [--report build/reports/xr650r.params.json]

Checks
  S1  every table parses; every record has value, unit, tag (allowed set), source, boolean verified
  S2  every estimated record has a tol with at least one component > 0
  S3  every derived record has a formula (or a source doc other than DER)
  S4  every hard-point key (DATA-MODEL.md 4.6) and every chassis key the brief asks for is present
  S5  keymap.json <-> tables: same key set; every entry id resolves in dimensions.json / service-data.json
  S6  every source doc id is listed in sources.json
  G*  geometry: wheelbase, trail (model and cross-market), steering-axis points, axle heights, swingarm length,
      shock fit between its mounts (SH1-SH4: extended/compressed length, free sag vs the documented rider sag),
      owner-measured axle lead (G3f), fork-tube axis (FK), disc ligaments (B1), chain links (D2), sprocket pitch
      diameters (D1), slider-crank TDC point and rod/piston stack (E4-E6), side layout signs, rider points vs OEM heights
  J1  geometry.js (imported with node) equals the tables
Exit code 1 if any hard check fails. Residuals are printed either way.
"""
import json
import math
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
RES = os.path.join(ROOT, 'research', 'xr650r')
TAGS = {'oem-manual', 'oem-brochure', 'aftermarket-spec', 'owner-measured', 'derived', 'estimated'}

tables = {}
for fn in sorted(os.listdir(HERE)):
    if fn.endswith('.json') and fn not in ('keymap.json', 'sources.json') and not fn.startswith('_'):
        tables[fn[:-5]] = json.load(open(os.path.join(HERE, fn), encoding='utf-8'))
keymap = json.load(open(os.path.join(HERE, 'keymap.json'), encoding='utf-8'))
sources = json.load(open(os.path.join(HERE, 'sources.json'), encoding='utf-8'))['sources']
dims = {e['key'] for e in json.load(open(os.path.join(RES, 'dimensions.json'), encoding='utf-8'))['entries']}
fup_raw = json.load(open(os.path.join(RES, 'data', 'followup.json'), encoding='utf-8'))
fup = {e['key']: e for e in fup_raw['entries']}
svc = json.load(open(os.path.join(RES, 'service-data.json'), encoding='utf-8'))['sections']

P = {}
for t, doc in tables.items():
    for k, r in doc['params'].items():
        assert k not in P, f'duplicate key {k}'
        P[k] = (t, r)

fails, results = [], []


def check(cid, ok, msg, **data):
    results.append({'id': cid, 'ok': bool(ok), 'msg': msg, **data})
    if not ok:
        fails.append(f'{cid}: {msg}')


def v(k):
    return P[k][1]['value']


def tol_of(k):
    return P[k][1].get('tol')


def srcs(r):
    s = r['source']
    return s if isinstance(s, list) else [s]


# ── S1-S3 ───────────────────────────────────────────────────────────────────────────────────────
bad = []
for k, (t, r) in P.items():
    for f in ('value', 'unit', 'tag', 'source', 'verified'):
        if f not in r:
            bad.append(f'{k} missing {f}')
    if r.get('value') is None:
        bad.append(f'{k} value is null')
    if r.get('tag') not in TAGS:
        bad.append(f'{k} bad tag {r.get("tag")}')
    if not isinstance(r.get('verified'), bool):
        bad.append(f'{k} verified not boolean')
check('S1', not bad, f'{len(P)} records in {len(tables)} tables have value/unit/tag/source/verified', problems=bad[:20])

bad = []
for k, (t, r) in P.items():
    if r['tag'] == 'estimated':
        tl = r.get('tol')
        comps = tl if isinstance(tl, list) else [tl]
        if tl is None or not any(isinstance(c, (int, float)) and c > 0 for c in comps):
            bad.append(k)
n_est = sum(1 for _, r in P.values() if r['tag'] == 'estimated')
check('S2', not bad, f'{n_est} estimated records all carry a positive tol', problems=bad)

bad = [k for k, (t, r) in P.items() if r['tag'] == 'derived' and not r.get('formula')
       and all(s.get('doc') == 'DER' for s in srcs(r))]
check('S3', not bad, 'derived records have a formula', problems=bad)

# ── S4 hard points ───────────────────────────────────────────────────────────────────────────────
hp = keymap['hardPointSet']
missing = [k for k in hp if k not in P]
check('S4a', not missing, f'{len(hp)} DATA-MODEL 4.6 hard-point keys present', missing=missing)
req = keymap['chassisRequired']
missing = [k for k in req if k not in P]
check('S4b', not missing, f'{len(req)} additional chassis keys from the brief present', missing=missing)
hp_est_no_tol = [k for k in hp if k in P and P[k][1]['tag'] == 'estimated' and P[k][1].get('tol') is None]
check('S4c', not hp_est_no_tol, 'estimated hard points have tol', problems=hp_est_no_tol)

# ── S5 keymap ────────────────────────────────────────────────────────────────────────────────────
km = keymap['keys']
check('S5a', set(km) == set(P), 'keymap key set == table key set',
      onlyKeymap=sorted(set(km) - set(P)), onlyTables=sorted(set(P) - set(km)))
bad = []
n_ent = 0
for k, e in km.items():
    if e['file'] != P.get(k, ('?',))[0] + '.json':
        bad.append(f'{k}: file {e["file"]}')
    for ent in e['entries'] + e['viaInputs'] + e.get('altEntries', []):
        n_ent += 1
        if ent.startswith('dimensions.json#'):
            if ent.split('#', 1)[1] not in dims:
                bad.append(f'{k}: {ent}')
        elif ent.startswith('followup.json#'):
            if ent.split('#', 1)[1] not in fup:
                bad.append(f'{k}: {ent}')
        elif ent.startswith('service-data.json#'):
            m = re.fullmatch(r'service-data\.json#sections\.([a-z_]+)\[(\d+)\]', ent)
            if not m or m.group(1) not in svc or int(m.group(2)) >= len(svc[m.group(1)]):
                bad.append(f'{k}: {ent}')
        else:
            bad.append(f'{k}: unknown entry form {ent}')
no_src = [k for k, e in km.items() if not e['entries'] and not e['viaInputs'] and P[k][1]['tag'] != 'estimated'
          and all(s.get('doc') not in ('OM-2007-ART', 'STD', 'FICHE-AU-2004') for s in srcs(P[k][1]))]
check('S5b', not bad, f'{n_ent} keymap entry ids resolve in research JSON', problems=bad[:20])
check('S5c', not no_src, 'every non-estimated key maps to at least one research entry (or a named document)',
      problems=no_src)

# ── S6 source ids ────────────────────────────────────────────────────────────────────────────────
bad = set()
for k, (t, r) in P.items():
    for s in srcs(r):
        if s.get('doc') not in sources:
            bad.add(f'{k}: {s.get("doc")}')
    for a in r.get('alt', []) or []:
        s = a.get('source') or {}
        if s.get('doc') not in sources:
            bad.add(f'{k} alt: {s.get("doc")}')
check('S6', not bad, 'all source doc ids are registered in sources.json', problems=sorted(bad))

# ── G geometry ───────────────────────────────────────────────────────────────────────────────────
mm = 1000.0
WB = v('vehicle.wheelbase')
fa, ra = v('chassis.axle.front'), v('chassis.axle.rear')
th = math.radians(v('chassis.caster_deg'))
R_f, R_r = v('wheel.front.radius') * mm, v('wheel.rear.radius') * mm
TR = v('chassis.trail')
d = v('chassis.fork_offset_total')

res = (fa[0] - ra[0]) * mm - WB
check('G1', abs(res) <= 1.0, f'wheelbase from axle points {(fa[0] - ra[0]) * mm:.2f} vs OEM {WB} mm', residual_mm=round(res, 3))
for a in P['vehicle.wheelbase'][1].get('alt', []):
    results.append({'id': 'G1-info', 'ok': True, 'msg': f'wheelbase alt {a["appliesTo"]}: {a["value"]} '
                    f'(model baseline residual {WB - a["value"]:+.1f} mm; market/rounding difference, C4)'})
axg = v('chassis.head.axis_ground')
dirv = v('chassis.head.axis_dir')
check('G2', abs(math.degrees(math.atan2(-dirv[0], dirv[1])) - v('chassis.caster_deg')) < 0.01,
      f'steering-axis direction matches caster {v("chassis.caster_deg")} deg')
trail_model = (axg[0] - v('chassis.contact.front')[0]) * mm
check('G3a', abs(trail_model - TR) <= 1.0, f'trail from model (axis ground intercept - front contact) {trail_model:.2f} '
      f'vs OEM {TR}', residual_mm=round(trail_model - TR, 3))
trail_from_offset = (R_f * math.sin(th) - d) / math.cos(th)
check('G3b', abs(trail_from_offset - TR) <= 0.05, f'trail recomputed from rake + total offset + R_front = '
      f'{trail_from_offset:.3f} vs {TR}', residual_mm=round(trail_from_offset - TR, 4))
# cross-market check: ED/DK published caster 27deg32min, trail 108 mm, 3.00-21 tyre (nominal R = 266.7 + 76.2)
th_ed = math.radians(27 + 32 / 60)
R_ed = 21 * 25.4 / 2 + 3.00 * 25.4
d_ed = R_ed * math.sin(th_ed) - 108 * math.cos(th_ed)
check('G3c', abs(d - d_ed) <= 1.0, f'total fork offset US {d:.2f} vs ED-derived {d_ed:.2f} mm (same fork and clamps)',
      residual_mm=round(d - d_ed, 3))
tr_us_pred = (R_f * math.sin(th) - d_ed) / math.cos(th)
check('G3d', abs(tr_us_pred - TR) <= 1.0, f'US trail predicted from the ED-derived offset {tr_us_pred:.2f} vs '
      f'published {TR} (G3 threshold 1 mm)', residual_mm=round(tr_us_pred - TR, 3))
tr_ed_pred = (R_ed * math.sin(th_ed) - d) / math.cos(th_ed)
check('G3e', abs(tr_ed_pred - 108) <= 1.0, f'ED trail predicted from the US offset {tr_ed_pred:.2f} vs published 108',
      residual_mm=round(tr_ed_pred - 108, 3))
res_off = d - 63.5
results.append({'id': 'G3-info', 'ok': True, 'msg': f'fork offset {d:.2f} vs dimensions.json 63.5 (rounded) '
                f'residual {res_off:+.2f} mm; clamp {v("chassis.clamp_offset")} ({P["chassis.clamp_offset"][1]["tag"]}) '
                f'+ lead {v("chassis.axle_lead"):.2f} (derived)'})
# owner tapes of the axle lead (follow-up merge): derived lead must agree within the combined tolerance
for fk in ('chassis.axle_lead_tt', 'chassis.axle_lead_tacan'):
    ow = float(fup[fk]['value'])
    lim = math.hypot(tol_of('chassis.axle_lead'), 1.0)
    check('G3f-' + fk.split('_')[-1], abs(v('chassis.axle_lead') - ow) <= lim,
          f'axle lead derived {v("chassis.axle_lead"):.2f} vs owner tape {ow} ({fup[fk]["doc"]}) residual '
          f'{v("chassis.axle_lead") - ow:+.2f} mm (limit {lim:.1f})', residual_mm=round(v('chassis.axle_lead') - ow, 3))
check('G3g', abs(v('chassis.clamp_offset') + v('chassis.axle_lead') - d) < 1e-3,
      f'clamp offset {v("chassis.clamp_offset")} + axle lead {v("chassis.axle_lead"):.2f} = total offset {d:.2f}')


def dist_to_axis(p):
    px, py = p[0] * mm - axg[0] * mm, p[1] * mm
    return abs(px * dirv[1] - py * dirv[0])


for k in ('chassis.head.top', 'chassis.head.bottom'):
    dd = dist_to_axis(v(k))
    check('FR2-' + k.split('.')[-1], dd <= 0.5, f'{k} lies on the steering axis ({dd:.3f} mm off)', residual_mm=round(dd, 4))
axle_to_axis = dist_to_axis(fa)
check('F3', abs(axle_to_axis - d) <= 0.5, f'front axle to steering axis {axle_to_axis:.2f} mm = total fork offset {d:.2f}',
      residual_mm=round(axle_to_axis - d, 4))
check('G4', abs(fa[1] * mm - R_f) < 0.01 and abs(ra[1] * mm - R_r) < 0.01,
      f'axle heights = tyre radii ({R_f:.1f}, {R_r:.1f} mm)')
pv = v('chassis.swingarm.pivot')
sl = math.hypot(pv[0] - ra[0], pv[1] - ra[1])
check('S-len', abs(sl - v('chassis.swingarm.length')) < 0.0005, f'swingarm length {sl:.4f} m = |pivot - rear axle|')
eu, el = v('chassis.shock.eye_upper'), v('chassis.shock.eye_lower')
e2e = math.hypot(eu[0] - el[0], eu[1] - el[1]) * mm          # mount (eye-centre) distance, modelled unladen state
L_ext = v('chassis.shock.eye_to_eye') * mm                    # extended (topped-out) shock length
stroke = v('shock.stroke')
L_cmp = v('shock.length_compressed')
ratio = v('linkage.ratio_avg')
sag_r = v('shock.sag.rider')
check('S2-md', abs(e2e - v('chassis.shock.mount_distance') * mm) < 0.1,
      f'chassis.shock.mount_distance {v("chassis.shock.mount_distance") * mm:.1f} = |eye_upper - eye_lower| {e2e:.1f}')
check('SH1', L_cmp <= e2e <= L_ext, f'shock fits its mounts at rest: compressed {L_cmp:g} <= mount distance {e2e:.1f} '
      f'<= extended {L_ext:g} mm (static compression {L_ext - e2e:.1f} mm)', residual_mm=round(e2e - L_ext, 2))
free_sag = (L_ext - e2e) * ratio
check('SH2', 0.0 <= free_sag < sag_r, f'implied unladen (free) sag {free_sag:.1f} mm at the wheel (static compression x '
      f'avg ratio {ratio}) lies between 0 and the documented rider sag {sag_r:g} mm (Teknik)',
      free_sag_mm=round(free_sag, 1))
L_sag = L_ext - sag_r / ratio
check('SH3', L_cmp < L_sag < e2e, f'at the documented rider sag {sag_r:g} mm the shock is {L_sag:.1f} mm long '
      f'({sag_r / ratio:.1f} mm into its {stroke:g} mm stroke, {100 * sag_r / ratio / stroke:.0f}%): shorter than the '
      f'unladen mount distance and longer than fully compressed', length_at_sag_mm=round(L_sag, 1))
check('SH4', abs(ratio * stroke - v('chassis.travel.rear')) <= 0.5,
      f'avg linkage ratio x stroke = {ratio * stroke:.1f} = rear wheel travel {v("chassis.travel.rear")}')
spr = v('shock.spring.installed_length')
check('S4-fit', spr < L_cmp, f'spring installed length {spr} fits inside the compressed shock length {L_cmp:g} '
      f'(and the {e2e:.0f} mm mount distance)')
results.append({'id': 'SH-info', 'ok': True, 'msg': f'OM-art eyes (re-read) give {e2e:.1f} mm vs sourced extended '
                f'{L_ext:g} (Teknik; Ohlins bolt-in 442): residual {e2e - L_ext:+.1f} mm = free-sag compression; old '
                f'estimate was 426 vs 430'})

# drivetrain
N1, N2 = v('drive.sprocket.front.teeth'), v('drive.sprocket.rear.teeth')
p = v('drive.chain.pitch')
for end, n in (('front', N1), ('rear', N2)):
    pd = p / math.sin(math.pi / n)
    check('D1-' + end, abs(pd - v(f'drive.sprocket.{end}.pitch_dia')) <= 0.05, f'{n}T pitch dia {pd:.3f} mm')
cs = v('drive.countershaft')
C = math.hypot(cs[0] - ra[0], cs[1] - ra[1]) * mm
links = 2 * C / p + (N1 + N2) / 2 + ((N2 - N1) / (2 * math.pi)) ** 2 / (C / p)
check('D2', abs(links - v('drive.chain.links')) <= 1.0, f'chain over modelled sprocket centres = {links:.2f} pitches vs '
      f'{v("drive.chain.links")} links (+/-1)', residual_links=round(links - v('drive.chain.links'), 3))
csi = v('drive.countershaft_ill')
Ci = math.hypot(csi[0] - ra[0], csi[1] - ra[1]) * mm
links_i = 2 * Ci / p + (N1 + N2) / 2 + ((N2 - N1) / (2 * math.pi)) ** 2 / (Ci / p)
results.append({'id': 'D2-info', 'ok': True, 'msg': f'raw OM-art countershaft gives {Ci:.1f} mm / {links_i:.2f} pitches '
                f'(residual {links_i - 110:+.2f} links); the hard point uses the chain-derived {C:.1f} mm '
                f'(moved {C - Ci:+.1f} mm along the same line, inside its +/-30 mm tol)'})

# engine kinematics
cc, ax = v('engine.crank_centre'), v('engine.cyl_axis')
check('E2-axis', abs(math.hypot(ax[0], ax[1]) - 1) < 1e-5 and abs(math.degrees(math.atan2(ax[0], ax[1])) - v('engine.cyl_tilt_deg')) < 0.01,
      f'cylinder axis is a unit vector at {v("engine.cyl_tilt_deg")} deg')
L, S_ = v('engine.rod_cc'), v('engine.stroke')
pin_tdc = [cc[0] + ax[0] * (L + S_ / 2) / mm, cc[1] + ax[1] * (L + S_ / 2) / mm]
pin_bdc = [cc[0] + ax[0] * (L - S_ / 2) / mm, cc[1] + ax[1] * (L - S_ / 2) / mm]
travel = math.hypot(pin_tdc[0] - pin_bdc[0], pin_tdc[1] - pin_bdc[1]) * mm
check('E4', abs(travel - S_) <= 0.05, f'piston travel {travel:.3f} = stroke {S_}; pin at TDC ({pin_tdc[0]:.4f}, '
      f'{pin_tdc[1]:.4f}) m, rod c-c {L} ({P["engine.rod_cc"][1]["tag"]} +/-{tol_of("engine.rod_cc")})')
crown = v('engine.piston.crown_at_tdc')
check('E5', abs(crown - (L + S_ / 2 + v('engine.piston.compression_height'))) < 0.01 and
      v('engine.conrod.big_end_bore') > v('engine.crank.pin_dia'),
      f'crown at TDC {crown} mm above the crank axis; big-end bore {v("engine.conrod.big_end_bore")} > crank pin '
      f'{v("engine.crank.pin_dia")} (needles {(v("engine.conrod.big_end_bore") - v("engine.crank.pin_dia")) / 2:g} mm)')
check('E6', abs(v('engine.conrod.small_end_id') - v('engine.piston.pin_od')) < 0.1,
      f'OEM small-end ID {v("engine.conrod.small_end_id")} fits the 23 mm pin of the aftermarket rods')
env = {k: v(f'engine.envelope.{k}') for k in ('case_front', 'case_rear', 'case_bottom')}
check('E-env', env['case_rear'][0] < cc[0] < env['case_front'][0] and cc[1] > env['case_bottom'][1],
      f'crank centre ({cc[0]}, {cc[1]}) lies inside the crankcase outline read on the same view')
sk = v('engine.envelope.skid_bottom')
results.append({'id': 'E-env-info', 'ok': True, 'msg': f'skid-plate bottom from OM art {sk[1] * mm:.0f} mm vs OEM ground '
                f'clearance {v("vehicle.ground_clearance")} (residual {sk[1] * mm - v("vehicle.ground_clearance"):+.0f} mm, '
                f'tol 35)'})
t = v('engine.timing.crank_deg')
check('E-timing', t == {'ivo': -v('engine.timing.ivo_btdc'), 'ivc': 180 + v('engine.timing.ivc_abdc'),
                        'evo': 540 - v('engine.timing.evo_bbdc'), 'evc': 720 + v('engine.timing.evc_atdc')},
      f'valve timing in crank degrees {t}')
for g in range(1, 6):
    tt = v(f'engine.gear.{g}.teeth')
    r = tt['countershaft'] / tt['mainshaft']
    check(f'E-gear{g}', abs(r - v(f'engine.gear.{g}.ratio')) <= 0.0015, f'gear {g} {tt["countershaft"]}/{tt["mainshaft"]} = '
          f'{r:.4f} vs {v(f"engine.gear.{g}.ratio")}')

# discs (follow-up merge): bore < bolt hole < braking band, ligaments positive
for end in ('front', 'rear'):
    od, idd, pcd, hole = (v(f'brake.{end}.disc.{k}') for k in ('od', 'id', 'bolt_pcd', 'bolt_hole'))
    lig = (pcd - hole - idd) / 2
    band = (od - pcd - hole) / 2
    check('B1-' + end, lig > 2.0 and band > 25.0,
          f'{end} disc ID {idd} / PCD {pcd} / hole {hole} / OD {od}: bore ligament {lig:.2f} mm, hole to rim {band:.1f} mm')

# fork tube axis (follow-up merge): cap top and axle-holder bottom on the tube axis = steering axis + clamp offset
for k in ('fork.cap_top', 'fork.axle_holder_bottom'):
    pnt = v(k)
    px, py = pnt[0] * mm - axg[0] * mm, pnt[1] * mm
    sd = px * dirv[1] - py * dirv[0]           # signed: + = ahead of the steering axis
    check('FK-' + k.split('.')[-1], abs(sd - v('chassis.clamp_offset')) <= 0.5,
          f'{k} is {sd:.2f} mm ahead of the steering axis = clamp offset {v("chassis.clamp_offset")}',
          residual_mm=round(sd - v('chassis.clamp_offset'), 3))

# sides (E1)
side = {k.split('.')[-1]: P[k][1]['value'] for k in P if k.startswith('layout.side.')}
sgn = lambda s: -1 if s == 'L' else 1  # noqa: E731
side_ok = [
    ('exhaust.outlet z', v('exhaust.outlet')[2], side['exhaust']),
    ('exhaust.muffler.end z', v('exhaust.muffler.end')[2], side['exhaust']),
    ('drive.chain.line_z', v('drive.chain.line_z'), side['chain']),
    ('brake.front.disc.z', v('brake.front.disc.z'), side['disc_front']),
    ('brake.rear.disc.z', v('brake.rear.disc.z'), side['disc_rear']),
]
bad = [f'{n}={z} vs side {s}' for n, z, s in side_ok if (z > 0) != (sgn(s) > 0)]
expect = {'chain': 'L', 'disc_front': 'L', 'disc_rear': 'R', 'exhaust': 'R', 'brake_pedal': 'R', 'sprocket_front': 'L'}
bad += [f'layout.side.{k}={side.get(k)} expected {e}' for k, e in expect.items() if side.get(k) != e]
check('G6', not bad, 'side layout agrees with ARCHITECTURE.md and erratum E1 (chain/front disc L, rear disc/pedal/exhaust R)',
      problems=bad)
check('G6-peg', v('rider.footpeg')[2] > 0 and v('rider.grip')[2] > 0, 'footpeg and grip points are the RIGHT-side ones (+Z)')

# rider points vs OEM figures
check('G5-seat', abs(v('rider.seat_low_point')[1] * mm - v('vehicle.seat_height')) <= 0.5,
      'seat low point height = OEM seat height')
check('G5-peg', abs(v('rider.footpeg')[1] * mm - v('vehicle.footpeg_height')) <= 0.5, 'footpeg height = OEM 411')
check('C1-width', v('rider.handguard_tip')[2] * 2 * mm == v('vehicle.width') and v('rider.grip')[2] * 2 < v('vehicle.width') / mm,
      'handguard tips span the OEM width; bar ends inside it')
ft = v('bodywork.front_tyre_front')[0] * mm
rt = v('bodywork.rear_fender_tip')[0] * mm
check('G5-length', abs((ft - rt) - v('vehicle.length')) <= 1.0, f'front tyre to rear fender tip {ft - rt:.1f} = OEM length')
results.append({'id': 'G5-info', 'ok': True, 'msg': f'rear fender tip derived {rt:.0f} mm vs OM art -386/-387 '
                f'(residual {rt + 386.5:+.0f} mm, ILL tol 25-40)'})
mw = v('vehicle.mass_wet')
results.append({'id': 'M-info', 'ok': True, 'msg': f'wet mass {mw} kg (dry 125.5 + fluids); same fluid allowance on ED '
                f'dry 131 gives {131 + (mw - 125.5):.1f} vs OEM ED curb 142'})

# ── J1 geometry.js ───────────────────────────────────────────────────────────────────────────────
js_path = os.path.join(HERE, 'geometry.js')
try:
    out = subprocess.run(['node', '--input-type=module', '-e',
                          f'import g from {json.dumps("file://" + js_path)}; console.log(JSON.stringify(g));'],
                         capture_output=True, text=True, timeout=60)
    G = json.loads(out.stdout)
    prov = G['provenance']
    bad = []

    def cmpv(a, b, scale=1.0):
        if isinstance(a, list):
            return all(abs(x - y * scale) < 1e-6 for x, y in zip(a, b))
        if isinstance(a, (int, float)):
            return abs(a - b * scale) < 1e-6
        return a == b

    for sect in ('geometry', 'engineParams', 'hardPoints'):
        for f, val in G[sect].items():
            pr = prov.get(f'{sect}.{f}')
            if not pr:
                bad.append(f'{sect}.{f}: no provenance')
                continue
            key = pr['key']
            if key not in P:
                bad.append(f'{sect}.{f}: unknown key {key}')
                continue
            r = P[key][1]
            if r['tag'] == 'estimated' and 'tol' not in pr:
                bad.append(f'{sect}.{f}: estimated without tol')
            tv = r['value']
            if key == 'engine.timing.crank_deg':
                ok = val == tv[f]
            elif key == 'drive.sprocket.front.teeth':
                ok = val == [v('drive.sprocket.front.teeth'), v('drive.sprocket.rear.teeth')]
            elif key == 'engine.piston.pin_od':
                ok = abs(val - 0.023) < 1e-9
            elif r['unit'] == 'mm':
                ok = cmpv(val, tv, 1 / mm)
            else:
                ok = cmpv(val, tv)
            if not ok:
                bad.append(f'{sect}.{f}={val} vs {key}={tv} {r["unit"]}')
    need = ['wheelbase', 'frontWheelRadius', 'rearWheelRadius', 'frontAxle', 'rearAxle', 'swingarmPivot', 'rakeDeg',
            'trail', 'frontTravel', 'rearTravel', 'seat', 'footpeg', 'grip', 'headlight', 'tailLight', 'exhaustOutlet',
            'massKg', 'comHeight']
    bad += [f'geometry.{f} missing' for f in need if f not in G['geometry']]
    need_e = ['crankCenter', 'cylinderAxis', 'stroke', 'rodLength', 'valveLiftIn', 'valveLiftEx', 'ivo', 'ivc', 'evo', 'evc']
    bad += [f'engineParams.{f} missing' for f in need_e if f not in G['engineParams']]
    check('J1', not bad, f'geometry.js imports in node and matches the tables ({sum(len(G[s]) for s in ("geometry", "engineParams", "hardPoints"))} fields, all with provenance)',
          problems=bad[:20])
except (OSError, ValueError, subprocess.TimeoutExpired) as ex:  # node missing or bad output
    check('J1', False, f'could not import geometry.js with node: {ex}')

# ── report ───────────────────────────────────────────────────────────────────────────────────────
tags = {}
for _, r in P.values():
    tags[r['tag']] = tags.get(r['tag'], 0) + 1
summary = {'bike': 'xr650r', 'tables': len(tables), 'params': len(P), 'tags': tags,
           'verified': sum(1 for _, r in P.values() if r['verified']), 'failures': fails, 'results': results}
for r in results:
    print(('PASS ' if r['ok'] else 'FAIL ') + f'{r["id"]:<14} {r["msg"]}' + (f'  {r.get("problems") or r.get("missing")}' if not r['ok'] else ''))
print(f'\n{len(P)} params in {len(tables)} tables; tags {tags}; verified {summary["verified"]}; '
      f'{len(fails)} failures')
if '--report' in sys.argv:
    path = os.path.join(ROOT, sys.argv[sys.argv.index('--report') + 1])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(summary, open(path, 'w', encoding='utf-8'), indent=1)
    print('report ->', os.path.relpath(path, ROOT))
sys.exit(1 if fails else 0)
