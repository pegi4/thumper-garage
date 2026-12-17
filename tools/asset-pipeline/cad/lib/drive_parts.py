"""Drivetrain package (MODELING-PLAN 5.2 step 9): front (engine) sprocket on the countershaft, its retainer plate,
rubber damper ring and bolts (FIG.206A refs 32-35), plus the drive-chain run data for the runtime chain (ref 36
CHAIN, DRIVE and ref 37 JOINT SET are generated at load time: D2 link count / pitch / path over both sprockets and
the frame chain rollers, swingarm buffer and guide).

A bike script (cad/dr650se/drivetrain.py) supplies cfg: keys (role -> parameter key), nodes, items, mat, explode,
std_override, chassis (world positions of the rear sprocket and chain rollers read from the rolling-chassis export).
Literal numbers are construction values noted in place.  Parts are built in world app mm (pkg_build).
"""
from __future__ import annotations

import math

import build123d as bd

from . import engine_cylinder as ECY
from .pkg_build import Pkg
from .rear_hub import sprocket as make_sprocket
from .route_solids import axis_frame


PLATE_H = 15.0        # 525 chain link-plate height (pitch line in the middle; E, DID 525 ~15 mm)


def ring_z(od, id_, z0, z1, x=0.0, y=0.0):
    s = bd.Solid.make_cylinder(od / 2.0, z1 - z0, bd.Plane(origin=(x, y, z0)))
    if id_ > 0:
        s = s - bd.Solid.make_cylinder(id_ / 2.0, z1 - z0 + 2.0, bd.Plane(origin=(x, y, z0 - 1.0)))
    return s


# ---------------------------------------------------------------------- chain run (pure python)
def _tangent(c1, r1, c2, r2, side):
    """Outer tangent of two circles (both wrapped on the same side): side +1 = upper run, -1 = lower run.
    Returns the tangent points on circle 1 and circle 2."""
    dx, dy = c2[0] - c1[0], c2[1] - c1[1]
    d = math.hypot(dx, dy)
    a = math.atan2(dy, dx)
    b = math.acos((r1 - r2) / d)
    t = a + side * b
    return (c1[0] + r1 * math.cos(t), c1[1] + r1 * math.sin(t)), (c2[0] + r2 * math.cos(t), c2[1] + r2 * math.sin(t)), t


def _tan(c1, r1, s1, c2, r2, s2, pick):
    """Common tangent of two circles, chain on side s1 of circle 1 and s2 of circle 2 (s = +1: the tangent point is
    at +r along the line normal n): (c2 - c1) . n = s1 r1 - s2 r2.  pick(p1, p2) selects one of the two solutions.
    Returns (p1, p2, angle of n)."""
    dx, dy = c2[0] - c1[0], c2[1] - c1[1]
    d = math.hypot(dx, dy)
    a = math.atan2(dy, dx)
    b = math.acos(max(-1.0, min(1.0, (s1 * r1 - s2 * r2) / d)))
    out = []
    for t in (a + b, a - b):
        n = (math.cos(t), math.sin(t))
        p1 = (c1[0] + s1 * r1 * n[0], c1[1] + s1 * r1 * n[1])
        p2 = (c2[0] + s2 * r2 * n[0], c2[1] + s2 * r2 * n[1])
        out.append((p1, p2, t))
    return next(o for o in out if pick(o[0], o[1]))


def _ang(c, p):
    return math.atan2(p[1] - c[1], p[0] - c[0])


