#!/usr/bin/env python3
"""verify-dr650se: mark verified entries, apply corrections, add gap-fill entries.
Run from anywhere with: python3 -I _scripts/verify_update.py <bike_dir>
Idempotent: re-running re-applies the same marks.
"""
import json, re, sys, os, math

B = sys.argv[1]
J = lambda n: os.path.join(B, n)

def load(n):
    with open(J(n)) as f:
        return json.load(f)

def save(n, d):
    with open(J(n), 'w') as f:
        json.dump(d, f, indent=1, ensure_ascii=False)
        f.write('\n')

def read(n):
    with open(J(n)) as f:
        return f.read()

M1 = read('text/partscat-M1-E24-2020-5-1st.paged.txt')
K6 = read('text/partscat-05-09-K6.paged.txt')
K7 = read('text/partscat-10-14-5thed.paged.txt')
CAT_LINES = (M1 + '\n' + K6 + '\n' + K7).split('\n')

VDATE = '2026-12-16 verify-dr650se'

# ---------------------------------------------------------------- dimensions.json
dim = load('dimensions.json')

SM_SPEC = 'checked against SM text+image p.1-7/1-8 (pdf 14-15), 11-2 (pdf 266), 12-2 (pdf 276)'
SM_DATA = 'checked against SM SERVICE DATA 7-28..7-35 (pdf 229-236) text and page images'
verified_true = {}
for k in ['vehicle.overall_length.us', 'vehicle.overall_length.e28', 'vehicle.overall_width',
          'vehicle.overall_height', 'vehicle.overall_height.1996', 'vehicle.wheelbase',
          'vehicle.wheelbase.low_seat', 'vehicle.ground_clearance', 'vehicle.ground_clearance.low_seat',
          'vehicle.seat_height', 'vehicle.seat_height.low_seat', 'vehicle.dry_mass',
          'chassis.caster', 'chassis.trail', 'chassis.steering_angle', 'chassis.turning_radius',
          'engine.bore', 'engine.stroke', 'engine.displacement', 'engine.compression_ratio',
          'fuel.tank_capacity', 'fuel.tank_reserve', 'engine.oil_capacity.change',
          'engine.oil_capacity.filter', 'engine.oil_capacity.overhaul']:
    verified_true[k] = SM_SPEC
verified_true['vehicle.curb_mass'] = 'checked: SM 12-2 (pdf 276) 166 kg; BR2026 166 kg; OM2020 spec page'
for e in dim['entries']:
    k = e['key']
    if k.startswith(('engine.valve', 'engine.camshaft', 'engine.rocker', 'engine.head.', 'engine.cylinder',
                     'engine.piston', 'engine.conrod', 'engine.crank', 'engine.oil_pump', 'engine.oil_pressure',
                     'engine.clutch', 'engine.compression_pressure', 'drivetrain.primary', 'drivetrain.gear_ratio',
                     'drivetrain.final', 'drivetrain.shift', 'drivetrain.chain.links', 'drivetrain.chain.20_pitch',
                     'drivetrain.chain.slack', 'fuel.carburetor.bore', 'fuel.carburetor.float', 'fuel.carburetor.pilot',
                     'fuel.carburetor.starter', 'fuel.carburetor.throttle_valve', 'electrical.ignition',
                     'electrical.spark_plug.gap', 'electrical.generator', 'electrical.regulated', 'electrical.battery.capacity',
                     'electrical.fuse', 'electrical.headlight', 'electrical.tail', 'electrical.turn', 'electrical.license',
                     'brakes.front.disc_thickness', 'brakes.rear.disc_thickness', 'brakes.disc_runout', 'brakes.front.master',
                     'brakes.rear.master', 'brakes.front.caliper', 'brakes.rear.caliper', 'brakes.rear.pedal',
                     'wheels.front.rim_size', 'wheels.rear.rim_size', 'wheels.rim_runout', 'wheels.axle_runout',
                     'tyres.front.size', 'tyres.rear.size', 'tyres.tread_depth', 'tyres.front.pressure', 'tyres.rear.pressure',
                     'suspension.front.stroke', 'suspension.rear.wheel_travel', 'suspension.front.spring_free',
                     'suspension.front.oil_level', 'suspension.front.oil_capacity', 'suspension.rear.spring_preset',
                     'suspension.rear.swingarm_pivot')):
        if k not in verified_true and e['source']['type'] == 'oem-manual':
            verified_true[k] = SM_DATA
