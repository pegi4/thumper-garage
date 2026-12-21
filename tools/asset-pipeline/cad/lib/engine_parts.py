"""Small engine-exterior parts (MODELING-PLAN section 4 `engine_*` generators): spark plug, screw-in plugs, caps,
inspection caps, oil-level lens, banjo (union) bolts and eyes, oil pipe, starter motor, intake pipe + clamp,
breather cover, dowels.

Each part is built in its OWN local frame like the std_parts templates: local +z = the outward / head side, z = 0
= the seat face (where the part bears on its mating surface); the caller places it with a matrix whose local
-z points into the mating part (frame.py m_dir convention).  Millimetres.  No dimension lives here: every number
is an argument; the literals are cosmetic chamfers / rib proportions that no check depends on.
"""
from __future__ import annotations

import math

import build123d as bd

from . import frame_tubes as FT
from .engine_cylinder import cut_all, union_all


def _zc(r, z0, z1, x=0.0, y=0.0):
    lo, hi = min(z0, z1), max(z0, z1)
    return bd.Solid.make_cylinder(r, hi - lo, bd.Plane(origin=(x, y, lo), z_dir=(0, 0, 1)))


def _hex(s, z0, h):
    p = bd.RegularPolygon(s / 2.0, 6, major_radius=False)
    sol = bd.extrude(p, amount=h).solids()[0]
    sol = bd.Pos(0, 0, z0) * sol
    try:                                              # chamfer the top hex corners (cone cut)
        cone = bd.Solid.make_cone(s / 2.0 * 1.16, s / 2.0 * 0.92, h * 0.35, bd.Plane(origin=(0, 0, z0 + h * 0.65)))
        sol = sol & (cone + _zc(s, z0 - 0.1, z0 + h * 0.65 + 0.01))
    except Exception:
        pass
    return sol


def spark_plug(*, thread_d, reach, hex_s, hex_h, above_hex, terminal_d, gasket_od=None):
    """Spark plug: thread (z -reach..0), gasket ring, hex (0..hex_h), ribbed insulator, terminal."""
    parts = [_zc(thread_d / 2.0, -reach, 0.0)]
    if gasket_od:
        parts.append(_zc(gasket_od / 2.0, 0.0, 1.5))
    z = 1.5 if gasket_od else 0.0
    parts.append(_hex(hex_s, z, hex_h))
    z += hex_h
    ins_r = 0.62 * hex_s / 2.0 * 1.15
    top = z + above_hex
    parts.append(_zc(ins_r, z, top - 4.0))
    for k in range(4):                               # insulator ribs
        zr = z + 6.0 + k * 3.2
        if zr + 1.6 < top - 5.0:
            parts.append(_zc(ins_r + 0.8, zr, zr + 1.6))
    parts.append(_zc(terminal_d / 2.0, top - 4.0, top))
    return union_all(parts)


def hex_plug(*, d, L, s, k, flange_d=None, flange_t=0.0):
    """Screw-in plug: thread d x L below the seat, optional flange / sealing washer seat, hex head."""
    parts = [_zc(d / 2.0, -L, 0.0)]
    z = 0.0
    if flange_d:
        parts.append(_zc(flange_d / 2.0, 0.0, flange_t))
        z = flange_t
    parts.append(_hex(s, z, k))
    return union_all(parts)


def round_plug(*, od, h, spigot_d, spigot_h, dish=0.0):
    """Press-in / screw cap: head disc od x h above the seat, spigot below; optional shallow dish on the top."""
    b = union_all([_zc(od / 2.0, 0.0, h), _zc(spigot_d / 2.0, -spigot_h, 0.0)])
    if dish > 0:
        b = cut_all(b, [_zc(od / 2.0 - 2.0, h - dish, h + 1.0)])
    return b


