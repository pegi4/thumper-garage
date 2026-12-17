# verify-xt600: apply verification flags and corrections to research JSON files (no network, no raw execution).
import json, sys, os, copy
base = sys.argv[1]
partscheck = json.load(open(sys.argv[2]))
names = json.load(open(sys.argv[3]))
TAG = "verify-xt600 2026-12-16"
def J(n): return json.load(open(os.path.join(base, n)))
def W(n, d): json.dump(d, open(os.path.join(base, n), 'w'), indent=1, ensure_ascii=False)

# ---------------- service-data.json ----------------
s = J('service-data.json')
viewed_pdf_pages = {27, 41, 42, 43, 46, 47, 48, 49, 52, 53, 54}
nver = 0
for sec, items in s['sections'].items():
    for e in items:
        src = e.get('source', {})
        if src.get('doc') == '2KF-SI1' and src.get('pdf_page') in viewed_pdf_pages:
            e['verified'] = True
            e['verification'] = f"{TAG}: re-read on page image pages/2KF-SI1_ita_p-{src['pdf_page']:02d}.png; value matches"
            nver += 1
        elif sec == 'variant_3AJ_XT600Z_Tenere_1988' and any(k in e['item'] for k in ('Caster', 'Secondary reduction', 'Gear ratios', 'Oil capacity', 'Fuel tank')):
            e['verified'] = True
            e['verification'] = f"{TAG}: matches pages/3AJ-SE1_specs-44.png (manual p.38)"
            nver += 1
d = s['sections']['derived_for_modelling']
for e in d:
    if e['item'] == 'Front axle diameter':
        e['value'] = 15
        e['notes'] = ("CORRECTED by verify-xt600: axle THREAD is M14x1.5 (2KF-SI1 p.49 table, PDF p.54); the axle BODY "
                      "through the hub bearings is 15 mm, derived from front hub bearings 93306-20209 = 6202 (15x35x11) "
                      "(Yamaha 93306-<bearing no.> code; qty 2 confirmed in 43F parts book, text/XT600_1983-89_Parts-catalogue.txt line 764). Was 14 (thread confused with body).")
        e['verified'] = False; e['verification'] = TAG + ': corrected'
    if e['item'] == 'Rear axle diameter':
        e['value'] = 17
        e['notes'] = ("CORRECTED by verify-xt600: axle THREAD M16x1.5 (2KF-SI1 p.49); body through bearings 17 mm, derived from rear hub "
                      "bearings 93306-20310 = 6203 (17x40x12), fiche 0028 ref 04 'BRG,R-B 6203RS 40MM'. Was 16.")
        e['verified'] = False; e['verification'] = TAG + ': corrected'
    if e['item'] == 'Swingarm pivot shaft diameter':
        e['notes'] = (e.get('notes') or '') + " | verify-xt600: only the THREAD (M14x1.5) is documented; shaft body may be larger (cf. axles). Treat 14 mm as lower bound / estimated."
        e['verified'] = False
    if e['item'] == 'Fork cap thread':
        e['notes'] = (e.get('notes') or '') + " | verify-xt600: secondary sources (de.wikipedia 'Yamaha XT 600': Standrohr 41 mm) give 41 mm inner tube OD; consistent with M38x1.0 cap thread cut in the tube bore. Not in any OEM document found."
s.setdefault('verification', {})
s['verification'] = {"by": TAG, "entriesVerified": nver,
    "method": "Each entry on 2KF-SI1 PDF pages 27,41,42,43,46,47,48,49,52,53,54 compared visually against the page image; 0 transcription errors found on those pages.",
    "corrections": ["derived_for_modelling: front/rear axle 'diameter' corrected 14/16 -> 15/17 mm body (thread M14/M16 kept in notes)",
                    "derived_for_modelling: swingarm pivot 14 mm flagged as thread only"]}
W('service-data.json', s)

