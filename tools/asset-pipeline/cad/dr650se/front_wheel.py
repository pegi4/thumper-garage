"""DR650SE front wheel + disc + caliper + master cylinder (CAD step of MODELING-PLAN 5.2 step 2).

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/front_wheel.py [out_dir]

Catalogue: M1 2021 fiche 530A FRONT WHEEL, 535A FRONT CALIPER, 537A FRONT MASTER CYLINDER.
Node names follow DATA-MODEL section 8.  Every dimension comes from params/dr650se (tags kept in
the manifest and the node extras); this file only maps roles to keys, nodes to catalogue items,
materials (src/core/materials.js names) and explode vectors (app frame, metres, bike-root space).
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                         # tools/asset-pipeline/cad
from lib.front_wheel_build import build, REPO                     # noqa: E402

F, C, MC = "a_530a_front_wheel__r", "a_535a_front_caliper__r", "a_537a_front_master_cylinder__r"


def bearing(pv):
    return {"d": pv.mm("wheel.front.hub.bearing.id"), "D": pv.mm("wheel.front.hub.bearing.od"),
            "B": pv.mm("wheel.front.hub.bearing.width")}


def seal_l(pv):
    return {"d": pv.mm("wheel.front.hub.seal_lh.id"), "D": pv.mm("wheel.front.hub.seal_lh.od"),
            "B": pv.mm("wheel.front.hub.seal_lh.width")}


NODES = {
    "hub": "hub_front", "hub_collar": "hub_spacer_front", "bearing_l": "hub_bearing_front_l",
    "bearing_r": "hub_bearing_front_r", "seal_l": "hub_seal_front_l", "axle": "axle_front",
    "collar_l": "axle_spacer_front_l", "speedo": "speedo_drive", "disc": "disc_front",
    "disc_bolts": "disc_bolts_front", "disc_bolt_prefix": "disc_bolt_front_", "tyre": "tyre_front",
    "tube": "tube_front", "rim_band": "tube_protector_front", "rim": "rim_front", "spokes": "spokes_front",
    "spoke_prefix": "spoke_front_", "caliper": "caliper_front", "mc": "master_cylinder_front",
}
CAL = {
    "body": "caliper_housing_front", "piston_set": "caliper_pistons_front", "piston_prefix": "caliper_piston_front_",
    "seals": "caliper_seals_front", "pad_spring": "caliper_pad_spring_front", "boot_a": "caliper_boot_front_a",
    "slide_pin_a": "caliper_pin_front_a", "boot_b": "caliper_boot_front_b", "slide_pin_b": "caliper_pin_front_b",
    "hanger_pin": "caliper_hanger_pin_front", "pin_plug": "caliper_pin_plug_front",
    "bracket": "caliper_bracket_front", "bleeder": "caliper_bleeder_front",
    "bleeder_cap": "caliper_bleeder_cap_front", "pads": "brake_pads_front",
    "bolts": "caliper_bolts_front", "bolt_prefix": "caliper_bolt_front_", "bolt_items": [C + "15", C + "15"],
}
MCC = {
    "body": "mc_body_front", "piston": "mc_piston_front", "boot": "mc_boot_front", "diaphragm": "mc_diaphragm_front",
    "plate": "mc_diaphragm_plate_front", "cap": "mc_cap_front", "cap_screw_prefix": "mc_cap_screw_front_",
    "cap_screw_item": MC + "7", "holder": "mc_holder_front", "bolts": "mc_holder_bolts_front",
    "bolt_prefix": "mc_holder_bolt_front_", "bolts_item": MC + "9", "separator": "mc_separator_front",
    "plate_inner": "mc_plate_front", "unions": "brake_unions_front", "union_prefix": "brake_union_front_",
    "unions_item": MC + "12", "washers": "brake_washers_front", "washer_prefix": "brake_washer_front_",
    "washers_item": MC + "13",
}
ITEMS = {
    "hub_front": F + "1", "hub_spacer_front": F + "2", "hub_bearing_front_l": F + "3", "hub_bearing_front_r": F + "3",
    "hub_seal_front_l": F + "4", "axle_front": F + "5", "axle_spacer_front_l": F + "6", "speedo_drive": F + "7",
    "disc_front": F + "8", "disc_bolts_front": F + "9", "tyre_front": F + "10", "tube_front": F + "11",
    "tube_protector_front": F + "12", "rim_front": F + "13", "spokes_front": F + "14",
    "caliper_front": C + "1", "caliper_pistons_front": C + "2", "caliper_seals_front": C + "3",
    "caliper_pad_spring_front": C + "4", "caliper_boot_front_a": C + "5", "caliper_pin_front_a": C + "6",
    "caliper_boot_front_b": C + "7", "caliper_pin_front_b": C + "8", "caliper_hanger_pin_front": C + "9",
    "caliper_pin_plug_front": C + "10", "caliper_bracket_front": C + "11", "caliper_bleeder_front": C + "12",
    "caliper_bleeder_cap_front": C + "13", "brake_pads_front": C + "14", "caliper_bolts_front": C + "15",
    "master_cylinder_front": MC + "1", "mc_piston_front": MC + "2", "mc_boot_front": MC + "3",
    "mc_diaphragm_front": MC + "4", "mc_diaphragm_plate_front": MC + "5", "mc_cap_front": MC + "6",
    "mc_holder_front": MC + "8", "mc_separator_front": MC + "10", "mc_plate_front": MC + "11",
}
NOT_MODELLED = {
    F + "15_1": "BALANCER (20G): fitted as required (AR) - no fixed position",
    F + "15_2": "BALANCER (30G): fitted as required (AR) - no fixed position",
    MC + "14": "runtime: brake hose is generated in JS between the two banjo unions (MODELING-PLAN JS primitives)",
    MC + "15": "deferred: hose clamp sits on the fork (front-fork package, step 4)",
    MC + "16": "deferred: clamp screw sits on the fork (front-fork package, step 4)",
}
MATERIALS = {
    "hub": "castAlu", "rim": "aluminum", "rim_band": "rubber", "spokes": "steel", "bearing": "steel",
    "seal": "rubber", "collar": "aluminum", "axle": "steel", "speedo": "castAlu", "disc": "discSteel",
    "bolt": "darkSteel", "tyre": "tire", "tube": "rubber", "caliper": "castAlu", "caliper_bracket": "castAlu",
    "pads": "frictionPlate", "spring": "stainless", "pin": "steel", "boot": "rubber", "bleeder": "steel",
    "piston": "stainless", "mc": "blackCastAlu", "mc_inner": "steel", "washer": "aluminum",
}
# explode: app-frame metres in bike-root space (wheel parts slide along the axle, brake parts outward)
EXPLODE = {
    "tyre_front": ((0.0, 0.0, 0.42), 0.0), "tube_front": ((0.0, 0.0, 0.30), 0.1),
    "tube_protector_front": ((0.0, 0.0, 0.20), 0.15), "axle_front": ((0.0, 0.0, 0.55), 0.0),
    "speedo_drive": ((0.0, 0.0, 0.24), 0.1), "axle_spacer_front_l": ((0.0, 0.0, -0.30), 0.1),
    "hub_seal_front_l": ((0.0, 0.0, -0.17), 0.3), "hub_bearing_front_l": ((0.0, 0.0, -0.12), 0.35),
    "hub_bearing_front_r": ((0.0, 0.0, 0.14), 0.35), "hub_spacer_front": ((0.0, 0.10, 0.0), 0.4),
    "disc_front": ((0.0, 0.0, -0.22), 0.2), "disc_bolts_front": ((0.0, 0.0, -0.34), 0.1),
    "caliper_front": ((-0.06, 0.04, -0.40), 0.0), "caliper_bracket_front": ((0.0, 0.0, -0.10), 0.3),
    "brake_pads_front": ((0.0, 0.0, 0.06), 0.4), "caliper_pistons_front": ((0.0, 0.0, -0.05), 0.45),
    "caliper_bolts_front": ((0.0, 0.0, -0.16), 0.2), "caliper_seals_front": ((0.0, 0.0, -0.08), 0.5),
    "master_cylinder_front": ((0.0, 0.12, 0.10), 0.0), "mc_cap_front": ((0.0, 0.08, 0.0), 0.3),
    "mc_holder_front": ((-0.06, 0.0, 0.0), 0.3), "mc_holder_bolts_front": ((-0.10, 0.0, 0.0), 0.2),
    "brake_unions_front": ((0.0, -0.06, 0.0), 0.3), "brake_washers_front": ((0.0, -0.04, 0.0), 0.35),
    "brake_unions_front_caliper": ((0.0, 0.0, -0.08), 0.3), "brake_washers_front_caliper": ((0.0, 0.0, -0.05), 0.35),
}

CFG = {
    "bike": "dr650se", "maker": "suzuki", "assembly": "front_wheel",
    "glb": "public/models/dr650se_front_wheel.glb",
    "roles": {
        "axle": "chassis.front_axle", "steer_origin": "chassis.head.bottom",
        "steer_axis_dir": "chassis.steering_axis.direction", "fork.slider_od": "fork.slider.od",
        "grip_r": "rider.grip_r", "mc.bore": "brake.front.master_cyl.bore",
    },
    "bearing": bearing, "seal_l": seal_l, "seal_r": None,
    "axle_d": lambda pv: pv.mm("wheel.front.axle.dia"),
    "std_override": {F + "3": {"spec": {"kind": "bearing-ball", "designation": "6003"},
                               "why": "part no 08123-6003B: Suzuki standard-bearing number 08123- + ISO designation "
                                      "6003 (530A ref 3); matches wheel.front.hub.bearing 17x35x10"}},
    "nodes": NODES, "items": ITEMS, "materials": MATERIALS, "explode": EXPLODE,
    "caliper": True, "caliper_components": CAL, "master_cylinder": True, "mc_components": MCC,
    "not_modelled": NOT_MODELLED,
    "runtime": {MC + "14": {"node": "brake_hose_front", "from": "brake_union_front_1", "to": "brake_union_front_2"}},
}

if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "build", "cad", "dr650se", "front_wheel")
    path, man = build(CFG, out)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} instanced groups, "
          f"{len(man['templates'])} templates, {man['seconds']} s; estimated keys {len(man['estimatedUsed'])}, "
          f"unverified {len(man['unverifiedUsed'])}")
