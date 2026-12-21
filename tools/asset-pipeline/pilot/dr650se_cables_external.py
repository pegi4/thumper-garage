#!/usr/bin/env python3
"""Point the other DR650SE package checks at the nodes the cables / fasteners passes moved out of their GLB.

    .asset-venv/bin/python -I tools/asset-pipeline/pilot/dr650se_cables_external.py

The cables package (build/dr650se_cables.raw.glb) binds catalogue rows of 130A / 155A / 310A / 312A / 330A / 350A /
420A / 421A / 462A / 537A / 558A, the fork_steering package now carries the speedometer-cable guide (330A-14/15) and
the bike assembly the fastener package (201A-23/24, 462A-11/17).  Every checks file whose "assemblies" bind such a
node that its own GLB does not carry gets "externalNodes": {node: GLB}; checks/dr650se_cables.json gets its
assemblies' nodes that live in other GLBs the same way (validate.py G8 only accepts them if that GLB really has them).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPE))
sys.path.insert(0, PIPE)
import validate as V                                  # noqa: E402

B = json.load(open(os.path.join(PIPE, "bindings", "dr650se.json")))["items"]
GLB_OF = {"dr650se": "build/dr650se.raw.glb", "dr650se_rear_wheel": "build/cad/dr650se/rear_wheel.glb"}
SOURCES = ["build/dr650se_cables.raw.glb", "build/dr650se.raw.glb", "build/dr650se_fork_steering.raw.glb",
           "build/dr650se_electrical.raw.glb", "build/dr650se_bodywork.raw.glb", "build/dr650se_intake.raw.glb"]
_names = {}


def names(g):
    if g not in _names:
        p = os.path.join(REPO, g)
        if not os.path.isfile(p):
            _names[g] = set()
        else:
            ns = V.Model(p).nodes
            _names[g] = {n.get("name") for n in ns} | {c for n in ns for c in n.get("extras", {}).get("instances", [])}
    return _names[g]


def bound_nodes(asms):
    out = set()
    for it, e in B.items():
        if it.split("__")[0] in asms:
            b = e.get("binding") or {}
            out |= set(b.get("nodes") or [])
            ins = b.get("instancing") or {}
            out |= ({ins["mesh"]} if ins.get("mesh") else set()) | set(ins.get("meshes") or {})
    return out


mine = names("build/dr650se_cables.raw.glb") | {"speedo_cable_guide", "speedo_cable_guide_bolt",
                                                  "clutch_release_arm", "clutch_release_arm_bolt_1",
                                                  "clutch_cable_stopper", "clutch_cable_stopper_bolt_1"}
for fn in sorted(os.listdir(os.path.join(PIPE, "checks"))):
    if not fn.startswith("dr650se") or not fn.endswith(".json"):
        continue
    stem = fn[:-5]
    path = os.path.join(PIPE, "checks", fn)
    ck = json.load(open(path))
    asms = ck.get("assemblies")
    if not asms:
        continue
    own = GLB_OF.get(stem, f"build/{stem}.raw.glb")
    have = names(own)
    ext = dict(ck.get("externalNodes") or {})
    added = 0
    for n in sorted(bound_nodes(asms) - have):
        if stem != "dr650se_cables" and n not in mine:
            continue
        for g in SOURCES:
            if g != own and n in names(g):
                if ext.get(n) != g:
                    ext[n] = g
                    added += 1
                break
    stale = [n for n, g in ext.items() if n in have]
    for n in stale:
        ext.pop(n)
    if added or stale:
        ck["externalNodes"] = dict(sorted(ext.items()))
        json.dump(ck, open(path, "w"), indent=1)
        open(path, "a").write("\n")
    print(f"{fn}: +{added} external nodes, -{len(stale)} stale, total {len(ext)}")
