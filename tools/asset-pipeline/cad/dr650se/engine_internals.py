"""DR650SE engine internals (CAD step of MODELING-PLAN 5.2 step 8).

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/engine_internals.py [out_dir] [--bindings]

Catalogue: M1 2021 FIG.120A CRANKSHAFT, 122A STARTER CLUTCH, 124A CRANK BALANCER, 126A CAMSHAFT/VALVE, 127A CAM CHAIN,
170A OIL PUMP (internal rows), 201A CLUTCH, 206A TRANSMISSION (r1-r31), 212A GEAR SHIFTING (r1-r27), 303A MAGNETO,
plus the internal rows the exterior package left open (103A guides / snap rings, 108A jets).  1996-2021 head
(11100-32E22); the 2022+ head 11100-32E30 stays unresolved (no fiche in hand).
Geometry: params/dr650se (engine.json, service-data derived keys) + _geom_engine_internals.json (written by
params/dr650se/geom_engine_internals.py); the layout maths is cad/lib/engine_internals_layout.py, the shapes
cad/lib/engine_internals_build.py.  This file maps nodes to catalogue items, materials, explode vectors and the
hardware sizes the catalogue name does not print (Suzuki part-number pattern decodes: estimated + tol).
"""
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                         # tools/asset-pipeline/cad
sys.path.insert(0, HERE)
from engine_internals_keys import KEYS                            # noqa: E402
from lib.engine_internals_build import build                      # noqa: E402
from lib.front_wheel_build import REPO                            # noqa: E402

CK, SC, BA, CA, CC, OP, CL, TR, GS, MG = (
    "a_120a_crankshaft__r", "a_122a_starter_clutch__r", "a_124a_crank_balancer__r", "a_126a_camshaft_valve__r",
    "a_127a_cam_chain__r", "a_170a_oil_pump__r", "a_201a_clutch__r", "a_206a_transmission__r",
    "a_212a_gear_shifting__r", "a_303a_magneto__r")
H, CY, CS_, CV = "a_103a_cylinder_head__r", "a_107a_cylinder__r", "a_108a_crankcase__r", "a_112a_crankcase_cover__r"

