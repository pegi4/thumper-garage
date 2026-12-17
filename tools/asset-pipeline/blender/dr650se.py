"""DR650SE bike assembly (MODELING-PLAN 5.2 steps 1-11; Milestones M1 rolling chassis + M2 engine): hard-point
skeleton + package assembly.

    blender -b --factory-startup --python tools/asset-pipeline/blender/dr650se.py -- \
        [out.raw.glb] [render_dir|-] [--no-overlay] [--no-poses] [--chassis-only]
Defaults: build/dr650se.raw.glb, build/review/dr650se.  Writes build/dr650se.assembly.json (sidecar report).
--chassis-only: the M1 rolling chassis alone (front/rear wheel, fork, swingarm, frame) -> build/dr650se_chassis.raw.glb
(+ build/dr650se_chassis.assembly.json); the package clearance reports (clearance_report.py, package FR3 checks)
measure against that file, so they never see their own package inside the "chassis".

1. Skeleton (step 1).  Rig empties from params/dr650se/chassis.json (+ shock_linkage.json for the lever pivot),
   BikeModel hierarchy:
       rig_steer (chassis.head.bottom; local +Y = chassis.steering_axis.direction)
         > rig_fork_slider (chassis.front_axle) > rig_front_wheel (chassis.front_axle)
       rig_swingarm (chassis.swingarm.pivot) > rig_rear_wheel (chassis.rear_axle)
       rig_shock (chassis.shock.eye_upper), rig_linkage (linkage.lever_frame_pivot)        frame-mounted pivots
       rig_engine (engine.crank_centre) > rig_crank (engine.crank_centre), rig_countershaft (drive.countershaft)
   plus hard-point markers (no kinematics, extras.hardPoint = param key): hp_steer_top (chassis.head.top),
   hp_steer_ground (chassis.steering_axis.ground_point), hp_front_contact / hp_rear_contact, hp_shock_lower
   (chassis.shock.eye_lower, rest pose).  Every empty carries extras.prov with the param records.
2. Packages (steps 2-11): the raw Blender exports of front_wheel, rear_wheel, fork_steering, swingarm_shock, frame
   (M1) and engine_exterior, engine_internals, drivetrain, intake, exhaust (M2) are imported unchanged.  Their
   duplicate rig empties are merged onto the skeleton (the pose difference is measured and must be < 0.01 mm /
   0.001 deg, otherwise the build stops); package rig empties the skeleton does not have (engine internals: piston,
   conrod, cam, intake/exhaust valves, rockers, balancer, clutch, gears, pumps) are adopted under the skeleton
   counterpart of their package parent with their world pose and extras (kin, engineParams on rig_engine are copied
   onto the skeleton's rig_engine), so the BikeModel rig engine > crank / piston / conrod / cams[] / valves is
   complete in the bike GLB.  GPU-instanced groups get their
   instance node ids back (matched on the instance transforms of the source GLB), identical shared meshes and
   library materials are de-duplicated.
3. KHR_materials_variants: one variant per catalogue scheme (gltfVariant).  Frame (paint_frame slot): S-YPT
   where the scheme says so (2021) or the catalogue of that period does (2010 L0: 41100-32E20-YPT); S-YU8 Flint
   Gray Met. for 2004-2009 (K6 / K7-L0 / K9 catalogues, colours.json notes); 2011-2020 and 2022-2027 inferred
   YPT (same frame part family, M1 2021 catalogue); 1996 unknown -> default material.  Knuckle covers
   (paint_body slot, 468A-10 / 469A-12 colour alternatives) follow the scheme picks (2021).  Rims / hubs: no
   colour code in any catalogue (colours.json nonBodyFinishes) -> no variant mapping.
4. Export (lib.export_glb, GPU instancing on) + review renders (side / left / front / top / exploded), the CGI
   overlay renders in the calibrated image's pixel frame (blender/dr650se_overlay.py computes the residuals)
   and pose renders (steer +-35 / +-43 deg, fork and shock bottomed / topped) with common/chassis_pose.py.
"""
import json
import math
import os
import re
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import (REPO_DIR, PIPELINE_DIR, app_to_bl, bl_to_app, assign_variant, empty, ensure_variant,  # noqa: E402
                 export_glb, paint, plastic, render_ortho, reset_scene, rig_node, script_args)
from common import glb as G                       # noqa: E402
from common import params as PR                   # noqa: E402
from common import chassis_pose as CP             # noqa: E402

