"""Rear-suspension linkage: planar kinematics (pure python) + cushion lever / rod generators (build123d).

Kinematics (MODELING-PLAN 5.2 step 5, checks S2/S3): a "lever on the frame, rods to the swingarm"
linkage (Suzuki DR650SE FIG.543A; also the Honda Pro-Link family when the roles are swapped):

    P  swingarm pivot (frame)            R  rear axle (on the swingarm)
    E  rod <-> swingarm bracket          D  lever <-> frame pivot
    C  lever <-> rod                     B  lever <-> shock lower eye
    A  shock upper eye (frame)           |C-E| = rod length

The swingarm turns by phi about P (+ = counter-clockwise seen from the right = wheel DOWN, the
BikeModel rotation.z sign).  E follows the swingarm; C is the intersection of the circles
(D, |D-C|) and (E, rod) on the branch continuous with the rest pose; the lever turns by psi about D;
B follows the lever; the shock length is |A-B|.  All points in the app frame (x fwd, y up), mm.

`Linkage.table()` gives the pose() table: rear-wheel travel (vertical axle displacement from the
rest pose, + = compressed, BikeModel state.rearTravel) -> swingarm / lever / rod / shock transforms.

Generators take plain mm numbers (the caller pulls them from a ParamView) and model in the APP
orientation about the node origin (x fwd, y up, z right); `wheel.to_cad()` converts at export.
"""
from __future__ import annotations

import math


# ------------------------------------------------------------------ planar helpers
def _rot(p, o, a):
    c, s = math.cos(a), math.sin(a)
    x, y = p[0] - o[0], p[1] - o[1]
    return (o[0] + c * x - s * y, o[1] + s * x + c * y)


