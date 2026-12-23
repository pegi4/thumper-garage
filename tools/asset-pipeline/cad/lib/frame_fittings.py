"""Frame fittings (MODELING-PLAN section 4, frame package): footrest bracket + folding peg, side
stand, brake pedal, chain-control roller, battery tray, tool tube, caps / plugs, clevis pins,
cotter pins, coil springs.

Same conventions as frame_tubes: APP frame (X forward, Y up, Z rider's right), millimetres, bike-root
coordinates; every dimension is an argument (the bike script reads it through a ParamView); the only
literals are construction details (fillets, chamfers, tooth pitch of the peg serration) that no check
depends on and that are named here.
"""
from __future__ import annotations

import math

import build123d as bd

from .frame_tubes import _v, boss, box, cyl, lobe_face, _extrude_z, _holes_z, tube

CHAMFER = 0.6          # edge break on cast / pressed parts (cosmetic)
TOOTH_PITCH = 8.0      # peg serration pitch (cosmetic; the peg top plane is what is checked)


def _axis_plane(p, axis):
    a = _v(axis).normalized()
    return bd.Plane(origin=_v(p), z_dir=a)


# ------------------------------------------------------------------ small round parts
def ring(p, axis, od, id_, length):
    """Tube segment from p along `axis` (unit) by `length`."""
    pl = _axis_plane(p, axis)
    s = bd.Solid.make_cylinder(od / 2.0, length, pl)
    if id_:
        s = s - bd.Solid.make_cylinder(id_ / 2.0, length + 2.0, pl.offset(-1.0))
    return s


def cap(p, axis, od, depth, wall, skirt_id=None):
    """Cup-shaped plug / cap: closed end at p + axis * depth, open towards p (skirt bore skirt_id)."""
    pl = _axis_plane(p, axis)
    s = bd.Solid.make_cylinder(od / 2.0, depth, pl)
    bore = skirt_id if skirt_id else od - 2 * wall
    s = s - bd.Solid.make_cylinder(bore / 2.0, depth - wall + 0.01, pl.offset(-0.01))
    try:
        s = bd.fillet(s.edges().filter_by(bd.GeomType.CIRCLE).sort_by_distance(_v(p) + _v(axis).normalized() * depth)[:1],
                      min(1.5, wall * 0.9))
    except Exception:
        pass
    return s


def plug(p, axis, d, length, flange_d, flange_t):
    """Push-in plug: shank d x length into the hole, flange outside (flange face at p)."""
    a = _v(axis).normalized()
    s = bd.Solid.make_cylinder(flange_d / 2.0, flange_t, _axis_plane(p, a))
    s = s + bd.Solid.make_cylinder(d / 2.0, length, _axis_plane(_v(p), -a))
    return s


def clevis_pin(p_head, axis, d, length, head_d, head_h, cross_hole=None):
    """Headed clevis pin: head bearing face at p_head, shank along +axis by `length`;
    cross_hole = (distance from the head face, diameter) for the cotter pin (hole axis = any normal)."""
    a = _v(axis).normalized()
    s = bd.Solid.make_cylinder(head_d / 2.0, head_h, _axis_plane(p_head, -a))
    s = s + bd.Solid.make_cylinder(d / 2.0, length, _axis_plane(p_head, a))
    if cross_hole:
        dist, hd = cross_hole
        n = a.cross(bd.Vector(0, 1, 0))
        if n.length < 1e-6:
            n = a.cross(bd.Vector(1, 0, 0))
        n = n.normalized()
        c = _v(p_head) + a * dist
        s = s - bd.Solid.make_cylinder(hd / 2.0, d + 2.0, bd.Plane(origin=c - n * (d / 2.0 + 1.0), z_dir=n))
    return s


def cotter_pin(p, axis, d, length):
    """Split cotter pin (ISO 1234), simplified: two half-round legs as one round shank d x length
    from p along axis, plus the eye (ring 2.4 d) at p."""
    a = _v(axis).normalized()
    s = bd.Solid.make_cylinder(d / 2.0, length, _axis_plane(p, a))
    eye_r = 1.2 * d
    n = a.cross(bd.Vector(0, 0, 1))
    if n.length < 1e-6:
        n = a.cross(bd.Vector(1, 0, 0))
    eye = bd.Solid.make_torus(eye_r - d / 2.0, d / 2.0, bd.Plane(origin=_v(p) - a * (eye_r - d / 2.0), z_dir=n.normalized()))
    return s + eye


