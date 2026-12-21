"""Cable / hose / harness routes (MODELING-PLAN 5.2 step 14): waypoint lists -> bent-tube centre lines that move
with the chassis.  App frame, mm.  Pure python (no numpy / build123d / bpy): the CAD sweep, the checks and the
runtime re-sweep (src side) all use the same rules.

A route is a list of waypoints {"name", "p": [x, y, z] (rest pose, world), "frame", "kind", "R"?, "bow"?}:
  frame   which rigid body the point rides on:  frame (frame + engine + everything bolted to them),
          steer (bars, triple clamps, headlamp, meter), slider (fork slider, front wheel, caliper),
          swingarm (swingarm, rear wheel, rear caliper)
  kind    end | stub | clamp | guide | tie   -> anchored: the point moves rigidly with its frame
          free                                -> shape point of an unclamped span: blended between the frames of the
                                                 anchored points before / after it (arc-length weight)
  R       preferred bend radius at this corner (mm); default rpref of the route
  bow     direction (rest, world) a free point moves along when the span has spare length in a pose (the cable
          keeps its length: slack is taken up as a bigger loop instead of a straight chord)

Pose state {"steerDeg": a, "frontTravel": mm (+ = compression), "rearTravel": mm (+ = compression)}, same sign rules
as common/chassis_pose.py: steer = rotation about the steering axis (direction a, through chassis.head.bottom),
right-handed about +a; front travel = slider translation along +a; rear travel = swingarm rotation about the pivot
(+Z axis) by the kinematics-table angle.

    K = Kin.from_params(params, kin_json)
    rt = Route(spec)                             spec: {"name", "od", "rmin", "rpref", "waypoints": [...]}
    rest = rt.build(K, {})                       {"points", "route" (exhaust_route.route), "length", "radii", ...}
    pose = rt.build(K, state, length=rest["length"])   free points blended, then bowed (spare length) or pulled
                                                 toward the anchor chords (blend too long) so the cable keeps its length;
                                                 pose["slackMm"] = cable length - taut length in the pose (anchored
                                                 waypoints only, free spans straight): < 0 = the pose stretches it
Bend radii: every interior corner gets min(R_pref, what its two runs allow); a corner whose allowed radius is below
rmin (3 x OD, MODELING-PLAN step 14) is reported in build()["bendViolations"] (the route is still built with the
smaller radius so the checks can measure it).
"""
from __future__ import annotations

import math

from . import exhaust_route as ER

ANCHORED = ("end", "stub", "clamp", "guide", "tie")
FRAMES = ("frame", "steer", "slider", "swingarm")


def _sub(a, b):
    return [a[i] - b[i] for i in range(3)]


def _add(a, b):
    return [a[i] + b[i] for i in range(3)]


def _mul(a, s):
    return [a[i] * s for i in range(3)]


def _dot(a, b):
    return sum(a[i] * b[i] for i in range(3))


def _norm(a):
    return math.sqrt(_dot(a, a))


def _cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def _unit(a):
    n = _norm(a)
    return [a[i] / n for i in range(3)] if n > 1e-12 else [0.0, 0.0, 0.0]


def rot_axis(p, origin, axis, ang):
    """Rodrigues rotation of point p about the line (origin, unit axis) by ang (rad)."""
    v = _sub(p, origin)
    c, s = math.cos(ang), math.sin(ang)
    r = _add(_add(_mul(v, c), _mul(_cross(axis, v), s)), _mul(axis, _dot(axis, v) * (1.0 - c)))
    return _add(origin, r)


def row_at(table, t):
    rows = sorted(table, key=lambda r: r["travel"])
    if t <= rows[0]["travel"]:
        return rows[0]
    if t >= rows[-1]["travel"]:
        return rows[-1]
    for a, b in zip(rows, rows[1:]):
        if a["travel"] <= t <= b["travel"]:
            f = (t - a["travel"]) / (b["travel"] - a["travel"]) if b["travel"] > a["travel"] else 0.0
            return {"swingarm": a["swingarm"] + (b["swingarm"] - a["swingarm"]) * f}
    return rows[-1]


