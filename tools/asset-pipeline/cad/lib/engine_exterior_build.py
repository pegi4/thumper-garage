"""Shared engine-exterior build (MODELING-PLAN 5.2 step 7): crankcase halves, side covers (clutch / oil filter,
magneto, sprocket, gear shift), finned cylinder, cylinder head + cam housing, inspection caps, spark plugs, plugs,
intake pipe + clamp, oil pipe + unions, starter motor, breather cover and the catalogue hardware.

A bike script (cad/dr650se/engine_exterior.py) supplies `cfg`:
    bike, maker, assembly, keys (role -> parameter key), nodes (role -> node name), items (node -> catalogue item),
    mat (role -> materials.js name), explode (node / hardware role -> app vector, m), std (item -> (spec, tag, tol,
    why)) for the hardware whose size the catalogue name does not print, frameManifest (the frame package's
    manifest: frame keep-outs and the engine-mount faces come from its layout + the frame parameters).
Every dimension comes from a ParamView lookup through the role map (provenance per node in the manifest);
`pv.derived` records the design values computed here (formula + inputs + propagated tol).  Literals are
construction clearances (HOLE, GAP), cosmetic radii and proportions of the small parts (engine_parts.py).

Frames: parts hang under `rig_engine` (origin = crank centre, app axes).  Case / covers / starter / pipes are built
in ENGINE-LOCAL app axes (mm from the crank); cylinder, head, cam housing and the head pad in the CYLINDER FRAME of
engine_cylinder.py (X = w forward across the bore axis, Y = s along the axis, Z = z) and placed with m_rz(-tilt).
Internal clearances reserved for the internals package: bore + liner spigot, piston path into the crank chamber,
crank-web swing radius (web_dia / 2 + clearance) over the web stack, main-bearing seats, cam-chain tunnel (case,
cylinder, head), crank and cam sprocket discs, valve-train cavity, gearbox cavity (main shaft / countershaft).
Every fastener drills its own hole (nominal d + 0.2, threads not modelled) in the parts it passes through, so
the parts touch without interpenetrating (FR3) and the float check sees them connected.
"""
from __future__ import annotations

import math
import os

import build123d as bd

from . import engine_case as EC
from . import engine_cylinder as ECY
from . import engine_parts as EP
from . import frame_tubes as FT
from . import std_parts as SP
from .front_wheel_build import REPO, Builder, m_mul, m_rx, m_rz, m_t

HOLE = 0.5            # bolt-hole clearance on diameter (mm)
DRILL = 0.2           # shank clearance of a fastener drilled into a part (threads not modelled)
GAP = 0.5             # clearance kept from frame members (mm)


def m_frame(p, xdir, zdir):
    """Matrix with origin p, local x along xdir (orthogonalised), local z along zdir."""
    zl = math.sqrt(sum(c * c for c in zdir))
    z = [c / zl for c in zdir]
    d = sum(xdir[i] * z[i] for i in range(3))
    x = [xdir[i] - d * z[i] for i in range(3)]
    xl = math.sqrt(sum(c * c for c in x))
    x = [c / xl for c in x]
    y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
    return [[x[0], y[0], z[0], p[0]], [x[1], y[1], z[1], p[1]], [x[2], y[2], z[2], p[2]], [0, 0, 0, 1.0]]


def m_dir(p, v):
    """Std template (local +z = head side, z = 0 = seat) at p with its shank (local -z) along v."""
    n = math.sqrt(sum(c * c for c in v))
    a = [1.0, 0.0, 0.0] if abs(v[0]) < 0.9 * n else [0.0, 1.0, 0.0]
    return m_frame(p, a, [-c for c in v])


def _perimeter_points(outline, inset, n, fillet):
    f = EC.offset_face(EC.face(outline, fillet), -inset)
    w = f.outer_wire()
    return [(w.position_at(k / n).X, w.position_at(k / n).Y) for k in range(n)]


def _seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dy * dy or 1e-12
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
    return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))


def _ko_hits(kos, p, r, z0, z1):
    """Engine-internals keepouts (local-frame zcyl / poly / box records) that a bolt shank of radius r at side-view
    point p, spanning z0..z1, runs into."""
    hits = []
    for k_ in kos or []:
        if k_.get("frame", "local") != "local" or k_["kind"] not in ("zcyl", "poly", "box"):
            continue
        zz = k_["z"]
        if zz[1] < z0 or zz[0] > z1:
            continue
        if k_["kind"] == "zcyl":
            hit = math.hypot(p[0] - k_["c"][0], p[1] - k_["c"][1]) < k_["d"] / 2.0 + r
        elif k_["kind"] == "box":
            hit = (k_["x"][0] - r < p[0] < k_["x"][1] + r) and (k_["y"][0] - r < p[1] < k_["y"][1] + r)
        else:
            poly = k_["poly"]
            hit = FT.inside_polygon(p, poly) or min(_seg_dist(p, poly[i], poly[(i + 1) % len(poly)])
                                                     for i in range(len(poly))) < r
        if hit:
            hits.append(k_.get("why", "?"))
    return hits


def _clear_ring(kos, centre, ax, ay, angles, r, z0, z1, min_gap, max_shift=30.0, step=2.5, avoid=()):
    """Bolt angles on an ellipse (semi-axes ax, ay about centre) nudged to the nearest angle whose shank clears the
    internals keepouts and stays min_gap (mm) from the bolts already placed and from the avoid points (other covers'
    bolts).  -> (points, log)."""
    pts, log = [], []
    for a in angles:
        best = None
        for d in [0.0] + [sg * k * step for k in range(1, int(max_shift / step) + 1) for sg in (1, -1)]:
            q = (centre[0] + ax * math.cos(math.radians(a + d)), centre[1] + ay * math.sin(math.radians(a + d)))
            if any(math.hypot(q[0] - o[0], q[1] - o[1]) < min_gap for o in list(pts) + list(avoid)):
                continue
            if not _ko_hits(kos, q, r, z0, z1):
                best = (d, q)
                break
        if best is None:
            q = (centre[0] + ax * math.cos(math.radians(a)), centre[1] + ay * math.sin(math.radians(a)))
            log.append({"angle": a, "unresolved": _ko_hits(kos, q, r, z0, z1)[:3]})
            pts.append(q)
        else:
            if best[0]:
                log.append({"angle": a, "movedDeg": best[0]})
            pts.append(best[1])
    return pts, log


def _in_lobes(p, centres, r):
    """Side-view point inside the rounded hull of two lobe centres (radius r)."""
    if len(centres) == 1:
        return math.hypot(p[0] - centres[0][0], p[1] - centres[0][1]) <= r
    return _seg_dist(p, centres[0], centres[1]) <= r


def _x_at(poly, y, side=max):
    """x of the polygon boundary on the horizontal line y (outermost on `side`)."""
    xs = []
    n = len(poly)
    for i in range(n):
        (x0, y0), (x1, y1) = poly[i][:2], poly[(i + 1) % n][:2]
        if (y0 - y) * (y1 - y) <= 0 and y0 != y1:
            xs.append(x0 + (y - y0) * (x1 - x0) / (y1 - y0))
    return side(xs)


def frame_mesh_data(glb_path, crank_mm, hull_nodes, tube_nodes, box, bin_mm=2.0, spacing=0.7, contact_nodes=(),
                    z_pad=GAP):
    """Frame-package meshes (the frame's raw GLB, read-only) as engine keep-outs, engine-local mm:
    hulls = per mesh instance of `hull_nodes`, z-stratified side-view convex hulls [{node, hull, z0, z1}] (bins of
    bin_mm, consecutive bins with the same outline merged; z0 / z1 = the samples' own extent, so a face the engine
    must touch stays a touching face - nodes not in `contact_nodes` get z_pad beyond both ends); samples = dense surface samples of `tube_nodes` inside `box`
    ((x0, x1), (y0, y1), (z0, z1)) for the fin trim."""
    import numpy as np
    import sys as _sys
    ap = os.path.join(REPO, "tools", "asset-pipeline")
    if ap not in _sys.path:
        _sys.path.insert(0, ap)
    import validate as V                                       # noqa: E402
    from common import frame_measures as FM                    # noqa: E402
    from common import glb as G                                # noqa: E402
    m = V.Model(glb_path)
    C = np.array(crank_mm, dtype=float)

    def inst_tris(name):
        for M, mi, j in FM._node_meshes(m, name, V._mul):
            Vs, Fs, off = [], [], 0
            for prim in m.gltf["meshes"][mi]["primitives"]:
                P = np.asarray(G.accessor_array(m.gltf, m.bin, prim["attributes"]["POSITION"]), dtype=float)
                Ii = G.accessor_array(m.gltf, m.bin, prim["indices"]) if "indices" in prim else np.arange(len(P))
                Vs.append((P @ M[:3, :3].T + M[:3, 3]) * 1000.0 - C)
                Fs.append(np.asarray(Ii, dtype=np.int64).reshape(-1, 3) + off)
                off += len(P)
            yield m.nodes[j].get("name"), np.concatenate(Vs), np.concatenate(Fs)

    hulls = []
    for n in hull_nodes:
        if m.index(n) is None:
            continue
        for nm, Vv, F in inst_tris(n):
            S = FM._samples(Vv, F, spacing)[0]
            zb = np.floor((S[:, 2] - S[:, 2].min()) / bin_mm).astype(int)
            segs = []
            for b in np.unique(zb):
                q = S[zb == b]
                h = FT._hull2d([(float(x), float(y)) for x, y in np.round(q[:, :2], 2)])
                if len(h) < 3:
                    continue
                bb = np.array([min(x for x, _ in h), max(x for x, _ in h), min(y for _, y in h), max(y for _, y in h)])
                z0, z1 = float(q[:, 2].min()), float(q[:, 2].max())
                if segs and np.abs(segs[-1]["bb"] - bb).max() < 0.6:
                    segs[-1]["pts"] += h
                    segs[-1]["z1"] = max(segs[-1]["z1"], z1)
                else:
                    segs.append({"bb": bb, "pts": list(h), "z0": z0, "z1": z1})
            for a_, b_ in zip(segs, segs[1:]):          # close the sample gaps between slabs (no slivers left)
                if b_["z0"] - a_["z1"] < bin_mm:
                    a_["z1"] = b_["z0"] + 0.02
            pad = 0.0 if n in contact_nodes else z_pad
            for sg in segs:
                hulls.append({"node": n, "instance": nm, "hull": FT._hull2d(sg["pts"]),
                              "z0": round(sg["z0"] - pad, 3), "z1": round(max(sg["z1"], sg["z0"] + 0.2) + pad, 3)})
    samples = []
    for n in tube_nodes:
        Vv, F = FM._tris(m, [n], V._mul)
        S = FM._samples(Vv, F, spacing)[0] - C
        k = np.ones(len(S), dtype=bool)
        for a in range(3):
            k &= (S[:, a] >= box[a][0]) & (S[:, a] <= box[a][1])
        samples.append(S[k])
    return {"hulls": hulls, "samples": np.concatenate(samples) if samples else np.zeros((0, 3))}