ITEMS = {
    # 120A crank train + piston
    "connrod": CK + "2", "crank_pin": CK + "3", "bearing_120a": CK + "4", "washer_37x55x1_120a": CK + "5",
    "crankshaft_r": CK + "6", "crankshaft_l": CK + "7", "bearing_120a_r8": CK + "8", "bearing_120a_r9": CK + "9",
    "plate_r": CK + "11", "screw_120a": CK + "12", "crankshaft_bearing_nut_l": CK + "13",
    "primary_drive_gear": CK + "14", "nut_09140_20013_120a": CK + "15", "washer_09164_20003_120a": CK + "16",
    "key_120a": CK + "17", "piston_120a": CK + "18", "piston_ring_120a": CK + "19", "piston_pin": CK + "20",
    "circlip_09381_23003_120a_1": CK + "21", "circlip_09381_23003_120a_2": CK + "21",
    # 122A starter drive
    "starter_idle_gear_limiter": SC + "1", "starter_idle_no_2_nt": SC + "2",
    "limiter_gear_shaft_bush_1": SC + "3", "limiter_gear_shaft_bush_2": SC + "3", "pin_09202_12002_122a": SC + "4",
    "washer_122a_1": SC + "5", "washer_122a_2": SC + "5", "starter_clutch": SC + "6", "starter_clutch_gear": SC + "6",
    "bearing_122a": SC + "7", "bolt_hex_m8x20_122a": SC + "8", "starter_idle_shaft_122a": SC + "2",
    # 124A balancer
    "crank_balancer": BA + "1", "bearing_124a": BA + "2", "bearing_124a_r3": BA + "3", "crk_bal_driven_gear": BA + "4",
    "crk_bal_driven_gr_inner": BA + "5", "washer_09164_38003_124a": BA + "6", "washer_124a": BA + "7",
    "clip_124a": BA + "10", "key_124a": BA + "11",
    **{f"spring_124a_{k}": BA + "8" for k in range(1, 7)}, **{f"pin_m4p5x9p5_124a_{k}": BA + "9" for k in range(1, 4)},
    # 126A camshaft / valves
    "camshaft": CA + "1", "cam_shaft_sprocket_l": CA + "2", "pin_m5x8_126a": CA + "3", "sprocket_washer_l": CA + "4",
    "bolt_hex_m6x10p5_126a": CA + "5", "c_ring": CA + "6", "valve_rocker_in_arm": CA + "7",
    "tappet_adjusting_screw_126a_1": CA + "8", "tappet_adjusting_screw_126a_2": CA + "8",
    "adjusting_screw_nut_126a_1": CA + "9", "adjusting_screw_nut_126a_2": CA + "9", "valve_rocker_ex_arm": CA + "10",
    "tappet_adjusting_screw_126a_r11_1": CA + "11", "tappet_adjusting_screw_126a_r11_2": CA + "11",
    "adjusting_screw_nut_126a_r12_1": CA + "12", "adjusting_screw_nut_126a_r12_2": CA + "12",
    "valve_rocker_arm_in_shaft": CA + "13", "valve_rocker_arm_ex_shaft": CA + "14",
    "washer_12p7x18p1x0p2_126a_1": CA + "15", "washer_12p7x18p1x0p2_126a_2": CA + "15",
    "intake_valve_1": CA + "16", "intake_valve_2": CA + "16", "exhaust_valve_1": CA + "17", "exhaust_valve_2": CA + "17",
    **{f"valve_spring_{k}": CA + "18" for k in range(1, 5)}, **{f"valve_spring_retainer_{k}": CA + "19" for k in range(1, 5)},
    **{f"valve_cotter_{k}": CA + "20" for k in range(1, 9)}, **{f"valve_spring_seat_{k}": CA + "21" for k in range(1, 5)},
    **{f"oil_seal_5p5x11x8p2_126a_{k}": CA + "22" for k in range(1, 5)},
    **{f"guide_valve_{k}": H + "5" for k in range(1, 5)}, **{f"snap_ring_10x85_103a_{k}": H + "2" for k in range(1, 5)},
    # 127A cam chain
    "cam_shaft_drive_chain": CC + "1", "cam_chain_guide": CC + "2", "cam_chain_tensioner": CC + "3",
    "cam_chain_tensioner_bolt": CC + "4", "tensioner_adjuster": CC + "6", "bolt_127a": CC + "8",
    # 170A oil pump (internal rows)
    "engine_oil_pump": OP + "1", "pump_shaft_170a": OP + "1", "engine_oil_pump_driven_nt": OP + "2",
    "pin_m4x15p8_170a": OP + "3", "shim_170a": OP + "4", "circlip_170a": OP + "5", "screw_170a": OP + "6",
    "oil_pump_drive_gear": OP + "7", "engine_oil_pump_drive_gear": OP + "8", "circlip_170a_r9_1": OP + "9",
    "circlip_170a_r9_2": OP + "9", "engine_oil_strainer": OP + "10", "engine_oil_filter": OP + "13",
    "spring_170a": OP + "17",
    # 201A clutch
    "primary_driven_nt_6_gear": CL + "1", "washer_22x32x3_201a": CL + "2", "primary_driven_gear_spacer": CL + "3",
    "clutch_sleeve_hub": CL + "4", "nut_09140_20001_201a": CL + "5", "washer_09164_20002_201a": CL + "6",
    "washer_20p2x44x1_201a": CL + "7", "washer_22x44x2_201a": CL + "8",
    **{f"clutch_drive_plate_201a_{k}": CL + "9" for k in range(1, 8)}, "clutch_drive_plate_201a_r10": CL + "10",
    **{f"clutch_driven_no_1_t_1_{k}": CL + "11" for k in range(1, 8)}, "wave_washer_seat": CL + "12",
    "wave_washer_stopper_ring": CL + "13", "washer_117x132p5x1p2_201a": CL + "14", "driven_no_2_plate": CL + "15",
    "clutch_pressure_disk": CL + "16", **{f"spring_201a_{k}": CL + "17" for k in range(1, 5)},
    "bolt_hex_m6x16_201a": CL + "18", "clutch_release_rack": CL + "19", "bearing_201a": CL + "20",
    "clutch_release_pinion": CL + "21", "oil_seal_10x17x5_201a": CL + "22", "bearing_201a_r25": CL + "25",
    # 206A transmission (r1-r31; sprocket / chain r32-r37 belong to the drivetrain package)
    "cntr_shaft": TR + "1", "p_2_nd_drive_gear": TR + "2", "p_3_rd_drive_gear": TR + "3", "p_4_th_drive_gear": TR + "4",
    "bush_206a": TR + "5", "p_5_th_drive_gear": TR + "6", "washer_25p1x31x1_206a": TR + "7", "shim_206a": TR + "8",
    "circlip_09380_25003_206a": TR + "9", "bearing_206a": TR + "10", "bearing_206a_r11": TR + "11",
    "cntr_shaft_bearing_retainer": TR + "12", "drive_shaft_oil_seal_retainer": TR + "13", "bolt_206a": TR + "14",
    "drive_shaft": TR + "15", "p_1_st_driven_gear": TR + "16", "bush_206a_r17": TR + "17", "shim_206a_r18_1": TR + "18",
    "shim_206a_r18_2": TR + "18", "p_2_nd_driven_gear": TR + "19", "bush_206a_r20": TR + "20",
    "circlip_09380_25003_206a_r21": TR + "21", "p_3_rd_driven_gear": TR + "22", "driven_gear_bush": TR + "23",
    "washer_25p1x37x2p5_206a": TR + "24", "washer_25p1x41x1p5_206a": TR + "25", "washer_25p5x35x1_206a": TR + "26",
    "p_4_th_driven_gear": TR + "27", "p_5_th_driven_gear": TR + "28", "bearing_206a_r29": TR + "29",
    "bearing_206a_r30": TR + "30", "oil_seal_25x44x7_206a": TR + "31",
    # 212A gear shifting (r1-r27; pedal r28-r30 = controls package, gear-position switch r31-r34 below)
    "gear_shift_no_1_fork": GS + "1", "gear_shift_no_2_fork": GS + "2", "gear_shift_no_3_fork": GS + "3",
    "gear_shift_fork_shaft_212a": GS + "4", "gear_shift_fork_shaft_212a_r5": GS + "5", "gear_shifting_cam": GS + "6",
    "gear_shift_cam_driven_nt": GS + "7", "gear_shift_no_1_pawl": GS + "8", "gear_shift_no_2_pawl": GS + "9",
    "pin_m5x8_212a_1": GS + "10", "pin_m5x8_212a_2": GS + "10", "spring_212a_1": GS + "11", "spring_212a_2": GS + "11",
    "gear_shift_pole_lifter": GS + "12", "screw_m6x12_212a": GS + "13", "cam_guide": GS + "14",
    "screw_m6x12_212a_r15": GS + "15", "stopper": GS + "16", "bolt_hex_m6x14p6_212a": GS + "17", "washer_212a": GS + "18",
    "spring_212a_r19": GS + "19", "gear_shift_cam_stopper_plate": GS + "20", "pin_212a": GS + "21",
    "gear_shift_shaft": GS + "22", "spring_212a_r23": GS + "23", "gear_shift_arm_stopper": GS + "24",
    "oil_seal_10x17x5_212a": GS + "25", "washer_212a_r26": GS + "26", "circlip_212a": GS + "27",
    # 303A magneto
    "stator": MG + "1", "rotor": MG + "2", "bolt_303a": MG + "3", "bolt_hex_m14x43_303a": MG + "4", "bolt_303a_r5": MG + "5",
    "key_303a": MG + "6", "magneto_lead_clamp": MG + "7",
    # 108A jets
    "oil_gallery_jet": CS_ + "5", "piston_cooling_jet": CS_ + "6",
}

