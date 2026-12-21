"""Intake + fuel package (MODELING-PLAN 5.2 step 10): carburettor (CV, envelope + visible fittings: diaphragm cover,
float bowl, throttle drum + cable bracket, starter plunger holder + cap, throttle-stop adjuster, pilot / drain
screws, TPS), intake boot (cleaner outlet tube), air-cleaner box with cap, element + holder, inlet tube (snorkel),
drain plug, mount bolts, clamps; fuel cock under the tank.

A bike script (cad/dr650se/intake.py) supplies cfg: keys, nodes, items, mat, explode, std_override and
engineManifest (the intake pipe's carb end and axis).  Dimensions come from the parameter tables through the role
map; literals are construction values (wall offsets, fillets, fitting proportions) noted in place.  World app mm.
"""
from __future__ import annotations

import math

import build123d as bd

from . import engine_cylinder as ECY
from . import engine_parts as EP
from . import exhaust_route as ER
from . import route_solids as RS
from .pkg_build import Pkg, unit
from .route_solids import axis_frame


def _add(a, b, s=1.0):
    return [a[i] + s * b[i] for i in range(3)]


def _cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def lbox(M, x0, x1, y0, y1, z0, z1):
    """Box in the local frame M (rigid 4x4, mm) -> world solid."""
    return ECY.box(x0, x1, y0, y1, z0, z1).moved(RS.bd_loc(M))


def lcyl(M, p0, p1, d):
    return ECY.cyl(tuple(p0), tuple(p1), d).moved(RS.bd_loc(M))


def mapp(M, p):
    return [sum(M[i][k] * p[k] for k in range(3)) + M[i][3] for i in range(3)]


def mdir(M, v):
    return unit([sum(M[i][k] * v[k] for k in range(3)) for i in range(3)])


def rbox(x0, x1, y0, y1, z0, z1, r):
    b = ECY.box(x0, x1, y0, y1, z0, z1)
    try:
        return bd.fillet(b.edges(), r)
    except Exception:
        return b


