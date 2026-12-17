#!/usr/bin/env python3
"""Modelling inputs for the swingarm + rear-suspension linkage + rear shock (MODELING-PLAN 5.2 step 5).

Writes tools/asset-pipeline/params/<bike>/_geom_swingarm_shock.json (dr650se for now).

The research gives the hard points (pivot, axle, linkage points, shock eyes), the shock eye-to-eye /
stroke / spring set length, the bearing / seal / spacer / bolt sizes (catalogue names) and the rod
length (owner).  It has no figure for the section of the swingarm arms, the lever web, the shock
body / reservoir proportions, the spring wire or coil count, or the chain slider / guide / case.
Each of those is tagged `estimated` with a +- tolerance and says where the estimate comes from:
  photo   read on the calibrated Suzuki USA 2027 CGI side view (1.0954 mm/px, scales.json; hub-centre
          calibration of params/dr650se/build_params.py hub_cal) - crops in the task scratch dir
  fiche   proportion / count read on the parts-book exploded view (FIG.541A / 543A) or the SM
          drawings (5-39 exploded, 5-45 reassembly sections, 5-53 shock), which are not to scale
  EST     engineering estimate (typical proportion for the part type), wide tolerance
Values that follow from sourced parameters are `derived` (formula + inputs) - or `estimated` with a
propagated tol when an input is estimated.  Nothing here overrides a sourced key of the params
agents' tables; interpretations that differ from their notes are listed in `conflicts`.

Run:  python3 -I tools/asset-pipeline/params/geom_swingarm_shock.py      (stdlib only)
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))

DOCS = {
    "dr650se": {
        "photo": {"doc": "CGI-2027-GY8-R", "url": "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png",
                  "note": "Suzuki USA 2027 CGI side view, 1.0954 mm/px (scales.json)"},
        "fiche": {"doc": "SUZ-PC-M1-E24 + SM", "note": "FIG.541A / FIG.543A exploded views (research/dr650se/fiche/M1_541A*, M1_543A*); "
                                                     "SM 5-39 / 5-45 / 5-53 drawings (research/dr650se/pages/sm9609-p152, p158, p166) - not to scale"},
    },
}


def est(v, tol, basis, note, bike, unit="mm"):
    src = dict(DOCS[bike][basis]) if basis in DOCS[bike] else {"doc": "EST"}
    src["note"] = (src.get("note", "") + "; " if basis in DOCS[bike] else "") + note
    return {"value": v, "unit": unit, "tag": "estimated", "tol": tol, "source": src, "verified": False, "basis": basis}


def der(v, inputs, formula, unit="mm", tol=None, note=None):
    r = {"value": v, "unit": unit, "tag": "estimated" if tol is not None else "derived", "formula": formula, "inputs": inputs,
         "source": {"doc": "derived", "note": note or formula}, "verified": False}
    if tol is not None:
        r["tol"] = tol
    return r


def dr650se():
    b = "dr650se"
    E = lambda *a, **k: est(*a, bike=b, **k)       # noqa: E731
    P = {}
    # ------------------------------------------------------------------ swingarm (61000-32E30, aluminium box section)
    # arm width at the axle and the inner-face half width are SHARED with the rear-wheel package:
    # geom.rear_wheel.swingarm.arm_w / .inner_lat (params/geom_rear_wheel.py) are the single source.
    P["geom.swingarm.arm.wall"] = E(4.0, 1.5, "EST", "box wall (only the open end faces show it)")
    P["geom.swingarm.end.front_of_axle"] = E(30.0, 8.0, "photo", "box section ends ~27 px ahead of the RH axle centre; "
                                             "cast end piece carries the axle slot")
    P["geom.swingarm.end.behind_axle"] = E(20.0, 6.0, "photo", "end piece reaches ~18 px behind the axle centre")
    P["geom.swingarm.pivot.housing_od"] = E(44.0, 5.0, "EST", "pivot cross-tube OD = needle-bearing OD 29 + 2 x 7.5 mm wall")
    P["geom.swingarm.pivot.seal_id"] = E(22.0, 0.5, "fiche", "OIL SEAL 09285-22006 (541A ref 9): no size printed; "
                                         "Suzuki 09285-22xxx = 22 mm ID series, rides on the 22 mm bearing-spacer OD")
    P["geom.swingarm.pivot.seal_od"] = E(30.0, 2.0, "EST", "seal 09285-22006 OD (counterbore at the housing end)")
    P["geom.swingarm.pivot.seal_width"] = E(4.0, 1.0, "EST", "seal 09285-22006 width")
    P["geom.swingarm.pivot.bearing_spacer.od"] = der(22.0, ["swingarm.pivot_bearing_inner.id"],
                                                     "= inner race (needle) bore of BEARING 22X29X30 (541A ref 7)")
    P["geom.swingarm.pivot.bearing_spacer.len"] = der(34.0, ["swingarm.pivot_bearing_inner.width", "geom.swingarm.pivot.seal_width"],
                                                      "bearing width 30 + seal width 4 (spacer 61251-14D00 runs through "
                                                      "bearing and seal)", tol=1.0)
    P["geom.swingarm.pivot.housing_len"] = der(216.0, ["swingarm.pivot_spacer.length", "geom.swingarm.pivot.bearing_spacer.len"],
                                               "centre spacer 150 + 2 x bearing spacer 34 - 2 x 1 mm protrusion "
                                               "(owner: '150 mm + the bearing sleeves protrude about 1 mm beyond the housing')",
                                               tol=2.5, note="cross-check: swingarm.pivot_width_outer 205 +/-15 (no source) "
                                                             "-> 216 + 2 dust covers = 222, inside its tolerance band +2")
    P["geom.swingarm.pivot.dust_cover_t"] = E(3.0, 1.0, "EST", "COVER,DUST 61262-28C11 (ref 12) wall over the housing end")
    P["geom.swingarm.pivot.dust_cover_od"] = E(46.0, 4.0, "EST", "dust cover OD (caps the 44 mm housing)")
    P["geom.swingarm.pivot.washer"] = E([17.0, 34.0, 1.0], 1.0, "fiche", "WASHER 08211-17341 (ref 11): Suzuki 08211-IIOOt "
                                        "pattern read as ID 17 x OD 34 x 1 (same pattern as 08211-14321 at the rod shaft)",
                                        unit="mm (ID x OD x t)")
    P["geom.swingarm.pivot.frame_boss_t"] = E(20.0, 6.0, "EST", "frame pivot-boss thickness each side (frame package, "
                                             "FIG.401A) between the dust cover washer and the shaft head / washer")
    P["geom.swingarm.pivot.shaft_len"] = der(284.0, ["geom.swingarm.pivot.housing_len", "geom.swingarm.pivot.dust_cover_t",
                                                      "geom.swingarm.pivot.frame_boss_t"],
                                             "under-head length = housing 216 + 2 x (cover 3 + washer 1) + 2 x frame boss 20 "
                                             "+ washer 3 + nut 13 + 4 mm thread protrusion", tol=14.0,
                                             note="AXLE,REAR 64711-08D00 (the pivot shaft) length is not printed")
    P["geom.swingarm.crossmember.s"] = E(185.0, 20.0, "photo", "centre of the cross brace behind the shock, measured from "
                                         "the pivot along the arm axis; placed over the cushion-rod bracket (E is "
                                         "181 mm aft along the arm, 53 mm below its axis)")
    P["geom.swingarm.crossmember.len"] = E(44.0, 10.0, "EST", "cross brace length along the arm")
    P["geom.swingarm.crossmember.height"] = E(48.0, 10.0, "EST", "cross brace height (normal to the arm)")
    P["geom.swingarm.rod_boss.od"] = E(38.0, 4.0, "EST", "cushion-rod bracket boss OD = needle bearing OD 27 + 2 x 5.5 wall")
    P["geom.swingarm.rod_boss.bearing"] = der([20.0, 27.0, 23.5], ["swingarm.pivot_bearing_outer.id"],
                                             "BEARING 20X27X23.5 x2 (541A ref 6) + OIL SEAL 20X27X5 x2 (ref 8) sit in the "
                                             "cushion-rod bracket: their 20 mm bore matches SPACER 14X20X74 (543A ref 16) on "
                                             "SHAFT 14X112 (ref 18); SM 5-45 section E draws needle bearings there",
                                             unit="mm (d x D x B)")
    P["geom.swingarm.chain_buffer.s0"] = E(30.0, 15.0, "fiche", "chain buffer 61273-13E01 starts just behind the pivot boss (541A ref 16)")
    P["geom.swingarm.chain_buffer.len"] = E(230.0, 30.0, "fiche", "buffer length ~ 0.42 x arm length on FIG.541A / SM 5-39")
    P["geom.swingarm.chain_buffer.t"] = E(6.0, 2.0, "EST", "rubber/resin wear-strip thickness")
    P["geom.swingarm.chain_case.s0"] = E(250.0, 30.0, "fiche", "chain case 61311-01A03 front end along the arm (FIG.541A ref 19)")
    P["geom.swingarm.chain_case.len"] = E(250.0, 30.0, "fiche", "chain case length")
    P["geom.swingarm.chain_case.width"] = E(44.0, 8.0, "EST", "cover width over the chain upper run")
    P["geom.swingarm.chain_case.rise"] = E(36.0, 10.0, "EST", "cover top above the arm top face")
    P["geom.swingarm.chain_guide.s"] = E(420.0, 40.0, "fiche", "chain guide 61340-15E00 + defense 61348-15E00 under the "
                                         "rear half of the left arm (FIG.541A refs 21/22)")
    P["geom.swingarm.chain_guide.len"] = E(110.0, 20.0, "fiche", "guide bracket length along the arm")
    P["geom.swingarm.chain_guide.drop"] = E(62.0, 15.0, "fiche", "guide block bottom below the arm bottom face")
    # ------------------------------------------------------------------ linkage (62600-32840 lever set, 62641-32E00 rods)
    P["geom.linkage.lever.web_t"] = E(24.0, 6.0, "photo", "lever web thickness (z); CGI: cast lever, flanged web")
    P["geom.linkage.lever.boss_wall"] = E(6.0, 2.0, "EST", "lever boss wall around the needle-bearing ODs")
    P["geom.linkage.lever.seal_front_t"] = der(2.0, ["linkage.bearing_front.width"],
                                               "(front spacer length 34 - bearing 30) / 2 (SEAL,DUST 62162-28E01 x2)")
    P["geom.linkage.lever.seal_centre_t"] = E(4.0, 1.5, "EST", "SEAL,RR CUSHION LEVER CENTER 62682-13E00 width")
    P["geom.linkage.lever.seal_shock_t"] = der(5.0, ["linkage.bearing_rear.width"],
                                               "(rear spacer length 30 - bearing 20) / 2 (SEAL,RR DUST 62624-13E00 x2)")
    P["geom.linkage.rod.waist"] = E(18.0, 4.0, "photo", "cushion-rod plate width at mid-length (~16 px)")
    P["geom.linkage.rod.end_od"] = E(30.0, 4.0, "photo", "cushion-rod eye OD (~27 px)")
    # ------------------------------------------------------------------ shock (62100-32E21-019, KYB, piggyback)
    P["geom.shock.eye.od"] = E(30.0, 4.0, "fiche", "upper eye boss OD (bolt 10, bushing)")
    P["geom.shock.eye.width"] = E(28.0, 4.0, "EST", "upper eye width between the frame bracket plates")
    P["geom.shock.head.od"] = E(46.0, 5.0, "fiche", "top-out head casting OD (SM 5-53 section: ~0.9 x body OD)")
    P["geom.shock.head.len"] = E(62.0, 10.0, "fiche", "head casting length from the eye centre (SM 5-53)")
    P["geom.shock.head.start"] = E(17.0, 3.0, "EST", "head casting top face below the eye centre: only the eye boss + neck pass between the frame upper-mount bracket plates, whose lobes reach r 14 mm below the eye (cad/dr650se/frame.py shock tabs) -> 14 + 3 mm clearance (was eye_od/4 = 7.5 implicit: frame-shock interference 6.4 mm, chassis_check rest)")
    P["geom.shock.seat_to_hole"] = E(55.0, 12.0, "fiche", "lower spring-seat face to the standard clevis hole along the axis (SM 5-53)")
    P["geom.shock.clevis.depth"] = E(34.0, 6.0, "fiche", "clevis block depth (in-plane, normal to the axis), SM 5-53")
    P["geom.swingarm.pivot.centre_spacer_od"] = E(22.0, 3.0, "EST", "SPACER,SWGARM PIVOT,CENTER 61282-32E00 OD (inside the 29 mm housing bore)")
    P["geom.linkage.frame_plate_t"] = der(8.5, ["fastener.cushion_lever_bolts", "linkage.spacers"],
                                         "frame lever-bracket plate thickness each side = (bolt 65 - lever boss 34 - nut 10 - "
                                         "4 mm protrusion) / 2", tol=2.0, note="frame package (FIG.401A) owns the bracket")
    P["geom.linkage.rod_washer"] = E([14.2, 32.0, 1.0], 1.0, "fiche", "WASHER 08211-14321 (543A ref 17) x2 on the rod "
                                     "shaft: Suzuki 08211-IIOOt pattern read as ID 14 x OD 32 x 1", unit="mm (ID x OD x t)")
    P["geom.shock.upper_bracket_t"] = E(10.0, 3.0, "EST", "frame shock-bracket plate thickness each side of the eye "
                                       "(bolt 10x48 threads into the right plate)")
    P["geom.shock.clevis.wall"] = E(8.0, 2.0, "EST", "clevis leg thickness (inner width 30 = AM YSS)")
    P["geom.shock.lower_seat.od"] = E(86.0, 6.0, "fiche", "lower spring seat OD (spring OD + lip)")
    P["geom.shock.lower_seat.t"] = E(10.0, 3.0, "fiche", "lower spring seat thickness (SM 5-53 ref 4, hatched)")
    P["geom.shock.adjuster.t"] = E(12.0, 3.0, "fiche", "preload adjuster ring + lock ring stack (SM 5-46 photo)")
    P["geom.shock.adjuster.od"] = E(76.0, 6.0, "fiche", "preload adjuster ring OD (castellated, SM 5-46 / FIG.543A)")
    P["geom.shock.bumper.od"] = E(30.0, 5.0, "EST", "bump rubber OD on the 14 mm shaft")
    P["geom.shock.bumper.crush_frac"] = E(0.30, 0.10, "EST", "solid (fully crushed) height of the microcellular bump "
                                          "rubber as a fraction of its free height (MCU bump stops ~65-75 % compressible)",
                                          unit="ratio")
    P["geom.shock.reservoir.od"] = E(46.0, 8.0, "fiche", "piggyback reservoir OD (SM 5-53 section: ~0.9 x body OD)")
    P["geom.shock.reservoir.len"] = E(118.0, 15.0, "fiche", "reservoir length (SM 5-53: ~0.27 x eye-to-eye)")
    P["geom.shock.reservoir.offset"] = E(62.0, 8.0, "fiche", "reservoir axis offset from the shock axis, rearward "
                                         "(SM 5-53 section; SM 5-45 side sketch shows it behind the body)")
    P["geom.shock.reservoir.top"] = E(28.0, 10.0, "fiche", "reservoir top below the eye centre along the axis")
    P["geom.shock.spring.wire_d"] = E(10.5, 1.5, "fiche", "wire / coil OD ratio ~0.13 on FIG.543A ref 20 with ID 59 "
                                      "-> 10.4; cross-check: 6.5 active coils give ~55 N/mm (G 79.3 GPa)")
    P["geom.shock.spring.coils_total"] = E(8.5, 1.0, "fiche", "coils counted on FIG.543A ref 20 / SM 5-53 (closed, ground "
                                           "ends: 1 inactive coil at each end)", unit="count")
    P["geom.shock.spring.free_length"] = E(260.0, 8.0, "EST", "stock spring free length not published: must exceed the "
                                           "softest set length 253.5 (SM 5-46) with some preload; 260 gives 12.5 mm preload "
                                           "at the standard 247.5. (TracTive 235 and YSS 245 are different springs)")
    P["geom.shock.body.od"] = der(50.0, ["shock.body_od"], "= shock.body_od (estimated, tol 6)", tol=6.0)
    return P


def conflicts_dr650se():
    return [
        {"keys": ["swingarm.pivot_bearing_outer.*", "swingarm.pivot_bearing_inner.*"],
         "issue": "swingarm.json names BEARING 20X27X23.5 (ref 6) and 22X29X30 (ref 7) 'pivot outer / inner' "
                  "(its note: 'naming outer/inner is a guess'). The 20 mm bore of ref 6 and its seals 20X27X5 (ref 8) "
                  "match the cushion-rod spacer 14X20X74 (543A ref 16); ref 7 (bore 22) matches the pivot bearing "
                  "spacers + seal 09285-22006 (22 mm). SM 5-45 draws one needle bearing in each end of the pivot "
                  "tube (section F) and needle bearings in the rod bracket (section E).",
         "chosen": "ref 7 x2 = swingarm pivot (one per housing end), ref 6 x2 + ref 8 x2 = cushion-rod bracket E",
         "owner": "swingarm_shock package (this file); params dr650se"},
        {"keys": ["shock.eye_to_eye.low_hole", "shock.clevis.hole_spacing"],
         "issue": "the owner's 440 mm 'lower hole' is the lowering hole of the clevis; a shorter eye-to-eye needs the "
                  "hole nearer the body, i.e. 14 mm ABOVE the standard hole along the axis",
         "chosen": "standard hole at the far end of the clevis (454 free), lowering hole 14 mm nearer the eye",
         "owner": "swingarm_shock package"},
    ]


def write(bike, P, conflicts):
    out = {"meta": {"bike": bike, "assembly": "swingarm_shock (geometry inputs for cad/lib/swingarm.py, linkage.py, shock.py)",
                    "generated": "2026-12-16 by tools/asset-pipeline/params/geom_swingarm_shock.py (task dr-swingarm_shock)",
                    "units": "mm unless stated; app frame (+X fwd, +Y up, +Z rider right)",
                    "rule": "every value estimated (tol mandatory) or derived (formula + inputs); none overrides a sourced key",
                    "conflicts": conflicts},
           "params": P}
    path = os.path.join(HERE, bike, "_geom_swingarm_shock.json")
    with open(path, "w") as f:
        json.dump(out, f, indent=1)
    return path


if __name__ == "__main__":
    print(write("dr650se", dr650se(), conflicts_dr650se()))
