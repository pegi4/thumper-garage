#!/usr/bin/env python3
"""Validate the NX650 parameter tables (MODELING-PLAN stage 0.3 gate + G1-G4/F3/D2/E checks).

Run: python3 -I tools/asset-pipeline/params/nx650/validate_params.py [--report build/reports/params-nx650.json]
Exit code 1 if any hard check fails. Residuals of derived vs published values are printed.
"""
import json
import math
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
TAGS = {"oem-manual", "oem-brochure", "aftermarket-spec", "owner-measured", "derived", "estimated"}

DIMS = {e["key"]: e for e in json.load(open(os.path.join(REPO, "research/nx650/dimensions.json")))["entries"]}
SD = json.load(open(os.path.join(REPO, "research/nx650/service-data.json")))["sections"]
XRL = {e["key"]: e for e in json.load(open(os.path.join(REPO, "research/xr650l/dimensions.json")))["entries"]}

results = []


def check(cid, ok, detail, hard=True):
    results.append({"id": cid, "pass": bool(ok), "hard": hard, "detail": detail})


tables = {}
for fn in sorted(os.listdir(HERE)):
    if fn.endswith(".json") and fn not in ("keymap.json", "errata.json"):
        tables[fn[:-5]] = {k: v for k, v in json.load(open(os.path.join(HERE, fn))).items() if not k.startswith("_")}
union = {}
for t, recs in tables.items():
    for k, r in recs.items():
        union.setdefault(k, []).append((t, r))

# ── 1. record schema ──
bad = []
for t, recs in tables.items():
    for k, r in recs.items():
        errs = []
        if "value" not in r: errs.append("no value")
        if not r.get("unit"): errs.append("no unit")
        if r.get("tag") not in TAGS: errs.append(f"tag {r.get('tag')}")
        if not isinstance(r.get("source"), dict) or not r["source"].get("doc"): errs.append("no source.doc")
        if not isinstance(r.get("verified"), bool): errs.append("verified not bool")
        if r.get("tag") == "estimated" and not isinstance(r.get("tol"), (int, float)): errs.append("estimated without numeric tol")
        if r.get("tag") == "derived" and not (r.get("formula") or r["source"].get("refs")): errs.append("derived without formula/refs")
        if errs: bad.append(f"{t}:{k}: {', '.join(errs)}")
check("schema", not bad, bad or f"{sum(len(v) for v in tables.values())} records OK")

# ── 2. source refs resolve ──
unres = []
for t, recs in tables.items():
    for k, r in recs.items():
        for ref in r["source"].get("refs", []):
            if ref.startswith("dimensions.json#"):
                ok = ref.split("#", 1)[1] in DIMS
            elif ref.startswith("service-data.json#"):
                m = re.match(r"service-data.json#sections\.(\w+)\[(\d+)\]$", ref)
                ok = bool(m) and m.group(1) in SD and int(m.group(2)) < len(SD[m.group(1)])
            elif ref.startswith("xr650l:dimensions.json#"):
                ok = ref.split("#", 1)[1] in XRL
            elif ref.startswith("parts.json#"):
                ok = True
            elif ref.startswith("raw:"):
                ok = os.path.exists(os.path.join(REPO, ref[4:]))
            else:
                ok = False
            if not ok: unres.append(f"{t}:{k} -> {ref}")
check("source_refs_resolve", not unres, unres or "all refs resolve")

# ── 3. duplicates consistent ──
dup_bad = [k for k, lst in union.items() if len({json.dumps(r["value"]) for _, r in lst}) > 1]
check("duplicate_keys_consistent", not dup_bad, dup_bad or f"{sum(1 for l in union.values() if len(l) > 1)} keys duplicated across tables, all equal")

