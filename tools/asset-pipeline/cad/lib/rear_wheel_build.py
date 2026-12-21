"""Shared rear wheel + brake build (MODELING-PLAN 5.2 step 3): cush-drive hub, sprocket drum + absorbers,
sprocket, rim, spokes (per-side crossing), axle stack (spacers, retainer, snail-cam adjusters, nut),
bearings and seals, disc + bolts, single-piston floating caliper on an axle bracket, pedal master
cylinder + remote reservoir + hose guides.

A bike script supplies `cfg` (see cad/dr650se/rear_wheel.py): bike, maker, node names, the catalogue
item of every node, materials, explode vectors and a ROLE -> parameter-key map.  Like
front_wheel_build.py this module holds no dimension of its own: numbers come from a ParamView (the
provenance is recorded per node), the standard-parts table, or `derived()` records that name their
inputs.  The only literals are construction clearances (0.2 mm bore clearances, chamfers) and the
visual detailing of small parts that no check depends on.

Frames: rig_swingarm (origin = swingarm pivot, BikeModel `swingarm`) > rig_rear_wheel (origin = rear
axle, `rearWheel`).  Parts that spin are children of rig_rear_wheel; the axle stack, caliper and its
bracket are children of rig_swingarm; the master cylinder / reservoir hang on the frame (parent
"root" = bike root, rigParent root).  Matrices are app frame, mm, relative to the parent origin.
"""
from __future__ import annotations

import math
import re

import build123d as bd

from . import lacing as LC
from . import rear_caliper as RC
from . import rear_hub as RH
from . import std_parts as SP
from . import wheel as WH
from . import brake as BR
from .front_wheel_build import Builder, Roles, m_apply, m_ident, m_mul, m_rx, m_rz, m_t, REPO  # noqa: F401


class RearRoles(Roles):
    """role -> key; fallbacks: geom.rear_wheel.<role>, geom.brake.rear.<role>, wheel.rear.<role>,
    brake.rear.<role>, <role>."""

    def key(self, role):
        if role in self.map:
            return self.map[role]
        for k in (f"geom.rear_wheel.{role}", f"geom.brake.rear.{role}", f"wheel.rear.{role}", f"brake.rear.{role}", role):
            if self.pv.has(k):
                return k
        raise KeyError(f"[{self.pv.bike}] no parameter for role {role!r}")


def _sum_tol(pv, keys):
    t = 0.0
    for k in keys:
        x = pv.tol_mm(k)
        if x is None:
            continue
        t += max(x) if isinstance(x, list) else x
    return round(t, 3)


