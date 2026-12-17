"""Mono-shock absorber generators (build123d): eye + head + body, piggyback reservoir, preload
adjuster, coil spring (closed + ground ends), shaft, bump rubber, lower spring seat, clevis.

Shock-local frame (app orientation about the node origin): origin = upper-eye centre, the shock
axis runs along local -Y (towards the lower mount), local +X is the in-plane normal (forward on a
forward-leaning shock), local Z = the mount-bolt axis (app Z).  Positions along the axis are given
as s = distance from the upper eye centre (y = -s).  The lower parts (`lower_*`) are modelled about
the STANDARD clevis hole (origin there, s measured upward as y = +u) so the runtime can slide that
group along the axis by the shock compression.

All arguments are plain mm numbers pulled from a ParamView by the caller (no dimension lives here).
"""
from __future__ import annotations

import math

import build123d as bd


def _cyl_y(r, s0, s1, x=0.0, z=0.0):
    """Cylinder along the shock axis between s0 and s1 (y = -s)."""
    lo, hi = min(-s0, -s1), max(-s0, -s1)
    return bd.Solid.make_cylinder(r, hi - lo, bd.Plane(origin=(x, lo, z), z_dir=(0, 1, 0)))


def _tube_y(ri, ro, s0, s1, x=0.0):
    return _cyl_y(ro, s0, s1, x) - _cyl_y(ri, s0 - 1, s1 + 1, x) if ri > 0 else _cyl_y(ro, s0, s1, x)


def _cyl_z(r, z0, z1, x=0.0, y=0.0):
    lo, hi = min(z0, z1), max(z0, z1)
    return bd.Solid.make_cylinder(r, hi - lo, bd.Plane(origin=(x, y, lo), z_dir=(0, 0, 1)))


def upper(*, eye_od, eye_w, eye_bore, head_od, head_len, body_od, body_end, collar_od=None, collar_s=None, head_s=None):
    """Eye boss + head casting + damper body (one casting in the model).

    head_s: distance from the eye centre down the axis to the head casting's top face (default eye_od / 4); the
    eye boss and the neck alone pass between the frame bracket plates above it."""
    eye = _cyl_z(eye_od / 2.0, -eye_w / 2.0, eye_w / 2.0)
    head = _cyl_y(head_od / 2.0, eye_od * 0.25 if head_s is None else head_s, head_len)
    neck = bd.Box(eye_od * 0.8, eye_od * 0.5, eye_w * 0.9).moved(bd.Location((0, -eye_od * 0.35, 0)))
    body = _cyl_y(body_od / 2.0, head_len - 2.0, body_end - 4.0)
    out = eye + neck + head + body
    if collar_od and collar_s:                          # threaded preload collar region (thread not modelled)
        out = out + _cyl_y(collar_od / 2.0, collar_s[0], collar_s[1])
    # stepped seal head at the body bottom (shaft guide); its face at body_end is the bump-stop face
    out = out + _cyl_y(body_od / 2.0 - 3.0, body_end - 4.0, body_end)
    out = out - _cyl_z(eye_bore / 2.0, -eye_w, eye_w)
    return out


def eye_bush(*, bore, od, width):
    """Rubber/steel bush in the upper eye (the 10 mm bolt runs in it)."""
    return _cyl_z(od / 2.0, -width / 2.0, width / 2.0) - _cyl_z(bore / 2.0, -width, width)


def reservoir(*, od, length, offset, top, head_od, head_len, adjuster=True):
    """Piggyback reservoir parallel to the body at local x = -offset, joined to the head by a web."""
    r = od / 2.0
    can = _cyl_y(r, top + r * 0.4, top + length - r * 0.3, x=-offset)
    cap_t = bd.Pos(-offset, -(top + r * 0.4), 0) * bd.Sphere(r) & _cyl_y(r + 1, top, top + r * 0.4 + 0.01, x=-offset)
    cap_b = _cyl_y(r - 2.5, top + length - r * 0.3 - 0.01, top + length, x=-offset)
    web_w = min(od * 0.7, head_od * 0.7)
    web = bd.Box(offset, r * 1.2, web_w).moved(bd.Location((-offset / 2.0, -(top + r * 0.7), 0)))
    out = can + cap_t + cap_b + web
    if adjuster:                                        # damping adjuster knob at the reservoir bottom (SM 5-46)
        out = out + _cyl_y(r * 0.35, top + length, top + length + 8.0, x=-offset)
    return out


def adjuster_ring(*, bore, od, t, s_seat, notches=8):
    """Castellated preload adjuster ring + lock ring; its lower face is the spring top seat (s_seat)."""
    ring = _tube_y(bore / 2.0, od / 2.0, s_seat - t, s_seat)
    for k in range(notches):
        a = 360.0 * k / notches
        n = bd.Pos(0, -(s_seat - t * 0.62), 0) * bd.Rot(0, a, 0) * bd.Box(od, t * 0.5, 5.0, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.CENTER))
        ring = ring - (n - _cyl_y(od / 2.0 - 3.0, s_seat - t - 1, s_seat + 1))
    return ring


