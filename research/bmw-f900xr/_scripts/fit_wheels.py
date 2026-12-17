"""Fit circles to the tyre outer silhouettes in a studio side photo (white background) and report scale.
Rays are cast from an approximate axle centre over angle sectors that are free of bodywork (lower half);
the outermost dark pixel (luma < thr) along each ray within [rmin, rmax] is taken as tyre edge.
Usage: python3 -I fit_wheels.py <img> <rx> <ry> <fx> <fy> <rmin> <rmax> [thr]  (pixel coords of the full image)"""
import sys, json, math
import numpy as np
from PIL import Image
f = sys.argv[1]; rx, ry, fx, fy, rmin, rmax = map(float, sys.argv[2:8]); thr = float(sys.argv[8]) if len(sys.argv) > 8 else 90
g = np.asarray(Image.open(f).convert('L')).astype(float); H, W = g.shape
def edge_points(cx, cy, angles):
    pts = []
    for a in angles:
        t = math.radians(a); last = None
        for r in np.arange(rmin, rmax, 0.5):
            x = int(round(cx + r * math.cos(t))); y = int(round(cy + r * math.sin(t)))
            if 0 <= x < W and 0 <= y < H and g[y, x] < thr: last = (cx + r * math.cos(t), cy + r * math.sin(t))
        if last: pts.append(last)
    return np.array(pts)
def fit(p):
    A = np.c_[2 * p[:, 0], 2 * p[:, 1], np.ones(len(p))]; b = (p ** 2).sum(1)
    c, *_ = np.linalg.lstsq(A, b, rcond=None); r = math.sqrt(c[2] + c[0] ** 2 + c[1] ** 2)
    res = np.sqrt(((p - c[:2]) ** 2).sum(1)) - r
    return c[0], c[1], r, float(np.abs(res).max()), float(res.std())
# image y down: angles 20..160 deg = lower half; add rear-facing sector for rear wheel (160..200) and front (-20..20)
out = {}
for name, cx, cy, sect in [('rear', rx, ry, list(range(15, 166, 3)) + list(range(166, 200, 3))),
                           ('front', fx, fy, list(range(-20, 20, 3)) + list(range(20, 165, 3)))]:
    p = edge_points(cx, cy, sect)
    x, y, r, mx, sd = fit(p)
    # one refit with outliers removed
    d = np.abs(np.sqrt(((p - [x, y]) ** 2).sum(1)) - r); p2 = p[d < 3 * max(sd, 0.5)]
    x, y, r, mx, sd = fit(p2)
    out[name] = {'cx': round(x, 1), 'cy': round(y, 1), 'r_px': round(r, 1), 'n': int(len(p2)), 'resid_sd_px': round(sd, 2), 'resid_max_px': round(mx, 2)}
out['axle_distance_px'] = round(math.hypot(out['front']['cx'] - out['rear']['cx'], out['front']['cy'] - out['rear']['cy']), 1)
out['ground_y_px_rear'] = round(out['rear']['cy'] + out['rear']['r_px'], 1); out['ground_y_px_front'] = round(out['front']['cy'] + out['front']['r_px'], 1)
print(json.dumps(out, indent=1))