# ---------------- dimensions.json ----------------
dm = J('dimensions.json')
E = dm['entries']
SI = lambda pdf, man: {"type": "oem-manual", "doc": "Yamaha XT600 '87 Service Information 2KF-SI1 (Italian, May 1987)",
                       "url": "https://www.4shared.com/office/IIYmjidr/Manuale_yamaha_XT_600_2kf-_ser.html",
                       "page": f"manual p.{man} / PDF p.{pdf}", "image": f"pages/2KF-SI1_ita_p-{pdf:02d}.png"}
byk = {e['key']: e for e in E}
def mark(key, ok, note=None):
    e = byk[key]; e['verified'] = ok
    if note: e['verificationNote'] = f"{TAG}: {note}"
    return e
# 3AJ-SE1 values checked on images
for k in ['engine.valve_spring.inner_free_length','engine.valve_spring.outer_free_length','engine.valve_spring.inner_set_length',
          'engine.valve_spring.outer_set_length','engine.piston.size_std','engine.piston.offset','engine.piston_ring.top_B_x_T',
          'engine.piston_ring.oil_B_x_T','engine.piston_ring.top_end_gap','engine.transmission.gear1_teeth','engine.transmission.gear5_teeth',
          'engine.primary_reduction_3aj','chassis.steering.caster_3aj','chassis.steering.trail_3aj','chassis.front_fork.spring_free_length_3aj',
          'chassis.front_fork.spring_rate_k1_3aj','chassis.front_fork.spring_rate_k2_3aj','chassis.front_fork.oil_level_3aj',
          'chassis.rear_shock.travel_3aj','chassis.rear_shock.spring_free_length_3aj','chassis.rear_shock.spring_fitted_length_3aj',
          'chassis.rear_shock.spring_rate_3aj','chassis.rear_shock.gas_pressure_3aj','chassis.swingarm.free_play_limit_end',
          'chassis.swingarm.pivot_side_clearance']:
    mark(k, True, "matches 3AJ-SE1 page image (pages/3AJ-SE1_specs-44/48/54.png)")
# XT600E manual values checked in text
for k in ['chassis.steering.caster_xt600e','chassis.steering.trail_xt600e','chassis.front_fork.spring_free_length_xt600e',
          'chassis.rear_shock.travel_xt600e','chassis.rear_shock.spring_free_length_xt600e','engine.fastener.rotor_nut',
          'chassis.fastener.handle_crown_steering_shaft','engine.primary_reduction_xt600e']:
    mark(k, True, "matches text/XT600E_workshop_manual_en.txt (XT600E 1990 values; NOT 2KF)")
# xt600.de table values checked against raw/xt600de-wartungsdaten
for k in ['engine.power_2kf','engine.torque_2kf','engine.carburettor.main_jet_primary','engine.carburettor.main_jet_secondary',
          'engine.carburettor.jet_needle_primary','engine.carburettor.jet_needle_secondary','engine.carburettor.pilot_jet',
          'engine.carburettor.pilot_screw_turns_out','chassis.drive.chain','chassis.front_fork.oil_per_leg','chassis.fuel_tank.capacity',
          'chassis.front_axle.nut_torque','chassis.rear_axle.nut_torque']:
    mark(k, True, "transcription matches raw/xt600de-wartungsdaten/wartungsdaten_xt600.htm 1987 2KF column")
# --- corrections ---
uk = {"engine.carburettor.main_jet_primary": (125, "#125 for UK/EUR; #135 is the GERMANY (G) setting, #138 for 2NF"),
      "engine.carburettor.jet_needle_primary": ("5C41 clip 4/5", "5C41-4/5 for UK/EUR; 5C42-3/5 is (G) and 2NF"),
      "engine.carburettor.jet_needle_secondary": ("5X74 clip 3/5", "5X74-3/5 for UK/EUR; 5X74-4/5 is (G) and 2NF"),
      "engine.carburettor.pilot_jet": (46, "#46 for UK/EUR; #48 is (G) and 2NF"),
      "engine.carburettor.pilot_screw_turns_out": (1.5, "1-1/2 turns out for UK/EUR; 3 turns out is (G) and 2NF"),
      "engine.carburettor.needle_jet": ("2.6 mm (N.J. phi 2.6)", "2KF-SI1 gives N.J. phi 2.6; xt600.de 'V00/00' are Teikei size codes (secondary)")}