# ── 4. hard-point key set (DATA-MODEL 4.6 + task list) ──
REQUIRED = ["vehicle.wheelbase", "vehicle.length", "vehicle.width", "vehicle.height",
            "chassis.caster_deg", "chassis.trail", "chassis.fork_offset_total", "chassis.clamp_offset", "chassis.fork_spacing",
            "chassis.head.top", "chassis.head.bottom", "chassis.swingarm.pivot", "chassis.swingarm.length",
            "chassis.shock.eye_upper", "chassis.shock.eye_lower", "chassis.shock.eye_to_eye",
            "engine.crank_centre", "engine.cyl_tilt_deg", "engine.bore", "engine.stroke", "engine.rod_cc",
            "drive.countershaft", "drive.sprocket.front.teeth", "drive.sprocket.rear.teeth", "drive.chain.pitch", "drive.chain.links",
            "wheel.front.tyre.od", "wheel.rear.tyre.od"]
for w in ("front", "rear"):
    REQUIRED += [f"wheel.{w}.rim.bead_seat_dia", f"wheel.{w}.rim.width", f"wheel.{w}.spokes", f"wheel.{w}.hub_to_rim_offset",
                 f"brake.{w}.disc.od", f"brake.{w}.disc.id", f"brake.{w}.disc.thk", f"brake.{w}.disc.bolts", f"brake.{w}.disc.bolt_pcd",
                 f"wheel.{w}.axle", f"wheel.{w}.radius"]
REQUIRED += ["rider.seat_low_point", "rider.footpeg", "rider.grip",
             "layout.side.chain", "layout.side.disc_front", "layout.side.disc_rear", "layout.side.exhaust",
             "lamp.head.centre", "lamp.tail.centre", "exhaust.outlet_r", "fuel.tank.top", "chassis.steering_axis.ground"]
missing = [k for k in REQUIRED if k not in union]
check("hardpoint_keys_present", not missing, missing or f"{len(REQUIRED)} required keys present")
CH_REQ = ["wheel.rear.axle", "wheel.front.axle", "chassis.head.top", "chassis.head.bottom", "chassis.caster_deg", "chassis.trail",
          "chassis.fork_offset_total", "chassis.swingarm.pivot", "chassis.shock.eye_upper", "chassis.shock.eye_lower", "drive.countershaft",
          "engine.crank_centre", "rider.footpeg", "rider.seat_low_point", "rider.grip", "lamp.head.centre", "lamp.tail.centre",
          "exhaust.outlet_r", "fuel.tank.top", "vehicle.wheelbase", "wheel.front.radius", "wheel.rear.radius"]
check("chassis_json_hardpoints", all(k in tables["chassis"] for k in CH_REQ), [k for k in CH_REQ if k not in tables["chassis"]] or "chassis.json carries all task hard points")
est_no_tol = [k for k, lst in union.items() for _, r in lst if r["tag"] == "estimated" and "tol" not in r]
check("estimated_have_tol", not est_no_tol, est_no_tol or f"{sum(1 for l in union.values() if l[0][1]['tag']=='estimated')} estimated keys all carry tol")

# ── 5. geometry residuals ──
V = lambda k: union[k][0][1]["value"]
FA, RA = V("wheel.front.axle"), V("wheel.rear.axle")
HT, HB = V("chassis.head.top"), V("chassis.head.bottom")
wb_model = (FA[0] - RA[0]) * 1000
check("G1_wheelbase_EU", abs(wb_model - 1442) <= 1.0, f"axles {wb_model:.1f} vs 1442 ((c) 1993 OM = 1991-on 47T/110 drivetrain, NEW-NX4): residual {wb_model-1442:+.1f} mm (tol 1)")
check("G1_wheelbase_1990_info", True, f"vs 1435 ((c) 1990 OM / US SM, 45T/108): residual {wb_model-1435:+.1f} mm; chain-derived axle shift 15/45/108 -> 15/47/110 = "
      f"{V('drive.centre_distance.taut') - V('drive.centre_distance.taut_1990'):.2f} mm", hard=False)
