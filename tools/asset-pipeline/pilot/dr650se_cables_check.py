#!/usr/bin/env python3
"""DR650SE cables / hoses / harness + fastener audit (MODELING-PLAN 5.2 steps 14-15) -> build/reports/dr650se_cables_check.json.

    tools/heavy.sh .asset-venv/bin/python -I tools/asset-pipeline/pilot/dr650se_cables_check.py

Re-measures the built package (build/dr650se_cables.raw.glb: every route node carries extras.cable = od / rmin /
waypoints with frames + touch lists, the rest pose the runtime re-sweeps) against the built bike
(build/dr650se_base.raw.glb = bike without M3 packages, incl. the merged fastener package; electrical, bodywork):
  rest      centreline samples every 1 mm: mesh clearance - r (surface samples 1.0 mm; the nodes a waypoint touches
            are skipped within its window: the part it plugs into / passes through) and cable-cable clearance
            (radius sum; harness bundles among themselves are one loom and skipped); pass = no intersection (>= 0)
  poses     steering / fork / swingarm routes at geom.cables.poses (-lock, 0, +lock x fork travel; rear travel):
            span slack (every span between clamps keeps its rest length; negative = stretched) and mesh clearance
  bends     arc radius of every corner of the swept centreline vs rmin = 3 x OD
  stations  clamps / ties / clips / guides: distance of the part to its route surface and to its mount (float check)
  H1        every catalogue stdSpec item placed by any package: thread d and length of the template mesh = stdSpec
            exactly, head across-flats = std_parts table, instance count = catalogue qty
"""
import glob
import json
import re
import math
import os
import sys
import time
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
sys.path.insert(0, PIPE)
sys.path.insert(0, os.path.join(PIPE, "cad"))

import numpy as np                                   # noqa: E402
from scipy.spatial import cKDTree                    # noqa: E402

import validate as V                                 # noqa: E402
from common import params as PR                      # noqa: E402
from common import cable_env as CE                   # noqa: E402
from lib import cable_route as CR                    # noqa: E402
from lib import exhaust_route as ER                  # noqa: E402
from lib import std_parts as SP                      # noqa: E402

CAB = "build/dr650se_cables.raw.glb"
GLBS = ["build/dr650se_base.raw.glb", "build/dr650se_electrical.raw.glb", "build/dr650se_bodywork.raw.glb"]  # base: the bike without the M3 packages (blender/dr650se.py)
CAT = os.path.join(REPO, "src", "data", "catalog", "dr650se.catalog.json")
KIN = os.path.join(REPO, "public", "models", "dr650se_swingarm_shock.kinematics.json")
OUT = os.path.join(REPO, "build", "reports", "dr650se_cables_check.json")
STEP = 1.0


def window(w, od):
    if w.get("win") is not None:
        return float(w["win"])
    k = w.get("kind", "free")
    if k in ("end", "stub"):
        return 1.5 * od + 10.0
    if k in ("guide", "clamp"):
        return od + 8.0
    return 0.0


def route_of(ext, name):
    wps = [{"name": w["name"], "p": w["mm"], "frame": w["frame"], "kind": w["kind"],
            **({"bow": w["bow"]} if w.get("bow") else {}), **({"touch": w["touch"]} if w.get("touch") else {}),
            **({"win": w["win"]} if w.get("win") is not None else {})} for w in ext["waypoints"]]
    return {"name": name, "od": ext["od"], "rmin": ext["rmin"], "rpref": ext.get("rpref") or ext["rmin"] * 1.15 + 1,
            "waypoints": wps}


def samples(out):
    fr = ER.frames(out["route"], STEP)
    pts = np.array([p for p, _ in fr], float)
    s = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    return pts, s


