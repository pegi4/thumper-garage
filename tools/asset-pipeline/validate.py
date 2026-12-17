#!/usr/bin/env python3
"""Acceptance checks for a baked bike GLB (MODELING-PLAN.md section 6; DATA-MODEL.md section 7).

    .asset-venv/bin/python -I tools/asset-pipeline/validate.py --bike dr650se
    .asset-venv/bin/python -I tools/asset-pipeline/validate.py --bike poc --glb build/poc/x.glb \
        --raw build/poc/x.raw.glb --checks tools/asset-pipeline/poc/checks.poc.json

Inputs (all optional except --bike; missing inputs turn their checks into SKIP, never PASS):
    --glb       baked runtime GLB           default public/models/<bike>.glb
    --raw       un-compressed Blender export (vertex-accurate measures)  default build/<bike>.raw.glb
    --catalog   src/data/catalog/<bike>.catalog.json  (validated against catalog.schema.json)
    --bindings  tools/asset-pipeline/bindings/<bike>.json  {itemId: binding} overrides item.binding
    --params    tools/asset-pipeline/params/<bike>/       parameter tables (DATA-MODEL 4.6)
    --checks    tools/asset-pipeline/checks/<bike>.json   dimension asserts (format below)
    --report    build/reports/<bike>.json

Implemented (skeleton; more checks plug into CHECKS):
    G8   node names ^[a-z][a-z0-9_]*$, unique; GLB nodes = bound nodes + allowlist (+ rig empties)
    G9   catalogue coverage: every item has binding.modelled; not-modelled has reason; bound nodes
         exist; node count (or instancing.count / extras.instances) = qty x setSize
    G6   side layout: nodes with extras.side L/R lie on -Z/+Z (catches erratum-E1 mirror errors);
         G6.layout: those sides agree with the params' layout.side.* keys (disc, caliper, chain, ...)
    M1   mesh orientation: every mesh of the raw export has a positive signed volume (no inside-out /
         untriangulated faces)
    G10  units/orientation: nothing below ground (y >= -0.5 mm); +Y up asserted by `asset.extras`
    P1   parameter hygiene: every record has a provenance tag; `estimated` has `tol`;
         verified:false records flagged (DATA-MODEL 7 rule 5)
    DIM  dimension asserts with the section 6.1 tolerance classes (common/tolerance.py)

Checks file format (`checks/<bike>.json`):
    {"dims": [
      {"id": "B1_disc_front_od", "node": "disc_front", "measure": "od", "axis": "z", "param": "brake.front.disc.od"},
      {"id": "G1_wheelbase", "measure": "distance_x", "nodes": ["rear_wheel", "front_wheel"],
       "param": "vehicle.wheelbase", "vehicleLevel": true}
    ]}
    measure: size_x|size_y|size_z|min_x..max_z|od|id|origin_x|origin_y|origin_z|distance_x|distance_y|distance
    "param" is a key into the params tables, or an inline record {"v","unit","tag","src","tol"?}.

    Extensions (front-wheel pilot, additive):
      "band":  {"axis": "z", "min": a, "max": b, "abs": true}   keep vertices whose coordinate on `axis`,
               relative to the centre, is in [a, b] mm (|coord| with abs)
      "rband": {"axis": "z", "min": a, "max": b}                keep vertices whose distance from the axis
               through the centre is in [a, b] mm
      "centreNode": node whose origin (or bbox centre with "centreMode": "bbox") is the centre for
               od/id/band/rband/gap/pcd (default: the measured node's origin)
      measure "gap":   along `axis`, smallest coordinate above the centre minus largest below it
      measure "mid_x|y|z": (min + max) / 2 in world mm
      measure "combo": {"terms": [[coef, sub_spec], ...]} -> sum of coef * measure(sub_spec)
      measure "count": number of mesh instances in the subtree (GPU instances counted one by one);
               compared exactly with the param, or with the catalogue qty x setSize ("catalogQty": item id)
      measure "chord": tessellation chord error (mm) of a vertex ring ("r", default outermost) about `axis`
      measure "pcd":   2 x mean distance of the GPU-instance origins of `node` from the axis through the centre
      measure "teeth" / "sprocket_pitch_dia" (DR650SE rear wheel, D1; additive): about `axis` through the
               centre, "teeth" counts the angular clusters of tip vertices (r >= r_max - 0.3 mm; clusters split
               at angular gaps > "gapDeg", default 2, tip band "tipBandMm" default 0.3 - small sprockets have wide,
               coarsely tessellated tip lands: widen both);
               "sprocket_pitch_dia" fits a circle to the vertices of each tooth valley (r <= r_root + 2 mm,
               the roller seating arc, centred on the pitch circle) and returns 2 x mean centre radius
      "frameNode" (with od / id, additive): vertices and centre are expressed in that node's LOCAL frame
               before the band / rband / axis selection (bores of parts mounted at an angle, e.g. a rear
               master cylinder whose bore runs along its own local Y)
      "field": component of a structured param record ({"d", "D", "B"} of a bearing / seal record)
      "minMm": one-sided floor: pass iff the measure >= minMm (X1 clearances from clearance_report.py)
      "thresholdMm": acceptance threshold that replaces the tolerance class (MODELING-PLAN 6 W/B rows);
               an `estimated` param keeps max(thresholdMm, its tol)
    Swingarm / linkage / shock extensions (DR650SE swingarm_shock, additive):
      measure "extra":       float node extras at "path" (list; JSON strings decoded) x "scale"
      measure "distance_xy": side-view (x, y) distance between the origins of "nodes" [a, b]
      measure "size_along":  vertex extent of "node" along the axis from "axisNodes"[0] to [1] (origins);
               "stat": "min" | "max" -> lowest / highest coordinate along that axis (mm from axisNodes[0])
      measure "linkage_travel": vertical axle travel between shock = "free" and "free" - "stroke"
               (numbers or sub-measure specs), the planar linkage re-solved from the node origins in
               "points" {P, R, A, B, C, D, E} (S3)
    Frame extensions (DR650SE frame, additive; common/frame_measures.py): thread_protrusion (FR1),
      bore_axis (FR2), penetration (FR3, also against another package's GLB), json_value (G7 overlay report).
    Fork / steering extensions (DR650SE fork_steering, additive): measures axis_angle, axis_point_distance,
      axis_ground_x, frame_extent, frame_chord, ext_origin_distance (see measure_fork); "thresholdDeg" for
      angle checks (param unit "deg").
    `--assemblies a,b` (or "assemblies" in the checks file) limits the catalogue checks to those assemblies,
    for partial GLBs (one assembly group of a bike).
"""
import argparse
import datetime
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

from common import glb as G                       # noqa: E402
from common import params as PR                   # noqa: E402
from common import tolerance as TOL               # noqa: E402
from common.names import NAME_RE, PROVENANCE_TAGS, RIG_NODES  # noqa: E402

try:
    import numpy as np
except ImportError:                               # measures fall back to accessor bounds
    np = None
try:
    from common import frame_measures as FM       # FR1-FR3 / G7 measures (DR650SE frame package, additive)
