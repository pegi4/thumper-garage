"""Frame-package measures for validate.py (DR650SE frame, MODELING-PLAN 6 FR1-FR3, G7; additive).

Hooked from validate.measure_ext for the measure names in FRAME_MEASURES.  Every function returns
(value_mm_or_deg, exact, part_size_mm) like the other measures; extra information for the report goes
into spec["_info"] (validate.check_dims copies it into the check row).

    thread_protrusion  FR1: for every bolt instance of "bolt" (node or list), the nut instance of "nut"
                       (node or list) on its axis (centroid within 1 mm of the bolt's PCA axis, inside its
                       length) -> protrusion = bolt tip - nut outer face along the axis (mm).  "stat"
                       min | max over the pairs; "pairs" (optional) = required number of pairs.
    bore_axis          FR2: least-squares cylinder fit to the vertices of "node" lying on the bore radii "r"
                       (list, mm, +- "ringTolMm") inside "band" {"min","max"} along the local +Y of
                       "axisNode" (default rig_steer); "stat": "offset" = largest distance (mm) of the fitted
                       axis from the axisNode axis over the selected span, "angle" = angle between them (deg).
    penetration        FR3: largest interpenetration depth (mm) over node pairs (a, b), both ways (vertices
                       and dense surface samples of one inside the closed mesh of the other), minus the pair's declared contact
                       allowance.  "nodes": names in this GLB ("*" = every mesh node); pairs are a x b with
                       b from "otherNodes" (names or "*") of "otherGlb" (repo-relative; default this GLB),
                       or every unordered pair of "nodes" with "pairwise": true.  "exclude" / "otherExclude"
                       drop nodes; "allow": {node: mm} declares contact depth for pairs involving the node
                       (thread engagement of a bolt in a tapped hole / nut: (d - minor d) / 2 + chord).  Inside test: nearest dense surface sample + its face normal (KD-tree),
                       confirmed by a ray-parity test; depth = exact distance to the nearest triangle among
                       those of the 48 nearest samples (sample spacing "spacingMm", default 1.0;
                       depths <= "epsMm", default 0.05, count as contact).
    json_value         a number in a JSON report ("file", repo-relative; "path" list of keys), x "scale"
                       (G7: the side-view overlay residual written by blender/frame_overlay.py).
    lowest_span        G5: the "axis" (default x) interval spanned by the vertices of "node" lying within
                       "tolYmm" (default 0.5) of its lowest point (a straight cradle bottom has no single
                       lowest point); returns the param's component clamped into that interval, so |d| is
                       the distance of the reference point from the lowest span (0 = inside).  World mm.
"""
import json
import math
import os

import numpy as np

from common import glb as G

FRAME_MEASURES = ("thread_protrusion", "bore_axis", "penetration", "json_value", "lowest_span")


# ------------------------------------------------------------------ helpers
def _names(x):
    return [x] if isinstance(x, str) else list(x)


def _node_meshes(model, name, mul):
    """[(world 4x4 ndarray, mesh index, node index)] for the node's subtree, GPU instances expanded."""
    i = model.index(name)
    if i is None:
        raise KeyError(name)
    out = []
    for j in model.subtree(i):
        mi = model.nodes[j].get("mesh")
        if mi is None:
            continue
        inst = model._instance_mats(j) or [None]
        if inst == "undecodable":
            raise ValueError(f"{name}: compressed GPU instances (use the raw export)")
        for im in inst:
            out.append((np.array(model.world[j] if im is None else mul(model.world[j], im), dtype=float), mi, j))
    return out


def _instance_sets(model, names, mul):
    """One vertex array (world mm) per mesh instance of the named nodes."""
    sets = []
    for n in _names(names):
        for M, mi, _ in _node_meshes(model, n, mul):
            v = G.positions(model.gltf, model.bin, mi)
            if v is None:
                raise ValueError(f"{n}: compressed positions (use the raw export)")
            sets.append((np.asarray(v, dtype=float) @ M[:3, :3].T + M[:3, 3]) * 1000.0)
    return sets


