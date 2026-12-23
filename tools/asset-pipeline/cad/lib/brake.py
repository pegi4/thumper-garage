"""Brake generators (build123d): disc, sliding caliper (envelope + pistons + pads + small parts),
handlebar master cylinder, banjo union.  Millimetres, APP orientation (see wheel.py).

disc():            about the axle, mid-plane at lat = 0 (the caller places it on the axle)
caliper():         local frame: origin = pad centre on the disc mid-plane; +X radial outward,
                   +Y tangential, +Z app lateral (right).  `outboard` = -1 for a LEFT caliper
                   (pistons on the outboard side), +1 for a right one.
master_cylinder(): local frame: origin on the handlebar axis at the clamp centre, +Z along the bar
                   toward the grip (outboard), +Y up, +X forward.
"""
from __future__ import annotations

import math

import build123d as bd

from .wheel import cyl_z, cyl_between, revolve_rz

# Outboard reach of the modelled piston-rod boot past the MC body outboard end (z1 = 0.75 * body_len,
# see master_cylinder()). The RH-switch clearance guard in fork_steering_build reads this same constant so
# the guard and the modelled boot never drift apart.
MC_BOOT_OVERHANG = 10.0


def _rrect(w, h, r, t, z0):
    """Rounded rectangle (w along X, h along Y) extruded t along Z from z0."""
    sk = bd.RectangleRounded(w, h, min(r, 0.49 * min(w, h)))
    return bd.Pos(0, 0, z0) * bd.extrude(sk, amount=t)


def disc(*, od, id_, thk, bolts, pcd, bolt_hole_d, rows=(), carrier_cutouts=None, phase_deg=0.0):
    """One-piece brake disc. rows = [(count, radius, hole_d, phase_deg)] drilled braking-band
    holes; carrier_cutouts = (count, radius, length, width, phase_deg) slotted lightening holes
    between the bolt holes.  Bolt hole k sits at phase_deg + k*360/bolts."""
    d = cyl_z(od / 2.0, -thk / 2.0, thk / 2.0) - cyl_z(id_ / 2.0, -thk, thk)
    cut = None

    def add(c):
        nonlocal cut
        cut = c if cut is None else cut + c
    for k in range(bolts):
        a = math.radians(phase_deg + 360.0 * k / bolts)
        add(cyl_z(bolt_hole_d / 2.0, -thk, thk, pcd / 2 * math.cos(a), pcd / 2 * math.sin(a)))
    for n, r, hd, ph in rows:
        for k in range(n):
            a = math.radians(ph + 360.0 * k / n)
            add(cyl_z(hd / 2.0, -thk, thk, r * math.cos(a), r * math.sin(a)))
    if carrier_cutouts:
        n, r, L, w, ph = carrier_cutouts
        for k in range(n):
            a = ph + 360.0 * k / n
            slot = bd.extrude(bd.SlotCenterToCenter(max(0.1, L - w), w), amount=2 * thk)
            add(bd.Rot(0, 0, a) * bd.Pos(r, 0, -thk) * bd.Rot(0, 0, 90) * slot)
    return d - cut if cut is not None else d


