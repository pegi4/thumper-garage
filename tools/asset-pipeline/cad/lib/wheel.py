"""Spoked-wheel generators (build123d): hub, rim, spokes, axle, collars/spacers, oil seals.

Every function takes plain numbers in millimetres that the caller pulled out of a ParamView (so the
provenance is recorded there) and returns a build123d Part (or a dict of named Parts) modelled in the
APP orientation about the axle: X forward, Y up, Z = rider's right = wheel spin axis, origin = axle
centre.  `to_cad()` converts to the CAD/Blender frame (X fwd, Y = rider's LEFT, Z up) right before
export, so a part lands where it was modelled (blender/lib/__init__.py).

No dimension is invented here: geometry that has no number in the arguments is either a pure
consequence of them (e.g. the bearing seat = bearing OD) or a named `detail_*` argument the caller
must supply from the parameter tables.
"""
from __future__ import annotations

import math

import build123d as bd

from . import lacing

TO_CAD = bd.Rot(90, 0, 0)          # app-oriented local (Z = right) -> CAD (Y = left, Z up)


def to_cad(part):
    return TO_CAD * part


# ------------------------------------------------------------------ primitives
def revolve_rz(pts, close=True):
    """Solid of revolution about the wheel axis (app Z) from a closed (r, lat) polygon, mm."""
    wire = bd.Polyline(*[(float(r), 0.0, float(z)) for r, z in pts], close=close)
    return bd.revolve(bd.make_face(wire), bd.Axis.Z)


def cyl_z(r, z0, z1, x=0.0, y=0.0):
    """Cylinder along app Z between z0 and z1."""
    lo, hi = min(z0, z1), max(z0, z1)
    return bd.Solid.make_cylinder(r, hi - lo, bd.Plane(origin=(x, y, lo), z_dir=(0, 0, 1)))


def tube_z(ri, ro, z0, z1):
    return revolve_rz([(ri, z0), (ro, z0), (ro, z1), (ri, z1)])


def cyl_between(p0, p1, r):
    """Cylinder of radius r from point p0 to p1 (any direction)."""
    d = [p1[i] - p0[i] for i in range(3)]
    L = math.sqrt(sum(x * x for x in d))
    return bd.Solid.make_cylinder(r, L, bd.Plane(origin=tuple(p0), z_dir=tuple(x / L for x in d)))


def safe_fillet(part, edges, r):
    try:
        return bd.fillet(edges, r)
    except Exception:                                   # OCCT refuses on tight geometry: keep sharp
        return part


