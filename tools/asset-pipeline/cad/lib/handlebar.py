"""Handlebar + handlebar-control generators (build123d) - MODELING-PLAN 4 `handlebar.py`.

Plain millimetres in, build123d Parts out, APP-oriented (+X forward, +Y up, +Z rider's right).
  * handlebar(): in the BAR frame (origin = bar centre between the holders, axes = app axes).
  * every control (grip, switch housing, perch, lever, knuckle cover, mirror, bar-end weight) is
    built for the RIGHT-hand side in its CLAMP frame: origin on the bar axis at the clamp centre,
    +Z = along the bar, outboard; mirror() gives the left-hand part (mirror about the z = 0 plane).
Literals are construction details (fillets, 0.2 mm clearances, knurl depth) no check reads.
"""
from __future__ import annotations

import math

import build123d as bd

from .fork import box, cyl_x, cyl_y
from .wheel import cyl_z, tube_z, revolve_rz, cyl_between


def mirror_z(part):
    """Left-hand copy of a right-hand part (mirror about the bike's centre plane z = 0)."""
    return bd.mirror(part, bd.Plane.XY)


# ------------------------------------------------------------------ bar
def handlebar(*, pts, od, wall, bend_r):
    """Tube od x wall swept along the polyline pts (bar frame, mm) with bend radius bend_r at
    every interior vertex."""
    path = bd.FilletPolyline(*[tuple(map(float, p)) for p in pts], radius=bend_r)
    e0 = path.edges()[0]
    plane = bd.Plane(origin=e0 @ 0, z_dir=e0 % 0)
    prof = plane * (bd.Circle(od / 2.0) - bd.Circle(od / 2.0 - wall))
    bar = bd.sweep(prof, path=path, transition=bd.Transition.ROUND)
    return bar


# ------------------------------------------------------------------ bar-end
def bar_end_weight(*, od, z_in, z_out, bore_r, cb_r, cb_depth):
    """Bar-end balancer (RH, clamp frame = bar axis, z outboard): cylinder z_in..z_out, through bore,
    counterbore cb_r x cb_depth from the outer face (screw head + washer recess)."""
    w = revolve_rz([(bore_r, z_in), (od / 2.0 - 1.0, z_in), (od / 2.0, z_in + 1.0), (od / 2.0, z_out - 2.0),
                    (od / 2.0 - 2.0, z_out), (cb_r, z_out), (cb_r, z_out - cb_depth), (bore_r, z_out - cb_depth)])
    return w


def expander(*, od, bore_r, z0, z1):
    """Rubber expander inside the bar end (slotted sleeve)."""
    e = tube_z(bore_r, od / 2.0, z0, z1)
    return e - box(-0.8, od, -od, od, z0 + 3.0, z1 + 1) if False else e


def balancer_nut(*, od, bore_r, h, z0):
    """Expander nut (wedge cone) inside the bar: truncated cone z0..z0 + h."""
    return revolve_rz([(bore_r, z0), (od / 2.0, z0), (od / 2.0 * 0.85, z0 + h), (bore_r, z0 + h)])


# ------------------------------------------------------------------ grips
def grip(*, bar_d, od, z0, z1, flange_od, flange_t, throttle=False, tube_t=1.2, ribs=8):
    """Rubber grip z0 (inboard, flange) .. z1 (outboard), on the bar (left) or on the throttle tube
    (right: bore = bar_d + 2 tube_t, the tube's cable drum is part of the grip node)."""
    bore = bar_d / 2.0 + (tube_t + 0.2 if throttle else 0.0)
    g = revolve_rz([(bore, z0), (flange_od / 2.0, z0), (flange_od / 2.0, z0 + flange_t),
                    (od / 2.0 - 1.0, z0 + flange_t + 3.0), (od / 2.0, z0 + flange_t + 6.0), (od / 2.0, z1 - 4.0),
                    (od / 2.0 - 2.5, z1), (bore, z1)])
    # waffle grooves (visual)
    for k in range(ribs):
        zz = z0 + flange_t + 10.0 + k * (z1 - z0 - flange_t - 18.0) / max(1, ribs - 1)
        g = g - tube_z(od / 2.0 - 0.8, od / 2.0 + 1.0, zz - 1.0, zz + 1.0)
    if throttle:
        tube = tube_z(bar_d / 2.0 + 0.2, bar_d / 2.0 + 0.2 + tube_t, z0 - 14.0, z1 - 0.5)
        drum = tube_z(bar_d / 2.0 + 0.2, bar_d / 2.0 + 9.0, z0 - 14.0, z0 - 4.0)
        g = g + tube + drum
    return g


