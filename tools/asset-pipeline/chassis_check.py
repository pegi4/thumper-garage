#!/usr/bin/env python3
"""Rolling-chassis integration checks (MODELING-PLAN 5.2 step 1 + M1): package preservation, rest-pose
interference between packages, kinematic sweeps (steering, fork, rear linkage), ground contact.

    .asset-venv/bin/python -I tools/asset-pipeline/chassis_check.py --bike dr650se \
        [--raw build/dr650se.raw.glb] [--checks tools/asset-pipeline/checks/dr650se.json] \
        [--out build/reports/dr650se_chassis.json] [--only preserve,rest,steer,front,rear,ground]

Configuration: the "chassisCheck" block of the bike's checks file:
  packages     {name: raw GLB} the packages the bike GLB was assembled from (blender/<bike>.py)
  interferenceExclude  [package] packages left out of rest / float / sweeps (checked by their own pipeline: cables)
  allow        [{"a": node, "b": node, "mm": depth, "why": text}] declared contacts (mount joints, threads);
               "b": "*" = the node against any partner (fastener thread engagement, M2 package allow dicts)
  steerDeg     steering angles to sweep (deg; the task asks +-35, the SM lock is chassis.steering_lock_deg)
  spacingMm    surface sample spacing of the inside test (default 1.0)
  clearance    [{"id", "a": [nodes], "b": [nodes], "poses": [pose ids]}] minimum distances to report
Results go to the report JSON; validate.py reads them with json_value checks (checks/<bike>.json).

Methods
  preserve  every node of every package GLB exists in the bike GLB with the same world matrix (<= 1 um), the same
            vertex positions (mesh-local, <= 1 um) and, for GPU-instanced nodes, the same instance transforms in the
            same order (picking maps instance k -> extras.instances[k]).
  rest      penetration depth (common/frame_measures.py inside test: vertices + dense surface samples of one mesh
            inside the closed mesh of the other, exact point-triangle depth) for every pair of mesh nodes from two
            different packages whose boxes overlap, minus the declared contact allowance.
  steer / front / rear   the same test in posed states (common/chassis_pose.py rules) for every pair of mesh nodes
            on two different rigid bodies (body = nearest posed ancestor) of which at least one moved.
  ground    lowest tyre vertex at the rest pose (static sag) for both tyres; trail / contact x.
  float     contact graph at rest (gap <= floatGapMm, default spacingMm): every mesh node must be connected to the frame
            through touching parts; detached groups are reported with their nearest gap (floatAllow = declared
            exceptions).  Added by dr-review 2026-12-17 (no check enforced "parts touch what they mount to").
"""
import argparse
import datetime
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import validate as V                              # noqa: E402  (Model, _mul)
from common import glb as G                       # noqa: E402
from common import params as PR                   # noqa: E402
from common import chassis_pose as CP             # noqa: E402
from common import frame_measures as FM           # noqa: E402
from common import fork_boot as FB                # noqa: E402


def local_of(node):
    return G.local_matrix(node)


def world_with(model, over):
    """World matrices (index -> 4x4) with local-matrix overrides {node name: 4x4}."""
    nodes = model.nodes
    out = {}
    ident = [[1 if i == j else 0 for j in range(4)] for i in range(4)]

    def walk(i, parent):
        n = nodes[i]
        L = over.get(n.get("name")) if over else None
        m = V._mul(parent, L if L is not None else local_of(n))
        out[i] = m
        for c in n.get("children", []):
            walk(c, m)
    for r in G._roots(model.gltf):
        walk(r, ident)
    return out


