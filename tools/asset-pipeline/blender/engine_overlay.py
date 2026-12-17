"""Engine-exterior overlay against the calibrated CGI side view + pixel residuals at key points (MODELING-PLAN 5.2
step 7 "fit cylinder tilt and crank/countershaft position to the calibrated CGI side view"; G7 on the engine
silhouette).  Runs under the asset venv (it starts Blender itself):

    .asset-venv/bin/python -I tools/asset-pipeline/blender/engine_overlay.py dr650se [out_dir]
        [--manifest build/cad/dr650se/engine_exterior/manifest.json] [--keypoints refs/dr650se_engine_keypoints.json]

Same method as blender/frame_overlay.py (whose similarity / mask / residual helpers it imports): Blender renders
transparent side views of the engine package in the CGI's pixel frame (axle hard points from the manifest's
overlayAxles on the scales.json axle pixels, same mm/px), one silhouette mask per key-point group ("mask" in the
key-point file: node subsets, e.g. the fin stack = cylinder + head, the clutch cover alone), and the signed
distance along each edge's outward normal from the CGI edge to the mask edge is the residual.  The fin-stack mask
is closed along the bore axis over one fin pitch (the gaps between fins are not silhouette edges: the CGI tips
were read on single fins, the model fins can sit half a pitch away).  Point features compare node origins.
Writes <out_dir>/engine_overlay.json (+ PNGs).  Reference images are read as data only (PIL decode).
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
sys.path.insert(0, HERE)
from frame_overlay import BLENDER, edge_residual, load_mask, node_origin_mm, similarity  # noqa: E402


def close_along(mask, d, half):
    """Morphological closing of a boolean mask with a line segment of +-half px along unit direction d."""
    def shift(m, k):
        du, dv = int(round(d[0] * k)), int(round(d[1] * k))
        return np.roll(np.roll(m, dv, 0), du, 1)
    dil = np.zeros_like(mask)
    for k in range(-half, half + 1):
        dil |= shift(mask, k)
    ero = np.ones_like(mask)
    for k in range(-half, half + 1):
        ero &= shift(dil, k)
    return ero


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("bike")
    ap.add_argument("out", nargs="?")
    ap.add_argument("--manifest")
    ap.add_argument("--keypoints")
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--script", help="Blender assembler (default blender/<bike>_engine_exterior.py); the exhaust / "
                    "intake / drivetrain packages pass blender/<bike>_<pkg>.py")
    ap.add_argument("--name", default="engine", help="output tag: <out>/<name>_overlay.json, overlay_*_<name>.png")
    a = ap.parse_args(argv)
    b = a.bike
    out = a.out or os.path.join(REPO, "build", "review", f"{b}_engine_exterior", "overlay")
    os.makedirs(out, exist_ok=True)
    man_path = a.manifest or os.path.join(REPO, "build", "cad", b, "engine_exterior", "manifest.json")
    kp_path = a.keypoints or os.path.join(PIPE, "refs", f"{b}_engine_keypoints.json")
    man = json.load(open(man_path))
    kp = json.load(open(kp_path))
    refs = json.load(open(os.path.join(PIPE, "refs", f"{b}.json")))
    img = next(i for i in refs["images"] if i.get("primary"))
    scales = json.load(open(os.path.join(REPO, "research", "_3d-references", "ortho", "scales.json")))
    sc = next(s for s in scales["images"] if img["file"].endswith(s["file"]))
    ra_px, fa_px = sc["rear_axle_px"], sc["front_axle_px"]
    ref = Image.open(os.path.join(REPO, img["file"])).convert("RGBA")
    W, H = ref.size
    ra_app, fa_app = man["overlayAxles"]["rear"], man["overlayAxles"]["front"]
    to_app, to_px, mmpx = similarity(ra_app, fa_app, ra_px, fa_px)

    masks = kp["masks"]                                    # {name: [node, ...] | null (whole package)}
    pngs = {k: os.path.join(out, f"mask_{k}.png") for k in masks}
    nm = a.name
    all_png = os.path.join(out, f"render_{nm}_all.png")
    if not a.no_render:
        ovs = [{"axlesPx": [ra_px, fa_px], "size": [W, H], "out": pngs[k], "only": v, "flat": True}
               for k, v in masks.items()]
        ovs.append({"axlesPx": [ra_px, fa_px], "size": [W, H], "out": all_png})
        ovj = os.path.join(out, "overlay_request.json")
        json.dump(ovs, open(ovj, "w"), indent=1)
        cmd = [BLENDER, "-b", "--factory-startup", "--python", a.script or os.path.join(HERE, f"{b}_engine_exterior.py"), "--",
               man_path, os.path.join(out, f"{nm}_overlay.raw.glb"), "-", ovj]
        r = subprocess.run(cmd, capture_output=True, text=True)
        print("\n".join(ln for ln in r.stdout.splitlines() if ln.startswith("[assemble]") or "Error" in ln))
        if r.returncode != 0 or not all(os.path.isfile(p) for p in pngs.values()):
            print(r.stdout[-3000:], r.stderr[-3000:])
            raise SystemExit("blender overlay render failed")
    tilt = math.radians(float(man["layout"].get("tiltDeg", 0.0)))
    ax_px = (math.sin(tilt), -math.cos(tilt))              # bore axis (up the cylinder) in image pixels
    mk = {}
    for k in masks:
        m = load_mask(pngs[k])
        cl = kp.get("closeAlongAxisPx", {}).get(k)
        mk[k] = close_along(m, ax_px, int(cl)) if cl else m

    res_edges = []
    for e in kp["edges"]:
        p, n = e["px"], e["n"]
        L = math.hypot(*n)
        n = (n[0] / L, n[1] / L)
        t = edge_residual(mk[e["mask"]], p, n)
        rec = {"id": e["id"], "mask": e["mask"], "px": p, "n": [round(n[0], 3), round(n[1], 3)], "what": e.get("what"),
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
        par = next((p_.get("parent") for p_ in man["parts"] if p_["node"] == q["node"]), None)
        if par in man["rig"]:                                # engine parts hang under rig_engine (crank origin)
            c = man["rig"][par]["app_mm"]
            o = [o[i] + c[i] for i in range(3)]
        mp = to_px(o[0], o[1])
        d = (mp[0] - q["px"][0], mp[1] - q["px"][1])
        res_pts.append({"id": q["id"], "node": q["node"], "px": q["px"], "modelPx": [round(mp[0], 1), round(mp[1], 1)],
                        "dPx": [round(d[0], 1), round(d[1], 1)], "distPx": round(math.hypot(*d), 1),
                        "distMm": round(math.hypot(*d) * mmpx, 1), "readTolPx": q.get("readTolPx", 2),
                        "what": q.get("what")})
    ok = [abs(r["residualPx"]) for r in res_edges if r.get("residualPx") is not None]
    by = {}
    for r in res_edges:
        if r.get("residualMm") is not None:
            by.setdefault(r["mask"], []).append(abs(r["residualMm"]))
    summary = {"edges": len(res_edges), "matched": len(ok), "no_edge": len(res_edges) - len(ok),
               "meanAbsPx": round(float(np.mean(ok)), 2) if ok else None,
               "meanAbsMm": round(float(np.mean(ok)) * mmpx, 1) if ok else None,
               "maxAbsPx": round(float(np.max(ok)), 2) if ok else None,
               "maxAbsMm": round(float(np.max(ok)) * mmpx, 1) if ok else None,
               "rmsPx": round(float(np.sqrt(np.mean(np.square(ok)))), 2) if ok else None,
               "mmPerPx": round(mmpx, 4),
               "byMaskMeanMm": {k: round(float(np.mean(v)), 1) for k, v in by.items()},
               "pointsMeanMm": round(float(np.mean([r["distMm"] for r in res_pts if "distMm" in r])), 1)
               if any("distMm" in r for r in res_pts) else None,
               "pointsMaxMm": round(float(np.max([r["distMm"] for r in res_pts if "distMm" in r])), 1)
               if any("distMm" in r for r in res_pts) else None}

    # ---- images
    base = Image.new("RGBA", ref.size, (255, 255, 255, 255))
    base.alpha_composite(ref)
    allr = Image.open(all_png).convert("RGBA")
    ghost = allr.copy()
    ghost.putalpha(Image.fromarray((np.asarray(allr)[..., 3] * 0.55).astype(np.uint8)))
    comp = base.copy()
    comp.alpha_composite(ghost)
    ov = np.zeros((H, W, 4), np.uint8)
    for k, colr in zip(mk, ((255, 0, 0, 255), (0, 120, 255, 255), (255, 160, 0, 255), (0, 200, 200, 255))):
        m = mk[k]
        edge = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
        ov[edge] = colr
    outline = base.copy()
    outline.alpha_composite(Image.fromarray(ov))
    for im in (comp, outline):
        d = ImageDraw.Draw(im)
        for r in res_edges:
            u, v = r["px"]
            d.ellipse([u - 3, v - 3, u + 3, v + 3], outline=(0, 200, 0, 255), width=2)
            if r.get("modelPx"):
                d.line([(u, v), tuple(r["modelPx"])], fill=(255, 0, 255, 255), width=2)
        for r in res_pts:
            if "modelPx" not in r:
                continue
            u, v = r["px"]
            mu, mv = r["modelPx"]
            d.rectangle([u - 4, v - 4, u + 4, v + 4], outline=(0, 200, 0, 255), width=2)
            d.line([(u, v), (mu, mv)], fill=(255, 0, 255, 255), width=2)
            d.ellipse([mu - 3, mv - 3, mu + 3, mv + 3], outline=(255, 0, 255, 255), width=2)
    box = tuple(kp.get("cropPx", (950, 600, 1500, 1180)))
    for src, tag in ((outline, "outline"), (comp, "ghost")):
        c = src.crop(box)
        c = c.resize((c.size[0] * 2, c.size[1] * 2), Image.LANCZOS)
        c.convert("RGB").save(os.path.join(out, f"overlay_{tag}_{nm}.png"))
    rep = {"bike": b, "image": img["file"], "manifest": os.path.relpath(man_path, REPO),
           "keypoints": os.path.relpath(kp_path, REPO), "summary": summary, "edges": res_edges, "points": res_pts}
    json.dump(rep, open(os.path.join(out, f"{nm}_overlay.json"), "w"), indent=1)
    for r in res_edges:
        print(f"[overlay] edge {r['id']:20s} {r['mask']:7s} {r.get('residualPx')!s:>7} px  {r.get('residualMm')!s:>6} mm")
    for r in res_pts:
        print(f"[overlay] point {r['id']:24s} d {r.get('dPx')} px = {r.get('distMm')} mm")
    print("[overlay] summary", json.dumps(summary))
    return rep


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
