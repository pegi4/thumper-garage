"""Frame generators (MODELING-PLAN section 4 `frame_tubes`): tube and box-section sweeps along
centre-lines through hard points, plates with holes (flat or joggled), bosses, gussets, lugs.

Everything is modelled in the APP frame (X forward, Y up, Z = rider's right), millimetres, in the
coordinates the caller passes (a bike script usually works directly in bike-root space, so the part
origin is the bike origin).  `wheel.to_cad()` converts to the CAD/Blender frame at export time.

No dimension lives here: every function takes plain numbers that the caller pulled out of a
ParamView (so their provenance is recorded there).  The only literals are construction tolerances
(e.g. 0.01 mm overlaps that keep boolean fusions watertight) that no check depends on.

Members are plain dicts so a bike script can describe a whole frame as data and mirror it:
    {"kind": "tube",  "pts": [(x,y,z), ...], "od": 38.0, "radii": [r1, ...]}       round tube
    {"kind": "beam",  "pts": [...], "w": 32.0, "h": 66.0, "radii": [...], "r": 6}   box section,
                       w = lateral (app Z) side, h = the side in the plane of the side view
    {"kind": "plate", "outline": [(x,y), ...], "z0": a, "z1": b, "r": 8, "holes": [(x,y,d), ...]}
    {"kind": "lobes", "lobes": [(x,y), ...], "r": 11, "z0": a, "z1": b, "holes": [...]}  rounded
                       plate = convex hull of the lobe centres offset by r
    {"kind": "boss",  "p0": (x,y,z), "p1": (x,y,z), "od": 30, "id": 10.5}
    {"kind": "zoned", "outline": [(x,y), ...], "zone": Face, "narrow": (z0,z1), "wide": (z0,z1), "wall_t": t}
                       side plate stepped outboard inside `zone` (zoned_plate)
    {"kind": "gusset","pts": [(x,y,z) x3..n (coplanar)], "t": 3.0}
build_members(members) -> list of (name, Solid); fuse_members() -> one watertight solid (boolean
union in a fixed order, falling back to a compound if OCCT refuses a union).
"""
from __future__ import annotations

import math

import build123d as bd


# ------------------------------------------------------------------ small vector helpers
def _v(p):
    if isinstance(p, bd.Vector):
        return bd.Vector(p.X, p.Y, p.Z)
    return bd.Vector(float(p[0]), float(p[1]), float(p[2]) if len(p) > 2 else 0.0)


def mirror_z(pts):
    return [(p[0], p[1], -p[2]) for p in pts]


def lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(len(a)))


def dist(a, b):
    return math.sqrt(sum((a[i] - b[i]) ** 2 for i in range(len(a))))


