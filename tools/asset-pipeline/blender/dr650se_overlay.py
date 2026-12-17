"""DR650SE rolling chassis vs the calibrated CGI side view: pixel residuals at the axles, swingarm pivot, steering
head (fork inner tube) and seat rails, plus overlay images (MODELING-PLAN 6.2 G7, M1).  Runs under the asset venv
on the renders blender/dr650se.py writes into <render_dir>/overlay (same pixel frame as the CGI: the axle hard
points on the scales.json axle pixels, same mm/px):

    .asset-venv/bin/python -I tools/asset-pipeline/blender/dr650se_overlay.py [render_dir]
        [--keypoints tools/asset-pipeline/refs/dr650se_chassis_keypoints.json]
Writes <render_dir>/overlay/dr650se_overlay.json and overlay PNGs (ghost, outline, crops).  The reference image is
read as data only (PIL decode).
"""
import argparse
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
BIKE = "dr650se"


def mask_of(path):
    return np.asarray(Image.open(path).convert("RGBA"))[..., 3] > 127


def outline(m):
    return m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))


def circle_fit(u, v):
    """Kasa least-squares circle: (cu, cv, r, rms)."""
    A = np.c_[2 * u, 2 * v, np.ones_like(u)]
    b = u * u + v * v
    (cu, cv, c), *_ = np.linalg.lstsq(A, b, rcond=None)
    r = math.sqrt(c + cu * cu + cv * cv)
    res = np.hypot(u - cu, v - cv) - r
    return float(cu), float(cv), float(r), float(np.sqrt(np.mean(res ** 2)))


def tyre_circle(m, centre, r0):
    """Circle fit to the outer silhouette of a tyre mask: outline pixels within 0.85-1.1 r0 of the nominal centre."""
    e = outline(m)
    v, u = np.nonzero(e)
    d = np.hypot(u - centre[0], v - centre[1])
    k = (d > 0.85 * r0) & (d < 1.1 * r0)
    cu, cv, r, rms = circle_fit(u[k].astype(float), v[k].astype(float))
    # second pass: keep the outermost ring (tread silhouette) only
    d = np.hypot(u - cu, v - cv)
    k = (d > r - 6) & (d < r + 6)
    cu, cv, r, rms = circle_fit(u[k].astype(float), v[k].astype(float))
    return cu, cv, r, rms, int(k.sum())


def first_rise(m, v, u_from, u_to):
    """First outside->inside step from the left on row v within [u_from, u_to] (sub-pixel = between the pixels)."""
    row = m[int(v), int(u_from):int(u_to) + 1]
    for i in range(1, len(row)):
        if row[i] and not row[i - 1]:
            return int(u_from) + i - 0.5
    return None


def run_centre(m, u, v0, v1, near):
    """Centre (v) of the run of mask pixels in column u between v0 and v1 nearest to `near`; also its extent."""
    col = m[int(v0):int(v1) + 1, int(round(u))]
    runs, start = [], None
    for i, x in enumerate(col):
        if x and start is None:
            start = i
        if not x and start is not None:
            runs.append((start, i - 1))
            start = None
    if start is not None:
        runs.append((start, len(col) - 1))
    if not runs:
        return None
    best = min(runs, key=lambda r: abs((r[0] + r[1]) / 2.0 + v0 - near))
    return (best[0] + best[1]) / 2.0 + v0, [best[0] + v0 - 0.5, best[1] + v0 + 0.5]