class Kin:
    """Rigid-body motion of the four route frames (steer / slider / swingarm about the rest pose)."""

    def __init__(self, steer_origin, steer_axis, pivot, table):
        self.O = [float(c) for c in steer_origin]
        self.a = _unit([float(c) for c in steer_axis])
        self.pivot = [float(c) for c in pivot]
        self.table = table

    @classmethod
    def from_params(cls, params, kin):
        def mm(k):
            r = params[k]
            v = r.get("v", r.get("value"))
            return [float(c) * (1000.0 if r.get("unit") == "m" else 1.0) for c in v]
        return cls(mm("chassis.head.bottom"), params["chassis.steering_axis.direction"].get("v") or
                   params["chassis.steering_axis.direction"]["value"], mm("chassis.swingarm.pivot"),
                   (kin or {}).get("table") or [])

    def swingarm_angle(self, rear_mm):
        if not self.table or not rear_mm:
            return 0.0
        return float(row_at(self.table, rear_mm / 1000.0)["swingarm"])

    def xform(self, p, frame, state):
        """Rest-pose world point p riding on `frame` -> posed world point."""
        p = [float(c) for c in p]
        if frame in ("steer", "slider"):
            if frame == "slider":
                p = _add(p, _mul(self.a, float(state.get("frontTravel", 0.0))))
            ang = math.radians(float(state.get("steerDeg", 0.0)))
            if ang:
                p = rot_axis(p, self.O, self.a, ang)
            return p
        if frame == "swingarm":
            ang = self.swingarm_angle(float(state.get("rearTravel", 0.0)))
            if ang:
                p = rot_axis(p, self.pivot, [0.0, 0.0, 1.0], ang)
            return p
        return p

    def xdir(self, v, frame, state):
        o = [0.0, 0.0, 0.0] if frame not in ("steer", "slider") else self.O
        o2 = self.xform(o, frame, {**state, "frontTravel": 0.0})
        q = self.xform(_add(o, v), frame, {**state, "frontTravel": 0.0})
        return _sub(q, o2)

    def inverse(self, p, frame, state):
        """Posed world point -> rest-pose coordinates of `frame` (for obstacle queries in a body's rest frame)."""
        p = [float(c) for c in p]
        if frame in ("steer", "slider"):
            ang = math.radians(float(state.get("steerDeg", 0.0)))
            if ang:
                p = rot_axis(p, self.O, self.a, -ang)
            if frame == "slider":
                p = _sub(p, _mul(self.a, float(state.get("frontTravel", 0.0))))
            return p
        if frame == "swingarm":
            ang = self.swingarm_angle(float(state.get("rearTravel", 0.0)))
            if ang:
                p = rot_axis(p, self.pivot, [0.0, 0.0, 1.0], -ang)
            return p
        return p


def polyline_length(P):
    return sum(_norm(_sub(P[i + 1], P[i])) for i in range(len(P) - 1))


