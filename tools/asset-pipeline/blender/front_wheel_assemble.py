"""Blender step of the front-wheel pilot: CAD manifest -> tagged, instanced GLB (+ review renders).

    blender -b --factory-startup --python tools/asset-pipeline/blender/front_wheel_assemble.py -- \
        <manifest.json> <out.raw.glb> [render_dir]

The manifest (cad/lib/front_wheel_build.py) lists every part GLB with its parent node and a 4x4
matrix (app frame, mm, relative to the parent's origin in the un-tilted design frame).  This script
  * builds the rig: rig_steer (on the steering axis, local +Y = steering axis, BikeModel contract)
    > rig_fork_slider (axle) > rig_front_wheel (axle); each part is placed by its design-frame
    WORLD matrix, so the tilted rig does not move geometry;
  * imports the part GLBs, assigns the materials.js library materials, tags each node with its
    catalogue refs / provenance / explode vector (DATA-MODEL section 6);
  * builds instanced groups (spokes, bolts, washers) as linked duplicates under one empty ->
    EXT_mesh_gpu_instancing, with extras.instances on the empty;
  * generates the tyre (lib/tyre.py);
  * exports the raw GLB and renders orthographic review images (assembled + exploded).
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
from lib.tyre import build_tyre                                                         # noqa: E402

P = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))      # app -> Blender (x, -z, y)
P_INV = P.inverted()
RIG_KEYS = {"rig_steer": "steer", "rig_fork_slider": "forkSlider", "rig_front_wheel": "frontWheel"}
TAG_FIELDS = {"node", "parent", "matrix", "group", "side", "lod", "modelled", "explode", "explodeDelay", "prov",
              "item", "partNo", "fiche", "ref", "qty", "oemName", "glb", "material", "slot", "sizeMm",
              "linearDeflection", "template", "templateGlb", "instances", "importName"}


def app_mm_to_bl(m):
    """4x4 app-frame matrix (mm) -> Blender-frame matrix (m)."""
    M = Matrix([list(map(float, r)) for r in m])
    M.translation = M.translation / 1000.0
    return P @ M @ P_INV


def bake_own_transform(o):
    """build123d writes a shape's top-level Location as the glTF node transform (e.g. a part built
    as Pos(...) * solid): bake it into the mesh so the manifest matrix alone places the part."""
    if o.type == "MESH" and o.parent is None and o.matrix_basis != Matrix.Identity(4):
        o.data.transform(o.matrix_basis)
        o.matrix_basis = Matrix.Identity(4)
    return o


def rig_parent_of(name, parents):
    while name and name not in RIG_KEYS:
        name = parents.get(name)
    return RIG_KEYS.get(name)


def tag_node(obj, rec, rig_parent, extra=None):
    ex = {k: v for k, v in rec.items() if k not in TAG_FIELDS and v is not None}
    ex.update(extra or {})
    if rec.get("oemName"):
        ex["oemName"] = rec["oemName"]
    if rec.get("material"):
        ex["lib"] = rec["material"]
    tag(obj, group=rec.get("group") or "wheels", item=rec.get("item"), part_no=rec.get("partNo"),
        fiche=rec.get("fiche"), ref=rec.get("ref"), qty=rec.get("qty"), slot=rec.get("slot"),
        explode=[float(x) for x in rec.get("explode", (0, 0, 0))], explode_delay=float(rec.get("explodeDelay", 0.0)),
        rig_parent=rig_parent, side=rec.get("side"), lod=rec.get("lod"), modelled=rec.get("modelled"),
        prov=rec.get("prov") or None, **ex)


def main():
    args = script_args()
    man_path, out_glb = args[0], args[1]
    render_dir = args[2] if len(args) > 2 else None
    man = json.load(open(man_path))
    reset_scene()
    objs, design_world, parents = {}, {}, {}

    # ---------------------------------------------------------------- rig (design frame = untilted)
    rig = man["rig"]
    st = rig["rig_steer"]
    d = st["axis_dir"]
    tilt = math.atan2(-float(d[0]), float(d[1]))                # rotation about +Z taking +Y onto the axis
    chain = [("rig_steer", None), ("rig_fork_slider", "rig_steer"), ("rig_front_wheel", "rig_fork_slider")]
    for name, par in chain:
        r = rig[name]
        loc = [v / 1000.0 for v in r["app_mm"]]
        o = rig_node(r["rig"], None, (0, 0, 0), name=name)
        if par:
            o.parent = objs[par]
            o.matrix_parent_inverse.identity()
        Wd = Matrix.Translation(Vector(app_to_bl(loc)))
        # all three carry the head angle (steer local +Y = steering axis; slider and wheel share it, so
        # BikeModel.pose() can write frontWheel.rotation.z = angle without turning the wheel by the
        # rake). Parts keep their design-frame world matrices: their local matrices absorb the tilt.
        Wr = Wd @ Matrix.Rotation(tilt, 4, "Y")
        bpy.context.view_layer.update()
        o.matrix_world = Wr
        bpy.context.view_layer.update()
        o["prov"] = json.dumps(r.get("prov", []))
        if r.get("note"):
            o["note"] = r["note"]
        objs[name], design_world[name], parents[name] = o, Wd, par
    # Blender's +Y is app -Z: a rotation about app +Z by `tilt` is a rotation about Blender -Y...
    # verify the steer axis numerically instead of trusting the sign convention
    ax = objs["rig_steer"].matrix_world.to_3x3() @ Vector((0, 0, 1))          # local app +Y = Blender +Z
    want = Vector(app_to_bl((float(d[0]), float(d[1]), 0.0)))
    if (ax - want).length > 1e-6:
        for name, _ in chain:
            o = objs[name]
            o.matrix_world = design_world[name] @ Matrix.Rotation(-tilt, 4, "Y")
            bpy.context.view_layer.update()
        ax = objs["rig_steer"].matrix_world.to_3x3() @ Vector((0, 0, 1))
        assert (ax - want).length < 1e-6, (ax, want)

    def place(obj, name, parent, matrix):
        Wd = design_world[parent] @ app_mm_to_bl(matrix)
        obj.parent = objs[parent]
        obj.matrix_parent_inverse.identity()
        bpy.context.view_layer.update()
        obj.matrix_world = Wd
        bpy.context.view_layer.update()
        design_world[name] = Wd
        parents[name] = parent

    # ---------------------------------------------------------------- parts
    for rec in man["parts"]:
        nm = rec["node"]
        if rec.get("glb"):
            ren = {rec["importName"]: nm} if rec.get("importName") else None
            o = bake_own_transform(import_part_glb(os.path.join(REPO_DIR, rec["glb"]), rename=ren,
                                                   material=mat(rec["material"]))[nm])
        else:
            o = empty(nm, None, (0, 0, 0))
        place(o, nm, rec["parent"], rec["matrix"])
        extra = {}
        if rec.get("memberOf"):
            extra["partOf"] = rec["parent"]
        tag_node(o, rec, rig_parent_of(rec["parent"], parents), extra)
        objs[nm] = o

    # ---------------------------------------------------------------- instanced groups
    sources = {}
    for g in man["groups"]:
        tpl = g["template"]
        if tpl not in sources:
            sources[tpl] = bake_own_transform(import_part_glb(os.path.join(REPO_DIR, g["templateGlb"]),
                                                              material=mat(g["material"]))[tpl])
        src = sources[tpl]
        ge = empty(g["node"], None, (0, 0, 0))
        place(ge, g["node"], g["parent"], [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]])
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
        extra = {"instances": names, "mesh": src.data.name}
        if g.get("family"):
            extra["partOf"] = g["parent"]
        tag_node(ge, g, rig_parent_of(g["parent"], parents), extra)
        if g.get("family"):
            ge["partOf"] = g["parent"]
        objs[g["node"]] = ge
    for src in sources.values():                       # template objects are not exported
        bpy.data.objects.remove(src)

    # ---------------------------------------------------------------- tyre
    ty = man["tyre"]
    tobj, tinfo = build_tyre(ty["node"], ty["params"], material=mat(ty["material"]))
    place(tobj, ty["node"], ty["parent"], [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]])
    tag_node(tobj, {**ty, "lod": ty.get("lod"), "modelled": ty.get("modelled")}, "frontWheel",
             {"tyrePattern": ty["params"]["pattern"]["name"], "tris": tinfo["tris"]})
    objs[ty["node"]] = tobj
    bpy.context.view_layer.update()

    # ---------------------------------------------------------------- export
    expect = [p["node"] for p in man["parts"]] + [g["node"] for g in man["groups"]] + [ty["node"]] + list(RIG_KEYS)
    bpy.context.scene["assetInfo"] = json.dumps({"bike": man["bike"], "assembly": man["assembly"]})
    summ = export_glb(out_glb, gpu_instances=True, expect_nodes=expect,
                      copyright="Thumper Garage pilot: OEM-dimension model, not an OEM file")
    tris = sum(sum(len(pg.vertices) - 2 for pg in o.data.polygons)
               for o in bpy.context.scene.objects if o.type == "MESH")
    print("[assemble] export", json.dumps({k: v for k, v in summ.items() if k != "instancedInto"}))
    print("[assemble] instanced", len(summ.get("instancedInto", {})), "children folded; scene tris", tris,
          "tyre tris", tinfo["tris"])

    # ---------------------------------------------------------------- review renders
    if render_dir:
        os.makedirs(render_dir, exist_ok=True)
        axle = [v / 1000.0 for v in rig["rig_front_wheel"]["app_mm"]]
        b = man["bike"]
        for view in ("side", "left", "front", "top"):
            render_ortho(os.path.join(render_dir, f"{b}_fw_{view}.png"), view=view, resolution=(1400, 1400))
        render_ortho(os.path.join(render_dir, f"{b}_fw_side_ref_scale.png"), view="side",
                     resolution=(820, 820), mm_per_px=1.0954, centre=axle)
        # hub close-ups
        render_ortho(os.path.join(render_dir, f"{b}_fw_front_hub.png"), view="front", resolution=(1200, 900),
                     mm_per_px=0.25, centre=axle)
        render_ortho(os.path.join(render_dir, f"{b}_fw_top_hub.png"), view="top", resolution=(1400, 900),
                     mm_per_px=0.3, centre=axle)
        # exploded: move every tagged part by its explode vector (children inherit, as in BikeModel)
        order = [n for n in objs if n not in RIG_KEYS]
        for n in order:
            o = objs[n]
            e = o.get("explode")
            if e is None:
                continue
            off = Vector(app_to_bl([float(x) for x in e]))
            M = o.matrix_world.copy()
            M.translation = M.translation + off
            o.matrix_world = M
            bpy.context.view_layer.update()
        render_ortho(os.path.join(render_dir, f"{b}_fw_exploded_front.png"), view="front", resolution=(1600, 1200))
        render_ortho(os.path.join(render_dir, f"{b}_fw_exploded_top.png"), view="top", resolution=(1600, 1200))


main()
