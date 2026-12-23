"""Generate params/dr650se/_geom_cables.json: seed routing of the DR650SE cables, hoses and wiring harness
(MODELING-PLAN 5.2 step 14, task dr-cables-fasteners, 2026-12-18).

    python3 tools/asset-pipeline/params/dr650se/geom_cables.py

The records hold, per route: catalogue item, outer / inner diameter, minimum bend radius (3 x OD), the SEED waypoint
list (service-manual routing figures read onto the built chassis) and the anchors (ends, clamps, guides) with the
node each one rides on.  pilot/dr650se_cables_route.py relaxes the free (unclamped) waypoints against the built
bike (clearance, bend radius, length so that no steering / suspension pose stretches a cable) and writes the final
waypoint lists to params/dr650se/_cables_routes.json (tag derived, inputs = these seeds).

Waypoint fields (cad/lib/cable_route.py): p (rest pose, app mm), frame (frame / steer / slider / swingarm), kind
(end / stub / clamp / guide / tie = anchored; free = shape point), bow (direction of slack take-up), snap
{node, from}: the end sits on the surface point of `node` nearest to `from` (pilot step, probe of the built GLBs).

Sources
  SM    service manual 99500-42xxx DR650SE, chapter 7 "wiring harness, cable and hose routing": p.7-12..7-14 wire
        routing (harness trunk, branches, clamp call-outs), p.7-15 (PDF p.216) cable routing (clutch / throttle /
        starter), p.7-16 (p.217) speedometer cable, p.7-17 (p.218) carburettor / air-cleaner hoses (vent, overflow,
        fuel, breather), p.7-19 (p.220) front brake hose, p.7-20 (p.221) rear brake hose + reservoir hose.
        (p.7-18 = PAIR hoses, Austria / Switzerland models only: not modelled.)
  PC    SUZ-PC-M1-E24 FIG.130A / 155A / 330A / 350A / 420A / 421A / 462A / 537A / 558A (part names, sizes, qty).
  M     derived: probe of the built bike (build/dr650se.raw.glb, _electrical, _bodywork; scratch anch.py / loc.py:
        node matrices x local feature coordinates of the M1 / M2 parts the cables end on).
  E     engineering estimate (typical Suzuki cable / hose sizes), tol given.
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "_geom_cables.json")
DOCS = {"SM": "SM DR650SE (99500-42xxx) ch.7 routing p.7-12..7-17, 7-19, 7-20 (PDF p.213-221)",
        "PC": "SUZ-PC-M1-E24", "M": "derived (probe of build/dr650se*.raw.glb)", "E": "none (engineering estimate)"}
R = {}


def est(key, value, tol, note, src="E", unit="mm"):
    R[key] = {"value": value, "unit": unit, "tag": "estimated", "tol": tol,
              "source": {"doc": DOCS.get(src, src), "note": note}, "verified": False}


def der(key, value, formula, inputs, unit="mm", note=None):
    R[key] = {"value": value, "unit": unit, "tag": "derived", "formula": formula, "inputs": inputs,
              "source": {"doc": "derived", "note": note or formula}, "verified": False}


def add(a, v, s=1.0):
    return [round(a[i] + v[i] * s, 2) for i in range(3)]


def unit(v):
    n = math.sqrt(sum(c * c for c in v))
    return [c / n for c in v]


def E(name, p, frame="frame", touch=(), snap=None, win=None):
    w = {"name": name, "p": [float(c) for c in p], "frame": frame, "kind": "end", "touch": list(touch)}
    if snap:
        w["snap"] = snap
    if win:
        w["win"] = win
    return w


def sd(size):
    """Stub / guide lead length: the straight the cable needs before its first bend (3 x OD radius + 2 mm)."""
    return round(max(16.0, 3.0 * SIZE[size][0] + 2.0), 1)


def S(name, p, frame="frame", touch=(), win=None):
    w = {"name": name, "p": [float(c) for c in p], "frame": frame, "kind": "stub", "touch": list(touch)}
    if win:
        w["win"] = win
    return w


def F(name, p, bow=None, frame="frame"):
    w = {"name": name, "p": [float(c) for c in p], "frame": frame, "kind": "free"}
    if bow:
        w["bow"] = bow
    return w


def A(name, p, frame="frame", kind="clamp", touch=(), win=None):
    w = {"name": name, "p": [float(c) for c in p], "frame": frame, "kind": kind, "touch": list(touch)}
    if win:
        w["win"] = win
    return w


# ===================================================================== anchors on the built bike (M probes)
A_ = {}


def anchor(key, value, formula, inputs, note=None):
    A_[key] = value
    der("geom.cables.anchor." + key, value, formula, inputs, note=note)


anchor("throttle_case_out", {"pull": [897.0, 1119.0, 268.0], "return": [883.0, 1119.0, 268.0], "dir": [0, -1, 0]},
       "throttle_case bottom face (bb y 1119) at the two cable adjuster bores, 14 mm apart along x",
       ["geom.fs.throttle_case"], note="probe: throttle_case bb x 868-908, y 1119-1163, z 260-281 (rig_steer)")
anchor("clutch_adjuster_out", {"p": [906.0, 1144.0, -184.0], "dir": [0, 0, 1]},
       "clutch_cable_adjuster inner end (bb z -206..-184, axis z through (906, 1144))", ["geom.fs.clutch_adjuster"])
anchor("starter_lever_out", {"p": [898.0, 1113.0, -246.0], "dir": [0, -1, 0]},
       "handle_switch_l bottom face (bb y 1113), choke-lever cable bore under the lever pivot", ["geom.fs.switch_l"])
carb_C, carb_up, carb_rear = [734.5, 688.2, 0.0], [-0.2306, 0.9730, 0.0], [-0.9730, -0.2306, 0.0]
anchor("carb_throttle", {"pull": [698.5, 710.4, -50.0], "return": [679.1, 705.8, -50.0], "dir": carb_up},
       "carb cable bracket top (local y 44..56 -> z -50; local x 8..30 -> the two adjuster bores), axis = carb up",
       ["geom.intake.carb"], note="carb frame: C (734.5, 688.2, 0), up (-0.23, 0.97, 0), local y = app -z")
anchor("carb_starter", {"p": [675.2, 661.8, -65.0], "dir": [0, 0, -1]},
       "starter plunger cap end, carb local (-12, 65, 64): cable leaves along app -z", ["geom.intake.carb"])
anchor("carb_fuel_nipple", {"tip": [653.7, 622.9, -10.0], "dir": carb_rear, "len": 12.0, "od": 8.0},
       "fuel inlet nipple, carb local (-45, 10, 94), pointing rearward (carb +z)", ["geom.intake.carb"])
anchor("fuel_cock_outlet", {"tip": [730.0, 757.4, -87.7], "dir": [-0.5, -0.8, 0.33], "len": 22.0, "od": 9.0},
       "fuel cock outlet spigot (intake package, 421A-1): tip + axis", ["geom.intake.fuel_cock"])
# Follow the modelled master cylinder at the right grip. The union points
# down below the boss. Keep the 1.5 mm washer and existing 7.5 mm hose eye.
def front_mc_eye():
    def params(file):
        with open(os.path.join(HERE, file + ".json")) as f:
            return json.load(f)["params"]

    def dimension(records, key, unit="mm"):
        record = records[key]
        if record["unit"] != unit:
            raise ValueError(f"{key} must be in {unit}")
        return record["value"]

    wheel = params("_geom_front_wheel")
    grip = dimension(params("controls"), "rider.grip_r", "m")
    x, y, z = (v * 1000 for v in grip)
    bar = dimension(params("triple_clamp"), "handlebar.dia")
    mc = "geom.brake.front.mc."
    offset, length, width, height = (dimension(wheel, mc + k) for k in
                                     ("inboard_from_grip", "body_len", "body_w", "body_h"))
    # See cad/lib/front_wheel_build.py and cad/lib/brake.py, master_cylinder.
    eye = 7.5
    centre = [x + bar / 2 + width * 0.55 + 2, y - 2 - height / 2 - 8 - 1.5 - eye / 2,
              z - offset + 8 - length / 4]
    return {"c": [round(c, 2) for c in centre], "axis": [0, 1, 0], "t": eye}


anchor("front_mc_eye", front_mc_eye(),
       "front MC banjo eye at the downward outlet, set by the grip, clamp and boss position "
       "(brake_union_front_1, 1.5 mm sealing washer and 7.5 mm eye)",
       ["rider.grip_r", "handlebar.dia", "geom.brake.front.mc.inboard_from_grip", "geom.brake.front.mc.body_len",
        "geom.brake.front.mc.body_w", "geom.brake.front.mc.body_h"])
anchor("front_caliper_eye", {"c": [1376.0, 395.2, -95.25], "axis": [0, 0, 1], "t": 7.5},
       "caliper banjo eye (brake_union_front_2, bolt along z)", ["geom.front_caliper"])
anchor("upper_bracket_clip", {"c": [1045.21, 1078.19, -18.0], "axis": [0.0, 0.0, 1.0], "w_in": 10.0},
       "upper_bracket_clip U (local (0, 5, 0)) under the upper-bracket front edge; the hose passes laterally (app z) "
       "in front of the head-tube top (fork_steering_build: clip U turned into the steering plane, step 14 fix)",
       ["geom.tc.clip"])
anchor("lower_hose_guide", {"c": [1103.49, 826.6, -103.1], "axis": [0, 0, 1], "hole_r": 4.5, "t": 2.5},
       "brake_hose_guide_lower ring (local (-33.4, -13.36, 0), hole r 4.5, plate 2.5): hose passes along app z",
       ["geom.tc.hose_guide"])
anchor("slider_hose_clamp", {"c": [1280.06, 543.63, -106.6], "axis": [-0.4772, 0.8788, 0.0], "loop_r": 4.0},
       "brake_hose_clamp_front loop (local (-49.75, 271, -13.75) in fork_slider_l, inner r 4, axis = leg)",
       ["geom.fork.hose_clamp"])
anchor("speedo_port", {"tip": [1482.53, 391.6, 57.0], "dir": [-0.1736, 0.9848, 0.0], "od": 14.0},
       "speedometer gearbox cable port tip (r 43 at port angle 100 deg, z 57)", ["geom.front_wheel.speedo.port_angle_deg"])
anchor("meter_socket", {"p": [1110.77, 1153.65, -16.0], "dir": [0.7659, -0.6429, 0.0]},
       "speedometer cable socket bottom (meter_socket local (14, 10, -84)), axis = meter -z", ["geom.elec.meter"])
anchor("right_slider_guide", {"c": [1280.06, 543.63, 106.6], "axis": [-0.4772, 0.8788, 0.0]},
       "mirror of the left hose-clamp loop on the right slider's boot-guide lug (long loop guide 330A-14)",
       ["geom.fork.hose_clamp"])
anchor("rear_mc_eye", {"c": [414.4, 475.7, 143.3], "axis": [-0.4802, 0.8772, 0.0], "t": 7.5},
       "rear MC banjo eye (brake_union_rear_1, bolt axis = MC axis)", ["geom.rear_mc"])
anchor("rear_caliper_eye", {"c": [61.5, 386.3, 110.5], "axis": [0, 0, 1], "t": 7.5},
       "rear caliper banjo eye (brake_union_rear_2, bolt along z)", ["geom.rear_caliper"])
anchor("swingarm_guides", {"c": [[328.3, 441.3, 123.0], [168.3, 403.4, 123.0]], "axis": [0.9730, 0.2306, 0.0],
                           "hole_d": 9.0},
       "brake_hose_guides_rear loop centres (rear_wheel package, hole 9; loop 9.5 mm outboard of the M5 screw, "
       "rear_wheel CFG hose_guide_loop_off)", ["geom.rear_wheel.hose_guides"])
anchor("reservoir_nozzle", {"p": [418.2, 598.0, 105.0], "dir": [0, -1, 0], "od": 9.0, "tip_y": 588.0},
       "reservoir nozzle (reservoir_body_rear bottom, OD 9, tip y 588)", ["geom.rear_wheel.reservoir"])
anchor("mc_spigot", {"top": [394.49, 458.01, 143.25], "base": [398.82, 450.12, 143.25], "dir": [-0.4802, 0.8772, 0.0],
                     "od": 7.0},
       "mc_connector_rear spigot (local x -26, y -9..0 in the MC frame, OD 7)", ["geom.rear_mc"])
anchor("breather_spigot", {"tip": [617.0, 575.0, -40.0], "base": [628.9, 575.0, -40.0], "dir": [-1, 0, 0], "od": 10.0},
       "crankcase breather cover spigot (engine_exterior breather_cover, OD 10, pointing rearward since 2026-12-18)",
       ["geom.engine.breather"])
anchor("drain_plug", {"c": [360.0, 644.0, -62.0], "axis": [0, 1, 0], "od": 13.0},
       "air-cleaner drain plug body (intake package: OD 13, y0 - 6 .. y0 - 30 under the drain spigot at (360, 662, -62))",
       ["geom.intake.airbox"])
anchor("clutch_arm", {"axis_p": [670.0, 503.0, 154.0], "tip": [670.0, 508.0, 184.0], "stopper": [742.0, 508.0, 184.0]},
       "clutch release pinion top (bb x 664-676, y 449-503, z 148-160); arm 201A-23 on the pinion top pointing "
       "outboard (+z, 30 mm), the cable pulls it forward; stopper 462A-11 bolted to the clutch-cover face ahead of it",
       ["geom.engine.clutch_release"], note="the clutch cover top is y 548 inboard of z 150: the arm stays outboard")

# ===================================================================== sizes (OD / ID) and bend radii
SIZE = {
    "throttle": (6.0, 0.0, 1.0, "E", "throttle cable outer casing OD 6 (typical Suzuki 58300-series)"),
    "clutch": (7.0, 0.0, 1.0, "E", "clutch cable outer casing OD 7"),
    "starter": (5.0, 0.0, 1.0, "E", "starter (choke) cable casing OD 5"),
    "speedo": (6.5, 0.0, 1.0, "E", "speedometer cable casing OD 6.5"),
    "brake_hose": (8.0, 3.2, 2.0, "E", "brake hose OD 8 (fits the M1 slider clamp loop ID 8 and the guide holes 9)"),
    "reservoir_hose": (12.0, 9.2, 1.0, "PC", "reservoir hose OD 12 = clip ID 12 (558A-21); ID opened to 9.2 over "
                       "the OD 9 nozzle"),
    "fuel_hose": (11.0, 9.2, 0.0, "PC", "HOSE (7X11X160) 421A-5: OD 11; ID 7 opened to 9.2 over the OD 9 cock outlet"),
    "vent_hose": (8.5, 4.5, 0.0, "PC", "HOSE (4.5X8.5X600) 130A-38"),
    "small_hose": (7.0, 4.0, 1.0, "E", "carb overflow / air vent hoses 130A-18 / 39: OD 7"),
    "breather": (15.0, 10.2, 2.0, "E", "breather tube OD 15 over the OD 10 spigot"),
    "harness": (16.0, 0.0, 3.0, "E", "harness trunk bundle (electrical geom.elec.harness.bundleDia 16)"),
    "branch": (8.0, 0.0, 2.0, "E", "harness branch bundles OD 8"),
    "switch_branch": (10.0, 0.0, 2.0, "E", "handlebar switch harnesses OD 10"),
    "wire_main": (8.0, 0.0, 1.0, "E", "battery + / - and starter motor wires (8 mm insulated)"),
    "ht_cord": (7.0, 0.0, 0.5, "E", "high-tension cords OD 7"),
    "inner_cable": (2.0, 0.0, 0.2, "E", "clutch inner cable 2 mm (stopper -> arm)"),
}
for k, (od, id_, tol, src, note) in SIZE.items():
    if tol:
        est(f"geom.cables.size.{k}", {"od": od, "id": id_, "rmin": round(3.0 * od, 2)}, tol, note, src=src)
    else:
        R[f"geom.cables.size.{k}"] = {"value": {"od": od, "id": id_, "rmin": round(3.0 * od, 2)}, "unit": "mm",
                                      "tag": "oem-manual", "source": {"doc": DOCS["PC"], "note": note},
                                      "verified": True}

# ===================================================================== routes (seeds)
ROUTES = []


def route(name, item, size, wps, *, node, group=None, poses="static", sm=None, material="cable", note="", hollow=False,
          rpref=None):
    ROUTES.append({"name": name, "item": item, "size": size, "node": node, "group": group or name, "poses": poses,
                   "sm": sm, "material": material, "note": note, "hollow": hollow, "waypoints": wps,
                   **({"rpref": rpref} if rpref else {})})


# --- handlebar cable stations (SM 7-15 top view: one clamp right of the stem holding the clutch, both throttle and
#     the starter cables, a clamp left of the stem for the throttle + starter cables, a clip on the right bar).
#     Bar centreline read off the built fork_steering handlebar (straight z -70..70 at x 992.8 / y 1119.4; z 110 at
#     977.0 / 1124.1); the cables lie on the bar's front face, angle from +x toward +y, r = bar 11.1 + cable r + 0.4
BAR_C = [(-110.0, 977.0, 1124.1), (-70.0, 992.8, 1119.4), (70.0, 992.8, 1119.4), (110.0, 977.0, 1124.1)]


def bar_at(z, ang_deg, od):
    for (z0, x0, y0), (z1, x1, y1) in zip(BAR_C, BAR_C[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            cx, cy = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            break
    rr = 11.1 + od / 2.0 + 1.2                      # bar 22.2 (7/8 in) + casing + 1.2 clearance
    a = math.radians(ang_deg)
    return [round(cx + rr * math.cos(a), 2), round(cy + rr * math.sin(a), 2), z]


BAR_ST = {"bar_tie": 10.0, "bar_clamp_l": -90.0, "bar_clip_r": 100.0}
BAR_ANG = {"clutch": 75.0, "throttle_pull": 45.0, "throttle_return": 15.0, "starter": -15.0}
# the handlebar holders (z +-35..65, x <= 1009) and their front bolts (x <= 1023, y 1087-1145) sit on the cable path
# between the bar stations: the cables pass in front of them (seed points, relaxed by the router), stacked in y
HOLD_X = 1031.0
HOLD_Y = {"throttle_pull": 1129.0, "throttle_return": 1121.0}


def BA(name, route_name, size):
    return A(name, bar_at(BAR_ST[name], BAR_ANG[route_name], SIZE[size][0]), "steer", "clamp", touch=["handlebar"],
             win=8.0)


# --- throttle cables (462A-13, pull + return): right bar -> in front of the head tube -> left, down under the tank
#     to the carb cable bracket (SM 7-15: throttle + starter cables on the left side of the frame, frame clamp 462A-12
#     on the left of the head, clip 462A-15 near the carb)
tc, ca = A_["throttle_case_out"], A_["carb_throttle"]
for i, (nm, off) in enumerate((("pull", 0.0), ("return", -9.0))):
    p0 = tc[nm]
    pe = ca[nm]
    route(f"throttle_{nm}", "a_462a_handlebar__r13", "throttle", [
        E("bar", p0, "steer", touch=["throttle_case"]),
        S("bar_out", add(p0, [0, -1, 0], sd("throttle")), "steer", touch=["throttle_case"]),
        F("bar_loop", [950.0, 1100.0, 190.0], bow=[1, 0, 0]),
        BA("bar_clip_r", f"throttle_{nm}", "throttle"),
        F("holder_r", [HOLD_X, HOLD_Y[f"throttle_{nm}"], 50.0], frame="steer"),
        BA("bar_tie", f"throttle_{nm}", "throttle"),
        F("holder_l", [HOLD_X, HOLD_Y[f"throttle_{nm}"], -50.0], frame="steer"),
        BA("bar_clamp_l", f"throttle_{nm}", "throttle"),
        F("top_front_l", [1080.0, 1100.0 + off, -56.0 - 0.6 * off], frame="steer"),
        F("head_l", [1075.0 + off, 960.0 + off, -60.0], bow=[1, 0, 0]),
        A("frame_clamp", [1058.0 + 0.5 * off, 862.0 + off, -30.0 + off], "frame", "clamp"),
        F("under_tank", [850.0, 776.0 + off, -56.0 + off]),
        F("under_tank_rear", [790.0, 768.0 + off, -50.0]),
        A("carb_clip", add(pe, ca["dir"], 2 * sd("throttle")), "frame", "clamp"),
        S("carb_in", add(pe, ca["dir"], sd("throttle")), touch=["carburetor"]),
        E("carb", pe, touch=["carburetor"]),
    ], node=f"throttle_cable_{nm}", group="throttle", poses="steer", sm="7-15 (p.216)",
        note="THROTTLE CABLE ASSY = pull + return cables (2 nodes for 1 assy)")
# --- starter (choke) cable (462A-14): left switch -> left of the head tube -> left side under the tank -> plunger cap
st, cs = A_["starter_lever_out"], A_["carb_starter"]
route("starter", "a_462a_handlebar__r14", "starter", [
    E("lever", st["p"], "steer", touch=["handle_switch_l"]),
    S("lever_out", add(st["p"], st["dir"], sd("starter")), "steer", touch=["handle_switch_l"]),
    F("bar_loop", [960.0, 1110.0, -170.0], bow=[1, 0, 0]),
    BA("bar_clamp_l", "starter", "starter"),
    BA("bar_tie", "starter", "starter"),
    F("head_l", [1068.0, 960.0, -70.0], bow=[1, 0, 0]),
    A("frame_clamp", [1050.0, 850.0, -44.0], "frame", "clamp"),
    F("under_tank", [860.0, 778.0, -66.0]),
    F("carb_side", [700.0, 700.0, -100.0]),
    S("cap_in", add(cs["p"], cs["dir"], sd("starter")), touch=["carburetor", "cap_130a"]),
    E("cap", cs["p"], touch=["carburetor", "cap_130a"]),
], node="starter_cable", poses="steer", sm="7-15 (p.216)")
# --- clutch cable (462A-9): left lever -> crosses in front of the head -> right of the backbone (tie L235 462A-16)
#     -> down between the cylinder and the exhaust pipe -> stopper 462A-11 on the clutch cover -> release arm 201A-23
cl, arm = A_["clutch_adjuster_out"], A_["clutch_arm"]
route("clutch", "a_462a_handlebar__r9", "clutch", [
    E("lever", cl["p"], "steer", touch=["clutch_cable_adjuster", "clutch_cable_adjuster_nut"]),
    S("lever_out", add(cl["p"], cl["dir"], sd("clutch")), "steer", touch=["clutch_cable_adjuster"]),
    F("bar_loop", [985.0, 1130.0, -100.0], bow=[1, 0, 0]),
    BA("bar_tie", "clutch", "clutch"),
    F("head_r", [1075.0, 960.0, 60.0], bow=[1, 0, 0]),
    A("frame_tie", [1058.0, 860.0, 30.0], "frame", "tie"),
    F("under_tank", [860.0, 776.0, 60.0]),
    F("cyl_r", [815.0, 700.0, 118.0]),
    F("cyl_r_low", [812.0, 585.0, 122.0]),
    F("cover_front", [790.0, 525.0, 168.0]),
    S("stopper_in", add(arm["stopper"], [1, 0, 0], sd("clutch")), touch=["clutch_cable_stopper"]),
    E("stopper", arm["stopper"], touch=["clutch_cable_stopper"]),
], node="clutch_cable", poses="steer", sm="7-15 (p.216)")
# --- speedometer cable (330A-12): meter socket -> in front of the head -> fender guide No.2 (330A-16) -> long loop
#     guide on the right slider (330A-14) -> speedometer gearbox port (SM 7-16)
ms, sp, rg = A_["meter_socket"], A_["speedo_port"], A_["right_slider_guide"]
ax = rg["axis"]
route("speedo", "a_330a_speedometer__r12", "speedo", [
    E("meter", ms["p"], "steer", touch=["meter_socket", "speedometer"]),
    S("meter_out", add(ms["p"], ms["dir"], sd("speedo")), "steer", touch=["meter_socket", "speedometer"]),
    F("headlamp_back", [1135.0, 1085.0, 30.0], frame="steer"),
    F("fork_r", [1185.0, 940.0, 46.0], frame="steer"),
    dict(A("fender_guide", [1200.0, 887.0, 42.0], "steer", "guide", touch=["front_fender_451a", "meter_cable_guide_no2"]),
         mount="front_fender_451a"),
    F("leg_loop", [1215.0, 760.0, 110.0], bow=[1, 0.3, 0.3]),
    A("slider_guide_in", add(rg["c"], ax, sd("speedo")), "slider", "guide", touch=["speedo_cable_guide"]),
    A("slider_guide_out", add(rg["c"], ax, -sd("speedo")), "slider", "guide", touch=["speedo_cable_guide"]),
    F("drive_loop", [1400.0, 470.0, 75.0]),
    S("port_in", add(sp["tip"], sp["dir"], sd("speedo")), "slider", touch=["speedo_drive"]),
    E("port", sp["tip"], "slider", touch=["speedo_drive"]),
], node="speedometer_cable", poses="steer_fork", sm="7-16 (p.217)")
# --- front brake hose (537A-14): MC union (45 deg) -> upper-bracket clip -> lower-bracket guide -> slider clamp ->
#     caliper union (SM 7-19)
me, ce = A_["front_mc_eye"], A_["front_caliper_eye"]
d_mc = unit([0.70, 0.0, -0.714])
uc, lg, scl = A_["upper_bracket_clip"], A_["lower_hose_guide"], A_["slider_hose_clamp"]
d_cal = unit([-0.4772, 0.8788, 0.0])
route("front_brake_hose", "a_537a_front_master_cylinder__r14", "brake_hose", [
    E("mc", add(me["c"], d_mc, 16.0), "steer", touch=["master_cylinder_front", "brake_union_front_1"]),
    S("mc_out", add(me["c"], d_mc, 16.0 + sd("brake_hose")), "steer", touch=["master_cylinder_front"]),
    F("bar_run", [1000.0, 1095.0, 90.0], frame="steer"),
    F("bracket_front", [1062.0, 1092.0, 40.0], frame="steer"),
    A("clip_in", add(uc["c"], [0, 0, 1], sd("brake_hose")), "steer", "guide",
      touch=["upper_bracket_clip", "upper_bracket"], win=40.0),
    A("clip_out", add(uc["c"], [0, 0, 1], -sd("brake_hose")), "steer", "guide",
      touch=["upper_bracket_clip", "upper_bracket"], win=40.0),
    F("head_front", [1100.0, 990.0, -40.0], frame="steer"),
    F("guide_above", [1103.0, 860.0, -78.0], frame="steer"),
    A("guide_in", add(lg["c"], [0, 0, 1], sd("brake_hose")), "steer", "guide", touch=["brake_hose_guide_lower"],
      win=34.0),
    A("guide_out", add(lg["c"], [0, 0, 1], -sd("brake_hose")), "steer", "guide", touch=["brake_hose_guide_lower"],
      win=34.0),
    F("loop", [1150.0, 760.0, -128.0], bow=[1, 0.2, -0.3]),
    F("leg", [1240.0, 620.0, -118.0]),
    A("clamp_in", add(scl["c"], scl["axis"], sd("brake_hose")), "slider", "clamp",
      touch=["brake_hose_clamp_front", "fork_boot_guide_l"], win=34.0),
    A("clamp_out", add(scl["c"], scl["axis"], -sd("brake_hose")), "slider", "clamp",
      touch=["brake_hose_clamp_front", "fork_boot_guide_l"], win=34.0),
    S("cal_in", add(ce["c"], d_cal, 16.0 + sd("brake_hose")), "slider",
      touch=["caliper_front", "brake_union_front_2", "caliper_bracket_front", "caliper_boot_front_b"]),
    E("caliper", add(ce["c"], d_cal, 16.0), "slider",
      touch=["caliper_front", "brake_union_front_2", "caliper_bracket_front", "caliper_boot_front_b"]),
], node="front_brake_hose", poses="steer_fork", sm="7-19 (p.220)", material="hose")
# --- rear brake hose (558A-22): MC union -> loop -> swingarm guides -> caliper union (SM 7-20)
re_, rc, sg = A_["rear_mc_eye"], A_["rear_caliper_eye"], A_["swingarm_guides"]
d_rmc = unit([-0.62, -0.34, 0.707])
gx = sg["axis"]
route("rear_brake_hose", "a_558a_rear_master_cylinder__r22", "brake_hose", [
    E("mc", add(re_["c"], d_rmc, 16.0), touch=["master_cylinder_rear", "brake_union_rear_1"]),
    S("mc_out", add(re_["c"], d_rmc, 16.0 + sd("brake_hose")), touch=["master_cylinder_rear"]),
    F("loop", [345.0, 470.0, 150.0], bow=[0, 1, 0.3]),
    A("guide1_in", add(sg["c"][0], gx, sd("brake_hose")), "swingarm", "guide", touch=["brake_hose_guides_rear"],
      win=34.0),
    A("guide1_out", add(sg["c"][0], gx, -8.0), "swingarm", "guide", touch=["brake_hose_guides_rear"]),
    A("guide2_in", add(sg["c"][1], gx, 8.0), "swingarm", "guide", touch=["brake_hose_guides_rear"]),
    A("guide2_out", add(sg["c"][1], gx, -8.0), "swingarm", "guide", touch=["brake_hose_guides_rear"]),
    S("cal_in", add(rc["c"], gx, 16.0 + sd("brake_hose")), "swingarm", touch=["caliper_rear", "brake_union_rear_2"]),
    E("caliper", add(rc["c"], gx, 16.0), "swingarm", touch=["caliper_rear", "brake_union_rear_2"]),
], node="rear_brake_hose", poses="rear", sm="7-20 (p.221)", material="hose")
# --- reservoir hose (558A-20): reservoir nozzle -> MC connector spigot, between the frame and the union (SM 7-20)
rn, msp = A_["reservoir_nozzle"], A_["mc_spigot"]
route("reservoir_hose", "a_558a_rear_master_cylinder__r20", "reservoir_hose", [
    E("reservoir", rn["p"], touch=["reservoir_body_rear", "reservoir_hose_clips_rear", "brake_reservoir_rear"]),
    S("nozzle", [418.2, 584.0, 105.0], touch=["reservoir_body_rear", "reservoir_hose_clips_rear"]),
    F("drop", [405.0, 520.0, 128.0]),
    S("spigot_in", add(msp["top"], msp["dir"], 14.0), touch=["mc_connector_rear", "master_cylinder_rear",
                                                             "reservoir_hose_clips_rear"]),
    E("spigot", msp["base"], touch=["mc_connector_rear", "master_cylinder_rear", "reservoir_hose_clips_rear",
                                    "mc_circlip_rear"]),
], node="reservoir_hose_rear", poses="static", sm="7-20 (p.221)", material="hose", hollow=True)
# --- fuel hose (421A-5): fuel cock outlet -> carb fuel nipple (SM 7-17)
fc, fn = A_["fuel_cock_outlet"], A_["carb_fuel_nipple"]
route("fuel_hose", "a_421a_fuel_cock__r5", "fuel_hose", [
    E("cock", add(fc["tip"], fc["dir"], -14.0), touch=["fuel_cock"]),
    S("cock_tip", fc["tip"], touch=["fuel_cock"]),
    F("drop", [700.0, 690.0, -75.0]),
    F("behind", [630.0, 625.0, -40.0]),
    S("nipple_in", add(fn["tip"], fn["dir"], 14.0), touch=["carburetor"]),
    E("nipple", add(fn["tip"], fn["dir"], -10.0), touch=["carburetor"]),
], node="fuel_hose", poses="static", sm="7-17 (p.218)", material="fuel_hose", hollow=True)
# --- carburettor hoses (130A-18 overflow, 130A-38 air vent R, 130A-39 air vent L): carb body -> down behind the
#     engine, open ends below the swingarm pivot (SM 7-17: overflow between engine and frame on the left, air vent
#     hose outside the clutch cable on the right)
route("carb_overflow", "a_130a_carburetor__r18", "small_hose", [
    E("bowl", [705.0, 625.0, -28.0], touch=["carburetor", "drain_screw"],
      snap={"node": "carburetor", "from": [700.0, 615.0, -40.0]}),
    F("left", [690.0, 590.0, -60.0]),
    F("spar", [610.0, 470.0, -88.0]),
    F("low", [585.0, 330.0, -92.0]),
    E("open", [580.0, 255.0, -92.0]),
], node="carb_overflow_hose", sm="7-17 (p.218)", material="vent_hose")
route("carb_vent_r", "a_130a_carburetor__r38", "vent_hose", [
    E("carb", [735.0, 705.0, 34.0], touch=["carburetor"], snap={"node": "carburetor", "from": [735.0, 712.0, 50.0]}),
    F("out", [720.0, 700.0, 70.0]),
    F("cover", [650.0, 600.0, 120.0]),
    F("down", [600.0, 450.0, 130.0]),
    E("open", [595.0, 255.0, 128.0]),
], node="carb_vent_hose_r", sm="7-17 (p.218)", material="vent_hose")
route("carb_vent_l", "a_130a_carburetor__r39", "small_hose", [
    E("carb", [735.0, 705.0, -34.0], touch=["carburetor"], snap={"node": "carburetor", "from": [735.0, 712.0, -50.0]}),
    F("out", [722.0, 690.0, -80.0]),
    F("spar", [630.0, 520.0, -95.0]),
    F("low", [598.0, 380.0, -100.0]),
    E("open", [592.0, 255.0, -100.0]),
], node="carb_vent_hose_l", sm="7-17 (p.218)", material="vent_hose")
# --- crankcase breather (155A-10 tube assy + 155A-12 joint): breather cover spigot -> joint -> up the left side of
#     the carb -> air-cleaner box front (SM 7-17)
bs = A_["breather_spigot"]
route("breather", "a_155a_air_cleaner__r10", "breather", [
    E("spigot", add(bs["base"], bs["dir"], 2.0), touch=["breather_cover"]),
    S("spigot_tip", add(bs["tip"], bs["dir"], sd("breather") - 10.0), touch=["breather_cover"]),
    F("low", [548.0, 605.0, -58.0]),
    E("box", [545.0, 690.0, -70.0], touch=["air_cleaner"], snap={"node": "air_cleaner", "from": [545.0, 680.0, -72.0],
                                                                 "search": 30.0}),
], node="breather_tube", sm="7-17 (p.218)", material="hose", hollow=True)

# --- wiring harness (350A-1): trunk + branches, seeds = electrical geom.elec.harness waypoints (SM 7-12 / 7-13)
#     corrected onto the built bike (the electrical seeds sit inside the fuel-tank tunnel walls / backbone at x 860 -
#     700); ties (350A-4..13 and 155A-24) at the electrical package's tie stations
TRUNK = [
    E("headlamp_connectors", [1102.0, 1000.0, -20.0], "steer", touch=["headlamp_socket_cover", "headlamp_housing"],
      snap={"node": "headlamp_socket_cover", "from": [1092.0, 990.0, -30.0], "search": 20.0}),
    A("steering_head_front", [1095.0, 1000.0, -45.0], "steer", "tie"),
    A("head_tube_left", [1072.0, 935.0, -50.0], "frame", "tie"),
    F("backbone_left_front", [1062.0, 870.0, -40.0]),
    F("backbone_left_mid", [900.0, 785.0, -70.0]),
    F("backbone_left_rear", [800.0, 772.0, -62.0]),
    F("spar_junction_left", [660.0, 790.0, -70.0]),
    F("airbox_top", [540.0, 835.0, -20.0]),
    F("battery_top_left", [420.0, 800.0, -8.0]),
    A("relay_area", [400.0, 800.0, -5.0], "frame", "tie"),      # beside the battery top (325, 740 is a closed pocket)
    F("under_seat_tray", [225.0, 880.0, 0.0]),
    F("rear_fender_front", [20.0, 915.0, 0.0]),
    E("tail_lamp", [-200.0, 912.0, 30.0], touch=["rear_fender_body_474a", "tail_lamp", "tail_lamp_pad"],
      snap={"node": "rear_fender_body_474a", "from": [-200.0, 880.0, 30.0], "search": 20.0}),
]
route("harness_trunk", "a_350a_wiring_harness__r1", "harness", TRUNK, node="harness_trunk", group="harness",
      poses="steer", sm="7-12 / 7-13 (p.213-214)", material="harness")
BR = {   # branch: (start trunk station, frame, seed points..., end node, snap-from point, size)
    "switch_l": ("steering_head_front", "steer", [[1060.0, 1095.0, -80.0], [950.0, 1112.0, -200.0]],
                 "handle_switch_l", [890.0, 1105.0, -262.0], "switch_branch"),
    "switch_r": ("steering_head_front", "steer", [[1080.0, 1080.0, 40.0], [960.0, 1110.0, 190.0]],
                 "handle_switch_r", [890.0, 1105.0, 262.0], "switch_branch"),
    "meter_ignition": ("steering_head_front", "steer", [[1100.0, 1100.0, 10.0]], "ignition_switch",
                       [1075.0, 1160.0, 40.0], "branch"),
    "speedometer": ("steering_head_front", "steer", [[1108.0, 1120.0, -40.0]], "meter_harness_clamp",
                    [1112.0, 1165.0, -66.0], "branch"),
    "turn_front_l": ("steering_head_front", "steer", [[1110.0, 1036.0, -70.0]], "turn_lamp_front_l",
                     [1112.0, 1044.0, -95.0], "branch"),
    "turn_front_r": ("steering_head_front", "steer", [[1112.0, 1040.0, 60.0]], "turn_lamp_front_r",
                     [1112.0, 1044.0, 95.0], "branch"),
    "horn": ("head_tube_left", "frame", [[1030.0, 870.0, -40.0]], "horn", [1010.0, 800.0, -50.0], "branch"),
    "ignition_coil": ("backbone_left_mid", "frame", [[905.0, 875.0, -30.0]], "ignition_coil",
                      [905.0, 890.0, -40.0], "branch"),
    "generator": ("spar_junction_left", "frame", [[640.0, 640.0, -100.0], [700.0, 560.0, -100.0]], "magneto_cover",
                  [720.0, 540.0, -110.0], "branch"),
    "side_stand_switch": ("spar_junction_left", "frame", [[600.0, 600.0, -110.0], [600.0, 420.0, -125.0]],
                          "side_stand_switch", [726.5, 318.0, -139.0], "branch"),
    "rear_brake_switch": ("relay_area", "frame", [[420.0, 600.0, 100.0], [520.0, 470.0, 135.0]], "stop_switch",
                          [557.6, 430.0, 140.0], "branch"),
    "starter_motor": ("relay_area", "frame", [[480.0, 690.0, 25.0], [640.0, 640.0, 40.0]], "starting_motor",
                      [705.0, 600.0, 45.0], "wire_main"),
    "battery_plus": ("relay_area", "frame", [[400.0, 790.0, 55.0]], "battery", [440.0, 790.0, 55.0], "wire_main"),
    "battery_minus": ("relay_area", "frame", [[330.0, 790.0, 55.0]], "battery", [320.0, 790.0, 55.0], "wire_main"),
    "regulator": ("relay_area", "frame", [[290.0, 790.0, -50.0]], "regulator_rectifier", [275.0, 815.0, -95.0],
                  "branch"),
    "cdi_relays": ("under_seat_tray", "frame", [[220.0, 860.0, 20.0]], "cdi_unit", [232.0, 860.0, 0.0], "branch"),
    "turn_rear_l": ("tail_lamp", "frame", [[-190.0, 905.0, -60.0]], "turn_lamp_rear_l", [-190.0, 940.0, -90.0],
                    "branch"),
    "turn_rear_r": ("tail_lamp", "frame", [[-190.0, 905.0, 60.0]], "turn_lamp_rear_r", [-190.0, 940.0, 90.0],
                    "branch"),
    "license_lamp": ("tail_lamp", "frame", [[-300.0, 905.0, 0.0]], "license_lamp", [-376.0, 900.0, 0.0], "branch"),
}
tp = {w["name"]: w for w in TRUNK}
for b, (st0, fr, seeds, nd, frm, size) in BR.items():
    s0 = tp[st0]
    wps = [A("trunk", s0["p"], s0["frame"], "stub", win=12.0)]
    wps[0]["station"] = st0
    wps += [F(f"s{i}", p, bow=None) for i, p in enumerate(seeds)]
    wps.append(E("end", frm, fr, touch=[nd] + (["turn_nut_front"] if b.startswith("turn_front") else []),
                 snap={"node": nd, "from": frm}))   # front turn-lamp wires exit the stalk through its nut
    route(f"harness_{b}", "a_350a_wiring_harness__r1", size, wps, node=f"harness_{b}", group="harness",
          poses="steer" if fr == "steer" or s0["frame"] == "steer" else "static", sm="7-12 / 7-13 (p.213-214)",
          material="harness")
# high-tension cords (part of 312A-9 COIL ASSY): coil towers -> plug caps
for s, frm, seeds in (("l", [895.0, 700.0, -112.0], [[905.0, 860.0, -45.0], [905.0, 760.0, -95.0]]),
                      ("r", [856.0, 712.0, 118.0], [[905.0, 860.0, 45.0], [880.0, 760.0, 100.0]])):
    zc = -36.0 if s == "l" else 36.0
    route(f"ht_cord_{s}", "a_312a_electrical__r9", "ht_cord", [
        E("coil", [918.0, 900.0, zc], touch=["ignition_coil"], snap={"node": "ignition_coil",
                                                                      "from": [918.0, 895.0, zc * 1.5]}),
        *[F(f"s{i}", p) for i, p in enumerate(seeds)],
        E("cap", frm, touch=[f"spark_plug_cap_{s}"], snap={"node": f"spark_plug_cap_{s}", "from": frm}),
    ], node=f"ht_cord_{s}", group="ht", sm="7-12 (p.213)", material="ht_cord")

der("geom.cables.routes.seed", ROUTES, "SM routing figures read onto the built bike (seed waypoints; relaxed by "
    "pilot/dr650se_cables_route.py into _cables_routes.json)", ["geom.cables.anchor.*", "geom.elec.harness"])
# ===================================================================== clamps / ties / guides on the routes
CLAMPS = [
    # item, route(s), station waypoint, kind, note
    ("a_462a_handlebar__r16", ["clutch", "throttle_pull", "throttle_return", "starter"], "bar_tie", "tie",
     "CLAMP (L:235) 09407-25401: ties the clutch, both throttle and the starter cable to the handlebar right of the "
     "stem (SM 7-15 top view, 'Clamp: clutch cable / throttle cables / starter cable')"),
    ("a_462a_handlebar__r12", ["throttle_pull", "throttle_return", "starter"], "bar_clamp_l", "band",
     "CLAMP 09403-09328: holds the throttle + starter cables to the handlebar left of the stem (SM 7-15 top view, "
     "'Clamp: throttle cables / starter cable')"),
    ("a_462a_handlebar__r15", ["throttle_pull", "throttle_return"], "bar_clip_r", "clip",
     "CLIP 09408-00066: clip on the right handlebar beside the brake hose (SM 7-15 top view 'Clip'); holds the "
     "throttle cables (which cable it holds is not legible - estimated)"),
    ("a_420a_fuel_tank__r14", ["carb_vent_l", "carb_overflow"], "spar", "tie",
     "CLAMP (L:248) 09407-25402: ties the carb overflow + left air-vent hoses to the left frame spar (SM 7-17)"),
    ("a_155a_air_cleaner__r24", ["harness_trunk"], "airbox_top", "tie",
     "CLAMP (L:80) 09404-08422 (155A): harness clamp at the air-cleaner box top (SM 7-13)"),
]
der("geom.cables.clamps", [{"item": c[0], "routes": c[1], "station": c[2], "kind": c[3], "note": c[4]} for c in CLAMPS],
    "clamp / clip / tie stations = named waypoints of the routes", ["geom.cables.routes.seed"])
TIES = {"a_350a_wiring_harness__r4": ("L80", ["head_tube_left"]),
        "a_350a_wiring_harness__r5": ("L45", ["steering_head_front", "headlamp_connectors"]),
        "a_350a_wiring_harness__r6": ("L33", ["switch_l", "switch_l", "switch_r", "switch_r", "meter_ignition"]),
        "a_350a_wiring_harness__r7": ("L95", ["backbone_left_front", "backbone_left_mid", "backbone_left_rear"]),
        "a_350a_wiring_harness__r8": ("L125", ["spar_junction_left", "battery_top_left", "relay_area", "airbox_top"]),
        "a_350a_wiring_harness__r9": ("L165", ["generator", "side_stand_switch", "side_stand_switch",
                                               "rear_brake_switch", "starter_motor"]),
        "a_350a_wiring_harness__r10": ("L235", ["under_seat_tray"]),
        "a_350a_wiring_harness__r11": ("L90", ["rear_fender_front"]),
        "a_350a_wiring_harness__r12": ("L120", ["tail_lamp", "license_lamp"]),
        "a_350a_wiring_harness__r13": ("L100", ["horn"])}
der("geom.cables.harness_ties", {k: {"label": v[0], "stations": v[1]} for k, v in TIES.items()},
    "electrical package tie stations (cad/dr650se/electrical.py TIE_STATIONS); a station naming a branch = tie at the "
    "branch's mid length (two ties on one branch: 1/3 and 2/3)", ["geom.elec.harness"])
POSES = {"static": [{}],
         "steer": [{"steerDeg": a} for a in (-43.0, -35.0, 0.0, 35.0, 43.0)],
         "steer_fork": [{"steerDeg": a, "frontTravel": t} for a in (-43.0, 0.0, 43.0) for t in (-25.0, 0.0, 235.0)],
         "rear": [{"rearTravel": t} for t in (-20.1, 0.0, 120.0, 239.9)]}
der("geom.cables.poses", POSES, "steer -lock / -35 / 0 / +35 / +lock (lock 43, chassis.steering_lock_deg); front travel "
    "top-out -25 (static sag 25 +-15), static 0, bottom 235 (fork travel 260); rear travel = kinematics table range",
    ["chassis.steering_lock_deg", "fork.travel", "geom.fork.static_sag"])
meta = {"generated": "geom_cables.py", "task": "dr-cables-fasteners", "date": "2026-12-18",
        "frames": "app mm (+X fwd, +Y up, +Z right; rear axle x 0, ground y 0)",
        "smPages": {"7-12..7-14": "wire routing (PDF p.213-215)", "7-15": "cable routing (p.216)",
                    "7-16": "speedometer cable (p.217)", "7-17": "carburettor / air-cleaner hoses (p.218)",
                    "7-18": "PAIR hoses, E-18/E-39 only (p.219): not modelled",
                    "7-19": "front brake hose (p.220)", "7-20": "rear brake hose (p.221)"}}
json.dump({"meta": meta, "params": R}, open(OUT, "w"), indent=1)
print(f"{OUT}: {len(R)} records, {len(ROUTES)} routes")
