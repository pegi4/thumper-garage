"""Build dimensions.json (DR650SE schema: {bike, notes, entries:[{key, component, value, unit, source:{type,url,note}, verified, verification, tol?}], totals}).
OEM values are copied from service-data.json rows (single source of truth, script-verified quotes); derived values are computed here;
photo estimates come from references/sideview-2025-P90579160-points.json; power/torque from references/power-torque-presskit2019-digitised.json.
Usage: python3 -I build_dimensions.py <bike-dir>
"""
import json, os, sys, math, collections
ROOT = sys.argv[1]
sd = json.load(open(os.path.join(ROOT, 'service-data.json')))
docs = {s['id']: s for s in sd['sources']}
rows = {r['item']: r for sec in sd['sections'].values() for r in sec}
E = []

def oem(key, comp, item, value=None, unit=None, note=None):
    r = rows[item]
    src = r['source']; d = docs[src['doc']]
    E.append({'key': key, 'component': comp, 'value': r['value'] if value is None else value, 'unit': unit or r.get('unit'),
              'source': {'type': r['kind'], 'url': d['url'], 'note': f"{src['doc']} pdf p.{src['pdfPage']}: \"{src['quote']}\"" + (f'; {note}' if note else '') + (f"; applies: {r['applies']}" if r.get('applies') else '')},
              'verified': r['verified'], 'verification': 'service-data.json row "' + item + '": ' + r['verification']})

def add(key, comp, value, unit, typ, note, verified=False, verification='', tol=None, url=None):
    e = {'key': key, 'component': comp, 'value': value, 'unit': unit, 'source': {'type': typ, 'url': url, 'note': note}, 'verified': verified, 'verification': verification}
    if tol is not None: e['tol'] = tol
    E.append(e)

