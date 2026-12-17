"""Shared front wheel + brake build (MODELING-PLAN 5.2 step 2): hub, rim, spokes, axle, collars,
bearings, seals, speedometer drive, disc + bolts, caliper (+ components), master cylinder (+ parts).

A bike script supplies `cfg` (see cad/dr650se/front_wheel.py):
    bike, maker, node names (role -> node), the catalogue item of every node, materials, explode
    vectors, and a ROLE -> parameter-key map (or callables for derived values).
This module holds no dimension of its own: every number comes from a ParamView lookup through the
role map (the provenance is recorded per node) or from the standard-parts table (std_parts.json,
which carries its own provenance).  The only literals are construction clearances (0.2 mm bore
clearances, chamfers) that no check depends on.

Output (out_dir): one GLB per part / template (build123d export, CAD frame) + manifest.json, which
the Blender step (blender/front_wheel_assemble.py) turns into the tagged, instanced GLB.
"""
from __future__ import annotations

import json
import math
import os
import re
import time

import build123d as bd

from . import brake as BR
from . import lacing as LC
from . import std_parts as SP
from . import wheel as WH
from .pv import ParamView

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))


# ------------------------------------------------------------------ 4x4 helpers (app frame, mm)
def m_ident():
    return [[1.0, 0, 0, 0], [0, 1.0, 0, 0], [0, 0, 1.0, 0], [0, 0, 0, 1.0]]


def m_mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def m_t(x, y, z):
    m = m_ident()
    m[0][3], m[1][3], m[2][3] = float(x), float(y), float(z)
    return m