BIKE = "dr650se"
P = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))      # app -> Blender (x, -z, y)
P_INV = P.inverted()
PACKAGES_M1 = [   # (name, raw GLB (exact vertices), CAD manifest)
    ("front_wheel", "build/dr650se_front_wheel.raw.glb", "build/cad/dr650se/front_wheel/manifest.json"),
    ("rear_wheel", "build/cad/dr650se/rear_wheel.glb", "build/cad/dr650se/rear_wheel/manifest.json"),
    ("fork_steering", "build/dr650se_fork_steering.raw.glb", "build/cad/dr650se/fork_steering/manifest.json"),
    ("swingarm_shock", "build/dr650se_swingarm_shock.raw.glb", "build/cad/dr650se/swingarm_shock/manifest.json"),
    ("frame", "build/dr650se_frame.raw.glb", "build/cad/dr650se/frame/manifest.json"),
]
PACKAGES_M2 = [   # MODELING-PLAN 5.2 steps 7-11
    ("engine_exterior", "build/dr650se_engine_exterior.raw.glb", "build/cad/dr650se/engine_exterior/manifest.json"),
    ("engine_internals", "build/dr650se_engine_internals.raw.glb", "build/cad/dr650se/engine_internals/manifest.json"),
    ("drivetrain", "build/dr650se_drivetrain.raw.glb", "build/cad/dr650se/drivetrain/manifest.json"),
    ("intake", "build/dr650se_intake.raw.glb", "build/cad/dr650se/intake/manifest.json"),
    ("exhaust", "build/dr650se_exhaust.raw.glb", "build/cad/dr650se/exhaust/manifest.json"),
]
PACKAGES = PACKAGES_M1 + PACKAGES_M2
# skeleton: name -> (rig id or None for a hard point, param key, parent, tilted onto the steering axis)
SKELETON = [
    ("rig_steer", "steer", "chassis.head.bottom", None, True),
    ("rig_fork_slider", "forkSlider", "chassis.front_axle", "rig_steer", True),
    ("rig_front_wheel", "frontWheel", "chassis.front_axle", "rig_fork_slider", True),
    ("rig_swingarm", "swingarm", "chassis.swingarm.pivot", None, False),
    ("rig_rear_wheel", "rearWheel", "chassis.rear_axle", "rig_swingarm", False),
    ("rig_shock", "shock", "chassis.shock.eye_upper", None, False),
    ("rig_linkage", "linkage", "linkage.lever_frame_pivot", None, False),
    ("rig_engine", "engine", "engine.crank_centre", None, False),
    ("rig_crank", "crank", "engine.crank_centre", "rig_engine", False),
    ("rig_countershaft", "countershaft", "drive.countershaft", "rig_engine", False),
    ("hp_steer_top", None, "chassis.head.top", None, False),
    ("hp_steer_ground", None, "chassis.steering_axis.ground_point", None, False),
    ("hp_front_contact", None, "chassis.front_contact", None, False),
    ("hp_rear_contact", None, "chassis.rear_contact", None, False),
    ("hp_shock_lower", None, "chassis.shock.eye_lower", None, False),
]
RIG_TOL_M, RIG_TOL_DEG = 1e-5, 1e-3


def app_m_to_bl(M):
    return P @ Matrix(M) @ P_INV


def bl_to_app_m(M):
    return P_INV @ M @ P


def src_text(src):
    if isinstance(src, str):
        return src
    if not isinstance(src, dict):
        return json.dumps(src)[:300]
    parts = [str(src.get(k)) for k in ("doc", "page", "url", "file") if src.get(k)]
    if src.get("note"):
        parts.append(str(src["note"])[:240])
    return " | ".join(parts) or json.dumps(src)[:300]


def prov(params, key):
    r = params[key]
    out = {"key": key, "tag": r["tag"], "src": src_text(r.get("src")), "unit": r.get("unit"), "v": r["v"]}
    if r.get("tol") is not None:
        out["tol"] = r["tol"]
    if r.get("verified") is False:
        out["verified"] = False
    return out


def vec_m(params, key):
    v = params[key]["v"]
    assert params[key].get("unit") == "m" and isinstance(v, list) and len(v) == 3, key
    return [float(x) for x in v]


# ------------------------------------------------------------------ 1. skeleton
def build_skeleton(params, report):
    d = vec_m_dir = [float(x) for x in params["chassis.steering_axis.direction"]["v"]]
    want = Vector(app_to_bl((d[0], d[1], 0.0))).normalized()
    tilt_M = None
    for sgn in (1, -1):
        a = sgn * math.atan2(-d[0], d[1])
        R = Matrix.Rotation(a, 4, "Y")
        if ((R.to_3x3() @ Vector((0, 0, 1))) - want).length < 1e-6:
            tilt_M = R
            break
    assert tilt_M is not None, "steering axis: no tilt aligns local +Y"
    sk = {}
    rows = []
    for name, rig, key, parent, tilted in SKELETON:
        loc = vec_m(params, key)
        if rig in CP_BIKE_RIG:
            o = rig_node(rig, None, (0, 0, 0), name=name)
        elif rig:
            o = empty(name, None, (0, 0, 0), display="ARROWS", size=0.06)
            o["rig"] = rig
        else:
            o = empty(name, None, (0, 0, 0), display="SPHERE", size=0.01)
            o["hardPoint"] = key
        recs = [prov(params, key)]
        if tilted:
            recs.append(prov(params, "chassis.steering_axis.direction"))
        o["prov"] = json.dumps(recs)
        if parent:
            o.parent = sk[parent]
            o.matrix_parent_inverse.identity()
        W = Matrix.Translation(Vector(app_to_bl(loc)))
        if tilted:
            W = W @ tilt_M
        bpy.context.view_layer.update()
        o.matrix_world = W
        bpy.context.view_layer.update()
        sk[name] = o
        rows.append({"node": name, "rig": rig, "param": key, "app_mm": [round(x * 1000.0, 4) for x in loc],
                     "parent": parent, "tilted": tilted, "tag": params[key]["tag"], "tol": params[key].get("tol")})
    # the steering axis: head.bottom / head.top / ground point must be collinear with the direction
    top, bot, gnd = (vec_m(params, k) for k in ("chassis.head.top", "chassis.head.bottom",
                                                    "chassis.steering_axis.ground_point"))
    def off_axis(p):
        v = [p[i] - bot[i] for i in range(2)]
        return abs(v[0] * vec_m_dir[1] - v[1] * vec_m_dir[0]) * 1000.0
    report["skeleton"] = {"nodes": rows, "axisCollinearityMm": {"head.top": round(off_axis(top), 3),
                                                                "ground_point": round(off_axis(gnd), 3)}}
    return sk


