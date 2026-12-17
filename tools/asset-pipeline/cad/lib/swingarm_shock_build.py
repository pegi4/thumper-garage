"""Shared swingarm + linkage + rear shock build (MODELING-PLAN 5.2 step 5): swingarm, pivot shaft,
bearings / seals / spacers / dust covers, chain buffer / case / guide, cushion lever (+ bearings,
spacers, seals, bolts, nuts), cushion rods, rear shock (eye, head, body, reservoir, preload
adjuster, spring, shaft, bump rubber, lower seat, clevis) and its bolts; plus the planar linkage
kinematics and the pose() table.

Topology: "lever on the frame, rods to the swingarm" (Suzuki DR650SE FIG.543A).  A bike script
(cad/dr650se/swingarm_shock.py) supplies the role -> parameter-key map, node names, catalogue items,
materials, hardware specs and explode vectors.  Every dimension comes from a ParamView lookup
(provenance recorded per node); the only literals are construction clearances (0.2-0.5 mm).

Frames / parents (manifest matrices are app frame, mm, relative to the parent origin):
    rig_swingarm  (rig swingarm, origin = pivot)          swingarm + pivot parts + rod-bracket parts
      rig_rear_wheel (rig rearWheel, origin = rear axle)   (empty here; the rear-wheel package fills it)
    rig_linkage   (extras.rig "linkage", origin = lever frame pivot D; carries the pose() table)
      cushion lever (origin D, lever-local = app orientation at rest) + its bearings / spacers / bolts
      cushion rods (origin = rod/swingarm eye E, local +x along E -> C)
    rig_shock     (extras.rig "shock", origin = upper eye A)
      rear shock (origin A, local -Y along the shock axis towards B); shock_lower sub-group at the clevis
    rig_steer > rig_fork_slider > rig_front_wheel     (BikeModel contract; no parts here)
"""
from __future__ import annotations

import math
import re


from . import linkage as LK
from . import rear_hub as RHUB
from . import shock as SH
from . import std_parts as SP
from . import swingarm as SW
from . import wheel as WH
from .front_wheel_build import Builder, m_ident, m_mul, m_rx, m_rz, m_t


def _nums(text, label):
    m = re.search(label + r"\s*(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)(?:x(\d+(?:\.\d+)?))?", text)
    if not m:
        raise ValueError(f"no {label!r} size in {text!r}")
    return [float(x) for x in m.groups() if x is not None]


def m_axis_z(p, sgn):
    """Bolt template (head face z = 0, shank along local -z) at p with the shank pointing to app
    +Z (sgn = +1, head on the left) or -Z (sgn = -1)."""
    return m_mul(m_t(*p), m_rx(180) if sgn > 0 else m_ident())


def m_dir(p, v):
    """Bolt template at p with its shank (local -z) along the app direction v."""
    L = math.sqrt(sum(x * x for x in v))
    z = [-x / L for x in v]
    a = [1.0, 0.0, 0.0] if abs(z[0]) < 0.9 else [0.0, 1.0, 0.0]
    x = [a[1] * z[2] - a[2] * z[1], a[2] * z[0] - a[0] * z[2], a[0] * z[1] - a[1] * z[0]]
    n = math.sqrt(sum(c * c for c in x))
    x = [c / n for c in x]
    y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
    return [[x[0], y[0], z[0], float(p[0])], [x[1], y[1], z[1], float(p[1])], [x[2], y[2], z[2], float(p[2])],
            [0, 0, 0, 1.0]]


