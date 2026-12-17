#!/usr/bin/env python3
"""Write tools/asset-pipeline/checks/dr650se.json: the rolling-chassis (Milestone M1) acceptance checks for the
assembled public/models/dr650se.glb (+ build/dr650se.raw.glb), so that

    .asset-venv/bin/python -I tools/asset-pipeline/validate.py --bike dr650se

runs every package check (front_wheel W/B/TESS, rear_wheel W/B/D/TESS, fork_steering G2-G4/F/W6/FR2/C1/TESS,
swingarm_shock S1-S4, frame G1/S1/FR1-FR3/G5/G7/TESS) on the assembled GLB, plus the bike-level checks:
  G1 wheelbase, G4 axle heights, G10 tyre contact at y = 0 (static sag rest pose), V1 one variant per scheme,
  PRES package preservation, FR3 cross-package interference at rest, KIN steering / fork / rear sweeps
  (chassis_check.py report), G7 overlay residuals at axles, pivot, steering head, seat rails (dr650se_overlay.py).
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
}
CHASSIS_REPORT = f"build/reports/{BIKE}_chassis.json"
OVERLAY_REPORT = f"build/review/{BIKE}/overlay/{BIKE}_overlay.json"
ASSEMBLY_REPORT = f"build/{BIKE}.assembly.json"

# Declared contacts between packages (mount joints whose holes / threads are not modelled in the receiving part).
# depth allowance = the engaged length of the fastener in the un-holed part (+ chord); each row names its joint.
ALLOW = [
    {"a": "brake_hose_guide_screws_rear", "b": "swingarm_arm", "mm": 8.5,
     "why": "hose-guide screws (558A) threaded into the swingarm: tapped holes not modelled in swingarm_arm (8 mm thread engagement)"},
    {"a": "caliper_bolt_rear", "b": "swingarm_arm", "mm": 8.5,
     "why": "caliper-bracket stopper bolt threaded into the swingarm lug: tapped hole not modelled in swingarm_arm"},
    {"a": "caliper_bolts_front", "b": "outer_tube_l_foot", "mm": 3.0,
     "why": "front caliper-bracket bolts threaded into the LH slider lugs: tapped holes not modelled in the fork_steering slider foot"},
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
    return json.load(open(os.path.join(PIPE, "checks", f"{BIKE}_{p}.json")))


def inline(v, src, unit="mm", tag="derived", **kw):
    return {"v": v, "unit": unit, "tag": tag, "src": src, **kw}


def main():
    cat = json.load(open(os.path.join(REPO, "src", "data", "catalog", f"{BIKE}.catalog.json")))
    dims, assemblies, allowlist = [], [], []
    dropped = []
    for pkg in PACKAGES:
        c = load(pkg)
        for a in c.get("assemblies", []):
            if a not in assemblies:
                assemblies.append(a)
        for n in c.get("allowlist", []):
            if n not in allowlist:
                allowlist.append(n)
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
    allowlist += ["hp_steer_top", "hp_steer_ground", "hp_front_contact", "hp_rear_contact", "hp_shock_lower"]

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
    out = {
        "about": "Milestone M1 (DR650SE rolling chassis) acceptance checks for public/models/dr650se.glb, generated by "
                 "tools/asset-pipeline/pilot/dr650se_checks.py from the five package checks files + the bike-level checks "
                 "(see the generator's docstring).  Package checks run unchanged on the assembled raw GLB "
                 "(build/dr650se.raw.glb) with the package name as id prefix; their cross-GLB penetration checks "
                 f"({', '.join(dropped)}) are replaced by FR3.cross_package_rest.",
        "assemblies": assemblies,
        "allowlist": allowlist,
        "chassisCheck": {
            "packages": PACKAGES,
            "manifests": {p: f"build/cad/{BIKE}/{p}/manifest.json" for p in PACKAGES},
            "spacingMm": 1.0, "epsMm": 0.2,
            "steerDeg": [-43.0, -35.0, 35.0, 43.0], "steerBottomedDeg": [-35.0, 35.0],
            "allow": ALLOW,
            "clearance": [
                {"id": "tyre_front_to_lower_bracket_bottomed", "a": ["tyre_front"], "b": ["under_bracket"],
                 "state": {"frontTravel": "bottom"}, "what": "front tyre to the lower bracket at fork bottom-out"},
                {"id": "tyre_rear_to_frame_bottomed", "a": ["tyre_rear"], "b": ["frame"],
                 "state": {"rearTravel": "bottom"}, "what": "rear tyre to the frame (rear loop / cross members) at rear bottom-out"},
                {"id": "tyre_rear_to_shock_bottomed", "a": ["tyre_rear"], "b": ["rear_shock_body", "rear_shock_reservoir"],
                 "state": {"rearTravel": "bottom"}, "what": "rear tyre to the shock at rear bottom-out"},
                {"id": "fork_to_frame_lock", "a": ["outer_tube_l_body", "outer_tube_r_body", "inner_tube_l", "inner_tube_r", "fork_boot_l", "fork_boot_r"], "b": ["frame"],
                 "state": {"steerDeg": 43.0}, "what": "fork legs to the frame at the SM steering lock (no stops modelled)"},
            ],
        },
        "dims": bike + dims,
    }
    path = os.path.join(PIPE, "checks", f"{BIKE}.json")
    json.dump(out, open(path, "w"), indent=1)
    print(f"[checks] {os.path.relpath(path, REPO)}: {len(bike)} bike + {len(dims)} package dims, dropped {dropped}")


if __name__ == "__main__":
    main()