# ------------------------------------------------------------------ centre-lines
def centre_line(pts, radii=None):
    """Polyline through `pts` with a circular bend of radius radii[k] at interior corner k
    (0 / None = sharp mitre).  Returns a build123d Wire (lines + arcs, G1 at the bends).
    A bend whose tangent length does not fit its two legs (shared with the neighbouring bends in
    proportion to their tangent lengths) is shrunk; the effective radii are in `last_radii`."""
    P = [_v(p) for p in pts]
    n = len(P)
    if n < 2:
        raise ValueError("centre line needs >= 2 points")
    radii = list(radii or [0.0] * (n - 2))
    if len(radii) != n - 2:
        raise ValueError(f"{n - 2} interior corners but {len(radii)} radii")
    # tangent length wanted at each interior corner
    th, tw = [0.0] * n, [0.0] * n
    for k in range(1, n - 1):
        d0, d1 = (P[k] - P[k - 1]).normalized(), (P[k + 1] - P[k]).normalized()
        th[k] = math.acos(max(-1.0, min(1.0, d0.dot(d1))))
        r = float(radii[k - 1] or 0.0)
        tw[k] = r * math.tan(th[k] / 2.0) if r > 0 and th[k] > 1e-4 else 0.0
    # fit: on every leg, the two tangent lengths together must not exceed the leg length
    tf = tw[:]
    for k in range(n - 1):
        L = (P[k + 1] - P[k]).length - 0.02
        s = tf[k] + tf[k + 1]
        if s > L and s > 0:
            f = L / s
            tf[k] *= f
            tf[k + 1] *= f
    edges, eff = [], []
    cur = P[0]
    for k in range(1, n - 1):
        a, b, c = P[k - 1], P[k], P[k + 1]
        d0, d1 = (b - a).normalized(), (c - b).normalized()
        t = tf[k]
        if t <= 1e-6:
            if (b - cur).length > 1e-6:
                edges.append(bd.Edge.make_line(cur, b))
            cur = b
            eff.append(0.0)
            continue
        r = t / math.tan(th[k] / 2.0)
        eff.append(r)
        p0, p1 = b - d0 * t, b + d1 * t
        bis = (d1 - d0).normalized()
        centre = b + bis * (r / math.cos(th[k] / 2.0))
        mid = centre + ((b - centre).normalized() * r)
        if (p0 - cur).length > 1e-6:
            edges.append(bd.Edge.make_line(cur, p0))
        edges.append(bd.Edge.make_three_point_arc(p0, mid, p1))
        cur = p1
    if (P[-1] - cur).length > 1e-6:
        edges.append(bd.Edge.make_line(cur, P[-1]))
    centre_line.last_radii = eff
    return bd.Wire(edges)


def wire_length(w):
    return sum(e.length for e in w.edges())


# ------------------------------------------------------------------ members
def tube(pts, od, radii=None):
    """Solid round tube (closed ends) of outer diameter `od` swept along the centre line."""
    w = centre_line(pts, radii)
    pl = bd.Plane(origin=w.position_at(0), z_dir=w.tangent_at(0))
    prof = bd.Face(bd.Wire.make_circle(od / 2.0, pl))
    return bd.sweep(prof, path=w, transition=bd.Transition.ROUND).solids()[0]


def beam(pts, w, h, radii=None, r=None, lateral=(0, 0, 1)):
    """Rounded-rectangle box section: `w` along the app-Z (lateral) direction projected into the
    profile plane, `h` perpendicular to it (the side-view depth of the member); corner radius r."""
    wire = centre_line(pts, radii)
    t = wire.tangent_at(0)
    lat = _v(lateral)
    lat = (lat - t * lat.dot(t)).normalized()
    pl = bd.Plane(origin=wire.position_at(0), x_dir=lat, z_dir=t)
    face = bd.Rectangle(w, h).faces()[0]
    rr = min(r if r is not None else 0.2 * min(w, h), 0.49 * min(w, h))
    if rr > 0.05:
        face = bd.fillet(face.vertices(), rr)
    face = (pl * face).faces()[0]
    return bd.sweep(face, path=wire, transition=bd.Transition.ROUND).solids()[0]


def _poly_face(outline):
    return bd.make_face(bd.Polyline(*[(float(x), float(y), 0.0) for x, y in outline], close=True))


def _hull2d(pts):
    """Convex hull (monotone chain) of 2-D points, counter-clockwise."""
    P = sorted(set((round(float(x), 6), round(float(y), 6)) for x, y in pts))
    if len(P) <= 2:
        return P

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for p in P:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(P):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(p)
    return lo[:-1] + hi[:-1]


def lobe_face(lobes, r):
    """2-D rounded outline: convex hull of the lobe centres offset outward by r (round joins)."""
    hull = _hull2d(lobes)
    if len(hull) == 1:
        return bd.make_face(bd.Wire.make_circle(r, bd.Plane.XY.shift_origin((hull[0][0], hull[0][1], 0))))
    if len(hull) == 2:
        (x0, y0), (x1, y1) = hull
        L = math.hypot(x1 - x0, y1 - y0)
        ang = math.degrees(math.atan2(y1 - y0, x1 - x0))
        slot = bd.SlotCenterToCenter(L, 2 * r, rotation=ang)
        return bd.Pos((x0 + x1) / 2.0, (y0 + y1) / 2.0) * slot.faces()[0]
    f = _poly_face(hull)
    return bd.offset(f, r, kind=bd.Kind.ARC).faces()[0]


