"""Blender step of the engine-internals package: CAD manifest -> tagged, instanced GLB (+ review renders).
Copy of engine_exterior_assemble.py with rotated rig pivots (rig["rotz"], degrees about the app +Z axis) and the
kinematic extras of the BikeModel engine rig:
  rig_engine   extras.engineParams (JSON text): crankCenter, cylinderAxis, stroke, rodLength, lifts, timing, ...
  rig_cam / rig_intake_valve_* / rig_exhaust_valve_*: extras.rig = cam / intakeValve / exhaustValve (array rigs)
  spinners and rockers: extras.rig = their own id, extras.kin (JSON text) {type: spin|rocker, ...}

    blender -b --factory-startup --python tools/asset-pipeline/blender/engine_internals_assemble.py -- \
        <manifest.json> <out.raw.glb> [render_dir]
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
BIKE_RIG = ("steer", "forkSlider", "frontWheel", "swingarm", "rearWheel", "engine", "crank", "piston", "conrod",
            "cam", "intakeValve", "exhaustValve")
TAG_FIELDS = {"node", "parent", "matrix", "group", "side", "lod", "modelled", "explode", "explodeDelay", "prov",
              "item", "partNo", "fiche", "ref", "qty", "oemName", "glb", "material", "slot", "sizeMm",
              "linearDeflection", "template", "templateGlb", "instances", "importName", "fuse", "members"}
TILTED = ()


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
        if r["rig"] in BIKE_RIG[:9]:
            o = rig_node(r["rig"], None, (0, 0, 0), name=name)
        elif r["rig"] in BIKE_RIG:
            o = empty(name, None, (0, 0, 0), display="ARROWS", size=0.05)
            o["rig"] = r["rig"]
        else:
            o = empty(name, None, (0, 0, 0), display="ARROWS", size=0.06)
            o["rig"] = r["rig"]
        if par:
            o.parent = objs[par]
            o.matrix_parent_inverse.identity()
        Wd = Matrix.Translation(Vector(app_to_bl(loc)))
        if abs(float(r.get("rotz", 0.0))) > 1e-9:
            a = math.radians(float(r["rotz"]))
            Rz = Matrix(((math.cos(a), -math.sin(a), 0, 0), (math.sin(a), math.cos(a), 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
            Wd = Wd @ (P @ Rz @ P_INV)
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
        for k in ("kin", "engineParams"):
            if r.get(k) is not None:
                o[k] = json.dumps(r[k], separators=(",", ":"))
        for k, v in r.items():
            if k not in ("rig", "app_mm", "rotz", "parent", "prov", "note", "kin", "engineParams") and v is not None:
                o[k] = v if isinstance(v, (int, float, str)) else json.dumps(v, separators=(",", ":"))
        if abs(float(r.get("rotz", 0.0))) > 1e-9:
            o["rotzDeg"] = float(r["rotz"])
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
        tag(obj, group=rec.get("group") or "engine", item=rec.get("item"), part_no=rec.get("partNo"),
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
    if render_dir:
        review_renders(render_dir, b, rig, objs)


def review_renders(render_dir, b, rig, objs):
    os.makedirs(render_dir, exist_ok=True)
    c = [v / 1000.0 for v in rig["rig_engine"]["app_mm"]]
    ctr = (c[0] - 0.03, c[1] + 0.10, 0.0)
    for view in ("side", "left", "front", "top", "rear"):
        render_ortho(os.path.join(render_dir, f"{b}_internals_{view}.png"), view=view, resolution=(1400, 1400),
                     mm_per_px=0.42, centre=ctr)
    render_ortho(os.path.join(render_dir, f"{b}_internals_side_head.png"), view="side", resolution=(1400, 1000),
                 mm_per_px=0.16, centre=(c[0] + 0.07, c[1] + 0.24, 0.0))
    render_ortho(os.path.join(render_dir, f"{b}_internals_front_head.png"), view="front", resolution=(1400, 1000),
                 mm_per_px=0.16, centre=(c[0] + 0.07, c[1] + 0.24, 0.0))
    render_ortho(os.path.join(render_dir, f"{b}_internals_side_gearbox.png"), view="left", resolution=(1400, 1000),
                 mm_per_px=0.22, centre=(c[0] - 0.12, c[1] - 0.01, 0.0))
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
    render_ortho(os.path.join(render_dir, f"{b}_internals_exploded_side.png"), view="side", resolution=(1600, 1400),
                 mm_per_px=0.75, centre=(c[0], c[1] + 0.15, 0.0))
    render_ortho(os.path.join(render_dir, f"{b}_internals_exploded_front.png"), view="front", resolution=(1600, 1400),
                 mm_per_px=0.75, centre=(c[0], c[1] + 0.15, 0.0))


main()
