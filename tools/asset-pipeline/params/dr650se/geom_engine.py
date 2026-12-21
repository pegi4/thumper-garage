"""Generate params/dr650se/_geom_engine_exterior.json: the fitted engine-exterior envelope of the DR650SE
(MODELING-PLAN 5.2 step 7; task dr-engine-exterior, 2026-12-17).

    python3 tools/asset-pipeline/params/dr650se/geom_engine.py

Rules (DATA-MODEL 4.6): every record is `estimated` (tol mandatory) or `derived` (formula + inputs).  No record here
overrides a sourced key.  The CGI fit of the cylinder tilt and crank centre disagrees with the earlier brochure
estimates in chassis.json (engine.cyl_tilt_deg 3 +-5, engine.crank_centre (0.837, 0.418) +-0.03) by more than their
tol: the chassis records are re-derived from this file by build_params.py (meta.conflicts lists the change).

Sources of the fit
  CGI  research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png (2400 x 1500, right side), axle pixels
       from scales.json, px -> app through the similarity that puts them on chassis.rear_axle / chassis.front_axle
       (the transform of geom_frame.py / blender/refs.py; 1.0954 mm/px).
       * cylinder tilt: structure-tensor style orientation scan (projection-profile sharpness of the luminance
         gradient over the fin field, 0.5 deg steps, scratch orient.py): fins at 16.0 deg down-to-the-front and the
         fin-block / base-stud edges leaning 16.0 deg forward in the same windows; a 16 deg overlay lines up both.
       * fin pitch / positions: luminance profile along the 16 deg axis (scratch prof.py), bright fin edges every
         9.95 mm (+-0.2) over 12 fins (w = -120 / -90 / -20 / +10 mm lanes).
       * axis line: the fin-tip extents of the 5 cylinder fins (rear tips against the background, front tips against
         the background between cylinder and oil cooler) are centred on w = -49.5 mm of the scan frame; the two fin
         split lines of the head fins are centred on w = -50.5; axis taken at -51 (+-6).
       * head/cylinder joint: the head fins carry the two split lines, the cylinder fins do not; joint between the
         fins at s = 198 and 207.5 of the scan frame -> 202.5 +-3.
       * clutch-cover dome (circle through its rim at the top, bottom and rear), oil-filter cap (SUZUKI cap), right
         cover outline, oil-level window, cover bolts: read on 3-5x grid zooms (scratch crop.py), +-2-3 px.
  SM / PC  bore, stroke, valve sizes (engine_internals.json), PC M1 FIG.103A/107A/108A/112A/117A/170A/301A item sizes.
  Frame package  the engine-mount bolt points and the faces the engine bosses must touch are read from the built
       frame package (build/cad/dr650se/frame/manifest.json, which in turn uses _geom_frame.json / frame.json).
"""
import cmath
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "_geom_engine_exterior.json")
CGI = "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png"
RA_PX, FA_PX = (503.0, 1088.4), (1863.0, 1066.7)          # scales.json (circle fits)


def _chassis():
    d = json.load(open(os.path.join(HERE, "chassis.json")))["params"]
    return d["chassis.rear_axle"]["value"], d["chassis.front_axle"]["value"]


def _internals():
    d = json.load(open(os.path.join(HERE, "engine_internals.json")))["params"]
    return {k: d[k]["value"] for k in ("engine.stroke", "engine.rod_cc", "engine.piston.compression_height",
                                         "engine.bore", "engine.crank.web_dia", "engine.crank.web_to_web")}


RA, FA = _chassis()
_w = lambda p: complex(p[0], -p[1])                         # noqa: E731
_A = (complex(FA[0], FA[1]) - complex(RA[0], RA[1])) / (_w(FA_PX) - _w(RA_PX))
_B = complex(RA[0], RA[1]) - _A * _w(RA_PX)
MM_PER_PX = abs(_A) * 1000.0


def px(u, v):
    z = _A * _w((u, v)) + _B
    return round(z.real, 4), round(z.imag, 4)


R = {}


def est(key, value, unit, tol, note, src="CGI", px_=None, **kw):
    s = {"doc": {"CGI": "CGI-2027-GY8-R", "103A": "SUZ-PC-M1-E24 FIG.103A", "107A": "SUZ-PC-M1-E24 FIG.107A",
                 "108A": "SUZ-PC-M1-E24 FIG.108A", "112A": "SUZ-PC-M1-E24 FIG.112A", "117A": "SUZ-PC-M1-E24 FIG.117A",
                 "170A": "SUZ-PC-M1-E24 FIG.170A", "301A": "SUZ-PC-M1-E24 FIG.301A", "303A": "SUZ-PC-M1-E24 FIG.303A",
                 "SM": "SM96-09", "fit": "derived", "E": "none (engineering estimate)"}.get(src, src), "note": note}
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