def _extrude_z(face, z0, z1):
    lo, hi = min(z0, z1), max(z0, z1)
    return bd.extrude(bd.Pos(0, 0, lo) * face, amount=hi - lo).solids()[0]


def _holes_z(solid, holes, z0, z1):
    lo, hi = min(z0, z1) - 1.0, max(z0, z1) + 1.0
    for (x, y, d) in holes or []:
        solid = solid - bd.Solid.make_cylinder(d / 2.0, hi - lo, bd.Plane(origin=(x, y, lo), z_dir=(0, 0, 1)))
    return solid


def plate(outline, z0, z1, holes=None, r=None):
    """Flat plate in the side view: polygon `outline` (x, y) extruded across app z0..z1."""
    f = _poly_face(outline)
    if r:
        try:
            f = bd.fillet(f.vertices(), r)
        except Exception:                                  # corner too tight: keep it sharp
            pass
    return _holes_z(_extrude_z(f, z0, z1), holes, z0, z1)


def lobe_plate(lobes, r, z0, z1, holes=None):
    return _holes_z(_extrude_z(lobe_face(lobes, r), z0, z1), holes, z0, z1)


def joggle_plate(lobes, r, t, path, holes=None, axis="x"):
    """Plate whose mid-surface is joggled laterally: intersection of the side-view outline (lobes, r)
    extruded across z with a band (polyline `path` offset +-t/2) drawn in the (axis, z) plane and
    extruded along the other side-view axis.  axis "x": path = [(x, z), ...] (top view, the joggle
    runs fore-aft); axis "y": path = [(y, z), ...] (front view, the joggle runs up-down)."""
    side = lobe_face(lobes, r)
    zs = [z for _, z in path]
    side_s = _extrude_z(side, min(zs) - t - 2.0, max(zs) + t + 2.0)
    band = bd.offset(bd.Polyline(*[(float(u), float(z), 0.0) for u, z in path]), t / 2.0,
                     kind=bd.Kind.INTERSECTION, side=bd.Side.BOTH)
    band_f = band.faces()[0] if band.faces() else bd.make_face(band)
    span = 5000.0
    if axis == "x":
        # sketch (u = app x, v = app z), normal app -y: x cross y = (1,0,0) x (0,0,1) = (0,-1,0)
        pl = bd.Plane(origin=(0, -span, 0), x_dir=(1, 0, 0), z_dir=(0, -1, 0))
    else:
        # sketch (u = app y, v = app z), normal app +x: (0,1,0) x (0,0,1) = (1,0,0)
        pl = bd.Plane(origin=(-span, 0, 0), x_dir=(0, 1, 0), z_dir=(1, 0, 0))
    f = (pl * band_f).faces()[0]
    band_s = bd.extrude(f, amount=2 * span if axis != "x" else -2 * span).solids()[0]
    out = side_s & band_s
    out = out.solids()[0] if hasattr(out, "solids") else out
    zlo, zhi = min(zs) - t, max(zs) + t
    return _holes_z(out, holes, zlo, zhi)


def inside_polygon(p, poly, margin=0.0):
    """True if side-view point p is inside polygon `poly` and at least `margin` from its edges."""
    x, y = float(p[0]), float(p[1])
    n, inside = len(poly), False
    dmin = 1e18
    for i in range(n):
        (x0, y0), (x1, y1) = poly[i][:2], poly[(i + 1) % n][:2]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            inside = not inside
        dx, dy = x1 - x0, y1 - y0
        L2 = dx * dx + dy * dy or 1e-12
        t = max(0.0, min(1.0, ((x - x0) * dx + (y - y0) * dy) / L2))
        dmin = min(dmin, math.hypot(x - (x0 + t * dx), y - (y0 + t * dy)))
    return inside and dmin >= margin