CP_BIKE_RIG = ("steer", "forkSlider", "frontWheel", "swingarm", "rearWheel", "engine", "crank", "piston", "conrod")


# ------------------------------------------------------------------ 2. packages
def instance_table(glb_path):
    """{node name: (instances [ids], [3x4 app-frame local matrices of the instances])} from a GLB."""
    import numpy as np
    gl, binc = G.read(glb_path)
    out = {}
    for n in gl["nodes"]:
        ext = n.get("extensions", {}).get("EXT_mesh_gpu_instancing")
        if not ext:
            continue
        at = ext["attributes"]
        T = np.asarray(G.accessor_array(gl, binc, at["TRANSLATION"]), dtype=float)
        Q = np.asarray(G.accessor_array(gl, binc, at["ROTATION"]), dtype=float) if "ROTATION" in at \
            else np.tile([0.0, 0.0, 0.0, 1.0], (len(T), 1))
        S = np.asarray(G.accessor_array(gl, binc, at["SCALE"]), dtype=float) if "SCALE" in at else np.ones((len(T), 3))
        mats = []
        for t, q, sc in zip(T, Q, S):
            x, y, z, w = q
            R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * sc
            mats.append(np.hstack([R, t.reshape(3, 1)]))
        out[n["name"]] = (list(n.get("extras", {}).get("instances", [])), mats)
    return out


def _base(nm):
    m = re.match(r"^(.*)\.\d{3}$", nm)
    return m.group(1) if m else None


def _props(idb):
    return {k: (idb[k].to_dict() if hasattr(idb[k], "to_dict") else
                (list(idb[k]) if hasattr(idb[k], "__len__") and not isinstance(idb[k], str) else idb[k]))
            for k in idb.keys() if not k.startswith("_")}


def _same_mesh(a, b):
    if len(a.vertices) != len(b.vertices) or len(a.polygons) != len(b.polygons):
        return False
    if [m.name if m else None for m in a.materials] != [m.name if m else None for m in b.materials]:
        return False
    import numpy as np
    ca = np.empty(len(a.vertices) * 3)
    cb = np.empty(len(b.vertices) * 3)
    a.vertices.foreach_get("co", ca)
    b.vertices.foreach_get("co", cb)
    return bool(np.allclose(ca, cb, atol=1e-9))


def _props_val(v):
    return v.to_dict() if hasattr(v, "to_dict") else (list(v) if hasattr(v, "__len__") and not isinstance(v, str) else v)


