"""Engine-internals layout of a single-cylinder SOHC 4-valve engine (MODELING-PLAN 5.2 step 8; first user: DR650SE,
task dr-engine-internals).  Pure python + numpy (no build123d): shared by the internals CAD build
(engine_internals_build.py), the exterior build (internal keep-outs cut from the case, covers, cylinder and head)
and the kinematics check (tools/asset-pipeline/engine_kinematics_check.py).

    L = compute(pv, keys)          every position / size of the internals, engine-local mm
    keepouts(L)                    clearance volumes for the exterior parts
    lift(L, kind, deg)             valve lift (= BikeModel._poseEngine), rocker lift (clearance ramp included)

Frames: ENGINE-LOCAL = app axes, mm, origin at the crank centre (x fwd, y up, z right).  CYLINDER FRAME (w, s, z):
w across the bore (forward), s along the bore axis, z = app z; local = w * PE + s * AX, AX = (sin t, cos t),
PE = (cos t, -sin t) (engine_cylinder.py).  Crank angle theta: 0 = firing TDC, the crank turns -theta about +z
(BikeModel), the camshaft -theta / 2.

Every number comes from a ParamView lookup (pv.mm / pv.raw / pv.count / pv.deg) or is registered with
pv.derived(...) (formula + inputs + tol): the provenance of each node is the list of keys its builder reads.
"""
from __future__ import annotations

import math

import numpy as np

# ------------------------------------------------------------------ small helpers
def rot2(v, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return (c * v[0] - s * v[1], s * v[0] + c * v[1])


def norm2(v):
    n = math.hypot(v[0], v[1])
    return (v[0] / n, v[1] / n)


def smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3.0 - 2.0 * x)


def pose_lift(deg, open_, close, lmax):
    """BikeModel._poseEngine lift(): lmax * sin(pi x)^1.5 between open and close (crank deg, 0 = firing TDC)."""
    a = ((deg % 720.0) + 720.0) % 720.0
    if open_ < 0 and a > 360.0:
        a -= 720.0
    if a < open_ or a > close:
        return 0.0
    x = (a - open_) / (close - open_)
    return lmax * math.sin(math.pi * x) ** 1.5


def ramp_factor(deg, open_, close, ramp):
    """1 inside [open, close], smooth 0 -> 1 over `ramp` crank deg before open and 1 -> 0 after close (the lobe's
    clearance ramp), 0 elsewhere.  Works modulo 720."""
    a = ((deg % 720.0) + 720.0) % 720.0
    best = 0.0
    for off in (-720.0, 0.0, 720.0):
        b = a + off
        if open_ <= b <= close:
            return 1.0
        if open_ - ramp <= b < open_:
            best = max(best, smooth((b - (open_ - ramp)) / ramp))
        if close < b <= close + ramp:
            best = max(best, smooth(((close + ramp) - b) / ramp))
    return best


def gear_r(teeth, module):
    return teeth * module / 2.0


# ------------------------------------------------------------------ layout
BEARINGS = {   # role -> catalogue item suffix (fiche, ref): sizes are printed in the catalogue name "(ID X OD X W)"
    "main_r": "120a_crankshaft__r8", "main_l": "120a_crankshaft__r9", "big_end": "120a_crankshaft__r4",
    "be_washer": "120a_crankshaft__r5", "bal_r": "124a_crank_balancer__r2", "bal_l": "124a_crank_balancer__r3",
    "in_r": "206a_transmission__r10", "in_l": "206a_transmission__r11", "out_r": "206a_transmission__r29",
    "out_l": "206a_transmission__r30", "out_seal": "206a_transmission__r31", "starter_needle": "122a_starter_clutch__r7",
    "stem_seal": "126a_camshaft_valve__r22", "rocker_washer": "126a_camshaft_valve__r15",
}


