"""Blender step of the rear-wheel assembly: CAD manifest -> tagged, instanced GLB (+ review renders).

    blender -b --factory-startup --python tools/asset-pipeline/blender/rear_wheel_assemble.py -- \
        <manifest.json> <out.raw.glb> [render_dir]

The manifest (cad/lib/rear_wheel_build.py) lists every part GLB with its parent node and a 4x4 matrix
(app frame, mm, relative to the parent's origin).  This script
  * builds the rig: rig_swingarm (origin at the swingarm pivot, BikeModel `swingarm`, rotates about its
    local Z) > rig_rear_wheel (origin at the rear axle, `rearWheel`, spins about local Z).  Neither is
    rotated in the design pose; parts whose parent is "root" (master cylinder, reservoir: frame-mounted)
    stay at the scene root (= bike root);
  * imports the part GLBs, assigns the materials.js library materials, tags each node with its
    catalogue refs / provenance / explode vector (DATA-MODEL section 6);
  * builds instanced groups (spokes, bolts, absorbers ...) as linked duplicates under one empty ->
    EXT_mesh_gpu_instancing, with extras.instances on the empty;
  * generates the tyre (lib/tyre.py);
  * exports the raw GLB and renders orthographic review images (assembled + exploded).
"""
import json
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
TAG_FIELDS = {"node", "parent", "matrix", "group", "side", "lod", "modelled", "explode", "explodeDelay", "prov",
              "item", "partNo", "fiche", "ref", "qty", "oemName", "glb", "material", "slot", "sizeMm",
              "linearDeflection", "template", "templateGlb", "instances", "importName"}
IDENT = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]


def app_mm_to_bl(m):
    """4x4 app-frame matrix (mm) -> Blender-frame matrix (m)."""
    M = Matrix([list(map(float, r)) for r in m])
    M.translation = M.translation / 1000.0
    return P @ M @ P_INV


def bake_own_transform(o):
    """build123d writes a shape's top-level Location as the glTF node transform: bake it into the mesh
    so the manifest matrix alone places the part."""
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
    objs, design_world, parents = {}, {"root": Matrix.Identity(4)}, {}
    rig = man["rig"]
    rig_keys = {name: r["rig"] for name, r in rig.items()}

    def rig_parent_of(name):
        while name and name not in rig_keys:
            name = parents.get(name)
        return rig_keys.get(name, "root")

    # ---------------------------------------------------------------- rig (parents first)
    pending = dict(rig)
    while pending:
        for name, r in list(pending.items()):
            par = r.get("parent")
            if par and par not in objs:
                continue
            o = rig_node(r["rig"], None, (0, 0, 0), name=name)
            if par:
                o.parent = objs[par]
                o.matrix_parent_inverse.identity()
            Wd = Matrix.Translation(Vector(app_to_bl([v / 1000.0 for v in r["app_mm"]])))
            bpy.context.view_layer.update()
            o.matrix_world = Wd
            bpy.context.view_layer.update()
            o["prov"] = json.dumps(r.get("prov", []))
            if r.get("note"):
                o["note"] = r["note"]
            objs[name], design_world[name], parents[name] = o, Wd, par
            del pending[name]

    def place(obj, name, parent, matrix):
        Wd = design_world[parent] @ app_mm_to_bl(matrix)
        obj.parent = objs.get(parent)              # None for "root"
        obj.matrix_parent_inverse.identity()
        bpy.context.view_layer.update()
        obj.matrix_world = Wd
        bpy.context.view_layer.update()
        design_world[name] = Wd
        parents[name] = parent if parent != "root" else None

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
        tag_node(o, rec, rig_parent_of(rec["parent"]), extra)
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
        extra = {"instances": names, "mesh": src.data.name}
        if g.get("family"):
            extra["partOf"] = g["parent"]
        tag_node(ge, g, rig_parent_of(g["parent"]), extra)
        objs[g["node"]] = ge
    for src in sources.values():                       # template objects are not exported
        bpy.data.objects.remove(src)

    # ---------------------------------------------------------------- tyre
    ty = man["tyre"]
    tobj, tinfo = build_tyre(ty["node"], ty["params"], material=mat(ty["material"]))
    place(tobj, ty["node"], ty["parent"], IDENT)
    tag_node(tobj, {**ty, "lod": ty.get("lod"), "modelled": ty.get("modelled")}, rig_parent_of(ty["parent"]),
             {"tyrePattern": ty["params"]["pattern"]["name"], "tris": tinfo["tris"]})
    objs[ty["node"]] = tobj
    bpy.context.view_layer.update()

    # ---------------------------------------------------------------- export
    expect = [p["node"] for p in man["parts"]] + [g["node"] for g in man["groups"]] + [ty["node"]] + list(rig_keys)
    bpy.context.scene["assetInfo"] = json.dumps({"bike": man["bike"], "assembly": man["assembly"]})
    summ = export_glb(out_glb, gpu_instances=True, expect_nodes=expect,
                      copyright="Thumper Garage: OEM-dimension model, not an OEM file")
    tris = sum(sum(len(pg.vertices) - 2 for pg in o.data.polygons)
               for o in bpy.context.scene.objects if o.type == "MESH")
    print("[assemble] export", json.dumps({k: v for k, v in summ.items() if k != "instancedInto"}))
    print("[assemble] instanced", len(summ.get("instancedInto", {})), "children folded; scene tris", tris,
          "tyre tris", tinfo["tris"])

    # ---------------------------------------------------------------- review renders
    if render_dir:
        os.makedirs(render_dir, exist_ok=True)
        wheel = next(n for n, k in rig_keys.items() if k == "rearWheel")
        axle = [v / 1000.0 for v in rig[wheel]["app_mm"]]
        b, tagp = man["bike"], "rw"
        for view in ("side", "left", "front", "top"):
            render_ortho(os.path.join(render_dir, f"{b}_{tagp}_{view}.png"), view=view, resolution=(1400, 1400))
        render_ortho(os.path.join(render_dir, f"{b}_{tagp}_side_ref_scale.png"), view="side",
                     resolution=(820, 820), mm_per_px=1.0954, centre=axle)
        render_ortho(os.path.join(render_dir, f"{b}_{tagp}_front_hub.png"), view="front", resolution=(1400, 900),
                     mm_per_px=0.3, centre=axle)
        render_ortho(os.path.join(render_dir, f"{b}_{tagp}_top_hub.png"), view="top", resolution=(1400, 1000),
                     mm_per_px=0.3, centre=axle)
        render_ortho(os.path.join(render_dir, f"{b}_{tagp}_side_caliper.png"), view="side", resolution=(1200, 1000),
                     mm_per_px=0.3, centre=[axle[0] + 0.07, axle[1] + 0.08, axle[2]])
        # exploded: move every tagged part by its explode vector (children inherit, as in BikeModel)
        for n in [n for n in objs if n not in rig_keys]:
            o = objs[n]
            e = o.get("explode")
            if e is None:
                continue
            off = Vector(app_to_bl([float(x) for x in e]))
            M = o.matrix_world.copy()
            M.translation = M.translation + off
            o.matrix_world = M
            bpy.context.view_layer.update()
        render_ortho(os.path.join(render_dir, f"{b}_{tagp}_exploded_front.png"), view="front", resolution=(1600, 1200))
        render_ortho(os.path.join(render_dir, f"{b}_{tagp}_exploded_top.png"), view="top", resolution=(1600, 1200))


main()
