"""DR650SE bodywork checks (MODELING-PLAN 5.2 step 12; BW1-BW3, G7, X1, mesh integrity, mounting / float graph).

    tools/heavy.sh .asset-venv/bin/python -I tools/asset-pipeline/body_check.py [--glb build/dr650se_bodywork.raw.glb]
        [--out build/review/dr650se_bodywork]

Reads the raw bodywork GLB, the CAD manifest (build/cad/dr650se/bodywork/manifest.json), the environment exports
(build/dr650se_chassis / engine_exterior / intake / exhaust .raw.glb) and the overlay renders written by the
Blender step (overlay_*.png in the CGI pixel frame).  Writes <out>/body_report.json (validate.py json_value rows of
checks/dr650se_bodywork.json read it) + overlay comparison PNGs.

  mesh       every mesh node closed (each welded edge shared by exactly 2 triangles) and enclosing a positive
             signed volume (mm^3)
  mount      contact graph: a node touches another when their surfaces come within CONTACT_MM (dense samples,
             k=1 KD queries); every bodywork node must reach an environment node (chassis / engine / intake /
             exhaust) through touching bodywork nodes; declared exceptions (headlamp housing 333A not modelled)
  BW1        side-view bbox of each panel vs the bbox of its CGI outline readings (+-5 mm)
  BW2        tank cavity litres (CAD manifest: outer loft offset inward by the wall) vs fuel.tank.capacity 13.0 L
  BW3        seat top line on the centre plane (ray casts) vs the CGI top line and the SM seat height (+-10 mm)
  G7         per panel: mean distance of the CGI outline readings (geom records' px) to the model silhouette
             boundary in the overlay render (mm); yellow group (tank, front cover, cowl, front fender): mask vs
             CGI yellow mask, symmetric mean boundary distance
  X1         clearances: steering at +-lock (bodywork / chassis steering parts vs frame-fixed bodywork / frame),
             front fork bottom-out (front fender vs front tyre), rear bottom-out (rear fender parts vs rear tyre)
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

import validate as V                               # noqa: E402
from common import frame_measures as FM            # noqa: E402
from common.obstacles import Field, pose_overrides, world_with  # noqa: E402

CONTACT_MM = 1.0
ENV = ["build/dr650se_chassis.raw.glb", "build/dr650se_engine_exterior.raw.glb", "build/dr650se_intake.raw.glb",
       "build/dr650se_exhaust.raw.glb"]
STEER_BODY = ("front_fender_451a", "headlamp_cover_451a", "headlamp_cover_tape_451a", "bolt_hex_m6x16_451a",
              "washer_6p1x17x4p8_451a", "screw_451a", "washer_09169_06032_451a")
FLOAT_EXCEPT = {"headlamp_cover_451a": "mounts to the HEADLAMP housing (FIG.333A, not modelled yet)",
                "headlamp_cover_tape_451a": "decal on the headlamp cover (cover floats: 333A not modelled)",
                "screw_451a": "into the headlamp housing (333A, not modelled)",
                "washer_09169_06032_451a": "under the cover screws (cover floats: 333A not modelled)"}
CGI = "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png"
MMPX = 1.0954


def tris(m, name):
    Vv, F = FM._tris(m, [name], V._mul)
    return np.asarray(Vv, float), np.asarray(F, np.int64)


def mesh_integrity(Vv, F):
    q = np.round(Vv / 1e-3).astype(np.int64)
    _, inv = np.unique(q, axis=0, return_inverse=True)
    f = inv.reshape(-1)[F]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
    _, cnt = np.unique(e, axis=0, return_counts=True)
    a, b, c = Vv[F[:, 0]], Vv[F[:, 1]], Vv[F[:, 2]]
    vol = float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6.0)
    return {"tris": int(len(F)), "openEdges": int((cnt == 1).sum()), "nonManifoldEdges": int((cnt > 2).sum()),
            "volumeMm3": round(vol, 1), "watertight": bool((cnt == 2).all()), "positive": vol > 0}


def ray_hits(Vv, F, o, d):
    a, b, c = Vv[F[:, 0]], Vv[F[:, 1]], Vv[F[:, 2]]
    e1, e2 = b - a, c - a
    p = np.cross(d, e2)
    det = (e1 * p).sum(1)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
    s = o - a
    u = (s * p).sum(1) * inv
    q = np.cross(s, e1)
    v = (q * d).sum(1) * inv
    t = (q * e2).sum(1) * inv
    hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-6)
    return t[hit]


def rot_about(P, origin, axis, deg):
    a = math.radians(deg)
    k = np.asarray(axis, float) / np.linalg.norm(axis)
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    R = np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
    return (P - origin) @ R.T + origin


def px_to_app(u, v):
    return (u - 503.0) * MMPX, 323.85 + (1088.4 - v) * MMPX


def boundary(mask):
    from scipy import ndimage
    er = ndimage.binary_erosion(mask)
    return mask & ~er


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--glb", default="build/dr650se_bodywork.raw.glb")
    ap.add_argument("--out", default="build/review/dr650se_bodywork")
    a = ap.parse_args()
    out = os.path.join(REPO, a.out)
    os.makedirs(out, exist_ok=True)
    man = json.load(open(os.path.join(REPO, "build", "cad", "dr650se", "bodywork", "manifest.json")))
    geom = json.load(open(os.path.join(HERE, "params", "dr650se", "_geom_bodywork.json")))["params"]
    rep = {"glb": a.glb, "rows": {}}
    m = V.Model(os.path.join(REPO, a.glb))
    names = [n["name"] for n in m.nodes if n.get("mesh") is not None]
    body = {n: tris(m, n) for n in names}

    # ------------------------------------------------------------------ mesh integrity
    integ = {n: mesh_integrity(*body[n]) for n in names}
    bad = {n: r for n, r in integ.items() if not (r["watertight"] and r["positive"])}
    rep["mesh"] = {"nodes": len(names), "failing": bad, "all": integ,
                   "totalTris": int(sum(r["tris"] for r in integ.values()))}
    rep["rows"]["MESH.closed_positive_failures"] = {"value": len(bad)}

    # ------------------------------------------------------------------ contact / float graph (rest pose)
    Fd = Field(spacing=1.0)
    for n in names:
        Vv, F = body[n]
        S = FM._samples(Vv, F, 1.0)[0]
        Fd._push("body:" + n, np.concatenate([Vv, S]))
    blo = np.min([body[n][0].min(0) for n in names], axis=0) - 30.0
    bhi = np.max([body[n][0].max(0) for n in names], axis=0) + 30.0
    for g in ENV:
        em = V.Model(os.path.join(REPO, g))
        for nd in em.nodes:
            nm = nd.get("name")
            if nd.get("mesh") is None:
                continue
            Vv, F = tris(em, nm)
            if len(F) == 0 or np.any(Vv.max(0) < blo) or np.any(Vv.min(0) > bhi):
                continue
            S = FM._samples(Vv, F, 1.5)[0]
            Fd._push("env:" + nm, np.concatenate([Vv, S]))
    labs = {nm: i for i, nm in enumerate(Fd.names)}
    touch = {n: {} for n in names}
    for n in names:
        P = Fd.P[labs["body:" + n]]
        for j, other in enumerate(Fd.names):
            if other == "body:" + n:
                continue
            d, _ = Fd.nearest_in_node(j, P, CONTACT_MM + 0.5)
            if d <= CONTACT_MM:
                touch[n][other] = round(d, 3)
    grounded = {n for n in names if any(o.startswith("env:") for o in touch[n])}
    changed = True
    while changed:
        changed = False
        for n in names:
            if n not in grounded and any(o[5:] in grounded for o in touch[n] if o.startswith("body:")):
                grounded.add(n)
                changed = True
    floating = sorted(n for n in names if n not in grounded and n not in FLOAT_EXCEPT)
    excepted = sorted(n for n in names if n not in grounded and n in FLOAT_EXCEPT)
    rep["mount"] = {"contactMm": CONTACT_MM, "floating": floating, "floatExceptions":
                    {n: FLOAT_EXCEPT[n] for n in excepted},
                    "touches": {n: sorted(touch[n]) for n in names}}
    rep["rows"]["MOUNT.floating_nodes"] = {"value": len(floating)}

    # ------------------------------------------------------------------ BW1 side-view bboxes vs CGI outlines
    def bb_xy(nodes):
        P = np.concatenate([body[n][0] for n in nodes if n in body])
        return P[:, 0].min(), P[:, 0].max(), P[:, 1].min(), P[:, 1].max()

    def pts(*keys):
        out = []
        for k in keys:
            if k == "@seat_nose":                    # CGI nose tip reading of geom.body.seat.x_span (px 1240, 428)
                out.append(list(px_to_app(1240.0, 428.0)))
                continue
            v = geom[k]["value"]
            out += [p for p in v if isinstance(p, list) and len(p) == 2]
        return np.asarray(out, float)

    bw1 = {}
    cases = {"tank": (["fuel_tank_420a"], ["geom.body.tank.top", "geom.body.tank.wing_front_top",
                                           "geom.body.tank.bottom"], ("xmax", "ymax")),
             "seat": (["seat"], ["geom.body.seat.top_cgi", "@seat_nose"], ("xmin", "xmax", "ymax")),
             "frame_cover_r": (["frame_cover_r_445a"], ["geom.body.frame_cover.outline"], ("xmin", "xmax", "ymin")),
             "headlamp_cover": (["headlamp_cover_451a"], ["geom.body.headlamp_cover.outline"],
                                ("xmin", "xmax", "ymin", "ymax")),
             "front_fender": (["front_fender_451a"], ["geom.body.front_fender.top", "geom.body.front_fender.skirt"],
                              ("xmax", "ymax")),
             "rear_fender_body": (["rear_fender_body_474a"], ["geom.body.rear_fender.top"], ("xmin",)),
             "tank_front_cover": (["fuel_tank_front_cover"], ["geom.body.tank_front_cover.outline"],
                                  ("xmin", "xmax", "ymin", "ymax"))}
    worst = 0.0
    for k, (nodes, keys, faces) in cases.items():
        mx = bb_xy(nodes)
        Q = pts(*keys)
        cg = (Q[:, 0].min(), Q[:, 0].max(), Q[:, 1].min(), Q[:, 1].max())
        dd = {f: round(float(mx[i] - cg[i]), 1) for i, f in enumerate(("xmin", "xmax", "ymin", "ymax"))}
        sel = {f: dd[f] for f in faces}
        w = max(abs(v) for v in sel.values())
        worst = max(worst, w)
        bw1[k] = {"model": [round(float(v), 1) for v in mx], "cgi": [round(float(v), 1) for v in cg],
                  "deltaMm": dd, "checkedFaces": sel, "worstMm": round(w, 1), "pass": w <= 5.0}
    rep["BW1"] = bw1
    rep["rows"]["BW1.worst_face_mm"] = {"value": round(worst, 1)}

    # ------------------------------------------------------------------ BW2
    cav = man["checks"]["BW2.tank_cavity_L"]
    rep["BW2"] = cav
    rep["rows"]["BW2.tank_cavity_L"] = {"value": cav["value"]}
    rep["rows"]["BW2.tank_cavity_err_pct"] = {"value": abs(cav["errPct"])}
    rep["rows"]["BW2.tank_cavity_ratio"] = {"value": round(cav["value"] / cav["target"], 4)}

    # ------------------------------------------------------------------ BW3 seat top line (centre plane)
    Vs, Fs = body["seat"]
    top_cgi = np.asarray(geom["geom.body.seat.top_cgi"]["value"], float)
    rows = []
    for x, yc in top_cgi:
        t = ray_hits(Vs, Fs, np.array([x, 2000.0, 0.0]), np.array([0.0, -1.0, 0.0]))
        if len(t):
            rows.append([float(x), round(2000.0 - float(t.min()), 1), float(yc)])
    xs = np.linspace(top_cgi[:, 0].min() + 5, 700.0, 140)
    tops = []
    for x in xs:
        t = ray_hits(Vs, Fs, np.array([x, 2000.0, 0.0]), np.array([0.0, -1.0, 0.0]))
        if len(t):
            tops.append((float(x), 2000.0 - float(t.min())))
    low = min(tops, key=lambda q: q[1])
    dev = [r[1] - r[2] for r in rows]
    rep["BW3"] = {"lowPoint": [round(low[0], 1), round(low[1], 1)], "smSeatHeight": 885.0,
                  "lowVsSm": round(low[1] - 885.0, 1), "cgiLow": 902.7, "lowVsCgi": round(low[1] - 902.7, 1),
                  "topLine": rows, "topLineMeanAbsVsCgi": round(float(np.mean(np.abs(dev))), 1),
                  "topLineMaxAbsVsCgi": round(float(np.max(np.abs(dev))), 1)}
    rep["rows"]["BW3.seat_low_vs_sm_mm"] = {"value": abs(round(low[1] - 885.0, 1))}
    rep["rows"]["BW3.seat_low_vs_cgi_mm"] = {"value": abs(round(low[1] - 902.7, 1))}
    rep["rows"]["BW3.seat_top_line_max_mm"] = {"value": rep["BW3"]["topLineMaxAbsVsCgi"]}

    # ------------------------------------------------------------------ G7 overlay residuals
    from PIL import Image
    from scipy import ndimage
    g7 = {}
    cg = np.asarray(Image.open(os.path.join(REPO, CGI)).convert("RGBA"), float)
    yel = (cg[..., 0] > 150) & (cg[..., 1] > 130) & (cg[..., 2] < 110) & (cg[..., 3] > 128)
    yel = ndimage.binary_opening(yel, iterations=2)
    yel = ndimage.binary_fill_holes(ndimage.binary_closing(yel, iterations=4))

    def model_mask(tag):
        p = os.path.join(out, f"overlay_{tag}.png")
        if not os.path.isfile(p):
            return None
        im = np.asarray(Image.open(p).convert("RGBA"), float)
        return im[..., 3] > 128

    pt_keys = {"tank": ["geom.body.tank.top", "geom.body.tank.wing_front_top", "geom.body.tank.bottom"],
               "seat": ["geom.body.seat.top_cgi", "geom.body.seat.side_bottom"],
               "frame_cover_r": ["geom.body.frame_cover.outline"],
               "headlamp_cover": ["geom.body.headlamp_cover.outline"],
               "front_fender": ["geom.body.front_fender.top", "geom.body.front_fender.skirt"],
               "rear_fender": ["geom.body.rear_fender.top"],
               "tank_front_cover": ["geom.body.tank_front_cover.outline"]}
    allpts = []
    for tag, keys in pt_keys.items():
        mk = model_mask(tag)
        if mk is None:
            continue
        dist = ndimage.distance_transform_edt(~boundary(mk))
        ds = []
        for k in keys:
            src = geom[k].get("source", {})
            pp = src.get("px")
            if not pp:
                continue
            for u, v in pp:
                ui, vi = int(round(u)), int(round(v))
                if 0 <= vi < dist.shape[0] and 0 <= ui < dist.shape[1]:
                    ds.append(float(dist[vi, ui]) * MMPX)
        if ds:
            g7[tag] = {"points": len(ds), "meanMm": round(float(np.mean(ds)), 1), "maxMm": round(float(np.max(ds)), 1),
                       "pass": float(np.mean(ds)) <= 8.0}
            allpts += ds
    mk = model_mask("yellow")
    if mk is not None:
        bm, bc = boundary(mk), boundary(yel)
        d_mc = ndimage.distance_transform_edt(~bc)[bm] * MMPX
        d_cm = ndimage.distance_transform_edt(~bm)[bc] * MMPX
        # CGI yellow edges far (> 60 mm) from any model edge are occlusion boundaries (fork, bars, lamp): dropped
        d_cm = d_cm[d_cm < 60.0]
        g7["yellow_mask"] = {"modelToCgiMeanMm": round(float(d_mc.mean()), 1),
                             "modelToCgiMedianMm": round(float(np.median(d_mc)), 1),
                             "cgiToModelMeanMm": round(float(d_cm.mean()), 1) if len(d_cm) else None,
                             "iou": round(float((mk & yel).sum() / max(1, (mk | yel).sum())), 3)}
        img = np.zeros(cg.shape[:2] + (3,), np.uint8)
        img[..., :] = (cg[..., :3] * 0.5).astype(np.uint8)
        img[bc] = (255, 255, 0)
        img[bm] = (255, 0, 0)
        Image.fromarray(img).save(os.path.join(out, "g7_yellow_edges.png"))
    rep["G7"] = g7
    if allpts:
        rep["rows"]["G7.outline_points_mean_mm"] = {"value": round(float(np.mean(allpts)), 1)}
    worst_part = max((v["meanMm"] for k, v in g7.items() if "meanMm" in v), default=None)
    if worst_part is not None:
        rep["rows"]["G7.worst_part_mean_mm"] = {"value": worst_part}

    # ------------------------------------------------------------------ X1 clearances in poses
    x1 = {}
    sr = man["rig"]["rig_steer"]
    O = np.asarray(sr["app_mm"], float)
    AX = np.asarray(sr["axis_dir"], float)
    static_body = [n for n in names if n not in STEER_BODY]
    steer_body = [n for n in names if n in STEER_BODY]

    def samples(nodes, src):
        return np.concatenate([np.concatenate([src[n][0], FM._samples(*src[n], 2.0)[0]]) for n in nodes])

    Pst = {n: np.concatenate([body[n][0], FM._samples(*body[n], 2.0)[0]]) for n in steer_body}
    cm = V.Model(os.path.join(REPO, ENV[0]))
    steer_env = [nd["name"] for nd in cm.nodes if nd.get("mesh") is not None and nd["name"].startswith(
        ("handle", "handlebar", "clutch_", "brake_lever", "throttle", "grip", "rear_view_mirror", "knuckle", "mc_",
         "front_brake_switch", "upper_bracket", "under_bracket", "inner_tube", "outer_tube", "fork_", "headlamp_bracket",
         "steering_"))]
    for deg in (-43.0, 43.0):
        # bodywork steering parts rotated about the axis vs frame-fixed bodywork + frame / engine
        Fs_ = Field(spacing=2.0)
        for n in static_body:
            Fs_._push("body:" + n, np.concatenate([body[n][0], FM._samples(*body[n], 2.0)[0]]))
        Vf, Ff = tris(cm, "frame")
        Fs_._push("env:frame", np.concatenate([Vf, FM._samples(Vf, Ff, 2.0)[0]]))
        best = (math.inf, None, None)
        for n, Pn in Pst.items():
            R = rot_about(Pn, O, AX, deg)
            d = Fs_.nearest_by_node(R, 60.0)
            for o, v in d.items():
                if v < best[0]:
                    best = (v, n, o)
        x1[f"steer{deg:+.0f}.body_steer_vs_static"] = {"minMm": round(best[0], 1), "node": best[1], "other": best[2]}
        # chassis steering parts (posed) vs frame-fixed bodywork
        over, _ = pose_overrides(cm, "dr650se", {"steerDeg": deg})
        cm.world = world_with(cm, over)
        Fb = Field(spacing=2.0)
        for n in ("fuel_tank_420a", "fuel_tank_front_cover", "front_cover_bracket_r", "front_cover_bracket_l",
                  "fuel_tank_molding"):
            if n in body:
                Fb._push(n, np.concatenate([body[n][0], FM._samples(*body[n], 2.0)[0]]))
        best = (math.inf, None, None)
        for nm in steer_env:
            Vv, F = tris(cm, nm)
            if len(F) == 0:
                continue
            P = np.concatenate([Vv, FM._samples(Vv, F, 2.0)[0]])
            d = Fb.nearest_by_node(P, 60.0)
            for o, v in d.items():
                if v < best[0]:
                    best = (v, nm, o)
        x1[f"steer{deg:+.0f}.chassis_steer_vs_tank"] = {"minMm": round(best[0], 1), "node": best[1], "other": best[2]}
        cm.world = world_with(cm, {})
    # front bottom-out: front fender (rest steer) vs front tyre / rim
    over, st = pose_overrides(cm, "dr650se", {"frontTravel": "bottom"})
    cm.world = world_with(cm, over)
    Ft = Field(spacing=2.0)
    for nm in ("tyre_front", "rim_front"):
        Vv, F = tris(cm, nm)
        Ft._push(nm, np.concatenate([Vv, FM._samples(Vv, F, 2.0)[0]]))
    d = Ft.nearest_by_node(Pst["front_fender_451a"], 200.0)
    x1["frontBottom.fender_vs_tyre"] = {"minMm": round(min(d.values()), 1) if d else None, "travelM": st}
    # largest fork travel keeping >= 5 mm fender-to-tyre (bisection on the posed tyre)
    def ff_clear(tr):
        ov, _ = pose_overrides(cm, "dr650se", {"frontTravel": tr})
        cm.world = world_with(cm, ov)
        F_ = Field(spacing=3.0)
        Vv, F = tris(cm, "tyre_front")
        F_._push("tyre_front", np.concatenate([Vv, FM._samples(Vv, F, 3.0)[0]]))
        dd = F_.nearest_by_node(Pst["front_fender_451a"], 400.0)
        return min(dd.values()) if dd else math.inf
    t_bot = float(list(st.values())[0])
    lo_, hi_ = 0.0, t_bot
    if ff_clear(hi_) >= 5.0:
        lo_ = hi_
    else:
        for _ in range(8):
            mid = 0.5 * (lo_ + hi_)
            if ff_clear(mid) >= 5.0:
                lo_ = mid
            else:
                hi_ = mid
    x1["frontBottom.fender_vs_tyre"]["maxTravelFor5mmM"] = round(lo_, 4)
    x1["frontBottom.fender_vs_tyre"]["bottomTravelM"] = t_bot
    x1["frontRest.fender_vs_tyre"] = {"minMm": round(ff_clear(0.0), 1)}
    cm.world = world_with(cm, {})
    # rear bottom-out: rear fender parts / seat base vs rear tyre
    over, st = pose_overrides(cm, "dr650se", {"rearTravel": "bottom"})
    cm.world = world_with(cm, over)
    Fr = Field(spacing=2.0)
    for nm in ("tyre_rear",):
        Vv, F = tris(cm, nm)
        Fr._push(nm, np.concatenate([Vv, FM._samples(Vv, F, 2.0)[0]]))
    for n in ("rear_fender_front_body", "rear_fender_mud_guard", "rear_fender_body_474a", "rear_fender_extension",
              "seat_base", "seat"):
        if n in body:
            P = np.concatenate([body[n][0], FM._samples(*body[n], 2.0)[0]])
            d = Fr.nearest_by_node(P, 300.0)
            x1[f"rearBottom.{n}_vs_tyre"] = {"minMm": round(min(d.values()), 1) if d else None}
    rep["X1"] = x1
    for k, v in x1.items():
        if v.get("minMm") is not None:
            rep["rows"][f"X1.{k}"] = {"value": v["minMm"]}

    json.dump(rep, open(os.path.join(out, "body_report.json"), "w"), indent=1, default=str)
    print(json.dumps({"rows": rep["rows"], "floating": floating, "meshFailing": list(bad)}, indent=1))


if __name__ == "__main__":
    main()
