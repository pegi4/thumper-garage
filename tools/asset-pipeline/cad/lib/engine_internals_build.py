"""Shared engine-internals build (MODELING-PLAN 5.2 step 8): crank train (crankshaft halves, pin, big-end bearing,
washers, main bearings, primary drive, rotor + starter clutch), con-rod, piston + rings + pin + clips, balancer,
camshaft + sprocket, rocker arms + shafts + tappet screws, valves + springs + seats + retainers + cotters + guides +
seals, cam chain + guide + tensioner + adjuster, clutch (primary driven gear assy, basket, plates, hub, pressure disc,
springs, release), gearbox (input / output shafts, 5 gear pairs, bushes, washers, bearings), shift mechanism (drum,
forks, fork shafts, cam driven gear, pawls, stopper, gearshift shaft), oil pump + idle gear + strainer + filter,
starter drive (idle gear No.2, torque limiter, starter clutch gear), generator stator.

A bike script (cad/dr650se/engine_internals.py) supplies `cfg`:
    bike, maker, assembly, keys (role -> parameter key), items (node -> catalogue item), mat (role -> materials.js
    name), explode (node -> (vector, delay)), std (item -> (spec, tag, tol, why)) for hardware whose size the
    catalogue name does not print, roles of every node's provenance (node -> [role, ...]).
Every position / size comes from engine_internals_layout.compute() (ParamView lookups + pv.derived records).
Literals here are construction clearances (0.1-0.5 mm) and cosmetic proportions of small parts (chamfers, tab
counts, the size of a key or a pawl) that no check depends on; each such family is named in the manifest notes.

Rig (BikeModel contract, ARCHITECTURE.md / src/core/bike-model.js _poseEngine):
    rig_engine   origin = crank centre, app axes                                   'engine'
    rig_crank    crank centre, identity; pose: rotation.z = -theta                    'crank'
    rig_conrod   big-end centre at TDC, local +Y = rod (cylinder axis at TDC)          'conrod'
    rig_piston   wrist-pin centre at TDC, local +Y = cylinder axis                     'piston'
    rig_cam      cam axis, identity; pose: rotation.z = -theta / 2                     'cam' (-> model.rig.cams[])
    rig_intake_valve_r / _l, rig_exhaust_valve_r / _l: valve face centre (closed), local +Y = valve axis toward the
                 tip (pose: opening = local -Y)                                      'intakeValve' / 'exhaustValve'
  extra kinematic nodes (extras.kin, driven by the GLB loader's pose hook and the kinematics check):
    rig_balancer, rig_clutch, rig_out_gear_1 / _2 / _3, rig_pump_idle, rig_pump: {type: spin, ratio} rotation.z =
                 ratio x theta;  rig_rocker_in / _ex: {type: rocker, table [rocker lift mm, rotation deg]}.
Crank angle theta: 0 = firing TDC (BikeModel.engineParams of the DR650SE, ivo 355 / ivc 585 / evo 135 / evc 365).
"""
from __future__ import annotations

import math
import re

import build123d as bd
import numpy as np

from . import engine_case as EC
from . import engine_internals_layout as EL
from . import engine_shapes as ES
from . import std_parts as SP
from .engine_cylinder import _vol, box, cut_all, cyl
from .engine_cylinder import union_all as _union_occt

UNION_FALLBACKS = []


def union_all(solids):
    """engine_cylinder.union_all + a check that the result kept (at least) the largest operand: OCCT sometimes
    returns only the smaller operand of a fuse (seen with a revolved piston shell + boss cylinders).  Fallbacks:
    reversed operand order, then a plain compound of the operands (recorded in UNION_FALLBACKS)."""
    parts = [x for x in solids if x is not None]
    if not parts:
        return None
    body = parts[0]
    for s_ in parts[1:]:
        vb, vs = _vol(body), _vol(s_)
        nb = _union_occt([body, s_])
        if not (max(vb, vs) - 1.0 <= _vol(nb) <= vb + vs + 1.0):
            nb = _union_occt([s_, body])
            if not (max(vb, vs) - 1.0 <= _vol(nb) <= vb + vs + 1.0):
                UNION_FALLBACKS.append((round(vb), round(vs), round(_vol(nb))))
                nb = bd.Compound(children=list(body.solids()) + list(s_.solids()))
        body = nb
    return body
from .engine_exterior_build import m_frame
from .front_wheel_build import REPO, Builder, m_mul, m_rz, m_t  # noqa: F401

DEG = math.pi / 180.0


# ------------------------------------------------------------------ geometry helpers (engine-local mm)
def zring(r_in, r_out, z0, z1, c=(0.0, 0.0)):
    return ES.tube_z(r_out, z0, z1, r_in=r_in, x=c[0], y=c[1])


def zdisc(r, z0, z1, c=(0.0, 0.0)):
    return ES.tube_z(r, z0, z1, x=c[0], y=c[1])


def rev_z(rz, c=(0.0, 0.0)):
    s = ES.revolve_z(rz)
    return bd.Pos(c[0], c[1], 0.0) * s if c != (0.0, 0.0) else s


def rev_y(ry):
    """Solid of revolution about local +Y from a closed [(r, y), ...] polygon."""
    wire = bd.Polyline(*[(float(r), float(y), 0.0) for r, y in ry], close=True)
    return bd.revolve(bd.make_face(wire), bd.Axis.Y)


def ycyl(r, y0, y1, r_in=0.0):
    s = bd.Solid.make_cylinder(r, y1 - y0, bd.Plane(origin=(0, y0, 0), z_dir=(0, 1, 0)))
    if r_in > 0:
        s = s - bd.Solid.make_cylinder(r_in, y1 - y0 + 2, bd.Plane(origin=(0, y0 - 1, 0), z_dir=(0, 1, 0)))
    return s


def poly(pts, z0, z1):
    return ES.poly_prism(pts, z0, z1)


def hull_circles(circles, n=40):
    pts = []
    for (c, r) in circles:
        pts += EL.circle_pts(c, r, n)
    return EL.hull2d(pts)


def hexagon(s, z0, z1, c=(0.0, 0.0), rot=0.0):
    R = s / math.sqrt(3.0)
    pts = [(c[0] + R * math.cos(math.radians(rot + 30 + 60 * k)), c[1] + R * math.sin(math.radians(rot + 30 + 60 * k)))
           for k in range(6)]
    return poly(pts, z0, z1)


def coil_z(mean_r, wire, z0, z1, coils, c=(0.0, 0.0)):
    s = ES.coil_spring(mean_r, wire, z1 - z0, coils)
    return bd.Pos(c[0], c[1], z0) * s


def coil_y(mean_r, wire, y0, y1, coils):
    s = ES.coil_spring(mean_r, wire, y1 - y0, coils)        # along +z from 0
    return bd.Pos(0, y0, 0) * (bd.Rot(-90, 0, 0) * s)


def compound(solids):
    return bd.Compound(children=[s for s in solids if s is not None])


def move(shape, origin, rotz_deg=0.0):
    """Engine-local shape -> local frame of a rig at `origin` (x, y) rotated by rotz_deg about z."""
    s = bd.Pos(-origin[0], -origin[1], 0.0) * shape
    if abs(rotz_deg) > 1e-9:
        s = bd.Rot(0, 0, -rotz_deg) * s
    return s


def ang(v):
    return math.degrees(math.atan2(v[1], v[0]))


def mesh_phase(phase_a, z_a, c_a, z_b, c_b):
    """Tooth phase (deg, a tooth centred there) of gear b meshing gear a whose tooth is centred at phase_a: rolling
    contact, a tooth of a at the line of centres <-> a gap of b there."""
    d = ang((c_b[0] - c_a[0], c_b[1] - c_a[1]))
    pa = 360.0 / z_a
    delta = ((phase_a - d + pa / 2.0) % pa) - pa / 2.0
    return d + 180.0 + 180.0 / z_b - delta * z_a / z_b


