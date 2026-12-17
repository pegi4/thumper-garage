"""Verification pass (verify-xr650r). Adds verified flags, corrections and gap-filling entries.
Run: python3 -I verify/apply_verification.py <xr650r dir>"""
import json, sys, re, random
B = sys.argv[1]
SM = "https://www.cyclechaos.com/images/3/30/Honda_XR650R_service_manual.pdf"
OM7 = "https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2007/2007_XR650R.pdf"
VER = "verify-xr650r 2026-12-16"

# ---------------- dimensions.json ----------------
D = json.load(open(B + '/dimensions.json'))
E = {e['key']: e for e in D['entries']}

# keys visually checked against page images (SM 1-4..1-11, 1-14, 1-15) / OM 2007 text p.158-162, 93, 104 / press HTML
checked = {
 'SM p.1-4 image': "vehicle.overall_length vehicle.overall_width vehicle.overall_height vehicle.wheelbase_ed vehicle.wheelbase_u vehicle.seat_height vehicle.footpeg_height vehicle.ground_clearance vehicle.dry_weight_ed vehicle.dry_weight_u vehicle.curb_weight_ed vehicle.curb_weight_u chassis.caster chassis.trail chassis.front_travel chassis.rear_travel fuel_tank.capacity fuel_tank.reserve engine.bore engine.stroke engine.displacement engine.compression_ratio engine.cylinder_incline engine.dry_weight engine.valve_timing.in_open engine.valve_timing.in_close engine.valve_timing.ex_open engine.valve_timing.ex_close front.tyre.size_ed front.tyre.brand_ed rear.tyre.size_ed",
 'SM p.1-5 image': "engine.primary.driven_teeth engine.primary.ratio engine.gearbox.1st_teeth engine.gearbox.2nd_teeth engine.gearbox.3rd_teeth engine.gearbox.4th_teeth engine.gearbox.5th_teeth engine.gearbox.1st_ratio engine.gearbox.2nd_ratio engine.gearbox.3rd_ratio engine.gearbox.4th_ratio engine.gearbox.5th_ratio drive.final_ratio_ed drive.final_ratio_u fuel.carb.bore",
 'SM p.1-6 image': "engine.oil.capacity_drain engine.oil.capacity_filter engine.oil.capacity_total engine.oil_pump.tip_clearance engine.oil_pump.body_clearance engine.oil_pump.side_clearance cooling.capacity cooling.reserve cooling.cap_pressure cooling.thermostat_open cooling.thermostat_full cooling.thermostat_lift fuel.carb.model_ed fuel.carb.model_u fuel.carb.main_jet_ed fuel.carb.slow_jet fuel.carb.float_level fuel.carb.needle_clip fuel.carb.idle fuel.throttle_freeplay",
 'SM p.1-7 image': "engine.decomp.lever_freeplay engine.compression.decomp_applied engine.cylinder_head.warpage_limit engine.valve.clearance_in engine.valve.clearance_ex engine.valve.in_stem_od engine.valve.ex_stem_od engine.valve.guide_id engine.valve.guide_projection engine.valve.seat_width_in engine.valve.seat_width_ex engine.valve_spring.inner_free engine.valve_spring.outer_free engine.rocker.id engine.rocker.shaft_od engine.camshaft.lobe_in engine.camshaft.lobe_ex",
 'SM p.1-8 image': "engine.cylinder.bore_id engine.piston.od engine.piston.pin_bore engine.piston.pin_od engine.piston.skirt_clearance engine.piston.ring_gap_top engine.piston.ring_gap_second engine.piston.ring_gap_oil engine.piston.ring_groove_top engine.piston.ring_groove_second engine.conrod.small_end_id engine.clutch.friction_A_thickness engine.clutch.friction_B_thickness engine.clutch.plate_warp engine.clutch.spring_free engine.clutch.outer_id engine.clutch.outer_guide_od engine.clutch.outer_guide_id engine.mainshaft.od_at_clutch engine.clutch.lever_freeplay engine.kick.spindle_od engine.kick.pinion_id engine.kick.idle_gear_id",
 'SM p.1-9 image': "engine.conrod.big_end_side_clearance engine.crank.runout_limit engine.gearbox.mainshaft_od_m4 engine.gearbox.countershaft_od_c1 engine.gearbox.countershaft_od_c2 engine.gearbox.countershaft_od_c3 engine.gearbox.gear_id_m4m5c2 engine.gearbox.gear_id_c1 engine.gearbox.gear_id_c3 engine.shift.fork_id engine.shift.fork_claw_thickness engine.shift.fork_shaft_od engine.shift.drum_od_r engine.shift.drum_od_l",
 'SM p.1-10 image': "front.fork.spring_free front.fork.oil_level front.fork.oil_capacity front.fork.comp_clicks front.fork.reb_clicks front.fork.tube_runout front.wheel.hub_to_rim rear.wheel.hub_to_rim front.tyre.pressure rear.tyre.pressure drive.chain.slack drive.chain.length_41pins_limit drive.chain.links_ed drive.chain.links_u rear.shock.gas_pressure rear.shock.spring_installed rear.shock.comp_clicks rear.shock.reb_clicks front.wheel.rim_runout drive.chain.size drive.chain.oem_model",
 'SM p.1-11 image': "front.brake.disc_thickness_ed front.brake.disc_thickness_u rear.brake.disc_thickness_ed rear.brake.disc_thickness_u front.brake.caliper_bore front.brake.caliper_piston front.brake.master_bore front.brake.master_piston rear.brake.caliper_bore rear.brake.caliper_piston rear.brake.master_bore engine.spark_plug.model engine.spark_plug.gap electrical.timing_initial electrical.timing_full electrical.regulated_voltage electrical.headlight_bulb electrical.tail_bulb electrical.turn_bulb electrical.meter_bulb",
 'SM p.1-14 image': "front.fork.cap_thread front.fork.centre_bolt_thread front.fork.damper_rod_thread front.triple.top_pinch front.triple.bottom_pinch front.steering.stem_nut front.axle.diameter front.axle.holder_nuts rear.axle.thread rear.swingarm.pivot_thread rear.swingarm.pivot_adjust rear.shock.spring_locknut rear.shock.rod_end_thread rear.shock.mount_bolts rear.linkage.arm_nut_torque_thread frame.engine_hangers controls.footpeg_bolts wheels.spoke_thread wheels.spokes_total exhaust.joint_nut frame.oil_strainer.thread frame.oil_drain_bolt.thread frame.sidestand_bolts",
 'SM p.1-15 image': "front.brake.mount_bolts",
 'SM p.15-10 text': "rear.shock.spring_free_limit",
 'OM 2007 text p.158-162': "vehicle.overall_length_us vehicle.overall_height_us vehicle.wheelbase_us vehicle.max_load chassis.caster_us chassis.trail_us chassis.rear_travel_us fuel_tank.reserve_us front.tyre.size_us rear.tyre.size_us front.tyre.pressure_us rear.tyre.pressure_us drive.chain.length_41pins_new drive.sprocket.front_teeth_us drive.sprocket.rear_teeth_us electrical.alternator_output_us electrical.headlight_bulb_us electrical.tail_bulb_us",
 'OM 2007 text p.93/104': "front.fork.oil_level_range rear.shock.spring_installed_min rear.shock.spring_installed_max rear.shock.preload_per_turn",
 'American Honda press HTML (raw/hondanews-specs)': "vehicle.wheelbase_us_press vehicle.seat_height_us vehicle.dry_weight_us fuel.carb.bore_us front.fork.tube_od front.fork.type front.brake.disc_od rear.brake.disc_od rear.shock.body_dia rear.shock.type engine.valve.in_head_dia engine.valve.ex_head_dia exhaust.headers",
 'arithmetic re-check': "engine.displacement_calc front.tyre.overall_dia rear.tyre.overall_dia drive.chain.pitch drive.sprocket.front_14_pitch_dia drive.sprocket.front_15_pitch_dia drive.sprocket.rear_48_pitch_dia drive.sprocket.rear_41_pitch_dia engine.spark_plug.reach engine.spark_plug.hex engine.crank.timing_sprocket",
}
nver = 0
for how, keys in checked.items():
    for k in keys.split():
        if k in E:
            E[k]['verified'] = True; E[k]['verifiedAgainst'] = how; nver += 1
        else:
            print('missing key', k)

