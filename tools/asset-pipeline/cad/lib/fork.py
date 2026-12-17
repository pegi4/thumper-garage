"""Telescopic (damper-rod) front-fork leg generators (build123d) - MODELING-PLAN 4 `fork.py`.

Every function takes plain millimetres that the caller pulled out of a ParamView (provenance is
recorded there) and returns a build123d Part in the LEG frame, APP-oriented:
    origin = the fork-axis foot point (point of the leg axis nearest the front axle),
    +Y = up the fork axis, +X = forward (perpendicular to the axis, toward the axle), +Z = rider's right.
`wheel.to_cad()` converts to the CAD frame at export.  Positions along the axis are called t (= local y).

Literals here are construction details no check depends on (chamfers, 0.2 mm clearances, the
visual groove of a ring) and are named where they occur.
"""
from __future__ import annotations

import math

import build123d as bd

from .wheel import cyl_z

EPS = 0.01


# ------------------------------------------------------------------ primitives (axis = local Y)
def revolve_y(pts, close=True):
    """Solid of revolution about local Y from a closed (r, y) polygon."""
    wire = bd.Polyline(*[(float(r), float(y), 0.0) for r, y in pts], close=close)
    return bd.revolve(bd.make_face(wire), bd.Axis.Y)


def cyl_y(r, y0, y1, x=0.0, z=0.0):
    lo, hi = min(y0, y1), max(y0, y1)
    return bd.Solid.make_cylinder(r, hi - lo, bd.Plane(origin=(x, lo, z), x_dir=(1, 0, 0), z_dir=(0, 1, 0)))


def tube_y(ri, ro, y0, y1):
    lo, hi = min(y0, y1), max(y0, y1)
    if ri <= 0:
        return revolve_y([(0, lo), (ro, lo), (ro, hi), (0, hi)])
    return revolve_y([(ri, lo), (ro, lo), (ro, hi), (ri, hi)])


def cyl_x(r, x0, x1, y=0.0, z=0.0):
    lo, hi = min(x0, x1), max(x0, x1)
    return bd.Solid.make_cylinder(r, hi - lo, bd.Plane(origin=(lo, y, z), x_dir=(0, 1, 0), z_dir=(1, 0, 0)))


def box(x0, x1, y0, y1, z0, z1):
    return bd.Pos((x0 + x1) / 2.0, (y0 + y1) / 2.0, (z0 + z1) / 2.0) * bd.Box(abs(x1 - x0), abs(y1 - y0), abs(z1 - z0))


def helix_y(r_mean, wire_d, y0, y1, coils, closed_ends=True):
    """Coil spring (round wire) along local Y from y0 to y1 (outer extent of the wire), `coils`
    active turns; closed_ends adds one dead turn at each end (pitch = wire_d)."""
    L = (y1 - y0) - wire_d
    if L <= 0:
        raise ValueError("spring shorter than its wire")
    dead = wire_d if closed_ends else 0.0
    turns = coils + (2 if closed_ends else 0)
    body_len = L - 2 * dead
    pitch = body_len / coils
    if pitch < wire_d * 1.02:
        raise ValueError(f"spring coil-bound: pitch {pitch:.2f} < wire {wire_d}")
    # one helix with the mean pitch (dead turns folded in: visual only; the solid length is exact)
    h = bd.Helix(pitch=L / turns, height=L, radius=r_mean)
    prof = bd.Plane(origin=h @ 0, z_dir=h % 0) * bd.Circle(wire_d / 2.0)
    s = bd.sweep(prof, path=h, is_frenet=True)
    return bd.Pos(0, y0 + wire_d / 2.0, 0) * (bd.Rot(-90, 0, 0) * s)


def torus_y(major_r, minor_r, y):
    return bd.Pos(0, y, 0) * (bd.Rot(-90, 0, 0) * bd.Solid.make_torus(major_r, minor_r))