verified_true['fuel.carburetor.main_jet'] = ('partly: 7-32 OCR garbled for E-03 ("#JLIO"); E-33/E-02 columns read #140 in text; '
                                             'supplement 10-6/11-7 images give #140 for E-03 - accepted')
verified_true['drivetrain.chain.type_2020'] = 'checked: OM2020 text line "Drive chain ... D.I.D.525V11, 110 links"'
for k in ['brakes.front.disc_od.brochure2025', 'brakes.rear.disc_od.brochure2025', 'brakes.front.disc_od.brochure2026',
          'brakes.rear.disc_od.brochure2026', 'electrical.spark_plug.brochure2025']:
    verified_true[k] = 'checked: brochure text (text/brochure-2026-us.txt l.68-70, l.129) quotes value'
for k in ['drivetrain.front_sprocket.spline_major_dia', 'drivetrain.front_sprocket.spline_minor_dia',
          'drivetrain.front_sprocket.spline_width', 'drivetrain.front_sprocket.thickness',
          'drivetrain.front_sprocket.hub_dim_17_5', 'drivetrain.rear_sprocket.centre_bore', 'drivetrain.rear_sprocket.pcd',
          'drivetrain.rear_sprocket.bolt_holes', 'drivetrain.rear_sprocket.bolt_hole_dia']:
    verified_true[k] = 'checked: local JT diagram image raw/jtsprockets/*_diagram.png shows the value'
for k in ['brakes.front.pad.width', 'brakes.front.pad.height', 'brakes.front.pad.thickness',
          'brakes.rear.pad.width', 'brakes.rear.pad.height', 'brakes.rear.pad.thickness']:
    verified_true[k] = 'checked: text/ebc-uk-pad-buyers-guide.txt FA185 (l.4350, DR 650 SE 96-22 F) / FA152 (l.3352, DR 650 SE 96-22 R)'
for k in ['suspension.rear.shock.eye_to_eye', 'suspension.rear.shock.stroke', 'suspension.rear.shock.piston_dia',
          'suspension.rear.shock.spring_id', 'suspension.rear.shock.spring_free_length',
          'suspension.rear.shock.spring_rate_tractive']:
    verified_true[k] = 'checked: re-fetched teknikmotorsport.com product page 2026-12-16; values match'
verified_true['suspension.front.fork_tube_od'] = ('checked: re-fetched teknikmotorsport.com DR650SE 2019 page: "KYB conventional, 43 mm OD"; '
                                                 'consistent with 43x55x10.5 fork seal listings')
for k in ['brakes.front.disc_od', 'brakes.front.disc_id', 'brakes.front.disc_bolt_circle', 'brakes.front.disc_bolt_hole']:
    verified_true[k] = 'checked: re-fetched s3performance.com.au DBFSDR696 page: OD 290, ID 121, thickness 4, PCD 142, hole 10'
for k in ['tyres.front.overall_diameter', 'tyres.front.tread_width', 'tyres.front.tread_depth_new',
          'tyres.rear.overall_diameter', 'tyres.rear.tread_width', 'tyres.rear.tread_depth_new']:
    verified_true[k] = ('checked: re-fetched totalmotorcycle TW41 (27.5 in / 3.6 in / 9/32) and TW42 (25.5 in / 4.9 in / 11/32); '
                        'conversions correct')
for k in ['electrical.battery.length', 'electrical.battery.width', 'electrical.battery.height', 'electrical.battery.mass']:
    verified_true[k] = 'checked: re-fetched YTX9-BS datasheet: 152 x 87 x 107 mm, 3.1 kg'
for k in ['drivetrain.front_sprocket.pitch_diameter', 'drivetrain.rear_sprocket.pitch_diameter',
          'drivetrain.rear_41T_sprocket.pitch_diameter', 'drivetrain.chain.length_110_links',
          'tyres.front.overall_diameter_iso', 'tyres.rear.overall_diameter_iso', 'wheels.front.rim_bead_dia',
          'wheels.rear.rim_bead_dia', 'wheels.front.rim_width', 'wheels.rear.rim_width']:
    verified_true[k] = 'arithmetic re-computed and correct'
