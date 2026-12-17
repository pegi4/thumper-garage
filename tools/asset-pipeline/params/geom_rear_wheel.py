#!/usr/bin/env python3
"""Modelling inputs for the DR650SE rear wheel + brake (MODELING-PLAN 5.2 step 3: 550A, 555A, 558A).

Writes tools/asset-pipeline/params/dr650se/_geom_rear_wheel.json.

Geometry numbers the research has NO figure for (hub flanges, cush drum, caliper envelope, axle
stack, master-cylinder position ...).  Each one is tagged `estimated` with a +- tolerance and says
where the estimate comes from:
  photo   read on the calibrated side image (research/_3d-references/ortho/scales.json: DR650SE CGI
          2027 1.0954 mm/px at the axle plane); a part ~100-150 mm outboard of the axle plane shows a
          parallax shift of ~(-10, +12) px in this image (axle nut vs. fitted axle), corrected below
  fiche   read from the parts-book exploded view (topology, counts, order along the axle; no scale)
  EST     engineering estimate (typical proportion for the part type), wide tolerance
Values that follow from sourced keys are tagged `derived` (or `estimated` with a propagated tol when an
input is estimated) and list their inputs + formula.  Nothing here overrides a sourced key.

Run:  python3 -I tools/asset-pipeline/params/geom_rear_wheel.py      (stdlib only)
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
BIKE = "dr650se"
DOCS = {
    "photo": {"doc": "CGI-2027-GY8-R", "url": "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png",
              "note": "Suzuki USA 2027 CGI right side view, 1.0954 mm/px at the axle plane (scales.json)"},
    "fiche": {"doc": "SUZ-PC-M1-E24", "note": "FIG.550A REAR WHEEL / 555A REAR CALIPER / 558A REAR MASTER CYLINDER "
                                              "exploded views (research/dr650se/fiche/M1_55*)"},
}


def E(v, tol, basis, note, unit="mm"):
    src = dict(DOCS[basis]) if basis in DOCS else {"doc": "EST"}
    src["note"] = (src.get("note", "") + "; " if basis in DOCS else "") + note
    return {"value": v, "unit": unit, "tag": "estimated", "tol": tol, "source": src, "verified": False, "basis": basis}


def D(v, inputs, formula, unit="mm", tol=None, note=None):
    r = {"value": v, "unit": unit, "tag": "estimated" if tol is not None else "derived", "formula": formula,
         "inputs": inputs, "source": {"doc": "derived", "note": note or formula}, "verified": False}
    if tol is not None:
        r["tol"] = tol
    return r


def flange_r(L, R, dz, cross, n):
    """Hub-flange spoke-hole radius from the spoke length: L^2 = R^2 + r^2 - 2 R r cos(theta) + dz^2,
    theta = cross * 720 / n (smaller root)."""
    th = math.radians(cross * 720.0 / n)
    b = -2 * R * math.cos(th)
    c = R * R + dz * dz - L * L
    disc = b * b - 4 * c
    return (-b - math.sqrt(disc)) / 2.0


def params():
    P = {}
    # ------------------------------------------------------------------ rim (17 x MT2.50)
    P.update({
        "geom.rear_wheel.rim.flange_h": E(14.0, 3.0, "photo", "rim flange top above the bead seat (same section as the front rim)"),
        "geom.rear_wheel.rim.flange_t": E(3.5, 1.0, "EST", "rim flange thickness"),
        "geom.rear_wheel.rim.depth": E(15.0, 3.0, "photo", "bead seat to rim inner (spoke-bed) surface, radial"),
        "geom.rear_wheel.rim.well_depth": E(8.0, 2.0, "EST", "drop-centre well below the bead seat"),
        "geom.rear_wheel.rim.hole_lat": E(5.0, 2.0, "EST", "rim spoke holes offset toward their flange"),
        "geom.rear_wheel.rim.valve_angle_deg": E(-117.0, 8.0, "photo", "valve stem position (deg from +X toward +Y): "
                                                 "stem tip at px (425, 1238) vs axle (503, 1088)", unit="deg"),
        "geom.rear_wheel.rim.valve_hole_d": E(8.5, 1.0, "EST", "TR-4 type valve hole"),
    })
    # ------------------------------------------------------------------ spokes
    P.update({
        "geom.rear_wheel.spoke.cross_l": E(2, 1, "photo", "LEFT (cush-hub) flange crossing: on the side view the dark far-side "
                                           "spokes pass 59-67 mm from the axle centre (2-cross with the derived flange: 70; "
                                           "1-cross: 27); 3-cross cannot reach the hub with the 161 mm spokes", unit="count"),
        "geom.rear_wheel.spoke.cross_r": E(1, 1, "photo", "RIGHT flange crossing: near-side spokes pass 28-42 mm (mean 33) from the "
                                           "axle centre (1-cross: 21, 2-cross: 52); 3-cross impossible with 171 mm spokes. "
                                           "Mixed 1/2-cross is unusual: flagged for review", unit="count"),
        "geom.rear_wheel.spoke.head_d": E(7.5, 1.0, "EST", "spoke head diameter (4.0 mm spoke)"),
        "geom.rear_wheel.spoke.head_t": E(2.5, 0.8, "EST", "spoke head thickness"),
        "geom.rear_wheel.spoke.phase_deg": E(4.0, 10.0, "EST", "rotation of the lacing pattern in the wheel plane", unit="deg"),
    })
    # ------------------------------------------------------------------ hub (lateral stack, app z mm; rim centre-plane = 0)
    P.update({
        "geom.rear_wheel.bearing.outer_lat": E(60.0, 8.0, "EST", "hub bearings (6204 x2) outer faces at +-this from the bearing-span "
                                               "centre; the left one sits in the boss in the cush-cup floor (FIG.550A)"),
        "geom.rear_wheel.hub.flange_lat_r": E(50.0, 8.0, "EST", "right spoke-flange mid-plane"),
        "geom.rear_wheel.hub.flange_lat_l": E(-45.0, 8.0, "EST", "left spoke-flange mid-plane (on the cush cup wall; clear of the "
                                                "sprocket-bolt tips at PCD 156)"),
        "geom.rear_wheel.hub.flange_t": E(6.0, 1.5, "EST", "spoke flange thickness"),
        "geom.rear_wheel.hub.flange_edge": E(7.0, 2.0, "EST", "flange outer edge beyond the spoke-hole circle"),
        "geom.rear_wheel.hub.barrel_od": E(64.0, 6.0, "EST", "centre barrel OD: bearing OD 47 + ~8.5 mm wall"),
        "geom.rear_wheel.hub.shoulder_r": E(15.0, 2.0, "EST", "bearing shoulder bore radius (between the seats)"),
        "geom.rear_wheel.hub.spacer_od": E(26.0, 3.0, "EST", "distance collar between the hub bearings (550A ref 2), OD"),
        "geom.rear_wheel.hub.boss_t": E(8.0, 3.0, "EST", "disc-mounting boss thickness (right end)"),
        "geom.rear_wheel.hub.boss_lug_r": E(9.0, 2.0, "EST", "disc boss radius beyond the disc-bolt PCD"),
        "geom.rear_wheel.hub.end_r_gap": E(0.0, 1.0, "EST", "hub right end beyond the 26x47x5 seal outer face"),
        "geom.rear_wheel.cush.cup_od": E(128.0, 10.0, "EST", "cush-drive cup (left side of the hub) outer diameter; kept inside the "
                                         "left spoke circle (derived PCD ~145) with the flange as a rim round it"),
        "geom.rear_wheel.cush.cup_wall": E(6.0, 2.0, "EST", "cush cup wall thickness"),
        "geom.rear_wheel.cush.cup_depth": E(30.0, 6.0, "EST", "cush cup depth, floor to rim"),
        "geom.rear_wheel.cush.floor_t": E(6.0, 2.0, "EST", "cush cup floor thickness"),
        "geom.rear_wheel.cush.ribs": E(6, 0, "fiche", "hub ribs between the six absorbers (550A ref 18 qty 6)", unit="count"),
        "geom.rear_wheel.cush.rib_w": E(10.0, 3.0, "EST", "hub rib width"),
        "geom.rear_wheel.cush.gap": E(1.0, 0.5, "EST", "cup rim to drum flange gap"),
    })
    # ------------------------------------------------------------------ sprocket drum (550A ref 17) + sprocket
    P.update({
        "geom.rear_wheel.sprocket.thk": E(7.0, 1.0, "EST", "rear sprocket plate/tooth thickness for a 525 chain (inner width 7.94)"),
        "geom.rear_wheel.drum.flange_t": E(8.0, 2.0, "EST", "drum flange thickness under the sprocket"),
        "geom.rear_wheel.drum.flange_od": E(176.0, 8.0, "EST", "drum flange OD (sprocket bolt PCD 156 + 2 x 10)"),
        "geom.rear_wheel.drum.boss_od": E(64.0, 5.0, "EST", "drum centre boss OD (6205 bearing 52 + walls)"),
        "geom.rear_wheel.drum.boss_out": E(9.5, 4.0, "photo", "drum boss outer end beyond the sprocket outer face "
                                           "(left-side diagonal CGI dr650se_suzukiusa_2027_019_diagonal_cgi.png)"),
        "geom.rear_wheel.drum.lug_w": E(16.0, 4.0, "EST", "drum lug (between two absorbers) width"),
        "geom.rear_wheel.drum.inner_gap": E(1.0, 0.5, "EST", "drum boss inner end to the hub bearing boss"),
    })
    # ------------------------------------------------------------------ swingarm axle ends (the swingarm package should use these)
    P.update({
        "geom.rear_wheel.swingarm.inner_lat": E(98.0, 10.0, "EST", "swingarm arm inner faces at the axle at +-this: chain line -80 "
                                                "(EST) - half chain width 10.5 - 7.5 clearance; the spacers / caliper bracket fill "
                                                "the gap; SHARED with the swingarm package"),
        "geom.rear_wheel.swingarm.arm_w": E(30.0, 8.0, "EST", "swingarm arm (box) width along the axle at the axle slot; SHARED "
                                            "with the swingarm package"),
        "geom.rear_wheel.swingarm.axle_plate_t": E(2.0, 1.0, "EST", "PLATE,RR SWGARM AXLE (541A ref 2, 61128-29E00): pressed plate "
                                                   "on the RH end-piece outer face, drawn in FIG.541A with an open axle slot; the "
                                                   "RH snail cam sits on it (so the RH cam face = inner_lat + arm_w + this); "
                                                   "SHARED with the swingarm package (dr-review 2026-12-17)"),
    })
    # ------------------------------------------------------------------ axle, nut, snail adjusters
    P.update({
        "geom.rear_wheel.axle.thread_d": D(18.0, ["wheel.rear.axle_washer.id"],
                                           "ISO 7089 washer d1 19 -> M18 thread (washer 09160-19022 19x32x3.2, nut 08319-2118A '18')",
                                           note="axle nut M18: the 550A washer bore 19 is the ISO 7089 clearance for M18; "
                                                "Suzuki 08319-21 18A = nut M18 (size digits)"),
        "geom.rear_wheel.axle.head_hex": E(24.0, 3.0, "fiche", "axle head across flats (head on the LEFT: FIG.550A ref 7 is drawn with "
                                           "the snail adjuster cast on its head, entering from the sprocket side)"),
        "geom.rear_wheel.axle.head_len": E(12.0, 3.0, "EST", "axle hex head length"),
        "geom.rear_wheel.axle.thread_out": E(4.0, 2.0, "EST", "thread protruding beyond the nut"),
        "geom.rear_wheel.adjuster.r_min": E(30.0, 5.0, "photo", "snail cam smallest radius (dark plate round the nut)"),
        "geom.rear_wheel.adjuster.r_max": E(44.0, 5.0, "photo", "snail cam largest radius"),
        "geom.rear_wheel.adjuster.t": E(5.0, 2.0, "EST", "snail cam plate thickness"),
        "geom.rear_wheel.adjuster.steps": E(8, 2, "photo", "numbered steps on the cam edge", unit="count"),
        "geom.rear_wheel.adjuster.stop_angle_deg": E(15.8, 5.0, "photo", "direction (deg from +X toward +Y, rest pose) from the axle "
                                                    "to the swingarm stopper pin (541A ref 4, STOPPER 10X17) that the cam bears "
                                                    "against: pin head read at (+32.8, -9.3) px from the RH axle-nut centre "
                                                    "(492.3, 1100.4) px -> +15.8 deg, 37 mm (on the arm line, which reads 13.4 deg "
                                                    "in the same image; the cam reacts the chain pull, so the stopper is AHEAD of "
                                                    "the axle). Replaces -160 +-30 (EST, behind the axle) - dr-review 2026-12-17. "
                                                    "SHARED: the swingarm package places the pin at r(mid step) + 5 on this ray",
                                                    unit="deg"),
    })
    # ------------------------------------------------------------------ tyre / tube
    P.update({
        "geom.rear_wheel.tyre.knob_h": E(11.0, 2.0, "EST", "tread (knob) depth, TW42"),
        "geom.rear_wheel.tyre.wall_t": E(5.0, 2.0, "EST", "carcass wall thickness"),
        "geom.rear_wheel.tyre.pattern": E({
            "name": "trail block (Bridgestone TW42-like)", "pitches": 42,
            "blocks": [[0.0, 24.0, 22.0, 0.0, 0.0], [0.42, 22.0, 18.0, 18.0, 0.5], [-0.42, 22.0, 18.0, -18.0, 0.5],
                       [0.84, 17.0, 24.0, 0.0, 0.0], [-0.84, 17.0, 24.0, 0.0, 0.0],
                       [0.80, 14.0, 17.0, 0.0, 0.5], [-0.80, 14.0, 17.0, 0.0, 0.5]]},
            3.0, "photo", "tread block layout, VISUAL ONLY (block lat/size in mm, angles deg)", unit="pattern"),
        "geom.rear_wheel.tube.wall_t": E(2.0, 1.0, "EST", "inner tube wall (hidden part)"),
    })
    # ------------------------------------------------------------------ disc (visual drilling)
    P.update({
        "geom.brake.rear.disc.rows": E([[24, 110.0, 5.0, 7.5], [12, 84.0, 13.0, 15.0]], 4.0, "photo",
                                       "drilling: [count, radius, hole d, phase deg] rows, VISUAL ONLY", unit="pattern"),
        "geom.brake.rear.disc.bolt_phase_deg": E(42.0, 6.0, "photo", "disc bolt angles 42 + k x 90 deg (bolt read at px (460, 1040))",
                                                 unit="deg"),
    })
    # ------------------------------------------------------------------ caliper (555A, single piston, floating, bracket on the axle)
    P.update({
        "geom.brake.rear.caliper.angle_deg": E(62.0, 8.0, "photo", "pad centre angle in the wheel plane (deg from +X toward +Y). The body "
                                               "centre px (569, 995) gave 54 deg, but at 54 the modelled housing dips 7.8 mm into the "
                                               "arm top line (swingarm.beam_height) while the CGI side view shows the caliper and its "
                                               "union ~15-20 mm clear above the arm; 62 (edge of the 54 +/- 8 band) restores ~3 mm. "
                                               "Re-measure from a true side photo (see rear_wheel_build checks caliper_over_swingarm_mm)",
                                               unit="deg"),
        "geom.brake.rear.caliper.pad_margin": E(2.0, 1.5, "EST", "pad outer edge inside the disc OD"),
        "geom.brake.rear.caliper.backing_t": E(3.0, 0.5, "EST", "pad backing plate thickness (part of the pad thickness)"),
        "geom.brake.rear.caliper.piston_len": E(18.0, 4.0, "EST", "piston length"),
        "geom.brake.rear.caliper.wall": E(5.0, 1.5, "EST", "body wall around the bore"),
        "geom.brake.rear.caliper.bridge_gap": E(2.0, 1.5, "EST", "bridge inner face outside the disc OD"),
        "geom.brake.rear.caliper.bridge_t": E(9.0, 3.0, "EST", "bridge radial thickness"),
        "geom.brake.rear.caliper.body_len": E(74.0, 10.0, "photo", "caliper body tangential length (excl. pin ears)"),
        "geom.brake.rear.caliper.finger_t": E(8.0, 2.0, "EST", "reaction-side (finger) thickness"),
        "geom.brake.rear.caliper.pin_r": E(4.5, 1.0, "EST", "slide pin (555A ref 8) / slide bolt (ref 6) radius"),
        "geom.brake.rear.caliper.ear_t": E(9.0, 2.0, "EST", "caliper pin ear thickness along the axle"),
        "geom.brake.rear.caliper.bleeder_d": E(7.0, 1.0, "EST", "bleeder screw thread"),
        "geom.brake.rear.bracket.t": E(10.0, 3.0, "EST", "caliper bracket (555A ref 9) plate thickness = axle-ring width"),
        "geom.brake.rear.bracket.ring_r": E(30.0, 6.0, "photo", "bracket axle-ring outer radius (light ring behind the snail cam)"),
        "geom.brake.rear.bracket.arm_w": E(18.0, 4.0, "EST", "bracket arm width"),
        "geom.brake.rear.bracket.stop_angle_deg": E(12.0, 15.0, "EST", "torque tab direction (deg): forward along the swingarm arm "
                                                    "inner face", unit="deg"),
        "geom.brake.rear.bracket.stop_len": E(55.0, 15.0, "EST", "torque tab length from the axle"),
    })
    # ------------------------------------------------------------------ master cylinder (558A): on the frame, below the swingarm pivot
    P.update({
        # 2026-12-17 (dr-chassis-fixes): MC, clevis and screws re-read on the 019 / gy8 side CGIs (gamma-lifted 4-5x
        # zooms, 10 px grid).  Axle-registered WITHOUT the pinhole correction, i.e. in the same convention as the
        # frame hard points the MC hangs on (geom.footrest.bracket_bolts, _geom_frame.json): the MC is carried by the
        # black RH footrest-bracket extension (415A-1), so its offsets to the bracket bolts are what must be right.
        # The pinhole model (refs/dr650se_chassis_keypoints.json 'perspective') would move the whole group by about
        # (+5, +11) mm (z ~0.14 m); listed as an open item in the frame meta.
        # z: the MC ear (rear_caliper.pedal_master_cylinder, inner face = body axis - r) sits flat on the bracket's
        # MC pad, whose outer face is the bracket arm's outer face (frame layout z_eye_out = z_out 111.25 + bush
        # 19 = 130.25): axis z = 130.25 + body_d / 2.  The old z 118 put the body 7 mm and the screws 14 mm into
        # the swingarm arm (outer face z 111-114 within 160 mm of the pivot).
        "geom.brake.rear.mc.top": E([417.3, 470.5, 143.25], [15.0, 15.0, 4.0], "photo", "outlet (top) end of the inclined silver MC "
                                    "body: px (884, 955); z = footrest-bracket MC pad outer face 130.25 (frame layout "
                                    "z_eye_out) + body radius 13"),
        "geom.brake.rear.mc.bottom": E([462.3, 388.3, 143.25], [15.0, 15.0, 4.0], "photo", "pushrod (bottom) end of the MC body: "
                                       "px (925, 1030); z as mc.top"),
        "geom.brake.rear.mc.clevis": E([488.6, 330.3, 143.25], [10.0, 10.0, 4.0], "photo", "yoke pin (pedal rod-arm eye): px (949, "
                                       "1083) = centre of the silver yoke eye on the 019 CGI; the model puts the pin on the "
                                       "body axis at this point's axial station (4.8 mm off the axis in the image)"),
        "geom.brake.rear.mc.body_d": E(26.0, 4.0, "EST", "MC body OD (bore 12.7 + walls)"),
        "geom.brake.rear.mc.flange_w": E(38.0, 6.0, "fiche", "mounting flange width (two 6x16 screws, 558A ref 10)"),
        "geom.brake.rear.mc.screw_pitch": E(49.4, 4.0, "photo", "distance between the two mounting screws along the body axis: "
                                            "socket centroids px (908.5, 969.5) and (933, 1007.5) (dark hex sockets, 019 + gy8 "
                                            "CGIs) = 45.2 px = 49.5 mm, 49.4 along the axis (the earlier 43 read the washer "
                                            "rims)"),
        "geom.brake.rear.mc.screw_from_top": E(26.8, 4.0, "photo", "upper mounting screw below the outlet end, along the axis "
                                               "(socket px (908.5, 969.5))"),
        "geom.brake.rear.mc.screw_off": E(18.0, 4.0, "photo", "screws ahead of the body axis: 15.9 / 19.5 mm read (the screw "
                                          "line is 4 deg off the body axis); 18 keeps the heads outside the 13 mm body radius"),
        "geom.brake.rear.reservoir.centre": E([418.2, 623.8, 105.0], [25.0, 25.0, 6.0], "photo", "reservoir (558A ref 14) behind the "
                                              "right frame cover: coloured cap at px (885, 815); z: the mounting lug (bolt 18, "
                                              "lug faces centre z -3 / +3, rear_caliper.reservoir) bolts to a tab welded on the "
                                              "RH seat stay whose outer face is flush with the stay's outer surface (stay axis "
                                              "z 91.2 + r 11 = 102.2 at the lug, _geom_frame.json) -> centre z = 102 + 3"),
        "geom.brake.rear.reservoir.d": E(36.0, 6.0, "fiche", "reservoir body diameter"),
        "geom.brake.rear.reservoir.h": E(48.0, 8.0, "fiche", "reservoir body height (without cap)"),
        "geom.brake.rear.hose_guide.x": E([170.0, 330.0], 40.0, "photo", "hose guides (558A ref 25) along the right swingarm arm top, "
                                          "x from the axle (hose clip at px (560, 235) in the rear crop)"),
        "geom.brake.rear.banjo_head_af": E(14.0, 1.0, "EST", "union (banjo) bolt head across flats for M10"),
        "geom.brake.rear.banjo_head_h": E(8.0, 1.5, "EST", "union head height"),
    })
    # ------------------------------------------------------------------ derived: hub flange spoke circles from the sourced spoke lengths
    bead_r = 431.8 / 2.0
    R = bead_r - P["geom.rear_wheel.rim.depth"]["value"] + 2.0          # nipple seat radius (cad/lib wheel rim + lacing)
    n = 36
    out = {}
    for side, L, cross in (("l", 161.0, 2), ("r", 171.0, 1)):
        lat = abs(P[f"geom.rear_wheel.hub.flange_lat_{side}"]["value"])
        dz = lat - P["geom.rear_wheel.rim.hole_lat"]["value"]
        r0 = flange_r(L, R, dz, cross, n)
        # tolerance: worst case over the estimated inputs (rim depth +-3, flange lat +-8, hole lat +-2, length read +-3)
        dev = 0.0
        for dR in (-3, 3):
            for ddz in (-10, 10):
                for dL in (-3, 3):
                    dev = max(dev, abs(flange_r(L + dL, R + dR, dz + ddz, cross, n) - r0))
        out[side] = (round(2 * r0, 1), round(2 * dev + 0.05, 1), L, cross, dz)
    for side, (pcd, tol, L, cross, dz) in out.items():
        P[f"geom.rear_wheel.hub.flange_pcd_{side}"] = D(
            pcd, ["wheel.rear.spoke.length", "wheel.rear.rim.bead_seat_dia", "geom.rear_wheel.rim.depth",
                  f"geom.rear_wheel.hub.flange_lat_{side}", "geom.rear_wheel.rim.hole_lat", f"geom.rear_wheel.spoke.cross_{side}",
                  "wheel.rear.spokes"],
            "2 r, r = smaller root of L^2 = R^2 + r^2 - 2 R r cos(cross x 720/n) + dz^2; R = bead_r - rim.depth + 2 (nipple seat), "
            "dz = flange lat - rim hole lat",
            tol=tol, note=f"{side.upper()}: spoke {L:g} mm (Cross-Center 50-0235), {cross}-cross, dz {dz:g}: tol = worst case over "
                          "rim depth +-3, flange lat +-10, spoke length read +-3")
    return P, out


def write():
    P, flanges = params()
    out = {
        "meta": {
            "bike": BIKE, "assembly": "rear_wheel (geometry inputs for cad/dr650se/rear_wheel.py)",
            "generated": "2026-12-16 by tools/asset-pipeline/params/geom_rear_wheel.py (task dr-rear_wheel)",
            "units": "mm unless stated; app frame (+X fwd, +Y up, +Z rider right); lateral values relative to the rim centre-plane",
            "rule": "every value estimated (tol mandatory) or derived (formula + inputs); none overrides a sourced key",
            "shared": ["geom.rear_wheel.swingarm.inner_lat", "geom.rear_wheel.swingarm.arm_w", "geom.rear_wheel.swingarm.axle_plate_t",
                       "geom.rear_wheel.adjuster.r_min", "geom.rear_wheel.adjuster.r_max", "geom.rear_wheel.adjuster.steps",
                       "geom.rear_wheel.adjuster.stop_angle_deg", "geom.brake.rear.bracket.stop_angle_deg"],
            "conflicts": [{
                "keys": ["geom.rear_wheel.spoke.cross_l", "geom.rear_wheel.spoke.cross_r"],
                "issue": "no lacing figure: the 161 / 171 mm spoke lengths (aftermarket-spec) exclude 3-cross; the side view "
                         "suggests 2-cross on the cush (left) side and 1-cross on the right. A uniform 2-cross gives a right "
                         "flange PCD ~129 instead of ~95.",
                "chosen": "2 / 1 (photo), flange PCDs derived from the spoke lengths", "owner": "dr-rear_wheel"}],
        },
        "params": P,
    }
    for k, r in P.items():
        assert r["tag"] in ("estimated", "derived"), k
        assert r["tag"] != "estimated" or r.get("tol") is not None, k
    path = os.path.join(HERE, BIKE, "_geom_rear_wheel.json")
    with open(path, "w") as f:
        json.dump(out, f, indent=1)
    print(f"{path}: {len(P)} records ({sum(r['tag'] == 'estimated' for r in P.values())} estimated); flange PCDs {flanges}")


if __name__ == "__main__":
    write()
