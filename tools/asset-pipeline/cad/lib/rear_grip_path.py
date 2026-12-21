"""416A rear-grip tube path, shared by the fasteners package (the grips themselves, cad/dr650se/fasteners.py) and the
bodywork package (seat / seat-pan keep-out, cad/lib/body_parts.py) so both read the same params and agree on the tube.

All values from params/dr650se/geom_rear_grip.py (CGI-2027 side-view tube line, KP grab-bolt witnesses, 416A
topology, lateral offsets E with tol) + the frame package's seat-rail line (geom.frame.seat_rail.*).  App mm.
"""
import math


def grip_path(pv):
    """-> dict: RH tube centre points pts3 [(x, y, z)] (LH = z mirrored), tube od, boss / plate dicts, the front bolt
    (xf, y), the rear plate bolt (xr, y), the rail face z, the CGI->rail shift, and rail(x) -> (y, z)."""
    srf, srr = pv.mm("geom.frame.seat_rail.front"), pv.mm("geom.frame.seat_rail.rear")
    rail_od = pv.mm("geom.frame.seat_rail.od")
    line = pv.raw("geom.rear_grip.tube_xy")
    xf, x_wit = pv.mm("geom.rear_grip.front_bolt_x"), pv.mm("geom.rear_grip.rear_bolt_x")
    xr = pv.mm("geom.rear_grip.rear_plate_bolt_x")
    od = pv.mm("geom.rear_grip.tube_od")
    boss, plate = pv.raw("geom.rear_grip.boss"), pv.raw("geom.rear_grip.plate")
    lat = pv.raw("geom.rear_grip.tube_z")

    def rail(x):                       # rail centre (y, z) at x: straight front -> rear (frame package seat_rails)
        t = (x - srf[0]) / (srr[0] - srf[0])
        return srf[1] + t * (srr[1] - srf[1]), srf[2] + t * (srr[2] - srf[2])

    # the model rail sits a few mm above the CGI bolt witnesses (frame G7): the grip keeps its shape relative to the
    # rail it bolts to; the shift is interpolated in x between the two KP witnesses (front bolt / rear witness)
    cgi_f, cgi_r = line[0][1], 882.8   # CGI witness heights (KP grab_bolt_front = tube start / grab_bolt_rear)
    dyf, dyr = rail(xf)[0] - cgi_f, rail(x_wit)[0] - cgi_r

    def dy(x):
        t = min(1.0, max(0.0, (x - xf) / (x_wit - xf)))
        return dyf + t * (dyr - dyf)

    z_face = rail(xf)[1] + rail_od / 2.0           # rail outer face (both rails at |z| 75 + 11)
    z_boss_mid = z_face + boss["len"] / 2.0
    pts = [[x, y + dy(x)] for x, y in line]
    pts[0] = [xf, rail(xf)[0]]                     # tube starts at the boss centre
    # lateral position per point (E, geom.rear_grip.tube_z): boss mid at the front end, the top run outboard of the
    # rear fender body, the foot back on the plate at the rail face
    zs = [float(z) for z in lat["z"]]
    assert len(zs) == len(pts), "geom.rear_grip.tube_z must have one z per tube_xy point"
    pts3 = [(x, y, z) for (x, y), z in zip(pts, zs)]
    return {"pts3": pts3, "od": od, "boss": boss, "plate": plate, "xf": xf, "yf": rail(xf)[0], "xr": xr,
            "yr": rail(xr)[0], "z_face": z_face, "z_boss_mid": z_boss_mid, "shift": (dyf, dyr), "rail": rail,
            "slope_deg": math.degrees(math.atan((srr[1] - srf[1]) / (srr[0] - srf[0])))}
