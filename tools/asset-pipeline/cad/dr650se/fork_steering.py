"""DR650SE front fork + steering stem + handlebar/controls (CAD step of MODELING-PLAN 5.2 step 4).

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/fork_steering.py [out_dir] [--bindings]

Catalogue: M1 2021 fiche 521A FRONT FORK DAMPER, 524A STEERING STEM, 462A HANDLEBAR,
468A RH HANDLE LEVER, 469A LH HANDLE LEVER, 355A HANDLE SWITCH (+ 537A-15/16 brake-hose clamp,
deferred to this package by the front-wheel pilot).  Geometry inputs: params/dr650se/*.json incl.
_geom_fork_steering.json (estimated / CGI-measured values, each with tol + source).  This file only
maps roles to keys, nodes to catalogue items, materials (src/core/materials.js names), explode
vectors and standard-part sizes (each with its provenance).
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                         # tools/asset-pipeline/cad
from lib.fork_steering_build import build, REPO                   # noqa: E402

F, S, H = "a_521a_front_fork_damper__r", "a_524a_steering_stem__r", "a_462a_handlebar__r"
RL, LL, SW, MC = "a_468a_rh_handle_lever__r", "a_469a_lh_handle_lever__r", "a_355a_handle_switch__r", \
    "a_537a_front_master_cylinder__r"

# node names ({s} = r / l)
NODES = {
    "leg_frame": "fork_leg_{s}", "slider_frame": "fork_slider_{s}", "damper": "front_fork_damper_{s}",
    "inner_tube": "inner_tube_{s}", "bushing": "inner_tube_bushing_{s}", "cap": "fork_cap_{s}",
    "cap_oring": "fork_cap_o_ring_{s}", "spacer": "fork_spacer_{s}", "spring_washer": "fork_spring_seat_{s}",
    "spring": "fork_spring_{s}", "outer_tube": "outer_tube_{s}", "outer_body": "outer_tube_{s}_body",
    "outer_foot": "outer_tube_{s}_foot", "slide_metal": "slide_metal_{s}", "seal_washer": "fork_seal_washer_{s}",
    "oil_seal": "fork_oil_seal_{s}", "stopper_ring": "fork_seal_stopper_ring_{s}", "dust_seal": "fork_dust_seal_{s}",
    "cylinder": "damper_rod_{s}", "piston_ring": "damper_piston_ring_{s}", "rebound_spring": "rebound_spring_{s}",
    "oil_lock": "oil_lock_piece_{s}", "gasket": "damper_rod_bolt_gasket_{s}", "cyl_bolt": "damper_rod_bolt_{s}",
    "boot_guide": "fork_boot_guide_{s}", "boot_guide_bolt": "fork_boot_guide_bolt_{s}", "boot": "fork_boot_{s}",
    "band_lower": "fork_boot_band_lower_{s}", "band_upper": "fork_boot_band_upper_{s}",
    "axle_holder": "axle_holder_r", "axle_holder_nuts": "axle_holder_nuts", "axle_holder_nut_prefix": "axle_holder_nut_",
    # steering
    "stem_frame": "steering_frame", "under_bracket": "under_bracket", "bearing_lower": "steering_bearing_lower",
    "bearing_upper": "steering_bearing_upper", "steering_nut": "steering_nut", "upper_bracket": "upper_bracket",
    "stem_washer": "steering_stem_washer", "head_nut": "steering_stem_nut", "stem_cap": "steering_stem_cap",
    "lower_pinch": "under_bracket_bolts", "lower_pinch_prefix": "under_bracket_bolt_",
    "upper_pinch": "upper_bracket_bolts", "upper_pinch_prefix": "upper_bracket_bolt_",
    "upper_damper": "handle_holder_damper", "lower_rubber": "handle_holder_rubber",
    "holder_bolts_lower": "handle_holder_lower_bolt", "holder_washers": "handle_holder_washer",
    "holder_nuts": "handle_holder_nut", "holder_lower": "handle_holder_lower_{s}", "holder_lower_item": "holder_lower",
    "holder_upper": "handle_holder_{s}", "holder_upper_item": "holder_upper", "holder_bolts": "handle_holder_bolts",
    "holder_bolt_prefix": "handle_holder_bolt_", "clip": "upper_bracket_clip", "hose_guide": "brake_hose_guide_lower",
    "fork_cover": "fork_cover_{s}", "fork_cover_item": "fork_cover_item_{s}", "cover_dampers": "headlamp_bracket_damper",
    "reflector_bracket": "side_reflector_bracket_{s}", "reflector_item": "reflector_item_{s}",
    # bar + controls
    "handlebar": "handlebar", "balancer": "handlebar_balancer_{s}", "balancer_item": "balancer",
    "expander": "handlebar_balancer_expander_{s}", "expander_item": "expander", "balancer_nuts": "handlebar_balancer_nut",
    "balancer_screws": "handlebar_balancer_screw", "balancer_washers": "handlebar_balancer_washer",
    "mirror": "rear_view_mirror_{s}", "mirror_item": "mirror_{s}",
    "throttle_grip": "throttle_grip", "throttle_case": "throttle_case", "throttle_screw_1": "throttle_case_screw_1",
    "throttle_screw_2": "throttle_case_screw_2", "brake_lever": "brake_lever", "brake_pivot_bolt": "brake_lever_pivot_bolt",
    "brake_pivot_nut": "brake_lever_pivot_nut", "brake_switch": "front_brake_switch",
    "brake_switch_screw": "front_brake_switch_screw", "knuckle_cover": "knuckle_cover_{s}",
    "knuckle_cover_item": "knuckle_cover_item_{s}", "kc_r_screw": "knuckle_cover_screw_r", "kc_r_washer": "knuckle_cover_washer_r",
    "kc_r_washer2": "knuckle_cover_washer_r_2", "kc_r_nut": "knuckle_cover_nut_r",
    "grip_l": "grip_l", "clutch_holder": "clutch_lever_holder", "clutch_lever": "clutch_lever",
    "clutch_pivot_bolt": "clutch_lever_pivot_bolt", "clutch_washer": "clutch_lever_washer",
    "clutch_spacer": "clutch_lever_spacer", "clutch_nut": "clutch_lever_nut", "clutch_adjuster": "clutch_cable_adjuster",
    "clutch_locknut": "clutch_cable_adjuster_nut", "clutch_clamp_bolt": "clutch_lever_holder_bolt",
    "clutch_switch": "clutch_switch", "kc_l_nut": "knuckle_cover_nut_l", "kc_l_washer": "knuckle_cover_washer_l",
    "kc_l_washer2": "knuckle_cover_washer_l_2", "kc_l_washer3": "knuckle_cover_washer_l_3", "kc_l_nut2": "knuckle_cover_nut_l_2",
    "switch_r": "handle_switch_r", "switch_r_screws": "handle_switch_r_screws", "switch_r_screw_prefix": "handle_switch_r_screw_",
    "switch_l": "handle_switch_l", "switch_l_screws": "handle_switch_l_screws", "switch_l_screw_prefix": "handle_switch_l_screw_",
}

# node -> catalogue item.  Legs: RH = refs 1-22, LH = refs 23-42 (same order, outer tube LH = 24).
LEG = {"damper": (1, 23), "outer_tube": (2, 24), "oil_lock": (3, 25), "slide_metal": (4, 26), "seal_washer": (5, 27),
       "oil_seal": (6, 28), "dust_seal": (7, 29), "stopper_ring": (8, 30), "inner_tube": (9, 31), "bushing": (10, 32),
       "cylinder": (11, 33), "rebound_spring": (12, 34), "piston_ring": (13, 35), "spring": (14, 36),
       "spring_washer": (15, 37), "spacer": (16, 38), "cap_oring": (17, 39), "cap": (18, 40), "cyl_bolt": (19, 41),
       "gasket": (20, 42)}
ITEMS = {}
for role, (rr, rl) in LEG.items():
    ITEMS[NODES[role].format(s="r")] = F + str(rr)
    ITEMS[NODES[role].format(s="l")] = F + str(rl)
for role, ref in (("boot_guide", 43), ("boot_guide_bolt", 44), ("band_lower", 45), ("boot", 46), ("band_upper", 47)):
    for s in "rl":
        ITEMS[NODES[role].format(s=s)] = F + str(ref)
ITEMS.update({
    "axle_holder_r": F + "21", "axle_holder_nuts": F + "22",
    "under_bracket": S + "1", "steering_bearing_lower": S + "2", "steering_bearing_upper": S + "3",
    "steering_nut": S + "4", "brake_hose_guide_lower": S + "5", "under_bracket_bolts": S + "6",
    "upper_bracket": S + "7", "steering_stem_nut": S + "8", "steering_stem_washer": S + "9", "holder_lower": S + "10",
    "handle_holder_lower_bolt": S + "11", "handle_holder_damper": S + "12", "handle_holder_rubber": S + "13",
    "handle_holder_washer": S + "14", "handle_holder_nut": S + "15", "holder_upper": S + "16",
    "handle_holder_bolts": S + "17", "upper_bracket_clip": S + "18", "upper_bracket_bolts": S + "19",
    "fork_cover_item_r": S + "20", "fork_cover_item_l": S + "21", "headlamp_bracket_damper": S + "22",
    "reflector_item_r": S + "23", "reflector_item_l": S + "24", "steering_stem_cap": S + "25",
    "handlebar": H + "1", "balancer": H + "2", "handlebar_balancer_screw": H + "3", "handlebar_balancer_washer": H + "4",
    "expander": H + "5", "handlebar_balancer_nut": H + "6", "mirror_r": H + "7", "mirror_l": H + "8",
    "throttle_grip": RL + "1", "throttle_case": RL + "2", "throttle_case_screw_1": RL + "3",
    "throttle_case_screw_2": RL + "4", "brake_lever": RL + "5", "brake_lever_pivot_bolt": RL + "6",
    "brake_lever_pivot_nut": RL + "7", "front_brake_switch": RL + "8", "front_brake_switch_screw": RL + "9",
    "knuckle_cover_item_r": RL + "10_1", "knuckle_cover_screw_r": RL + "11", "knuckle_cover_washer_r": RL + "12",
    "knuckle_cover_washer_r_2": RL + "13", "knuckle_cover_nut_r": RL + "14",
    "grip_l": LL + "1", "clutch_lever_holder": LL + "2", "clutch_lever": LL + "3", "clutch_lever_pivot_bolt": LL + "4",
    "clutch_lever_washer": LL + "5", "clutch_lever_spacer": LL + "6", "clutch_lever_nut": LL + "7",
    "clutch_cable_adjuster": LL + "8", "clutch_cable_adjuster_nut": LL + "9", "clutch_lever_holder_bolt": LL + "10",
    "clutch_switch": LL + "11", "knuckle_cover_item_l": LL + "12_1", "knuckle_cover_nut_l": LL + "13",
    "knuckle_cover_washer_l": LL + "14", "knuckle_cover_washer_l_2": LL + "15", "knuckle_cover_washer_l_3": LL + "16",
    "knuckle_cover_nut_l_2": LL + "17",
    "handle_switch_r": SW + "1", "handle_switch_r_screws": SW + "2", "handle_switch_l": SW + "3",
    "handle_switch_l_screws": SW + "4",
})

# items bound to a node that another item already owns (colour alternatives share the node)
SHARED = {RL + "10_2": {"nodes": ["knuckle_cover_r"], "of": RL + "10_1",
                        "qtyNote": "colour alternative (WHITE 30H) of 468A-10-1 (BLACK 019): same node, colour via paint slot"},
          LL + "12_2": {"nodes": ["knuckle_cover_l"], "of": LL + "12_1",
                        "qtyNote": "colour alternative (WHITE 30H) of 469A-12-1 (BLACK 019): same node, colour via paint slot"}}

NOT_MODELLED = {
    H + "10": "deferred to MODELING-PLAN step 14 (cables/harness routing): clutch-cable boot sits on the cable end",
    H + "12": "deferred to step 14: cable clamp (09403-09328) position follows the cable routing",
    H + "15": "deferred to step 14: cable clip (09408-00066) position follows the cable routing",
    H + "16": "deferred to step 14: cable tie CLAMP (L:235) position follows the cable routing",
    H + "17": "deferred to step 14: bolt (01550-0612A) of the cable stopper bracket (frame side, routing package)",
}
RUNTIME = {
    H + "9": {"node": "clutch_cable", "reason": "JS cable between clutch_cable_adjuster and the engine clutch arm"},
    H + "11": {"node": "clutch_cable_stopper", "reason": "frame-side cable stopper, placed with the runtime cable (step 14)"},
    H + "13": {"node": "throttle_cable", "reason": "JS cables between throttle_case and the carburettor"},
    H + "14": {"node": "starter_cable", "reason": "JS cable between handle_switch_l (choke) and the carburettor"},
}

MATERIALS = {
    "inner_tube": "forkTube", "bushing": "frictionPlate", "cap": "steel", "seal": "rubber", "spacer": "steel",
    "spring": "darkSteel", "outer_body": "goldForkTube", "outer_foot": "castAlu", "washer": "steel", "ring": "steel",
    "cylinder": "steel", "gasket": "copper", "bolt": "darkSteel", "nut": "darkSteel",
    "boot_guide": "plastic:boot_guide:0xe8e8e4", "boot": "rubber", "band": "stainless", "clamp": "steel",
    "bracket": "castAlu", "bearing": "steel", "plastic": "blackPlastic", "rubber": "rubber", "holder": "blackCastAlu",
    "clip": "blackSteel", "cover": "blackSteel", "handlebar": "blackSteel", "balancer": "blackSteel",
    "grip": "rubber", "switch": "blackPlastic", "lever": "blackCastAlu", "perch": "blackCastAlu", "steel": "steel",
    "knuckle": "blackPlastic", "mirror": "blackPlastic",
}

# explode: (along the steering axis m, lateral outward m, forward m, delay)
EXPLODE = {
    "fork_cap_r": (0.30, 0, 0, 0.2), "fork_cap_l": (0.30, 0, 0, 0.2),
    "fork_cap_o_ring_r": (0.26, 0, 0, 0.25), "fork_cap_o_ring_l": (0.26, 0, 0, 0.25),
    "fork_spacer_r": (0.22, 0, 0, 0.3), "fork_spacer_l": (0.22, 0, 0, 0.3),
    "fork_spring_seat_r": (0.18, 0, 0, 0.3), "fork_spring_seat_l": (0.18, 0, 0, 0.3),
    "fork_spring_r": (0.12, 0.10, 0, 0.35), "fork_spring_l": (0.12, 0.10, 0, 0.35),
    "inner_tube_r": (0.05, 0.22, 0, 0.1), "inner_tube_l": (0.05, 0.22, 0, 0.1),
    "inner_tube_bushing_r": (-0.06, 0.22, 0, 0.4), "inner_tube_bushing_l": (-0.06, 0.22, 0, 0.4),
    "outer_tube_r": (-0.18, 0.05, 0, 0.0), "outer_tube_l": (-0.18, 0.05, 0, 0.0),
    "damper_rod_r": (-0.05, 0.14, 0, 0.45), "damper_rod_l": (-0.05, 0.14, 0, 0.45),
    "rebound_spring_r": (0.00, 0.14, 0, 0.5), "rebound_spring_l": (0.00, 0.14, 0, 0.5),
    "damper_piston_ring_r": (0.02, 0.14, 0, 0.55), "damper_piston_ring_l": (0.02, 0.14, 0, 0.55),
    "oil_lock_piece_r": (-0.10, 0.14, 0, 0.5), "oil_lock_piece_l": (-0.10, 0.14, 0, 0.5),
    "damper_rod_bolt_r": (-0.30, 0.05, 0, 0.3), "damper_rod_bolt_l": (-0.30, 0.05, 0, 0.3),
    "damper_rod_bolt_gasket_r": (-0.26, 0.05, 0, 0.35), "damper_rod_bolt_gasket_l": (-0.26, 0.05, 0, 0.35),
    "fork_dust_seal_r": (0.06, 0.05, 0, 0.3), "fork_dust_seal_l": (0.06, 0.05, 0, 0.3),
    "fork_seal_stopper_ring_r": (0.045, 0.05, 0, 0.35), "fork_seal_stopper_ring_l": (0.045, 0.05, 0, 0.35),
    "fork_oil_seal_r": (0.03, 0.05, 0, 0.4), "fork_oil_seal_l": (0.03, 0.05, 0, 0.4),
    "fork_seal_washer_r": (0.015, 0.05, 0, 0.45), "fork_seal_washer_l": (0.015, 0.05, 0, 0.45),
    "slide_metal_r": (0.0, 0.05, 0, 0.5), "slide_metal_l": (0.0, 0.05, 0, 0.5),
    "fork_boot_r": (0.0, 0.12, 0, 0.1), "fork_boot_l": (0.0, 0.12, 0, 0.1),
    "fork_boot_band_upper_r": (0.02, 0.12, 0, 0.15), "fork_boot_band_upper_l": (0.02, 0.12, 0, 0.15),
    "fork_boot_band_lower_r": (-0.02, 0.12, 0, 0.15), "fork_boot_band_lower_l": (-0.02, 0.12, 0, 0.15),
    "fork_boot_guide_r": (-0.05, 0.10, 0, 0.2), "fork_boot_guide_l": (-0.05, 0.10, 0, 0.2),
    "fork_boot_guide_bolt_r": (-0.05, 0.16, 0, 0.25), "fork_boot_guide_bolt_l": (-0.05, 0.16, 0, 0.25),
    "axle_holder_r": (0, 0, 0.08, 0.2), "axle_holder_nuts": (0, 0, 0.14, 0.25),
    "brake_hose_clamp_front": (0, 0, -0.06, 0.3), "brake_hose_clamp_screw_front": (0, 0, -0.10, 0.35),
    "speedo_cable_guide": (0, 0, -0.06, 0.3), "speedo_cable_guide_bolt": (0, 0, -0.10, 0.35),
    "upper_bracket": (0.16, 0, 0, 0.0), "steering_stem_washer": (0.22, 0, 0, 0.1), "steering_stem_nut": (0.26, 0, 0, 0.1),
    "steering_stem_cap": (0.32, 0, 0, 0.15), "steering_nut": (0.08, 0, 0, 0.2), "steering_bearing_upper": (0.04, 0, 0, 0.25),
    "steering_bearing_lower": (-0.02, 0, 0, 0.3), "under_bracket": (-0.10, 0, 0, 0.0),
    "under_bracket_bolts": (-0.10, 0.08, 0, 0.1), "upper_bracket_bolts": (0.16, 0.08, 0, 0.1),
    "handle_holder_r": (0.30, 0, 0, 0.1), "handle_holder_l": (0.30, 0, 0, 0.1),
    "handle_holder_lower_r": (0.20, 0, 0, 0.1), "handle_holder_lower_l": (0.20, 0, 0, 0.1),
    "handle_holder_bolts": (0.36, 0, 0, 0.15), "handle_holder_damper": (0.18, 0, 0, 0.15),
    "handle_holder_rubber": (0.10, 0, 0, 0.15), "handle_holder_washer": (0.08, 0, 0, 0.2),
    "handle_holder_nut": (0.06, 0, 0, 0.2), "handle_holder_lower_bolt": (0.26, 0, 0, 0.15),
    "fork_cover_r": (0.0, 0.0, 0.10, 0.1), "fork_cover_l": (0.0, 0.0, 0.10, 0.1),
    "headlamp_bracket_damper": (0.0, 0.0, 0.06, 0.15), "side_reflector_bracket_r": (-0.04, 0.08, 0, 0.2),
    "side_reflector_bracket_l": (-0.04, 0.08, 0, 0.2), "brake_hose_guide_lower": (-0.05, 0.06, 0.04, 0.2),
    "upper_bracket_clip": (0.16, 0, 0.05, 0.2),
    "handlebar": (0.24, 0, 0, 0.0), "handlebar_balancer_r": (0.24, 0.10, 0, 0.2), "handlebar_balancer_l": (0.24, 0.10, 0, 0.2),
    "handlebar_balancer_screw": (0.24, 0, 0, 0.3), "handlebar_balancer_washer": (0.24, 0, 0, 0.3),
    "handlebar_balancer_expander_r": (0.24, 0.06, 0, 0.3), "handlebar_balancer_expander_l": (0.24, 0.06, 0, 0.3),
    "handlebar_balancer_nut": (0.24, 0, 0, 0.3),
    "throttle_grip": (0.24, 0.12, 0, 0.2), "grip_l": (0.24, 0.12, 0, 0.2), "throttle_case": (0.28, 0.04, 0.04, 0.25),
    "handle_switch_r": (0.30, 0.02, 0.04, 0.25), "handle_switch_l": (0.30, 0.04, 0.04, 0.25),
    "brake_lever": (0.24, 0.0, 0.10, 0.3), "clutch_lever": (0.24, 0.0, 0.10, 0.3),
    "clutch_lever_holder": (0.30, 0, 0.0, 0.25), "knuckle_cover_r": (0.24, 0.0, 0.20, 0.2),
    "knuckle_cover_l": (0.24, 0.0, 0.20, 0.2), "rear_view_mirror_r": (0.40, 0.04, 0, 0.3),
    "rear_view_mirror_l": (0.40, 0.04, 0, 0.3), "front_brake_switch": (0.20, 0, -0.02, 0.35),
    "clutch_switch": (0.20, 0, -0.02, 0.35),
}


def _pn(why, spec, tag="derived", tol=None):
    d = {"spec": spec, "why": why, "tag": tag}
    if tol is not None:
        d["tol"] = tol
    return d


PN = "Suzuki standard-part number pattern 0xxxx-DDLL (thread d, length L) decoded: "
STD = {
    F + "19": _pn("catalogue name 'BOLT,FORK CYLINDER (10X25)' (521A-19)", {"kind": "bolt-hex", "d": 10, "L": 25}, "oem-manual"),
    F + "41": _pn("catalogue name 'BOLT,FORK CYLINDER (10X25)' (521A-41)", {"kind": "bolt-hex", "d": 10, "L": 25}, "oem-manual"),
    F + "22": _pn("NUT,HOLDER,AXLE 51168-32E40: M6 (axle-holder studs geom.fork.axle_holder.stud_d 6; SM torque 10 N.m "
                  "= M6 class); flange nut assumed", {"kind": "nut-flange", "d": 6}, "estimated", 0.0),
    F + "44": _pn("BOLT,GUIDE,BOOT 51579-32E40: size not in the catalogue; M6 x 20 flange bolt assumed (boot-guide "
                  "clamp lug 22 wide)", {"kind": "bolt-flange", "d": 6, "L": 20}, "estimated", 5.0),
    S + "2": _pn("BEARING 09265-30035 = geom.triple_clamp.bearing 30x52x16 (K6/K7 catalogue 'BEARING (30X52X16)'), "
                 "taper roller (SM)", {"kind": "bearing-taper", "d": 30, "D": 52, "B": 16}, "oem-manual"),
    S + "3": _pn("BEARING 09265-30035 = geom.triple_clamp.bearing 30x52x16 (K6/K7 catalogue 'BEARING (30X52X16)'), "
                 "taper roller (SM)", {"kind": "bearing-taper", "d": 30, "D": 52, "B": 16}, "oem-manual"),
    S + "6": _pn("BOLT 51451-32E40 (lower-bracket pinch bolts x4): K6 catalogue 07130-08407 -> " + PN + "M8 x 40",
                 {"kind": "bolt-flange", "d": 8, "L": 40}, "derived"),
    S + "11": _pn("BOLT 56321-28C00 (handlebar-holder through bolt): M10 (nut 08319-3110A = M10, washer 10.5); "
                  "length fitted to the holder / damper / bracket / rubber / washer / nut stack",
                  {"kind": "bolt-hex", "d": 10, "L": 60}, "estimated", 10.0),
    S + "15": _pn("NUT 08319-3110A: " + PN + "M10", {"kind": "nut", "d": 10}, "derived"),
    S + "17": _pn("BOLT,HANDLE HOLD 51321-31D20: K6 catalogue 01570-0835A -> " + PN + "M8 x 35",
                  {"kind": "bolt-socket", "d": 8, "L": 35}, "derived"),
    S + "19": _pn("BOLT,BRACKET,UPP 51328-32E40: K6 catalogue 01550-1040A -> " + PN + "M10 x 40",
                  {"kind": "bolt-flange", "d": 10, "L": 40}, "derived"),
    H + "3": _pn("SCREW 02122-0660B: " + PN + "M6 x 60", {"kind": "screw", "d": 6, "L": 60}, "derived"),
    H + "6": _pn("NUT,HANDLE BALANCER 56273-10G10: expander wedge nut (custom shape, M6 thread)",
                 {"kind": "nut", "d": 6}, "estimated", 0.0),
    RL + "3": _pn("SCREW 02112-0525B: " + PN + "M5 x 25", {"kind": "screw", "d": 5, "L": 25}, "derived"),
    RL + "4": _pn("SCREW 02112-0520B: " + PN + "M5 x 20", {"kind": "screw", "d": 5, "L": 20}, "derived"),
    RL + "6": _pn("BOLT,BRAKE LEVER PIVOT 57431-05D00: M6 assumed (lever-pivot nut 57433, knuckle screw M5 into its "
                  "head); length = MC boss + lever eye + nut", {"kind": "bolt-hex", "d": 6, "L": 55}, "estimated", 8.0),
    RL + "7": _pn("NUT,LEVER PIVOT 57433-09F00: M6 assumed (matches the pivot bolt)", {"kind": "nut", "d": 6},
                  "estimated", 0.0),
    RL + "9": _pn("SCREW 57465-17C00 (front-brake switch): M4 x 8 assumed", {"kind": "screw", "d": 4, "L": 8},
                  "estimated", 2.0),
    RL + "11": _pn("SCREW 02142-0510B: " + PN + "M5 x 10", {"kind": "screw", "d": 5, "L": 10}, "derived"),
    RL + "14": _pn("NUT 08319-2106A: " + PN + "M6", {"kind": "nut", "d": 6}, "derived"),
    LL + "4": _pn("BOLT,PIVOT 57531-12E30: M6 assumed (nut 08319-2106B = M6); length = boss + eye + washer + spacer + nut",
                  {"kind": "bolt-hex", "d": 6, "L": 40}, "estimated", 8.0),
    LL + "5": _pn("WASHER 57533-12E30: 6.5 x 12 x 1 assumed (M6 pivot)", {"kind": "washer", "d": 6.5, "D": 12, "B": 1.0},
                  "estimated", 1.0),
    LL + "6": _pn("SPACER 57532-12E30: 6.5 x 10 x 6 assumed (pivot spacer under the lever eye)",
                  {"kind": "washer", "d": 6.5, "D": 10, "B": 6.0}, "estimated", 2.0),
    LL + "7": _pn("NUT 08319-2106B: " + PN + "M6", {"kind": "nut", "d": 6}, "derived"),
    LL + "10": _pn("BOLT 01547-0620B: " + PN + "M6 x 20", {"kind": "bolt-flange", "d": 6, "L": 20}, "derived"),
    LL + "13": _pn("NUT 08313-1006B: " + PN + "M6 (cap nut family 08313)", {"kind": "nut", "d": 6}, "derived"),
    LL + "16": _pn("WASHER 09169-06055: 6.5 x 13 x 1 assumed (09169-06 = 6 mm washer family)",
                   {"kind": "washer", "d": 6.5, "D": 13, "B": 1.0}, "estimated", 1.0),
    LL + "17": _pn("NUT 08319-2106A: " + PN + "M6", {"kind": "nut", "d": 6}, "derived"),
    SW + "4": _pn("SCREW 02112-0545B: " + PN + "M5 x 45", {"kind": "screw", "d": 5, "L": 45}, "derived"),
    MC + "16": _pn("SCREW 02142-0620A: " + PN + "M6 x 20", {"kind": "screw", "d": 6, "L": 20}, "derived"),
}

CFG = {
    "bike": "dr650se", "maker": "suzuki", "assembly": "fork_steering",
    "glb": "public/models/dr650se_fork_steering.glb",
    "keys": {"fork": "geom.fork", "tc": "geom.triple_clamp", "hb": "geom.handlebar", "ctl": "geom.controls"},
    "roles": {
        "steer_origin": "chassis.head.bottom", "steer_axis_dir": "chassis.steering_axis.direction",
        "axle": "chassis.front_axle", "steer_ground": "chassis.steering_axis.ground_point",
        "axle_lead": "fork.axle_lead", "clamp_offset": "chassis.clamp_offset.mm", "fork_spacing": "fork.spacing",
        "head_top": "chassis.head.top", "stroke": "fork.stroke", "tube_od": "fork.tube.od",
        "slider_od": "fork.slider.od", "slider_bore": "fork.slider.bore", "axle_d": "wheel.front.axle.dia",
        "lug_inner_lat": "geom.front_fork.lug_inner_lat", "lug_t": "geom.front_fork.lug_t",
        "fork.caliper_lug_t1": "geom.front_fork.caliper_lug_t1", "fork.caliper_lug_t2": "geom.front_fork.caliper_lug_t2",
        "frame_head_top": "frame.head_tube.top", "frame_head_bottom": "frame.head_tube.bottom",
        "head_tube_bottom_v": "geom.frame.head_tube.bottom_t",
        "bar_d": "handlebar.dia", "grip": "rider.grip_r", "span": "handlebar.span",
        "mc_inboard": "geom.brake.front.mc.inboard_from_grip", "mc_body_w": "geom.brake.front.mc.body_w",
        "mc_body_len": "geom.brake.front.mc.body_len", "mc_body_h": "geom.brake.front.mc.body_h",
        "mc_lever_boss_r": "geom.brake.front.mc.lever_boss_r", "mirror_top": "geom.controls.mirror.top",
    },
    "axle_holder_side": "R", "caliper_side": "L", "caliper_bolt_item": "a_535a_front_caliper__r15",
    "hose_clamp": [{"side": "L", "node": "brake_hose_clamp_front", "item": MC + "15",
                    "screw_node": "brake_hose_clamp_screw_front", "screw_item": MC + "16"},
                   {"side": "R", "node": "speedo_cable_guide", "item": "a_330a_speedometer__r14", "group": "front",
                    "screw_node": "speedo_cable_guide_bolt", "screw_item": "a_330a_speedometer__r15"}],
    "slots": {"boot": "fork_boot", "knuckle_cover": "paint_body", "boot_guide": "plastic_trim"},
    "nodes": NODES, "items": ITEMS, "materials": MATERIALS, "explode": EXPLODE, "std_override": STD,
    "not_modelled": NOT_MODELLED, "runtime": RUNTIME, "shared": SHARED,
}

RIG_PARENT = {"rig_steer": "steer", "rig_fork_slider": "forkSlider", "rig_front_wheel": "frontWheel"}
ASSEMBLIES = ("a_521a_front_fork_damper", "a_524a_steering_stem", "a_462a_handlebar", "a_468a_rh_handle_lever",
              "a_469a_lh_handle_lever", "a_355a_handle_switch")


def write_bindings(man, path):
    """bindings/dr650se.json: lock every item of 521A / 524A / 462A / 468A / 469A / 355A (+ the 537A-15/16 hose
    clamp deferred here by the front-wheel pilot) to the nodes of this manifest.  Only those items are touched;
    the file is re-read right before writing (other packages edit it too).  Every item of the covered
    assemblies must end up decided (modelled node, alias, runtime or not-modelled with a reason)."""
    recs = {r["node"]: r for r in man["parts"] + man["groups"]}

    def rig_parent(node):
        while node in recs:
            node = recs[node]["parent"]
        return RIG_PARENT.get(node, "root")
    by_item = {}
    for r in man["parts"] + man["groups"]:
        if r.get("item"):
            by_item.setdefault(r["item"], []).append(r)
    out = {}
    for it, rs in by_item.items():
        r0 = rs[0]
        b = {"modelled": r0.get("modelled") or "full"}
        if len(rs) == 1 and "instances" in r0:                 # GPU-instanced hardware group
            b["nodes"] = [i["node"] for i in r0["instances"]]
            b["instancing"] = {"mesh": r0["node"], "count": len(r0["instances"])}
        else:
            b["nodes"] = [r["node"] for r in rs]
        sides = {r.get("side") for r in rs if r.get("side")}
        side = "LR" if sides == {"L", "R"} else (sides.pop() if len(sides) == 1 else None)
        if side:
            b["side"] = side
        b.update({"rigParent": rig_parent(r0["node"]), "params": it.split("__")[0],
                  "paintSlot": r0.get("slot"), "lod": r0.get("lod") or "exterior",
                  "explode": [float(x) for x in r0.get("explode", (0, 0, 0))],
                  "explodeDelay": float(r0.get("explodeDelay", 0.0))})
        if r0.get("glb") is None and "instances" not in r0:
            b["qtyNote"] = "ASSY item: one parent node; its physical pieces are child nodes"
        if r0.get("qtyNote"):
            b["qtyNote"] = r0["qtyNote"]
        out[it] = {"binding": b, "proposedNode": r0["node"], "locked": True}
    for it, sh in man.get("shared", {}).items():
        out[it] = {"binding": {"modelled": "alias", "aliasOf": sh["of"], "reason": sh["qtyNote"]},
                   "proposedNode": sh["nodes"][0], "locked": True}
    for it, why in man.get("notModelled", {}).items():
        out[it] = {"binding": {"modelled": "not-modelled", "reason": why}, "proposedNode": None, "locked": True}
    for it, r in man.get("runtime", {}).items():
        out[it] = {"binding": {"modelled": "runtime", "reason": r["reason"], "rigParent": "root"},
                   "proposedNode": r["node"], "locked": True}
    import json as _json
    cat = _json.load(open(os.path.join(REPO, "src", "data", "catalog", "dr650se.catalog.json")))
    missing = [i["id"] for a in cat["assemblies"] if a["id"] in ASSEMBLIES for i in a["items"] if i["id"] not in out]
    if missing:
        raise RuntimeError(f"items of the covered assemblies without a decision: {missing}")
    data = _json.load(open(path))
    for it, e in out.items():
        data["items"][it] = e
    counts = {}
    for v in data["items"].values():
        m = (v.get("binding") or {}).get("modelled")
        if m:
            counts[m] = counts.get(m, 0) + 1
    if "statusCounts" in data:
        data["statusCounts"] = counts
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        _json.dump(data, f, indent=1, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)
    return len(out)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(REPO, "build", "cad", "dr650se", "fork_steering")
    path, man = build(CFG, out)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} instanced groups, "
          f"{len(man['templates'])} templates, {man['seconds']} s; estimated keys {len(man['estimatedUsed'])}, "
          f"unverified {len(man['unverifiedUsed'])}, hygiene errors {len(man['paramHygieneErrors'])}")
    if "--bindings" in sys.argv:
        bf = os.path.join(REPO, "tools", "asset-pipeline", "bindings", "dr650se.json")
        print(f"bindings: {write_bindings(man, bf)} items locked in {os.path.relpath(bf, REPO)}")