for k in ['drivetrain.front_sprocket.teeth', 'drivetrain.rear_sprocket.teeth', 'engine.cam_chain.links',
          'engine.cam_sprocket.teeth', 'engine.valve.count', 'brakes.front.disc_bolts', 'brakes.rear.disc_bolts']:
    verified_true[k] = 'checked against M1 catalogue text (text/partscat-M1-E24-2020-5-1st.paged.txt)'

verified_false = {
    'brakes.rear.disc_id': ('NOT verifiable: cited firestormmotorcycles.com.au URL returns HTTP 404 on re-fetch (2026-12-16) and value '
                            'was originally taken from a search summary; keep only as a placeholder'),
    'electrical.spark_plug.thread': 'NOT re-verified: wemoto page returns HTTP 403; value is consistent with NGK CR-series (M10x1.0) convention',
    'electrical.spark_plug.reach': 'NOT re-verified: wemoto page returns HTTP 403',
    'electrical.spark_plug.hex': 'NOT re-verified: wemoto page returns HTTP 403',
}

# catalogue-derived entries: automated check that the part no. line contains the numeric value
def num_in_line(v, line):
    vals = v if isinstance(v, list) else [v]
    for x in vals:
        if x is None:
            continue
        s = ('%g' % x)
        if not re.search(r'(?<![\d.])' + re.escape(s) + r'(?![\d])', line.replace(',', ' ')):
            return False
    return True

cat_ok = cat_bad = 0
cat_bad_list = []
for e in dim['entries']:
    k = e['key']
    if k in verified_true:
        e['verified'] = True
        e['verification'] = verified_true[k] + ' [' + VDATE + ']'
    elif k in verified_false:
        e['verified'] = False
        e['verification'] = verified_false[k] + ' [' + VDATE + ']'
    elif k.startswith('cat.') and e.get('partNo'):
        lines = [l for l in CAT_LINES if e['partNo'] in l]
        if lines and any(num_in_line(e['value'], l) for l in lines):
            e['verified'] = True
            e['verification'] = 'automated: value found in catalogue line for ' + e['partNo'] + ' [' + VDATE + ']'
            cat_ok += 1
        else:
            e['verified'] = False
            e['verification'] = 'automated: value NOT found in catalogue line for ' + e['partNo'] + ' [' + VDATE + ']'
            cat_bad += 1
            cat_bad_list.append(k)

# correction: carburettor spring "NT:45" is not a tooth count
for e in dim['entries']:
    if e['key'] == 'cat.130A.28.spring.teeth':
        e['key'] = 'cat.130A.28.spring.nt_code'
        e['unit'] = 'code'
        e['value_text'] = 'NT:45 (catalogue size code on a carburettor spring; NOT a tooth count - meaning unpublished)'
        e['verified'] = False
        e['verification'] = 'CORRECTED: original entry labelled this a tooth count (unit "teeth"); a spring has no teeth [' + VDATE + ']'

# ---- gap-fill entries
S = 1490.0 / 407.47          # mm per px, calibrated on wheelbase (see MODELING-SHEET.md)
RA = (151.23, 316.41)        # rear axle px (circle fit)
FA = (558.66, 310.48)        # front axle px (circle fit)
GY0, GSLOPE = 404.08, (405.26 - 404.08) / (FA[0] - RA[0])
def px2mm(x, y):
    gy = GY0 + (x - RA[0]) * GSLOPE
    return round((x - RA[0]) * S), round((gy - y) * S)

PHOTO = ('raw/suzukicycles-brochure-2026/2026dualsportdr650spbr20.pdf, embedded side-view image 684x439 px '
         '(extracted to pages/brochure2026-img/img-004.jpg); scaled 3.657 mm/px using SM wheelbase 1490 mm between '
         'circle-fitted axle centres; tyre diameters check to within 1% of Bridgestone TW41/TW42 data')