def fit_radii(P, rpref, rmin):
    """Per interior corner: preferred radius shrunk so that neighbouring arcs never overlap on a run (each run is
    shared in proportion to the tangent lengths the two corners want).  -> (radii, [violations])."""
    n = len(P)
    th, want = [], []
    for k in range(1, n - 1):
        u_in = _unit(_sub(P[k], P[k - 1]))
        u_out = _unit(_sub(P[k + 1], P[k]))
        t = math.acos(max(-1.0, min(1.0, _dot(u_in, u_out))))
        th.append(t)
        want.append(rpref[k - 1] * math.tan(t / 2.0) if t > 1e-6 else 0.0)
    tl = list(want)
    for k in range(n - 1):                          # run k joins corner k (index k-1) and corner k+1 (index k)
        L = _norm(_sub(P[k + 1], P[k])) * 0.999
        a = tl[k - 1] if k >= 1 else 0.0
        b = tl[k] if k <= n - 3 else 0.0
        if a + b > L and a + b > 0:
            s = L / (a + b)
            if k >= 1:
                tl[k - 1] = min(tl[k - 1], a * s)
            if k <= n - 3:
                tl[k] = min(tl[k], b * s)
    radii, bad = [], []
    for i, t in enumerate(th):
        R = tl[i] / math.tan(t / 2.0) if t > 1e-6 else rpref[i]
        R = min(R, rpref[i])
        radii.append(R)
        if t > math.radians(0.5) and R < rmin - 1e-6:
            bad.append({"corner": i + 1, "radiusMm": round(R, 2), "rminMm": rmin, "turnDeg": round(math.degrees(t), 1)})
    return radii, bad


