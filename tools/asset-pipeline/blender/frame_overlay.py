"""Frame overlay against the calibrated CGI side view + pixel residuals at key points (MODELING-PLAN 5.2
step 6 "fit to the ortho view"; G7-style check for the frame body).  Runs under the asset venv (it starts
Blender itself):

    .asset-venv/bin/python -I tools/asset-pipeline/blender/frame_overlay.py dr650se [out_dir]
        [--manifest build/cad/dr650se/frame/manifest.json] [--keypoints refs/dr650se_frame_keypoints.json]

Steps
 1. refs/<bike>.json -> primary calibrated image; research/_3d-references/ortho/scales.json -> axle pixels.
 2. Blender (blender/<bike>_frame.py, frame_assemble.py) renders two transparent side views in the image's
    pixel frame (same mm/px, axles on the scales.json pixels): the frame body alone (silhouette mask) and
    the whole frame package.
 3. Residuals: for every edge key point, the signed distance (px along the edge's outward normal) from the
    CGI edge to the nearest inside->outside transition of the frame-body mask; for every point key point,
    the distance between the CGI feature and the node origin (manifest, app mm -> px through the axle
    similarity).  px -> mm at the image scale.
 4. Images: CGI + model outline (red) + key points (green = CGI, magenta = model edge), full view and crops.
Writes <out_dir>/frame_overlay.json (+ PNGs).  Reference images are read as data only (PIL decode).
"""
import argparse
import json
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
BLENDER = os.environ.get("BLENDER", os.path.expanduser("~/.local/opt/blender/blender"))


def similarity(ra_app, fa_app, ra_px, fa_px):
    """app (x, y) mm <-> image px: the similarity that maps the axle pixels onto the axle hard points."""
    w = lambda p: complex(p[0], -p[1])                                      # noqa: E731
    A = (complex(fa_app[0], fa_app[1]) - complex(ra_app[0], ra_app[1])) / (w(fa_px) - w(ra_px))
    B = complex(ra_app[0], ra_app[1]) - A * w(ra_px)

    def to_app(u, v):
        z = A * w((u, v)) + B
        return z.real, z.imag

    def to_px(x, y):
        z = (complex(x, y) - B) / A
        return z.real, -z.imag
    return to_app, to_px, abs(A)


def load_mask(path):
    a = np.asarray(Image.open(path).convert("RGBA"))[..., 3]
    return a > 127


def edge_residual(mask, p, n, R=45.0, step=0.25):
    """Signed distance along n from p to the nearest inside->outside transition of mask (None if none)."""
    H, W = mask.shape
    best = None
    ts = np.arange(-R, R + step, step)

    def inside(t):
        u, v = p[0] + n[0] * t, p[1] + n[1] * t
        iu, iv = int(round(u)), int(round(v))
        return 0 <= iu < W and 0 <= iv < H and bool(mask[iv, iu])
    prev = inside(ts[0])
    for t in ts[1:]:
        cur = inside(t)
        if prev and not cur:
            tt = t - step / 2.0
            if best is None or abs(tt) < abs(best):
                best = tt
        prev = cur
    return best


