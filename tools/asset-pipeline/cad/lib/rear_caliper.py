"""Rear-brake generators (build123d): single-piston floating caliper whose bracket rides on the axle,
pedal-operated master cylinder, remote reservoir, swingarm hose guide.  Millimetres, APP orientation.

floating_caliper():  caliper frame: origin = pad centre on the disc mid-plane; +X radial outward, +Y
                     tangential (counter-clockwise seen from the right), +Z lateral (app right).
                     `o` = +1 for a RIGHT caliper (piston outboard = +Z), -1 for a left one.  The two
                     pin ears sit at the tangential ends of the housing, on its inboard half, so the
                     axle bracket can lie in the outboard half's lateral band without touching the
                     housing (the bracket ring sits on the axle between the disc and the swingarm).
axle_bracket():      app frame about the axle: plate in z0..z1 with the axle ring, two arms to the pin
                     bosses (routed radially inside the housing footprint), a torque tab.
pedal_master_cylinder(), reservoir(): local frame: origin on the body axis at the outlet (top) end,
                     +Y = body axis toward the outlet, +Z = app lateral, +X = Y x Z.
"""
from __future__ import annotations

import math

import build123d as bd

from .wheel import cyl_between, cyl_z, revolve_rz


def _rrect(w, h, r, t, z0, cx=0.0, cy=0.0):
    sk = bd.RectangleRounded(w, h, min(r, 0.49 * min(w, h)))
    return bd.Pos(cx, cy, z0) * bd.extrude(sk, amount=t)


def _zr(a, b):
    return min(a, b), max(a, b)


def _slab(x0, x1, y0, y1, z0, z1):
    xl, xh = _zr(x0, x1)
    yl, yh = _zr(y0, y1)
    zl, zh = _zr(z0, z1)
    return bd.Pos((xl + xh) / 2, (yl + yh) / 2, (zl + zh) / 2) * bd.Box(xh - xl, yh - yl, zh - zl)


