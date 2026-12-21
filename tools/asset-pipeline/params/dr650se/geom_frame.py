"""Generate params/dr650se/_geom_frame.json: the fitted frame skeleton of the DR650SE
(MODELING-PLAN 5.2 step 6; task dr-frame, 2026-12-16).

    python3 tools/asset-pipeline/params/dr650se/geom_frame.py

Rules (DATA-MODEL 4.6): every record is `estimated` (tol mandatory) or `derived` (formula + inputs).
No record overrides a sourced key of frame.json / chassis.json; where the fit disagrees with an
estimated key of those tables beyond its tol the conflict is listed in meta.conflicts.

Sources of the fit
  CGI  research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png (2400 x 1500, right side),
       scales.json: rear axle px (503.0, 1088.4), front axle px (1863.0, 1066.7), 1.0954 mm/px.
       px -> app: the similarity that puts the two axle pixels on chassis.rear_axle / chassis.front_axle
       (the same transform blender/refs.py builds; rotation 0.06 deg, i.e. < 1 px over the bike).
       Edges were read on the alpha channel (silhouette) or by eye on 2.5-3.2x zooms with a 10 px grid
       (crop helper: scratch crop.py); +-2-4 px reading error unless noted.
  401A M1 2021 FIG.401A FRAME exploded view (topology: single down tube, twin cradle rails, backbone,
       rear main members with pivot plates, seat rails + stays, engine-mount plates).
  SM   SM 3-6 engine mounting (bolt lengths), service-data / catalogue sizes.
"""
import cmath
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "_geom_frame.json")
CGI = "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png"

# ---------------------------------------------------------------- px -> app similarity
RA_PX, FA_PX = (503.0, 1088.4), (1863.0, 1066.7)          # scales.json (circle fits)


def _chassis():
    d = json.load(open(os.path.join(HERE, "chassis.json")))["params"]
    return d["chassis.rear_axle"]["value"], d["chassis.front_axle"]["value"]


RA, FA = _chassis()
_w = lambda p: complex(p[0], -p[1])                         # noqa: E731
_A = (complex(FA[0], FA[1]) - complex(RA[0], RA[1])) / (_w(FA_PX) - _w(RA_PX))
_B = complex(RA[0], RA[1]) - _A * _w(RA_PX)
MM_PER_PX = abs(_A) * 1000.0


def px(u, v):
    z = _A * _w((u, v)) + _B
    return round(z.real, 4), round(z.imag, 4)


def P(u, v, z=0.0):
    x, y = px(u, v)
    return [x, y, z]


# ---------------------------------------------------------------- records
R = {}


def est(key, value, unit, tol, note, src="CGI", px_=None, **kw):
    s = {"doc": {"CGI": "CGI-2027-GY8-R", "401A": "SUZ-PC-M1-E24 FIG.401A", "415A": "SUZ-PC-M1-E24 FIG.415A",
                 "407A": "SUZ-PC-M1-E24 FIG.407A", "SM": "SM96-09", "fit": "derived"}.get(src, src), "note": note}
    if src == "CGI":
        s["url"] = CGI
    if px_ is not None:
        s["px"] = px_
    R[key] = {"value": value, "unit": unit, "tag": "estimated", "tol": tol, "source": s, "verified": False, **kw}


def der(key, value, unit, formula, inputs, tol=None, note=None):
    rec = {"value": value, "unit": unit, "tag": "derived" if tol is None else "estimated",
           "formula": formula, "inputs": inputs, "source": {"doc": "derived", "note": note or formula}, "verified": False}
    if tol is not None:
        rec["tol"] = tol
    R[key] = rec


# --- cradle rails: outer (front / bottom) edge of the RIGHT rail on the CGI silhouette is one circular
#     arc, tangent to a vertical line and to the bottom line (least-squares fit, residual <= 1.5 px)
arc_px = [(1373, 970), (1364, 1000), (1352, 1030), (1339, 1050), (1319, 1070), (1289, 1090), (1260, 1104),
          (1220, 1123), (1180, 1132)]
pts = [px(u, v) for u, v in arc_px]


YB_CGI = px(1150, 1132.5)[1]   # rail bottom edge, alpha 50 % between v 1132/1133 for u 1100-1180