def coil_spring(p0, axis, coil_od, wire_d, length, turns):
    """Helical compression/extension spring: wire centre on a helix of diameter coil_od - wire_d,
    from p0 along axis by `length`."""
    a = _v(axis).normalized()
    R = (coil_od - wire_d) / 2.0
    pitch = length / max(turns, 0.5)
    pl = _axis_plane(p0, a)
    helix = bd.Helix(pitch, length, R, center=(0, 0, 0))
    path = pl.location * helix
    start = path.position_at(0)
    tan = path.tangent_at(0)
    prof = bd.Face(bd.Wire.make_circle(wire_d / 2.0, bd.Plane(origin=start, z_dir=tan)))
    try:
        sp = bd.sweep(prof, path=path, is_frenet=True)
        sol = sp.solids()[0] if hasattr(sp, "solids") else sp
        if sol.volume > 0:
            return sol
    except Exception:
        pass
    # fallback: a stack of tori (same envelope)
    out = None
    n = max(2, int(turns))
    for k in range(n):
        t = bd.Solid.make_torus(R, wire_d / 2.0, pl.offset(length * (k + 0.5) / n))
        out = t if out is None else out + t
    return out


def extension_spring(p_a, p_b, coil_od, wire_d, hook=True):
    """Extension spring between two hook points (close-wound body, hooks as short wire legs)."""
    A, B = _v(p_a), _v(p_b)
    ax = (B - A)
    L = ax.length
    a = ax.normalized()
    hook_l = min(coil_od, 0.18 * L) if hook else 0.0
    body_l = L - 2 * hook_l
    turns = max(2.0, body_l / (wire_d * 1.05))
    s = coil_spring(A + a * hook_l, a, coil_od, wire_d, body_l, turns)
    if hook:
        s = s + bd.Solid.make_cylinder(wire_d / 2.0, hook_l + 0.5, bd.Plane(origin=A, z_dir=a))
        s = s + bd.Solid.make_cylinder(wire_d / 2.0, hook_l + 0.5, bd.Plane(origin=B, z_dir=-a))
    return s


# ------------------------------------------------------------------ footrest
def footrest_bracket(*, eyes, eye_od, bush_od, z_in, z_out, arm_t, pivot, ear_gap, ear_t, ear_r,
                     pin_hole, extra_lobes=(), side=1):
    """Front footrest bracket: two bolt eyes (bush bores) on the frame side, a plate arm (thickness
    arm_t, outer face z_out) to a two-ear clevis around the peg pivot pin (axis along app x).
    eyes: [(x, y), ...]; pivot (x, y, z) pin centre; ear_gap = clear width between the ears (peg
    knuckle); side = +1 right / -1 left (z signs)."""
    zi, zo = side * z_in, side * z_out
    lo, hi = min(zi, zo), max(zi, zo)
    # eye bosses (full width z_in..z_out) with the bush bore
    out = None
    for (x, y) in eyes:
        e = boss((x, y, lo), (x, y, hi), eye_od)
        out = e if out is None else out + e
    # arm plate: hull of eyes + the clevis root, thickness arm_t at the outer face
    px, py, pz = pivot
    root = [(px - ear_gap / 2.0 - ear_t / 2.0, py - ear_r * 0.6), (px + ear_gap / 2.0 + ear_t / 2.0, py - ear_r * 0.6)]
    arm_f = lobe_face(list(eyes) + root + list(extra_lobes), min(eye_od / 2.0, ear_r + 2.0))
    a0 = zo - side * arm_t
    out = out + _extrude_z(arm_f, min(a0, zo), max(a0, zo))
    # ears: plates normal to x, (y, z) lobe around the pin + down/in to the arm plate
    for sx in (-1, 1):
        x0 = px + sx * ear_gap / 2.0
        x1 = x0 + sx * ear_t
        ys = [py, py - ear_r * 1.4]
        zs = [pz, zo - side * arm_t / 2.0]
        f = lobe_face([(ys[0], zs[0]), (ys[1], zs[0]), (ys[0], zs[1]), (ys[1], zs[1])], ear_r)
        # (u, v) = (y, z) drawn in a plane with normal app x: (0,1,0) x (0,0,1) = (1,0,0)
        pl = bd.Plane(origin=(min(x0, x1), 0, 0), x_dir=(0, 1, 0), z_dir=(1, 0, 0))
        ear = bd.extrude((pl * f).faces()[0], amount=abs(x1 - x0)).solids()[0]
        out = out + ear
    # bores: bush bores in the eyes, pin hole through the ears
    for (x, y) in eyes:
        out = out - cyl((x, y, lo - 1), (x, y, hi + 1), bush_od)
    out = out - cyl((px - ear_gap / 2.0 - ear_t - 2, py, pz), (px + ear_gap / 2.0 + ear_t + 2, py, pz), pin_hole)
    return out


