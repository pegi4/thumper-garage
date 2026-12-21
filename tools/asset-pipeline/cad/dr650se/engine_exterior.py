"""DR650SE engine exterior envelope (CAD step of MODELING-PLAN 5.2 step 7).

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/engine_exterior.py [out_dir] [--bindings]

Catalogue: M1 2021 FIG.103A CYLINDER HEAD, 107A CYLINDER, 108A CRANKCASE, 112A CRANKCASE COVER, 117A OIL PIPE,
170A OIL PUMP (the visible caps / bolts), 301A STARTING MOTOR.  1996-2021 head (11100-32E22); the 2022+ head
11100-32E30 is not resolved (no fiche in hand) - see manifest notes.
Geometry: params/dr650se (engine.json, chassis.json, frame / drive interfaces) + _geom_engine_exterior.json (fit to
the calibrated Suzuki USA 2027 CGI right side view, written by params/dr650se/geom_engine.py).  This file maps
roles to keys, nodes to catalogue items, materials (src/core/materials.js names), explode vectors (app frame, m)
and the hardware sizes the catalogue name does not print (Suzuki part-number pattern decodes: estimated + tol).
The shared generators are cad/lib/engine_case.py, engine_cylinder.py, engine_parts.py, engine_exterior_build.py.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                         # tools/asset-pipeline/cad
from lib.engine_exterior_build import build                       # noqa: E402
from lib.front_wheel_build import REPO                            # noqa: E402

H, C, CC, CV, OP, PU, ST = ("a_103a_cylinder_head__r", "a_107a_cylinder__r", "a_108a_crankcase__r",
                            "a_112a_crankcase_cover__r", "a_117a_oil_pipe__r", "a_170a_oil_pump__r",
                            "a_301a_starting_motor__r")

KEYS = {
    # rig + frame interface (read-only: the frame package's parameters)
    "crank": "engine.crank_centre", "tilt": "engine.cyl_tilt_deg", "countershaft": "drive.countershaft",
    "mount_head": "frame.engine_mount.head", "mount_front_upper": "geom.frame.front_mount.engine_bolt",
    "mount_front_lower": "geom.frame.front_lower.bolt", "mount_rear_upper": "frame.engine_mount.rear_upper",
    "mount_rear_lower": "frame.engine_mount.rear_lower", "mount_bolt_lengths": "frame.engine_mount.bolt_lengths",
    "mount_spacers": "frame.engine_mount.spacers", "thread_protrusion": "geom.frame.thread_protrusion",
    "plate_upper_t": "geom.frame.engine_plate.upper_t", "plate_front_t": "geom.frame.engine_plate.front_t",
    "plate_rear_t": "geom.frame.engine_plate.rear_t", "rail_od": "geom.frame.rail.od",
    "pivot_plate_t": "geom.frame.pivot_plate.t", "pivot_plate_outline": "geom.frame.pivot_plate.outline",
    "head_mount_frame_boss": "geom.frame.head_mount.frame_boss", "spacer_od": "geom.frame.engine_spacer.od",
    # cylinder / head
    "bore": "engine.bore", "stroke": "engine.stroke", "deck_height": "geom.engine.deck_height",
    "base_s": "geom.engine.cyl.base_s", "cyl_fin_s": "geom.engine.cyl.fin_s", "fin_t": "geom.engine.fin.t",
    "deck_t": "geom.engine.cyl.deck_flange_t", "tip_front": "geom.engine.fin.tip_front",
    "tip_rear": "geom.engine.fin.tip_rear", "fin_half_width": "geom.engine.fin.half_width",
    "core_half": "geom.engine.cyl.core_half", "head_bolt_pos": "geom.engine.head_bolt.pos",
    "head_bolt_pos_z": "geom.engine.head_bolt.pos_z",
    "cam_tunnel": "geom.engine.cam_tunnel", "case_wall": "geom.engine.case.wall",
    "head_fin_s": "geom.engine.head.fin_s", "head_top_s": "geom.engine.head.top_s", "head_body": "geom.engine.head.body",
    "spark_plug_well": "geom.engine.spark_plug.well", "ports": "geom.engine.ports", "chamber_depth": "geom.engine.head.chamber_depth", "carb_position": "carb.position",
    "cam_sprocket_teeth": "engine.cam_sprocket.teeth", "cam_drive_teeth": "engine.cam_drive_sprocket.teeth",
    "cam_chain_links": "engine.cam_chain.links", "cover_top_s": "geom.engine.cover.top_s",
    "cover_body": "geom.engine.cover.body", "inspection_cap": "geom.engine.inspection_cap",
    "cover_plugs": "geom.engine.cover.plugs", "lug": "geom.engine.lug",
    # crankcase
    "case_outline": "geom.engine.case.outline", "case_bottom_y": "geom.engine.case.bottom_y",
    "case_rear_x": "geom.engine.case.rear_x", "deck_half": "geom.engine.case.deck_half",
    "case_half_width": "geom.engine.case.half_width", "case_fillet": "geom.engine.case.fillet",
    "web_dia": "engine.crank.web_dia", "web_to_web": "engine.crank.web_to_web",
    "crank_clearance": "geom.engine.crank_chamber.clearance", "web_t": "geom.engine.crank.web_t",
    "main_bearing_r_od": "engine.crank.main_bearing_rh.od", "main_bearing_l_od": "engine.crank.main_bearing_ref9.od",
    "clutch_axis": "geom.engine.clutch_axis", "sprocket_od": "drive.sprocket.front.od",
    # covers + small parts
    "starter": "geom.engine.starter", "breather": "geom.engine.breather", "oil_pipe": "geom.engine.oil_pipe",
    "oil_pipe_od": "geom.engine.oil_pipe.od", "clutch_outline": "geom.engine.clutch_cover.outline",
    "clutch_dome_r": "geom.engine.clutch_cover.dome_r", "clutch_z_out": "geom.engine.clutch_cover.z_out",
    "clutch_bolts": "geom.engine.clutch_cover.bolts", "cover_flange": "geom.engine.cover.flange",
    "filter_centre": "geom.engine.oil_filter_cap.centre", "filter_od": "geom.engine.oil_filter_cap.od",
    "lens_centre": "geom.engine.oil_level_lens.centre", "lens_od": "geom.engine.oil_level_lens.od",
    "filler_centre": "geom.engine.oil_filler.centre", "magneto_cover": "geom.engine.magneto_cover",
    "sprocket_cover": "geom.engine.sprocket_cover", "gear_shift_cover": "geom.engine.gear_shift_cover",
    "rear_axle": "chassis.rear_axle", "front_axle": "chassis.front_axle",
}

NODES = {
    "cylinder": "cylinder", "head": "cylinder_head", "head_cover": "cylinder_head_cover",
    "case_r": "crankcase_r", "case_l": "crankcase_l", "clutch_cover": "clutch_cover", "magneto_cover": "magneto_cover",
    "sprocket_cover": "engine_sprocket_cover", "gear_shift_cover": "gear_shift_cover", "filter_cap": "oil_filter_cap",
    "lens": "oil_level_check_lens", "filler": "oil_filler_plug", "mag_plug36": "magneto_cover_plug_36",
    "mag_plug14": "magneto_cover_plug_14", "case_plug_drain": "crankcase_plug_drain",
    "case_plug_front": "crankcase_plug_front", "spark_plug": ["spark_plug_r", "spark_plug_l"],
    "cap_ex": "inspection_cap_ex", "cap_in": "inspection_cap_in", "plug_od30": "cam_housing_plug_30",
    "head_plugs14": "cam_housing_plugs_14", "intake_pipe": "intake_pipe", "intake_clamp": "intake_pipe_clamp",
    "pad": "cylinder_head_rubber_pad", "starter": "starting_motor", "breather": "breather_cover",
    "oil_pipe": "oil_pipe_tm_cshaft", "union_12": "oil_pipe_union_12", "unions_10": "oil_pipe_unions_10",
    # hardware
    "head_bolts_180": "head_bolts_10x180", "head_bolt_190": "head_bolt_10x190", "head_bolt_200": "head_bolt_10x200",
    "head_bolts_115": "head_bolts_6x115", "cover_bolts_55": "cam_housing_bolts_6x55",
    "cover_bolts_25": "cam_housing_bolts_6x25", "cover_bolts_30": "cam_housing_bolts_6x30",
    "ex_studs": "exhaust_studs", "ex_nuts": "exhaust_nuts", "cap_bolts": "inspection_cap_bolts",
    "intake_screws": "intake_pipe_screws", "base_studs": "cylinder_base_studs", "base_nuts": "cylinder_base_nuts",
    "case_bolts_60": "crankcase_bolts_6x60", "case_bolts_40": "crankcase_bolts_6x40",
    "case_bolts_80": "crankcase_bolts_6x80", "cc_bolts_45": "clutch_cover_bolts_6x45",
    "cc_bolts_35": "clutch_cover_bolts_6x35", "cc_bolt_30": "clutch_cover_bolt_6x30",
    "cc_bolt_25": "clutch_cover_bolt_6x25", "mag_bolts": "magneto_cover_bolts", "sc_bolts": "sprocket_cover_bolts",
    "gs_bolt_35": "gear_shift_cover_bolt_6x35", "gs_bolts_30": "gear_shift_cover_bolts_6x30",
    "gs_bolt_20": "gear_shift_cover_bolt_6x20", "filter_bolts": "oil_filter_cap_bolts",
    "starter_bolts": "starting_motor_bolts", "starter_nut": "starting_motor_terminal_nut",
    "breather_screws": "breather_cover_screws",
}
N = NODES
ITEMS = {
    N["cylinder"]: C + "1", N["head"]: H + "1", N["head_cover"]: H + "1", N["case_r"]: CC + "1", N["case_l"]: CC + "1",
    N["clutch_cover"]: CV + "1", N["magneto_cover"]: CV + "12", N["sprocket_cover"]: CV + "20",
    N["gear_shift_cover"]: CV + "22", N["filter_cap"]: PU + "15", N["lens"]: CV + "2", N["filler"]: CV + "10",
    N["mag_plug36"]: CV + "18", N["mag_plug14"]: CV + "16", N["case_plug_drain"]: CC + "12",
    N["case_plug_front"]: CC + "14", N["spark_plug"][0]: H + "20_1", N["spark_plug"][1]: H + "20_1",
    N["cap_ex"]: H + "21", N["cap_in"]: H + "21", N["plug_od30"]: H + "24", N["head_plugs14"]: H + "18",
    N["intake_pipe"]: H + "25", N["intake_clamp"]: H + "28", N["pad"]: H + "31", N["starter"]: ST + "1",
    N["breather"]: CC + "15", N["oil_pipe"]: OP + "1", N["union_12"]: OP + "2", N["unions_10"]: OP + "4",
    N["head_bolts_180"]: H + "12", N["head_bolt_190"]: H + "14", N["head_bolt_200"]: H + "15",
    N["head_bolts_115"]: H + "11", N["cover_bolts_55"]: H + "4", N["cover_bolts_25"]: H + "8",
    N["cover_bolts_30"]: H + "9", N["ex_studs"]: H + "10", N["ex_nuts"]: H + "16", N["cap_bolts"]: H + "23",
    N["intake_screws"]: H + "27", N["base_studs"]: C + "2", N["base_nuts"]: C + "3",
    N["case_bolts_60"]: CC + "2", N["case_bolts_40"]: CC + "3", N["case_bolts_80"]: CC + "4",
    N["cc_bolts_45"]: CV + "5", N["cc_bolts_35"]: CV + "6", N["cc_bolt_30"]: CV + "7", N["cc_bolt_25"]: CV + "8",
    N["mag_bolts"]: CV + "15", N["sc_bolts"]: CV + "21", N["gs_bolt_35"]: CV + "25", N["gs_bolts_30"]: CV + "26",
    N["gs_bolt_20"]: CV + "27", N["filter_bolts"]: PU + "18", N["starter_bolts"]: ST + "11",
    N["starter_nut"]: ST + "10", N["breather_screws"]: CC + "16",
}

MAT = {"cylinder": "castAlu", "head": "castAlu", "case": "castAlu", "cover": "castAlu",
       "sprocket_cover": "blackPlastic", "lens": "lensClear", "plug": "zincBolt", "plug_dark": "blackPlastic",
       "plug_silver": "aluminum", "spark_plug": "sparkPlugCeramic", "rubber": "rubber", "clamp": "stainless",
       "starter": "blackSteel", "plastic": "blackPlastic", "oil_pipe": "steel", "bolt": "zincBolt", "washer": "steel"}
PAINT_SLOT = {N["case_r"]: "engine_finish", N["case_l"]: "engine_finish", N["clutch_cover"]: "engine_finish",
              N["magneto_cover"]: "engine_finish", N["sprocket_cover"]: "engine_finish",
              N["gear_shift_cover"]: "engine_finish", N["breather"]: "engine_finish"}

EXPLODE = {
    N["cylinder"]: (0.05, 0.20, 0.0), N["head"]: (0.08, 0.34, 0.0), N["head_cover"]: (0.11, 0.48, 0.0),
    N["case_r"]: (0.0, 0.0, 0.08), N["case_l"]: (0.0, 0.0, -0.08), N["clutch_cover"]: (0.0, 0.0, 0.24),
    N["magneto_cover"]: (0.0, 0.0, -0.24), N["sprocket_cover"]: (0.0, 0.0, -0.30), N["gear_shift_cover"]: (0.0, 0.0, -0.20),
    N["filter_cap"]: (0.0, 0.0, 0.34), N["lens"]: (0.0, 0.0, 0.30), N["filler"]: (0.0, 0.06, 0.32),
    N["mag_plug36"]: (0.0, 0.0, -0.34), N["mag_plug14"]: (0.0, 0.0, -0.32), N["case_plug_drain"]: (0.0, -0.12, -0.10),
    N["case_plug_front"]: (0.12, 0.0, -0.10), N["spark_plug"][0]: (0.0, 0.12, 0.24),
    N["spark_plug"][1]: (0.0, 0.12, -0.24), N["cap_ex"]: (0.18, 0.50, 0.0), N["cap_in"]: (0.0, 0.62, 0.0),
    N["plug_od30"]: (0.12, 0.62, 0.0), N["head_plugs14"]: (0.10, 0.48, 0.20), N["intake_pipe"]: (-0.18, 0.36, 0.0),
    N["intake_clamp"]: (-0.24, 0.38, 0.0), N["pad"]: (0.20, 0.34, 0.16), N["starter"]: (0.0, 0.24, 0.0),
    N["breather"]: (-0.05, 0.20, -0.10), N["oil_pipe"]: (0.0, 0.10, 0.32),
    "head_bolts": (0.10, 0.60, 0.0), "cover_bolts": (0.13, 0.58, 0.0), "ex_studs": (0.22, 0.36, 0.0),
    "cap_bolts": (0.20, 0.56, 0.0), "intake_screws": (-0.20, 0.40, 0.0), "base_studs": (0.05, 0.20, -0.16),
    "case_bolts": (0.0, 0.0, -0.20), "cc_bolts": (0.0, 0.0, 0.32), "mag_bolts": (0.0, 0.0, -0.32),
    "sc_bolts": (0.0, 0.0, -0.36), "gs_bolts": (0.0, 0.0, -0.28), "filter_bolts": (0.0, 0.0, 0.40),
    "starter_bolts": (0.0, 0.32, 0.0), "breather_screws": (-0.05, 0.26, -0.10), "unions": (0.0, 0.10, 0.38),
}


def _fb(d, L, why):
    return ({"kind": "bolt-flange", "d": d, "L": L, "pitch": 1.0 if d == 6.0 else 1.25}, "estimated", 0.0, why)


P01547 = "Suzuki 01547-ddLL flange bolt pattern (as 01550-ddLL in the frame package): d {d:g}, L {L:g}"
STD = {
    H + "8": _fb(6.0, 25.0, "01550-0625A: Suzuki 01550-ddLL flange bolt, d 06, L 25"),
    H + "9": _fb(6.0, 30.0, "01550-0630A BOLT (L:30): L printed in the name, d 06 from the 01550-ddLL pattern"),
    H + "10": ({"kind": "bolt-stud", "d": 8.0, "L": 30.0, "pitch": 1.25}, "estimated", 0.0,
               "09108-08142 BOLT,STUD (L:30): L printed; d 8 from 09108-08xxx (Suzuki 09108-dd stud series) - exhaust studs"),
    H + "14": ({"kind": "bolt-flange", "d": 10.0, "L": 190.0, "pitch": 1.25}, "estimated", 0.0,
               "09103-10179 BOLT (L:190): L printed; d 10 from 09103-10xxx (as 09103-10178 BOLT (10X180), ref 12)"),
    H + "15": ({"kind": "bolt-flange", "d": 10.0, "L": 200.0, "pitch": 1.25}, "estimated", 0.0,
               "09103-10180 BOLT (L:200): L printed; d 10 from 09103-10xxx (as ref 12)"),
    H + "16": ({"kind": "nut", "d": 8.0, "pitch": 1.25}, "estimated", 0.0,
               "08316-1008A: Suzuki 08316-10dd hex nut, d 08 (exhaust stud nut on the 8 mm studs ref 10)"),
    H + "23": _fb(6.0, 20.0, "01550-0620A: Suzuki 01550-ddLL flange bolt, d 06, L 20"),
    C + "2": ({"kind": "bolt-stud", "d": 6.0, "L": 20.0, "pitch": 1.0}, "estimated", 0.0,
              "01421-0620A: Suzuki 01421-ddLL stud bolt, d 06, L 20"),
    C + "3": ({"kind": "nut", "d": 6.0, "pitch": 1.0}, "estimated", 0.0, "08316-1006A: Suzuki 08316-10dd hex nut, d 06"),
    CC + "2": _fb(6.0, 60.0, P01547.format(d=6, L=60)), CC + "3": _fb(6.0, 40.0, P01547.format(d=6, L=40)),
    CC + "4": _fb(6.0, 80.0, P01547.format(d=6, L=80)),
    CC + "16": ({"kind": "screw", "d": 6.0, "L": 12.0, "pitch": 1.0}, "estimated", 0.0,
                "02112-0612A: Suzuki 02112-ddLL pan screw, d 06, L 12"),
    CV + "5": _fb(6.0, 45.0, P01547.format(d=6, L=45)), CV + "6": _fb(6.0, 35.0, P01547.format(d=6, L=35)),
    CV + "7": _fb(6.0, 30.0, P01547.format(d=6, L=30)), CV + "8": _fb(6.0, 25.0, P01547.format(d=6, L=25)),
    CV + "15": _fb(6.0, 30.0, P01547.format(d=6, L=30)), CV + "21": _fb(6.0, 35.0, P01547.format(d=6, L=35)),
    CV + "25": _fb(6.0, 35.0, P01547.format(d=6, L=35)), CV + "26": _fb(6.0, 30.0, P01547.format(d=6, L=30)),
    CV + "27": _fb(6.0, 20.0, P01547.format(d=6, L=20)), PU + "18": _fb(6.0, 16.0, P01547.format(d=6, L=16)),
    ST + "11": _fb(6.0, 30.0, P01547.format(d=6, L=30)),
    ST + "10": ({"kind": "nut", "d": 6.0, "pitch": 1.0}, "estimated", 1.0,
                "08361-3506A: read as an M6 nut (Suzuki 0836x-xx06 series) on the starter terminal post; size estimated"),
}

ALIASES = {
    H + "29": (H + "29", "a_401a_frame__r7", "BOLT (8X53) through the cam-housing head-hanger lug: the frame package "
               "already places 401A ref 7 BOLT (8X55) (qty 2) at this hole (engine_plate_upper_bolts_2) - duplicate "
               "fastener in the two fiches, open conflict (one of the two lengths is the real one)"),
    H + "30": (H + "30", "a_401a_frame__r8", "NUT on the head-hanger bolt: frame package 401A ref 8 nut at the same hole"),
    H + "20_2": (H + "20_2", H + "20_1", "alternative spark plug (U31ESR-N): one plug type is modelled"),
    H + "20_3": (H + "20_3", H + "20_1", "alternative spark plug (CR9E): one plug type is modelled"),
    H + "20_4": (H + "20_4", H + "20_1", "alternative spark plug (U27ESR-N): one plug type is modelled"),
}
for _r in range(2, 10):
    ALIASES[ST + str(_r)] = (ST + str(_r), ST + "1", "internal component of MOTOR ASSY,STARTING (301A ref 1): "
                             "represented by the starting_motor node")

LEFT_FOR_INTERNALS = [H + r for r in ("2", "3", "5", "6", "7", "13", "17", "19", "22", "26")] + \
    [C + "4", C + "5"] + [CC + r for r in ("5", "6", "7", "8", "9", "10", "11", "13")] + \
    [CV + r for r in ("3", "4", "9", "11", "13", "14", "17", "19", "23", "24", "28", "29")] + [OP + "3", OP + "5"] + \
    [PU + r for r in ("1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "16", "17")]

# frame-package nodes the engine yields to (z-stratified hull keep-outs); through-bolts are excluded (their holes
# are the mount bores), the tube mesh "frame" trims the fin ends
FRAME_HULL_NODES = ["engine_plate_front_l", "engine_plate_front_r", "engine_plate_upper_l", "engine_plate_upper_r",
                    "engine_plate_rear_r", "engine_spacer_rear_upper", "engine_spacer_rear_lower", "chain_rollers",
                    "chain_roller_bolts", "chain_roller_washers", "chain_roller_spacers", "footrest_bracket_r",
                    "footrest_bracket_l", "footrest_bracket_bolts"]

CFG = {
    "frameHullNodes": FRAME_HULL_NODES, "frameTubeNodes": ["frame"],
    "frameContactNodes": ["engine_plate_front_l", "engine_plate_front_r", "engine_plate_upper_l", "engine_plate_upper_r",
                          "engine_plate_rear_r", "engine_spacer_rear_upper", "engine_spacer_rear_lower"],
    "bike": "dr650se", "maker": "suzuki", "assembly": "engine_exterior", "roles": {},
    "keys": KEYS, "nodes": NODES, "items": ITEMS, "mat": MAT, "explode": EXPLODE, "std": STD,
    "hangerBolt": "a_401a_frame__r7",
    "notModelled": {it: "internal part / gasket / dowel: left to the engine-internals package (MODELING-PLAN 5.2 "
                    "step 8); bindings untouched" for it in LEFT_FOR_INTERNALS},
    "aliases": {k: {"aliasOf": v[1], "reason": v[2]} for k, v in ALIASES.items()},
}


def write_bindings(man, path):
    """bindings/dr650se.json: lock the engine-exterior entries to the nodes of this manifest (only these items
    are touched; the file is re-read right before writing - other packages edit it too)."""
    recs = {r["node"]: r for r in man["parts"] + man["groups"]}
    by_item = {}
    for node, it in ITEMS.items():
        by_item.setdefault(it, []).append(node)
    data = json.load(open(path))
    for it, nodes in by_item.items():
        r0 = recs[nodes[0]]
        b = {"modelled": r0.get("modelled") or "full"}
        if "instances" in r0:
            b["nodes"] = [i["node"] for i in r0["instances"]]
            b["instancing"] = {"mesh": nodes[0], "count": len(r0["instances"])}
        else:
            b["nodes"] = nodes
        sides = {recs[n].get("side") for n in nodes}
        side = "LR" if sides == {"L", "R"} else (sides.pop() if len(sides) == 1 else None)
        if side and side != "C":
            b["side"] = side
        b.update({"rigParent": "engine", "params": it.split("__")[0], "paintSlot": PAINT_SLOT.get(nodes[0]),
                  "lod": r0.get("lod") or "exterior", "explode": [float(x) for x in r0.get("explode", (0, 0, 0))],
                  "explodeDelay": float(r0.get("explodeDelay", 0.0))})
        if len(nodes) > 1 and "instances" not in r0:
            b["qtyNote"] = "one catalogue unit modelled as several nodes (pieces of one casting / one per side)"
        e = data["items"].setdefault(it, {})
        e.update({"binding": b, "proposedNode": nodes[0], "locked": True})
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
    return len(by_item) + len(ALIASES)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(REPO, "build", "cad", "dr650se", "engine_exterior")
    CFG["frameManifest"] = json.load(open(os.path.join(REPO, "build", "cad", "dr650se", "frame", "manifest.json")))
    # frame keep-outs from the frame package's raw GLB (frame.py is read-only: the engine yields to it)
    CFG["frameRawGlb"] = os.path.join(REPO, "build", "dr650se_frame.raw.glb")
    # engine-internals clearance volumes (cad/dr650se/engine_internals.py manifest): cut from the castings
    _im = os.path.join(REPO, "build", "cad", "dr650se", "engine_internals", "manifest.json")
    if os.path.exists(_im):
        CFG["internalsKeepouts"] = json.load(open(_im))["keepouts"]
    # + seat pockets of the static internals (tools/asset-pipeline/engine_internals_pockets.py, from the raw GLBs)
    _ip = os.path.join(REPO, "build", "cad", "dr650se", "engine_internals", "pockets.json")
    if os.path.exists(_ip):
        CFG["internalsKeepouts"] = CFG.get("internalsKeepouts", []) + json.load(open(_ip))["keepouts"]
    path, man = build(CFG, out)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} instanced groups, {len(man['templates'])} templates, "
          f"{man['seconds']} s; estimated keys {len(man['estimatedUsed'])}, unverified {len(man['unverifiedUsed'])}, "
          f"hygiene errors {len(man['paramHygieneErrors'])}")
    print(json.dumps(man["checks"], indent=1, default=str))
    if "--bindings" in sys.argv:
        n = write_bindings(man, os.path.join(REPO, "tools", "asset-pipeline", "bindings", "dr650se.json"))
        print(f"bindings: {n} items locked")