def clearance(E, K, spec, out, state):
    od, r = float(spec["od"]), float(spec["od"]) / 2.0
    pts, s = samples(out)
    sw, j0 = [], 0
    for p in out["points"]:
        d = np.linalg.norm(pts[j0:] - np.asarray(p), axis=1)
        j0 = j0 + int(np.argmin(d))
        sw.append(float(s[j0]))
    excl = [frozenset()] * len(pts)
    for w, sa in zip(spec["waypoints"], sw):
        t, hw = w.get("touch") or [], window(w, od)
        if t and hw > 0:
            for j in np.nonzero(np.abs(s - sa) <= hw)[0]:
                excl[j] = excl[j] | frozenset(t)
    d = np.full(len(pts), np.inf)
    who = [None] * len(pts)
    for ex in set(excl):
        idx = np.array([j for j in range(len(pts)) if excl[j] == ex])
        dd, nn = E.query(pts[idx], K, state or None, exclude=ex, cap=40.0)
        d[idx] = dd
        for a, b in zip(idx, nn):
            who[a] = b
    c = d - r
    j = int(np.argmin(c))
    return pts, s, c, j, who


def mesh_dims(P, kind):
    """Template-frame mm vertices (z = axis, z 0 = seat, head +z) -> measured d, L, AF / OD."""
    out = {}
    r = np.hypot(P[:, 0], P[:, 1])
    if kind.startswith(("bolt", "screw")):
        sh = P[:, 2] < -0.6
        if sh.any():
            out["d"] = round(float(2 * r[sh].max()), 3)
        out["L"] = round(float(-P[:, 2].min()), 3)
        if kind == "bolt-stud":                        # headless: L = full stud length (both threaded ends)
            out["L"] = round(float(P[:, 2].max() - P[:, 2].min()), 3)
            return out
        zt = P[:, 2].max()
        hd = P[(P[:, 2] > 0.55 * zt) & (P[:, 2] < 0.85 * zt)]
    elif kind.startswith("nut"):
        zt = P[:, 2].max()
        hd = P[(P[:, 2] > 0.3 * zt) & (P[:, 2] < 0.7 * zt)]
        out["h"] = round(float(zt - P[:, 2].min()), 3)
    else:
        out["OD"] = round(float(2 * r.max()), 3)
        out["ID"] = round(float(2 * r.min()), 3)
        out["h"] = round(float(P[:, 2].max() - P[:, 2].min()), 3)
        return out
    if len(hd) >= 6:
        th = np.radians(np.arange(0, 180, 0.5))
        U = np.stack([np.cos(th), np.sin(th)], 1)
        sup = (hd[:, :2] @ U.T)
        w = sup.max(0) - sup.min(0)
        out["AF"] = round(float(w.min()), 3)
        out["AC"] = round(float(w.max()), 3)
    return out


def kind_of(tpl):
    t = SP.load()
    body = tpl[len("std_"):]
    best = None
    for k in t["kinds"]:
        kk = k.replace("-", "_")
        if body.startswith(kk + "_") and (best is None or len(kk) > len(best.replace("-", "_"))):
            best = k
    return best


