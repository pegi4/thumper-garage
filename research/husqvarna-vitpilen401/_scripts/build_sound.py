#!/usr/bin/env python3
"""Build sound-exhaust.json for the Husqvarna Vitpilen 401 (Gen 1 2018-2023, Gen 2 2024+).

Run: python3 -I _scripts/build_sound.py   (after build_service_data.py)
Inputs: service-data.json (OEM values with page refs), text/dyno-digitised.json (dyno_digitize.py),
        raw/exhaust-pages/lv-*.txt|html (LeoVince product pages, parsed as text).
Every parameter is {v, unit, src, tag, verified[, tol, note]}; tags per research/DATA-MODEL.md.
"""
import json, os, re
ROOT = '/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401'
J = lambda p: json.load(open(os.path.join(ROOT, p), encoding='utf-8'))
SD = J('service-data.json')
DY = J('text/dyno-digitised.json')

def sd(item, gen):
    """service-data row for item and generation (1|2) -> (value, src string, verified)"""
    for sec in SD['sections'].values():
        for r in sec:
            if r['item'] != item: continue
            docs = [s['doc'] for s in r['source']]
            g1 = any(d in ('OM18', 'OM19', 'OM20', 'OM21', 'OM22', 'OM23') for d in docs)
            g2 = any(d in ('OM24', 'OM24US', 'OM25', 'BA26') for d in docs)
            if (gen == 1 and g1) or (gen == 2 and g2):
                src = '; '.join(f"{s['doc']} {s['page']}" for s in r['source'][:4])
                return r['value'], 'OM tech data: ' + src, r['verified']
    raise KeyError((item, gen))

def P(v, unit, src, tag, verified, **kw):
    d = {'v': v, 'unit': unit, 'src': src, 'tag': tag, 'verified': verified}
    d.update(kw); return d

def om(item, gen, unit=None, f=lambda x: x, **kw):
    v, src, ver = sd(item, gen)
    return P(f(v), unit, src, 'oem-manual', ver, **kw)