IN = _internals()

# ============================================================== cylinder axis, crank (CGI fit)
TILT = 16.0
t = math.radians(TILT)
AX, PE = (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))       # axis (up-forward), w (forward-down)
SCAN_O = (0.835, 0.420)                                                # origin of the scan frame (m)
W_AXIS, S_JOINT = -0.045, 0.2025                                       # scan-frame axis offset / joint along the axis
est("geom.engine.tilt_deg", TILT, "deg", 1.0,
    "cylinder axis forward tilt from vertical: fins 16.0 deg down to the front and fin-block edges / base studs "
    "16.0 deg from vertical in the same windows (orientation scan of the CGI fin field, 0.5 deg steps); fins "
    "perpendicular to the bore axis (16 deg overlay). Replaces the brochure estimate 3 +-5 (chassis.json)",
    px_=[[1210, 745, 1330, 800], [1260, 760, 1360, 830], [1240, 740, 1330, 850]])
ap = (SCAN_O[0] + W_AXIS * PE[0], SCAN_O[1] + W_AXIS * PE[1])
est("geom.engine.axis_point", [round(ap[0], 4), round(ap[1], 4), 0.0], "m", 0.008,
    "a point on the cylinder-axis line (side view): mid-line of the fin tips read against the white background on 5x "
    "zooms (cylinder fins s 180-195: rear -75/-81, front +99/+105 -> centre +12; head fins s 215-273: rear -91..-102, "
    "front +108/+109 -> centre +3..+9, all in the first-pass frame) -> +6 mm ahead of the first pass (which took the "
    "dark shadowed fin ends at +81..+85 as the front tips); the vertical ribs on the head fins centre at -5. tol across "
    "the axis", px_=[[1384, 778], [1376, 808], [1352, 858], [1340, 870], [1326, 888], [1200, 726], [1192, 760],
                     [1198, 800], [1199, 815]])
est("geom.engine.head_joint_s", round((S_JOINT) * 1000.0 + 0.0, 1), "mm", 3.0,
    "cylinder/head joint along the axis from geom.engine.axis_point (scan frame): between the top cylinder fin "
    "(s 198, no split lines) and the first head fin (s 207.5, split lines)")
deck = IN["engine.stroke"] / 2.0 + IN["engine.rod_cc"] + IN["engine.piston.compression_height"]
der("geom.engine.deck_height", round(deck, 2), "mm", "stroke/2 + rod_cc + piston compression height (crown flush "
    "with the joint at TDC)", ["engine.stroke", "engine.rod_cc", "engine.piston.compression_height"], tol=8.0,
    note="rod_cc is estimated 136 +-8 (not published); compression height Woessner 8591 (aftermarket)")
s_crank = S_JOINT - deck / 1000.0
CR = (ap[0] + s_crank * AX[0], ap[1] + s_crank * AX[1])
der("geom.engine.crank_fit", [round(CR[0], 4), round(CR[1], 4), 0.0], "m",
    "axis_point + (head_joint_s - deck_height) * axis", ["geom.engine.axis_point", "geom.engine.head_joint_s",
                                                          "geom.engine.deck_height", "geom.engine.tilt_deg"], tol=0.010,
    note="crank centre on the fitted cylinder axis one deck height below the head joint. Cross-check: the clutch "
         "(main-shaft) axis = clutch-dome centre lies 113 mm from it, i.e. a 28/61 primary at module ~2.5 (typical "
         "2.25-2.5); the old estimate (0.837, 0.418) is 47 mm ahead (outside its 0.03 tol)")


def crank_frame(x, y):
    """(s, w) mm of an app point (m) in the crank / cylinder frame."""
    dx, dy = (x - CR[0]) * 1000.0, (y - CR[1]) * 1000.0
    return dx * AX[0] + dy * AX[1], dx * PE[0] + dy * PE[1]


# CGI features on the right side
CLUTCH_PX, CLUTCH_R_PX = (1125.0, 967.0), 82.0
cc = px(*CLUTCH_PX)
est("geom.engine.clutch_axis", [cc[0], cc[1], 0.0], "m", 0.004,
    "clutch (transmission main shaft) axis = centre of the clutch-cover dome rim circle (rim at u 1043 rear, v 885 top, "
    "v 1050 bottom); z component unused", px_=[list(CLUTCH_PX)])
est("geom.engine.clutch_cover.dome_r", round(CLUTCH_R_PX * MM_PER_PX, 1), "mm", 4.0, "clutch-dome rim radius (82 px)",
    px_=[[1043, 967], [1125, 885], [1125, 1050]])
