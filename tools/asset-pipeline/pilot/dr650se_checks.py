#!/usr/bin/env python3
"""Write tools/asset-pipeline/checks/dr650se.json: the rolling-chassis + engine (Milestones M1 + M2) acceptance checks
for the assembled public/models/dr650se.glb (+ build/dr650se.raw.glb), so that

    .asset-venv/bin/python -I tools/asset-pipeline/validate.py --bike dr650se

runs every package check (front_wheel W/B/TESS, rear_wheel W/B/D/TESS, fork_steering G2-G4/F/W6/FR2/C1/TESS,
swingarm_shock S1-S4, frame G1/S1/FR1-FR3/G5/G7/TESS; M2: engine_exterior E1-E3/FR3/TESS/COUNT, engine_internals
E4-E7 (engine_kinematics_check.py report), drivetrain D1/D2, intake / exhaust X1/G7/COUNT) on the assembled GLB, plus
the bike-level checks:
  G1 wheelbase, G4 axle heights, G10 tyre contact at y = 0 (static sag rest pose), V1 one variant per scheme,
  PRES package preservation, FR3 cross-package interference at rest, KIN steering / fork / rear sweeps
  (chassis_check.py report), G7 overlay residuals at axles, pivot, steering head, seat rails (dr650se_overlay.py),
  FLOAT detached parts, RIG the BikeModel engine rig in the bike GLB (assembly report), X1 exhaust / intake clearances
  on the assembled bike in the posed states (chassis_check.py clearance rows).
M2 package FR3 "allow" dicts (fastener thread engagement, node -> mm against any partner) become chassisCheck.allow rows
{"a": node, "b": "*"}.
Package dims keep their ids with the package as prefix ("rear_wheel.W1.rim_bead_seat_dia").  Cross-GLB checks of the
packages ("otherGlb" penetration, "externalNodes") are replaced by the bike-level FR3 check, which tests every
cross-package pair in one GLB.  The "chassisCheck" block configures chassis_check.py (declared mount contacts with
their reason, sweep angles, clearance rows).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
BIKE = "dr650se"
PACKAGES = {
    "front_wheel": "build/dr650se_front_wheel.raw.glb",
    "rear_wheel": "build/cad/dr650se/rear_wheel.glb",
    "fork_steering": "build/dr650se_fork_steering.raw.glb",
    "swingarm_shock": "build/dr650se_swingarm_shock.raw.glb",
    "frame": "build/dr650se_frame.raw.glb",
    # Milestone M2 (MODELING-PLAN 5.2 steps 7-11)
    "engine_exterior": "build/dr650se_engine_exterior.raw.glb",
    "engine_internals": "build/dr650se_engine_internals.raw.glb",
    "drivetrain": "build/dr650se_drivetrain.raw.glb",
    "intake": "build/dr650se_intake.raw.glb",
    "exhaust": "build/dr650se_exhaust.raw.glb",
    # step 15 fasteners (merged by blender/dr650se.py since the cables task) + Milestone M3 (steps 12-14)
    "fasteners": "build/dr650se_fasteners.raw.glb",
    "bodywork": "build/dr650se_bodywork.raw.glb",
    "electrical": "build/dr650se_electrical.raw.glb",
    "cables": "build/dr650se_cables.raw.glb",
}
M2 = ("engine_exterior", "engine_internals", "drivetrain", "intake", "exhaust")
M3 = ("bodywork", "electrical")       # their package FR3 allow dicts join the bike allow rows (cables: own pipeline)
# the cables / hoses / harness are checked by pilot/dr650se_cables_check.py (centreline vs radius, mount windows at the
# fittings, poses) -> left out of the mesh-pair interference / float / sweep tests (kept in "preserve")
INTERFERENCE_EXCLUDE = ["cables"]
CHASSIS_REPORT = f"build/reports/{BIKE}_chassis.json"
OVERLAY_REPORT = f"build/review/{BIKE}/overlay/{BIKE}_overlay.json"
ASSEMBLY_REPORT = f"build/{BIKE}.assembly.json"
COMPRESSION_REPORT = f"build/reports/{BIKE}_engine_compression.json"   # engine_compression.py
COVERAGE_REPORT = f"build/reports/{BIKE}_coverage.json"                  # pilot/dr650se_coverage.py
BODY_PANELS = ["frame_cover_l_445a", "frame_cover_r_445a", "frame_cover_no_1_shield_r", "frame_cover_no_2_shield_r",
               "rear_fender_body_474a", "rear_fender_front_body", "rear_fender_extension", "rear_fender_mud_guard",
               "seat_base", "seat", "fuel_tank_420a"]
# G9 coverage of the engine plates whose rows are split between the engine-exterior and engine-internals packages
# (each package check limits G9 to its own plates; on the bike every node is there; review dr-m2-review)
M2_SPLIT_PLATES = ["a_101a_gasket_set", "a_103a_cylinder_head", "a_107a_cylinder", "a_108a_crankcase",
                   "a_112a_crankcase_cover", "a_117a_oil_pipe"]

# Declared contacts between packages (mount joints whose holes / threads are not modelled in the receiving part).
# depth allowance = the engaged length of the fastener in the un-holed part (+ chord); each row names its joint.
ALLOW = [
    {"a": "brake_hose_guide_screws_rear", "b": "swingarm_arm", "mm": 8.5,
     "why": "hose-guide screws (558A) threaded into the swingarm: tapped holes not modelled in swingarm_arm (8 mm thread engagement)"},
    {"a": "caliper_bolt_rear", "b": "swingarm_arm", "mm": 8.5,
     "why": "caliper-bracket stopper bolt threaded into the swingarm lug: tapped hole not modelled in swingarm_arm"},
    {"a": "caliper_bolts_front", "b": "outer_tube_l_foot", "mm": 3.0,
     "why": "front caliper-bracket bolts threaded into the LH slider lugs: tapped holes not modelled in the fork_steering slider foot"},
    {"a": "bolt_416a", "b": "frame", "mm": 9.5,
     "why": "rear-grip front bolts (416A ref 3, M8 x 25, both sides: one instanced mesh node) threaded into the seat "
            "rail: the frame package models no weld nut / tapped hole there (25 - 16 boss = 9 mm engagement + chord)"},
    {"a": "bolt_416a_r4", "b": "frame", "mm": 12.5,
     "why": "rear-grip plate bolts (416A ref 4, M8 x 16, both sides: one instanced mesh node) threaded into the seat "
            "rail (16 - 4 plate = 12 mm, no weld nut modelled)"},
    {"a": "brake_lever_pivot_bolt", "b": "mc_body_front", "mm": 6.0,
     "why": "brake-lever pivot bolt (468A) through the master-cylinder lever lugs (537A): lug bores not modelled in mc_body_front"},
    # designed telescoping / compliant overlaps that only appear in the kinematic sweeps
    {"a": "rear_shock_body", "b": "rear_shock_shaft", "mm": 40.0,
     "why": "telescopic: the damper shaft runs inside the body; rear_shock_body is one solid casting (bore not modelled)"},
    {"a": "rear_shock_body", "b": "rear_shock_bumper", "mm": 37.1,
     "why": "bump rubber crushes against the body face at bottom-out: up to h*(1-crush_frac) = 53*(1-0.3) = 37.1 mm "
            "(geom.shock.bumper.h derived, geom.shock.bumper.crush_frac estimated +-0.1); the rig does not scale the rubber"},
    {"a": "inner_tube_l", "b": "rebound_spring_l", "mm": 2.0,
     "why": "the rebound spring compresses between the damper-rod piston and the inner tube at top-out; the rig does not scale it"},
    {"a": "inner_tube_r", "b": "rebound_spring_r", "mm": 2.0,
     "why": "the rebound spring compresses between the damper-rod piston and the inner tube at top-out; the rig does not scale it"},
]


def package_mesh_nodes(pkg):
    sys.path.insert(0, PIPE)
    from common import glb as G
    gl, _ = G.read(os.path.join(REPO, PACKAGES[pkg]))
    return sorted(n["name"] for n in gl["nodes"] if "mesh" in n)


def load(p):
    f = os.path.join(PIPE, "checks", f"{BIKE}_{p}.json")
    if not os.path.isfile(f):            # fasteners: no package checks file (its H1 rows live in the cables checks)
        return {"dims": [], "assemblies": [], "allowlist": []}
    return json.load(open(f))


def inline(v, src, unit="mm", tag="derived", **kw):
    return {"v": v, "unit": unit, "tag": tag, "src": src, **kw}


# M2 declared contacts between packages (each row names its joint; depth = engaged length in the un-holed part)
ALLOW_M2 = [
    {"a": "carburetor", "b": "intake_pipe", "mm": 3.0,
     "why": "carburettor inlet spigot pushed into the rubber PIPE,INTAKE (130A) and clamped: the rubber is squeezed by "
            "the clamp band; measured 2.5 mm overlap at rest (dr-m2-assemble rest scan), 3.0 = + 0.5 sampling margin"},
    {"a": "engine_sprocket_plate_l", "b": "drive_shaft", "mm": 2.5,
     "why": "PLATE,ENGINE SPROCKET (206A ref 33) is a splined lock plate that sits in the drive-shaft end groove: the "
            "groove is not modelled in the internals' drive_shaft (measured 2.0 mm at rest; 2.5 = + 0.5 margin)"},
    {"a": "bolt_155a", "b": "frame", "mm": 6.5,
     "why": "air-cleaner bolts 6x12 (155A ref 23) thread into the LH seat-rail / spar bosses: the tapped bosses are "
            "not modelled in the frame export (12 mm bolt - 2.5 box wall - washer = ~6 mm engagement; measured 6.0)"},
]
# float exceptions: parts whose mount partner is outside the modelled scope (each row names the missing part)
FLOAT_ALLOW = []   # M3: the fuel cock (421A) now hangs on the modelled tank, the tail / turn / licence lamps and the CDI /
#                    relays on the modelled rear fender (the M2 / electrical package exceptions are gone)


def electrical_allow_rows():
    """Pair-specific declared contacts of the electrical package vs the bike (pilot/dr650se_electrical_check.py ALLOW)."""
    sys.path.insert(0, HERE)
    import dr650se_electrical_check as EC
    return [dict(r, why=f"electrical package (pilot/dr650se_electrical_check.py ALLOW): {r['why']}") for r in EC.ALLOW]


def package_allow_rows():
    """M2 / M3 package FR3 allow dicts {node: mm} (fastener / screw-in thread engagement; bodywork bolts into frame tabs /
    weld nuts the frame package does not model) -> rows against any node; a node listed by several FR3 rows of its
    package keeps the largest allowance (each row of the package names its reason in its param src)."""
    best = {}
    for pkg in M2 + M3:
        for d in load(pkg)["dims"]:
            if d.get("measure") != "penetration":
                continue
            for n, mm in (d.get("allow") or {}).items():
                if n not in best or float(mm) > best[n][0]:
                    best[n] = (float(mm), pkg, d["id"])
    return [{"a": n, "b": "*", "mm": mm,
             "why": f"{pkg} package FR3 allow (checks/{BIKE}_{pkg}.json {cid}): declared thread engagement / un-tapped "
                    f"hole of a fastener or screw-in part (see that row's src)"} for n, (mm, pkg, cid) in sorted(best.items())]


def main():
    cat = json.load(open(os.path.join(REPO, "src", "data", "catalog", f"{BIKE}.catalog.json")))
    dims, assemblies, allowlist = [], [], []
    external = {}
    dropped = []
    for pkg in PACKAGES:
        c = load(pkg)
        for a in c.get("assemblies", []):
            if a not in assemblies:
                assemblies.append(a)
        for n in c.get("allowlist", []):
            if n not in allowlist:
                allowlist.append(n)
        for n, g in (c.get("externalNodes") or {}).items():
            # nodes of another merged package are in the bike GLB; nodes of a separate GLB (cables, electrical,
            # bodywork) stay external for the bike-level G8 as well
            if g not in PACKAGES.values() and g != f"build/{BIKE}.raw.glb":
                external[n] = g
        for d in c["dims"]:
            if d.get("measure") == "penetration" and d.get("otherGlb"):
                dropped.append(f"{pkg}.{d['id']}")
                continue
            d = dict(d)
            d["id"] = f"{pkg}.{d['id']}"
            if d.get("measure") == "penetration" and d.get("nodes", "*") == "*":
                # "*" meant every mesh node of the package GLB; in the bike GLB it would sweep every other package
                # too (their own joints are allowed in their own checks): keep the scope = this package's nodes
                d["nodes"] = package_mesh_nodes(pkg)
                d["scope"] = f"mesh nodes of the {pkg} package ({PACKAGES[pkg]}); was '*'"
            dims.append(d)
    assemblies += [a for a in M2_SPLIT_PLATES if a not in assemblies]
    # 416A rear grips are placed by the fasteners package (cad/dr650se/fasteners.py rear_grips), whose checks file
    # lists no assemblies: add it here so G8.node_set knows its nodes
    assemblies += [a for a in ["a_416a_rear_grip"] if a not in assemblies]
    allowlist += [n for n in ["hp_steer_top", "hp_steer_ground", "hp_front_contact", "hp_rear_contact", "hp_shock_lower"]
                  if n not in allowlist]

    def jv(cid, file, path, param, thr=None, **kw):
        r = {"id": cid, "measure": "json_value", "file": file, "path": path, "param": param}
        if thr is not None:
            r["thresholdMm"] = thr
        r.update(kw)
        return r

    bike = [
        {"id": "G1.wheelbase", "measure": "distance_x", "nodes": ["rig_rear_wheel", "rig_front_wheel"],
         "param": "vehicle.wheelbase", "vehicleLevel": True},
        {"id": "G4.rear_axle_y", "measure": "origin_y", "node": "rig_rear_wheel", "param": "wheel.rear.radius", "thresholdMm": 2.0},
        {"id": "G4.front_axle_y", "measure": "origin_y", "node": "rig_front_wheel", "param": "wheel.front.radius", "thresholdMm": 2.0},
        {"id": "G1.pivot_x", "measure": "origin_x", "node": "rig_swingarm", "param": "chassis.swingarm.pivot", "component": "x"},
        {"id": "G1.pivot_y", "measure": "origin_y", "node": "rig_swingarm", "param": "chassis.swingarm.pivot", "component": "y"},
        {"id": "G1.steer_top_on_axis_x", "measure": "origin_x", "node": "hp_steer_top", "param": "chassis.head.top", "component": "x"},
        {"id": "G1.countershaft_x", "measure": "origin_x", "node": "rig_countershaft", "param": "drive.countershaft", "component": "x"},
        {"id": "G1.crank_x", "measure": "origin_x", "node": "rig_crank", "param": "engine.crank_centre", "component": "x"},
        {"id": "G10.tyre_front_contact_y", "measure": "min_y", "node": "tyre_front",
         "param": inline(0.0, "MODELING-PLAN 6.2 G10: ground y = 0 under both tyres at the rest (static sag) pose"), "thresholdMm": 0.5},
        {"id": "G10.tyre_rear_contact_y", "measure": "min_y", "node": "tyre_rear",
         "param": inline(0.0, "MODELING-PLAN 6.2 G10: ground y = 0 under both tyres at the rest (static sag) pose"), "thresholdMm": 0.5},
        jv("G3.trail_from_tyre_contact", CHASSIS_REPORT, ["summary", "trailMm"], "chassis.trail", vehicleLevel=True),
        jv("V1.variant_count", ASSEMBLY_REPORT, ["export", "variantCount"],
           inline(len(cat["schemes"]), "catalogue schemes (one KHR_materials_variants entry per ColourScheme.gltfVariant, MODELING-PLAN 6.3 V1)",
                  unit="count", tag="oem-manual")),
        jv("PRES.package_nodes_unchanged", CHASSIS_REPORT, ["summary", "preserveProblems"],
           inline(0, "every package node keeps its world matrix, geometry, extras and instance ids (chassis_check.py preserve)",
                  unit="count", tag="oem-manual")),
        jv("FR3.cross_package_rest", CHASSIS_REPORT, ["summary", "restWorstExcessMm"],
           inline(0.0, "MODELING-PLAN 6.3 FR3: no interpenetration between packages in the rest pose beyond declared mount contacts"), 0.2),
        jv("KIN.steer_sweep", CHASSIS_REPORT, ["summary", "steerWorstExcessMm"],
           inline(0.0, "steering +-35 deg (task) and +-43 deg (SM 1-8 lock) incl. fork bottomed at +-35: no collision"), 0.2),
        jv("KIN.front_travel", CHASSIS_REPORT, ["summary", "frontWorstExcessMm"],
           inline(0.0, "fork top-out (-static sag) and bottom-out (260 - sag, SM 1-8): no collision"), 0.2),
        jv("KIN.rear_travel", CHASSIS_REPORT, ["summary", "rearWorstExcessMm"],
           inline(0.0, "rear top-out / mid / bottom-out from the linkage table: no collision"), 0.2),
        jv("FLOAT.detached_parts", CHASSIS_REPORT, ["summary", "floatingNodes"],
           inline(0, "pilot lesson 'parts must touch what they mount to': at rest every mesh node is joined to the frame "
                     "through parts within chassisCheck.floatGapMm (chassis_check.py float section; declared exceptions "
                     "in floatAllow)", unit="count"), 0),
        jv("KIN.rear_travel_range", CHASSIS_REPORT, ["summary", "rearTravelFromTopOutMm"], "chassis.travel.rear", vehicleLevel=True),
        jv("G7.axle_tyre_centre_max", OVERLAY_REPORT, ["summary", "tyreCentreResidualMmMax"],
           inline(0.0, "G7: model tyre-circle centre vs the CGI tyre-circle fit (scales.json), max of both axles"), 8.0),
        jv("G7.tyre_front_radius", OVERLAY_REPORT, ["axles", "front", "radiusResidualMm"],
           inline(0.0, "G7: rendered front tyre radius vs the CGI tyre fit (CGI OD 692 measured, TW41 spec OD 698.5)"), 8.0),
        jv("G7.tyre_rear_radius", OVERLAY_REPORT, ["axles", "rear", "radiusResidualMm"],
           inline(0.0, "G7: rendered rear tyre radius vs the CGI tyre fit (CGI OD 639 measured, TW42 spec OD 647.7)"), 8.0),
        jv("G7.swingarm_pivot", OVERLAY_REPORT, ["summary", "pivotMm"],
           inline(0.0, "G7: rig_swingarm vs the CGI pivot-cap centre (993, 981) px"), 8.0),
        jv("G7.steering_head_mean", OVERLAY_REPORT, ["summary", "steeringHeadMeanMm"],
           inline(0.0, "G7: fork inner-tube rear edge between the brackets, model vs CGI, mean normal distance over 6 rows"), 8.0),
        jv("G7.steering_head_angle", OVERLAY_REPORT, ["summary", "steeringHeadAngleDeg"],
           inline(0.0, "G7: fork inner-tube edge angle, model vs CGI (deg; CGI pose / sag not known, so +-1.5 deg)", unit="deg"),
           thresholdDeg=1.5),
        jv("G7.seat_rail_front_bolt", OVERLAY_REPORT, ["seatRails", 0, "dvMm"],
           inline(0.0, "G7: RH upper seat-rail centre line vs the front grab-handle bolt (CGI (570, 589) px)"), 8.0),
        jv("G7.seat_rail_rear_bolt", OVERLAY_REPORT, ["seatRails", 1, "dvMm"],
           inline(0.0, "G7: RH upper seat-rail centre line vs the rear grab-handle bolt (CGI (413.1, 578.1) px)"), 8.0),
    ]
    # ---- M2: the engine rig in the bike GLB (BikeModel contract, ARCHITECTURE.md: engine > crank, piston, conrod,
    # cams[], intakeValves[], exhaustValves[]); counts from the assembly report (blender/dr650se.py rigCounts)
    rig_src = "ARCHITECTURE.md BikeModel rig + service-data.json (SOHC 4-valve single: 1 cam, 2 intake + 2 exhaust valves)"
    for rid, n in (("engine", 1), ("crank", 1), ("piston", 1), ("conrod", 1), ("cam", 1), ("intakeValve", 2),
                   ("exhaustValve", 2)):
        bike.append(jv(f"RIG.{rid}", ASSEMBLY_REPORT, ["rigCounts", rid],
                       inline(n, rig_src, unit="count", tag="oem-manual"), 0))
    bike.append(jv("RIG.engine_params_on_engine", ASSEMBLY_REPORT, ["rigEngineParams"],
                   inline(1, "extras.engineParams (stroke, rod, valve lifts, timing) on rig_engine for pose()",
                          unit="count", tag="derived"), 0))
    # ---- M2: combustion chamber at firing TDC (engine_compression.py on build/dr650se.raw.glb; review dr-m2-review):
    # compression ratio vs SM 1-7 and no chamber column open past the closed valves (port / well breakthrough)
    bike += [
        jv("E1.compression_ratio", COMPRESSION_REPORT, ["compressionRatio"],
           inline(9.5, "SM 1-7 (pdf 14) compression ratio 9.5:1 (service-data.json engine_general); clearance volume by "
                       "column ray cast at firing TDC (piston crown + reliefs, head roof, closed valves, plugs)",
                  unit="ratio", tag="oem-manual"), threshold=0.15),
        jv("E1.chamber_leak_volume", COMPRESSION_REPORT, ["leakVolumeCm3"],
           inline(0.0, "chamber volume open into a port / well past the closed valves (columns whose roof is > 2 chamber "
                       "depths + 5 mm above the deck); <= 1.5 cm3 tolerates the valve-head pocket clearance rings (~1 cm3), "
                       "the 2026-12-17 exhaust-port breakthrough was 17 cm3", unit="cm3", tag="derived"), threshold=1.5),
    ]
    # ---- M2: X1 on the assembled bike (MODELING-PLAN 6.3 X1: >= 15 mm to bodywork and tyre at full compression)
    bike += [
        {"id": "X1.bike_exhaust_vs_tyre_rear_bottomed", "measure": "json_value", "file": CHASSIS_REPORT,
         "path": ["clearance", "exhaust_to_tyre_rear_bottomed"], "minMm": 15.0,
         "param": inline(15.0, "MODELING-PLAN 6.3 X1: exhaust clearance >= 15 mm to the tyre at full suspension compression "
                               "(rear bottom-out, swingarm kinematics), measured on the assembled bike")},
        {"id": "X1.bike_exhaust_vs_swingarm_bottomed", "measure": "json_value", "file": CHASSIS_REPORT,
         "path": ["clearance", "exhaust_to_swingarm_bottomed"], "minMm": 15.0,
         "param": inline(15.0, "X1 extension: exhaust to swingarm / shock / chain guard at rear bottom-out >= 15 mm (moving parts)")},
        {"id": "X1.bike_intake_vs_shock_bottomed", "measure": "json_value", "file": CHASSIS_REPORT,
         "path": ["clearance", "intake_to_shock_bottomed"], "minMm": 3.0,
         "param": inline(3.0, "intake boot / air box to the shock body / reservoir at rear bottom-out (moving part): > 3 mm "
                              "(the 4.1 mm package result, clearance_report.py X1.intake_vs_shock_bottom)")},
    ]
    # ---- M3 (MODELING-PLAN 5.2 steps 12-16): X1 vs the bodywork, colour variants V1 / V2, catalogue coverage
    bike += [
        {"id": "X1.bike_exhaust_vs_bodywork", "measure": "json_value", "file": CHASSIS_REPORT,
         "path": ["clearance", "exhaust_to_bodywork_rest"], "minMm": 15.0,
         "param": inline(15.0, "MODELING-PLAN 6.3 X1: exhaust clearance >= 15 mm to the bodywork (frame-mounted panels: "
                               "the rest pose is their only pose)")},
        {"id": "X1.bike_front_fender_vs_tyre_bottomed", "measure": "json_value", "file": CHASSIS_REPORT,
         "path": ["clearance", "tyre_front_to_fender_bottomed"], "minMm": 5.0,
         "param": inline(5.0, "front fender to front tyre at fork bottom-out (260 - 25 sag, SM 1-8): >= 5 mm "
                              "(bodywork package X1.front_fender_bottom_out threshold)")},
        {"id": "X1.bike_rear_bodywork_vs_tyre_bottomed", "measure": "json_value", "file": CHASSIS_REPORT,
         "path": ["clearance", "tyre_rear_to_bodywork_bottomed"], "minMm": 5.0,
         "param": inline(5.0, "rear fender / mud guard / seat base to the rear tyre at rear bottom-out: >= 5 mm "
                              "(bodywork package X1 rows' threshold)")},
        jv("V1.missing_variants", ASSEMBLY_REPORT, ["variants", "truth", "missingVariantCount"],
           inline(0, "MODELING-PLAN 6.3 V1: every catalogue scheme is a KHR_materials_variants entry", unit="count",
                  tag="oem-manual"), 0),
        jv("V1.undeclared_variant_nodes", ASSEMBLY_REPORT, ["variants", "truth", "undeclaredNodeCount"],
           inline(0, "V1: a variant changes only nodes declared for colour (bodywork alternative-group nodes, paint_frame "
                     "slot, knuckle covers, rear shock spring, wheels)", unit="count", tag="oem-manual"), 0),
        jv("V2.colour_truth", ASSEMBLY_REPORT, ["variants", "truth", "v2Mismatches"],
           inline(0, "MODELING-PLAN 6.3 V2: every mapped material's colourCode = the picked item's colour suffix (2021) or "
                     "the scheme's allocation row (period catalogue / brochure / CGI, slot paint_body)", unit="count",
                  tag="oem-manual"), 0),
        {"id": "COV.m3_non_hardware_bound", "measure": "json_value", "file": COVERAGE_REPORT,
         "path": ["nonHardware", "boundPct"], "minMm": 90.0,
         "param": inline(90.0, "MODELING-PLAN 5.3 item 9 (M3): >= 90 % of the applicable non-hardware catalogue items bound "
                               "(pilot/dr650se_coverage.py; % in the mm field)", unit="pct", tag="oem-manual")},
    ]
    out = {
        "about": "Milestones M1 + M2 + M3 (DR650SE rolling chassis + engine, intake, exhaust, drivetrain) acceptance checks for "
                 "public/models/dr650se.glb, generated by tools/asset-pipeline/pilot/dr650se_checks.py from the ten package "
                 "checks files + the bike-level checks "
                 "(see the generator's docstring).  Package checks run unchanged on the assembled raw GLB "
                 "(build/dr650se.raw.glb) with the package name as id prefix; their cross-GLB penetration checks "
                 f"({', '.join(dropped)}) are replaced by FR3.cross_package_rest.",
        "assemblies": assemblies,
        "allowlist": allowlist,
        "externalNodes": dict(sorted(external.items())),
        "chassisCheck": {
            "packages": PACKAGES,
            "manifests": {p: f"build/cad/{BIKE}/{p}/manifest.json" for p in PACKAGES},
            "spacingMm": 1.0, "epsMm": 0.2,
            "steerDeg": [-43.0, -35.0, 35.0, 43.0], "steerBottomedDeg": [-35.0, 35.0],
            "interferenceExclude": INTERFERENCE_EXCLUDE,
            "allow": ALLOW + ALLOW_M2 + electrical_allow_rows() + package_allow_rows(),
            "floatGapMm": 1.0, "floatAllow": FLOAT_ALLOW,
            "clearance": [
                {"id": "tyre_front_to_lower_bracket_bottomed", "a": ["tyre_front"], "b": ["under_bracket"],
                 "state": {"frontTravel": "bottom"}, "what": "front tyre to the lower bracket at fork bottom-out"},
                {"id": "tyre_rear_to_frame_bottomed", "a": ["tyre_rear"], "b": ["frame"],
                 "state": {"rearTravel": "bottom"}, "what": "rear tyre to the frame (rear loop / cross members) at rear bottom-out"},
                {"id": "tyre_rear_to_shock_bottomed", "a": ["tyre_rear"], "b": ["rear_shock_body", "rear_shock_reservoir"],
                 "state": {"rearTravel": "bottom"}, "what": "rear tyre to the shock at rear bottom-out"},
                {"id": "exhaust_to_tyre_rear_bottomed", "a": package_mesh_nodes("exhaust"), "b": ["tyre_rear"],
                 "state": {"rearTravel": "bottom"}, "what": "X1: exhaust (header, muffler, covers, mounts) to the rear tyre at rear bottom-out"},
                {"id": "exhaust_to_swingarm_bottomed", "a": package_mesh_nodes("exhaust"),
                 "b": ["swingarm_arm", "rear_shock_body", "rear_shock_reservoir", "chain_case", "chain_guide"],
                 "state": {"rearTravel": "bottom"}, "what": "X1: exhaust to the swingarm / shock / chain guard at rear bottom-out"},
                {"id": "intake_to_shock_bottomed", "a": package_mesh_nodes("intake"),
                 "b": ["rear_shock_body", "rear_shock_reservoir", "rear_shock_adjuster", "swingarm_arm"],
                 "state": {"rearTravel": "bottom"}, "what": "intake (boot, air box) to the shock / swingarm at rear bottom-out"},
                {"id": "fork_to_frame_lock", "a": ["outer_tube_l_body", "outer_tube_r_body", "inner_tube_l", "inner_tube_r", "fork_boot_l", "fork_boot_r"], "b": ["frame"],
                 "state": {"steerDeg": 43.0}, "what": "fork legs to the frame at the SM steering lock (no stops modelled)"},
                # M3: X1 against the bodywork (MODELING-PLAN 6.3 X1: >= 15 mm to bodywork at full compression; the
                # bodywork is frame-mounted, so the rear bottom-out pose only moves the swingarm side)
                {"id": "exhaust_to_bodywork_rest", "a": package_mesh_nodes("exhaust"), "b": BODY_PANELS,
                 "state": {}, "what": "X1: exhaust to the bodywork panels (side covers, rear fender, seat base) at rest"},
                {"id": "tyre_front_to_fender_bottomed", "a": ["tyre_front"], "b": ["front_fender_451a"],
                 "state": {"frontTravel": "bottom"}, "what": "front tyre to the front fender at fork bottom-out (BW / X1)"},
                {"id": "tyre_rear_to_bodywork_bottomed", "a": ["tyre_rear"],
                 "b": ["rear_fender_body_474a", "rear_fender_front_body", "rear_fender_mud_guard", "rear_fender_extension", "seat_base"],
                 "state": {"rearTravel": "bottom"}, "what": "rear tyre to the rear fender / mud guard / seat base at rear bottom-out"},
            ],
        },
        "dims": bike + dims,
    }
    path = os.path.join(PIPE, "checks", f"{BIKE}.json")
    json.dump(out, open(path, "w"), indent=1)
    print(f"[checks] {os.path.relpath(path, REPO)}: {len(bike)} bike + {len(dims)} package dims, dropped {dropped}")


if __name__ == "__main__":
    main()