def folding_peg(*, pivot, width, length, height, drop, knuckle_od, knuckle_len, bore, side=1, teeth=True):
    """Folding footrest, deployed: knuckle around the pin (axis app x) at `pivot`, body extends
    laterally outward (side * z) by `length` from the pin axis, top-centre `drop` below... body
    centre at pivot.y - drop; serrated top (cleats across the width)."""
    px, py, pz = pivot
    cy = py - drop
    kn = cyl((px - knuckle_len / 2.0, py, pz), (px + knuckle_len / 2.0, py, pz), knuckle_od)
    z0, z1 = pz, pz + side * length
    body = box((px, cy, (z0 + z1) / 2.0 + side * knuckle_od / 4.0),
               (width, height, abs(z1 - z0) - knuckle_od / 2.0))
    web = box((px, (py + cy) / 2.0, pz + side * knuckle_od * 0.55), (knuckle_len, abs(py - cy) + knuckle_od * 0.6,
                                                                       knuckle_od * 0.9))
    out = body + kn + web
    if teeth:
        n = int((abs(z1 - z0) - knuckle_od) // TOOTH_PITCH)
        top = cy + height / 2.0
        for k in range(n):
            zc = pz + side * (knuckle_od * 0.75 + (k + 0.5) * TOOTH_PITCH)
            for sx in (-1, 1):
                out = out + box((px + sx * (width / 2.0 - 2.0), top + 1.5, zc), (4.0, 3.0, 3.0))
        # lightening slot through the body (y), between the tooth rows
        slot = box((px, cy, (z0 + z1) / 2.0 + side * knuckle_od / 2.0), (width - 16.0, height + 2.0,
                                                                         max(4.0, abs(z1 - z0) - 2.2 * knuckle_od)))
        out = out - slot
    out = out - cyl((px - knuckle_len, py, pz), (px + knuckle_len, py, pz), bore)
    return out


def bar_peg(*, pivot, length, od, knuckle_w, bore, side=1, drop=0.0):
    """Pillion footrest bar (deployed): round bar with rubber-less ribs from a knuckle at the pin."""
    px, py, pz = pivot
    kn = cyl((px - knuckle_w / 2.0, py, pz), (px + knuckle_w / 2.0, py, pz), od * 1.15)
    bar = cyl((px, py - drop, pz), (px, py - drop, pz + side * length), od)
    out = kn + bar
    for k in range(3, int(length // 12)):
        out = out + ring((px, py - drop, pz + side * k * 12.0), (0, 0, side), od + 3.0, 0, 3.0)
    return out - cyl((px - knuckle_w, py, pz), (px + knuckle_w, py, pz), bore)


def pillion_bracket(*, holes, pivot, t, z_out, ear_gap, ear_t, ear_r, hole_d, pin_hole, side=1, offset=0.0):
    """Pillion footrest bracket: plate (outer face z_out, thickness t) on the frame bolts with a
    two-ear clevis around the pillion pin (axis app x)."""
    zo = side * z_out
    zi = zo - side * t
    px, py, pz = pivot
    # pivot lobe + one lobe per ear, so both ears stand on the plate (lobe radius 12 reaches the ear's outer face)
    xe = ear_gap / 2.0 + ear_t - 12.0
    f = lobe_face(list(holes) + [(px, py + ear_r), (px - xe, py + ear_r), (px + xe, py + ear_r)], 12.0)
    if offset:
        # Keep the bolt pads flat. Clip the plate outline with a folded YZ
        # section, moving both the lower web and the clevis outboard.
        high = min(y for x, y in holes) - 12.0
        low = py + 30.0
        section = [(py - 20, offset), (low, offset), (high, 0), (max(y for x, y in holes) + 15, 0)]
        profile = [(y, zo + side * dz) for y, dz in section]
        profile += [(y, zi + side * dz) for y, dz in reversed(section)]
        plane = bd.Plane(origin=(px - 30, 0, 0), x_dir=(0, 1, 0), z_dir=(1, 0, 0))
        fold = plane * bd.Polygon(*profile, align=None)
        zo += side * offset
        out = _extrude_z(f, min(zi, zo), max(zi, zo)) & bd.extrude(
            fold, amount=max(x for x, y in holes) - px + 50, dir=(1, 0, 0))
    else:
        out = _extrude_z(f, min(zi, zo), max(zi, zo))
    for sx in (-1, 1):
        x0 = px + sx * ear_gap / 2.0
        x1 = x0 + sx * ear_t
        lf = lobe_face([(py, pz), (py + ear_r * 1.6, pz), (py + ear_r * 1.6, zo - side * t / 2.0),
                        (py, zo - side * t / 2.0)], ear_r)
        pl = bd.Plane(origin=(min(x0, x1), 0, 0), x_dir=(0, 1, 0), z_dir=(1, 0, 0))
        out = out + bd.extrude((pl * lf).faces()[0], amount=abs(x1 - x0)).solids()[0]
    out = _holes_z(out, [(x, y, hole_d) for x, y in holes], min(zi, zo), max(zi, zo))
    out = out - cyl((px - ear_gap - 2 * ear_t, py, pz), (px + ear_gap + 2 * ear_t, py, pz), pin_hole)
    return out


# ------------------------------------------------------------------ stand / pedal
def side_stand(*, pivot, foot, boss_od, boss_z0, boss_z1, leg_od, bore, foot_size, hook_at=0.35, head_clear_d=None):
    """Prop stand (retracted): pivot boss (axis app z, z0..z1) + leg tube to the foot pad + a spring
    hook tab at `hook_at` of the leg length."""
    px, py, _ = pivot
    zc = (boss_z0 + boss_z1) / 2.0
    b = boss((px, py, boss_z0), (px, py, boss_z1), boss_od)
    leg = tube([(px, py, zc), foot], leg_od)
    # the leg must not reach past the boss's frame-side face (boss_z0, towards the bike centre plane): that
    # side belongs to the frame tab the boss pivots on
    big = 4000.0
    clip_c = boss_z0 + (big / 2.0 if boss_z0 > boss_z1 else -big / 2.0)
    leg = leg - box((px, py, clip_c), (big, big, big))
    fx, fy, fz = foot
    pad = box((fx - foot_size[0] / 2.0 + leg_od / 2.0, fy - leg_od / 2.0 - foot_size[1] / 2.0 + 2.0, fz), foot_size)
    out = b + leg + pad
    hx = px + (fx - px) * hook_at
    hy = py + (fy - py) * hook_at
    hz = zc + (fz - zc) * hook_at
    tab = box((hx, hy - leg_od / 2.0 - 6.0, hz), (8.0, 14.0, 4.0))
    out = out + tab
    if head_clear_d:                       # bolt-head seat outboard of the boss (the leg root must not cover it)
        sgn = -1.0 if boss_z1 < boss_z0 else 1.0
        out = out - cyl((px, py, boss_z1), (px, py, boss_z1 + sgn * 30.0), head_clear_d)
    lo, hi = min(boss_z0, boss_z1), max(boss_z0, boss_z1)
    return out - cyl((px, py, lo - 1), (px, py, hi + 1), bore)


def brake_pedal(*, pivot, tip, boss_od, boss_z0, boss_z1, bore, arm_w, arm_t, pad, rod_arm, rod_path=None,
                rod_t=None, rod_w=None, arm_path=None, arm_bends=None, eye_od=None, eye_bore=None):
    """Brake pedal: boss on the pivot shaft (axis app z), arm forward to the tip pad (app z of the
    pad = tip z), a rear lever arm `rod_arm` = (dx, dy) from the pivot to the master-cylinder rod eye.
    `arm_path` = intermediate (x, y, z) points of the front arm (routed under the footpeg); `eye_od` /
    `eye_bore` size the rod eye (default arm_t*1.4 / arm_t*0.5)."""
    px, py, _ = pivot
    tx, ty, tz = tip
    zc = (boss_z0 + boss_z1) / 2.0
    b = boss((px, py, boss_z0), (px, py, boss_z1), boss_od)
    if arm_path is None:
        arm = tube([(px, py, zc), (px + (tx - px) * 0.75, py + (ty - py) * 0.75, zc + (tz - zc) * 0.55),
                    (tx - pad[0] / 2.0, ty, tz)], arm_t, [40.0])
    else:
        apts = [(px, py, zc)] + [tuple(m) for m in arm_path] + [(tx - pad[0] / 2.0, ty, tz)]
        arm = tube(apts, arm_t, list(arm_bends or [12.0] * (len(apts) - 2)))
    pad_s = box((tx, ty, tz), pad)
    for k in range(int(pad[0] // 9)):
        pad_s = pad_s + box((tx - pad[0] / 2.0 + 4.5 + 9.0 * k, ty + pad[1] / 2.0 + 1.0, tz), (3.0, 2.0, pad[2]))
    rx, ry = rod_arm
    rt, rw = rod_t or arm_t * 0.9, rod_w or arm_w
    if rod_path is None:
        lever = tube([(px, py, zc), (px + rx, py + ry, zc)], rt)
        ez = zc
    else:                                  # (intermediate points [(x, y, z), ...], eye z): routed rod arm
        mids, ez = rod_path
        pts = [(px, py, zc)] + [tuple(m) for m in mids] + [(px + rx, py + ry, ez)]
        lever = tube(pts, rt, [6.0] * (len(pts) - 2))
    eye = boss((px + rx, py + ry, ez - rw / 2.0), (px + rx, py + ry, ez + rw / 2.0), eye_od or arm_t * 1.4,
               eye_bore or arm_t * 0.5)
    out = b + arm + pad_s + lever + eye
    # eye bore through the fused lever end (the lever tube ends at the eye centre)
    out = out - cyl((px + rx, py + ry, ez - rw / 2.0 - 1.0), (px + rx, py + ry, ez + rw / 2.0 + 1.0), eye_bore or arm_t * 0.5)
    return out - cyl((px, py, boss_z0 - 1), (px, py, boss_z1 + 1), bore)


# ------------------------------------------------------------------ misc
def chain_roller(centre, od, width, bore, flange=1.5):
    """Chain-control roller (axis app z): rubber tyre with two small flanges."""
    x, y, z = centre
    r = ring((x, y, z - width / 2.0), (0, 0, 1), od, bore, width)
    for s in (-1, 1):
        r = r + ring((x, y, z + s * (width / 2.0) - (flange if s > 0 else 0.0)), (0, 0, 1), od + 2 * flange, bore,
                     flange)
    return r


def battery_tray(*, centre, size, wall, floor, lip, tabs=()):
    """Battery holder tray: floor + walls (height lip) around a battery envelope `size` (x, y, z)
    centred at `centre`, plus bolt tabs [(centre, size)] fused to it."""
    cx, cy, cz = centre
    sx, sy, sz = size
    outer = box((cx, cy - sy / 2.0 - floor + (lip + floor) / 2.0, cz), (sx + 2 * wall, lip + floor, sz + 2 * wall))
    inner = box((cx, cy - sy / 2.0 + lip / 2.0 + 0.01, cz), (sx, lip + 0.02, sz))
    out = outer - inner
    for c, s in tabs:
        out = out + box(c, s)
    return out


def tool_tube(*, centre, length, od, wall):
    """Tool holder: tube along app x closed at the front (cap at the rear, separate part)."""
    x, y, z = centre
    t = cyl((x - length / 2.0, y, z), (x + length / 2.0, y, z), od)
    t = t - cyl((x - length / 2.0 - 1.0, y, z), (x + length / 2.0 - wall, y, z), od - 2 * wall)
    return t


def strap(pts, w, t, lateral=(0, 0, 1)):
    from .frame_tubes import beam
    return beam(pts, t, w, None, 0.2 * t, lateral)