def h1_audit(cat_items):
    rows, by_item = [], defaultdict(lambda: {"count": 0, "nodes": [], "pkgs": set()})
    tplcache = {}
    for man_p in sorted(glob.glob(os.path.join(REPO, "build", "cad", "dr650se", "*", "manifest.json"))):
        pkg = os.path.basename(os.path.dirname(man_p))
        man = json.load(open(man_p))
        recs = man.get("parts", []) + man.get("groups", [])
        for r in recs:
            it = r.get("item")
            if not it:
                continue
            n_inst = len(r["instances"]) if r.get("instances") else 1
            by_item[it]["count"] += n_inst
            by_item[it]["nodes"].append(r["node"])
            by_item[it]["pkgs"].add(pkg)
            tpl = r.get("template") or os.path.splitext(os.path.basename(r.get("glb") or ""))[0]
            tglb = r.get("templateGlb") or r.get("glb")
            if not tpl or not tpl.startswith("std_") or not tglb:
                continue
            ci = cat_items.get(it)
            if ci is None:
                continue
            prov = {p["key"]: p for p in r.get("prov", [])}
            used = man.get("paramsUsed", {})
            sk = f"stdSpec:{it}"
            pr = prov.get(sk) or next((u[sk] for u in used.values() if isinstance(u, dict) and sk in u), None) \
                if isinstance(used, dict) else prov.get(sk)
            v = (pr or {}).get("v") or {}
            kind = kind_of(tpl)
            if not v and kind:                         # older packages: the spec is only in the template name
                mm = re.search(r"_m(\d+(?:p\d+)?)(?:x(\d+(?:p\d+)?))?$", tpl)
                if mm:
                    v = {"d": float(mm.group(1).replace("p", "."))}
                    if mm.group(2):
                        v["L"] = float(mm.group(2).replace("p", "."))
                    pr = {"v": v, "tag": "template-name"}
            if tglb not in tplcache:
                m = V.Model(os.path.join(REPO, tglb))
                P = np.asarray(m.points(m.nodes[0]["name"])[0]) * 1000.0
                tplcache[tglb] = P
            meas = mesh_dims(tplcache[tglb], kind or "")
            spec = {k: v[k] for k in ("d", "D", "L", "B", "designation") if v.get(k) is not None}
            if kind:
                spec["kind"] = kind
            res = SP.resolve(spec) if kind else {"status": "no-kind", "dims": {}}
            dims = res.get("dims", {})
            cs = ci.get("stdSpec") or {}
            row = {"item": it, "pkg": pkg, "node": r["node"], "template": tpl, "kind": kind, "used": spec,
                   "catalogue": {k: cs.get(k) for k in ("d", "D", "L", "B") if cs.get(k) is not None},
                   "tag": (pr or {}).get("tag"), "measured": meas, "errors": []}
            if kind and kind.startswith(("bolt", "screw")):
                if "d" in meas and abs(meas["d"] - float(spec.get("d", 0))) > 0.02:
                    row["errors"].append(f"thread d {meas['d']} != {spec.get('d')}")
                if abs(meas.get("L", 0) - float(spec.get("L", 0))) > 0.02:
                    row["errors"].append(f"L {meas.get('L')} != {spec.get('L')}")
                if dims.get("s") and meas.get("AF") and kind != "bolt-socket" and kind != "screw":
                    if abs(meas["AF"] - float(dims["s"])) > 0.05:
                        row["errors"].append(f"AF {meas['AF']} != table s {dims['s']}")
                    row["tableAF"] = dims["s"]
                for k in ("d", "L"):
                    if cs.get(k) is not None and abs(float(cs[k]) - float(spec.get(k, -1))) > 1e-6:
                        row["errors"].append(f"stdSpec {k} {cs[k]} != used {spec.get(k)}")
            elif kind and kind.startswith("nut"):
                if dims.get("s") and meas.get("AF") and abs(meas["AF"] - float(dims["s"])) > 0.05:
                    row["errors"].append(f"AF {meas['AF']} != table s {dims['s']}")
                row["tableAF"] = dims.get("s")
                if cs.get("d") is not None and abs(float(cs["d"]) - float(spec.get("d", -1))) > 1e-6:
                    row["errors"].append(f"stdSpec d {cs['d']} != used {spec.get('d')}")
            elif kind and kind.startswith("washer"):
                for k, mk in (("D", "OD"), ("d", "ID")):
                    if dims.get(k) and meas.get(mk) and abs(meas[mk] - float(dims[k])) > 0.1:
                        row["errors"].append(f"{mk} {meas[mk]} != table {k} {dims[k]}")
            rows.append(row)
    counts = []
    locked = {k for k, e in json.load(open(os.path.join(PIPE, "bindings", "dr650se.json")))["items"].items()
              if e.get("locked")}
    for it, ci in cat_items.items():
        b = ci.get("binding") or {}
        if not (ci.get("isStandardPart") or ci.get("stdSpec")):
            continue
        if b.get("modelled") not in ("full", "hidden", "simplified"):
            continue
        if it not in locked:                          # unlocked heuristic proposal (no package builds it)
            continue
        n = by_item.get(it, {}).get("count", 0)
        q = ci.get("qty")
        counts.append({"item": it, "qty": q, "placed": n, "pkgs": sorted(by_item.get(it, {}).get("pkgs", [])),
                       "ok": q is None or n == q, "qtyNote": b.get("qtyNote")})
    return rows, counts