def _slot(a, b, w, z0, z1):
    L = math.dist(a, b)
    ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    zl, zh = _zr(z0, z1)
    return bd.Pos((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, zl) * bd.Rot(0, 0, ang) * \
        bd.extrude(bd.SlotCenterToCenter(max(0.1, L), w), amount=zh - zl)


# ------------------------------------------------------------------ caliper
def floating_caliper(*, o, disc_thk, pad_w, pad_h, pad_t, backing_t, bore, piston_od, piston_len, wall,
                     bridge_x0, bridge_t, body_len, finger_t, pin_r, ear_t, bleeder_d, bracket_z):
    """Single-piston floating caliper (Nissin type, Suzuki 555A).  bracket_z = (inboard, outboard) faces
    of the bracket plate in the caliper frame (lateral, relative to the disc mid-plane).
    Returns {name: Part} + "_frame" (pin ear centres, inlet, bleeder positions)."""
    zf = disc_thk / 2.0 + pad_t
    z_face = o * zf                                   # piston crown / pad back (outboard)
    z_out = o * (zf + piston_len + wall)              # housing outer face
    x_lo, x_hi = -pad_h / 2.0 - wall, bridge_x0 + bridge_t
    hl = body_len / 2.0
    # housing (outboard), piston boss
    hous = _rrect(x_hi - x_lo, body_len, 7.0, abs(z_out - z_face), min(z_face, z_out), cx=(x_hi + x_lo) / 2.0)
    hous = hous + cyl_z(bore / 2.0 + wall, z_face, z_out + o * 2.0)
    # bridge over the disc edge and the reaction finger (inboard)
    br = _rrect(bridge_t, body_len * 0.9, 4.0, 2 * zf + finger_t, min(-o * (zf + finger_t), o * zf),
                cx=bridge_x0 + bridge_t / 2.0)
    fx0 = x_lo * 0.5
    fing = _rrect(x_hi - fx0, body_len * 0.84, 6.0, finger_t, min(-o * zf, -o * (zf + finger_t)), cx=(x_hi + fx0) / 2.0)
    body = hous + br + fing
    # pin ears at the tangential ends (inboard half of the housing band)
    x_e = x_lo + pin_r + 4.5
    y_e = hl + pin_r + 5.5
    ez0, ez1 = z_face, o * (zf + ear_t)
    for sy in (-1, 1):
        body = body + cyl_z(pin_r + 4.0, ez0, ez1, x_e, sy * y_e)
        body = body + _slab(x_e - (pin_r + 4.0), x_e + (pin_r + 4.0), sy * (hl - 4.0), sy * y_e, ez0, ez1)
    # inlet boss (forward end = -Y for a caliper ahead-of / above the axle seen from the right)
    inlet = (x_lo + 12.0, -hl + 12.0, z_out)
    body = body + cyl_z(8.0, z_out - o * 4.0, z_out + o * 3.0, inlet[0], inlet[1])
    inlet = (inlet[0], inlet[1], z_out + o * 3.0)
    # bleeder boss (top, outer radial)
    bl = (x_hi - 2.0, hl - 12.0, (z_face + z_out) / 2.0)
    body = body + cyl_between((bl[0] - 8.0, bl[1], bl[2]), (bl[0] + 4.0, bl[1], bl[2]), 6.0)
    # cuts: bore, pad window, pin bores, inlet port, hanger-pin holes
    body = body - cyl_z(bore / 2.0, z_face - o * 0.5, o * (zf + piston_len + 0.5))
    body = body - bd.Box(pad_h + 2.0, pad_w + 1.0, 2 * zf + 0.2)
    for sy in (-1, 1):
        body = body - cyl_z(pin_r + 0.2, ez0 - o * 1.0, ez1 + o * 1.0, x_e, sy * y_e)
    body = body - cyl_z(2.0, z_out - o * 6.0, z_out + o * 4.0, inlet[0], inlet[1])
    hx, hy = pad_h / 2.0 - 5.0, pad_w / 2.0 - 10.0
    hanger_z = (-o * (zf + finger_t), o * (zf + 6.0))
    for sy in (-1, 1):
        body = body - cyl_z(2.6, hanger_z[0] - o * 1.0, hanger_z[1] + o * 0.2, hx, sy * hy)
    parts = {"body": body}
    # piston (hollow cup, crown on the pad back) + seal set (piston seal + dust seal)
    parts["piston"] = cyl_z(piston_od / 2.0, z_face, z_face + o * piston_len) - \
        cyl_z(piston_od / 2.0 - 3.0, z_face - o * 1.0, z_face + o * (piston_len - 3.0))
    seals = None
    for zz in (z_face + o * 2.0, z_face + o * 8.0):
        ring = revolve_rz([(piston_od / 2.0 + 0.05, zz), (bore / 2.0 + 1.5, zz), (bore / 2.0 + 1.5, zz + o * 2.4),
                           (piston_od / 2.0 + 0.05, zz + o * 2.4)])
        seals = ring if seals is None else seals + ring
    parts["seals"] = seals
    # pads (backing + lining) with hanger-pin tabs
    pads = None
    for side in (-1, 1):
        zback, zdisc = side * zf, side * disc_thk / 2.0
        plate = _rrect(pad_h, pad_w, 6.0, backing_t, min(zback, zback - side * backing_t))
        lining = _rrect(pad_h - 3.0, pad_w - 6.0, 8.0, pad_t - backing_t, min(zdisc, zdisc + side * (pad_t - backing_t)))
        pp = plate + lining
        for sy in (-1, 1):
            pp = pp - cyl_z(2.7, zback - side * (pad_t + 1), zback + side, hx, sy * hy)
        pads = pp if pads is None else pads + pp
    parts["pads"] = pads
    # pad spring: formed plate on the outer (bridge-side) edge of the pads
    parts["pad_spring"] = _slab(pad_h / 2.0 + 0.3, pad_h / 2.0 + 1.3, -pad_w * 0.35, pad_w * 0.35, -zf + 0.5, zf - 0.5)
    # hanger pins (2), lateral through finger, pads and housing
    parts["hanger_pins"] = [cyl_z(2.5, hanger_z[0], hanger_z[1], hx, sy * hy) for sy in (-1, 1)]
    # body cover (555A ref 15): rubber cap over the outboard hanger-pin ends
    parts["cover"] = bd.Pos(hx, 0, hanger_z[1]) * _slab(-5.0, 5.0, -hy - 6.0, hy + 6.0, 0.0, o * 3.0)
    # bleeder + cap (radial)
    parts["bleeder"] = cyl_between((bl[0] + 2.0, bl[1], bl[2]), (bl[0] + 14.0, bl[1], bl[2]), bleeder_d / 2.0) + \
        bd.Pos(bl[0] + 8.0, bl[1], bl[2]) * bd.Box(4.0, 10.0, 10.0)
    parts["bleeder_cap"] = cyl_between((bl[0] + 12.0, bl[1], bl[2]), (bl[0] + 19.0, bl[1], bl[2]), bleeder_d / 2.0 + 1.6) - \
        cyl_between((bl[0] + 11.0, bl[1], bl[2]), (bl[0] + 17.0, bl[1], bl[2]), bleeder_d / 2.0)
    # slide bolt (ref 6) at -Y ear, slide pin (ref 8) at +Y ear; both reach through the bracket boss
    bz0, bz1 = bracket_z
    zin = z_face - o * 4.0                              # pin ends stand 4 mm inboard of the ears (boots)
    hd = 12.0
    head = bd.extrude(bd.RegularPolygon(hd / 2.0, 6, major_radius=False), amount=6.0)
    parts["slide_bolt"] = cyl_z(pin_r, zin, bz1, x_e, -y_e) + bd.Pos(x_e, -y_e, min(bz1, bz1 + o * 6.0)) * head
    parts["slide_pin"] = cyl_z(pin_r, zin, bz1, x_e, y_e) + cyl_z(pin_r + 2.0, bz1, bz1 + o * 2.5, x_e, y_e)
    boot = revolve_rz([(pin_r + 0.1, 0.0), (pin_r + 3.5, 0.0), (pin_r + 2.5, -o * 4.0), (pin_r + 0.1, -o * 4.0)])
    parts["boot_bolt"] = bd.Pos(x_e, -y_e, z_face) * boot
    parts["boot_pin"] = bd.Pos(x_e, y_e, z_face) * boot
    parts["_frame"] = {"zf": zf, "z_out": z_out, "x_lo": x_lo, "x_hi": x_hi, "ear": (x_e, y_e), "ear_z": (ez0, ez1),
                       "inlet": inlet, "bleeder": bl, "hanger": (hx, hy), "pad_r_half": pad_h / 2.0}
    return parts


def axle_bracket(*, ring_ri, ring_ro, z0, z1, pins, waypoints, pin_boss_r, pin_r, arm_w, stop_ang_deg, stop_len,
                 stop_slot_w):
    """Caliper bracket riding on the axle (app frame about the axle). pins / waypoints: [(x, y)] in the
    axle frame (one waypoint per pin, radially inside the caliper housing)."""
    plate = cyl_z(ring_ro, z0, z1)
    for p, w in zip(pins, waypoints):
        ring_pt = (ring_ro * 0.6 * w[0] / math.hypot(*w), ring_ro * 0.6 * w[1] / math.hypot(*w))
        plate = plate + _slot(ring_pt, w, arm_w, z0, z1) + _slot(w, p, 2 * pin_boss_r, z0, z1)
        plate = plate + cyl_z(pin_boss_r, z0, z1, p[0], p[1])
    # web between the two arms near the ring (stiffener, as cast)
    if len(waypoints) == 2:
        plate = plate + _slot(waypoints[0], waypoints[1], arm_w * 0.8, z0, z1)
    a = math.radians(stop_ang_deg)
    tip = (stop_len * math.cos(a), stop_len * math.sin(a))
    plate = plate + _slot((0.0, 0.0), tip, arm_w, z0, z1)
    # open slot at the tab end engaging the swingarm stopper
    plate = plate - _slot((tip[0] + 2.0 * math.cos(a), tip[1] + 2.0 * math.sin(a)),
                          (tip[0] + 20.0 * math.cos(a), tip[1] + 20.0 * math.sin(a)), stop_slot_w, z0 - 1, z1 + 1)
    plate = plate - cyl_z(ring_ri, z0 - 1, z1 + 1)
    for p in pins:
        plate = plate - cyl_z(pin_r + 0.2, z0 - 1, z1 + 1, p[0], p[1])
    return plate, {"stop_tip": tip}


def bracket_retainer(*, at, ang_deg, z0, z1, w=14.0, t=0.8):
    """Retainer (555A ref 10): spring-steel clip folded over the bracket edge at `at` (axle frame)."""
    zl, zh = _zr(z0, z1)
    clip = bd.Box(t, w, zh - zl + 2 * t)
    lip = bd.Pos(-3.0, 0, (zh - zl) / 2.0 + t / 2.0) * bd.Box(6.0, w, t) + bd.Pos(-3.0, 0, -(zh - zl) / 2.0 - t / 2.0) * bd.Box(6.0, w, t)
    return bd.Pos(at[0], at[1], (zl + zh) / 2.0) * bd.Rot(0, 0, ang_deg) * (clip + lip)


# ------------------------------------------------------------------ master cylinder (pedal)
def pedal_master_cylinder(*, body_d, bore, body_len, rod_len, screw_y, screw_x, flange_t, boot_len=14.0):
    """Rear master cylinder (558A): body along local -Y from the outlet face (y = 0); a mounting ear on
    the forward side (+X) at the inboard face with the two screw holes along Z at (screw_x, screw_y[i]);
    inlet connector boss on the rear side (-X) near the top; boot, push rod, yoke below."""
    r = body_d / 2.0
    yb = -body_len
    body = cyl_between((0, yb, 0), (0, -4.0, 0), r) + cyl_between((0, -4.0, 0), (0, 0, 0), r - 3.0)
    # mounting ear: plate from the body to beyond the screws, inboard half
    y_hi, y_lo = max(screw_y) + 9.0, min(screw_y) - 9.0
    # (starts 7 mm off the axis: where the ear runs past the body's lower end its inner edge stays clear of the
    # bore band the B3 check measures, r < 6.9)
    ear = _slab(7.0, screw_x + 8.0, y_lo, y_hi, -r, -r + flange_t)
    body = body + ear
    for y in screw_y:
        body = body - cyl_z(3.2, -r - 1, -r + flange_t + 1, screw_x, y)
    # inlet boss (rear side, near the top): connector bore
    yi = -14.0
    body = body + cyl_between((-r + 2.0, yi, 0), (-r - 7.0, yi, 0), 7.0)
    body = body - cyl_between((-r - 8.0, yi, 0), (-r + 1.0, yi, 0), 4.2)
    # outlet port + bore (open at the bottom)
    body = body - cyl_between((0, 1.0, 0), (0, -8.0, 0), 4.0)
    body = body - cyl_between((0, yb - 1.0, 0), (0, -10.0, 0), bore / 2.0)
    parts = {"body": body}
    parts["piston"] = cyl_between((0, yb + 6.0, 0), (0, yb + 40.0, 0), bore / 2.0 - 0.05)
    parts["boot"] = cyl_between((0, yb, 0), (0, yb - boot_len, 0), r - 3.5) - cyl_between((0, yb + 1, 0), (0, yb - boot_len - 1, 0), 4.3)
    # push rod (M8) from inside the bore to the yoke
    y_rod_end = yb - rod_len
    parts["push_rod"] = cyl_between((0, yb + 5.0, 0), (0, y_rod_end + 12.0, 0), 4.0)
    # yoke: clevis block with a slot (pedal arm) and a cross hole along Z for the pin
    yk = _slab(-8.0, 8.0, y_rod_end - 9.0, y_rod_end + 13.0, -10.0, 10.0)
    # slot deep enough for the pedal's rear-arm eye (OD 12 about the pin -> +6 mm, +1 mm clearance)
    yk = yk - _slab(-9.0, 9.0, y_rod_end - 10.0, y_rod_end + 7.0, -4.5, 4.5)
    yk = yk - cyl_z(4.2, -11.0, 11.0, 0.0, y_rod_end)
    yk = yk - cyl_between((0, y_rod_end + 7.5, 0), (0, y_rod_end + 14.0, 0), 4.0)
    parts["yoke"] = yk
    hexn = bd.extrude(bd.RegularPolygon(6.0, 6, major_radius=False), amount=6.5)
    nut = bd.Rot(-90, 0, 0) * hexn - cyl_between((0, -1, 0), (0, 8, 0), 4.0)     # hex prism along +Y, y 0..6.5
    parts["nuts"] = [bd.Pos(0, y_rod_end + 13.0, 0) * nut, bd.Pos(0, y_rod_end + 22.0, 0) * nut]
    # inlet connector (ref 7): elbow pipe out of the side boss, then up; O-ring (8) + circlip (9) at the boss
    c0 = (-r - 4.0, yi, 0)
    parts["connector"] = cyl_between((-r + 1.0, yi, 0), (-r - 13.0, yi, 0), 4.0) + \
        cyl_between((-r - 13.0, yi - 4.0, 0), (-r - 13.0, yi + 14.0, 0), 3.5) + bd.Pos(-r - 13.0, yi, 0) * bd.Sphere(4.0)
    parts["o_ring"] = bd.Pos(*c0) * bd.Rot(0, 90, 0) * bd.Torus(4.8, 0.9)
    parts["circlip"] = bd.Pos(-r - 7.6, yi, 0) * bd.Rot(0, 90, 0) * (bd.Cylinder(6.0, 0.8) - bd.Cylinder(4.3, 1.0))
    return parts, {"outlet": (0.0, 0.0, 0.0), "inlet_top": (-r - 13.0, yi + 14.0, 0.0), "pin": (0.0, y_rod_end, 0.0),
                   "yb": yb, "r": r}


def reservoir(*, d, h, cap_t=6.0):
    """Remote reservoir (558A ref 14-17) about its centre: body, cap, plate, diaphragm, outlet nozzle at
    the bottom, a mounting lug on the forward side (+X) for bolt 18 along Z."""
    r = d / 2.0
    body = cyl_between((0, -h / 2.0, 0), (0, h / 2.0, 0), r) - cyl_between((0, -h / 2.0 + 2.5, 0), (0, h / 2.0 + 1, 0), r - 2.0)
    body = body + cyl_between((0, -h / 2.0 + 1.0, 0), (0, -h / 2.0 - 12.0, 0), 4.5) - \
        cyl_between((0, -h / 2.0 + 3.0, 0), (0, -h / 2.0 - 13.0, 0), 2.5)
    lug = _slab(r - 2.0, r + 14.0, h / 2.0 - 20.0, h / 2.0 - 4.0, -3.0, 3.0) - cyl_z(3.2, -4, 4, r + 7.0, h / 2.0 - 12.0)
    body = body + lug
    parts = {"body": body}
    parts["cap"] = cyl_between((0, h / 2.0, 0), (0, h / 2.0 + cap_t, 0), r + 2.0) - \
        cyl_between((0, h / 2.0 - 1.0, 0), (0, h / 2.0 + cap_t - 2.0, 0), r - 2.0 - 0.3)
    parts["plate"] = cyl_between((0, h / 2.0 + cap_t - 3.0, 0), (0, h / 2.0 + cap_t - 2.0, 0), r - 2.5)
    parts["diaphragm"] = cyl_between((0, h / 2.0 - 4.0, 0), (0, h / 2.0 + cap_t - 3.0, 0), r - 2.5) - \
        cyl_between((0, h / 2.0 - 5.0, 0), (0, h / 2.0 + cap_t - 4.0, 0), r - 6.0)
    # guard (ref 19): bent strip over the cap, down the forward side to the lug
    top = h / 2.0 + cap_t
    # strip over the cap (resting on it), down in front of the lug (touching its forward face) and a tab on
    # the lug's outboard face under the bolt head
    g = _slab(-r + 2.0, r + 16.0, top, top + 2.0, -6.0, 6.0) + _slab(r + 14.0, r + 16.0, h / 2.0 - 20.0, top + 2.0, -6.0, 6.0)
    g = g + _slab(r + 2.0, r + 16.0, h / 2.0 - 20.0, h / 2.0 - 4.0, 3.0, 5.0)
    g = g - cyl_z(3.2, 2.0, 6.0, r + 7.0, h / 2.0 - 12.0)
    parts["guard"] = g
    return parts, {"nozzle": (0.0, -h / 2.0 - 12.0, 0.0), "bolt": (r + 7.0, h / 2.0 - 12.0, 5.0), "lug_z": (-3.0, 3.0)}


def hose_guide(*, hole_d, base_l=20.0, base_w=14.0, t=2.0, loop_off=0.0):
    """Hose guide clip (558A ref 25) standing on a surface at y = 0: base plate + a loop along X.
    loop_off (mm, +z) moves the loop sideways off the screw so the hose clears the screw head (the screw hole stays at
    the origin; loop_off 0 = the original layout with the loop straight over the screw)."""
    zb1 = base_w / 2.0 + loop_off
    base = _slab(-base_l / 2.0, base_l / 2.0, 0.0, t, -base_w / 2.0, zb1) - cyl_between((0, -1, 0), (0, t + 1, 0), 2.8)
    ro, ri = hole_d / 2.0 + 2.0, hole_d / 2.0
    loop = cyl_between((-6.0, t + ri + 1.0, zb1 - ro), (6.0, t + ri + 1.0, zb1 - ro), ro) - \
        cyl_between((-7.0, t + ri + 1.0, zb1 - ro), (7.0, t + ri + 1.0, zb1 - ro), ri)
    return base + loop + _slab(-6.0, 6.0, t - 0.5, t + 1.5, zb1 - 2 * ro, zb1)


def hose_clip(*, d, w=8.0, t=1.2):
    """Spring band hose clip (558A ref 21) about the Y axis, centred at the origin."""
    return cyl_between((0, -w / 2.0, 0), (0, w / 2.0, 0), d / 2.0 + t) - cyl_between((0, -w, 0), (0, w, 0), d / 2.0) + \
        bd.Pos(d / 2.0 + t + 2.0, 0, 0) * bd.Box(4.0, w * 0.6, 3.0)
