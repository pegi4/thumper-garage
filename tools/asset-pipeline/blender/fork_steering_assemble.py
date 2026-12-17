"""Blender step of the front fork / steering / handlebar package: CAD manifest -> tagged, instanced GLB.

    blender -b --factory-startup --python tools/asset-pipeline/blender/fork_steering_assemble.py -- \
        <manifest.json> <out.raw.glb> [render_dir]

Manifest: cad/lib/fork_steering_build.py.  Every part carries its parent node and a 4x4 matrix (app
frame, mm, relative to the parent's origin in the UN-TILTED design frame).  This script
  * builds the BikeModel rig chain rig_steer > rig_fork_slider > rig_front_wheel (all three tilted
    onto the steering axis: local +Y = steering axis, as in the front-wheel GLB, so the loader maps
    both files onto the same rig nodes); parts keep their design-frame WORLD matrices;
  * imports the part GLBs, assigns materials.js library materials, tags every node with catalogue
    refs / provenance / explode (DATA-MODEL section 6); instanced hardware -> EXT_mesh_gpu_instancing;
  * exports the raw GLB and renders orthographic review images: assembled (side / left / front / top),
    the CGI overlay plate (1.0954 mm/px, research/_3d-references/ortho/scales.json), close-ups of the
    clamps, the cockpit and the fork feet, and the exploded views.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import (REPO_DIR, app_to_bl, empty, export_glb, import_part_glb, mat, render_ortho,  # noqa: E402
                 reset_scene, rig_node, script_args, tag)
from lib.materials import plastic                                                           # noqa: E402

P = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))      # app -> Blender (x, -z, y)
P_INV = P.inverted()
RIG_KEYS = {"rig_steer": "steer", "rig_fork_slider": "forkSlider", "rig_front_wheel": "frontWheel"}
CHAIN = [("rig_steer", None), ("rig_fork_slider", "rig_steer"), ("rig_front_wheel", "rig_fork_slider")]
TAG_FIELDS = {"node", "parent", "matrix", "group", "side", "lod", "modelled", "explode", "explodeDelay", "prov",
              "item", "partNo", "fiche", "ref", "qty", "oemName", "glb", "material", "slot", "sizeMm",
              "linearDeflection", "template", "templateGlb", "instances", "importName"}
IDENT = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]


def app_mm_to_bl(m):
    M = Matrix([list(map(float, r)) for r in m])
    M.translation = M.translation / 1000.0
    return P @ M @ P_INV


def material(name):
    """materials.js library name, or 'plastic:<key>:<hex>' (moulded plastic in a colour the library
    lacks; the colour is an estimate read off the CGI reference)."""
    if name.startswith("plastic:"):
        _, key, hx = name.split(":")
        return plastic(key, int(hx, 16), hex_source="estimated: colour read off the CGI reference (CGI-2027-GY8-R)")
    return mat(name)


def bake_own_transform(o):
    if o.type == "MESH" and o.parent is None and o.matrix_basis != Matrix.Identity(4):
        o.data.transform(o.matrix_basis)
        o.matrix_basis = Matrix.Identity(4)
    return o


def main():
    args = script_args()
    man_path, out_glb = args[0], args[1]
    render_dir = args[2] if len(args) > 2 else None
    man = json.load(open(man_path))
    reset_scene()
    objs, design_world, parents = {}, {}, {}

    # ---------------------------------------------------------------- rig (tilted onto the steering axis)
    rig = man["rig"]
    d = rig["rig_steer"]["axis_dir"]
    want = Vector(app_to_bl((float(d[0]), float(d[1]), 0.0)))
    tilt = None
    for name, par in CHAIN:
        r = rig[name]
        o = rig_node(r["rig"], None, (0, 0, 0), name=name)
        if par:
            o.parent = objs[par]
            o.matrix_parent_inverse.identity()
        Wd = Matrix.Translation(Vector(app_to_bl([v / 1000.0 for v in r["app_mm"]])))
        if tilt is None:
            for sg in (1, -1):
                t = sg * math.atan2(-float(d[0]), float(d[1]))
                if ((Matrix.Rotation(t, 4, "Y").to_3x3() @ Vector((0, 0, 1))) - want).length < 1e-6:
                    tilt = t
                    break
            assert tilt is not None, "steering axis"
        bpy.context.view_layer.update()
        o.matrix_world = Wd @ Matrix.Rotation(tilt, 4, "Y")
        bpy.context.view_layer.update()
        o["prov"] = json.dumps(r.get("prov", []))
        if r.get("note"):
            o["note"] = r["note"]
        objs[name], design_world[name], parents[name] = o, Wd, par
    ax = objs["rig_steer"].matrix_world.to_3x3() @ Vector((0, 0, 1))
    assert (ax - want).length < 1e-6, (ax, want)

    def rig_parent_of(name):
        while name and name not in RIG_KEYS:
            name = parents.get(name)
        return RIG_KEYS.get(name, "root")

    def place(obj, name, parent, matrix):
        Wd = design_world[parent] @ app_mm_to_bl(matrix)
        obj.parent = objs[parent]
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
        if rec.get("material"):
            ex["lib"] = rec["material"]
        tag(obj, group=rec.get("group") or "front", item=rec.get("item"), part_no=rec.get("partNo"),
            fiche=rec.get("fiche"), ref=rec.get("ref"), qty=rec.get("qty"), slot=rec.get("slot"),
            explode=[float(x) for x in rec.get("explode", (0, 0, 0))],
            explode_delay=float(rec.get("explodeDelay", 0.0)), rig_parent=rig_parent_of(rec["parent"]),
            side=rec.get("side"), lod=rec.get("lod"), modelled=rec.get("modelled"), prov=rec.get("prov") or None, **ex)

    # ---------------------------------------------------------------- parts (manifest order = parents first)
    for rec in man["parts"]:
        nm = rec["node"]
        if rec.get("glb"):
            ren = {rec["importName"]: nm} if rec.get("importName") else None
            o = bake_own_transform(import_part_glb(os.path.join(REPO_DIR, rec["glb"]), rename=ren,
                                                   material=material(rec["material"]))[nm])
        else:
            o = empty(nm, None, (0, 0, 0))
        place(o, nm, rec["parent"], rec["matrix"])
        tag_node(o, rec)
        objs[nm] = o

    # ---------------------------------------------------------------- instanced groups
    sources = {}
    for g in man["groups"]:
        key = (g["template"], g["material"])
        if key not in sources:
            sources[key] = bake_own_transform(import_part_glb(os.path.join(REPO_DIR, g["templateGlb"]),
                                                              material=material(g["material"]))[g["template"]])
        src = sources[key]
        ge = empty(g["node"], None, (0, 0, 0))
        place(ge, g["node"], g["parent"], IDENT)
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
    expect = [p["node"] for p in man["parts"]] + [g["node"] for g in man["groups"]] + list(RIG_KEYS)
    bpy.context.scene["assetInfo"] = json.dumps({"bike": man["bike"], "assembly": man["assembly"]})
    summ = export_glb(out_glb, gpu_instances=True, expect_nodes=expect,
                      copyright="Thumper Garage: OEM-dimension model, not an OEM file")
    tris = sum(sum(len(pg.vertices) - 2 for pg in o.data.polygons)
               for o in bpy.context.scene.objects if o.type == "MESH")
    print("[assemble] export", json.dumps({k: v for k, v in summ.items() if k != "instancedInto"}))
    print("[assemble] instanced", len(summ.get("instancedInto", {})), "children folded; scene tris", tris)

    if not render_dir:
        return
    # ---------------------------------------------------------------- review renders
    os.makedirs(render_dir, exist_ok=True)
    b = man["bike"]
    pre = f"{b}_fs"
    for view in ("side", "left", "front", "top"):
        render_ortho(os.path.join(render_dir, f"{pre}_{view}.png"), view=view, resolution=(1400, 1400))
    st = [v / 1000.0 for v in rig["rig_steer"]["app_mm"]]
    axle = [v / 1000.0 for v in rig["rig_front_wheel"]["app_mm"]]
    bar = [v / 1000.0 for v in man["layout"]["barCentreApp"]]
    render_ortho(os.path.join(render_dir, f"{pre}_clamps_side.png"), view="side", resolution=(1400, 1200),
                 mm_per_px=0.25, centre=[st[0], st[1] + 0.06, 0.0])
    render_ortho(os.path.join(render_dir, f"{pre}_clamps_top.png"), view="top", resolution=(1600, 1200),
                 mm_per_px=0.25, centre=[st[0] - 0.02, st[1], 0.0])
    render_ortho(os.path.join(render_dir, f"{pre}_cockpit_top.png"), view="top", resolution=(1800, 1000),
                 mm_per_px=0.55, centre=[bar[0] - 0.05, bar[1], 0.0])
    render_ortho(os.path.join(render_dir, f"{pre}_cockpit_front.png"), view="front", resolution=(1800, 900),
                 mm_per_px=0.55, centre=[bar[0], bar[1] - 0.05, 0.0])
    render_ortho(os.path.join(render_dir, f"{pre}_rh_controls_top.png"), view="top", resolution=(1400, 1000),
                 mm_per_px=0.22, centre=[bar[0] + 0.01, bar[1], 0.30])
    render_ortho(os.path.join(render_dir, f"{pre}_lh_controls_top.png"), view="top", resolution=(1400, 1000),
                 mm_per_px=0.22, centre=[bar[0] + 0.01, bar[1], -0.30])
    render_ortho(os.path.join(render_dir, f"{pre}_feet_front.png"), view="front", resolution=(1400, 900),
                 mm_per_px=0.3, centre=[axle[0], axle[1] + 0.02, 0.0])
    render_ortho(os.path.join(render_dir, f"{pre}_feet_side.png"), view="side", resolution=(1000, 1000),
                 mm_per_px=0.25, centre=[axle[0] - 0.03, axle[1] + 0.02, 0.0])
    # CGI overlay plate: research/_3d-references/ortho/scales.json, dr650se 2027 GY8 right CGI
    # 2400 x 1500 px, 1.0954 mm/px; front axle at px (1863, 1066.7) (see _geom_fork_steering.json cgiMeasure)
    s_mm = 1.0954
    render_ortho(os.path.join(render_dir, f"{pre}_cgi_plate.png"), view="side", resolution=(2400, 1500),
                 mm_per_px=s_mm, transparent=True,
                 centre=[axle[0] + (1200 - 1863.0) * s_mm / 1000.0, axle[1] + (1066.7 - 750) * s_mm / 1000.0, 0.0])
    # ---- x-ray of the legs: hide the outer tubes, boots and guides
    hide = [n for n in objs if n.startswith(("outer_tube", "fork_boot", "fork_cover", "headlamp_bracket"))]
    for n in hide:
        for c in [objs[n]] + list(objs[n].children_recursive):
            c.hide_render = True
    render_ortho(os.path.join(render_dir, f"{pre}_leg_xray_side.png"), view="side", resolution=(900, 1800),
                 mm_per_px=0.55, centre=[(axle[0] + st[0]) / 2.0, (axle[1] + st[1]) / 2.0 + 0.04, 0.0])
    for n in hide:
        for c in [objs[n]] + list(objs[n].children_recursive):
            c.hide_render = False
    # ---- exploded (children inherit, as in BikeModel)
    for n in objs:
        if n in RIG_KEYS:
            continue
        o = objs[n]
        e = o.get("explode")
        if e is None:
            continue
        off = Vector(app_to_bl([float(x) for x in e]))
        M = o.matrix_world.copy()
        M.translation = M.translation + off
        o.matrix_world = M
        bpy.context.view_layer.update()
    for view in ("side", "front", "top"):
        render_ortho(os.path.join(render_dir, f"{pre}_exploded_{view}.png"), view=view, resolution=(1800, 1400))


main()
