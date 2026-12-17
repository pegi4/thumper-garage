"""ParamView: provenance-tracking access to a bike's parameter tables (DATA-MODEL.md section 4.6).

Generators never hold bare numbers: they ask a ParamView for a canonical key and get the value in
the unit they need, while the view records which keys (with tag / source / tol / verified) fed which
part.  The per-part provenance list goes into the GLB node extras (`prov`) and the build manifest.

    pv = ParamView.for_bike("dr650se")                 # params/dr650se/*.json (geom_*.json included)
    od = pv.mm("brake.front.disc.od")                 # 290.0 (float, mm) and records the use
    with pv.part("disc_front"):                       # every lookup inside is attributed to the part
        ...
    pv.prov("disc_front")                             # [{"key", "tag", "src", "tol"?, "verified"?, "v"}]

Rules enforced here (DATA-MODEL 4.6 / 7 rule 5):
  * every record needs a provenance tag from PROVENANCE_TAGS;
  * `estimated` needs `tol`;
  * records with `verified: false` may be read, but the use is flagged in the provenance list
    (`verified: false`) and reported by `unverified_uses()`, so the report lists them.
  * `derived()` registers a value computed in generator code from other keys: it must name its
    inputs and a formula; its provenance tag is `derived`, or `estimated` if any input is
    estimated (tol = the caller's propagated tol, mandatory then).
Pure python (no build123d / bpy), so the Blender side can use it too.
"""
from __future__ import annotations

import contextlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PIPELINE = os.path.dirname(os.path.dirname(HERE))
if PIPELINE not in sys.path:
    sys.path.insert(0, PIPELINE)

from common import params as PR                      # noqa: E402
from common.names import PROVENANCE_TAGS             # noqa: E402

UNIT_MM = {"mm": 1.0, "m": 1000.0, "cm": 10.0, "in": 25.4}
COUNT_UNITS = ("links", "count", "pcs", "teeth", "spokes")


class ParamError(KeyError):
    pass


def _src_text(rec):
    s = rec.get("src") or rec.get("source") or {}
    if isinstance(s, str):
        return s
    bits = [s.get("doc"), s.get("page") and f"p.{s.get('page')}", s.get("url"), s.get("note")]
    return " | ".join(str(b) for b in bits if b)[:400]


