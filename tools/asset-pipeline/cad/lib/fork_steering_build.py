"""Shared front fork + steering + handlebar/controls build (MODELING-PLAN 5.2 step 4).

A bike script supplies `cfg` (see cad/dr650se/fork_steering.py): bike, maker, node names, the
catalogue item of every node, materials, explode spec, the parameter-key prefixes and the chassis
role map, standard-part overrides (each with its provenance), not-modelled / runtime decisions.

Geometry (app frame, mm; +X fwd, +Y up, +Z rider's right):
  * steering axis: chassis.steering_axis.direction through chassis.steering_axis.ground_point;
    s(P) = (P - ground point) . axis.  rig_steer at chassis.head.bottom (front-wheel GLB contract).
  * fork axis: parallel to the steering axis through F0 = axle - axle_lead * n (n = forward normal);
    its distance from the steering axis is the clamp offset (asserted).  Legs at z = +-spacing/2.
  * leg frame (Rz(rake) about F0): t = local y = s - s(axle).  Stem frame (Rz(rake) about the rig
    origin): v = s - s(head.bottom), x = forward normal, fork axes at x = clamp offset.
  * every derived position is registered with ParamView.derived (formula + inputs + propagated tol),
    and each node records the keys it reads (node extras `prov`).

Output (out_dir): one GLB per part / template (CAD frame) + manifest.json for
blender/fork_steering_assemble.py.
"""
from __future__ import annotations

import math
import os

import build123d as bd

from . import brake as BR
from . import fork as FK
from . import handlebar as HB
from . import std_parts as SP
from . import triple_clamp as TC
from .front_wheel_build import REPO, Builder, Roles, m_ident, m_mul, m_rx, m_ry, m_rz, m_t  # noqa: F401
from .wheel import cyl_z, tube_z


# ------------------------------------------------------------------ small vector helpers
def vadd(a, b):
    return [a[i] + b[i] for i in range(3)]


def vsub(a, b):
    return [a[i] - b[i] for i in range(3)]


def vmul(a, k):
    return [x * k for x in a]


def dot(a, b):
    return sum(a[i] * b[i] for i in range(3))


