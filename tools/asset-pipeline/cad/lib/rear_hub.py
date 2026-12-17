"""Rear-wheel generators (build123d): cush-drive hub, sprocket drum, cush absorbers, sprocket (bd_warehouse),
snail-cam chain adjuster, axle with an adjuster head, per-side lacing.

Same conventions as wheel.py: millimetres, APP orientation about the axle (X forward, Y up,
Z = rider's right = spin axis, origin = axle centre); every number comes from the caller (who pulled
it out of a ParamView); `wheel.to_cad()` converts right before export.

Layout handled here (all lateral positions are app z, left negative):

    hub:      right end (disc face) ... right flange ... barrel ... cush-cup floor ... cup wall with the
              left spoke flange ... cup rim (open to the left).  The left bearing sits in a boss that
              stands up from the cup floor; ribs between the absorbers are cast on the cup wall.
    drum:     flange (sprocket seat on its outer face, bolt holes), sprocket spigot (= sprocket bore),
              centre boss (bearing + seal seat), lugs reaching into the cup between the absorbers.
"""
from __future__ import annotations

import math

import build123d as bd

from . import lacing as LC
from .wheel import cyl_z, revolve_rz, tube_z


# ------------------------------------------------------------------ lacing with a crossing per side
def lace_sides(n, cross_l, cross_r, hub_pcd_l, hub_pcd_r, flange_lat, flange_t, rim_r, rim_hole_lat, phase_deg=0.0):
    """Two-flange cross lacing where the flanges differ in spoke-circle and crossing (cush hubs).
    Hub hole angles and rim hole alternation are those of lacing.lace(); with n spokes any integer
    crossing per side keeps the rim holes alternating L/R (the swing is a multiple of 720/n)."""
    left = [s for s in LC.lace(n, cross_l, hub_pcd_l, flange_lat, flange_t, rim_r, rim_hole_lat, phase_deg)
            if s["side"] == "L"]
    right = [s for s in LC.lace(n, cross_r, hub_pcd_r, flange_lat, flange_t, rim_r, rim_hole_lat, phase_deg)
             if s["side"] == "R"]
    out = left + right
    for s in out:
        s["cross"] = cross_l if s["side"] == "L" else cross_r
    return out


def _spoke_holes(body, spokes, side, lat_f, t, hole_r):
    seen = set()
    for s in spokes:
        if s["side"] != side:
            continue
        x, y = s["hub_pt"][0], s["hub_pt"][1]
        key = (round(x, 3), round(y, 3))
        if key in seen:
            continue
        seen.add(key)
        body = body - cyl_z(hole_r, lat_f - t, lat_f + t, x, y)
    return body


def _sector(r0, r1, a0_deg, a1_deg, z0, z1, n=24):
    """Annular sector prism (r0..r1, angles a0..a1 deg, z0..z1)."""
    pts = []
    for k in range(n + 1):
        a = math.radians(a0_deg + (a1_deg - a0_deg) * k / n)
        pts.append((r1 * math.cos(a), r1 * math.sin(a)))
    for k in range(n, -1, -1):
        a = math.radians(a0_deg + (a1_deg - a0_deg) * k / n)
        pts.append((r0 * math.cos(a), r0 * math.sin(a)))
    face = bd.make_face(bd.Polyline(*pts, close=True))
    lo, hi = min(z0, z1), max(z0, z1)
    return bd.Pos(0, 0, lo) * bd.extrude(face, amount=hi - lo)


def _radial_box(r0, r1, w, ang_deg, z0, z1):
    lo, hi = min(z0, z1), max(z0, z1)
    b = bd.Box(r1 - r0, w, hi - lo, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.MIN))
    return bd.Rot(0, 0, ang_deg) * bd.Pos(r0, 0, lo) * b