def import_package(pkg, glb_rel, man_rel, sk, report):
    path = os.path.join(REPO_DIR, glb_rel)
    before = set(bpy.data.objects.keys())
    mats_before = set(bpy.data.materials.keys())
    bpy.ops.import_scene.gltf(filepath=path, merge_vertices=False, import_shading="NORMALS")
    new = [bpy.data.objects[n] for n in sorted(set(bpy.data.objects.keys()) - before)]
    rep = {"glb": glb_rel, "objects": len(new), "rigMerged": {}, "instancesRenamed": 0, "materialsMerged": [],
           "meshesMerged": [], "meshesRenamed": []}

    # -- materials: a library material imported twice ('castAlu.001') -> the first one (same extras)
    for o in new:
        for s in o.material_slots:
            m = s.material
            if m is None or m.name in mats_before:
                continue
            b = _base(m.name)
            if b and b in bpy.data.materials and _props(bpy.data.materials[b]) == _props(m):
                s.material = bpy.data.materials[b]
                rep["materialsMerged"].append(m.name)
            elif b:
                raise RuntimeError(f"{pkg}: material {m.name} differs from {b} (extras {_props(m)} vs "
                                   f"{_props(bpy.data.materials[b])})")

    # -- GPU instances: the importer names them after their mesh; give them their node ids back.  Ground truth for
    # id <-> transform is the package's CAD manifest (instance matrix relative to the group node); the package GLB's
    # extras.instances order is only a fallback (the frame package lists ids in manifest order while the exporter
    # writes the instances sorted by name, so 8 of its groups map instance k to the wrong id).
    import numpy as np
    man = json.load(open(os.path.join(REPO_DIR, man_rel))) if man_rel and os.path.isfile(os.path.join(REPO_DIR, man_rel)) else {}
    man_inst = {gr["node"]: {x["node"]: np.array(x["matrix"], dtype=float) for x in gr["instances"]}
                for gr in man.get("groups", [])}
    inst = instance_table(path)
    fixed = []
    for gname, (ids, T) in inst.items():
        g = bpy.data.objects.get(gname)
        if g is None or g not in new:
            raise RuntimeError(f"{pkg}: instanced node {gname} not imported")
        kids = list(g.children)
        if len(kids) != len(ids) or len(T) != len(ids):
            raise RuntimeError(f"{pkg}: {gname} has {len(kids)} imported instances, GLB lists {len(ids)} ids / {len(T)} TRS")
        truth = man_inst.get(gname)
        if truth is not None and set(truth) != set(ids):
            raise RuntimeError(f"{pkg}: {gname}: GLB ids {ids} vs manifest {sorted(truth)}")
        cand = ({k: truth[k] for k in ids} if truth is not None else
                {ids[k]: np.vstack([T[k] * np.array([[1, 1, 1, 1000.0]] * 3), [0, 0, 0, 1]]) for k in range(len(ids))})
        used = set()
        Ginv = g.matrix_world.inverted()
        names = {}
        for c in kids:
            L = bl_to_app_m(Ginv @ c.matrix_world)
            La = np.array([[L[i][j] * (1000.0 if (j == 3 and i < 3) else 1.0) for j in range(4)] for i in range(4)])
            dist = {nm: float(np.abs(La - M).max()) for nm, M in cand.items() if nm not in used}
            nm = min(dist, key=dist.get)
            if dist[nm] > 2e-3:
                raise RuntimeError(f"{pkg}: {gname}: instance {c.name} matches no free instance ({dist[nm]:.2e})")
            used.add(nm)
            names[c] = nm
        if truth is not None:
            glb_map = {ids[k]: k for k in range(len(ids))}
            wrong = [nm for c, nm in names.items()
                     if float(np.abs(np.vstack([T[glb_map[nm]] * np.array([[1, 1, 1, 1000.0]] * 3), [0, 0, 0, 1]])
                                     - truth[nm]).max()) > 2e-3]
            if wrong:
                fixed.append({"node": gname, "ids": sorted(wrong)})
        for c in kids:                              # two passes: avoid transient name clashes
            c.name = f"tmp_{gname}_{len(names)}_{kids.index(c)}"
        for c in kids:
            c.name = names[c]
            rep["instancesRenamed"] += 1
        # extras.instances[k] must name instance k of EXT_mesh_gpu_instancing: the exporter writes the children
        # sorted by name (verified after export in verify_instances)
        g["instances"] = sorted(names.values())
    rep["instanceIdsCorrected"] = fixed

    # -- shared meshes imported twice (same hardware template in two packages)
    for o in new:
        if o.type != "MESH":
            continue
        me = o.data
        b = _base(me.name)
        if not b:
            continue
        if b in bpy.data.meshes and _same_mesh(bpy.data.meshes[b], me):
            o.data = bpy.data.meshes[b]
            if me.name not in rep["meshesMerged"]:
                rep["meshesMerged"].append(me.name)
        elif me.users > 1:
            nm = f"{b}_{pkg}"
            me.name = nm
            if me.name != nm:
                raise RuntimeError(f"{pkg}: cannot rename mesh {b} -> {nm}")
            rep["meshesRenamed"].append(nm)

    # -- rig empties: merge onto the skeleton (children keep their world pose)
    rigs = [o for o in new if "rig" in o.keys()]
    moves = []
    adopted = []
    for r in sorted(rigs, key=_depth):              # parents first
        nm = _base(r.name) or r.name
        s = sk.get(nm)
        if s is None:
            # a rig the skeleton does not have (engine internals: piston, conrod, cam, valves, rockers, ...): adopt it
            # under the skeleton counterpart of its package parent rig, world pose kept, extras kept
            if r.name != nm:
                raise RuntimeError(f"{pkg}: rig {r.name} clashes with an existing object {nm} that is not a rig")
            pp = r.parent
            if pp is not None and "rig" not in pp.keys():
                raise RuntimeError(f"{pkg}: rig {r.name} has a non-rig parent {pp.name}")
            par = sk.get(_base(pp.name) or pp.name) if pp is not None else None
            if pp is not None and par is None:
                raise RuntimeError(f"{pkg}: rig {r.name}: parent rig {pp.name} has no skeleton counterpart")
            W = r.matrix_world.copy()
            r.parent = par
            r.matrix_parent_inverse.identity()
            r.matrix_world = W
            bpy.context.view_layer.update()
            sk[nm] = r
            adopted.append(r)
            rep["rigMerged"][nm] = {"adopted": True, "parent": par.name if par is not None else None, "rig": r["rig"]}
            continue
        if s["rig"] != r["rig"]:
            raise RuntimeError(f"{pkg}: rig {r.name} is {r['rig']}, skeleton {nm} is {s['rig']}")
        Ws, Wr = s.matrix_world, r.matrix_world
        dt = (Ws.translation - Wr.translation).length
        dq = Ws.to_quaternion().rotation_difference(Wr.to_quaternion()).angle
        rep["rigMerged"][nm] = {"dMm": round(dt * 1000.0, 6), "dDeg": round(math.degrees(dq), 6)}
        if dt > RIG_TOL_M or math.degrees(dq) > RIG_TOL_DEG:
            raise RuntimeError(f"{pkg}: rig {nm} differs from the skeleton by {dt * 1000:.4f} mm / {math.degrees(dq):.5f} deg")
        for k in r.keys():                            # package-specific extras (e.g. the linkage pose table)
            if k not in ("rig", "prov", "note") and k not in s.keys():
                s[k] = r[k]
            elif k not in ("rig", "prov", "note") and _props_val(s[k]) != _props_val(r[k]):
                raise RuntimeError(f"{pkg}: rig {nm} extras.{k} differs from the skeleton's")
        for c in r.children:
            if "rig" in c.keys():
                continue
            moves.append((c, s, c.matrix_world.copy()))
    for c, s, W in moves:
        c.parent = s
        c.matrix_parent_inverse.identity()
        c.matrix_world = W
    bpy.context.view_layer.update()
    gone = {id(r) for r in rigs if r not in adopted}
    new = [o for o in new if id(o) not in gone]
    for r in rigs:
        if r not in adopted:
            bpy.data.objects.remove(r)
    for o in new:
        nm = o.name
        if not re.match(r"^[a-z][a-z0-9_]*$", nm):
            raise RuntimeError(f"{pkg}: object name {nm!r} after import (clash with an earlier package?)")
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)
    report["packages"][pkg] = rep