def fit_arc(pts):
    """circle tangent to the measured rail bottom line y = YB_CGI and to a vertical line x = xv (the rails' front
    edge, hidden behind the header pipe above v 970): centre (xv - R, YB_CGI + R); least squares over (xv, R)
    (Gauss-Newton, numeric Jacobian). A free 3-parameter circle gives R 0.235 / 4.6 px max residual and is not
    tangent to the measured bottom, i.e. the bend is not a single circle - the tangent form is kept."""
    def res(p):
        xv, R_ = p
        c = (xv - R_, YB_CGI + R_)
        return [math.hypot(x - c[0], y - c[1]) - R_ for x, y in pts]

    p = [0.97, 0.27]
    for _ in range(80):
        r0 = res(p)
        J = []
        for k in range(2):
            q = p[:]
            q[k] += 1e-6
            J.append([(a - b) / 1e-6 for a, b in zip(res(q), r0)])
        a, b, d = (sum(J[0][n] ** 2 for n in range(len(r0))), sum(J[0][n] * J[1][n] for n in range(len(r0))),
                   sum(J[1][n] ** 2 for n in range(len(r0))))
        g0, g1 = sum(J[0][n] * r0[n] for n in range(len(r0))), sum(J[1][n] * r0[n] for n in range(len(r0)))
        D = a * d - b * b
        p = [p[0] - (d * g0 - b * g1) / D, p[1] - (a * g1 - b * g0) / D]
    xv, R_ = p
    rr = [abs(v) / (MM_PER_PX / 1000.0) for v in res(p)]
    return xv - R_, YB_CGI + R_, R_, max(rr), xv, YB_CGI, rr


cx, cy, Rarc, res_px, xv_fit, yb_fit, res_all = fit_arc(pts)
est("geom.frame.cradle.outer_arc", {"centre": [round(cx, 4), round(cy, 4)], "radius": round(Rarc, 4)}, "m", 0.004,
    f"right cradle rail, outer (front/bottom) silhouette edge = vertical line + circular arc + horizontal line; "
    f"LSQ circle tangent to both lines (unknowns x_vertical {xv_fit:.4f}, y_bottom {yb_fit:.4f}, R) fit to "
    f"{len(arc_px)} alpha-edge pixels, max residual {res_px:.2f} px; tol ~ 4 px", px_=arc_px)
# bottom of the cradle rail. CGI: rail bottom v 1131-1133 for u 1080-1190 (alpha > 128); axle-registered that is
# y 0.2739; against the CGI's own ground (tyre contact shoulder v 1380-1386) 0.272-0.278. SM ground clearance 265
# (vehicle.ground_clearance, oem-manual) wins: the CGI is unladen-render geometry with 4-5 mm taller tyres/sag.
est("geom.frame.cradle.bottom_y", 0.268, "m", 0.006,
    "cradle-rail bottom (lowest frame point) height: compromise between SM 265 (vehicle.ground_clearance) and the "
    "CGI 0.274 (axle-registered, rail bottom v 1131-1133 at u 1080-1190); +3 mm vs SM (plan G5 +-5), "
    "-6 mm (5.5 px) vs the CGI - reported as an overlay residual", px_=[[1080, 1131], [1190, 1131]])
# --- frame lower outer width from the 235 mm engine through-bolts (plan FR1)
der("geom.frame.lower_outer_width", 222.5, "mm",
    "235 (bolt) - 8.0 (M10 nut m, std_parts jis_b1189) - 4.5 (protrusion 3.6 p, inside FR1 [1.5 p, 4 p])",
    ["frame.engine_mount.bolt_lengths", "frame.lower_mount.outer_width"], tol=5.0,
    note="FR1-consistent grip; frame.lower_mount.outer_width 218 +-5 (estimated) -> 222.5 is inside its tol")

# --- tube / member sizes (undocumented: fitted, INDEX 10.4)
est("geom.frame.head_tube.od", 60.0, "mm", 4.0,
    "steering bearings 30x52x16 (service-data H-4 STEERING STEM 09265-30014) -> bore 52; + ~4 mm wall",
    src="fit")
est("geom.frame.spar.w", 32.0, "mm", 6.0,
    "rear main member (pressed box, VIN label) lateral width: hidden in the side view; 401A drawing proportion "
    "vs the 45 mm backbone", src="401A")
est("geom.frame.spar.h", 38.0, "mm", 4.0,
    "rear main member side-view depth: CGI box member (VIN label) between its rear / front edges, read on a 4x "
    "zoom with a 10 px grid (2026-12-17): u 1056/1092 at v 700, 1039/1076 at v 750, 1025/1060 at v 800 -> 36 px "
    "horizontal, 34.4 px normal to the 17.4 deg centre line = 37.7 mm (an earlier 60-66 px reading included the "
    "pivot-plate flare below the weld seam at v ~815)", px_=[[1056, 700], [1092, 700], [1039, 750], [1076, 750],
                                                          [1025, 800], [1060, 800]])
