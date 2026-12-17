"""XR650R front wheel + disc + caliper (CAD step) - the same generators as the DR650SE, other params.

    .asset-venv/bin/python -I tools/asset-pipeline/cad/xr650r/front_wheel.py [out_dir]

Catalogue: Honda AU 2004 fiche F-10 FRONT WHEEL and F-9-1 FRONT BRAKE CALIPER.
Errata E1/E2 (lead decision): front disc and caliper on the LEFT (-Z).
What differs from the DR650SE, and why:
  * hub-to-rim: the SM (p.1-10) gives the value 20.3 mm only (oem-manual).  Measuring it from the
    LEFT (disc-side) end surface of the hub to the side of the rim is an ASSUMPTION (Honda's wheel-
    truing figure, chapter 13, is not in the research; review 2026-12-16); the disc mid-plane is DERIVED from it (geom.brake.front.disc.lat), which overrides
    the estimated brake.front.disc.z (-62 +-15; conflict listed in params/xr650r/_geom_front_wheel.json);
  * disc PCD and ID are estimated (+-15 / +-20) and stay visible in the node extras (prov);
  * Honda sells the pistons singly (PISTON qty 2): no piston-set node;
  * F-10 extras: black hub cover (clamped under the disc bolts if its OD reaches the bolt PCD,
    else seated on the hub end inside the disc bore - both EST), speedometer gearbox retainer, rim lock
    (bead stopper + nut + spring washer), valve cap, wheel sub-assembly parent.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                         # tools/asset-pipeline/cad
import build123d as bd                                             # noqa: E402

from lib import std_parts as SP                                    # noqa: E402
from lib import wheel as WH                                        # noqa: E402
from lib.front_wheel_build import REPO, build, m_ident, m_mul, m_t, m_rx  # noqa: E402

F, C = "a_f10_front_wheel__r", "a_f9_1_front_brake_caliper__r"


def bearing(pv):
    return {k: float(pv.field("wheel.front.bearing", k)) for k in ("d", "D", "B")}


def seal(key):
    return lambda pv: {k: float(pv.field(key, k)) for k in ("d", "D", "B")}


def axle_d(pv):
    d = float(pv.field("wheel.front.bearing", "d"))
    return pv.derived("geom.front_wheel.axle.dia", d, ["wheel.front.bearing"],
                      "axle body = 6003 bearing bore (no axle diameter in the sources; slip fit)")


def disc_lat(pv, R):
    """Disc mid-plane from the OEM hub-to-rim distance (SM p.1-10: 20.3; measured from the LEFT hub end
    surface to the rim side - side ASSUMED, not printed on p.1-10)."""
    rim_w, ft = pv.mm("wheel.front.rim.width"), pv.mm("geom.front_wheel.rim.flange_t")
    h2r, thk = pv.mm("wheel.front.hub_to_rim_offset"), pv.mm("brake.front.disc.thk")
    v = -(rim_w / 2.0 + ft) - h2r - thk / 2.0
    tol = math.sqrt((pv.tol_mm("wheel.front.rim.width") / 2.0) ** 2 + pv.tol_mm("geom.front_wheel.rim.flange_t") ** 2
                    + pv.tol_mm("wheel.front.hub_to_rim_offset") ** 2)
    return pv.derived("geom.brake.front.disc.lat", round(v, 3),
                      ["wheel.front.rim.width", "geom.front_wheel.rim.flange_t", "wheel.front.hub_to_rim_offset",
                       "brake.front.disc.thk"],
                      "-(rim width/2 + rim flange t) - hub-to-rim (SM 20.3) - disc thk/2 (disc on the hub's left face)",
                      tol=round(tol, 2))


def disc_bolt_hole(pv, R):
    pv.text("brake.front.disc.bolt_size")
    return pv.derived("geom.brake.front.disc.bolt_hole", 6.6, ["brake.front.disc.bolt_size"],
                      "clearance hole for the M6 disc bolt (ISO 273 medium series: 6.6)")


def m_axes(origin, zdir, xdir):
    """Matrix whose local Z = zdir and X = xdir (unit, orthogonal), at origin (app frame, mm)."""
    z = zdir
    x = xdir
    y = (z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0])
    return [[x[0], y[0], z[0], origin[0]], [x[1], y[1], z[1], origin[1]], [x[2], y[2], z[2], origin[2]], [0, 0, 0, 1.0]]


def extras(B, R, pv, N, I, MAT, ex, W):
    """F-10 parts the DR650SE does not have."""
    # ---- hub cover (ref 5, black): lobed plate clamped between the disc and the disc-bolt heads
    nd = "hub_cover_front"
    with pv.part(nd):
        od, t, lobes = R.mm("hub_cover.od"), R.mm("hub_cover.t"), R.count("hub_cover.lobes")
        R.mm("disc.lat"), R.mm("disc.thk"), R.mm("disc.bolt_pcd"), R.count("disc.bolts")
    pts = []
    for k in range(2 * lobes):
        a = math.pi * k / lobes
        r = od / 2.0 if k % 2 == 0 else od / 2.0 * 0.72
        pts.append((r * math.cos(a), r * math.sin(a)))
    z_out = W["disc_lat"] - W["disc_thk"] / 2.0
    clamped = W.get("disc_bolt_stack", 0.0) > 0.0
    if clamped:
        # plate reaches the bolt circle: clamped between the disc outer face and the bolt heads
        z_face = z_out
        note = "clamped under the disc-bolt heads (cover OD reaches the bolt PCD)"
    else:
        # cover OD (EST 92 +-10) < bolt PCD (EST 116 +-15): it cannot be held by the disc bolts.  Seat it
        # on the hub's left end face inside the disc bore (needs OD < disc ID, EST 100 +-20) instead of
        # leaving it floating outboard of the disc (review 2026-12-16).  Assumption, not a source.
        with pv.part(nd):
            d_id = R.mm("disc.id")
        if od >= d_id:
            raise RuntimeError(f"hub cover OD {od} reaches neither the disc-bolt PCD {W['disc_pcd']} nor fits the "
                               f"disc bore {d_id}: params inconsistent")
        z_face = W["hub_end_l"]
        note = ("seated on the hub left end face inside the disc bore: cover OD < disc-bolt PCD, so the disc "
                "bolts cannot clamp it (both EST; review 2026-12-16)")
    plate = bd.extrude(bd.Polygon(*pts, align=None), amount=t)
    plate = bd.Pos(0, 0, z_face - t) * plate
    plate = plate - WH.cyl_z(W["collar_l_od"] / 2.0 + 1.0, z_face - t - 1, z_face + 1)
    for k in range(W["disc_bolts"]):
        if not clamped:
            break
        a = math.radians(W["disc_phase"] + 360.0 * k / W["disc_bolts"])
        plate = plate - WH.cyl_z(W["disc_bolt_d"] / 2.0 + 0.3, z_face - t - 1, z_face + 1,
                                 W["disc_pcd"] / 2 * math.cos(a), W["disc_pcd"] / 2 * math.sin(a))
    B.part(nd, plate, parent="rig_front_wheel", material=MAT["hub_cover"], item=F + "5", side="L", group="wheels",
           modelled="simplified", extra={"note": note}, **ex(nd))
    # ---- speedometer gearbox retainer (ref 9): ring in the right hub end inside the 40x50x5 dust seal
    nd = "speedo_retainer_front"
    with pv.part(nd):
        rid = R.mm("retainer.id")
        sd = float(pv.field("wheel.front.dust_seal_1", "d"))
        R.mm("bearing.outer_lat"), R.mm("hub.end_r_from_bearing")
    ring = WH.tube_z(rid / 2.0, sd / 2.0, W["brg_r_out"], W["hub_end_r"] + 1.0)
    B.part(nd, ring, parent="rig_front_wheel", material=MAT["collar"], item=F + "9", side="R", lod="internal",
           modelled="simplified", group="wheels", **ex(nd))
    # ---- rim lock (ref 14 bead stopper, ref 23 nut, ref 24 spring washer)
    nd = "rim_lock_front"
    with pv.part(nd):
        ang, wid, h = R.deg("rim_lock.angle_deg"), R.mm("rim_lock.width"), R.mm("rim_lock.h")
        R.mm("rim.width"), R.mm("rim.well_depth"), R.mm("rim.bead_seat_dia"), R.mm("rim.depth")
    nspec = SP.parse_std_spec(B.items[F + "23"][1]["oemName"], B.items[F + "23"][1]["partNo"], "honda")
    stem_d = float(nspec["d"])
    u = (math.cos(math.radians(ang)), math.sin(math.radians(ang)), 0.0)
    r_w = W["bead_r"] - W["well_depth"]
    shoe = bd.Pos(r_w + h / 2.0, 0, 0) * bd.Box(h, wid, W["rim_w"] - 4.0)
    stem = WH.cyl_between((r_w, 0, 0), (W["r_in"] - 14.0, 0, 0), stem_d / 2.0)
    lock = bd.Rot(0, 0, ang) * (shoe + stem)
    B.part(nd, lock, parent="rig_front_wheel", material=MAT["rim_lock"], item=F + "14", group="wheels",
           modelled="simplified", extra={"note": "shoe + M8 stem; stem diameter from the nut (ref 23) size"}, **ex(nd))
    for it, nd, z0 in ((F + "24", "rim_lock_washer_front", 0.0), (F + "23", "rim_lock_nut_front", None)):
        tpl, spec, res = B.std(it)
        B.std_prov(nd, it, spec, res)
        if z0 is None:
            wspec = B.std(F + "24")[1]
            z0 = float(SP.resolve(wspec)["dims"].get("h", 2.0))
        o = (u[0] * (W["r_in"] - z0), u[1] * (W["r_in"] - z0), 0.0)
        M = m_axes(o, (-u[0], -u[1], 0.0), (0.0, 0.0, 1.0))
        B.part(nd, SP.make(spec), parent="rig_front_wheel", matrix=M, material=MAT["bolt"], item=it, lod="detail",
               group="hardware", **ex("rim_lock_front"))
    # ---- valve cap (ref 2) on the tube's valve stem
    nd = "valve_cap_front"
    with pv.part(nd):
        cd, cl = R.mm("valve_cap.d"), R.mm("valve_cap.len")
        R.deg("rim.valve_angle_deg")
    va = math.radians(W["valve"]["angle"])
    r_tip = W["valve"]["r_tip"]
    cap = WH.cyl_between((math.cos(va) * (r_tip + cl - 2.0), math.sin(va) * (r_tip + cl - 2.0), 0),
                         (math.cos(va) * (r_tip - 2.0), math.sin(va) * (r_tip - 2.0), 0), cd / 2.0)
    B.part(nd, cap, parent="rig_front_wheel", material=MAT["valve_cap"], item=F + "2", lod="detail", group="wheels",
           modelled="simplified", **ex(nd))


NODES = {
    "wheel_assy": "wheel_assy_front", "hub": "hub_front", "hub_collar": "hub_collar_front",
    "bearing_l": "hub_bearing_front_l", "bearing_r": "hub_bearing_front_r", "seal_l": "hub_seal_front_l",
    "seal_r": "hub_seal_front_r", "axle": "axle_front", "collar_l": "axle_collar_front_l", "speedo": "speedo_drive",
    "disc": "disc_front", "disc_bolts": "disc_bolts_front", "disc_bolt_prefix": "disc_bolt_front_",
    "tyre": "tyre_front", "tube": "tube_front", "rim_band": "rim_flap_front", "rim": "rim_front",
    "spokes": "spokes_front", "spoke_prefix": "spoke_front_", "caliper": "caliper_front",
}
CAL = {
    "body": "caliper_housing_front", "piston_set": None, "piston_prefix": "caliper_piston_front_", "piston_item": C + "5",
    "seals": "caliper_seals_front", "pad_spring": "caliper_pad_spring_front", "boot_a": None,
    "slide_pin_a": "caliper_pin_front_a", "boot_b": "caliper_boot_front_b", "slide_pin_b": "caliper_pin_front_b",
    "hanger_pin": "caliper_hanger_pin_front", "pin_plug": "caliper_pin_plug_front",
    "bracket": "caliper_bracket_front", "bleeder": "caliper_bleeder_front",
    "bleeder_cap": "caliper_bleeder_cap_front", "pads": "brake_pads_front",
    "bolts": "caliper_bolts_front", "bolt_items": [C + "16", C + "17"],
    "bolt_nodes": ["caliper_bolt_front_1", "caliper_bolt_front_2"],
}
ITEMS = {
    "spokes_front": F + "1", "axle_front": F + "3", "axle_collar_front_l": F + "4", "hub_collar_front": F + "6",
    "hub_front": F + "7", "wheel_assy_front": F + "8", "rim_front": F + "10", "tyre_front": F + "11",
    "tube_front": F + "12", "rim_flap_front": F + "13", "speedo_drive": F + "15", "disc_front": F + "17",
    "disc_bolts_front": F + "18", "hub_bearing_front_l": F + "19", "hub_bearing_front_r": F + "19",
    "hub_seal_front_r": F + "20_91258_410_013", "hub_seal_front_l": F + "21",
    "caliper_front": C + "13", "caliper_seals_front": C + "1", "brake_pads_front": C + "2",
    "caliper_bleeder_front": C + "3", "caliper_bleeder_cap_front": C + "4", "caliper_pad_spring_front": C + "6",
    "caliper_bracket_front": C + "7", "caliper_pin_front_a": C + "9", "caliper_pin_front_b": C + "10",
    "caliper_boot_front_b": C + "12", "caliper_pin_plug_front": C + "14", "caliper_hanger_pin_front": C + "15",
}
NOT_MODELLED = {
    F + "16": "internal to the speedometer gearbox (BOX ASSY ref 15 is modelled as an envelope); no dimensions in the sources",
    F + "22": "speedometer-cable retaining screw: the cable is a runtime part and the screw position is not in the sources",
    F + "25": "internal to the speedometer gearbox (BOX ASSY ref 15 is modelled as an envelope); no dimensions in the sources",
    C + "8": "pad retainer clip inside the caliper bracket: no dimensions in the sources (caliper modelled as an envelope)",
    C + "11": "slide-pin bush inside the caliper bracket bore: hidden, no dimensions in the sources",
}
ALIASES = {F + "20_91258_410_013_2": F + "20_91258_410_013"}
MATERIALS = {
    "hub": "castAlu", "rim": "aluminum", "rim_band": "rubber", "spokes": "steel", "bearing": "steel",
    "seal": "rubber", "collar": "aluminum", "axle": "steel", "speedo": "blackCastAlu", "disc": "discSteel",
    "bolt": "zincBolt", "tyre": "tire", "tube": "rubber", "caliper": "castAlu", "caliper_bracket": "castAlu",
    "pads": "frictionPlate", "spring": "stainless", "pin": "steel", "boot": "rubber", "bleeder": "steel",
    "piston": "stainless", "hub_cover": "blackSteel", "rim_lock": "darkSteel", "valve_cap": "blackPlastic",
}
EXPLODE = {
    "tyre_front": ((0.0, 0.0, 0.42), 0.0), "tube_front": ((0.0, 0.0, 0.30), 0.1),
    "rim_flap_front": ((0.0, 0.0, 0.20), 0.15), "axle_front": ((0.0, 0.0, 0.55), 0.0),
    "speedo_drive": ((0.0, 0.0, 0.24), 0.1), "speedo_retainer_front": ((0.0, 0.0, 0.17), 0.25),
    "axle_collar_front_l": ((0.0, 0.0, -0.30), 0.1), "hub_seal_front_l": ((0.0, 0.0, -0.17), 0.3),
    "hub_seal_front_r": ((0.0, 0.0, 0.20), 0.3), "hub_bearing_front_l": ((0.0, 0.0, -0.12), 0.35),
    "hub_bearing_front_r": ((0.0, 0.0, 0.14), 0.35), "hub_collar_front": ((0.0, 0.10, 0.0), 0.4),
    "disc_front": ((0.0, 0.0, -0.22), 0.2), "hub_cover_front": ((0.0, 0.0, -0.28), 0.15),
    "disc_bolts_front": ((0.0, 0.0, -0.36), 0.1), "rim_lock_front": ((0.0, 0.12, 0.0), 0.2),
    "valve_cap_front": ((0.0, -0.08, 0.0), 0.2),
    "caliper_front": ((-0.06, 0.04, -0.40), 0.0), "caliper_bracket_front": ((0.0, 0.0, -0.10), 0.3),
    "brake_pads_front": ((0.0, 0.0, 0.06), 0.4), "caliper_piston_front_1": ((0.0, 0.0, -0.05), 0.45),
    "caliper_piston_front_2": ((0.0, 0.0, -0.05), 0.45), "caliper_bolts_front": ((0.0, 0.0, -0.16), 0.2),
    "caliper_seals_front": ((0.0, 0.0, -0.08), 0.5),
}

CFG = {
    "bike": "xr650r", "maker": "honda", "assembly": "front_wheel",
    "glb": "public/models/xr650r_front_wheel.glb",
    "roles": {
        "axle": "chassis.axle.front", "steer_origin": "chassis.head.bottom", "steer_axis_dir": "chassis.head.axis_dir",
        "fork.axle_lead": "chassis.axle_lead", "caliper.bore": "brake.front.caliper.piston_bore",
        "disc.lat": disc_lat, "disc.bolt_hole": disc_bolt_hole,
    },
    "bearing": bearing, "seal_l": seal("wheel.front.dust_seal_2"), "seal_r": seal("wheel.front.dust_seal_1"),
    "axle_d": axle_d, "axle_thread_d": lambda pv: pv.mm("wheel.front.axle.thread"),
    "disc_bolt_stack_role": "hub_cover.t", "disc_bolt_stack_od_role": "hub_cover.od",
    "nodes": NODES, "items": ITEMS, "materials": MATERIALS, "explode": EXPLODE,
    "caliper": True, "caliper_components": CAL, "master_cylinder": False,
    "extras_fn": extras, "not_modelled": NOT_MODELLED, "aliases": ALIASES,
}

if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "build", "cad", "xr650r", "front_wheel")
    path, man = build(CFG, out)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} instanced groups, "
          f"{len(man['templates'])} templates, {man['seconds']} s; estimated keys {len(man['estimatedUsed'])}, "
          f"unverified {len(man['unverifiedUsed'])}")
