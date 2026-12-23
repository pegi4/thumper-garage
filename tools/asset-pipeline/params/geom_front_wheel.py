#!/usr/bin/env python3
"""Pilot modelling inputs for the front wheel + brake (MODELING-PLAN work packages 4 and 6).

Writes tools/asset-pipeline/params/<bike>/_geom_front_wheel.json for dr650se and xr650r.

These are the geometry numbers the research has NO figure for (hub flange PCD, rim section, caliper
envelope, ...). Each one is tagged `estimated` with a +- tolerance and says where the estimate comes
from:
  photo   measured on the calibrated side image (research/_3d-references/ortho/scales.json:
          DR650SE CGI 2027 1.0954 mm/px, XR650R studio photo 2.87 mm/px) at the axle plane
  fiche   read from the parts-book exploded view (topology, counts, sides; no scale)
  EST     engineering estimate (typical proportion for the part type), wide tolerance
Values that follow from sourced parameters are tagged `derived` and list their inputs + formula.
Nothing here overrides a sourced value in the params agents' tables; conflicts are listed in
`conflicts` instead.

Run:  python3 -I tools/asset-pipeline/params/geom_front_wheel.py      (stdlib only)
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))

DOCS = {
    "dr650se": {
        "photo": {"doc": "CGI-2027-GY8-R", "url": "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png",
                  "note": "Suzuki USA 2027 CGI side view, 1.0954 mm/px at the axle plane (scales.json)"},
        "fiche": {"doc": "SUZ-PC-M1-E24", "note": "FIG.530A / 535A / 537A exploded views (research/dr650se/fiche/M1_53*)"},
    },
    "xr650r": {
        "photo": {"doc": "PRESS-XR650R-R", "url": "research/_3d-references/ortho/xr650r_mcspecs_right_studio.jpg",
                  "note": "Honda press photo 800 px, 2.87 mm/px at the axle plane (scales.json); coarse"},
        "fiche": {"doc": "FICHE-AU-2004", "note": "F-10 FRONT WHEEL / F-9-1 FRONT BRAKE CALIPER (research/xr650r/fiche/bph2004_F__1000, F__0901)"},
    },
}


def est(v, tol, basis, note, bike, unit="mm"):
    src = dict(DOCS[bike][basis]) if basis in DOCS[bike] else {"doc": "EST"}
    src["note"] = (src.get("note", "") + "; " if basis in DOCS[bike] else "") + note
    return {"value": v, "unit": unit, "tag": "estimated", "tol": tol, "source": src, "verified": False,
            "basis": basis}


def der(v, inputs, formula, unit="mm", tol=None, note=None):
    """Derived from other keys; tagged `estimated` (tol mandatory) when an input is estimated."""
    r = {"value": v, "unit": unit, "tag": "estimated" if tol is not None else "derived", "formula": formula, "inputs": inputs,
         "source": {"doc": "derived", "note": note or formula}, "verified": False}
    if tol is not None:
        r["tol"] = tol
    return r


def common(bike, *, spoke_d, spoke_basis, flange_od, flange_pcd, flange_basis, rim_flange_h, rim_depth,
           rim_basis, caliper_angle, valve_angle, lug_t, pattern):
    E = lambda *a, **k: est(*a, bike=bike, **k)       # noqa: E731
    P = {
        # ---------------------------------------------------------------- hub
        "geom.front_wheel.hub.flange_od": E(flange_od, 10.0, flange_basis, "hub flange outer edge read at the axle plane"),
        "geom.front_wheel.hub.flange_pcd": E(flange_pcd, 10.0, flange_basis, "spoke-head circle read at the axle plane"),
        "geom.front_wheel.hub.flange_t": E(5.0, 1.5, "EST", "spoke flange thickness, typical cast hub"),
        "geom.front_wheel.hub.flange_inset": E(24.0, 6.0, "EST", "flange mid-plane inboard of the hub end it is next to"),
        "geom.front_wheel.hub.barrel_od": E(50.0, 6.0, "EST", "centre barrel OD: bearing OD 35 + ~7.5 mm wall"),
        "geom.front_wheel.hub.boss_t": E(8.0, 3.0, "EST", "disc-mounting boss thickness"),
        "geom.front_wheel.hub.boss_lug_r": E(9.0, 2.0, "EST", "boss radius beyond the disc-bolt PCD"),
        "geom.front_wheel.hub.end_r_from_bearing": E(3.0, 2.0, "EST", "hub right end outboard of the right bearing outer face"),
        "geom.front_wheel.hub.shoulder_r": E(14.0, 2.0, "EST", "bearing shoulder bore radius (between the seats)"),
        "geom.front_wheel.bearing.outer_lat": E(47.0, 6.0, "EST", "bearing outer faces at +-this from the bearing-span centre"),
        "geom.front_wheel.hub.drive_slots": E(2, 0, "fiche", "speedometer drive tangs engage 2 slots in the hub right end", unit="count"),
        "geom.front_wheel.hub.drive_slot_w": E(8.0, 3.0, "EST", "drive slot width"),
        "geom.front_wheel.hub.drive_slot_d": E(4.0, 2.0, "EST", "drive slot depth"),
        "geom.front_wheel.hub.spacer_od": E(22.0, 3.0, "EST", "distance collar between the bearings, OD"),
        # ---------------------------------------------------------------- rim
        "geom.front_wheel.rim.flange_h": E(rim_flange_h, 3.0, rim_basis, "rim flange top above the bead seat"),
        "geom.front_wheel.rim.flange_t": E(3.5, 1.0, "EST", "rim flange thickness"),
        "geom.front_wheel.rim.depth": E(rim_depth, 3.0, rim_basis, "bead seat to rim inner (spoke-bed) surface, radial"),
        "geom.front_wheel.rim.well_depth": E(7.0, 2.0, "EST", "drop-centre well below the bead seat"),
        "geom.front_wheel.rim.hole_lat": E(4.0, 2.0, "EST", "rim spoke holes offset toward their flange"),
        "geom.front_wheel.rim.valve_angle_deg": E(valve_angle, 8.0, "photo", "valve stem position in the wheel plane (deg from +X toward +Y)", unit="deg"),
        "geom.front_wheel.rim.valve_hole_d": E(8.5, 1.0, "EST", "TR-4 type valve hole"),
        # ---------------------------------------------------------------- spokes
        "geom.front_wheel.spoke.d": E(spoke_d, 0.5, spoke_basis, "spoke shank diameter"),
        "geom.front_wheel.spoke.cross": E(3, 1, "photo", "crossing pattern counted on the side view", unit="count"),
        "geom.front_wheel.spoke.head_d": E(7.0, 1.0, "EST", "spoke head diameter"),
        "geom.front_wheel.spoke.head_t": E(2.5, 0.8, "EST", "spoke head thickness"),
        "geom.front_wheel.spoke.nipple_d": E(6.0, 1.0, "EST", "nipple body diameter"),
        "geom.front_wheel.spoke.nipple_len": E(14.0, 3.0, "EST", "nipple length below the seat"),
        "geom.front_wheel.spoke.phase_deg": E(5.0, 10.0, "EST", "rotation of the lacing pattern in the wheel plane", unit="deg"),
        # ---------------------------------------------------------------- tyre / tube
        "geom.front_wheel.tyre.knob_h": E(pattern["knob_h"], 2.0, "EST", "tread (knob) depth"),
        "geom.front_wheel.tyre.wall_t": E(5.0, 2.0, "EST", "carcass wall thickness"),
        "geom.front_wheel.tyre.pattern": {**E(pattern["value"], 3.0, "photo", "tread block layout, VISUAL ONLY (block lat/size in mm, angles deg)", unit="pattern")},
        "geom.front_wheel.tube.wall_t": E(2.0, 1.0, "EST", "inner tube wall (hidden part)"),
        # ---------------------------------------------------------------- fork lugs (fork step 4 will own these)
        "geom.front_fork.lug_t": E(lug_t, 6.0, "EST", "axle-lug width of the fork slider along the axle"),
        "geom.front_fork.caliper_lug_t1": E(20.0, 15.0, "EST", "lower caliper lug distance up the slider rear line from the axle-height point"),
        "geom.front_fork.caliper_lug_t2": E(95.0, 15.0, "EST", "upper caliper lug distance up the slider rear line"),
        # ---------------------------------------------------------------- disc drilling (visual)
        # ---------------------------------------------------------------- caliper
        "geom.brake.front.caliper.angle_deg": E(caliper_angle, 10.0, "photo", "caliper centre angle in the wheel plane (deg from +X toward +Y)", unit="deg"),
        "geom.brake.front.caliper.pad_margin": E(2.0, 1.5, "EST", "pad outer edge inside the disc OD"),
        "geom.brake.front.caliper.backing_t": E(3.0, 0.5, "EST", "pad backing plate thickness (part of the pad thickness)"),
        "geom.brake.front.caliper.piston_pitch": E(40.0, 6.0, "EST", "centre distance of the two pistons (tangential)"),
        "geom.brake.front.caliper.piston_len": E(22.0, 4.0, "EST", "piston length"),
        "geom.brake.front.caliper.wall": E(5.0, 1.5, "EST", "body wall around the bores"),
        "geom.brake.front.caliper.bridge_gap": E(2.0, 1.5, "EST", "bridge inner face outside the disc OD"),
        "geom.brake.front.caliper.bridge_t": E(10.0, 3.0, "EST", "bridge radial thickness"),
        "geom.brake.front.caliper.body_len": E(112.0, 10.0, "photo", "caliper body tangential length"),
        "geom.brake.front.caliper.finger_t": E(8.0, 2.0, "EST", "reaction-side (finger) thickness"),
        "geom.brake.front.caliper.pin_r": E(4.0, 1.0, "EST", "slide pin radius"),
        "geom.brake.front.caliper.pin_len": E(25.0, 5.0, "EST", "slide pin length out of the body"),
        "geom.brake.front.caliper.bleeder_d": E(7.0, 1.0, "EST", "bleeder screw thread"),
        "geom.brake.front.caliper.bracket_t": E(8.0, 2.0, "EST", "caliper bracket plate thickness"),
        "geom.brake.front.caliper.bracket_gap": E(1.0, 1.0, "EST", "bracket plate outboard of the piston housing"),
    }
    return P


def dr650se():
    b = "dr650se"
    E = lambda *a, **k: est(*a, bike=b, **k)          # noqa: E731
    pattern = {"knob_h": 9.0, "value": {
        "name": "trail block (Bridgestone TW41-like)", "pitches": 40,
        # [lat_centre_frac of tread half-width, width, length, angle_deg, row phase (0..1 of pitch)]
        "blocks": [[0.0, 20.0, 22.0, 0.0, 0.0], [0.45, 18.0, 17.0, 15.0, 0.5], [-0.45, 18.0, 17.0, -15.0, 0.5],
                   [0.84, 15.0, 22.0, 0.0, 0.0], [-0.84, 15.0, 22.0, 0.0, 0.0],
                   [0.80, 12.0, 16.0, 0.0, 0.5], [-0.80, 12.0, 16.0, 0.0, 0.5]]}}
    P = common(b, spoke_d=4.0, spoke_basis="EST", flange_od=102.0, flange_pcd=90.0, flange_basis="photo",
               rim_flange_h=14.0, rim_depth=14.0, rim_basis="photo", caliper_angle=180.0, valve_angle=-72.0,
               lug_t=22.0, pattern=pattern)
    P.update({
        "geom.brake.front.disc.lat": E(-54.0, 6.0, "EST", "disc mid-plane (LEFT): inside the slider inner face (fork spacing 185.7 "
                                       "owner-measured since 2026-12-16, was 200 EST; slider OD 60 EST). Moved from -60 to -54 by "
                                       "task dr-fork_steering 2026-12-16: at -60 the disc-bolt heads (to z -70, PCD r 71) swept "
                                       "through the LH slider foot (OD 60 centred at z -92.85, 42 mm behind the axle); at -54 the "
                                       "heads end at z -64"),
        "geom.brake.front.disc.rows": E([[30, 134.0, 5.5, 0.0], [12, 116.0, 10.0, 15.0]], 3.0, "photo",
                                        "drilling: [count, radius, hole d, phase deg] rows, VISUAL ONLY", unit="pattern"),
        "geom.brake.front.disc.carrier_cutouts": E([6, 93.0, 22.0, 9.0, 30.0], 3.0, "photo",
                                                   "carrier slots [count, radius, length, width, phase deg], VISUAL ONLY", unit="pattern"),
        "geom.front_wheel.speedo.body_od": E(54.0, 8.0, "fiche", "speedometer gearbox body OD"),
        "geom.front_wheel.speedo.port_angle_deg": E(100.0, 30.0, "EST", "cable port direction in the wheel plane", unit="deg"),
        "geom.front_wheel.axle.head_hex": E(22.0, 3.0, "EST", "axle head across flats (head on the RIGHT, axle pulled to the right in FIG.530A)"),
        "geom.front_wheel.axle.head_len": E(10.0, 3.0, "EST", "axle head length"),
        # master cylinder (537A)
        "geom.brake.front.mc.inboard_from_grip": E(253.0, 15.0, "EST", "The 2020 owner manual cockpit view (p.23, 1.82 mm/px) places the "
                                                   "reservoir centre 182-200 mm from the bar centre. In this model the reservoir "
                                                   "sits 0.25 * 62 + 2 = 17.5 mm outboard of the clamp. With a 432.5 mm half-span, "
                                                   "a clamp 253 mm from the grip end puts the reservoir at 197 mm and leaves "
                                                   "2.5 mm between the switch and piston boot. The earlier 243 mm estimate put "
                                                   "the boot 7.5 mm into the switch. Clamp position remains an estimate."),
        "geom.brake.front.mc.body_len": E(62.0, 8.0, "fiche", "MC body length along the bar"),
        "geom.brake.front.mc.body_w": E(30.0, 6.0, "fiche", "MC body depth (fore-aft)"),
        "geom.brake.front.mc.body_h": E(34.0, 6.0, "fiche", "MC body height"),
        "geom.brake.front.mc.res_len": E(48.0, 6.0, "fiche", "reservoir length along the bar"),
        "geom.brake.front.mc.res_w": E(36.0, 6.0, "fiche", "reservoir depth"),
        "geom.brake.front.mc.res_h": E(22.0, 5.0, "fiche", "reservoir height above the body"),
        "geom.brake.front.mc.holder_w": E(22.0, 4.0, "EST", "clamp holder width"),
        "geom.brake.front.mc.holder_t": E(6.0, 2.0, "EST", "clamp holder wall"),
        "geom.brake.front.mc.bolt_dy": E(16.0, 3.0, "EST", "clamp bolt offset above/below the bar axis"),
        "geom.brake.front.mc.cap_t": E(3.0, 1.0, "EST", "reservoir cap thickness"),
        "geom.brake.front.mc.lever_boss_r": E(7.0, 2.0, "EST", "lever pivot boss radius"),
        "geom.brake.front.mc.banjo_head_af": E(14.0, 1.0, "EST", "union (banjo) bolt head across flats for M10"),
        "geom.brake.front.mc.banjo_head_h": E(8.0, 1.5, "EST", "union head height"),
    })
    # 2026-12-16 (task merge-dr650se): fork spacing is now the owner tape 185.7 +-1.6 (params/dr650se fork.spacing, was 200 EST);
    # spoke wire 3.6 mm from Cross-Center set 50-0213 (params/dr650se wheel.front.spoke.d, aftermarket-spec)
    P["geom.front_wheel.spoke.d"] = der(3.6, ["wheel.front.spoke.d"], "= wheel.front.spoke.d (Cross-Center 50-0213, 9G)",
                                        note="was 4.0 EST +-0.5")
    P["geom.front_fork.lug_inner_lat"] = der(
        round(185.7 / 2 - 60.0 / 2, 2), ["fork.spacing", "fork.slider.od"],
        "fork.spacing/2 - fork.slider.od/2 (inner face of the slider at the axle)",
        tol=2.2, note="fork.spacing 185.7 owner-measured +-1.6, slider OD 60 EST +-4: tol = sqrt((1.6/2)^2 + (4/2)^2); was 70 +-10.2 "
                      "with the assumed 200 mm spacing")
    conflicts = [{
        "keys": ["geom.front_fork.lug_inner_lat", "geom.brake.front.disc.lat", "fork.spacing"],
        "issue": "with the owner-measured 185.7 mm fork spacing the slider inner face is at -62.85 mm; the disc (mid-plane -60 EST, "
                 "4 mm thick) has its outer face at -62.0 and the disc-bolt heads stand further out at PCD r 71, which sweeps past "
                 "the slider body. The front-wheel GLB built before 2026-12-16 used lug_inner_lat 70.",
        "chosen": "values updated here; disc.lat left at -60 EST until the fork package (step 4) sets the slider shape; rebuild "
                  "the dr650se front wheel and re-run its checks. RESOLVED 2026-12-16 by task dr-fork_steering: disc.lat -54 "
                  "+-6 (heads clear the slider foot). The 2026-12-21 control layout uses 253 +-15 mm for the master "
                  "cylinder after accounting for the reservoir offset and piston boot.",
        "owner": "params dr650se / front wheel + fork packages"}]
    return P, conflicts


def xr650r():
    b = "xr650r"
    E = lambda *a, **k: est(*a, bike=b, **k)          # noqa: E731
    pattern = {"knob_h": 12.0, "value": {
        "name": "MX knobby (IRC VE-33-like)", "pitches": 42,
        "blocks": [[0.0, 14.0, 14.0, 0.0, 0.0], [0.45, 12.0, 13.0, 0.0, 0.5], [-0.45, 12.0, 13.0, 0.0, 0.5],
                   [0.88, 11.0, 15.0, 0.0, 0.0], [-0.88, 11.0, 15.0, 0.0, 0.0]]}}
    P = common(b, spoke_d=3.5, spoke_basis="EST", flange_od=100.0, flange_pcd=88.0, flange_basis="EST",
               rim_flange_h=13.0, rim_depth=14.0, rim_basis="EST", caliper_angle=170.0, valve_angle=-84.0,
               lug_t=24.0, pattern=pattern)
    # spoke shank: BC3.5 nipple thread (SM 1-14) -> shank ~3.5; tagged estimated (thread size != gauge)
    P["geom.front_wheel.spoke.d"]["source"]["note"] += " (BC3.5 nipple thread, SM 1-14: shank taken = thread size)"
    P.update({
        "geom.brake.front.disc.rows": E([[24, 108.0, 6.0, 0.0], [24, 96.0, 6.0, 7.5]], 3.0, "photo",
                                        "drilling: [count, radius, hole d, phase deg] rows, VISUAL ONLY", unit="pattern"),
        "geom.brake.front.disc.carrier_cutouts": E([4, 72.0, 20.0, 9.0, 45.0], 3.0, "fiche",
                                                   "carrier slots between the 4 bolts, VISUAL ONLY", unit="pattern"),
        "geom.front_wheel.speedo.body_od": E(52.0, 8.0, "fiche", "speedometer gearbox body OD"),
        "geom.front_wheel.speedo.port_angle_deg": E(100.0, 30.0, "EST", "cable port direction in the wheel plane", unit="deg"),
        "geom.front_wheel.axle.head_hex": E(22.0, 3.0, "EST", "axle head across flats (head on the RIGHT: F-10 shows the axle drawn out to the speedometer side)"),
        "geom.front_wheel.axle.head_len": E(10.0, 3.0, "EST", "axle head length"),
        "geom.front_wheel.hub_cover.od": E(92.0, 10.0, "fiche", "black hub cover (F-10 ref 5) outer diameter"),
        "geom.front_wheel.hub_cover.t": E(2.5, 1.0, "EST", "hub cover thickness"),
        "geom.front_wheel.hub_cover.lobes": E(6, 1, "fiche", "hub cover lobes (F-10 drawing)", unit="count"),
        "geom.front_wheel.rim_lock.angle_deg": E(96.0, 10.0, "EST", "rim lock opposite the valve", unit="deg"),
        "geom.front_wheel.rim_lock.width": E(30.0, 6.0, "EST", "bead stopper shoe width"),
        "geom.brake.front.pad.width": E(70.0, 8.0, "EST", "front pad width (no pad data for the XR650R in the research)"),
        "geom.brake.front.pad.height": E(32.0, 5.0, "EST", "front pad radial height"),
        "geom.brake.front.pad.thickness": E(7.0, 1.0, "EST", "front pad thickness incl. backing"),
        "geom.brake.front.caliper.piston_pitch": E(30.0, 6.0, "EST", "centre distance of the two pistons (tangential)"),
        "geom.brake.front.caliper.body_len": E(96.0, 12.0, "photo", "caliper body tangential length"),
        "geom.front_wheel.rim.flange_t": E(3.5, 1.0, "EST", "rim flange thickness (sets the rim side for the hub-to-rim distance)"),
        "geom.front_fork.slider_od": E(58.0, 4.0, "photo", "fork slider OD at the caliper lugs (46 mm tube, conventional fork); no sourced value"),
        "geom.front_wheel.rim_lock.h": E(12.0, 3.0, "EST", "bead stopper shoe height above the rim well"),
        "geom.front_wheel.valve_cap.d": E(8.0, 1.0, "EST", "valve cap OD (Schrader cap, F-10 ref 2)"),
        "geom.front_wheel.valve_cap.len": E(10.0, 2.0, "EST", "valve cap length"),
        "geom.front_wheel.retainer.id": E(26.0, 4.0, "fiche", "speedometer gearbox retainer (F-10 ref 9) bore; OD = dust seal 40x50x5 lip (40)"),
    })
    P["geom.front_fork.lug_inner_lat"] = der(
        82.0, ["chassis.fork_spacing"], "chassis.fork_spacing/2 - 23 (half of a 46 mm tube's lower lug)",
        tol=10.5, note="fork spacing estimated (+-20): tol = sqrt(10^2 + 3^2)")
    conflicts = [{
        "keys": ["brake.front.disc.z", "geom.brake.front.disc.lat (derived in cad/xr650r/front_wheel.py)"],
        "issue": "params/xr650r/brakes.json places the disc mid-plane at -62 mm (EST +-15). The OEM hub-to-rim "
                 "distance (SM 1-10: 20.3 mm; taken from the LEFT end surface of the hub to the side of the rim - the side is an "
                 "assumption, p.1-10 prints only the value) with a "
                 "1.60 rim and a 3.5 +-1 mm rim flange puts the disc-mounting face at -44.1 mm, i.e. the disc "
                 "mid-plane at -45.6 mm, 16.4 mm from the EST value (outside its +-15).",
        "chosen": "derived -45.6 mm (uses the OEM figure); the EST record is not used",
        "owner": "params xr650r"}]
    return P, conflicts


def write(bike, P, conflicts):
    out = {
        "meta": {
            "bike": bike, "assembly": "front_wheel (geometry inputs for the pilot generators)",
            "generated": "2026-12-16 by tools/asset-pipeline/params/geom_front_wheel.py (task pilot)",
            "units": "mm unless stated; app frame (+X fwd, +Y up, +Z rider right)",
            "rule": "every value estimated (tol mandatory) or derived (formula + inputs); none overrides a sourced key",
            "conflicts": conflicts,
        },
        "params": P,
    }
    for k, r in P.items():
        assert r["tag"] in ("estimated", "derived"), k
        assert r["tag"] != "estimated" or r.get("tol") is not None, k
    # leading underscore: the params agents' own validators skip "_*.json"; common/params.py loads it
    path = os.path.join(HERE, bike, "_geom_front_wheel.json")
    with open(path, "w") as f:
        json.dump(out, f, indent=1)
    print(f"{path}: {len(P)} records ({sum(r['tag'] == 'estimated' for r in P.values())} estimated)")


if __name__ == "__main__":
    write("dr650se", *dr650se())
    write("xr650r", *xr650r())