class ParamView:
    def __init__(self, records: dict, bike: str):
        self.P = {k: v for k, v in records.items() if not k.startswith("_")}
        self.bike = bike
        self.uses: dict[str, dict] = {}            # part -> {key: prov}
        self._part = None
        self.derived_recs: dict[str, dict] = {}
        bad = []
        for k, r in self.P.items():
            if r.get("tag") not in PROVENANCE_TAGS:
                bad.append(f"{k}: tag {r.get('tag')!r}")
            elif r["tag"] == "estimated" and r.get("tol") is None:
                bad.append(f"{k}: estimated without tol")
        self.hygiene_errors = bad

    # ------------------------------------------------------------------ construction
    @classmethod
    def for_bike(cls, bike: str, directory: str | None = None):
        return cls(PR.load(bike, directory), bike)

    # ------------------------------------------------------------------ attribution
    @contextlib.contextmanager
    def part(self, name: str):
        prev, self._part = self._part, name
        self.uses.setdefault(name, {})
        try:
            yield self
        finally:
            self._part = prev

    def _note(self, key, rec, value=None):
        p = {"key": key, "tag": rec["tag"], "src": _src_text(rec) or rec.get("formula", "")}
        if rec.get("tol") is not None:
            p["tol"] = rec["tol"]
        if rec.get("verified") is False:
            p["verified"] = False
        if rec.get("unit"):
            p["unit"] = rec["unit"]
        v = rec.get("v") if value is None else value
        if isinstance(v, (int, float, str)) or (isinstance(v, list) and len(v) <= 4):
            p["v"] = v
        if self._part is not None:
            self.uses[self._part][key] = p
        self.uses.setdefault("_all", {})[key] = p
        return p

    # ------------------------------------------------------------------ access
    def has(self, key):
        return key in self.P or key in self.derived_recs

    def rec(self, key):
        if key in self.derived_recs:
            r = self.derived_recs[key]
        elif key in self.P:
            r = self.P[key]
        else:
            raise ParamError(f"[{self.bike}] parameter {key!r} not in params tables")
        if r.get("tag") not in PROVENANCE_TAGS:
            raise ParamError(f"[{self.bike}] {key}: provenance tag {r.get('tag')!r} invalid")
        if r["tag"] == "estimated" and r.get("tol") is None:
            raise ParamError(f"[{self.bike}] {key}: estimated value without tol")
        return r

    def raw(self, key):
        r = self.rec(key)
        self._note(key, r)
        return r["v"]

    def mm(self, key, index=None):
        """Length in mm (scalar, or one component of a vector record with index)."""
        r = self.rec(key)
        u = r.get("unit", "mm")
        if u not in UNIT_MM:
            raise ParamError(f"{key}: unit {u!r} is not a length")
        v = r["v"]
        if isinstance(v, dict):
            raise ParamError(f"{key}: structured value, use field()")
        if isinstance(v, (list, tuple)):
            if index is None:
                out = [float(x) * UNIT_MM[u] for x in v]
                self._note(key, r)
                return out
            v = v[index]
        self._note(key, r)
        return float(v) * UNIT_MM[u]

    def tol_mm(self, key):
        r = self.rec(key)
        t = r.get("tol")
        if t is None:
            return None
        k = UNIT_MM.get(r.get("unit", "mm"), 1.0)
        return [float(x) * k for x in t] if isinstance(t, (list, tuple)) else float(t) * k

    def count(self, key):
        r = self.rec(key)
        if r.get("unit") not in COUNT_UNITS:
            raise ParamError(f"{key}: unit {r.get('unit')!r} is not a count")
        self._note(key, r)
        return int(round(float(r["v"])))

    def deg(self, key):
        r = self.rec(key)
        if r.get("unit") not in ("deg", "°"):
            raise ParamError(f"{key}: unit {r.get('unit')!r} is not degrees")
        self._note(key, r)
        return float(r["v"])

    def field(self, key, name):
        """Field of a structured record value ({"designation": "6003", "d": 17, ...})."""
        r = self.rec(key)
        v = r["v"]
        if not isinstance(v, dict) or name not in v:
            raise ParamError(f"{key}: no field {name!r}")
        self._note(key, r)
        return v[name]

    def text(self, key):
        r = self.rec(key)
        self._note(key, r)
        return str(r["v"])

    def first(self, *keys):
        for k in keys:
            if self.has(k):
                return k
        raise ParamError(f"[{self.bike}] none of {keys} in params tables")

    # ------------------------------------------------------------------ derived values
    def derived(self, key, value, inputs, formula, unit="mm", tol=None, note=None):
        """Register a value computed from other parameter keys. Tag = derived unless an input is
        estimated (then estimated, tol mandatory). Returns value."""
        tags = []
        for k in inputs:
            r = self.rec(k)
            tags.append(r["tag"])
            self._note(k, r)
        est = "estimated" in tags
        if est and tol is None:
            raise ParamError(f"{key}: derived from estimated inputs {inputs}: give a propagated tol")
        r = {"v": value, "unit": unit, "tag": "estimated" if est else "derived", "formula": formula,
             "inputs": list(inputs), "src": {"doc": "derived", "note": (note or formula)}}
        if tol is not None:
            r["tol"] = tol
        self.derived_recs[key] = r
        self._note(key, r, value)
        return value

    # ------------------------------------------------------------------ reporting
    def prov(self, part):
        return list(self.uses.get(part, {}).values())

    def unverified_uses(self):
        return sorted(k for k, p in self.uses.get("_all", {}).items() if p.get("verified") is False)

    def estimated_uses(self):
        return sorted(k for k, p in self.uses.get("_all", {}).items() if p["tag"] == "estimated")

    def dump_used(self):
        return {k: (self.derived_recs.get(k) or self.P.get(k)) for k in sorted(self.uses.get("_all", {}))}


def load_json(path):
    with open(path) as f:
        return json.load(f)