ang = math.degrees(math.atan2(HT[0] - HB[0], -(HT[1] - HB[1]))) * -1
caster_model = math.degrees(math.atan2(-(HT[0] - HB[0]), HT[1] - HB[1]))
check("G2_caster", abs(caster_model - 28.5) <= 0.1, f"head points give {caster_model:.3f} deg vs 28.5: residual {caster_model-28.5:+.3f} (tol 0.1)")
xg = HB[0] + HB[1] * math.tan(math.radians(caster_model))
trail_model = (xg - FA[0]) * 1000
check("G3_trail_EU", abs(trail_model - 115) <= 1.0, f"axis ground x {xg:.4f}, trail {trail_model:.2f} vs OM 115: residual {trail_model-115:+.2f} mm (tol 1)")
check("G3_trail_US_info", True, f"vs US SM 117: residual {trail_model-117:+.2f} mm (US wheelbase/trail pair, informational)", hard=False)
# trail re-derived purely from published offset + radius (closure of the derivation chain)
Rf = V("wheel.front.radius")
off = V("chassis.fork_offset_total")
c = math.radians(28.5)
trail_from_offset = (Rf * math.sin(c) - off) / math.cos(c)
check("trail_from_offset_closure", abs(trail_from_offset - 115) <= 0.1, f"(R sin c - offset)/cos c = {trail_from_offset:.2f} mm")
# perpendicular axle->axis distance
dx, dy = HT[0] - HB[0], HT[1] - HB[1]
L = math.hypot(dx, dy)
perp = abs((FA[0] - HB[0]) * dy - (FA[1] - HB[1]) * dx) / L * 1000
check("F3_fork_offset", abs(perp - 64.8) <= 1.0, f"axle-to-axis {perp:.2f} mm vs derived 64.8 (tol 1)")
FT = V("chassis.fork_tube.top")
perp_ft = abs((FT[0] - FA[0]) * dy - (FT[1] - FA[1]) * dx) / L * 1000
check("fork_tube_parallel_axis", perp_ft <= 0.5, f"fork-tube top lies {perp_ft:.2f} mm off the axle-parallel line")
check("G4_axle_heights", abs(FA[1] * 1000 - Rf) <= 2 and abs(RA[1] * 1000 - V("wheel.rear.radius")) <= 2,
      f"front {FA[1]*1000:.1f}/{Rf}, rear {RA[1]*1000:.1f}/{V('wheel.rear.radius')}")
