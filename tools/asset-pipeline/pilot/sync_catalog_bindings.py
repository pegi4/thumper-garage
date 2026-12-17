#!/usr/bin/env python3
"""Copy the reviewed bindings (tools/asset-pipeline/bindings/<bike>.json) into the app catalogue
(src/data/catalog/<bike>.catalog.json, item.binding) WITHOUT re-running build_catalog.py, whose skeleton pass resets
every unlocked binding (the package CAD scripts write theirs unlocked) to the heuristic defaults.

    python3 -I tools/asset-pipeline/pilot/sync_catalog_bindings.py [--bike dr650se]

binding.rigParent in the catalogue schema is a BikeModel rig id (root, steer, ..., engine, crank, piston, conrod,
cam, intakeValve, exhaustValve); the package scripts write GLB node names (rig_engine, rig_clutch, rig_out_gear_1,
...): known rig nodes map to their rig id, the engine's private spinners / rockers / valve rigs map to 'engine'.
(review dr-m2-review 2026-12-17: the catalogue was 135 bindings behind on the M2 engine plates.)
"""
import argparse
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
ENUM = ["root", "steer", "forkSlider", "frontWheel", "swingarm", "rearWheel", "engine", "crank", "piston", "conrod",
        "cam", "intakeValve", "exhaustValve"]
NODE2RIG = {"rig_engine": "engine", "rig_crank": "crank", "rig_piston": "piston", "rig_conrod": "conrod", "rig_cam": "cam",
            "rig_steer": "steer", "rig_fork_slider": "forkSlider", "rig_front_wheel": "frontWheel",
            "rig_swingarm": "swingarm", "rig_rear_wheel": "rearWheel",
            "rig_intake_valve_l": "intakeValve", "rig_intake_valve_r": "intakeValve",
            "rig_exhaust_valve_l": "exhaustValve", "rig_exhaust_valve_r": "exhaustValve"}


def norm(rp):
    if rp is None or rp in ENUM:
        return rp
    if rp in NODE2RIG:
        return NODE2RIG[rp]
    return "engine" if rp.startswith("rig_") else "root"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bike", default="dr650se")
    a = ap.parse_args()
    cf = os.path.join(REPO, "src", "data", "catalog", f"{a.bike}.catalog.json")
    bf = os.path.join(HERE, "..", "bindings", f"{a.bike}.json")
    cat = json.load(open(cf))
    items = json.load(open(bf))["items"]
    changed = 0
    for asm in cat["assemblies"]:
        for it in asm["items"]:
            e = items.get(it["id"])
            if not e or not e.get("binding"):
                continue
            b = dict(e["binding"])
            if "rigParent" in b:
                rp = norm(b["rigParent"])
                if rp != b["rigParent"]:
                    b["rigNode"] = b["rigParent"]          # keep the GLB parent node for reference
                b["rigParent"] = rp
            if it.get("binding") != b:
                it["binding"] = b
                changed += 1
    with open(cf, "w") as f:
        f.write(json.dumps(cat, indent=1, ensure_ascii=False) + "\n")
    print(f"[sync] {changed} catalogue bindings updated from {os.path.relpath(bf, REPO)} -> {os.path.relpath(cf, REPO)}")


if __name__ == "__main__":
    main()