# ------------------------------------------------------------------ steer-side (inner) parts
def inner_tube(*, od, wall, t0, t1, lip_t, lip_id, groove_t=None, groove_depth=0.0, groove_w=0.0):
    """Chromed inner tube t0..t1: wall `wall`, internal bottom shoulder lip_t long with bore lip_id
    (rebound-spring seat); optional external bushing groove at groove_t."""
    ro, ri = od / 2.0, od / 2.0 - wall
    pts = [(lip_id / 2.0, t0), (ro, t0)]
    if groove_t is not None and groove_depth > 0:
        pts += [(ro, groove_t), (ro - groove_depth, groove_t), (ro - groove_depth, groove_t + groove_w),
                (ro, groove_t + groove_w)]
    pts += [(ro, t1), (ri, t1), (ri, t0 + lip_t), (lip_id / 2.0, t0 + lip_t)]
    return revolve_y(pts)


def ring(ri, ro, t0, t1):
    return tube_y(ri, ro, t0, t1)


def fork_cap(*, tube_id, insert_len, flange_od, flange_t, hex_af, hex_h, t_top, oring_groove=0.0):
    """Fork top cap: threaded insert inside the tube (insert_len below t_top), flange on the tube
    top, hex above.  The O-ring groove (oring_groove deep) sits at the top of the insert."""
    ri = tube_id / 2.0 - 0.2
    pts = [(0, t_top - insert_len), (ri, t_top - insert_len)]
    if oring_groove:
        pts += [(ri, t_top - 4.5), (ri - oring_groove, t_top - 4.5), (ri - oring_groove, t_top - 1.5), (ri, t_top - 1.5)]
    pts += [(ri, t_top), (flange_od / 2.0, t_top), (flange_od / 2.0, t_top + flange_t), (0, t_top + flange_t)]
    cap = revolve_y(pts)
    hx = bd.extrude(bd.RegularPolygon(hex_af / 2.0, 6, major_radius=False), amount=hex_h)
    cap = cap + bd.Pos(0, t_top + flange_t, 0) * (bd.Rot(-90, 0, 0) * hx)
    return cap - cyl_y(hex_af * 0.22, t_top + flange_t + hex_h * 0.4, t_top + flange_t + hex_h + 1)


def spacer(*, od, wall, t0, t1):
    return tube_y(od / 2.0 - wall, od / 2.0, t0, t1)


# ------------------------------------------------------------------ slider (outer tube) parts
def slider_body(*, t0, t1, body_od, housing_od, housing_len, bore, seat_bore, seat_t0, seat_t1, seal_bore):
    """Upper (anodised) part of the outer tube, t0 (foot junction) .. t1 (top).  Bore `bore` for the
    inner-tube bushing, slide-metal seat bore seat_bore (seat_t0..seat_t1), seal bore above.
    The top housing_len is the seal housing (housing_od)."""
    th = t1 - housing_len
    pts = [(bore / 2.0, t0), (body_od / 2.0, t0), (body_od / 2.0, th - 4.0), (housing_od / 2.0, th),
           (housing_od / 2.0, t1), (seal_bore / 2.0, t1), (seal_bore / 2.0, seat_t1), (seat_bore / 2.0, seat_t1),
           (seat_bore / 2.0, seat_t0), (bore / 2.0, seat_t0)]
    return revolve_y(pts)


def slider_foot(*, t_bottom, t_floor, t_top, od, bore, bolt_hole_r, axle_x, axle_r, boss_r, boss_z0, boss_z1,
                split_holder=False, lugs=(), lug_hole_r=0.0, studs=()):
    """Lower casting of the outer tube: tube t_bottom..t_top (floor up to t_floor, bore above), the
    axle boss (radius boss_r about the axle line x = axle_x, t = 0, lateral extent boss_z0..boss_z1,
    leg-local z) with the axle bore, optional split for an axle holder (front half removed), and
    caliper lugs [(x, t, r, z0, z1)] with lug_hole_r bores (lateral)."""
    foot = cyl_y(od / 2.0, t_bottom, t_top)
    foot = foot - cyl_y(bore / 2.0, t_floor, t_top + 1.0)
    foot = foot - cyl_y(bolt_hole_r, t_bottom - 1.0, t_floor + 1.0)
    zl, zh = min(boss_z0, boss_z1), max(boss_z0, boss_z1)
    boss = cyl_z(boss_r, zl, zh, axle_x, 0.0) + box(0.0, axle_x, -boss_r, boss_r, zl, zh)
    boss = boss - cyl_y(bore / 2.0, t_floor, t_top + 1.0)
    foot = foot + boss
    if split_holder:
        foot = foot - box(axle_x, axle_x + boss_r + 2.0, -boss_r - 2.0, boss_r + 2.0, zl - 0.5, zh + 0.5)
        for (sx, st, sz, sr, slen) in studs:
            foot = foot + cyl_x(sr, sx - 1.0, sx + slen, st, sz)
    foot = foot - cyl_z(axle_r, zl - 1.0, zh + 1.0, axle_x, 0.0)
    for (lx, lt, lr, lz0, lz1) in lugs:
        a, b = min(lz0, lz1), max(lz0, lz1)
        lug = cyl_z(lr, a, b, lx, lt) + box(lx, 0.0, lt - lr, lt + lr, a, b)
        lug = lug - cyl_y(bore / 2.0, t_floor, t_top + 50.0) if lt - lr < t_top else lug
        foot = foot + lug - cyl_z(lug_hole_r, a - 1.0, b + 1.0, lx, lt)
    return foot


