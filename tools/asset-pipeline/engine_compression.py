#!/usr/bin/env python3
"""Clearance volume + compression ratio of the assembled engine at firing TDC (MODELING-PLAN 6 E1 "deck /
compression geometry"; added by review dr-m2-review 2026-12-17).

    tools/heavy.sh .asset-venv/bin/python -I tools/asset-pipeline/engine_compression.py \
        [--glb build/dr650se.raw.glb] [--report build/reports/dr650se_engine_compression.json] [--grid 0.4]

Method: the rest pose of the bike GLB is crank 0 = firing TDC with both valves shut (rig_engine extras.engineParams).
Columns parallel to the bore axis on a square grid (default 0.4 mm) inside the bore circle (engine.bore / 2 about the
crank centre) are intersected with the triangles of the piston (top-most hit = crown, valve reliefs included) and of
the chamber boundary (cylinder head, the four valves, spark plugs, cylinder); the lowest boundary hit above the crown
closes the column.  Vc = sum(column heights) x cell area; Vs = pi/4 bore^2 stroke; CR = (Vs + Vc) / Vc.
A column whose boundary hit lies far above the deck (> deck + 2 x chamber depth) is reported as a leak (a port or
well opening into the chamber past the closed valves).  Ring-land crevice volume is not counted.
Memory: one mesh at a time, triangles pre-filtered to the bore cylinder (a few 10k), no point clouds.
"""
import argparse
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from common import glb as G                 # noqa: E402
from common import params as PR             # noqa: E402