def engine(gen):
    e = {}
    e['cylinders'] = P(1, None, 'OM tech data "1-cylinder 4-stroke engine, water-cooled" (all editions)', 'oem-manual', True)
    e['cycle'] = P('4-stroke', None, e['cylinders']['src'], 'oem-manual', True)
    e['bore'] = om('Bore', gen, 'mm')
    e['stroke'] = om('Stroke', gen, 'mm')
    e['displacement'] = om('Displacement', gen, 'cm3', note=('89 x 60 mm -> 373.3 cm3 calculated' if gen == 1 else
                       '89 x 64 mm -> 398.2 cm3 calculated; official web/media folder say 399 cc (MY25 web table: 398.6 cm3); OMs print 398 cm3'))
    if gen == 1:
        e['compressionRatio'] = P(12.6, None, 'OM18/OM19/OM20/OM22 tech data "12.6:1"', 'oem-manual', True,
                                  note='OM21 prints 12.4:1 and OM23 12.54:1 (editorial variation; same engine)')
    else:
        e['compressionRatio'] = om('Compression ratio', 2)
    e['firing'] = P('single cylinder: one power stroke every 720 deg crank (even interval); firing frequency f = rpm/120 Hz', None, 'derived from single-cylinder 4-stroke', 'derived', True)
    e['crankLayout'] = P('single crankpin, plain (slide) main and big-end bearings' + (' (2 slide bearings)' if gen == 1 else '') +
                         '; gear-driven balancer shaft (KTM LC4c family; balancer shaft shown in the fiche crankshaft/balancer assembly)', None,
                         'OM tech data "Crankshaft bearing" / "Conrod bearing"; fiche crankshaft-piston assembly', 'oem-manual', True)
    e['conrodLength'] = P(None, 'mm', 'not published in any OEM document read (OMs give no internal dimensions; workshop manual not public)', 'oem-manual', False)
    e['valvetrain'] = P('DOHC, 4 valves operated via cam (finger) levers, chain-driven camshafts', None, 'OM tech data "Control: DOHC, four valves controlled via cam lever, chain drive"', 'oem-manual', True)
    e['valveHeadDiameters'] = P({'in': 36, 'ex': 29}, 'mm', 'OM tech data "Valve diameter, intake 36 mm / exhaust 29 mm" (all Gen 1 and Gen 2 editions)', 'oem-manual', True)
    e['valveClearanceCold'] = P({'in': [0.10, 0.15], 'ex': [0.15, 0.20]}, 'mm', 'OM tech data, all editions', 'oem-manual', True)
    e['valveTiming'] = P(None, 'deg', 'not published (OMs give no cam timing; repair manual and parts catalogue for engine are not publicly available - see SOURCES.md paid/unavailable)', 'oem-manual', False)
    idle = om('Idle speed', gen, 'rpm')
    idle['v'] = idle['v']['v'] if isinstance(idle['v'], dict) else idle['v']
    idle['tol'] = 50
    if gen == 2: idle['note'] = 'BA26 (2026 edition) prints "1,550 rpm ... 1,650 rpm" (same window)'
    e['idleRpm'] = idle
    e['redlineRpm'] = P(None, 'rpm', 'no OEM document gives a redline or rev-limiter speed', 'oem-manual', False,
                        note='evidence: shift-light settable to max 10,000 rpm (OM RPM2 range 7,000-10,000); dyno runs end at ~%d rpm (Gen %d, %s); rated-power speed %d rpm (RDW noise-test speed x 2)' % (
                            DY['gen1_2018_motorcyclist' if gen == 1 else 'gen2_2024_cycleworld']['power']['rpmRange'][1], gen,
                            'Motorcyclist 2018' if gen == 1 else 'Cycle World 2024', 9000 if gen == 1 else 8500))
    e['limiterRpm_estimated'] = P(10200 if gen == 1 else 10400, 'rpm', 'end of digitised rear-wheel dyno pull (chart where the trace stops); see text/dyno-digitised.json', 'estimated', False, tol=300,
                                 note='use for the sim limiter until an owner measures it (tachometer at limiter, neutral, warm engine)')
    e['ratedPowerRpm'] = P(9000 if gen == 1 else 8500, 'rpm', 'RDW open data stationary-noise test speed %d rpm = 50 %% of rated-power speed (Reg. (EU) 168/2013 / UN R41); Gen 2 also: web/press "45 hp at 8,500 rpm"' % (4500 if gen == 1 else 4250), 'derived', True)
    e['runInLimitRpm'] = P(7500, 'rpm', 'OM18/OM23/OM24/OM25 running-in instructions "max. 7,500 rpm" first 1,000 km', 'oem-manual', True)
    e['throttleBody'] = (P('Bosch EFI, 46 mm throttle valve; ride-by-wire', None, 'official web spec MY2021/MY2023 "Bosch EFI (throttle valve 46 mm)"', 'oem-brochure', True,
                          note='46 mm verified (two model-year pages). Ride-by-wire for Gen 1 is from secondary press, not verified here')
                         if gen == 1 else
                         P("Dell'Orto, 46 mm, ride-by-wire", None, "official web spec MY2025 'DKK Dellorto (Throttle body 46mm)'; media folder 2024 p.8 \"Dell'Orto throttle body\"", 'oem-brochure', True))
    e['induction'] = (P('airbox behind the steering head / under the tank cover, paper/fleece filter 93006015000, intake snorkel 28506040000 (fiche air-filter-box 2018); airbox volume not published', None,
                        'dealer fiche MY2018 assembly air-filter-box (see parts.json)', 'oem-manual', True) if gen == 1 else
                      P('redesigned airbox; intake channel draws air from the FRONT of the bike (duct alongside the steering head); TMAP sensor on airbox; volume not published', None,
                        'media folder 2024 p.8 "new intake channel draws air from the front of the motorcycle"; dealer fiche MY2024 air-filter-box diagram', 'oem-brochure', True))
    e['ignition'] = om('Ignition', gen)
    e['sparkPlug'] = om('Spark plug', gen)
    pr = om('Primary transmission (teeth)', gen)
    e['primaryRatio'] = P(pr['v']['ratio'], None, pr['src'] + ' (' + pr['v']['teeth'] + ')', 'oem-manual', pr['verified'])
    gears = []
    for lab in ['1st', '2nd', '3rd', '4th', '5th', '6th']:
        g = om(f'Gear ratio {lab} gear (teeth)', gen)
        gears.append({'gear': lab, 'teeth': g['v']['teeth'], 'ratio': g['v']['ratio']})
    e['gearRatios'] = P(gears, None, 'OM tech data "Transmission ratio" (Gen 2 media folder p.8: "keeps the same ratios as in the previous generation")', 'oem-manual', True)
    fd = om('Secondary ratio (final drive, sprockets)', gen)
    e['finalDrive'] = P({'teeth': fd['v']['teeth'], 'ratio': fd['v']['ratio'], 'chain': '520 X-ring, 118 links (fiche)'}, None, fd['src'], 'oem-manual', True)
    if gen == 2:
        e['finalDrive']['verified'] = False
        e['finalDrive']['conflict'] = ('OM24/OM24US/OM25/BA26 and Svartpilen OM24 print 15:45, but the MY2024 Vitpilen AND Svartpilen dealer fiches list '
                                       '"rear sprocket 43T" 96310051043, "SPROCKET DRIVE" 96333029014 and "drivetrain kit 14Z/43Z" (ratio 3.071, +2.4 %). '
                                       'OM value used here; count the sprockets on the friend\'s bike if it is a Gen 2.')
    # overall + road speed
    tyre_d = 17 * 25.4 + 2 * 0.60 * 150  # 150/60 R17 nominal
    circ = 3.14159265 * tyre_d / 1000
    ov = [{'gear': g['gear'], 'overall': round(e['primaryRatio']['v'] * g['ratio'] * e['finalDrive']['v']['ratio'], 3),
           'kmh_per_1000rpm': round(1000 / (e['primaryRatio']['v'] * g['ratio'] * e['finalDrive']['v']['ratio']) * circ * 60 / 1000, 2)} for g in gears]
    e['overallRatios'] = P(ov, None, 'derived: primary x gear x final; road speed with nominal 150/60 R17 rolling circumference %.3f m (no tyre growth/squat)' % circ, 'derived', True)
    if gen == 1:
        e['power'] = P({'kW': 32, 'hp': 44, 'torque_Nm': 37, 'rpm_power': 9000, 'rpm_torque': 7000}, None,
                       'official web spec MY2021/2023 "Power in KW 32", "Torque 37 Nm"; news 2020 "373 cc, 44 hp, 37 Nm"; RDW 31 kW (Euro 4 approvals *00-*02) / 32 kW (Euro 5 *03); rpm values: rated rpm from RDW noise test; torque rpm 7,000 per secondary spec sheets (1000ps)', 'oem-brochure', True,
                       note='rpm_torque 7,000 is secondary (not in OEM text read) - treat as unverified')
    else:
        e['power'] = P({'kW': 33, 'hp': 45, 'torque_Nm': 39, 'rpm_power': 8500, 'rpm_torque': 7000}, None,
                       'media folder 2024 p.8 "39 Nm of torque, peak horsepower of 45 hp"; web MY2025 33 kW / 39 Nm; RDW 33 kW; rpm values 1000ps model page (secondary) + RDW noise-test rpm', 'oem-brochure', True,
                       note='rpm_torque 7,000 is secondary - unverified')
    dk = 'gen1_2018_motorcyclist' if gen == 1 else 'gen2_2024_cycleworld'
    d = DY[dk]
    valid_from = 2750 if gen == 1 else 5500
    pc = [[r, v, round(v * 0.7457, 2)] for r, v in d['power']['samples250rpm']]
    tc = [[r, v, round(v * 1.35582, 2)] for r, v in d['torque']['samples250rpm']]
    common = dict(chartHeader=d['source'], url=d['url'], image=d['image'],
                  peakDigitised={'power_hp_at': d['power']['peakDigitised'], 'torque_lbft_at': d['torque']['peakDigitised']},
                  validFromRpm=valid_from,
                  note=('rear-wheel figures (crank output higher by drivetrain loss ~10-12 %). Digitised by colour-mask tracing (_scripts/dyno_digitize.py), check: P = T x rpm / 5252 agrees within 2 %. ' +
                        ('' if gen == 1 else 'Below ~5,500 rpm the published power and torque traces disagree with each other (run-start artefact of the chart) - use the curve only from 5,500 rpm; idle-to-5,500 shape should be taken from Gen 1 scaled by the torque ratio. ')))
    e['powerCurve'] = P([['rpm', 'hp', 'kW']] + pc, 'rpm/hp/kW', d['source'] + ' - ' + d['url'], 'aftermarket-spec', False, tol='±0.5 hp digitising; ±3 % run-to-run', **common,
                        tagNote='independent magazine dyno (secondary source); DATA-MODEL tag closest is aftermarket-spec')
    e['torqueCurve'] = P([['rpm', 'lb-ft', 'Nm']] + tc, 'rpm/lb-ft/Nm', d['source'] + ' - ' + d['url'], 'aftermarket-spec', False, tol='±0.4 lb-ft digitising', **common)
    e['derived'] = {
        'firingHzIdle': round(e['idleRpm']['v'] / 120, 2),
        'firingHzRated': round(e['ratedPowerRpm']['v'] / 120, 2),
        'firingHzLimiterEst': round(e['limiterRpm_estimated']['v'] / 120, 2),
        'meanPistonSpeedAtRated_mps': round(2 * e['stroke']['v'] / 1000 * e['ratedPowerRpm']['v'] / 60, 2),
        'sweptVolumePerCycle_l': round(e['displacement']['v'] / 1000, 4),
        'bore_stroke_ratio': round(e['bore']['v'] / e['stroke']['v'], 3),
        'note': 'f_fire = rpm/120 (one event per 2 revs); exhaust pulse rate equals firing rate',
    }
    return e