def _tris(model, names, mul):
    """(V [n,3] mm, F [m,3]) of the named nodes in world space (all primitives, instances expanded)."""
    Vs, Fs, off = [], [], 0
    for n in names:
        for M, mi, _ in _node_meshes(model, n, mul):
            for prim in model.gltf["meshes"][mi]["primitives"]:
                if prim.get("mode", 4) != 4:
                    continue
                P = G.accessor_array(model.gltf, model.bin, prim["attributes"]["POSITION"])
                if P is None:
                    raise ValueError(f"{n}: compressed positions (use the raw export)")
                I = G.accessor_array(model.gltf, model.bin, prim["indices"]) if "indices" in prim \
                    else np.arange(len(P))
                if I is None:
                    raise ValueError(f"{n}: compressed indices (use the raw export)")
                V = (np.asarray(P, dtype=float) @ M[:3, :3].T + M[:3, 3]) * 1000.0
                F = np.asarray(I, dtype=np.int64).reshape(-1, 3)
                if np.linalg.det(M[:3, :3]) < 0:
                    F = F[:, ::-1]
                Vs.append(V)
                Fs.append(F + off)
                off += len(V)
    if not Vs:
        return np.zeros((0, 3)), np.zeros((0, 3), dtype=np.int64)
    return np.concatenate(Vs), np.concatenate(Fs)


def _mesh_nodes(model):
    return [n.get("name") for n in model.nodes if n.get("mesh") is not None]


# ------------------------------------------------------------------ FR1
def _thread_protrusion(model, spec, H):
    bolts = _instance_sets(model, spec["bolt"], H["mul"])
    nuts = _instance_sets(model, spec["nut"], H["mul"])
    nut_c = [N.mean(0) for N in nuts]
    vals, unmatched = [], 0
    for B in bolts:
        q = np.unique(np.round(B, 4), axis=0)
        c = q.mean(0)
        d = np.linalg.eigh((q - c).T @ (q - c))[1][:, -1]
        t = (q - c) @ d
        half = (t.max() - t.min()) / 2.0
        c = c + d * (t.max() + t.min()) / 2.0              # mid-length point (the head biases the centroid)
        best = None
        for N, cn in zip(nuts, nut_c):
            w = cn - c
            along = float(w @ d)
            if np.linalg.norm(w - along * d) > 1.0 or abs(along) > half + 5.0:
                continue
            u = d if along > 0 else -d
            p = float((q @ u).max() - (N @ u).max())
            if best is None or abs(along) > abs(best[1]):
                best = (p, along)
        if best is None:
            unmatched += 1
        else:
            vals.append(best[0])
    if not vals:
        raise ValueError(f"{spec['bolt']}: no bolt / nut pair found")
    if spec.get("pairs") is not None and len(vals) != int(spec["pairs"]):
        raise ValueError(f"{spec['bolt']}: {len(vals)} bolt / nut pairs, expected {spec['pairs']}")
    spec["_spread_mm"] = round(max(vals) - min(vals), 4)
    spec["_info"] = {"pairs": len(vals), "unmatched_bolts": unmatched, "values_mm": [round(v, 3) for v in vals]}
    v = min(vals) if spec.get("stat", "min") == "min" else max(vals)
    return float(v), True, 0.0


# ------------------------------------------------------------------ FR2
def _bore_axis(model, spec, H):
    from scipy.optimize import least_squares
    Rm, t0 = H["frame_of"](model, spec.get("axisNode", "rig_steer"))
    pts, exact = model.points(spec["node"], spec.get("children", True))
    p = np.unique(np.round((pts * 1000.0 - t0) @ Rm, 4), axis=0)      # local frame: axis = +Y
    bd = spec.get("band", {})
    p = p[(p[:, 1] >= bd.get("min", -1e18)) & (p[:, 1] <= bd.get("max", 1e18))]
    rr = np.hypot(p[:, 0], p[:, 2])
    radii = np.array(spec["r"] if isinstance(spec["r"], list) else [spec["r"]], dtype=float)
    tol = float(spec.get("ringTolMm", 0.1))
    k = np.argmin(np.abs(rr[:, None] - radii[None, :]), axis=1)
    sel = np.abs(rr - radii[k]) <= tol
    p, k = p[sel], k[sel]
    if len(p) < 12:
        raise ValueError(f"{spec['node']}: {len(p)} vertices on the bore radii {radii.tolist()}")

    def res(x):
        o = np.array([x[0], 0.0, x[1]])
        d = np.array([x[2], 1.0, x[3]])
        d = d / np.linalg.norm(d)
        w = p - o
        dist = np.linalg.norm(w - np.outer(w @ d, d), axis=1)
        return dist - (radii[k] + x[4:][k])

    sol = least_squares(res, np.zeros(4 + len(radii)))
    x = sol.x
    y0, y1 = float(p[:, 1].min()), float(p[:, 1].max())
    off = max(math.hypot(x[0] + x[2] * y, x[1] + x[3] * y) for y in (y0, y1))
    ang = math.degrees(math.atan(math.hypot(x[2], x[3])))
    spec["_info"] = {"vertices": int(len(p)), "span_mm": [round(y0, 2), round(y1, 2)],
                     "fit_rms_mm": round(float(np.sqrt(np.mean(sol.fun ** 2))), 4),
                     "radius_fit_mm": [round(float(r + dr), 4) for r, dr in zip(radii, x[4:])],
                     "offset_mm": round(off, 4), "angle_deg": round(ang, 5)}
    return (off if spec.get("stat", "offset") == "offset" else ang), exact, float(y1 - y0)


