#!/usr/bin/env python3
"""DR650SE electrical + controls integration checks (MODELING-PLAN step 13, C1), on the package GLB placed on the
assembled bike (no merge needed: both GLBs share the app frame and the rig_steer contract).

    tools/heavy.sh .asset-venv/bin/python -I tools/asset-pipeline/pilot/dr650se_electrical_check.py \
        [--bike-raw build/dr650se_base.raw.glb] [--elec-raw build/dr650se_electrical.raw.glb] \
        [--out build/reports/dr650se_electrical_check.json]

Sections (validate.py reads the numbers with json_value rows of checks/dr650se_electrical.json):
  rest    penetration depth (chassis_check.depth_pair: vertices + 1 mm surface samples inside the other closed mesh)
          for every electrical mesh against every bike mesh with an overlapping box, and every electrical pair,
          minus the declared contact allowances (ALLOW: thread engagement into un-tapped M1 / frame parts, welded tabs,
          the frame-package battery-cushion overlap).
  steer   the same at steerDeg = -lock, -35, +35, +lock (chassis.steering_lock_deg) for every pair with one part on
          rig_steer and the other frame-fixed, where at least one is electrical (M1 fork / handlebar controls vs the
          frame-mounted electrics; headlamp / meter / signals vs frame, horn, steering lock, coil ...).
  float   contact graph (gap <= 1.0 mm): every electrical mesh must reach a bike mesh through touching parts;
          FLOAT_ALLOW = declared exceptions (parts whose mounting partner is the rear fender 474A / tray, bodywork
          step 12, not modelled yet).
  c1      MODELING-PLAN C1 + task: overall width over the bar-end weights vs handlebar.span 865 (+-5), levers at the
          bar (lever blade -> grip gap, lever -> holder contact), hand-control reach from the grips (switch housings,
          throttle housing, lever blades), cockpit reach (ignition key face / meter from the grip midpoint), rider
          triangle (seat H-point, grips, footpegs) distances.
  harness waypoint sanity: every trunk / branch point outside solid parts and within 80 mm of a bike / electrical
          surface (routed along structure), steer-side branch ends near their targets.
"""
import argparse
import datetime
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
sys.path.insert(0, PIPE)
import chassis_check as CC                        # noqa: E402
from common import chassis_pose as CP             # noqa: E402
from common import frame_measures as FM           # noqa: E402
from common import params as PR                   # noqa: E402
import validate as V                              # noqa: E402

