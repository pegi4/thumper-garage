"""Stage 0.6: reference set-up per bike -> build/refs/<bike>_refs.blend (+ _refs.json report).

    ~/.local/opt/blender/blender -b --factory-startup --python tools/asset-pipeline/blender/refs.py -- <bike> \
        [--out build/refs/<bike>_refs.blend] [--render <dir>] [--params <dir>]

For every image listed in tools/asset-pipeline/refs/<bike>.json it builds an image plane whose
pixel -> app-frame mapping is the similarity transform (scale + rotation + translation; mirrored
for left-side views) that puts the two axle pixels exactly on the axle hard points:
    rear axle  = params chassis.axle.rear  (aliases chassis.rear_axle, wheel.rear.axle)
    front axle = params chassis.axle.front (aliases chassis.front_axle, wheel.front.axle)
falling back to the config's `fallback` records (MODELING-SHEET values) when the params tables
are absent (the params task writes them concurrently).

Right-side views (front to the image right) are placed behind the bike as seen from +Z
(z = -0.6 .. ); left-side views behind it as seen from -Z (z = +0.6 ..). Every 3-vector parameter in
metres (hard points) becomes an empty plus a small marker sphere (radius = its tol, min 4 mm) in the
`hard_points` collection, carrying key/tag/src/tol as custom properties.

Gate (MODELING-PLAN 0.6): re-projecting the axle hard points through the BUILT plane geometry
must land within 2 px of the axle pixels. Reported per image, plus the implied mm/px vs scales.json.
"""
import argparse
import cmath
import json
import math
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import reset_scene, collection, script_args, app_to_bl, bl_to_app, render_ortho, REPO_DIR, PIPELINE_DIR  # noqa: E402
from common import params as PR  # noqa: E402

import bpy  # noqa: E402

