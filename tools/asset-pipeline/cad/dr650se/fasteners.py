"""DR650SE fasteners / fittings pass (MODELING-PLAN 5.2 step 15) -> build/cad/dr650se/fasteners.

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/fasteners.py [out_dir] [--bindings]

Catalogue fittings + standard hardware that no other package places, merged into the bike by blender/dr650se.py
(PACKAGES_M2 "fasteners"), engine rig (the clutch cover is an engine part):
  201A-23 ARM, CLUTCH RELEASE on the release-pinion top (engine_internals clutch_release_pinion: axis y, x 670 /
          z 154, top y 503), its hub cut back to the outboard side of the clutch-cover face (z 152, probed), lever
          30 mm outboard to the cable-nipple eye at the clutch cable's inner-cable end (geom.cables.anchor.clutch_arm)
  201A-24 BOLT 01500-0616A (hex M6 x 16, Suzuki 01500-ddLL family) = the arm's pinch bolt across the hub
  462A-11 STOPPER, CLUTCH CABLE: plate the outer cable bears on (x 736-742 at the cable end), leg down to a foot on
          the clutch-cover face clear of the oil-filler plug (probed: centre x 746.6 / y 503.8, r 15, top z 169.4)
  462A-17 BOLT 01550-0612A (flange M6 x 12, Suzuki 01550-ddLL family) = the stopper bolt into the cover
  416A-1/2 GRIP,RR RH / LH (GLAY) on the upper seat rails (M3 assemble 2026-12-18: the last visible chassis parts no
          package placed): bent tube in a vertical plane on the rail's outer face, front boss + plate under the rear
          leg (params/dr650se/geom_rear_grip.py: CGI-2027 tube line, the two grab-bolt witnesses, 416A topology);
          the hidden rear tab with the square hole is not modelled -> 'simplified'; tube path shared with the
          bodywork seat keep-out (cad/lib/rear_grip_path.py); lateral z per point E (geom.rear_grip.tube_z)
  416A-3  BOLT 07130-0825A (M8 x 25, socket head per the 416A drawing) through the front boss into the rail
  416A-4  BOLT 01550-0816A (flange M8 x 16) through the rear plate into the rail, under the rear leg (the KP rear
          witness carries the exhaust package's muffler mount)
  416A-5  LOCK SET,HELMET (+ screw ref 6): position not in any source -> not modelled (binding reason)
Every other catalogue stdSpec item is placed by its own package (H1 audit: pilot/dr650se_cables_check.py); the
speedometer-cable guide 330A-14 + bolt 330A-15 are on the right fork leg's boot-guide lug (fork_steering package,
the brake-hose clamp's mirror), the cable clamps / clips / ties by the cables package.
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from lib import engine_cylinder as ECY                              # noqa: E402
from lib import rear_grip_path as RGP                                # noqa: E402
from lib.cable_build import cyl                                     # noqa: E402
from lib.front_wheel_build import REPO, m_t                         # noqa: E402
from lib.pkg_build import Pkg, write_bindings                       # noqa: E402

import build123d as bd                                              # noqa: E402

GEOM = json.load(open(os.path.join(REPO, "tools", "asset-pipeline", "params", "dr650se", "_geom_cables.json")))["params"]
ARM = GEOM["geom.cables.anchor.clutch_arm"]["value"]
C_, H_ = "a_201a_clutch__r", "a_462a_handlebar__r"
G_ = "a_416a_rear_grip__r"
ITEMS = {"clutch_release_arm": C_ + "23", "clutch_release_arm_bolt": C_ + "24",
         "clutch_cable_stopper": H_ + "11", "clutch_cable_stopper_bolt": H_ + "17",
         "rear_grip_r": G_ + "1", "rear_grip_l": G_ + "2", "bolt_416a": G_ + "3", "bolt_416a_r4": G_ + "4"}
NOT_MODELLED = {G_ + "5": "LOCK SET,HELMET 95700-41821: its position is not in any source (416A drawing shows the lock "
                          "alone; not visible on the CGI / BP views) - not modelled",
                G_ + "6": "SCREW (6X14) of the helmet lock (ref 5, not modelled)"}
COVER_Z = 152.0          # clutch-cover outer face (probed: common/cable_env nearest surface at z 152.0 for
#                          x 669-713, y 505-520)
FILLER = {"c": [746.6, 503.8], "r": 15.0, "top": 169.4}   # oil-filler plug (probed section z 160 + nearest points)
CFG = {"bike": "dr650se", "maker": "suzuki", "assembly": "fasteners", "roles": {}, "nodes": {}, "items": ITEMS,
       "mat": {"arm": "castAlu", "stopper": "blackSteel", "bolt": "zincBolt", "grip": "darkSteel"},
       "explode": {"clutch_release_arm": (0.0, 0.0, 0.08), "clutch_release_arm_bolt": (0.04, 0.0, 0.1),
                   "clutch_cable_stopper": (0.0, 0.0, 0.1), "clutch_cable_stopper_bolt": (0.0, 0.0, 0.16),
                   "rear_grip_r": (0.0, 0.1, 0.16), "rear_grip_l": (0.0, 0.1, -0.16),
                   "bolt_416a": (0.0, 0.1, 0.0), "bolt_416a_r4": (0.0, 0.1, 0.0)},
       "std_override": {
           C_ + "24": {"spec": {"kind": "bolt-hex", "d": 6.0, "L": 16.0}, "tag": "derived",
                       "why": "BOLT 01500-0616A: Suzuki 01500-ddLL hex-bolt family -> M6 x 16 (release-arm pinch bolt)"},
           H_ + "17": {"spec": {"kind": "bolt-flange", "d": 6.0, "L": 12.0}, "tag": "derived",
                       "why": "BOLT 01550-0612A: Suzuki 01550-ddLL flange-bolt family -> M6 x 12 (clutch-cable "
                              "stopper to the clutch cover)"},
           G_ + "3": {"spec": {"kind": "bolt-socket", "d": 8.0, "L": 25.0}, "tag": "derived",
                      "why": "BOLT 07130-0825A: Suzuki 0713x-ddLL bolt family -> M8 x 25; socket head as drawn in "
                             "FIG.416A (cylindrical head with hex socket)"},
           G_ + "4": {"spec": {"kind": "bolt-flange", "d": 8.0, "L": 16.0}, "tag": "derived",
                      "why": "BOLT 01550-0816A: Suzuki 01550-ddLL flange-bolt family -> M8 x 16 (rear grip plate)"}}}


def box(x0, x1, y0, y1, z0, z1):
    return bd.Pos((x0 + x1) / 2.0, (y0 + y1) / 2.0, (z0 + z1) / 2.0) * bd.Box(x1 - x0, y1 - y0, z1 - z0)


def rear_grips(P, pv):
    """416A rear grips (both sides) + their bolts.  Tube path from cad/lib/rear_grip_path.py (shared with the bodywork
    seat keep-out): CGI side-view tube line shifted onto the model seat rail, lateral z per point (E), front boss on
    the rail's outer face, plate under the rear leg with the ref 4 bolt behind the muffler mount."""
    keys = ("geom.frame.seat_rail.front", "geom.frame.seat_rail.rear", "geom.frame.seat_rail.od",
            "geom.rear_grip.tube_xy", "geom.rear_grip.front_bolt_x", "geom.rear_grip.rear_bolt_x",
            "geom.rear_grip.rear_plate_bolt_x", "geom.rear_grip.tube_od", "geom.rear_grip.boss",
            "geom.rear_grip.plate", "geom.rear_grip.tube_z")
    for nd in ("rear_grip_l", "bolt_416a", "bolt_416a_r4"):
        with pv.part(nd):
            for k in keys:
                pv.raw(k)
    with pv.part("rear_grip_r"):
        g = RGP.grip_path(pv)
    pts3, od, boss, plate, rail = g["pts3"], g["od"], g["boss"], g["plate"], g["rail"]
    xf, yf, xr, yr, z_face = g["xf"], g["yf"], g["xr"], g["yr"], g["z_face"]
    x_leg = pts3[-1][0]
    out = {}
    for s, side, node in ((1.0, "R", "rear_grip_r"), (-1.0, "L", "rear_grip_l")):
        P3 = [(x, y, s * z) for x, y, z in pts3]
        segs = [ECY.cyl(P3[k], P3[k + 1], od) for k in range(len(P3) - 1)]
        joints = [bd.Pos(*P3[k]) * bd.Solid.make_sphere(od / 2.0) for k in range(1, len(P3))]   # bends + foot
        bz0, bz1 = s * z_face, s * (z_face + boss["len"])
        bss = ECY.cyl((xf, yf, bz0), (xf, yf, bz1), boss["od"])
        pz0, pz1 = sorted((s * z_face, s * (z_face + plate["t"])))
        # plate under the rear leg, on the rail's outer face, in the rail's slope, from behind the leg to ahead of
        # the bolt (416A: flat plate, two holes; the rear one sits under the leg weld -> only the bolt hole is open,
        # drilled by bolt_416a_r4)
        x_lo, x_hi = x_leg - plate["x_rear_pad"], xr + plate["x_front_pad"]
        slope = g["slope_deg"]
        xc = (x_lo + x_hi) / 2.0
        pl = bd.Pos(xc, rail(xc)[0], (pz0 + pz1) / 2.0) * bd.Rot(0, 0, slope) * \
            bd.Box((x_hi - x_lo) / math.cos(math.radians(slope)), plate["h"], pz1 - pz0)
        grip = ECY.union_all(segs + joints + [bss, pl])
        P.design(node, grip, m_t(xf, yf, s * g["z_boss_mid"]), parent=None, material=CFG["mat"]["grip"],
                 item=ITEMS[node], side=side, lod="exterior", modelled="simplified", drill=True,
                 extra={"note": "416A grip: tube line from CGI-2027 (geom.rear_grip.tube_xy) shifted %.1f / %.1f mm onto "
                                "the model seat rail, lateral z per point geom.rear_grip.tube_z (E); the front part "
                                "runs under the seat skirt (bodywork keep-out channel); rear tab with the square hole "
                                "(under the rear fender) not modelled; colour GLAY per the 2021 catalogue name "
                                "(CGI 2027: black)" % g["shift"]})
        out[side] = {"bossZ": [round(bz0, 1), round(bz1, 1)], "plateZ": [round(pz0, 1), round(pz1, 1)],
                     "plateX": [round(x_lo, 1), round(x_hi, 1)]}
    # bolts: heads outboard, shanks inboard into the rail (lateral, through the rail centre line: KP assumption)
    P.hw("bolt_416a", ITEMS["bolt_416a"],
         [([xf, yf, s * (z_face + boss["len"])], [0.0, 0.0, -s]) for s in (1.0, -1.0)],
         nodes=["bolt_416a_1", "bolt_416a_2"], parent=None, material=CFG["mat"]["bolt"], side=None, lod="detail")
    P.hw("bolt_416a_r4", ITEMS["bolt_416a_r4"],
         [([xr, yr, s * (z_face + plate["t"])], [0.0, 0.0, -s]) for s in (1.0, -1.0)],
         nodes=["bolt_416a_r4_1", "bolt_416a_r4_2"], parent=None, material=CFG["mat"]["bolt"], side=None, lod="detail")
    return {"rearGrip": {"railFaceZ": round(z_face, 1), "tubeZ": [round(p[2], 1) for p in pts3],
                         "shiftMm": [round(v, 2) for v in g["shift"]],
                         "frontBolt": [round(xf, 1), round(yf, 1)], "rearBolt": [round(xr, 1), round(yr, 1)],
                         "sides": out}}


