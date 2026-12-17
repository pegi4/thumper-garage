"""DR650SE swingarm + rear suspension linkage + rear shock (CAD step of MODELING-PLAN 5.2 step 5).

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/swingarm_shock.py [out_dir]

Catalogue: M1 2021 fiche 541A REAR SWINGINGARM, 543A REAR CUSHION LEVER (incl. the ABSORBER ASSY).
Every dimension comes from params/dr650se (+ _geom_swingarm_shock.json, written by
params/geom_swingarm_shock.py); this file maps roles to keys, nodes to catalogue items, materials
(src/core/materials.js names), explode vectors (app frame, metres, bike-root space) and the
catalogue-number hardware (sizes printed in the catalogue name = oem-manual; sizes decoded from a
Suzuki standard part-number pattern = estimated, with tol).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                         # tools/asset-pipeline/cad
from lib.front_wheel_build import REPO                            # noqa: E402
from lib.swingarm_shock_build import build                        # noqa: E402

S, L = "a_541a_rear_swingingarm__r", "a_543a_rear_cushion_lever__r"

KEYS = {
    # hard points (app frame) + kinematics
    "pivot": "chassis.swingarm.pivot", "axle": "chassis.rear_axle", "shock_upper": "chassis.shock.eye_upper",
    "lever_frame": "linkage.lever_frame_pivot", "lever_rod": "linkage.lever_rod_pivot",
    "shock_lower": "linkage.shock_lower", "rod_swingarm": "linkage.rod_swingarm_pivot",
    "rod_len": "linkage.rod.length", "shock_free": "shock.eye_to_eye", "wheel_travel": "chassis.travel.rear",
    "shock_stroke": "shock.stroke", "stroke_to_bumper": "shock.stroke_to_bumper",
    "bumper_crush": "geom.shock.bumper.crush_frac", "shock_static": "shock.eye_to_eye_static",
    "steer_origin": "chassis.head.bottom", "steer_axis_dir": "chassis.steering_axis.direction",
    "front_axle": "chassis.front_axle",
    # swingarm
    "arm_h": "swingarm.beam_height", "arm_w": "geom.rear_wheel.swingarm.arm_w",
    "axle_inner_half": "geom.rear_wheel.swingarm.inner_lat",
    "housing_od": "geom.swingarm.pivot.housing_od", "housing_len": "geom.swingarm.pivot.housing_len",
    "pivot_bearing_id": "swingarm.pivot_bearing_inner.id", "pivot_bearing_od": "swingarm.pivot_bearing_inner.od",
    "pivot_bearing_w": "swingarm.pivot_bearing_inner.width",
    "pivot_seal_id": "geom.swingarm.pivot.seal_id", "pivot_seal_od": "geom.swingarm.pivot.seal_od",
    "pivot_seal_w": "geom.swingarm.pivot.seal_width",
    "end_front": "geom.swingarm.end.front_of_axle", "end_behind": "geom.swingarm.end.behind_axle",
    "slot_travel": "swingarm.axle_slot_travel", "rear_axle_d": "wheel.rear.axle.dia",
    "axle_plate_t": "geom.rear_wheel.swingarm.axle_plate_t",          # shared with the rear-wheel package
    "adj_r_min": "geom.rear_wheel.adjuster.r_min", "adj_r_max": "geom.rear_wheel.adjuster.r_max",
    "adj_steps": "geom.rear_wheel.adjuster.steps", "adj_stop": "geom.rear_wheel.adjuster.stop_angle_deg",
    "cm_s": "geom.swingarm.crossmember.s", "cm_len": "geom.swingarm.crossmember.len",
    "cm_h": "geom.swingarm.crossmember.height",
    "rod_boss_od": "geom.swingarm.rod_boss.od", "rod_boss_bearing": "geom.swingarm.rod_boss.bearing",
    "rod_boss_seal_id": "swingarm.pivot_seal.id", "rod_boss_seal_od": "swingarm.pivot_seal.od",
    "rod_boss_seal_w": "swingarm.pivot_seal.width",
    "pivot_spacer_od": "geom.swingarm.pivot.bearing_spacer.od", "pivot_spacer_len": "geom.swingarm.pivot.bearing_spacer.len",
    "pivot_shaft_d": "swingarm.pivot_shaft.dia", "pivot_centre_spacer_len": "swingarm.pivot_spacer.length",
    "pivot_centre_spacer_od": "geom.swingarm.pivot.centre_spacer_od", "pivot_washer": "geom.swingarm.pivot.washer",
    "dust_cover_t": "geom.swingarm.pivot.dust_cover_t", "dust_cover_od": "geom.swingarm.pivot.dust_cover_od",
    "frame_boss_t": "geom.swingarm.pivot.frame_boss_t", "pivot_shaft_len": "geom.swingarm.pivot.shaft_len",
    # linkage
    "lever_spacers": "linkage.spacers", "rod_holes": "linkage.rod.holes", "rod_waist": "geom.linkage.rod.waist",
    "rod_end_od": "geom.linkage.rod.end_od", "rod_washer": "geom.linkage.rod_washer",
    "lever_wall": "geom.linkage.lever.boss_wall", "lever_web_t": "geom.linkage.lever.web_t",
    "lever_bearing_front_id": "linkage.bearing_front.id", "lever_bearing_front_od": "linkage.bearing_front.od",
    "lever_bearing_front_w": "linkage.bearing_front.width",
    "lever_bearing_centre_id": "linkage.bearing_centre.id", "lever_bearing_centre_od": "linkage.bearing_centre.od",
    "lever_bearing_centre_w": "linkage.bearing_centre.width",
    "lever_bearing_shock_id": "linkage.bearing_rear.id", "lever_bearing_shock_od": "linkage.bearing_rear.od",
    "lever_bearing_shock_w": "linkage.bearing_rear.width",
    "lever_seal_front_t": "geom.linkage.lever.seal_front_t", "lever_seal_centre_t": "geom.linkage.lever.seal_centre_t",
    "lever_seal_shock_t": "geom.linkage.lever.seal_shock_t", "frame_plate_t": "geom.linkage.frame_plate_t",
    # shock
    "eye_od": "geom.shock.eye.od", "eye_w": "geom.shock.eye.width", "eye_id": "shock.upper_eye.id",
    "head_od": "geom.shock.head.od", "head_len": "geom.shock.head.len", "head_start": "geom.shock.head.start", "body_od": "geom.shock.body.od",
    "seat_to_hole": "geom.shock.seat_to_hole", "spring_set": "shock.spring.set_length",
    "res_od": "geom.shock.reservoir.od", "res_len": "geom.shock.reservoir.len",
    "res_offset": "geom.shock.reservoir.offset", "res_top": "geom.shock.reservoir.top",
    "adj_t": "geom.shock.adjuster.t", "adj_od": "geom.shock.adjuster.od",
    "spring_id": "shock.spring.id", "spring_wire": "geom.shock.spring.wire_d",
    "spring_coils": "geom.shock.spring.coils_total", "spring_free": "geom.shock.spring.free_length",
    "seat_od": "geom.shock.lower_seat.od", "seat_t": "geom.shock.lower_seat.t",
    "clevis_w": "shock.lower_clevis.width", "clevis_wall": "geom.shock.clevis.wall",
    "clevis_depth": "geom.shock.clevis.depth", "clevis_hole_spacing": "shock.clevis.hole_spacing",
    "shaft_d": "shock.shaft_od", "bumper_od": "geom.shock.bumper.od", "upper_bracket_t": "geom.shock.upper_bracket_t",
    # chain parts
    "chain_z": "drive.chain_line_z",
    "buffer_s0": "geom.swingarm.chain_buffer.s0", "buffer_len": "geom.swingarm.chain_buffer.len",
    "buffer_t": "geom.swingarm.chain_buffer.t",
    "case_s0": "geom.swingarm.chain_case.s0", "case_len": "geom.swingarm.chain_case.len",
    "case_w": "geom.swingarm.chain_case.width", "case_rise": "geom.swingarm.chain_case.rise",
    "guide_s": "geom.swingarm.chain_guide.s", "guide_len": "geom.swingarm.chain_guide.len",
    "guide_drop": "geom.swingarm.chain_guide.drop",
}

NODES = {
    "swingarm": "swingarm", "swingarm_body": "swingarm_arm",
    "pivot_bearing_l": "swingarm_pivot_bearing_l", "pivot_bearing_r": "swingarm_pivot_bearing_r",
    "pivot_seal_l": "swingarm_pivot_seal_l", "pivot_seal_r": "swingarm_pivot_seal_r",
    "pivot_spacer_l": "swingarm_pivot_bearing_spacer_l", "pivot_spacer_r": "swingarm_pivot_bearing_spacer_r",
    "pivot_spacer_centre": "swingarm_pivot_spacer_centre",
    "pivot_washer_l": "swingarm_pivot_washer_l", "pivot_washer_r": "swingarm_pivot_washer_r",
    "dust_cover_l": "swingarm_dust_cover_l", "dust_cover_r": "swingarm_dust_cover_r",
    "pivot_shaft": "swingarm_pivot_shaft", "pivot_washer_nut": "swingarm_pivot_shaft_washer",
    "pivot_nut": "swingarm_pivot_nut",
    "rod_bracket_bearing_l": "swingarm_rod_bearing_l", "rod_bracket_bearing_r": "swingarm_rod_bearing_r",
    "rod_bracket_seal_l": "swingarm_rod_seal_l", "rod_bracket_seal_r": "swingarm_rod_seal_r",
    "rod_spacer": "cushion_rod_spacer",
    "rod_l": "cushion_rod_l", "rod_r": "cushion_rod_r", "rod_washer_l": "cushion_rod_washer_l",
    "rod_washer_r": "cushion_rod_washer_r", "rod_shaft": "cushion_rod_shaft", "rod_nut": "cushion_rod_nut",
    "lever": "cushion_lever", "lever_body": "cushion_lever_body",
    "lever_bearing_front": "cushion_lever_bearing_front",
    "lever_bearing_centre": ["cushion_lever_bearing_centre_l", "cushion_lever_bearing_centre_r"],
    "lever_bearing_shock": "cushion_lever_bearing_shock",
    "lever_seal_front_l": "cushion_lever_seal_front_l", "lever_seal_front_r": "cushion_lever_seal_front_r",
    "lever_seal_centre_l": "cushion_lever_seal_centre_l", "lever_seal_centre_r": "cushion_lever_seal_centre_r",
    "lever_seal_shock_l": "cushion_lever_seal_shock_l", "lever_seal_shock_r": "cushion_lever_seal_shock_r",
    "lever_spacer_front": "cushion_lever_spacer_front", "lever_spacer_centre": "cushion_lever_spacer_centre",
    "lever_spacer_shock": "cushion_lever_spacer_shock",
    "lever_bolt_front": "cushion_lever_bolt_front", "lever_nut_front": "cushion_lever_nut_front",
    "lever_bolt_centre": "cushion_lever_bolt_centre", "lever_nut_centre": "cushion_lever_nut_centre",
    "shock": "rear_shock", "shock_body": "rear_shock_body", "shock_eye_bush": "rear_shock_eye_bush",
    "shock_reservoir": "rear_shock_reservoir", "shock_adjuster": "rear_shock_adjuster",
    "shock_spring": "rear_shock_spring", "shock_lower": "rear_shock_lower", "shock_shaft": "rear_shock_shaft",
    "shock_bumper": "rear_shock_bumper", "shock_seat": "rear_shock_seat", "shock_clevis": "rear_shock_clevis",
    "shock_bolt_upper": "rear_shock_bolt_upper", "shock_bolt_lower": "rear_shock_bolt_lower",
    "chain_buffer": "chain_buffer", "chain_buffer_screws": "chain_buffer_screws",
    "chain_buffer_screw_prefix": "chain_buffer_screw_", "chain_buffer_washers": "chain_buffer_washers",
    "chain_buffer_washer_prefix": "chain_buffer_washer_",
    "chain_case": "chain_case", "chain_case_bolts": "chain_case_bolts", "chain_case_bolt_prefix": "chain_case_bolt_",
    "chain_guide": "chain_guide", "chain_guide_defense": "chain_guide_defense",
    "chain_guide_bolts": "chain_guide_bolts", "chain_guide_bolt_prefix": "chain_guide_bolt_",
    "chain_guide_screws": "chain_guide_screws", "chain_guide_screw_prefix": "chain_guide_screw_",
    "axle_plate": "swingarm_axle_plate", "axle_plate_screws": "swingarm_axle_plate_screws",
    "axle_plate_screw_prefix": "swingarm_axle_plate_screw_",
    "stopper_l": "swingarm_adjuster_stopper_l", "stopper_r": "swingarm_adjuster_stopper_r",
}
n = NODES
ITEMS = {
    n["swingarm"]: S + "1", n["axle_plate"]: S + "2", n["axle_plate_screws"]: S + "3",
    n["stopper_l"]: S + "4", n["stopper_r"]: S + "4", n["pivot_spacer_centre"]: S + "5",
    n["rod_bracket_bearing_l"]: S + "6", n["rod_bracket_bearing_r"]: S + "6",
    n["pivot_bearing_l"]: S + "7", n["pivot_bearing_r"]: S + "7",
    n["rod_bracket_seal_l"]: S + "8", n["rod_bracket_seal_r"]: S + "8",
    n["pivot_seal_l"]: S + "9", n["pivot_seal_r"]: S + "9",
    n["pivot_spacer_l"]: S + "10", n["pivot_spacer_r"]: S + "10",
    n["pivot_washer_l"]: S + "11", n["pivot_washer_r"]: S + "11",
    n["dust_cover_l"]: S + "12", n["dust_cover_r"]: S + "12",
    n["pivot_shaft"]: S + "13", n["pivot_washer_nut"]: S + "14", n["pivot_nut"]: S + "15",
    n["chain_buffer"]: S + "16", n["chain_buffer_screws"]: S + "17", n["chain_buffer_washers"]: S + "18",
    n["chain_case"]: S + "19", n["chain_case_bolts"]: S + "20", n["chain_guide"]: S + "21",
    n["chain_guide_defense"]: S + "22", n["chain_guide_bolts"]: S + "23", n["chain_guide_screws"]: S + "24",
    n["lever"]: L + "1", n["lever_bearing_shock"]: L + "2",
    n["lever_bearing_centre"][0]: L + "3", n["lever_bearing_centre"][1]: L + "3",
    n["lever_bearing_front"]: L + "4", n["lever_spacer_front"]: L + "5",
    n["lever_seal_front_l"]: L + "6", n["lever_seal_front_r"]: L + "6",
    n["lever_bolt_front"]: L + "7", n["lever_nut_front"]: L + "8", n["lever_spacer_centre"]: L + "9",
    n["lever_seal_centre_l"]: L + "10", n["lever_seal_centre_r"]: L + "10",
    n["lever_bolt_centre"]: L + "11", n["lever_nut_centre"]: L + "12", n["lever_spacer_shock"]: L + "13",
    n["lever_seal_shock_l"]: L + "14", n["lever_seal_shock_r"]: L + "14",
    n["rod_l"]: L + "15", n["rod_r"]: L + "15", n["rod_spacer"]: L + "16",
    n["rod_washer_l"]: L + "17", n["rod_washer_r"]: L + "17", n["rod_shaft"]: L + "18", n["rod_nut"]: L + "19",
    n["shock"]: L + "20", n["shock_bolt_upper"]: L + "21", n["shock_bolt_lower"]: L + "21",
}

MATERIALS = {
    "swingarm": "aluminum", "lever": "castAlu", "rod": "darkSteel", "shock_body": "blackCastAlu",
    "spring": "blackSteel", "adjuster": "blackSteel", "shaft": "chrome", "bumper": "rubber", "bush": "rubber",
    "bearing": "steel", "seal": "rubber", "spacer": "steel", "washer": "steel", "bolt": "darkSteel",
    "buffer": "blackPlastic", "case": "blackPlastic", "guide": "blackSteel", "plate": "steel",
}

_oem = "oem-manual"
HARDWARE = {
    "pivot_shaft": {"spec": {"kind": "bolt-flange", "d": 16.0}, "L_key": "geom.swingarm.pivot.shaft_len", "tag": _oem,
                    "why": "AXLE,REAR 64711-08D00 (541A ref 13) = swingarm pivot shaft; diameter = "
                           "swingarm.pivot_shaft.dia 16 (derived from the 16 mm nut 09159-16007); length = "
                           "geom.swingarm.pivot.shaft_len (estimated)"},
    "pivot_washer_nut": {"spec": {"kind": "washer", "d": 16.0}, "tag": "estimated", "tol": 0.5, "material": "washer",
                         "why": "WASHER 08322-0116A (541A ref 14): Suzuki 08322-01dd plain-washer pattern, dd = 16 mm"},
    "pivot_nut": {"spec": {"kind": "nut", "d": 16.0}, "tag": "estimated", "tol": 0.5,
                  "why": "NUT 09159-16007 (541A ref 15): Suzuki 09159-dd nut pattern, dd = M16"},
    "rod_shaft": {"spec": {"kind": "bolt-flange", "d": 14.0, "L": 112.0}, "tag": _oem,
                  "why": "SHAFT,RR CUSHION LEVER,FRONT 62621-17C00 (543A ref 18) = rod/swingarm shaft 14x112 "
                         "(fastener.cushion_lever_bolts 'rod 14x112')"},
    "rod_nut": {"spec": {"kind": "nut", "d": 14.0}, "tag": "estimated", "tol": 0.5,
                "why": "NUT 08319-3114A (543A ref 19): Suzuki 08319-31dd nut pattern, dd = M14 (matches the 14 mm shaft)"},
    "lever_bolt_front": {"spec": {"kind": "bolt-flange", "d": 12.0, "L": 65.0}, "tag": _oem,
                         "why": "BOLT,RR CUSHION LEVE,FRONT (12...) 62658-01C60 (543A ref 7): 12x65 "
                                "(fastener.cushion_lever_bolts 'front 12x65')"},
    "lever_nut_front": {"spec": {"kind": "nut", "d": 12.0}, "tag": "estimated", "tol": 0.5,
                        "why": "NUT 08319-3112A (543A ref 8): Suzuki 08319-31dd nut pattern, dd = M12"},
    "lever_bolt_centre": {"spec": {"kind": "bolt-flange", "d": 14.0, "L": 109.0}, "tag": _oem,
                          "why": "BOLT,REAR CUSHION LEVER,CENTER 62621-27C20 (543A ref 11): 14x109 "
                                 "(fastener.cushion_lever_bolts 'centre 14x109')"},
    "lever_nut_centre": {"spec": {"kind": "nut", "d": 14.0}, "tag": "estimated", "tol": 0.5,
                         "why": "NUT 08319-3114A (543A ref 12): Suzuki 08319-31dd nut pattern, dd = M14"},
    "shock_bolt": {"spec": {"kind": "bolt-flange", "d": 10.0, "L": 48.0}, "tag": _oem,
                   "why": "BOLT,REAR CUSHION ROD,UPPER (10...) 62648-14500 (543A ref 21) x2: 10x48 (fastener.shock_bolt)"},
    "buffer_screw": {"spec": {"kind": "screw", "d": 6.0, "L": 12.0}, "tag": "estimated", "tol": 2.0,
                     "why": "SCREW 02142-0612A (541A ref 17): Suzuki 021x2-ddLL screw pattern, M6 x 12"},
    "buffer_washer": {"spec": {"kind": "washer", "d": 6.0}, "tag": "estimated", "tol": 0.5, "material": "washer",
                      "why": "WASHER 09169-06057 (541A ref 18): Suzuki 09169-dd washer pattern, 6 mm"},
    "case_bolt": {"spec": {"kind": "bolt-flange", "d": 6.0, "L": 10.0}, "tag": _oem,
                  "why": "BOLT (6X10) 09116-06096 (541A ref 20)"},
    "guide_bolt": {"spec": {"kind": "bolt-flange", "d": 6.0, "L": 16.0}, "tag": "estimated", "tol": 2.0,
                   "why": "BOLT 01550-0616A (541A ref 23): Suzuki 01550-ddLL flange-bolt pattern, M6 x 16"},
    "guide_screw": {"spec": {"kind": "screw", "d": 6.0, "L": 50.0}, "tag": "estimated", "tol": 5.0,
                    "why": "SCREW 02122-0650A (541A ref 24): Suzuki 02122-ddLL screw pattern, M6 x 50 (through the "
                           "guide block)"},
    "plate_screw": {"spec": {"kind": "screw", "d": 5.0, "L": 8.0}, "tag": _oem,
                    "why": "SCREW (5X8) 09126-05009 (541A ref 3)"},
}

# explode: app-frame metres, bike-root space, additive to the parent's offset
E = {}
for k, v in {
    "swingarm": ((-0.32, -0.08, 0.0), 0.0),
    "pivot_shaft": ((0.0, 0.0, -0.50), 0.05), "pivot_washer_nut": ((0.0, 0.0, 0.30), 0.05),
    "pivot_nut": ((0.0, 0.0, 0.36), 0.0),
    "dust_cover_l": ((0.0, 0.0, -0.20), 0.2), "dust_cover_r": ((0.0, 0.0, 0.20), 0.2),
    "pivot_washer_l": ((0.0, 0.0, -0.16), 0.25), "pivot_washer_r": ((0.0, 0.0, 0.16), 0.25),
    "pivot_spacer_l": ((0.0, 0.0, -0.12), 0.3), "pivot_spacer_r": ((0.0, 0.0, 0.12), 0.3),
    "pivot_seal_l": ((0.0, 0.0, -0.08), 0.35), "pivot_seal_r": ((0.0, 0.0, 0.08), 0.35),
    "pivot_bearing_l": ((0.0, 0.0, -0.04), 0.4), "pivot_bearing_r": ((0.0, 0.0, 0.04), 0.4),
    "pivot_spacer_centre": ((0.0, 0.10, 0.0), 0.45),
    "rod_shaft": ((0.0, 0.0, -0.32), 0.05), "rod_nut": ((0.0, 0.0, 0.26), 0.0),
    "rod_washer_l": ((0.0, 0.0, -0.14), 0.2), "rod_washer_r": ((0.0, 0.0, 0.14), 0.2),
    "rod_bracket_seal_l": ((0.0, 0.0, -0.09), 0.3), "rod_bracket_seal_r": ((0.0, 0.0, 0.09), 0.3),
    "rod_bracket_bearing_l": ((0.0, 0.0, -0.05), 0.35), "rod_bracket_bearing_r": ((0.0, 0.0, 0.05), 0.35),
    "rod_spacer": ((0.0, -0.10, 0.0), 0.4),
    "rod_l": ((-0.10, -0.16, -0.12), 0.1), "rod_r": ((-0.10, -0.16, 0.12), 0.1),
    "lever": ((0.06, -0.30, 0.0), 0.0),
    "lever_bolt_front": ((0.0, 0.0, -0.30), 0.05), "lever_nut_front": ((0.0, 0.0, 0.24), 0.0),
    "lever_bolt_centre": ((0.0, 0.0, -0.36), 0.05), "lever_nut_centre": ((0.0, 0.0, 0.28), 0.0),
    "lever_seal_front_l": ((0.0, 0.0, -0.07), 0.3), "lever_seal_front_r": ((0.0, 0.0, 0.07), 0.3),
    "lever_seal_centre_l": ((0.0, 0.0, -0.07), 0.3), "lever_seal_centre_r": ((0.0, 0.0, 0.07), 0.3),
    "lever_seal_shock_l": ((0.0, 0.0, -0.07), 0.3), "lever_seal_shock_r": ((0.0, 0.0, 0.07), 0.3),
    "lever_spacer_front": ((0.0, 0.0, 0.12), 0.4), "lever_spacer_centre": ((0.0, 0.0, 0.14), 0.4),
    "lever_spacer_shock": ((0.0, 0.0, 0.12), 0.4),
    "lever_bearing_front": ((0.0, 0.0, -0.10), 0.45), "lever_bearing_shock": ((0.0, 0.0, -0.10), 0.45),
    "shock": ((0.04, 0.26, 0.32), 0.0),
    "shock_spring": ((0.0, 0.0, 0.16), 0.2), "shock_adjuster": ((0.0, 0.0, 0.08), 0.3),
    "shock_reservoir": ((-0.10, 0.0, 0.0), 0.35), "shock_lower": ((-0.045, -0.111, 0.0), 0.25),   # along the shock axis (A -> B)
    "shock_bumper": ((0.019, 0.046, 0.0), 0.45), "shock_eye_bush": ((0.0, 0.0, 0.06), 0.5),
    "shock_bolt_upper": ((0.0, 0.0, -0.34), 0.05), "shock_bolt_lower": ((0.0, 0.0, -0.40), 0.05),
    "chain_buffer": ((0.0, 0.08, -0.12), 0.15), "chain_buffer_screws": ((0.0, 0.0, -0.10), 0.1),
    "chain_buffer_washers": ((0.0, 0.0, -0.07), 0.12),
    "chain_case": ((0.0, 0.16, -0.16), 0.1), "chain_case_bolts": ((0.0, 0.10, 0.0), 0.05),
    "chain_guide": ((0.0, -0.16, -0.12), 0.15), "chain_guide_defense": ((0.0, -0.06, -0.06), 0.3),
    "chain_guide_bolts": ((0.0, -0.08, 0.0), 0.1), "chain_guide_screws": ((0.0, 0.0, -0.10), 0.2),
    "axle_plate": ((0.0, 0.0, 0.12), 0.2), "axle_plate_screws": ((0.0, 0.0, 0.08), 0.1),
    "stopper_l": ((0.0, 0.0, -0.10), 0.25), "stopper_r": ((0.0, 0.0, 0.10), 0.25),
}.items():
    E[NODES[k]] = v
E[NODES["lever_bearing_centre"][0]] = ((0.0, 0.0, -0.10), 0.45)
E[NODES["lever_bearing_centre"][1]] = ((0.0, 0.0, 0.10), 0.45)

CFG = {
    "bike": "dr650se", "maker": "suzuki", "assembly": "swingarm_shock",
    "glb": "public/models/dr650se_swingarm_shock.glb",
    "keys": KEYS, "nodes": NODES, "items": ITEMS, "materials": MATERIALS, "explode": E, "hardware": HARDWARE,
    "not_modelled": {},
    "table_step_mm": 2.0,
}

RIG_PARENT = {"rig_swingarm": "swingarm", "rig_rear_wheel": "rearWheel", "rig_linkage": "root", "rig_shock": "root"}


def write_bindings(man, path):
    """bindings/dr650se.json: lock the 541A / 543A entries to the nodes of this manifest (only those
    items are touched; the file is re-read right before writing - other packages edit it too)."""
    recs = {r["node"]: r for r in man["parts"] + man["groups"]}

    def rig_parent(node):
        while node in recs:
            node = recs[node]["parent"]
        return RIG_PARENT.get(node, "root")
    by_item = {}
    for node, it in ITEMS.items():
        by_item.setdefault(it, []).append(node)
    data = json.load(open(path))
    for it, nodes in by_item.items():
        r0 = recs[nodes[0]]
        b = {"modelled": r0.get("modelled") or "full"}
        if "instances" in r0:                                   # GPU-instanced hardware group
            b["nodes"] = [i["node"] for i in r0["instances"]]
            b["instancing"] = {"mesh": nodes[0], "count": len(r0["instances"])}
        else:
            b["nodes"] = nodes
        sides = {recs[n].get("side") for n in nodes}
        side = "LR" if sides == {"L", "R"} else (sides.pop() if len(sides) == 1 else None)
        if side and side != "C":
            b["side"] = side
        b.update({"rigParent": rig_parent(nodes[0]), "params": it.split("__")[0],
                  "paintSlot": "paint_swingarm" if nodes[0] == NODES["swingarm"] else None,
                  "lod": r0.get("lod") or "exterior", "explode": [float(x) for x in r0.get("explode", (0, 0, 0))],
                  "explodeDelay": float(r0.get("explodeDelay", 0.0))})
        if nodes[0] in (NODES["swingarm"], NODES["lever"], NODES["shock"]):
            b["qtyNote"] = "ASSY / SET item: one parent node; its physical pieces are child nodes (extras.partOf)"
        e = data["items"].setdefault(it, {})
        e.update({"binding": b, "proposedNode": nodes[0], "locked": True})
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
    return len(by_item)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(REPO, "build", "cad", "dr650se", "swingarm_shock")
    path, man = build(CFG, out)
    kin = man["kinematics"]
    with open(os.path.join(out, "kinematics.json"), "w") as f:
        json.dump(kin, f, indent=1)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} instanced groups, "
          f"{len(man['templates'])} templates, {man['seconds']} s; estimated keys {len(man['estimatedUsed'])}, "
          f"unverified {len(man['unverifiedUsed'])}, hygiene errors {len(man['paramHygieneErrors'])}")
    print(json.dumps({k: v for k, v in kin.items() if k not in ("table", "pose")}, indent=1))
    if "--bindings" in sys.argv:
        bf = os.path.join(REPO, "tools", "asset-pipeline", "bindings", "dr650se.json")
        print(f"bindings: {write_bindings(man, bf)} items locked in {os.path.relpath(bf, REPO)}")
    if "--public-kinematics" in sys.argv:
        pk = os.path.join(REPO, "public", "models", "dr650se_swingarm_shock.kinematics.json")
        with open(pk, "w") as f:
            json.dump(kin, f, separators=(",", ":"))
        print(f"kinematics table -> {os.path.relpath(pk, REPO)} ({len(kin['table'])} rows)")
