"""Electrical package placement (MODELING-PLAN step 13): FIG.310A battery, 312A starter relay / ignition coil / plug
caps / CDI / regulator, 330A speedometer + meter bracket + pilot box, 333A headlamp, 334A turn signals, 339A tail /
license lamp, 350A lock set, steering lock, fuse box, switches, relays, horn + the wiring-harness trunk as a runtime
node with named waypoints (extras.waypoints) for the cables agent.

Steer-mounted parts (headlamp, front signals, side reflectors, meter group) are children of rig_steer (the BikeModel
steer rig, tilted by package_assemble from axis_dir); they are designed in world app mm (the rig's design frame is
translation-only).  Everything else hangs from the root (frame-fixed).  Mount surfaces come from probes of the built
chassis (geom.elec.mount.*); welded frame tabs the frame package does not build are frame_tab_* nodes.

A bike script (cad/dr650se/electrical.py) supplies cfg: keys / nodes / items / mat / explode / std_override and
plugs (spark-plug seats + axes from the engine manifest).  World app mm.
"""
from __future__ import annotations

import math

import build123d as bd

from . import elec_parts as EP
from . import engine_cylinder as ECY
from . import route_solids as RS
from .pkg_build import Pkg, unit
from .route_solids import axis_frame
from .front_wheel_build import m_t


def add(a, b, s=1.0):
    return [a[i] + s * b[i] for i in range(3)]


def cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def mv(shape, M):
    return shape.moved(RS.bd_loc(M))


def mp(M, p):
    return [sum(M[i][k] * p[k] for k in range(3)) + M[i][3] for i in range(3)]


def md(M, v):
    return unit([sum(M[i][k] * v[k] for k in range(3)) for i in range(3)])


