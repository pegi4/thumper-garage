"""Standard-hardware table + generators (MODELING-PLAN stage 0.5).

Data:   std_parts.json (same directory). Units: mm. Every record carries ``tag`` (provenance) and ``src``
        (key into ``sources``, each with a URL and a ``check`` flag: fetched / snippet / recalled / oem / estimate).
        ``estimated`` and most ``derived`` records also carry ``tol`` (mm).

API (no CAD dependency):
    lookup(kind, size, variant=None)     -> dict  (merged record + source info); KeyError when absent
    parse_std_spec(name, part_no=None, maker=None) -> stdSpec dict (DATA-MODEL.md section 9 shape + extras) or
                                            None when the row is not a standard-hardware kind we model
    resolve(spec, maker=None)            -> {"status": "resolved"|"partial"|"unresolved", "kind", "variant",
                                             "dims", "missing", "notes"}
    classify_kind(name)                  -> (kind | None, variant | None, outOfScopeCategory | None)

Generators (need build123d, i.e. run with <repo>/.asset-venv/bin/python):
    make_bolt(spec), make_nut(spec), make_washer(spec), make_bearing(spec), make_o_ring(spec),
    make_collar(spec), make_circlip(spec), make(spec)   -> build123d Part, in **mm**, Z-up.
    Fasteners: bearing face of the head (or nut/washer bottom) on z = 0, head towards +Z, shank towards -Z.
    Bearings / rings: axis = Z, centred on z = 0. Threads are not modelled (shank = nominal d).
    The GLB export step converts to metres / Y-up (MODELING-PLAN section 2 export settings).

CLI:
    python -I std_parts.py check [--names] [--json OUT]   scan the five catalogues (src/data/catalog/<bike>.catalog.json
                                                if present, else research/<bike>/parts.json names) and report
                                                every stdSpec kind/size and whether it resolves
    python -I std_parts.py validate              provenance self-check of std_parts.json
    python -I std_parts.py demo OUT_DIR          build sample parts, export GLB, assert dims (needs build123d)
"""
from __future__ import annotations

import json
import math
import re
import sys
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
TABLE_PATH = HERE / "std_parts.json"
REPO = HERE.parents[3]  # tools/asset-pipeline/cad/lib -> repo root

BIKES = ("xr650r", "xr650l", "xt600", "dr650se", "nx650")
MAKER = {"xr650r": "Honda", "xr650l": "Honda", "nx650": "Honda", "xt600": "Yamaha", "dr650se": "Suzuki"}

NUM = r"(\d+(?:\.\d+)?)"


# =============================================================================================== table
@lru_cache(maxsize=1)
def load(path: str | None = None) -> dict:
    return json.loads(Path(path or TABLE_PATH).read_text())


def source(src_id: str) -> dict:
    return load()["sources"].get(src_id, {})


def canonical_kind(kind: str) -> str:
    t = load()
    k = (kind or "").strip().lower()
    if k in t["kinds"]:
        return k
    return t["kindAliases"].get(k, k)


def thread_key(d) -> str:
    d = float(d)
    return "M%d" % d if d == int(d) else "M%g" % d


def _fmt(v):
    return ("%g" % v) if isinstance(v, (int, float)) else str(v)


def _size_key(kind: str, size, variant: str | None):
    """Normalise ``size`` into the key used by the table of ``kind``/``variant``."""
    if isinstance(size, dict):
        spec = size
        if spec.get("designation"):
            return str(spec["designation"]).upper()
        if kind == "circlip":
            return _fmt(spec.get("d"))
        if kind == "pin" and variant == "cotter":
            return _fmt(_cotter_nominal(spec.get("d")))
        if spec.get("d") is not None:
            return thread_key(spec["d"])
        raise KeyError("no size in spec")
    s = str(size).strip().upper().replace("×", "X")
    s = re.sub(r"^JIS\s*(B\s*2401\s*)?", "", s).strip()
    m = re.match(r"^M?" + NUM + r"(?:X" + NUM + r")?$", s)
    if kind in ("circlip",) and m:
        return _fmt(float(m.group(1)))
    if kind == "pin" and variant == "cotter" and m:
        return _fmt(_cotter_nominal(float(m.group(1))))
    if kind in ("bearing-ball", "bearing-needle", "bearing-taper", "chain", "o-ring", "spark-plug"):
        return s
    if m:
        return thread_key(float(m.group(1)))
    return s


def _cotter_nominal(d):
    """Honda / Yamaha cotter-pin '3.0' -> ISO 1234 nominal 3.2; others snap to the nearest ISO nominal."""
    if d is None:
        return None
    noms = [1, 1.2, 1.6, 2, 2.5, 3.2, 4, 5, 6.3]
    return min(noms, key=lambda n: abs(n - float(d)))


def lookup(kind: str, size, variant: str | None = None) -> dict:
    """Return the table record for ``kind`` / ``size`` (str like 'M8', 'M10x1.25', '6204', 'P12', '520', or a
    stdSpec dict). ``variant`` selects a sub-table ('small-head', 'jp-small', 'castle', 'external', 'NK', ...).
    Default variants (kind.defaultVariant) are used when the base table has no entry. Raises KeyError."""
    t = load()
    kind = canonical_kind(kind)
    if kind not in t["kinds"]:
        raise KeyError(f"unknown kind {kind!r}")
    kd = t["kinds"][kind]
    tables = []
    if variant:
        if variant not in kd.get("variants", {}):
            raise KeyError(f"{kind}: unknown variant {variant!r}")
        tables.append((variant, kd["variants"][variant]["sizes"]))
    else:
        dv = kd.get("defaultVariant")
        if dv:
            tables.append((dv, kd["variants"][dv]["sizes"]))
        tables.append((None, kd["sizes"]))
        for vn, vd in kd.get("variants", {}).items():
            if vn != dv:
                tables.append((vn, vd["sizes"]))
    for vn, tab in tables:
        try:
            key = _size_key(kind, size, vn)
        except KeyError:
            continue
        key2 = key.replace("5205", "3205").replace("5204", "3204").replace("5203", "3203").replace("5206", "3206")
        for k in (key, key2, key.rstrip("A"), key2.rstrip("A")):
            if k in tab:
                r = dict(tab[k])
                r["kind"], r["key"], r["variant"] = kind, k, vn
                srcinfo = source(r.get("src", ""))
                r["sourceUrl"] = r.get("sourceUrl") or srcinfo.get("url")
                r["sourceCheck"] = srcinfo.get("check")
                if "tol" not in r:
                    r["tol"] = t["provenance"]["defaultTol"].get(r.get("tag"), None)
                return r
    raise KeyError(f"{kind}/{variant or '*'}: no record for {size!r}")


def jp_pitch(d) -> float | None:
    return load()["jpDefaultPitch"]["values"].get(thread_key(d))


# =========================================================================================== parsing
_FIXES = [(r"B0LT", "BOLT"), (r"UNI0N", "UNION"), (r"\bP1N\b", "PIN"), (r"C0TTER", "COTTER"), (r"FLNAGE", "FLANGE"),
          (r"CIRCRLIP", "CIRCLIP"), (r"\bCIR CLIP", "CIRCLIP"), (r"\bGLIP\b", "CLIP"), (r"SCREN\b", "SCREW"),
          (r"PINDOWEL", "PIN,DOWEL"), (r"CONTERSUNK", "COUNTERSUNK"), (r"\bPLANE\b", "PLAIN")]

# out-of-scope categories: real catalogue rows that are not "standard hardware with a size table"
_OUT = [
    ("tool", r"\b(TOOL|SPANNER|WRENCH|PLIERS|DRIVER|HANDLE,EYE|GRIP,SCREW|HOLDER,B2|BAG)\b"),
    ("consumable", r"\b(JET|BULB|FUSE|MANUAL|LOCK SET|NEEDLE,JET|JET,NEEDLE)\b"),
    ("wheel", r"\b(TIRE|TYRE|RIM|TUBE, (FRONT|REAR)|BAND, RIM)\b"),
    ("hose-clip", r"\b(CLAMP|CLIP|BAND|GROMMET|HOSE|TUBE|BULK|CABLE)\b"),
    ("spring", r"\bSPRING\b(?!.*WASHER)"),
    ("misc", r"\b(GASKET|PACKING|CUSHION|DAMPER|RUBBER|CAP\b|PLUG(?!, SPARK)|RIVET|NIPPLE|KEY\b|SHIM|BALL\b|ROLLER\b|SPROCKET|PLATE|DOWEL TUBE|JOINT)\b"),
]


