"""DR650SE cable / hose / harness routing (MODELING-PLAN 5.2 step 14): relax the seed waypoints of
params/dr650se/_geom_cables.json against the built bike and write params/dr650se/_cables_routes.json.

    tools/heavy.sh .asset-venv/bin/python -I tools/asset-pipeline/pilot/dr650se_cables_route.py [--only name,..]

Per route (seed order = priority; static routes first, then the moving ones so they see every static route):
  1. snap   ends with {"snap": {node, from}} move onto the surface point of `node` nearest to `from`; a stub is added
            1.5 x OD out along the surface normal (the cable leaves the part square)
  2. relax  free waypoints are pushed out of collisions: obstacle = every exterior mesh of the bike (common/cable_env,
            1.5 mm surface samples) + every route solved before (radius sum + 1 mm); clear = r + 1.5 mm to meshes.
            Samples within the window of an anchored waypoint skip the nodes the waypoint touches (its mount).
            Pushes are spread over the neighbouring free waypoints with an arc-length hat weight; persistent
            collisions in a long run get a new free waypoint.  Steering / suspension routes evaluate every pose of
            geom.cables.poses as well (pose pushes mapped back to the rest frame of the waypoint's carrier).
  3. length a moving route's rest length >= max over poses of its taut length (anchored waypoints only, free spans
            straight) + 5 mm, taken up as a bow at rest (cable_route.Route.build(length=...)): no pose stretches it.
Output records are `derived` (inputs: the seeds + the GLBs probed); the check (pilot/dr650se_cables_check.py)
re-measures everything independently.
"""
import argparse
import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
sys.path.insert(0, PIPE)
sys.path.insert(0, os.path.join(PIPE, "cad"))

import numpy as np                                   # noqa: E402
from scipy.spatial import cKDTree                    # noqa: E402

from common import params as PR                      # noqa: E402
from common import cable_env as CE                   # noqa: E402
from lib import cable_route as CR                    # noqa: E402
from lib import exhaust_route as ER                  # noqa: E402

GLBS = ["build/dr650se_base.raw.glb", "build/dr650se_electrical.raw.glb", "build/dr650se_bodywork.raw.glb"]  # base: the bike without the M3 packages (blender/dr650se.py)
OUT = os.path.join(PIPE, "params", "dr650se", "_cables_routes.json")
KIN = os.path.join(REPO, "public", "models", "dr650se_swingarm_shock.kinematics.json")
M_ENV, M_CAB = 1.0, 0.8                             # solver margins (check thresholds: r + 1.0 / radius sum + 0.5)
STEP = 2.0


def V(rec):
    return rec.get("v", rec.get("value"))


def load_inputs():
    P = PR.load("dr650se")
    seeds = V(P["geom.cables.routes.seed"])
    sizes = {k.split(".")[-1]: V(r) for k, r in P.items() if k.startswith("geom.cables.size.")}
    poses = V(P["geom.cables.poses"])
    K = CR.Kin.from_params(P, json.load(open(KIN)))
    return P, seeds, sizes, poses, K


def samples(rt_out):
    fr = ER.frames(rt_out["route"], STEP)
    pts = np.array([p for p, _ in fr], dtype=float)
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    s = np.concatenate([[0.0], np.cumsum(seg)])
    return pts, s


def wp_arc(pts, s, wps_pts):
    """Arc position of each waypoint = arc length of the route sample nearest to it (monotone search)."""
    out, j0 = [], 0
    for p in wps_pts:
        d = np.linalg.norm(pts[j0:] - np.asarray(p), axis=1)
        j = j0 + int(np.argmin(d))
        out.append(float(s[j]))
        j0 = j
    return out


def window(w, od):
    if w.get("win") is not None:
        return float(w["win"])
    k = w.get("kind", "free")
    if k in ("end", "stub"):
        return 1.5 * od + 10.0
    if k in ("guide", "clamp"):
        return od + 8.0
    return 0.0


class Others:
    """Samples of the routes solved so far, per pose key ('rest' + json of the state), for cable-cable clearance."""

    def __init__(self):
        self.by_pose = {}

    def add(self, key, pts, r, group, name):
        self.by_pose.setdefault(key, []).append((pts, r, group, name))

    def query(self, key, Q, group):
        lst = [x for x in self.by_pose.get(key, self.by_pose.get("rest", [])) if not (group == "harness" and x[2] == "harness")]
        if not lst:
            return None
        P = np.concatenate([x[0] for x in lst])
        Rr = np.concatenate([np.full(len(x[0]), x[1]) for x in lst])
        nm = sum([[x[3]] * len(x[0]) for x in lst], [])
        d, j = cKDTree(P).query(Q, k=1)
        return d - Rr[j], P[j], [nm[i] for i in j]


def pose_key(state):
    return "rest" if not state else json.dumps(state, sort_keys=True)


def refit_plan(previous, seed):
    """Move the front union and taper its translation to zero at the first guide."""
    anchors = [i for i, w in enumerate(previous) if w["kind"] in CR.ANCHORED]
    fixed = [w for w in seed if w["kind"] in CR.ANCHORED]
    names = [(w["name"], w["kind"], w.get("frame")) for w in fixed]
    if names != [(previous[i]["name"], previous[i]["kind"], previous[i].get("frame")) for i in anchors]:
        raise ValueError("Anchor identities or carriers changed. Recompute the route.")
    if anchors[:2] != [0, 1] or [a[:2] for a in names[:3]] != [
            ("mc", "end"), ("mc_out", "stub"), ("clip_in", "guide")]:
        raise ValueError("Expected the front hose from the banjo to the bracket clip")
    for route in (previous, fixed):
        pts = np.asarray([w["p"] for w in route], dtype=float)
        if pts.shape != (len(route), 3) or not np.isfinite(pts).all():
            raise ValueError("Invalid hose coordinates")
    shifts = np.asarray([w["p"] for w in fixed]) - np.asarray([previous[i]["p"] for i in anchors])
    if not np.allclose(shifts[0], shifts[1], rtol=0, atol=1e-5):
        raise ValueError("The end and stub must translate together")
    if np.any(np.abs(shifts[2:]) > 1e-5):
        raise ValueError("Downstream attachments moved. Recompute the route.")
    split = anchors[2]
    result = [dict(w) for w in previous]
    if not np.any(shifts[:2]):
        return result
    for i in range(2):
        result[i]["p"] = list(fixed[i]["p"])
    for i in range(2, split):
        weight = (split - i) / (split - 2)
        result[i]["p"] = np.round(np.asarray(previous[i]["p"]) + shifts[0] * weight, 2).tolist()
    return result


