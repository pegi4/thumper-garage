#!/usr/bin/env python3
"""Thumper Garage - OEM catalogue converter (MODELING-PLAN stage 0.2 + 0.4).

Reads   research/<bike>/parts.json (+ colours.json)
Writes  src/data/catalog/<bike>.catalog.json      (DATA-MODEL.md section 9 schema)
        tools/asset-pipeline/bindings/<bike>.json  (bindings skeleton, stage 0.4)

Run (always isolated - the research tree is untrusted data, it is only parsed as JSON):
    python3 -I tools/asset-pipeline/build_catalog.py                 # all five bikes
    python3 -I tools/asset-pipeline/build_catalog.py --bike nx650
    .asset-venv/bin/python -I tools/asset-pipeline/build_catalog.py --validate   # + jsonschema check
    ... --reset-bindings      regenerate the bindings skeleton (default: keep hand edits, add new items)
    ... --stats build/reports/catalog-stats.json

Provenance rules applied here:
  * Part identity (ref, part no., qty, name, colour suffix) is copied from the dealer-fiche
    reproductions of the OEM parts books (tag oem-manual, INDEX.md).  Nothing is invented.
  * stdSpec sizes are parsed from the OEM description ("BOLT, FLANGE, 6X17", "OIL SEAL (23X35X6)").
    Two derived fallbacks are used and labelled in stdSpec.src.note:
      - bearing d/D/B from the ISO 15 boundary-dimension table for a printed designation (6003 ...);
      - Honda standard part-number families (e.g. 96001-06018 = 6x18) only where the family's
        decode rule agrees with 100 % of the name-parsed rows of that family (>= 4 samples).
  * Colour hex values: every value is tagged `estimated` with a note (no OEM RGB exists, INDEX §10.7).
  * Bindings are heuristic defaults (status, node name, rig parent, side) for a modeller to review.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter, OrderedDict, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RESEARCH = ROOT / "research"
OUT_DIR = ROOT / "src" / "data" / "catalog"
BIND_DIR = ROOT / "tools" / "asset-pipeline" / "bindings"
SCHEMA_PATH = OUT_DIR / "catalog.schema.json"
BIKE_IDS = ["xr650r", "xr650l", "xt600", "dr650se", "nx650"]

# Expected primary-row counts, INDEX.md §1 (stage 0.2 gate)
INDEX_ROWS = {"xr650r": 1053, "xr650l": 1253, "xt600": 1253, "dr650se": 973, "nx650": 1308}
INDEX_UNIQUE = {"xr650r": 963, "xr650l": 1145, "xt600": 1008, "dr650se": 879, "nx650": 1227}
INDEX_STD = {"xr650r": 425, "xr650l": 472, "xt600": 564, "dr650se": 270, "nx650": 455}


# --------------------------------------------------------------------------------------------
# small helpers
# --------------------------------------------------------------------------------------------
def load_json(p: Path):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def slug(s: str, maxlen: int = 48) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", (s or "").lower()).strip("_")
    s = re.sub(r"_+", "_", s)
    if len(s) > maxlen:
        s = s[:maxlen].rstrip("_")
    return s


def num(s: str):
    v = float(s)
    return int(v) if v.is_integer() else v


def expand_years(text: str) -> list[int]:
    """'1988-1991, 1995' / '1987-88' / '2000-2006' -> sorted list of ints (1983..2030)."""
    out = set()
    for a, b in re.findall(r"(\d{4})(?:\s*-\s*(\d{2,4}))?", text or ""):
        y0 = int(a)
        if b:
            y1 = int(b) if len(b) == 4 else int(a[:2] + b)
            if y1 < y0:
                y0, y1 = y1, y0
            out.update(range(y0, y1 + 1))
        else:
            out.add(y0)
    return sorted(y for y in out if 1983 <= y <= 2030)


def ser_range(lo, hi):
    return [lo, hi]


# --------------------------------------------------------------------------------------------
# group mapping (DATA-MODEL §4.3) - ordered, first match wins
# --------------------------------------------------------------------------------------------
GROUP_RULES = [
    (r"COLOR TABLE|STRIPE|LABEL|MARK", "bodywork"),
    (r"GASKET", "engine"),
    (r"TOOL", "hardware"),
    (r"STARTING MOTOR|STARTER MOTOR|MAGNETO|GENERATOR(?!.*COVER)|ALTERNATOR", "electrical"),
    (r"CRANKCASE|CYLINDER HEAD|TAPPET COVER|CAMSHAFT|CAM CHAIN|CYLINDER\b|VALVE|PISTON|CRANK|BALANCER", "engine"),
    (r"CLUTCH|TRANSMISSION|SHIFT|KICK|STARTER|STARTING|FINAL DRIVE", "drivetrain"),
    (r"CARBURETOR|AIR CLEANER|FUEL COCK|INTAKE|EVAP", "fuel"),
    (r"EXHAUST|MUFFLER|PAIR|AIR SUCTION", "exhaust"),
    (r"RADIATOR|WATER PUMP|OIL PUMP|OIL COOLER|OIL PIPE|OIL TANK(?!.*SIDE)", "cooling"),
    (r"HANDLE SWITCH|HANDLE LEVER|SWITCH|LEVER(?!.*CUSHION)", "controls"),
    (r"HEADLIGHT|HEADLAMP|METER|HARNESS|BATTERY|TAILLIGHT|WINKER|TURN ?SIGNAL|FLASHER|COMBINATION LAMP|"
     r"IGNITION|ELECTRICAL|SPEEDOMETER", "electrical"),
    (r"CALIPER|MASTER CYL|BRAKE", "brakes"),
    (r"FORK|STEERING|HANDLE|TOP BRIDGE", "front"),
    (r"SWING|REAR ARM|CUSHION|SHOCK|REAR SUSPENSION|REAR FORK", "rear"),
    (r"WHEEL", "wheels"),
    (r"PEDAL|STEP|STAND|FOOTREST", "controls"),
    (r"FRAME COVER|SIDE COVER|COVER\b", "bodywork"),
    (r"FUEL TANK|TANK|SEAT|FENDER|COWL|GRIP|CHASSIS \d|CHASSIS\(", "bodywork"),
    (r"FRAME|CHASSIS", "frame"),
    (r"FUEL", "fuel"),
]


def assembly_group(title: str) -> str:
    t = title.upper()
    for rx, g in GROUP_RULES:
        if re.search(rx, t):
            return g
    return "hardware"


# --------------------------------------------------------------------------------------------
# colour-code normalisation
# --------------------------------------------------------------------------------------------
HONDA_CODE_RX = re.compile(r"^(NH|PB|YR|RP|R|B|G|Y|T)-?(\d+)([A-Z]*)$")


def honda_code(raw: str, known: set[str] | None = None) -> str | None:
    if not raw:
        return None
    r = raw.strip().upper().replace(" ", "")
    if r.startswith("TYPE"):
        return None  # graphic-set code, not a paint
    m = HONDA_CODE_RX.match(r.replace("-U", "U").replace("-", "", 1) if r.count("-") else r)
    if not m:
        m = HONDA_CODE_RX.match(r.replace("-", ""))
    if not m:
        return r
    canon = f"{m.group(1)}-{m.group(2)}{m.group(3)}"
    if known:
        if canon in known:
            return canon
        if canon.endswith("U") and (canon[:-1] + "-U") in known:
            return canon[:-1] + "-U"
    return canon


def first_honda_code_in_name(name: str):
    m = re.search(r"\*([^*]+)\*", name or "")
    if not m:
        return None, None
    inner = m.group(1).strip()
    parts = [p.strip() for p in inner.split("/")]
    paint = next((p for p in parts if not p.upper().startswith("TYPE")), None)
    gfx = next((p for p in parts if p.upper().startswith("TYPE")), None)
    return paint, gfx


# --------------------------------------------------------------------------------------------
# stdSpec parsing
# --------------------------------------------------------------------------------------------
ISO15 = {  # deep-groove ball bearing boundary dimensions d x D x B (ISO 15 dimension series)
    "6000": (10, 26, 8), "6001": (12, 28, 8), "6002": (15, 32, 9), "6003": (17, 35, 10), "6004": (20, 42, 12),
    "6005": (25, 47, 12), "6006": (30, 55, 13), "6007": (35, 62, 14), "6008": (40, 68, 15),
    "6200": (10, 30, 9), "6201": (12, 32, 10), "6202": (15, 35, 11), "6203": (17, 40, 12), "6204": (20, 47, 14),
    "6205": (25, 52, 15), "6206": (30, 62, 16), "6207": (35, 72, 17), "6208": (40, 80, 18),
    "6300": (10, 35, 11), "6301": (12, 37, 12), "6302": (15, 42, 13), "6303": (17, 47, 14), "6304": (20, 52, 15),
    "6305": (25, 62, 17), "6306": (30, 72, 19), "6307": (35, 80, 21), "6308": (40, 90, 23),
    "6900": (10, 22, 6), "6901": (12, 24, 6), "6902": (15, 28, 7), "6903": (17, 30, 7), "6904": (20, 37, 9),
    "6905": (25, 42, 9),
    "60/22": (22, 44, 12), "60/28": (28, 52, 12), "62/22": (22, 50, 14), "62/28": (28, 58, 16),
    "63/22": (22, 56, 16), "63/28": (28, 68, 18),
}
FASTENER_KINDS = {"bolt-hex", "bolt-flange", "bolt-socket", "screw", "nut", "nut-flange", "nut-u", "washer",
                  "collar", "pin", "circlip", "clip"}
HIDDEN_STD_KINDS = {"o-ring", "oil-seal", "bearing-ball", "bearing-needle", "bearing-taper"}
SPECIAL_BOLT = r"DRAIN|OIL|BANJO|SPECIAL|SPL|PIVOT|AXLE|STUD|ADJUST|TORX|SETTING|CAP\b|PLUG|BREATHER|TAPPET|UNION|SEALING|STOPPER|LINK|HANGER|MOUNT"


def std_kind(name: str) -> str | None:
    n = " " + re.sub(r"[.,/]", " ", name.upper()) + " "
    n = re.sub(r"\s+", " ", n)
    if re.search(r"\bO ?-?RING|\bORING|\bO RING", n):
        return "o-ring"
    if re.search(r"\b(OIL|DUST) SEAL|\bSEAL (OIL|DUST)\b", n):
        return "oil-seal"
    n = n.replace("P1N", "PIN").replace("CIRCRLIP", "CIRCLIP").replace("CIR CLIP", "CIRCLIP").replace("PINDOWEL", "PIN DOWEL")
    if re.search(r"\bBEARING|\bBRG\b|\bB BRG\b|\bR BRG\b", n):
        if "NEEDLE" in n:
            return "bearing-needle"
        if "TAPER" in n:
            return "bearing-taper"
        if re.search(r"\bBALL\b|RADIAL|\bRAD\b", n) or re.search(r"\b(6[0-3]\d\d|69\d\d|6[023] ?/\d\d)", n):
            return "bearing-ball"
        return "bearing-ball" if re.search(r"\b6[0239]\d\d\b", n) else "other-bearing"
    if re.search(r"NEEDLE BRG|NEEDLE BEARING", n):
        return "bearing-needle"
    if re.search(r"\bCIRCLIP|SNAP RING|\bRING SNAP|STOPPER RING|\bCLIP CIRCLIP", n):
        return "circlip"
    if re.search(r"\bBOLT|\bBLT\b", n):
        if re.search(SPECIAL_BOLT, n):
            return "other"
        if re.search(r"SOCKET|\bSOC\b|SOC |HEX SOCKET", n):
            return "bolt-socket"
        if re.search(r"FLANG|FLG|FLNG|WASHER BASED|WITH WASHER|\bSH\b|\bDR\b|NSHF", n):
            return "bolt-flange"
        return "bolt-hex"
    if re.search(r"\bSCREW", n):
        if re.search(r"ADJUST|PILOT|DRAIN|SET\b|STOP|AIR|IDLE|THROTTLE|BLEED", n):
            return "other"
        return "screw"
    if re.search(r"\bNUT\b", n):
        if re.search(r"FLANG|FLG|FLNAGE|FLNG", n):
            return "nut-flange"
        if re.search(r"\bNUT U\b|\bU NUT\b|\bNUT  ?U\b|NUT,U|NUT U ", n) or re.search(r" U\b", n):
            return "nut-u"
        if re.search(r"SPIRE|CLIP|FIXING|SETTING|ADJUST|AXLE|STEERING|CASTLE|STEM|SPECIAL|SPOKE|LOCK STEER", n):
            return "other"
        return "nut"
    if re.search(r"\bWASHER|\bWASH\b", n):
        return "washer"
    if re.search(r"\bCOLLAR|\bSPACER", n):
        return "collar"
    if re.search(r"\bPIN\b", n):
        if re.search(r"PISTON|CRANK|SHIFT|GUIDE|PAD|HANGER|SPRING|STOP", n):
            return "other"
        return "pin"
    if re.search(r"\bGROMMET|\bGROMET", n):
        return "grommet"
    if re.search(r"\bCLIP\b|\bCLAMP\b|\bBAND\b", n):
        return "clip"
    if re.search(r"\bHOSE\b|\bTUBE\b", n) and re.search(r"\d", n):
        return "hose"
    if re.search(r"\bSPRING\b|\bSPG\b", n):
        return "spring"
    if re.search(r"\bROLLER\b|\bBALL,? STEEL|STEEL BALL|\bSHIM\b|\bBUSH\b|\bGASKET \(|\bCUSHION \(|SPARK PLUG|PLUG,? SPARK|\bJET\b|\bBULB\b|\bFUSE\b|\bKEY\b", n):
        return "other"
    return None


DIM = r"(\d+(?:\.\d+)?)"
RX_AXBXC = re.compile(DIM + r"\s*[X×]\s*" + DIM + r"(?:\s*[X×]\s*" + DIM + r")?")
RX_TRUNC = re.compile(DIM + r"\s*[X×]\s*$")
RX_MM = re.compile(DIM + r"\s*MM\b")
RX_LABEL = re.compile(r"\b(ID|OD|D|L|M)\s*[:;]?\s*" + DIM)


def parse_name_dims(name: str, kind: str):
    """Return (dims dict, designation, note) parsed from an OEM description."""
    n = name.upper()
    n = re.sub(r"\[[^\]]*\]", "", n)  # research annotations "[name inferred ...]"
    n = n.replace("M/M", "MM")
    dims, desig = {}, None
    if kind == "other":
        m = re.search(r"SPARK PLUG\s*\(([A-Z0-9-]+)\)|PLUG,\s*SPARK\s*\(([A-Z0-9-]+)\)", n)
        if m:
            return {}, (m.group(1) or m.group(2)), "name"
        m = re.search(r"\bJET\b[^0-9#]*#?\(?(\d+(?:\.\d+)?)\)?", n)
        if m:
            return {}, "#" + m.group(1), "name"
        m = re.search(r"\bBULB\b.*?\(?(\d+(?:\.\d+)?V\s*[\d./]+W)\)?|\bFUSE\b.*?(\d+A)\b", n)
        if m:
            return {}, (m.group(1) or m.group(2)).replace(" ", ""), "name"
    if kind == "o-ring":
        m = re.search(r"\bO-?\s?RING\s*,?\s*(P\d{1,3}A?|G\d{2,3})\b", n)
        if m:
            return {}, "JIS " + m.group(1), "name"
    if kind.startswith("bearing") or kind == "other-bearing":
        m = re.search(r"\b(6[0-3]\d\d|69\d\d|6[023]\s?/\s?\d\d|5\d{3}[A-Z]?|16\d{3})(?:[-A-Z0-9]*)", n)
        mx = RX_AXBXC.search(n)
        if mx:
            a, b, c = mx.groups()
            dims = {"d": num(a), "D": num(b)}
            if c:
                dims["B"] = num(c)
            return dims, None, "name"
        mt = RX_TRUNC.search(n)
        if m:
            desig = re.sub(r"\s", "", m.group(1))
            if desig in ISO15:
                d, D, B = ISO15[desig]
                return {"d": d, "D": D, "B": B}, desig, "iso15"
            return {}, desig, "name"
        return {}, None, None
    lab = dict((k, num(v)) for k, v in RX_LABEL.findall(n) if k in ("ID", "OD", "D", "L") or k == "M")
    if kind == "o-ring":
        if "ID" in lab or "D" in lab:
            if "ID" in lab:
                dims["d"] = lab["ID"]
            if "D" in lab:
                dims["B"] = lab["D"]  # Suzuki "D:" = cord diameter
            return dims, None, "name"
        mx = RX_AXBXC.search(n)
        if mx:
            a, b = num(mx.group(1)), num(mx.group(2))
            cs, idd = (a, b) if a < b else (b, a)  # cross-section is the smaller value
            return {"d": idd, "B": cs}, None, "name-oring"
        mm = RX_MM.search(n)
        if mm:
            return {"d": num(mm.group(1))}, None, "name"
        return {}, None, None
    if kind == "clip":
        if "ID" in lab:
            return {"d": lab["ID"]}, None, "name"
        if "L" in lab:
            return {"L": lab["L"]}, None, "name"
    if "M" in lab and kind.startswith("nut"):
        return {"d": lab["M"]}, None, "name"
    if "OD" in lab and len(lab) == 1:
        return {"D": lab["OD"]}, None, "name"
    if "L" in lab and len(lab) == 1 and not RX_AXBXC.search(n):
        return {"L": lab["L"]}, None, "name"
    mx = RX_AXBXC.search(n)
    if mx:
        a, b, c = mx.groups()
        a, b = num(a), num(b)
        c = num(c) if c else None
        if kind == "other" and not re.search(r"\bBOLT|\bSCREW", n):
            return ({"d": a, "D": b, "B": c} if c is not None else {"d": a, "L": b}), None, "name"
        if kind in ("bolt-hex", "bolt-flange", "bolt-socket", "screw", "other"):
            if c is not None and b < 3:
                return {"d": a, "pitch": b, "L": c}, None, "name"
            return {"d": a, "L": b}, None, "name"
        if kind in ("washer", "oil-seal"):
            dims = {"d": a, "D": b}
            if c is not None:
                dims["B"] = c
            return dims, None, "name"
        if kind in ("collar", "pin", "hose"):
            if c is not None:
                return {"d": a, "D": b, "L": c}, None, "name"
            return {"d": a, "L": b}, None, "name"
        if kind in ("circlip", "nut", "nut-flange", "nut-u", "clip", "grommet", "spring"):
            return {"d": a}, None, "name"
    mt = RX_TRUNC.search(n)
    if mt and kind in ("bolt-hex", "bolt-flange", "bolt-socket", "screw", "pin", "collar"):
        return {"d": num(mt.group(1))}, None, "name-truncated"
    mm = RX_MM.search(n)
    if mm and kind in ("nut", "nut-flange", "nut-u", "washer", "circlip", "collar", "clip", "other", "pin",
                       "bolt-hex", "bolt-flange", "bolt-socket", "screw"):
        return {"d": num(mm.group(1))}, None, "name"
    m2 = re.search(r"(?:,|\s)(\d{1,2}(?:\.\d)?)\s*$", n)
    if m2 and kind in ("circlip", "nut-flange", "nut", "washer") and 3 <= float(m2.group(1)) <= 60:
        return {"d": num(m2.group(1))}, None, "name"
    if kind == "hose":
        mt2 = re.search(r"\b(\d+(?:\.\d+)?)\s*$", n)
        if mt2:
            return {"d": num(mt2.group(1))}, None, "name"
    return {}, None, None


YAMAHA_DL = ("91312", "91314", "91316", "91317", "95801", "95802", "95811", "95812", "95817", "95821", "95822",
             "95827", "92501", "92502", "98501", "98502", "98506", "98507", "98511", "98580", "97011", "97013", "97311",
             "97321")
YAMAHA_D = ("95302", "95380", "95381", "95701", "95702", "92906", "92907", "92990", "92901", "92902", "90201")


def yamaha_decode(pn: str, kind: str):
    m = re.match(r"^(\d{5})-(\d{2})(\d{3})-\d{2}$", pn)
    if not m:
        return None
    fam, dd, lll = m.group(1), int(m.group(2)), int(m.group(3))
    if dd not in (3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20):
        return None
    if fam in YAMAHA_DL and kind in ("bolt-hex", "bolt-flange", "bolt-socket", "screw") and 3 <= lll <= 300:
        return fam, {"d": dd, "L": lll}
    if fam in YAMAHA_D and kind in ("nut", "nut-flange", "nut-u", "washer"):
        return fam, {"d": dd}
    return None


def honda_bearing_decode(pn: str):
    m = re.match(r"^961\d0-(\d{4})0(?:-\w+)?$", pn)
    if m and m.group(1) in ISO15:
        return m.group(1)
    return None


def pn_family(pn: str):
    m = re.match(r"^(9\d{4})-(\d{2})(\d{3})(?:-[0-9A-Z]{1,2})?$", pn)
    if not m:
        return None
    return m.group(1), int(m.group(2)), int(m.group(3))


# --------------------------------------------------------------------------------------------
# bike configuration (variants, sources, schemes) - every entry cites its research source
# --------------------------------------------------------------------------------------------
def src(doc=None, page=None, url=None, note=None):
    r = {}
    if doc:
        r["doc"] = doc
    if page:
        r["page"] = str(page)
    if url:
        r["url"] = url
    if note:
        r["note"] = note
    return r


BIKES = {
    "xr650r": {
        "name": "Honda XR650R", "maker": "Honda", "modelCodes": ["RE01", "MBN"],
        "catalogue": "SUNCITY-AU-2004",
        "sources": [
            {"id": "SUNCITY-AU-2004", "title": "Honda XR650R parts catalogue, Australia (U type) 2000-2006 - Sun City Motorcycles dealer fiche (primary BOM, 2004)", "nature": "dealer-fiche", "lang": "en",
             "url": "https://shop.suncitymotorcycles.com.au/partFinder/fiche/honda-motorcycles/2004/xr650r/", "localPath": "research/xr650r/parts.json"},
            {"id": "BPH-2004-13MBNY41", "title": "Honda XR650R 2004 parts catalogue 13MBNY41 diagrams (bike-parts-honda)", "nature": "dealer-fiche",
             "url": "https://www.bike-parts-honda.com/honda-motorcycle/650-MOTO/XR/2004/XR650R4/13137", "localPath": "research/xr650r/fiche/"},
            {"id": "PC-USA-2004", "title": "Honda XR650R USA parts catalogue 2004 (cumulative colour tables '00-'06)", "nature": "dealer-fiche",
             "url": "https://partscatalog.eu/en/honda/oem/motorcycle-parts/xr650r-2004-4-usa", "localPath": "research/xr650r/fiche/xr650r-2004-usa/"},
            {"id": "CMSNL-2004-ED", "title": "Honda XR650R 2004 ED parts catalogue (cmsnl)", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/honda-xr650r-2004-4-european-direct-sales_model6946/partslist/", "localPath": "research/xr650r/fiche/xr650r-2004-ed/"},
            {"id": "SM-2000-ED", "title": "Honda XR650R Service Manual, types ED/U/DK", "edition": "Feb 2000", "pages": 325, "lang": "en", "nature": "manual-archive",
             "url": "https://www.cyclechaos.com/images/3/30/Honda_XR650R_service_manual.pdf"},
        ],
        "variants": [
            {"id": "xr650r_2004_u_au", "label": "XR650R 2004 Australia (U type, lights + winkers) - BOM baseline", "modelCode": "XR650R4",
             "years": [2004], "markets": ["U", "AU"], "frameSerial": [None, None], "catalogue": "SUNCITY-AU-2004", "defaultScheme": "2000_2007_all_fighting_red"},
            {"id": "xr650r_2004_ed", "label": "XR650R 2004 European direct sales (ED, road kit)", "modelCode": "XR650R4",
             "years": [2004], "markets": ["ED"], "frameSerial": ["4K240001", "4K299999"], "catalogue": "CMSNL-2004-ED", "defaultScheme": "2000_2007_all_fighting_red"},
            {"id": "xr650r_2000_07_us", "label": "XR650R 2000-07 USA/CA off-road (no lights; geometry target) - US-only rows not imported", "modelCode": "RE01",
             "years": list(range(2000, 2008)), "markets": ["US"], "catalogue": "PC-USA-2004", "defaultScheme": "2000_2007_all_fighting_red"},
        ],
        "defaultVariant": "xr650r_2004_u_au",
        "kitAssemblies": {"EOP-1", "EOP-2"},
    },
    "xr650l": {
        "name": "Honda XR650L", "maker": "Honda", "modelCodes": ["RD06", "MY6"],
        "catalogue": "CMSNL-XR650L-2006-USA",
        "sources": [
            {"id": "CMSNL-XR650L-2006-USA", "title": "Honda XR650L 2006 (6) USA parts catalogue 2001-2006 (cmsnl) - primary BOM", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/honda-xr650l-2006-6-usa_model35344/partslist/", "localPath": "research/xr650l/parts.json"},
            {"id": "CMSNL-XR650L-1998-USA", "title": "Honda XR650L 1998 (W) USA parts catalogue 6771, 1993-2000 (cmsnl)", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/honda-xr650l-1998-w-usa_model7794/partslist/", "localPath": "research/xr650l/fiche/"},
            {"id": "WAYBACK-PARTZILLA", "title": "Archived partzilla XR650L fiche pages 2009-2022 (partial)", "nature": "archive.org",
             "url": "https://web.archive.org/web/*/https://www.partzilla.com/catalog/honda/motorcycle/20*/xr650l*", "localPath": "research/xr650l/raw/wayback-partzilla/"},
            {"id": "HONDANEWS-XR650L", "title": "American Honda XR650L press specification sheets 2008-2024", "nature": "oem-brochure",
             "url": "https://hondanews.com/en-US/powersports/releases/"},
        ],
        "variants": [
            {"id": "xr650l_2006_us_49st", "label": "XR650L 2006 USA 49-state (area A) - BOM baseline, mechanically = 1993-2024", "modelCode": "XR650L6",
             "years": [2006], "markets": ["US", "A"], "catalogue": "CMSNL-XR650L-2006-USA", "defaultScheme": "2000_2021_us_fighting_red"},
            {"id": "xr650l_2006_us_ca", "label": "XR650L 2006 USA California (area AC, EVAP canister)", "modelCode": "XR650L6",
             "years": [2006], "markets": ["US", "AC"], "catalogue": "CMSNL-XR650L-2006-USA", "defaultScheme": "2000_2021_us_fighting_red"},
        ],
        "defaultVariant": "xr650l_2006_us_49st",
        "kitAssemblies": {"EOP01", "EOP02"},
    },
    "xt600": {
        "name": "Yamaha XT600 2KF", "maker": "Yamaha", "modelCodes": ["2KF", "2NF"],
        "catalogue": "CMSNL-2KF-EUR87",
        "sources": [
            {"id": "CMSNL-2KF-EUR87", "title": "Yamaha XT600 1987 2KF Europe parts catalogue 272KF-300E2 (cmsnl, embedded fiche qty data) - primary BOM", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/yamaha-xt600-1987-2kf-europe-272kf-300e2_model37387/partslist/", "localPath": "research/xt600/parts.json"},
            {"id": "CMSNL-2WJ2-CHE89", "title": "Yamaha XT600 1989 2WJ2 Switzerland parts catalogue (cmsnl)", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/yamaha-xt600-1989-2wj2-switzerland-292wj-361e1_model37435/partslist/"},
            {"id": "CMSNL-3PW1-FRA89", "title": "Yamaha XT600 1989 3PW1 France parts catalogue (cmsnl)", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/yamaha-xt600-1989-3pw1-france-293pw-351f1_model37833/partslist/"},
            {"id": "2KF-SI1", "title": "Yamaha XT600 '87 Service Information 2KF-SI1 (Italian)", "edition": "May 1987", "pages": 60, "lang": "it", "nature": "manual-archive",
             "url": "https://www.4shared.com/office/IIYmjidr/Manuale_yamaha_XT_600_2kf-_ser.html"},
        ],
        "variants": [
            {"id": "xt600_2kf_uk_1988", "label": "XT600 2KF UK 1988-89, colour type B 0036 WHITE (Fire Red frame) - target", "modelCode": "2KF",
             "years": [1988, 1989], "markets": ["UK", "EUR"], "frameSerial": ["2KF-000101", None], "engineType": "C", "colourType": "B",
             "catalogue": "CMSNL-2KF-EUR87", "defaultScheme": "1988_eu_white_firered"},
            {"id": "xt600_2kf_eur_1987", "label": "XT600 2KF Europe 1987 (engine TYPE A/B)", "modelCode": "2KF",
             "years": [1987], "markets": ["EUR"], "frameSerial": ["2KF-000101", None], "engineType": "A",
             "catalogue": "CMSNL-2KF-EUR87", "defaultScheme": "1988_eu_white_firered"},
        ],
        "defaultVariant": "xt600_2kf_uk_1988",
        "kitAssemblies": set(),
    },
    "dr650se": {
        "name": "Suzuki DR650SE", "maker": "Suzuki", "modelCodes": ["SP46A", "DR650SEM1"],
        "catalogue": "SUZ-PC-M1-E24",
        "sources": [
            {"id": "SUZ-PC-M1-E24", "title": "Suzuki Parts Catalogue DR650SEM1 (JS1SP46A) E24, 2020-5 1st ed. (in archive.org all-manuals compilation, PDF p.383-452) - primary BOM", "edition": "2020-5 1st", "nature": "archive.org",
             "url": "https://archive.org/details/suzuki-dr-650-s-se-all-manuals", "localPath": "research/dr650se/parts.json"},
            {"id": "SUZ-PC-K6", "title": "Suzuki Parts Catalogue DR650SEK6, 1st ed. (vector PDF)", "edition": "2005-9 1st", "nature": "secondary",
             "url": "http://mxrob.com/DR650Parts_05-09.pdf"},
            {"id": "SUZ-PC-K7-L0", "title": "Suzuki Parts Catalogue DR650SE K7-L0, 5th ed.", "edition": "2010-4 5th", "nature": "secondary",
             "url": "https://www.moto4.ru/downloads/Suzuki-DR650SE-parts-catalog.pdf"},
            {"id": "BPS-2020-M0-E01", "title": "bike-parts-suz DR650SE 2020 M0 E01 fiche", "nature": "dealer-fiche",
             "url": "https://www.bike-parts-suz.com/suzuki-motorcycle/650-MOTO/DR/2020/DR650SE-M0-E01-/9179"},
            {"id": "SUZUKICYCLES-ORG", "title": "suzukicycles.org DR650 model history (enthusiast reference for colour years)", "nature": "secondary",
             "url": "https://www.suzukicycles.org/DR-series/DR650.shtml"},
        ],
        "variants": [
            {"id": "dr650se_2021_m1_e24", "label": "DR650SE 2021 M1 E24 (Australia) - BOM baseline, mechanically = 1996-2027", "modelCode": "DR650SEM1",
             "years": [2021], "markets": ["E24"], "catalogue": "SUZ-PC-M1-E24", "defaultScheme": "2021_e24_white_30h"},
        ],
        "defaultVariant": "dr650se_2021_m1_e24",
        "kitAssemblies": {"FIG.101A"},
    },
    "nx650": {
        "name": "Honda NX650 Dominator", "maker": "Honda", "modelCodes": ["RD02", "MN9", "MW2"],
        "catalogue": "CMSNL-NX650-1988J-ENG",
        "sources": [
            {"id": "CMSNL-NX650-1988J-ENG", "title": "Honda NX650 Dominator 1988 (J) England/MKH parts catalogue (cmsnl) - primary BOM", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/honda-nx650-dominator-1988-j-england-mkh_model3867/partslist/", "localPath": "research/nx650/parts.json"},
            {"id": "CMSNL-NX650-ENG-1989-99", "title": "Honda NX650 England/MKH parts catalogues 1989-1999 (cmsnl; laterYearPartNumbers)", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/honda-nx650-dominator-1991-m-england-mkh_model3898/partslist/", "localPath": "research/nx650/raw/"},
            {"id": "CMSNL-NX650-1991M-ENG", "title": "Honda NX650 Dominator 1991 (M) England/MKH parts catalogue (white/blue year)", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/x_model3898/partslist/", "localPath": "research/nx650/fiche/nx650-1991-m-england/"},
            {"id": "CMSNL-NX650-1989K-USA", "title": "Honda NX650 1989 (K) USA parts catalogue incl. colour tables '88/'89", "nature": "dealer-fiche",
             "url": "https://www.cmsnl.com/honda-nx650-dominator-1989-k-usa_model7485/partslist/"},
            {"id": "RSBIKEPAINT", "title": "RS Bike Paint Honda paint-code list (colour names only)", "nature": "secondary",
             "url": "https://www.rsbikepaint.com/oem-matched-motorcycle-paint.php?make=Honda&view=paint-code&locale=en-US"},
        ],
        "variants": [
            {"id": "nx650_1991_m_eng", "label": "NX650 1991 (M) England - white/blue target (MW2 parts where they differ from 1988)", "modelCode": "RD02 (NX650M)",
             "years": [1991], "markets": ["E"], "frameSerial": ["RD025400012", "RD025407514"],
             "catalogue": "CMSNL-NX650-1991M-ENG", "defaultScheme": "1991_m_eu_white_blue"},
            {"id": "nx650_1988_j_eng", "label": "NX650 1988 (J) England - BOM baseline catalogue", "modelCode": "RD02 (NX650J)",
             "years": [1988], "markets": ["E"], "frameSerial": ["RD025001904", "RD025013128"],
             "catalogue": "CMSNL-NX650-1988J-ENG", "defaultScheme": "1988_eu_type1_red"},
        ],
        "defaultVariant": "nx650_1991_m_eng",
        "kitAssemblies": {"EOP0100", "EOP0200"},
    },
}

PAINT_SLOTS = [
    ("paint_body", "Bodywork paint (tank, fenders, shrouds, side covers)"),
    ("paint_frame", "Frame"), ("paint_swingarm", "Swingarm"), ("rim", "Rims"), ("hub", "Hubs"),
    ("seat", "Seat cover"), ("plastic_trim", "Plastic trim"), ("fork_boot", "Fork boots"),
    ("engine_finish", "Engine finish"), ("exhaust_finish", "Exhaust finish"),
]
RIG_ALLOWLIST = ["rig_root", "rig_steer", "rig_fork_slider_l", "rig_fork_slider_r", "rig_front_wheel", "rig_swingarm",
                 "rig_rear_wheel", "rig_engine", "rig_crank", "rig_piston", "rig_conrod", "rig_cam_in", "rig_cam_ex",
                 "rig_valve_in_1", "rig_valve_in_2", "rig_valve_ex_1", "rig_valve_ex_2", "rig_shock", "rig_linkage"]


# --------------------------------------------------------------------------------------------
# adapters: research parts.json -> normalised raw assemblies
#   raw assembly = {code, title, diagram, diagramAlt, sourceUrl, catalogue, markets, kind, rows[]}
#   raw row      = {ref, partNo, name, qty, qtyAR, colour{...}, years[], appl{}, notes, verified,
#                   verification, supersededBy, subOf, origin, src_note}
# --------------------------------------------------------------------------------------------
def parse_superseded(notes: str):
    m = re.search(r"superseded by ([0-9A-Z]{3,5}-[0-9A-Z-]+)", notes or "")
    return m.group(1) if m else None


def parse_serials(notes: str):
    appl = {}
    m = re.search(r"up to (?:frame/engine )?serial ([A-Z0-9-]+)", notes or "")
    m2 = re.search(r"from (?:frame/engine )?serial ([A-Z0-9-]+)", notes or "")
    for mm, lo in ((m, False), (m2, True)):
        if not mm:
            continue
        s = mm.group(1)
        key = "engineSerial" if re.match(r"^RD0\dE", s) else "frameSerial"
        rng = appl.setdefault(key, [None, None])
        if lo:
            rng[0] = s
        else:
            rng[1] = s
    return appl


def adapt_xr650r(d):
    out = []
    for a in d["assemblies"]:
        code, title = a["code"], a["name"]
        markets = None
        m = re.search(r"\(([A-Z]{1,3}(?:/[A-Z]{1,3})*)\)\s*$", title)
        if m:
            markets = m.group(1).split("/")
        alts = []
        if a.get("diagramAlt"):
            alts.append(a["diagramAlt"])
        alts += [v for _, v in sorted((a.get("diagramsOtherYears") or {}).items())]
        rows = []
        for p in a["parts"]:
            notes = p.get("notes") or ""
            col = None
            if p.get("colour"):
                tok = p["colour"].split()[0]
                col = {"raw": tok, "name": " ".join(p["colour"].split()[1:])}
            ver = p.get("verifiedAgainst")
            if p.get("qtySource"):
                ver = ((ver + "; ") if ver else "") + "qty: " + p["qtySource"]
            rows.append(dict(ref=p["ref"], partNo=p["partNo"], name=p["name"], qty=p["qty"], qtyAR=False,
                             colour=col, years=expand_years(p.get("years")), appl={}, notes=notes,
                             verified=p.get("verified"), verification=ver,
                             supersededBy=parse_superseded(notes), subOf=None, origin="primary",
                             kitNote="kit component" in notes))
        out.append(dict(code=code, title=title, diagram=a.get("diagram"), diagramAlt=alts,
                        sourceUrl=a.get("sourceUrl"), markets=markets, rows=rows))
    return out


def adapt_xr650l(d):
    out = []
    for a in d["assemblies"]:
        if not a["parts"]:
            continue
        code, title = a["code"], a["name"]
        is_colour = code.startswith("COLOR")
        markets = ["AC"] if "(AC)" in title else None
        alts = [a["diagram1998"]] if a.get("diagram1998") else []
        rows = []
        for p in a["parts"]:
            notes = p.get("notes") or ""
            col, pn = None, p["partNo"]
            appl = {}
            if is_colour:
                m = re.match(r"suffix (Z[A-Z]) for colour code (\S+) \(([^)]+)\) scheme", p.get("colour") or "")
                if m:
                    col = {"raw": m.group(2), "name": m.group(3), "suffix": m.group(1)}
                    pn = f"{p['partNo']}-{m.group(1)}"
                yrs = expand_years(" ".join(p.get("years") or []))
            else:
                if p.get("colour"):
                    tok = p["colour"].split()[0]
                    col = {"raw": tok, "name": " ".join(p["colour"].split()[1:])}
                yrs = sorted({y for s in p.get("years") or [] for y in expand_years(s.split("(")[0])})
            if re.search(r"\barea AC\b", notes):
                appl["markets"] = ["AC"]
            elif re.search(r"\barea A\b", notes):
                appl["markets"] = ["A"]
            rows.append(dict(ref=p["ref"], partNo=pn, name=p["name"], qty=p["qty"], qtyAR=False, colour=col,
                             years=yrs, appl=appl, notes=notes, verified=p.get("verified"),
                             verification=p.get("verifiedBy"), supersededBy=parse_superseded(notes), subOf=None,
                             origin="colour-table" if is_colour else "primary",
                             srcNote=("colour table row; part no. = base + suffix" if is_colour else None)))
        out.append(dict(code=code, title=title, diagram=a.get("diagram"), diagramAlt=alts,
                        sourceUrl=a.get("sourceUrl"), markets=markets, rows=rows, colourTable=is_colour))
    return out


XT_CT = {"W": "B", "YB": "A", "FWB": "C"}
XT_MARKETS = {"England only": ["UK"], "Denmark/Norway only": ["DK", "NO"], "Sweden only": ["SE"]}


def adapt_xt600(d):
    out = []
    for a in d["assemblies"]:
        markets = XT_MARKETS.get(a.get("marketScope"))
        rows = []
        for p in a["parts"]:
            notes = p.get("notes") or ""
            appl = {}
            if p.get("colourVariants"):
                appl["colourType"] = sorted({XT_CT[c] for c in p["colourVariants"] if c in XT_CT})
            if p.get("engineType"):
                appl["engineType"] = list(p["engineType"])
            yrs = expand_years(p.get("years") if "1987" in (p.get("years") or "") else "")
            if "1989" in (p.get("years") or "") and not yrs:
                yrs = [1989]
            ver = p.get("verification")
            if p.get("inferred"):
                ver = (ver or "") + " [row inferred by research agent]"
            col = {"raw": p["colour"], "name": p["colour"]} if p.get("colour") else None
            rows.append(dict(ref=p["ref"], partNo=p["partNo"], name=p["name"], qty=p["qty"], qtyAR=False, colour=col,
                             years=yrs, appl=appl, notes=notes, verified=p.get("verified"), verification=ver,
                             supersededBy=p.get("supersededBy"), subOf=None, origin="primary",
                             appliesToTarget=p.get("appliesToTargetBike")))
        out.append(dict(code=a["code"], ficheShort=a["catalogueRef"], title=a["name"], diagram=a.get("diagram"),
                        diagramAlt=[], sourceUrl=a.get("source"), markets=markets, rows=rows))
    return out


K_CODES = {"K6": 2006, "K7": 2007, "K8": 2008, "K9": 2009, "L0": 2010, "M0": 2020, "M1": 2021}


def dr_years(entries):
    yrs = set()
    for s in entries or []:
        if "(M1, E24)" in s:
            yrs.add(2021)
            continue
        if "same base P/N" in s or "same P/N" not in s:
            continue
        inner = re.search(r"\(([^)]*)\)", s)
        codes = re.findall(r"\b(K[6-9]|L0|M0|M1)\b", inner.group(1)) if inner else []
        if codes:
            yrs.update(K_CODES[c] for c in codes)
        else:
            yrs.update(expand_years(s.split("(")[0]))
    return sorted(yrs)


def adapt_dr650se(d):
    out = []
    for a in d["assemblies"]:
        rows = []
        for p in a["parts"]:
            notes = p.get("notes") or ""
            appl = {}
            m = re.search(r"BODY COLOR:\s*([0-9A-Z]{3})|applies to bike body colour ([0-9A-Z]{3})", notes)
            if m:
                appl["colourType"] = [m.group(1) or m.group(2)]
            col = None
            if p.get("colour"):
                c = p["colour"]
                col = {"raw": c["code"], "name": c.get("name"), "suffix": c["code"], "composition": c.get("composition")}
            qty, ar = p["qty"], False
            if isinstance(qty, str):
                ar = qty.strip().upper() == "AR"
                qty = None if ar else int(qty)
            rows.append(dict(ref=p["ref"], partNo=p["partNo"], name=p["name"], qty=qty, qtyAR=ar, colour=col,
                             years=dr_years(p.get("years")), appl=appl, notes=notes, verified=p.get("verified"),
                             verification=p.get("verification"), supersededBy=None, subOf=p.get("subOf"),
                             origin="primary"))
        out.append(dict(code=a["code"], title=a["name"], diagram=a.get("diagram"),
                        diagramAlt=[x for x in (a.get("diagrams") or []) if x != a.get("diagram")],
                        sourceUrl=None, markets=None, rows=rows,
                        pageNote="catalogue codes " + ",".join(a.get("catalogueCodes") or []) +
                                 ("; PDF pages " + ",".join(str(x) for x in a.get("pdfPages") or []) if a.get("pdfPages") else "")))
    return out


def adapt_nx650(d, later_years=(1989, 1990, 1991)):
    out = []
    for a in d["assemblies"]:
        rows = []
        for origin, plist in (("primary", a["parts"]), ("later-year", a.get("laterYearPartNumbers") or [])):
            for p in plist:
                yrs = expand_years(p.get("years"))
                if origin == "later-year" and (not yrs or yrs[0] not in later_years):
                    continue  # only rows introduced 1989-91 (same diagram era as 1988-91; target 1991 M)
                notes = p.get("notes") or ""
                appl = parse_serials(notes)
                col = None
                if p.get("colour"):
                    c = p["colour"]
                    col = {"raw": c.get("code"), "name": c.get("name"), "suffix": c.get("suffix")}
                rows.append(dict(ref=p["ref"], partNo=p["partNo"], name=p.get("name") or "", qty=p["qty"], qtyAR=False,
                                 colour=col, years=yrs, appl=appl, notes=notes, verified=p.get("verified"),
                                 verification=p.get("verifiedNote"), supersededBy=parse_superseded(notes),
                                 subOf=None, origin=origin,
                                 srcNote=("laterYearPartNumbers row (England catalogues 1989-91); ref per that year's diagram"
                                          if origin == "later-year" else None),
                                 nameMissing=p.get("name") is None))
        out.append(dict(code=a["code"], title=a["name"], diagram=a.get("diagram"), diagramAlt=[],
                        sourceUrl=a.get("sourceUrl"), markets=None, rows=rows))
    return out


ADAPTERS = {"xr650r": adapt_xr650r, "xr650l": adapt_xr650l, "xt600": adapt_xt600, "dr650se": adapt_dr650se,
            "nx650": adapt_nx650}


# --------------------------------------------------------------------------------------------
# core conversion
# --------------------------------------------------------------------------------------------
def fiche_short(code: str, maker: str, explicit: str | None = None) -> str:
    if explicit:
        return explicit.lower()
    c = code.strip()
    if c.upper().startswith("FIG."):
        return slug(c[4:])
    m = re.match(r"^([A-Za-z]+)[\s_-]*(.*)$", c)
    if not m:
        return slug(c)
    letters, rest = m.group(1), re.sub(r"[\s_-]+", "_", m.group(2)).strip("_")
    return slug(letters + rest)


def split_partno(pn: str, maker: str, colour: dict | None):
    """-> (normalised partNo, partNoBase, colourSuffix)"""
    p = pn.strip().upper()
    if maker == "Honda":
        m = re.match(r"^(\d{5})([0-9A-Z]{3})([0-9A-Z]{3})([A-Z]{2})?$", p)
        if m and "-" not in p:
            p = f"{m.group(1)}-{m.group(2)}-{m.group(3)}" + (m.group(4) or "")
        m = re.match(r"^([0-9A-Z]{5}-[0-9A-Z]{3}-[0-9A-Z]{3})-?([A-Z]{2})$", p)
        if m:
            return p, m.group(1), m.group(2)
        return p, p, None
    if maker == "Yamaha":
        m = re.match(r"^([0-9A-Z]{3}-[0-9A-Z]{5}-[0-9A-Z]{2})-([0-9A-Z]{2})$", p)
        if m:
            return p, m.group(1), (None if m.group(2) == "00" else m.group(2))
        return p, p, None
    if maker == "Suzuki":
        m = re.match(r"^([0-9A-Z]{5}-[0-9A-Z]{5})-([0-9A-Z]{3})$", p)
        if m and colour:
            return p, m.group(1), m.group(2)
        return p, p, None
    return p, p, None


def is_standard(pn: str, maker: str) -> bool:
    if maker in ("Honda", "Yamaha"):
        return pn.startswith("9")  # INDEX.md §1 definition (9xxxx); includes Yamaha 9383R sprocket
    return pn.startswith("09")


class Builder:
    def __init__(self, bike: str):
        self.bike = bike
        self.cfg = BIKES[bike]
        self.maker = self.cfg["maker"]
        self.parts = load_json(RESEARCH / bike / "parts.json")
        self.colours = load_json(RESEARCH / bike / "colours.json")
        self.cat_doc = self.cfg["catalogue"]
        self.warnings: list[str] = []
        self.colour_meta: dict[str, dict] = {}  # code -> {name, nameSource, finish, hex, hexNote, rawCodes}
        self.known_honda = set()
        if bike == "nx650":
            self.known_honda = set(self.colours.get("colourCodeDictionary", {}).keys())

    # ---- colour codes --------------------------------------------------------------------
    def colour_code_for(self, row, partno, suffix, name):
        c = row.get("colour")
        if self.maker == "Honda":
            paint, _gfx = first_honda_code_in_name(name)
            raw = paint or (c or {}).get("raw")
            if raw and "/" in raw:
                raw = next((x for x in raw.split("/") if not x.upper().startswith("TYPE")), None)
            code = honda_code(raw, self.known_honda) if raw else None
            if code:
                self.note_colour(code, raw, (c or {}).get("name"))
            return code
        if self.maker == "Yamaha":
            sfx_names = self.colours.get("colourSuffixCodes", {})
            if suffix and suffix in sfx_names:
                code = "Y-" + suffix
                self.note_colour(code, suffix, sfx_names[suffix].split("(")[0].strip())
                return code
            if c and c.get("name"):
                code = "Y-" + slug(c["name"]).upper().replace("_", "-")
                self.note_colour(code, c["name"], c["name"])
                return code
            return None
        if self.maker == "Suzuki":
            if c and c.get("raw"):
                code = "S-" + c["raw"]
                self.note_colour(code, c["raw"], c.get("name"), composition=c.get("composition"))
                return code
        return None

    def note_colour(self, code, raw, name, composition=None):
        e = self.colour_meta.setdefault(code, {"rawCodes": set(), "name": None, "composition": None})
        if raw:
            e["rawCodes"].add(str(raw))
        if name and not e["name"]:
            e["name"] = name
        if composition and not e["composition"]:
            e["composition"] = composition

    # ---- build ---------------------------------------------------------------------------
    def build(self):
        raw_asms = ADAPTERS[self.bike](self.parts)
        assemblies, items_by_id = [], {}
        name_parsed_family = defaultdict(list)  # Honda std family -> [(d,L, LLL, DD)]
        pending_std = []
        self.origin_counts = Counter()
        for ra in raw_asms:
            short = fiche_short(ra["code"], self.maker, ra.get("ficheShort"))
            title_clean = re.sub(r"\s*\([^)]*\)\s*$", "", ra["title"]) if self.bike != "xt600" else ra["title"]
            aid = f"a_{short}_{slug(title_clean, 40)}"
            group = assembly_group(ra["title"])
            asm = OrderedDict(id=aid, ficheCode=ra["code"], title=ra["title"], group=group)
            if ra.get("diagram"):
                asm["diagram"] = f"research/{self.bike}/{ra['diagram']}"
            if ra.get("diagramAlt"):
                asm["diagramAlt"] = [f"research/{self.bike}/{x}" for x in ra["diagramAlt"]]
            if ra.get("sourceUrl"):
                asm["sourceUrl"] = ra["sourceUrl"]
            asm["catalogue"] = self.cat_doc
            if ra.get("markets"):
                asm["applicability"] = {"markets": ra["markets"]}
            asm["items"] = []
            asm["_short"] = short
            asm["_kit"] = ra["code"] in self.cfg["kitAssemblies"]
            asm["_colourTable"] = bool(ra.get("colourTable"))
            asm["_pageNote"] = ra.get("pageNote")
            # --- ids: group rows by ref
            by_ref = defaultdict(list)
            for r in ra["rows"]:
                by_ref[r["ref"]].append(r)
            last_assy_id = None
            for r in ra["rows"]:
                self.origin_counts[r["origin"]] += 1
                pn, base, sfx = split_partno(r["partNo"], self.maker, r.get("colour"))
                if r.get("colour") and r["colour"].get("suffix") and self.maker == "Honda" and not sfx:
                    sfx = r["colour"]["suffix"]
                refn = slug(r["ref"]) or "x"
                iid = f"{aid}__r{refn}"
                siblings = by_ref[r["ref"]]
                if len(siblings) > 1:
                    alt = None
                    sfxs = [split_partno(s["partNo"], self.maker, s.get("colour"))[2] for s in siblings]
                    if sfx and len(set(sfxs)) == len(sfxs) and all(sfxs):
                        alt = sfx.lower()
                    else:
                        alt = slug(pn)
                    iid = f"{iid}_{alt}"
                k = 2
                base_iid = iid
                while iid in items_by_id:
                    iid = f"{base_iid}_{k}"
                    k += 1
                name = r["name"] or ""
                it = OrderedDict(id=iid, ref=r["ref"], partNo=pn, partNoBase=base, colourSuffix=sfx)
                it["colourCode"] = self.colour_code_for(r, pn, sfx, name)
                it["oemName"] = name
                it["qty"] = r["qty"]
                if r.get("qtyAR"):
                    it["qtyAR"] = True
                std = is_standard(pn, self.maker)
                it["isStandardPart"] = std
                # componentOf (Suzuki dot-prefix rows -> preceding non-component row)
                comp = None
                if r.get("subOf"):
                    comp = last_assy_id
                else:
                    last_assy_id = iid
                it["componentOf"] = comp
                it["kitOf"] = None
                # applicability
                appl = OrderedDict()
                if r.get("years"):
                    appl["years"] = r["years"]
                for k2 in ("markets", "frameSerial", "engineSerial", "engineType", "colourType"):
                    if r["appl"].get(k2):
                        appl[k2] = r["appl"][k2]
                notes = r.get("notes") or ""
                if notes:
                    appl["note"] = notes[:400]
                if appl:
                    it["applicability"] = appl
                if r.get("supersededBy"):
                    it["supersededBy"] = r["supersededBy"]
                if r.get("verified") is not None:
                    it["verified"] = r["verified"]
                if r.get("verification"):
                    it["verification"] = str(r["verification"])[:300]
                note = r.get("srcNote")
                if r.get("nameMissing"):
                    note = ((note + "; ") if note else "") + "description missing in source catalogue"
                if pn != r["partNo"].strip().upper():
                    note = ((note + "; ") if note else "") + f"part no. as printed: {r['partNo']}"
                it["src"] = src(doc=(("CMSNL-NX650-ENG-1989-99" if r["origin"] == "later-year" else self.cat_doc)),
                                page=ra["code"], note=note)
                # stdSpec
                kind = std_kind(name) if name else None
                if kind:
                    dims, desig, how = parse_name_dims(name, kind)
                    if not dims and not desig and self.maker == "Honda" and kind.startswith(("bearing", "other-bearing")):
                        dz = honda_bearing_decode(pn)
                        if dz:
                            kind, desig, how = "bearing-ball", dz, "honda-bearing"
                            dims = dict(zip(("d", "D", "B"), ISO15[dz]))
                    if not dims and not desig and self.maker == "Yamaha" and std:
                        yz = yamaha_decode(pn, kind)
                        if yz:
                            dims, how = yz[1], "yamaha-" + yz[0]
                if kind and (std or dims or desig):
                    if kind == "other-bearing":
                        kind = "bearing-ball" if desig and desig in ISO15 else ("other" if not dims else "bearing-needle" if "NEEDLE" in name.upper() else "other")
                    spec = OrderedDict(kind=kind)
                    spec.update(dims)
                    if desig:
                        spec["designation"] = desig
                    if how == "honda-bearing":
                        snote = (f"kind from OEM name '{name}'; designation {desig} decoded from Honda standard bearing part no. 961x0-NNNN0 "
                                 f"(same rule as research/xr650l/dimensions.json partsbook entries); d/D/B from ISO 15 (derived)")
                    elif how and how.startswith("yamaha-"):
                        snote = (f"kind from OEM name '{name}'; size decoded from Yamaha standard part-number family {how[7:]} "
                                 f"(digits 7-8 = thread/bore dia, 9-11 = length) - NOT validated against printed sizes (derived, unverified)")
                    elif how == "iso15":
                        snote = f"designation '{desig}' parsed from OEM name '{name}'; d/D/B from ISO 15 boundary dimensions (derived)"
                    elif how == "name-oring":
                        snote = f"parsed from OEM name '{name}' (o-ring: d = ID, B = cross-section = smaller value)"
                    elif how == "name-truncated":
                        snote = f"parsed from truncated OEM name '{name}' (length cut off in source)"
                    elif how:
                        snote = f"parsed from OEM name '{name}'"
                    else:
                        snote = f"kind from OEM name '{name}'; no size in name"
                    spec["src"] = src(doc=it["src"]["doc"], page=ra["code"], note=snote)
                    it["stdSpec"] = spec
                    fam = pn_family(pn) if self.maker == "Honda" else None
                    if fam and "d" in dims and "L" in dims and how == "name":
                        name_parsed_family[fam[0]].append((dims["d"], dims["L"], fam[1], fam[2]))
                    if fam and not ("d" in dims) and kind in FASTENER_KINDS:
                        pending_std.append((it, fam))
                it["_row"] = r
                it["_asm"] = asm
                items_by_id[iid] = it
                asm["items"].append(it)
            assemblies.append(asm)
        self.assemblies, self.items = assemblies, items_by_id
        self.honda_family_rules = name_parsed_family
        self._pending_std = pending_std
        return self

    # ---- Honda std part-number family decode (validated) ---------------------------------
    def apply_family_decode(self, rules):
        n = 0
        for it, (fam, dd, lll) in self._pending_std:
            rule = rules.get(fam)
            if not rule:
                continue
            scale, nsamp = rule
            spec = it["stdSpec"]
            spec["d"] = dd
            if it["stdSpec"]["kind"] not in ("nut", "nut-flange", "nut-u", "washer", "circlip", "clip"):
                spec["L"] = num(str(lll / scale))
            spec["src"]["note"] = (f"kind from OEM name '{it['oemName']}'; size decoded from Honda standard part-number family "
                                   f"{fam} (d = digits 6-7, L = digits 8-10 / {scale}); rule validated against {nsamp} name-parsed rows, 0 mismatches (derived)")
            n += 1
        return n

    # ---- kits, alternatives ---------------------------------------------------------------
    def link_kits_and_alternatives(self):
        groups = []
        for asm in self.assemblies:
            items = asm["items"]
            if asm["_kit"]:
                kits = [i for i in items if re.search(r"\bKIT\b|GASKET SET", i["oemName"].upper())]
                for i in items:
                    if i in kits:
                        continue
                    k = next((x for x in kits if x["ref"] == i["ref"]), kits[0] if kits else None)
                    if k:
                        i["kitOf"] = k["id"]
                continue
            if asm["_colourTable"]:
                continue
            by_base = defaultdict(list)
            for i in items:
                if i["componentOf"] is not None and self.maker != "Suzuki":
                    continue
                key = re.split(r"-", i["ref"])[0] if (self.maker == "Suzuki" and "-" in i["ref"]) else i["ref"]
                by_base[key].append(i)
            for key, mem in by_base.items():
                if len(mem) < 2:
                    continue
                # exact duplicate rows (same part no., same applicability): same qty -> duplicate listing,
                # different qty -> separate positions; neither is an alternative
                reps, seen = [], {}
                for m in mem:
                    ap = {k: v for k, v in (m.get("applicability") or {}).items() if k != "note"}
                    k2 = (m["partNo"], json.dumps(ap, sort_keys=True))
                    if k2 in seen:
                        first = seen[k2]
                        if first["qty"] == m["qty"]:
                            m["_dupOf"] = first["id"]
                        else:
                            m["_separatePosition"] = True
                            first["_separatePosition"] = True
                        continue
                    seen[k2] = m
                    reps.append(m)
                reps = [m for m in reps if not m.get("_separatePosition")]
                # later-year rows (nx650) join a group only if they look like the same component
                prim = [m for m in reps if m["_row"]["origin"] != "later-year"]
                if prim:
                    def compat(m):
                        if m["_row"]["origin"] != "later-year":
                            return True
                        w = lambda x: re.split(r"[ ,.*]", (x["oemName"] or "").upper())[0][:5]
                        return any(m["partNo"][:3] == p["partNo"][:3] or (w(m) and w(m) == w(p)) for p in prim)
                    for m in reps:
                        if not compat(m):
                            m["_separatePosition"] = True
                    reps = [m for m in reps if compat(m)]
                mem = reps
                if len(mem) < 2:
                    continue
                axis = self.alt_axis(mem)
                gid = f"{asm['id']}__r{slug(key)}"
                g = OrderedDict(id=gid, members=[m["id"] for m in mem], axis=axis)
                d = self.pick_default(mem)
                if d:
                    g["default"] = d["id"]
                groups.append(g)
                for m in mem:
                    m["_group"] = g
            # nx650: a later-year row whose diagram ref was renumbered (e.g. 1991 52100-MW2-780ZA at ref 5 vs
            # 52100-MN9-000ZA at ref 4) joins the primary position with the same 5-digit part family, when that
            # family occurs at exactly one primary ref in the assembly (standard 9xxxx parts excluded)
            for m in items:
                if m["_row"]["origin"] != "later-year" or m.get("_group") or m.get("_dupOf") \
                        or m["partNo"].startswith("9"):
                    continue
                prim = [p for p in items if p["_row"]["origin"] != "later-year" and p["partNo"][:5] == m["partNo"][:5]]
                refs = {p["ref"] for p in prim}
                if len(refs) != 1 or m["ref"] in refs:
                    continue
                tgt = next(iter(refs))
                g = next((p["_group"] for p in prim if p.get("_group")), None)
                if g is None:
                    g = OrderedDict(id=f"{asm['id']}__r{slug(tgt)}", members=[p["id"] for p in prim], axis="")
                    for p in prim:
                        p["_group"] = g
                    groups.append(g)
                g["members"].append(m["id"])
                m["_group"] = g
                m.pop("_separatePosition", None)
                m["_renumberedRef"] = tgt
                mem = [x for x in items if x.get("_group") is g]
                g["axis"] = self.alt_axis(mem)
                d = self.pick_default(mem)
                if d:
                    g["default"] = d["id"]
        self.alt_groups = groups

    def alt_axis(self, mem):
        def a(m, k):
            return tuple(m.get("applicability", {}).get(k) or ())
        sfx = [m["colourSuffix"] or m["colourCode"] for m in mem]
        if len({tuple(m.get("applicability", {}).get("colourType") or ()) for m in mem}) > 1 or \
                (any(sfx) and len(set(sfx)) > 1):
            return "colour"
        if len({a(m, "engineType") for m in mem}) > 1:
            return "engineType"
        if len({a(m, "markets") for m in mem}) > 1:
            return "market"
        if any(m.get("supersededBy") in {x["partNo"] for x in mem} for m in mem):
            return "supersession"
        if any("superseded" in (m.get("applicability", {}).get("note") or "") for m in mem):
            return "supersession"
        if len({a(m, "frameSerial") + a(m, "engineSerial") for m in mem}) > 1:
            return "year"  # serial split = production-date split (no 'serial' axis in schema)
        yrs = [set(m.get("applicability", {}).get("years") or ()) for m in mem]
        if any(yrs) and len({tuple(sorted(y)) for y in yrs}) > 1:
            return "year"
        names = [m["oemName"] for m in mem]
        if len(set(names)) > 1:
            return "size"
        return "supersession"

    def variant_ok(self, item, variant):
        ap = item.get("applicability") or {}
        for k in ("years", "markets", "engineType", "colourType"):
            if k in ap and k in variant:
                vv = variant[k] if isinstance(variant[k], list) else [variant[k]]
                if not set(ap[k]) & set(vv):
                    return False
        asm_ap = item["_asm"].get("applicability") or {}
        if "markets" in asm_ap and "markets" in variant and not set(asm_ap["markets"]) & set(variant["markets"]):
            return False
        return True

    def pick_default(self, mem):
        v = next(x for x in self.cfg["variants"] if x["id"] == self.cfg["defaultVariant"])
        ok = [m for m in mem if self.variant_ok(m, v)]
        if self.bike == "xt600":
            ok = [m for m in ok if m["_row"].get("appliesToTarget")] or ok
        return (ok or mem)[0]

    # ---- colour codes ---------------------------------------------------------------------
    def colour_records(self, extra_codes: dict):
        for code, (name, raw) in extra_codes.items():
            self.note_colour(code, raw, name)
        recs = []
        for code in sorted(self.colour_meta):
            e = self.colour_meta[code]
            name, ns, finish, hexv, hexnote = self.describe_colour(code, e)
            r = OrderedDict(code=code, rawCodes=sorted(e["rawCodes"]), maker=self.maker if not code.startswith("GEN-") else "generic")
            if name:
                r["name"] = name
            if ns:
                r["nameSource"] = ns
            r["finish"] = finish
            r["approxHex"] = hexv
            r["hexSource"] = {"tag": "estimated", "note": hexnote}
            r["material"] = material_for(finish, hexv)
            recs.append(r)
        return recs

    def describe_colour(self, code, e):
        name = e.get("name")
        ns = src(doc=self.cat_doc, note="colour code/name printed in the parts catalogue")
        hexv, hexnote = None, None
        if self.bike == "xr650r":
            for c in self.colours.get("colourCodes", []):
                if honda_code(c["code"]) == code or c["code"] == code:
                    name = c.get("name") or name
                    if c.get("approxHex"):
                        hexv = c["approxHex"]
                        hexnote = "research/xr650r/colours.json approxHex: " + (c.get("approxHexSource", {}).get("note") or "visual approximation")
        if self.bike == "xr650l":
            for c in self.colours.get("colourCodes", []):
                if honda_code(c["code"]) == code and c.get("name"):
                    name = c["name"]
                    ns = src(url=c["source"]["url"], note=c["source"].get("note"))
        if self.bike == "nx650":
            dct = self.colours.get("colourCodeDictionary", {})
            if code in dct:
                if dct[code].get("name"):
                    name = dct[code]["name"]
                    ns = src(url=dct[code]["source"] if dct[code].get("source", "").startswith("http") else None,
                             doc=None if dct[code].get("source", "").startswith("http") else "CMSNL-NX650-1989K-USA",
                             note=dct[code].get("sourceType"))
                else:
                    ns = src(doc=self.cat_doc, note=dct[code].get("note") or "name not found")
        if self.bike == "dr650se":
            raw = code[2:]
            chart = self.colours["colourCharts"]["M1_2021_E24"]
            if raw in chart["codes"]:
                name = chart["codes"][raw]
                ns = src(url="https://archive.org/details/suzuki-dr-650-s-se-all-manuals", note="M1 2021 E24 parts catalogue COLOR CHART (PDF p.383)")
            elif raw in chart.get("combinations", {}):
                name = ",".join(x["code"] for x in chart["combinations"][raw]) + " (multi-colour code)"
                ns = src(url="https://archive.org/details/suzuki-dr-650-s-se-all-manuals", note="M1 2021 E24 COLOR CHART combinations")
        if self.bike == "xt600" and code.startswith("Y-"):
            hints = self.colours.get("renderHintsEstimatedRGB", {})
            key_name = (name or "").upper().replace(" ", "_").replace("-", "_")
            cands = [k for k in hints if k != "note" and (k == key_name or k.startswith(key_name + "_") or key_name.startswith(k))]
            if name and "DAIDO" in name.upper():
                cands = ["DAIDO_GOLD_ANODISED"]
            if name and "UNI" in name.upper() and "CHROME" in name.upper():
                cands = []
            if cands:
                hexv = hints[cands[0]]
                hexnote = f"research/xt600/colours.json renderHintsEstimatedRGB.{cands[0]} (estimated from colour name, not Yamaha paint data)"
            ns = src(doc=self.cat_doc, note="colour name printed against the part in the fiche / colour-suffix legend")
        composition = e.get("composition")
        finish = finish_for(code, name or "", self.maker)
        if not hexv:
            basis = name or code
            if composition:
                basis = composition[0].get("name") or basis
            hexv, how = keyword_hex(basis, code)
            hexnote = how
        if composition:
            hexnote += "; multi-colour decal/emblem code (" + ",".join(c["code"] for c in composition) + "): material = first component, real artwork is a texture"
        return name, ns, finish, hexv, hexnote

    # ---- schemes ---------------------------------------------------------------------------
    def build_schemes(self):
        b = self.bike
        groups = [g for g in self.alt_groups if g["axis"] == "colour"]
        items = self.items
        schemes, extra_codes = [], {}

        def pick_by(pred, prefer=None):
            picks = OrderedDict()
            for g in groups:
                mem = [items[m] for m in g["members"]]
                ok = [m for m in mem if pred(m)]
                if prefer:
                    ok2 = [m for m in ok if prefer(m)]
                    ok = ok2 or ok
                if len(ok) >= 1:
                    picks[g["id"]] = ok[0]["id"]
            return picks

        if b == "xr650r":
            c = self.colours
            decals = [i["id"] for a in self.assemblies if a["ficheCode"] == "F-30-4" for i in a["items"]]
            schemes.append(OrderedDict(
                id="2000_2007_all_fighting_red", label="2000-2007 Fighting Red R-134 plastics, Ross White NH-196 covers, Accurate Silver NH-146M frame (only scheme offered)",
                variantFilter={"years": list(range(2000, 2008))},
                picks=pick_by(lambda m: 2004 in (m.get("applicability", {}).get("years") or [2004])),
                slots={"paint_body": "R-134", "paint_frame": "NH-146M", "plastic_trim": "NH-196"},
                decals={"atlas": "decals/xr650r_2004_type1.png", "items": decals},
                gltfVariant="2000_2007_all_fighting_red",
                src=[src(doc="PC-USA-2004", page="COLOR1..COLOR7", note="colour tables '00-'06; research/xr650r/colours.json"),
                     src(doc="SUNCITY-AU-2004", note="colour codes printed in part names")],
                confidence="oem-partial"))
        elif b == "xr650l":
            schemes.append(OrderedDict(
                id="2000_2021_us_fighting_red", label="2000-2021 Fighting Red R-134 (2006 colour table), Accurate Silver NH-146M frame - lead decision until E4 is resolved",
                variantFilter={"years": list(range(2000, 2022))},
                picks=pick_by(lambda m: True, prefer=lambda m: m["colourCode"] in ("R-134", "NH-146M", "NH-1") or 2006 in (m.get("applicability", {}).get("years") or [])),
                slots={"paint_body": "R-134", "paint_frame": "NH-146M"},
                gltfVariant="2000_2021_us_fighting_red",
                src=[src(doc="CMSNL-XR650L-2006-USA", page="COLOR1..COLOR6", note="colour tables '01-'06 all R134; COLOR6 transcribed"),
                     src(doc="HONDANEWS-XR650L", note="press sheets 2008-2021 'Color: Red'")],
                confidence="oem-partial"))
            schemes.append(OrderedDict(
                id="1993_1999_us_shasta_white", label="1993-1999 Shasta White NH-138 (frame NH-333, name unknown) - parts from COLOR1-1993 table, outside the 2006 BOM",
                variantFilter={"years": list(range(1993, 2000))},
                picks=OrderedDict(), slots={"paint_body": "NH-138", "paint_frame": "NH-333"},
                gltfVariant="1993_1999_us_shasta_white",
                src=[src(doc="CMSNL-XR650L-1998-USA", page="COLOR1..COLOR7", note="base colour NH138 every year 93-99; frame FRAME BODY*NH333* (1998 F 29)")],
                confidence="oem-partial"))
        elif b == "xt600":
            spec = [("1988_eu_white_firered", "B", "1987-89 colour type B 0036 WHITE: Clean White bodywork, Fire Red frame, Chappy Red seat, Daido gold rims (target)",
                     {"paint_body": "Y-WHITE", "paint_frame": "Y-FH", "seat": "Y-CHAPPY-RED", "rim": "Y-DAIDO-GOLD"}),
                    ("1987_eu_yamaha_black", "A", "1987-89 colour type A 0033 YAMAHA BLACK: black bodywork, Fire Red frame, Chappy Red seat",
                     {"paint_body": "Y-YAMAHA-BLACK", "paint_frame": "Y-FH", "seat": "Y-CHAPPY-RED", "rim": "Y-DAIDO-GOLD"}),
                    ("1987_eu_faraway_blue", "C", "1987-89 colour type C 00NJ FARAWAY BLUE: blue bodywork, Radical White frame parts, Pastel Blue seat",
                     {"paint_body": "Y-FARAWAY-BLUE", "paint_frame": "Y-UJ", "seat": "Y-PASTEL-BLUE", "rim": "Y-DAIDO-GOLD"})]
            for sid, ct, label, slots in spec:
                schemes.append(OrderedDict(
                    id=sid, label=label, variantFilter={"colourType": [ct]},
                    picks=pick_by(lambda m, ct=ct: ct in (m.get("applicability", {}).get("colourType") or [ct])),
                    slots=slots, gltfVariant=sid,
                    src=[src(doc="CMSNL-2KF-EUR87", page="0001 preface, 0018-0034", note="colour types A/B/C and per-part colour notes")],
                    confidence="oem"))
            extra_codes.update({"Y-WHITE": ("WHITE", "0036"), "Y-YAMAHA-BLACK": ("YAMAHA BLACK", "0033"),
                                "Y-FARAWAY-BLUE": ("FARAWAY BLUE", "00NJ"), "Y-DAIDO-GOLD": ("DAIDO/GOLD", "DAIDO/GOLD"),
                                "Y-BLUISH-GREEN-SOLID-1": ("BLUISH GREEN SOLID 1", "00D8"), "Y-P0": ("DEEP VIOLET SOLID 1", "P0")})
            schemes.append(OrderedDict(
                id="1989_che_fra_bluish_green", label="1989 2WJ2 (CH) / 3PW1 (F): Bluish Green Solid 1 bodywork, Deep Violet frame - parts from 1989 catalogues, outside this BOM",
                variantFilter={"years": [1989]}, picks=OrderedDict(),
                slots={"paint_body": "Y-BLUISH-GREEN-SOLID-1", "paint_frame": "Y-P0", "rim": "Y-DAIDO-GOLD"},
                gltfVariant="1989_che_fra_bluish_green",
                src=[src(doc="CMSNL-2WJ2-CHE89", page="0001"), src(doc="CMSNL-3PW1-FRA89", page="0001")], confidence="oem-partial"))
        elif b == "dr650se":
            for code, nm in (("30H", "white"), ("019", "black")):
                sid = f"2021_e24_{nm}_{code.lower()}"
                schemes.append(OrderedDict(
                    id=sid, label=f"2021 M1 E24 body colour {code} ({'Solid Special White No.2' if code == '30H' else 'Solid Black'}), Met. Thunder Gray No.2 frame",
                    variantFilter={"years": [2021]},
                    picks=pick_by(lambda m, code=code: code in (m.get("applicability", {}).get("colourType") or [code])),
                    slots={"paint_body": "S-" + code, "paint_frame": "S-YPT"}, gltfVariant=sid,
                    src=[src(doc="SUZ-PC-M1-E24", page="COLOR CHART p.383; BODY COLOR notes", note="perPartAllocation_M1_2021 in research/dr650se/colours.json")],
                    confidence="oem"))
            seen = {"2021_30h", "2021_019"}
            for e in self.colours.get("modelYearColours", []):
                yrs = expand_years(str(e["year"]))
                for bc in e.get("bodyColours", []):
                    m = re.match(r"^([0-9A-Z]{3})\b", bc.get("code") or "")
                    inferred = ""
                    if not m and not bc.get("code") and (bc.get("name") or "").strip().lower() == "black":
                        # 2017 (L7) lists a plain "Black" with no code: every other black DR650SE year is 019 Solid
                        # Black (M1 colour chart, K7-L0 / K9 catalogues) -> 019, flagged inferred in the label
                        m = re.match(r"^(019)$", "019")
                        inferred = " [code inferred: plain 'Black' without a code = 019 Solid Black, the code of every other black DR650SE year]"
                    if not m:
                        continue
                    code = m.group(1)
                    key = f"{yrs[0] if yrs else e['year']}_{code.lower()}"
                    if key in seen or not yrs:
                        continue
                    seen.add(key)
                    sid = f"{yrs[0]}_{yrs[-1]}_{code.lower()}" if len(yrs) > 1 else f"{yrs[0]}_{code.lower()}"
                    url = e.get("source") or ""
                    conf = "enthusiast" if "suzukicycles.org" in url else "oem-partial"
                    schemes.append(OrderedDict(
                        id=sid, label=f"{e['year']} ({e.get('code')}) body colour {code} {bc.get('name')} - slots only (no per-part allocation in BOM){inferred}",
                        variantFilter={"years": yrs}, picks=OrderedDict(), slots={"paint_body": "S-" + code},
                        gltfVariant=sid, src=[src(url=url, note=e.get("note"))] if url.startswith("http") else [src(doc="SUZUKICYCLES-ORG")],
                        confidence=conf))
                    extra_codes.setdefault("S-" + code, (bc.get("name"), code))
        elif b == "nx650":
            cur = {s["id"]: s for s in self.colours["curatedSchemes"]}

            def pns(sch):
                txt = json.dumps(sch["parts"])
                return set(re.findall(r"\b\d{5}-[0-9A-Z]{3}-\d{3}Z[A-Z]\b", txt))
            spec = [
                ("1988_eu_type1_red", "1988-J-EU-TYPE1-red", [1988, 1989], ["R-134", "NH-146M", "NH-105", "R-85L"],
                 "1988-89 Europe TYPE1: Fighting Red R-134 bodywork and frame, Accurate Silver swingarm, gold rims",
                 {"paint_body": "R-134", "paint_frame": "R-134", "paint_swingarm": "NH-146M", "seat": "R-85L", "hub": "NH-105", "rim": "GEN-GOLD-ANODISED"}, "oem"),
                ("1988_eu_type2_black", "1988-J-EU-TYPE2-black", [1988, 1989], ["NH-1", "NH-146M", "NH-1L"],
                 "1988-89 Europe TYPE2: Black NH-1 bodywork and frame, Accurate Silver fork/swingarm",
                 {"paint_body": "NH-1", "paint_frame": "NH-1", "paint_swingarm": "NH-146M", "seat": "NH-1L"}, "oem-partial"),
                ("1988_eu_type3_blue", "1988-J-EU-TYPE3-blue", [1988, 1989], ["PB-198", "NH-146M", "PB-27L"],
                 "1988-89 Europe TYPE3: Neo Blue PB-198 bodywork and frame, Accurate Silver fork/swingarm",
                 {"paint_body": "PB-198", "paint_frame": "PB-198", "paint_swingarm": "NH-146M", "seat": "PB-27L"}, "oem-partial"),
                ("1988_89_us_astro_blue", "1988-89-USA-astro-blue", [1988, 1989], ["B-123M-U", "NH-146M", "B-72L", "NH-129M"],
                 "1988-89 USA: Astro Blue Metallic-U bodywork, Accurate Silver frame (US parts not in this England BOM)",
                 {"paint_body": "B-123M-U", "paint_frame": "NH-146M", "paint_swingarm": "NH-146M", "seat": "B-72L", "hub": "NH-129M", "exhaust_finish": "NH-106"}, "oem-partial"),
                ("1991_m_eu_white_blue", "1991-M-EU-white-blue", [1991], ["NH-196", "PB-198", "NH-146M", "NH-1", "PB-27L", "NH-105"],
                 "1991 (M) Europe: Ross White NH-196 bodywork, Neo Blue PB-198 frame, blue PB-27L seat, gold rims - target (MW2 parts)",
                 {"paint_body": "NH-196", "paint_frame": "PB-198", "paint_swingarm": "NH-146M", "seat": "PB-27L", "hub": "NH-105", "rim": "GEN-GOLD-ANODISED"}, "photo"),
            ]
            for sid, cid, yrs, codes, label, slots, conf in spec:
                sch = cur[cid]
                want = pns(sch)
                picks = OrderedDict()
                for g in groups:
                    mem = [items[m] for m in g["members"]]
                    inyr = [m for m in mem if set(m.get("applicability", {}).get("years") or yrs) & set(yrs)]
                    exact = [m for m in inyr if m["partNo"] in want]
                    if exact:
                        picks[g["id"]] = exact[0]["id"]
                        continue
                    for cd in codes:
                        hit = [m for m in inyr if m["colourCode"] == cd]
                        if hit:
                            picks[g["id"]] = hit[0]["id"]
                            break
                missing = sorted(p for p in want if not any(i["partNo"] == p for i in items.values()))
                if missing:
                    self.warnings.append(f"scheme {sid}: part numbers named in colours.json not in catalogue: {', '.join(missing)}")
                schemes.append(OrderedDict(
                    id=sid, label=label, variantFilter={"years": yrs}, picks=picks, slots=slots, gltfVariant=sid,
                    src=[src(doc="CMSNL-NX650-1988J-ENG" if 1991 not in yrs else "CMSNL-NX650-1991M-ENG",
                             note="research/nx650/colours.json curatedSchemes['" + cid + "']: " + sch.get("evidence", "")[:200])],
                    confidence=conf))
                for k, v in slots.items():
                    extra_codes.setdefault(v, (None, v))
            extra_codes["GEN-GOLD-ANODISED"] = ("gold anodised rim (from model photo; rim part nos. carry no colour code)", "gold")
        for s in schemes:
            for k, v in s["slots"].items():
                if v not in self.colour_meta and v not in extra_codes:
                    extra_codes[v] = (None, v.split("-", 1)[-1] if v[:2] in ("S-", "Y-") else v)
        self.schemes = schemes
        return extra_codes


# --------------------------------------------------------------------------------------------
# colour helpers
# --------------------------------------------------------------------------------------------
HEX_KEYWORDS = [  # (regex on colour name/code, hex, label) - estimated render values only
    (r"FIGHTING RED|R-134\b|EXTREME RED", "#C8102E", "red (same estimate as research/xr650r R134)"),
    (r"MAROON", "#6B1A26", "maroon"),
    (r"DARING RED|\bRED\b", "#B3121F", "red"),
    (r"MATT|MATTE|LOW GLOSS|50% GLOSS|SEMI", "#1C1C1C", "low-gloss black"),
    (r"HEAT RESIST", "#1A1A1A", "heat-resistant black"),
    (r"BLACK|NH-1\b|NH-1L|\b019\b", "#111111", "black"),
    (r"ROSS WHITE|NH-196", "#F2F2EE", "white (same estimate as research/xr650r NH196)"),
    (r"SHASTA WHITE|SPECIAL WHITE|\bWHITE\b|30H", "#F2F2EE", "white"),
    (r"NATURAL", "#E6E1D3", "natural plastic"),
    (r"ACCURATE SILVER|NH-146M", "#B5B8BB", "silver (same estimate as research/xr650r NH146M)"),
    (r"SILVER|CHROME", "#B8BBBE", "silver"),
    (r"IRON GR|THUNDER GR|THUNDER GLAY|MAX GREY|GRAY|GREY|GLAY", "#6E7073", "grey"),
    (r"GOLD", "#C9A13B", "gold (same estimate as research/xt600 DAIDO_GOLD_ANODISED)"),
    (r"YELLOW", "#F2C200", "yellow"),
    (r"PASTEL BLUE|LIGHT BLUE", "#7FA7D9", "light blue"),
    (r"BLUE|PB-", "#1F4E9C", "blue"),
    (r"GREEN", "#1E8C8A", "green"),
    (r"VIOLET|PURPLE", "#4B2A6B", "violet"),
]


def keyword_hex(name: str, code: str):
    basis = f"{name or ''} {code}".upper()
    for rx, h, lab in HEX_KEYWORDS:
        if re.search(rx, basis):
            return h, f"keyword estimate by build_catalog.py from colour name/code '{(name or code)}' -> {lab}; no OEM RGB exists (INDEX §10.7)"
    return "#808080", f"PLACEHOLDER neutral grey: colour name for '{code}' unknown in research; no OEM RGB exists - replace after photo check"


def finish_for(code: str, name: str, maker: str) -> str:
    n = (name or "").upper()
    if re.search(r"LTHR|LEATHER", n) or re.match(r"^[A-Z]+-\d+L$", code):
        return "vinyl-grain"
    if "ANODIS" in n or "DAIDO" in n or code == "GEN-GOLD-ANODISED":
        return "anodised"
    if "UNI" in n and "CHROME" in n:
        return "black-zinc"
    if "ELECTRODEPOSITION" in n or code == "Y-R4":
        return "semi-gloss"
    if re.search(r"MATT|LOW GLOSS|50% GLOSS|HEAT RESIST", n) or code in ("NH-105", "NH-106", "S-291", "Y-98"):
        return "matte" if "MATT" in n else "semi-gloss"
    if re.search(r"NATURAL", n):
        return "natural-alloy" if "UNPAINT" in n else "gloss"
    if re.search(r"\bPRL\b|PEARL", n):
        return "pearl"
    if re.search(r"\bCDY\b|CANDY", n):
        return "candy"
    if re.search(r"\bMET\b|METALLIC|METALIC", n) or re.match(r"^(NH|B|PB|R|G|YR|RP)-\d+M", code):
        return "metallic"
    if "SILVER" in n and maker != "Honda":
        return "metallic"
    return "gloss"


def material_for(finish: str, hexv: str):
    presets = {  # PBR render presets (methodology §3.4); not measured values
        "gloss": (0.0, 0.3, 1.0, 0.05), "metallic": (0.5, 0.35, 1.0, 0.05), "pearl": (0.4, 0.3, 1.0, 0.05),
        "candy": (0.6, 0.25, 1.0, 0.03), "semi-gloss": (0.0, 0.5, 0.3, 0.3), "matte": (0.0, 0.8, None, None),
        "anodised": (0.8, 0.35, None, None), "chrome": (1.0, 0.05, None, None), "natural-alloy": (1.0, 0.4, None, None),
        "black-zinc": (0.7, 0.45, None, None), "rubber": (0.0, 0.9, None, None), "vinyl-grain": (0.0, 0.7, None, None),
        "clear": (0.0, 0.1, None, None)}
    m, r, cc, ccr = presets[finish]
    out = OrderedDict(baseColor=hexv, metalness=m, roughness=r)
    if cc is not None:
        out["clearcoat"] = cc
        out["clearcoatRoughness"] = ccr
    return out


# --------------------------------------------------------------------------------------------
# bindings skeleton (stage 0.4) - heuristic defaults
# --------------------------------------------------------------------------------------------
ABBR = {"FR": "front", "RR": "rear", "R": "r", "L": "l", "RH": "r", "LH": "l", "RIGHT": "r", "LEFT": "l",
        "CYLIN": "cylinder", "CYLN": "cylinder", "CYL": "cylinder", "BRG": "bearing", "SPG": "spring",
        "GSKT": "gasket", "WASH": "washer", "FLG": "flange", "FLANG": "flange", "SOC": "socket", "COMP": "",
        "ASSY": "", "ASS": "", "AS": "", "SUB": "", "SET": "", "A": "a", "B": "b", "NAS": "", "WL": "",
        "STRG": "steering", "HAN": "handle", "CRA": "crankcase", "CRANKC": "crankcase", "PL": "plate",
        "ENG": "engine", "TERM": "terminal", "SPL": "special", "DISCONTINUED": "", "NSHF": "", "PNL": "panel",
        "MOUL": "moulding", "CUSH": "cushion", "OI": "oil", "FL": "fuel", "STRAINR": "strainer", "STRN": "strainer"}
INTERNAL_ASM = r"CRANKSHAFT|PISTON|TRANSMISSION|SHIFT DRUM|SHIFT CAM|GEARSHIFT DRUM|GEAR SHIFT|BALANCER|CAM CHAIN|CAMSHAFT|" \
               r"VALVE\b|OIL PUMP|STARTING CLUTCH|STARTER CLUTCH|CLUTCH|KICK STARTER|STARTER\b|WATER PUMP|GENERATOR|ALTERNATOR|MAGNETO|SHIFT SHAFT|SHIFT CAM"
EXTERIOR_NAME = r"\bCOVER\b|\bCAP\b|\bPLUG\b|\bARM\b|\bPEDAL\b|\bLEVER\b(?!.*CLUTCH LIFTER)|\bBOLT\b|\bSCREW\b|\bGUIDE,?\s*CHAIN|\bWINDOW|\bGAUGE|\bCOVER\b"
CARB_INTERNAL = r"\bJET\b|NEEDLE|FLOAT|DIAPHRAGM|\bSPRING\b|PISTON|\bVALVE\b|PLUNGER|O-?RING|\bSEAT\b|\bWASHER\b|GASKET|SCREEN|FILTER"
TEXTURE_NAME = r"\bLABEL|\bSTRIPE|\bMARK\b|\bMARK,|\bEMBLEM|\bGRAPHIC|\bTAPE SET|\bDECAL|\bSTICKER|\bTAPE,|\bTAPE\b(?!.*GUARD)|\bPLATE,?\s*CAUTION|\bCAUTION\b"
TOOL_NAME = r"WRENCH|SPANNER|PLIER|SCREWDRIVER|DRIVER|\bTOOL\b|\bBAG\b|SOCKET WRENCH|BAR,|HANDLE,?\s*SCREW|EXTENSION|KEY,?\s*HEX|HEX KEY|\bROD\b"
RUNTIME_NAME = r"\bSPOKE|\bCHAIN\b(?!.*(CAM|GUIDE|SLIDER|ADJUST|CASE|TENSION|ROLLER|PUSHER|SLIPPER|JOINT|PLATE|CLIP))|\bCABLE\b(?!.*(CLAMP|GUIDE|CLIP|HOLDER|BAND|STAY))|" \
               r"\bHOSE\b(?!.*(CLAMP|CLIP|JOINT|BAND))|\bHARNESS\b(?!.*(BAND|CLIP|CLAMP|HOLDER|GUIDE))|\bWIRE\b(?!.*(BAND|GUARD|CLIP|HOLDER))|\bCORD\b|\bTUBE\b(?!.*(TIRE|TYRE|INNER|FR\.?\s*TIRE|RR\.?\s*TIRE|FORK|BALANCE|SLIDER|COMP\.?,?\s*FORK|STEERING|HEAD))"
ELEC_BOX = r"\bCDI\b|\bICM\b|IGNITION (COIL|CONTROL)|\bCOIL\b|REGULATOR|RECTIFIER|\bRELAY\b|\bUNIT\b|\bHORN\b|\bFUSE BOX|\bBATTERY\b|CAPACITOR|DIODE|RESISTOR|\bSENSOR\b|\bSWITCH\b"
CONSUMABLE = r"^(OIL|GREASE|BOND|COOLANT|LOCTITE|THREAD LOCK)\b(?!.*(SEAL|PUMP|PIPE|COOLER|BOLT|GAUGE|LEVEL|FILTER|STRAINER|CLEANER|TANK|HOSE|JET|CAP|GUIDE|PLATE|ORIFICE|SEPARATOR|BREATHER|TUBE|JOINT|CASE|DRAIN|NIPPLE|ELEMENT))|\bMANUAL\b|OWNER'S|\bCARD\b"


def node_slug(name: str) -> tuple[str, str | None]:
    n = (name or "").upper()
    n = re.sub(r"\*[^*]*\*", " ", n)
    n = re.sub(r"\[[^\]]*\]", " ", n)
    n = re.sub(r"\([^)]*\)", " ", n)
    side = None
    if re.search(r"\b(RIGHT|RH)\b|(^|[ ,])R\.|,\s*R\b|\bR\s*,|\bR\.?SIDE", n):
        side = "r"
    if re.search(r"\b(LEFT|LH)\b|(^|[ ,])L\.|,\s*L\b|\bL\s*,|\bL\.?SIDE", n):
        side = "l" if side is None else None
    parts = [p.strip() for p in n.split(",")]
    head, mods = parts[0], parts[1:]
    words = []
    for chunk in mods + [head]:
        for w in re.findall(r"[A-Z][A-Z0-9]*|\d+", chunk.replace(".", " ")):
            w2 = ABBR.get(w, w.lower())
            if w2 in ("r", "l") or not w2:
                continue
            if re.match(r"^\d+x?\d*$", w2) or re.match(r"^\d", w2):
                if len(w2) > 2:
                    continue
            words.append(w2)
    seen, out = set(), []
    for w in words:
        if w not in seen:
            out.append(w)
            seen.add(w)
    s = slug("_".join(out[:5]), 40) or "part"
    if not re.match(r"^[a-z]", s):
        s = "p_" + s
    return s, side


def std_mesh_name(spec, item):
    k = spec["kind"].replace("-", "_")
    if "d" in spec and "L" in spec:
        return slug(f"std_{k}_m{spec['d']}x{spec['L']}".replace(".", "p"))
    if "d" in spec and "D" in spec:
        dims = f"{spec['d']}x{spec['D']}" + (f"x{spec['B']}" if "B" in spec else "")
        return slug(f"std_{k}_{dims}".replace(".", "p"))
    if "d" in spec:
        return slug(f"std_{k}_m{spec['d']}".replace(".", "p"))
    if spec.get("designation"):
        return slug(f"std_{k}_{spec['designation']}")
    return slug(f"std_{k}_{item['partNoBase']}")


SIDE_RULES = {  # (bike) -> overrides by layout; E1 (xr650r) and C12 (xt600) applied, ARCHITECTURE.md +Z = right
    "_all": [(r"\bDIS[CK]\b(?!.*COVER)", "front", "L", "front disc LEFT (-Z) - layout.side.disc_front"),
             (r"\bDIS[CK]\b(?!.*COVER)", "rear", "R", "rear disc RIGHT (+Z) - layout.side.disc_rear"),
             (r"CALIPER", "front", "L", "front caliper LEFT (-Z)"),
             (r"CALIPER", "rear", "R", "rear caliper RIGHT (+Z)"),
             (r"SPROCKET|CHAIN,?\s*DRIVE|DRIVE CHAIN|CHAIN \(", None, "L", "final drive LEFT (-Z) - layout.side.chain"),
             (r"MUFFLER|SILENCER|SPARK ARRESTER", None, "R", "muffler RIGHT (+Z) - layout.side.exhaust")],
}


def classify(b: Builder, it: dict, asm: dict, catalog_by_pn: dict):
    """-> binding dict (with proposedNode / _base) - status rules in MODELING-PLAN 0.4 order"""
    name = it["oemName"] or ""
    N = name.upper()
    T = asm["title"].upper()
    spec = it.get("stdSpec")
    bnd = OrderedDict()
    base, side = node_slug(name)
    reason = None
    status = None
    if it.get("_dupOf"):
        return OrderedDict(modelled="alias", aliasOf=it["_dupOf"], reason="duplicate catalogue row (same ref, part no., qty and applicability); kept for row-count fidelity"), base, None
    # 1. colour-table rows (xr650l COLOR*) -> alias of the BOM row
    if asm["_colourTable"]:
        tgt = catalog_by_pn.get(it["partNo"]) or catalog_by_pn.get(it["partNoBase"])
        if not tgt:
            fam = it["partNoBase"][:5]
            cands = [x for x in b.items.values() if not x["_asm"]["_colourTable"] and x["partNoBase"][:5] == fam]
            tgt = cands[0] if cands else None
        if tgt:
            return OrderedDict(modelled="alias", aliasOf=tgt["id"], reason="colour-table row: same physical part as the BOM row (colour choice via scheme picks)"), base, None
        return OrderedDict(modelled="not-modelled", reason="colour-table row with no matching BOM row (part of a year outside the BOM baseline)"), base, None
    # 2. kit components -> alias of the separate listing
    if it.get("kitOf"):
        tgt = [x for x in catalog_by_pn.get("__all__", {}).get(it["partNo"], []) if not x["_asm"]["_kit"] and x["id"] != it["id"]]
        if tgt:
            return OrderedDict(modelled="alias", aliasOf=tgt[0]["id"], reason="service-kit duplicate of a row listed in its own assembly"), base, None
        return OrderedDict(modelled="not-modelled", reason="service-kit component with no separate listing (gasket/seal/washer inside a kit)"), base, None
    # 3. kit / set rows
    if asm["_kit"] or re.search(r"GASKET (SET|KIT)|SEAL KIT|O-?RING KIT|CLUTCH KIT|\bKIT\b.*COMPONENT|GASKET SHEET KIT", N):
        if not re.search(r"PAD KIT|BLEED SCREW KIT|CYLINDER KIT|TOOL KIT", N):
            return OrderedDict(modelled="not-modelled", reason="service kit / set row: its physical pieces are bound through their own rows"), base, None
    if re.search(r"TOOL KIT|TOOL BAG|TOOL SET", N):
        return OrderedDict(modelled="not-modelled", reason="on-board tool kit (stowed, not part of the assembled bike)"), base, None
    # 4. AR rows
    if it.get("qtyAR"):
        return OrderedDict(modelled="not-modelled", reason="quantity 'as required' (AR) - e.g. wheel balance weights"), base, None
    if re.search(r"BALANCER,\s*WHEEL|WEIGHT,?\s*BALANCE|BALANCE WEIGHT", N):
        return OrderedDict(modelled="not-modelled", reason="wheel balance weight, fitted as required"), base, None
    # 5. tools
    if re.search(r"\bTOOLS?\b", T) and re.search(TOOL_NAME, N) and not re.search(r"BOX|CASE|HOLDER|BAND|STAY|BOLT|SCREW|NUT|COLLAR|RUBBER|GROMMET|CLIP|STRAP|WASHER", N):
        return OrderedDict(modelled="not-modelled", reason="on-board tool (stowed, not part of the assembled bike)"), base, None
    # 6. consumables / documentation
    if re.search(CONSUMABLE, N) and not spec:
        return OrderedDict(modelled="not-modelled", reason="consumable / fluid / documentation, not geometry"), base, None
    # 7. decals
    if re.search(TEXTURE_NAME, N) and not re.search(r"MARKER|BENCH|LAMP|LIGHT|REFLECTOR", N):
        return OrderedDict(modelled="texture", reason="decal / label / mark: UV decal atlas, not geometry", paintSlot=None), base, side
    # 8. runtime geometry
    is_tyre_tube = re.search(r"TUBE.*(TIRE|TYRE)|\bTUBE\s*\(\d|INNER TUBE|TUBE,\s*(FR|RR)", N)
    runtime_excl = re.search(r"SLIDER|GUIDE|ADJUST|TENSION|ROLLER|CASE|COVER|CLAMP|HOLDER|STAY|BAND|CLIP|GROMMET|GROMET|JOINT|PLATE|BRACKET|PROTECTOR|CAP\b|NUT|BOLT|COLLAR|SPROCKET|LOCK|RUBBER|BOOT|SEAL", N)
    if re.search(RUNTIME_NAME, N) and not runtime_excl and not is_tyre_tube and not re.search(r"\bCAM\b|TIMING", N + " " + T) and (not spec or spec["kind"] == "hose"):
        bnd["modelled"] = "runtime"
        bnd["reason"] = "generated at load time (spokes, chain, cables, hoses, wiring)"
        if re.search(r"SPOKE SET", N) and (it.get("qty") in (1, None)):
            bnd["qtyNote"] = "spoke set: physical spoke count per set not in this catalogue row (unverified gap)"
        status = "runtime"
    # 9. std fasteners -> instancing
    elif spec and spec["kind"] not in ("other", "spring", "hose", "grommet") and (it.get("isStandardPart") or any(k in spec for k in ("d", "D", "L", "designation"))):
        hidden = spec["kind"] in HIDDEN_STD_KINDS or (re.search(INTERNAL_ASM, T) and not re.search(r"COVER", T))
        bnd["modelled"] = "hidden" if hidden else "full"
        mesh = std_mesh_name(spec, it)
        cnt = it["qty"] if isinstance(it.get("qty"), int) and it["qty"] > 0 else 1
        bnd["instancing"] = OrderedDict(mesh=mesh, count=cnt)
        if not isinstance(it.get("qty"), int):
            bnd["qtyNote"] = "qty not printed in source; instancing count 1 is a placeholder"
        base = mesh[4:] if mesh.startswith("std_") else mesh
        status = bnd["modelled"]
    else:
        internal_asm = bool(re.search(INTERNAL_ASM, T)) and not re.search(r"CRANKCASE COVER|COVER\b", T)
        if is_tyre_tube or re.search(r"RIM BAND|BAND,\s*RIM|\bFLAP\b|\bBULB\b|\bFUSE\b|\bSHIM\b|\bGASKET\b|\bPACKING\b|\bJET\b", N):
            status = "hidden"
        elif re.search(r"CARBURETOR", T) and re.search(CARB_INTERNAL, N) and not re.search(r"CARBURETOR ASSY|CARB\. ASSY", N):
            status = "hidden"
        elif internal_asm and not re.search(EXTERIOR_NAME, N):
            status = "hidden"
        elif re.search(ELEC_BOX, N) and not re.search(r"\bLEVER\b|SWITCH,?\s*(HANDLE|STARTER|STOP|LIGHTING|ENGINE STOP|COMBINATION)|HANDLE SWITCH", N):
            status = "simplified"
        elif spec and spec["kind"] in ("spring", "grommet", "other"):
            status = "simplified" if spec["kind"] == "grommet" else ("hidden" if internal_asm else "full")
        else:
            status = "full"
        bnd["modelled"] = status
    # nodes for qty>1 handled by caller (needs uniqueness)
    return bnd, base, side


def rig_parent(b: Builder, it, asm, status):
    T, N = asm["title"].upper(), (it["oemName"] or "").upper()
    if re.search(r"PISTON", N) and re.search(r"CRANK|PISTON", T) and not re.search(r"CARB", T):
        return "piston"
    if re.search(r"\bRING\b.*PISTON|PISTON.*RING|PIN,?\s*PISTON|PISTON PIN", N):
        return "piston"
    if re.search(r"CONN?ECTING ROD|\bCONNROD|\bROD,?\s*CONN|ROD COMP", N):
        return "conrod"
    if re.search(r"CRANKSHAFT|CRANK SHAFT|FLYWHEEL|\bCRANK\b", N) and not re.search(r"CASE|COVER|CRANKCASE", N):
        return "crank"
    if re.search(r"CAMSHAFT|CAM SHAFT|\bCAM\b(?!.*(CHAIN|SPROCKET|PLATE|GUIDE|TENSIONER|STOPPER|SHIFT|DRUM))", N) and re.search(r"CAM|VALVE|HEAD", T):
        return "cam"
    if re.search(r"VALVE,?\s*(IN|INTAKE)\b|\bIN\.?\s*VALVE|INTAKE VALVE", N):
        return "intakeValve"
    if re.search(r"VALVE,?\s*(EX|EXHAUST)\b|\bEX\.?\s*VALVE|EXHAUST VALVE", N):
        return "exhaustValve"
    g = asm["group"]
    if re.search(r"FRONT WHEEL", T):
        if re.search(r"AXLE|COLLAR|SPACER", N):
            return "frontWheel"
        return "frontWheel"
    if re.search(r"REAR WHEEL", T):
        if re.search(r"AXLE|ADJUST|PLATE,?\s*CHAIN", N):
            return "swingarm"
        return "rearWheel"
    if re.search(r"FR(ONT|\.)? BRAKE CALIPER|FRONT CALIPER", T):
        return "forkSlider"
    if re.search(r"REAR BRAKE CALIPER|REAR CALIPER", T):
        return "swingarm"
    if re.search(r"FRONT FORK", T):
        if re.search(r"SLIDER|BOTTOM CASE|CASE,?\s*BOTTOM|OUTER TUBE|TUBE,?\s*OUTER|AXLE HOLDER|HOLDER,?\s*AXLE|\bCASE\b|PROTECTOR|GUARD", N):
            return "forkSlider"
        return "steer"
    if re.search(r"STEERING|HANDLE|TOP BRIDGE|HANDLEBAR|FR\. BRAKE MASTER|FRONT MASTER|FRONT BRAKE MASTER|HANDLE LEVER|HANDLE SWITCH|SWITCH/CABLE|LH HANDLE|RH HANDLE", T):
        return "steer"
    if re.search(r"HEADLIGHT|HEADLAMP|METER|SPEEDOMETER", T) and b.bike != "nx650":
        return "steer"
    if re.search(r"FRONT FENDER", T):
        return "forkSlider" if b.bike == "nx650" else "steer"
    if re.search(r"SWING|REAR ARM|REAR FORK|CHAIN CASE", T):
        return "swingarm"
    if g in ("engine", "drivetrain", "cooling") and not re.search(r"RADIATOR|OIL COOLER|OIL PIPE|FRAME", T):
        return "engine"
    if re.search(r"CARBURETOR|STARTING MOTOR|STARTER MOTOR|MAGNETO|GENERATOR|ALTERNATOR|EXHAUST(?! MUFFLER)", T):
        return "engine"
    return "root"


def paint_slot(it, asm, status):
    N, T = (it["oemName"] or "").upper(), asm["title"].upper()
    if status in ("texture", "not-modelled", "alias", "runtime"):
        return None
    if re.search(r"FRAME (BODY|COMP)|^FRAME\b|BODY,?\s*FRAME", N) or (re.search(r"^FRAME", T) and re.search(r"^BODY\b", N)):
        return "paint_frame"
    if re.search(r"RUBBER|CUSHION|GROMMET|GROMET|BOLT|NUT|SCREW|COLLAR|STAY|BRACKET|CLIP|BAND|DAMPER|SEAL|CAP\b|LOCK|SPRING|WASHER|MOUNT|SET,?\s*SCREW", N):
        return None
    if re.search(r"^(SWINGARM|SWING ARM|ARM,?\s*REAR|REAR ARM|FORK,?\s*REAR|REAR FORK|ARM COMP)", N) or re.search(r"SWINGARM COMP|REAR ARM COMP|ARM COMP\.?,?\s*REAR", N):
        return "paint_swingarm"
    if re.search(r"^RIM\b|\bRIM,", N):
        return "rim"
    if re.search(r"^HUB\b|HUB,|PANEL,?\s*(BRAKE|FR|RR)|BRAKE PANEL", N):
        return "hub"
    if re.search(r"^SEAT\b|SEAT (COMP|ASSY)|COVER,?\s*SEAT|LEATHER", N):
        return "seat"
    if re.search(r"^BOOT\b|BOOT,?\s*(FR|FORK)", N) and re.search(r"FORK", T):
        return "fork_boot"
    if re.search(r"KNUCKLE|HANDGUARD|HAND GUARD|GUARD,?\s*(L|R)\.?\s*KN|GUARD,?\s*BRUSH|BRUSH GUARD", N):
        return "plastic_trim"
    if re.search(r"TANK|FENDER|SHROUD|SIDE COVER|COVER,?\s*(L|R)\.?\s*SIDE|COVER,?\s*SIDE|COWL|VISOR|NUMBER|SCOOP|FAIRING", N) and status != "hidden":
        return "paint_body"
    if re.search(r"MUFFLER|PIPE,?\s*EX|EX\.?\s*PIPE|EXHAUST PIPE|SILENCER", N):
        return "exhaust_finish"
    if re.search(r"CYLINDER HEAD|CRANKCASE|COVER", N) and asm["group"] == "engine" and status == "full":
        return "engine_finish"
    return None


def side_for(b, it, asm, name_side):
    N, T = (it["oemName"] or "").upper(), asm["title"].upper()
    front = bool(re.search(r"FRONT|FR\.", T + " " + N))
    rear = bool(re.search(r"REAR|RR\.", T + " " + N))
    for rx, where, s, why in SIDE_RULES["_all"]:
        if not re.search(rx, N):
            continue
        if where == "front" and not (front and not rear):
            continue
        if where == "rear" and not rear:
            continue
        if b.bike == "nx650" and "MUFFLER" in N and s == "R":
            return ("LR" if not name_side else name_side.upper()), "NX650 twin silencers (L and R)"
        if where is None and re.search(r"MUFFLER", rx) and name_side:
            return name_side.upper(), why
        note = why
        if b.bike == "xt600" and "DISC" in N and "RIGHT" in N:
            note += "; C12: fiche says RIGHT but disc and caliper are modelled LEFT"
        if b.bike == "xr650r":
            note += " (E1 corrected)"
        return s, note
    if name_side:
        return name_side.upper(), None
    return None, None


def build_bindings(b: Builder, existing: dict | None):
    all_by_pn = defaultdict(list)
    for it in b.items.values():
        all_by_pn[it["partNo"]].append(it)
    first_non_ct = {}
    for it in b.items.values():
        if it["_asm"]["_colourTable"] or it["_asm"]["_kit"]:
            continue
        first_non_ct.setdefault(it["partNo"], it)
        first_non_ct.setdefault(it["partNoBase"], it)
    first_non_ct["__all__"] = all_by_pn
    used = Counter()
    proposals = OrderedDict()
    # pass 1: status + base names
    for asm in b.assemblies:
        for it in asm["items"]:
            bnd, base, nside = classify(b, it, asm, first_non_ct)
            s = bnd["modelled"]
            side, side_note = side_for(b, it, asm, nside)
            proposals[it["id"]] = [bnd, base, side, side_note]
            if s not in ("alias", "not-modelled") and "instancing" not in bnd:
                used[base + (f"_{side.lower()}" if side in ("L", "R") else "")] += 1
    # pass 2: unique node names
    taken = set(RIG_ALLOWLIST)
    out = OrderedDict()
    for asm in b.assemblies:
        for it in asm["items"]:
            bnd, base, side, side_note = proposals[it["id"]]
            s = bnd["modelled"]
            nm = base + (f"_{side.lower()}" if side in ("L", "R") else "")
            if "instancing" in bnd or used.get(nm, 0) > 1 or nm in taken:
                nm = f"{nm}_{asm['_short']}"
            if not re.match(r"^[a-z]", nm):
                nm = "p_" + nm
            cnt = bnd["instancing"]["count"] if "instancing" in bnd else (
                it["qty"] if isinstance(it.get("qty"), int) and it["qty"] > 1 and s != "runtime" else 1)

            def names(n):
                return [n] if cnt == 1 else [f"{n}_{i + 1}" for i in range(cnt)]
            cands = [nm, f"{nm}_r{slug(it['ref'])}"] + [f"{nm}_r{slug(it['ref'])}_v{k}" for k in range(2, 50)]
            nm = next(c for c in cands if c not in taken and not (set(names(c)) & taken))
            taken.add(nm)
            if s not in ("alias", "not-modelled"):
                taken.update(names(nm))
            rec = OrderedDict()
            rec["modelled"] = s
            if bnd.get("reason"):
                rec["reason"] = bnd["reason"]
            if s == "alias":
                rec["aliasOf"] = bnd["aliasOf"]
            qty = it["qty"] if isinstance(it.get("qty"), int) and it["qty"] > 0 else 1
            if s in ("full", "simplified", "hidden", "runtime", "texture"):
                if it["oemName"] and re.search(r"\bASSY\b|\bCOMP\b|\bSET\b", it["oemName"].upper()) and any(
                        x.get("componentOf") == it["id"] for x in asm["items"]):
                    rec["parentNode"] = nm
                elif "instancing" in bnd:
                    rec["instancing"] = bnd["instancing"]
                    rec["nodes"] = [f"{nm}_{i + 1}" for i in range(bnd["instancing"]["count"])] if bnd["instancing"]["count"] > 1 else [nm]
                else:
                    rec["nodes"] = [f"{nm}_{i + 1}" for i in range(qty)] if qty > 1 and s != "runtime" else [nm]
                if s == "runtime" and "nodes" in rec:
                    rec["parentNode"] = rec.pop("nodes")[0]
            if side:
                rec["side"] = side
            if s not in ("alias", "not-modelled"):
                rec["rigParent"] = rig_parent(b, it, asm, s)
                rec["params"] = asm["id"]
                rec["paintSlot"] = paint_slot(it, asm, s)
                rec["lod"] = "internal" if s == "hidden" else ("detail" if it.get("isStandardPart") or "instancing" in rec else "exterior")
            notes = []
            if bnd.get("qtyNote"):
                notes.append(bnd["qtyNote"])
            if side_note:
                notes.append("side: " + side_note)
            if not isinstance(it.get("qty"), int) and s in ("full", "simplified", "hidden") and "instancing" not in rec:
                notes.append("qty not printed in source")
            if notes:
                rec["qtyNote"] = "; ".join(notes)
            out[it["id"]] = OrderedDict(binding=rec, proposedNode=nm)
    # pass 3: alternative members share the default member's nodes
    for g in b.alt_groups:
        d = g.get("default") or g["members"][0]
        dn = out[d]["binding"]
        for m in g["members"]:
            if m == d:
                continue
            rec = out[m]["binding"]
            if rec["modelled"] in ("alias", "not-modelled") or dn["modelled"] in ("alias", "not-modelled"):
                continue
            for k in ("nodes", "parentNode", "instancing"):
                rec.pop(k, None)
                if k in dn:
                    rec[k] = json.loads(json.dumps(dn[k]))
            rec["qtyNote"] = ((rec.get("qtyNote") + "; ") if rec.get("qtyNote") else "") + \
                             f"alternative ({g['axis']}) of {d} in group {g['id']}: shares its node(s); split if geometry differs"
            out[m]["proposedNode"] = out[d]["proposedNode"]
    # merge hand edits
    if existing:
        for iid, rec in existing.get("items", {}).items():
            if iid in out and rec.get("locked"):
                out[iid] = rec
    return out


# --------------------------------------------------------------------------------------------
# main
# --------------------------------------------------------------------------------------------
def honda_family_rules(builders):
    samples = defaultdict(list)
    for b in builders:
        if b.maker != "Honda":
            continue
        for fam, lst in b.honda_family_rules.items():
            samples[fam].extend(lst)
    rules = {}
    for fam, lst in samples.items():
        if len(lst) < 4:
            continue
        for scale in (1, 10):
            if all(d == dd and abs(L - lll / scale) < 1e-6 for d, L, dd, lll in lst):
                rules[fam] = (scale, len(lst))
                break
    return rules


def finalize(b: Builder):
    for asm in b.assemblies:
        for it in asm["items"]:
            g = None
            N = (it["oemName"] or "").upper()
            if asm["group"] == "wheels" and re.search(r"\bDIS[CK]\b", N):
                g = "brakes"
            elif asm["group"] in ("wheels", "rear") and re.search(r"SPROCKET", N):
                g = "drivetrain"
            elif it.get("stdSpec") and it["stdSpec"]["kind"] in FASTENER_KINDS and asm["group"] not in ("engine", "drivetrain"):
                g = "hardware"
            elif asm["group"] == "bodywork" and re.search(r"FUEL COCK|COCK ASSY|STRAINER|CAP,?\s*FUEL|FUEL (FILLER|STRAINER)", N):
                g = "fuel"
            if g and g != asm["group"]:
                it["group"] = g


def to_catalog(b: Builder, bindings):
    cfg = b.cfg
    extra = b.build_schemes()
    colour_codes = b.colour_records(extra)
    default_scheme = next((v["defaultScheme"] for v in cfg["variants"] if v["id"] == cfg["defaultVariant"]), None)
    dslots = next((s["slots"] for s in b.schemes if s["id"] == default_scheme), {})
    cat = OrderedDict()
    cat["schemaVersion"] = "1.0"
    cat["bike"] = OrderedDict(id=b.bike, name=cfg["name"], maker=cfg["maker"], modelCodes=cfg["modelCodes"],
                              defaultVariant=cfg["defaultVariant"])
    cat["sources"] = cfg["sources"]
    cat["variants"] = [OrderedDict((k, v) for k, v in var.items()) for var in cfg["variants"]]
    asms = []
    for asm in b.assemblies:
        a = OrderedDict((k, v) for k, v in asm.items() if not k.startswith("_") and k != "items")
        a["items"] = []
        for it in asm["items"]:
            i = OrderedDict((k, v) for k, v in it.items() if not k.startswith("_"))
            if it["id"] in bindings:
                i["binding"] = bindings[it["id"]]["binding"]
            a["items"].append(i)
        asms.append(a)
    cat["assemblies"] = asms
    cat["alternativeGroups"] = b.alt_groups
    cat["colourCodes"] = colour_codes
    cat["paintSlots"] = [OrderedDict([("id", sid), ("label", lab)] + ([("defaultCode", dslots[sid])] if sid in dslots else []) +
                                     [("userEditable", True)]) for sid, lab in PAINT_SLOTS]
    cat["schemes"] = b.schemes
    cat["nodeAllowlist"] = RIG_ALLOWLIST
    return cat


def validate(cat, schema):
    try:
        import jsonschema  # type: ignore
    except ImportError:
        return None
    v = jsonschema.Draft202012Validator(schema)
    errs = sorted(v.iter_errors(cat), key=lambda e: list(e.path))
    return errs


def stats_for(b: Builder, cat, bindings):
    items = [i for a in cat["assemblies"] for i in a["items"]]
    prim = sum(v for k, v in b.origin_counts.items() if k in ("primary", "colour-table"))
    std = [i for i in items if i["isStandardPart"] and not i["src"].get("note", "").startswith("laterYear")]
    std_all = [i for i in items if i["isStandardPart"]]

    def parsed(i):
        s = i.get("stdSpec")
        return bool(s and (any(k in s for k in ("d", "D", "L", "B")) or s.get("designation")))
    st = Counter(v["binding"]["modelled"] for v in bindings.values())
    grp = {m: g["id"] for g in cat["alternativeGroups"] for m in g["members"]}
    owners = defaultdict(set)
    for iid, v in bindings.items():
        for n in v["binding"].get("nodes", []):
            owners[n].add(grp.get(iid, iid))
    node_ids = set(owners)
    dup_list = sorted(n for n, o in owners.items() if len(o) > 1)
    dup = len(dup_list)
    return OrderedDict(
        bike=b.bike, assemblies=len(cat["assemblies"]), rows=len(items), rowsByOrigin=dict(b.origin_counts),
        primaryRows=prim, indexRows=INDEX_ROWS[b.bike], rowsMatchIndex=prim == INDEX_ROWS[b.bike],
        uniquePartNos=len({i["partNo"] for i in items}),
        uniquePartNosPrimary=len({i["partNo"] for i in items if not i["src"].get("note", "").startswith("laterYear")}),
        indexUnique=INDEX_UNIQUE[b.bike],
        standardRows=len(std), indexStandardRows=INDEX_STD[b.bike],
        stdSpecParsedPctOfStandard=round(100 * sum(parsed(i) for i in std_all) / max(1, len(std_all)), 1),
        stdSpecKindPctOfStandard=round(100 * sum(1 for i in std_all if i.get("stdSpec")) / max(1, len(std_all)), 1),
        rowsWithStdSpecDims=sum(parsed(i) for i in items),
        alternativeGroups=len(cat["alternativeGroups"]),
        altAxes=dict(Counter(g["axis"] for g in cat["alternativeGroups"])),
        colourCodes=len(cat["colourCodes"]), schemes=len(cat["schemes"]),
        schemePicks={s["id"]: len(s.get("picks", {})) for s in cat["schemes"]},
        colourGroups=sum(1 for g in cat["alternativeGroups"] if g["axis"] == "colour"),
        modelled=dict(st), distinctNodeIds=len(node_ids), duplicateNodeIds=dup, duplicateNodeIdSample=dup_list[:10],
        componentOf=sum(1 for i in items if i.get("componentOf")), kitOf=sum(1 for i in items if i.get("kitOf")),
        warnings=b.warnings)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bike", choices=BIKE_IDS, action="append")
    ap.add_argument("--validate", action="store_true", help="validate outputs with jsonschema (asset venv)")
    ap.add_argument("--reset-bindings", action="store_true")
    ap.add_argument("--stats", type=Path, help="write stats JSON here")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args(argv)
    bikes = args.bike or BIKE_IDS
    builders = [Builder(b).build() for b in BIKE_IDS]  # all five: Honda family rules pool across bikes
    rules = honda_family_rules(builders)
    schema = load_json(SCHEMA_PATH)
    all_stats, rc = [], 0
    for b in builders:
        if b.bike not in bikes:
            continue
        b.family_decoded = b.apply_family_decode(rules)
        b.link_kits_and_alternatives()
        finalize(b)
        bpath = BIND_DIR / f"{b.bike}.json"
        existing = None if args.reset_bindings or not bpath.exists() else load_json(bpath)
        bindings = build_bindings(b, existing)
        cat = to_catalog(b, bindings)
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        BIND_DIR.mkdir(parents=True, exist_ok=True)
        with open(OUT_DIR / f"{b.bike}.catalog.json", "w", encoding="utf-8") as f:
            json.dump(cat, f, ensure_ascii=False, indent=1)
            f.write("\n")
        bdoc = OrderedDict(
            bike=b.bike, schemaVersion="1.0",
            generatedBy="tools/asset-pipeline/build_catalog.py (stage 0.4 skeleton)",
            note=("Heuristic defaults for review by the bike modeller. Edit an entry and set \"locked\": true to keep it "
                  "across re-runs (unlocked entries are regenerated). binding follows DATA-MODEL.md §4.7 / §9 $defs.binding; "
                  "proposedNode is the suggested GLB node id (also given for alias / not-modelled rows)."),
            statusCounts=dict(Counter(v["binding"]["modelled"] for v in bindings.values())),
            items=bindings)
        with open(bpath, "w", encoding="utf-8") as f:
            json.dump(bdoc, f, ensure_ascii=False, indent=1)
            f.write("\n")
        st = stats_for(b, cat, bindings)
        st["familyDecodedStdSpecs"] = b.family_decoded
        if args.validate:
            errs = validate(cat, schema)
            if errs is None:
                st["schemaValid"] = "jsonschema not installed"
            else:
                st["schemaValid"] = not errs
                st["schemaErrors"] = [f"{'/'.join(map(str, e.path))}: {e.message}"[:300] for e in errs[:20]]
                if errs:
                    rc = 1
        all_stats.append(st)
    out = {"hondaFamilyRules": {k: {"scale": v[0], "samples": v[1]} for k, v in sorted(rules.items())}, "bikes": all_stats}
    if args.stats:
        args.stats.parent.mkdir(parents=True, exist_ok=True)
        args.stats.write_text(json.dumps(out, indent=1))
    if not args.quiet:
        print(json.dumps(out, indent=1))
    return rc


if __name__ == "__main__":
    sys.exit(main())
