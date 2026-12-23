"""Generate params/dr650se/_geom_electrical.json: fitted geometry of the DR650SE electrical package (MODELING-PLAN
step 13, task dr-electrical-controls, 2026-12-17): FIG.310A battery, 312A electrical (starter relay, ignition coil,
plug caps, CDI, regulator/rectifier), 330A speedometer + pilot box, 333A headlamp, 334A turn signals, 339A rear
combination / license lamp, 350A wiring harness (lock set, steering lock, fuse box, switches, relays, horn).

    python3 tools/asset-pipeline/params/dr650se/geom_electrical.py

Rules (DATA-MODEL 4.6): every record is `estimated` (tol mandatory) or `derived` (formula + inputs).  Sourced keys
(lights.*, battery.*, fuse.*, rider.*, handlebar.*) stay the authorities; these records add the shape and the
mounting the sources do not print.  App frame, mm: +X forward, +Y up, +Z rider's right, rear axle x 0, ground y 0.

Sources
  CGI   research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png (2400 x 1500, right side), px -> app by
        the similarity of geom_frame.py (x = (u - 503) * 1.0954, y = 323.85 + (1088.4 - v) * 1.0954); read on 3-4x grid
        zooms: headlamp rim (u 1636-1640, v 395-500), front signal (u ~1520, v ~455), tail lamp red lens (u 196-262,
        v 458-525), rear signal lens (u 296-345, v 505-545), license bracket (u 128-265, v 580-630).
  DIAG  dr650se_suzukiusa_2027_019_diagonal_cgi.png (rear 3/4): tail lamp / rear signal / license plate bracket shapes.
  OM    owner's manual 2020 (cockpit p.23: speedometer left of centre, ignition switch right of it, pilot box further
        right; location of parts p.3-3: battery under the seat).
  SM    service manual 99500-42xxx DR650SE (wiring harness / cable routing pages 7-12, 7-13, 7-14; location of
        electrical components 6-3: CDI, turn-signal relay and side-stand relay under the seat behind the battery,
        starter relay + fuses at the battery, regulator/rectifier on the left frame behind the side cover, ignition
        coil under the fuel tank on the frame backbone, horn on the left of the front downtube).
  PC    SUZ-PC-M1-E24 FIG.310A / 312A / 330A / 333A / 334A / 339A / 350A drawings (which part bolts to which).
  M1    the built rolling chassis (build/dr650se.raw.glb): mount surfaces probed with common/obstacles.py (scratch
        probe.py): fork-cover ear hole, upper-bracket top plane, backbone underside, downtube / head-tube faces,
        seat-rail underside, battery-holder rear wall, stop-switch bracket, side-stand bracket face, starter terminal.
  E     engineering estimate (typical Suzuki component sizes, part-number patterns), tol given.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "_geom_electrical.json")
CGI = "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png"
DOCS = {"CGI": "CGI-2027-GY8-R", "DIAG": "CGI-2027-019-diagonal", "OM": "OM-2020 DR650S (owner's manual) p.23 / 3-3",
        "SM": "SM DR650SE (99500-42xxx) p.6-3 / 7-12 / 7-13 / 7-14", "M1": "derived (probe of build/dr650se.raw.glb)",
        "310A": "SUZ-PC-M1-E24 FIG.310A", "312A": "SUZ-PC-M1-E24 FIG.312A", "330A": "SUZ-PC-M1-E24 FIG.330A",
        "333A": "SUZ-PC-M1-E24 FIG.333A", "334A": "SUZ-PC-M1-E24 FIG.334A", "339A": "SUZ-PC-M1-E24 FIG.339A",
        "350A": "SUZ-PC-M1-E24 FIG.350A", "E": "none (engineering estimate)"}
R = {}


def px(u, v):
    return round((u - 503.0) * 1.0954, 1), round(323.85 + (1088.4 - v) * 1.0954, 1)


def est(key, value, tol, note, src="E", unit="mm", px_=None):
    s = {"doc": DOCS.get(src, src), "note": note}
    if src == "CGI":
        s["url"] = CGI
    if px_ is not None:
        s["px"] = px_
    R[key] = {"value": value, "unit": unit, "tag": "estimated", "tol": tol, "source": s, "verified": False}


def der(key, value, formula, inputs, unit="mm", note=None):
    R[key] = {"value": value, "unit": unit, "tag": "derived", "formula": formula, "inputs": inputs,
              "source": {"doc": "derived", "note": note or formula}, "verified": False}


# ===================================================================== mount surfaces on the built chassis (M1 probe)
der("geom.elec.mount.fork_cover_ear", {"hole": [1130.0, 1012.0], "hole_r": 4.2, "z_in": 91.35, "z_out": 94.35},
    "fork_cover ear (triple_clamp.fork_cover): hole at leg-frame (ear_x - 8 = 42, mid-height), plate z = +-(92.85 -+ 1.5)",
    ["geom.triple_clamp.fork_cover.ear", "chassis.steering_axis.direction"],
    note="probe: ear front-lower corner (1144.07, 1003.14, -91.35) = leg point + 50 nf - 15 axis -> hole (1130.0, 1012.0)")
der("geom.elec.mount.upper_bracket_top", {"v_top": 170.0, "x_sf_front": 56.6},
    "upper-bracket top plane in the steering frame (v along the axis from rig_steer)", ["chassis.head.bottom"],
    note="probe (1055.9, 1110.2) normal (-0.47, 0.88) = steering axis -> v 170.0; front face at x_sf 56.6")
der("geom.elec.mount.backbone_under", {"p": [908.49, 944.05, 0.0], "n": [0.42, -0.907, 0.0], "slope": 0.504,
                                       "half_w": 16.0},
    "backbone underside (probe at x 908.5 and 867.8: slope 0.504 = backbone direction)", ["geom.frame.backbone.front"])
der("geom.elec.mount.downtube_left", {"z_face": -18.93, "axis": [[1072.0, 975.0], [990.0, 760.0]]},
    "downtube left face (probe at y 870 / 845 / 830 / 820: z -18.89 .. -18.96)", ["geom.frame.downtube.top"])
der("geom.elec.mount.head_tube_left", {"z_face": -29.88}, "head-tube left face (probe y 904 - 960, OD 60)",
    ["geom.frame.head_tube.od"])
der("geom.elec.mount.seat_rail_left", {"under": [277.47, 851.43, -74.72], "z_out": -85.99, "od": 22.0},
    "left seat-rail underside / outer face at x 275 (probe)", ["geom.frame.seat_rail.front"])
der("geom.elec.mount.battery_holder_rear", {"x": 301.3, "y": [664.0, 711.2], "z": [-16.6, 77.6]},
    "battery-holder rear wall, rear face (probe: x 301.3 between y 664 and the lip edge 711.2)", ["geom.battery_holder.lip"])
der("geom.elec.mount.battery_envelope", {"x": [304.0, 456.0], "y": [666.5, 773.5], "z": [-13.9, 73.1]},
    "battery space of the frame package battery holder (frame_fittings: holder floor 666.5, fitting-plate underside "
    "773.5) = battery.length x battery.height x battery.width", ["battery.length", "battery.height", "battery.width"])
der("geom.elec.mount.stop_switch_bracket", {"outer_z": 136.5, "y": [378.3, 395.0], "x": 560.0},
    "stop-switch bracket outer (bent) face z 136.5 for y 378 - 395 (probe)", ["geom.stop_switch_bracket"])
der("geom.elec.mount.side_stand_bracket", {"z_face": -131.0, "x": [716.0, 737.0], "y": [290.0, 314.0]},
    "side-stand bracket outer face z -131 ahead of the stand lug (probe (725.1, 300.0, -131.0) normal -z)",
    ["geom.stand.pivot"])
der("geom.elec.mount.starter_terminal", {"p": [724.9, 617.3, 22.0]},
    "starting-motor top face at the terminal (probe (724.6, 617.3, 21.9) normal +y)", ["geom.engine.starter"])

der("geom.elec.mount.reflector_feet", {"l": {"c": [1175.0, 819.9], "z_out": -107.35, "z_in": -104.35},
                                      "r": {"c": [1175.0, 819.9], "z_out": 104.85, "z_in": 101.85}},
    "side-reflector bracket foot (fork_steering flat_bracket foot box 24 x 16 at (rl*0.35, -rl)): centre from the "
    "bracket bbox (x max 1189.4 - 14.4, y min 807.1 + 12.8), faces from the probe / bbox (L -107.35 / -104.35, "
    "R 104.85 / 101.85)", ["geom.triple_clamp.reflector_bracket"])
der("geom.elec.mount.pedal_anchor", {"p": [529.5, 354.2, 142.9]},
    "brake-pedal pivot-boss top (probe (528.96, 354.39, 142.65) / (530.79, 351.78, 143.41)): stop-switch spring hook",
    ["geom.pedal.pivot"])
# ===================================================================== 333A headlamp
est("geom.elec.headlamp", {"lens_front_x": 1246.0, "centre_y": 1026.0, "lens_wh": [150.0, 112.0], "lens_r": 18.0,
                           "lens_bulge": 8.0, "rim_x": 1232.0, "refl_back_x": 1170.0, "refl_wh": [120.0, 90.0],
                           "housing": {"x0": 1124.0, "x1": 1232.0, "rear_wh": [120.0, 100.0],
                                       "front_wh": [156.0, 124.0], "wall": 2.5},
                           "lug": {"boss_d": 18.0, "z_inner": 58.0}, "socket_cover": {"d": 74.0, "len": 22.0},
                           "ears": {"top": [1094.0, 0.0], "bottom": [[956.0, -50.0], [956.0, 50.0]], "size": 12.0}},
    20.0, "HEADLAMP ASSY 35100-12ED0 (H4 60/55 W): lens front x 1246 (lights.headlight x, CGI u 1636-1640), lens centre "
    "y 1026 (CGI rim v 395-500 -> 1077..962; lights.headlight y 1006 +-25 agrees); lens 150 x 112 (rim width in the "
    "CGI 105 px = 115 mm tall incl. rim, E); housing 35141-12ED0 lofted to a 120 x 100 back so it clears the fork "
    "tubes (|z| >= 71.4) and the fork-cover straps; side lugs reach the fork-cover ear inner faces (z +-91.35) through "
    "spacer + cushion (333A-13/14/15); unit held by 1 mounting screw (top, ref 5/4/6) + 2 adjusting screws (bottom, "
    "ref 8/9/3) as on Suzuki 333A drawings", src="CGI", px_=[[1636, 395], [1640, 500]])
# ===================================================================== 334A turn signals
est("geom.elec.turn_front", {"bracket": {"up": 30.0, "w": 20.0, "t": 3.0}, "stalk_d": 14.0, "thread_d": 9.8,
                             "lamp": {"c": [1104.0, 1044.0, 142.0], "size": [48.0, 40.0, 36.0], "lens_len": 12.0},
                             "stalk_root_z": 97.35},
    20.0, "front turn-signal lamp 35601-29E30 on a rubber stalk; BRACKET,FRONT RH/LH (35671/35681-32E00) on the "
    "fork-cover ear outer face sharing the upper headlamp bolt (333A-13), stalk 30 mm up the leg, M10 nut (ref 9) "
    "inboard.  Lamp centre CGI (u ~1520, v ~455 -> x 1114, y 1018 for the lens; z +-142 E from the 2027 front view "
    "proportions); lamp 48 x 40 x 36 + 12 lens (E)", src="CGI", px_=[1520, 455])
est("geom.elec.turn_rear", {"lamp": {"c": [-190.0, 940.0, 150.0], "size": [44.0, 40.0, 36.0], "lens_len": 12.0},
                            "stalk_root_z": 95.0, "fender_t": 3.0},
    20.0, "rear turn-signal lamp 35603-29E90: lens rear face x -227 (CGI u 296-345, v 505-545 -> x -227..-173, "
    "y 962..919), stalk into the rear fender side at z +-95 (rear fender 474A not modelled: the lamps float until "
    "bodywork step 12), M10 nut (ref 16) inboard of a 3 mm fender wall", src="CGI", px_=[[296, 505], [345, 545]])
# ===================================================================== 339A rear combination + license
est("geom.elec.tail", {"lens": {"x": [-336.0, -266.0], "y": [941.0, 1014.0], "w": 104.0},
                       "body": {"x": [-266.0, -211.0], "y_base": 935.0, "w": 96.0}, "screw_x": [-252.0, -236.0],
                       "fender_t": 3.0},
    15.0, "LAMP ASSY,TAIL 35710-32E01: red lens block x -336..-266, y 941..1014 (CGI u 196-262, v 458-525; "
    "lights.tail (-304, 983) +-15 agrees), black body tapering forward onto the rear fender to x -211 (u 310); "
    "width 104 (E, rear 3/4 CGI); 2 x screw 6x20 (ref 13) up through the fender with washers / spacers / cushions "
    "(refs 9-11)", src="CGI", px_=[[196, 458], [262, 525], [310, 520]])
est("geom.elec.license", {"bracket": {"top_y": 905.0, "x": [-330.0, -268.0], "plate_x": -405.0,
                                      "plate_y": [775.0, 880.0], "w": 180.0, "t": 2.5},
                          "lamp": {"c": [-398.0, 892.0, 0.0], "size": [32.0, 26.0, 70.0]}},
    25.0, "BRACKET,LICENSE PLATE 35927-00A10 under the rear-fender tail (CGI u 128-265, v 580-630 -> x -410..-260, "
    "y 880..826; rear 3/4 CGI: plate panel hanging down behind the muffler), license lamp 35910-32E00 on its top "
    "edge facing down onto the plate (E)", src="CGI", px_=[[128, 580], [265, 630]])
# ===================================================================== 330A meter + 350A lock set
est("geom.elec.meter", {"n_face_world": [-0.766, 0.643, 0.0], "speedo": {"face_c": [1040.0, 1200.0, -30.0],
                                                                         "case_d": 92.0, "bezel_d": 98.0,
                                                                         "depth": 62.0},
                        "plate": {"t": 3.0, "z": [-78.0, 104.0], "u": [-42.0, 34.0]},
                        "ignition": {"z": 40.0, "u": -12.0, "body_d": 38.0, "bezel_d": 44.0, "len": 55.0},
                        "pilot": {"z": 86.0, "u": 6.0, "size": [38.0, 26.0, 18.0]},
                        "feet": {"x_sf": 46.0, "z": 38.0, "cushion": [20.0, 8.0], "w": 22.0}},
    20.0, "SPEEDOMETER 34120-32E20 (case ~92 + bezel), ignition switch (LOCK SET 37000-04832) and pilot-lamp box "
    "36380-32E10 on BRACKET,METER 34950-32E10: OM cockpit order speedometer (left of centre), ignition (right), pilot "
    "box (far right); face tilted 40 deg up-rear toward the rider (E, CGI meter outline above the headlamp cover); "
    "bracket rubber-mounted (CUSHION 34167 x 2, BOLT 01550-0612A x 2) on the upper-bracket top plane in front of the "
    "handlebar holders; speedometer on 3 studs with cushions 34189 + M6 nuts (330A-8/9); ignition switch fixed by "
    "2 x BOLT 8x20 (350A-16) from below; pilot box on its holder (ref 25) with screw 6x25 + spacers (refs 26-28)",
    src="OM")
# ===================================================================== 350A frame-side
est("geom.elec.steering_lock", {"c": [1100.0, 925.0], "d": 24.0, "len": 32.0},
    30.0, "LOCK ASSY,STEERING 37100-04F10 in the left side of the steering head above the lower bracket (SM 7-12 "
    "view; frame boss not modelled by the frame package: the lock seats on the head-tube surface)", src="SM")
est("geom.elec.horn", {"tab_y": 815.0, "tab_z": [-17.9, -48.0], "tab_w": 20.0, "t": 3.0, "drop": 35.0,
                       "horn": {"d": 70.0, "depth": 28.0, "z": -62.0}},
    25.0, "HORN ASSY 38500-32E00 on the left of the front downtube below the steering head (SM 7-13 / 6-3), "
    "bracket bolted with 01550-0612A (350A-25) to a welded frame tab (not modelled by the frame package: frame_tab_horn)",
    src="SM")
est("geom.elec.coil", {"x_mid": 905.0, "bracket": {"len": 66.0, "t": 3.0, "flange_drop": 40.0},
                       "body": [62.0, 48.0, 44.0], "gap_top": 9.0, "tower": {"d": 15.0, "len": 14.0},
                       "cord_seal": {"od": 20.0, "len": 12.0}},
    25.0, "COIL ASSY,IGNITION 33410-32E00 (one coil, two HT outputs for the twin plugs) under the fuel tank on the "
    "frame backbone, BRACKET 33416-32E00 on the backbone underside (2 x screw 02142-0610A), coil on the bracket "
    "flanges (2 x screw 02142-0625A) (SM 7-14 HT routing to both plugs)", src="SM")
est("geom.elec.plug_cap", {"t_lo": 12.0, "t_body": 39.0, "od": 20.0, "bore": 15.5, "bore_top": 35.4,
                           "neck": {"od": 12.0, "t1": 72.0},
                           "elbow": {"od": 12.0, "len": 20.0, "lateral": 1.0, "up": 0.6},
                           "seal": {"od": 21.0, "id": 12.0, "t": [52.0, 58.0]}},
    3.0, "CAP,SPARK PLUG 33510-43010: rubber boot down the plug well over the insulator (spark_plug_l/r seat + axis "
    "from the engine package; std-part plug envelope: hex top t 9.5, insulator ribs r 7.2, terminal top t 35.5), "
    "body od 20 / bore 15.5 from just above the hex (t 12) to t 39 inside the 21.8 mm M2 well; od 12 HT neck up "
    "the axis to t 72 (clears the M2 cam-housing bolt head that sits 7.2 mm from the right plug axis at t 45) then "
    "a 20 mm elbow outboard / up; SEAL,SPARK PLUG 33541-47D00 as a grommet round the neck below the well mouth "
    "(t 52-58, under the elbow) (E, SM 7 plug-well layout)")
est("geom.elec.battery", {"plus": [444.0, 60.0], "minus": [316.0, 60.0], "terminal": [12.0, 12.0, 10.0],
                          "cap": {"d": 22.0, "h": 18.0}},
    10.0, "YTX9-BS terminals at both ends of the right long side (E, Yuasa drawing); CAP,BATTERY PLUS TERMINAL "
    "33624-32E00 over the + terminal", src="310A")
est("geom.elec.rear_wall", {"relay": {"z": [-120.0, -78.0], "y": [684.0, 724.0], "depth": 28.0},
                            "cover_wall": 2.0, "bracket_t": 2.0,
                            "fuse_box": {"z": [64.0, 98.0], "y": [670.0, 716.0], "depth": 20.0}},
    20.0, "RELAY ASSY,STARTING MOTOR 31800-26E00 (main fuse 30 A + spare inside) in its rubber cover on BRACKET "
    "31890-32E00, estimated left offset to clear the bottomed tyre, fuse box 36740-32E00 on the battery-holder rear wall (SM 7-12 battery area)",
    src="SM")
est("geom.elec.under_seat", {"cdi": {"c": [232.0, 846.0, 0.0], "size": [100.0, 22.0, 64.0]},
                             "turn_relay": {"c": [157.0, 852.0, -30.0], "size": [30.0, 30.0, 26.0]},
                             "interlock_relay": {"c": [157.0, 852.0, 26.0], "size": [30.0, 30.0, 26.0]},
                             "tray_y": 835.0},
    30.0, "CDI UNIT 32900-32E10, turn-signal relay 38610-26E01 and side-stand / starter interlock relay 38740-24X50 "
    "under the seat behind the battery (SM 6-3); their real mount is the rear-fender front tray 474A-1 (bodywork "
    "step 12, not modelled): declared float exceptions", src="SM")
est("geom.elec.regulator", {"c": [275.0, 815.0], "size": [64.0, 56.0, 20.0], "fins": {"n": 6, "h": 8.0, "t": 2.5},
                            "tab": {"z": [-84.0, -81.0], "x": [243.0, 307.0], "y_bottom": 784.0}},
    25.0, "RECTIFIER ASSY 32800-32E00 (regulator/rectifier) on the left frame between seat rail and battery, behind "
    "the left frame cover, fins outboard (SM 7-13); the welded frame tab is not modelled by the frame package "
    "(frame_tab_regulator)", src="SM")
est("geom.elec.stop_switch", {"c": [560.0, 400.0], "d": 16.0, "len": 40.0, "spring_d": 5.0, "plunger": 5.0, "spring_len": 5.0},
    10.0, "SWITCH ASSY,STOP LAMP 37740-32E00 (rear brake) on the frame stop-switch bracket (401A-12), spring "
    "09443-06016 down to the brake-pedal arm (SM 7-13)", src="SM")
est("geom.elec.side_stand_switch", {"x": [716.5, 736.5], "y": [290.0, 314.0], "depth": 16.0},
    10.0, "SWITCH ASSY,SIDE STAND 37840-44X50 on the side-stand bracket ahead of the stand lug, 2 x screw "
    "02112-0616B (SM 7-13)", src="SM")
est("geom.elec.reflector_front", {"size": [16.0, 40.0, 4.0], "stud_d": 5.0, "offset_sf": -11.5, "centre_sf": -22.0},
    5.0, "REFLEX REFLECTOR ASSY,FR SIDE 35950-14A11 on the M1 side-reflector bracket foot (outer face), M5 stud + "
    "lock washer + nut inboard; stud at the rear edge of the foot, reflector 40 x 16 behind it: the inner tube / fork "
    "boot fill the foot outboard space from nf -9.6 forward (probe); the inboard nut + lock washer cannot be placed "
    "(inner tube) (E)")
# ===================================================================== harness trunk (runtime: named waypoints)
WP = {
    "headlamp_connectors": [1140.0, 1030.0, 0.0], "steering_head_front": [1090.0, 1058.0, -22.0],
    "head_tube_left": [1058.0, 1012.0, -40.0], "backbone_left_front": [1000.0, 990.0, -26.0],
    "backbone_left_mid": [860.0, 922.0, -26.0], "backbone_left_rear": [700.0, 858.0, -34.0],
    "spar_junction_left": [620.0, 836.0, -40.0], "airbox_top": [520.0, 832.0, -20.0],
    "battery_top_left": [400.0, 790.0, -12.0], "relay_area": [284.0, 725.0, -99.0],
    "under_seat_tray": [220.0, 866.0, 0.0], "rear_fender_front": [0.0, 905.0, 0.0], "tail_lamp": [-205.0, 928.0, 0.0]}
BR = {
    "handlebar_switch_l": ["steering_head_front", [1078.0, 1088.0, -50.0], [940.0, 1122.0, -170.0], [890.0, 1144.0, -257.0]],
    "handlebar_switch_r": ["steering_head_front", [1078.0, 1088.0, 50.0], [940.0, 1122.0, 170.0], [890.0, 1144.0, 249.0]],
    "meter_ignition": ["steering_head_front", [1085.0, 1130.0, 10.0], [1080.0, 1150.0, 40.0]],
    "turn_front_l": ["headlamp_connectors", [1110.0, 1026.0, -84.0]],
    "turn_front_r": ["headlamp_connectors", [1110.0, 1026.0, 84.0]],
    "horn": ["head_tube_left", [1020.0, 880.0, -30.0], [1000.0, 815.0, -45.0]],
    "ignition_coil": ["backbone_left_mid", [905.0, 905.0, -24.0]],
    "ht_cord_l": ["coil_tower_l", [900.0, 800.0, -70.0], "plug_cap_l"],
    "ht_cord_r": ["coil_tower_r", [880.0, 800.0, 80.0], "plug_cap_r"],
    "generator_gear_position": ["spar_junction_left", [640.0, 640.0, -90.0], [700.0, 560.0, -100.0]],
    "side_stand_switch": ["spar_junction_left", [600.0, 420.0, -125.0], [726.5, 318.0, -139.0]],
    "rear_brake_switch": ["relay_area", [480.0, 600.0, 110.0], [560.0, 424.0, 144.5]],
    "starter_motor_lead": ["relay_area", [520.0, 700.0, 20.0], [724.9, 640.0, 22.0]],
    "battery_plus": ["relay_area", [444.0, 796.0, 60.0]], "battery_minus": ["relay_area", [316.0, 790.0, 60.0]],
    "regulator": ["relay_area", [275.0, 790.0, -60.0]], "cdi_relays": ["under_seat_tray", [232.0, 860.0, 0.0]],
    "turn_rear_l": ["tail_lamp", [-190.0, 920.0, -95.0]], "turn_rear_r": ["tail_lamp", [-190.0, 920.0, 95.0]],
    "license_lamp": ["tail_lamp", [-398.0, 905.0, 0.0]]}
est("geom.elec.harness", {"trunk": WP, "trunkOrder": list(WP), "branches": BR, "bundleDia": 16.0},
    20.0, "WIRING HARNESS 36610-32E30 trunk + branches as named waypoints (SM 7-12 / 7-13 routing: headlamp "
    "connectors inside the housing -> left of the steering head -> along the left of the backbone -> over the battery "
    "-> starter relay / fuse box -> under the seat (CDI, relays) -> along the rear fender to the tail lamp; branches to "
    "the handlebar switches, meter + ignition, front signals, horn, coil, generator, side-stand / rear-brake switches, "
    "starter motor, battery, regulator, rear signals, license lamp).  Runtime: swept by the cables agent.", src="SM")
meta = {"generated": "geom_electrical.py", "task": "dr-electrical-controls", "date": "2026-12-17",
        "frames": "app mm (+X fwd, +Y up, +Z right; rear axle x 0, ground y 0)",
        "flags": [
            "frame package: battery_cushions (401A-26) sit 8 mm inside the battery space (holder floor 666.5, "
            "cushion top 674.5, fitting-plate underside 773.5 = 107 mm battery): battery modelled in the holder space, "
            "the overlap is declared and reported",
            "fork_steering package: one ear per fork cover -> 2 of the 4 headlamp bolts (333A-13) have a seat; the "
            "other 2 (lower mounts) are not modelled",
            "no frame tabs for horn, regulator, steering-lock boss: frame_tab_* nodes added here (part of FRAME 401A-1)",
            "upper-bracket tapped holes for the meter bracket bolts are not modelled in M1: declared thread allowance",
            "rear fender (474A) / headlamp cover (451A) / seat not modelled yet: rear lamps, license bracket, CDI and "
            "relays have no mounting partner (float exceptions until bodywork step 12)"]}
json.dump({"meta": meta, "params": R}, open(OUT, "w"), indent=1)
print(f"{OUT}: {len(R)} records")
