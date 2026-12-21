"""DR650SE cables, hoses and wiring harness (CAD step of MODELING-PLAN 5.2 step 14) -> build/cad/dr650se/cables.

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/cables.py [out_dir] [--bindings]

Routes: params/dr650se/_cables_routes.json (pilot/dr650se_cables_route.py relaxes the SM-figure seeds of
_geom_cables.json, params/dr650se/geom_cables.py).  Generator: cad/lib/cable_build.py.  Items: 462A throttle /
clutch / starter cables (+ clamp, clip, tie, boot), 330A speedometer cable (+ fender guide No.2 with its screw and
washers), 537A front brake hose, 558A rear brake hose + reservoir hose, 421A fuel hose (+ clips, spring), 130A carb
overflow / air-vent hoses, 155A breather tube (+ clips, joint, drain-plug clip, harness clamp L80), 420A clamp L248,
350A wiring harness (trunk + branches, cable ties), 310A battery + / - wires, 312A starter-motor wire; the HT cords
are part of 312A-9 COIL ASSY (allowlisted nodes).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from lib.cable_build import build                                   # noqa: E402
from lib.front_wheel_build import REPO                              # noqa: E402
from lib.pkg_build import write_bindings                            # noqa: E402

GEOM = json.load(open(os.path.join(REPO, "tools", "asset-pipeline", "params", "dr650se", "_geom_cables.json")))["params"]
ROUTES = json.load(open(os.path.join(REPO, "tools", "asset-pipeline", "params", "dr650se", "_cables_routes.json")))["params"]
A = {k.split(".")[-1]: v["value"] for k, v in GEOM.items() if k.startswith("geom.cables.anchor.")}
SEEDS = GEOM["geom.cables.routes.seed"]["value"]
RR = {v["value"]["name"]: v["value"] for v in ROUTES.values()}

H_, T_, C_, S_, F_, M_, Q_, W_, B_, E_, FT_ = (
    "a_462a_handlebar__r", "a_537a_front_master_cylinder__r", "a_130a_carburetor__r", "a_330a_speedometer__r",
    "a_421a_fuel_cock__r", "a_558a_rear_master_cylinder__r", "a_155a_air_cleaner__r", "a_350a_wiring_harness__r",
    "a_310a_battery__r", "a_312a_electrical__r", "a_420a_fuel_tank__r")
WIRE_ITEMS = {"harness_battery_plus": B_ + "2", "harness_battery_minus": B_ + "4", "harness_starter_motor": E_ + "7"}
ITEMS = {}
for sd in SEEDS:
    nd = sd["node"]
    if nd.startswith("ht_cord_"):
        continue                                             # part of 312A-9 COIL ASSY: allowlisted, unbound
    ITEMS[nd] = WIRE_ITEMS.get(nd, sd["item"])
TIE_NODES = {W_ + "4": "harness_tie_l80", W_ + "5": "harness_tie_l45", W_ + "6": "harness_tie_l33",
             W_ + "7": "harness_tie_l95", W_ + "8": "harness_tie_l125", W_ + "9": "harness_tie_l165",
             W_ + "10": "harness_tie_l235", W_ + "11": "harness_tie_l90", W_ + "12": "harness_tie_l120",
             W_ + "13": "harness_tie_l100"}
CLAMP_NODES = {H_ + "12": "handlebar_cable_clamp", H_ + "15": "handlebar_cable_clip", H_ + "16": "handlebar_cable_tie",
               FT_ + "14": "carb_hose_tie_l248", Q_ + "24": "harness_clamp_l80_155a"}
CLIP_NODES = {F_ + "6": "fuel_hose_clip", Q_ + "11": "breather_hose_clip"}
G2 = {"node": "meter_cable_guide_no2", "screw_node": "meter_cable_guide_no2_screw",
      "washer_node": "meter_cable_guide_no2_washer", "washer2_node": "meter_cable_guide_no2_washer_r19",
      "mount": (RR.get("speedo", {}).get("mounts") or {}).get("fender_guide")}
for it, nd in list(TIE_NODES.items()) + list(CLAMP_NODES.items()) + list(CLIP_NODES.items()):
    ITEMS[nd] = it
ITEMS.update({"fuel_hose_spring": F_ + "7", "air_cleaner_drain_clip": Q_ + "17", "clutch_cable_boot": H_ + "10",
              "breather_joint": Q_ + "12", G2["node"]: S_ + "16", G2["screw_node"]: S_ + "17",
              G2["washer_node"]: S_ + "18", G2["washer2_node"]: S_ + "19"})
I = dict(ITEMS)
I.update({"_fuel_clips": F_ + "6", "_breather_clips": Q_ + "11", "_fuel_spring": F_ + "7", "_drain_clip": Q_ + "17",
          "_boot": H_ + "10", "_joint": Q_ + "12", "_guide2": S_ + "16", "_guide2_screw": S_ + "17",
          "_guide2_washer": S_ + "18", "_guide2_washer2": S_ + "19"})
MAT = {"cable": "blackPlastic", "hose": "rubber", "fuel_hose": "rubber", "vent_hose": "greyPlastic",
       "harness": "wire", "ht_cord": "blackPlastic", "tie": "blackPlastic", "clamp": "zincBolt", "clip": "steel",
       "boot": "rubber", "joint": "rubber", "washer": "steel", "bolt": "zincBolt"}
me, ce, re_, rc = A["front_mc_eye"], A["front_caliper_eye"], A["rear_mc_eye"], A["rear_caliper_eye"]
BANJO = {"bolt_d": 10.0, "eye_od": 18.0, "neck_d": 9.0, "ferrule_d": 12.0, "ferrule_l": 22.0}
ARM = A["clutch_arm"]
FITTINGS = {
    "front_brake_hose": {"banjo_start": {**BANJO, "c": me["c"], "axis": me["axis"], "t": me["t"] - 0.1},
                         "banjo_end": {**BANJO, "c": ce["c"], "axis": ce["axis"], "t": ce["t"] - 0.1}},
    "rear_brake_hose": {"banjo_start": {**BANJO, "c": re_["c"], "axis": re_["axis"], "t": re_["t"] - 0.1},
                        "banjo_end": {**BANJO, "c": rc["c"], "axis": rc["axis"], "t": rc["t"] - 0.1}},
    "throttle_pull": {"ferrule_start": {"d": 8.0, "l": 14.0}, "ferrule_end": {"d": 8.0, "l": 12.0}},
    "throttle_return": {"ferrule_start": {"d": 8.0, "l": 14.0}, "ferrule_end": {"d": 8.0, "l": 12.0}},
    "starter": {"ferrule_start": {"d": 7.0, "l": 12.0}, "ferrule_end": {"d": 7.0, "l": 12.0}},
    "clutch": {"ferrule_start": {"d": 9.0, "l": 14.0}, "ferrule_end": {"d": 9.0, "l": 12.0},
               "inner": {"tip": ARM["tip"], "d": 2.0, "nipple_axis": [0.0, 1.0, 0.0], "nipple_l": 8.0,
                         "nipple_d": 6.0, "boot_gap": 1.0, "boot_l": 26.0, "boot_d": 9.0}},
    "speedo": {"ferrule_start": {"d": 12.0, "l": 12.0},
               "ferrule_end": {"d": 17.0, "l": 14.0, "back": -10.0, "id": 14.2}},
}
SIDE = {}
for nd in ITEMS:
    SIDE[nd] = "C"
CFG = {"bike": "dr650se", "maker": "suzuki", "assembly": "cables", "roles": {}, "nodes": {}, "items": I, "mat": MAT,
       "explode": {}, "std_override": {
           S_ + "17": {"spec": {"kind": "screw", "d": 6.0, "L": 16.0, "pitch": 1.0}, "tag": "estimated", "tol": 2.0,
                       "why": "SCREW 02142-0616B: Suzuki 02142-ddLL pattern -> M6 x 16 (guide No.2 to the fender)"},
           S_ + "19": {"spec": {"kind": "washer", "d": 6.0}, "tag": "estimated", "tol": 1.0,
                       "why": "WASHER 09169-06053: Suzuki 09169-06 -> 6 mm washer (guide No.2 screw)"}},
       "size_of": {sd["name"]: sd["size"] for sd in SEEDS}, "fittings": FITTINGS, "side": SIDE,
       "tie_nodes": TIE_NODES, "clamp_nodes": CLAMP_NODES, "clip_nodes": CLIP_NODES,
       "spring_node": "fuel_hose_spring", "drain_clip_node": "air_cleaner_drain_clip",
       "drain_plug": A["drain_plug"], "boot_node": "clutch_cable_boot", "joint_node": "breather_joint", "guide2": G2}
QTY_NOTES = {
    H_ + "13": "THROTTLE CABLE ASSY = pull + return cables: 2 nodes for 1 assy",
    W_ + "1": "HARNESS,WIRING = trunk + branch bundles (one node per bundle); the battery + / - and starter-motor "
              "wires are their own rows (310A-2 / 4, 312A-7)",
}
NOT = {S_ + "13": "SCREW 02112-0516B (speedometer-cable screw at the gearbox): the M1 speedometer gearbox has no "
                  "boss / tapped hole for it - not placeable without changing the front-wheel package"}

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(REPO, "build", "cad", "dr650se", "cables")
    path, man = build(CFG, out)
    man["notModelled"] = NOT
    man["allowlist"] = ["ht_cord_l", "ht_cord_r"]
    json.dump(man, open(path, "w"), indent=1, default=str)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} groups, {man['seconds']} s; estimated keys "
          f"{len(man['estimatedUsed'])}, hygiene errors {len(man['paramHygieneErrors'])}")
    if "--bindings" in sys.argv:
        # ties / clips are instanced per size: bind each item to the group nodes it really produced
        recs = {r["node"]: r for r in man["parts"] + man["groups"]}
        inst = {i["node"]: r["node"] for r in man["groups"] for i in r.get("instances", [])}
        for it, nodes in ((man.get("layout") or {}).get("nodesOf") or {}).items():
            if it.startswith("_") or not nodes:
                continue
            for nd in [k for k, v in ITEMS.items() if v == it and k not in recs and f"{k}_1" not in recs]:
                del ITEMS[nd]
            for nd in nodes:
                ITEMS[inst.get(nd, nd)] = it
        rp = {G2["node"]: "steer", G2["screw_node"]: "steer", G2["washer_node"]: "steer", G2["washer2_node"]: "steer",
              "handlebar_cable_clamp": "steer", "handlebar_cable_clip": "steer", "handlebar_cable_tie": "steer"}
        n = write_bindings(man, os.path.join(REPO, "tools", "asset-pipeline", "bindings", "dr650se.json"), ITEMS,
                           rig_parent=lambda nd: rp.get(nd, "root"), qty_notes=QTY_NOTES,
                           runtime={k: {"modelled": "not-modelled", "reason": v} for k, v in NOT.items()})
        print(f"bindings: {n} items locked")
