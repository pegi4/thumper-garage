"""Environment of the bodywork package (MODELING-PLAN 5.2 step 12): the surfaces the panels mount to / must clear,
from the built package exports (rolling chassis, engine exterior, intake, exhaust) in WORLD app mm, rest pose.

    E = Env.load(repo)                       # cached in build/cad/<bike>/bodywork/env.npz
    t = E.ray(origin, direction, names)      # first hit distance (mm) along a unit ray, or inf
    z = E.zmax(box, side, names=None)        # max |z| of surface samples inside an x/y box on one side
    y = E.ytop(x, zlim, names)               # highest surface sample in a thin x slab with |z| <= zlim

Pure numpy after the cache is written; the first build reads the GLBs through validate.Model (asset venv).
"""
from __future__ import annotations

import math
import os
import sys

import numpy as np

SOURCES = ["build/dr650se_chassis.raw.glb", "build/dr650se_engine_exterior.raw.glb", "build/dr650se_intake.raw.glb",
           "build/dr650se_exhaust.raw.glb"]
# moving with the steering / front wheel: never a mount or a static obstacle of frame-fixed bodywork
STEER_PREFIX = ("fork_", "inner_tube", "outer_tube", "front_fork", "slide_metal", "damper_rod", "rebound_",
                "oil_lock", "axle_holder", "brake_hose_clamp", "steering_", "under_bracket", "upper_bracket",
                "handle", "headlamp_bracket", "side_reflector", "brake_hose_guide", "tyre_front", "rim_front",
                "spokes_front", "hub_front", "tube_front", "disc_front", "caliper_front", "mc_", "knuckle_",
                "grip_", "throttle_", "clutch_", "brake_lever", "rear_view_mirror", "front_brake_switch",
                "brake_union_front", "brake_washers_front", "handlebar", "tube_protector_front", "fork_boot")