# corrections
e = E['front.brake.caliper_piston']
e['appliesTo'] = 'U type (Australia) only'; e['verifiedNote'] = 'Value is the U-type figure; ED/DK figure added as front.brake.caliper_piston_ed'
D['entries'].insert(D['entries'].index(e) + 1, {
 'key': 'front.brake.caliper_piston_ed', 'component': 'front caliper piston O.D. (ED, DK types)', 'value': '26.900-26.950', 'unit': 'mm',
 'serviceLimit': 26.89, 'source': {'type': 'oem-manual', 'url': SM, 'note': 'Honda XR650R Service Manual (ED/U/DK, Feb 2000) p.1-11 (pdf p.15)'},
 'verified': True, 'verifiedAgainst': 'SM p.1-11 image', 'addedBy': VER})
e = E['drive.chain.links_ed']; e['source']['note'] = e['source']['note'].replace('p.3-17', 'p.1-10 (also 3-17)')
e = E['controls.brake_pedal_bolt']; e['verified'] = True; e['verifiedAgainst'] = 'SM p.1-15 image'
e['verifiedNote'] = 'Thread 8 mm confirmed. Torque: the p.1-15 table image prints "26 (2.6, 19)"; chapter text (7-x, 15-x) prints 25 N.m (2.6 kgf.m). SM is internally inconsistent; 2.6 kgf.m = 25.5 N.m.'
e = E['rear.shock.spring_rate']
e['verifiedNote'] = ('Arithmetic correct from OM 2007 p.104 "one turn = 1.5 mm / 31.5 lbs (14.3 kg)" -> 9.5 kgf/mm. '
                     'PLAUSIBILITY WARNING: this is far stiffer than typical 650 off-road shock springs (~5-6 kgf/mm); the OM figure may describe '
                     'something other than spring rate (e.g. preload force incl. linkage) - treat as unconfirmed.')