# sensitivity: published trail vs photo loaded radius
tr_loaded = (337 * math.sin(c) - off) / math.cos(c)
check("trail_loaded_radius_info", True, f"with PHOTO91 loaded radius 337 mm and the same offset, trail would be {tr_loaded:.1f} mm (OEM figures are unladen)", hard=False)
# swingarm
P = V("chassis.swingarm.pivot")
sal = math.hypot(P[0] - RA[0], P[1] - RA[1]) * 1000
check("swingarm_length", abs(sal - V("chassis.swingarm.length")) < 0.5, f"{sal:.1f} vs record {V('chassis.swingarm.length')}; SHEET 517")
# shock
SU, SL = V("chassis.shock.eye_upper"), V("chassis.shock.eye_lower")
e2e = math.hypot(SU[0] - SL[0], SU[1] - SL[1]) * 1000
check("shock_eye_to_eye", abs(e2e - V("chassis.shock.eye_to_eye")) < 0.5 and e2e > 237.5 + 80, f"{e2e:.1f} mm (> spring 237.5 + 80)")
# D2 chain
CS = V("drive.countershaft")
Cd = math.hypot(CS[0] - RA[0], CS[1] - RA[1]) * 1000
p = 15.875
n1, n2 = V("drive.sprocket.front.teeth"), V("drive.sprocket.rear.teeth")
links = 2 * Cd / p + (n1 + n2) / 2 + ((n2 - n1) / (2 * math.pi)) ** 2 * p / Cd
check("D2_chain_links", abs(links - V("drive.chain.links")) <= 1.0, f"countershaft-axle {Cd:.1f} mm -> {links:.2f} links vs {V('drive.chain.links')} (tol 1 pitch)")
links_sheet = 2 * math.hypot(0.585, 0.39 - RA[1]) * 1000 / p + 31 + ((32) / (2 * math.pi)) ** 2 * p / (math.hypot(0.585, 0.39 - RA[1]) * 1000)
check("D2_sheet_countershaft_info", True, f"old SHEET EST (0.585,0.39) would need {links_sheet:.1f} links (fails D2) -> replaced", hard=False)
pdf, pdr = V("drive.sprocket.front.pitch_dia"), V("drive.sprocket.rear.pitch_dia")
check("D1_pitch_dia", abs(pdf - p / math.sin(math.pi / 15)) < 0.05 and abs(pdr - p / math.sin(math.pi / 47)) < 0.05, f"15T {pdf}, 47T {pdr}")
fr = V("drive.final.ratio")
check("final_ratio", abs(n2 / n1 - fr) < 0.002, f"{n2}/{n1} = {n2/n1:.4f} vs OM {fr}")
# engine
B, S = V("engine.bore"), V("engine.stroke")
disp = math.pi / 4 * B ** 2 * S / 1000
check("E1_displacement", abs(disp - V("engine.displacement")) < 0.5, f"pi/4 B^2 S = {disp:.2f} cm3 vs 644.0")
CR = V("engine.crank_centre")
ax = V("engine.cylinder_axis")
check("E2_cyl_axis", abs(math.degrees(math.atan2(ax[0], ax[1])) - 15) < 0.05, f"axis tilt {math.degrees(math.atan2(ax[0], ax[1])):.3f} deg")
pin_tdc = [CR[0] + ax[0] * (V("engine.rod_cc") + S / 2) / 1000, CR[1] + ax[1] * (V("engine.rod_cc") + S / 2) / 1000]
hc = V("engine.head_cover.top")
dist = math.hypot(CR[0] + ax[0] * 0.39 - hc[0], CR[1] + ax[1] * 0.39 - hc[1]) * 1000
check("engine_head_top_consistency", dist <= 30, f"crank+0.39m along axis is {dist:.1f} mm from the head-cover top EST (tol 30); wrist pin at TDC {pin_tdc[0]:.4f},{pin_tdc[1]:.4f}", hard=False)
gc = V("vehicle.ground_clearance") / 1000
check("crank_above_ground_clearance", CR[1] - gc > 0.13, f"crank {CR[1]} m is {1000*(CR[1]-gc):.0f} mm above the skid plate (crank web radius ~ 75 + case wall)", hard=False)
# length
fm, rm = V("body.front_most"), V("body.rear_most")
check("G5_length", abs((fm[0] - rm[0]) * 1000 - 2185) <= 1, f"{(fm[0]-rm[0])*1000:.1f} vs OM 2185")
# layout
lay = {k: V(k) for k in ("layout.side.chain", "layout.side.disc_front", "layout.side.disc_rear", "layout.side.exhaust")}
check("G6_layout", lay == {"layout.side.chain": "L", "layout.side.disc_front": "L", "layout.side.disc_rear": "R", "layout.side.exhaust": "LR"}
      and V("drive.countershaft")[2] < 0, f"{lay}; countershaft z {V('drive.countershaft')[2]} (chain -Z per ARCHITECTURE.md)")
fp, gp = V("rider.footpeg"), V("rider.grip")
check("right_side_points_positive_z", fp[2] > 0 and gp[2] > 0 and V("exhaust.outlet_r")[2] > 0, "footpeg/grip/exhaust_r on +Z (right)")
disc_pcd = V("brake.front.disc.bolt_pcd")
check("B2_front_disc_pcd_geometry", V("brake.front.disc.id") < disc_pcd - 10 < disc_pcd + 10 < V("brake.front.disc.od"),
      f"bolt holes (d10) on PCD {disc_pcd} sit between bore {V('brake.front.disc.id')} and OD {V('brake.front.disc.od')}; adjacent chord {disc_pcd*math.sin(math.pi/4):.1f} vs NG A=118")

