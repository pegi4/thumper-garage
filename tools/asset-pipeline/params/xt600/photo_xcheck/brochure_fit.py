#!/usr/bin/env python3
"""Calibrated back-projection of the Yamaha UK brochure MC-XT600-88E right-side studio photo (2KF, 1100x784).

    .asset-venv/bin/python -I tools/asset-pipeline/params/xt600/photo_xcheck/brochure_fit.py

Input (read-only research data, pixels only):
    research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__2.jpg
Output (this folder):
    brochure_points.json   cameras, fitted tyre radii, back-projected hard points with tolerances
    brochure_rim_edges.json  rim/tyre edge points and ellipse fits (for review)

Method (same family as camfit3.py / rimedge.py for the SG2012 photo, and refs_fit.py):
 1. gold-hue mask -> outer edge of both gold Daido rims per ray -> robust conic fit (rms ~0.4-0.6 px);
 2. dark-tyre silhouette per ray (top/bottom contact sectors excluded: fender, floor shadow);
 3. pinhole camera fit: rear wheel plane centred at (0, R_r, 0), front at (WB, R_f, 0) turned about the OEM steering
    axis by `steer`; rim circles radius = ETRTO bead/2 + flange (prior 9 +- 3 mm), tyre silhouette radius = R_r / R_f
    (free), axle-end pixels (rear adjuster nut, front axle boss) at z = +0.11 m (weak). Wheelbase 1440 and caster/trail are
    OEM. The focal length and the vertical principal point are NOT observable from a cropped brochure scan (rms flat to
    0.01 px from f = 2500 to 15000 px), so a grid of cameras is fitted and every back-projected point carries the spread
    of all valid cameras (camera on the +Z side, rms < 1.5 px) in its tolerance, together with the pick tolerance (px)
    and the depth (z-plane) tolerance;
 4. picked pixels (read on 4-10x zoomed grid crops, see PICKS) back-projected onto their z plane in the bike frame
    (+X fwd, +Y up, +Z rider's right, rear axle x = 0, ground y = 0, unladen, tyres at free radius).
The photo is perspective (rear rim images ~1.7 % larger than the front: camera nearer the rear), not orthographic.
"""
import json
import math
import os

import numpy as np
from PIL import Image
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Rot

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", ".."))
IMG_REL = "research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__2.jpg"
IMG = os.path.join(REPO, IMG_REL)

WB = 1.440                    # OEM 2KF-SI1 (and the brochure spec table)
CAST = math.radians(27.25)    # OEM 2KF-SI1
TRAIL = 0.109                 # OEM 2KF-SI1
BEAD_R, BEAD_F = 0.4572 / 2, 0.5334 / 2   # ETRTO 18 in / 21 in bead-seat radii
FLANGE_PRIOR, FLANGE_SD = 0.009, 0.003     # rim flange height prior (SG2012 fit best 9 mm)
AXLE_END_Z = 0.11
AXLE_END_PX = {"rear": (177.0, 543.0), "front": (860.0, 533.75)}

