"""GLB import (CAD parts) and export (bike assembly) with the pipeline's fixed settings."""
import os
import time

import bpy

from common import glb as glbreader
from common.names import is_valid
from .frame import app_to_bl
from .variants import _prefs


def _new_objects(before):
    return [o for o in bpy.data.objects if o.name not in before]


def _collapse_material(obj, material):
    """All faces -> one slot holding `material` (OCCT writes one primitive per B-rep face)."""
    me = obj.data
    n = len(me.polygons)
    me.polygons.foreach_set("material_index", [0] * n)
    me.materials.clear()
    me.materials.append(material)


def import_part_glb(path, parent=None, loc=(0, 0, 0), rename=None, material=None, coll=None,
                    single_slot=True):
    """Import a CAD GLB (build123d export_gltf) and return {node_name: object}.

    parent    Blender object to parent the imported roots to (e.g. a rig empty); the CAD
              coordinates are then LOCAL to the parent (part modelled about its own origin)
    loc       APP-frame offset (m) added to the imported roots, in the parent's space
    rename    {imported_name: new_name}; names must end up ^[a-z][a-z0-9_]*$
    material  a bpy Material applied to every mesh, or {node_name: Material}; None keeps the
              importer's materials (build123d colours)
    single_slot  collapse OCCT per-face primitives into one material slot when `material` is set

    Raises if Blender had to rename anything to avoid a clash ('.001' suffixes) - fix the
    labels in the CAD script instead of exporting 'disc_front.001'.
    """
    if not os.path.isfile(path):
        raise FileNotFoundError(path)
    before = {o.name for o in bpy.data.objects}
    bpy.ops.object.select_all(action="DESELECT") if bpy.context.view_layer.objects else None
    bpy.ops.import_scene.gltf(filepath=path, merge_vertices=False, import_shading="NORMALS",
                              import_merge_material_slots=True)
    new = _new_objects(before)
    if not new:
        raise RuntimeError(f"{path}: importer created no objects")
    rename = rename or {}
    out = {}
    clashes = []
    for o in new:
        nm = rename.get(o.name, o.name)
        if nm != o.name:
            o.name = nm
        if o.name != nm or "." in o.name:
            clashes.append(o.name)
        if coll is not None:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            coll.objects.link(o)
        if o.type == "MESH":
            if o.data.users == 1:
                o.data.name = o.name
            m = material.get(o.name) if isinstance(material, dict) else material
            if m is not None:
                if single_slot:
                    _collapse_material(o, m)
                else:
                    for s in o.material_slots:
                        s.material = m
        out[o.name] = o
    if clashes:
        raise RuntimeError(f"{path}: name clashes after import {clashes}; use rename= or unique CAD labels")
    bad = [n for n in out if not is_valid(n)]
    if bad:
        raise ValueError(f"{path}: invalid node names {bad}; pass rename=")
    roots = [o for o in new if o.parent is None or o.parent not in new]
    off = app_to_bl(loc)
    for r in roots:
        if parent is not None:
            # the CAD transform is LOCAL to the parent (a part is modelled about its own origin,
            # e.g. a disc about its axle), so parent with an identity parent-inverse
            r.parent = parent
            r.matrix_parent_inverse.identity()
        r.location = (r.location[0] + off[0], r.location[1] + off[1], r.location[2] + off[2])
    bpy.context.view_layer.update()
    return out


def _export_objects():
    vl = bpy.context.view_layer
    return [o for o in bpy.context.scene.objects if o.visible_get(view_layer=vl)]