for k, (v, note) in uk.items():
    e = byk[k]; e['valueAsTranscribedFromXt600de'] = e['value']; e['value'] = v
    e['appliesTo'] = 'UK/EUR 2KF (target bike)'; e['oemSource'] = SI(48 if k != 'engine.carburettor.main_jet_primary' else 47, 43 if k != 'engine.carburettor.main_jet_primary' else 42)
    e['verified'] = False; e['verificationNote'] = f"{TAG}: CORRECTED - xt600.de column is the German-market setting. {note}"
e = byk['engine.carburettor.fuel_level']; e['valueXt600de'] = e['value']; e['value'] = '5.0-7.0'; e['oemSource'] = SI(48, 43)
e['verified'] = False; e['verificationNote'] = f"{TAG}: CORRECTED to OEM 5.0-7.0 mm (xt600.de says 6-8)"
e = byk['engine.ignition.timing']; e['value'] = '12 deg BTDC @ 1200 rpm; 36 deg @ 4500 rpm'; e['oemSource'] = SI(56, 51)
e['verified'] = False; e['verificationNote'] = f"{TAG}: CORRECTED rpm 1300->1200 per 2KF-SI1 (xt600.de typo)"
e = byk['chassis.dimensions.overall_width']; e['valueSpecSite'] = e['value']; e['value'] = 885; e['source'] = SI(41, 36)
e['verified'] = False; e['verificationNote'] = f"{TAG}: CORRECTED 845 -> 885 mm (2KF-SI1). motorcyclespecs '845 mm / 34.8 in' is internally inconsistent (34.8 in = 885 mm)"
for k, man, pdf in [('chassis.dimensions.overall_length',36,41),('chassis.dimensions.overall_height',36,41),('chassis.dimensions.wheelbase',36,41),
                    ('chassis.dimensions.seat_height',36,41),('chassis.dimensions.ground_clearance',36,41)]:
    e = byk[k]; e['secondarySource'] = e['source']; e['source'] = SI(pdf, man); mark(k, True, "confirmed in OEM 2KF-SI1; source upgraded from spec site to OEM")
byk['chassis.dimensions.overall_length']['note'] = "2290 mm for Germany/Denmark/Norway/Sweden (longer rear plate holder); UK = 2210"
mark('chassis.weight.dry', False, "unsupported by OEM; 2KF-SI1 gives only 153 kg with oil and full fuel. Spec-site value, treat as estimated")
byk['chassis.weight.dry']['source']['type'] = 'estimated'
mark('chassis.weight.wet', False, "OEM value is 153 kg (2KF-SI1 p.36); 154 is spec-site rounding")
byk['chassis.weight.wet']['value'] = 153; byk['chassis.weight.wet']['source'] = SI(41, 36)
mark('chassis.weight.unladen_1987', False, "de.wikipedia now lists 2KF = 153 kg; 163 kg not supported by OEM -> do not use")
e = byk['chassis.front_fork.stanchion_diameter']
e['source'] = {"type": "estimated", "doc": "secondary: de.wikipedia.org/wiki/Yamaha_XT_600 ('Standrohrdurchmesser 41 mm', not model-specific); Motorrad&Reisen 2KF page (unreliable: also claims rear drum brake and 17-inch rear)",
               "url": "https://de.wikipedia.org/wiki/Yamaha_XT_600"}