def slider_lug(*, lx, lt, lr, z0, z1, hole_r, body_r, bore):
    """Caliper lug on the anodised body (above the foot): boss along z + web to the tube."""
    a, b = min(z0, z1), max(z0, z1)
    lug = cyl_z(lr, a, b, lx, lt) + box(lx, -body_r * 0.5, lt - lr, lt + lr, a, b)
    lug = lug - cyl_y(bore / 2.0, lt - lr - 1, lt + lr + 1)
    return lug - cyl_z(hole_r, a - 1.0, b + 1.0, lx, lt)


def axle_holder(*, axle_x, axle_r, boss_r, z0, z1, studs, stud_hole_r, front_t):
    """Axle holder cap (front half of the split axle boss): half-cylinder boss_r + front flat,
    axle bore, stud holes along X."""
    zl, zh = min(z0, z1), max(z0, z1)
    h = cyl_z(boss_r, zl, zh, axle_x, 0.0) & box(axle_x, axle_x + boss_r + 1, -boss_r - 1, boss_r + 1, zl - 1, zh + 1)
    ears = box(axle_x, axle_x + front_t, -boss_r - 8.0, boss_r + 8.0, zl, zh)
    h = h + ears
    h = h - cyl_z(axle_r, zl - 1.0, zh + 1.0, axle_x, 0.0)
    for (st, sz) in studs:
        h = h - cyl_x(stud_hole_r, axle_x - 1.0, axle_x + boss_r + 2.0, st, sz)
    return h


def oil_lock_piece(*, od, bore, t0, length):
    pts = [(bore / 2.0, t0), (od / 2.0 - 1.0, t0), (od / 2.0, t0 + 1.0), (od / 2.0, t0 + length - 3.0),
           (od / 2.0 - 3.0, t0 + length), (bore / 2.0, t0 + length)]
    return revolve_y(pts)


def damper_cylinder(*, rod_od, rod_bore, head_od, t0, t_head0, t_head1, ring_groove_t, ring_groove_w,
                    ring_groove_d, thread_bore_r):
    """Damper rod ('CYLINDER'): tube rod_od from t0 (bottom, threaded for the cylinder bolt) to the
    piston head t_head0..t_head1 (head_od) with the piston-ring groove."""
    pts = [(thread_bore_r, t0), (rod_od / 2.0, t0), (rod_od / 2.0, t_head0), (head_od / 2.0, t_head0),
           (head_od / 2.0, ring_groove_t), (head_od / 2.0 - ring_groove_d, ring_groove_t),
           (head_od / 2.0 - ring_groove_d, ring_groove_t + ring_groove_w), (head_od / 2.0, ring_groove_t + ring_groove_w),
           (head_od / 2.0, t_head1), (rod_bore / 2.0, t_head1), (rod_bore / 2.0, t0 + 14.0), (thread_bore_r, t0 + 14.0)]
    cyl = revolve_y(pts)
    # oil holes through the rod wall below the head (visual)
    for k in range(2):
        cyl = cyl - cyl_x(1.6, -rod_od, rod_od, t_head0 - 12.0 - 10.0 * k, 0.0)
    return cyl


def lip_seal(*, d, D, B, t_face, into=-1.0):
    """Radial oil seal d x D x B along Y: face at t_face, body toward `into` (-1 = down)."""
    sec = (D - d) / 2.0
    tb = t_face + into * B
    pts = [(D / 2.0 - sec * 0.25, tb), (D / 2.0, tb), (D / 2.0, t_face), (d / 2.0 + sec * 0.15, t_face),
           (d / 2.0, t_face + into * B * 0.45), (d / 2.0 + sec * 0.35, tb)]
    return revolve_y(pts)