except ImportError:                               # needs numpy
    FM = type("FM", (), {"FRAME_MEASURES": ()})


class Report:
    def __init__(self, bike):
        self.bike = bike
        self.checks = []

    def add(self, cid, status, detail=None, **kw):
        assert status in ("pass", "fail", "skip", "warn")
        self.checks.append({"id": cid, "status": status, **({"detail": detail} if detail else {}), **kw})

    def summary(self):
        s = {k: 0 for k in ("pass", "fail", "warn", "skip")}
        for c in self.checks:
            s[c["status"]] += 1
        return s


# ------------------------------------------------------------------ GLB model access
class Model:
    """Node table + world transforms + (when possible) world-space vertices in metres, app frame."""

    def __init__(self, path):
        self.path = path
        self.gltf, self.bin = G.read(path)
        self.nodes = self.gltf.get("nodes", [])
        self.world = G.world_matrices(self.gltf)
        self.by_name = {}
        for i, n in enumerate(self.nodes):
            self.by_name.setdefault(n.get("name", f"#{i}"), []).append(i)
        self.children = {i: n.get("children", []) for i, n in enumerate(self.nodes)}
        self.compressed = G.compressed(self.gltf)

    def index(self, name):
        idx = self.by_name.get(name)
        return idx[0] if idx else None

    def subtree(self, i):
        out, stack = [], [i]
        while stack:
            j = stack.pop()
            out.append(j)
            stack.extend(self.children.get(j, []))
        return out

    def _instance_mats(self, i):
        """EXT_mesh_gpu_instancing: per-instance TRS -> list of 4x4 (local to node)."""
        ext = self.nodes[i].get("extensions", {}).get("EXT_mesh_gpu_instancing")
        if not ext or np is None:
            return None
        att = ext["attributes"]
        T = G.accessor_array(self.gltf, self.bin, att["TRANSLATION"]) if "TRANSLATION" in att else None
        R = G.accessor_array(self.gltf, self.bin, att["ROTATION"]) if "ROTATION" in att else None
        S = G.accessor_array(self.gltf, self.bin, att["SCALE"]) if "SCALE" in att else None
        if T is None and R is None and S is None:
            return "undecodable"                     # meshopt-compressed instance attributes
        n = len(next(a for a in (T, R, S) if a is not None))
        mats = []
        for k in range(n):
            node = {"translation": list(T[k]) if T is not None else [0, 0, 0],
                    "rotation": list(R[k]) if R is not None else [0, 0, 0, 1],
                    "scale": list(S[k]) if S is not None else [1, 1, 1]}
            mats.append(G.local_matrix(node))
        return mats

    def points(self, name, include_children=True):
        """World-space points (m). Exact vertices if decodable, else transformed bbox corners."""
        i = self.index(name)
        if i is None:
            raise KeyError(name)
        pts, exact = [], True
        for j in (self.subtree(i) if include_children else [i]):
            mi = self.nodes[j].get("mesh")
            if mi is None:
                continue
            Mw = self.world[j]
            inst = self._instance_mats(j) or [None]
            if inst == "undecodable":
                inst, exact = [None], False
            v = G.positions(self.gltf, self.bin, mi) if np is not None else None
            if v is None:
                exact = False
                lo, hi = G.mesh_local_bounds(self.gltf, mi)
                v = [[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
                v = np.array(v) if np is not None else v
            for im in inst:
                M = Mw if im is None else _mul(Mw, im)
                if np is not None:
                    A = np.array(M)
                    pts.append(np.asarray(v) @ A[:3, :3].T + A[:3, 3])
                else:
                    pts.extend(G.transform_point(M, p) for p in v)
        if np is not None:
            return (np.concatenate(pts) if pts else np.zeros((0, 3))), exact
        return pts, exact

    def origin(self, name):
        i = self.index(name)
        if i is None:
            raise KeyError(name)
        return [self.world[i][r][3] for r in range(3)]


def _mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


_AX = {"x": 0, "y": 1, "z": 2}


def _centre(model, spec):
    cn = spec.get("centreNode", spec.get("node"))
    if spec.get("centreMode") == "bbox":
        pts, _ = model.points(cn)
        p = pts * 1000.0
        return (p.min(0) + p.max(0)) / 2
    return np.array(model.origin(cn)) * 1000


def _filter(pts, spec, c):
    """Apply the band / rband filters (mm, relative to the centre c)."""
    if "band" in spec:
        bd = spec["band"]
        k = _AX[bd.get("axis", "z")]
        v = pts[:, k] - c[k]
        v = np.abs(v) if bd.get("abs") else v
        pts = pts[(v >= bd.get("min", -1e18)) & (v <= bd.get("max", 1e18))]
    if "rband" in spec:
        rb = spec["rband"]
        a = _AX[rb.get("axis", "z")]
        o = [k for k in range(3) if k != a]
        r = np.sqrt(((pts[:, o] - c[o]) ** 2).sum(1))
        pts = pts[(r >= rb.get("min", 0.0)) & (r <= rb.get("max", 1e18))]
    return pts


def _instance_count(model, name):
    i = model.index(name)
    if i is None:
        raise KeyError(name)
    n = 0
    for j in model.subtree(i):
        if model.nodes[j].get("mesh") is None:
            continue
        ext = model.nodes[j].get("extensions", {}).get("EXT_mesh_gpu_instancing")
        if ext:
            acc = model.gltf["accessors"][next(iter(ext["attributes"].values()))]
            n += acc["count"]
        else:
            n += 1
    return n


# ---- swingarm / linkage / shock measures (MODELING-PLAN 6 S1-S4; DR650SE swingarm_shock package, additive)
def _extra_value(model, node, path):
    """Node extras value at `path` (list of keys); JSON-encoded strings are decoded on the way."""
    i = model.index(node)
    if i is None:
        raise KeyError(node)
    v = model.nodes[i].get("extras", {})
    for k in path:
        if isinstance(v, str) and v[:1] in "{[":
            v = json.loads(v)
        if not isinstance(v, dict) or k not in v:
            raise ValueError(f"{node}: extras has no {'.'.join(path)}")
        v = v[k]
    return float(v)


def _num(model, x):
    """A number, or a sub-measure spec -> its value (mm)."""
    return float(x) if isinstance(x, (int, float)) else measure(model, x)[0]


def _linkage_travel(model, spec):
    """Planar linkage re-solved from the GLB node origins (app x, y; mm): swingarm pivot P / rear axle
    R / shock upper eye A / shock lower eye B / lever-rod pivot C / lever frame pivot D / rod-swingarm
    pivot E (spec["points"]: letter -> node).  The swingarm turns about P; C moves on the circle
    (D, |DC|) and the circle (E', |EC|); B turns with the lever about D.  Returns the vertical axle
    travel (mm) between shock = `free` (top-out) and shock = free - `stroke`."""
    pt = {k: np.array(model.origin(n)[:2]) * 1000.0 for k, n in spec["points"].items()}
    P, R, A, B, C, D, E = (pt[k] for k in "PRABCDE")
    rod, lev = float(np.linalg.norm(C - E)), float(np.linalg.norm(C - D))

    def rot(v, a):
        c, s_ = math.cos(a), math.sin(a)
        return np.array([c * v[0] - s_ * v[1], s_ * v[0] + c * v[1]])

    def pose(phi, c_prev):
        e = P + rot(E - P, phi)
        d = float(np.linalg.norm(e - D))
        if d > rod + lev or d < abs(rod - lev):
            return None
        a = (lev * lev - rod * rod + d * d) / (2 * d)
        h = math.sqrt(max(lev * lev - a * a, 0.0))
        u = (e - D) / d
        m = D + a * u
        cands = [m + h * np.array([-u[1], u[0]]), m - h * np.array([-u[1], u[0]])]
        c = min(cands, key=lambda q: float(np.linalg.norm(q - c_prev)))
        psi = math.atan2(*(c - D)[::-1]) - math.atan2(*(C - D)[::-1])
        b = D + rot(B - D, psi)
        return c, float(np.linalg.norm(A - b)), float((P + rot(R - P, phi))[1] - R[1])

    def walk(sign, target):
        """March phi from the rest pose until the shock length crosses target; linear interpolation."""
        step, phi, c, prev = 1e-4 * sign, 0.0, C, None
        for _ in range(40000):
            r = pose(phi, c)
            if r is None:
                return None
            c, L, t = r
            if prev is not None and (prev[0] - target) * (L - target) <= 0:
                f = (target - prev[0]) / (L - prev[0]) if L != prev[0] else 0.0
                return prev[1] + f * (t - prev[1])
            prev = (L, t)
            phi += step
        return None

    free, stroke = _num(model, spec["free"]), _num(model, spec["stroke"])
    L0 = float(np.linalg.norm(A - B))

    def travel_at(L):
        for sg in (1, -1):            # whichever direction the shock length moves towards L
            r0, r1 = pose(0.0, C), pose(sg * 1e-3, C)
            if r1 is not None and (r1[1] - r0[1]) * (L - L0) > 0:
                return walk(sg, L)
        return None
    t_top, t_bot = travel_at(free), travel_at(free - stroke)
    if t_top is None or t_bot is None:
        raise ValueError("linkage does not reach the requested shock length")
    spec["_spread_mm"] = round(t_top, 3)          # reported: axle travel from rest to top-out
    return abs(t_bot - t_top)


def measure_swingarm(model, spec):
    m = spec["measure"]
    if m == "extra":
        return _extra_value(model, spec["node"], spec["path"]) * float(spec.get("scale", 1.0)), True, 0.0
    if m == "distance_xy":
        a, b = (model.origin(n) for n in spec["nodes"])
        return math.hypot(b[0] - a[0], b[1] - a[1]) * 1000.0, True, 0.0
    if m == "size_along":
        # vertex extent of `node` along the unit vector from axisNodes[0] to axisNodes[1] (origins)
        a, b = (np.array(model.origin(n)) for n in spec["axisNodes"])
        u = (b - a) / np.linalg.norm(b - a)
        pts, exact = model.points(spec["node"], spec.get("children", True))
        s = (pts * 1000.0 - a * 1000.0) @ u                # mm along the axis from axisNodes[0]
        v = {"size": s.max() - s.min(), "min": s.min(), "max": s.max()}[spec.get("stat", "size")]
        return float(v), exact, float(s.max() - s.min())
    if m == "linkage_travel":
        return _linkage_travel(model, spec), True, 0.0
    return None


def _angle_clusters(d, gap_deg=2.0):
    """Split points d (n x 2) into clusters of consecutive polar angle (gap > gap_deg; wrap merged)."""
    ang = np.degrees(np.arctan2(d[:, 1], d[:, 0])) % 360.0
    order = np.argsort(ang)
    a = ang[order]
    cuts = np.where(np.diff(a) > gap_deg)[0] + 1
    groups = np.split(order, cuts)
    if len(groups) > 1 and (a[0] + 360.0 - a[-1]) <= gap_deg:
        groups[0] = np.concatenate([groups[-1], groups[0]])
        groups = groups[:-1]
    return groups


def _local_frame_measure(model, spec):
    """od / id with vertices + centre mapped into spec["frameNode"]'s local frame (rigid world matrix)."""
    fi = model.index(spec["frameNode"])
    if fi is None:
        raise KeyError(spec["frameNode"])
    W = np.array(model.world[fi], dtype=float)
    Rm, t = W[:3, :3], W[:3, 3] * 1000.0
    Rm = Rm / np.linalg.norm(Rm, axis=0)                          # drop any scale: rigid frame
    pts, exact = model.points(spec["node"], spec.get("children", True))
    pts = (pts * 1000.0 - t) @ Rm
    c = (_centre(model, spec) - t) @ Rm
    sel = _filter(pts, spec, c)
    if len(sel) == 0:
        raise ValueError(f"{spec['node']}: no vertices in the band")
    a = _AX[spec.get("axis", "z")]
    o = [k for k in range(3) if k != a]
    r = np.sqrt(((sel[:, o] - c[o]) ** 2).sum(1))
    return float(2 * (r.max() if spec["measure"] == "od" else r.min())), exact, float((pts.max(0) - pts.min(0)).max())


def _sprocket_measure(model, spec):
    """D1 (DR650SE rear wheel, additive): tooth count / pitch diameter of a roller-chain sprocket mesh."""
    pts, exact = model.points(spec["node"], spec.get("children", True))
    pts = pts * 1000.0
    c = _centre(model, spec)
    a = _AX[spec.get("axis", "z")]
    o = [k for k in range(3) if k != a]
    d = pts[:, o] - c[o]
    r = np.sqrt((d ** 2).sum(1))
    size = float((pts.max(0) - pts.min(0)).max())
    if spec["measure"] == "teeth":
        band = float(spec.get("tipBandMm", 0.3))
        return float(len(_angle_clusters(d[r >= r.max() - band], float(spec.get("gapDeg", 2.0))))), exact, size
    r_root = float(r[r > 0.8 * r.max()].min())                     # valley bottom (bore / bolt holes excluded)
    sel = d[(r >= r_root - 0.01) & (r <= r_root + 2.0)]
    cr = []
    for g in _angle_clusters(sel):
        q = np.unique(np.round(sel[g], 5), axis=0)
        if len(q) < 3:
            continue
        A = np.c_[2 * q[:, 0], 2 * q[:, 1], np.ones(len(q))]      # Kasa circle fit
        sol = np.linalg.lstsq(A, (q ** 2).sum(1), rcond=None)[0]
        cr.append(math.hypot(sol[0], sol[1]))
    if not cr:
        raise ValueError(f"{spec['node']}: no tooth valleys found")
    spec["_spread_mm"] = round(2 * (max(cr) - min(cr)), 4)
    return 2 * float(np.mean(cr)), exact, size


# ---- fork / steering measures (MODELING-PLAN 6 F1-F4, G2, G3, C1; DR650SE fork_steering package, additive)
FORK_MEASURES = ("axis_angle", "axis_point_distance", "axis_ground_x", "frame_extent", "frame_chord",
                 "ext_origin_distance", "param")
_PARAMS = {}                                     # set by check_dims: lets a combo term read a param ("param")


def _frame_of(model, node):
    """(R, t): rigid world rotation (columns = local axes) and origin (mm) of a node."""
    i = model.index(node)
    if i is None:
        raise KeyError(node)
    W = np.array(model.world[i], dtype=float)
    Rm = W[:3, :3]
    return Rm / np.linalg.norm(Rm, axis=0), W[:3, 3] * 1000.0


def _axis_of(model, ref):
    """World unit direction of {"node", "how": "frameY" (local axis, default y) | "pca" (principal axis of
    the node's vertices) | "rings" (line through the centroids of the vertex rings in two end slabs, "slabs" =
    [[f0, f1], [f2, f3]] fractions of the extent): a tube's own axis, independent of how its node was placed};
    points up (+Y)."""
    if ref.get("how", "frameY") in ("pca", "rings"):
        pts, _ = model.points(ref["node"], ref.get("children", True))
        p = np.unique(np.round(pts * 1000.0, 4), axis=0)          # seam / normal-split duplicates removed
        q = p - p.mean(0)
        d = np.linalg.eigh(q.T @ q)[1][:, -1]
        if ref["how"] == "rings":
            # centroid of the vertex rings in two end slabs (fractions of the extent along the PCA axis): a
            # revolved surface's rings are full and evenly spaced, so each slab centroid lies on the axis
            # exactly, whatever the vertex density along the part (PCA alone is biased by it)
            t = q @ d
            f = (t - t.min()) / (t.max() - t.min())
            cs = [p[(f >= a) & (f <= b)].mean(0) for a, b in ref.get("slabs", [[0.0, 0.03], [0.97, 1.0]])]
            d = cs[1] - cs[0]
    else:
        d = _frame_of(model, ref["node"])[0][:, _AX[ref.get("axis", "y")]]
    d = d / np.linalg.norm(d)
    return -d if d[1] < 0 else d


def _frame_points(model, spec):
    Rm, t = _frame_of(model, spec["frameNode"])
    pts, exact = model.points(spec["node"], spec.get("children", True))
    return (pts * 1000.0 - t) @ Rm, exact


def measure_fork(model, spec):
    """axis_angle:          degrees between axis "a" and axis "b" (default world +Y = vertical); axes per _axis_of
    axis_point_distance: perpendicular distance (mm) of the origin of "point" from the line through the origin of
                         "axis"["node"] along that axis; "plane": "xy" drops z first (side-view offset)
    axis_ground_x:       x (mm) where the axis line of "axis" meets the plane y = "y" (default 0, ground) minus
                         the x of the origin of "minusNode" (G3 trail: steering-axis ground point - contact point)
    frame_extent:        vertices of "node" in the local frame of "frameNode": "stat" min|max|size|mid along "axis"
    frame_chord:         tessellation chord (mm) of the outermost (or "r") vertex ring about the frame's "axis"
    ext_origin_distance: distance (mm) between the origin of "node" here and of "otherNode" (default the same
                         name) in the GLB "glb" (repo-relative): cross-file joints, e.g. the fork axle vs the
                         front-wheel axle"""
    m = spec["measure"]
    if m == "param":                              # a parameter value in mm (combo term), e.g. a spring solid length
        rec = _PARAMS.get(spec["param"])
        if rec is None:
            raise ValueError(f"param {spec['param']!r} not in tables")
        return float(TOL.to_mm(rec["v"], rec.get("unit", "mm"))), True, 0.0
    if m == "axis_angle":
        a = _axis_of(model, spec["a"])
        b = _axis_of(model, spec["b"]) if spec.get("b") else np.array([0.0, 1.0, 0.0])
        return math.degrees(math.acos(min(1.0, abs(float(a @ b))))), True, 0.0
    if m == "axis_point_distance":
        u = _axis_of(model, spec["axis"])
        o = np.array(model.origin(spec["axis"]["node"])) * 1000.0
        p = np.array(model.origin(spec["point"])) * 1000.0
        if spec.get("plane") == "xy":
            u, o, p = np.array([u[0], u[1], 0.0]), o * [1, 1, 0], p * [1, 1, 0]
            u = u / np.linalg.norm(u)
        d = (p - o) - ((p - o) @ u) * u
        return float(np.linalg.norm(d)), True, 0.0
    if m == "axis_ground_x":
        u = _axis_of(model, spec["axis"])
        o = np.array(model.origin(spec["axis"]["node"])) * 1000.0
        y = float(spec.get("y", 0.0))
        x = o[0] + (y - o[1]) / u[1] * u[0]
        x0 = model.origin(spec["minusNode"])[0] * 1000.0 if spec.get("minusNode") else 0.0
        return float(x - x0), True, 0.0
    if m == "frame_extent":
        p, exact = _frame_points(model, spec)
        k = _AX[spec.get("axis", "y")]
        lo, hi = float(p[:, k].min()), float(p[:, k].max())
        v = {"min": lo, "max": hi, "size": hi - lo, "mid": (lo + hi) / 2.0}[spec.get("stat", "size")]
        return v, exact, float((p.max(0) - p.min(0)).max())
    if m == "frame_chord":
        p, exact = _frame_points(model, spec)
        a = _AX[spec.get("axis", "y")]
        o = [k for k in range(3) if k != a]
        if "band" in spec:
            bd_ = spec["band"]
            q = p[:, _AX[bd_.get("axis", "y")]]
            p = p[(q >= bd_.get("min", -1e18)) & (q <= bd_.get("max", 1e18))]
        d = p[:, o]
        r = np.sqrt((d ** 2).sum(1))
        r0 = float(spec.get("r", r.max()))
        ring = d[np.abs(r - r0) <= spec.get("ringTolMm", 0.02)]
        if len(ring) < 3:
            raise ValueError(f"{spec['node']}: no vertex ring at r = {r0} mm")
        ang = np.unique(np.round(np.degrees(np.arctan2(ring[:, 1], ring[:, 0])) % 360.0, 4))
        g = math.radians(float(np.diff(np.concatenate([ang, [ang[0] + 360.0]])).max()))
        spec["_segments"] = int(len(ang))
        return r0 * (1.0 - math.cos(g / 2.0)), exact, float((p.max(0) - p.min(0)).max())
    if m == "ext_origin_distance":
        path = os.path.join(REPO, spec["glb"])
        if not os.path.isfile(path):
            raise ValueError(f"{spec['glb']} not found")
        other = Model(path)
        a = np.array(model.origin(spec["node"]))
        b = np.array(other.origin(spec.get("otherNode", spec["node"])))
        return float(np.linalg.norm(a - b) * 1000.0), True, 0.0
    return None


def measure_ext(model, spec):
    """Pilot measures (see module doc). Returns (value, exact, part_size_mm) or None if not handled."""
    m = spec["measure"]
    if m in ("extra", "distance_xy", "size_along", "linkage_travel"):
        return measure_swingarm(model, spec)
    if m in FORK_MEASURES:
        return measure_fork(model, spec)
    if m in FM.FRAME_MEASURES:                    # DR650SE frame package (common/frame_measures.py)
        return FM.measure_frame(model, spec, {"mul": _mul, "frame_of": _frame_of, "axis_of": _axis_of,
                                              "Model": Model, "REPO": REPO, "params": _PARAMS})
    if m == "combo":
        tot, ex, size = 0.0, True, 0.0
        for coef, sub in spec["terms"]:
            v, e, sz = measure(model, sub)
            tot += float(coef) * v
            ex, size = ex and e, max(size, sz)
        return tot, ex, size
    if m == "count":
        return float(_instance_count(model, spec["node"])), True, 0.0
    if m == "chord":
        # tessellation chord error (sagitta, mm) of the vertex ring at radius spec["r"] (default: the
        # outermost ring) about `axis` through the centre: r (1 - cos(max angular gap / 2)).
        # od / id read vertex radii, which are exact whatever the facet count; this bounds the surface
        # between the vertices (MODELING-PLAN 6.1 geometric tolerance; review 2026-12-16)
        pts, exact = model.points(spec["node"], spec.get("children", True))
        pts = pts * 1000.0
        c = _centre(model, spec)
        a = _AX[spec.get("axis", "z")]
        o = [k for k in range(3) if k != a]
        d = pts[:, o] - c[o]
        r = np.sqrt((d ** 2).sum(1))
        r0 = float(spec.get("r", r.max()))
        ring = d[np.abs(r - r0) <= spec.get("ringTolMm", 0.02)]
        if len(ring) < 3:
            raise ValueError(f"{spec['node']}: no vertex ring at r = {r0} mm")
        ang = np.unique(np.round(np.degrees(np.arctan2(ring[:, 1], ring[:, 0])) % 360.0, 4))
        gaps = np.diff(np.concatenate([ang, [ang[0] + 360.0]]))
        g = math.radians(float(gaps.max()))
        spec["_segments"] = int(len(ang))
        return r0 * (1.0 - math.cos(g / 2.0)), exact, float((pts.max(0) - pts.min(0)).max())
    if m in ("teeth", "sprocket_pitch_dia"):
        return _sprocket_measure(model, spec)
    if spec.get("frameNode") and m in ("od", "id"):
        return _local_frame_measure(model, spec)
    if m == "pcd":
        i = model.index(spec["node"])
        if i is None:
            raise KeyError(spec["node"])
        mats = model._instance_mats(i)
        if not mats or mats == "undecodable":
            raise ValueError(f"{spec['node']}: no decodable GPU instances")
        c = _centre(model, {**spec, "node": spec.get("centreNode", spec["node"])})
        a = _AX[spec.get("axis", "z")]
        o = [k for k in range(3) if k != a]
        Mw = model.world[i]
        r = []
        for im in mats:
            M = _mul(Mw, im)
            p = np.array([M[0][3], M[1][3], M[2][3]]) * 1000
            r.append(float(np.sqrt(((p[o] - c[o]) ** 2).sum())))
        spec["_spread_mm"] = round(2 * (max(r) - min(r)), 4)
        return 2 * sum(r) / len(r), True, 0.0
    if m in ("gap", "mid_x", "mid_y", "mid_z") or "band" in spec or "rband" in spec:
        pts, exact = model.points(spec["node"], spec.get("children", True))
        pts = pts * 1000.0
        c = _centre(model, spec)
        sel = _filter(pts, spec, c)
        if len(sel) == 0:
            raise ValueError(f"{spec['node']}: no vertices in the band")
        size = float((pts.max(0) - pts.min(0)).max())
        if m == "gap":
            k = _AX[spec.get("axis", "z")]
            v = sel[:, k] - c[k]
            return float(v[v > 0].min() - v[v < 0].max()), exact, size
        if m.startswith("mid_"):
            k = _AX[m[-1]]
            return float((sel[:, k].min() + sel[:, k].max()) / 2), exact, size
        if m in ("od", "id"):
            a = _AX[spec.get("axis", "z")]
            o = [k for k in range(3) if k != a]
            r = np.sqrt(((sel[:, o] - c[o]) ** 2).sum(1))
            return float(2 * (r.max() if m == "od" else r.min())), exact, size
        k = _AX[m[-1]]
        lo, hi = sel.min(0), sel.max(0)
        return float({"size": hi[k] - lo[k], "min": lo[k], "max": hi[k]}[m[:-2]]), exact, size
    if m in ("od", "id") and spec.get("centreNode"):
        pts, exact = model.points(spec["node"], spec.get("children", True))
        pts = pts * 1000.0
        c = _centre(model, spec)
        a = _AX[spec.get("axis", "z")]
        o = [k for k in range(3) if k != a]
        r = np.sqrt(((pts[:, o] - c[o]) ** 2).sum(1))
        return float(2 * (r.max() if m == "od" else r.min())), exact, float((pts.max(0) - pts.min(0)).max())
    return None


def measure(model, spec):
    """Measure in millimetres. Returns (value_mm, exact, part_size_mm)."""
    ext = measure_ext(model, spec)
    if ext is not None:
        return ext
    m = spec["measure"]
    if m.startswith("distance"):
        a, b = (model.origin(n) for n in spec["nodes"])
        d = [(b[k] - a[k]) * 1000 for k in range(3)]
        val = {"distance_x": d[0], "distance_y": d[1], "distance_z": d[2],
               "distance": math.sqrt(sum(x * x for x in d))}[m]
        return abs(val) if spec.get("abs", True) else val, True, abs(val)
    if m.startswith("origin_"):
        o = model.origin(spec["node"])
        return o[_AX[m[-1]]] * 1000, True, 0
    pts, exact = model.points(spec["node"], spec.get("children", True))
    if np is None:
        raise RuntimeError("numpy needed for geometric measures")
    pts = pts * 1000.0
    if len(pts) == 0:
        raise ValueError(f"{spec['node']}: no geometry")
    lo, hi = pts.min(0), pts.max(0)
    size = float((hi - lo).max())
    if m in ("od", "id"):
        a = _AX[spec.get("axis", "z")]
        c = np.array(model.origin(spec["node"])) * 1000 if spec.get("centre", "origin") == "origin" else (lo + hi) / 2
        others = [k for k in range(3) if k != a]
        r = np.sqrt(((pts[:, others] - c[others]) ** 2).sum(1))
        return float(2 * (r.max() if m == "od" else r.min())), exact, size
    k = _AX[m[-1]]
    if m.startswith("size_"):
        return float(hi[k] - lo[k]), exact, size
    if m.startswith("min_"):
        return float(lo[k]), exact, size
    if m.startswith("max_"):
        return float(hi[k]), exact, size
    raise ValueError(f"unknown measure {m}")


# ------------------------------------------------------------------ checks
# bound nodes that a partial GLB leaves to another package's GLB (checks file "externalNodes": {node: glb}),
# e.g. the front brake-hose clamp (537A-15/16) bound by the front-wheel catalogue rows but built by fork_steering
_EXTERNAL = set()


def check_names(rep, model, bound, allow):
    names = [n.get("name", "") for n in model.nodes]
    bad = [n for n in names if not NAME_RE.match(n)]
    dup = sorted({n for n in names if names.count(n) > 1})
    rep.add("G8.names", "fail" if bad or dup else "pass",
            {"invalid": bad, "duplicates": dup, "nodes": len(names)} if bad or dup else f"{len(names)} nodes")
    if bound is None:
        rep.add("G8.node_set", "skip", "no catalogue/bindings: GLB node set not checked against bindings")
        return
    rig = {n.get("name") for n in model.nodes if "rig" in n.get("extras", {})}
    folded = {c for n in model.nodes for c in n.get("extras", {}).get("instances", [])}
    unbound = sorted(set(names) - set(bound) - set(allow) - rig)
    missing = sorted(set(bound) - set(names) - folded - _EXTERNAL)
    st = "fail" if unbound or missing else "pass"
    rep.add("G8.node_set", st, {"unbound_not_allowlisted": unbound, "bound_but_missing": missing} if st == "fail"
            else f"{len(bound)} bound + {len(rig)} rig + {len(set(allow))} allowlisted")


def _bindings(catalog, bindings_file, assemblies=None):
    over = {}
    if bindings_file and os.path.isfile(bindings_file):
        data = json.load(open(bindings_file))
        over = data.get("bindings", data) if isinstance(data, dict) else {}
        if isinstance(over, dict) and isinstance(over.get("items"), dict):          # bindings/<bike>.json shape
            over = {k: v.get("binding") for k, v in over["items"].items() if isinstance(v, dict) and v.get("binding")}
    items = []
    for a in catalog.get("assemblies", []):
        if assemblies and a.get("id") not in assemblies:
            continue
        for it in a.get("items", []):
            b = over.get(it["id"], it.get("binding"))
            items.append((it, b))
    return items


def check_catalog(rep, catalog, bindings_file, model, schema_path, assemblies=None):
    if catalog is None:
        rep.add("G9.coverage", "skip", "no catalogue file")
        return None, []
    if os.path.isfile(schema_path):
        try:
            import jsonschema
            errs = list(jsonschema.Draft202012Validator(json.load(open(schema_path))).iter_errors(catalog))
            rep.add("CAT.schema", "fail" if errs else "pass",
                    [f"{'/'.join(map(str, e.absolute_path))}: {e.message[:160]}" for e in errs[:20]] if errs else None)
        except ImportError:
            rep.add("CAT.schema", "skip", "jsonschema not installed (run setup.sh)")
    items = _bindings(catalog, bindings_file, assemblies)
    no_status = [it["id"] for it, b in items if not b or "modelled" not in b]
    no_reason = [it["id"] for it, b in items if b and b.get("modelled") == "not-modelled" and not b.get("reason")]
    bound, count_err, missing_nodes = [], [], []
    names = ({n.get("name") for n in model.nodes} | _EXTERNAL) if model else set()
    folded = {c for n in model.nodes for c in n.get("extras", {}).get("instances", [])} if model else set()
    for it, b in items:
        if not b or b.get("modelled") not in ("full", "simplified", "hidden"):
            for nid in (b or {}).get("nodes", []):
                bound.append(nid)
            continue
        nodes = list(b.get("nodes", []))
        bound += nodes + ([b["parentNode"]] if b.get("parentNode") else [])
        if b.get("instancing"):
            bound.append(b["instancing"]["mesh"])
        n = b["instancing"]["count"] if b.get("instancing") else len(nodes)
        want = (it.get("qty") or 0) * it.get("setSize", 1)
        set_only = b.get("parentNode") and not nodes and not b.get("instancing")   # SET/ASSY -> parent node
        if it.get("qty") is not None and n != want and not b.get("qtyNote") and not set_only:
            count_err.append(f"{it['id']}: {n} nodes vs qty x setSize {want}")
        if model:
            missing_nodes += [f"{it['id']}:{x}" for x in nodes if x not in names and x not in folded]
    total = len(items)
    st = "fail" if no_status or no_reason or count_err or missing_nodes else "pass"
    rep.add("G9.coverage", st, {
        "items": total, "without_status": len(no_status), "without_status_sample": no_status[:15],
        "not_modelled_without_reason": no_reason[:15], "count_mismatch": count_err[:15],
        "bound_nodes_missing_in_glb": missing_nodes[:15]})
    return bound, items


def check_sides(rep, model):
    if model is None:
        return
    bad, n = [], 0
    for node in model.nodes:
        side = node.get("extras", {}).get("side")
        if side not in ("L", "R"):
            continue
        n += 1
        try:
            pts, _ = model.points(node["name"])
            zc = float((pts[:, 2].min() + pts[:, 2].max()) / 2) if np is not None and len(pts) else model.origin(node["name"])[2]
        except (KeyError, ValueError):
            zc = model.origin(node["name"])[2]
        if (side == "L" and zc >= 0) or (side == "R" and zc <= 0):
            bad.append(f"{node['name']}: side {side} but centre z = {zc:+.4f} m")
    rep.add("G6.sides", "skip" if n == 0 else ("fail" if bad else "pass"),
            bad or (f"{n} sided nodes on the correct side" if n else "no nodes with extras.side"))


# node-name prefix -> layout.side.* keys (first present wins).  G6 above only compares a node's own
# extras.side with its geometry; both come from the same build script, so a generator that puts a
# part on the wrong side AND tags it that way passes.  This compares the side with the bike's
# parameter tables (MODELING-PLAN 6.2 G6: "as per layout.side.*"; review 2026-12-16).
LAYOUT_NODES = [
    (("disc_front", "disc_bolts_front", "hub_cover_front"), ("layout.side.disc_front",)),
    (("caliper_front", "brake_pads_front"), ("layout.side.caliper_front", "layout.side.disc_front")),
    # fork_steering: the hose clamp on the caliper-side boot guide and the hose guide on the lower bracket
    (("brake_hose_clamp_front", "brake_hose_guide_lower"), ("layout.side.caliper_front", "layout.side.disc_front")),
    (("disc_rear", "disc_bolts_rear"), ("layout.side.disc_rear",)),
    (("caliper_rear",), ("layout.side.caliper_rear", "layout.side.disc_rear")),
    (("chain", "sprocket"), ("layout.side.chain",)),
    (("muffler", "exhaust", "silencer"), ("layout.side.exhaust",)),
    (("brake_pedal",), ("layout.side.brake_pedal",)),
    (("side_stand",), ("layout.side.sidestand",)),          # frame package (407A)
    (("shift_lever", "shift_pedal", "gearshift"), ("layout.side.shift_lever", "layout.side.shift_pedal")),
]


def check_layout(rep, model, params):
    if model is None or not params:
        return
    bad, n = [], 0
    for node in model.nodes:
        name, side = node.get("name", ""), node.get("extras", {}).get("side")
        if side not in ("L", "R"):
            continue
        if node.get("extras", {}).get("lod") == "internal":
            continue                             # layout.side.* = exterior parts (exhaust_valve_1 / the cam-chain
            #                                      sprocket washer are positions inside the engine, not the pipe / drive chain)
        for prefixes, keys in LAYOUT_NODES:
            if not name.startswith(prefixes):
                continue
            want = next((str(params[k]["v"]) for k in keys if k in params), None)
            if want in ("L", "R"):
                n += 1
                if side != want:
                    bad.append(f"{name}: side {side}, params {keys[0]} = {want}")
            break
    rep.add("G6.layout", "skip" if n == 0 else ("fail" if bad else "pass"),
            bad or (f"{n} nodes agree with layout.side.*" if n else "no node maps to a layout.side.* key"))


def check_mesh_orientation(rep, model):
    """M1: every mesh encloses a positive signed volume (outward winding).  A negative or ~zero volume
    means inside-out or missing faces - e.g. a CAD face BRepMesh could not triangulate (the pilot's
    inner tube lost its outer torus face this way; review 2026-12-16).  Open meshes (flat plates,
    the tyre's tread blocks) still give a positive volume about their centroid if wound outward."""
    if model is None or np is None:
        return
    bad, n = [], 0
    for mi, mesh in enumerate(model.gltf.get("meshes", [])):
        vol = 0.0
        ok = True
        for prim in mesh["primitives"]:
            P = G.accessor_array(model.gltf, model.bin, prim["attributes"]["POSITION"])
            I = G.accessor_array(model.gltf, model.bin, prim["indices"]) if "indices" in prim else None
            if P is None or ("indices" in prim and I is None) or prim.get("mode", 4) != 4:
                ok = False
                break
            idx = I.astype(np.int64).reshape(-1, 3) if I is not None else np.arange(len(P)).reshape(-1, 3)
            P = P - P.mean(0)
            a, b, c = P[idx[:, 0]], P[idx[:, 1]], P[idx[:, 2]]
            vol += float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6.0)
        if not ok:
            continue
        n += 1
        if vol <= 0:
            bad.append(f"{mesh.get('name', mi)}: signed volume {vol * 1e9:.0f} mm3")
    rep.add("M1.orientation", "skip" if n == 0 else ("fail" if bad else "pass"),
            bad or f"{n} meshes wound outward")


def check_ground(rep, model):
    if model is None or np is None:
        return
    lows = []
    for node in model.nodes:
        if node.get("mesh") is None:
            continue
        pts, _ = model.points(node["name"], include_children=False)
        if len(pts):
            lows.append((float(pts[:, 1].min()), node["name"]))
    if not lows:
        rep.add("G10.ground", "skip", "no meshes")
        return
    y, name = min(lows)
    rep.add("G10.ground", "pass" if y >= -0.0005 else "fail", f"lowest point {y * 1000:.2f} mm ({name})")


def check_params(rep, params):
    if not params:
        rep.add("P1.params", "skip", "no parameter tables")
        return
    errs, unverified = [], []
    for k, r in params.items():
        if k.startswith("_"):
            continue
        if r.get("tag") not in PROVENANCE_TAGS:
            errs.append(f"{k}: tag {r.get('tag')!r}")
        elif r["tag"] == "estimated" and r.get("tol") is None:
            errs.append(f"{k}: estimated without tol")
        if not (r.get("src") or r.get("source")):
            errs.append(f"{k}: no src")
        if r.get("verified") is False:
            unverified.append(k)
    if params.get("_errors"):
        errs += params["_errors"]
    rep.add("P1.params", "fail" if errs else ("warn" if unverified else "pass"),
            {"records": len(params), "errors": errs[:30], "verified_false": unverified[:30]})


def check_dims(rep, model, raw, checks, params, catalog_qty=None):
    if not checks:
        rep.add("DIM", "skip", "no checks file")
        return
    _PARAMS.clear()
    _PARAMS.update(params or {})
    for spec in checks.get("dims", []):
        cid = spec.get("id", f"DIM.{spec.get('node')}.{spec['measure']}")
        if spec.get("catalogQty"):
            q = (catalog_qty or {}).get(spec["catalogQty"])
            rec = {"v": q, "unit": "count", "tag": "oem-manual", "src": f"catalogue qty x setSize of {spec['catalogQty']}"} \
                if q is not None else None
        else:
            rec = spec["param"] if isinstance(spec.get("param"), dict) else params.get(spec.get("param"))
        if rec is None:
            rep.add(cid, "skip", f"param {spec.get('param')!r} not in tables")
            continue
        if spec.get("field"):                       # structured record, e.g. wheel.front.bearing {d, D, B}
            if not isinstance(rec.get("v"), dict) or spec["field"] not in rec["v"]:
                rep.add(cid, "fail", f"param {spec.get('param')!r} has no field {spec['field']!r}")
                continue
            rec = {**rec, "v": rec["v"][spec["field"]]}
        src_model = raw or model
        try:
            val, exact, size = measure(src_model, spec)
        except KeyError as e:
            rep.add(cid, "fail", f"node {e} not in GLB")
            continue
        except ValueError as e:
            rep.add(cid, "fail", f"measure failed: {e}")
            continue
        if spec.get("minMm") is not None:           # one-sided floor (X1 clearances, additive 2026-12-17)
            lo = float(spec["minMm"])
            rep.add(cid, "pass" if float(val) >= lo - 1e-9 else "fail", spec.get("note"), measured_mm=round(float(val), 3),
                    expected_mm=f">= {lo:g}", delta_mm=round(float(val) - lo, 3), threshold_mm=0.0, tag=rec.get("tag"),
                    exact=exact, param=spec.get("param") if isinstance(spec.get("param"), str) else "inline")
            continue
        if rec.get("unit") in ("count", "pcs", "spokes", "teeth"):
            want = int(round(float(rec["v"])))
            st = "pass" if int(round(val)) == want else "fail"
            rep.add(cid, st, None, measured_mm=int(round(val)), expected_mm=want, delta_mm=int(round(val)) - want,
                    threshold_mm=0, tag=rec.get("tag"), exact=exact, unit="count",
                    param=spec.get("param") if isinstance(spec.get("param"), str) else
                    (f"catalogQty:{spec['catalogQty']}" if spec.get("catalogQty") else "inline"),
                    **({"verified": False} if rec.get("verified") is False else {}))
            continue
        if rec.get("unit") in ("ratio", "cm3"):    # ratio / volume (E1 compression ratio, chamber leak; review dr-m2-review)
            want, thr = float(rec["v"]), float(spec.get("threshold", rec.get("tol") or 0.01))
            dv = float(val) - want
            rep.add(cid, "pass" if abs(dv) <= thr + 1e-9 else "fail", spec.get("note"), measured_mm=round(float(val), 4),
                    expected_mm=want, delta_mm=round(dv, 4), threshold_mm=thr, tag=rec.get("tag"), exact=exact,
                    unit=rec["unit"], param=spec.get("param") if isinstance(spec.get("param"), str) else "inline")
            continue
        if rec.get("unit") == "deg" or spec.get("thresholdDeg") is not None:
            # angles (G2 caster, F4 parallelism): degrees, threshold thresholdDeg (an estimated param keeps
            # max(thresholdDeg, its tol)); reported in the *_mm fields with unit "deg"
            want = float(rec["v"])
            thr = float(spec.get("thresholdDeg", rec.get("tol") or 0.1))
            if rec.get("tag") == "estimated" and rec.get("tol") is not None:
                thr = max(thr, float(rec["tol"]))
            dv = float(val) - want
            rep.add(cid, "pass" if abs(dv) <= thr + 1e-9 else "fail", None, measured_mm=round(float(val), 5),
                    expected_mm=want, delta_mm=round(dv, 5), threshold_mm=thr, tag=rec.get("tag"), exact=exact,
                    unit="deg", param=spec.get("param") if isinstance(spec.get("param"), str) else "inline")
            continue
        comp = None
        if isinstance(rec["v"], list):
            if "component" not in spec:
                rep.add(cid, "fail", "vector param needs `component` (x|y|z)")
                continue
            comp = _AX[spec["component"]]
        try:
            r = TOL.check(val, rec, part_size_mm=size, vehicle_level=spec.get("vehicleLevel", False),
                          geom_tol_mm=spec.get("geomTolMm"), component=comp)
        except ValueError as e:
            rep.add(cid, "fail", str(e))
            continue
        if spec.get("thresholdMm") is not None:
            thr = float(spec["thresholdMm"])
            if rec.get("tag") == "estimated":
                thr = max(thr, TOL.source_tol(rec, component=comp))
            r["threshold"] = thr
            r["pass"] = abs(r["delta"]) <= thr + 1e-9
        st = "pass" if r["pass"] else "fail"
        if st == "pass" and not exact:
            st = "warn"   # bbox-corner approximation on a compressed file: not a real pass
        extra = {"spread_mm": spec.pop("_spread_mm")} if "_spread_mm" in spec else {}
        if "_info" in spec:                       # measure-specific detail (common/frame_measures.py)
            extra["info"] = spec.pop("_info")
        if rec.get("verified") is False:
            extra["verified"] = False
        rep.add(cid, st, None, measured_mm=r["measured"], expected_mm=r["expected"], delta_mm=r["delta"],
                threshold_mm=r["threshold"], tag=r["tag"], exact=exact, **extra,
                param=spec.get("param") if isinstance(spec.get("param"), str) else "inline",
                source="raw" if src_model is raw else "glb")


# ------------------------------------------------------------------ main
def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bike", required=True)
    ap.add_argument("--glb")
    ap.add_argument("--raw")
    ap.add_argument("--catalog")
    ap.add_argument("--bindings")
    ap.add_argument("--params")
    ap.add_argument("--checks")
    ap.add_argument("--report")
    ap.add_argument("--assemblies", help="comma-separated assembly ids: catalogue checks limited to these")
    a = ap.parse_args(argv)
    b = a.bike
    glb = a.glb or os.path.join(REPO, "public", "models", f"{b}.glb")
    raw = a.raw or os.path.join(REPO, "build", f"{b}.raw.glb")
    catf = a.catalog or os.path.join(REPO, "src", "data", "catalog", f"{b}.catalog.json")
    bindf = a.bindings or os.path.join(HERE, "bindings", f"{b}.json")
    checkf = a.checks or os.path.join(HERE, "checks", f"{b}.json")
    repf = a.report or os.path.join(REPO, "build", "reports", f"{b}.json")
    schema = os.path.join(REPO, "src", "data", "catalog", "catalog.schema.json")

    rep = Report(b)
    model = Model(glb) if os.path.isfile(glb) else None
    rawm = Model(raw) if os.path.isfile(raw) else None
    if model is None:
        rep.add("GLB", "skip", f"{os.path.relpath(glb, REPO)} not found")
    if model is not None and rawm is None and model.compressed:
        rep.add("GLB.raw", "warn", "no raw GLB: geometric measures use accessor bounds (approximate)")
    catalog = json.load(open(catf)) if os.path.isfile(catf) else None
    params = PR.load(b, a.params)
    checks = json.load(open(checkf)) if os.path.isfile(checkf) else None

    asm = a.assemblies.split(",") if a.assemblies else (checks or {}).get("assemblies")
    _EXTERNAL.clear()
    ext_names = {}
    for n_, g_ in ((checks or {}).get("externalNodes") or {}).items():
        if g_ not in ext_names and os.path.isfile(os.path.join(REPO, g_)):
            ns_ = Model(os.path.join(REPO, g_)).nodes
            ext_names[g_] = ({x.get("name") for x in ns_} |                 # + GPU instances folded into a node
                             {c for x in ns_ for c in x.get("extras", {}).get("instances", [])})
        if n_ in ext_names.get(g_, ()):
            _EXTERNAL.add(n_)                    # only if that GLB really carries the node
    bound, _ = check_catalog(rep, catalog, bindf, model, schema, asm)
    if model is not None:
        allow = (catalog or {}).get("nodeAllowlist", []) + (checks or {}).get("allowlist", [])
        check_names(rep, model, bound, allow)
        geo = rawm or model                      # geometry checks prefer the uncompressed export
        check_sides(rep, geo)
        check_layout(rep, geo, params)
        check_mesh_orientation(rep, rawm)
        check_ground(rep, geo)
    check_params(rep, params)
    if model is not None or rawm is not None:
        cq = {it["id"]: (it.get("qty") or 0) * it.get("setSize", 1)
              for x in (catalog or {}).get("assemblies", []) for it in x.get("items", []) if it.get("qty") is not None}
        check_dims(rep, model, rawm, checks, params, cq)

    out = {"bike": b, "generated": datetime.datetime.now().isoformat(timespec="seconds"),
           "inputs": {k: (os.path.relpath(v, REPO) if v and os.path.exists(v) else None)
                      for k, v in (("glb", glb), ("raw", raw), ("catalog", catf), ("bindings", bindf),
                                   ("checks", checkf), ("params", a.params or PR.params_dir(b)))},
           "summary": rep.summary(), "checks": rep.checks}
    os.makedirs(os.path.dirname(repf), exist_ok=True)
    with open(repf, "w") as f:
        json.dump(out, f, indent=1, default=str)
    s = out["summary"]
    for c in rep.checks:
        d = c.get("detail")
        extra = (f" {c['measured_mm']} vs {c['expected_mm']} {c.get('unit') or 'mm'} (|d| {abs(c['delta_mm'])} <= {c['threshold_mm']}, {c['tag']})"
                 if "measured_mm" in c else (f" {d}" if isinstance(d, str) else ""))
        print(f"[validate] {c['status'].upper():4s} {c['id']}{extra}")
    print(f"[validate] {b}: {s['pass']} pass, {s['fail']} fail, {s['warn']} warn, {s['skip']} skip -> {os.path.relpath(repf, REPO)}")
    return 1 if s["fail"] else 0


if __name__ == "__main__":
    sys.exit(main())