ofc = px(1236.0, 989.0)
est("geom.engine.oil_filter_cap.centre", [ofc[0], ofc[1], 0.0], "m", 0.004,
    "SUZUKI oil-filter cap (170A ref 15) centre on the right cover; diameter 72 px between the rim edges",
    px_=[[1200, 989], [1272, 989], [1236, 955], [1236, 1023]])
est("geom.engine.oil_filter_cap.od", 80.0, "mm", 4.0,
    "cap flange OD: CGI 72-74 px (79-81 mm) incl. the rim; O-ring 170A ref 16 ID 73 x 2.4 seals its spigot", px_=[[1200, 989], [1272, 989]])
lens = px(1187.0, 1067.0)
est("geom.engine.oil_level_lens.centre", [lens[0], lens[1], 0.0], "m", 0.004,
    "oil-level check window (112A ref 2) on the clutch cover, dark disc with a ring, ~26 px", px_=[[1187, 1067]])
est("geom.engine.oil_level_lens.od", 28.0, "mm", 4.0, "window ring OD (26 px)")

# right-cover outline (clutch cover 11340-32E00, flange edge in the side view), CCW from the rear-most point
cover_px = [(1043, 967), (1049, 930), (1068, 903), (1095, 889), (1125, 885), (1155, 889), (1180, 902), (1200, 925),
            (1222, 945), (1255, 952), (1290, 944), (1318, 952), (1333, 982), (1335, 1020), (1322, 1050),
            (1297, 1076), (1262, 1097), (1220, 1104), (1150, 1105), (1085, 1103), (1056, 1090), (1047, 1050),
            (1043, 1010)]
est("geom.engine.clutch_cover.outline", [list(px(u, v)) for u, v in cover_px], "m", 0.006,
    "right crankcase (clutch) cover flange outline: clutch dome rim at the rear, top edge past the filler cap to "
    "the oil-filter cap, front edge along the oil-cooler hose union, lower edge under the 3 bottom bolts "
    "(v 1092); the lower-front corner is behind the cradle rail (read along the rail's inner edge)", px_=cover_px)
bolt_px = [(1052, 905), (1100, 874), (1214, 948), (1278, 944), (1316, 1010), (1290, 1012), (1243, 1068),
           (1185, 1092), (1130, 1092), (1073, 1092), (1050, 1050), (1213, 1023)]
est("geom.engine.clutch_cover.bolts", [list(px(u, v)) for u, v in bolt_px], "m", 0.004,
    "clutch-cover flange bolts seen on the CGI (12 = 112A refs 5 x2, 6 x8, 7, 8); cap bolts excluded", px_=bolt_px)

# cylinder and head fins (cylinder frame: s along the axis from the crank, w forward, z right)
s_off = (SCAN_O[0] - CR[0]) * 1000.0 * AX[0] + (SCAN_O[1] - CR[1]) * 1000.0 * AX[1]   # scan s -> crank s
fins_scan = [158.0, 168.0, 178.2, 188.0, 197.8, 207.5, 217.5, 227.5, 237.5, 247.5, 257.5, 267.5]
fins = [round(f + s_off, 1) for f in fins_scan]
est("geom.engine.fin.pitch", 9.95, "mm", 0.2, "mean spacing of the 12 visible fins (profile along the axis)")
est("geom.engine.fin.t", 2.8, "mm", 0.8, "fin thickness at the tip: bright edge + shadow 2-3 px on the CGI; die-cast "
    "fins 2.5-3.5 typical", src="CGI")
fins_cyl = [round(fins[0] - 2 * 9.95, 1), round(fins[0] - 9.95, 1)] + fins[:5]
est("geom.engine.cyl.fin_s", fins_cyl, "mm", 1.0,
    "cylinder fin centre planes along the axis from the crank: 5 from the luminance profile (scan s + {:.1f}) and 2 "
    "below at the same pitch whose front tips are visible at px (1330, 880) / (1326, 888); the top one is the deck "
    "flange (107A)".format(s_off), px_=[[1330, 880], [1326, 888]])
est("geom.engine.head.fin_s", fins[5:], "mm", 1.0, "head fin centre planes along the axis from the crank")
est("geom.engine.cyl.base_s", round(fins_cyl[0] - 8.0, 1), "mm", 6.0,
    "cylinder base (crankcase deck) along the axis from the crank: lowest fin - fin t/2 - ~6 (hidden by the heat "
    "shield on the CGI)", src="107A")
