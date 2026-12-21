"""Shared CAD-step scaffolding of the exhaust / intake / drivetrain packages (MODELING-PLAN 5.2 steps 9-11).

Parts are designed in WORLD app coordinates (mm) and handed over with the world matrix of their node; the package
turns them into parent-relative matrices + node-local shapes for the Builder (front_wheel_build.Builder: one GLB per
part / template + manifest.json).  Fasteners register drills (nominal d + DRILL) that are cut from every designed
part they pass through, so parts touch without interpenetrating (FR3) - the engine package's rule.

    P = Pkg(cfg, out_dir)                       cfg: bike, maker, assembly, items, mat, explode, std_override, rig
    P.design(node, shape_world, Mw, parent, material, **kw)     queue a part (exported in finish())
    P.hw(group, item, pts_dirs, parent, material, **kw)        std-part group: seats (world) + shank directions
    P.drill(p_seat, v, d, L)
    man = P.finish(extra)                       exports, writes manifest.json
"""
from __future__ import annotations

import json
import math
import os

import build123d as bd

from . import engine_cylinder as ECY
from .front_wheel_build import Builder, m_ident, m_inv_rigid, m_mul, m_t
from .route_solids import axis_frame, to_local

DRILL = 0.2


def m_dir(p, v):
    """Std template (local +z = head side, z = 0 = seat) at p with its shank (local -z) along v."""
    n = math.sqrt(sum(c * c for c in v))
    a = [1.0, 0.0, 0.0] if abs(v[0]) < 0.9 * n else [0.0, 1.0, 0.0]
    return axis_frame(p, a, [-c for c in v])


def unit(v):
    n = math.sqrt(sum(c * c for c in v))
    return [c / n for c in v]


class Pkg:
    def __init__(self, cfg, out_dir):
        self.cfg = cfg
        self.B = Builder(cfg, out_dir)
        self.pv = self.B.pv
        self.world = {None: m_ident()}
        self.pending = []
        self.drills = []
        self.rig = {}
        self.notes = {}
        self.runtime = {}

    # ------------------------------------------------------------------ rig
    def rig_node(self, name, rig, app_mm, parent=None, prov_keys=(), note=None):
        with self.pv.part(name):
            for k in prov_keys:
                self.pv.raw(k)
        self.rig[name] = {"rig": rig, "app_mm": [float(c) for c in app_mm], "parent": parent,
                          "prov": self.pv.prov(name), **({"note": note} if note else {})}
        self.world[name] = m_t(*app_mm)

    def ex(self, node):
        return tuple(self.cfg["explode"].get(node, (0.0, 0.0, 0.0)))

    # ------------------------------------------------------------------ parts
    def design(self, node, shape, Mw, *, parent=None, material, lod="exterior", side=None, modelled="full",
               delay=0.0, extra=None, drill=True, item=None, slot=None):
        self.pending.append({"node": node, "shape": shape, "Mw": Mw, "parent": parent, "material": material,
                             "lod": lod, "side": side, "modelled": modelled, "delay": delay, "extra": extra,
                             "drill": drill, "item": item or self.cfg["items"].get(node), "slot": slot})
        self.world[node] = Mw

    def drill(self, p_seat, v, d, L, extra=0.5):
        u = unit(v)
        self.drills.append(([p_seat[i] - u[i] * extra for i in range(3)],
                            [p_seat[i] + u[i] * (L + extra) for i in range(3)], d + DRILL))

    def _rel(self, Mw, parent):
        return m_mul(m_inv_rigid(self.world[parent]), Mw) if parent else Mw

    def std(self, item):
        tpl, spec, res = self.B.std(item)
        return tpl, spec, res

    def hw(self, group, item, seats, *, parent=None, material, nodes=None, lod="detail", side=None, delay=0.0,
           drill=True, extra=None):
        """seats: [(p_seat_world, shank_dir)], one per catalogue unit.  Registers drills for bolts / screws."""
        tpl, spec, res = self.std(item)
        prov = self.B.std_prov(group, item, spec, res)
        ov = self.cfg.get("std_override", {}).get(item, {})
        if ov.get("tag"):
            rec = self.pv.uses[group][f"stdSpec:{item}"]
            rec["tag"] = ov["tag"]
            rec["verified"] = False
            if ov.get("tol") is not None:
                rec["tol"] = ov["tol"]
        names = nodes or [f"{group}_{k + 1}" for k in range(len(seats))]
        mats = []
        for p, v in seats:
            Mw = m_dir(p, v)
            mats.append(self._rel(Mw, parent))
            if drill and spec.get("kind") in ("bolt-flange", "bolt-hex", "screw", "bolt-socket"):
                self.drill(p, v, float(spec["d"]), float(spec["L"]))
        rec = self.B.instances(group, tpl, names, mats, parent=parent, material=material, item=item, side=side,
                               lod=lod, explode=self.ex(group), delay=delay, extra=extra)
        for n, M in zip(names if len(names) > 1 else [group], mats):
            self.world[n] = m_mul(self.world[parent], M) if parent else M
        return rec, spec

    def custom_group(self, group, item, template_name, shape_local, Mws, *, parent=None, material, lod="detail",
                     side=None, delay=0.0, extra=None, nodes=None):
        """Instanced group of a package-made template (e.g. muffler cushions): shape_local in template frame."""
        self.B.template(template_name, shape_local)
        names = nodes or [f"{group}_{k + 1}" for k in range(len(Mws))]
        mats = [self._rel(M, parent) for M in Mws]
        return self.B.instances(group, template_name, names, mats, parent=parent, material=material, item=item,
                                side=side, lod=lod, explode=self.ex(group), delay=delay, extra=extra)

    # ------------------------------------------------------------------ export
    def _drill_cut(self, node, sh, cut):
        """Cut the drills; a multi-solid compound is cut solid by solid; a drill whose cut is implausible
        (OCCT partial result) is skipped and recorded in notes["drillSkipped"] instead of failing the build."""
        solids = sh.solids() if hasattr(sh, "solids") else [sh]
        if len(solids) == 1:
            try:
                return ECY.cut_all(sh, cut)
            except RuntimeError:
                pass
        out = []
        for so in solids:
            for c in cut:
                try:
                    so = ECY.cut_all(so, [c])
                except RuntimeError:
                    self.notes.setdefault("drillSkipped", []).append(node)
            out.append(so)
        return out[0] if len(out) == 1 else bd.Compound(out)

    def finish(self, extra):
        for P in self.pending:
            sh = P["shape"]
            if P["drill"] and self.drills:
                bb = sh.bounding_box()
                cut = []
                for p0, p1, d in self.drills:
                    lo = [min(p0[i], p1[i]) - d for i in range(3)]
                    hi = [max(p0[i], p1[i]) + d for i in range(3)]
                    if hi[0] < bb.min.X or lo[0] > bb.max.X or hi[1] < bb.min.Y or lo[1] > bb.max.Y or \
                            hi[2] < bb.min.Z or lo[2] > bb.max.Z:
                        continue
                    cut.append(ECY.cyl(tuple(p0), tuple(p1), d))
                if cut:
                    sh = self._drill_cut(P["node"], sh, cut)
            local = to_local(sh, P["Mw"])
            if hasattr(local, "solids") and len(local.solids()) > 1:
                local = bd.Compound(local.solids())
            self.B.part(P["node"], local, parent=P["parent"], matrix=self._rel(P["Mw"], P["parent"]),
                        material=P["material"], item=P["item"], side=P["side"], lod=P["lod"],
                        modelled=P["modelled"], explode=self.ex(P["node"]), delay=P["delay"], extra=P["extra"],
                        slot=P.get("slot"))
        extra = dict(extra)
        extra.setdefault("rig", self.rig)
        extra.setdefault("notes", self.notes)
        if self.runtime:
            extra.setdefault("runtime", self.runtime)
        return self.B.write(extra)


