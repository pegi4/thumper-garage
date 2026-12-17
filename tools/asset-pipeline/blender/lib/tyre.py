"""Tyre generator (Blender, bmesh): carcass profile spun about the axle + a tread-block array.

    from lib.tyre import build_tyre
    obj = build_tyre("tyre_front", params, parent=rig_obj, material=mat("tire"))

`params` (millimetres; every value comes from the parameter tables through the CAD manifest, so the
provenance is recorded there):
    od          overall diameter over the tread (W3)
    section_w   carcass section width (W3)
    tread_w     tread width (knob span)
    bead_d      bead-seat diameter (= rim bead seat, W1)
    rim_w       rim width between the flanges (bead heel spacing)
    flange_h    rim flange height (the sidewall leaves the rim at the flange top)
    knob_h      tread depth; the carcass crown sits at od/2 - knob_h
    wall_t      carcass wall thickness (inner surface; hidden)
    pattern     {"name", "pitches", "blocks": [[lat_frac, w, l, angle_deg, phase], ...]}
                lat_frac = block centre as a fraction of the tread half-width, w lateral size, l
                circumferential size, angle = rotation about the surface normal, phase = offset of
                the block within its pitch (0..1)
Frame: built in the APP frame about the axle (X fwd, Y up, Z right = spin axis) and written in
Blender coordinates (x, -z, y), metres.  One mesh, flat-shaded knobs, smooth carcass.
"""
import math

import bmesh
import bpy

from .frame import app_to_bl


def _superellipse_quarter(a, b, n, steps, rc, lc):
    """Quarter curve from (lat=a, r=rc) to (lat=0, r=rc+b), exponent n (2 = ellipse)."""
    pts = []
    for i in range(steps + 1):
        t = (math.pi / 2) * i / steps
        c, s = math.cos(t), math.sin(t)
        pts.append((lc + a * (abs(c) ** (2.0 / n)), rc + b * (abs(s) ** (2.0 / n))))
    return pts


def carcass_profile(p, steps_top=10, steps_side=6):
    """Outer profile (lat >= 0 half, from the bead heel up to the crown centre) and the matching
    inner profile.  Returns (outer, inner, info) with (lat, r) tuples in mm."""
    bead_r = p["bead_d"] / 2.0
    r_crown = p["od"] / 2.0 - p["knob_h"]
    a_max = p["section_w"] / 2.0
    r_base = bead_r + p["flange_h"]               # sidewall leaves the rim flange here
    lat_base = p["rim_w"] / 2.0 + 1.0
    # widest point ~45 % up the carcass height above the flange top (radial-tyre-like oval)
    r_m = r_base + 0.42 * (r_crown - r_base)
    # lower quarter: flange top -> widest point (ellipse centred at (lat_base, r_m))
    low = []
    a2, b2 = a_max - lat_base, r_m - r_base
    for i in range(steps_side + 1):
        t = (math.pi / 2) * i / steps_side          # 0 at the flange top, pi/2 at the widest point
        low.append((lat_base + a2 * math.sin(t), r_m - b2 * math.cos(t)))
    # upper quarter: widest point -> crown, squarer (n = 2.6) for a block tread shoulder
    up = _superellipse_quarter(a_max, r_crown - r_m, 2.6, steps_top, r_m, 0.0)
    outer = [(p["rim_w"] / 2.0, bead_r), (p["rim_w"] / 2.0, r_base - 0.5)] + low + up[1:]
    w = p["wall_t"]
    inner = [(max(lat - w, 0.0) if lat > w else 0.0, r - w * (1.0 if r > r_m else 0.6))
             for lat, r in outer[2:]]
    inner = [q for q in inner if q[0] > 0.0][::2]             # hidden surface: half the resolution
    inner = [(p["rim_w"] / 2.0 - w, bead_r)] + inner + [(0.0, r_crown - w)]
    info = {"r_crown": r_crown, "r_m": r_m, "a_max": a_max, "bead_r": bead_r}
    return outer, inner, info