est("geom.frame.seat_rail.od", 22.0, "mm", 4.0, "seat-rail tube under the rear carrier (CGI rail visible u 330-520, "
    "partly hidden by the carrier and seat): 401A proportion vs the 45 mm backbone", src="401A")
est("geom.frame.seat_stay.od", 22.0, "mm", 4.0, "same family as the seat rails (401A drawing proportion)", src="401A")
est("geom.frame.cross_tube.od", 25.0, "mm", 5.0, "cross members (shock mount, front engine mount, lever mount, "
    "seat junction) - hidden; 401A proportion", src="401A")
est("geom.frame.gusset.t", 3.0, "mm", 1.0, "pressed gusset sheet (head stock, junctions) - typical steel frame",
    src="401A")
est("geom.frame.tab.t", 5.0, "mm", 1.5, "welded mounting tabs (clevis ears, engine-mount tabs)", src="401A")

# --- centre-line hard points
est("geom.frame.downtube.top", [1.072, 0.975, 0.0], "m", 0.02,
    "down tube axis enters the head tube 25 mm above chassis.head_tube.bottom (401A: down tube on the lower head "
    "tube, gusset above)", src="401A")
est("geom.frame.downtube.split", [0.990, 0.760, 0.0], "m", 0.03,
    "down tube -> twin cradle rails (Y junction); hidden behind the oil cooler. Down-tube front edge seen in the "
    "dark gap above the cooler (CGI px ~1440-1480, 640-700) and the rails' vertical front edge x 0.970",
    px_=[[1460, 670]])
der("geom.frame.cradle.vertical_x", round(cx + Rarc, 4), "m", "outer_arc.centre.x + radius (vertical tangent of the "
    "outer edge)", ["geom.frame.cradle.outer_arc"], tol=0.004)
est("geom.frame.cradle.full_width_y", 0.620, "m", 0.03,
    "rails reach their full lateral spacing (outer faces = lower_outer_width) here, above the visible arc; "
    "the front engine bolt (CGI px 1385,905) already sits between parallel members", src="fit")
est("geom.frame.cradle.rear_bend_x", 0.545, "m", 0.01,
    "rear end of the straight bottom run: both footrest-bracket bolts (CGI px 1012,1122 / 1052,1122) thread into "
    "the straight rail", px_=[[1012, 1122], [1052, 1122]])
est("geom.frame.cradle.rear_end", [0.510, 0.335, 0.0], "m", 0.015,
    "rail end inside the pivot-plate foot (rear-lower corner of the pivot plate)", src="fit")
est("geom.frame.backbone.front", [1.037, 1.034, 0.0], "m", 0.02,
    "backbone axis meets the head-tube axis 27 mm below chassis.head_tube.top (401A: backbone on the upper head "
    "tube); hidden under the tank", src="401A")
_sa, _sb = px(1074, 700), px(1042.5, 800)                   # spar centre line (mid of the edge readings)
_sk = (_sa[0] - _sb[0]) / (_sa[1] - _sb[1])
_spar_x = lambda y: round(_sb[0] + _sk * (y - _sb[1]), 4)   # noqa: E731
est("geom.frame.backbone.rear", [_spar_x(0.8408), 0.8408, 0.0], "m", 0.03,
    "backbone end at the rear junction (spar tops + seat rails), hidden under the tank/seat: the CGI spar centre "
    "line (geom.frame.spar.h readings) extended to the seat-rail level y 0.841 (v 617)",
    px_=[[1074, 700], [1042.5, 800]])
est("geom.frame.spar.top", [_spar_x(0.8408), 0.8408, 0.075], "m", 0.02,
    "rear main member (each side), top: CGI centre line through px (1074,700) and (1042.5,800) (mid points of "
    "the edge readings) extended to the junction; z = seat-rail spacing (hidden)", px_=[[1074, 700], [1042.5, 800]])
est("geom.frame.spar.bottom", P(1036.0, 820, 0.0955), "m", 0.01,
    "rear main member ends at the weld seam to the pivot plate (v ~815-820): same CGI centre line at v 820; "
    "z = outer face at the frame lower width (0.11125) - w/2", px_=[[1074, 700], [1042.5, 800]])
