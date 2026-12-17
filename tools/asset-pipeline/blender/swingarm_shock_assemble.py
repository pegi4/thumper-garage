"""Blender step of the swingarm / linkage / rear-shock package: CAD manifest -> tagged, instanced GLB.

    blender -b --factory-startup --python tools/asset-pipeline/blender/swingarm_shock_assemble.py -- \
        <manifest.json> <out.raw.glb> [render_dir]

Manifest: cad/lib/swingarm_shock_build.py.  Each part carries its parent node and a 4x4 matrix (app
frame, mm, relative to the parent's origin in the design frame).  This script
  * builds the rig empties: rig_swingarm > rig_rear_wheel (BikeModel swingarm / rearWheel),
    rig_linkage (extras.rig "linkage", extras.kinematics = the pose() table) and rig_shock
    (extras.rig "shock"), all un-rotated at the design (rest) pose; plus rig_steer > rig_fork_slider >
    rig_front_wheel tilted onto the steering axis (BikeModel contract, no parts here);
  * imports the part GLBs, assigns materials.js library materials, tags every node with catalogue
    refs / provenance / explode (DATA-MODEL section 6); instanced hardware -> EXT_mesh_gpu_instancing;
  * exports the raw GLB and renders orthographic review images: rest, exploded, topped-out and
    bottomed poses (the poses drive the nodes exactly as the runtime pose() table says).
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

P = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))      # app -> Blender (x, -z, y)
P_INV = P.inverted()
BIKE_RIGS = {"steer", "forkSlider", "frontWheel", "swingarm", "rearWheel"}
TAG_FIELDS = {"node", "parent", "matrix", "group", "side", "lod", "modelled", "explode", "explodeDelay", "prov",
              "item", "partNo", "fiche", "ref", "qty", "oemName", "glb", "material", "slot", "sizeMm",
              "linearDeflection", "template", "templateGlb", "instances", "importName"}
IDENT = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]


def app_mm_to_bl(m):
    M = Matrix([list(map(float, r)) for r in m])
    M.translation = M.translation / 1000.0
    return P @ M @ P_INV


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
    objs, design_world, parents, rig_of = {}, {}, {}, {}

    # ---------------------------------------------------------------- rig
    rig = man["rig"]
    order, seen = [], set()

    def visit(n):
        if n in seen:
            return
        p = rig[n].get("parent")
        if p:
            visit(p)
        seen.add(n)
        order.append(n)
    for n in rig:
        visit(n)
    for name in order:
        r = rig[name]
        par = r.get("parent")
        loc = [v / 1000.0 for v in r["app_mm"]]
        if r["rig"] in BIKE_RIGS:
            o = rig_node(r["rig"], None, (0, 0, 0), name=name)
        else:                                        # bike-specific pivots (allowlisted, not adopted by the loader)
            o = empty(name, None, (0, 0, 0), display="ARROWS", size=0.06)
            o["rig"] = r["rig"]
        if par:
            o.parent = objs[par]
            o.matrix_parent_inverse.identity()
        Wd = Matrix.Translation(Vector(app_to_bl(loc)))
        Wr = Wd
        if r.get("axis_dir"):                        # steering chain: local +Y on the steering axis
            d = r["axis_dir"]
            want = Vector(app_to_bl((float(d[0]), float(d[1]), 0.0)))
            for sgn in (1, -1):
                Wr = Wd @ Matrix.Rotation(sgn * math.atan2(-float(d[0]), float(d[1])), 4, "Y")
                if ((Wr.to_3x3() @ Vector((0, 0, 1))) - want).length < 1e-6:
                    break
            else:
                raise AssertionError("steer axis")
        bpy.context.view_layer.update()
        o.matrix_world = Wr
        bpy.context.view_layer.update()
        o["prov"] = json.dumps(r.get("prov", []))
        if r.get("note"):
            o["note"] = r["note"]
        objs[name], design_world[name], parents[name] = o, Wd, par
        rig_of[name] = r["rig"] if r["rig"] in BIKE_RIGS else "root"
    lk = objs["rig_linkage"]
    lk["kinematics"] = json.dumps(man["kinematics"])
    lk["kinematicsRef"] = "public/models/" + os.path.basename(man.get("glb") or "").replace(".glb", ".kinematics.json")

    def place(obj, name, parent, matrix):
        Wd = design_world[parent] @ app_mm_to_bl(matrix)
        obj.parent = objs[parent]
        obj.matrix_parent_inverse.identity()
        bpy.context.view_layer.update()
        obj.matrix_world = Wd
        bpy.context.view_layer.update()
        design_world[name] = Wd
        parents[name] = parent
        rig_of[name] = rig_of[parent]

    def tag_node(obj, rec, extra=None):
        ex = {k: v for k, v in rec.items() if k not in TAG_FIELDS and v is not None}
        ex.update(extra or {})
        if rec.get("oemName"):
            ex["oemName"] = rec["oemName"]
        if rec.get("material"):
            ex["lib"] = rec["material"]
        tag(obj, group=rec.get("group") or "rear", item=rec.get("item"), part_no=rec.get("partNo"),
            fiche=rec.get("fiche"), ref=rec.get("ref"), qty=rec.get("qty"), slot=rec.get("slot"),
            explode=[float(x) for x in rec.get("explode", (0, 0, 0))],
            explode_delay=float(rec.get("explodeDelay", 0.0)), rig_parent=rig_of[rec["node"]],
            side=rec.get("side"), lod=rec.get("lod"), modelled=rec.get("modelled"), prov=rec.get("prov") or None, **ex)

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
        tag_node(o, rec)
        objs[nm] = o

    # ---------------------------------------------------------------- instanced groups
    sources = {}
    for g in man["groups"]:
        tpl = g["template"]
        key = (tpl, g["material"])
        if key not in sources:
            sources[key] = bake_own_transform(import_part_glb(os.path.join(REPO_DIR, g["templateGlb"]),
                                                              material=mat(g["material"]))[tpl])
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
    expect = [p["node"] for p in man["parts"]] + [g["node"] for g in man["groups"]] + list(rig)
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
    pv = [v / 1000.0 for v in rig["rig_swingarm"]["app_mm"]]
    for view in ("side", "left", "top", "rear", "front"):
        render_ortho(os.path.join(render_dir, f"{b}_sa_{view}.png"), view=view, resolution=(1600, 1100))
    # linkage close-up (side, right)
    D = [v / 1000.0 for v in rig["rig_linkage"]["app_mm"]]
    render_ortho(os.path.join(render_dir, f"{b}_sa_linkage_side.png"), view="side", resolution=(1400, 1100),
                 mm_per_px=0.35, centre=[D[0] - 0.06, D[1] + 0.05, 0.0])
    render_ortho(os.path.join(render_dir, f"{b}_sa_pivot_top.png"), view="top", resolution=(1400, 1100),
                 mm_per_px=0.3, centre=[pv[0], pv[1], 0.0])
    # overlay plate for the calibrated manufacturer CGI (research/_3d-references/ortho/scales.json):
    # 2400x1500 px, 1.0954 mm/px, rear axle at px (503.0, 1088.4) -> camera centre in app metres
    ra = [v / 1000.0 for v in rig["rig_rear_wheel"]["app_mm"]]
    s_mm = 1.0954
    render_ortho(os.path.join(render_dir, f"{b}_sa_cgi_plate.png"), view="side", resolution=(2400, 1500),
                 mm_per_px=s_mm, transparent=True,
                 centre=[ra[0] + (1200 - 503.0) * s_mm / 1000.0, ra[1] + (1088.4 - 750) * s_mm / 1000.0, 0.0])

    # ---- poses from the kinematics table (same rules as the runtime pose())
    kin = man["kinematics"]
    tbl = kin["table"]
    nn = man["nodeNames"]
    base = {n: objs[n].matrix_basis.copy() for n in objs}

    def rz_app(deg_rad):                               # rotation about app +Z == Blender -Y
        return Matrix.Rotation(-deg_rad, 4, "Y")

    def pose(row):
        for n, o in objs.items():
            o.matrix_basis = base[n].copy()
        sa = objs["rig_swingarm"]
        sa.matrix_basis = base["rig_swingarm"] @ rz_app(row["swingarm"])
        lev = objs[nn["lever"]]
        lev.matrix_basis = base[nn["lever"]] @ rz_app(row["lever"])
        D_app = rig["rig_linkage"]["app_mm"]
        for sd in ("rod_l", "rod_r"):
            o = objs[nn[sd]]
            z = base[nn[sd]].translation.copy()
            loc_app = ((row["rodPos"][0] - D_app[0] / 1000.0), (row["rodPos"][1] - D_app[1] / 1000.0))
            M = rz_app(row["rodAngle"])
            M.translation = Vector((loc_app[0], z.y, loc_app[1]))   # Blender (x, -z, y): keep the lateral offset
            o.matrix_basis = M
        sh = objs[nn["shock"]]
        sh.matrix_basis = rz_app(row["shockAngle"])
        lo = objs[nn["shock_lower"]]
        rest_L = kin["restPose"]["shock"]
        M = base[nn["shock_lower"]].copy()
        M.translation = M.translation + Vector((0, 0, rest_L - row["shock"]))   # local app +y = Blender +z
        lo.matrix_basis = M
        sp = objs[nn["shock_spring"]]
        s_rest = sp.get("springRestMm") / 1000.0
        k = (s_rest + row["dShock"]) / s_rest
        sp.matrix_basis = base[nn["shock_spring"]] @ Matrix.Diagonal((1.0, 1.0, k, 1.0))
        bpy.context.view_layer.update()

    def near(t):
        return min(tbl, key=lambda r: abs(r["travel"] - t))
    for label, t in (("topout", kin["topOut"]["travel"]), ("bottom", kin["bottomOut"]["travel"])):
        pose(near(t))
        render_ortho(os.path.join(render_dir, f"{b}_sa_{label}_side.png"), view="side", resolution=(1600, 1100))
        render_ortho(os.path.join(render_dir, f"{b}_sa_{label}_linkage.png"), view="side", resolution=(1400, 1100),
                     mm_per_px=0.4, centre=[D[0] - 0.06, D[1] + 0.03, 0.0])
    pose(near(0.0))
    for n, o in objs.items():
        o.matrix_basis = base[n].copy()
    bpy.context.view_layer.update()

    # ---- exploded (children inherit, as in BikeModel)
    for n in objs:
        o = objs[n]
        e = o.get("explode")
        if e is None:
            continue
        off = Vector(app_to_bl([float(x) for x in e]))
        M = o.matrix_world.copy()
        M.translation = M.translation + off
        o.matrix_world = M
        bpy.context.view_layer.update()
    for view in ("side", "top", "rear"):
        render_ortho(os.path.join(render_dir, f"{b}_sa_exploded_{view}.png"), view=view, resolution=(1800, 1200))


main()