def filler_plug(*, d, L, head_d, head_h, tab_w, tab_h):
    """Oil filler plug: thread, knurled head, T-tab on top."""
    tab = bd.Solid.make_box(head_d * 0.9, tab_w, tab_h, bd.Plane(origin=(-head_d * 0.45, -tab_w / 2.0, head_h - 0.5)))
    return union_all([_zc(d / 2.0, -L, 0.0), _zc(head_d / 2.0, 0.0, head_h), tab])


def eared_cap(*, outline_face, h, ears, ear_r, hole, boss=None):
    """Cap / cover plate from a 2-D face (local XY), thickness h, bolt ears [(x, y)] drilled; optional centre boss
    (d, h)."""
    parts = [FT._extrude_z(outline_face, 0.0, h)]
    for (x, y) in ears:
        parts.append(FT._extrude_z(FT.lobe_face([(x, y)], ear_r), 0.0, h * 0.7))
    if boss:
        parts.append(_zc(boss[0] / 2.0, 0.0, h + boss[1]))
    b = union_all(parts)
    try:
        b = bd.fillet([e for e in b.edges() if abs(e.center().Z - h) < 0.01], min(1.5, h * 0.3))
    except Exception:
        pass
    return cut_all(b, [_zc(hole / 2.0, -1.0, h + 5.0, x, y) for x, y in ears])


def oval_face(a, b):
    return bd.Ellipse(a / 2.0, b / 2.0).faces()[0]


def circle_face(d):
    return bd.Circle(d / 2.0).faces()[0]


def lens(*, od, h, ring_w):
    return union_all([_zc(od / 2.0 - ring_w, 0.0, h), _zc(od / 2.0, 0.0, h * 0.6)])


def banjo_bolt(*, d, L, s, k):
    """Union (banjo) bolt: hex head above the seat, hollow shank."""
    b = union_all([_zc(d / 2.0, -L, 0.0), _hex(s, 0.0, k)])
    return cut_all(b, [_zc(d * 0.22, -L - 1.0, -2.0)])


def banjo_eye(*, od, t, bore):
    """Banjo eye ring centred on the bolt axis, faces at z = 0 and z = t."""
    return cut_all(_zc(od / 2.0, 0.0, t), [_zc(bore / 2.0, -1.0, t + 1.0)])


def oil_pipe(path, od, radii=None, eyes=()):
    """Bent steel pipe (solid tube, od) along `path` (app points, engine-local) + banjo eyes [(centre, axis, od, t,
    bore)] fused at its ends."""
    parts = [FT.tube(path, od, radii)]
    for (c, ax, eod, t, bore) in eyes:
        L = math.sqrt(sum(a * a for a in ax))
        n = [a / L for a in ax]
        p0 = [c[i] - n[i] * t / 2.0 for i in range(3)]
        ring = bd.Solid.make_cylinder(eod / 2.0, t, bd.Plane(origin=tuple(p0), z_dir=tuple(n)))
        hole = bd.Solid.make_cylinder(bore / 2.0, t + 2.0, bd.Plane(origin=tuple(p0[i] - n[i] for i in range(3)), z_dir=tuple(n)))
        parts.append(ring - hole)
    return union_all(parts)


def starter_motor(*, od, length, flange_z, flange_d, ears, ear_r, ear_hole, pinion_d, pinion_len, terminal_z, terminal_d):
    """Starter motor in its own frame: body along local z from 0 (flange / pinion end) to `length`; mounting flange
    (flange_d, 6 mm thick) at flange_z with bolt ears [(x, y)]; pinion shaft below z 0; terminal post on the side
    (+y) at terminal_z."""
    body = _zc(od / 2.0, 0.0, length)
    try:
        body = bd.fillet([e for e in body.edges() if abs(e.center().Z - length) < 0.01], 4.0)
    except Exception:
        pass
    parts = [body, _zc(flange_d / 2.0, flange_z, flange_z + 6.0)]
    for (x, y) in ears:
        parts.append(FT._extrude_z(FT.lobe_face([(0.0, 0.0), (x, y)], ear_r), flange_z, flange_z + 6.0))
    parts.append(_zc(pinion_d / 2.0, -pinion_len, 0.0))
    parts.append(bd.Solid.make_cylinder(terminal_d / 2.0, 10.0, bd.Plane(origin=(0, od / 2.0 - 2.0, terminal_z), z_dir=(0, 1, 0))))
    for k in range(3):                                # end-cap band + through-bolt heads
        pass
    parts.append(_zc(od / 2.0 + 0.8, length - 12.0, length - 10.0))
    b = union_all(parts)
    return cut_all(b, [_zc(ear_hole / 2.0, flange_z - 1.0, flange_z + 7.0, x, y) for x, y in ears])