def caliper(*, disc_thk, outboard, pad_w, pad_h, pad_t, backing_t, pistons, piston_od, bore,
            piston_pitch, piston_len, wall, bridge_x0, bridge_t, body_len, finger_t, pin_r, pin_len,
            bleeder_d, bracket_pts, bracket_t, bracket_lat):
    """Two-pot (or n-pot) sliding caliper. Returns {name: Part} in the caliper frame.

    disc_thk                disc thickness (the pad faces sit at +-disc_thk/2)
    pad_w, pad_h, pad_t     pad (tangential width, radial height, total thickness incl. backing)
    backing_t               backing-plate thickness
    pistons, piston_od, bore, piston_pitch, piston_len  hydraulic: count, piston OD, bore, spacing
    wall                    body wall around the bores; bridge_x0 = radial position where the bridge
                            starts (outside the disc OD); bridge_t its radial thickness
    body_len                tangential body length; finger_t thickness of the reaction (finger) side
    pin_r, pin_len          slide pins; bleeder_d bleeder thread size
    bracket_pts             [(x, y), ...] bracket mount-bolt centres in the caliper frame
    bracket_t, bracket_lat  bracket plate thickness and lateral position (mid-plane, caliper frame)
    """
    o = outboard
    zf = disc_thk / 2.0 + pad_t                       # pad back faces at +-zf
    z_pist_face = o * zf                              # piston crown face (outboard pad back)
    z_body_out = o * (zf + piston_len + wall)         # outer face of the piston housing
    z_finger_in = -o * zf                             # finger-side inner face (inboard pad back)
    z_finger_out = -o * (zf + finger_t)
    x_lo = -pad_h / 2.0 - wall
    x_hi = bridge_x0 + bridge_t
    xs = [(-(pistons - 1) / 2.0 + i) * piston_pitch for i in range(pistons)]
    # piston housing (outboard half): rounded block + a boss per piston
    hous = _rrect(x_hi - x_lo, body_len, 6.0, abs(z_body_out - z_pist_face), min(z_pist_face, z_body_out))
    hous = bd.Pos((x_hi + x_lo) / 2.0, 0, 0) * hous
    for y in xs:
        hous = hous + cyl_z(bore / 2.0 + wall, z_pist_face, z_body_out + o * 2.0, 0.0, y)
    # bridge over the disc edge
    br = bd.Pos((bridge_x0 + x_hi) / 2.0, 0, 0) * _rrect(bridge_t, body_len * 0.92, 4.0, 2 * zf + finger_t,
                                                        min(z_finger_out, o * zf))
    # finger (reaction) side
    fing = bd.Pos((x_hi + x_lo * 0.55) / 2.0, 0, 0) * _rrect(x_hi - x_lo * 0.55, body_len * 0.86, 5.0, finger_t,
                                                           min(z_finger_in, z_finger_out))
    body = hous + br + fing
    # bores (open toward the disc)
    for y in xs:
        body = body - cyl_z(bore / 2.0, z_pist_face - o * 0.5, o * (zf + piston_len + 0.5), 0.0, y)
    # pad slot through the bridge (pads are inserted radially on most designs: keep the window)
    body = body - (bd.Pos(0, 0, 0) * bd.Box(pad_h + 2.0, pad_w + 1.0, 2 * zf + 0.2))
    # pin bosses (tangential ends, outboard side) + bleeder boss on the top (+Y end)
    pin_y = body_len / 2.0 + pin_r + 2.0
    bosses = (cyl_z(pin_r + 3.5, z_pist_face, z_body_out, x_lo + 8.0, pin_y) +
              cyl_z(pin_r + 3.5, z_pist_face, z_body_out, x_lo + 8.0, -pin_y))
    body = body + bosses
    bleeder_at = (x_hi - 6.0, body_len / 2.0 - 4.0, (z_pist_face + z_body_out) / 2.0)
    parts = {"body": body}
    # pistons (hollow cups, crown toward the pad)
    ps = []
    for y in xs:
        p = cyl_z(piston_od / 2.0, z_pist_face, z_pist_face + o * piston_len, 0.0, y) - \
            cyl_z(piston_od / 2.0 - 2.5, z_pist_face + o * 3.0, z_pist_face + o * (piston_len + 1), 0.0, y)
        ps.append(p)
    parts["pistons"] = ps
    # seals: piston seal (square ring in the bore) + dust seal at the mouth, per piston
    seals = None
    for y in xs:
        for zz in (z_pist_face + o * 3.0, z_pist_face + o * 9.0):
            ring = bd.Pos(0, y, 0) * revolve_rz([(piston_od / 2.0, zz), (bore / 2.0 + 1.2, zz),
                                                (bore / 2.0 + 1.2, zz + o * 2.2), (piston_od / 2.0, zz + o * 2.2)])
            seals = ring if seals is None else seals + ring
    parts["seals"] = seals
    # pads: backing plate + friction block, one each side
    pads = None
    for side in (-1, 1):
        zback = side * zf
        zface = side * disc_thk / 2.0
        plate = _rrect(pad_h, pad_w, 6.0, backing_t, min(zback, zback - side * backing_t))
        lining = _rrect(pad_h - 3.0, pad_w - 6.0, 8.0, pad_t - backing_t,
                        min(zface, zface + side * (pad_t - backing_t)))
        tab = bd.Pos(pad_h / 2.0 - 2.0, pad_w / 2.0 + 3.0, 0) * _rrect(8.0, 8.0, 3.0, backing_t,
                                                                        min(zback, zback - side * backing_t))
        pp = plate + lining + tab
        pads = pp if pads is None else pads + pp
    parts["pads"] = pads
    # pad spring (thin formed plate across the pad backs, at the bridge side)
    parts["pad_spring"] = bd.Pos(pad_h / 2.0 + 1.0, 0, 0) * _rrect(1.2, pad_w * 0.7, 0.5, 2 * zf - 1.0, -zf + 0.5)
    # hanger pin (through both pad tabs, lateral) + plug on the outboard end
    hx, hy = pad_h / 2.0 - 2.0, pad_w / 2.0 + 3.0
    parts["hanger_pin"] = cyl_z(2.5, -o * (zf + finger_t), o * (zf + piston_len * 0.6), hx, hy)
    parts["pin_plug"] = cyl_z(4.5, o * (zf + piston_len * 0.6), o * (zf + piston_len * 0.6 + 3.0), hx, hy)
    # slide pins + boots (two, tangential ends)
    parts["slide_pin_a"] = cyl_z(pin_r, z_body_out, z_body_out + o * pin_len, x_lo + 8.0, pin_y)
    parts["slide_pin_b"] = cyl_z(pin_r, z_body_out, z_body_out + o * pin_len, x_lo + 8.0, -pin_y)
    parts["boot_a"] = revolve_rz([(pin_r, 0), (pin_r + 3.0, 0), (pin_r + 2.0, 6.0), (pin_r, 6.0)])
    parts["boot_a"] = bd.Pos(x_lo + 8.0, pin_y, z_body_out + (0 if o > 0 else -6.0)) * parts["boot_a"]
    parts["boot_b"] = bd.Pos(x_lo + 8.0, -pin_y, z_body_out + (0 if o > 0 else -6.0)) * \
        revolve_rz([(pin_r, 0), (pin_r + 3.0, 0), (pin_r + 2.0, 6.0), (pin_r, 6.0)])
    # bleeder + cap (radial, on the top boss)
    bx, by, bz = bleeder_at
    parts["bleeder"] = cyl_between((bx, by, bz), (bx + 14.0, by + 4.0, bz), bleeder_d / 2.0) + \
        bd.Pos(bx + 9.0, by + 2.6, bz) * bd.Sphere(bleeder_d / 2.0 + 1.0)
    parts["bleeder_cap"] = cyl_between((bx + 12.0, by + 3.4, bz), (bx + 19.0, by + 5.4, bz), bleeder_d / 2.0 + 1.6)
    # bracket: plate joining the two mount-bolt bosses and the two slide-pin ends
    zt0 = bracket_lat - bracket_t / 2.0
    pts = list(bracket_pts) + [(x_lo + 8.0, pin_y), (x_lo + 8.0, -pin_y)]
    br_plate = None
    for i in range(len(pts)):
        for j in range(i + 1, len(pts)):
            a, b = pts[i], pts[j]
            L = math.dist(a, b)
            ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
            seg = bd.Pos((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, zt0) * bd.Rot(0, 0, ang) * \
                bd.extrude(bd.SlotCenterToCenter(max(0.1, L), 16.0), amount=bracket_t)
            br_plate = seg if br_plate is None else br_plate + seg
    for (x, y) in bracket_pts:
        br_plate = br_plate - cyl_z(4.3, zt0 - 1, zt0 + bracket_t + 1, x, y)
    parts["bracket"] = br_plate
    parts["_frame"] = {"z_body_out": z_body_out, "zf": zf, "pin_y": pin_y, "x_lo": x_lo, "x_hi": x_hi,
                       "bleeder_at": bleeder_at, "inlet_at": (x_lo + 10.0, -body_len / 2.0 + 10.0,
                                                               (z_pist_face + z_body_out) / 2.0)}
    return parts


def master_cylinder(*, bar_d, bore, body_len, body_w, body_h, bore_x, bore_y, res_len, res_w, res_h,
                    res_x, holder_w, holder_t, bolt_dy, cap_t, lever_boss_r, lever_boss_x,
                    outlet_z):
    """Handlebar master cylinder (reservoir type). Returns {name: Part} in the MC frame.

    bar_d        handlebar diameter; the clamp bore = bar_d
    bore         cylinder bore (SM); bore axis along +Z at (bore_x, bore_y)
    body_*       main body box (len along Z, w along X, h along Y)
    res_*        reservoir box on top of the body (len along Z, w along X, h along Y), res_x centre
    holder_*     clamp holder width (along Z) and thickness; bolt_dy = +-y of the two clamp bolts
    cap_t        reservoir cap thickness; lever_boss_* lever pivot boss; outlet_z = banjo outlet z
    """
    rb = bar_d / 2.0
    z0, z1 = -body_len * 0.25, body_len * 0.75
    body = bd.Pos(body_w / 2.0 + rb * 0.4, 0, z0) * bd.extrude(bd.RectangleRounded(body_w, body_h, 5.0), amount=z1 - z0)
    body = body + cyl_z(bore / 2.0 + 5.0, z0, z1 + 4.0, bore_x, bore_y)
    # saddle around the bar (front half of the clamp)
    body = body + (cyl_z(rb + holder_t, -holder_w / 2.0, holder_w / 2.0) & bd.Pos(rb + holder_t, 0, 0) *
                   bd.Box(2 * (rb + holder_t), 2 * (rb + holder_t) + 2, holder_w))
    # reservoir on top
    res = bd.Pos(res_x, body_h / 2.0 + res_h / 2.0 - 2.0, (z0 + z1) / 2.0 + 2.0) * \
        bd.Box(res_w, res_h, res_len)
    res = bd.fillet(res.edges().filter_by(bd.Axis.Y), 5.0)
    body = body + res
    # lever pivot boss (vertical, outboard-front)
    body = body + bd.Pos(lever_boss_x, 0, z1 - 4.0) * bd.Rot(90, 0, 0) * \
        bd.Cylinder(lever_boss_r, body_h + 6.0)
    # bar clamp bore + cylinder bore
    body = body - cyl_z(rb, -body_len, body_len)
    body = body - cyl_z(bore / 2.0, z1 + 4.5, z0 + 6.0, bore_x, bore_y)
    # outlet boss for the banjo (pointing down-forward at the inboard end)
    body = body + cyl_between((bore_x, bore_y, outlet_z), (bore_x + 2.0, bore_y - body_h / 2.0 - 8.0, outlet_z), 8.0)
    parts = {"body": body}
    # holder (rear clamp half) and its bolts' positions
    holder = cyl_z(rb + holder_t, -holder_w / 2.0, holder_w / 2.0) - cyl_z(rb, -holder_w, holder_w)
    holder = holder & (bd.Pos(-(rb + holder_t) - 0.6, 0, 0) * bd.Box(2 * (rb + holder_t), 2 * (rb + holder_t) + 8, holder_w))
    for sy in (-1, 1):
        holder = holder + bd.Pos(-rb * 0.25, sy * bolt_dy, 0) * bd.Box(rb * 0.9, 8.0, holder_w)
        holder = holder - cyl_between((-rb - holder_t - 1, sy * bolt_dy, 0), (rb + 1, sy * bolt_dy, 0), 3.2)
    parts["holder"] = holder
    top_y = body_h / 2.0 + res_h - 2.0
    zc = (z0 + z1) / 2.0 + 2.0
    parts["cap"] = bd.Pos(res_x, top_y + cap_t / 2.0, zc) * bd.fillet(
        bd.Box(res_w, cap_t, res_len).edges().filter_by(bd.Axis.Y), 5.0)
    parts["plate"] = bd.Pos(res_x, top_y - 1.0, zc) * bd.Box(res_w - 4.0, 1.0, res_len - 4.0)
    parts["diaphragm"] = bd.Pos(res_x, top_y - 3.5, zc) * bd.Box(res_w - 6.0, 3.0, res_len - 6.0)
    parts["separator"] = bd.Pos(res_x, top_y - 6.0, zc) * bd.Box(res_w - 8.0, 1.2, res_len - 8.0)
    # inner plate right under the separator (top_y - 6.6), so the reservoir stack plate / diaphragm / separator /
    # inner plate rests on itself (it hung 1.5 mm from every surface at body_h / 2: FLOAT, dr-m2-fixes)
    parts["plate_inner"] = bd.Pos(res_x, top_y - 6.6 - 0.5, zc) * bd.Box(res_w - 10.0, 1.0, res_len * 0.5)
    sc = []
    for sz in (-1, 1):
        sc.append(bd.Pos(res_x + (res_w / 2.0 - 5.0), top_y + cap_t, zc + sz * (res_len / 2.0 - 5.0)) *
                  bd.Rot(-90, 0, 0) * bd.Cylinder(2.8, 1.8, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)))
    parts["cap_screws"] = sc
    # piston + cup set inside the bore, boot at the outboard mouth
    parts["piston"] = cyl_z(bore / 2.0 - 0.05, z1 - 2.0, z1 - 2.0 - 30.0, bore_x, bore_y)
    boot_reach = z1 + MC_BOOT_OVERHANG
    parts["boot"] = cyl_z(bore / 2.0 + 3.5, z1 + 4.0, boot_reach, bore_x, bore_y) - \
        cyl_z(3.0, z1 + 3.0, boot_reach + 1.0, bore_x, bore_y)
    parts["_frame"] = {"outlet": (bore_x + 2.0, bore_y - body_h / 2.0 - 8.0, outlet_z), "bolt_dy": bolt_dy,
                       "rb": rb, "holder_t": holder_t}
    return parts


def banjo_union(*, d, L, head_af, head_h):
    """Banjo (union) bolt d x L, hex head, cross-drilled; head bearing face at z=0, shank to -L."""
    shank = cyl_z(d / 2.0, -L, 0)
    head = bd.extrude(bd.RegularPolygon(head_af / 2.0, 6, major_radius=False), amount=head_h)
    b = shank + head
    b = b - cyl_z(1.6, -L - 1, head_h * 0.5) - cyl_between((-(d / 2 + 1), 0, -L * 0.45), (d / 2 + 1, 0, -L * 0.45), 1.2)
    return b


def banjo_eye(*, bore_d, od, t, stem_len, stem_d):
    """Hose-end banjo eye (part of the hose; used only as a visual stub where hoses are runtime)."""
    eye = cyl_z(od / 2.0, -t / 2.0, t / 2.0) - cyl_z(bore_d / 2.0, -t, t)
    stem = cyl_between((od / 2.0 - 1.0, 0, 0), (od / 2.0 + stem_len, 0, 0), stem_d / 2.0)
    return eye + stem