PISTON = "piston_120a"
BOUNDARY = ["cylinder_head", "intake_valve_1", "intake_valve_2", "exhaust_valve_1", "exhaust_valve_2",
            "spark_plug_l", "spark_plug_r", "cylinder"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bike", default="dr650se")
    ap.add_argument("--glb")
    ap.add_argument("--report")
    ap.add_argument("--grid", type=float, default=0.4)
    a = ap.parse_args()
    glb = a.glb or os.path.join(REPO, "build", f"{a.bike}.raw.glb")
    rep = a.report or os.path.join(REPO, "build", "reports", f"{a.bike}_engine_compression.json")
    gltf, binc = G.read(glb)
    nodes = gltf["nodes"]
    W = {i: np.array(m, dtype=float) for i, m in G.world_matrices(gltf).items()}
    by = {n.get("name"): i for i, n in enumerate(nodes)}
    ei = by["rig_engine"]
    ep = nodes[ei]["extras"]["engineParams"]
    ep = json.loads(ep) if isinstance(ep, str) else ep
    P = PR.load(a.bike)
    val = lambda k: float(P[k]["v"] if isinstance(P[k], dict) and "v" in P[k] else P[k])   # noqa: E731
    bore, stroke, cr_sm = val("engine.bore"), val("engine.stroke"), val("engine.compression_ratio")
    C = (W[ei] @ np.r_[np.array(ep.get("crankCenter", [0, 0, 0]), float), 1.0])[:3]
    ax = W[ei][:3, :3] @ np.array(ep["cylinderAxis"], float)
    ax /= np.linalg.norm(ax)
    pp = np.cross(ax, [0.0, 0.0, 1.0])
    pp /= np.linalg.norm(pp)
    zz = np.cross(pp, ax)
    H, RB = a.grid, bore / 2.0
    gx = np.arange(-RB + H / 2, RB, H)
    n = len(gx)
    GX, GY = np.meshgrid(gx, gx, indexing="ij")
    inside = (np.hypot(GX, GY) < RB).ravel()

    def tris(name):
        i = by[name]
        V, F, k = [], [], 0
        for prim in gltf["meshes"][nodes[i]["mesh"]]["primitives"]:
            v = G.accessor_array(gltf, binc, prim["attributes"]["POSITION"])
            f = G.accessor_array(gltf, binc, prim["indices"]).astype(np.int64).reshape(-1, 3)
            V.append(v)
            F.append(f + k)
            k += len(v)
        v = np.vstack(V) @ W[i][:3, :3].T + W[i][:3, 3]
        d = (v - C) * 1000.0
        q = np.c_[d @ pp, d @ zz, d @ ax]
        t = q[np.vstack(F)]
        keep = np.hypot(t[:, :, 0], t[:, :, 1]).min(1) < RB + 1.0
        return t[keep]

    def hits(t):
        i0 = np.ceil((t[:, :, 0].min(1) - gx[0]) / H).astype(int)
        i1 = np.floor((t[:, :, 0].max(1) - gx[0]) / H).astype(int)
        j0 = np.ceil((t[:, :, 1].min(1) - gx[0]) / H).astype(int)
        j1 = np.floor((t[:, :, 1].max(1) - gx[0]) / H).astype(int)
        span = np.maximum(i1 - i0 + 1, j1 - j0 + 1)
        oc, ow = [], []

        def bary(T, I, J):
            ok = (I >= 0) & (I < n) & (J >= 0) & (J < n)
            x, y = gx[np.clip(I, 0, n - 1)], gx[np.clip(J, 0, n - 1)]
            A, B, Cc = T[..., 0, :], T[..., 1, :], T[..., 2, :]
            den = (B[..., 1] - Cc[..., 1]) * (A[..., 0] - Cc[..., 0]) + (Cc[..., 0] - B[..., 0]) * (A[..., 1] - Cc[..., 1])
            den = np.where(np.abs(den) < 1e-12, np.nan, den)
            l1 = ((B[..., 1] - Cc[..., 1]) * (x - Cc[..., 0]) + (Cc[..., 0] - B[..., 0]) * (y - Cc[..., 1])) / den
            l2 = ((Cc[..., 1] - A[..., 1]) * (x - Cc[..., 0]) + (A[..., 0] - Cc[..., 0]) * (y - Cc[..., 1])) / den
            l3 = 1.0 - l1 - l2
            ok &= (l1 >= -1e-9) & (l2 >= -1e-9) & (l3 >= -1e-9)
            w = l1 * A[..., 2] + l2 * B[..., 2] + l3 * Cc[..., 2]
            oc.append((I * n + J)[ok])
            ow.append(w[ok])
        for s in range(1, 7):
            m = span == s
            if m.any():
                for di in range(s):
                    for dj in range(s):
                        bary(t[m], i0[m] + di, j0[m] + dj)
        for k in np.nonzero(span > 6)[0]:
            I, J = np.meshgrid(np.arange(i0[k], i1[k] + 1), np.arange(j0[k], j1[k] + 1), indexing="ij")
            bary(t[k], I.ravel(), J.ravel())
        return (np.concatenate(oc), np.concatenate(ow)) if oc else (np.zeros(0, int), np.zeros(0))

    pc, pw = hits(tris(PISTON))
    top = np.full(n * n, -np.inf)
    np.maximum.at(top, pc, pw)
    roof = np.full(n * n, np.inf)
    who = np.full(n * n, -1)
    for k, nm in enumerate(BOUNDARY):
        if nm not in by:
            continue
        c, w = hits(tris(nm))
        m = w > top[c] + 1e-3
        u = np.full(n * n, np.inf)
        np.minimum.at(u, c[m], w[m])
        b = u < roof
        roof[b], who[b] = u[b], k
    deck = float(np.max(top[inside & np.isfinite(top)]))
    h = np.where(inside & np.isfinite(top) & np.isfinite(roof), roof - top, 0.0)
    cd = val("geom.engine.head.chamber_depth") if "geom.engine.head.chamber_depth" in P else 10.0
    leak = inside & np.isfinite(roof) & (roof > deck + 2.0 * cd + 5.0)
    cell = H * H / 1000.0
    vc = float(h.sum() * cell)
    vs = math.pi / 4.0 * bore ** 2 * stroke / 1000.0
    out = {"bike": a.bike, "glb": os.path.relpath(glb, REPO), "gridMm": H, "boreMm": bore, "strokeMm": stroke,
           "columns": int(inside.sum()), "columnsWithoutCrown": int((inside & ~np.isfinite(top)).sum()),
           "columnsOpen": int((inside & ~np.isfinite(roof)).sum()), "crownTopMm": round(deck, 3),
           "roofByPart": {BOUNDARY[k]: int(((who == k) & inside).sum()) for k in range(len(BOUNDARY))},
           "leakColumns": int(leak.sum()), "leakVolumeCm3": round(float(h[leak].sum() * cell), 3),
           "reliefVolumeCm3": round(float(np.clip(deck - top, 0, None)[inside & np.isfinite(top)].sum() * cell), 3),
           "VcCm3": round(vc, 3), "VsCm3": round(vs, 3), "compressionRatio": round((vs + vc) / vc, 3),
           "compressionRatioSM": cr_sm, "VcTargetCm3": round(vs / (cr_sm - 1.0), 3),
           "chamberHeightMaxMm": round(float(h.max()), 3), "squishMinMm": round(float(h[h > 0].min()), 3) if (h > 0).any() else None}
    os.makedirs(os.path.dirname(rep), exist_ok=True)
    json.dump(out, open(rep, "w"), indent=1)
    print(f"[compression] Vc {out['VcCm3']} cm3 (target {out['VcTargetCm3']}), CR {out['compressionRatio']} vs SM "
          f"{cr_sm}, leak columns {out['leakColumns']} ({out['leakVolumeCm3']} cm3) -> {os.path.relpath(rep, REPO)}")


if __name__ == "__main__":
    main()