# ------------------------------------------------------------------ FR3
def _samples(V, F, spacing, seed=7):
    """Dense surface samples (mm) + unit face normals: every vertex, every face centroid and
    ceil(area / spacing^2) random points per face."""
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    n = np.cross(b - a, c - a)
    area2 = np.linalg.norm(n, axis=1)
    ok = area2 > 1e-12
    a, b, c, n, area2 = a[ok], b[ok], c[ok], n[ok], area2[ok]
    n = n / area2[:, None]
    cnt = np.ceil(0.5 * area2 / spacing ** 2).astype(np.int64)
    cnt = np.minimum(cnt, 4000)
    idx = np.repeat(np.arange(len(a)), cnt)
    rng = np.random.default_rng(seed)
    r1, r2 = rng.random(len(idx)), rng.random(len(idx))
    s = np.sqrt(r1)
    P = (1 - s)[:, None] * a[idx] + (s * (1 - r2))[:, None] * b[idx] + (s * r2)[:, None] * c[idx]
    cen = (a + b + c) / 3.0
    ar = np.arange(len(a))
    pts = np.concatenate([P, cen, a, b, c])
    nrm = np.concatenate([n[idx], n, n, n, n])
    tid = np.concatenate([idx, ar, ar, ar, ar])
    return pts, nrm, (a, b, c), tid


def _point_tri_dist(p, a, b, c):
    """Exact distance from point p to each triangle (a, b, c) [k, 3] (Ericson, closest point on triangle)."""
    ab, ac, ap = b - a, c - a, p - a
    d1, d2 = np.einsum("ij,ij->i", ab, ap), np.einsum("ij,ij->i", ac, ap)
    bp = p - b
    d3, d4 = np.einsum("ij,ij->i", ab, bp), np.einsum("ij,ij->i", ac, bp)
    cp = p - c
    d5, d6 = np.einsum("ij,ij->i", ab, cp), np.einsum("ij,ij->i", ac, cp)
    va, vb, vc = d3 * d6 - d5 * d4, d5 * d2 - d1 * d6, d1 * d4 - d3 * d2
    den = va + vb + vc
    den = np.where(np.abs(den) < 1e-18, 1e-18, den)
    v, w = vb / den, vc / den
    q = a + ab * v[:, None] + ac * w[:, None]                        # interior projection
    # edge / vertex regions
    with np.errstate(divide="ignore", invalid="ignore"):
        m = (d1 <= 0) & (d2 <= 0)
        q[m] = a[m]
        m = (d3 >= 0) & (d4 <= d3)
        q[m] = b[m]
        m = (d6 >= 0) & (d5 <= d6)
        q[m] = c[m]
        m = (vc <= 0) & (d1 >= 0) & (d3 <= 0)
        t = d1 / (d1 - d3)
        q[m] = a[m] + ab[m] * t[m, None]
        m = (vb <= 0) & (d2 >= 0) & (d6 <= 0)
        t = d2 / (d2 - d6)
        q[m] = a[m] + ac[m] * t[m, None]
        m = (va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0)
        t = (d4 - d3) / ((d4 - d3) + (d5 - d6))
        q[m] = b[m] + (c[m] - b[m]) * t[m, None]
    return np.linalg.norm(p - q, axis=1)