def rot_z_to(u):
    """3x3 (as 4x4) rotation taking +Z onto the unit vector u (Rodrigues)."""
    n = math.sqrt(dot(u, u))
    u = [x / n for x in u]
    z = [0.0, 0.0, 1.0]
    c = dot(z, u)
    if c > 1 - 1e-12:
        return m_ident()
    if c < -1 + 1e-12:
        return m_rx(180)
    k = [z[1] * u[2] - z[2] * u[1], z[2] * u[0] - z[0] * u[2], z[0] * u[1] - z[1] * u[0]]
    s = math.sqrt(dot(k, k))
    k = [x / s for x in k]
    K = [[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]
    K2 = [[sum(K[i][m] * K[m][j] for m in range(3)) for j in range(3)] for i in range(3)]
    R = [[(1.0 if i == j else 0.0) + s * K[i][j] + (1 - c) * K2[i][j] for j in range(3)] for i in range(3)]
    return [R[0] + [0.0], R[1] + [0.0], R[2] + [0.0], [0, 0, 0, 1.0]]


def place(p, u):
    """Matrix putting a std part (bearing face z = 0, head +Z) at p with its +Z along u."""
    return m_mul(m_t(*p), rot_z_to(u))


class FSBuilder(Builder):
    """Builder whose std-part overrides may carry their own provenance tag / tol (a size decoded
    from the Suzuki part-number pattern is `derived`, an assumed one `estimated`)."""

    def std_prov(self, node, item_id, spec, res):
        prov = super().std_prov(node, item_id, spec, res)
        ov = self.cfg.get("std_override", {}).get(item_id)
        if ov and ov.get("tag"):
            prov[0]["tag"] = ov["tag"]
            if ov.get("tol") is not None:
                prov[0]["tol"] = ov["tol"]
            self.pv.uses.setdefault(node, {})[prov[0]["key"]] = prov[0]
        return prov

    def stdp(self, item_id, node):
        """std template + dims, provenance attached to `node`."""
        tpl, spec, res = self.std(item_id)
        self.std_prov(node, item_id, spec, res)
        return tpl, spec, res["dims"]


# ------------------------------------------------------------------ build
def build(cfg, out_dir):
    B = FSBuilder(cfg, out_dir)
    R, pv = B.R, B.pv
    N, I, MAT = cfg["nodes"], cfg["items"], cfg["materials"]
    K = cfg["keys"]                                     # prefixes: fork, tc, hb, ctl

    def k(sec, name):
        return f"{K[sec]}.{name}"

    def mm(sec, name, idx=None):
        return pv.mm(k(sec, name), idx) if idx is not None else pv.mm(k(sec, name))

    def tol_of(keys):
        t = 0.0
        for kk in keys:
            r = pv.rec(kk)
            if r["tag"] == "estimated":
                tv = pv.tol_mm(kk) if r.get("unit") in ("mm", "m", "cm", "in") else r.get("tol", 0.0)
                t += max(tv) if isinstance(tv, list) else float(tv or 0.0)
        return round(t, 3)

    def D(key, value, inputs, formula):
        est = any(pv.rec(i)["tag"] == "estimated" for i in inputs)
        return pv.derived(key, value, inputs, formula, tol=(tol_of(inputs) if est else None))

    lat_dir = {"R": 1.0, "L": -1.0}

    # ================================================================ layout (derived keys "fs.*")
    with pv.part("_layout"):
        Os = R.mm("steer_origin")
        a = [float(x) for x in R.raw("steer_axis_dir")]
        A = R.mm("axle")
        S0 = R.mm("steer_ground")
        lead = R.mm("axle_lead")
        clamp_off = R.mm("clamp_offset")
        spacing = R.mm("fork_spacing")
        head_top = R.mm("head_top")
        stroke = R.mm("stroke")
    nf = [a[1], -a[0], 0.0]
    rake = math.degrees(math.atan2(-a[0], a[1]))
    sA = dot(vsub(A, S0), a)
    sO = dot(vsub(Os, S0), a)
    F0 = vsub(A, vmul(nf, lead))
    d_fork = dot(vsub(F0, S0), nf)
    if abs(d_fork - clamp_off) > 0.5:
        raise RuntimeError(f"fork axis {d_fork:.2f} mm from the steering axis vs clamp offset {clamp_off}")
    d_rig = dot(vsub(Os, S0), nf)
    rk = {kk: R.key(kk) for kk in ("steer_origin", "steer_axis_dir", "axle", "steer_ground", "axle_lead",
                                    "clamp_offset", "fork_spacing", "head_top", "stroke")}
    with pv.part("_layout"):
        D("fs.rake_deg", rake, [rk["steer_axis_dir"]], "atan2(-axis.x, axis.y) (deg from vertical)")
        D("fs.fork_axis_offset", d_fork, [rk["axle"], rk["axle_lead"], rk["steer_ground"], rk["steer_axis_dir"]],
          "(axle - axle_lead * n - ground point) . n, n = forward normal of the steering axis")
        D("fs.v_axle_from_rig", sA - sO, [rk["axle"], rk["steer_origin"], rk["steer_ground"], rk["steer_axis_dir"]],
          "s(axle) - s(rig_steer): leg t -> stem v offset")
        t_top = D("fs.tube_top_t", dot(vsub(head_top, S0), a) - sA, [rk["head_top"], rk["axle"], rk["steer_ground"]],
                  "s(chassis.head.top) - s(axle): inner-tube top flush with the upper-bracket top (SM 5-19); "
                  "bracket top plane through head.top")
        tv = t_top + sA - sO                                     # t -> v offset applied below
        t2v = sA - sO
        # --- fork internals along the leg (t)
        s0 = mm("fork", "static_sag")
        t_sb = mm("fork", "slider.bottom_t")
        t_floor = D("fs.slider_floor_t", t_sb + mm("fork", "slider.floor_t"),
                    [k("fork", "slider.bottom_t"), k("fork", "slider.floor_t")], "slider bottom + floor thickness")
        t_ol1 = D("fs.oil_lock_top_t", t_floor + mm("fork", "oil_lock.len"), ["fs.slider_floor_t", k("fork", "oil_lock.len")],
                  "oil-lock piece seated on the slider floor")
        t_it0 = D("fs.inner_tube_bottom_t", t_ol1 + stroke - s0, ["fs.oil_lock_top_t", rk["stroke"], k("fork", "static_sag")],
                  "bottom-out stop (inner-tube bottom on the oil-lock piece) is (stroke - static sag) below the rest position")
        lip_t = mm("fork", "inner_tube.lip_t")
        L_rs = D("fs.rebound_spring_rest", mm("fork", "rebound_spring.solid") + s0,
                 [k("fork", "rebound_spring.solid"), k("fork", "static_sag")],
                 "top-out stop = rebound spring solid: rest length = solid + static sag (F2: compression + extension = stroke)")
        t_h0 = D("fs.cyl_head_bottom_t", t_it0 + lip_t + L_rs,
                 ["fs.inner_tube_bottom_t", k("fork", "inner_tube.lip_t"), "fs.rebound_spring_rest"],
                 "rebound spring between the inner-tube lip and the damper-rod head")
        t_h1 = D("fs.cyl_head_top_t", t_h0 + mm("fork", "cylinder.head_len"),
                 ["fs.cyl_head_bottom_t", k("fork", "cylinder.head_len")], "head length")
        L_sp = D("fs.spring_rest_len", mm("fork", "spring.free_length") - mm("fork", "spring.preload") - s0,
                 [k("fork", "spring.free_length"), k("fork", "spring.preload"), k("fork", "static_sag")],
                 "free length - preload (top-out) - static sag")
        t_sp1 = t_h1 + L_sp
        t_w1 = t_sp1 + mm("fork", "spring_washer.thk")
        t_cap0 = t_top - mm("fork", "cap.insert")
        L_spacer = D("fs.spacer_len", t_cap0 - t_w1,
                     ["fs.tube_top_t", k("fork", "cap.insert"), "fs.cyl_head_top_t", "fs.spring_rest_len",
                      k("fork", "spring_washer.thk")], "cap bottom - spring washer top (spring on the damper-rod head)")
        if L_spacer < 10:
            raise RuntimeError(f"fork spacer {L_spacer:.1f} mm: the spring stack does not fit")
        # seal stack (slider top, going down)
        t_st = mm("fork", "slider.top_t")
        dust_h = mm("fork", "seal.dust_h")
        t_ds0 = t_st                                             # dust-seal flange face on the slider top
        t_ring1 = t_st - dust_h * 0.6
        t_ring0 = t_ring1 - mm("fork", "seal.stopper_t")
        t_seal0 = t_ring0 - mm("fork", "seal.oil_h")
        t_wsh0 = t_seal0 - mm("fork", "seal.washer_t")
        t_sm0 = D("fs.slide_metal_bottom_t", t_wsh0 - mm("fork", "bushing.width"),
                  [k("fork", "slider.top_t"), k("fork", "seal.dust_h"), k("fork", "seal.stopper_t"),
                   k("fork", "seal.oil_h"), k("fork", "seal.washer_t"), k("fork", "bushing.width")],
                  "seal stack under the dust seal: stopper ring, oil seal, washer, slide metal")
        overlap = D("fs.bushing_overlap_topout", t_sm0 - (t_it0 + 2.0 + mm("fork", "bushing.width")) - s0,
                    ["fs.slide_metal_bottom_t", "fs.inner_tube_bottom_t", k("fork", "bushing.width"), k("fork", "static_sag")],
                    "gap between the two bushings at top-out (inner bushing 2 mm above the tube end)")
        # lower / upper bracket (t and v)
        t_lb0, t_lb1 = mm("tc", "lower.bottom_t"), mm("tc", "lower.top_t")
        v_ub1 = t_top + t2v
        v_ub0 = v_ub1 - mm("tc", "upper.thk")
    # explode helper ----------------------------------------------------------
    EX = cfg.get("explode", {})

    def ex(node, side=None):
        e = EX.get(node)
        if not e:
            return {"explode": (0.0, 0.0, 0.0), "delay": 0.0}
        ax, lat, fwd, dl = e
        sg = lat_dir.get(side, 1.0)
        v = vadd(vadd(vmul(a, ax), vmul(nf, fwd)), [0.0, 0.0, lat * sg])
        return {"explode": tuple(round(x, 4) for x in v), "delay": dl}

    out = {"rig": {}, "layout": {}}
    rig = out["rig"]
    with pv.part("rig_steer"):
        R.mm("steer_origin"), R.raw("steer_axis_dir")
    rig["rig_steer"] = {"rig": "steer", "app_mm": Os, "axis_dir": a, "prov": pv.prov("rig_steer"),
                        "note": "origin on the steering axis (chassis.head.bottom, shared with the front-wheel GLB); "
                                "local +Y = steering axis"}
    with pv.part("rig_front_wheel"):
        R.mm("axle")
    rig["rig_fork_slider"] = {"rig": "forkSlider", "app_mm": A, "prov": pv.prov("rig_front_wheel"),
                              "note": "origin at the front axle; slides along steer-local +Y"}
    rig["rig_front_wheel"] = {"rig": "frontWheel", "app_mm": A, "prov": pv.prov("rig_front_wheel"),
                              "note": "origin at the front axle (no parts in this GLB; keeps the rig chain complete)"}
    ST, SL = "rig_steer", "rig_fork_slider"
    Rz = m_rz(rake)
    legs = {}
    for side, sg in (("R", 1.0), ("L", -1.0)):
        F0k = [F0[0], F0[1], sg * spacing / 2.0]
        legs[side] = {"F0": F0k, "z": sg * spacing / 2.0,
                      "M_st": m_mul(m_t(*vsub(F0k, Os)), Rz), "M_sl": m_mul(m_t(*vsub(F0k, A)), Rz)}

    # ================================================================ fork legs
    with pv.part("_fork"):
        tube_od = R.mm("tube_od")
        wall = mm("fork", "inner_tube.wall")
        tube_id = tube_od - 2 * wall
        b_thk, b_w = mm("fork", "bushing.thk"), mm("fork", "bushing.width")
        slider_od, slider_bore_seal = R.mm("slider_od"), R.mm("slider_bore")
        body_od = mm("fork", "slider.body_od")
        body_bore = tube_od + 2 * b_thk + 0.4
    axle_d = R.mm("axle_d")
    lug_in, lug_t = R.mm("lug_inner_lat"), R.mm("lug_t")
    for side, sg in (("R", 1.0), ("L", -1.0)):
        L = legs[side]
        s = side.lower()
        n = lambda base: N[base].format(s=s)                     # noqa: E731
        fr_st, fr_sl = n("leg_frame"), n("slider_frame")
        B.empty(fr_st, parent=ST, matrix=L["M_st"], side=side, group="front",
                extra={"note": "fork-leg frame (steer side): origin = fork-axis foot point, +Y = fork axis"})
        B.empty(fr_sl, parent=SL, matrix=L["M_sl"], side=side, group="front",
                extra={"note": "fork-leg frame (slider side): origin = fork-axis foot point, +Y = fork axis"})
        damper = n("damper")
        B.empty(damper, parent=fr_st, item=I[damper], side=side, group="front", **ex(damper, side),
                extra={"note": "DAMPER ASSY steer-side parent; its slider-side components are under " + fr_sl})
        # ---- inner tube + bushing + cap + O-ring + spacer + washer + spring (steer side)
        nd = n("inner_tube")
        with pv.part(nd):
            R.mm("tube_od"), mm("fork", "inner_tube.wall"), mm("fork", "inner_tube.lip_t"), mm("fork", "inner_tube.lip_id")
            pv.mm("fs.tube_top_t"), pv.mm("fs.inner_tube_bottom_t")
        tube = FK.inner_tube(od=tube_od, wall=wall, t0=t_it0, t1=t_top, lip_t=lip_t,
                             lip_id=mm("fork", "inner_tube.lip_id"))
        B.part(nd, tube, parent=damper, material=MAT["inner_tube"], item=I[nd], side=side, group="front", **ex(nd, side))
        nd = n("bushing")
        with pv.part(nd):
            R.mm("tube_od"), mm("fork", "bushing.thk"), mm("fork", "bushing.width"), pv.mm("fs.inner_tube_bottom_t")
        B.part(nd, FK.ring(tube_od / 2.0, tube_od / 2.0 + b_thk, t_it0 + 2.0, t_it0 + 2.0 + b_w), parent=damper,
               material=MAT["bushing"], item=I[nd], side=side, lod="internal", modelled="hidden", group="front",
               **ex(nd, side))
        nd = n("cap")
        with pv.part(nd):
            fl_t = mm("fork", "cap.flange_t")
            hex_h = D(f"fs.cap_hex_h", mm("fork", "cap.above") - fl_t, [k("fork", "cap.above"), k("fork", "cap.flange_t")],
                      "cap height above the tube - flange")
            mm("fork", "cap.insert"), mm("fork", "cap.hex_af"), pv.mm("fs.tube_top_t"), mm("fork", "cap.oring_cs")
        cs = mm("fork", "cap.oring_cs")
        B.part(nd, FK.fork_cap(tube_id=tube_id, insert_len=mm("fork", "cap.insert"), flange_od=tube_od, flange_t=fl_t,
                               hex_af=mm("fork", "cap.hex_af"), hex_h=hex_h, t_top=t_top, oring_groove=cs * 0.6),
               parent=damper, material=MAT["cap"], item=I[nd], side=side, group="front", **ex(nd, side))
        nd = n("cap_oring")
        with pv.part(nd):
            mm("fork", "cap.oring_cs"), pv.mm("fs.tube_top_t"), R.mm("tube_od"), mm("fork", "inner_tube.wall")
        B.part(nd, FK.torus_y(tube_id / 2.0 - cs / 2.0 - 0.05, cs / 2.0, t_top - 3.0), parent=damper,
               material=MAT["seal"], item=I[nd], side=side, lod="internal", modelled="hidden", group="front", **ex(nd, side))
        nd = n("spacer")
        with pv.part(nd):
            pv.mm("fs.spacer_len"), mm("fork", "spacer.od"), mm("fork", "spacer.wall")
        B.part(nd, FK.spacer(od=mm("fork", "spacer.od"), wall=mm("fork", "spacer.wall"), t0=t_w1, t1=t_cap0),
               parent=damper, material=MAT["spacer"], item=I[nd], side=side, lod="internal", modelled="hidden",
               group="front", **ex(nd, side))
        nd = n("spring_washer")
        with pv.part(nd):
            mm("fork", "spring_washer.thk"), mm("fork", "spacer.od"), pv.mm("fs.spring_rest_len")
        B.part(nd, FK.ring(mm("fork", "spacer.od") / 2.0 - 7.0, mm("fork", "spacer.od") / 2.0, t_sp1, t_w1),
               parent=damper, material=MAT["spacer"], item=I[nd], side=side, lod="internal", modelled="hidden",
               group="front", **ex(nd, side))
        nd = n("spring")
        with pv.part(nd):
            od_s, wd = mm("fork", "spring.od"), mm("fork", "spring.wire")
            coils = pv.count(k("fork", "spring.coils"))
            pv.mm("fs.spring_rest_len"), pv.mm("fs.cyl_head_top_t")
        B.part(nd, FK.helix_y(od_s / 2.0 - wd / 2.0, wd, t_h1, t_sp1, coils), parent=damper, material=MAT["spring"],
               item=I[nd], side=side, lod="internal", modelled="hidden", group="front", **ex(nd, side),
               extra={"note": "rest (static-sag) length; the runtime rig does not compress it"})
        # ---- slider side
        ot = n("outer_tube")
        B.empty(ot, parent=fr_sl, item=I[ot], side=side, group="front", **ex(ot, side))
        with pv.part(n("outer_body")):
            mm("fork", "slider.body_od"), mm("fork", "slider.foot_top_t"), mm("fork", "slider.top_t"),
            mm("fork", "slider.seal_housing_len"), R.mm("slider_od"), R.mm("slider_bore"), R.mm("tube_od"),
            mm("fork", "bushing.thk"), pv.mm("fs.slide_metal_bottom_t")
        t_ft = mm("fork", "slider.foot_top_t")
        body = FK.slider_body(t0=t_ft, t1=t_st, body_od=body_od, housing_od=slider_od,
                              housing_len=mm("fork", "slider.seal_housing_len"), bore=body_bore,
                              seat_bore=tube_od + 2 * b_thk, seat_t0=t_sm0, seat_t1=t_wsh0, seal_bore=slider_bore_seal)
        with pv.part(n("outer_foot")):
            mm("fork", "slider.bottom_t"), mm("fork", "slider.floor_t"), mm("fork", "slider.foot_top_t"), R.mm("slider_od"),
            R.mm("axle_lead"), R.mm("axle_d"), R.mm("lug_inner_lat"), R.mm("lug_t"), mm("fork", "axle_boss.r")
        # axle boss lateral extent in leg-local z: app z of the lug -> minus the leg centre
        z_lug_in, z_lug_out = sg * lug_in, sg * (lug_in + lug_t)
        bz0, bz1 = z_lug_in - L["z"], z_lug_out - L["z"]
        boss_r = mm("fork", "axle_boss.r")
        studs, lugs = [], []
        if cfg["axle_holder_side"] == side:
            with pv.part(n("outer_foot")):
                sdy = mm("fork", "axle_holder.stud_dy")
                sd = mm("fork", "axle_holder.stud_d")
                fth = mm("fork", "axle_holder.front_t")
            zc_l = (bz0 + bz1) / 2.0
            dz = abs(bz1 - bz0) / 2.0 - sd * 0.5 - 2.5
            studs = [(lead, st_, zc_l + sz * dz, sd / 2.0, boss_r) for st_ in (-sdy, sdy) for sz in (-1, 1)]
        if cfg["caliper_side"] == side:
            # caliper lugs: same params and formulas as cad/lib/front_wheel_build._caliper (lug centres on
            # the slider's rear surface at t1 / t2; lateral span = mounting-bolt head face .. bracket face)
            with pv.part(n("outer_foot")):
                lug_r = mm("fork", "caliper_lug.r")
                t1, t2 = R.mm("fork.caliper_lug_t1"), R.mm("fork.caliper_lug_t2")
                disc_lat, disc_thk, pad_t = R.mm("disc.lat"), R.mm("disc.thk"), R.mm("pad.thickness")
                p_len, c_wall = R.mm("caliper.piston_len"), R.mm("caliper.wall")
                bk_t, bk_gap = R.mm("caliper.bracket_t"), R.mm("caliper.bracket_gap")
            _, cb_spec, _ = B.std(cfg["caliper_bolt_item"])
            o = -1.0 if side == "L" else 1.0
            zf = disc_thk / 2.0 + pad_t
            z_br = disc_lat + o * (zf + p_len + c_wall + bk_gap + bk_t / 2.0)
            z_br_out = z_br + o * bk_t / 2.0
            z_head = z_br - o * (bk_t / 2.0 - 1.0) + o * float(cb_spec["L"])
            out["layout"]["caliperLugZ"] = [round(z_head, 2), round(z_br_out, 2)]
            for lt in (t1, t2):
                lugs.append((-slider_od / 2.0, lt, lug_r, z_head - L["z"], z_br_out - L["z"]))
        foot_lugs = [g for g in lugs if g[1] - g[2] < t_ft]
        body_lugs = [g for g in lugs if g[1] - g[2] >= t_ft]
        foot = FK.slider_foot(t_bottom=t_sb, t_floor=t_floor, t_top=t_ft, od=slider_od, bore=body_bore,
                              bolt_hole_r=5.2, axle_x=lead, axle_r=axle_d / 2.0 + 0.1, boss_r=boss_r, boss_z0=bz0,
                              boss_z1=bz1, split_holder=bool(studs), lugs=foot_lugs, lug_hole_r=4.25, studs=studs)
        for (lx, lt, lr, lz0, lz1) in body_lugs:
            body = body + FK.slider_lug(lx=lx, lt=lt, lr=lr, z0=lz0, z1=lz1, hole_r=4.25, body_r=body_od / 2.0,
                                        bore=body_bore)
        B.part(n("outer_body"), body, parent=ot, material=MAT["outer_body"], side=side, group="front",
               extra={"partOf": ot})
        B.part(n("outer_foot"), foot, parent=ot, material=MAT["outer_foot"], side=side, group="front",
               extra={"partOf": ot})
        # seals
        for role, shape, mat_, lod, mod in (
                ("slide_metal", FK.ring(tube_od / 2.0, tube_od / 2.0 + b_thk, t_sm0, t_wsh0), "bushing", "internal", "hidden"),
                ("seal_washer", FK.ring(tube_od / 2.0 + 0.3, slider_bore_seal / 2.0, t_wsh0, t_seal0), "washer", "internal", "hidden"),
                ("oil_seal", FK.lip_seal(d=tube_od, D=slider_bore_seal, B=t_ring0 - t_seal0, t_face=t_ring0), "seal", "internal", "hidden"),
                ("stopper_ring", FK.ring(slider_bore_seal / 2.0 - 2.0, slider_bore_seal / 2.0, t_ring0, t_ring1), "ring", "internal", "hidden"),
                ("dust_seal", FK.dust_seal(d=tube_od, D=slider_bore_seal, h=dust_h, t0=t_ds0,
                                           flange_od=mm("fork", "seal.dust_flange_od")), "seal", "detail", "full")):
            nd = n(role)
            with pv.part(nd):
                R.mm("tube_od"), R.mm("slider_bore"), pv.mm("fs.slide_metal_bottom_t"), mm("fork", "slider.top_t")
                mm("fork", {"slide_metal": "bushing.width", "seal_washer": "seal.washer_t", "oil_seal": "seal.oil_h",
                            "stopper_ring": "seal.stopper_t", "dust_seal": "seal.dust_h"}[role])
            B.part(nd, shape, parent=fr_sl, material=MAT[mat_], item=I[nd], side=side, lod=lod, modelled=mod,
                   group="front", **ex(nd, side))
        # damper rod (cylinder), piston ring, rebound spring, oil lock, bolt, gasket
        nd = n("cylinder")
        with pv.part(nd):
            c_od = mm("fork", "cylinder.od")
            mm("fork", "cylinder.head_len"), mm("fork", "cylinder.thread_bore"), mm("fork", "cylinder.ring_w")
            pv.mm("fs.cyl_head_bottom_t"), pv.mm("fs.slider_floor_t"), R.mm("tube_od"), mm("fork", "inner_tube.wall")
        ring_w = mm("fork", "cylinder.ring_w")
        head_od = tube_id - 0.6
        rg_t = (t_h0 + t_h1) / 2.0 - ring_w / 2.0
        B.part(nd, FK.damper_cylinder(rod_od=c_od, rod_bore=c_od - 6.0, head_od=head_od, t0=t_floor, t_head0=t_h0,
                                      t_head1=t_h1, ring_groove_t=rg_t, ring_groove_w=ring_w, ring_groove_d=1.2,
                                      thread_bore_r=mm("fork", "cylinder.thread_bore") / 2.0),
               parent=fr_sl, material=MAT["cylinder"], item=I[nd], side=side, lod="internal", modelled="hidden",
               group="front", **ex(nd, side))
        nd = n("piston_ring")
        with pv.part(nd):
            mm("fork", "cylinder.ring_w"), pv.mm("fs.cyl_head_bottom_t"), R.mm("tube_od"), mm("fork", "inner_tube.wall")
        B.part(nd, FK.ring(head_od / 2.0 - 1.2, tube_id / 2.0 - 0.05, rg_t, rg_t + ring_w), parent=fr_sl,
               material=MAT["seal"], item=I[nd], side=side, lod="internal", modelled="hidden", group="front", **ex(nd, side))
        nd = n("rebound_spring")
        with pv.part(nd):
            rw = mm("fork", "rebound_spring.wire")
            pv.mm("fs.rebound_spring_rest"), mm("fork", "rebound_spring.solid"), mm("fork", "cylinder.od")
        n_rs = max(2, int(round(mm("fork", "rebound_spring.solid") / rw)) - 2)
        B.part(nd, FK.helix_y(c_od / 2.0 + rw / 2.0 + 0.6, rw, t_it0 + lip_t, t_h0, n_rs), parent=fr_sl,
               material=MAT["spring"], item=I[nd], side=side, lod="internal", modelled="hidden", group="front",
               **ex(nd, side), extra={"note": f"{n_rs} active coils = solid / wire - 2 dead turns (visual)"})
        nd = n("oil_lock")
        with pv.part(nd):
            mm("fork", "oil_lock.od"), mm("fork", "oil_lock.len"), pv.mm("fs.slider_floor_t"), mm("fork", "cylinder.od")
        B.part(nd, FK.oil_lock_piece(od=mm("fork", "oil_lock.od"), bore=c_od + 0.2, t0=t_floor,
                                     length=mm("fork", "oil_lock.len")),
               parent=fr_sl, material=MAT["cylinder"], item=I[nd], side=side, lod="internal", modelled="hidden",
               group="front", **ex(nd, side))
        nd = n("gasket")
        with pv.part(nd):
            gd = mm("fork", "gasket")
            mm("fork", "slider.bottom_t")
        B.part(nd, FK.ring(gd[0] / 2.0, gd[1] / 2.0, t_sb - gd[2], t_sb), parent=fr_sl, material=MAT["gasket"],
               item=I[nd], side=side, lod="internal", modelled="hidden", group="front", **ex(nd, side))
        nd = n("cyl_bolt")
        tpl, spec, dims = B.stdp(I[nd], nd)
        with pv.part(nd):
            mm("fork", "gasket"), mm("fork", "slider.bottom_t")
        B.instances(nd + "_grp", tpl, [nd], [place([0, t_sb - gd[2], 0], [0, -1, 0])], parent=fr_sl,
                    material=MAT["bolt"], item=I[nd], side=side, lod="detail", group="hardware", prov_from=nd,
                    **ex(nd, side))
        legs[side].update(studs=studs, bz=(bz0, bz1), lugs=lugs)

        # ---- boot guide, boot, bands (+ hose clamp on the caliper side)
        with pv.part(n("boot_guide")):
            g_len, g_od = mm("fork", "boot_guide.len"), mm("fork", "boot_guide.od")
            lug_l, lug_w = mm("fork", "boot_guide.lug", 0), mm("fork", "boot_guide.lug", 1)
            mm("fork", "slider.top_t"), mm("fork", "slider.seal_housing_len"), R.mm("slider_od")
        t_g0 = t_st - mm("fork", "slider.seal_housing_len") + 1.0
        g = FK.boot_guide(ri=slider_od / 2.0, ro=g_od / 2.0, t0=t_g0, length=g_len, lug_x=-slider_od / 2.0 - lug_l,
                          lug_w=lug_w, lug_t=4.0, bolt_r=3.3, slit_w=2.0)
        B.part(n("boot_guide"), g, parent=fr_sl, material=MAT["boot_guide"], item=I[n("boot_guide")], side=side,
               group="front", slot=cfg.get("slots", {}).get("boot_guide"), **ex(n("boot_guide"), side))
        nd = n("boot_guide_bolt")
        tpl, spec, dims = B.stdp(I[nd], nd)
        bx = (-slider_od / 2.0 - lug_l - slider_od / 2.0) / 2.0
        tb_ = t_g0 + g_len / 2.0
        B.instances(nd + "_grp", tpl, [nd], [place([bx, tb_, lug_w / 2.0], [0, 0, 1])], parent=fr_sl,
                    material=MAT["bolt"], item=I[nd], side=side, group="hardware", prov_from=n("boot_guide"),
                    **ex(nd, side))
        with pv.part(n("boot")):
            b_od, b_p, b_wall = mm("fork", "boot.od"), mm("fork", "boot.pitch"), mm("fork", "boot.wall")
            cuff = mm("fork", "boot.cuff_len")
            mm("tc", "lower.bottom_t"), mm("fork", "slider.top_t"), R.mm("slider_od"), R.mm("tube_od")
        t_c0 = t_g0 + g_len + 0.5
        t_c1 = t_c0 + cuff
        t_u1 = t_lb0 - 4.0
        t_u0 = t_u1 - cuff
        boot = FK.boot(cuff_lo=(slider_od / 2.0, slider_od / 2.0 + b_wall + 0.6, t_c0, t_c1),
                       cuff_hi=(tube_od / 2.0, tube_od / 2.0 + b_wall + 0.6, t_u0, t_u1),
                       t_b0=t_c1 + 6.0, t_b1=t_u0 - 6.0, od=b_od, r_in=slider_od / 2.0 - 3.0 if False else tube_od / 2.0 + 6.0,
                       pitch=b_p, wall=b_wall)
        # lower cuff sits on the slider top (t_st): the cuff above it is open (dust seal flange inside)
        nd = n("boot")
        B.part(nd, boot, parent=fr_st, material=MAT["boot"], item=I[nd], side=side, group="front",
               slot=cfg.get("slots", {}).get("boot"), **ex(nd, side),
               extra={"note": "rest-pose gaiter: the lower cuff is on the slider (rig forkSlider) but the node rides "
                              "with the steer side; it does not stretch with travel"})
        with pv.part(n("band_lower")):
            bw, bt = mm("fork", "band.width"), mm("fork", "band.thk")
            mm("fork", "boot.wall"), R.mm("slider_od")
        nd = n("band_lower")
        B.part(nd, FK.band(ri=slider_od / 2.0 + b_wall + 0.6, width=bw, thk=bt, t=(t_c0 + t_c1) / 2.0, lug_side=-1.0),
               parent=fr_sl, material=MAT["band"], item=I[nd], side=side, lod="detail", group="front", **ex(nd, side))
        nd = n("band_upper")
        with pv.part(nd):
            mm("fork", "band.width"), mm("fork", "band.thk"), mm("fork", "boot.wall"), R.mm("tube_od")
            mm("tc", "lower.bottom_t")
        B.part(nd, FK.band(ri=tube_od / 2.0 + b_wall + 0.6, width=bw, thk=bt, t=(t_u0 + t_u1) / 2.0, lug_side=-1.0),
               parent=fr_st, material=MAT["band"], item=I[nd], side=side, lod="detail", group="front", **ex(nd, side))
        legs[side].update(t_g0=t_g0, g_len=g_len, bolt_x=bx, lug_l=lug_l, lug_w=lug_w)

    # ---- axle holder + nuts (holder side)
    hs = cfg["axle_holder_side"]
    if hs:
        L = legs[hs]
        s = hs.lower()
        n = lambda base: N[base].format(s=s)                     # noqa: E731
        nd = N["axle_holder"]
        with pv.part(nd):
            mm("fork", "axle_holder.stud_dy"), mm("fork", "axle_holder.stud_d"), mm("fork", "axle_holder.front_t")
            mm("fork", "axle_boss.r"), R.mm("axle_lead"), R.mm("axle_d"), R.mm("lug_inner_lat"), R.mm("lug_t")
        fth = mm("fork", "axle_holder.front_t")
        bz0, bz1 = L["bz"]
        h = FK.axle_holder(axle_x=lead, axle_r=axle_d / 2.0 + 0.1, boss_r=boss_r, z0=bz0, z1=bz1,
                           studs=[(st_, sz) for (_, st_, sz, _, _) in L["studs"]], stud_hole_r=sd / 2.0 + 0.3, front_t=fth)
        B.part(nd, h, parent=n("slider_frame"), material=MAT["outer_foot"], item=I[nd], side=hs, group="front",
               **ex(nd, hs))
        tpl, spec, dims = B.stdp(I[N["axle_holder_nuts"]], N["axle_holder_nuts"])
        x_face = lead + boss_r
        mats = [place([x_face, st_, sz], [1, 0, 0]) for (_, st_, sz, _, _) in L["studs"]]
        B.instances(N["axle_holder_nuts"], tpl, [f"{N['axle_holder_nut_prefix']}{i + 1}" for i in range(len(mats))],
                    mats, parent=n("slider_frame"), material=MAT["nut"], item=I[N["axle_holder_nuts"]], side=hs,
                    group="hardware", **ex(N["axle_holder_nuts"], hs))
        out["layout"]["axleHolderStudsLeg"] = L["studs"]

    # ---- brake-hose clamp on the caliper-side boot guide lug (537A-15/16); the same clamp on the other leg's lug
    #      holds the speedometer cable (330A-14/15, cable routing 2026-12-18): loop on the leg's outboard side
    hcs = cfg.get("hose_clamp") or []
    for hc in ([hcs] if isinstance(hcs, dict) else hcs):
        L = legs[hc["side"]]
        s = hc["side"].lower()
        n = lambda base: N[base].format(s=s)                     # noqa: E731
        with pv.part(hc["node"]):
            hl, hw_, ht = (mm("fork", "hose_clamp", i) for i in range(3))
            mm("fork", "boot_guide.lug"), mm("fork", "boot_guide.len")
        zs = -1.0 if hc["side"] == "L" else 1.0                  # outboard = -z on the left leg, +z on the right
        x_rear = -slider_od / 2.0 - L["lug_l"]
        tcl = L["t_g0"] + L["g_len"] * 0.5 + 9.0
        clamp = FK.box(x_rear - ht, x_rear, tcl - hw_ / 2.0, tcl + hw_ / 2.0, -hl / 2.0, hl / 2.0)
        loop = FK.cyl_y(5.5, tcl - hw_ / 2.0, tcl + hw_ / 2.0, x_rear - 6.0, zs * (hl / 2.0 + 3.0)) - \
            FK.cyl_y(4.0, tcl - hw_, tcl + hw_, x_rear - 6.0, zs * (hl / 2.0 + 3.0))
        B.part(hc["node"], clamp + loop, parent=n("slider_frame"), material=MAT["clamp"], item=hc["item"],
               side=hc["side"], lod="detail", group=hc.get("group", "brakes"), **ex(hc["node"], hc["side"]))
        tpl, spec, dims = B.stdp(hc["screw_item"], hc["screw_node"])
        B.instances(hc["screw_node"] + "_grp", tpl, [hc["screw_node"]], [place([x_rear - ht, tcl, 0.0], [-1, 0, 0])],
                    parent=n("slider_frame"), material=MAT["bolt"], item=hc["screw_item"], side=hc["side"],
                    group="hardware", prov_from=hc["node"], **ex(hc["screw_node"], hc["side"]))

    # ================================================================ steering stem + brackets
    SF = N["stem_frame"]
    B.empty(SF, parent=ST, matrix=Rz, group="front",
            extra={"note": "steering frame: origin = rig_steer, +Y = steering axis, +X = forward normal"})
    fx = d_fork - d_rig                                          # fork axes in the stem frame
    fz = spacing / 2.0
    with pv.part("_clamp"):
        boss_wall = mm("tc", "boss_wall")
        boss_od = tube_od + 2 * boss_wall
        brg_k = k("tc", "bearing")
        brg = {f: float(pv.field(brg_k, f)) for f in ("d", "D", "B")}
        stem_bore = mm("tc", "stem.bore")
        sb_od = mm("tc", "stem_boss_od")
        ear_l, ear_w = mm("tc", "pinch.ear", 0), mm("tc", "pinch.ear", 1)
    v_lb0, v_lb1 = t_lb0 + t2v, t_lb1 + t2v
    # stack along the stem (v): lower bearing on the bracket, upper bearing under the steering nut
    with pv.part("_clamp"):
        sn_h = mm("tc", "stem_nut.h")
        hn_af, hn_h = mm("tc", "head_nut.af"), mm("tc", "head_nut.h")
        ht_keys = [R.key(r_) for r_ in ("head_tube_bottom_v", "frame_head_top") if R.has(r_)]
    if len(ht_keys) == 2:
        # bearing cups flush with the frame's head-tube faces (outer races pressed in): the lower
        # bearing sits on a seat collar of the stem above the bracket, the steering nut on the upper
        # inner race.  Head-tube faces = frame package keys (FR2 shares them).
        with pv.part("_clamp"):
            v_ht0 = R.mm("head_tube_bottom_v")
            v_ht1 = dot(vsub(R.mm("frame_head_top"), S0), a) - sO
        v_lbr0 = D("fs.lower_bearing_bottom_v", v_ht0, [ht_keys[0]], "lower cup flush with the head-tube bottom face")
        v_ubr0 = D("fs.upper_bearing_bottom_v", v_ht1 - brg["B"], [ht_keys[1], rk["steer_origin"], brg_k],
                   "upper cup flush with the head-tube top face: s(frame.head_tube.top) - s(rig_steer) - B")
        v_sn0 = v_ubr0 + brg["B"] + 0.5
        v_sn1 = v_sn0 + sn_h
        if v_lbr0 < v_lb1 - 0.05 or v_sn1 > v_ub0 - 0.3:
            raise RuntimeError(f"head tube {v_ht0:.1f}..{v_ht1:.1f} does not fit between the brackets "
                               f"({v_lb1:.1f} / {v_ub0:.1f}) with the bearings and the steering nut")
    else:
        v_sn1 = v_ub0 - 1.5
        v_sn0 = v_sn1 - sn_h
        v_ubr0 = v_sn0 - brg["B"]
        v_lbr0 = v_lb1
    v_lbr1 = v_lbr0 + brg["B"]
    with pv.part("_clamp"):
        D("fs.head_tube_implied", v_ubr0 + brg["B"] - v_lbr0, [k("tc", "lower.top_t"), "fs.tube_top_t", k("tc", "upper.thk"),
                                                               k("tc", "stem_nut.h"), brg_k] + ht_keys,
          "upper-bearing top - lower-bearing bottom (cups flush with the head-tube faces) = head-tube length")
    with pv.part(N["stem_washer"]):
        _, wspec, wdims = B.stdp(I[N["stem_washer"]], N["stem_washer"])
    w_t = float(wspec["B"])
    # stem-top thread = the stem-head washer bore (catalogue name 'WASHER,STEM HEAD (24.5X34X1.6)') - 0.5
    thread_d = float(math.floor(float(wspec["d"])))
    stem_rec = {"key": f"name:{I[N['stem_washer']]}", "tag": "oem-manual", "v": [float(wspec["d"]), thread_d],
                "src": f"catalogue name {B.items[I[N['stem_washer']]][1]['oemName']!r}: washer bore -> stem thread M{thread_d:g}"}
    for nd_ in (N["under_bracket"], N["head_nut"], N["upper_bracket"]):
        pv.uses.setdefault(nd_, {})[stem_rec["key"]] = stem_rec
    v_w0, v_w1 = v_ub1, v_ub1 + w_t
    v_hn1 = v_w1 + hn_h
    v_stem_top = v_hn1 - 1.0
    # implied head tube vs frame head tube (report only)
    ht_top_fr = dot(vsub(R.mm("frame_head_top"), S0), a) - sO
    ht_bot_fr = R.mm("head_tube_bottom_v") if R.has("head_tube_bottom_v") else \
        dot(vsub(R.mm("frame_head_bottom"), S0), a) - sO
    out["layout"]["impliedHeadTube"] = {
        "v_bottom_face": round(v_lbr0, 2), "v_top_face": round(v_ubr0 + brg["B"], 2),
        "frame_head_tube_v": [round(ht_bot_fr, 2), round(ht_top_fr, 2)],
        "delta_bottom_mm": round(v_lbr0 - ht_bot_fr, 2), "delta_top_mm": round(v_ubr0 + brg["B"] - ht_top_fr, 2),
        "note": "v = mm along the steering axis from rig_steer (chassis.head.bottom); see the params conflict note"}

    nd = N["under_bracket"]
    with pv.part(nd):
        mm("tc", "lower.bottom_t"), mm("tc", "lower.top_t"), mm("tc", "lower.web_t"), mm("tc", "boss_wall")
        mm("tc", "stem_boss_od"), mm("tc", "stem.bore"), pv.field(brg_k, "d"), pv.mm("fs.fork_axis_offset")
        R.mm("fork_spacing"), R.mm("tube_od"), mm("tc", "pinch.ear"), pv.mm("fs.tube_top_t")
    pinch_v = [v_lb0 + (v_lb1 - v_lb0) * f for f in (0.27, 0.73)]
    lb = TC.lower_bracket_stem(fork_x=fx, fork_z=fz, fork_d=tube_od, boss_od=boss_od, stem_boss_od=sb_od, v_bot=v_lb0,
                               v_top=v_lb1, web_t=mm("tc", "lower.web_t"), stem_d=brg["d"], stem_bore=stem_bore,
                               v_stem_top=v_stem_top, thread_d=thread_d, v_thread0=v_sn1, ear_len=ear_l, ear_w=ear_w,
                               pinch_bolt_r=4.25, slit_w=2.0, pinch_v=pinch_v, seat_v1=v_lbr0,
                               seat_od=brg["d"] + 0.4 * (brg["D"] - brg["d"]))
    B.part(nd, lb, parent=SF, material=MAT["bracket"], item=I[nd], group="front", **ex(nd))
    for which, v0 in (("bearing_lower", v_lbr0), ("bearing_upper", v_ubr0)):
        nd = N[which]
        tpl, spec, dims = B.stdp(I[nd], nd)
        with pv.part(nd):
            pv.field(brg_k, "B"), mm("tc", "lower.top_t") if which == "bearing_lower" else pv.mm("fs.tube_top_t")
        B.instances(nd + "_grp", tpl, [nd], [m_mul(m_t(0, v0 + brg["B"] / 2.0, 0), m_rx(-90))], parent=SF,
                    material=MAT["bearing"], item=I[nd], lod="internal", group="front", prov_from=nd, **ex(nd))
    nd = N["steering_nut"]
    with pv.part(nd):
        mm("tc", "stem_nut.h"), mm("tc", "stem_nut.od"), pv.field(brg_k, "d")
    B.part(nd, TC.ring_nut(d=brg["d"], od=mm("tc", "stem_nut.od"), h=sn_h, v0=v_sn0), parent=SF,
           material=MAT["nut"], item=I[nd], lod="internal", group="front", **ex(nd))
    nd = N["upper_bracket"]
    with pv.part(nd):
        hb_hz, hb_hx = mm("hb", "holder_z"), mm("hb", "holder_x")
        so = mm("tc", "handle_mount.sleeve_od")
        mm("tc", "upper.thk"), mm("tc", "boss_wall"), mm("tc", "stem_boss_od"), pv.mm("fs.tube_top_t")
        pv.mm("fs.fork_axis_offset"), R.mm("fork_spacing"), R.mm("tube_od"), mm("tc", "pinch.ear")
    holder_pts = [(hb_hx, -hb_hz), (hb_hx, hb_hz)]
    ub = TC.upper_bracket(fork_x=fx, fork_z=fz, fork_d=tube_od, boss_od=boss_od, stem_d=thread_d + 0.5,
                          stem_boss_od=sb_od, v0=v_ub0, v1=v_ub1, holder_pts=holder_pts, holder_hole_r=so / 2.0 + 0.2,
                          ear_len=ear_l, ear_w=ear_w, pinch_bolt_r=5.25, slit_w=2.0)
    B.part(nd, ub, parent=SF, material=MAT["bracket"], item=I[nd], group="front", **ex(nd))
    nd = N["stem_washer"]
    with pv.part(nd):
        pv.mm("fs.tube_top_t")
    B.instances(nd + "_grp", B.stdp(I[nd], nd)[0], [nd], [m_mul(m_t(0, v_w0, 0), m_rx(-90))], parent=SF,
                material=MAT["washer"], item=I[nd], group="hardware", prov_from=nd, **ex(nd))
    nd = N["head_nut"]
    with pv.part(nd):
        mm("tc", "head_nut.af"), mm("tc", "head_nut.h"), pv.mm("fs.tube_top_t")
    B.part(nd, TC.hex_nut(d=thread_d, af=hn_af, h=hn_h, v0=v_w1), parent=SF, material=MAT["nut"], item=I[nd],
           group="front", **ex(nd))
    nd = N["stem_cap"]
    with pv.part(nd):
        mm("tc", "cap_h"), mm("tc", "head_nut.h"), mm("tc", "stem.bore")
    import re as _re
    cap_name = B.items[I[nd]][1]["oemName"]
    cap_od = float(_re.search(r"OD:?\s*(\d+(?:\.\d+)?)", cap_name).group(1))
    pv.uses[nd][f"name:{I[nd]}"] = {"key": f"name:{I[nd]}", "tag": "oem-manual", "v": cap_od,
                                    "src": f"catalogue name {cap_name!r}"}
    B.part(nd, TC.stem_cap(od=cap_od, h=mm("tc", "cap_h"), v0=v_stem_top, plug_d=stem_bore - 0.3, plug_h=6.0),
           parent=SF, material=MAT["plastic"], item=I[nd], lod="detail", group="front", **ex(nd))
    # pinch bolts: lower (2 per side), upper (1 per side); heads outboard, along z
    for grp, item_key, vs, rows in ((N["lower_pinch"], "lower_pinch", pinch_v, "lower_pinch_prefix"),
                                    (N["upper_pinch"], "upper_pinch", [(v_ub0 + v_ub1) / 2.0], "upper_pinch_prefix")):
        tpl, spec, dims = B.stdp(I[grp], grp)
        with pv.part(grp):
            mm("tc", "pinch.ear"), mm("tc", "boss_wall"), R.mm("tube_od"), pv.mm("fs.fork_axis_offset")
        xe = fx - boss_od / 2.0 - ear_l + ear_l * 0.5
        mats = []
        for sg in (1.0, -1.0):
            for v in vs:
                mats.append(place([xe, v, sg * (fz + ear_w / 2.0)], [0, 0, sg]))
        B.instances(grp, tpl, [f"{N[rows]}{i + 1}" for i in range(len(mats))], mats, parent=SF, material=MAT["bolt"],
                    item=I[grp], group="hardware", **ex(grp))
    # handlebar mounts: upper damper (above), lower holder, rubber (below), washer, nut, through-bolt
    with pv.part("_holder"):
        ud_od, ud_h = mm("tc", "handle_mount.upper_damper", 0), mm("tc", "handle_mount.upper_damper", 1)
        lr_od, lr_h = mm("tc", "handle_mount.lower_rubber", 0), mm("tc", "handle_mount.lower_rubber", 1)
        bar_h = mm("hb", "bar_h")
        h_w, h_d = mm("hb", "holder.size", 0), mm("hb", "holder.size", 1)
        cap_t, bdx = mm("hb", "holder.cap_thk"), mm("hb", "holder.bolt_dx")
        bar_d = R.mm("bar_d")
    v_bar = D("fs.bar_axis_v", v_ub1 + bar_h, ["fs.tube_top_t", k("hb", "bar_h")], "upper-bracket top + bar_h")
    hold_prov = dict(pv.uses.get("_holder", {}))
    for nd_key, shape_fn, mat_k in (
            ("upper_damper", lambda z: TC.rubber_bush(ri=so / 2.0 + 0.2, ro=ud_od / 2.0, h=ud_h, v0=v_ub1, x=hb_hx, z=z), "rubber"),
            ("lower_rubber", lambda z: TC.rubber_bush(ri=so / 2.0 + 0.2, ro=lr_od / 2.0, h=lr_h, v0=v_ub0 - lr_h, x=hb_hx, z=z), "rubber")):
        grp = N[nd_key]
        tpl = B.template(f"{grp}_tpl", shape_fn(0.0))
        pv.uses[grp] = dict(hold_prov)
        B.instances(grp, tpl, [f"{grp}_{i + 1}" for i in range(2)], [m_t(0, 0, sg * hb_hz) for sg in (1, -1)],
                    parent=SF, material=MAT[mat_k], item=I[grp], group="front", **ex(grp))
    hbolt = N["holder_bolts_lower"]
    tpl_hb, spec_hb, dims_hb = B.stdp(I[hbolt], hbolt)
    hw_ = N["holder_washers"]
    tpl_w, spec_w, dims_w = B.stdp(I[hw_], hw_)
    hn_ = N["holder_nuts"]
    tpl_n, spec_n, dims_n = B.stdp(I[hn_], hn_)
    v_rb = v_ub0 - lr_h
    v_wb = v_rb - float(dims_w["h"])
    v_nb = v_wb - float(dims_n["m"])
    L_hb = float(spec_hb["L"])
    for side, sg in (("R", 1.0), ("L", -1.0)):
        nd = N["holder_lower"].format(s=side.lower())
        pv.uses[nd] = dict(hold_prov)
        lo = TC.holder_lower(x=hb_hx, z=sg * hb_hz, v0=v_ub1 + ud_h, v_axis=v_bar, bar_d=bar_d, width=h_w, depth=h_d,
                             bolt_hole_r=float(spec_hb["d"]) / 2.0 + 0.3, stud_r=so / 2.0, stud_len=0.0)
        # rubber-mount sleeve through the bracket
        lo = lo + FK.tube_y(float(spec_hb["d"]) / 2.0 + 0.3, so / 2.0, v_ub0 - lr_h + 0.0, v_ub1 + ud_h + 0.1).moved(
            bd.Location((hb_hx, 0, sg * hb_hz)))
        B.part(nd, lo, parent=SF, material=MAT["holder"], item=I[N["holder_lower_item"]], side=side, group="front",
               **ex(nd, side))
        nd = N["holder_upper"].format(s=side.lower())
        pv.uses[nd] = dict(hold_prov)
        B.part(nd, TC.holder_upper(x=hb_hx, z=sg * hb_hz, v_axis=v_bar, bar_d=bar_d, width=h_w, depth=h_d, thk=cap_t,
                                   bolt_dx=bdx, bolt_hole_r=4.3),
               parent=SF, material=MAT["holder"], item=I[N["holder_upper_item"]], side=side, group="front", **ex(nd, side))
    # through-bolt: head down at the nut end? -> head in the saddle pocket (top), shank down through
    v_head = v_nb - 2.0 + L_hb
    if v_head > v_bar - bar_d / 2.0 - 2.0:
        raise RuntimeError(f"holder bolt M{spec_hb['d']}x{L_hb} too long for the stack (head at v {v_head:.1f})")
    with pv.part(hbolt):
        pv.mm("fs.bar_axis_v")
    mats = [place([hb_hx, v_head, sg * hb_hz], [0, 1, 0]) for sg in (1, -1)]
    B.instances(hbolt, tpl_hb, [f"{hbolt}_{i + 1}" for i in range(2)], mats, parent=SF, material=MAT["bolt"],
                item=I[hbolt], group="hardware", **ex(hbolt))
    B.instances(hw_, tpl_w, [f"{hw_}_{i + 1}" for i in range(2)],
                [place([hb_hx, v_rb, sg * hb_hz], [0, -1, 0]) for sg in (1, -1)], parent=SF, material=MAT["washer"],
                item=I[hw_], group="hardware", **ex(hw_))
    B.instances(hn_, tpl_n, [f"{hn_}_{i + 1}" for i in range(2)],
                [place([hb_hx, v_wb, sg * hb_hz], [0, -1, 0]) for sg in (1, -1)], parent=SF, material=MAT["nut"],
                item=I[hn_], group="hardware", **ex(hn_))
    hob = N["holder_bolts"]
    tpl, spec, dims = B.stdp(I[hob], hob)
    v_cap_top = v_bar + bar_d / 2.0 + cap_t
    mats = [place([hb_hx + sx * bdx, v_bar + cap_t + 2.0, sg * hb_hz], [0, 1, 0]) for sg in (1, -1) for sx in (-1, 1)]
    B.instances(hob, tpl, [f"{N['holder_bolt_prefix']}{i + 1}" for i in range(4)], mats, parent=SF,
                material=MAT["bolt"], item=I[hob], group="hardware", **ex(hob))
    out["layout"]["holderBolt"] = {"L": L_hb, "head_v": round(v_head, 2), "nut_bottom_v": round(v_nb, 2),
                                   "protrusion_mm": round(v_nb - (v_head - L_hb), 2)}
    # upper bracket clip (cable clip on the front edge, centre-left)
    nd = N["clip"]
    with pv.part(nd):
        cw, ch, ct = (mm("tc", "clip", i) for i in range(3))
        pv.mm("fs.tube_top_t"), mm("tc", "stem_boss_od")
    clip = TC.cable_clip(w=cw, h=ch, t=ct)
    # U in the steering plane (thickness along app z): the brake hose passes laterally through it in front of the
    # head-tube top (step 14 routing; with the former m_ry(90) the hose would have had to run fore-aft into the
    # head tube)
    B.part(nd, clip, parent=SF, matrix=m_t(sb_od / 2.0 + 0.0, v_ub0 - ch, -18.0),
           material=MAT["clip"], item=I[nd], side="L", lod="detail", group="front", **ex(nd, "L"))
    # brake-hose guide (lower bracket, caliper side) under the front... clamped by the outer rear pinch bolt
    nd = N["hose_guide"]
    with pv.part(nd):
        hgr, hgw, hgt = (mm("tc", "hose_guide", i) for i in range(3))
        mm("tc", "pinch.ear"), mm("tc", "lower.bottom_t")
    sgc = lat_dir[cfg["caliper_side"]]
    xe = fx - boss_od / 2.0 - ear_l * 0.5
    zg = sgc * (fz + ear_w / 2.0)
    guide = TC.flat_bracket([(0.0, 0.0), (-hgr, -hgr * 0.4)], hgt, hgw, hole_r=4.3, hole_at=(0.0, 0.0))
    guide = guide + (cyl_z(7.0, -hgt / 2.0, hgt / 2.0, -hgr, -hgr * 0.4) - cyl_z(4.5, -hgt, hgt, -hgr, -hgr * 0.4))
    B.part(nd, guide, parent=SF, matrix=m_t(xe, pinch_v[0], zg + sgc * hgt / 2.0), material=MAT["clip"], item=I[nd],
           side=cfg["caliper_side"], lod="detail", group="brakes", **ex(nd, cfg["caliper_side"]))
    # shift that pinch bolt head out by the guide thickness: recorded (the bolt passes through the guide)
    # fork covers (headlamp brackets) with rubber dampers, in the leg frames
    with pv.part("_cover"):
        c_od, c_h, c_t = (mm("tc", "fork_cover.ring", i) for i in range(3))
        e_x, e_h, e_w = (mm("tc", "fork_cover.ear", i) for i in range(3))
        mm("tc", "lower.top_t"), mm("tc", "upper.thk"), pv.mm("fs.tube_top_t")
    cov_prov = dict(pv.uses["_cover"])
    t_top_ring = t_top - mm("tc", "upper.thk") - 1.0
    t_bot_ring = t_lb1 + 1.0
    damp_mats = []
    for side, sg in (("R", 1.0), ("L", -1.0)):
        nd = N["fork_cover"].format(s=side.lower())
        pv.uses[nd] = dict(cov_prov)
        cv = TC.fork_cover(fork_d=tube_od, ring_od=c_od, ring_h=c_h, v_top_ring=t_top_ring, v_bot_ring=t_bot_ring,
                           strap_w=e_w, strap_t=c_t, ear_x=e_x, ear_h=e_h, ear_hole_r=4.2, side_sign=sg)
        B.part(nd, cv, parent=N["leg_frame"].format(s=side.lower()), material=MAT["cover"],
               item=I[N["fork_cover_item"].format(s=side.lower())], side=side, group="front", **ex(nd, side))
        for tt in (t_top_ring - c_h, t_bot_ring):
            damp_mats.append(m_mul(legs[side]["M_st"], m_t(0, tt, 0)))
    grp = N["cover_dampers"]
    pv.uses[grp] = dict(cov_prov)
    tpl = B.template(f"{grp}_tpl", FK.ring(tube_od / 2.0, c_od / 2.0 - c_t, 0.0, c_h))
    B.instances(grp, tpl, [f"{grp}_{i + 1}" for i in range(4)], damp_mats, parent=ST, material=MAT["rubber"],
                item=I[grp], lod="detail", group="front", **ex(grp))
    # side-reflector brackets: strip down/forward from the rear lower pinch bolt (outer face)
    with pv.part("_refl"):
        rl, rw_, rt = (mm("tc", "reflector_bracket", i) for i in range(3))
    for side, sg in (("R", 1.0), ("L", -1.0)):
        nd = N["reflector_bracket"].format(s=side.lower())
        pv.uses[nd] = dict(pv.uses["_refl"])
        zr = sg * (fz + ear_w / 2.0) + sg * rt / 2.0 + (sg * hgt if side == cfg["caliper_side"] else 0.0)
        br = TC.flat_bracket([(0.0, 0.0), (6.0, -rl * 0.5), (rl * 0.35, -rl)], rt, rw_, hole_r=4.3, hole_at=(0.0, 0.0))
        br = br + FK.box(rl * 0.35 - 12, rl * 0.35 + 12, -rl - 8, -rl + 8, -rt / 2.0, rt / 2.0)
        B.part(nd, br, parent=SF, matrix=m_t(xe, pinch_v[1], zr), material=MAT["clip"],
               item=I[N["reflector_item"].format(s=side.lower())], side=side, lod="detail", group="electrical",
               **ex(nd, side))

    # ================================================================ handlebar + controls
    with pv.part("_bar"):
        G = R.mm("grip")
        span = R.mm("span")
        out_len = mm("hb", "balancer.out_len")
        z_end = D("fs.bar_end_z", span / 2.0 - out_len, [R.key("span"), k("hb", "balancer.out_len")],
                  "overall width / 2 - balancer outboard length")
        ch_, gsz, bend = mm("hb", "centre_half"), mm("hb", "grip_section_z"), mm("hb", "bend_r")
        bwall = mm("hb", "wall")
    C = vadd(vadd(Os, vmul(nf, hb_hx)), vmul(a, v_bar))
    out["layout"]["barCentreApp"] = [round(x, 2) for x in C]
    g_rel = [G[0] - C[0], G[1] - C[1]]
    pts = [(g_rel[0], g_rel[1], -z_end), (g_rel[0], g_rel[1], -gsz), (0, 0, -ch_), (0, 0, ch_),
           (g_rel[0], g_rel[1], gsz), (g_rel[0], g_rel[1], z_end)]
    nd = N["handlebar"]
    with pv.part(nd):
        R.mm("grip"), R.mm("span"), R.mm("bar_d"), pv.mm("fs.bar_axis_v"), pv.mm("fs.bar_end_z")
        mm("hb", "centre_half"), mm("hb", "grip_section_z"), mm("hb", "bend_r"), mm("hb", "wall"), mm("hb", "holder_x")
    B.part(nd, HB.handlebar(pts=pts, od=bar_d, wall=bwall, bend_r=bend), parent=ST, matrix=m_t(*vsub(C, Os)),
           material=MAT["handlebar"], item=I[nd], group="front", **ex(nd))
    GF = m_t(G[0] - Os[0], G[1] - Os[1], -Os[2])            # grip-line frame (z absolute)

    def put(node, shape, side, mat_key, item, lod="exterior", modelled="full", group="controls", slot=None, extra=None):
        sh = shape if side == "R" else HB.mirror_z(shape)
        return B.part(node, sh, parent=ST, matrix=GF, material=MAT[mat_key], item=item, side=side, lod=lod,
                      modelled=modelled, group=group, slot=slot, **ex(node, side), extra=extra)

    def put_std(node, item, side, p, u, mat_key="bolt", group="hardware", lod="detail", prov_from=None):
        tpl, spec, dims = B.stdp(item, node)
        if prov_from:
            pv.uses[node].update(pv.uses.get(prov_from, {}))
        if side == "L":
            p, u = [p[0], p[1], -p[2]], [u[0], u[1], -u[2]]
        B.instances(node + "_grp", tpl, [node], [m_mul(GF, place(p, u))], parent=ST, material=MAT[mat_key], item=item,
                    side=side, lod=lod, group=group, prov_from=node, **ex(node, side))
        return spec, dims

    def put_std_group(node, item, side, plist, ulist, prefix, mat_key="bolt"):
        tpl, spec, dims = B.stdp(item, node)
        mats = []
        for p, u in zip(plist, ulist):
            if side == "L":
                p, u = [p[0], p[1], -p[2]], [u[0], u[1], -u[2]]
            mats.append(m_mul(GF, place(p, u)))
        B.instances(node, tpl, [f"{prefix}{i + 1}" for i in range(len(mats))], mats, parent=ST, material=MAT[mat_key],
                    item=item, side=side, group="hardware", **ex(node, side))
        return spec, dims

    # ---- bar ends (both sides): weight, expander, nut, screw, washer
    with pv.part("_barend"):
        bo = mm("hb", "balancer.od")
        e_len, nut_h = mm("hb", "balancer.expander_len"), mm("hb", "balancer.nut_h")
        pv.mm("fs.bar_end_z"), R.mm("bar_d"), mm("hb", "wall")
    be_prov = dict(pv.uses["_barend"])
    bar_id = bar_d - 2 * bwall
    scr = N["balancer_screws"]
    _, s_spec, s_dims = B.std(I[scr])
    _, w_spec, w_dims = B.std(I[N["balancer_washers"]])
    sL, sk = float(s_spec["L"]), float(s_dims.get("k", 4.0))
    wt = float(w_spec["B"])
    z_e_in = z_end - e_len
    z_tip = z_e_in - nut_h + 1.0
    z_head = z_tip + sL                                         # bearing face of the screw head (on the washer)
    z_w0 = z_head - wt
    cb_depth = (span / 2.0) - z_w0
    if cb_depth < wt + sk:
        raise RuntimeError("balancer counterbore shallower than washer + screw head")
    for side in ("R", "L"):
        nd = N["balancer"].format(s=side.lower())
        pv.uses[nd] = dict(be_prov)
        put(nd, HB.bar_end_weight(od=bo, z_in=z_end, z_out=span / 2.0, bore_r=3.4, cb_r=float(w_spec["D"]) / 2.0 + 0.4,
                                  cb_depth=cb_depth), side, "balancer", I[N["balancer_item"]], group="front")
        nd = N["expander"].format(s=side.lower())
        pv.uses[nd] = dict(be_prov)
        put(nd, HB.expander(od=bar_id - 0.2, bore_r=3.4, z0=z_e_in, z1=z_end), side, "rubber", I[N["expander_item"]],
            lod="internal", modelled="hidden", group="front")
    grp = N["balancer_nuts"]
    pv.uses[grp] = dict(be_prov)
    tpl = B.template(f"{grp}_tpl", HB.balancer_nut(od=bar_id - 0.4, bore_r=2.6, h=nut_h, z0=0.0))
    B.instances(grp, tpl, [f"{grp}_{i + 1}" for i in range(2)],
                [m_mul(GF, m_t(0, 0, z_e_in - nut_h)), m_mul(GF, m_mul(m_t(0, 0, -(z_e_in - nut_h)), m_rx(180)))],
                parent=ST, material=MAT["nut"], item=I[grp], lod="internal", group="front", **ex(grp))
    for grp_, it_, p_z, mk in ((scr, I[scr], z_head, "bolt"), (N["balancer_washers"], I[N["balancer_washers"]], z_w0, "washer")):
        tpl, spec, dims = B.stdp(it_, grp_)
        pv.uses[grp_].update(be_prov)
        B.instances(grp_, tpl, [f"{grp_}_{i + 1}" for i in range(2)],
                    [m_mul(GF, place([0, 0, p_z], [0, 0, 1])), m_mul(GF, place([0, 0, -p_z], [0, 0, -1]))],
                    parent=ST, material=MAT[mk], item=it_, group="hardware", **ex(grp_))

    # ---- RH stack (from the bar end inward): grip, throttle case, RH switch, [MC from the front-wheel GLB]
    with pv.part("_ctl"):
        g_len, g_od, g_fl = mm("ctl", "grip.len"), mm("ctl", "grip.od"), mm("ctl", "grip.flange_od")
        sw_r, sw_l = mm("ctl", "switch_r.width"), mm("ctl", "switch_l.width")
        sw_d, sw_h = mm("ctl", "switch.depth"), mm("ctl", "switch.height")
        gap = mm("ctl", "stack_gap")
        hx_, hy_ = mm("ctl", "housing_offset", 0), mm("ctl", "housing_offset", 1)
        pv.mm("fs.bar_end_z"), R.mm("bar_d")
    ctl_prov = dict(pv.uses["_ctl"])
    z_g0 = z_end - g_len
    case_w = D("fs.throttle_case_w", sw_r / 2.0, [k("ctl", "switch_r.width")],
               "RH switch + throttle case clamshell width split in two equal housings")
    z_case0 = z_g0 - case_w
    z_sw0 = z_case0 - case_w
    with pv.part("_mc"):
        mc_inb, bd_w, bd_len = R.mm("mc_inboard"), R.mm("mc_body_w"), R.mm("mc_body_len")
        mc_bh, lb_r = R.mm("mc_body_h"), R.mm("mc_lever_boss_r")
        R.mm("grip"), R.mm("bar_d")
    z_mc = G[2] - mc_inb                                        # as cad/lib/front_wheel_build._master_cylinder
    mc_z1 = z_mc + bd_len * 0.75                                # MC body outboard end
    mc_boot_z1 = mc_z1 + BR.MC_BOOT_OVERHANG                    # piston-rod boot reach (brake.master_cylinder)
    rh_gap = z_sw0 - mc_z1                                      # switch inboard edge .. body end
    rh_boot_gap = z_sw0 - mc_boot_z1                            # .. boot outer face
    out["layout"]["rhStack"] = {"mcClampZ": z_mc, "mcBodyOutboardZ": mc_z1, "mcBootOutboardZ": mc_boot_z1,
                                "switchZ": [z_sw0, z_case0], "caseZ": [z_case0, z_g0], "gripZ": [z_g0, z_end],
                                "gapMcToSwitch": round(rh_gap, 2), "gapMcBootToSwitch": round(rh_boot_gap, 2)}
    if rh_gap < 0:
        raise RuntimeError(f"RH controls overlap the master-cylinder body by {-rh_gap:.1f} mm")
    if rh_boot_gap < 0:
        raise RuntimeError(f"RH controls overlap the master-cylinder boot by {-rh_boot_gap:.1f} mm")
    nd = N["throttle_grip"]
    pv.uses[nd] = dict(ctl_prov)
    put(nd, HB.grip(bar_d=bar_d, od=g_od, z0=z_g0, z1=z_end, flange_od=g_fl, flange_t=4.0, throttle=True), "R",
        "grip", I[nd])
    nd = N["throttle_case"]
    pv.uses[nd] = dict(ctl_prov)
    with pv.part(nd):
        pv.mm("fs.throttle_case_w")
    put(nd, HB.clam_housing(bar_d=bar_d, z0=z_case0, z1=z_g0, depth=sw_d * 0.8, height=sw_h * 0.8, x_c=hx_, y_c=hy_,
                            fillet_r=6.0, buttons=[(hx_ - 4.0, hy_ - sw_h * 0.4, (z_case0 + z_g0) / 2.0, 5.0, 10.0, "y")]),
        "R", "switch", I[nd])
    put_std(N["throttle_screw_1"], I[N["throttle_screw_1"]], "R",
            [hx_ - sw_d * 0.4, hy_ + 12.0, (z_case0 + z_g0) / 2.0], [-1, 0, 0], prov_from=nd)
    put_std(N["throttle_screw_2"], I[N["throttle_screw_2"]], "R",
            [hx_ - sw_d * 0.4, hy_ - 14.0, (z_case0 + z_g0) / 2.0], [-1, 0, 0], prov_from=nd)
    nd = N["switch_r"]
    pv.uses[nd] = dict(ctl_prov)
    with pv.part(nd):
        pv.mm("fs.throttle_case_w")
    put(nd, HB.clam_housing(bar_d=bar_d, z0=z_sw0, z1=z_case0, depth=sw_d, height=sw_h, x_c=hx_, y_c=hy_, fillet_r=7.0,
                            buttons=[(hx_ - sw_d / 2.0 + 10, hy_ + sw_h / 2.0 - 0.5, (z_sw0 + z_case0) / 2.0, 6.0, 5.0, "y"),
                                     (hx_ - sw_d / 2.0 - 0.5, hy_ - 8, (z_sw0 + z_case0) / 2.0, 7.0, 0.0, "x")]),
        "R", "switch", I[nd], modelled="simplified", group="electrical")
    put_std_group(N["switch_r_screws"], I[N["switch_r_screws"]], "R",
                  [[hx_ - sw_d / 2.0, hy_ + yy, (z_sw0 + z_case0) / 2.0] for yy in (14.0, -16.0)], [[-1, 0, 0]] * 2,
                  N["switch_r_screw_prefix"])
    # ---- RH lever on the MC (front-wheel GLB) lever boss
    with pv.part("_lever"):
        lev_len, lev_gap = mm("ctl", "lever.len"), mm("ctl", "lever.gap")
        eye_h, ball_r = mm("ctl", "lever.eye_h"), mm("ctl", "lever.ball_r")
        sec_h, sec_t = mm("ctl", "lever.section", 0), mm("ctl", "lever.section", 1)
        mm("ctl", "grip.od")
    lev_prov = {**dict(pv.uses["_lever"]), **dict(pv.uses["_mc"])}
    bore_x = bar_d / 2.0 + bd_w * 0.55
    piv = [bore_x + bd_w * 0.45, 0.0, z_mc + bd_len * 0.75 - 4.0]   # MC lever boss axis (front_wheel_build)
    boss_half = (mc_bh + 6.0) / 2.0
    y_eye = -boss_half - eye_h / 2.0
    x_bl = g_od / 2.0 + lev_gap
    lpath = [(piv[0], y_eye, piv[2]), (piv[0] + 4.0, y_eye - 2.0, piv[2] + 28.0), (x_bl, y_eye - 6.0, piv[2] + 62.0),
             (x_bl, y_eye - 10.0, piv[2] + lev_len - 8.0)]
    nd = N["brake_lever"]
    pv.uses[nd] = dict(lev_prov)
    put(nd, HB.lever(pivot=(piv[0], y_eye, piv[2]), eye_r=lb_r, eye_h=eye_h, path=lpath, w=sec_h, t=sec_t,
                     ball_r=ball_r), "R", "lever", I[nd], group="brakes")
    pb = N["brake_pivot_bolt"]
    pv.uses[pb] = dict(lev_prov)
    pb_spec_ov = cfg["std_override"][I[pb]]["spec"]
    pbs, pbd = put_std(pb, I[pb], "R", [piv[0], boss_half, piv[2]], [0, 1, 0], prov_from=pb)
    pb_head_top = boss_half + float(pbd.get("k", 5.0))
    pn = N["brake_pivot_nut"]
    pv.uses[pn] = dict(lev_prov)
    put_std(pn, I[pn], "R", [piv[0], y_eye - eye_h / 2.0, piv[2]], [0, -1, 0], mat_key="nut", prov_from=pn)
    # front brake switch under the MC body
    with pv.part("_sw"):
        sbx, sby, sbz = (mm("ctl", "switch_box", i) for i in range(3))
    nd = N["brake_switch"]
    pv.uses[nd] = {**dict(pv.uses["_sw"]), **dict(pv.uses["_mc"])}
    bsc = (bore_x, -mc_bh / 2.0 - sby / 2.0, z_mc + bd_len * 0.4)
    put(nd, HB.small_box(c=bsc, size=(sbx, sby, sbz)), "R", "switch", I[nd], lod="detail", modelled="simplified",
        group="electrical")
    put_std(N["brake_switch_screw"], I[N["brake_switch_screw"]], "R", [bsc[0], bsc[1] - sby / 2.0, bsc[2]], [0, -1, 0],
            prov_from=nd)
    # ---- LH stack: grip, LH switch, clutch-lever holder
    nd = N["grip_l"]
    pv.uses[nd] = dict(ctl_prov)
    put(nd, HB.grip(bar_d=bar_d, od=g_od, z0=z_g0, z1=z_end, flange_od=g_fl, flange_t=4.0), "L", "grip", I[nd])
    z_lsw0 = z_g0 - sw_l
    nd = N["switch_l"]
    pv.uses[nd] = dict(ctl_prov)
    put(nd, HB.clam_housing(bar_d=bar_d, z0=z_lsw0, z1=z_g0, depth=sw_d, height=sw_h, x_c=hx_, y_c=hy_, fillet_r=7.0,
                            buttons=[(hx_ - sw_d / 2.0 + 10, hy_ + sw_h / 2.0 - 0.5, (z_lsw0 + z_g0) / 2.0, 7.0, 5.0, "y"),
                                     (hx_ - sw_d / 2.0 - 0.5, hy_ - 10, (z_lsw0 + z_g0) / 2.0, 8.0, 0.0, "x")]),
        "L", "switch", I[nd], modelled="simplified", group="electrical")
    put_std_group(N["switch_l_screws"], I[N["switch_l_screws"]], "L",
                  [[hx_ - sw_d / 2.0, hy_ + yy, (z_lsw0 + z_g0) / 2.0] for yy in (14.0, -16.0)], [[-1, 0, 0]] * 2,
                  N["switch_l_screw_prefix"])
    with pv.part("_perch"):
        p_w, p_wall = mm("ctl", "perch.width"), mm("ctl", "perch.wall")
        pb_r, pb_h = mm("ctl", "perch.boss", 0), mm("ctl", "perch.boss", 1)
        adj_od, adj_len = mm("ctl", "perch.adjuster", 0), mm("ctl", "perch.adjuster", 1)
        p_fwd = mm("ctl", "lever.pivot_fwd")
    per_prov = {**dict(pv.uses["_perch"]), **ctl_prov}
    z_p = z_lsw0 - gap - p_w / 2.0
    ppiv = [p_fwd, 0.0, p_w / 2.0 - pb_r]                         # perch frame (z about its centre)
    adj_at = (22.0, 0.0, -p_w / 2.0)
    nd = N["clutch_holder"]
    pv.uses[nd] = dict(per_prov)
    ro_p = bar_d / 2.0 + p_wall
    perch = HB.perch(bar_d=bar_d, width=p_w, wall=p_wall, pivot=ppiv, boss_r=pb_r, boss_h=pb_h,
                     adj_at=(adj_at[0], adj_at[1], adj_at[2] + 0.0), adj_r=adj_od / 2.0 + 2.0, adj_len=8.0, bolt_x=-ro_p,
                     bolt_dy=7.0)
    put(nd, bd.Pos(0, 0, z_p) * perch, "L", "perch", I[nd])
    pz = z_p + ppiv[2]
    y_ceye = -pb_h / 2.0 - eye_h / 2.0
    cpath = [(ppiv[0], y_ceye, pz), (ppiv[0] + 4.0, y_ceye - 2.0, pz + 28.0), (x_bl, y_ceye - 6.0, pz + 62.0),
             (x_bl, y_ceye - 10.0, pz + lev_len - 8.0)]
    nd = N["clutch_lever"]
    pv.uses[nd] = {**dict(pv.uses["_lever"]), **per_prov}
    put(nd, HB.lever(pivot=(ppiv[0], y_ceye, pz), eye_r=pb_r, eye_h=eye_h, path=cpath, w=sec_h, t=sec_t, ball_r=ball_r),
        "L", "lever", I[nd])
    # pivot stack: bolt head on the boss top, washer + spacer + nut under the lever eye
    cb = N["clutch_pivot_bolt"]
    pv.uses[cb] = dict(per_prov)
    _, cbd = put_std(cb, I[cb], "L", [ppiv[0], pb_h / 2.0, pz], [0, 1, 0], prov_from=cb)
    cpb_head_top = pb_h / 2.0 + float(cbd.get("k", 5.0))
    y_under = y_ceye - eye_h / 2.0
    wsp, wsd = put_std(N["clutch_washer"], I[N["clutch_washer"]], "L", [ppiv[0], y_under, pz], [0, -1, 0],
                       mat_key="washer", prov_from=cb)
    y_under -= float(wsp.get("B", 1.0))
    ssp, ssd = put_std(N["clutch_spacer"], I[N["clutch_spacer"]], "L", [ppiv[0], y_under, pz], [0, -1, 0],
                       mat_key="washer", prov_from=cb)
    y_under -= float(ssp.get("B", ssp.get("L", 6.0)))
    put_std(N["clutch_nut"], I[N["clutch_nut"]], "L", [ppiv[0], y_under, pz], [0, -1, 0], mat_key="nut", prov_from=cb)
    # cable adjuster + lock nut (inboard of the adjuster boss), clamp bolt (rear, along +X)
    nd = N["clutch_adjuster"]
    pv.uses[nd] = dict(per_prov)
    z_adj = z_p + adj_at[2] - 8.0
    put(nd, HB.cable_adjuster(od=adj_od, length=adj_len, z0=z_adj - adj_len + 6.0, at=(adj_at[0], adj_at[1])), "L",
        "steel", I[nd], lod="detail")
    nd = N["clutch_locknut"]
    pv.uses[nd] = dict(per_prov)
    put(nd, HB.thin_nut_z(od=adj_od + 6.0, bore_r=adj_od / 2.0 - 0.2, h=4.0, z0=z_adj - 4.0, at=(adj_at[0], adj_at[1])),
        "L", "steel", I[nd], lod="detail")
    put_std(N["clutch_clamp_bolt"], I[N["clutch_clamp_bolt"]], "L", [-ro_p - 6.0, 7.0, z_p], [-1, 0, 0],
            prov_from=N["clutch_holder"])
    nd = N["clutch_switch"]
    pv.uses[nd] = {**dict(pv.uses["_sw"]), **per_prov}
    # under the perch clamp ring, forward of the bar axis: the box top touches the ring at the box edge nearest the bar
    # axis (the ring bottom rises away from x = 0; at y = -ro_p the box floated ~4 mm below it - dr-review 2026-12-17)
    cx_sw = ppiv[0] * 0.55
    x_near = max(0.0, cx_sw - sbx / 2.0)
    y_ring = -math.sqrt(max(ro_p * ro_p - x_near * x_near, 0.0))
    csc = (cx_sw, y_ring + 0.2 - sby / 2.0, z_p)
    put(nd, HB.small_box(c=csc, size=(sbx, sby, sbz)), "L", "switch", I[nd], lod="detail", modelled="simplified",
        group="electrical")

    # ---- knuckle covers (hand guards), both sides; RH inner tab on the brake pivot-bolt head
    with pv.part("_kc"):
        kc_len, kc_h, kc_t = (mm("ctl", "knuckle_cover.size", i) for i in range(3))
        kc_clr = mm("ctl", "knuckle_cover.clearance")
    kc_prov = {**dict(pv.uses["_kc"]), **lev_prov, **be_prov}
    x_front = x_bl + sec_t / 2.0 + ball_r + kc_clr
    ring = (span / 2.0 - 12.0, span / 2.0 - 2.0, bo / 2.0)
    for side, pivxz, ytab in (("R", (piv[0], piv[2]), pb_head_top), ("L", (ppiv[0], pz), cpb_head_top)):
        nd = N["knuckle_cover"].format(s=side.lower())
        pv.uses[nd] = dict(kc_prov)
        px_, pz_ = pivxz
        pts_xz = [(px_ + 12.0, pz_ + 8.0), (x_front, pz_ + 30.0), (x_front, ring[0] - 40.0), (bo / 2.0 + 4.0, ring[0] + 2.0)]
        y0, y1 = -kc_h * 0.6, kc_h * 0.4
        kc = HB.knuckle_cover(pts_xz=pts_xz, y0=y0, y1=y1, thk=kc_t, inner_tab=(px_, ytab, pz_, 16.0, 2.7),
                              outer_ring=ring)
        put(nd, kc, side, "knuckle", I[N["knuckle_cover_item"].format(s=side.lower())], group="controls",
            slot=cfg.get("slots", {}).get("knuckle_cover"),
            extra={"qtyNote": "colour alternatives (BLACK 019 / WHITE 30H) share this node; colour = paint slot"})
        out["layout"][f"knuckleCover{side}"] = {"tab": [px_, ytab, pz_], "pts": pts_xz}
    # RH hardware: screw + washer into the pivot-bolt head (over the tab), washer + nut under the tab's 2nd hole
    kx2, kz2 = piv[0] + 12.0, piv[2] + 8.0
    w12 = put_std(N["kc_r_washer"], I[N["kc_r_washer"]], "R", [piv[0], pb_head_top + 3.0, piv[2]], [0, 1, 0],
                  mat_key="washer", prov_from=N["knuckle_cover"].format(s="r"))
    put_std(N["kc_r_screw"], I[N["kc_r_screw"]], "R", [piv[0], pb_head_top + 3.0 + float(w12[0]["B"]), piv[2]], [0, 1, 0],
            prov_from=N["knuckle_cover"].format(s="r"))
    w13 = put_std(N["kc_r_washer2"], I[N["kc_r_washer2"]], "R", [kx2, pb_head_top, kz2], [0, -1, 0], mat_key="washer",
                  prov_from=N["knuckle_cover"].format(s="r"))
    put_std(N["kc_r_nut"], I[N["kc_r_nut"]], "R", [kx2, pb_head_top - float(w13[0]["B"]), kz2], [0, -1, 0],
            mat_key="nut", prov_from=N["knuckle_cover"].format(s="r"))
    # LH: nut 13 + washer 14 over the tab's 2nd hole, washers 15/16 + nut 17 under it
    kx2, kz2 = ppiv[0] + 12.0, pz + 8.0
    y = cpb_head_top + 3.0
    w14 = put_std(N["kc_l_washer"], I[N["kc_l_washer"]], "L", [kx2, y, kz2], [0, 1, 0], mat_key="washer",
                  prov_from=N["knuckle_cover"].format(s="l"))
    put_std(N["kc_l_nut"], I[N["kc_l_nut"]], "L", [kx2, y + float(w14[0]["B"]), kz2], [0, 1, 0], mat_key="nut",
            prov_from=N["knuckle_cover"].format(s="l"))
    y = cpb_head_top
    for key_, mk in (("kc_l_washer2", "washer"), ("kc_l_washer3", "washer"), ("kc_l_nut2", "nut")):
        sp_, _ = put_std(N[key_], I[N[key_]], "L", [kx2, y, kz2], [0, -1, 0], mat_key=mk,
                         prov_from=N["knuckle_cover"].format(s="l"))
        y -= float(sp_.get("B", 1.2)) if mk == "washer" else 0.0

    # ---- mirrors: RH threaded into the MC body top (inboard end), LH into the clutch-holder clamp top
    with pv.part("_mirror"):
        top = R.mm("mirror_top")
        m_w, m_h, m_d = (mm("ctl", "mirror.head", i) for i in range(3))
        stem_d = mm("ctl", "mirror.stem_d")
        mb_d, mb_h = mm("ctl", "mirror.base", 0), mm("ctl", "mirror.base", 1)
    mir_prov = {**dict(pv.uses["_mirror"]), **dict(pv.uses["_mc"]), **per_prov}
    z0_mc = z_mc - bd_len * 0.25
    bases = {"R": (bar_d / 2.0 * 0.4 + 10.0, mc_bh / 2.0, z0_mc + mb_d / 2.0 + 0.5),
             "L": (0.0, ro_p - 0.5, z_p)}
    for side in ("R", "L"):
        nd = N["mirror"].format(s=side.lower())
        pv.uses[nd] = dict(mir_prov)
        tp = (top[0] - G[0], top[1] - G[1], top[2])
        sh = HB.mirror(base=bases[side], top=tp, head_w=m_w, head_h=m_h, head_d=m_d, stem_d=stem_d, base_d=mb_d,
                       base_h=mb_h)
        put(nd, sh, side, "mirror", I[N["mirror_item"].format(s=side.lower())], group="front")

    # ================================================================ manifest extras / checks
    out["checks"] = {
        "steerAxisDir": a, "rakeDeg": rake, "forkAxisOffset": d_fork, "axleLead": lead, "clampOffset": clamp_off,
        "travel": {"compression": t_it0 - t_ol1, "extension": L_rs - mm("fork", "rebound_spring.solid"), "stroke": stroke},
        "bushingGapTopout": overlap, "spacerLen": L_spacer, "barCentre": C, "barEndZ": z_end,
        "legFrames": {s_: {"F0": legs[s_]["F0"]} for s_ in legs},
    }
    out.update(glb=cfg.get("glb"), items=cfg["items"], notModelled=cfg.get("not_modelled", {}),
               runtime=cfg.get("runtime", {}), aliases=cfg.get("aliases", {}), shared=cfg.get("shared", {}),
               nodeNames=dict(N))
    return B.write(out)
