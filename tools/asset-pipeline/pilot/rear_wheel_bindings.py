"""Write locked catalogue bindings for the rear-wheel assembly (550A / 555A / 558A) from the CAD manifest,
then rebuild the catalogue so `item.binding` points at the real GLB nodes (DATA-MODEL 4.7).  Same
rules as pilot_bindings.py (front wheel); differences: the rig map comes from the manifest
(rig_swingarm -> swingarm, rig_rear_wheel -> rearWheel; frame-mounted parts -> root) and the spoke
count key is wheel.rear.spokes.

    .asset-venv/bin/python -I tools/asset-pipeline/pilot/rear_wheel_bindings.py <bike> <manifest.json> [--no-catalog]

Every catalogue item of the assemblies the manifest covers gets an entry:
  * modelled items -> nodes (instanced copies listed by name; they are folded into their group node
    by EXT_mesh_gpu_instancing and listed in its extras.instances), side, lod, rigParent, explode;
  * items the bike script declares not-modelled / runtime / alias -> status + reason;
  * an item of a covered assembly that the manifest does not bind -> error (nothing silently dropped).
Entries are written with "locked": true so build_catalog.py keeps them across re-runs.
"""
import json
import os
import subprocess
import sys
from collections import OrderedDict

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))


def main(argv):
    bike, man_path = argv[0], argv[1]
    man = json.load(open(man_path))
    RIG = {n: r["rig"] for n, r in man["rig"].items()}
    bpath = os.path.join(PIPE, "bindings", f"{bike}.json")
    bfile = json.load(open(bpath), object_pairs_hook=OrderedDict)
    cat = json.load(open(os.path.join(REPO, "src", "data", "catalog", f"{bike}.catalog.json")))
    items = {it["id"]: (a, it) for a in cat["assemblies"] for it in a["items"]}

    parent = {p["node"]: p["parent"] for p in man["parts"]}
    parent.update({g["node"]: g["parent"] for g in man["groups"]})
    parent[man["tyre"]["node"]] = man["tyre"]["parent"]

    def rig_of(n):
        while n and n not in RIG:
            n = parent.get(n)
        return RIG.get(n, "root")

    recs = OrderedDict()                       # item -> list of (kind, record)
    for p in man["parts"]:
        if p.get("item"):
            recs.setdefault(p["item"], []).append(("part", p))
    for g in man["groups"]:
        if g.get("item"):
            recs.setdefault(g["item"], []).append(("group", g))
    t = man["tyre"]
    recs.setdefault(t["item"], []).append(("part", {**t, "modelled": "full", "lod": "exterior"}))

    out = {}
    for iid, lst in recs.items():
        a, it = items[iid]
        nodes, parent_node, inst = [], None, []
        for kind, r in lst:
            if kind == "group":
                names = [i["node"] for i in r["instances"]]
                nodes += names
                inst.append((r["template"], len(names), r["node"]))
            elif r.get("glb") is None and any(g["parent"] == r["node"] for k, g in lst if k == "group"):
                parent_node = r["node"]            # SET item: parent empty of instanced families
            else:
                nodes.append(r["node"])
        first = lst[0][1]
        nodes.sort(key=lambda x: (x.rstrip("0123456789"), int(x[len(x.rstrip("0123456789")):] or 0)))
        b = OrderedDict(modelled=first.get("modelled", "full"))
        if nodes:
            b["nodes"] = nodes
        if parent_node:
            b["parentNode"] = parent_node
        if len(inst) == 1:
            b["instancing"] = {"mesh": inst[0][2], "count": inst[0][1]}   # GLB node carrying the instanced mesh
        sides = {r.get("side") for _, r in lst if r.get("side")}
        if len(sides) == 1:
            b["side"] = sides.pop()
        elif sides:
            b["side"] = "LR"
        b["rigParent"] = rig_of(first["node"])
        b["params"] = a["id"]
        b["paintSlot"] = first.get("slot")
        b["lod"] = first.get("lod") or "exterior"
        b["explode"] = [float(x) for x in first.get("explode", (0, 0, 0))]
        b["explodeDelay"] = float(first.get("explodeDelay", 0.0))
        want = (it.get("qty") or 0) * it.get("setSize", 1)
        n = len(nodes) if nodes else 1
        if it.get("qty") is not None and n != want:
            if parent_node and nodes:
                tag = (man["paramsUsed"].get("wheel.rear.spokes") or {}).get("tag", "?")
                b["qtyNote"] = (f"SET item (qty {it['qty']}): {len(nodes)} spokes under {parent_node}; "
                                f"spoke count wheel.rear.spokes is {tag}")
            elif len(lst) > 1 or first.get("qtyNote"):
                b["qtyNote"] = "; ".join(r.get("qtyNote", "") for _, r in lst if r.get("qtyNote")) or \
                    f"{n} nodes for qty {it['qty']}"
            else:
                b["qtyNote"] = f"{n} node(s) model qty {it['qty']}"
        out[iid] = {"binding": b, "proposedNode": first["node"], "locked": True}

    for iid, reason in man.get("notModelled", {}).items():
        out[iid] = {"binding": OrderedDict(modelled="not-modelled", reason=reason), "proposedNode": None, "locked": True}
    for iid, r in man.get("runtime", {}).items():
        out[iid] = {"binding": OrderedDict(modelled="runtime", reason=f"JS hose between {r['from']} and {r['to']}",
                                           rigParent=r.get("rigParent", "root")),
                    "proposedNode": r["node"], "locked": True}
    for iid, of in man.get("aliases", {}).items():
        out[iid] = {"binding": OrderedDict(modelled="alias", aliasOf=of), "proposedNode": None, "locked": True}

    # coverage: every item of every assembly the manifest touches must be decided
    asms = {items[i][0]["id"] for i in out}
    missing = [it["id"] for a in cat["assemblies"] if a["id"] in asms for it in a["items"] if it["id"] not in out]
    if missing:
        print(f"[bindings] {bike}: items of the covered assemblies without a decision: {missing}")
        return 1
    for iid, rec in out.items():
        bfile["items"][iid] = rec
    with open(bpath, "w") as f:
        json.dump(bfile, f, indent=1)
        f.write("\n")
    print(f"[bindings] {bike}: {len(out)} locked entries for {sorted(asms)} -> {os.path.relpath(bpath, REPO)}")
    if "--no-catalog" not in argv:
        # sync the bindings into the app catalogue WITHOUT build_catalog.py: its skeleton pass resets every unlocked
        # binding (other packages' entries) to the heuristic defaults (it reset 7 of them on 2026-12-18)
        r = subprocess.run([sys.executable, "-I", os.path.join(HERE, "sync_catalog_bindings.py"), "--bike", bike],
                           capture_output=True, text=True)
        tail = (r.stdout + r.stderr).strip().splitlines()[-3:]
        print("[bindings] sync_catalog_bindings:", r.returncode, " | ".join(tail))
        return r.returncode
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