# ---------------------------------------------------------------------- bindings
def write_bindings(man, path, items, *, rig_parent, aliases=None, untouched_note=None, paint=None, runtime=None,
                   qty_notes=None):
    """Lock the package's items in bindings/<bike>.json to the nodes of its manifest (file re-read right before
    writing - other packages edit it too).  items: node -> catalogue item; aliases: item -> (target, reason);
    runtime: item -> binding dict (runtime anchors); qty_notes: item -> why the node count differs from the
    catalogue qty (fewer mounting points on a neighbouring package, ...)."""
    recs = {r["node"]: r for r in man["parts"] + man["groups"]}
    by_item = {}
    for node, it in items.items():
        if node not in recs and f"{node}_1" in recs:          # single-instance hardware group -> its one node
            node = f"{node}_1"
        by_item.setdefault(it, []).append(node)
    data = json.load(open(path))
    for it, nodes in by_item.items():
        r0 = recs[nodes[0]]
        b = {"modelled": r0.get("modelled") or "full"}
        if "instances" in r0:
            # several instanced groups for one item (e.g. one template per size): all their instances
            grp = [n for n in nodes if "instances" in recs[n]]
            b["nodes"] = [i["node"] for n in grp for i in recs[n]["instances"]]
            b["instancing"] = {"mesh": nodes[0], "count": len(b["nodes"])}
            if len(grp) > 1:
                b["instancing"]["meshes"] = {n: len(recs[n]["instances"]) for n in grp}
        else:
            b["nodes"] = nodes
        sides = {recs[n].get("side") for n in nodes}
        side = "LR" if sides == {"L", "R"} else (sides.pop() if len(sides) == 1 else None)
        if side and side != "C":
            b["side"] = side
        rp = rig_parent(nodes[0]) if callable(rig_parent) else rig_parent
        b.update({"rigParent": rp, "params": it.split("__")[0], "paintSlot": (paint or {}).get(nodes[0]),
                  "lod": r0.get("lod") or "exterior", "explode": [float(x) for x in r0.get("explode", (0, 0, 0))],
                  "explodeDelay": float(r0.get("explodeDelay", 0.0))})
        if len(nodes) > 1 and "instances" not in r0:
            b["qtyNote"] = "one catalogue unit modelled as several nodes"
        if (qty_notes or {}).get(it):
            b["qtyNote"] = qty_notes[it]
        e = data["items"].setdefault(it, {})
        e.update({"binding": b, "proposedNode": nodes[0], "locked": True})
    for it, (target, why) in (aliases or {}).items():
        e = data["items"].setdefault(it, {})
        e.update({"binding": {"modelled": "alias", "reason": why, "aliasOf": target}, "locked": True})
    for it, b in (runtime or {}).items():
        e = data["items"].setdefault(it, {})
        e.update({"binding": b, "proposedNode": b.get("parentNode"), "locked": True})
    counts = {}
    for v in data["items"].values():
        m = (v.get("binding") or {}).get("modelled")
        if m:
            counts[m] = counts.get(m, 0) + 1
    if "statusCounts" in data:
        old = data["statusCounts"]
        data["statusCounts"] = {**{k: counts.get(k, 0) for k in old}, **{k: v for k, v in counts.items() if k not in old}}
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)
    return len(by_item) + len(aliases or {}) + len(runtime or {})
