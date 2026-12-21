"""Generate params/dr650se/_geom_bodywork.json: fitted shape of the DR650SE bodywork (MODELING-PLAN 5.2 step 12; task
dr-bodywork, 2026-12-17): FIG.420A fuel tank (+ cap, molding, front cover, brackets, cushions), FIG.505A seat, FIG.445A
frame (side) covers, FIG.451A headlamp cover + front fender, FIG.474A rear fender (front / rear body, extension, mud
guard, plates).

    python3 tools/asset-pipeline/params/dr650se/geom_bodywork.py

Rules (DATA-MODEL 4.6): every record is `estimated` (tol mandatory) or `derived` (formula + inputs).  Nothing here
overrides a sourced key: fuel.tank_capacity (13.0 L, SM), vehicle.seat_height (885 mm, SM), vehicle.overall_width,
bodywork.* (MODELING-SHEET envelopes) stay the authorities; these records add the shape the sources do not print.
App frame, mm: +X forward, +Y up, +Z rider's right, rear axle x = 0, ground y = 0.

Sources
  CGI   research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png (2400 x 1500, right side, calibrated:
        scales.json axle pixels, 1.0954 mm/px; px -> app by the similarity of geom_frame.py).  Silhouettes read by
        script (scratch prof.py): yellow mask (R>150, G>130, B<110) = tank, tank front cover, headlamp cover, front
        fender of the 2027 GY8 scheme; alpha mask = seat top, rear fender, licence-plate extension; boundaries between
        black parts (seat / frame cover / rear fender) read on 1.5-2.2x brightened grid crops.
  BP    the-blueprints DR650S 2022 4-view preview (research/_3d-references/ortho/dr650s_2022_theblueprints_vector_4view_
        preview_wm.jpg), TOP view: scale from overall length 2255 mm (SM) over the front-tyre..licence-plate pixel span
        (u 51..863 -> 2.777 mm/px; the side view of the same sheet gives 2.81 from the 1490 wheelbase dimension), centre
        line v 1314.5.  Third-party vector drawing: widths only, tol >= 20 mm.
  PC    SUZ-PC-M1-E24 FIG.420A / 445A / 451A / 474A / 505A drawings (which part bolts to which, part counts).
  ENV   fitted against the built chassis / engine / intake / exhaust exports (build/dr650se_chassis.raw.glb etc.):
        mounts are placed by ray casts onto the frame / under-bracket surfaces in the CAD step, clearances checked by
        tools/asset-pipeline/body_check.py.
  E     engineering estimate (wall thicknesses, rubber sizes not in the part names), tol given.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "_geom_bodywork.json")
CGI = "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png"
BPF = "research/_3d-references/ortho/dr650s_2022_theblueprints_vector_4view_preview_wm.jpg"
DOCS = {"CGI": "CGI-2027-GY8-R", "BP": "the-blueprints DR650S 2022 4-view (top view)",
        "420A": "SUZ-PC-M1-E24 FIG.420A", "445A": "SUZ-PC-M1-E24 FIG.445A", "451A": "SUZ-PC-M1-E24 FIG.451A",
        "474A": "SUZ-PC-M1-E24 FIG.474A", "505A": "SUZ-PC-M1-E24 FIG.505A",
        "ENV": "derived (fit vs build/dr650se_chassis.raw.glb + engine / intake / exhaust exports)",
        "E": "none (engineering estimate)"}
R = {}


def px(u, v):
    """CGI pixel -> app mm (similarity through the axle pixels; same constants as geom_frame.py)."""
    return [round((u - 503.0) * 1.0954, 1), round(323.85 + (1088.4 - v) * 1.0954, 1)]


def pl(pts):
    return [px(u, v) for u, v in pts]


def est(key, value, unit, tol, note, src="E", px_=None):
    s = {"doc": DOCS.get(src, src), "note": note}
    if src == "CGI":
        s["url"] = CGI
    if src == "BP":
        s["url"] = BPF
    if px_ is not None:
        s["px"] = px_
    R[key] = {"value": value, "unit": unit, "tag": "estimated", "tol": tol, "source": s, "verified": False}


# ===================================================================== fuel tank (FIG.420A)
T_TOP_PX = [(1240, 428), (1260, 419), (1280, 416), (1330, 416), (1350, 423), (1370, 442), (1380, 454)]
est("geom.body.tank.top", pl(T_TOP_PX), "mm", 4.0,
    "TANK ASSY,FUEL 49100-32E60 (420A ref 1), visible top line (centre plane silhouette) between the seat nose and the "
    "front-top corner: yellow-mask top boundary, x 0.807-0.961 (the filler cap stands above it, read separately)",
    src="CGI", px_=T_TOP_PX)
est("geom.body.tank.top_hidden", [[640.0, 886.0], [700.0, 906.0], [760.0, 975.0]], "mm", 20.0,
    "tank top centre line under the seat nose (hidden): must stay below the seat base and above the visible yellow "
    "wedge under the seat edge (CGI x 0.643-0.785: 810 -> 985 at the seat side edge); smooth continuation of the "
    "visible top line to the rear end, raised at the rear so the rear mounting tab clears the rear mount stack (frame "
    "top 865 + grommet 18 + tab) under it (ENV)", src="CGI")
T_WF_PX = [(1390, 485), (1400, 492), (1420, 505), (1440, 521), (1460, 536), (1480, 553), (1489, 566)]
est("geom.body.tank.wing_front_top", pl(T_WF_PX), "mm", 6.0,
    "front 'wings' of the tank either side of the head tube (the backbone top at x 0.95 is 1016, 16 mm under the tank "
    "top: the tank splits into two lobes there): upper front edge = yellow boundary along the black MOLDING (ref 4)",
    src="CGI", px_=T_WF_PX)
T_BOT_PX = [(1100, 665), (1140, 670), (1180, 674), (1220, 677), (1260, 681), (1300, 686), (1340, 691), (1370, 694),
            (1390, 693), (1410, 681), (1430, 662), (1450, 638), (1470, 612), (1480, 598)]
est("geom.body.tank.bottom", pl(T_BOT_PX), "mm", 4.0,
    "lower outer edge of the tank side (wing) = yellow-mask bottom boundary (the rubber MOLDING ref 4 runs below / in "
    "front of it, modelled separately)", src="CGI", px_=T_BOT_PX)
est("geom.body.tank.x_span", [640.0, 1086.0], "mm", 8.0,
    "tank rear end (yellow wedge under the seat nose ends at u 1090) and front tip of the wings (yellow ends at "
    "u 1484-1490)", src="CGI", px_=[[1090, 655], [1488, 575]])
est("geom.body.tank.half_width",
    [[640.0, 118.0], [700.0, 140.0], [760.0, 148.0], [820.0, 158.0], [880.0, 160.0], [940.0, 158.0], [1000.0, 150.0],
     [1050.0, 136.0], [1086.0, 112.0]], "mm", 20.0,
    "outer half width (max over the section) along x: BP top view tank outline (right half 57.5 px = 160 mm at "
    "x 0.82-0.87, 51.5 px = 143 mm at x 0.65 under the seat front: the rear lobes wrap the frame rail / spar junction, "
    "(BP seat nose 164 mm wide at x 0.76) and to the wing tips; the global scale is then trimmed in the CAD step so "
    "the enclosed fuel volume meets fuel.tank_capacity (BW2), the trim factor is reported", src="BP")
est("geom.body.tank.wall", 0.8, "mm", 0.2, "pressed-steel tank wall (typical 0.8 mm deep-drawn steel)")
est("geom.body.tank.tunnel", {"half_width_top": 34.0, "half_width_bottom": 98.0, "roof_clear": 9.0,
                              "wing_inner_clear": 8.0, "underside_rise": 30.0},
    "mm", 8.0,
    "tunnel under the tank: roof = backbone top + upper cushion (ref 13, 6 mm) + 3 mm; walls open outward to clear "
    "the cylinder-head cover (z +-81 at y 0.69-0.77, x 0.79-0.93) and the fuel cock flange (intake package, "
    "(735, 800, -95)) which bolts into the left wing underside; wing underside rises 30 mm from the outer edge to "
    "the tunnel wall (420A drawing: wing bottom flanges), ENV")
CAP_PX = [(1268, 416), (1345, 397)]
est("geom.body.tank.cap", {"centre_x": round(px(1306.5, 0)[0], 1), "od": 84.0, "h": 21.0, "neck_od": 60.0},
    "mm", 6.0,
    "CAP SET,FUEL TANK FILLER 44200-13831 (ref 3): CGI cap silhouette u 1268-1345 (84 mm), top v 397 (21 mm above the "
    "tank top). NOTE: bodywork.tank_cap_top (0.826, brochure photo, +-0.015) disagrees by 55 mm in x; the calibrated "
    "CGI is used", src="CGI", px_=CAP_PX)
est("geom.body.tank.mounts", {"front_cushion": {"x": 1012.0, "y": 960.0, "od": 22.0, "len": 16.0},
                              "upper_cushion": {"x": 860.0, "t": 6.0, "w": 40.0, "arc_deg": 150.0},
                              "rear_bolt": {"x": 648.0, "z": 70.0}},
    "mm", 25.0,
    "tank mounting (420A drawing): two CUSHION,FUEL TANK,FRONT (ref 12) in the wing inner walls, sitting on the head-"
    "tube gusset sides; CUSHION,FUEL TANK,UPPER (ref 13) saddle on the backbone under the tunnel roof; rear: 2 x BOLT "
    "6x30 (ref 15) with CUSHION 14.5x24x8 (ref 16) over the tank rear tab, SPACER 6.5x9x18 (ref 17) inside the "
    "grommet CUSHION 9x24x18 (ref 18) standing on the frame cross plate at the rail / spar junction (top y 853, x 0.64-0.65, z +-70) (frame tab not "
    "modelled by the frame package). "
    "Positions ENV (no direct view, under the seat / tank), tol 25", src="420A")
est("geom.body.tank.molding", {"od": 7.0}, "mm", 2.0,
    "MOLDING,FUEL TANK 68241-32E00 (ref 4): rubber edge trim along the wing front edge and the lower edge of the "
    "tank side (CGI black band 6-7 px along the yellow boundary)", src="CGI")
TFC_PX = [(1484, 818), (1492, 742), (1500, 671), (1515, 646), (1530, 629), (1545, 640), (1560, 690), (1562, 753),
          (1540, 722), (1520, 754), (1500, 790), (1488, 812)]
est("geom.body.tank_front_cover.outline", pl(TFC_PX), "mm", 8.0,
    "COVER,FUEL TANK,FRONT 44271-32E00 (ref 7): side flank seen in the CGI as the yellow wedge ahead of the oil cooler "
    "(u 1484-1562, v 629-818; its upper front is hidden by the front fender / fork boot); the 420A drawing shows "
    "the two flanks joined at the front with slots (vents) low on the flank; left flank mirrored (019 diagonal CGI "
    "shows the left flank with vents)", src="CGI", px_=TFC_PX)
est("geom.body.tank_front_cover.z", 146.0, "mm", 12.0,
    "flank outer face |z|: outboard of the oil-cooler keep-out (geom.exhaust.oil_cooler_keepout z 0.09-0.14 + 2 mm "
    "wall), BP top view shroud width 290 mm at x 1.08-1.12", src="BP")

# ===================================================================== seat (FIG.505A)
S_TOP_PX = [(540, 507), (560, 504), (600, 512), (640, 518), (700, 527), (760, 536), (820, 545), (880, 552),
            (940, 558), (980, 560), (1020, 556), (1060, 544), (1100, 523), (1140, 494), (1180, 461), (1210, 436),
            (1230, 428)]
est("geom.body.seat.top_cgi", pl(S_TOP_PX), "mm", 3.0,
    "SEAT ASSY 45100-32E40 (505A ref 1) top line = alpha-mask top boundary of the CGI (u 540-1230); lowest point "
    "u 980 -> (523, 903)", src="CGI", px_=S_TOP_PX)
est("geom.body.seat.top_shift", {"dy": -9.0, "fade_x": [600.0, 790.0]}, "mm", 9.0,
    "conflict resolution (flagged): SM seat height 885 vs CGI seat low point 903 (VERIFICATION.md: the photo/CGI bike "
    "reads 15-20 mm high). The chassis and frame are fitted to the CGI, so the seat sits on CGI-height rails; the seat "
    "top is lowered 9 mm (low point 894) so both BW3 references hold within +-10 mm (SM: +9, CGI: -9); the shift fades "
    "to 0 at the nose where the seat lies on the CGI-fitted tank top", src="CGI")
S_BOT_PX = [(545, 598), (580, 597), (640, 612), (700, 623), (793, 647), (880, 670), (1000, 703), (1050, 703),
            (1090, 668)]
est("geom.body.seat.side_bottom", pl(S_BOT_PX), "mm", 6.0,
    "lower edge of the seat side (cover/skirt) = boundary textured seat cover / smooth frame cover on the brightened "
    "CGI crop; at the front the skirt wraps over the tank rear corners and ends on the tank at u ~1090",
    src="CGI", px_=S_BOT_PX)
est("geom.body.seat.x_span", [40.0, 805.0], "mm", 6.0,
    "seat rear end (alpha: rear face at u 545) and nose tip on the tank (seat top meets the tank top at u 1240 = x 807; the nose ends 2 mm short of it so the 4 mm nose tip section on the tank crown stays under the CGI top line)",
    src="CGI", px_=[[545, 505], [1240, 428]])
est("geom.body.seat.half_width", [[40.0, 98.0], [120.0, 104.0], [300.0, 105.0], [480.0, 106.0], [560.0, 104.0],
                                  [660.0, 92.0], [760.0, 80.0], [805.0, 53.0]], "mm", 15.0,
    "seat top half width: BP top view black seat cover 208-211 mm at x 0.09-0.54, 203 at x 0.54, 164 at x 0.76 (nose); "
    "bodywork.seat.width 0.24 +-0.04 (MODELING-SHEET, undocumented) agrees within its tol", src="BP")
est("geom.body.seat.base", {"pan_t": 3.0, "cushion_h": 15.0, "skirt_clear": 6.0}, "mm", 2.0,
    "seat base (pan) 3 mm moulded plastic; the 6 CUSHION,SEAT 40x20x15 (ref 2, 15 mm tall) between pan and seat rails "
    "(3 per rail); skirt clears the frame / side covers by 6 mm (E)")
est("geom.body.seat.mounts", {"cushion_x": [110.0, 330.0, 540.0], "bracket_x": 52.0, "bracket_half_len": 11.0,
                                 "bolt": [8.0, 12.0]},
    "mm", 30.0,
    "505A: 6 cushions on the two seat rails (3 each, x E), 2 BRACKET (ref 3) on the pan rear corners held by 4 NUT "
    "(ref 4) on pan studs, 2 BOLT 8x12 (ref 5) through the brackets into the seat-rail side tabs (frame tab not "
    "modelled by the frame package); nose tongue under the tank rear (no part).  bracket_x was 72 (E): moved to 52 "
    "(M3 integration 2026-12-18) - x 72 is the 416A front grip bolt witness (KP grab_bolt_front x 73.4, the grip "
    "boss OD 20 sits on the rail face there); bracket 22 mm long (bracket_half_len 11, E; was 30) so it fits "
    "between the boss (x >= 63.4) and the rear fender body / its bolt_474a (x <= 34.3) at the pan's rear corner", src="505A")

# ===================================================================== frame covers (FIG.445A)
FC_PX = [(1003, 710), (987, 727), (920, 760), (853, 780), (793, 800), (747, 807), (647, 793), (547, 753), (507, 707),
         (503, 670), (533, 633), (580, 597), (640, 612), (700, 623), (793, 647), (880, 670), (1000, 703)]
est("geom.body.frame_cover.outline", pl(FC_PX), "mm", 5.0,
    "COVER,FRAME RH 47111-32E10 (445A ref 1) side outline on the brightened CGI crop: front tip under the seat edge "
    "(u 1003), lower edge, rounded rear over the muffler front, top edge tucked under the seat skirt. LH cover "
    "47211-32E10 (ref 4) mirrored (019 diagonal CGI: same outline with the '650' emblem)", src="CGI", px_=FC_PX)
est("geom.body.frame_cover.z_outer", {"front": 128.0, "rear": 206.0, "top": 116.0}, "mm", 20.0,
    "outer surface |z|: BP top view RH cover 81 px = 207 mm from the centre line over the muffler (rear), LH 75 px "
    "= 192 mm; front / top from the seat width; the inner face keeps >= 4 mm from every chassis / exhaust / intake "
    "part inside the outline (ENV fit in the CAD step)", src="BP")
est("geom.body.frame_cover.t", 2.5, "mm", 0.5, "moulded ABS/PP panel wall")
est("geom.body.frame_cover.fixings", {"screw": px(573, 735), "peg": px(780, 790)}, "mm", 8.0,
    "445A: one SCREW (ref 7) + WASHER (ref 8) per cover at the rear (CGI screw head u 573, v 735) into a PLATE,FRAME "
    "COVER (474A ref 3) speed nut on the rear fender front; one peg into a CUSHION (ref 9) grommet at the lower front "
    "(CGI round boss u 780, v 790) seated on the seat stay", src="CGI", px_=[[573, 735], [780, 790]])
est("geom.body.frame_cover.emblem", {"centre": px(640, 610), "len": 90.0, "h": 18.0}, "mm", 6.0,
    "EMBLEM \"650\" (ref 5) region on the cover top tongue (CGI decal u 600-690, v 600-625); rendered as a plain "
    "colour block (decal artwork not in the fiche)", src="CGI", px_=[[600, 600], [690, 625]])

# ===================================================================== headlamp cover + front fender (FIG.451A)
HC_PX = [(1480, 290), (1500, 287), (1530, 287), (1560, 309), (1600, 340), (1640, 373), (1663, 392), (1660, 420),
         (1650, 470), (1640, 520), (1620, 557), (1600, 550), (1580, 527), (1560, 462), (1540, 443), (1520, 400),
         (1500, 316)]
est("geom.body.headlamp_cover.outline", pl(HC_PX), "mm", 5.0,
    "COVER,HEADLAMP 51811-29F50 (451A ref 1): yellow-mask side silhouette (visor top u 1480-1530, sloping front "
    "visor, lens face, bottom v 557, rear wing edge)", src="CGI", px_=HC_PX)
est("geom.body.headlamp_cover.front_profile", pl([(1663, 392), (1652, 470), (1640, 520), (1620, 557)]), "mm", 6.0,
    "front face line below the visor (lens face) in the side view", src="CGI")
est("geom.body.headlamp_cover.width", {"front": 196.0, "depth": 70.0, "corner_r": 24.0, "t": 3.0}, "mm", 20.0,
    "BP front view: cowl 70 px wide (2.8 mm/px) = 196 mm; wings wrap back 60-80 mm to the side silhouette's rear "
    "edge (E); 3 mm wall", src="BP")
est("geom.body.headlamp_cover.lens_window", {"w": 150.0, "h": 112.0, "centre_from_bottom": 120.0}, "mm", 15.0,
    "headlamp opening (CGI lens u 1640-1660, v 400-505 on the face; BP front view lens 54 x 40 px)", src="BP")
FF_TOP_PX = [(1640, 571), (1660, 567), (1700, 561), (1740, 557), (1780, 556), (1820, 560), (1860, 567), (1900, 580),
             (1940, 598), (1980, 622), (2020, 653), (2040, 672), (2048, 680)]
FF_BOT_PX = [(1640, 595), (1660, 606), (1680, 614), (1720, 622), (1760, 614), (1800, 611), (1840, 612), (1880, 617),
             (1920, 631), (1960, 651), (2000, 666), (2040, 678), (2048, 680)]
est("geom.body.front_fender.top", pl(FF_TOP_PX), "mm", 4.0,
    "FENDER,FRONT 53111-13E00 (451A ref 5) top line ahead of the fork (yellow-mask top), tip u 2048", src="CGI",
    px_=FF_TOP_PX)
est("geom.body.front_fender.skirt", pl(FF_BOT_PX), "mm", 5.0,
    "lower edge of the fender side skirt (yellow-mask bottom)", src="CGI", px_=FF_BOT_PX)
est("geom.body.front_fender.rear", {"rear_n": -60.0, "rear_drop": 40.0, "half_width": [[-60.0, 50.0], [60.0, 52.0],
                                                                                        [170.0, 78.0],
                                                                                        [330.0, 82.0],
                                                                                        [520.0, 58.0]],
                                    "t": 3.0, "mount_s": -84.2},
    "mm", 15.0,
    "fender behind / between the fork legs (hidden by the boots): top bolted flat under the BRACKET,UNDER (4 x BOLT "
    "6x16 ref 6 + WASHER 6.1x17x4.8 ref 7 from below; under-bracket bottom face at s = -84.2 on the steering axis, "
    "fork-steering export), half width <= 55 between the fork boots (inner faces at z +-60.4), rear end 60 mm behind "
    "the steering axis (451A drawing: rear section with louvres); widths along n (forward of the axis, mm) from BP "
    "top view (front fender 52-60 px wide)", src="ENV")

# ===================================================================== rear fender (FIG.474A)
RF_TOP_PX = [(173, 569), (241, 554), (309, 538), (368, 524), (432, 515), (495, 508), (540, 507)]
est("geom.body.rear_fender.top", pl(RF_TOP_PX), "mm", 5.0,
    "BODY,REAR FENDER REAR 63113-32E20 (474A ref 2) top edge (brightened CGI crop): tip u 173 rising to meet the seat "
    "rear end top (u 540)", src="CGI", px_=RF_TOP_PX)
est("geom.body.rear_fender.skirt", {"depth": [[-361.0, 12.0], [-212.0, 26.0], [-78.0, 40.0], [40.0, 48.0]],
                                     "half_width": [[-361.0, 58.0], [-200.0, 74.0], [-60.0, 86.0], [40.0, 98.0]],
                                     "t": 3.0},
    "mm", 12.0,
    "rear body side skirt depth below the top edge (CGI fender band 12-48 mm; lower edge partly hidden by the muffler "
    "/ grab rail) and half width (BP top view: 116-150 mm wide tail, wider at the seat end)", src="CGI")
est("geom.body.rear_fender.tail_stalk", {"pts": pl([(250, 460), (373, 500), (373, 515), (250, 530)]), "w": 52.0},
    "mm", 10.0,
    "raised tail-lamp stalk of the rear body (CGI black stalk u 250-373 carrying the tail lamp, 339A not modelled "
    "here), 474A drawing: raised flat lamp seat at the rear of ref 2", src="CGI")
RX_PX = [(240, 583), (175, 590), (130, 600), (128, 625), (160, 650), (205, 700), (170, 770), (125, 788)]
est("geom.body.rear_fender.extension", {"path": pl(RX_PX), "w": 120.0, "t": 4.0}, "mm", 10.0,
    "EXTENSION,REAR FENDER 63311-32E00 (474A ref 4): licence-plate holder hanging from the tail (CGI black bracket u "
    "115-245, v 580-790)", src="CGI", px_=RX_PX)
est("geom.body.rear_fender.front_body", {"r_clear": 18.5, "ang": [40.0, 84.0], "half_width": 56.0, "flange": 10.0,
                                         "t": 2.5},
    "mm", 30.0,
    "BODY,REAR FENDER FRONT 63112-32E00 (474A ref 1): inner fender under the seat, an arc concentric with the rear tyre "
    "at full rear bottom-out (kinematics table) + 18.5 mm to its inner face (X1 >= 15 mm + tread-block allowance), the wall "
    "2.5 mm outward from it, the edge lips (flange 10) turned IN towards the tyre shoulder (an outward lip runs into "
    "the seat base / rails), from 40 to 84 deg above the axle line (front-"
    "top quadrant, ending ahead of the tool holder), between the seat rails (rail inner faces z +-64: half width 56), "
    "lugs on the rail tops at its upper end (2 x BOLT ref 10); hidden behind the frame covers / seat in every view. "
    "The frame-cover screw speed nuts (PLATE ref 3) sit on ears of the rear body's front corners (the RH muffler "
    "leaves no path from the inner fender to the RH cover) (ENV)", src="ENV")
est("geom.body.rear_fender.mud_guard", {"w": 110.0, "h": 70.0, "t": 2.5}, "mm", 20.0,
    "MUD GUARD,REAR FENDER 63411-32E00 (474A ref 5): flap screwed (ref 9 + washer ref 8) to the lower front end of the "
    "front body (474A drawing); modelled as the arc continuation of the front body on its outer face (h = arc length "
    "below the body end), so it keeps the front body's tyre clearance at bottom-out", src="474A")
est("geom.body.rear_fender.emblem", {"centre_x": -105.0, "len": 90.0, "h": 22.0}, "mm", 25.0,
    "EMBLEM \"SUZUKI\" (474A ref 12) region on the rear-body skirt (rendered as a plain colour block: no logo is traced); "
    "placed between the two rear-body bolts (x -170 / -20) so the bolt heads do not sit on it",
    src="474A")

# ===================================================================== decal regions
est("geom.body.decals", {"tank": {"x": [880.0, 1060.0], "y": [800.0, 990.0]},
                         "headlamp": {"h": 46.0}},
    "mm", 15.0,
    "TAPE SET,FUEL TANK (420A ref 2) region on the tank side (CGI 2027 'DR' graphic u 1150-1440, v 495-665; the M1 "
    "2021 tape set artwork is not in the fiche beyond its outline -> plain colour block, no lettering); TAPE,"
    "HEADLAMP COVER (451A ref 2) band across the cowl visor", src="CGI", px_=[[1150, 495], [1440, 665]])

meta = {"generated": "geom_bodywork.py", "task": "dr-bodywork", "date": "2026-12-17",
        "frames": "app mm (+X fwd, +Y up, +Z right; rear axle x 0, ground y 0)",
        "flags": [
            "seat height: SM 885 vs CGI 903 at the low point; the seat top is lowered 9 mm (geom.body.seat.top_shift) so "
            "BW3 holds against both within +-10 mm",
            "filler cap x: CGI 0.881 vs bodywork.tank_cap_top 0.826 (brochure photo, +-0.015): CGI used",
            "tank / seat / cover widths are not in any OEM source: BP third-party top view (+-15-20 mm) and the 13.0 L "
            "capacity (tank width trimmed to the capacity) are the only constraints",
            "frame tabs for the tank rear bolts, seat brackets, frame-cover grommets and the tank front-cover brackets "
            "are not modelled by the frame package: these fasteners seat on / thread into the bare tube surface"]}
json.dump({"meta": meta, "params": R}, open(OUT, "w"), indent=1)
print(f"{OUT}: {len(R)} records")
