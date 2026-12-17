"""Generate params/dr650se/_geom_engine_internals.json: the internal layout of the DR650SE engine (MODELING-PLAN 5.2
step 8, task dr-engine-internals 2026-12-17): crank train, valve train, cam drive, balancer, clutch, gearbox, shift
mechanism, oil pump, starter drive.

    python3 tools/asset-pipeline/params/dr650se/geom_engine_internals.py

Rules (DATA-MODEL 4.6): every record here is `estimated` (tol mandatory).  Sourced values stay in
engine_internals.json (SM 7-28..7-31, PC M1 120A-212A, Woessner 8591 piston) and are only READ by the generators;
the records below fill what no document prints (positions, widths, modules, angles).  The generator
(cad/lib/engine_internals_layout.py) derives everything else (web thickness from the SM 71.0 web width, gear modules
from the centre distances, cam base circle from the SM lobe height and the rocker ratio, ...) with pv.derived().

Frames (mm): ENGINE-LOCAL = app axes from the crank centre (x fwd, y up, z right); CYLINDER FRAME = w across the bore
(fwd), s along the bore axis, z (engine_cylinder.py).  `side` RH = +z.

Sources used for the layout decisions
  SM96  research/dr650se/text/sm-96-09-enduroteam.txt and pages/sm9609-p*.png: 3-9..3-16 disassembly order (cam drive
        chain off the RIGHT after the primary drive gear; oil pump + idle gear behind the clutch; starter idle gear and
        torque limiter under the generator cover; gearshift cam driven gear under the gearshift cover, LEFT), 3-31 /
        3-44 balancer gears inside the cases (punch marks), 3-34 starter clutch on the rotor, 3-36 transmission gear
        order, 3-43 crankshaft ("STD width between webs 71.0", measured over both webs).
  PC    M1 E24 FIG.120A-212A, K6/K7 fiche drawings research/dr650se/fiche/B-*.png, C-*.png.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "_geom_engine_internals.json")
R = {}
DOCS = {"SM": "SM96-09", "PC": "SUZ-PC-M1-E24", "E": "none (engineering estimate)", "fit": "derived",
        "120A": "SUZ-PC-M1-E24 FIG.120A", "124A": "SUZ-PC-M1-E24 FIG.124A", "126A": "SUZ-PC-M1-E24 FIG.126A",
        "127A": "SUZ-PC-M1-E24 FIG.127A", "170A": "SUZ-PC-M1-E24 FIG.170A", "201A": "SUZ-PC-M1-E24 FIG.201A",
        "206A": "SUZ-PC-M1-E24 FIG.206A", "212A": "SUZ-PC-M1-E24 FIG.212A", "122A": "SUZ-PC-M1-E24 FIG.122A"}


def est(key, value, unit, tol, note, src="E"):
    R[key] = {"value": value, "unit": unit, "tag": "estimated", "tol": tol,
              "source": {"doc": DOCS.get(src, src), "note": note}, "verified": False}


def oem(key, value, unit, note, page):
    R[key] = {"value": value, "unit": unit, "tag": "oem-manual", "source": {"doc": "SM96-09", "page": page, "note": note},
              "verified": True, "verification": "research/dr650se/service-data.json valves_guides_springs (checked against "
                                                "SM 7-28 (pdf 229) [2026-12-16 verify-dr650se])"}


# ============================================================== sourced values not yet in engine_internals.json
oem("engine.valve.spring.outer.test_length", 31.0, "mm", "valve spring tension OUTER 13.8-15.8 kgf at 31.0 mm: the "
    "test length is used as the installed (closed-valve) length", "7-28 (pdf 229)")
oem("engine.valve.spring.inner.test_length", 27.5, "mm", "valve spring tension INNER 5.9-6.7 kgf at 27.5 mm: the "
    "test length is used as the installed (closed-valve) length", "7-28 (pdf 229)")
oem("engine.valve.spring.outer.free_limit", 38.1, "mm", "valve spring free length OUTER service limit", "7-28 (pdf 229)")
oem("engine.valve.spring.inner.free_limit", 34.4, "mm", "valve spring free length INNER service limit", "7-28 (pdf 229)")

# ============================================================== crank train
est("geom.engine.int.crank", {"web_r": 68.0, "pin_boss_r": 26.0, "cw_half_angle_deg": 70.0, "hub_r": 50.0,
                              "side_clearance": 0.375, "rh_journal_d_out": 32.0, "nut_h": 8.0, "lh_taper_d": 30.0,
                              "lh_end_z": -122.0, "sprocket_root_d": 33.0},
    "mm", 5.0,
    "crank webs: radius 68 = packaging limit (crank -> clutch / input-shaft axis 113.2 mm (CGI clutch dome, primary "
    "28/61) minus the 5th drive gear tip 43.1 minus 2 mm) - replaces the 150 +-10 'typical' web diameter of "
    "engine.crank.web_dia for the internals (conflict noted in the manifest); pin boss r 26 around the 37 pin; "
    "counterweight sector +-70 deg opposite the pin (120A drawing: teardrop webs); side clearance = mid of SM 0.10-0.65 "
    "big-end side clearance (between the 37x55x1 washers, 120A ref 5); RH shaft beyond the 40 bearing 32 (primary gear "
    "spline), LH rotor taper 30; shaft under the integral 19T cam drive sprocket (6.35 pitch: root d 35) 33", src="120A")
est("geom.engine.int.zstack", {"bal_gear": [37.0, 50.5], "cam_sprocket": [53.5, 59.1], "main_r": [60.0, 78.0],
                               "main_l": [-78.0, -59.0], "pump_train": [81.5, 85.5], "primary": [86.0, 96.0],
                               "ring_nut_l": [-84.0, -78.5], "starter_gear": [-94.5, -84.5], "starter_clutch": [-111.0, -95.0],
                               "rotor": [-131.0, -111.0]},
    "mm", 3.0,
    "lateral (app z) stack along the crank, RH = +z: SM 3-43 order on the RH shaft = web, balancer drive gear, cam drive "
    "sprocket (integral, inside the case), RH main bearing 40x80x18 (case face z 78 = geom.engine.case.half_width), primary "
    "drive gear outboard under the clutch cover (behind the 22x32x3 thrust washer + 20T pump-drive plane of the clutch); LH = "
    "web, LH main bearing 45x85x19, ring nut, starter clutch gear 73T on its 31x39x17.8 needle bearing, starter clutch "
    "(one-way clutch, 6 x BOLT 8X20 through the rotor back: body ~ 20 - rotor plate 4 = 16 thick) on the back of the "
    "generator rotor (SM 3-12 / 3-34)", src="SM")
est("geom.engine.int.conrod", {"small_end_od": 31.0, "big_end_od": 62.0, "small_end_w": 20.0, "shank_w_big": 30.0,
                               "shank_w_small": 18.0, "shank_t": 16.0, "flange_t": 3.5, "web_t": 6.0},
    "mm", 3.0, "connecting rod 12161-32E00 section (not published): eyes around the SM bores (small end 23.01, big-end "
    "bearing OD 47), forged I-beam shank, small-end width inside the piston pin bosses", src="120A")
est("geom.engine.int.piston", {"top_land": 6.0, "land2": 4.5, "land3": 3.5, "ring_depth": [3.9, 3.9, 2.6],
                               "skirt_below_pin": 31.0, "crown_t": 7.0, "wall": 3.5, "boss_gap_half": 11.0,
                               "pin_relief_r": 44.5, "pocket_depth": 1.5, "pocket_margin": 2.0, "clip_wire": 1.6},
    "mm", 2.0, "piston 12111-32E00 (forged replacement Woessner 8591 has the same compression height 28.7 and pin 23 x "
    "17 x 55.5): ring lands, groove radial depths, skirt length below the pin, pin-boss gap = small-end width + 2, "
    "relieved pin-side skirt (r 44.5), valve pockets 1.5 deep (valve-to-piston margin at overlap, E5 check)")
est("geom.engine.int.chamber", {"squish": 1.0}, "mm", 0.5,
    "deck clearance of the piston crown at TDC to the pent-roof edge (head gasket 11141-32E00 not modelled; crown "
    "flush with the deck at TDC by construction of geom.engine.deck_height)")
# ============================================================== valve train (cylinder frame)
est("geom.engine.int.valves", {"in": {"angle_deg": 15.0, "w": -21.0, "z": 18.5, "margin": 1.2, "fillet_r": 9.0,
                                      "seat_angle_deg": 45.0},
                               "ex": {"angle_deg": 12.0, "w": 18.0, "z": 16.5, "margin": 1.2, "fillet_r": 8.0,
                                      "seat_angle_deg": 45.0}},
    "mm", 4.0,
    "valve axes inclined from the bore axis (deg; intake top to the rear, exhaust top to the front: pent roof), "
    "face centres (w, +-z, cylinder frame) on the roof with the SM 33 / 28 heads >= 4 mm apart and inside the bore; "
    "head margin / back fillet radius. The valve LENGTHS are derived in engine_internals_layout.py (rocker pivot "
    "clear of the cam lobes, see geom.engine.int.rockers). Not published; angles tol 5 deg", src="126A")
est("geom.engine.int.springs", {"outer_od": 28.0, "outer_wire": 3.3, "inner_od": 19.5, "inner_wire": 2.4,
                                "outer_coils": 5.0, "inner_coils": 6.5, "seat_t": 1.0, "seat_od": 30.0,
                                "retainer_od": 28.5, "retainer_t": 5.0, "tip_to_retainer": 5.5, "cotter_l": 7.0,
                                "guide_od": 9.0, "guide_len": 36.0, "guide_top_above_seat": 9.0, "seal_od": 11.0,
                                "seal_h": 8.2},
    "mm", 1.5,
    "valve spring set 12920-32E00 (outer + inner), spring seat 12933, retainer 12931, cotters 12932, guide 11115, stem "
    "seal 5.5x11x8.2 (SM): coil / wire diameters not published; installed lengths are the SM test lengths (outer 31.0, "
    "inner 27.5 mm, engine_internals / service-data valves_guides_springs); wire / coil counts chosen so the springs do not "
    "coil-bind at the 8.0 mm intake lift (solid height = wire x (coils + 1) < installed length - lift)", src="126A")
est("geom.engine.int.cam", {"lobe_in_z": [1.0, 10.2], "lobe_ex_z": [-10.2, -1.0], "journal_l_z": [-46.0, -34.0],
                            "journal_c_z": [19.0, 31.0], "journal_r_z": [35.0, 46.5], "flange_z": [47.0, 53.5],
                            "flange_d": 44.0, "core_d": 19.0, "sprocket_t": 4.0, "ramp_deg": 24.0},
    "mm", 3.0,
    "camshaft 12710-32E01: lobe / journal stations along z (SM: journals right & centre 22, left 17.5; sprocket 38T bolted "
    "to a flange at the RH end in the chain plane), sprocket tooth thickness, clearance-ramp length (crank deg) over "
    "which the lobe takes up the SM tappet clearance before IVO / EVO and after IVC / EVC; lobes 9.2 wide at z 1..10.2 / "
    "-10.2..-1 so the nose sweep (base r + lift ~21 mm) clears the inner edge of the neighbouring valve springs "
    "(kinematics check, task dr-engine-internals: 10 wide at z 1..11 touched spring 4 by 0.3 mm at theta 680)", src="126A")
est("geom.engine.int.rockers", {"in": {"arm_tip": 22.0, "pad_r": 10.0, "tip_r": 4.0, "w": 12.0},
                                "ex": {"arm_tip": 22.0, "pad_r": 10.0, "tip_r": 4.0, "w": 12.0},
                                "boss_r": 9.5, "boss_clear": 1.5, "rh_boss_z": [40.0, 46.0], "screw_d": 6.0,
                                "screw_l": 24.0, "nut_af": 10.0, "nut_h": 5.0},
    "mm", 4.0,
    "rocker arms 12840 / 12850 (forked: one slipper pad on the lobe, two tappet screws 12842 + nuts 12843 on the two "
    "valves of a side) on shafts 12861 / 12871 (SM OD 11.98) in the cam housing: tip arm length (pivot to the screw "
    "ball, perpendicular to the valve axis so the ball rolls across the stem tip), slipper pad and screw-ball radii, "
    "boss radius around the shaft and its clearance to the lobe nose (sets the pivot distance from the cam axis), RH "
    "end boss of the shafts (inboard of the cam sprocket; z 43-49 -> 40-46 2026-12-17: the 6x115 head bolts at z 50 "
    "ran through the shaft ends, kinematics check)", src="126A")
est("geom.engine.int.cam_chain", {"pitch": 6.35, "plane_z": 56.3, "width": 6.6, "plate_h": 5.8, "roller_d": 3.6,
                                  "guide_t": 8.0, "tensioner_pivot_s": 214.0, "adjuster_s": 150.0},
    "mm", 1.5,
    "cam drive chain 12760-32E00 (120 links, PC) on 6.35 pitch (the pitch that puts the 38T cam sprocket at the CGI "
    "head / cover joint: geom.engine.cam_axis_s), chain plane on the RH between the balancer drive gear and the RH "
    "main bearing, plate stack width / height; guide 12771 (front, tight side for the forward-turning crank) and "
    "tensioner blade 12811 (rear, pivot bolt 12812 at its top, SM 3-10) with the auto adjuster 12830 on the rear of "
    "the cylinder (s along the bore axis)", src="127A")
# ============================================================== balancer (engine-local)
est("geom.engine.int.balancer", {"angle_deg": -12.0, "module": 2.0, "shaft_d": 22.0, "neck_d": 22.0,
                                 "weight_z": [-57.0, -38.5], "weight_r": 50.0, "bearing_r_z": [62.0, 78.0],
                                 "bearing_l_z": [-78.0, -64.0]},
    "mm", 8.0,
    "primary balancer 12651-32E00 (124A): driven gear 43T meshing the 43T drive gear on the RH crank (1:1, SM 3-44 "
    "punch marks), axis ahead of and slightly below the crank (angle from +x, deg) at centre distance 43 x module; "
    "weight on the LH clear of the crank webs, bearings 22x56x16 RH / 20x47x14 LH (PC) in the case walls", src="124A")
# ============================================================== clutch (engine-local, around the clutch axis)
est("geom.engine.int.clutch", {"pump_gear_z": [81.5, 85.5], "driven_z": [86.0, 96.0], "basket_floor_t": 2.5,
                               "basket_r": 72.0, "basket_wall": 3.5, "plate_od": 132.0, "friction_id": 108.0,
                               "steel_od": 126.0, "steel_id": 98.0, "hub_od": 96.0, "hub_id": 22.0,
                               "pressure_t": 3.5, "spring_r": 30.0, "spring_od": 18.0, "spring_wire": 3.2,
                               "spring_len": 14.0, "cup_h": 7.0, "rack_d": 10.0, "spacer_od": 28.0},
    "mm", 3.0,
    "clutch 201A: primary driven gear assy 61T + 20T oil-pump drive gear on its back (SM 7-31 'NT:61/20'), basket, sleeve "
    "hub, 8 drive plates (SM 3.0) + 7 driven No.1 (1.6) + 1 driven No.2 (2.0), wave washer seat + stopper ring + judder "
    "washer 117 x 132.5 x 1.2 (PC/SM), pressure disc, 4 springs on 6x16 bolts (SM), release rack through the hub "
    "(rack-and-pinion push release, SM): radii / widths not published; plate OD from the judder washer OD 132.5; hub "
    "bore = the 22 mm input-shaft spline (shaft d at the RH bearing 22x56x16); primary-driven spacer OD 28 (the 20T "
    "pump-drive gear root circle at module 2 is 35); installed (not free) clutch-spring length",
    src="201A")
# ============================================================== gearbox (engine-local)
est("geom.engine.int.gearbox", {"face": {"1": 12.0, "2": 12.0, "3": 12.0, "4": 12.0, "5": 12.0},
                                "z": {"1": 52.0, "5": 37.0, "3": 13.0, "4": -11.0, "2": -35.0},
                                "collar": {"in3": 1.0, "out5": 25.0, "out4": -23.0}, "collar_w": 9.0,
                                "collar_r": {"in": 27.0, "out": 31.0},
                                "input_shaft_d": 22.0, "output_shaft_d": 25.0, "input_bearing_r_z": [62.0, 78.0],
                                "input_bearing_l_z": [-66.0, -54.0], "output_bearing_r_z": [66.0, 78.0],
                                "output_bearing_l_z": [-67.0, -50.0], "output_seal_z": [-74.0, -67.0],
                                "groove_w": 5.05, "groove_depth": 4.0, "backlash": 0.12, "addendum": 0.9,
                                "dedendum": 1.25, "pressure_deg": 20.0},
    "mm", 4.0,
    "5-speed constant mesh (206A, SM 3-36): gear order from the RH (clutch side) on the countershaft (input, clutch "
    "axis) 1st (12T, integral) - 5th 23T - 3rd 21T - 4th 21T - 2nd 16T and the driveshaft (output, front sprocket) "
    "1st 29T - 5th 19T - 3rd 26T - 4th 21T - 2nd 26T; face widths, pair-centre z stations, the shift-fork collars of "
    "the three sliders (input 3rd drive, output 5th and 4th driven; z, width, groove-root radius), shaft diameters "
    "(bearing IDs PC: input 22 / 17, output 20 / 25), bearing stations in the case walls, fork grooves (SM groove "
    "width 5.0-5.1, fork thickness 4.8-4.9), tooth proportions (addendum / dedendum in modules, 20 deg pressure angle, "
    "total backlash per pair)", src="206A")
est("geom.engine.int.shift", {"drum_c": [-115.0, -100.0], "drum_r": 21.0, "drum_z": [-56.0, 40.0],
                              "drum_journal_d": 16.0, "fork_shaft_a": [-78.0, -42.0], "fork_shaft_b": [-105.0, -58.0],
                              "fork_shaft_d": 12.0, "groove_depth": 4.0, "fork_boss_r": 9.0, "fork_boss_h": 11.0,
                              "fork_arm_w": 8.0, "pin_d": 6.0, "cam_gear_z": [-66.0, -58.0], "cam_gear_r": 24.0,
                              "gearshift_shaft": [-86.0, -118.0], "gearshift_shaft_d": 14.0,
                              "gearshift_shaft_z": [-104.0, 73.0], "stopper_pivot": [-150.0, -118.0]},
    "mm", 12.0,
    "gearshift 212A: gearshift cam (drum) axis under the gearshift cover (geom.engine.gear_shift_cover centre (-120, -95), "
    "SM 3-13: cam driven gear removed under that cover), forks No.1/No.2 (output shifters) on the L95 shaft, No.3 "
    "(input 3rd-drive shifter) on the L75 shaft (PC lengths; shaft positions chosen so the No.3 pin passes the L95 "
    "shaft and every gear tip with >= 4 mm), drum groove depth, fork boss / arm / pin sizes, gearshift shaft through "
    "the case to the LH pedal spline, cam stopper lever (fork boss height 16 -> 11 2026-12-17: a 16 mm boss on the "
    "out4 collar reached into the 2nd driven gear's face band, kinematics check)", src="212A")
# ============================================================== oil pump / filter / strainer (engine-local)
est("geom.engine.int.oil_pump", {"module": 2.0, "idle_angle_deg": -60.0, "pump_angle_deg": -90.0, "body_od": 50.0,
                                 "body_z": [64.0, 78.0], "gear_t": 4.0, "filter_od": 56.0, "filter_h": 24.0,
                                 "filter_z0": 107.0, "strainer": [-40.0, -123.5], "strainer_size": [60.0, 8.0, 50.0],
                                 "idle_shaft_d": 10.0, "pump_shaft_d": 10.0},
    "mm", 4.0,
    "oil pump 170A behind the clutch (SM 3-14: idle gear + pump driven gear off with circlips, then the pump screws): "
    "gear train 20T on the primary driven gear -> 30T drive (idle) gear -> 15T pump driven gear (SM 7-30 ratio 1.633 = "
    "61/28 x 30/20 x 15/30), module (2.0: the 20T gear on the back of the primary driven gear must clear its "
    "28 mm spacer bore), directions of the idle and pump axes from the previous gear (deg from +x), "
    "trochoid pump body pocketed in the RH case face (strainer y -126 -> -123.5 2026-12-17: clear of the drain plug "
    "tip, kinematics check); oil filter 16510-37450 in the clutch-cover boss under the "
    "filter cap (geom.engine.oil_filter_cap), its inner end outboard of the crank's primary-drive nut; sump strainer 16520 (x, y centre and size)", src="170A")
# ============================================================== starter drive (engine-local, LH)
est("geom.engine.int.starter", {"module_clutch": 2.0, "idle2_small": 18, "idle2_big": 44, "module_idle2_big": 1.5,
                                "limiter_small": 12, "limiter_big": 50, "module_limiter_big": 1.0, "pinion": 10,
                                "idle_z": [-94.5, -79.5], "idle_planes": {"a": [-94.5, -85.0], "b": [-84.0, -79.5]},
                                "limiter_z": [-100.0, -79.5], "limiter_planes": {"b": [-84.0, -79.5], "c": [-100.0, -94.5]},
                                "pinion_z": [-100.0, -80.0], "idle_angle_pref_deg": 116.0,
                                "elbow_sign": 1, "clutch_body_r": 46.0, "rotor_r": 68.0, "rotor_hub_r": 22.0},
    "mm", 4.0,
    "starter drive 122A / 301A / 303A (SM 3-34): 73T starter clutch gear on the crank (PC) with an estimated module, "
    "idle gear No.2 (PC 'NT:18/..', second count truncated -> 44 E), torque limiter (two gears, E), starter pinion "
    "10T (E) on the motor axis geom.engine.starter; gear planes (a: 73T / 18T, b: 44T / 12T, c: 50T / pinion), elbow "
    "side of the gear chain and the preferred idle-gear direction (on the magneto-cover lobe axis, deg from +x); "
    "starter clutch body and generator rotor radii (303A rotor, 36 mm rotor bolt access plug in the cover)", src="122A")

meta = {"bike": "dr650se", "assembly": "engine_internals",
        "generated": "2026-12-17 by tools/asset-pipeline/params/dr650se/geom_engine_internals.py (task dr-engine-internals)",
        "frames": "engine-local mm from the crank (x fwd, y up, z right) or cylinder frame (w, s, z) as named per record",
        "conflicts": [
            {"keys": ["engine.crank.web_dia", "geom.engine.int.crank.web_r"],
             "issue": "engine_internals.json estimates a 150 +-10 web diameter ('typical 145-155'); the crank -> clutch "
                      "axis distance of the CGI fit (113.2) minus the 5th-drive gear tip leaves r 68 (d 136)",
             "chosen": "d 136 for the internals; the exterior keeps its r 80 crank chamber (clearance only)"},
            {"keys": ["geom.engine.cam_tunnel"],
             "issue": "exterior had the cam-chain tunnel on the LEFT; SM 3-14 + 120A put the cam drive on the RIGHT",
             "chosen": "RIGHT (geom_engine.py changed, exterior rebuilt)"},
            {"keys": ["engine.crank.web_to_web"],
             "issue": "SM 71.0 +-0.1 'width between webs' was read as the inner gap by the exterior (chamber z +-59.5)",
             "chosen": "outer width over both webs (SM 3-43 figure; 25 rod + 2 x 1 washers + side clearance inside)"},
        ]}
json.dump({"meta": meta, "params": R}, open(OUT, "w"), indent=1)
print(f"{OUT}: {len(R)} records")
