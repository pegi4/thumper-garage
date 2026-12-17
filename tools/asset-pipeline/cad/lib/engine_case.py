"""Vertically split crankcase halves and the side covers of a single-cylinder engine (MODELING-PLAN section 4,
`engine_*` generators; first used by the DR650SE engine-exterior package).

Frame: ENGINE-LOCAL app axes, millimetres, origin on the crank centre (X forward, Y up, Z to the rider's right).
Side-view outlines are polygons [(x, y), ...]; lateral extents are app z.  No dimension lives here: the caller
passes every number (looked up through a ParamView); literals are construction overlaps only.

    case_half(outline, z_split, z_face, fillet, lugs, cuts)           one half, outline extruded split -> face
    cover(outline, z0, z1, ...)                                        flange + plateau cover from an outline
    dome(cx, cy, r0, r1, z0, z1, top_r)                                 revolved dome (clutch / magneto)
    keepout_prism(poly, z0, z1)                                        side-view polygon prism (frame clearances)
    lobes(points, r)                                                   rounded hull face of lobe centres
"""
from __future__ import annotations

import math

import build123d as bd

from . import frame_tubes as FT
from .engine_cylinder import _vol, cut_all, union_all


def face(outline, r=None):
    return FT.poly_face(outline, r)


def offset_face(f, d):
    """Outline offset (positive = outward, round joins)."""
    if abs(d) < 1e-6:
        return f
    return bd.offset(f, d, kind=bd.Kind.ARC).faces()[0]


def prism(f, z0, z1):
    return FT._extrude_z(f, z0, z1)


def lobes(points, r):
    return FT.lobe_face(points, r)


def zcyl(x, y, z0, z1, d):
    lo, hi = min(z0, z1), max(z0, z1)
    return bd.Solid.make_cylinder(d / 2.0, hi - lo, bd.Plane(origin=(x, y, lo), z_dir=(0, 0, 1)))


def keepout_prism(poly, z0, z1):
    return prism(face(poly), z0, z1)


def round_face_edges(solid, z, r):
    """Round the edges of the planar face at app z = z (the outer face of a case half / cover)."""
    try:
        es = [e for e in solid.edges() if abs(e.center().Z - z) < 0.05 and abs(e.start_point().Z - z) < 0.05
              and abs(e.end_point().Z - z) < 0.05]
        if not es:
            return solid
        return bd.fillet(es, r)
    except Exception:
        return solid


def case_half(outline, z_split, z_face, fillet_r, edge_r, lugs=(), adds=(), cuts=()):
    """Crankcase half: side outline (corner radius fillet_r) extruded from the split plane to the outer face,
    outer-face edges rounded edge_r; lugs = [(x, y, r, z0, z1, web_pts)] cast mount bosses (web_pts: extra
    lobe centres of the web joining the boss to the body); adds / cuts = extra solids."""
    body = prism(face(outline, fillet_r), z_split, z_face)
    body = round_face_edges(body, z_face, edge_r)
    parts = [body]
    for (x, y, r, z0, z1, web) in lugs:
        parts.append(prism(lobes([(x, y)] + list(web), r), z0, z1))
    parts += list(adds)
    body = union_all(parts)
    return cut_all(body, list(cuts))


def dome(cx, cy, r0, r1, z0, z1, top_r):
    """Revolved dome about the app-z axis through (cx, cy): radius r0 at z0 tapering to r1 at z1, the top
    edge rounded top_r (works for z1 < z0 too, i.e. on the left side)."""
    sgn = 1.0 if z1 >= z0 else -1.0
    h = abs(z1 - z0)
    rr = min(top_r, 0.45 * h, 0.45 * r1)
    pts = [(0.0, 0.0), (r0, 0.0), (r1, h - rr)]
    n = 8
    for k in range(1, n + 1):                       # quarter round from the side to the top
        a = (math.pi / 2.0) * k / n
        pts.append((r1 - rr + rr * math.cos(a), h - rr + rr * math.sin(a)))
    pts.append((0.0, h))
    prof = bd.make_face(bd.Polyline(*[(p[0], 0.0, p[1]) for p in pts], close=True))
    sol = bd.revolve(prof, bd.Axis.Z)
    if sgn < 0:
        sol = bd.Rot(180, 0, 0) * sol                # z -> -z (y -> -y: symmetric about the axis)
    return bd.Pos(cx, cy, z0) * sol