def m_rz(deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return [[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]


def m_rx(deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return [[1, 0, 0, 0], [0, c, -s, 0], [0, s, c, 0], [0, 0, 0, 1]]


def m_ry(deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return [[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]]


def m_apply(m, p):
    return [sum(m[i][k] * (p[k] if k < 3 else 1.0) for k in range(4)) for i in range(3)]


def m_inv_rigid(m):
    R = [[m[j][i] for j in range(3)] for i in range(3)]
    t = [-sum(R[i][k] * m[k][3] for k in range(3)) for i in range(3)]
    return [R[0] + [t[0]], R[1] + [t[1]], R[2] + [t[2]], [0, 0, 0, 1.0]]


def _bake_location(shape):
    """Apply a shape's top-level Location to its geometry. export_gltf writes the Location as the
    node transform and its translation does not survive the Z-up/Y-up conversion the way the
    vertices do (a part built as Pos(...) * solid lands off by its offset)."""
    from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform
    from OCP.TopLoc import TopLoc_Location
    w = shape.wrapped
    if w.Location().IsIdentity():
        return shape
    baked = BRepBuilderAPI_Transform(w.Located(TopLoc_Location()), w.Location().Transformation(), True).Shape()
    return bd.Shape.cast(baked)


# ------------------------------------------------------------------ role access
class Roles:
    """role -> parameter key.  Explicit entries in `mapping` win (a key string, or a callable
    (pv, roles) -> value that registers a derived record); otherwise the shared pilot keys are tried:
    geom.front_wheel.<role>, geom.brake.front.<role>, geom.front_<role>, wheel.front.<role>,
    brake.front.<role>, <role>."""

    def __init__(self, pv: ParamView, mapping: dict):
        self.pv, self.map = pv, mapping

    def key(self, role):
        if role in self.map:
            return self.map[role]
        for k in (f"geom.front_wheel.{role}", f"geom.brake.front.{role}", f"geom.front_{role}",
                  f"wheel.front.{role}", f"brake.front.{role}", role):
            if self.pv.has(k):
                return k
        raise KeyError(f"[{self.pv.bike}] no parameter for role {role!r}")

    def key_name(self, role, derived_name=None):
        k = self.key(role)
        return derived_name if callable(k) else k

    def _get(self, role, how, *a):
        k = self.key(role)
        if callable(k):
            return k(self.pv, self)
        return getattr(self.pv, how)(k, *a)

    def mm(self, role, index=None):
        return self._get(role, "mm", index) if index is not None else self._get(role, "mm")

    def count(self, role):
        return self._get(role, "count")

    def deg(self, role):
        return self._get(role, "deg")

    def raw(self, role):
        return self._get(role, "raw")

    def has(self, role):
        try:
            self.key(role)
            return True
        except KeyError:
            return False


# ------------------------------------------------------------------ builder
class Builder:
    def __init__(self, cfg, out_dir):
        self.cfg = cfg
        self.out = out_dir
        os.makedirs(out_dir, exist_ok=True)
        self.pv = ParamView.for_bike(cfg["bike"])
        self.R = Roles(self.pv, cfg["roles"])
        cat = json.load(open(os.path.join(REPO, "src", "data", "catalog", f"{cfg['bike']}.catalog.json")))
        self.items = {it["id"]: (a, it) for a in cat["assemblies"] for it in a["items"]}
        self.parts, self.groups, self.templates, self.checks = [], [], {}, {}
        self.t0 = time.time()

    def cat_ref(self, item_id):
        if item_id is None:
            return {}
        if item_id not in self.items:
            raise KeyError(f"catalogue item {item_id} not in {self.cfg['bike']}.catalog.json")
        a, it = self.items[item_id]
        return {"item": item_id, "partNo": it["partNo"], "fiche": a["ficheCode"], "ref": it["ref"],
                "qty": it.get("qty"), "oemName": it["oemName"], "group": it.get("group") or a["group"]}

    def _export(self, name, shape, angular=0.5, lin=None):
        """MODELING-PLAN section 2: linear deflection 0.05 mm (< 150 mm) / 0.2 mm, kept as the bound
        on chord error.  Angular deflection: the plan's 0.2 rad is relaxed to 0.5 (0.8 for spokes):
        OCCT refines until BOTH criteria hold, so the linear deflection still bounds the chord error;
        0.2 rad only added segments to small drilled holes (about 3x the triangles of the disc, hub
        and rim) without changing any checked dimension.

        The mesh is made here with an ABSOLUTE linear deflection (mm).  build123d's export_gltf ->
        Shape.mesh() calls BRepMesh_IncrementalMesh with isRelative=True, i.e. the deflection is a
        fraction of each edge's size: 0.2 became ~100 mm on the rim, the angular limit alone governed
        and the rim / disc / tube came out as 26-gons (2.0 / 1.1 / 2.4 mm chord error; review
        2026-12-16).  export_gltf keeps an existing triangulation whose deflection is <= its
        linear_deflection (BRepTools::Triangulation), so this mesh is the one written."""
        from OCP.BRepMesh import BRepMesh_IncrementalMesh
        path = os.path.join(self.out, f"{name}.glb")
        size = max(shape.bounding_box().size)
        if lin is None:                                     # explicit lin: finer mesh for a part with designed fits
            lin = 0.05 if size < 150.0 else 0.2
        shape = _bake_location(WH.to_cad(shape))
        shape.label = name
        BRepMesh_IncrementalMesh(shape.wrapped, lin, False, angular, True)
        bd.export_gltf(shape, path, binary=True, linear_deflection=lin, angular_deflection=angular)
        return os.path.relpath(path, REPO), size, lin

    def _rec(self, node, parent, matrix, group, item, side, lod, modelled, explode, delay, extra):
        ref = self.cat_ref(item)
        rec = {"node": node, "parent": parent, "matrix": matrix or m_ident(), **ref,
               "group": group or ref.get("group") or "wheels", "side": side, "lod": lod, "modelled": modelled,
               "explode": list(explode), "explodeDelay": delay, "prov": self.pv.prov(node)}
        rec.update(extra or {})
        return rec

    def part(self, node, shape, *, parent, matrix=None, material, group=None, item=None, side=None,
             lod="exterior", modelled="full", explode=(0, 0, 0), delay=0.0, slot=None, extra=None, lin=None):
        path, size, lin = self._export(node, shape, lin=lin)
        rec = self._rec(node, parent, matrix, group, item, side, lod, modelled, explode, delay, extra)
        rec.update(glb=path, material=material, slot=slot, sizeMm=round(size, 2), linearDeflection=lin)
        self.parts.append(rec)
        return rec

    def empty(self, node, *, parent, matrix=None, group=None, item=None, explode=(0, 0, 0), delay=0.0,
              side=None, lod="exterior", modelled="full", extra=None):
        rec = self._rec(node, parent, matrix, group, item, side, lod, modelled, explode, delay, extra)
        rec["glb"] = None
        self.parts.append(rec)
        return rec

    def template(self, name, shape, angular=0.5):
        if name not in self.templates:
            self.templates[name] = self._export(name, shape, angular)[0]
        return name

    def instances(self, group_node, template, nodes, matrices, *, parent, material, item, side=None, lod="detail",
                  explode=(0, 0, 0), delay=0.0, group=None, prov_from=None, extra=None):
        if prov_from and prov_from != group_node:
            self.pv.uses[group_node] = dict(self.pv.uses.get(prov_from, {}))
        if len(nodes) == 1:
            # a single copy is not GPU-instanced by the exporter: emit it as an ordinary part node
            self.pv.uses[nodes[0]] = dict(self.pv.uses.get(group_node, {}))
            rec = self._rec(nodes[0], parent, matrices[0], group or "hardware", item, side, lod, "full", explode,
                            delay, extra)
            rec.update(glb=self.templates[template], importName=template, material=material, slot=None)
            self.parts.append(rec)
            return rec
        rec = self._rec(group_node, parent, None, group or "hardware", item, side, lod, "full", explode, delay, extra)
        if group:
            rec["group"] = group
        rec.update(template=template, templateGlb=self.templates[template], material=material,
                   instances=[{"node": n, "matrix": m} for n, m in zip(nodes, matrices)])
        self.groups.append(rec)
        return rec

    def std(self, item_id):
        """Standard part from the catalogue row: (template name, spec, resolve result)."""
        _, it = self.items[item_id]
        ov = self.cfg.get("std_override", {}).get(item_id)
        spec = dict(ov["spec"]) if ov else SP.parse_std_spec(it["oemName"], it["partNo"], self.cfg["maker"])
        if spec is None:
            raise ValueError(f"{item_id}: {it['oemName']!r} is not a kind std_parts can build")
        res = SP.resolve(spec)
        if res["status"] != "resolved":
            raise ValueError(f"{item_id}: std spec unresolved {res}")
        name = SP.mesh_name(spec)
        self.template(name, SP.make(spec))
        return name, spec, res

    def std_prov(self, node, item_id, spec, res):
        a, it = self.items[item_id]
        d = res["dims"]
        ov = self.cfg.get("std_override", {}).get(item_id)
        prov = [{"key": f"stdSpec:{item_id}", "tag": "oem-manual",
                 "src": ov["why"] if ov else f"catalogue name {it['oemName']!r} ({a['ficheCode']} ref {it['ref']})",
                 "v": {k: spec.get(k) for k in ("designation", "d", "L", "D", "B") if spec.get(k)}},
                {"key": f"std_parts:{res['kind']}:{d.get('key', '')}", "tag": d.get("tag", "derived"),
                 "src": f"std_parts.json {d.get('src')} {d.get('sourceUrl', '')}".strip(),
                 **({"tol": d["tol"]} if d.get("tol") is not None else {})}]
        if spec.get("pitchTag"):
            prov.append({"key": f"std_parts:pitch:M{spec.get('d'):g}", "tag": spec["pitchTag"],
                         "src": "std_parts.json thread table (Japanese default pitch)", "v": spec.get("pitch"),
                         **({"tol": 0} if spec["pitchTag"] == "estimated" else {})})
        u = self.pv.uses.setdefault(node, {})
        for p in prov:
            u[p["key"]] = p
        return prov

    def write(self, extra):
        man = {
            "bike": self.cfg["bike"], "assembly": self.cfg["assembly"],
            "generated": time.strftime("%Y-%m-%dT%H:%M:%S"), "seconds": round(time.time() - self.t0, 2),
            "frames": {"cad": "X fwd, Y rider-left, Z up (build123d GLB, metres)",
                       "matrix": "app frame (X fwd, Y up, Z right), mm, relative to the parent node origin"},
            "parts": self.parts, "groups": self.groups, "templates": self.templates,
            "paramsUsed": self.pv.dump_used(), "estimatedUsed": self.pv.estimated_uses(),
            "unverifiedUsed": self.pv.unverified_uses(), "paramHygieneErrors": self.pv.hygiene_errors,
            **extra,
        }
        path = os.path.join(self.out, "manifest.json")
        with open(path, "w") as f:
            json.dump(man, f, indent=1, default=str)
        return path, man


# ------------------------------------------------------------------ the assembly
def build(cfg, out_dir):
    B = Builder(cfg, out_dir)
    R, pv = B.R, B.pv
    N, I, MAT, EX = cfg["nodes"], cfg["items"], cfg["materials"], cfg["explode"]

    def ex(node):
        v, d = EX.get(node, ((0, 0, 0), 0.0))
        return {"explode": v, "delay": d}

    W = {}
    # ---------------------------------------------------------------- rig
    with pv.part("rig_front_wheel"):
        axle_app = R.mm("axle")
    rig = {"rig_front_wheel": {"rig": "frontWheel", "app_mm": axle_app, "prov": pv.prov("rig_front_wheel")},
           "rig_fork_slider": {"rig": "forkSlider", "app_mm": axle_app, "prov": pv.prov("rig_front_wheel"),
                               "note": "origin at the front axle; translation-only pivot in this standalone GLB"}}
    with pv.part("rig_steer"):
        rig["rig_steer"] = {"rig": "steer", "app_mm": R.mm("steer_origin"), "axis_dir": R.raw("steer_axis_dir"),
                            "note": "origin on the steering axis (lower head bearing); local +Y = steering axis "
                                    "(BikeModel contract); fork slider = child of steer, front wheel = child of slider"}
        rig["rig_steer"]["prov"] = pv.prov("rig_steer")
    FW, FS = "rig_front_wheel", "rig_fork_slider"
    WP = FW
    if N.get("wheel_assy"):
        B.empty(N["wheel_assy"], parent=FW, item=I[N["wheel_assy"]], group="wheels", **ex(N["wheel_assy"]),
                extra={"note": "WHEEL SUB ASSY: parent of hub, rim and spokes"})
        WP = N["wheel_assy"]

    # ---------------------------------------------------------------- lateral stack (app z, mm)
    with pv.part(N["disc"]):
        disc_thk = R.mm("disc.thk")
        disc_lat = R.mm("disc.lat")
    lat_key = R.key_name("disc.lat", "geom.brake.front.disc.lat")
    with pv.part(N["hub"]):
        hub_end_l = pv.derived("geom.front_wheel.hub.end_l", disc_lat + disc_thk / 2.0, [lat_key, R.key("disc.thk")],
                               "disc mid-plane + disc thickness/2 (disc-mounting face = hub left end)",
                               tol=pv.tol_mm(lat_key))

    def seal(side):
        fn = cfg.get(f"seal_{side}")
        return fn(pv) if fn else None

    with pv.part(N["hub"]):
        brg = cfg["bearing"](pv)
        seal_l, seal_r = seal("l"), seal("r")
        out_lat = R.mm("bearing.outer_lat")
        end_r_gap = R.mm("hub.end_r_from_bearing")
    brg_l_out = hub_end_l + (seal_l["B"] if seal_l else 0.0)
    brg_r_out = out_lat
    hub_end_r = brg_r_out + end_r_gap + (seal_r["B"] if seal_r else 0.0)
    W.update(disc_lat=disc_lat, brg_l_out=brg_l_out, brg_r_out=brg_r_out, hub_end_l=hub_end_l, hub_end_r=hub_end_r)

    # ---------------------------------------------------------------- rim + lacing inputs
    with pv.part(N["rim"]):
        bead_d, rim_w = R.mm("rim.bead_seat_dia"), R.mm("rim.width")
        r_fh, r_ft, r_depth = R.mm("rim.flange_h"), R.mm("rim.flange_t"), R.mm("rim.depth")
        r_well, r_hole_lat = R.mm("rim.well_depth"), R.mm("rim.hole_lat")
        valve_ang, valve_d = R.deg("rim.valve_angle_deg"), R.mm("rim.valve_hole_d")
    with pv.part(N["spokes"]):
        n_sp, cross = R.count("spokes"), R.count("spoke.cross")
        sp_d, sp_head_d, sp_head_t = R.mm("spoke.d"), R.mm("spoke.head_d"), R.mm("spoke.head_t")
        nip_d, nip_len, phase = R.mm("spoke.nipple_d"), R.mm("spoke.nipple_len"), R.deg("spoke.phase_deg")
    with pv.part(N["hub"]):
        fl_od, fl_pcd, fl_t = R.mm("hub.flange_od"), R.mm("hub.flange_pcd"), R.mm("hub.flange_t")
        fl_inset, barrel_od = R.mm("hub.flange_inset"), R.mm("hub.barrel_od")
        boss_t, boss_lug, shoulder_r = R.mm("hub.boss_t"), R.mm("hub.boss_lug_r"), R.mm("hub.shoulder_r")
        # the hub flanges/holes are built from the lacing -> record the spoke inputs here too
        R.count("spokes"), R.mm("spoke.d")
    fl_lat = (hub_end_l + fl_inset, hub_end_r - fl_inset)
    bead_r = bead_d / 2.0
    r_in = bead_r - r_depth
    spokes = LC.lace(n_sp, cross, fl_pcd, fl_lat, fl_t, r_in + 2.0, r_hole_lat, phase)
    errs = LC.check(spokes, n_sp)
    if errs:
        raise RuntimeError(f"lacing self-check failed: {errs}")

    # ---------------------------------------------------------------- disc
    with pv.part(N["disc"]):
        d_od, d_id = R.mm("disc.od"), R.mm("disc.id")
        n_db, d_pcd, d_hole = R.count("disc.bolts"), R.mm("disc.bolt_pcd"), R.mm("disc.bolt_hole")
        rows, cuts = R.raw("disc.rows"), R.raw("disc.carrier_cutouts")
    disc_phase = 90.0 / n_db           # cosmetic rotation of the bolt pattern (no source; no check uses it)
    disc = BR.disc(od=d_od, id_=d_id, thk=disc_thk, bolts=n_db, pcd=d_pcd, bolt_hole_d=d_hole,
                   rows=[tuple(r) for r in rows], carrier_cutouts=tuple(cuts), phase_deg=disc_phase)
    B.part(N["disc"], disc, parent=FW, matrix=m_t(0, 0, disc_lat), material=MAT["disc"], item=I[N["disc"]],
           side="L", group="brakes", **ex(N["disc"]))

    # ---------------------------------------------------------------- hub
    dtpl, dspec, dres = B.std(I[N["disc_bolts"]])
    with pv.part(N["hub"]):
        R.mm("disc.bolt_pcd"), R.count("disc.bolts")
    hub_kw = dict(bore_l_r=max(brg["D"], seal_l["D"] if seal_l else 0) / 2.0,
                  bore_l_depth=(seal_l["B"] if seal_l else 0.0) + brg["B"],
                  bore_r_r=brg["D"] / 2.0, bore_r_depth=brg["B"] + end_r_gap + (seal_r["B"] if seal_r else 0.0),
                  shoulder_r=shoulder_r, end_l=hub_end_l, end_r=hub_end_r, barrel_r=barrel_od / 2.0,
                  flange_lat=fl_lat, flange_r=fl_od / 2.0, flange_t=fl_t, hole_r=sp_d / 2.0 + 0.3, spokes=spokes,
                  boss_r=d_pcd / 2.0 + boss_lug, boss_t=boss_t, boss_bolts=n_db, boss_pcd=d_pcd,
                  boss_hole_r=0.42 * float(dspec["d"]), boss_phase_deg=disc_phase,
                  counterbore_r=(seal_r["D"] / 2.0, seal_r["B"]) if seal_r else None)
    if cfg.get("drive_slots", True):
        with pv.part(N["hub"]):
            hub_kw["drive_slots"] = (R.count("hub.drive_slots"), R.mm("hub.drive_slot_w"), R.mm("hub.drive_slot_d"))
    B.part(N["hub"], WH.hub(**hub_kw), parent=WP, material=MAT["hub"], item=I[N["hub"]], slot="hub",
           group="wheels", **ex(N["hub"]))

    # ---------------------------------------------------------------- rim
    extra_holes = []
    if N.get("rim_lock"):
        with pv.part(N["rim"]):
            extra_holes.append((R.deg("rim_lock.angle_deg"), 4.3))
    rim = WH.rim(bead_r=bead_r, width=rim_w, flange_h=r_fh, flange_t=r_ft, depth=r_depth, well_depth=r_well,
                 bed_r=r_in - 1.5, hole_r=sp_d / 2.0 + 0.6, spokes=spokes, hole_len=10.0,
                 valve=(valve_ang, valve_d / 2.0), extra_holes=extra_holes)
    B.part(N["rim"], rim, parent=WP, material=MAT["rim"], item=I[N["rim"]], slot="rim", group="wheels", **ex(N["rim"]))
    W.update(rim_side_l=-(rim_w / 2.0 + r_ft), rim_side_r=rim_w / 2.0 + r_ft, bead_r=bead_r, r_in=r_in)

    with pv.part(N["rim_band"]):
        R.mm("rim.bead_seat_dia"), R.mm("rim.width"), R.mm("rim.well_depth")
    band = WH.revolve_rz([(bead_r - r_well - 0.1, -rim_w / 2.0 + 6.0), (bead_r - r_well + 1.2, -rim_w / 2.0 + 6.0),
                          (bead_r - r_well + 1.2, rim_w / 2.0 - 6.0), (bead_r - r_well - 0.1, rim_w / 2.0 - 6.0)])
    B.part(N["rim_band"], band, parent=FW, material=MAT["rim_band"], item=I[N["rim_band"]], lod="internal",
           modelled="hidden", group="wheels", **ex(N["rim_band"]))

    # ---------------------------------------------------------------- spokes: 4 families -> GPU instancing
    fams = {}
    for s in spokes:
        fams.setdefault(s["family"], []).append(s)
    step = LC.family_step_deg(n_sp)
    sp_node = N["spokes"]
    sp_nodes_all = []
    B.empty(sp_node, parent=WP, item=I.get(sp_node), group="wheels", **ex(sp_node),
            extra={"spokeCount": n_sp, "lacing": {"cross": cross, "familyStepDeg": step}})
    for fam, lst in sorted(fams.items()):
        lst.sort(key=lambda s: s["familyIndex"])
        tname = f"spoke_tpl_{cfg['bike']}_{fam}"
        B.template(tname, WH.spoke(lst[0], d=sp_d, head_d=sp_head_d, head_t=sp_head_t, nipple_d=nip_d,
                                   nipple_len=nip_len), angular=0.8)
        nodes = [f"{N['spoke_prefix']}{s['index']}" for s in lst]
        sp_nodes_all += nodes
        B.instances(f"{sp_node}_{fam}", tname, nodes, [m_rz(step * s["familyIndex"]) for s in lst], parent=sp_node,
                    material=MAT["spokes"], item=I.get(sp_node), group="wheels", lod="exterior", prov_from=sp_node,
                    extra={"spokeLengthMm": round(lst[0]["length"], 3), "family": fam})
    B.checks["lacing"] = {"n": n_sp, "cross": cross, "families": {f: len(v) for f, v in fams.items()},
                          "lengthsMm": {f: round(v[0]["length"], 2) for f, v in fams.items()}, "nodes": sp_nodes_all}

    # ---------------------------------------------------------------- bearings, seals, collars, axle
    btpl, bspec, bres = B.std(I[N["bearing_l"]])
    W["bearing"] = {"d": brg["d"], "D": brg["D"], "B": brg["B"]}
    for side, node, lat in (("L", N["bearing_l"], brg_l_out + brg["B"] / 2.0),
                            ("R", N["bearing_r"], brg_r_out - brg["B"] / 2.0)):
        with pv.part(node):
            cfg["bearing"](pv)
        B.std_prov(node, I[node], bspec, bres)
        B.part(node, SP.make(bspec), parent=FW, matrix=m_t(0, 0, lat), material=MAT["bearing"], item=I[node],
               side=side, lod="internal", modelled="hidden", group="wheels", **ex(node))
        W["bearing"][f"lat_{side.lower()}"] = lat
    for sd, s in (("l", seal_l), ("r", seal_r)):
        if not s:
            continue
        node = N[f"seal_{sd}"]
        with pv.part(node):
            seal(sd)
        prof = SP.resolve({"kind": "oil-seal", "d": s["d"], "D": s["D"], "B": s["B"]})["dims"]["profile"]
        pv.uses[node]["std_parts:oil-seal:profile"] = {"key": "std_parts:oil-seal:profile", "tag": prof["tag"],
                                                      "tol": prof["tol"], "src": prof.get("note", "std_parts.json")}
        face, into = (hub_end_l, 1.0) if sd == "l" else (hub_end_r, -1.0)
        shp = WH.oil_seal(d=s["d"], D=s["D"], B=s["B"], z_face=face, into=into, lip_frac=prof["lipDepthFrac"],
                          case_frac=prof["caseRadialFrac"])
        B.part(node, shp, parent=FW, material=MAT["seal"], item=I[node], side=sd.upper(), lod="internal",
               modelled="hidden", group="wheels", **ex(node))
        W[f"seal_{sd}"] = {"d": s["d"], "D": s["D"], "B": s["B"], "face": face}
    with pv.part(N["hub_collar"]):
        hc_od = R.mm("hub.spacer_od")
        cfg["bearing"](pv)
    B.part(N["hub_collar"], WH.collar(ri=brg["d"] / 2.0 + 0.2, ro=hc_od / 2.0, z0=brg_l_out + brg["B"],
                                      z1=brg_r_out - brg["B"]),
           parent=FW, material=MAT["collar"], item=I[N["hub_collar"]], lod="internal", modelled="hidden",
           group="wheels", **ex(N["hub_collar"]))
    with pv.part(N["axle"]):
        lug_in, lug_t = R.mm("fork.lug_inner_lat"), R.mm("fork.lug_t")
        axle_d = cfg["axle_d"](pv)
        head_hex, head_len = R.mm("axle.head_hex"), R.mm("axle.head_len")
        thread_d = cfg["axle_thread_d"](pv) if cfg.get("axle_thread_d") else None
    B.part(N["axle"], WH.axle(d=axle_d, z_head=lug_in + lug_t + head_len, z_end=-(lug_in + lug_t), head_d=head_hex,
                              head_len=head_len, head_hex=head_hex, thread_d=thread_d, thread_len=lug_t),
           parent=FW, material=MAT["axle"], item=I[N["axle"]], group="wheels", **ex(N["axle"]))
    with pv.part(N["collar_l"]):
        R.mm("fork.lug_inner_lat")
        if seal_l:
            seal("l")
        cfg["axle_d"](pv)
    cl_od = seal_l["d"] if seal_l else brg["d"] + 6.0
    B.part(N["collar_l"], WH.collar(ri=axle_d / 2.0 + 0.2, ro=cl_od / 2.0, z0=-lug_in, z1=brg_l_out), parent=FW,
           material=MAT["collar"], item=I[N["collar_l"]], side="L", group="wheels", **ex(N["collar_l"]))
    W.update(axle_d=axle_d, lug_in=lug_in, collar_l_od=cl_od)

    # speedometer gearbox (right): between the hub end and the right lug
    with pv.part(N["speedo"]):
        sp_od, port = R.mm("speedo.body_od"), R.deg("speedo.port_angle_deg")
        R.mm("fork.lug_inner_lat")
    z0, z1 = hub_end_r + 0.5, lug_in
    box = WH.revolve_rz([(axle_d / 2.0 + 0.2, z0), (sp_od / 2.0 - 4.0, z0), (sp_od / 2.0, z0 + 3.0),
                         (sp_od / 2.0, z1 - 2.0), (sp_od / 2.0 - 3.0, z1), (axle_d / 2.0 + 0.2, z1)])
    c, s_ = math.cos(math.radians(port)), math.sin(math.radians(port))
    zm = (z0 + z1) / 2.0
    box = box + WH.cyl_between((c * (sp_od / 2 - 6), s_ * (sp_od / 2 - 6), zm), (c * (sp_od / 2 + 16), s_ * (sp_od / 2 + 16), zm), 7.0)
    box = box - WH.cyl_between((c * (sp_od / 2 + 4), s_ * (sp_od / 2 + 4), zm), (c * (sp_od / 2 + 17), s_ * (sp_od / 2 + 17), zm), 3.0)
    B.part(N["speedo"], box, parent=FS, material=MAT["speedo"], item=I[N["speedo"]], side="R", modelled="simplified",
           group="wheels", extra={"note": "non-rotating: parented to the fork-slider rig"}, **ex(N["speedo"]))
    W["speedo"] = {"z0": z0, "z1": z1, "od": sp_od, "port_deg": port}

    # ---------------------------------------------------------------- disc bolts (instanced)
    with pv.part(N["disc_bolts"]):
        R.mm("disc.bolt_pcd"), R.count("disc.bolts"), R.mm("disc.lat"), R.mm("disc.thk")
        # a plate clamped under the bolt heads (XR hub cover) moves the heads outboard
        stack = R.mm(cfg["disc_bolt_stack_role"]) if cfg.get("disc_bolt_stack_role") else 0.0
        if stack and cfg.get("disc_bolt_stack_od_role"):
            # the plate is clamped only if it reaches the bolt circle; otherwise the heads sit on the
            # disc (a smaller plate would leave them floating by its thickness - review 2026-12-16)
            if R.mm(cfg["disc_bolt_stack_od_role"]) / 2.0 < d_pcd / 2.0:
                stack = 0.0
    W["disc_bolt_stack"] = stack
    B.std_prov(N["disc_bolts"], I[N["disc_bolts"]], dspec, dres)
    mats = []
    for k in range(n_db):
        a = math.radians(disc_phase + 360.0 * k / n_db)
        mats.append(m_mul(m_t(d_pcd / 2 * math.cos(a), d_pcd / 2 * math.sin(a), disc_lat - disc_thk / 2.0 - stack),
                          m_rx(180)))
    B.instances(N["disc_bolts"], dtpl, [f"{N['disc_bolt_prefix']}{k + 1}" for k in range(n_db)], mats, parent=FW,
                material=MAT["bolt"], item=I[N["disc_bolts"]], side="L", **ex(N["disc_bolts"]))

    W.update(disc_phase=disc_phase, disc_pcd=d_pcd, disc_thk=disc_thk, disc_bolts=n_db, disc_bolt_d=float(dspec["d"]),
             rim_w=rim_w, rim_ft=r_ft, well_depth=r_well, hub_end_r=hub_end_r, brg_r_out=brg_r_out)
    out = {"rig": rig, "layout": W, "spokes": spokes, "discPhaseDeg": disc_phase}

    # ---------------------------------------------------------------- tyre (built in Blender) + tube
    with pv.part(N["tyre"]):
        tyre = {"od": R.mm("tyre.od"), "section_w": R.mm("tyre.section_width"),
                "tread_w": R.mm("tyre.tread_width") if R.has("tyre.tread_width") else None,
                "bead_d": R.mm("rim.bead_seat_dia"), "rim_w": R.mm("rim.width"), "flange_h": R.mm("rim.flange_h"),
                "knob_h": R.mm("tyre.knob_h"), "wall_t": R.mm("tyre.wall_t"), "pattern": R.raw("tyre.pattern")}
    if tyre["tread_w"] is None:
        tyre["tread_w"] = tyre["section_w"]
    ev, ed = EX.get(N["tyre"], ((0, 0, 0), 0.0))
    out["tyre"] = {"node": N["tyre"], "parent": FW, "material": MAT["tyre"], "explode": list(ev), "explodeDelay": ed,
                   "params": tyre, "prov": pv.prov(N["tyre"]), "group": "wheels", "lod": "exterior",
                   "modelled": "full", **B.cat_ref(I[N["tyre"]])}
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
    # compound, not a boolean fuse: fusing the stem into the torus shell gives an outer torus face with
    # negative area that BRepMesh cannot triangulate - the tube was exported without its outer
    # surface (inside-out, signed volume < 0; review 2026-12-16)
    B.part(N["tube"], bd.Compound([tube, stem]), parent=FW, material=MAT["tube"], item=I[N["tube"]], lod="internal",
           modelled="hidden", group="wheels", **ex(N["tube"]))
    W["valve"] = {"angle": valve_ang, "r_tip": r_in - 22.0, "d": valve_d}

    # ---------------------------------------------------------------- brake
    cal = _caliper(B, cfg, R, pv, N, I, MAT, ex, disc_lat, disc_thk, d_od) if cfg.get("caliper") else None
    out["caliper"] = cal
    if cfg.get("master_cylinder"):
        out["master_cylinder"] = _master_cylinder(B, cfg, R, pv, N, I, MAT, ex, rig, cal)
    if cfg.get("extras_fn"):
        cfg["extras_fn"](B, R, pv, N, I, MAT, ex, W)
    out["checks"] = B.checks
    out.update(glb=cfg.get("glb"), items=cfg["items"], notModelled=cfg.get("not_modelled", {}),
               runtime=cfg.get("runtime", {}), aliases=cfg.get("aliases", {}), nodeNames={k: v for k, v in N.items()})
    return B.write(out)


def _caliper(B, cfg, R, pv, N, I, MAT, ex, disc_lat, disc_thk, d_od):
    node = N["caliper"]
    comp = cfg["caliper_components"]
    with pv.part(node):
        ang = R.deg("caliper.angle_deg")
        pad_w, pad_h, pad_t = R.mm("pad.width"), R.mm("pad.height"), R.mm("pad.thickness")
        margin, n_p = R.mm("caliper.pad_margin"), R.count("caliper.pistons")
        bore, p_od = R.mm("caliper.bore"), R.mm("caliper.piston_od")
        pitch, p_len = R.mm("caliper.piston_pitch"), R.mm("caliper.piston_len")
        wall, gap, br_t = R.mm("caliper.wall"), R.mm("caliper.bridge_gap"), R.mm("caliper.bridge_t")
        body_len, fing = R.mm("caliper.body_len"), R.mm("caliper.finger_t")
        pin_r, pin_len, bleed = R.mm("caliper.pin_r"), R.mm("caliper.pin_len"), R.mm("caliper.bleeder_d")
        bk_t, bk_gap, backing = R.mm("caliper.bracket_t"), R.mm("caliper.bracket_gap"), R.mm("caliper.backing_t")
        ax_dir = R.raw("steer_axis_dir")
        lead, slider_od = R.mm("fork.axle_lead"), R.mm("fork.slider_od")
        t1, t2 = R.mm("fork.caliper_lug_t1"), R.mm("fork.caliper_lug_t2")
        R.mm("disc.od"), R.mm("disc.lat"), R.mm("disc.thk")
        r_pad = pv.derived("geom.brake.front.caliper.pad_r", d_od / 2.0 - margin - pad_h / 2.0,
                           [R.key("disc.od"), R.key("pad.height"), R.key("caliper.pad_margin")],
                           "disc OD/2 - pad margin - pad height/2", tol=pv.tol_mm(R.key("caliper.pad_margin")))
    a = (float(ax_dir[0]), float(ax_dir[1]))
    n_rear = (-a[1], a[0]) if -a[1] < 0 else (a[1], -a[0])      # unit normal to the fork axis, pointing rearward
    base = (n_rear[0] * (lead + slider_od / 2.0), n_rear[1] * (lead + slider_od / 2.0))
    lugs = [(base[0] + a[0] * t, base[1] + a[1] * t) for t in (t1, t2)]
    Mc = m_mul(m_t(r_pad * math.cos(math.radians(ang)), r_pad * math.sin(math.radians(ang)), disc_lat), m_rz(ang))
    Mi = m_inv_rigid(Mc)
    lugs_c = [tuple(m_apply(Mi, (x, y, 0))[:2]) for x, y in lugs]
    o = -1.0                                                     # LEFT caliper: pistons outboard (-Z)
    zf = disc_thk / 2.0 + pad_t
    br_lat = o * (zf + p_len + wall + bk_gap + bk_t / 2.0)
    P = BR.caliper(disc_thk=disc_thk, outboard=o, pad_w=pad_w, pad_h=pad_h, pad_t=pad_t, backing_t=backing,
                   pistons=n_p, piston_od=p_od, bore=bore, piston_pitch=pitch, piston_len=p_len, wall=wall,
                   bridge_x0=(d_od / 2.0 - r_pad) + gap, bridge_t=br_t, body_len=body_len, finger_t=fing,
                   pin_r=pin_r, pin_len=pin_len, bleeder_d=bleed, bracket_pts=lugs_c, bracket_t=bk_t,
                   bracket_lat=br_lat)
    fr = P.pop("_frame")
    # assembly node = empty (a glTF node with a mesh AND children gets split by the bake's
    # quantization step); the housing is its first child, part of the same catalogue item
    B.empty(node, parent="rig_fork_slider", matrix=Mc, item=I[node], side="L", group="brakes",
            extra={"caliperFrame": "origin = pad centre on the disc mid-plane; X radial, Y tangential, Z lateral",
                   "padRadiusMm": round(r_pad, 3), "boreMm": bore, "pistons": n_p}, **ex(node))
    body_prov = dict(pv.uses.get(node, {}))
    pv.uses[comp["body"]] = dict(body_prov)
    B.part(comp["body"], P["body"], parent=node, material=MAT["caliper"], item=None, side="L", group="brakes",
           extra={"partOf": node})
    for role, mat, lod, mod in (("bracket", "caliper_bracket", "exterior", "simplified"), ("pads", "pads", "detail", "full"),
                                ("pad_spring", "spring", "detail", "simplified"), ("hanger_pin", "pin", "detail", "simplified"),
                                ("pin_plug", "pin", "detail", "simplified"), ("slide_pin_a", "pin", "detail", "simplified"),
                                ("slide_pin_b", "pin", "detail", "simplified"), ("boot_a", "boot", "detail", "simplified"),
                                ("boot_b", "boot", "detail", "simplified"), ("bleeder", "bleeder", "detail", "simplified"),
                                ("bleeder_cap", "boot", "detail", "simplified"), ("seals", "seal", "internal", "hidden")):
        nd = comp.get(role)
        if not nd:
            continue
        pv.uses[nd] = dict(body_prov)
        B.part(nd, P[role], parent=node, material=MAT[mat], item=I.get(nd), side="L", lod=lod, modelled=mod,
               group="brakes", **ex(nd))
    # pistons: under a PISTON SET empty when the catalogue sells them as a set (Suzuki), else one
    # catalogue item per piston (Honda: PISTON qty 2) directly under the caliper
    ps_node = comp.get("piston_set")
    p_prov = {k: v for k, v in body_prov.items() if "piston" in k or "bore" in k}
    if ps_node:
        pv.uses[ps_node] = dict(p_prov)
        B.empty(ps_node, parent=node, item=I.get(ps_node), group="brakes", side="L", lod="detail", **ex(ps_node))
    piston_nodes = []
    for k, shape in enumerate(P["pistons"]):
        nd = f"{comp['piston_prefix']}{k + 1}"
        y = (-(n_p - 1) / 2.0 + k) * pitch
        pv.uses[nd] = dict(p_prov)
        extra = {"memberOf": I.get(ps_node)} if ps_node else None
        B.part(nd, bd.Pos(0, -y, 0) * shape, parent=ps_node or node, matrix=m_t(0, y, 0), material=MAT["piston"],
               item=None if ps_node else comp.get("piston_item"), side="L", lod="detail", group="brakes", extra=extra,
               **ex(nd if not ps_node else nd))
        piston_nodes.append(nd)
    if comp.get("bolts"):
        # mounting bolts pass through the (fork-package) slider lugs into the bracket: the thread
        # ends 1 mm short of the bracket's inboard face, so the head sits one bolt length outboard
        inb = -o

        def bolt_mat(x, y, L):
            tip = br_lat + inb * (bk_t / 2.0 - 1.0)
            return m_mul(m_t(x, y, tip - inb * L), m_rx(180) if inb > 0 else m_ident())
        items = comp["bolt_items"]
        if len(set(items)) == 1:
            tpl, spec, res = B.std(items[0])
            mats = [bolt_mat(x, y, float(spec["L"])) for (x, y) in lugs_c]
            B.std_prov(comp["bolts"], items[0], spec, res)
            B.instances(comp["bolts"], tpl, [f"{comp['bolt_prefix']}{k + 1}" for k in range(len(mats))], mats,
                        parent=node, material=MAT["bolt"], item=items[0], side="L", **ex(comp["bolts"]))
        else:                                                    # one bolt per catalogue row (XR: 8x32 + 8x40)
            for k, (it, (x, y)) in enumerate(zip(items, lugs_c)):
                tpl, spec, res = B.std(it)
                m = bolt_mat(x, y, float(spec["L"]))
                nd = comp["bolt_nodes"][k]
                B.std_prov(nd, it, spec, res)
                B.part(nd, SP.make(spec), parent=node, matrix=m, material=MAT["bolt"], item=it, side="L",
                       lod="detail", group="hardware", **ex(comp["bolts"]))
    B.checks["caliper"] = {"padRadiusMm": r_pad, "angleDeg": ang, "lugsAppWheelMm": lugs, "pistons": piston_nodes}
    return {"matrix": Mc, "pad_r": r_pad, "inlet": fr["inlet_at"], "z_body_out": fr["z_body_out"], "lugs": lugs}


def _master_cylinder(B, cfg, R, pv, N, I, MAT, ex, rig, cal):
    node = N["mc"]
    comp = cfg["mc_components"]
    with pv.part(node):
        grip, inb = R.mm("grip_r"), R.mm("mc.inboard_from_grip")
        bar_d, bore = R.mm("handlebar.dia"), R.mm("mc.bore")
        dims = {k: R.mm(f"mc.{k}") for k in ("body_len", "body_w", "body_h", "res_len", "res_w", "res_h", "holder_w",
                                             "holder_t", "bolt_dy", "cap_t", "lever_boss_r")}
    mc_app = [grip[0], grip[1], grip[2] - inb]
    st = rig["rig_steer"]["app_mm"]
    M = m_t(mc_app[0] - st[0], mc_app[1] - st[1], mc_app[2] - st[2])
    bore_x = bar_d / 2.0 + dims["body_w"] * 0.55
    P = BR.master_cylinder(bar_d=bar_d, bore=bore, body_len=dims["body_len"], body_w=dims["body_w"],
                           body_h=dims["body_h"], bore_x=bore_x, bore_y=-2.0, res_len=dims["res_len"],
                           res_w=dims["res_w"], res_h=dims["res_h"], res_x=bore_x, holder_w=dims["holder_w"],
                           holder_t=dims["holder_t"], bolt_dy=dims["bolt_dy"], cap_t=dims["cap_t"],
                           lever_boss_r=dims["lever_boss_r"], lever_boss_x=bore_x + dims["body_w"] * 0.45,
                           outlet_z=-dims["body_len"] * 0.25 + 8.0)
    fr = P.pop("_frame")
    B.empty(node, parent="rig_steer", matrix=M, item=I[node], side="R", group="brakes",
            extra={"mcFrame": "origin on the handlebar axis at the clamp centre; Z along the bar (outboard)",
                   "boreMm": bore, "appMm": mc_app}, **ex(node))
    body_prov = dict(pv.uses.get(node, {}))
    pv.uses[comp["body"]] = dict(body_prov)
    B.part(comp["body"], P["body"], parent=node, material=MAT["mc"], item=None, side="R", group="brakes",
           extra={"partOf": node})
    for role, mat, lod, mod in (("holder", "mc", "exterior", "simplified"), ("cap", "mc", "exterior", "simplified"),
                                ("plate", "mc_inner", "internal", "hidden"), ("diaphragm", "boot", "internal", "hidden"),
                                ("separator", "mc_inner", "internal", "hidden"), ("plate_inner", "mc_inner", "internal", "hidden"),
                                ("piston", "piston", "internal", "hidden"), ("boot", "boot", "detail", "simplified")):
        nd = comp.get(role)
        if not nd:
            continue
        pv.uses[nd] = dict(body_prov)
        B.part(nd, P[role], parent=node, material=MAT[mat], item=I[nd], side="R", lod=lod, modelled=mod, group="brakes",
               **ex(nd))
    for k, sh in enumerate(P["cap_screws"]):
        nd = f"{comp['cap_screw_prefix']}{k + 1}"
        pv.uses[nd] = dict(body_prov)
        B.part(nd, sh, parent=node, material=MAT["bolt"], item=comp["cap_screw_item"], side="R", lod="detail",
               modelled="simplified", group="hardware", **ex(nd))
    # holder bolts (std, instanced): heads at the rear of the holder, shanks forward (+X) into the body
    tpl, spec, res = B.std(comp["bolts_item"])
    B.std_prov(comp["bolts"], comp["bolts_item"], spec, res)
    rb, ht = fr["rb"], fr["holder_t"]
    mats = [m_mul(m_t(-(rb + ht), sy * fr["bolt_dy"], 0), m_ry(-90)) for sy in (-1, 1)]
    B.instances(comp["bolts"], tpl, [f"{comp['bolt_prefix']}{k + 1}" for k in range(2)], mats, parent=node,
                material=MAT["bolt"], item=comp["bolts_item"], side="R", **ex(comp["bolts"]))
    # banjo unions + sealing washers: one stack at the MC outlet, one at the caliper inlet
    uit = B.items[comp["unions_item"]][1]
    m = re.search(r"\((\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)\)", uit["oemName"])
    ud, up, uL = (float(x) for x in m.groups())
    with pv.part(comp["unions"]):
        uh_af, uh_h = R.mm("mc.banjo_head_af"), R.mm("mc.banjo_head_h")
    pv.uses[comp["unions"]][f"name:{comp['unions_item']}"] = {
        "key": f"name:{comp['unions_item']}", "tag": "oem-manual", "v": [ud, up, uL],
        "src": f"catalogue name {uit['oemName']!r} (d x pitch x L)"}
    utpl = B.template(f"union_banjo_m{ud:g}x{uL:g}".replace(".", "p"), BR.banjo_union(d=ud, L=uL, head_af=uh_af, head_h=uh_h))
    wtpl, wspec, wres = B.std(comp["washers_item"])
    B.std_prov(comp["washers"], comp["washers_item"], wspec, wres)
    wt = float(wspec["B"])
    eye_t = 2 * wt + 6.0               # hose banjo eye (part of the runtime hose) between the two washers
    ox, oy, oz = fr["outlet"]
    # banjo_union: head bearing face at z=0, head toward +z, shank toward -z.  The stack hangs below the outlet (-y), so
    # the template +z must point DOWN (head away from the MC) and the shank UP into the outlet: m_rx(+90).  (m_rx(-90)
    # put the head inside the washer / eye stack and the shank in the air below - dr-review 2026-12-17.)
    u_mc = m_mul(m_t(ox, oy - (2 * wt + eye_t), oz), m_rx(90))
    w_mc = [m_mul(m_t(ox, oy - wt, oz), m_rx(-90)), m_mul(m_t(ox, oy - wt - eye_t, oz), m_rx(-90))]
    B.instances(comp["unions"], utpl, [f"{comp['union_prefix']}1"], [u_mc], parent=node, material=MAT["bolt"],
                item=comp["unions_item"], side="R", **ex(comp["unions"]), extra={"qtyNote": "union 1 of 2 (2 = caliper)"})
    B.instances(comp["washers"], wtpl, [f"{comp['washer_prefix']}1", f"{comp['washer_prefix']}2"], w_mc, parent=node,
                material=MAT["washer"], item=comp["washers_item"], side="R", **ex(comp["washers"]),
                extra={"qtyNote": "washers 1-2 of 4 (3-4 = caliper)"})
    if cal:
        ix, iy, _ = cal["inlet"]
        zo = cal["z_body_out"]
        u_cal = m_mul(m_t(ix, iy, zo - (2 * wt + eye_t)), m_rx(180))   # head outboard (-z), shank +z into the caliper
        w_cal = [m_t(ix, iy, zo - wt), m_t(ix, iy, zo - wt - eye_t)]
        B.instances(comp["unions"] + "_caliper", utpl, [f"{comp['union_prefix']}2"], [u_cal], parent=N["caliper"],
                    material=MAT["bolt"], item=comp["unions_item"], side="L", prov_from=comp["unions"],
                    **ex(comp["unions"] + "_caliper"), extra={"qtyNote": "union 2 of 2"})
        B.instances(comp["washers"] + "_caliper", wtpl, [f"{comp['washer_prefix']}3", f"{comp['washer_prefix']}4"], w_cal,
                    parent=N["caliper"], material=MAT["washer"], item=comp["washers_item"], side="L",
                    prov_from=comp["washers"], **ex(comp["washers"] + "_caliper"), extra={"qtyNote": "washers 3-4 of 4"})
    return {"matrix": M, "app_mm": mc_app}