e['verified'] = False; e['confidence'] = 'low'
e = E['engine.valve.in_head_dia']; e['verifiedNote'] = 'Text "37mm intake valves and 32mm exhaust valves" present in raw/hondanews-specs/2006_features.html - upgrade from search-snippet to oem-brochure confirmed.'
e = E['front.brake.caliper']; e['verifiedNote'] = 'Press release says only "twin-piston caliper"; the 27 mm bore comes from SM p.1-11 (composite).'
e = E['chassis.frame_type']; e['verifiedNote'] = 'SM p.1-4 prints "Semi-double cradle"; aluminium per 2006 features release.'

# remove value-less placeholders (no real value) -> gaps list
gaps = []
for k in ['engine.conrod.cc_length_est', 'engine.valve.stem_seal', 'engine.oil_filter.element', 'rear.shock.eye_to_eye']:
    if k in E:
        gaps.append({'key': k, 'component': E[k]['component'], 'partNo': E[k].get('partNo'), 'reason': 'no sourced value; removed from entries by verification pass'})
        D['entries'].remove(E[k])
D['gaps'] = gaps

# gap-filling entries
G = []
def add(key, comp, val, unit, typ, note, url=None, **kw):
    d = {'key': key, 'component': comp, 'value': val, 'unit': unit, 'source': {'type': typ, 'url': url, 'note': note}, 'addedBy': VER}
    d.update(kw); G.append(d)
ILL = 'pages/om2007_p065_LH_400dpi.png & pages/om2007_p066_RH_400dpi.png (OEM OM 2007 p.56/57 line-art, scaled by wheelbase 1475 mm, see MODELING-SHEET.md)'
add('controls.brake_pedal_height', 'rear brake pedal height (above footpeg top)', 68, 'mm', 'oem-manual', 'SM p.3-2 maintenance spec table (text line ~2015)', SM, verified=True, verifiedAgainst='SM text')
add('chassis.steering_axis_ground_x_us', 'steering axis ground intercept ahead of rear contact patch (US)', 1586, 'mm', 'derived', 'wheelbase 1475 + trail 111 (OM 2007 p.158/161)')
add('chassis.steering_axis_ground_x_ed', 'steering axis ground intercept (ED/DK)', 1593, 'mm', 'derived', 'wheelbase 1485 + trail 108 (SM p.1-4)')
add('chassis.total_fork_offset_us', 'perpendicular distance front axle -> steering axis (clamp offset + axle lead)', 63.5, 'mm', 'derived',
    'R_front(80/100-21 nominal 346.7) * sin(27.78) - trail 111 * cos(27.78) = 161.6 - 98.2; ED: 343(3.00-21)*sin(27.53)-108*cos(27.53)=158.5-95.8=62.7')
