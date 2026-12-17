"""Swingarm generators (build123d): box-section two-arm swingarm with a pivot cross-tube, cast axle
end pieces (axle slot), a cross brace with a linkage-rod bracket, and the chain wear parts that bolt
to the left arm (chain buffer / slider, chain case, chain guide).

Frame: swingarm-local = app orientation (x fwd, y up, z = rider's right) with the origin at the
pivot centre (the rig_swingarm origin at rest).  Every argument is a plain mm number the caller
pulled from a ParamView; the only literals are construction details no check reads (fillet-free
chamfers, 0.3 mm clearances, tab sizes of the chain parts expressed as fractions of their inputs).

ArmFrame gives each arm a local frame: a = along the arm (pivot -> axle), b = up-normal in the
side view, c = a x b (points to the rider's LEFT for a rearward arm).  Parts that follow the arm
(slider, case, guide) are modelled in (a, b, c) and placed with ArmFrame.place().
"""
from __future__ import annotations

import math

import build123d as bd


def _unit(v):
    L = math.sqrt(sum(x * x for x in v))
    return [x / L for x in v]


def _cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


class ArmFrame:
    def __init__(self, p0, p1):
        self.p0, self.p1 = [float(x) for x in p0], [float(x) for x in p1]
        d = [self.p1[i] - self.p0[i] for i in range(3)]
        self.length = math.sqrt(sum(x * x for x in d))
        self.a = _unit(d)
        self.b = _unit(_cross(self.a, [0.0, 0.0, 1.0]))          # up-normal (side view)
        self.c = _cross(self.a, self.b)
        self.plane = bd.Plane(origin=tuple(self.p0), x_dir=tuple(self.a), z_dir=tuple(self.c))

    def pt(self, s, hb=0.0, wc=0.0):
        return [self.p0[i] + s * self.a[i] + hb * self.b[i] + wc * self.c[i] for i in range(3)]

    def place(self, shape):
        return self.plane.location * shape

    def box(self, s0, s1, h, w, hb=0.0, wc=0.0):
        """Box from s0 to s1 along the arm, height h (b), width w (c), centred at (hb, wc)."""
        b = bd.Box(s1 - s0, h, w, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.CENTER))
        return self.place(bd.Pos(s0, hb, wc) * b)


def _cyl_z(r, z0, z1, x=0.0, y=0.0):
    lo, hi = min(z0, z1), max(z0, z1)
    return bd.Solid.make_cylinder(r, hi - lo, bd.Plane(origin=(x, y, lo), z_dir=(0, 0, 1)))


def _tube_z(ri, ro, z0, z1, x=0.0, y=0.0):
    return _cyl_z(ro, z0, z1, x, y) - _cyl_z(ri, z0 - 1, z1 + 1, x, y)


def arm_frames(*, axle, housing_len, arm_w, axle_inner_half):
    """(left, right) ArmFrames from the pivot end to the axle centre line of each arm."""
    out = []
    for sgn in (-1.0, 1.0):
        zp = sgn * (housing_len / 2.0 - arm_w / 2.0)
        za = sgn * (axle_inner_half + arm_w / 2.0)
        out.append(ArmFrame((0.0, 0.0, zp), (axle[0], axle[1], za)))
    return tuple(out)