MAT = {}                    # the build names src/core/materials.js materials directly (steel, darkSteel, brass, ...)

# explode (app frame, metres; delay s): sub-assemblies leave along their natural service direction
_AX = (math.sin(math.radians(16.0)), math.cos(math.radians(16.0)))      # cylinder axis in the app frame (tilt 16)


def _ax(d):
    return (round(_AX[0] * d, 4), round(_AX[1] * d, 4), 0.0)


EXPLODE_RULES = [
    (r"^(camshaft|cam_shaft_sprocket|sprocket_washer|bolt_hex_m6x10p5|pin_m5x8_126a|c_ring)", _ax(0.34), 0.30),
    (r"^(valve_rocker|tappet_adjusting|adjusting_screw_nut|washer_12p7)", _ax(0.40), 0.35),
    (r"^(valve_spring|valve_cotter|oil_seal_5p5|snap_ring_10x85|guide_valve)", _ax(0.28), 0.45),
    (r"^(intake_valve|exhaust_valve)", _ax(0.20), 0.55),
    (r"^(piston|circlip_09381)", _ax(0.17), 0.60),
    (r"^connrod", _ax(0.07), 0.65),
    (r"^(cam_shaft_drive_chain|cam_chain|tensioner_adjuster|bolt_127a)", (0.0, 0.12, 0.16), 0.50),
    (r"^(rotor|bolt_hex_m14x43|key_303a|starter_clutch|bolt_hex_m8x20_122a|bearing_122a)", (0.0, 0.0, -0.26), 0.40),
    (r"^(stator|bolt_303a|magneto_lead)", (0.0, 0.0, -0.34), 0.35),
    (r"^(starter_idle|limiter_gear|pin_09202|washer_122a)", (0.0, 0.10, -0.22), 0.45),
    (r"^(clutch_release|bearing_201a|oil_seal_10x17x5_201a)", (0.0, 0.0, 0.42), 0.25),
    (r"^(clutch_pressure|spring_201a|bolt_hex_m6x16_201a)", (0.0, 0.0, 0.36), 0.30),
    (r"^(clutch_drive_plate|clutch_driven|driven_no_2|wave_washer|washer_117x132)", (0.0, 0.0, 0.30), 0.35),
    (r"^(clutch_sleeve|nut_09140_20001|washer_09164_20002|washer_20p2x44)", (0.0, 0.0, 0.26), 0.40),
    (r"^(primary_driven|washer_22x)", (0.0, 0.0, 0.20), 0.45),
    (r"^(primary_drive_gear|key_120a|nut_09140_20013|washer_09164_20003)", (0.0, 0.0, 0.16), 0.45),
    (r"^(oil_pump_drive_gear|engine_oil_pump|circlip_170a|pin_m4x15p8|shim_170a|screw_170a|pump_shaft)",
     (0.0, -0.05, 0.22), 0.45),
    (r"^(engine_oil_strainer|engine_oil_filter|spring_170a)", (0.10, -0.05, 0.25), 0.40),
    (r"^(crank_balancer|crk_bal|spring_124a|pin_m4p5|washer_09164_38003|washer_124a|clip_124a|key_124a|bearing_124a)",
     (0.18, -0.02, 0.0), 0.55),
    (r"^(gear_shift|gear_shifting|cam_guide|stopper|screw_m6x12|bolt_hex_m6x14p6|washer_212a|spring_212a|pin_212a|"
     r"pin_m5x8_212a|oil_seal_10x17x5_212a|circlip_212a)", (-0.06, -0.24, 0.0), 0.50),
    (r"^(cntr_shaft|p_[2-5]_.._drive|bush_206a$|washer_25p1x31|shim_206a$|circlip_09380_25003_206a$|bearing_206a$|"
     r"bearing_206a_r11)", (-0.02, -0.12, 0.0), 0.60),
    (r"^(drive_shaft|p_._.._driven|bush_206a_r|driven_gear_bush|shim_206a_r18|circlip_09380_25003_206a_r21|washer_25|"
     r"bearing_206a_r29|bearing_206a_r30|oil_seal_25x44|bolt_206a)", (-0.18, -0.16, 0.0), 0.60),
    (r"^(crankshaft|crank_pin|bearing_120a|washer_37x55|plate_r|screw_120a)", (0.0, -0.06, 0.0), 0.75),
    (r"^(oil_gallery_jet|piston_cooling_jet)", (0.0, 0.0, 0.0), 0.0),
]


