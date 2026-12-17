"""Tolerance classes of MODELING-PLAN.md section 6.1.

pass  <=>  |model - param| <= max(geometric tolerance, source tolerance)

All values in millimetres unless stated. A parameter record is the DATA-MODEL.md 4.6 shape:
    {"v": 290, "unit": "mm", "tag": "oem-brochure", "src": {...}, "tol": 1.0?, "verified": true?}
"""

# Geometric (tessellation) tolerance, section 6.1 / section 2 export settings
GEOM_TOL_SMALL_MM = 0.05     # parts under 150 mm
GEOM_TOL_LARGE_MM = 0.2      # parts 150 mm and larger
SMALL_PART_LIMIT_MM = 150.0

# Source tolerance by provenance tag
SOURCE_TOL_MM = {
    "oem-manual": 0.1,          # machined part nominal/standard value
    "oem-brochure": 1.0,        # or the rounding of the printed unit (see printed_unit_tol)
    "aftermarket-spec": 0.5,
    "owner-measured": 1.0,      # not in the 6.1 table; record `tol` explicitly to override
    "derived": 0.5,             # default; a derived record should carry its propagated `tol`
}
VEHICLE_LEVEL_OEM_TOL_MM = 1.0  # wheelbase, seat height, ground clearance (rounded to mm)

UNIT_TO_MM = {"mm": 1.0, "m": 1000.0, "cm": 10.0, "in": 25.4}


def to_mm(value, unit):
    if unit not in UNIT_TO_MM:
        raise ValueError(f"unit {unit!r} is not a length unit")
    k = UNIT_TO_MM[unit]
    if isinstance(value, (list, tuple)):
        return [float(x) * k for x in value]
    return float(value) * k


def printed_unit_tol(unit):
    """Half the last printed digit, e.g. 36.8 in -> +-1.27 mm (approx. 'rounding of the printed unit')."""
    return {"in": 0.05 * 25.4, "mm": 0.5, "cm": 5.0, "m": 0.5}.get(unit, 1.0)


def geometric_tol(part_size_mm):
    return GEOM_TOL_SMALL_MM if (part_size_mm or 0) < SMALL_PART_LIMIT_MM else GEOM_TOL_LARGE_MM


def _scalar_tol(tol, component=None):
    """tol may be a scalar, a per-component vector [tx, ty, tz] (vector params), or [-a, +b]."""
    if not isinstance(tol, (list, tuple)):
        return abs(float(tol))
    if len(tol) == 3:
        return abs(float(tol[component])) if component is not None else max(abs(float(t)) for t in tol)
    return max(abs(float(t)) for t in tol)                    # [-a, +b] -> symmetric max


def source_tol(param, vehicle_level=False, component=None):
    """Source tolerance in mm for a parameter record. Raises if `estimated` lacks `tol`.
    component: 0/1/2 when checking one component of a vector parameter."""
    tag = param.get("tag")
    unit = param.get("unit", "mm")
    if "tol" in param and param["tol"] is not None:          # explicit always wins
        tol = _scalar_tol(param["tol"], component)
        return abs(to_mm(tol, unit)) if unit in UNIT_TO_MM else tol
    if tag == "estimated":
        raise ValueError("estimated parameter without `tol` (DATA-MODEL 4.6 makes tol mandatory)")
    if tag == "oem-manual":
        return VEHICLE_LEVEL_OEM_TOL_MM if vehicle_level else SOURCE_TOL_MM["oem-manual"]
    if tag == "oem-brochure":
        return max(SOURCE_TOL_MM["oem-brochure"], printed_unit_tol(param.get("printedUnit", unit)))
    if tag in SOURCE_TOL_MM:
        return SOURCE_TOL_MM[tag]
    raise ValueError(f"unknown provenance tag {tag!r}")


def threshold(param, part_size_mm=None, vehicle_level=False, geom_tol_mm=None, component=None):
    g = geom_tol_mm if geom_tol_mm is not None else geometric_tol(part_size_mm)
    return max(g, source_tol(param, vehicle_level=vehicle_level, component=component))


def check(measured_mm, param, part_size_mm=None, vehicle_level=False, geom_tol_mm=None, component=None):
    """Return a result dict {pass, measured, expected, delta, threshold, tag}. Lengths in mm.
    For a vector parameter pass component=0/1/2 (x/y/z)."""
    v = param["v"]
    if isinstance(v, (list, tuple)):
        if component is None:
            raise ValueError("vector parameter: pass component=0/1/2")
        v = v[component]
    expected = to_mm(v, param.get("unit", "mm"))
    thr = threshold(param, part_size_mm, vehicle_level, geom_tol_mm, component)
    delta = float(measured_mm) - expected
    return {"pass": abs(delta) <= thr + 1e-9, "measured": round(float(measured_mm), 4),
            "expected": expected, "delta": round(delta, 4), "threshold": thr, "tag": param.get("tag")}