def _norm(name: str) -> str:
    s = (name or "").upper().replace("×", "X")
    for a, b in _FIXES:
        s = re.sub(a, b, s)
    if s.startswith("COLLAR"):
        s = re.sub(r"(\d),(\d)X", r"\1.\2X", s)        # "COLLAR,6,3X13.5" (but "BOLT.STUD 2,8X25" = stud type 2, 8x25)
    s = re.sub(r"\s+", " ", s)
    return s.strip()


def classify_kind(name: str):
    """Return (kind, variant, outOfScopeCategory). kind None + category -> a row we deliberately do not table."""
    s = _norm(name)
    if re.search(r"SPARK PLUG|PLUG, SPARK|PLUG,SPARK", s):
        return "spark-plug", None, None
    if re.match(r"^CHAIN\b", s) and (re.search(r"DRIVE|\b5[23]0|\b525|\b520", s) or s.strip() == "CHAIN"):
        return "chain", None, None
    if re.search(r"OIL SEAL|SEAL,OIL|SEAL, OIL|OIL,SEAL", s):
        return "oil-seal", None, None
    if re.search(r"DUST SEAL", s):
        return "oil-seal", "dust-seal", None
    if re.search(r"\bO[- ]?RING\b", s):
        return "o-ring", None, None
    if re.search(r"BEARING|\bBRG\b|B/BRG|NEEDLE BRG", s):
        if re.search(r"TAPER|R/BRG TAP|HEAD PIPE", s):
            return "bearing-taper", None, None
        if re.search(r"NEEDLE|NDL|\(K\b|CYLINDRICAL|CYL-CAL|ROLLER", s):
            return "bearing-needle", None, None
        return "bearing-ball", None, None
    if re.search(r"CIRCLIP|SNAP RING|\bC RING|CLIP, PISTON PIN|CLIP,PISTON PIN|STOPPER RING", s):
        var = "internal" if re.search(r"\bIN\b|INTERNAL|,IN,", s) else "external"
        return "circlip", var, None
    if re.search(r"PIN.{0,3}(COTTER|SPLIT)|COTTER|SPLIT PIN|PIN SPLIT", s):
        return "pin", "cotter", None
    if re.search(r"DOWEL|PIN A\b|PIN, A\b|PIN A,", s):
        return "pin", "dowel", None
    if re.match(r"^PIN\b", s) and not re.search(r"PILLION|STEP|JOINT", s):
        return "pin", None, None
    if re.search(r"^NUT|NUT-WASHER|HEX\.?NUT|NUT\b", s) and not re.search(r"^(BOLT|SCREW)", s):
        if re.search(r"\bU\b|\bU\.|,U,|,U\.", s):
            return "nut-u", ("flange" if re.search(r"FLANGE|FLANG", s) else None), None
        if re.search(r"CASTLE", s):
            return "nut", "castle", None
        if re.search(r"CAP|CROWN", s):
            return "nut", "cap", None
        if re.search(r"FLANGE|FLANG|NUT-WASHER", s):
            return "nut-flange", None, None
        return "nut", None, None
    if re.match(r"^WASHER,\s*SCREW", s):
        return "screw", "screw-washer", None
    if re.search(r"WASHER|\bWASH\b|\bWASH\.|SPG-WASHER|SPG,WASHER", s) and not re.search(r"^(BOLT|SCREW)|BOLT[- ,]?WASH", s):
        if re.search(r"SPRING|SPG", s) and not re.search(r"CONICAL", s):
            return "washer", "spring", None
        return "washer", None, None
    if re.search(r"^(BOLT|SET BOLT|OIL BOLT)|BOLT[- ,.]", s) or s.startswith("BOLT"):
        if re.search(r"STUD", s):
            return "bolt-stud", None, None
        if re.search(r"SOCKET|\bSOC\b|SOC\.|HEXAGON SOCKET|RECESSED", s):
            return "bolt-socket", ("flange-socket" if re.search(r"FLANGE|FLG|FLANG", s) else None), None
        if re.search(r"FLANGE|FLANG|FLG|WASHER BASED|WITH WASHER|BOLT[- ]?WASH|BOLT, WASHER|BOLT WASHER|BOLT,WASHER", s):
            if re.search(r"\bSH\b|,SH,|SH 6", s):
                return "bolt-flange", "small-head", None
            if re.search(r"NSHF", s):          # Honda NSHF: read as "new small head flange" - abbreviation unverified
                return "bolt-flange", "small-head", None
            return "bolt-flange", None, None
        if re.search(r"HEX", s):
            return "bolt-hex", None, None
        return "bolt-flange", None, None          # plain "BOLT (8X20)" (Suzuki/Yamaha std bolts are flanged): assumed
    if re.search(r"^SCREW|SCREW[- ,]", s):
        if re.search(r"FLAT|COUNTERSUNK", s):
            return "screw", "countersunk", None
        if re.search(r"OVAL", s):
            return "screw", "oval", None
        if re.search(r"WASHER|WASH", s):
            return "screw", "screw-washer", None
        return "screw", None, None
    if re.search(r"COLLAR|SPACER|\bBUSH\b|DISTANCE", s):
        return "collar", None, None
    for cat, rx in _OUT:
        if re.search(rx, s):
            return None, None, cat
    return None, None, "other"


_SPECIAL = re.compile(r"SPECIAL|SETTING|PIVOT|STEM|TAPPET|FIXING|DRAIN|SEALING|UNION|OIL BOLT|CUSHION|DISK|DISC|"
                      r"FENDER|LEVER|SIDE STAND|HELMET|SPRKT|MASTER|FORK|ADJ|NSHF|BLIND|LOCK|STEERING|STRG|SUB ROCKER|"
                      r"DRUM|BRAKE|KICK|RADIATOR|SPLINE|THRUST|WAVE|OIL BOLT|B.SETTING|CHAIN SLIP", re.I)


def _dims(s: str):
    """All 'AxB[xC]' groups in a normalised name."""
    out = []
    for m in re.finditer(NUM + r"\s*X\s*" + NUM + r"(?:\s*X\s*" + NUM + r")?", s):
        out.append([float(g) for g in m.groups() if g is not None])
    return out


def _single(s: str):
    m = re.search(r"\(M" + NUM + r"\)", s) or re.search(r"\bM" + NUM + r"\b", s)
    if m:
        return float(m.group(1))
    m = re.search(r"(?<![\d.])" + NUM + r"\s*(?:MM|M/M|M)\b", s)
    if m:
        return float(m.group(1))
    m = re.search(r"[ ,]" + NUM + r"\s*$", s)
    if m:
        return float(m.group(1))
    return None


_BALL_RX = re.compile(r"\b(16\d{3}|6[0-3]\d{2}|69\d{2}|6[23]/\d{2}|[35]2\d{2})(?=[A-Z\-( ]|$)")
_NEEDLE_RX = re.compile(r"\b(HK\d{4}|NK\d+/\d+|K\d+X\d+X\d+)")
_TAPER_RX = re.compile(r"\b(3[02]\d{3})\b")


def _part_no_decode(part_no: str | None, maker: str | None, kind: str | None, variant: str | None):
    """Size from OEM standard-part numbers (Honda 96001-06032 = 6x32 flange bolt, Yamaha 95801-06020, Suzuki 09103-08xxx).
    Returns dict of fields (tag derived). Only patterns with visible evidence in the five catalogues are decoded."""
    if not part_no:
        return {}
    pn = part_no.upper().strip()
    m = re.match(r"^(\d{5})-([0-9A-Z]{5})", pn)
    if not m:
        return {}
    pre, g = m.group(1), m.group(2)
    dd = int(g[:2]) if g[:2].isdigit() else None
    lll = int(g[2:5]) if g[2:5].isdigit() else None
    out = {}
    if maker == "Honda":
        if pre in ("96001", "95701", "95801", "96300", "96400", "95700", "95800", "92101", "92102", "92900", "92901",
                   "96600", "96700") or pre.startswith(("9350", "9360", "9370", "9389", "9390", "9391")):
            if dd and lll:
                out = {"d": dd, "L": lll}
        elif pre in ("94050", "94001", "94002", "94021", "94101", "94102", "94103", "94109", "94111", "94510", "94511",
                     "94520", "94521", "94524"):
            if dd:
                out = {"d": dd}
        elif pre == "94201" and dd and lll:
            out = {"d": dd / 10.0, "L": lll}
        elif pre == "94301" and dd and g[2:4].isdigit():
            out = {"d": dd, "L": int(g[2:4])}
        elif pre == "94305" and dd and lll:
            out = {"d": dd / 10.0, "L": lll}
        elif pre in ("96100", "96140", "96150") and g[0] == "6" and g[:4].isdigit():
            out = {"designation": g[:4]}
        elif pre == "98069" and re.match(r"5[789]9[12]6", g):
            h = int(g[1])
            out = {"designation": ("DPR%dEA-9" % h) if g[3] == "1" else ("X%dEPR-U9" % {7: 22, 8: 24, 9: 27}[h])}
    elif maker == "Yamaha":
        if (pre.startswith(("958", "950", "913", "970", "973", "985", "989", "925", "927", "9780")) or pre == "99510") and dd and lll:
            out = {"d": dd, "L": lll}
        elif pre == "91401" and dd and lll:
            out = {"d": dd / 10.0, "L": lll}
        elif pre in ("92901", "92902", "92906", "92990") and dd:
            out = {"d": dd}
            if g[2:5] == "100":
                out["variant"] = "spring"
        elif pre == "93306" and g[:3].isdigit():
            out = {"designation": "6" + g[:3]}
        elif pre == "93316" and g[:3].isdigit():
            out = {"designation": "16" + g[:3]}
        elif pre.startswith(("901", "9017", "953", "956", "957", "902", "931", "934", "990")) and dd:
            out = {"d": dd}
    elif maker == "Suzuki":
        if pre.startswith("09") and dd:
            out = {"d": dd}
    if out:
        out["decodedFrom"] = f"{maker} std part no. {pre}-{g} (pattern; tag derived)"
    return out


