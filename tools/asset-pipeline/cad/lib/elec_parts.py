"""Shape library of the electrical package (MODELING-PLAN step 13): lamps, lenses, switch / relay / CDI boxes,
finned regulator, coil, horn, meter case, grommets, sheet brackets.  Every function returns a closed build123d solid
in a LOCAL frame (mm) that the placement code (elec_build.py) moves with a rigid 4x4; no catalogue / param access here.

Local conventions (unless stated): lamps / lenses look along +x (light exit), boxes are centred on the origin,
cylinders run along +z from z = 0.
"""
from __future__ import annotations

import math

import build123d as bd

from . import engine_cylinder as ECY


def _fillet(shape, edges, r):
    try:
        out = bd.fillet(edges, r)
        return out if out.volume > 0.5 * shape.volume else shape
    except Exception:
        return shape


def box_c(sx, sy, sz, c=(0.0, 0.0, 0.0), r=0.0):
    """Box of size (sx, sy, sz) centred on c, edges rounded with r (best effort)."""
    b = ECY.box(c[0] - sx / 2, c[0] + sx / 2, c[1] - sy / 2, c[1] + sy / 2, c[2] - sz / 2, c[2] + sz / 2)
    return _fillet(b, b.edges(), min(r, 0.45 * min(sx, sy, sz))) if r > 0 else b


def cyl_z(d, z0, z1, x=0.0, y=0.0):
    return ECY.cyl((x, y, z0), (x, y, z1), d)


def ring_z(od, id_, z0, z1, x=0.0, y=0.0):
    return cyl_z(od, z0, z1, x, y) - cyl_z(id_, z0 - 1, z1 + 1, x, y)


def rrect_face_x(x, w, h, r, cy=0.0, cz=0.0):
    """Rounded rectangle in the plane x = const: width w along z, height h along y."""
    pl = bd.Plane(origin=(x, cy, cz), x_dir=(0, 0, 1), z_dir=(1, 0, 0))
    r = max(0.5, min(r, 0.49 * min(w, h)))
    return (pl * bd.RectangleRounded(w, h, r)).faces()[0]


def loft_x(x0, wh0, x1, wh1, r0, r1=None, cy0=0.0, cy1=0.0):
    f0 = rrect_face_x(x0, wh0[0], wh0[1], r0, cy0)
    f1 = rrect_face_x(x1, wh1[0], wh1[1], r1 if r1 is not None else r0, cy1)
    return bd.Solid.make_loft([f0.outer_wire(), f1.outer_wire()], ruled=True)


def headlamp_housing(x0, x1, rear_wh, front_wh, wall, r_rear=22.0, r_front=24.0):
    """Open-front shell lofted from the rear rectangle (x0) to the front opening (x1)."""
    outer = loft_x(x0, rear_wh, x1, front_wh, r_rear, r_front)
    inner = loft_x(x0 + wall, (rear_wh[0] - 2 * wall, rear_wh[1] - 2 * wall), x1 + 1.0,
                   (front_wh[0] - 2 * wall, front_wh[1] - 2 * wall), r_rear - wall, r_front - wall)
    return outer - inner


def headlamp_unit(rim_x, front_x, lens_wh, lens_r, back_x, back_wh):
    """Reflector body (rear) + rim + lens dome as one closed solid (the lens is a separate node)."""
    body = loft_x(back_x, back_wh, rim_x - 6.0, (lens_wh[0] - 4, lens_wh[1] - 4), 16.0, lens_r - 2)
    rim = loft_x(rim_x - 6.0, lens_wh, rim_x, lens_wh, lens_r)
    return ECY.union_all([body, rim])


def lens_dome_x(x0, x1, wh, r, shrink=0.82):
    """Lens: rounded rectangle at x0 lofted to a smaller one at x1 (bulge)."""
    return loft_x(x0, wh, x1, (wh[0] * shrink, wh[1] * shrink), r, r * shrink)


def signal_lamp(size, lens_len, lens_dir=1.0):
    """Turn-signal lamp housing (rounded box, centred at the origin) and its lens (on the +x end if lens_dir > 0)."""
    sx, sy, sz = size
    body = box_c(sx, sy, sz, r=6.0)
    xe = lens_dir * sx / 2
    lens = loft_x(xe - lens_dir * 0.0, (sz - 2, sy - 2), xe + lens_dir * lens_len, (sz * 0.7, sy * 0.7), 8.0, 6.0)
    return body, lens


def finned_block(sx, sy, sz, n_fins, fin_h, fin_t, ear_len=0.0, ear_t=4.0, hole_d=6.5):
    """Regulator body: box (x, y, z sizes) with fins on the -z face along x; mounting ears at both x ends (+z face
    flush).  Returns the solid; the ear holes (along z) are cut."""
    b = box_c(sx, sy, sz, r=2.0)
    parts = [b]
    pitch = sy / n_fins
    for k in range(n_fins):
        y = -sy / 2 + pitch * (k + 0.5)
        parts.append(ECY.box(-sx / 2 + 2, sx / 2 - 2, y - fin_t / 2, y + fin_t / 2, -sz / 2 - fin_h, -sz / 2 + 0.5))
    holes = []
    if ear_len > 0:
        for s in (-1, 1):
            x0, x1 = s * sx / 2 - s * 0.5, s * (sx / 2 + ear_len)
            parts.append(ECY.box(min(x0, x1), max(x0, x1), -12.0, 12.0, sz / 2 - ear_t, sz / 2))
            holes.append(cyl_z(hole_d, sz / 2 - ear_t - 1, sz / 2 + 1, x=s * (sx / 2 + ear_len / 2)))
    return ECY.cut_all(ECY.union_all(parts), holes)


