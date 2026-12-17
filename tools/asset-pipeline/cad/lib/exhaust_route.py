"""Bent-tube centre lines (exhaust header, muffler inlet pipe): a polyline of corner points with a bend radius per
interior corner -> straight runs joined by circular arcs (the way a mandrel bender makes a header), app frame, mm.

Pure python (no build123d / bpy / numpy) so the CAD step, the Blender curve sweep and the checks share one path.

    r = route([[x, y, z], ...], radii=[R1, R2, ...])      # radii: one per interior corner (len(points) - 2)
    r["segments"]   [{"kind": "line", "a", "b", "len"} | {"kind": "arc", "c", "r", "a", "b", "angleDeg", "len"}]
    r["length"]     centre-line length (mm)
    sample(r, step) [[x, y, z], ...] every <= step mm along the centre line (ends included)
    frames(r, step) [(point, unit tangent)] for sweeps
The arc of a corner starts R*tan(theta/2) before the corner on the incoming run and ends as far after it on the
outgoing run (theta = turning angle); `route` raises if two arcs overlap on one run (corner points too close for
their radii), so a path that passes is always tangent-continuous.
"""
import math


def _sub(a, b):
    return [a[i] - b[i] for i in range(3)]


def _add(a, b):
    return [a[i] + b[i] for i in range(3)]


def _mul(a, s):
    return [a[i] * s for i in range(3)]


def _dot(a, b):
    return sum(a[i] * b[i] for i in range(3))


def _norm(a):
    return math.sqrt(_dot(a, a))


def _unit(a):
    n = _norm(a)
    return [a[i] / n for i in range(3)]


def _cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def route(points, radii):
    P = [[float(c) for c in p] for p in points]
    if len(radii) != len(P) - 2:
        raise ValueError(f"route: {len(P)} points need {len(P) - 2} radii, got {len(radii)}")
    arcs = []                                          # per interior corner: (t_in, t_out, arc dict or None)
    trim = [[0.0, 0.0] for _ in range(len(P) - 1)]     # per run: trimmed length at its start / end
    for k in range(1, len(P) - 1):
        u_in = _unit(_sub(P[k], P[k - 1]))
        u_out = _unit(_sub(P[k + 1], P[k]))
        c = max(-1.0, min(1.0, _dot(u_in, u_out)))
        th = math.acos(c)
        R = float(radii[k - 1])
        if th < 1e-6:
            arcs.append(None)
            continue
        t = R * math.tan(th / 2.0)
        a = _add(P[k], _mul(u_in, -t))
        b = _add(P[k], _mul(u_out, t))
        bis = _unit(_sub(u_out, u_in))                 # points from the corner toward the arc centre side
        centre = _add(P[k], _mul(bis, R / math.cos(th / 2.0)))
        arcs.append({"kind": "arc", "c": centre, "r": R, "a": a, "b": b, "angleDeg": math.degrees(th),
                     "len": R * th, "corner": k, "u_in": u_in, "u_out": u_out})
        trim[k - 1][1] = t
        trim[k][0] = t
    segs = []
    for k in range(len(P) - 1):
        L = _norm(_sub(P[k + 1], P[k]))
        if trim[k][0] + trim[k][1] > L + 1e-6:
            raise ValueError(f"route: bends at corners {k} / {k + 1} overlap on run {k} "
                             f"({trim[k][0]:.1f} + {trim[k][1]:.1f} > {L:.1f} mm)")
        u = _unit(_sub(P[k + 1], P[k]))
        a = _add(P[k], _mul(u, trim[k][0]))
        b = _add(P[k + 1], _mul(u, -trim[k][1]))
        ln = max(0.0, L - trim[k][0] - trim[k][1])
        if ln > 1e-9:
            segs.append({"kind": "line", "a": a, "b": b, "len": ln, "run": k})
        if k < len(P) - 2 and arcs[k] is not None:
            segs.append(arcs[k])
    return {"points": P, "radii": list(radii), "segments": segs, "length": sum(s["len"] for s in segs)}


def _arc_point(s, f):
    """Point and tangent at fraction f of an arc segment (rotation of (a - c) toward (b - c) about the normal)."""
    c, a = s["c"], s["a"]
    ra = _sub(a, c)
    n = _unit(_cross(ra, s["u_in"]))                   # arc plane normal (a - c) x tangent
    th = math.radians(s["angleDeg"]) * f
    # Rodrigues: rotate ra about n by th
    rot = _add(_add(_mul(ra, math.cos(th)), _mul(_cross(n, ra), math.sin(th))), _mul(n, _dot(n, ra) * (1 - math.cos(th))))
    p = _add(c, rot)
    t = _unit(_cross(n, rot))
    return p, t


def frames(r, step=2.0):
    out = []
    for s in r["segments"]:
        n = max(1, int(math.ceil(s["len"] / step)))
        for i in range(n + (1 if s is r["segments"][-1] else 0)):
            f = i / n
            if s["kind"] == "line":
                u = _unit(_sub(s["b"], s["a"]))
                out.append((_add(s["a"], _mul(_sub(s["b"], s["a"]), f)), u))
            else:
                out.append(_arc_point(s, f))
    return out


def sample(r, step=2.0):
    return [p for p, _ in frames(r, step)]


def point_at(r, dist):
    """Point + tangent at arc length `dist` from the start (clamped)."""
    d = max(0.0, min(dist, r["length"]))
    acc = 0.0
    for s in r["segments"]:
        if acc + s["len"] >= d or s is r["segments"][-1]:
            f = (d - acc) / s["len"] if s["len"] else 0.0
            f = max(0.0, min(1.0, f))
            if s["kind"] == "line":
                u = _unit(_sub(s["b"], s["a"]))
                return _add(s["a"], _mul(_sub(s["b"], s["a"]), f)), u
            return _arc_point(s, f)
        acc += s["len"]
    raise ValueError("empty route")


def describe(r):
    rows = []
    for s in r["segments"]:
        if s["kind"] == "line":
            rows.append({"kind": "line", "a": [round(c, 2) for c in s["a"]], "b": [round(c, 2) for c in s["b"]],
                         "lenMm": round(s["len"], 2)})
        else:
            rows.append({"kind": "arc", "a": [round(c, 2) for c in s["a"]], "b": [round(c, 2) for c in s["b"]],
                         "centre": [round(c, 2) for c in s["c"]], "radiusMm": s["r"],
                         "angleDeg": round(s["angleDeg"], 2), "lenMm": round(s["len"], 2)})
    return rows