def parse_std_spec(name: str, part_no: str | None = None, maker: str | None = None) -> dict | None:
    """Parse a catalogue row into a stdSpec. Returns None when the row is out of scope (see classify_kind)."""
    kind, variant, _cat = classify_kind(name)
    if kind is None:
        return None
    s = _norm(name)
    s = re.sub(r"\(\d{3}-\d{5}-\d{2}\)", "", s)                     # Yamaha cross-reference part numbers
    if maker == "Yamaha":                                             # Yamaha 3-char model codes: (4X7) (5Y1) (23X) (583 OIL DRAIN)
        s = re.sub(r"\(\s*[0-9A-Z]{3}(?:\s[^)]*)?\)", "", s)
        s = re.sub(r"\s\d{10,12}(\s\(\w+\))?$", "", s)                 # old 12-digit Yamaha refs: "WASHER PLATE 102181380000"
        s = re.sub(r"\s(?=[0-9A-Z]{3}$)(?=\S*\d)(?=\S*[A-Z])\S{3}$", "", s)  # bare trailing code: "... HEXAGON 1L9"
    spec = {"kind": kind}
    if variant:
        spec["variant"] = variant
    dims = _dims(s)
    one = _single(s)

    if kind == "spark-plug":
        m = re.search(r"\(([A-Z]{1,4}\d{1,2}[A-Z]{0,4}(?:-[A-Z0-9]+)?)\)", s)
        if m and m.group(1) not in ("NGK", "ND"):
            spec["designation"] = m.group(1)
    elif kind == "chain":
        m = re.search(r"(?<!\d)(5[23][05]|4[12]8)(?!\d)", s)
        if m:
            spec["designation"] = m.group(1)
        m2 = re.search(r"X\s*(\d{2,3})\s*L", s)
        if m2:
            spec["links"] = int(m2.group(1))
    elif kind.startswith("bearing"):
        m = _NEEDLE_RX.search(s) if kind == "bearing-needle" else None
        mb = _BALL_RX.search(s)
        mt = _TAPER_RX.search(s) if kind == "bearing-taper" else None
        if m:
            spec["designation"] = m.group(1)
        elif mt:
            spec["designation"] = mt.group(1)
        elif mb and kind == "bearing-ball":
            spec["designation"] = mb.group(1)
        if dims and len(dims[0]) == 3:
            spec["d"], spec["D"], spec["B"] = dims[0]
            if kind == "bearing-ball" and "designation" not in spec:
                d, D, B = dims[0]
                if (D - d) <= 10 and B >= (D - d) * 0.9:   # thin section, wide -> needle roller
                    spec["kind"] = "bearing-needle"
        elif one and "designation" not in spec:
            spec["d"] = one
        if re.search(r"\b(ZZ|2RS|RS|LU|LLU|U)\b|\d(ZZ|2RS|RS|LU|U)\b|\(U\)", s):
            spec["sealed"] = True
    elif kind == "o-ring":
        m = re.search(r"D:\s*" + NUM + r".*?ID:\s*" + NUM, s)
        mp = re.search(r"\b([PG]\d{1,3}A?)\b", s)
        if m:
            spec["d"], spec["B"] = float(m.group(2)), float(m.group(1))
        elif dims:
            a, b = dims[0][:2]
            if a < b and b > 4:       # "1.5X9.5" written CSxID
                a, b = b, a
            spec["d"], spec["B"] = a, b
        elif mp:
            spec["designation"] = mp.group(1)
        elif one:
            spec["d"] = one
    elif kind == "oil-seal":
        m = re.search(r"SD " + NUM + r"-" + NUM + r"-" + NUM, s)
        if m:
            spec["d"], spec["D"], spec["B"] = (float(x) for x in m.groups())
        elif dims:
            v = dims[0]
            spec["d"] = v[0]
            if len(v) > 1:
                spec["D"] = v[1]
            if len(v) > 2:
                spec["B"] = v[2]
        elif one:
            spec["d"] = one
    elif kind == "circlip":
        if dims:
            spec["d"] = dims[0][0]
        elif one:
            spec["d"] = one
        m = re.search(r"\((?:ID|OD):\s*" + NUM + r"\)", s)
        if m:
            spec["d"] = float(m.group(1))
    elif kind == "pin":
        if dims and len(dims[0]) == 3:                 # hollow dowel "PIN (6.2X8X11)" = ID x OD x L
            spec["bore"], spec["d"], spec["L"] = dims[0]
        elif dims:
            spec["d"] = dims[0][0]
            if len(dims[0]) > 1:
                spec["L"] = dims[0][1]
        elif one:
            spec["d"] = one
        if variant == "cotter" and spec.get("d") and spec["d"] >= 10:      # "PIN,C0TTER 30X45" = 3.0 x 45
            spec["d"] = spec["d"] / 10.0
    elif kind == "washer":
        if dims:
            v = dims[0]
            spec["d"] = v[0]
            if len(v) > 1:
                spec["D"] = v[1]
            if len(v) > 2:
                spec["B"] = v[2]
            if len(v) == 2 and v[1] < v[0]:      # "WASHER 6.5X5.5"? keep raw
                spec["D"], spec["B"] = None, v[1]
        elif one:
            spec["d"] = one
        if re.search(r"THRUST|LOCK|SPLINE|SEAL|DRAIN|PLATE|WAVE|SPECIAL|CONICAL|BRAKE|DRUM|KICK|RADIATOR|OIL BOLT|SUB ROCKER", s):
            spec["style"] = "special"
        if re.search(r"SEALING|SEAL\.|DRAIN|OIL BOLT", s):
            spec["style"] = "sealing"
    elif kind == "collar":
        if dims:
            v = dims[0]
            if len(v) == 3:
                spec["d"], spec["D"], spec["L"] = v
            else:
                spec["d"], spec["L"] = v[0], v[1]
        elif one:
            spec["d"] = one
    else:  # bolts, screws, nuts
        m = re.search(r"\(L:\s*" + NUM + r"\)", s)
        if dims:
            spec["d"] = dims[0][0]
            if kind not in ("nut", "nut-flange", "nut-u") and len(dims[0]) > 1:
                spec["L"] = dims[0][1]
        elif one:
            spec["d"] = one
        if m:
            spec["L"] = float(m.group(1))
        if kind == "nut" and spec.get("d") and spec["d"] > 30:
            spec.pop("d")
        mp = re.search(r"\b" + NUM + r"X1\.25\b|X(1\.25|1\.5|1\.0)\b", s)
        if mp and len(dims) and len(dims[0]) == 3 and dims[0][1] in (1.0, 1.25, 1.5):
            spec["pitch"], spec["L"] = dims[0][1], dims[0][2]
    if _SPECIAL.search(s):
        spec["special"] = True
    if "NSHF" in s:
        spec["variantNote"] = "NSHF mapped to small-head (8 mm AF on M6): abbreviation not verified in an OEM source"

    # OEM part-number fallback for whatever the name did not give
    dec = _part_no_decode(part_no, maker, spec["kind"], variant)
    if dec:
        used = False
        for k in ("d", "L", "designation"):
            if dec.get(k) is not None and spec.get(k) is None:
                spec[k] = dec[k]
                used = True
        if dec.get("variant") and not spec.get("variant"):
            spec["variant"] = dec["variant"]
        if used:
            spec["decodedFrom"] = dec["decodedFrom"]
    if spec["kind"] in ("bolt-flange", "bolt-hex", "bolt-socket", "bolt-stud", "screw", "nut", "nut-flange", "nut-u") \
            and spec.get("d") and "pitch" not in spec:
        p = jp_pitch(spec["d"])
        if p:
            spec["pitch"] = p
            spec["pitchTag"] = "derived"
    spec["src"] = {"tag": "derived", "note": "parsed from the OEM catalogue name" + (" + part number" if spec.get("decodedFrom") else "")}
    return spec