def cover(outline, z0, z1, *, flange_t, flange_offset, fillet_r, edge_r, bolts=(), bolt_r=7.0, bolt_hole=6.5,
          domes=(), bosses=(), keepouts=(), cuts=(), hollow=None):
    """Side cover: flange (outline offset outward by flange_offset, thickness flange_t from the case face z0),
    plateau (the outline) up to z1, domes / bosses added, bolt bosses (round, on the flange) drilled; then the
    keep-outs (frame clearance prisms) and cuts are removed.  hollow = (wall, z_inner): inner cavity of the
    plateau (the cover is a shell over the clutch / rotor), leaving `wall` everywhere."""
    s = 1.0 if z1 >= z0 else -1.0
    fl = prism(offset_face(face(outline, fillet_r), flange_offset), z0, z0 + s * flange_t)
    pl = prism(face(outline, fillet_r), z0 + s * (flange_t - 0.5), z1)
    pl = round_face_edges(pl, z1, edge_r)
    parts = [fl, pl] + list(domes) + list(bosses)
    for (x, y) in bolts:
        parts.append(zcyl(x, y, z0, z0 + s * flange_t, 2.0 * bolt_r))
    body = union_all(parts)
    cs = []
    for (x, y) in bolts:
        cs.append(zcyl(x, y, z0 - s * 1.0, z0 + s * (flange_t + 30.0), bolt_hole))
    if hollow is not None:
        wall, z_in = hollow
        inner = prism(offset_face(face(outline, fillet_r), -wall), z0 - s * 1.0, z_in)
        cs.append(inner)
    body = cut_all(body, cs)
    return cut_all(body, list(keepouts) + list(cuts))


def counterbore_bolts(z_face, s, pts, head_d, depth):
    """Seats for bolt heads sunk into a cover's plateau (not used for flange bolts)."""
    return [zcyl(x, y, z_face - s * depth, z_face + s * 30.0, head_d) for x, y in pts]


def rail_keepout(arc_c, r_in, x_leg, y_leg_top, y_bottom_top, x_bottom_rear, z_inner, z_far, n=24):
    """Side-view clearance region of a cradle frame's lower-front loop (rails at |z| >= z_inner): everything
    outside the rail's inner edge - the bend (radius r_in about arc_c, lower-front quadrant), the vertical
    front leg (x >= x_leg up to y_leg_top) and the bottom leg (y <= y_bottom_top back to x_bottom_rear).
    Returns two prisms (right z in [z_inner, z_far], left mirrored)."""
    cx, cy = arc_c
    R = 2000.0
    pts = [(cx, cy - r_in)]
    for k in range(n + 1):
        a = -math.pi / 2.0 + (math.pi / 2.0) * k / n          # bottom -> front
        pts.append((cx + r_in * math.cos(a), cy + r_in * math.sin(a)))
    pts += [(x_leg, cy), (x_leg, y_leg_top), (cx + R, y_leg_top), (cx + R, cy - R), (x_bottom_rear, cy - R),
            (x_bottom_rear, y_bottom_top), (cx, y_bottom_top)]
    clean = []
    for p in pts:                                             # drop coincident consecutive points
        if not clean or math.hypot(p[0] - clean[-1][0], p[1] - clean[-1][1]) > 0.01:
            clean.append(p)
    if math.hypot(clean[0][0] - clean[-1][0], clean[0][1] - clean[-1][1]) <= 0.01:
        clean.pop()
    f = face(clean)
    return [prism(f, z_inner, z_far), prism(f, -z_far, -z_inner)]