def _rewrite_glb_json(glb_path, gl):
    """Replace the JSON chunk of a GLB (BIN chunk kept byte for byte)."""
    import struct
    raw = open(glb_path, "rb").read()
    magic, ver, _ = struct.unpack_from("<III", raw, 0)
    jlen, _jt = struct.unpack_from("<II", raw, 12)
    rest = raw[20 + jlen:]                                       # BIN chunk (header + data)
    js = json.dumps(gl, separators=(",", ":")).encode("utf-8")
    js += b" " * ((4 - len(js) % 4) % 4)
    out = struct.pack("<III", magic, ver, 12 + 8 + len(js) + len(rest)) + struct.pack("<II", len(js), 0x4E4F534A) + js + rest
    open(glb_path, "wb").write(out)


def verify_instances(glb_path):
    """Instance k of every EXT_mesh_gpu_instancing node must be the object named extras.instances[k].

    The exporter's instance order is not the name order (it follows the import order of the children), so the ids
    are matched on the FULL instance transform (rotation + translation: the spokes all share one translation) and
    extras.instances is rewritten in the exported GLB when it differs."""
    import numpy as np
    tab = instance_table(glb_path)
    n, fixed = 0, []
    order = {}
    for gname, (ids, T) in tab.items():
        g = bpy.data.objects[gname]
        Ginv = g.matrix_world.inverted()
        kids = {}
        for nm in ids:
            L = bl_to_app_m(Ginv @ bpy.data.objects[nm].matrix_world)
            kids[nm] = np.array([[L[i][j] for j in range(4)] for i in range(3)])
        new_ids, used = [], set()
        for k in range(len(T)):
            dist = {nm: float(np.abs(M - T[k]).max()) for nm, M in kids.items() if nm not in used}
            nm = min(dist, key=dist.get)
            if dist[nm] > 1e-5:
                raise RuntimeError(f"export: {gname}[{k}] matches no child ({nm} {dist[nm]:.2e})")
            used.add(nm)
            new_ids.append(nm)
            n += 1
        if new_ids != ids:
            fixed.append(gname)
        order[gname] = new_ids
    if fixed:
        gl, _ = G.read(glb_path)
        for nd in gl["nodes"]:
            if nd.get("name") in order:
                nd.setdefault("extras", {})["instances"] = order[nd["name"]]
        _rewrite_glb_json(glb_path, gl)
        for gname, (ids, T) in instance_table(glb_path).items():      # re-read: must now agree
            if ids != order[gname]:
                raise RuntimeError(f"export: rewriting extras.instances of {gname} failed")
    return {"instances": n, "groups": len(tab), "extrasRewritten": sorted(fixed), "mismatchesAfter": 0}


# ------------------------------------------------------------------ 3. variants
FRAME_YEAR_RULES = [   # (years, code, confidence, source)
    (range(2004, 2010), "S-YU8", "oem-catalogue",
     "research/dr650se/colours.json modelYearColours: K6 catalogue 'frame YU8 Flint Gray Metallic'; K7-L0 catalogue "
     "frame 41100-32E30-YU8; K9 'frame YU8'"),
    (range(2010, 2011), "S-YPT", "oem-catalogue",
     "colours.json modelYearColours 2010 L0: 'frame changes to 41100-32E20-YPT (Met. Thunder Gray No.2)'"),
    (range(2011, 2028), "S-YPT", "inferred",
     "inferred: same frame finish as the 2010 L0 and M1 2021 catalogues (41100-32E20/E50-YPT); no per-year frame code"),
]
EXTRA_CODES = {   # colour codes the catalogue's colourCodes table lacks
    "S-YU8": {"name": "FLINT GRAY METALLIC", "finish": "metallic", "approxHex": "#6E7073",
              "hexSource": "estimated: keyword 'GRAY' -> #6E7073 (build_catalog.keyword_hex rule; no OEM RGB, INDEX 10.7); "
                           "name: research/dr650se/colours.json colourCharts (YU8)"},
}


