"""Blender step of the frame package: CAD manifest -> tagged, instanced GLB (+ review renders and the
CGI-scale overlay render).

    blender -b --factory-startup --python tools/asset-pipeline/blender/frame_assemble.py -- \
        <manifest.json> <out.raw.glb> [render_dir] [overlay_json]

Manifest: cad/dr650se/frame.py (cad/lib/front_wheel_build.Builder format): parts / instanced groups with
app-frame 4x4 matrices (mm) relative to their parent; parent None = bike root.  Rig (manifest["rig"]):
  rig_steer > rig_fork_slider > rig_front_wheel   on the steering axis / front axle, all three tilted by
                                                   the head angle (front-wheel package convention)
  rig_swingarm > rig_rear_wheel                    swingarm pivot / rear axle, untilted
  rig_shock, rig_linkage                           frame pivots of the shock (A) and cushion lever (D)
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
from lib import (REPO_DIR, app_to_bl, empty, export_glb, import_part_glb, mat, paint, render_ortho,  # noqa: E402
                 reset_scene, rig_node, script_args, tag)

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


def material(spec):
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
        tag(obj, group=rec.get("group") or "frame", item=rec.get("item"), part_no=rec.get("partNo"),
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
                                                   material=material(rec["material"]))[nm])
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
        overlay_render(ov, rig, objs)
    if render_dir:
        review_renders(render_dir, b, rig, objs)


def overlay_render(overlay, rig, objs):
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
    ra, fa = rig["rig_rear_wheel"]["app_mm"], rig["rig_front_wheel"]["app_mm"]
    (u0, v0), (u1, v1) = overlay["axlesPx"]
    mmpx = math.hypot(fa[0] - ra[0], fa[1] - ra[1]) / math.hypot(u1 - u0, v1 - v0)
    W, H = overlay["size"]
    # app point at the image centre: similarity through the two axles, anchored at their midpoint (the image
    # rotation, 0.06 deg for the DR650SE CGI, is ignored: <= 0.7 px over the frame)
    um, vm = (u0 + u1) / 2.0, (v0 + v1) / 2.0
    xm, ym = (ra[0] + fa[0]) / 2.0, (ra[1] + fa[1]) / 2.0
    cx = xm + (W / 2.0 - um) * mmpx
    cy = ym - (H / 2.0 - vm) * mmpx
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


def review_renders(render_dir, b, rig, objs):
    os.makedirs(render_dir, exist_ok=True)
    for view in ("side", "left", "front", "top"):
        render_ortho(os.path.join(render_dir, f"{b}_frame_{view}.png"), view=view, resolution=(1600, 1100))
    piv = [v / 1000.0 for v in rig["rig_swingarm"]["app_mm"]]
    render_ortho(os.path.join(render_dir, f"{b}_frame_side_pivot.png"), view="side", resolution=(1400, 1000),
                 mm_per_px=0.35, centre=(piv[0] + 0.05, piv[1] - 0.04, 0.0))
    render_ortho(os.path.join(render_dir, f"{b}_frame_left_pivot.png"), view="left", resolution=(1400, 1000),
                 mm_per_px=0.35, centre=(piv[0] + 0.05, piv[1] - 0.04, 0.0))
    render_ortho(os.path.join(render_dir, f"{b}_frame_front_low.png"), view="front", resolution=(1400, 1000),
                 mm_per_px=0.35, centre=(0.6, 0.40, 0.0))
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
    render_ortho(os.path.join(render_dir, f"{b}_frame_exploded_side.png"), view="side", resolution=(1600, 1100))
    render_ortho(os.path.join(render_dir, f"{b}_frame_exploded_front.png"), view="front", resolution=(1600, 1100))

main()