def chain_run(front, r_f, rear, r_r, links, pitch, lift=None):
    """Rest-pose chain loop in the chain plane (x, y), mm.  Upper run taut (outer tangent over the tops), lower run
    from the rear sprocket bottom, optionally over a lifting roller lift = (centre, radius + half plate height),
    then straight to the front sprocket bottom; the rear span of the lower run sags (parabola) so the loop is
    exactly links x pitch.  Returns lengths, sag, path samples and one point per link pin."""
    up = _tan(front, r_f, 1, rear, r_r, 1, lambda p1, p2: p1[1] > front[1])
    lo = _tan(front, r_f, 1, rear, r_r, 1, lambda p1, p2: p1[1] < front[1])
    pf_u, pr_u = up[0], up[1]
    if lift:
        lc, lr = lift
        a = _tan(front, r_f, 1, lc, lr, -1, lambda p1, p2: p1[1] < front[1] and p2[1] > lc[1])
        b = _tan(lc, lr, -1, rear, r_r, 1, lambda p1, p2: p1[1] > lc[1] and p2[1] < rear[1])
        if a[1][0] < b[0][0]:                       # the roller does not touch the straight lower run
            lift = None
    if lift:
        pf_l, l_in = a[0], a[1]
        l_out, pr_l = b[0], b[1]
        roll_wrap = (_ang(lc, l_out) - _ang(lc, l_in)) % (2 * math.pi)
        roll_wrap = min(roll_wrap, 2 * math.pi - roll_wrap)
    else:
        pf_l, pr_l = lo[0], lo[1]
        l_in = l_out = pf_l
        roll_wrap = 0.0
    t_fu, t_fl = _ang(front, pf_u), _ang(front, pf_l)
    t_ru, t_rl = _ang(rear, pr_u), _ang(rear, pr_l)
    wrap_f = (t_fu - t_fl) % (2 * math.pi)          # lower -> through 0 deg -> upper
    wrap_r = (t_rl - t_ru) % (2 * math.pi)          # upper -> through 180 deg -> lower
    S = math.dist(pr_l, l_out)
    fixed = math.dist(pf_u, pr_u) + r_f * wrap_f + r_r * wrap_r + (lift[1] * roll_wrap if lift else 0.0) + \
        math.dist(l_in, pf_l)
    L_taut = fixed + S
    L_chain = links * pitch
    extra = L_chain - L_taut

    def par(h, f):
        return (pr_l[0] + (l_out[0] - pr_l[0]) * f, pr_l[1] + (l_out[1] - pr_l[1]) * f - 4 * h * f * (1 - f))

    def par_len(h, n=400):
        return sum(math.dist(par(h, k / n), par(h, (k + 1) / n)) for k in range(n))
    sag = math.sqrt(max(0.0, 3.0 * S * extra / 8.0))
    for _ in range(40):
        if extra <= 0:
            sag = 0.0
            break
        e = fixed + par_len(sag) - L_chain
        if abs(e) < 1e-4:
            break
        sag = max(0.0, sag - e / max(1e-6, 16.0 * sag / (3.0 * S)))
    pts = []

    def arc(c, r, a0, wrap, n):
        for k in range(n):
            a = a0 + wrap * k / n
            pts.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))

    def line(p, q, n):
        for k in range(n):
            pts.append((p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n))
    line(pf_u, pr_u, 200)                              # upper run, front -> rear
    arc(rear, r_r, t_ru, wrap_r, 120)
    for k in range(200):
        pts.append(par(sag, k / 200))
    if lift:
        a0 = _ang(lc, l_out)
        d = (_ang(lc, l_in) - a0 + math.pi) % (2 * math.pi) - math.pi
        arc(lc, lift[1], a0, d, 10)
    line(l_in, pf_l, 40)
    arc(front, r_f, t_fl, wrap_f, 60)
    pts.append(pts[0])
    pins, acc, target = [], 0.0, 0.0
    for i in range(len(pts) - 1):
        p, q = pts[i], pts[i + 1]
        seg = math.dist(p, q)
        while target <= acc + seg and len(pins) < links:
            f = (target - acc) / seg if seg else 0.0
            pins.append((p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f))
            target += pitch
        acc += seg
    return {"tautLengthMm": L_taut, "chainLengthMm": L_chain, "extraMm": extra, "lowerSpanMm": S, "sagMm": sag,
            "upperRun": [pf_u, pr_u], "lowerRun": [pr_l, l_out, l_in, pf_l], "liftRoller": bool(lift),
            "wrapFrontDeg": math.degrees(wrap_f), "wrapRearDeg": math.degrees(wrap_r), "path": pts, "pins": pins,
            "pathLengthMm": acc, "centreDistanceMm": math.dist(front, rear)}


