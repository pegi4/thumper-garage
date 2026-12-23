"""Bodywork package (MODELING-PLAN 5.2 step 12): fuel tank (FIG.420A: tank, filler cap, molding, front cover,
front-cover brackets, cushions, mount bolts / spacers), seat (505A: seat assy = cover/foam + base, cushions,
brackets, nuts, bolts), frame covers (445A: RH / LH covers, RH heat shields, screws, washers, grommets), headlamp
cover + front fender (451A, on the steering), rear fender (474A: front / rear bodies, extension, mud guard, frame-
cover plates, bolts, washers, screw, cushions) and the decal regions of the tape / emblem items (plain colour
blocks on their own material slots: no artwork is traced).

Shapes: build123d.  Closed volumes (tank, seat) are lofts of closed sections (periodic splines; the thin seat pan
a polygon loft); thin panels (covers, fenders, cowl) are B-spline surfaces through point grids thickened to the
wall (bd.thicken) and trimmed by side-view outline prisms.  Every part is a closed solid.  Mounts are placed on the
built chassis surfaces (cad/lib/body_env.Env ray casts), so parts touch what they mount to.

A bike script (cad/dr650se/bodywork.py) supplies cfg: keys, nodes, items, mat, explode, std_override, steer,
fuel_cock, rear_axle_bottom, rear_tyre_r.  World app mm throughout (+X fwd, +Y up, +Z right).
"""
from __future__ import annotations

import math
import os

import build123d as bd
import numpy as np

from . import engine_cylinder as ECY
from . import rear_grip_path as RGP
from .body_env import ELEC_GLB, STEER_PREFIX, Env, node_boxes
from .front_wheel_build import REPO, m_mul, m_rz, m_t
from .pkg_build import Pkg
from .route_solids import bd_loc

WALL_CLEAR = 4.0          # mm, panel inner face to any chassis part (E)
X1_LOCK_MM = 21.5         # mm, tank / front cover to the swept steering parts at full lock (X1 >= 15; +6.5 for the 8 x 6 mm binning, ruled rows, 0.5 deg steps and 3 mm samples: 16 -> 12.1, 19.5 -> 14.0 measured)


# ====================================================================== small helpers
_T0 = [None]


def _progress(label):
    """stage timing on stderr (the CAD run is long; a silent stall is otherwise invisible)"""
    import sys
    import time
    if _T0[0] is None:
        _T0[0] = time.time()
    print(f"[body_parts] {time.time() - _T0[0]:7.1f} s  {label}", file=sys.stderr, flush=True)


def Vc(p):
    return bd.Vector(float(p[0]), float(p[1]), float(p[2]))


def ip(pl, x):
    """Linear interpolation of a polyline [[x, y], ...] (sorted on x); clamps at the ends."""
    a = np.asarray(sorted([list(map(float, q)) for q in pl], key=lambda q: q[0]), float)
    return float(np.interp(x, a[:, 0], a[:, 1]))


def runmax(vals, k=2):
    v = np.asarray(vals, float)
    return np.array([v[max(0, i - k):i + k + 1].max() for i in range(len(v))])


def wire3(pts, closed=True, poly=False):
    P = [Vc(p) for p in pts]
    if poly:
        return bd.Wire.make_polygon(P, close=True)
    if closed:
        return bd.Wire(bd.Edge.make_spline(P, periodic=True))
    return bd.Wire(bd.Edge.make_spline(P))


def wire_mixed(sec):
    """closed section = one open spline edge through sec["spline"] + straight edges through sec["poly"] back to the
    spline's start (smooth cover top, crisp hem / inner face: a spline through the hem corners rings)"""
    S = [Vc(p) for p in sec["spline"]]
    chain = [S[-1]] + [Vc(p) for p in sec["poly"]] + [S[0]]
    return bd.Wire([bd.Edge.make_spline(S)] + [bd.Edge.make_line(chain[i], chain[i + 1])
                                               for i in range(len(chain) - 1)])


def _sec_wire(sec, poly, rev=False):
    if isinstance(sec, dict):
        if rev:
            sec = {"spline": list(reversed(sec["spline"])), "poly": list(reversed(sec["poly"]))}
        return wire_mixed(sec)
    return wire3(list(reversed(sec)) if rev else sec, poly=poly)


def loft(sections, poly=False):
    """Ruled loft through closed sections (dense sections keep it smooth; OCCT's approximated loft overshoots
    between closely spaced, non-uniform sections).  Winding is fixed from a two-section probe."""
    from OCP.BRepOffsetAPI import BRepOffsetAPI_ThruSections

    def thru(ws):
        b = BRepOffsetAPI_ThruSections(True, True, 1e-6)
        b.CheckCompatibility(False)          # keep the given seam / parametrisation (the check twists the sections)
        for w in ws:
            b.AddWire(w.wrapped)
        b.Build()
        return bd.Solid(b.Shape())

    ws = [_sec_wire(sec, poly) for sec in sections]
    if thru(ws[:2]).volume < 0:
        ws = [_sec_wire(sec, poly, rev=True) for sec in sections]
    s = thru(ws)
    if s.volume <= 0:
        import json as _j
        _j.dump([[list(map(float, q)) for q in (sec["spline"] + sec["poly"] if isinstance(sec, dict) else sec)]
                 for sec in sections],
                open(os.path.join(REPO, "build", "body", "loft_fail.json"), "w"))
        raise RuntimeError(f"loft: non-positive volume {s.volume}")
    return s


def grid_face(G):
    return bd.Face.make_surface_from_array_of_points([[Vc(p) for p in row] for row in G])


def thick(face, t, toward):
    """Thicken a face by t toward the side containing the point `toward`."""
    c = face.center()
    n = face.normal_at(c)
    amt = t if n.dot(Vc(toward) - c) > 0 else -t
    s = bd.thicken(face, amt)
    ss = s.solids() if hasattr(s, "solids") else [s]
    return max(ss, key=lambda q: q.volume)


def prism_xy(outline, z0, z1, spline=True):
    pts = [Vc((p[0], p[1], z0)) for p in outline]
    w = bd.Wire(bd.Edge.make_spline(pts, periodic=True)) if spline else bd.Wire.make_polygon(pts, close=True)
    return bd.extrude(bd.Face(w), amount=z1 - z0, dir=(0, 0, 1))


def largest(s):
    ss = s.solids() if hasattr(s, "solids") else [s]
    if not ss:
        raise RuntimeError("largest: empty shape")
    return max(ss, key=lambda q: q.volume)


def box(x0, x1, y0, y1, z0, z1):
    return ECY.box(x0, x1, y0, y1, z0, z1)


