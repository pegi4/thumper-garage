"""Air-cooled single: finned cylinder, cylinder head and head cover generators (MODELING-PLAN section 4,
`engine_*` generators; first used by the DR650SE engine-exterior package, reusable by XR650L / NX650 / XT600).

Frame: the CYLINDER FRAME, millimetres, origin on the crank axis:
    X = w  across the bore axis, positive toward the exhaust (front) side
    Y = s  along the bore axis from the crank centre (up)
    Z = z  lateral, positive to the rider's right (app Z)
A part built here is placed under the engine rig node with the matrix m_rz(-tilt) (tilt = forward lean of the
cylinder axis from vertical): local +Y -> (sin tilt, cos tilt, 0), local +X -> (cos tilt, -sin tilt, 0).

No dimension lives here: every number is an argument (the caller looks it up through a ParamView).  The only
literals are construction overlaps (0.01-0.5 mm) that keep the boolean unions watertight.

Fin tips: `profile` = [[s, w], ...] (sorted by s), linearly interpolated (clamped at the ends): the fin tips of
a real cylinder taper toward the base, so the side-view silhouette is a profile, not a rectangle.
"""
from __future__ import annotations

import math

import build123d as bd


def interp(profile, s):
    """Linear interpolation of [[s, v], ...] at s (clamped)."""
    P = sorted((float(a), float(b)) for a, b in profile)
    if s <= P[0][0]:
        return P[0][1]
    if s >= P[-1][0]:
        return P[-1][1]
    for (s0, v0), (s1, v1) in zip(P, P[1:]):
        if s0 <= s <= s1:
            return v0 + (v1 - v0) * (s - s0) / (s1 - s0 if s1 > s0 else 1.0)
    return P[-1][1]


def box(w0, w1, s0, s1, z0, z1):
    """Axis-aligned box in the cylinder frame (X = w, Y = s, Z = z)."""
    lo = (min(w0, w1), min(s0, s1), min(z0, z1))
    return bd.Solid.make_box(abs(w1 - w0), abs(s1 - s0), abs(z1 - z0), bd.Plane(origin=lo))


def rbox(w0, w1, s0, s1, z0, z1, r, axis="Y"):
    """Box with the 4 edges parallel to `axis` rounded (radius r, skipped if it does not fit)."""
    b = box(w0, w1, s0, s1, z0, z1)
    dims = {"X": abs(w1 - w0), "Y": abs(s1 - s0), "Z": abs(z1 - z0)}
    other = [v for k, v in dims.items() if k != axis]
    rr = min(r, 0.49 * min(other))
    if rr <= 0.05:
        return b
    ax = {"X": bd.Axis.X, "Y": bd.Axis.Y, "Z": bd.Axis.Z}[axis]
    try:
        return bd.fillet(b.edges().filter_by(ax), rr)
    except Exception:
        return b


def cyl(p0, p1, d):
    p0, p1 = bd.Vector(*p0), bd.Vector(*p1)
    ax = p1 - p0
    return bd.Solid.make_cylinder(d / 2.0, ax.length, bd.Plane(origin=p0, z_dir=ax.normalized()))


def bore_y(w, z, s0, s1, d):
    """Cylinder along the bore axis direction (Y) at (w, z)."""
    return cyl((w, s0, z), (w, s1, z), d)


def _vol(s):
    try:
        return sum(x.volume for x in s.solids())
    except Exception:
        return 0.0


def union_all(solids):
    """Sequential boolean union with a volume sanity check (OCCT can return a partial result silently)."""
    body = None
    for s in solids:
        if s is None:
            continue
        if body is None:
            body = s
            continue
        vb, vs = _vol(body), _vol(s)
        nb = body.fuse(s)
        if not (max(vb, vs) - 1.0 <= _vol(nb) <= vb + vs + 1.0):
            nb = body.fuse(s, tol=0.01)
        body = nb
    return body.clean() if hasattr(body, "clean") else body