# pivot plate outline in the side view (polygon, app x/y m), CGI edges read on 4x zooms with a 10 px grid
# (2026-12-17, refs/dr650se_frame_keypoints.json): weld seam to the spar at v ~815; rear edge 990/958/951 at
# v 840/920/950, ~958 below the pivot; front edge 1037/1020/1017 at v 840/920/950; below v ~1000 the plate
# steps forward under PLATE,ENG MTG,REAR RH (black) and the stop-switch bracket (dark, partly hidden) to carry the
# rear-lower engine bolt (frame.engine_mount.rear_lower); foot merging with the rail at v ~1120.  The rear-lower
# corner (962, 1085) sits behind the rear brake master-cylinder clevis in the CGI (edge hidden): read as 958, set
# 4 px forward so the clevis (rear_wheel package, geom.brake.rear.mc.clevis) clears the plate (FR3, 2026-12-17).
plate_px = [(1003, 815), (1053, 809), (1046, 830), (1037, 840), (1020, 920), (1019, 1000), (1046, 1004),
            (1050, 1100), (1035, 1118), (975, 1124), (962, 1085), (951, 950), (958, 920), (990, 840)]
est("geom.frame.pivot_plate.outline", [list(px(u, v)) for u, v in plate_px], "m", 0.006,
    "pivot plate (each side) side-view outline (polygon): CGI edges as listed in the generator comment; the "
    "lower-front step (u 1019-1050, v 1000-1118) is hidden behind dark parts in the CGI (+-10 px)",
    px_=plate_px)
est("geom.frame.pivot_plate.wide_zone_r", 45.0, "mm", 10.0,
    "the pivot plates sit outboard of the swingarm (inner face geom.frame.pivot_plate.inner_z) within this radius "
    "of the pivot and behind it (swingarm housing OD 44 + dust cover 46 + arm height); elsewhere they step in to "
    "the engine-mount width (frame lower outer width) - a pressed joggle", src="fit")
est("geom.frame.pivot_plate.t", 8.5, "mm", 2.0,
    "pressed pivot plate thickness (same family as geom.linkage.frame_plate_t 8.5 of the swingarm package)",
    src="401A")
est("geom.frame.pivot_plug.od", 46.0, "mm", 4.0, "PLUG,FRAME PIVOT RH/LH (401A refs 31/32) = the round cap seen "
    "at the pivot: CGI circle u 971-1013 (42 px)", px_=[[971, 982], [1013, 982]])
est("geom.frame.pivot_plug.depth", 21.0, "mm", 4.0, "cap depth: covers the pivot-shaft nut (washer 3 + nut 13) "
    "+ the shaft's thread protrusion (2, swingarm package) + 1 clearance + 2 wall beyond the boss face", src="fit")
est("geom.frame.pivot_boss.od", 40.0, "mm", 5.0, "frame pivot boss under the cap (cap skirt over it)", src="fit")
est("geom.frame.head_tube.bottom_t", -48.0, "mm", 10.0,
    "head-tube lower end along the steering axis, from chassis.head.bottom: lower-bracket top face read by the "
    "fork package on the CGI (geom.triple_clamp.lower.top_t: px (1552.5, 562.5), y 901.6 on the fork axis) "
    "projected onto the steering axis = -54.5 mm, + 6 mm dust seal / race lip; frame.head_tube.bottom "
    "(+15 mm, +-30) would put the tube inside the lower bracket", src="fit")
est("geom.frame.seat_rail.front", [round(_spar_x(0.8408) - 0.003, 4), 0.830, 0.075], "m", 0.02,
    "seat rail (each side) at the junction; y from the seat: chassis rider.seat_low_point 0.885 minus ~42 mm "
    "seat base+foam at x 0.507", src="fit")
# 2026-12-17 (dr-chassis-fixes): lowered 7 mm at the rear end.  The only visible rail witnesses, the two grab-handle
# bolts (refs/dr650se_chassis_keypoints.json seatRails, pinhole-corrected), sit 7.3 / 11.5 px below the model rail
# centre (G7 -7.96 / -12.55 mm); with the rail pivoting about seat_rail.front they ask for -8..-11 mm at the rear
# end.  7 mm (-> about -3.3 / -6.5 mm) because the rear bolt's identification is uncertain and at -10 the rail's
# underside comes within 2.5 mm of the (CGI-read) seat stay line at the rear bolt, where the side-view rail no
# longer separates from the stay.  The CGI band v 545-560 first read as the rail is the carrier / grab-bar
# bracket above it.
_srr = P(318, 552, 0.075)
_srr = [_srr[0], round(_srr[1] - 0.007, 4), 0.075]
est("geom.frame.seat_rail.rear", _srr, "m", 0.01,
    "seat rail rear end: ends at the turn signal (u ~318); y = CGI band v 552 (u 330-520) - 7 mm, fitted to the "
    "grab-handle bolt witnesses (refs/dr650se_chassis_keypoints.json seatRails, pinhole-corrected)",
    px_=[[318, 552], [400, 552], [570, 589], [413.1, 578.1]])