# fin tip profiles (crank / cylinder frame, w forward): read on 5x zooms against the white background
tip_px_front = [(1326, 888), (1330, 880), (1340, 870), (1352, 858), (1366, 840), (1376, 808), (1384, 778)]
tip_px_rear = [(1199, 815), (1198, 800), (1194, 780), (1192, 760), (1195, 740), (1200, 726)]
front = [[round(v, 1) for v in crank_frame(*px(u, v))] for u, v in tip_px_front]
rear = [[round(v, 1) for v in crank_frame(*px(u, v))] for u, v in tip_px_rear]
front.append([round(fins[-1] + 4.0, 1), front[-1][1]])
rear.append([round(fins[-1] + 4.0, 1), rear[-1][1]])
# below the visible rear tips (heat shield): the front taper mirrored about the s = 180 asymmetry
d180 = front[3][1] + rear[0][1]
rear = [[front[k][0], round(-(front[k][1]) + d180, 1)] for k in range(3)] + rear
est("geom.engine.fin.tip_front", front, "mm", 3.0,
    "front fin-tip profile [s, w] (fin tips against the background; the dark shadowed fin ends inside them are not the "
    "tips): the lower cylinder fins are shorter (taper), the head fins reach +{:.0f}".format(front[-1][1]),
    px_=tip_px_front)
est("geom.engine.fin.tip_rear", rear, "mm", 4.0,
    "rear fin-tip profile [s, w]: visible s 180-275 against the background behind the head; below s 180 (behind the "
    "heat shield) the front taper mirrored with the s 180 asymmetry", px_=tip_px_rear)
est("geom.engine.fin.half_width", 86.0, "mm", 15.0,
    "lateral half-width of the fins: not visible in a side view; 103A / 107A drawings show near-square fins "
    "(width ~ length); the frame leaves +-100 free beside the cylinder", src="107A")
est("geom.engine.cyl.core_half", 63.0, "mm", 6.0,
    "half-width of the cylinder core between the fins (square, corners carry the 4 head bolts): bore 100 + liner "
    "~4 + bolt boss around M10 at +-56", src="E")
est("geom.engine.head_bolt.pos", 56.0, "mm", 6.0,
    "head bolts (103A refs 12/14/15, M10): fore-aft position w = +-56 in the bore frame (lateral position: "
    "geom.engine.head_bolt.pos_z); keeps the M10 flange heads (r 10.5) clear of the cam-chain strands (|w| <= 41.5 at the "
    "head top) and the guide / tensioner blades", src="E")
est("geom.engine.head_bolt.pos_z", 44.0, "mm", 4.0,
    "head bolts lateral position z = +-44 in the bore frame (task dr-m2-fixes 2026-12-17, was +-56 = the cam-chain "
    "plane 56.3: the rear-right bolt ran through the tensioner adjuster 12830 and its 6x25 bolts, 5.3 mm deep, which no "
    "real engine allows). Sources: 107A cylinder deck + gasket drawings and the 103A top-view inset all draw the "
    "cam-chain slot OUTBOARD of the RH bolt line (gasket, bore-ellipse normalised: slot centre ~1.4 x the bolt "
    "half-spacing from the bore axis, bolt holes at radius ~61 from the bore axis, lateral spacing ~1.25 x the fore-aft "
    "spacing). Chosen: the widest lateral spacing that keeps the shank (r 5) >= 3 mm off the adjuster plunger (r 4 in "
    "the chain plane z 56.3) and the hole wall >= 2.5 mm off the tunnel (z >= 52): 56.3 - 4 - 5 - 3.3 = 44. The "
    "fore-aft +-56 stays (the fiche's narrower fore-aft spacing would put the flange heads on the chain strands at the "
    "chain plane 56.3; the fiche proportions imply a chain plane ~10 mm further out than the internals layout - open, "
    "see geom.engine.int.cam_chain). Bolt radius from the bore axis 71 (fiche ~61, tol)", src="107A")
est("geom.engine.cyl.deck_flange_t", 6.0, "mm", 2.0, "top cylinder 'fin' = deck flange (107A shows a thick top plate)",
    src="107A")
est("geom.engine.cam_tunnel", {"w": [-46.0, 46.0], "z": [52.0, 61.0]}, "mm", 6.0,
    "cam-chain tunnel through case, cylinder and head on the RIGHT side (task dr-engine-internals 2026-12-17, was LEFT): "
    "SM 3-14 removes the cam drive chain from the right after the primary drive gear nut (clutch side); fiche 120A / SM "
    "3-43 show the crank drive sprocket on CRANKSHAFT SET,RH; 107A / 103A draw the deck slot on the edge that the same "
    "projection uses for the RH (120A RH crank half, 206A RH bearings 22x56 / 20x42). z band = chain plane of the "
    "internals layout (geom.engine.int.cam_chain: 6.6 wide at z 56.3) +-1.2; w = +-(cam sprocket pitch r 38.5 + chain + "
    "guide / tensioner blades), inside the RH head bolts (+-56)", src="107A")