# ---------------- vehicle (OEM)
oem('vehicle.length', 'vehicle', 'Length over rear wheel', 2160, 'mm')
oem('vehicle.length_lowered', 'vehicle', 'Length, lowered', 2150, 'mm')
oem('vehicle.height_windscreen_2020_24', 'vehicle', 'Height over windscreen (2020-2024)', [1320, 1420], 'mm', 'range = windscreen positions')
oem('vehicle.height_wo_mirrors_2025', 'vehicle', 'Height without mirrors (2025+)', 1416, 'mm')
oem('vehicle.width_hand_lever_2020_24', 'vehicle', 'Width with hand lever (2020-2024)', 860, 'mm')
oem('vehicle.width_hand_protectors_2025', 'vehicle', 'Width with hand protectors (2025+)', 920, 'mm')
oem('vehicle.width_with_cases', 'vehicle', 'Width with cases (OA)', 1000, 'mm')
oem('vehicle.seat_height_2020_24', 'seat', 'Seat height (2020-2024)', 825, 'mm')
oem('vehicle.seat_height_2025', 'seat', 'Seat height (2025+)', 820, 'mm')
oem('vehicle.seat_height_low_seat', 'seat', 'Seat height, low seat OE', 795, 'mm')
oem('vehicle.seat_height_lowered', 'seat', 'Seat height, lowered suspension OE', 775, 'mm')
oem('vehicle.seat_height_high_2025', 'seat', 'Seat height, high seat OE (2025+)', 845, 'mm')
oem('vehicle.inside_leg_arc_2020_24', 'seat', 'Inside-leg arc (2020-2024)', 1840, 'mm')
oem('vehicle.inside_leg_arc_2025', 'seat', 'Inside-leg arc (2025+)', 1830, 'mm')
oem('vehicle.mass_kerb_2020_24', 'vehicle', 'Kerb weight DIN, 90 % fuel (2020-2024)', 219, 'kg')
oem('vehicle.mass_kerb_2025', 'vehicle', 'Kerb weight DIN, 90 % fuel (2025+)', 216, 'kg')
oem('vehicle.wheel_load_front', 'vehicle', 'Front wheel load, unladen', 112, 'kg')
oem('vehicle.wheel_load_rear', 'vehicle', 'Rear wheel load, unladen', 107, 'kg')
oem('vehicle.gvw', 'vehicle', 'Permissible gross weight', 438, 'kg')
oem('fuel.tank_capacity', 'fuel tank', 'Fuel tank capacity', 15.5, 'l')
oem('fuel.tank_mass', 'fuel tank', 'Plastic fuel tank mass', 2.8, 'kg')
# ---------------- chassis geometry
oem('chassis.wheelbase_2020_24', 'chassis', 'Wheelbase (2019 kit)', 1521, 'mm')
oem('chassis.wheelbase_2025', 'chassis', 'Wheelbase (2024 kit)', 1535, 'mm')
oem('chassis.head_angle_2020_24', 'chassis', 'Steering head angle (2019 kit)', 60.5, 'deg')
oem('chassis.head_angle_2025', 'chassis', 'Steering head angle (2024 kit)', 64, 'deg')
oem('chassis.fork_offset_2020_24', 'chassis', 'Fork offset (2019 kit)', 31, 'mm')
oem('chassis.trail_2020_24', 'chassis', 'Trail (castor) 2019 kit', 105.2, 'mm')
oem('chassis.trail_2025', 'chassis', 'Trail (castor) 2024 kit', 105, 'mm')
oem('chassis.travel_front', 'suspension', 'Front wheel travel', 170, 'mm')
oem('chassis.travel_rear', 'suspension', 'Rear wheel travel', 172, 'mm')
oem('chassis.travel_front_lowered', 'suspension', 'Front wheel travel, lowered', 150, 'mm')
oem('chassis.travel_rear_lowered', 'suspension', 'Rear wheel travel, lowered', 152, 'mm')
oem('fork.tube_diameter', 'front fork', 'Fork tube diameter', 43, 'mm', 'USD; 2020-24 non-adjustable (gold or black tubes per style), 2025+ adjustable')
# geometry check (derived): trail t = (R*sin(eps) - d)/cos(eps), eps = 90 - head angle
R = 599.8 / 2
for ha in (60.5, 62.4, 64.0):
    eps = math.radians(90 - ha)
    add(f'chassis.geometry_check.offset_for_trail105_at_{ha}', 'chassis', round(R * math.sin(eps) - 105.2 * math.cos(eps), 1), 'mm', 'derived',
        f'total fork offset that gives 105.2 mm trail with R = 299.9 mm (nominal 120/70 ZR17) at head angle {ha} deg (from horizontal): d = R sin(eps) - t cos(eps). '
        'BMW states offset 31 mm (PK2019) -> 60.5 deg/31 mm/105.2 mm are mutually inconsistent (60.5 deg would give ~134 mm trail). Photo of 2025 bike: fork ~27.6 deg from vertical (= 62.4 deg).',
        verified=True, verification='computed by build_dimensions.py')
add('chassis.wheelbase_photo_2025', 'chassis', 1531, 'mm', 'estimated', 'axle distance on calibrated studio photo P90579160 (2025 model); scale from nominal tyre ODs',
    tol=10, verification='circle fits sd < 1 px; result lies between 1523 (motorradundreisen database) and 1535 (PK2024)')
