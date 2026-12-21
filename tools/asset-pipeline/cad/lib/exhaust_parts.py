"""Exhaust package (MODELING-PLAN 5.2 step 11): header with flange + heat covers, muffler body (inlet pipe, cone,
can, end cap, outlet, mount brackets), can cover, joint connector + clamp cover, mount hardware.

A bike script (cad/dr650se/exhaust.py) supplies cfg: keys (role -> parameter key), nodes, items, mat, explode,
std_override, engineManifest (the port face / port axis of the engine package).  Every dimension comes from the
parameter tables through the role map (provenance per node in the manifest); literals are construction
clearances (DRILL, GAP) and cosmetic proportions noted in place.  Parts are built in world app mm (pkg_build).
"""
from __future__ import annotations

import math

import build123d as bd

from . import engine_cylinder as ECY
from . import exhaust_route as ER
from . import route_solids as RS
from .pkg_build import Pkg, unit
from .route_solids import axis_frame

GAP = 0.3             # slip-joint diametral clearance of the muffler pipe over the header (mm, construction)
PLATE = 12.0          # half-size of the 4 mm muffler mount-bracket plates (cushion groove OD 16 + 4 mm each side; E)


def _add(a, b, s=1.0):
    return [a[i] + s * b[i] for i in range(3)]


def _cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def _dot(a, b):
    return sum(a[i] * b[i] for i in range(3))


def stadium_plate(half_len, r, t):
    """Flange plate: stadium (holes at x = +-half_len, end radius r) in local XY, z 0..t."""
    s = bd.SlotCenterToCenter(2.0 * half_len, 2.0 * r)
    return bd.extrude(bd.make_face(s.wires()[0] if hasattr(s, "wires") else s), amount=t)


def ellipse_prism(a, b, z0, z1):
    f = RS.ellipse_face(a, b, bd.Plane.XY.offset(z0))
    return bd.extrude(f, amount=z1 - z0)


def ellipse_sector_shell(a, b, gap, t, ang0, ang1, z0, z1):
    """Shell offset `gap` outside an (a lateral, b vertical) ellipse, thickness t, ellipse-parameter angles
    ang0..ang1 (deg, from +X toward +Y), between z0 and z1 (local)."""
    outer = ellipse_prism(a + gap + t, b + gap + t, z0, z1)
    inner = ellipse_prism(a + gap, b + gap, z0 - 1.0, z1 + 1.0)
    R = 3.0 * max(a, b)
    n = 24
    pts = [(0.0, 0.0)] + [(R * math.cos(math.radians(ang0 + (ang1 - ang0) * k / n)),
                           R * math.sin(math.radians(ang0 + (ang1 - ang0) * k / n))) for k in range(n + 1)]
    wedge = bd.extrude(bd.make_face(bd.Polyline(*[(x, y, z0 - 2.0) for x, y in pts], close=True)), amount=z1 - z0 + 4.0)
    return (outer - inner) & wedge


def grommet(od, groove_od, id_, L, g0, g1):
    """Rubber cushion: tube OD od, ID id_, length L along +z, groove (OD groove_od) between g0 and g1."""
    prof = [(id_ / 2, 0), (od / 2, 0), (od / 2, g0), (groove_od / 2, g0), (groove_od / 2, g1), (od / 2, g1),
            (od / 2, L), (id_ / 2, L)]
    w = bd.Polyline(*[(r, 0.0, z) for r, z in prof], close=True)
    return bd.revolve(bd.make_face(w), bd.Axis.Z)