# name: (px, py, z plane [m], z tol [m], pick tol [px], description)
PICKS = {
    "pivot_nut": (407.4, 485.6, 0.12, 0.03, 3, "hex nut + washer on the right frame gusset where the swingarm centreline "
                  "(rear axle -> 'MONO CROSS' beam) meets the frame; pivot shaft 34K-22141 nut"),
    "footpeg_end": (407.5, 526.0, 0.26, 0.04, 5, "end view of the right rider footpeg (dark 30x14 px block below the pivot; "
                    "bracket bolts at (384,534)/(394,546) px)"),
    "clutch_cover_centre": (476.5, 494.0, 0.17, 0.03, 3, "centre of the large round right clutch cover (mainshaft axis)"),
    "small_round_cover": (532.5, 460.0, 0.16, 0.03, 3, "small round cover ahead of / above the clutch cover (crank end or oil filter)"),
    "leg_L1": (672.0, 210.0, 0.0975, 0.01, 1.5, "right stanchion axis between the clamps (edge midpoint)"),
    "leg_L2": (698.0, 260.0, 0.0975, 0.01, 1.5, "right stanchion axis between the clamps (edge midpoint)"),
    "leg_S1": (788.0, 430.0, 0.0975, 0.01, 2, "right slider axis (silver run midpoint)"),
    "leg_S2": (835.0, 520.0, 0.0975, 0.01, 2, "right slider axis (silver run midpoint)"),
    "upper_clamp_leg": (664.4, 194.0, 0.0975, 0.01, 4, "upper bracket mid-thickness on the right leg axis"),
    "lower_clamp_leg": (707.7, 277.5, 0.0975, 0.01, 4, "under bracket mid-thickness on the right leg axis"),
    "fork_cap_top": (656.1, 178.5, 0.0975, 0.01, 4, "top of the right fork cap"),
    "front_axle_hole": (860.0, 533.75, 0.11, 0.02, 2, "axle bore in the right slider axle boss (also a fit constraint)"),
    "rear_axle_nut": (177.0, 543.0, 0.11, 0.02, 3, "rear axle nut / chain adjuster, right (also a fit constraint)"),
    "grip": (592.0, 135.0, 0.36, 0.04, 5, "right grip centre"),
    "handguard_top": (648.0, 101.0, 0.40, 0.05, 3, "top of the right hand guard (mirrors not fitted in the photo)"),
    "seat_low": (380.0, 272.5, 0.0, 0.03, 15, "lowest stretch of the seat top line (flat from x 350 to 420 px)"),
    "tank_rear_top": (470.0, 245.0, 0.0, 0.03, 4, "seat / tank top junction"),
    "tank_top": (545.0, 192.0, 0.0, 0.03, 2, "highest point of the tank shell (filler cap excluded)"),
    "tank_top_front": (615.0, 196.0, 0.0, 0.03, 4, "front top corner of the tank shell"),
    "fuel_cap_top": (575.0, 181.0, 0.0, 0.01, 2, "top of the filler cap"),
    "tail_lens": (38.0, 268.0, 0.0, 0.02, 4, "tail-light lens centre"),
    "rear_fender_tip": (5.0, 290.0, 0.0, 0.02, 3, "rear-most point of the rear fender (the plate holder below runs off the image edge)"),
    "muffler_outlet": (66.0, 318.0, 0.12, 0.03, 5, "rear end cap of the muffler"),
    "front_fender_tip": (951.7, 337.3, 0.0, 0.02, 3, "front tip of the high front fender (behind the front tyre's front-most point)"),
    "headlight_cowl_front": (751.0, 215.0, 0.0, 0.02, 4, "front edge of the headlight cowl at mid-height"),
    "fin_a": (520.0, 370.0, 0.0, 0.02, 1, "cylinder fin line, structure-tensor direction 13.5 deg below horizontal (4 windows, coherence 0.85)"),
    "fin_b": (600.0, 389.18, 0.0, 0.02, 1, "cylinder fin line (80 px along the measured fin direction)"),
    "lowest_point": (495.0, 565.0, 0.0, 0.03, 3, "lowest bike pixel under the engine (red cradle / skid plate) above the floor shadow"),
    "carb_body": (478.0, 362.0, 0.03, 0.03, 6, "Teikei Y27PV carburettor body behind the cylinder"),
    "header_front_bend": (626.0, 440.0, 0.05, 0.03, 5, "front-most bend of the downpipes (louvred heat shield) ahead of the cylinder"),
    "side_cover_rear_top": (165.0, 290.0, 0.15, 0.03, 4, "'600 4-VALVES' side cover, rear-top corner"),
    "side_cover_front_bottom": (445.0, 395.0, 0.15, 0.03, 4, "'600 4-VALVES' side cover, front-bottom corner"),
}

U_AX = np.array([-math.sin(CAST), math.cos(CAST), 0.0])


# ───────────────────────────── edges ─────────────────────────────
def gold_mask(a):
    im = a / 255.0
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    mx, mn = im.max(-1), im.min(-1)
    s = (mx - mn) / (mx + 1e-6)
    d = mx - mn + 1e-6
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return (h > 30) & (h < 60) & (s > 0.30) & (mx > 0.30)


def rim_edge(gm, c, rmin, rmax, skip=()):
    H, W = gm.shape
    pts = []
    for ang in np.arange(0, 360, 1.5):
        if any(lo <= ang <= hi for lo, hi in skip):
            continue
        t = math.radians(ang)
        rs = np.arange(rmin, rmax, 0.5)
        xs = np.round(c[0] + rs * math.cos(t)).astype(int)
        ys = np.round(c[1] + rs * math.sin(t)).astype(int)
        ok = (xs >= 0) & (xs < W) & (ys >= 0) & (ys < H)
        f = np.zeros(len(rs), bool)
        f[ok] = gm[ys[ok], xs[ok]]
        idx = np.nonzero(f)[0]
        if len(idx) < 6:
            continue
        i = idx[-1]
        if f[max(0, i - 20):i].sum() < 6:
            continue
        rr = rs[i] + 0.25
        pts.append((c[0] + rr * math.cos(t), c[1] + rr * math.sin(t)))
    return np.array(pts)