add('chassis.wheelbase_secondary_2025', 'chassis', 1523, 'mm', 'aftermarket-spec', 'motorradundreisen.de model database (secondary, press-derived)', url='https://www.motorradundreisen.de/motorraddatenbank/bmw/f-900-xr-11334.html')
add('chassis.fork_angle_photo_2025', 'chassis', 62.4, 'deg', 'estimated', 'fork tube edge scan rows 1455-1545 on P90579160: 27.6 deg from vertical', tol=1.0)
# ---------------- wheels, tyres, brakes
oem('wheel.front_rim', 'front wheel', 'Front rim', '3.50x17', None)
oem('wheel.rear_rim', 'rear wheel', 'Rear rim', '5.50x17', None)
oem('tyre.front', 'front tyre', 'Front tyre', '120/70 ZR17', None)
oem('tyre.rear', 'rear tyre', 'Rear tyre', '180/55 ZR17', None)
add('wheel.bead_seat_diameter', 'wheels', 431.8, 'mm', 'derived', '17 in x 25.4', verified=True, verification='arithmetic')
add('wheel.front_rim_width', 'front wheel', 88.9, 'mm', 'derived', '3.50 in x 25.4', verified=True, verification='arithmetic')
add('wheel.rear_rim_width', 'rear wheel', 139.7, 'mm', 'derived', '5.50 in x 25.4', verified=True, verification='arithmetic')
add('tyre.front_od_nominal', 'front tyre', 599.8, 'mm', 'derived', '431.8 + 2 x 0.70 x 120 (ETRTO nominal; real tyres +/-1 %)', verified=True, verification='arithmetic', tol=6)
add('tyre.rear_od_nominal', 'rear tyre', 629.8, 'mm', 'derived', '431.8 + 2 x 0.55 x 180', verified=True, verification='arithmetic', tol=6)
add('tyre.front_width_nominal', 'front tyre', 120, 'mm', 'oem-manual', 'section width from designation 120/70 ZR17', verified=True, verification='see tyre.front')
add('tyre.rear_width_nominal', 'rear tyre', 180, 'mm', 'oem-manual', 'section width from designation 180/55 ZR17', verified=True, verification='see tyre.rear')
add('brake.front_disc_od', 'front brake', 320, 'mm', 'oem-brochure', 'twin floating discs, 4-piston radial calipers', verified=rows['Front brake']['verified'], verification='service-data.json row "Front brake"')
add('brake.rear_disc_od', 'rear brake', 265, 'mm', 'oem-brochure', 'single disc, 1-piston floating caliper', verified=rows['Rear brake']['verified'], verification='service-data.json row "Rear brake"')
oem('brake.front_disc_thickness', 'front brake', 'Front disc thickness new', 4.5, 'mm')
oem('brake.rear_disc_thickness', 'rear brake', 'Rear disc thickness new', 5.0, 'mm')
add('wheel.front_bearing', 'front wheel', '25x47', 'mm', 'oem-manual', 'fiche 36_2476 ref 05 Grooved ball bearing 25X47 (qty 2) -> front axle 25 mm', verified=True, verification='parts.json')
# ---------------- engine
oem('engine.bore', 'engine', 'Bore', 86, 'mm')
oem('engine.stroke', 'engine', 'Stroke', 77, 'mm')
oem('engine.displacement', 'engine', 'Displacement', 895, 'cm3')
oem('engine.compression_ratio', 'engine', 'Compression ratio', 13.1, ':1')
oem('engine.valve_inlet', 'engine', 'Intake valve head diameter', 33.5, 'mm')
oem('engine.valve_exhaust', 'engine', 'Exhaust valve head diameter', 27.2, 'mm')
oem('engine.throttle_diameter', 'intake', 'Throttle valve diameter', 48, 'mm')
oem('engine.crankpin_offset', 'engine', 'Crankpin offset', 90, 'deg')
oem('engine.firing_interval', 'engine', 'Firing interval', '270/450', 'deg crank')
oem('engine.rpm_max_2020_24', 'engine', 'Maximum engine speed (2020-2024)', 9000, 'rpm')
oem('engine.rpm_max_2025', 'engine', 'Maximum engine speed (2025+)', 9250, 'rpm')
oem('engine.rpm_idle', 'engine', 'Idle speed', 1250, 'rpm', '+/-50')
add('engine.main_bearing_journal', 'crankshaft', 38, 'mm', 'oem-manual', 'fiche 11_6698 main bearing shells "D38X2" (journal Ø, nominal)', verified=True, verification='parts.json')
add('engine.big_end_journal', 'connecting rod', 42, 'mm', 'oem-manual', 'fiche 11_6699 con-rod bearing "D42X1.5"', verified=True, verification='parts.json')
add('engine.balancer_bearing', 'balance shafts', 24, 'mm', 'oem-manual', 'fiche 11_6758 bearing shells "D=24" (two balance shafts; con-rod bolt also listed in this diagram)', verified=True, verification='parts.json')
add('engine.conrod_bolt', 'connecting rod', 'M9x1x47', None, 'oem-manual', 'fiche 11_6699', verified=True, verification='parts.json')
v_cyl = math.pi / 4 * 8.6 ** 2 * 7.7
add('engine.displacement_per_cyl', 'engine', round(v_cyl, 1), 'cm3', 'derived', 'pi/4 x 8.6^2 x 7.7 (2 cyl = 894.6 cm3, matches 895)', verified=True, verification='arithmetic')
add('engine.bore_stroke_ratio', 'engine', round(86 / 77, 3), None, 'derived', '86/77', verified=True, verification='arithmetic')
add('engine.clearance_volume_per_cyl', 'engine', round(v_cyl / 12.1, 1), 'cm3', 'derived', 'Vd/(CR-1)', verified=True, verification='arithmetic')
for rpm in (1250, 6500, 8500, 9000, 9250):
    add(f'engine.mean_piston_speed_{rpm}', 'engine', round(2 * 0.077 * rpm / 60, 2), 'm/s', 'derived', '2 x stroke x rpm/60', verified=True, verification='arithmetic')