def explode_of(node):
    for pat, v, d in EXPLODE_RULES:
        if re.match(pat, node):
            return (v, d)
    return ((0.0, 0.0, 0.0), 0.6)


def _sz(kind, d, L, pitch, why, tol=0.0):
    return ({"kind": kind, "d": d, "L": L, "pitch": pitch}, "estimated", tol, why)


STD = {
    CK + "12": _sz("screw", 5.0, 8.0, 0.8, "02112-0508A: Suzuki 02112-ddLL pan screw, d 05, L 08 (bearing plate RH)"),
    CC + "8": _sz("bolt-flange", 6.0, 25.0, 1.0, "07130-0625A: Suzuki 0713x-ddLL flange bolt, d 06, L 25 (adjuster)"),
    TR + "14": _sz("bolt-flange", 8.0, 16.0, 1.25, "01500-0816A: Suzuki 01500-ddLL flange bolt, d 08, L 16 (retainers)"),
    OP + "6": _sz("screw", 6.0, 25.0, 1.0, "02112-0625A: Suzuki 02112-ddLL pan screw, d 06, L 25 (pump body)"),
    MG + "3": _sz("bolt-flange", 5.0, 10.0, 0.8, "07130-0510A: Suzuki 0713x-ddLL flange bolt, d 05, L 10 (lead clamp)"),
    MG + "5": _sz("bolt-hex", 6.0, 30.0, 1.0, "07130-0630A: Suzuki 0713x-ddLL bolt, d 06, L 30 (stator); plain hex head "
                  "(not flanged) so the 3 heads fit the stator ring between the starter-clutch bolt heads and the magnets"),
    CL + "20": ({"kind": "bearing-ball", "designation": "6200"}, "estimated", 1.0,
                "08150-62007 BEARING (size not printed): read as a 6200 ball bearing (10x30x9) from the 0815x-62xxx "
                "Suzuki ISO-bearing pattern and the 10 mm release-rack journal; tol 1 mm on OD / width"),
}