# ========================================================================================= resolving
def _status(missing):
    return "resolved" if not missing else "partial"


def resolve(spec: dict, maker: str | None = None) -> dict:
    """Decide whether a stdSpec can be generated from the table + its own dims."""
    t = load()
    kind = canonical_kind(spec.get("kind", ""))
    variant = spec.get("variant")
    out = {"kind": kind, "variant": variant, "status": "unresolved", "dims": {}, "missing": [], "notes": []}
    if kind not in t["kinds"]:
        out["notes"].append("kind has no table (out of scope for std_parts)")
        return out
    d, L, D, B, des = spec.get("d"), spec.get("L"), spec.get("D"), spec.get("B"), spec.get("designation")

    def try_lookup(size, var=None):
        try:
            return lookup(kind, size, var)
        except KeyError:
            return None

    if kind in ("bolt-flange", "bolt-hex", "bolt-socket", "bolt-stud", "screw"):
        if d is None:
            out["missing"] = ["d", "L"]
            return out
        var = variant if variant in t["kinds"][kind].get("variants", {}) else None
        r = try_lookup(d, var) or try_lookup(d)
        if r is None and kind == "bolt-flange":
            r = _interp_flange(d)
        if r is None and kind == "screw":
            r = _scale_screw(d, var)
        if r is None:
            out["missing"] = ["table:" + thread_key(d)]
            out["status"] = "partial"
            return out
        out["dims"] = dict(r, L=L, pitch=spec.get("pitch"))
        out["missing"] = [] if L else ["L"]
        out["status"] = _status(out["missing"])
        return out
    if kind in ("nut", "nut-flange", "nut-u"):
        if d is None:
            out["missing"] = ["d"]
            return out
        r = try_lookup(d, variant) if variant else None
        r = r or try_lookup(d) or _interp(kind, None, d, ("s", "m"), key="d", round_s=True)
        if r is None:
            out["missing"] = ["table:" + thread_key(d)]
            out["status"] = "partial"
            return out
        out["dims"] = dict(r, pitch=spec.get("pitch"))
        out["status"] = "resolved"
        return out
    if kind == "washer":
        if d is not None and D and B:
            out["dims"] = {"d1": d, "d2": D, "h": B, "tag": "derived", "src": "catalogue name"}
            out["status"] = "resolved"
            return out
        if d is not None and spec.get("style") not in ("special", "sealing"):
            r = try_lookup(d, variant) if variant else try_lookup(d, None)
            if r is None and d != int(d):   # 6.5 -> clearance size of M6
                r = try_lookup(round(d - 0.4), variant) if variant else try_lookup(round(d - 0.4))
            if r:
                if D:
                    r = dict(r, d2=D)
                out["dims"] = r
                out["status"] = "resolved"
                return out
        if d is not None:
            out["dims"] = {"d1": d, "d2": D}
            out["missing"] = [k for k, v in (("d2", D), ("h", B)) if not v]
            out["status"] = "partial"
            return out
        out["missing"] = ["d1", "d2", "h"]
        return out
    if kind == "collar":
        if d and D and L:
            out["dims"] = {"d": d, "D": D, "L": L, "tag": "derived", "src": "catalogue name"}
            out["status"] = "resolved"
        elif d:
            out["dims"] = {"d?": d, "L": L}
            out["missing"] = ["D"] if L else ["D", "L"]
            out["status"] = "partial"
        else:
            out["missing"] = ["d", "D", "L"]
        return out
    if kind == "pin":
        if variant == "cotter":
            if d is None:
                out["missing"] = ["d", "L"]
                return out
            r = lookup("pin", d, "cotter")
            out["dims"] = dict(r, L=L)
            out["missing"] = [] if L else ["L"]
            out["status"] = _status(out["missing"])
            if abs(r["nominal"] - float(d)) > 0.05:
                out["notes"].append(f"nominal {d} -> ISO 1234 {r['nominal']}")
            return out
        if d and L:
            out["dims"] = {"d": d, "L": L, "tag": "derived", "src": "catalogue name"}
            out["status"] = "resolved"
        elif d:
            out["dims"] = {"d": d}
            out["missing"] = ["L"]
            out["status"] = "partial"
        else:
            out["missing"] = ["d", "L"]
        return out
    if kind == "circlip":
        if d is None:
            out["missing"] = ["d1"]
            return out
        var = variant or "external"
        r = try_lookup(d, var) or _interp("circlip", var, d, ("s", "d3", "a", "b", "d5", "d2", "m"), key="d1")
        if r is None:
            out["dims"] = {"d1": d}
            out["missing"] = [f"table:{var} {d}"]
            out["status"] = "partial"
            return out
        out["dims"] = r
        out["status"] = "resolved"
        if not variant:
            out["notes"].append("external assumed")
        return out
    if kind == "o-ring":
        if des:
            r = try_lookup(des)
            if r:
                out["dims"], out["status"] = r, "resolved"
                return out
        if d and B:
            out["dims"] = {"id": d, "cs": B, "tag": "derived", "src": "catalogue name"}
            out["status"] = "resolved"
            for code, rec in t["kinds"]["o-ring"]["sizes"].items():
                if abs(rec["id"] - d) < 0.05 and abs(rec["cs"] - B) < 0.05:
                    out["notes"].append(f"= JIS B 2401 {code}")
                    break
            return out
        out["dims"] = {"id": d} if d else {}
        out["missing"] = [k for k, v in (("id", d), ("cs", B)) if not v]
        out["status"] = "partial" if d else "unresolved"
        return out
    if kind == "oil-seal":
        if d and D and B:
            out["dims"] = {"d": d, "D": D, "B": B, "tag": "derived", "src": "catalogue name",
                           "profile": t["kinds"]["oil-seal"]["profile"]}
            out["status"] = "resolved"
        else:
            out["dims"] = {k: v for k, v in (("d", d), ("D", D), ("B", B)) if v}
            out["missing"] = [k for k, v in (("d", d), ("D", D), ("B", B)) if not v]
            out["status"] = "partial" if d else "unresolved"
        return out
    if kind in ("bearing-ball", "bearing-needle", "bearing-taper"):
        if des:
            r = None
            base = re.sub(r"(ZZ|2RS|RS|LLU|LU|U|C3|-.*|\(.*)$", "", des)
            for k2 in (des, base):
                for var in ([None] + list(t["kinds"][kind].get("variants", {}).keys())):
                    try:
                        r = lookup(kind, k2, var)
                        break
                    except KeyError:
                        r = None
                if r:
                    break
            if r is None and kind == "bearing-needle":
                mh = re.match(r"HK(\d{2})(\d{2})", base)
                if mh:
                    r = None
            if r:
                out["dims"] = dict(r, sealed=spec.get("sealed", False))
                out["status"] = "resolved"
                if d and D and B and (abs(r["d"] - d) > 0.01 or abs(r["D"] - D) > 0.01 or abs(r["B"] - B) > 0.01):
                    out["notes"].append(f"name dims {d}x{D}x{B} differ from {des} table")
                return out
        if d and D and B:
            out["dims"] = {"d": d, "D": D, "B": B, "tag": "derived", "src": "catalogue name", "sealed": spec.get("sealed", False)}
            out["status"] = "resolved"
            for code, rec in t["kinds"]["bearing-ball"]["sizes"].items():
                if (rec["d"], rec["D"], rec["B"]) == (d, D, B):
                    out["notes"].append(f"= {code}")
                    break
            return out
        out["dims"] = {"d": d} if d else {}
        out["missing"] = [k for k, v in (("d", d), ("D", D), ("B", B)) if not v] if not des else [f"table:{des}"]
        out["status"] = "partial" if (d or des) else "unresolved"
        return out
    if kind == "chain":
        if des:
            try:
                out["dims"], out["status"] = lookup("chain", des), "resolved"
            except KeyError:
                out["missing"] = [f"table:{des}"]
                out["status"] = "partial"
        else:
            out["missing"] = ["designation"]
        return out
    if kind == "spark-plug":
        if des:
            r = decode_plug(des)
            if r:
                out["dims"], out["status"] = r, "resolved"
                return out
            out["missing"] = [f"decode:{des}"]
            out["status"] = "partial"
            return out
        out["missing"] = ["designation"]
        return out
    out["notes"].append("no resolver for kind")
    return out


