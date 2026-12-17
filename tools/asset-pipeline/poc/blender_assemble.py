"""Pipeline proof, step 2 (Blender 5.3 headless): import CAD GLBs, place on the rig, tag,
materials + KHR_materials_variants, instanced bolts, dimension checks, review renders, export.

Run:  ~/.local/opt/blender/blender -b --factory-startup --python tools/asset-pipeline/poc/blender_assemble.py -- \
          --cad build/cad/poc --params tools/asset-pipeline/poc/params/dr650se_disc_front.json \
          --out build/poc/poc_disc_front.raw.glb --renders <dir>
"""
import argparse
import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "blender"))
from lib import (reset_scene, rig_node, empty, import_part_glb, linked_copy, mat, tag,  # noqa: E402
                 assign_variant, check_dims, measure, render_ortho, export_glb, script_args,
                 REPO_DIR)

ap = argparse.ArgumentParser()
ap.add_argument("--cad", default=os.path.join(REPO_DIR, "build", "cad", "poc"))
ap.add_argument("--params", default=os.path.join(HERE, "params", "dr650se_disc_front.json"))
ap.add_argument("--out", default=os.path.join(REPO_DIR, "build", "poc", "poc_disc_front.raw.glb"))
ap.add_argument("--renders", default=os.path.join(REPO_DIR, "build", "poc", "renders"))
a = ap.parse_args(script_args())
P = json.load(open(a.params))
T = {}
t0 = time.time()


def prov(*keys):
    return [{"key": k, "tag": P[k]["tag"], "src": P[k]["src"].get("url") or P[k]["src"].get("doc") or P[k]["src"].get("note"),
             **({"tol": P[k]["tol"]} if "tol" in P[k] else {})} for k in keys]


reset_scene()
front_axle = P["chassis.axle.front"]["v"]                      # app frame, m
fw = rig_node("frontWheel", None, front_axle)                  # node 'front_wheel', extras.rig
z_disc = P["brake.front.disc.offset_z"]["v"]                   # estimated placeholder, see params
# a childless rig empty: proves that bake's prune keeps leaf nodes the adapter needs
st = rig_node("steer", None, P["chassis.steer_axis.ground"]["v"])
st["prov"] = [{"key": "chassis.steer_axis.ground", "tag": P["chassis.steer_axis.ground"]["tag"],
               "src": P["chassis.steer_axis.ground"]["src"]["doc"], "tol": P["chassis.steer_axis.ground"]["tol"]}]

# ---- disc
parts = import_part_glb(os.path.join(a.cad, "disc_front.glb"), parent=fw, loc=(0, 0, z_disc),
                        material=mat("discSteel"))
disc = parts["disc_front"]
tag(disc, group="brakes", item="a_530a_front_wheel__r08", part_no="59220-32E00", fiche="FIG.530A",
    ref="8", qty=1, side="L", rig_parent="frontWheel", explode=[0, 0, -0.12], explode_delay=0.6,
    modelled="full", params="a_530a_front_wheel",
    prov=prov("brake.front.disc.od", "brake.front.disc.id", "brake.front.disc.thk",
              "brake.front.disc.bolt_pcd", "brake.front.disc.bolt_hole", "brake.front.disc.offset_z"))

# ---- bolts: one mesh, 6 linked duplicates under one empty -> EXT_mesh_gpu_instancing
tmpl = import_part_glb(os.path.join(a.cad, "std_bolt_m8x20.glb"), material=mat("darkSteel"))["std_bolt_m8x20"]
thk_m = P["brake.front.disc.thk"]["v"] / 1000.0
grp = empty("disc_bolts_front", fw, (0, 0, z_disc - thk_m / 2))
n = int(P["brake.front.disc.bolts"]["v"])
r = P["brake.front.disc.bolt_pcd"]["v"] / 2000.0
bolt_ids = [f"disc_bolt_front_{i + 1}" for i in range(n)]
for i, nid in enumerate(bolt_ids):
    th = 2 * math.pi * i / n     # = build123d PolarLocations(start_angle=0): angle 0 = +X (forward), CCW toward +Y (up)
    b = linked_copy(tmpl, nid, grp, (r * math.cos(th), r * math.sin(th), 0))
    tag(b, group="hardware", item="a_530a_front_wheel__r09", part_no="09106-08155", fiche="FIG.530A",
        ref="9", qty=n, side="L", rig_parent="frontWheel", explode=[0, 0, -0.18], explode_delay=0.7,
        modelled="full", prov=prov("hardware.bolt_m8x20.d", "hardware.bolt_m8x20.L",
                                   "hardware.bolt_m8x20.head_af", "hardware.bolt_m8x20.head_h"))
import bpy  # noqa: E402
bpy.data.objects.remove(tmpl)                                   # template node not exported
tag(grp, group="hardware", item="a_530a_front_wheel__r09", qty=n, instances=bolt_ids,
    modelled="full", rig_parent="frontWheel")