engines = {'gen1_2018_2023': engine(1), 'gen2_2024_on': engine(2)}

LV = 'https://www.leovince.com/en-us/product/'
def lv(id_, model, sku_us, sku_eu, page, weight_lb, vs_oem_lb, db, material, price, fits='Vitpilen 401 / Svartpilen 401 2020-2023 (Gen 1, Euro 4/5)', status='current-listing', extra=None, type_='slip-on'):
    return {'id': id_, 'brand': 'LeoVince', 'model': f'{model} ({sku_us} US / {sku_eu} EU)', 'type': type_, 'fits': fits, 'status': status,
            'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
            'geometry_notes': 'dimensions not published by LeoVince; ' + (extra or 'compact short slip-on (LV-10 is the short "mini" canister type) mounting in place of the OEM short silencer on the premuffler outlet'),
            'materials': material, 'weightKg': round(weight_lb * 0.45359, 2) if weight_lb else None,
            'weightVsOemKg': round(vs_oem_lb * 0.45359, 2) if vs_oem_lb is not None else None,
            'dB': db, 'power': None, 'sound': None, 'urls': [LV + page],
            'price': price, 'photo': None, 'sim': None, 'confidence': 'high (manufacturer page, saved raw/exhaust-pages/lv-' + page.split('-husqvarna')[0] + '...html)'}