def _interp(kind, variant, d, fields, key="d", round_s=False):
    """Non-standard size between two tabled sizes (Suzuki 23 mm circlip, Yamaha M25 / Honda M17 special nuts):
    linear interpolation, tagged estimated with tol 1.0 mm (0.3 mm for circlips)."""
    d = float(d)
    kd = load()["kinds"][kind]
    tab = kd["variants"][variant]["sizes"] if variant else kd["sizes"]
    pts = sorted((v[key], v) for v in tab.values() if isinstance(v.get(key), (int, float)))
    lo = max((p for p in pts if p[0] < d), default=None, key=lambda p: p[0])
    hi = min((p for p in pts if p[0] > d), default=None, key=lambda p: p[0])
    if not lo or not hi or (hi[0] - lo[0]) > 10:
        return None
    f = (d - lo[0]) / (hi[0] - lo[0])
    r = {k: round(lo[1][k] + f * (hi[1][k] - lo[1][k]), 2) for k in fields}
    if round_s and "s" in r:
        r["s"] = float(round(r["s"]))
    r.update({key: d, "kind": kind, "key": _fmt(d), "variant": variant, "tag": "estimated",
              "tol": 0.3 if kind == "circlip" else 1.0, "src": lo[1].get("src"),
              "formula": f"linear interpolation between {_fmt(lo[0])} and {_fmt(hi[0])} (non-standard size)"})
    return r


def _interp_flange(d):
    """Flange bolt sizes missing from JIS B 1189 (Honda 9 mm cylinder bolts). Estimated by interpolation."""
    d = float(d)
    tab = load()["kinds"]["bolt-flange"]["sizes"]
    keys = sorted(((v["d"], v) for v in tab.values()), key=lambda x: x[0])
    lo = max((x for x in keys if x[0] < d), default=None, key=lambda x: x[0])
    hi = min((x for x in keys if x[0] > d), default=None, key=lambda x: x[0])
    if not lo or not hi:
        return None
    f = (d - lo[0]) / (hi[0] - lo[0])
    r = {k: round(lo[1][k] + f * (hi[1][k] - lo[1][k]), 2) for k in ("s", "dc", "k", "c", "e")}
    r["s"] = round(r["s"])
    r.update(d=d, kind="bolt-flange", key=thread_key(d), variant=None, tag="estimated", tol=1.5,
             src="jis_b1189_1977", formula=f"linear interpolation between {thread_key(lo[0])} and {thread_key(hi[0])}; s rounded to a wrench size")
    return r


def _scale_screw(d, variant=None):
    """Miniature / odd screw sizes (Honda carburettor M1.5, M2, M3.5) not in the table: scale the nearest
    tabled head geometrically by d. Tagged derived with tol 0.3 mm (sub-3 mm heads)."""
    d = float(d)
    kd = load()["kinds"]["screw"]
    tab = kd["variants"][variant]["sizes"] if variant else kd["sizes"]
    near = min(tab.values(), key=lambda v: abs(v["d"] - d))
    f = d / near["d"]
    r = {k: (round(v * f, 2) if isinstance(v, (int, float)) and k not in ("tol",) else v) for k, v in near.items()}
    r.update(d=d, kind="screw", key=thread_key(d), variant=variant, tag="derived", tol=0.3,
             formula=f"head scaled from {thread_key(near['d'])} by d ratio {f:.3f}")
    return r


def decode_plug(code: str, _pair: bool = True) -> dict | None:
    t = load()["kinds"]["spark-plug"]["decode"]
    c = code.upper().strip()
    if _pair:
        r = decode_plug(c, _pair=False)
        if r:
            return r
        eq = load()["kinds"]["spark-plug"].get("oemEquivalents", {})
        pairs = dict(eq.get("pairs", {}))
        pairs.update({v: k for k, v in eq.get("pairs", {}).items()})
        if c in pairs:
            r = decode_plug(pairs[c], _pair=False)
            if r:
                r.update(designation=code, equivalentOf=pairs[c],
                         gap=(int(re.search(r"(\d+)$", c).group(1)) / 10.0 if re.search(r"-U?(\d+)$", c) else r["gap"]))
                return r
        return None
    gap = None
    mg = re.search(r"-(\d{1,2})$", c) or re.search(r"-U(\d{1,2})$", c)
    if mg:
        gap = int(mg.group(1)) / 10.0
    for maker in ("denso", "ngk"):
        tab = t[maker]
        for pre in sorted(tab["prefixes"], key=len, reverse=True):
            if maker == "denso" and not re.match(r"^[UXKWQ]\d{2}", c):
                continue
            if maker == "ngk" and re.match(r"^[UXKWQ]\d{2}", c):
                continue
            if c.startswith(pre):
                thread, hexs = tab["prefixes"][pre]
                rest = c[len(pre):]
                mr = re.match(r"^[A-Z]*?(\d{1,2})([A-Z]?)", rest)
                reach_letter = mr.group(2) if mr else ""
                reach = tab["reach"].get(reach_letter)
                if reach is None:
                    return None
                return {"designation": code, "maker": maker.upper(), "thread": thread,
                        "pitch": t["ngk"]["pitch"].get(str(thread)), "reach": reach, "hex": hexs, "gap": gap,
                        "tag": tab["tag"], "src": tab["src"], "sourceUrl": source(tab["src"]).get("url"),
                        "tol": 0.5 if tab["tag"] == "derived" else None,
                        "envelope": load()["kinds"]["spark-plug"]["envelope"]}
    return None


# ========================================================================================= geometry
def _bd():
    import build123d as bd  # noqa: deferred: lookup/parse work without CAD libs
    return bd


def _hex_prism(s, h, z0=0.0, chamfer_top=True, chamfer_bottom=False):
    """Hexagon across-flats s, height h from z0, 30 deg chamfers (radius 0.95 s/2 at the chamfered face)."""
    bd = _bd()
    prism = bd.Pos(0, 0, z0) * bd.extrude(bd.RegularPolygon(s / 2.0, 6, major_radius=False), amount=h)
    if not (chamfer_top or chamfer_bottom):
        return prism
    e = s / math.cos(math.radians(30))
    rb = e / 2.0 + 0.5
    r0 = 0.95 * s / 2.0
    dz = (rb - r0) * math.tan(math.radians(30))
    zt, zb = z0 + h, z0
    pts = [(0, 0, zb)]
    pts += [(r0, 0, zb), (rb, 0, zb + dz)] if chamfer_bottom else [(rb, 0, zb)]
    pts += [(rb, 0, zt - dz), (r0, 0, zt)] if chamfer_top else [(rb, 0, zt)]
    pts += [(0, 0, zt)]
    prof = bd.make_face(bd.Polyline(*pts, close=True))
    cutter = bd.revolve(prof, bd.Axis.Z)
    return prism & cutter


def _cyl(r, h, z0=0.0):
    bd = _bd()
    return bd.Pos(0, 0, z0) * bd.Cylinder(r, h, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))


def _tube(ri, ro, h, z0=0.0):
    return _cyl(ro, h, z0) - _cyl(ri, h + 0.02, z0 - 0.01)


def _label(part, name):
    part.label = name
    return part


def _spec_dims(spec, kinds=None):
    r = resolve(spec)
    if kinds and r["kind"] not in kinds:
        raise ValueError(f"spec kind {r['kind']} not in {kinds}")
    if r["status"] != "resolved":
        raise ValueError(f"cannot build {spec}: {r['status']} missing={r['missing']}")
    return r


def mesh_name(spec: dict) -> str:
    """Instancing mesh id, e.g. std_bolt_flange_m8x20, std_bearing_6204, std_nut_flange_m10."""
    k = canonical_kind(spec["kind"]).replace("-", "_")
    v = ("_" + spec["variant"].replace("-", "_")) if spec.get("variant") else ""
    if spec.get("designation"):
        size = re.sub(r"[^a-z0-9]+", "_", str(spec["designation"]).lower()).strip("_")
    else:
        parts = [_fmt(spec.get(x)) for x in ("d", "D", "L", "B") if spec.get(x)]
        size = ("m" if k.startswith(("bolt", "screw", "nut")) else "") + "x".join(parts).replace(".", "p")
    return f"std_{k}{v}_{size}".lower()