def cut_all(body, cutters):
    for c in cutters:
        if c is None:
            continue
        vb = _vol(body)
        nb = body - c
        if _vol(nb) > vb + 1.0 or _vol(nb) <= 0.0:
            raise RuntimeError("implausible cut")
        body = nb
    return body


def fin(s, t, w_rear, w_front, half_width, r):
    """One cooling fin: plate perpendicular to the bore axis, corners (edges parallel to the axis) rounded."""
    return rbox(w_rear, w_front, s - t / 2.0, s + t / 2.0, -half_width, half_width, r, axis="Y")


def fins(fin_s, t, tip_front, tip_rear, half_width, r, t_override=None):
    """Fin stack: `fin_s` list of centre planes, tips from the profiles."""
    out = []
    for k, s in enumerate(fin_s):
        tt = (t_override or {}).get(k, t)
        out.append(fin(s, tt, interp(tip_rear, s), interp(tip_front, s), half_width, r))
    return out


# ------------------------------------------------------------------ cylinder
def cylinder(*, bore, base_s, joint_s, core_half, core_left, fin_s, fin_t, deck_t, tip_front, tip_rear,
             fin_half_width, fin_r, bolt_pos, bolt_hole, small_bolts, small_hole, tunnel_w, tunnel_z,
             spigot_len, spigot_od, base_ears=(), ear_r=8.0, ear_hole=6.5, core_right=None, bolt_pos_z=None):
    """Finned cylinder block (cylinder frame).
    core: square block w, z in [-core_half, core_half] (left side to -core_left for the cam-chain tunnel),
    from base_s to joint_s; fins at fin_s (the last one = deck flange of thickness deck_t, its top at joint_s);
    bore through (+ the liner spigot below the base into the case); head-bolt holes at (+-bolt_pos, +-bolt_pos_z)
    (w fore-aft, z lateral; bolt_pos_z defaults to bolt_pos);
    small bolts (w, z) on the cam-chain side; tunnel_w / tunnel_z = cam-chain tunnel (w0, w1) / (z0, z1);
    base_ears = [(w, z), ...] lugs on the base flange for the base nuts (studs from the case)."""
    zr = core_half if core_right is None else core_right       # RH side out to the cam-chain tunnel wall if set
    bz = bolt_pos if bolt_pos_z is None else bolt_pos_z
    core = rbox(-core_half, core_half, base_s, joint_s, -core_left, zr, 6.0, axis="Y")
    over = {len(fin_s) - 1: deck_t}
    fs = list(fin_s)
    fs[-1] = joint_s - deck_t / 2.0                  # deck flange flush with the joint face
    parts = [core] + fins(fs, fin_t, tip_front, tip_rear, fin_half_width, fin_r, over)
    for w, z in base_ears:
        parts.append(rbox(w - ear_r, w + ear_r, base_s, base_s + 7.0, min(z, -core_left + 1.0) - ear_r,
                          -core_left + 1.0, ear_r * 0.9, axis="Y"))
    parts.append(bore_y(0.0, 0.0, base_s - spigot_len, base_s + 0.5, spigot_od))
    body = union_all(parts)
    cuts = [bore_y(0.0, 0.0, base_s - spigot_len - 1.0, joint_s + 1.0, bore)]
    for sw in (-1, 1):
        for sz in (-1, 1):
            cuts.append(bore_y(sw * bolt_pos, sz * bz, base_s - 1.0, joint_s + 1.0, bolt_hole))
    for w, z in small_bolts:
        cuts.append(bore_y(w, z, base_s + 20.0, joint_s + 1.0, small_hole))
    cuts.append(box(tunnel_w[0], tunnel_w[1], base_s - 1.0, joint_s + 1.0, tunnel_z[0], tunnel_z[1]))
    for w, z in base_ears:
        cuts.append(bore_y(w, z, base_s - 1.0, base_s + 8.0, ear_hole))
    return cut_all(body, cuts)


