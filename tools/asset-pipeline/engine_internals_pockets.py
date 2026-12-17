"""Seat pockets of the STATIC engine internals in the castings (MODELING-PLAN 5.2 step 8, additive).

    tools/heavy.sh .asset-venv/bin/python -I tools/asset-pipeline/engine_internals_pockets.py --bike dr650se

The analytic keepouts of cad/lib/engine_internals_layout.keepouts() clear the rotating parts (gears, crank, balancer,
clutch, cams ...).  The static internals that sit in or against a casting (gear-shift cam stopper, pawls, pins and
screws threaded into the case, valve guides + snap rings, cam-chain guide / tensioner / adjuster, clutch release
rack / pinion / seal, oil-pump screws, magneto lead clamp ...) get their seat from this script: per static internal
node (parent rig_engine) whose box overlaps a casting of the exterior package, its engine-local side-view convex
hull (+0.25 mm) extruded over its z band (+-0.25 mm) is written as a "poly" keepout record targeted at the
overlapping castings.  engine_exterior.py cuts them with the manifest keepouts.

A prism hull over-cuts a part whose axis is not along z (a bolt's hole becomes a slot of its head width): inside a
casting that is invisible; where a pocket would break through a wall the part fills it.
Output: build/cad/<bike>/engine_internals/pockets.json  {"keepouts": [...], "skipped": {...}}
"""
import argparse
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import validate as VA                                    # noqa: E402
from common import frame_measures as FM                  # noqa: E402

CASTINGS = ["crankcase_r", "crankcase_l", "clutch_cover", "magneto_cover", "gear_shift_cover", "cylinder",
            "cylinder_head", "cylinder_head_cover", "engine_sprocket_cover"]
# static internals that must NOT be pocketed: the chain loop (its hull spans the whole loop; the tunnel is the
# exterior's own cut) and parts that have analytic keepouts already (exact bores)
SKIP = {"cam_shaft_drive_chain": "chain loop: the cam-chain tunnel of the exterior package clears it",
        "engine_oil_filter": "analytic keepout (oil filter element)",
        "stator": "inside the magneto-cover recess (analytic keepouts of the rotor / starter train)"}
OFFSET = 0.25


def hull(pts):
    from scipy.spatial import ConvexHull
    if len(pts) < 3:
        return None
    try:
        h = ConvexHull(pts)
    except Exception:                                    # noqa: BLE001 (degenerate)
        return None
    P = pts[h.vertices]
    # offset: hull of 12-gon circles of radius OFFSET around the hull vertices
    a = np.radians(np.arange(0.0, 360.0, 30.0))
    ring = np.stack([np.cos(a), np.sin(a)], 1) * OFFSET
    Q = (P[:, None, :] + ring[None, :, :]).reshape(-1, 2)
    h2 = ConvexHull(Q)
    H = Q[h2.vertices]
    # drop vertices closer than 0.6 mm to the last kept one (OCCT refuses faces with sub-0.1 mm edges: "BRep_API:
    # command not done"); dropping vertices of a convex polygon keeps it convex and only shrinks it by < 0.05 mm
    keep = [H[0]]
    for v in H[1:]:
        if np.hypot(*(v - keep[-1])) >= 0.6:
            keep.append(v)
    if len(keep) > 2 and np.hypot(*(keep[-1] - keep[0])) < 0.6:
        keep.pop()
    if len(keep) < 3:
        return None
    return [[round(float(x), 3), round(float(y), 3)] for x, y in keep]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bike", default="dr650se")
    a = ap.parse_args()
    b = a.bike
    gi = os.path.join(REPO, "build", f"{b}_engine_internals.raw.glb")
    ge = os.path.join(REPO, "build", f"{b}_engine_exterior.raw.glb")
    man = json.load(open(os.path.join(REPO, "build", "cad", b, "engine_internals", "manifest.json")))
    CR = np.array(man["rig"]["rig_engine"]["app_mm"])
    mi, me = VA.Model(gi), VA.Model(ge)
    mul = VA._mul
    boxes = {}
    for n in CASTINGS:
        if me.index(n) is None:
            continue
        V, _ = FM._tris(me, [n], mul)
        V = V - CR
        boxes[n] = (V.min(0), V.max(0))
    out, skipped = [], {}
    for p in man["parts"] + man["groups"]:
        node = p["node"]
        if (p.get("parent") or "rig_engine") != "rig_engine":
            continue                                     # moving body: analytic swept keepouts only
        if node in SKIP:
            skipped[node] = SKIP[node]
            continue
        V, _ = FM._tris(mi, [node], mul)
        if len(V) == 0:
            continue
        V = V - CR
        lo, hi = V.min(0), V.max(0)
        tg = [c for c, (cl, ch) in boxes.items() if np.all(hi >= cl - 0.5) and np.all(lo <= ch + 0.5)]
        if not tg:
            continue
        h = hull(V[:, :2])
        if h is None:
            skipped[node] = "degenerate hull"
            continue
        out.append({"frame": "local", "kind": "poly", "poly": h,
                    "z": [round(float(lo[2]) - OFFSET, 3), round(float(hi[2]) + OFFSET, 3)],
                    "targets": tg, "why": f"seat of {node} (static internal, hull +{OFFSET} mm)"})
    path = os.path.join(REPO, "build", "cad", b, "engine_internals", "pockets.json")
    json.dump({"generatedFrom": [os.path.relpath(gi, REPO), os.path.relpath(ge, REPO)], "offsetMm": OFFSET,
               "keepouts": out, "skipped": skipped}, open(path, "w"), indent=1)
    print(f"{path}: {len(out)} pockets, skipped {len(skipped)}")


if __name__ == "__main__":
    main()