# ------------------------------------------------------------------ switch housings / throttle case
def clam_housing(*, bar_d, z0, z1, depth, height, x_c, y_c, fillet_r, buttons=()):
    """Two-piece handlebar housing as one solid: rounded box z0..z1, depth (x) x height (y) centred
    at (x_c, y_c), bar bore through.  buttons: [(x, y, z, r, h, axis)] bosses."""
    hsg = box(x_c - depth / 2.0, x_c + depth / 2.0, y_c - height / 2.0, y_c + height / 2.0, min(z0, z1), max(z0, z1))
    try:
        hsg = bd.fillet(hsg.edges(), fillet_r)
    except Exception:
        pass
    for (bx, by, bz, br, bh, ax) in buttons:
        if ax == "x":
            hsg = hsg + cyl_x(br, bx, bx + bh, by, bz)
        else:
            hsg = hsg + cyl_y(br, by, by + bh, bx, bz)
    return hsg - cyl_z(bar_d / 2.0 + 0.2, z0 - 1, z1 + 1)


# ------------------------------------------------------------------ levers / perch
def lever(*, pivot, eye_r, eye_h, path, w, t, ball_r):
    """Hand lever: pivot eye (axis along Y, radius eye_r, height eye_h, centred at pivot) and a blade
    of section w (along y) x t (horizontal) swept along `path` (points from the eye outward), ball
    tip ball_r."""
    px, py, pz = pivot
    eye = cyl_y(eye_r, py - eye_h / 2.0, py + eye_h / 2.0, px, pz)
    pts = [tuple(map(float, p)) for p in path]
    pl = bd.FilletPolyline(*pts, radius=25.0) if len(pts) > 2 else bd.Polyline(*pts)
    e0 = pl.edges()[0]
    d = e0 % 0
    plane = bd.Plane(origin=e0 @ 0, z_dir=d, x_dir=(0, 1, 0) if abs(d.Y) < 0.9 else (1, 0, 0))
    prof = plane * bd.RectangleRounded(w, t, min(w, t) * 0.45)
    blade = bd.sweep(prof, path=pl, transition=bd.Transition.ROUND)
    tip = bd.Pos(*pts[-1]) * bd.Sphere(ball_r)
    hole = cyl_y(3.2, py - eye_h, py + eye_h, px, pz)
    return eye + blade + tip - hole


def perch(*, bar_d, width, wall, pivot, boss_r, boss_h, adj_at, adj_r, adj_len, bolt_x, bolt_dy):
    """Clutch-lever holder: clamp ring (bar_d, wall, width along z, centred at z = 0), arm to the
    pivot boss (axis along Y at `pivot`), cable-adjuster boss (along +z at adj_at) and the clamp split
    with the bolt (along X at x = bolt_x, y = +-bolt_dy)."""
    ro = bar_d / 2.0 + wall
    p = tube_z(bar_d / 2.0 + 0.1, ro, -width / 2.0, width / 2.0)
    px, py, pz = pivot
    arm = box(0.0, px, -boss_h / 2.0 + py, boss_h / 2.0 + py, pz - boss_r, min(width / 2.0, pz + boss_r))
    p = p + arm + cyl_y(boss_r, py - boss_h / 2.0, py + boss_h / 2.0, px, pz)
    ax, ay, az = adj_at
    p = p + cyl_z(adj_r, az - adj_len, az, ax, ay) + box(ro - 2.0, ax, ay - adj_r, ay + adj_r, az - adj_len, az)
    p = p + box(-ro - 6.0, -ro + 2.0, -bolt_dy - 5.0, bolt_dy + 5.0, -width / 2.0, width / 2.0)
    p = p - box(-ro - 7.0, 0.0, -0.8, 0.8, -width, width)
    p = p - cyl_y(3.2, py - boss_h, py + boss_h, px, pz)
    p = p - cyl_z(bar_d / 2.0 + 0.1, -width, width)
    return p


