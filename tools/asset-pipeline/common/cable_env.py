"""Obstacle environment for cable / hose routing and pose checks (MODELING-PLAN 5.2 step 14, DR650SE cables).

Surface samples of every exterior mesh of the given GLBs (rest pose, app frame, mm), grouped by the rigid body the
mesh rides on (cad/lib/cable_route.FRAMES: frame / steer / slider / swingarm, from the node's rig ancestors).  A posed
query moves the query points into each body's rest frame (cable_route.Kin.inverse) instead of moving the meshes, so
one KD-tree per node (built lazily, box-culled per query point) serves every pose and every exclusion set.

    E = Env.load(["build/dr650se.raw.glb", "build/dr650se_bodywork.raw.glb", ...], spacing=1.5)  (npz cache under build/cache)
    d, node = E.query(points_mm, K, state, exclude={"carburetor"})     nearest surface sample per point (mm)
Distance error: a sample distance overestimates the true surface distance by <= ~0.6 x spacing (the pose checks
use r + 1 mm as the clear threshold; the rest-pose mesh check is chassis_check.depth_pair on the real meshes).
"""
import hashlib
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
if PIPE not in sys.path:
    sys.path.insert(0, PIPE)

import validate as V                               # noqa: E402
from common import frame_measures as FM            # noqa: E402

RIG_BODY = (("rig_fork_slider", "slider"), ("rig_front_wheel", "slider"), ("rig_steer", "steer"),
            ("rig_swingarm", "swingarm"), ("rig_rear_wheel", "swingarm"))


def body_of(model, i, parent):
    names = []
    j = i
    while j is not None:
        names.append(model.nodes[j].get("name"))
        j = parent.get(j)
    for rig, body in RIG_BODY:
        if rig in names:
            return body
    return "frame"


def _rot(axis, ang):
    a = np.asarray(axis, dtype=float)
    a = a / np.linalg.norm(a)
    c, s = np.cos(ang), np.sin(ang)
    X = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return c * np.eye(3) + s * X + (1 - c) * np.outer(a, a)


def inverse_np(Q, K, body, state):
    """Vectorised cable_route.Kin.inverse: posed world points -> rest frame of `body`."""
    Q = np.asarray(Q, dtype=float)
    if body in ("steer", "slider"):
        ang = np.radians(float(state.get("steerDeg", 0.0)))
        O = np.asarray(K.O)
        if ang:
            Q = (Q - O) @ _rot(K.a, -ang).T + O
        if body == "slider":
            Q = Q - np.asarray(K.a) * float(state.get("frontTravel", 0.0))
        return Q
    if body == "swingarm":
        ang = K.swingarm_angle(float(state.get("rearTravel", 0.0)))
        if ang:
            Pv = np.asarray(K.pivot)
            Q = (Q - Pv) @ _rot([0, 0, 1], -ang).T + Pv
        return Q
    return Q


def forward_np(P, K, body, state):
    """Vectorised cable_route.Kin.xform: rest points of `body` -> posed world."""
    P = np.asarray(P, dtype=float)
    if body in ("steer", "slider"):
        if body == "slider":
            P = P + np.asarray(K.a) * float(state.get("frontTravel", 0.0))
        ang = np.radians(float(state.get("steerDeg", 0.0)))
        if ang:
            O = np.asarray(K.O)
            P = (P - O) @ _rot(K.a, ang).T + O
        return P
    if body == "swingarm":
        ang = K.swingarm_angle(float(state.get("rearTravel", 0.0)))
        if ang:
            Pv = np.asarray(K.pivot)
            P = (P - Pv) @ _rot([0, 0, 1], ang).T + Pv
        return P
    return P