# head / cover
est("geom.engine.head.top_s", 290.0, "mm", 8.0,
    "head / head-cover joint along the axis (above the last head fin at {:.1f}; dark head-cover band in the CGI "
    "between the fins and the tank)".format(fins[-1]))
hc = (0.855, 0.763)
s_hc, w_hc = crank_frame(*hc)
est("geom.engine.cover.top_s", round(s_hc, 1), "mm", 15.0,
    "head-cover top along the axis = engine_exterior.json engine.head_cover.top (brochure, partly under the tank) "
    "projected on the fitted axis (w {:.1f})".format(w_hc), src="BR2026-photo")
est("geom.engine.head.body", {"front": 72.0, "rear": 96.0, "half_width": 82.0}, "mm", 10.0,
    "head upper body (above the fins, s 275-290) in the bore frame: dark region on the CGI ending at w ~+74 (white "
    "background beyond, s 280) and inside the rear fin tips (-107)")
est("geom.engine.cover.body", {"front": 52.0, "rear": 72.0, "half_width": 72.0}, "mm", 10.0,
    "head cover in the bore frame: background pocket behind it (first-pass scan w -76..-80 at s 292-318 -> -70 here); "
    "front clear of the background pockets")
plug_r = crank_frame(*px(1291.0, 745.0))
est("geom.engine.spark_plug.well", {"s": round(plug_r[0], 1), "w": round(plug_r[1], 1), "angle_deg": 45.0,
                                    "angle_deg_right": 51.5, "bore": 22.0, "w_left": 30.0}, "mm", 8.0,
    "spark-plug wells, one each side (engine.spark_plugs = 2): RH well = dark round hole with a lighter boss on the "
    "head side above the fins (CGI px (1291,745)); 103A drawing: plug 20 on the side of the lower head below the cam "
    "housing; plug axis 45 deg down-inward to the chamber (E); LH at w_left. RH axis 51.5 deg (angle_deg_right, task "
    "dr-engine-internals): with the cam chain on the right the RH well must cross the chain plane (z 52-61) below the "
    "38T cam sprocket and between the chain strands, and still reach the chamber inside the bore (tip z <= 42)",
    px_=[[1291, 745]])
ex_sw = crank_frame(0.905, 0.640)
est("geom.engine.ports", {"ex_s": round(ex_sw[0], 1), "ex_face": 90.0, "ex_dia": 38.0, "ex_boss": 60.0, "in_s": 250.0,
                          "in_face": -96.0, "in_dia": 40.0, "in_boss": 62.0}, "mm", 8.0,
    "exhaust port on the head front: centre at s = exhaust.port (0.905, 0.640) projected on the fitted axis "
    f"(w {ex_sw[1]:.0f} = the port opening inside the fins), flange face at w 90 inside the fin tips; intake port on the "
    "rear face toward carb.position; port bores ~ valve heads 33/28 x 2 -> 38/40 (E), bosses for the stud flange / "
    "intake-pipe screws", src="fit")
est("geom.engine.inspection_cap", {"s": 312.0, "a": 50.0, "b": 34.0, "h": 13.0}, "mm", 15.0,
    "valve inspection caps (103A ref 21 x2, 2 bolts ref 23 each): on the front (exhaust) and rear (intake) faces of the "
    "upper head / cam housing (103A drawing: cap 21 on the housing's front face), centred between the housing's base "
    "and top; oval a (lateral) x b (along the axis) from the drawing proportions", src="103A")
est("geom.engine.cover.plugs", {"od30_w": 30.0, "plug14_s": 304.0, "plug14_w": [-30.0, 30.0]}, "mm", 15.0,
    "103A ref 24 PLUG (OD:30) on the top-front of the cam housing (drawing: above the inspection cap), refs 18 PLUG "
    "(14x12) x2 with gaskets 19 on the housing's right side. plug14_w front plug 10 -> 30 (2026-12-17, engine-"
    "internals kinematics check: at w 10 its 12 mm spigot reached into the cam-sprocket bolt-head sweep, r <= 20 "
    "about the cam axis; both plugs now >= 33 mm from the cam axis)", src="103A")
# crankcase
est("geom.engine.case.half_width", {"l": 78.0, "r": 78.0}, "mm", 8.0,
    "crankcase half outer faces from the split plane: crank web-to-web 71 + 2 webs ~22 + main bearings 18/19 + walls; "
    "inside the cradle rails' inner faces (+-85.8, frame package)", src="E")