def compute(pv, K, cat):
    """K: role -> parameter key (the bike script's KEYS); cat(item_suffix) -> [ID, OD, W] parsed from the catalogue
    name (the caller records the provenance).  Returns the layout dict L (engine-local mm)."""
    mm, raw, cnt, deg = pv.mm, pv.raw, pv.count, pv.deg
    L = {"K": K, "brg": {k: cat(v) for k, v in BEARINGS.items()}}
    tilt = deg(K["tilt"])
    t = math.radians(tilt)
    AX, PE = (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))
    CR = [v for v in mm(K["crank"])]
    L.update(tilt=tilt, AX=AX, PE=PE, CR=CR)

    def c2l(w, s):
        return (w * PE[0] + s * AX[0], w * PE[1] + s * AX[1])

    def l2c(x, y):
        return (x * PE[0] + y * PE[1], x * AX[0] + y * AX[1])

    def loc(p_m):                       # app metres (absolute) -> engine-local mm
        return (p_m[0] - CR[0], p_m[1] - CR[1])
    L["c2l"], L["l2c"] = c2l, l2c

    # ------------------------------------------------------------ crank train
    bore, stroke = mm(K["bore"]), mm(K["stroke"])
    R = stroke / 2.0
    rod = mm(K["rod_cc"])
    ch = mm(K["compression_height"])
    deck = mm(K["deck_height"])
    ck = raw(K["int_crank"])
    w2w = mm(K["web_to_web"])
    be_w = mm(K["big_end_width"])
    wash = L["brg"]["be_washer"][2]                 # 120A ref 5 WASHER (37X55X1)
    web_t = pv.derived("geom.engine.int.crank.web_t",
                       (w2w - be_w - 2.0 * wash - float(ck["side_clearance"])) / 2.0,
                       [K["web_to_web"], K["big_end_width"], K["int_crank"]],
                       "(SM width over both webs - big-end width - 2 x washer 1.0 (120A ref 5 37x55x1) - side "
                       "clearance) / 2", tol=0.3)
    zs = raw(K["int_zstack"])
    pin_tdc = R + rod
    L["crank"] = {
        "R": R, "rod": rod, "web_t": web_t, "web_out": w2w / 2.0, "web_in": w2w / 2.0 - web_t,
        "wash_z": [w2w / 2.0 - web_t - wash, w2w / 2.0 - web_t], "pin_d": mm(K["crank_pin_d"]),
        "pin_xy": (R * AX[0], R * AX[1]), "web_r": float(ck["web_r"]), "pin_boss_r": float(ck["pin_boss_r"]),
        "cw_half": float(ck["cw_half_angle_deg"]), "hub_r": float(ck["hub_r"]),
        "main_r": {"id": mm(K["main_r_id"]), "od": mm(K["main_r_od"]), "w": mm(K["main_r_w"]),
                   "z": [float(v) for v in zs["main_r"]]},
        "main_l": {"id": mm(K["main_l_id"]), "od": mm(K["main_l_od"]), "w": mm(K["main_l_w"]),
                   "z": [float(v) for v in zs["main_l"]]}, "wash": L["brg"]["be_washer"],
        "rh_out_d": float(ck["rh_journal_d_out"]), "nut_h": float(ck["nut_h"]), "lh_taper_d": float(ck["lh_taper_d"]),
        "lh_end": float(ck["lh_end_z"]), "spr_root_d": float(ck["sprocket_root_d"]),
        "be_bearing": [mm(K["be_id"]), mm(K["be_od"]), mm(K["be_w"])], "be_w": be_w,
    }
    L["zs"] = {k: [float(a), float(b)] for k, (a, b) in zs.items()}
    L["piston"] = {"pin_s_tdc": pin_tdc, "crown_s_tdc": pin_tdc + ch, "ch": ch, "dia": mm(K["piston_dia"]),
                   "bore": bore, "pin": [float(v) for v in raw(K["piston_pin"])],
                   "grooves": [mm(K["groove1"]), mm(K["groove2"]), mm(K["groove3"])],
                   "rings_t": [mm(K["ring1_t"]), mm(K["ring2_t"])], **raw(K["int_piston"])}
    L["deck"] = deck
    L["piston"]["deck_gap"] = pv.derived("geom.engine.int.piston.deck_gap", deck - (pin_tdc + ch),
                                         [K["deck_height"], K["rod_cc"], K["stroke"], K["compression_height"]],
                                         "deck height - (stroke / 2 + rod c-c + compression height): crown at TDC",
                                         tol=8.0)
    L["rod"] = {"L": rod, "small_id": mm(K["small_end_id"]), **raw(K["int_conrod"])}

    # ------------------------------------------------------------ cam drive
    n_cam, n_drv = cnt(K["cam_teeth"]), cnt(K["drive_teeth"])
    links = float(raw(K["chain_links"]))
    cc = raw(K["int_cam_chain"])
    pitch = float(cc["pitch"])
    pd_cam, pd_drv = pitch / math.sin(math.pi / n_cam), pitch / math.sin(math.pi / n_drv)
    cd = (links * pitch - math.pi * (pd_cam + pd_drv) / 2.0) / 2.0
    top_s = mm(K["head_top_s"])
    cam_s = pv.derived("geom.engine.cam_axis_s", min(top_s, cd),
                       [K["chain_links"], K["cam_teeth"], K["drive_teeth"], K["head_top_s"]],
                       "min(head / cam-housing split, cam-chain centre distance (links x p - pi (D1 + D2) / 2) / 2, "
                       "p 6.35 E)", tol=10.0)
    L["cam_s"], L["top_s"], L["cover_top_s"] = cam_s, top_s, mm(K["cover_top_s"])
    L["chain"] = {"pitch": pitch, "links": int(links), "n_cam": n_cam, "n_drv": n_drv, "r_cam": pd_cam / 2.0,
                  "r_drv": pd_drv / 2.0, "cd": cd, **cc}
    L["cam_xy"] = c2l(0.0, cam_s)

    # ------------------------------------------------------------ valve train (cylinder frame)
    tim = {k: float(raw(K[k])) for k in ("ivo", "ivc", "evo", "evc")}         # unit "deg crank"
    ivo, ivc = 360.0 - tim["ivo"], 540.0 + tim["ivc"]
    evo, evc = 180.0 - tim["evo"], 360.0 + tim["evc"]
    lift_max = {"in": mm(K["lift_in"]), "ex": mm(K["lift_ex"])}
    clear = {"in": mm(K["clear_in"]), "ex": mm(K["clear_ex"])}
    lobe_h = {"in": mm(K["lobe_in"]), "ex": mm(K["lobe_ex"])}
    vv = raw(K["int_valves"])
    sp = raw(K["int_springs"])
    rk = raw(K["int_rockers"])
    camp = raw(K["int_cam"])
    ramp = float(camp["ramp_deg"])
    L["timing"] = {"ivo": ivo, "ivc": ivc, "evo": evo, "evc": evc, "ramp": ramp, "liftMax": lift_max,
                   "clearance": clear, "convention": "crank deg, 0 = firing TDC (BikeModel.engineParams)"}
    head_d = {"in": mm(K["valve_in_d"]), "ex": mm(K["valve_ex_d"])}
    stem_d = {"in": mm(K["stem_in_d"]), "ex": mm(K["stem_ex_d"])}
    C = (0.0, cam_s)
    sq = float(raw(K["int_chamber"])["squish"])
    valves, rockers, cams = [], {}, {}
    for kind in ("in", "ex"):
        v = vv[kind]
        a = math.radians(float(v["angle_deg"]))
        sgn = -1.0 if kind == "in" else 1.0           # intake top to the rear (-w), exhaust to the front
        u = (sgn * math.sin(a), math.cos(a))           # valve axis, toward the tip
        n_c = (-sgn * math.cos(a), math.sin(a)) if kind == "in" else (-math.cos(a), math.sin(a))
        # roof plane through the face centre, perpendicular to u; bore edge (w = sgn * bore / 2) at deck + squish
        wf = float(v["w"])
        edge_w = sgn * bore / 2.0
        s_face = deck + sq + (edge_w - wf) * u[0] / u[1]
        face = (wf, s_face)
        r_p, r_t, arm = (float(rk[kind][k]) for k in ("pad_r", "tip_r", "arm_tip"))
        boss = float(rk["boss_r"]) + float(rk["boss_clear"])
        # n_c: perpendicular to u pointing toward the cam side (from the tip ball to the pivot)
        n_c = (math.cos(a), math.sin(a)) if kind == "in" else (-math.cos(a), math.sin(a))
        rb = lobe_h[kind] / 2.0 - 3.0
        h_est = 6.0
        for it in range(12):
            D = rb + h_est + boss
            lo, hi = 40.0, 200.0                       # k: face centre -> tip-ball centre along u

            def pv_of(k):
                return (face[0] + k * u[0] + arm * n_c[0], face[1] + k * u[1] + arm * n_c[1])
            for _ in range(80):
                mid = 0.5 * (lo + hi)
                p = pv_of(mid)
                if math.hypot(p[0] - C[0], p[1] - C[1]) < D:
                    lo = mid
                else:
                    hi = mid
            k = 0.5 * (lo + hi)
            Pv = pv_of(k)
            B0 = (face[0] + k * u[0], face[1] + k * u[1])
            rho = rb + r_p
            d = math.hypot(Pv[0] - C[0], Pv[1] - C[1])
            ang = math.degrees(math.acos(rho / d))
            e = ((Pv[0] - C[0]) / d, (Pv[1] - C[1]) / d)
            cand = []
            for sg in (1.0, -1.0):
                q = rot2(e, sg * ang)
                P0 = (C[0] + rho * q[0], C[1] + rho * q[1])
                tdir = (B0[0] - Pv[0], B0[1] - Pv[1])
                cand.append(((P0[0] - Pv[0]) * tdir[0] + (P0[1] - Pv[1]) * tdir[1], P0))
            P0 = min(cand)[1]                          # pad on the far side of the pivot from the tip ball
            # rotation sense: rocker lift (tip ball along -u) grows with the rotation
            def B_of(dl):
                q = rot2((B0[0] - Pv[0], B0[1] - Pv[1]), dl)
                return (Pv[0] + q[0], Pv[1] + q[1])
            b1 = B_of(0.5)
            rs = 1.0 if -((b1[0] - B0[0]) * u[0] + (b1[1] - B0[1]) * u[1]) > 0 else -1.0
            dls = np.linspace(0.0, rs * 40.0, 801)
            Lr_tab = np.array([-((B_of(x)[0] - B0[0]) * u[0] + (B_of(x)[1] - B0[1]) * u[1]) for x in dls])
            open_, close = (ivo, ivc) if kind == "in" else (evo, evc)
            th = np.arange(0.0, 720.0, 0.5)
            Lr = np.array([pose_lift(x, open_, close, lift_max[kind]) + clear[kind] * ramp_factor(x, open_, close, ramp)
                           for x in th])
            dl = np.interp(Lr, Lr_tab, dls)
            P = np.array([rot2((P0[0] - Pv[0], P0[1] - Pv[1]), x) for x in dl]) + np.array(Pv)
            Q = P - np.array(C)
            # cam frame: the cam has turned -theta/2 -> world -> cam = rotate +theta/2
            ca, sa = np.cos(np.radians(th / 2.0)), np.sin(np.radians(th / 2.0))
            Qc = np.stack([ca * Q[:, 0] - sa * Q[:, 1], sa * Q[:, 0] + ca * Q[:, 1]], axis=1)
            phis = np.radians(np.arange(0.0, 360.0, 0.5))
            dirs = np.stack([np.cos(phis), np.sin(phis)], axis=1)
            cd_ = dirs @ Qc.T                          # (nphi, ntheta)
            qq = (Qc ** 2).sum(1)[None, :]
            disc = r_p ** 2 - (qq - cd_ ** 2)
            tt = np.where(disc >= 0.0, cd_ - np.sqrt(np.maximum(disc, 0.0)), np.inf)
            tt = np.where(cd_ > 0.0, tt, np.inf)
            prof = tt.min(axis=1)
            i_max = int(np.argmax(prof))
            h_cam = float(prof[i_max] - rb)
            H = float(prof[i_max] + prof[(i_max + len(prof) // 2) % len(prof)])
            rb_new = rb + (lobe_h[kind] - H) / 2.0
            if abs(rb_new - rb) < 1e-4 and abs(h_cam - h_est) < 1e-3:
                rb = rb_new
                break
            rb, h_est = rb_new, h_cam
        # final profile with the converged base radius (re-run once to keep arrays consistent)
        # the tappet-screw ball sits `clearance` (SM) above the stem tip with the valve closed: the rocker takes up
        # the clearance on the lobe's ramp, then lifts the valve by pose_lift (rocker lift Lr = lift + clearance)
        length = k - r_t - clear[kind]
        ratio = (Lr_tab[20] - Lr_tab[0]) / (np.hypot(*(np.array(rot2((P0[0] - Pv[0], P0[1] - Pv[1]), float(dls[20])))
                                                         - np.array((P0[0] - Pv[0], P0[1] - Pv[1])))))
        nose_c = math.degrees(phis[i_max])             # cam-frame angle (cylinder frame axes)
        rockers[kind] = {"pivot": Pv, "pad0": P0, "ball0": B0, "pad_r": r_p, "tip_r": r_t, "arm": arm,
                         "sense": rs, "table": [[float(a_), float(b_)] for a_, b_ in zip(Lr_tab[::20], dls[::20])],
                         "tableFine": (Lr_tab, dls), "ratio": float(ratio), "w": float(rk[kind]["w"])}
        prof_pts_c = [(float(r * math.cos(p)), float(r * math.sin(p))) for r, p in zip(prof, phis)]
        cams[kind] = {"base_r": rb, "lift": h_cam, "height": H, "profile_c": prof_pts_c,
                      "profile_l": [rot2(p, -tilt) for p in prof_pts_c],   # cylinder -> engine-local axes
                      "nose_c_deg": nose_c, "nose_l_deg": nose_c - tilt, "open": open_, "close": close,
                      "peak": (open_ + close) / 2.0}
        for zs_ in (1.0, -1.0):
            z = zs_ * float(v["z"])
            valves.append({"kind": kind, "side": "R" if zs_ > 0 else "L", "z": z, "u": u, "face": face,
                           "length": length, "head_d": head_d[kind], "stem_d": stem_d[kind],
                           "margin": float(v["margin"]), "fillet_r": float(v["fillet_r"]),
                           "seat_deg": float(v["seat_angle_deg"]), "angle_deg": float(v["angle_deg"])})
    # spring stack along each valve (axial coordinate a from the face centre, closed valve)
    for v in valves:
        ln = v["length"]
        a_rt_top = ln - float(sp["tip_to_retainer"])
        a_rt = a_rt_top - float(sp["retainer_t"])          # retainer underside = outer spring top
        a_seat_top = a_rt - mm(K["spring_out_len"])         # SM installed (test) length 31.0
        v.update(a_ret=(a_rt, a_rt_top), a_seat=(a_seat_top - float(sp["seat_t"]), a_seat_top),
                 a_inner_top=a_seat_top + mm(K["spring_in_len"]),
                 a_guide=(a_seat_top + float(sp["guide_top_above_seat"]) - float(sp["guide_len"]),
                          a_seat_top + float(sp["guide_top_above_seat"])),
                 a_cotter=(a_rt_top - float(sp["cotter_l"]), a_rt_top))
    L["valves"], L["rockers"], L["cams"] = valves, rockers, cams
    L["springs"] = {**sp, "out_len": mm(K["spring_out_len"]), "in_len": mm(K["spring_in_len"])}
    L["rk"] = rk
    L["camp"] = camp
    L["cam_journal"] = {"rc": mm(K["journal_rc"]), "l": mm(K["journal_l"])}
    L["rocker_shaft_d"] = mm(K["rocker_shaft_d"])

    # ------------------------------------------------------------ balancer
    bal = raw(K["int_balancer"])
    mb_ = float(bal["module"])
    n_bal = cnt(K["bal_teeth"])
    cd_b = mb_ * n_bal                                  # 43 + 43 teeth, 1:1
    bc = rot2((cd_b, 0.0), float(bal["angle_deg"]))
    L["balancer"] = {"c": bc, "module": mb_, "teeth": n_bal, "cd": cd_b, **bal}

    # ------------------------------------------------------------ primary / clutch / pump
    CL = loc(mm(K["clutch_axis"]))
    CSg = mm(K["countershaft"])
    CS = loc(CSg)
    n_p1, n_p2 = cnt(K["prim_drive"]), cnt(K["prim_driven"])
    a_p = math.hypot(*CL)
    m_p = pv.derived("geom.engine.int.primary.module", 2.0 * a_p / (n_p1 + n_p2),
                     [K["clutch_axis"], K["crank"], K["prim_drive"], K["prim_driven"]],
                     "2 x (crank -> clutch axis distance) / (28 + 61): primary gear module", tol=0.15)
    L["CL"], L["CS"], L["CS_z"] = CL, CS, CSg[2]
    L["primary"] = {"module": m_p, "teeth": (n_p1, n_p2)}
    op = raw(K["int_oil_pump"])
    m_o = float(op["module"])
    n_pd, n_pi, n_pp = 20, 30, 15                       # SM 7-30 ratio 1.633 = 61/28 x 30/20 x 15/30 (teeth E)
    idle_c = (CL[0] + gear_r(n_pd + n_pi, m_o) * math.cos(math.radians(float(op["idle_angle_deg"]))),
              CL[1] + gear_r(n_pd + n_pi, m_o) * math.sin(math.radians(float(op["idle_angle_deg"]))))
    pump_c = (idle_c[0] + gear_r(n_pi + n_pp, m_o) * math.cos(math.radians(float(op["pump_angle_deg"]))),
              idle_c[1] + gear_r(n_pi + n_pp, m_o) * math.sin(math.radians(float(op["pump_angle_deg"]))))
    L["pump"] = {"teeth": (n_pd, n_pi, n_pp), "module": m_o, "idle_c": idle_c, "pump_c": pump_c, **op,
                 "ratio_check": (n_p2 / n_p1) * (n_pi / n_pd) * (n_pp / n_pi)}
    L["clutch"] = {**raw(K["int_clutch"]), "n_fric": cnt(K["n_fric"]), "n_steel": cnt(K["n_steel"]),
                   "fric_t": mm(K["fric_t"]), "judder": [float(x) for x in raw(K["judder"])],
                   "n_springs": cnt(K["clutch_springs"])}

    # ------------------------------------------------------------ gearbox
    gb = raw(K["int_gearbox"])
    a_g = math.hypot(CL[0] - CS[0], CL[1] - CS[1])
    pairs = {}
    for g in ("1", "2", "3", "4", "5"):
        z1, z2 = cnt(K[f"g{g}_drive"]), cnt(K[f"g{g}_driven"])
        m = pv.derived(f"geom.engine.int.gear{g}.module", 2.0 * a_g / (z1 + z2),
                       [K["clutch_axis"], K["countershaft"], K[f"g{g}_drive"], K[f"g{g}_driven"]],
                       "2 x shaft centre distance / (drive + driven teeth) (no profile shift modelled)", tol=0.1)
        pairs[g] = {"z1": z1, "z2": z2, "m": m, "zc": float(gb["z"][g]), "face": float(gb["face"][g])}
    L["gearbox"] = {"pairs": pairs, "a": a_g, **gb}
    L["shift"] = raw(K["int_shift"])
    L["starter"] = {**raw(K["int_starter"]), "n_clutch": cnt(K["starter_teeth"]),
                    "motor": raw(K["starter_motor"])}
    # starter train: 73T (crank) -> idle No.2 small 18T (same module) / big 44T -> limiter small 12T / big 50T ->
    # pinion 10T on the motor axis.  Solve the elbow positions (two circle intersections).
    st = L["starter"]
    m1, m2, m3 = float(st["module_clutch"]), float(st["module_idle2_big"]), float(st["module_limiter_big"])
    n73, n18, n44, n12, n50, n10 = (st["n_clutch"], int(st["idle2_small"]), int(st["idle2_big"]),
                                    int(st["limiter_small"]), int(st["limiter_big"]), int(st["pinion"]))
    pin_c = (float(st["motor"]["axis"][0]), float(st["motor"]["axis"][1]))
    r_a = gear_r(n73 + n18, m1)                         # crank -> idle
    r_c = gear_r(n50 + n10, m3)                         # limiter -> pinion
    r_b = gear_r(n44 + n12, m2)                         # idle -> limiter
    # choose the idle position on its circle so the limiter circle constraints close; scan the idle angle
    best = None
    for ang in np.arange(60.0, 200.0, 0.05):
        I_ = (r_a * math.cos(math.radians(ang)), r_a * math.sin(math.radians(ang)))
        dx, dy = pin_c[0] - I_[0], pin_c[1] - I_[1]
        dd = math.hypot(dx, dy)
        if dd > r_b + r_c or dd < abs(r_b - r_c):
            continue
        aa = (r_b ** 2 - r_c ** 2 + dd ** 2) / (2 * dd)
        hh = math.sqrt(max(0.0, r_b ** 2 - aa ** 2))
        for sg in (1, -1):
            Lm = (I_[0] + aa * dx / dd - sg * hh * dy / dd, I_[1] + aa * dy / dd + sg * hh * dx / dd)
            score = -Lm[1] if sg == int(st["elbow_sign"]) else None
            if score is None:
                continue
            # prefer the limiter clear of the 73T gear tip and of the crank (largest distance), then lowest
            clr = math.hypot(*Lm) - gear_r(n73 + 2, m1) - gear_r(n50 + 2, m3)
            key = (round(min(clr, 6.0), 1), -abs(ang - float(st["idle_angle_pref_deg"])))
            if best is None or key > best[0]:
                best = (key, I_, Lm, ang)
    L["starter"].update(idle_c=best[1], limiter_c=best[2], pinion_c=pin_c, idle_angle=best[3],
                        teeth=dict(n73=n73, n18=n18, n44=n44, n12=n12, n50=n50, n10=n10), modules=(m1, m2, m3))
    L["filter_c"] = loc(mm(K["filter_centre"]))
    L["forks"] = forks(L, mm(K["fork_t"]))
    L["chain_path"] = chain_path(L)
    return L


def hull2d(pts):
    pts = sorted(set((round(x, 4), round(y, 4)) for x, y in pts))
    if len(pts) < 3:
        return pts

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(p)
    return lo[:-1] + hi[:-1]


def circle_pts(c, r, n=24, a0=0.0, a1=360.0):
    return [(c[0] + r * math.cos(math.radians(a0 + (a1 - a0) * k / (n - 1))),
             c[1] + r * math.sin(math.radians(a0 + (a1 - a0) * k / (n - 1)))) for k in range(n)]


def forks(L, fork_t):
    """Shift forks (side view, engine-local): No.3 on shaft A -> input collar (in3), No.1 / No.2 on shaft B -> output
    collars (out5 / out4); each: boss on its shaft, finger ring in the collar groove (toward the shaft), arm, pin into
    the drum groove."""
    sh, gb = L["shift"], L["gearbox"]
    out = []
    for name, shaft, axis, collar, rc in (("fork_no3", "fork_shaft_a", L["CL"], "in3", gb["collar_r"]["in"]),
                                          ("fork_no1", "fork_shaft_b", L["CS"], "out5", gb["collar_r"]["out"]),
                                          ("fork_no2", "fork_shaft_b", L["CS"], "out4", gb["collar_r"]["out"])):
        S = tuple(float(v) for v in sh[shaft])
        z = float(gb["collar"][collar])
        root = rc - float(gb["groove_depth"])
        r_in, r_out = root + 0.4, rc + 3.0
        dirS = math.degrees(math.atan2(S[1] - axis[1], S[0] - axis[0]))
        D = tuple(float(v) for v in sh["drum_c"])
        dd = math.hypot(D[0] - S[0], D[1] - S[1])
        e = ((D[0] - S[0]) / dd, (D[1] - S[1]) / dd)
        pin_end = (D[0] - e[0] * (float(sh["drum_r"]) - float(sh["groove_depth"]) + 0.6),
                   D[1] - e[1] * (float(sh["drum_r"]) - float(sh["groove_depth"]) + 0.6))
        ring = {"c": axis, "r_in": r_in, "r_out": r_out, "a0": dirS - 65.0, "a1": dirS + 65.0}
        pts = circle_pts(axis, r_out + 1.5, 24, ring["a0"] - 3, ring["a1"] + 3) + \
            circle_pts(S, float(sh["fork_boss_r"]) + 1.5, 24) + circle_pts(pin_end, float(sh["pin_d"]) / 2 + 1.5, 12)
        # the hull would swallow the collar: keep-out = hull minus nothing (cut only from the castings around)
        out.append({"name": name, "shaft": shaft, "S": S, "z": (z - fork_t / 2.0, z + fork_t / 2.0), "zc": z,
                    "t": fork_t, "ring": ring, "pin_end": pin_end, "axis": axis, "collar": collar,
                    "hull": hull2d(pts)})
    return out


def chain_path(L):
    """Cam-chain roller centres (cylinder frame w, s at the chain plane): wrapped on the 19T crank sprocket and the
    38T cam sprocket at their tooth-gap angles, spread evenly along the two strands; links = chain links."""
    ch = L["chain"]
    r1, r2, cd = ch["r_drv"], ch["r_cam"], L["cam_s"]
    n = ch["links"]
    beta = math.asin((r2 - r1) / cd)
    # tangent points: right strand (+w) and left strand (-w); the loop runs crank -> front strand -> cam
    # wrap angles (cylinder frame, deg from +w): crank sprocket bottom arc, cam sprocket top arc
    a_r = -math.degrees(beta)                      # outward normal angle of the +w tangent line
    a_l = 180.0 + math.degrees(beta)
    # crank arc: from a_l (left tangent) down through 270 to a_r + 360  (lower part, beyond the half circle by beta)
    # cam arc: from a_r up through 90 to a_l
    p_drv = 360.0 / ch["n_drv"]
    p_cam = 360.0 / ch["n_cam"]
    pts = []
    k0 = math.ceil((a_l) / p_drv)
    crank_angles = []
    a = k0 * p_drv
    while a <= a_r + 360.0 + 1e-9:
        crank_angles.append(a)
        a += p_drv
    cam_angles = []
    k1 = math.ceil(a_r / p_cam)
    a = k1 * p_cam
    while a <= a_l + 1e-9:
        cam_angles.append(a)
        a += p_cam
    n_strand = n - len(crank_angles) - len(cam_angles)
    # strand lengths
    P_c = lambda ang, r, c: (c[0] + r * math.cos(math.radians(ang)), c[1] + r * math.sin(math.radians(ang)))  # noqa
    C1, C2 = (0.0, 0.0), (0.0, cd)
    last_crank, first_cam = P_c(crank_angles[-1], r1, C1), P_c(cam_angles[0], r2, C2)
    last_cam, first_crank = P_c(cam_angles[-1], r2, C2), P_c(crank_angles[0], r1, C1)
    l_front = math.hypot(first_cam[0] - last_crank[0], first_cam[1] - last_crank[1])
    l_rear = math.hypot(first_crank[0] - last_cam[0], first_crank[1] - last_cam[1])
    n_front = round(n_strand * l_front / (l_front + l_rear))
    n_rear = n_strand - n_front
    rollers = [P_c(a_, r1, C1) for a_ in crank_angles]
    for k in range(1, n_front + 1):
        f = k / (n_front + 1)
        rollers.append((last_crank[0] + f * (first_cam[0] - last_crank[0]), last_crank[1] + f * (first_cam[1] - last_crank[1])))
    rollers += [P_c(a_, r2, C2) for a_ in cam_angles]
    for k in range(1, n_rear + 1):
        f = k / (n_rear + 1)
        rollers.append((last_cam[0] + f * (first_crank[0] - last_cam[0]), last_cam[1] + f * (first_crank[1] - last_cam[1])))
    gaps = [math.hypot(rollers[(i + 1) % n][0] - rollers[i][0], rollers[(i + 1) % n][1] - rollers[i][1]) for i in range(n)]
    return {"rollers": rollers, "n": len(rollers), "crank_phase": crank_angles[0] % p_drv,
            "cam_phase": cam_angles[0] % p_cam, "beta_deg": math.degrees(beta), "pitch_min": min(gaps),
            "pitch_max": max(gaps), "front": (last_crank, first_cam), "rear": (last_cam, first_crank)}


# ------------------------------------------------------------------ keep-outs for the exterior parts
def keepouts(L):
    """Clearance volumes of the internals, for the exterior parts.  Records:
      {"frame": "local", "kind": "zcyl", "c": (x, y), "d": d, "z": (z0, z1), "targets": [...], "why": ...}
      {"frame": "cyl", "kind": "cyl", "p0": (w, s, z), "p1": (w, s, z), "d": d, "targets": [...], "why": ...}
      {"frame": "cyl", "kind": "roof", ...}  combustion chamber below the two roof planes
    targets: case_r / case_l / clutch_cover / magneto_cover / sprocket_cover / gear_shift_cover / cylinder / head /
    head_cover.  Rotating parts: + CLR on the radius; static fits: exact (the part touches the casting)."""
    CLR = 1.5
    K = []
    zs = L["zs"]
    ck = L["crank"]

    def zc(c, d, z0, z1, why, targets=None):
        K.append({"frame": "local", "kind": "zcyl", "c": (float(c[0]), float(c[1])), "d": float(d),
                  "z": (float(min(z0, z1)), float(max(z0, z1))), "why": why, "targets": targets})
    # crank train: web stack + balancer drive gear + sprocket swing; main bearing seats exact
    zc((0, 0), 2 * (ck["web_r"] + CLR), -ck["web_out"] - CLR, ck["web_out"] + CLR, "crank webs")
    bal = L["balancer"]
    tip = lambda n, m: gear_r(n + 2, m)              # noqa: E731
    zc((0, 0), 2 * (tip(bal["teeth"], bal["module"]) + CLR), zs["bal_gear"][0] - 1.0, zs["bal_gear"][1] + 1.0,
       "balancer drive gear")
    zc((0, 0), 2 * (ck["main_r"]["od"] / 2.0), ck["main_r"]["z"][0], ck["main_r"]["z"][1], "RH main bearing seat")
    zc((0, 0), 2 * (ck["main_l"]["od"] / 2.0), ck["main_l"]["z"][0], ck["main_l"]["z"][1], "LH main bearing seat")
    zc((0, 0), ck["main_r"]["id"] + 2 * CLR, ck["main_r"]["z"][0] - 1.0, ck["main_r"]["z"][1] + 0.5 + 25.0,
       "RH crank end through the case / cover", ["clutch_cover"])
    # balancer: gear, shaft, weight, bearings
    bc = bal["c"]
    zc(bc, 2 * (tip(bal["teeth"], bal["module"]) + CLR), zs["bal_gear"][0] - 2.5, zs["bal_gear"][1] + 5.0,
       "balancer driven gear + inner race, washer, clip")
    zc(bc, 2 * (float(bal["weight_r"]) + CLR), bal["weight_z"][0] - CLR, bal["weight_z"][1] + CLR, "balancer weight")
    zc(bc, float(bal["shaft_d"]) + 2 * CLR, bal["bearing_l_z"][1], bal["bearing_r_z"][0], "balancer shaft")
    B = L["brg"]
    zc(bc, B["bal_r"][1], bal["bearing_r_z"][0], bal["bearing_r_z"][1], "balancer RH bearing 22x56x16")
    zc(bc, B["bal_l"][1], bal["bearing_l_z"][0], bal["bearing_l_z"][1], "balancer LH bearing 20x47x14")
    # gearbox
    gb = L["gearbox"]
    CL, CS = L["CL"], L["CS"]
    for g, p in gb["pairs"].items():
        z0, z1 = p["zc"] - p["face"] / 2.0 - 1.0, p["zc"] + p["face"] / 2.0 + 1.0
        zc(CL, 2 * (gear_r(p["z1"], p["m"]) + p["m"] * gb["addendum"] + CLR), z0, z1, f"input gear {g}")
        zc(CS, 2 * (gear_r(p["z2"], p["m"]) + p["m"] * gb["addendum"] + CLR), z0, z1, f"output gear {g}")
    for nm, c, zz in (("in3", CL, gb["collar"]["in3"]), ("out5", CS, gb["collar"]["out5"]), ("out4", CS, gb["collar"]["out4"])):
        r = gb["collar_r"]["in" if nm == "in3" else "out"] + 3.0
        zc(c, 2 * (r + CLR), zz - gb["collar_w"] / 2.0 - 1.0, zz + gb["collar_w"] / 2.0 + 1.0, f"collar {nm}")
    zc(CL, float(gb["input_shaft_d"]) + 2 * CLR, -66.0, 78.0, "input shaft")
    zc(CS, float(gb["output_shaft_d"]) + 2 * CLR, -78.0, 78.0, "output shaft")
    zc(CL, B["in_r"][1], *gb["input_bearing_r_z"], "input RH bearing 22x56x16")
    zc(CL, B["in_l"][1], *gb["input_bearing_l_z"], "input LH bearing 17x40x12")
    zc(CS, B["out_r"][1], *gb["output_bearing_r_z"], "output RH bearing 20x42x12")
    zc(CS, B["out_l"][1], *gb["output_bearing_l_z"], "output LH bearing 25x62x17")
    zc(CS, B["out_seal"][1], *gb["output_seal_z"], "output oil seal 25x44x7")
    # shift mechanism
    sh = L["shift"]
    dc = sh["drum_c"]
    zc(dc, 2 * (float(sh["drum_r"]) + CLR), sh["drum_z"][0] - 0.5, sh["drum_z"][1] + 0.5, "shift drum")
    zc(dc, float(sh["drum_journal_d"]), sh["drum_z"][1], 73.0, "shift drum RH journal")
    zc(dc, float(sh["drum_journal_d"]), -73.0, sh["cam_gear_z"][0], "shift drum LH journal")
    zc(dc, 2 * (float(sh["cam_gear_r"]) + CLR), sh["cam_gear_z"][0] - 0.5, sh["cam_gear_z"][1] + 0.5,
       "gearshift cam driven gear")
    for key, zz in (("fork_shaft_a", "shaft_a"), ("fork_shaft_b", "shaft_b")):
        c = sh[key]
        zc(c, float(sh["fork_shaft_d"]), -73.0, 73.0, f"{key} (L95 / L75)")
    gs = sh["gearshift_shaft"]
    zc(gs, float(sh["gearshift_shaft_d"]), sh["gearshift_shaft_z"][0], sh["gearshift_shaft_z"][1], "gearshift shaft",
       None)
    # forks: boss + arm + ring swept as a box hull in the side view (z band of each fork)
    for f in L.get("forks", []):
        K.append({"frame": "local", "kind": "poly", "poly": f["hull"], "z": f["z"], "why": f["name"], "targets": None})
    # primary, clutch, pump
    pr = L["primary"]
    zc((0, 0), 2 * (gear_r(pr["teeth"][0] + 2, pr["module"]) + CLR), zs["primary"][0] - 1.0, zs["primary"][1] + 9.0,
       "primary drive gear + nut")
    zc(CL, 2 * (gear_r(pr["teeth"][1] + 2, pr["module"]) + CLR), zs["primary"][0] - 1.0, zs["primary"][1] + 0.5,
       "primary driven gear")
    cl = L["clutch"]
    zc(CL, 2 * (float(cl["basket_r"]) + CLR), zs["primary"][1], 147.0, "clutch basket / plates / pressure disc")
    pu = L["pump"]
    nd, ni, npp = pu["teeth"]
    zc(CL, 2 * (gear_r(nd + 2, pu["module"]) + CLR), L["clutch"]["pump_gear_z"][0] - 0.5, L["clutch"]["pump_gear_z"][1] + 0.5,
       "pump drive gear 20T")
    zc(pu["idle_c"], 2 * (gear_r(ni + 2, pu["module"]) + CLR), L["clutch"]["pump_gear_z"][0] - 0.5, L["clutch"]["pump_gear_z"][1] + 0.5,
       "pump idle gear 30T")
    zc(pu["pump_c"], 2 * (gear_r(npp + 2, pu["module"]) + CLR), L["clutch"]["pump_gear_z"][0] - 0.5, L["clutch"]["pump_gear_z"][1] + 0.5,
       "pump driven gear 15T")
    zc(pu["pump_c"], float(pu["body_od"]), pu["body_z"][0], pu["body_z"][1], "oil pump body")
    zc(pu["idle_c"], float(pu["idle_shaft_d"]), 70.0, L["clutch"]["pump_gear_z"][1], "idle gear shaft")
    fc = L.get("filter_c")
    if fc:
        zc(fc, float(pu["filter_od"]) + 4.0, float(pu["filter_z0"]) - 1.0,
           float(pu["filter_z0"]) + float(pu["filter_h"]) + 1.0, "oil filter element")
    sx, sy = pu["strainer"]
    lx, ly, lz = pu["strainer_size"]
    K.append({"frame": "local", "kind": "box", "x": (sx - lx / 2, sx + lx / 2), "y": (sy - ly / 2, sy + ly / 2),
              "z": (-lz / 2, lz / 2), "why": "oil strainer", "targets": None})
    # starter drive (LH, under the magneto cover)
    st = L["starter"]
    m1, m2, m3 = st["modules"]
    T = st["teeth"]
    zc((0, 0), 2 * (gear_r(T["n73"] + 2, m1) + CLR), *(z + d for z, d in zip(zs["starter_gear"], (-1.0, 1.0))),
       "starter clutch gear 73T")
    zc((0, 0), 2 * (float(st["clutch_body_r"]) + CLR), zs["starter_clutch"][0] - 1.0, zs["starter_clutch"][1] + 1.0,
       "starter one-way clutch")
    zc((0, 0), 2 * (float(st["rotor_r"]) + CLR), zs["rotor"][0] - 1.0, zs["rotor"][1] + 0.5, "generator rotor")
    zc((0, 0), ck["main_l"]["id"] + 2 * CLR, -ck["main_l"]["z"][1], zs["rotor"][0], "LH crank end")
    zc(st["idle_c"], 2 * (gear_r(T["n44"] + 2, m2) + CLR), st["idle_z"][0] - 1.0, st["idle_z"][1] + 1.0,
       "starter idle gear No.2")
    zc(st["idle_c"], 10.0, st["idle_z"][0] - 6.0, st["idle_z"][1] + 6.0, "idle gear shaft")
    zc(st["limiter_c"], 2 * (gear_r(T["n50"] + 2, m3) + CLR), st["limiter_z"][0] - 1.0, st["limiter_z"][1] + 1.0,
       "torque limiter")
    zc(st["limiter_c"], 10.0, st["limiter_z"][0] - 6.0, st["limiter_z"][1] + 6.0, "limiter shaft")
    zc(st["pinion_c"], 2 * (gear_r(T["n10"] + 2, m3) + CLR), st["pinion_z"][0] - 1.0, st["pinion_z"][1] + 1.0,
       "starter pinion")
    # cam chain loop (case part: below the cylinder base): rollers + plates swing envelope = the tunnel already
    # valve train (cylinder frame)
    for v in L["valves"]:
        u = v["u"]
        f = v["face"]

        def P(a, z=v["z"]):
            return (f[0] + a * u[0], f[1] + a * u[1], z)
        sp = L["springs"]
        K.append({"frame": "cyl", "kind": "cyl", "p0": P(-2.0), "p1": P(v["margin"] + 4.0), "d": v["head_d"] + 1.0,
                  "targets": ["head"], "why": f"valve throat {v['kind']} {v['side']}"})
        K.append({"frame": "cyl", "kind": "cyl", "p0": P(v["margin"] + 2.0), "p1": P(v["a_guide"][0] + 2.0),
                  "d": v["head_d"] - 4.0, "targets": ["head"], "why": "port throat"})
        K.append({"frame": "cyl", "kind": "cyl", "p0": P(v["a_guide"][0]), "p1": P(v["a_seat"][0]),
                  "d": float(sp["guide_od"]), "targets": ["head"], "why": "valve guide bore (press fit: exact)"})
        K.append({"frame": "cyl", "kind": "cyl", "p0": P(v["a_seat"][0]), "p1": P(v["a_ret"][1] + 3.0),
                  "d": max(float(sp["outer_od"]), float(sp["retainer_od"])) + 2.0 * CLR + 1.0,
                  "targets": ["head", "head_cover"], "why": "spring pocket (seat to the retainer top + 3, closed)"})
    rof = []
    for kind in ("in", "ex"):
        v = next(x for x in L["valves"] if x["kind"] == kind)
        rof.append({"point": v["face"], "u": v["u"]})
    K.append({"frame": "cyl", "kind": "roof", "planes": rof, "bore": L["piston"]["bore"], "s0": L["deck"] - 1.0,
              "targets": ["head"], "why": "pent-roof combustion chamber"})
    return K