def fit_perspective(kp):
    """Pinhole fit of the CGI camera from near-side features with known z (keypoints 'perspective'): returns
    {D, c, residualsPx, to_ortho(p, z)} or None.  p_cgi = c + (p_ortho - c) * D / (D - z) (D, z in m; c in px)."""
    pr = kp.get("perspective")
    if not pr:
        return None
    obs = []
    for o in pr["observations"]:
        c0 = kp["axles"][o["centrePlane"].split(".")[1]]["centrePx"]
        obs.append((o["id"], np.array(c0, float), np.array(o["px"], float), float(o["zM"]), 1.0 / float(o.get("readTolPx", 1.0))))

    def res(x, weighted=True):
        D, cu, cv = x
        c = np.array([cu, cv])
        r = []
        for _id, p0, p, z, w in obs:
            q = c + (p0 - c) * D / (D - z)
            r += list((q - p) * (w if weighted else 1.0))
        return np.array(r)

    x = np.array([12.0, 1200.0, 100.0])
    for _ in range(100):
        r = res(x)
        J = np.zeros((len(r), 3))
        for j in range(3):
            dx = np.zeros(3)
            dx[j] = 1e-6 * max(1.0, abs(x[j]))
            J[:, j] = (res(x + dx) - r) / dx[j]
        step = np.linalg.lstsq(J, -r, rcond=None)[0]
        x = x + step
        if np.abs(step).max() < 1e-9:
            break
    D, cu, cv = (float(v) for v in x)
    rr = res(x, weighted=False).reshape(-1, 2)

    def to_ortho(p, z):
        k = D / (D - float(z))
        return (cu + (p[0] - cu) / k, cv + (p[1] - cv) / k)
    return {"D_m": round(D, 3), "c_px": [round(cu, 1), round(cv, 1)],
            "residualsPx": {o[0]: [round(float(a), 2), round(float(b), 2)] for o, (a, b) in zip(obs, rr)},
            "to_ortho": to_ortho, "pointZ": pr.get("pointZ", {})}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("render_dir", nargs="?", default=os.path.join(REPO, "build", "review", BIKE))
    ap.add_argument("--keypoints", default=os.path.join(PIPE, "refs", f"{BIKE}_chassis_keypoints.json"))
    a = ap.parse_args(argv)
    od = os.path.join(a.render_dir, "overlay")
    meta = json.load(open(os.path.join(od, "overlay_renders.json")))
    kp = json.load(open(a.keypoints))
    mmpx = meta["mmPerPx"]
    R = {k: os.path.join(REPO, v["path"]) for k, v in meta["renders"].items()}
    cpx = meta["renders"]["all"]["check_px"]
    ref = Image.open(os.path.join(REPO, kp["image"])).convert("RGBA")
    W, H = ref.size
    out = {"bike": BIKE, "image": kp["image"], "keypoints": os.path.relpath(a.keypoints, REPO), "mmPerPx": round(mmpx, 5),
           "axles": {}, "points": [], "steeringHead": {}, "seatRails": []}
    persp = fit_perspective(kp)
    if persp:
        out["perspective"] = {k: v for k, v in persp.items() if k != "to_ortho"}

    def ortho(fid, p):
        """CGI pixel of a feature -> its centre-plane (orthographic-render) equivalent; unchanged without a z."""
        z = (persp or {}).get("pointZ", {}).get(fid, {}).get("zM")
        return tuple(p) if persp is None or z is None else persp["to_ortho"](p, z)

    # ---- axles: tyre circle fits, model vs CGI
    for side, rec in ((k, v) for k, v in kp["axles"].items() if not k.startswith("_")):
        m = mask_of(R[rec["maskRender"]])
        cu, cv, r, rms, n = tyre_circle(m, rec["centrePx"], rec["radiusPx"])
        ax = cpx[rec["node"]]
        d = (cu - rec["centrePx"][0], cv - rec["centrePx"][1])
        out["axles"][side] = {
            "cgiCentrePx": rec["centrePx"], "cgiRadiusPx": rec["radiusPx"],
            "modelCircleCentrePx": [round(cu, 2), round(cv, 2)], "modelRadiusPx": round(r, 2), "fitRmsPx": round(rms, 2),
            "outlinePx": n, "modelAxlePx": [round(ax[0], 2), round(ax[1], 2)],
            "axleResidualPx": round(math.hypot(ax[0] - rec["centrePx"][0], ax[1] - rec["centrePx"][1]), 2),
            "tyreCentreResidualPx": [round(d[0], 2), round(d[1], 2)],
            "tyreCentreResidualMm": round(math.hypot(*d) * mmpx, 2),
            "radiusResidualPx": round(r - rec["radiusPx"], 2), "radiusResidualMm": round((r - rec["radiusPx"]) * mmpx, 2)}

    # ---- point features
    for q in kp["points"]:
        mp = cpx[q["node"]]
        cq = ortho(q["id"], q["px"])
        d = (mp[0] - cq[0], mp[1] - cq[1])
        d0 = (mp[0] - q["px"][0], mp[1] - q["px"][1])
        out["points"].append({"id": q["id"], "node": q["node"], "cgiPx": q["px"], "cgiOrthoPx": [round(cq[0], 2), round(cq[1], 2)],
                              "modelPx": [round(mp[0], 2), round(mp[1], 2)],
                              "dPx": [round(d[0], 2), round(d[1], 2)], "distPx": round(math.hypot(*d), 2),
                              "distMm": round(math.hypot(*d) * mmpx, 2), "distMmNoPerspective": round(math.hypot(*d0) * mmpx, 2),
                              "readTolPx": q["readTolPx"], "what": q["what"]})

    # ---- steering head: fork inner-tube rear edge
    sh = kp["steeringHead"]
    m = mask_of(R[sh["maskRender"]])
    a0_, b0_ = sh["cgiEdge"]["slope"], sh["cgiEdge"]["intercept"]
    a_, b_ = a0_, b0_
    if persp and (persp["pointZ"].get("steering_head_edge") or {}).get("zM") is not None:
        vr = sh["cgiEdge"]["vRange"]
        pts = [ortho("steering_head_edge", (a0_ * v + b0_, v)) for v in np.linspace(vr[0], vr[1], 11)]
        a_, b_ = (float(x) for x in np.polyfit([q[1] for q in pts], [q[0] for q in pts], 1))
    ang = math.atan(a_)
    rows, mv, mu = [], [], []

    def head_offsets(a1, b1):
        r = []
        for v in sh["rows"]:
            um = first_rise(m, v, a1 * v + b1 - sh["searchPx"], a1 * v + b1 + sh["searchPx"])
            if um is not None:
                r.append((um - (a1 * v + b1)) * math.cos(math.atan(a1)) * mmpx)
        return round(float(np.mean(r)), 2) if r else None
    for v in sh["rows"]:
        uc = a_ * v + b_
        um = first_rise(m, v, uc - sh["searchPx"], uc + sh["searchPx"])
        if um is None:
            rows.append({"v": v, "cgiU": round(uc, 2), "modelU": None})
            continue
        du = um - uc
        rows.append({"v": v, "cgiU": round(uc, 2), "modelU": um, "duPx": round(du, 2),
                     "normalPx": round(du * math.cos(ang), 2), "normalMm": round(du * math.cos(ang) * mmpx, 2)})
        mv.append(v)
        mu.append(um)
    fit = np.polyfit(mv, mu, 1) if len(mv) >= 2 else None
    out["steeringHead"] = {
        "rows": rows, "cgiAngleDeg": round(math.degrees(ang), 3),
        "modelAngleDeg": round(math.degrees(math.atan(fit[0])), 3) if fit is not None else None,
        "angleResidualDeg": round(math.degrees(math.atan(fit[0])) - math.degrees(ang), 3) if fit is not None else None,
        "meanNormalMm": round(float(np.mean([r["normalMm"] for r in rows if r.get("normalMm") is not None])), 2) if mv else None,
        "maxAbsNormalMm": round(float(np.max([abs(r["normalMm"]) for r in rows if r.get("normalMm") is not None])), 2) if mv else None,
        "cgiEdgeOrtho": {"slope": round(a_, 5), "intercept": round(b_, 2)},
        "meanNormalMmNoPerspective": head_offsets(a0_, b0_)}

    # ---- seat rails
    sr = kp["seatRails"]
    m = mask_of(R[sr["maskRender"]])
    for q in sr["points"]:
        u0, v0 = q["px"]
        rc0 = run_centre(m, u0, sr["windowPx"][0], sr["windowPx"][1], v0)
        u, v = ortho(q["id"], q["px"])
        rc = run_centre(m, u, sr["windowPx"][0], sr["windowPx"][1], v)
        if rc is None:
            out["seatRails"].append({"id": q["id"], "cgiPx": q["px"], "status": "no rail in the window"})
            continue
        c, ext = rc
        out["seatRails"].append({"id": q["id"], "cgiPx": q["px"], "cgiOrthoPx": [round(u, 2), round(v, 2)],
                                 "modelRailCentreV": round(c, 2), "modelRailExtentV": ext,
                                 "dvPx": round(c - v, 2), "dvMm": round((c - v) * mmpx, 2),
                                 "dvMmNoPerspective": round((rc0[0] - v0) * mmpx, 2) if rc0 else None,
                                 "readTolPx": q["readTolPx"], "what": q["what"]})

    # ---- summary
    s = {"axleResidualPxMax": max(r["axleResidualPx"] for r in out["axles"].values()),
         "tyreCentreResidualMmMax": max(r["tyreCentreResidualMm"] for r in out["axles"].values()),
         "tyreRadiusResidualMm": {k: r["radiusResidualMm"] for k, r in out["axles"].items()},
         "pivotMm": next((p["distMm"] for p in out["points"] if p["id"] == "swingarm_pivot"), None),
         "steeringHeadMeanMm": out["steeringHead"]["meanNormalMm"],
         "steeringHeadMaxMm": out["steeringHead"]["maxAbsNormalMm"],
         "steeringHeadAngleDeg": out["steeringHead"]["angleResidualDeg"],
         "seatRailMm": {r["id"]: r.get("dvMm") for r in out["seatRails"]},
         "perspective": ({"D_m": persp["D_m"], "c_px": persp["c_px"],
                          "maxResidualPx": max(max(abs(a), abs(b)) for a, b in persp["residualsPx"].values())} if persp else None),
         "noPerspective": {"pivotMm": next((p["distMmNoPerspective"] for p in out["points"] if p["id"] == "swingarm_pivot"), None),
                           "steeringHeadMeanMm": out["steeringHead"].get("meanNormalMmNoPerspective"),
                           "seatRailMm": {r["id"]: r.get("dvMmNoPerspective") for r in out["seatRails"]}}}
    vals = [abs(s["pivotMm"] or 0), abs(s["steeringHeadMeanMm"] or 0)] + [abs(v or 0) for v in s["seatRailMm"].values()] \
        + [r["tyreCentreResidualMm"] for r in out["axles"].values()]
    s["meanAbsMm"] = round(float(np.mean(vals)), 2)
    out["summary"] = s

    # ---- images
    base = Image.new("RGBA", ref.size, (255, 255, 255, 255))
    base.alpha_composite(ref)
    allr = Image.open(R["all"]).convert("RGBA")
    ghost = allr.copy()
    ghost.putalpha(Image.fromarray((np.asarray(allr)[..., 3] * 0.55).astype(np.uint8)))
    comp = base.copy()
    comp.alpha_composite(ghost)
    ov = np.zeros((H, W, 4), np.uint8)
    for key, col in (("all", (255, 0, 0, 255)), ("frame", (0, 120, 255, 255)), ("fork_tubes", (255, 0, 255, 255)),
                     ("tyres", (0, 170, 0, 255))):
        ov[outline(mask_of(R[key]))] = col
    lines = base.copy()
    lines.alpha_composite(Image.fromarray(ov))
    for im in (comp, lines):
        d = ImageDraw.Draw(im)
        for side, r in out["axles"].items():
            for (cu, cv), rr, colr in ((r["cgiCentrePx"], r["cgiRadiusPx"], (0, 200, 0, 255)),
                                       (r["modelCircleCentrePx"], r["modelRadiusPx"], (255, 0, 255, 255))):
                d.ellipse([cu - rr, cv - rr, cu + rr, cv + rr], outline=colr, width=1)
                d.ellipse([cu - 4, cv - 4, cu + 4, cv + 4], outline=colr, width=2)
        for p in out["points"]:
            u, v = p["cgiOrthoPx"]
            mu_, mv_ = p["modelPx"]
            d.rectangle([u - 5, v - 5, u + 5, v + 5], outline=(0, 200, 0, 255), width=2)
            d.ellipse([mu_ - 4, mv_ - 4, mu_ + 4, mv_ + 4], outline=(255, 0, 255, 255), width=2)
        v0, v1 = sh["cgiEdge"]["vRange"]
        d.line([(a_ * v0 + b_, v0), (a_ * v1 + b_, v1)], fill=(0, 200, 0, 255), width=1)
        for r in rows:
            if r.get("modelU") is not None:
                d.ellipse([r["modelU"] - 2, r["v"] - 2, r["modelU"] + 2, r["v"] + 2], outline=(255, 0, 255, 255), width=1)
        for r in out["seatRails"]:
            u, v = r.get("cgiOrthoPx") or r["cgiPx"]
            d.rectangle([u - 4, v - 4, u + 4, v + 4], outline=(0, 200, 0, 255), width=2)
            if r.get("modelRailCentreV") is not None:
                d.line([(u - 8, r["modelRailCentreV"]), (u + 8, r["modelRailCentreV"])], fill=(255, 0, 255, 255), width=2)
    comp.convert("RGB").save(os.path.join(od, "dr650se_overlay_ghost.png"))
    lines.convert("RGB").save(os.path.join(od, "dr650se_overlay_outline.png"))
    for nm, box, k in (("full", (100, 300, 2250, 1420), 1), ("head", (1380, 330, 1640, 620), 3),
                       ("rear_rails", (250, 480, 720, 680), 2), ("pivot", (880, 880, 1120, 1080), 3),
                       ("rear_axle", (180, 770, 830, 1410), 1), ("front_axle", (1520, 730, 2200, 1410), 1)):
        for src, tag in ((lines, "outline"), (comp, "ghost")):
            c = src.crop(box)
            c = c.resize((c.size[0] * k, c.size[1] * k), Image.LANCZOS) if k != 1 else c
            c.convert("RGB").save(os.path.join(od, f"dr650se_overlay_{tag}_{nm}.png"))
    json.dump(out, open(os.path.join(od, "dr650se_overlay.json"), "w"), indent=1)
    print("[overlay]", json.dumps(s))
    return 0


if __name__ == "__main__":
    sys.exit(main())