def poly_face(outline, r=None):
    """Side-view polygon (x, y) -> face; optional corner fillet r (kept sharp where it does not fit)."""
    f = _poly_face(outline)
    if r:
        try:
            f = bd.fillet(f.vertices(), r)
        except Exception:
            pass
    return f


def zoned_plate(outline, zone, narrow, wide, wall_t, holes=None, r=None):
    """Pressed side plate whose lateral position changes by zone (a pivot plate that sits outboard of the
    swingarm around the pivot and steps in to the engine-mount width ahead of it).

    outline: side-view polygon [(x, y), ...] (mm); zone: build123d Face (side view) of the outboard area;
    narrow / wide: (z0, z1) of the plate outside / inside the zone; wall_t: width of the stepped wall that
    joins them (a band just outside the zone, spanning both z ranges).  Returns one solid (fused)."""
    f = poly_face(outline, r)
    a = f - zone
    b = f & zone
    ring = (bd.offset(zone, wall_t, kind=bd.Kind.ARC) - zone) & f
    parts = []
    for face, (z0, z1) in ((a, narrow), (b, wide), (ring, (min(narrow + wide), max(narrow + wide)))):
        for ff in face.faces():
            if ff.area > 1.0:
                parts.append(_extrude_z(ff, z0, z1))
    body = parts[0]
    for p in parts[1:]:
        body = body.fuse(p)
    sol = body.solids()
    body = sol[0] if len(sol) == 1 else bd.Compound(sol)
    zs = list(narrow) + list(wide)
    return _holes_z(body, holes, min(zs), max(zs)) if holes else body


def cyl(p0, p1, d):
    p0, p1 = _v(p0), _v(p1)
    ax = p1 - p0
    return bd.Solid.make_cylinder(d / 2.0, ax.length, bd.Plane(origin=p0, z_dir=ax.normalized()))


def boss(p0, p1, od, id_=None):
    s = cyl(p0, p1, od)
    if id_:
        a, b = _v(p0), _v(p1)
        ax = (b - a).normalized()
        s = s - cyl(a - ax * 1.0, b + ax * 1.0, id_)
    return s


def gusset(pts, t):
    """Planar polygon (3-D points, coplanar) thickened symmetrically by t along its normal."""
    P = [_v(p) for p in pts]
    n = (P[1] - P[0]).cross(P[2] - P[0]).normalized()
    f = bd.make_face(bd.Polyline(*[p - n * (t / 2.0) for p in P], close=True))
    return bd.extrude(f, amount=t, dir=n).solids()[0]


def box(centre, size):
    return bd.Solid.make_box(size[0], size[1], size[2],
                             bd.Plane(origin=(centre[0] - size[0] / 2, centre[1] - size[1] / 2, centre[2] - size[2] / 2)))


# ------------------------------------------------------------------ member tables
def build_member(m):
    k = m["kind"]
    if k == "tube":
        return tube(m["pts"], m["od"], m.get("radii"))
    if k == "beam":
        return beam(m["pts"], m["w"], m["h"], m.get("radii"), m.get("r"), m.get("lateral", (0, 0, 1)))
    if k == "plate":
        return plate(m["outline"], m["z0"], m["z1"], m.get("holes"), m.get("r"))
    if k == "lobes":
        return lobe_plate(m["lobes"], m["r"], m["z0"], m["z1"], m.get("holes"))
    if k == "joggle":
        return joggle_plate(m["lobes"], m["r"], m["t"], m["path"], m.get("holes"), m.get("axis", "x"))
    if k == "zoned":
        return zoned_plate(m["outline"], m["zone"], m["narrow"], m["wide"], m["wall_t"], m.get("holes"), m.get("r"))
    if k == "boss":
        return boss(m["p0"], m["p1"], m["od"], m.get("id"))
    if k == "gusset":
        return gusset(m["pts"], m["t"])
    if k == "box":
        return box(m["centre"], m["size"])
    raise ValueError(f"unknown member kind {k!r}")


