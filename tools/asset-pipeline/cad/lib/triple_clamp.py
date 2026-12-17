"""Steering stem / triple-clamp generators (build123d) - MODELING-PLAN 4 `triple_clamp.py`.

Plain millimetres in, build123d Parts out, in the STEM frame, APP-oriented:
    origin = a point of the steering axis (the caller's rig origin), +Y = up the steering axis,
    +X = forward (perpendicular to the axis, in the bike's plane), +Z = rider's right.
Positions along the axis are called v (= local y).  Fork-leg axes are lines x = fork_x, z = +-fork_z.
Literals are construction details (chamfers, slit widths, 0.2 mm bore clearances).
"""
from __future__ import annotations

import math

import build123d as bd

from .fork import box, cyl_x, cyl_y, revolve_y, tube_y
from .wheel import cyl_z


def _plate(circles, v0, v1):
    """Convex plate between v0 and v1 whose outline is the hull of circles [(x, z, r)]."""
    sk = None
    for (x, z, r) in circles:
        c = bd.Pos(x, -z) * bd.Circle(r)
        sk = c if sk is None else sk + c
    hull = bd.make_hull(sk.edges())
    solid = bd.extrude(hull, amount=v1 - v0)
    # sketch (u, w) = (x, -z), extrude +Z  ->  Rx(-90): (x, y, z) -> (x, z, -y) = app (x, v, z)
    return bd.Pos(0, v0, 0) * (bd.Rot(-90, 0, 0) * solid)


def upper_bracket(*, fork_x, fork_z, fork_d, boss_od, stem_d, stem_boss_od, v0, v1, holder_pts, holder_hole_r,
                  ear_len, ear_w, pinch_bolt_r, slit_w):
    """Upper bracket (HEAD, STEERING STEM): plate v0..v1, fork bores fork_d at (fork_x, +-fork_z),
    stem bore stem_d at x = 0, handlebar-holder holes at holder_pts [(x, z)], pinch ears at the rear
    of each fork boss with a lateral slit and a fore-aft pinch bolt bore."""
    circles = [(fork_x, s * fork_z, boss_od / 2.0) for s in (-1, 1)] + [(0.0, 0.0, stem_boss_od / 2.0)]
    circles += [(x, z, holder_hole_r + 9.0) for (x, z) in holder_pts]
    b = _plate(circles, v0, v1)
    for s in (-1, 1):
        zc = s * fork_z
        # ear behind the boss, slit from the bore to the ear end (plane z = zc), bolt across (along z)
        xe = fork_x - boss_od / 2.0 - ear_len
        b = b + box(xe, fork_x - fork_d / 2.0, v0, v1, zc - ear_w / 2.0, zc + ear_w / 2.0)
        b = b - box(xe - 1.0, fork_x - fork_d / 2.0 + 1.0, v0 - 1, v1 + 1, zc - slit_w / 2.0, zc + slit_w / 2.0)
        b = b - cyl_z(pinch_bolt_r, zc - ear_w, zc + ear_w, xe + ear_len * 0.5, (v0 + v1) / 2.0)
        b = b - cyl_y(fork_d / 2.0, v0 - 1, v1 + 1, fork_x, zc)
    b = b - cyl_y(stem_d / 2.0, v0 - 1, v1 + 1)
    for (x, z) in holder_pts:
        b = b - cyl_y(holder_hole_r, v0 - 1, v1 + 1, x, z)
    return b