def cable_adjuster(*, od, length, z0, at):
    """Cable adjuster (knurled sleeve) along +z from z0 at (x, y)."""
    x, y = at
    a = cyl_z(od / 2.0, z0, z0 + length, x, y)
    return a - cyl_z(od / 2.0 * 0.45, z0 - 1, z0 + length + 1, x, y)


def thin_nut_z(*, od, bore_r, h, z0, at, flats=True):
    x, y = at
    n = cyl_z(od / 2.0, z0, z0 + h, x, y)
    if flats:
        n = n - box(x + od * 0.42, x + od, y - od, y + od, z0 - 1, z0 + h + 1) - \
            box(x - od, x - od * 0.42, y - od, y + od, z0 - 1, z0 + h + 1)
    return n - cyl_z(bore_r, z0 - 1, z0 + h + 1, x, y)


# ------------------------------------------------------------------ knuckle cover, mirror, switches
def knuckle_cover(*, pts_xz, y0, y1, thk, inner_tab, outer_ring):
    """Hand guard shell: a thk-thick wall following the top-view polyline pts_xz [(x, z), ...] from y0
    to y1 (rounded at the vertices), an inner mounting tab (x, y, z, size, hole_r) and an outer ring
    clamp around the bar-end weight (z0, z1, ri) at the bar axis."""
    shell = None
    for (x0, z0), (x1, z1) in zip(pts_xz[:-1], pts_xz[1:]):
        L = math.hypot(x1 - x0, z1 - z0)
        ang = math.degrees(math.atan2(x1 - x0, z1 - z0))
        seg = bd.Pos((x0 + x1) / 2.0, (y0 + y1) / 2.0, (z0 + z1) / 2.0) * bd.Rot(0, ang, 0) * \
            bd.Box(thk, y1 - y0, L)
        shell = seg if shell is None else shell + seg
    for (x, z) in pts_xz[1:-1]:
        shell = shell + cyl_y(thk / 2.0, y0, y1, x, z)
    tx, ty, tz, ts, th = inner_tab
    tab = box(tx - ts / 2.0, tx + ts / 2.0, ty, ty + 3.0, tz - ts / 2.0, tz + ts / 2.0)
    fx, fz = pts_xz[0]
    tab = tab + box(min(tx, fx) - 2.0, max(tx, fx) + 2.0, ty, ty + 3.0, min(tz, fz) - 4.0, max(tz, fz) + 4.0)
    tab = tab - cyl_y(th, ty - 1, ty + 4, tx, tz)
    rz0, rz1, rri = outer_ring
    ring = tube_z(rri, rri + 3.0, rz0, rz1)
    lx, lz = pts_xz[-1]
    link = box(min(lx, rri) - 1.0, max(lx, rri + 3.0) + 1.0, -5.0, 5.0, rz0, rz1)
    return shell + tab + ring + link - cyl_z(rri, rz0 - 1, rz1 + 1)


def mirror(*, base, top, head_w, head_h, head_d, stem_d, base_d, base_h):
    """Rear-view mirror: threaded base (base_d x base_h, along +Y from `base`), stem rod to the head
    bottom, rectangular head (lateral head_w x head_h x head_d) whose top centre is `top`."""
    bx, by, bz = base
    tx, ty, tz = top
    b = cyl_y(base_d / 2.0, by, by + base_h, bx, bz) + bd.Pos(bx, by + base_h, bz) * bd.Sphere(base_d / 2.0 * 1.1)
    hb = (tx, ty - head_h * 0.9, tz)
    stem = cyl_between((bx, by + base_h, bz), hb, stem_d / 2.0)
    head = bd.Pos(tx, ty - head_h / 2.0, tz) * bd.Box(head_d, head_h, head_w)
    try:
        head = bd.fillet(head.edges().filter_by(bd.Axis.X), min(head_w, head_h) * 0.18)
    except Exception:
        pass
    glass = bd.Pos(tx - head_d / 2.0 - 0.6, ty - head_h / 2.0, tz) * bd.Box(1.2, head_h * 0.86, head_w * 0.86)
    return b + stem + head - glass


def small_box(*, c, size, fillet_r=1.0):
    x, y, z = c
    b = bd.Pos(x, y, z) * bd.Box(*size)
    try:
        return bd.fillet(b.edges(), fillet_r)
    except Exception:
        return b