class Env:
    def __init__(self, data):
        self.names = sorted({k[:-3] for k in data if k.endswith("__V")})
        self.V = {n: data[n + "__V"].astype(np.float64) for n in self.names}
        self.F = {n: data[n + "__F"].astype(np.int64) for n in self.names}
        self.S = {n: data[n + "__S"].astype(np.float64) for n in self.names if n + "__S" in data}

    @classmethod
    def load(cls, repo, cache=None, spacing=3.0):
        cache = cache or os.path.join(repo, "build", "cad", "dr650se", "bodywork", "env.npz")
        srcs = [os.path.join(repo, s) for s in SOURCES]
        if os.path.exists(cache) and all(os.path.getmtime(cache) >= os.path.getmtime(s) for s in srcs):
            return cls(dict(np.load(cache)))
        pipe = os.path.join(repo, "tools", "asset-pipeline")
        if pipe not in sys.path:
            sys.path.insert(0, pipe)
        import validate as V                       # noqa: E402
        from common import frame_measures as FM    # noqa: E402
        out = {}
        for s in srcs:
            m = V.Model(s)
            for n in m.nodes:
                nm = n.get("name")
                if n.get("mesh") is None:
                    continue
                Vv, F = FM._tris(m, [nm], V._mul)
                if len(F) == 0 or Vv[:, 1].max() < 450.0:
                    continue
                S = FM._samples(Vv, F, spacing)[0]
                out[nm + "__V"] = Vv.astype(np.float32)
                out[nm + "__F"] = F.astype(np.int32)
                out[nm + "__S"] = S.astype(np.float32)
        os.makedirs(os.path.dirname(cache), exist_ok=True)
        np.savez_compressed(cache, **out)
        return cls(out)

    def static_names(self):
        return [n for n in self.names if not n.startswith(STEER_PREFIX)]

    def pick(self, names):
        if names is None:
            return self.static_names()
        if isinstance(names, str):
            names = [names]
        out = []
        for p in names:
            out += [n for n in self.names if n == p or (p.endswith("*") and n.startswith(p[:-1]))]
        return out

    # ------------------------------------------------------------------ queries
    def ray(self, o, d, names=None, tmax=1e9):
        """First intersection distance along the unit ray o + t d with the named meshes (Moller-Trumbore)."""
        o = np.asarray(o, float)
        d = np.asarray(d, float)
        d = d / np.linalg.norm(d)
        best = math.inf
        for n in self.pick(names):
            V, F = self.V[n], self.F[n]
            lo, hi = V.min(0), V.max(0)
            # slab test against the node bbox
            with np.errstate(divide="ignore", invalid="ignore"):
                t0 = (lo - o) / d
                t1 = (hi - o) / d
            tn = np.nanmax(np.minimum(t0, t1))
            tf = np.nanmin(np.maximum(t0, t1))
            if tf < max(tn, 0.0) or tn > min(best, tmax):
                continue
            a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
            e1, e2 = b - a, c - a
            p = np.cross(d, e2)
            det = (e1 * p).sum(1)
            ok = np.abs(det) > 1e-12
            inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
            s = o - a
            u = (s * p).sum(1) * inv
            q = np.cross(s, e1)
            v = (q * d).sum(1) * inv
            t = (q * e2).sum(1) * inv
            hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-6) & (t < tmax)
            if hit.any():
                best = min(best, float(t[hit].min()))
        return best

    def samples(self, names=None):
        ns = self.pick(names)
        if not ns:
            return np.zeros((0, 3)), []
        P = np.concatenate([self.S[n] for n in ns])
        lab = np.concatenate([np.full(len(self.S[n]), i) for i, n in enumerate(ns)])
        return P, (ns, lab)

    def zmax(self, x0, x1, y0, y1, side, names=None, exclude=()):
        """Largest outward |z| (side +1 right / -1 left) of surface samples in the box; -inf if none."""
        P, (ns, lab) = self.samples(names)
        k = (P[:, 0] >= x0) & (P[:, 0] <= x1) & (P[:, 1] >= y0) & (P[:, 1] <= y1) & (P[:, 2] * side > 0)
        if exclude:
            bad = np.array([n in exclude for n in ns])
            k &= ~bad[lab]
        if not k.any():
            return -math.inf
        return float((P[k, 2] * side).max())

    def _pts(self, names):
        ns = self.pick(names)
        if not ns:
            return np.zeros((0, 3))
        return np.concatenate([np.concatenate([self.V[n], self.S[n]]) if n in self.S else self.V[n] for n in ns])

    def zmax_disk(self, x, y, r, side, names=None):
        """Largest outward |z| of surface points (vertices + samples) within the disk |(x, y) - p| <= r."""
        P = self._pts(names)
        k = ((P[:, 0] - x) ** 2 + (P[:, 1] - y) ** 2 <= r * r) & (P[:, 2] * side > 0)
        return float((P[k, 2] * side).max()) if k.any() else -math.inf

    def ytop_disk(self, x, z, r, names=None):
        """Highest surface point (vertices + samples) within the disk |(x, z) - p| <= r (a part seated from above)."""
        P = self._pts(names)
        k = (P[:, 0] - x) ** 2 + (P[:, 2] - z) ** 2 <= r * r
        return float(P[k, 1].max()) if k.any() else -math.inf

    def ytop(self, x0, x1, zlim, names=None, z0=None):
        """Highest surface sample in the slab x0..x1 with |z| <= zlim (or z0 <= |z| <= zlim)."""
        P, _ = self.samples(names)
        az = np.abs(P[:, 2])
        k = (P[:, 0] >= x0) & (P[:, 0] <= x1) & (az <= zlim)
        if z0 is not None:
            k &= az >= z0
        return float(P[k, 1].max()) if k.any() else -math.inf

    def zfield(self, xs, ys, side, cell, names=None, exclude=()):
        """Grid of outward max |z| over cells (x +- cell/2, y +- cell/2); -inf where empty."""
        P, (ns, lab) = self.samples(names)
        k = P[:, 2] * side > 0
        if exclude:
            bad = np.array([n in exclude for n in ns])
            k &= ~bad[lab]
        P = P[k]
        h = cell / 2.0
        P = P[(P[:, 0] >= xs[0] - h) & (P[:, 0] <= xs[-1] + h) & (P[:, 1] >= ys[0] - h) & (P[:, 1] <= ys[-1] + h)]
        Z = np.full((len(xs), len(ys)), -np.inf)
        for i, x in enumerate(xs):
            Px = P[np.abs(P[:, 0] - x) <= h]
            for j, y in enumerate(ys):
                q = Px[np.abs(Px[:, 1] - y) <= h]
                if len(q):
                    Z[i, j] = float((q[:, 2] * side).max())
        return Z


# ---------------------------------------------------------------------- M3 interface: the electrical package
ELEC_GLB = "build/dr650se_electrical.raw.glb"


def node_boxes(repo, rel, names):
    """{node: [(lo[3], hi[3]) world mm, one per GPU instance]} of the named mesh nodes of a raw package GLB ({} when
    the file is missing).  The electrical package is built against the M1 + M2 base bike (no bodywork), so the
    bodywork cuts its seats / pockets around the parts it carries (M3 integration, dr-m3-assemble 2026-12-18)."""
    path = os.path.join(repo, rel)
    if not os.path.isfile(path):
        return {}
    pipe = os.path.join(repo, "tools", "asset-pipeline")
    if pipe not in sys.path:
        sys.path.insert(0, pipe)
    import validate as V                       # noqa: E402
    from common import frame_measures as FM    # noqa: E402
    from common import glb as G                # noqa: E402
    m = V.Model(path)
    out = {}
    for n in names:
        if m.index(n) is None:
            continue
        for M, mi, _ in FM._node_meshes(m, n, V._mul):
            P = np.asarray(G.positions(m.gltf, m.bin, mi), dtype=float)
            Q = (P @ M[:3, :3].T + M[:3, 3]) * 1000.0
            out.setdefault(n, []).append((Q.min(0), Q.max(0)))
    return out
