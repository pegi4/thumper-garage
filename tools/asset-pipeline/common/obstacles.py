"""Obstacle field for routing and clearance checks (exhaust / intake / drivetrain packages, MODELING-PLAN 6 X1, FR3).

    F = Field(spacing=1.5)
    F.add_glb("build/dr650se.raw.glb", pose={"rearTravel": "bottom"}, exclude=[...])   # rolling chassis, posed
    F.add_glb("build/dr650se_engine_exterior.raw.glb")
    F.add_box("oil_cooler_keepout", centre_mm, size_mm, yaw_deg)                        # analytic keep-out (slab)
    d, node, at = F.query(points_mm)          # nearest obstacle surface distance per point (mm) + node + point
Surfaces are sampled densely (common/frame_measures._samples) so the distance error is <= spacing / 2 plus the
tessellation chord.  World frame = app frame (mm).  Poses use common/chassis_pose.py (same rules as chassis_check).
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
if PIPE not in sys.path:
    sys.path.insert(0, PIPE)

import validate as V                               # noqa: E402
from common import chassis_pose as CP              # noqa: E402
from common import frame_measures as FM            # noqa: E402
from common import glb as G                        # noqa: E402
from common import params as PR                    # noqa: E402


def pose_overrides(model, bike, state):
    """{node: local 4x4} for a chassis state {"rearTravel": m | "bottom" | "topout", "frontTravel": ..., "steerDeg"}."""
    params = PR.load(bike)
    kin = json.load(open(os.path.join(REPO, "public", "models", f"{bike}_swingarm_shock.kinematics.json")))
    sag = float(params["geom.fork.static_sag"]["v"]) / 1000.0
    ftrav = float(params["chassis.travel.front"]["v"])
    ftrav = ftrav / 1000.0 if ftrav > 5 else ftrav
    st = {}
    for k, v in state.items():
        if k == "rearTravel":
            st[k] = kin["bottomOut"]["travel"] if v == "bottom" else kin["topOut"]["travel"] if v == "topout" else v
        elif k == "frontTravel":
            st[k] = ftrav - sag if v == "bottom" else -sag if v == "topout" else v
        else:
            st[k] = v
    rest_local = {n: G.local_matrix(model.nodes[model.index(n)]) for n in CP.POSED_NODES if model.index(n) is not None}
    D = model.origin("rig_linkage")
    spi = model.index("rear_shock_spring")
    spring_m = float(model.nodes[spi]["extras"]["springRestMm"]) / 1000.0 if spi is not None else None
    return CP.overrides(rest_local, kin, st, linkage_origin=(D[0], D[1]), spring_rest_m=spring_m), st


def world_with(model, over):
    nodes = model.nodes
    out = {}
    ident = [[1 if i == j else 0 for j in range(4)] for i in range(4)]

    def walk(i, parent):
        n = nodes[i]
        L = over.get(n.get("name")) if over else None
        m = V._mul(parent, L if L is not None else G.local_matrix(n))
        out[i] = m
        for c in n.get("children", []):
            walk(c, m)
    for r in G._roots(model.gltf):
        walk(r, ident)
    return out


class Field:
    def __init__(self, spacing=1.5):
        self.spacing = spacing
        self.P, self.lab, self.names = [], [], []
        self.tris = {}
        self._tree = None

    def _push(self, name, S):
        self.names.append(name)
        self.P.append(S)
        self.lab.append(np.full(len(S), len(self.names) - 1, dtype=np.int32))
        self._tree = None

    def add_glb(self, path, pose=None, bike="dr650se", only=None, exclude=(), prefix=""):
        m = V.Model(os.path.join(REPO, path) if not os.path.isabs(path) else path)
        state = None
        if pose:
            over, state = pose_overrides(m, bike, pose)
            m.world = world_with(m, over)
        names = [n["name"] for n in m.nodes if n.get("mesh") is not None]
        for nm in names:
            if (only is not None and nm not in only) or nm in exclude:
                continue
            Vv, F = FM._tris(m, [nm], V._mul)
            if len(F) == 0:
                continue
            S = FM._samples(Vv, F, self.spacing)[0]
            self._push(prefix + nm, np.concatenate([Vv, S]))
            self.tris[prefix + nm] = (Vv, F)
        return state

    def add_box(self, name, centre, size, yaw_deg=0.0):
        """Rectangular slab (mm): size (sx, sy, sz) in its own frame, rotated yaw_deg about +Y, at centre."""
        sx, sy, sz = size
        h = self.spacing
        pts = []
        for ax in range(3):
            o = [a for a in range(3) if a != ax]
            n0 = max(2, int(size[o[0]] / h) + 1)
            n1 = max(2, int(size[o[1]] / h) + 1)
            g0 = np.linspace(-size[o[0]] / 2, size[o[0]] / 2, n0)
            g1 = np.linspace(-size[o[1]] / 2, size[o[1]] / 2, n1)
            A, B = np.meshgrid(g0, g1)
            for s in (-1, 1):
                q = np.zeros((A.size, 3))
                q[:, o[0]] = A.ravel()
                q[:, o[1]] = B.ravel()
                q[:, ax] = s * size[ax] / 2
                pts.append(q)
        Q = np.concatenate(pts)
        a = math.radians(yaw_deg)
        R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
        self._push(name, Q @ R.T + np.asarray(centre, dtype=float))

    def tree(self):
        if self._tree is None:
            from scipy.spatial import cKDTree
            self._all = np.concatenate(self.P)
            self._lab = np.concatenate(self.lab)
            self._tree = cKDTree(self._all)
        return self._tree

    def query(self, pts, k=1):
        t = self.tree()
        d, j = t.query(np.asarray(pts, dtype=float), k=1)
        return d, [self.names[self._lab[i]] for i in j], self._all[j]

    def node_tree(self, lab):
        """cKDTree over one obstacle node's samples (cached)."""
        if not hasattr(self, "_ntrees"):
            self._ntrees, self._nbox = {}, {}
        t = self._ntrees.get(lab)
        if t is None:
            from scipy.spatial import cKDTree
            Q = self.P[lab]
            t = self._ntrees[lab] = cKDTree(Q)
            self._nbox[lab] = (Q.min(axis=0), Q.max(axis=0))
        return t

    def nearest_in_node(self, lab, P, radius):
        """(min distance, index into P) from P to obstacle node `lab`, or (inf, -1) if none within radius.
        One k=1 query per point with an upper bound: memory is O(len(P)), never O(neighbours)."""
        t = self.node_tree(lab)
        lo, hi = self._nbox[lab]
        plo, phi = P.min(axis=0), P.max(axis=0)
        gap = np.maximum(0.0, np.maximum(lo - phi, plo - hi))
        if float(np.linalg.norm(gap)) > radius:          # bounding boxes farther apart than radius
            return math.inf, -1
        d, _ = t.query(P, k=1, distance_upper_bound=radius * (1 + 1e-12) + 1e-9)
        i = int(np.argmin(d))
        return (float(d[i]), i) if np.isfinite(d[i]) else (math.inf, -1)

    def nearest_by_node(self, pts, radius):
        """{node: min distance} for every obstacle node within `radius` mm of any of pts."""
        P = np.asarray(pts, dtype=float)
        out = {}
        if not len(P):
            return out
        for lab, nm in enumerate(self.names):
            v, _ = self.nearest_in_node(lab, P, radius)
            if v <= radius and v < out.get(nm, 1e9):
                out[nm] = v
        return out