def crown_r_at(outer, lat):
    """Outer carcass radius and outward normal angle (rad, from +r toward +lat) at |lat|."""
    lat = abs(lat)
    best = None
    for (l0, r0), (l1, r1) in zip(outer, outer[1:]):
        lo, hi = min(l0, l1), max(l0, l1)
        if lo - 1e-9 <= lat <= hi + 1e-9 and r1 >= r0 - 1e-9 and abs(l1 - l0) > 1e-9:
            t = (lat - l0) / (l1 - l0)
            r = r0 + t * (r1 - r0)
            if best is None or r > best[0]:
                # surface tangent (dl, dr) -> outward normal (dr..): angle from +r toward +lat
                dl, dr = l1 - l0, r1 - r0
                ang = math.atan2(-dl, dr) if dr != 0 else 0.0
                n_lat, n_r = dr, -dl                   # rotate tangent by -90 deg
                if n_r < 0:
                    n_lat, n_r = -n_lat, -n_r
                best = (r, math.atan2(n_lat, n_r))
    if best is None:
        return outer[-1][1], 0.0
    return best


def build_tyre(name, p, parent=None, material=None, segments=120):
    outer, inner, info = carcass_profile(p)
    # full closed section (lat from -..+): outer right half reversed into left half
    right = outer
    left = [(-l, r) for l, r in reversed(outer[:-1])]
    outer_full = right[:-1] + [(0.0, outer[-1][1])] + [(-l, r) for l, r in reversed(right[:-1])]
    inner_full = inner[:-1] + [(0.0, inner[-1][1])] + [(-l, r) for l, r in reversed(inner[:-1])]
    # section loop: outer (right bead -> crown -> left bead), then inner back (left -> right)
    loop = outer_full + list(reversed(inner_full))
    del left
    bm = bmesh.new()
    rings = []
    for k in range(segments):
        th = 2 * math.pi * k / segments
        c, s = math.cos(th), math.sin(th)
        ring = []
        for lat, r in loop:
            ring.append(bm.verts.new([v / 1000.0 for v in app_to_bl((r * c, r * s, lat))]))
        rings.append(ring)
    n = len(loop)
    for k in range(segments):
        a, b = rings[k], rings[(k + 1) % segments]
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((a[i], a[j], b[j], b[i]))
            f.smooth = True
    # tread blocks
    pat = p["pattern"]
    half = p["tread_w"] / 2.0
    pitches = int(pat["pitches"])
    kh = p["knob_h"]
    for kp in range(pitches):
        for lat_frac, bw, bl, ang, phase in pat["blocks"]:
            lat_c = lat_frac * half
            for _ in range(3):              # pull shoulder blocks in until the knob top fits the tread width
                r0, nrm = crown_r_at(outer, lat_c)
                reach = abs(lat_c) + 0.85 * bw / 2.0 * math.cos(nrm) + kh * abs(math.sin(nrm))
                if reach <= half:
                    break
                lat_c -= math.copysign(reach - half, lat_c)
            r0, nrm = crown_r_at(outer, lat_c)
            if lat_c < 0:
                nrm = -nrm
            # block in local (u = lateral, v = circumferential, h = normal) with a 15 % top taper
            ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang))
            corners = []
            for h, sc in ((-0.8, 1.0), (kh, 0.85)):
                for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    u, v = su * bw / 2.0 * sc, sv * bl / 2.0 * sc
                    u, v = u * ca - v * sa, u * sa + v * ca
                    # tilt with the carcass normal: lateral/radial components
                    lat = lat_c + u * math.cos(nrm) + h * math.sin(nrm)
                    rr = r0 - u * math.sin(nrm) + h * math.cos(nrm)
                    th = 2 * math.pi * (kp + phase) / pitches + v / max(rr, 1.0)
                    corners.append(bm.verts.new([x / 1000.0 for x in app_to_bl(
                        (rr * math.cos(th), rr * math.sin(th), lat))]))
            b0, t0 = corners[:4], corners[4:]
            faces = [(b0[3], b0[2], b0[1], b0[0]), (t0[0], t0[1], t0[2], t0[3])]
            for i in range(4):
                j = (i + 1) % 4
                faces.append((b0[i], b0[j], t0[j], t0[i]))
            for fv in faces:
                bm.faces.new(fv).smooth = False
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse.identity()
    if material is not None:
        me.materials.append(material)
    info.update(tris=sum(len(f.vertices) - 2 for f in me.polygons), segments=segments, pitches=pitches)
    return obj, info