def make_bolt(spec: dict):
    """Hex flange / hex / socket / stud bolt or screw. z=0 is the bearing face; shank to -L."""
    bd = _bd()
    r = _spec_dims(spec, ("bolt-flange", "bolt-hex", "bolt-socket", "bolt-stud", "screw"))
    g, kind = r["dims"], r["kind"]
    d, L = float(g["d"]), float(g["L"])
    p = float(g.get("pitch") or 1.0)
    shank = _cyl(d / 2.0, L, -L)
    ch = min(0.6 * p, 0.15 * d)
    shank = bd.chamfer(shank.edges().group_by(bd.Axis.Z)[0], ch)
    if kind == "bolt-stud":
        return _label(_cyl(d / 2.0, L, -L / 2.0), mesh_name(spec))
    if kind == "bolt-flange":
        c = float(g["c"])
        flange = _cyl(g["dc"] / 2.0, c)
        cone_h = max(0.1, 0.35 * (g["k"] - c))
        prof = bd.make_face(bd.Polyline((0, 0, c), (g["dc"] / 2.0, 0, c), (g["s"] / 2.0, 0, c + cone_h), (0, 0, c + cone_h), close=True))
        head = flange + bd.revolve(prof, bd.Axis.Z) + _hex_prism(g["s"], g["k"] - c, c)
    elif kind == "bolt-hex":
        head = _hex_prism(g["s"], g["k"], 0.0)
    elif kind == "bolt-socket":
        head = _cyl(g["dk"] / 2.0, g["k"])
        if "dc" in g:
            head = head + _cyl(g["dc"] / 2.0, g["c"])
        sock = bd.Pos(0, 0, g["k"] - g["t"]) * bd.extrude(bd.RegularPolygon(g["s"] / 2.0, 6, major_radius=False), amount=g["t"] + 0.1)
        head = head - sock
        head = bd.fillet(head.edges().group_by(bd.Axis.Z)[-1].filter_by(bd.GeomType.CIRCLE).sort_by(bd.Edge.radius)[-1:],
                         min(0.08 * g["dk"], 0.4 * (g["dk"] - g["s"] * 1.155) / 2.0))
    else:  # screw
        var = r["variant"]
        if var in ("countersunk", "oval"):
            k = g["k"]
            prof = bd.make_face(bd.Polyline((0, 0, -k), (d / 2.0, 0, -k), (g["dk"] / 2.0, 0, 0), (0, 0, 0), close=True))
            head = bd.revolve(prof, bd.Axis.Z)
            if var == "oval":
                head = head + (bd.Pos(0, 0, 0) * bd.Cylinder(g["dk"] / 2.0, g.get("f", 0.5), align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)))
            shank = _cyl(d / 2.0, L - k, -L)
        else:
            head = _cyl(g["dk"] / 2.0, g["k"])
            head = bd.fillet(head.edges().group_by(bd.Axis.Z)[-1], 0.3 * g["k"])
            if var == "screw-washer":
                head = head + _cyl(g["dw"] / 2.0, g["hw"], -g["hw"])
                shank = _cyl(d / 2.0, L - g["hw"], -L)
        slot = bd.Pos(0, 0, (g["k"] if var not in ("countersunk", "oval") else 0) - 0.45 * g["k"]) * \
            bd.Box(0.6 * g["dk"], 0.12 * g["dk"], g["k"], align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
        head = head - slot - (bd.Rot(0, 0, 90) * slot)
    return _label(head + shank, mesh_name(spec))


def make_nut(spec: dict):
    """Hex / flange / U / castle / cap nut, bottom face on z = 0."""
    bd = _bd()
    r = _spec_dims(spec, ("nut", "nut-flange", "nut-u"))
    g, kind, var = r["dims"], r["kind"], r["variant"]
    d = float(g["d"])
    p = float(g.get("pitch") or 1.0)
    bore = d - 1.0825 * p            # thread minor diameter (threads not modelled)
    m = float(g["m"])
    if kind == "nut-flange" or (kind == "nut-u" and "dc" in g):
        c = float(g.get("c", 1.0))
        body = _cyl(g["dc"] / 2.0, c) + _hex_prism(g["s"], m - c, c, chamfer_top=True)
    else:
        body = _hex_prism(g["s"], m, 0.0, chamfer_top=True, chamfer_bottom=True)
    if var == "castle":
        crown_h = g["mTotal"] - m
        crown = _cyl(0.92 * g["s"] / 2.0, crown_h, m)
        for i in range(3):
            crown = crown - (bd.Pos(0, 0, g["mTotal"] - g["slotDepth"]) * bd.Rot(0, 0, 60 * i) *
                             bd.Box(g["s"] * 1.2, g["slotWidth"], g["slotDepth"] + 0.1, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)))
        body = body + crown
    if var == "cap":
        dome_r = 0.9 * g["s"] / 2.0
        dome = bd.Pos(0, 0, g["h"] - dome_r) * bd.Sphere(dome_r)
        body = body + (dome & _cyl(dome_r + 1, g["h"] - m, m)) + _cyl(dome_r, max(0.01, g["h"] - dome_r - m), m)
        body = body - _cyl(bore / 2.0, m * 0.95, -0.01)
    else:
        top = g.get("mTotal", m)
        body = body - _cyl(bore / 2.0, top + 0.2, -0.1)
    return _label(body, mesh_name(spec))


def make_washer(spec: dict):
    bd = _bd()
    r = _spec_dims(spec, ("washer",))
    g = r["dims"]
    w = _tube(g["d1"] / 2.0, g["d2"] / 2.0, g["h"])
    if r["variant"] == "spring" or spec.get("variant") == "spring":
        w = w - bd.Box(g["d2"], 0.4 * g["h"] + 0.3, g["h"] + 0.2, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.MIN)).moved(bd.Location((0, 0, -0.1)))
    return _label(w, mesh_name(spec))


def make_bearing(spec: dict, detail: bool = False):
    """Ball / needle / taper bearing envelope with rings and shield faces; ``detail`` adds the rolling elements."""
    bd = _bd()
    r = _spec_dims(spec, ("bearing-ball", "bearing-needle", "bearing-taper"))
    g, kind = r["dims"], r["kind"]
    d, D, B = float(g["d"]), float(g["D"]), float(g["B"])
    sec = (D - d) / 2.0
    z0 = -B / 2.0
    if kind == "bearing-needle":
        cup = 0.12 * sec if "drawn" in g.get("type", "") else 0.30 * sec
        body = _tube(D / 2.0 - cup, D / 2.0, B, z0)
        lip = 0.08 * B
        body = body + _tube(d / 2.0 + 0.25 * sec, D / 2.0, lip, z0) + _tube(d / 2.0 + 0.25 * sec, D / 2.0, lip, z0 + B - lip)
        if detail:
            nd = 0.5 * sec
            n = max(6, int(math.pi * (d + nd) / (nd * 1.15)))
            for i in range(n):
                a = 2 * math.pi * i / n
                body = body + bd.Pos((d / 2 + nd / 2) * math.cos(a), (d / 2 + nd / 2) * math.sin(a), z0 + lip) * \
                    bd.Cylinder(nd / 2.0, B - 2 * lip, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
        return _label(body, mesh_name(spec))
    ring = 0.32 * sec
    outer = _tube(D / 2.0 - ring, D / 2.0, B, z0)
    inner = _tube(d / 2.0, d / 2.0 + ring, B, z0)
    for part in (outer, inner):
        pass
    outer = bd.chamfer(outer.edges().filter_by(bd.GeomType.CIRCLE).group_by(bd.Edge.radius)[-1], 0.04 * B + 0.2)
    inner = bd.chamfer(inner.edges().filter_by(bd.GeomType.CIRCLE).group_by(bd.Edge.radius)[0], 0.04 * B + 0.2)
    body = outer + inner
    shield_t = max(0.3, 0.06 * B)
    recess = 0.04 * B
    for zz in (z0 + recess, z0 + B - recess - shield_t):
        body = body + _tube(d / 2.0 + ring * 0.9, D / 2.0 - ring * 0.9, shield_t, zz)
    if detail and kind == "bearing-ball":
        bdia = 0.6 * (sec - 2 * 0.25 * ring)
        pcd = (d + D) / 2.0
        n = max(6, int(math.pi * pcd / (bdia * 1.35)))
        for i in range(n):
            a = 2 * math.pi * i / n
            body = body + bd.Pos(pcd / 2 * math.cos(a), pcd / 2 * math.sin(a), 0) * bd.Sphere(bdia / 2.0)
    return _label(body, mesh_name(spec))


def make_o_ring(spec: dict):
    bd = _bd()
    r = _spec_dims(spec, ("o-ring",))
    g = r["dims"]
    return _label(bd.Torus((g["id"] + g["cs"]) / 2.0, g["cs"] / 2.0), mesh_name(spec))


def make_collar(spec: dict):
    r = _spec_dims(spec, ("collar",))
    g = r["dims"]
    return _label(_tube(g["d"] / 2.0, g["D"] / 2.0, g["L"]), mesh_name(spec))


def make_circlip(spec: dict):
    bd = _bd()
    r = _spec_dims(spec, ("circlip",))
    g = r["dims"]
    internal = r["variant"] == "internal"
    if internal:
        ro, ri = g["d3"] / 2.0, g["d3"] / 2.0 - g["b"]
    else:
        ri, ro = g["d3"] / 2.0, g["d3"] / 2.0 + g["b"]
    ring = _tube(ri, ro, g["s"], -g["s"] / 2.0)
    gap = bd.Box(ro + 1, 0.25 * g["d1"], g["s"] + 0.2, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.CENTER))
    return _label(ring - gap, mesh_name(spec))