def lower_bracket_stem(*, fork_x, fork_z, fork_d, boss_od, stem_boss_od, v_bot, v_top, web_t, stem_d, stem_bore,
                       v_stem_top, thread_d, v_thread0, ear_len, ear_w, pinch_bolt_r, slit_w, pinch_v,
                       seat_v1=None, seat_od=None):
    """Lower bracket (BRACKET, UNDER) with the steering stem pressed/welded in: fork bosses
    v_bot..v_top, web plate v_top - web_t .. v_top, stem boss, stem tube stem_d up to v_thread0 then
    thread_d up to v_stem_top (bore stem_bore), rear pinch ears with two lateral bolts each
    (pinch_v = their v positions).  Optional bearing seat collar (OD seat_od) from the bracket top
    v_top up to seat_v1, where the lower bearing's inner race sits (dust-seal land)."""
    circles = [(fork_x, s * fork_z, boss_od / 2.0) for s in (-1, 1)] + [(0.0, 0.0, stem_boss_od / 2.0)]
    b = _plate(circles, v_top - web_t, v_top)
    for s in (-1, 1):
        zc = s * fork_z
        b = b + cyl_y(boss_od / 2.0, v_bot, v_top, fork_x, zc)
        xe = fork_x - boss_od / 2.0 - ear_len
        b = b + box(xe, fork_x - fork_d / 2.0, v_bot, v_top, zc - ear_w / 2.0, zc + ear_w / 2.0)
        b = b - box(xe - 1.0, fork_x - fork_d / 2.0 + 1.0, v_bot - 1, v_top + 1, zc - slit_w / 2.0, zc + slit_w / 2.0)
        for pv in pinch_v:
            b = b - cyl_z(pinch_bolt_r, zc - ear_w, zc + ear_w, xe + ear_len * 0.5, pv)
        b = b - cyl_y(fork_d / 2.0, v_bot - 1, v_top + 1, fork_x, zc)
    b = b + cyl_y(stem_boss_od / 2.0, v_top - web_t - 6.0, v_top)
    stem = revolve_y([(stem_bore / 2.0, v_top - web_t - 6.0), (stem_d / 2.0, v_top - web_t - 6.0),
                      (stem_d / 2.0, v_thread0), (thread_d / 2.0, v_thread0), (thread_d / 2.0, v_stem_top),
                      (stem_bore / 2.0, v_stem_top)])
    b = b + stem
    if seat_v1 is not None and seat_od and seat_v1 > v_top + 0.05:
        b = b + tube_y(stem_d / 2.0 - 0.5, seat_od / 2.0, v_top - 0.5, seat_v1)
    b = b - cyl_y(stem_bore / 2.0, v_top - web_t - 7.0, v_stem_top + 1)
    return b


def ring_nut(*, d, od, h, v0, slots=4, slot_w=4.0, slot_d=2.5):
    """Slotted steering (ring) nut on thread d, od x h, bottom face at v0."""
    n = tube_y(d / 2.0, od / 2.0, v0, v0 + h)
    for k in range(slots):
        n = n - (bd.Rot(0, 360.0 * k / slots, 0) * box(od / 2.0 - slot_d, od / 2.0 + 1, v0 - 1, v0 + h + 1,
                                                       -slot_w / 2.0, slot_w / 2.0))
    return n


def hex_nut(*, d, af, h, v0, flange_od=None, flange_h=0.0):
    hx = bd.extrude(bd.RegularPolygon(af / 2.0, 6, major_radius=False), amount=h)
    n = bd.Pos(0, v0, 0) * (bd.Rot(-90, 0, 0) * hx)
    n = n & revolve_y([(0, v0), (af / 2.0 * 1.12, v0), (af / 2.0 * 1.12, v0 + h - 1.5), (af / 2.0 * 0.96, v0 + h),
                       (0, v0 + h)])
    if flange_od:
        n = n + tube_y(0.0, flange_od / 2.0, v0, v0 + flange_h)
    return n - cyl_y(d / 2.0, v0 - 1, v0 + h + 1)


def stem_cap(*, od, h, v0, plug_d=None, plug_h=0.0):
    """Plastic cap (OD od) on the stem top: flat disc with rounded edge, optional plug into the bore."""
    c = revolve_y([(0, v0), (od / 2.0, v0), (od / 2.0, v0 + h * 0.6), (od / 2.0 - h * 0.4, v0 + h), (0, v0 + h)])
    if plug_d:
        c = c + cyl_y(plug_d / 2.0, v0 - plug_h, v0 + 0.1)
    return c


def holder_lower(*, x, z, v0, v_axis, bar_d, width, depth, bolt_hole_r, stud_r, stud_len):
    """Lower handlebar holder (riser): block width (lateral) x depth (fore-aft) from v0 to the bar
    axis, saddle for the bar, through hole for the mounting bolt (bolt_hole_r)."""
    h = box(x - depth / 2.0, x + depth / 2.0, v0, v_axis, z - width / 2.0, z + width / 2.0)
    h = bd.fillet(h.edges().filter_by(bd.Axis.Y), min(width, depth) * 0.18)
    h = h - cyl_z(bar_d / 2.0, z - width, z + width, x, v_axis)
    h = h - cyl_y(bolt_hole_r, v0 - 1, v_axis + 1, x, z)
    return h