class Scene:
    """Bike GLB + per-node prepared meshes, cached by node, world matrix and any deformation."""

    def __init__(self, path, spacing, bike=None):
        self.m = V.Model(path)
        self.rest_world = dict(self.m.world)
        self.spacing = spacing
        self.cache = {}
        self.mesh_nodes = [n["name"] for n in self.m.nodes if n.get("mesh") is not None]
        self.parent = {}
        for i, n in enumerate(self.m.nodes):
            for c in n.get("children", []):
                self.parent[c] = i
        # DR front fork gaiters: their mesh deforms with front travel while their node stays on the steer side,
        # so they are keyed by travel as well as world matrix.
        self.boot = FB.NAMES.intersection(self.mesh_nodes) if bike == "dr650se" else frozenset()
        self.front_travel = 0.0

    def set_pose(self, over, front_travel=0.0):
        self.front_travel = front_travel
        self.m.world = world_with(self.m, over) if over else dict(self.rest_world)

    def _key(self, name):
        i = self.m.index(name)
        W = self.m.world[i]
        wkey = tuple(round(W[r][c], 9) for r in range(3) for c in range(4))
        if name in self.boot:
            return (name, round(self.front_travel, 9), wkey)
        return (name, wkey)

    def prep(self, name):
        k = self._key(name)
        p = self.cache.get(k)
        if p is None:
            Vv, F = FM._tris(self.m, [name], V._mul)
            if name in self.boot and self.front_travel:
                Vv = FB.deform(Vv, self.m.world[self.m.index("rig_steer")], self.front_travel)
            p = FM._Prep(Vv, F, self.spacing)
            self.cache[k] = p
        return p

    def sweep_pairs(self, meshes, bodies, changed):
        # A gaiter can move relative to either cuff, even with no relative motion
        # of its parent and the other part. Test those neighbours on both legs.
        flex = self.boot if self.front_travel else frozenset()
        return [(x, y) for i, x in enumerate(meshes) for y in meshes[i + 1:]
                if (x in flex or y in flex or tuple(sorted((bodies[x], bodies[y]))) in changed)
                and boxes_overlap(self, x, y)]

    def body(self, name, posed):
        i = self.m.index(name)
        while i is not None:
            nm = self.m.nodes[i].get("name")
            if nm in posed:
                return nm
            i = self.parent.get(i)
        return "root"


CAP_MM = 40.0


def nearest_triangle_distances(points, neighbors, tid, tri):
    """Same nearest-sample triangles as the scalar loop, in bounded batches."""
    result = np.empty(len(points))
    for start in range(0, len(points), 256):
        block = points[start:start + 256]
        ids = np.sort(tid[neighbors[start:start + len(block)]].reshape(len(block), -1), axis=1)
        # Unique triangle indices within each row. Grouping by row lets
        # reduceat compute the same per-point minimum without Python loops.
        rows, cols = np.nonzero(np.diff(ids, axis=1, prepend=-1))
        faces = ids[rows, cols]
        distances = FM._point_tri_dist(block[rows], *(t[faces] for t in tri))
        starts = np.flatnonzero(np.diff(rows, prepend=-1))
        result[start:start + len(block)] = np.minimum.reduceat(distances, starts)
    return result


def depth_one_way(Vq, P, eps, cap=CAP_MM):
    """frame_measures._depth_one_way with a depth cap: only points within `cap` mm of the other surface are depth
    candidates (any interpenetration has points just below the surface near the crossing, so detection does not
    depend on the cap; a depth > cap is reported as >= cap).  Keeps the sweep tractable: points far from a big
    concave mesh (a tyre inside the frame's bounding box) are no longer candidates for the exact distance loop."""
    if len(Vq) == 0 or len(P.F) == 0:
        return 0.0, 0, None
    q = Vq[np.all((Vq >= P.lo - eps) & (Vq <= P.hi + eps), axis=1)]
    if len(q) == 0:
        return 0.0, 0, None
    tree = P.tree()
    S_, N, tri, tid = P.S, P.N, P.tri, P.tid
    dist, j = tree.query(q, k=1, distance_upper_bound=cap)
    fin = np.isfinite(dist)
    q, dist, j = q[fin], dist[fin], j[fin]
    if len(q) == 0:
        return 0.0, 0, None
    sd = np.einsum("ij,ij->i", q - S_[j], N[j])
    cand = (sd < -eps) & (dist > eps)
    if not cand.any():
        return 0.0, 0, None
    qc = q[cand]
    if len(qc) > 3000:                                  # deepest-first by the sample distance, then exact
        qc = qc[np.argsort(-dist[cand])[:3000]]
    _, jj = tree.query(qc, k=min(48, len(S_)))
    dc = nearest_triangle_distances(qc, jj, tid, tri)
    keep = dc > eps
    qc, dc = qc[keep], dc[keep]
    if len(qc) == 0:
        return 0.0, 0, None
    order = np.argsort(-dc)[:400]
    qc, dc = qc[order], dc[order]
    ins = FM._inside_parity(qc, tri)
    if not ins.any():
        return 0.0, 0, None
    k = int(np.argmax(np.where(ins, dc, -1)))
    return float(dc[k]), int(ins.sum()), [round(float(x), 2) for x in qc[k]]


