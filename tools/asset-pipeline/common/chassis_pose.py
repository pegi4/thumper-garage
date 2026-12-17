"""Rolling-chassis pose (steering, fork travel, rear travel) as local-matrix overrides, app frame.

Shared by blender/dr650se.py (pose review renders) and chassis_check.py (kinematic interference sweeps), so the
renders and the collision numbers come from the same pose rules.  Pure python (no numpy, no bpy).

The rules are the BikeModel contract (src/core/bike-model.js pose()) plus the swingarm package's pose() table
(public/models/<bike>_swingarm_shock.kinematics.json, "pose" text):
  steer        rig_steer local = rest @ Ry(steerRad)          (rotation about the steering axis = steer-local +Y)
  frontTravel  rig_fork_slider local translation += (0, t, 0) (steer-local +Y; + = compression, wheel moves up)
  rearTravel   interpolate the kinematics table at t (m, + = compressed, 0 = static rest pose):
               rig_swingarm local = rest @ Rz(swingarm); cushion_lever local = rest @ Rz(lever);
               cushion_rod_{l,r} local = T(rodPos - D, z_rest) @ Rz(rodAngle);  rear_shock local = Rz(shockAngle);
               rear_shock_lower local translation y += restShock - shock;  rear_shock_spring local = rest @ S(1, k, 1),
               k = (springRest + dShock) / springRest
Matrices are 4x4 row-major lists, metres.
"""
import math


def _mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]]


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]


def translate(x, y, z):
    return [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z], [0, 0, 0, 1]]


def row_at(table, t):
    """Linear interpolation of the kinematics table at rear travel t (m)."""
    rows = sorted(table, key=lambda r: r["travel"])
    if t <= rows[0]["travel"]:
        return dict(rows[0])
    if t >= rows[-1]["travel"]:
        return dict(rows[-1])
    for a, b in zip(rows, rows[1:]):
        if a["travel"] <= t <= b["travel"]:
            f = (t - a["travel"]) / (b["travel"] - a["travel"]) if b["travel"] > a["travel"] else 0.0
            out = {}
            for k, va in a.items():
                vb = b[k]
                if isinstance(va, list):
                    out[k] = [x + (y - x) * f for x, y in zip(va, vb)]
                else:
                    out[k] = va + (vb - va) * f
            return out
    return dict(rows[-1])


def overrides(rest, kin, state, linkage_origin=None, spring_rest_m=None):
    """{node: local 4x4} for the posed nodes.

    rest            {node: rest local 4x4 (app, m)} for the nodes named below (missing nodes are skipped)
    kin             kinematics JSON (restPose, table) or None (no rear pose)
    state           {"steerDeg": a, "frontTravel": m, "rearTravel": m}
    linkage_origin  app (x, y) of rig_linkage (the cushion-lever frame pivot D), m
    spring_rest_m   rear_shock_spring extras.springRestMm / 1000
    """
    out = {}
    a = math.radians(float(state.get("steerDeg", 0.0)))
    if a and "rig_steer" in rest:
        out["rig_steer"] = _mul(rest["rig_steer"], rot_y(a))
    ft = float(state.get("frontTravel", 0.0))
    if ft and "rig_fork_slider" in rest:
        m = [r[:] for r in rest["rig_fork_slider"]]
        m[1][3] += ft
        out["rig_fork_slider"] = m
    rt = state.get("rearTravel")
    if rt is not None and kin:
        r = row_at(kin["table"], float(rt))
        if "rig_swingarm" in rest:
            out["rig_swingarm"] = _mul(rest["rig_swingarm"], rot_z(r["swingarm"]))
        if "cushion_lever" in rest:
            out["cushion_lever"] = _mul(rest["cushion_lever"], rot_z(r["lever"]))
        if linkage_origin is not None:
            for n in ("cushion_rod_l", "cushion_rod_r"):
                if n in rest:
                    m = _mul(translate(r["rodPos"][0] - linkage_origin[0], r["rodPos"][1] - linkage_origin[1],
                                       rest[n][2][3]), rot_z(r["rodAngle"]))
                    out[n] = m
        if "rear_shock" in rest:
            out["rear_shock"] = rot_z(r["shockAngle"])
        if "rear_shock_lower" in rest:
            m = [row[:] for row in rest["rear_shock_lower"]]
            m[1][3] += kin["restPose"]["shock"] - r["shock"]
            out["rear_shock_lower"] = m
        if "rear_shock_spring" in rest and spring_rest_m:
            k = (spring_rest_m + r["dShock"]) / spring_rest_m
            out["rear_shock_spring"] = _mul(rest["rear_shock_spring"], [[1, 0, 0, 0], [0, k, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]])
    return out


POSED_NODES = ("rig_steer", "rig_fork_slider", "rig_swingarm", "cushion_lever", "cushion_rod_l", "cushion_rod_r",
               "rear_shock", "rear_shock_lower", "rear_shock_spring")