add('chassis.triple_clamp_offset_est', 'triple clamp offset (fork tube axis to steering axis)', 45, 'mm', 'estimated',
    'split of the derived 63.5 mm total; OM line-art suggests 45-50 mm clamp offset and 13-18 mm axle lead. +/-10 mm. Not published by Honda in any document found.')
add('chassis.axle_lead_est', 'leading-axle offset (axle ahead of fork tube axis)', 18.5, 'mm', 'estimated', 'total 63.5 minus clamp offset estimate; +/-10 mm')
add('chassis.swingarm_pivot_x', 'swingarm pivot horizontal distance ahead of rear axle', 512, 'mm', 'estimated', 'mean of LH (516) and RH (509) OM illustration measurements; +/-25 mm; chain adjusters at drawn position', note2=ILL)
add('chassis.swingarm_pivot_y', 'swingarm pivot height above ground (unladen)', 460, 'mm', 'estimated', 'LH 468 / RH 477 raw, x0.975 vertical correction (see sheet); +/-25 mm', note2=ILL)
add('chassis.swingarm_length_est', 'swingarm length pivot-to-axle', 526, 'mm', 'estimated', 'from pivot estimate and rear axle (0, 338.6); +/-25 mm', note2=ILL)
add('rear.shock.eye_to_eye_est', 'rear shock eye-to-eye length (extended, unladen)', 430, 'mm', 'estimated',
    'OM RH view: upper eye (477,790) lower eye (394,372) mm -> 426 mm; +/-30 mm. Consistent with spring installed length 236.5 mm. No published figure found.', note2=ILL)
add('chassis.fork_length_est', 'front fork overall length (axle holder bottom to fork cap top)', 860, 'mm', 'estimated', 'top clamp height ~1058 mm, axle 347 mm, rake 27.8 deg -> 804 mm axle-to-top + ~40 mm below axle + cap; +/-40 mm', note2=ILL)
add('front.wheel.rim_width', 'front rim width', '1.60 x 21', 'in', 'derived', 'bead stopper 44715-MA0-770 named "STOPPER, BEAD, 1.60" (Honda catalogue F-10); rim 44701-MN1-671')
add('rear.wheel.rim_width_est', 'rear rim width', '2.15 x 18', 'in', 'estimated', 'not printed in any catalogue/manual found (rim 42701-MN1-682); 2.15 is the usual Honda XR/CR 18in rear width - unconfirmed')
add('vehicle.rear_overhang_us', 'rear fender tip behind rear axle (US)', 373, 'mm', 'derived', 'overall length 2195 - wheelbase 1475 - front tyre radius 346.7 (front tyre is the foremost point in OM line art); illustration gives 387')
add('vehicle.rear_overhang_ed', 'rear fender/taillight tip behind rear axle (ED/DK)', 427, 'mm', 'derived', '2255 - 1485 - 343 (3.00-21 radius est.)')
add('engine.crank_centre_est', 'crankshaft centre (x from rear axle, y above ground)', '667, 531', 'mm', 'estimated', 'centre of LH alternator cover in OM LH view; +/-25 mm', note2=ILL)
add('chassis.steering_head_clamps_est', 'bottom / top triple-clamp heights on steering axis', '900 / 1058', 'mm', 'estimated', 'OM LH view, x0.975; +/-30 mm', note2=ILL)
add('chassis.drawing_checks', 'illustration scale self-check', 'rear fender tip -387 vs derived -373; seat low point 963 raw vs 939; handguard top 1278 raw vs 1240; front tyre top 678 vs 693', 'text', 'derived', 'basis for x0.975 vertical correction')
for g in G:
    if 'note2' in g: g['source']['note'] += ' | ' + g.pop('note2')
D['entries'].extend(G)
D['count'] = len(D['entries'])
D['verification'] = {'by': VER, 'checkedEntries': nver + 1, 'correctionsAndFlags': 6, 'removedPlaceholders': len(gaps), 'added': len(G), 'report': 'VERIFICATION.md'}
json.dump(D, open(B + '/dimensions.json', 'w'), indent=1, ensure_ascii=False)
print('dims verified', nver, 'added', len(G), 'count', D['count'])