def build(cfg, out_dir):
    P = Pkg(cfg, out_dir)
    pv, K, N, MAT = P.pv, cfg["keys"], cfg["nodes"], cfg["mat"]
    eman = cfg["engineManifest"]
    checks, layout = {}, {}

    # ============================================================ header (163A ref 1)
    with pv.part(N["header"]):
        hr = pv.raw(K["header_route"])
        od = pv.mm(K["header_od"])
        wall = pv.mm(K["header_wall"])
        fl = pv.raw(K["flange"])
        ports = pv.raw(K["ports"])
        pv.raw(K["port"])
        hc = pv.raw(K["heat_cover"])
    corners, radii = hr["corners"], hr["radii"]
    P0 = corners[0]
    PE = unit([corners[1][i] - corners[0][i] for i in range(3)])
    R_h = ER.route(corners, radii)
    hdr = RS.tube(R_h, od, od - 2.0 * wall)
    # flange in the port plane: local z along the port axis, x across (app z), holes at the stud pitch
    stud_z = float(ports["ex_dia"]) / 2.0 + 8.0          # engine package: exhaust studs at z = +-(ex_dia / 2 + 8)
    M_port = axis_frame(P0, [0.0, 0.0, 1.0], PE)
    flange_l = stadium_plate(stud_z, float(fl["end_r"]), float(fl["t"]))
    flange_l = flange_l - bd.Solid.make_cylinder((od - 2.0 * wall) / 2.0, 40.0, bd.Plane.XY.offset(-5.0))
    for x in (-stud_z, stud_z):
        flange_l = flange_l - bd.Solid.make_cylinder(float(fl["hole_d"]) / 2.0, 40.0,
                                                    bd.Plane(origin=(x, 0, -5.0)))
    flange_w = flange_l.moved(RS.bd_loc(M_port))
    hdr = ECY.union_all([hdr, flange_w])
    # heat-cover screw bosses (welded on the header run) - screw seats registered below
    # run axis of the cover: the straight rearward run (corners 7-8)
    c7, c8 = corners[7], corners[8]
    t_run = unit([c8[i] - c7[i] for i in range(3)])
    e_out = unit([0.0, 0.0, 1.0])
    e_out = unit(_add(e_out, t_run, -_dot(e_out, t_run)))
    e_up = _cross(t_run, e_out)
    if e_up[1] < 0:
        e_up = [-c for c in e_up]

    def run_point(x):
        f = (x - c7[0]) / (c8[0] - c7[0])
        return [c7[i] + f * (c8[i] - c7[i]) for i in range(3)]
    x_c0, x_c1 = sorted(hc["x"])
    pc0 = run_point(x_c1)                         # front end of the cover (run goes rearward)
    Lc = math.dist(run_point(x_c1), run_point(x_c0))
    M_cov = [[e_out[0], e_up[0], t_run[0], pc0[0]], [e_out[1], e_up[1], t_run[1], pc0[1]],
             [e_out[2], e_up[2], t_run[2], pc0[2]], [0, 0, 0, 1.0]]
    co, ci = hc["outer"], hc["inner"]
    cov_o = RS.sector_shell(co["r"] + co["t"], co["r"], co["ang"][0], co["ang"][1], 0.0, Lc).moved(RS.bd_loc(M_cov))
    cov_i = RS.sector_shell(ci["r"] + ci["t"], ci["r"], ci["ang"][0], ci["ang"][1], 0.0, Lc - 8.0)
    cov_i = cov_i.moved(RS.bd_loc(M_cov)).moved(bd.Location(tuple(4.0 * c for c in t_run)))
    a_s = math.radians(float(hc["screw_ang"]))
    rdir = [math.cos(a_s) * e_out[i] + math.sin(a_s) * e_up[i] for i in range(3)]
    cover_screws = []
    bosses = []
    for xs in hc["screws_x"]:
        c = run_point(xs)
        seat = _add(c, rdir, co["r"] + co["t"] + 1.0)          # + washer (ref 6, 1.0 thick)
        cover_screws.append((seat, [-v for v in rdir], c))
        b0 = _add(c, rdir, od / 2.0 - 2.0)
        b1 = _add(c, rdir, ci["r"])
        bosses.append(ECY.cyl(tuple(b0), tuple(b1), float(hc["boss_od"])))
    hdr = ECY.union_all([hdr] + bosses)
    P.design(N["header"], hdr, M_port, material=MAT["header"], side="R",
             extra={"routeLengthMm": round(R_h["length"], 1), "route": ER.describe(R_h), "odMm": od})
    layout["header"] = {"portFace": P0, "portAxis": PE, "lengthMm": round(R_h["length"], 1),
                        "lowestSurfaceY": round(min(p[1] for p in ER.sample(R_h, 2.0)) - od / 2.0, 1)}
    P.design(N["cover_outer"], cov_o, M_cov, material=MAT["cover"], side="R")
    P.design(N["cover_inner"], cov_i, M_cov, material=MAT["cover"], side="R")
    P.hw(N["cover_washers"], cfg["items"][N["cover_washers"]], [(_add(sc[0], sc[1], 1.0), sc[1]) for sc in cover_screws],
         material=MAT["washer"], side="R", drill=False)
    P.hw(N["cover_screws"], cfg["items"][N["cover_screws"]], [(sc[0], sc[1]) for sc in cover_screws],
         material=MAT["bolt"], side="R")

    # ============================================================ muffler body (ref 9) + joint
    with pv.part(N["muffler"]):
        mp = pv.raw(K["muffler_pipe"])
        can = pv.raw(K["can"])
        ax = [[1000.0 * c for c in p] for p in pv.raw(K["muffler_axis"])]          # m -> mm
        pv.mm(K["outlet"])
        pv.mm(K["muffler_height"])
        mounts = pv.raw(K["mounts"])
    J = corners[-1]
    u_h = unit([corners[-1][i] - corners[-2][i] for i in range(3)])
    ov = float(mp["overlap"])
    m_corners = [_add(J, u_h, -ov), _add(J, u_h, 30.0)] + mp["corners"][1:]
    m_radii = [float(mp["radii"][0])] + [float(r) for r in mp["radii"]]
    R_m = ER.route(m_corners, m_radii)
    m_od = float(mp["od"])
    m_id = od + GAP if m_od - 2.0 * float(mp["wall"]) < od + GAP else m_od - 2.0 * float(mp["wall"])
    pipe = RS.tube(R_m, m_od, m_id)
    # can frame: origin = front-face centre on the axis, local z = axis (rearward), x = outboard, y = up
    A0, A1 = ax[0], ax[1]
    a = unit([A1[i] - A0[i] for i in range(3)])
    t_f = (float(can["front_x"]) - A0[0]) / a[0]
    Cf = _add(A0, a, t_f)
    M_can = axis_frame(Cf, [0.0, 0.0, 1.0], a)
    ex_, ey_ = [M_can[i][0] for i in range(3)], [M_can[i][1] for i in range(3)]
    if ey_[1] < 0:
        raise AssertionError("can frame: local y must point up")
    hl, wl = float(can["h"]) / 2.0, float(can["w"]) / 2.0
    # rear cut plane through the bottom / top rear points (x = rear_bottom_x at y = -h/2, rear_top_x at +h/2)
    s_b = (float(can["rear_bottom_x"]) - Cf[0] + hl * ey_[0]) / a[0]
    s_t = (float(can["rear_top_x"]) - Cf[0] - hl * ey_[0]) / a[0]
    z_mid, slope = 0.5 * (s_b + s_t), (s_t - s_b) / (2.0 * hl)          # z_end(y) = z_mid + slope * y
    body = ellipse_prism(wl, hl, 0.0, s_b + 20.0)
    n_cut = unit([0.0, -slope, 1.0])
    body = body - _halfspace(z_mid, n_cut)
    # end cap: inset ring step + outlet tube on the axis
    cap_step = ellipse_prism(wl - 6.0, hl - 6.0, z_mid - 30.0, z_mid + 4.0 + abs(slope) * hl) & _halfspace_keep(z_mid + 3.0, n_cut)
    out_od = float(can["outlet_od"])
    z_out1 = z_mid + float(can["outlet_len"])
    outlet = bd.Solid.make_cylinder(out_od / 2.0, z_out1 - z_mid + 10.0, bd.Plane.XY.offset(z_mid - 10.0))
    outlet = outlet - bd.Solid.make_cylinder(out_od / 2.0 - 1.5, 40.0, bd.Plane.XY.offset(z_out1 - 35.0))
    can_l = ECY.union_all([body, cap_step, outlet])
    can_w = can_l.moved(RS.bd_loc(M_can))
    # cone: loft from the pipe end circle to the can front ellipse
    pe, te = ER.point_at(R_m, R_m["length"])
    pl_e = bd.Plane(origin=tuple(pe), z_dir=tuple(te))
    pl_f = bd.Plane(origin=tuple(Cf), x_dir=tuple(ex_), z_dir=tuple(a))
    sec_e = bd.make_face(pl_e * bd.Circle(m_od / 2.0))
    sec_f = RS.ellipse_face(wl, hl, pl_f)
    cone = bd.loft([sec_e, sec_f], ruled=False)
    body_w = ECY.union_all([pipe, cone, can_w])
    # mount brackets (plate + web), muffler side of mounts A / B / C
    M_mounts = []
    for k, mnt in enumerate(mounts):
        px_, py_ = mnt["p"]
        zf = float(mnt["zf"])
        z0, z1 = zf + 6.75, zf + 10.75                     # plate in the cushion groove (spacer 17.5 centred)
        plate = ECY.box(px_ - PLATE, px_ + PLATE, py_ - PLATE, py_ + PLATE, z0, z1)
        plate = plate - ECY.cyl((px_, py_, z0 - 1.0), (px_, py_, z1 + 1.0), 16.0)
        # web toward the body: nearest centre-line / axis point
        if k < 2:
            # point of the can axis under the mount (can top side): web from the plate's lower edge down into the can
            t_ax = (px_ - Cf[0]) / a[0]
            c_ax = _add(Cf, a, t_ax)
            web = ECY.box(px_ - PLATE + 2.0, px_ + PLATE - 2.0, c_ax[1] + 0.55 * hl, py_ - PLATE + 1.0, z0 + 1.25, Cf[2] + 10.0)
        else:
            pts = ER.sample(R_m, 2.0)
            q = min(pts, key=lambda p: (p[0] - px_) ** 2)
            web = ECY.box(px_ - PLATE + 2.0, px_ + PLATE - 2.0, py_ + PLATE - 1.0, q[1], z0 + 1.25, q[2])
        # keep the web clear of the mount stack outboard of the plate: washer 8.5x28 (ref 18, r 14) at zf + 17.5 and
        # the bolt head (dr-m2-fixes: the mount-C web reached into the washer, FR3 3.0 mm)
        web = web - ECY.cyl((px_, py_, z1), (px_, py_, zf + 40.0), 31.0)
        body_w = ECY.union_all([body_w, plate, web])
        M_mounts.append((px_, py_, zf))
    P.design(N["muffler"], body_w, M_can, material=MAT["muffler"], side="R",
             extra={"inletRouteLengthMm": round(R_m["length"], 1), "canFrame": "local z = muffler axis (rearward)"})
    layout["muffler"] = {"canFront": Cf, "axis": a, "rearPlaneZ": round(z_mid, 1), "joint": J,
                         "outletEnd": [round(c, 1) for c in _add(Cf, a, z_out1)]}

    # ============================================================ can cover (ref 10) + screws / washers
    with pv.part(N["muffler_cover"]):
        mc = pv.raw(K["muffler_cover"])
    g, tcv = float(mc["gap"]), float(mc["t"])
    cov = ellipse_sector_shell(wl, hl, g, tcv, mc["ang"][0], mc["ang"][1], float(mc["s"][0]), float(mc["s"][1]))
    # stand-off pads under the cover screws (part of the cover pressing)
    seats = []
    for s, ang in mc["screws"]:
        t = math.radians(ang)
        po = ((wl + g + tcv) * math.cos(t), (hl + g + tcv) * math.sin(t), s)
        nrm = unit([math.cos(t) / (wl + g), math.sin(t) / (hl + g), 0.0])
        pin = (wl * math.cos(t), hl * math.sin(t), s)
        pad = ECY.cyl(tuple(c - 1.5 * n for c, n in zip(pin, nrm)), tuple(c - (tcv - 0.2) * n for c, n in zip(po, nrm)), 12.0)
        cov = ECY.union_all([cov, pad & _keep_outside(wl, hl, s)])
        seat_l = [po[i] + nrm[i] * 1.0 for i in range(3)]          # + washer (ref 11)
        seat_w = RS_apply(M_can, seat_l)
        dir_w = RS_dir(M_can, [-c for c in nrm])
        seats.append((seat_w, dir_w))
    P.design(N["muffler_cover"], cov.moved(RS.bd_loc(M_can)), M_can, material=MAT["muffler_cover"], side="R")
    P.hw(N["muffler_cover_washers"], cfg["items"][N["muffler_cover_washers"]],
         [(_add(s, d, 1.0), d) for s, d in seats], material=MAT["washer"], side="R", drill=False)
    P.hw(N["muffler_cover_screws"], cfg["items"][N["muffler_cover_screws"]], seats, material=MAT["bolt"], side="R")

    # ============================================================ joint: connector (13) + bolt (14) + cover (19) + screws (20)
    with pv.part(N["connector"]):
        jt = pv.raw(K["joint"])
    cid, cod, clen = float(jt["connector_id"]), float(jt["connector_od"]), float(jt["connector_len"])
    cid = max(cid, m_od + 0.2)
    Jc = _add(J, u_h, -0.5 * ov)
    M_j = axis_frame(Jc, [0.0, 1.0, 0.0], u_h)                  # local x = up (lug side), z = pipe axis
    lug = jt["lug"]
    con = bd.Solid.make_cylinder(cod / 2.0, clen, bd.Plane.XY.offset(-clen / 2.0)) - \
        bd.Solid.make_cylinder(cid / 2.0, clen + 2.0, bd.Plane.XY.offset(-clen / 2.0 - 1.0))
    lug_b = ECY.box(cod / 2.0 - 2.0, cod / 2.0 + float(lug[0]), -float(lug[2]) / 2.0, float(lug[2]) / 2.0,
                    -float(lug[1]) / 2.0, float(lug[1]) / 2.0)
    lug_b = lug_b - ECY.box(cid / 2.0 - 1.0, cod / 2.0 + float(lug[0]) + 1.0, -1.5, 1.5, -20.0, 20.0)
    con = ECY.union_all([con, lug_b - bd.Solid.make_cylinder(cid / 2.0, 60.0, bd.Plane.XY.offset(-30.0))])
    con = con - bd.Solid.make_cylinder(cid / 2.0, 60.0, bd.Plane.XY.offset(-30.0))
    P.design(N["connector"], con.moved(RS.bd_loc(M_j)), M_j, material=MAT["connector"], side="R")
    # bolt across the lug (local y), head on the +y side
    lx = cod / 2.0 + float(lug[0]) / 2.0 + 1.0
    b_seat = RS_apply(M_j, (lx, float(lug[2]) / 2.0, 0.0))
    b_dir = RS_dir(M_j, (0.0, -1.0, 0.0))
    P.hw(N["connector_bolt"], cfg["items"][N["connector_bolt"]], [(b_seat, b_dir)], material=MAT["bolt"], side="R")
    ccv = jt["clamp_cover"]
    rc, tc, lc = float(ccv["r"]), float(ccv["t"]), float(ccv["len"])
    rc = max(rc, math.hypot(cod / 2.0 + float(lug[0]), float(lug[2]) / 2.0 + 14.0) + 2.0)
    shell = RS.sector_shell(rc + tc, rc, ccv["ang"][0], ccv["ang"][1], -lc / 2.0, lc / 2.0)
    # cover centre: on the connector, moved rearward along the pipe just enough that its front end stays 1.5 mm
    # behind the heat cover's rear end (x_c0) - the two shells have nearly the same radius (dr-m2-fixes: FR3 1.0 mm)
    x_front = Jc[0] - 0.5 * lc * u_h[0]
    s_back = max(0.0, (x_front - (x_c0 - 1.5)) / max(1e-6, -u_h[0]))
    Jcc = _add(Jc, u_h, s_back)
    if s_back > 0.5 * (lc - clen):
        raise AssertionError(f"connector clamp cover would leave the connector ({s_back:.1f} mm shift)")
    # cover frame: local x = outboard, y = up
    M_jc = axis_frame(Jcc, [0.0, 0.0, 1.0], u_h)
    ex_j = [M_jc[i][0] for i in range(3)]
    if ex_j[2] < 0:
        M_jc = axis_frame(Jcc, [0.0, 0.0, -1.0], u_h)
    # two screws (ref 20) radial at 0 deg (outboard) into the connector band through standoff pads
    seats_c, pads = [], []
    for zz in (-lc / 2.0 + 9.0, lc / 2.0 - 9.0):
        po = (rc + tc, 0.0, zz)
        pads.append(ECY.box(cod / 2.0 - 0.5, rc + 0.5, -6.0, 6.0, zz - 6.0, zz + 6.0))
        seats_c.append((RS_apply(M_jc, po), RS_dir(M_jc, (-1.0, 0.0, 0.0))))
    ccov = ECY.union_all([shell] + pads) - bd.Solid.make_cylinder(cod / 2.0 - 0.1, lc + 2, bd.Plane.XY.offset(-lc / 2 - 1))
    P.design(N["connector_cover"], ccov.moved(RS.bd_loc(M_jc)), M_jc, material=MAT["connector_cover"], side="R")
    P.hw(N["connector_cover_screws"], cfg["items"][N["connector_cover_screws"]], seats_c, material=MAT["bolt"], side="R")

    # ============================================================ mount hardware (15-18)
    seats_b, seats_w, Ms_sp, Ms_cu = [], [], [], []
    for px_, py_, zf in M_mounts:
        seats_b.append(((px_, py_, zf + 19.0), (0.0, 0.0, -1.0)))
        seats_w.append(((px_, py_, zf + 17.5), (0.0, 0.0, -1.0)))
        Ms_sp.append(axis_frame((px_, py_, zf), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0)))
    P.hw(N["mount_bolts"], cfg["items"][N["mount_bolts"]], seats_b, material=MAT["bolt"], side="R")
    P.hw(N["mount_washers"], cfg["items"][N["mount_washers"]], [(s, (0, 0, -1)) for s, _ in seats_w],
         material=MAT["washer"], side="R", drill=False)
    # spacer = collar template (z 0..L) placed at the frame face
    tpl, spec, res = P.std(cfg["items"][N["mount_spacers"]])
    P.B.std_prov(N["mount_spacers"], cfg["items"][N["mount_spacers"]], spec, res)
    P.B.instances(N["mount_spacers"], tpl, [f"{N['mount_spacers']}_{k + 1}" for k in range(len(Ms_sp))], Ms_sp,
                  parent=None, material=MAT["spacer"], item=cfg["items"][N["mount_spacers"]], side="R", lod="detail",
                  explode=P.ex(N["mount_spacers"]))
    with pv.part(N["mount_cushions"]):
        cu = pv.raw(K["cushion"])
        pv.raw(K["mounts"])
    gro = grommet(float(cu["od"]), float(cu["groove_od"]), float(spec["D"]) + 0.2, float(spec["L"]),
                  6.75, 10.75)
    P.custom_group(N["mount_cushions"], cfg["items"][N["mount_cushions"]], "muffler_cushion", gro, Ms_sp,
                   material=MAT["cushion"], side="R")
    layout["mounts"] = [list(m) for m in M_mounts]
    checks["header_length_mm"] = round(R_h["length"], 1)
    return P.finish({"checks": checks, "layout": layout, "overlayAxles": eman.get("overlayAxles"),
                     "review": {"centreMm": [330.0, 620.0, 80.0], "mmPerPx": 0.9, "name": "exhaust"}})


# ---------------------------------------------------------------------- small helpers
def _halfspace(z_mid, n, below=False):
    """Big box on the far side (along n) of the plane through (0, 0, z_mid) with normal n (or the near side)."""
    pl = bd.Plane(origin=(0, 0, z_mid), x_dir=(1, 0, 0), z_dir=tuple(n))
    o = pl.origin - pl.x_dir * 500.0 - pl.y_dir * 500.0 - (pl.z_dir * 500.0 if below else pl.z_dir * 0.0)
    return bd.Solid.make_box(1000, 1000, 500, bd.Plane(origin=o, x_dir=pl.x_dir, z_dir=pl.z_dir))


def _halfspace_keep(z_mid, n):
    return _halfspace(z_mid, n, below=True)


def _keep_outside(a, b, s):
    big = bd.Solid.make_box(2000, 2000, 400, bd.Plane.XY.offset(s - 200)).moved(bd.Location((-1000, -1000, 0)))
    return big - ellipse_prism(a, b, s - 210, s + 210)


def RS_apply(M, p):
    return [sum(M[i][k] * p[k] for k in range(3)) + M[i][3] for i in range(3)]


def RS_dir(M, v):
    return unit([sum(M[i][k] * v[k] for k in range(3)) for i in range(3)])
