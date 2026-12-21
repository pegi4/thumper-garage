"""DR650SE cables, hoses and wiring harness (CAD step of MODELING-PLAN 5.2 step 14) + the fittings that ride on them.

Input: params/dr650se/_cables_routes.json (geom.cables.route.<name>: final waypoints, relaxed by
pilot/dr650se_cables_route.py from the SM-figure seeds of _geom_cables.json).  Every route becomes one bent tube
(route_solids.tube along cable_route.Route.build(rest)), its node extras carry the runtime re-sweep data:

    extras.cable = {od, id, rmin, rpref, lengthMm, frames, waypoints [{name, mm, frame, kind, bow?}], poses
                    [{state, slackMm, minClearMm}], sm (service-manual page), material}

Fittings (each its own node, bound to its catalogue row): banjo eyes + ferrules are part of the brake-hose nodes
(537A-14 / 558A-22 are hose assemblies); cable-end ferrules / adjusters / the speedometer drive nut are part of the
cable assemblies; hose clips (421A-6, 155A-11 / 17), cable ties (350A-4..13, 155A-24, 420A-14, 462A-16), the
throttle-cable clamp + clip (462A-12 / 15), the clutch-cable boot (462A-10), the breather joint (155A-12) and the
fender-mounted speedometer-cable guide No.2 (330A-16 + screw 17 + washers 18 / 19) are separate nodes; one mesh per
clip / tie size (GPU instances).
"""
from __future__ import annotations

import json
import math
import os

import build123d as bd

from . import cable_route as CR
from . import engine_cylinder as ECY
from . import exhaust_route as ER
from . import route_solids as RS
from .front_wheel_build import REPO, m_t
from .pkg_build import Pkg, unit
from .route_solids import axis_frame

KIN = os.path.join(REPO, "public", "models", "dr650se_swingarm_shock.kinematics.json")


def _sub(a, b):
    return [a[i] - b[i] for i in range(3)]


def _add(a, b, s=1.0):
    return [a[i] + b[i] * s for i in range(3)]


def _cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def _perp(t):
    a = [1.0, 0.0, 0.0] if abs(t[0]) < 0.9 else [0.0, 1.0, 0.0]
    return unit(_cross(t, a))


def ring_local(ri, ro, w):
    """Annulus along local z, centred on z = 0."""
    o = bd.Solid.make_cylinder(ro, w, bd.Plane.XY.offset(-w / 2.0))
    i = bd.Solid.make_cylinder(ri, w + 2.0, bd.Plane.XY.offset(-w / 2.0 - 1.0))
    return o - i


def ring_world(c, axis, ri, ro, w):
    M = axis_frame(c, _perp(axis), axis)
    return ring_local(ri, ro, w).moved(RS.bd_loc(M))


def cyl(p, q, d):
    return ECY.cyl(tuple(p), tuple(q), d)


def tube_between(p, q, di, do):
    o = cyl(p, q, do)
    if di <= 0:
        return o
    t = unit(_sub(q, p))
    return o - cyl(_add(p, t, -1.0), _add(q, t, 1.0), di)


class Routes:
    def __init__(self, pv, K):
        self.pv, self.K = pv, K
        self.recs = {}
        for k in sorted(pv.P):
            if k.startswith("geom.cables.route."):
                self.recs[k.split(".")[-1]] = k

    def get(self, name):
        return self.pv.raw(self.recs[name])

    def rest(self, rec):
        spec = {**rec, "waypoints": rec["waypoints"]}
        return CR.Route(spec).build(self.K, {})

    def frames(self, r, step=1.0):
        return ER.frames(r, step)


def point_tangent_at(r, s):
    p, t = ER.point_at(r, max(0.0, min(s, r["length"])))
    return p, t


