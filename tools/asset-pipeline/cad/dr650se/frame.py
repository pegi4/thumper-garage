"""DR650SE frame + engine mounts + footrests + side stand + brake pedal (CAD step of MODELING-PLAN
5.2 step 6).

    .asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/frame.py [out_dir]

Catalogue: M1 2021 FIG.401A FRAME, FIG.407A STAND, FIG.415A FOOTREST and the engine-mount hardware
of FIG.108A (refs 17-22: through-bolts, spacers, nuts - SM 3-6 "engine mounting").
Geometry: the frame body is swept along tube centre-lines through hard points (cad/lib/frame_tubes.py);
the hard points come from params/dr650se (frame.json, chassis.json, the swingarm / fork / rear-wheel
packages' interfaces) and from _geom_frame.json (the fit to the calibrated Suzuki USA 2027 CGI right
side view, written by params/dr650se/geom_frame.py).  Every number is looked up through ParamView;
the provenance of each node is in the manifest and in the node extras.  Literals in this file are
construction clearances (bolt-hole clearance, 0.2 mm running gaps) and bend radii of the tube
centre-lines (cosmetic, listed in BEND).
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                         # tools/asset-pipeline/cad
import build123d as bd                                            # noqa: E402

from lib import frame_fittings as FF                              # noqa: E402
from lib import frame_tubes as FT                                 # noqa: E402
from lib import std_parts as SP                                   # noqa: E402
from lib.front_wheel_build import REPO, Builder, m_ident, m_mul, m_rx, m_t  # noqa: E402

F, ST, FR, CC = "a_401a_frame__r", "a_407a_stand__r", "a_415a_footrest__r", "a_108a_crankcase__r"
HOLE = 0.5           # bolt-hole clearance (mm, on diameter)
GAP = 0.2            # running gap between a turning part and its seat (mm)
# centre-line bend radii (mm): cosmetic, inside the hard-point tolerances
BEND = {"rail_splay": 80.0, "rail_rear": 40.0, "seat_loop": 45.0}

PAINT_FRAME = {"paint": {"key": "s_ypt", "hex": "#6E7073", "metallic": True, "colour_code": "S-YPT",
                         "hex_source": "estimated: catalogue colourCodes S-YPT approxHex (no OEM RGB, INDEX 10.7)"}}
PAINT_BLACK = {"paint": {"key": "s_019", "hex": "#111111", "metallic": False, "colour_code": "S-019",
                         "hex_source": "estimated: catalogue colourCodes S-019 approxHex (no OEM RGB, INDEX 10.7)"}}
MAT = {"frame": PAINT_FRAME, "black": PAINT_BLACK, "plate": "darkSteel", "bolt": "zincBolt", "nut": "zincBolt",
       "washer": "steel", "spacer": "steel", "cast": "castAlu", "rubber": "rubber", "plastic": "blackPlastic",
       "spring": "stainless", "pin": "steel", "stand": "blackSteel", "pedal": "blackSteel", "roller": "rubber"}

# standard parts whose size is not printed in the catalogue name: decoded from the Suzuki
# part-number pattern (estimated) or from the fiche context
STD = {
    F + "5": ({"kind": "nut", "d": 8.0, "pitch": 1.25}, "estimated", 0.0,
              "08319-3108A: Suzuki 08319-31xx = Mxx hex nut (08319-3110A = M10 on the handlebar holders); 401A ref 5 "
              "nuts the 8x100 front-plate bolts"),
    F + "8": ({"kind": "nut", "d": 8.0, "pitch": 1.25}, "estimated", 0.0, "08319-3108A (as ref 5): M8 nut on the 8x55 bolts"),
    F + "10": ({"kind": "bolt-flange", "d": 8.0, "L": 20.0, "pitch": 1.25}, "estimated", 0.0,
               "01550-0820A: Suzuki 01550-ddLL flange bolt, d 08, L 20"),
    F + "13": ({"kind": "screw", "d": 6.0, "L": 16.0, "pitch": 1.0}, "estimated", 0.0,
               "02162-0616B: Suzuki 02162-ddLL pan screw, d 06, L 16"),
    F + "17": ({"kind": "washer", "d": 8.0, "D": 20.0, "B": 1.0}, "estimated", 1.0,
               "08211-08201: Suzuki 08211-IIOOt washer pattern read as ID 8 x OD 20 x 1 (same reading as 08211-17341 "
               "= 17x34x1 in the swingarm package)"),
    F + "30": ({"kind": "bolt-flange", "d": 6.0, "L": 10.0, "pitch": 1.0}, "estimated", 0.0,
               "01550-0610B: Suzuki 01550-ddLL flange bolt, d 06, L 10"),
    F + "26": ({"kind": "collar", "d": 8.5, "D": 20.0, "L": 8.0}, "oem-manual", None,
               "CUSHION (8.5X20X8): size printed in the catalogue name; rubber cushion modelled as a collar"),
    ST + "5": ({"kind": "nut", "d": 10.0, "pitch": 1.25}, "estimated", 0.0,
               "09159-10097: Suzuki 09159-10xxx = M10 nut (as 09159-10115 NUT (M10), 108A ref 22)"),
    CC + "20": ({"kind": "collar", "d": 10.2, "D": 20.0, "L": 65.0}, "estimated", 3.0,
                "SPACER (L:65): length printed in the catalogue name; ID 10.2 on the 10 mm bolt, OD = "
                "geom.frame.engine_spacer.od (estimated, tol applies to OD)"),
    CC + "21": ({"kind": "collar", "d": 10.2, "D": 20.0, "L": 27.0}, "estimated", 3.0,
                "SPACER,ENGINE MOUNT,L27: length printed in the catalogue name; ID/OD as ref 20"),
}

NOT_MODELLED = {
    F + "18": "loose tool kit (TOOL ASSY) stored in the tool holder: not a fitted part",
    F + "19": "loose tool (box spanner 16) stored in the tool holder: not a fitted part",
}


def m_dir(p, v):
    """Std template (local -z = shank / body axis direction... local +z = head side) placed at p with its
    local -z along app direction v."""
    L = math.sqrt(sum(x * x for x in v))
    z = [-x / L for x in v]
    a = [1.0, 0.0, 0.0] if abs(z[0]) < 0.9 else [0.0, 1.0, 0.0]
    x = [a[1] * z[2] - a[2] * z[1], a[2] * z[0] - a[0] * z[2], a[0] * z[1] - a[1] * z[0]]
    n = math.sqrt(sum(c * c for c in x))
    x = [c / n for c in x]
    y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
    return [[x[0], y[0], z[0], p[0]], [x[1], y[1], z[1], p[1]], [x[2], y[2], z[2], p[2]], [0, 0, 0, 1]]


def m_z(p, sgn):
    """Template placed at p with local +z (bolt head side / nut top) along app sgn*z."""
    return m_mul(m_t(*p), m_ident() if sgn > 0 else m_rx(180))


def build(out_dir):
    cfg = {"bike": "dr650se", "maker": "suzuki", "assembly": "frame", "roles": {}}
    B = Builder(cfg, out_dir)
    pv = B.pv
    mm, raw = pv.mm, pv.raw
    bolts_log = []            # FR1 stacks (for the checks + manifest)
    holes = []                # (name, p0, p1, d): cut through the fused frame body
    checks = {}

    def ex(v, delay=0.0):
        return {"explode": v, "delay": delay}

    # ------------------------------------------------------------ std hardware helper
    def hw(node, item, mats, *, side, spec=None, parent=None, lod="detail", explode=(0, 0, 0), delay=0.0,
           group="hardware", single_part=False, why=None):
        """Standard / catalogue hardware: one template, one node per catalogue unit (instanced group when
        more than one).  Size from the catalogue name (std_parts parse) or from STD (pattern decode)."""
        _, it = B.items[item]
        if spec is None and item in STD:
            spec, tag, tol, why0 = STD[item]
            spec = dict(spec)
        else:
            tag, tol, why0 = "oem-manual", None, f"catalogue name {it['oemName']!r} ({it['partNo']})"
            spec = spec or SP.parse_std_spec(it["oemName"], it["partNo"], "suzuki")
        res = SP.resolve(spec)
        if res["status"] != "resolved":
            raise ValueError(f"{node}: {spec} unresolved {res}")
        d = res["dims"]
        u = pv.uses.setdefault(node, {})
        u[f"stdSpec:{item}"] = {"key": f"stdSpec:{item}", "tag": tag, "src": why or why0,
                                "v": {k: spec.get(k) for k in ("d", "D", "L", "B") if spec.get(k)},
                                **({"tol": tol} if tol is not None else {}), **({"verified": False} if tag == "estimated" else {})}
        u[f"std_parts:{res['kind']}:{d.get('key', '')}"] = {
            "key": f"std_parts:{res['kind']}:{d.get('key', '')}", "tag": d.get("tag", "derived"),
            "src": f"std_parts.json {d.get('src', '')} {d.get('sourceUrl', '')}".strip() or "std_parts.json",
            **({"tol": d["tol"]} if d.get("tol") is not None else {})}
        name = SP.mesh_name(spec)
        B.template(name, SP.make(spec))
        mat = MAT["washer"] if res["kind"] == "washer" else MAT["spacer"] if res["kind"] == "collar" else MAT["bolt"]
        if item == F + "26":
            mat = MAT["rubber"]
        if len(mats) == 1 or single_part:
            nodes = [node] if len(mats) == 1 else [f"{node}_{k + 1}" for k in range(len(mats))]
        else:
            nodes = [f"{node}_{k + 1}" for k in range(len(mats))]
        B.instances(node, name, nodes, mats, parent=parent, material=mat, item=item, side=side, lod=lod,
                    explode=explode, delay=delay, group=group)
        return spec, d

    # ============================================================ hard points
    with pv.part("frame"):
        HB = mm("chassis.head.bottom")
        ax = [float(c) for c in raw("chassis.steering_axis.direction")]
        HTT = mm("frame.head_tube.top")
        t_top = pv.derived("geom.frame.head_tube.top_t", sum((HTT[i] - HB[i]) * ax[i] for i in range(3)),
                           ["frame.head_tube.top", "chassis.head.bottom", "chassis.steering_axis.direction"],
                           "(frame.head_tube.top - chassis.head.bottom) . axis", tol=30.0)
        t_bot = mm("geom.frame.head_tube.bottom_t")
        on_axis = lambda t: [HB[i] + ax[i] * t for i in range(3)]            # noqa: E731
        ht_od = mm("geom.frame.head_tube.od")
        brg = raw("geom.triple_clamp.bearing")
        brg_D, brg_B = float(brg["D"]), float(brg["B"])
        dt_od, cr_od, bb_od = mm("frame.tube.downtube_od"), mm("geom.frame.rail.od"), mm("frame.tube.backbone_od")
        sr_od, ss_od, ct_od = mm("geom.frame.seat_rail.od"), mm("geom.frame.seat_stay.od"), mm("geom.frame.cross_tube.od")
        sp_w, sp_h = mm("geom.frame.spar.w"), mm("geom.frame.spar.h")
        gus_t, tab_t = mm("geom.frame.gusset.t"), mm("geom.frame.tab.t")
        DT0, DTS = mm("geom.frame.downtube.top"), mm("geom.frame.downtube.split")
        arc = raw("geom.frame.cradle.outer_arc")
        arc_c = [float(arc["centre"][0]) * 1000.0, float(arc["centre"][1]) * 1000.0]
        arc_R = float(arc["radius"]) * 1000.0
        yb_cgi = arc_c[1] - arc_R
        y_bot = mm("geom.frame.cradle.bottom_y")
        mm("geom.frame.cradle.vertical_x")
        y_full = mm("geom.frame.cradle.full_width_y")
        x_rb = mm("geom.frame.cradle.rear_bend_x")
        RE = mm("geom.frame.cradle.rear_end")
        BB0, BB1 = mm("geom.frame.backbone.front"), mm("geom.frame.backbone.rear")
        SPT, SPB = mm("geom.frame.spar.top"), mm("geom.frame.spar.bottom")
        outline = [[float(a) * 1000.0 for a in p] for p in raw("geom.frame.pivot_plate.outline")]
        SRF, SRR = mm("geom.frame.seat_rail.front"), mm("geom.frame.seat_rail.rear")
        SSF, SSR = mm("geom.frame.seat_stay.front"), mm("geom.frame.seat_stay.rear")
        SHX = mm("geom.frame.shock_mount.cross")
        HMB = mm("geom.frame.head_mount.frame_boss")
        FMC = mm("geom.frame.front_mount.cross")
        FMB = [[float(a) * 1000.0 for a in p] for p in raw("geom.frame.front_mount.frame_bolts")]
        LMC = mm("geom.frame.lever_mount.cross")
        P = mm("chassis.swingarm.pivot")
        A = mm("chassis.shock.eye_upper")
        D = mm("linkage.lever_frame_pivot")
        bl = raw("frame.engine_mount.bolt_lengths")
        m10 = SP.resolve({"kind": "nut", "d": 10.0, "pitch": 1.25})["dims"]["m"]
        lw = pv.derived("geom.frame.lower_outer_width",
                        float(bl["3"]) - m10 - mm("geom.frame.thread_protrusion"),
                        ["frame.engine_mount.bolt_lengths", "geom.frame.thread_protrusion"],
                        "bolt 10x235 (SM 3-6 bolts 3/4) - M10 nut m (std_parts) - thread protrusion", tol=5.0)
        plate_t = mm("geom.frame.pivot_plate.t")
        hl = mm("geom.swingarm.pivot.housing_len")
        wsh = raw("geom.swingarm.pivot.washer")
        dct = mm("geom.swingarm.pivot.dust_cover_t")
        z_piv_in = pv.derived("geom.frame.pivot_plate.inner_z", hl / 2.0 + 1.0 + float(wsh[2]) + dct,
                              ["geom.swingarm.pivot.housing_len", "geom.swingarm.pivot.washer",
                               "geom.swingarm.pivot.dust_cover_t"],
                              "housing/2 + 1 (bearing-sleeve protrusion, swingarm package) + washer + dust cover",
                              tol=3.0, note="matches the swingarm package's pivot_frame_inner")
        boss_t = mm("geom.swingarm.pivot.frame_boss_t")
        z_boss_out = z_piv_in + boss_t
        piv_d = mm("swingarm.pivot_shaft.dia")
        boss_od = mm("geom.frame.pivot_boss.od")
    z_out = lw / 2.0                        # outer face of the lower frame (rails, front part of the pivot plates)
    z_rail = z_out - cr_od / 2.0 - 0.5      # 0.5 mm inboard: no tangent cylinder/plane contact with the plates (OCCT)
    z_pp_out = z_piv_in + plate_t           # pivot-plate outer face at the pivot

    # cradle rail centre-line: CGI arc (outer edge, tangent to the vertical front edge x_v and the bottom line)
    # -> centre line.  The chosen bottom (geom.frame.cradle.bottom_y, SM ground clearance) lies dy below the CGI
    # bottom: the vertical tangent is kept and the bend radius grows by |dy| (centre y unchanged), so the arc
    # moves by dy only near the bottom (2026-12-17; translating the whole arc put the front of the bend 4-11 px
    # outside the CGI edge)
    dy = y_bot - yb_cgi
    arc_R = arc_R - dy
    arc_c = [arc_c[0] + dy, arc_c[1]]
    Rc = arc_R - cr_od / 2.0
    x_v = arc_c[0] + arc_R - cr_od / 2.0
    y_c = y_bot + cr_od / 2.0
    corner_arc = (x_v, y_c)                 # virtual corner of the vertical and bottom legs (bend radius Rc)
    pv.uses["frame"]["geom.frame.cradle.model_shift"] = {
        "key": "geom.frame.cradle.model_shift", "tag": "estimated", "tol": 6.0, "v": round(dy, 2), "unit": "mm",
        "src": "cradle bend: CGI outer arc (geom.frame.cradle.outer_arc) with its bottom tangent lowered to "
               "geom.frame.cradle.bottom_y (vertical tangent kept, radius + |dy|)"}

    def rail(s):
        z = s * z_rail
        return {"name": f"rail_{'r' if s > 0 else 'l'}", "kind": "tube", "od": cr_od,
                "pts": [(DTS[0], DTS[1], 0.0), (x_v, y_full, z), (corner_arc[0], corner_arc[1], z),
                        (x_rb, y_c, z), (RE[0], RE[1], z)],
                "radii": [BEND["rail_splay"], Rc, BEND["rail_rear"]]}

    # pivot plates: outboard of the swingarm (inner face z_piv_in) inside the wide zone = within wz_r of the
    # pivot and behind it; stepped in to the lower frame width (outer face z_out) elsewhere (FT.zoned_plate)
    with pv.part("frame"):
        wz_r = mm("geom.frame.pivot_plate.wide_zone_r")
    # the wide zone also covers a lobe behind-below the pivot: the swingarm's chain buffer (FIG.543A, swingarm_shock
    # package) wraps the left arm down to y ~388 at x <= 515 and would cut through the narrow (inboard) plate there
    # (FR3 2026-12-17); the plate stands outboard of the swingarm wherever the swingarm / buffer pass
    WZ_LOW = (P[0] - wz_r, P[1] - 25.0)
    wz_lobes = [(P[0], P[1]), (P[0] - 400.0, P[1]), WZ_LOW]
    pv.uses["frame"]["geom.frame.pivot_plate.wide_zone_low"] = {
        "key": "geom.frame.pivot_plate.wide_zone_low", "tag": "estimated", "tol": 10.0, "unit": "mm",
        "v": [round(WZ_LOW[0], 1), round(WZ_LOW[1], 1)],
        "src": "extra lobe (r = wide_zone_r) of the pivot-plate wide zone behind-below the pivot, so the plate's "
               "inner face clears the chain buffer's lower flange (swingarm_shock GLB, y >= 388 at x <= 515)"}
    wide_zone = FT.lobe_face(wz_lobes, wz_r)
    x_j0 = P[0] + wz_r                             # front of the wide zone (manifest layout)
    x_j1 = x_j0 + plate_t

    def _seg_d(px_, py_, a, b):
        ax_, ay_ = b[0] - a[0], b[1] - a[1]
        t = max(0.0, min(1.0, ((px_ - a[0]) * ax_ + (py_ - a[1]) * ay_) / (ax_ * ax_ + ay_ * ay_)))
        return math.hypot(px_ - a[0] - t * ax_, py_ - a[1] - t * ay_)

    def _in_tri(px_, py_, a, b, c):
        def cr(o, p_, q):
            return (p_[0] - o[0]) * (q[1] - o[1]) - (p_[1] - o[1]) * (q[0] - o[0])
        d1, d2, d3 = cr(a, b, (px_, py_)), cr(b, c, (px_, py_)), cr(c, a, (px_, py_))
        return (d1 >= 0 and d2 >= 0 and d3 >= 0) or (d1 <= 0 and d2 <= 0 and d3 <= 0)

    def in_wide(x, y):
        """inside the wide zone (hull of wz_lobes, radius wz_r) grown by plate_t"""
        a, b, c = wz_lobes
        if _in_tri(x, y, a, b, c):
            return True
        return min(_seg_d(x, y, a, b), _seg_d(x, y, b, c), _seg_d(x, y, c, a)) <= wz_r + plate_t

    def plate_outer(x, y):
        """|z| of the pivot-plate outer face at side-view point (x, y)."""
        return z_pp_out if in_wide(x, y) else z_out

    def plate_inner(x, y):
        return z_piv_in if in_wide(x, y) else z_out - plate_t

    def pivot_plate(s):
        nz = tuple(sorted((s * (z_out - plate_t), s * z_out)))
        wz = tuple(sorted((s * z_piv_in, s * (z_piv_in + plate_t))))
        return {"name": f"pivot_plate_{'r' if s > 0 else 'l'}", "kind": "zoned", "outline": outline, "r": 3.0,
                "zone": wide_zone, "narrow": nz, "wide": wz, "wall_t": plate_t}

    spar_dir = [SPB[i] - SPT[i] for i in range(3)]
    spl = math.sqrt(sum(c * c for c in spar_dir))
    spar_end = [SPB[i] + spar_dir[i] / spl * 2.0 for i in range(3)]        # ends at the weld seam (2 mm into the plate)

    members = [
        {"name": "head_tube", "kind": "tube", "pts": [on_axis(t_bot), on_axis(t_top)], "od": ht_od},
        {"name": "down_tube", "kind": "tube", "pts": [DT0, DTS], "od": dt_od},
        rail(+1), rail(-1),
        {"name": "backbone", "kind": "tube", "pts": [BB0, BB1], "od": bb_od},
        {"name": "junction_cross", "kind": "tube", "pts": [(BB1[0] - 7.0, BB1[1] - 2.0, -SRF[2] - 10.0),
                                                           (BB1[0] - 7.0, BB1[1] - 2.0, SRF[2] + 10.0)], "od": ct_od + 5.0},
        {"name": "spar_r", "kind": "beam", "pts": [SPT, spar_end], "w": sp_w, "h": sp_h},
        {"name": "spar_l", "kind": "beam", "pts": FT.mirror_z([SPT, spar_end]), "w": sp_w, "h": sp_h},
        pivot_plate(+1), pivot_plate(-1),
        {"name": "seat_rails", "kind": "tube", "od": sr_od,
         "pts": [(SRF[0], SRF[1], -SRF[2]), (SRR[0], SRR[1], -SRF[2]), (SRR[0], SRR[1], SRF[2]), (SRF[0], SRF[1], SRF[2])],
         "radii": [BEND["seat_loop"], BEND["seat_loop"]]},
        {"name": "seat_stay_r", "kind": "tube", "pts": [SSF, SSR], "od": ss_od},
        {"name": "seat_stay_l", "kind": "tube", "pts": FT.mirror_z([SSF, SSR]), "od": ss_od},
    ]
    for s in (1, -1):
        members.append({"name": f"pivot_boss_{'r' if s > 0 else 'l'}", "kind": "boss", "od": boss_od,
                        "p0": (P[0], P[1], s * (z_pp_out - 1.0)), "p1": (P[0], P[1], s * z_boss_out)})
    # shock-mount cross tube + clevis tabs (bolt 10x48, swingarm package: eye width + bracket t each side)
    with pv.part("frame"):
        eye_w = mm("geom.shock.eye.width")
        br_t = mm("geom.shock.upper_bracket_t")
        sh_bolt = raw("shock.mount_bolt")
        lev_sp = raw("linkage.spacers")
        fp_t = mm("geom.linkage.frame_plate_t")
    # "front 12x20x34, centre ..." (PC-K6 H-9): lever front spacer length = clear width between the frame plates
    sp_front = float(str(lev_sp).split("front")[1].split(",")[0].strip().split("x")[2])
    z_lev_in = sp_front / 2.0
    spar_z_at = lambda y: SPT[2] + (SPB[2] - SPT[2]) * (SPT[1] - y) / (SPT[1] - SPB[1])   # noqa: E731
    members.append({"name": "shock_cross", "kind": "tube", "od": ct_od,
                    "pts": [(SHX[0], SHX[1], -spar_z_at(SHX[1])), (SHX[0], SHX[1], spar_z_at(SHX[1]))]})
    for s in (1, -1):
        members.append({"name": f"shock_tab_{'r' if s > 0 else 'l'}", "kind": "lobes", "r": 14.0,
                        "lobes": [(A[0], A[1]), (SHX[0], SHX[1])],
                        "z0": s * eye_w / 2.0, "z1": s * (eye_w / 2.0 + br_t)})
    holes.append(("shock_bolt", (A[0], A[1], -eye_w / 2.0 - br_t - 2), (A[0], A[1], eye_w / 2.0 + br_t + 2),
                  float(sh_bolt[0]) + HOLE))
    # lever (cushion lever front pivot D) clevis from a lower cross tube between the rails
    members.append({"name": "lever_cross", "kind": "tube", "od": ct_od,
                    "pts": [(LMC[0], LMC[1], -z_rail - 4.0), (LMC[0], LMC[1], z_rail + 4.0)]})
    for s in (1, -1):
        members.append({"name": f"lever_tab_{'r' if s > 0 else 'l'}", "kind": "lobes", "r": 14.0,
                        "lobes": [(D[0], D[1]), (LMC[0], LMC[1])],
                        "z0": s * z_lev_in, "z1": s * (z_lev_in + fp_t)})
    holes.append(("lever_bolt", (D[0], D[1], -z_lev_in - fp_t - 2), (D[0], D[1], z_lev_in + fp_t + 2), 12.0 + HOLE))
    holes.append(("pivot_shaft", (P[0], P[1], -z_boss_out - 2), (P[0], P[1], z_boss_out + 2), piv_d + HOLE))

    # ============================================================ engine mounts (SM 3-6)
    with pv.part("frame"):
        pr = mm("geom.frame.thread_protrusion")
        HEADLUG = mm("frame.engine_mount.head")
        FU = mm("geom.frame.front_mount.engine_bolt")
        FLc = mm("geom.frame.front_lower.bolt")
        RU, RL = mm("frame.engine_mount.rear_upper"), mm("frame.engine_mount.rear_lower")
        t_fp, t_up, t_rp = mm("geom.frame.engine_plate.front_t"), mm("geom.frame.engine_plate.upper_t"), \
            mm("geom.frame.engine_plate.rear_t")
        sp_od = mm("geom.frame.engine_spacer.od")
    # front-lower through-bolt: the CGI head sits on the inner side of the right rail's bend, a few mm inside the
    # rail centre-line -> kept at the CGI point; the boss (od 24) overlaps the rail (checked below)
    cx, cy = arc_c[0], arc_c[1]
    v = (FLc[0] - cx, FLc[1] - cy)
    vl = math.hypot(*v)
    FL = [FLc[0], FLc[1], 0.0]
    if abs(vl - Rc) > 12.0 + cr_od / 2.0 - 3.0:
        raise ValueError(f"front-lower bolt boss does not reach the rail ({vl - Rc:+.1f} mm off the centre line)")
    pv.uses["frame"]["geom.frame.front_lower.on_rail"] = {
        "key": "geom.frame.front_lower.on_rail", "tag": "estimated", "tol": 8.0, "v": [round(FL[0], 1), round(FL[1], 1)],
        "unit": "mm", "src": "geom.frame.front_lower.bolt (CGI) kept; boss welded to the rail "
                             f"({vl - Rc:+.1f} mm off the modelled rail centre-line)"}
    for s in (1, -1):
        members.append({"name": f"fl_boss_{'r' if s > 0 else 'l'}", "kind": "boss", "od": 24.0,
                        "p0": (FL[0], FL[1], s * (z_out - cr_od + 3.0)), "p1": (FL[0], FL[1], s * z_out)})
    holes.append(("bolt_front_lower", (FL[0], FL[1], -z_out - 2), (FL[0], FL[1], z_out + 2), 10.0 + HOLE))
    for nm, p in (("bolt_rear_upper", RU), ("bolt_rear_lower", RL)):
        holes.append((nm, (p[0], p[1], -z_out - 2), (p[0], p[1], z_out + 2), 10.0 + HOLE))
        if not FT.inside_polygon((p[0], p[1]), outline, margin=13.0):
            # engine-mount ear on the plate's front edge (frame.engine_mount.* lies ahead of the CGI plate edge)
            for s in (1, -1):
                members.append({"name": f"{nm}_ear_{'r' if s > 0 else 'l'}", "kind": "lobes", "r": 13.0,
                                "lobes": [(p[0], p[1]), (p[0] - 28.0, p[1] + 8.0), (p[0] - 28.0, p[1] - 12.0)],
                                "z0": s * (z_out - plate_t), "z1": s * z_out})
    # front mount: cross tube between the rails + two transverse bosses for the 8x100 plate bolts
    b8_100 = 100.0
    m8 = SP.resolve({"kind": "nut", "d": 8.0, "pitch": 1.25})["dims"]["m"]
    z_fp_out = (b8_100 - m8 - 3.75) / 2.0           # 3.75 = 3 p protrusion (FR1)
    z_fp_in = z_fp_out - t_fp
    z_fe_out = (float(bl["5"]) - m10 - pr) / 2.0
    z_fe_in = z_fe_out - t_fp
    # open ends flush with the rails' outer faces, closed by PLUG (OD:22) (401A-11 x2)
    members.append({"name": "front_cross", "kind": "tube", "od": ct_od,
                    "pts": [(FMC[0], FMC[1], -z_out), (FMC[0], FMC[1], z_out)]})
    for s_ in (1, -1):
        holes.append((f"plug_bore_front_{s_}", (FMC[0], FMC[1], s_ * (z_out + 1.0)), (FMC[0], FMC[1], s_ * (z_out - 8.0)),
                      ct_od - 6.0 + 0.4))
    for k, (x, y) in enumerate(FMB):
        members.append({"name": f"front_boss_{k}", "kind": "boss", "od": 18.0, "p0": (x, y, -z_fp_in), "p1": (x, y, z_fp_in)})
        holes.append((f"bolt_front_plate_{k}", (x, y, -z_fp_out - 2), (x, y, z_fp_out + 2), 8.0 + HOLE))
    members.append({"name": "front_gusset", "kind": "gusset", "t": tab_t,
                    "pts": [(FMC[0] - 6, FMC[1] + 10, 0), (FMB[0][0] + 6, FMB[0][1] + 4, 0), (FMB[1][0] + 6, FMB[1][1] - 6, 0),
                            (FMC[0] - 6, FMB[1][1] - 6, 0)]})
    # head hanger: transverse boss under the backbone + gusset up to the backbone
    z_up_out = (55.0 - m8 - 3.0) / 2.0              # 8x55: 3.0 mm protrusion (2.4 p)
    z_up_in = z_up_out - t_up
    members.append({"name": "head_boss", "kind": "boss", "od": 20.0, "p0": (HMB[0], HMB[1], -z_up_in), "p1": (HMB[0], HMB[1], z_up_in)})
    y_bb = lambda x: BB1[1] + (BB0[1] - BB1[1]) * (x - BB1[0]) / (BB0[0] - BB1[0])     # noqa: E731
    members.append({"name": "head_gusset", "kind": "gusset", "t": tab_t,
                    "pts": [(HMB[0] - 12, HMB[1], 0), (HMB[0] + 12, HMB[1], 0), (HMB[0] + 30, y_bb(HMB[0] + 30), 0),
                            (HMB[0] - 30, y_bb(HMB[0] - 30), 0)]})
    holes.append(("bolt_head_frame", (HMB[0], HMB[1], -z_up_out - 2), (HMB[0], HMB[1], z_up_out + 2), 8.0 + HOLE))
    # head-tube gussets (down tube and backbone to the head tube)
    members.append({"name": "head_gusset_low", "kind": "gusset", "t": tab_t,
                    "pts": [on_axis(t_bot + 20), on_axis((t_bot + t_top) / 2.0),
                            [BB0[0] - 40, y_bb(BB0[0] - 40) - 15, 0], [DT0[0] - 25, DT0[1] - 60, 0]]})

    # ============================================================ footrest / stand / pillion frame bosses
    with pv.part("frame"):
        FRB = [[float(a) * 1000.0 for a in p] for p in raw("geom.footrest.bracket_bolts")]
        SPV = mm("geom.stand.pivot")
        PBB = [[float(a) * 1000.0 for a in p] for p in raw("geom.pillion.bracket_bolts")]
        RPB = [[float(a) * 1000.0 for a in p] for p in raw("geom.frame.rear_lower_plate.bolts")]
        SSW = mm("geom.stop_switch_bracket")
    for s in (1, -1):
        for k, (x, y) in enumerate(FRB):
            members.append({"name": f"fr_boss_{s}_{k}", "kind": "boss", "od": 24.0,
                            "p0": (x, y, s * (z_out - cr_od + 3.0)), "p1": (x, y, s * z_out)})
            holes.append((f"fr_bolt_{s}_{k}", (x, y, s * (z_out - cr_od - 6)), (x, y, s * (z_out + 2)), 10.0 + HOLE))
    # stand bracket (left): web from the rail + tab; stand boss outboard of the tab (bolt 10x30 + nut inside)
    st_b = SP.resolve(SP.parse_std_spec("BOLT (10X30)", "09111-10047", "suzuki"))["dims"]
    stand_tab_t = 6.0
    stand_boss_l = 30.0 - m10 - stand_tab_t - 2.0       # 2.0 = 1.6 p protrusion (FR1)
    z_tab_in = SPV[2] + stand_boss_l / 2.0 + stand_tab_t     # (negative z) inner face of the tab
    members.append({"name": "stand_tab", "kind": "lobes", "r": 14.0, "lobes": [(SPV[0], SPV[1]), (SPV[0] + 18, SPV[1] - 12)],
                    "z0": z_tab_in, "z1": z_tab_in - stand_tab_t})
    web_c = (SPV[0] + 22.0, y_c + 4.0, (-z_out + 1.0 + z_tab_in - 1.0) / 2.0 - 0.0)
    web_s = (14.0, 22.0, abs(z_tab_in - (-z_out + 1.0)) + 1.0)
    members.append({"name": "stand_web", "kind": "box", "centre": web_c, "size": web_s})
    # spring hook: stud on the web's rear face (stand return springs 407A-2/3 hook here)
    hook_p0 = (web_c[0] - web_s[0] / 2.0 + 1.0, web_c[1] - web_s[1] / 2.0 + 4.5, web_c[2])
    hook_p1 = (hook_p0[0] - 10.0, hook_p0[1], hook_p0[2])
    members.append({"name": "stand_hook", "kind": "boss", "od": 6.0, "p0": hook_p0, "p1": hook_p1})
    holes.append(("stand_bolt", (SPV[0], SPV[1], z_tab_in + 2), (SPV[0], SPV[1], z_tab_in - stand_tab_t - 2), 10.0 + HOLE))
    # pillion tabs on the seat stays (+ inner bosses carrying the 8x20 threads)
    z_ss = lambda x: SSF[2] + (SSR[2] - SSF[2]) * (SSF[0] - x) / (SSF[0] - SSR[0])     # noqa: E731
    y_ss = lambda x: SSF[1] + (SSR[1] - SSF[1]) * (SSF[0] - x) / (SSF[0] - SSR[0])     # noqa: E731
    # tab outer face flush with the stay's outer surface (+0.5) over the tab length: the bracket clamps on it
    zp = max(z_ss(PBB[0][0] - 14), z_ss(PBB[1][0] + 14)) + ss_od / 2.0 + 0.5 - tab_t / 2.0
    for s in (1, -1):
        poly = [(PBB[0][0] - 14, y_ss(PBB[0][0] - 14) + 4, s * zp), (PBB[1][0] + 14, y_ss(PBB[1][0] + 14) + 4, s * zp),
                (PBB[1][0] + 14, PBB[1][1] - 12, s * zp), (PBB[0][0] - 14, PBB[0][1] - 12, s * zp)]
        members.append({"name": f"pillion_tab_{s}", "kind": "gusset", "t": tab_t, "pts": poly})
        for k, (x, y) in enumerate(PBB):
            members.append({"name": f"pillion_boss_{s}_{k}", "kind": "boss", "od": 16.0,
                            "p0": (x, y, s * (zp - tab_t / 2.0 - 7.0)), "p1": (x, y, s * (zp + tab_t / 2.0 - 0.5))})
            holes.append((f"pillion_bolt_{s}_{k}", (x, y, s * (zp - tab_t / 2.0 - 9.0)), (x, y, s * (zp + tab_t / 2.0 + 1)),
                          8.0 + HOLE))
    for k, (x, y) in enumerate(RPB):
        holes.append((f"rear_plate_bolt_{k}", (x, y, z_out - plate_t - 9.0), (x, y, z_out + 1.0), 8.0 + HOLE))
    z_ssw = plate_outer(SSW[0], SSW[1])
    holes.append(("stop_switch_screw", (SSW[0], SSW[1], z_ssw - plate_t - 6.0), (SSW[0], SSW[1], z_ssw + 1.0), 6.0 + HOLE))
    # the left plate has the same threaded boss, unused (stop switch on the right only): PLUG,FRAME BOSS (401A-33)
    holes.append(("frame_boss_l", (SSW[0], SSW[1], -(z_ssw + 1.0)), (SSW[0], SSW[1], -(z_ssw - plate_t - 6.0)), 5.0))

    # chain-control roller bosses (left), y from the chain line
    with pv.part("frame"):
        cs = mm("drive.countershaft")
        RA = mm("chassis.rear_axle")
        Rf = mm("drive.sprocket.front.pitch_dia") / 2.0
        Rr = mm("drive.sprocket.rear.pitch_dia") / 2.0
        ph = mm("geom.chain.plate_h")
        rx = [float(x) * 1000.0 for x in raw("geom.chain_roller.x")]
        gap = mm("geom.chain_roller.gap")
        r_od = mm("geom.chain_roller.od")
        mm("drive.chain.roller_dia")

    def tangent_y(x, top):
        # external tangent of the two pitch circles (straight chain runs), y at x
        (x1, y1, r1), (x2, y2, r2) = (cs[0], cs[1], Rf), (RA[0], RA[1], Rr)
        dx, dyy = x2 - x1, y2 - y1
        d = math.hypot(dx, dyy)
        ang = math.atan2(dyy, dx)
        off = math.asin((r2 - r1) / d)
        a = ang + (math.pi / 2 + off) * (1 if top else -1)
        n = (math.cos(a), math.sin(a))
        # tangent points
        p1 = (x1 - n[0] * r1 * -1, y1 - n[1] * r1 * -1)
        p2 = (x2 + n[0] * r2, y2 + n[1] * r2)
        t = (x - p1[0]) / (p2[0] - p1[0])
        return p1[1] + (p2[1] - p1[1]) * t
    # sanity: top run must be above the axle line
    y_top = tangent_y(rx[0], True)
    if y_top < cs[1]:
        y_top = tangent_y(rx[0], False)
        tangent_top = False
    else:
        tangent_top = True
    y_lo = tangent_y(rx[1], not tangent_top)
    rollers = [(rx[0], y_top + ph / 2.0 + gap + r_od / 2.0), (rx[1], y_lo - ph / 2.0 - gap - r_od / 2.0)]
    pv.uses.setdefault("chain_rollers", {})["geom.chain_roller.y"] = {
        "key": "geom.chain_roller.y", "tag": "estimated", "tol": 5.0, "unit": "mm",
        "v": [round(r[1], 1) for r in rollers],
        "src": "chain runs = external tangents of the sprocket pitch circles (drive.*) +- plate_h/2 + gap + roller r"}
    z_chain = cs[2]
    sp_len = 26.5
    w8 = 1.0
    z_bolt_head = z_chain + sp_len / 2.0 + w8               # inboard washer outer face (head side)
    z_boss0 = z_chain - sp_len / 2.0 - w8                    # outboard washer outer face = boss face
    for k, (x, y) in enumerate(rollers):
        zi = -plate_inner(x, y)
        members.append({"name": f"roller_boss_{k}", "kind": "boss", "od": 20.0, "p0": (x, y, z_boss0), "p1": (x, y, zi - 1.0)})
        if not FT.inside_polygon((x, y), outline, margin=12.0):
            # roller lug on the left plate's edge (the upper roller sits just ahead of the pivot)
            members.append({"name": f"roller_lug_{k}", "kind": "lobes", "r": 12.0,
                            "lobes": [(x, y), (x - 26.0, y + 4.0), (x - 26.0, y - 8.0)],
                            "z0": -plate_inner(x, y), "z1": -plate_outer(x, y)})
        holes.append((f"roller_bolt_{k}", (x, y, z_boss0 + 1), (x, y, zi - 3.0), 8.0 - 1.0))   # tapped: minor dia

    # ============================================================ seat-rail tabs (battery holder, tool holder; 401A)
    # Welded tabs on the right seat rail (401A ref 2 = the welded nuts, alias of the frame).  Battery holder:
    # the tray's right wall lies right under the rail, so its straps rise outboard of the wall to tabs hanging
    # from the rail's outboard underside; bolt 6x20 from outboard through a collar (ref 25) and the tab into
    # the strap.  Tool holder: tube inboard under the rail, ears bolted (6x16, from above) to tabs welded to
    # the rail's inner side.
    with pv.part("frame"):
        BP = mm("battery.position")
        bl_, bw_, bh_ = mm("battery.length"), mm("battery.width"), mm("battery.height")
        bwall = mm("geom.battery_holder.wall")
        TH = raw("geom.tool_holder")
    # battery 20 mm rearward of battery.position (inside its tol 60): the tray's front-lower corner otherwise
    # meets the rear-shock reservoir (swingarm_shock package, FR3 2026-12-17)
    dbx = -20.0
    BP = [BP[0] + dbx, BP[1], BP[2]]
    y_sr = lambda x: SRF[1] + (SRR[1] - SRF[1]) * (SRF[0] - x) / (SRF[0] - SRR[0])     # noqa: E731
    zs_need = z_ss(BP[0] - bl_ / 2.0) - ss_od / 2.0 - bwall - 1.0 - bw_ / 2.0
    bz = min(BP[2], zs_need)
    strap_x = [BP[0] - bl_ / 2.0 + 20.0, BP[0] + bl_ / 2.0 - 20.0]
    z_st = bz + bw_ / 2.0 + bwall / 2.0                   # strap mid-plane (outboard of the tray's right wall)
    z_bt0 = z_st + bwall / 2.0 + 2.0                     # battery tab inner face (2 mm pad on the strap)
    z_bt1 = z_bt0 + tab_t
    batt_tabs = []
    for k, x in enumerate(strap_x):
        ys = y_sr(x)
        yh = ys - sr_od / 2.0 - 9.0                       # bolt axis height
        batt_tabs.append((x, ys, yh))
        members.append({"name": f"battery_tab_{k}", "kind": "box", "centre": (x, (ys - 5.0 + yh - 9.0) / 2.0, (z_bt0 + z_bt1) / 2.0),
                        "size": (18.0, (ys - 5.0) - (yh - 9.0), tab_t)})
        holes.append((f"battery_bolt_{k}", (x, yh, z_bt1 + 1.0), (x, yh, z_bt0 - 1.0), 6.0 + HOLE))
    tc = [float(c) * 1000.0 for c in TH["centre"]]
    tl, tod = float(TH["len"]) * 1000.0, float(TH["od"]) * 1000.0
    zt = SRF[2] - 31.0                                    # tube axis: 31 mm inboard of the rail axis
    # tube top below the rail and the right seat stay: clearance >= 0.5 mm to both (checked by FR3)
    yt = min(y_sr(tc[0] + tl / 2.0), y_sr(tc[0] - tl / 2.0)) - 8.0
    tool_tabs = []
    z_ear = zt + 11.0                                     # ear / bolt plane (inboard of the rail)
    for k, dx in enumerate((-tl / 2.0 + 20.0, tl / 2.0 - 30.0)):
        x = tc[0] + dx
        ys = y_sr(x)
        tool_tabs.append((x, ys))
        members.append({"name": f"tool_tab_{k}", "kind": "box", "centre": (x, ys + 8.0, (z_ear - 6.0 + SRF[2] - 3.0) / 2.0),
                        "size": (18.0, 4.0, (SRF[2] - 3.0) - (z_ear - 6.0))})
        holes.append((f"tool_bolt_{k}", (x, ys + 11.0, z_ear), (x, ys + 5.0, z_ear), 6.0 + HOLE))

    # ============================================================ rear brake reservoir tab (RH seat stay)
    # The remote reservoir (558A-14, rear_wheel package node brake_reservoir_rear) is bolted (558A-18, M6x16) by its
    # forward lug to the frame; the fiche shows no separate bracket in 558A, so the lug lands on a tab welded to
    # the RH seat stay (401A frame, alias).  Tab: 5 mm plate under the lug (lug inner face = reservoir centre z -
    # 3, params/geom_rear_wheel.py), lobe strip from the bolt down to the stay, bolt tapped M6.
    with pv.part("frame"):
        RSC = mm("geom.brake.rear.reservoir.centre")
        rs_d, rs_h = mm("geom.brake.rear.reservoir.d"), mm("geom.brake.rear.reservoir.h")
    rs_bolt = (RSC[0] + rs_d / 2.0 + 7.0, RSC[1] + rs_h / 2.0 - 12.0)       # rear_caliper.reservoir lug bolt (local r+7, h/2-12)
    z_rt1 = RSC[2] - 3.0
    z_rt0 = z_rt1 - 5.0
    x_rt = rs_bolt[0] + 3.0
    members.append({"name": "reservoir_tab", "kind": "lobes", "r": 6.5,
                    "lobes": [rs_bolt, (x_rt, y_ss(x_rt))], "z0": z_rt0, "z1": z_rt1})
    holes.append(("reservoir_bolt", (rs_bolt[0], rs_bolt[1], z_rt1 + 1.0), (rs_bolt[0], rs_bolt[1], z_rt0 - 1.0), 6.0 + 0.2))
    pv.uses["frame"]["geom.frame.reservoir_tab"] = {
        "key": "geom.frame.reservoir_tab", "tag": "estimated", "tol": 10.0, "unit": "mm",
        "v": [round(rs_bolt[0], 1), round(rs_bolt[1], 1), round(z_rt0, 2), round(z_rt1, 2)],
        "src": "tab welded to the RH seat stay under the rear-brake reservoir lug: bolt = geom.brake.rear.reservoir."
               "centre + (d/2 + 7, h/2 - 12) (lug of rear_caliper.reservoir), outer face = centre z - 3"}

    # ============================================================ muffler-mount tabs + air-cleaner bolt threads
    # (dr-m2-fixes 2026-12-17) The exhaust package's muffler mounts A / B (163A refs 15-18: bolt 8x30, spacer
    # 8.6x12x17.5, cushion, washer; no nut -> the bolt threads into the frame) sat on the bare RH seat rail with the
    # spacer face read at the bolt point, where the rail is already curving away: the cushion (OD 22) and the bolt
    # shank went 4-6 mm into the rail (FR3) and the bolt tip came within 12.4 mm of the rear tyre at full
    # compression (X1).  401A draws welded tabs on the rear frame for the muffler: modelled as a 4 mm tab on the
    # rail's outer side (outer face 3 mm outboard of the rail surface = the spacer seat, geom.exhaust.muffler.mounts
    # zf), lobe strip from the bolt down to the rail axis, weld nut (boss OD 13 x 6.5) inside, tapped M8.
    # Mount C seats on the RH pillion bracket (pillion tab under it): tapped M8 through the tab (bracket hole below).
    # The air-cleaner box bolts 155A ref 23 (6x12) thread into the LH seat rail (2, along z) and the LH spar (1,
    # along x): tapped M6 holes along their shanks (geom.intake.airbox bolts).
    with pv.part("frame"):
        MMT = raw("geom.exhaust.muffler.mounts")
        ABX = raw("geom.intake.airbox")
    muf_tabs = []
    for k, mnt in enumerate(MMT):
        px_, py_ = float(mnt["p"][0]), float(mnt["p"][1])
        if "frame" in mnt["on"]:
            # tab outer face = muffler spacer seat: 3 mm outboard of the rail / lower seat stay (the mounts sit
            # between the two tubes)
            z_mt_out = max(SRF[2] + sr_od / 2.0, z_ss(px_) + ss_od / 2.0) + 3.0
            yr_ = y_sr(px_)
            members.append({"name": f"muffler_tab_{k}", "kind": "lobes", "r": 12.0,
                            "lobes": [(px_, py_), (px_, yr_)], "z0": z_mt_out - 4.0, "z1": z_mt_out})
            members.append({"name": f"muffler_weld_nut_{k}", "kind": "boss", "od": 13.0,
                            "p0": (px_, py_, z_mt_out - 4.0 - 6.5), "p1": (px_, py_, z_mt_out - 3.5)})
            holes.append((f"muffler_bolt_{k}", (px_, py_, z_mt_out + 1.0), (px_, py_, z_mt_out - 4.0 - 7.5), 6.8))
            muf_tabs.append([round(px_, 1), round(py_, 1), round(z_mt_out, 2)])
        else:                                              # on the pillion bracket: thread in the pillion tab
            zf_ = float(mnt["zf"])
            holes.append((f"muffler_bolt_{k}", (px_, py_, zp + tab_t / 2.0 + 0.5), (px_, py_, zf_ - 12.0), 6.8))
    pv.uses["frame"]["geom.frame.muffler_tabs"] = {
        "key": "geom.frame.muffler_tabs", "tag": "estimated", "tol": 6.0, "unit": "mm", "v": muf_tabs,
        "src": "401A welded muffler tabs on the RH rear frame (not dimensioned): 4 mm plate between the seat rail and the "
               "lower seat stay, outer face = max(rail, stay outer surface) + 3 mm (= geom.exhaust.muffler.mounts zf "
               "of mounts A / B), weld nut M8 inside"}
    for k, b in enumerate(ABX["bolts"]):
        p_ = [float(c) for c in b["p"]]
        ax_ = [float(c) for c in b["axis"]]
        d_ = [-c for c in ax_] if ax_[0] else ax_          # shank direction (as cad/lib/intake_parts.py bseats)
        holes.append((f"airbox_bolt_{k}", tuple(p_[i] - d_[i] for i in range(3)),
                      tuple(p_[i] + 13.0 * d_[i] for i in range(3)), 5.0))
    checks["muffler_tabs"] = muf_tabs

    # ============================================================ fuse the frame body
    named = FT.build_members(members)
    cut = []
    for nm, p0, p1, d in holes:
        cut.append((nm, FT.cyl(p0, p1, d)))
    # chain-buffer relief (left pivot plate, inner face): the swingarm's chain buffer (FIG.543A, swingarm_shock
    # package) runs over the left arm's pivot end and stands up to 4.6 mm proud of the plate's inner face
    # (|z| 112-117.6 at r 20-100 from the pivot, FR3 2026-12-17).  Recess 5 mm deep in the plate behind the
    # pivot, outside the washer seat (r 17) and the pivot boss (r 20): r 20-95, |z| 112.5-118 (plate 113-121.5,
    # 3.5 mm left)
    _ann = FT.cyl((P[0], P[1], -118.0), (P[0], P[1], -z_piv_in + 0.5), 2 * 95.0) - \
        FT.cyl((P[0], P[1], -119.0), (P[0], P[1], -z_piv_in + 1.5), 2 * 20.0)
    _ann = _ann & FT.box((P[0] - 8.0 - 60.0, P[1], (-118.0 - z_piv_in + 0.5) / 2.0), (120.0, 200.0, 6.5))
    cut.append(("chain_buffer_relief_l", _ann))
    pv.uses["frame"]["geom.frame.chain_buffer_relief"] = {
        "key": "geom.frame.chain_buffer_relief", "tag": "estimated", "tol": 1.0, "unit": "mm",
        "v": {"r": [20.0, 95.0], "z": [-118.0, -112.5], "x_max": round(P[0] - 8.0, 1)},
        "src": "clearance recess for the swingarm chain buffer on the left pivot plate inner face (measured from "
               "the swingarm_shock GLB: buffer |z| up to 117.6 at r 90-100; >= 0.4 mm)"}
    # head-tube bore + bearing cups
    hb0, hb1 = on_axis(t_bot - 2), on_axis(t_top + 2)
    cut.append(("head_bore", FT.cyl(hb0, hb1, brg_D - 6.0)))
    cut.append(("cup_low", FT.cyl(on_axis(t_bot - 2), on_axis(t_bot + brg_B), brg_D)))
    cut.append(("cup_top", FT.cyl(on_axis(t_top - brg_B), on_axis(t_top + 2), brg_D)))
    body, frep = FT.fuse_members(named, cut)
    B.part("frame", body, parent=None, material=MAT["frame"], item=F + "1", side="C", lod="exterior",
           group="frame", modelled="full", slot="paint_frame",
           extra={"fuse": frep, "members": [m["name"] for m in members]})
    checks["fuse"] = frep

    # ============================================================ rig + pivots
    with pv.part("rig_steer"):
        mm("chassis.head.bottom")
        raw("chassis.steering_axis.direction")
    with pv.part("rig_front_wheel"):
        FA = mm("chassis.front_axle")
    pv.uses["rig_fork_slider"] = dict(pv.uses["rig_front_wheel"])
    with pv.part("rig_swingarm"):
        mm("chassis.swingarm.pivot")
    with pv.part("rig_rear_wheel"):
        mm("chassis.rear_axle")
    with pv.part("rig_shock"):
        mm("chassis.shock.eye_upper")
    with pv.part("rig_linkage"):
        mm("linkage.lever_frame_pivot")
    rig = {
        "rig_steer": {"rig": "steer", "app_mm": HB, "parent": None, "axis_dir": ax, "prov": pv.prov("rig_steer"),
                      "note": "BikeModel contract: origin on the steering axis (chassis.head.bottom), local +Y = axis"},
        "rig_fork_slider": {"rig": "forkSlider", "app_mm": FA, "parent": "rig_steer", "axis_dir": ax,
                            "prov": pv.prov("rig_fork_slider")},
        "rig_front_wheel": {"rig": "frontWheel", "app_mm": FA, "parent": "rig_fork_slider", "axis_dir": ax,
                            "prov": pv.prov("rig_front_wheel")},
        "rig_swingarm": {"rig": "swingarm", "app_mm": P, "parent": None, "prov": pv.prov("rig_swingarm")},
        "rig_rear_wheel": {"rig": "rearWheel", "app_mm": RA, "parent": "rig_swingarm", "prov": pv.prov("rig_rear_wheel")},
        "rig_shock": {"rig": "shock", "app_mm": A, "parent": None, "prov": pv.prov("rig_shock"),
                      "note": "shock upper eye A (frame clevis); same node as the swingarm package"},
        "rig_linkage": {"rig": "linkage", "app_mm": D, "parent": None, "prov": pv.prov("rig_linkage"),
                        "note": "cushion-lever frame pivot D (frame clevis); same node as the swingarm package"},
    }

    # ============================================================ engine mount plates + hardware
    # front plates (joggled in y: frame bolts at z_fp, engine bolt at z_fe)
    jy0 = (FMB[1][1] + FU[1]) / 2.0
    for s, sd in ((1, "r"), (-1, "l")):
        nd = f"engine_plate_front_{sd}"
        with pv.part(nd):
            mm("geom.frame.engine_plate.front_t"), raw("geom.frame.front_mount.frame_bolts"), mm("geom.frame.front_mount.engine_bolt")
        sh = FT.joggle_plate([(x, y) for x, y in FMB] + [(FU[0], FU[1])], 12.0, t_fp,
                             [(FMB[0][1] + 40, s * (z_fp_out - t_fp / 2)), (jy0 + 5, s * (z_fp_out - t_fp / 2)),
                              (jy0 - 5, s * (z_fe_out - t_fp / 2)), (FU[1] - 40, s * (z_fe_out - t_fp / 2))],
                             holes=[(x, y, 8.0 + HOLE) for x, y in FMB] + [(FU[0], FU[1], 10.0 + HOLE)], axis="y")
        B.part(nd, sh, parent=None, material=MAT["plate"], item=F + "3", side=sd.upper(), lod="exterior", group="frame",
               explode=(0.06, 0.0, s * 0.10), delay=0.2)
    hw("engine_plate_front_bolts", F + "4", [m_z((x, y, -z_fp_out), -1) for x, y in FMB], side="C",
       explode=(0.10, 0.0, -0.16), delay=0.1)
    hw("engine_plate_front_nuts", F + "5", [m_z((x, y, z_fp_out), +1) for x, y in FMB], side="R",
       explode=(0.10, 0.0, 0.16), delay=0.1)
    bolts_log += [{"id": f"FR1.front_plate_{k}", "d": 8.0, "pitch": 1.25, "L": 100.0, "grip": 2 * z_fp_out, "nut_m": m8}
                  for k in range(2)]
    # upper (head hanger) plates
    for s, sd in ((1, "r"), (-1, "l")):
        nd = f"engine_plate_upper_{sd}"
        with pv.part(nd):
            mm("geom.frame.engine_plate.upper_t"), mm("geom.frame.head_mount.frame_boss"), mm("frame.engine_mount.head")
        sh = FT.lobe_plate([(HMB[0], HMB[1]), (HEADLUG[0], HEADLUG[1]), (HEADLUG[0] + 22, HEADLUG[1] + 40)], 13.0,
                           s * z_up_in, s * z_up_out,
                           holes=[(HMB[0], HMB[1], 8.0 + HOLE), (HEADLUG[0], HEADLUG[1], 8.0 + HOLE)])
        B.part(nd, sh, parent=None, material=MAT["plate"], item=F + "6", side=sd.upper(), lod="exterior", group="frame",
               explode=(0.0, 0.10, s * 0.08), delay=0.2)
    hw("engine_plate_upper_bolts", F + "7", [m_z((HMB[0], HMB[1], -z_up_out), -1), m_z((HEADLUG[0], HEADLUG[1], -z_up_out), -1)],
       side="C", explode=(0.0, 0.14, -0.14), delay=0.1)
    hw("engine_plate_upper_nuts", F + "8", [m_z((HMB[0], HMB[1], z_up_out), +1), m_z((HEADLUG[0], HEADLUG[1], z_up_out), +1)],
       side="R", explode=(0.0, 0.14, 0.14), delay=0.1)
    bolts_log += [{"id": f"FR1.head_hanger_{k}", "d": 8.0, "pitch": 1.25, "L": 55.0, "grip": 2 * z_up_out, "nut_m": m8}
                  for k in range(2)]
    # rear RH plate (black) on the right pivot plate: carries the rear-lower bolt head
    nd = "engine_plate_rear_r"
    with pv.part(nd):
        mm("geom.frame.engine_plate.rear_t"), raw("geom.frame.rear_lower_plate.bolts"), mm("frame.engine_mount.rear_lower")
    z_rp_out = z_out + t_rp
    sh = FT.lobe_plate([(RL[0], RL[1])] + [(x, y) for x, y in RPB], 12.0, z_out, z_rp_out,
                       holes=[(RL[0], RL[1], 10.0 + HOLE)] + [(x, y, 8.0 + HOLE) for x, y in RPB])
    B.part(nd, sh, parent=None, material=MAT["black"], item=F + "9", side="R", lod="exterior", group="frame",
           slot=None, explode=(0.0, 0.0, 0.12), delay=0.25)
    hw("engine_plate_rear_bolts", F + "10", [m_z((x, y, z_rp_out), +1) for x, y in RPB], side="R",
       explode=(0.0, 0.0, 0.20), delay=0.1)
    bolts_log += [{"id": f"FR1.rear_plate_{k}", "d": 8.0, "pitch": 1.25, "L": 20.0, "grip": t_rp, "thread_into": plate_t,
                   "kind": "tapped"} for k in range(2)]
    # 108A through-bolts (SM 3-6): (3) front lower 10x235, (4) rear upper 10x235 + spacer 65 (left),
    # (5) front upper 10x130, (2) rear lower 10x100 + spacer 27 (from the right)
    hw("engine_bolt_front_upper", CC + "18", [m_z((FU[0], FU[1], -z_fe_out), -1)], side="C", group="engine",
       lod="exterior", explode=(0.0, 0.0, -0.30), delay=0.05)
    hw("engine_bolts_long", CC + "19", [m_z((FL[0], FL[1], -z_out), -1), m_z((RU[0], RU[1], -z_out), -1)], side="C",
       group="engine", lod="exterior", explode=(0.0, 0.0, -0.42), delay=0.0)
    hw("engine_bolt_rear_lower", CC + "17", [m_z((RL[0], RL[1], z_rp_out), +1)], side="C", group="engine",
       lod="exterior", explode=(0.0, 0.0, 0.32), delay=0.05)
    z_nut_rl = z_rp_out - (float(bl["2"]) - m10 - pr)
    hw("engine_mount_nuts", CC + "22",
       [m_z((FU[0], FU[1], z_fe_out), +1), m_z((FL[0], FL[1], z_out), +1), m_z((RU[0], RU[1], z_out), +1),
        m_z((RL[0], RL[1], z_nut_rl), -1)], side="C", group="engine", explode=(0.0, 0.0, 0.30), delay=0.05)
    hw("engine_spacer_rear_upper", CC + "20", [m_z((RU[0], RU[1], -(z_out - plate_t)), +1)], side="L", group="engine",
       lod="detail", explode=(0.0, 0.0, -0.20), delay=0.15)
    hw("engine_spacer_rear_lower", CC + "21", [m_z((RL[0], RL[1], z_out - plate_t), -1)], side="R", group="engine",
       lod="detail", explode=(0.0, 0.0, 0.24), delay=0.15)
    bolts_log += [
        {"id": "FR1.front_upper_130", "d": 10.0, "pitch": 1.25, "L": float(bl["5"]), "grip": 2 * z_fe_out, "nut_m": m10},
        {"id": "FR1.front_lower_235", "d": 10.0, "pitch": 1.25, "L": float(bl["3"]), "grip": 2 * z_out, "nut_m": m10},
        {"id": "FR1.rear_upper_235", "d": 10.0, "pitch": 1.25, "L": float(bl["4"]), "grip": 2 * z_out, "nut_m": m10},
        {"id": "FR1.rear_lower_100", "d": 10.0, "pitch": 1.25, "L": float(bl["2"]), "grip": z_rp_out - z_nut_rl, "nut_m": m10},
    ]
    # bolt axis segments for the FR3 (no interpenetration) check: shank inside the frame must be in a hole
    shanks = [("engine_bolts_long_1", FL, -z_out, z_out), ("engine_bolts_long_2", RU, -z_out, z_out),
              ("engine_bolt_front_upper", FU, -z_fe_out, z_fe_out), ("engine_bolt_rear_lower", RL, z_nut_rl, z_rp_out)]
    shanks += [(f"engine_plate_front_bolts_{k + 1}", (x, y), -z_fp_out, z_fp_out) for k, (x, y) in enumerate(FMB)]
    shanks += [("engine_plate_upper_bolts_1", HMB, -z_up_out, z_up_out)]

    # ============================================================ pivot plugs, frame plugs
    with pv.part("pivot_plug_r"):
        plug_od, plug_dep = mm("geom.frame.pivot_plug.od"), mm("geom.frame.pivot_plug.depth")
        mm("geom.frame.pivot_boss.od")
    pv.uses["pivot_plug_l"] = dict(pv.uses["pivot_plug_r"])
    for s, sd, it in ((1, "r", F + "31"), (-1, "l", F + "32")):
        sh = FF.cap((P[0], P[1], s * (z_boss_out - 6.0)), (0, 0, s), plug_od, plug_dep + 6.0, 2.0, skirt_id=boss_od + GAP * 2)
        B.part(f"pivot_plug_{sd}", sh, parent=None, material=MAT["plastic"], item=it, side=sd.upper(), lod="exterior",
               group="frame", modelled="simplified", explode=(0.0, 0.0, s * 0.22), delay=0.0)
    # 401A ref 11 PLUG (OD:22) x2: the two open ends of the front engine-mount cross tube (position from the
    # 401A exploded view only); ref 33 PLUG,FRAME BOSS: the left end of the lever cross tube
    with pv.part("frame_plugs"):
        pv.uses["frame_plugs"]["pos:401A-11"] = {"key": "pos:401A-11", "tag": "estimated", "tol": 50.0,
                                                 "src": "401A drawing: plug (OD 22) pushed into an open transverse tube end "
                                                        "of the front frame; exact tube not identifiable (not to scale)"}
    z_ct_end = z_out                                      # front cross tube ends (open, bored), see front_cross
    plug_tpl = "frame_plug_od22"
    B.template(plug_tpl, FF.plug((0, 0, 0), (0, 0, -1), ct_od - 6.0, 6.0, 22.0, 2.0))
    B.instances("frame_plugs", plug_tpl, ["frame_plugs_1", "frame_plugs_2"],
                [m_z((FMC[0], FMC[1], z_ct_end + 0.0), -1), m_z((FMC[0], FMC[1], -z_ct_end), +1)],
                parent=None, material=MAT["rubber"], item=F + "11", side="LR", lod="detail",
                explode=(0.0, 0.0, 0.10), delay=0.3, group="frame")
    with pv.part("frame_boss_plug"):
        pv.uses["frame_boss_plug"]["pos:401A-33"] = {"key": "pos:401A-33", "tag": "estimated", "tol": 60.0,
                                                     "src": "401A drawing: PLUG,FRAME BOSS beside the pivot plate (left); "
                                                            "placed in the left plate's unused threaded boss that mirrors the "
                                                            "RH stop-switch bracket boss (geom.stop_switch_bracket); size "
                                                            "estimated (shank 5 x 5, flange 12 x 2)"}
    B.part("frame_boss_plug", FF.plug((SSW[0], SSW[1], -z_ssw), (0, 0, -1), 5.0, 5.0, 12.0, 2.0),
           parent=None, material=MAT["rubber"], item=F + "33", side="L", lod="detail", group="frame",
           modelled="simplified", explode=(0.0, 0.0, -0.10), delay=0.3)

    # ============================================================ chain rollers (left)
    with pv.part("chain_rollers"):
        mm("geom.chain_roller.od")
    rtpl = "chain_roller"
    B.template(rtpl, FF.chain_roller((0, 0, 0), r_od, sp_len - 4.0, 12.2 + GAP))
    B.instances("chain_rollers", rtpl, ["chain_roller_upper", "chain_roller_lower"],
                [m_t(x, y, z_chain) for x, y in rollers], parent=None, material=MAT["roller"], item=F + "15", side="L",
                lod="exterior", explode=(0.0, 0.0, -0.16), delay=0.3, group="frame")
    hw("chain_roller_bolts", F + "14", [m_z((x, y, z_bolt_head), +1) for x, y in rollers], side="L",
       explode=(0.0, 0.0, 0.10), delay=0.2)
    hw("chain_roller_spacers", F + "16", [m_z((x, y, z_chain - sp_len / 2.0), +1) for x, y in rollers], side="L",
       lod="internal", explode=(0.0, 0.0, -0.12), delay=0.35)
    hw("chain_roller_washers", F + "17",
       [m_z((x, y, z_chain + sp_len / 2.0), +1) for x, y in rollers] + [m_z((x, y, z_boss0), +1) for x, y in rollers],
       side="L", explode=(0.0, 0.0, -0.14), delay=0.35)
    bolts_log += [{"id": f"FR1.chain_roller_{k}", "d": 8.0, "pitch": 1.25, "L": 38.0, "grip": sp_len + 2 * w8,
                   "thread_into": abs(z_boss0 - (-plate_inner(x, y))) + 1.0, "kind": "tapped"}
                  for k, (x, y) in enumerate(rollers)]

    # ============================================================ stop-switch bracket (RH)
    with pv.part("stop_switch_bracket"):
        mm("geom.stop_switch_bracket")
    sw_t = 3.0
    sh = FT.lobe_plate([(SSW[0], SSW[1]), (SSW[0] + 4.0, SSW[1] - 34.0)], 9.0, z_ssw, z_ssw + sw_t,
                       holes=[(SSW[0], SSW[1], 6.0 + HOLE)])
    sh = sh + FT.box((SSW[0] + 4.0, SSW[1] - 38.0, z_ssw + sw_t + 6.0), (14.0, 6.0, 12.0))
    B.part("stop_switch_bracket", sh, parent=None, material=MAT["plate"], item=F + "12", side="R", lod="detail",
           group="frame", modelled="simplified", explode=(0.0, 0.0, 0.14), delay=0.3)
    hw("stop_switch_screw", F + "13", [m_z((SSW[0], SSW[1], z_ssw + sw_t), +1)], side="R", explode=(0.0, 0.0, 0.18), delay=0.3)

    # ============================================================ footrests (415A)
    with pv.part("footrest_bracket_r"):
        PEG = mm("footrest.position_r")
        mm("rider.footpeg")
        FPV = mm("geom.footrest.pivot")
        drop = mm("geom.footrest.peg_centre_y_drop")
        peg_len, peg_w, peg_h = mm("geom.footrest.peg.length"), mm("geom.footrest.peg.width"), mm("geom.footrest.peg.height")
        bush_boss = mm("geom.footrest.bush.boss_od")
        PDL = mm("geom.pedal.pivot")
        raw("geom.footrest.bracket_bolts")
    pv.uses["footrest_bracket_l"] = dict(pv.uses["footrest_bracket_r"])
    bush = SP.resolve(SP.parse_std_spec("BUSH (10.2X25X19)", "09319-10033", "suzuki"))["dims"]
    wsh10 = SP.resolve(SP.parse_std_spec("WASHER (10.1X23X2.3)", "09160-10124", "suzuki"))["dims"]
    z_eye_out = z_out + float(bush["L"])
    pin_d = 10.0
    knuckle_od = 18.0
    # pin x / y from the CGI (geom.footrest.pivot: the peg is deployed in the side CGIs, pin above the bracket
    # bolts); footrest.position_r / rider.footpeg x / y conflict with it (meta.conflicts in geom_frame.py), their z
    # (peg centre, lateral) is kept
    PEG = [FPV[0], FPV[1] - drop, PEG[2]]
    pin_y = FPV[1]
    ear_t = 6.0
    ear_r = 10.0
    # peg pin: inner end of the peg (footrest.position_r z - length / 2) but never inboard of the bracket's
    # bolt-eye faces + knuckle radius (the ears stand outboard of the bracket body, as on the casting)
    pin_z = max(PEG[2] - peg_len / 2.0, z_eye_out + max(knuckle_od, 2 * ear_r) / 2.0 + 0.5)
    # with the pin pushed outboard, take the shortest peg inside geom.footrest.peg.length's tol (110 +- 12) that
    # keeps the peg centre nearest footrest.position_r z
    peg_len0 = peg_len
    peg_len = max(peg_len0 - 12.0, min(peg_len0, 2.0 * (PEG[2] - pin_z)))
    pv.uses["footrest_bracket_r"]["geom.footrest.peg.length_used"] = {
        "key": "geom.footrest.peg.length_used", "tag": "estimated", "tol": 12.0, "unit": "mm", "v": round(peg_len, 1),
        "src": f"geom.footrest.peg.length {peg_len0:.0f} +- 12, shortened inside its tol: peg centre z nearest "
               "footrest.position_r z with the pin at geom.footrest.pin_z"}
    pv.uses["footrest_bracket_r"]["geom.footrest.pin_z"] = {
        "key": "geom.footrest.pin_z", "tag": "estimated", "tol": 10.0, "unit": "mm", "v": round(pin_z, 2),
        "src": "max(footrest.position_r z - geom.footrest.peg.length / 2, bracket eye outer face + knuckle radius + 0.5): "
               f"peg centre z = {pin_z + peg_len / 2.0:.1f} mm (footrest.position_r z {PEG[2]:.0f} +- 25)"}
    with pv.part("footrest_bracket_r"):
        MCT_, MCB_ = mm("geom.brake.rear.mc.top"), mm("geom.brake.rear.mc.bottom")
        mc_r = mm("geom.brake.rear.mc.body_d") / 2.0
        s_pitch, s_top, s_off = mm("geom.brake.rear.mc.screw_pitch"), mm("geom.brake.rear.mc.screw_from_top"), \
            mm("geom.brake.rear.mc.screw_off")
        raw("geom.frame.rear_lower_plate.bolts")
    # rear master cylinder mounting arm (2026-12-17): the 019 / gy8 side CGIs show the MC outboard of the swingarm,
    # its ear screwed (558A-10, 2x M6x16 from outboard) to a black arm rising from the RH footrest bracket past the
    # pedal pivot.  The arm is the bracket's arm plate (same z, outer face z_eye_out) extended as a lobe strip from
    # the pedal-pivot lobe to the two screw bosses; screw positions = the rear_wheel package's MC frame
    # (rear_wheel_build._master_cylinder: Y = unit(top - bottom), X = (Y1, -Y0); screw at top + s_off X - y Y).
    # The MC ear (inboard face = MC axis z - body r) sits on the arm's outer face: geom.brake.rear.mc.* z is
    # z_eye_out + r (params/geom_rear_wheel.py).
    _yv = (MCT_[0] - MCB_[0], MCT_[1] - MCB_[1])
    _yl = math.hypot(*_yv)
    _Y = (_yv[0] / _yl, _yv[1] / _yl)
    _X = (_Y[1], -_Y[0])
    mc_screws = [(MCT_[0] + s_off * _X[0] - yy * _Y[0], MCT_[1] + s_off * _X[1] - yy * _Y[1]) for yy in (s_top, s_top + s_pitch)]
    if abs(MCT_[2] - mc_r - z_eye_out) > 0.3:
        raise ValueError(f"MC ear face z {MCT_[2] - mc_r:.2f} != footrest bracket outer face {z_eye_out:.2f}")
    pv.uses["footrest_bracket_r"]["geom.footrest.mc_arm"] = {
        "key": "geom.footrest.mc_arm", "tag": "estimated", "tol": 8.0, "unit": "mm",
        "v": [[round(a, 1) for a in p_] for p_ in mc_screws],
        "src": "MC mounting arm of the RH footrest bracket (415A ref 1): lobe strip pedal pivot -> 558A-10 screw bosses "
               "(r 11, M6 tapped), at the bracket arm plate z; CGI 019 / gy8 side views (black plate behind the MC)"}
    # pedal return spring (407A-7) geometry, shared by the bracket (post lobe) and the spring below: the spring
    # pulls the pedal's rear lever down (= pedal pad up, brake released); it hooks on the lever's underside 45 %
    # of the way from the pivot to the MC yoke pin and on a post straight below it on a lobe of the bracket plate
    with pv.part("footrest_bracket_r"):
        MCC_ = mm("geom.brake.rear.mc.clevis")
    _st = (MCC_[0] - MCT_[0]) * _Y[0] + (MCC_[1] - MCT_[1]) * _Y[1]
    pin_mc = (MCT_[0] + _st * _Y[0], MCT_[1] + _st * _Y[1])          # MC yoke pin: on the MC axis at the clevis station
    rod = (pin_mc[0] - PDL[0], pin_mc[1] - PDL[1])
    rod_t = 8.6
    _rl = math.hypot(*rod)
    _dn = (rod[1] / _rl, -rod[0] / _rl) if rod[0] < 0 else (-rod[1] / _rl, rod[0] / _rl)   # lever normal pointing down
    if _dn[1] > 0:
        _dn = (-_dn[0], -_dn[1])
    SPRING_HOOK = (PDL[0] + 0.45 * rod[0] + _dn[0] * (rod_t / 2.0 + 0.1), PDL[1] + 0.45 * rod[1] + _dn[1] * (rod_t / 2.0 + 0.1))
    SPRING_POST = (SPRING_HOOK[0], SPRING_HOOK[1] - 24.0)
    for s, sd, it in ((1, "r", FR + "1"), (-1, "l", FR + "2")):
        extra = [(PDL[0], PDL[1]), SPRING_POST] if s > 0 else []
        sh = FF.footrest_bracket(eyes=FRB, eye_od=bush_boss, bush_od=float(bush["D"]) + GAP, z_in=z_out, z_out=z_eye_out,
                                 arm_t=8.0, pivot=(PEG[0], pin_y, s * pin_z), ear_gap=peg_w + 1.0, ear_t=ear_t, ear_r=ear_r,
                                 pin_hole=pin_d + HOLE, extra_lobes=extra, side=s)
        if s > 0:                                                # master-cylinder arm (see above)
            sh = sh + FT.lobe_plate([(PDL[0], PDL[1])] + mc_screws, 11.0, z_eye_out - 8.0, z_eye_out)
            for (x_, y_) in mc_screws:                           # M6 tapped (thread modelled at the major d + 0.2)
                sh = sh - FT.cyl((x_, y_, z_eye_out - 9.0), (x_, y_, z_eye_out + 1.0), 6.0 + 0.2)
            # relief for the rear-lower engine bolt end (on PLATE,ENG MTG,REAR RH)
            sh = sh - FT.cyl((RL[0], RL[1], z_out - 5.0), (RL[0], RL[1], z_eye_out + 5.0), 26.0)
        # pocket on the inner face over the rear engine-plate bolt heads (8 mm, head top z_out + plate + head)
        for (x_, y_) in (RPB if s > 0 else []):          # (engine plate + bolts: right side only)
            sh = sh - FT.cyl((x_, y_, s * (z_out - 1.0)), (x_, y_, s * (z_eye_out - 8.0 + 3.0)), 22.0)
        if s > 0:
            # post for the brake-pedal return spring (407A-7), up to the pedal's rod-lever level (MC axis z)
            sh = sh + FT.cyl((SPRING_POST[0], SPRING_POST[1], z_eye_out - 1.0),
                             (SPRING_POST[0], SPRING_POST[1], MCT_[2] + 4.0), 5.0)
        if s > 0:                                                # brake-pedal shaft (pedal retained by washer + cotter pin)
            sh = sh + FT.cyl((PDL[0], PDL[1], z_eye_out - 1.0), (PDL[0], PDL[1], z_eye_out + 18.0 + 2.3 + 6.0),
                             mm("geom.pedal.shaft_d"))
            zc_ = z_eye_out + 18.0 + 2.3 + 2.5                   # cotter-pin cross hole (407A-9, d 3)
            sh = sh - FT.cyl((PDL[0], PDL[1] + 12.0, zc_), (PDL[0], PDL[1] - 12.0, zc_), 3.4)
        B.part(f"footrest_bracket_{sd}", sh, parent=None, material=MAT["cast"], item=it, side=sd.upper(), lod="exterior",
               group="controls", modelled="simplified", explode=(0.0, -0.04, s * 0.16), delay=0.15)
    # bushes (rubber), washers, bolts 10x50
    bush_m, wsh_m, bolt_m = [], [], []
    for s in (1, -1):
        for x, y in FRB:
            bush_m.append(m_z((x, y, s * z_out), s))
            wsh_m.append(m_z((x, y, s * z_eye_out), s))
            bolt_m.append(m_z((x, y, s * (z_eye_out + float(wsh10["h"]))), s))
    hw("footrest_bushes", FR + "10", bush_m, side="LR", lod="internal", explode=(0.0, -0.04, 0.0), delay=0.3)
    hw("footrest_washers", FR + "9", wsh_m, side="LR", explode=(0.0, -0.06, 0.0), delay=0.25)
    hw("footrest_bracket_bolts", FR + "8", bolt_m, side="LR", explode=(0.0, -0.08, 0.0), delay=0.2)
    grip_fr = float(bush["L"]) + float(wsh10["h"])
    bolts_log += [{"id": "FR1.footrest_bracket", "d": 10.0, "pitch": 1.25, "L": 50.0, "grip": grip_fr,
                   "thread_into": cr_od, "kind": "tapped"}]
    # pegs, pins, cotter pins, springs
    for s, sd, it in ((1, "r", FR + "3"), (-1, "l", FR + "4")):
        nd = f"footrest_{sd}"
        pv.uses[nd] = dict(pv.uses["footrest_bracket_r"])
        sh = FF.folding_peg(pivot=(PEG[0], pin_y, s * pin_z), width=peg_w, length=peg_len, height=peg_h, drop=drop,
                            knuckle_od=knuckle_od, knuckle_len=peg_w - 1.0, bore=pin_d + HOLE, side=s)
        # recess in the knuckle for the return spring (415A-7, coil 16 OD x 14 on the pin)
        sh = sh - FT.cyl((PEG[0] + 7.0 - 1.5, pin_y, s * pin_z), (PEG[0] + 7.0 + 14.0 + 1.5, pin_y, s * pin_z), 17.0)
        B.part(nd, sh, parent=None, material=MAT["black"], item=it, side=sd.upper(), lod="exterior", group="controls",
               modelled="simplified", explode=(0.0, 0.02, s * 0.30), delay=0.05)
    pin_len = peg_w + 1.0 + 2 * ear_t + 8.0
    pin_tpl = "footrest_pin"
    B.template(pin_tpl, FF.clevis_pin((0, 0, 0), (0, 0, -1), pin_d, pin_len, 15.0, 3.0, cross_hole=(pin_len - 4.0, 2.4)))
    x_ph = PEG[0] + (peg_w + 1.0) / 2.0 + ear_t
    pv.uses["footrest_pins"] = {"pin": {"key": "fiche:415A-5", "tag": "estimated", "tol": 5.0,
                                        "src": "PIN 09200-10013: d 10 decoded from 09200-10xxx; length = ear span + 8"}}
    B.instances("footrest_pins", pin_tpl, ["footrest_pin_r", "footrest_pin_l"],
                [[[0, 0, 1, x_ph], [1, 0, 0, pin_y], [0, 1, 0, s * pin_z], [0, 0, 0, 1]] for s in (1, -1)],
                parent=None, material=MAT["pin"],
                item=FR + "5", side="LR", lod="detail", explode=(0.10, 0.0, 0.0), delay=0.2, group="controls")
    ctpl = "cotter_pin_2x20"
    B.template(ctpl, FF.cotter_pin((0, 0, 0), (0, 0, -1), 2.0, 20.0))
    x_cp = x_ph - pin_len + 4.0
    pv.uses["footrest_cotter_pins"] = {"c": {"key": "fiche:415A-6", "tag": "estimated", "tol": 0.5,
                                             "src": "04111-2020A: Suzuki 04111-ddLL cotter pin, d 2.0 x L 20"}}
    B.instances("footrest_cotter_pins", ctpl, ["footrest_cotter_pin_r", "footrest_cotter_pin_l"],
                [m_dir((x_cp, pin_y + 6.0, s * pin_z), (0, -1, 0)) for s in (1, -1)], parent=None, material=MAT["pin"],
                item=FR + "6", side="LR", lod="detail", explode=(-0.06, 0.0, 0.0), delay=0.3, group="controls")
    sp_tpl = "footrest_spring"
    B.template(sp_tpl, FF.coil_spring((0, 0, 0), (0, 0, 1), 16.0, 1.6, 14.0, 5.0))
    pv.uses["footrest_springs"] = {"s": {"key": "fiche:415A-7", "tag": "estimated", "tol": 3.0,
                                         "src": "SPRING 09448-15004 (peg return): torsion coil on the pin, 16 OD x 14 "
                                                "(simplified as a helical coil)"}}
    B.instances("footrest_springs", sp_tpl, ["footrest_spring_r", "footrest_spring_l"],
                [m_dir((PEG[0] + 7.0, pin_y, s * pin_z), (-1, 0, 0)) for s in (1, -1)], parent=None,
                material=MAT["spring"], item=FR + "7", side="LR", lod="internal", explode=(0.0, 0.05, 0.0), delay=0.4,
                group="controls")

    # pillion brackets, bars, pins, E-rings, springs, balls
    with pv.part("pillion_bracket_r"):
        PP = mm("geom.pillion.pivot")
        pb_len = mm("geom.pillion.peg.length")
        raw("geom.pillion.bracket_bolts")
    pv.uses["pillion_bracket_l"] = dict(pv.uses["pillion_bracket_r"])
    pb_t = 6.0
    z_pb_out = zp + tab_t / 2.0 + pb_t
    pk_od = 16.0 * 1.15                                    # FF.bar_peg knuckle OD
    # Estimated bend beyond the swingarm and chain buffer (outer Z 129 mm).
    offset = 40.0
    PPz = max(PP[2], z_pb_out + offset + pk_od / 2.0 + 0.5)         # pin clear of the bracket plate
    pv.uses["pillion_bracket_r"]["geom.pillion.pivot_z"] = {
        "key": "geom.pillion.pivot_z", "tag": "estimated", "tol": 15.0, "unit": "mm", "v": round(PPz, 2),
        "src": "max(geom.pillion.pivot z, bracket outer face + 40 mm estimated offset + peg knuckle radius + 0.5): the bracket sits on the "
               "pillion tab on the seat stay's outer side"}
    for s, sd, it in ((1, "r", FR + "11"), (-1, "l", FR + "12")):
        sh = FF.pillion_bracket(holes=PBB, pivot=(PP[0], PP[1], s * PPz), t=pb_t, z_out=z_pb_out, ear_gap=26.0, ear_t=5.0,
                                ear_r=9.0, hole_d=8.0 + HOLE, pin_hole=8.0 + HOLE, side=s, offset=offset)
        if s > 0:                                          # muffler mount C (163A ref 15 bolt 8x30) through the bracket
            for mnt in MMT:
                if "pillion" in mnt["on"]:
                    sh = sh - FT.cyl((mnt["p"][0], mnt["p"][1], z_pb_out + 1.0), (mnt["p"][0], mnt["p"][1], z_pb_out - pb_t - 1.0),
                                     8.0 + HOLE)
        B.part(f"pillion_bracket_{sd}", sh, parent=None, material=MAT["black"], item=it, side=sd.upper(),
               lod="exterior", group="controls", modelled="simplified", explode=(0.0, 0.0, s * 0.14), delay=0.15)
    hw("pillion_bracket_bolts", FR + "13", [m_z((x, y, s * z_pb_out), s) for s in (1, -1) for x, y in PBB], side="LR",
       explode=(0.0, 0.0, 0.0), delay=0.2)
    bolts_log += [{"id": "FR1.pillion_bracket", "d": 8.0, "pitch": 1.25, "L": 20.0, "grip": pb_t,
                   "thread_into": tab_t + 7.0, "kind": "tapped"}]
    for s, sd, it in ((1, "r", FR + "14"), (-1, "l", FR + "15")):
        nd = f"pillion_footrest_{sd}"
        pv.uses[nd] = dict(pv.uses["pillion_bracket_r"])
        sh = FF.bar_peg(pivot=(PP[0], PP[1], s * PPz), length=pb_len, od=16.0, knuckle_w=25.0, bore=8.0 + HOLE, side=s)
        # detent bore (ball 415A-19 + spring 415A-18) parallel to the pin, 8 mm outboard of it, open at the
        # knuckle's front face: the ball presses on the front ear's inner face
        sh = sh - FT.cyl((PP[0] + 13.5, PP[1], s * (PPz + 8.0)), (PP[0] - 5.0, PP[1], s * (PPz + 8.0)), 7.2)
        B.part(nd, sh, parent=None, material=MAT["cast"], item=it, side=sd.upper(), lod="exterior", group="controls",
               modelled="simplified", explode=(0.0, 0.0, s * 0.28), delay=0.05)
    ptpl = "pillion_pin"
    pin_sh = FF.clevis_pin((0, 0, 0), (0, 0, -1), 8.0, 26.0 + 10.0 + 6.0, 12.0, 2.5, cross_hole=None)
    pin_sh = pin_sh - FF.ring((0, 0, -40.05), (0, 0, 1), 9.0, 6.0, 1.2)         # E-ring groove (d 6) 38.85-40.05 from the head
    B.template(ptpl, pin_sh)
    pv.uses["pillion_pins"] = {"p": {"key": "fiche:415A-16", "tag": "estimated", "tol": 4.0,
                                     "src": "PIN 09208-08011: d 8 decoded from 09208-08xxx; length = clevis span + E-ring groove"}}
    B.instances("pillion_pins", ptpl, ["pillion_pin_r", "pillion_pin_l"],
                [m_dir((PP[0] + 18.0, PP[1], s * PPz), (-1, 0, 0)) for s in (1, -1)], parent=None, material=MAT["pin"],
                item=FR + "16", side="LR", lod="detail", explode=(0.08, 0.0, 0.0), delay=0.2, group="controls")
    etpl = "e_ring_8"
    B.template(etpl, FF.ring((0, 0, 0), (0, 0, 1), 15.0, 6.0, 0.9))
    pv.uses["pillion_e_rings"] = {"e": {"key": "fiche:415A-17", "tag": "estimated", "tol": 1.0,
                                        "src": "E RING 08332-1106B on the 8 mm pin groove (DIN 6799 size 6: d1 6, OD ~15)"}}
    B.instances("pillion_e_rings", etpl, ["pillion_e_ring_r", "pillion_e_ring_l"],
                [m_dir((PP[0] - 21.0, PP[1], s * PPz), (1, 0, 0)) for s in (1, -1)], parent=None, material=MAT["spring"],
                item=FR + "17", side="LR", lod="detail", explode=(-0.06, 0.0, 0.0), delay=0.3, group="controls")
    stpl = "pillion_spring"
    B.template(stpl, FF.coil_spring((0, 0, 0), (0, 0, 1), 6.0, 0.8, 10.0, 7.0))
    btpl = "detent_ball_7"
    B.template(btpl, bd.Solid.make_sphere(3.5))
    pv.uses["pillion_springs"] = {"s": {"key": "fiche:415A-18", "tag": "estimated", "tol": 2.0,
                                        "src": "SPRING 09440-05005 detent spring (OD ~6) behind the ball in the bar knuckle"}}
    pv.uses["pillion_balls"] = {"b": {"key": "fiche:415A-19", "tag": "estimated", "tol": 0.5,
                                      "src": "BALL 06111-07004: detent ball d 7 (06111-07 pattern)"}}
    B.instances("pillion_springs", stpl, ["pillion_spring_r", "pillion_spring_l"],
                [m_dir((PP[0] + 6.0, PP[1], s * (PPz + 8.0)), (1, 0, 0)) for s in (1, -1)], parent=None,
                material=MAT["spring"], item=FR + "18", side="LR", lod="internal", explode=(0.0, -0.04, 0.0), delay=0.4,
                group="controls")
    B.instances("pillion_balls", btpl, ["pillion_ball_r", "pillion_ball_l"],
                [m_t(PP[0] + 9.4, PP[1], s * (PPz + 8.0)) for s in (1, -1)], parent=None,
                material=MAT["pin"], item=FR + "19", side="LR", lod="internal", explode=(0.0, -0.06, 0.0), delay=0.45,
                group="controls")

    # ============================================================ side stand (407A, left)
    with pv.part("side_stand"):
        mm("geom.stand.pivot")
        FOOT = mm("geom.stand.foot_retracted")
        leg_od = mm("geom.stand.leg_od")
        raw("layout.side.sidestand")
    z_sb0, z_sb1 = z_tab_in - stand_tab_t, z_tab_in - stand_tab_t - stand_boss_l
    sh = FF.side_stand(pivot=SPV, foot=FOOT, boss_od=28.0, boss_z0=z_sb0 - GAP, boss_z1=z_sb1, leg_od=leg_od,
                       bore=10.0 + HOLE, foot_size=(70.0, 6.0, 34.0), head_clear_d=24.0)
    B.part("side_stand", sh, parent=None, material=MAT["stand"], item=ST + "1", side="L", lod="exterior",
           group="controls", modelled="simplified", explode=(0.0, -0.10, -0.20), delay=0.05)
    hw("side_stand_bolt", ST + "4", [m_z((SPV[0], SPV[1], z_sb1), -1)], side="L", explode=(0.0, 0.0, -0.30), delay=0.1)
    hw("side_stand_nut", ST + "5", [m_z((SPV[0], SPV[1], z_tab_in), +1)], side="L", explode=(0.0, 0.0, 0.08), delay=0.1)
    bolts_log += [{"id": "FR1.side_stand", "d": 10.0, "pitch": 1.25, "L": 30.0, "grip": stand_boss_l + stand_tab_t,
                   "nut_m": m10}]
    shanks += [("side_stand_bolt", SPV, z_sb1, z_tab_in)]
    hk = (SPV[0] + (FOOT[0] - SPV[0]) * 0.35, SPV[1] + (FOOT[1] - SPV[1]) * 0.35 - leg_od / 2.0 - 14.0,   # 1 mm under the tab
          (z_sb0 + z_sb1) / 2.0 + (FOOT[2] - (z_sb0 + z_sb1) / 2.0) * 0.35)
    anchor1 = (hook_p1[0] - 1.5, hook_p1[1], hook_p1[2])   # hook leg ends at the frame's spring stud (stand_hook)
    sp_ax = [anchor1[i] - hk[i] for i in range(3)]
    sp_L = math.sqrt(sum(c * c for c in sp_ax))
    sp_hl = min(12.0, 0.18 * sp_L)                       # FF.extension_spring hook-leg length (outer spring)
    in_a = tuple(hk[i] + sp_ax[i] / sp_L * sp_hl for i in range(3))
    in_b = tuple(anchor1[i] - sp_ax[i] / sp_L * sp_hl for i in range(3))
    pv.uses["side_stand_spring_outer"] = {"s": {"key": "fiche:407A-2", "tag": "estimated", "tol": 5.0,
                                                "src": "SPRING 09443-12045 (stand return, outer): extension spring, "
                                                       "hooks on the stand tab and a frame hook (12 OD)"}}
    pv.uses["side_stand_spring_inner"] = {"s": {"key": "fiche:407A-3", "tag": "estimated", "tol": 5.0,
                                                "src": "SPRING 09443-19010 (stand return, inner): nested in the outer"}}
    B.part("side_stand_spring_outer", FF.extension_spring(hk, anchor1, 12.0, 1.8), parent=None, material=MAT["spring"],
           item=ST + "2", side="L", lod="detail", group="controls", modelled="simplified", explode=(0.0, -0.14, -0.20),
           delay=0.1)
    B.part("side_stand_spring_inner", FF.extension_spring(in_a, in_b, 7.0, 1.2, hook=False),
           parent=None, material=MAT["spring"], item=ST + "3", side="L", lod="internal", group="controls",
           modelled="simplified", explode=(0.0, -0.16, -0.20), delay=0.15)

    # ============================================================ brake pedal (407A, right)
    with pv.part("brake_pedal"):
        mm("geom.pedal.pivot")
        TIP = mm("geom.pedal.tip")
        shaft = mm("geom.pedal.shaft_d")
        below = mm("controls.brake_pedal.top_below_peg")
        raw("controls.brake_pedal.side")
        MCC = mm("geom.brake.rear.mc.clevis")
        mm("geom.brake.rear.mc.top"), mm("geom.brake.rear.mc.bottom")
        mm("geom.footrest.pivot")
    pad = (36.0, 14.0, 40.0)
    peg_top = (pin_y - drop) + peg_h / 2.0                 # peg body centre + half height
    tip_y = pv.derived("geom.pedal.tip_y", peg_top - below - pad[1] / 2.0,
                       ["footrest.position_r", "geom.footrest.pivot", "geom.footrest.peg.height",
                        "controls.brake_pedal.top_below_peg"],
                       "peg top - top_below_peg - pad height / 2", tol=6.0)
    pb0, pb1 = z_eye_out + GAP, z_eye_out + 18.0
    zc_b = (pb0 + pb1) / 2.0
    # rear (rod) arm: from the boss straight back to the master-cylinder yoke pin.  The pin is on the MC axis at
    # the clevis station (rear_wheel_build._master_cylinder), z = MC axis z; the eye (OD 12, 8.6 wide, bore 8.4
    # for the 8 mm yoke pin) sits in the yoke slot (9 wide, rear_caliper.pedal_master_cylinder).
    rod_w = rod_t
    ez = MCT_[2]
    pv.uses["brake_pedal"]["geom.pedal.rod_arm"] = {
        "key": "geom.pedal.rod_arm", "tag": "estimated", "tol": 6.0, "unit": "mm",
        "v": [round(rod[0], 1), round(rod[1], 1), round(ez, 2)],
        "src": "pedal pivot (geom.pedal.pivot) -> MC yoke pin (geom.brake.rear.mc.clevis projected on the MC axis); "
               "CGI: the pedal's rear lever ends in the MC yoke (019 / gy8 side views)"}
    rod_mid = [(PDL[0] + rod[0] * 0.5, PDL[1] + rod[1] * 0.5, ez)]
    # front arm: drops forward from the boss, runs under the peg clevis (ear bottom pin_y - 2.4 ear_r) and the
    # peg body, then rises outboard to the pad ahead of the peg (CGI: pedal pad px 1142-1168 ahead of the peg)
    arm_t = 12.0
    y_run = min(pin_y - 2.4 * ear_r, peg_top - peg_h) - arm_t / 2.0 - 2.0
    x_ear_f = PEG[0] + (peg_w + 1.0) / 2.0 + ear_t           # front ear's front face
    x_ear_r = PEG[0] - (peg_w + 1.0) / 2.0 - ear_t           # rear ear's rear face
    run = [(x_ear_r - 4.0, y_run, zc_b), (x_ear_f + 6.0, y_run, zc_b)]
    sh = FF.brake_pedal(pivot=PDL, tip=(TIP[0], tip_y, TIP[2]), boss_od=26.0, boss_z0=pb0, boss_z1=pb1,
                        bore=shaft + HOLE, arm_w=12.0, arm_t=arm_t, pad=pad, rod_arm=rod,
                        rod_path=(rod_mid, ez), rod_t=rod_t, rod_w=rod_w, arm_path=run, arm_bends=[10.0, 20.0],
                        eye_od=12.0, eye_bore=8.0 + 0.4)
    B.part("brake_pedal", sh, parent=None, material=MAT["pedal"], item=ST + "6", side="R", lod="exterior",
           group="controls", modelled="simplified", explode=(0.10, 0.0, 0.22), delay=0.05,
           extra={"pedalTopMm": round(tip_y + pad[1] / 2.0, 2), "pegTopMm": round(peg_top, 2)})
    hw("brake_pedal_washer", ST + "8", [m_z((PDL[0], PDL[1], pb1), +1)], side="R", explode=(0.0, 0.0, 0.28), delay=0.15)
    pv.uses["brake_pedal_cotter_pin"] = {"c": {"key": "fiche:407A-9", "tag": "estimated", "tol": 0.5,
                                               "src": "04111-3025A: Suzuki 04111-ddLL cotter pin, d 3.0 x L 25"}}
    B.part("brake_pedal_cotter_pin", FF.cotter_pin((PDL[0], PDL[1] + 12.5, pb1 + 2.3 + 2.5), (0, -1, 0), 3.0, 25.0),
           parent=None, material=MAT["pin"], item=ST + "9", side="R", lod="detail", group="controls",
           explode=(0.0, 0.06, 0.30), delay=0.2)
    pv.uses["brake_pedal_spring"] = {"s": {"key": "fiche:407A-7", "tag": "estimated", "tol": 5.0,
                                           "src": "SPRING 09443-11030 (pedal return): extension spring from the pedal's "
                                                  "rear lever (underside) down to a post on the RH footrest bracket: "
                                                  "pulls the lever down = pad up"}}
    sp_a = (SPRING_HOOK[0], SPRING_HOOK[1], ez)
    sp_b = (SPRING_POST[0], SPRING_POST[1] + 2.5 + 0.1, ez)                         # hook leg on the post's top side
    B.part("brake_pedal_spring", FF.extension_spring(sp_a, sp_b, 9.0, 1.3), parent=None, material=MAT["spring"],
           item=ST + "7", side="R", lod="detail", group="controls", modelled="simplified", explode=(0.0, -0.06, 0.24),
           delay=0.2)

    # ============================================================ battery holder, tool holder (401A)
    with pv.part("battery_holder"):
        BP = mm("battery.position")
        bl_, bw_, bh_ = mm("battery.length"), mm("battery.width"), mm("battery.height")
        wall, lip = mm("geom.battery_holder.wall"), mm("geom.battery_holder.lip")
    BP = [BP[0] + dbx, BP[1], BP[2]]
    pv.uses["battery_holder"]["geom.battery_holder.x"] = {
        "key": "geom.battery_holder.x", "tag": "estimated", "tol": 60.0, "v": round(BP[0], 1), "unit": "mm",
        "src": f"battery.position x moved {dbx:+.0f} mm so the tray clears the rear-shock reservoir (swingarm_shock GLB)"}
    # keep the battery envelope clear of the right seat stay (z shift inside battery.position tol 60): bz above
    pv.uses["battery_holder"]["geom.battery_holder.z"] = {
        "key": "geom.battery_holder.z", "tag": "estimated", "tol": 60.0, "v": round(bz, 1), "unit": "mm",
        "src": f"battery.position z {BP[2]:.0f} moved to {bz:.1f} so the tray clears the right seat stay"}
    tray_c = (BP[0], BP[1], bz)
    # straps up the outboard side of the right wall to the frame's battery tabs (pad 2 mm against the tab)
    top_y = BP[1] + bh_ / 2.0
    tabs = []
    for x, ys, yh in batt_tabs:
        y0 = BP[1] - bh_ / 2.0 - wall
        y1 = yh + 8.0                                      # strap top: 1 mm below the rail's underside
        tabs.append(((x, (y0 + y1) / 2.0, z_st), (18.0, y1 - y0, wall)))
        tabs.append(((x, yh, (z_st + wall / 2.0 - 0.5 + z_bt0) / 2.0), (18.0, 16.0, z_bt0 - (z_st + wall / 2.0 - 0.5))))
    sh = FF.battery_tray(centre=tray_c, size=(bl_ + 2 * GAP, bh_, bw_ + 2 * GAP), wall=wall, floor=wall, lip=lip,
                         tabs=tabs)
    for x, ys, yh in batt_tabs:                            # moulded-in nut: tapped hole (minor dia)
        sh = sh - FT.cyl((x, yh, z_bt0 + 0.5), (x, yh, z_st - wall), 5.0)
    tray_top = BP[1] - bh_ / 2.0 + lip                     # tray wall top (FF.battery_tray)
    z_fw = bw_ / 2.0 + GAP + wall                          # tray side wall outer face (|z - bz|)
    for sz in (-1, 1):                                     # fitting-plate bolts (ref 30) into the side walls
        sh = sh - FT.cyl((BP[0], tray_top - 6.0, bz + sz * (z_fw + 1.0)), (BP[0], tray_top - 6.0, bz + sz * (z_fw - wall - 1.0)), 5.0)
    xf = BP[0] + bl_ / 2.0 + wall                          # front wall: hole for the front bolt (ref 27, moulded nut)
    sh = sh - FT.cyl((xf + 2.0, BP[1] - bh_ / 2.0 + 10.0, bz), (xf - wall - 2.0, BP[1] - bh_ / 2.0 + 10.0, bz), 5.0)
    B.part("battery_holder", sh, parent=None, material=MAT["plastic"], item=F + "23", side="C", lod="detail",
           group="electrical", modelled="simplified", explode=(-0.06, 0.20, 0.0), delay=0.2)
    wsh_b = SP.resolve(SP.parse_std_spec(B.items[F + "25"][1]["oemName"], B.items[F + "25"][1]["partNo"], "suzuki"))["dims"]
    z_bw1 = z_bt1 + float(wsh_b.get("h", 8.0))
    hw("battery_holder_bolts", F + "24", [m_dir((x, yh, z_bw1), (0, 0, -1)) for x, ys, yh in batt_tabs],
       side="R", explode=(0.0, 0.0, 0.16), delay=0.2)
    hw("battery_holder_washers", F + "25", [m_z((x, yh, z_bt1), +1) for x, ys, yh in batt_tabs],
       side="R", explode=(0.0, 0.0, 0.12), delay=0.25)
    cush = [(BP[0] - bl_ / 3.0, bz), (BP[0] + bl_ / 3.0, bz - bw_ / 4.0), (BP[0] + bl_ / 3.0, bz + bw_ / 4.0)]
    hw("battery_cushions", F + "26", [m_dir((x, BP[1] - bh_ / 2.0, z), (0, -1, 0)) for x, z in cush], side="C",
       lod="internal", explode=(0.0, 0.10, 0.0), delay=0.3)
    # fitting plate over the battery top, side flanges down over the tray walls, bolts 6x10 into the walls;
    # bolt 6x16 + spacer: tray front face
    pl_sh = FT.box((BP[0], top_y + 1.5, bz), (30.0, 3.0, 2 * (z_fw + 3.0)))
    fl_y0 = tray_top - 12.0
    for sz in (-1, 1):
        pl_sh = pl_sh + FT.box((BP[0], (fl_y0 + top_y + 3.0) / 2.0, bz + sz * (z_fw + 1.5)), (30.0, top_y + 3.0 - fl_y0, 3.0))
        pl_sh = pl_sh - FT.cyl((BP[0], tray_top - 6.0, bz + sz * (z_fw + 4.0)), (BP[0], tray_top - 6.0, bz + sz * (z_fw - 1.0)),
                               6.0 + HOLE)
    B.part("battery_fitting_plate", pl_sh, parent=None, material=MAT["plate"], item=F + "29", side="C", lod="detail",
           group="electrical", modelled="simplified", explode=(0.0, 0.34, 0.0), delay=0.25)
    hw("battery_fitting_bolts", F + "30",
       [m_z((BP[0], tray_top - 6.0, sz * (z_fw + 3.0) + bz), sz) for sz in (-1, 1)], side="C",
       explode=(0.0, 0.36, 0.0), delay=0.3)
    xf = BP[0] + bl_ / 2.0 + wall
    hw("battery_holder_front_bolt", F + "27", [m_dir((xf + 7.5, BP[1] - bh_ / 2.0 + 10.0, bz), (-1, 0, 0))],
       side="C", explode=(0.10, 0.20, 0.0), delay=0.3)
    hw("battery_holder_spacer", F + "28", [m_dir((xf, BP[1] - bh_ / 2.0 + 10.0, bz), (-1, 0, 0))], side="C",
       lod="internal", explode=(0.08, 0.20, 0.0), delay=0.35)
    with pv.part("tool_holder"):
        raw("geom.tool_holder")
    tc[2] = zt
    tc[1] = yt - tod / 2.0
    pv.uses["tool_holder"]["geom.tool_holder.placed"] = {
        "key": "geom.tool_holder.placed", "tag": "estimated", "tol": 40.0, "unit": "mm",
        "v": [round(c, 1) for c in tc],
        "src": "geom.tool_holder centre moved (inside its tol) under the right seat rail: tube top 8 mm below the "
               "rail axis at its front end, axis 31 mm inboard of the rail axis (clears the rail and the right seat stay)"}
    sh = FF.tool_tube(centre=tc, length=tl, od=tod, wall=2.0)
    for x, ys in tool_tabs:                                # ears up to the frame tabs (bolt plane z_ear)
        yb = tc[1] + math.sqrt((tod / 2.0) ** 2 - 6.5 ** 2) - 0.5
        sh = sh + FT.box((x, (yb + ys + 6.0) / 2.0, z_ear), (18.0, ys + 6.0 - yb, 12.0))
        sh = sh - FT.cyl((x, ys + 6.5, z_ear), (x, yb - 2.0, z_ear), 5.0)          # moulded-in nut (minor dia)
    B.part("tool_holder", sh, parent=None, material=MAT["plastic"], item=F + "20", side="R", lod="detail",
           group="frame", modelled="simplified", explode=(-0.10, -0.10, 0.10), delay=0.2)
    B.part("tool_holder_cap", FF.cap((tc[0] + tl / 2.0 - 8.0, tc[1], zt), (1, 0, 0), tod + 3.0, 14.0, 1.5, skirt_id=tod + 0.2),
           parent=None, material=MAT["rubber"], item=F + "21", side="R", lod="detail", group="frame",
           modelled="simplified", explode=(-0.18, -0.10, 0.10), delay=0.25)
    hw("tool_holder_bolts", F + "22", [m_dir((x, ys + 10.0, z_ear), (0, -1, 0)) for x, ys in tool_tabs], side="R",
       explode=(0.0, 0.08, 0.0), delay=0.3)

    # welded nuts (401A ref 2, componentOf the frame) are part of the frame body: alias, no node
    man_path, man = B.write({
        "rig": rig, "bolts": bolts_log, "shanks": [{"node": n, "xy": [p[0], p[1]], "z0": a, "z1": b} for n, p, a, b in shanks],
        "notModelled": NOT_MODELLED, "aliases": {F + "2": "frame"},
        "layout": {"z_out": z_out, "z_rail": z_rail, "z_pivot_plate_in": z_piv_in, "z_pivot_plate_out": z_pp_out,
                   "z_pivot_boss_out": z_boss_out, "cradle_bottom_y": y_bot, "rail_centre_y": y_c, "rail_radius": Rc,
                   "arc_centre": [cx, cy], "front_lower": FL, "rollers": rollers, "peg_pin": [PEG[0], pin_y, pin_z],
                   "peg_top": peg_top, "pedal_top": tip_y + pad[1] / 2.0, "head_tube": [on_axis(t_bot), on_axis(t_top)],
                   "stand_pivot": SPV, "joggle_x": [x_j0, x_j1]},
        "glb": "public/models/dr650se_frame.glb", "checks": checks,
    })
    return man_path, man


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "build", "cad", "dr650se", "frame")
    path, man = build(out)
    print(f"{path}: {len(man['parts'])} parts, {len(man['groups'])} groups, {len(man['templates'])} templates, "
          f"{man['seconds']} s; fuse {man['checks']['fuse']}")