# ── 5b. merge-nx650 cross-checks (FOLLOWUP / OWNER-MEASUREMENTS 2026-12-16) ──
check("tank_1990_91", V("fuel.tank.capacity") == 13.0, f"fuel.tank.capacity {V('fuel.tank.capacity')} L ((c) 1990 OM, tank 17510-MN9-872 1990-91)")
check("height_1990_OM", abs(V("vehicle.height") - 1220) < 0.5 and abs(V("body.windscreen.top")[1] * 1000 - V("vehicle.height")) < 0.5,
      f"height {V('vehicle.height')}, windscreen top y {V('body.windscreen.top')[1]}")
check("rims_type_approval", abs(V("wheel.front.rim.width") - 1.85 * 25.4) < 0.01 and abs(V("wheel.rear.rim.width") - 2.50 * 25.4) < 0.01,
      f"front {V('wheel.front.rim.width')} mm (1.85 in), rear {V('wheel.rear.rim.width')} mm (2.50 in)")
rpcd, rid, rod_, rh = V("brake.rear.disc.bolt_pcd"), V("brake.rear.disc.id"), V("brake.rear.disc.od"), V("brake.rear.disc.bolt_hole_dia")
check("B2_rear_disc_pcd_geometry", rid < rpcd - rh < rpcd + rh < rod_ - 2 * 25,
      f"holes d{rh} on PCD {rpcd} between bore {rid} and a >=25 mm pad track below OD {rod_}; chord reading (PCD {125*math.sqrt(2):.1f}) would leave "
      f"{(rod_ - 125*math.sqrt(2) - rh) / 2:.1f} mm")
check("front_disc_pcd_ebc", V("brake.front.disc.bolt_pcd") == 166.0, "166 = EBC MD6010D 'PCD 166 mm' (203.7 in dimensions.json rejected)")
hl, stem = V("chassis.head.length"), V("steering.stem.length")
check("head_length_vs_stem", hl + 25 + 12 <= stem + 0.5, f"head {hl} + top bridge 25 + nuts 12 = {hl+37:.0f} <= owner stem {stem}", hard=False)
HT_, HB_ = V("chassis.head.top"), V("chassis.head.bottom")
check("head_points_length", abs(math.hypot(HT_[0] - HB_[0], HT_[1] - HB_[1]) * 1000 - hl) < 0.5, f"|head.top - head.bottom| = {math.hypot(HT_[0]-HB_[0], HT_[1]-HB_[1])*1000:.1f} vs {hl}")
check("rod_cc_prox", V("engine.rod_cc") == 132.0, "132.00 ProX 03.1660 + crank 13000-MN9-000 identity")
check("header_od_owner", V("exhaust.header.od") == 28.0 and V("exhaust.header.od_after_neck") == 27.0, "header 28 -> 27 mm (scrambler)")
check("fork_od_sealkit", V("fork.tube.od") == 41.0 and V("fork.slider.od") > 54 + 2 * 2.5, f"tube 41 (seal 41x54); slider OD {V('fork.slider.od')} > seal bore 54 + 2x2.5 wall")

# rear suspension: S2 / S3 (MODELING-PLAN 6) with a planar Pro-Link simulation, independent of build_params.py
def _rot(p, c, a):
    dx, dy = p[0] - c[0], p[1] - c[1]
    return (c[0] + dx * math.cos(a) - dy * math.sin(a), c[1] + dx * math.sin(a) + dy * math.cos(a))


def _circ(c1, r1, c2, r2, near):
    d = math.hypot(c2[0] - c1[0], c2[1] - c1[1])
    if d > r1 + r2 or d < abs(r1 - r2):
        return None
    a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
    h = math.sqrt(max(r1 * r1 - a * a, 0))
    mx, my = c1[0] + a * (c2[0] - c1[0]) / d, c1[1] + a * (c2[1] - c1[1]) / d
    px, py = -(c2[1] - c1[1]) / d, (c2[0] - c1[0]) / d
    s1, s2 = (mx + h * px, my + h * py), (mx - h * px, my - h * py)
    return s1 if math.dist(s1, near) < math.dist(s2, near) else s2