BLENDER_IMG_EXT = (".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".exr", ".webp", ".tga")
SCALES = os.path.join(REPO_DIR, "research", "_3d-references", "ortho", "scales.json")
GATE_PX = 2.0


def load_scales():
    try:
        return {os.path.basename(i["file"]): i for i in json.load(open(SCALES))["images"]}
    except (OSError, KeyError, json.JSONDecodeError):
        return {}


def to_blender_image(path, cache_dir):
    """Blender cannot read GIF: convert with the asset venv's Pillow (pixels only, isolated)."""
    if path.lower().endswith(BLENDER_IMG_EXT):
        return path
    os.makedirs(cache_dir, exist_ok=True)
    dst = os.path.join(cache_dir, os.path.splitext(os.path.basename(path))[0] + ".png")
    if not os.path.isfile(dst) or os.path.getmtime(dst) < os.path.getmtime(path):
        py = os.path.join(REPO_DIR, ".asset-venv", "bin", "python")
        code = "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGBA').save(sys.argv[2])"
        subprocess.run([py, "-I", "-c", code, path, dst], check=True)
    return dst


def axle_points(bike, cfg, params_dir):
    params = PR.load(bike, params_dir)
    out = {}
    for which in ("rear", "front"):
        canon = f"chassis.axle.{which}"
        key, rec = PR.find_alias(params, canon)
        origin = "params"
        if rec is None:
            key, rec, origin = canon, cfg["fallback"][canon], "fallback (refs config, MODELING-SHEET)"
        k = {"m": 1.0, "mm": 0.001}[rec.get("unit", "m")]
        out[which] = {"xy": (rec["v"][0] * k, rec["v"][1] * k), "key": key, "origin": origin,
                      "tag": rec.get("tag"), "tol": rec.get("tol"), "src": rec.get("src")}
    return out, params


def similarity(px_r, px_f, P_r, P_f, view):
    """complex similarity w -> a*w + b with w = (+-u) - i*v (mirror u for left views)."""
    sgn = 1.0 if view == "right" else -1.0
    w = lambda p: complex(sgn * p[0], -p[1])          # noqa: E731
    a = (complex(*P_f) - complex(*P_r)) / (w(px_f) - w(px_r))
    b = complex(*P_r) - a * w(px_r)
    return (lambda u, v: a * w((u, v)) + b), a, w


def build_plane(name, img_path, size, crop, f, z, coll):
    W, H = size
    u0, v0, u1, v1 = crop or (0, 0, W, H)
    corners_px = [(u0, v1), (u1, v1), (u1, v0), (u0, v0)]           # BL, BR, TR, TL (image y down)
    verts = []
    for (u, v) in corners_px:
        p = f(u, v)
        verts.append(app_to_bl((p.real, p.imag, z)))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap")
    for li, (u, v) in zip(range(4), corners_px):
        uv.data[li].uv = (u / W, 1.0 - v / H)
    me.update()
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    img = bpy.data.images.load(img_path, check_existing=True)
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Closest"
    emi = nt.nodes.new("ShaderNodeEmission")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(tex.outputs["Color"], emi.inputs["Color"])
    nt.links.new(tex.outputs["Alpha"], mix.inputs["Fac"])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(emi.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    nt.nodes.active = tex                                       # Workbench TEXTURE colour uses it
    m.surface_render_method = "BLENDED"
    me.materials.append(m)
    ob.display_type = "TEXTURED"
    return ob, img


def reproject(ob, size, crop, app_pt):
    """App-frame point -> image px through the built plane's actual vertices (gate check)."""
    W, H = size
    u0, v0, u1, v1 = crop or (0, 0, W, H)
    V = [bl_to_app(ob.matrix_world @ v.co) for v in ob.data.vertices]
    e1 = (V[1][0] - V[0][0], V[1][1] - V[0][1])                 # along +u
    e2 = (V[3][0] - V[0][0], V[3][1] - V[0][1])                 # along -v (up)
    d = (app_pt[0] - V[0][0], app_pt[1] - V[0][1])
    det = e1[0] * e2[1] - e1[1] * e2[0]
    s = (d[0] * e2[1] - d[1] * e2[0]) / det
    t = (e1[0] * d[1] - e1[1] * d[0]) / det
    return (u0 + s * (u1 - u0), v1 + t * (v0 - v1))


def marker(name, loc_app, radius, coll, mat):
    me = bpy.data.meshes.new(name)
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=radius)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    ob.location = app_to_bl(loc_app)
    coll.objects.link(ob)
    return ob


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("bike")
    ap.add_argument("--out")
    ap.add_argument("--render", help="directory for review PNGs (one per image)")
    ap.add_argument("--params", help="params dir (default tools/asset-pipeline/params/<bike>)")
    a = ap.parse_args(script_args())
    t0 = time.time()
    cfg_path = os.path.join(PIPELINE_DIR, "refs", f"{a.bike}.json")
    cfg = json.load(open(cfg_path))
    out = a.out or os.path.join(REPO_DIR, "build", "refs", f"{a.bike}_refs.blend")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    scales = load_scales()
    axles, params = axle_points(a.bike, cfg, a.params)

    reset_scene()
    sc = bpy.context.scene
    c_img = collection("ref_images")
    c_hp = collection("hard_points")
    report = {"bike": a.bike, "config": os.path.relpath(cfg_path, REPO_DIR), "axles": axles, "images": [],
              "gate_px": GATE_PX}

    for k, im in enumerate(cfg["images"]):
        path = os.path.join(REPO_DIR, im["file"])
        if not os.path.isfile(path):
            report["images"].append({"id": im["id"], "status": "missing", "file": im["file"]})
            continue
        ax = im["axlesPx"]
        scale_ref = None
        if ax == "scales.json":
            s = scales.get(os.path.basename(im["file"]))
            if not s or not s.get("rear_axle_px") or not s.get("front_axle_px"):
                report["images"].append({"id": im["id"], "status": "no axle px in scales.json"})
                continue
            ax = {"rear": s["rear_axle_px"], "front": s["front_axle_px"],
                  "src": "research/_3d-references/ortho/scales.json (" + s.get("method", "")[:80] + ")"}
            scale_ref = s.get("mm_per_px")
        f, A, _ = similarity(ax["rear"], ax["front"], axles["rear"]["xy"], axles["front"]["xy"], im["view"])
        zoff = (-1 if im["view"] == "right" else 1) * (0.6 + 0.02 * k)
        bimg = to_blender_image(path, os.path.join(REPO_DIR, "build", "refs", "img"))
        img_size = bpy.data.images.load(bimg, check_existing=True).size[:]
        name = f"ref_{im['id']}"
        ob, img = build_plane(name, bimg, img_size, im.get("crop"), f, zoff, c_img)
        bpy.context.view_layer.update()
        errs = []
        for which in ("rear", "front"):
            u, v = reproject(ob, img_size, im.get("crop"), axles[which]["xy"])
            errs.append(math.hypot(u - ax[which][0], v - ax[which][1]))
        mmpx = abs(A) * 1000.0
        rot = math.degrees(cmath.phase(A)) * (1 if im["view"] == "right" else -1)
        ob["ref"] = json.dumps({k2: im.get(k2) for k2 in ("id", "file", "view", "kind", "note")})
        ob["axles_px_src"] = ax.get("src", "")
        ob["mm_per_px"] = mmpx
        if not im.get("primary"):
            ob.hide_set(True)
            ob.hide_render = True
        report["images"].append({
            "id": im["id"], "file": im["file"], "view": im["view"], "kind": im["kind"], "plane": name,
            "z": zoff, "crop": im.get("crop"), "axles_px": {"rear": ax["rear"], "front": ax["front"]},
            "axles_px_src": ax.get("src"), "mm_per_px": round(mmpx, 4),
            "scales_json_mm_per_px": scale_ref,
            "scale_vs_scales_json_pct": round((mmpx / scale_ref - 1) * 100, 3) if scale_ref else None,
            "rotation_deg": round(rot, 3), "reproj_err_px": [round(e, 4) for e in errs],
            "status": "pass" if max(errs) <= GATE_PX else "fail"})

    # hard points: every 3-vector parameter in metres (+ the axles actually used)
    mat_hp = bpy.data.materials.new("hard_point")
    mat_hp.diffuse_color = (1.0, 0.1, 0.05, 1.0)
    pts = {}
    for key, rec in params.items():
        v = rec.get("v") if isinstance(rec, dict) else None
        if rec.get("unit") == "m" and isinstance(v, list) and len(v) == 3 and all(isinstance(x, (int, float)) for x in v):
            pts[key] = rec
    for which in ("rear", "front"):
        if axles[which]["origin"] != "params":
            pts[axles[which]["key"]] = cfg["fallback"][axles[which]["key"]]
    for key, rec in sorted(pts.items()):
        nm = "hp_" + key.replace(".", "_")
        e = bpy.data.objects.new(nm, None)
        e.empty_display_type = "SPHERE"
        tol = rec.get("tol")
        tol_s = max(tol) if isinstance(tol, list) else (tol or 0.0)
        e.empty_display_size = max(0.004, float(tol_s))
        e.location = app_to_bl(rec["v"])
        c_hp.objects.link(e)
        e["key"], e["tag"] = key, str(rec.get("tag"))
        e["tol"] = json.dumps(tol)
        e["src"] = json.dumps(rec.get("src"))[:1000]
        e["verified"] = str(rec.get("verified"))
        mk = marker(nm + "_mk", rec["v"], max(0.004, min(float(tol_s), 0.03)), c_hp, mat_hp)
        mk.parent = None
    report["hard_points"] = sorted(pts)

    # relative image paths so the .blend survives a repo move; save
    for img in bpy.data.images:
        if img.filepath and not img.filepath.startswith("//"):
            img.filepath = bpy.path.relpath(bpy.path.abspath(img.filepath), start=os.path.dirname(out))
    sc["refs_report"] = json.dumps({k: v for k, v in report.items() if k != "hard_points"}, default=str)
    bpy.context.preferences.filepaths.save_version = 0          # no .blend1 backups
    bpy.ops.wm.save_as_mainfile(filepath=out)
    report["blend"] = os.path.relpath(out, REPO_DIR)

    if a.render:
        os.makedirs(a.render, exist_ok=True)
        planes = [o for o in c_img.objects]
        for r in report["images"]:
            if r.get("status") not in ("pass", "fail"):
                continue
            for o in planes:
                o.hide_render = o.name != r["plane"]
                o.hide_set(o.name != r["plane"])
            info = render_ortho(os.path.join(a.render, f"{a.bike}_{r['id']}.png"),
                                view="side" if r["view"] == "right" else "left",
                                resolution=(1400, 900), mm_per_px=2.0, centre=(0.72, 0.62, 0),
                                light="FLAT")
            r["review_png"] = info["path"]

    report["seconds"] = round(time.time() - t0, 2)
    rep_path = os.path.splitext(out)[0] + ".json"
    json.dump(report, open(rep_path, "w"), indent=1, default=str)
    ok = all(r.get("status") == "pass" for r in report["images"])
    for r in report["images"]:
        print(f"[refs] {a.bike} {r['id']:24s} {r.get('status')}: reproj err {r.get('reproj_err_px')} px, "
              f"{r.get('mm_per_px')} mm/px (scales.json {r.get('scales_json_mm_per_px')}), rot {r.get('rotation_deg')} deg")
    print(f"[refs] {a.bike}: axles from {axles['rear']['origin']} ({axles['rear']['key']}, {axles['front']['key']}); "
          f"{len(pts)} hard points; {'OK' if ok else 'FAIL'} -> {report['blend']} ({report['seconds']} s)")
    if not ok:
        sys.exit(1)


main()