def build_rear(cfg, out_dir):
    B = Builder(cfg, out_dir)
    pv = B.pv
    R = RearRoles(pv, cfg["roles"])
    N, I, MAT, EX = cfg["nodes"], cfg["items"], cfg["materials"], cfg["explode"]
    B.checks = {}

    def ex(node):
        v, d = EX.get(node, ((0, 0, 0), 0.0))
        return {"explode": v, "delay": d}

    def der(key, value, roles_or_keys, formula):
        keys = [R.key(k) for k in roles_or_keys]
        est = any(pv.rec(k)["tag"] == "estimated" for k in keys)
        return pv.derived(key, value, keys, formula, tol=_sum_tol(pv, keys) if est else None)

    W = {}
    # ================================================================ rig
    with pv.part("rig_rear_wheel"):
        axle = R.mm("axle")
    with pv.part("rig_swingarm"):
        pivot = R.mm("pivot")
    A = m_t(axle[0] - pivot[0], axle[1] - pivot[1], axle[2] - pivot[2])     # about-axle geometry under rig_swingarm
    rig = {"rig_swingarm": {"rig": "swingarm", "app_mm": pivot, "parent": None, "prov": pv.prov("rig_swingarm"),
                            "note": "origin at the swingarm pivot (BikeModel swingarm: rotates about local Z)"},
           "rig_rear_wheel": {"rig": "rearWheel", "app_mm": axle, "parent": "rig_swingarm", "prov": pv.prov("rig_rear_wheel"),
                              "note": "origin at the rear axle centre; spins about local Z"}}
    RW, SA = "rig_rear_wheel", "rig_swingarm"
    arm_ang = math.degrees(math.atan2(pivot[1] - axle[1], pivot[0] - axle[0]))

    # ================================================================ lateral stack (app z, mm; rim centre-plane = 0)
    with pv.part(N["hub"]):
        off = R.mm("hub_to_rim_offset")
        bc = -off
        brg = {"d": R.mm("hub.bearing.id"), "D": R.mm("hub.bearing.od"), "B": R.mm("hub.bearing.width")}
        sr = {"d": R.mm("hub.seal_rh.id"), "D": R.mm("hub.seal_rh.od"), "B": R.mm("hub.seal_rh.width")}
        out_lat = R.mm("bearing.outer_lat")
        end_gap = R.mm("hub.end_r_gap")
    brg_r_out, brg_l_out = bc + out_lat, bc - out_lat
    brg_r_in, brg_l_in = brg_r_out - brg["B"], brg_l_out + brg["B"]
    with pv.part(N["hub"]):
        hub_end_r = der("geom.rear_wheel.hub.end_r", brg_r_out + sr["B"] + end_gap,
                        ["hub_to_rim_offset", "bearing.outer_lat", "hub.seal_rh.width", "hub.end_r_gap"],
                        "bearing-span centre + bearing outer_lat + seal width + end gap")
    with pv.part(N["disc"]):
        disc_thk = R.mm("disc.thk")
        disc_lat = der("geom.brake.rear.disc.lat", hub_end_r + disc_thk / 2.0, ["geom.rear_wheel.hub.end_r", "disc.thk"],
                       "hub right end (disc face) + disc thickness / 2")
    # left: sprocket on the chain line, drum flange inboard of it, cush cup inboard of the flange
    with pv.part(N["sprocket"]):
        z_s = R.mm("chain_line")
        t_s = R.mm("sprocket.thk")
    spr_in, spr_out = z_s + t_s / 2.0, z_s - t_s / 2.0
    with pv.part(N["drum"]):
        fl_t = R.mm("drum.flange_t")
        R.mm("chain_line"), R.mm("sprocket.thk")
    fl_out, fl_in = spr_in, spr_in + fl_t
    with pv.part(N["hub"]):
        gap, depth, floor_t = R.mm("cush.gap"), R.mm("cush.cup_depth"), R.mm("cush.floor_t")
        cup_rim = der("geom.rear_wheel.cush.cup_rim", fl_in + gap,
                      ["chain_line", "sprocket.thk", "drum.flange_t", "cush.gap"],
                      "sprocket mid-plane + sprocket thk/2 + drum flange thk + gap (cup rim faces the drum flange)")
    floor_in, floor_out = cup_rim + depth, cup_rim + depth + floor_t
    if not (brg_l_out < floor_in < floor_out < brg_r_in):
        raise RuntimeError(f"hub stack inconsistent: brg_l_out {brg_l_out} floor {floor_in}/{floor_out} brg_r_in {brg_r_in}")
    # swingarm / axle stack
    with pv.part(N["axle"]):
        sa_in, arm_w = R.mm("swingarm.inner_lat"), R.mm("swingarm.arm_w")
    with pv.part(cfg["caliper_components"]["bracket"]):
        bk_t = R.mm("bracket.t")
        R.mm("swingarm.inner_lat")
    zb1 = sa_in
    zb0 = sa_in - bk_t
    W.update(bc=bc, brg_r_out=brg_r_out, brg_l_out=brg_l_out, hub_end_r=hub_end_r, disc_lat=disc_lat, sprocket_lat=z_s,
             drum_flange=(fl_in, fl_out), cup_rim=cup_rim, floor=(floor_in, floor_out), swingarm_inner=(-sa_in, sa_in),
             swingarm_outer=(-sa_in - arm_w, sa_in + arm_w), bracket=(zb0, zb1))

    # ================================================================ rim + lacing
    with pv.part(N["rim"]):
        bead_d, rim_w = R.mm("rim.bead_seat_dia"), R.mm("rim.width")
        r_fh, r_ft, r_depth = R.mm("rim.flange_h"), R.mm("rim.flange_t"), R.mm("rim.depth")
        r_well, r_hole_lat = R.mm("rim.well_depth"), R.mm("rim.hole_lat")
        valve_ang, valve_d = R.deg("rim.valve_angle_deg"), R.mm("rim.valve_hole_d")
    with pv.part(N["spokes"]):
        n_sp = R.count("spokes")
        cross_l, cross_r = R.count("spoke.cross_l"), R.count("spoke.cross_r")
        sp_d, sp_head_d, sp_head_t = R.mm("spoke.d"), R.mm("spoke.head_d"), R.mm("spoke.head_t")
        nip = R.raw("spoke.nipple")
        nip_d, nip_len = float(nip[0]), float(nip[1])
        phase = R.deg("spoke.phase_deg")
        sp_len = R.raw("spoke.length")
    with pv.part(N["hub"]):
        fl_lat_l, fl_lat_r, fl_tk = R.mm("hub.flange_lat_l"), R.mm("hub.flange_lat_r"), R.mm("hub.flange_t")
        pcd_l, pcd_r, edge = R.mm("hub.flange_pcd_l"), R.mm("hub.flange_pcd_r"), R.mm("hub.flange_edge")
        barrel_od, shoulder_r = R.mm("hub.barrel_od"), R.mm("hub.shoulder_r")
        cup_od, cup_wall = R.mm("cush.cup_od"), R.mm("cush.cup_wall")
        n_ribs, rib_w = R.count("cush.ribs"), R.mm("cush.rib_w")
        boss_t, boss_lug = R.mm("hub.boss_t"), R.mm("hub.boss_lug_r")
        R.count("spokes"), R.mm("spoke.d")
    bead_r = bead_d / 2.0
    r_in = bead_r - r_depth
    spokes = RH.lace_sides(n_sp, cross_l, cross_r, pcd_l, pcd_r, (fl_lat_l, fl_lat_r), fl_tk, r_in + 2.0, r_hole_lat, phase)
    errs = LC.check(spokes, n_sp)
    if errs:
        raise RuntimeError(f"lacing self-check failed: {errs}")

    # ================================================================ disc
    with pv.part(N["disc"]):
        d_od, d_id = R.mm("disc.od"), R.mm("disc.id")
        n_db, d_pcd, d_hole = R.count("disc.bolts"), R.mm("disc.bolt_pcd"), R.mm("disc.bolt_hole")
        rows = R.raw("disc.rows")
        d_phase = R.deg("disc.bolt_phase_deg")
    disc = BR.disc(od=d_od, id_=d_id, thk=disc_thk, bolts=n_db, pcd=d_pcd, bolt_hole_d=d_hole,
                   rows=[tuple(r) for r in rows], carrier_cutouts=None, phase_deg=d_phase)
    B.part(N["disc"], disc, parent=RW, matrix=m_t(0, 0, disc_lat), material=MAT["disc"], item=I[N["disc"]], side="R",
           group="brakes", **ex(N["disc"]))

    # ================================================================ hub
    dtpl, dspec, dres = B.std(I[N["disc_bolts"]])
    with pv.part(N["hub"]):
        R.mm("disc.bolt_pcd"), R.count("disc.bolts"), R.deg("disc.bolt_phase_deg")
    cup_r = cup_od / 2.0
    hub = RH.cush_hub(end_r=hub_end_r, seat_r_r=max(brg["D"], sr["D"]) / 2.0, seat_r_depth=brg["B"] + sr["B"] + end_gap,
                      shoulder_r=shoulder_r, brg_l_out=brg_l_out, brg_l_in=brg_l_in, seat_l_r=brg["D"] / 2.0,
                      lboss_r=brg["D"] / 2.0 + 6.0, barrel_r=barrel_od / 2.0, flange_r_lat=fl_lat_r,
                      flange_r_r=pcd_r / 2.0 + edge, flange_l_lat=fl_lat_l, flange_l_r=pcd_l / 2.0 + edge, flange_t=fl_tk,
                      hole_r=sp_d / 2.0 + 0.3, spokes=spokes, cup_r=cup_r, cup_wall=cup_wall, floor_out=floor_out,
                      floor_in=floor_in, cup_rim=cup_rim, ribs=n_ribs, rib_w=rib_w, rib_phase_deg=0.0,
                      boss_r=d_pcd / 2.0 + boss_lug, boss_t=boss_t, boss_bolts=n_db, boss_pcd=d_pcd,
                      boss_hole_r=0.42 * float(dspec["d"]), boss_phase_deg=d_phase)
    B.part(N["hub"], hub, parent=RW, material=MAT["hub"], item=I[N["hub"]], slot="hub", group="wheels", **ex(N["hub"]))
    lboss_r = brg["D"] / 2.0 + 6.0
    W.update(cup_r=cup_r, cup_in_r=cup_r - cup_wall, lboss_r=lboss_r, flange_lat=(fl_lat_l, fl_lat_r),
             flange_pcd=(pcd_l, pcd_r))

    # ================================================================ rim, band
    rim = WH.rim(bead_r=bead_r, width=rim_w, flange_h=r_fh, flange_t=r_ft, depth=r_depth, well_depth=r_well,
                 bed_r=r_in - 1.5, hole_r=sp_d / 2.0 + 0.6, spokes=spokes, hole_len=10.0, valve=(valve_ang, valve_d / 2.0))
    B.part(N["rim"], rim, parent=RW, material=MAT["rim"], item=I[N["rim"]], slot="rim", group="wheels", **ex(N["rim"]))
    with pv.part(N["rim_band"]):
        R.mm("rim.bead_seat_dia"), R.mm("rim.width"), R.mm("rim.well_depth")
    band = WH.revolve_rz([(bead_r - r_well - 0.1, -rim_w / 2.0 + 6.0), (bead_r - r_well + 1.2, -rim_w / 2.0 + 6.0),
                          (bead_r - r_well + 1.2, rim_w / 2.0 - 6.0), (bead_r - r_well - 0.1, rim_w / 2.0 - 6.0)])
    B.part(N["rim_band"], band, parent=RW, material=MAT["rim_band"], item=I[N["rim_band"]], lod="internal",
           modelled="hidden", group="wheels", **ex(N["rim_band"]))

    # ================================================================ spokes (4 families, GPU instanced)
    fams = {}
    for s in spokes:
        fams.setdefault(s["family"], []).append(s)
    step = LC.family_step_deg(n_sp)
    sp_node = N["spokes"]
    B.empty(sp_node, parent=RW, item=I.get(sp_node), group="wheels", **ex(sp_node),
            extra={"spokeCount": n_sp, "lacing": {"crossL": cross_l, "crossR": cross_r, "familyStepDeg": step}})
    sp_nodes_all = []
    for fam, lst in sorted(fams.items()):
        lst.sort(key=lambda s: s["familyIndex"])
        tname = f"spoke_tpl_{cfg['bike']}_rear_{fam}"
        B.template(tname, WH.spoke(lst[0], d=sp_d, head_d=sp_head_d, head_t=sp_head_t, nipple_d=nip_d,
                                   nipple_len=nip_len), angular=0.8)
        nodes = [f"{N['spoke_prefix']}{s['index']}" for s in lst]
        sp_nodes_all += nodes
        B.instances(f"{sp_node}_{fam}", tname, nodes, [m_rz(step * s["familyIndex"]) for s in lst], parent=sp_node,
                    material=MAT["spokes"], item=I.get(sp_node), group="wheels", lod="exterior", prov_from=sp_node,
                    extra={"spokeLengthMm": round(lst[0]["length"], 3), "family": fam})
    lens = {sd: round(next(s["length"] for s in spokes if s["side"] == sd), 2) for sd in ("L", "R")}
    B.checks["lacing"] = {"n": n_sp, "cross": {"L": cross_l, "R": cross_r}, "families": {f: len(v) for f, v in fams.items()},
                          "lengthsMm": lens, "sourcedLengthsMm": {"L": sp_len["left"], "R": sp_len["right"]},
                          "nodes": sp_nodes_all}

    # ================================================================ hub bearings, spacer, seal
    btpl, bspec, bres = B.std(I[N["bearing_l"]])
    W["bearing"] = dict(brg)
    for side, node, lat in (("L", N["bearing_l"], brg_l_out + brg["B"] / 2.0), ("R", N["bearing_r"], brg_r_out - brg["B"] / 2.0)):
        with pv.part(node):
            R.mm("hub.bearing.id"), R.mm("hub.bearing.od"), R.mm("hub.bearing.width"), R.mm("bearing.outer_lat")
        B.std_prov(node, I[node], bspec, bres)
        B.part(node, SP.make(bspec), parent=RW, matrix=m_t(0, 0, lat), material=MAT["bearing"], item=I[node], side=side,
               lod="internal", modelled="hidden", group="wheels", **ex(node))
    node = N["seal_r"]
    with pv.part(node):
        R.mm("hub.seal_rh.id"), R.mm("hub.seal_rh.od"), R.mm("hub.seal_rh.width")
    prof = SP.resolve({"kind": "oil-seal", "d": sr["d"], "D": sr["D"], "B": sr["B"]})["dims"]["profile"]
    pv.uses[node]["std_parts:oil-seal:profile"] = {"key": "std_parts:oil-seal:profile", "tag": prof["tag"], "tol": prof["tol"],
                                                  "src": prof.get("note", "std_parts.json")}
    B.part(node, WH.oil_seal(d=sr["d"], D=sr["D"], B=sr["B"], z_face=hub_end_r - end_gap, into=-1.0,
                             lip_frac=prof["lipDepthFrac"], case_frac=prof["caseRadialFrac"]),
           parent=RW, material=MAT["seal"], item=I[node], side="R", lod="internal", modelled="hidden", group="wheels", **ex(node))
    with pv.part(N["hub_collar"]):
        hc_od = R.mm("hub.spacer_od")
        R.mm("hub.bearing.id"), R.mm("bearing.outer_lat"), R.mm("hub.bearing.width")
    B.part(N["hub_collar"], WH.collar(ri=brg["d"] / 2.0 + 0.2, ro=hc_od / 2.0, z0=brg_l_in, z1=brg_r_in), parent=RW,
           material=MAT["collar"], item=I[N["hub_collar"]], lod="internal", modelled="hidden", group="wheels",
           **ex(N["hub_collar"]))

    # ================================================================ sprocket drum, its bearing + seal, absorbers
    with pv.part(N["drum"]):
        b2 = {"d": R.mm("drum.bearing.id"), "D": R.mm("drum.bearing.od"), "B": R.mm("drum.bearing.width")}
        s2 = {"d": R.mm("drum.seal.id"), "D": R.mm("drum.seal.od"), "B": R.mm("drum.seal.width")}
        d_boss_od, boss_out, d_flod = R.mm("drum.boss_od"), R.mm("drum.boss_out"), R.mm("drum.flange_od")
        lug_w, inner_gap = R.mm("drum.lug_w"), R.mm("drum.inner_gap")
        spig = R.mm("sprocket.centre_bore")
        n_sb, sb_pcd, sb_hole = R.count("sprocket.bolts"), R.mm("sprocket.bolt_pcd"), R.mm("sprocket.bolt_hole")
        R.mm("bearing.outer_lat"), R.mm("cush.cup_od"), R.mm("cush.cup_wall"), R.count("cush.ribs")
    d_boss_in = brg_l_out - inner_gap
    d_boss_out = spr_out - boss_out
    seat_from = d_boss_out + s2["B"] + b2["B"]
    lug_r0, lug_r1 = lboss_r + 1.5, cup_r - cup_wall - 1.5
    lug_end = floor_in - 3.0
    drum = RH.sprocket_drum(boss_in=d_boss_in, boss_out=d_boss_out, boss_r=d_boss_od / 2.0, bore_in_r=b2["d"] / 2.0 + 0.5,
                            seat_r=b2["D"] / 2.0, seat_from=seat_from, flange_in=fl_in, flange_out=fl_out,
                            flange_r=d_flod / 2.0, spigot_r=spig / 2.0 - 0.2, spigot_out=spr_out + 0.5, lugs=n_ribs,
                            lug_w=lug_w, lug_r0=lug_r0, lug_r1=lug_r1, lug_end=lug_end, lug_phase_deg=180.0 / n_ribs,
                            bolts=n_sb, bolt_pcd=sb_pcd, bolt_hole_r=sb_hole / 2.0, bolt_phase_deg=0.0)
    B.part(N["drum"], drum, parent=RW, material=MAT["drum"], item=I[N["drum"]], side="L", group="drivetrain", **ex(N["drum"]))
    W.update(drum_boss=(d_boss_in, d_boss_out), drum_seat_from=seat_from)
    b2tpl, b2spec, b2res = B.std(I[N["drum_bearing"]])
    node = N["drum_bearing"]
    with pv.part(node):
        R.mm("drum.bearing.id"), R.mm("drum.bearing.od"), R.mm("drum.bearing.width"), R.mm("drum.boss_out"), R.mm("chain_line")
    B.std_prov(node, I[node], b2spec, b2res)
    B.part(node, SP.make(b2spec), parent=RW, matrix=m_t(0, 0, d_boss_out + s2["B"] + b2["B"] / 2.0), material=MAT["bearing"],
           item=I[node], side="L", lod="internal", modelled="hidden", group="wheels", **ex(node))
    node = N["drum_seal"]
    with pv.part(node):
        R.mm("drum.seal.id"), R.mm("drum.seal.od"), R.mm("drum.seal.width")
    prof2 = SP.resolve({"kind": "oil-seal", "d": s2["d"], "D": s2["D"], "B": s2["B"]})["dims"]["profile"]
    pv.uses[node]["std_parts:oil-seal:profile"] = {"key": "std_parts:oil-seal:profile", "tag": prof2["tag"], "tol": prof2["tol"],
                                                  "src": prof2.get("note", "std_parts.json")}
    B.part(node, WH.oil_seal(d=s2["d"], D=s2["D"], B=s2["B"], z_face=d_boss_out, into=1.0, lip_frac=prof2["lipDepthFrac"],
                             case_frac=prof2["caseRadialFrac"]),
           parent=RW, material=MAT["seal"], item=I[node], side="L", lod="internal", modelled="hidden", group="wheels", **ex(node))
    # absorbers: annular sectors between the hub ribs, slotted for the drum lug
    with pv.part(N["absorbers"]):
        R.count("cush.ribs"), R.mm("cush.rib_w"), R.mm("drum.lug_w"), R.mm("cush.cup_od"), R.mm("cush.cup_wall"),
        R.mm("cush.cup_depth")
    rib_half = math.degrees((rib_w / 2.0 + 0.3) / (cup_r - cup_wall))
    a0, a1 = rib_half, 360.0 / n_ribs - rib_half
    ab = RH.cush_absorber(r0=lboss_r + 0.4, r1=cup_r - cup_wall - 0.4, a0_deg=a0, a1_deg=a1, z0=floor_in - 0.4,
                          z1=cup_rim - 0.5, slot_w=lug_w + 0.4, slot_ang_deg=180.0 / n_ribs, slot_r0=lboss_r, slot_r1=cup_r)
    B.template("cush_absorber_" + cfg["bike"], ab)
    B.instances(N["absorbers"], "cush_absorber_" + cfg["bike"], [f"{N['absorber_prefix']}{k + 1}" for k in range(n_ribs)],
                [m_rz(360.0 * k / n_ribs) for k in range(n_ribs)], parent=RW, material=MAT["absorber"],
                item=I[N["absorbers"]], side="L", lod="internal", group="drivetrain", **ex(N["absorbers"]))

    # ================================================================ sprocket + fasteners
    with pv.part(N["sprocket"]):
        teeth, pitch, roller = R.count("sprocket.teeth"), R.mm("chain.pitch"), R.mm("chain.roller_dia")
        R.mm("sprocket.centre_bore"), R.mm("sprocket.bolt_pcd"), R.count("sprocket.bolts"), R.mm("sprocket.bolt_hole")
    spr, sinfo = RH.sprocket(teeth=teeth, pitch=pitch, roller_d=roller, thk=t_s, bolt_pcd=sb_pcd, bolts=n_sb,
                             bolt_hole_d=sb_hole, bore_d=spig)
    B.part(N["sprocket"], spr, parent=RW, matrix=m_t(0, 0, z_s), material=MAT["sprocket"], item=I[N["sprocket"]], side="L",
           group="drivetrain", extra={"teeth": teeth, "pitchDiaMm": round(sinfo["pitch_d"], 3),
                                      "tipDiaMm": round(sinfo["outer_d"], 3)}, **ex(N["sprocket"]))
    W["sprocket"] = {"teeth": teeth, **sinfo}
    sbpts = [(sb_pcd / 2 * math.cos(math.radians(360.0 * k / n_sb)), sb_pcd / 2 * math.sin(math.radians(360.0 * k / n_sb)))
             for k in range(n_sb)]
    tpl, spec, res = B.std(I[N["sprocket_bolts"]])
    B.std_prov(N["sprocket_bolts"], I[N["sprocket_bolts"]], spec, res)
    with pv.part(N["sprocket_bolts"]):
        R.mm("sprocket.bolt_pcd"), R.count("sprocket.bolts"), R.mm("chain_line"), R.mm("sprocket.thk")
    B.instances(N["sprocket_bolts"], tpl, [f"{N['sprocket_bolt_prefix']}{k + 1}" for k in range(n_sb)],
                [m_mul(m_t(x, y, spr_out), m_rx(180)) for x, y in sbpts], parent=RW, material=MAT["bolt"],
                item=I[N["sprocket_bolts"]], side="L", **ex(N["sprocket_bolts"]))
    sb_tip = spr_out + float(spec["L"])
    wtpl, wspec, wres = _std_est(B, pv, N["sprocket_washers"], I[N["sprocket_washers"]])
    wh = float(wres["dims"].get("h") or wres["dims"].get("B") or wspec.get("B"))
    B.instances(N["sprocket_washers"], wtpl, [f"{N['sprocket_washer_prefix']}{k + 1}" for k in range(n_sb)],
                [m_t(x, y, fl_in) for x, y in sbpts], parent=RW, material=MAT["washer_steel"],
                item=I[N["sprocket_washers"]], side="L", **ex(N["sprocket_washers"]))
    ntpl, nspec, nres = _std_est(B, pv, N["sprocket_nuts"], I[N["sprocket_nuts"]])
    B.instances(N["sprocket_nuts"], ntpl, [f"{N['sprocket_nut_prefix']}{k + 1}" for k in range(n_sb)],
                [m_t(x, y, fl_in + wh) for x, y in sbpts], parent=RW, material=MAT["bolt"],
                item=I[N["sprocket_nuts"]], side="L", **ex(N["sprocket_nuts"]))
    W["sprocket_bolt"] = {"head_face": spr_out, "tip": sb_tip, "nut_face": fl_in + wh, "nut_m": float(nres["dims"]["m"])}

    # ================================================================ disc bolts
    B.std_prov(N["disc_bolts"], I[N["disc_bolts"]], dspec, dres)
    with pv.part(N["disc_bolts"]):
        R.mm("disc.bolt_pcd"), R.count("disc.bolts"), R.deg("disc.bolt_phase_deg"), R.mm("disc.thk")
    dmats = []
    for k in range(n_db):
        a = math.radians(d_phase + 360.0 * k / n_db)
        dmats.append(m_t(d_pcd / 2 * math.cos(a), d_pcd / 2 * math.sin(a), disc_lat + disc_thk / 2.0))
    B.instances(N["disc_bolts"], dtpl, [f"{N['disc_bolt_prefix']}{k + 1}" for k in range(n_db)], dmats, parent=RW,
                material=MAT["bolt"], item=I[N["disc_bolts"]], side="R", **ex(N["disc_bolts"]))
    W["disc_bolt_head_top"] = disc_lat + disc_thk / 2.0 + float(dres["dims"].get("k", 8))

    # ================================================================ axle stack (rig_swingarm, modelled about the axle)
    with pv.part(N["axle"]):
        axle_d, thread_d = R.mm("axle.dia"), R.mm("axle.thread_d")
        head_hex, head_len, thr_out = R.mm("axle.head_hex"), R.mm("axle.head_len"), R.mm("axle.thread_out")
        cam = {"r_min": R.mm("adjuster.r_min"), "r_max": R.mm("adjuster.r_max"), "steps": R.count("adjuster.steps"),
               "t": R.mm("adjuster.t")}
        stop = R.deg("adjuster.stop_angle_deg")
        plate_t = R.mm("swingarm.axle_plate_t")
    cam["start_deg"] = RH.snail_mid_start_deg(stop, cam["steps"])
    sa_out = sa_in + arm_w                       # LH end-piece outer face (the axle-head cam bears on it)
    sa_out_r = sa_out + plate_t                  # RH: PLATE,RR SWGARM AXLE (541A ref 2) between end piece and cam
    wtpl2, wspec2, wres2 = B.std(I[N["axle_washer"]])
    wt2 = float(wspec2["B"])
    ntpl2, nspec2, nres2 = _std_est(B, pv, N["axle_nut"], I[N["axle_nut"]])
    nut_m = float(nres2["dims"]["m"])
    z_wash = sa_out_r + cam["t"]
    z_nut = z_wash + wt2
    z_end = z_nut + nut_m + thr_out
    axle_part = RH.axle_with_cam_head(d=axle_d, z_cam_face=-sa_out, cam=cam, head_hex=head_hex, head_len=head_len,
                                      z_end=z_end, thread_d=thread_d, thread_from=z_wash)
    B.part(N["axle"], axle_part, parent=SA, matrix=A, material=MAT["axle"], item=I[N["axle"]], side=None, group="wheels",
           extra={"note": "axle head on the LEFT with the LH snail-cam chain adjuster cast on it (FIG.550A ref 7)"},
           **ex(N["axle"]))
    W["axle"] = {"z_head_out": -sa_out - cam["t"] - head_len, "z_end": z_end, "thread_from": z_wash}
    node = N["adjuster_r"]
    with pv.part(node):
        for k in ("adjuster.r_min", "adjuster.r_max", "adjuster.t", "adjuster.stop_angle_deg", "swingarm.inner_lat",
                  "swingarm.arm_w", "swingarm.axle_plate_t", "axle.dia"):
            R.raw(k)
        R.count("adjuster.steps")
    B.part(node, RH.snail_adjuster(z_face=sa_out_r, out=1.0, bore_r=axle_d / 2.0 + 0.2, **cam), parent=SA, matrix=A,
           material=MAT["adjuster"], item=I[node], side="R", group="wheels", **ex(node))
    with pv.part(N["axle_washer"]):
        R.mm("swingarm.inner_lat"), R.mm("swingarm.arm_w"), R.mm("swingarm.axle_plate_t"), R.mm("adjuster.t")
    B.std_prov(N["axle_washer"], I[N["axle_washer"]], wspec2, wres2)
    B.instances(N["axle_washer"], wtpl2, [N["axle_washer"]], [m_mul(A, m_t(0, 0, z_wash))], parent=SA,
                material=MAT["washer_steel"], item=I[N["axle_washer"]], side="R", **ex(N["axle_washer"]))
    B.instances(N["axle_nut"], ntpl2, [N["axle_nut"]], [m_mul(A, m_t(0, 0, z_nut))], parent=SA, material=MAT["bolt"],
                item=I[N["axle_nut"]], side="R", **ex(N["axle_nut"]))
    # spacers + retainer
    with pv.part(N["spacer_r"]):
        R.mm("hub.seal_rh.id"), R.mm("axle.dia"), R.mm("bracket.t"), R.mm("swingarm.inner_lat"), R.mm("bearing.outer_lat")
    B.part(N["spacer_r"], RH.collar(axle_d / 2.0 + 0.2, sr["d"] / 2.0 - 0.1, brg_r_out, zb0), parent=SA, matrix=A,
           material=MAT["collar"], item=I[N["spacer_r"]], side="R", group="wheels", **ex(N["spacer_r"]))
    with pv.part(N["spacer_l"]):
        R.mm("drum.seal.id"), R.mm("axle.dia"), R.mm("swingarm.inner_lat"), R.mm("drum.boss_out"), R.mm("drum.seal.width")
    z_b2_out = d_boss_out + s2["B"]
    # outer face: the shared swingarm.inner_lat, or (cfg spacer_l_outer_z) the left arm's actual inner face at the
    # axle in the swingarm package (- clearance)
    z_sl = -float(cfg.get("spacer_l_outer_z", sa_in))
    if "spacer_l_outer_z" in cfg:
        pv.uses[N["spacer_l"]]["geom.rear_wheel.spacer_l.outer_z"] = {
            "key": "geom.rear_wheel.spacer_l.outer_z", "tag": "estimated", "tol": 0.5, "unit": "mm", "v": -z_sl,
            "src": "left arm inner face at the axle in the swingarm_shock GLB (97.6) - 0.3 clearance; the shared "
                   "nominal swingarm.inner_lat is 98"}
    B.part(N["spacer_l"], RH.collar(axle_d / 2.0 + 0.2, s2["d"] / 2.0 - 0.1, z_sl, z_b2_out), parent=SA, matrix=A,
           material=MAT["collar"], item=I[N["spacer_l"]], side="L", group="wheels", **ex(N["spacer_l"]))
    with pv.part(N["retainer"]):
        R.mm("drum.bearing.id"), R.mm("axle.dia"), R.mm("bearing.outer_lat"), R.mm("drum.boss_out")
    B.part(N["retainer"], RH.collar(axle_d / 2.0 + 0.2, b2["d"] / 2.0 - 0.05, z_b2_out, brg_l_out), parent=SA, matrix=A,
           material=MAT["collar"], item=I[N["retainer"]], side="L", lod="internal", modelled="hidden", group="wheels",
           **ex(N["retainer"]))
    W["spacers"] = {"r": (brg_r_out, zb0), "l": (z_sl, z_b2_out), "retainer": (z_b2_out, brg_l_out)}

    # ================================================================ tyre (Blender) + tube
    with pv.part(N["tyre"]):
        tyre = {"od": R.mm("tyre.od"), "section_w": R.mm("tyre.section_width"), "tread_w": R.mm("tyre.tread_width"),
                "bead_d": R.mm("rim.bead_seat_dia"), "rim_w": R.mm("rim.width"), "flange_h": R.mm("rim.flange_h"),
                "knob_h": R.mm("tyre.knob_h"), "wall_t": R.mm("tyre.wall_t"), "pattern": R.raw("tyre.pattern")}
    ev, ed = EX.get(N["tyre"], ((0, 0, 0), 0.0))
    out = {"rig": rig, "layout": W, "spokes": spokes}
    out["tyre"] = {"node": N["tyre"], "parent": RW, "material": MAT["tyre"], "explode": list(ev), "explodeDelay": ed,
                   "params": tyre, "prov": pv.prov(N["tyre"]), "group": "wheels", "lod": "exterior", "modelled": "full",
                   **B.cat_ref(I[N["tyre"]])}
    with pv.part(N["tube"]):
        tw = R.mm("tube.wall_t")
        R.mm("tyre.od"), R.mm("tyre.knob_h"), R.mm("tyre.wall_t"), R.mm("rim.well_depth")
    crown_in = tyre["od"] / 2.0 - tyre["knob_h"] - tyre["wall_t"]
    base = bead_r - r_well + 1.2
    t_major, t_minor = (crown_in + base) / 2.0, (crown_in - base) / 2.0 - 0.5
    t_minor = min(t_minor, rim_w / 2.0 + 8.0)
    tube = WH.torus_z(t_major, t_minor) - WH.torus_z(t_major, t_minor - tw)
    va = math.radians(valve_ang)
    stem = WH.cyl_between((math.cos(va) * (t_major - t_minor + 1), math.sin(va) * (t_major - t_minor + 1), 0),
                          (math.cos(va) * (r_in - 22.0), math.sin(va) * (r_in - 22.0), 0), valve_d / 2.0 - 0.6)
    B.part(N["tube"], bd.Compound([tube, stem]), parent=RW, material=MAT["tube"], item=I[N["tube"]], lod="internal",
           modelled="hidden", group="wheels", **ex(N["tube"]))

    # ================================================================ brake
    cal = _caliper(B, cfg, R, pv, N, I, MAT, ex, A, disc_lat, disc_thk, d_od, zb0, zb1, axle_d, sr, axle, arm_ang, W)
    out["caliper"] = cal
    out["master_cylinder"] = _master_cylinder(B, cfg, R, pv, N, I, MAT, ex, cal, axle, pivot, arm_ang, W)
    out["checks"] = B.checks
    out.update(glb=cfg.get("glb"), items=cfg["items"], notModelled=cfg.get("not_modelled", {}),
               runtime=cfg.get("runtime", {}), aliases=cfg.get("aliases", {}), nodeNames=dict(N),
               rigNames={"rig_swingarm": "swingarm", "rig_rear_wheel": "rearWheel"})
    return B.write(out)