def rz(deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return [[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]


def box_at(c, size, rot=None):
    b = box(-size[0] / 2, size[0] / 2, -size[1] / 2, size[1] / 2, -size[2] / 2, size[2] / 2)
    M = [list(r) for r in (rot or rz(0.0))]
    M[0][3], M[1][3], M[2][3] = float(c[0]), float(c[1]), float(c[2])
    return b.moved(bd_loc(M))


def cyl(p0, p1, d):
    return ECY.cyl(tuple(map(float, p0)), tuple(map(float, p1)), float(d))


def tube_ring(p0, p1, do, di):
    a, b = np.asarray(p0, float), np.asarray(p1, float)
    e = 0.02 * (b - a)
    return cyl(a, b, do) - cyl(a - e, b + e, di)


def tube_loft(path, d, n=20):
    """Round tube along a polyline as ONE ruled loft of n-gon sections (perpendicular to the averaged tangent;
    n = 20 keeps the chord error <= 0.2 mm up to d = 16 mm): a clean watertight mesh, unlike a union of cylinders and
    joint spheres (slivers where they meet nearly tangent)."""
    P = np.asarray(path, float)
    secs, ref = [], None
    for i in range(len(P)):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        t /= np.linalg.norm(t)
        if ref is None:
            ref = np.array([0.0, 1.0, 0.0]) if abs(t[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
        u = ref - (ref @ t) * t
        u /= np.linalg.norm(u)
        v = np.cross(t, u)
        ref = u                                       # parallel transport: no twist between sections
        secs.append([tuple(P[i] + 0.5 * d * (math.cos(a) * u + math.sin(a) * v))
                     for a in np.linspace(0.0, 2.0 * math.pi, n, endpoint=False)])
    return loft(secs, poly=True)


def polytube(path, d):
    """Round tube through a polyline (cylinders + spheres at the joints): robust swept rod."""
    parts = [cyl(a, b, d) for a, b in zip(path[:-1], path[1:]) if np.linalg.norm(np.subtract(b, a)) > 0.5]
    parts += [bd.Solid.make_sphere(d / 2.0).moved(bd.Location(Vc(p))) for p in path[1:-1]]
    return ECY.union_all(parts)


def zinner(solid, x, y, side, d=1.0):
    """Innermost |z| of `solid` on the half-line (x, y, z), z from 0 outward on one side; None if it misses."""
    probe = cyl((x, y, 0.0), (x, y, side * 600.0), d)
    hit = solid & probe
    ss = hit.solids() if hasattr(hit, "solids") else []
    if not ss:
        return None
    bb = bd.Compound(ss).bounding_box()
    return float(bb.min.Z if side > 0 else -bb.max.Z)


def zsurf(solid, x, y, side, d=1.0):
    """Outermost |z| of `solid` on the line (x, y, z) on one side; None if the line misses it."""
    probe = cyl((x, y, 0.0), (x, y, side * 600.0), d)
    hit = solid & probe
    ss = hit.solids() if hasattr(hit, "solids") else []
    if not ss:
        return None
    bb = bd.Compound(ss).bounding_box()
    return bb.max.Z if side > 0 else -bb.min.Z


def ysurf(solid, x, z, up=True, d=1.0):
    """Highest (up) / lowest y of `solid` on the vertical line (x, z)."""
    probe = cyl((x, -100.0, z), (x, 2000.0, z), d)
    hit = solid & probe
    ss = hit.solids() if hasattr(hit, "solids") else []
    if not ss:
        return None
    bb = bd.Compound(ss).bounding_box()
    return bb.max.Y if up else bb.min.Y


def steer_keepout(E, origin, axis, normal, lock_deg, margin, s_range=(-420.0, 300.0), ds=8.0, dz=6.0, zlim=180.0,
                  n_far=260.0):
    """Solid swept-steering keep-out (X1): every steering part sample (fork, brackets, bars, levers, lamp bracket;
    Env STEER_PREFIX nodes) rotated about the steering axis over -lock..+lock, binned in the axis frame (s along
    the axis, n = forward normal, z lateral); per (s, z) bin the REARMOST swept n, grown by `margin` (spherical
    dilation over the neighbouring bins, plus half a bin diagonal).  The keep-out is everything in front of that
    rear envelope: a ruled loft of (n, z) polygons, one per s row.  Returns (solid or None, info)."""
    names = [n for n in E.names if n.startswith(STEER_PREFIX) and not n.startswith(
        ("tyre_front", "rim_front", "spokes_front", "hub_front", "tube_front"))]
    O3 = np.array([origin[0], origin[1], 0.0])
    A3 = np.array([axis[0], axis[1], 0.0])
    N3 = np.array([normal[0], normal[1], 0.0])
    # STEER_PREFIX is a broad name filter (it also matches the rear master cylinder mc_*_rear, the engine's
    # clutch_cover*, the carburettor throttle_switch): keep only nodes that lie near the steering head at rest
    far = [n for n in names if float(((E.V[n] - O3) @ N3).min()) < -200.0]
    names = [n for n in names if n not in far]
    if not names:
        return None, {"nodes": 0}
    P = np.concatenate([np.concatenate([E.V[n], E.S[n]]) if n in E.S else E.V[n] for n in names]) - O3
    sv, nv, zv = P @ A3, P @ N3, P[:, 2]
    keep = (sv >= s_range[0] - margin) & (sv <= s_range[1] + margin)
    sv, nv, zv = sv[keep], nv[keep], zv[keep]
    S = np.arange(s_range[0], s_range[1] + 0.5 * ds, ds)
    Z = np.arange(-zlim, zlim + 0.5 * dz, dz)
    nmin = np.full((len(S), len(Z)), np.inf)
    i_s = np.clip(np.round((sv - S[0]) / ds).astype(int), 0, len(S) - 1)
    ok_s = np.abs(sv - S[i_s]) <= 0.5 * ds
    step = math.radians(0.5)
    for phi in np.arange(-math.radians(lock_deg), math.radians(lock_deg) + 0.5 * step, step):
        c, sn = math.cos(phi), math.sin(phi)
        n2, z2 = nv * c - zv * sn, nv * sn + zv * c
        i_z = np.round((z2 - Z[0]) / dz).astype(int)
        ok = ok_s & (i_z >= 0) & (i_z < len(Z))
        np.minimum.at(nmin, (i_s[ok], i_z[ok]), n2[ok])
    env = np.full_like(nmin, np.inf)
    ks, kz = int(math.ceil(margin / ds)), int(math.ceil(margin / dz))
    half = 0.5 * math.hypot(ds, dz)
    for a in range(-ks, ks + 1):
        for b in range(-kz, kz + 1):
            r2 = margin ** 2 - (a * ds) ** 2 - (b * dz) ** 2
            if r2 < 0:
                continue
            sh = np.full_like(nmin, np.inf)
            src_s = slice(max(0, a), len(S) + min(0, a))
            dst_s = slice(max(0, -a), len(S) - max(0, a))
            src_z = slice(max(0, b), len(Z) + min(0, b))
            dst_z = slice(max(0, -b), len(Z) - max(0, b))
            sh[dst_s, dst_z] = nmin[src_s, src_z]
            env = np.minimum(env, sh - math.sqrt(r2) - half)
    rows = [i for i in range(len(S)) if np.isfinite(env[i]).any()]
    if not rows:
        return None, {"nodes": len(names), "rows": 0}
    secs = []
    for i in range(rows[0], rows[-1] + 1):
        e = np.minimum(np.where(np.isfinite(env[i]), env[i], n_far), n_far - 1.0)
        e = np.maximum(e, -n_far)
        poly = [(e[j], Z[j]) for j in range(len(Z))] + [(n_far, Z[-1]), (n_far, Z[0])]
        secs.append([tuple(O3 + S[i] * A3 + n * N3 + np.array([0.0, 0.0, z])) for n, z in poly])
    fin = env[np.isfinite(env)]
    info = {"nodes": len(names), "excludedFar": far, "rows": len(secs), "sRange": [float(S[rows[0]]), float(S[rows[-1]])],
            "rearmostN": round(float(fin.min()), 1), "marginMm": margin, "lockDeg": lock_deg}
    return loft(secs, poly=True), info


def cut_keep(shape, keep):
    """shape minus the keep-out, per solid; the largest remaining piece of each solid is kept."""
    if keep is None:
        return shape
    out = []
    for q in (shape.solids() if hasattr(shape, "solids") else [shape]):
        r = q - keep
        rs = r.solids() if hasattr(r, "solids") else [r]
        if rs:
            out.append(max(rs, key=lambda v: v.volume))
    return out[0] if len(out) == 1 else bd.Compound(out)


# M3 integration with the electrical package (built against the M1 + M2 base bike, so it does not know the panels):
# the panels it touches get seats / pockets / holes for the parts they carry or wrap, cut from the electrical
# export's world boxes (+ margin, mm; <= the 1 mm float gap so the carried parts stay in contact).  The rows are the
# bike rest-scan clashes of the first M3 assembly (dr-m3-assemble 2026-12-18, chassis rest: tail lamp 26 mm in the
# tail stalk, speedometer 24.7 mm in the headlamp cover, CDI 11 mm / relays 4.7 mm in the inner fender, ignition
# coil / horn / horn tab 6-9 mm in the tank underside, licence lamp 5.8 mm in the extension).
ELEC_CUTS = {
    "fuel_tank_420a": (["ignition_coil", "ignition_coil_bracket", "ignition_coil_screw", "ht_cord_seal", "horn",
                        "horn_bolt_1", "frame_tab_horn"], 1.0,
                       "tank underside pockets (tunnel) over the ignition coil / HT-cord seal and around the horn + its "
                       "frame tab (350A / 333A parts sit under the tank front)"),
    "headlamp_cover_451a": (["speedometer", "speedometer_cushion", "speedometer_nut"], 1.0,
                            "cut-out at the cover's top-rear edge around the speedometer case (the meter sits inside "
                            "the cover's rear opening; CGI-2027: case visible above / behind the cover edge)"),
    "rear_fender_body_474a": (["tail_lamp", "tail_lamp_lens", "tail_lamp_pad", "tail_lamp_cushion", "tail_lamp_spacer",
                               "tail_lamp_washer", "tail_lamp_screw", "license_bracket_cushion", "license_bracket_washer",
                               "license_bracket_nut", "license_bracket_screw", "license_bracket_pad", "turn_nut_rear"],
                              0.2,
                              "lamp seat on the tail stalk: the stalk is cut down to the 339A lamp body's base (the lamp "
                              "housing is the rear part of the CGI wedge) + grommet / screw holes for the lamp and the "
                              "licence bracket, pockets for the rear turn-signal nuts"),
    "rear_fender_front_body": (["cdi_unit", "cdi_screw", "cdi_nut", "starter_interlock_relay", "turn_signal_relay"], 0.5,
                               "recesses in the inner fender (the under-seat tray) for the CDI unit and the two relays"),
    "rear_fender_extension": (["license_lamp", "license_lamp_cover", "license_lamp_lens", "license_lamp_cushion",
                               "license_lamp_nut", "license_lamp_spacer"], 0.3,
                              "licence-lamp opening in the extension"),
}


def elec_cut(shape, boxes, margin):
    """shape minus the boxes it overlaps (+ margin); the largest remaining solid kept.  -> (shape, boxes cut)."""
    bb = shape.bounding_box()
    n = 0
    for lo, hi in boxes:
        lo_, hi_ = np.asarray(lo) - margin, np.asarray(hi) + margin
        if (lo_[0] > bb.max.X or hi_[0] < bb.min.X or lo_[1] > bb.max.Y or hi_[1] < bb.min.Y or lo_[2] > bb.max.Z
                or hi_[2] < bb.min.Z):
            continue
        cut = bd.Pos(*((lo_ + hi_) / 2.0)) * bd.Box(*(hi_ - lo_))
        r = shape - cut
        rs = r.solids() if hasattr(r, "solids") else [r]
        if not rs:
            continue
        shape = max(rs, key=lambda v: v.volume)
        n += 1
    return shape, n


# ====================================================================== the package
def build(cfg, out_dir):
    P = Pkg(cfg, out_dir)
    pv, K, N, MAT, I = P.pv, cfg["keys"], cfg["nodes"], cfg["mat"], cfg["items"]
    E = Env.load(REPO)
    checks, layout, notes = {}, {}, {}
    G = {}
    # electrical-package interface (see ELEC_CUTS): wrap P.design so the listed panels get their cuts
    EB = node_boxes(REPO, ELEC_GLB, sorted({n for v in ELEC_CUTS.values() for n in v[0]} |
                                           {"turn_lamp_rear_l", "turn_lamp_rear_r"}))
    notes["electricalInterface"] = {"glb": ELEC_GLB, "found": len(EB), "cuts": {}}
    _design = P.design

    def design(node, shape, Mw, **kw):
        spec = ELEC_CUTS.get(node)
        if spec and EB:
            names, margin, why = spec
            shape, n = elec_cut(shape, [b for nm in names for b in EB.get(nm, [])], margin)
            notes["electricalInterface"]["cuts"][node] = {"boxesCut": n, "marginMm": margin, "why": why}
        return _design(node, shape, Mw, **kw)
    P.design = design

    def frame_top(x, z):
        t = E.ray((x, 1200.0, z), (0, -1, 0), names=["frame"])
        return 1200.0 - t if math.isfinite(t) else None

    # --------------------------------------------------------------- rig: steering (front fender, headlamp cover)
    steer = cfg["steer"]
    P.rig_node("rig_steer", "steer", steer["origin"], prov_keys=("chassis.head.bottom",
                                                                   "chassis.steering_axis.direction"),
               note="origin on the steering axis (chassis.head.bottom); local +Y = steering axis")
    P.rig["rig_steer"]["axis_dir"] = [steer["axis"][0], steer["axis"][1], 0.0]
    O = np.asarray(steer["origin"][:2], float)
    AX = np.asarray(steer["axis"][:2], float)
    NR = np.asarray(steer["normal"][:2], float)

    def s2w(s, n, z):
        q = O + s * AX + n * NR
        return [float(q[0]), float(q[1]), float(z)]

    def w2s(x, y):
        d = np.asarray([x, y], float) - O
        return float(d @ AX), float(d @ NR)

    _progress("FUEL TANK")
    # ================================================================ FUEL TANK (420A)
    with pv.part(N["tank"]):
        top_v = pv.raw(K["tank_top"])
        top_h = pv.raw(K["tank_top_hidden"])
        wft = pv.raw(K["tank_wing_front_top"])
        bot = pv.raw(K["tank_bottom"])
        xs_span = pv.raw(K["tank_x_span"])
        hw_pl = pv.raw(K["tank_half_width"])
        wall = pv.mm(K["tank_wall"])
        tun = pv.raw(K["tank_tunnel"])
        mounts = pv.raw(K["tank_mounts"])
        cap_L = float(pv.raw(K["tank_capacity"]))
        pv.raw(K["tank_width_sheet"])
        lock = float(pv.raw(K["steer_lock"]))
    x0, x1 = float(xs_span[0]), float(xs_span[1])
    top_c = sorted([list(p) for p in top_h] + [list(p) for p in top_v if p[0] <= 940.0], key=lambda q: q[0])
    front_top = sorted([list(p) for p in top_v if p[0] > 925.0] + [list(p) for p in wft], key=lambda q: q[0])
    front_top.append([x1, front_top[-1][1] - 10.0])
    bot_pl = sorted([[x0, ip(bot, x0) + 30.0]] + [list(p) for p in bot] + [[x1, ip(bot, x1) + 16.0]],
                    key=lambda q: q[0])

    def y_bot(x):
        return ip(bot_pl, x)

    def bb_top(x):
        return E.ytop(x - 4.0, x + 4.0, 26.0, names=["frame"])

    rise_in = float(tun["underside_rise"])
    clear_in = float(tun["wing_inner_clear"])
    roof_c = float(mounts["upper_cushion"]["t"])
    Tt = float(tun["half_width_top"])

    def ycen(x):
        return ip(top_c, x)

    def y_wtop(x):
        if x <= 925.0:
            return ycen(x) - (6.0 if x > 760 else 4.0)
        return ip(front_top, x)

    xs = np.unique(np.round(np.concatenate([np.linspace(x0, 700.0, 11), np.linspace(706.0, 940.0, 40),
                                            np.linspace(946.0, x1, 24)]), 2))
    zin = {}
    for side in (1, -1):
        vals = []
        for x in xs:
            z = E.zmax(x - 8.0, x + 8.0, y_bot(x) - 4.0, y_wtop(x) + 2.0, side,
                       exclude=("fuel_cock", "bolt_hex_m6x20_421a"))
            vals.append(max(30.0, z + clear_in))
        # fair the inner wall: it may change by at most 1 mm per mm along x (no kinks in the loft)
        v = np.asarray(vals)
        zin[side] = np.array([float(np.max(v - 1.0 * np.abs(xs - x))) for x in xs])
    zin_sym = np.maximum(zin[1], zin[-1])
    hw0 = np.array([ip(hw_pl, x) for x in xs])
    G["tank_zin_raw"] = {"R": zin[1].tolist(), "L": zin[-1].tolist()}
    BX = [x for x in xs if 715.0 <= x <= 935.0 and ycen(x) - (bb_top(x) + roof_c) >= 26.0]

    def tank_solids(k, inner=0.0):
        W = hw0 * k
        wings = []
        for side in (1, -1):
            secs = []
            for i, x in enumerate(xs):
                zi = zin_sym[i] + inner
                yb = y_bot(x) + inner
                yt = y_wtop(x) - inner
                H = yt - yb
                D = max(W[i] - zin_sym[i], 14.0) - 2 * inner
                ri = min(rise_in, 0.42 * H)
                pts = [(zi, yb + ri), (zi, yb + ri + 0.5 * (H - ri)), (zi + 0.07 * D, yt - 0.05 * H),
                       (zi + 0.45 * D, yt), (zi + 0.88 * D, yt - 0.22 * H), (zi + D, yb + 0.46 * H),
                       (zi + 0.86 * D, yb + 0.05 * H), (zi + 0.55 * D, yb + 0.30 * ri)]
                secs.append([(x, y, side * z) for z, y in pts])
            if side < 0:
                secs = [list(reversed(s)) for s in secs]
            wings.append(loft(secs))
        bsecs = []
        for x in BX:
            i = int(np.argmin(np.abs(xs - x)))
            zi, Wd = zin_sym[i], W[i]
            zb = zi + 0.40 * max(Wd - zi, 14.0)
            yt = ycen(x) - inner
            yr = bb_top(x) + roof_c + inner
            ywt = y_wtop(x) - inner
            yl = y_wtop(x) - 0.55 * (y_wtop(x) - y_bot(x))
            half = [(0.0, yt), (0.5 * zb, yt - 0.35 * (yt - ywt)), (zb, ywt - 3.0), (zb, yl),
                    (Tt + 0.45 * (zb - Tt), yr + 0.35 * (yl - yr)), (Tt, yr), (0.0, yr)]
            pts = half + [(-z, y) for z, y in reversed(half[1:-1])]
            bsecs.append([(x, y, z) for z, y in pts])
        return wings, loft(bsecs)

    # X1: the tank (and its molding / tape / front cover) stays >= 15 mm from every steering part swept over
    # +-chassis.steering_lock_deg; the cavity is measured with the keep-out grown by the wall
    keep_o, kinfo = steer_keepout(E, O, AX, NR, lock, X1_LOCK_MM)
    keep_i, _ = steer_keepout(E, O, AX, NR, lock, X1_LOCK_MM + wall)
    G["steerKeepout"] = kinfo

    def vol_L(parts):
        s = ECY.union_all(parts)
        if keep_i is not None:
            s = s - keep_i
        return s, sum(q.volume for q in s.solids()) / 1e6

    k, hist = 1.0, []
    for _ in range(7):
        wi, bi = tank_solids(k, inner=wall)
        _, vin = vol_L(wi + [bi])
        hist.append([round(k, 4), round(vin, 3)])
        if abs(vin - cap_L) / cap_L < 0.005:
            break
        if len(hist) >= 2 and abs(hist[-1][1] - hist[-2][1]) > 1e-6:
            k = hist[-1][0] + (cap_L - hist[-1][1]) * (hist[-1][0] - hist[-2][0]) / (hist[-1][1] - hist[-2][1])
        else:
            k *= 1.0 + 0.9 * (cap_L - vin) / vin
        k = float(min(1.5, max(0.6, k)))
    wings, bridge = tank_solids(k)
    wi, bi = tank_solids(k, inner=wall)
    _, v_in = vol_L(wi + [bi])
    W_final = hw0 * k
    pv.derived("geom.body.tank.width_factor", round(k, 4), [K["tank_half_width"], K["tank_capacity"]],
               "half-width profile x k so the cavity (outer loft offset inward by the wall) holds fuel.tank.capacity",
               unit="ratio", tol=0.08)
    tank = ECY.union_all(wings + [bridge])
    tank_env = tank                                  # plain outer envelope: the seat / pan are carved by it (a
    if keep_o is not None:                           # lighter boolean than with the finished tank)
        tank = tank - keep_o
    # fuel cock (intake package, 421A) bolts to the left wing underside: clear the wing locally down to the cock top
    # and close it with a flat boss face at the cock top
    ck = cfg["fuel_cock"]
    cx_, cy_, cz_ = [float(v) for v in ck["top"]]
    if "fuel_cock" in E.V:                           # the cock's top face (flange to the tank) = its highest point
        cy_ = float(E.V["fuel_cock"][:, 1].max())
        ck["top"] = [cx_, cy_, cz_]
    # clearance over the whole cock + its flange bolts (intake package geometry), a flange pad from the cock top
    # face up into the wing, and tapped holes for the 2 flange bolts (their shanks reach ~7 mm above the face)
    ckV = [E.V[n] for n in ("fuel_cock", "bolt_hex_m6x20_421a") if n in E.V]
    if ckV:
        A_ = np.concatenate(ckV)
        cbx = (float(A_[:, 0].min()) - 1.5, float(A_[:, 0].max()) + 1.5, float(A_[:, 2].min()) - 1.5,
               float(A_[:, 2].max()) + 1.5)
    else:
        cbx = (cx_ - 26.0, cx_ + 26.0, cz_ - 26.0, cz_ + 26.0)
    cock_cut = box(cbx[0], cbx[1], cy_ - 200.0, cy_, cbx[2], cbx[3])
    tank = tank - cock_cut
    yw_under = ysurf(tank, cx_, cz_, up=False)
    if yw_under is not None and yw_under > cy_ + 0.01:
        tank = ECY.union_all([tank, box(cbx[0] + 1.5, cbx[1] - 1.5, cy_, yw_under + 6.0, cbx[2] + 1.5, cbx[3] - 1.5)])
    if "bolt_hex_m6x20_421a" in E.V:
        Bv = E.V["bolt_hex_m6x20_421a"]
        for half in (Bv[Bv[:, 0] < cx_], Bv[Bv[:, 0] >= cx_]):
            if len(half):
                hx, hz = 0.5 * (half[:, 0].min() + half[:, 0].max()), 0.5 * (half[:, 2].min() + half[:, 2].max())
                tank = tank - cyl((hx, cy_ - 1.0, hz), (hx, float(half[:, 1].max()) + 1.0, hz), 6.0)
    # rear mounting tabs over the rear mount stacks (ref 15-18)
    rb = mounts["rear_bolt"]
    tab_pts, tabs = [], []
    for side in (1, -1):
        xt, zt = float(rb["x"]), side * float(rb["z"])
        ft = frame_top(xt, zt)
        if ft is None:
            raise RuntimeError("tank rear tab: no frame below")
        y_tab = ft + 18.0
        tabs.append(box(xt - 13.0, xt + 13.0, y_tab, y_tab + 2.5, *sorted((zt - side * 14.0, side * (zin_sym[0] + 12.0))))
                    - cyl((xt, y_tab - 1.0, zt), (xt, y_tab + 3.5, zt), 6.6))
        tab_pts.append({"x": xt, "z": zt, "frame_top": ft, "y_tab": y_tab})
    tank = ECY.union_all([tank] + tabs)
    # front cushions (ref 12) between the wing inner walls and the frame (head-tube gusset sides): peg + rubber
    fc = mounts["front_cushion"]
    fcush, pegs = [], []
    xi = float(fc["x"])
    i_f = int(np.argmin(np.abs(xs - xi)))
    for side in (1, -1):
        best = None
        for y in np.linspace(y_bot(xi) + 25.0, y_wtop(xi) - 25.0, 31):
            zi = zin_sym[i_f]
            t = E.ray((xi, y, side * zi), (0, 0, -side), names=["frame"], tmax=zi)
            if math.isfinite(t) and (best is None or t < best[0]):
                best = (t, y)
        if best is None:
            raise RuntimeError("tank front cushion: no frame inside the wing")
        t, y = best
        zf = side * (zin_sym[i_f] - t)
        # the ring ends at the wing inner wall's LOWEST |z| over its footprint (the faired wall varies along x)
        r_fc = 0.5 * float(fc["od"])
        z_wall = float(min(zin_sym[j] for j in range(len(xs)) if abs(xs[j] - xi) <= r_fc + 6.0))
        # the faired inner wall also bows inward with y: probe the tank solid over the ring's end-face disk
        loc_t = tank & box(xi - r_fc - 2.0, xi + r_fc + 2.0, y - r_fc - 2.0, y + r_fc + 2.0,
                           *sorted((side * 0.5, side * 200.0)))      # one boolean on the big tank, probes on the chunk
        for ddx, ddy in [(0.0, 0.0)] + [(r_fc * math.cos(a), r_fc * math.sin(a))
                                         for a in np.linspace(0.0, 2.0 * math.pi, 12, endpoint=False)]:
            zw = zinner(loc_t, xi + ddx, y + ddy, side)
            if zw is not None and zw > abs(zf):
                z_wall = min(z_wall, zw)
        L = min(float(fc["len"]), z_wall - abs(zf) - 0.3)
        fcush.append(([xi, y, zf], [xi, y, zf + side * L]))
        pegs.append(cyl([xi, y, zf + side * L], [xi, y, side * (zin_sym[i_f] + 4.0)], 14.0))
    tank = ECY.union_all([tank] + pegs)
    tank_v = sum(q.volume for q in tank.solids()) / 1e6
    notes["tankSolids"] = len(tank.solids())
    tank = largest(tank)
    P.design(N["tank"], tank, m_t(0.5 * (x0 + x1), ycen(880.0), 0.0), material=MAT["paint"], side="C",
             slot="paint_body", drill=False,
             extra={"cavityLitres": round(v_in, 3), "capacityLitres": cap_L, "outerSolidLitres": round(tank_v, 3),
                    "wallMm": wall, "widthFactor": round(k, 4), "widthIterations": hist})
    G["tank"] = {"xs": xs.tolist(), "zin": zin_sym.tolist(), "W": W_final.tolist(), "bridge_x": [BX[0], BX[-1]],
                 "cavity_L": v_in, "k": k, "tabs": tab_pts}
    checks["BW2.tank_cavity_L"] = {"value": round(v_in, 3), "target": cap_L,
                                   "errPct": round(100.0 * (v_in - cap_L) / cap_L, 2), "widthFactor": round(k, 4),
                                   "maxHalfWidthMm": round(float(W_final.max()), 1)}
    # ---------------- filler cap (ref 3) at the CGI cap position, seated on the top surface
    with pv.part(N["cap"]):
        cp = pv.raw(K["tank_cap"])
    xc = float(cp["centre_x"])
    yc = ysurf(tank, xc, 0.0)
    h_, od_ = float(cp["h"]), float(cp["od"])
    capS = ECY.union_all([cyl((xc, yc - 12.0, 0), (xc, yc + 5.0, 0), float(cp["neck_od"]) + 6.0),
                          cyl((xc, yc + 5.0, 0), (xc, yc + h_ - 5.0, 0), od_),
                          cyl((xc, yc + h_ - 5.5, 0), (xc, yc + h_, 0), od_ - 20.0),
                          box(xc - 17.0, xc + 17.0, yc + h_ - 1.0, yc + h_ + 6.0, -4.0, 4.0)])
    capS = largest(capS - tank)
    P.design(N["cap"], capS, m_t(xc, yc, 0.0), material=MAT["cap"], side="C")
    # ---------------- upper cushion (ref 13): saddle on the backbone under the tunnel roof
    uc = mounts["upper_cushion"]
    xu = float(uc["x"])
    yb_u = bb_top(xu)
    ang = math.degrees(math.atan2(bb_top(xu + 20.0) - bb_top(xu - 20.0), 40.0))
    ucush = box_at((xu, yb_u + roof_c / 2.0, 0.0), (float(uc["w"]), roof_c, 2 * Tt - 10.0), rz(ang))
    ucush = largest(ucush - tank)
    P.design(N["tank_cush_upper"], ucush, m_t(xu, yb_u, 0.0), material=MAT["rubber"], side="C", drill=False)
    for c0, c1 in fcush:
        sd = "r" if c0[2] > 0 else "l"
        P.design(f"{N['tank_cush_front']}_{sd}", tube_ring(c0, c1, float(fc["od"]), 8.0), m_t(*c0),
                 material=MAT["rubber"], side=sd.upper(), drill=False, item=I[N["tank_cush_front"]])
    # ---------------- rear stacks: grommet 18 (9x24x18) on the frame, spacer 17 inside, tab, cushion 16, bolt 15
    ss_, bs_ = [], []
    for tp in tab_pts:
        x, z, ft, yt = tp["x"], tp["z"], tp["frame_top"], tp["y_tab"]
        sd = "r" if z > 0 else "l"
        P.design(f"{N['tank_grommet']}_{sd}", tube_ring((x, ft, z), (x, yt, z), 24.0, 9.0), m_t(x, ft, z),
                 material=MAT["rubber"], side=sd.upper(), drill=False, item=I[N["tank_grommet"]])
        P.design(f"{N['tank_cush_rear']}_{sd}", tube_ring((x, yt + 2.5, z), (x, yt + 10.5, z), 24.0, 14.5),
                 m_t(x, yt + 2.5, z), material=MAT["rubber"], side=sd.upper(), drill=False,
                 item=I[N["tank_cush_rear"]])
        bs_.append(([x, yt + 10.5, z], [0.0, -1.0, 0.0]))
        ss_.append(([x, ft, z], [0.0, -1.0, 0.0]))
    P.hw(N["tank_spacer"], I[N["tank_spacer"]], ss_, material=MAT["steel"], drill=False)
    P.hw(N["tank_bolt"], I[N["tank_bolt"]], bs_, material=MAT["bolt"], drill=True)
    layout["tank"] = {"rearStacks": tab_pts, "frontCushions": fcush, "upperCushion": [xu, yb_u], "cockTop": ck["top"]}
    # ---------------- molding (ref 4): rubber edge along the wing outer lower edge, RH + LH runs of one part
    with pv.part(N["molding"]):
        md = float(pv.raw(K["tank_molding"])["od"])
    runs = []
    for side in (1, -1):
        path = []
        for i, x in enumerate(xs):
            if x < 690.0:
                continue
            zi = zin_sym[i]
            D = max(W_final[i] - zi, 14.0)
            path.append((float(x), y_bot(x) + 0.05 * (y_wtop(x) - y_bot(x)) - 1.0, side * (zi + 0.86 * D + 1.0)))
        runs.append(largest(cut_keep(tube_loft(path, md), keep_o) - tank - cock_cut))
    P.design(N["molding"], bd.Compound(runs), m_t(880.0, 790.0, 0.0), material=MAT["rubber"], side="C", drill=False,
             extra={"note": "two runs (RH, LH) of one molding, clipped over the wing lower flange"})
    # ---------------- TAPE SET (ref 2) decal region: 0.35 mm skin on the wing side, plain colour block
    with pv.part(N["tank_tape"]):
        dc = pv.raw(K["decals"])
    dx0, dx1 = dc["tank"]["x"]
    dy0, dy1 = dc["tank"]["y"]
    wo, _ = tank_solids(k, inner=-0.35)
    tapes = []
    for j, side in enumerate((1, -1)):
        reg = box(dx0, dx1, dy0, dy1, *sorted((side * 60.0, side * 400.0)))
        tapes.append(largest(cut_keep(wo[j] & reg, keep_o) - tank))
    P.design(N["tank_tape"], bd.Compound(tapes), m_t(0.5 * (dx0 + dx1), 0.5 * (dy0 + dy1), 0.0),
             material=MAT["decal_tank"], side="C", drill=False, modelled="texture")

    _progress("TANK FRONT COVER")
    # ================================================================ TANK FRONT COVER (420A ref 7) + brackets
    with pv.part(N["tfc"]):
        tfo = pv.raw(K["tfc_outline"])
        tfz = pv.mm(K["tfc_z"])
    tw = 2.5
    a = np.asarray(tfo, float)
    tfc_c = [float(a[:, 0].mean()), float(a[:, 1].mean())]
    flanks = [cut_keep(prism_xy(tfo, *sorted((side * (tfz - tw), side * tfz))), keep_o) for side in (1, -1)]
    yb_ = tfc_c[1] + 20.0
    xb_ = tfc_c[0] - 5.0

    def keep_front_x(y, z):                           # first x of the steering keep-out along +x at (y, z)
        if keep_o is None:
            return math.inf
        try:
            hit = bd.Edge.make_line(Vc((850.0, y, z)), Vc((1450.0, y, z))) & keep_o
            xs_ = [v.X for v in hit.vertices()]
        except Exception:                             # noqa: BLE001 (no intersection -> empty / error)
            xs_ = []
        return min(xs_) if xs_ else math.inf

    # X1: the bracket (arm + lug) stays behind the swept fork boots / tubes (keep-out, >= 15 mm)
    xb0 = xb_                                         # design position (pads keep it: they sit behind the sweep)
    x_env_lug = min(keep_front_x(y, side * z) for y in (yb_ - 12.0, yb_ + 2.0, yb_ + 16.0)
                    for z in (tfz - tw - 3.0, tfz - tw) for side in (1, -1))
    x_env_arm = min(keep_front_x(y, side * z) for y in (yb_ - 12.0, yb_ - 9.0)
                    for z in (2.0, 30.0, 60.0, 90.0, 115.0, tfz - tw - 3.0) for side in (1, -1))
    xb_ = min(xb_, x_env_lug - 14.0 - 1.0)
    arm_x1 = min(xb_ + 14.0, x_env_arm - 1.0)
    t_fr = E.ray((xb_, yb_, 0.0), (-1, 0, 0), names=["frame"])
    if not math.isfinite(t_fr):
        raise RuntimeError("front-cover bracket: no frame behind")
    # foot face = the FRONTMOST frame point over the foot footprint (the down tube is round / inclined)
    hits = [E.ray((xb_, yy, side * zz), (-1, 0, 0), names=["frame"]) for yy in (yb_ - 16.0, yb_, yb_ + 16.0)
            for zz in (2.0, 16.0, 30.0) for side in (1, -1)]
    xf = max(xb_ - t for t in hits if math.isfinite(t))
    brk, b8, b11, pads5, pads6 = [], [], [], [], []
    for side in (1, -1):
        zin_f = side * (tfz - tw)
        foot = box(xf, xf + 3.0, yb_ - 16.0, yb_ + 16.0, *sorted((side * 2.0, side * 30.0)))
        arm = box(xf, arm_x1, yb_ - 12.0, yb_ - 9.0, *sorted((side * 2.0, zin_f - side * 3.0)))
        lug = box(min(xb_ - 12.0, arm_x1 - 10.0), xb_ + 14.0, yb_ - 12.0, yb_ + 16.0,
                  *sorted((zin_f - side * 3.0, zin_f)))
        brk.append(ECY.union_all([foot, arm, lug]))
        brk_side = brk[-1]
        b11 += [([xf + 3.0, yb_ + 10.0, side * 16.0], [-1.0, 0.0, 0.0]),     # 12.6 mm apart; the lower head
                ([xf + 3.0, yb_ - 2.6, side * 16.0], [-1.0, 0.0, 0.0])]      # (d 12.4) clears the arm (top yb-9)
        b8 += [([xb_ + 6.0, yb_ - 4.0, side * tfz], [0.0, 0.0, -side]),      # 14 mm apart: the 12.4 mm
               ([xb_ + 6.0, yb_ + 10.0, side * tfz], [0.0, 0.0, -side])]     # flanges must not overlap
        pads5.append(largest(cut_keep(box(xb0 - 34.0, xb0 - 14.0, yb_ - 10.0, yb_ + 30.0,
                                          *sorted((zin_f, zin_f - side * 10.0))), keep_o) - brk_side))
        pads6.append(largest(cut_keep(box(xb0 - 30.0, xb0 - 5.0, yb_ - 70.0, yb_ - 35.0,
                                          *sorted((zin_f, zin_f - side * 7.0))), keep_o) - brk_side))
    P.design(N["tfc"], bd.Compound(flanks), m_t(tfc_c[0], tfc_c[1], 0.0), material=MAT["plastic_black"],
             side="C", slot="plastic_trim",
             extra={"note": "RH + LH flanks (the joining front web hidden behind the fender / oil cooler is not "
                            "modelled)"})
    P.design(N["tfc_bracket_r"], brk[0], m_t(xf, yb_, 0.0), material=MAT["steel_black"], side="R")
    P.design(N["tfc_bracket_l"], brk[1], m_t(xf, yb_, 0.0), material=MAT["steel_black"], side="L")
    P.hw(N["tfc_bolts_frame"], I[N["tfc_bolts_frame"]], b11, material=MAT["bolt"], drill=True)
    P.hw(N["tfc_bolts_cover"], I[N["tfc_bolts_cover"]], b8, material=MAT["bolt"], drill=True)
    for j, sd in enumerate("rl"):
        P.design(f"{N['tfc_pad5']}_{sd}", pads5[j], m_t(xb_, yb_, 0.0), material=MAT["rubber"], side=sd.upper(),
                 drill=True, item=I[N["tfc_pad5"]])
        P.design(f"{N['tfc_pad6']}_{sd}", pads6[j], m_t(xb_, yb_, 0.0), material=MAT["rubber"], side=sd.upper(),
                 drill=False, item=I[N["tfc_pad6"]])
    layout["tankFrontCover"] = {"bracketX": xb_, "armEndX": arm_x1, "keepoutFrontXLug": x_env_lug,
                                "keepoutFrontXArm": x_env_arm, "z": tfz, "bracketFrameX": xf, "bracketY": yb_}

    _progress("FRAME COVERS")
    # ================================================================ FRAME COVERS (445A)
    with pv.part(N["fc_r"]):
        fco = [list(p) for p in pv.raw(K["fc_outline"])]
        fcz = pv.raw(K["fc_z"])
        fct = pv.mm(K["fc_t"])
        fcx = pv.raw(K["fc_fix"])
    n_top = 6                       # the last outline points = the seat-skirt line: tucked 10 mm up under the skirt
    fco_t = fco[:-n_top] + [[p[0], p[1] + 10.0] for p in fco[-n_top:]]
    fo = np.asarray(fco_t, float)
    fx0, fx1 = fo[:, 0].min() - 12.0, fo[:, 0].max() + 12.0
    fy0, fy1 = fo[:, 1].min() - 12.0, fo[:, 1].max() + 12.0
    gx = np.linspace(fx0, fx1, 16)
    gy = np.linspace(fy0, fy1, 10)

    def base_z(x, y):
        u = (x - fx0) / (fx1 - fx0)
        v = (y - fy0) / (fy1 - fy0)
        zr, zf, zt = float(fcz["rear"]), float(fcz["front"]), float(fcz["top"])
        zb = zr + (zf - zr) * u ** 0.8
        return zb + (zt - zb) * max(0.0, v - 0.35) / 0.65 * 0.9 + 6.0 * math.sin(math.pi * u) * math.sin(math.pi * v)

    covers, cover_grid = {}, {}
    for side in (1, -1):
        cell = 1.8 * max(gx[1] - gx[0], gy[1] - gy[0])
        Zc = E.zfield(gx, gy, side, cell=cell)
        req = np.where(np.isfinite(Zc), Zc + WALL_CLEAR + fct, -np.inf)
        if side > 0:
            # Reserve the X1 air gap at the hot can plus room for the
            # shield, panel slope and interpolation between grid stations.
            hot = E.zfield(gx, gy, side, cell=cell, names=["muffler_body_r"])
            req = np.maximum(req, hot + 15.0 + 5.0 + fct)
        Zs = np.array([[base_z(x, y) for y in gy] for x in gx])
        bump = np.maximum(0.0, req - Zs)
        for _ in range(3):
            b2 = bump.copy()
            for i in range(len(gx)):
                for j in range(len(gy)):
                    b2[i, j] = max(bump[i, j], 0.7 * bump[max(0, i - 1):i + 2, max(0, j - 1):j + 2].max())
            bump = b2
        Zf = Zs + bump
        cover_grid[side] = Zf
        f = grid_face([[(gx[i], gy[j], side * Zf[i, j]) for j in range(len(gy))] for i in range(len(gx))])
        slab = thick(f, fct, (0.5 * (fx0 + fx1), 0.5 * (fy0 + fy1), 0.0))
        covers[side] = largest(slab & prism_xy(fco_t, *sorted((side * 20.0, side * 400.0))))
    G["frame_cover_grid"] = {"x": gx.tolist(), "y": gy.tolist(), "zR": cover_grid[1].tolist(),
                             "zL": cover_grid[-1].tolist()}

    def cover_z(side, x, y):
        Zf = cover_grid[side]
        i = float(np.interp(x, gx, np.arange(len(gx))))
        j = float(np.interp(y, gy, np.arange(len(gy))))
        i0, j0 = int(min(len(gx) - 2, math.floor(i))), int(min(len(gy) - 2, math.floor(j)))
        fi, fj = i - i0, j - j0
        return float((1 - fi) * (1 - fj) * Zf[i0, j0] + fi * (1 - fj) * Zf[i0 + 1, j0] + (1 - fi) * fj * Zf[i0, j0 + 1]
                     + fi * fj * Zf[i0 + 1, j0 + 1])

    def cover_out(side, x, y):
        """outer |z| of the built cover (the B-spline slab departs from the bilinear grid by up to ~15 mm where the
        muffler bump falls off); the grid value off the cover"""
        zo_ = zsurf(covers[side], x, y, side)
        return zo_ if zo_ is not None else cover_z(side, x, y)

    def cover_in(side, x, y):
        zi_ = zinner(covers[side], x, y, side)
        return zi_ if zi_ is not None else cover_z(side, x, y) - fct

    scr_xy, peg_xy = [float(v) for v in fcx["screw"]], [float(v) for v in fcx["peg"]]
    pegs_fc, screws, washers, grom = {}, [], [], []
    for side in (1, -1):
        zs = zsurf(covers[side], scr_xy[0], scr_xy[1], side, d=18.0) or cover_z(side, *scr_xy)  # outermost
        # cover point under the washer / screw head footprint (the cover is domed there)
        washers.append(([scr_xy[0], scr_xy[1], side * zs], [0.0, 0.0, -side]))
        screws.append(([scr_xy[0], scr_xy[1], side * (zs + 1.6)], [0.0, 0.0, -side]))
        zp = cover_z(side, *peg_xy) - fct
        best = None
        for dyy in np.linspace(-14.0, 14.0, 15):
            t = E.ray((peg_xy[0], peg_xy[1] + dyy, side * zp), (0, 0, -side), names=["frame"], tmax=zp)
            if math.isfinite(t) and (best is None or abs(dyy) < abs(best[1])):
                best = (t, dyy)
        if best is None:
            raise RuntimeError("frame-cover peg: no seat stay inside")
        t, dyy = best
        py = peg_xy[1] + dyy
        # ring seat = outermost stay point under the 18 mm ring footprint (the stay tube is round and inclined)
        zs_max = E.zmax_disk(peg_xy[0], py, 9.0, side, names=["frame"])
        zf_ = side * max(zp - t, zs_max if math.isfinite(zs_max) else -1e9)
        grom.append(((peg_xy[0], py, zf_), (peg_xy[0], py, zf_ + side * 10.0)))
        # Keep the grommet seated on the stay, incline the RH moulded
        # boss upwards within the 8 mm trace uncertainty over the inlet.
        root_y = py + (8.0 if side > 0 else 0.0)
        root_z = cover_in(side, peg_xy[0], root_y)
        pegs_fc[side] = cyl([peg_xy[0], py, zf_ + side * 10.0],
                            [peg_xy[0], root_y, side * (root_z + 1.0)], 8.0)
    for side in (1, -1):
        covers[side] = ECY.union_all([covers[side], pegs_fc[side]])
    # tessellated cover points (the seat skirt clears the real slab, which departs from the bilinear grid)
    # (vertices + points spread over every triangle at <= 2 mm: big flat triangles left the vertices too sparse)
    def surf_pts(shape, step=2.0):
        vv, tt = shape.tessellate(0.1, 0.1)
        Vt = np.array([[v.X, v.Y, v.Z] for v in vv])
        out = [Vt]
        for a_, b_, c_ in tt:
            A, B, C = Vt[a_], Vt[b_], Vt[c_]
            n_ = int(min(60, max(1, math.ceil(max(np.linalg.norm(B - A), np.linalg.norm(C - A),
                                                  np.linalg.norm(C - B)) / step))))
            if n_ <= 1:
                continue
            for i_ in range(n_ + 1):
                for j_ in range(n_ + 1 - i_):
                    out.append((A * (n_ - i_ - j_) + B * i_ + C * j_)[None, :] / n_)
        return np.concatenate(out)

    cov_pts = {sd: surf_pts(covers[sd]) for sd in (1, -1)}
    G["coverSamplePts"] = {str(sd): int(len(cov_pts[sd])) for sd in (1, -1)}
    P.design(N["fc_r"], covers[1], m_t(0.5 * (fx0 + fx1), 0.5 * (fy0 + fy1), 0.0), material=MAT["paint_plastic"],
             side="R", slot="paint_body")
    P.design(N["fc_l"], covers[-1], m_t(0.5 * (fx0 + fx1), 0.5 * (fy0 + fy1), 0.0), material=MAT["paint_plastic"],
             side="L", slot="paint_body")
    for g0, g1 in grom:
        sd = "r" if g0[2] > 0 else "l"
        P.design(f"{N['fc_grommet']}_{sd}", tube_ring(g0, g1, 18.0, 8.0), m_t(*g0), material=MAT["rubber"],
                 side=sd.upper(), drill=False, item=I[N["fc_grommet"]])
    P.hw(N["fc_washer"], I[N["fc_washer"]], washers, material=MAT["steel"], drill=False)
    P.hw(N["fc_screw"], I[N["fc_screw"]], screws, material=MAT["bolt"], drill=True)
    # RH heat shields (ref 2 No.1, ref 3 No.2): foil plates on the RH cover inner face over the muffler
    with pv.part(N["fc_shield1"]):
        pv.raw(K["fc_outline"])
    sh = []
    sh_rects = ((30.0, 150.0, 690.0, 780.0), (160.0, 260.0, 660.0, 740.0))
    for (sx0_, sx1_, sy0_, sy1_) in sh_rects:
        sx, sy = np.linspace(sx0_, sx1_, 6), np.linspace(sy0_, sy1_, 5)
        f = grid_face([[(x, y, cover_in(1, x, y) - 0.01) for y in sy] for x in sx])
        sh.append(thick(f, 0.6, (0.5 * (sx0_ + sx1_), 0.5 * (sy0_ + sy1_), 0.0)))
    P.design(N["fc_shield1"], sh[0], m_t(90.0, 735.0, 0.0), material=MAT["foil"], side="R", drill=True, lod="detail")
    P.design(N["fc_shield2"], sh[1], m_t(210.0, 700.0, 0.0), material=MAT["foil"], side="R", drill=True,
             lod="detail")
    # EMBLEM "650" (ref 5) regions on both covers
    with pv.part(N["fc_emblem"]):
        em = pv.raw(K["fc_emblem"])
    ems = []
    cx, cy = [float(v) for v in em["centre"]]
    for side in (1, -1):
        sx = np.linspace(cx - em["len"] / 2, cx + em["len"] / 2, 5)
        sy = np.linspace(cy - em["h"] / 2, cy + em["h"] / 2, 3)
        f = grid_face([[(x, y, side * (cover_out(side, x, y) + 0.02)) for y in sy] for x in sx])
        ems.append(thick(f, 0.3, (cx, cy, side * 1000.0)))
    P.design(N["fc_emblem"], bd.Compound(ems), m_t(cx, cy, 0.0), material=MAT["decal_650"], side="C", drill=False,
             modelled="texture")
    layout["frameCovers"] = {"screw": scr_xy, "peg": peg_xy, "grommets": grom}

    _progress("SEAT")
    # ================================================================ SEAT (505A)
    with pv.part(N["seat"]):
        stop = pv.raw(K["seat_top"])
        shift = pv.raw(K["seat_shift"])
        sbot = pv.raw(K["seat_side_bottom"])
        sspan = pv.raw(K["seat_x_span"])
        shw = pv.raw(K["seat_hw"])
        sbase = pv.raw(K["seat_base"])
        smt = pv.raw(K["seat_mounts"])
        pv.raw(K["seat_height"])
    sx0, sx1 = float(sspan[0]), float(sspan[1])
    dy, (fa, fb) = float(shift["dy"]), shift["fade_x"]

    def seat_top(x):
        f = 1.0 if x <= fa else max(0.0, 1.0 - (x - fa) / (fb - fa))
        return ip(stop, x) + dy * f

    def rail_top(x):
        return E.ytop(x - 3.0, x + 3.0, 92.0, names=["frame"], z0=60.0)

    cush_h, pan_t, ts = float(sbase["cushion_h"]), float(sbase["pan_t"]), 9.0
    cxs = [float(v) for v in smt["cushion_x"]]
    # cushion seats: the highest rail point under each 40 x 20 cushion (the rails slope); the pan bottom is flat
    # over each cushion's length (a sloped pan line cut 1.5 mm into the cushions' downhill ends)
    cush_pts = [(sx0 + 4.0, rail_top(sx0 + 4.0) + cush_h)]
    for x in cxs:
        yc_ = max(E.ytop(x - 20.0, x + 20.0, 85.0, names=["frame"], z0=65.0), rail_top(x)) + cush_h
        cush_pts += [(x - 20.0, yc_), (x, yc_), (x + 20.0, yc_)]

    def base_bot(x):
        y = ip(cush_pts, x)
        if x >= x0 - 20.0:
            y = max(y, ycen(min(max(x, x0), 925.0)) + 1.0)
        return y

    def wrap(x):                                     # 1 = skirt wraps down the side, 0 = seat lies on the tank
        return float(np.clip((660.0 - x) / 60.0, 0.0, 1.0))

    def skirt_hw(x, ysb, yb):
        h = ip(shw, x) + 14.0
        for side in (1, -1):
            if fx0 <= x <= fx1:                       # the cover's outer face anywhere under the skirt (+-15 mm:
                Pc = cov_pts[side]                    # the seat sections are up to 27 mm apart)
                kc = (np.abs(Pc[:, 0] - x) <= 15.0) & (Pc[:, 1] >= ysb - 12.0) & (Pc[:, 1] <= yb)  # vertices
                # are sparse: the cover rising just below the hem must not reach into the hem's chamfer
                if kc.any():
                    h = max(h, float((Pc[kc, 2] * side).max()) + ts + 2.0)
                    G.setdefault("seatSkirtCover", []).append([round(float(x), 1), side, round(float(ysb), 1),
                                                               round(float((Pc[kc, 2] * side).max()), 1)])
                else:
                    h = max(h, max(cover_z(side, x, yy) for yy in np.linspace(ysb, yb, 7)) + ts + 2.0)
            zo = E.zmax(x - 6.0, x + 6.0, ysb, yb, side)
            if math.isfinite(zo):
                h = max(h, zo + ts + 4.0)
        if x >= x0:
            i = int(np.argmin(np.abs(xs - x)))
            h = max(h, W_final[i] + 4.0)
        return h

    sxs = np.unique(np.round(np.concatenate([np.linspace(sx0, sx0 + 30.0, 4), np.linspace(sx0 + 45.0, 770.0, 26),
                                             np.linspace(780.0, sx1 - 1.0, 4),
                                             [c + d for c in cxs for d in (-20.0, 20.0)]]), 2))
    sxs = sxs[np.r_[True, np.diff(sxs) > 3.0]]       # no sliver spans next to the cushion-end sections
    seat_secs, base_secs, seat_low = [], [], (None, 1e9)
    for x in sxs:
        yt = seat_top(x)
        yb = base_bot(x) + pan_t
        w = wrap(x)
        ysb_w = min(ip(sbot, x), yb - 10.0)
        ysb = w * ysb_w + (1.0 - w) * (yb - 6.0)
        hw = ip(shw, x)
        hs = w * skirt_hw(x, ysb_w, yb) + (1.0 - w) * (hw + 8.0)
        if x > 770.0:
            f = max(0.25, (sx1 - x) / (sx1 - 770.0))
            hw, hs = hw * f, (hw + 8.0) * f
        H = max(yt - yb, 4.0 if x > sx1 - 12.0 else 6.0)      # thin nose tip (cover over the foam edge)
        yt = yb + H
        # section = the cover top + outer skirt as one smooth spline edge, then the skirt hem,
        # inner skirt face and underside as straight lines (a spline through the hem corners bowed the inner skirt
        # face ~20 mm inward, into the frame covers)
        sct_ = [(hs + 0.5, ysb + 6.0), (hs, yt - 0.62 * H), (0.95 * hw, yt - 0.30 * H), (0.55 * hw, yt - 0.08 * H),
                 (0.0, yt)]
        sct_ = sct_ + [(-z, y) for z, y in reversed(sct_[:-1])]
        hem = [(hs - 2.0, ysb), (hs - ts, ysb + 2.0), (hs - ts, yb - 0.6), (0.55 * (hs - ts), yb)]
        low = [(-z, y) for z, y in hem] + [(0.0, yb)] + list(reversed(hem))
        seat_secs.append({"spline": [(x, y, z) for z, y in sct_], "poly": [(x, y, z) for z, y in low]})
        bw = hs - ts - 2.0
        bh = [(0.0, yb), (0.7 * bw, yb), (bw, yb - 1.0), (bw, yb - pan_t), (0.0, yb - pan_t)]
        bpts = bh + [(-z, y) for z, y in reversed(bh[1:-1])]
        base_secs.append([(x, y, z) for z, y in bpts])
        if yt < seat_low[1]:
            seat_low = (float(x), float(yt))
    seat = loft(seat_secs)
    _progress("seat: lofted")
    base = loft([s for s, x in zip(base_secs, sxs) if x <= sx1 - 30.0], poly=True)
    # the front of the seat drapes over the tank: carve seat + pan with the tank's plain outer envelope (the
    # finished tank is far heavier for OCCT), then pocket both over the 2 rear tank-mount stacks (lower cushion
    # on the rail + tab + upper cushion + collar + bolt, from the rail top up to y_tab + 16.5)
    base = largest(base - tank_env)
    seat = largest(seat - tank_env)
    for tb_ in tabs:                                 # the tank's rear tabs reach out under the seat skirt
        base = largest(base - tb_)
        seat = largest(seat - tb_)
    for tp in tab_pts:
        pk = cyl((tp["x"], tp["frame_top"] - 1.0, tp["z"]), (tp["x"], tp["y_tab"] + 19.0, tp["z"]), 27.0)
        base = largest(base - pk)
        seat = largest(seat - pk)
    # 416A rear grips (fasteners package): the front of each grip tube (boss on the rail face at x 73 -> up and back
    # to the seat's rear end) runs under the seat skirt / through the pan's rear corner: keep-out channel (tube od
    # + 2 x 1 mm, boss od + 2 x 1 mm) cut from seat + pan, same path as the grips (cad/lib/rear_grip_path.py)
    with pv.part(N["seat"]):
        gp = RGP.grip_path(pv)
    gm = 1.0
    nk = 0
    for sd in (1.0, -1.0):
        P3 = [(x, y, sd * z) for x, y, z in gp["pts3"]]
        ko = [cyl(P3[k], P3[k + 1], gp["od"] + 2 * gm) for k in range(len(P3) - 1)]
        ko += [bd.Pos(*P3[k]) * bd.Solid.make_sphere(gp["od"] / 2.0 + gm) for k in range(1, len(P3))]
        ko.append(cyl((gp["xf"], gp["yf"], sd * (gp["z_face"] - 1.0)),
                      (gp["xf"], gp["yf"], sd * (gp["z_face"] + gp["boss"]["len"] + 14.0)), gp["boss"]["od"] + 2 * gm))
        for k_ in ko:
            kb = k_.bounding_box()
            for nm_ in ("seat", "base"):
                sh = seat if nm_ == "seat" else base
                bb = sh.bounding_box()
                if kb.min.X > bb.max.X or kb.max.X < bb.min.X:
                    continue
                r_ = largest(sh - k_)
                if abs(r_.volume - sh.volume) > 1e-3:
                    nk += 1
                if nm_ == "seat":
                    seat = r_
                else:
                    base = r_
    layout["rearGripKeepout"] = {"cuts": nk, "marginMm": gm, "tubeZ": [p_[2] for p_ in gp["pts3"]],
                                 "why": "416A grip tube under the seat skirt (fasteners package)"}
    _progress("seat: base lofted")
    pv.derived("geom.body.seat.low_point", [round(seat_low[0], 1), round(seat_low[1], 1)],
               [K["seat_top"], K["seat_shift"], K["seat_height"]],
               "lowest point of the seat top line (CGI top + top_shift)", unit="mm", tol=10.0)
    P.design(N["seat"], seat, m_t(400.0, seat_low[1], 0.0), material=MAT["seat"], side="C", slot="seat",
             extra={"lowPointMm": [round(seat_low[0], 1), round(seat_low[1], 1)]})
    P.design(N["seat_base"], base, m_t(400.0, base_bot(400.0), 0.0), material=MAT["plastic_black"], side="C",
             item=I[N["seat"]], lod="detail")
    G["seat"] = {"x": sxs.tolist(), "top": [seat_top(x) for x in sxs], "base_bottom": [base_bot(x) for x in sxs],
                 "low": seat_low}
    checks["BW3.seat_low_point"] = {"x": seat_low[0], "y": seat_low[1], "sm": 885.0, "cgi": ip(stop, seat_low[0])}
    # cushions (ref 2, 6 x 40x20x15) on the rail tops under the pan
    cpos = []
    for x in cxs:
        for side in (1, -1):
            cpos.append((x, frame_top(x, side * 75.0), side * 75.0))
    yb_c = [ip(cush_pts, x) for x, _, _ in cpos]
    P.custom_group(N["seat_cush"], I[N["seat_cush"]], "seat_cushion_40x20x15", box(-20.0, 20.0, 0.0, cush_h, -10.0, 10.0),
                   [m_t(x, yb - cush_h, z) for (x, _, z), yb in zip(cpos, yb_c)], material=MAT["rubber"],
                   lod="detail")
    layout["seatCushionGaps"] = [round(yb - cush_h - ft, 2) for (x, ft, z), yb in zip(cpos, yb_c)]
    # brackets (ref 3) + nuts (ref 4) on pan studs + bolts (ref 5, 8x12) into the rail sides at the rear
    bx_ = float(smt["bracket_x"])
    bhl = float(smt.get("bracket_half_len", 15.0))    # bracket half length along x (geom.body.seat.mounts, E)
    yr_c = rail_top(bx_) - 11.0
    brs, nuts, bolts = [], [], []
    for side in (1, -1):
        zo = E.zmax(bx_ - 4.0, bx_ + 4.0, yr_c - 6.0, yr_c + 6.0, side, names=["frame"])
        ybp = min(base_bot(bx_ + d_) for d_ in (-bhl, 0.0, bhl))    # flange top under the lowest pan point
        plate = box(bx_ - bhl, bx_ + bhl, yr_c - 14.0, ybp, *sorted((side * zo, side * (zo + 3.0))))
        flange = box(bx_ - bhl, bx_ + bhl, ybp - 3.0, ybp, *sorted((side * (zo + 3.0), side * (zo - 20.0))))
        brs.append(ECY.union_all([plate, flange]))
        bolts.append(([bx_, yr_c, side * (zo + 3.0)], [0.0, 0.0, -side]))
        for ddx in (-8.0, 8.0):
            nuts.append(([bx_ + ddx, ybp - 3.0, side * (zo - 12.0)], [0.0, 1.0, 0.0]))
    P.design(f"{N['seat_bracket']}_r", brs[0], m_t(bx_, yr_c, 0.0), material=MAT["steel_black"], side="R",
             item=I[N["seat_bracket"]])
    P.design(f"{N['seat_bracket']}_l", brs[1], m_t(bx_, yr_c, 0.0), material=MAT["steel_black"], side="L",
             item=I[N["seat_bracket"]])
    P.hw(N["seat_bolt"], I[N["seat_bolt"]], bolts, material=MAT["bolt"], drill=True)
    P.hw(N["seat_nut"], I[N["seat_nut"]], nuts, material=MAT["bolt"], drill=False)
    layout["seat"] = {"cushions": cpos, "bracketX": bx_, "railCentreY": yr_c, "low": seat_low}

    _progress("FRONT FENDER")
    # ================================================================ FRONT FENDER (451A ref 5) - on the steering
    with pv.part(N["ffender"]):
        fft = pv.raw(K["ff_top"])
        ffs = pv.raw(K["ff_skirt"])
        ffr = pv.raw(K["ff_rear"])
    top_ns = sorted([w2s(x, y)[::-1] for x, y in fft])
    sk_ns = sorted([w2s(x, y)[::-1] for x, y in ffs])
    n_rear = float(ffr["rear_n"])
    t_ff = float(ffr["t"])
    s_mount = float(ffr["mount_s"]) - 4.8
    n0 = top_ns[0][0]

    def ff_top_s(n):
        if n <= 55.0:
            if n >= -15.0:
                return s_mount
            return s_mount - float(ffr["rear_drop"]) * ((-15.0 - n) / (-15.0 - n_rear)) ** 1.5
        if n < n0:
            u = (n - 55.0) / (n0 - 55.0)
            return s_mount + (top_ns[0][1] - s_mount) * (3 * u * u - 2 * u ** 3)
        return ip(top_ns, n)

    def ff_skirt_s(n):
        if n < sk_ns[0][0]:
            return ff_top_s(n) - 26.0
        return min(ip(sk_ns, n), ff_top_s(n) - 6.0)

    # ruled loft of closed thin row sections (plane n = const: outer curve s_o(z) + the wall offset along the
    # in-plane normal to the -s side): the thickened B-spline face rippled ~1 mm at the mounting flat and could not
    # be drilled (OCCT returned it uncut)
    ns = np.linspace(n_rear, top_ns[-1][0], 32)
    TZ = np.linspace(-1.0, 1.0, 49)
    ff_secs = []
    for n in ns:
        st, sk, hw = ff_top_s(n), ff_skirt_s(n), ip(ffr["half_width"], n)
        flat = 28.0 if -15.0 <= n <= 55.0 else 0.0
        zz = hw * TZ
        uu = np.maximum(0.0, (np.abs(zz) - flat) / max(hw - flat, 1.0))
        so = st - (st - sk) * uu ** 2.2
        dz_, ds_ = np.gradient(zz), np.gradient(so)
        nn_ = np.hypot(dz_, ds_)
        zi_, si_ = zz + t_ff * ds_ / nn_, so - t_ff * dz_ / nn_
        ff_secs.append([tuple(s2w(a, n, b)) for a, b in zip(so, zz)] +
                       [tuple(s2w(a, n, b)) for a, b in zip(si_[::-1], zi_[::-1])])
    ffe = loft(ff_secs, poly=True)
    notes["frontFenderFaces"] = len(ffe.faces())
    fb, fw = [], []
    dn = [float(AX[0]), float(AX[1]), 0.0]
    for n in (5.0, 40.0):
        for z in (-17.0, 17.0):
            fb.append((s2w(s_mount - t_ff, n, z), dn))
            fw.append((s2w(s_mount, n, z), [-dn[0], -dn[1], 0.0]))
    P.design(N["ffender"], ffe, m_t(*s2w(s_mount, 150.0, 0.0)), material=MAT["paint_plastic"], side="C",
             slot="paint_body", parent="rig_steer")
    P.hw(N["ff_washer"], I[N["ff_washer"]], fw, material=MAT["steel"], parent="rig_steer", drill=False)
    P.hw(N["ff_bolt"], I[N["ff_bolt"]], fb, material=MAT["bolt"], parent="rig_steer", drill=True)
    layout["frontFender"] = {"mount_s": s_mount, "bolts": [p for p, _ in fb]}

    _progress("HEADLAMP COVER")
    # ================================================================ HEADLAMP COVER (451A ref 1) - on the steering
    with pv.part(N["hcover"]):
        hco = pv.raw(K["hc_outline"])
        hcf = pv.raw(K["hc_front"])
        hcw = pv.raw(K["hc_width"])
        hcl = pv.raw(K["hc_lens"])
    ho = np.asarray(hco, float)
    prof = np.asarray([ho[0], ho[2], ho[4], ho[6]] + [list(p) for p in hcf[1:]], float)
    rear = np.asarray([ho[0]] + [list(ho[j]) for j in range(len(ho) - 1, 9, -1)], float)   # rear edge, top -> bottom

    def resample(c, fr):
        sg = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
        q = np.asarray(fr) * sg[-1]
        return np.interp(q, sg, c[:, 0]), np.interp(q, sg, c[:, 1])

    # rows run from the front profile (visor top + front face) to the matching point of the rear edge (same arc-length
    # fraction; both curves run top -> bottom between the same two tips, so rows never cross).  Each row is a thin
    # closed U section in its own plane (in-plane direction front -> rear, and z): front face |t| <= 0.5, rounded
    # corner (radius rc) to 0.75, flat flank at z = +-wf back to the rear edge; the wall is offset inward in the
    # section plane.  The cowl is the ruled loft of those sections (a thickened, outline-trimmed B-spline face meshed
    # with sliver fans and non-manifold edges).  The two tips (fraction < 0.02 / > 0.98) where the rows shrink to
    # nothing are left open.
    FR = np.linspace(0.02, 0.98, 32)
    px_, py_ = resample(prof, FR)
    rx_, ry_ = resample(rear, FR)
    wf, dep, rc0 = float(hcw["front"]) / 2.0, float(hcw["depth"]), float(hcw["corner_r"])
    rc = rc0
    th_ = float(hcw["t"])
    TC = np.r_[np.linspace(-1.0, -0.75, 4)[:-1], np.linspace(-0.75, -0.5, 7)[:-1], np.linspace(-0.5, 0.5, 9),
               np.linspace(0.5, 0.75, 7)[1:], np.linspace(0.75, 1.0, 4)[1:]]

    def hc_section(i, off_out=0.0, wall=th_):
        """closed section of row i: the outer U offset outward by off_out, plus that curve offset inward by wall"""
        d = np.array([rx_[i] - px_[i], ry_[i] - py_[i]])
        L = float(np.linalg.norm(d))
        dh = d / L
        rc = min(rc0, max(th_ + 2.0, (L - 4.0) / 1.25))  # short rows near the two tips: shrink the corner so the
        wz = []                                         # section never reaches past the rear edge
        for t in TC:
            a_ = abs(t)
            if a_ <= 0.5:
                z, back = (wf - rc) * (t / 0.5), rc * 0.25 * (a_ / 0.5) ** 4
            elif a_ <= 0.75:
                angc = (a_ - 0.5) / 0.25 * math.pi / 2
                z = math.copysign((wf - rc) + rc * math.sin(angc), t)
                back = rc * 0.25 + rc * (1 - math.cos(angc))
            else:
                u = (a_ - 0.75) / 0.25
                z = math.copysign(wf, t)
                back = rc * 1.25 + max(L - rc * 1.25, 4.0) * u
            wz.append([back, z])
        wz = np.asarray(wz)
        T = np.gradient(wz, axis=0)
        nrm = np.stack([-T[:, 1], T[:, 0]], 1)          # (w, z) normal; flipped below to point into the U
        nrm /= np.linalg.norm(nrm, axis=1)[:, None]
        if nrm[len(TC) // 2, 0] < 0:
            nrm = -nrm
        outer = wz - off_out * nrm
        inner = outer + wall * nrm

        def w3(q):
            return (float(px_[i] + dh[0] * q[0]), float(py_[i] + dh[1] * q[0]), float(q[1]))
        return [w3(q) for q in outer] + [w3(q) for q in inner[::-1]]

    G["headlampCover"] = {"depthMm": dep, "rowLenMm": [round(float(np.hypot(rx_[i] - px_[i], ry_[i] - py_[i])), 1)
                                                      for i in range(len(FR))]}
    hc = loft([hc_section(i) for i in range(len(FR))], poly=True)
    i_l = int(np.argmin(np.abs(py_ - (prof[-1][1] + float(hcl["centre_from_bottom"])))))
    lc = (float(px_[i_l]), float(py_[i_l]))
    j0, j1 = max(0, i_l - 1), min(len(FR) - 1, i_l + 1)
    ang_l = math.degrees(math.atan2(py_[j1] - py_[j0], px_[j1] - px_[j0]))
    # lens window through the front face only (30 mm along the face normal; narrower than the flat front so the
    # cowl stays one piece around it)
    lw_ = min(float(hcl["w"]), 2.0 * (wf - rc) - 16.0)
    hc_parts = (hc - box_at((lc[0], lc[1], 0.0), (float(hcl["h"]), 30.0, lw_), rz(ang_l))).solids()
    notes["headlampCoverPieces"] = [round(q.volume) for q in hc_parts]
    hc = max(hc_parts, key=lambda q: q.volume)
    P.design(N["hcover"], hc, m_t(lc[0], lc[1], 0.0), material=MAT["paint_plastic"], side="C", slot="paint_body",
             parent="rig_steer", extra={"floatException": "mounts to the HEADLAMP housing (FIG.333A, not modelled)"})
    hs_ = []
    xw, yw = 1200.0, 935.0
    for side in (1, -1):
        zw = zsurf(hc, xw, yw, side)
        if zw is None:
            xw, yw = lc[0] - 25.0, lc[1] - 40.0
            zw = zsurf(hc, xw, yw, side) or wf
        hs_.append(([xw, yw, side * zw], [0.0, 0.0, -side]))
    # lower screw: through the front face on the centre line, 2 rows above the bottom tip, along that row (a
    # vertical probe behind the bottom lip only found the visor top: the screw sat in the tape)
    ib = len(FR) - 3
    d_r = np.array([rx_[ib] - px_[ib], ry_[ib] - py_[ib]])
    tf_ = np.array([px_[ib + 1] - px_[ib - 1], py_[ib + 1] - py_[ib - 1]])
    d_b = np.array([tf_[1], -tf_[0]]) / np.linalg.norm(tf_)       # front-face normal, pointing into the cowl
    if d_b @ d_r < 0:
        d_b = -d_b
    hs_.append(([float(px_[ib] - 0.3 * d_b[0]), float(py_[ib] - 0.3 * d_b[1]), 0.0],      # +0.3 mm: the face
                [float(d_b[0]), float(d_b[1]), 0.0]))                                  # curves under the washer
    P.hw(N["hc_washer"], I[N["hc_washer"]], hs_, material=MAT["steel"], parent="rig_steer", drill=False)
    P.hw(N["hc_screw"], I[N["hc_screw"]], [([p[i] - 1.6 * d[i] for i in range(3)], d) for p, d in hs_],
         material=MAT["bolt"], parent="rig_steer", drill=True)
    with pv.part(N["hc_tape"]):
        pv.raw(K["decals"])
    # tape: 0.35 mm skin on the outer face of the rows in the upper band (arc-length fraction 0.13 - 0.40)
    band = [i for i, f in enumerate(FR) if 0.13 <= f <= 0.40]
    tape = loft([hc_section(i, off_out=0.35, wall=0.35) for i in band], poly=True)
    P.design(N["hc_tape"], tape, m_t(px_[band[0]], py_[band[0]], 0.0), material=MAT["decal_hc"], side="C", parent="rig_steer",
             drill=False, modelled="texture")
    layout["headlampCover"] = {"lens": lc, "profile": prof.tolist()}

    _progress("REAR FENDER")
    # ================================================================ REAR FENDER (474A)
    with pv.part(N["rf_rear"]):
        rft = sorted([list(p) for p in pv.raw(K["rf_top"])])
        rfs = pv.raw(K["rf_skirt"])
        rfst = pv.raw(K["rf_stalk"])
    rx0, rx1 = rft[0][0], rft[-1][0]
    t_r = float(rfs["t"])

    rail_c = {}

    def skirt_depth(x):
        """CGI skirt depth, but the hem stays 1.5 mm over a seat rail where the skirt edge lies over it"""
        d_, hw_ = ip(rfs["depth"], x), ip(rfs["half_width"], x)
        if 58.0 <= hw_ <= 92.0:
            k_ = round(float(x), 1)
            if k_ not in rail_c:
                rail_c[k_] = frame_top(x, 75.0)
            if rail_c[k_] is not None:
                d_ = max(4.0, min(d_, ip(rft, x) - 4.0 - (rail_c[k_] + 1.5)))
        return d_

    def rf_pt(x, t):
        yt, dpt, hw = ip(rft, x), skirt_depth(x), ip(rfs["half_width"], x)
        a_ = abs(t)
        if a_ <= 0.7:
            return [x, yt - 4.0 * (a_ / 0.7) ** 2, hw * 0.9 * (t / 0.7)]
        u = (a_ - 0.7) / 0.3
        return [x, yt - 4.0 - dpt * u ** 1.3, math.copysign(hw * 0.9 + hw * 0.1 * math.sin(u * math.pi / 2), t)]

    # shell = ruled loft of closed thin sections (outer arch + the arch offset inward by the wall in the section
    # plane): a thickened B-spline face meshed with sliver fans / non-manifold edges at its rear corners
    TT = np.r_[-1.0, -0.97, -0.93, -0.88, -0.82, -0.76, -0.7, np.linspace(-0.6, 0.6, 9), 0.7, 0.76, 0.82, 0.88, 0.93,
               0.97, 1.0]

    def rf_sec(x):
        zy = np.array([[q[2], q[1]] for q in (rf_pt(x, t) for t in TT)])
        T = np.gradient(zy, axis=0)
        nrm = np.stack([T[:, 1], -T[:, 0]], 1)
        nrm /= np.linalg.norm(nrm, axis=1)[:, None]
        inner = zy + t_r * nrm
        return [(float(x), float(y), float(z)) for z, y in zy] + [(float(x), float(y), float(z)) for z, y in inner[::-1]]

    rshell = loft([rf_sec(x) for x in np.linspace(rx0, rx1 - 1.0, 24)], poly=True)   # 1 mm clear of the seat
    st_pts = sorted([list(p) for p in rfst["pts"]])
    sxa, sxb = st_pts[0][0], st_pts[-1][0]
    top_a = max(p[1] for p in st_pts if p[0] == sxa)
    top_b = max(p[1] for p in st_pts if p[0] == sxb)
    stalk_poly = [[sxa, top_a], [sxb, top_b], [sxb, ip(rft, sxb) - 6.0], [sxa, ip(rft, sxa) - 6.0]]
    stalk = prism_xy(stalk_poly, -float(rfst["w"]) / 2, float(rfst["w"]) / 2, spline=False)
    xr_end = None
    for x in np.arange(-60.0, rx0, -5.0):
        ftx = frame_top(x, 75.0)
        if ftx is None or ftx < 850.0:
            break
        xr_end = float(x)
    bxs = [xr_end + 20.0, -20.0] if xr_end is not None else []
    bosses, rb6, rw7, recesses = [], [], [], []
    for xb in bxs:
        for side in (1, -1):
            zr = side * 75.0
            ft = E.ytop_disk(xb, zr, 8.5, names=["frame"])          # the washer (d17) seats on the highest rail
            ft = ft if math.isfinite(ft) else frame_top(xb, zr)     # point under its footprint, not the centre ray
            yu = ysurf(rshell, xb, zr, up=False)
            yo = ysurf(rshell, xb, zr, up=True, d=13.0)            # highest shell point under the bolt head
            if ft is None or yu is None:
                continue
            # the skirt wall wraps the rail here: a d17.6 recess clears the washer, the boss bridges up to the shell
            recesses.append(cyl((xb, ft - 1.0, zr), (xb, ft + 4.8, zr), 17.6))
            if yu + 1.0 > ft + 5.3:
                bosses.append(cyl((xb, ft + 4.8, zr), (xb, yu + 1.0, zr), 16.0))
            rw7.append(([xb, ft, zr], [0.0, -1.0, 0.0]))
            rb6.append(([xb, yo, zr], [0.0, -1.0, 0.0]))
    # front-corner ears carrying the frame-cover speed nuts (PLATE ref 3): post + arm under the rails + tongue
    ears, plates, rb10 = [], [], []
    y_arm = None
    x_body = rx1 - 15.0
    z_body = ip(rfs["half_width"], x_body) * 0.95
    for side in (1, -1):
        xe0, xe1 = scr_xy[0] - 12.0, scr_xy[0] + 12.0
        ftr = frame_top(scr_xy[0], side * 75.0)
        ya = min((ftr if ftr is not None else 892.0) - 22.0 - 4.0, 862.0)
        # the built cover's inner face (the bilinear cover grid sits up to ~1.5 mm off the real B-spline slab),
        # less the RH heat shields' foil where they line it
        def face_in(xx, yy):
            v = zinner(covers[side], xx, yy, side)
            if v is None:
                return None
            if side > 0 and any(r[0] <= xx <= r[1] and r[2] <= yy <= r[3] for r in sh_rects):
                v -= 0.62
            return v

        zh = [face_in(scr_xy[0] + a_, scr_xy[1] + b_) for a_ in (-9.0, 0.0, 9.0) for b_ in (-9.0, 0.0, 9.0)]
        zh = [v for v in zh if v is not None]
        zci = min(zh) if zh else cover_z(side, *scr_xy) - fct
        # the tongue (strap from the arm down to the plate) follows the cover's inner face in y (it curves ~35 mm
        # inward from the screw up to the top edge): ruled loft of x-z rectangles
        ys_t = np.linspace(scr_xy[1] - 14.0, ya, 12)
        zt_ = []
        for yy in ys_t:
            vv = [face_in(xx, yy) for xx in (xe0, scr_xy[0], xe1)]
            vv = [v for v in vv if v is not None]
            zv = min(vv) if vv else cover_z(side, scr_xy[0], yy) - fct
            if yy <= scr_xy[1] + 9.0 + (ys_t[1] - ys_t[0]):
                zv = min(zv, zci)                    # under the plate (and the ruled span reaching past it)
            zt_.append(zv - 1.2)
        tongue = loft([[(xe0, yy, side * (zo - 3.0)), (xe1, yy, side * (zo - 3.0)), (xe1, yy, side * zo),
                        (xe0, yy, side * zo)] for yy, zo in zip(ys_t, zt_)], poly=True)
        # the arm under the cover's top edge stops 0.3 mm short of the cover where it is over the arm
        za = [face_in(xx, yy) for xx in np.linspace(x_body - 8.0, xe1, 6) for yy in (ya - 3.0, ya)]
        za = [v for v in za if v is not None]
        z_arm = min([zt_[-1]] + [v - 0.3 for v in za])
        if z_arm < zt_[-1] - 3.0 + 0.8:
            notes.setdefault("rearFenderEarWarnings", []).append({"side": side, "armEndZ": z_arm,
                                                                  "tongueTopZ": zt_[-1]})
        ymuf = E.ytop(xe0, xe1, zci, names=None, z0=40.0)
        y_arm = ya
        yb_body = ysurf(rshell, x_body, side * z_body, up=False)
        yb_body = yb_body if yb_body is not None else ya
        arm = box(x_body - 8.0, xe1, ya - 3.0, ya, *sorted((side * (z_body - 6.0), side * z_arm)))
        post = box(x_body - 8.0, x_body + 8.0, ya - 3.0, yb_body + 1.0, *sorted((side * (z_body - 6.0), side * z_body)))
        ears += [arm, post, tongue]
        plates.append(box(scr_xy[0] - 9.0, scr_xy[0] + 9.0, scr_xy[1] - 9.0, scr_xy[1] + 9.0,
                          *sorted((side * (zci - 1.2), side * zci))))
        layout.setdefault("rearFenderEars", []).append({"side": side, "armY": ya, "obstacleTopUnderArm": ymuf,
                                                        "coverInnerZ": zci})
    # rear turn-signal mounts (334A lamps, electrical package): a boss from the tail stalk's side out to each lamp's
    # stalk root (z +-95, the lamp's 3 mm 'fender wall' face) with a bore for its M10 stub; the nut pocket is cut by
    # ELEC_CUTS (turn_nut_rear).  Electrical param geom.elec.turn_rear: stalk centre (c.x + 6, c.y - 4).
    tr_bosses = []
    if EB.get("turn_lamp_rear_r") and EB.get("turn_lamp_rear_l"):
        with pv.part(N["rf_rear"]):
            trp = pv.raw("geom.elec.turn_rear")
        cx_, cy_ = float(trp["lamp"]["c"][0]) + 6.0, float(trp["lamp"]["c"][1]) - 4.0
        zr_ = float(trp["stalk_root_z"])
        for side in (1, -1):
            b_ = cyl((cx_, cy_, 0.0), (cx_, cy_, side * zr_), 22.0) - \
                cyl((cx_, cy_, side * (zr_ - 16.0)), (cx_, cy_, side * (zr_ + 1.0)), 10.2)
            for (sb_, _d) in rb6:                 # counterbore for the rear-body bolt heads (ref 6) under the boss
                b_ = b_ - cyl((sb_[0], sb_[1] - 0.5, sb_[2]), (sb_[0], sb_[1] + 14.0, sb_[2]), 15.0)
            tr_bosses.append(largest(b_))
        layout["rearTurnBosses"] = {"x": cx_, "y": cy_, "rootZ": zr_, "d": 22.0, "bore": 10.2}
    rbody = ECY.union_all([rshell, largest(stalk - rshell)] + bosses + ears + tr_bosses)
    for rc_ in recesses:
        rbody = largest(rbody - rc_)
    P.design(N["rf_rear"], rbody, m_t(0.5 * (rx0 + rx1), ip(rft, 0.5 * (rx0 + rx1)), 0.0),
             material=MAT["paint_plastic"], side="C", slot="paint_body")
    P.hw(N["rf_washer7"], I[N["rf_washer7"]], rw7, material=MAT["steel"], drill=False)
    P.hw(N["rf_bolt6"], I[N["rf_bolt6"]], rb6, material=MAT["bolt"], drill=True)
    for j, sd in enumerate("rl"):
        P.design(f"{N['rf_plate']}_{sd}", plates[j], m_t(scr_xy[0], scr_xy[1], 0.0), material=MAT["steel"],
                 side=sd.upper(), drill=True, item=I[N["rf_plate"]], lod="detail")
    with pv.part(N["rf_emblem"]):
        rem = pv.raw(K["rf_emblem"])
    ex_ = float(rem["centre_x"])
    exs = np.linspace(ex_ - rem["len"] / 2, ex_ + rem["len"] / 2, 5)
    Ge = [[[q[0], q[1], q[2] + 0.02] for q in (rf_pt(x, t) for t in np.linspace(0.74, 0.92, 3))] for x in exs]
    remb = thick(grid_face(Ge), 0.3, (ex_, 900.0, 1000.0))
    P.design(N["rf_emblem"], remb, m_t(ex_, 900.0, 0.0), material=MAT["decal_suzuki"], side="R", drill=False,
             modelled="texture")
    _progress("rear fender: extension")
    # extension (ref 4): licence-plate holder hanging from the tail on 2 cushions (ref 11) + 2 bolts (ref 10)
    with pv.part(N["rf_ext"]):
        rx = pv.raw(K["rf_ext"])
    path = [(float(p[0]), float(p[1])) for p in rx["path"]]
    w_e, t_e = float(rx["w"]), float(rx["t"])
    # the top run (path[0] -> path[1]) lies hidden under the tail (inside the skirts in side view): it is laid
    # parallel to the rear-body underside so its 2 cushions (ref 11) sit flat, and it narrows to a neck that clears
    # the underside's crown and the skirt hems by >= 0.5 mm; the visible rest keeps the CGI path and width
    xq = 0.5 * (path[0][0] + path[1][0])
    yuA, yuB = ysurf(rshell, xq + 20.0, 0.0, up=False), ysurf(rshell, xq - 20.0, 0.0, up=False)
    s_b = (yuA - yuB) / 40.0
    th_e = math.degrees(math.atan(s_b))
    y0_cgi = path[0][1]
    path[0] = (path[0][0], path[1][1] + s_b * (path[0][0] - path[1][0]))

    def path_y(x):                                   # centre line of the run under the tail (seg 0, then seg 1)
        (ax_, ay_), (bx2, by2) = (path[0], path[1]) if x >= path[1][0] else (path[1], path[2])
        return ay_ + (by2 - ay_) * (x - ax_) / (bx2 - ax_)

    xs_n = np.linspace(max(rx0, path[2][0]) + 0.5, path[0][0], 12)
    z_c, w0, dy_e = 28.0, w_e, 0.0
    ylow = {}

    def y_low(x, z):
        k = (round(float(x), 2), round(float(z), 2))
        if k not in ylow:
            ylow[k] = ysurf(rshell, x, z, up=False)
        return ylow[k]

    for _ in range(3):
        yu_c = y_low(xq, z_c + 12.5)                 # cushion outer edge: the lowest underside under it
        dy_e = (yu_c - 3.0 / math.cos(math.radians(th_e))) - (path_y(xq) + t_e / 2.0)
        zfree = w_e / 2.0
        for z in np.arange(2.0, w_e / 2.0 + 0.1, 2.0):
            if any((y_low(x, z) is not None) and (y_low(x, z) - (path_y(x) + t_e / 2.0 + dy_e) < 0.5) for x in xs_n):
                zfree = float(z) - 2.0
                break
        w0 = min(w_e, 2.0 * zfree)
        z_new = min(28.0, w0 / 2.0 - 12.5)
        if abs(z_new - z_c) < 0.5:
            break
        z_c = z_new
    segs = []
    for k, ((ax_, ay_), (bx2, by2)) in enumerate(zip(path[:-1], path[1:])):
        L = math.hypot(bx2 - ax_, by2 - ay_)
        if L < 1.0:
            continue
        segs.append(box_at(((ax_ + bx2) / 2, (ay_ + by2) / 2 + dy_e, 0.0), (L, t_e, w0 if k <= 1 else w_e),
                           rz(math.degrees(math.atan2(by2 - ay_, bx2 - ax_)))))
    for k, (px2, py2) in enumerate(path[1:-1]):
        wj = w0 if k == 0 else w_e
        segs.append(cyl((px2, py2 + dy_e, -wj / 2), (px2, py2 + dy_e, wj / 2), t_e))
    ext = ECY.union_all(segs)
    P.design(N["rf_ext"], ext, m_t(path[2][0], path[2][1] + dy_e, 0.0), material=MAT["plastic_black"], side="C",
             slot="plastic_trim")
    y_cb = path_y(xq) + t_e / 2.0 + dy_e
    P.custom_group(N["rf_cush11"], I[N["rf_cush11"]], "cushion_25x40x3",
                   box(-20.0, 20.0, 0.0, 3.0, -12.5, 12.5) - cyl((0.0, -1.0, 0.0), (0.0, 4.0, 0.0), 6.6),
                   [m_mul(m_t(xq, y_cb, z), m_rz(th_e)) for z in (-z_c, z_c)], material=MAT["rubber"], lod="detail")
    for z in (-z_c, z_c):
        rb10.append(([xq, ysurf(rshell, xq, z, up=True, d=13.0) or (y_cb + 3.0 + t_r), z], [0.0, -1.0, 0.0]))
    layout["rearFenderExtension"] = {"topRunSlopeDeg": round(th_e, 2), "path0YCgi": y0_cgi,
                                     "path0YParallel": round(path[0][1], 1), "neckWidth": round(w0, 1),
                                     "cushionZ": z_c, "dy": round(dy_e, 2)}
    _progress("rear fender: front body")
    # front body (ref 1): inner fender arc around the rear tyre at bottom-out, lugs on the rail tops
    with pv.part(N["rf_front"]):
        rfb = pv.raw(K["rf_front"])
        rmg = pv.raw(K["rf_mud"])
    axb = cfg["rear_axle_bottom"]
    R_t = float(cfg["rear_tyre_r"]) + float(rfb["r_clear"])
    a0, a1 = [math.radians(v) for v in rfb["ang"]]
    hwf, t_f = float(rfb["half_width"]), float(rfb["t"])
    fl_ = float(rfb["flange"])

    def rr_body(z):                                  # inner-face radius across the width: the edge lips turn IN
        t = abs(z) / hwf                             # towards the tyre shoulder (an outward lip ran into the seat
        return R_t - (fl_ * ((t - 0.75) / 0.25) ** 2 if t > 0.75 else 0.0)  # base and the rails above it)

    # ruled loft of closed U sections (inner face rr_body(z) + the wall along the section normal) at 16 angles:
    # a thickened B-spline face overshot sideways at the lips (FR3: into the rails at z -75)
    ZT = hwf * np.r_[-1.0, -0.96, -0.92, -0.87, -0.81, -0.75, np.linspace(-0.6, 0.6, 7), 0.75, 0.81, 0.87, 0.92,
                     0.96, 1.0]

    def fb_sec(a_):
        rz_ = np.array([[rr_body(z), z] for z in ZT])
        T = np.gradient(rz_, axis=0)
        nrm = np.stack([T[:, 1], -T[:, 0]], 1)
        nrm /= np.linalg.norm(nrm, axis=1)[:, None]
        nrm *= np.sign(nrm[:, :1] + 1e-12)           # outward = increasing radius
        out = rz_ + t_f * nrm
        ca, sa = math.cos(a_), math.sin(a_)
        pts = [(axb[0] + r * ca, axb[1] + r * sa, z) for r, z in rz_]
        pts += [(axb[0] + r * ca, axb[1] + r * sa, z) for r, z in out[::-1]]
        return [(float(a), float(b), float(c)) for a, b, c in pts]

    fbody = loft([fb_sec(a_) for a_ in np.linspace(a0, a1, 16)], poly=True)
    pe = [axb[0] + (R_t + t_f) * math.cos(a1), axb[1] + (R_t + t_f) * math.sin(a1)]
    lugs = []
    for side in (1, -1):
        ft = frame_top(pe[0], side * 75.0)
        if ft is None:
            raise RuntimeError("rear fender front body: no rail at its upper end")
        ft = max(ft, E.ytop(pe[0] - 10.0, pe[0] + 10.0, 86.0, names=["frame"], z0=hwf - 6.0))  # rail slopes in x
        lugs.append(box(pe[0] - 10.0, pe[0] + 10.0, ft, ft + 3.0, *sorted((side * (hwf - 6.0), side * 85.0))))
        lugs.append(box(pe[0] - 10.0, pe[0] + 10.0, min(pe[1], ft) - 4.0, ft + 3.0,
                        *sorted((side * (hwf - 6.0), side * hwf))))
        rb10.append(([pe[0], ft + 3.0, side * 75.0], [0.0, -1.0, 0.0]))
    fbody = ECY.union_all([fbody] + lugs)
    am = 0.5 * (a0 + a1)
    P.design(N["rf_front"], fbody, m_t(axb[0] + R_t * math.cos(am), axb[1] + R_t * math.sin(am), 0.0),
             material=MAT["plastic_black"], side="C", slot="plastic_trim")
    for side in (1, -1):
        rb10.append(([x_body, (y_arm or 860.0) - 3.0, side * (z_body - 3.0)], [0.0, 1.0, 0.0]))
    P.hw(N["rf_bolt10"], I[N["rf_bolt10"]], rb10, material=MAT["bolt"], drill=True)
    _progress("rear fender: mud guard")
    # mud guard (ref 5): rubber flap continuing the front body's arc on its outer face (radius R_t + t .. + mt) below
    # its lower end, overlapping the body by 12 mm where the screw (ref 9) + washer (ref 8) hold it; it keeps the
    # body's tyre clearance at bottom-out (a straight flap hanging from the body end cuts into the tyre path)
    mw, mh, mt = float(rmg["w"]), float(rmg["h"]), float(rmg["t"])
    am0, am1 = a0 - mh / R_t, a0 + 12.0 / R_t
    def body_outer(z):                               # the body's outer face (inner face + wall along the normal)
        t = abs(z) / hwf
        rp = (-fl_ * 2.0 * (t - 0.75) / 0.0625 * math.copysign(1.0, z) / hwf) if t > 0.75 else 0.0
        nn = math.hypot(1.0, rp)
        return rr_body(z) + t_f / nn, z - t_f * rp / nn

    zm_ = min(mw / 2, hwf - 1.0)
    Gm = [[[axb[0] + r_ * math.cos(a_), axb[1] + r_ * math.sin(a_), z_]
           for r_, z_ in (body_outer(z) for z in np.linspace(-zm_, zm_, 11))] for a_ in np.linspace(am0, am1, 8)]
    amid = 0.5 * (am0 + am1)
    mud = thick(grid_face(Gm), mt, (axb[0] + 2.0 * R_t * math.cos(amid), axb[1] + 2.0 * R_t * math.sin(amid), 0.0))
    a_s = a0 + 6.0 / R_t
    rad = [math.cos(a_s), math.sin(a_s), 0.0]
    p_s = [axb[0] + (R_t + t_f + mt) * rad[0], axb[1] + (R_t + t_f + mt) * rad[1], 0.0]
    pl_ = [axb[0] + R_t * math.cos(a0), axb[1] + R_t * math.sin(a0)]
    P.design(N["rf_mud"], mud, m_t(pl_[0], pl_[1], 0.0), material=MAT["rubber"], side="C")
    P.hw(N["rf_washer8"], I[N["rf_washer8"]], [(p_s, [-rad[0], -rad[1], 0.0])], material=MAT["steel"], drill=False)
    P.hw(N["rf_screw9"], I[N["rf_screw9"]], [([p_s[0] + 1.6 * rad[0], p_s[1] + 1.6 * rad[1], 0.0],
                                               [-rad[0], -rad[1], 0.0])], material=MAT["bolt"], drill=True)
    layout["rearFender"] = {"axleBottom": axb, "R": R_t, "ang": rfb["ang"], "extensionDy": dy_e,
                            "railEndX": xr_end, "bossX": bxs}

    _progress("finish (drills + export)")
    extra = {"checks": checks, "layout": layout, "geom": G, "notes": notes,
             "review": {"centreMm": [700.0, 800.0, 0.0], "mmPerPx": 1.25, "name": "bodywork"},
             "overlayAxles": cfg.get("overlayAxles")}
    return P.finish(extra)