SU2 = V("chassis.shock.eye_upper")[:2]; SL2 = V("chassis.shock.eye_lower")[:2]
AF2 = V("linkage.arm_frame_pivot")[:2]; AR2 = V("linkage.arm_rod_joint")[:2]; LS2 = V("linkage.rod_swingarm_joint")[:2]
P2 = P[:2]; RA2 = RA[:2]
LSA = math.dist(P2, RA2)
a_fr, a_fs, a_rs, rodL = math.dist(AF2, AR2), math.dist(AF2, SL2), math.dist(AR2, SL2), math.dist(AR2, LS2)


def shock_len_at(dy):
    """axle raised by dy (m) from the static pose -> (shock eye distance m, points)"""
    th0 = math.asin((RA2[1] - P2[1]) / LSA)
    th = math.asin((RA2[1] + dy - P2[1]) / LSA)
    ls = _rot(LS2, P2, th0 - th)
    r = _circ(AF2, a_fr, ls, rodL, AR2)
    if r is None:
        return None
    b = math.atan2(r[1] - AF2[1], r[0] - AF2[0]) - math.atan2(AR2[1] - AF2[1], AR2[0] - AF2[0])
    sl = _rot(SL2, AF2, b)
    return math.dist(SU2, sl), {"LS": ls, "AR": r, "SL": sl}


free, stroke, sag = V("shock.eye_to_eye_free"), V("shock.stroke"), V("suspension.rear.static_sag")
L_static = shock_len_at(0.0)[0] * 1000
check("S2_shock_static", abs(L_static - V("chassis.shock.eye_to_eye")) < 0.5 and abs(L_static - V("shock.eye_to_eye_static")) <= 2.0,
      f"static mount distance {L_static:.1f} mm vs shock.eye_to_eye_static {V('shock.eye_to_eye_static')} (tol 2); free {free}, static compression {free - L_static:.1f} mm")
# find axle positions where the shock is at full extension (free) and full compression (free - stroke)
def solve(target_mm, lo, hi):
    f = lambda dy: shock_len_at(dy)[0] * 1000 - target_mm
    a, b = lo, hi
    fa = f(a)
    for _ in range(80):
        m = (a + b) / 2
        fm = f(m)
        if (fm > 0) == (fa > 0):
            a, fa = m, fm
        else:
            b = m
    return (a + b) / 2
dy_top = solve(free, -0.08, 0.0)
dy_bot = solve(free - stroke, 0.0, 0.26)
travel = (dy_bot - dy_top) * 1000
check("S3_travel_through_stroke", abs(travel - V("suspension.rear.travel")) <= 10.0,
      f"axle {dy_top*1000:+.1f} mm at top-out ({free}) .. {dy_bot*1000:+.1f} mm at full bump ({free - stroke:.1f}): travel {travel:.1f} vs OEM 195 (tol 10, linkage points estimated); "
      f"static sag {-dy_top*1000:.1f} vs {sag} EST")
lens = [shock_len_at(dy_top + i * (dy_bot - dy_top) / 20)[0] * 1000 for i in range(21)]
mono = all(b < a for a, b in zip(lens, lens[1:]))
lev = [((dy_bot - dy_top) / 20 * 1000) / (a - b) for a, b in zip(lens, lens[1:])]
check("S3_rising_rate", mono and lev[0] > lev[-1], f"shock shortens monotonically; wheel/shock ratio {lev[0]:.2f} (top) -> {lev[-1]:.2f} (bump), mean {travel/stroke:.2f} "
      f"(FOLLOWUP DER 195/57.5 = 3.39)")
check("shock_fits_mounts", min(lens) >= free - stroke - 0.5 and max(lens) <= free + 0.5 and free - L_static >= 0,
      f"mount distance {min(lens):.1f}..{max(lens):.1f} over the travel stays inside the shock {free - stroke:.1f}..{free}; static {L_static:.1f}")