# ------------------------------------------------------------------ hub
def cush_hub(*, end_r, seat_r_r, seat_r_depth, shoulder_r, brg_l_out, brg_l_in, seat_l_r, lboss_r,
             barrel_r, flange_r_lat, flange_r_r, flange_l_lat, flange_l_r, flange_t, hole_r, spokes,
             cup_r, cup_wall, floor_out, floor_in, cup_rim, ribs, rib_w, rib_phase_deg,
             boss_r, boss_t, boss_bolts, boss_pcd, boss_hole_r, boss_phase_deg):
    """Rear hub with a cush-drive cup on the left (all lateral values app z, mm).

    end_r                 right end face (= disc-mounting face)
    seat_r_r/_depth       right bearing + seal seat (radius, depth from the right end)
    shoulder_r            bore radius between the bearing seats
    brg_l_out / brg_l_in  left bearing outer / inner face (boss end = brg_l_out); seat_l_r its seat radius
    lboss_r               outer radius of the boss carrying the left bearing (stands in the cup)
    barrel_r              centre barrel radius between the right flange and the cup floor
    flange_*              spoke flanges: lateral mid-planes, outer radii, thickness; spoke holes from `spokes`
    cup_r, cup_wall       cup outer radius and wall; floor_out / floor_in floor faces; cup_rim open end
    ribs, rib_w           ribs cast on the cup wall between the absorbers (count, width), first at rib_phase_deg
    boss_*                disc-mounting boss at the right end (radius, thickness, bolts, PCD, hole r, phase)
    """
    t = flange_t
    fr, fl = flange_r_lat, flange_l_lat
    prof = [
        (seat_r_r, end_r), (boss_r, end_r), (boss_r, end_r - boss_t), (barrel_r + 3.0, end_r - boss_t - 3.0),
        (barrel_r + 1.0, fr + t / 2 + 3.0), (flange_r_r - 2.0, fr + t / 2), (flange_r_r, fr + t / 2 - 1.0),
        (flange_r_r, fr - t / 2 + 1.0), (flange_r_r - 2.0, fr - t / 2), (barrel_r, fr - t / 2 - 3.0),
        (barrel_r, floor_out + 4.0), (barrel_r + 4.0, floor_out), (cup_r - 3.0, floor_out), (cup_r, floor_out - 3.0),
        (cup_r, fl + t / 2 + 3.0), (flange_l_r - 2.0, fl + t / 2), (flange_l_r, fl + t / 2 - 1.0),
        (flange_l_r, fl - t / 2 + 1.0), (flange_l_r - 2.0, fl - t / 2), (cup_r, fl - t / 2 - 3.0),
        (cup_r, cup_rim + 1.0), (cup_r - 1.0, cup_rim), (cup_r - cup_wall, cup_rim), (cup_r - cup_wall, floor_in),
        (lboss_r, floor_in), (lboss_r, brg_l_out + 1.0), (lboss_r - 1.0, brg_l_out), (seat_l_r, brg_l_out),
        (seat_l_r, brg_l_in), (shoulder_r, brg_l_in), (shoulder_r, end_r - seat_r_depth), (seat_r_r, end_r - seat_r_depth),
    ]
    body = revolve_rz(prof)
    for k in range(ribs):
        a = rib_phase_deg + 360.0 * k / ribs
        body = body + _radial_box(lboss_r - 0.5, cup_r - cup_wall + 0.5, rib_w, a, floor_in + 0.5, cup_rim + 2.0)
    body = _spoke_holes(body, spokes, "R", fr, t, hole_r)
    body = _spoke_holes(body, spokes, "L", fl, t, hole_r)
    for k in range(boss_bolts):
        a = math.radians(boss_phase_deg + 360.0 * k / boss_bolts)
        body = body - cyl_z(boss_hole_r, end_r + 0.5, end_r - boss_t - 1.0, boss_pcd / 2 * math.cos(a),
                            boss_pcd / 2 * math.sin(a))
    return body


# ------------------------------------------------------------------ sprocket drum + absorbers
def sprocket_drum(*, boss_in, boss_out, boss_r, bore_in_r, seat_r, seat_from, flange_in, flange_out, flange_r,
                  spigot_r, spigot_out, lugs, lug_w, lug_r0, lug_r1, lug_end, lug_phase_deg, bolts, bolt_pcd,
                  bolt_hole_r, bolt_phase_deg):
    """Sprocket mounting drum (left side).  boss_in / boss_out: inboard / outboard boss ends (app z);
    bore_in_r: bore radius of the inboard part (retainer clearance); seat_r: bearing + seal seat radius
    from z = seat_from to boss_out; flange_in / flange_out: flange faces (flange_out = sprocket seat);
    spigot_r: locating spigot (sprocket centre bore) from flange_out to spigot_out; lugs reach from the
    flange inner face to lug_end, radially lug_r0..lug_r1."""
    prof = [
        (bore_in_r, boss_in), (boss_r, boss_in), (boss_r, flange_in), (flange_r - 2.0, flange_in),
        (flange_r, flange_in - 2.0 if flange_out < flange_in else flange_in + 2.0), (flange_r, flange_out),
        (spigot_r, flange_out), (spigot_r, spigot_out), (boss_r, spigot_out), (boss_r, boss_out),
        (seat_r, boss_out), (seat_r, seat_from), (bore_in_r, seat_from),
    ]
    body = revolve_rz(prof)
    for k in range(lugs):
        a = lug_phase_deg + 360.0 * k / lugs
        body = body + _radial_box(lug_r0, lug_r1, lug_w, a, flange_in + (0.5 if flange_in < lug_end else -0.5), lug_end)
    for k in range(bolts):
        a = math.radians(bolt_phase_deg + 360.0 * k / bolts)
        body = body - cyl_z(bolt_hole_r, flange_in + 3.0 * (1 if flange_in > flange_out else -1),
                            spigot_out, bolt_pcd / 2 * math.cos(a), bolt_pcd / 2 * math.sin(a))
    return body