def _inside_parity(q, tri, direction=(0.8017837, 0.5345225, 0.2672612)):
    """Ray-parity inside test of points q against triangles (a, b, c) (Moller-Trumbore, one ray each)."""
    a, b, c = tri
    d = np.array(direction)
    e1, e2 = b - a, c - a
    pv = np.cross(d, e2)
    det = np.einsum("ij,ij->i", e1, pv)
    good = np.abs(det) > 1e-12
    a, e1, e2, pv, det = a[good], e1[good], e2[good], pv[good], det[good]
    inv = 1.0 / det
    out = np.zeros(len(q), dtype=bool)
    for i, p in enumerate(q):
        tv = p - a
        u = np.einsum("ij,ij->i", tv, pv) * inv
        m = (u >= 0) & (u <= 1)
        if not m.any():
            continue
        qv = np.cross(tv[m], e1[m])
        v = (qv @ d) * inv[m]
        tt = np.einsum("ij,ij->i", qv, e2[m]) * inv[m]
        hit = (v >= 0) & (u[m] + v <= 1) & (tt > 1e-6)
        out[i] = bool(hit.sum() % 2)
    return out


class _Prep:
    """A closed mesh prepared for inside tests: dense surface samples + KD-tree (built on first use)."""

    def __init__(self, V, F, spacing):
        self.V, self.F, self.spacing = V, F, spacing
        self.lo, self.hi = (V.min(0), V.max(0)) if len(V) else (None, None)
        self._tree = None

    def points(self, other=None):
        """Vertices + dense surface samples (a crossing without a vertex inside is still caught), limited to
        the other mesh's bounding box when given."""
        self.tree()
        P = np.concatenate([self.V, self.S])
        if other is not None and other.lo is not None:
            P = P[np.all((P >= other.lo - 1.0) & (P <= other.hi + 1.0), axis=1)]
        return P

    def tree(self):
        if self._tree is None:
            from scipy.spatial import cKDTree
            self.S, self.N, self.tri, self.tid = _samples(self.V, self.F, self.spacing)
            self._tree = cKDTree(self.S)
        return self._tree


def _depth_one_way(Vq, P, eps):
    """Max depth of the points Vq inside the closed mesh P (_Prep); also the count of inside points."""
    if len(Vq) == 0 or len(P.F) == 0:
        return 0.0, 0, None
    q = Vq[np.all((Vq >= P.lo - eps) & (Vq <= P.hi + eps), axis=1)]
    if len(q) == 0:
        return 0.0, 0, None
    tree = P.tree()
    S, N, tri, tid = P.S, P.N, P.tri, P.tid
    dist, j = tree.query(q, k=1)
    sd = np.einsum("ij,ij->i", q - S[j], N[j])
    cand = (sd < -eps) & (dist > eps)
    if not cand.any():
        return 0.0, 0, None
    qc = q[cand]
    # exact distance to the surface: the triangles of the 48 nearest samples
    _, jj = tree.query(qc, k=min(48, len(S)))
    dc = np.array([_point_tri_dist(p, *(t[np.unique(tid[r])] for t in tri)).min() for p, r in zip(qc, jj)])
    keep = dc > eps
    qc, dc = qc[keep], dc[keep]
    if len(qc) == 0:
        return 0.0, 0, None
    order = np.argsort(-dc)[:400]                        # deepest candidates first; parity confirms
    qc, dc = qc[order], dc[order]
    ins = _inside_parity(qc, tri)
    if not ins.any():
        return 0.0, 0, None
    k = int(np.argmax(np.where(ins, dc, -1)))
    return float(dc[k]), int(ins.sum()), [round(float(x), 2) for x in qc[k]]