def body(*, axle, arm_h, arm_w, axle_inner_half, housing_od, housing_len, housing_bore, seal_bore, seal_depth,
         end_front, end_behind, slot_len, axle_d, cm_s, cm_len, cm_h, rod_boss_at, rod_boss_od, rod_boss_bore,
         rod_boss_len):
    """Swingarm main casting/weldment as one solid (aluminium).

    axle          rest axle centre relative to the pivot (x, y) mm
    arm_h/arm_w   box section; axle_inner_half = half clear width between the arms at the axle
    housing_*     pivot cross-tube OD / length / needle-bearing bore; seal_bore/_depth counterbores
    end_front/_behind  cast end piece extent ahead of / behind the axle centre; slot_len = adjuster travel
    cm_s/cm_len/cm_h   cross brace centre along the arm, its length and height
    rod_boss_at   cushion-rod bracket centre (x, y) relative to the pivot; od / bearing bore / length
    """
    fl, fr = arm_frames(axle=axle, housing_len=housing_len, arm_w=arm_w, axle_inner_half=axle_inner_half)
    parts = []
    for f in (fl, fr):
        s_end = f.length                              # axle centre along this arm
        parts.append(f.box(housing_od * 0.25, s_end - end_front + 1.0, arm_h, arm_w))
        # cast end piece: a little taller, rounded behind the axle.  Its width stays arm_w: the inner / outer faces at
        # the axle are the SHARED interface (geom.rear_wheel.swingarm.inner_lat / arm_w) the rear-wheel spacers and the
        # snail cams bear on (a +2 mm wider end piece put them 1 mm into the casting - dr-review 2026-12-17)
        e = f.box(s_end - end_front, s_end + end_behind - arm_h / 2.0, arm_h + 4.0, arm_w)
        cyl = f.place(bd.Pos(s_end + end_behind - arm_h / 2.0, 0, 0) *
                      bd.Cylinder(arm_h / 2.0 + 2.0, arm_w))
        parts.append(e + cyl)
    # pivot cross tube
    tube = _cyl_z(housing_od / 2.0, -housing_len / 2.0, housing_len / 2.0)
    # cross brace between the arms
    sl, sr = fl.pt(cm_s), fr.pt(cm_s)
    a = fl.a
    zl, zr = sl[2] + arm_w * 0.4, sr[2] - arm_w * 0.4
    cm = bd.Box(cm_len, cm_h, zr - zl)
    ang = math.degrees(math.atan2(a[1], a[0]))
    cm = bd.Pos((sl[0] + sr[0]) / 2.0, (sl[1] + sr[1]) / 2.0, (zl + zr) / 2.0) * bd.Rot(0, 0, ang) * cm
    # cushion-rod bracket: boss + web up into the brace
    ex, ey = rod_boss_at
    boss = _cyl_z(rod_boss_od / 2.0, -rod_boss_len / 2.0, rod_boss_len / 2.0, ex, ey)
    cx, cy = (sl[0] + sr[0]) / 2.0, (sl[1] + sr[1]) / 2.0
    nx, ny = -a[1], a[0]                               # up-normal (side view)
    if ny < 0:
        nx, ny = -nx, -ny
    web_pts = [(ex - rod_boss_od * 0.42, ey), (ex + rod_boss_od * 0.42, ey),
               (cx + a[0] * cm_len * 0.45, cy + a[1] * cm_len * 0.45),
               (cx - a[0] * cm_len * 0.45, cy - a[1] * cm_len * 0.45)]
    web_pts = _ccw(web_pts)
    web_w = rod_boss_len - 6.0
    web = bd.extrude(bd.make_face(bd.Polyline(*[(x, y, -web_w / 2.0) for x, y in web_pts], close=True)), amount=web_w)
    out = tube
    for p in parts + [cm, web, boss]:
        out = out + p
    # bores: pivot (bearing seats + seal counterbores), rod boss (bearing seats), axle slots
    out = out - _cyl_z(housing_bore / 2.0, -housing_len, housing_len)
    out = out - _cyl_z(seal_bore / 2.0, -housing_len / 2.0 - 1, -housing_len / 2.0 + seal_depth)
    out = out - _cyl_z(seal_bore / 2.0, housing_len / 2.0 - seal_depth, housing_len / 2.0 + 1)
    out = out - _cyl_z(rod_boss_bore / 2.0, -rod_boss_len, rod_boss_len, ex, ey)
    for f in (fl, fr):
        s_end = f.length
        slot = bd.Box(slot_len, axle_d + 0.6, arm_w * 4, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.CENTER))
        slot = slot + bd.Pos(-slot_len / 2.0, 0, 0) * bd.Cylinder(axle_d / 2.0 + 0.3, arm_w * 4) + \
            bd.Pos(slot_len / 2.0, 0, 0) * bd.Cylinder(axle_d / 2.0 + 0.3, arm_w * 4)
        out = out - f.place(bd.Pos(s_end, 0, 0) * slot)
    return out, (fl, fr)


def _ccw(pts):
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    return sorted(pts, key=lambda p: math.atan2(p[1] - cy, p[0] - cx))


def chain_buffer(f, *, s0, length, arm_h, arm_w, t, outer_sign):
    """U-shaped wear strip around the arm: top + bottom + outer side (outer_sign = +1 if the outer face
    is +c).  Returns the solid in swingarm-local coordinates."""
    top = f.box(s0, s0 + length, t, arm_w + t, hb=arm_h / 2.0 + t / 2.0, wc=outer_sign * t / 2.0)
    bot = f.box(s0 + length * 0.15, s0 + length, t, arm_w + t, hb=-arm_h / 2.0 - t / 2.0, wc=outer_sign * t / 2.0)
    side = f.box(s0, s0 + length, arm_h + 2 * t, t, wc=outer_sign * (arm_w / 2.0 + t / 2.0))
    # chamfered leading edge
    return top + bot + side