# lower seat stay: CGI segment seen behind the RH silver bracket (dark tube, ~(820,825)-(900,870)) and the muffler
# bracket bolt on it (441,604) -> line v = 825 + 0.583 (u - 820); it meets the pivot plate's rear edge at
# ~(963,908) and the seat rail ~40 mm ahead of the rail's rear end (401A: stays join the rails near the tail)
_st = lambda u: (u, 825.0 + (604.0 - 825.0) / (441.0 - 820.0) * (u - 820.0))   # noqa: E731
est("geom.frame.seat_stay.front", [*px(*_st(972.0)), 0.0935], "m", 0.015,
    "lower seat stay (each side) sinks into the pivot plate top-rear: CGI stay line (dark tube segment "
    "u 820-900 + muffler-bracket bolt at (441,604)) at u 972, 10 px inside the plate's rear edge; z on the "
    "plate's inner face (narrow zone)", px_=[[820, 825], [900, 870], [441, 604]])
# the stay ends where its CGI line meets the seat-rail centre line (seat_rail.front -> seat_rail.rear); was the
# line at u 360 (rail level before the rail was lowered 10 mm)
_sa, _sb2 = px(*_st(972.0)), px(*_st(360.0))
_ra, _rb = R["geom.frame.seat_rail.front"]["value"], R["geom.frame.seat_rail.rear"]["value"]


def _isect(p1, p2, p3, p4):
    d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0])
    t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d
    return round(p1[0] + t * (p2[0] - p1[0]), 4), round(p1[1] + t * (p2[1] - p1[1]), 4)


est("geom.frame.seat_stay.rear", [*_isect(_sa, _sb2, _ra, _rb), 0.075], "m", 0.03,
    "lower seat stay joins the seat rail: CGI stay line (hidden under the rear fender / carrier) meets the seat-"
    "rail centre line (geom.frame.seat_rail.front -> .rear); 401A: near the rail's rear end", px_=[[441, 604]])
est("geom.frame.rail.od", 25.0, "mm", 2.5,
    "cradle-rail OD: CGI black rail band 22-23 px tall under the sump (v 1109-1131 at u 1080-1200) and "
    "20-22 px across the front bend (5x/4x zooms, 2026-12-17); overrides frame.tube.cradle_od 28 +-5 "
    "(estimated, no source) inside its tol", px_=[[1150, 1109], [1150, 1131]])
est("geom.frame.shock_mount.cross", [round(_spar_x(0.800) - (19.0 / math.cos(math.atan(_sk)) + 12.5 - 4.0) / 1000.0, 4),
                                     0.800, 0.0], "m", 0.01,
    "cross member between the rear main members carrying the shock clevis just above frame.shock_upper_mount: "
    "welded to the spars' rear faces (spar centre line at y 0.800 - h/2 / cos(17.4 deg) - tube r + 4 mm "
    "embedment)", src="fit")
est("geom.frame.head_mount.frame_boss", [0.805, 0.848, 0.0], "m", 0.02,
    "upper (head-hanger) plates' frame bolt: boss under the backbone (401A plates 41991 hang from the "
    "backbone)", src="401A")
est("geom.frame.front_mount.cross", [0.952, 0.578, 0.0], "m", 0.015,
    "cross tube between the cradle rails carrying the front engine-mount tabs (no dimension in 401A; hidden behind "
    "the header's rising leg in the side CGI, u ~1377 v ~836). Was the fit (0.957, 0.600): the header (OD 38.1) "
    "leaves the exhaust port (engine package, (941.9, 629.4) along the 16 deg port axis) straight over it and its "
    "underside at x 0.957 is y ~0.606, so the tube top (OD 25) must sit at y <= 0.591 for the MODELING-PLAN X1 15 mm "
    "-> centre lowered 22 mm to 0.578, and 5 mm rearward to 0.952 so the joggled front plates (hull of the plate "
    "bolts + engine bolt, r 12) clear it (dr-m2-fixes 2026-12-17)",
    src="CLR")
est("geom.frame.front_mount.frame_bolts", [[0.981, 0.580], [0.976, 0.556]], "m", 0.015,
    "two 8x100 bolts (401A ref 4) through the front plates and frame tabs, above the engine bolt (401A shows the "
    "order, not the heights). Upper bolt lowered 10 mm inside its tol (was 0.590, dr-m2-fixes 2026-12-17): its "
    "boss (OD 18) top then sits >= 15 mm under the header leaving the port (X1)", src="401A")
est("geom.frame.front_mount.engine_bolt", P(1385, 905), "m", 0.006,
    "front engine bolt (SM 3-6 bolt 5, 10x130) = flange bolt head visible below the oil cooler",
    px_=[[1385, 905]])