def main():
    t0 = time.time()
    P = PR.load("dr650se")
    K = CR.Kin.from_params(P, json.load(open(KIN)))
    poses = (P["geom.cables.poses"].get("v") or P["geom.cables.poses"].get("value"))
    cm = V.Model(os.path.join(REPO, CAB))
    E = CE.Env.load(GLBS, spacing=1.0)
    routes = {}
    for i, n in enumerate(cm.nodes):
        ext = (n.get("extras") or {}).get("cable")
        if ext:
            routes[n["name"]] = ext
    rep = {"routes": {}, "rest": {}, "poses": {}, "bends": {}, "stations": {}, "h1": {}, "generated":
           time.strftime("%Y-%m-%dT%H:%M:%S"), "glbs": [CAB] + GLBS}
    built, rest_pts = {}, {}
    for name, ext in sorted(routes.items()):
        spec = route_of(ext, name)
        rt = CR.Route(spec)
        out = rt.build(K, {})
        pts, s, c, j, who = clearance(E, K, spec, out, {})
        built[name] = (spec, rt, out, ext)
        rest_pts[name] = (pts, float(ext["od"]) / 2.0, ext.get("group"))
        radii = [x for x in out["radii"]]
        bad = out["bendViolations"]
        rep["routes"][name] = {"od": ext["od"], "rmin": ext["rmin"], "lengthMm": round(out["length"], 1),
                               "restMinClearMm": round(float(c[j]), 2), "restAt": who[j],
                               "restAtPoint": [round(float(x), 1) for x in pts[j]],
                               "minRadiusMm": round(float(min(radii)), 2) if radii else None,
                               "bendViolations": bad, "poseSet": ext.get("poseSet")}
    # cable-cable (rest)
    names = sorted(rest_pts)
    worst_cc = (np.inf, None)
    for a in names:
        pa, ra, ga = rest_pts[a]
        for b in names:
            if b <= a:
                continue
            pb, rb, gb = rest_pts[b]
            if ga == "harness" and gb == "harness":
                continue
            d, _ = cKDTree(pb).query(pa, k=1)
            m = float(d.min()) - ra - rb
            rep["routes"][a].setdefault("cableClear", {})
            if m < 3.0:
                rep["routes"][a]["cableClear"][b] = round(m, 2)
            if m < worst_cc[0]:
                worst_cc = (m, [a, b])
    mins = [v["restMinClearMm"] for v in rep["routes"].values()]
    rep["rest"] = {"minClearMm": round(min(mins), 2), "worstExcessMm": round(max(0.0, -min(mins)), 2),
                   "intersecting": sorted([k for k, v in rep["routes"].items() if v["restMinClearMm"] < 0]),
                   "cableCableMinMm": round(float(worst_cc[0]), 2), "cableCablePair": worst_cc[1],
                   "cableCableExcessMm": round(max(0.0, -float(worst_cc[0])), 2)}
    # poses
    pw, sw_ = [], []
    for name, (spec, rt, out, ext) in sorted(built.items()):
        ps = ext.get("poseSet") or "static"
        sts = [st for st in poses.get(ps, [{}]) if st and any(st.values())]
        if not sts:
            continue
        rows = []
        for st in sts:
            o2 = rt.build(K, st, length=out["length"])
            _, _, c2, j2, who2 = clearance(E, K, spec, o2, st)
            rows.append({"state": st, "slackMm": round(float(o2.get("slackMm", 0.0)), 1),
                         "spanSlack": o2.get("spanSlack"), "minClearMm": round(float(c2[j2]), 2), "at": who2[j2]})
            pw.append(float(c2[j2]))
            sw_.append(float(o2.get("slackMm", 0.0)))
        rep["poses"][name] = rows
    rep["posesSummary"] = {"minClearMm": round(min(pw), 2) if pw else None,
                           "worstExcessMm": round(max(0.0, -min(pw)), 2) if pw else 0.0,
                           "minSlackMm": round(min(sw_), 1) if sw_ else None,
                           "stretchExcessMm": round(max(0.0, -min(sw_)), 2) if sw_ else 0.0}
    nb = sum(len(v["bendViolations"]) for v in rep["routes"].values())
    rep["bends"] = {"violations": nb, "routes": {k: len(v["bendViolations"]) for k, v in rep["routes"].items()
                                                 if v["bendViolations"]}}
    # stations / float check: every non-route node of the cables package touches a route or a bike part
    allp = np.concatenate([v[0] for v in rest_pts.values()])
    allr = np.concatenate([np.full(len(v[0]), v[1]) for v in rest_pts.values()])
    alln = sum([[k] * len(v[0]) for k, v in rest_pts.items()], [])
    tree = cKDTree(allp)
    floats = {}
    for i, n in enumerate(cm.nodes):
        nm = n.get("name")
        if n.get("mesh") is None or nm in routes or (n.get("extras") or {}).get("cable"):
            continue
        Pn, _ = cm.points(nm, include_children=False)
        Pn = np.asarray(Pn) * 1000.0
        if not len(Pn):
            continue
        Pn = Pn[:: max(1, len(Pn) // 4000)]
        d, j = tree.query(Pn, k=1)
        dc = float((d - allr[j]).min())
        de = float(E.query(Pn, cap=20.0)[0].min())
        g = min(dc, de)
        floats[nm] = {"toCableSurfaceMm": round(dc, 2), "toBikeMm": round(de, 2), "gapMm": round(max(g, 0.0), 2),
                      "cable": alln[int(j[int(np.argmin(d - allr[j]))])]}
    rep["stations"] = {"parts": floats, "floating": sorted([k for k, v in floats.items() if v["gapMm"] > 0.5]),
                       "worstGapMm": round(max([v["gapMm"] for v in floats.values()] + [0.0]), 2)}
    # H1
    cat = json.load(open(CAT))
    items = {i["id"]: i for a in cat["assemblies"] for i in a["items"]}
    rows, counts = h1_audit(items)
    bad = [r for r in rows if r["errors"]]
    cbad = [c for c in counts if not c["ok"] and not c.get("qtyNote")]
    rep["h1"] = {"templatesChecked": len(rows), "errors": len(bad), "errorRows": bad[:60],
                 "countRows": len(counts), "countMismatches": len(cbad), "countMismatchRows": cbad,
                 "countNoted": [c for c in counts if not c["ok"] and c.get("qtyNote")]}
    # coverage: every catalogue stdSpec item -> placed by a package (locked binding) or why not
    bind = json.load(open(os.path.join(PIPE, "bindings", "dr650se.json")))["items"]
    std = [i for i in items.values() if i.get("stdSpec") or i.get("isStandardPart")]
    cov = {"stdItems": len(std), "placed": 0, "notPlaced": []}
    for i in std:
        e = bind.get(i["id"], {})
        b = e.get("binding") or {}
        if e.get("locked") and b.get("modelled") in ("full", "hidden", "simplified"):
            cov["placed"] += 1
        else:
            cov["notPlaced"].append({"item": i["id"], "name": i.get("name"), "modelled": b.get("modelled"),
                                     "locked": bool(e.get("locked")), "reason": b.get("reason")})
    rep["h1"]["coverage"] = cov
    rep["seconds"] = round(time.time() - t0, 1)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(rep, open(OUT, "w"), indent=1, default=str)
    print(f"rest: min clear {rep['rest']['minClearMm']} (intersecting {rep['rest']['intersecting']}), cable-cable "
          f"{rep['rest']['cableCableMinMm']} {rep['rest']['cableCablePair']}")
    print(f"poses: min clear {rep['posesSummary']['minClearMm']}, min slack {rep['posesSummary']['minSlackMm']}")
    print(f"bends: {nb} violations {rep['bends']['routes']}")
    print(f"stations: floating {rep['stations']['floating']} worst gap {rep['stations']['worstGapMm']}")
    print(f"H1: {len(rows)} templates, {len(bad)} with errors; counts {len(counts)} rows, {len(cbad)} mismatches")
    print(f"H1 coverage: {cov['placed']} / {cov['stdItems']} stdSpec items placed by a package (locked binding)")
    for r in bad[:20]:
        print("   H1", r["item"], r["pkg"], r["template"], r["errors"])
    for c in cbad[:30]:
        print("   COUNT", c)
    print(f"-> {os.path.relpath(OUT, REPO)}  {rep['seconds']} s")


if __name__ == "__main__":
    main()