def build(cfg, out_dir):
    P = Pkg(cfg, out_dir)
    pv, K, N, MAT = P.pv, cfg["keys"], cfg["nodes"], cfg["mat"]
    checks, layout = {}, {}
    ch = cfg["chassis"]

    with pv.part(N["sprocket"]):
        CS = pv.mm(K["countershaft"])
        teeth = pv.count(K["teeth"])
        pitch = pv.mm(K["pitch"])
        roller = pv.mm(K["roller"])
        hub_t = pv.mm(K["thk"])
        bore = pv.mm(K["spline_major"])
        pv.mm(K["spline_minor"])
        inner_w = pv.mm(K["inner_width"])
        g = pv.raw(K["geom"])
        zc = pv.mm(K["chain_line"])
    zc = float(CS[2]) if CS[2] else zc
    tooth_t = inner_w - 0.54                    # tooth width = chain inner width - 0.54 mm running clearance (E)
    plate, damper = g["plate"], g["damper"]
    sp, info = make_sprocket(teeth=teeth, pitch=pitch, roller_d=roller, thk=tooth_t, bolt_pcd=float(g["bolt_pcd"]),
                             bolts=int(g["bolts"]), bolt_hole_d=6.0, bore_d=bore)
    # hub boss on the inboard (+z) side: total width drive.sprocket.front.thk
    z_in = tooth_t / 2.0
    hub = ring_z(float(g["hub_od"]), bore, z_in - 0.5, hub_t - tooth_t / 2.0)
    for k in range(int(g["bolts"])):
        a = 2 * math.pi * k / int(g["bolts"])
        hub = hub - ring_z(6.0, 0.0, -50, 50, float(g["bolt_pcd"]) / 2 * math.cos(a), float(g["bolt_pcd"]) / 2 * math.sin(a))
    sp = ECY.union_all([sp, hub])
    M_s = axis_frame((CS[0], CS[1], zc), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0))
    sp_w = sp.moved(bd.Location((CS[0], CS[1], zc)))
    P.design(N["sprocket"], sp_w, M_s, material=MAT["sprocket"], side="L",
             extra={"teeth": teeth, "pitchDiaMm": round(info["pitch_d"], 3), "outerDiaMm": round(info["outer_d"], 2),
                    "spinAxis": "local z = countershaft axis", "chainLineZMm": zc})
    layout["sprocket"] = {"centre": [CS[0], CS[1], zc], "pitchDia": round(info["pitch_d"], 3),
                          "toothFaces": [round(zc - tooth_t / 2, 2), round(zc + tooth_t / 2, 2)]}
    checks["front_pitch_dia_mm"] = round(info["pitch_d"], 3)
    checks["front_pitch_dia_formula_mm"] = round(pitch / math.sin(math.pi / teeth), 3)
    # damper ring (ref 34): OUTBOARD face of the tooth plate, around the retainer plate and its bolt heads (param
    # geom.drive.sprocket_front: "on the outboard face"; it was built on the inboard face until 2026-12-17, where it
    # sat in the case recess on the internals' drive-shaft oil-seal retainer bolt). The chain's link plates ride on it
    # (the noise damper's job).
    with pv.part(N["damper"]):
        pv.raw(K["geom"])
    dmp = ring_z(float(damper["od"]), float(damper["id"]), zc - z_in - float(damper["t"]), zc - z_in, CS[0], CS[1])
    P.design(N["damper"], dmp, M_s, material=MAT["damper"], side="L")
    # retainer plate (ref 33): outboard face
    with pv.part(N["plate"]):
        pv.raw(K["geom"])
    z_po = zc - tooth_t / 2.0 - float(plate["t"])
    pl = ring_z(float(plate["od"]), bore - 4.0, z_po, zc - tooth_t / 2.0, CS[0], CS[1])
    P.design(N["plate"], pl, M_s, material=MAT["plate"], side="L")
    seats = []
    for k in range(int(g["bolts"])):
        a = 2 * math.pi * k / int(g["bolts"])
        seats.append(((CS[0] + float(g["bolt_pcd"]) / 2 * math.cos(a), CS[1] + float(g["bolt_pcd"]) / 2 * math.sin(a), z_po),
                      (0.0, 0.0, 1.0)))
    P.hw(N["bolts"], cfg["items"][N["bolts"]], seats, material=MAT["bolt"], side="L")
    layout["plateOuterZ"] = round(z_po, 2)

    # ------------------------------------------------------------ chain run (runtime, D2)
    with pv.part("chain_run"):
        links = pv.count(K["links"])
        pv.mm(K["pitch"])
        pv.mm(K["roller"])
        pv.mm(K["inner_width"])
        pv.raw(K["chain_type"])
        slack = pv.mm(K["slack"])
        pv.raw(K["rear_teeth"])
        rpd = pv.mm(K["rear_pitch_dia"])
        cta = pv.mm(K["cs_to_axle"])
    rear = ch["rearSprocket"]
    lift = next(((tuple(r["c"]), r["r"] + PLATE_H / 2.0) for r in ch.get("rollers", []) if r.get("run") == "lower"), None)
    run = chain_run((CS[0], CS[1]), info["pitch_d"] / 2.0, (rear[0], rear[1]), rpd / 2.0, links, pitch, lift=lift)
    rollers = ch.get("rollers", [])
    for r in rollers:                                    # pitch line vs roller surface (chain plate half-height 7.5)
        best = min(math.dist(p, r["c"]) for p in run["path"]) - r["r"]
        r["pitchLineGapMm"] = round(best, 1)
        r["plateEdgeGapMm"] = round(best - PLATE_H / 2.0, 1)
    P.runtime["chain"] = {
        "item": cfg["items_runtime"]["chain"], "joint": cfg["items_runtime"]["joint"],
        "links": links, "pitchMm": pitch, "rollerDiaMm": roller, "innerWidthMm": inner_w, "chainLineZMm": zc,
        "slackSpecMm": slack, "frontSprocket": {"node": N["sprocket"], "centreMm": [CS[0], CS[1], zc],
                                               "pitchRadiusMm": round(info["pitch_d"] / 2, 3), "teeth": teeth},
        "rearSprocket": {"node": "sprocket_rear", "centreMm": [rear[0], rear[1], zc], "pitchRadiusMm": rpd / 2,
                         "followsNode": "rig_rear_wheel"},
        "guides": rollers + ch.get("guides", []),
        "rest": {"tautLengthMm": round(run["tautLengthMm"], 2), "chainLengthMm": round(run["chainLengthMm"], 3),
                 "lowerRunSagMm": round(run["sagMm"], 1), "lowerRollerLifts": run["liftRoller"], "centreDistanceMm": round(run["centreDistanceMm"], 1),
                 "wrapFrontDeg": round(run["wrapFrontDeg"], 1), "wrapRearDeg": round(run["wrapRearDeg"], 1),
                 "upperRun": [[round(c, 2) for c in p] for p in run["upperRun"]],
                 "lowerRun": [[round(c, 2) for c in p] for p in run["lowerRun"]],
                 "pathLengthMm": round(run["pathLengthMm"], 2),
                 "pins": [[round(p[0], 2), round(p[1], 2)] for p in run["pins"]]},
        "note": "rest pose (swingarm at the export's static position); the runtime re-solves the loop for the "
                "current rear-axle position (taut upper run, sag on the lower run so the loop stays links x pitch)"}
    checks["chain_taut_length_mm"] = round(run["tautLengthMm"], 2)
    checks["chain_links_x_pitch_mm"] = round(run["chainLengthMm"], 3)
    checks["chain_length_diff_pitches"] = round((run["chainLengthMm"] - run["tautLengthMm"]) / pitch, 3)
    checks["countershaft_to_axle_mm"] = round(run["centreDistanceMm"], 1)
    checks["countershaft_to_axle_param_mm"] = cta
    checks["lower_run_sag_mm"] = round(run["sagMm"], 1)
    return P.finish({"checks": checks, "layout": layout, "overlayAxles": cfg.get("overlayAxles"),
                     "review": {"centreMm": [330.0, 380.0, -80.0], "mmPerPx": 0.8, "name": "drivetrain"}})