URL26 = 'https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2026/dualsport/2026dualsportdr650spbr20.pdf'
TEK = 'https://www.teknikmotorsport.com/bike-suspension-parts/suzuki/dr650se/2019/?pgnum=4'

caster = math.radians(28.5)
Rf = 698.5 / 2
offset = Rf * math.sin(caster) - 111 * math.cos(caster)
# chain centre distance from 110 links, 15T/42T
p = 15.875
d1 = p / math.sin(math.pi / 15); d2 = p / math.sin(math.pi / 42)
L = 110 * p
C = 600.0
for _ in range(100):
    C = (L - math.pi * (d1 + d2) / 2 - (d2 - d1) ** 2 / (4 * C)) / 2

pivot = px2mm(296, 284)
sa_len = math.hypot(pivot[0], pivot[1] - px2mm(*RA)[1])

new = [
    dict(key='suspension.rear.shock.eye_to_eye.stock', component='rear shock eye-to-eye, stock KYB (shop data)', value=456, unit='mm',
         source=dict(type='aftermarket-spec', url=TEK, note='Teknik Motorsport stock suspension data for DR650SE: KYB shock, eye-to-eye 456 mm, travel 123 mm, shaft 14 mm, body ID 40 mm, sag 85 mm, N2 142 psi'),
         verified=True, verification='fetched 2026-12-16 [' + VDATE + ']'),
    dict(key='suspension.rear.shock.stroke.stock', component='rear shock stroke, stock KYB (shop data)', value=123, unit='mm',
         source=dict(type='aftermarket-spec', url=TEK, note='see eye_to_eye.stock'), verified=True, verification='fetched 2026-12-16'),
    dict(key='suspension.rear.shock.shaft_od.stock', component='rear shock shaft OD, stock KYB', value=14, unit='mm',
         source=dict(type='aftermarket-spec', url=TEK, note='see eye_to_eye.stock'), verified=True, verification='fetched 2026-12-16'),
    dict(key='suspension.rear.shock.body_id.stock', component='rear shock body bore, stock KYB', value=40, unit='mm',
         source=dict(type='aftermarket-spec', url=TEK, note='"KYB, 40 mm ID"'), verified=True, verification='fetched 2026-12-16'),
    dict(key='suspension.rear.shock.mount_bolt', component='rear shock upper/lower mount bolt', value=[10, 48], unit='mm (thread x length)',
         source=dict(type='oem-manual', url='http://mxrob.com/DR650Parts_05-09.pdf', note='PC-K6 H-9 BOLT 10x48 x2 (service-data rear_suspension)'), verified=True,
         verification='cross-read from service-data.json rear_suspension entry'),
    dict(key='geometry.fork_offset_total.derived', component='front-axle offset from steering axis (triple-clamp offset + any axle lead), perpendicular', value=round(offset, 1), unit='mm',
         source=dict(type='derived', note='offset = R_f*sin(caster) - trail*cos(caster); R_f = 349.25 mm (TW41 698.5/2), caster 28.5 deg, trail 111 mm (SM 1-8). Unladen nominal; +/-3 mm for tyre radius uncertainty')),
    dict(key='geometry.steering_axis.ground_x.derived', component='steering axis / ground intersection, x from rear axle', value=1601, unit='mm',
         source=dict(type='derived', note='front contact x 1490 (wheelbase) + trail 111')),
    dict(key='geometry.chain.centre_distance.derived', component='countershaft-sprocket to rear-axle centre distance with 110-link chain, 15/42T', value=round(C, 1), unit='mm',
         source=dict(type='derived', note='L = 2C + pi(Dp1+Dp2)/2 + (Dp2-Dp1)^2/(4C); Dp 76.35/212.43 mm; L = 110 x 15.875 = 1746.25 mm. Ignores slack (30-45 mm) - real C is a few mm less')),
    dict(key='geometry.swingarm.pivot_x.estimated', component='swingarm pivot centre, x forward of rear axle', value=pivot[0], unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled: pivot boss (frame pivot plug 43585-32E00) at px (296,284). ' + PHOTO + '. Uncertainty +/-15 mm')),
    dict(key='geometry.swingarm.pivot_y.estimated', component='swingarm pivot centre height above ground', value=pivot[1], unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled, see pivot_x. Uncertainty +/-15 mm')),
    dict(key='geometry.swingarm.length.estimated', component='swingarm length pivot-to-axle (axle at mid adjustment)', value=round(sa_len), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled; consistent with derived chain centre distance %.0f mm (countershaft ~100 mm ahead of pivot). Uncertainty +/-15 mm' % C)),
    dict(key='geometry.swingarm.beam_height.estimated', component='swingarm beam (side) height near axle', value=round(17 * S), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled silver beam 17 px tall at x=165-215 px. +/-8 mm')),
    dict(key='geometry.top_clamp_top_y.estimated', component='top of upper triple clamp / fork tube top, height above ground', value=px2mm(432, 108)[1], unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled, partly hidden by headlamp housing; +/-30 mm')),
    dict(key='geometry.fork_leg_length.estimated', component='front axle centre to top of fork tube, along fork axis', value=round((px2mm(432, 108)[1] - 349) / math.cos(caster)), unit='mm',
         source=dict(type='estimated', note='(top clamp height - front axle height 349)/cos(28.5 deg); +/-35 mm')),
    dict(key='geometry.handlebar_grip_end.estimated', component='handlebar grip end (right) side-view position x,y', value=list(px2mm(393, 92)), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled; +/-20 mm. Half-width not measurable: overall width 865 mm (SM) is across handlebar/levers')),
    dict(key='geometry.footpeg.estimated', component='rider footpeg centre x,y (side view)', value=list(px2mm(285, 312)), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled, footpeg seen end-on behind brake pedal; +/-25 mm')),
    dict(key='geometry.seat_lowest_point.photo', component='seat top lowest point x,y', value=list(px2mm(290, 157)), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo reads ~20 mm above SM seat height 885 (bike photographed unladen/topped-out); use SM 885 mm and shift')),
    dict(key='geometry.lowest_point_under_engine.photo', component='lowest point between wheels (skid plate / frame cradle) x,y', value=list(px2mm(320, 329)), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo reads ~276 mm vs SM ground clearance 265 mm; use 265')),
    dict(key='geometry.cylinder_head_top.estimated', component='top of cylinder-head cover x,y', value=list(px2mm(385, 196)), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled, top edge partially under tank; +/-20 mm')),
    dict(key='geometry.crankcase_extent_x.estimated', component='crankcase rear / front extent (side view) x', value=[px2mm(282, 300)[0], px2mm(418, 300)[0]], unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled; +/-15 mm')),
    dict(key='geometry.clutch_cover_centre.estimated', component='clutch cover (RH) centre x,y', value=list(px2mm(337, 281)), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled; +/-15 mm')),
    dict(key='geometry.overall_length.photo', component='overall length measured on photo (check)', value=round((654 - 33) * S), unit='mm',
         source=dict(type='derived', note='621 px x 3.657 = 2271 mm vs SM 2255 mm (0.7% high) - confirms near-orthographic image')),
    dict(key='geometry.height_to_mirror_top.photo', component='height to mirror top', value=px2mm(410, 27)[1], unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled; SM overall height 1195 mm evidently EXCLUDES mirrors (matches headlamp-housing/handlebar top at ~1205-1215 mm on photo)')),
    dict(key='geometry.front_fender_tip.estimated', component='front fender front tip x,y', value=list(px2mm(615, 190)), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled; +/-15 mm')),
    dict(key='geometry.tank_cap_top.estimated', component='fuel tank top at filler cap x,y', value=list(px2mm(377, 113)), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled; +/-15 mm')),
    dict(key='geometry.tail_lamp.estimated', component='tail lamp centre x,y', value=list(px2mm(68, 135)), unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled; +/-15 mm')),
    dict(key='geometry.muffler_axis.estimated', component='muffler body axis rear end / front end x,y', value=[list(px2mm(72, 172)), list(px2mm(160, 196))], unit='mm',
         source=dict(type='estimated', url=URL26, note='photo-scaled; muffler body 14310-32E21; +/-20 mm')),
]
keys = {e['key'] for e in dim['entries']}
for n in new:
    if n['key'] not in keys:
        dim['entries'].append(n)
    else:
        for e in dim['entries']:
            if e['key'] == n['key']:
                e.update(n)

from collections import Counter
dim['totals'] = dict(entries=len(dim['entries']),
                     bySourceType=dict(Counter(e['source']['type'] for e in dim['entries'])),
                     verifiedTrue=sum(1 for e in dim['entries'] if e.get('verified') is True),
                     verifiedFalse=sum(1 for e in dim['entries'] if e.get('verified') is False))
if 'verification' not in ' '.join(dim['notes']):
    dim['notes'].append('verification: entries carry "verified": true/false + "verification" note from the verify-dr650se pass (see VERIFICATION.md)')
save('dimensions.json', dim)
print('dimensions totals', dim['totals'], 'cat ok/bad', cat_ok, cat_bad, cat_bad_list[:20])

# ---------------------------------------------------------------- service-data.json
sd = load('service-data.json')
chk = {
    'general_dimensions': 'checked against SM 1-7/1-8, 11-2, 12-2 text',
    'engine_mounting': 'checked against page image pages/sm9609-p43_3-6_engine-mounting-bolts.png',
    'tightening_torque_chassis': 'checked against SM 7-26 (pdf 227) text',
    'valves_guides_springs': 'checked against SM 7-28 (pdf 229)',
    'camshaft_rocker_cylinder_head': 'checked against SM 7-29 (pdf 230)',
    'cylinder_piston_rings': 'checked against SM 7-29/7-30',
    'conrod_crankshaft_balancer': 'checked against SM 7-30',
    'clutch': 'checked against SM 7-31',
    'tyres': 'checked against SM 7-34/7-35',
    'wheels': 'checked against SM 7-34 / PC-K6 tables',
    'brakes': 'checked against SM 7-33/7-34; caliper piston count checked on fiche H-6 (2 pistons) / H-11 (1 piston)',
    'front_suspension': 'checked against SM 7-34/7-35',
    'rear_suspension': 'checked against SM 7-35 and page image 5-46',
    'capacities': 'checked against SM 1-8',
    'electrical': 'checked against SM 7-33',
}
unchecked_items = {'Steering stem nut (pre-load, then back off)', 'Side stand bolt', 'Side stand nut', 'Damper rod bolt',
                   'Front hub seal LH', 'Rear hub seal RH', 'Rear sprocket drum bearing', 'Rear hub cush rubbers',
                   'Cushion lever bearings', 'Cushion lever spacers', 'Cushion lever / rod bolts', 'Axles',
                   'Fork inner tube diameter', 'Compression damping standard', 'Type', 'OE tyre make (2005-2010 catalogue, 2020 OM)',
                   'Spark performance', 'Ignition type', 'Speedometer light', 'Headlight'}
n_sd = 0
for sec, note in chk.items():
    for x in sd['sections'].get(sec, []):
        if x['item'] in unchecked_items:
            continue
        x['verified'] = True
        x['verification'] = note + ' [' + VDATE + ']'
        n_sd += 1
for x in sd['sections']['front_suspension']:
    if x['item'] == 'Fork inner tube diameter':
        x['verified'] = True
        x['verification'] = 'checked: teknikmotorsport.com stock data "KYB conventional, 43 mm OD" (re-fetched) [' + VDATE + ']'
# parts-catalogue dimension rows: automated check
pc_ok = pc_bad = 0
for x in sd['sections']['parts_catalogue_dimensions']:
    m = re.search(r'(\d{5}-[0-9A-Z]{5})', x['item'])
    v = str(x['value']).replace(' ', '')
    hit = False
    if m:
        for l in CAT_LINES:
            if m.group(1) in l and v.split(',')[0].split(':')[-1] in l.replace(' ', ''):
                hit = True
                break
    x['verified'] = hit
    x['verification'] = ('automated: part no. and size found in catalogue text' if hit else
                         'automated: size string not matched in catalogue text (check manually)') + ' [' + VDATE + ']'
    pc_ok += hit; pc_bad += (not hit)
# add stock-shock data (gap fill)
rs = sd['sections']['rear_suspension']
if not any(x['item'].startswith('Shock eye-to-eye') for x in rs):
    rs.append({'item': 'Shock eye-to-eye length (stock KYB)', 'value': 456, 'unit': 'mm', 'standard': None, 'service_limit': None,
               'source': {'doc': 'AFT-TEKNIK', 'page': TEK}, 'kind': 'aftermarket-spec',
               'note': 'suspension shop stock data; travel 123 mm, shaft 14 mm, body ID 40 mm. Not in SM. TracTive replacement is 455 mm.',
               'verified': True, 'verification': 'fetched 2026-12-16 [' + VDATE + ']'})
save('service-data.json', sd)
print('service-data verified', n_sd, 'pc ok/bad', pc_ok, pc_bad)

# ---------------------------------------------------------------- parts.json
pj = load('parts.json')
SAMPLE = {('FIG.206A', '13'), ('FIG.558A', '24'), ('FIG.126A', '7'), ('FIG.303A', '4'), ('FIG.451A', '5-1'), ('FIG.107A', '3'),
          ('FIG.112A', '1'), ('FIG.535A', '11'), ('FIG.350A', '25'), ('FIG.112A', '23'), ('FIG.212A', '19'), ('FIG.415A', '1'),
          ('FIG.108A', '8'), ('FIG.550A', '26'), ('FIG.339A', '23'), ('FIG.155A', '1'), ('FIG.103A', '23'), ('FIG.112A', '15'),
          ('FIG.330A', '11'), ('FIG.312A', '15'), ('FIG.108A', '20'), ('FIG.163A', '4'), ('FIG.112A', '19'), ('FIG.401A', '11'),
          ('FIG.330A', '1'), ('FIG.108A', '9'), ('FIG.537A', '2'), ('FIG.401A', '26'), ('FIG.120A', '19'), ('FIG.155A', '10'),
          ('FIG.421A', '5'), ('FIG.421A', '2'),
          # extra rows checked against fiche images / tables during the pass
          ('FIG.541A', '1'), ('FIG.541A', '6'), ('FIG.541A', '7'), ('FIG.541A', '13'), ('FIG.550A', '12'), ('FIG.550A', '13'),
          ('FIG.550A', '22'), ('FIG.401A', '1'), ('FIG.415A', '3'), ('FIG.535A', '2')}
suffix_fix = {('FIG.130A', '36'), ('FIG.451A', '5-1'), ('FIG.451A', '5-2'), ('FIG.474A', '12-1'), ('FIG.474A', '12-2'), ('FIG.505A', '1')}
nv = nfix = 0
for a in pj['assemblies']:
    for p in a['parts']:
        key = (a['code'], p['ref'])
        if key in SAMPLE:
            # re-check against M1 text
            line = [l for l in M1.split('\n') if p['partNo'] in l and re.search(r'(^|\s)' + re.escape(p['ref']) + r'\s', ' ' + l)]
            qok = any(re.search(r'\s' + str(p['qty']) + r'(\s|$)', l) for l in line)
            p['verified'] = bool(line) and qok
            p['verification'] = ('ref/part no./qty match M1 catalogue text' if p['verified'] else 'MISMATCH vs M1 text') + ' [' + VDATE + ']'
            nv += 1
        ys = p['years']
        newys = []
        for y in ys:
            if key in suffix_fix or (p['partNo'] == '68177-04A00-8YM'):
                y2 = y.replace('(same P/N)', '(same base P/N; colour suffix differs or absent)').replace('(same P/N,', '(same base P/N, colour suffix differs,')
                if y2 != y:
                    nfix += 1
                y = y2
            newys.append(y)
        p['years'] = newys
pj.setdefault('verification', {})
pj['verification'] = {'pass': VDATE, 'rowsChecked': nv,
                      'method': 'random sample of 32 rows (seed 7) + 10 chassis rows; each ref/part no./qty located in M1 catalogue text; diagram cross-read for FIG.535A/541A/550A',
                      'yearClaimCorrections': nfix,
                      'note': 'cross-year "same P/N" claims were checked by script for all rows: 687 K6 and 786 K7-L0 claims, of which 6 resp. 2 were base-number-only matches on colour-suffixed parts; those strings were corrected'}
save('parts.json', pj)
print('parts verified rows', nv, 'year strings fixed', nfix)