def build_members(members):
    out = []
    for m in members:
        try:
            out.append((m.get("name", m["kind"]), build_member(m)))
        except Exception as e:                            # name the failing member
            raise RuntimeError(f"member {m.get('name')} ({m['kind']}): {e}") from e
    return out


def _vol(s):
    try:
        return sum(x.volume for x in s.solids())
    except Exception:
        return 0.0


def _bbox_overlap(a, b, pad=0.5):
    A, B = a.bounding_box(), b.bounding_box()
    return not (A.max.X + pad < B.min.X or B.max.X + pad < A.min.X or A.max.Y + pad < B.min.Y or
                B.max.Y + pad < A.min.Y or A.max.Z + pad < B.min.Z or B.max.Z + pad < A.min.Z)


def _sane_union(nb, v_body, v_s):
    """OCCT sometimes returns an empty or partial shape without raising (DR650SE frame 2026-12-17: a
    footrest boss fused into 0 solids and wiped the frame body).  A union must keep at least the
    larger operand's volume and cannot exceed the sum."""
    if nb is None or (hasattr(nb, "is_valid") and not nb.is_valid):
        return False
    v = _vol(nb)
    return max(v_body, v_s) - 1.0 <= v <= v_body + v_s + 1.0


def fuse_members(named, cutters=()):
    """Boolean union of all member solids (fixed order), then subtract the cutters (bores through
    the fused body, e.g. engine-bolt and pivot holes).  Returns (solid, report).
    Every boolean is volume-checked (see _sane_union); a failed union is retried with a fuzzy
    tolerance (0.01 mm), then the member is kept as a separate solid of the compound; a failed or
    implausible cut (removes more than the cutter's own volume) is skipped and reported."""
    rep = {"fused": [], "fuzzy": [], "compound": [], "cut": []}
    body = None
    loose = []
    for name, s in named:
        if body is None:
            body = s
            rep["fused"].append(name)
            continue
        vb, vs = _vol(body), _vol(s)
        done = False
        for tol in (None, 0.01):
            try:
                nb = body.fuse(s, tol=tol) if tol else body.fuse(s)
                nb = nb.clean() if hasattr(nb, "clean") else nb
                if _sane_union(nb, vb, vs):
                    body = nb
                    rep["fuzzy" if tol else "fused"].append(name)
                    done = True
                    break
            except Exception:
                pass
        if not done:
            loose.append(s)
            rep["compound"].append(name)
    for name, c in cutters:
        if not _bbox_overlap(body, c):
            rep.setdefault("cut_noop", []).append(name)
            continue
        try:
            vb, vc = _vol(body), _vol(c)
            nb = body - c
            v = _vol(nb)
            if not (vb - vc - 1.0 <= v <= vb + 1.0) or (hasattr(nb, "is_valid") and not nb.is_valid):
                raise RuntimeError(f"implausible cut volume {vb:.0f} -> {v:.0f} (cutter {vc:.0f})")
            body = nb
            rep["cut"].append(name)
        except Exception as e:
            rep.setdefault("cut_failed", []).append(f"{name}: {e}"[:160])
    if loose:
        body = bd.Compound([body, *loose])
    if isinstance(body, bd.Part) or hasattr(body, "solids"):
        sol = body.solids()
        rep["solids"] = len(sol)
        rep["volume"] = round(sum(x.volume for x in sol), 1)
        if len(sol) == 1 and not loose:
            body = sol[0]
        elif len(sol) > 1:
            body = bd.Compound(sol)
    return body, rep