def depth_pair(S, a, b, eps):
    Pa, Pb = S.prep(a), S.prep(b)
    if len(Pa.F) == 0 or len(Pb.F) == 0:
        return None
    if np.any(Pb.lo > Pa.hi + 1.0) or np.any(Pb.hi < Pa.lo - 1.0):
        return None
    d1, n1, p1 = depth_one_way(Pb.points(Pa), Pa, eps)
    d2, n2, p2 = depth_one_way(Pa.points(Pb), Pb, eps)
    d = max(d1, d2)
    return {"depth": d, "n": n1 + n2, "at": p1 if d1 >= d2 else p2}


def _min_distance_arrays(PA, PB):
    """Exact (distance, PA index, PB index): seed an upper bound from a small PA subset, filter PA by its
    float64 distance to the PB AABB, then KD-query only eligible points with distance_upper_bound.  Falls back
    to the full query if no finite bounded answer is available; PA/PB tie order matches the original query."""
    from scipy.spatial import cKDTree
    PA = np.asarray(PA, dtype=np.float64)
    PB = np.asarray(PB, dtype=np.float64)
    if len(PA) == 0 or len(PB) == 0:
        return float("inf"), -1, -1
    tree = cKDTree(PB)

    def full():
        d, j = tree.query(PA, k=1)
        k = int(np.argmin(d))
        return float(d[k]), k, int(j[k])

    lo, hi = PB.min(axis=0), PB.max(axis=0)
    delta = np.maximum(np.maximum(lo - PA, 0.0), PA - hi)
    lb = np.sqrt(np.einsum("ij,ij->i", delta, delta))
    n = len(PA)
    if n <= 64:
        seed = np.arange(n, dtype=np.int64)
    else:
        near = np.argpartition(lb, 31)[:32]
        spread = np.linspace(0, n - 1, 32).astype(np.int64)
        seed = np.unique(np.concatenate([near, spread]))
    ds, _ = tree.query(PA[seed], k=1)
    ub = float(np.min(ds))
    if not math.isfinite(ub):
        return full()
    pad = max(4.0 * np.spacing(max(abs(ub), 1.0)), 1e-12 * max(1.0, abs(ub)))
    idx = np.union1d(np.flatnonzero(lb <= ub + pad), seed).astype(np.int64, copy=False)
    # scipy rejects exact/subnormal upper bounds (including 0 at zero distance); omit the bound there.
    if ub > np.finfo(np.float64).tiny:
        d, j = tree.query(PA[idx], k=1, distance_upper_bound=np.nextafter(ub, np.inf))
    else:
        d, j = tree.query(PA[idx], k=1)
    good = np.isfinite(d)
    if not good.any():
        return full()
    k = int(np.argmin(np.where(good, d, np.inf)))
    # Re-query the winning point unbounded for scipy's canonical PB tie choice; guard against inconsistency.
    bd, bj = tree.query(PA[idx[k]], k=1)
    bd = float(bd)
    if not math.isfinite(bd) or bd > ub + pad or int(bj) >= len(PB):
        return full()
    return bd, int(idx[k]), int(bj)


def min_distance(S, A, B):
    """Smallest distance (mm) between the sample clouds of node sets A and B (+- sample spacing)."""
    PA = np.concatenate([np.concatenate([S.prep(a).V, S.prep(a).tree() and S.prep(a).S]) for a in A])
    PB = np.concatenate([np.concatenate([S.prep(b).V, S.prep(b).tree() and S.prep(b).S]) for b in B])
    d, i, j = _min_distance_arrays(PA, PB)
    if i < 0 or j < 0:
        return d, [], []
    return d, [round(float(x), 1) for x in PA[i]], [round(float(x), 1) for x in PB[j]]


