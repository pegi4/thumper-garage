"""DR650SE exhaust (CAD step of MODELING-PLAN 5.2 step 11): FIG.163A MUFFLER.

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/exhaust.py [out_dir] [--bindings]

Header 14150-32E20 (1996+ stock pipe; 2006-2010 14150-32E10 per the K6/K7 catalogues) routed from the engine
package's exhaust port face to the muffler joint behind the frame; muffler body 14310-32E21 (inlet pipe + cone +
can) on the right, 3 rubber-mounted bolts.  Geometry: params/dr650se exhaust.json (sourced / estimated authorities)
+ _geom_drive_intake_exhaust.json (geom_drive_intake_exhaust.py: CGI fit + clearance fit).  Shared generator:
cad/lib/exhaust_parts.py (+ exhaust_route.py, route_solids.py, pkg_build.py).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                         # tools/asset-pipeline/cad
from lib.exhaust_parts import build                               # noqa: E402
from lib.front_wheel_build import REPO                            # noqa: E402
from lib.pkg_build import write_bindings                          # noqa: E402

M = "a_163a_muffler__r"
KEYS = {
    "header_route": "geom.exhaust.header.route", "header_od": "exhaust.header.od", "header_wall": "geom.exhaust.header.wall",
    "flange": "geom.exhaust.header.flange", "ports": "geom.engine.ports", "port": "exhaust.port",
    "heat_cover": "geom.exhaust.heat_cover", "muffler_pipe": "geom.exhaust.muffler.pipe", "can": "geom.exhaust.muffler.can",
    "muffler_axis": "exhaust.muffler.axis", "outlet": "exhaust.outlet", "muffler_height": "exhaust.muffler.body_height",
    "mounts": "geom.exhaust.muffler.mounts", "muffler_cover": "geom.exhaust.muffler.cover", "joint": "geom.exhaust.joint",
    "cushion": "geom.exhaust.muffler.cushion",
}
NODES = {
    "header": "exhaust_pipe", "cover_outer": "exh_pipe_cover", "cover_inner": "exh_pipe_inner_cover",
    "cover_screws": "screw_m6x12_163a", "cover_washers": "washer_6p5x13x1_163a", "muffler": "muffler_body_r",
    "muffler_cover": "muf_cover", "muffler_cover_washers": "washer_6p5x13x1_163a_r11",
    "muffler_cover_screws": "screw_m6x10_163a", "connector": "muf_connector", "connector_bolt": "bolt_163a_r14",
    "connector_cover": "connector_clamp_cover", "connector_cover_screws": "screw_m6x10_163a_r20",
    "mount_bolts": "bolt_hex_m8x30_163a", "mount_spacers": "collar_m8p6x17p5_163a", "mount_cushions": "cushion_163a",
    "mount_washers": "washer_8p5x28x1p5_163a",
}
N = NODES
ITEMS = {N["header"]: M + "1", N["cover_outer"]: M + "4", N["cover_screws"]: M + "5", N["cover_washers"]: M + "6",
         N["cover_inner"]: M + "8", N["muffler"]: M + "9", N["muffler_cover"]: M + "10",
         N["muffler_cover_washers"]: M + "11", N["muffler_cover_screws"]: M + "12", N["connector"]: M + "13",
         N["connector_bolt"]: M + "14", N["mount_bolts"]: M + "15", N["mount_spacers"]: M + "16",
         N["mount_cushions"]: M + "17", N["mount_washers"]: M + "18", N["connector_cover"]: M + "19",
         N["connector_cover_screws"]: M + "20"}
MAT = {"header": "heatBlued", "cover": "aluminum", "muffler": "stainless", "muffler_cover": "polishedAlu",
       "connector": "stainless", "connector_cover": "blackSteel", "bolt": "zincBolt", "washer": "steel",
       "spacer": "steel", "cushion": "rubber"}
EXPLODE = {N["header"]: (0.10, -0.06, 0.30), N["cover_outer"]: (0.0, 0.08, 0.46), N["cover_inner"]: (0.0, 0.05, 0.40),
           N["cover_screws"]: (0.0, 0.10, 0.54), N["cover_washers"]: (0.0, 0.10, 0.50),
           N["muffler"]: (-0.10, 0.08, 0.30), N["muffler_cover"]: (-0.10, 0.08, 0.46),
           N["muffler_cover_screws"]: (-0.10, 0.08, 0.56), N["muffler_cover_washers"]: (-0.10, 0.08, 0.52),
           N["connector"]: (0.0, 0.10, 0.36), N["connector_bolt"]: (0.0, 0.16, 0.38),
           N["connector_cover"]: (0.0, 0.12, 0.46), N["connector_cover_screws"]: (0.0, 0.12, 0.52),
           N["mount_bolts"]: (-0.10, 0.08, 0.46), N["mount_washers"]: (-0.10, 0.08, 0.42),
           N["mount_cushions"]: (-0.10, 0.08, 0.36), N["mount_spacers"]: (-0.10, 0.08, 0.38)}
STD = {
    M + "14": {"spec": {"kind": "bolt-flange", "d": 8.0, "L": 35.0, "pitch": 1.25}, "tag": "estimated", "tol": 5.0,
               "why": "07120-0835A: Suzuki 07120-ddLL hex bolt pattern, d 08, L 35 (connector pinch bolt)"},
}
ALIASES = {
    M + "3": ("a_103a_cylinder_head__r10",
              "BOLT 07130-0825A (x2) at the header flange: the engine package already models the head's exhaust "
              "fastening as 103A ref 10 BOLT,STUD (x2) + ref 16 NUT (x2) at the same two holes - duplicate fastener "
              "in the two fiches, open conflict (studs + nuts vs bolts); the flange is clamped by the engine nodes"),
}
CFG = {"bike": "dr650se", "maker": "suzuki", "assembly": "exhaust", "roles": {}, "keys": KEYS, "nodes": NODES,
       "items": ITEMS, "mat": MAT, "explode": EXPLODE, "std_override": STD}


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(REPO, "build", "cad", "dr650se", "exhaust")
    CFG["engineManifest"] = json.load(open(os.path.join(REPO, "build", "cad", "dr650se", "engine_exterior", "manifest.json")))
    path, man = build(CFG, out)
    man["aliases"] = {k: {"aliasOf": v[0], "reason": v[1]} for k, v in ALIASES.items()}
    man["notModelled"] = {M + "2": "GASKET,EXHAUST PIPE: inside the port (hidden)",
                          M + "7": "GASKET 6x16x1.4 under the heat-cover screws: hidden under the washers"}
    json.dump(man, open(path, "w"), indent=1, default=str)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} groups, {man['seconds']} s; estimated keys "
          f"{len(man['estimatedUsed'])}, hygiene errors {len(man['paramHygieneErrors'])}")
    print(json.dumps({"checks": man["checks"], "layout": man["layout"]}, indent=1, default=str)[:3000])
    if "--bindings" in sys.argv:
        n = write_bindings(man, os.path.join(REPO, "tools", "asset-pipeline", "bindings", "dr650se.json"), ITEMS,
                           rig_parent="root", aliases=ALIASES, paint={N["muffler"]: "exhaust_finish"},
                           runtime={k: {"modelled": "not-modelled", "reason": v} for k, v in man["notModelled"].items()})
        print(f"bindings: {n} items locked")