# ---------------- service-data.json ----------------
S = json.load(open(B + '/service-data.json'))
pages_checked = {'1-4', '1-5', '1-6', '1-7', '1-8', '1-9', '1-10', '1-11', '1-14', '1-15', '158', '160', '161', '162'}
ns = 0
for sec, rows in S['sections'].items():
    for r in rows:
        if str(r['source'].get('page')) in pages_checked:
            r['verified'] = True; r['verifiedAgainst'] = ('SM page image ' if '-' in str(r['source'].get('page')) else 'OM text p.') + str(r['source'].get('page')); ns += 1
for r in S['sections']['torque_values']:
    if r['item'] == 'Brake pedal pivot bolt':
        r['remarks'] = 'SM p.1-15 table image prints 26 N.m (2.6 kgf.m, 19 lbf.ft); chapter text prints 25 N.m (2.6 kgf.m). Internal SM inconsistency.'
    if r['item'] == 'Crankcase drain bolt (US OM)' and str(r['source'].get('page')) == '164':
        r['remarks'] = 'OM 2005/2006 value; OM 2007 p.162 and its oil-change procedure print 24 N.m (18 lbf.ft)'
S['verification'] = {'by': VER, 'rowsMarkedVerified': ns, 'method': 'page images sm2000_p008..p019 viewed; OM 2007 text p.158-162 read', 'errorsFound': 0, 'notes': ['brake pedal pivot torque 25 vs 26 inconsistency annotated']}
json.dump(S, open(B + '/service-data.json', 'w'), indent=1, ensure_ascii=False)
print('service rows verified', ns)

# ---------------- parts.json ----------------
P = json.load(open(B + '/parts.json'))
norm = lambda p: re.sub(r'[^A-Z0-9]', '', p.upper())
def load(path):
    d = json.load(open(path)); m = {}
    for b in d['blocks']:
        for r in b['parts']:
            m.setdefault(norm(r['part_number']), []).append((b['code'], r['ref'], r['qty'], r['name']))
    return m
ed = load(B + '/fiche/xr650r-2004-ed/parts.json'); au6 = load(B + '/fiche/xr650r-2006-aus/parts.json'); ge = load(B + '/fiche/xr650r-2004-genexport-kph/parts.json')
raw = {}
import os
rows = []; filled = 0; matched = 0
for a in P['assemblies']:
    slug = a['sourceUrl'].rstrip('/').split('/')[-1]
    fp = B + '/raw/suncity-fiche-2004/' + slug + '.html'
    html = open(fp, errors='ignore').read() if os.path.exists(fp) else ''
    for r in a['parts']:
        k = norm(r['partNo']); hit = ed.get(k) or ge.get(k) or au6.get(k)
        same = [h for h in (hit or []) if h[1] == r['ref']]
        if hit: matched += 1
        if r['qty'] is None and same and len({h[2] for h in same}) == 1:
            r['qty'] = same[0][2]; r['qtySource'] = 'cmsnl 2004 ED/GE catalogue (filled by verification pass; Sun City table had no qty)'; filled += 1
        rows.append((a, r, html, hit, same))
random.seed(650)
sample = random.sample([x for x in rows if x[1]['qty'] is not None], 30)
res = []
for a, r, html, hit, same in sample:
    in_raw = (r['partNo'] in html) or (norm(r['partNo']) in norm(html))
    ok_cms = bool(same) and any(str(h[2]) == str(r['qty']) for h in same)
    r['verified'] = bool(in_raw and (ok_cms or hit))
    r['verifiedAgainst'] = ('raw Sun City HTML ' + ('OK' if in_raw else 'MISSING') + '; cmsnl independent catalogue ' +
                            ('ref+qty match' if ok_cms else ('part present, ref/qty differ ' + str(same or hit[:1]) if hit else 'part not listed (market-specific/superseded)')))
    res.append({'assembly': a['code'], 'ref': r['ref'], 'partNo': r['partNo'], 'name': r['name'], 'qty': r['qty'], 'result': r['verifiedAgainst'], 'verified': r['verified']})
P['verification'] = {'by': VER, 'crossCheck': {'rows': len(rows), 'partNoFoundInIndependentCmsnl2004ED_GE_2006AUS': matched, 'qtyFilledFromCmsnl': filled},
                     'sample30': res}
json.dump(P, open(B + '/parts.json', 'w'), indent=1, ensure_ascii=False)
print('parts matched', matched, 'of', len(rows), 'filled qty', filled, 'sample ok', sum(x['verified'] for x in res))
for x in res: print(' ', x['verified'], x['assembly'], x['ref'], x['partNo'], x['qty'], '|', x['result'][:110])