def build(cfg, out_dir):
    P = Pkg(cfg, out_dir)
    pv, K, N, MAT, I = P.pv, cfg["keys"], cfg["nodes"], cfg["mat"], cfg["items"]
    checks, layout = {}, {}
    ip = cfg["intakePipe"]                       # {"carbEnd": [x, y, z], "dir": unit (head -> carb)}
    # ============================================================ carburettor (130A ref 1)
    with pv.part(N["carb"]):
        cb = pv.raw(K["carb"])
        pv.mm(K["carb_bore"])
        pv.raw(K["carb_type"])
        pv.raw(K["carb_env"])
        pv.raw(K["carb_pos"])
    bore = pv.mm(K["carb_bore"])
    u = unit(ip["dir"])                          # local +z: along the bore, engine -> air side
    up = unit(_add([0.0, 1.0, 0.0], u, -u[1]))
    M = axis_frame(ip["carbEnd"], up, u)          # local x = up, y = x(z) -> lateral, z = rearward along the bore
    ly = [M[i][1] for i in range(3)]
    side = 1.0 if ly[2] > 0 else -1.0            # local y sign of app +z (right)
    L = float(cb["length"])
    bl, bw, bh = cb["body"]                      # along, across, around
    s0, s1 = (L - bl) / 2.0, (L + bl) / 2.0
    body = lbox(M, -bh / 2, bh / 2, -bw / 2, bw / 2, s0, s1)
    out = cb["outlet"]
    inl = cb["inlet"]
    # outlet spigot butts on the intake pipe's carb end (s = 0): the holder's socket is not modelled and the
    # estimated spigot OD 50 does not fit the pipe bore 40 (engine package), dr-m2-fixes FR3 2.5 mm
    parts = [body, lcyl(M, (0, 0, 0.0), (0, 0, s0 + 1), float(out["od"])),
             lcyl(M, (0, 0, s1 - 1), (0, 0, L), float(inl["od"]) - 6.0),
             lcyl(M, (0, 0, L - float(inl["len"])), (0, 0, L), float(inl["od"]))]
    top = cb["top"]
    zc_top = s0 + bl * 0.55
    parts.append(lcyl(M, (bh / 2 - 0.5, 0, zc_top), (bh / 2 + 6, 0, zc_top), float(top["od"]) - 4.0))    # chamber seat
    bowl = cb["bowl"]
    parts.append(lbox(M, -bh / 2 - float(bowl[2]), -bh / 2 + 0.5, -float(bowl[1]) / 2, float(bowl[1]) / 2,
                      zc_top - float(bowl[0]) / 2, zc_top + float(bowl[0]) / 2))
    drum = cb["drum"]
    s_thr = s0 + 12.0                            # throttle shaft: engine side of the slide (CV carb), E
    yl = -side                                   # app left (-z) in local y
    parts.append(lcyl(M, (0, yl * bw / 2 - yl, s_thr), (0, yl * (bw / 2 + float(drum["len"])), s_thr), float(drum["od"])))
    parts.append(lbox(M, 8, 30, *sorted((yl * (bw / 2 + 2), yl * (bw / 2 + 14))), s_thr - 4, s_thr + 30))     # cable bracket
    fi = cb["fuel_inlet"]
    parts.append(lcyl(M, (-bh / 2 - 12, yl * 10, zc_top + bowl[0] / 2 - 1), (-bh / 2 - 12, yl * 10, zc_top + bowl[0] / 2 + fi["len"]), fi["od"]))
    bore_cut = lcyl(M, (0, 0, -1.0), (0, 0, L + 1), bore)
    carb = ECY.cut_all(ECY.union_all(parts), [bore_cut])
    P.design(N["carb"], carb, M, material=MAT["carb"], side="C",
             extra={"bodyLengthMm": L, "boreMm": bore, "type": "CV (constant velocity)"})
    layout["carb"] = {"outlet": ip["carbEnd"], "axis": u, "inletEnd": mapp(M, (0, 0, L))}
    # diaphragm cover (ref 5) + 2 screws (ref 36, 6x14: cover / cable-bracket screws, E)
    # screws on two ears of the flange, their heads (M6 pan, r ~5) clear of the dome wall (dr-m2-fixes: the
    # heads sat half inside the dome, FR3 4.5 mm); the shanks are drilled into the ears / carb body (Pkg.hw)
    r_scr = float(top["od"]) / 2 + 6.0
    fl_t = float(top["flange"])
    cover = lcyl(M, (bh / 2 + 6, 0, zc_top), (bh / 2 + 6 + float(top["h"]) - 6, 0, zc_top), float(top["od"]))
    fl_parts = [cover, lcyl(M, (bh / 2 + 6, 0, zc_top), (bh / 2 + 6 + fl_t, 0, zc_top), float(top["od"]) + 6)]
    scr = []
    for a in (45.0, 225.0):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        fl_parts.append(lcyl(M, (bh / 2 + 6, r_scr * sa, zc_top + r_scr * ca), (bh / 2 + 6 + fl_t, r_scr * sa, zc_top + r_scr * ca), 14.0))
        p = (bh / 2 + 6 + fl_t, r_scr * sa, zc_top + r_scr * ca)
        scr.append((mapp(M, p), mdir(M, (-1, 0, 0))))
    cover = ECY.union_all(fl_parts)
    P.design(N["cover"], cover, M, material=MAT["carb"], side="C")
    P.hw(N["cover_screws"], I[N["cover_screws"]], scr, material=MAT["bolt"], side="C")
    # starter plunger holder (ref 9) + cap (ref 10): left side, above the bowl
    hz = s0 + bl * 0.8
    hold = lcyl(M, (-12, yl * (bw / 2 - 0.5), hz), (-12, yl * (bw / 2 + 14), hz), 16.0)
    P.design(N["holder"], hold, M, material=MAT["fitting"], side="L")
    cap = lcyl(M, (-12, yl * (bw / 2 + 14), hz), (-12, yl * (bw / 2 + 24), hz), 18.0)
    P.design(N["choke_cap"], cap, M, material=MAT["rubber"], side="L")
    # throttle-stop adjuster (ref 31): knob on a stem, left side below the drum
    adj = ECY.union_all([lcyl(M, (-22, yl * (bw / 2 - 0.5), s_thr + 6), (-22, yl * (bw / 2 + 26), s_thr + 6), 5.0),
                         lcyl(M, (-22, yl * (bw / 2 + 26), s_thr + 6), (-22, yl * (bw / 2 + 38), s_thr + 6), 12.0)])
    P.design(N["adjuster"], adj, M, material=MAT["rubber"], side="L")
    # drain screw (ref 24) on the bowl bottom, pilot screw (ref 29) on the bowl front face (engine side)
    zb = -bh / 2 - float(bowl[2])
    P.design(N["drain"], lcyl(M, (zb + 0.5, yl * 18, zc_top + 12), (zb - 7, yl * 18, zc_top + 12), 10.0), M,
             material=MAT["fitting"], side="C")
    P.design(N["pilot"], lcyl(M, (zb + 10, 0, zc_top - float(bowl[0]) / 2 + 0.5), (zb + 10, 0, zc_top - float(bowl[0]) / 2 - 8), 7.0),
             M, material=MAT["fitting"], side="C")
    # TPS (ref 40) on the right end of the throttle shaft + 2 screws (ref 41)
    yr = side
    tps = lbox(M, -16, 16, *sorted((yr * (bw / 2 - 0.5), yr * (bw / 2 + 16))), s_thr - 16, s_thr + 16)
    tps = ECY.union_all([tps, lbox(M, -26, -14, *sorted((yr * (bw / 2 + 4), yr * (bw / 2 + 14))), s_thr - 6, s_thr + 6)])   # connector
    P.design(N["tps"], tps, M, material=MAT["tps"], side="R", modelled="simplified")
    ts = [(mapp(M, (11, yr * (bw / 2 + 16), s_thr + sg * 11)), mdir(M, (0, -yr, 0))) for sg in (-1, 1)]
    P.hw(N["tps_screws"], I[N["tps_screws"]], ts, material=MAT["bolt"], side="R")

    # ============================================================ intake boot (155A ref 15) + clamps (8, 9)
    with pv.part(N["boot"]):
        bt = pv.raw(K["boot"])
    inlet_end = mapp(M, (0, 0, L))
    # the cuff starts 0.5 mm past everything the carb carries over the inlet spigot (body block, float bowl,
    # diaphragm-chamber seat; dr-m2-fixes: the sleeve ran 4 mm into the body / bowl ends, FR3)
    s_cuff = max(s1, zc_top + float(bowl[0]) / 2.0, L - float(inl["len"])) + 0.5
    cuff = L - s_cuff
    c0 = mapp(M, (0, 0, L - cuff))
    corners = [c0] + bt["corners"][1:]
    R_b = ER.route(corners, [float(r) for r in bt["radii"]])
    tube = RS.tube(R_b, float(bt["od"]), float(bt["od"]) - 2 * float(bt["wall"]))
    od_c = float(bt["od_carb"])
    sleeve = lcyl(M, (0, 0, L - cuff), (0, 0, L + 14), od_c)
    sleeve = sleeve - lcyl(M, (0, 0, L - cuff - 1), (0, 0, L + 15), float(inl["od"]))
    # (from 4 mm before the cuff: the route's first run is ~3 deg off the carb axis, so the tube's start disc
    # dips up to ~1.5 mm toward the carb)
    boot = ECY.union_all([sleeve, tube]) - lcyl(M, (0, 0, L - cuff - 4), (0, 0, L - 0.3), float(inl["od"]))
    boot = ECY.cut_all(boot, [lcyl(M, (0, 0, L - 2), (0, 0, L + 16), float(bt["od"]) - 2 * float(bt["wall"]))])
    Mb = axis_frame(c0, [0, 1, 0], u)
    P.design(N["boot"], boot, Mb, material=MAT["rubber"], side="C",
             extra={"routeLengthMm": round(R_b["length"], 1)})
    cl = EP.band_clamp(id_=od_c, w=9.0, t=1.0, lug=10.0, lug_inset=0.0)
    # band from 1 mm into the cuff and past the diaphragm-chamber seat (r (top.od - 4) / 2 about zc_top, it reaches
    # down to the band radius), screw lug to the right (app +z): up, it ran into the diaphragm cover
    s_cl = max(L - cuff + 1.0, zc_top + (float(top["od"]) - 4.0) / 2.0 + 0.5)
    checks["carb_clamp_s_mm"] = round(s_cl, 1)
    Mc = axis_frame(mapp(M, (0, 0, s_cl)), [0, 0, 1], u)
    P.design(N["clamp_carb"], cl.moved(RS.bd_loc(Mc)), Mc, material=MAT["clamp"], side="C")

    # ============================================================ air-cleaner box (155A ref 1) + cap, element, ...
    with pv.part(N["box"]):
        ab = pv.raw(K["airbox"])
        pv.raw(K["airbox_x"])
    (x0, x1), (y0, y1), (z0, z1) = ab["box"]
    w, f = float(ab["wall"]), float(ab["fillet"])
    shell = rbox(x0, x1, y0, y1, z0, z1, f) - rbox(x0 + w, x1 - w, y0 + w, y1 - w, z0 + w, z1 - w, max(1.0, f - w))
    th = ab["throat"]
    pe = corners[-1]
    td = unit([corners[-1][i] - corners[-2][i] for i in range(3)])          # boot arrives along td (into the box)
    # the boot's last run meets the box face at an angle (cos = |td.x|): the wall is cut by the boot's outer
    # envelope (it would otherwise pass through the wall, FR3 1.5 mm) and the box clamp sits far enough out that
    # its ring + lug clear the face; the throat spigot runs out under the clamp (dr-m2-fixes)
    cos_f = max(0.2, abs(td[0]))
    tan_f = math.sqrt(max(0.0, 1.0 - cos_f * cos_f)) / cos_f
    d_cl = 9.0 + (float(bt["od"]) / 2.0 + 10.0) * tan_f + 1.0                  # clamp band start, out from pe
    t_len = max(float(th["len"]), d_cl + 2.0)
    checks["airbox_clamp_offset_mm"] = round(d_cl, 1)
    checks["airbox_throat_len_mm"] = round(t_len, 1)
    t_in = _add(pe, td, 8.0)                                                 # throat starts inside the box wall
    t_out = _add(pe, td, -t_len)
    throat = ECY.cyl(tuple(t_in), tuple(t_out), float(th["od"]))
    shell = shell - ECY.cyl(tuple(pe), tuple(_add(pe, td, -40.0)), float(bt["od"]))
    shell = ECY.union_all([shell, throat])
    sn = ab["snorkel"]
    bx, by_, bz = sn["base"]
    sw_, sd = sn["size"]
    tl = math.radians(float(sn["tilt"]))
    # snorkel opening in the box top
    hole = ECY.box(bx - sw_ / 2 + 3, bx + sw_ / 2 - 3, y1 - w - 2, y1 + 2, bz - sd / 2 + 3, bz + sd / 2 - 3)
    cp = ab["cap"]
    cw, chh = cp["size"]
    cap_hole = ECY.box(cp["c"][0] - cw / 2 + 12, cp["c"][0] + cw / 2 - 12, cp["c"][1] - chh / 2 + 12,
                       cp["c"][1] + chh / 2 - 12, z0 - 1, z0 + w + 1)
    dr = ab["drain"]
    shell = ECY.union_all([shell, ECY.cyl((dr[0], y0 + 1, dr[2]), (dr[0], y0 - 6, dr[2]), 16.0)])
    # snorkel = TUBE,INLET (ref 14): oblong tube on the top, tilted forward; the box top is cut by its outer
    # section so the rubber sits in its opening (FR3 1.2 mm when it overlapped the wall)
    d = [math.sin(tl), math.cos(tl), 0.0]
    sec = RS.ellipse_face(sd / 2, sw_ / 2, bd.Plane(origin=(bx, y1 - w, bz), x_dir=(0, 0, 1), z_dir=tuple(d)))
    sno_out = bd.extrude(sec, amount=float(sn["h"]) + w)
    shell = ECY.cut_all(shell, [hole, cap_hole, sno_out, ECY.cyl(tuple(t_in), tuple(_add(t_out, td, -2)), float(th["od"]) - 5),
                                ECY.cyl((dr[0], y0 + 3, dr[2]), (dr[0], y0 - 8, dr[2]), 10.0)])
    Mbox = axis_frame([0.5 * (x0 + x1), 0.5 * (y0 + y1), 0.5 * (z0 + z1)], [1, 0, 0], [0, 0, 1])
    P.design(N["box"], shell, Mbox, material=MAT["box"], side="L",
             extra={"boxMm": ab["box"], "volumeL": round((x1 - x0) * (y1 - y0) * (z1 - z0) / 1e6, 1)})
    M_cb = axis_frame(_add(pe, td, -d_cl), [0, 1, 0], td)
    P.design(N["clamp_box"], EP.band_clamp(id_=float(bt["od"]), w=9.0, t=1.0, lug=10.0, lug_inset=0.0)
             .moved(RS.bd_loc(M_cb)), M_cb, material=MAT["clamp"], side="L")
    # cap (ref 6) on the outer (-z) face, 4 screws (ref 7)
    t = float(cp["t"])
    capp = rbox(cp["c"][0] - cw / 2, cp["c"][0] + cw / 2, cp["c"][1] - chh / 2, cp["c"][1] + chh / 2, z0 - t, z0,
                min(float(cp["r"]), t * 0.45))
    P.design(N["cap"], capp, Mbox, material=MAT["box"], side="L")
    cs = [((cp["c"][0] + sx * (cw / 2 - 7), cp["c"][1] + sy * (chh / 2 - 7), z0 - t), (0.0, 0.0, 1.0))
          for sx in (-1, 1) for sy in (-1, 1)]
    P.hw(N["cap_screws"], I[N["cap_screws"]], cs, material=MAT["bolt"], side="L")
    # element (ref 2) on its holder (ref 3): foam block behind the cap opening
    ex0, ex1 = cp["c"][0] - cw / 2 + 16, cp["c"][0] + cw / 2 - 16
    ey0, ey1 = cp["c"][1] - chh / 2 + 16, cp["c"][1] + chh / 2 - 16
    hz0, hz1 = z0 + w + 0.5, z1 - w - 4.0
    holder = ECY.box(ex0, ex1, ey0, ey1, hz0 + 4, hz1) - ECY.box(ex0 + 6, ex1 - 6, ey0 + 6, ey1 - 6, hz0, hz1 + 1)
    holder = ECY.union_all([holder, ECY.box(ex0 + 6, ex1 - 6, 0.5 * (ey0 + ey1) - 2, 0.5 * (ey0 + ey1) + 2, hz0 + 4, hz1)])
    P.design(N["holder_f"], holder, Mbox, material=MAT["holder"], side="L")
    elem = ECY.box(ex0 - 4, ex1 + 4, ey0 - 4, ey1 + 4, hz0, hz0 + 3.5)
    P.design(N["element"], elem, Mbox, material=MAT["foam"], side="L", modelled="simplified")
    # snorkel = TUBE,INLET (ref 14): oblong tube on the top, tilted forward
    sno = sno_out - bd.extrude(RS.ellipse_face(sd / 2 - 2.5, sw_ / 2 - 2.5, bd.Plane(origin=(bx - d[0], y1 - w - 1, bz), x_dir=(0, 0, 1), z_dir=tuple(d))),
                           amount=float(sn["h"]) + w + 4)
    sno = sno - rbox(x0 + w, x1 - w, y0 + w, y1 - w, z0 + w, z1 - w, max(1.0, f - w))
    P.design(N["snorkel"], sno, Mbox, material=MAT["rubber"], side="L")
    # drain plug (ref 16): rubber plug in the drain spigot
    # plug body under the spigot end (y0 - 6), nub in the drain hole (OD 9.6 in 10; was 1 mm into the spigot)
    P.design(N["drain_plug"], ECY.union_all([ECY.cyl((dr[0], y0 - 6, dr[2]), (dr[0], y0 - 30, dr[2]), 13.0),
                                             ECY.cyl((dr[0], y0 - 5.9, dr[2]), (dr[0], y0 + 1.0, dr[2]), 9.6)]), Mbox,
             material=MAT["rubber"], side="L")
    bseats = [(tuple(b["p"]), tuple(-c for c in b["axis"])) if b["axis"][0] else (tuple(b["p"]), tuple(b["axis"]))
              for b in ab["bolts"]]
    P.hw(N["box_bolts"], I[N["box_bolts"]], [(list(p), list(v)) for p, v in bseats], material=MAT["bolt"], side="L")
    layout["airbox"] = {"box": ab["box"], "throat": pe}

    # ============================================================ fuel cock (421A ref 1) + bolts (3)
    with pv.part(N["cock"]):
        fc = pv.raw(K["cock"])
        pv.raw(K["cock_hose"])
    fx, fy, fz = fc["flange"]
    bl_, bw_, bh_ = fc["body"]
    cock = ECY.union_all([
        ECY.box(fx - float(fc["bolt_dx"]) - 9, fx + float(fc["bolt_dx"]) + 9, fy - 3, fy, fz - 11, fz + 11),   # flange plate
        rbox(fx - bl_ / 2, fx + bl_ / 2, fy - 3 - bh_, fy - 2.5, fz - bw_ / 2, fz + bw_ / 2, 3.0),
        ECY.cyl((fx, fy - 3 - bh_ / 2, fz - bw_ / 2 + 1), (fx, fy - 3 - bh_ / 2, fz - bw_ / 2 - 6), 22.0),   # lever boss
        ECY.box(fx - 4, fx + 4, fy - 3 - bh_ / 2 - 18, fy - 3 - bh_ / 2 + 18, fz - bw_ / 2 - 12, fz - bw_ / 2 - 6),
        ECY.cyl((fx, fy - 3, fz), (fx, fy + 10, fz), 14.0)])                                         # strainer stem stub
    o = fc["outlet"]
    od_ = unit(o["dir"])
    ob = (fx + 6, fy - 3 - bh_ + 2, fz)
    cock = ECY.union_all([cock, ECY.cyl(ob, tuple(_add(list(ob), od_, float(o["len"]))), float(o["od"]))])
    cock = cock - ECY.cyl(ob, tuple(_add(list(ob), od_, float(o["len"]) + 1)), float(o["od"]) - 3.0)
    P.design(N["cock"], cock, axis_frame([fx, fy, fz], [1, 0, 0], [0, 1, 0]), material=MAT["cock"], side="L")
    P.hw(N["cock_bolts"], I[N["cock_bolts"]], [((fx + sg * float(fc["bolt_dx"]), fy - 3, fz), (0.0, 1.0, 0.0))
                                                for sg in (-1, 1)], material=MAT["bolt"], side="L")
    layout["fuelCock"] = {"flange": fc["flange"], "outletEnd": list(_add(list(ob), od_, float(o["len"])))}
    checks["boot_length_mm"] = round(R_b["length"], 1)
    return P.finish({"checks": checks, "layout": layout, "overlayAxles": cfg.get("overlayAxles"),
                     "review": {"centreMm": [560.0, 720.0, -30.0], "mmPerPx": 0.7, "name": "intake"}})
