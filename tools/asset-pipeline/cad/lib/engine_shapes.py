"""Shape helpers for engine internals (build123d, mm): involute gears, roller-chain sprockets, coil springs, tubes,
revolved profiles along z or y.  No dimension lives here: every size is an argument (MODELING-PLAN section 4)."""
from __future__ import annotations

import math

import build123d as bd

from . import engine_case as EC
from . import frame_tubes as FT
from .engine_cylinder import cut_all, union_all


def poly_prism(pts, z0, z1):
    return EC.prism(FT.poly_face([(float(x), float(y)) for x, y in pts]), z0, z1)


def tube_z(r_out, z0, z1, r_in=0.0, x=0.0, y=0.0):
    lo, hi = min(z0, z1), max(z0, z1)
    s = bd.Solid.make_cylinder(r_out, hi - lo, bd.Plane(origin=(x, y, lo), z_dir=(0, 0, 1)))
    if r_in > 0.0:
        s = s - bd.Solid.make_cylinder(r_in, hi - lo + 2.0, bd.Plane(origin=(x, y, lo - 1.0), z_dir=(0, 0, 1)))
    return s


def revolve_z(rz):
    """Solid of revolution about z from a closed [(r, z), ...] polygon."""
    wire = bd.Polyline(*[(float(r), 0.0, float(z)) for r, z in rz], close=True)
    return bd.revolve(bd.make_face(wire), bd.Axis.Z)


def revolve_y(ry):
    """Solid of revolution about y from a closed [(r, y), ...] polygon (valve-frame parts: axis = local +Y)."""
    return bd.Rot(-90, 0, 0) * revolve_z(ry)


def along_y(shape):
    """A shape modelled along +z, turned so its axis is local +y."""
    return bd.Rot(-90, 0, 0) * shape


def placed(shape, origin, z_dir, x_dir=None):
    """Shape modelled along +z at the origin, placed with its z axis along z_dir at origin (3-tuples)."""
    pl = bd.Plane(origin=origin, z_dir=z_dir, x_dir=x_dir) if x_dir else bd.Plane(origin=origin, z_dir=z_dir)
    return pl.location * shape


def _inv(a):
    return math.tan(a) - a


def gear_outline(teeth, module, *, phase_deg=0.0, addendum=1.0, dedendum=1.25, pressure_deg=20.0, backlash=0.0,
                 flank_pts=6, root_pts=3, tip_pts=3):
    """Involute spur-gear outline [(x, y)] (tooth centred on phase_deg).  backlash = total circular backlash of the
    pair (mm at the pitch circle): each gear thins its teeth by half of it."""
    r = teeth * module / 2.0
    pa = math.radians(pressure_deg)
    rb = r * math.cos(pa)
    ra = r + addendum * module
    rf = max(r - dedendum * module, 1.0)
    s = math.pi * module / 2.0 - backlash / 2.0
    psi = s / (2.0 * r) + _inv(pa)                     # half angle of the tooth at the base circle (+ inv)

    def half(rho):
        if rho <= rb:
            return psi
        return psi - _inv(math.acos(rb / rho))
    # flank radii from max(rb, rf) to ra; tip clipped where the tooth gets pointed
    r0 = max(rb, rf)
    rs = [r0 + (ra - r0) * k / (flank_pts - 1) for k in range(flank_pts)]
    rs = [x for x in rs if half(x) > 0.02 / x] or [r0]
    pitch = 2.0 * math.pi / teeth
    pts = []
    for k in range(teeth):
        c = math.radians(phase_deg) + k * pitch
        # root arc from the previous gap centre to this tooth's root (below the flank)
        a_root = c - min(psi, pitch / 2.0 - 1e-3)
        a_gap = c - pitch / 2.0
        for j in range(root_pts):
            a = a_gap + (a_root - a_gap) * j / max(1, root_pts - 1)
            pts.append((rf * math.cos(a), rf * math.sin(a)))
        if rf < rb:
            pts.append((rb * math.cos(c - psi), rb * math.sin(c - psi)))
        for rho in rs:                                  # left flank up
            a = c - half(rho)
            pts.append((rho * math.cos(a), rho * math.sin(a)))
        rt = rs[-1]
        ht = half(rt)
        for j in range(1, tip_pts - 1):
            a = c - ht + 2.0 * ht * j / (tip_pts - 1)
            pts.append((rt * math.cos(a), rt * math.sin(a)))
        for rho in reversed(rs):                        # right flank down
            a = c + half(rho)
            pts.append((rho * math.cos(a), rho * math.sin(a)))
        if rf < rb:
            pts.append((rb * math.cos(c + psi), rb * math.sin(c + psi)))
        a_root2 = c + min(psi, pitch / 2.0 - 1e-3)
        a_gap2 = c + pitch / 2.0
        for j in range(root_pts - 1):
            a = a_root2 + (a_gap2 - a_root2) * j / max(1, root_pts - 1)
            pts.append((rf * math.cos(a), rf * math.sin(a)))
    # de-duplicate consecutive points
    out = []
    for p in pts:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 1e-3:
            out.append(p)
    if math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 1e-3:
        out.pop()
    return out


