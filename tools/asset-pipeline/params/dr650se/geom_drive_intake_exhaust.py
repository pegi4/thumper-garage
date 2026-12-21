"""Generate params/dr650se/_geom_drive_intake_exhaust.json: fitted geometry of the DR650SE drivetrain (front
sprocket group), intake (carburettor, air cleaner, fuel cock) and exhaust (header, muffler) packages
(MODELING-PLAN 5.2 steps 9-11; task dr-drive-intake-exhaust, 2026-12-17).

    python3 tools/asset-pipeline/params/dr650se/geom_drive_intake_exhaust.py

Rules (DATA-MODEL 4.6): every record is `estimated` (tol mandatory) or `derived` (formula + inputs).  No record
here overrides a sourced key (exhaust.*, carb.*, drive.* stay the authorities; these records add the shape the
sources do not print).  App frame, mm: +X forward, +Y up, +Z rider's right, rear axle x = 0, ground y = 0.

Sources
  CGI   research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png (2400 x 1500, right side), axle
        pixels from scales.json, px -> app by the similarity of geom_frame.py / geom_engine.py (1.0954 mm/px).
        Read on 3-4x grid zooms (scratch gridcrop.py): header rising leg (u 1394, OD 34 px), lowest pipe surface
        (v 1024), heat-cover outline + its two screws, muffler can edges, can cover + screws, muffler mount bolts,
        carburettor float bowl / body outline.
  OM    owner's manual 2020 p.3-3 (location of parts, left side): air cleaner (E), battery (F), fuel valve (C),
        throttle stop screw (D) on the left; p.7-10: element out after the LEFT frame cover + cleaner case cover.
  PC    SUZ-PC-M1-E24 FIG.130A / 155A / 163A / 206A / 421A drawings (part layout, which part bolts to which).
  CLR   clearance fit against the built chassis + engine exports (build/dr650se.raw.glb rest + rear bottom-out pose,
        build/dr650se_engine_exterior.raw.glb) with common/obstacles.py (scratch opt.py, Nelder-Mead over the
        header corner positions; free-corridor maps for the intake boot).
  E     engineering estimate (part-number pattern / typical Mikuni BST40 / Suzuki practice), tol given.
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "_geom_drive_intake_exhaust.json")
CGI = "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png"
DOCS = {"CGI": "CGI-2027-GY8-R", "OM": "OM-2020 DR650S (owner's manual) p.3-3 / 7-10",
        "130A": "SUZ-PC-M1-E24 FIG.130A", "155A": "SUZ-PC-M1-E24 FIG.155A", "163A": "SUZ-PC-M1-E24 FIG.163A",
        "206A": "SUZ-PC-M1-E24 FIG.206A", "421A": "SUZ-PC-M1-E24 FIG.421A",
        "CLR": "derived (clearance fit vs build/dr650se.raw.glb + build/dr650se_engine_exterior.raw.glb)",
        "E": "none (engineering estimate)"}
R = {}


def px(u, v):
    """CGI pixel -> app mm (similarity through the axle pixels; same constants as geom_frame.py)."""
    return round((u - 503.0) * 1.0954, 1), round(323.85 + (1088.4 - v) * 1.0954, 1)


def est(key, value, unit, tol, note, src="E", px_=None):
    s = {"doc": DOCS.get(src, src), "note": note}
    if src == "CGI":
        s["url"] = CGI
    if px_ is not None:
        s["px"] = px_
    R[key] = {"value": value, "unit": unit, "tag": "estimated", "tol": tol, "source": s, "verified": False}


def der(key, value, unit, formula, inputs, tol=None, note=None):
    rec = {"value": value, "unit": unit, "tag": "derived" if tol is None else "estimated", "formula": formula,
           "inputs": inputs, "source": {"doc": "derived", "note": note or formula}, "verified": False}
    if tol is not None:
        rec["tol"] = tol
    R[key] = rec


# ===================================================================== exhaust (FIG.163A)
# header port: engine package (cylinder_head exhaust port face centre, c2l(90, 234) on the 16 deg axis) - read by
# the build from build/cad/dr650se/engine_exterior/manifest.json, not duplicated here.
HDR = {"corners": [[941.9, 629.4, 0.0], [963.9, 623.1, 0.0], [1042.0, 625.7, 38.6], [1030.2, 448.6, 41.1], [978, 407.5, 111.3], [976, 430, 149.4], [976, 505.6, 172.1], [851.1, 546.5, 168.0], [610.1, 602.3, 172.0], [560, 613.9, 173.0]],
       "radii": [30.0, 38.0, 40.0, 40.0, 40.0, 48.0, 400.0, 400.0]}
est("geom.exhaust.header.route", HDR, "mm", 10.0,
    "OEM header 14150-32E20 centre line: port face (engine package) -> 23 mm straight along the port axis -> "
    "descending leg forward-down outboard of the front engine-mount plates, inboard of the oil-cooler keep-out -> "
    "bottom U under the crankcase front -> rising leg at x 976 (CGI u 1394, 34 px OD) -> top bend -> rearward run "
    "along the CGI heat-cover line (851.1, 554.5)-(610.1, 610.3) (rises 13 deg rearward), lowered 8 mm on "
    "2026-12-17 after the G7 overlay (cover top edge read 15-18 mm under the model, run lower edge (CGI 1310, 910) "
    "7.5 mm above it: the old line was the cover's top, not the pipe axis) -> muffler joint at x 560 "
    "(behind the frame, connector 163A ref 13). Lowest pipe surface y 394 (CGI v 1024). Corner z / the hidden "
    "descending-leg corners solved for clearance (Nelder-Mead, 2026-12-17 re-run: >= 15 mm to frame / front engine plates / oil-cooler keep-out / tyre outside the 95 mm port-exit window, >= 10 mm to the engine; rest + rear bottom-out) - CLR. Bend radii 30-48 "
    "(~1-1.3 D mandrel bends, E). tol 10 mm on the corners", src="CGI",
    px_=[[1394, 900], [1394, 1024], [1047, 790], [1290, 840]])
est("geom.exhaust.header.wall", 1.2, "mm", 0.3, "header tube wall (typical 1.2 mm mild-steel exhaust tube)")
est("geom.exhaust.header.flange", {"t": 9.0, "end_r": 15.0, "hole_d": 8.5, "collar_od": 0.0, "collar_len": 0.0},
    "mm", 2.0,
    "two-hole header flange (163A drawing: flange + 2 x ref 3 bolts at the port): t 9 = the engine package's nut "
    "seat 9 mm off the port face (103A ref 16 nuts on ref 10 studs at z +-27); ends r 15 around the holes; collar "
    "welded on the pipe behind the flange OD 46 x 14 (E)", src="163A")
est("geom.exhaust.heat_cover",
    {"x": [600.0, 850.0], "outer": {"r": 27.0, "t": 1.0, "ang": [-80.0, 115.0]},
     "inner": {"r": 23.0, "t": 0.8, "ang": [-60.0, 100.0]}, "screws_x": [640.8, 832.0], "screw_ang": 35.0,
     "boss_od": 12.0},
    "mm", 4.0,
    "outer heat cover 14180-32E00 (ref 4) over the rearward run: CGI outline u 1055-1275 (x 0.605-0.846), top "
    "edge 10 mm above the pipe top (r 30 about the pipe axis), screws (ref 5) at CGI (1088, 820) / (1263, 857) -> "
    "x 640.8 / 832.0, 15-19 mm above the pipe centre (35 deg up from outboard). Inner cover 14186-32E00 (ref 8) "
    "under it (163A drawing: same outline, nested) r 24.5. Angles about the pipe axis from outboard (+z) toward "
    "up (+y); welded screw bosses OD 12 (E). dr-m2-fixes 2026-12-17: outer r 30 -> 27 / inner 24.5 -> 23 (inside "
    "tol): the G7 overlay read the cover top edge 6.7 / 10.3 mm under the model at u 1120 / 1220 (2x zoom); the "
    "screws stay 16 mm above the pipe centre at 35 deg (CGI 15-19)", src="CGI", px_=[[1088, 820], [1263, 857], [1060, 805], [1250, 835]])
MUFFLER_PIPE = {"corners": [[560.0, 613.9, 173.0], [490.0, 636.0, 164.0], [150.0, 598.0, 162.0], [90.0, 672.0, 152.0]],
                "radii": [80.0, 70.0], "overlap": 40.0, "od": 41.0, "wall": 1.2}
est("geom.exhaust.muffler.pipe", MUFFLER_PIPE, "mm", 15.0,
    "inlet pipe of BODY,MUFFLER 14310-32E21 (ref 9: the pipe is part of the body in the 163A drawing): slips over "
    "the header end at the joint (overlap 40, OD 41 = header OD 38.1 + 0.5 clearance + 2 x 1.2 wall, E), runs "
    "behind the pillion footrest where the CGI shows it again (bronze, u 620-760 / v 800-860 -> x 0.13-0.28, "
    "y 0.59-0.63), then turns up into the can cone under the side cover (cone end ~(0.09, 0.67)). z outboard of "
    "the pivot plate / reservoir / pillion bracket (CLR)", src="CGI", px_=[[620, 850], [760, 805], [586, 760]])
est("geom.exhaust.muffler.can", {"front_x": 20.0, "rear_bottom_x": -288.0, "rear_top_x": -233.0, "h": 122.0,
                                 "w": 100.0, "wall": 1.0, "outlet_od": 32.0, "outlet_len": 35.0},
    "mm", 8.0,
    "can on exhaust.muffler.axis: CGI top edge (290, 567)-(533, 633), bottom edge (240, 667)-(510, 747): 126 mm "
    "across in the side view = 122 perpendicular to the 15 deg axis; slanted rear end (bottom x -288, top -233); "
    "front face on the axis at x 20 (bottom edge ends at x 7.7, top at 33); lateral width 100 (not visible: E, tol "
    "15 on w); outlet on the axis (exhaust.outlet)", src="CGI", px_=[[290, 567], [533, 633], [240, 667], [510, 747]])
est("geom.exhaust.muffler.cover", {"s": [6.0, 255.0], "gap": 5.0, "t": 1.0, "ang": [-50.0, 75.0],
                                   "screws": [[119.5, -15.0], [242.0, -15.0], [119.5, 60.0], [242.0, 60.0]]},
    "mm", 6.0,
    "COVER,MUF 14781-32E00 (ref 10) on the outboard face of the can: CGI u 300-520; s = distance from the can "
    "front face along the axis, angles of the can ellipse from outboard toward up; screws ref 12 (+ washers ref 11) "
    "at CGI (308, 643) / (416, 673) (16 mm below the axis -> -15 deg) and two on the upper face (60 deg, hidden)",
    src="CGI", px_=[[308, 643], [416, 673], [300, 600], [520, 690]])
est("geom.exhaust.muffler.mounts",
    [{"p": [-65.7, 870.0], "zf": 91.24, "on": "frame (seat rail / stay tab)"},
     {"p": [-101.9, 885.0], "zf": 90.23, "on": "frame (seat rail / stay tab)"},
     {"p": [347.6, 589.3], "zf": 107.2, "on": "pillion_bracket_r"}],
    "mm", 6.0,
    "3 mounts (ref 15 bolt 8x30, 16 spacer 8.6x12x17.5, 17 cushion, 18 washer 8.5x28x1.5): two bolt heads with "
    "large washers at CGI (443, 590) and (410, 576) above the can top (bracket on the can, 163A drawing); the third "
    "hidden behind the pillion footrest, placed on the RH pillion bracket midway between its two bolts (330.6, 612.8) / (364.6, 565.7) of the built swingarm/chassis export (estimate, tol 20 on its position; was (340, 590), which put the bracket plate on a bolt head). zf = "
    "frame face the spacer seats on. A / B: the outer face of the welded muffler tabs of the frame package "
    "(geom.frame.muffler_tabs: max(seat rail, lower seat stay outer surface at p) + 3 mm; the mounts sit between "
    "the two tubes). Was 82.4 / 85.9 = the bare tube surface at the bolt point, where the tubes already curve away: "
    "cushion and bolt went 4-6 mm into the stay / rail (FR3) and the bolt tip came 12.4 mm from the rear tyre at "
    "full compression (X1); dr-m2-fixes 2026-12-17. C: outer face of the RH pillion bracket (bolt through it into "
    "a tapped hole of the pillion tab)",
    src="CGI", px_=[[443, 590], [410, 576]])
est("geom.exhaust.muffler.cushion", {"od": 22.0, "groove_od": 16.0, "groove": [6.75, 10.75]}, "mm", 2.0,
    "CUSHION 09320-12043 (ref 17): rubber grommet around SPACER 8.6x12x17.5 (ref 16; its OD 12 = the grommet bore, "
    "its length 17.5 = the grommet length), groove for the 4 mm muffler bracket plate in the middle (E)", src="163A")
est("geom.exhaust.joint", {"connector_id": 41.2, "connector_od": 46.0, "connector_len": 34.0, "lug": [16.0, 14.0, 20.0],
                           "clamp_cover": {"len": 50.0, "r": 31.0, "t": 1.2, "ang": [-40.0, 140.0]}},
    "mm", 3.0,
    "CONNECTOR,MUF 14771-32E00 (ref 13): split clamp band over the muffler-pipe inlet at the joint, pinch lug "
    "16 x 14 x 20 for BOLT 07120-0835A (ref 14, 8 x 35 from the part-number pattern); COVER,CONNECTOR CLAMP "
    "14782-32E01 (ref 19) half-shell over it, 2 screws ref 20 (163A drawing)", src="163A")
est("geom.exhaust.oil_cooler_keepout", {"centre": [1027.5, 648.0, 115.0], "size": [111.0, 214.0, 50.0]}, "mm", 20.0,
    "provisional keep-out for the oil cooler + guard (FIG.178A not modelled by any package yet): x 0.972-1.083 "
    "(CGI: rear vertical bar of GUARD,OIL COOLER 16640-32E11 at u 1390-1395, core front edge u 1490; was 0.955-"
    "1.075 before the 2026-12-17 re-read), y 0.541-0.755 (guard bottom tube v 890, core top v 695), z 0.09-0.14 "
    "outboard of the header's descending leg (diagonal CGI 019: the descending leg emerges from BEHIND the cooler, "
    "i.e. inboard of it); used only by the X1 clearance check",
    src="CGI", px_=[[1392, 890], [1490, 695]])

# ===================================================================== intake (FIG.130A / 155A / 421A)
est("geom.intake.carb", {"length": 92.0, "body": [60.0, 84.0, 66.0], "top": {"od": 80.0, "h": 34.0, "flange": 6.0},
                         "bowl": [62.0, 66.0, 40.0], "outlet": {"od": 50.0, "len": 12.0},
                         "inlet": {"od": 58.0, "len": 16.0}, "drum": {"od": 40.0, "len": 22.0},
                         "fuel_inlet": {"od": 8.0, "len": 14.0}},
    "mm", 8.0,
    "Mikuni BST40SS (carb.type) envelope inside carb.body_envelope 130 x 110 x 150: body length flange to flange "
    "92 (outlet spigot into the intake pipe end of the engine package, intake_pipe.carbEndMm, axis = the intake "
    "pipe axis), body block 60 (along the bore) x 84 (across) x 66 (around the bore), diaphragm chamber OD 80 x 34 "
    "under COVER,DIAPHRAGM (ref 5), float bowl 62 x 66 x 40 under the body (CGI: bowl u 1105-1170, v 745-800), "
    "throttle drum boss on the left (choke plunger and throttle-stop screw on the LEFT: OM p.3-3 D), TPS "
    "(ref 40) on the right (130A drawing). dr-m2-fixes 2026-12-17: the outlet spigot (OD 50) does not fit the "
    "intake pipe bore 40 of the engine package (both estimates): modelled as a butt joint on the pipe's carb end "
    "(outlet.len kept as data, the holder socket is not modelled); diaphragm-cover screws on two flange ears at r "
    "od/2 + 6 (heads clear of the dome)", src="CGI", px_=[[1100, 715], [1180, 800]])
BOOT = {"corners": [[664.5, 671.5, 0.0], [628.0, 661.0, 0.0], [604.0, 668.0, -46.0], [575.0, 676.0, -48.0],
                    [548.0, 690.0, -55.0]],
        "radii": [25.0, 30.0, 30.0], "od_carb": 66.0, "od": 44.0, "wall": 3.0}
est("geom.intake.boot", BOOT, "mm", 12.0,
    "TUBE,OUTLET 13881-32E00 (ref 15, carb <-> cleaner box): from the carb inlet bell along the carb axis, then "
    "left around the rear shock (body |z| <= 25) between it and the LH main spar (free corridor r ~25 at z -50, "
    "y 660-720: CLR) to the cleaner-box throat; OD 48 in the corridor (oval in reality), 66 over the carb bell "
    "(clamp ref 9 L:25). 2026-12-17 re-route: the boot moves left (z -46) ahead of the shock body front (x 591) "
    "and runs the corridor between the shock (surface z > -25) and the LH spar (inner face z -71..-75) at OD 44 "
    "(round stand-in for the oval OEM section; ~5 mm to the spar, CLR); first corner = carb bell minus the cuff", src="CLR")
est("geom.intake.airbox", {"box": [[340.0, 548.0], [662.0, 822.0], [-94.0, -30.0]], "wall": 2.5, "fillet": 10.0,
                           "throat": {"c": [548.0, 690.0, -55.0], "od": 38.0, "len": 12.0},
                           "cap": {"c": [440.0, 745.0], "size": [176.0, 128.0], "t": 2.5, "r": 18.0},
                           "snorkel": {"base": [500.0, 822.0, -44.0], "size": [60.0, 28.0], "h": 34.0, "tilt": 25.0},
                           "drain": [360.0, 662.0, -62.0],
                           "bolts": [{"p": [380.0, 852.4, -92.0], "axis": [0, 0, 1]},
                                     {"p": [520.0, 840.7, -92.0], "axis": [0, 0, 1]},
                                     {"p": [576.0, 700.0, -80.0], "axis": [1, 0, 0]}]},
    "mm", 25.0,
    "CLEANER ASSY,AIR 13700-32E00 on the LEFT under the seat (OM p.3-3: E behind the left frame cover; p.7-10 "
    "element out through the LEFT cleaner case cover = CAP ref 6, 4 screws ref 7) in the free volume left of the "
    "battery holder (z <= -17) and the rear shock, below the LH seat rail (bottom y 829-845, z -64..-86) and behind "
    "the LH main spar (x >= 570): free-volume scan of the chassis export (CLR). 3 bolts ref 23 (6x12): two into the "
    "LH seat rail (z axis), one forward into the LH spar; snorkel TUBE,INLET (ref 14) on the box top; drain plug "
    "(ref 16-18) at the bottom rear (155A drawing). tol 25 (no direct view). throat.len is the minimum: the build "
    "runs the spigot out under the box clamp, which sits where its ring + lug clear the box face for the boot's "
    "oblique arrival (manifest checks airbox_clamp_offset_mm / airbox_throat_len_mm, dr-m2-fixes); the rail / spar "
    "bolts thread into tapped holes of the frame package", src="OM")
est("geom.intake.fuel_cock", {"flange": [735.0, 800.0, -95.0], "body": [40.0, 30.0, 24.0], "bolt_dx": 27.0,
                              "outlet": {"dir": [-0.5, -0.8, 0.33], "od": 9.0, "len": 22.0}, "stem": [7.0, 60.0]},
    "mm", 25.0,
    "COCK ASSY,FUEL 44300-32E01 under the LH rear of the fuel tank: OM p.3-3 left view, fuel valve (C) above the "
    "carburettor at x ~0.73, y ~0.79 (scaled from the drawing, 4.2 mm/px); bolted up into the tank by 2 x 6x20 "
    "(ref 3), outlet spigot down-rear toward the carb fuel inlet (hose 7x11x160 ref 5, runtime); tank "
    "itself not modelled (the cock mounts to nothing in this export). Bolt spacing: was +-16 (scaled from the OM "
    "drawing at 4.2 mm/px, i.e. +-4 px), which put both 6x20 bolt heads inside the 40 mm valve body (FR3 5.7 mm); "
    "the bolts go through the flange ears outside the body: +-27 (body/2 + head r 5.8 + 1.2; dr-m2-fixes), flange "
    "plate +-(bolt_dx + 9)", src="OM")

# ===================================================================== drivetrain (FIG.206A)
est("geom.drive.sprocket_front", {"plate": {"od": 46.0, "t": 3.0}, "damper": {"od": 66.0, "id": 54.0, "t": 7.0},
                                  "bolt_pcd": 38.0, "bolts": 3, "hub_od": 40.0},
    "mm", 4.0,
    "PLATE,ENGINE SPROCKET 27512-44B00 (ref 33) and DAMPER 27517-37400 (ref 34, rubber ring) on the outboard face "
    "of SPROCKET,ENGINE 15T (ref 32), 3 x BOLT 6x13 (ref 35, qty 3) through the plate into the sprocket (206A "
    "drawing: plate + ring drawn as one pulley-like disc with the bolt). Root dia of the 15T = 76.35 - 10.16 = 66.2 "
    "-> damper OD 66 (E). Damper ID 46 -> 54 (dr-m2-assemble 2026-12-17): on the outboard face the ring sits around "
    "the plate (OD 46) and the 3 bolt heads at PCD 38 (modelled flange head reaches r ~26 -> FR3 1.0 mm at ID 50); ID 54 "
    "(r 27) clears them by ~1 mm (E). The ring was "
    "built on the inboard face, where it collided with the drive-shaft oil-seal retainer bolt of the internals "
    "package (FR3 on the assembled bike)", src="206A")
meta = {"generated": "geom_drive_intake_exhaust.py", "task": "dr-drive-intake-exhaust", "date": "2026-12-17",
        "frames": "app mm (+X fwd, +Y up, +Z right; rear axle x 0, ground y 0)",
        "flags": [
            "task text says chain pitch 520 / carburettor Mikuni BSR40: the sourced data says DID 525 (15.875 pitch, "
            "110 links) and Mikuni BST40SS (13200-32E31) - the data is used",
            "port exit vs frame front-mount cross tube: the header OD 38.1 leaving the port at (941.9, 629.4) along "
            "the 16 deg port axis overlapped the cross tube (then (0.957, 0.600), OD 25) by ~7 mm whatever the route; "
            "dr-m2-fixes lowered the tube to 0.578 and the upper front-plate bolt to 0.580 (geom_frame.py)",
            "header descending leg vs front tyre at fork bottom-out / G7: the leg runs at x 1023-1061 in front of the "
            "front engine-mount plates (z 39-59) and inboard of the oil-cooler keep-out (z >= 90); behind the plates "
            "it would meet them, outboard of them the cooler keep-out: over-constrained with the current estimates "
            "(178A oil cooler not modelled) - open",
            "oil cooler (178A) not modelled by any package: X1 against it uses the provisional keep-out box above",
            "muffler frame tabs are not modelled by the frame package: the mount spacers seat on the outermost "
            "frame / pillion-bracket surface at the CGI bolt positions"]}
json.dump({"meta": meta, "params": R}, open(OUT, "w"), indent=1)
print(f"{OUT}: {len(R)} records")