def build(cfg, out_dir):
    B = Builder({**cfg, "roles": {}}, out_dir)
    pv = B.pv
    K, N, I, MAT, EX, HW = cfg["keys"], cfg["nodes"], cfg["items"], cfg["materials"], cfg["explode"], cfg["hardware"]
    G = cfg.get("groups", {})

    def ex(node):
        v, d = EX.get(node, ((0, 0, 0), 0.0))
        return {"explode": v, "delay": d}

    def mm(role, i=None):
        return pv.mm(K[role], i) if i is not None else pv.mm(K[role])

    def raw(role):
        return pv.raw(K[role])

    def part(node, shape, *, parent, matrix=None, material, item=None, side=None, lod="exterior", modelled="full",
             group="rear", extra=None, prov_from=None):
        if prov_from:
            pv.uses.setdefault(node, {}).update(pv.uses.get(prov_from, {}))
        return B.part(node, shape, parent=parent, matrix=matrix, material=MAT[material], item=item, side=side, lod=lod,
                      modelled=modelled, group=group, extra=extra, **ex(node))

    def empty(node, *, parent, matrix=None, item=None, side=None, group="rear", extra=None, prov_from=None):
        if prov_from:
            pv.uses.setdefault(node, {}).update(pv.uses.get(prov_from, {}))
        return B.empty(node, parent=parent, matrix=matrix, item=item, side=side, group=group, extra=extra, **ex(node))

    # ================================================================ hard points + kinematics
    with pv.part("rig_swingarm"):
        Pv = mm("pivot")
    with pv.part("rig_rear_wheel"):
        Rv = mm("axle")
    with pv.part("rig_shock"):
        Av = mm("shock_upper")
    with pv.part("rig_linkage"):
        Dv, Cv, Bv, Ev = mm("lever_frame"), mm("lever_rod"), mm("shock_lower"), mm("rod_swingarm")
        rod_len = mm("rod_len")
        free = mm("shock_free")
        travel = mm("wheel_travel")
        stroke, stroke_bump = mm("shock_stroke"), mm("stroke_to_bumper")
        crush = raw("bumper_crush")
        static_key = K["shock_static"]
    lk = LK.Linkage(P=Pv, R=Rv, A=Av, B=Bv, C=Cv, D=Dv, E=Ev, rod=rod_len)
    rest = lk.rest()
    top = lk.at("shock", free)                                   # topped out (shock at its free length)
    t_top = top["travel"]
    bottom_travel = t_top + travel                               # OEM wheel travel measured from top-out
    bot = lk.at("travel", bottom_travel)
    with pv.part("rig_linkage"):
        bump_h = pv.derived("geom.shock.bumper.h", stroke - stroke_bump, [K["shock_stroke"], K["stroke_to_bumper"]],
                            "full stroke 123 - shaft before the bumper 70 = bump-rubber free height", tol=2.0)
        usable = pv.derived("geom.shock.stroke_usable", stroke_bump + bump_h * (1.0 - float(crush)),
                            [K["stroke_to_bumper"], "geom.shock.bumper.h", K["bumper_crush"]],
                            "stroke to the bumper + bumper free height x (1 - crushed fraction)",
                            tol=round(2.0 + bump_h * pv.rec(K["bumper_crush"])["tol"], 2))
    bump_pose = lk.at("shock", free - usable)
    metal_pose = lk.at("shock", free - stroke)
    table = lk.table(t_top, bottom_travel, cfg.get("table_step_mm", 2.0))
    kin = {
        "topology": "lever on frame (D), rods lever (C) -> swingarm (E), shock A -> lever (B)",
        "units": "travel / positions / lengths in m (app frame), angles in rad (rotation about app +Z)",
        "restPose": {"travel": 0.0, "shock": rest["shock"] / 1000.0, "shockAngle": rest["shock_angle"],
                     "rodAngle": rest["rod_angle"], "rodPos": [Ev[0] / 1000.0, Ev[1] / 1000.0]},
        "closure": {"rodResidualMm": round(lk.closure["rod_rest_mm"], 4),
                    "shockStaticMm": round(rest["shock"], 3), "shockStaticParamMm": pv.mm(static_key),
                    "shockStaticParam": static_key},
        "topOut": {"travel": t_top / 1000.0, "shock": free / 1000.0},
        "bottomOut": {"travel": bottom_travel / 1000.0, "shock": bot["shock"] / 1000.0,
                      "strokeUsedMm": round(free - bot["shock"], 2)},
        "bumperFull": {"strokeMm": round(usable, 2), "wheelTravelFromTopOutMm": round(bump_pose["travel"] - t_top, 2)},
        "metalToMetal": ({"strokeMm": stroke, "wheelTravelFromTopOutMm": round(metal_pose["travel"] - t_top, 2)}
                         if metal_pose else None),
        "leverageMean": round(travel / (free - bot["shock"]), 4),
        "pose": ("rearTravel (m, BikeModel state; + = compressed) -> interpolate rows: rig swingarm rotation.z += "
                 "swingarm; cushion_lever rotation.z = lever; cushion_rod_* position.xy = rodPos, rotation.z = rodAngle; "
                 "rear_shock rotation.z = shockAngle; rear_shock_lower position.y = restShock - shock (shock-local); "
                 "rear_shock_spring scale.y = (springRest + dShock) / springRest (dShock < 0 when compressed)"),
        "table": table,
    }

    # ================================================================ rig
    st_dir = None
    rig = {
        "rig_swingarm": {"rig": "swingarm", "app_mm": Pv, "parent": None, "prov": pv.prov("rig_swingarm")},
        "rig_rear_wheel": {"rig": "rearWheel", "app_mm": Rv, "parent": "rig_swingarm", "prov": pv.prov("rig_rear_wheel"),
                           "note": "origin at the rear axle (mid chain adjustment); the rear-wheel package parents its parts here"},
        "rig_linkage": {"rig": "linkage", "app_mm": Dv, "parent": None, "prov": pv.prov("rig_linkage"),
                        "note": "cushion-lever frame pivot D; extras.kinematics = pose() table"},
        "rig_shock": {"rig": "shock", "app_mm": Av, "parent": None, "prov": pv.prov("rig_shock"),
                      "note": "shock upper eye A (frame)"},
    }
    if K.get("steer_origin"):
        with pv.part("rig_steer"):
            st_dir = raw("steer_axis_dir")
            rig["rig_steer"] = {"rig": "steer", "app_mm": mm("steer_origin"), "parent": None, "axis_dir": st_dir,
                                "note": "BikeModel contract: origin on the steering axis, local +Y = axis"}
        with pv.part("rig_front_wheel"):
            fa = mm("front_axle")
        rig["rig_steer"]["prov"] = pv.prov("rig_steer")
        rig["rig_fork_slider"] = {"rig": "forkSlider", "app_mm": fa, "parent": "rig_steer", "axis_dir": st_dir,
                                  "prov": pv.prov("rig_front_wheel"), "note": "origin at the front axle"}
        rig["rig_front_wheel"] = {"rig": "frontWheel", "app_mm": fa, "parent": "rig_fork_slider", "axis_dir": st_dir,
                                  "prov": pv.prov("rig_front_wheel")}
    SA, LKR, SKR = "rig_swingarm", "rig_linkage", "rig_shock"
    rel = lambda p, o: (p[0] - o[0], p[1] - o[1])          # noqa: E731
    W = {"P": Pv, "R": Rv, "A": Av, "B": Bv, "C": Cv, "D": Dv, "E": Ev}

    # ================================================================ swingarm body
    sw = N["swingarm"]
    with pv.part(sw):
        arm_h, arm_w = mm("arm_h"), mm("arm_w")
        ax_in = mm("axle_inner_half")
        h_od, h_len, h_bore = mm("housing_od"), mm("housing_len"), mm("pivot_bearing_od")
        s_od, s_w = mm("pivot_seal_od"), mm("pivot_seal_w")
        e_f, e_b, slot = mm("end_front"), mm("end_behind"), mm("slot_travel")
        axle_d = mm("rear_axle_d")
        cm_s, cm_len, cm_h = mm("cm_s"), mm("cm_len"), mm("cm_h")
        rb_od = mm("rod_boss_od")
        rb_brg = raw("rod_boss_bearing")
        spacers = pv.text(K["lever_spacers"])
        mm("rod_swingarm"), mm("pivot"), mm("axle")
    rod_sp = _nums(spacers, "rod")                  # [14, 20, 74]
    axle_rel = rel(Rv, Pv)
    E_rel = rel(Ev, Pv)
    body, (fl, fr) = SW.body(axle=axle_rel, arm_h=arm_h, arm_w=arm_w, axle_inner_half=ax_in, housing_od=h_od,
                             housing_len=h_len, housing_bore=h_bore, seal_bore=s_od, seal_depth=s_w, end_front=e_f,
                             end_behind=e_b, slot_len=slot, axle_d=axle_d, cm_s=cm_s, cm_len=cm_len, cm_h=cm_h,
                             rod_boss_at=E_rel, rod_boss_od=rb_od, rod_boss_bore=float(rb_brg[1]), rod_boss_len=rod_sp[2])
    empty(sw, parent=SA, item=I[sw], side="C", extra={"note": "SWINGING ARM ASSY: parent of the arm and its components"})
    pv.uses[N["swingarm_body"]] = dict(pv.uses.get(sw, {}))
    B.part(N["swingarm_body"], body, parent=sw, material=MAT["swingarm"], item=None, side="C", group="rear",
           slot="paint_swingarm", extra={"partOf": sw}, **ex(N["swingarm_body"]))
    W.update(arm_len_l=fl.length, arm_len_r=fr.length, housing_len=h_len)

    # ---------------------------------------------------------------- pivot internals (swingarm-local, z = app z)
    with pv.part(N["pivot_bearing_l"]):
        pb = [mm("pivot_bearing_id"), mm("pivot_bearing_od"), mm("pivot_bearing_w")]
    zb_out = h_len / 2.0 - s_w                         # outer face of each pivot bearing
    spec = {"kind": "bearing-needle", "d": pb[0], "D": pb[1], "B": pb[2]}
    btpl = B.template(SP.mesh_name(spec), SP.make(spec))
    for sd, sg in (("l", -1), ("r", 1)):
        nd = N[f"pivot_bearing_{sd}"]
        pv.uses[nd] = dict(pv.uses[N["pivot_bearing_l"]])
        B.part(nd, SP.make(spec), parent=sw, matrix=m_t(0, 0, sg * (zb_out - pb[2] / 2.0)), material=MAT["bearing"],
               item=I[nd], side=sd.upper(), lod="internal", modelled="hidden", group="rear", **ex(nd))
    with pv.part(N["pivot_seal_l"]):
        ps = [mm("pivot_seal_id"), mm("pivot_seal_od"), mm("pivot_seal_w")]
    for sd, sg in (("l", -1), ("r", 1)):
        nd = N[f"pivot_seal_{sd}"]
        pv.uses[nd] = dict(pv.uses[N["pivot_seal_l"]])
        shp = WH.oil_seal(d=ps[0], D=ps[1], B=ps[2], z_face=sg * h_len / 2.0, into=-sg)
        B.part(nd, shp, parent=sw, material=MAT["seal"], item=I[nd], side=sd.upper(), lod="internal", modelled="hidden",
               group="rear", **ex(nd))
    with pv.part(N["pivot_spacer_l"]):
        bs_od, bs_len, shaft_d = mm("pivot_spacer_od"), mm("pivot_spacer_len"), mm("pivot_shaft_d")
    for sd, sg in (("l", -1), ("r", 1)):
        nd = N[f"pivot_spacer_{sd}"]
        pv.uses[nd] = dict(pv.uses[N["pivot_spacer_l"]])
        z_out = sg * (h_len / 2.0 + 1.0)
        shp = WH.collar(ri=shaft_d / 2.0 + 0.2, ro=bs_od / 2.0, z0=z_out - sg * bs_len, z1=z_out)
        B.part(nd, shp, parent=sw, material=MAT["spacer"], item=I[nd], side=sd.upper(), lod="internal",
               modelled="hidden", group="rear", **ex(nd))
    with pv.part(N["pivot_spacer_centre"]):
        c_len, c_od = mm("pivot_centre_spacer_len"), mm("pivot_centre_spacer_od")
        mm("pivot_shaft_d")
    B.part(N["pivot_spacer_centre"], WH.collar(ri=shaft_d / 2.0 + 0.2, ro=c_od / 2.0, z0=-c_len / 2.0, z1=c_len / 2.0),
           parent=sw, material=MAT["spacer"], item=I[N["pivot_spacer_centre"]], side="C", lod="internal",
           modelled="hidden", group="rear", **ex(N["pivot_spacer_centre"]))
    with pv.part(N["pivot_washer_l"]):
        wsz = raw("pivot_washer")
    z_w0 = h_len / 2.0 + 1.0
    for sd, sg in (("l", -1), ("r", 1)):
        nd = N[f"pivot_washer_{sd}"]
        pv.uses[nd] = dict(pv.uses[N["pivot_washer_l"]])
        shp = WH.collar(ri=float(wsz[0]) / 2.0, ro=float(wsz[1]) / 2.0, z0=sg * z_w0, z1=sg * (z_w0 + float(wsz[2])))
        B.part(nd, shp, parent=sw, material=MAT["washer"], item=I[nd], side=sd.upper(), lod="detail", group="hardware",
               **ex(nd))
    with pv.part(N["dust_cover_l"]):
        dc_t, dc_od = mm("dust_cover_t"), mm("dust_cover_od")
        mm("housing_od")
    z_c0 = z_w0 + float(wsz[2])
    for sd, sg in (("l", -1), ("r", 1)):
        nd = N[f"dust_cover_{sd}"]
        pv.uses[nd] = dict(pv.uses[N["dust_cover_l"]])
        disc = WH.collar(ri=shaft_d / 2.0 + 0.5, ro=dc_od / 2.0, z0=sg * z_c0, z1=sg * (z_c0 + dc_t))
        skirt = WH.collar(ri=h_od / 2.0 + 0.2, ro=dc_od / 2.0, z0=sg * (h_len / 2.0 - 6.0), z1=sg * z_c0)
        B.part(nd, disc + skirt, parent=sw, material=MAT["seal"], item=I[nd], side=sd.upper(), lod="exterior",
               modelled="simplified", group="rear", **ex(nd))
    z_frame_in = z_c0 + dc_t
    with pv.part(N["pivot_shaft"]):
        boss_t, sh_len = mm("frame_boss_t"), mm("pivot_shaft_len")
        mm("pivot_shaft_d")
    z_head = -(z_frame_in + boss_t)
    W.update(pivot_head_face=z_head, pivot_frame_inner=z_frame_in)
    hw_done = {}

    def hardware(node, role, parent, matrix, *, side, group="hardware", lod="detail", inst_nodes=None, inst_mats=None):
        """Standard / catalogue hardware: spec from HW[role] (with provenance), one part or an instanced group."""
        h = HW[role]
        spec = dict(h["spec"])
        if h.get("L_key"):
            with pv.part(node):
                spec["L"] = pv.mm(h["L_key"])
        res = SP.resolve(spec)
        if res["status"] != "resolved":
            raise ValueError(f"{node}: {spec} unresolved")
        d = res["dims"]
        prov = pv.uses.setdefault(node, {})
        prov[f"hw:{role}"] = {"key": f"hw:{role}", "tag": h["tag"], "src": h["why"],
                              "v": {k: spec.get(k) for k in ("d", "L", "D", "B") if spec.get(k)},
                              **({"tol": h["tol"]} if h.get("tol") is not None else {})}
        prov[f"std_parts:{res['kind']}:{d.get('key', '')}"] = {
            "key": f"std_parts:{res['kind']}:{d.get('key', '')}", "tag": d.get("tag", "derived"),
            "src": f"std_parts.json {d.get('src')} {d.get('sourceUrl', '')}".strip(),
            **({"tol": d["tol"]} if d.get("tol") is not None else {})}
        name = SP.mesh_name(spec)
        B.template(name, SP.make(spec))
        it = I.get(node) or h.get("item")
        if inst_nodes:
            return B.instances(node, name, inst_nodes, inst_mats, parent=parent, material=MAT[h.get("material", "bolt")], item=it,
                               side=side, group=group, **ex(node)), spec, d
        return B.part(node, SP.make(spec), parent=parent, matrix=matrix, material=MAT[h.get("material", "bolt")],
                      item=it, side=side, lod=lod, group=group, **ex(node)), spec, d

    _, sh_spec, _ = hardware(N["pivot_shaft"], "pivot_shaft", sw, m_axis_z((0, 0, z_head), +1), side="C")
    z_tip = z_head + sh_spec["L"]
    _, wspec, wd = hardware(N["pivot_washer_nut"], "pivot_washer_nut", sw, m_t(0, 0, -z_head), side="R",
                            group="hardware")
    _, nspec, nd_ = hardware(N["pivot_nut"], "pivot_nut", sw, m_t(0, 0, -z_head + float(wd["h"])), side="R")
    W["pivot_shaft_protrusion"] = z_tip - (-z_head + float(wd["h"]) + float(nd_["m"]))

    # ---------------------------------------------------------------- rod bracket bearings / seals (swingarm boss at E)
    rb_len = rod_sp[2]
    with pv.part(N["rod_bracket_bearing_l"]):
        rbb = raw("rod_boss_bearing")
        rbs = [mm("rod_boss_seal_id"), mm("rod_boss_seal_od"), mm("rod_boss_seal_w")]
    rspec = {"kind": "bearing-needle", "d": float(rbb[0]), "D": float(rbb[1]), "B": float(rbb[2])}
    for sd, sg in (("l", -1), ("r", 1)):
        nd = N[f"rod_bracket_bearing_{sd}"]
        pv.uses[nd] = dict(pv.uses[N["rod_bracket_bearing_l"]])
        zc = sg * (rb_len / 2.0 - rbs[2] - rspec["B"] / 2.0)
        B.part(nd, SP.make(rspec), parent=sw, matrix=m_t(E_rel[0], E_rel[1], zc), material=MAT["bearing"], item=I[nd],
               side=sd.upper(), lod="internal", modelled="hidden", group="rear", **ex(nd))
        nds = N[f"rod_bracket_seal_{sd}"]
        pv.uses[nds] = dict(pv.uses[N["rod_bracket_bearing_l"]])
        shp = WH.oil_seal(d=rbs[0], D=rbs[1], B=rbs[2], z_face=sg * rb_len / 2.0, into=-sg)
        B.part(nds, shp, parent=sw, matrix=m_t(E_rel[0], E_rel[1], 0), material=MAT["seal"], item=I[nds],
               side=sd.upper(), lod="internal", modelled="hidden", group="rear", **ex(nds))
    with pv.part(N["rod_spacer"]):
        pv.text(K["lever_spacers"])
    B.part(N["rod_spacer"], WH.collar(ri=rod_sp[0] / 2.0 + 0.2, ro=rod_sp[1] / 2.0, z0=-rb_len / 2.0, z1=rb_len / 2.0),
           parent=sw, matrix=m_t(E_rel[0], E_rel[1], 0), material=MAT["spacer"], item=I[N["rod_spacer"]], side="C",
           lod="internal", modelled="hidden", group="rear", **ex(N["rod_spacer"]))

    # ================================================================ linkage: rods + lever
    with pv.part(N["rod_l"]):
        rod_t = raw("rod_holes")[2]
        holes = raw("rod_holes")
        waist, end_od = mm("rod_waist"), mm("rod_end_od")
        mm("rod_len")
    z_rod = rb_len / 2.0 + float(rod_t) / 2.0
    rod_ang = rest["rod_angle"]
    rod_shape = LK.cushion_rod(length=rod_len, hole_a=float(holes[0]) + 0.3, hole_b=float(holes[1]) + 0.3,
                               end_od=end_od, waist=waist, t=float(rod_t))
    for sd, sg in (("l", -1), ("r", 1)):
        nd = N[f"rod_{sd}"]
        pv.uses[nd] = dict(pv.uses[N["rod_l"]])
        M = m_mul(m_t(Ev[0] - Dv[0], Ev[1] - Dv[1], sg * z_rod), m_rz(math.degrees(rod_ang)))
        B.part(nd, rod_shape, parent=LKR, matrix=M, material=MAT["rod"], item=I[nd], side=sd.upper(), group="rear",
               # NB: not extras.pivot - three's GLTFLoader (r187) reads it as a pivot container -> NaN matrices
               extra={"pivotPoint": "E (origin; rotates about local z)", "restAngleRad": rod_ang}, **ex(nd))
    # rod <-> swingarm shaft (E) + washers + nut (swingarm side, heads left)
    with pv.part(N["rod_washer_l"]):
        rw = raw("rod_washer")
    z_rw = z_rod + float(rod_t) / 2.0
    for sd, sg in (("l", -1), ("r", 1)):
        nd = N[f"rod_washer_{sd}"]
        pv.uses[nd] = dict(pv.uses[N["rod_washer_l"]])
        B.part(nd, WH.collar(ri=float(rw[0]) / 2.0, ro=float(rw[1]) / 2.0, z0=sg * z_rw, z1=sg * (z_rw + float(rw[2]))),
               parent=sw, matrix=m_t(E_rel[0], E_rel[1], 0), material=MAT["washer"], item=I[nd], side=sd.upper(),
               lod="detail", group="hardware", **ex(nd))
    zf = z_rw + float(rw[2])
    _, esh, _ = hardware(N["rod_shaft"], "rod_shaft", sw, m_axis_z((E_rel[0], E_rel[1], -zf), +1), side="C")
    _, _, end_ = hardware(N["rod_nut"], "rod_nut", sw, m_t(E_rel[0], E_rel[1], zf), side="R")
    W["rod_shaft_protrusion"] = -zf + esh["L"] - (zf + float(end_["m"]))

    # lever (origin D, lever-local)
    lev = N["lever"]
    with pv.part(lev):
        wall, web_t = mm("lever_wall"), mm("lever_web_t")
        b_fr = [mm("lever_bearing_front_id"), mm("lever_bearing_front_od"), mm("lever_bearing_front_w")]
        b_ct = [mm("lever_bearing_centre_id"), mm("lever_bearing_centre_od"), mm("lever_bearing_centre_w")]
        b_sh = [mm("lever_bearing_shock_id"), mm("lever_bearing_shock_od"), mm("lever_bearing_shock_w")]
        pv.text(K["lever_spacers"])
        mm("lever_frame"), mm("lever_rod"), mm("shock_lower")
    sp_fr, sp_ct, sp_sh = _nums(spacers, "front"), _nums(spacers, "centre"), _nums(spacers, "rear")
    C_l, B_l = rel(Cv, Dv), rel(Bv, Dv)
    lever_shape = LK.cushion_lever(C=C_l, B=B_l, bore_d=(b_fr[1], sp_fr[2]), bore_c=(b_ct[1], sp_ct[2]),
                                   bore_b=(b_sh[1], sp_sh[2]), wall=wall, web_t=web_t)
    empty(lev, parent=LKR, item=I[lev], side="C", extra={"note": "LEVER SET: origin = frame pivot D; rotates about local z",
                                                       "pivotPoint": "D"})
    pv.uses[N["lever_body"]] = dict(pv.uses[lev])
    B.part(N["lever_body"], lever_shape, parent=lev, material=MAT["lever"], item=None, side="C", group="rear",
           extra={"partOf": lev}, **ex(N["lever_body"]))
    # lever bearings + seals + spacers per bore
    with pv.part(N["lever_seal_front_l"]):
        st_fr, st_ct, st_sh = mm("lever_seal_front_t"), mm("lever_seal_centre_t"), mm("lever_seal_shock_t")
    bores = {
        "front": ((0.0, 0.0), b_fr, sp_fr, st_fr, [0.0]),
        "centre": (C_l, b_ct, sp_ct, st_ct, None),
        "shock": (B_l, b_sh, sp_sh, st_sh, [0.0]),
    }
    for key, ((x, y), brg, sp, st, zs) in bores.items():
        width = sp[2]
        spec_b = {"kind": "bearing-needle", "d": brg[0], "D": brg[1], "B": brg[2]}
        if zs is None:                                    # two bearings at the bore ends, inboard of the seals
            zs = [s * (width / 2.0 - st - brg[2] / 2.0) for s in (-1, 1)]
        nodes = N[f"lever_bearing_{key}"]
        nodes = nodes if isinstance(nodes, list) else [nodes]
        for nd, z in zip(nodes, zs):
            pv.uses[nd] = {k: v for k, v in pv.uses[lev].items() if f"bearing_{key}" in k}
            B.part(nd, SP.make(spec_b), parent=lev, matrix=m_t(x, y, z), material=MAT["bearing"], item=I[nd],
                   side="C" if len(nodes) == 1 else ("L" if z < 0 else "R"), lod="internal", modelled="hidden",
                   group="rear", **ex(nd))
        for sd, sg in (("l", -1), ("r", 1)):
            nd = N[f"lever_seal_{key}_{sd}"]
            pv.uses[nd] = dict(pv.uses[N["lever_seal_front_l"]])
            shp = WH.oil_seal(d=sp[1], D=brg[1], B=st, z_face=sg * width / 2.0, into=-sg)
            B.part(nd, shp, parent=lev, matrix=m_t(x, y, 0), material=MAT["seal"], item=I[nd], side=sd.upper(),
                   lod="internal", modelled="hidden", group="rear", **ex(nd))
        nd = N[f"lever_spacer_{key}"]
        pv.uses[nd] = {k: v for k, v in pv.uses[lev].items() if "spacers" in k}
        B.part(nd, WH.collar(ri=sp[0] / 2.0 + 0.2, ro=sp[1] / 2.0, z0=-width / 2.0, z1=width / 2.0), parent=lev,
               matrix=m_t(x, y, 0), material=MAT["spacer"], item=I[nd], side="C", lod="internal", modelled="hidden",
               group="rear", **ex(nd))
    # lever bolts + nuts: front (D, through the frame bracket plates), centre (C, through the rods)
    with pv.part(N["lever_bolt_front"]):
        fp_t = mm("frame_plate_t")
    zf_d = sp_fr[2] / 2.0 + fp_t
    hardware(N["lever_bolt_front"], "lever_bolt_front", lev, m_axis_z((0, 0, -zf_d), +1), side="C")
    hardware(N["lever_nut_front"], "lever_nut_front", lev, m_t(0, 0, zf_d), side="R")
    zf_c = z_rod + float(rod_t) / 2.0
    hardware(N["lever_bolt_centre"], "lever_bolt_centre", lev, m_axis_z((C_l[0], C_l[1], -zf_c), +1), side="C")
    hardware(N["lever_nut_centre"], "lever_nut_centre", lev, m_t(C_l[0], C_l[1], zf_c), side="R")

    # ================================================================ shock
    shk = N["shock"]
    with pv.part(shk):
        eye_od, eye_w, eye_bore = mm("eye_od"), mm("eye_w"), mm("eye_id")
        head_od, head_len = mm("head_od"), mm("head_len")
        head_s = mm("head_start") if "head_start" in K else None
        body_od = mm("body_od")
        s2h = mm("seat_to_hole")
        set_len = mm("spring_set")
        mm("shock_free"), mm("shock_stroke")
    L_rest = rest["shock"]
    s_body_end = free - s2h - stroke                      # body end at top-out: stroke to the seat (metal-to-metal)
    s_top_seat = free - s2h - set_len                     # spring top-seat face (adjuster ring lower face)
    th = rest["shock_angle"]
    M_shock = m_rz(math.degrees(th))
    empty(shk, parent=SKR, matrix=M_shock, item=I[shk], side="C",
          extra={"note": "ABSORBER ASSY: origin = upper eye; shock axis = local -Y", "restLengthMm": round(L_rest, 3),
                 "freeLengthMm": free, "restAngleRad": th})
    base = dict(pv.uses[shk])
    pv.uses[N["shock_body"]] = dict(base)
    up = SH.upper(eye_od=eye_od, eye_w=eye_w, eye_bore=eye_bore + 4.0, head_od=head_od, head_len=head_len,
                  body_od=body_od, body_end=s_body_end, head_s=head_s)
    B.part(N["shock_body"], up, parent=shk, material=MAT["shock_body"], side="C", group="rear", extra={"partOf": shk},
           **ex(N["shock_body"]))
    pv.uses[N["shock_eye_bush"]] = dict(base)
    B.part(N["shock_eye_bush"], SH.eye_bush(bore=eye_bore + 0.2, od=eye_bore + 4.0, width=eye_w), parent=shk,
           material=MAT["bush"], side="C", lod="detail", modelled="simplified", group="rear", extra={"partOf": shk},
           **ex(N["shock_eye_bush"]))
    with pv.part(N["shock_reservoir"]):
        r_od, r_len, r_off, r_top = mm("res_od"), mm("res_len"), mm("res_offset"), mm("res_top")
    B.part(N["shock_reservoir"], SH.reservoir(od=r_od, length=r_len, offset=r_off, top=r_top, head_od=head_od,
                                              head_len=head_len),
           parent=shk, material=MAT["shock_body"], side="C", group="rear", extra={"partOf": shk},
           **ex(N["shock_reservoir"]))
    with pv.part(N["shock_adjuster"]):
        adj_t, adj_od = mm("adj_t"), mm("adj_od")
        mm("spring_set"), mm("seat_to_hole")
    B.part(N["shock_adjuster"], SH.adjuster_ring(bore=body_od + 0.4, od=adj_od, t=adj_t, s_seat=s_top_seat), parent=shk,
           material=MAT["adjuster"], side="C", group="rear", extra={"partOf": shk}, **ex(N["shock_adjuster"]))
    # spring (origin = top seat face on the axis; extends along local -Y to the lower seat)
    with pv.part(N["shock_spring"]):
        sp_id, wire, coils = mm("spring_id"), mm("spring_wire"), pv.raw(K["spring_coils"])
        free_sp = mm("spring_free")
        mm("spring_set")
    spring_rest = set_len - (free - L_rest)
    spring_shape, sinfo = SH.spring(d_mean=sp_id + wire, wire_d=wire, length=spring_rest, coils_total=float(coils))
    B.part(N["shock_spring"], spring_shape, parent=shk, matrix=m_t(0, -s_top_seat, 0), material=MAT["spring"], side="C",
           group="rear", extra={"partOf": shk, "springRestMm": round(spring_rest, 3), "springSetMm": set_len,
                                "springFreeMm": free_sp, "preloadMm": round(free_sp - set_len, 2),
                                "coilsTotal": coils, "activeCoils": sinfo["active_coils"],
                                "solidHeightMm": sinfo["solid_height"]}, **ex(N["shock_spring"]))
    # lower group (origin = standard clevis hole; slides along local -Y with the compression)
    with pv.part(N["shock_lower"]):
        seat_od, seat_t = mm("seat_od"), mm("seat_t")
        cl_in, cl_wall, cl_depth = mm("clevis_w"), mm("clevis_wall"), mm("clevis_depth")
        hole_2 = mm("clevis_hole_spacing")
        shaft_d, bump_od = mm("shaft_d"), mm("bumper_od")
        mm("seat_to_hole"), mm("shock_stroke"), mm("stroke_to_bumper")
    low = SH.lower(seat_od=seat_od, seat_t=seat_t, seat_to_hole=s2h, clevis_w_in=cl_in, clevis_wall=cl_wall,
                   clevis_depth=cl_depth, hole_d=eye_bore + 0.2, hole_2=hole_2, shaft_d=shaft_d,
                   shaft_len_above_seat=stroke + 100.0, bumper_od=bump_od, bumper_h=bump_h, body_gap=stroke_bump)
    empty(N["shock_lower"], parent=shk, matrix=m_t(0, -L_rest, 0), side="C", prov_from=N["shock_lower"],
          extra={"partOf": shk, "note": "slides along the shock axis (local y) by the compression"})
    for role, mat_k, lod in (("shaft", "shaft", "exterior"), ("bumper", "bumper", "detail"), ("seat", "shock_body", "exterior"),
                             ("clevis", "shock_body", "exterior")):
        nd = N[f"shock_{role}"]
        pv.uses[nd] = dict(pv.uses[N["shock_lower"]])
        B.part(nd, low[role], parent=N["shock_lower"], material=MAT[mat_k], side="C", lod=lod, group="rear",
               extra={"partOf": shk}, **ex(nd))
    # shock bolts: upper at A (frame), lower at B (through the clevis, rides with the lever)
    with pv.part(N["shock_bolt_upper"]):
        br_t = mm("upper_bracket_t")
    hardware(N["shock_bolt_upper"], "shock_bolt", SKR, m_axis_z((0, 0, -(eye_w / 2.0 + br_t)), +1), side="C")
    w_out = cl_in + 2 * cl_wall
    hardware(N["shock_bolt_lower"], "shock_bolt", lev, m_axis_z((B_l[0], B_l[1], -w_out / 2.0), +1), side="C")

    # ================================================================ chain parts on the left arm
    chain_z = mm("chain_z")
    fL = fl                                                     # left arm frame: +c = rider's left (outer)

    def chain_wc(f, s):
        p = f.pt(s)
        return (chain_z - p[2]) * f.c[2]                         # chain line in the arm's c coordinate

    with pv.part(N["chain_buffer"]):
        cb0, cbl, cbt = mm("buffer_s0"), mm("buffer_len"), mm("buffer_t")
        mm("chain_z")
    buf = SW.chain_buffer(fL, s0=cb0, length=cbl, arm_h=arm_h, arm_w=arm_w, t=cbt, outer_sign=1.0)
    part(N["chain_buffer"], buf, parent=sw, material="buffer", item=I[N["chain_buffer"]], side="L")
    scr_s = [cb0 + cbl * k for k in (0.15, 0.5, 0.85)]
    mats = []
    for s in scr_s:
        p = fL.pt(s, 0.0, arm_w / 2.0 + cbt)
        mats.append(m_axis_z(p, +1))                             # outer face (left) -> shank inward (+Z)
    hardware(N["chain_buffer_screws"], "buffer_screw", sw, None, side="L",
             inst_nodes=[f"{N['chain_buffer_screw_prefix']}{k + 1}" for k in range(3)], inst_mats=mats)
    wmats = [m_axis_z(fL.pt(s, 0.0, arm_w / 2.0 + cbt + 1.6), +1) for s in scr_s]
    for k, s in enumerate(scr_s):                                # washers under the screw heads
        p = fL.pt(s, 0.0, arm_w / 2.0 + cbt)
        wmats[k] = m_t(p[0], p[1], p[2] - 0.8)
    hardware(N["chain_buffer_washers"], "buffer_washer", sw, None, side="L",
             inst_nodes=[f"{N['chain_buffer_washer_prefix']}{k + 1}" for k in range(3)], inst_mats=wmats)
    with pv.part(N["chain_case"]):
        cc0, ccl, ccw, ccr = mm("case_s0"), mm("case_len"), mm("case_w"), mm("case_rise")
        mm("chain_z")
    case, tab_s = SW.chain_case(fL, s0=cc0, length=ccl, width=ccw, rise=ccr, arm_h=arm_h, arm_w=arm_w,
                                chain_wc=chain_wc(fL, cc0 + ccl / 2.0))
    part(N["chain_case"], case, parent=sw, material="case", item=I[N["chain_case"]], side="L")
    bmats = []
    for s in tab_s:                                               # bolts down through the tab feet into the arm top
        p = fL.pt(s, arm_h / 2.0 + 2.5, 0.0)
        bmats.append(m_dir(p, [-x for x in fL.b]))
    hardware(N["chain_case_bolts"], "case_bolt", sw, None, side="L",
             inst_nodes=[f"{N['chain_case_bolt_prefix']}{k + 1}" for k in range(2)], inst_mats=bmats)
    with pv.part(N["chain_guide"]):
        cgs, cgl, cgd = mm("guide_s"), mm("guide_len"), mm("guide_drop")
        mm("chain_z")
    bracket, block, bolt_s, scr2_s = SW.chain_guide(fL, s=cgs, length=cgl, drop=cgd, arm_h=arm_h, arm_w=arm_w,
                                                     chain_wc=chain_wc(fL, cgs))
    part(N["chain_guide"], bracket, parent=sw, material="guide", item=I[N["chain_guide"]], side="L")
    pv.uses[N["chain_guide_defense"]] = dict(pv.uses[N["chain_guide"]])
    part(N["chain_guide_defense"], block, parent=sw, material="buffer", item=I[N["chain_guide_defense"]], side="L")
    gmats = []
    for s in bolt_s:                                              # bolts up through the bracket base into the arm
        p = fL.pt(s, -arm_h / 2.0 - 3.0, 0.0)
        gmats.append(m_dir(p, fL.b))
    hardware(N["chain_guide_bolts"], "guide_bolt", sw, None, side="L",
             inst_nodes=[f"{N['chain_guide_bolt_prefix']}{k + 1}" for k in range(3)], inst_mats=gmats)
    wc_g = chain_wc(fL, cgs)
    smats = []
    for s in scr2_s:                                              # screws through the guide block side wall
        p = fL.pt(s, -arm_h / 2.0 - cgd * 0.72, wc_g - 13.0)
        smats.append(m_axis_z(p, -1))
    hardware(N["chain_guide_screws"], "guide_screw", sw, None, side="L",
             inst_nodes=[f"{N['chain_guide_screw_prefix']}{k + 1}" for k in range(2)], inst_mats=smats)
    # axle plate (right end piece) + screws, chain-adjuster stoppers (both end pieces)
    with pv.part(N["axle_plate"]):
        mm("end_behind"), mm("arm_h"), mm("arm_w"), mm("slot_travel"), mm("rear_axle_d")
        plate_t = mm("axle_plate_t")
    part(N["axle_plate"], SW.plate_axle(fr, arm_h=arm_h, arm_w=arm_w, end_behind=e_b, outer_sign=-1.0, t=plate_t,
                                        slot_len=slot, axle_d=axle_d), parent=sw,
         material="plate", item=I[N["axle_plate"]], side="R", modelled="simplified")
    pm = []
    for k in (0, 1):
        s = fr.length - 16.0 + k * (e_b + 6.0)
        p = fr.pt(s, -arm_h * 0.22, -(arm_w / 2.0 + plate_t))         # head on the plate outer face
        pm.append(m_axis_z(p, -1))
    hardware(N["axle_plate_screws"], "plate_screw", sw, None, side="R",
             inst_nodes=[f"{N['axle_plate_screw_prefix']}{k + 1}" for k in range(2)], inst_mats=pm)
    # stoppers: on the snail-cam stopper ray (shared rear-wheel params), at r(mid step) + pin radius from the axle,
    # standing out of the end-piece outer face (inner_lat + arm_w at the axle)
    for sd, zs in (("l", -1.0), ("r", 1.0)):
        nd = N[f"stopper_{sd}"]
        with pv.part(nd):
            mm("axle"), mm("pivot"), mm("arm_w"), mm("axle_inner_half")
            r_min, r_max, stop = mm("adj_r_min"), mm("adj_r_max"), pv.deg(K["adj_stop"])
            steps = pv.count(K["adj_steps"])
        r_pin = RHUB.snail_step_radius(r_min, r_max, steps, steps // 2) + 5.0     # STOPPER 10X17 -> d/2 = 5
        a = math.radians(stop)
        c_xy = (axle_rel[0] + r_pin * math.cos(a), axle_rel[1] + r_pin * math.sin(a))
        part(nd, SW.stopper(c_xy, z_face=zs * (ax_in + arm_w), outer_sign=zs), parent=sw, material="plate",
             item=I[nd], side=sd.upper(), modelled="simplified")

    # ================================================================ checks data for validate.py
    B.checks["kinematics"] = {k: v for k, v in kin.items() if k != "table"}
    B.checks["layout"] = W
    out = {"rig": rig, "kinematics": kin, "layout": W, "checks": B.checks, "glb": cfg.get("glb"), "items": I,
           "notModelled": cfg.get("not_modelled", {}), "nodeNames": N, "spring": sinfo}
    return B.write(out)
