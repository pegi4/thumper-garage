"""DR650SE rear wheel + sprocket + disc + caliper + master cylinder (CAD step of MODELING-PLAN 5.2 step 3).

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/rear_wheel.py [out_dir]

Catalogue: M1 2021 fiche 550A REAR WHEEL, 555A REAR CALIPER, 558A REAR MASTER CYLINDER.  The brake pedal
is on 407A (frame / stand package) and is not built here.  Node names follow DATA-MODEL section 8.
Every dimension comes from params/dr650se (tags kept in the manifest and the node extras); this file
only maps roles to keys, nodes to catalogue items, materials (src/core/materials.js names), explode
vectors (app frame, metres, bike-root space) and the part-number decodes of unnamed fasteners.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                         # tools/asset-pipeline/cad
from lib.rear_wheel_build import build_rear, REPO                 # noqa: E402

W, C, MC = "a_550a_rear_wheel__r", "a_555a_rear_caliper__r", "a_558a_rear_master_cylinder__r"

NODES = {
    "hub": "hub_rear", "hub_collar": "hub_spacer_rear", "bearing_l": "hub_bearing_rear_l",
    "bearing_r": "hub_bearing_rear_r", "seal_r": "hub_seal_rear_r", "disc": "disc_rear",
    "disc_bolts": "disc_bolts_rear", "disc_bolt_prefix": "disc_bolt_rear_", "axle": "axle_rear",
    "spacer_r": "axle_spacer_rear_r", "spacer_l": "axle_spacer_rear_l", "axle_washer": "axle_washer_rear",
    "axle_nut": "axle_nut_rear", "sprocket": "sprocket_rear", "sprocket_bolts": "sprocket_bolts_rear",
    "sprocket_bolt_prefix": "sprocket_bolt_rear_", "sprocket_washers": "sprocket_washers_rear",
    "sprocket_washer_prefix": "sprocket_washer_rear_", "sprocket_nuts": "sprocket_nuts_rear",
    "sprocket_nut_prefix": "sprocket_nut_rear_", "adjuster_r": "axle_adjuster_rear_r",
    "drum": "sprocket_drum_rear", "absorbers": "cush_rubbers_rear", "absorber_prefix": "cush_rubber_rear_",
    "retainer": "sprocket_drum_retainer_rear", "drum_bearing": "drum_bearing_rear", "drum_seal": "drum_seal_rear",
    "rim": "rim_rear", "spokes": "spokes_rear", "spoke_prefix": "spoke_rear_", "tyre": "tyre_rear",
    "tube": "tube_rear", "rim_band": "tube_protector_rear", "caliper": "caliper_rear",
}
CAL = {
    "body": "caliper_housing_rear", "piston_set": "caliper_pistons_rear", "piston": "caliper_piston_rear_1",
    "seals": "caliper_seals_rear", "pad_spring": "caliper_pad_spring_rear", "boot_bolt": "caliper_boot_rear_a",
    "slide_bolt": "caliper_bolt_rear", "boot_pin": "caliper_boot_rear_b", "slide_pin": "caliper_pin_rear",
    "bracket": "caliper_bracket_rear", "retainer": "caliper_bracket_retainer_rear",
    "hanger_prefix": "caliper_hanger_pin_rear_", "hanger_item": C + "11", "bleeder": "caliper_bleeder_rear",
    "bleeder_cap": "caliper_bleeder_cap_rear", "pads": "brake_pads_rear", "cover": "caliper_cover_rear",
}
MCC = {
    "mc": "master_cylinder_rear", "body": "mc_body_rear", "piston": "mc_piston_rear", "boot": "mc_boot_rear",
    "yoke": "mc_yoke_rear", "push_rod": "mc_push_rod_rear", "nut_prefix": "mc_rod_nut_rear_", "nut_item": MC + "6",
    "connector": "mc_connector_rear", "o_ring": "mc_o_ring_rear", "circlip": "mc_circlip_rear",
    "screws": "mc_screws_rear", "screw_prefix": "mc_screw_rear_", "screws_item": MC + "10",
    "pin": "mc_yoke_pin_rear", "pin_item": MC + "11", "washer": "mc_yoke_washer_rear", "washer_item": MC + "12",
    "cotter": "mc_cotter_pin_rear", "cotter_item": MC + "13",
    "reservoir": "brake_reservoir_rear", "reservoir_body": "reservoir_body_rear",
    "reservoir_diaphragm": "reservoir_diaphragm_rear", "reservoir_plate": "reservoir_plate_rear",
    "reservoir_cap": "reservoir_cap_rear", "reservoir_guard": "reservoir_guard_rear",
    "reservoir_bolt": "reservoir_bolt_rear", "reservoir_bolt_item": MC + "18",
    "clips": "reservoir_hose_clips_rear", "clip_prefix": "reservoir_hose_clip_rear_", "clips_item": MC + "21",
    "unions": "brake_unions_rear", "union_prefix": "brake_union_rear_", "unions_item": MC + "23",
    "bwashers": "brake_washers_rear", "bwasher_prefix": "brake_washer_rear_", "bwashers_item": MC + "24",
    "guides": "brake_hose_guides_rear", "guide_prefix": "brake_hose_guide_rear_", "guides_item": MC + "25",
    "guide_screws": "brake_hose_guide_screws_rear", "guide_screw_prefix": "brake_hose_guide_screw_rear_",
    "guide_screws_item": MC + "26",
}
ITEMS = {
    "hub_rear": W + "1", "hub_spacer_rear": W + "2", "hub_bearing_rear_l": W + "3", "hub_bearing_rear_r": W + "3",
    "hub_seal_rear_r": W + "4", "disc_rear": W + "5", "disc_bolts_rear": W + "6", "axle_rear": W + "7",
    "axle_spacer_rear_r": W + "8", "axle_spacer_rear_l": W + "9", "axle_washer_rear": W + "10", "axle_nut_rear": W + "11",
    "sprocket_rear": W + "12", "sprocket_bolts_rear": W + "13", "sprocket_washers_rear": W + "14",
    "sprocket_nuts_rear": W + "15", "axle_adjuster_rear_r": W + "16", "sprocket_drum_rear": W + "17",
    "cush_rubbers_rear": W + "18", "sprocket_drum_retainer_rear": W + "19", "drum_bearing_rear": W + "20",
    "drum_seal_rear": W + "21", "rim_rear": W + "22", "spokes_rear": W + "23", "tyre_rear": W + "24",
    "tube_rear": W + "25", "tube_protector_rear": W + "26",
    "caliper_rear": C + "1", "caliper_pistons_rear": C + "2", "caliper_seals_rear": C + "3",
    "caliper_pad_spring_rear": C + "4", "caliper_boot_rear_a": C + "5", "caliper_bolt_rear": C + "6",
    "caliper_boot_rear_b": C + "7", "caliper_pin_rear": C + "8", "caliper_bracket_rear": C + "9",
    "caliper_bracket_retainer_rear": C + "10", "caliper_bleeder_rear": C + "12", "caliper_bleeder_cap_rear": C + "13",
    "brake_pads_rear": C + "14", "caliper_cover_rear": C + "15",
    "master_cylinder_rear": MC + "1", "mc_piston_rear": MC + "2", "mc_boot_rear": MC + "3", "mc_yoke_rear": MC + "4",
    "mc_push_rod_rear": MC + "5", "mc_connector_rear": MC + "7", "mc_o_ring_rear": MC + "8", "mc_circlip_rear": MC + "9",
    "brake_reservoir_rear": MC + "14", "reservoir_diaphragm_rear": MC + "15", "reservoir_plate_rear": MC + "16",
    "reservoir_cap_rear": MC + "17", "reservoir_guard_rear": MC + "19",
}
NOT_MODELLED = {
    MC + "20": "runtime: reservoir hose is generated in JS between the reservoir nozzle and the MC connector",
    MC + "22": "runtime: rear brake hose is generated in JS between the two banjo unions (MODELING-PLAN JS primitives)",
}
MATERIALS = {
    "hub": "castAlu", "rim": "aluminum", "rim_band": "rubber", "spokes": "steel", "bearing": "steel",
    "seal": "rubber", "collar": "steel", "axle": "steel", "disc": "discSteel", "bolt": "darkSteel",
    "washer_steel": "zincBolt", "tyre": "tire", "tube": "rubber", "drum": "castAlu", "absorber": "rubber",
    "sprocket": "steel", "adjuster": "steel", "caliper": "castAlu", "caliper_bracket": "castAlu",
    "pads": "frictionPlate", "spring": "stainless", "pin": "steel", "boot": "rubber", "bleeder": "steel",
    "seal_c": "rubber", "piston": "stainless", "mc": "blackCastAlu", "mc_inner": "steel", "washer": "aluminum",
    "reservoir": "greyPlastic", "bracket_steel": "blackSteel",
}
MATERIALS["seal"] = "rubber"
# explode: app-frame metres in bike-root space (wheel parts slide along the axle, brake parts outward)
EXPLODE = {
    "tyre_rear": ((0.0, 0.0, 0.42), 0.0), "tube_rear": ((0.0, 0.0, 0.30), 0.1),
    "tube_protector_rear": ((0.0, 0.0, 0.20), 0.15), "axle_rear": ((0.0, 0.0, -0.55), 0.0),
    "axle_nut_rear": ((0.0, 0.0, 0.50), 0.0), "axle_washer_rear": ((0.0, 0.0, 0.44), 0.05),
    "axle_adjuster_rear_r": ((0.0, 0.0, 0.38), 0.1), "axle_spacer_rear_r": ((0.0, 0.0, 0.30), 0.15),
    "axle_spacer_rear_l": ((0.0, 0.0, -0.36), 0.15), "sprocket_drum_retainer_rear": ((0.0, 0.0, -0.30), 0.3),
    "hub_seal_rear_r": ((0.0, 0.0, 0.17), 0.3), "hub_bearing_rear_l": ((0.0, 0.0, -0.10), 0.4),
    "hub_bearing_rear_r": ((0.0, 0.0, 0.13), 0.35), "hub_spacer_rear": ((0.0, 0.10, 0.0), 0.4),
    "disc_rear": ((0.0, 0.0, 0.22), 0.2), "disc_bolts_rear": ((0.0, 0.0, 0.32), 0.1),
    "sprocket_drum_rear": ((0.0, 0.0, -0.20), 0.2), "drum_bearing_rear": ((0.0, 0.0, -0.26), 0.35),
    "drum_seal_rear": ((0.0, 0.0, -0.30), 0.35), "cush_rubbers_rear": ((0.0, 0.0, -0.12), 0.3),
    "sprocket_rear": ((0.0, 0.0, -0.30), 0.15), "sprocket_bolts_rear": ((0.0, 0.0, -0.38), 0.1),
    "sprocket_washers_rear": ((0.0, 0.0, -0.14), 0.25), "sprocket_nuts_rear": ((0.0, 0.0, -0.10), 0.25),
    "caliper_rear": ((0.0, 0.10, 0.36), 0.0), "caliper_bracket_rear": ((0.0, 0.0, 0.22), 0.25),
    "caliper_bracket_retainer_rear": ((0.0, 0.0, 0.28), 0.3), "brake_pads_rear": ((0.0, 0.0, -0.05), 0.4),
    "caliper_pistons_rear": ((0.0, 0.0, 0.05), 0.45), "caliper_seals_rear": ((0.0, 0.0, 0.08), 0.5),
    "caliper_bolt_rear": ((0.0, 0.0, -0.08), 0.3), "caliper_pin_rear": ((0.0, 0.0, -0.08), 0.3),
    "caliper_hanger_pin_rear_1": ((0.0, 0.0, 0.07), 0.35), "caliper_cover_rear": ((0.0, 0.0, 0.05), 0.3),
    "master_cylinder_rear": ((0.0, -0.06, 0.16), 0.0), "brake_reservoir_rear": ((0.0, 0.12, 0.12), 0.0),
    "reservoir_cap_rear": ((0.0, 0.06, 0.0), 0.3), "reservoir_guard_rear": ((0.0, 0.10, 0.0), 0.2),
    "mc_screws_rear": ((0.0, 0.0, 0.08), 0.2), "mc_yoke_pin_rear": ((0.0, 0.0, -0.06), 0.3),
    "mc_cotter_pin_rear": ((0.0, 0.0, 0.06), 0.3), "brake_unions_rear": ((0.0, 0.06, 0.0), 0.3),
    "brake_washers_rear": ((0.0, 0.04, 0.0), 0.35), "brake_unions_rear_caliper": ((0.0, 0.0, 0.08), 0.3),
    "brake_washers_rear_caliper": ((0.0, 0.0, 0.05), 0.35), "brake_hose_guides_rear": ((0.0, 0.08, 0.0), 0.2),
    "brake_hose_guide_screws_rear": ((0.0, 0.12, 0.0), 0.2), "reservoir_hose_clips_rear": ((0.06, 0.0, 0.0), 0.3),
}

DECODE = ("Suzuki standard-part number decoded (no size in the catalogue name): {}; size estimated from the "
          "number and the mating part, not stated in the fiche")
CFG = {
    "bike": "dr650se", "maker": "suzuki", "assembly": "rear_wheel",
    "glb": "public/models/dr650se_rear_wheel.glb",
    # swingarm arm inner face z = 97.6 - 0.0375 x (axle frame, mm; swingarm_shock GLB) - 0.3 clearance - 0.8 (the
    # retainer clip's lip): the caliper bracket is thinned to it where it runs beside the arm
    # (rear_wheel_build._caliper; FR3 2026-12-17)
    "bracket_arm_inner_z": [96.5, -0.0375],
    # left spacer outer face: left arm inner face at the axle 97.6 (swingarm_shock GLB, vs the shared nominal
    # swingarm.inner_lat 98) - 0.3
    "spacer_l_outer_z": 97.3,
    # hose guide (558A-25) loop 9.5 mm outboard of its M5 pan screw (558A-26, head d 9.5): with the loop straight over
    # the screw the brake hose (OD 8) runs through the screw head (cable routing 2026-12-18; estimated, +-2)
    "hose_guide_loop_off": 9.5,
    "roles": {
        "axle": "chassis.rear_axle", "pivot": "chassis.swingarm.pivot", "chain_line": "drive.chain_line_z_mm",
        "sprocket.teeth": "drive.sprocket.rear.teeth", "sprocket.centre_bore": "drive.sprocket.rear.centre_bore",
        "sprocket.bolt_pcd": "drive.sprocket.rear.bolt_pcd", "sprocket.bolts": "drive.sprocket.rear.bolts",
        "sprocket.bolt_hole": "drive.sprocket.rear.bolt_hole", "chain.pitch": "drive.chain.pitch",
        "chain.roller_dia": "drive.chain.roller_dia", "swingarm.beam_height": "swingarm.beam_height",
    },
    "std_override": {
        W + "3": {"spec": {"kind": "bearing-ball", "designation": "6204"},
                  "why": "part no 08123-6204B: Suzuki standard-bearing number 08123- + ISO designation 6204 "
                         "(550A ref 3); matches wheel.rear.hub.bearing 20x47x14"},
        W + "20": {"spec": {"kind": "bearing-ball", "designation": "6205"},
                   "why": "part no 08123-6205B: Suzuki standard-bearing number 08123- + ISO designation 6205 "
                          "(550A ref 20); matches wheel.rear.drum.bearing 25x52x15"},
        W + "14": {"spec": {"kind": "washer", "d": 8}, "tag": "estimated", "tol": 1.0,
                   "why": DECODE.format("08322-0108B = plain washer for d = 8 (mates the 8X30.5 sprocket bolt, "
                                        "550A ref 13); ISO 7089 8.4x16x1.6 assumed")},
        W + "15": {"spec": {"kind": "nut", "d": 8}, "tag": "estimated", "tol": 1.0,
                   "why": DECODE.format("08319-3108A = hex nut M8 (sprocket bolt 8X30.5, 550A ref 13)")},
        W + "11": {"spec": {"kind": "nut", "d": 18}, "tag": "estimated", "tol": 2.0,
                   "why": DECODE.format("08319-2118A = hex nut M18 (axle thread; washer 19X32X3.2 ref 10 fits M18); "
                                        "DIN 934 s27 m15 assumed")},
        MC + "18": {"spec": {"kind": "bolt-flange", "d": 6, "L": 16}, "tag": "estimated", "tol": 2.0,
                    "why": DECODE.format("01550-0616A = flange bolt M6 x 16 (Suzuki 01550-dd LL scheme)")},
        MC + "26": {"spec": {"kind": "screw", "d": 5, "L": 10}, "tag": "estimated", "tol": 2.0,
                    "why": DECODE.format("02142-0510A = pan screw M5 x 10 (guide hole 5.5, 558A ref 25)")},
        MC + "13": {"spec": {"kind": "cotter-pin", "d": 2, "L": 15}, "tag": "estimated", "tol": 1.0,
                    "why": DECODE.format("04111-2015A = cotter pin 2.0 x 15 (yoke pin 8X20, 558A ref 11)")},
    },
    "nodes": NODES, "items": ITEMS, "materials": MATERIALS, "explode": EXPLODE,
    "caliper_components": CAL, "mc_components": MCC, "not_modelled": NOT_MODELLED,
    "runtime": {
        MC + "22": {"node": "brake_hose_rear", "from": "brake_union_rear_1", "to": "brake_union_rear_2"},
        MC + "20": {"node": "reservoir_hose_rear", "from": "reservoir_hose_clip_rear_1", "to": "reservoir_hose_clip_rear_2"},
    },
    "out_of_scope": {"brake_pedal": "FIG.407A (frame / stand package): pedal, pedal spring, pivot bolt"},
}

if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "build", "cad", "dr650se", "rear_wheel")
    path, man = build_rear(CFG, out)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} instanced groups, "
          f"{len(man['templates'])} templates, {man['seconds']} s; estimated keys {len(man['estimatedUsed'])}, "
          f"unverified {len(man['unverifiedUsed'])}")
    print("checks:", {k: v for k, v in man.get("checks", {}).items() if k != "lacing"})
    print("lacing:", {k: v for k, v in man["checks"]["lacing"].items() if k != "nodes"})
