"""Blender step of the bodywork package (MODELING-PLAN 5.2 step 12): CAD manifest -> tagged, instanced GLB with
KHR_materials_variants per catalogue colour scheme (+ review renders and the CGI-scale overlay render).  Copy of
package_assemble.py with colour materials ({"colour": {"item", "kind"}} specs resolved from the catalogue colour
codes) and build_variants(); the review renders are framed by
manifest["review"] = {"centreMm": [x, y, z], "mmPerPx": s, "name": tag} (package-specific) and the overlay axles
come from manifest["overlayAxles"].

    blender -b --factory-startup --python tools/asset-pipeline/blender/package_assemble.py -- \
        <manifest.json> <out.raw.glb> [render_dir] [overlay_json]

Manifest: cad/dr650se/engine_exterior.py (cad/lib/front_wheel_build.Builder format): parts / instanced groups
with app-frame 4x4 matrices (mm) relative to their parent.  Rig (manifest["rig"]):
  rig_engine (origin = crank centre, BikeModel 'engine') > rig_crank, rig_countershaft
Parts keep their design-frame world matrices.  Materials: a materials.js library name, or
{"paint": {key, hex, metallic, colour_code, hex_source}} for painted parts (paint slot in extras.slot).

overlay_json (optional): {"image": png, "axlesPx": [[u, v] rear, [u, v] front], "size": [w, h]} -> a
transparent side render in the reference image's pixel frame (same mm/px, same axle pixels) for the
overlay / residual step (tools/asset-pipeline/blender/frame_overlay.py).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import (REPO_DIR, app_to_bl, assign_variant, empty, ensure_variant, export_glb,  # noqa: E402
                 import_part_glb, mat, paint, plastic, render_ortho, reset_scene, rig_node, script_args, tag)

CATALOG = json.load(open(os.path.join(REPO_DIR, "src", "data", "catalog", "dr650se.catalog.json")))
CAT_CODES = {c["code"]: c for c in CATALOG.get("colourCodes", [])}
CAT_ITEMS = {it["id"]: it for a in CATALOG["assemblies"] for it in a["items"]}
VARIANT_ROWS = []

P = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))      # app -> Blender (x, -z, y)
P_INV = P.inverted()
BIKE_RIG = ("steer", "forkSlider", "frontWheel", "swingarm", "rearWheel", "engine", "crank", "piston", "conrod")
TAG_FIELDS = {"node", "parent", "matrix", "group", "side", "lod", "modelled", "explode", "explodeDelay", "prov",
              "item", "partNo", "fiche", "ref", "qty", "oemName", "glb", "material", "slot", "sizeMm",
              "linearDeflection", "template", "templateGlb", "instances", "importName", "fuse", "members"}
TILTED = ("rig_steer", "rig_fork_slider", "rig_front_wheel")


def app_mm_to_bl(m):
    M = Matrix([list(map(float, r)) for r in m])
    M.translation = M.translation / 1000.0
    return P @ M @ P_INV


def bake_own_transform(o):
    if o.type == "MESH" and o.parent is None and o.matrix_basis != Matrix.Identity(4):
        o.data.transform(o.matrix_basis)
        o.matrix_basis = Matrix.Identity(4)
    return o


_MATS = {}


def colour_material(code, kind):
    rec = CAT_CODES[code]
    hx = rec["approxHex"]
    hs = f"estimated: catalogue colourCodes {code} approxHex ({rec.get('name', '')})"
    key = code.lower().replace("-", "_")
    if kind == "paint":
        return paint(key, hx, metallic=rec.get("finish") == "metallic", colour_code=code, hex_source=hs)
    if kind == "decal":
        return plastic(f"decal_{key}", hx, roughness=0.35, gloss=False, colour_code=code, hex_source=hs)
    return plastic(key, hx, gloss=True, colour_code=code, hex_source=hs)


def material(spec, node=None, man=None):
    if isinstance(spec, dict) and "colour" in spec:
        c = spec["colour"]
        item = c.get("item") or (man["variantNodes"][node] + "_1")
        if c["kind"] == "seat":
            return mat("seatVinyl")                 # SEAT ASSY -BYD (gray/black/silver cover): black vinyl body
        return colour_material(CAT_ITEMS[item]["colourCode"], c["kind"])
    key = json.dumps(spec, sort_keys=True)
    if key not in _MATS:
        if isinstance(spec, dict) and "paint" in spec:
            p = spec["paint"]
            _MATS[key] = paint(p["key"], p["hex"], metallic=p.get("metallic", False), colour_code=p.get("colour_code"),
                               hex_source=p.get("hex_source"))
        else:
            _MATS[key] = mat(spec)
    return _MATS[key]


def main():
    args = script_args()
    man_path, out_glb = args[0], args[1]
    render_dir = args[2] if len(args) > 2 and args[2] != "-" else None
    overlay = json.load(open(args[3])) if len(args) > 3 and args[3] != "-" else None
    man = json.load(open(man_path))
    reset_scene()
    objs, design_world, parents, rigkey = {}, {None: Matrix.Identity(4)}, {}, {}

    # ---------------------------------------------------------------- rig
    rig = man["rig"]
    order = [n for n in rig if rig[n].get("parent") is None] + [n for n in rig if rig[n].get("parent") is not None]
    while True:                                   # parents first
        moved = False
        for i, n in enumerate(order):
            par = rig[n].get("parent")
            if par and order.index(par) > i:
                order.remove(n)
                order.insert(order.index(par) + 1, n)
                moved = True
                break
        if not moved:
            break
    for name in order:
        r = rig[name]
        par = r.get("parent")
        loc = [v / 1000.0 for v in r["app_mm"]]
        if r["rig"] in BIKE_RIG:
            o = rig_node(r["rig"], None, (0, 0, 0), name=name)
        else:
            o = empty(name, None, (0, 0, 0), display="ARROWS", size=0.06)
            o["rig"] = r["rig"]
        if par:
            o.parent = objs[par]
            o.matrix_parent_inverse.identity()
        Wd = Matrix.Translation(Vector(app_to_bl(loc)))
        Wr = Wd
        if name in TILTED and r.get("axis_dir"):
            d = r["axis_dir"]
            want = Vector(app_to_bl((float(d[0]), float(d[1]), 0.0)))
            for sgn in (1, -1):
                tilt = sgn * math.atan2(-float(d[0]), float(d[1]))
                Wr = Wd @ Matrix.Rotation(tilt, 4, "Y")
                if ((Wr.to_3x3() @ Vector((0, 0, 1))) - want).length < 1e-6:
                    break
            else:
                raise AssertionError(f"{name}: could not align local +Y with the steering axis")
        bpy.context.view_layer.update()
        o.matrix_world = Wr
        bpy.context.view_layer.update()
        o["prov"] = json.dumps(r.get("prov", []))
        if r.get("note"):
            o["note"] = r["note"]
        objs[name], design_world[name], parents[name], rigkey[name] = o, Wd, par, r["rig"]

    def rig_parent_of(name):
        while name and rigkey.get(name) not in BIKE_RIG:
            name = parents.get(name)
        return rigkey.get(name) if name else "root"

    def place(obj, name, parent, matrix):
        Wd = design_world[parent] @ app_mm_to_bl(matrix)
        obj.parent = objs[parent] if parent else None
        obj.matrix_parent_inverse.identity()
        bpy.context.view_layer.update()
        obj.matrix_world = Wd
        bpy.context.view_layer.update()
        design_world[name] = Wd
        parents[name] = parent

    def tag_node(obj, rec, extra=None):
        ex = {k: v for k, v in rec.items() if k not in TAG_FIELDS and v is not None}
        ex.update(extra or {})
        if rec.get("oemName"):
            ex["oemName"] = rec["oemName"]
        m = rec.get("material")
        if m is not None:
            ex["lib"] = m if isinstance(m, str) else "paint"
        tag(obj, group=rec.get("group") or man.get("assembly", "engine"), item=rec.get("item"), part_no=rec.get("partNo"),
            fiche=rec.get("fiche"), ref=rec.get("ref"), qty=rec.get("qty"), slot=rec.get("slot"),
            explode=[float(x) for x in rec.get("explode", (0, 0, 0))], explode_delay=float(rec.get("explodeDelay", 0.0)),
            rig_parent=rig_parent_of(rec.get("parent")), side=rec.get("side"), lod=rec.get("lod"),
            modelled=rec.get("modelled"), prov=rec.get("prov") or None, **ex)

    # ---------------------------------------------------------------- parts
    for rec in man["parts"]:
        nm = rec["node"]
        if rec.get("glb"):
            ren = {rec["importName"]: nm} if rec.get("importName") else None
            o = bake_own_transform(import_part_glb(os.path.join(REPO_DIR, rec["glb"]), rename=ren,
                                                   material=material(rec["material"], nm, man))[nm])
        else:
            o = empty(nm, None, (0, 0, 0))
        place(o, nm, rec.get("parent"), rec["matrix"])
        tag_node(o, rec)
        objs[nm] = o

    # ---------------------------------------------------------------- instanced groups
    sources = {}
    for g in man["groups"]:
        tpl = g["template"]
        key = (tpl, json.dumps(g["material"], sort_keys=True))
        if key not in sources:
            o = bake_own_transform(import_part_glb(os.path.join(REPO_DIR, g["templateGlb"]),
                                                   material=material(g["material"]))[tpl])
            o.name = f"tpl_{len(sources)}"
            sources[key] = o
        src = sources[key]
        ge = empty(g["node"], None, (0, 0, 0))
        place(ge, g["node"], g.get("parent"), [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]])
        objs[g["node"]] = ge
        names = []
        for inst in g["instances"]:
            o = src.copy()
            o.name = inst["node"]
            for k in list(o.keys()):
                del o[k]
            bpy.context.scene.collection.objects.link(o)
            place(o, inst["node"], g["node"], inst["matrix"])
            names.append(inst["node"])
        tag_node(ge, g, {"instances": names, "mesh": src.data.name})
    for src in sources.values():
        bpy.data.objects.remove(src)
    bpy.context.view_layer.update()

    build_variants(man, objs)

    # ---------------------------------------------------------------- export
    expect = [p["node"] for p in man["parts"]] + [g["node"] for g in man["groups"]] + list(rig)
    bpy.context.scene["assetInfo"] = json.dumps({"bike": man["bike"], "assembly": man["assembly"]})
    summ = export_glb(out_glb, gpu_instances=True, expect_nodes=expect,
                      copyright="Thumper Garage: OEM-dimension model, not an OEM file")
    tris = sum(sum(len(pg.vertices) - 2 for pg in o.data.polygons)
               for o in bpy.context.scene.objects if o.type == "MESH")
    print("[assemble] export", json.dumps({k: v for k, v in summ.items() if k != "instancedInto"}))
    print("[assemble] scene tris", tris)

    # ---------------------------------------------------------------- renders
    b = man["bike"]
    for ov in (overlay if isinstance(overlay, list) else [overlay] if overlay else []):
        overlay_render(ov, man["overlayAxles"], objs)
    if os.environ.get("BODY_PERSP"):              # before review_renders (which leaves the parts exploded)
        persp_render(os.environ["BODY_PERSP"])
    if render_dir:
        review_renders(render_dir, b, rig, objs, man["review"])


def build_variants(man, objs):
    """One glTF material variant per catalogue scheme.  Node colour = the scheme's pick of the node's colour
    alternative group (2021 M1 schemes); slot-only schemes (paint_body code, no per-part allocation in the BOM) paint
    the body panels with that code (inferred: flagged); decals without a pick keep their default material.  Every
    scheme maps every variant node explicitly (the exporter drops variants that map nothing: V1)."""
    schemes = CATALOG.get("schemes", [])
    for s in schemes:
        ensure_variant(s["gltfVariant"])
    kinds = {}
    for rec in man["parts"]:
        m = rec.get("material")
        if isinstance(m, dict) and "colour" in m:
            kinds[rec["node"]] = m["colour"]["kind"]
    for node, group in man["variantNodes"].items():
        o = objs.get(node)
        if o is None or o.type != "MESH":
            continue
        kind = kinds.get(node, "plastic")
        for s in schemes:
            pick = (s.get("picks") or {}).get(group)
            code, how = None, None
            if pick:
                code, how = CAT_ITEMS[pick].get("colourCode"), f"pick {pick}"
            elif kind in ("paint", "plastic") and (s.get("slots") or {}).get("paint_body"):
                code, how = s["slots"]["paint_body"], "slot paint_body (inferred: no per-part allocation in the BOM)"
            m = colour_material(code, kind) if code else o.material_slots[0].material
            assign_variant(o, s["gltfVariant"], m, slot=0)
            VARIANT_ROWS.append({"node": node, "scheme": s["id"], "variant": s["gltfVariant"], "code": code,
                                 "how": how or "default material (no pick / slot)"})
    bpy.context.scene["bodyVariants"] = json.dumps(VARIANT_ROWS)
    out = os.environ.get("BODY_VARIANTS_JSON")
    if out:
        json.dump(VARIANT_ROWS, open(out, "w"), indent=1)
    print("[assemble] variants", len(schemes), "schemes,", len(VARIANT_ROWS), "node mappings")


def overlay_render(overlay, axles, objs):
    """Transparent side render in the reference image's pixel frame.  overlay["only"]: node names whose
    subtrees stay visible (e.g. ["frame"] for the G7 silhouette mask of the frame body)."""
    hidden = []
    if overlay.get("only"):
        keep = set(overlay["only"])
        for o in bpy.context.scene.objects:
            if o.type != "MESH":
                continue
            p, ok = o, False
            while p is not None:
                if p.name in keep:
                    ok = True
                    break
                p = p.parent
            if not ok:
                hidden.append(o)
                o.hide_render = True
                o.hide_viewport = True
        bpy.context.view_layer.update()
    ra, fa = axles["rear"], axles["front"]
    (u0, v0), (u1, v1) = overlay["axlesPx"]
    mmpx = math.hypot(fa[0] - ra[0], fa[1] - ra[1]) / math.hypot(u1 - u0, v1 - v0)
    W, H = overlay["size"]
    # app point at the image centre: similarity through the two axles, anchored at their midpoint (the image
    # rotation, 0.06 deg for the DR650SE CGI, is ignored: <= 0.7 px over the frame)
    um, vm = (u0 + u1) / 2.0, (v0 + v1) / 2.0
    xm, ym = (ra[0] + fa[0]) / 2.0, (ra[1] + fa[1]) / 2.0
    cx = xm + (W / 2.0 - um) * mmpx
    cy = ym - (H / 2.0 - vm) * mmpx
    if not os.path.isabs(overlay["out"]):            # repo-relative paths in the committed overlay json
        overlay = dict(overlay, out=os.path.join(REPO_DIR, overlay["out"]))
    info = render_ortho(overlay["out"], view="side", resolution=(W, H), mm_per_px=mmpx,
                        centre=(cx / 1000.0, cy / 1000.0, 0.0), transparent=True,
                        light="FLAT" if overlay.get("flat") else "STUDIO")
    meta = {k: v for k, v in info.items() if k != "px_of"}
    meta["check_px"] = {"rear_axle": info["px_of"]([ra[0] / 1000.0, ra[1] / 1000.0, 0.0]),
                        "front_axle": info["px_of"]([fa[0] / 1000.0, fa[1] / 1000.0, 0.0])}
    meta["only"] = overlay.get("only")
    json.dump(meta, open(overlay["out"] + ".json", "w"), indent=1)
    print("[assemble] overlay render", overlay["out"], json.dumps(meta["check_px"]))
    for o in hidden:
        o.hide_render = False
        o.hide_viewport = False
    bpy.context.view_layer.update()


def review_renders(render_dir, b, rig, objs, review):
    os.makedirs(render_dir, exist_ok=True)
    c = [v / 1000.0 for v in review["centreMm"]]
    s = float(review.get("mmPerPx", 0.45))
    tag = review.get("name", "pkg")
    for view in ("side", "left", "front", "top", "rear"):
        render_ortho(os.path.join(render_dir, f"{b}_{tag}_{view}.png"), view=view, resolution=(1600, 1200),
                     mm_per_px=s, centre=tuple(c))
    for n, o in objs.items():
        if n in rig:
            continue
        e = o.get("explode")
        if e is None:
            continue
        off = Vector(app_to_bl([float(x) for x in e]))
        M = o.matrix_world.copy()
        M.translation = M.translation + off
        o.matrix_world = M
        bpy.context.view_layer.update()
    for view in ("side", "front", "top"):
        render_ortho(os.path.join(render_dir, f"{b}_{tag}_exploded_{view}.png"), view=view, resolution=(1600, 1200),
                     mm_per_px=s * 1.6, centre=tuple(c))

def persp_render(path):
    """Front-right 3/4 perspective review (not pixel-calibrated) of the bodywork on the rolling chassis, engine,
    intake and exhaust raw exports (imported AFTER export_glb, context only), for a side-by-side look against the
    019 diagonal CGI (camera about 34 deg ahead of the right side, 12 deg above; estimated by eye)."""
    from lib.render import _set_engine
    sc = bpy.context.scene
    before = set(bpy.data.objects)
    for g in ("build/dr650se_chassis.raw.glb", "build/dr650se_engine_exterior.raw.glb",
              "build/dr650se_intake.raw.glb", "build/dr650se_exhaust.raw.glb"):
        fp = os.path.join(REPO_DIR, g)
        if os.path.exists(fp):
            bpy.ops.import_scene.gltf(filepath=fp)
    bpy.context.view_layer.update()
    az, el, D = math.radians(34.0), math.radians(12.0), 6800.0
    tgt = (680.0, 640.0, 0.0)
    eye = (tgt[0] + D * math.cos(el) * math.sin(az), tgt[1] + D * math.sin(el), tgt[2] + D * math.cos(el) * math.cos(az))
    cam_d = bpy.data.cameras.new("persp_cam")
    cam_d.lens = 85.0
    cam_d.clip_start, cam_d.clip_end = 0.05, 50.0
    cam = bpy.data.objects.new("persp_cam", cam_d)
    sc.collection.objects.link(cam)
    e, t = Vector(app_to_bl([v / 1000.0 for v in eye])), Vector(app_to_bl([v / 1000.0 for v in tgt]))
    cam.location = e
    cam.rotation_euler = (t - e).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 2400, 1600
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "Standard"
    sc.render.filepath = path
    _set_engine("WORKBENCH", 16, "STUDIO")
    sc.display.shading.color_type = "MATERIAL"
    bpy.ops.render.render(write_still=True)
    for o in set(bpy.data.objects) - before:      # context + camera out again (review renders frame the bodywork)
        bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    print("[assemble] persp render", path)


main()