def spring(*, d_mean, wire_d, length, coils_total, dead_coils=1.0, seg_per_turn=24):
    """Compression spring along local -Y from y = 0 (top seat face) to y = -length (bottom seat face).
    Closed ends: `dead_coils` at each end wound at pitch = wire_d, ground flat; the active coils share
    the rest of the length.  Returns a solid (wire swept along the helix, ends cut flat)."""
    n_act = coils_total - 2 * dead_coils
    if n_act <= 0:
        raise ValueError("spring: no active coils")
    r = d_mean / 2.0
    p_dead = wire_d
    # centreline height h(turns): dead coil from the ground face (centre at wire_d/2 above it), then active
    h_dead = dead_coils * p_dead
    p_act = (length - wire_d - 2 * h_dead) / n_act
    if p_act <= wire_d:
        raise ValueError(f"spring coil-bound: active pitch {p_act:.2f} <= wire {wire_d}")

    def h(t):           # t in turns from the top end
        if t <= dead_coils:
            return wire_d / 2.0 + t * p_dead
        if t <= dead_coils + n_act:
            return wire_d / 2.0 + h_dead + (t - dead_coils) * p_act
        return wire_d / 2.0 + h_dead + n_act * p_act + (t - dead_coils - n_act) * p_dead
    # extend the centreline half a wire beyond each end so the flat grind cuts a full section
    n = int(math.ceil(coils_total * seg_per_turn))
    pts = []
    for k in range(-2, n + 3):
        t = k / seg_per_turn
        tt = min(max(t, 0.0), coils_total)
        y = -(h(tt) + (t - tt) * p_dead * 0.5)
        a = 2 * math.pi * t
        pts.append((r * math.cos(a), y, r * math.sin(a)))
    path = bd.Spline(*pts)
    tan = path % 0
    prof = bd.Wire(bd.Edge.make_circle(wire_d / 2.0, bd.Plane(origin=path @ 0, z_dir=tan)))
    sw = bd.sweep(bd.Face(prof), path=path, is_frenet=True)
    clip = bd.Box(d_mean + 2 * wire_d + 10, length, d_mean + 2 * wire_d + 10,
                  align=(bd.Align.CENTER, bd.Align.MAX, bd.Align.CENTER))
    return sw & clip, {"active_coils": n_act, "active_pitch": p_act, "solid_height": coils_total * wire_d}


def lower(*, seat_od, seat_t, seat_to_hole, clevis_w_in, clevis_wall, clevis_depth, hole_d, hole_2,
          shaft_d, shaft_len_above_seat, bumper_od, bumper_h, body_gap):
    """Lower group about the standard clevis hole (origin; +y = up the axis towards the body).
    Returns dict of parts: shaft, bumper, seat, clevis."""
    u_seat = seat_to_hole                       # spring seat face (top of the seat) above the hole
    w_out = clevis_w_in + 2 * clevis_wall
    # clevis: block from below the seat down past the hole, rounded end, slot between the legs
    r_end = clevis_depth / 2.0
    blk = bd.Box(clevis_depth, u_seat - seat_t, w_out, align=(bd.Align.CENTER, bd.Align.MIN, bd.Align.CENTER))
    end = bd.Solid.make_cylinder(r_end, w_out, bd.Plane(origin=(0, 0, -w_out / 2.0), z_dir=(0, 0, 1)))
    clev = blk + end
    slot_top = min(hole_2 + hole_d * 1.4, u_seat - seat_t - 6.0)
    slot = bd.Box(clevis_depth + 2, slot_top + r_end + 2, clevis_w_in,
                  align=(bd.Align.CENTER, bd.Align.MAX, bd.Align.CENTER)).moved(bd.Location((0, slot_top, 0)))
    clev = clev - slot
    for u in (0.0, hole_2):
        clev = clev - _cyl_z(hole_d / 2.0, -w_out, w_out, 0.0, u)
    # spring seat (with a short skirt) and the bump-rubber cup
    seat = _cyl_y(seat_od / 2.0, -u_seat, -(u_seat - seat_t))
    seat = seat + _tube_y(bumper_od / 2.0 + 0.3, bumper_od / 2.0 + 4.0, -u_seat - 6.0, -u_seat + 0.01)
    seat = seat - _cyl_y(shaft_d / 2.0 + 0.3, -u_seat - 7.0, -u_seat + seat_t + 1)
    shaft = _cyl_y(shaft_d / 2.0, -(u_seat - seat_t), -(u_seat + shaft_len_above_seat))
    bumper = _tube_y(shaft_d / 2.0 + 0.2, bumper_od / 2.0, -(u_seat + bumper_h), -u_seat - 0.01)
    return {"shaft": shaft, "bumper": bumper, "seat": seat, "clevis": clev, "u_seat": u_seat, "w_out": w_out}