def fit_conic(p):
    x, y = p[:, 0], p[:, 1]
    D = np.stack([x * x, x * y, y * y, x, y, np.ones_like(x)], 1)
    return np.linalg.svd(D)[2][-1]


def conic_res(cf, p):
    A, B, C, D, E, F = cf
    x, y = p[:, 0], p[:, 1]
    v = A * x * x + B * x * y + C * y * y + D * x + E * y + F
    return v / np.hypot(2 * A * x + B * y + D, B * x + 2 * C * y + E)


def robust_conic(p):
    for _ in range(6):
        cf = fit_conic(p)
        r = conic_res(cf, p)
        p = p[np.abs(r) < max(2.5 * 1.4826 * np.median(np.abs(r)), 1.0)]
    cf = fit_conic(p)
    A, B, C, D, E, F = cf
    cen = np.linalg.solve([[2 * A, B], [B, 2 * C]], [-D, -E])
    M = np.array([[A, B / 2], [B / 2, C]])
    Fc = A * cen[0] ** 2 + B * cen[0] * cen[1] + C * cen[1] ** 2 + D * cen[0] + E * cen[1] + F
    w = np.linalg.eigvalsh(M)
    return p, cf, cen, np.sqrt(-Fc / w), float(np.sqrt((conic_res(cf, p) ** 2).mean()))


def tyre_edge(gray, c, r0, r1, sectors, thr=95.0):
    H, W = gray.shape
    pts = []
    for lo, hi in sectors:
        for ang in np.arange(lo, hi, 1.0):
            t = math.radians(ang)
            rs = np.arange(r0, r1, 0.25)
            xs, ys = c[0] + rs * math.cos(t), c[1] + rs * math.sin(t)
            ok = (xs >= 0) & (xs < W - 1) & (ys >= 0) & (ys < H - 1)
            rs, xs, ys = rs[ok], xs[ok], ys[ok]
            x0, y0 = np.floor(xs).astype(int), np.floor(ys).astype(int)
            fx, fy = xs - x0, ys - y0
            v = (gray[y0, x0] * (1 - fx) * (1 - fy) + gray[y0, x0 + 1] * fx * (1 - fy) + gray[y0 + 1, x0] * (1 - fx) * fy
                 + gray[y0 + 1, x0 + 1] * fx * fy)
            dark = v < thr
            idx = np.nonzero(dark)[0]
            if len(idx) == 0:
                continue
            i = idx[-1]
            if dark[max(0, i - 24):i].sum() < 12:
                continue
            rr = rs[i]
            if i + 1 < len(v) and v[i + 1] != v[i]:
                rr += 0.25 * float(np.clip((thr - v[i]) / (v[i + 1] - v[i]), 0, 1))
            pts.append((c[0] + rr * math.cos(t), c[1] + rr * math.sin(t)))
    return np.array(pts)


# ───────────────────────────── camera ─────────────────────────────
def rodrigues(v, k, a):
    return v * math.cos(a) + np.cross(k, v) * math.sin(a) + k * np.dot(k, v) * (1 - math.cos(a))


def frames(rr, rf, steer):
    G = np.array([WB + TRAIL, 0.0, 0.0])
    rear = (np.array([0.0, rr, 0.0]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]))
    front = (G + rodrigues(np.array([WB, rf, 0.0]) - G, U_AX, steer), rodrigues(np.array([1.0, 0, 0]), U_AX, steer),
             rodrigues(np.array([0, 1.0, 0]), U_AX, steer))
    return rear, front


def sampson(P, K, R, t, fr, r):
    o, e1, e2 = fr
    Hm = K @ np.stack([R @ e1, R @ e2, R @ o + t], 1)
    Hi = np.linalg.inv(Hm)
    C = Hi.T @ np.diag([1.0, 1.0, -r * r]) @ Hi
    X = np.c_[P, np.ones(len(P))]
    v = np.einsum("ni,ij,nj->n", X, C, X)
    return v / np.linalg.norm(2 * (X @ C)[:, :2], axis=1)