CONSUMABLE = "consumable seal / gasket / O-ring: a sheet or ring between castings, not a shape at this LOD"
NOT_MODELLED = {
    CK + "10": "OIL SEAL (16X30X6): its location is not shown on any service-manual figure in hand (no 16 mm shaft "
               "exits the cases: gearshift shaft 10, release pinion 10, output 25, crank 40+) - left open",
    CC + "5": CONSUMABLE, CC + "7": CONSUMABLE,
    H + "3": "PIN (6.2X8X11) of the cylinder-head assembly: plug/dowel inside the head casting (componentOf r1), "
             "not separately locatable from the fiche",
    H + "7": "dowel pin between cylinder and head: sits in the gasket face (invisible, no kinematic role)",
    CY + "5": "dowel pin between case and cylinder: sits in the gasket face (invisible, no kinematic role)",
    CS_ + "7": "BOLT (6X12) holding the crankcase oil separator: separator position not in the SM figures - left open",
    CS_ + "8": "SEPARATOR,CRANKCASE OIL: shape / position not in the SM figures - left open",
    CS_ + "9": "SCREW 02112-0612A of the oil separator / plate: position not in the SM figures - left open",
    CV + "4": "dowel pins in the clutch-cover joint face (invisible, no kinematic role)",
    CV + "14": "dowel pin in the magneto-cover joint face (invisible, no kinematic role)",
    CV + "24": "dowel pins in the gear-shift-cover joint face (invisible, no kinematic role)",
    CV + "28": "BEARING (12X28X8) in the clutch cover: the release-pinion journal bearing; the pinion is modelled "
               "with its seal (201A r22) and needle bearing (201A r25) - the cover-side bearing is left open (position "
               "along the pinion not known)",
    CV + "29": "CIRCLIP of the cover-side bearing (112A r28) - left open with it",
    GS + "31": "gear-position switch base: electrical package (MODELING-PLAN step 10)",
    GS + "32": "gear-position switch bolts: electrical package (MODELING-PLAN step 10)",
    GS + "33": "gear-position switch contact pin: electrical package (MODELING-PLAN step 10)",
    GS + "34": "gear-position switch contact spring: electrical package (MODELING-PLAN step 10)",
}
for _it in (H + "6", H + "13", H + "17", H + "19", H + "22", H + "26", CY + "4", CS_ + "10", CS_ + "11", CS_ + "13",
            CV + "3", CV + "9", CV + "11", CV + "13", CV + "17", CV + "19", CV + "23", OP + "14", OP + "16"):
    NOT_MODELLED[_it] = CONSUMABLE

ALIASES = {
    CK + "1": (CK + "1", CK + "6", "CRANKSHAFT SET: set row - its pieces (r2-r7) are bound through their own rows; "
               "the RH half carries the set's identity"),
}