est("geom.engine.case.split_z", 0.0, "mm", 3.0, "vertical split plane on the bike centre plane", src="108A")
est("geom.engine.case.wall", 5.0, "mm", 1.5, "die-cast case / cover wall", src="E")
est("geom.engine.case.bottom_y", 0.290, "m", 0.010,
    "sump bottom between the cradle rails (above the 0.268 rail bottom; the CGI shows no case below the rails)")
est("geom.engine.case.rear_x", 0.568, "m", 0.008,
    "crankcase rear face between the rear mounts: clears the swingarm pivot housing (pivot 0.5416 + OD 44/2) by 4 mm")
case_px = [(1238, 905), (1290, 925)]
est("geom.engine.case.front_upper", [list(px(u, v)) for u, v in case_px], "m", 0.010,
    "crankcase front/top behind the header (above the right cover, below the cylinder base)", px_=case_px)
# combustion chamber (review dr-m2-review 2026-12-17): the head chamber is a flat bore-diameter recess of this depth
# above the deck (crown flush with the cylinder top at TDC, no gasket thickness); its depth is FITTED so that the
# clearance volume of the assembled engine at firing TDC (column ray cast along the bore axis through piston crown /
# valve reliefs, head roof, closed valves, plugs: tools/asset-pipeline/engine_compression.py) gives the SM 1-7
# compression ratio 9.5:1 -> Vc = Vs / (CR - 1) = 644.0 / 8.5 = 75.8 cm3.  Was a hard-coded 10.0 mm (CR 7.66 with the
# exhaust-port breakthrough; 8.6 mm gave CR 9.02).  The large valve reliefs of the piston (7.2 cm3, flat-ended tilted
# cylinders) keep the fitted flat chamber shallow.  Real chamber: pent roof, not documented.
der("geom.engine.head.chamber_depth", 6.9, "mm",
    "depth such that (Vs + Vc) / Vc = engine.compression_ratio, Vc measured by engine_compression.py",
    ["engine.compression_ratio", "engine.bore", "engine.stroke", "engine.piston.compression_height"], tol=0.5,
    note="fitted to SM 1-7 CR 9.5:1 (column-cast clearance volume of build/dr650se.raw.glb); flat-chamber idealisation")
est("geom.engine.crank_chamber.clearance", 5.0, "mm", 2.0, "radial clearance of the crank-web swing (web_dia/2)",
    src="E")
est("geom.engine.crank.web_t", 22.0, "mm", 4.0, "crank web (flywheel) thickness, each side of the 71 mm web gap",
    src="E")
# left side covers
est("geom.engine.magneto_cover", {"r": 92.0, "z_out": 150.0, "lobe": [-62.0, 126.0], "lobe_r": 42.0}, "mm", 12.0,
    "LH generator (magneto) cover 11351-32E01: dome on the crank axis around the rotor (~125) and starter clutch "
    "(73T); rear-upper lobe over the starter idle gears to the starter pinion (112A drawing); lobe centre in engine-local mm (from the crank). Lobe moved from (-55, 88) r 28 to (-62, 126) r 42 by task "
    "dr-engine-internals: the starter pinion on the motor axis (-66, 147) and the idle / torque-limiter gears between "
    "it and the 73T starter-clutch gear (geom.engine.int.starter) must lie under this cover. z_out 138 -> 150 (task "
    "dr-engine-internals, kinematics check): the stator (inside the rotor cup) + its 6x30 bolts (303A ref 5) and the "
    "14x43 rotor bolt head under the 36 mm plug need ~150 (engine_exterior.json engine.width_covers 0.36 +-0.04 also "
    "points wider than the old stack)",
    src="112A")
est("geom.engine.sprocket_cover", {"r": 52.0, "z_out": 98.0}, "mm", 12.0,
    "engine-sprocket cover 11361-32E00 around the countershaft / 15T sprocket (OD 84), open to the rear for the "
    "chain, hull over the gear-shift cover below it; outer face inside the pivot plates (inner face z 102.8, frame "
    "package); r clears the magneto-cover flange", src="112A")
est("geom.engine.gear_shift_cover", {"c": [-120.0, -95.0], "a": 80.0, "b": 52.0, "z_out": 86.0}, "mm", 15.0,
    "gear-shift cover 11371-12D30 (6 bolts, gasket): LH, below / ahead of the countershaft inside the sprocket cover "
    "(c = engine-local mm; a x b = full oval lengths): the shift-shaft exit; kept outside the magneto-cover flange "
    "circle; the 6 bolt seats are not dimensioned on the fiche: cad/lib/engine_exterior_build.py searches them on "
    "rings around c (inside the case outline, outside the magneto flange, each column free of the shift drum / cam "
    "driven gear / stopper / shaft keepouts for its length, fiche 112A lengths 35 x1, 30 x4, 20 x1) and the cover "
    "face is the hull of the seats (dr-m2-fixes; seats reported in the manifest checks.gear_shift_cover_bolts)",
    src="112A")