def build(cfg, out_dir):
    P = Pkg(cfg, out_dir)
    pv, N, MAT, I = P.pv, cfg["nodes"], cfg["mat"], cfg["items"]
    kin = json.load(open(KIN))
    with pv.part("_kin"):
        K = CR.Kin(pv.mm("chassis.head.bottom"), pv.raw("chassis.steering_axis.direction"),
                   pv.mm("chassis.swingarm.pivot"), kin.get("table") or [])
    seeds = {sd["name"]: {w["name"]: w["p"] for w in sd["waypoints"]} for sd in pv.raw("geom.cables.routes.seed")}
    RT = Routes(pv, K)
    checks, layout = {}, {"routes": {}}
    routes = {}
    # ================================================================ routes (one tube per route)
    for name in sorted(RT.recs):
        key = RT.recs[name]
        node = None
        with pv.part("_tmp"):
            rec = pv.raw(key)
        node = rec["node"]
        with pv.part(node):
            rec = pv.raw(key)
            pv.raw(f"geom.cables.size.{cfg['size_of'][name]}")
            pv.raw("geom.cables.routes.seed")
            pv.raw("geom.cables.poses")
        out = RT.rest(rec)
        r = out["route"]
        od, id_ = float(rec["od"]), float(rec.get("id") or 0.0)
        hollow = bool(rec.get("hollow")) and id_ > 0
        sol = RS.tube(r, od, id_ if hollow else 0.0)
        parts = [sol]
        fit = cfg["fittings"].get(name, {})
        p0, t0 = point_tangent_at(r, 0.0)
        p1, t1 = point_tangent_at(r, r["length"])
        # ---- banjo eyes + ferrules (brake hoses): eye ring around the union bolt, neck, ferrule over the hose end
        for end, (pe, te) in (("start", (p0, t0)), ("end", (p1, [-c for c in t1]))):
            b = fit.get(f"banjo_{end}")
            if not b:
                continue
            c, ax = b["c"], unit(b["axis"])
            d = unit(_sub(pe, c))
            parts.append(ring_world(c, ax, b["bolt_d"] / 2.0 + 0.2, b["eye_od"] / 2.0, b["t"]))
            parts.append(cyl(_add(c, d, b["eye_od"] / 2.0 - 1.0), pe, b["neck_d"]))
            parts.append(cyl(_add(pe, te, -2.0), _add(pe, te, b["ferrule_l"]), b["ferrule_d"]))
        # ---- cable-end ferrules / adjusters / nuts (outer cables)
        for end, (pe, te) in (("start", (p0, t0)), ("end", (p1, [-c for c in t1]))):
            f = fit.get(f"ferrule_{end}")
            if not f:
                continue
            q0 = _add(pe, te, f.get("back", 0.0))
            parts.append(tube_between(q0, _add(pe, te, f["l"]), f.get("id", 0.0), f["d"]))
        # ---- inner cable (clutch: stopper -> release arm) + nipple
        ic = fit.get("inner")
        if ic:
            parts.append(cyl(p1, ic["tip"], ic["d"]))
            parts.append(cyl(_add(ic["tip"], ic["nipple_axis"], -ic["nipple_l"] / 2.0),
                             _add(ic["tip"], ic["nipple_axis"], ic["nipple_l"] / 2.0), ic["nipple_d"]))
        shape = ECY.union_all(parts) if len(parts) > 1 else sol
        wl = CR.describe_waypoints(rec)
        extra = {"cable": {"od": od, "id": id_ if hollow else 0.0, "rmin": rec["rmin"], "rpref": rec.get("rpref"),
                           "lengthMm": round(r["length"], 1), "lengthReqMm": rec.get("lengthReqMm"),
                           "frames": sorted({w.get("frame", "frame") for w in rec["waypoints"]}),
                           "waypoints": wl, "poseSet": rec.get("poseSet"), "poses": rec.get("poses"),
                           "sm": rec.get("sm"), "group": rec.get("group"),
                           "note": "runtime re-sweep: cad/lib/cable_route.py rules (anchored points ride on their "
                                   "frame, free points blend between the anchors' frames, spare length bows along "
                                   "'bow')"}}
        P.design(node, shape, m_t(*p0), parent=None, material=MAT[rec["material"]], item=I.get(node),
                 side=cfg["side"].get(node), lod="exterior", modelled="full", drill=False, extra=extra)
        routes[name] = {"rec": rec, "route": r, "node": node}
        layout["routes"][name] = {"lengthMm": round(r["length"], 1), "od": od, "bendViolations": out["bendViolations"],
                                  "waypoints": len(rec["waypoints"])}

    def station(rname, wname):
        """Route point nearest to the named waypoint of a route (or of the trunk) -> (p, t, s)."""
        rr = routes[rname]
        wp = [w for w in rr["rec"]["waypoints"] if w["name"] == wname]
        target = wp[0]["p"] if wp else seeds.get(rname, {}).get(wname)
        fr = ER.frames(rr["route"], 1.0)
        if target is None:
            return None
        best = min(range(len(fr)), key=lambda i: sum((fr[i][0][k] - target[k]) ** 2 for k in range(3)))
        return fr[best][0], fr[best][1], best * 1.0

    def at_frac(rname, f):
        r = routes[rname]["route"]
        p, t = point_tangent_at(r, r["length"] * f)
        return p, t

    def at_s(rname, s):
        r = routes[rname]["route"]
        if s < 0:
            s = r["length"] + s
        return point_tangent_at(r, s)

    # ================================================================ rings (clips, ties) - one template per size
    def ring_group(group, item, ri, ro, w, places, material, lod="detail", explode_node=None):
        tpl = f"ring_{ri * 2:.1f}x{ro * 2:.1f}x{w:.1f}".replace(".", "p")
        Mws = [axis_frame(p, _perp(t), t) for p, t in places]
        with pv.part(group):
            pv.raw("geom.cables.clamps")
            pv.raw("geom.cables.harness_ties")
        if len(Mws) == 1:
            P.design(group, ring_local(ri, ro, w).moved(RS.bd_loc(Mws[0])), m_t(*places[0][0]), parent=None,
                     material=material, item=item, lod=lod, drill=False)
            return [group]
        names = [f"{group}_{k + 1}" for k in range(len(Mws))]
        P.custom_group(group, item, tpl, ring_local(ri, ro, w), Mws, parent=None, material=material, lod=lod,
                       nodes=names)
        return names

    TIE_W, TIE_T = 4.6, 1.3
    nodes_of = {}
    # --- harness ties (350A-4..13): stations on the trunk / branches
    ties = pv.raw("geom.cables.harness_ties")
    for item, tdef in ties.items():
        places = []
        seen = {}
        for st in tdef["stations"]:
            if f"harness_{st}" in routes:                 # a branch: ties at 1/2 (1 tie) or 1/3, 2/3 (2 ties)
                k = seen.get(st, 0)
                seen[st] = k + 1
                n_on = tdef["stations"].count(st)
                f = (k + 1) / (n_on + 1)
                places.append((at_frac(f"harness_{st}", f), routes[f"harness_{st}"]["rec"]["od"]))
            else:
                s_ = station("harness_trunk", st)
                if s_ is None:
                    continue
                places.append(((s_[0], s_[1]), routes["harness_trunk"]["rec"]["od"]))
        by_od = {}
        for (p, t), od in places:
            by_od.setdefault(od, []).append((p, t))
        g = cfg["tie_nodes"][item]
        allnames = []
        for j, (od, pl) in enumerate(sorted(by_od.items())):
            gname = g if len(by_od) == 1 else f"{g}_d{int(od)}"
            allnames += ring_group(gname, item, od / 2.0, od / 2.0 + TIE_T, TIE_W, pl, MAT["tie"])
        nodes_of[item] = allnames
    # --- clamps / clips / ties on cables and hoses (geom.cables.clamps)
    for c in pv.raw("geom.cables.clamps"):
        item, rnames, st, kind = c["item"], c["routes"], c["station"], c["kind"]
        node = cfg["clamp_nodes"][item]
        pl = []
        for rn in rnames:
            s_ = station(rn, st)
            if s_ is not None:
                pl.append((s_[0], s_[1], routes[rn]["rec"]["od"]))
        if not pl:
            continue
        with pv.part(node):
            pv.raw("geom.cables.clamps")
        if kind == "tie" and len(pl) == 1:
            p, t, od = pl[0]
            ring_group(node, item, od / 2.0, od / 2.0 + TIE_T, TIE_W, [(p, t)], MAT["tie"])
            nodes_of[item] = [node]
            continue
        # band / clip / tie around several cables: one ring per cable + a bridge between them
        sh = []
        for p, t, od in pl:
            sh.append(ring_world(p, t, od / 2.0, od / 2.0 + (1.6 if kind == "band" else TIE_T),
                                 8.0 if kind == "band" else TIE_W, ))
        for (pa, ta, oda), (pb, tb, odb) in zip(pl, pl[1:]):
            d = _sub(pb, pa)
            L = math.sqrt(sum(x * x for x in d))
            if L > 1e-6:
                u = unit(d)
                qa, qb = _add(pa, u, oda / 2.0 + 0.5), _add(pb, u, -(odb / 2.0 + 0.5))
                if sum((qb[i] - qa[i]) * u[i] for i in range(3)) > 0.3:
                    sh.append(cyl(qa, qb, 3.0 if kind == "band" else 2.2))
        P.design(node, ECY.union_all(sh), m_t(*pl[0][0]), parent=None,
                 material=MAT["clamp"] if kind == "band" else MAT["tie"], item=item, lod="detail", drill=False)
        nodes_of[item] = [node]
    # --- hose clips: fuel hose (421A-6 x 2) + breather (155A-11 x 4)
    for item, rn, ss, ri_add in ((I["_fuel_clips"], "fuel_hose", (7.0, -7.0), 0.0),
                                 (I["_breather_clips"], "breather", (6.0, 18.0, -20.0, -6.0), 0.0)):
        od = routes[rn]["rec"]["od"]
        pl = [at_s(rn, s) for s in ss]
        nodes_of[item] = ring_group(cfg["clip_nodes"][item], item, od / 2.0 + ri_add, od / 2.0 + 1.6, 5.0, pl,
                                    MAT["clip"])
    # --- fuel-hose spring (421A-7): anti-kink coil modelled as a closed sleeve at the hose's mid length
    sp_item = I["_fuel_spring"]
    od = routes["fuel_hose"]["rec"]["od"]
    r_f = routes["fuel_hose"]["route"]
    s_mid = r_f["length"] * 0.5
    pa, ta = point_tangent_at(r_f, s_mid - 12.0)
    pb_, tb = point_tangent_at(r_f, s_mid + 12.0)
    with pv.part(cfg["spring_node"]):
        pv.raw("geom.cables.size.fuel_hose")
    seg = ER.route([pa, point_tangent_at(r_f, s_mid)[0], pb_], [od * 2.0])
    P.design(cfg["spring_node"], RS.tube(seg, od + 1.6, od), m_t(*pa), parent=None, material=MAT["clip"],
             item=sp_item, lod="detail", modelled="simplified", drill=False)
    nodes_of[sp_item] = [cfg["spring_node"]]
    # --- drain-plug clip (155A-17, ID 14.5 free; on the rubber plug body OD 13)
    dp = cfg["drain_plug"]
    with pv.part(cfg["drain_clip_node"]):
        pv.raw("geom.cables.anchor.drain_plug")
    P.design(cfg["drain_clip_node"], ring_world(dp["c"], dp["axis"], dp["od"] / 2.0, dp["od"] / 2.0 + 1.6, 5.0),
             m_t(*dp["c"]), parent=None, material=MAT["clip"], item=I["_drain_clip"], lod="detail", drill=False)
    # --- clutch-cable boot (462A-10): rubber sleeve over the inner cable at the stopper
    ic = cfg["fittings"]["clutch"]["inner"]
    pe = point_tangent_at(routes["clutch"]["route"], routes["clutch"]["route"]["length"])[0]
    u = unit(_sub(ic["tip"], pe))
    with pv.part(cfg["boot_node"]):
        pv.raw("geom.cables.anchor.clutch_arm")
    P.design(cfg["boot_node"], tube_between(_add(pe, u, ic["boot_gap"]), _add(pe, u, ic["boot_gap"] + ic["boot_l"]),
                                            ic["d"], ic["boot_d"]),
             m_t(*pe), parent=None, material=MAT["boot"], item=I["_boot"], lod="detail", drill=False)
    # --- breather joint (155A-12): sleeve over the hose where it leaves the spigot
    jn = cfg["joint_node"]
    with pv.part(jn):
        pv.raw("geom.cables.anchor.breather_spigot")
    odb = routes["breather"]["rec"]["od"]
    pj, tj = at_s("breather", 30.0)
    P.design(jn, ring_world(pj, tj, odb / 2.0, odb / 2.0 + 2.5, 14.0), m_t(*pj), parent=None, material=MAT["joint"],
             item=I["_joint"], lod="detail", drill=False)
    # --- speedometer-cable guide No.2 on the front fender (330A-16 + screw 17 + washers 18 / 19)
    g2 = cfg["guide2"]
    s_ = station("speedo", "fender_guide")
    if s_ is not None:
        pg, tg, _ = s_
        ods = routes["speedo"]["rec"]["od"]
        mnt = g2["mount"]                     # fender surface point + outward normal (route solver probe)
        q, n = mnt["surface"], unit(mnt["normal"])
        eye = ring_world(pg, tg, ods / 2.0, ods / 2.0 + 1.8, 6.0)
        # tab from the eye down to the fender surface: plate t 1.6 x 12 wide, its lower face on the fender
        ptab = _add(q, n, 0.8)
        d = _sub(pg, ptab)
        tab = cyl(ptab, _add(pg, unit(d), -(ods / 2.0 + 0.6)), 10.0) if sum(x * x for x in d) > 4.0 else None
        pad = cyl(_add(q, n, 0.0), _add(q, n, 1.6), 16.0)
        with pv.part(g2["node"]):
            pv.raw("geom.cables.anchor.meter_socket")
        P.design(g2["node"], ECY.union_all([eye, pad] + ([tab] if tab else [])), m_t(*pg), parent=None,
                 material=MAT["clamp"], item=I["_guide2"], lod="detail", drill=False)
        # screw through the pad into the fender: washer 18 (6.5 x 18 x 1.6) on the pad, washer 19 on it, screw head
        nodes_of[I["_guide2"]] = [g2["node"]]
        z = 1.6
        for wn, wi in ((g2["washer_node"], I["_guide2_washer"]), (g2["washer2_node"], I["_guide2_washer2"])):
            _, wspec, wres = P.std(wi)
            P.hw(wn, wi, [(_add(q, n, z), [-c for c in n])], parent=None, material=MAT["washer"], drill=False)
            z += float(wres["dims"].get("h") or 1.0)
        P.hw(g2["screw_node"], I["_guide2_screw"], [(_add(q, n, z), [-c for c in n])], parent=None,
             material=MAT["bolt"], drill=False)
        layout["guide2"] = {"eye": [round(c, 2) for c in pg], "surface": q, "normal": n}
    checks["routes"] = {k: {"lengthMm": v["lengthMm"], "bendViolations": len(v["bendViolations"])}
                        for k, v in layout["routes"].items()}
    layout["nodesOf"] = nodes_of
    man = P.finish({"checks": checks, "layout": layout})
    return man