def make(spec: dict, **kw):
    kind = canonical_kind(spec.get("kind", ""))
    if kind in ("bolt-flange", "bolt-hex", "bolt-socket", "bolt-stud", "screw"):
        return make_bolt(spec)
    if kind in ("nut", "nut-flange", "nut-u"):
        return make_nut(spec)
    if kind == "washer":
        return make_washer(spec)
    if kind.startswith("bearing"):
        return make_bearing(spec, **kw)
    if kind == "o-ring":
        return make_o_ring(spec)
    if kind == "collar":
        return make_collar(spec)
    if kind == "circlip":
        return make_circlip(spec)
    raise ValueError(f"no generator for kind {kind!r}")


# ============================================================================================ scanning
def _walk_items(o):
    if isinstance(o, dict):
        if "partNo" in o and ("name" in o or "oemName" in o):
            yield o
        for v in o.values():
            yield from _walk_items(v)
    elif isinstance(o, list):
        for v in o:
            yield from _walk_items(v)


def _is_std_partno(pn: str, maker: str) -> bool:
    pn = (pn or "").strip()
    if maker == "Suzuki":
        return pn.startswith("09")
    return bool(re.match(r"^9\d{4}-", pn))


NO_TABLE_KINDS = ("clip", "hose", "grommet", "spring", "bearing-taper?")


def _merge_with_parse(cat_spec: dict, name: str, part_no: str, maker: str):
    """Catalogue stdSpec (authoritative) + std_parts' own parse of the name/part number to (a) infer the variant
    (small-head, cotter, castle, internal ...) the catalogue schema does not carry and (b) fill a missing size.
    Returns (spec, enriched_fields, disagreements)."""
    spec = {k: v for k, v in cat_spec.items() if k != "src"}
    mine = parse_std_spec(name, part_no, maker) or {}
    enriched, disagree = [], []
    ck, mk = canonical_kind(spec.get("kind", "")), canonical_kind(mine.get("kind", "")) if mine else None
    if ck == "other" and mk in ("spark-plug", "chain"):
        spec["kind"] = mk
        ck = mk
    if mine and mk == ck:
        if mine.get("variant") and not spec.get("variant"):
            spec["variant"] = mine["variant"]
        for k in ("style", "sealed"):
            if mine.get(k) and k not in spec:
                spec[k] = mine[k]
        if str(spec.get("designation", "")).upper() in ("NGK", "ND", "DENSO") and mine.get("designation"):
            spec["designation"] = mine["designation"]
            enriched.append("designation")
        for k in ("d", "D", "B", "L", "designation"):
            a, b = spec.get(k), mine.get(k)
            if a is None and b is not None:
                spec[k] = b
                enriched.append(k)
            elif a is not None and b is not None and re.sub(r"^JIS\s*", "", str(a)) != str(b):
                try:
                    if abs(float(a) - float(b)) < 1e-6:
                        continue
                except (TypeError, ValueError):
                    pass
                disagree.append(f"{k}: catalog {a} vs std_parts {b}")
        if mine.get("pitch") and "pitch" not in spec:
            spec["pitch"] = mine["pitch"]
    elif mine and mk and ck and mk != ck and not (ck.startswith("bolt") and mk.startswith("bolt")):
        disagree.append(f"kind: catalog {ck} vs std_parts {mk}")
    return spec, enriched, disagree


def scan(repo: Path = REPO, use_catalog: bool = True) -> dict:
    """Collect every stdSpec of the five catalogues and resolve it against std_parts.json.

    Source per bike: src/data/catalog/<bike>.catalog.json (stage 0.2 output) if present, else the names in
    research/<bike>/parts.json parsed here. Gate (MODELING-PLAN 0.5): every kind/size that *has* a size must
    exist in the table (``tableGaps`` empty). Rows without any size are data gaps, reported separately."""
    rep = {"bikes": {}, "specs": {}, "tableGaps": {}, "noSize": [], "partial": [], "noTableKinds": {},
           "disagreements": [], "outOfScope": {}}
    for bike in BIKES:
        maker = MAKER[bike]
        cat = repo / "src" / "data" / "catalog" / f"{bike}.catalog.json"
        rows = []
        if use_catalog and cat.exists():
            mode = "catalog"
            data = json.loads(cat.read_text())
            for it in _walk_items(data.get("assemblies", data)):
                nm = it.get("oemName") or it.get("name") or ""
                if it.get("stdSpec"):
                    spec, enr, dis = _merge_with_parse(it["stdSpec"], nm, it.get("partNo"), maker)
                    rows.append((it.get("partNo"), nm, spec, enr, dis))
        else:
            mode = "parts.json"
            data = json.loads((repo / "research" / bike / "parts.json").read_text())
            for it in _walk_items(data.get("assemblies", data)):
                nm = str(it.get("name") or "")
                pn = it.get("partNo") or ""
                kind, _v, cat_ = classify_kind(nm)
                if not (_is_std_partno(pn, maker) or kind in ("spark-plug", "chain")):
                    continue
                sp = parse_std_spec(nm, pn, maker)
                if sp:
                    rows.append((pn, nm, sp, [], []))
                else:
                    rep["outOfScope"][cat_] = rep["outOfScope"].get(cat_, 0) + 1
        st = {"mode": mode, "stdSpecRows": len(rows), "resolved": 0, "resolvedViaEnrichment": 0, "partial": 0,
              "noSize": 0, "noTableKind": 0, "tableGap": 0}
        for pn, nm, sp, enr, dis in rows:
            kind = canonical_kind(sp.get("kind", ""))
            if dis:
                rep["disagreements"].append({"bike": bike, "partNo": pn, "name": nm, "issues": dis})
            if kind not in load()["kinds"]:
                st["noTableKind"] += 1
                rep["noTableKinds"][kind] = rep["noTableKinds"].get(kind, 0) + 1
                continue
            res = resolve(sp, maker)
            key = _spec_key(sp)
            tgap = [m for m in res["missing"] if m.startswith(("table:", "decode:"))]
            if res["status"] == "resolved":
                st["resolvedViaEnrichment" if enr else "resolved"] += 1
            elif tgap:
                st["tableGap"] += 1
                rep["tableGaps"].setdefault(key, []).append(f"{bike} {pn} {nm}")
            elif res["status"] == "partial":
                st["partial"] += 1
                rep["partial"].append({"bike": bike, "partNo": pn, "name": nm, "kind": kind, "missing": res["missing"]})
            else:
                st["noSize"] += 1
                rep["noSize"].append({"bike": bike, "partNo": pn, "name": nm, "kind": kind})
            e = rep["specs"].setdefault(key, {"kind": kind, "variant": sp.get("variant"), "status": res["status"],
                                              "count": 0, "bikes": set(), "example": f"{bike} {pn} {nm}"})
            e["count"] += 1
            e["bikes"].add(bike)
        rep["bikes"][bike] = st
    for e in rep["specs"].values():
        e["bikes"] = sorted(e["bikes"])
    return rep


def _spec_key(sp):
    k = canonical_kind(sp.get("kind", ""))
    v = sp.get("variant") or ""
    parts = [f"{x}={_fmt(sp[x])}" for x in ("designation", "d", "D", "B", "L") if sp.get(x) is not None]
    return f"{k}{('/' + v) if v else ''} " + (" ".join(parts) if parts else "(no size)")