def scheme_years(s):
    return list((s.get("variantFilter") or {}).get("years") or [])


def frame_code(s):
    sl = s.get("slots") or {}
    if sl.get("paint_frame"):
        return sl["paint_frame"], "oem-scheme", f"catalogue scheme {s['id']} slots.paint_frame"
    ys = scheme_years(s)
    for rng, code, conf, src in FRAME_YEAR_RULES:
        if ys and all(y in rng for y in ys):
            return code, conf, src
    return None, "unknown", "no frame colour source for these years (1996-2003): default material kept"


def colour_material(cat_codes, code, kind):
    rec = cat_codes.get(code) or EXTRA_CODES.get(code)
    if rec is None:
        raise KeyError(f"colour code {code} unknown")
    hx = rec["approxHex"]
    hs = rec.get("hexSource")
    hs = hs if isinstance(hs, str) else f"{(hs or {}).get('tag', 'estimated')}: catalogue colourCodes {code} approxHex " \
                                       f"({(hs or {}).get('note', '')[:120]})"
    key = code.lower().replace("-", "_")
    if kind == "paint":
        return paint(key, hx, metallic=rec.get("finish") == "metallic", colour_code=code, hex_source=hs)
    return plastic(key, hx, gloss=True, colour_code=code, hex_source=hs)


def build_variants(catalog, report):
    cat_codes = {c["code"]: c for c in catalog.get("colourCodes", [])}
    items = {it["id"]: it for a in catalog["assemblies"] for it in a["items"]}
    schemes = catalog.get("schemes", [])
    for s in schemes:
        ensure_variant(s["gltfVariant"])
    frame = bpy.data.objects["frame"]
    slots = [i for i, sl in enumerate(frame.material_slots) if sl.material and sl.material.get("lib") == "paint"]
    if not slots:
        raise RuntimeError("frame: no paint slot")
    rows, by_code = [], {}
    for s in schemes:
        code, conf, src = frame_code(s)
        rows.append({"scheme": s["id"], "gltfVariant": s["gltfVariant"], "frame": code, "confidence": conf, "src": src})
        if code:
            by_code.setdefault(code, []).append(s["gltfVariant"])
    for code, vs in by_code.items():
        m = colour_material(cat_codes, code, "paint")
        for i in slots:
            assign_variant(frame, vs, m, slot=i)
    frame["paintByScheme"] = json.dumps({r["gltfVariant"]: r["frame"] for r in rows})
    # knuckle covers: scheme picks of the colour alternative groups whose members bind to them
    kc = {"a_468a_rh_handle_lever__r10": "knuckle_cover_r", "a_469a_lh_handle_lever__r12": "knuckle_cover_l"}
    kn_rows = []
    for gid, node in kc.items():
        o = bpy.data.objects.get(node)
        if o is None:
            continue
        per = {}
        for s in schemes:
            pick = (s.get("picks") or {}).get(gid)
            if not pick:
                continue
            code = items[pick].get("colourCode")
            if code:
                per.setdefault(code, []).append(s["gltfVariant"])
                kn_rows.append({"node": node, "scheme": s["id"], "item": pick, "code": code})
        for code, vs in per.items():
            assign_variant(o, vs, colour_material(cat_codes, code, "plastic"), slot=0)
    # wheels: rims natural aluminium, hubs black in every period (colours.json nonBodyFinishes: no colour code in any
    # catalogue; brochure photos) -> every scheme maps them explicitly to their (unchanged) material, which also keeps
    # every scheme's variant in the export (the glTF exporter drops variants that map nothing: V1)
    wheel_rows = []
    all_v = [s["gltfVariant"] for s in schemes]
    for node in ("rim_front", "rim_rear", "hub_front", "hub_rear"):
        o = bpy.data.objects.get(node)
        if o is None:
            continue
        for i, sl in enumerate(o.material_slots):
            if sl.material is not None:
                assign_variant(o, all_v, sl.material, slot=i)
                wheel_rows.append({"node": node, "slot": i, "material": sl.material.name})
    report["variants"] = {"schemes": len(schemes), "frame": rows, "knuckleCovers": kn_rows, "wheels": wheel_rows,
                          "wheelsSource": "research/dr650se/colours.json nonBodyFinishes 'rims': aluminium natural/silver, "
                                          "no colour code in any catalogue; brochure photos: silver rims, black hubs"}


# ------------------------------------------------------------------ 4. renders
def _hidden_ancestor_explode(o):
    p = o.parent
    while p is not None:
        if p.get("explode") is not None and "rig" not in p.keys():
            return True
        p = p.parent
    return False


