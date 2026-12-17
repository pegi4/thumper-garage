#!/usr/bin/env python3
"""Find wheel (axle) centres on a side-view reference image by a robust circle fit to the tyre
outline. Used to calibrate the image planes of blender/refs.py (stage 0.6).

    .asset-venv/bin/python -I tools/asset-pipeline/refs_fit.py IMAGE CX CY R_MIN R_MAX \
        [--angles 0:360] [--mode dark|alpha|bg] [--thr 110] [--annotate out.png]

For every ray from the approximate centre (CX, CY) it takes the OUTERMOST "ink" pixel whose
distance lies in [R_MIN, R_MAX] (the tread / tyre silhouette), then fits a circle by least squares
and rejects outliers (fenders, stands, leader lines) iteratively (residual > 3 x MAD, min 1.5 px).
Prints JSON {cx, cy, r, rms, n, n_used}. Same method family as research/_3d-references/_scripts/
fitwheel.py and research/xr650l/_scripts/verify_fit_wheels.py, generalised.
Input images are research data: this tool only reads pixels.
"""
import argparse
import json
import math
import sys

import numpy as np
from PIL import Image, ImageDraw


def ink_mask(img, mode, thr):
    a = np.asarray(img.convert("RGBA")).astype(np.int32)
    if mode == "alpha":
        return a[..., 3] > 200
    if mode == "dark":
        g = (0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2])
        return g < thr
    # "bg": differs from the median border colour
    border = np.concatenate([a[:4, :, :3].reshape(-1, 3), a[-4:, :, :3].reshape(-1, 3),
                             a[:, :4, :3].reshape(-1, 3), a[:, -4:, :3].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    return np.abs(a[..., :3] - bg).sum(-1) > thr


def ray_points(mask, cx, cy, r0, r1, angles):
    h, w = mask.shape
    pts = []
    for t in angles:
        th = math.radians(t)
        c, s = math.cos(th), math.sin(th)
        last = None
        r = r0
        while r <= r1:
            x, y = int(round(cx + r * c)), int(round(cy + r * s))
            if 0 <= x < w and 0 <= y < h and mask[y, x]:
                last = (x, y)
            r += 0.5
        if last is not None:
            pts.append(last)
    return np.array(pts, float)


def fit_circle(p):
    A = np.c_[2 * p[:, 0], 2 * p[:, 1], np.ones(len(p))]
    b = (p ** 2).sum(1)
    c = np.linalg.lstsq(A, b, rcond=None)[0]
    cx, cy = c[0], c[1]
    r = math.sqrt(c[2] + cx * cx + cy * cy)
    res = np.sqrt((p[:, 0] - cx) ** 2 + (p[:, 1] - cy) ** 2) - r
    return cx, cy, r, res


def robust_fit(p, iters=8):
    keep = np.ones(len(p), bool)
    for _ in range(iters):
        cx, cy, r, res = fit_circle(p[keep])
        full = np.sqrt((p[:, 0] - cx) ** 2 + (p[:, 1] - cy) ** 2) - r
        mad = np.median(np.abs(full[keep] - np.median(full[keep])))
        lim = max(1.5, 3.0 * 1.4826 * mad)
        new = np.abs(full) <= lim
        if new.sum() < 12 or (new == keep).all():
            keep = new if new.sum() >= 12 else keep
            break
        keep = new
    cx, cy, r, res = fit_circle(p[keep])
    return cx, cy, r, float(np.sqrt((res ** 2).mean())), keep


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("cx", type=float)
    ap.add_argument("cy", type=float)
    ap.add_argument("rmin", type=float)
    ap.add_argument("rmax", type=float)
    ap.add_argument("--angles", default="0:360", help="deg range(s), image coords (y down): '0:360' or '-60:240'")
    ap.add_argument("--step", type=float, default=1.0)
    ap.add_argument("--mode", default="dark", choices=["dark", "alpha", "bg"])
    ap.add_argument("--thr", type=float, default=110)
    ap.add_argument("--annotate")
    a = ap.parse_args()
    img = Image.open(a.image)
    mask = ink_mask(img, a.mode, a.thr)
    angles = []
    for rng in a.angles.split(","):
        lo, hi = map(float, rng.split(":"))
        angles += list(np.arange(lo, hi, a.step))
    p = ray_points(mask, a.cx, a.cy, a.rmin, a.rmax, angles)
    if len(p) < 12:
        print(json.dumps({"error": f"only {len(p)} edge points"}))
        sys.exit(1)
    cx, cy, r, rms, keep = robust_fit(p)
    out = {"image": a.image, "size": list(img.size), "cx": round(cx, 2), "cy": round(cy, 2), "r": round(r, 2),
           "rms": round(rms, 3), "n": int(len(p)), "n_used": int(keep.sum()),
           "method": f"refs_fit.py: outermost ink pixel per ray in r[{a.rmin},{a.rmax}] from ({a.cx},{a.cy}), "
                     f"angles {a.angles}, mode {a.mode}/{a.thr}; robust LSQ circle"}
    if a.annotate:
        im = img.convert("RGB")
        d = ImageDraw.Draw(im)
        for (x, y), k in zip(p, keep):
            d.point((x, y), fill=(0, 170, 0) if k else (255, 0, 0))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(0, 90, 255))
        d.line([cx - 8, cy, cx + 8, cy], fill=(255, 0, 0))
        d.line([cx, cy - 8, cx, cy + 8], fill=(255, 0, 0))
        im.save(a.annotate)
    print(json.dumps(out))


if __name__ == "__main__":
    main()