class Cam:
    def __init__(self, f, cx, cy, p):
        self.f, self.cx, self.cy, self.p = f, cx, cy, np.asarray(p, float)
        self.K = np.array([[f, 0, cx], [0, f, cy], [0, 0, 1.0]])
        self.R = Rot.from_rotvec(self.p[0:3]).as_matrix()
        self.t = self.p[3:6]
        self.rr, self.rf, self.steer, self.fl = self.p[6:10]
        self.C = -self.R.T @ self.t

    def proj(self, X):
        x = self.K @ (self.R @ X + self.t)
        return x[:2] / x[2]

    def back(self, u, z):
        d = self.R.T @ np.linalg.inv(self.K) @ np.array([u[0], u[1], 1.0])
        return self.C + (z - self.C[2]) / d[2] * d


def residuals(p, f, cx, cy, E):
    c = Cam(f, cx, cy, p)
    rf_, ff = frames(c.rr, c.rf, c.steer)
    ez = np.cross(ff[1], ff[2])
    ra = c.proj(rf_[0] + np.array([0, 0, AXLE_END_Z])) - np.array(AXLE_END_PX["rear"])
    fa = c.proj(ff[0] + ez * AXLE_END_Z) - np.array(AXLE_END_PX["front"])
    return np.concatenate([sampson(E["rim_r"], c.K, c.R, c.t, rf_, BEAD_R + c.fl),
                           sampson(E["rim_f"], c.K, c.R, c.t, ff, BEAD_F + c.fl),
                           0.5 * sampson(E["tyre_r"], c.K, c.R, c.t, rf_, c.rr),
                           0.5 * sampson(E["tyre_f"], c.K, c.R, c.t, ff, c.rf),
                           ra / 3.0, fa / 3.0, [2.0 * (c.fl - FLANGE_PRIOR) / FLANGE_SD]])


def fit_camera(f, cx, cy, E):
    best = None
    for C0 in [(0.7, 0.9), (0.5, 1.2), (0.9, 0.6), (0.3, 0.9), (0.7, 0.3), (0.7, 1.5)]:
        Cc = np.array([C0[0], C0[1], f / 480.0])
        z = np.array([0.72, 0.4, 0.0]) - Cc
        z /= np.linalg.norm(z)
        x = np.cross(z, [0, 1, 0])
        x /= np.linalg.norm(x)
        R = np.stack([x, np.cross(z, x), z])
        p0 = [*Rot.from_matrix(R).as_rotvec(), *(-R @ Cc), 0.33, 0.34, 0.0, FLANGE_PRIOR]
        lb = [-np.inf] * 6 + [0.29, 0.31, -0.3, 0.0]
        ub = [np.inf] * 6 + [0.36, 0.38, 0.3, 0.02]
        try:
            r = least_squares(residuals, p0, args=(f, cx, cy, E), bounds=(lb, ub), x_scale="jac", max_nfev=3000)
        except (ValueError, np.linalg.LinAlgError):
            continue
        n_geo = len(r.fun) - 5
        rms = float(np.sqrt((r.fun[:n_geo] ** 2).mean()))
        if best is None or rms < best[0]:
            best = (rms, r.x)
    return Cam(f, cx, cy, best[1]), best[0]