def _penetration(model, spec, H):
    other = model
    if spec.get("otherGlb"):
        path = os.path.join(H["REPO"], spec["otherGlb"])
        if not os.path.isfile(path):
            raise ValueError(f"{spec['otherGlb']} not found")
        other = H["Model"](path)
    A = _mesh_nodes(model) if spec.get("nodes", "*") == "*" else _names(spec["nodes"])
    A = [n for n in A if n not in set(spec.get("exclude", []))]
    spacing, eps = float(spec.get("spacingMm", 1.0)), float(spec.get("epsMm", 0.05))
    allow = spec.get("allow", {})                       # node -> declared contact depth (mm), e.g. thread engagement
    cache = {}

    def prep(mdl, n):
        key = (id(mdl), n)
        if key not in cache:
            V, F = _tris(mdl, [n], H["mul"])
            cache[key] = _Prep(V, F, spacing)
        return cache[key]

    if spec.get("pairwise"):                            # every unordered pair of A (one GLB)
        pairs = [(a, b) for i, a in enumerate(A) for b in A[i + 1:]]
        other = model
    else:
        B = _mesh_nodes(other) if spec.get("otherNodes", "*") == "*" else _names(spec["otherNodes"])
        B = [n for n in B if n not in set(spec.get("otherExclude", []))]
        if other is model:
            B = [n for n in B if n not in set(A)]
        pairs = [(a, b) for a in A for b in B]
    worst, rows, tested = 0.0, [], 0
    for a, b in pairs:
        Pa, Pb = prep(model, a), prep(other, b)
        if len(Pa.F) == 0 or len(Pb.F) == 0 or np.any(Pb.lo > Pa.hi + 1.0) or np.any(Pb.hi < Pa.lo - 1.0):
            continue
        tested += 1
        d1, n1, p1 = _depth_one_way(Pb.points(Pa), Pa, eps)   # b's surface (vertices + samples) inside a
        d2, n2, p2 = _depth_one_way(Pa.points(Pb), Pb, eps)   # a's surface inside b
        d = max(d1, d2)
        if d <= 0:
            continue
        al = max(float(allow.get(a, 0.0)), float(allow.get(b, 0.0)))
        rows.append({"node": a, "other": b, "depth_mm": round(d, 3), "allowed_mm": al, "excess_mm": round(max(0.0, d - al), 3),
                     "inside_vertices": n1 + n2, "at_mm": p1 if d1 >= d2 else p2})
        worst = max(worst, d - al)
    rows.sort(key=lambda r: (-r["excess_mm"], -r["depth_mm"]))
    spec["_info"] = {"pairs_tested": tested, "touching": rows[:int(spec.get("listMax", 12))],
                     "sample_spacing_mm": spacing, "eps_mm": eps}
    return float(max(worst, 0.0)), True, 0.0


# ------------------------------------------------------------------ G7 (overlay report)
def _json_value(model, spec, H):
    path = os.path.join(H["REPO"], spec["file"])
    if not os.path.isfile(path):
        raise ValueError(f"{spec['file']} not found")
    v = json.load(open(path))
    for k in spec["path"]:
        v = v[k]
    return float(v) * float(spec.get("scale", 1.0)), True, 0.0


# ------------------------------------------------------------------ G5 (lowest span)
_SCALE = {"m": 1000.0, "mm": 1.0}


def _lowest_span(model, spec, H):
    p, exact = model.points(spec["node"])
    p = np.asarray(p) * 1000.0
    k = {"x": 0, "y": 1, "z": 2}[spec.get("axis", "x")]
    sel = p[p[:, 1] <= p[:, 1].min() + float(spec.get("tolYmm", 0.5))]
    lo, hi = float(sel[:, k].min()), float(sel[:, k].max())
    rec = spec["param"] if isinstance(spec["param"], dict) else H["params"][spec["param"]]
    v = rec["v"]
    if "component" in spec:
        v = v[{"x": 0, "y": 1, "z": 2}[spec["component"]]]
    t = float(v) * _SCALE[rec.get("unit", "mm")]
    spec["_info"] = {"span_mm": [round(lo, 2), round(hi, 2)], "lowest_y_mm": round(float(p[:, 1].min()), 3),
                     "reference_mm": t}
    return min(max(t, lo), hi), exact, float((p.max(0) - p.min(0)).max())


def measure_frame(model, spec, helpers):
    m = spec["measure"]
    if m == "thread_protrusion":
        return _thread_protrusion(model, spec, helpers)
    if m == "bore_axis":
        return _bore_axis(model, spec, helpers)
    if m == "penetration":
        return _penetration(model, spec, helpers)
    if m == "json_value":
        return _json_value(model, spec, helpers)
    if m == "lowest_span":
        return _lowest_span(model, spec, helpers)
    return None