def gear(teeth, module, z0, z1, *, bore_r=0.0, phase_deg=0.0, x=0.0, y=0.0, web=None, **kw):
    """Spur gear prism z0..z1 (centre x, y); optional web = (r_web_out, r_hub, z0w, z1w): the rim is cut back to a
    thinner web between r_hub and r_web_out."""
    pts = gear_outline(teeth, module, phase_deg=phase_deg, **kw)
    g = poly_prism([(px + x, py + y) for px, py in pts], z0, z1)
    cuts = []
    if bore_r > 0.0:
        cuts.append(tube_z(bore_r, z0 - 1.0, z1 + 1.0, x=x, y=y))
    if web:
        r_o, r_h, zw0, zw1 = web
        for a, b in ((z0 - 1.0, zw0), (zw1, z1 + 1.0)):
            if b - a > 0.2:
                cuts.append(tube_z(r_o, a, b, r_in=r_h, x=x, y=y))
    return cut_all(g, cuts) if cuts else g


def sprocket_outline(teeth, pitch, roller_d, *, phase_deg=0.0, n_per_tooth=16, tip_extra=None):
    """Roller-chain sprocket outline: tip circle minus the roller seats (seat centres on the pitch circle at
    phase_deg + k * 360 / teeth: the tooth GAPS)."""
    rp = pitch / (2.0 * math.sin(math.pi / teeth))
    rr = roller_d / 2.0 + 0.1
    ra = rp + (tip_extra if tip_extra is not None else 0.3 * pitch)
    n = teeth * n_per_tooth
    seats = [(rp * math.cos(math.radians(phase_deg) + 2 * math.pi * k / teeth),
              rp * math.sin(math.radians(phase_deg) + 2 * math.pi * k / teeth)) for k in range(teeth)]
    # tooth flank: seat circle widened toward the tip (tangent lines at 35 deg) -> approximate by a larger circle
    pts = []
    for i in range(n):
        a = math.radians(phase_deg) + 2 * math.pi * (i + 0.5) / n - math.pi / teeth / n_per_tooth
        d = (math.cos(a), math.sin(a))
        t_min = ra
        for c in seats:
            cd = c[0] * d[0] + c[1] * d[1]
            if cd <= 0:
                continue
            # widened seat: circle radius grows linearly outward (flank angle) -> use two circles
            for rad, off in ((rr, 0.0), (rr * 1.9, 0.55 * rr)):
                cc = (c[0] + off * c[0] / rp, c[1] + off * c[1] / rp)
                ccd = cc[0] * d[0] + cc[1] * d[1]
                disc = rad ** 2 - (cc[0] ** 2 + cc[1] ** 2 - ccd ** 2)
                if disc >= 0.0:
                    t = ccd - math.sqrt(disc)
                    if 0.0 < t < t_min:
                        t_min = t
        pts.append((t_min * d[0], t_min * d[1]))
    return pts, rp


def sprocket(teeth, pitch, roller_d, z0, z1, *, phase_deg=0.0, bore_r=0.0, x=0.0, y=0.0):
    pts, rp = sprocket_outline(teeth, pitch, roller_d, phase_deg=phase_deg)
    s = poly_prism([(px + x, py + y) for px, py in pts], z0, z1)
    if bore_r > 0.0:
        s = s - tube_z(bore_r, z0 - 1.0, z1 + 1.0, x=x, y=y)
    return s


def coil_spring(mean_r, wire_d, length, coils, *, ground=True):
    """Coil spring along +z from z = 0 to z = length (ends ground flat when `ground`)."""
    pitch = length / coils
    ext = wire_d if ground else 0.0
    h = bd.Helix(pitch=pitch, height=length + 2.0 * ext, radius=mean_r).moved(bd.Location((0, 0, -ext)))
    pl = bd.Plane(origin=h @ 0, z_dir=h % 0)
    s = bd.sweep(pl * bd.Circle(wire_d / 2.0), path=h, is_frenet=True)
    if ground:
        box = bd.Box(4 * mean_r + 4 * wire_d, 4 * mean_r + 4 * wire_d, length,
                     align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
        s = s & box
    return s


def ring_sector(c, r_in, r_out, a0, a1, z0, z1, n=24):
    pts = [(c[0] + r_out * math.cos(math.radians(a0 + (a1 - a0) * k / (n - 1))),
            c[1] + r_out * math.sin(math.radians(a0 + (a1 - a0) * k / (n - 1)))) for k in range(n)]
    pts += [(c[0] + r_in * math.cos(math.radians(a1 - (a1 - a0) * k / (n - 1))),
             c[1] + r_in * math.sin(math.radians(a1 - (a1 - a0) * k / (n - 1)))) for k in range(n)]
    return poly_prism(pts, z0, z1)


def bar(p0, p1, w, z0, z1):
    """Straight flat bar (side view width w) between p0 and p1, z0..z1, rounded ends."""
    return EC.prism(EC.lobes([tuple(p0), tuple(p1)], w / 2.0), z0, z1)


__all__ = ["poly_prism", "tube_z", "revolve_z", "revolve_y", "along_y", "placed", "gear_outline", "gear",
           "sprocket_outline", "sprocket", "coil_spring", "ring_sector", "bar", "union_all", "cut_all"]