def export_glb(path, gpu_instances=False, expect_nodes=None, copyright="", check=True):
    """Export the visible scene to GLB with the pipeline settings and verify the result.

    Settings: GLB, +Y up, metres (1 BU = 1 m), modifiers applied, custom props -> extras,
    KHR_materials_variants, visible objects only (cutters/helpers hidden are excluded),
    no cameras/lights/animation, no compression (bake.mjs does meshopt).
    Pre-flight: every exported object and mesh datablock name matches ^[a-z][a-z0-9_]*$;
    single-user mesh data is renamed to its object name (methodology 3.5 gotcha 4).
    Post-check: re-reads the GLB, asserts names, uniqueness, and that every tagged object's
    extras survived. Returns a summary dict.
    """
    t0 = time.time()
    objs = _export_objects()
    problems = []
    for o in objs:
        if not is_valid(o.name):
            problems.append(f"object {o.name!r}")
        if o.type == "MESH":
            if o.data.users == 1 and o.data.name != o.name:
                o.data.name = o.name
                if o.data.name != o.name:
                    problems.append(f"mesh data of {o.name!r} could not take its name (clash)")
            if not is_valid(o.data.name):
                problems.append(f"mesh {o.data.name!r} (of {o.name!r})")
        elif o.type in ("CAMERA", "LIGHT"):
            continue                                   # not exported (export_cameras/lights=False)
        elif o.type not in ("EMPTY",):
            problems.append(f"object {o.name!r} of type {o.type} is visible; hide or delete it")
    if problems:
        raise ValueError("export_glb: invalid names / objects:\n  " + "\n  ".join(problems))
    _prefs()
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=False, use_visible=True,
        export_apply=True, export_extras=True, export_yup=True, export_gpu_instances=gpu_instances,
        export_materials="EXPORT", export_cameras=False, export_lights=False,
        export_animations=False, export_skins=False, export_morph=False,
        export_meshopt_compression_enable=False, export_draco_mesh_compression_enable=False,
        export_copyright=copyright, export_texcoords=True, export_normals=True,
        export_tangents=False, export_attributes=False)
    gl, _ = glbreader.read(path)
    nodes = gl.get("nodes", [])
    names = [n.get("name", "") for n in nodes]
    summary = {
        "path": path, "bytes": os.path.getsize(path), "seconds": round(time.time() - t0, 3),
        "nodes": len(nodes), "meshes": len(gl.get("meshes", [])),
        "materials": [m.get("name") for m in gl.get("materials", [])],
        "variants": [v["name"] for v in gl.get("extensions", {}).get("KHR_materials_variants", {}).get("variants", [])],
        "extensionsUsed": gl.get("extensionsUsed", []),
    }
    if check:
        errs = []
        bad = [n for n in names if not is_valid(n)]
        if bad:
            errs.append(f"invalid node names in GLB: {bad}")
        dup = sorted({n for n in names if names.count(n) > 1})
        if dup:
            errs.append(f"duplicate node names: {dup}")
        badm = [m.get("name") for m in gl.get("meshes", []) if not is_valid(m.get("name", ""))]
        if badm:
            errs.append(f"invalid mesh names: {badm}")
        by_name = {n.get("name"): n for n in nodes}
        # EXT_mesh_gpu_instancing folds the instanced children into their parent node; the parent
        # must then list them in extras.instances (DATA-MODEL 6) so picking can map ids back.
        folded = {}
        for n in nodes:
            if "EXT_mesh_gpu_instancing" in n.get("extensions", {}):
                inst = n.get("extras", {}).get("instances")
                if not inst:
                    errs.append(f"{n.get('name')}: GPU-instanced node without extras.instances "
                                f"(tag the parent empty with instances=[child ids])")
                for c in inst or []:
                    folded[c] = n.get("name")
        for o in objs:
            want = [k for k in o.keys() if not k.startswith("_")]
            if o.name not in by_name:
                if o.name in folded:
                    continue                           # per-instance extras are not representable
                errs.append(f"{o.name}: node missing from GLB")
                continue
            if want:
                got = by_name[o.name].get("extras", {})
                missing = [k for k in want if k not in got]
                if missing:
                    errs.append(f"{o.name}: extras lost {missing}")
        if expect_nodes is not None:
            miss = sorted(set(expect_nodes) - set(names) - set(folded))
            if miss:
                errs.append(f"expected nodes missing: {miss}")
        summary["instancedInto"] = folded
        if errs:
            raise RuntimeError("export_glb post-check failed:\n  " + "\n  ".join(errs))
        if gpu_instances and folded:
            summary["instanceOrder"] = fix_instance_ids(path)
    return summary