def dust_seal(*, d, D, h, t0, flange_od):
    """Fork dust seal: press-in body (D) in the seal bore from t0 - h*0.6 .. t0, flange on the slider
    top, wiper lip on the tube above."""
    tb = t0 - h * 0.6
    pts = [(D / 2.0 - 2.0, tb), (D / 2.0, tb), (D / 2.0, t0), (flange_od / 2.0, t0), (flange_od / 2.0, t0 + 2.5),
           (d / 2.0 + 3.0, t0 + h * 0.4), (d / 2.0, t0 + h * 0.4), (d / 2.0, t0 + h * 0.2), (d / 2.0 + 2.5, tb + 1.0)]
    return revolve_y(pts)


def boot(*, cuff_lo, cuff_hi, t_b0, t_b1, od, r_in, pitch, wall):
    """Fork gaiter: lower cuff (ri, ro, t0, t1), bellows t_b0..t_b1 (outer radius od/2, valleys at
    r_in), upper cuff (ri, ro, t0, t1).  One closed revolve profile (outer zigzag + inner offset)."""
    ro = od / 2.0
    n = max(2, int(round((t_b1 - t_b0) / pitch)))
    p = (t_b1 - t_b0) / n
    outer = [(cuff_lo[1], cuff_lo[2]), (cuff_lo[1], cuff_lo[3])]
    outer.append((r_in + wall, t_b0))
    for k in range(n):
        outer.append((ro, t_b0 + (k + 0.5) * p))
        outer.append((r_in + wall, t_b0 + (k + 1) * p))
    outer += [(cuff_hi[1], cuff_hi[2]), (cuff_hi[1], cuff_hi[3])]
    inner = [(cuff_hi[0], cuff_hi[3]), (cuff_hi[0], cuff_hi[2]), (r_in, t_b1)]
    for k in range(n - 1, -1, -1):
        inner.append((ro - wall, t_b0 + (k + 0.5) * p))
        inner.append((r_in, t_b0 + k * p))
    inner += [(cuff_lo[0], cuff_lo[3]), (cuff_lo[0], cuff_lo[2])]
    return revolve_y(outer + inner)


def band(*, ri, width, thk, t, lug_len=6.0, lug_side=-1.0):
    """Hose-clamp style band: ring + tab (screw housing) toward lug_side*x."""
    b = tube_y(ri, ri + thk, t - width / 2.0, t + width / 2.0)
    x = lug_side * (ri + thk / 2.0)
    tab = box(min(x, x + lug_side * lug_len), max(x, x + lug_side * lug_len), t - width / 2.0, t + width / 2.0,
              -3.0, 3.0)
    return b + tab


def boot_guide(*, ri, ro, t0, length, lug_x, lug_w, lug_t, bolt_r, slit_w, extra_lug=None):
    """Boot guide collar (clamps round the slider top): ring + clamp lug at the rear (x<0) with the
    lateral bolt bore and the split; optional extra lug (x, t, z, size) for a hose clamp."""
    g = tube_y(ri, ro, t0, t0 + length)
    lug = box(lug_x, -ri + 1.0, t0, t0 + length, -lug_w / 2.0, lug_w / 2.0)
    g = g + lug
    g = g - cyl_y(ri, t0 - 1, t0 + length + 1)
    g = g - box(lug_x - 1.0, -ri + 2.0, t0 - 1, t0 + length + 1, -slit_w / 2.0, slit_w / 2.0)
    g = g - cyl_z(bolt_r, -lug_w, lug_w, (lug_x - ri) / 2.0 + 0.0, t0 + length / 2.0)
    if extra_lug:
        ex, et, ez, es = extra_lug
        tab = box(ex - es / 2.0, ex + es / 2.0, et - es / 2.0, et + es / 2.0, ez - lug_t / 2.0, ez + lug_t / 2.0)
        g = g + tab + box(-ri - 1, ex, et - es / 2.0, et + es / 2.0, ez - lug_t / 2.0, ez + lug_t / 2.0) - \
            cyl_y(ri, t0 - 1, t0 + length + 1)
    return g