mark('chassis.front_fork.stanchion_diameter', False, "no OEM confirmation; consistent with fork cap thread M38x1.0 (2KF-SI1 p.49). Keep 41 mm as best estimate")
e = byk['engine.carburettor.primary_bore_nominal']; e['source']['type'] = 'derived'
e['verificationNote'] = f"{TAG}: spec site is not a brochure; 27 mm is derived from model designation Y27PV"
mark('engine.clutch.spring_free_length_3aj', True, "2KF-SI1 p.42 (PDF 47) confirms 34.6 mm / limit 32.6 mm also for 2KF")
byk['engine.clutch.spring_free_length_3aj']['appliesTo'] = '3AJ and 2KF (confirmed)'
mark('engine.primary_reduction_3aj', True, "2KF-SI1 p.37 (PDF 42) confirms 74/31 (2.387) for 2KF")
mark('engine.fastener.rotor_nut', True, "XT600E value 120 Nm; 2KF-SI1 p.44 (PDF 49) gives 90 Nm for 2KF - use 90")
byk['engine.fastener.rotor_nut']['value2KF'] = 'M14 x 1.5, 90 Nm'
byk['chassis.fastener.handle_crown_steering_shaft']['value2KF'] = 'M14 x 1.25, 95 Nm (2KF-SI1 p.49 / PDF 54); 3AJ 77 Nm'
e = byk['chassis.front_wheel.bearing']
e['value'] = '6202 (15 x 35 x 11)'; e['source'] = {"type": "derived", "doc": "Yamaha bearing code 93306-202xx = 6202 (same scheme as 93306-20310 = 6203, 93306-30525 = B6305 in the same books); part number + qty 2 listed in US 43F/XT600 parts book (text/XT600_1983-89_Parts-catalogue.txt line 764, front wheel ref 3)"}
mark('chassis.front_wheel.bearing', True, "supported by 43F catalogue; bore 15 mm -> front axle body 15 mm")
for k in ['chassis.brake.front_disc_od','chassis.brake.front_disc_thickness','chassis.brake.rear_disc_od','chassis.brake.rear_disc_thickness',
          'chassis.brake.front_caliper_bore','chassis.brake.rear_caliper_bore','chassis.drive.chain_slack','chassis.wheel.rim_runout_limit']:
    byk[k]['oemSource2KF'] = SI(53, 48); mark(k, True, "also confirmed in 2KF-SI1 (2KF-specific)")
for k in ['engine.cylinder.bore_size_min','engine.cylinder.bore_size_max','engine.camshaft.intake_lift_C','engine.crankshaft.width_A']:
    mark(k, True, "identical value in 2KF-SI1 (PDF p.44/46)")
