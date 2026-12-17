"""DR650SE drivetrain (CAD step of MODELING-PLAN 5.2 step 9): FIG.206A refs 32-35 (engine sprocket 15T, plate,
damper, 3 bolts) on the countershaft, outside the left crankcase under the sprocket cover; ref 36 CHAIN, DRIVE
(110 links) and ref 37 JOINT SET are runtime (chain run data in manifest["runtime"]["chain"] ->
public/models/dr650se_drivetrain.chain.json).

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/drivetrain.py [out_dir] [--bindings]

Shared generator: cad/lib/drive_parts.py (+ rear_hub.sprocket = bd_warehouse, pkg_build).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from lib.drive_parts import build                                   # noqa: E402
from lib.front_wheel_build import REPO                              # noqa: E402
from lib.pkg_build import write_bindings                            # noqa: E402

T = "a_206a_transmission__r"
KEYS = {"countershaft": "drive.countershaft", "teeth": "drive.sprocket.front.teeth", "pitch": "drive.chain.pitch",
        "roller": "drive.chain.roller_dia", "thk": "drive.sprocket.front.thk",
        "spline_major": "drive.sprocket.front.spline_major", "spline_minor": "drive.sprocket.front.spline_minor",
        "inner_width": "drive.chain.inner_width", "geom": "geom.drive.sprocket_front", "chain_line": "drive.chain_line_z_mm",
        "links": "drive.chain.links", "chain_type": "drive.chain.type", "slack": "drive.chain.slack",
        "rear_teeth": "drive.sprocket.rear.teeth", "rear_pitch_dia": "drive.sprocket.rear.pitch_dia",
        "cs_to_axle": "drive.countershaft_to_axle"}
NODES = {"sprocket": "engine_sprocket_l", "plate": "engine_sprocket_plate_l", "damper": "damper",
         "bolts": "bolt_hex_m6x13_206a"}
N = NODES
ITEMS = {N["sprocket"]: T + "32", N["plate"]: T + "33", N["damper"]: T + "34", N["bolts"]: T + "35"}
MAT = {"sprocket": "steel", "plate": "zincBolt", "damper": "rubber", "bolt": "zincBolt"}
EXPLODE = {N["sprocket"]: (0.0, 0.0, -0.22), N["damper"]: (0.0, 0.0, -0.18), N["plate"]: (0.0, 0.0, -0.27),
           N["bolts"]: (0.0, 0.0, -0.32)}
# rolling-chassis export build/dr650se.raw.glb (rest pose), read 2026-12-17 (scratch chainpos.py): rear sprocket
# centre = rig_rear_wheel origin; frame chain rollers (401A) = two 35 mm rollers at x 579 (bbox 561.5-596.5,
# y 306.3-478.4); swingarm chain buffer / case / guide nodes for the runtime's contact list
CHASSIS = {"rearSprocket": [0.0, 323.9],
           "rollers": [{"node": "chain_rollers_1", "c": [579.0, 460.9], "r": 17.5, "run": "upper"},
                       {"node": "chain_rollers_2", "c": [579.0, 323.8], "r": 17.5, "run": "lower"}],
           "guides": [{"node": "chain_buffer", "kind": "buffer", "on": "rig_swingarm"},
                      {"node": "chain_case", "kind": "case", "on": "rig_swingarm"},
                      {"node": "chain_guide", "kind": "guide", "on": "rig_swingarm"}]}
CFG = {"bike": "dr650se", "maker": "suzuki", "assembly": "drivetrain", "roles": {}, "keys": KEYS, "nodes": NODES,
       "items": ITEMS, "mat": MAT, "explode": EXPLODE, "std_override": {}, "chassis": CHASSIS,
       "items_runtime": {"chain": T + "36", "joint": T + "37"}}
RUNTIME = {T + "36": {"modelled": "runtime", "reason": "drive chain generated at load time from "
                      "public/models/dr650se_drivetrain.chain.json (110 links x 15.875, path over both sprockets + "
                      "frame rollers)", "parentNode": "engine_sprocket_l", "params": "drive.chain.links"},
           T + "37": {"modelled": "runtime", "reason": "chain joint (master link) = one link of the runtime chain",
                      "parentNode": "engine_sprocket_l", "params": "drive.chain.links"}}

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(REPO, "build", "cad", "dr650se", "drivetrain")
    eman = json.load(open(os.path.join(REPO, "build", "cad", "dr650se", "engine_exterior", "manifest.json")))
    CFG["overlayAxles"] = eman.get("overlayAxles")
    path, man = build(CFG, out)
    json.dump(man, open(path, "w"), indent=1, default=str)
    ch = dict(man["runtime"]["chain"])
    ch.update({"bike": "dr650se", "generatedBy": "tools/asset-pipeline/cad/dr650se/drivetrain.py", "units": "mm, app frame",
               "prov": {k: man["paramsUsed"].get(v) if isinstance(man.get("paramsUsed"), dict) else v for k, v in KEYS.items()}})
    jp = os.path.join(REPO, "public", "models", "dr650se_drivetrain.chain.json")
    json.dump(ch, open(jp, "w"), indent=1)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} groups; hygiene errors {len(man['paramHygieneErrors'])}")
    print(json.dumps({"checks": man["checks"], "layout": man["layout"], "guides": ch["guides"]}, indent=1))
    if "--bindings" in sys.argv:
        n = write_bindings(man, os.path.join(REPO, "tools", "asset-pipeline", "bindings", "dr650se.json"), ITEMS,
                           rig_parent="rig_engine", runtime=RUNTIME)
        print(f"bindings: {n} items locked")