# ---- colour variants (tooling test names, NOT OEM schemes)
assign_variant(disc, "poc_test_steel", mat("discSteel"))
assign_variant(disc, "poc_test_black", mat("anodizedBlack"))
T["assemble"] = round(time.time() - t0, 3)

# ---- dimension checks (MODELING-PLAN 6.1 tolerance classes)
t1 = time.time()
res = check_dims(disc, {"od": P["brake.front.disc.od"], "id": P["brake.front.disc.id"],
                        "size_z": P["brake.front.disc.thk"]})
ax = [x * 1000 for x in front_axle]
pcd_meas = []
for nid in bolt_ids:
    m = measure(bpy.data.objects[nid])
    pcd_meas.append(2 * math.hypot(m["origin_x"] - ax[0], m["origin_y"] - ax[1]))
from common import tolerance  # noqa: E402
pcd_p = P["brake.front.disc.bolt_pcd"]
r_pcd = tolerance.check(max(pcd_meas, key=lambda x: abs(x - pcd_p["v"])), pcd_p, part_size_mm=P["brake.front.disc.od"]["v"])  # worst bolt
r_pcd.update(node="disc_bolts_front", measure="bolt_pcd")
r_cnt = {"node": "disc_bolts_front", "measure": "count", "pass": len(bolt_ids) == P["brake.front.disc.bolts"]["v"],
         "measured": len(bolt_ids), "expected": P["brake.front.disc.bolts"]["v"], "tag": "oem-manual"}
# placement: disc origin = front axle (+ lateral offset), in the app frame
m_disc = measure(disc)
P_pos = {"v": [front_axle[0], front_axle[1], z_disc], "unit": "m", "tag": "derived", "tol": 0.0001,
         "src": {"note": "chassis.axle.front + brake.front.disc.offset_z"}}
r_pos = []
for i, ax_ in enumerate("xyz"):
    rr = tolerance.check(m_disc[f"origin_{ax_}"], dict(P_pos, v=P_pos["v"][i]), geom_tol_mm=0.0)
    rr.update(node="disc_front", measure=f"origin_{ax_}")
    r_pos.append(rr)
# clearance: each bolt shank must pass through a disc hole (ray along the app Z axis must miss the disc)
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
deps = bpy.context.evaluated_depsgraph_get()
disc_ev = disc.evaluated_get(deps)
bvh = BVHTree.FromObject(disc_ev, deps)                  # object-local space
inv = disc.matrix_world.inverted()
hits = []
for nid in bolt_ids:
    o = bpy.data.objects[nid].matrix_world.translation
    for dr in (0.0, 0.8 * P["hardware.bolt_m8x20.d"]["v"] / 2000):     # centre + a ring at 0.8 r
        for k in range(8 if dr else 1):
            pt = o + Vector((dr * math.cos(k * math.pi / 4), 0, dr * math.sin(k * math.pi / 4)))
            a_ = inv @ (pt + Vector((0, 0.05, 0)))
            b_ = inv @ (pt - Vector((0, 0.05, 0)))
            loc, *_ = bvh.ray_cast(a_, (b_ - a_).normalized(), (b_ - a_).length)
            if loc is not None:
                hits.append(nid)
res.append({"node": "disc_bolts_front", "measure": "shank_clears_disc_holes", "pass": not hits,
            "measured": sorted(set(hits)), "expected": [], "tag": "derived"})
print("[check_dims] bolts through holes:", "PASS" if not hits else f"FAIL {sorted(set(hits))}")
print("[check_dims] disc placement", [(r["measure"], r["measured"], r["pass"]) for r in r_pos])
res += [r_pcd, r_cnt, *r_pos]
print("[check_dims] bolt PCD", r_pcd, "\n[check_dims] bolt count", r_cnt)
assert all(r["pass"] for r in res), res
T["checks"] = round(time.time() - t1, 3)

# ---- review renders
os.makedirs(a.renders, exist_ok=True)
rend = []
for view in ("side", "front"):
    info = render_ortho(os.path.join(a.renders, f"poc_{view}.png"), view=view, resolution=(800, 800))
    rend.append({k: v for k, v in info.items() if k != "px_of"})
T["render"] = round(sum(r["seconds"] for r in rend), 3)

# ---- export
expect = ["steer", "front_wheel", "disc_front", "disc_bolts_front", *bolt_ids]
summary = export_glb(a.out, gpu_instances=True, expect_nodes=expect)
T["export"] = summary["seconds"]
report = {"export": summary, "checks": res, "renders": rend, "seconds": T}
json.dump(report, open(os.path.splitext(a.out)[0] + ".blender.json", "w"), indent=1, default=str)
print("BLENDER_POC", json.dumps({"seconds": T, "nodes": summary["nodes"], "variants": summary["variants"],
                                 "ext": summary["extensionsUsed"], "bytes": summary["bytes"]}))