stock = {
 'gen1_2018_2023': {
  'layout': 'single exhaust port (front of cylinder head) -> header pipe 93805007000 (one piece, runs down in front of the engine and back under it) -> (CLAMP DIA 54 93805058000) -> catalytic converter cpl. 93605008000 (oxygen sensor 90141090000 in the header) -> (CLAMP DIA 60) -> under-engine premuffler box 93505050000 with bolted heat shield (underfloor pre-silencer, under the crankcase) -> (CLAMP DIA 60; diagram ref 9 is drawn twice, # On Img says 1) -> short stub link -> short aluminium absorption silencer 28505083000 on the RIGHT side beside the rear wheel, rising rearward ~29 deg from ahead of the rear axle to an outlet just behind and above it; heat protection 28505011000 (MY2018 dealer fiche, parts.json a_182850510_exhaust_system)',
  'layout2020_23': 'MY2020-2023 catalogue (Euro 5 era): header + catalyser become one PIPE ASSEMBLY A 94305007031 (no separate catalytic converter row), ASSEMBLY PREMUFFLER 28105050044, Silencer PAU 28605083033 (black), heat protection 28605011033 + 94305065033, oxygen sensor 94341090000, exhaust clamps 94305051000 / 94305051045 replace the DIA 54/60 clamps; same overall layout and silencer position (MY20/MY22 photos). This split is why aftermarket slip-ons are listed separately for 2018-19 and 2020-23.',
  'officialDescription': 'Stainless steel, underfloor pre-silencer combined with aluminium absorption silencer with regulated catalytic converter (official web spec MY2021 + MY2023 - verified 2 docs)',
  'silencerSide': {'v': 'right', 'src': 'press photos MY2018/2020/2022 right side (silencer visible), left side photos show no silencer', 'tag': 'oem-brochure', 'verified': True},
  'geometry': {
   'header_od_mm': {'v': None, 'note': 'not published; joints use clamp DIA 54 (header->cat) and DIA 60 (premuffler->silencer) from the fiche part names, so the pipe OD at the header/cat joint is <= ~51 mm and at the silencer joint <= ~57 mm', 'tag': 'oem-manual', 'verified': True},
   'clamp_header_cat_mm': {'v': 54, 'src': 'fiche part name "CLAMP DIA 54" 93805058000', 'tag': 'oem-manual', 'verified': True},
   'clamp_silencer_mm': {'v': 60, 'src': 'fiche part name "CLAMP DIA 60" 93805058100 (cat -> premuffler and premuffler -> silencer joints on the MY2018 diagram)', 'tag': 'oem-manual', 'verified': True},
   'header_len_mm': {'v': 900, 'tol': 150, 'src': 'estimated from the MY2022 right-side press photo path (exhaust port at ~x 1,020 mm, y 520 mm -> down the front of the crankcase -> back to ~x 560 mm under the engine)', 'tag': 'estimated', 'verified': False},
   'premuffler_box_mm': {'v': {'x': [420, 970], 'y': [170, 280], 'z_width_est': 220}, 'tol': 60, 'src': 'estimated, MY2022 right-side press photo (references/overlay_gen1_MY2022.png): bolted black heat-shielded box directly under the crankcase x ~580-970 mm, its rear outlet/link toward the silencer at x ~400-420 mm; matches the MY2018 diagram (premuffler 10 with heat shield, cat 12 in front of it); width (z) is a guess', 'tag': 'estimated', 'verified': False},
   'canister_len_mm': {'v': 340, 'tol': 30, 'src': 'estimated, MY2022 right-side press photo (324-359 mm along its axis)', 'tag': 'estimated', 'verified': False},
   'canister_od_mm': {'v': 88, 'tol': 10, 'src': 'estimated, MY2022 right-side press photo (82-93 mm across); section looks oval/round-triangular', 'tag': 'estimated', 'verified': False},
   'canister_front_xy_mm': {'v': [238, 325], 'tol': 35, 'src': 'estimated photo', 'tag': 'estimated', 'verified': False},
   'outlet_xy_mm': {'v': [-47, 481], 'tol': 35, 'src': 'estimated, MY2022 right-side press photo (outlet centre just behind and above rear axle)', 'tag': 'estimated', 'verified': False},
   'canister_tilt_deg': {'v': 29, 'tol': 5, 'src': 'estimated photo, rear end up', 'tag': 'estimated', 'verified': False},
   'outlet_mm': {'v': None, 'note': 'not published; LV-10 replaces it 1:1'},
  },
  'weights': {'silencer_kg': {'v': 2.05, 'src': 'derived: LeoVince LV-10 2.84 lb + 1.68 lb saving = 4.52 lb; GP One 3.62 + 0.90 = 4.52 lb (two products agree)', 'tag': 'derived', 'verified': True},
              'header_kg': {'v': 2.54, 'src': 'derived: LeoVince header 1812-0531 2.27 lb + 3.33 lb saving = 5.60 lb (one product; OEM header may include the cat section that the LV header deletes)', 'tag': 'derived', 'verified': False}},
  'homologation': 'Euro 4 (2018-2019, type approval e1*168/2013*00064*00..02), Euro 5 (2020/21+, *03); RDW stationary noise 82-85 dB(A) @ 4,500 rpm, drive-by 75 dB(A)',
  'soundCharacter': 'tight, muted single: cat + big under-engine premuffler volume ahead of a very short absorptive silencer; stock bike quiet at idle, rasp from intake at high rpm (press reports, secondary)',
 },
 'gen2_2024_on': {
  'layout': 'single exhaust port -> header PIPE ASSEMBLY A 96305107000 (with integrated catalyser, two oxygen sensors 96341190000 + 96341090000 = pre/post cat) -> one-piece under-engine silencer (premuffler assembly 96305050000, matt-black heat-coated cover, shields A61705032033 / A61705030000) with the outlet on the RIGHT, ahead of the rear wheel; no separate end can; exhaust flange gasket 96305004000; muffler clamp 96305051000 (MY2024 dealer fiche)',
  'officialDescription': '"Stainless steel silencer with regulated catalytic converter" (web spec MY2025); media folder 2024 p.8: double catalyser, one-piece under-engine silencer, high-strength steel, right-side outlet, 2 kg lighter than Gen 1',
  'silencerSide': {'v': 'right (outlet), body under engine/swingarm pivot', 'src': 'media folder 2024 p.8 + MY25 right-side press photo', 'tag': 'oem-brochure', 'verified': True},
  'geometry': {
   'header_od_mm': {'v': None, 'note': 'not published'},
   'header_len_mm': {'v': 750, 'tol': 150, 'src': 'estimated MY25 right photo: port -> front bend ~(977, 304) mm -> under engine into the silencer', 'tag': 'estimated', 'verified': False},
   'silencer_box_mm': {'v': {'x': [291, 605], 'y': [192, 285], 'z_width_est': 240}, 'tol': 40, 'src': 'estimated, MY25 right-side press photo, 2.327 mm/px scaled on OM wheelbase 1,368 mm (tyre radius on photo 289 vs nominal 306 mm - ~6 % low, so heights may read ~6 % low)', 'tag': 'estimated', 'verified': False},
   'outlet_xy_mm': {'v': [354, 234], 'tol': 35, 'src': 'estimated MY25 right photo', 'tag': 'estimated', 'verified': False},
   'header_front_bend_xy_mm': {'v': [977, 304], 'tol': 40, 'src': 'estimated MY25 right photo', 'tag': 'estimated', 'verified': False},
   'canister_len_mm': {'v': 314, 'tol': 40, 'src': 'estimated (box length along x)', 'tag': 'estimated', 'verified': False},
   'canister_od_mm': {'v': None, 'note': 'box, not a can: height ~93 mm (photo), width estimated'},
   'outlet_mm': {'v': None},
  },
  'weights': {'system_vs_gen1_kg': {'v': -2.0, 'src': 'media folder 2024 p.8 / web MY2025 "weight reduction of two kilograms"', 'tag': 'oem-brochure', 'verified': True}},
  'homologation': 'Euro 5+ (type approval e1*168/2013*00362*00); RDW stationary noise 93 dB(A) @ 4,250 rpm, drive-by 77 dB(A) - much louder stationary figure than Gen 1',
  'soundCharacter': 'louder, more open stationary note than Gen 1 (93 vs 82 dB(A) homologation), outlet low and right; owners describe it as deeper (secondary)',
 },
}

