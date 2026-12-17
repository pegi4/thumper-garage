"""Dimension asserts inside Blender (evaluated geometry, modifiers applied), MODELING-PLAN 6.1.

Measures (app frame, millimetres):
    size_x size_y size_z       bounding-box extents
    min_x .. max_z             bounding-box faces
    od / id                    2 x max / min vertex distance from the part axis: the line along
                               `axis` (default app 'z' = wheel/disc spin axis) through the object
                               ORIGIN (centre='origin', rotating parts are modelled about their
                               origin) or through the bbox centre (centre='bbox')
    origin_x/y/z               object origin in world space
"""
import numpy as np

import bpy

from common import tolerance
from .frame import bl_to_app

_AX = {"x": 0, "y": 1, "z": 2}


def _world_verts_app(obj, include_children=True):
    deps = bpy.context.evaluated_depsgraph_get()
    objs = [obj] + (list(obj.children_recursive) if include_children else [])
    pts = []
    for o in objs:
        if o.type != "MESH":
            continue
        ev = o.evaluated_get(deps)
        me = ev.to_mesh()
        n = len(me.vertices)
        if n:
            co = np.empty(n * 3)
            me.vertices.foreach_get("co", co)
            co = co.reshape(n, 3)
            M = np.array(ev.matrix_world)
            w = co @ M[:3, :3].T + M[:3, 3]
            pts.append(np.c_[w[:, 0], w[:, 2], -w[:, 1]])      # blender -> app frame
        ev.to_mesh_clear()
    if not pts:
        raise ValueError(f"{obj.name}: no mesh geometry to measure")
    return np.concatenate(pts) * 1000.0                      # m -> mm


def measure(obj, axis="z", include_children=True, centre="origin"):
    """Dict of all measures (mm) for `obj` (+ its children by default)."""
    v = _world_verts_app(obj, include_children)
    lo, hi = v.min(0), v.max(0)
    org = np.array(bl_to_app(obj.matrix_world.translation)) * 1000.0
    c = org if centre == "origin" else (lo + hi) / 2
    a = _AX[axis]
    others = [i for i in range(3) if i != a]
    r = np.sqrt(((v[:, others] - c[others]) ** 2).sum(1))
    out = {"size_x": hi[0] - lo[0], "size_y": hi[1] - lo[1], "size_z": hi[2] - lo[2],
           "min_x": lo[0], "min_y": lo[1], "min_z": lo[2], "max_x": hi[0], "max_y": hi[1], "max_z": hi[2],
           "od": 2 * r.max(), "id": 2 * r.min(),
           "origin_x": org[0], "origin_y": org[1], "origin_z": org[2]}
    return {k: float(x) for k, x in out.items()}


def check_dims(obj, expect, axis="z", include_children=True, vehicle_level=False, geom_tol_mm=None,
               strict=True, log=True, centre="origin"):
    """Assert measures against parameter records.

    expect: {measure: record}; record is a DATA-MODEL 4.6 param {"v", "unit", "tag", "tol"?, "src"}
            (a bare number is refused: every expected value needs provenance).
    Returns a list of result dicts; raises AssertionError on any failure when strict.
    """
    m = measure(obj, axis, include_children, centre)
    part_size = max(m["size_x"], m["size_y"], m["size_z"])
    results = []
    for key, rec in expect.items():
        if not isinstance(rec, dict) or "tag" not in rec:
            raise ValueError(f"{obj.name}.{key}: expected value needs a param record with a provenance tag")
        r = tolerance.check(m[key], rec, part_size_mm=part_size, vehicle_level=vehicle_level,
                            geom_tol_mm=geom_tol_mm)
        r.update({"node": obj.name, "measure": key, "src": rec.get("src")})
        results.append(r)
        if log:
            print(f"[check_dims] {'PASS' if r['pass'] else 'FAIL'} {obj.name}.{key}: "
                  f"{r['measured']:.3f} vs {r['expected']:.3f} mm (|d|={abs(r['delta']):.3f} <= {r['threshold']}) [{r['tag']}]")
    if strict and not all(r["pass"] for r in results):
        raise AssertionError(f"check_dims failed for {obj.name}: "
                             + ", ".join(f"{r['measure']} d={r['delta']}" for r in results if not r["pass"]))
    return results