# starter, oil pipe, breather
est("geom.engine.starter", {"axis": [-66.0, 146.0], "z": [-60.0, 44.0], "od": 58.0}, "mm", 15.0,
    "starter motor 31100-32E01 behind the cylinder on the crankcase top, axis lateral, pinion to the LH idle gear "
    "(SM 3-1 'engine center', SM 6-3 photo); axis point in engine-local mm: on the case top (y 117) between the "
    "clutch-cover top and the cylinder base, top below the carburettor float bowl (carb.position y - H/2)", src="SM")
est("geom.engine.oil_pipe", {
    "head": [-56.0, 320.0, 72.0],
    "descend": [[-100.0, 304.0, 79.0], [-116.0, 292.0, 79.0], [-116.0, 240.0, 79.0], [-110.0, 200.0, 79.0]],
    "junction": [-100.0, 140.0, 79.0], "tm": [-60.0, 62.0], "cs": [-150.0, 62.0], "cs_pad_top_y": 140.5}, "mm", 20.0,
    "PIPE,T/M&CSHAFT OIL 16480-32E10 (117A): SM 4-15 lubrication chart (cylinder-head-cover right side -> OIL PIPE -> "
    "countershaft left-side bearing / crankshaft right side) and SM 4-16 cut-away (pipe from the cam housing down the "
    "REAR of the cylinder to the crankcase top, junction, two branches): 117A drawing: union 12x27 at the top end "
    "(long rise with rubber sleeves), two 10x24 unions at the lower ends.  head = union seat on the cam-housing right "
    "face (cylinder frame w, s, z); descend = centre-line behind the rear fin tips (cylinder frame); junction = "
    "engine-local; tm / cs = engine-local (x, z) of the two 10x24 unions on the crankcase top (y from the case "
    "outline; cs on a pad, top y cs_pad_top_y).  Hidden by the carburettor on the CGI; positions estimated; tm eye kept behind the deck-slope start of the case outline (x -44); head union eye at s 320, above the cam-housing flange-bolt heads (s <= 305)",
    src="117A")
est("geom.engine.oil_pipe.od", 8.0, "mm", 1.5, "steel oil pipe OD (union 10 / 12 banjos)", src="117A")
fl = crank_frame(*px(1185.0, 925.0))
est("geom.engine.oil_filler.centre", [list(px(1185.0, 925.0))[0], list(px(1185.0, 925.0))[1], 0.0], "m", 0.004,
    "oil filler plug (112A ref 10 PLUG 20x10, O-ring 16.8) on the top of the clutch cover: cylindrical cap with a "
    "T-tab beside the '2300 ml' plate", px_=[[1185, 925]])
est("geom.engine.breather", [-140.0, 140.0, -40.0], "mm", 20.0,
    "breather cover 11317-32E00 (108A ref 15, 2 screws) on the crankcase top behind the clutch / starter, engine-local "
    "mm (hidden by the carburettor on the CGI)", src="108A")
est("geom.engine.case.outline", [["rear", -120.0], ["rear", 72.0], [-206.0, 112.0], [-172.0, 132.0], [-136.0, 141.0],
                                 [-112.0, 130.0], [-96.0, 117.0], [-44.0, 117.0], ["deck_rear"], ["deck_front"],
                                 [142.0, 96.0], [150.0, 40.0], [142.0, -42.0], [112.0, -97.0], [72.0, -127.0],
                                 [20.0, "bottom"], [-150.0, "bottom"], [-206.0, -136.0]], "mm", 10.0,
    "crankcase side outline in engine-local mm (crank origin, app axes): rear face (\"rear\") at geom.engine.case.rear_x, top "
    "over the clutch-cover flange bolts and under the starter, the cylinder-base deck (deck_rear / deck_front = base_s "
    "+-70 in the cylinder frame), front face past the RH cover (CGI outline +20) toward the front-upper mount, bottom "
    "at geom.engine.case.bottom_y; lugs to the five frame bolts are added by the generator")
est("geom.engine.case.deck_half", 70.0, "mm", 8.0, "half length (w) of the cylinder-base deck on the case", src="E")
est("geom.engine.case.fillet", 8.0, "mm", 4.0, "outline corner radius of the cases / covers", src="E")
est("geom.engine.lug", {"r": 13.0, "web": 16.0}, "mm", 4.0,
    "cast mount lugs: boss radius around the 10 mm bolt and web width to the case body", src="E")
