"""Load per-bike parameter tables (DATA-MODEL.md section 4.6).

Layout: tools/asset-pipeline/params/<bike>/<assembly>.json, each a flat object
    { "<canonical.key>": {"v": ..., "unit": "mm", "tag": "...", "src": {...}, "tol": ...}, ... }
Tolerated variations (the params agents write these concurrently):
  * records wrapped in {"params": {...}} or {"values": {...}}
  * "value" instead of "v", "source" instead of "src" (normalised to v / src)
  * a list of records carrying "key"
  * metadata keys starting with "_" or "$" are ignored
  * nested objects whose leaves are records ({"wheel": {"front": {"rim": {...record...}}}}) are flattened
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
PIPELINE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(PIPELINE))


def params_dir(bike):
    return os.path.join(PIPELINE, "params", bike)


def _is_record(o):
    return isinstance(o, dict) and ("v" in o or "value" in o) and not any(
        isinstance(x, dict) and ("v" in x or "value" in x) for x in o.values())


def _flatten(obj, prefix, out, origin):
    for k, val in obj.items():
        if k.startswith("_") or k.startswith("$"):
            continue
        key = f"{prefix}.{k}" if prefix else k
        if _is_record(val):
            out[key] = normalise(val, origin)
        elif isinstance(val, dict):
            _flatten(val, key, out, origin)


def normalise(val, origin=None):
    """value -> v, source -> src (both spellings occur in the params tables)."""
    rec = dict(val)
    if "v" not in rec:
        rec["v"] = rec.pop("value")
    if "src" not in rec and "source" in rec:
        rec["src"] = rec.pop("source")
    if origin:
        rec.setdefault("_file", origin)
    return rec


def load(bike, directory=None):
    """Return {canonical_key: record}. Missing directory -> {} (callers decide on fallbacks)."""
    d = directory or params_dir(bike)
    out = {}
    if not os.path.isdir(d):
        return out
    for fn in sorted(os.listdir(d)):
        if not fn.endswith(".json") or fn.startswith("keymap"):
            continue
        path = os.path.join(d, fn)
        try:
            with open(path) as f:
                data = json.load(f)
        except (OSError, json.JSONDecodeError) as e:
            out.setdefault("_errors", []).append(f"{fn}: {e}")
            continue
        if isinstance(data, dict):
            for wrap in ("params", "values", "parameters"):
                if isinstance(data.get(wrap), (dict, list)):
                    data = data[wrap]
                    break
        if isinstance(data, list):                 # [{"key": ..., "value": ...}, ...]
            data = {r["key"]: r for r in data if isinstance(r, dict) and "key" in r}
        if isinstance(data, dict):
            _flatten(data, "", out, os.path.relpath(path, REPO))
    return out


# canonical key -> aliases used by the five params tables (2026-12-16 snapshot)
ALIASES = {
    "chassis.axle.rear": ("chassis.axle.rear", "chassis.rear_axle", "wheel.rear.axle"),
    "chassis.axle.front": ("chassis.axle.front", "chassis.front_axle", "wheel.front.axle"),
    "chassis.contact.rear": ("chassis.contact.rear", "chassis.rear_contact", "wheel.rear.contact"),
    "chassis.contact.front": ("chassis.contact.front", "chassis.front_contact", "wheel.front.contact"),
}


def find_alias(params, canonical):
    return find(params, *ALIASES.get(canonical, (canonical,)))


def find(params, *keys):
    """First record found among candidate keys -> (key, record) or (None, None)."""
    for k in keys:
        if k in params:
            return k, params[k]
    return None, None