def holder_upper(*, x, z, v_axis, bar_d, width, depth, thk, bolt_dx, bolt_hole_r):
    """Upper handlebar holder (cap): half ring over the bar + two flats with bolt holes at
    x +- bolt_dx (bolts along -Y)."""
    ro = bar_d / 2.0 + thk
    cap = cyl_z(ro, z - width / 2.0, z + width / 2.0, x, v_axis) & box(x - depth, x + depth, v_axis, v_axis + ro + 1,
                                                                        z - width, z + width)
    cap = cap + box(x - depth / 2.0, x + depth / 2.0, v_axis, v_axis + thk + 2.0, z - width / 2.0, z + width / 2.0)
    cap = cap - cyl_z(bar_d / 2.0, z - width, z + width, x, v_axis)
    for sx in (-1, 1):
        cap = cap - cyl_y(bolt_hole_r, v_axis - 1, v_axis + ro + 2, x + sx * bolt_dx, z)
    return cap


def rubber_bush(*, ri, ro, h, v0, x=0.0, z=0.0):
    r = revolve_y([(ri, v0), (ro - 1.0, v0), (ro, v0 + 1.0), (ro, v0 + h - 1.0), (ro - 1.0, v0 + h), (ri, v0 + h)])
    return bd.Pos(x, 0, z) * r


def fork_cover(*, fork_d, ring_od, ring_h, v_top_ring, v_bot_ring, strap_w, strap_t, ear_x, ear_h, ear_hole_r,
               side_sign):
    """Headlamp-housing bracket ('COVER, FORK'): two rings round the inner tube (rubber dampers
    inside, ring bore = ring_od - 2*strap_t), joined by a front strap, with a forward ear (headlamp
    mount) at mid-height.  Leg frame (axis = local Y at x = 0)."""
    ri = ring_od / 2.0 - strap_t
    c = tube_y(ri, ring_od / 2.0, v_bot_ring, v_bot_ring + ring_h) + tube_y(ri, ring_od / 2.0, v_top_ring - ring_h,
                                                                             v_top_ring)
    c = c + box(ri - 0.5, ri + strap_t, v_bot_ring, v_top_ring, -strap_w / 2.0, strap_w / 2.0)
    vm = (v_bot_ring + v_top_ring) / 2.0
    ear = box(ri, ear_x, vm - ear_h / 2.0, vm + ear_h / 2.0, -strap_t / 2.0, strap_t / 2.0)
    ear = ear - cyl_z(ear_hole_r, -20, 20, ear_x - 8.0, vm)
    c = c + ear
    return c - cyl_y(ri, v_bot_ring - 1, v_top_ring + 1)


def flat_bracket(pts, thk, width, hole_r=None, hole_at=None):
    """Strip bracket of thickness thk (along local z) and width `width` following the (x, v) polyline
    pts in the plane z = 0; optional hole at hole_at (x, v)."""
    part = None
    for (x0, v0), (x1, v1) in zip(pts[:-1], pts[1:]):
        L = ((x1 - x0) ** 2 + (v1 - v0) ** 2) ** 0.5
        ang = math.degrees(math.atan2(v1 - v0, x1 - x0))
        seg = bd.Pos((x0 + x1) / 2.0, (v0 + v1) / 2.0, 0) * bd.Rot(0, 0, ang) * bd.Box(L + width, width, thk)
        part = seg if part is None else part + seg
    if hole_r and hole_at:
        part = part - cyl_z(hole_r, -thk, thk, hole_at[0], hole_at[1])
    return part


def cable_clip(*, w, h, t):
    """Small spring-steel cable clip (CLIP 51288): U loop + tongue, z = 0 plane."""
    u = box(-w / 2.0, w / 2.0, 0, h, -t / 2.0, t / 2.0) - box(-w / 2.0 + t, w / 2.0 - t, t, h + 1, -t, t)
    return u + box(-w / 2.0, w / 2.0 + 6.0, 0, t, -t * 3, t * 3)
