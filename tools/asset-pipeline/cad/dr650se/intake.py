"""DR650SE intake + fuel (CAD step of MODELING-PLAN 5.2 step 10): FIG.130A CARBURETOR (Mikuni BST40SS, CV), FIG.155A
AIR CLEANER (box, cap, element + holder, inlet tube = snorkel, outlet tube = intake boot, clamps, drain plug, bolts),
FIG.421A FUEL COCK.  Carburettor internals (jets, needle, float, springs, diaphragm, O-rings) are inside the body
envelope: not modelled, with reasons; hoses are runtime.

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/intake.py [out_dir] [--bindings]

Geometry: params/dr650se intake_fuel.json (sourced / estimated authorities) + _geom_drive_intake_exhaust.json
(geom.intake.*).  Shared generator: cad/lib/intake_parts.py.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from lib.front_wheel_build import REPO                              # noqa: E402
from lib.intake_parts import build                                  # noqa: E402
from lib.pkg_build import write_bindings                            # noqa: E402

C, A, F = "a_130a_carburetor__r", "a_155a_air_cleaner__r", "a_421a_fuel_cock__r"
KEYS = {"carb": "geom.intake.carb", "carb_bore": "carb.bore", "carb_type": "carb.type", "carb_env": "carb.body_envelope",
        "carb_pos": "carb.position", "boot": "geom.intake.boot", "airbox": "geom.intake.airbox",
        "airbox_x": "airbox.envelope_x", "cock": "geom.intake.fuel_cock", "cock_hose": "fuel.cock_hose"}
NODES = {"carb": "carburetor", "cover": "diaphragm_cover", "cover_screws": "screw_m6x14_130a", "holder": "guide_holder",
         "choke_cap": "cap_130a", "adjuster": "adjuster_130a", "drain": "drain_screw", "pilot": "pilot_screw",
         "tps": "throttle_switch", "tps_screws": "screw_130a", "boot": "outlet_tube", "clamp_carb": "clip_09402_64203_155a",
         "clamp_box": "outlet_tube_cleaner_si_clamp", "box": "air_cleaner", "cap": "cleaner_cap", "cap_screws": "screw_155a",
         "holder_f": "filter_holder", "element": "filter_155a", "snorkel": "inlet_tube", "drain_plug": "drain_plug",
         "box_bolts": "bolt_155a", "cock": "fuel_cock", "cock_bolts": "bolt_hex_m6x20_421a"}
N = NODES
ITEMS = {N["carb"]: C + "1", N["cover"]: C + "5", N["cover_screws"]: C + "36", N["holder"]: C + "9",
         N["choke_cap"]: C + "10", N["adjuster"]: C + "31", N["drain"]: C + "24", N["pilot"]: C + "29",
         N["tps"]: C + "40", N["tps_screws"]: C + "41",
         N["box"]: A + "1", N["element"]: A + "2", N["holder_f"]: A + "3", N["cap"]: A + "6", N["cap_screws"]: A + "7",
         N["clamp_box"]: A + "8", N["clamp_carb"]: A + "9", N["snorkel"]: A + "14", N["boot"]: A + "15",
         N["drain_plug"]: A + "16", N["box_bolts"]: A + "23", N["cock"]: F + "1", N["cock_bolts"]: F + "3"}
MAT = {"carb": "aluminum", "fitting": "brass", "rubber": "rubber", "tps": "blackPlastic", "bolt": "zincBolt",
       "clamp": "steel", "box": "blackPlastic", "holder": "blackPlastic", "foam": "rubber", "cock": "aluminum"}
EXPLODE = {N["carb"]: (0.0, 0.10, 0.0), N["cover"]: (0.0, 0.22, 0.0), N["cover_screws"]: (0.0, 0.28, 0.0),
           N["holder"]: (0.0, 0.10, -0.12), N["choke_cap"]: (0.0, 0.10, -0.16), N["adjuster"]: (0.0, 0.10, -0.16),
           N["drain"]: (0.0, 0.0, 0.0), N["pilot"]: (0.0, 0.04, 0.0), N["tps"]: (0.0, 0.10, 0.14),
           N["tps_screws"]: (0.0, 0.10, 0.18), N["boot"]: (-0.06, 0.16, -0.10), N["clamp_carb"]: (-0.04, 0.20, -0.10),
           N["clamp_box"]: (-0.08, 0.20, -0.14), N["box"]: (-0.14, 0.10, -0.24), N["cap"]: (-0.14, 0.10, -0.36),
           N["cap_screws"]: (-0.14, 0.10, -0.42), N["holder_f"]: (-0.14, 0.10, -0.32), N["element"]: (-0.14, 0.10, -0.34),
           N["snorkel"]: (-0.14, 0.22, -0.24), N["drain_plug"]: (-0.14, 0.02, -0.24), N["box_bolts"]: (-0.14, 0.10, -0.30),
           N["cock"]: (0.0, -0.05, -0.20), N["cock_bolts"]: (0.0, -0.10, -0.20)}
STD = {
    C + "41": {"spec": {"kind": "screw", "d": 4.0, "L": 16.0, "pitch": 0.7}, "tag": "estimated", "tol": 4.0,
               "why": "02112-7516A: Suzuki 02112 pan screw, size not in the name (TPS fixing screws; M4 x 16 E)"},
    A + "7": {"spec": {"kind": "screw", "d": 5.0, "L": 12.0, "pitch": 0.8}, "tag": "estimated", "tol": 2.0,
              "why": "02142-0512A: Suzuki 02142-ddLL pattern -> M5 x 12 (cleaner cap screws)"},
    A + "23": {"spec": {"kind": "bolt-flange", "d": 6.0, "L": 12.0, "pitch": 1.0}, "tag": "estimated", "tol": 2.0,
               "why": "01550-0612A: Suzuki 01550-ddLL flange-bolt pattern -> M6 x 12 (cleaner box mount bolts)"},
}
INT = "internal part of the carburettor, inside the modelled CARBURETOR ASSY body envelope (130A ref 1)"
NOT = {C + "2": INT, C + "3": INT, C + "4": INT, C + "6": INT, C + "7": "starter plunger: inside the plunger holder (ref 9)",
       C + "8": "starter plunger spring: inside the holder", C + "11": INT, C + "12": INT, C + "13": INT, C + "14": INT,
       C + "15": INT, C + "16": INT, C + "17": INT, C + "19": INT, C + "20": INT, C + "21": INT, C + "22": INT,
       C + "23": INT, C + "25": INT, C + "26": INT, C + "27": "pilot-screw washer: inside the bowl boss",
       C + "28": "pilot-screw spring: inside the bowl boss", C + "30": "throttle-stop adjuster nut: hidden in the bracket",
       C + "32": "throttle-stop washer: hidden under the knob", C + "33": "throttle-stop spring: hidden on the stem",
       C + "34": "ring on the throttle-stop stem: hidden", C + "35": "second adjuster (cable): position not resolved from the sources",
       C + "37": INT,
       A + "4": "holder stopper: inside the box, position not resolved", A + "5": "TRAP,FRAME: position not resolved from the 155A drawing",
       A + "11": "clips on the breather hoses (ref 10, runtime hoses)", A + "12": "breather JOINT: on the runtime breather hose",
       A + "13": "joint screw: position not resolved", A + "17": "drain-hose clip: runtime hose",
       A + "18": "PLUG: position not resolved from the 155A drawing",
       A + "19": "CLEANER ASSY,AIR,NO.2 (PAIR secondary-air cleaner): position not resolved from the sources",
       A + "20": "element of the No.2 cleaner (ref 19, not modelled)", A + "21": "No.2 cleaner hose clip: runtime hose",
       A + "22": "No.2 cleaner hose clip: runtime hose", A + "24": "CLAMP (L:80) wire-harness clamp: position not resolved",
       F + "2": "joint gasket: between the cock and the tank (tank not modelled), hidden",
       F + "4": "bolt gaskets 6.4x11.5x0.84: under the bolt heads (hidden)",
       F + "6": "hose clips on the runtime fuel hose (ref 5)", F + "7": "SPRING: hose-clip spring on the runtime fuel hose"}
CFG = {"bike": "dr650se", "maker": "suzuki", "assembly": "intake", "roles": {}, "keys": KEYS, "nodes": NODES,
       "items": ITEMS, "mat": MAT, "explode": EXPLODE, "std_override": STD}

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(REPO, "build", "cad", "dr650se", "intake")
    eman = json.load(open(os.path.join(REPO, "build", "cad", "dr650se", "engine_exterior", "manifest.json")))
    ip = next(p for p in eman["parts"] if p["node"] == "intake_pipe")
    M = ip["matrix"]
    CFG["intakePipe"] = {"carbEnd": ip["carbEndMm"], "dir": [M[0][2], M[1][2], M[2][2]]}
    CFG["overlayAxles"] = eman.get("overlayAxles")
    path, man = build(CFG, out)
    man["notModelled"] = NOT
    json.dump(man, open(path, "w"), indent=1, default=str)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} groups; estimated {len(man['estimatedUsed'])}, "
          f"hygiene errors {len(man['paramHygieneErrors'])}")
    print(json.dumps({"checks": man["checks"], "layout": man["layout"]}, default=str)[:1500])
    if "--bindings" in sys.argv:
        nm = {k: {"modelled": "not-modelled", "reason": v} for k, v in NOT.items()}
        n = write_bindings(man, os.path.join(REPO, "tools", "asset-pipeline", "bindings", "dr650se.json"), ITEMS,
                           rig_parent="root", runtime=nm)
        print(f"bindings: {n} items locked")