for rpm in (1250, 3000, 6500, 9000, 9250):
    add(f'sound.cycle_freq_{rpm}', 'sound', round(rpm / 120, 2), 'Hz', 'derived', 'half engine order (720-deg cycle) = rpm/120; dominant "lope" fundamental of the 270/450 twin', verified=True, verification='arithmetic')
    add(f'sound.mean_firing_freq_{rpm}', 'sound', round(rpm / 60, 2), 'Hz', 'derived', '2 firings per 720 deg = rpm/60 (1st engine order)', verified=True, verification='arithmetic')
    add(f'sound.firing_gaps_ms_{rpm}', 'sound', [round(270 / (rpm * 6) * 1000, 2), round(450 / (rpm * 6) * 1000, 2)], 'ms', 'derived', '270 and 450 deg at rpm: t = deg/(6 x rpm)', verified=True, verification='arithmetic')
# ---------------- power curve (digitised)
pc = json.load(open(os.path.join(ROOT, 'references', 'power-torque-presskit2019-digitised.json')))
for (r1, kw), (r2, nm) in zip(pc['power_kW'], pc['torque_Nm']):
    if r1 % 500 == 0 or r1 == 9250:
        add(f'engine.curve_{r1}rpm', 'engine output (2020-2024, EU 77 kW)', {'kW': kw, 'Nm': nm}, 'kW / Nm', 'derived',
            'digitised from PK2019 p.36 chart (references/power-torque-presskit2019-digitised.json)', verified=True,
            verification='calibrated against gridlines; peaks 76.9 kW @ 8438, 92.0 Nm @ 6506 match spec; max |P - T*omega| 0.4 kW', tol={'kW': 0.4, 'Nm': 0.5, 'rpm': 25})
# ---------------- transmission (OEM + derived)
oem('drive.primary_ratio', 'transmission', 'Primary ratio', 1.821, None)
gear = {}
for g in range(1, 7):
    oem(f'drive.gear_{g}', 'transmission', f'Gear {g} ratio', None, None); gear[g] = rows[f'Gear {g} ratio']['value']
oem('drive.final_sprockets', 'final drive', 'Final drive sprockets', '17/44', 'teeth')
add('drive.chain_links', 'final drive', 122, 'links', 'oem-manual', 'fiche 33_2083 ref 01 Chain "122" / M Endurance chain "122GL"', verified=True, verification='parts.json')
add('drive.chain_pitch', 'final drive', 15.875, 'mm', 'estimated', '525 chain assumed (5/8 in pitch) - pitch not stated in public BMW documents; RM wear limit 144 mm is quoted for "10 rivets"', tol=0, verification='unverified assumption')
circ = math.pi * 629.8 / 1000 * 0.97
for g in range(1, 7):
    tot = 1.821 * gear[g] * (44 / 17)
    add(f'drive.overall_{g}', 'transmission', round(tot, 3), ':1', 'derived', f'1.821 x {gear[g]} x 44/17', verified=True, verification='arithmetic')
    add(f'drive.kmh_per_1000rpm_{g}', 'transmission', round(1000 / tot * circ * 60 / 1000, 2), 'km/h', 'derived',
        'rolling circumference = pi x 629.8 mm x 0.97 (dynamic radius factor assumed)', tol=0.03, verification='arithmetic; 3 % tyre uncertainty')
