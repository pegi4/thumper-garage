"""DR650SE rear grips (FIG.416A REAR GRIP) geometry -> _geom_rear_grip.json (read by cad/dr650se/fasteners.py).

    .asset-venv/bin/python -I tools/asset-pipeline/params/dr650se/geom_rear_grip.py

Sources (tags: every record 'estimated' with tol, verified false):
  CGI   research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png (Suzuki USA 2027 CGI, right side,
        orthographic): the RH grip is fully visible between the seat end and the rear turn signal (u 380-585,
        v 500-600).  Pixel -> app mm through the axle pixels (same similarity as geom_frame.py / geom_bodywork.py:
        1.0954 mm/px, rear axle u 503 / v 1088.4 -> y 323.85).
  KP    tools/asset-pipeline/refs/dr650se_chassis_keypoints.json seatRails: the two grab-handle bolt witnesses on
        the RH upper seat rail (front u 570 / v 589 +-1.5 px, rear u 413.1 / v 578.1 +-2 px).
  416A  SUZ-PC-M1-E24 FIG.416A (research/dr650se/fiche/M1_416A_1-D-6_rear-grip.png): topology - each grip is a
        bent tube with a cylindrical boss at the front end (BOLT ref 3, 07130-0825A, through the boss), a flat
        plate with two holes welded under the rear leg (BOLT ref 4, 01550-0816A), and a flat tab with a square hole
        at the rear end of the loop (hidden under the rear fender / carrier on the CGI: not modelled).
  FRAME geom.frame.seat_rail.* (the model rail the grip bolts to: the parts must touch what they mount to).
  E     engineering estimate (tube OD, boss / plate sizes: not in any source), tol given.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "_geom_rear_grip.json")
CGI = "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png"
DOCS = {"CGI": "CGI-2027-GY8-R", "KP": "refs/dr650se_chassis_keypoints.json seatRails (CGI-2027-GY8-R witnesses)",
        "416A": "SUZ-PC-M1-E24 FIG.416A REAR GRIP", "E": "none (engineering estimate)"}
R = {}


def px(u, v):
    """CGI pixel -> app mm (similarity through the axle pixels; same constants as geom_frame.py)."""
    return [round((u - 503.0) * 1.0954, 1), round(323.85 + (1088.4 - v) * 1.0954, 1)]


def est(key, value, unit, tol, note, src="E", px_=None):
    s = {"doc": DOCS.get(src, src), "note": note}
    if src in ("CGI", "KP"):
        s["url"] = CGI
    if px_ is not None:
        s["px"] = px_
    R[key] = {"value": value, "unit": unit, "tag": "estimated", "tol": tol, "source": s, "verified": False}


# centre line of the RH grip tube in the side view, front boss -> top run -> rear leg foot (CGI tube centre, read on a
# 2x crop u 280-700 / v 440-700: front boss centre = KP front bolt; the tube leaves the boss up and back, runs along
# the top above the rear fender, turns down at the rear and ends on its plate just below the rail)
TUBE_PX = [(570.0, 589.0), (556.0, 560.0), (540.0, 537.5), (500.0, 516.0), (425.0, 504.0), (400.0, 508.0),
           (390.0, 520.0), (386.0, 545.0), (384.0, 575.0)]
est("geom.rear_grip.tube_xy", [px(u, v) for u, v in TUBE_PX], "mm", 5.0,
    "GRIP,RR RH (416A ref 1) tube centre line, side view, front boss -> top run -> rear leg foot; the LH grip "
    "(ref 2) is its mirror (416A drawing: the two grips are mirror images)", src="CGI", px_=[list(p) for p in TUBE_PX])
est("geom.rear_grip.front_bolt_x", px(570.0, 589.0)[0], "mm", 2.0,
    "front grip bolt (416A ref 3) x: KP grab_bolt_front; y follows the model seat rail (bolt axis lateral through "
    "the rail centre line, KP assumption)", src="KP", px_=[[570.0, 589.0]])
est("geom.rear_grip.rear_bolt_x", px(413.1, 578.1)[0], "mm", 3.0,
    "KP grab_bolt_rear witness x (identification less certain): anchors the CGI -> model-rail shift of the tube "
    "line; the exhaust package's muffler mount sits on it, so the 416A ref 4 bolt is at rear_plate_bolt_x",
    src="KP", px_=[[413.1, 578.1]])
est("geom.rear_grip.rear_plate_bolt_x", -126.0, "mm", 15.0,
    "rear plate bolt (416A ref 4) x, under the rear leg foot (tube_xy last point x -130.4): the KP grab_bolt_rear "
    "witness (x -98.5, identification 'less certain') is where the exhaust package hangs the muffler (163A bolt "
    "M8 x 30 at x -101.9 through the rail, cushion x -112.9..-90.9, z 90-108): the grip plate bolt goes under the leg "
    "instead (416A drawing: the bolt hole is in the plate beside the leg weld); y follows the model seat rail "
    "(dr-m3-assemble integration, 2026-12-18)", src="416A")
# lateral (z) position of each tube_xy point, RH (LH mirrored).  Not visible in any source (side views only; the BP
# top view is too coarse): E, chosen from the bike integration scan (scratchpad gripclr.py, 2026-12-18) - the top
# run has to clear the rear fender body's side wall (needs tube-centre z >= 106.4 for 3 mm clearance over x 58..-85)
# and the rear-fender emblem / tool holder at the rear leg (z >= 91); the ends sit on the boss (rail face z 86 +
# boss 16 -> boss mid 94) and on the plate (rail face + 4 mm plate) with the tube 2 mm off the rail face
est("geom.rear_grip.tube_z", {"z": [96.0, 110.0, 110.0, 110.0, 110.0, 110.0, 110.0, 103.0, 96.0]}, "mm", 10.0,
    "RH grip tube centre z per tube_xy point (front boss -> top run -> rear foot); LH = -z.  E: the top run "
    "outboard of the rear fender body side wall, both ends back on the boss / plate at the rail face")
est("geom.rear_grip.tube_od", 16.0, "mm", 3.0,
    "grip tube OD: CGI tube image 12-15 px (13-16 mm) with edge highlights; 16 mm steel tube assumed (E)", src="CGI")
est("geom.rear_grip.boss", {"od": 20.0, "len": 16.0}, "mm", 3.0,
    "front boss (416A drawing: short cylinder across the tube end, bolt ref 3 through it): OD 20 / length 16 (E); "
    "bolt 07130-0825A = M8 x 25 -> 9 mm of thread into the rail", src="416A")
est("geom.rear_grip.plate", {"t": 4.0, "h": 24.0, "x_rear_pad": 12.0, "x_front_pad": 12.0}, "mm", 3.0,
    "plate under the rear leg (416A drawing: flat plate with two holes, BOLT ref 4 through the front hole): 4 mm "
    "steel, 24 mm high, from 12 mm behind the leg to 12 mm ahead of the bolt (E)", src="416A")

meta = {"generated": "geom_rear_grip.py", "task": "dr-m3-assemble", "date": "2026-12-18",
        "frames": "app mm (+X fwd, +Y up, +Z right; rear axle x 0, ground y 0)",
        "flags": [
            "the rear tab with the square hole (416A drawing, end of the loop) is hidden under the rear fender / "
            "carrier on the CGI and not modelled: the grips are bound 'simplified'",
            "the lateral position of the tube (geom.rear_grip.tube_z) is not visible in any source (BP top view too "
            "coarse): E from the integration scan (top run outboard of the rear fender body)",
            "the front part of the tube (x 73 -> 40) runs under the seat skirt: the bodywork package cuts a "
            "keep-out channel in the seat / seat pan (cad/lib/rear_grip_path.py shared path)",
            "rear plate bolt moved off the KP grab_bolt_rear witness (muffler mount there, exhaust package)",
            "LOCK SET,HELMET (ref 5) + SCREW ref 6: position not in any source -> not modelled"]}
json.dump({"meta": meta, "params": R}, open(OUT, "w"), indent=1)
print(f"{OUT}: {len(R)} records")