class Env:
    """Per-node KD-trees (built lazily) + per-node bounding boxes: any exclusion set costs nothing, a query only
    visits the nodes whose box lies within the current best distance of a point."""

    def __init__(self, P, lab, names, body, spacing):
        self.P, self.lab, self.names, self.body, self.spacing = P, lab, names, body, spacing
        self.index = {n: i for i, n in enumerate(names)}
        order = np.argsort(lab, kind="stable")
        self._ord = order
        ls = lab[order]
        n = len(names)
        self._s = np.searchsorted(ls, np.arange(n), side="left")
        self._e = np.searchsorted(ls, np.arange(n), side="right")
        self.lo = np.full((n, 3), np.inf)
        self.hi = np.full((n, 3), -np.inf)
        for k in range(n):
            if self._e[k] > self._s[k]:
                Pk = P[order[self._s[k]:self._e[k]]]
                self.lo[k], self.hi[k] = Pk.min(0), Pk.max(0)
        self.body_nodes = {}
        for k, b in enumerate(body):
            self.body_nodes.setdefault(b, []).append(k)
        self._tree = {}

    def node_points(self, name):
        k = self.index[name]
        return self.P[self._ord[self._s[k]:self._e[k]]].astype(float)

    def ntree(self, k):
        t = self._tree.get(k)
        if t is None:
            from scipy.spatial import cKDTree
            t = cKDTree(self.P[self._ord[self._s[k]:self._e[k]]])
            self._tree[k] = t
        return t

    @classmethod
    def load(cls, glbs, spacing=1.5, exclude=(), cache=True, only_lod_exterior=True):
        paths = [g if os.path.isabs(g) else os.path.join(REPO, g) for g in glbs if g]
        paths = [p for p in paths if os.path.isfile(p)]
        key = hashlib.sha1(json.dumps([[p, os.path.getmtime(p), os.path.getsize(p)] for p in paths] +
                                      [spacing, sorted(exclude), only_lod_exterior]).encode()).hexdigest()[:16]
        cdir = os.path.join(REPO, "build", "cache")
        cf = os.path.join(cdir, f"cable_env_{key}.npz")
        if cache and os.path.isfile(cf):
            z = np.load(cf, allow_pickle=False)
            return cls(z["P"], z["lab"], [str(x) for x in z["names"]], [str(x) for x in z["body"]], spacing)
        Ps, labs, names, body = [], [], [], []
        for path in paths:
            m = V.Model(path)
            parent = {}
            for i, n in enumerate(m.nodes):
                for c in n.get("children", []):
                    parent[c] = i
            for i, n in enumerate(m.nodes):
                nm = n.get("name")
                if n.get("mesh") is None or nm in exclude or nm in names:
                    continue
                if only_lod_exterior and n.get("extras", {}).get("lod") == "internal":
                    continue
                Vv, F = FM._tris(m, [nm], V._mul)
                if len(F) == 0:
                    continue
                S = FM._samples(Vv, F, spacing)[0]
                names.append(nm)
                body.append(body_of(m, i, parent))
                Ps.append(S.astype(np.float32))
                labs.append(np.full(len(S), len(names) - 1, dtype=np.int32))
        P = np.concatenate(Ps)
        lab = np.concatenate(labs)
        if cache:
            os.makedirs(cdir, exist_ok=True)
            for old in os.listdir(cdir):
                if old.startswith("cable_env_") and old != os.path.basename(cf):
                    os.remove(os.path.join(cdir, old))
            np.savez(cf, P=P, lab=lab, names=np.array(names), body=np.array(body))
        return cls(P, lab, names, body, spacing)

    def query(self, pts, K=None, state=None, exclude=(), cap=80.0, points=False, only=None):
        """Nearest obstacle distance (mm) + node per query point, posed by (K, state); `exclude` node names are left
        out (`only`: restrict to these node names).  points=True also returns the nearest surface sample per query
        point in the posed world frame (nan where nothing within `cap`)."""
        Q = np.asarray(pts, dtype=float).reshape(-1, 3)
        best = np.full(len(Q), float(cap))
        who = np.full(len(Q), -1, dtype=np.int64)
        near = np.full((len(Q), 3), np.nan)
        posed = K is not None and state
        ex = {self.index[n] for n in exclude if n in self.index}
        allow = None if only is None else {self.index[n] for n in only if n in self.index}
        for b, ks in self.body_nodes.items():
            Qb = inverse_np(Q, K, b, state) if posed else Q
            qlo, qhi = Qb.min(0) - cap, Qb.max(0) + cap
            for k in ks:
                if k in ex or (allow is not None and k not in allow):
                    continue
                if (self.lo[k] > qhi).any() or (self.hi[k] < qlo).any():
                    continue
                dbox = np.linalg.norm(np.maximum(0.0, np.maximum(self.lo[k] - Qb, Qb - self.hi[k])), axis=1)
                m = dbox < best
                if not m.any():
                    continue
                idx = np.nonzero(m)[0]
                d, j = self.ntree(k).query(Qb[idx], k=1, distance_upper_bound=float(cap))
                ok = np.isfinite(d) & (d < best[idx])
                if not ok.any():
                    continue
                ii = idx[ok]
                best[ii] = d[ok]
                who[ii] = k
                if points:
                    S = self.ntree(k).data[j[ok]].astype(float)
                    near[ii] = forward_np(S, K, b, state) if posed else S
        best[who < 0] = np.inf
        names = [self.names[i] if i >= 0 else None for i in who]
        return (best, names, near) if points else (best, names)
