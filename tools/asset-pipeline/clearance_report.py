#!/usr/bin/env python3
"""Clearance report of a package export against the rolling chassis + engine (MODELING-PLAN 6 X1, D2 run data).

    .asset-venv/bin/python -I tools/asset-pipeline/clearance_report.py exhaust|intake|drivetrain [out.json]

Surface samples of the package's mesh nodes (common/frame_measures, 2 mm) are queried against obstacle fields
(common/obstacles.Field): build/dr650se_chassis.raw.glb (M1 rolling chassis) at rest and at rear bottom-out (swingarm kinematics), the engine
exterior export, and the provisional oil-cooler keep-out box (geom.exhaust.oil_cooler_keepout).  Output
(default build/review/dr650se_<pkg>/clearance.json): per package node the nearest obstacle per pose, and the X1
rows {id, nodes, obstacles, pose, minMm, at} that checks/dr650se_<pkg>.json reads with measure json_value.
Distances are surface-to-surface (sample spacing 2 mm -> error <= ~1 mm); an obstacle the part sits on /
bolts to shows ~0.
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
REPO = os.path.dirname(os.path.dirname(HERE))

import validate as V                                    # noqa: E402
from common import frame_measures as FM                 # noqa: E402
from common import params as PR                         # noqa: E402
from common.obstacles import Field                      # noqa: E402

CHASSIS = "build/dr650se_chassis.raw.glb"   # M1 rolling chassis only (blender/dr650se.py --chassis-only): the bike
#                                           build/dr650se.raw.glb now also carries the engine / intake / exhaust packages
ENGINE = "build/dr650se_engine_exterior.raw.glb"

# X1 rows: package nodes vs obstacle-name prefixes, in a pose; "exclude_s" drops samples near declared mounts
ROWS = {
    "exhaust": [
        {"id": "X1.header_vs_frame", "nodes": ["exhaust_pipe"], "obstacles": ["frame"], "pose": "rest",
         "excludeNear": {"point": "port", "mm": 95.0}},
        {"id": "X1.header_port_exit_vs_frame", "nodes": ["exhaust_pipe"], "obstacles": ["frame"], "pose": "rest"},
        {"id": "X1.header_vs_oil_cooler", "nodes": ["exhaust_pipe", "exh_pipe_cover"], "obstacles": ["oil_cooler_keepout"],
         "pose": "rest"},
        {"id": "X1.header_vs_front_mount_plates", "nodes": ["exhaust_pipe"],
         "obstacles": ["engine_plate_front_r", "engine_plate_front_l", "engine_mount_bolt_front_lower",
                       "engine_mount_bolts_front"], "pose": "rest"},
        {"id": "X1.exhaust_vs_rear_mc", "nodes": "*", "obstacles": ["mc_", "reservoir_", "brake_pedal", "rear_brake"],
         "pose": "rest"},
        {"id": "X1.exhaust_vs_tyre_bottom", "nodes": "*", "obstacles": ["tyre_rear", "rim_rear", "spokes_rear"],
         "pose": "bottom"},
        {"id": "X1.exhaust_vs_swingarm_bottom", "nodes": "*", "obstacles": ["swingarm", "rear_shock", "chain_"],
         "pose": "bottom"},
        {"id": "X1.muffler_vs_frame", "nodes": ["muffler_body_r", "muf_cover"], "obstacles": ["frame", "pillion_"],
         "pose": "rest"},
    ],
    "intake": [
        {"id": "X1.boot_vs_shock", "nodes": ["outlet_tube"], "obstacles": ["rear_shock"], "pose": "rest"},
        {"id": "X1.boot_vs_frame", "nodes": ["outlet_tube"], "obstacles": ["frame"], "pose": "rest"},
        {"id": "X1.airbox_vs_battery", "nodes": ["air_cleaner", "cleaner_cap"], "obstacles": ["battery_"], "pose": "rest"},
        {"id": "X1.carb_vs_engine", "nodes": ["carburetor"], "obstacles": ["eng:"], "pose": "rest"},
        {"id": "X1.intake_vs_shock_bottom", "nodes": "*", "obstacles": ["rear_shock", "swingarm"], "pose": "bottom"},
    ],
    "drivetrain": [
        {"id": "X1.sprocket_vs_cover", "nodes": "*", "obstacles": ["eng:engine_sprocket_cover"], "pose": "rest"},
    ],
}


def node_samples(m, spacing=2.0):
    out = {}
    for n in m.nodes:
        if n.get("mesh") is None:
            continue
        nm = n["name"]
        Vv, F = FM._tris(m, [nm], V._mul)
        if len(F) == 0:
            continue
        S = FM._samples(Vv, F, spacing)[0]
        out[nm] = np.concatenate([Vv, S])
    return out


def main():
    pkg = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(REPO, "build", "review", f"dr650se_{pkg}", "clearance.json")
    m = V.Model(os.path.join(REPO, "build", f"dr650se_{pkg}.raw.glb"))
    S = node_samples(m)
    params = PR.load("dr650se")
    ko = params["geom.exhaust.oil_cooler_keepout"]["v"]
    fields = {}
    for pose in ("rest", "bottom"):
        F = Field(2.0)
        F.add_glb(CHASSIS, pose={"rearTravel": "bottom"} if pose == "bottom" else None)
        F.add_glb(ENGINE, prefix="eng:")
        F.add_box("oil_cooler_keepout", ko["centre"], ko["size"], 0.0)
        F.tree()
        fields[pose] = F
    rep = {"package": pkg, "glb": f"build/dr650se_{pkg}.raw.glb", "spacingMm": 2.0,
           "about": __doc__.strip().splitlines()[0], "nodes": {}, "rows": {}}
    for nm, P in S.items():
        rep["nodes"][nm] = {}
        for pose, F in fields.items():
            near = F.nearest_by_node(P, 40.0)
            rep["nodes"][nm][pose] = {k: round(v, 2) for k, v in sorted(near.items(), key=lambda kv: kv[1])[:6]}
    port = None
    for n in m.nodes:
        if n["name"] == "exhaust_pipe":
            port = np.array(m.origin("exhaust_pipe")) * 1000.0 if max(abs(c) for c in m.origin("exhaust_pipe")) < 10 \
                else np.array(m.origin("exhaust_pipe"))
    for row in ROWS.get(pkg, []):
        nodes = list(S) if row["nodes"] == "*" else [n for n in row["nodes"] if n in S]
        F = fields[row["pose"]]
        best = (1e9, None, None, None)
        for nm in nodes:
            P = S[nm]
            if row.get("excludeNear") and port is not None:
                P = P[np.linalg.norm(P - port, axis=1) > row["excludeNear"]["mm"]]
            if not len(P):
                continue
            for lab, on in enumerate(F.names):
                if not any(on.startswith(p) or on == p for p in row["obstacles"]):
                    continue
                d, i = F.nearest_in_node(lab, P, 60.0)
                if i >= 0 and d < best[0]:
                    best = (d, nm, on, P[i].round(1).tolist())
        rep["rows"][row["id"]] = {"nodes": nodes if row["nodes"] != "*" else "*", "obstacles": row["obstacles"],
                                  "pose": row["pose"], "minMm": round(best[0], 2) if best[1] else 60.0,
                                  "node": best[1], "obstacle": best[2], "at": best[3],
                                  **({"excludeNear": row["excludeNear"]} if row.get("excludeNear") else {})}
    os.makedirs(os.path.dirname(out), exist_ok=True)
    json.dump(rep, open(out, "w"), indent=1)
    for k, v in rep["rows"].items():
        print(f"{k:40s} {v['minMm']:7.2f}  {v['node']} vs {v['obstacle']} at {v['at']}")


if __name__ == "__main__":
    main()