def _std_est(B, pv, node, item_id):
    """Standard part whose size is DECODED from the part number (no size in the catalogue name): the spec
    comes from cfg['std_override'] with tag/tol/why; provenance is recorded with that tag (not oem-manual)."""
    tpl, spec, res = B.std(item_id)
    prov = B.std_prov(node, item_id, spec, res)
    ov = B.cfg.get("std_override", {}).get(item_id, {})
    if ov.get("tag"):
        k = f"stdSpec:{item_id}"
        rec = pv.uses[node][k]
        rec["tag"] = ov["tag"]
        if ov.get("tol") is not None:
            rec["tol"] = ov["tol"]
        rec["verified"] = False
    return tpl, spec, res


def _caliper(B, cfg, R, pv, N, I, MAT, ex, A, disc_lat, disc_thk, d_od, zb0, zb1, axle_d, sr, axle, arm_ang, W):
    node = N["caliper"]
    comp = cfg["caliper_components"]
    with pv.part(node):
        ang = R.deg("caliper.angle_deg")
        pad_w, pad_h, pad_t = R.mm("pad.width"), R.mm("pad.height"), R.mm("pad.thickness")
        margin, n_p = R.mm("caliper.pad_margin"), R.count("caliper.pistons")
        bore, p_od, p_len = R.mm("caliper.bore"), R.mm("caliper.piston_od"), R.mm("caliper.piston_len")
        wall, gap, br_t = R.mm("caliper.wall"), R.mm("caliper.bridge_gap"), R.mm("caliper.bridge_t")
        body_len, fing = R.mm("caliper.body_len"), R.mm("caliper.finger_t")
        pin_r, ear_t, bleed = R.mm("caliper.pin_r"), R.mm("caliper.ear_t"), R.mm("caliper.bleeder_d")
        backing = R.mm("caliper.backing_t")
        R.mm("disc.od"), R.mm("disc.thk")
        r_pad = pv.derived("geom.brake.rear.caliper.pad_r", d_od / 2.0 - margin - pad_h / 2.0,
                           [R.key("disc.od"), R.key("pad.height"), R.key("caliper.pad_margin")],
                           "disc OD/2 - pad margin - pad height/2", tol=pv.tol_mm(R.key("caliper.pad_margin")))
    if n_p != 1:
        raise ValueError("rear caliper generator models the single-piston 555A caliper")
    o = 1.0                                                    # RIGHT caliper: piston outboard (+Z)
    Mc = m_mul(m_t(r_pad * math.cos(math.radians(ang)), r_pad * math.sin(math.radians(ang)), disc_lat), m_rz(ang))
    P = RC.floating_caliper(o=o, disc_thk=disc_thk, pad_w=pad_w, pad_h=pad_h, pad_t=pad_t, backing_t=backing, bore=bore,
                            piston_od=p_od, piston_len=p_len, wall=wall, bridge_x0=(d_od / 2.0 - r_pad) + gap, bridge_t=br_t,
                            body_len=body_len, finger_t=fing, pin_r=pin_r, ear_t=ear_t, bleeder_d=bleed,
                            bracket_z=(zb0 - disc_lat, zb1 - disc_lat))
    fr = P.pop("_frame")
    B.empty(node, parent="rig_swingarm", matrix=m_mul(A, Mc), item=I[node], side="R", group="brakes",
            extra={"caliperFrame": "origin = pad centre on the disc mid-plane; X radial, Y tangential, Z lateral",
                   "padRadiusMm": round(r_pad, 3), "boreMm": bore, "pistons": n_p}, **ex(node))
    body_prov = dict(pv.uses.get(node, {}))
    pv.uses[comp["body"]] = dict(body_prov)
    B.part(comp["body"], P["body"], parent=node, material=MAT["caliper"], item=None, side="R", group="brakes",
           extra={"partOf": node})
    roles = (("pads", "pads", "pads", "detail", "full"), ("pad_spring", "pad_spring", "spring", "detail", "simplified"),
             ("seals", "seals", "seal", "internal", "hidden"), ("bleeder", "bleeder", "bleeder", "detail", "simplified"),
             ("bleeder_cap", "bleeder_cap", "boot", "detail", "simplified"), ("cover", "cover", "boot", "detail", "simplified"),
             ("slide_bolt", "slide_bolt", "pin", "detail", "simplified"), ("slide_pin", "slide_pin", "pin", "detail", "simplified"),
             ("boot_bolt", "boot_bolt", "boot", "detail", "simplified"), ("boot_pin", "boot_pin", "boot", "detail", "simplified"))
    for role, key, mat, lod, mod in roles:
        nd = comp[role]
        pv.uses[nd] = dict(body_prov)
        B.part(nd, P[key], parent=node, material=MAT[mat], item=I.get(nd), side="R", lod=lod, modelled=mod, group="brakes",
               **ex(nd))
    for k, shp in enumerate(P["hanger_pins"]):
        nd = f"{comp['hanger_prefix']}{k + 1}"
        pv.uses[nd] = dict(body_prov)
        B.part(nd, shp, parent=node, material=MAT["pin"], item=comp["hanger_item"], side="R", lod="detail",
               modelled="simplified", group="brakes", **ex(comp["hanger_prefix"] + "1"))
    # piston set (Suzuki sells the piston as a set) -> empty + the piston
    ps = comp["piston_set"]
    p_prov = {k: v for k, v in body_prov.items() if "piston" in k or "bore" in k}
    pv.uses[ps] = dict(p_prov)
    B.empty(ps, parent=node, item=I.get(ps), group="brakes", side="R", lod="detail", **ex(ps))
    pv.uses[comp["piston"]] = dict(p_prov)
    B.part(comp["piston"], P["piston"], parent=ps, material=MAT["piston"], item=None, side="R", lod="detail", group="brakes",
           extra={"memberOf": I.get(ps)})
    # bracket on the axle (app frame about the axle, parented to the swingarm rig)
    bnode = comp["bracket"]
    with pv.part(bnode):
        ring_ro, arm_w = R.mm("bracket.ring_r"), R.mm("bracket.arm_w")
        st_ang, st_len = R.deg("bracket.stop_angle_deg"), R.mm("bracket.stop_len")
        R.mm("bracket.t"), R.mm("hub.seal_rh.id"), R.mm("caliper.pin_r"), R.deg("caliper.angle_deg")
    xe, ye = fr["ear"]
    pins = [tuple(m_apply(Mc, (xe, sy * ye, 0))[:2]) for sy in (-1, 1)]
    ways = [tuple(m_apply(Mc, (fr["x_lo"] - 9.0, sy * ye, 0))[:2]) for sy in (-1, 1)]
    brk, binfo = RC.axle_bracket(ring_ri=sr["d"] / 2.0 + 0.1, ring_ro=ring_ro, z0=zb0, z1=zb1, pins=pins, waypoints=ways,
                                 pin_boss_r=pin_r + 4.5, pin_r=pin_r, arm_w=arm_w, stop_ang_deg=st_ang, stop_len=st_len,
                                 stop_slot_w=10.0)
    # where the bracket runs beside the swingarm arm (below the arm top line) its outer face is held inboard of the
    # arm's inner face, which tapers from 97.6 mm at the axle to 94.3 at x 90 in the swingarm_shock GLB (vs
    # swingarm.inner_lat 98, the shared nominal; FR3 2026-12-17): z <= z0 + slope * x (cfg bracket_arm_inner_z,
    # 0.3 mm clearance included).  The pin bosses above the arm top keep the full thickness.
    cut = cfg.get("bracket_arm_inner_z")
    cut_z = None
    if cut is not None:
        cz0, cslope = cut
        with pv.part(bnode):
            bh_ = R.mm("swingarm.beam_height")
            x_back = R.mm("geom.swingarm.end.behind_axle")
        ta = math.tan(math.radians(arm_ang))
        y_top = lambda x: x * ta + (bh_ / 2.0) / math.cos(math.radians(arm_ang)) + 5.0     # noqa: E731 (arm end piece +4)
        x0c, x1c = -x_back - 5.0, 400.0
        prof = bd.Polyline((x0c, -200.0), (x1c, -200.0), (x1c, y_top(x1c)), (x0c, y_top(x0c)), close=True)
        prism = bd.extrude(bd.make_face(prof).moved(bd.Location((0, 0, cz0 - 30.0))), amount=zb1 - cz0 + 40.0)
        zc = lambda x: cz0 + cslope * x     # noqa: E731
        wedge_f = bd.make_face(bd.Polyline((x0c, 0.0, zc(x0c)), (x1c, 0.0, zc(x1c)), (x1c, 0.0, zb1 + 20.0),
                                           (x0c, 0.0, zb1 + 20.0), close=True))
        wedge = bd.extrude(wedge_f, amount=600.0, both=True)
        brk = brk - (prism & wedge)
        cut_z = lambda x: cz0 + cslope * x     # noqa: E731
        pv.uses[bnode]["geom.brake.rear.bracket.arm_inner_z"] = {
            "key": "geom.brake.rear.bracket.arm_inner_z", "tag": "estimated", "tol": 0.5, "unit": "mm",
            "v": [cz0, cslope],
            "src": "swingarm arm inner face (z = 97.6 - 0.0375 x mm, axle frame) measured on the swingarm_shock GLB, "
                   "- 0.3 clearance; the caliper bracket is thinned to it below the arm top line"}
    B.part(bnode, brk, parent="rig_swingarm", matrix=A, material=MAT["caliper_bracket"], item=I[bnode], side="R",
           group="brakes", modelled="simplified", **ex(bnode))
    rnode = comp["retainer"]
    pv.uses[rnode] = dict(pv.uses[bnode])
    mid = ((pins[0][0] + ways[0][0]) / 2.0, (pins[0][1] + ways[0][1]) / 2.0)
    wdir = math.degrees(math.atan2(pins[0][1] - ways[0][1], pins[0][0] - ways[0][0]))
    edge = (mid[0] + math.cos(math.radians(wdir - 90)) * (pin_r + 4.5), mid[1] + math.sin(math.radians(wdir - 90)) * (pin_r + 4.5))
    B.part(rnode, RC.bracket_retainer(at=edge, ang_deg=wdir - 90, z0=zb0, z1=zb1 if cut_z is None else min(zb1, cut_z(edge[0]))),
           parent="rig_swingarm", matrix=A,
           material=MAT["spring"], item=I[rnode], side="R", lod="detail", modelled="simplified", group="brakes", **ex(rnode))
    # inlet union + washers (hose banjo eye between them: part of the runtime hose)
    W["caliper"] = {"pins_axle_frame": pins, "stop_tip": binfo["stop_tip"], "pad_r": r_pad, "angle": ang}
    # clearance of the housing above the swingarm arm top (FR3 pre-check; the arm itself is the swingarm package's)
    try:
        with pv.part(node):
            bh = R.mm("swingarm.beam_height")
        pts = []
        for v in P["body"].vertices():
            p = m_apply(Mc, (v.X, v.Y, v.Z))
            if p[2] >= W["swingarm_inner"][1] - 0.01:
                pts.append(p)
        top = lambda x: x * math.tan(math.radians(arm_ang)) + (bh / 2.0) / math.cos(math.radians(arm_ang))   # noqa: E731
        clr = min(p[1] - top(p[0]) for p in pts) if pts else None
        B.checks["caliper_over_swingarm_mm"] = {"clearance": None if clr is None else round(clr, 2),
                                                "note": "min (housing vertex y - arm top line) over housing points outboard of "
                                                        "the arm inner face; arm = straight beam axle->pivot, height "
                                                        "swingarm.beam_height (estimated)"}
    except Exception as e:                                       # noqa: BLE001
        B.checks["caliper_over_swingarm_mm"] = {"error": str(e)}
    return {"matrix_axle": Mc, "inlet": fr["inlet"], "z_out": fr["z_out"], "pins": pins}