def _d(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _ang(a, b):
    return math.atan2(b[1] - a[1], b[0] - a[0])


def circle_circle(c0, r0, c1, r1, near):
    """Intersection of two circles closest to `near` (None if they do not meet)."""
    dx, dy = c1[0] - c0[0], c1[1] - c0[1]
    L = math.hypot(dx, dy)
    if L < 1e-9 or L > r0 + r1 + 1e-9 or L < abs(r0 - r1) - 1e-9:
        return None
    a = (r0 * r0 - r1 * r1 + L * L) / (2 * L)
    h = math.sqrt(max(0.0, r0 * r0 - a * a))
    mx, my = c0[0] + a * dx / L, c0[1] + a * dy / L
    s = [(mx - h * dy / L, my + h * dx / L), (mx + h * dy / L, my - h * dx / L)]
    return min(s, key=lambda p: _d(p, near))


class Linkage:
    """Rest-pose hard points (mm, app x/y) + rod length -> poses."""

    def __init__(self, *, P, R, A, B, C, D, E, rod):
        self.P, self.R, self.A, self.B, self.C, self.D, self.E = (tuple(map(float, p[:2])) for p in (P, R, A, B, C, D, E))
        self.rod = float(rod)
        self.r_dc = _d(self.D, self.C)
        self.closure = {"rod_rest_mm": _d(self.C, self.E) - self.rod}      # residual of the rest pose (mm)

    def pose(self, phi, near_c=None):
        """Swingarm rotation phi (rad, + = wheel down) -> dict of the linkage pose (None past a toggle)."""
        E = _rot(self.E, self.P, phi)
        C = circle_circle(self.D, self.r_dc, E, self.rod, near_c or self.C)
        if C is None:
            return None
        psi = _ang(self.D, C) - _ang(self.D, self.C)
        psi = math.atan2(math.sin(psi), math.cos(psi))
        B = _rot(self.B, self.D, psi)
        R = _rot(self.R, self.P, phi)
        L = _d(self.A, B)
        return {"phi": phi, "psi": psi, "E": E, "C": C, "B": B, "R": R, "shock": L,
                "travel": R[1] - self.R[1], "rod_angle": _ang(E, C),
                "shock_angle": math.atan2(B[0] - self.A[0], -(B[1] - self.A[1]))}

    def rest(self):
        return self.pose(0.0)

    def sweep(self, phi0, phi1, step):
        """Poses from phi0 to phi1 (rad); branch continuity from the rest pose outwards."""
        def walk(end):                      # from the rest pose (phi = 0) towards `end`
            near, seq = self.C, []
            m = max(1, int(math.ceil(abs(end) / step)))
            for k in range(m + 1):
                p = self.pose(end * k / m, near)
                if p is None:
                    break
                near = p["C"]
                seq.append(p)
            return seq
        lo, hi = walk(min(phi0, phi1)), walk(max(phi0, phi1))
        return list(reversed(lo)) + hi[1:]

    def phi_at(self, key, value, lo=-0.6, hi=0.8, step=math.radians(0.05)):
        """Swingarm angle where pose[key] (travel or shock) equals value (linear interpolation)."""
        seq = self.sweep(lo, hi, step)
        for a, b in zip(seq, seq[1:]):
            if (a[key] - value) * (b[key] - value) <= 0 and a[key] != b[key]:
                f = (value - a[key]) / (b[key] - a[key])
                return a["phi"] + f * (b["phi"] - a["phi"])
        return None

    def at(self, key, value):
        phi = self.phi_at(key, value)
        return None if phi is None else self.pose(phi, self._near(phi))

    def _near(self, phi):
        # continuation of the rest branch up to phi
        near = self.C
        n = max(1, int(abs(phi) / math.radians(0.25)))
        for k in range(1, n + 1):
            p = self.pose(phi * k / n, near)
            if p is None:
                return near
            near = p["C"]
        return near

    def table(self, travel_from, travel_to, step_mm=2.0):
        """Rows from travel_from to travel_to (mm, relative to the rest pose)."""
        rows = []
        n = int(round((travel_to - travel_from) / step_mm))
        rest = self.rest()
        for k in range(n + 1):
            t = travel_from + (travel_to - travel_from) * k / n
            p = self.at("travel", t)
            if p is None:
                raise ValueError(f"linkage has no pose at travel {t:.1f} mm")
            rows.append({
                "travel": round(p["travel"] / 1000.0, 6),
                "swingarm": round(p["phi"], 6),
                "axle": [round(p["R"][0] / 1000.0, 6), round(p["R"][1] / 1000.0, 6)],
                "lever": round(p["psi"], 6),
                "rodPos": [round(p["E"][0] / 1000.0, 6), round(p["E"][1] / 1000.0, 6)],
                "rodAngle": round(p["rod_angle"], 6),
                "shock": round(p["shock"] / 1000.0, 6),
                "shockAngle": round(p["shock_angle"], 6),
                "dShock": round((p["shock"] - rest["shock"]) / 1000.0, 6),
            })
        return rows


# ------------------------------------------------------------------ generators (build123d)
def _bd():
    import build123d as bd
    return bd


def boss_z(r_out, r_in, z0, z1, x=0.0, y=0.0):
    """Tube along app z centred on (x, y) between z0 and z1."""
    bd = _bd()
    lo, hi = min(z0, z1), max(z0, z1)
    t = bd.Solid.make_cylinder(r_out, hi - lo, bd.Plane(origin=(x, y, lo), z_dir=(0, 0, 1)))
    if r_in > 0:
        t = t - bd.Solid.make_cylinder(r_in, hi - lo + 2, bd.Plane(origin=(x, y, lo - 1), z_dir=(0, 0, 1)))
    return t


def plate_hull(circles, z0, z1):
    """Extruded (along z) convex hull of circles [(x, y, r), ...] in the xy plane."""
    bd = _bd()
    pts = []
    for x, y, r in circles:
        for k in range(48):
            a = 2 * math.pi * k / 48
            pts.append((x + r * math.cos(a), y + r * math.sin(a)))
    hull = _convex_hull(pts)
    face = bd.make_face(bd.Polyline(*[(px, py, z0) for px, py in hull], close=True))
    return bd.extrude(face, amount=z1 - z0)


def _convex_hull(pts):
    pts = sorted(set((round(x, 4), round(y, 4)) for x, y in pts))

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(p)
    return lo[:-1] + hi[:-1]


def cushion_lever(*, C, B, bore_d, bore_c, bore_b, wall, web_t):
    """Triangular cushion lever about its frame pivot D = (0, 0) (lever-local, app orientation).

    C, B       rest positions of the rod and shock bores relative to D (mm, x/y)
    bore_*     (bearing OD, boss width) of the front (D), centre (C) and shock (B) bores; the bosses are
               centred on z = 0 and bored to the bearing OD (bearings are separate parts)
    wall       boss wall; web_t web thickness (z)
    """
    bd = _bd()
    (dD, wD), (dC, wC), (dB, wB) = bore_d, bore_c, bore_b
    rD, rC, rB = dD / 2 + wall, dC / 2 + wall, dB / 2 + wall
    web = plate_hull([(0.0, 0.0, rD * 0.85), (C[0], C[1], rC * 0.85), (B[0], B[1], rB * 0.85)], -web_t / 2, web_t / 2)
    # lightening pocket through the web (cast lever, CGI) between the three bosses
    cx, cy = (C[0] + B[0]) / 3.0, (C[1] + B[1]) / 3.0
    side = min(math.hypot(*C), math.hypot(*B), math.hypot(C[0] - B[0], C[1] - B[1]))
    pocket_r = max(3.0, 0.14 * side)
    body = web - bd.Solid.make_cylinder(pocket_r, web_t + 2, bd.Plane(origin=(cx, cy, -web_t / 2 - 1), z_dir=(0, 0, 1)))
    for (x, y), r, w in (((0.0, 0.0), rD, wD), ((C[0], C[1]), rC, wC), ((B[0], B[1]), rB, wB)):
        body = body + boss_z(r, 0.0, -w / 2, w / 2, x, y)
    for (x, y), d, w in (((0.0, 0.0), dD, wD), ((C[0], C[1]), dC, wC), ((B[0], B[1]), dB, wB)):
        body = body - boss_z(d / 2, 0.0, -w / 2 - 1, w / 2 + 1, x, y)
    return body


def cushion_rod(*, length, hole_a, hole_b, end_od, waist, t):
    """One cushion rod (dogbone) along local +x: eye a at the origin, eye b at (length, 0); plate
    thickness t centred on z = 0."""
    bd = _bd()
    ra = rb = end_od / 2.0
    w = waist / 2.0
    outline = [(0, -w), (length, -w), (length, w), (0, w)]
    bar = bd.extrude(bd.make_face(bd.Polyline(*[(x, y, -t / 2) for x, y in outline], close=True)), amount=t)
    body = bar + boss_z(ra, 0, -t / 2, t / 2, 0, 0) + boss_z(rb, 0, -t / 2, t / 2, length, 0)
    body = body - boss_z(hole_a / 2, 0, -t, t, 0, 0) - boss_z(hole_b / 2, 0, -t, t, length, 0)
    return body