def node_origin_mm(man, name):
    """App-mm origin of a manifest part or instance (parents are None = bike root in the frame package), or of
    a rig empty (name in man["rig"]).  Parts modelled in bike coordinates have identity matrices: use rig
    empties or instanced hardware for point features."""
    if name in man.get("rig", {}):
        return list(man["rig"][name]["app_mm"])
    for p in man["parts"]:
        if p["node"] == name:
            return [p["matrix"][i][3] for i in range(3)]
    for g in man["groups"]:
        for inst in g["instances"]:
            if inst["node"] == name:
                return [inst["matrix"][i][3] for i in range(3)]
    raise KeyError(name)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("bike")
    ap.add_argument("out", nargs="?")
    ap.add_argument("--manifest")
    ap.add_argument("--keypoints")
    ap.add_argument("--no-render", action="store_true", help="reuse the renders already in out_dir")
    a = ap.parse_args(argv)
    b = a.bike
    out = a.out or os.path.join(REPO, "build", "review", f"{b}_frame_overlay")
    os.makedirs(out, exist_ok=True)
    man_path = a.manifest or os.path.join(REPO, "build", "cad", b, "frame", "manifest.json")
    kp_path = a.keypoints or os.path.join(PIPE, "refs", f"{b}_frame_keypoints.json")
    man = json.load(open(man_path))
    kp = json.load(open(kp_path))
    refs = json.load(open(os.path.join(PIPE, "refs", f"{b}.json")))
    img = next(i for i in refs["images"] if i.get("primary"))
    scales = json.load(open(os.path.join(REPO, "research", "_3d-references", "ortho", "scales.json")))
    sc = next(s for s in scales["images"] if img["file"].endswith(s["file"]))
    ra_px, fa_px = sc["rear_axle_px"], sc["front_axle_px"]
    ref = Image.open(os.path.join(REPO, img["file"])).convert("RGBA")
    W, H = ref.size
    ra_app, fa_app = man["rig"]["rig_rear_wheel"]["app_mm"], man["rig"]["rig_front_wheel"]["app_mm"]
    to_app, to_px, mmpx = similarity(ra_app, fa_app, ra_px, fa_px)

    body_png, all_png = os.path.join(out, "mask_frame_body.png"), os.path.join(out, "render_frame_all.png")
    if not a.no_render:
        ovs = [{"axlesPx": [ra_px, fa_px], "size": [W, H], "out": body_png, "only": ["frame"], "flat": True},
               {"axlesPx": [ra_px, fa_px], "size": [W, H], "out": all_png}]
        ovj = os.path.join(out, "overlay_request.json")
        json.dump(ovs, open(ovj, "w"), indent=1)
        cmd = [BLENDER, "-b", "--factory-startup", "--python", os.path.join(HERE, f"{b}_frame.py"), "--",
               man_path, os.path.join(out, "frame_overlay.raw.glb"), "-", ovj]
        r = subprocess.run(cmd, capture_output=True, text=True)
        lines = [ln for ln in r.stdout.splitlines() if ln.startswith("[assemble]") or "Error" in ln]
        print("\n".join(lines))
        if r.returncode != 0 or not os.path.isfile(body_png):
            print(r.stdout[-3000:], r.stderr[-3000:])
            raise SystemExit("blender overlay render failed")
    mask = load_mask(body_png)

    # arc centre for the radial normals (CGI fit record of the cradle bend)
    arc_c = None
    gp = json.load(open(os.path.join(PIPE, "params", b, "_geom_frame.json")))["params"]
    if "geom.frame.cradle.outer_arc" in gp:
        c = gp["geom.frame.cradle.outer_arc"]["value"]["centre"]
        arc_c = to_px(c[0] * 1000.0, c[1] * 1000.0)

    res_edges = []
    for e in kp["edges"]:
        p = e["px"]
        n = e["n"]
        if n == "radial":
            d = (p[0] - arc_c[0], p[1] - arc_c[1])
            L = math.hypot(*d)
            n = (d[0] / L, d[1] / L)
        L = math.hypot(*n)
        n = (n[0] / L, n[1] / L)
        t = edge_residual(mask, p, n)
        rec = {"id": e["id"], "px": p, "n": [round(n[0], 3), round(n[1], 3)], "what": e.get("what"),
               "readTolPx": e.get("readTolPx", 2)}
        if t is None:
            rec.update(residualPx=None, status="no-edge")
        else:
            rec.update(residualPx=round(t, 2), residualMm=round(t * mmpx, 1),
                       modelPx=[round(p[0] + n[0] * t, 1), round(p[1] + n[1] * t, 1)])
        res_edges.append(rec)
    res_pts = []
    for q in kp.get("points", []):
        try:
            o = node_origin_mm(man, q["node"])
        except KeyError:
            res_pts.append({"id": q["id"], "status": f"node {q['node']} not in manifest"})
            continue
        mp = to_px(o[0], o[1])
        d = (mp[0] - q["px"][0], mp[1] - q["px"][1])
        res_pts.append({"id": q["id"], "node": q["node"], "px": q["px"], "modelPx": [round(mp[0], 1), round(mp[1], 1)],
                        "dPx": [round(d[0], 1), round(d[1], 1)], "distPx": round(math.hypot(*d), 1),
                        "distMm": round(math.hypot(*d) * mmpx, 1), "readTolPx": q.get("readTolPx", 2),
                        "what": q.get("what")})
    ok = [abs(r["residualPx"]) for r in res_edges if r.get("residualPx") is not None]
    summary = {"edges": len(res_edges), "matched": len(ok), "no_edge": len(res_edges) - len(ok),
               "meanAbsPx": round(float(np.mean(ok)), 2) if ok else None,
               "meanAbsMm": round(float(np.mean(ok)) * mmpx, 1) if ok else None,
               "maxAbsPx": round(float(np.max(ok)), 2) if ok else None,
               "rmsPx": round(float(np.sqrt(np.mean(np.square(ok)))), 2) if ok else None,
               "mmPerPx": round(mmpx, 4),
               "pointsMeanMm": round(float(np.mean([r["distMm"] for r in res_pts if "distMm" in r])), 1)
               if any("distMm" in r for r in res_pts) else None}

    # ---- images
    base = Image.new("RGBA", ref.size, (255, 255, 255, 255))
    base.alpha_composite(ref)
    allr = Image.open(all_png).convert("RGBA")
    ghost = allr.copy()
    ghost.putalpha(Image.fromarray((np.asarray(allr)[..., 3] * 0.55).astype(np.uint8)))
    comp = base.copy()
    comp.alpha_composite(ghost)
    # model body outline
    m = mask
    edge = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
    ov = np.zeros((H, W, 4), np.uint8)
    ov[edge] = (255, 0, 0, 255)
    outline = base.copy()
    outline.alpha_composite(Image.fromarray(ov))
    for im in (comp, outline):
        d = ImageDraw.Draw(im)
        for r in res_edges:
            u, v = r["px"]
            d.ellipse([u - 3, v - 3, u + 3, v + 3], outline=(0, 200, 0, 255), width=2)
            if r.get("modelPx"):
                mu, mv = r["modelPx"]
                d.line([(u, v), (mu, mv)], fill=(255, 0, 255, 255), width=2)
        for r in res_pts:
            if "modelPx" not in r:
                continue
            u, v = r["px"]
            mu, mv = r["modelPx"]
            d.rectangle([u - 4, v - 4, u + 4, v + 4], outline=(0, 200, 0, 255), width=2)
            d.line([(u, v), (mu, mv)], fill=(255, 0, 255, 255), width=2)
            d.ellipse([mu - 3, mv - 3, mu + 3, mv + 3], outline=(255, 0, 255, 255), width=2)
    comp.convert("RGB").save(os.path.join(out, "overlay_ghost.png"))
    outline.convert("RGB").save(os.path.join(out, "overlay_outline.png"))
    for nm, box in (("rear", (880, 600, 1140, 1160)), ("front", (1120, 560, 1560, 1160)), ("full", (150, 380, 1650, 1200))):
        k = 2 if nm != "full" else 1
        for src, tag in ((outline, "outline"), (comp, "ghost")):
            c = src.crop(box)
            c = c.resize((c.size[0] * k, c.size[1] * k), Image.LANCZOS) if k != 1 else c
            c.convert("RGB").save(os.path.join(out, f"overlay_{tag}_{nm}.png"))
    rep = {"bike": b, "image": img["file"], "manifest": os.path.relpath(man_path, REPO),
           "keypoints": os.path.relpath(kp_path, REPO), "summary": summary, "edges": res_edges, "points": res_pts}
    json.dump(rep, open(os.path.join(out, "frame_overlay.json"), "w"), indent=1)
    for r in res_edges:
        print(f"[overlay] edge {r['id']:18s} {r.get('residualPx')!s:>7} px  {r.get('residualMm')!s:>6} mm")
    for r in res_pts:
        print(f"[overlay] point {r['id']:24s} d {r.get('dPx')} px = {r.get('distMm')} mm")
    print("[overlay] summary", json.dumps(summary))
    return rep


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