def allowed(allow, a, b):
    """Declared contact depth for the pair (a, b): rows {"a", "b"} (either order), {"aPrefix", "b"}, or {"a", "b": "*"}
    (a fastener / screw-in part against any partner: thread engagement; the largest matching row wins)."""
    best = (0.0, None)
    for r in allow:
        if r.get("b") == "*" and r.get("a") in (a, b):
            if float(r["mm"]) > best[0]:
                best = (float(r["mm"]), r.get("why"))
            continue
        if (r["a"] == a and r["b"] == b) or (r["a"] == b and r["b"] == a):
            return float(r["mm"]), r.get("why")
        if r.get("aPrefix") and ((a.startswith(r["aPrefix"]) and b == r["b"]) or (b.startswith(r["aPrefix"]) and a == r["b"])):
            return float(r["mm"]), r.get("why")
    return best


def interfere(S, pairs, allow, eps, label, t0=None):
    rows, worst, tested = [], 0.0, 0
    for a, b in pairs:
        r = depth_pair(S, a, b, eps)
        if r is None:
            continue
        tested += 1
        if r["depth"] <= 0:
            continue
        al, why = allowed(allow, a, b)
        ex = max(0.0, r["depth"] - al)
        rows.append({"a": a, "b": b, "depthMm": round(r["depth"], 3), "allowedMm": al, "excessMm": round(ex, 3),
                     "insidePoints": r["n"], "atMm": r["at"], **({"why": why} if why else {})})
        worst = max(worst, ex)
    rows.sort(key=lambda x: (-x["excessMm"], -x["depthMm"]))
    return {"pose": label, "pairsTested": tested, "worstExcessMm": round(worst, 3),
            "contacts": rows[:40], "contactCount": len(rows), **({"seconds": round(time.time() - t0, 1)} if t0 else {})}


def floating(S, meshes, gap, allow, anchor="frame"):
    """Contact graph at rest (MODELING-PLAN pilot lesson: parts must touch what they mount to): two mesh nodes touch
    when their vertex + surface-sample clouds come within `gap` mm.  Every connected component that does not contain
    `anchor` is floating; its nearest node outside the component and the gap are reported.  `allow`: [{"nodes": [...],
    "why": text}] declared exceptions (e.g. clips carried by a runtime hose)."""
    from scipy.spatial import cKDTree
    S.set_pose(None)
    cloud, trees = {}, {}
    for n in meshes:
        P = S.prep(n)
        if P.lo is None or len(P.F) == 0:
            continue
        P.tree()
        cloud[n] = np.concatenate([P.V, P.S])
    names = sorted(cloud)
    for n in names:
        trees[n] = cKDTree(cloud[n])
    lo = {n: cloud[n].min(0) for n in names}
    hi = {n: cloud[n].max(0) for n in names}
    adj = {n: set() for n in names}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if np.any(lo[b] > hi[a] + gap) or np.any(hi[b] < lo[a] - gap):
                continue
            d, _ = trees[b].query(cloud[a], k=1, distance_upper_bound=gap + 1e-9)
            if np.isfinite(d).any():
                adj[a].add(b)
                adj[b].add(a)
    comp, seen = [], set()
    for n in names:
        if n in seen:
            continue
        st, c = [n], {n}
        seen.add(n)
        while st:
            k = st.pop()
            for j in adj[k] - seen:
                seen.add(j)
                c.add(j)
                st.append(j)
        comp.append(c)
    main = next((c for c in comp if anchor in c), max(comp, key=len))
    allowed_nodes = {x: r.get("why") for r in allow for x in r.get("nodes", [])}
    rows = []
    for c in comp:
        if c is main:
            continue
        best = (math.inf, None, None)
        for a in c:
            for b in names:
                if b in c or np.any(lo[b] > hi[a] + 60.0) or np.any(hi[b] < lo[a] - 60.0):
                    continue
                d, _ = trees[b].query(cloud[a], k=1, distance_upper_bound=60.0)
                if float(d.min()) < best[0]:
                    best = (float(d.min()), a, b)
        why = [allowed_nodes[x] for x in c if x in allowed_nodes]
        rows.append({"nodes": sorted(c), "nearestGapMm": round(best[0], 2) if math.isfinite(best[0]) else None,
                     "from": best[1], "to": best[2], "allowed": len(why) == len(c), **({"why": why[0]} if why else {})})
    rows.sort(key=lambda r: (r["allowed"], -(r["nearestGapMm"] or 99.0)))
    bad = [r for r in rows if not r["allowed"]]
    return {"gapMm": gap, "anchor": anchor, "nodes": len(names), "components": len(comp), "mainComponent": len(main),
            "detached": rows, "floatingNodes": sum(len(r["nodes"]) for r in bad),
            "worstGapMm": max([r["nearestGapMm"] or 0.0 for r in bad], default=0.0)}