class Route:
    def __init__(self, spec):
        self.spec = spec
        self.name = spec["name"]
        self.od = float(spec["od"])
        self.rmin = float(spec.get("rmin", 3.0 * self.od))
        self.rpref = float(spec.get("rpref", max(1.6 * self.rmin, self.rmin + 10.0)))
        self.wps = spec["waypoints"]
        for w in self.wps:
            if w.get("frame", "frame") not in FRAMES:
                raise ValueError(f"{self.name}/{w.get('name')}: unknown frame {w.get('frame')!r}")
        P = [w["p"] for w in self.wps]
        acc = [0.0]
        for i in range(len(P) - 1):
            acc.append(acc[-1] + _norm(_sub(P[i + 1], P[i])))
        self.acc = acc

    def anchored(self, i):
        return self.wps[i].get("kind", "free") in ANCHORED

    def _blend(self, K, i, state):
        w = self.wps[i]
        p = w["p"]
        if self.anchored(i):
            return K.xform(p, w.get("frame", "frame"), state)
        a = max((j for j in range(i) if self.anchored(j)), default=None)
        b = min((j for j in range(i + 1, len(self.wps)) if self.anchored(j)), default=None)
        fa = self.wps[a].get("frame", "frame") if a is not None else None
        fb = self.wps[b].get("frame", "frame") if b is not None else None
        if fa is None and fb is None:
            return K.xform(p, w.get("frame", "frame"), state)
        if fa is None or fb is None or fa == fb:
            return K.xform(p, fa or fb, state)
        f = (self.acc[i] - self.acc[a]) / max(1e-9, self.acc[b] - self.acc[a])
        f = f * f * (3.0 - 2.0 * f)                                  # smoothstep: tangent continuity at the anchors
        pa, pb = K.xform(p, fa, state), K.xform(p, fb, state)
        return _add(_mul(pa, 1.0 - f), _mul(pb, f))

    def _bow_dir(self, K, i, state):
        w = self.wps[i]
        v = w.get("bow")
        if not v or self.anchored(i):
            return None
        a = max((j for j in range(i) if self.anchored(j)), default=None)
        fr = self.wps[a].get("frame", "frame") if a is not None else w.get("frame", "frame")
        return _unit(K.xdir(v, fr, state))

    def radii_for(self, P):
        rp = [float(w.get("R", self.rpref)) for w in self.wps[1:-1]]
        return fit_radii(P, rp, self.rmin)

    def _route(self, P):
        radii, bad = self.radii_for(P)
        return ER.route(P, radii), radii, bad

    def taut(self, K, state):
        """Anchored waypoints only, posed: the shortest the cable can be in this pose (its free spans pulled
        straight) -> (points, length).  Rest length >= max over poses of this length = no pose stretches it."""
        P = [K.xform(w["p"], w.get("frame", "frame"), state) for i, w in enumerate(self.wps) if self.anchored(i)]
        if len(P) < 2:
            return P, 0.0
        r, _, _ = self._route(P)
        return P, r["length"]

    def _taut_targets(self, P):
        """Per free point: the point at the same arc fraction on the straight line between its posed anchors."""
        T = []
        for i in range(len(self.wps)):
            if self.anchored(i):
                T.append(None)
                continue
            a = max((j for j in range(i) if self.anchored(j)), default=None)
            b = min((j for j in range(i + 1, len(self.wps)) if self.anchored(j)), default=None)
            if a is None or b is None:
                T.append(None)
                continue
            f = (self.acc[i] - self.acc[a]) / max(1e-9, self.acc[b] - self.acc[a])
            T.append(_add(P[a], _mul(_sub(P[b], P[a]), f)))
        return T

    # ---------------------------------------------------------------- per-span length model
    def anchors(self):
        return [i for i in range(len(self.wps)) if self.anchored(i)]

    @staticmethod
    def _plen(P, a, b):
        return sum(_norm(_sub(P[i + 1], P[i])) for i in range(a, b))

    def span_rest(self):
        """Rest polyline length of every span between consecutive anchored waypoints: the cable cannot slide through
        its clamps / guides / ties, so each span keeps this length in every pose."""
        P0 = [w["p"] for w in self.wps]
        A = self.anchors()
        return [(a, b, self._plen(P0, a, b)) for a, b in zip(A[:-1], A[1:])]

    def span_taut(self, K, state):
        A = self.anchors()
        Pa = {i: K.xform(self.wps[i]["p"], self.wps[i].get("frame", "frame"), state) for i in A}
        return [(a, b, _norm(_sub(Pa[b], Pa[a]))) for a, b in zip(A[:-1], A[1:])]

    def span_slack(self, K, state):
        """Per span: rest length - straight anchor-to-anchor distance in `state` (negative = the pose stretches it)."""
        rest = self.span_rest()
        tt = self.span_taut(K, state)
        return [(a, b, L - t) for (a, b, L), (_, _, t) in zip(rest, tt)]

    def _fit_span(self, K, state, P, a, b, Lr, dirs):
        """Free points of span a..b moved so the span polyline length is Lr: bowed along their bow directions
        (excess) or pulled toward the anchor chord (short)."""
        free = list(range(a + 1, b))
        if not free:
            return P
        Lp = self._plen(P, a, b)
        if abs(Lr - Lp) < 0.05:
            return P
        if Lr < Lp:
            acc = self.acc
            T = {i: _add(P[a], _mul(_sub(P[b], P[a]), (acc[i] - acc[a]) / max(1e-9, acc[b] - acc[a]))) for i in free}

            def at_t(t):
                Q = list(P)
                for i in free:
                    Q[i] = _add(P[i], _mul(_sub(T[i], P[i]), t))
                return Q
            lo, hi = 0.0, 1.0
            for _ in range(36):
                mid = 0.5 * (lo + hi)
                if self._plen(at_t(mid), a, b) > Lr:
                    lo = mid
                else:
                    hi = mid
            return at_t(hi)
        fd = [i for i in free if dirs[i]]
        if not fd:
            return P
        acc = self.acc
        # bow profile sin(pi f) over the span (f = rest arc fraction): no kink next to the anchors
        wt = {i: max(0.15, math.sin(math.pi * (acc[i] - acc[a]) / max(1e-9, acc[b] - acc[a]))) for i in fd}

        def at(sv):
            Q = list(P)
            for i in fd:
                Q[i] = _add(P[i], _mul(dirs[i], sv * wt[i]))
            return Q
        lo, hi = 0.0, 5.0
        while self._plen(at(hi), a, b) < Lr and hi < 400.0:
            lo, hi = hi, hi * 2.0
        for _ in range(36):
            mid = 0.5 * (lo + hi)
            if self._plen(at(mid), a, b) < Lr:
                lo = mid
            else:
                hi = mid
        return at(hi)

    def build(self, K, state, length=None):
        """Route in `state`.  length None: the blended shape as is.  Posed with a length (any value: the flag of
        a fixed cable): every span between anchors keeps its rest length (bow / pull-in per span) and slackMm =
        the smallest span slack.  At rest with a length: the free points bow as one to reach that total length
        (used to lengthen a route)."""
        P = [self._blend(K, i, state) for i in range(len(self.wps))]
        r, radii, bad = self._route(P)
        out = {"points": P, "route": r, "radii": radii, "bendViolations": bad, "length": r["length"], "bow": 0.0}
        if length is None:
            return out
        dirs = [self._bow_dir(K, i, state) for i in range(len(self.wps))]
        if state and any(state.values()):
            Q = list(P)
            for a, b, Lr in self.span_rest():
                Q = self._fit_span(K, state, Q, a, b, Lr, dirs)
            rr, ra, bb = self._route(Q)
            out.update({"points": Q, "route": rr, "radii": ra, "bendViolations": bb, "length": rr["length"]})
            sl = self.span_slack(K, state)
            mv = [x[2] for x in sl if self.wps[x[0]].get("frame", "frame") != self.wps[x[1]].get("frame", "frame")]
            out["slackMm"] = min(mv or [x[2] for x in sl] or [0.0])
            out["spanSlack"] = [(self.wps[a].get("name"), self.wps[b].get("name"), round(v, 1)) for a, b, v in sl
                                if self.wps[a].get("frame", "frame") != self.wps[b].get("frame", "frame")]
            return out
        out["slackMm"] = length - self.taut(K, state)[1]
        excess = length - r["length"]
        if excess <= 0.05 or not any(dirs):
            return out
        lo, hi = 0.0, 5.0

        def at(s):
            Q = [_add(P[i], _mul(dirs[i], s)) if dirs[i] else P[i] for i in range(len(P))]
            rr, ra, bb = self._route(Q)
            return Q, rr, ra, bb
        while True:                                  # grow the bracket until the bowed route is long enough
            Q, rr, ra, bb = at(hi)
            if rr["length"] >= length or hi > 400.0:
                break
            lo, hi = hi, hi * 2.0
        for _ in range(40):
            mid = 0.5 * (lo + hi)
            Q, rr, ra, bb = at(mid)
            if rr["length"] < length:
                lo = mid
            else:
                hi = mid
        Q, rr, ra, bb = at(lo)
        out.update({"points": Q, "route": rr, "radii": ra, "bendViolations": bb, "length": rr["length"], "bow": lo})
        return out

    def lengthen_spans(self, K, poses, margin=3.0):
        """Rest waypoints with every span bowed (along the free points' bow directions) to at least
        max over poses of its straight anchor-to-anchor length + margin.  -> (waypoints, [(a, b, required)])."""
        P = [list(w["p"]) for w in self.wps]
        dirs = [self._bow_dir(K, i, {}) for i in range(len(self.wps))]
        req = []
        for (a, b, Lr) in self.span_rest():
            need = max([t for st in poses for (aa, bb_, t) in self.span_taut(K, st) if aa == a] + [0.0]) + margin
            req.append((a, b, round(need, 2)))
            if Lr < need:
                P = self._fit_span(K, {}, P, a, b, need, dirs)
        wps = [dict(w, p=[float(c) for c in p]) for w, p in zip(self.wps, P)]
        return wps, req


def describe_waypoints(spec):
    return [{"name": w.get("name"), "mm": [round(float(c), 2) for c in w["p"]], "frame": w.get("frame", "frame"),
             "kind": w.get("kind", "free"), **({"bow": w["bow"]} if w.get("bow") else {}),
             **({"R": w["R"]} if w.get("R") else {}), **({"touch": list(w["touch"])} if w.get("touch") else {}),
             **({"win": w["win"]} if w.get("win") is not None else {})} for w in spec["waypoints"]]