def cush_absorber(*, r0, r1, a0_deg, a1_deg, z0, z1, slot_w, slot_ang_deg, slot_r0, slot_r1):
    """One absorber block: annular sector between two hub ribs, slotted for the drum lug (two lobes,
    as drawn in FIG.550A ref 18)."""
    blk = _sector(r0, r1, a0_deg, a1_deg, z0, z1)
    return blk - _radial_box(slot_r0, slot_r1, slot_w, slot_ang_deg, z0 - 1.0, z1 + 1.0)


# ------------------------------------------------------------------ sprocket (bd_warehouse)
def sprocket(*, teeth, pitch, roller_d, thk, bolt_pcd, bolts, bolt_hole_d, bore_d, phase_deg=0.0):
    """Roller-chain sprocket, plane = app XY, thickness centred on z = 0."""
    from bd_warehouse.sprocket import Sprocket
    s = Sprocket(num_teeth=int(teeth), chain_pitch=pitch, roller_diameter=roller_d, thickness=thk,
                 bolt_circle_diameter=bolt_pcd, num_mount_bolts=int(bolts), mount_bolt_diameter=bolt_hole_d,
                 bore_diameter=bore_d)
    part = bd.Part() + s
    if phase_deg:
        part = bd.Rot(0, 0, phase_deg) * part
    return part, {"pitch_d": 2 * s.pitch_radius, "outer_d": 2 * s.outer_radius}


# ------------------------------------------------------------------ snail-cam chain adjuster
def snail_step_radius(r_min, r_max, steps, k):
    """Radius of step k (0 = smallest) of the snail cam outline (snail_outline)."""
    return r_min + (r_max - r_min) * k / max(1, steps - 1)


def snail_mid_start_deg(stop_deg, steps):
    """start_deg that centres the middle step (k = steps // 2, mid chain adjustment) on the stopper direction."""
    return stop_deg - 360.0 * (steps // 2 + 0.5) / steps


def snail_outline(r_min, r_max, steps, start_deg=0.0, seg=6):
    """Stepped spiral: `steps` arcs, radius rising from r_min to r_max, a radial step back down at the end.
    Returns [(x, y)] counter-clockwise."""
    pts = []
    for k in range(steps):
        r = snail_step_radius(r_min, r_max, steps, k)
        for j in range(seg + 1):
            a = math.radians(start_deg + 360.0 * (k + j / seg) / steps)
            pts.append((r * math.cos(a), r * math.sin(a)))
    return pts


def snail_adjuster(*, r_min, r_max, steps, t, z_face, out, bore_r, start_deg=0.0):
    """Snail cam plate: inner face at z_face, thickness t toward `out` (+1 / -1), axle hole bore_r."""
    face = bd.make_face(bd.Polyline(*snail_outline(r_min, r_max, steps, start_deg), close=True))
    z0 = z_face if out > 0 else z_face - t
    plate = bd.Pos(0, 0, z0) * bd.extrude(face, amount=t)
    # step numbers are stamped marks: small dimples on the outer face
    zf = z0 + t if out > 0 else z0
    for k in range(steps):
        r = (r_min + (r_max - r_min) * k / max(1, steps - 1)) - 6.0
        a = math.radians(start_deg + 360.0 * (k + 0.5) / steps)
        plate = plate - cyl_z(1.6, zf - 0.6 * out, zf + 0.6 * out, r * math.cos(a), r * math.sin(a))
    return plate - cyl_z(bore_r, z0 - 1, z0 + t + 1) if bore_r > 0.01 else plate


def axle_with_cam_head(*, d, z_cam_face, cam, head_hex, head_len, z_end, thread_d, thread_from):
    """Rear axle entering from the LEFT: snail cam (dict for snail_adjuster minus z_face/out/bore_r)
    cast on the head; hex head outboard of the cam; body diameter d to thread_from, thread_d to z_end."""
    out = -1.0 if z_end > z_cam_face else 1.0        # head side direction (away from z_end)
    cam_part = snail_adjuster(z_face=z_cam_face, out=out, bore_r=0.0, **cam)
    z_cam_out = z_cam_face + out * cam["t"]
    head = bd.extrude(bd.RegularPolygon(head_hex / 2.0, 6, major_radius=False), amount=head_len)
    head = bd.Pos(0, 0, min(z_cam_out, z_cam_out + out * head_len)) * head
    body = cyl_z(d / 2.0, z_cam_face, thread_from) + cyl_z(thread_d / 2.0, thread_from, z_end)
    return cam_part + head + body


def collar(ri, ro, z0, z1):
    return tube_z(ri, ro, min(z0, z1), max(z0, z1))