def intake_pipe(*, bore, od, length, flange_face, flange_t, screws, screw_r, screw_hole, bead_d=None):
    """Intake pipe (head -> carburettor), local +z = along the intake flow AWAY from the head: flange plate at
    z 0..flange_t (bolted face at z = 0, screw ears [(x, y)]), tube od from flange_t to length (bead ring at the
    clamp end)."""
    parts = [FT._extrude_z(flange_face, 0.0, flange_t), _zc(od / 2.0, flange_t - 0.5, length)]
    for (x, y) in screws:
        parts.append(FT._extrude_z(FT.lobe_face([(x, y)], screw_r), 0.0, flange_t))
    if bead_d:
        parts.append(_zc(bead_d / 2.0, length - 4.0, length - 1.0))
    b = union_all(parts)
    return cut_all(b, [_zc(bore / 2.0, -1.0, length + 1.0)] + [_zc(screw_hole / 2.0, -1.0, flange_t + 1.0, x, y) for x, y in screws])


def band_clamp(*, id_, w, t, lug, lug_inset=0.5):
    """Hose clamp band (local z = axis) with a screw lug on +x; lug_inset = how far the lug block reaches inside
    the band's bore (0 keeps it out of the clamped hose)."""
    ring = cut_all(_zc(id_ / 2.0 + t, 0.0, w), [_zc(id_ / 2.0, -1.0, w + 1.0)])
    lug_b = bd.Solid.make_box(lug, lug * 0.6, w, bd.Plane(origin=(id_ / 2.0 - lug_inset, -lug * 0.3, 0.0)))
    return union_all([ring, lug_b])


def rounded_block(lx, ly, lz, r):
    """Box centred on the origin in XY, from z 0 to lz, vertical edges rounded."""
    b = bd.Solid.make_box(lx, ly, lz, bd.Plane(origin=(-lx / 2.0, -ly / 2.0, 0.0)))
    try:
        b = bd.fillet(b.edges().filter_by(bd.Axis.Z), min(r, 0.45 * min(lx, ly)))
    except Exception:
        pass
    return b


def breather_cover(*, lx, ly, h, screws, screw_r, screw_hole, spigot_d, spigot_len):
    """Breather cover plate (local z up from the seat), 2 screw ears, hose spigot along +x."""
    parts = [rounded_block(lx, ly, h, 5.0)]
    for (x, y) in screws:
        parts.append(FT._extrude_z(FT.lobe_face([(x, y)], screw_r), 0.0, h))      # screw heads seat on the top plane
    parts.append(bd.Solid.make_cylinder(spigot_d / 2.0, spigot_len + lx / 2.0, bd.Plane(origin=(0, 0, h / 2.0), z_dir=(1, 0, 0))))
    b = union_all(parts)
    return cut_all(b, [_zc(screw_hole / 2.0, -1.0, h + 1.0, x, y) for x, y in screws])


def tube_ring(*, od, id_, length):
    """Dowel / collar centred on z 0 .. length."""
    return cut_all(_zc(od / 2.0, 0.0, length), [_zc(id_ / 2.0, -1.0, length + 1.0)])