def chain_case(f, *, s0, length, width, rise, arm_h, arm_w, chain_wc, t=2.5):
    """Chain case (guard) over the chain upper run: top plate centred on the chain line (chain_wc in the
    arm's c axis), an inner skirt, and two mounting tabs down to the arm top."""
    top_hb = arm_h / 2.0 + rise
    plate = f.box(s0, s0 + length, t, width, hb=top_hb, wc=chain_wc)
    skirt_c = chain_wc + math.copysign(width / 2.0, chain_wc)          # skirt on the wheel side of the chain
    skirt = f.box(s0 + length * 0.1, s0 + length * 0.9, rise * 0.7, t, hb=top_hb - rise * 0.35, wc=skirt_c)
    tabs = None
    for k in (0.2, 0.75):
        s = s0 + length * k
        tab = f.box(s - 8.0, s + 8.0, rise, t + 1.0, hb=arm_h / 2.0 + rise / 2.0, wc=0.0)
        foot = f.box(s - 8.0, s + 8.0, t, arm_w * 0.7, hb=arm_h / 2.0 + t / 2.0, wc=0.0)
        tabs = (tab + foot) if tabs is None else tabs + tab + foot
    return plate + skirt + tabs, [s0 + length * 0.2, s0 + length * 0.75]


def chain_guide(f, *, s, length, drop, arm_h, arm_w, chain_wc, t=3.0):
    """Chain guide bracket (61340) bolted under the arm + the guide block (61348, 'defense') that the
    chain lower run passes through.  Returns (bracket, block, bolt stations s, screw stations s)."""
    s0, s1 = s - length / 2.0, s + length / 2.0
    hb_bottom = -arm_h / 2.0
    # bracket: plate along the arm's bottom face + a side plate hanging down on the chain's outer side
    base = f.box(s0, s1, t, arm_w, hb=hb_bottom - t / 2.0)
    side_c = chain_wc - math.copysign(14.0, chain_wc)                  # between the arm and the chain
    side = f.box(s0 + 5.0, s1 - 5.0, drop, t, hb=hb_bottom - drop / 2.0, wc=side_c)
    link = f.box(s0 + 5.0, s1 - 5.0, t, abs(side_c) + t, hb=hb_bottom - t / 2.0, wc=side_c / 2.0)
    bracket = base + side + link
    # guide block: U channel the chain runs in, below the arm, centred on the chain line
    blk_h = drop * 0.55
    blk = f.box(s0 + 10.0, s1 - 10.0, blk_h, 26.0, hb=hb_bottom - drop + blk_h / 2.0, wc=chain_wc)
    slot = f.box(s0 + 8.0, s1 - 8.0, blk_h * 0.62, 12.0, hb=hb_bottom - drop + blk_h * 0.62, wc=chain_wc)
    block = blk - slot
    return bracket, block, [s0 + length * 0.2, s, s0 + length * 0.8], [s0 + length * 0.3, s0 + length * 0.7]


def plate_axle(f, *, arm_h, arm_w, end_behind, outer_sign, t, slot_len, axle_d):
    """PLATE,RR SWGARM AXLE: thin plate on the outer face of the end piece (below the slot line), with the
    open axle slot FIG.541A draws in it (the axle passes through it; the RH snail cam sits on it)."""
    s = f.length
    wc = outer_sign * (arm_w / 2.0 + t / 2.0)
    plate = f.box(s - 26.0, s + end_behind - 4.0, arm_h * 0.45, t, hb=-arm_h * 0.22, wc=wc)
    cut = bd.Box(slot_len, axle_d + 0.6, t * 4, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.CENTER))
    cut = cut + bd.Pos(-slot_len / 2.0, 0, 0) * bd.Cylinder(axle_d / 2.0 + 0.3, t * 4) + \
        bd.Pos(slot_len / 2.0, 0, 0) * bd.Cylinder(axle_d / 2.0 + 0.3, t * 4)
    return plate - f.place(bd.Pos(s, 0, wc) * cut)


def stopper(centre_xy, *, z_face, outer_sign, d=10.0, L=17.0, embed=3.0):
    """STOPPER,CHAIN ADJUSTER (10 x 17): pin standing out of the outer face of the end piece at centre_xy (swingarm-local
    x, y), sunk `embed` into the casting.  The caller puts it on the stopper ray of the snail cam (ahead of the axle, the
    cam reacts the chain pull) at r(mid step) + d/2, so the cam step bears on it (rear-wheel package, shared params)."""
    z0 = z_face - outer_sign * embed
    pin = bd.Cylinder(d / 2.0, L, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
    if outer_sign < 0:
        pin = bd.Rot(180, 0, 0) * pin
    return bd.Pos(centre_xy[0], centre_xy[1], z0) * pin