def build(cfg, out_dir):
    B = Builder(cfg, out_dir)
    pv = B.pv
    K, N, I, MAT, EXP = cfg["keys"], cfg["nodes"], cfg["items"], cfg["mat"], cfg["explode"]
    mm, raw = pv.mm, pv.raw
    checks, notes = {}, {}
    fman = cfg["frameManifest"]
    pending = {}                 # node -> dict(shape, frame "local" | "cyl", kwargs) - exported after drilling
    drills = []                  # (p0, p1, d) engine-local: fastener shanks / pins
    spots = []                   # (p0, p1, d) engine-local: spot faces (head clearance) above fastener seats
    order = []

    def ex(node):
        return tuple(EXP.get(node, (0.0, 0.0, 0.0)))

    def bolt_len(item):
        _, it = B.items[item]
        spec = cfg["std"][item][0] if item in cfg["std"] else SP.parse_std_spec(it["oemName"], it["partNo"], cfg["maker"])
        return float(spec["L"])

    def major(node, shape, frame, **kw):
        pending[node] = {"shape": shape, "frame": frame, "kw": kw}
        order.append(node)

    # ============================================================ rig, frames
    with pv.part("rig_engine"):
        CR = mm(K["crank"])
        tilt = pv.deg(K["tilt"])
    with pv.part("rig_crank"):
        mm(K["crank"])
    with pv.part("rig_countershaft"):
        CSg = mm(K["countershaft"])
    t = math.radians(tilt)
    AX, PE = (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))
    M_CYL = m_rz(-tilt)

    def loc(p):                                     # app mm (bike) -> engine-local
        return [p[0] - CR[0], p[1] - CR[1], (p[2] if len(p) > 2 else 0.0)]

    def c2l(w, s, z=0.0):                           # cylinder frame -> engine-local
        return [w * PE[0] + s * AX[0], w * PE[1] + s * AX[1], z]

    def l2c(x, y):                                  # engine-local (x, y) -> cylinder frame (w, s)
        return (x * PE[0] + y * PE[1], x * AX[0] + y * AX[1])

    def cdir(dw, ds, dz=0.0):
        return [dw * PE[0] + ds * AX[0], dw * PE[1] + ds * AX[1], dz]

    def drill(p_seat, v, d, L, extra=0.5):
        """Shank hole: from the seat (minus `extra`) along v for L (+ extra), diameter d + DRILL."""
        n = math.sqrt(sum(c * c for c in v))
        u = [c / n for c in v]
        drills.append(([p_seat[i] - u[i] * extra for i in range(3)],
                       [p_seat[i] + u[i] * (L + extra) for i in range(3)], d + DRILL))

    CS = loc(CSg)

    # ============================================================ frame interface (mount bolts, faces)
    with pv.part("engine_mounts"):
        HLg = mm(K["mount_head"])
        FUg, FLg = mm(K["mount_front_upper"]), mm(K["mount_front_lower"])
        RUg, RLg = mm(K["mount_rear_upper"]), mm(K["mount_rear_lower"])
        bl = raw(K["mount_bolt_lengths"])
        pr = mm(K["thread_protrusion"])
        t_up, t_fp, t_rp = mm(K["plate_upper_t"]), mm(K["plate_front_t"]), mm(K["plate_rear_t"])
        rail_od, plate_t = mm(K["rail_od"]), mm(K["pivot_plate_t"])
        spc = raw(K["mount_spacers"])
        sp65, sp27 = float(spc["7"]), float(spc["6"])
        pp = [[float(a) * 1000.0 - CR[0], float(b) * 1000.0 - CR[1]] for a, b in raw(K["pivot_plate_outline"])]
        HMBg = mm(K["head_mount_frame_boss"])
    m8 = SP.resolve({"kind": "nut", "d": 8.0, "pitch": 1.25})["dims"]["m"]
    _, hb_it = B.items[cfg["hangerBolt"]]
    hang_spec = SP.parse_std_spec(hb_it["oemName"], hb_it["partNo"], cfg["maker"])
    L_hang = float(hang_spec["L"])
    pv.uses.setdefault("engine_mounts", {})["catalogue:hanger_bolt"] = {
        "key": f"catalogue:{cfg['hangerBolt']}", "tag": "oem-manual", "v": L_hang,
        "src": f"{hb_it['oemName']} ({hb_it['partNo']}): frame head-hanger bolt length from the catalogue name"}
    m10 = SP.resolve({"kind": "nut", "d": 10.0, "pitch": 1.25})["dims"]["m"]
    lay = fman["layout"]
    z_out = float(lay["z_out"])
    fi = [K["mount_bolt_lengths"], K["thread_protrusion"]]
    with pv.part("engine_mounts"):
        z_head = pv.derived("geom.engine.mount.head_z", (L_hang - m8 - 3.0) / 2.0 - t_up, [K["plate_upper_t"]],
                            "hanger-plate inner face: (8x55 bolt (401A ref 7) - M8 nut - 3.0 protrusion) / 2 - plate t "
                            "(frame.py z_up_in)", tol=1.5)
        z_fu = pv.derived("geom.engine.mount.front_upper_z", (float(bl["5"]) - m10 - pr) / 2.0 - t_fp,
                          fi + [K["plate_front_t"]], "front-plate inner face: (bolt 10x130 - M10 nut - protrusion) / 2 "
                          "- plate t (frame.py z_fe_in)", tol=2.0)
        z_fl = pv.derived("geom.engine.mount.front_lower_z", z_out - rail_od - 0.5, fi + [K["rail_od"]],
                          "cradle-rail inner face at the front-lower bolt: z_out - od/2 - 0.5 (rail centre, frame.py "
                          "z_rail) - od/2; z_out = (bolt 10x235 - M10 nut - protrusion) / 2", tol=2.0)
        z_pin = pv.derived("geom.engine.mount.pivot_plate_in_z", z_out - plate_t, fi + [K["pivot_plate_t"]],
                           "pivot-plate inner face = z_out - plate t", tol=2.5)
        z_ru_l = pv.derived("geom.engine.mount.rear_upper_left_z", -z_pin + sp65,
                            fi + [K["pivot_plate_t"], K["mount_spacers"]],
                            "left pivot-plate inner face + spacer L65 (108A ref 20)", tol=3.0)
        z_rl_r = pv.derived("geom.engine.mount.rear_lower_right_z", z_pin - sp27,
                            fi + [K["pivot_plate_t"], K["mount_spacers"]],
                            "right pivot-plate inner face - spacer L27 (108A ref 21)", tol=3.0)
        z_rl_l = pv.derived("geom.engine.mount.rear_lower_left_z", z_out + t_rp - (float(bl["2"]) - m10 - pr),
                            fi + [K["plate_rear_t"]], "nut face: rear plate outer face - (bolt 10x100 - M10 nut - "
                            "protrusion) (frame.py z_nut_rl)", tol=3.0)
    HL, FU, FL, RU, RL = (loc(p) for p in (HLg, FUg, FLg, RUg, RLg))
    mounts = {"head": (HL, -z_head, z_head), "front_upper": (FU, -z_fu, z_fu), "front_lower": (FL, -z_fl, z_fl),
              "rear_upper": (RU, z_ru_l, z_pin), "rear_lower": (RL, z_rl_l, z_rl_r)}
    # frame keep-outs: cradle rails (frame layout), pivot plates (outline), upper hanger plates (lobes)
    arc_c = loc(lay["arc_centre"])
    Rc = float(lay["rail_radius"])
    r_in = Rc - rail_od / 2.0 - 3.0
    rail_ko = EC.rail_keepout((arc_c[0], arc_c[1]), r_in, arc_c[0] + r_in, arc_c[1] + 160.0,
                              float(lay["rail_centre_y"]) + rail_od / 2.0 + 3.0 - CR[1], arc_c[0] - 400.0,
                              z_fl - 1.0, 400.0)
    plate_face = EC.offset_face(EC.face(pp), 3.0)
    plate_ko = [EC.prism(plate_face, z_pin - 1.0, 400.0), EC.prism(plate_face, -400.0, -(z_pin - 1.0))]
    HMB = loc(HMBg)
    hang_lobes = [(HMB[0], HMB[1]), (HL[0], HL[1]), (HL[0] + 22.0, HL[1] + 40.0)]     # frame.py upper plates
    hang_c = [l2c(x, y) for x, y in hang_lobes]

    # ============================================================ cylinder
    with pv.part(N["cylinder"]):
        bore, stroke = mm(K["bore"]), mm(K["stroke"])
        joint = mm(K["deck_height"])
        base_s = mm(K["base_s"])
        fin_s_c = [float(x) for x in raw(K["cyl_fin_s"])]
        fin_t, deck_t = mm(K["fin_t"]), mm(K["deck_t"])
        tipF, tipR = raw(K["tip_front"]), raw(K["tip_rear"])
        fin_hw = mm(K["fin_half_width"])
        core = mm(K["core_half"])
        bpos = mm(K["head_bolt_pos"])
        bpos_z = mm(K["head_bolt_pos_z"]) if K.get("head_bolt_pos_z") else bpos
        tun = raw(K["cam_tunnel"])
        wall = mm(K["case_wall"])
        tw, tz = [float(v) for v in tun["w"]], [float(v) for v in tun["z"]]
        rh_tunnel = tz[0] > 0.0                   # cam chain on the RH (SM 3-14) / LH
        if rh_tunnel:
            core_left = core
            core_right = pv.derived("geom.engine.cyl.core_right", tz[1] + wall + 1.0, [K["cam_tunnel"], K["case_wall"]],
                                    "right side of the cylinder / head core = cam-chain tunnel outer wall z + wall + 1",
                                    tol=8.0)
        else:
            core_right = None
            core_left = pv.derived("geom.engine.cyl.core_left", -tz[0] + wall + 1.0, [K["cam_tunnel"], K["case_wall"]],
                                   "left side of the cylinder / head core = cam-chain tunnel outer wall z + wall + 1",
                                   tol=8.0)
        spigot_len = pv.derived("geom.engine.cyl.spigot_len", 0.4 * stroke, [K["stroke"]],
                                "liner spigot into the case ~0.4 x stroke (E: typical 30-40 mm)", tol=8.0)
        spigot_od = pv.derived("geom.engine.cyl.spigot_od", bore + 8.0, [K["bore"]], "bore + 2 x 4 mm liner wall", tol=3.0)
        fin_r = pv.derived("geom.engine.fin.corner_r", 0.15 * fin_hw, [K["fin_half_width"]],
                           "fin corner radius ~0.15 x half width (107A / 103A drawings: rounded fin corners)", tol=6.0)
    ears_z = -(core_left + 6.0)
    base_ears = [(-34.0, ears_z), (34.0, ears_z)]
    cyl_sh = ECY.cylinder(bore=bore, base_s=base_s, joint_s=joint, core_half=core, core_left=core_left,
                          fin_s=fin_s_c, fin_t=fin_t, deck_t=deck_t, tip_front=tipF, tip_rear=tipR,
                          fin_half_width=fin_hw, fin_r=fin_r, bolt_pos=bpos, bolt_pos_z=bpos_z, bolt_hole=10.0 + HOLE,
                          small_bolts=[], small_hole=6.0 + HOLE, tunnel_w=tw, tunnel_z=tz, spigot_len=spigot_len,
                          spigot_od=spigot_od, base_ears=base_ears, ear_r=8.0, ear_hole=6.0 + HOLE,
                          core_right=core_right)
    cyl_sh = ECY.cut_all(cyl_sh, [ECY.bore_y(w, z, base_s + 7.0, base_s + 22.0, 14.0) for w, z in base_ears])
    checks["cylinder_volume_cm3"] = round(ECY._vol(cyl_sh) / 1000.0, 1)
    major(N["cylinder"], cyl_sh, "cyl", material=MAT["cylinder"], item=I[N["cylinder"]], side="C", lod="exterior",
          explode=ex(N["cylinder"]), delay=0.3,
          extra={"boreMm": bore, "strokeMm": stroke, "deckHeightMm": round(joint, 2), "baseS": base_s,
                 "frame": "cylinder frame: X = w (fwd), Y = s (bore axis), Z = z", "tiltDeg": tilt})

    # ============================================================ head (lower) + cam housing (upper)
    with pv.part(N["head"]):
        fin_s_h = [float(x) for x in raw(K["head_fin_s"])]
        top_s = mm(K["head_top_s"])
        hb = raw(K["head_body"])
        spw = raw(K["spark_plug_well"])
        ports = raw(K["ports"])
        ch_depth = mm(K["chamber_depth"])
        carb = loc(mm(K["carb_position"]))
        n_cam, n_drv = pv.count(K["cam_sprocket_teeth"]), pv.count(K["cam_drive_teeth"])
        links = float(raw(K["cam_chain_links"]))
        pitch = 6.35
        pd_cam = pitch / math.sin(math.pi / n_cam)
        pd_drv = pitch / math.sin(math.pi / n_drv)
        cam_r = pv.derived("geom.engine.cam_sprocket.clear_r", pd_cam / 2.0 + 4.0, [K["cam_sprocket_teeth"]],
                           "cam-sprocket pitch radius (38T, chain pitch 6.35 E) + 4 mm chain", tol=8.0)
        cd = (links * pitch - math.pi * (pd_cam + pd_drv) / 2.0) / 2.0
        cam_s = pv.derived("geom.engine.cam_axis_s", min(top_s, cd),
                           [K["cam_chain_links"], K["cam_sprocket_teeth"], K["cam_drive_teeth"], K["head_top_s"]],
                           "min(head / cam-housing split, cam-chain centre distance (links x p - pi (D1 + D2) / 2) / 2, "
                           "p 6.35 E)", tol=10.0, note=f"chain centre distance {cd:.1f} mm (120 links x 6.35)")
    with pv.part(N["head_cover"]):
        ctop = mm(K["cover_top_s"])
        cb = raw(K["cover_body"])
        icap = raw(K["inspection_cap"])
        cpl = raw(K["cover_plugs"])
        lug_r = float(raw(K["lug"])["r"])
    body_s0 = fin_s_h[-1] + fin_t / 2.0 + 2.0
    hb_f, hb_r, hb_hw = float(hb["front"]), float(hb["rear"]), float(hb["half_width"])
    body_left = core_left + 4.0
    # exhaust port boss (front) + studs, intake port boss (rear, toward the carburettor)
    ex_s, ex_face, ex_d, ex_boss = (float(ports[k]) for k in ("ex_s", "ex_face", "ex_dia", "ex_boss"))
    in_s, in_face, in_d, in_boss = (float(ports[k]) for k in ("in_s", "in_face", "in_dia", "in_boss"))
    cw, cs_ = l2c(carb[0], carb[1])
    dvec = (cw - in_face, cs_ - in_s)
    dl = math.hypot(*dvec)
    idir = (dvec[0] / dl, dvec[1] / dl)                           # intake direction (cylinder frame, away from head)
    stud_z = ex_d / 2.0 + 8.0
    ex_pad = ECY.union_all([ECY.cyl((30.0, ex_s, 0.0), (ex_face, ex_s, 0.0), ex_boss)] +
                           [ECY.cyl((ex_face - 26.0, ex_s, sz * stud_z), (ex_face, ex_s, sz * stud_z), 22.0)
                            for sz in (-1, 1)])
    ex_ko = ECY.box(40.0, 200.0, ex_s - ex_boss / 2.0 - 4.0, ex_s + ex_boss / 2.0 + 4.0, -stud_z - 15.0, stud_z + 15.0)
    pin = (in_face, in_s)
    p_in0 = (pin[0] - idir[0] * 45.0, pin[1] - idir[1] * 45.0)
    scr_z = in_boss / 2.0 + 2.0
    in_pad = ECY.union_all([ECY.cyl((p_in0[0], p_in0[1], 0.0), (pin[0], pin[1], 0.0), in_boss)] +
                           [ECY.cyl((pin[0] - idir[0] * 14.0, pin[1] - idir[1] * 14.0, sz * scr_z),
                                    (pin[0], pin[1], sz * scr_z), 16.0) for sz in (-1, 1)])
    in_ko = ECY.union_all([ECY.cyl((pin[0] - idir[0] * 25.0, pin[1] - idir[1] * 25.0, 0.0),
                                   (pin[0] + idir[0] * 120.0, pin[1] + idir[1] * 120.0, 0.0), in_boss + 14.0)] +
                          [ECY.cyl((pin[0] - idir[0] * 25.0, pin[1] - idir[1] * 25.0, sz * scr_z),
                                   (pin[0] + idir[0] * 60.0, pin[1] + idir[1] * 60.0, sz * scr_z), 26.0)
                           for sz in (-1, 1)])
    # exhaust port bore: clipped 1 mm above the chamber roof.  The straight cylinder from w 10 (over the exhaust valve
    # heads) grazed the flat chamber (bottom s = ex_s - ex_d / 2 = 215.0 < roof 215.7) and opened a 10 x 40 mm slot
    # from the chamber into the port past the closed valves (+17 cm3 clearance volume; review dr-m2-review)
    port_cuts = [ECY.cyl((10.0, ex_s, 0.0), (ex_face + 1.0, ex_s, 0.0), ex_d)
                 & ECY.box(-400.0, 400.0, joint + ch_depth + 1.0, 400.0, -300.0, 300.0),
                 ECY.cyl((pin[0] - idir[0] * 60.0, pin[1] - idir[1] * 60.0, 0.0),
                         (pin[0] + idir[0], pin[1] + idir[1], 0.0), in_d)]
    # spark-plug wells (RH from the CGI, LH clear of the cam-chain tunnel), axis down-inward
    with pv.part(N["spark_plug"][0]):
        it0 = B.items[I[N["spark_plug"][0]]][1]
    sspec = SP.parse_std_spec(it0["oemName"], it0["partNo"], cfg["maker"])
    sres = SP.resolve(sspec)
    sd = sres["dims"]
    env = sd["envelope"]
    for nd in N["spark_plug"]:
        u = pv.uses.setdefault(nd, {})
        u["std_parts:spark-plug"] = {"key": f"std_parts:spark-plug:{sd['designation']}", "tag": sd["tag"],
                                     "src": f"std_parts.json {sd['src']} {sd.get('sourceUrl', '')}", "tol": sd["tol"],
                                     "v": {"thread": sd["thread"], "reach": sd["reach"], "hex": sd["hex"]}}
        u["std_parts:spark-plug:envelope"] = {"key": "std_parts:spark-plug:envelope", "tag": env["tag"],
                                              "tol": env["tol"], "src": f"{env['src']}: {env.get('note', '')}"}
    reach = float(sd["reach"])
    sp_ang = math.radians(float(spw["angle_deg"]))
    well_d = float(spw["bore"])
    plugs = []
    for side, w_p in ((1, float(spw["w"])), (-1, float(spw["w_left"]))):
        s_p = float(spw["s"])
        # RH axis steeper (angle_deg_right): the 45 deg axis ran under the cam sprocket and ended (z 29) in the
        # RH intake valve head (kinematics check of the internals); 51.5 deg ends at z ~42, clear of both heads
        sp_ang = math.radians(float(spw.get("angle_deg_right", spw["angle_deg"]) if side > 0 else spw["angle_deg"]))
        o = (w_p, s_p, side * (hb_hw + 12.0))
        d = (0.0, -math.sin(sp_ang), -side * math.cos(sp_ang))      # into the head
        # plug seat / tip as fitted against the valve heads with the roof 10 mm above the deck (the LH tip is ~1 mm
        # from the closed LH exhaust valve: seating it at the lowered chamber roof clashes); the thread bore runs on
        # to the actual roof (joint + ch_depth) so the recessed plug still opens into the chamber (review dr-m2-review)
        L_axis = (s_p - (joint + 10.0)) / math.sin(sp_ang)
        L_open = (s_p - (joint + ch_depth)) / math.sin(sp_ang)
        seat = tuple(o[i] + d[i] * (L_axis - reach) for i in range(3))
        plugs.append({"side": side, "out": o, "dir": d, "L": L_axis, "L_open": max(L_axis, L_open), "seat": seat})
    well_cuts, well_ko = [], []
    for p in plugs:
        o, d = p["out"], p["dir"]
        well_cuts.append(ECY.cyl(tuple(o[i] - d[i] * 20.0 for i in range(3)), p["seat"], well_d))
        well_cuts.append(ECY.cyl(p["seat"], tuple(o[i] + d[i] * (p["L_open"] + 2.0) for i in range(3)), float(sd["thread"])))
        well_ko.append(ECY.cyl(tuple(o[i] - d[i] * 30.0 for i in range(3)), p["seat"], well_d + 10.0))
    # head-hanger plate keep-out (frame upper plates: |z| >= z_head - GAP)
    hang_face = EC.lobes(hang_c, 13.0 + 1.5)
    hang_ko = [EC.prism(hang_face, z_head - GAP, 400.0), EC.prism(hang_face, -400.0, -(z_head - GAP))]
    hb_dims = SP.resolve({"kind": "bolt-flange", "d": 10.0, "L": 180.0, "pitch": 1.25})["dims"]
    # head-bolt heads fully below the head / cam-housing split (they sit under the housing: no clash with its walls)
    bolt_seat = top_s - float(hb_dims["k"]) - 1.0
    # top fin of the head, exhaust half: the CGI front tip profile ends at s ~274.5 (w ~102, geom.engine.fin.tip_front
    # last read), above the last luminance-profile fin plane; the intake half is the port / intake-pipe boss region
    top_fin = ECY.fin(fin_s_h[-1] + fin_t / 2.0 + 1.1, 2.2, 0.0, ECY.interp(tipF, fin_s_h[-1] + 3.0), fin_hw, fin_r)
    head_sh = ECY.head(
        bore=bore, joint_s=joint, top_s=top_s, fin_s=fin_s_h, fin_t=fin_t, tip_front=tipF, tip_rear=tipR,
        fin_half_width=fin_hw, fin_r=fin_r, core_front=core, core_rear=core, core_half=core, core_left=core_left,
        body_s0=body_s0, body_front=hb_f, body_rear=hb_r, body_half=hb_hw, body_left=body_left,
        bolt_pos=bpos, bolt_pos_z=bpos_z, bolt_hole=10.0 + HOLE, bolt_seat_s=bolt_seat, small_bolts=[], small_hole=6.0 + HOLE,
        tunnel_w=tw, tunnel_z=tz, chamber_depth=ch_depth, cam_axis_s=cam_s, cam_sprocket_r=cam_r,
        valve_cavity=(-48.0, 48.0, -52.0, 56.0, 22.0), keepouts=[ex_ko, in_ko] + well_ko,
        pads=[ex_pad, in_pad, top_fin], core_right=core_right,
        cutters=port_cuts + well_cuts + hang_ko + [ECY.box(-400.0, 400.0, top_s, top_s + 300.0, -300.0, 300.0),
                                                   ECY.box(-400.0, 400.0, joint - 300.0, joint, -300.0, 300.0)])
    head_sh = ECY.cut_all(head_sh, [ECY.bore_y(sw * bpos, sz * bpos_z, bolt_seat, top_s + 1.0, float(hb_dims["dc"]) + 1.0)
                                    for sw in (-1, 1) for sz in (-1, 1)])
    major(N["head"], head_sh, "cyl", material=MAT["head"], item=I[N["head"]], side="C", lod="exterior",
          explode=ex(N["head"]), delay=0.2,
          extra={"camAxisS": round(cam_s, 1), "camSprocketClearR": round(cam_r, 1), "partOf": I[N["head"]]})
    # ---- cam housing (upper head): body, lug to the hanger plates, cap faces, bolts
    c_f, c_r, c_hw = float(cb["front"]), float(cb["rear"]), float(cb["half_width"])
    c_left = body_left
    # corner 6x25 bolts on lobes, symmetric |z| = c_hw - 4 (with the cam tunnel on the RH the LH body edge is only
    # core + 4 = 67: a corner at z -63 put its head 10.6 mm from the (56, -56) M10 head-bolt head, FR3 2026-12-17)
    z_lc = max(c_left, c_hw)
    cov_bolts_25 = [(-c_r + 4.0, -z_lc + 4.0), (-c_r + 4.0, c_hw - 4.0), (c_f - 4.0, -z_lc + 4.0), (c_f - 4.0, c_hw - 4.0)]
    cov_bolts_30 = [(-10.0, -c_left + 6.0), (-10.0, c_hw + 2.0)]
    # 6x55 top-entry bolts (positions estimated, no source): outside the rocker-shaft bands (in w -30..-18, ex
    # w 11..23, z -42..49), the cam journals (r 11) and the rocker arms (|z| <= 24.5) - kinematics check of the
    # internals (was (-12, +-42) through the cam journal, (18, +-40) through the ex rocker shaft); heads >= 14 mm
    # from the 6x115 heads at (+-30, 50)
    b55 = [(-42.0, -40.0), (-42.0, 40.0), (34.0, -36.5), (34.0, 36.5)]     # front pair clear of the ex-cap 6x20 ears (z +-32.5)
    b115 = [(-30.0, 50.0), (30.0, 50.0)]
    lw_c, ls_c = l2c(HL[0], HL[1])
    lug = ECY.cut_all(EC.prism(EC.lobes([(lw_c, ls_c), (lw_c + 16.0, ls_c), (lw_c + 16.0, ls_c + 14.0)], lug_r),
                               -z_head, z_head),
                      [ECY.box(-400.0, 400.0, top_s - 60.0, top_s, -100.0, 100.0)])
    cap_s, cap_a, cap_b, cap_h = (float(icap[k]) for k in ("s", "a", "b", "h"))
    cov_sh = ECY.head_cover(s0=top_s, top_s=ctop, front=c_f, rear=c_r, half=c_hw, left=c_left, wall=wall,
                            top_chamfer=8.0, bolt_lobes=cov_bolts_25 + cov_bolts_30, lobe_r=7.0, cavity=True,
                            cutters=[ECY.cyl((0.0, cam_s, tz[0]), (0.0, cam_s, tz[1]), 2.0 * cam_r)] + hang_ko)
    # bosses under the top-entry bolts (6x55, 6x115) so their heads seat on the housing top
    cov_sh = ECY.union_all([cov_sh, lug] + [ECY.bore_y(w, z, ctop - wall - 6.0, ctop - 0.5, 14.0) for w, z in b55 + b115])
    cov_sh = ECY.cut_all(cov_sh, [ECY.cyl((lw_c, ls_c, -z_head - 1), (lw_c, ls_c, z_head + 1), 8.0 + HOLE)])
    major(N["head_cover"], cov_sh, "cyl", material=MAT["head"], item=I[N["head_cover"]], side="C", lod="exterior",
          explode=ex(N["head_cover"]), delay=0.1,
          extra={"partOf": I[N["head_cover"]], "note": "upper head / cam housing of HEAD ASSY (103A ref 1); carries "
                 "the head-hanger lug (103A ref 29 bolt hole)"})

    # ============================================================ crankcase halves
    with pv.part(N["case_r"]):
        outline_raw = raw(K["case_outline"])
        bottom = mm(K["case_bottom_y"]) - CR[1]
        rear = mm(K["case_rear_x"]) - CR[0]
        deck_h = mm(K["deck_half"])
        hw_ = raw(K["case_half_width"])
        z_r, z_l = float(hw_["r"]), -float(hw_["l"])
        fil = mm(K["case_fillet"])
        lugp = raw(K["lug"])
        web_d, w2w, clr = mm(K["web_dia"]), mm(K["web_to_web"]), mm(K["crank_clearance"])
        web_t = mm(K["web_t"])
        mb_r, mb_l = mm(K["main_bearing_r_od"]), mm(K["main_bearing_l_od"])
        CL = loc(mm(K["clutch_axis"]))
    with pv.part(N["case_l"]):
        for k_ in ("case_outline", "case_bottom_y", "case_rear_x", "deck_half", "case_half_width", "case_fillet", "lug",
                   "web_dia", "web_to_web", "crank_clearance", "web_t", "main_bearing_l_od"):
            raw(K[k_])
        spr_od = mm(K["sprocket_od"])
    dr_, dfr = c2l(-deck_h, base_s), c2l(deck_h, base_s)
    outline = []
    for p in outline_raw:
        if p == ["deck_rear"]:
            outline.append((dr_[0], dr_[1]))
        elif p == ["deck_front"]:
            outline.append((dfr[0], dfr[1]))
        else:
            outline.append((rear if p[0] == "rear" else float(p[0]), bottom if p[1] == "bottom" else float(p[1])))
    r_lug = float(lugp["r"])
    web_fu = [(FU[0] - 36.0, FU[1]), (FU[0] - 36.0, FU[1] - 26.0)]
    lugs_r = [(FU[0], FU[1], r_lug, 0.0, z_fu, web_fu), (FL[0], FL[1], r_lug, 0.0, z_fl, []),
              (RU[0], RU[1], r_lug, 0.0, z_pin, [(RU[0] + 12.0, RU[1] - 22.0)]),
              (RL[0], RL[1], r_lug, z_rl_l, z_rl_r, [(RL[0] + 14.0, RL[1] + 12.0)])]
    lugs_l = [(FU[0], FU[1], r_lug, -z_fu, 0.0, web_fu), (FL[0], FL[1], r_lug, -z_fl, 0.0, []),
              (RU[0], RU[1], r_lug, z_ru_l, 0.0, [(RU[0] + 12.0, RU[1] - 22.0)])]
    z_ch = w2w / 2.0 + web_t + 2.0
    r_ch = pv.derived("geom.engine.crank_chamber.r", web_d / 2.0 + clr, [K["web_dia"], K["crank_clearance"]],
                      "crank-web swing radius web_dia / 2 + clearance (internal clearance for the crankshaft)", tol=12.0)
    checks["crank_chamber"] = {"r": r_ch, "z_half": z_ch}

    def cyl_l(w, s0, s1, z, d):
        return ECY.cyl(tuple(c2l(w, s0, z)), tuple(c2l(w, s1, z)), d)
    common_cuts = [cyl_l(0.0, base_s - spigot_len - 1.0, base_s + 1.0, 0.0, spigot_od + 1.0),
                   cyl_l(0.0, 20.0, base_s + 1.0, 0.0, bore + 2.0)]
    # (w, z): rear-left, rear-right, front-left, front-right.  Lengths by the 103A top-view inset: the two ref 12
    # 10x180 on the LH, ref 14 (L190) and ref 15 (L200) on the cam-chain (RH) side (task dr-m2-fixes 2026-12-17; the
    # 200 was on the front-left before).  Which RH bolt is 190 / 200 is not legible: 190 kept rear-right.
    hb_pos = [(-bpos, -bpos_z), (-bpos, bpos_z), (bpos, -bpos_z), (bpos, bpos_z)]
    hb_len = [180.0, 190.0, 180.0, 200.0]
    tpoly = [c2l(tw[0], -20.0), c2l(tw[1], -20.0), c2l(tw[1], base_s + 1.0), c2l(tw[0], base_s + 1.0)]
    tunnel = EC.prism(EC.face([(p[0], p[1]) for p in tpoly]), tz[0], tz[1])
    drv_r = pd_drv / 2.0 + 6.0
    tun_cuts = [tunnel, EC.zcyl(0.0, 0.0, tz[0], tz[1], 2.0 * drv_r)]
    cuts_l = common_cuts + [EC.zcyl(0.0, 0.0, -z_ch, 0.01, 2.0 * r_ch), EC.zcyl(0.0, 0.0, -z_ch + 0.5, z_l - 1.0, mb_l)]
    cuts_r = common_cuts + [EC.zcyl(0.0, 0.0, -0.01, z_ch, 2.0 * r_ch), EC.zcyl(0.0, 0.0, z_ch - 0.5, z_r + 1.0, mb_r)]
    (cuts_r if rh_tunnel else cuts_l).extend(tun_cuts)
    gb = EC.lobes([(CL[0], CL[1]), (CS[0], CS[1])], 46.0)
    cuts_r.append(EC.prism(gb, -0.01, z_r - 12.0))
    cuts_l.append(EC.prism(gb, z_l + 12.0, 0.01))
    spk_r = spr_od / 2.0 + 12.0
    z_pk = CSg[2] + 14.0
    cuts_l += [EC.zcyl(CS[0], CS[1], z_pk, z_l - 1.0, 2.0 * spk_r),
               EC.prism(EC.face([(CS[0], CS[1] - spk_r), (CS[0] - 300.0, CS[1] - spk_r),
                                 (CS[0] - 300.0, CS[1] + spk_r), (CS[0], CS[1] + spk_r)]), z_pk, z_l - 1.0)]
    for nm, (p, z0, z1) in mounts.items():
        if nm != "head":
            c = EC.zcyl(p[0], p[1], -400.0, 400.0, 10.0 + HOLE)
            cuts_r.append(c)
            cuts_l.append(c)
    with pv.part(N["case_l"]):
        sp_od = mm(K["spacer_od"])
    cuts_l.append(EC.zcyl(RU[0], RU[1], z_ru_l, z_l - 1.0, sp_od + 1.0))     # left spacer L65 seat (108A ref 20)
    RLp = mounts["rear_lower"][0]
    rl_pocket = EC.offset_face(EC.face([(RLp[0], RLp[1]), (RLp[0] - 80.0, RLp[1]), (RLp[0] - 80.0, RLp[1] - 80.0),
                                        (RLp[0], RLp[1] - 80.0)]), 18.0)
    cuts_r += [EC.prism(rl_pocket, 0.6, z_rl_l), EC.prism(rl_pocket, z_rl_r, z_r + 1.0)]
    # starter boss (left case), breather pad (left), oil-union seats
    with pv.part(N["starter"]):
        st = raw(K["starter"])
    st_ax = (float(st["axis"][0]), float(st["axis"][1]))
    st_z0, st_z1, st_od = float(st["z"][0]), float(st["z"][1]), float(st["od"])
    # the motor body rests 1 mm above the flat case top (no contact with the right half under it)
    st_top = max(_x_at([(q[1], q[0]) for q in outline], x_, side=max) for x_ in (st_ax[0] - 14.0, st_ax[0] + 14.0))
    st_ax = (st_ax[0], max(st_ax[1], st_top + st_od / 2.0 + 1.0))
    # mounting flange ears (2 bolts, 301A): on a radius clear of the motor body, 120 deg either side of straight
    # down (the lower positions fall into the deck slope of the case ahead of the motor)
    st_ear_R, st_ear_r = st_od / 2.0 + 7.5, 8.0
    st_ears = [(st_ax[0] + sg * st_ear_R * math.sin(math.radians(120.0)), st_ax[1] - st_ear_R * math.cos(math.radians(120.0)))
               for sg in (1, -1)]
    st_boss = ECY.union_all([EC.prism(EC.lobes([st_ax, (st_ax[0], st_ax[1] - 40.0)], st_od / 2.0 + 3.0), z_l, st_z0)] +
                            [EC.prism(EC.lobes([e, (e[0], e[1] - 30.0)], st_ear_r + 1.0), z_l, st_z0) for e in st_ears])
    checks["starter_axis_mm"] = [round(st_ax[0], 2), round(st_ax[1], 2)]
    with pv.part(N["breather"]):
        br = mm(K["breather"])
    # seat on the case top: the highest outline point under the 44 mm cover footprint (no sinking into the case)
    br_top = max(_x_at([(q[1], q[0]) for q in outline], x_, side=max) for x_ in (br[0] - 22.0, br[0], br[0] + 22.0))
    br_top = max([br_top] + [q[1] for q in outline if abs(q[0] - br[0]) <= 22.0])
    if br_top > br[1]:
        checks["breather_seat_raised_mm"] = round(br_top - br[1], 2)
        br = [br[0], br_top, br[2]]
    br_pad = EC.prism(EC.face([(br[0] - 26.0, br[1] - 30.0), (br[0] + 26.0, br[1] - 30.0), (br[0] + 26.0, br[1]),
                               (br[0] - 26.0, br[1])]), br[2] - 22.0, min(br[2] + 22.0, -0.01))
    with pv.part(N["oil_pipe"]):
        op = raw(K["oil_pipe"])
        op_od = mm(K["oil_pipe_od"])

    def case_top_at(x_):
        return _x_at([(q[1], q[0]) for q in outline], x_, side=max)
    tm_x, tm_z = (float(v) for v in op["tm"])
    cs_x, cs_z = (float(v) for v in op["cs"])
    cs_top = float(op["cs_pad_top_y"])
    cs_pad = ECY.cyl((cs_x, case_top_at(cs_x) - 12.0, cs_z), (cs_x, cs_top, cs_z), 24.0)
    case_r = EC.case_half(outline, 0.0, z_r, fil, 6.0, lugs=lugs_r, adds=[cs_pad], cuts=cuts_r)
    # base-stud bosses (107A ref 2 studs) on the left case, under the cylinder's cam-chain-side ears
    stud_boss = []
    for w, z in base_ears:
        stud_boss.append(ECY.cyl(tuple(c2l(w, base_s - 24.0, z)), tuple(c2l(w, base_s, z)), 16.0))
        q = [c2l(w - 8.0, base_s - 24.0), c2l(w + 8.0, base_s - 24.0), c2l(w + 8.0, base_s), c2l(w - 8.0, base_s)]
        stud_boss.append(EC.prism(EC.face([(c[0], c[1]) for c in q]), z, z_l + 1.0))
    case_l = EC.case_half(outline, 0.0, z_l, fil, 6.0, lugs=lugs_l, adds=[st_boss, br_pad] + stud_boss, cuts=cuts_l)
    case_l = ECY.cut_all(case_l, [EC.zcyl(st_ax[0], st_ax[1], z_l - 1.0, st_z0 + 0.5, 24.0)])
    major(N["case_r"], case_r, "local", material=MAT["case"], item=I[N["case_r"]], side="R", lod="exterior",
          explode=ex(N["case_r"]), delay=0.4,
          extra={"partOf": I[N["case_r"]], "crankChamber": {"r": round(r_ch, 1), "zHalf": round(z_ch, 1)}})
    major(N["case_l"], case_l, "local", material=MAT["case"], item=I[N["case_l"]], side="L", lod="exterior",
          explode=ex(N["case_l"]), delay=0.4, extra={"partOf": I[N["case_l"]]})

    # ============================================================ covers
    with pv.part(N["clutch_cover"]):
        co = [[float(a) * 1000.0 - CR[0], float(b) * 1000.0 - CR[1]] for a, b, *_ in raw(K["clutch_outline"])]
        dome_r = mm(K["clutch_dome_r"])
        czo = raw(K["clutch_z_out"])
        cbolts = [(float(a) * 1000.0 - CR[0], float(b) * 1000.0 - CR[1]) for a, b, *_ in raw(K["clutch_bolts"])]
        flg = raw(K["cover_flange"])
        ofc = loc(mm(K["filter_centre"]))
        of_od = mm(K["filter_od"])
        lens_c = loc(mm(K["lens_centre"]))
        lens_od = mm(K["lens_od"])
        filler = loc(mm(K["filler_centre"]))
    fl_t, fl_off, b_r = float(flg["t"]), float(flg["offset"]), float(flg["bolt_r"])
    z_dome, z_front, z_fb = float(czo["dome"]), float(czo["front"]), float(czo["filter_boss"])
    plateau = z_front - 10.0
    # bolts: > 15 mm inside the traced outline = plateau bolts (posts), the rest sit on the flange; bolts outside
    # the outline get a flange lug.  Lengths from the catalogue rows (112A refs 5-8: 2 x 45 on the two deepest
    # plateau bolts, 8 x 35, 30, 25 by height); a bolt keeps >= 12 mm of thread in the case (seat pocket otherwise)
    def depth_in(b):
        return (1.0 if FT.inside_polygon(b, co) else -1.0) * min(_seg_dist(b, co[i], co[(i + 1) % len(co)])
                                                                 for i in range(len(co)))
    # internals clearance (kinematics check): a cover bolt whose shank (r 3.3) runs through a rotating part's
    # z-cylinder keepout is pushed radially out of it when that takes <= 8 mm (traced positions are +-4 mm
    # estimates; logged), else its seat is raised so the tip ends above the keepout (below)
    r_bolt = 3.3
    ko_z = [r_ for r_ in (cfg.get("internalsKeepouts") or []) if r_["kind"] == "zcyl"
            and (r_.get("targets") is None or "clutch_cover" in r_["targets"] or "case_r" in r_["targets"])
            and r_["z"][1] > z_r - 20.0]
    moved = []
    for i_, b in enumerate(cbolts):
        for r_ in ko_z:
            c_, R_ = r_["c"], r_["d"] / 2.0 + r_bolt
            d_ = math.hypot(b[0] - c_[0], b[1] - c_[1])
            if d_ < R_ and r_["z"][1] > z_r and R_ - d_ <= 8.0 and d_ > 1e-6 and "clutch basket" not in r_["why"]:
                nb = (c_[0] + (b[0] - c_[0]) * (R_ + 0.5) / d_, c_[1] + (b[1] - c_[1]) * (R_ + 0.5) / d_)
                moved.append({"from": [round(b[0], 1), round(b[1], 1)], "to": [round(nb[0], 1), round(nb[1], 1)],
                              "byMm": round(R_ + 0.5 - d_, 2), "why": r_["why"]})
                b = nb
        cbolts[i_] = b
    checks["clutch_cover_bolts_moved"] = moved
    interior = [b for b in cbolts if depth_in(b) > 15.0]
    order_b = sorted(cbolts, key=lambda b: (b not in interior, b[1]))
    cc_len = []
    for nd, n in (("cc_bolts_45", 2), ("cc_bolts_35", 8), ("cc_bolt_30", 1), ("cc_bolt_25", 1)):
        cc_len += [bolt_len(I[N[nd]])] * n
    cc_seat = {}
    for b, Lb in zip(order_b, cc_len):
        # >= 12 mm thread in the case, <= 16 mm (the gears / balancer sweep inside the RH case wall: kinematics
        # check of the internals); a seat above the flange stands on a post
        cc_seat[b] = max(min(plateau if b in interior else z_r + fl_t, z_r + Lb - 12.0), z_r + Lb - 16.0)
        for r_ in ko_z:                              # tip above a keepout the shank still crosses (<= 4 mm lift)
            if math.hypot(b[0] - r_["c"][0], b[1] - r_["c"][1]) < r_["d"] / 2.0 + r_bolt:
                lift_ = r_["z"][1] + 0.5 - (cc_seat[b] - Lb)
                if 0.0 < lift_ and (lift_ <= 4.0 or cc_seat[b] + lift_ <= plateau):
                    cc_seat[b] += lift_
    checks["clutch_cover_bolts"] = [{"xy": [round(b[0], 1), round(b[1], 1)], "depthIn": round(depth_in(b), 1),
                                     "L": Lb, "seatZ": round(cc_seat[b], 1)} for b, Lb in zip(order_b, cc_len)]
    dome_cc = EC.dome(CL[0], CL[1], dome_r - 4.0, dome_r - 12.0, z_r + fl_t - 0.5, z_dome, 10.0)
    fboss = EC.dome(ofc[0], ofc[1], of_od / 2.0 + 3.0, of_od / 2.0 + 1.0, z_r + fl_t - 0.5, z_fb, 2.0)
    # filler seat: on the clutch dome's top when the plug footprint (head r 15) overlaps the dome base (dome_r - 4),
    # i.e. the clutch basket / plates under it (its spigot then ends above the clutch stack: kinematics check of the
    # internals, plug head vs the plates 5.1 mm at a plateau seat), else on the plateau boss
    fz = z_dome if math.hypot(filler[0] - CL[0], filler[1] - CL[1]) - 15.0 < dome_r - 4.0 else plateau + 6.0
    checks["filler_seat_z"] = round(fz, 1)
    filler_boss = EC.dome(filler[0], filler[1], 17.0, 15.0, z_r + fl_t - 0.5, fz, 2.0)
    co_prism = EC.prism(EC.face(co, fil), z_r - 1.0, plateau)
    posts = [EC.zcyl(x, y, z_r, plateau, 21.0) & co_prism for x, y in cbolts if depth_in((x, y)) > 0.0]
    lugs_cc = []
    for b in cbolts:
        if depth_in(b) < fl_off + b_r:
            i = min(range(len(co)), key=lambda i: _seg_dist(b, co[i], co[(i + 1) % len(co)]))
            a_, c_ = co[i], co[(i + 1) % len(co)]
            dx, dy = c_[0] - a_[0], c_[1] - a_[1]
            t_ = max(0.0, min(1.0, ((b[0] - a_[0]) * dx + (b[1] - a_[1]) * dy) / (dx * dx + dy * dy)))
            q = (a_[0] + t_ * dx, a_[1] + t_ * dy)
            lugs_cc.append(EC.prism(EC.lobes([b, q], b_r), z_r, z_r + fl_t))
    pockets = [EC.zcyl(x, y, cc_seat[(x, y)], 400.0, 16.0) for x, y in cbolts if depth_in((x, y)) > -8.0]
    fl_notch = [EC.zcyl(FL[0], FL[1], z_r - 1.0, 400.0, 2.0 * (r_lug + 2.0)),
                EC.zcyl(RL[0], RL[1], z_r - 1.0, 400.0, 2.0 * 14.0),
                EC.prism(EC.lobes([(RU[0], RU[1]), (RU[0] + 12.0, RU[1] - 22.0)], r_lug + 2.0), z_r - 1.0, 400.0)]
    # the traced outline is the FLANGE edge (geom_engine.py): plateau = outline inset by the flange offset
    w_in_ = EC.offset_face(EC.face(co, fil), -fl_off).outer_wire()
    n_in = max(24, int(w_in_.length / 4.0))
    co_pl = [(w_in_.position_at(k / n_in).X, w_in_.position_at(k / n_in).Y) for k in range(n_in)]
    cc_sh = EC.cover(co_pl, z_r, plateau, flange_t=fl_t, flange_offset=fl_off, fillet_r=0.0, edge_r=5.0,
                     bolts=[], bolt_r=b_r, bolt_hole=6.0 + HOLE,
                     domes=[dome_cc, fboss, filler_boss], keepouts=[], hollow=(wall, plateau - wall))
    posts += [EC.zcyl(x, y, z_r, cc_seat[(x, y)], 2.0 * b_r) for x, y in cbolts
              if depth_in((x, y)) <= 0.0 and cc_seat[(x, y)] > z_r + fl_t + 0.5]
    cc_sh = ECY.union_all([cc_sh] + posts + lugs_cc)
    cc_sh = ECY.cut_all(cc_sh, [EC.zcyl(ofc[0], ofc[1], z_fb - 6.0, z_fb + 1.0, of_od - 14.0),
                                EC.zcyl(filler[0], filler[1], fz - 16.0, fz + 1.0, 20.0 + DRILL),
                                # spot face for the filler-plug head (d 30) where the clutch dome rises above its seat
                                EC.zcyl(filler[0], filler[1], fz, 400.0, 32.0)]
                        + pockets + [rail_ko[0], plate_ko[0]] + fl_notch)
    major(N["clutch_cover"], cc_sh, "local", material=MAT["cover"], item=I[N["clutch_cover"]], side="R",
          lod="exterior", explode=ex(N["clutch_cover"]), delay=0.05)
    with pv.part(N["magneto_cover"]):
        mg = raw(K["magneto_cover"])
    mg_r, mg_z = float(mg["r"]), -float(mg["z_out"])
    mg_lobe = (float(mg["lobe"][0]), float(mg["lobe"][1]))
    lobe_r = float(mg["lobe_r"])
    mg_slot = EC.lobes([(0.0, 0.0), mg_lobe], lobe_r)
    mg_out = EC.lobes([(0.0, 0.0)], mg_r)
    # none over the balancer (-45..+27 deg); each nudged clear of the internals (kinematics check: 135 deg was in the
    # starter idle gear, 165 deg in the input-shaft LH bearing) and of the sprocket-cover front bolt (CS + (56, 8),
    # below: flange heads + bosses; 195 deg overlapped it by 2.6 mm, FR3 2026-12-17 -> 205 deg)
    mb, mb_log = _clear_ring(cfg.get("internalsKeepouts"), (0.0, 0.0), mg_r + 2.0, mg_r + 2.0,
                             (30, 65, 100, 135, 165, 205, 235, 260, 285, 312), 3.3, z_l - 12.0, z_l + 32.0, 16.0,
                             avoid=[(CS[0] + 56.0, CS[1] + 8.0)])
    checks["magneto_cover_bolts_nudged"] = mb_log
    mb.append((mg_lobe[0] - lobe_r - 2.0, mg_lobe[1] + 4.0))
    mg_dome = EC.dome(0.0, 0.0, mg_r - 2.0, mg_r - 16.0, z_l - fl_t + 0.5, mg_z, 14.0)
    # 14 mm inspection plug at -55 deg (was -40: its spigot touched a stator bolt head, kinematics check)
    p14 = (math.cos(math.radians(-55)) * (mg_r - 46.0), math.sin(math.radians(-55)) * (mg_r - 46.0))
    mg_sh = ECY.union_all([EC.prism(EC.offset_face(mg_out, fl_off), z_l, z_l - fl_t),
                           EC.prism(EC.offset_face(mg_slot, fl_off), z_l, z_l - fl_t),
                           mg_dome, EC.prism(mg_slot, z_l - fl_t + 0.5, z_l - 30.0)] +
                          [EC.zcyl(x, y, z_l, z_l - fl_t, 2.0 * b_r) for x, y in mb])
    mg_in = EC.dome(0.0, 0.0, mg_r - 2.0 - wall, mg_r - 16.0 - wall, z_l + 1.0, mg_z + wall, 14.0 - wall)
    mg_sh = ECY.cut_all(mg_sh, [mg_in,
                                EC.prism(EC.offset_face(mg_slot, -wall), z_l + 1.0, z_l - 30.0 + wall)] +
                        [EC.zcyl(x, y, z_l + 1.0, z_l - 40.0, 6.0 + HOLE) for x, y in mb] +
                        [rail_ko[1], plate_ko[1], EC.zcyl(FL[0], FL[1], z_l + 1.0, -400.0, 2.0 * (r_lug + 2.0)),
                         EC.zcyl(0.0, 0.0, mg_z - 1.0, mg_z + 12.0, 36.0 + DRILL), EC.zcyl(p14[0], p14[1], mg_z - 1.0, mg_z + 10.0, 14.0 + DRILL)])
    major(N["magneto_cover"], mg_sh, "local", material=MAT["cover"], item=I[N["magneto_cover"]], side="L",
          lod="exterior", explode=ex(N["magneto_cover"]), delay=0.05)
    with pv.part(N["sprocket_cover"]):
        sc = raw(K["sprocket_cover"])
        gs = raw(K["gear_shift_cover"])
    sc_r, sc_z = float(sc["r"]), -float(sc["z_out"])
    gs_c = (float(gs["c"][0]), float(gs["c"][1]))
    gs_a, gs_b, gs_z = float(gs["a"]), float(gs["b"]), -float(gs["z_out"])
    # the cover stays above the case bottom (the cradle rail runs alongside below it) and clear of the magneto-cover
    # flange + its bolt heads
    sc_floor = bottom + 4.0
    kos_int = cfg.get("internalsKeepouts")
    # ---- gear-shift cover 11371-12D30 (112A ref 22): it covers the gearshift cam pawl / cam driven gear / stopper /
    # shaft arm (SM 3-1: removable from the LEFT with the engine in place), so its 6 bolts (ref 25 6x35, ref 26 4 x 6x30,
    # ref 27 6x20) sit AROUND that mechanism and thread into case bosses whose columns are clear of it over each bolt's
    # reach (kinematics check 2026-12-17: the old ring at 0.78 / 0.74 of the 80 x 52 oval ran 0.7-3.1 mm into the cam
    # driven gear, shift shaft, cam guide and stopper plate; task dr-m2-fixes).  Search: candidate seats on rings
    # around the mechanism centre (gs_c), each with its free depth (longest of 35 / 30 / 20 whose r 3.3 shank column
    # from the seat clears every internals keep-out), 6 target directions, nearest free seat per direction; the cover
    # outline is the rounded hull of the bolt bosses (r 7) and the param oval.
    fixed_sc = [(CS[0] + 56.0, CS[1] + 8.0), (CS[0] - 10.0, CS[1] + 56.0)]

    def _free_len(q):
        for Lq in (35.0, 30.0, 20.0):
            if not _ko_hits(kos_int, q, 3.3, gs_z - 2.0, gs_z + Lq + 0.5):
                return Lq
        return 0.0

    def _in_case(q, m):
        return FT.inside_polygon(q, outline, margin=m) if hasattr(FT, "inside_polygon") else True

    gs_cands = []
    for rr in [x * 2.5 for x in range(10, 33)]:
        for ang in range(0, 360, 4):
            q = (gs_c[0] + rr * math.cos(math.radians(ang)), gs_c[1] + rr * math.sin(math.radians(ang)) * 0.85)
            if q[1] < bottom + 9.0 or not _in_case(q, 9.0):
                continue
            if math.hypot(q[0], q[1]) < mg_r + fl_off + 9.0 or any(math.hypot(q[0] - o[0], q[1] - o[1]) < 16.0
                                                                   for o in list(mb) + fixed_sc):
                continue
            fl_ = _free_len(q)
            if fl_ >= 20.0:
                gs_cands.append((rr, ang, q, fl_))
    gs_bolts, gs_free, gs_log = [], [], []
    for k_, a_t in enumerate((25, 85, 145, 205, 265, 325)):
        need = 20.0 if k_ == 4 else 30.0                     # the 6x20 (ref 27) on the lower ear
        best = None
        for rr, ang, q, fl_ in gs_cands:
            da = abs((ang - a_t + 180) % 360 - 180)
            if da > 32 or fl_ < need or any(math.hypot(q[0] - o[0], q[1] - o[1]) < 18.0 for o in gs_bolts):
                continue
            key = (rr + 0.4 * da, -fl_)
            if best is None or key < best[0]:
                best = (key, q, fl_, rr, ang)
        if best is None:
            gs_log.append({"target": a_t, "unresolved": True})
            continue
        gs_bolts.append(best[1])
        gs_free.append(best[2])
        gs_log.append({"target": a_t, "angle": best[4], "r": best[3], "freeLenMm": best[2],
                       "at": [round(best[1][0], 1), round(best[1][1], 1)]})
    # catalogue lengths to seats: 6x35 on the deepest free column, 6x20 on the shallowest, 6x30 on the rest
    gs_order = sorted(range(len(gs_bolts)), key=lambda i: -gs_free[i])
    i35, i20 = gs_order[0], gs_order[-1]
    rest_ = [i for i in range(len(gs_bolts)) if i not in (i35, i20)]
    gs_bolts = [gs_bolts[i35]] + [gs_bolts[i] for i in rest_] + [gs_bolts[i20]]
    gs_lens = [35.0] + [30.0] * len(rest_) + [20.0]
    bad = [(q, Lq) for q, Lq in zip(gs_bolts, gs_lens) if _ko_hits(kos_int, q, 3.3, gs_z - 2.0, gs_z + Lq + 0.5)]
    checks["gear_shift_cover_bolts"] = {"placed": gs_log, "lengths": gs_lens, "unresolved": len(bad)}
    oval_pts = [(gs_c[0] + gs_a / 2.0 * math.cos(math.radians(t)), gs_c[1] + gs_b / 2.0 * math.sin(math.radians(t)))
                for t in range(0, 360, 15)]
    gs_boss_r = 7.0
    gs_hull = FT._hull2d([(x, y) for x, y in gs_bolts] + [(x, max(y, bottom + 9.0)) for x, y in oval_pts])
    gs_face = EC.lobes(gs_hull, gs_boss_r)
    # keep the cover face out of the engine sprocket's swept disc (15T, OD 84 per geom.engine.sprocket_cover, + 2 mm):
    # the hull's lobe offset otherwise reached 2.1 mm into engine_sprocket_l of the drivetrain package (FR3)
    spr_clear_r = sc_r - 8.0
    gs_face = max((gs_face - EC.face([(CS[0] + spr_clear_r * math.cos(math.radians(t)),
                                       CS[1] + spr_clear_r * math.sin(math.radians(t))) for t in range(0, 360, 5)])).faces(),
                  key=lambda f_: f_.area)
    # sprocket cover 11361-32E00: around the countershaft and over the gear-shift cover (+ 3 wall + 1 gap)
    sc_pts = [(CS[0] + (sc_r - 11.0) * math.cos(math.radians(t)), CS[1] + (sc_r - 11.0) * math.sin(math.radians(t)))
              for t in range(0, 360, 10)] + list(gs_hull)
    sc_hull = FT._hull2d(sc_pts)
    sc_face = EC.lobes(sc_hull, 11.0)

    def in_sc(q, m=0.0):
        return FT.inside_polygon(q, sc_hull) or min(_seg_dist(q, sc_hull[i], sc_hull[(i + 1) % len(sc_hull)])
                                                     for i in range(len(sc_hull))) < 11.0 + m
    # cover bolts outside the 15T sprocket + chain envelope (pitch r 38.2 + half plate height 7.5 + 3 mm, + boss r 6):
    # >= 55 mm from the countershaft (2026-12-17, dr-drive-intake-exhaust); the lower bolt (was under the gear-shift
    # cover) on the sprocket-cover rim outside the gear-shift cover, clear of the internals over its 35 mm reach
    sc_low = None
    tgt = (gs_c[0] + 12.0, sc_floor + 9.0)
    rim = []
    for i in range(len(sc_hull)):
        p0, p1 = sc_hull[i], sc_hull[(i + 1) % len(sc_hull)]
        L_ = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        nx_, ny_ = (p1[1] - p0[1]) / (L_ or 1.0), -(p1[0] - p0[0]) / (L_ or 1.0)   # outward for a CCW hull
        for k2 in range(int(L_ / 2.0) + 1):
            f_ = k2 * 2.0 / (L_ or 1.0)
            rim.append((p0[0] + f_ * (p1[0] - p0[0]) + nx_ * 3.0, p0[1] + f_ * (p1[1] - p0[1]) + ny_ * 3.0))
    for q in sorted(rim, key=lambda q: math.hypot(q[0] - tgt[0], q[1] - tgt[1])):
        if q[1] < sc_floor + 8.0 or not _in_case(q, 8.0):
            continue
        if math.hypot(q[0] - CS[0], q[1] - CS[1]) < 55.0 or math.hypot(q[0], q[1]) < mg_r + fl_off + 9.0:
            continue
        if any(math.hypot(q[0] - o[0], q[1] - o[1]) < 16.0 for o in list(gs_bolts) + list(mb) + fixed_sc):
            continue
        if min(_seg_dist(q, gs_hull[i], gs_hull[(i + 1) % len(gs_hull)]) for i in range(len(gs_hull))) < gs_boss_r + 8.0 \
                or FT.inside_polygon(q, gs_hull):
            continue
        if _ko_hits(kos_int, q, 3.3, sc_z - 2.0, sc_z + 35.5):
            continue
        sc_low = q
        break
    if sc_low is None:
        sc_low = (gs_c[0] + 12.0, max(gs_c[1] - sc_r + 9.0, sc_floor + 9.0))
        checks["sprocket_cover_low_bolt"] = "fallback (no free rim seat)"
    sc_bolts = [fixed_sc[0], sc_low, fixed_sc[1]]
    shaft = [k_ for k_ in (kos_int or []) if k_.get("kind") == "zcyl" and k_.get("why") == "gearshift shaft"]
    shaft_cuts = [EC.zcyl(k_["c"][0], k_["c"][1], z_l + 1.0, -400.0, float(k_["d"]) + 2.0) for k_ in shaft]
    sc_sh = EC.round_face_edges(EC.prism(sc_face, z_l, sc_z), sc_z, 4.0)
    sc_sh = ECY.cut_all(sc_sh, [ECY.box(-400.0, 400.0, -400.0, sc_floor, -400.0, 400.0),
                                EC.prism(EC.offset_face(mg_out, fl_off + 1.0), z_l + 1.0, -400.0),
                                ] + [EC.zcyl(x, y, z_l + 1.0, -400.0, 17.0) for x, y in mb])
    sc_sh = ECY.cut_all(sc_sh, [EC.prism(EC.offset_face(sc_face, -3.0), z_l + 1.0, sc_z + 3.0),
                                EC.prism(EC.face([(CS[0] - 25.0, CS[1] - 70.0), (CS[0] - 300.0, CS[1] - 70.0),
                                                  (CS[0] - 300.0, CS[1] + 70.0), (CS[0] - 25.0, CS[1] + 70.0)]),
                                         z_l + 1.0, sc_z + 3.0), rail_ko[1], plate_ko[1]])
    # bolt bosses trimmed by the magneto-cover flange (+1 mm): the front boss at CS + (56, 8) reached 2.1 mm into it
    # (FR3 2026-12-17); the boss keeps its seat face above the flange; the lower boss stops at the gear-shift cover
    sc_sh = ECY.union_all([sc_sh] + [ECY.cut_all(EC.zcyl(x, y, z_l, sc_z + 0.5, 12.0),
                                                 [EC.prism(EC.offset_face(mg_out, fl_off + 1.0), z_l + 1.0, z_l - fl_t - 1.0),
                                                  EC.prism(EC.offset_face(gs_face, 1.0), z_l + 1.0, gs_z - 1.0)])
                                     for x, y in sc_bolts])
    sc_sh = ECY.cut_all(sc_sh, [EC.zcyl(x, y, z_l + 1.0, sc_z - 1.0, 6.0 + HOLE) for x, y in sc_bolts] + shaft_cuts)
    major(N["sprocket_cover"], sc_sh, "local", material=MAT["sprocket_cover"], item=I[N["sprocket_cover"]], side="L",
          lod="exterior", explode=ex(N["sprocket_cover"]), delay=0.0)
    gs_wall = 3.0
    gs_sh = EC.prism(gs_face, z_l, gs_z)
    gs_sh = ECY.cut_all(gs_sh, [EC.prism(EC.offset_face(gs_face, -gs_wall), z_l + 1.0, gs_z + gs_wall)])
    gs_sh = ECY.union_all([gs_sh] + [EC.zcyl(x, y, z_l, gs_z, 2.0 * 6.0) for x, y in gs_bolts])
    gs_sh = ECY.cut_all(gs_sh, [EC.zcyl(x, y, z_l + 1.0, gs_z - 1.0, 6.0 + HOLE) for x, y in gs_bolts] + shaft_cuts)
    major(N["gear_shift_cover"], gs_sh, "local", material=MAT["cover"], item=I[N["gear_shift_cover"]], side="L",
          lod="detail", explode=ex(N["gear_shift_cover"]), delay=0.1)

    # ============================================================ small parts (exported directly; drilled holes
    # for their fasteners go into the major parts)
    cap_t = 6.0
    ofe = [((of_od / 2.0 - 4.0) * math.cos(math.radians(a)), (of_od / 2.0 - 4.0) * math.sin(math.radians(a)))
           for a in (90, 210, 330)]
    B.part(N["filter_cap"], EP.eared_cap(outline_face=EP.circle_face(of_od - 6.0), h=cap_t, ears=ofe, ear_r=7.0,
                                         hole=6.0 + HOLE, boss=(of_od * 0.45, 3.0)),
           parent="rig_engine", matrix=m_t(ofc[0], ofc[1], z_fb), material=MAT["cover"], item=I[N["filter_cap"]],
           side="R", lod="exterior", group="engine", explode=ex(N["filter_cap"]), delay=0.0)
    B.part(N["lens"], EP.lens(od=lens_od, h=2.5, ring_w=3.0), parent="rig_engine", matrix=m_t(lens_c[0], lens_c[1], plateau),
           material=MAT["lens"], item=I[N["lens"]], side="R", lod="detail", group="engine", explode=ex(N["lens"]))
    B.part(N["filler"], EP.filler_plug(d=20.0, L=10.0, head_d=30.0, head_h=10.0, tab_w=6.0, tab_h=8.0),
           parent="rig_engine", matrix=m_t(filler[0], filler[1], fz), material=MAT["plug_dark"],
           item=I[N["filler"]], side="R", lod="exterior", group="engine", explode=ex(N["filler"]))
    B.part(N["mag_plug36"], EP.round_plug(od=42.0, h=5.0, spigot_d=36.0, spigot_h=10.0, dish=0.8), parent="rig_engine",
           matrix=m_mul(m_t(0.0, 0.0, mg_z), m_rx(180)), material=MAT["plug_silver"], item=I[N["mag_plug36"]],
           side="L", lod="detail", group="engine", explode=ex(N["mag_plug36"]))
    plug14 = EP.hex_plug(d=14.0, L=12.0, s=17.0, k=7.0, flange_d=19.0, flange_t=1.5)
    B.part(N["mag_plug14"], plug14, parent="rig_engine", matrix=m_mul(m_t(p14[0], p14[1], mg_z), m_rx(180)),
           material=MAT["plug"], item=I[N["mag_plug14"]], side="L", lod="detail", group="engine", explode=ex(N["mag_plug14"]))
    drain = [-60.0, bottom, -30.0]
    B.part(N["case_plug_drain"], plug14, parent="rig_engine", matrix=m_frame(drain, [1, 0, 0], [0, -1, 0]),
           material=MAT["plug"], item=I[N["case_plug_drain"]], side="L", lod="detail", group="engine",
           explode=ex(N["case_plug_drain"]))
    drill(drain, [0, 1, 0], 14.0, 12.0)
    spots.append((list(drain), [drain[0], drain[1] - 9.5, drain[2]], 20.0))          # plug hex + flange clearance
    pf = [_x_at(outline, 20.0), 20.0, -40.0]
    B.part(N["case_plug_front"], plug14, parent="rig_engine", matrix=m_frame(pf, [0, 0, 1], [1, 0, 0]),
           material=MAT["plug"], item=I[N["case_plug_front"]], side="L", lod="detail", group="engine",
           explode=ex(N["case_plug_front"]))
    drill(pf, [-1, 0, 0], 14.0, 12.0)
    spots.append((list(pf), [pf[0] + 9.5, pf[1], pf[2]], 20.0))
    # spark plugs
    for p, node in zip(plugs, N["spark_plug"]):
        seat_l = c2l(p["seat"][0], p["seat"][1], p["seat"][2])
        dl_ = cdir(p["dir"][0], p["dir"][1], p["dir"][2])
        sh = EP.spark_plug(thread_d=float(sd["thread"]), reach=reach, hex_s=float(sd["hex"]),
                           hex_h=float(env["hexHeight"]), above_hex=float(env["insulatorAboveHex"]),
                           terminal_d=float(env["terminalDia"]), gasket_od=float(sd["hex"]) + 1.0)
        B.part(node, sh, parent="rig_engine", matrix=m_dir(seat_l, dl_), material=MAT["spark_plug"], item=I[node],
               side="R" if p["side"] > 0 else "L", lod="exterior", group="engine", explode=ex(node))
    # inspection caps on the cam housing front / rear faces
    ears_c = [(cap_a / 2.0 + 7.5, 0.0), (-(cap_a / 2.0 + 7.5), 0.0)]      # bolt heads (dc 14) clear of the cap body
    cap_shape = EP.eared_cap(outline_face=EP.oval_face(cap_a, cap_b), h=cap_h * 0.5, ears=ears_c, ear_r=6.0,
                             hole=6.0 + HOLE, boss=(min(cap_a, cap_b) * 0.6, cap_h * 0.5))
    cap_bolt_m = []
    # exhaust cap: housing front face (103A drawing); intake cap: the housing rear face is taken by the head-hanger
    # lug and the frame's hanger plates (|z| 18-23 mm, a 50 mm cap does not fit between them), so it sits on the
    # rear of the housing top, facing up, its long axis along w (the 34 mm width fits between the plates); centred
    # between the housing's rear edge and the OD30 plug (position estimated, see notes.inspection_cap_intake)
    # long axis along z (was along w: its front ear bolt, 6x20, then reached into the exhaust rocker arm - kinematics
    # check of the internals); the ears at z +-(a/2 + 7.5) clear the rocker arms (|z| <= 24.5) and the shafts
    ear_ext = cap_b / 2.0
    w_in = (-c_r + float(cpl["od30_w"]) - 15.0) / 2.0
    w_dir = [0.0, 0.0, 1.0]
    cap_place = ((N["cap_ex"], c2l(c_f, cap_s, 0.0), cdir(1.0, 0.0), [0.0, 0.0, 1.0]),
                 (N["cap_in"], c2l(w_in, ctop, 0.0), cdir(0.0, 1.0), w_dir))
    for node, pc, nrm, xd in cap_place:
        B.part(node, cap_shape, parent="rig_engine", matrix=m_frame(pc, xd, nrm),
               material=MAT["cover"], item=I[node], side="C", lod="exterior", group="engine", explode=ex(node))
        for exz, _ in ears_c:
            pb = [pc[i] + nrm[i] * cap_h * 0.35 + xd[i] * exz for i in range(3)]
            cap_bolt_m.append(m_dir(pb, [-c for c in nrm]))
    checks["inspection_cap_intake_w"] = {"w": round(w_in, 1), "rearEdgeClear": round(w_in - ear_ext + c_r, 1),
                                         "od30Clear": round(float(cpl["od30_w"]) - 15.0 - (w_in + ear_ext), 1)}
    notes["inspection_cap_intake"] = (f"intake inspection cap on the cam-housing top at w {w_in:.1f} (rear), facing up, "
                                      "long axis along z (ear bolts clear of the rocker arms): the rear face is occupied by the head-hanger lug + frame "
                                      "hanger plates in this estimate; 103A drawing shows it on the rear face - open")
    # cam-housing plugs: OD30 (ref 24) on the top, 14x12 x2 (ref 18) on the right side
    p30 = c2l(float(cpl["od30_w"]), ctop, 0.0)
    B.part(N["plug_od30"], EP.round_plug(od=30.0, h=4.0, spigot_d=26.0, spigot_h=8.0, dish=1.0), parent="rig_engine",
           matrix=m_frame(p30, [0.0, 0.0, 1.0], cdir(0.0, 1.0)), material=MAT["plug_silver"], item=I[N["plug_od30"]],
           side="C", lod="detail", group="engine", explode=ex(N["plug_od30"]))
    drill(p30, cdir(0.0, -1.0), 26.0, 8.0)
    hp14 = []
    for w in cpl["plug14_w"]:
        pp14 = c2l(float(w), float(cpl["plug14_s"]), c_hw)
        hp14.append(m_frame(pp14, [1.0, 0.0, 0.0], [0.0, 0.0, 1.0]))
        drill(pp14, [0, 0, -1], 14.0, 12.0)
    B.template("engine_plug_14x12", plug14)
    B.instances(N["head_plugs14"], "engine_plug_14x12", [f"{N['head_plugs14']}_{k + 1}" for k in range(len(hp14))], hp14,
                parent="rig_engine", material=MAT["plug"], item=I[N["head_plugs14"]], side="R",
                explode=ex(N["head_plugs14"]), group="engine")
    # intake pipe + clamp
    ip_len = 34.0
    ip = EP.intake_pipe(bore=in_d, od=in_d + 10.0, length=ip_len, flange_face=EP.circle_face(in_boss), flange_t=8.0,
                        screws=[(scr_z, 0.0), (-scr_z, 0.0)], screw_r=7.0, screw_hole=6.0 + HOLE, bead_d=in_d + 14.0)
    p_face = c2l(pin[0], pin[1], 0.0)
    i_dir = cdir(idir[0], idir[1])
    B.part(N["intake_pipe"], ip, parent="rig_engine", matrix=m_frame(p_face, [0.0, 0.0, 1.0], i_dir),
           material=MAT["rubber"], item=I[N["intake_pipe"]], side="C", lod="exterior", group="engine",
           explode=ex(N["intake_pipe"]), extra={"carbEndMm": [round(p_face[i] + i_dir[i] * ip_len + CR[i] * (i < 2), 1)
                                                              for i in range(3)]})
    cl_p = [p_face[i] + i_dir[i] * (ip_len - 16.0) for i in range(3)]
    B.part(N["intake_clamp"], EP.band_clamp(id_=in_d + 11.0, w=9.0, t=1.2, lug=10.0), parent="rig_engine",
           matrix=m_frame(cl_p, [0.0, 0.0, 1.0], i_dir), material=MAT["clamp"], item=I[N["intake_clamp"]], side="C",
           lod="detail", group="engine", explode=ex(N["intake_clamp"]))
    # rubber pad (103A ref 31) between two front head fins, RH
    pad_k = min(range(len(fin_s_h) - 1), key=lambda k: abs(fin_s_h[k] - (ex_s - 22.0)))
    pad_s0, pad_s1 = fin_s_h[pad_k] + fin_t / 2.0, fin_s_h[pad_k + 1] - fin_t / 2.0
    w_tip = min(ECY.interp(tipF, fin_s_h[pad_k]), ECY.interp(tipF, fin_s_h[pad_k + 1]))
    pad_sh = ECY.box(w_tip - 22.0, w_tip - 4.0, pad_s0, pad_s1, stud_z + 16.0, stud_z + 38.0)
    B.part(N["pad"], pad_sh, parent="rig_engine", matrix=M_CYL, material=MAT["rubber"], item=I[N["pad"]], side="R",
           lod="detail", group="engine", explode=ex(N["pad"]))
    # starter motor (301A ref 1): body along app z from the boss face on the left case, flange with 2 ears bolted
    # along the axis into the boss (SM 6-3 photo: flange-mounted, pinion into the LH case)
    st_len = st_z1 - st_z0
    case_top = max(_x_at([(q[1], q[0]) for q in outline], x_, side=max) for x_ in (st_ax[0] - 14.0, st_ax[0] + 14.0))
    term_r = 3.0                                          # M6 terminal post (nut 301A ref 10)
    st_fl_t = 8.0
    ears_rel = [(e[0] - st_ax[0], e[1] - st_ax[1]) for e in st_ears]
    st_parts = [EP._zc(st_od / 2.0, 0.0, st_len), EP._zc(st_od / 2.0 + 0.8, st_len - 14.0, st_len - 11.0),
                EP._zc(10.0, -8.0, 0.0),
                # terminal post pointing rearward (straight up it reached 7 mm into the carburettor float bowl
                # of the intake package, FR3; dr-m2-fixes)
                bd.Solid.make_cylinder(term_r, 14.0, bd.Plane(origin=(-(st_od / 2.0 - 2.0), 0.0, st_len - 22.0), z_dir=(-1, 0, 0))),
                FT._extrude_z(EC.lobes([(0.0, 0.0)] + ears_rel, st_ear_r), 0.0, st_fl_t)]
    st_sh = ECY.cut_all(ECY.union_all(st_parts), [EC.zcyl(x, y, -1.0, st_fl_t + 1.0, 6.0 + HOLE) for x, y in ears_rel])
    st_term = [st_ax[0] - st_od / 2.0 - 5.0, st_ax[1], st_z0 + st_len - 22.0]
    checks["starter_case_top_y"] = round(case_top, 2)
    B.part(N["starter"], st_sh, parent="rig_engine", matrix=m_t(st_ax[0], st_ax[1], st_z0), material=MAT["starter"],
           item=I[N["starter"]], side="C", lod="exterior", group="engine", explode=ex(N["starter"]), delay=0.1,
           extra={"axisMm": [st_ax[0], st_ax[1]], "zSpanMm": [st_z0, st_z1]})
    # breather cover
    brc = EP.breather_cover(lx=44.0, ly=30.0, h=10.0, screws=[(16.0, 0.0), (-16.0, 0.0)], screw_r=6.0,
                            screw_hole=6.0 + HOLE, spigot_d=10.0, spigot_len=12.0)
    # spigot points rearward (-x): pointing forward it ended 11 mm short of the starter motor, leaving no room for the
    # OD 15 breather tube to turn (cable routing 2026-12-18; spigot direction estimated, the hose runs rearward/up to
    # the air-cleaner box, SM 7-17)
    B.part(N["breather"], brc, parent="rig_engine", matrix=m_frame([br[0], br[1], br[2]], [-1, 0, 0], [0, 1, 0]),
           material=MAT["plastic"], item=I[N["breather"]], side="L", lod="exterior", group="engine", explode=ex(N["breather"]))
    # oil pipe (117A ref 1): cam-housing union (12x27) -> down behind the cylinder -> junction over the crankcase
    # top -> two 10x24 unions on the case top (crankshaft-side feed forward, countershaft feed rearward)
    eye_od, eye_t = 22.0, 14.0
    hd = [float(v) for v in op["head"]]
    E_hd = c2l(hd[0], hd[1], hd[2] + eye_t / 2.0)                 # eye on the housing right face, axis +z
    E_tm = [tm_x, case_top_at(tm_x) + eye_t / 2.0, tm_z]          # eyes on the case top, axis +y
    E_cs = [cs_x, cs_top + eye_t / 2.0, cs_z]
    J = [float(v) for v in op["junction"]]
    desc = [c2l(float(w), float(s_), float(z)) for w, s_, z in op["descend"]]
    main = [c2l(hd[0] - (eye_od / 2.0 - 1.0), hd[1], E_hd[2]), c2l(hd[0] - eye_od / 2.0 - 10.0, hd[1], E_hd[2])] + \
        desc + [J]
    fwd = [J, [E_tm[0] - eye_od / 2.0 - 14.0, E_tm[1], E_tm[2] + 6.0], [E_tm[0] - (eye_od / 2.0 - 1.0), E_tm[1], E_tm[2]]]
    rear = [J, [E_cs[0] + eye_od / 2.0 + 14.0, E_cs[1], E_cs[2] + 6.0], [E_cs[0] + (eye_od / 2.0 - 1.0), E_cs[1], E_cs[2]]]
    pipe_parts = [FT.tube(pl, op_od, [8.0] * (len(pl) - 2)) for pl in (main, fwd, rear)]
    for c, ax_, d_ in ((E_hd, (0.0, 0.0, 1.0), 12.0), (E_tm, (0.0, 1.0, 0.0), 10.0), (E_cs, (0.0, 1.0, 0.0), 10.0)):
        p0 = [c[i] - ax_[i] * eye_t / 2.0 for i in range(3)]
        pipe_parts.append(ECY.cut_all(ECY.cyl(tuple(p0), tuple(p0[i] + ax_[i] * eye_t for i in range(3)), eye_od),
                                      [ECY.cyl(tuple(p0[i] - ax_[i] for i in range(3)),
                                               tuple(p0[i] + ax_[i] * (eye_t + 1.0) for i in range(3)), d_ + HOLE)]))
    pipe = ECY.union_all(pipe_parts)
    B.part(N["oil_pipe"], pipe, parent="rig_engine", material=MAT["oil_pipe"], item=I[N["oil_pipe"]], side="R",
           lod="exterior", group="engine", explode=ex(N["oil_pipe"]),
           extra={"route": "cam housing RH (union 12x27) -> behind the cylinder -> crankcase top: crank-side (fwd) and "
                           "countershaft (rear) unions 10x24; SM 4-15 / 4-16, 117A; positions estimated"})
    union_m = {"hd": ([E_hd[0], E_hd[1], hd[2] + eye_t], [0, 0, -1]),
               "tm": ([E_tm[0], E_tm[1] + eye_t / 2.0, E_tm[2]], [0, -1, 0]),
               "cs": ([E_cs[0], E_cs[1] + eye_t / 2.0, E_cs[2]], [0, -1, 0])}

    # ============================================================ catalogue hardware
    hw_log = []

    def hw(node, item, mats, *, side, lod="detail", explode=(0, 0, 0), delay=0.0, material=None, holes=True):
        _, it = B.items[item]
        std = cfg["std"]
        if item in std:
            spec, tag, tol, why = std[item]
            spec = dict(spec)
        else:
            tag, tol, why = "oem-manual", None, f"catalogue name {it['oemName']!r} ({it['partNo']})"
            spec = SP.parse_std_spec(it["oemName"], it["partNo"], cfg["maker"])
        res = SP.resolve(spec)
        if res["status"] != "resolved":
            raise ValueError(f"{node}: {spec} unresolved {res}")
        d = res["dims"]
        u = pv.uses.setdefault(node, {})
        u[f"stdSpec:{item}"] = {"key": f"stdSpec:{item}", "tag": tag, "src": why,
                                "v": {k: spec.get(k) for k in ("d", "D", "L", "B") if spec.get(k)},
                                **({"tol": tol} if tol is not None else {}), **({"verified": False} if tag == "estimated" else {})}
        u[f"std_parts:{res['kind']}:{d.get('key', '')}"] = {
            "key": f"std_parts:{res['kind']}:{d.get('key', '')}", "tag": d.get("tag", "derived"),
            "src": f"std_parts.json {d.get('src', '')} {d.get('sourceUrl', '')}".strip() or "std_parts.json",
            **({"tol": d["tol"]} if d.get("tol") is not None else {})}
        name = SP.mesh_name(spec)
        B.template(name, SP.make(spec))
        mat = material or (MAT["washer"] if res["kind"] == "washer" else MAT["bolt"])
        nodes = [node] if len(mats) == 1 else [f"{node}_{k + 1}" for k in range(len(mats))]
        B.instances(node, name, nodes, mats, parent="rig_engine", material=mat, item=item, side=side, lod=lod,
                    explode=explode, delay=delay, group="engine")
        if holes and res["kind"] != "nut" and not res["kind"].startswith("nut"):
            dd, LL = float(d["d"]), float(d["L"])
            for M in mats:
                p = [M[0][3], M[1][3], M[2][3]]
                v = [-M[0][2], -M[1][2], -M[2][2]]
                if res["kind"] == "bolt-stud":
                    drill([p[i] - v[i] * LL / 2.0 for i in range(3)], v, dd, LL)
                else:
                    drill(p, v, dd, LL)
                    # spot face: the head's own envelope (dia + 1, height + 0.8) is kept clear in the casting
                    hd = max(float(d.get(k_, 0.0) or 0.0) for k_ in ("dc", "dk", "e", "s")) + 1.0
                    hk = float(d.get("k", 0.0) or 0.0) + 0.8
                    if hd > 1.0 and hk > 0.8:
                        spots.append((list(p), [p[i] - v[i] * hk for i in range(3)], hd))
        hw_log.append({"node": node, "item": item, "count": len(mats), "spec": {k: spec.get(k) for k in ("kind", "d", "L")}})
        return spec, d

    # head bolts M10 (103A refs 12 x2, 14, 15): heads seated at bolt_seat
    hbm = {180.0: [], 190.0: [], 200.0: []}
    for (w, z), Lb in zip(hb_pos, hb_len):
        hbm[Lb].append(m_dir(c2l(w, bolt_seat, z), cdir(0.0, -1.0)))
    hw(N["head_bolts_180"], I[N["head_bolts_180"]], hbm[180.0], side="C", lod="internal", explode=ex("head_bolts"))
    hw(N["head_bolt_190"], I[N["head_bolt_190"]], hbm[190.0], side="C", lod="internal", explode=ex("head_bolts"))
    hw(N["head_bolt_200"], I[N["head_bolt_200"]], hbm[200.0], side="C", lod="internal", explode=ex("head_bolts"))
    top_m = lambda pts: [m_dir(c2l(w, ctop, z), cdir(0.0, -1.0)) for w, z in pts]       # noqa: E731
    hw(N["head_bolts_115"], I[N["head_bolts_115"]], top_m(b115), side="C", explode=ex("cover_bolts"))
    hw(N["cover_bolts_55"], I[N["cover_bolts_55"]], top_m(b55), side="C", explode=ex("cover_bolts"))
    lob_m = lambda pts: [m_dir(c2l(w, top_s + 9.0, z), cdir(0.0, -1.0)) for w, z in pts]  # noqa: E731
    hw(N["cover_bolts_25"], I[N["cover_bolts_25"]], lob_m(cov_bolts_25), side="C", explode=ex("cover_bolts"))
    hw(N["cover_bolts_30"], I[N["cover_bolts_30"]], lob_m(cov_bolts_30), side="C", explode=ex("cover_bolts"))
    # exhaust studs (103A ref 10) + nuts (ref 16) on the port flange
    hw(N["ex_studs"], I[N["ex_studs"]], [m_dir(c2l(ex_face, ex_s, sz * stud_z), cdir(-1.0, 0.0)) for sz in (-1, 1)],
       side="C", explode=ex("ex_studs"))
    ex_fl_t = 9.0
    hw(N["ex_nuts"], I[N["ex_nuts"]], [m_dir(c2l(ex_face + ex_fl_t, ex_s, sz * stud_z), cdir(-1.0, 0.0)) for sz in (-1, 1)],
       side="C", explode=ex("ex_studs"))
    notes["exhaust_nuts"] = (f"seated {ex_fl_t} mm off the port face (exhaust header flange thickness, E): on the studs, "
                             "the header flange comes with the exhaust package")
    hw(N["cap_bolts"], I[N["cap_bolts"]], cap_bolt_m, side="C", explode=ex("cap_bolts"))
    hw(N["intake_screws"], I[N["intake_screws"]],
       [m_dir([p_face[i] + i_dir[i] * 8.0 + (sz * scr_z if i == 2 else 0.0) for i in range(3)], [-c for c in i_dir])
        for sz in (-1, 1)], side="C", explode=ex("intake_screws"))
    # cylinder base studs (107A ref 2) + nuts (ref 3) on the base ears
    hw(N["base_studs"], I[N["base_studs"]], [m_dir(c2l(w, base_s, z), cdir(0.0, -1.0)) for w, z in base_ears], side="L",
       explode=ex("base_studs"))
    hw(N["base_nuts"], I[N["base_nuts"]], [m_dir(c2l(w, base_s + 7.0, z), cdir(0.0, -1.0)) for w, z in base_ears],
       side="L", explode=ex("base_studs"))
    # crankcase bolts (108A refs 2-4): from the left along the case perimeter, clear of covers / lugs / bosses
    perim = _perimeter_points(outline, inset=9.0, n=72, fillet=fil)
    free = [p for p in perim if not (_in_lobes(p, [(0.0, 0.0)], mg_r + fl_off + 7.0)
                                     or _in_lobes(p, [(0.0, 0.0), mg_lobe], lobe_r + fl_off + 7.0)
                                     or in_sc(p, 7.0))
            and all(math.hypot(p[0] - m[0][0], p[1] - m[0][1]) > 26.0 for m in mounts.values())
            and math.hypot(p[0] - st_ax[0], p[1] - st_ax[1]) > st_od / 2.0 + 12.0
            and not (abs(p[0] - br[0]) < 34.0 and abs(p[1] - br[1]) < 34.0)
            and not (abs(l2c(p[0], p[1])[0]) < deck_h + 8 and l2c(p[0], p[1])[1] > base_s - 30.0)
            and math.hypot(p[0] - pf[0], p[1] - pf[1]) > 18.0
            and all(math.hypot(p[0] - (rx - CR[0]), p[1] - (ry - CR[1])) > 26.0 for rx, ry in lay["rollers"])
            # shank clear of the internals over the shortest bolt's reach (kinematics check: the balancer weight
            # swept a 6x40 at x 134)
            and not _ko_hits(cfg.get("internalsKeepouts"), p, 3.3, z_l, z_l + 40.0)]
    need = 16
    pick = [free[int(k * len(free) / need)] for k in range(need)] if len(free) >= need else free
    lens_ = [60.0] * 4 + [40.0] * 9 + [80.0] * 3
    by_len = {60.0: [], 40.0: [], 80.0: []}
    for p, Lb in zip(pick, lens_):
        by_len[Lb].append(m_dir([p[0], p[1], z_l], [0, 0, 1]))
    for Lb, nd in ((60.0, N["case_bolts_60"]), (40.0, N["case_bolts_40"]), (80.0, N["case_bolts_80"])):
        if by_len[Lb]:
            hw(nd, I[nd], by_len[Lb], side="L", explode=ex("case_bolts"))
    checks["case_bolts_placed"] = len(pick)
    # clutch-cover bolts (112A refs 5 x2 = the interior posts first, 6 x8, 7, 8)
    cb_m = [m_dir([x, y, cc_seat[(x, y)]], [0, 0, -1]) for x, y in order_b]
    k0 = 0
    for nd, n in ((N["cc_bolts_45"], 2), (N["cc_bolts_35"], 8), (N["cc_bolt_30"], 1), (N["cc_bolt_25"], 1)):
        hw(nd, I[nd], cb_m[k0:k0 + n], side="R", explode=ex("cc_bolts"))
        k0 += n
    hw(N["mag_bolts"], I[N["mag_bolts"]], [m_dir([x, y, z_l - fl_t], [0, 0, 1]) for x, y in mb], side="L",
       explode=ex("mag_bolts"))
    hw(N["sc_bolts"], I[N["sc_bolts"]], [m_dir([x, y, sc_z], [0, 0, 1]) for x, y in sc_bolts], side="L",
       explode=ex("sc_bolts"))
    gsb = [m_dir([x, y, gs_z], [0, 0, 1]) for x, y in gs_bolts]
    assert gs_lens[:1] == [35.0] and gs_lens[1:5] == [30.0] * 4 and gs_lens[5:6] == [20.0], gs_lens
    hw(N["gs_bolt_35"], I[N["gs_bolt_35"]], gsb[:1], side="L", explode=ex("gs_bolts"))
    hw(N["gs_bolts_30"], I[N["gs_bolts_30"]], gsb[1:5], side="L", explode=ex("gs_bolts"))
    hw(N["gs_bolt_20"], I[N["gs_bolt_20"]], gsb[5:6], side="L", explode=ex("gs_bolts"))
    hw(N["filter_bolts"], I[N["filter_bolts"]], [m_dir([ofc[0] + x, ofc[1] + y, z_fb + cap_t], [0, 0, -1])
                                                  for x, y in ofe], side="R", explode=ex("filter_bolts"))
    hw(N["starter_bolts"], I[N["starter_bolts"]],
       [m_dir([x, y, st_z0 + st_fl_t], [0, 0, -1]) for x, y in st_ears],
       side="C", explode=ex("starter_bolts"))
    hw(N["starter_nut"], I[N["starter_nut"]], [m_dir(st_term, [1, 0, 0])], side="C", explode=ex("starter_bolts"),
       holes=False)
    hw(N["breather_screws"], I[N["breather_screws"]],
       [m_dir([br[0] + x, br[1] + 10.0, br[2]], [0, -1, 0]) for x in (16.0, -16.0)], side="L", explode=ex("breather_screws"))
    # oil-pipe unions: 117A ref 2 (12x27) at the cam housing, ref 4 (10x24) x2 on the crankcase top
    u12 = EP.banjo_bolt(d=12.0, L=27.0, s=17.0, k=9.0)
    u10 = EP.banjo_bolt(d=10.0, L=24.0, s=14.0, k=8.0)
    pv.uses[N["union_12"]] = {"union": {"key": "catalogue:117A-2", "tag": "oem-manual", "src": "UNION (12X27): d 12 x L 27 "
                                        "from the catalogue name; head hex 17 x 9 (E, typical banjo bolt)"}}
    B.part(N["union_12"], u12, parent="rig_engine", matrix=m_dir(*union_m["hd"]), material=MAT["bolt"],
           item=I[N["union_12"]], side="R", lod="detail", group="engine", explode=ex("unions"))
    drill(union_m["hd"][0], union_m["hd"][1], 12.0, 27.0)
    B.template("engine_union_10x24", u10)
    pv.uses[N["unions_10"]] = {"union": {"key": "catalogue:117A-4", "tag": "oem-manual",
                                         "src": "UNION (10X24): d 10 x L 24 from the catalogue name; hex 14 x 8 (E)"}}
    B.instances(N["unions_10"], "engine_union_10x24", [f"{N['unions_10']}_1", f"{N['unions_10']}_2"],
                [m_dir(*union_m["tm"]), m_dir(*union_m["cs"])], parent="rig_engine", material=MAT["bolt"],
                item=I[N["unions_10"]], side="R", explode=ex("unions"), group="engine")
    drill(union_m["tm"][0], union_m["tm"][1], 10.0, 24.0)
    drill(union_m["cs"][0], union_m["cs"][1], 10.0, 24.0)

    # ============================================================ drill + export the major parts
    # frame keep-outs from the frame package's meshes (plates, spacers, chain-roller stacks: z-stratified hulls)
    fmd = {"hulls": [], "samples": None}
    if cfg.get("frameRawGlb") and os.path.exists(cfg["frameRawGlb"]):
        fmd = frame_mesh_data(cfg["frameRawGlb"], CR, cfg.get("frameHullNodes", []), cfg.get("frameTubeNodes", []),
                              ((-260.0, 260.0), (-200.0, 430.0), (-150.0, 150.0)),
                              contact_nodes=cfg.get("frameContactNodes", ()))
    checks["frame_mesh"] = {"glb": os.path.relpath(cfg["frameRawGlb"], REPO) if cfg.get("frameRawGlb") else None,
                            "hullSegments": len(fmd["hulls"]),
                            "tubeSamples": 0 if fmd["samples"] is None else int(len(fmd["samples"]))}
    ko_local = []
    for h in fmd["hulls"]:
        try:
            # side-view offset GAP + 0.5: the hull of surface samples under-reads a slanted face between samples
            f_ = EC.offset_face(FT._poly_face([tuple(q) for q in h["hull"]]), GAP + 0.5)
        except Exception:
            continue
        ko_local.append((EC.prism(f_, h["z0"], h["z1"]), h))
    rot_c = bd.Rot(0.0, 0.0, tilt)                   # engine-local -> cylinder frame (inverse of M_CYL)
    _t = (rot_c * bd.Pos(*c2l(1.0, 2.0, 0.0))).position
    if abs(_t.X - 1.0) > 1e-6 or abs(_t.Y - 2.0) > 1e-6:
        rot_c = bd.Rot(0.0, 0.0, -tilt)
    ko_cyl = [(rot_c * sol, h) for sol, h in ko_local]
    frame_ko_log = {}
    # engine-internals clearance volumes (cad/lib/engine_internals_layout.keepouts via the internals manifest)
    int_ko = []                                      # (solid_local, solid_cyl, rec)
    for k_, r_ in enumerate(cfg.get("internalsKeepouts") or []):
        try:
            if r_["kind"] == "zcyl":
                sl = EC.zcyl(r_["c"][0], r_["c"][1], r_["z"][0], r_["z"][1], r_["d"])
                sc = rot_c * sl
            elif r_["kind"] == "box":
                sl = ECY.box(r_["x"][0], r_["x"][1], r_["y"][0], r_["y"][1], r_["z"][0], r_["z"][1])
                sc = rot_c * sl
            elif r_["kind"] == "poly":
                sl = EC.prism(EC.face([tuple(q) for q in r_["poly"]]), r_["z"][0], r_["z"][1])
                sc = rot_c * sl
            elif r_["kind"] == "cyl":
                sc = ECY.cyl(tuple(r_["p0"]), tuple(r_["p1"]), r_["d"])
                sl = bd.Rot(0.0, 0.0, -tilt) * sc if abs(_t.X - 1.0) < 1e-6 else bd.Rot(0.0, 0.0, tilt) * sc
            elif r_["kind"] == "roof":
                R_ = r_["bore"] / 2.0
                sc = ECY.bore_y(0.0, 0.0, r_["s0"], r_["s0"] + 80.0, 2.0 * R_)
                for pl in r_["planes"]:
                    (pw, ps), (uw, us) = pl["point"], pl["u"]
                    # half-space above the plane ((p - point) . u > 0) removed from the chamber volume
                    ang_ = math.degrees(math.atan2(us, uw)) - 90.0
                    hs = bd.Pos(pw, ps, 0.0) * (bd.Rot(0, 0, ang_) * ECY.box(-300.0, 300.0, 0.0, 300.0, -300.0, 300.0))
                    sc = sc - hs
                sl = bd.Rot(0.0, 0.0, -tilt) * sc if abs(_t.X - 1.0) < 1e-6 else bd.Rot(0.0, 0.0, tilt) * sc
            else:
                continue
        except Exception as e:                       # noqa: BLE001
            checks.setdefault("internals_keepouts_failed", []).append(f"{k_} {r_.get('why')}: {str(e)[:60]}")
            continue
        int_ko.append((sl, sc, r_))
    int_ko_log = {}
    rep = {}
    for node in order:
        P = pending[node]
        sh = P["shape"]
        bb = sh.bounding_box()

        def in_reach(q0, q1, d):
            lo = [min(q0[i], q1[i]) - d for i in range(3)]
            hi = [max(q0[i], q1[i]) + d for i in range(3)]
            return not (hi[0] < bb.min.X or lo[0] > bb.max.X or hi[1] < bb.min.Y or lo[1] > bb.max.Y
                        or hi[2] < bb.min.Z or lo[2] > bb.max.Z)

        def to_frame(p0, p1):
            if P["frame"] == "cyl":
                w0, s0 = l2c(p0[0], p0[1])
                w1, s1 = l2c(p1[0], p1[1])
                return (w0, s0, p0[2]), (w1, s1, p1[2])
            return tuple(p0), tuple(p1)
        cut, spot_cut = [], []
        for p0, p1, d in drills:
            q0, q1 = to_frame(p0, p1)
            if in_reach(q0, q1, d):
                cut.append(ECY.cyl(q0, q1, d))
        for p0, p1, d in spots:
            q0, q1 = to_frame(p0, p1)
            if in_reach(q0, q1, d):
                spot_cut.append(ECY.cyl(q0, q1, d))
        ko_cut = []
        for sol, h in (ko_cyl if P["frame"] == "cyl" else ko_local):
            kb = sol.bounding_box()
            if not (kb.max.X < bb.min.X or kb.min.X > bb.max.X or kb.max.Y < bb.min.Y or kb.min.Y > bb.max.Y
                    or kb.max.Z < bb.min.Z or kb.min.Z > bb.max.Z):
                ko_cut.append((sol, h))
        n_ok = n_spot = 0
        for c, is_spot in [(c, False) for c in cut] + [(c, True) for c in spot_cut]:
            try:
                v0 = ECY._vol(sh)
                nb = sh - c
                v1 = ECY._vol(nb)
                if v1 <= 0.0 or v1 > v0 + 1.0:
                    raise RuntimeError("implausible")
                sh = nb
                if is_spot:
                    n_spot += 1
                else:
                    n_ok += 1
            except Exception:
                rep.setdefault(node, {}).setdefault("failed", 0)
                rep[node]["failed"] += 1
        for sol, h in ko_cut:
            try:
                v0 = ECY._vol(sh)
                nb = sh - sol
                v1 = ECY._vol(nb)
                if v1 <= 0.0 or v1 > v0 + 1.0:
                    raise RuntimeError("implausible")
                if v0 - v1 > 1.0:
                    frame_ko_log.setdefault(node, {}).setdefault(h["instance"], 0.0)
                    frame_ko_log[node][h["instance"]] = round(frame_ko_log[node][h["instance"]] + (v0 - v1) / 1000.0, 3)
                sh = nb
            except Exception:
                rep.setdefault(node, {}).setdefault("frameKeepoutFailed", 0)
                rep[node]["frameKeepoutFailed"] += 1
        # fins vs the frame tubes (frame mesh samples, cylinder frame): fin ends trimmed GAP short of the tube
        S = fmd.get("samples")
        if P["frame"] == "cyl" and S is not None and len(S) and node in (N["cylinder"], N["head"]):
            import numpy as np
            wv = S[:, 0] * PE[0] + S[:, 1] * PE[1]
            sv = S[:, 0] * AX[0] + S[:, 1] * AX[1]
            zv = S[:, 2]
            k = (wv > core + 2.0) & (wv < bb.max.X + 1.0) & (sv > bb.min.Y - 1.0) & (sv < bb.max.Y + 1.0) \
                & (zv > bb.min.Z - 1.0) & (zv < bb.max.Z + 1.0)
            boxes = []
            ds_, dz_ = 3.0, 4.0
            cells = {}
            for w_, s_, z_ in zip(wv[k], sv[k], zv[k]):
                key = (int(math.floor(s_ / ds_)), int(math.floor(z_ / dz_)))
                cells[key] = min(cells.get(key, 1e9), w_)
            for (si, zi), wmin in sorted(cells.items()):
                s0_, s1_ = si * ds_ - 1.0, (si + 1) * ds_ + 1.0
                z0_, z1_ = zi * dz_ - 1.0, (zi + 1) * dz_ + 1.0
                boxes.append(ECY.box(wmin - GAP, 400.0, s0_, s1_, z0_, z1_))
            if boxes:
                v0 = ECY._vol(sh)
                try:
                    nb = sh.cut(*boxes)
                    v1 = ECY._vol(nb)
                    if v1 <= 0.0 or v1 > v0 + 1.0 or v0 - v1 > 0.05 * v0:
                        raise RuntimeError("implausible fin trim")
                    sh = nb
                    rep.setdefault(node, {})["finTrim"] = {"cells": len(boxes), "removedCm3": round((v0 - v1) / 1000.0, 2)}
                except Exception as e:                  # noqa: BLE001
                    rep.setdefault(node, {})["finTrim"] = {"failed": str(e)[:80]}
            inner = int(((wv > 0.0) & (wv <= core + 2.0) & (sv > bb.min.Y) & (sv < bb.max.Y) & (np.abs(zv) < core)).sum())
            if inner:
                rep.setdefault(node, {})["frameSamplesInCore"] = inner
        node_key = {v: k for k, v in N.items() if isinstance(v, str)}.get(node, node)
        for sl, sc, r_ in int_ko:
            if r_.get("targets") is not None and node_key not in r_["targets"] and node not in r_["targets"]:
                continue
            sol = sc if P["frame"] == "cyl" else sl
            kb = sol.bounding_box()
            bb = sh.bounding_box()
            if (kb.max.X < bb.min.X or kb.min.X > bb.max.X or kb.max.Y < bb.min.Y or kb.min.Y > bb.max.Y
                    or kb.max.Z < bb.min.Z or kb.min.Z > bb.max.Z):
                continue
            try:
                v0 = ECY._vol(sh)
                nb = sh - sol
                v1 = ECY._vol(nb)
                if v1 <= 0.0 or v1 > v0 + 1.0:
                    raise RuntimeError("implausible")
                if v0 - v1 > 1.0:
                    int_ko_log.setdefault(node, {})[r_.get("why", "?")] = round(
                        int_ko_log.get(node, {}).get(r_.get("why", "?"), 0.0) + (v0 - v1) / 1000.0, 2)
                sh = nb
            except Exception:
                rep.setdefault(node, {}).setdefault("internalsKeepoutFailed", 0)
                rep[node]["internalsKeepoutFailed"] += 1
        rep.setdefault(node, {})["drilled"] = n_ok
        rep[node]["spotFaces"] = n_spot
        kw = dict(P["kw"])
        mat = kw.pop("material")
        B.part(node, sh, parent="rig_engine", matrix=M_CYL if P["frame"] == "cyl" else None, material=mat,
               group="engine", **kw)
    checks["drill"] = rep
    checks["frame_keepouts_cm3"] = frame_ko_log
    checks["internals_keepouts_cm3"] = int_ko_log
    checks["mount_faces"] = {k: [round(v[1], 2), round(v[2], 2)] for k, v in mounts.items()}
    checks["tilt_deg"] = tilt
    checks["crank_app_mm"] = CR
    checks["joint_s"] = round(joint, 2)

    rig = {
        "rig_engine": {"rig": "engine", "app_mm": CR, "parent": None, "prov": pv.prov("rig_engine"),
                       "note": "BikeModel contract: engine group origin = crank centre (engine.crank_centre)"},
        "rig_crank": {"rig": "crank", "app_mm": CR, "parent": "rig_engine", "prov": pv.prov("rig_crank")},
        "rig_countershaft": {"rig": "countershaft", "app_mm": CSg, "parent": "rig_engine",
                             "prov": pv.prov("rig_countershaft"), "note": "front-sprocket axis (drive.countershaft)"},
    }
    with pv.part("overlay"):
        ra, fa = mm(K["rear_axle"]), mm(K["front_axle"])
    man_path, man = B.write({
        "rig": rig, "checks": checks, "notes": notes, "hardware": hw_log,
        "overlayAxles": {"rear": ra, "front": fa},
        "layout": {"tiltDeg": tilt, "crank": CR, "jointS": joint, "baseS": base_s, "headTopS": top_s, "coverTopS": ctop,
                   "camAxisS": cam_s, "caseOutline": outline, "zFaces": {"r": z_r, "l": z_l},
                   "mounts": {k: {"xy": [round(v[0][0], 2), round(v[0][1], 2)], "z": [round(v[1], 2), round(v[2], 2)]}
                              for k, v in mounts.items()}},
        "notModelled": cfg.get("notModelled", {}), "aliases": cfg.get("aliases", {}),
        "glb": f"public/models/{cfg['bike']}_engine_exterior.glb",
    })
    return man_path, man
