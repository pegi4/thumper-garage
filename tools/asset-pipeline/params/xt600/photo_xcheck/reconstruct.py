"""Back-project hand-picked features of the SG2012 photo onto known z-planes.

Photo: research/_3d-references/ortho/xt600_1988_commons_SG2012_photo.jpg (2000x1325, Wikimedia Commons,
"Yamaha XT600 (1988)", a 2KF in the target white/Fire Red scheme, on road tyres, side stand down, bars turned).

Camera model (camfit3.py): pinhole, principal point at the image centre, focal length fixed from EXIF
(FocalLength 28 mm on a Nikon D5100, 23.6 mm sensor, 2000 px wide -> f = 2373 px; FocalLengthIn35mmFilm 42
agrees). Pose fitted to the two gold Daido rim edges (rimedge.py: 252 edge points, gold-colour segmentation)
modelled as circles of radius bead/2 + rim-flange height (FL = 6/9/10 mm tried), the front rim free to
steer about the OEM steering axis (27.25 deg, trail 109 mm), plus the two axle-end pixels.
Fit rms 0.6-0.7 px. The three camera solutions (FL 6, 9, 10 mm) bracket the calibration uncertainty.

Pixel picks were read on zoomed gridded crops by the params-xt600 task (2026-12-16); each pick states the
z-plane assumed for the feature. Output: photo_points.json (mean over cameras, spread = max-min).
Frame: rear axle at x=0, y = 0.340 m (OEM-derived rear radius), z=0 centre plane; the bike frame's
orientation is fixed by the steering-axis model, so y carries an attitude uncertainty of ~+-15 mm at x=0.5.

Run: .asset-venv/bin/python -I reconstruct.py   (from this directory)
"""
import json
import os

import numpy as np
from scipy.spatial.transform import Rotation as Rot

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 2000, 1325
REAR_AXLE_Y = 0.340
CAMS = ["camera_fl6.json", "camera_fl9.json", "camera_fl10.json"]

# feature: (u px, v px, z plane m, identification confidence note)
PICKS = {
    "rear_axle_nut": (415, 865, 0.115, "axle nut, right side (fit constraint; check only)"),
    "pivot_candidate_washer": (822, 788, 0.13, "round boss with ~9 mm hole on the right frame plate at the front end of the swingarm; "
                                               "either the swingarm pivot shaft end or the rear engine-mount collar (ambiguous)"),
    "swingarm_visible_front_end": (760, 812, 0.09, "front-most visible point of the silver swingarm beam (pivot is ahead of it)"),
    "clutch_cover_centre": (954, 809, 0.17, "centre of the round right-hand clutch cover = mainshaft (clutch) axis"),
    "small_round_cover": (1051, 775, 0.16, "small round cover ahead of the clutch cover (crank end or oil-filter cover; unidentified)"),
    "seat_top_lowest_visible": (905, 402, 0.0, "lowest point of the visible seat top line"),
    "tank_top_front": (1180, 300, 0.0, "front top corner of the tank shell"),
    "tail_light_lens": (215, 335, 0.0, "tail-light lens on the rear fender"),
    "rear_fender_tip": (170, 365, 0.0, "rear-most point of the rear fender (number-plate holder hangs below it)"),
    "muffler_outlet": (245, 440, 0.12, "muffler end cap / outlet, right side"),
    "carb_body": (965, 575, 0.03, "Teikei carburettor body"),
    "header_front_bend": (1215, 700, 0.04, "front-most bend of the twin downpipes"),
    "cylinder_fin_line_1": [(1050, 606.7, 0.07), (1166.7, 650.0, 0.07)],
    "cylinder_fin_line_2": [(1046.7, 630.0, 0.07), (1180.0, 676.7, 0.07)],
}


def camera(fn):
    c = json.load(open(os.path.join(HERE, fn)))
    p = np.array(c["params"])
    f = p[0]
    R = Rot.from_rotvec(p[1:4]).as_matrix()
    t = p[4:7]
    return f, R, -R.T @ t, c


def backproject(cam, u, v, z):
    f, R, C, _ = cam
    d = R.T @ np.array([(u - W / 2) / f, (v - H / 2) / f, 1.0])
    s = (z - C[2]) / d[2]
    X = C + s * d
    X[1] += REAR_AXLE_Y
    return X


def main():
    cams = [camera(fn) for fn in CAMS]
    out = {"_meta": {"photo": "research/_3d-references/ortho/xt600_1988_commons_SG2012_photo.jpg",
                     "cameras": {fn: {"rms_px": c[3]["rms"], "flange_mm": c[3]["flange_mm"], "focal_px": c[3]["params"][0],
                                      "front_steer_deg": float(np.degrees(c[3]["params"][8])),
                                      "front_alpha_deg": float(np.degrees(c[3]["params"][7])),
                                      "camera_centre_m": (c[2] + np.array([0, REAR_AXLE_Y, 0])).round(3).tolist()}
                                 for fn, c in zip(CAMS, cams)},
                     "units": "m, bike frame (rear axle (0, 0.340, 0))",
                     "note": "front-of-bike features are NOT reconstructed: the bars are turned ~30 deg and the "
                             "front axle height (alpha) hits its bound, so the front calibration is unreliable."},
           "points": {}}
    for k, v in PICKS.items():
        if k.startswith("cylinder_fin"):
            angs = []
            for cam in cams:
                a = backproject(cam, *v[0]); b = backproject(cam, *v[1]); d = b - a
                angs.append(float(np.degrees(np.arctan2(-d[1], d[0]))))
            out["points"][k] = {"fin_slope_deg_down_forward": round(float(np.mean(angs)), 2),
                                "spread_deg": round(max(angs) - min(angs), 2),
                                "note": "cylinder fins are normal to the cylinder axis, so this equals the forward tilt"}
            continue
        u, vv, z, note = v
        P = np.array([backproject(cam, u, vv, z) for cam in cams])
        out["points"][k] = {"px": [u, vv], "z_plane": z, "xyz": P.mean(0).round(4).tolist(),
                            "spread": (P.max(0) - P.min(0)).round(4).tolist(), "note": note}
    with open(os.path.join(HERE, "photo_points.json"), "w") as f:
        json.dump(out, f, indent=1)
    for k, v in out["points"].items():
        print(k, v.get("xyz", v.get("fin_slope_deg_down_forward")), v.get("spread", v.get("spread_deg")))


if __name__ == "__main__":
    main()