# ------------------------------------------------------------------ head
def head(*, bore, joint_s, top_s, fin_s, fin_t, tip_front, tip_rear, fin_half_width, fin_r,
         core_front, core_rear, core_half, core_left, body_s0, body_front, body_rear, body_half, body_left,
         bolt_pos, bolt_hole, bolt_seat_s, small_bolts, small_hole, tunnel_w, tunnel_z,
         chamber_depth, cam_axis_s, cam_sprocket_r, valve_cavity, keepouts=(), pads=(), cutters=(), core_right=None,
         bolt_pos_z=None):
    """Cylinder head (cylinder frame): finned lower part (core w [-core_rear, core_front], z [-core_left,
    core_half]) from joint_s to body_s0, upper body (w [-body_rear, body_front], z [-body_left, body_half]) from
    body_s0 to top_s.  `keepouts` are removed from the fins only (ports, caps, plug wells); `pads` are added
    after (port bosses, cap pads, lugs); `cutters` are removed last (port bores, plug wells, frame keep-outs).
    Internal clearances reserved: combustion chamber (bore x chamber_depth), cam-chain tunnel, cam-sprocket
    disc (radius cam_sprocket_r about a lateral axis at cam_axis_s inside the tunnel's z band), valve-train
    cavity under the cover (valve_cavity = (w0, w1, z0, z1, depth below top_s))."""
    zr = core_half if core_right is None else core_right
    bz = bolt_pos if bolt_pos_z is None else bolt_pos_z
    core = rbox(-core_rear, core_front, joint_s, body_s0 + 0.5, -core_left, zr, 6.0, axis="Y")
    upper = rbox(-body_rear, body_front, body_s0, top_s, -body_left, body_half, 8.0, axis="Y")
    fl = fins(fin_s, fin_t, tip_front, tip_rear, fin_half_width, fin_r)
    fl = [cut_all(f, [k for k in keepouts if k is not None]) if keepouts else f for f in fl]
    body = union_all([core, upper] + fl + list(pads))
    cuts = [bore_y(0.0, 0.0, joint_s - 1.0, joint_s + chamber_depth, bore)]
    for sw in (-1, 1):
        for sz in (-1, 1):
            cuts.append(bore_y(sw * bolt_pos, sz * bz, joint_s - 1.0, bolt_seat_s, bolt_hole))
    for w, z in small_bolts:
        cuts.append(bore_y(w, z, joint_s - 1.0, bolt_seat_s, small_hole))
    cuts.append(box(tunnel_w[0], tunnel_w[1], joint_s - 1.0, top_s + 1.0, tunnel_z[0], tunnel_z[1]))
    cuts.append(cyl((0.0, cam_axis_s, tunnel_z[0]), (0.0, cam_axis_s, tunnel_z[1]), 2.0 * cam_sprocket_r))
    w0, w1, z0, z1, dep = valve_cavity
    cuts.append(box(w0, w1, top_s - dep, top_s + 1.0, z0, z1))
    body = cut_all(body, cuts)
    return cut_all(body, list(cutters))


def head_cover(*, s0, top_s, front, rear, half, left, wall, top_chamfer, bolt_lobes, lobe_r, cavity=True,
               cutters=()):
    """Head (cam) cover: rounded box from s0 to top_s (w [-rear, front], z [-left, half]), top edges chamfered,
    bolt lobes (w, z) on the flange; hollow (wall) - the cavity is the valve-train clearance."""
    b = rbox(-rear, front, s0, top_s, -left, half, 10.0, axis="Y")
    try:
        top_edges = b.edges().filter_by(bd.Plane.XZ).group_by(bd.Axis.Y)[-1]
        b = bd.chamfer(top_edges, min(top_chamfer, 0.45 * (top_s - s0)))
    except Exception:
        pass
    parts = [b]
    for w, z in bolt_lobes:
        parts.append(bore_y(w, z, s0, s0 + 9.0, 2.0 * lobe_r))
    body = union_all(parts)
    cuts = []
    if cavity:
        cuts.append(rbox(-rear + wall, front - wall, s0 - 1.0, top_s - wall, -left + wall, half - wall, 6.0, axis="Y"))
    return cut_all(body, cuts + list(cutters))