# ------------------------------------------------------------------ build
def build(cfg, out_dir):
    B = Builder(cfg, out_dir)
    pv = B.pv
    K, I, MAT = cfg["keys"], cfg["items"], cfg["mat"]
    EXP = cfg.get("explode", {})
    ROLES = cfg.get("roles_of", {})
    notes, checks = {}, {}

    def cat(suffix):
        it = B.items["a_" + suffix][1]
        m = re.search(r"\(([\d.]+)\s*X\s*([\d.]+)\s*X\s*([\d.]+)", it["oemName"])
        return [float(x) for x in m.groups()]

    with pv.part("_layout"):
        L = EL.compute(pv, K, cat)
    tilt, AX, PE, CR = L["tilt"], L["AX"], L["PE"], L["CR"]
    c2l, l2c = L["c2l"], L["l2c"]

    def cvec(v):                           # cylinder-frame direction -> engine-local
        return (v[0] * PE[0] + v[1] * AX[0], v[0] * PE[1] + v[1] * AX[1])

    def app(p):                            # engine-local (x, y[, z]) -> absolute app mm
        return [CR[0] + p[0], CR[1] + p[1], (p[2] if len(p) > 2 else 0.0)]

    # ------------------------------------------------------------ rig
    rig = {}

    def rig_node(name, rigid, origin_l, rotz=0.0, parent="rig_engine", kin=None, roles=(), note=None, extra=None):
        with pv.part(name):
            for r_ in roles:
                pv.raw(K[r_]) if r_ in K else pv.raw(r_)
        rec = {"rig": rigid, "app_mm": app(origin_l), "rotz": rotz, "parent": parent, "prov": pv.prov(name)}
        if kin:
            rec["kin"] = kin
        if note:
            rec["note"] = note
        if extra:
            rec.update(extra)
        rig[name] = rec
        return name

    def explode_of(node, default):
        v = EXP.get(node)
        if v is None:
            return default
        return v

    def prov_roles(node, roles):
        with pv.part(node):
            for r_ in roles:
                if r_ in K:
                    k = K[r_]
                    try:
                        pv.raw(k)
                    except Exception:
                        pass
                elif pv.has(r_):
                    pv.raw(r_)

    RIG_ORIGIN = {}
    extra_ko = []                          # clearance volumes computed here (added to EL.keepouts in the manifest)

    # parts over 150 mm that carry designed running fits on moving journals: meshed at the 0.05 mm chord of the small
    # parts (the 0.2 mm chord of the con-rod eyes gave a 0.41 mm apparent pin overlap at the oil hole, kinematics check)
    FINE_LIN = {"connrod": 0.05}

    def add(node, shape, rig_name, *, mat, roles=(), side="C", modelled="hidden", matrix=None, extra=None,
            lod="internal", item=None, group=None, explode=None, local=False):
        """shape in ENGINE-LOCAL mm unless local=True (already in the rig's frame)."""
        if shape is None:
            raise ValueError(node)
        if isinstance(shape, (list, bd.ShapeList)):
            if not shape:
                raise ValueError(f"{node}: empty shape")
            shape = shape[0] if len(shape) == 1 else bd.Compound(list(shape))
        prov_roles(node, list(roles) + list(ROLES.get(node, [])))
        if not local and matrix is None:
            o, rz = RIG_ORIGIN[rig_name]
            shape = move(shape, o, rz)
        it = item if item is not None else I.get(node)
        ex, dl = explode_of(node, explode or ((0.0, 0.0, 0.0), 0.6))
        v = _vol(shape)
        if v <= 0.0:
            raise ValueError(f"{node}: non-positive volume {v}")
        grp = group or (B.cat_ref(it).get("group") if it else "engine")
        B.part(node, shape, parent=rig_name, matrix=matrix, material=MAT.get(mat, mat), item=it, side=side,
               lod=lod, modelled=modelled, explode=ex, delay=dl, group=grp, extra=extra, lin=FINE_LIN.get(node))
        checks.setdefault("volumes_cm3", {})[node] = round(v / 1000.0, 2)

    def std(node, item, mats, rig_name, *, mat="steel", side="C", spec=None, why=None, tag="estimated", tol=0.0,
            roles=(), explode=None, group=None):
        """Catalogue hardware from std_parts; mats are ENGINE-LOCAL app-mm matrices (template local +z = head / axis,
        z = 0 = seat), converted here to the frame of rig_name."""
        o_, rz_ = RIG_ORIGIN[rig_name]
        to_rig = m_mul(m_rz(-rz_), m_t(-o_[0], -o_[1], 0.0))
        mats = [m_mul(to_rig, M_) for M_ in mats]
        _, it = B.items[item]
        if spec is None and item in cfg.get("std", {}):
            spec, tag, tol, why = cfg["std"][item]
        if spec is None:
            spec = SP.parse_std_spec(it["oemName"], it["partNo"], cfg["maker"])
            tag, why = "oem-manual", f"catalogue name {it['oemName']!r} ({it['partNo']})"
        spec = dict(spec)
        res = SP.resolve(spec)
        if res["status"] != "resolved":
            raise ValueError(f"{node}: {spec} unresolved {res}")
        d = res["dims"]
        name = SP.mesh_name(spec)
        B.template(name, SP.make(spec))
        nodes = [node] if len(mats) == 1 else [f"{node}_{k + 1}" for k in range(len(mats))]
        u = pv.uses.setdefault(node, {})
        u[f"stdSpec:{item}"] = {"key": f"stdSpec:{item}", "tag": tag, "src": why,
                                "v": {k: spec.get(k) for k in ("d", "D", "L", "B") if spec.get(k)},
                                **({"tol": tol} if tag == "estimated" else {})}
        u[f"std_parts:{res['kind']}:{d.get('key', '')}"] = {
            "key": f"std_parts:{res['kind']}:{d.get('key', '')}", "tag": d.get("tag", "derived"),
            "src": f"std_parts.json {d.get('src', '')} {d.get('sourceUrl', '')}".strip() or "std_parts.json",
            **({"tol": d["tol"]} if d.get("tol") is not None else {})}
        prov_roles(node, roles)
        ex, dl = explode_of(node, explode or ((0.0, 0.0, 0.0), 0.7))
        B.instances(node, name, nodes, mats, parent=rig_name, material=MAT.get(mat, mat), item=item, side=side,
                    lod="internal", explode=ex, delay=dl, group=group or B.cat_ref(item).get("group"))
        return spec, d

    def m_at(p, zdir=(0, 0, 1), xdir=(1, 0, 0)):
        return m_frame(list(p), list(xdir), list(zdir))

    # ------------------------------------------------------------ crank train
    ck = L["crank"]
    R, rod = ck["R"], ck["rod"]
    P = ck["pin_xy"]
    zs = L["zs"]
    rig_node("rig_engine", "engine", (0.0, 0.0), parent=None, roles=("crank", "tilt"),
             note="BikeModel contract: engine group origin = crank centre (engine.crank_centre)")
    RIG_ORIGIN["rig_engine"] = ((0.0, 0.0), 0.0)
    rig_node("rig_crank", "crank", (0.0, 0.0), roles=("crank",), note="pose(): rotation.z = -theta (firing TDC = 0)")
    RIG_ORIGIN["rig_crank"] = ((0.0, 0.0), 0.0)
    cw_dir = (-AX[0], -AX[1])
    a_cw = ang(cw_dir)
    web_pts = hull_circles([(P, ck["pin_boss_r"]), ((0.0, 0.0), ck["hub_r"])], 48) + \
        EL.circle_pts((0.0, 0.0), ck["web_r"], 48, a_cw - ck["cw_half"], a_cw + ck["cw_half"])
    web_outline = EL.hull2d(web_pts)
    pin_hole = zdisc(ck["pin_d"] / 2.0, -60.0, 60.0, P)
    wo, wi = ck["web_out"], ck["web_in"]
    bal = L["balancer"]
    a_bal = ang(bal["c"])
    chain = L["chain"]
    cam_ph_l = L["chain_path"]["cam_phase"] - tilt
    crk_ph_l = L["chain_path"]["crank_phase"] - tilt
    pr = L["primary"]
    gb = L["gearbox"]
    add_m = float(gb["addendum"])
    ded_m = float(gb["dedendum"])
    bl = float(gb["backlash"])
    pz = zs["primary"]
    # RH half: web + shaft (balancer drive gear 43T and the 19T cam drive sprocket integral), journal, primary spline,
    # nut thread
    mr, ml = ck["main_r"], ck["main_l"]
    bal_gear = ES.gear(bal["teeth"], bal["module"], zs["bal_gear"][0], zs["bal_gear"][1], phase_deg=a_bal,
                       addendum=1.0, dedendum=1.25, backlash=bl)
    spr = ES.sprocket(chain["n_drv"], chain["pitch"], chain["roller_d"], zs["cam_sprocket"][0], zs["cam_sprocket"][1],
                      phase_deg=crk_ph_l)
    nut_z0 = pz[1] + 2.0
    rh = union_all([
        poly(web_outline, wi, wo),
        zdisc(22.0, wo - 0.5, zs["bal_gear"][0] + 0.5), bal_gear,
        zdisc(22.0, zs["bal_gear"][1] - 0.5, zs["cam_sprocket"][0] + 0.5),
        zdisc(ck["spr_root_d"] / 2.0, zs["cam_sprocket"][0], zs["cam_sprocket"][1]), spr,
        zdisc(mr["id"] / 2.0, zs["cam_sprocket"][1] - 0.2, mr["z"][1] + 0.2),
        zdisc(ck["rh_out_d"] / 2.0, mr["z"][1], pz[1] + 0.01),
        zdisc(10.0, pz[1], nut_z0 + ck["nut_h"] + 0.5),
    ])
    key_cut = box(-2.5, 2.5, ck["rh_out_d"] / 2.0 - 3.0, ck["rh_out_d"] / 2.0 + 3.5, pz[0] + 0.5, pz[1] - 0.5)
    rh = cut_all(rh, [pin_hole, key_cut])
    add("crankshaft_r", rh, "rig_crank", mat="steel", side="R",
        roles=("int_crank", "int_zstack", "web_to_web", "big_end_width", "main_r_id", "bal_teeth", "drive_teeth",
               "int_cam_chain", "geom.engine.int.crank.web_t", "int_balancer"),
        extra={"note": "RH crank half with the integral 43T balancer drive gear and 19T cam drive sprocket"})
    # LH half: web, journal 45, ring-nut thread, starter-gear needle seat 31, rotor taper, rotor-bolt bore
    sg, sc_, rot = zs["starter_gear"], zs["starter_clutch"], zs["rotor"]
    lh_end = ck["lh_end"]
    rnut = zs["ring_nut_l"]
    brg_s = L["brg"]["starter_needle"]                  # 31 x 39 x 17.8
    needle_z = (sg[1] - 1.0 - brg_s[2], sg[1] - 1.0)
    lh = union_all([
        poly(web_outline, -wo, -wi),
        zdisc(24.0, ml["z"][1] + 0.3, -wo + 0.5),
        zdisc(ml["id"] / 2.0, ml["z"][0] - 0.2, ml["z"][1] + 0.2),
        zdisc(21.0, rnut[0] - 0.8, ml["z"][0] + 0.01),
        zdisc(brg_s[0] / 2.0, needle_z[0] - 0.3, rnut[0] - 0.79),
        rev_z([(0.0, lh_end), (ck["lh_taper_d"] / 2.0 - 2.0, lh_end), (ck["lh_taper_d"] / 2.0, needle_z[0] - 0.29),
               (0.0, needle_z[0] - 0.29)]),
    ])
    rb_spec = SP.parse_std_spec(B.items["a_303a_magneto__r4"][1]["oemName"], "09103-14001", cfg["maker"])
    rb_L = float(rb_spec["L"])
    lh = cut_all(lh, [pin_hole, zdisc(7.1, lh_end - 1.0, lh_end + rb_L - 5.0)])
    add("crankshaft_l", lh, "rig_crank", mat="steel", side="L",
        roles=("int_crank", "int_zstack", "web_to_web", "main_l_id", "geom.engine.int.crank.web_t"))
    add("crank_pin", zdisc(ck["pin_d"] / 2.0, -wo, wo, P), "rig_crank", mat="steel",
        roles=("crank_pin_d", "web_to_web", "stroke"))
    be = ck["be_bearing"]
    std("bearing_120a", "a_120a_crankshaft__r4", [m_at((P[0], P[1], 0.0))], "rig_crank", mat="steel",
        roles=("be_id", "be_od", "be_w", "stroke"))
    wz = ck["wash_z"]
    std("washer_37x55x1_120a", "a_120a_crankshaft__r5",
        [m_at((P[0], P[1], wz[0])), m_at((P[0], P[1], -wz[1]))], "rig_crank", mat="steel", roles=("int_crank",))
    # primary drive gear 28T + key + washer + nut (LH thread, SM 3-14)
    pdg = ES.gear(pr["teeth"][0], pr["module"], pz[0], pz[1], bore_r=ck["rh_out_d"] / 2.0, phase_deg=ang(L["CL"]),
                  addendum=1.0, dedendum=1.25, backlash=bl, web=(pr["teeth"][0] * pr["module"] / 2.0 - 4.0,
                                                                 ck["rh_out_d"] / 2.0 + 5.0, pz[0] + 2.5, pz[1] - 2.5))
    pdg = cut_all(pdg, [key_cut])
    add("primary_drive_gear", pdg, "rig_crank", mat="steel", side="R",
        roles=("prim_drive", "prim_driven", "clutch_axis", "int_zstack"),
        extra={"module": round(pr["module"], 4)})
    add("key_120a", box(-2.45, 2.45, ck["rh_out_d"] / 2.0 - 2.9, ck["rh_out_d"] / 2.0 + 3.4, pz[0] + 0.6,
                        pz[1] - 0.6), "rig_crank", mat="steel", side="R", roles=("int_zstack",))
    add("washer_09164_20003_120a", zring(10.1, 16.0, pz[1], nut_z0), "rig_crank", mat="steel", side="R",
        roles=("int_crank",))
    add("nut_09140_20013_120a", cut_all(hexagon(30.0, nut_z0, nut_z0 + ck["nut_h"]), [zdisc(10.05, nut_z0 - 1, nut_z0 + 20)]),
        "rig_crank", mat="steel", side="R", roles=("int_crank",))
    # LH main-bearing ring nut
    add("crankshaft_bearing_nut_l", cut_all(hexagon(48.0, rnut[0], rnut[1]), [zdisc(21.05, rnut[0] - 1, rnut[1] + 1)]),
        "rig_crank", mat="steel", side="L", roles=("int_zstack",))
    # main bearings (static: engine)
    std("bearing_120a_r8", "a_120a_crankshaft__r8", [m_at((0.0, 0.0, sum(mr["z"]) / 2.0))], "rig_engine",
        roles=("main_r_id", "main_r_od", "main_r_w", "int_zstack"), side="R")
    std("bearing_120a_r9", "a_120a_crankshaft__r9", [m_at((0.0, 0.0, sum(ml["z"]) / 2.0))], "rig_engine",
        roles=("main_l_id", "main_l_od", "main_l_w", "int_zstack"), side="L")
    # RH bearing retaining plate + 2 screws (inside the RH case, below the chain path)
    pl_z = (mr["z"][0] - 1.6, mr["z"][0] - 0.1)
    plate = ES.ring_sector((0.0, 0.0), mr["od"] / 2.0 - 8.0, mr["od"] / 2.0 + 8.0, 225.0, 315.0, pl_z[0], pl_z[1])
    add("plate_r", plate, "rig_engine", mat="steel", side="R", roles=("main_r_od", "int_zstack"))
    pls = [(mr["od"] / 2.0 + 3.0) * math.cos(math.radians(a)) for a in (240.0, 300.0)], \
          [(mr["od"] / 2.0 + 3.0) * math.sin(math.radians(a)) for a in (240.0, 300.0)]
    std("screw_120a", "a_120a_crankshaft__r12", [m_at((pls[0][k], pls[1][k], pl_z[0]), (0, 0, -1)) for k in range(2)],
        "rig_engine", side="R", roles=("main_r_od",))
    # rotor (303A ref 2): back plate, hub on the taper, rim + magnets; rotor bolt 14x43 (ref 4)
    rotor_hub_r = float(L["starter"]["rotor_hub_r"])
    rotor_r = float(L["starter"]["rotor_r"])
    back_z = (rot[1] - 4.0, rot[1])
    hub_z = (rot[0] + 6.0, back_z[1])
    rotor = union_all([zring(rotor_hub_r - 9.0, rotor_r, back_z[0], back_z[1]),
                       zring(ck["lh_taper_d"] / 2.0 - 2.0, rotor_hub_r, hub_z[0], hub_z[1]),
                       zring(rotor_r - 6.0, rotor_r, rot[0], back_z[0] + 0.5),
                       zring(rotor_r - 10.0, rotor_r - 5.9, rot[0] + 2.0, back_z[0] + 0.5)])
    taper = rev_z([(0.0, lh_end - 0.01), (ck["lh_taper_d"] / 2.0 - 2.0, lh_end - 0.01),
                   (ck["lh_taper_d"] / 2.0, needle_z[0] - 0.29), (0.0, needle_z[0] - 0.29)])
    rotor = cut_all(rotor, [taper, zdisc(7.5, hub_z[0] - 1, lh_end + 1)])
    sc_bolt_r = 35.0                       # E: in the clutch-body ring (rollers inside r ~31), heads clear of the stator
    sc_bolt_pts = [(sc_bolt_r * math.cos(math.radians(30 + 60 * k)), sc_bolt_r * math.sin(math.radians(30 + 60 * k)))
                   for k in range(6)]
    rotor = cut_all(rotor, [zdisc(4.1, back_z[0] - 1, back_z[1] + 1, p) for p in sc_bolt_pts])
    add("rotor", rotor, "rig_crank", mat="steel", side="L", group="electrical",
        roles=("int_starter", "int_zstack", "int_crank"))
    std("bolt_hex_m14x43_303a", "a_303a_magneto__r4", [m_at((0.0, 0.0, hub_z[0]), (0, 0, -1))], "rig_crank", side="L",
        roles=("int_zstack",), group="electrical")
    add("key_303a", box(-2.45, 2.45, ck["lh_taper_d"] / 2.0 - 2.6, ck["lh_taper_d"] / 2.0 - 0.6, hub_z[0] + 2.0,
                        hub_z[0] + 12.0), "rig_crank", mat="steel", side="L", roles=("int_crank",), group="electrical")
    # starter clutch (122A ref 6): one-way clutch body bolted to the rotor back (rotates with the crank) + the 73T
    # gear on its needle bearing (static while the engine runs) - one catalogue set, two nodes
    st = L["starter"]
    m1, m2, m3 = st["modules"]
    T = st["teeth"]
    sc_body = zring(26.0, float(st["clutch_body_r"]), sc_[0], sc_[1])
    sc_body = cut_all(sc_body, [zdisc(4.05, sc_[0] - 1.0, sc_[1] + 1.0, p) for p in sc_bolt_pts])
    add("starter_clutch", sc_body, "rig_crank", mat="steel", side="L", group="drivetrain",
        roles=("int_starter", "starter_teeth", "int_zstack"))
    _, sc_bolt_d = std("bolt_hex_m8x20_122a", "a_122a_starter_clutch__r8", [m_at((p[0], p[1], back_z[0]), (0, 0, -1)) for p in sc_bolt_pts],
        "rig_crank", side="L", roles=("int_starter",))
    g73 = ES.gear(T["n73"], m1, sg[0], sg[1], bore_r=brg_s[1] / 2.0, phase_deg=ang(st["idle_c"]),
                  addendum=1.0, dedendum=1.25, backlash=bl,
                  web=(T["n73"] * m1 / 2.0 - 3.5, 28.0, sg[0] + 3.0, sg[1] - 3.0))
    g73 = union_all([g73, zring(brg_s[1] / 2.0, 25.0, needle_z[0], sg[1])])
    # relief bore over the crank's ring-nut land (r 21) where the gear overhangs it (kinematics check: 0.3 mm)
    if sg[1] > rnut[0] - 1.1:
        g73 = cut_all(g73, [zdisc(21.4, rnut[0] - 1.1, sg[1] + 1.0)])
    add("starter_clutch_gear", g73, "rig_engine", mat="steel", side="L", group="drivetrain", item="a_122a_starter_clutch__r6",
        roles=("int_starter", "starter_teeth", "int_zstack"),
        extra={"note": "73T gear of CLUTCH SET,STARTER (122A ref 6): rides on the 31x39x17.8 needle bearing, static while "
                       "the engine runs (the one-way clutch overruns)"})
    std("bearing_122a", "a_122a_starter_clutch__r7", [m_at((0.0, 0.0, sum(needle_z) / 2.0))], "rig_engine", side="L",
        roles=("int_starter",))

    # ------------------------------------------------------------ con-rod (local: +Y along the rod, origin big end)
    rig_node("rig_conrod", "conrod", P, rotz=-tilt, roles=("stroke", "rod_cc", "tilt"),
             note="BikeModel: origin at the big-end centre (crank pin at TDC), rod along local +Y; pose() sets the "
                  "position in engine space and rotation.z")
    rr = L["rod"]
    be_od = be[1]
    beo, seo = rr["big_end_od"] / 2.0, rr["small_end_od"] / 2.0
    bw, sw_ = ck["be_w"] / 2.0, rr["small_end_w"] / 2.0
    sh_t = rr["shank_t"] / 2.0
    y_b, y_s = beo - 4.0, rod - seo + 3.0
    shank = poly([(-rr["shank_w_big"] / 2.0, y_b), (rr["shank_w_big"] / 2.0, y_b), (rr["shank_w_small"] / 2.0, y_s),
                  (-rr["shank_w_small"] / 2.0, y_s)], -sh_t, sh_t)
    pocket_w0, pocket_w1 = rr["shank_w_big"] / 2.0 - rr["flange_t"], rr["shank_w_small"] / 2.0 - rr["flange_t"]
    pk = [(-pocket_w0, y_b + 4.0), (pocket_w0, y_b + 4.0), (pocket_w1, y_s - 4.0), (-pocket_w1, y_s - 4.0)]
    web_half = rr["web_t"] / 2.0
    rod_sh = union_all([zring(be_od / 2.0, beo, -bw, bw), zring(rr["small_id"] / 2.0, seo, -sw_, sw_, (0.0, rod)),
                        shank])
    rod_sh = cut_all(rod_sh, [poly(pk, web_half, sh_t + 1.0), poly(pk, -sh_t - 1.0, -web_half),
                              zdisc(be_od / 2.0, -bw - 1, bw + 1), zdisc(rr["small_id"] / 2.0, -sw_ - 1, sw_ + 1, (0.0, rod)),
                              cyl((0.0, rod, 0.0), (0.0, rod + seo + 1.0, 0.0), 3.0)])     # oil hole through the eye
    add("connrod", rod_sh, "rig_conrod", mat="steel", local=True,
        roles=("rod_cc", "small_end_id", "big_end_width", "be_od", "int_conrod"),
        extra={"rodCcMm": rod, "frame": "local +Y = rod axis, origin = big-end centre"})

    # ------------------------------------------------------------ piston (local: cylinder frame at the pin, TDC)
    pst = L["piston"]
    rig_node("rig_piston", "piston", c2l(0.0, pst["pin_s_tdc"]), rotz=-tilt,
             roles=("stroke", "rod_cc", "tilt", "compression_height"),
             note="BikeModel: origin at the wrist-pin centre at TDC, local +Y = cylinder axis; pose() translates it "
                  "along engineParams.cylinderAxis")
    ch = pst["ch"]
    rp = pst["dia"] / 2.0
    g1, g2, g3 = pst["grooves"]
    d1, d2, d3 = pst["ring_depth"]
    y_top = ch
    y_g1 = (y_top - pst["top_land"] - g1, y_top - pst["top_land"])
    y_g2 = (y_g1[0] - pst["land2"] - g2, y_g1[0] - pst["land2"])
    y_g3 = (y_g2[0] - pst["land3"] - g3, y_g2[0] - pst["land3"])
    y_bot = -pst["skirt_below_pin"]
    prof = [(0.0, y_top), (rp - 0.6, y_top), (rp, y_top - 0.6), (rp, y_g1[1]), (rp - d1, y_g1[1]), (rp - d1, y_g1[0]),
            (rp, y_g1[0]), (rp, y_g2[1]), (rp - d2, y_g2[1]), (rp - d2, y_g2[0]), (rp, y_g2[0]), (rp, y_g3[1]),
            (rp - d3, y_g3[1]), (rp - d3, y_g3[0]), (rp, y_g3[0]), (rp, y_bot), (rp - pst["wall"], y_bot),
            (rp - pst["wall"], y_top - pst["crown_t"]), (0.0, y_top - pst["crown_t"])]
    # outer body (crown + lands + grooves + skirt) minus the hollow (bore of the skirt below the crown) where the
    # hollow is itself cut by the two pin bosses -> the bosses stay joined to the skirt (a fuse of a revolved shell
    # with the boss cylinders fails in OCCT)
    pin_d, pin_id, pin_l = pst["pin"]
    boss_r = pin_d / 2.0 + 6.0
    gap = pst["boss_gap_half"]
    outer = rev_y(prof[:15] + [(rp, y_bot), (0.0, y_bot)])
    hollow = ycyl(rp - pst["wall"], y_bot - 1.0, y_top - pst["crown_t"])
    for sz in (1, -1):
        hollow = hollow - bd.Solid.make_cylinder(boss_r, rp + 2.0 - gap, bd.Plane(origin=(0, 0, sz * gap), z_dir=(0, 0, sz)))
    pis = outer - hollow
    relief = [box(-rp - 1, rp + 1, y_bot - 1, y_g3[0] - 3.0, pst["pin_relief_r"], rp + 2),
              box(-rp - 1, rp + 1, y_bot - 1, y_g3[0] - 3.0, -rp - 2, -pst["pin_relief_r"])]
    clip_w = pst["clip_wire"]
    zc_clip = pin_l / 2.0 + 0.2 + clip_w / 2.0
    cuts = relief + [cyl((0, 0, -rp - 2), (0, 0, rp + 2), pin_d + 0.02)] + \
        [zring(pin_d / 2.0 - 0.5, pin_d / 2.0 + clip_w + 0.1, sz * zc_clip - clip_w / 2.0 - 0.1,
               sz * zc_clip + clip_w / 2.0 + 0.1) for sz in (1, -1)]
    # valve pockets: per valve a cylinder of (head d + 2 x margin) along its axis, bottom `pocket_depth` below the
    # crown where the axis crosses it
    pk_cuts = []
    for v in L["valves"]:
        u = v["u"]
        fw, fs = v["face"]
        crown_s = pst["crown_s_tdc"]
        a_c = (crown_s - fs) / u[1]
        a0 = a_c - pst["pocket_depth"] / max(u[1], 0.2)
        p0 = (fw + a0 * u[0], fs + a0 * u[1] - pst["pin_s_tdc"], v["z"])
        p1 = (fw + (a0 + 60.0) * u[0], fs + (a0 + 60.0) * u[1] - pst["pin_s_tdc"], v["z"])
        pk_cuts.append(cyl(p0, p1, v["head_d"] + 2.0 * pst["pocket_margin"]))
    pis = cut_all(pis, cuts + pk_cuts)
    add("piston_120a", pis, "rig_piston", mat="castAlu", local=True,
        roles=("piston_dia", "compression_height", "groove1", "groove2", "groove3", "piston_pin", "int_piston",
               "int_valves", "valve_in_d", "valve_ex_d"),
        extra={"frame": "cylinder frame at the pin (X = w, Y = s, Z = z)", "boreMm": pst["bore"]})
    # rings: top, 2nd (rectangular sections in their grooves), oil ring (3-piece -> one section); ring set = 1 node
    ring_od = pst["bore"] - 0.01
    rings = []
    for (y0, y1), dep, t in ((y_g1, d1, pst["rings_t"][0]), (y_g2, d2, pst["rings_t"][1]), (y_g3, d3, g3 - 0.05)):
        ym = (y0 + y1) / 2.0
        r_ = ycyl(ring_od / 2.0, ym - t / 2.0, ym + t / 2.0, r_in=rp - dep + 0.25)
        r_ = r_ - box(-0.25, 0.25, ym - 5, ym + 5, rp - dep - 1.0, rp + 2.0)          # ring end gap at +z
        rings.append(r_)
    add("piston_ring_120a", compound(rings), "rig_piston", mat="darkSteel", local=True,
        roles=("ring1_t", "ring2_t", "groove1", "groove2", "groove3", "bore", "int_piston"))
    add("piston_pin", ES.tube_z(pin_d / 2.0, -pin_l / 2.0, pin_l / 2.0, r_in=pin_id / 2.0), "rig_piston",
        mat="steel", local=True, roles=("piston_pin",))
    clip_r = pin_d / 2.0 + clip_w / 2.0 - 0.2
    clips = []
    for sz in (1, -1):
        c_ = bd.Pos(0, 0, sz * zc_clip) * bd.Solid.make_torus(clip_r, clip_w / 2.0)
        c_ = c_ - box(-1.5, 1.5, -clip_r - 2.0, -clip_r + 2.0, sz * zc_clip - 2, sz * zc_clip + 2)
        clips.append(c_)
    for k, c_ in enumerate(clips):
        add(f"circlip_09381_23003_120a_{k + 1}", c_, "rig_piston", mat="steel", local=True, roles=("piston_pin", "int_piston"))

    # ------------------------------------------------------------ camshaft (rig_cam at the cam axis)
    cam_xy = L["cam_xy"]
    tim = L["timing"]
    rig_node("rig_cam", "cam", cam_xy, roles=("head_top_s", "chain_links", "cam_teeth", "drive_teeth", "ivo", "ivc",
                                               "evo", "evc"),
             note="BikeModel cams[]: origin on the cam axis; pose(): rotation.z = -theta / 2",
             extra={"camAxisS": round(L["cam_s"], 3)})
    RIG_ORIGIN["rig_cam"] = (cam_xy, 0.0)
    camp = L["camp"]
    lobes = []
    for kind, zb in (("in", camp["lobe_in_z"]), ("ex", camp["lobe_ex_z"])):
        pts = L["cams"][kind]["profile_l"][::2]
        lobes.append(bd.Pos(cam_xy[0], cam_xy[1], 0) * poly(pts, zb[0], zb[1]))
    jl, jc, jr = camp["journal_l_z"], camp["journal_c_z"], camp["journal_r_z"]
    cj = L["cam_journal"]
    fz = (camp["flange_z"][0], chain["plane_z"] - camp["sprocket_t"] / 2.0)
    cam_sh = union_all(lobes + [
        zdisc(camp["core_d"] / 2.0, jl[0], fz[0] + 0.5, cam_xy),
        zdisc(cj["l"] / 2.0, jl[0], jl[1], cam_xy),
        zdisc(cj["rc"] / 2.0, jc[0], jc[1], cam_xy),
        zdisc(cj["rc"] / 2.0, jr[0], jr[1], cam_xy),
        zdisc(camp["flange_d"] / 2.0, fz[0], fz[1], cam_xy)])
    cam_bolt_r = 13.0
    cam_bolts = [(cam_xy[0] + cam_bolt_r * math.cos(math.radians(a)), cam_xy[1] + cam_bolt_r * math.sin(math.radians(a)))
                 for a in (0.0, 180.0)]
    cam_pin_p = (cam_xy[0], cam_xy[1] + cam_bolt_r)
    cam_sh = cut_all(cam_sh, [zdisc(3.05, fz[1] - 10.0, fz[1] + 1.0, p) for p in cam_bolts] +
                     [zdisc(2.5, fz[1] - 4.0, fz[1] + 1.0, cam_pin_p)])
    add("camshaft", cam_sh, "rig_cam", mat="steel",
        roles=("lobe_in", "lobe_ex", "lift_in", "lift_ex", "ivo", "ivc", "evo", "evc", "journal_rc", "journal_l",
               "int_cam", "int_rockers", "clear_in", "clear_ex"),
        extra={"lobes": {k: {"baseCircleR": round(L["cams"][k]["base_r"], 3), "liftMm": round(L["cams"][k]["lift"], 3),
                             "heightMm": round(L["cams"][k]["height"], 3), "noseDegLocal": round(L["cams"][k]["nose_l_deg"], 2),
                             "open": L["cams"][k]["open"], "close": L["cams"][k]["close"]} for k in ("in", "ex")},
               "liftCurve": "BikeModel._poseEngine lift(): lmax sin(pi x)^1.5 between open and close + the SM tappet "
                            "clearance taken up on a smoothstep ramp; lobe profile = envelope of the rocker pad"})
    sp_z = (fz[1], fz[1] + camp["sprocket_t"])
    cs = ES.sprocket(chain["n_cam"], chain["pitch"], chain["roller_d"], sp_z[0], sp_z[1], phase_deg=cam_ph_l,
                     x=cam_xy[0], y=cam_xy[1])
    holes = [zdisc(3.05, sp_z[0] - 1, sp_z[1] + 1, p) for p in cam_bolts] + [zdisc(2.5, sp_z[0] - 1, sp_z[1] + 1, cam_pin_p)]
    lighten = [poly(EL.circle_pts(cam_xy, chain["r_cam"] - 7.0, 12, a0, a0 + 70.0) +
                    EL.circle_pts(cam_xy, cam_bolt_r + 7.0, 8, a0 + 70.0, a0), sp_z[0] - 1, sp_z[1] + 1)
               for a0 in (10.0, 100.0, 190.0, 280.0)]
    cs = cut_all(cs, holes + lighten)
    add("cam_shaft_sprocket", cs, "rig_cam", mat="steel", side="R", roles=("cam_teeth", "int_cam_chain", "int_cam"),
        extra={"pitchDiaMm": round(2.0 * chain["r_cam"], 3)})
    wash_t = 1.0
    add("sprocket_washer", cut_all(ES.bar(cam_bolts[0], cam_bolts[1], 10.0, sp_z[1], sp_z[1] + wash_t),
                                     [zdisc(3.1, sp_z[1] - 1, sp_z[1] + 2, p) for p in cam_bolts]),
        "rig_cam", mat="steel", side="R", roles=("int_cam",))
    std("bolt_hex_m6x10p5_126a", "a_126a_camshaft_valve__r5",
        [m_at((p[0], p[1], sp_z[1] + wash_t), (0, 0, 1)) for p in cam_bolts], "rig_cam", side="R", roles=("int_cam",))
    cam_s_c = L["cam_s"]
    extra_ko.append({"frame": "cyl", "kind": "cyl", "p0": (0.0, cam_s_c, sp_z[0] - 0.5),
                     "p1": (0.0, cam_s_c, sp_z[1] + wash_t + 6.0 + 1.0), "d": 2.0 * (cam_bolt_r + 7.5),
                     "targets": ["head", "head_cover"], "why": "cam sprocket bolt heads + washer sweep (M6 head k 6)"})
    add("pin_m5x8_126a", zdisc(2.48, fz[1] - 4.0, fz[1] + 4.0, cam_pin_p), "rig_cam", mat="steel", side="R",
        roles=("int_cam",))
    add("c_ring", zring(camp["core_d"] / 2.0 + 0.6, cj["rc"] / 2.0 + 2.5, jc[1] + 1.0, jc[1] + 2.6, cam_xy), "rig_engine",
        mat="steel", roles=("int_cam", "journal_rc"))

    # ------------------------------------------------------------ rockers + shafts + tappet screws
    rk = L["rk"]
    sh_d = L["rocker_shaft_d"]
    rk_tables = {}
    for kind, nm, sh_nm in (("in", "valve_rocker_in_arm", "valve_rocker_arm_in_shaft"),
                            ("ex", "valve_rocker_ex_arm", "valve_rocker_arm_ex_shaft")):
        ro = L["rockers"][kind]
        Pv_l, P0_l, B0_l = c2l(*ro["pivot"]), c2l(*ro["pad0"]), c2l(*ro["ball0"])
        rname = f"rig_rocker_{kind}"
        rk_tables[kind] = ro["table"]
        rig_node(rname, f"rocker_{kind}", Pv_l, roles=("int_rockers", "rocker_shaft_d", "clear_" + kind, "lift_" + kind),
                 kin={"type": "rocker", "valve": kind, "axis": "z", "sense": ro["sense"],
                      "table": [[round(a, 4), round(b, 4)] for a, b in ro["table"]],
                      "tableUnits": ["rocker lift at the tappet-screw ball along -valve axis, mm", "rotation.z, deg"],
                      "liftSource": "rocker lift = lift(theta) (BikeModel) + SM clearance x ramp(theta, ramp_deg)",
                      "rampDeg": tim["ramp"], "clearanceMm": tim["clearance"][kind]},
                 note="rocker arm pivot on its shaft (extras.kin: rocker angle from the valve lift)")
        RIG_ORIGIN[rname] = (Pv_l, 0.0)
        vz = [v["z"] for v in L["valves"] if v["kind"] == kind]
        lobe_z = camp["lobe_in_z"] if kind == "in" else camp["lobe_ex_z"]
        boss_r = float(rk["boss_r"])
        zmin, zmax = min(vz) - 6.0, max(vz) + 6.0
        other_z = camp["lobe_ex_z"] if kind == "in" else camp["lobe_in_z"]
        boss = cut_all(zring(sh_d / 2.0, boss_r, zmin, zmax, Pv_l),
                       [zdisc(boss_r + 1.0, other_z[0] - 1.5, other_z[1] + 1.5, Pv_l)])
        # pad web = hull(pivot boss, pad circle) minus the lobe sweep disc (base circle + lift + 0.8 mm) about the cam
        # axis, plus the pad circle itself (the follower surface of the lobe envelope): the full hull's flank was
        # hit by the lobe flank (in 0.9 / ex 1.8 mm, kinematics check 2026-12-17)
        r_sweep = L["cams"][kind]["base_r"] + L["cams"][kind]["lift"] + 0.8
        pad = poly(hull_circles([(Pv_l, boss_r * 0.8), (P0_l, ro["pad_r"])], 32), lobe_z[0], lobe_z[1])
        pad = union_all([cut_all(pad, [zdisc(r_sweep, lobe_z[0] - 1.0, lobe_z[1] + 1.0, cam_xy)]),
                         zdisc(ro["pad_r"], lobe_z[0], lobe_z[1], P0_l)])
        u_l = cvec(L["valves"][0]["u"] if kind == "in" else next(v["u"] for v in L["valves"] if v["kind"] == "ex"))
        tips = []
        for z in vz:
            blk_c = (B0_l[0] + u_l[0] * 10.0, B0_l[1] + u_l[1] * 10.0)
            tips.append(poly(hull_circles([(Pv_l, boss_r * 0.8), (blk_c, 6.5)], 32), z - 5.0, z + 5.0))
        arm = union_all([boss, pad] + tips)
        arm = cut_all(arm, [zdisc(sh_d / 2.0 + 0.02, zmin - 1, zmax + 1, Pv_l)] +      # 0.02 running clearance
                      [cyl((B0_l[0] - u_l[0] * 10, B0_l[1] - u_l[1] * 10, z), (B0_l[0] + u_l[0] * 40, B0_l[1] + u_l[1] * 40, z),
                           float(rk["screw_d"])) for z in vz])
        add(nm, arm, rname, mat="steel", modelled="full",
            roles=("int_rockers", "rocker_shaft_d", "lobe_" + kind, "int_cam", "int_valves"))
        # tappet screws (ball end at B0) + nuts: ride with the rocker
        scr, nuts = [], []
        for z in vz:
            s0 = (B0_l[0], B0_l[1])
            ball = bd.Pos(s0[0], s0[1], z) * bd.Solid.make_sphere(ro["tip_r"])
            shaft_ = cyl((s0[0], s0[1], z), (s0[0] + u_l[0] * float(rk["screw_l"]), s0[1] + u_l[1] * float(rk["screw_l"]), z),
                         float(rk["screw_d"]) - 0.02)
            scr.append(union_all([ball, shaft_]))
            nc = (B0_l[0] + u_l[0] * 17.0, B0_l[1] + u_l[1] * 17.0)
            hx = hexagon(float(rk["nut_af"]), 0.0, float(rk["nut_h"]))
            hx = cut_all(hx, [zdisc(float(rk["screw_d"]) / 2.0 + 0.02, -1, 10)])
            phi = ang(u_l)
            nuts.append(bd.Pos(nc[0], nc[1], z) * (bd.Rot(0, 0, phi - 90.0) * (bd.Rot(-90, 0, 0) * hx)))
        sfx = "126a" if kind == "in" else "126a_r11"
        nfx = "126a" if kind == "in" else "126a_r12"
        for k, s_ in enumerate(scr):
            add(f"tappet_adjusting_screw_{sfx}_{k + 1}", s_, rname, mat="steel", modelled="full", roles=("int_rockers",))
        for k, n_ in enumerate(nuts):
            add(f"adjusting_screw_nut_{nfx}_{k + 1}", n_, rname, mat="steel", modelled="full", roles=("int_rockers",))
        # cam-housing clearance for the rocker tip end: side-view hull of the arm root, tip block, tappet ball,
        # screw, lock nut and valve-stem tip, swept through the rocker travel (0 .. full lift + SM clearance),
        # + 1.5 mm; one prism per valve z band (the shaft bosses outside the rocker width keep their material)
        Lr_t, dl_t = ro["tableFine"]
        dl_max = float(np.interp(tim["liftMax"][kind] + tim["clearance"][kind], Lr_t, dl_t))
        stem_r = next(v["stem_d"] for v in L["valves"] if v["kind"] == kind) / 2.0
        R_nut = float(rk["nut_af"]) / math.sqrt(3.0)
        CLR_R = 1.5
        circ = [(Pv_l, boss_r * 0.8 + CLR_R),
                ((B0_l[0] + u_l[0] * 10.0, B0_l[1] + u_l[1] * 10.0), 6.5 + CLR_R),
                (B0_l, ro["tip_r"] + CLR_R),
                ((B0_l[0] + u_l[0] * float(rk["screw_l"]), B0_l[1] + u_l[1] * float(rk["screw_l"])),
                 float(rk["screw_d"]) / 2.0 + CLR_R),
                ((B0_l[0] + u_l[0] * (17.0 + float(rk["nut_h"])), B0_l[1] + u_l[1] * (17.0 + float(rk["nut_h"]))),
                 R_nut + CLR_R),
                ((B0_l[0] + u_l[0] * 17.0, B0_l[1] + u_l[1] * 17.0), R_nut + CLR_R)]
        sweep = []
        for dl in np.linspace(0.0, dl_max, 9):
            ca_, sa_ = math.cos(math.radians(dl)), math.sin(math.radians(dl))
            for (c_, r_) in circ:
                dx, dy = c_[0] - Pv_l[0], c_[1] - Pv_l[1]
                sweep += EL.circle_pts((Pv_l[0] + ca_ * dx - sa_ * dy, Pv_l[1] + sa_ * dx + ca_ * dy), r_, 24)
        tip0 = (B0_l[0] - u_l[0] * (ro["tip_r"] + 0.5), B0_l[1] - u_l[1] * (ro["tip_r"] + 0.5))
        tip1 = (B0_l[0] - u_l[0] * (ro["tip_r"] + 6.0), B0_l[1] - u_l[1] * (ro["tip_r"] + 6.0))
        sweep += EL.circle_pts(tip0, stem_r + CLR_R, 24) + EL.circle_pts(tip1, stem_r + CLR_R, 24)
        hull_l = [(round(float(x), 3), round(float(y), 3)) for x, y in EL.hull2d(sweep)]
        for z in vz:
            extra_ko.append({"frame": "local", "kind": "poly", "poly": hull_l,
                             "z": (max(z - (R_nut + CLR_R), zmin - 0.5), min(z + (R_nut + CLR_R), zmax + 0.5)),
                             "targets": ["head_cover"],
                             "why": f"{kind} rocker tip end + tappet screw / nut + valve tip swept 0..{dl_max:.1f} deg"})
        # rocker shaft (static) + the 0.2 mm thrust washers
        shz = (zmin - 18.0, rk["rh_boss_z"][1])
        add(sh_nm, zdisc(sh_d / 2.0 - 0.01, shz[0], shz[1], Pv_l), "rig_engine", mat="steel", modelled="full",
            roles=("rocker_shaft_d", "int_rockers"))
        if kind == "in":
            ws = []
            for zz in (zmax, zmin - 0.21):
                ws.append(zring(sh_d / 2.0 + 0.36, 9.05, zz + 0.005, zz + 0.205, Pv_l))
            for k, w_ in enumerate(ws):
                add(f"washer_12p7x18p1x0p2_126a_{k + 1}", w_, "rig_engine", mat="steel", roles=("int_rockers",))

    # ------------------------------------------------------------ valves (moving) + springs / seats / guides (static)
    sp = L["springs"]
    vnames = {("in", "R"): ("rig_intake_valve_r", "intakeValve", "intake_valve_2"),
              ("in", "L"): ("rig_intake_valve_l", "intakeValve", "intake_valve_1"),
              ("ex", "R"): ("rig_exhaust_valve_r", "exhaustValve", "exhaust_valve_2"),
              ("ex", "L"): ("rig_exhaust_valve_l", "exhaustValve", "exhaust_valve_1")}
    order = [("in", "L"), ("in", "R"), ("ex", "L"), ("ex", "R")]
    vlist = sorted(L["valves"], key=lambda v: order.index((v["kind"], v["side"])))
    valve_axes = {}
    for k, v in enumerate(vlist):
        rname, rid, vnode = vnames[(v["kind"], v["side"])]
        u_l = cvec(v["u"])
        phi = math.degrees(math.atan2(-u_l[0], u_l[1]))
        f_l = c2l(*v["face"])
        rig_node(rname, rid, f_l, rotz=phi, extra={"z_mm": v["z"]},
                 roles=("int_valves", "valve_in_d" if v["kind"] == "in" else "valve_ex_d", "lift_" + v["kind"]),
                 note="BikeModel valve: origin = valve face centre (closed), local +Y = valve axis toward the tip, "
                      "opening = local -Y")
        rig[rname]["app_mm"][2] = v["z"]
        valve_axes[rname] = {"face_l": [round(f_l[0], 3), round(f_l[1], 3), v["z"]], "axis_l": [round(u_l[0], 6), round(u_l[1], 6), 0.0]}
        hr = v["head_d"] / 2.0
        sr = v["stem_d"] / 2.0
        mg = v["margin"]
        seat_dr = 2.0
        groove_y = v["length"] - 4.0
        prof = [(0.0, 0.0), (hr, 0.0), (hr, mg), (hr - seat_dr, mg + seat_dr), (sr + v["fillet_r"] * 0.35, mg + seat_dr + 3.0),
                (sr + 0.6, mg + seat_dr + v["fillet_r"] + 2.0), (sr, mg + seat_dr + v["fillet_r"] + 6.0),
                (sr, groove_y - 1.0), (sr - 0.5, groove_y - 0.6), (sr - 0.5, groove_y + 0.6), (sr, groove_y + 1.0),
                (sr, v["length"] - 0.3), (sr - 0.3, v["length"]), (0.0, v["length"])]
        add(vnode, rev_y(prof), rname, mat="stainless" if v["kind"] == "in" else "heatBlued", local=True, side=v["side"],
            roles=("valve_in_d" if v["kind"] == "in" else "valve_ex_d", "stem_in_d" if v["kind"] == "in" else "stem_ex_d",
                   "int_valves", "int_rockers", "int_cam"),
            extra={"lengthMm": round(v["length"], 3), "headDiaMm": v["head_d"], "stemDiaMm": v["stem_d"]})
        # retainer (moves with the valve): outer spring seat + inner step + cotter cone
        a_r0, a_r1 = v["a_ret"]
        y_b0 = v["a_inner_top"]

        def rbore(y):
            return sr + 0.95 + 0.8 * (y - y_b0) / (a_r1 - y_b0)
        ret = rev_y([(rbore(y_b0), y_b0), (float(sp["inner_od"]) / 2.0 + 0.5, y_b0), (float(sp["inner_od"]) / 2.0 + 0.5, a_r0),
                     (float(sp["retainer_od"]) / 2.0, a_r0), (float(sp["retainer_od"]) / 2.0, a_r1), (rbore(a_r1), a_r1)])
        add(f"valve_spring_retainer_{k + 1}", ret, rname, mat="steel", local=True, side=v["side"], roles=("int_springs",))
        a_c0, a_c1 = v["a_cotter"]
        for j, sgn in enumerate((1, -1)):
            ct = rev_y([(sr + 0.01, a_c0), (rbore(a_c0) - 0.01, a_c0), (rbore(a_c1) - 0.01, a_c1 - 0.01), (sr + 0.01, a_c1 - 0.01)])
            ct = ct.intersect(box(0.15 * sgn, 8.0 * sgn, a_c0 - 1, a_c1 + 1, -8, 8))
            add(f"valve_cotter_{2 * k + j + 1}", ct, rname, mat="steel", local=True, side=v["side"], roles=("int_springs",))
        # static parts in the valve frame (under rig_engine)
        Mv = m_mul(m_t(f_l[0], f_l[1], v["z"]), m_rz(phi))
        a_s0, a_s1 = v["a_seat"]
        add(f"valve_spring_seat_{k + 1}", ycyl(float(sp["seat_od"]) / 2.0, a_s0, a_s1, r_in=4.55), "rig_engine",
            mat="steel", matrix=Mv, side=v["side"], roles=("int_springs",))
        so = compound([coil_y((float(sp["outer_od"]) - float(sp["outer_wire"])) / 2.0, float(sp["outer_wire"]), a_s1, a_r0,
                              float(sp["outer_coils"])),
                       coil_y((float(sp["inner_od"]) - float(sp["inner_wire"])) / 2.0, float(sp["inner_wire"]), a_s1,
                              v["a_inner_top"], float(sp["inner_coils"]))])
        add(f"valve_spring_{k + 1}", so, "rig_engine", mat="darkSteel", matrix=Mv, side=v["side"],
            roles=("spring_out_len", "spring_in_len", "spring_out_free", "spring_in_free", "int_springs"),
            extra={"installedMm": {"outer": sp["out_len"], "inner": sp["in_len"]},
                   "solidMm": {"outer": round(float(sp["outer_wire"]) * (float(sp["outer_coils"]) + 1), 2),
                               "inner": round(float(sp["inner_wire"]) * (float(sp["inner_coils"]) + 1), 2)}})
        g0, g1_ = v["a_guide"]
        add(f"guide_valve_{k + 1}", ycyl(float(sp["guide_od"]) / 2.0, g0, g1_, r_in=sr + 0.03), "rig_engine",
            mat="brass", matrix=Mv, side=v["side"], item="a_103a_cylinder_head__r5", roles=("guide_id", "int_springs"))
        seal = rev_y([(sr + 0.02, g1_ + 0.01), (float(sp["guide_od"]) / 2.0 + 0.02, g1_ + 0.01),
                      (float(sp["guide_od"]) / 2.0 + 0.02, g1_ - float(sp["seal_h"]) + 2.5),
                      (float(sp["seal_od"]) / 2.0, g1_ - float(sp["seal_h"]) + 2.5), (float(sp["seal_od"]) / 2.0, g1_ + 2.5),
                      (sr + 0.02, g1_ + 2.5)])
        add(f"oil_seal_5p5x11x8p2_126a_{k + 1}", seal, "rig_engine", mat="rubber", matrix=Mv, side=v["side"],
            roles=("int_springs",))
        add(f"snap_ring_10x85_103a_{k + 1}", ycyl(6.2, a_s0 - 1.3, a_s0 - 0.3, r_in=float(sp["guide_od"]) / 2.0 + 0.01),
            "rig_engine", mat="steel", matrix=Mv, side=v["side"], item="a_103a_cylinder_head__r2", roles=("int_springs",))

    # ------------------------------------------------------------ cam chain, guide, tensioner, adjuster (static)
    cp = L["chain_path"]
    rl = [c2l(w, s) for w, s in cp["rollers"]]
    zc0 = chain["plane_z"]
    half_in = 1.7
    links = []
    n = len(rl)
    for i in range(n):
        a_, b_ = rl[i], rl[(i + 1) % n]
        outer = i % 2 == 1
        z_pl = (half_in + 0.8, half_in + 1.6) if outer else (half_in, half_in + 0.8)
        for sz in (1, -1):
            z0_, z1_ = sorted((zc0 + sz * z_pl[0], zc0 + sz * z_pl[1]))
            links.append(ES.bar(a_, b_, chain["plate_h"], z0_ + 0.02, z1_ - 0.02))
    for p in rl:
        links.append(zdisc(chain["roller_d"] / 2.0, zc0 - half_in + 0.03, zc0 + half_in - 0.03, p))
        links.append(zdisc(1.15, zc0 - half_in - 1.55, zc0 + half_in + 1.55, p))
    add("cam_shaft_drive_chain", compound(links), "rig_engine", mat="chain", side="R",
        roles=("chain_links", "int_cam_chain", "cam_teeth", "drive_teeth"),
        extra={"links": chain["links"], "pitchMm": chain["pitch"], "rollers": n,
               "pitchSpreadMm": [round(cp["pitch_min"], 3), round(cp["pitch_max"], 3)],
               "note": "static mesh: the chain articulates (runtime animation not modelled); rollers sit in the "
                       "sprocket tooth gaps at theta = 0"})
    # guide (front strand, outside) and tensioner blade (rear strand), both in the cylinder frame
    fr_a, fr_b = cp["front"]
    rr_a, rr_b = cp["rear"]

    def blade(a, b, side, t, extend0, extend1, gap=0.6):
        d = (b[0] - a[0], b[1] - a[1])
        ln = math.hypot(*d)
        e = (d[0] / ln, d[1] / ln)
        nrm = (e[1], -e[0]) if side > 0 else (-e[1], e[0])
        off0 = chain["plate_h"] / 2.0 + gap
        p0 = (a[0] - e[0] * extend0, a[1] - e[1] * extend0)
        p1 = (b[0] + e[0] * extend1, b[1] + e[1] * extend1)
        return [(p0[0] + nrm[0] * off0, p0[1] + nrm[1] * off0), (p1[0] + nrm[0] * off0, p1[1] + nrm[1] * off0),
                (p1[0] + nrm[0] * (off0 + t), p1[1] + nrm[1] * (off0 + t)), (p0[0] + nrm[0] * (off0 + t), p0[1] + nrm[1] * (off0 + t))]
    gz = (zc0 - 3.6, zc0 + 3.6)
    # notches round the M10 head-bolt flange heads (exterior: square +-head_bolt_pos in the bore frame, heads in a
    # counterbore of the head top): the blade tops reached 0.5 mm into them (kinematics check 2026-12-17)
    hb_pos = float(pv.raw(K["head_bolt_pos"]))
    hb_pos_z = float(pv.raw(K["head_bolt_pos_z"])) if K.get("head_bolt_pos_z") else hb_pos
    hb_r = float(SP.resolve({"kind": "bolt-flange", "d": 10.0, "L": 180.0, "pitch": 1.25})["dims"]["dc"]) / 2.0 + 1.5
    hb_notch = [cyl((*c2l(sw * hb_pos, 0.0), sz * hb_pos_z), (*c2l(sw * hb_pos, 400.0), sz * hb_pos_z), 2.0 * hb_r)
                for sw in (-1.0, 1.0) for sz in (-1.0, 1.0)]
    g_pts = blade(fr_a, fr_b, +1, chain["guide_t"], -8.0, -10.0)
    add("cam_chain_guide", cut_all(poly([c2l(*p) for p in g_pts], gz[0], gz[1]), hb_notch), "rig_engine", mat="blackPlastic", side="R",
        roles=("int_cam_chain",))
    t_pts = blade(rr_a, rr_b, +1, chain["guide_t"], -10.0, -8.0)
    ten = poly([c2l(*p) for p in t_pts], gz[0], gz[1])
    # pivot boss at the top of the blade (cylinder frame s = tensioner_pivot_s) for the 12812 bolt
    def strand_w(a, b, s_):
        f = (s_ - a[1]) / (b[1] - a[1])
        return a[0] + f * (b[0] - a[0])
    s_pv = min(chain["tensioner_pivot_s"], max(q[1] for q in t_pts) - 8.0)
    piv = ((strand_w(t_pts[0], t_pts[1], s_pv) + strand_w(t_pts[3], t_pts[2], s_pv)) / 2.0, s_pv)
    piv_l = c2l(*piv)
    ten = union_all([ten, zdisc(6.0, gz[0], gz[1], piv_l)])
    ten = cut_all(ten, [zdisc(4.05, gz[0] - 1, gz[1] + 1, piv_l)] + hb_notch)
    add("cam_chain_tensioner", ten, "rig_engine", mat="blackPlastic", side="R", roles=("int_cam_chain",))
    add("cam_chain_tensioner_bolt", union_all([zdisc(4.0, gz[0] + 0.01, gz[1] + 14.0, piv_l),
                                               hexagon(13.0, gz[1] + 14.0, gz[1] + 20.0, piv_l)]),
        "rig_engine", mat="zincBolt", side="R", modelled="full", roles=("int_cam_chain",))
    # adjuster on the rear of the cylinder, plunger to the tensioner blade at s = adjuster_s
    s_ad = chain["adjuster_s"]

    w_blade = min(strand_w(t_pts[0], t_pts[1], s_ad), strand_w(t_pts[3], t_pts[2], s_ad))
    # body outside the cylinder rear wall (w <= -63): only the plunger (d 8) runs through the wall to the blade. The
    # body used to start 6 mm inside the wall, where it reached the rear-right head bolt (task dr-m2-fixes)
    ad_body_w = (-63.0 - 22.0, -63.0)
    plunger = cyl((*c2l(w_blade + 0.2, s_ad), zc0), (*c2l(ad_body_w[1] + 0.5, s_ad), zc0), 8.0)
    body = cyl((*c2l(ad_body_w[0], s_ad), zc0), (*c2l(ad_body_w[1], s_ad), zc0), 20.0)
    flange = bd.Rot(0, 0, -tilt) * box(-63.0 - 4.0, -63.0 + 0.0, s_ad - 16.0, s_ad + 16.0, zc0 - 9.0, zc0 + 9.0)
    add("tensioner_adjuster", union_all([plunger, body, flange]), "rig_engine", mat="castAlu", side="R",
        roles=("int_cam_chain",), extra={"note": "mounting face on the cylinder rear wall at w -63 (core half, E)"})
    std("bolt_127a", "a_127a_cam_chain__r8",
        [m_at((*c2l(-67.0, s_ad + sgn * 12.0), zc0), tuple(list(cvec((-1.0, 0.0))) + [0.0])) for sgn in (1, -1)],
        "rig_engine", side="R", mat="zincBolt", roles=("int_cam_chain",))

    # ------------------------------------------------------------ balancer (spinner, ratio +1)
    bc = bal["c"]
    rig_node("rig_balancer", "balancer", bc, roles=("int_balancer", "bal_teeth"),
             kin={"type": "spin", "axis": "z", "ratio": 1.0,
                  "why": "43T driven by the 43T crank gear (SM 3-44): 1:1, counter-rotating"})
    RIG_ORIGIN["rig_balancer"] = (bc, 0.0)
    w_dir = cw_dir
    wz_ = bal["weight_z"]
    a_w = ang(w_dir)
    wpts = [(bc[0], bc[1])] + EL.circle_pts(bc, float(bal["weight_r"]), 40, a_w - 80.0, a_w + 80.0)
    br_, bl_ = L["brg"]["bal_r"], L["brg"]["bal_l"]
    bshaft = union_all([zdisc(br_[0] / 2.0, wz_[1] - 0.5, bal["bearing_r_z"][1] - 1.0, bc),
                        zdisc(bl_[0] / 2.0, bal["bearing_l_z"][0] + 1.0, wz_[0] + 0.5, bc),
                        zdisc(14.0, wz_[0], wz_[1], bc), poly(EL.hull2d(wpts + EL.circle_pts(bc, 15.0, 24)), wz_[0], wz_[1])])
    add("crank_balancer", bshaft, "rig_balancer", mat="steel", roles=("int_balancer",))
    bgz = zs["bal_gear"]
    bg = ES.gear(bal["teeth"], bal["module"], bgz[0], bgz[1], bore_r=24.0, phase_deg=a_bal + 180.0 + 180.0 / bal["teeth"],
                 addendum=1.0, dedendum=1.25, backlash=bl, x=bc[0], y=bc[1],
                 web=(bal["teeth"] * bal["module"] / 2.0 - 4.0, 24.0, bgz[0] + 3.0, bgz[1] - 3.0))
    win_r = 31.0
    wins = [(bc[0] + win_r * math.cos(math.radians(60 * k + 15)), bc[1] + win_r * math.sin(math.radians(60 * k + 15)))
            for k in range(6)]
    bg = cut_all(bg, [zdisc(4.0, bgz[0] - 1, bgz[1] + 1, p) for p in wins])
    add("crk_bal_driven_gear", bg, "rig_balancer", mat="steel", roles=("bal_teeth", "int_balancer"))
    pin_pts = [(bc[0] + 20.0 * math.cos(math.radians(120 * k + 45)), bc[1] + 20.0 * math.sin(math.radians(120 * k + 45)))
               for k in range(3)]
    add("crk_bal_driven_gr_inner", cut_all(zring(br_[0] / 2.0 + 0.01, 23.98, bgz[0] - 1.0, bgz[1] + 1.0, bc),
                                           [box(bc[0] - 2.03, bc[0] + 2.03, bc[1], bc[1] + br_[0] / 2.0 + 2.55, bgz[0] - 2,
                                                bgz[1] + 2)] +
                                           [zdisc(2.27, bgz[0] - 2.0, bgz[1] + 2.0, p) for p in pin_pts]), "rig_balancer",
        mat="steel", roles=("int_balancer",))
    for k, p in enumerate(wins):
        add(f"spring_124a_{k + 1}", zdisc(3.95, bgz[0] + 0.5, bgz[1] - 0.5, p), "rig_balancer", mat="darkSteel",
            roles=("int_balancer",))
    for k, p in enumerate(pin_pts):                     # 4.5 x 9.5 pins through the inner race (flush, E)
        add(f"pin_m4p5x9p5_124a_{k + 1}", zdisc(2.25, bgz[0] + 0.5, bgz[0] + 10.0, p), "rig_balancer", mat="steel",
            roles=("int_balancer",))
    # thrust washers 22 x 33 (estimate +-2): OD r 16.5 keeps 1.5 mm off the crank web sweep (web r 68 at the 86 mm
    # crank-balancer centre distance; the earlier OD 38 overlapped the web by 1.0 mm, kinematics check 2026-12-17)
    wash_or = 16.5
    add("washer_09164_38003_124a", zring(br_[0] / 2.0 + 0.01, wash_or, bgz[0] - 2.5, bgz[0] - 1.0, bc), "rig_balancer",
        mat="steel", roles=("int_balancer",))
    add("washer_124a", zring(br_[0] / 2.0 + 0.01, wash_or, bgz[1] + 1.1, bgz[1] + 2.6, bc), "rig_balancer", mat="steel",
        roles=("int_balancer",))
    add("clip_124a", zring(br_[0] / 2.0 + 0.01, 14.5, bgz[1] + 2.7, bgz[1] + 3.9, bc), "rig_balancer", mat="steel",
        roles=("int_balancer",))
    add("key_124a", box(bc[0] - 2.0, bc[0] + 2.0, bc[1] + br_[0] / 2.0 + 0.02, bc[1] + br_[0] / 2.0 + 2.5,
                        bgz[0] - 0.9, bgz[1] + 0.9), "rig_balancer", mat="steel", roles=("int_balancer",))
    std("bearing_124a", "a_124a_crank_balancer__r2", [m_at((bc[0], bc[1], sum(bal["bearing_r_z"]) / 2.0))], "rig_engine",
        side="R", roles=("int_balancer",))
    std("bearing_124a_r3", "a_124a_crank_balancer__r3", [m_at((bc[0], bc[1], sum(bal["bearing_l_z"]) / 2.0))],
        "rig_engine", side="L", roles=("int_balancer",))

    # ------------------------------------------------------------ clutch + input shaft (spinner +28/61)
    CL, CS = L["CL"], L["CS"]
    cl = L["clutch"]
    n_p1, n_p2 = pr["teeth"]
    r_cl = n_p1 / n_p2
    rig_node("rig_clutch", "clutch", CL, roles=("clutch_axis", "prim_drive", "prim_driven", "prim_ratio"),
             kin={"type": "spin", "axis": "z", "ratio": round(r_cl, 6),
                  "why": "primary 28/61 (SM 7-31 2.178): clutch, input shaft and its fixed gears (1st integral, 3rd "
                         "slider, 2nd)"})
    RIG_ORIGIN["rig_clutch"] = (CL, 0.0)
    gz_p = cl["pump_gear_z"]
    dz_ = cl["driven_z"]
    pu = L["pump"]
    n_pd, n_pi, n_pp = pu["teeth"]
    m_o = pu["module"]
    floor = (dz_[1], dz_[1] + cl["basket_floor_t"])
    spacer_r = cl["spacer_od"] / 2.0
    br_r = float(cl["basket_r"])
    g61 = ES.gear(n_p2, pr["module"], dz_[0], dz_[1], bore_r=spacer_r + 0.02,
                  phase_deg=ang((-CL[0], -CL[1])) + 180.0 / n_p2, addendum=1.0, dedendum=1.25, backlash=bl, x=CL[0], y=CL[1],
                  web=(n_p2 * pr["module"] / 2.0 - 5.0, spacer_r + 6.0, dz_[0] + 2.5, dz_[1] - 2.5))
    g20 = ES.gear(n_pd, m_o, gz_p[0], gz_p[1] + 0.6, bore_r=spacer_r + 0.02, phase_deg=ang((pu["idle_c"][0] - CL[0],
                                                                                         pu["idle_c"][1] - CL[1])),
                  addendum=1.0, dedendum=1.25, backlash=bl, x=CL[0], y=CL[1])
    wall_t = float(cl["basket_wall"])
    stack_top = floor[1] + 3.0 + 1.2 + 2.0 + 7 * (3.0 + 1.6) + 0.4
    basket = union_all([zring(spacer_r + 0.02, br_r, floor[0], floor[1], CL),
                        zring(br_r - wall_t, br_r, floor[1] - 0.2, stack_top + 1.5, CL)])
    slots = [bd.Pos(CL[0], CL[1], 0) * (bd.Rot(0, 0, 22.5 + 45 * k) * box(br_r - wall_t - 1, br_r + 1, -8.0, 8.0,
                                                                          floor[1] + 0.5, stack_top + 2.0))
             for k in range(8)]
    basket = cut_all(basket, slots)
    prim_assy = union_all([g61, g20, basket])
    add("primary_driven_nt_6_gear", prim_assy, "rig_clutch", mat="steel", side="R",
        roles=("prim_driven", "prim_drive", "clutch_axis", "int_clutch", "int_oil_pump"),
        extra={"note": "GEAR ASSY,PRIMARY DRIVEN (NT:61/20): 61T primary driven gear + 20T oil-pump drive gear + "
                       "clutch basket"})
    # thrust washer 22x32x3 between the RH bearing and the spacer, spacer under the gear assy
    in_br = gb["input_bearing_r_z"]
    add("washer_22x32x3_201a", zring(11.02, 16.0, in_br[1] + 0.1, in_br[1] + 3.1, CL), "rig_clutch", mat="steel",
        side="R", roles=("int_clutch",))
    add("primary_driven_gear_spacer", zring(11.02, spacer_r, in_br[1] + 3.2, floor[1] - 0.02, CL), "rig_clutch",
        mat="steel", side="R", roles=("int_clutch",))
    add("washer_22x44x2_201a", zring(11.02, 22.0, floor[1] + 0.02, floor[1] + 2.0, CL), "rig_clutch", mat="steel",
        side="R", roles=("int_clutch",))
    hub_r = cl["hub_od"] / 2.0
    hub_z0 = floor[1] + 2.02
    hub_boss_top = hub_z0 + 18.0
    hub = union_all([zring(11.02, hub_r, hub_z0, hub_z0 + 4.0, CL), zring(hub_r - 4.0, hub_r, hub_z0, stack_top - 0.2, CL),
                     zring(11.02, 20.0, hub_z0, hub_boss_top, CL)] +
                    [zdisc(5.5, hub_z0, hub_boss_top + 6.0, (CL[0] + cl["spring_r"] * math.cos(math.radians(45 + 90 * k)),
                                                            CL[1] + cl["spring_r"] * math.sin(math.radians(45 + 90 * k))))
                     for k in range(4)])
    spr_pts = [(CL[0] + cl["spring_r"] * math.cos(math.radians(45 + 90 * k)),
                CL[1] + cl["spring_r"] * math.sin(math.radians(45 + 90 * k))) for k in range(4)]
    hub = cut_all(hub, [zdisc(3.05, hub_boss_top - 6.0, hub_boss_top + 7.0, p) for p in spr_pts])
    add("clutch_sleeve_hub", hub, "rig_clutch", mat="castAlu", side="R", roles=("int_clutch",))
    # plate stack from the basket floor
    z = floor[1] + 0.02
    plates_drive, plates_driven = [], []

    def drive_plate(z0, t):
        ring = zring(float(cl["friction_id"]) / 2.0, float(cl["plate_od"]) / 2.0, z0, z0 + t, CL)
        tabs = [bd.Pos(CL[0], CL[1], 0) * (bd.Rot(0, 0, 22.5 + 45 * k) * box(float(cl["plate_od"]) / 2.0 - 1.0,
                                                                              br_r - wall_t + 2.6, -7.3, 7.3, z0, z0 + t))
                for k in range(8)]
        return union_all([ring] + tabs)
    plates_drive.append(drive_plate(z, 3.0))
    z += 3.0
    jd = cl["judder"]
    seat = zring(float(cl["steel_id"]) / 2.0 + 0.5, jd[0] / 2.0 - 0.3, z + 0.01, z + 1.19)
    judder = zring(jd[0] / 2.0, jd[1] / 2.0 - 0.2, z + 0.01, z + jd[2] - 0.01)
    z += 1.2
    plates_driven.append(("driven_no_2_plate", zring(float(cl["steel_id"]) / 2.0, float(cl["steel_od"]) / 2.0, z, z + 2.0, CL)))
    z += 2.0
    for k in range(7):
        plates_drive.append(drive_plate(z, 3.0))
        z += 3.0
        plates_driven.append((f"clutch_driven_no_1_t_1_{k + 1}", zring(float(cl["steel_id"]) / 2.0,
                                                                        float(cl["steel_od"]) / 2.0, z, z + 1.6, CL)))
        z += 1.6
    add("clutch_drive_plate_201a_r10", plates_drive[0], "rig_clutch", mat="frictionPlate", side="R",
        roles=("n_fric", "fric_t", "int_clutch"))
    for k in range(7):
        add(f"clutch_drive_plate_201a_{k + 1}", plates_drive[k + 1], "rig_clutch", mat="frictionPlate", side="R",
            roles=("n_fric", "fric_t", "int_clutch"))
    for nm, s_ in plates_driven:
        add(nm, s_, "rig_clutch", mat="steel", side="R", roles=("n_steel", "int_clutch"))
    add("wave_washer_seat", bd.Pos(CL[0], CL[1], 0) * seat, "rig_clutch", mat="steel", side="R", roles=("judder", "int_clutch"))
    add("washer_117x132p5x1p2_201a", bd.Pos(CL[0], CL[1], 0) * judder, "rig_clutch", mat="darkSteel", side="R",
        roles=("judder", "int_clutch"))
    add("wave_washer_stopper_ring", zring(jd[1] / 2.0 - 0.1, br_r - wall_t - 0.1, floor[1] + 3.02, floor[1] + 4.0, CL)
        .cut(*[s_ for s_ in [bd.Pos(CL[0], CL[1], 0) * (bd.Rot(0, 0, 22.5 + 45 * k) * box(0, br_r, -7.6, 7.6, 0, 200))
                             for k in range(8)]]),
        "rig_clutch", mat="steel", side="R", roles=("int_clutch",))
    # pressure disc with 4 spring cups, springs, bolts
    pd_z0 = z + 0.02
    pd_z1 = pd_z0 + float(cl["pressure_t"])
    cup_floor = hub_boss_top + 0.4
    pdisc = union_all([zring(22.0, float(cl["steel_od"]) / 2.0, pd_z0, pd_z1, CL), zring(15.2, 22.5, pd_z0 - 4.0, pd_z1, CL)] +
                      [zring(5.6, 11.0, cup_floor, cup_floor + 2.0, p) for p in spr_pts] +
                      [zring(9.4, 11.0, cup_floor, pd_z1, p) for p in spr_pts])
    pdisc = cut_all(pdisc, [zdisc(9.4, cup_floor + 2.0, pd_z1 + 1.0, p) for p in spr_pts])
    add("clutch_pressure_disk", pdisc, "rig_clutch", mat="castAlu", side="R", roles=("int_clutch",))
    sw = float(cl["spring_wire"])
    s_len = float(cl["spring_len"])
    for k, p in enumerate(spr_pts):
        add(f"spring_201a_{k + 1}", coil_z(float(cl["spring_od"]) / 2.0 - sw / 2.0 - 0.6, sw, cup_floor + 2.0,
                                           cup_floor + 2.0 + s_len, 4.5, p), "rig_clutch", mat="darkSteel", side="R",
            roles=("clutch_springs", "int_clutch"))
    std("bolt_hex_m6x16_201a", "a_201a_clutch__r18",
        [m_at((p[0], p[1], cup_floor + 2.0 + s_len), (0, 0, 1)) for p in spr_pts], "rig_clutch", side="R",
        roles=("clutch_springs", "int_clutch"))
    # hub nut + washers on the input-shaft end, release bearing + rack
    add("washer_20p2x44x1_201a", zring(10.12, 20.0, hub_boss_top + 0.02, hub_boss_top + 1.0, CL), "rig_clutch",
        mat="steel", side="R", roles=("int_clutch",))
    add("washer_09164_20002_201a", zring(10.12, 16.0, hub_boss_top + 1.02, hub_boss_top + 2.6, CL), "rig_clutch",
        mat="steel", side="R", roles=("int_clutch",))
    nut_c0 = hub_boss_top + 2.62
    add("nut_09140_20001_201a", cut_all(hexagon(30.0, nut_c0, nut_c0 + 10.0, CL), [zdisc(10.05, nut_c0 - 1, nut_c0 + 11, CL)]),
        "rig_clutch", mat="steel", side="R", roles=("int_clutch",))
    rb_z = (pd_z1 - 9.0, pd_z1)
    std("bearing_201a", "a_201a_clutch__r20", [m_at((CL[0], CL[1], sum(rb_z) / 2.0))], "rig_clutch", side="R",
        roles=("int_clutch",))
    rack_z = (rb_z[0] + 1.0, pd_z1 + 22.0)
    rack = union_all([zdisc(4.98, rack_z[0], rack_z[1], CL)])
    add("clutch_release_rack", rack, "rig_engine", mat="steel", side="R", roles=("int_clutch",),
        extra={"note": "rack-and-pinion push release (SM): rack on the clutch axis, pinion in the clutch cover"})
    pin_c = (CL[0] - 5.0 - 6.0, CL[1])
    add("clutch_release_pinion", union_all([cyl((pin_c[0], CL[1] - 9.0, rack_z[1] - 8.0), (pin_c[0], CL[1] + 45.0,
                                                                                            rack_z[1] - 8.0), 10.0),
                                            cyl((pin_c[0], CL[1] - 7.0, rack_z[1] - 8.0), (pin_c[0], CL[1] + 7.0,
                                                                                           rack_z[1] - 8.0), 12.0)]),
        "rig_engine", mat="steel", side="R", roles=("int_clutch",))
    add("oil_seal_10x17x5_201a", cyl((pin_c[0], CL[1] + 37.0, rack_z[1] - 8.0), (pin_c[0], CL[1] + 42.0, rack_z[1] - 8.0), 17.0)
        .cut(cyl((pin_c[0], CL[1] + 36.0, rack_z[1] - 8.0), (pin_c[0], CL[1] + 43.0, rack_z[1] - 8.0), 10.04)),
        "rig_engine", mat="rubber", side="R", roles=("int_clutch",))
    add("bearing_201a_r25", cyl((pin_c[0], CL[1] + 24.0, rack_z[1] - 8.0), (pin_c[0], CL[1] + 34.0, rack_z[1] - 8.0), 16.0)
        .cut(cyl((pin_c[0], CL[1] + 23.0, rack_z[1] - 8.0), (pin_c[0], CL[1] + 35.0, rack_z[1] - 8.0), 12.04)),
        "rig_engine", mat="steel", side="R", roles=("int_clutch",))
    checks["clutch_stack"] = {"floor": floor, "stackTop": round(z, 2), "pressureDisc": [round(pd_z0, 2), round(pd_z1, 2)],
                              "boltHeadBase": round(cup_floor + 2.0 + s_len, 2)}

    # ------------------------------------------------------------ gearbox
    pairs = gb["pairs"]

    def gear_pair(g):
        p_ = pairs[g]
        return p_["z1"], p_["z2"], p_["m"], p_["zc"], p_["face"]
    a_io = ang((CS[0] - CL[0], CS[1] - CL[1]))
    in_d = float(gb["input_shaft_d"])
    in_bl = gb["input_bearing_l_z"]
    shaft_in = union_all([zdisc(in_d / 2.0, in_bl[1] + 0.1, in_br[1] + 0.2, CL),
                          zdisc(L["brg"]["in_l"][0] / 2.0, in_bl[0] + 0.3, in_bl[1] + 0.11, CL),
                          zdisc(in_d / 2.0 - 0.01, in_br[1], hub_boss_top, CL),
                          zdisc(10.0, hub_boss_top, nut_c0 + 10.5, CL)])
    z1_, z2_, m_, zc_, fw_ = gear_pair("1")
    g1i = ES.gear(z1_, m_, zc_ - fw_ / 2.0, zc_ + fw_ / 2.0, phase_deg=a_io, addendum=add_m, dedendum=ded_m, backlash=bl,
                  x=CL[0], y=CL[1])
    shaft_in = union_all([shaft_in, g1i])
    add("cntr_shaft", shaft_in, "rig_clutch", mat="steel",
        roles=("g1_drive", "g1_driven", "clutch_axis", "countershaft", "int_gearbox"),
        extra={"note": "SHAFT SET,CNTR (NT:12): input (counter) shaft with the integral 1st drive gear 12T"})
    std("bearing_206a", "a_206a_transmission__r10", [m_at((CL[0], CL[1], sum(in_br) / 2.0))], "rig_engine", side="R",
        roles=("int_gearbox",))
    std("bearing_206a_r11", "a_206a_transmission__r11", [m_at((CL[0], CL[1], sum(in_bl) / 2.0))], "rig_engine", side="L",
        roles=("int_gearbox",))
    out_d = float(gb["output_shaft_d"])
    ob_r, ob_l, os_ = gb["output_bearing_r_z"], gb["output_bearing_l_z"], gb["output_seal_z"]
    out_r_d = L["brg"]["out_r"][0]
    z1g = pairs["1"]["zc"] - pairs["1"]["face"] / 2.0 - 1.0
    shaft_out = union_all([zdisc(out_d / 2.0, os_[0] - 18.0, z1g + 0.01, CS), zdisc(out_r_d / 2.0, z1g, ob_r[1] + 0.2, CS)])
    gear_nodes = {"in": {"2": "p_2_nd_drive_gear", "3": "p_3_rd_drive_gear", "4": "p_4_th_drive_gear", "5": "p_5_th_drive_gear"},
                  "out": {"1": "p_1_st_driven_gear", "2": "p_2_nd_driven_gear", "3": "p_3_rd_driven_gear",
                          "4": "p_4_th_driven_gear", "5": "p_5_th_driven_gear"}}
    fixed_in = {"1", "2", "3"}                         # turn with the input shaft (neutral, bike at rest)
    gr = float(gb["groove_w"])
    groove_d = float(gb["groove_depth"])
    cw_ = float(gb["collar_w"])
    out_rigs = {}
    for g in ("1", "2", "3", "4", "5"):
        z1_, z2_, m_, zc_, fw_ = gear_pair(g)
        z0g, z1g_ = zc_ - fw_ / 2.0, zc_ + fw_ / 2.0
        if g != "1":
            gi = ES.gear(z1_, m_, z0g, z1g_, bore_r=in_d / 2.0 + 0.02, phase_deg=a_io, addendum=add_m, dedendum=ded_m,
                         backlash=bl, x=CL[0], y=CL[1])
            if g == "3":                            # slider: collar with the No.3 fork groove
                cz = gb["collar"]["in3"]
                rc = gb["collar_r"]["in"]
                col = zring(in_d / 2.0 + 0.02, rc, cz - cw_ / 2.0, z0g + 0.1, CL)
                col = cut_all(col, [zring(rc - groove_d, rc + 1, cz - gr / 2.0, cz + gr / 2.0, CL)])
                gi = union_all([gi, col])
            add(gear_nodes["in"][g], gi, "rig_clutch" if g in fixed_in else "rig_engine", mat="steel",
                roles=(f"g{g}_drive", f"g{g}_driven", f"g{g}_ratio", "int_gearbox"),
                extra={"module": round(m_, 4), "teeth": z1_, "turns": "with the input shaft" if g in fixed_in else
                       "free on the input shaft: static in neutral (partner splined to the resting output shaft)"})
        # driven gear on the output shaft: phase = gap facing the drive gear
        go = ES.gear(z2_, m_, z0g, z1g_, bore_r=(out_r_d if g == "1" else out_d) / 2.0 + 2.0 + 0.02,
                     phase_deg=a_io + 180.0 + 180.0 / z2_, addendum=add_m, dedendum=ded_m, backlash=bl, x=CS[0], y=CS[1])
        if g in ("4", "5"):
            cz = gb["collar"]["out" + g]
            rc = gb["collar_r"]["out"]
            go = ES.gear(z2_, m_, z0g, z1g_, bore_r=out_d / 2.0 + 0.02, phase_deg=a_io + 180.0 + 180.0 / z2_,
                         addendum=add_m, dedendum=ded_m, backlash=bl, x=CS[0], y=CS[1])
            lo_, hi_ = (cz - cw_ / 2.0, z0g + 0.1) if cz < z0g else (z1g_ - 0.1, cz + cw_ / 2.0)
            col = zring(out_d / 2.0 + 0.02, rc, lo_, hi_, CS)
            col = cut_all(col, [zring(rc - groove_d, rc + 1, cz - gr / 2.0, cz + gr / 2.0, CS)])
            go = union_all([go, col])
            rg = "rig_engine"
        else:
            ratio = -r_cl * z1_ / z2_
            rg = f"rig_out_gear_{g}"
            rig_node(rg, f"out_gear_{g}", CS, roles=(f"g{g}_drive", f"g{g}_driven", "prim_drive", "prim_driven"),
                     kin={"type": "spin", "axis": "z", "ratio": round(ratio, 6),
                          "why": f"free {g}-driven gear in constant mesh with the input-shaft {g} drive gear "
                                 f"({z1_}/{z2_}) x primary 28/61; output shaft at rest (neutral)"})
            RIG_ORIGIN[rg] = (CS, 0.0)
            out_rigs[g] = rg
            # bush under the free gear
            bush_node = {"1": "bush_206a_r17", "2": "bush_206a_r20", "3": "driven_gear_bush"}[g]
            bd_ = out_r_d if g == "1" else out_d
            add(bush_node, zring(bd_ / 2.0 + 0.01, bd_ / 2.0 + 2.0, z0g - 0.4, z1g_ + 0.4, CS), "rig_engine", mat="brass",
                roles=("int_gearbox",))
        add(gear_nodes["out"][g], go, rg, mat="steel", roles=(f"g{g}_drive", f"g{g}_driven", f"g{g}_ratio", "int_gearbox"),
            extra={"module": round(m_, 4), "teeth": z2_})
    add("drive_shaft", shaft_out, "rig_engine", mat="steel", roles=("countershaft", "int_gearbox"),
        extra={"note": "output (drive) shaft: front sprocket (drivetrain package) on its LH end; at rest in neutral"})
    std("bearing_206a_r29", "a_206a_transmission__r29", [m_at((CS[0], CS[1], sum(ob_r) / 2.0))], "rig_engine", side="R",
        roles=("int_gearbox",))
    std("bearing_206a_r30", "a_206a_transmission__r30", [m_at((CS[0], CS[1], sum(ob_l) / 2.0))], "rig_engine", side="L",
        roles=("int_gearbox",))
    add("oil_seal_25x44x7_206a", zring(out_d / 2.0 + 0.01, L["brg"]["out_seal"][1] / 2.0, os_[0], os_[1], CS), "rig_engine",
        mat="rubber", side="L", roles=("int_gearbox",))
    # washers / shims / snap rings / lock washers between the gears (thin rings at the gear faces)
    p5 = pairs["5"]
    p3 = pairs["3"]
    p2 = pairs["2"]
    p1 = pairs["1"]
    p4 = pairs["4"]

    def ring_at(node, c, r_in, r_out, z0, t, rg="rig_engine", mat="steel"):
        add(node, zring(r_in, r_out, z0, z0 + t, c), rg, mat=mat, roles=("int_gearbox",))
    zi5 = (p5["zc"] - p5["face"] / 2.0, p5["zc"] + p5["face"] / 2.0)
    ring_at("bush_206a", CL, in_d / 2.0 + 0.01, in_d / 2.0 + 1.98, zi5[0] + 0.3, p5["face"] - 0.6)
    ring_at("washer_25p1x31x1_206a", CL, in_d / 2.0 + 0.01, 15.5, zi5[1] + 0.05, 0.9, rg="rig_clutch")
    ring_at("shim_206a", CL, in_d / 2.0 + 0.01, 17.0, zi5[0] - 1.0, 0.95, rg="rig_clutch")
    ring_at("circlip_09380_25003_206a", CL, in_d / 2.0 + 0.01, 15.0, zi5[1] + 1.0, 1.0, rg="rig_clutch")
    zo1 = (p1["zc"] - p1["face"] / 2.0, p1["zc"] + p1["face"] / 2.0)
    zo2 = (p2["zc"] - p2["face"] / 2.0, p2["zc"] + p2["face"] / 2.0)
    zo3 = (p3["zc"] - p3["face"] / 2.0, p3["zc"] + p3["face"] / 2.0)
    ring_at("shim_206a_r18_1", CS, out_r_d / 2.0 + 0.01, 15.0, zo1[1] + 0.45, 0.95)
    ring_at("shim_206a_r18_2", CS, out_r_d / 2.0 + 0.01, 15.0, zo1[0] - 1.45, 0.95)
    ring_at("circlip_09380_25003_206a_r21", CS, out_d / 2.0 + 0.01, 16.5, zo2[1] + 0.45, 1.0)
    ring_at("washer_25p1x37x2p5_206a", CS, out_d / 2.0 + 0.01, 18.5, zo3[1] + 0.45, 2.4)
    ring_at("washer_25p1x41x1p5_206a", CS, out_d / 2.0 + 0.01, 20.5, zo3[0] - 1.9, 1.45)
    ring_at("washer_25p5x35x1_206a", CS, out_d / 2.0 + 0.01, 17.5, zo2[0] - 1.45, 0.95)
    # bearing retainers on the case (RH) + bolts
    ret_ci = ES.ring_sector(CL, L["brg"]["in_r"][1] / 2.0 - 4.0, L["brg"]["in_r"][1] / 2.0 + 8.0, 150.0, 250.0,
                            in_br[1] - 0.0, in_br[1] + 1.5)
    add("cntr_shaft_bearing_retainer", ret_ci, "rig_engine", mat="steel", side="R", roles=("int_gearbox",))
    ret_do = ES.ring_sector(CS, L["brg"]["out_seal"][1] / 2.0 - 2.0, L["brg"]["out_seal"][1] / 2.0 + 8.0, 200.0, 340.0,
                            -78.0 - 1.5, -78.0)
    add("drive_shaft_oil_seal_retainer", ret_do, "rig_engine", mat="steel", side="L", roles=("int_gearbox",))
    rb_pts = [(CL[0] + (L["brg"]["in_r"][1] / 2.0 + 4.0) * math.cos(math.radians(a)),
               CL[1] + (L["brg"]["in_r"][1] / 2.0 + 4.0) * math.sin(math.radians(a)), in_br[1] + 1.5) for a in (170.0, 230.0)]
    rb_pts.append((CS[0] + (L["brg"]["out_seal"][1] / 2.0 + 3.0) * math.cos(math.radians(270.0)),
                   CS[1] + (L["brg"]["out_seal"][1] / 2.0 + 3.0) * math.sin(math.radians(270.0)), -79.5))
    std("bolt_206a", "a_206a_transmission__r14", [m_at(rb_pts[0], (0, 0, 1)), m_at(rb_pts[1], (0, 0, 1)),
                                                  m_at(rb_pts[2], (0, 0, -1))], "rig_engine", roles=("int_gearbox",))

    # ------------------------------------------------------------ shift mechanism (static in neutral)
    sh = L["shift"]
    D = tuple(float(v) for v in sh["drum_c"])
    dr = float(sh["drum_r"])
    dz = sh["drum_z"]
    fks = L["forks"]
    drum = union_all([zdisc(dr, dz[0], dz[1], D), zdisc(float(sh["drum_journal_d"]) / 2.0, dz[1] - 0.5, 73.0, D),
                      zdisc(float(sh["drum_journal_d"]) / 2.0, -73.0, dz[0] + 0.5, D)])
    drum = cut_all(drum, [zring(dr - float(sh["groove_depth"]), dr + 1.0, f["zc"] - 3.3, f["zc"] + 3.3, D) for f in fks])
    # neutral detents (star) at the LH end
    add("gear_shifting_cam", drum, "rig_engine", mat="steel", roles=("int_shift", "fork_t"))
    cgz = sh["cam_gear_z"]
    cg = union_all([zdisc(float(sh["cam_gear_r"]), cgz[0], cgz[1], D)])
    cg = cut_all(cg, [zdisc(float(sh["drum_journal_d"]) / 2.0 + 0.02, cgz[0] - 1, cgz[1] + 1, D)] +
                 [zdisc(3.0, cgz[0] - 1, cgz[1] + 1, (D[0] + 15.0 * math.cos(math.radians(60 * k)),
                                                      D[1] + 15.0 * math.sin(math.radians(60 * k)))) for k in range(6)])
    add("gear_shift_cam_driven_nt", cg, "rig_engine", mat="steel", roles=("int_shift",))
    # pawls No.1 / No.2 + pins + springs inside the cam driven gear (small blocks, E)
    for k, (nm, a) in enumerate((("gear_shift_no_1_pawl", 30.0), ("gear_shift_no_2_pawl", 210.0))):
        c = (D[0] + 15.0 * math.cos(math.radians(a)), D[1] + 15.0 * math.sin(math.radians(a)))
        add(nm, zdisc(2.9, cgz[0] - 0.0 + 0.02, cgz[1] - 0.02, c), "rig_engine", mat="steel", roles=("int_shift",))
        add(f"pin_m5x8_212a_{k + 1}", zdisc(2.5, cgz[0] - 8.02, cgz[0] - 0.02, c), "rig_engine", mat="steel",
            roles=("int_shift",))
        c2 = (D[0] + 15.0 * math.cos(math.radians(a + 120)), D[1] + 15.0 * math.sin(math.radians(a + 120)))
        add(f"spring_212a_{k + 1}", zdisc(2.9, cgz[0] + 0.02, cgz[1] - 0.02, c2), "rig_engine", mat="darkSteel",
            roles=("int_shift",))
    lift_c = (D[0], D[1])
    add("gear_shift_pole_lifter", zring(float(sh["drum_journal_d"]) / 2.0 + 0.02, 12.0, cgz[0] - 2.0, cgz[0] - 0.02, lift_c),
        "rig_engine", mat="steel", roles=("int_shift",))
    guide_pts = [(D[0] - 26.0, D[1] - 6.0), (D[0] - 26.0, D[1] + 6.0), (D[0] + 26.0, D[1] + 6.0), (D[0] + 26.0, D[1] - 6.0)]
    g_z = (cgz[0] - 3.5, cgz[0] - 2.02)
    cgd = cut_all(poly(guide_pts, g_z[0], g_z[1]), [zdisc(12.5, g_z[0] - 1, g_z[1] + 1, D)])
    add("cam_guide", cgd, "rig_engine", mat="steel", roles=("int_shift",))
    std("screw_m6x12_212a", "a_212a_gear_shifting__r13",
        [m_at((D[0] + sx * 21.0, D[1], g_z[0]), (0, 0, -1)) for sx in (1, -1)], "rig_engine", side="L", roles=("int_shift",))
    st_plate = cut_all(hexagon(30.0, cgz[0] - 6.0, cgz[0] - 3.52, D), [zdisc(float(sh["drum_journal_d"]) / 2.0 + 0.02,
                                                                              cgz[0] - 7, cgz[0] - 2, D)])
    add("gear_shift_cam_stopper_plate", st_plate, "rig_engine", mat="steel", roles=("int_shift",))
    std("screw_m6x12_212a_r15", "a_212a_gear_shifting__r15",
        [m_at((D[0] + 8.0 * sx, D[1] + 4.0, cgz[0] - 6.0), (0, 0, -1)) for sx in (1, -1)], "rig_engine", side="L",
        roles=("int_shift",))
    add("pin_212a", zdisc(1.5, cgz[0] - 9.0, cgz[0] - 6.02, (D[0], D[1] - 10.0)), "rig_engine", mat="steel",
        roles=("int_shift",))
    sp_piv = tuple(float(v) for v in sh["stopper_pivot"])
    s_z = (cgz[0] - 6.0, cgz[0] - 3.52)
    stopper_tip = (D[0] + (D[0] - sp_piv[0]) * 0.0 + (sp_piv[0] - D[0]) * (15.5 / math.hypot(sp_piv[0] - D[0], sp_piv[1] - D[1])),
                   D[1] + (sp_piv[1] - D[1]) * (15.5 / math.hypot(sp_piv[0] - D[0], sp_piv[1] - D[1])))
    stp = poly(hull_circles([(sp_piv, 6.0), (stopper_tip, 3.0)], 24), s_z[0] - 3.0, s_z[0] - 0.02)
    stp = cut_all(stp, [zdisc(3.05, s_z[0] - 5, s_z[0] + 2, sp_piv)])
    add("stopper", stp, "rig_engine", mat="steel", roles=("int_shift",))
    std("bolt_hex_m6x14p6_212a", "a_212a_gear_shifting__r17", [m_at((sp_piv[0], sp_piv[1], s_z[0] - 4.5), (0, 0, -1))],
        "rig_engine", side="L", roles=("int_shift",))
    add("washer_212a", zring(3.1, 6.0, s_z[0] - 4.5, s_z[0] - 3.02, sp_piv), "rig_engine", mat="steel", roles=("int_shift",))
    add("spring_212a_r19", coil_z(4.0, 1.2, s_z[0] - 2.98, s_z[0] - 0.02, 2.0, (sp_piv[0] + 0.0, sp_piv[1] - 0.0)).cut(
        zdisc(3.05, -200, 200, sp_piv)) if False else zring(3.3, 5.5, s_z[0] - 9.0, s_z[0] - 7.0, sp_piv),
        "rig_engine", mat="darkSteel", roles=("int_shift",))
    # fork shafts (PC lengths: L95 -> forks No.1 / No.2 (output), L75 -> fork No.3 (input))
    fsd = float(sh["fork_shaft_d"])
    fa, fb = tuple(float(v) for v in sh["fork_shaft_a"]), tuple(float(v) for v in sh["fork_shaft_b"])
    la, lb = L["K"]["fork_shaft_a_len"], L["K"]["fork_shaft_b_len"]
    len95 = pv.mm(la)
    len75 = pv.mm(lb)
    zb_mid = (fks[1]["zc"] + fks[2]["zc"]) / 2.0
    zb = (zb_mid - len95 / 2.0 - 3.0, zb_mid + len95 / 2.0 - 3.0)
    za = (fks[0]["zc"] - len75 / 2.0, fks[0]["zc"] + len75 / 2.0)
    add("gear_shift_fork_shaft_212a", zdisc(fsd / 2.0, zb[0], zb[1], fb), "rig_engine", mat="steel",
        roles=("fork_shaft_a_len", "int_shift"))
    add("gear_shift_fork_shaft_212a_r5", zdisc(fsd / 2.0, za[0], za[1], fa), "rig_engine", mat="steel",
        roles=("fork_shaft_b_len", "int_shift"))
    checks["fork_shafts"] = {"L95_z": zb, "L75_z": za}
    for f in fks:
        nm = {"fork_no1": "gear_shift_no_1_fork", "fork_no2": "gear_shift_no_2_fork", "fork_no3": "gear_shift_no_3_fork"}[f["name"]]
        S = f["S"]
        rg_ = f["ring"]
        z0f, z1f = f["z"]
        boss = zring(fsd / 2.0 + 0.02, float(sh["fork_boss_r"]), f["zc"] - float(sh["fork_boss_h"]) / 2.0,
                     f["zc"] + float(sh["fork_boss_h"]) / 2.0, S)
        ring_ = ES.ring_sector(rg_["c"], rg_["r_in"], rg_["r_out"], rg_["a0"], rg_["a1"], z0f, z1f)
        mid_a = (rg_["a0"] + rg_["a1"]) / 2.0
        armp = (rg_["c"][0] + (rg_["r_out"] - 1.0) * math.cos(math.radians(mid_a)),
                rg_["c"][1] + (rg_["r_out"] - 1.0) * math.sin(math.radians(mid_a)))
        arm = ES.bar(S, armp, float(sh["fork_arm_w"]), z0f, z1f)
        pin_ = cyl((S[0], S[1], f["zc"]), (f["pin_end"][0], f["pin_end"][1], f["zc"]), float(sh["pin_d"]))
        fk = union_all([boss, ring_, arm, pin_])
        fk = cut_all(fk, [zdisc(fsd / 2.0 + 0.02, -100, 100, S), zdisc(rg_["r_in"], z0f - 1, z1f + 1, rg_["c"])])
        add(nm, fk, "rig_engine", mat="steel", roles=("fork_t", "int_shift", "int_gearbox"))
    # gearshift shaft (through the case to the LH pedal spline) + return spring + arm stopper + seal + washer + clip
    gs = tuple(float(v) for v in sh["gearshift_shaft"])
    gsz = sh["gearshift_shaft_z"]
    gsd = float(sh["gearshift_shaft_d"])
    arm_p = (D[0] + 8.0, D[1] + 16.0)
    gsa = union_all([zdisc(gsd / 2.0, gsz[0], gsz[1], gs),
                     ES.bar(gs, arm_p, 12.0, cgz[0] - 13.0, cgz[0] - 10.0)])
    add("gear_shift_shaft", gsa, "rig_engine", mat="steel", side="L", roles=("int_shift",))
    add("spring_212a_r23", coil_z(gsd / 2.0 + 3.0, 2.0, cgz[0] - 9.5, cgz[0] - 1.0, 3.0, gs), "rig_engine",
        mat="darkSteel", roles=("int_shift",))
    stop_c = (gs[0] + 22.0, gs[1] - 8.0)
    add("gear_shift_arm_stopper", zdisc(4.0, cgz[0] - 14.0, -73.0, stop_c), "rig_engine", mat="steel", modelled="full",
        roles=("int_shift",))
    add("oil_seal_10x17x5_212a", zring(gsd / 2.0 + 0.01, gsd / 2.0 + 4.5, -78.0 - 5.0, -78.0, gs), "rig_engine",
        mat="rubber", side="L", roles=("int_shift",))
    add("washer_212a_r26", zring(gsd / 2.0 + 0.01, gsd / 2.0 + 5.0, gsz[1] - 4.0, gsz[1] - 2.6, gs), "rig_engine",
        mat="steel", side="R", roles=("int_shift",))
    add("circlip_212a", zring(gsd / 2.0 - 0.8, gsd / 2.0 + 3.0, gsz[1] - 2.5, gsz[1] - 1.5, gs).cut(
        box(gs[0] - 1.5, gs[0] + 1.5, gs[1], gs[1] + 20, -200, 200)), "rig_engine", mat="steel", side="R", roles=("int_shift",))

    # ------------------------------------------------------------ oil pump (spinners), strainer, filter
    idle_c, pump_c = pu["idle_c"], pu["pump_c"]
    r_idle = -r_cl * n_pd / n_pi
    r_pump = r_cl * n_pd / n_pp
    rig_node("rig_pump_idle", "pump_idle", idle_c, roles=("int_oil_pump", "pump_ratio"),
             kin={"type": "spin", "axis": "z", "ratio": round(r_idle, 6), "why": "20T (clutch) -> 30T idle gear"})
    RIG_ORIGIN["rig_pump_idle"] = (idle_c, 0.0)
    rig_node("rig_pump", "pump", pump_c, roles=("int_oil_pump", "pump_ratio"),
             kin={"type": "spin", "axis": "z", "ratio": round(r_pump, 6),
                  "why": "30T idle -> 15T pump driven gear: crank / pump = 61/28 x 20/15 ... = SM 7-30 1.633"})
    RIG_ORIGIN["rig_pump"] = (pump_c, 0.0)
    checks["oil_pump_ratio"] = {"model": round(1.0 / r_pump, 4), "sm": pv.raw(K["pump_ratio"])}
    gzp = cl["pump_gear_z"]
    gi30 = ES.gear(n_pi, m_o, gzp[0], gzp[1], bore_r=float(pu["idle_shaft_d"]) / 2.0 + 0.02,
                   phase_deg=ang((CL[0] - idle_c[0], CL[1] - idle_c[1])) + 180.0 / n_pi, addendum=1.0, dedendum=1.25,
                   backlash=bl, x=idle_c[0], y=idle_c[1])
    add("oil_pump_drive_gear", gi30, "rig_pump_idle", mat="steel", side="R", roles=("int_oil_pump", "pump_ratio"))
    add("engine_oil_pump_drive_gear", zdisc(float(pu["idle_shaft_d"]) / 2.0, 78.0 - 8.0, gzp[1] + 2.0, idle_c),
        "rig_engine", mat="steel", side="R", roles=("int_oil_pump",),
        extra={"note": "SHAFT, ENG OIL PUMP DRIVE GEAR (catalogue 'SHIFT' = shaft): idle-gear shaft in the RH case"})
    for k, zz in enumerate((gzp[0] - 1.2, gzp[1] + 0.2)):
        add(f"circlip_170a_r9_{k + 1}", zring(float(pu["idle_shaft_d"]) / 2.0 + 0.01, 8.5, zz, zz + 1.0, idle_c),
            "rig_engine", mat="steel", side="R", roles=("int_oil_pump",))
    gp15 = ES.gear(n_pp, m_o, gzp[0], gzp[1], bore_r=float(pu["pump_shaft_d"]) / 2.0 + 0.02,
                   phase_deg=ang((idle_c[0] - pump_c[0], idle_c[1] - pump_c[1])) + 180.0 / n_pp, addendum=1.0,
                   dedendum=1.25, backlash=bl, x=pump_c[0], y=pump_c[1])
    add("engine_oil_pump_driven_nt", gp15, "rig_pump", mat="steel", side="R", roles=("int_oil_pump",))
    pbz = pu["body_z"]
    pump_body = union_all([zdisc(float(pu["body_od"]) / 2.0, pbz[0], pbz[1], pump_c)])
    pump_body = cut_all(pump_body, [zdisc(float(pu["pump_shaft_d"]) / 2.0 + 0.1, pbz[0] - 1, pbz[1] + 1, pump_c)])
    add("engine_oil_pump", pump_body, "rig_engine", mat="castAlu", side="R", roles=("int_oil_pump",))
    add("pump_shaft_170a", zdisc(float(pu["pump_shaft_d"]) / 2.0, pbz[0] + 1.0, gzp[1] + 3.0, pump_c), "rig_pump",
        mat="steel", side="R", item=None, roles=("int_oil_pump",))
    add("pin_m4x15p8_170a", cyl((pump_c[0] - 7.9, pump_c[1], gzp[0] - 2.0), (pump_c[0] + 7.9, pump_c[1], gzp[0] - 2.0), 4.0)
        .cut(zdisc(float(pu["pump_shaft_d"]) / 2.0 + 0.1, -300, 300, pump_c)) if False else
        zdisc(2.0, gzp[0] + 0.5, gzp[1] - 0.5, (pump_c[0] + float(pu["pump_shaft_d"]) / 2.0 + 2.2, pump_c[1])),
        "rig_pump", mat="steel", side="R", roles=("int_oil_pump",))
    add("shim_170a", zring(float(pu["pump_shaft_d"]) / 2.0 + 0.01, 10.0, gzp[0] - 0.55, gzp[0] - 0.05, pump_c), "rig_pump",
        mat="steel", side="R", roles=("int_oil_pump",))
    add("circlip_170a", zring(float(pu["pump_shaft_d"]) / 2.0 + 0.01, 8.5, gzp[1] + 0.2, gzp[1] + 1.2, pump_c), "rig_pump",
        mat="steel", side="R", roles=("int_oil_pump",))
    std("screw_170a", "a_170a_oil_pump__r6",
        [m_at((pump_c[0] + 24.0 * math.cos(math.radians(a)), pump_c[1] + 24.0 * math.sin(math.radians(a)), pbz[1]), (0, 0, 1))
         # angles estimated: 150 deg put a head into the 1st driven gear on the countershaft (kinematics check)
         for a in (30.0, 210.0, 300.0)], "rig_engine", side="R", roles=("int_oil_pump",))
    sx, sy = pu["strainer"]
    lx, ly, lz = pu["strainer_size"]
    strainer = cut_all(box(sx - lx / 2, sx + lx / 2, sy - ly / 2, sy + ly / 2, -lz / 2, lz / 2),
                       [box(sx - lx / 2 + 1.5, sx + lx / 2 - 1.5, sy - ly / 2 + 1.5, sy + ly / 2 + 1, -lz / 2 + 1.5, lz / 2 - 1.5)])
    add("engine_oil_strainer", strainer, "rig_engine", mat="steel", roles=("int_oil_pump",), group="cooling")
    fc = L["filter_c"]
    fz0 = float(pu["filter_z0"])
    fh = float(pu["filter_h"])
    filt = cut_all(zdisc(float(pu["filter_od"]) / 2.0, fz0, fz0 + fh, fc), [zdisc(9.0, fz0 - 1, fz0 + fh + 1, fc)])
    add("engine_oil_filter", filt, "rig_engine", mat="steel", side="R", roles=("int_oil_pump", "filter_centre"),
        group="cooling")
    # installed (compressed) height 2.5 mm: the filter cap's inner face sits ~3 mm above the element (kinematics check:
    # a 4 mm free-length coil reached 1.2 mm into the cap)
    add("spring_170a", coil_z(9.0, 1.6, fz0 + fh + 0.2, fz0 + fh + 0.2 + 2.5, 1.5, fc), "rig_engine", mat="darkSteel",
        side="R", roles=("int_oil_pump",), group="cooling")

    # ------------------------------------------------------------ starter drive (LH, static while running)
    idle_s, lim_c, pin_c2 = st["idle_c"], st["limiter_c"], st["pinion_c"]
    ip = st["idle_planes"]
    lp = st["limiter_planes"]
    g18 = ES.gear(T["n18"], m1, ip["a"][0], ip["a"][1], bore_r=5.02, phase_deg=ang((-idle_s[0], -idle_s[1])) + 180.0 / T["n18"],
                  addendum=1.0, dedendum=1.25, backlash=bl, x=idle_s[0], y=idle_s[1])
    g44 = ES.gear(T["n44"], m2, ip["b"][0], ip["b"][1], bore_r=5.02,
                  phase_deg=ang((lim_c[0] - idle_s[0], lim_c[1] - idle_s[1])), addendum=1.0, dedendum=1.25, backlash=bl,
                  x=idle_s[0], y=idle_s[1])
    add("starter_idle_no_2_nt", union_all([g18, g44, zring(5.02, 9.0, ip["a"][1] - 0.5, ip["b"][0] + 0.5, idle_s)]),
        "rig_engine", mat="steel", side="L", group="drivetrain", roles=("int_starter", "starter_teeth"),
        extra={"teeth": [T["n18"], T["n44"]]})
    add("starter_idle_shaft_122a", zdisc(5.0, ip["a"][0] - 4.0, ip["b"][1] + 2.0, idle_s), "rig_engine", mat="steel",
        side="L", item=None, roles=("int_starter",), group="drivetrain")
    g12 = ES.gear(T["n12"], m2, lp["b"][0], lp["b"][1], bore_r=5.02,
                  phase_deg=ang((idle_s[0] - lim_c[0], idle_s[1] - lim_c[1])) + 180.0 / T["n12"], addendum=1.0, dedendum=1.25,
                  backlash=bl, x=lim_c[0], y=lim_c[1])
    g50 = ES.gear(T["n50"], m3, lp["c"][0], lp["c"][1], bore_r=5.02,
                  phase_deg=ang((pin_c2[0] - lim_c[0], pin_c2[1] - lim_c[1])), addendum=1.0, dedendum=1.25, backlash=bl,
                  x=lim_c[0], y=lim_c[1])
    add("starter_idle_gear_limiter", union_all([g12, g50, zring(5.02, 8.0, lp["c"][1] - 0.5, lp["b"][0] + 0.5, lim_c)]),
        "rig_engine", mat="steel", side="L", group="drivetrain", roles=("int_starter",),
        extra={"teeth": [T["n12"], T["n50"]], "note": "LIMITER ASSY,STARTER IDLE GEAR (torque limiter): teeth E"})
    add("pin_09202_12002_122a", zdisc(5.0, lp["c"][0] - 4.0, lp["b"][1] + 2.0, lim_c), "rig_engine", mat="steel", side="L",
        roles=("int_starter",))
    for k, (cc_, zz) in enumerate(((lim_c, lp["c"][0] - 2.6), (lim_c, lp["b"][1] + 0.1))):
        add(f"limiter_gear_shaft_bush_{k + 1}", zring(5.01, 6.5, zz, zz + 2.5, cc_), "rig_engine", mat="brass", side="L",
            roles=("int_starter",))
    for k, zz in enumerate((ip["a"][0] - 1.6, ip["b"][1] + 0.1)):
        add(f"washer_122a_{k + 1}", zring(5.01, 9.0, zz, zz + 1.5, idle_s), "rig_engine", mat="steel", side="L",
            roles=("int_starter",))

    # ------------------------------------------------------------ generator stator (303A ref 1) on the magneto cover
    # stator (on the magneto cover, inside the rotor cup): a ring outside the starter-clutch bolt heads (they sit
    # on the rotor floor, magnet side), 0.5 mm short of the rotor floor; the 3 stator bolts (303A ref 5, hex, head
    # +z) in counterbores of the ring, shanks out into the magneto cover (tip inside its outer face)
    sc_head_r = float(sc_bolt_d.get("dc", sc_bolt_d.get("s", 12.0) * 1.4)) / 2.0
    st_rin = sc_bolt_r + sc_head_r + 0.75
    st_rout = rotor_r - 11.2
    stz = (rot[0] + 1.5, back_z[0] - 0.5)
    st_spec = cfg["std"]["a_303a_magneto__r5"][0]
    st_d = SP.resolve(dict(st_spec))["dims"]
    k_st = float(st_d.get("k", 4.0))
    hd_st = float(st_d.get("e", st_d.get("s", 10.0) * 1.155)) + 1.0
    st_br = (st_rin + st_rout) / 2.0
    st_bolt_pts = [(st_br * math.cos(math.radians(90 + 120 * k)), st_br * math.sin(math.radians(90 + 120 * k)))
                   for k in range(3)]
    stator = zring(st_rin, st_rin + 4.0, stz[0], stz[1])
    poles = [bd.Rot(0, 0, 360.0 / 18 * k + 10.0) * box(st_rin + 2.0, st_rout, -3.0, 3.0, stz[0], stz[1])
             for k in range(18)]
    stator = union_all([stator, zring(st_rin, st_rout, stz[1] - 6.0, stz[1])] + poles)
    stator = cut_all(stator, [zdisc(hd_st / 2.0, stz[1] - k_st - 0.3, stz[1] + 1.0, p) for p in st_bolt_pts] +
                     [zdisc(3.3, stz[0] - 1.0, stz[1], p) for p in st_bolt_pts])
    add("stator", stator, "rig_engine", mat="copperWinding", side="L", group="electrical", roles=("int_starter", "int_zstack"))
    std("bolt_303a_r5", "a_303a_magneto__r5",
        [m_at((p[0], p[1], stz[1] - k_st - 0.2), (0, 0, 1)) for p in st_bolt_pts],
        "rig_engine", side="L", group="electrical", roles=("int_starter",))
    notes["stator"] = {"ringR": [round(st_rin, 2), round(st_rout, 2)], "z": [round(stz[0], 2), round(stz[1], 2)],
                       "boltR": round(st_br, 2), "boltTipZ": round(stz[1] - k_st - 0.2 - float(st_spec["L"]), 2)}
    clamp_c = (rotor_r + 6.0, 0.0)
    add("magneto_lead_clamp", box(clamp_c[0] - 4.0, clamp_c[0] + 4.0, -12.0, 12.0, rot[0] - 1.5, rot[0] + 0.0), "rig_engine",
        mat="steel", side="L", group="electrical", roles=("int_starter",))
    std("bolt_303a", "a_303a_magneto__r3", [m_at((clamp_c[0], sy_, rot[0] + 0.0), (0, 0, 1)) for sy_ in (-8.0, 8.0)],
        "rig_engine", side="L", group="electrical", roles=("int_starter",))

    # ------------------------------------------------------------ crankcase small internals (108A / 103A / 107A)
    # jets (position estimates +-5): outside the con-rod big-end sweep (crank pin r 41 + big-end eye r 31 = 72) and
    # the crank webs (r 68); the first guesses (r 72 / cylinder w -40 s 40) were hit by the rod (kinematics check)
    add("oil_gallery_jet", zdisc(3.0, -6.0, 6.0, (-50.0, -72.0)), "rig_engine", mat="brass", item="a_108a_crankcase__r5",
        roles=("int_oil_pump",))
    jet_p = c2l(-56.0, 84.0)                           # below the bore (r 50), aimed at the piston underside
    add("piston_cooling_jet", union_all([zdisc(4.0, -4.0, 4.0, jet_p)]), "rig_engine", mat="brass",
        item="a_108a_crankcase__r6", roles=("int_oil_pump",))

    # ------------------------------------------------------------ kinematics record for pose() / the check
    eng = {
        "crankCenter": [0.0, 0.0, 0.0], "cylinderAxis": [round(AX[0], 9), round(AX[1], 9), 0.0],
        "stroke": round(2.0 * R / 1000.0, 6), "rodLength": round(rod / 1000.0, 6),
        "valveLiftIn": round(tim["liftMax"]["in"] / 1000.0, 6), "valveLiftEx": round(tim["liftMax"]["ex"] / 1000.0, 6),
        "ivo": tim["ivo"], "ivc": tim["ivc"], "evo": tim["evo"], "evc": tim["evc"],
        "units": "metres / crank degrees in ENGINE-group space (origin = crank centre); 0 deg = firing TDC",
        "liftCurve": "lift(theta) = lmax sin(pi x)^1.5, x = (theta - open) / (close - open) (BikeModel._poseEngine)",
        "timingSource": "params engine.timing.* (estimated +-10 deg: IVO 5 BTDC, IVC 45 ABDC, EVO 45 BBDC, EVC 5 ATDC)",
        "valves": valve_axes, "tappetClearanceMm": tim["clearance"], "rampDeg": tim["ramp"],
        "camRatio": -0.5, "crankSense": -1,
    }
    rig["rig_engine"]["engineParams"] = eng
    checks["unionFallbacks"] = list(UNION_FALLBACKS)
    man_path, man = B.write({
        "rig": rig, "checks": checks, "notes": notes,
        "layout": {"tiltDeg": tilt, "crank": CR, "camXY": cam_xy, "camS": L["cam_s"], "clutch": CL, "countershaft": CS,
                   "balancer": bc, "pinTdc": P, "valves": valve_axes, "deck": L["deck"],
                   "pistonCrownTdcS": pst["crown_s_tdc"], "rockers": {k: {"pivot_l": c2l(*L["rockers"][k]["pivot"]),
                                                                          "pad0_l": c2l(*L["rockers"][k]["pad0"]),
                                                                          "padR": L["rockers"][k]["pad_r"],
                                                                          "sense": L["rockers"][k]["sense"],
                                                                          "ratio": L["rockers"][k]["ratio"]}
                                                                      for k in ("in", "ex")},
                   "timing": tim, "cams": {k: {kk: L["cams"][k][kk] for kk in ("base_r", "lift", "height", "nose_l_deg",
                                                                                 "open", "close", "peak")}
                                           for k in ("in", "ex")}},
        "keepouts": EL.keepouts(L) + extra_ko,
        "notModelled": cfg.get("notModelled", {}), "aliases": cfg.get("aliases", {}),
        "glb": f"public/models/{cfg['bike']}_engine_internals.glb",
    })
    return man_path, man, L