# ---------------- side-view coordinates (photo, 2025 model)
sv = json.load(open(os.path.join(ROOT, 'references', 'sideview-2025-P90579160-points.json')))
for p in sv['points']:
    add(f'sideview2025.{p["name"]}', 'side view (rear axle x=0, ground y=0, +x forward)', [p['x_m'], p['y_m']], 'm', 'estimated',
        f'P90579160 right side, {p.get("note", "")}', tol=p['tol_m'], verification=f'scale {sv["scale_mm_per_px"]} mm/px from tyre ODs; seat point 816 vs spec 820 mm')
# ---------------- exhaust (fiche/photo)
ex = json.load(open(os.path.join(ROOT, 'references', 'sound', 'EXHAUSTS.json')))['f900xr']['stock']
for k, v in ex['geometry'].items():
    if isinstance(v, (int, float)) and k != 'silencers':
        n = ex['geometry_notes'].get(k, {})
        add(f'exhaust.{k}', 'exhaust (stock)', v, 'mm' if k.endswith('_mm') else ('l' if k.endswith('_l') else None),
            {'est': 'estimated', 'photo': 'estimated', 'derived': 'derived', 'fiche+est': 'estimated'}.get(n.get('basis'), 'estimated'), n.get('source', ''), tol=n.get('pm'))
add('exhaust.silencer_mass', 'exhaust (stock)', 6.8, 'kg', 'aftermarket-spec', 'SC-Project and Mivv product pages state OEM rear silencer 6.8 kg (2025 model)', tol=0.4,
    url='https://mivv.com/en/exhaust/b-037-lc4t-bmw-f-900-xr-2025/')
add('exhaust.manifold_clamp', 'exhaust (stock)', 53, 'mm', 'oem-manual', 'fiche 18_1765 ref 11 Clamp D=53MM', verified=True, verification='parts.json')
add('intake.airbox_clamp', 'intake', 61, 'mm', 'oem-manual', 'fiche 13_1962 / 11_6779 Muffler clamp D=61MM, B=9MM (intake manifold to airbox)', verified=True, verification='parts.json')

tot = collections.Counter(e['source']['type'] for e in E)
out = {'bike': 'BMW F 900 XR (K84) MY2020-2027', 'notes': [
    'Coordinates: metres, +X forward, +Y up, +Z rider right; rear axle x=0, ground y=0 (DATA-MODEL.md).',
    'OEM rows are copied from service-data.json, whose quotes were machine-verified in the extracted PDF text.',
    'Chassis geometry: BMW numbers conflict (60.5 vs 64 deg head angle, 1521 vs 1535 wheelbase); use 2020-24: 1521/105.2, 2025+: 1535/105, head angle ~62-64 deg from photo and geometry check.',
    'sideview2025.* are photo estimates of the 2025 model (P90579160). For 2020-24 use the same hard points except fork/wheels (geometry very similar).'],
    'entries': E,
    'totals': {'entries': len(E), 'byType': dict(tot), 'verified': sum(1 for e in E if e['verified']), 'withTol': sum(1 for e in E if 'tol' in e)}}
json.dump(out, open(os.path.join(ROOT, 'dimensions.json'), 'w'), indent=1, ensure_ascii=False)
print(json.dumps(out['totals']))
miss = [e['key'] for e in E if e['source']['type'] == 'estimated' and 'tol' not in e]
print('estimated without tol:', miss)