def overlay_renders(out_dir, rig_mm):
    """Transparent side renders in the CGI pixel frame (refs/dr650se.json primary image, scales.json axles)."""
    refs = json.load(open(os.path.join(PIPELINE_DIR, "refs", f"{BIKE}.json")))
    img = next(i for i in refs["images"] if i.get("primary"))
    scales = json.load(open(os.path.join(REPO_DIR, "research", "_3d-references", "ortho", "scales.json")))
    sc = next(s for s in scales["images"] if img["file"].endswith(s["file"]))
    (u0, v0), (u1, v1) = sc["rear_axle_px"], sc["front_axle_px"]
    W, H = 2400, 1500
    ra, fa = rig_mm["rig_rear_wheel"], rig_mm["rig_front_wheel"]
    mmpx = math.hypot(fa[0] - ra[0], fa[1] - ra[1]) / math.hypot(u1 - u0, v1 - v0)
    um, vm = (u0 + u1) / 2.0, (v0 + v1) / 2.0
    xm, ym = (ra[0] + fa[0]) / 2.0, (ra[1] + fa[1]) / 2.0
    cx, cy = xm + (W / 2.0 - um) * mmpx, ym - (H / 2.0 - vm) * mmpx
    os.makedirs(out_dir, exist_ok=True)
    masks = {"all": None, "frame": ["frame"], "fork_tubes": ["inner_tube_l", "inner_tube_r"],
             "tyres": ["tyre_front", "tyre_rear"], "tyre_front": ["tyre_front"], "tyre_rear": ["tyre_rear"],
             "swingarm": ["swingarm_arm"], "fork_legs": ["outer_tube_l", "outer_tube_r", "inner_tube_l", "inner_tube_r"]}
    meta = {"image": img["file"], "axlesPx": [[u0, v0], [u1, v1]], "mmPerPx": mmpx, "size": [W, H], "renders": {}}
    for tag_, only in masks.items():
        hidden = []
        if only:
            keep = set(only)
            for o in bpy.context.scene.objects:
                if o.type != "MESH":
                    continue
                p, ok = o, False
                while p is not None:
                    if p.name in keep:
                        ok = True
                        break
                    p = p.parent
                if not ok and not o.hide_render:
                    hidden.append(o)
                    o.hide_render = True
                    o.hide_viewport = True
            bpy.context.view_layer.update()
        path = os.path.join(out_dir, f"{BIKE}_cgi_{tag_}.png")
        info = render_ortho(path, view="side", resolution=(W, H), mm_per_px=mmpx, centre=(cx / 1000.0, cy / 1000.0, 0.0),
                            transparent=True, light="FLAT" if only else "STUDIO")
        meta["renders"][tag_] = {"path": os.path.relpath(path, REPO_DIR), "only": only,
                                 "check_px": {k: info["px_of"]([v[0] / 1000.0, v[1] / 1000.0, 0.0])
                                              for k, v in rig_mm.items()}}
        for o in hidden:
            o.hide_render = False
            o.hide_viewport = False
        bpy.context.view_layer.update()
    json.dump(meta, open(os.path.join(out_dir, "overlay_renders.json"), "w"), indent=1)
    print("[assemble] overlay renders", out_dir, f"{mmpx:.4f} mm/px")


def review_renders(render_dir):
    os.makedirs(render_dir, exist_ok=True)
    for view in ("side", "left", "front", "top", "rear"):
        render_ortho(os.path.join(render_dir, f"{BIKE}_{view}.png"), view=view, resolution=(1800, 1200))
    base = {o.name: o.matrix_world.copy() for o in bpy.context.scene.objects}
    for o in bpy.context.scene.objects:
        e = o.get("explode")
        if e is None or "rig" in o.keys() or _hidden_ancestor_explode(o):
            continue
        M = o.matrix_world.copy()
        M.translation = M.translation + Vector(app_to_bl([float(x) for x in e]))
        o.matrix_world = M
    bpy.context.view_layer.update()
    render_ortho(os.path.join(render_dir, f"{BIKE}_exploded_side.png"), view="side", resolution=(1800, 1200))
    render_ortho(os.path.join(render_dir, f"{BIKE}_exploded_front.png"), view="front", resolution=(1800, 1200))
    order = sorted(bpy.context.scene.objects, key=lambda o: _depth(o))
    for o in order:
        o.matrix_world = base[o.name]
        bpy.context.view_layer.update()


def _depth(o):
    d, p = 0, o.parent
    while p is not None:
        d, p = d + 1, p.parent
    return d


