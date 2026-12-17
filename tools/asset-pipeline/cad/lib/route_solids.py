"""Solids along bent-tube centre lines (cad/lib/exhaust_route.py routes) and the small placement helpers the
exhaust / intake / drivetrain packages share.  App frame, mm.

    tube(route, od, id_)              hollow (id_ > 0) or solid bent tube: one swept annulus over the whole route
    band(p0, t, e_out, length, r_in, t_wall, ang0, ang1)
                                      straight part-cylindrical shell (heat covers): angles about the axis t from
                                      e_out (0 deg) toward t x e_out (90 deg)
    to_local(shape, M) / world_to_parent(Mw, Mp)
The sweep path is a build123d Wire of the route's lines and three-point arcs (G1 by construction), swept with a
corrected-Frenet frame (is_frenet=False): the annulus stays perpendicular to the tangent along the whole path.
"""
from __future__ import annotations

import math

import build123d as bd

from . import exhaust_route as ER
from .front_wheel_build import m_inv_rigid, m_mul


def _v(p):
    return bd.Vector(float(p[0]), float(p[1]), float(p[2]))


def route_wire(r):
    edges = []
    for s in r["segments"]:
        if s["kind"] == "line":
            edges.append(bd.Edge.make_line(_v(s["a"]), _v(s["b"])))
        else:
            mid, _ = ER._arc_point(s, 0.5)
            edges.append(bd.Edge.make_three_point_arc(_v(s["a"]), _v(mid), _v(s["b"])))
    return bd.Wire(edges)


def tube(r, od, id_=0.0):
    p0, t0 = ER.point_at(r, 0.0)
    plane = bd.Plane(origin=_v(p0), z_dir=_v(t0))
    face = bd.make_face(plane * bd.Circle(od / 2.0))
    if id_ > 0:
        face = (face - bd.make_face(plane * bd.Circle(id_ / 2.0))).faces()[0]
    sol = bd.sweep(face, path=route_wire(r), is_frenet=False, transition=bd.Transition.RIGHT)
    return sol.solids()[0]


def _arc_pts(ro, ri, a0, a1, n=48):
    pts = [(ro * math.cos(a0 + (a1 - a0) * k / n), ro * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]
    pts += [(ri * math.cos(a1 - (a1 - a0) * k / n), ri * math.sin(a1 - (a1 - a0) * k / n)) for k in range(n + 1)]
    return pts


def sector_shell(ro, ri, ang0, ang1, z0, z1):
    """Part-cylindrical shell about local Z between z0 and z1, true arcs (angles from +X toward +Y)."""
    a0, a1 = math.radians(ang0), math.radians(ang1)
    am = 0.5 * (a0 + a1)

    def P(r, a):
        return (r * math.cos(a), r * math.sin(a), z0)
    w = bd.Wire([bd.Edge.make_three_point_arc(_v(P(ro, a0)), _v(P(ro, am)), _v(P(ro, a1))),
                 bd.Edge.make_line(_v(P(ro, a1)), _v(P(ri, a1))),
                 bd.Edge.make_three_point_arc(_v(P(ri, a1)), _v(P(ri, am)), _v(P(ri, a0))),
                 bd.Edge.make_line(_v(P(ri, a0)), _v(P(ro, a0)))])
    return bd.extrude(bd.Face(w), amount=z1 - z0)


def ellipse_face(a_lat, b_vert, plane):
    """Ellipse with semi-axis a_lat along plane x and b_vert along plane y."""
    if a_lat >= b_vert:
        return bd.make_face(plane * bd.Ellipse(a_lat, b_vert))
    return bd.make_face(plane * bd.Ellipse(b_vert, a_lat, rotation=90))


def axis_frame(p, x, z):
    """4x4 (app mm): origin p, local z along z, local x along x (orthogonalised)."""
    zl = math.sqrt(sum(c * c for c in z))
    zz = [c / zl for c in z]
    d = sum(x[i] * zz[i] for i in range(3))
    xx = [x[i] - d * zz[i] for i in range(3)]
    xl = math.sqrt(sum(c * c for c in xx))
    xx = [c / xl for c in xx]
    yy = [zz[1] * xx[2] - zz[2] * xx[1], zz[2] * xx[0] - zz[0] * xx[2], zz[0] * xx[1] - zz[1] * xx[0]]
    return [[xx[0], yy[0], zz[0], p[0]], [xx[1], yy[1], zz[1], p[1]], [xx[2], yy[2], zz[2], p[2]], [0, 0, 0, 1.0]]


def bd_loc(M):
    """build123d Location of a rigid 4x4 (mm)."""
    from OCP.gp import gp_Trsf
    T = gp_Trsf()
    T.SetValues(*[float(M[i][j]) for i in range(3) for j in range(4)])
    return bd.Location(T)


def to_local(shape, Mw):
    """World-built shape -> the local frame of a node whose world matrix is Mw."""
    return shape.moved(bd_loc(m_inv_rigid(Mw)))


def world_to_parent(Mw, Mp):
    return m_mul(m_inv_rigid(Mp), Mw) if Mp is not None else Mw


def vol(s):
    try:
        return float(s.volume)
    except Exception:
        return 0.0