def coil_body(sx, sy, sz, tower_d, tower_len, ear_t=8.0):
    """Ignition coil (dual output): body box (x along the backbone, y down = -y, z lateral), HT towers on both
    sides (along +-z, at the lower third), primary terminal block on top centre (between the bracket screws), mounting ears at both x ends."""
    b = box_c(sx, sy, sz, r=4.0)
    yt = -sy / 2 + 14.0
    parts = [b, cyl_z(tower_d, sz / 2 - 1, sz / 2 + tower_len, x=0.0, y=yt),
             cyl_z(tower_d, -sz / 2 + 1, -sz / 2 - tower_len, x=0.0, y=yt),
             ECY.box(-8, 8, sy / 2 - 0.5, sy / 2 + 6, -9, 9)]
    for s in (-1, 1):
        parts.append(ECY.box(min(s * (sx / 2 - 1), s * (sx / 2 + ear_t)), max(s * (sx / 2 - 1), s * (sx / 2 + ear_t)),
                             sy / 2 - 18, sy / 2, -10, 10))
    return ECY.union_all(parts)


def horn(d, depth):
    """Disc horn along +z (z = 0 back face): pot + front grille rim + boss at the back centre."""
    pot = cyl_z(d * 0.86, 0.0, depth * 0.7)
    front = cyl_z(d, depth * 0.55, depth)
    boss = cyl_z(16.0, -6.0, 0.5)
    snail = ECY.box(-d * 0.45, -d * 0.1, -d * 0.18, d * 0.18, depth * 0.1, depth * 0.62)
    h = ECY.union_all([pot, front, boss, snail])
    return h - cyl_z(d * 0.55, depth - 3.0, depth + 1.0)


def meter_case(case_d, bezel_d, depth, face_inset=4.0):
    """Speedometer along +z: case (z -depth..0), bezel ring at the face (z -6..0), dial recessed by face_inset."""
    case = cyl_z(case_d, -depth, -4.0)
    back = cyl_z(case_d * 0.7, -depth - 6.0, -depth + 1.0)
    bezel = ring_z(bezel_d, case_d - 10.0, -6.0, 0.0)
    rim_fill = cyl_z(case_d - 9.0, -6.0, -face_inset)
    return ECY.union_all([case, back, bezel, rim_fill])


def ignition_switch(body_d, bezel_d, length):
    """Along +z: body (z -length..-6), bezel / key face (z -6..0) with the key slot recessed."""
    body = cyl_z(body_d, -length, -5.0)
    bezel = cyl_z(bezel_d, -6.0, 0.0)
    sw = ECY.union_all([body, bezel, ECY.box(-10, 10, -body_d / 2 - 3, -body_d / 2 + 2, -length, -length + 18)])
    return ECY.cut_all(sw, [ECY.box(-1.6, 1.6, -7.0, 7.0, -3.0, 0.5), cyl_z(18.0, -1.2, 0.5)])


def grommet(od, id_, length, lip_od=None, lip_t=1.5):
    """Rubber grommet / cushion along +z (z 0..length) with optional lips at both ends."""
    g = ring_z(od, id_, 0.0, length)
    if lip_od:
        g = ECY.union_all([g, ring_z(lip_od, id_, 0.0, lip_t), ring_z(lip_od, id_, length - lip_t, length)])
    return g


def coil_spring(od, wire, length, turns):
    """Closed-form coil-spring stand-in: a stack of tori along +z (solid, closed, visually a spring)."""
    parts = []
    pitch = length / max(turns, 1)
    for k in range(int(turns)):
        z = wire / 2 + k * pitch
        t = bd.Solid.make_torus((od - wire) / 2, wire / 2, bd.Plane(origin=(0, 0, min(z, length - wire / 2))))
        parts.append(t)
    parts.append(cyl_z(od - 2 * wire + 0.6, 0.0, length))
    return ECY.union_all(parts)


def strip(p0, p1, w, t, nrm):
    """Flat bar from p0 to p1 (world mm), width w, thickness t along nrm (unit, perpendicular to p1 - p0)."""
    d = [p1[i] - p0[i] for i in range(3)]
    L = math.sqrt(sum(c * c for c in d))
    u = [c / L for c in d]
    side = [u[1] * nrm[2] - u[2] * nrm[1], u[2] * nrm[0] - u[0] * nrm[2], u[0] * nrm[1] - u[1] * nrm[0]]
    pl = bd.Plane(origin=tuple(p0), x_dir=tuple(side), z_dir=tuple(u))
    sec = (pl * bd.Rectangle(w, t)).faces()[0]
    return bd.extrude(sec, amount=L)


def tapered_body_x(x0, x1, y_base, h0, h1, w0, w1):
    """Tail-lamp body: base plane y = y_base, height h0 at x0 tapering to h1 at x1, width w0 -> w1."""
    f0 = rrect_face_x(x0, w0, h0, 6.0, cy=y_base + h0 / 2)
    f1 = rrect_face_x(x1, w1, h1, 4.0, cy=y_base + h1 / 2)
    return bd.Solid.make_loft([f0.outer_wire(), f1.outer_wire()], ruled=True)