def main():
    a = np.asarray(Image.open(IMG).convert("RGB")).astype(float)
    H, W = a.shape[:2]
    gray = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    gm = gold_mask(a)
    E, fits = {}, {}
    for name, c0, rmin, rmax, skip in (("r", (180, 540), 80, 135, [(255, 330)]), ("f", (857, 530), 95, 150, [])):
        p, cf, cen, ax, rms = robust_conic(rim_edge(gm, c0, rmin, rmax, skip))
        E["rim_" + name] = p
        fits["rim_" + name] = {"centre_px": cen.round(2).tolist(), "semi_axes_px": ax.round(2).tolist(), "rms_px": round(rms, 3), "n": int(len(p))}
    E["tyre_r"] = tyre_edge(gray, fits["rim_r"]["centre_px"], 130, 175, [(20, 75), (105, 200)])
    E["tyre_f"] = tyre_edge(gray, fits["rim_f"]["centre_px"], 140, 185, [(-170, 75), (105, 190)])
    for k in ("tyre_r", "tyre_f"):
        c = fits["rim_" + k[-1]]["centre_px"]
        rr = np.hypot(E[k][:, 0] - c[0], E[k][:, 1] - c[1])
        fits[k] = {"median_radius_px": round(float(np.median(rr)), 2), "n": len(E[k])}
    cams = []
    for f in (2500.0, 4000.0, 6000.0, 9000.0, 15000.0):
        for dcy in (-150.0, 0.0, 150.0):
            cam, rms = fit_camera(f, W / 2, H / 2 + dcy, E)
            ok = cam.C[2] > 0 and rms < 1.5 and abs(math.degrees(cam.steer)) < 6
            cams.append((cam, rms, ok))
    valid = [(c, r) for c, r, ok in cams if ok]
    nominal = min(valid, key=lambda cr: (abs(cr[0].f - 6000.0) + abs(cr[0].cy - H / 2), cr[1]))[0]
    pts = {}
    for k, (u, v, z, zt, pxt, note) in PICKS.items():
        X0 = nominal.back((u, v), z)
        spread = np.max([np.abs(c.back((u, v), z) - X0) for c, _ in valid], axis=0)
        dpx = np.max([np.abs(nominal.back((u + du, v + dv), z) - X0) for du, dv in ((pxt, 0), (0, pxt))], axis=0)
        dz = np.abs(nominal.back((u, v), z + zt) - X0)
        tol = np.sqrt(spread ** 2 + dpx ** 2 + dz ** 2)
        tol[2] = zt
        pts[k] = {"px": [u, v], "z_plane": z, "xyz": [round(float(q), 4) for q in X0], "tol": [round(float(q), 4) for q in tol],
                  "cam_spread": [round(float(q), 4) for q in spread], "note": note}
    radii = {k: [round(float(getattr(c, k)), 4) for c, _ in valid] for k in ("rr", "rf", "fl")}
    out = {
        "_meta": {"image": IMG_REL, "size_px": [W, H], "generator": "tools/asset-pipeline/params/xt600/photo_xcheck/brochure_fit.py",
                  "source": "Yamaha UK sales brochure MC-XT600-88E (Mitsui Machinery Sales (U.K.) Ltd), inside spread, right-side studio "
                            "photo of the red/white 2KF; rehosted by motorcyclespecs.co.za (research/xt600/FOLLOWUP.md 2f)",
                  "frame": "metres; +X fwd, +Y up, +Z rider's right; rear axle x = 0; ground y = 0 (tyres at free radius)",
                  "anchors": {"wheelbase": WB, "caster_deg": 27.25, "trail": TRAIL, "rim_bead_radius": [BEAD_R, BEAD_F],
                              "flange_prior_m": [FLANGE_PRIOR, FLANGE_SD], "axle_end_z": AXLE_END_Z, "axle_end_px": AXLE_END_PX},
                  "tolerance": "per axis: sqrt(camera-grid spread^2 + pick px tol^2 + z-plane tol^2); z component = z-plane tol"},
        "edges": fits,
        "cameras": [{"f_px": c.f, "cy_px": c.cy, "rms_px": round(r, 3), "valid": bool(ok), "centre_m": c.C.round(3).tolist(),
                     "R_r": round(float(c.rr), 4), "R_f": round(float(c.rf), 4), "steer_deg": round(math.degrees(c.steer), 2),
                     "flange_mm": round(float(c.fl) * 1000, 1)} for c, r, ok in cams],
        "nominal_camera": {"f_px": nominal.f, "cy_px": nominal.cy, "centre_m": nominal.C.round(3).tolist()},
        "tyre_radius": {"rear": {"value": round(float(nominal.rr), 4), "valid_range": [min(radii["rr"]), max(radii["rr"])]},
                        "front": {"value": round(float(nominal.rf), 4), "valid_range": [min(radii["rf"]), max(radii["rf"])]},
                        "flange_mm_range": [round(min(radii["fl"]) * 1000, 1), round(max(radii["fl"]) * 1000, 1)],
                        "tyre_to_rim_px_ratio": {"rear": round(fits["tyre_r"]["median_radius_px"] / float(np.mean(fits["rim_r"]["semi_axes_px"])), 4),
                                                 "front": round(fits["tyre_f"]["median_radius_px"] / float(np.mean(fits["rim_f"]["semi_axes_px"])), 4)}},
        "points": pts,
    }
    with open(os.path.join(HERE, "brochure_points.json"), "w") as fh:
        json.dump(out, fh, indent=1)
        fh.write("\n")
    with open(os.path.join(HERE, "brochure_rim_edges.json"), "w") as fh:
        json.dump({k: np.round(v, 2).tolist() for k, v in E.items()}, fh)
    print(json.dumps({"edges": fits, "valid_cameras": len(valid), "of": len(cams), "tyre_radius": out["tyre_radius"]}, indent=1))
    for k, v in pts.items():
        print(f"  {k:24s} {v['xyz']}  tol {v['tol']}")


if __name__ == "__main__":
    main()