def _master_cylinder(B, cfg, R, pv, N, I, MAT, ex, cal, axle, pivot, arm_ang, W):
    comp = cfg["mc_components"]
    node = comp["mc"]
    with pv.part(node):
        top, bot, clev = R.mm("mc.top"), R.mm("mc.bottom"), R.mm("mc.clevis")
        body_d, flange_w = R.mm("mc.body_d"), R.mm("mc.flange_w")
        s_pitch, s_top, s_off = R.mm("mc.screw_pitch"), R.mm("mc.screw_from_top"), R.mm("mc.screw_off")
        bore = R.mm("master_cyl.bore")
    yv = [top[0] - bot[0], top[1] - bot[1]]
    L = math.hypot(*yv)
    Y = (yv[0] / L, yv[1] / L, 0.0)
    X = (Y[1], -Y[0], 0.0)                 # Y x Z with Z = (0, 0, 1)
    Mmc = [[X[0], Y[0], 0.0, top[0]], [X[1], Y[1], 0.0, top[1]], [0.0, 0.0, 1.0, top[2]], [0, 0, 0, 1.0]]
    boot_len = 14.0
    body_len = L - boot_len
    cl = (clev[0] - top[0], clev[1] - top[1])
    y_clev = cl[0] * Y[0] + cl[1] * Y[1]               # along the axis (negative)
    rod_len = -y_clev - body_len
    P, fr = RC.pedal_master_cylinder(body_d=body_d, bore=bore, body_len=body_len, rod_len=rod_len,
                                     screw_y=[-s_top, -s_top - s_pitch], screw_x=s_off, flange_t=8.0, boot_len=boot_len)
    B.empty(node, parent="root", matrix=Mmc, item=I[node], side="R", group="brakes",
            extra={"mcFrame": "origin at the outlet face on the body axis; +Y toward the outlet, +Z lateral",
                   "boreMm": bore, "appMm": top}, **ex(node))
    body_prov = dict(pv.uses.get(node, {}))
    pv.uses[comp["body"]] = dict(body_prov)
    B.part(comp["body"], P["body"], parent=node, material=MAT["mc"], item=None, side="R", group="brakes", extra={"partOf": node})
    for role, mat, lod, mod in (("piston", "piston", "internal", "hidden"), ("boot", "boot", "detail", "simplified"),
                                ("push_rod", "pin", "detail", "simplified"), ("yoke", "pin", "detail", "simplified"),
                                ("connector", "mc_inner", "detail", "simplified"), ("o_ring", "boot", "internal", "hidden"),
                                ("circlip", "spring", "detail", "simplified")):
        nd = comp[role]
        pv.uses[nd] = dict(body_prov)
        B.part(nd, P[role], parent=node, material=MAT[mat], item=I[nd], side="R", lod=lod, modelled=mod, group="brakes", **ex(nd))
    for k, shp in enumerate(P["nuts"]):
        nd = f"{comp['nut_prefix']}{k + 1}"
        pv.uses[nd] = dict(body_prov)
        B.part(nd, shp, parent=node, material=MAT["bolt"], item=comp["nut_item"], side="R", lod="detail", modelled="simplified",
               group="hardware", **ex(comp["nut_prefix"] + "1"))
    # mounting screws (std, instanced): heads on the outboard face of the ear, shanks inboard into the frame bracket
    tpl, spec, res = B.std(comp["screws_item"])
    B.std_prov(comp["screws"], comp["screws_item"], spec, res)
    r = fr["r"]
    B.instances(comp["screws"], tpl, [f"{comp['screw_prefix']}{k + 1}" for k in range(2)],
                [m_t(s_off, y, -r + 8.0) for y in (-s_top, -s_top - s_pitch)], parent=node, material=MAT["bolt"],
                item=comp["screws_item"], side="R", **ex(comp["screws"]))
    # yoke pin (8x20, catalogue name) + washer + cotter pin, along Z through the yoke
    pit = B.items[comp["pin_item"]][1]
    pd, pL = 8.0, 20.0
    m = re.search(r"\((\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)\)", pit["oemName"])
    if m:
        pd, pL = float(m.group(1)), float(m.group(2))
    nd = comp["pin"]
    pv.uses[nd] = {f"name:{comp['pin_item']}": {"key": f"name:{comp['pin_item']}", "tag": "oem-manual", "v": [pd, pL],
                                                "src": f"catalogue name {pit['oemName']!r} (d x L)"}}
    yp = fr["pin"][1]
    pin = WH.cyl_z(pd / 2.0, -pL / 2.0 - 1.5, pL / 2.0 - 1.5, 0.0, yp) + WH.cyl_z(pd / 2.0 + 2.0, -pL / 2.0 - 3.5, -pL / 2.0 - 1.5, 0.0, yp)
    pin = pin - WH.cyl_between((-pd, yp, pL / 2.0 - 4.0), (pd, yp, pL / 2.0 - 4.0), 1.1)
    B.part(nd, pin, parent=node, material=MAT["pin"], item=comp["pin_item"], side="R", lod="detail", group="hardware", **ex(nd))
    wtpl, wspec, wres = B.std(comp["washer_item"])
    B.std_prov(comp["washer"], comp["washer_item"], wspec, wres)
    B.instances(comp["washer"], wtpl, [comp["washer"]], [m_t(0, yp, 10.0)], parent=node, material=MAT["washer_steel"],
                item=comp["washer_item"], side="R", **ex(comp["washer"]))
    nd = comp["cotter"]
    ov = cfg.get("std_override", {}).get(comp["cotter_item"], {})
    cd, cL = ov["spec"]["d"], ov["spec"]["L"]
    pv.uses[nd] = {f"stdSpec:{comp['cotter_item']}": {"key": f"stdSpec:{comp['cotter_item']}", "tag": ov.get("tag", "estimated"),
                                                      "tol": ov.get("tol", 0.5), "src": ov["why"], "v": [cd, cL]}}
    cot = WH.cyl_between((-cL / 2.0, yp, pL / 2.0 - 4.0), (cL / 2.0, yp, pL / 2.0 - 4.0), cd / 2.0 * 0.95) + \
        bd.Pos(-cL / 2.0 - 2.0, yp, pL / 2.0 - 4.0) * bd.Rot(90, 0, 0) * bd.Torus(2.0, cd / 2.0 * 0.95)
    B.part(nd, cot, parent=node, material=MAT["spring"], item=comp["cotter_item"], side="R", lod="detail",
           modelled="simplified", group="hardware", **ex(nd))
    # banjo union + 2 washers at the outlet (top), union axis along +Y
    uit = B.items[comp["unions_item"]][1]
    mu = re.search(r"\((\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)\)", uit["oemName"])
    ud, up_, uL = (float(x) for x in mu.groups())
    with pv.part(comp["unions"]):
        uh_af, uh_h = R.mm("banjo_head_af"), R.mm("banjo_head_h")
    pv.uses[comp["unions"]][f"name:{comp['unions_item']}"] = {
        "key": f"name:{comp['unions_item']}", "tag": "oem-manual", "v": [ud, up_, uL],
        "src": f"catalogue name {uit['oemName']!r} (d x pitch x L)"}
    utpl = B.template(f"union_banjo_m{ud:g}x{uL:g}".replace(".", "p"), BR.banjo_union(d=ud, L=uL, head_af=uh_af, head_h=uh_h))
    btpl, bspec, bres = B.std(comp["bwashers_item"])
    B.std_prov(comp["bwashers"], comp["bwashers_item"], bspec, bres)
    wt = float(bspec["B"])
    eye_t = 2 * wt + 6.0
    B.instances(comp["unions"], utpl, [f"{comp['union_prefix']}1"], [m_mul(m_t(0, 2 * wt + eye_t, 0), m_rx(-90))], parent=node,
                material=MAT["bolt"], item=comp["unions_item"], side="R", **ex(comp["unions"]),
                extra={"qtyNote": "union 1 of 2 (2 = caliper)"})
    B.instances(comp["bwashers"], btpl, [f"{comp['bwasher_prefix']}1", f"{comp['bwasher_prefix']}2"],
                [m_rx(-90), m_mul(m_t(0, wt + eye_t, 0), m_rx(-90))], parent=node, material=MAT["washer"],
                item=comp["bwashers_item"], side="R", **ex(comp["bwashers"]), extra={"qtyNote": "washers 1-2 of 4 (3-4 = caliper)"})
    ix, iy, iz = cal["inlet"]
    B.instances(comp["unions"] + "_caliper", utpl, [f"{comp['union_prefix']}2"], [m_t(ix, iy, iz + 2 * wt + eye_t)],
                parent=N["caliper"], material=MAT["bolt"], item=comp["unions_item"], side="R", prov_from=comp["unions"],
                **ex(comp["unions"] + "_caliper"), extra={"qtyNote": "union 2 of 2"})
    B.instances(comp["bwashers"] + "_caliper", btpl, [f"{comp['bwasher_prefix']}3", f"{comp['bwasher_prefix']}4"],
                [m_t(ix, iy, iz), m_t(ix, iy, iz + wt + eye_t)], parent=N["caliper"], material=MAT["washer"],
                item=comp["bwashers_item"], side="R", prov_from=comp["bwashers"], **ex(comp["bwashers"] + "_caliper"),
                extra={"qtyNote": "washers 3-4 of 4"})
    # reservoir (frame), cap, plate, diaphragm, guard, bolt
    rnode = comp["reservoir"]
    with pv.part(rnode):
        rc, rd, rh = R.mm("reservoir.centre"), R.mm("reservoir.d"), R.mm("reservoir.h")
    RP, rfr = RC.reservoir(d=rd, h=rh)
    Mr = m_t(*rc)
    B.empty(rnode, parent="root", matrix=Mr, item=I[rnode], side="R", group="brakes", **ex(rnode))
    rprov = dict(pv.uses[rnode])
    pv.uses[comp["reservoir_body"]] = dict(rprov)
    B.part(comp["reservoir_body"], RP["body"], parent=rnode, material=MAT["reservoir"], item=None, side="R", group="brakes",
           extra={"partOf": rnode})
    for role, mat, lod, mod in (("reservoir_cap", "mc", "exterior", "simplified"), ("reservoir_plate", "mc_inner", "internal", "hidden"),
                                ("reservoir_diaphragm", "boot", "internal", "hidden"), ("reservoir_guard", "bracket_steel", "detail", "simplified")):
        nd = comp[role]
        pv.uses[nd] = dict(rprov)
        key = role.split("_", 1)[1]
        B.part(nd, RP[key], parent=rnode, material=MAT[mat], item=I[nd], side="R", lod=lod, modelled=mod, group="brakes", **ex(nd))
    rbt, rbs, rbr = _std_est(B, pv, comp["reservoir_bolt"], comp["reservoir_bolt_item"])
    bx, by, bz = rfr["bolt"]
    B.instances(comp["reservoir_bolt"], rbt, [comp["reservoir_bolt"]], [m_t(bx, by, bz)], parent=rnode, material=MAT["bolt"],
                item=comp["reservoir_bolt_item"], side="R", **ex(comp["reservoir_bolt"]))
    # hose clips: reservoir nozzle + MC connector
    with pv.part(comp["clips"]):
        R.mm("reservoir.d"), R.mm("reservoir.h"), R.mm("mc.body_d")
    cit = B.items[comp["clips_item"]][1]
    mc_ = re.search(r"ID:\s*(\d+(?:\.\d+)?)", cit["oemName"])
    clip_id = float(mc_.group(1)) if mc_ else 12.0
    pv.uses[comp["clips"]][f"name:{comp['clips_item']}"] = {
        "key": f"name:{comp['clips_item']}", "tag": "oem-manual", "v": clip_id,
        "src": f"catalogue name {cit['oemName']!r} (clip ID)"}
    ctpl = B.template("hose_clip_rear_" + cfg["bike"], RC.hose_clip(d=clip_id))
    nx, ny, nz = rfr["nozzle"]
    cx, cy, cz = fr["inlet_top"]
    c_world_res = m_mul(Mr, m_t(nx, ny + 5.0, nz))
    c_world_mc = m_mul(Mmc, m_t(cx, cy - 5.0, cz))
    B.instances(comp["clips"], ctpl, [f"{comp['clip_prefix']}1", f"{comp['clip_prefix']}2"], [c_world_res, c_world_mc],
                parent="root", material=MAT["spring"], item=comp["clips_item"], side="R", **ex(comp["clips"]))
    # hose guides on the right swingarm arm top (rig_swingarm frame)
    with pv.part(comp["guides"]):
        gx = R.mm("hose_guide.x")
        bh = R.mm("swingarm.beam_height")
        sa_in, arm_w = R.mm("swingarm.inner_lat"), R.mm("swingarm.arm_w")
    a = math.radians(arm_ang)
    gmats = []
    for x in gx:
        ytop = axle[1] + x * math.tan(a) + (bh / 2.0) / math.cos(a)
        gmats.append(m_mul(m_t(x - pivot[0], ytop - pivot[1], sa_in + arm_w / 2.0 - pivot[2]), m_rz(arm_ang)))
    gtpl = B.template("hose_guide_rear_" + cfg["bike"], RC.hose_guide(hole_d=9.0, loop_off=float(cfg.get("hose_guide_loop_off", 0.0))))
    B.instances(comp["guides"], gtpl, [f"{comp['guide_prefix']}{k + 1}" for k in range(len(gx))], gmats, parent="rig_swingarm",
                material=MAT["bracket_steel"], item=comp["guides_item"], side="R", **ex(comp["guides"]))
    stpl, sspec, sres = _std_est(B, pv, comp["guide_screws"], comp["guide_screws_item"])
    smats = [m_mul(m_mul(g, m_t(0, 2.0, 0)), m_rx(-90)) for g in gmats]
    B.instances(comp["guide_screws"], stpl, [f"{comp['guide_screw_prefix']}{k + 1}" for k in range(len(gx))], smats,
                parent="rig_swingarm", material=MAT["bolt"], item=comp["guide_screws_item"], side="R", **ex(comp["guide_screws"]))
    W["mc"] = {"top": top, "bottom": bot, "clevis": clev, "body_len": body_len, "rod_len": rod_len,
               "reservoir": rc, "guides_x": gx}
    return {"matrix": Mmc, "reservoir": Mr}