def build(cfg, out_dir):
    P = Pkg(cfg, out_dir)
    pv, K, N, MAT, I = P.pv, cfg["keys"], cfg["nodes"], cfg["mat"], cfg["items"]
    layout, checks = {}, {}

    def raw(key):
        return pv.raw(K.get(key, key))

    def empty(node, Mw, parent=None, extra=None, item=None):
        P.world[node] = Mw
        P.B.empty(node, parent=parent, matrix=P._rel(Mw, parent), item=item if item is not None else I.get(node),
                  explode=P.ex(node), extra=extra, side="C")

    # ================================================================ rig: steer (shared with fork_steering)
    with pv.part("rig_steer"):
        Os = [pv.mm(K["steer_origin"], i) for i in range(3)]
        ax = [float(c) for c in pv.raw(K["steer_axis"])]
    P.rig_node("rig_steer", "steer", Os, prov_keys=(K["steer_origin"], K["steer_axis"]),
               note="origin on the steering axis (chassis.head.bottom); local +Y = steering axis (BikeModel contract)")
    P.rig["rig_steer"]["axis_dir"] = ax
    a = unit([ax[0], ax[1], 0.0])
    nf = [a[1], -a[0], 0.0]                                  # forward normal of the axis (x_sf)
    if nf[0] < 0:
        nf = [-c for c in nf]
    MSF = [[nf[0], a[0], 0.0, Os[0]], [nf[1], a[1], 0.0, Os[1]], [0.0, 0.0, 1.0, Os[2]], [0, 0, 0, 1.0]]
    ST = "rig_steer"

    # ================================================================ 333A headlamp (steer)
    with pv.part(N["hl_housing"]):
        hl = raw("headlamp")
        ear = raw("ear")
        pv.raw(K["light_pos"])
        pv.raw(K["hl_bulb"])
    hx, hy = ear["hole"]
    z_in, z_out = float(ear["z_in"]), float(ear["z_out"])
    cy = float(hl["centre_y"])
    hs = hl["housing"]
    M_hl = m_t(0.5 * (hs["x0"] + hs["x1"]), cy, 0.0)
    empty(N["hl_assy"], M_hl, parent=ST, extra={"note": "HEADLAMP ASSY 35100-12ED0: parent of housing, unit, lens, "
                                                         "mounting hardware"})
    housing = EP.headlamp_housing(hs["x0"], hs["x1"], hs["rear_wh"], hs["front_wh"], hs["wall"]).moved(bd.Location((0, cy, 0)))
    lug = hl["lug"]
    tb = cfg["turn_bracket_t"]
    parts = [housing]
    for s in (-1, 1):
        zl0, zl1 = s * float(lug["z_inner"]), s * (z_in - 10.0)          # boss up to the spacer (10 mm)
        parts.append(ECY.cyl((hx, hy, zl0), (hx, hy, zl1), float(lug["boss_d"])))
    eh = hl["ears"]
    es = float(eh["size"])
    ears_h = [ECY.box(1226.0, 1232.0, eh["top"][0] - es / 2 - 2, eh["top"][0] + es / 2, -es / 2, es / 2)]
    for y_, z_ in eh["bottom"]:
        ears_h.append(ECY.box(1226.0, 1232.0, y_ - es / 2, y_ + es / 2 + 4, z_ - es / 2, z_ + es / 2))
    housing = ECY.union_all(parts + ears_h)
    P.design(N["hl_housing"], housing, M_hl, parent=N["hl_assy"], material=MAT["housing"], side="C",
             extra={"lensFrontXmm": hl["lens_front_x"], "lensCentreYmm": cy})
    # unit (reflector + rim + ears) and lens
    with pv.part(N["hl_unit"]):
        raw("headlamp")
    lw, lh = hl["lens_wh"]
    rim_x = float(hl["rim_x"])
    unit_ = EP.headlamp_unit(rim_x + 4.0, hl["lens_front_x"], hl["lens_wh"], hl["lens_r"], hl["refl_back_x"], hl["refl_wh"])
    unit_ = unit_.moved(bd.Location((0, cy, 0)))
    ue = [ECY.box(1232.0, 1236.0, cy + lh / 2 - 4, eh["top"][0] + es / 2, -es / 2, es / 2)]
    for y_, z_ in eh["bottom"]:
        ue.append(ECY.box(1232.0, 1236.0, y_ - es / 2, cy - lh / 2 + 6, z_ - es / 2, z_ + es / 2))
    unit_ = ECY.union_all([unit_] + ue)
    P.design(N["hl_unit"], unit_, M_hl, parent=N["hl_assy"], material=MAT["reflector_body"], side="C",
             modelled="simplified")
    lens = EP.lens_dome_x(rim_x + 4.0, hl["lens_front_x"], hl["lens_wh"], hl["lens_r"], 0.9).moved(bd.Location((0, cy, 0)))
    P.design(N["hl_lens"], lens, M_hl, parent=N["hl_assy"], material=MAT["lens_clear"], side="C", modelled="simplified")
    # unit mounting: top = mounting screw 5 + cushion 6 + nut 4; bottom = adjusting screws 8 + springs 9 + nuts 3
    yt = eh["top"][0]
    cush6 = EP.grommet(12.0, 5.3, 2.0)
    Mc6 = axis_frame([1236.0, yt, 0.0], [0, 1, 0], [1, 0, 0])
    P.design(N["hl_cushion"], mv(cush6, Mc6), Mc6, parent=N["hl_assy"], material=MAT["rubber"], side="C", drill=False)
    P.hw(N["hl_mount_screw"], I[N["hl_mount_screw"]], [([1238.0, yt, 0.0], [-1.0, 0.0, 0.0])], parent=N["hl_assy"],
         material=MAT["bolt"], side="C")
    P.hw(N["hl_mount_nut"], I[N["hl_mount_nut"]], [([1226.0, yt, 0.0], [1.0, 0.0, 0.0])], parent=N["hl_assy"],
         material=MAT["bolt"], side="C")
    adj_seats = [([1236.0, y_, z_], [-1.0, 0.0, 0.0]) for y_, z_ in eh["bottom"]]
    P.hw(N["hl_adj_screws"], I[N["hl_adj_screws"]], adj_seats, parent=N["hl_assy"], material=MAT["bolt"],
         nodes=[f"{N['hl_adj_screws']}_{'l' if z_ < 0 else 'r'}" for _, z_ in eh["bottom"]])
    spr = EP.coil_spring(9.0, 1.2, 10.0, 5)
    Ms = [axis_frame([1226.0, y_, z_], [0, 1, 0], [-1, 0, 0]) for y_, z_ in eh["bottom"]]
    P.custom_group(N["hl_springs"], I[N["hl_springs"]], "hl_adjust_spring_tpl", spr - EP.cyl_z(6.4, -1, 12), Ms,
                   parent=N["hl_assy"], material=MAT["spring"],
                   nodes=[f"{N['hl_springs']}_{'l' if z_ < 0 else 'r'}" for _, z_ in eh["bottom"]])
    adjn = EP.box_c(10.0, 10.0, 6.0, c=(0, 0, 3.0)) - EP.cyl_z(5.0, -1, 7)
    Mn = [axis_frame([1216.0, y_, z_], [0, 1, 0], [-1, 0, 0]) for y_, z_ in eh["bottom"]]
    P.custom_group(N["hl_adj_nuts"], I[N["hl_adj_nuts"]], "hl_adjust_nut_tpl", adjn, Mn, parent=N["hl_assy"],
                   material=MAT["plastic_w"],
                   nodes=[f"{N['hl_adj_nuts']}_{'l' if z_ < 0 else 'r'}" for _, z_ in eh["bottom"]])
    # socket cover (rubber) on the housing back
    sc = hl["socket_cover"]
    Msc = axis_frame([hs["x0"], cy, 0.0], [0, 1, 0], [-1, 0, 0])
    cov = ECY.union_all([EP.cyl_z(sc["d"], 0.0, sc["len"] - 4.0), EP.cyl_z(sc["d"] - 16.0, sc["len"] - 4.5, sc["len"])])
    P.design(N["hl_socket_cover"], mv(cov, Msc), Msc, parent=N["hl_assy"], material=MAT["rubber"], side="C")
    # housing side mounts: bolt 13 + spacer 14 + cushion 15 per ear (2 of the 4 sets: one ear per fork cover)
    bolt_seats, spc, cus = [], [], []
    for s in (-1, 1):
        bolt_seats.append(([hx, hy, s * (z_out + tb)], [0.0, 0.0, -s]))
        spc.append(([hx, hy, s * z_in], [0.0, 0.0, s]))            # collar from the ear inner face inward
        cus.append(axis_frame([hx, hy, s * (z_in - 10.0)], [1, 0, 0], [0, 0, s]))
    P.hw(N["hl_bolts"], I[N["hl_bolts"]], bolt_seats, parent=ST, material=MAT["bolt"],
         nodes=[f"{N['hl_bolts']}_l", f"{N['hl_bolts']}_r"])
    P.hw(N["hl_spacers"], I[N["hl_spacers"]], spc, parent=ST, material=MAT["steel"], drill=False,
         nodes=[f"{N['hl_spacers']}_l", f"{N['hl_spacers']}_r"])
    P.custom_group(N["hl_cushions"], I[N["hl_cushions"]], "hl_mount_cushion_tpl", EP.grommet(18.0, 10.0, 10.0), cus,
                   parent=ST, material=MAT["rubber"], nodes=[f"{N['hl_cushions']}_l", f"{N['hl_cushions']}_r"])
    layout["headlamp"] = {"lensFrontX": hl["lens_front_x"], "centreY": cy, "earHole": [hx, hy, z_in]}

    # ================================================================ 334A front turn signals (steer)
    with pv.part(N["tf_lamp_l"]):
        tf = raw("turn_front")
        raw("ear")
        pv.raw(K["turn_bulb"])
    br = tf["bracket"]
    S_up = [hx + a[0] * br["up"], hy + a[1] * br["up"], 0.0]
    lp = tf["lamp"]
    tf_ls, tf_bs, tf_ns = [], [], []
    for side, s in (("l", -1), ("r", 1)):
        zm = s * (z_out + tb / 2)
        p0 = [hx - a[0] * 9.0, hy - a[1] * 9.0, zm]
        p1 = [S_up[0] + a[0] * 11.0, S_up[1] + a[1] * 11.0, zm]
        brk = EP.strip(p0, p1, br["w"], tb, [0, 0, 1])
        brk = brk - ECY.cyl((S_up[0], S_up[1], zm - 5), (S_up[0], S_up[1], zm + 5), 10.4)
        P.design(N[f"tf_bracket_{side}"], brk, m_t(hx, hy, zm), parent=ST, material=MAT["bracket"],
                 side=side.upper())
        # lamp body + rubber stalk + M10 stub (one catalogue LAMP ASSY)
        c = [lp["c"][0], lp["c"][1], s * lp["c"][2]]
        sx, sy, sz = lp["size"]
        body, lens_ = EP.signal_lamp(lp["size"], lp["lens_len"], 1.0)
        Mlamp = m_t(*c)
        z_root = s * (z_out + tb)
        z_body = c[2] - s * sz / 2
        stalk = ECY.cyl((S_up[0], S_up[1], z_root), (S_up[0], S_up[1], z_body + s * 2.0), float(tf["stalk_d"]))
        stub = ECY.cyl((S_up[0], S_up[1], z_root + s * 0.5), (S_up[0], S_up[1], s * (z_out - 9.0)), float(tf["thread_d"]))
        lamp = ECY.union_all([mv(body, Mlamp), stalk, stub])
        P.design(N[f"tf_lamp_{side}"], lamp, Mlamp, parent=ST, material=MAT["lamp_body"], side=side.upper())
        P.design(N[f"tf_lens_{side}"], mv(lens_, Mlamp), Mlamp, parent=ST, material=MAT["lens_amber"],
                 side=side.upper())
        xf = c[0] + sx / 2 + lp["lens_len"]
        tf_ls += [([xf, c[1] + dy, c[2]], [-1.0, 0.0, 0.0]) for dy in (-7.0, 7.0)]
        tf_bs.append(([c[0] - 8.0, c[1] - sy / 2, c[2]], [0.0, 1.0, 0.0]))
        tf_ns.append(([S_up[0], S_up[1], s * z_out], [0.0, 0.0, s]))
    P.hw(N["tf_lens_screws"], I[N["tf_lens_screws"]], tf_ls, parent=ST, material=MAT["bolt"],
         nodes=[f"{N['tf_lens_screws']}_{k}" for k in ("l1", "l2", "r1", "r2")])
    P.hw(N["tf_body_screws"], I[N["tf_body_screws"]], tf_bs, parent=ST, material=MAT["bolt"],
         nodes=[f"{N['tf_body_screws']}_{k}" for k in ("l", "r")])
    P.hw(N["tf_nuts"], I[N["tf_nuts"]], tf_ns, parent=ST, material=MAT["bolt"], drill=False,
         nodes=[f"{N['tf_nuts']}_{k}" for k in ("l", "r")])
    layout["turnFront"] = {"stalkRoot": S_up, "lampCentreAbsZ": lp["c"][2]}

    # ================================================================ 333A side reflectors on the M1 brackets (steer)
    with pv.part(N["refl_l"]):
        rf = raw("reflector")
    for side, s in (("l", -1), ("r", 1)):
        ft = raw("reflector_feet")[side]                           # foot centre (x, y), outer / inner face z
        cs_ = [ft["c"][0] + nf[0] * rf["offset_sf"], ft["c"][1] + nf[1] * rf["offset_sf"]]          # stud
        c = [ft["c"][0] + nf[0] * rf["centre_sf"], ft["c"][1] + nf[1] * rf["centre_sf"]]            # body centre
        rx, ry, rz = rf["size"]
        zo, zi = ft["z_out"], ft["z_in"]
        Mr = [[nf[0], a[0], 0.0, c[0]], [nf[1], a[1], 0.0, c[1]], [0.0, 0.0, 1.0, zo + s * rz / 2], [0, 0, 0, 1.0]]
        refl = EP.box_c(rx, ry, rz, r=1.5)
        stud = ECY.cyl((cs_[0], cs_[1], zo + s * 0.5), (cs_[0], cs_[1], zi + s * 0.3), float(rf["stud_d"]))
        boss = ECY.cyl((cs_[0], cs_[1], zo + s * 0.5), (cs_[0], cs_[1], zo + s * rz * 0.9), 9.0)
        P.design(N[f"refl_{side}"], ECY.union_all([mv(refl, Mr), boss, stud]), Mr, parent=ST, material=MAT["lens_amber"],
                 side=side.upper())

    # ================================================================ 330A meter group + 350A lock set (steer)
    with pv.part(N["meter_bracket"]):
        mt = raw("meter")
        ub = raw("upper_top")
    n = unit(mt["n_face_world"])
    sp = mt["speedo"]
    Cs = sp["face_c"]
    Mm = axis_frame(Cs, [0, 0, 1], n)                             # local x = world z, y = in-plane up, z = n
    upv = [Mm[i][1] for i in range(3)]
    depth = float(sp["depth"])
    pl = mt["plate"]
    pt = float(pl["t"])
    zx0, zx1 = pl["z"][0] - Cs[2], pl["z"][1] - Cs[2]
    plate = ECY.box(zx0, zx1, pl["u"][0], pl["u"][1], -depth - pt, -depth)
    plate = EP._fillet(plate, plate.edges().filter_by(bd.Axis.Z), 8.0)
    plate = plate - EP.cyl_z(66.0, -depth - pt - 1, -depth + 1)
    stud_r = 38.0
    studs = [(stud_r * math.cos(math.radians(t)), stud_r * math.sin(math.radians(t))) for t in (90.0, 210.0, 330.0)]
    plate = ECY.cut_all(plate, [EP.cyl_z(12.0, -depth - pt - 1, -depth + 1, x=u_, y=v_) for u_, v_ in studs])
    # feet on the upper-bracket top + legs up to the plate lower edge
    ft = mt["feet"]
    v_top = float(ub["v_top"])
    c_h = float(ft["cushion"][1])
    feet, legs, foot_pts = [], [], []
    for s in (-1, 1):
        zf = s * float(ft["z"])
        fc = add(add(Os, nf, float(ft["x_sf"])), a, v_top + c_h + pt / 2)
        fc[2] = zf
        Mfoot = [[nf[0], a[0], 0.0, fc[0]], [nf[1], a[1], 0.0, fc[1]], [0.0, 0.0, 1.0, fc[2]], [0, 0, 0, 1.0]]
        feet.append(mv(EP.box_c(float(ft["w"]), pt, 24.0) - EP.cyl_z(6.6, -20, 20).moved(bd.Location((0, 0, 0), (1, 0, 0), 90)), Mfoot))
        foot_pts.append((fc, zf))
        top = add(add(fc, a, pt / 2), nf, float(ft["w"]) / 2 - pt / 2)
        ple = mp(Mm, [zf - Cs[2], pl["u"][0] + 3.0, -depth - pt - 1.5])
        d_ = unit([ple[i] - top[i] for i in range(3)])
        nrm = unit(cross(d_, [0, 0, 1]))
        legs.append(EP.strip(add(top, d_, -1.5), add(ple, d_, 1.0), 18.0, pt, nrm))
    bracket = ECY.union_all([mv(plate, Mm)] + feet + legs)
    P.design(N["meter_bracket"], bracket, Mm, parent=ST, material=MAT["bracket"], side="C")
    # cushions (330A-10) under the feet + bolts (330A-11) into the upper bracket (tapped holes not modelled in M1)
    cmats, bseats = [], []
    for fc, zf in foot_pts:
        base = add(fc, a, -pt / 2)
        cmats.append(axis_frame(add(base, a, -c_h), nf, a))
        bseats.append((add(fc, a, pt / 2), [-a[0], -a[1], 0.0]))
    P.custom_group(N["meter_cushions"], I[N["meter_cushions"]], "meter_bracket_cushion_tpl", EP.grommet(20.0, 6.6, c_h),
                   cmats, parent=ST, material=MAT["rubber"])
    P.hw(N["meter_bolts"], I[N["meter_bolts"]], bseats, parent=ST, material=MAT["bolt"])
    # speedometer (case + bezel + 3 studs), dial face, trip knob, socket
    case = EP.meter_case(sp["case_d"], sp["bezel_d"], depth)
    case = ECY.union_all([case] + [EP.cyl_z(6.0, -depth - pt - 6.0, -depth + 1.0, x=u_, y=v_) for u_, v_ in studs])
    P.design(N["speedo"], mv(case, Mm), Mm, parent=ST, material=MAT["meter_case"], side="C",
             extra={"faceNormalWorld": n, "faceCentreMm": Cs})
    face = EP.cyl_z(sp["case_d"] - 12.0, -4.0, -2.5)
    P.design(N["speedo_face"], mv(face, Mm), Mm, parent=ST, material=MAT["gauge_face"], side="C",
             item=I[N["speedo"]], modelled="simplified")
    knob = EP.cyl_z(8.0, -2.5, 10.0, x=0.0, y=-36.0)
    P.design(N["trip_knob"], mv(knob, Mm), Mm, parent=ST, material=MAT["plastic_b"], side="C")
    sock = EP.cyl_z(14.0, -depth - 6.0 - 16.0, -depth - 6.0 + 0.1, x=14.0, y=10.0)
    P.design(N["speedo_socket"], mv(sock, Mm), Mm, parent=ST, material=MAT["rubber"], side="C")
    clamp = EP.box_c(10.0, 14.0, 6.0, c=(zx0 + 12.0, pl["u"][1] - 12.0, -depth - pt - 3.0))
    P.design(N["meter_clamp"], mv(clamp, Mm), Mm, parent=ST, material=MAT["bracket"], side="C")
    st_c = [mp(Mm, [u_, v_, -depth]) for u_, v_ in studs]
    P.custom_group(N["speedo_cushions"], I[N["speedo_cushions"]], "speedo_stud_cushion_tpl",
                   EP.grommet(12.0, 6.2, pt), [axis_frame(add(p_, n, -pt), [0, 0, 1], n) for p_ in st_c], parent=ST,
                   material=MAT["rubber"])
    P.hw(N["speedo_nuts"], I[N["speedo_nuts"]], [(add(p_, n, -pt), n) for p_ in st_c], parent=ST, material=MAT["bolt"],
         drill=False)
    # ignition switch (LOCK SET 350A-14) + 2 x bolt 8x20 (350A-16) from below
    ig = mt["ignition"]
    xi, yi = float(ig["z"]) - Cs[2], float(ig["u"])
    Mi = [[Mm[r][0], Mm[r][1], Mm[r][2], mp(Mm, [xi, yi, -depth + float(ig["len"])])[r]] for r in range(3)] + [[0, 0, 0, 1.0]]
    sw = EP.ignition_switch(ig["body_d"], ig["bezel_d"], ig["len"])
    P.design(N["ignition"], mv(sw, Mi), Mi, parent=ST, material=MAT["ignition"], side="R")
    P.hw(N["ignition_bolts"], I[N["ignition_bolts"]],
         [(mp(Mm, [xi + dx, yi, -depth - pt]), n) for dx in (-11.0, 11.0)], parent=ST, material=MAT["bolt"], side="R")
    # pilot box + holder + screw 6x25 + spacer 28 + nut 20 + screws 24 + spacers 27
    pb = mt["pilot"]
    xp, yp = float(pb["z"]) - Cs[2], float(pb["u"])
    bw_, bh_, bd_ = pb["size"]
    z_h0 = -depth + 15.5                                          # holder back face (on spacer 28)
    hold = ECY.box(xp - bw_ / 2, xp + bw_ / 2, yp - 10.0, yp + 10.0, z_h0, z_h0 + 3.0)
    hold = hold - EP.cyl_z(6.4, z_h0 - 1, z_h0 + 4, x=xp, y=yp)
    P.design(N["pilot_holder"], mv(hold, Mm), Mm, parent=ST, material=MAT["bracket"], side="R")
    z_b0 = z_h0 + 3.0 + 25.0
    box_ = EP.box_c(bw_, bh_, bd_, c=(xp, yp, z_b0 + bd_ / 2), r=2.5)
    P.design(N["pilot_box"], mv(box_, Mm), Mm, parent=ST, material=MAT["plastic_b"], side="R")
    lensp = EP.box_c(bw_ - 6.0, bh_ - 10.0, 1.0, c=(xp, yp, z_b0 + bd_ + 0.5))
    P.design(N["pilot_lens"], mv(lensp, Mm), Mm, parent=ST, material=MAT["lens_clear"], side="R",
             item=I[N["pilot_box"]], modelled="simplified")
    P.hw(N["pilot_screw"], I[N["pilot_screw"]], [(mp(Mm, [xp, yp, z_h0 + 3.0]), [-c for c in n])], parent=ST,
         material=MAT["bolt"], side="R")
    P.hw(N["pilot_spacer"], I[N["pilot_spacer"]], [(mp(Mm, [xp, yp, -depth]), [-c for c in n])], parent=ST,
         material=MAT["steel"], side="R", drill=False)
    P.hw(N["pilot_nut"], I[N["pilot_nut"]], [(mp(Mm, [xp, yp, -depth - pt]), n)], parent=ST, material=MAT["bolt"],
         side="R", drill=False)
    P.hw(N["pilot_box_screws"], I[N["pilot_box_screws"]],
         [(mp(Mm, [xp + dx, yp, z_h0]), n) for dx in (-12.0, 12.0)], parent=ST, material=MAT["bolt"], side="R")
    P.hw(N["pilot_box_spacers"], I[N["pilot_box_spacers"]],
         [(mp(Mm, [xp + dx, yp, z_h0 + 3.0]), [-c for c in n]) for dx in (-12.0, 12.0)], parent=ST,
         material=MAT["steel"], side="R", drill=False)
    layout["meter"] = {"faceCentre": Cs, "faceNormal": n, "ignitionFace": mp(Mm, [xi, yi, -depth + float(ig["len"])]),
                       "pilotFace": mp(Mm, [xp, yp, z_b0 + bd_ + 1.0])}

    # ================================================================ 350A steering lock (frame, head tube left)
    with pv.part(N["steering_lock"]):
        sl = raw("steering_lock")
        htl = raw("head_tube_left")
    zf_ = float(htl["z_face"])
    lock = ECY.union_all([ECY.cyl((sl["c"][0], sl["c"][1], zf_ + 0.9), (sl["c"][0], sl["c"][1], zf_ - sl["len"]), sl["d"]),
                          ECY.cyl((sl["c"][0], sl["c"][1], zf_ - sl["len"] + 0.5), (sl["c"][0], sl["c"][1], zf_ - sl["len"] - 4.0),
                                  sl["d"] + 6.0)])
    lock = lock - ECY.box(sl["c"][0] - 1.5, sl["c"][0] + 1.5, sl["c"][1] - 6, sl["c"][1] + 6, zf_ - sl["len"] - 5, zf_ - sl["len"] - 2)
    P.design(N["steering_lock"], lock, m_t(sl["c"][0], sl["c"][1], zf_ - sl["len"] / 2), material=MAT["lock"], side="L")

    # ================================================================ 350A horn on a downtube tab (frame)
    with pv.part(N["horn"]):
        hn = raw("horn")
        dtl = raw("downtube_left")
    (x0d, y0d), (x1d, y1d) = dtl["axis"]
    ud = unit([x1d - x0d, y1d - y0d, 0.0])
    nt = [-ud[1], ud[0], 0.0]
    if nt[0] < 0:
        nt = [-c for c in nt]
    yt_ = float(hn["tab_y"])
    xt_ = x0d + (yt_ - y0d) / ud[1] * ud[0]
    za, zb = hn["tab_z"]
    tw = float(hn["tab_w"])
    tt = float(hn["t"])
    Mt = axis_frame([xt_, yt_, 0.5 * (za + zb)], ud, nt)          # x along the tube, z = tab normal, y = -world z
    tab = ECY.box(-tw / 2, tw / 2, -abs(zb - za) / 2, abs(zb - za) / 2, -tt / 2, tt / 2)
    P.design(N["tab_horn"], mv(tab, Mt), Mt, material=MAT["frame"], side="L", item=None,
             extra={"note": "welded horn tab of FRAME 401A-1 (not built by the frame package)"})
    hole = [xt_, yt_, -38.0]
    hb0 = add(hole, nt, tt / 2 + tt / 2)
    hz = float(hn["horn"]["z"])
    hb1 = add(add(hole, ud, float(hn["drop"])), [0, 0, 1], hz - hole[2])
    hb1 = add(hb1, nt, tt)
    hbr = EP.strip(add(hb0, unit([hb1[i] - hb0[i] for i in range(3)]), -8.0), add(hb1, unit([hb1[i] - hb0[i] for i in range(3)]), 8.0),
                   14.0, tt, nt)
    Mh = axis_frame(add(hb1, nt, tt / 2 + 6.0), ud, nt)
    horn_ = EP.horn(hn["horn"]["d"], hn["horn"]["depth"])
    P.design(N["horn"], ECY.union_all([mv(horn_, Mh), hbr]), Mh, material=MAT["horn"], side="L",
             modelled="simplified")
    P.hw(N["horn_bolt"], I[N["horn_bolt"]], [(add(hole, nt, 2 * tt), [-c for c in nt])], material=MAT["bolt"], side="L")
    layout["horn"] = {"tab": [xt_, yt_], "centre": mp(Mh, [0, 0, 14.0])}

    # ================================================================ 312A ignition coil + bracket (frame backbone)
    with pv.part(N["coil"]):
        co = raw("coil")
        bb = raw("backbone_under")
    nb = unit(bb["n"])
    x_dir = [-nb[1], nb[0], 0.0]
    if x_dir[0] < 0:
        x_dir = [-c for c in x_dir]
    B0 = list(bb["p"])
    B0 = add(B0, x_dir, (float(co["x_mid"]) - B0[0]) / x_dir[0])
    B0 = add(B0, nb, 1.4)                                           # clear of the backbone weld seam (probe +-1.2)
    Mcb = axis_frame(B0, x_dir, [0, 0, 1])                          # x along the backbone, y up into it, z lateral
    cb = co["bracket"]
    L2 = float(cb["len"]) / 2
    t3 = float(cb["t"])
    fd = float(cb["flange_drop"])
    hw_ = float(bb["half_w"])
    brk = ECY.union_all([ECY.box(-L2, L2, -t3, 0.0, -hw_ + 1, hw_ - 1)] +
                        [ECY.box(min(s * (L2 - t3), s * L2), max(s * (L2 - t3), s * L2), -t3 - fd, -t3 + 0.5, -12.0, 12.0)
                         for s in (-1, 1)])
    P.design(N["coil_bracket"], mv(brk, Mcb), Mcb, material=MAT["bracket"], side="C")
    P.hw(N["coil_bracket_screws"], I[N["coil_bracket_screws"]], [(mp(Mcb, [dx, -t3, 0.0]), md(Mcb, [0, 1, 0])) for dx in (-16.0, 16.0)],
         material=MAT["bolt"])
    bx_, by_, bz_ = co["body"]
    bx_ = 2 * (L2 - t3) - 6.0
    yc = -t3 - float(co["gap_top"]) - by_ / 2
    Mco = mp(Mcb, [0.0, yc, 0.0])
    Mcoil = [[Mcb[r][0], Mcb[r][1], Mcb[r][2], Mco[r]] for r in range(3)] + [[0, 0, 0, 1.0]]
    coil = EP.coil_body(bx_, by_, bz_, co["tower"]["d"], co["tower"]["len"], ear_t=3.0)
    P.design(N["coil"], mv(coil, Mcoil), Mcoil, material=MAT["coil"], side="C", modelled="simplified")
    P.hw(N["coil_screws"], I[N["coil_screws"]],
         [(mp(Mcb, [s * L2, yc + by_ / 2 - 9.0, 0.0]), md(Mcb, [-s, 0, 0])) for s in (-1, 1)], material=MAT["bolt"])
    csl = co["cord_seal"]
    ty = -by_ / 2 + 14.0
    Mseal = []
    for s in (-1, 1):
        p_ = mp(Mcoil, [0.0, ty, s * (bz_ / 2 + 4.0)])
        Mseal.append(axis_frame(p_, x_dir, [0, 0, s]))
    tower_d = float(co["tower"]["d"])
    P.custom_group(N["cord_seals"], I[N["cord_seals"]], "ht_cord_seal_tpl", EP.grommet(csl["od"], tower_d, csl["len"]),
                   Mseal, parent=None, material=MAT["rubber"],
                   nodes=[f"{N['cord_seals']}_l", f"{N['cord_seals']}_r"])
    layout["coil"] = {"centre": Mco, "towers": [mp(Mcoil, [0.0, ty, s * (bz_ / 2 + float(co["tower"]["len"]) + 4.0)]) for s in (-1, 1)]}

    # ================================================================ 312A spark-plug caps + seals (engine plugs)
    with pv.part(N["plug_cap_l"]):
        pc = raw("plug_cap")
    cap_names, seal_mats = [], []
    for side in ("l", "r"):
        S0, axp = cfg["plugs"][side]["seat"], unit(cfg["plugs"][side]["axis"])
        x_ref = [1.0, 0.0, 0.0]
        Mp = axis_frame(S0, x_ref, axp)
        tl, tb = float(pc["t_lo"]), float(pc["t_body"])
        sg = 1.0 if side == "r" else -1.0
        el, nk = pc["elbow"], pc["neck"]
        lat = [0.0, float(el["up"]), sg * float(el["lateral"])]
        dperp = unit(add(lat, axp, -sum(lat[i] * axp[i] for i in range(3))))
        cap = EP.cyl_z(pc["od"], tl, tb) - EP.cyl_z(pc["bore"], tl - 1.0, float(pc["bore_top"]))
        cap = cap + EP.cyl_z(nk["od"], tb - 1.0, float(nk["t1"]))
        cap = mv(cap, Mp)
        e0 = add(S0, axp, float(nk["t1"]) - float(el["od"]) / 2.0)
        e1 = add(e0, dperp, float(el["len"]))
        cap = ECY.union_all([cap, ECY.cyl(tuple(add(e0, dperp, -1.0)), tuple(e1), float(el["od"])),
                             mv(EP.cyl_z(el["od"], float(nk["t1"]) - float(el["od"]), float(nk["t1"])), Mp)])
        P.design(N[f"plug_cap_{side}"], cap, Mp, material=MAT["rubber"], side=side.upper())
        sl_ = pc["seal"]["t"]
        seal_mats.append(axis_frame(add(S0, axp, sl_[0]), x_ref, axp))
        cap_names.append(N[f"plug_cap_{side}"])
        layout[f"plugCap_{side}"] = add(e1, dperp, 4.0)
    P.custom_group(N["plug_seals"], I[N["plug_seals"]], "plug_seal_tpl",
                   EP.grommet(pc["seal"]["od"], pc["seal"]["id"], pc["seal"]["t"][1] - pc["seal"]["t"][0]), seal_mats,
                   material=MAT["rubber"], nodes=[f"{N['plug_seals']}_l", f"{N['plug_seals']}_r"])

    # ================================================================ 310A battery + plus cap
    with pv.part(N["battery"]):
        be = raw("battery_env")
        bt = raw("battery")
        for k in ("bat_l", "bat_w", "bat_h", "bat_pos", "bat_type"):
            if K.get(k):
                pv.raw(K[k])
    (bx0, bx1), (by0, by1), (bz0, bz1) = be["x"], be["y"], be["z"]
    bat = EP.box_c(bx1 - bx0, by1 - by0, bz1 - bz0, c=(0.5 * (bx0 + bx1), 0.5 * (by0 + by1), 0.5 * (bz0 + bz1)), r=2.0)
    tsz = bt["terminal"]
    terms = []
    for key in ("plus", "minus"):
        tx, tz = bt[key]
        terms.append(EP.box_c(tsz[0], tsz[1], tsz[2], c=(tx, by1 + tsz[1] / 2 - 0.5, tz)))
    bat = ECY.union_all([bat] + terms)
    Mbat = m_t(0.5 * (bx0 + bx1), 0.5 * (by0 + by1), 0.5 * (bz0 + bz1))
    P.design(N["battery"], bat, Mbat, material=MAT["battery"], side="C", modelled="simplified",
             extra={"envelopeMm": [be["x"], be["y"], be["z"]]})
    tx, tz = bt["plus"]
    cp = bt["cap"]
    pcap = EP.box_c(cp["d"], cp["h"], cp["d"], c=(tx, by1 + cp["h"] / 2, tz), r=4.0) - \
        EP.box_c(tsz[0] + 0.6, tsz[1] + 0.6, tsz[2] + 0.6, c=(tx, by1 + tsz[1] / 2 - 0.5, tz))
    P.design(N["battery_cap"], pcap, m_t(tx, by1, tz), material=MAT["red_rubber"], side="R", modelled="simplified")

    # ================================================================ 312A starter relay, cover, bracket; 350A fuse box
    with pv.part(N["relay"]):
        rw = raw("rear_wall")
        hwall = raw("holder_rear")
    xw = float(hwall["x"])
    rl = rw["relay"]
    cw = float(rw["cover_wall"])
    bt2 = float(rw["bracket_t"])
    y_fl = float(rl["y"][0]) - cw
    xb = xw - bt2
    rz0, rz1 = rl["z"]
    ry0, ry1 = y_fl + cw, rl["y"][1]
    rx0 = xb - cw - rl["depth"]
    brk = ECY.union_all([ECY.box(xb, xw, y_fl - bt2, ry1 + 2.0, rz0 - cw - 4.0, rz1 + cw + 4.0),
                         ECY.box(rx0 - cw - 14.0, xw, y_fl - bt2, y_fl, rz0 - cw - 12.0, rz1 + cw + 12.0)])
    # Return the offset relay carrier to the battery wall above the tyre
    # shoulder. Keep its two flange screws and the rubber cover together.
    if rz1 < hwall["z"][0]:
        brk = brk + ECY.box(xb, xw, y_fl + 14.0, hwall["y"][1], rz1, hwall["z"][0] + 15.0)
    P.design(N["relay_bracket"], brk, m_t(xb, y_fl, 0.5 * (rz0 + rz1)), material=MAT["bracket"], side="C")
    P.hw(N["relay_bracket_screws"], I[N["relay_bracket_screws"]],
         [([rx0 - cw - 7.0, y_fl, z_], [0.0, -1.0, 0.0]) for z_ in (rz0 - cw - 6.0, rz1 + cw + 6.0)],
         material=MAT["bolt"])
    rh = ry1 - ry0 - cw - 6.0                                       # 6 mm under the cover top for the terminal screws
    relay = EP.box_c(rl["depth"], rh, rz1 - rz0, c=(xb - cw - rl["depth"] / 2, ry0 + rh / 2, 0.5 * (rz0 + rz1)), r=2.0)
    P.design(N["relay"], relay, m_t(xb - cw - rl["depth"] / 2, ry0, 0.5 * (rz0 + rz1)), material=MAT["relay"],
             side="C", modelled="simplified", lod="internal")
    rtop = ry0 + rh
    P.hw(N["relay_screws"], I[N["relay_screws"]],
         [([xb - cw - rl["depth"] / 2, rtop, 0.5 * (rz0 + rz1) + dz], [0.0, -1.0, 0.0]) for dz in (-10.0, 10.0)],
         material=MAT["bolt"], lod="internal")
    outer = EP.box_c(rl["depth"] + cw, ry1 - y_fl, rz1 - rz0 + 2 * cw,
                     c=(xb - (rl["depth"] + cw) / 2, y_fl + (ry1 - y_fl) / 2, 0.5 * (rz0 + rz1)), r=3.0)
    inner = EP.box_c(rl["depth"] + 0.4, ry1 - y_fl - cw + 0.4, rz1 - rz0 + 0.4,
                     c=(xb - cw - rl["depth"] / 2 + 0.4, y_fl - 0.2 + (ry1 - y_fl - cw + 0.4) / 2, 0.5 * (rz0 + rz1)))
    cover = outer - inner
    P.design(N["relay_cover"], cover, m_t(xb, y_fl, 0.5 * (rz0 + rz1)), material=MAT["rubber"], side="C",
             modelled="simplified")
    fb = rw["fuse_box"]
    fbox = EP.box_c(fb["depth"], fb["y"][1] - fb["y"][0], fb["z"][1] - fb["z"][0],
                    c=(xw - fb["depth"] / 2, 0.5 * (fb["y"][0] + fb["y"][1]), 0.5 * (fb["z"][0] + fb["z"][1])), r=2.0)
    fbox = ECY.union_all([fbox, EP.box_c(6.0, 14.0, fb["z"][1] - fb["z"][0] - 8.0,
                                         c=(xw - fb["depth"] - 2.5, fb["y"][1] - 9.0, 0.5 * (fb["z"][0] + fb["z"][1])))])
    P.design(N["fuse_box"], fbox, m_t(xw, fb["y"][0], 0.5 * (fb["z"][0] + fb["z"][1])), material=MAT["plastic_b"],
             side="R", modelled="simplified")
    layout["relay"] = {"bracketFlangeY": y_fl, "wallX": xw}

    # ================================================================ under-seat: CDI + relays (float: 474A tray)
    with pv.part(N["cdi"]):
        us = raw("under_seat")
    cd = us["cdi"]
    cdi = EP.box_c(*cd["size"], c=tuple(cd["c"]), r=3.0)
    ty_ = float(us["tray_y"])
    ears = [ECY.box(cd["c"][0] + s * cd["size"][0] / 2 - (s > 0) * 0.5 + (s < 0) * 0.5,
                    cd["c"][0] + s * (cd["size"][0] / 2 + 12.0), ty_, ty_ + 4.0, -9.0, 9.0) for s in (-1, 1)]
    ears = [ECY.box(min(e.bounding_box().min.X, e.bounding_box().max.X), max(e.bounding_box().min.X, e.bounding_box().max.X),
                    ty_, ty_ + 4.0, -9.0, 9.0) for e in ears]
    cdi = ECY.union_all([cdi] + ears)
    P.design(N["cdi"], cdi, m_t(*cd["c"]), material=MAT["cdi"], side="C", modelled="simplified")
    xs_ = [cd["c"][0] + s * (cd["size"][0] / 2 + 6.0) for s in (-1, 1)]
    P.hw(N["cdi_screws"], I[N["cdi_screws"]], [([x_, ty_ + 4.0, 0.0], [0.0, -1.0, 0.0]) for x_ in xs_], material=MAT["bolt"])
    P.hw(N["cdi_nuts"], I[N["cdi_nuts"]], [([x_, ty_ - 3.0, 0.0], [0.0, 1.0, 0.0]) for x_ in xs_], material=MAT["bolt"],
         drill=False)
    for key in ("turn_relay", "interlock_relay"):
        rr = us[key]
        c = [rr["c"][0], ty_ + rr["size"][1] / 2, rr["c"][2]]
        sh = ECY.union_all([EP.box_c(*rr["size"], c=tuple(c), r=2.5),
                            EP.box_c(8.0, 10.0, rr["size"][2] - 6.0, c=(c[0] + rr["size"][0] / 2 + 3.5, c[1] + 4.0, c[2]))])
        P.design(N[key], sh, m_t(*c), material=MAT["relay"], side="L" if c[2] < 0 else "R", modelled="simplified")

    # ================================================================ 312A regulator / rectifier on a left frame tab
    with pv.part(N["regulator"]):
        rg = raw("regulator")
        srl = raw("seat_rail_left")
    tb_ = rg["tab"]
    (tz0, tz1) = tb_["z"]
    ux = (srl["under"][1] - 830.0) / (650.6 - srl["under"][0])        # seat-rail rise per mm rearward (frame geom)

    def rail_c(x):
        return 863.1 + (275.0 - x) * ux

    pts = [(tb_["x"][0], tb_["y_bottom"]), (tb_["x"][1], tb_["y_bottom"]), (tb_["x"][1], rail_c(tb_["x"][1]) - 8.2),
           (tb_["x"][0], rail_c(tb_["x"][0]) - 8.2)]
    poly = bd.Polyline(*[(x, y, tz0) for x, y in pts], close=True)
    tabr = bd.extrude(bd.make_face(poly), amount=tz1 - tz0)
    P.design(N["tab_regulator"], tabr, m_t(0.5 * sum(tb_["x"]), tb_["y_bottom"], tz0), material=MAT["frame"], side="L",
             item=None, extra={"note": "welded regulator tab of FRAME 401A-1 (not built by the frame package)"})
    rsx, rsy, rsz = rg["size"]
    fins = rg["fins"]
    rr_ = EP.finned_block(rsx, rsy, rsz, int(fins["n"]), fins["h"], fins["t"], ear_len=12.0, ear_t=4.0)
    Mrr = m_t(rg["c"][0], rg["c"][1], tz0 - rsz / 2)
    P.design(N["regulator"], mv(rr_, Mrr), Mrr, material=MAT["regulator"], side="L", modelled="simplified")
    P.hw(N["regulator_screws"], I[N["regulator_screws"]],
         [([rg["c"][0] + s * (rsx / 2 + 6.0), rg["c"][1], tz0 - 4.0], [0.0, 0.0, 1.0]) for s in (-1, 1)],
         material=MAT["bolt"], side="L")

    # ================================================================ 350A stop-lamp switch + spring (rear brake)
    with pv.part(N["stop_switch"]):
        ss = raw("stop_switch")
        ssb = raw("stop_bracket")
    zo_ = float(ssb["outer_z"])
    zc_ = zo_ + ss["d"] / 2
    y0_ = ssb["y"][0] + 1.7
    plg = float(ss["plunger"])
    sw_ = ECY.union_all([ECY.cyl((ss["c"][0], y0_, zc_), (ss["c"][0], y0_ + ss["len"], zc_), ss["d"]),
                         ECY.box(ss["c"][0] - 6, ss["c"][0] + 6, y0_ + 4, y0_ + 24, zo_, zc_),
                         ECY.cyl((ss["c"][0], y0_ + 0.5, zc_), (ss["c"][0], y0_ - plg, zc_), 4.0)])
    P.design(N["stop_switch"], sw_, m_t(ss["c"][0], y0_, zc_), material=MAT["switch"], side="R", modelled="simplified")
    anchor = raw("pedal_anchor")["p"]
    top = [ss["c"][0], y0_ - plg, zc_]
    d_ = unit([anchor[i] - top[i] for i in range(3)])
    Ls = float(ss["spring_len"])
    Msp = axis_frame(top, [1, 0, 0] if abs(d_[0]) < 0.9 else [0, 0, 1], d_)
    P.design(N["stop_spring"], mv(EP.coil_spring(ss["spring_d"], 1.0, Ls, max(3, int(Ls / 2.5))), Msp), Msp,
             material=MAT["spring"], side="R", extra={"towardMm": anchor, "note": "spring drawn as its first "
             f"{Ls:g} mm toward the pedal tab: the M1 footrest bracket / pins fill the straight path"})

    # ================================================================ 350A side-stand switch (frame stand bracket)
    with pv.part(N["side_stand_switch"]):
        sss = raw("side_stand_switch")
        ssbk = raw("stand_bracket")
    zf2 = float(ssbk["z_face"])
    x0s, x1s = sss["x"]
    y0s, y1s = sss["y"]
    dep = float(sss["depth"])
    swb = EP.box_c(x1s - x0s, y1s - y0s, dep, c=(0.5 * (x0s + x1s), 0.5 * (y0s + y1s), zf2 - dep / 2), r=2.0)
    ys_ = [y0s + 5.0, y1s - 5.0]
    swb = ECY.cut_all(swb, [ECY.cyl((0.5 * (x0s + x1s), y_, zf2 - dep - 1), (0.5 * (x0s + x1s), y_, zf2 - 8.0), 11.0)
                            for y_ in ys_])
    swb = ECY.union_all([swb, ECY.cyl((x0s + 0.5, 302.0, zf2 - 8.0), (x0s - 2.0, 302.0, zf2 - 8.0), 5.0)])
    P.design(N["side_stand_switch"], swb, m_t(0.5 * (x0s + x1s), 0.5 * (y0s + y1s), zf2 - dep / 2),
             material=MAT["switch"], side="L", modelled="simplified")
    P.hw(N["side_stand_switch_screws"], I[N["side_stand_switch_screws"]],
         [([0.5 * (x0s + x1s), y_, zf2 - 8.0], [0.0, 0.0, 1.0]) for y_ in ys_], material=MAT["bolt"], side="L")

    # ================================================================ 339A tail lamp (float until 474A)
    with pv.part(N["tail_lamp"]):
        tl = raw("tail")
        pv.raw(K["tail_pos"])
        pv.raw(K["tail_bulb"])
    ln, bo = tl["lens"], tl["body"]
    yb = float(bo["y_base"])
    body = EP.tapered_body_x(bo["x"][0], bo["x"][1], yb, ln["y"][1] - yb, 12.0, bo["w"], 60.0)
    body = ECY.union_all([body, ECY.box(bo["x"][0] - 4.0, bo["x"][0] + 0.5, yb, ln["y"][1] - 2.0, -bo["w"] / 2, bo["w"] / 2)])
    P.design(N["tail_lamp"], body, m_t(bo["x"][0], yb, 0.0), material=MAT["lamp_body"], side="C")
    tlens = EP.box_c(ln["x"][1] - ln["x"][0] - 4.0, ln["y"][1] - ln["y"][0], ln["w"],
                     c=(0.5 * (ln["x"][0] + ln["x"][1]) - 2.0, 0.5 * (ln["y"][0] + ln["y"][1]), 0.0), r=4.0)
    P.design(N["tail_lens"], tlens, m_t(ln["x"][0], 0.5 * (ln["y"][0] + ln["y"][1]), 0.0), material=MAT["lens_red"],
             side="C")
    lsc = [([ln["x"][0], y_, z_], [1.0, 0.0, 0.0]) for y_ in (ln["y"][0] + 10.0, ln["y"][1] - 10.0) for z_ in (-40.0, 40.0)]
    P.hw(N["tail_lens_screws_a"], I[N["tail_lens_screws_a"]], lsc[:2], material=MAT["bolt"])
    P.hw(N["tail_lens_screws_b"], I[N["tail_lens_screws_b"]], lsc[2:], material=MAT["bolt"])
    ft_ = float(tl["fender_t"])
    sx_ = tl["screw_x"]
    P.custom_group(N["tail_cushions"], I[N["tail_cushions"]], "tail_cushion_9x18x9p5", EP.grommet(18.0, 9.0, 9.5),
                   [axis_frame([x_, yb - 9.5, 0.0], [1, 0, 0], [0, 1, 0]) for x_ in sx_], material=MAT["rubber"])
    P.hw(N["tail_spacers"], I[N["tail_spacers"]], [([x_, yb, 0.0], [0.0, 1.0, 0.0]) for x_ in sx_], material=MAT["steel"],
         drill=False)
    P.hw(N["tail_washers"], I[N["tail_washers"]], [([x_, yb - 12.5, 0.0], [0.0, 1.0, 0.0]) for x_ in sx_],
         material=MAT["bolt"], drill=False)
    P.hw(N["tail_screws"], I[N["tail_screws"]], [([x_, yb - 12.5 - 1.6, 0.0], [0.0, 1.0, 0.0]) for x_ in sx_],
         material=MAT["bolt"])
    pad = EP.box_c(8.0, ft_, 40.0, c=(bo["x"][1] - 5.0, yb - ft_ / 2, 0.0))
    P.design(N["tail_pad"], pad, m_t(bo["x"][1] - 5.0, yb, 0.0), material=MAT["rubber"], side="C")

    # ================================================================ 334A rear turn signals (float until 474A)
    with pv.part(N["tr_lamp_l"]):
        tr = raw("turn_rear")
    lr = tr["lamp"]
    tr_ls, tr_bs, tr_ns = [], [], []
    for side, s in (("l", -1), ("r", 1)):
        c = [lr["c"][0], lr["c"][1], s * lr["c"][2]]
        sx, sy, sz = lr["size"]
        body, lens_ = EP.signal_lamp(lr["size"], lr["lens_len"], -1.0)
        Ml = m_t(*c)
        zr0 = s * float(tr["stalk_root_z"])
        stalk = ECY.cyl((c[0] + 6.0, c[1] - 4.0, zr0), (c[0] + 6.0, c[1] - 4.0, c[2] - s * (sz / 2 - 2.0)), 14.0)
        stub = ECY.cyl((c[0] + 6.0, c[1] - 4.0, zr0 + s * 0.5), (c[0] + 6.0, c[1] - 4.0, zr0 - s * (tr["fender_t"] + 9.0)), 9.8)
        P.design(N[f"tr_lamp_{side}"], ECY.union_all([mv(body, Ml), stalk, stub]), Ml, material=MAT["lamp_body"],
                 side=side.upper())
        P.design(N[f"tr_lens_{side}"], mv(lens_, Ml), Ml, material=MAT["lens_amber"], side=side.upper())
        xr = c[0] - sx / 2 - lr["lens_len"]
        tr_ls += [([xr, c[1] + dy, c[2]], [1.0, 0.0, 0.0]) for dy in (-7.0, 7.0)]
        tr_bs.append(([c[0] + 8.0, c[1] - sy / 2, c[2]], [0.0, 1.0, 0.0]))
        tr_ns.append(([c[0] + 6.0, c[1] - 4.0, zr0 - s * tr["fender_t"]], [0.0, 0.0, s]))
    P.hw(N["tr_lens_screws"], I[N["tr_lens_screws"]], tr_ls, material=MAT["bolt"],
         nodes=[f"{N['tr_lens_screws']}_{k}" for k in ("l1", "l2", "r1", "r2")])
    P.hw(N["tr_body_screws"], I[N["tr_body_screws"]], tr_bs, material=MAT["bolt"],
         nodes=[f"{N['tr_body_screws']}_{k}" for k in ("l", "r")])
    P.hw(N["tr_nuts"], I[N["tr_nuts"]], tr_ns, material=MAT["bolt"], drill=False,
         nodes=[f"{N['tr_nuts']}_{k}" for k in ("l", "r")])

    # ================================================================ 339A license bracket + lamp (float until 474A)
    with pv.part(N["license_bracket"]):
        lc = raw("license")
    lb = lc["bracket"]
    t_ = float(lb["t"])
    ytop = float(lb["top_y"])
    flange = ECY.box(lb["x"][0], lb["x"][1], ytop, ytop + t_, -40.0, 40.0)
    w0 = [lb["x"][0] + 2.0, ytop + t_ / 2, 0.0]
    w1 = [lb["plate_x"] - t_ / 2, lb["plate_y"][1] - 2.0, 0.0]
    dw = unit([w1[i] - w0[i] for i in range(3)])
    nw = unit(cross([0, 0, 1], dw))
    if nw[1] < 0:
        nw = [-c for c in nw]
    web = EP.strip(add(w0, dw, -3.0), add(w1, dw, 3.0), 80.0, t_, nw)
    plate_ = ECY.box(lb["plate_x"] - t_, lb["plate_x"], lb["plate_y"][0], lb["plate_y"][1], -lb["w"] / 2, lb["w"] / 2)
    lbr = ECY.union_all([flange, web, plate_])
    fxs = [lb["x"][0] + 14.0, lb["x"][1] - 14.0]
    P.hw(N["license_washers"], I[N["license_washers"]],
         [([x_, ytop, 0.0], [0.0, 1.0, 0.0]) for x_ in fxs] + [([x_, ytop + t_ + 9.5, 0.0], [0.0, -1.0, 0.0]) for x_ in fxs],
         material=MAT["rubber"], drill=False)
    P.hw(N["license_screws"], I[N["license_screws"]], [([x_, ytop - 4.8, 0.0], [0.0, 1.0, 0.0]) for x_ in fxs],
         material=MAT["bolt"])
    P.custom_group(N["license_cushions"], I[N["license_cushions"]], "tail_cushion_9x18x9p5", EP.grommet(18.0, 9.0, 9.5),
                   [axis_frame([x_, ytop + t_, 0.0], [1, 0, 0], [0, 1, 0]) for x_ in fxs], material=MAT["rubber"])
    P.hw(N["license_nuts"], I[N["license_nuts"]], [([x_, ytop + t_ + 9.5 + 4.8, 0.0], [0.0, -1.0, 0.0]) for x_ in fxs],
         material=MAT["bolt"], drill=False)
    pad2 = EP.box_c(t_, 10.0, 60.0, c=(lb["plate_x"] - 1.5 * t_, lb["plate_y"][1] - 20.0, 0.0))
    P.design(N["license_pad"], pad2, m_t(lb["plate_x"] - t_, lb["plate_y"][1] - 20.0, 0.0), material=MAT["rubber"], side="C")
    # lamp under the web, in the web frame (x along the web downward, y = web normal (up), z lateral)
    ll = lc["lamp"]
    lx, lyy, lz = ll["size"]
    s_mid = 0.62
    wm = [w0[i] + s_mid * (w1[i] - w0[i]) for i in range(3)]
    Mw_ = axis_frame(add(wm, nw, -t_ / 2), dw, [0, 0, 1])
    yv = md(Mw_, [0, 1, 0])
    if yv[1] > 0:                                                 # local -y should point down (away from the web)
        Mw_ = axis_frame(add(wm, nw, -t_ / 2), [-c for c in dw], [0, 0, 1])
    sgn = 1.0 if md(Mw_, [0, 1, 0])[1] < 0 else -1.0            # +local y = toward the lamp (downward)
    gap = 5.0
    lamp_c = [0.0, sgn * (gap + lyy / 2), 0.0]
    lamp = EP.box_c(lx, lyy, lz, c=tuple(lamp_c), r=3.0)
    studs2 = [(0.0, dz) for dz in (-20.0, 20.0)]
    for _, dz in studs2:
        lamp = ECY.union_all([lamp, ECY.cyl((0.0, sgn * (gap + 0.5), dz), (0.0, -sgn * (t_ + 4.5), dz), 4.0)])
    P.design(N["license_lamp"], mv(lamp, Mw_), Mw_, material=MAT["lamp_body"], side="C")
    lbr_holes = [mv(ECY.cyl((0.0, -sgn * (t_ + 6), dz), (0.0, sgn * 2.0, dz), 4.4), Mw_) for _, dz in studs2]
    P.design(N["license_bracket"], ECY.cut_all(lbr, lbr_holes), m_t(lb["x"][0], ytop, 0.0), material=MAT["bracket_black"],
             side="C")
    cushion18 = ECY.box(-lx / 2, lx / 2, min(0.0, sgn * gap), max(0.0, sgn * gap), -lz / 2 + 4, lz / 2 - 4)
    cushion18 = ECY.cut_all(cushion18, [ECY.cyl((0.0, -1.0 * sgn, dz), (0.0, sgn * (gap + 1), dz), 8.2) for _, dz in studs2])
    P.design(N["license_cushion"], mv(cushion18, Mw_), Mw_, material=MAT["rubber"], side="C")
    P.hw(N["license_spacers"], I[N["license_spacers"]],
         [(mp(Mw_, [0.0, sgn * gap, dz]), md(Mw_, [0, sgn, 0])) for _, dz in studs2], material=MAT["steel"], drill=False)
    P.hw(N["license_lamp_nuts"], I[N["license_lamp_nuts"]],
         [(mp(Mw_, [0.0, -sgn * t_, dz]), md(Mw_, [0, sgn, 0])) for _, dz in studs2], material=MAT["bolt"], drill=False)
    face_y = sgn * (gap + lyy)
    lensl = EP.box_c(lx - 8.0, 2.0, lz - 16.0, c=(0.0, face_y + sgn * 1.0, 0.0))
    P.design(N["license_lens"], mv(lensl, Mw_), Mw_, material=MAT["lens_clear"], side="C")
    covl = EP.box_c(lx, 3.0, lz, c=(0.0, face_y + sgn * 3.5, 0.0)) - EP.box_c(lx - 8.0, 5.0, lz - 16.0, c=(0.0, face_y + sgn * 3.5, 0.0))
    P.design(N["license_cover"], mv(covl, Mw_), Mw_, material=MAT["chrome"], side="C")

    # ================================================================ 350A wiring harness: runtime trunk with waypoints
    with pv.part(N["harness"]):
        hz_ = raw("harness")
    wps = {k: [float(c) for c in v] for k, v in hz_["trunk"].items()}
    named = dict(wps)
    named.update({"coil_tower_l": layout["coil"]["towers"][0], "coil_tower_r": layout["coil"]["towers"][1],
                  "plug_cap_l": layout["plugCap_l"], "plug_cap_r": layout["plugCap_r"]})
    branches = {}
    for bname, seq in hz_["branches"].items():
        pts_ = []
        for p_ in seq:
            pts_.append({"name": p_, "mm": named[p_]} if isinstance(p_, str) else {"mm": [float(c) for c in p_]})
        branches[bname] = pts_
    steer_wp = ["headlamp_connectors"]
    empty(N["harness"], m_t(0.0, 0.0, 0.0), extra={
        "runtime": "wiring_harness", "waypointsFrame": "app mm, world (rest pose); headlamp_connectors and the "
        "handlebar / meter / front-signal branch ends move with rig_steer",
        "waypoints": [{"name": k, "mm": wps[k]} for k in hz_["trunkOrder"]],
        "branches": branches, "bundleDiaMm": hz_["bundleDia"], "steerMounted": steer_wp,
        "cableTies": cfg.get("ties", {}),
        "note": "WIRING HARNESS 36610-32E30: generated at load time / by the cables agent along these waypoints"})
    P.runtime["wiring_harness"] = {"waypoints": len(wps), "branches": len(branches)}
    checks["harness_waypoints"] = len(wps)
    checks["harness_branches"] = len(branches)
    return P.finish({"checks": checks, "layout": layout,
                     "review": {"centreMm": [415.0, 790.0, 0.0], "mmPerPx": 1.1, "name": "electrical"}})