# ------------------------------------------------------------------ hub
def hub(*, bore_l_r, bore_l_depth, bore_r_r, bore_r_depth, shoulder_r, end_l, end_r, barrel_r,
        flange_lat, flange_r, flange_t, hole_r, spokes, boss_r, boss_t, boss_bolts, boss_pcd,
        boss_hole_r, boss_phase_deg=0.0, drive_slots=None, counterbore_r=None):
    """Front/rear hub body.

    bore_l_r/_depth  left bearing+seal seat (radius, depth from the left end)
    bore_r_r/_depth  right seat
    shoulder_r       bore radius between the seats (bearing shoulders; the distance collar runs here)
    end_l, end_r     lateral positions of the hub ends (app z, mm); end_l = disc-mounting face
    barrel_r         outer radius of the centre barrel
    flange_lat       (left, right) flange mid-planes; flange_r outer radius; flange_t thickness
    hole_r           spoke-hole radius; `spokes` = list from lacing.lace() (hub holes taken from it)
    boss_*           disc-mounting boss on the left end: radius, thickness, bolt count, PCD, hole radius,
                     pattern rotation (deg)
    drive_slots      optional (count, width, depth) speedometer-drive slots in the right end
    counterbore_r    optional (radius, depth) extra counterbore at the right end (e.g. a dust seal)
    """
    zl, zr = end_l, end_r
    fl, fr = flange_lat
    t = flange_t
    outer = [
        (shoulder_r, zl + bore_l_depth), (bore_l_r, zl + bore_l_depth), (bore_l_r, zl),
        (boss_r, zl), (boss_r, zl + boss_t), (barrel_r + 2.0, zl + boss_t + 2.0),
        (barrel_r, fl - t / 2 - 4.0), (flange_r - 2.0, fl - t / 2), (flange_r, fl - t / 2 + 1.0),
        (flange_r, fl + t / 2 - 1.0), (flange_r - 2.0, fl + t / 2), (barrel_r, fl + t / 2 + 3.0),
        (barrel_r - 2.5, (fl + fr) / 2), (barrel_r, fr - t / 2 - 3.0),
        (flange_r - 2.0, fr - t / 2), (flange_r, fr - t / 2 + 1.0), (flange_r, fr + t / 2 - 1.0),
        (flange_r - 2.0, fr + t / 2), (barrel_r, fr + t / 2 + 4.0), (barrel_r, zr - 1.0),
        (barrel_r - 1.0, zr), (bore_r_r, zr), (bore_r_r, zr - bore_r_depth), (shoulder_r, zr - bore_r_depth),
    ]
    body = revolve_rz(outer)
    # spoke holes: through each flange, parallel to the axle, at the lacing hub angles
    seen = set()
    for s in spokes:
        lat_f = fl if s["side"] == "L" else fr
        x, y = s["hub_pt"][0], s["hub_pt"][1]
        key = (round(x, 3), round(y, 3), s["side"])
        if key in seen:
            continue
        seen.add(key)
        body = body - cyl_z(hole_r, lat_f - t, lat_f + t, x, y)
    # disc-mounting boss: tapped holes (modelled as plain holes, threads are not modelled)
    for k in range(boss_bolts):
        a = math.radians(boss_phase_deg) + 2 * math.pi * k / boss_bolts
        body = body - cyl_z(boss_hole_r, zl - 0.5, zl + boss_t * 0.9, boss_pcd / 2 * math.cos(a),
                            boss_pcd / 2 * math.sin(a))
    if counterbore_r:
        cr, cdp = counterbore_r
        body = body - cyl_z(cr, zr - cdp, zr + 1.0)
    if drive_slots:
        n, w, dpt = drive_slots
        for k in range(n):
            a = math.degrees(2 * math.pi * k / n)
            slot = bd.Box(2 * barrel_r, w, dpt + 0.5, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.MAX))
            body = body - (bd.Pos(0, 0, zr + 0.25) * bd.Rot(0, 0, a) * slot) - \
                (bd.Pos(0, 0, zr + 0.25) * bd.Rot(0, 0, a) * bd.Box(bore_r_r + 0.5, w + 1, dpt + 2,
                                                                       align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.MAX)))
    return body


# ------------------------------------------------------------------ rim
def rim(*, bead_r, width, flange_h, flange_t, depth, well_depth, bed_r, hole_r, spokes, hole_len,
        valve=None, extra_holes=()):
    """Drop-centre spoke rim (tube type), symmetric about lat = 0.

    bead_r      bead-seat radius (half of the bead-seat diameter, W1)
    width       rim width between the flanges at the bead seat (W2)
    flange_h    flange height above the bead seat; flange_t flange thickness
    depth       radial depth from the bead seat to the inner (spoke-bed) surface
    well_depth  drop-centre depth below the bead seat; bed_r radius of the spoke bed (inner) surface
    hole_r      spoke-hole radius; holes are drilled along each spoke direction at its rim end
    valve       (angle_deg, radius_mm) valve hole, optional; extra_holes = [(angle_deg, radius_mm)]
    """
    w2 = width / 2.0
    seat_w = min(8.0, w2 * 0.35)
    r_in = bead_r - depth
    prof = [
        (r_in, -w2 - flange_t + 1.5), (r_in + 2.0, -w2 - flange_t),
        (bead_r + flange_h - 1.5, -w2 - flange_t), (bead_r + flange_h, -w2 - flange_t + 1.2),
        (bead_r + flange_h, -w2 + 0.3), (bead_r + flange_h - 1.2, -w2),
        (bead_r, -w2), (bead_r, -w2 + seat_w), (bead_r - well_depth, -w2 + seat_w + well_depth * 0.9),
        (bead_r - well_depth, w2 - seat_w - well_depth * 0.9), (bead_r, w2 - seat_w), (bead_r, w2),
        (bead_r + flange_h - 1.2, w2), (bead_r + flange_h, w2 - 0.3), (bead_r + flange_h, w2 + flange_t - 1.2),
        (bead_r + flange_h - 1.5, w2 + flange_t), (r_in + 2.0, w2 + flange_t), (r_in, w2 + flange_t - 1.5),
        (bed_r, w2 * 0.45), (bed_r, -w2 * 0.45),
    ]
    body = revolve_rz(prof)
    for s in spokes:
        p = s["rim_pt"]
        h = s["hub_pt"]
        d = [p[i] - h[i] for i in range(3)]
        L = math.sqrt(sum(x * x for x in d))
        u = [x / L for x in d]
        a = [p[i] - u[i] * hole_len * 0.5 for i in range(3)]
        b = [p[i] + u[i] * hole_len for i in range(3)]
        body = body - cyl_between(a, b, hole_r)
    for ang, rr in ([valve] if valve else []) + list(extra_holes):
        c, s_ = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        body = body - cyl_between((c * (r_in - 5), s_ * (r_in - 5), 0), (c * (bead_r + 1), s_ * (bead_r + 1), 0), rr)
    return body