QTY_NOTE = {
    SC + "6": "CLUTCH SET,STARTER (NT:73): one unit modelled as two nodes - the one-way clutch body on the rotor "
              "(rig_crank) and the 73T starter clutch gear on its needle bearing (free, static at idle)",
    SC + "2": "GEAR,STARTER IDLE NO.2 + its shaft (shaft has no own row; modelled as a second node)",
    OP + "1": "PUMP ASSY: pump body + its through-shaft (no own row; modelled as a second node so it can spin)",
}

CFG = {
    "bike": "dr650se", "maker": "suzuki", "assembly": "engine_internals", "roles": {},
    "keys": KEYS, "items": ITEMS, "mat": MAT, "explode": {n: explode_of(n) for n in ITEMS}, "std": STD,
    "notModelled": NOT_MODELLED,
    "aliases": {k: {"aliasOf": v[1], "reason": v[2]} for k, v in ALIASES.items()},
}


def write_bindings(man, path):
    """bindings/dr650se.json: lock the engine-internals entries to the nodes of this manifest (re-read right before
    writing - other packages edit it too)."""
    recs = {r["node"]: r for r in man["parts"] + man["groups"]}
    by_item = {}
    for node, it in ITEMS.items():
        if node in recs:
            by_item.setdefault(it, []).append(node)
    missing = [n for n in ITEMS if n not in recs]
    data = json.load(open(path))
    for it, nodes in by_item.items():
        r0 = recs[nodes[0]]
        b = {"modelled": r0.get("modelled") or "hidden"}
        if "instances" in r0:
            b["nodes"] = [i["node"] for i in r0["instances"]]
            b["instancing"] = {"mesh": nodes[0], "count": len(r0["instances"])}
        else:
            b["nodes"] = nodes
        sides = {recs[n].get("side") for n in nodes}
        side = "LR" if sides == {"L", "R"} else (sides.pop() if len(sides) == 1 else None)
        if side and side != "C":
            b["side"] = side
        b.update({"rigParent": r0.get("parent", "engine"), "params": it.split("__")[0], "lod": r0.get("lod") or "internal",
                  "explode": [float(x) for x in r0.get("explode", (0, 0, 0))],
                  "explodeDelay": float(r0.get("explodeDelay", 0.0))})
        if it in QTY_NOTE:
            b["qtyNote"] = QTY_NOTE[it]
        e = data["items"].setdefault(it, {})
        e.update({"binding": b, "proposedNode": nodes[0], "locked": True})
    for it, why in NOT_MODELLED.items():
        e = data["items"].setdefault(it, {})
        e.update({"binding": {"modelled": "not-modelled", "reason": why}, "locked": True})
    for it, (_, target, why) in ALIASES.items():
        e = data["items"].setdefault(it, {})
        e.update({"binding": {"modelled": "alias", "reason": why, "aliasOf": target}, "locked": True})
    counts = {}
    for v in data["items"].values():
        m = (v.get("binding") or {}).get("modelled")
        if m:
            counts[m] = counts.get(m, 0) + 1
    if "statusCounts" in data:
        old = data["statusCounts"]
        data["statusCounts"] = {**{k: counts.get(k, 0) for k in old}, **{k: v for k, v in counts.items() if k not in old}}
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)
    return len(by_item) + len(NOT_MODELLED) + len(ALIASES), missing


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(REPO, "build", "cad", "dr650se", "engine_internals")
    path, man, _L = build(CFG, out)
    nodes = {r["node"] for r in man["parts"] + man["groups"]}
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} instanced groups, {len(man['templates'])} templates, "
          f"{man['seconds']} s; estimated keys {len(man['estimatedUsed'])}, unverified {len(man['unverifiedUsed'])}, "
          f"hygiene errors {len(man['paramHygieneErrors'])}")
    print("nodes without ITEMS entry:", sorted(n for n in nodes if n not in ITEMS))
    print("ITEMS without node:", sorted(n for n in ITEMS if n not in nodes))
    print(json.dumps(man["checks"], indent=1, default=str)[:6000])
    if "--bindings" in sys.argv:
        n, missing = write_bindings(man, os.path.join(REPO, "tools", "asset-pipeline", "bindings", "dr650se.json"))
        print(f"bindings: {n} items locked; missing nodes {missing}")