EPS = 0.2
GAP = 1.0
# declared contacts: (a, b or "*", mm, why)
ALLOW = [
    {"a": "battery", "b": "battery_cushions", "mm": 8.3,
     "why": "frame package: battery cushions (401A-26) modelled inside the 107 mm battery space between the holder "
            "floor (666.5) and the fitting-plate underside (773.5); reported as an open problem of the frame package"},
    {"a": "battery", "b": "battery_holder_front_bolt", "mm": 6.2,
     "why": "frame package: the battery-holder front bolt end protrudes 6 mm into the 152 mm battery space (x <= 456)"},
    {"a": "battery", "b": "battery_fitting_bolts", "mm": 4.5,
     "why": "frame package: the fitting-plate bolts protrude ~4.3 mm into the 87 mm battery space"},
    {"a": "meter_bracket_bolt", "b": "upper_bracket", "mm": 1.6,
     "why": "M6 x 12 bolts (330A-11) threaded into the upper bracket: tapped holes not modelled in M1 upper_bracket"},
    {"a": "side_reflector_l", "b": "side_reflector_bracket_l", "mm": 3.4,
     "why": "reflector M5 stud through the bracket foot: hole not modelled in the M1 bracket"},
    {"a": "side_reflector_r", "b": "side_reflector_bracket_r", "mm": 3.4,
     "why": "reflector M5 stud through the bracket foot: hole not modelled in the M1 bracket"},
    {"a": "ignition_coil_bracket_screw", "b": "frame", "mm": 7.4,
     "why": "M6 x 10 screws (312A-12) threaded into the backbone: weld nuts / tapped bosses not modelled by the frame package"},
    {"a": "horn_bolt", "b": "frame_tab_horn", "mm": 0.0, "why": "drilled"},
    {"a": "frame_tab_horn", "b": "frame", "mm": 1.3, "why": "welded tab of FRAME 401A-1 (1 mm weld overlap)"},
    {"a": "frame_tab_regulator", "b": "frame", "mm": 2.2, "why": "welded tab of FRAME 401A-1 (weld overlap on the rail)"},
    {"a": "regulator_rectifier_screw", "b": "frame_tab_regulator", "mm": 0.0, "why": "drilled"},
    {"a": "steering_lock", "b": "frame", "mm": 1.2,
     "why": "steering lock seated in the head-tube boss: boss bore not modelled by the frame package"},
    {"a": "side_stand_switch_screw", "b": "frame", "mm": 8.3,
     "why": "M6 x 16 screws (350A-22) threaded into the side-stand bracket: tapped holes not modelled"},
    {"a": "rear_brake_light_switch", "b": "stop_switch_bracket", "mm": 0.3, "why": "clamped on the bracket face"},
    {"a": "spark_plug_cap_l", "b": "spark_plug_l", "mm": 0.3, "why": "cap snapped on the plug terminal (chord)"},
    {"a": "spark_plug_cap_r", "b": "spark_plug_r", "mm": 0.3, "why": "cap snapped on the plug terminal (chord)"},
    {"a": "spark_plug_cap_l", "b": "spark_plug_seal", "mm": 0.3, "why": "seal grommet hugs the cap neck (chord)"},
    {"a": "spark_plug_cap_r", "b": "spark_plug_seal", "mm": 0.3, "why": "seal grommet hugs the cap neck (chord)"},
    {"a": "rear_brake_light_switch", "b": "rear_brake_light_switch_spring", "mm": 1.3,
     "why": "spring end hooked through the switch plunger eye"},
    {"a": "meter_bracket", "b": "speedometer", "mm": 0.4, "why": "case back seated face-to-face on the bracket plate (tessellation chord of the rounded case rim)"},
    {"a": "starter_relay", "b": "starter_relay_cover", "mm": 0.3, "why": "rubber cover stretched over the relay"},
    {"a": "side_reflector_l", "b": "fork_boot_l", "mm": 2.1,
     "why": "M1 side-reflector bracket foot already sits 1.5 mm inside the fork boot; the reflector stud boss on the "
            "foot outer face touches the boot bellows (rubber, flexes)"},
    {"a": "side_reflector_r", "b": "fork_boot_r", "mm": 2.1,
     "why": "M1 side-reflector bracket foot already sits 1.5 mm inside the fork boot; the reflector stud boss on the "
            "foot outer face touches the boot bellows (rubber, flexes)"},
    {"a": "turn_lamp_front_l", "b": "turn_nut_front", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
    {"a": "turn_lamp_front_r", "b": "turn_nut_front", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
    {"a": "turn_lamp_rear_l", "b": "turn_nut_rear", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
    {"a": "turn_lamp_rear_r", "b": "turn_nut_rear", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
    {"a": "speedometer", "b": "speedometer_nut", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
    {"a": "cdi_nut", "b": "cdi_screw", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
    {"a": "pilot_box_holder_nut_1", "b": "pilot_box_holder_screw_1", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
    {"a": "side_stand_switch", "b": "side_stand_switch_screw", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
    {"a": "headlamp_mounting_nut_1", "b": "headlamp_mounting_screw_1", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
    {"a": "license_lamp", "b": "license_lamp_nut", "mm": 0.7, "why": "nut / screw thread engaged on the stud or screw shank (no thread clearance modelled, tessellation chord)"},
]
FLOAT_ALLOW = [
    {"nodes": ["tail_lamp", "tail_lamp_lens", "tail_lens_screw_a", "tail_lens_screw_b", "tail_lamp_cushion",
               "tail_lamp_spacer", "tail_lamp_washer", "tail_lamp_screw", "tail_lamp_pad"],
     "why": "tail lamp bolts to the rear fender (474A) - bodywork step 12, not modelled yet"},
    {"nodes": ["turn_lamp_rear_l", "turn_lens_rear_l", "turn_lamp_rear_r", "turn_lens_rear_r", "turn_lens_screw_rear",
               "turn_body_screw_rear", "turn_nut_rear"],
     "why": "rear turn signals bolt through the rear fender sides (474A) - bodywork step 12"},
    {"nodes": ["license_plate_bracket", "license_bracket_washer", "license_bracket_screw", "license_bracket_cushion",
               "license_bracket_nut", "license_bracket_pad", "license_lamp", "license_lamp_cushion",
               "license_lamp_spacer", "license_lamp_nut", "license_lamp_lens", "license_lamp_cover"],
     "why": "license bracket bolts under the rear-fender tail (474A) - bodywork step 12"},
    {"nodes": ["cdi_unit", "cdi_screw", "cdi_nut", "turn_signal_relay", "starter_interlock_relay"],
     "why": "CDI and relays sit on the rear-fender front tray (474A-1) under the seat - bodywork step 12"},
    {"nodes": ["starter_relay_bracket_screw"],
     "why": "relay-bracket screws go down into the rear-fender front tray (474A-1, not modelled); the bracket itself "
            "bears on the battery-holder rear wall"},
]


class Duo:
    """Two GLB scenes (bike + package) behind the chassis_check.Scene interface used by depth_pair / interfere."""

    def __init__(self, bike_raw, elec_raw, spacing):
        self.b = CC.Scene(bike_raw, spacing)
        self.e = CC.Scene(elec_raw, spacing)
        self.of = {n: self.b for n in self.b.mesh_nodes}
        clash = [n for n in self.e.mesh_nodes if n in self.of]
        self.of.update({n: self.e for n in self.e.mesh_nodes})
        self.name_clash = clash

    def prep(self, name):
        return self.of[name].prep(name)

    def set_pose(self, ob, oe=None):
        self.b.set_pose(ob)
        self.e.set_pose(oe)


def under(scene, name, root="rig_steer"):
    m = scene.m
    i = m.index(name)
    while i is not None:
        if m.nodes[i].get("name") == root:
            return True
        i = scene.parent.get(i)
    return False


def box(S, n):
    P = S.prep(n)
    return P.lo, P.hi


def overlap(S, a, b, margin=1.0):
    la, ha = box(S, a)
    lb, hb = box(S, b)
    if la is None or lb is None:
        return False
    return not (np.any(lb > ha + margin) or np.any(hb < la - margin))


def cloud(S, n):
    P = S.prep(n)
    P.tree()
    return np.concatenate([P.V, P.S])


def min_dist(S, A, B, cap=400.0):
    from scipy.spatial import cKDTree
    PA = np.concatenate([cloud(S, a) for a in A])
    PB = np.concatenate([cloud(S, b) for b in B])
    t = cKDTree(PB)
    d, j = t.query(PA, k=1, distance_upper_bound=cap)
    k = int(np.argmin(d))
    return (float(d[k]) if np.isfinite(d[k]) else None, [round(float(x), 1) for x in PA[k]],
            [round(float(x), 1) for x in PB[j[k]]] if np.isfinite(d[k]) else None)


def floating(S, elec, bike_near):
    from scipy.spatial import cKDTree
    names = elec + bike_near
    C = {n: cloud(S, n) for n in names}
    T = {n: cKDTree(C[n]) for n in names}
    lo = {n: C[n].min(0) for n in names}
    hi = {n: C[n].max(0) for n in names}
    adj = {n: set() for n in elec + ["@bike"]}
    for i, a in enumerate(elec):
        for b in names:
            if b == a or (b in elec and elec.index(b) < i):
                continue
            if np.any(lo[b] > hi[a] + GAP) or np.any(hi[b] < lo[a] - GAP):
                continue
            d, _ = T[b].query(C[a], k=1, distance_upper_bound=GAP + 1e-9)
            if np.isfinite(d).any():
                bb = b if b in elec else "@bike"
                adj[a].add(bb)
                adj[bb].add(a)
    seen, comps = set(), []
    for n in ["@bike"] + elec:
        if n in seen:
            continue
        st, c = [n], {n}
        seen.add(n)
        while st:
            k = st.pop()
            for j in adj[k] - seen:
                seen.add(j)
                c.add(j)
                st.append(j)
        comps.append(c)
    allowed = {x: r["why"] for r in FLOAT_ALLOW for x in r["nodes"]}
    rows = []
    for c in comps:
        if "@bike" in c:
            continue
        best = (math.inf, None, None)
        for a in c:
            for b in names:
                if b in c or np.any(lo[b] > hi[a] + 80.0) or np.any(hi[b] < lo[a] - 80.0):
                    continue
                d, _ = T[b].query(C[a], k=1, distance_upper_bound=80.0)
                if float(d.min()) < best[0]:
                    best = (float(d.min()), a, b)
        why = sorted({allowed[x] for x in c if x in allowed})
        ok = all(x in allowed for x in c)
        rows.append({"nodes": sorted(c), "nearestGapMm": round(best[0], 2) if math.isfinite(best[0]) else None,
                     "from": best[1], "to": best[2], "allowed": ok, **({"why": why} if why else {})})
    bad = [r for r in rows if not r["allowed"]]
    return {"gapMm": GAP, "elecNodes": len(elec), "bikeNodesNear": len(bike_near), "detached": rows,
            "floatingNodes": sum(len(r["nodes"]) for r in bad),
            "declaredFloating": sum(len(r["nodes"]) for r in rows if r["allowed"])}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--bike-raw", default=os.path.join(REPO, "build", "dr650se_base.raw.glb"))   # bike without the M3 packages
    ap.add_argument("--elec-raw", default=os.path.join(REPO, "build", "dr650se_electrical.raw.glb"))
    ap.add_argument("--out", default=os.path.join(REPO, "build", "reports", "dr650se_electrical_check.json"))
    ap.add_argument("--only", default="rest,steer,float,c1,harness")
    a = ap.parse_args(argv)
    only = set(a.only.split(","))
    params = PR.load("dr650se")
    S = Duo(a.bike_raw, a.elec_raw, 1.0)
    rep = {"bike": "dr650se", "generated": datetime.datetime.now().isoformat(timespec="seconds"),
           "inputs": {"bike": os.path.relpath(a.bike_raw, REPO), "elec": os.path.relpath(a.elec_raw, REPO)},
           "nameClash": S.name_clash, "allow": ALLOW, "floatAllow": FLOAT_ALLOW}
    elec = list(S.e.mesh_nodes)
    bike = list(S.b.mesh_nodes)
    t0 = time.time()
    # bike nodes near the package (bbox within 60 mm of an electrical bbox)
    ebox = {n: box(S, n) for n in elec}
    near = []
    for n in bike:
        lo, hi = box(S, n)
        if lo is None:
            continue
        for el, eh in ebox.values():
            if el is None:
                continue
            if not (np.any(lo > eh + 60.0) or np.any(hi < el - 60.0)):
                near.append(n)
                break
    rep["bikeNodesNear"] = len(near)
    print(f"[elec] {len(elec)} electrical meshes, {len(near)} bike meshes nearby ({time.time() - t0:.1f} s)")

    if "rest" in only:
        S.set_pose(None)
        pairs = [(x, y) for x in elec for y in near if overlap(S, x, y)]
        pairs += [(x, y) for i, x in enumerate(elec) for y in elec[i + 1:] if overlap(S, x, y)]
        rep["rest"] = CC.interfere(S, pairs, ALLOW, EPS, "rest", time.time())
        print(f"[elec] rest: {len(pairs)} pairs, worst excess {rep['rest']['worstExcessMm']} mm "
              f"({rep['rest']['contactCount']} contacts)")
        for r in rep["rest"]["contacts"][:25]:
            if r["excessMm"] > 0:
                print("   ", r["a"], r["b"], r["depthMm"], r["atMm"])

    if "steer" in only:
        lock = float(params["chassis.steering_lock_deg"]["v"])
        rest_b = {n: CC.local_of(S.b.m.nodes[S.b.m.index(n)]) for n in ("rig_steer",)}
        rest_e = {n: CC.local_of(S.e.m.nodes[S.e.m.index(n)]) for n in ("rig_steer",)}
        mov_b = {n for n in bike if under(S.b, n)}
        mov_e = {n for n in elec if under(S.e, n)}
        # bike nodes that can come near during the sweep: everything within 300 mm of the steering head
        hb = np.array([1092.5, 936.6, 0.0])
        cand_b = []
        for n in bike:
            lo, hi = box(S, n)
            if lo is None:
                continue
            c = np.clip(hb, lo, hi)
            if float(np.linalg.norm(c - hb)) < 520.0:
                cand_b.append(n)
        res = []
        for ang in (-lock, -35.0, 35.0, lock):
            t1 = time.time()
            ob = CP.overrides(rest_b, None, {"steerDeg": ang})
            oe = CP.overrides(rest_e, None, {"steerDeg": ang})
            S.set_pose(ob, oe)
            pairs = []
            for x in elec:
                xm = x in mov_e
                for y in cand_b + elec:
                    if y == x:
                        continue
                    ym = (y in mov_b) if y in S.b.mesh_nodes and y not in S.e.mesh_nodes else (y in mov_e)
                    if xm == ym:
                        continue
                    if y in elec and (y, x) in pairs:
                        continue
                    if overlap(S, x, y):
                        pairs.append((x, y))
            r = CC.interfere(S, pairs, ALLOW, EPS, f"steer_{ang:+.0f}", t1)
            res.append(r)
            print(f"[elec] steer {ang:+.0f}: {len(pairs)} pairs, worst excess {r['worstExcessMm']} mm")
            for rr in r["contacts"][:10]:
                if rr["excessMm"] > 0:
                    print("   ", rr["a"], rr["b"], rr["depthMm"], rr["atMm"])
        S.set_pose(None)
        # clearance at full lock: steer-mounted electrics vs frame / tank-side parts and horn / lock vs fork
        rep["steer"] = {"lockDeg": lock, "poses": res, "worstExcessMm": max(r["worstExcessMm"] for r in res)}

    if "float" in only:
        S.set_pose(None)
        t1 = time.time()
        rep["float"] = floating(S, elec, near)
        rep["float"]["seconds"] = round(time.time() - t1, 1)
        print(f"[elec] float: {rep['float']['floatingNodes']} undeclared floating nodes, "
              f"{rep['float']['declaredFloating']} declared")
        for r in rep["float"]["detached"]:
            print("   ", "OK " if r["allowed"] else "BAD", r["nodes"][:6], r["nearestGapMm"], r["from"], r["to"])

    if "c1" in only:
        S.set_pose(None)
        c1 = {}
        lo_l, _ = box(S, "handlebar_balancer_l")
        _, hi_r = box(S, "handlebar_balancer_r")
        span = float(params["handlebar.span"]["v"])
        c1["widthOverBarEndsMm"] = round(float(hi_r[2] - lo_l[2]), 2)
        c1["widthParamMm"] = span
        c1["widthDeltaMm"] = round(c1["widthOverBarEndsMm"] - span, 2)
        # width at the guards (knuckle covers) for information
        lo_k, _ = box(S, "knuckle_cover_l")
        _, hi_k = box(S, "knuckle_cover_r")
        c1["widthOverGuardsMm"] = round(float(hi_k[2] - lo_k[2]), 2)
        # levers at the bar
        d, p, q = min_dist(S, ["brake_lever"], ["throttle_grip"])
        c1["brakeLeverToGripMm"] = round(d, 2)
        d, p, q = min_dist(S, ["clutch_lever"], ["grip_l"])
        c1["clutchLeverToGripMm"] = round(d, 2)
        d, _, _ = min_dist(S, ["brake_lever"], ["mc_body_front"])
        c1["brakeLeverToMasterCylinderMm"] = round(d, 2)
        d, _, _ = min_dist(S, ["clutch_lever"], ["clutch_lever_holder"])
        c1["clutchLeverToHolderMm"] = round(d, 2)
        d, _, _ = min_dist(S, ["mc_holder_front", "clutch_lever_holder"], ["handlebar"])
        c1["leverHoldersOnBarMm"] = round(d, 2)
        # hand-control reach from the grips (thumb / finger): switch housings + throttle housing next to the grip
        d, _, _ = min_dist(S, ["handle_switch_l"], ["grip_l"])
        c1["switchLToGripMm"] = round(d, 2)
        d, _, _ = min_dist(S, ["handle_switch_r", "throttle_case"], ["throttle_grip"])
        c1["switchRToGripMm"] = round(d, 2)
        # grips vs rider triangle param
        g = np.array(params["rider.grip"]["v"], float) * 1000.0
        gl, gh = box(S, "throttle_grip")
        gc = 0.5 * (gl + gh)
        c1["gripCentreRMm"] = [round(float(x), 1) for x in gc]
        c1["gripVsParamMm"] = round(float(np.linalg.norm((gc - g)[:2])), 2)
        hpt = np.array(params["rider.seat_h_point"]["v"], float) * 1000.0
        peg = np.array(params["rider.footpeg"]["v"], float) * 1000.0
        c1["hPointToGripMm"] = round(float(np.linalg.norm(gc - hpt)), 1)
        c1["hPointToPegMm"] = round(float(np.linalg.norm(peg - hpt)), 1)
        c1["gripToPegMm"] = round(float(np.linalg.norm(gc - peg)), 1)
        # cockpit reach: ignition key face / speedometer face from the grip midpoint (rider hands on the bar)
        em = json.load(open(os.path.join(REPO, "build", "cad", "dr650se", "electrical", "manifest.json")))
        lay = em["layout"]["meter"]
        gmid = np.array([gc[0], gc[1], 0.0])
        c1["ignitionFromGripMidMm"] = round(float(np.linalg.norm(np.array(lay["ignitionFace"]) - gmid)), 1)
        c1["meterFromGripMidMm"] = round(float(np.linalg.norm(np.array(lay["faceCentre"]) - gmid)), 1)
        # meter face visible from the rider eye (H-point + 700 mm up, estimated torso): angle between the face
        # normal and the line to the eye
        eye = hpt + np.array([60.0, 700.0, 0.0])
        fc = np.array(lay["faceCentre"])
        v = eye - fc
        c1["meterViewAngleDeg"] = round(math.degrees(math.acos(float(np.dot(v, lay["faceNormal"]) / np.linalg.norm(v)))), 1)
        # lever tips stay inside the knuckle covers in plan (z) - guard coverage
        _, hb_ = box(S, "brake_lever")
        c1["brakeLeverTipInsideGuardMm"] = round(float(hi_k[2] - hb_[2]), 2)
        lc_, _ = box(S, "clutch_lever")
        c1["clutchLeverTipInsideGuardMm"] = round(float(lc_[2] - lo_k[2]), 2)
        rep["c1"] = c1
        print("[elec] c1", json.dumps(c1))

    if "harness" in only:
        S.set_pose(None)
        hn = S.e.m.nodes[S.e.m.index("wiring_harness")]
        ex = hn.get("extras", {})
        pts = [(w["name"], w["mm"]) for w in ex.get("waypoints", [])]
        for bn, seq in ex.get("branches", {}).items():
            for k, w in enumerate(seq):
                pts.append((f"{bn}[{k}]" + (f":{w['name']}" if w.get("name") else ""), w["mm"]))
        from scipy.spatial import cKDTree
        allN = near + elec
        Cl = np.concatenate([cloud(S, n) for n in allN])
        lab = np.concatenate([np.full(len(cloud(S, n)), i) for i, n in enumerate(allN)])
        t = cKDTree(Cl)
        P = np.array([p for _, p in pts], float)
        d, j = t.query(P, k=1)
        inside = []
        for (nm, p), dd, jj in zip(pts, d, j):
            nd = allN[lab[jj]]
            Pp = S.prep(nd)
            ins = bool(FM._inside_parity(np.array([p], float), Pp.tri)[0]) if dd < 25.0 else False
            if ins:
                inside.append({"point": nm, "node": nd})
        rows = [{"point": nm, "nearestMm": round(float(dd), 1), "node": allN[lab[jj]]} for (nm, _), dd, jj in zip(pts, d, j)]
        far = [r for r in rows if r["nearestMm"] > 80.0]
        rep["harness"] = {"points": len(pts), "trunk": len(ex.get("waypoints", [])), "branches": len(ex.get("branches", {})),
                          "maxNearestMm": max(r["nearestMm"] for r in rows), "farPoints": far, "insideSolid": inside,
                          "insideCount": len(inside), "rows": rows}
        print(f"[elec] harness: {len(pts)} points, max distance to structure {rep['harness']['maxNearestMm']} mm, "
              f"{len(far)} far, {len(inside)} inside solids {inside[:6]}")

    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(rep, open(a.out, "w"), indent=1, default=str)
    print(f"[elec] wrote {os.path.relpath(a.out, REPO)} ({time.time() - t0:.0f} s)")


if __name__ == "__main__":
    main()