def pose_renders(render_dir, params, kin):
    """Steering / suspension poses with common/chassis_pose.py (the same rules chassis_check.py sweeps)."""
    names = [n for n in CP.POSED_NODES if n in bpy.data.objects]
    rest_bl = {n: bpy.data.objects[n].matrix_basis.copy() for n in names}
    rest_app = {n: [list(r) for r in bl_to_app_m(rest_bl[n])] for n in names}
    lk = bpy.data.objects["rig_linkage"].matrix_world.translation
    D = bl_to_app(lk)
    sp = bpy.data.objects.get("rear_shock_spring")
    spring_m = float(sp["springRestMm"]) / 1000.0 if sp is not None and "springRestMm" in sp.keys() else None
    sag = float(params["geom.fork.static_sag"]["v"]) / 1000.0
    ftrav = float(params["chassis.travel.front"]["v"])
    lock = float(params["chassis.steering_lock_deg"]["v"])
    poses = {
        "steer_p35": {"steerDeg": 35.0}, "steer_m35": {"steerDeg": -35.0},
        "steer_plock": {"steerDeg": lock}, "steer_mlock": {"steerDeg": -lock},
        "bottomed": {"frontTravel": ftrav - sag, "rearTravel": kin["bottomOut"]["travel"]},
        "topped": {"frontTravel": -sag, "rearTravel": kin["topOut"]["travel"]},
    }
    views = {"steer_p35": ("top",), "steer_m35": ("top",), "steer_plock": ("top", "front"),
             "steer_mlock": ("top", "front"), "bottomed": ("side", "left"), "topped": ("side",)}
    for pname, st in poses.items():
        ov = CP.overrides(rest_app, kin, st, linkage_origin=(D[0], D[1]), spring_rest_m=spring_m)
        for n, M in ov.items():
            bpy.data.objects[n].matrix_basis = app_m_to_bl(M)
        bpy.context.view_layer.update()
        for v in views[pname]:
            render_ortho(os.path.join(render_dir, f"{BIKE}_pose_{pname}_{v}.png"), view=v, resolution=(1600, 1100))
        for n in names:
            bpy.data.objects[n].matrix_basis = rest_bl[n]
        bpy.context.view_layer.update()
    print("[assemble] pose renders", list(poses))


# ------------------------------------------------------------------ main
def main():
    global PACKAGES
    raw_args = script_args()
    flags = {a for a in raw_args if a.startswith("--")}
    args = [a for a in raw_args if not a.startswith("--")]
    chassis_only = "--chassis-only" in flags
    if chassis_only:
        PACKAGES = list(PACKAGES_M1)
    stem = f"{BIKE}_chassis" if chassis_only else BIKE
    out_glb = args[0] if args else os.path.join(REPO_DIR, "build", f"{stem}.raw.glb")
    render_dir = args[1] if len(args) > 1 else os.path.join(REPO_DIR, "build", "review", BIKE)
    render_dir = None if render_dir == "-" else render_dir
    params = PR.load(BIKE)
    catalog = json.load(open(os.path.join(REPO_DIR, "src", "data", "catalog", f"{BIKE}.catalog.json")))
    report = {"bike": BIKE, "glb": os.path.relpath(out_glb, REPO_DIR), "packages": {}}
    reset_scene()
    sk = build_skeleton(params, report)
    bpy.context.view_layer.update()
    for pkg, glb_rel, man_rel in PACKAGES:
        import_package(pkg, glb_rel, man_rel, sk, report)
        print(f"[assemble] {pkg}: {json.dumps({k: v for k, v in report['packages'][pkg].items() if k in ('objects', 'rigMerged', 'instancesRenamed')})}")
    build_variants(catalog, report)

    # nodes and rig check
    rig_mm = {n: [round(x * 1000.0, 4) for x in bl_to_app(o.matrix_world.translation)] for n, o in sk.items()}
    report["rigWorldMm"] = rig_mm
    counts = {}
    for o in bpy.data.objects:
        if "rig" in o.keys():
            counts[str(o["rig"])] = counts.get(str(o["rig"]), 0) + 1
    report["rigCounts"] = counts
    eng = bpy.data.objects.get("rig_engine")
    report["rigEngineParams"] = int(eng is not None and "engineParams" in eng.keys())
    expect = []
    for pkg, glb_rel, _ in PACKAGES:
        gl, _b = G.read(os.path.join(REPO_DIR, glb_rel))
        expect += [n["name"] for n in gl["nodes"]]
    expect = sorted(set(expect) | set(sk))
    bpy.context.scene["assetInfo"] = json.dumps({"bike": BIKE, "assembly": "rolling_chassis" if chassis_only else
                                                 "rolling_chassis+engine", "packages": [p[0] for p in PACKAGES]})
    summ = export_glb(out_glb, gpu_instances=True, expect_nodes=expect,
                      copyright="Thumper Garage: OEM-dimension model, not an OEM file")
    tris = sum(sum(len(pg.vertices) - 2 for pg in o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH")
    report["export"] = {k: v for k, v in summ.items() if k != "instancedInto"}
    report["export"]["sceneTris"] = tris
    report["export"]["instancedInto"] = len(summ.get("instancedInto", {}))
    report["export"]["variantCount"] = len(summ["variants"])
    report["export"]["schemeCount"] = len(catalog.get("schemes", []))
    print("[assemble] export", json.dumps({k: v for k, v in report["export"].items() if k not in ("materials", "variants")}),
          f"variants {len(summ['variants'])}")
    report["export"]["instanceOrder"] = verify_instances(out_glb)
    side = os.path.join(REPO_DIR, "build", f"{stem}.assembly.json")
    json.dump(report, open(side, "w"), indent=1)

    if render_dir:
        if "--no-overlay" not in flags:
            overlay_renders(os.path.join(render_dir, "overlay"), rig_mm)
        review_renders(render_dir)
        if "--no-poses" not in flags:
            kin = json.load(open(os.path.join(REPO_DIR, "public", "models", f"{BIKE}_swingarm_shock.kinematics.json")))
            pose_renders(render_dir, params, kin)
    print("[assemble] report", side)


main()
