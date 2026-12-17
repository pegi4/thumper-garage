"""Spoke lacing (pure python): hub and rim hole sets and the spoke that joins each pair.

Frame: APP orientation about the wheel axle (MODELING-PLAN / ARCHITECTURE): X forward, Y up,
Z = rider's right (wheel spin axis), millimetres, origin = axle centre.  Angles are measured in the
wheel plane from +X toward +Y (counter-clockwise seen from the right side).

Standard cross lacing (two flanges, n spokes, n/2 per flange):
  * hub holes per flange every 720/n deg; the right flange is rotated by 360/n against the left,
  * a spoke from hub hole j reaches the rim at  hub angle + s_j * cross * 720/n,  s_j = +1 for even
    j ("leading") and -1 for odd j ("trailing"); heads alternate out/in with the parity,
  * rim holes therefore alternate L, R, L, R ... every 360/n deg and are offset laterally toward
    their flange by `rim_hole_lat` (drilled along the spoke direction).
Spokes of one (side, parity) family are copies of each other rotated by 1440/n deg (2 hub holes),
which is what lets Blender export each family as one EXT_mesh_gpu_instancing node.
"""
from __future__ import annotations

import math


def lace(n, cross, hub_pcd, flange_lat, flange_t, rim_r, rim_hole_lat, phase_deg=0.0):
    """Return a list of spokes.

    n            spoke count (even)
    cross        crossing number (3 = 3-cross)
    hub_pcd      spoke-hole circle diameter of the hub flanges (mm)
    flange_lat   (lat_left, lat_right): flange mid-planes, app z (left negative), mm
    flange_t     flange thickness (mm): heads sit on a flange face, the elbow on the other
    rim_r        radius of the nipple seat (spoke end) at the rim (mm)
    rim_hole_lat lateral offset of the rim holes from the rim centre-plane (mm, >= 0); the rim
                 centre plane is lat = 0 here (pass rim-relative values)
    phase_deg    rotation of the whole pattern (deg)
    """
    if n % 4:
        raise ValueError("spoke count must be a multiple of 4 for two-flange cross lacing")
    per = n // 2
    pitch = 360.0 / per                      # hub hole spacing on one flange
    swing = cross * 720.0 / n                # hub-to-rim angular offset
    out = []
    for si, side in enumerate(("L", "R")):
        lat_f = flange_lat[si]
        outboard = -1.0 if side == "L" else 1.0
        for j in range(per):
            par = j % 2
            th_h = phase_deg + j * pitch + si * 360.0 / n
            s = 1.0 if par == 0 else -1.0
            th_r = th_h + s * swing
            head = "out" if par == 0 else "in"
            # head face: outer face for 'out' heads; the shank leaves from the opposite face
            head_lat = lat_f + outboard * flange_t / 2.0 * (1 if head == "out" else -1)
            elbow_lat = lat_f - outboard * flange_t / 2.0 * (1 if head == "out" else -1)
            r_h = hub_pcd / 2.0
            hub_pt = (r_h * math.cos(math.radians(th_h)), r_h * math.sin(math.radians(th_h)), elbow_lat)
            head_pt = (r_h * math.cos(math.radians(th_h)), r_h * math.sin(math.radians(th_h)), head_lat)
            rim_lat = outboard * rim_hole_lat
            rim_pt = (rim_r * math.cos(math.radians(th_r)), rim_r * math.sin(math.radians(th_r)), rim_lat)
            out.append({
                "index": si * per + j + 1, "side": side, "flangeHole": j, "parity": par, "head": head,
                "family": f"{side.lower()}_{head}", "familyIndex": j // 2,
                "hubAngleDeg": th_h % 360.0, "rimAngleDeg": th_r % 360.0,
                "head_pt": head_pt, "hub_pt": hub_pt, "rim_pt": rim_pt,
                "length": math.dist(hub_pt, rim_pt),
            })
    return out


def family_step_deg(n):
    """Rotation between consecutive members of one family (two hub holes)."""
    return 2 * 360.0 / (n // 2)


def check(spokes, n):
    """Self-check: unique rim holes alternating L/R, one spoke per hub hole."""
    rim = sorted((round(s["rimAngleDeg"], 6) % 360.0, s["side"]) for s in spokes)
    angles = [a for a, _ in rim]
    errs = []
    if len(set(angles)) != n:
        errs.append(f"rim holes not unique: {len(set(angles))} of {n}")
    sides = [sd for _, sd in rim]
    if any(sides[i] == sides[(i + 1) % n] for i in range(n)):
        errs.append("rim holes do not alternate L/R")
    step = 360.0 / n
    gaps = [((angles[(i + 1) % n] - angles[i]) % 360.0) for i in range(n)]
    if max(abs(g - step) for g in gaps) > 1e-6:
        errs.append("rim holes not evenly spaced")
    return errs
