"""Engine kinematics check (MODELING-PLAN 6, E4-E6) on the baked-geometry raw GLBs of the engine packages.

    tools/heavy.sh .asset-venv/bin/python -I tools/asset-pipeline/engine_kinematics_check.py --bike dr650se \
        [--internals build/dr650se_engine_internals.raw.glb] [--exterior build/dr650se_engine_exterior.raw.glb] \
        [--manifest build/cad/dr650se/engine_internals/manifest.json] [--step 5] [--report build/reports/...json]

The pose of every rig body follows BikeModel._poseEngine (src/core/bike-model.js) and the GLB loader's extras.kin
hook exactly: crank rotation.z = -theta, cam -theta / 2 about its axis, piston along engineParams.cylinderAxis
(slider-crank), con-rod big end on the crank pin with local +Y toward the wrist pin, valves -lift(theta) along their
local +Y, spinners rotation.z = ratio x theta, rockers rotation.z = table(lift + clearance x ramp).
Measures:
  E4  stroke (mesh: crown travel TDC -> BDC), pin-at-TDC position, collisions through 720 deg every `step` deg:
      every pair of nodes on different rig bodies (internals + exterior castings), depth of the points of one inside
      the closed mesh of the other (common/frame_measures: per-node cKDTree k=1 + exact triangle distance + ray parity;
      trees built once in each node's own frame, query points transformed per angle).  Declared exclusions are listed
      with their reason in the report.
  E4b valve-to-piston minimum clearance through the overlap (300-420 deg, 1 deg) and the full cycle.
  E5  valve head / stem diameters from the meshes vs the service data.
  E6  cam lobe phasing and lift from the camshaft mesh: lobe radius toward the rocker pad vs crank angle -> mesh
      open / peak / close and lift x rocker ratio, against the cam timing (engineParams) and the SM valve lift.
      Spring coil-bind margin at full lift.
Memory: per-node point sets (vertices + surface samples at `spacing` mm) and k=1 KD-tree queries only.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "cad"))
import validate as VA                                    # noqa: E402
from common import frame_measures as FM                  # noqa: E402
from lib.pv import ParamView                             # noqa: E402

EXTERIOR_CASTINGS = ["crankcase_r", "crankcase_l", "clutch_cover", "magneto_cover", "gear_shift_cover", "cylinder",
                     "cylinder_head", "cylinder_head_cover", "engine_sprocket_cover"]


def rz(deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    M = np.eye(4)
    M[0, 0], M[0, 1], M[1, 0], M[1, 1] = c, -s, s, c
    return M


def tr(x, y, z=0.0):
    M = np.eye(4)
    M[:3, 3] = (x, y, z)
    return M


def about(c, deg):
    return tr(c[0], c[1]) @ rz(deg) @ tr(-c[0], -c[1])


def smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3.0 - 2.0 * t)


def lift_fn(theta, open_, close, lmax):
    a = theta % 720.0
    for off in (0.0, 720.0, -720.0):
        b = a + off
        if open_ <= b <= close:
            x = (b - open_) / (close - open_)
            return lmax * math.sin(math.pi * x) ** 1.5
    return 0.0


def ramp_fn(theta, open_, close, ramp):
    a = theta % 720.0
    best = 0.0
    for off in (-720.0, 0.0, 720.0):
        b = a + off
        if open_ <= b <= close:
            return 1.0
        if open_ - ramp <= b < open_:
            best = max(best, smooth((b - (open_ - ramp)) / ramp))
        if close < b <= close + ramp:
            best = max(best, smooth(((close + ramp) - b) / ramp))
    return best


def interp_table(tab, x):
    xs = [r[0] for r in tab]
    ys = [r[1] for r in tab]
    return float(np.interp(x, xs, ys))


class Kin:
    """Rig-body poses (engine-local mm, 4x4 from the GLB base pose = theta 0 to theta)."""

    def __init__(self, man):
        self.CR = np.array(man["rig"]["rig_engine"]["app_mm"])
        ep = man["rig"]["rig_engine"]["engineParams"]
        self.ep = ep
        self.AX = np.array(ep["cylinderAxis"][:2])
        self.stroke = ep["stroke"] * 1000.0
        self.rod = ep["rodLength"] * 1000.0
        self.R = self.stroke / 2.0
        self.rig = man["rig"]
        self.org = {n: np.array(r["app_mm"][:2]) - self.CR[:2] for n, r in man["rig"].items()}
        self.P0 = self.org["rig_conrod"]
        self.s0 = self._s(self.P0)
        self.tim = man["layout"]["timing"]
        self.valves = {n: r for n, r in man["rig"].items() if r["rig"] in ("intakeValve", "exhaustValve")}

    def _s(self, P):
        AX = self.AX
        PE = np.array([AX[1], -AX[0]])
        a = P @ AX
        b = P @ PE
        return a + math.sqrt(self.rod ** 2 - b ** 2)

    def pin(self, th):
        P = (rz(-th) @ np.array([self.P0[0], self.P0[1], 0.0, 1.0]))[:2]
        return P

    def lift(self, kind, th):
        t = self.tim
        lmax = self.ep["valveLiftIn" if kind == "in" else "valveLiftEx"] * 1000.0
        o, c = (t["ivo"], t["ivc"]) if kind == "in" else (t["evo"], t["evc"])
        return lift_fn(th, o, c, lmax)

    def rocker_lift(self, kind, th):
        t = self.tim
        o, c = (t["ivo"], t["ivc"]) if kind == "in" else (t["evo"], t["evc"])
        return self.lift(kind, th) + t["clearance"][kind] * ramp_fn(th, o, c, t["ramp"])

    def pose(self, body, th):
        if body in ("rig_engine", "static"):
            return np.eye(4)
        r = self.rig[body]
        rid, o = r["rig"], self.org[body]
        if rid == "crank":
            return rz(-th)
        if rid == "cam":
            return about(o, -th / 2.0)
        if rid == "piston":
            s = self._s(self.pin(th))
            d = (s - self.s0) * self.AX
            return tr(d[0], d[1])
        if rid == "conrod":
            P = self.pin(th)
            W = self._s(P) * self.AX
            a = math.degrees(math.atan2(W[1] - P[1], W[0] - P[0])) - 90.0
            return tr(P[0], P[1]) @ rz(a - r["rotz"]) @ tr(-self.P0[0], -self.P0[1])
        if rid in ("intakeValve", "exhaustValve"):
            kind = "in" if rid == "intakeValve" else "ex"
            u = np.array(self.ep["valves"][body]["axis_l"][:2])
            d = -self.lift(kind, th) * u
            return tr(d[0], d[1])
        k = r.get("kin")
        if k and k["type"] == "spin":
            return about(o, k["ratio"] * th)
        if k and k["type"] == "rocker":
            return about(o, interp_table(k["table"], self.rocker_lift(k["valve"], th)))
        raise ValueError(f"no pose rule for {body} ({rid})")


class Grid:
    """Uniform-cell bucket index of a node's point set (own frame) for box queries (replaces a full-array box test
    per pair and angle: the crankcase halves carry ~1 M points each)."""

    def __init__(self, P, h=8.0):
        self.P, self.h = P, h
        self.o = P.min(0) if len(P) else np.zeros(3)
        c = np.floor((P - self.o) / h).astype(np.int64)
        self.n = (c.max(0) + 1) if len(P) else np.ones(3, dtype=np.int64)
        key = (c[:, 0] * self.n[1] + c[:, 1]) * self.n[2] + c[:, 2]
        self.order = np.argsort(key, kind="stable")
        ks = key[self.order]
        self.uk, self.start = np.unique(ks, return_index=True)
        self.end = np.append(self.start[1:], len(ks))

    def query(self, lo, hi):
        if not len(self.P):
            return self.P
        c0 = np.maximum(np.floor((lo - self.o) / self.h).astype(np.int64), 0)
        c1 = np.minimum(np.floor((hi - self.o) / self.h).astype(np.int64), self.n - 1)
        if np.any(c1 < c0):
            return self.P[:0]
        xs, ys, zs = (np.arange(c0[i], c1[i] + 1) for i in range(3))
        keys = ((xs[:, None, None] * self.n[1] + ys[None, :, None]) * self.n[2] + zs[None, None, :]).ravel()
        j = np.searchsorted(self.uk, keys)
        ok = j < len(self.uk)
        j, keys = j[ok], keys[ok]
        j = j[self.uk[j] == keys]
        if not len(j):
            return self.P[:0]
        idx = np.concatenate([self.order[a:b] for a, b in zip(self.start[j], self.end[j])])
        Q = self.P[idx]
        return Q[np.all((Q >= lo) & (Q <= hi), axis=1)]


def fast_depth(q, P, eps, top=48):
    """Depth of the points q inside the closed mesh P (FM._Prep): k=1 KD query -> candidates on the inner side of
    their nearest surface sample; the `top` deepest (signed distance along the sample normal) get the exact
    point-to-triangle distance (triangles of their 24 nearest samples) and a ray-parity inside test."""
    if len(q) == 0 or len(P.F) == 0:
        return 0.0, 0, None
    q = q[np.all((q >= P.lo - eps) & (q <= P.hi + eps), axis=1)]
    if len(q) == 0:
        return 0.0, 0, None
    tree = P.tree()
    dist, j = tree.query(q, k=1)
    sd = np.einsum("ij,ij->i", q - P.S[j], P.N[j])
    cand = (sd < -eps) & (dist > eps)
    if not cand.any():
        return 0.0, 0, None
    qc, sc = q[cand], sd[cand]
    order = np.argsort(sc)[:top]
    qc = qc[order]
    _, jj = tree.query(qc, k=min(24, len(P.S)))
    jj = np.atleast_2d(jj)
    dc = np.array([FM._point_tri_dist(p_, *(t[np.unique(P.tid[r])] for t in P.tri)).min() for p_, r in zip(qc, jj)])
    keep = dc > eps
    qc, dc = qc[keep], dc[keep]
    if len(qc) == 0:
        return 0.0, 0, None
    ins = FM._inside_parity(qc, P.tri)
    if not ins.any():
        return 0.0, 0, None
    k = int(np.argmax(np.where(ins, dc, -1)))
    return float(dc[k]), int(ins.sum()), [round(float(x), 2) for x in qc[k]]


_CHECK = [None]


def _run_angle(th):
    """Pool worker (fork): the per-angle check closure set up by main()."""
    return _CHECK[0](th)


def node_body(man):
    out = {}
    for p in man["parts"] + man["groups"]:
        out[p["node"]] = p.get("parent") or "rig_engine"
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bike", default="dr650se")
    ap.add_argument("--internals")
    ap.add_argument("--exterior")
    ap.add_argument("--manifest")
    ap.add_argument("--step", type=float, default=5.0)
    ap.add_argument("--only", type=float, default=None, help="one crank angle only (debug)")
    ap.add_argument("--spacing", type=float, default=1.0)
    ap.add_argument("--eps", type=float, default=0.05)
    ap.add_argument("--report")
    ap.add_argument("--no-collisions", action="store_true", help="measures only (E4 stroke / E5 / E6 / E7, debug)")
    ap.add_argument("--no-static", action="store_true", help="skip the static-internals vs exterior pass (debug)")
    ap.add_argument("--procs", type=int, default=6, help="worker processes over the crank angles (fork, shared "
                    "read-only point sets; heavy.sh gives 8 CPUs)")
    a = ap.parse_args()
    b = a.bike
    gi = a.internals or os.path.join(REPO, "build", f"{b}_engine_internals.raw.glb")
    ge = a.exterior or os.path.join(REPO, "build", f"{b}_engine_exterior.raw.glb")
    mp = a.manifest or os.path.join(REPO, "build", "cad", b, "engine_internals", "manifest.json")
    rp = a.report or os.path.join(REPO, "build", "reports", f"{b}_engine_kinematics.json")
    t0 = time.time()
    man = json.load(open(mp))
    K = Kin(man)
    pv = ParamView.for_bike(b)
    mi, me = VA.Model(gi), VA.Model(ge)
    mul = VA._mul if hasattr(VA, "_mul") else (lambda x, y: x @ y)
    body = node_body(man)
    CR = K.CR

    preps = {}

    def prep(model, n):
        if n not in preps:
            V, F = FM._tris(model, [n], mul)
            V = V - CR
            preps[n] = FM._Prep(V, F, a.spacing)
            preps[n].tree()
            preps[n].P = np.concatenate([preps[n].V, preps[n].S])
            preps[n].grid = Grid(preps[n].P)
        return preps[n]

    nodes_i = list(body)
    emp = os.path.join(REPO, "build", "cad", b, "engine_exterior", "manifest.json")
    ext_nodes = EXTERIOR_CASTINGS
    if os.path.exists(emp):
        em = json.load(open(emp))
        ext_nodes = [p["node"] for p in em["parts"] + em["groups"]]
    nodes_e = [n for n in ext_nodes if me.index(n) is not None]
    for n in nodes_e:
        body[n] = "static"
    for n in nodes_i + nodes_e:
        prep(mi if n in nodes_i else me, n)
    print(f"[kin] prepared {len(preps)} meshes, {sum(len(p.P) for p in preps.values())} points, "
          f"{time.time() - t0:.1f} s", flush=True)

    # ------------------------------------------------------------ declared exclusions (reason)
    EXCL = {}

    def excl(x, y, why):
        EXCL[frozenset((x, y))] = why
    excl("cam_shaft_drive_chain", "cam_shaft_sprocket_l", "chain articulation is not animated (static chain on a "
         "turning sprocket: teeth pass through the rollers by construction)")
    excl("cam_shaft_drive_chain", "crankshaft_r", "as above: the 19T drive sprocket is integral with the RH crank half")
    for k in range(1, 5):
        excl(f"valve_spring_{k}", f"valve_spring_retainer_{k}", "spring compression is not animated (static coil, "
             "moving retainer)")
        for j in (2 * k - 1, 2 * k):
            excl(f"valve_spring_{k}", f"valve_cotter_{j}", "spring compression is not animated")
    contact = {}                                          # pair -> allowed depth (mm): contact by design

    def touch(x, y, d, why):
        contact[frozenset((x, y))] = (d, why)
    vnode = {"rig_intake_valve_l": "intake_valve_1", "rig_intake_valve_r": "intake_valve_2",
             "rig_exhaust_valve_l": "exhaust_valve_1", "rig_exhaust_valve_r": "exhaust_valve_2"}
    for sfx, rk in (("126a", "valve_rocker_in_arm"), ("126a_r11", "valve_rocker_ex_arm")):
        for k in (1, 2):
            for v in ("intake_valve_1", "intake_valve_2", "exhaust_valve_1", "exhaust_valve_2"):
                touch(f"tappet_adjusting_screw_{sfx}_{k}", v, 0.3, "tappet ball on the valve tip: contact by design "
                      "(lift curve vs rocker table, sin^1.5 approximation)")
        touch(rk, "camshaft", 0.3, "rocker pad on the cam lobe: contact by design (BikeModel lift curve vs the "
              "lobe flank)")
    # designed fits (bore on journal, ring / piston in the bore): nominally coincident or 0.01-0.02 mm apart
    # surfaces, each tessellated to a chord <= 0.2 mm (MODELING-PLAN 6.1) -> up to ~0.2 mm apparent overlap
    FIT_WHY = ("designed fit (coincident / <= 0.02 mm apart surfaces): tessellation chord <= 0.2 mm on each mesh, "
               "the two polygonisations turn against each other -> apparent overlap <= 0.4 mm")
    for x, y in (("connrod", "piston_pin"), ("connrod", "bearing_120a"), ("cylinder", "piston_120a"),
                 ("cylinder", "piston_ring_120a"), ("cylinder", "piston_ring_2nd_120a"), ("cylinder", "oil_ring_120a"),
                 ("crankshaft_r", "bearing_120a_r8"), ("crankshaft_l", "bearing_120a_r9"),
                 ("crankshaft_r", "bearing_120a"), ("crankshaft_l", "bearing_120a"), ("crank_pin", "bearing_120a"),
                 ("camshaft", "cylinder_head"), ("camshaft", "cylinder_head_cover"), ("camshaft", "c_ring"),
                 ("starter_clutch_gear", "bearing_122a"), ("crankshaft_l", "bearing_122a"),
                 ("valve_rocker_arm_in_shaft", "valve_rocker_in_arm"),
                 ("valve_rocker_arm_ex_shaft", "valve_rocker_ex_arm")):
        touch(x, y, 0.4, FIT_WHY)

    # ------------------------------------------------------------ cycle
    def bbox_at(n, M):
        p = preps[n]
        lo, hi = p.lo, p.hi
        c = np.array([[x, y, z, 1.0] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
        w = (M @ c.T).T[:, :3]
        return w.min(0), w.max(0)

    all_nodes = nodes_i + nodes_e
    moving_bodies = sorted({body[n] for n in all_nodes if body[n] not in ("rig_engine", "static")})
    steps = np.arange(0.0, 720.0, a.step) if a.only is None else np.array([a.only])
    if a.no_collisions:
        steps = steps[:0]
    # bodies whose pose repeats every 360 crank degrees (crank train): a pair of such bodies (or with a static one)
    # is only tested for theta < 360 (the cam, valves, rockers and the clutch / gearbox / pump spinners are not)
    P360 = {"static", "rig_engine"} | {bd_ for bd_ in moving_bodies
                                       if K.rig[bd_]["rig"] in ("crank", "piston", "conrod")
                                       or abs(abs((K.rig[bd_].get("kin") or {}).get("ratio", 0.5)) - 1.0) < 1e-9}

    def check_angle(th):
        Ms = {bd_: K.pose(bd_, th) for bd_ in moving_bodies}
        Ms["rig_engine"] = Ms["static"] = np.eye(4)
        boxes = {n: bbox_at(n, Ms[body[n]]) for n in all_nodes}
        first = th == steps[0]
        found, tested = [], 0
        for i, x in enumerate(all_nodes):
            bx = body[x]
            for y in all_nodes[i + 1:]:
                by = body[y]
                if bx == by or (bx in ("rig_engine", "static") and by in ("rig_engine", "static")):
                    # static internals vs the exterior castings / hardware: once (they do not move)
                    if a.no_static or not (first and {bx, by} == {"rig_engine", "static"}):
                        continue
                elif th >= 360.0 and bx in P360 and by in P360:
                    continue
                (l1, h1), (l2, h2) = boxes[x], boxes[y]
                if np.any(h1 < l2 - 0.1) or np.any(h2 < l1 - 0.1):
                    continue
                key = frozenset((x, y))
                if key in EXCL:
                    continue
                tested += 1
                Mxy = np.linalg.inv(Ms[by]) @ Ms[bx]               # x's base frame -> y's base frame
                best = (0.0, 0, None)
                for (A, B, M) in ((x, y, Mxy), (y, x, np.linalg.inv(Mxy))):
                    # prefilter in A's frame: the box of B (B's frame) mapped back into A's frame
                    Minv = np.linalg.inv(M)
                    lo_b, hi_b = preps[B].lo, preps[B].hi
                    cB = np.array([[xx, yy, zz, 1.0] for xx in (lo_b[0], hi_b[0]) for yy in (lo_b[1], hi_b[1])
                                   for zz in (lo_b[2], hi_b[2])])
                    wB = (Minv @ cB.T).T[:, :3]
                    QA = preps[A].grid.query(wB.min(0) - 0.2, wB.max(0) + 0.2)
                    if not len(QA):
                        continue
                    q = QA @ M[:3, :3].T + M[:3, 3]
                    d, cnt, at = fast_depth(q, preps[B], a.eps)
                    if d > best[0]:
                        best = (d, cnt, at)
                if best[0] > a.eps:
                    found.append((tuple(sorted([x, y])), {"pair": sorted([x, y]), "depthMm": round(best[0], 3),
                                                           "theta": float(th), "points": best[1], "at": best[2]}))
        return th, found, tested

    worst = {}
    n_pairs_tested = 0
    _CHECK[0] = check_angle
    nproc = max(1, min(a.procs, len(steps)))
    if nproc > 1:
        import multiprocessing as mp
        pool = mp.get_context("fork").Pool(nproc)
        it = pool.imap_unordered(_run_angle, list(steps))
    else:
        pool, it = None, map(check_angle, list(steps))
    done = 0
    for th, found, tested in it:
        done += 1
        n_pairs_tested += tested
        for key, rec in found:
            key = frozenset(key)
            w = worst.get(key)
            if w is None or rec["depthMm"] > w["depthMm"]:
                worst[key] = rec
        print(f"[kin] theta {th:.0f} ({done}/{len(steps)}): {len(worst)} colliding pairs so far, "
              f"{time.time() - t0:.0f} s", flush=True)
        if done % 12 == 0:                                 # partial dump (long runs): worst depth per pair so far
            json.dump(sorted(worst.values(), key=lambda w: -w["depthMm"]), open(rp + ".partial", "w"), indent=0)
    if pool is not None:
        pool.close()
        pool.join()
    collisions, contacts = [], []
    STATIC_FIT = ("static internals seated in a casting (bearing / guide / seal / seat in a bore cut exactly by the "
                  "internals keepouts): coincident surfaces, tessellation chord <= 0.2 mm on each mesh")
    for key, w in worst.items():
        if key not in contact and all(body[n] in ("rig_engine", "static") for n in key) and w["depthMm"] <= 0.25:
            contact[key] = (0.25, STATIC_FIT)
        if key in contact:
            lim, why = contact[key]
            w.update({"allowMm": lim, "why": why, "ok": w["depthMm"] <= lim})
            contacts.append(w)
        else:
            collisions.append(w)
    collisions.sort(key=lambda w: -w["depthMm"])

    # ------------------------------------------------------------ valve-to-piston clearance
    pis = preps["piston_120a"]
    vcl = {}
    for rb, vn in vnode.items():
        PV = preps[vn].V
        best = (1e9, None)
        for th in list(np.arange(300.0, 421.0, 1.0)) + list(steps):
            Mv, Mp = K.pose(rb, th), K.pose("rig_piston", th)
            M = np.linalg.inv(Mp) @ Mv
            q = PV @ M[:3, :3].T + M[:3, 3]
            d, _ = pis.tree().query(q, k=1)
            m = float(d.min())
            if m < best[0]:
                best = (m, float(th))
        vcl[vn] = {"minClearanceMm": round(best[0], 2), "theta": best[1]}

    # ------------------------------------------------------------ E4 stroke / pin
    crown = preps["piston_120a"].V
    AX = K.AX
    s_top = lambda th: float(((crown[:, :2] + K.pose("rig_piston", th)[:2, 3]) @ AX).max())  # noqa: E731
    stroke_mesh = s_top(0.0) - s_top(180.0)
    pin_tdc = np.array(man["rig"]["rig_piston"]["app_mm"][:2]) - CR[:2]
    pin_expect = (K.rod + K.stroke / 2.0) * AX
    e4 = {"strokeMesh": round(stroke_mesh, 3), "strokeParam": K.stroke, "strokeErr": round(stroke_mesh - K.stroke, 3),
          "pinTdc": [round(float(x), 3) for x in pin_tdc], "pinExpected": [round(float(x), 3) for x in pin_expect],
          "pinErrMm": round(float(np.linalg.norm(pin_tdc - pin_expect)), 3),
          "crownTdcS": round(s_top(0.0), 2), "deckS": man["layout"]["deck"] if isinstance(man["layout"]["deck"], (int, float)) else man["layout"]["deck"]}

    # ------------------------------------------------------------ E5 valve dims
    e5 = {}
    for rb, vn in vnode.items():
        ax = np.array(man["rig"]["rig_engine"]["engineParams"]["valves"][rb]["axis_l"])
        fc = np.array(man["rig"]["rig_engine"]["engineParams"]["valves"][rb]["face_l"])
        V = preps[vn].P - fc                               # vertices + surface samples (a stem has no mid vertices)
        a_ = V @ ax
        r_ = np.linalg.norm(V - np.outer(a_, ax), axis=1)
        L = a_.max()
        stem = r_[(a_ > 0.35 * L) & (a_ < 0.75 * L)]
        kind = "intake" if "intake" in vn else "exhaust"
        e5[vn] = {"headDiaMesh": round(2.0 * float(r_.max()), 3), "stemDiaMesh": round(2.0 * float(np.median(stem)), 3),
                  "lengthMesh": round(float(L - a_.min()), 2),
                  "headDiaParam": pv.raw(f"engine.valve.{kind}.head_dia"), "stemDiaParam": pv.raw(f"engine.valve.{kind}.stem_od")}

    # ------------------------------------------------------------ E6 lobe phasing + lift (camshaft mesh)
    # Follower simulation on the meshes: for every crank angle the rocker is turned (about its shaft) until its pad
    # circle (layout pad centre / radius) just clears the camshaft mesh of its lobe band (KD-tree k=1 distance,
    # bisection over all angles at once); rocker angle -> rocker lift through the rig's kin table; valve lift =
    # rocker lift - SM tappet clearance.  Compared with the BikeModel lift curve the GLB animates (same threshold).
    from scipy.spatial import cKDTree
    cam = preps["camshaft"].P                              # vertices + samples (lobe flanks carry no mid vertices)
    co = K.org["rig_cam"]
    camp = pv.raw("geom.engine.int.cam")
    e6 = {}
    ths = np.arange(0.0, 720.0, 1.0)
    THR = 0.05                                             # mm: "open" = valve lift above this (mesh and pose alike)

    def rot2(v, deg):
        c, s_ = np.cos(np.radians(deg)), np.sin(np.radians(deg))
        return np.stack([c * v[..., 0] - s_ * v[..., 1], s_ * v[..., 0] + c * v[..., 1]], axis=-1)

    def events(th, y):
        """open / close / peak of a 720-periodic lift curve (unwrapped around its peak)."""
        pk = float(th[int(np.argmax(y))])
        above = th[y > THR]
        rel = ((above - pk + 360.0) % 720.0) - 360.0
        return pk + rel.min(), pk + rel.max(), pk

    for kind in ("in", "ex"):
        lz = camp["lobe_in_z" if kind == "in" else "lobe_ex_z"]
        band = cam[(cam[:, 2] >= float(lz[0]) - 0.05) & (cam[:, 2] <= float(lz[1]) + 0.05)][:, :2] - co
        tree = cKDTree(band)
        rl = man["layout"]["rockers"][kind]
        Pv, P0, r_pad, sense = np.array(rl["pivot_l"][:2]), np.array(rl["pad0_l"][:2]), float(rl["padR"]), float(rl["sense"])
        tab = np.array(man["rig"][f"rig_rocker_{kind}"]["kin"]["table"])          # [rocker lift mm, rotation deg]
        o_ = np.argsort(tab[:, 1])
        dg, lr = tab[o_, 1], tab[o_, 0]
        clr = K.tim["clearance"][kind]

        def gap(t):                                        # t: rocker rotation along +lift (deg), per crank angle
            c = Pv + rot2(np.broadcast_to(P0 - Pv, (len(t), 2)), sense * t)
            q = rot2(c - co, ths / 2.0)                    # into the cam frame (the cam has turned -theta / 2)
            return tree.query(q, k=1)[0] - r_pad
        t_lo, t_hi = np.full(len(ths), -3.0), np.full(len(ths), 40.0)
        free_lo = gap(t_lo) >= 0.0
        for _ in range(40):
            mid = 0.5 * (t_lo + t_hi)
            ok = gap(mid) >= 0.0
            t_hi = np.where(ok, mid, t_hi)
            t_lo = np.where(ok, t_lo, mid)
        t = np.where(free_lo, -3.0, t_hi)
        slope = (lr[-1] - lr[0]) / (dg[-1] - dg[0])
        r_lift = np.where((sense * t >= dg.min()) & (sense * t <= dg.max()), np.interp(sense * t, dg, lr),
                          slope * sense * t)
        v_mesh = np.maximum(0.0, r_lift - clr)
        v_pose = np.array([K.lift(kind, x) for x in ths])
        mo, mc, mp = events(ths, v_mesh)
        po, pc, pp = events(ths, v_pose)
        o, c_ = (K.tim["ivo"], K.tim["ivc"]) if kind == "in" else (K.tim["evo"], K.tim["evc"])
        w = lambda d: round(((d + 360.0) % 720.0) - 360.0, 1)           # noqa: E731
        e6[kind] = {"method": "pad follower on the camshaft mesh (lobe band z %.1f..%.1f), 1 deg" % (lz[0], lz[1]),
                    "padR": r_pad, "clearanceMm": clr, "baseGapMm": round(float(gap(np.zeros(len(ths))).max()), 3),
                    "valveLiftMesh": round(float(v_mesh.max()), 3),
                    "valveLiftSM": pv.raw(f"engine.valve.{'intake' if kind == 'in' else 'exhaust'}.lift"),
                    "valveLiftPose": round(float(v_pose.max()), 3),
                    "liftErrMm": round(float(v_mesh.max() - v_pose.max()), 3),
                    "maxDevFromPoseMm": round(float(np.abs(v_mesh - v_pose).max()), 3),
                    "devAtDeg": float(ths[int(np.argmax(np.abs(v_mesh - v_pose)))]),
                    "openMesh": round(mo % 720.0, 1), "closeMesh": round(mc % 720.0, 1), "peakMesh": round(mp % 720.0, 1),
                    "openPose": round(po % 720.0, 1), "closePose": round(pc % 720.0, 1), "peakPose": round(pp % 720.0, 1),
                    "openTiming": o, "closeTiming": c_, "thresholdMm": THR,
                    "openErrDeg": w(mo - po), "closeErrDeg": w(mc - pc), "peakErrDeg": w(mp - pp),
                    "durationMesh": round(mc - mo, 1), "durationPose": round(pc - po, 1)}
    # ------------------------------------------------------------ spring coil bind at full lift
    sp = pv.raw("geom.engine.int.springs")
    springs = {}
    for kind in ("in", "ex"):
        lmax = K.ep["valveLiftIn" if kind == "in" else "valveLiftEx"] * 1000.0
        for which, L_, wire, coils in (("outer", pv.mm("engine.valve.spring.outer.test_length"), sp["outer_wire"], sp["outer_coils"]),
                                       ("inner", pv.mm("engine.valve.spring.inner.test_length"), sp["inner_wire"], sp["inner_coils"])):
            solid = (coils + 1.0) * wire
            springs[f"{kind}_{which}"] = {"installedMm": L_, "atFullLiftMm": round(L_ - lmax, 2), "solidMm": round(solid, 2),
                                          "marginMm": round(L_ - lmax - solid, 2)}

    # ------------------------------------------------------------ E7 lod tags of the internals GLB
    lods, not_int = {}, []
    for nd in mi.nodes:
        ex_ = nd.get("extras") or {}
        if ex_.get("partId") and not ex_.get("partOf"):
            lv = ex_.get("lod")
            lods[lv] = lods.get(lv, 0) + 1
            if lv != "internal":
                not_int.append(nd.get("name"))
    e7 = {"partNodes": sum(lods.values()), "byLod": lods, "notInternal": not_int, "notInternalCount": len(not_int)}

    rep = {"bike": b, "glbInternals": os.path.relpath(gi, REPO), "glbExterior": os.path.relpath(ge, REPO),
           "stepDeg": a.step, "spacingMm": a.spacing, "epsMm": a.eps, "seconds": round(time.time() - t0, 1),
           "pairsTested": n_pairs_tested,
           "E4": {**e4, "collisions": collisions, "collisionCount": len(collisions),
                  "maxCollisionMm": collisions[0]["depthMm"] if collisions else 0.0,
                  "contacts": contacts, "contactsOk": all(c["ok"] for c in contacts),
                  "exclusions": [{"pair": sorted(k), "why": v} for k, v in EXCL.items()]},
           "valvePiston": vcl, "valvePistonMinMm": min(v["minClearanceMm"] for v in vcl.values()),
           "E5": e5, "E6": e6, "E7": e7, "springs": springs}
    num = lambda v: float(v["v"] if isinstance(v, dict) else v)        # noqa: E731
    rep["summary"] = {
        "collisionCount": len(collisions), "maxCollisionMm": rep["E4"]["maxCollisionMm"],
        "contactsOverAllow": sum(1 for c in contacts if not c["ok"]),
        "strokeErrMm": abs(e4["strokeErr"]), "pinErrMm": e4["pinErrMm"],
        "valvePistonMinMm": rep["valvePistonMinMm"],
        "e5HeadDiaMaxErrMm": round(max(abs(v["headDiaMesh"] - num(v["headDiaParam"])) for v in e5.values()), 3),
        "e5StemDiaMaxErrMm": round(max(abs(v["stemDiaMesh"] - num(v["stemDiaParam"])) for v in e5.values()), 3),
        "e6PeakMaxErrDeg": max(abs(v["peakErrDeg"]) for v in e6.values()),
        "e6OpenCloseMaxErrDeg": max(max(abs(v["openErrDeg"]), abs(v["closeErrDeg"])) for v in e6.values()),
        "e6LiftMaxErrMm": max(abs(v["liftErrMm"]) for v in e6.values()),
        "springMinMarginMm": min(v["marginMm"] for v in springs.values()),
        "e7NotInternal": e7["notInternalCount"]}
    os.makedirs(os.path.dirname(rp), exist_ok=True)
    json.dump(rep, open(rp, "w"), indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k not in ("E4",)}, indent=1)[:4000])
    print("E4", json.dumps({k: v for k, v in rep["E4"].items() if k not in ("collisions", "exclusions", "contacts")}))
    for c in collisions[:40]:
        print("  COLLIDE", c)
    for c in contacts:
        print("  contact", c["pair"], c["depthMm"], c["ok"])


if __name__ == "__main__":
    main()