est("geom.frame.front_lower.bolt", P(1268, 1082), "m", 0.006,
    "front-lower engine through-bolt (SM 3-6 bolt 3, 10x235): bolt head on the right rail at its arc",
    px_=[[1268, 1082]])
est("geom.frame.lever_mount.cross", [0.548, 0.296, 0.0], "m", 0.01,
    "lower cross tube between the rail rear ends carrying the cushion-lever clevis", src="fit")
est("geom.frame.rear_lower_plate.bolts", [[0.581, 0.360], [0.583, 0.399]], "m", 0.015,
    "two bolts 01550-0820A (401A ref 10) holding PLATE,ENG MTG,REAR RH to the narrow (front) part of the right "
    "pivot plate, above the rear-lower engine bolt", src="401A")
est("geom.frame.engine_plate.front_t", 6.0, "mm", 1.5, "PLATE,ENG MTG,FRONT thickness", src="401A")
est("geom.frame.engine_plate.upper_t", 4.5, "mm", 1.5, "PLATE,ENG MTG,UPPER thickness", src="401A")
est("geom.frame.engine_plate.rear_t", 4.5, "mm", 1.5, "PLATE,ENG MTG,REAR RH thickness", src="401A")
est("geom.frame.engine_spacer.od", 20.0, "mm", 3.0, "engine-mount spacers 11610-45410 (L65) / 11610-20C00 (L27) "
    "OD on the 10 mm bolts", src="fit")
est("geom.frame.thread_protrusion", 4.5, "mm", 1.0, "chosen thread protrusion beyond the nut on the engine "
    "through-bolts (3.6 p, inside plan FR1 [1.5 p, 4 p]); fixes the frame grip widths", src="fit")

# --- footrests (415A), stand (407A)
est("geom.footrest.bracket_bolts", [list(px(1012, 1122)), list(px(1052, 1122))], "m", 0.006,
    "front footrest bracket: two 10x50 bolts (415A ref 8) into the rail, bolt heads visible on the right",
    px_=[[1012, 1122], [1052, 1122]])
# 2026-12-17 (dr-chassis-fixes): the RH peg is DEPLOYED in the side CGIs, seen end-on: the knuckle between the
# bracket ears and the peg return spring (415A-7, coil on the pin, axis along x) at px (1010-1054, 1042-1078), coil
# centre (1032, 1058) on the 019 and gy8 side views (gamma 0.45, 5x zoom); the diagonal CGI shows the serrated peg
# deployed above the two bracket bolts with the stop-switch spring just behind it.  The earlier reading (936, 1039,
# "lower end of the folded peg") was the master-cylinder yoke / push rod.  The pin sits above the middle of the two
# bracket bolts (1012 / 1052, 1122), as on the 415A casting (bush bosses under the peg clevis).
est("geom.footrest.pivot", [*px(1032, 1058), 0.141], "m", 0.008,
    "footrest pivot pin (415A ref 5, along x): centre of the peg return-spring coil / knuckle seen end-on (peg "
    "deployed) on the 019 + gy8 side CGIs; axle-registered like geom.footrest.bracket_bolts (no pinhole "
    "correction, same convention as the bracket it sits on); z = bracket ear clevis (frame.py pin_z)",
    px_=[[1032, 1058]])
est("geom.footrest.peg_centre_y_drop", 16.0, "mm", 6.0,
    "deployed peg body centre below the pivot pin axis (pin at the peg's top-inner corner)", src="415A")
est("geom.footrest.peg.length", 110.0, "mm", 12.0, "serrated off-road peg 43550-03B00 (415A drawing proportion; "
    "the CGI shows it folded and foreshortened)", src="415A")
est("geom.footrest.peg.width", 48.0, "mm", 8.0, "peg width (x), 415A drawing proportion", src="415A")
est("geom.footrest.peg.height", 24.0, "mm", 5.0, "peg body height incl. teeth", src="415A")
est("geom.footrest.bush.boss_od", 31.0, "mm", 3.0, "bracket boss around the 25 mm OD rubber bush (415A ref 10)",
    src="415A")
est("geom.pillion.bracket_bolts", [list(px(805, 825)), list(px(836, 868))], "m", 0.008,
    "pillion bracket (415A ref 11/12) bolts 8x20 (ref 13), visible on the right", px_=[[805, 825], [836, 868]])
est("geom.pillion.pivot", [*px(775, 916), 0.115], "m", 0.015,
    "pillion peg pivot: lower end of the folded pillion peg in the CGI", px_=[[775, 916]])
