"""Node extras (DATA-MODEL.md section 6): custom properties -> glTF node.extras -> three.js userData.

Minimal back-reference only; the catalogue JSON stays the single source of truth.
"""
import json

from common.names import GROUPS, PROVENANCE_TAGS, MODELLED, is_valid

_KEYS = {
    # python kwarg   -> extras key
    "part_id": "partId", "item": "item", "part_no": "partNo", "fiche": "fiche", "ref": "ref",
    "qty": "qty", "group": "group", "slot": "slot", "explode": "explode",
    "explode_delay": "explodeDelay", "rig_parent": "rigParent", "side": "side", "lod": "lod",
    "modelled": "modelled", "params": "params", "instances": "instances", "prov": "prov",
}


_RIG_PARENTS = ("root", "steer", "forkSlider", "frontWheel", "swingarm", "rearWheel", "engine",
                "crank", "piston", "conrod", "cam", "intakeValve", "exhaustValve")


def _check_prov(prov):
    recs = prov if isinstance(prov, list) else [prov]
    for r in recs:
        if not isinstance(r, dict) or "tag" not in r:
            raise ValueError(f"provenance record needs a 'tag': {r!r}")
        if r["tag"] not in PROVENANCE_TAGS:
            raise ValueError(f"provenance tag {r['tag']!r} not in {PROVENANCE_TAGS}")
        if r["tag"] == "estimated" and r.get("tol") is None:
            raise ValueError(f"estimated provenance needs 'tol' (+-): {r!r}")
        if not (r.get("src") or r.get("key")):
            raise ValueError(f"provenance record needs 'src' or a param 'key': {r!r}")


def _to_idprop(v):
    """Blender ID properties cannot hold None or mixed lists: drop None; keep numbers, strings,
    dicts, lists of numbers / strings / dicts; anything else becomes JSON text."""
    if isinstance(v, dict):
        return {str(k): _to_idprop(x) for k, x in v.items() if x is not None}
    if isinstance(v, (list, tuple)):
        if all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in v):
            return [float(x) if isinstance(x, float) else x for x in v]
        if all(isinstance(x, str) for x in v):
            return list(v)
        if all(isinstance(x, dict) for x in v):          # list of records -> IDP array of groups
            return [_to_idprop(x) for x in v]           # (exported as a JSON array of objects)
        return json.dumps(v, separators=(",", ":"))     # mixed: keep as JSON text
    return v


def tag(obj, *, group, part_id=None, item=None, part_no=None, fiche=None, ref=None, qty=None,
        slot=None, explode=None, explode_delay=None, rig_parent=None, side=None, lod=None,
        modelled=None, params=None, instances=None, prov=None, **extra):
    """Attach catalogue/explode/provenance extras to a Blender object (node, never primitive).

    group     GROUPS key of bike-model.js (required)
    part_id   defaults to obj.name; must equal the node name (= addPart id)
    explode   APP-frame vector [x, y, z] in metres at full explode (bike-root space)
    prov      provenance of the numbers that drove this node: a record or list of records
              {"key": "brake.front.disc.od", "tag": "oem-brochure", "src": "...", "tol": 1.0}
    extra     anything else (camelCase keys) - kept verbatim
    """
    if not is_valid(obj.name):
        raise ValueError(f"node name {obj.name!r} must match ^[a-z][a-z0-9_]*$")
    if group not in GROUPS:
        raise ValueError(f"group {group!r} not in bike-model.js GROUPS {GROUPS}")
    if part_id is not None and part_id != obj.name:
        raise ValueError(f"part_id {part_id!r} must equal the node name {obj.name!r}")
    if side is not None and side not in ("L", "R", "C", "LR"):
        raise ValueError("side must be 'L', 'R', 'C' or 'LR' (catalog.schema binding.side)")
    if lod is not None and lod not in ("exterior", "detail", "internal"):
        raise ValueError("lod must be 'exterior', 'detail' or 'internal' (catalog.schema binding.lod)")
    if rig_parent is not None and rig_parent not in _RIG_PARENTS:
        raise ValueError(f"rig_parent {rig_parent!r} not in {_RIG_PARENTS}")
    if modelled is not None and modelled not in MODELLED:
        raise ValueError(f"modelled {modelled!r} not in {MODELLED}")
    if explode is not None and len(explode) != 3:
        raise ValueError("explode must be an app-frame [x, y, z] vector")
    if prov is not None:
        _check_prov(prov)
    vals = dict(part_id=obj.name, item=item, part_no=part_no, fiche=fiche, ref=ref, qty=qty,
                group=group, slot=slot, explode=list(explode) if explode is not None else None,
                explode_delay=explode_delay, rig_parent=rig_parent, side=side, lod=lod,
                modelled=modelled, params=params, instances=instances, prov=prov)
    for k, v in vals.items():
        if v is not None:
            obj[_KEYS[k]] = _to_idprop(str(v) if k == "ref" else v)
    for k, v in extra.items():
        if v is not None:
            obj[k] = _to_idprop(v)
    return obj


def get_tag(obj):
    """Custom properties as plain python (what the exporter will write to extras)."""
    out = {}
    for k in obj.keys():
        if k.startswith("_"):
            continue
        v = obj[k]
        out[k] = v.to_dict() if hasattr(v, "to_dict") else (list(v) if hasattr(v, "__len__") and not isinstance(v, str) else v)
    return out