def boxes_overlap(S, a, b, margin=1.0):
    Pa, Pb = S.prep(a), S.prep(b)
    if Pa.lo is None or Pb.lo is None:
        return False
    return not (np.any(Pb.lo > Pa.hi + margin) or np.any(Pb.hi < Pa.lo - margin))


# ------------------------------------------------------------------ sections
def _tri_count(model, mi):
    n = 0
    for prim in model.gltf["meshes"][mi]["primitives"]:
        acc = prim.get("indices")
        n += (model.gltf["accessors"][acc]["count"] if acc is not None else
              model.gltf["accessors"][prim["attributes"]["POSITION"]]["count"]) // 3
    return n


def preserve(bike_model, packages, manifests):
    out = {}
    bw = bike_model.world
    for pkg, rel in packages.items():
        pm = V.Model(os.path.join(REPO, rel))
        man = json.load(open(os.path.join(REPO, manifests[pkg]))) if manifests.get(pkg) else {}
        man_inst = {g["node"]: {x["node"]: np.array(x["matrix"], dtype=float) for x in g["instances"]}
                    for g in man.get("groups", [])}
        bad, n_nodes, n_mesh, n_inst = [], 0, 0, 0
        for i, node in enumerate(pm.nodes):
            nm = node.get("name")
            if "rig" in node.get("extras", {}):
                continue
            j = bike_model.index(nm)
            if j is None:
                bad.append(f"{nm}: missing")
                continue
            n_nodes += 1
            dW = max(abs(pm.world[i][r][c] - bw[j][r][c]) for r in range(3) for c in range(4))
            if dW > 1e-6:
                bad.append(f"{nm}: world matrix differs by {dW:.2e}")
            mi, mj = node.get("mesh"), bike_model.nodes[j].get("mesh")
            if (mi is None) != (mj is None):
                bad.append(f"{nm}: mesh presence differs")
                continue
            if mi is not None:
                n_mesh += 1
                va, vb = G.positions(pm.gltf, pm.bin, mi), G.positions(bike_model.gltf, bike_model.bin, mj)
                ua = np.unique(np.round(np.asarray(va, dtype=float) * 1e6).astype(np.int64), axis=0)   # um grid
                ub = np.unique(np.round(np.asarray(vb, dtype=float) * 1e6).astype(np.int64), axis=0)
                ta, tb = _tri_count(pm, mi), _tri_count(bike_model, mj)
                if ua.shape != ub.shape or not np.array_equal(ua, ub) or ta != tb:
                    # Blender re-splits vertices on import/export (normals): compare the distinct positions
                    bad.append(f"{nm}: geometry differs ({len(ua)} vs {len(ub)} distinct vertices, {ta} vs {tb} tris)")
            ib = bike_model._instance_mats(j)
            if ib:
                # ground truth = the package's CAD manifest (instance node id -> matrix relative to the group node);
                # the package GLB's own instance order is not trusted (the frame package lists 8 groups' ids in
                # manifest order while the exporter writes them sorted by name)
                n_inst += 1
                ids = bike_model.nodes[j].get("extras", {}).get("instances") or []
                mt = man_inst.get(nm)
                if mt is None:
                    bad.append(f"{nm}: instanced node without a manifest group")
                elif len(ids) != len(ib) or set(ids) != set(mt):
                    bad.append(f"{nm}: instance ids {ids} vs manifest {sorted(mt)}")
                else:
                    d = max(float(np.abs(np.array(ib[k]) * np.array([[1, 1, 1, 1000.0]] * 3 + [[1, 1, 1, 1]])
                                         - mt[ids[k]]).max()) for k in range(len(ids)))
                    if d > 1e-3:
                        bad.append(f"{nm}: instance k -> extras.instances[k] mapping wrong ({d:.3f} mm / unit)")
            ea = {k: v for k, v in node.get("extras", {}).items()}
            eb = bike_model.nodes[j].get("extras", {})
            lost = [k for k in ea if k not in eb]
            if lost:
                bad.append(f"{nm}: extras lost {lost}")
        out[pkg] = {"nodes": n_nodes, "meshes": n_mesh, "instanced": n_inst, "problems": bad[:20], "problemCount": len(bad)}
    return out


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--bike", required=True)
    ap.add_argument("--raw")
    ap.add_argument("--checks")
    ap.add_argument("--out")
    ap.add_argument("--only", default="preserve,rest,float,steer,front,rear,ground,clearance")
    a = ap.parse_args(argv)
    b = a.bike
    raw = a.raw or os.path.join(REPO, "build", f"{b}.raw.glb")
    checks = json.load(open(a.checks or os.path.join(HERE, "checks", f"{b}.json")))
    cfg = checks["chassisCheck"]
    outp = a.out or os.path.join(REPO, "build", "reports", f"{b}_chassis.json")
    only = set(a.only.split(","))
    params = PR.load(b)
    spacing = float(cfg.get("spacingMm", 1.0))
    eps = float(cfg.get("epsMm", 0.2))
    allow = cfg.get("allow", [])
    S = Scene(raw, spacing, b)
    rep = {"bike": b, "generated": datetime.datetime.now().isoformat(timespec="seconds"), "raw": os.path.relpath(raw, REPO),
           "spacingMm": spacing, "epsMm": eps}
    prev = json.load(open(outp)) if os.path.isfile(outp) else {}
    for k in ("preserve", "rest", "float", "steer", "front", "rear", "ground", "clearance"):
        if k not in only and k in prev:
            rep[k] = prev[k]                         # keep the sections not re-run
    pkg_of = {}
    for pkg, rel in cfg["packages"].items():
        g, _ = G.read(os.path.join(REPO, rel))
        for n in g["nodes"]:
            if n.get("mesh") is not None:
                pkg_of[n["name"]] = pkg
    # packages checked by their own pipeline instead of the mesh-pair test (the cables / hoses / harness: centreline
    # vs radius with mount windows at their fittings, pilot/dr650se_cables_check.py): kept in "preserve" only
    excl = set(cfg.get("interferenceExclude", []))
    meshes = [n for n in S.mesh_nodes if n in pkg_of and pkg_of[n] not in excl]
    rep["interferenceExclude"] = sorted(excl)
    t0 = time.time()

    if "preserve" in only:
        rep["preserve"] = preserve(S.m, cfg["packages"], cfg.get("manifests", {}))
        rep["preserve"]["_problems"] = sum(v["problemCount"] for v in rep["preserve"].values() if isinstance(v, dict))
        print(f"[chassis] preserve: {rep['preserve']['_problems']} problems ({time.time() - t0:.1f} s)")

    if "rest" in only:
        S.set_pose(None)
        pairs = [(x, y) for i, x in enumerate(meshes) for y in meshes[i + 1:]
                 if pkg_of[x] != pkg_of[y] and boxes_overlap(S, x, y)]
        rep["rest"] = interfere(S, pairs, allow, eps, "rest", time.time())
        print(f"[chassis] rest: {len(pairs)} cross-package pairs, worst excess {rep['rest']['worstExcessMm']} mm "
              f"({rep['rest']['contactCount']} contacts)")

    if "float" in only:
        t1 = time.time()
        rep["float"] = floating(S, meshes, float(cfg.get("floatGapMm", spacing)), cfg.get("floatAllow", []))
        rep["float"]["seconds"] = round(time.time() - t1, 1)
        print(f"[chassis] float: {rep['float']['components']} components, {rep['float']['floatingNodes']} floating nodes "
              f"(worst gap {rep['float']['worstGapMm']} mm, {rep['float']['seconds']} s)")

    # rest locals of the posed nodes
    rest_local = {n: local_of(S.m.nodes[S.m.index(n)]) for n in CP.POSED_NODES if S.m.index(n) is not None}
    kin = json.load(open(os.path.join(REPO, "public", "models", f"{b}_swingarm_shock.kinematics.json")))
    D = S.m.origin("rig_linkage")
    spi = S.m.index("rear_shock_spring")
    spring_m = float(S.m.nodes[spi]["extras"]["springRestMm"]) / 1000.0 if spi is not None else None
    sag = float(params["geom.fork.static_sag"]["v"]) / 1000.0
    ftrav = float(params["chassis.travel.front"]["v"])
    lock = float(params["chassis.steering_lock_deg"]["v"])

    bodies = {n: S.body(n, set(CP.POSED_NODES)) for n in meshes}
    body_names = sorted(set(bodies.values()))
    I4 = np.eye(4)

    def body_world():
        return {bn: (np.array(S.m.world[S.m.index(bn)]) if bn != "root" else I4) for bn in body_names}
    S.set_pose(None)
    rest_bw = body_world()

    def sweep(states, label):
        """Test mesh pairs whose relative pose or shape has changed since rest."""
        res = []
        for sid, st in states:
            t1 = time.time()
            over = CP.overrides(rest_local, kin, st, linkage_origin=(D[0], D[1]), spring_rest_m=spring_m)
            S.set_pose(over, front_travel=float(st.get("frontTravel", 0.0)))
            bw = body_world()

            def rel_changed(p, q):
                A = np.linalg.solve(bw[p], bw[q])
                B = np.linalg.solve(rest_bw[p], rest_bw[q])
                return float(np.abs(A - B).max()) > 1e-9
            changed = {(p, q) for p in body_names for q in body_names if p < q and rel_changed(p, q)}
            pairs = S.sweep_pairs(meshes, bodies, changed)
            r = interfere(S, pairs, allow, eps, sid, t1)
            r["state"] = st
            r["movedBodyPairs"] = len(changed)
            res.append(r)
            print(f"[chassis] {label} {sid}: {len(pairs)} pairs, worst excess {r['worstExcessMm']} mm "
                  f"({r['contactCount']} contacts, {r['seconds']} s)")
        S.set_pose(None)
        return res

    if "steer" in only:
        angles = cfg.get("steerDeg", [-35.0, 35.0])
        states = [(f"steer_{x:+.0f}", {"steerDeg": x}) for x in angles]
        states += [(f"steer_{x:+.0f}_bottomed", {"steerDeg": x, "frontTravel": ftrav - sag})
                   for x in cfg.get("steerBottomedDeg", [])]
        rep["steer"] = {"lockDeg": lock, "lockParam": "chassis.steering_lock_deg", "poses": sweep(states, "steer")}
    if "front" in only:
        states = [("front_topout", {"frontTravel": -sag}), ("front_bottom", {"frontTravel": ftrav - sag})]
        rep["front"] = {"travelMm": ftrav * 1000.0 if ftrav < 5 else ftrav, "staticSagMm": sag * 1000.0,
                        "poses": sweep(states, "front")}
    if "rear" in only:
        tr = [("rear_topout", kin["topOut"]["travel"]), ("rear_mid", 0.5 * kin["bottomOut"]["travel"]),
              ("rear_bottom", kin["bottomOut"]["travel"])]
        rows = sorted(kin["table"], key=lambda r: r["travel"])
        states = [(sid, {"rearTravel": t}) for sid, t in tr]
        res = sweep(states, "rear")
        for r, (sid, t) in zip(res, tr):
            row = CP.row_at(rows, t)
            r["axleMm"] = [round(row["axle"][0] * 1000, 1), round(row["axle"][1] * 1000, 1)]
            r["shockMm"] = round(row["shock"] * 1000, 2)
        rep["rear"] = {"kinematics": f"public/models/{b}_swingarm_shock.kinematics.json",
                       "travelFromTopOutMm": round((kin["bottomOut"]["travel"] - kin["topOut"]["travel"]) * 1000, 2),
                       "poses": res}

    if "ground" in only:
        S.set_pose(None)
        g = {}
        for n in ("tyre_front", "tyre_rear"):
            p, _ = S.m.points(n)
            y = p[:, 1]
            lo = float(y.min())
            sel = p[y <= lo + 0.0005]
            g[n] = {"lowestYmm": round(lo * 1000, 3), "contactXmm": round(float(sel[:, 0].mean()) * 1000, 2),
                    "contactZmm": round(float(sel[:, 2].mean()) * 1000, 2)}
        gx = params["chassis.steering_axis.ground_point"]["v"][0] * 1000
        g["trailMm"] = round(gx - g["tyre_front"]["contactXmm"], 2)
        g["wheelbaseContactMm"] = round(g["tyre_front"]["contactXmm"] - g["tyre_rear"]["contactXmm"], 2)
        rep["ground"] = g
        print(f"[chassis] ground: {json.dumps(g)}")

    if "clearance" in only and cfg.get("clearance"):
        res = []
        for c in cfg["clearance"]:
            st = c.get("state", {})
            st = {k: (ftrav - sag if v == "bottom" else (-sag if v == "topout" else v)) if k == "frontTravel" else
                  (kin["bottomOut"]["travel"] if v == "bottom" else (kin["topOut"]["travel"] if v == "topout" else v))
                  if k == "rearTravel" else v for k, v in st.items()}
            over = CP.overrides(rest_local, kin, st, linkage_origin=(D[0], D[1]), spring_rest_m=spring_m)
            S.set_pose(over, front_travel=float(st.get("frontTravel", 0.0)))
            d, pa, pb = min_distance(S, c["a"], c["b"])
            res.append({"id": c["id"], "state": st, "minMm": round(d, 1), "atA": pa, "atB": pb, "what": c.get("what")})
            print(f"[chassis] clearance {c['id']}: {d:.1f} mm")
        S.set_pose(None)
        rep["clearance"] = {"rows": res, **{r["id"]: r["minMm"] for r in res}}

    # summary numbers for json_value checks
    summ = {}
    if "rest" in rep:
        summ["restWorstExcessMm"] = rep["rest"]["worstExcessMm"]
    for k in ("steer", "front", "rear"):
        if k in rep:
            summ[f"{k}WorstExcessMm"] = max(p["worstExcessMm"] for p in rep[k]["poses"])
            for p in rep[k]["poses"]:
                summ[f"{p['pose']}ExcessMm"] = p["worstExcessMm"]
    if "preserve" in rep:
        summ["preserveProblems"] = rep["preserve"]["_problems"]
    if "float" in rep:
        summ["floatingNodes"] = rep["float"]["floatingNodes"]
        summ["floatingWorstGapMm"] = rep["float"]["worstGapMm"]
    if "ground" in rep:
        summ["tyreFrontLowestYmm"] = rep["ground"]["tyre_front"]["lowestYmm"]
        summ["tyreRearLowestYmm"] = rep["ground"]["tyre_rear"]["lowestYmm"]
        summ["trailMm"] = rep["ground"]["trailMm"]
    if "rear" in rep:
        summ["rearTravelFromTopOutMm"] = rep["rear"]["travelFromTopOutMm"]
    rep["summary"] = summ
    os.makedirs(os.path.dirname(outp), exist_ok=True)
    json.dump(rep, open(outp, "w"), indent=1, default=float)
    print(f"[chassis] {json.dumps(summ)} -> {os.path.relpath(outp, REPO)} ({time.time() - t0:.0f} s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