est("geom.pillion.peg.length", 95.0, "mm", 12.0, "pillion peg 43560-32E00 (415A drawing proportion)", src="415A")
est("geom.stand.pivot", [0.700, 0.302, -0.138], "m", 0.03,
    "side-stand pivot (407A ref 4 bolt 10x30) on a bracket welded to the left rail ahead of the footrest "
    "bracket; not visible in the right-side CGI", src="407A")
est("geom.stand.foot_retracted", [0.430, 0.315, -0.160], "m", 0.03,
    "stand foot in the retracted (riding) position, along the left rail under the peg; y 0.345 -> 0.315 so the "
    "retracted leg passes under the left footpeg body and its bracket ears (FR3, 2026-12-17)", src="407A")
est("geom.stand.leg_od", 22.0, "mm", 4.0, "stand leg tube", src="407A")
# 2026-12-17: pedal boss (black ring with the shaft hole) at px (977, 1069) behind the peg; the pedal arm runs forward
# under the peg clevis to the serrated pad at px (1142-1168, 1055-1067) (019 side CGI, gamma-lifted 5x zooms)
est("geom.pedal.pivot", [*px(977, 1069), 0.131], "m", 0.008,
    "brake-pedal pivot shaft (407A ref 6, washer 15.5x24 -> shaft 15) on the RH footrest bracket's rear lobe: pedal "
    "boss px (977, 1069) on the 019 / gy8 side CGIs, behind the peg; rear arm to the MC yoke (geom.brake.rear.mc."
    "clevis), front arm forward under the peg clevis", px_=[[977, 1069]])
est("geom.pedal.tip", [px(1155, 1061)[0], 0.352, 0.170], "m", 0.02,
    "pedal pad centre: x from the serrated pad px (1142-1168, 1055-1067) on the 019 side CGI; y is derived in "
    "frame.py from the peg top (controls.brake_pedal.top_below_peg); z ahead of / outboard of the peg body",
    px_=[[1155, 1061]])
est("geom.pedal.shaft_d", 15.0, "mm", 0.5, "from WASHER (15.5X24X2.3) 09160-15049 on the pedal shaft", src="407A")
est("geom.chain_roller.x", [0.580, 0.578], "m", 0.015,
    "two chain-control rollers (401A ref 15) on the left pivot plate: upper (above the top run) and lower (below "
    "the bottom run); y follows from the chain line (drive.* sprockets) + geom.chain_roller.gap. Lower roller "
    "0.560 -> 0.578 (inside tol) so it clears the lever-mount cross tube (geom.frame.lever_mount.cross, FR3)",
    src="401A")
est("geom.chain_roller.gap", 2.0, "mm", 2.0, "roller-to-chain clearance at rest", src="fit")
est("geom.chain.plate_h", 15.0, "mm", 1.0, "525 chain link-plate height (roller 10.16, ANSI 50 plate ~15)",
    src="fit")
est("geom.chain_roller.od", 30.0, "mm", 4.0, "roller OD (43911-13E00); runs on spacer 8.6x12.2x26.5", src="401A")
est("geom.battery_holder.wall", 2.5, "mm", 1.0, "HOLDER,BATTERY 41540-32E00 moulded wall (tray around the "
    "battery envelope battery.length/width/height at battery.position)", src="401A")
est("geom.battery_holder.lip", 45.0, "mm", 15.0, "tray wall height", src="401A")
est("geom.tool_holder", {"centre": [-0.090, 0.862, 0.060], "len": 0.150, "od": 0.040}, "m", 0.04,
    "HOLDER,TOOL 41550-32E00 + cap: tube under the rear seat rails (401A ref 20/21)", src="401A")
est("geom.stop_switch_bracket", [*px(1012, 1000), 0.1125], "m", 0.02,
    "BRACKET,STOP SWITCH: rear brake-light switch bracket on the RH pivot plate above the pedal; CGI: the switch "
    "spring hangs at u 1013-1020, v 1020-1045, switch body above it (screw at ~(1012,1000))", px_=[[1012, 1000]])