class Solver:
    def __init__(self, E, K, poses, others):
        self.E, self.K, self.poses, self.others = E, K, poses, others

    def near_nodes(self, p, r, touch, reach=1.5, cap=6):
        """Nodes whose surface lies within r + reach of point p (besides `touch`): the part an end plugs into and the
        fasteners / seals around it (the end is IN contact with them by construction)."""
        ex, out = list(touch), []
        for _ in range(cap):
            d, nm = self.E.query(np.array([p], float), exclude=ex, cap=r + reach + 0.5)
            if not np.isfinite(d[0]) or d[0] > r + reach:
                break
            out.append(nm[0])
            ex.append(nm[0])
        return out

    def snap(self, spec):
        """Snapped ends: among the surface points of the mount node within 14 mm of the point nearest to `from`, the
        one whose lead (stub 1.5 x OD out along from - q) runs clearest of every other mesh; nodes within r + 1.5 mm of
        the end become part of its touch list (connector seals, terminal caps, mounting nuts)."""
        od = float(spec["od"])
        r = od / 2.0
        wps = spec["waypoints"]
        out = []
        for i, w in enumerate(wps):
            w = dict(w)
            if w.get("snap") and w["snap"]["node"] in self.E.index:
                node = w["snap"]["node"]
                Pn = self.E.node_points(node)
                f = np.asarray(w["snap"]["from"], float)
                q0 = Pn[int(np.argmin(np.linalg.norm(Pn - f, axis=1)))]
                C = Pn[np.linalg.norm(Pn - q0, axis=1) <= float(w["snap"].get("search", 14.0))]
                if len(C) > 240:
                    C = C[np.linspace(0, len(C) - 1, 240).astype(int)]
                N = f - C
                nl = np.linalg.norm(N, axis=1)
                ok = nl > 1e-6
                C, N = C[ok], N[ok] / nl[ok][:, None]
                L = max(1.5 * od, 8.0)
                touch = list(w.get("touch", [])) + [node]
                best = None
                for frac in (1.0, 0.5):
                    tst = C + N * (L * frac)
                    d, _ = self.E.query(tst, exclude=touch, cap=40.0)
                    mid = C + N * (L * frac * 0.5)
                    dm, _ = self.E.query(mid, exclude=touch, cap=40.0)
                    sc = np.minimum(np.minimum(d, dm) - r, 2.0) - 0.02 * np.linalg.norm(C - q0, axis=1)
                    k = int(np.argmax(sc))
                    if best is None or sc[k] > best[0] + 1e-9:
                        best = (float(sc[k]), C[k], N[k], L * frac)
                _, q, n, Ls = best
                w["p"] = [round(float(c), 2) for c in q + n * 0.3]
                extra = self.near_nodes(w["p"], r, touch, reach=3.0)
                # the lead leaves through the mount assembly (stem bracket, plate bracket): parts it grazes at the
                # stub point (within r + 1) count as the mount too
                extra += [x for x in self.near_nodes(list(q + n * Ls), r, touch + extra, reach=2.0) if x not in extra]
                w["touch"] = touch + [x for x in extra if x not in touch]
                w["snapped"] = {"surface": [round(float(c), 2) for c in q], "normal": [round(float(c), 4) for c in n],
                                "leadMm": round(Ls, 1), "autoTouch": extra}
                stub = {"name": w["name"] + "_out", "p": [round(float(c), 2) for c in q + n * Ls],
                        "frame": w.get("frame", "frame"), "kind": "stub", "touch": list(w["touch"])}
                if i == 0:
                    out.append(w)
                    if not (len(wps) > 1 and wps[1].get("kind") == "stub"):
                        out.append(stub)
                else:
                    if not (wps[i - 1].get("kind") == "stub"):
                        out.append(stub)
                    out.append(w)
                continue
            if w.get("kind") == "end":
                extra = self.near_nodes(w["p"], r, w.get("touch", []))
                if extra:
                    w["touch"] = list(w.get("touch", [])) + extra
                    w["autoTouch"] = extra
            out.append(w)
        return out

    def evaluate(self, spec, wps, state, length=None):
        """Route in `state` -> dict(pts, s, pushes per sample (n x 3), deficit per sample, worst info)."""
        od, r = float(spec["od"]), float(spec["od"]) / 2.0
        rt = CR.Route({**spec, "waypoints": wps})
        out = rt.build(self.K, state or {}, length=length)
        pts, s = samples(out)
        sw = wp_arc(pts, s, out["points"])
        # exclusion per sample (windows of anchored waypoints with touch lists)
        excl = [frozenset()] * len(pts)
        for w, sa in zip(wps, sw):
            t = w.get("touch") or []
            hw = window(w, od)
            if not t or hw <= 0:
                continue
            m = np.nonzero(np.abs(s - sa) <= hw)[0]
            for j in m:
                excl[j] = excl[j] | frozenset(t)
        d = np.full(len(pts), np.inf)
        near = np.full((len(pts), 3), np.nan)
        who = [None] * len(pts)
        for ex in set(excl):
            idx = np.array([j for j in range(len(pts)) if excl[j] == ex])
            dd, nn, pp = self.E.query(pts[idx], self.K, state or None, exclude=ex, cap=60.0, points=True)
            d[idx], near[idx] = dd, pp
            for a, b in zip(idx, nn):
                who[a] = b
        push = np.zeros_like(pts)
        deficit = np.zeros(len(pts))
        m = d < r + M_ENV
        if m.any():
            v = pts[m] - near[m]
            n = np.linalg.norm(v, axis=1, keepdims=True)
            v = np.where(n > 1e-9, v / np.maximum(n, 1e-9), 0.0)
            df = (r + M_ENV) - d[m]
            push[m] += v * df[:, None]
            deficit[m] = np.maximum(deficit[m], df)
        oq = self.others.query(pose_key(state), pts, spec.get("group"))
        dc = None
        if oq is not None:
            dc, pc, nmc = oq
            mc = dc < r + M_CAB
            if mc.any():
                v = pts[mc] - pc[mc]
                n = np.linalg.norm(v, axis=1, keepdims=True)
                v = v / np.maximum(n, 1e-9)
                df = (r + M_CAB) - dc[mc]
                push[mc] += v * df[:, None]
                deficit[mc] = np.maximum(deficit[mc], df)
        return {"out": out, "pts": pts, "s": s, "sw": sw, "d": d, "who": who, "dc": dc, "push": push,
                "deficit": deficit, "excl": excl}

    def distribute(self, wps, ev, gain=1.0):
        s, sw, push, deficit = ev["s"], ev["sw"], ev["push"], ev["deficit"]
        moves = [np.zeros(3) for _ in wps]
        hit = deficit > 0
        if not hit.any():
            return moves
        for i, w in enumerate(wps):
            if w.get("kind", "free") in CR.ANCHORED:
                continue
            a = sw[i - 1] if i > 0 else sw[i]
            b = sw[i + 1] if i + 1 < len(wps) else sw[i]
            si = sw[i]
            wt = np.zeros(len(s))
            if si > a:
                m = (s >= a) & (s <= si)
                wt[m] = (s[m] - a) / (si - a)
            if b > si:
                m = (s > si) & (s <= b)
                wt[m] = (b - s[m]) / (b - si)
            wt = wt * hit
            if wt.sum() <= 1e-9:
                continue
            j = int(np.argmax(wt * deficit))
            mean = (push * wt[:, None]).sum(0) / wt.sum()
            # aim at the worst sample: scale the mean push so its component along the worst push clears it
            pw = push[j]
            need = np.linalg.norm(pw)
            along = float(mean @ pw) / max(need, 1e-9)
            k = need / max(along, 1e-6) if along > 0 else 1.0
            moves[i] = mean * min(k, 3.0) * gain / max(wt[j], 0.35)
        return moves

    def inv_dir(self, w_frame, v, p_posed, state):
        a = np.asarray(self.K.inverse(list(p_posed), w_frame, state))
        b = np.asarray(self.K.inverse(list(np.asarray(p_posed) + v), w_frame, state))
        return b - a

    def carrier(self, wps, i):
        """Frame of the nearest anchored waypoint (by index distance) - the body a free point mostly rides on."""
        best = None
        for j, w in enumerate(wps):
            if w.get("kind", "free") in CR.ANCHORED:
                if best is None or abs(j - i) < abs(best - i):
                    best = j
        return wps[best].get("frame", "frame") if best is not None else "frame"

    def insert(self, wps, ev, od, rmin, cap):
        """Add a free waypoint in the middle of the worst collision cluster of a long run."""
        s, sw, deficit = ev["s"], ev["sw"], ev["deficit"]
        if (deficit > 0.5).sum() == 0 or len(wps) >= cap:
            return False
        j = int(np.argmax(deficit))
        i = int(np.searchsorted(sw, s[j]))            # run between waypoint i-1 and i
        if i <= 0 or i >= len(wps):
            return False
        if min(s[j] - sw[i - 1], sw[i] - s[j]) < max(1.2 * rmin, 15.0):
            return False
        p = ev["pts"][j] + ev["push"][j]
        wps.insert(i, {"name": f"x{len(wps)}", "p": [float(c) for c in p], "frame": "frame", "kind": "free"})
        return True

    def lengthen(self, spec, wps, target):
        rt = CR.Route({**spec, "waypoints": wps})
        out = rt.build(self.K, {}, length=target)
        nw = []
        for w, p in zip(wps, out["points"]):
            w = dict(w)
            if w.get("kind", "free") not in CR.ANCHORED:
                w["p"] = [float(c) for c in p]
            nw.append(w)
        return nw, out["length"]

    # ------------------------------------------------------------------ global search per free span
    def clear_of(self, P, r, group, excl_masks):
        """Mesh clearance (minus r) and cable clearance (minus r) of points P (rest pose); excl_masks:
        [(mask, exclude-set)] applied in order (later masks win)."""
        ex = [frozenset()] * len(P)
        for m, e in excl_masks:
            for j in np.nonzero(m)[0]:
                ex[j] = e
        d = np.full(len(P), np.inf)
        for e in set(ex):
            idx = np.array([j for j in range(len(P)) if ex[j] == e])
            d[idx] = self.E.query(P[idx], exclude=e, cap=r + 14.0)[0]
        oq = self.others.query("rest", P, group)
        dc = oq[0] - r if oq is not None else np.full(len(P), np.inf)
        return d - r, dc

    def grid_path(self, spec, A, B, seed, h=4.0, pad=50.0, m_env=None, m_cab=None):
        od = float(spec["od"])
        r = od / 2.0
        pa, pb = np.asarray(A["p"], float), np.asarray(B["p"], float)
        sp = np.array([pa] + [np.asarray(q, float) for q in seed] + [pb])
        dense = np.concatenate([np.linspace(sp[i], sp[i + 1], max(2, int(np.linalg.norm(sp[i + 1] - sp[i]) / 3) + 1))
                                for i in range(len(sp) - 1)])
        lo, hi = sp.min(0) - pad, sp.max(0) + pad
        n = np.ceil((hi - lo) / h).astype(int) + 1
        if np.prod(n) > 1_500_000:
            h = float((np.prod(hi - lo) / 1_500_000) ** (1 / 3)) + 0.5
            n = np.ceil((hi - lo) / h).astype(int) + 1
        I = np.indices(tuple(n)).reshape(3, -1).T
        G = lo + I * h
        wa, wb = window(A, od) + h, window(B, od) + h
        masks = []
        if A.get("touch"):
            masks.append((np.linalg.norm(G - pa, axis=1) <= wa, frozenset(A["touch"])))
        if B.get("touch"):
            masks.append((np.linalg.norm(G - pb, axis=1) <= wb, frozenset(B["touch"])))
        ce, cc = self.clear_of(G, r, spec.get("group"), masks)
        clear = np.minimum(ce - (M_ENV if m_env is None else m_env), cc - (M_CAB if m_cab is None else m_cab))
        free = clear >= 0.0
        near_end = (np.linalg.norm(G - pa, axis=1) <= 2.0 * h) | (np.linalg.norm(G - pb, axis=1) <= 2.0 * h)
        free |= near_end
        dseed = cKDTree(dense).query(G, k=1)[0]
        cost = 1.0 + 2.0 * np.clip((5.0 - clear) / 5.0, 0.0, 1.0) + dseed / 60.0
        N = len(G)
        F3 = free.reshape(tuple(n))
        idx3 = np.arange(N).reshape(tuple(n))
        rows, cols, ws = [], [], []
        offs = [(a, b, c) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1) if (a, b, c) > (0, 0, 0)]
        for o in offs:
            sl_a = tuple(slice(max(0, -o[k]), n[k] - max(0, o[k])) for k in range(3))
            sl_b = tuple(slice(max(0, o[k]), n[k] - max(0, -o[k])) for k in range(3))
            m = F3[sl_a] & F3[sl_b]
            ia, ib = idx3[sl_a][m], idx3[sl_b][m]
            L = h * math.sqrt(o[0] ** 2 + o[1] ** 2 + o[2] ** 2)
            rows.append(ia)
            cols.append(ib)
            ws.append(L * 0.5 * (cost[ia] + cost[ib]))
        from scipy.sparse import csr_matrix
        from scipy.sparse.csgraph import dijkstra
        rows, cols, ws = np.concatenate(rows), np.concatenate(cols), np.concatenate(ws)
        M = csr_matrix((ws, (rows, cols)), shape=(N, N))
        s0 = int(np.argmin(np.linalg.norm(G - pa, axis=1)))
        g0 = int(np.argmin(np.linalg.norm(G - pb, axis=1)))
        dist, pred = dijkstra(M, directed=False, indices=s0, return_predecessors=True)
        if not np.isfinite(dist[g0]):
            return None
        path = [g0]
        while path[-1] != s0:
            path.append(int(pred[path[-1]]))
        path = path[::-1]
        Pp = np.array([pa] + [G[i] for i in path[1:-1]] + [pb])

        def vis(p, q):
            k = max(2, int(np.linalg.norm(q - p) / (h * 0.5)) + 1)
            X = np.linspace(p, q, k)
            ii = np.clip(np.rint((X - lo) / h).astype(int), 0, n - 1)
            return bool(F3[ii[:, 0], ii[:, 1], ii[:, 2]].all())
        out, i = [], 0
        while i < len(Pp) - 1:
            j = len(Pp) - 1
            while j > i + 1 and not vis(Pp[i], Pp[j]):
                j -= 1
            if j < len(Pp) - 1:
                out.append(Pp[j])
            i = j
        return [list(map(float, q)) for q in out]

    def seed_clear(self, spec, wps):
        rt = CR.Route({**spec, "waypoints": wps})
        ev = self.evaluate(spec, wps, {})
        return float(ev["deficit"].max()) <= 0.0

    def plan(self, spec, wps):
        """Rest-pose global search for every free span whose seed collides; keeps clear seeds as they are."""
        od = float(spec["od"])
        rmin = float(spec.get("rmin", 3 * od))
        ev = self.evaluate(spec, wps, {})
        anc = [j for j, w in enumerate(wps) if w.get("kind", "free") in CR.ANCHORED]
        new = [wps[anc[0]]]
        for a, b in zip(anc, anc[1:]):
            seeds = [wps[k]["p"] for k in range(a + 1, b)]
            m = (np.asarray(ev["s"]) >= ev["sw"][a]) & (np.asarray(ev["s"]) <= ev["sw"][b])
            if not (ev["deficit"][m] > 0).any():
                new += wps[a + 1:b] + [wps[b]]
                continue
            pts = None
            for kw in ({}, {"pad": 120.0}, {"pad": 120.0, "h": 3.0, "m_env": 0.3, "m_cab": 0.3}):
                pts = self.grid_path(spec, wps[a], wps[b], seeds, **kw)
                if pts is not None:
                    if kw:
                        print(f"       {spec['name']}: grid path {wps[a]['name']} -> {wps[b]['name']} needed {kw}",
                              flush=True)
                    break
            if pts is None:
                print(f"       {spec['name']}: no free grid path {wps[a]['name']} -> {wps[b]['name']}", flush=True)
                new += wps[a + 1:b] + [wps[b]]
                continue
            # drop path points closer than ~rmin to each other / to the anchors (bend radius room)
            keep, last = [], np.asarray(wps[a]["p"], float)
            for q in pts:
                if np.linalg.norm(np.asarray(q) - last) >= max(rmin * 0.8, 10.0):
                    keep.append(q)
                    last = np.asarray(q)
            if keep and np.linalg.norm(np.asarray(keep[-1]) - np.asarray(wps[b]["p"])) < max(rmin * 0.8, 10.0):
                keep.pop()
            new += [{"name": f"{wps[a]['name']}_g{k}", "p": q, "frame": "frame", "kind": "free"}
                    for k, q in enumerate(keep)] + [wps[b]]
        return new

    def relax(self, spec, wps, iters, poses=(), pose_gain=0.0):
        od = float(spec["od"])
        rmin = float(spec.get("rmin", 3 * od))
        cap = len(wps) * 2 + 6
        hist = []
        best = (np.inf, [dict(w) for w in wps])
        for it in range(iters):
            ev = self.evaluate(spec, wps, {})
            worst = float(ev["deficit"].max())
            mv = self.distribute(wps, ev)
            pw = 0.0
            for st in poses:
                e2 = self.evaluate(spec, wps, st, length=ev["out"]["length"])
                pw = max(pw, float(e2["deficit"].max()))
                if e2["deficit"].max() > 0:
                    m2 = self.distribute(wps, e2, gain=pose_gain)
                    for i, v in enumerate(m2):
                        if np.linalg.norm(v) > 0:
                            mv[i] = mv[i] + self.inv_dir(self.carrier(wps, i), v, e2["out"]["points"][i], st)
            score = worst + 0.5 * pw + 0.05 * len(ev["out"]["bendViolations"])
            if score < best[0]:
                best = (score, [dict(w, p=list(w["p"])) for w in wps])
            hist.append((round(worst, 2), round(pw, 2)))
            if worst <= 0 and pw <= 0:
                break
            for i, w in enumerate(wps):
                if w.get("kind", "free") in CR.ANCHORED:
                    continue
                step = mv[i]
                nrm = np.linalg.norm(step)
                if nrm > 8.0:
                    step *= 8.0 / nrm
                w["p"] = [float(c) for c in np.asarray(w["p"], float) + step]
            if it % 6 == 5:
                self.insert(wps, ev, od, rmin, cap)
        return best[1], hist

    def set_bows(self, wps):
        """Default bow of a free point: away from the chord of the anchors around it."""
        anc = [j for j, w in enumerate(wps) if w.get("kind", "free") in CR.ANCHORED]
        for i, w in enumerate(wps):
            w.setdefault("frame", "frame")
            if w.get("kind", "free") in CR.ANCHORED or w.get("bow"):
                continue
            a = max([j for j in anc if j < i], default=None)
            b = min([j for j in anc if j > i], default=None)
            if a is None or b is None:
                continue
            pa, pb, p = (np.asarray(wps[k]["p"], float) for k in (a, b, i))
            u = (pb - pa) / max(np.linalg.norm(pb - pa), 1e-9)
            v = (p - pa) - u * float((p - pa) @ u)
            w["bow"] = [round(float(c), 4) for c in (v / np.linalg.norm(v) if np.linalg.norm(v) > 2.0 else [0, 1.0, 0])]

    def ensure_free(self, wps):
        """A span between anchors on different bodies needs a free point to take up the length change."""
        out = []
        for i, w in enumerate(wps):
            out.append(w)
            if i + 1 < len(wps):
                n = wps[i + 1]
                if (w.get("kind", "free") in CR.ANCHORED and n.get("kind", "free") in CR.ANCHORED and
                        w.get("frame", "frame") != n.get("frame", "frame")):
                    m = 0.5 * (np.asarray(w["p"], float) + np.asarray(n["p"], float))
                    out.append({"name": f"{w['name']}_m", "p": [float(c) for c in m], "frame": "frame", "kind": "free"})
        return out

    def span_req(self, spec, wps, poses, margin=4.0):
        rt = CR.Route({**spec, "waypoints": wps})
        return rt.lengthen_spans(self.K, poses, margin)[1]

    def span_lengthen(self, spec, wps, poses, margin=4.0):
        self.set_bows(wps)
        rt = CR.Route({**spec, "waypoints": wps})
        nw, _ = rt.lengthen_spans(self.K, poses, margin)
        return nw

    def _score(self, spec, wps, poses, L_req):
        ev = self.evaluate(spec, wps, {})
        L = ev["out"]["length"]
        pw = 0.0
        for st in poses:
            e2 = self.evaluate(spec, wps, st, length=max(L, L_req))
            pw = max(pw, float(e2["deficit"].max()))
        nb = len(ev["out"]["bendViolations"])
        short = 0.0
        if poses:
            rt = CR.Route({**spec, "waypoints": wps})
            rest = {(a, b): Lr for a, b, Lr in rt.span_rest()}
            short = sum(max(0.0, need - rest[(a, b)]) for a, b, need in rt.lengthen_spans(self.K, poses, 4.0)[1])
        sc = 10.0 * max(float(ev["deficit"].max()), 0.0) + 10.0 * max(pw, 0.0) + nb + 0.5 * short
        return sc, ev, nb

    def resample(self, wps, ev, h):
        """Free points of every span between fixed waypoints replaced by points every ~h along the current rest
        curve (no points inside an end -> stub lead or a span shorter than 2 h)."""
        fixed = [w.get("kind", "free") in CR.ANCHORED or bool(w.get("keep")) for w in wps]
        pts, s, sw = ev["pts"], ev["s"], ev["sw"]
        fi = [i for i, f in enumerate(fixed) if f]
        if not fi or fi[0] != 0 or fi[-1] != len(wps) - 1:
            return None
        new = []
        for a, b in zip(fi[:-1], fi[1:]):
            new.append(dict(wps[a]))
            Ls = sw[b] - sw[a]
            lead = {wps[a].get("kind"), wps[b].get("kind")} == {"end", "stub"} and b == a + 1
            n = 0 if (lead or Ls < 2.0 * h) else max(int(round(Ls / h)) - 1, 0)
            if n == 0:
                new += [dict(w) for w in wps[a + 1:b]]
                continue
            for k in range(1, n + 1):
                sk = sw[a] + Ls * k / (n + 1)
                j = int(np.clip(np.searchsorted(s, sk), 1, len(s) - 1))
                t = (sk - s[j - 1]) / max(s[j] - s[j - 1], 1e-9)
                q = pts[j - 1] + (pts[j] - pts[j - 1]) * t
                new.append({"name": f"{wps[a]['name']}_f{k}", "p": [float(c) for c in q], "frame": "frame",
                            "kind": "free"})
        new.append(dict(wps[-1]))
        return new

    def fair(self, spec, wps, poses, L_req, rounds=40):
        """Bend-radius pass: every free span between fixed waypoints (anchored, or a harness station other routes
        start from) is resampled at ~rmin / 2 along the current rest curve, then smoothed (Laplacian, half steps) with
        a few clearance-relax iterations after each step; the best of (collision deficit, pose deficit, bend
        violations, length short of the pose requirement) wins."""
        od = float(spec["od"])
        rmin = float(spec.get("rmin", 3 * od))
        sc0, ev0, nb0 = self._score(spec, wps, poses, L_req)
        if nb0 == 0:
            return wps, sc0
        new = self.resample(wps, ev0, max(0.5 * rmin, 6.0))
        if new is None:
            return wps, sc0
        cur = new
        self.set_bows(cur)
        best = (sc0, wps, nb0)
        sc, _, nb = self._score(spec, cur, poses, L_req)
        if sc < best[0]:
            best = (sc, [dict(w, p=list(w["p"])) for w in cur], nb)
        for it in range(rounds):
            for lam in (0.5, -0.53):                    # Taubin smoothing: no shrinkage of the curve
                P = [np.asarray(w["p"], float) for w in cur]
                for i in range(1, len(cur) - 1):
                    if cur[i].get("kind", "free") in CR.ANCHORED or cur[i].get("keep"):
                        continue
                    tgt = 0.5 * (P[i - 1] + P[i + 1])
                    # tangent continuity out of a fixed lead (end -> stub, guide / clamp pairs): the free point
                    # next to it is drawn onto the lead's line
                    tl = []
                    for nb, nb2 in ((i - 1, i - 2), (i + 1, i + 2)):
                        if 0 <= nb2 < len(cur) and all(cur[k].get("kind", "free") in CR.ANCHORED for k in (nb, nb2)):
                            u = P[nb] - P[nb2]
                            if np.linalg.norm(u) > 1e-6:
                                u = u / np.linalg.norm(u)
                                tl.append(P[nb] + u * float(np.linalg.norm(P[i] - P[nb])))
                    if tl and lam > 0:
                        tgt = 0.5 * tgt + 0.5 * np.mean(tl, axis=0)
                    cur[i]["p"] = [float(c) for c in P[i] + lam * (tgt - P[i])]
            if poses:
                cur = self.span_lengthen(spec, cur, poses)
            cur, _ = self.relax(spec, cur, 4, poses=poses, pose_gain=0.5)
            sc, _, nb = self._score(spec, cur, poses, L_req)
            if sc < best[0] - 1e-6:
                best = (sc, [dict(w, p=list(w["p"])) for w in cur], nb)
            if nb == 0 and sc < 1e-6:
                break
        return best[1], best[0]

    def solve(self, spec, iters=70):
        od = float(spec["od"])
        rmin = float(spec.get("rmin", 3 * od))
        spec.setdefault("rpref", round(rmin * 1.15 + 1.0, 2))
        wps = self.snap(spec)
        wps = self.plan(spec, wps)
        poses = [st for st in self.poses.get(spec.get("poses", "static"), [{}]) if st and any(st.values())]
        if poses:
            wps = self.ensure_free(wps)
        self.set_bows(wps)
        wps, hist = self.relax(spec, wps, iters // 2)
        L_req = 0.0
        if poses:
            rs = self.resample(wps, self.evaluate(spec, wps, {}), max(rmin, 40.0))
            if rs is not None:
                wps = rs
                self.set_bows(wps)
            wps = self.span_lengthen(spec, wps, poses)
            wps, h2 = self.relax(spec, wps, iters // 2, poses=poses, pose_gain=0.5)
            hist += h2
            wps = self.span_lengthen(spec, wps, poses)
        wps, _ = self.fair(spec, wps, poses, L_req)
        return self.measure(spec, wps, poses, hist)

    def measure(self, spec, wps, poses, hist):
        L_req = 0.0
        if poses:
            rt = CR.Route({**spec, "waypoints": wps})
            rest = {(a, b): Lr for a, b, Lr in rt.span_rest()}
            L_req = sum(need if wps[a].get("frame", "frame") != wps[b].get("frame", "frame") else rest[(a, b)]
                        for a, b, need in self.span_req(spec, wps, poses))
        ev = self.evaluate(spec, wps, {})
        return wps, ev, L_req, hist


def stations(sp, pts):
    """Trunk station name -> route sample nearest to the station's seed point (branch starts, tie positions)."""
    out = {}
    for w in sp["waypoints"]:
        q = pts[int(np.argmin(np.linalg.norm(pts - np.asarray(w["p"]), axis=1)))]
        out[w["name"]] = [round(float(c), 2) for c in q]
    return out


def clusters(ev, clear, thr):
    """Runs of samples with mesh clearance < thr (or cable clearance < 0.5): [s0, s1, node, min, point]."""
    bad = clear < thr
    if ev["dc"] is not None:
        bad = bad | (ev["dc"] < 0.5)
    out, i, n = [], 0, len(bad)
    while i < n:
        if not bad[i]:
            i += 1
            continue
        j = i
        while j + 1 < n and bad[j + 1]:
            j += 1
        k = i + int(np.argmin(clear[i:j + 1]))
        dc = float(np.min(ev["dc"][i:j + 1])) if ev["dc"] is not None else None
        out.append({"s": [round(float(ev["s"][i]), 1), round(float(ev["s"][j]), 1)], "node": ev["who"][k],
                    "minClearMm": round(float(clear[k]), 2), "minCableMm": None if dc is None else round(dc, 2),
                    "at": [round(float(c), 1) for c in ev["pts"][k]]})
        i = j + 1
    return out


def fit_arc_spline(wps, radius):
    """Fit a tangent line/arc spline without moving fittings or shared stations.

    Each adjacent arc consumes R tan(turn/2) of a straight run. Solve all
    shared runs together, penalising trim deficits and control displacement.
    Extra room covers centi-mm serialization and the CAD run-end margin.
    Infeasible fits are candidates only, screened by the actual route builder.
    """
    from scipy.optimize import least_squares

    base = np.array([w["p"] for w in wps], dtype=float)
    free = [i for i, w in enumerate(wps) if 0 < i < len(wps) - 1
            and w.get("kind", "free") not in CR.ANCHORED and not w.get("keep") and not w.get("station")]
    if not free:
        return wps
    points = base.copy()

    def residual(x):
        points[free] = base[free] + x.reshape(-1, 3)
        runs = np.diff(points, axis=0)
        lengths = np.linalg.norm(runs, axis=1)
        unit = runs / np.maximum(lengths[:, None], 1e-8)
        cosine = np.clip((unit[1:] * unit[:-1]).sum(axis=1), -0.999999, 1)
        trim = (radius + 0.4) * np.sqrt((1 - cosine) / (1 + cosine))
        used = np.r_[0, trim] + np.r_[trim, 0]
        return np.r_[x, 30 * np.maximum(used + 0.15 - lengths * 0.999, 0)]

    fit = least_squares(residual, np.zeros(3 * len(free)), max_nfev=60)
    points[free] = base[free] + fit.x.reshape(-1, 3)
    return [dict(w, p=p.round(2).tolist()) if i in free else w for i, (w, p) in enumerate(zip(wps, points))]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--iters", type=int, default=70)
    ap.add_argument("--refit-start", choices=["front_brake_hose"],
                    help="Update the solved front hose prefix from the translated master cylinder")
    ap.add_argument("--fit-bends", action="store_true", help="refine solved routes with constrained arc splines")
    a = ap.parse_args()
    if a.fit_bends and a.refit_start:
        ap.error("refit the master cylinder before fitting bends")
    if a.refit_start:
        if a.only and a.only != a.refit_start:
            ap.error("--refit-start processes only its named hose")
        a.only = a.refit_start
    t0 = time.time()
    P, seeds, sizes, poses, K = load_inputs()
    prev = json.load(open(OUT)) if os.path.isfile(OUT) else {"params": {}}
    only = set(x for x in a.only.split(",") if x)
    if a.refit_start:
        key = f"geom.cables.route.{a.refit_start}"
        if key not in prev["params"]:
            ap.error("--refit-start needs an existing solved route")
        original = V(prev["params"][key])["waypoints"]
        seed = next(s["waypoints"] for s in seeds if s["name"] == a.refit_start)
        refitted = refit_plan(original, seed)
        if refitted == original:
            print("Front union is already in position. No cable routes changed.")
            return
    E = CE.Env.load(GLBS, spacing=1.5)
    print(f"env: {len(E.P)} samples, {len(E.names)} nodes, {time.time() - t0:.1f} s", flush=True)
    others = Others()
    S = Solver(E, K, poses, others)
    specs = []
    for sd in seeds:
        sz = sizes[sd["size"]]
        specs.append({**sd, "od": sz["od"], "id": sz["id"], "rmin": sz["rmin"]})
    def prio(i):
        sp = specs[i]
        if sp["name"].startswith("harness_") and sp["name"] != "harness_trunk":
            return (2, i)
        return (1 if sp["poses"] != "static" else 0, i)
    order = sorted(range(len(specs)), key=prio)
    if only:                                     # --only: every kept route is an obstacle before the re-solved ones
        order = sorted(order, key=lambda i: specs[i]["name"] in only)
    trunk_final = {}
    recs = dict(prev.get("params", {}))
    for i in order:
        sp = specs[i]
        key = f"geom.cables.route.{sp['name']}"
        if only and sp["name"] not in only and key not in recs:
            continue
        if only and sp["name"] not in only and key in recs:
            v = V(recs[key])                     # keep a solved route as an obstacle for the others
            spec2 = {**sp, "waypoints": v["waypoints"], "rpref": v.get("rpref", round(float(sp["rmin"]) * 1.15 + 1.0, 2))}
            if sp["name"] == "harness_trunk":
                trunk_final.update(stations(sp, samples(CR.Route(spec2).build(K, {}))[0]))
            sts = [{}] + [st for st in poses.get(sp["poses"], [{}]) if st and any(st.values())]
            for st in sts:
                o = CR.Route(spec2).build(K, st, length=v["lengthMm"] if st else None)
                others.add(pose_key(st), samples(o)[0], sp["od"] / 2.0, sp["group"], sp["name"])
            continue
        t1 = time.time()
        if sp["waypoints"][0].get("station") and trunk_final:
            st0 = sp["waypoints"][0]["station"]
            if st0 in trunk_final:
                sp = {**sp, "waypoints": [{**sp["waypoints"][0], "p": trunk_final[st0]}] + sp["waypoints"][1:]}
        refitting = sp["name"] == a.refit_start
        if a.fit_bends:
            old = V(recs[key])
            sp["rpref"] = old["rpref"]
            wps = old["waypoints"]
            states = [st for st in poses.get(sp["poses"], [{}]) if st and any(st.values())]
            score, ev, count = S._score(sp, wps, states, 0)
            if count or score > 0:
                trial = wps
                for _ in range(3):
                    trial = fit_arc_spline(trial, sp["rmin"])
                    cost, candidate, bends = S._score(sp, trial, states, 0)
                    if cost < score and bends <= count:
                        score, wps, count = cost, trial, bends
                    if cost < 1e-6:
                        break
                    trial, _ = S.relax(sp, [dict(w) for w in trial], 5, poses=states, pose_gain=0.5)
            if wps == old["waypoints"]:
                for st in [{}] + states:
                    o = CR.Route(old).build(K, st, length=old["lengthMm"] if st else None)
                    others.add(pose_key(st), samples(o)[0], sp["od"] / 2.0, sp["group"], sp["name"])
                continue
            wps, ev, L_req, hist = S.measure(sp, wps, states, [])
        elif refitting:
            old = V(recs[key])
            sp["rpref"] = old["rpref"]
            wps = refitted
            end = next(i for i, w in enumerate(wps) if w["name"] == "clip_out")
            prefix = wps[:end + 1]
            # Both clip ends are fixed on the same carrier. Include the
            # second one to preserve the tangent at entry during relaxation.
            local = {**sp, "waypoints": prefix}
            prefix, hist = S.relax(local, prefix, a.iters // 2)
            prefix, _ = S.fair(local, prefix, [], 0.0, rounds=16)
            wps = prefix + wps[end + 1:]
            states = [st for st in poses.get(sp["poses"], [{}]) if st and any(st.values())]
            wps, ev, L_req, hist = S.measure(sp, wps, states, hist)
        else:
            wps, ev, L_req, hist = S.solve(sp, a.iters)
        if sp["name"] == "harness_trunk":
            trunk_final.update(stations(sp, ev["pts"]))
        L = ev["out"]["length"]
        sts = [st for st in poses.get(sp["poses"], [{}]) if st and any(st.values())]
        res = []
        others.add("rest", ev["pts"], sp["od"] / 2.0, sp["group"], sp["name"])
        for st in sts:
            e2 = S.evaluate(sp, wps, st, length=L)
            jj = int(np.argmin(e2["d"]))
            res.append({"state": st, "slackMm": round(float(e2["out"].get("slackMm", 0.0)), 1),
                        "minClearMm": round(float(np.min(e2["d"]) - sp["od"] / 2.0), 2), "at": e2["who"][jj],
                        "atS": round(float(e2["s"][jj]), 1), "spanSlack": e2["out"].get("spanSlack"),
                        "minCableClearMm": round(float(np.min(e2["dc"])), 2) if e2["dc"] is not None else None})
            others.add(pose_key(st), e2["pts"], sp["od"] / 2.0, sp["group"], sp["name"])
        clear = ev["d"] - sp["od"] / 2.0
        j = int(np.argmin(clear))
        cl = clusters(ev, clear, 1.0)
        mounts = {}
        for w in wps:                                    # guides fixed to a part: its surface point + normal
            if w.get("mount") and w["mount"] in E.index:
                Pn = E.node_points(w["mount"])
                f = np.asarray(w["p"], float)
                q = Pn[int(np.argmin(np.linalg.norm(Pn - f, axis=1)))]
                nrm = (f - q) / max(np.linalg.norm(f - q), 1e-9)
                mounts[w["name"]] = {"node": w["mount"], "surface": [round(float(c), 2) for c in q],
                                     "normal": [round(float(c), 4) for c in nrm],
                                     "distMm": round(float(np.linalg.norm(f - q)), 2)}
        rec = {"name": sp["name"], "item": sp["item"], "node": sp["node"], "group": sp["group"], "od": sp["od"],
               "id": sp["id"], "rmin": sp["rmin"], "rpref": sp.get("rpref", round(float(sp["rmin"]) * 1.15 + 1.0, 2)), "poseSet": sp["poses"], "sm": sp["sm"], "material": sp["material"],
               "hollow": sp.get("hollow", False), "note": sp.get("note", ""),
               "waypoints": [{k: (([round(c, 2) for c in v]) if k == "p" else v) for k, v in w.items()} for w in wps],
               "lengthMm": round(L, 1), "lengthReqMm": round(L_req, 1),
               "bendViolations": ev["out"]["bendViolations"],
               "rest": {"minClearMm": round(float(clear[j]), 2), "at": ev["who"][j],
                        "minCableClearMm": round(float(np.min(ev["dc"])), 2) if ev["dc"] is not None else None},
               "poses": res, "iterations": len(hist), "history": hist[-3:], "collisions": cl, "mounts": mounts}
        recs[key] = {"value": rec, "unit": "mm", "tag": "derived",
                     "formula": "seed waypoints (geom.cables.routes.seed) relaxed for clearance r + 1.5 mm to the "
                                "built bike + 1 mm to the routes before it, rest length >= max over poses of the taut (anchor-only) length + 5 mm",
                     "inputs": ["geom.cables.routes.seed", "geom.cables.poses"] + GLBS,
                     "source": {"doc": "derived", "note": "pilot/dr650se_cables_route.py"}, "verified": False}
        if a.fit_bends:
            recs[key]["formula"] = "fit tangent arc spline trims to solved controls, screen against rest and posed clearance"
        if refitting:
            recs[key]["formula"] = ("translate end and stub to new master-cylinder seed, taper the displacement "
                                   "to clip_in, relax controls on this prefix only, preserve the solved lower span, "
                                   "then independently measure length, bends, clearances and slack")
        print(f"{sp['name']:28s} L {L:7.1f} (req {L_req:6.1f})  rest clear {clear[j]:6.2f} @ {ev['who'][j]}  "
              f"bend viol {len(ev['out']['bendViolations'])}  poses min "
              f"{min([x['minClearMm'] for x in res], default=float('nan')):6.2f} slack min "
              f"{min([x['slackMm'] for x in res], default=float('nan')):6.1f}  it {len(hist)}  {time.time() - t1:.1f} s",
              flush=True)
        for c in cl:
            print("      ", c)
        if ev["out"]["bendViolations"]:
            print("       bends", ev["out"]["bendViolations"])
    json.dump({"meta": {"generated": "pilot/dr650se_cables_route.py", "date": time.strftime("%Y-%m-%d"),
                        "glbs": GLBS}, "params": recs}, open(OUT, "w"), indent=1)
    viz = {"routes": [{"name": V(r)["name"], "od": V(r)["od"], "wps": V(r)["waypoints"],
                       "points": samples(CR.Route({**V(r)}).build(K, {}))[0].round(2).tolist()}
                      for r in recs.values()]}
    os.makedirs(os.path.join(REPO, "build", "scratch_cables"), exist_ok=True)
    json.dump(viz, open(os.path.join(REPO, "build", "scratch_cables", "routes.json"), "w"))
    print(f"{OUT}: {len(recs)} routes, {time.time() - t0:.1f} s")


if __name__ == "__main__":
    main()