# ------------------------------------------------------------------ spokes
def spoke(s, *, d, head_d, head_t, nipple_d, nipple_len, nipple_seat_lat=0.0):
    """One spoke + nipple for lacing entry `s` (lacing.lace output), in the axle frame.
    Head on its flange face, shank through the flange to the elbow, straight run to the rim."""
    hp, ep, rp = s["head_pt"], s["hub_pt"], s["rim_pt"]
    r = d / 2.0
    body = cyl_between(hp, ep, r)
    run = cyl_between(ep, rp, r)
    elbow = bd.Pos(*ep) * bd.Sphere(r)
    out = 1.0 if hp[2] > ep[2] else -1.0
    head = cyl_between(hp, (hp[0], hp[1], hp[2] + out * head_t), head_d / 2.0)
    u = [rp[i] - ep[i] for i in range(3)]
    L = math.sqrt(sum(x * x for x in u))
    u = [x / L for x in u]
    n0 = [rp[i] - u[i] * nipple_len for i in range(3)]
    n1 = [rp[i] + u[i] * 1.5 for i in range(3)]
    nipple = cyl_between(n0, n1, nipple_d / 2.0)
    return body + run + elbow + head + nipple


# ------------------------------------------------------------------ simple turned parts
def axle(*, d, z_head, z_end, head_d, head_len, thread_d=None, thread_len=0.0, head_hex=None):
    """Axle along app Z: head occupies [z_head - head_len, z_head] (toward z_end), body diameter d,
    optional reduced thread section of diameter thread_d and length thread_len at the z_end tip
    (threads themselves are not modelled)."""
    sgn = 1.0 if z_head > z_end else -1.0
    zb = z_head - sgn * head_len
    zt = z_end + sgn * thread_len if (thread_d and thread_len) else z_end
    a = cyl_z(d / 2.0, zt, zb)
    if thread_d and thread_len:
        a = a + cyl_z(thread_d / 2.0, z_end, zt)
    if head_hex:
        h = bd.extrude(bd.RegularPolygon(head_hex / 2.0, 6, major_radius=False), amount=head_len)
        a = a + bd.Pos(0, 0, min(zb, z_head)) * h
    else:
        a = a + cyl_z(head_d / 2.0, zb, z_head)
    return a


def collar(*, ri, ro, z0, z1, flange_r=None, flange_t=0.0, flange_at=None):
    """Spacer / distance collar (tube), optionally with a flange at z0 or z1."""
    c = tube_z(ri, ro, z0, z1)
    if flange_r and flange_t:
        zf = z0 if flange_at in (None, "z0") else z1
        sg = 1.0 if zf == z0 else -1.0
        c = c + tube_z(ri, flange_r, zf, zf + sg * flange_t)
    return c


def oil_seal(*, d, D, B, z_face, into=1.0, lip_frac=0.55, case_frac=0.25):
    """Radial lip seal d x D x B. Its outer (dust-lip) face is at z_face; the seal body extends by B
    in the direction `into` (+1 = toward +Z). Visual lip profile fractions come from std_parts.json
    (oil-seal profile, tagged estimated there)."""
    sec = (D - d) / 2.0
    z_back = z_face + into * B
    case_r = D / 2.0 - sec * case_frac
    lip_z = z_face + into * B * (1 - lip_frac)
    prof = [(case_r, z_back), (D / 2.0, z_back), (D / 2.0, z_face), (d / 2.0 + sec * 0.15, z_face),
            (d / 2.0, lip_z), (d / 2.0 + sec * 0.35, z_back)]
    return revolve_rz(prof)


def torus_z(major_r, minor_r, lat=0.0):
    return bd.Pos(0, 0, lat) * bd.Solid.make_torus(major_r, minor_r)