meta = {
    "bike": "dr650se",
    "assembly": "frame (fitted skeleton for cad/dr650se/frame.py)",
    "generated": "2026-12-16 by tools/asset-pipeline/params/dr650se/geom_frame.py (task dr-frame)",
    "units": "m for points, mm for sizes unless the record says otherwise; app frame (+X fwd, +Y up, +Z right)",
    "rule": "every value estimated (tol mandatory) or derived (formula + inputs); none overrides a sourced key",
    "pxToApp": {"rearAxlePx": RA_PX, "frontAxlePx": FA_PX, "mmPerPx": round(MM_PER_PX, 5),
                "rotationDeg": round(math.degrees(cmath.phase(_A)), 4),
                "note": "similarity putting the scales.json axle pixels on chassis.rear_axle / chassis.front_axle"},
    "conflicts": [
        {"keys": ["frame.engine_mount.front_lower", "geom.frame.front_lower.bolt"],
         "issue": "frame.json front_lower (0.95, 0.30) +-0.04 lies in front of / below the cradle rail fitted to "
                  "the CGI; a 10x235 through-bolt head is visible on the rail arc at px (1268,1082)",
         "chosen": "geom.frame.front_lower.bolt (CGI); frame.json value kept untouched for the engine package to "
                   "review"},
        {"keys": ["frame.engine_mount.front_upper", "geom.frame.front_mount.engine_bolt"],
         "issue": "frame.json (0.975, 0.50) vs the bolt seen below the oil cooler (0.966, 0.525): 27 mm, inside tol",
         "chosen": "CGI"},
        {"keys": ["frame.lowest_point", "vehicle.ground_clearance", "geom.frame.cradle.bottom_y"],
         "issue": "SM 265 (oem-manual) vs CGI 0.274 (axle-registered) / 0.272-0.278 (own ground line)",
         "chosen": "geom.frame.cradle.bottom_y = 0.268 (+3 mm vs SM, inside plan G5 +-5; -6 mm vs the CGI)"},
        {"keys": ["footrest.position_r", "rider.footpeg", "geom.footrest.pivot"],
         "issue": "footrest.position_r / rider.footpeg (0.489, 0.338) +-0.025 (brochure photo, 'peg seen end-on behind "
                  "the brake pedal') vs the CGI pin (0.5795, 0.3578): the side CGIs show the peg deployed end-on above "
                  "the two bracket bolts, 90 mm ahead of the brochure reading (outside its tol); the object read at "
                  "x 0.489 is the rear master-cylinder yoke on the pedal's rear arm (2026-12-17)",
         "chosen": "geom.footrest.pivot (CGI) for x / y, peg centre = pin - geom.footrest.peg_centre_y_drop; z from "
                   "footrest.position_r. chassis.json / frame.json values left untouched for the rider / ergonomics "
                   "owner to review"},
        {"keys": ["geom.frame.* (CGI-read hard points)", "refs/dr650se_chassis_keypoints.json perspective"],
         "issue": "the CGI is a perspective render (pinhole fit D 13.07 m, principal point (1320, 26) px): features at "
                  "z ~0.10-0.15 m near the axle line read ~(-3..-5, +8..+12) px off their centre-plane position. The "
                  "frame body, footrest / pedal / master-cylinder points were read axle-registered (no correction); "
                  "with it the lower frame would sit ~9-13 mm higher, and the cradle bottom ~0.283 (vs SM ground "
                  "clearance 265)",
         "chosen": "no global re-fit (would contradict vehicle.ground_clearance by ~18 mm); the bracket-mounted parts "
                   "use the same uncorrected convention as the bracket bolts so their mutual offsets stay CGI-true; "
                   "G7 key points are compared with the pinhole correction"},
        {"keys": ["frame.tube.cradle_od", "geom.frame.rail.od"],
         "issue": "frame.json 28 +-5 (estimated, no source) vs the CGI rail band 22-23 px (24-25 mm)",
         "chosen": "geom.frame.rail.od 25 +-2.5 (inside the frame.json tol)"},
        {"keys": ["frame.engine_mount.rear_upper", "refs/dr650se_frame_keypoints.json plate_front_920"],
         "issue": "frame.json rear_upper (0.58, 0.52) +-0.04 lies 10 px ahead of the CGI pivot-plate front edge; a "
                  "nut-like detail is visible at ~(1028-1035, 915-922) but not conclusively the mount",
         "chosen": "frame.json kept (engine package interface); the frame carries an engine-mount ear on the plate's "
                   "front edge (rear_upper_ear) - shows as a +17 px residual at plate_front_920"},
        {"keys": ["engine_exterior.json crankcase bottom", "geom.frame.cradle.bottom_y"],
         "issue": "engine_exterior crankcase bottom 0.273 is below the cradle-rail top (~0.296); in the CGI the "
                  "sump sits above/between the rails",
         "chosen": "frame follows the CGI; engine package to review"},
    ],
}
json.dump({"meta": meta, "params": R}, open(OUT, "w"), indent=1)
print("arc residuals px", [round(v, 1) for v in res_all])
print(f"{OUT}: {len(R)} records; arc centre ({cx:.4f}, {cy:.4f}) R {Rarc:.4f} max res {res_px:.2f} px; "
      f"mm/px {MM_PER_PX:.4f}")