def build(out):
    P = Pkg(CFG, out)
    pv = P.pv
    with pv.part("rig_engine"):
        O = [pv.mm("engine.crank_centre", i) for i in range(3)]
    P.rig_node("rig_engine", "engine", O, prov_keys=("engine.crank_centre",),
               note="BikeModel contract: engine group origin = crank centre (engine.crank_centre)")
    ax_p, tip, stop = ARM["axis_p"], ARM["tip"], ARM["stopper"]
    # ---- 201A-23 clutch release arm: hub on the pinion top (y 500.5-512.5), lever outboard to the nipple eye
    with pv.part("clutch_release_arm"):
        pv.raw("geom.cables.anchor.clutch_arm")
    hub_y0, hub_y1 = ax_p[1] - 2.5, ax_p[1] + 9.5
    hub = ECY.cyl((ax_p[0], hub_y0, ax_p[2]), (ax_p[0], hub_y1, ax_p[2]), 24.0) - \
        ECY.cyl((ax_p[0], hub_y0 - 1, ax_p[2]), (ax_p[0], hub_y1 + 1, ax_p[2]), 10.0)
    hub = hub - box(ax_p[0] - 20, ax_p[0] + 20, hub_y0 - 2, hub_y1 + 2, ax_p[2] - 20, COVER_Z + 0.3)
    lever = box(tip[0] - 5.0, tip[0] + 5.0, tip[1] - 3.0, tip[1] + 3.0, ax_p[2] + 6.0, tip[2])
    eye = ECY.cyl((tip[0], tip[1] - 4.0, tip[2]), (tip[0], tip[1] + 4.0, tip[2]), 14.0) - \
        ECY.cyl((tip[0], tip[1] - 5.0, tip[2]), (tip[0], tip[1] + 5.0, tip[2]), 6.5)
    slot = box(tip[0], tip[0] + 9.0, tip[1] - 1.2, tip[1] + 1.2, tip[2] - 1.2, tip[2] + 1.2)   # inner-cable slot
    arm = ECY.union_all([hub, lever, eye]) - slot
    P.design("clutch_release_arm", arm, m_t(*ax_p), parent="rig_engine", material=CFG["mat"]["arm"],
             item=ITEMS["clutch_release_arm"], side="R", lod="exterior", drill=True,
             extra={"note": "release arm on the pinion top; cable nipple eye at geom.cables.anchor.clutch_arm.tip"})
    # ---- 201A-24 pinch bolt across the hub (along -x, 8.5 mm outboard of the pinion axis)
    zb = ax_p[2] + 8.5
    seat = [ax_p[0] + 12.0, ax_p[1] + 3.5, zb]
    P.hw("clutch_release_arm_bolt", ITEMS["clutch_release_arm_bolt"], [(seat, [-1.0, 0.0, 0.0])], parent="rig_engine",
         material=CFG["mat"]["bolt"], side="R", lod="detail")
    # ---- 462A-11 stopper: plate at the outer-cable end (x stop - 6 .. stop), leg to a foot on the cover face
    with pv.part("clutch_cable_stopper"):
        pv.raw("geom.cables.anchor.clutch_arm")
    foot_c = [712.0, 505.0]
    plate = box(stop[0] - 6.0, stop[0], stop[1] - 8.0, stop[1] + 8.0, stop[2] - 8.0, stop[2] + 8.0) - \
        ECY.cyl((stop[0] - 7.0, stop[1], stop[2]), (stop[0] + 1.0, stop[1], stop[2]), 3.0) - \
        box(stop[0] - 7.0, stop[0] + 1.0, stop[1] - 1.5, stop[1] + 1.5, stop[2] - 9.0, stop[2])   # cable slot
    foot = ECY.cyl((foot_c[0], foot_c[1], COVER_Z), (foot_c[0], foot_c[1], COVER_Z + 5.0), 16.0)
    a0 = [foot_c[0], foot_c[1], COVER_Z + 3.0]
    a1 = [stop[0] - 3.0, stop[1], stop[2] - 7.0]
    am = [FILLER["c"][0] - FILLER["r"] - 9.5, stop[1] - 0.5, a1[2]]     # over the plug top, then down beside it
    leg = ECY.union_all([cyl(a1, am, 8.0), cyl(am, a0, 8.0)])
    stopper = ECY.union_all([plate, foot, leg])
    P.design("clutch_cable_stopper", stopper, m_t(*a0), parent="rig_engine", material=CFG["mat"]["stopper"],
             item=ITEMS["clutch_cable_stopper"], side="R", lod="exterior", drill=True,
             extra={"note": "outer clutch cable bears on the plate (x %.1f); foot on the clutch-cover face z %.1f"
                            % (stop[0] - 6.0, COVER_Z)})
    P.hw("clutch_cable_stopper_bolt", ITEMS["clutch_cable_stopper_bolt"],
         [([foot_c[0], foot_c[1], COVER_Z + 5.0], [0.0, 0.0, -1.0])], parent="rig_engine",
         material=CFG["mat"]["bolt"], side="R", lod="detail")
    grip_checks = rear_grips(P, pv)
    # clearance of the leg to the oil-filler plug (axis along z at FILLER c)
    best = 1e9
    for q0, q1 in ((a1, am), (am, a0)):
        for k in range(41):
            t = k / 40.0
            p = [q0[i] + (q1[i] - q0[i]) * t for i in range(3)]
            if p[2] <= FILLER["top"] + 4.0:
                best = min(best, math.hypot(p[0] - FILLER["c"][0], p[1] - FILLER["c"][1]) - FILLER["r"] - 4.0)
    checks = {"stopperLegToFillerPlugMm": round(best, 2), "coverFaceZ": COVER_Z, **grip_checks}
    man = P.finish({"checks": checks, "layout": {"arm": ARM, "foot": foot_c}})
    return man


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = args[0] if args else os.path.join(REPO, "build", "cad", "dr650se", "fasteners")
    path, man = build(out)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} groups, {man['seconds']} s; checks {man['checks']};"
          f" hygiene errors {len(man['paramHygieneErrors'])}")
    if "--bindings" in sys.argv:
        n = write_bindings(man, os.path.join(REPO, "tools", "asset-pipeline", "bindings", "dr650se.json"), ITEMS,
                           rig_parent=lambda nd: "root" if ("grip" in nd or "416a" in nd) else "rig_engine",
                           runtime={it: {"modelled": "not-modelled", "reason": why} for it, why in NOT_MODELLED.items()})
        print(f"bindings: {n} items locked")