est("geom.engine.cover.flange", {"t": 6.0, "offset": 4.0, "bolt_r": 7.0}, "mm", 2.0,
    "cover flange thickness, outline offset of the flange beyond the traced visible edge, bolt-boss radius", src="E")

meta = {
    "bike": "dr650se",
    "assembly": "engine_exterior (fitted envelope for cad/dr650se/engine_exterior.py)",
    "generated": "2026-12-17 by tools/asset-pipeline/params/dr650se/geom_engine.py (task dr-engine-exterior)",
    "units": "m for points, mm for sizes; cylinder-frame values (s along the axis from the crank, w forward-down "
             "perpendicular, z right) in mm",
    "rule": "every value estimated (tol mandatory) or derived (formula + inputs); none overrides a sourced key",
    "pxToApp": {"rearAxlePx": RA_PX, "frontAxlePx": FA_PX, "mmPerPx": round(MM_PER_PX, 5),
                "rotationDeg": round(math.degrees(cmath.phase(_A)), 4)},
    "fit": {"tiltDeg": TILT, "crank": [round(CR[0], 4), round(CR[1], 4)], "axisPoint": [round(ap[0], 4), round(ap[1], 4)],
            "clutchToCrankMm": round(math.hypot(cc[0] - CR[0], cc[1] - CR[1]) * 1000.0, 1),
            "clutchAcrossAxisMm": round(crank_frame(*cc)[1], 1), "deckHeightMm": round(deck, 2)},
    "conflicts": [
        {"keys": ["chassis.json engine.cyl_tilt_deg", "geom.engine.tilt_deg"],
         "issue": "brochure (684 px) estimate 3 +-5 deg vs the CGI fit 16 +-1 deg (fins and fin-block edges)",
         "chosen": "16 deg; build_params.py now derives engine.cyl_tilt_deg / engine.cylinder_axis from this file"},
        {"keys": ["chassis.json engine.crank_centre", "geom.engine.crank_fit"],
         "issue": "(0.837, 0.418) +-0.03 (cover top minus an estimated stack along a 3 deg axis) vs the fit "
                  f"({CR[0]:.4f}, {CR[1]:.4f}): 47 mm",
         "chosen": "the fit; build_params.py now writes engine.crank_centre = geom.engine.crank_fit"},
        {"keys": ["engine_exterior.json engine.crankcase.extent_x", "geom.engine.case.rear_x"],
         "issue": "brochure extent rear 0.544 +-0.02 would cut the swingarm pivot housing (pivot 0.5416, OD 44)",
         "chosen": "rear face 0.568 (+4 mm clearance), inside the 0.02 tol of the brochure value + housing"},
        {"keys": ["engine_exterior.json engine.crankcase.bottom_y", "geom.engine.case.bottom_y"],
         "issue": "0.273 lies below the cradle-rail top; the case sits between the rails",
         "chosen": "0.290 between the rails (the covers stay above the rails, see the bay clip in engine_case.py)"},
        {"keys": ["engine_exterior.json engine.width_covers", "geom.engine.case.half_width", "geom.engine.magneto_cover",
                  "geom.engine.clutch_cover.z_out"],
         "issue": "0.36 +-0.04 (no source) vs the stack built here (~0.29 over the covers)",
         "chosen": "the stack; flagged for an owner measurement (OWNER-MEASUREMENTS: crankcase width not found)"},
    ],
}
est("geom.engine.clutch_cover.z_out", {"dome": 152.0, "front": 128.0, "filter_boss": 134.0}, "mm", 12.0,
    "clutch cover outer faces from the bike centre plane: clutch pack (8 friction 3.0 + 8 plates) + basket ~65 mm "
    "outboard of the RH case face; engine_exterior.json clutch_cover.centre z ~0.15 (E). Dome 145 -> 152 (task "
    "dr-engine-internals): the modelled stack (20T pump drive, 61T primary driven, 8 + 8 plates at the SM thicknesses, "
    "judder washer, pressure disc, spring cups / bolts) ends at z ~147 under a 5 mm wall", src="E")
json.dump({"meta": meta, "params": R}, open(OUT, "w"), indent=1)
print(f"{OUT}: {len(R)} records; crank ({CR[0]:.4f}, {CR[1]:.4f}), tilt {TILT}, axis point ({ap[0]:.4f}, {ap[1]:.4f}); "
      f"clutch-crank {meta['fit']['clutchToCrankMm']} mm; fins {fins}")