def _rewrite_glb_json(glb_path, gl):
    """Replace the JSON chunk of a GLB (BIN chunk kept byte for byte)."""
    import json
    import struct
    raw = open(glb_path, "rb").read()
    magic, ver, _ = struct.unpack_from("<III", raw, 0)
    jlen, _jt = struct.unpack_from("<II", raw, 12)
    rest = raw[20 + jlen:]                                       # BIN chunk (header + data)
    js = json.dumps(gl, separators=(",", ":")).encode("utf-8")
    js += b" " * ((4 - len(js) % 4) % 4)
    out = struct.pack("<III", magic, ver, 12 + 8 + len(js) + len(rest)) + \
        struct.pack("<II", len(js), 0x4E4F534A) + js + rest
    open(glb_path, "wb").write(out)


def _instance_mats(gl, binc, ext):
    import numpy as np
    at = ext["attributes"]
    T = np.asarray(glbreader.accessor_array(gl, binc, at["TRANSLATION"]), dtype=float)
    Q = np.asarray(glbreader.accessor_array(gl, binc, at["ROTATION"]), dtype=float) if "ROTATION" in at \
        else np.tile([0.0, 0.0, 0.0, 1.0], (len(T), 1))
    S = np.asarray(glbreader.accessor_array(gl, binc, at["SCALE"]), dtype=float) if "SCALE" in at \
        else np.ones((len(T), 3))
    out = []
    for t, q, sc in zip(T, Q, S):
        x, y, z, w = q
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * sc
        out.append(np.hstack([R, t.reshape(3, 1)]))
    return out


def fix_instance_ids(glb_path, tol=1e-5):
    """extras.instances[k] must name instance k of the node's EXT_mesh_gpu_instancing attributes.

    Blender's exporter does not write the instances in the order of the id list the assemble scripts tag
    (dr-review 2026-12-17: the DR650SE frame package had L/R or upper/lower swapped in 8 of 28 groups), so
    each instance is matched on its FULL local transform (rotation + translation; spokes share a translation)
    against the Blender child objects, and extras.instances is rewritten in the GLB when it differs.  Raises when
    an instance matches no child."""
    import numpy as np
    from mathutils import Matrix
    C = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))   # Blender -> glTF (+Y up)
    Ci = C.inverted()
    gl, binc = glbreader.read(glb_path)
    n, fixed, order = 0, [], {}
    for nd in gl.get("nodes", []):
        ext = nd.get("extensions", {}).get("EXT_mesh_gpu_instancing")
        if not ext:
            continue
        ids = list(nd.get("extras", {}).get("instances", []))
        g = bpy.data.objects.get(nd["name"])
        if g is None or any(bpy.data.objects.get(k) is None for k in ids):
            raise RuntimeError(f"fix_instance_ids: {nd['name']}: group or instance object not in the scene")
        Ginv = g.matrix_world.inverted()
        kids = {}
        for k in ids:
            L = C @ (Ginv @ bpy.data.objects[k].matrix_world) @ Ci
            kids[k] = np.array([[L[i][j] for j in range(4)] for i in range(3)])
        new, used = [], set()
        for k, M in enumerate(_instance_mats(gl, binc, ext)):
            dist = {nm: float(np.abs(A - M).max()) for nm, A in kids.items() if nm not in used}
            nm = min(dist, key=dist.get)
            if dist[nm] > tol:
                raise RuntimeError(f"fix_instance_ids: {nd['name']}[{k}] matches no child ({nm} {dist[nm]:.2e})")
            used.add(nm)
            new.append(nm)
            n += 1
        if new != ids:
            fixed.append(nd["name"])
            nd.setdefault("extras", {})["instances"] = new
        order[nd["name"]] = new
    if fixed:
        _rewrite_glb_json(glb_path, gl)
        gl2, _ = glbreader.read(glb_path)
        for nd in gl2["nodes"]:
            if nd.get("name") in order and nd.get("extras", {}).get("instances") != order[nd["name"]]:
                raise RuntimeError(f"fix_instance_ids: rewriting extras.instances of {nd['name']} failed")
    return {"instances": n, "groups": len(order), "extrasRewritten": sorted(fixed)}