options = [
 lv('leovince-gp-one-2020', 'GP One', '1811-4086', '15126', '1811-4086-gp-one-husqvarna-vitpilen-401-2020-2023-3', 3.62, -0.90,
    {'withDbKiller': 85.5, 'withoutDbKiller': 88.5, 'rpm': 4500, 'unit': 'dB(A)'}, 'AISI 304 stainless steel', 'USD 468.95 list, USD 445.50 sale (leovince.com en-us, 2026-12-17)',
    extra='GP-style long conical megaphone; EU version 15126 is homologated per LeoVince EU pages (not re-checked)'),
 lv('leovince-lv10-2020', 'LV-10', '1811-4087', '15242', '1811-4087-lv-10-husqvarna-vitpilen-401-2020-2023', 2.84, -1.68,
    {'withoutDbKiller': 96.8, 'rpm': 4500, 'unit': 'dB(A)', 'dbKillerSoldSeparately': 'USD 52.95'}, 'AISI 304 stainless steel, rear stainless mesh', 'USD 317.95 list, USD 302.05 sale'),
 lv('leovince-lv10-ti-2020', 'LV-10 Titanium', '1811-4089', '15242T', '1811-4089-lv-10-titanium-husqvarna-vitpilen-401-2020-2023-2', 1.98, -2.54,
    {'withoutDbKiller': 93.0, 'rpm': 4500, 'unit': 'dB(A)'}, 'titanium grade 1', 'USD 456.90 (page JSON-LD "price")'),
 lv('leovince-lv10-carbon-2020', 'LV-10 Carbon Fiber', '1811-4135', '15242C', '1811-4135-lv-10-carbon-fiber-husqvarna-vitpilen-401-2020-2023', 2.43, -2.09,
    {'withoutDbKiller': 96.8, 'rpm': 4500, 'unit': 'dB(A)'}, 'double-layer pre-preg carbon, CNC bracket, sandblasted end cap, rear stainless mesh', 'USD 348.60 (page JSON-LD "price")'),
 lv('leovince-header-2020', 'Header pipes (cat-delete)', '1812-0531', '80022', '1812-0531-header-pipes-husqvarna-vitpilen-401-2020-2023-2', 2.27, -3.33,
    None, 'stainless steel', 'USD 330.55 (page JSON-LD "price")', type_='header', status='current-listing (race use: replaces the OEM header/catalyst)',
    extra='replaces OEM header + catalyser section; closed-course use per LeoVince disclaimer'),
 {'id': 'leovince-lv10-black-full-black-2020', 'brand': 'LeoVince', 'model': 'LV-10 Black Edition (1811-4088 / 15242B) and LV-10 Full Black (1811-4264 / 15242FB)', 'type': 'slip-on',
  'fits': 'Gen 1 2020-2023', 'status': 'listed', 'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': 'same canister as LV-10, black finish', 'materials': 'AISI 304, black coating', 'weightKg': None, 'dB': None, 'power': None, 'sound': None,
  'urls': [LV + '1811-4088-lv-10-black-edition-husqvarna-vitpilen-401-2020-2023', LV + '1811-4264-lv-10-full-black-husqvarna-vitpilen-401-2020-2023'], 'price': None, 'photo': None, 'sim': 'as LV-10', 'confidence': 'medium (URLs from search results, pages not saved)'},
 {'id': 'leovince-2018-19', 'brand': 'LeoVince', 'model': 'GP One 1811-3575 and LV-10 1811-3584 (also LV-10 Black Edition 15219B) for 2018-2019', 'type': 'slip-on', 'fits': 'Gen 1 2018-2019 (Euro 4)',
  'status': 'discontinued? (leovince.com product pages return a generic "not found" body, saved raw/exhaust-pages/lv-1811-3575*, lv-1811-3584*)',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': '2018-19 needs a different link than 2020+ (OEM silencer 28505083000 vs 2020+ 28605083000 per eBay listing - unverified)', 'materials': None, 'weightKg': None, 'dB': None, 'power': None, 'sound': None,
  'urls': [LV + '1811-3575-gp-one-husqvarna-vitpilen-401-2018-2019-2', LV + '1811-3584-lv-10-husqvarna-vitpilen-401-2018-2019', 'https://www.leovince.com/en-hu/product/15219b-lv-10-black-edition-husqvarna-vitpilen-401-2018-2019-2',
           'https://www.revzilla.com/motorcycle/leovince-gp-one-slip-on-exhaust-husqvarna-svartpilen-401-vitpilen-401-2018-2019'], 'price': None, 'photo': None, 'sim': None, 'confidence': 'medium'},
 {'id': 'akrapovic-slip-on-line-hqv', 'brand': 'Akrapovič (Husqvarna Technical Accessory)', 'model': 'Slip-on Line, Husqvarna part no. 28105999000 (+ silencer bracket)', 'type': 'slip-on',
  'fits': 'Vitpilen/Svartpilen 401 2020-2023 (dealer listings: some say 20-21, some 20-23); 2018-19 version 28505999000 seen only on eBay (unverified)', 'status': 'OEM accessory (dealer only)',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': 'hexagonal-section Akrapovič can (from photos), replaces the OEM short silencer on the premuffler; no ECU flash needed (official news)',
  'materials': 'stainless steel, black-finished sleeve, plain stainless end-cap and link pipe (official Husqvarna news page)', 'weightKg': None, 'dB': None, 'power': None,
  'sound': 'official: "adds a rich, deep tone to the exhaust note"',
  'urls': ['https://www.husqvarna-motorcycles.com/en-int/news/customise-vitpilen-and-svartpilen-models-with-the-akrapovic-slip-on-line.html (saved raw/hqv-web/news-akrapovic-silencers.html)',
           'https://www.greenlandmx.com/int/en/akrapovic_%22slip-on_line%22__husqvarna_svartpilen%2Fvitpilen_401_20-21_silencer/28105999000.html',
           'https://aomc.mx/Husqvarna-Factory-Akrapovic-Slip-On-Line-Muffler-VitpilenSvartpilen-125-401-20-23-28105999000.html',
           'https://www.insella.it/accessori/husqvarna-ecco-il-nuovo-akrapovic-slip-svartpilen-e-vitpilen-159258', 'https://www.ebay.com/p/19026814562'],
  'price': 'EUR 599 at launch (insella.it article; secondary)', 'photo': None, 'sim': None, 'confidence': 'high for existence/material (official), medium for part number years'},
 {'id': 'akrapovic-390duke-2024', 'brand': 'Akrapovič (KTM PowerParts)', 'model': 'Slip-on Line titanium for KTM 390 Duke 2024-2025, KTM part no. 96005979100', 'type': 'slip-on',
  'fits': 'KTM 390 Duke Gen 3 (same 399 cc engine as Vitpilen Gen 2) - fitment to the Vitpilen 401 Gen 2 NOT confirmed (different under-engine silencer shape)', 'status': 'related-model reference only',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': None, 'materials': 'titanium', 'weightKg': None, 'dB': None, 'power': None, 'sound': None, 'urls': ['https://ktmtwins.com/products/96005979100'], 'price': None, 'photo': None, 'sim': None, 'confidence': 'low (fitment)'},
 {'id': 'arrow-pro-race-2020', 'brand': 'Arrow', 'model': 'Pro-Race 72631PRI (nichrom) / 72631PRN (dark nichrom)', 'type': 'slip-on', 'fits': 'Vitpilen/Svartpilen 401 2020-2023',
  'status': 'current-listing; EU listings describe it as homologated / street-approved; Arrow recommends collector AR-71745MI for best performance',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': 'short stubby Pro-Race can with large outlet', 'materials': 'stainless steel (nichrom finish)', 'weightKg': None, 'dB': None, 'power': None, 'sound': None,
  'urls': ['https://2wheelshero.com/products/arrow-72631pri-husqvarna-svartpilen-vitpilen-401-2020-steel-slip-on-exhaust-pro-race', 'https://www.brixiamoto.com/en/arrow-motorcycle-exhaust-silencer-72631prn-1850166.html',
           'https://alphatechnik.com/arrow-dark-pro-race-stainless-steel-exhaust-for-husqvarna-svartpilen-401-vitpilen-401/ar-72631prn', 'https://www.accessoryinternational.com/product/arrow-72631pri-pro-race-slip-on-exhaust-nichrome.html'],
  'price': None, 'photo': None, 'sim': None, 'confidence': 'medium (search-result listings)'},
 {'id': 'arrow-indy-race-2020', 'brand': 'Arrow', 'model': 'Indy-Race 72631AK (aluminium) / 72631AKN (dark aluminium) / 72631PK (titanium, carbon end cap)', 'type': 'slip-on', 'fits': 'Vitpilen/Svartpilen 401 2020-2023', 'status': 'current-listing',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': None, 'materials': 'aluminium or titanium sleeve, carbon end cap', 'weightKg': None, 'dB': None, 'power': None, 'sound': None,
  'urls': ['https://accessoryinternational.com/product/arrow-72631ak-indy-race-slip-on-exhaust-aluminum.html', 'https://accessoryinternational.com/product/arrow-72631akn-indy-race-slip-on-exhaust-aluminum.html',
           'https://accessoryinternational.com/product/arrow-72631pk-indy-race-slip-on-exhaust-titanium.html', 'https://www.revzilla.com/motorcycle/arrow-indy-race-slip-on-exhaust-husqvarna-svartpilen-401-vitpilen-401-2020'],
  'price': None, 'photo': None, 'sim': None, 'confidence': 'medium'},
 {'id': 'arrow-gp2-2020', 'brand': 'Arrow', 'model': 'GP2 72631GP (titanium) / 72631GPI (dark stainless)', 'type': 'slip-on', 'fits': 'Vitpilen/Svartpilen 401 2020-2023',
  'status': 'current-listing (one listing: "homologated titanium GP2 with welded link pipe")',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': 'GP-style conical can, welded link pipe', 'materials': 'titanium or dark stainless', 'weightKg': None, 'dB': None, 'power': None, 'sound': None,
  'urls': ['https://accessoryinternational.com/product/arrow-72631gp-gp2-slip-on-exhaust-titanium.html', 'https://alphatechnik.com/arrow-dark-gp2-stainless-steel-exhaust-for-husqvarna-svartpilen-401-vitpilen-401/ar-72631gpi',
           'https://www.revzilla.com/motorcycle/arrow-gp2-slip-on-exhaust-husqvarna-svartpilen-401-vitpilen-401-2020'],
  'price': 'EUR 414.89 net / EUR 436.73 RRP incl. VAT for 72631GPI (alphatechnik search snippet, not page-verified)', 'photo': None, 'sim': None, 'confidence': 'medium'},
 {'id': 'gpr-gp-revo-2024', 'brand': 'GPR', 'model': 'GP-Revo slip-on HU.59.4 (titanium / black titanium)', 'type': 'slip-on', 'fits': 'Vitpilen/Svartpilen 401 2024-2025 (Gen 2)',
  'status': 'current-listing, listed as homologated', 'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': 'replaces the outlet section of the Gen 2 under-engine box', 'materials': 'titanium', 'weightKg': 1.4, 'dB': None, 'power': None, 'sound': None,
  'urls': ['https://www.brixiamoto.com/en/gpr-motorcycle-exhaust-silencer-hu-59-4-gprtit-1791235.html', 'https://www.brixiamoto.com/en/gpr-motorcycle-exhaust-silencer-hu-59-4-gprbltit-1791234.html'],
  'price': None, 'photo': None, 'sim': None, 'confidence': 'medium (dealer listing; weight unverified)'},
 {'id': 'gpr-e4-2020', 'brand': 'GPR', 'model': 'E4 homologated slip-on (code E4.HU.50...), Vitpilen 401 2020', 'type': 'slip-on', 'fits': 'Gen 1 2020+', 'status': 'listing',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': None, 'materials': None, 'weightKg': None, 'dB': None, 'power': None, 'sound': None,
  'urls': ['https://www.moto-sound.com/en/husqvarna-svartpilen-vitpilen-401-2018-2022/16933-gpr-husqvarna-vitpilen-401-2020-e4-e4hu50pcev.html'], 'price': None, 'photo': None, 'sim': None, 'confidence': 'low'},
 {'id': 'mivv-mk3-2021', 'brand': 'Mivv', 'model': 'MK3 carbon HU.004.SM3C', 'type': 'slip-on', 'fits': 'Vitpilen/Svartpilen 401 from 2021', 'status': 'current-listing, "NOTICE: NOT APPROVED" (not road legal)',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': None, 'materials': 'carbon', 'weightKg': None, 'dB': None, 'power': None, 'sound': None,
  'urls': ['https://mivv.com/en/exhaust/hu-004-sm3c-husqvarna-svartpilen-vitpilen-401-2021/'], 'price': None, 'photo': None, 'sim': None, 'confidence': 'medium'},
 {'id': 'competition-werkes-gp', 'brand': 'Competition Werkes', 'model': 'GP slip-on', 'type': 'slip-on', 'fits': 'Vitpilen/Svartpilen 401 2018+', 'status': 'listing (US, race use)',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': None, 'materials': None, 'weightKg': None, 'dB': None, 'power': None, 'sound': 'see linksOnly eCkZkgxfPio',
  'urls': ['https://www.revzilla.com/motorcycle/competition-werkes-gp-slip-on-exhaust-husqvarna-vitpilen-401-svartpilen-401-2018'], 'price': None, 'photo': None, 'sim': None, 'confidence': 'medium'},
 {'id': 'ixrace-mk2', 'brand': 'IXRace', 'model': 'MK2 slip-on', 'type': 'slip-on', 'fits': 'Svartpilen/Vitpilen 401 (generation per video: 2024+)', 'status': 'seen only in videos',
  'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'core': None, 'packing': None},
  'geometry_notes': None, 'materials': None, 'weightKg': None, 'dB': None, 'power': None, 'sound': 'see linksOnly xkNDE_aHuQk, w7iuBDDNeKE', 'urls': [], 'price': None, 'photo': None, 'sim': None, 'confidence': 'low'},
 {'id': 'sc-project-remus-search', 'brand': 'SC-Project / Remus', 'model': 'no Vitpilen 401 product found', 'type': None, 'fits': None, 'status': 'not found (searched 2026-12-17)',
  'geometry': None, 'geometry_notes': 'one YouTube video titled with "SC PROJECT" exists (fitment unknown); Remus lists no Husqvarna 401 product', 'materials': None, 'weightKg': None, 'dB': None, 'power': None, 'sound': None,
  'urls': [], 'price': None, 'photo': None, 'sim': None, 'confidence': 'n/a'},
]

YT = 'https://www.youtube.com/watch?v='
links = [
 ('eikOIJErs6E', 'Vitpilen 401 2024 (Gen 2) walkaround with stock exhaust sound', 'gen2', 'stock'),
 ('QkYVAYPkr8k', 'Vitpilen 401 2024 (Gen 2) sound / start-up', 'gen2', 'stock'),
 ('ZevGL3_iXbw', '2024 Vitpilen 401 walkaround and sound', 'gen2', 'stock'),
 ('_hXWhpkhRko', '2024 Svartpilen 401 cold start, stock exhaust (same engine/exhaust as Vitpilen Gen 2)', 'gen2', 'stock'),
 ('fy6rU9Rs2wQ', 'Svartpilen 401 2023 soundcheck and walkaround (Gen 1)', 'gen1', 'stock'),
 ('xkNDE_aHuQk', 'Svartpilen 401 stock exhaust vs IXRace MK2 comparison', 'gen2?', 'stock+aftermarket'),
 ('fWoBxVaSxSA', 'Svartpilen 401 exhaust sound', 'unknown', 'unknown'),
 ('qXNT9t0Ipgc', 'Vitpilen 401 sound clip', 'unknown', 'unknown'),
 ('ufRUVWaQ8SQ', 'Vitpilen 401 sound clip', 'unknown', 'unknown'),
 ('KDbdERH9aGY', 'Vitpilen 401 2018+ start-up and idle', 'gen1', 'stock'),
 ('Ldon048ZD60', 'Svartpilen 401 OEM exhaust vs premuffler-chamber delete comparison', 'gen1', 'stock+modified'),
 ('6K3TwjZQQ_A', 'stock silencer with dB-killer modification', 'gen1', 'modified'),
 ('1e9qG9Igj9g', 'Svartpilen 401 stock exhaust modification sound', 'gen1?', 'modified'),
 ('digJVtb4eNE', '2019 Vitpilen 401 stock muffler delete', 'gen1', 'modified'),
 ('xgaiK3U78OU', 'Akrapovič slip-on sound', 'gen1', 'akrapovic'),
 ('zVQQfdwxDAI', 'Akrapovič slip-on sound', 'gen1', 'akrapovic'),
 ('L9J0yKZ9UTE', 'Akrapovič slip-on sound', 'gen1', 'akrapovic'),
 ('Lf8hbVh5pbo', '2020 stock vs LeoVince LV-10 Titanium comparison', 'gen1', 'stock+lv10ti'),
 ('BD8SCZchwhE', 'LeoVince GP One sound', 'gen1', 'gp-one'),
 ('l1yr1eQqtP0', 'LeoVince GP One sound', 'gen1', 'gp-one'),
 ('w3gzp-h6oTs', 'Arrow slip-on sound', 'gen1', 'arrow'),
 ('y5doTP4yYYs', 'Arrow slip-on sound', 'gen1', 'arrow'),
 ('GqQmypTlesE', 'Arrow exhaust plus decat', 'gen1', 'arrow+decat'),
 ('eCkZkgxfPio', 'Competition Werkes GP slip-on', 'gen1', 'competition-werkes'),
 ('VqsKKxU7oOY', 'Svartpilen 401 aftermarket exhaust sound', 'unknown', 'aftermarket'),
 ('WH9zxvWcOas', '2024 Svartpilen/Vitpilen 401 aftermarket exhaust', 'gen2', 'aftermarket'),
 ('w7iuBDDNeKE', '2024-2026 Svartpilen 401 IXRace aftermarket exhaust sound', 'gen2', 'ixrace'),
]
recordings = {
 'freelyLicensed': [],
 'freelyLicensedSearch': 'Freesound (queries: vitpilen, svartpilen, husqvarna 401, ktm 390, duke 390) and Wikimedia Commons (search + category Husqvarna Vitpilen 401 / Svartpilen 401 / KTM 390 Duke) searched 2026-12-17: no recording of the 373/399 cc engine. Nearest Freesound hit: KTM Duke 200 (fs-760506, CC BY-NC - different engine and non-commercial, not used). Commons search was partly rate-limited (HTTP 429 / cirrussearch-too-busy); category listings returned no audio files.',
 'ownerRecordingNeeded': 'Best path: record the friend\'s bike per research/sounds/RECORDINGS-FRIENDS.md (cold start, idle 30 s, slow sweep to 6,500, blips, ride-by, both sides; note generation, exhaust, mileage).',
 'linksOnly': [{'url': YT + vid, 'platform': 'YouTube', 'licence': 'standard YouTube licence - link only, do not download', 'content': c,
                'generation': g, 'exhaust': ex, 'notes': 'video ID from YouTube search results 2026-12-17; uploader not recorded; generation as stated in the title (? = unclear)'} for vid, c, g, ex in links],
}

intake = {
 'gen1_2018_2023': {'throttleBody': engines['gen1_2018_2023']['throttleBody'], 'airbox': engines['gen1_2018_2023']['induction'],
                    'filter': {'v': '93006015000 air filter (fiche MY2018)', 'tag': 'oem-manual', 'verified': True}},
 'gen2_2024_on': {'throttleBody': engines['gen2_2024_on']['throttleBody'], 'airbox': engines['gen2_2024_on']['induction']},
}

out = {
 'bike': 'Husqvarna Vitpilen 401 - Gen 1 (2018-2023, 373 cc) and Gen 2 (2024+, 399 cc); Svartpilen 401 shares engine, intake and exhaust within each generation',
 'generated_by': '_scripts/build_sound.py', 'date': '2026-12-17',
 'purpose': 'bike-local inputs for the sound simulator and research/sounds EXHAUSTS schema; research/sounds files not edited',
 'engine': engines,
 'exhaust': {'stock': stock, 'options': options, 'intake': intake},
 'recordings': recordings,
}
out['totals'] = {'exhaustOptions': len(options), 'recordingLinks': len(recordings['linksOnly']), 'freelyLicensedRecordings': 0,
                 'engineParams': {k: len(v) for k, v in engines.items()}}
json.dump(out, open(os.path.join(ROOT, 'sound-exhaust.json'), 'w'), indent=1, ensure_ascii=False)
print(json.dumps(out['totals']))
for k, e in engines.items():
    print(k, [(o['gear'], o['overall'], o['kmh_per_1000rpm']) for o in e['overallRatios']['v']], e['derived'])