def _cli_check(argv):
    rep = scan(use_catalog="--names" not in argv)
    out = Path(argv[argv.index("--json") + 1]) if "--json" in argv else None
    print("per bike (rows carrying a stdSpec):")
    for b, s in rep["bikes"].items():
        print(f"  {b:8s} src={s['mode']:9s} rows={s['stdSpecRows']:4d} resolved={s['resolved']:4d} "
              f"+enriched={s['resolvedViaEnrichment']:4d} partial={s['partial']:4d} noSize={s['noSize']:4d} "
              f"noTableKind={s['noTableKind']:4d} TABLE-GAP={s['tableGap']:3d}")
    kinds = {}
    for key, e in rep["specs"].items():
        kk = kinds.setdefault(e["kind"] + ("/" + e["variant"] if e["variant"] else ""), {"sizes": 0, "rows": 0, "resolved": 0})
        kk["rows"] += e["count"]
        if e["status"] == "resolved":
            kk["resolved"] += e["count"]
            kk["sizes"] += 1
    print("resolved distinct sizes per kind (rows):")
    for k in sorted(kinds):
        print(f"  {k:30s} sizes={kinds[k]['sizes']:4d} rows {kinds[k]['resolved']:4d}/{kinds[k]['rows']:4d}")
    print("kinds without a table (not gated):", dict(sorted(rep["noTableKinds"].items())))
    if rep["outOfScope"]:
        print("out of scope rows (parts.json mode):", dict(sorted(rep["outOfScope"].items())))
    print(f"catalog vs std_parts parse disagreements: {len(rep['disagreements'])}")
    for x in rep["disagreements"][:15]:
        print("   ", x["bike"], x["partNo"], x["name"], "|", "; ".join(x["issues"]))
    print("GATE - sizes missing from std_parts.json:", "none" if not rep["tableGaps"] else "")
    for k, v in sorted(rep["tableGaps"].items()):
        print(f"   {k}  x{len(v)}  e.g. {v[0]}")
    if out:
        out.write_text(json.dumps(rep, indent=1, default=list))
        print("wrote", out)
    return 1 if rep["tableGaps"] else 0


def _cli_demo(argv):
    bd = _bd()
    outdir = Path(argv[0]) if argv else Path(".")
    outdir.mkdir(parents=True, exist_ok=True)
    samples = [
        {"kind": "bolt-flange", "d": 8, "L": 20},
        {"kind": "bolt-flange", "variant": "small-head", "d": 6, "L": 14},
        {"kind": "bolt-flange", "d": 10, "L": 65, "pitch": 1.25},
        {"kind": "bolt-hex", "d": 5, "L": 12},
        {"kind": "bolt-socket", "d": 8, "L": 28},
        {"kind": "screw", "d": 5, "L": 20},
        {"kind": "screw", "variant": "countersunk", "d": 6, "L": 16},
        {"kind": "nut-flange", "d": 10},
        {"kind": "nut-u", "d": 14},
        {"kind": "nut", "variant": "castle", "d": 14, "pitch": 1.5},
        {"kind": "nut", "variant": "cap", "d": 6},
        {"kind": "washer", "d": 8},
        {"kind": "washer", "variant": "spring", "d": 8},
        {"kind": "washer", "d": 10.5, "D": 28, "B": 2.3},
        {"kind": "bearing-ball", "designation": "6204", "sealed": True},
        {"kind": "bearing-ball", "designation": "6003"},
        {"kind": "bearing-needle", "designation": "HK2020"},
        {"kind": "bearing-needle", "d": 20, "D": 27, "B": 23.5},
        {"kind": "o-ring", "designation": "P12"},
        {"kind": "collar", "d": 8.5, "D": 12, "L": 17},
        {"kind": "circlip", "variant": "external", "d": 25},
    ]
    fails = 0
    parts = []
    for sp in samples:
        res = resolve(sp)
        g = res["dims"]
        part = make(sp)
        bb = part.bounding_box()
        size = (bb.size.X, bb.size.Y, bb.size.Z)
        exp = _expect(res["kind"], res["variant"], g, sp)
        ok = all(abs(a - b) <= 0.05 for a, b in zip(size, exp) if b is not None)
        fails += 0 if ok else 1
        print(f"{'OK ' if ok else 'BAD'} {part.label:40s} bbox {tuple(round(x, 3) for x in size)} expected {tuple(None if e is None else round(e, 3) for e in exp)}")
        parts.append(part)
    comp = bd.Compound(children=[p.moved(bd.Location((i % 7 * 70.0, i // 7 * 70.0, 0))) for i, p in enumerate(parts)], label="std_parts_demo")
    bd.export_gltf(comp, str(outdir / "std_parts_demo.glb"), binary=True, linear_deflection=0.05, angular_deflection=0.2)
    print("wrote", outdir / "std_parts_demo.glb", "fails", fails)
    return 1 if fails else 0


def _expect(kind, var, g, sp):
    """Expected bounding box (x, y, z) in mm for the demo self-check (H1: thread dia + length exact, AF from table)."""
    if kind == "bolt-flange":
        return (g["dc"], g["dc"], g["k"] + g["L"])
    if kind == "bolt-hex":
        return (g["s"] / math.cos(math.radians(30)) * 0.95 if False else None, g["s"], g["k"] + g["L"])
    if kind == "bolt-socket":
        return (g["dk"], g["dk"], g["k"] + g["L"])
    if kind == "screw":
        if var in ("countersunk", "oval"):
            return (g["dk"], g["dk"], g["L"] + (g.get("f", 0) if var == "oval" else 0))
        return (g["dk"], g["dk"], g["k"] + g["L"])
    if kind in ("nut-flange",):
        return (g["dc"], g["dc"], g["m"])
    if kind in ("nut", "nut-u"):
        if var == "castle":
            return (None, g["s"], g["mTotal"])
        if var == "cap":
            return (None, g["s"], g["h"])
        return (None, g["s"], g["m"])
    if kind == "washer":
        return (g["d2"], g["d2"] if var != "spring" else None, g["h"])
    if kind.startswith("bearing"):
        return (g["D"], g["D"], g["B"])
    if kind == "o-ring":
        return (g["id"] + 2 * g["cs"], g["id"] + 2 * g["cs"], g["cs"])
    if kind == "collar":
        return (g["D"], g["D"], g["L"])
    if kind == "circlip":
        return (None, None, g["s"])
    return (None, None, None)


def validate_table() -> list:
    """Every record: tag in the provenance set, src resolvable to a source with a URL (or an explicit estimate),
    estimated / derived records carry tol (or a formula). Returns a list of problems."""
    t = load()
    tags = ("oem-manual", "oem-brochure", "aftermarket-spec", "owner-measured", "derived", "estimated")
    probs = []

    def chk(where, r):
        if r.get("tag") not in tags:
            probs.append(f"{where}: bad tag {r.get('tag')!r}")
        src = r.get("src")
        if src not in t["sources"]:
            probs.append(f"{where}: unknown src {src!r}")
        elif not t["sources"][src].get("url") and t["sources"][src].get("check") != "estimate":
            probs.append(f"{where}: src {src} has no url")
        if r.get("tag") == "estimated" and r.get("tol") is None:
            probs.append(f"{where}: estimated without tol")
        if r.get("tag") == "derived" and r.get("tol") is None and not r.get("formula"):
            probs.append(f"{where}: derived without tol/formula")
    for kn, kd in t["kinds"].items():
        for sk, r in kd.get("sizes", {}).items():
            chk(f"{kn}/{sk}", r)
        for vn, vd in kd.get("variants", {}).items():
            for sk, r in vd.get("sizes", {}).items():
                chk(f"{kn}:{vn}/{sk}", r)
        for extra in ("profile", "envelope"):
            if extra in kd:
                chk(f"{kn}.{extra}", kd[extra])
        for mk, dd in kd.get("decode", {}).items():
            chk(f"{kn}.decode.{mk}", dd)
    for tk, r in t.get("threads", {}).items() if isinstance(t.get("threads"), dict) else []:
        chk(f"thread/{tk}", r)
    return probs


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "check"
    if cmd == "validate":
        p = validate_table()
        print("\n".join(p) if p else "std_parts.json: all records tagged + sourced")
        sys.exit(1 if p else 0)
    if cmd == "check":
        sys.exit(_cli_check(sys.argv[2:]))
    if cmd == "demo":
        sys.exit(_cli_demo(sys.argv[2:]))
    print(__doc__)
