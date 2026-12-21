#!/usr/bin/env python3
"""DR650SE catalogue coverage of the assembled bike (Milestone M3 gate, MODELING-PLAN 5.3 item 9: >= 90 % of the
applicable non-hardware catalogue items bound).

    .asset-venv/bin/python -I tools/asset-pipeline/pilot/dr650se_coverage.py [--glb build/dr650se.raw.glb]
        [--out build/reports/dr650se_coverage.json]

Item classes (src/data/catalog/dr650se.catalog.json, bindings from tools/asset-pipeline/bindings/dr650se.json):
  hardware       isStandardPart (catalogue stdSpec bolts / nuts / washers / ...), counted apart (H1 / G9 cover them)
  alias          a colour-table row of a BOM item (same physical part; the colour is a scheme pick) - not counted
  not applicable not-modelled rows whose reason says they are no geometry of the fitted bike: consumable gaskets /
                 O-rings / seals, service kits and set rows (their pieces have their own rows), documentation / fluids,
                 as-required wheel balancers, the optional spare key blank
  applicable     every other non-hardware row
Bound = binding.modelled in full / simplified / hidden (every bound node, or the SET's parentNode, is a node of the
GLB, GPU instances included) or runtime / texture (the app builds it: drive chain, decals).
"""
import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
sys.path.insert(0, PIPE)
from common import glb as G                       # noqa: E402

BIKE = "dr650se"
NOT_APPLICABLE = [
    (r"consumable", "consumable seal / gasket / fluid / documentation"),
    (r"service kit / set row", "service kit / set row (pieces bound through their own rows)"),
    (r"fitted as required \(AR\)", "as-required balancer weights (no fixed position)"),
    (r"optional spare key", "optional spare key blank (not fitted)"),
    (r"lens gasket|tail-lens gasket|tail-lamp gasket|license-lens gasket|joint gasket", "gasket inside a joint"),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--glb", default=os.path.join(REPO, "build", f"{BIKE}.raw.glb"))
    ap.add_argument("--out", default=os.path.join(REPO, "build", "reports", f"{BIKE}_coverage.json"))
    a = ap.parse_args()
    cat = json.load(open(os.path.join(REPO, "src", "data", "catalog", f"{BIKE}.catalog.json")))
    bfile = os.path.join(PIPE, "bindings", f"{BIKE}.json")
    over = {}
    if os.path.isfile(bfile):
        over = {k: v.get("binding") for k, v in json.load(open(bfile)).get("items", {}).items()
                if isinstance(v, dict) and v.get("binding")}
    gl, _ = G.read(a.glb)
    names = {n.get("name") for n in gl["nodes"]}
    names |= {c for n in gl["nodes"] for c in n.get("extras", {}).get("instances", [])}
    rows = {"hardware": [], "alias": [], "notApplicable": [], "bound": [], "unbound": []}
    by_asm = {}
    for asm in cat["assemblies"]:
        for it in asm["items"]:
            b = over.get(it["id"], it.get("binding")) or {}
            st = b.get("modelled")
            rec = {"id": it["id"], "fig": asm.get("ficheCode") or asm["id"], "name": it.get("oemName"), "partNo": it.get("partNo"),
                   "modelled": st}
            if it.get("isStandardPart"):
                ok = st in ("full", "simplified", "hidden", "runtime", "texture", "alias")
                rows["hardware"].append({**rec, "bound": ok})
                continue
            if st == "alias":
                rows["alias"].append(rec)
                continue
            if st == "not-modelled":
                why = next((lab for pat, lab in NOT_APPLICABLE if re.search(pat, b.get("reason") or "", re.I)), None)
                if why:
                    rows["notApplicable"].append({**rec, "why": why})
                    continue
                rows["unbound"].append({**rec, "reason": b.get("reason")})
                by_asm.setdefault(rec["fig"], [0, 0])[1] += 1
                continue
            if st in ("runtime", "texture"):
                rows["bound"].append(rec)
                by_asm.setdefault(rec["fig"], [0, 0])[0] += 1
                continue
            nodes = list(b.get("nodes") or [])
            if b.get("instancing"):
                nodes.append(b["instancing"]["mesh"])
            if b.get("parentNode") and not nodes:
                nodes = [b["parentNode"]]
            missing = [n for n in nodes if n not in names]
            if st in ("full", "simplified", "hidden") and nodes and not missing:
                rows["bound"].append({**rec, "nodes": nodes[:6]})
                by_asm.setdefault(rec["fig"], [0, 0])[0] += 1
            else:
                rows["unbound"].append({**rec, "reason": f"nodes missing in the GLB: {missing[:6]}" if missing else
                                        (b.get("reason") or "no nodes")})
                by_asm.setdefault(rec["fig"], [0, 0])[1] += 1
    nb, nu = len(rows["bound"]), len(rows["unbound"])
    hw_ok = sum(1 for r in rows["hardware"] if r["bound"])
    rep = {
        "bike": BIKE, "glb": os.path.relpath(a.glb, REPO),
        "nonHardware": {"applicable": nb + nu, "bound": nb, "unbound": nu,
                        "boundPct": round(100.0 * nb / max(1, nb + nu), 2),
                        "alias": len(rows["alias"]), "notApplicable": len(rows["notApplicable"])},
        "hardware": {"items": len(rows["hardware"]), "bound": hw_ok,
                     "boundPct": round(100.0 * hw_ok / max(1, len(rows["hardware"])), 2)},
        "byFigure": {k: {"bound": v[0], "unbound": v[1]} for k, v in sorted(by_asm.items())},
        "unbound": rows["unbound"], "notApplicable": rows["notApplicable"],
        "hardwareUnbound": [r for r in rows["hardware"] if not r["bound"]],
    }
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(rep, open(a.out, "w"), indent=1)
    print(f"[coverage] non-hardware applicable {nb + nu}: bound {nb} ({rep['nonHardware']['boundPct']} %), unbound {nu}; "
          f"hardware {hw_ok}/{len(rows['hardware'])}; alias {len(rows['alias'])}, n/a {len(rows['notApplicable'])} "
          f"-> {os.path.relpath(a.out, REPO)}")


if __name__ == "__main__":
    main()