own = V("linkage.arm.eye_spacing")
arm = sorted([a_fr * 1000, a_fs * 1000, a_rs * 1000])
check("linkage_arm_vs_owner", all(abs(x - y) <= 1.0 for x, y in zip(arm, sorted(own.values()))),
      f"arm eyes frame-rod {a_fr*1000:.1f}, frame-shock {a_fs*1000:.1f}, rod-shock {a_rs*1000:.1f} vs owner {own}")
check("linkage_rod_length", abs(rodL * 1000 - V("linkage.rod.length")) < 0.5, f"rod {rodL*1000:.1f} mm")
_pd = lambda p, a, b: abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / math.dist(a, b)
clr = min(_pd(P2, SU2, shock_len_at(dy_top + i * (dy_bot - dy_top) / 20)[1]["SL"]) for i in range(21)) * 1000
check("shock_clears_pivot", clr >= 45.0, f"min distance swingarm-pivot axis -> shock centreline over the travel {clr:.1f} mm (>= 45: pivot boss ~22 + damper body ~23)", hard=False)

# ── 6. geometry.js ──
gjs = os.path.join(HERE, "geometry.js")
src_bm = open(os.path.join(REPO, "src/core/bike-model.js")).read()
gblock = re.search(r"this\.geometry = \{(.*?)\n    \};", src_bm, re.S).group(1)
gfields = re.findall(r"^\s*(\w+):", gblock, re.M)
eblock = re.search(r"this\.engineParams = \{(.*?)\n    \};", src_bm, re.S).group(1)
efields = re.findall(r"(\w+):", re.sub(r"//.*", "", eblock))
try:
    out = subprocess.run(["node", "--input-type=module", "-e",
                          f"import * as m from '{gjs}'; console.log(JSON.stringify({{g: m.NX650_GEOMETRY, e: m.NX650_ENGINE, p: m.NX650_PROVENANCE}}))"],
                         capture_output=True, text=True, timeout=30, check=True).stdout
    js = json.loads(out)
    miss_g = [f for f in gfields if f not in js["g"]]
    miss_e = [f for f in efields if f not in js["e"]]
    check("geometry_js_fields", not miss_g and not miss_e, {"missingGeometry": miss_g, "missingEngine": miss_e, "contractGeometry": gfields, "contractEngine": efields})
    g = js["g"]
    agree = (g["frontAxle"] == FA and g["rearAxle"] == RA and g["swingarmPivot"] == P and abs(g["wheelbase"] * 1000 - wb_model) < 1e-6
             and abs(g["trail"] * 1000 - 115) < 1e-9 and g["rakeDeg"] == 28.5 and js["e"]["crankCenter"] == CR)
    check("geometry_js_matches_tables", agree, "geometry.js values equal chassis.json")
    noprov = [f for f in list(js["g"]) + ["engine." + f for f in js["e"]] if f not in js["p"]]
    check("geometry_js_provenance", not noprov, noprov or "every exported field has provenance")
    est = [f for f, pv in js["p"].items() if pv["tag"] == "estimated" and "tol" not in pv]
    check("geometry_js_estimated_tol", not est, est or "estimated fields carry tol")
except Exception as ex:  # node missing or module error
    check("geometry_js_import", False, repr(ex))

hard_fail = [r for r in results if r["hard"] and not r["pass"]]
for r in results:
    flag = "PASS" if r["pass"] else ("FAIL" if r["hard"] else "WARN")
    d = r["detail"] if isinstance(r["detail"], str) else json.dumps(r["detail"])[:300]
    print(f"{flag:4} {r['id']}: {d}")
print(f"\n{len(results) - len(hard_fail)}/{len(results)} checks pass" + (f"; HARD FAILURES: {[r['id'] for r in hard_fail]}" if hard_fail else ""))
if "--report" in sys.argv:
    rp = sys.argv[sys.argv.index("--report") + 1]
    os.makedirs(os.path.dirname(os.path.abspath(rp)), exist_ok=True)
    json.dump({"bike": "nx650", "checks": results}, open(rp, "w"), indent=1)
sys.exit(1 if hard_fail else 0)