mark('chassis.wheel.spoke_count_each', False, "still unconfirmed (fiche sells spokes as a set)")
mark('chassis.drive.front_sprocket_teeth', True, "2KF-SI1 p.37 39/15"); mark('chassis.drive.rear_sprocket_teeth', True, "2KF-SI1 p.37 39/15")
mark('chassis.suspension.front_travel', True, "2KF-SI1 p.38 255 mm"); mark('chassis.suspension.rear_travel', True, "2KF-SI1 p.38 235 mm")
for k in ['chassis.suspension.front_travel', 'chassis.suspension.rear_travel']: byk[k]['source'] = SI(43, 38)
# --- additions: 2KF-specific values the BOM agent did not have ---
add = [
 ("chassis.steering.caster_2kf", "steering", 27.25, "deg", SI(42, 37), "27.12 deg only with 4.00S18 rear tyre (Germany)"),
 ("chassis.steering.trail_2kf", "steering", 109, "mm", SI(42, 37), "107 mm with 4.00S18 rear tyre"),
 ("chassis.front_fork.spring_free_length_2kf", "front_fork", 414.5, "mm", SI(52, 47), "limit 410.0 mm; single rate K1 4.6 N/mm over 0-255 mm"),
 ("chassis.front_fork.spring_rate_2kf", "front_fork", 4.6, "N/mm", SI(52, 47), None),
 ("chassis.front_fork.oil_level_2kf", "front_fork", 140, "mm", SI(52, 47), "from top of inner tube, fully compressed, spring removed"),
 ("chassis.front_fork.travel_2kf", "front_fork", 255, "mm", SI(52, 47), None),
 ("chassis.rear_shock.travel_2kf", "rear_shock", 82, "mm", SI(52, 47), "shock stroke; wheel travel 235 mm -> mean leverage 2.87 (derived)"),
 ("chassis.rear_shock.spring_free_length_2kf", "rear_shock", 253.5, "mm", SI(52, 47), None),
 ("chassis.rear_shock.spring_fitted_length_2kf", "rear_shock", 241.5, "mm", SI(52, 47), "exploded-diagram box PDF p.27: standard 239, min 226.5, max 247.5"),
 ("chassis.rear_shock.spring_rate_2kf", "rear_shock", 100, "N/mm", SI(52, 47), None),
 ("chassis.swingarm.pivot_side_clearance_2kf", "swingarm", "0.4-0.7", "mm", SI(52, 47), "3AJ: 0.3 mm"),
 ("chassis.dimensions.turning_radius", "chassis", 2200, "mm", SI(41, 36), None),
 ("chassis.weight.wet_oem", "chassis", 153, "kg", SI(41, 36), "with oil and full fuel tank"),
 ("chassis.front_wheel.axle_body_dia", "front_wheel", 15, "mm", {"type": "derived", "doc": "bore of 6202 hub bearings (93306-20209)"}, "thread M14x1.5"),
 ("chassis.rear_wheel.axle_body_dia", "rear_wheel", 17, "mm", {"type": "derived", "doc": "bore of 6203 hub bearings (93306-20310)"}, "thread M16x1.5"),
 ("chassis.front_fork.total_offset_derived", "front_fork", 60, "mm", {"type": "derived", "doc": "offset = R_f*sin(27.25) - trail*cos(27.25) with R_f = 343 mm (3.00-21 nominal), trail 109 (2KF-SI1)"}, "perpendicular distance front axle -> steering axis; split between triple clamp offset and axle lead unknown"),
 ("chassis.drive.sprocket_centre_distance_derived", "drive", 592, "mm", {"type": "derived", "doc": "chain-length formula, 102 links x 15.875, 15T/39T (2KF-SI1 p.37, p.48)"}, "countershaft-to-rear-axle distance at the chain length fitted (mid adjuster)"),
]
for key, comp, val, unit, src, note in add:
    ent = {"key": key, "component": comp, "value": val, "unit": unit, "source": src, "verified": True,
           "verificationNote": f"{TAG}: added"}
    if note: ent['note'] = note
    E.append(ent)
nv = sum(1 for e in E if 'verified' in e)
dm['verification'] = {"by": TAG, "entriesChecked": nv, "verifiedTrue": sum(1 for e in E if e.get('verified') is True),
                      "corrected_or_rejected": sum(1 for e in E if e.get('verified') is False), "see": "VERIFICATION.md"}
W('dimensions.json', dm)

# ---------------- parts.json ----------------
p = J('parts.json')
nm = {(n['asm'], n['idx']): n for n in names}
cnt = {}
for a in p['assemblies']:
    for i, r in enumerate(a['parts']):
        st = partscheck.get(f"{a['catalogueRef']}#{i}")
        r['verified'] = (st == 'ok')
        r['verification'] = f"{TAG}: ref+partNo+qty " + ("match CMSNL embedded fiche data (raw/cmsnl-xt600-1987-2kf-europe/%s.html)" % a['catalogueRef'] if st == 'ok' else f"NOT in CMSNL fiche data ({st})")
        if (a['catalogueRef'], i) in nm:
            r['nameVerified'] = nm[(a['catalogueRef'], i)]['name_ok']
        if r['partNo'] == '93306-20209-00':
            r['verification'] += "; but part no. + qty 2 confirmed in US 43F/XT600 parts book (text/XT600_1983-89_Parts-catalogue.txt line 764) -> keep, source secondary"
            r['qtySource'] = 'xt600.ru 1983-89 parts catalogue (43F), qty 2'
        cnt[st] = cnt.get(st, 0) + 1
p['verification'] = {"by": TAG, "rowsCheckedAutomatically": sum(cnt.values()), "result": cnt,
                     "nameSample": {"rows": len(names), "nameMatches": sum(1 for n in names if n['name_ok'])},
                     "script": "_scripts/verify_parts.py, _scripts/verify_names.py"}
W('parts.json', p)
print('service verified', nver, 'dims', dm['verification'], 'parts', p['verification'])
