"""Build the XT600 2KF parameter tables (MODELING-PLAN stage 0.1 + 0.3) from the research data.

Reads (read-only):
  research/xt600/service-data.json   (2KF-SI1 Italian service information, primary)
  research/xt600/dimensions.json     (3AJ-SE1, XT600E WM, CMSNL fiche, xt600.de; secondary)
  research/xt600/parts.json          (CMSNL 2KF EUR fiche rows; fastener sizes)
  research/xt600/MODELING-SHEET.md   (EST hard points; copied here with their tolerances)
  photo_xcheck/photo_points.json     (calibrated back-projection of the 1988 SG2012 photo; cross-check only since merge-xt600)
  photo_xcheck/brochure_points.json  (calibrated back-projection of the UK 1988 brochure MC-XT600-88E right-side studio photo,
                                      written by photo_xcheck/brochure_fit.py; primary source of the side-view hard points)
  research/xt600/FOLLOWUP.md, OWNER-MEASUREMENTS.md, research/FOLLOWUP-SUMMARY.md, OWNER-MEASUREMENTS-SUMMARY.md
                                     (follow-up pass 2026-12-16: brochure, aftermarket and owner values; each recommendation
                                      evaluated in MERGE below, accepted / proxy / rejected with the reason)
Writes (this directory):
  keymap.json, errata.json, <assembly>.json x18, geometry.js
Every OEM number is pulled from its source entry by pointer and asserted against the expected value,
so a re-scrape that changes a value fails loudly instead of silently changing the model.

Record schema (DATA-MODEL 4.6, task spelling):
  {value, unit, tag, source:{doc, page?, ptr[], note?}, tol?, verified, min?, max?, limit?, formula?, note?}
  value: number | [x, y, z] (metres for points) | string; tol: scalar or per-component [tx, ty, tz].
Run:  python3 -I tools/asset-pipeline/params/xt600/build_params.py      (exit 1 on a failed check)
"""
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
RES = os.path.join(REPO, "research", "xt600")
GEN = "2026-12-16 by tools/asset-pipeline/params/xt600/build_params.py (task params-xt600 + merge-xt600 follow-up)"
TAGS = {"oem-manual", "oem-brochure", "aftermarket-spec", "owner-measured", "derived", "estimated"}

SD = json.load(open(os.path.join(RES, "service-data.json")))
DM = json.load(open(os.path.join(RES, "dimensions.json")))
PARTS = json.load(open(os.path.join(RES, "parts.json")))
PHOTO = json.load(open(os.path.join(HERE, "photo_xcheck", "photo_points.json")))["points"]
BRO = json.load(open(os.path.join(HERE, "photo_xcheck", "brochure_points.json")))
BP = BRO["points"]
FOLLOWUP_TXT = open(os.path.join(RES, "FOLLOWUP.md")).read()
OWNER_TXT = open(os.path.join(RES, "OWNER-MEASUREMENTS.md")).read()

SOURCES = {
    "2KF-SI1": "Yamaha XT600 '87 Service Information 2KF-SI1 (Italian, 1st ed. May 1987); pages cited as manual/PDF; "
               "images research/xt600/pages/2KF-SI1_ita_p-NN.png",
    "3AJ-SE1": "Yamaha XT600Z(U) '88 Service Information 3AJ-SE1 (English, Dec 1987), Tenere 3AJ - shared TYPE C top end",
    "XT600E-WM": "Yamaha XT600E(A/AC) workshop manual 1990 (English), research/xt600/text/XT600E_workshop_manual_en.txt",
    "CMSNL-2KF-EU": "CMSNL fiche XT600 1987 2KF Europe 272KF-300E2, research/xt600/fiche/2KF-EUR87-00NN_*.gif + parts.json",
    "XT600DE-WARTUNG": "xt600.de Wartungsdaten table, column 1987 2KF (German G set-up), secondary",
    "MODELING-SHEET": "research/xt600/MODELING-SHEET.md (research task estimates, EST tolerances as stated there)",
    "PHOTO-SG2012": "research/_3d-references/ortho/xt600_1988_commons_SG2012_photo.jpg, calibrated back-projection: "
                    "tools/asset-pipeline/params/xt600/photo_xcheck/ (EXIF focal 28 mm -> 2373 px; pose fitted to the "
                    "gold rim ellipses, rms 0.6 px; 3 camera solutions; front of bike excluded: bars turned)",
    "PHOTO-BRO88": "Yamaha UK brochure MC-XT600-88E inside spread, right-side studio photo of the red/white 2KF (1100x784), "
                   "research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__2.jpg; calibrated back-projection "
                   "tools/asset-pipeline/params/xt600/photo_xcheck/brochure_fit.py -> brochure_points.json (gold-rim ellipses rms "
                   "0.37/0.60 px + tyre silhouettes; OEM wheelbase/caster/trail; focal length not observable, so every point carries "
                   "the spread of an 11-camera grid, f 2500-15000 px)",
    "BROCHURE-88E": "Yamaha UK sales brochure MC-XT600-88E (Mitsui Machinery Sales UK), spec table 'Yamaha XT600 88.jpg' and text "
                    "pages '__2/__3.jpg' (research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/; FOLLOWUP.md 2b/2d)",
    "FOLLOWUP-XT600": "research/xt600/FOLLOWUP.md (follow-up research pass 2026-12-16; aftermarket and brochure values, verdicts)",
    "OWNER-XT600": "research/xt600/OWNER-MEASUREMENTS.md (forum owner measurements 2011-2014; confidence as stated there)",
    "ETRTO/ISO": "nominal rim/tyre/chain/bearing standards (ETRTO bead-seat diameters, ISO 606 chain 520, ISO 15 bearings)",
    "PLAN": "research/MODELING-PLAN.md / INDEX.md decisions (errata, conflicts)",
}

# ───────────────────────────── source access ─────────────────────────────
DOC_BY_TEXT = [("Yamaha XT600Z(U) 1988", "3AJ-SE1"), ("Yamaha XT600 '87 Service", "2KF-SI1"),
               ("Yamaha parts catalogue", "CMSNL-2KF-EU"), ("xt600.de Wartungsdaten", "XT600DE-WARTUNG"),
               ("Yamaha XT600EA/EAC", "XT600E-WM")]


def sd(section, item_prefix, expect=None):
    """service-data entry by section + item-name prefix -> (entry, pointer)."""
    rows = SD["sections"][section]
    hits = [(i, r) for i, r in enumerate(rows) if str(r.get("item", "")).startswith(item_prefix)]
    if len(hits) != 1:
        raise KeyError(f"sd {section}/{item_prefix!r}: {len(hits)} hits")
    i, r = hits[0]
    if expect is not None:
        _assert_eq(r["value"], expect, f"sd:{section}/{i}")
    return r, f"sd:{section}/{i}"


def dm(key, expect=None):
    hits = [(i, e) for i, e in enumerate(DM["entries"]) if e["key"] == key]
    if len(hits) != 1:
        raise KeyError(f"dm {key!r}: {len(hits)} hits")
    i, e = hits[0]
    if expect is not None:
        _assert_eq(e["value"], expect, f"dim:{key}")
    return e, f"dim:{key}"


def _assert_eq(got, expect, where):
    if isinstance(expect, (int, float)) and isinstance(got, (int, float)):
        ok = abs(float(got) - float(expect)) < 1e-9
    else:
        ok = got == expect
    if not ok:
        raise AssertionError(f"{where}: research value {got!r} != expected {expect!r} (source changed?)")


def src_sd(entry, ptr, note=None, extra_ptr=()):
    s = entry["source"]
    out = {"doc": s.get("doc"), "page": s.get("page"), "ptr": [ptr, *extra_ptr]}
    if note:
        out["note"] = note
    return out


def doc_of(entry):
    s = entry.get("source", {})
    d = s.get("doc", "") if isinstance(s, dict) else str(s)
    for txt, code in DOC_BY_TEXT:
        if d.startswith(txt):
            return code
    return d[:60]


def src_dm(entry, ptr, note=None, extra_ptr=()):
    s = entry.get("source", {})
    out = {"doc": doc_of(entry), "page": s.get("page") if isinstance(s, dict) else None, "ptr": [ptr, *extra_ptr]}
    if note:
        out["note"] = note
    return out


def ver(entry):
    return entry.get("verified") is True


def rng(s):
    """'36.52-36.62' or [a, b] -> (min, max, mid)."""
    if isinstance(s, (list, tuple)):
        a, b = float(s[0]), float(s[1])
    else:
        m = re.match(r"\s*([\d.]+)\s*-\s*([\d.]+)", str(s))
        a, b = float(m.group(1)), float(m.group(2))
    return a, b, round((a + b) / 2, 4)


# ───────────────────────────── record builders ─────────────────────────────
TABLES = {}
KEYMAP = {}


def put(assembly, key, value, unit, tag, source, tol=None, verified=False, mode=None, alt=(), rejected=(), **kw):
    assert tag in TAGS, (key, tag)
    rec = {"value": value, "unit": unit, "tag": tag, "source": source}
    if tol is not None:
        rec["tol"] = tol
    rec["verified"] = bool(verified)
    for k, v in kw.items():
        if v is not None:
            rec[k] = v
    TABLES.setdefault(assembly, {})[key] = rec
    ids = list(source.get("ptr", []))
    KEYMAP.setdefault(key, {"assemblies": [], "mode": mode or ("direct" if tag not in ("derived", "estimated") else tag),
                            "ids": ids, "alternates": list(alt), "rejected": list(rejected)})
    if assembly not in KEYMAP[key]["assemblies"]:
        KEYMAP[key]["assemblies"].append(assembly)
    return rec


def est(note, *ptrs, doc="MODELING-SHEET"):
    return {"doc": doc, "ptr": list(ptrs), "note": note}


def der(note, *ptrs):
    return {"doc": "derived", "ptr": list(ptrs), "note": note}


def r4(x):
    return round(float(x), 4)


def pt(x, y, z=0.0):
    return [r4(x), r4(y), r4(z)]


BRO_TOL_FLOOR = 0.012   # systematic floor: both axle-end picks (z 0.11) back-project 11-13 mm below their rim centres


def bro(name):
    """brochure back-projection -> (x, y, z, [tx, ty, tz]) with the systematic floor applied to tx, ty."""
    r = BP[name]
    t = r["tol"]
    return r["xyz"][0], r["xyz"][1], r["xyz"][2], [round(max(t[0], BRO_TOL_FLOOR), 3), round(max(t[1], BRO_TOL_FLOOR), 3), t[2]]


def bsrc(note, *names, extra=()):
    return {"doc": "PHOTO-BRO88", "ptr": [f"bro:{n}" for n in names] + list(extra), "note": note}


def fu(anchor):
    """pointer into research/xt600/FOLLOWUP.md by a verbatim text anchor (checked by ptr_ok)."""
    return f"followup:{anchor}"


def own(anchor):
    return f"owner:{anchor}"


# ════════════════════════════ vehicle-level OEM anchors ════════════════════════════
e, p = sd("general", "Wheelbase", 1440.0)
WB = e["value"] / 1000
put("chassis", "vehicle.wheelbase", WB, "m", "oem-manual", src_sd(e, p, extra_ptr=[dm("chassis.dimensions.wheelbase", 1440)[1],
                                                                      "brochure:MC-XT600-88E spec table 1440 (FOLLOWUP 2d)"]),
    tol=0.001, verified=ver(e))
e, p = sd("general", "Overall length", 2210.0)
LEN = e["value"] / 1000
put("chassis", "vehicle.length", LEN, "m", "oem-manual", src_sd(e, p, note="UK/EUR; 2290 mm for G/D/N/S markets (longer rear fender); "
                                                                   "brochure MC-XT600-88E confirms 2210", extra_ptr=[fu("Overall length / width / height / seat height")]),
    tol=0.001, verified=ver(e))
e, p = sd("general", "Overall width", 885.0)
put("chassis", "vehicle.width", e["value"] / 1000, "m", "oem-manual", src_sd(e, p, note="set by the hand guards 1LN-26141/42; brochure confirms 885",
                                                                                extra_ptr=[fu("Overall length / width / height / seat height")]),
    tol=0.001, verified=ver(e), rejected=[{"id": "dim:chassis.dimensions.overall_width (spec site 845)",
                                           "reason": "verify-xt600: 885 is OEM; FOLLOWUP 4: motorcyclespecs HTML transcription error vs the brochure scan"}])
e, p = sd("general", "Overall height", 1230.0)
put("chassis", "vehicle.height", e["value"] / 1000, "m", "oem-manual", src_sd(e, p, note="top of mirrors/hand guards"), tol=0.001, verified=ver(e))
e, p = sd("general", "Seat height", 885.0)
SEAT_H = e["value"] / 1000
put("chassis", "vehicle.seat_height", SEAT_H, "m", "oem-manual", src_sd(e, p, note="brochure MC-XT600-88E confirms 885",
                                                                         extra_ptr=[fu("Overall length / width / height / seat height")]), tol=0.001, verified=ver(e))
e, p = sd("general", "Minimum ground clearance", 265.0)
put("chassis", "vehicle.ground_clearance", e["value"] / 1000, "m", "oem-manual", src_sd(e, p, note="skid plate 2KF-W2147 (Fire Red)"),
    tol=0.001, verified=ver(e))
e, p = sd("general", "Weight with oil", 153.0)
MASS = e["value"]
put("chassis", "vehicle.mass_wet", MASS, "kg", "oem-manual", src_sd(e, p, note="with oil and full fuel tank (13 L)"), tol=0.5, verified=ver(e),
    rejected=[{"id": "dim:chassis.weight.unladen_1987 (163 kg, Wikipedia)", "reason": "rejected by verify-xt600"},
              {"id": "motorcyclespecs HTML wet 154 kg", "reason": "FOLLOWUP 4: transcription error vs the brochure scan"}])
put("chassis", "vehicle.mass_dry", 140.0, "kg", "oem-brochure",
    {"doc": "BROCHURE-88E", "ptr": [fu("| Dry weight | 140 | kg | oem-brochure | confirmed"), "dim:chassis.weight.dry"],
     "note": "MC-XT600-88E spec table; was 'estimated' (motorcyclespecs HTML) in dimensions.json; consistent with wet 153 - ~13 kg fuel+oil"},
    tol=1.0, verified=True)
e, p = sd("general", "Minimum turning radius", 2200.0)
put("chassis", "vehicle.turning_radius", e["value"] / 1000, "m", "oem-manual", src_sd(e, p), tol=0.001, verified=ver(e))
put("chassis", "vehicle.com_height", 0.60, "m", "estimated",
    est("no source: typical wet enduro single (153 kg, 885 mm seat) centre-of-mass height, bike only", doc="PLAN"), tol=0.05)

e, p = sd("chassis", "Caster angle", 27.25)
CASTER = e["value"]
put("chassis", "chassis.caster_deg", CASTER, "deg", "oem-manual",
    src_sd(e, p, note="27.12 deg with the optional 4.00S18 rear tyre", extra_ptr=[dm("chassis.steering.caster_2kf", 27.25)[1]]),
    tol=0.005, verified=ver(e),
    rejected=[{"id": "dim:chassis.steering.caster_3aj (27.5)", "reason": "3AJ Tenere"}, {"id": "dim:chassis.steering.caster_xt600e (27.75)", "reason": "XT600E 1990+"}])
e, p = sd("chassis", "Trail", 109.0)
TRAIL = e["value"] / 1000
put("chassis", "chassis.trail", TRAIL, "m", "oem-manual",
    src_sd(e, p, note="107 mm with the optional 4.00S18 rear tyre", extra_ptr=[dm("chassis.steering.trail_2kf", 109)[1]]),
    tol=0.0005, verified=ver(e),
    rejected=[{"id": "dim:chassis.steering.trail_xt600e (116)", "reason": "XT600E 1990+"}])
e, p = sd("suspension", "Wheel travel front", 255.0)
TRAVEL_F = e["value"] / 1000
put("chassis", "chassis.travel.front", TRAVEL_F, "m", "oem-manual", src_sd(e, p, note="brochure: '255mm of smooth wheel travel'",
                                                                            extra_ptr=[fu("Fork stanchion diameter and front travel (brochure callout)")]),
    tol=0.001, verified=ver(e))
e, p = sd("suspension", "Wheel travel rear", 235.0)
TRAVEL_R = e["value"] / 1000
put("chassis", "chassis.travel.rear", TRAVEL_R, "m", "oem-manual", src_sd(e, p, note="brochure: 'Wheel travel is 235mm'",
                                                                           extra_ptr=[fu("Rear wheel travel; swingarm type")]), tol=0.001, verified=ver(e))

# ════════════════════════════ wheels & tyres ════════════════════════════
BEAD_F, BEAD_R = 21 * 25.4, 18 * 25.4            # ETRTO nominal bead-seat diameters (533.4 / 457.2)
SEC_F, SEC_R = 3.00 * 25.4, 4.60 * 25.4         # nominal inch section widths
OD_F_NOM = BEAD_F + 2 * 1.00 * SEC_F             # old nominal: 3.00-21 bias, ~100 % aspect (686)
OD_R_NOM = BEAD_R + 2 * 0.95 * SEC_R             # old nominal: 4.60-18 bias, aspect 0.95 (MODELING-SHEET estimate, 679)
# merge-xt600: free tyre radii measured on the calibrated brochure photo (tyre silhouette radius in the wheel plane, scaled by the
# gold-rim ellipses + OEM wheelbase). Front minus 2.5 mm: a 76 mm wide tread seen ~7 deg off its plane inflates the silhouette.
TYR = BRO["tyre_radius"]
YAW_INFLATION_F = 0.0025
RF = round(TYR["front"]["value"] - YAW_INFLATION_F, 3)
RR = round(TYR["rear"]["value"], 3)
TOL_RF, TOL_RR = 0.005, 0.006
OD_F, OD_R = RF * 2000, RR * 2000

for side, rim_sec, rim_row, tyre_row, bead, width_in, sec, od, od_nom, aspect, r, tolr, spokes_ref, hub_row in [
    ("front", "front_wheel", ("0027", "08"), ("0027", "09"), BEAD_F, 1.60, SEC_F, OD_F, OD_F_NOM, 1.00, RF, TOL_RF, ("0027", "07"), ("0027", "01")),
    ("rear", "rear_wheel", ("0028", "16"), ("0028", "17"), BEAD_R, 2.50, SEC_R, OD_R, OD_R_NOM, 0.95, RR, TOL_RR, ("0028", "15"), ("0028", "01"))]:
    A = f"{side}_wheel"
    e, p = sd(rim_sec, "Front rim size" if side == "front" else "Rear rim size")
    put(A, f"wheel.{side}.rim.size", e["value"], None, "oem-manual",
        src_sd(e, p, extra_ptr=[f"fiche:2KF-EUR87-{rim_row[0]}/ref{rim_row[1]}"]), verified=ver(e),
        note="Daido, gold anodised aluminium (94416-21449 front / 94425-18450 rear)")
    put(A, f"wheel.{side}.rim.bead_seat_dia", round(bead, 1), "mm", "derived",
        der(f"ETRTO nominal {int(round(bead / 25.4))} in rim bead-seat diameter = {int(round(bead / 25.4))} x 25.4", p), tol=0.2,
        formula="d_in * 25.4", verified=True)
    put(A, f"wheel.{side}.rim.width", round(width_in * 25.4, 1), "mm", "derived",
        der(f"rim code {width_in:.2f} in between flanges x 25.4", p), tol=0.5, formula="w_in * 25.4", verified=False,
        note="nominal; Daido flange profile not documented")
    put(A, f"wheel.{side}.rim.flange_height", 10.5, "mm", "estimated",
        {"doc": "PHOTO-SG2012+PHOTO-BRO88", "ptr": ["photo_xcheck/camera_fl9.json", "photo_xcheck/brochure_points.json"],
         "note": "rim-edge radius above the bead seat: SG2012 fit best with 9 mm (rms 0.60 px vs 0.63 @6 / 1.5 @12); brochure camera grid "
                 f"{BRO['tyre_radius']['flange_mm_range'][0]}-{BRO['tyre_radius']['flange_mm_range'][1]} mm with a 9 +- 3 prior; mean"}, tol=3.0)
    if side == "front":
        sp_note, sp_ver = ("aftermarket spoke set Cross-Center 50-0563 = OEM set 34L-25104-00 on hub 34L-25111-00-98: 36 spokes "
                           "(single source, FOLLOWUP 2c / summary: found-single-source)"), False
        sp_ptr = fu("Front spoke set (hub 34L-25111-00-98, OEM set 34L-25104-00), Cross-Center 50-0563")
    else:
        sp_note, sp_ver = ("rear hub 2KF-25311-00-98 has 36 holes (ORO2U 50-0230 hub listing) and Cross-Center 50-0295 = OEM set "
                           "5Y1-25304-00 > 1E6-25304-00 is 36 spokes (two sources; summary: found-confirmed)"), True
        sp_ptr = fu("Rear spoke set for 2KF 18-inch rear")
    put(A, f"wheel.{side}.spokes", 36, "count", "aftermarket-spec",
        {"doc": "FOLLOWUP-XT600", "ptr": [sp_ptr, f"fiche:2KF-EUR87-{spokes_ref[0]}/ref{spokes_ref[1]}", "dim:chassis.wheel.spoke_count_each"],
         "note": sp_note}, verified=sp_ver, note="was estimated 36 +-4 (C7); value unchanged, provenance upgraded")
    if side == "front":
        put(A, "wheel.front.spoke_set", {"count": 36, "outer": {"qty": 18, "d": 3.6, "L": 239}, "inner": {"qty": 18, "d": 3.6, "L": 240},
                                         "nipple": "6.5x20 (9G/250)", "oem_set": "34L-25104-00"}, "mm", "aftermarket-spec",
            {"doc": "FOLLOWUP-XT600", "ptr": [sp_ptr, "fiche:2KF-EUR87-0027/ref07"],
             "note": "Cross-Center 50-0563 (fitment 'XT 600 Dual Purpose 84-89'); raw research/xt600/raw/followup-crosscenter-jsonrpc-xt600-spokes/"},
            tol=0.5, verified=False)
    else:
        put(A, "wheel.rear.spoke_set", {"count": 36, "outer": {"qty": 18, "d": 4.0, "L": 161}, "inner": {"qty": 18, "d": 4.0, "L": 162},
                                        "nipple": "7.0x20 (8G/275)", "oem_set": "5Y1-25304-00 superseded by 1E6-25304-00"}, "mm", "aftermarket-spec",
            {"doc": "FOLLOWUP-XT600", "ptr": [sp_ptr, "fiche:2KF-EUR87-0028/ref15"],
             "note": "Cross-Center 50-0295 via 50-0407 note on hub 2KF-25311-00-98; the 50-0230 4x146/147 set is a 17 in (3TB) set: rejected"},
            tol=0.5, verified=False, rejected=[{"id": "ORO2U/Cross-Center 50-0230 spokes 4x146/147", "reason": "17-inch 3TB rim; 2KF rear is 18 in"}])
    put(A, f"wheel.{side}.hub_to_rim_offset", 0.0, "mm", "estimated",
        est("no source: rim assumed centred on the hub centre plane (lacing offset unknown)", doc="PLAN"), tol=8.0)
    put(A, f"wheel.{side}.hub.part", "34L-25111-00-98" if side == "front" else "2KF-25311-00-98", None, "oem-manual",
        {"doc": "CMSNL-2KF-EU", "ptr": [f"fiche:2KF-EUR87-{hub_row[0]}/ref{hub_row[1]}"]}, verified=True, note="low-gloss black (-98)")
    e2, p2 = sd("tyres", "Front tyre size" if side == "front" else "Rear tyre size")
    put(A, f"wheel.{side}.tyre.size", e2["value"], None, "oem-manual", src_sd(e2, p2, extra_ptr=["brochure:MC-XT600-88E spec table 3.00S-21 / 4.60S-18"]),
        verified=ver(e2), note="OE: " + ("Bridgestone TW25 / Dunlop K850A" if side == "front" else "Bridgestone TW26 / Dunlop K850A"))
    put(A, f"wheel.{side}.tyre.section_width", round(sec, 1), "mm", "derived", der("nominal inch section x 25.4", p2), tol=3.0,
        formula="section_in * 25.4", verified=False)
    ratio = TYR["tyre_to_rim_px_ratio"]["front" if side == "front" else "rear"]
    put(A, f"wheel.{side}.tyre.od", round(od, 1), "mm", "estimated",
        {"doc": "PHOTO-BRO88", "ptr": ["photo_xcheck/brochure_points.json", p2],
         "note": f"free tyre radius fitted on the calibrated brochure photo: {TYR['front' if side == 'front' else 'rear']['value']*1000:.1f} mm "
                 f"(11 cameras {TYR['front' if side == 'front' else 'rear']['valid_range']}); silhouette/rim px ratio {ratio} x rim-edge radius "
                 f"(bead + 10.5 +- 3 mm flange)" + (f"; -{YAW_INFLATION_F*1000:.1f} mm for the tread width seen ~7 deg off-plane" if side == "front" else "")
                 + (". Supported by SI p.37: the alternative 4.00S18 (~660 OD at 100 % aspect) stands 3.3 mm taller in radius, so the 4.60S18 is "
                    "~654 or lower, i.e. a low-profile (~0.8 aspect) section, not the 679/691 assumed before" if side == "rear"
                    else ". A 3.00-21 / 90/90-21 knobby is ~693-700 mm")},
        tol=round(2000 * tolr, 1), formula="2 x photo radius",
        alt=([f"old nominal {od_nom:.1f} (bead + 2 x 1.00 x section)", "dim:chassis.tyre.front_overall_dia_est (683, 98 % aspect)"] if side == "front" else
             [f"old estimate {od_nom:.1f} (aspect 0.95, MODELING-SHEET)", "sd:derived_for_modelling/10 (691, 100 % aspect)"]),
        rejected=[{"id": "FOLLOWUP 4 'True tyre ODs scaled from the brochure photo' (676 / 630-640)",
                   "reason": "uniform-scale reading; here the perspective is modelled (rims as scale gauges), which removes the 6 % artefact"}])
    put(A, f"wheel.{side}.radius", r4(r), "m", "estimated", est("= tyre.od / 2, unladen free radius (no static deflection modelled, plan G4)",
                                                                "key:wheel." + side + ".tyre.od", doc="PHOTO-BRO88"),
        tol=tolr, formula="tyre.od/2000")
    put("chassis", f"wheel.{side}.radius", r4(r), "m", "estimated", est("= tyre.od / 2 (see front_wheel/rear_wheel.json)", doc="PHOTO-BRO88"), tol=tolr)

# axles, bearings, seals (front)
e, p = dm("chassis.front_wheel.axle_body_dia", 15)
put("front_wheel", "wheel.front.axle.dia", 15.0, "mm", "derived", src_dm(e, p, note="bore of the 6202 hub bearings"), tol=0.05, verified=ver(e),
    formula="bearing 6202 bore", rejected=[{"id": "sd:derived_for_modelling/0 (14 mm)", "reason": "that is the thread M14x1.5"}])
e, p = sd("torque_chassis", "Front wheel axle and nut", 110.0)
put("front_wheel", "wheel.front.axle.thread", "M14x1.5", None, "oem-manual", src_sd(e, p, note="castle nut 90171-14020"), verified=ver(e))
put("front_wheel", "wheel.front.axle.nut_torque", 110.0, "Nm", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("torque_chassis", "Front axle holder", 8.0)
put("front_wheel", "wheel.front.axle_holder.torque", 8.0, "Nm", "oem-manual", src_sd(e, p, note="M6x1.0, holder 4V2-23167"), verified=ver(e))
e, p = dm("chassis.front_wheel.bearing")
put("front_wheel", "wheel.front.bearing", {"designation": "6202", "d": 15, "D": 35, "B": 11, "qty": 2}, "mm", "derived",
    src_dm(e, p, note="93306-20209 x2 (Yamaha 93306-202xx = 6202); supported by the 43F parts book"), verified=ver(e),
    formula="ISO 15 dimensions of 6202")
put("front_wheel", "wheel.front.oil_seal", "93102-20281 OIL SEAL x1 (size not printed)", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0027/ref04"]}, verified=True)
put("front_wheel", "wheel.front.speedo_drive", "34L-25190-00 gear unit (left/disc side per fiche drawing)", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0027/ref20"]}, verified=True)
e, p = sd("tyres", "Cold pressure up to 90 kg")
put("front_wheel", "wheel.front.tyre.pressure", 150, "kPa", "oem-manual", src_sd(e, p), verified=ver(e))
put("rear_wheel", "wheel.rear.tyre.pressure", 150, "kPa", "oem-manual", src_sd(e, p, note="180 kPa above 90 kg load"), verified=ver(e))

# rear axle / hub
e, p = dm("chassis.rear_wheel.axle_body_dia", 17)
put("rear_wheel", "wheel.rear.axle.dia", 17.0, "mm", "derived", src_dm(e, p, note="bore of the 6203 hub bearings"), tol=0.05, verified=ver(e),
    formula="bearing 6203 bore", rejected=[{"id": "sd:derived_for_modelling/1 (16 mm)", "reason": "that is the thread M16x1.5"}])
e, p = sd("torque_chassis", "Rear wheel axle and nut", 90.0)
put("rear_wheel", "wheel.rear.axle.thread", "M16x1.5", None, "oem-manual", src_sd(e, p, note="castle nut 90171-16024, axle 43F-25381"), verified=ver(e))
put("rear_wheel", "wheel.rear.axle.nut_torque", 90.0, "Nm", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = dm("chassis.rear_wheel.bearing")
put("rear_wheel", "wheel.rear.bearing", {"designation": "6203RS", "d": 17, "D": 40, "B": 12, "qty": 2}, "mm", "derived",
    src_dm(e, p, note="93306-20310 BRG,R-B 6203RS 40MM (fiche name)"), verified=False, formula="ISO 15 dimensions of 6203")
e, p = dm("chassis.rear_wheel.sprocket_hub_bearing")
put("rear_wheel", "wheel.rear.clutch_hub.bearing", {"designation": "6304LU", "d": 20, "D": 52, "B": 15, "qty": 1}, "mm", "derived",
    src_dm(e, p, note="93306-30416 in the sprocket clutch hub 5Y1-25366"), verified=False, formula="ISO 15 dimensions of 6304")
e, p = dm("chassis.rear_wheel.oil_seal")
put("rear_wheel", "wheel.rear.clutch_hub.oil_seal", {"d": 30, "D": 52, "B": 8}, "mm", "oem-manual",
    src_dm(e, p, note="93102-30072 OIL SEAL (30X52X8)"), verified=True)
put("rear_wheel", "wheel.rear.hub.oil_seal", "93102-25311 OIL SEAL x1 (size not printed)", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0028/ref05"]}, verified=True)
put("rear_wheel", "wheel.rear.cush_drive.dampers", 4, "count", "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0028/ref14"], "note": "damper 5Y1-25364 x4"}, verified=True)

# ════════════════════════════ steering geometry & hard points ════════════════════════════
eps = math.radians(CASTER)
U = (-math.sin(eps), math.cos(eps))          # steering axis, unit, pointing up
N = (math.cos(eps), math.sin(eps))           # perpendicular, pointing forward
FRONT_AXLE = (WB, RF)
GROUND = (WB + TRAIL, 0.0)
OFFSET = RF * math.sin(eps) - TRAIL * math.cos(eps)
TOL_OFFSET = math.sin(eps) * TOL_RF + math.cos(eps) * 0.0005


def on_axis(s):
    return (GROUND[0] + s * U[0], GROUND[1] + s * U[1])


def axis_s_at_y(y):
    return y / U[1]


put("chassis", "chassis.axle.rear", pt(0, RR), "m", "estimated",
    est("x = 0 by convention; y = rear tyre free radius (brochure photo)", "key:wheel.rear.radius", doc="PHOTO-BRO88"), tol=[0.0, TOL_RR, 0.0])
put("chassis", "chassis.axle.front", pt(WB, RF), "m", "estimated",
    est("x = OEM wheelbase; y = front tyre free radius (brochure photo)", "key:vehicle.wheelbase", "key:wheel.front.radius", doc="PHOTO-BRO88"),
    tol=[0.001, TOL_RF, 0.0])
put("chassis", "chassis.contact.rear", pt(0, 0), "m", "derived", der("below the rear axle"), tol=0.0005, formula="(axle.rear.x, 0, 0)", verified=True)
put("chassis", "chassis.contact.front", pt(WB, 0), "m", "derived", der("below the front axle"), tol=0.0005, formula="(axle.front.x, 0, 0)", verified=True)
put("chassis", "chassis.steering_axis.ground", pt(*GROUND), "m", "derived", der("front contact + OEM trail", "key:chassis.trail"),
    tol=0.0005, formula="(wheelbase + trail, 0, 0)", verified=True)
put("chassis", "chassis.steering_axis.dir", pt(U[0], U[1]), "unit", "derived", der("(-sin caster, cos caster, 0), pointing up", "key:chassis.caster_deg"),
    tol=0.0001, formula="(-sin(27.25 deg), cos(27.25 deg), 0)", verified=True)
put("chassis", "chassis.fork_offset_total", r4(OFFSET), "m", "derived",
    der("perpendicular distance front axle -> steering axis: d = R_f sin(eps) - t cos(eps)", "key:wheel.front.radius", "key:chassis.caster_deg",
        "key:chassis.trail", "dim:chassis.front_fork.total_offset_derived"),
    tol=r4(TOL_OFFSET), formula="R_f*sin(eps) - trail*cos(eps)",
    note=f"propagated tol: sin(eps)*tol(R_f) + cos(eps)*0.5 mm = {TOL_OFFSET*1000:.1f} mm; was 60.1 with the nominal R_f 0.3429")

# ── fork leg, clamps and head from the brochure photo (merge-xt600) ──
# right fork-leg axis = least-squares line through 4 stanchion/slider axis points back-projected on z = +0.0975;
# axle lead = signed perpendicular distance photo front axle -> leg axis (+ = axle ahead of the leg);
# clamp / cap positions = their axial distance from the axle measured on the photo, re-placed along the OEM steering axis.
LEG_NAMES = ("leg_L1", "leg_L2", "leg_S1", "leg_S2")
_lx = [BP[n]["xyz"][0] for n in LEG_NAMES]
_ly = [BP[n]["xyz"][1] for n in LEG_NAMES]
_mx, _my = sum(_lx) / 4, sum(_ly) / 4
_sxx = sum((a - _mx) ** 2 for a in _lx)
_syy = sum((b - _my) ** 2 for b in _ly)
_sxy = sum((a - _mx) * (b - _my) for a, b in zip(_lx, _ly))
_th = 0.5 * math.atan2(2 * _sxy, _sxx - _syy)                 # principal direction
LEG_DIR = (math.cos(_th), math.sin(_th)) if math.sin(_th) > 0 else (-math.cos(_th), -math.sin(_th))
LEG_ANGLE_PHOTO = math.degrees(math.atan2(-LEG_DIR[0], LEG_DIR[1]))   # from vertical, top leaning back
LEG_NRM = (LEG_DIR[1], -LEG_DIR[0])                                  # pointing forward
AXLE_PHOTO = (WB, TYR["front"]["value"])
AXLE_LEAD = round((AXLE_PHOTO[0] - _mx) * LEG_NRM[0] + (AXLE_PHOTO[1] - _my) * LEG_NRM[1], 4)
TOL_LEAD = 0.010
CLAMP_OFFSET = OFFSET - AXLE_LEAD
TOL_CLAMP_OFFSET = round(math.hypot(TOL_OFFSET, TOL_LEAD), 4)
s_axle = (FRONT_AXLE[0] - GROUND[0]) * U[0] + (FRONT_AXLE[1] - GROUND[1]) * U[1]


def s_from_axle_photo(name):
    x, y = BP[name]["xyz"][:2]
    return (x - AXLE_PHOTO[0]) * U[0] + (y - AXLE_PHOTO[1]) * U[1]


L_AXLE_TO_LC = s_from_axle_photo("lower_clamp_leg")
L_AXLE_TO_UC = s_from_axle_photo("upper_clamp_leg")
L_AXLE_TO_CAP = s_from_axle_photo("fork_cap_top")
TOL_CLAMP_S = max(BRO_TOL_FLOOR, max(BP["upper_clamp_leg"]["tol"][:2]))
s_lc, s_uc = s_axle + L_AXLE_TO_LC, s_axle + L_AXLE_TO_UC
LOWER_CLAMP_BELOW = 0.025      # EST: under-bracket half height (~20) + lower race inset; along the axis
UPPER_CLAMP_ABOVE = 0.025      # EST: upper-bracket half height (~10) + ring nut / washer (~15)
TOL_HEAD = round(math.hypot(TOL_CLAMP_S, 0.010), 3)
s_hb, s_ht = s_lc + LOWER_CLAMP_BELOW, s_uc - UPPER_CLAMP_ABOVE
HB, HT = on_axis(s_hb), on_axis(s_ht)
LC_AX, UC_AX = on_axis(s_lc), on_axis(s_uc)
SPACING = 0.195

put("chassis", "chassis.head.bottom", pt(*HB), "m", "estimated",
    bsrc(f"lower head bearing centre: under-bracket centre (photo, {L_AXLE_TO_LC*1000:.0f} mm above the axle along the leg) + "
         f"{LOWER_CLAMP_BELOW*1000:.0f} mm (EST), placed on the OEM steering axis; was sheet P6 y 0.900", "lower_clamp_leg", extra=["sheet:P6"]),
    tol=TOL_HEAD, note="tol is along the axis; perpendicular to the axis the point is exact to the axis derivation (+-0.5 mm)")
put("chassis", "chassis.head.top", pt(*HT), "m", "estimated",
    bsrc(f"upper head bearing centre: upper-bracket centre (photo, {L_AXLE_TO_UC*1000:.0f} mm along the leg) - {UPPER_CLAMP_ABOVE*1000:.0f} mm (EST); "
         "on the OEM steering axis; was sheet P7 y 1.070", "upper_clamp_leg", extra=["sheet:P7"]),
    tol=TOL_HEAD, note="tol along the axis")
put("chassis", "chassis.head.length", r4(s_ht - s_hb), "m", "estimated",
    bsrc("bearing-centre distance along the axis = photo clamp spacing - 2 x 25 mm (EST); sheet guessed ~0.19", "upper_clamp_leg", "lower_clamp_leg",
         extra=["sheet:P6", "sheet:P7"]), tol=0.02)


def leg_point(s_from_axle, side):
    x = FRONT_AXLE[0] + s_from_axle * U[0] - AXLE_LEAD * N[0]
    y = FRONT_AXLE[1] + s_from_axle * U[1] - AXLE_LEAD * N[1]
    return pt(x, y, side * SPACING / 2)


put("chassis", "chassis.fork_axle_lead", AXLE_LEAD, "m", "estimated",
    bsrc(f"perpendicular distance from the front axle to the right fork-leg axis on the brochure photo (axle ahead of the leg: leading-axle "
         f"slider, the axle boss bulges forward of the slider); leg axis through 4 stanchion/slider points at z +0.0975 (photo leg angle "
         f"{LEG_ANGLE_PHOTO:.2f} deg vs OEM caster 27.25)", *LEG_NAMES, "front_axle_hole", extra=["fiche:2KF-EUR87-0024/ref47"]),
    tol=TOL_LEAD, rejected=[{"id": "previous estimate 0.0 (axle on the leg axis)", "reason": "the brochure photo shows a leading axle"}])
put("chassis", "chassis.clamp_offset", r4(CLAMP_OFFSET), "m", "estimated",
    {"doc": "derived+PHOTO-BRO88", "ptr": ["key:chassis.fork_offset_total", "key:chassis.fork_axle_lead"],
     "note": "= total fork offset (OEM caster/trail + photo R_f) - photo axle lead; no 2KF clamp offset is published (FOLLOWUP 6: none found)"},
    tol=TOL_CLAMP_OFFSET, formula="fork_offset_total - fork_axle_lead")
put("chassis", "chassis.fork_spacing", SPACING, "m", "estimated", est("MODELING-SHEET P8 leg spacing 0.195 (EST); no 2KF owner/aftermarket value "
                                                                     "found (OWNER-MEASUREMENTS 'Not found')", "sheet:P8"), tol=0.010)
put("chassis", "chassis.lower_clamp.centre", pt(*LC_AX), "m", "estimated",
    bsrc("under bracket on the steering axis at the photo axial position", "lower_clamp_leg"), tol=TOL_CLAMP_S)
put("chassis", "chassis.upper_clamp.centre", pt(*UC_AX), "m", "estimated",
    bsrc("upper bracket on the steering axis at the photo axial position", "upper_clamp_leg"), tol=TOL_CLAMP_S)
put("chassis", "chassis.fork.cap_top_r", leg_point(L_AXLE_TO_CAP, +1), "m", "estimated",
    bsrc("top of the right fork cap on the leg axis at the photo axial position", "fork_cap_top"), tol=[TOL_CLAMP_S, TOL_CLAMP_S, 0.01])
put("chassis", "chassis.fork.length_axle_to_cap", r4(L_AXLE_TO_CAP), "m", "estimated",
    bsrc("axle -> cap top along the leg, unladen (photo); sheet P11 had 0.850, the previous head-derived value was 0.899", "fork_cap_top",
         extra=["sheet:P11"]), tol=TOL_CLAMP_S)

# ── swingarm pivot: brochure photo + owner measurement (merge-xt600) ──
# Photo: the pivot-shaft nut + washer on the right frame gusset lies on the swingarm centreline (rear axle -> 'MONO CROSS' beam);
# the same feature is the SG2012 'pivot_candidate_washer'. Owner (Yami, tenere.co.uk 2013, 2KF steel arm off the bike): pivot-bolt
# centre -> front opening of the axle slot B = 485 mm, so pivot -> axle centre >= 485 + axle radius 8.5. The photo distance
# (normal, sigma = photo tol along the arm) is combined with that bound (truncated normal; upper bound slot mouth + 40 mm EST).
pn = BP["pivot_nut"]
PN = (pn["xyz"][0], pn["xyz"][1])
RR_PHOTO = TYR["rear"]["value"]
SA_PHOTO = math.hypot(PN[0], PN[1] - RR_PHOTO)
SA_DIR = math.atan2(PN[1] - RR_PHOTO, PN[0])
SA_SIG = math.hypot(pn["tol"][0] * math.cos(SA_DIR), pn["tol"][1] * math.sin(SA_DIR))
OWNER_B = 0.485
AXLE_R_REAR = 0.0085                                   # 17 mm axle body (dim:chassis.rear_wheel.axle_body_dia)
SA_MIN, SA_MAX = OWNER_B + AXLE_R_REAR, OWNER_B + AXLE_R_REAR + 0.040


def _phi(x):
    return math.exp(-0.5 * x * x) / math.sqrt(2 * math.pi)


def _Phi(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


_a, _b = (SA_MIN - SA_PHOTO) / SA_SIG, (SA_MAX - SA_PHOTO) / SA_SIG
_Z = _Phi(_b) - _Phi(_a)
SA_LEN = SA_PHOTO + SA_SIG * (_phi(_a) - _phi(_b)) / _Z
SA_TOL = max(0.008, SA_SIG * math.sqrt(1 + (_a * _phi(_a) - _b * _phi(_b)) / _Z - ((_phi(_a) - _phi(_b)) / _Z) ** 2))
PIVOT = (round(SA_LEN * math.cos(SA_DIR), 4), round(RR + SA_LEN * math.sin(SA_DIR), 4))
SA_LEN = math.hypot(PIVOT[0], PIVOT[1] - RR)
TOL_PIVOT = [max(BRO_TOL_FLOOR, round(SA_TOL, 3)), max(BRO_TOL_FLOOR, round(SA_TOL, 3)), 0.0]
put("chassis", "chassis.swingarm.pivot", pt(*PIVOT), "m", "estimated",
    {"doc": "PHOTO-BRO88+OWNER-XT600", "ptr": ["bro:pivot_nut", own("B, centre of the pivot bolt to the first opening of the wheel-axle gap: 485 mm"),
                                               "photo:pivot_candidate_washer", "sheet:P13"],
     "note": f"direction rear axle -> pivot nut on the brochure photo ({math.degrees(SA_DIR):.2f} deg, photo distance {SA_PHOTO*1000:.1f} "
             f"+- {SA_SIG*1000:.1f} mm) combined with the owner bound pivot->axle >= 485 + 8.5 = {SA_MIN*1000:.1f} mm (truncated normal, "
             f"upper bound {SA_MAX*1000:.1f} EST) -> {SA_LEN*1000:.1f} +- {SA_TOL*1000:.1f} mm. Old value (0.520, 0.445) was the "
             "inverse-variance mean of sheet P13 (0.543, 0.430) and the SG2012 candidate; the sheet guess is dropped."},
    tol=TOL_PIVOT, formula="axle + L*(cos a, sin a); a = photo direction, L = E[N(photo, sig) | owner bounds]")
put("chassis", "chassis.swingarm.length", r4(SA_LEN), "m", "derived", der("|pivot - rear axle| (photo + owner bound)", "key:chassis.swingarm.pivot",
                                                                         "key:chassis.axle.rear"),
    tol=round(SA_TOL, 4), formula="hypot(pivot.x, pivot.y - axle.rear.y)", note="sheet estimate 0.55 superseded")
SA_ANG = math.degrees(math.atan2(PIVOT[1] - RR, PIVOT[0]))
put("chassis", "chassis.swingarm.angle_deg", round(SA_ANG, 2), "deg", "derived", der("slope of pivot -> axle, rear end low (unladen, shock topped out)",
                                                                                     "key:chassis.swingarm.pivot"),
    tol=1.5, formula="atan2(pivot.y - axle.y, pivot.x)")

# ── countershaft from the chain (derived) at an estimated height ──
P_CHAIN = 15.875
N1, N2, LINKS = 15, 39, 102


def chain_centre_distance(L, n1, n2, p):
    # L = 2C/p + (n1+n2)/2 + ((n2-n1)/(2 pi))^2 * p/C  -> quadratic in x = C/p
    a, b, c = 2.0, (n1 + n2) / 2 - L, ((n2 - n1) / (2 * math.pi)) ** 2
    x = (-b + math.sqrt(b * b - 4 * a * c)) / (2 * a)
    return x * p


def chain_links(C, n1, n2, p):
    return 2 * C / p + (n1 + n2) / 2 + ((n2 - n1) / (2 * math.pi)) ** 2 * p / C


C_SPROCKETS = chain_centre_distance(LINKS, N1, N2, P_CHAIN) / 1000
# merge-xt600: the sheet P14 rule (20 mm below the pivot) puts the countershaft only 34 mm from the brochure mainshaft (clutch-cover
# centre), impossible for a gear pair with 43-44 teeth per pair (SI). Countershaft = point of the chain circle (radius C about the rear
# axle) at the gear centre distance from the mainshaft: module EST 2.875 +- 0.375 (2.5-3.25) -> 62.5 +- 8 mm. Of the two roots the
# upper one (near the pivot, small chain-length change over travel) is used; the lower root (70-90 mm below the pivot) is rejected.
MAINSHAFT = (BP["clutch_cover_centre"]["xyz"][0], BP["clutch_cover_centre"]["xyz"][1])
GEAR_TEETH_SUM = 43.5
GEAR_MODULE_EST, GEAR_MODULE_TOL = 2.875, 0.375


def _cs_on_chain_circle(dist, upper=True):
    best = None
    for i in range(30001):
        y_ = RR - 0.10 + i * 1e-5
        x_ = math.sqrt(C_SPROCKETS ** 2 - (y_ - RR) ** 2)
        f_ = math.hypot(x_ - MAINSHAFT[0], y_ - MAINSHAFT[1]) - dist
        if best is not None and best[2] * f_ < 0:
            if (upper and y_ > MAINSHAFT[1]) or (not upper and y_ < MAINSHAFT[1]):
                return x_, y_
        best = (x_, y_, f_)
    raise ValueError("no countershaft root")


GEAR_CC = GEAR_MODULE_EST * GEAR_TEETH_SUM / 2 / 1000
_cs_lo = _cs_on_chain_circle((GEAR_MODULE_EST - GEAR_MODULE_TOL) * GEAR_TEETH_SUM / 2000)
_cs_hi = _cs_on_chain_circle((GEAR_MODULE_EST + GEAR_MODULE_TOL) * GEAR_TEETH_SUM / 2000)
_cs_low_root = _cs_on_chain_circle(GEAR_CC, upper=False)
CS_X, CS_Y = _cs_on_chain_circle(GEAR_CC)
CS_X, CS_Y = round(CS_X, 4), round(CS_Y, 4)
CS_TOL = [round(math.hypot(abs(_cs_hi[0] - _cs_lo[0]) / 2, 0.014), 3), round(math.hypot(abs(_cs_hi[1] - _cs_lo[1]) / 2, 0.014), 3), 0.0]
CHAIN_Z = -0.085
put("chassis", "drive.countershaft_to_axle", r4(C_SPROCKETS), "m", "derived",
    der("chain-length formula, 102 links 520 (15.875), 15T/39T, at the fitted position (mid adjustment, slack 30-40 mm)",
        "sd:drive_chain/1", "sd:transmission/5", "dim:chassis.drive.sprocket_centre_distance_derived"),
    tol=0.010, formula="L = 2C/p + (N1+N2)/2 + ((N2-N1)/2pi)^2 p/C", verified=True, note="tol covers the chain-adjuster range")
put("chassis", "drive.countershaft", pt(CS_X, CS_Y), "m", "estimated",
    {"doc": "derived+PHOTO-BRO88", "ptr": ["key:drive.countershaft_to_axle", "bro:clutch_cover_centre", "sd:transmission/6", "sheet:P14"],
     "note": f"on the chain circle ({C_SPROCKETS*1000:.1f} mm about the rear axle) at the gear centre distance {GEAR_CC*1000:.1f} mm "
             f"(EST module {GEAR_MODULE_EST} +- {GEAR_MODULE_TOL} x 43.5 teeth per pair / 2) from the brochure mainshaft "
             f"({MAINSHAFT[0]:.3f}, {MAINSHAFT[1]:.3f}); upper root ({(CS_Y - PIVOT[1])*1000:+.0f} mm vs the pivot). The sprocket is hidden "
             "on the left side of the photo"},
    tol=CS_TOL, alt=[f"lower root ({_cs_low_root[0]:.3f}, {_cs_low_root[1]:.3f}) of the same construction"],
    rejected=[{"id": f"sheet P14 rule y = pivot - 0.020 -> ({math.sqrt(C_SPROCKETS ** 2 - (PIVOT[1] - 0.020 - RR) ** 2):.3f}, {PIVOT[1] - 0.020:.3f})",
               "reason": "only ~34 mm from the brochure mainshaft: no gear pair fits"}])
put("chassis", "drive.chain_line_z", CHAIN_Z, "m", "estimated", est("sheet P14/P15 chain line z = -0.085 (left)", "sheet:P14"), tol=0.010)
put("chassis", "drive.sprocket.front.centre", pt(CS_X, CS_Y, CHAIN_Z), "m", "estimated", est("countershaft at the chain line", "key:drive.countershaft"),
    tol=[CS_TOL[0], CS_TOL[1], 0.01])
put("chassis", "drive.sprocket.rear.centre", pt(0, RR, CHAIN_Z), "m", "estimated", est("rear axle at the chain line", "key:chassis.axle.rear"),
    tol=[0.0, TOL_RR, 0.01])

# ── shock & linkage (Monocross, relay arm 34L-2217A + connecting rod 34L-2217F) ──
# merge-xt600: eye-to-eye 0.335 (sheet EST) -> 0.395 (aftermarket replacement EXTENDED length, YSS MZ456-395TRL-02 + Works Performance
# 1999 15.56 in; owner figures 388 (becki) and 405/410 (Steffen) bracket it). The previous mount estimates were placed 0.335 apart
# along an arbitrary line; now a planar rising-rate linkage (relay arm on the swingarm, pull rod to the frame) is solved so that
#   (a) the shock fits between its eyes at the unladen static state (force-balance sag, ~0: the bike tops out unladen) and
#   (b) the OEM 235 mm wheel travel uses exactly the OEM 82 mm shock stroke (full bump = 395 - 82).
# The relay / rod points are estimates (no 2KF drawing); the upper frame eye is solved from (a) + (b).
E2E = 0.395
E2E_TOL = 0.008
e_st, p_st = sd("rear_suspension", "Shock absorber travel", 82.0)
STROKE = e_st["value"] / 1000
e_sf, _ = sd("rear_suspension", "Shock spring free length", 253.5)
e_si, _ = sd("rear_suspension", "Shock spring preload: installed spring length standard", 239.0)
e_sk, _ = sd("rear_suspension", "Shock spring rate K1", 100.0)
e_gp, _ = sd("rear_suspension", "Enclosed gas pressure", 1500.0)
K_SPRING = e_sk["value"] * 1000                                   # N/m
F_PRELOAD = K_SPRING * (e_sf["value"] - e_si["value"]) / 1000     # 1450 N
ROD_DIA = 0.016                                                   # YSS MZ456 rod 16 mm (43F replacement); OEM rod not documented
F_GAS = e_gp["value"] * 1000 * math.pi / 4 * ROD_DIA ** 2         # N, pushes the rod out
REAR_FRAC = 0.47                                                  # EST unladen rear axle load share
M_UNSPRUNG_R = 23.0                                               # EST kg: wheel, tyre, disc, caliper, sprocket, chain share, 1/2 arm + linkage
# EST relay/rod geometry (no source). Picked by a random search (scratch linksearch2.py) under: 395/313 mm shock between the eyes,
# rising rate ~3.2 -> 2.4, upper eye under the seat, links above the skid plate, and >= 15-20 mm clearance from the rear tyre
# (free radius, relay bosses r 20 mm, shock body r 28 / spring r 50 mm) over the full 235 mm travel.
LINK = {"relay_along_arm": 0.130, "relay_below_arm": 0.041, "rod_eye_rel": (0.015, -0.070), "shock_eye_rel": (0.070, -0.017),
        "rod_frame_rel_pivot": (0.023, -0.110)}


def _rot(v, a):
    c, s_ = math.cos(a), math.sin(a)
    return (c * v[0] - s_ * v[1], s_ * v[0] + c * v[1])


def _add(a, b):
    return (a[0] + b[0], a[1] + b[1])


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1])


def _dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


AXR = (0.0, RR)
_e = ((AXR[0] - PIVOT[0]) / SA_LEN, (AXR[1] - PIVOT[1]) / SA_LEN)
_n = (_e[1], -_e[0]) if -_e[0] < 0 else (-_e[1], _e[0])           # unit normal pointing down from the arm line
R0 = _add(PIVOT, (LINK["relay_along_arm"] * _e[0] + LINK["relay_below_arm"] * _n[0], LINK["relay_along_arm"] * _e[1] + LINK["relay_below_arm"] * _n[1]))
S0 = _add(R0, LINK["shock_eye_rel"])
C0 = _add(R0, LINK["rod_eye_rel"])
ROD_FRAME = _add(PIVOT, LINK["rod_frame_rel_pivot"])
L_ROD = _dist(C0, ROD_FRAME)
TH0 = math.atan2(PIVOT[1] - RR, PIVOT[0])
D_BUMP = TH0 - math.asin(math.sin(TH0) - TRAVEL_R / SA_LEN)


def link_state(d, phi_prev=0.0):
    """swingarm rotated by d (rad, + = axle up) -> (shock lower eye, relay angle, rear axle)."""
    Rr, Sr, Cr = (_add(PIVOT, _rot(_sub(q, PIVOT), -d)) for q in (R0, S0, C0))

    def g(ph):
        return _dist(_add(Rr, _rot(_sub(Cr, Rr), ph)), ROD_FRAME) - L_ROD
    lo, hi, step = phi_prev - 0.8003, phi_prev + 0.7997, 0.01
    roots, x0, g0 = [], lo, g(lo)
    while x0 < hi:
        x1 = x0 + step
        g1 = g(x1)
        if g0 * g1 < 0:
            a_, b_ = x0, x1
            for _ in range(60):
                m_ = 0.5 * (a_ + b_)
                if g(a_) * g(m_) <= 0:
                    b_ = m_
                else:
                    a_ = m_
            roots.append(0.5 * (a_ + b_))
        x0, g0 = x1, g1
    ph = min(roots, key=lambda r: abs(r - phi_prev))
    return _add(Rr, _rot(_sub(Sr, Rr), ph)), ph, _add(PIVOT, _rot(_sub(AXR, PIVOT), -d))


def circle_meet(c1, r1, c2, r2):
    d_ = _dist(c1, c2)
    a_ = (r1 * r1 - r2 * r2 + d_ * d_) / (2 * d_)
    h_ = math.sqrt(max(r1 * r1 - a_ * a_, 0.0))
    m_ = (c1[0] + a_ * (c2[0] - c1[0]) / d_, c1[1] + a_ * (c2[1] - c1[1]) / d_)
    cand = [(m_[0] + h_ * (c2[1] - c1[1]) / d_, m_[1] - h_ * (c2[0] - c1[0]) / d_),
            (m_[0] - h_ * (c2[1] - c1[1]) / d_, m_[1] + h_ * (c2[0] - c1[0]) / d_)]
    return max(cand, key=lambda q: q[1])                         # the frame eye is above the linkage


CURVE, _ph = [], 0.0
for k_ in range(21):
    S_k, _ph, ax_k = link_state(D_BUMP * k_ / 20, _ph)
    CURVE.append((S_k, ax_k))
S_BUMP = CURVE[-1][0]
SAG_SHOCK, L_REST = 0.0, E2E
for _ in range(3):
    UEYE = circle_meet(S0, L_REST, S_BUMP, E2E - STROKE)
    LS = [_dist(UEYE, S_k) for S_k, _ in CURVE]
    LEV = [(CURVE[i + 1][1][1] - CURVE[i][1][1]) / (LS[i] - LS[i + 1]) for i in range(20)]
    F_SHOCK_STATIC = (MASS * REAR_FRAC - M_UNSPRUNG_R) * 9.81 * LEV[0]
    SAG_SHOCK = max(0.0, (F_SHOCK_STATIC - F_PRELOAD - F_GAS) / K_SPRING)
    L_REST = E2E - SAG_SHOCK
EYE_LOWER, EYE_UPPER = S0, UEYE
LEV_MEAN = (CURVE[-1][1][1] - CURVE[0][1][1]) / (LS[0] - LS[-1])
SHOCK_LEAN = math.degrees(math.atan2(EYE_UPPER[0] - EYE_LOWER[0], EYE_UPPER[1] - EYE_LOWER[1]))

put("chassis", "chassis.shock.eye_to_eye", E2E, "m", "aftermarket-spec",
    {"doc": "FOLLOWUP-XT600", "ptr": [fu("Rear shock eye-to-eye, YSS MZ456-395TRL-02 (Wemoto application list)"),
                                      fu("Rear shock overall length, Works Performance 1999 guide"), fu("YSS MZ456-395TRL-02-85, Parts Europe distributor data"),
                                      own("das normale 2KF-Federbein hat 405mm"), own("Original 43F/2KF shock 388 mm")],
     "note": "extended eye-to-eye of the replacement shocks: YSS MZ456-395TRL-02 395 (+-5 adjustable; Wemoto lists 2KF 1987; Parts Europe: "
             "'extended length'), Works Performance 1999 'XT 600 86-89' 15.56 in = 395.2 (independent). OEM 2KF-22210 length not published; "
             "the YSS TUV list does not name the 2KF. Owner figures conflict (388 becki 2014, 405/410 Steffen 2011, both medium) and bracket "
             "395; tol covers 388-403"},
    tol=E2E_TOL, verified=True,
    alt=["owner: 388 mm (becki 2014, 43F/2KF)", "owner: 405 / 410 mm (Steffen, xt-foren.de 2011)", "YSS MZ456-415TR-04 415 (43F raised option)"],
    rejected=[{"id": "MODELING-SHEET ~0.335 EST", "reason": "60 mm below every source (FOLLOWUP 1)"},
              {"id": "HUBB relay of the Works guide 15.74 in (399.8)", "reason": "second-hand relay; the archived 1999 guide says 15.56 in (FOLLOWUP 4)"},
              {"id": "Bitubo Y0011XZE11 393 / 90 stroke", "reason": "Tenere 34L part; OEM 2KF stroke is 82"},
              {"id": "EPM/Hyperpro snippet 389 (XT600Z)", "reason": "unverified snippet, Tenere"}])
put("chassis", "chassis.shock.length_rest", r4(L_REST), "m", "derived",
    der(f"eye-to-eye at the unladen static state = 395 - static sag at the shock ({SAG_SHOCK*1000:.1f} mm): rear sprung load "
        f"({MASS:.0f} kg x {REAR_FRAC} - {M_UNSPRUNG_R:.0f} kg unsprung, EST) x initial leverage {LEV[0]:.2f} = {F_SHOCK_STATIC:.0f} N vs spring "
        f"preload {F_PRELOAD:.0f} N (100 N/mm x (253.5 - 239)) + gas {F_GAS:.0f} N (1500 kPa on a {ROD_DIA*1000:.0f} mm rod): the unladen "
        "bike sits topped out", "key:chassis.shock.eye_to_eye", "sd:rear_suspension/0"),
    tol=0.004, formula="E2E - max(0, (F_static - F_preload - F_gas)/k)")
put("chassis", "chassis.shock.eye_lower", pt(*EYE_LOWER), "m", "estimated",
    est(f"no source: shock eye on the relay arm 34L-2217A; relay pivot {LINK['relay_along_arm']*1000:.0f} mm behind the swingarm pivot along "
        f"the arm and {LINK['relay_below_arm']*1000:.0f} mm below it, eye {LINK['shock_eye_rel']} m from the relay pivot (typical Monocross "
        "linkage; chosen so that the solved frame eye lands under the seat and the leverage is rising-rate)",
        "fiche:2KF-EUR87-0021/ref22", "key:chassis.swingarm.pivot", doc="PLAN"), tol=[0.04, 0.04, 0.0])
put("chassis", "chassis.shock.eye_upper", pt(*EYE_UPPER), "m", "estimated",
    {"doc": "derived+PLAN", "ptr": ["key:chassis.shock.eye_lower", "key:chassis.shock.length_rest", "key:shock.stroke", "key:chassis.travel.rear"],
     "note": f"solved: |eye_upper - eye_lower(rest)| = {L_REST*1000:.1f} mm and |eye_upper - eye_lower(full bump, 235 mm wheel travel)| = "
             f"{(E2E - STROKE)*1000:.0f} mm (395 - OEM stroke 82); shock leans {SHOCK_LEAN:.1f} deg forward at the top. Frame cross-member "
             "position is not documented; tol from the estimated linkage"},
    tol=[0.04, 0.04, 0.0], formula="circle intersection (rest, full bump)")

# ── engine (brochure photo; SG2012 kept as a cross-check) ──
cl_b = BP["clutch_cover_centre"]["xyz"]
sc_b = BP["small_round_cover"]["xyz"]
PRIMARY_CC_EST = 0.115
CRANK_A = (cl_b[0] + PRIMARY_CC_EST, cl_b[1])          # crank level with the mainshaft, one primary centre distance ahead
CRANK_B = (sc_b[0], sc_b[1])                           # small round cover = crank end (unidentified)
CRANK = (round((CRANK_A[0] + CRANK_B[0]) / 2, 3), round((CRANK_A[1] + CRANK_B[1]) / 2, 3))
put("chassis", "engine.crank_centre", pt(*CRANK), "m", "estimated",
    bsrc(f"mean of (a) brochure clutch-cover centre ({cl_b[0]:.3f}, {cl_b[1]:.3f}) + EST primary centre distance {PRIMARY_CC_EST} m forward "
         f"(74/31 primary, module unknown) = ({CRANK_A[0]:.3f}, {CRANK_A[1]:.3f}) and (b) the small round cover ahead of it "
         f"({CRANK_B[0]:.3f}, {CRANK_B[1]:.3f}, crank-end candidate); x agrees to {abs(CRANK_A[0]-CRANK_B[0])*1000:.0f} mm, y spread "
         f"{abs(CRANK_A[1]-CRANK_B[1])*1000:.0f} mm -> y tol kept. Old (0.726, 0.453) mixed sheet P19 and SG2012",
         "clutch_cover_centre", "small_round_cover", extra=["sheet:P19", "photo:clutch_cover_centre"]),
    tol=[0.02, 0.045, 0.0])
fins = [PHOTO["cylinder_fin_line_1"]["fin_slope_deg_down_forward"], PHOTO["cylinder_fin_line_2"]["fin_slope_deg_down_forward"]]
TILT_SG = sum(fins) / 2
fa_, fb_ = BP["fin_a"]["xyz"], BP["fin_b"]["xyz"]
TILT_BRO = math.degrees(math.atan2(fa_[1] - fb_[1], fb_[0] - fa_[0]))
W_BRO, W_SG = 1 / 1.5 ** 2, 1 / 3.0 ** 2
TILT = round((W_BRO * TILT_BRO + W_SG * TILT_SG) / (W_BRO + W_SG), 1)
put("chassis", "engine.cyl_tilt_deg", TILT, "deg", "estimated",
    {"doc": "PHOTO-BRO88+PHOTO-SG2012", "ptr": ["bro:fin_a", "bro:fin_b", "photo:cylinder_fin_line_1", "photo:cylinder_fin_line_2", "sd:engine/1", "sheet:P20"],
     "note": f"fins are normal to the cylinder axis: brochure fin direction (structure tensor, 4 windows) back-projected = {TILT_BRO:.1f} deg "
             f"(+-1.5), SG2012 fin lines {fins[0]:.1f} / {fins[1]:.1f} (+-3, leaning bike, strong perspective); inverse-variance mean. "
             "SI says only 'forward-inclined'; no published angle (FOLLOWUP 6)"}, tol=2.0, formula="(w1*bro + w2*sg)/(w1+w2)")
CYL_AXIS = (math.sin(math.radians(TILT)), math.cos(math.radians(TILT)))
put("chassis", "engine.cylinder_axis", pt(*CYL_AXIS), "unit", "derived", der("(sin tilt, cos tilt, 0)", "key:engine.cyl_tilt_deg"),
    tol=0.035, formula="(sin(t), cos(t), 0)")

# ── rider & lamps & extremities (brochure photo; SG2012 values kept only in the cross-checks) ──
fx, fy, _fz, ftol = bro("footpeg_end")
put("chassis", "rider.footpeg", pt(fx, fy, 0.20), "m", "estimated",
    bsrc("right rider footpeg: end view of the peg below the pivot back-projected on z +0.26 (peg tip), reported at the peg centre z 0.20 "
         "(sheet P23 z; mirror z for left); was sheet P23 (0.56, 0.38). Brake pedal top 5-10 mm below the footrest top (SI p.48)",
         "footpeg_end", extra=["sheet:P23", "sd:controls/1"]), tol=[ftol[0], ftol[1], 0.02])
sx, sy, _sz, stol = bro("seat_low")
SEAT_X = round(sx, 3)
put("chassis", "rider.seat_low_point", pt(SEAT_X, SEAT_H), "m", "estimated",
    {"doc": "2KF-SI1+PHOTO-BRO88", "ptr": ["sd:general/6", "bro:seat_low", "sheet:P18", "photo:seat_top_lowest_visible"],
     "note": f"y = OEM seat height (exact; brochure photo gives {sy:.3f}); x = middle of the flat lowest stretch of the seat top line on the "
             f"brochure photo (350-420 px); was mean of sheet P18 0.60 and SG2012 0.529"},
    tol=[stol[0], 0.001, 0.0])
put("chassis", "rider.seat_h_point", pt(SEAT_X + 0.03, SEAT_H + 0.09), "m", "estimated",
    est("no source: hip joint ~90 mm above and ~30 mm behind the seat low point (seated rider, typical)", "key:rider.seat_low_point", doc="PLAN"),
    tol=[0.04, 0.03, 0.0])
gx, gy, gz, gtol = bro("grip")
put("chassis", "rider.grip", pt(gx, gy, gz), "m", "estimated",
    bsrc("right grip centre on the brochure photo, back-projected on z +0.36 (half of an EST 0.72 m grip span; mirror z); was sheet P12 "
         "(0.95, 1.17)", "grip", extra=["sheet:P12"]), tol=[gtol[0], gtol[1], 0.02])
put("chassis", "rider.grip_end", pt(gx, gy, 0.41), "m", "estimated",
    est("bar end: half of an EST 0.82 m bar 47N-26111 at the grip's x/y; hand-guard tips at z +-0.4425 (OEM width 885)", "key:rider.grip",
        "key:vehicle.width"), tol=[gtol[0], gtol[1], 0.015])
hx, hy, _hz, htol = bro("headlight_cowl_front")
put("chassis", "lamp.headlight", pt(hx - 0.02, hy), "m", "estimated",
    bsrc("lens centre: front edge of the headlight cowl at mid-height on the brochure photo, 20 mm behind it (lens recessed in the cowl, EST); "
         "was (1.22, 0.96) PLAN", "headlight_cowl_front"), tol=[max(htol[0], 0.015), htol[1], 0.0])
tl = BP["tail_lens"]["xyz"]
put("chassis", "lamp.tail", pt(tl[0], tl[1]), "m", "estimated",
    bsrc("tail-light lens centre back-projected on z = 0; SG2012 gave (-0.311, 0.941)", "tail_lens", extra=["photo:tail_light_lens"]),
    tol=[bro("tail_lens")[3][0], bro("tail_lens")[3][1], 0.0])
mo = BP["muffler_outlet"]["xyz"]
put("chassis", "exhaust.outlet", pt(mo[0], mo[1], 0.12), "m", "estimated",
    bsrc("muffler end cap (outlet pipe 2KF-14752), right side, back-projected on z = +0.12 (EST); SG2012 gave (-0.220, 0.822)", "muffler_outlet",
         extra=["photo:muffler_outlet", "fiche:2KF-EUR87-0010/ref11"]), tol=[bro("muffler_outlet")[3][0], bro("muffler_outlet")[3][1], 0.03])
rf = BP["rear_fender_tip"]["xyz"]
FRONT_MOST = r4(WB + RF)
put("chassis", "vehicle.front_end_x", FRONT_MOST, "m", "derived",
    {"doc": "derived+PHOTO-BRO88", "ptr": ["key:vehicle.wheelbase", "key:wheel.front.radius", "bro:front_fender_tip"],
     "note": "front-most point = front tyre (the high front fender ends at x ~1.64, behind the tyre front, on the brochure photo)"},
    tol=TOL_RF, formula="wheelbase + R_f")
REAR_MOST = r4(FRONT_MOST - LEN)
put("chassis", "vehicle.rear_end_x", REAR_MOST, "m", "derived",
    {"doc": "derived+PHOTO-BRO88", "ptr": ["key:vehicle.front_end_x", "key:vehicle.length", "bro:rear_fender_tip", "sheet:P21"],
     "note": f"= front_end_x - OEM length 2210: the UK number-plate holder that hangs below and behind the fender tip ({rf[0]:.3f}) and runs "
             "off the left edge of the brochure image; was the SG2012 fender tip -0.366 with the front fender assumed front-most"},
    tol=TOL_RF + 0.001, formula="front_end_x - length")
put("chassis", "bodywork.rear_fender.tip", pt(rf[0], rf[1]), "m", "estimated", bsrc("rear-most point of the rear fender", "rear_fender_tip"),
    tol=[bro("rear_fender_tip")[3][0], bro("rear_fender_tip")[3][1], 0.0])
put("chassis", "fuel.tank.top", pt(*BP["tank_top_front"]["xyz"][:2]), "m", "estimated",
    bsrc("front top corner of the tank shell on z = 0; SG2012 gave (0.842, 1.051)", "tank_top_front", extra=["photo:tank_top_front"]),
    tol=[bro("tank_top_front")[3][0], bro("tank_top_front")[3][1], 0.0])
put("chassis", "fuel.tank.top_max", pt(*BP["tank_top"]["xyz"][:2]), "m", "estimated", bsrc("highest point of the tank shell (cap excluded)", "tank_top"),
    tol=[bro("tank_top")[3][0], bro("tank_top")[3][1], 0.0])
put("chassis", "fuel.cap.top", pt(*BP["fuel_cap_top"]["xyz"][:2]), "m", "estimated", bsrc("top of the filler cap", "fuel_cap_top"),
    tol=[bro("fuel_cap_top")[3][0], bro("fuel_cap_top")[3][1], 0.0])
TANK_X0 = round(BP["tank_rear_top"]["xyz"][0], 3)
TANK_Y1 = round(BP["tank_top"]["xyz"][1], 3)
put("chassis", "fuel.tank.box_centre", pt((TANK_X0 + 1.00) / 2, (0.80 + TANK_Y1) / 2), "m", "estimated",
    est(f"centre of the tank envelope (see bodywork.json): x {TANK_X0}-1.00, y 0.80-{TANK_Y1}", "key:bodywork.tank.envelope", doc="PHOTO-BRO88"),
    tol=[0.03, 0.03, 0.0])

# ── layout sides (stage 0.1 gate) ──
# (side, value, tag, doc, ptr, note): oem-manual only where an OEM document states the side
SIDES = [
    ("chain", "L", "estimated", "PHOTO-SG2012", ["fiche:2KF-EUR87-0028/ref22"],
     "photo: chain and sprocket behind the far (left) side; matches ARCHITECTURE.md (chain left)"),
    ("sprocket_front", "L", "estimated", "PHOTO-SG2012", ["fiche:2KF-EUR87-0015/ref26"], "with the chain"),
    ("sprocket_rear", "L", "estimated", "PHOTO-SG2012", ["fiche:2KF-EUR87-0028/ref10"], "with the chain"),
    ("disc_front", "L", "oem-manual", "CMSNL-2KF-EU", ["fiche:2KF-EUR87-0027/ref21", "fiche:2KF-EUR87-0027/ref05"],
     "C12: caliper 1VJ-25810-10 is 'CALIPER ASSY (LEFT)'; the disc 43F-25831 name '(RIGHT)' is a 43F carry-over. Photo agrees: "
     "disc + red caliper visible only through the spokes on the far (left) side"),
    ("caliper_front", "L", "oem-manual", "CMSNL-2KF-EU", ["fiche:2KF-EUR87-0027/ref21"], "1VJ-25810-10 CALIPER ASSY (LEFT)"),
    ("disc_rear", "R", "estimated", "PHOTO-SG2012", ["fiche:2KF-EUR87-0029/ref01"],
     "photo: rear disc and caliper bracket 2KF-25819 on the near (right) side, opposite the chain"),
    ("caliper_rear", "R", "estimated", "PHOTO-SG2012", ["fiche:2KF-EUR87-0028/ref30"], "with the rear disc"),
    ("brake_pedal", "R", "oem-manual", "2KF-SI1", ["sd:brakes/1"], "SI: rear brake 'right foot'"),
    ("rear_master_cyl", "R", "estimated", "2KF-SI1", ["sd:brakes/1"], "next to the right-foot pedal"),
    ("shift_lever", "L", "oem-manual", "2KF-SI1", ["sd:transmission/1"], "SI: operation 'left foot'"),
    ("kickstarter", "R", "estimated", "PLAN", [], "Yamaha XT kick lever on the right crankcase cover (not stated in the sources read)"),
    ("exhaust", "R", "estimated", "PHOTO-SG2012", ["fiche:2KF-EUR87-0010/ref06", "photo:muffler_outlet"], "muffler 2KF-14711 high on the right"),
    ("oil_tank", "R", "estimated", "MODELING-SHEET", ["fiche:2KF-EUR87-0020/ref24"], "oil tank 34L-21750 behind the right side cover"),
    ("clutch_cover", "R", "estimated", "PHOTO-SG2012", ["photo:clutch_cover_centre"], "round clutch cover on the right"),
    ("cam_chain", "L", "oem-manual", "2KF-SI1", ["sd:camshaft/0"], "SI: camshaft 'Chain drive (left side)'"),
    ("generator_cover", "L", "estimated", "PLAN", ["sd:camshaft/0"], "magneto with the cam chain on the left (inferred)"),
    ("sidestand", "L", "estimated", "PHOTO-SG2012", ["fiche:2KF-EUR87-0032/ref13"], "photo: stand on the far side, bike leaning away"),
]
for k, v, tag, doc, ptrs, note in SIDES:
    put("chassis", f"layout.side.{k}", v, None, tag, {"doc": doc, "ptr": ptrs, "note": note}, tol=0 if tag == "estimated" else None,
        verified=tag == "oem-manual")

# ════════════════════════════ fork ════════════════════════════
put("fork", "fork.tube_od", 41.0, "mm", "oem-brochure",
    {"doc": "BROCHURE-88E", "ptr": [fu("| Fork stanchion diameter and front travel (brochure callout) | 41 (stanchion); 255 (travel)"),
                                    fu("| Fork oil seal, Athena P40FORK455053 | 41 x 53 x 10.5"), fu("| Fork oil seal, All Balls 55-116 | 41 x 53 x 10.5"),
                                    "fiche:2KF-EUR87-0024", dm("chassis.front_fork.stanchion_diameter", 41)[1]],
     "note": "MC-XT600-88E inside spread callout '41mm-diameter stanchions' ('For 1987' = 2KF); cross-checks: seal 41x53x10.5 from two "
             "aftermarket listings = fiche seal 43F-23145-10 (shared 43F/2KF), TNK tube OD 41; was 'estimated' (de.wikipedia only, C7)"},
    tol=0.1, verified=True,
    rejected=[{"id": "TNK tube length 660 (WRS 194078)", "reason": "43F tube 43F-23110-10; the 2KF has 2KF-23110-00 (FOLLOWUP 4)"}])
put("fork", "fork.oil_seal", {"d": 41.0, "D": 53.0, "B": 10.5, "partNo": "43F-23145-10", "qty": 2}, "mm", "aftermarket-spec",
    {"doc": "FOLLOWUP-XT600", "ptr": [fu("| Fork oil seal, Athena P40FORK455053 | 41 x 53 x 10.5"), fu("| Fork oil seal, All Balls 55-116 | 41 x 53 x 10.5"),
                                      "fiche:2KF-EUR87-0024"],
     "note": "Athena P40FORK455053 and All Balls 55-116 (XT600 1984-1995); the 2KF fiche lists OIL SEAL 43F-23145-10"}, tol=0.1, verified=True)
e, p = sd("torque_chassis", "Front fork cap bolt", 23.0)
put("fork", "fork.cap.thread", "M38x1.0", None, "oem-manual", src_sd(e, p), verified=ver(e))
put("fork", "fork.cap.torque", 23.0, "Nm", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("front_suspension", "Front fork travel", 255.0)
put("fork", "fork.travel", 255.0, "mm", "oem-manual", src_sd(e, p), tol=1.0, verified=ver(e))
e, p = sd("front_suspension", "Fork spring free length", 414.5)
put("fork", "fork.spring.free_length", 414.5, "mm", "oem-manual", src_sd(e, p), limit=e["service_limit"], verified=ver(e),
    rejected=[{"id": "dim:chassis.front_fork.spring_free_length_3aj (603)", "reason": "3AJ"}, {"id": "dim:...xt600e (478)", "reason": "XT600E"}])
e, p = sd("front_suspension", "Fork spring rate K1", 4.6)
put("fork", "fork.spring.rate", 4.6, "N/mm", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("front_suspension", "Fork oil quantity", 537.0)
put("fork", "fork.oil.volume_per_leg", 537.0, "cm3", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("front_suspension", "Fork oil level", 140.0)
put("fork", "fork.oil.level", 140.0, "mm", "oem-manual", src_sd(e, p, note="from top of inner tube, compressed, no spring"), verified=ver(e))
put("fork", "fork.air_pressure", 0, "kPa", "oem-manual", src_sd(*sd("front_suspension", "Fork air pressure"), note="std 0, range 0-100"), verified=True)
e, p = sd("torque_chassis", "Fork damper rod bolt", 62.0)
put("fork", "fork.damper_bolt", {"thread": "M14x1.5", "torque_Nm": 62.0}, None, "oem-manual", src_sd(e, p, note="as printed; LOCTITE"), verified=ver(e))
put("fork", "fork.length_axle_to_cap", r4(L_AXLE_TO_CAP * 1000), "mm", "estimated", est("see chassis.fork.length_axle_to_cap", "key:chassis.fork.length_axle_to_cap",
                                                                                       doc="PHOTO-BRO88"), tol=round(TOL_CLAMP_S * 1000, 1))
put("fork", "fork.inner_tube.length", 600.0, "mm", "estimated",
    est("no source: cap top to bottom of a 41 mm inner tube 2KF-23110 for 255 mm travel (typical); replace with a measurement", doc="PLAN"), tol=40.0)
put("fork", "fork.outer_tube.od", 54.0, "mm", "estimated", est("no source: slider OD for a 41 mm stanchion (typical 52-56)", doc="PLAN"), tol=3.0)
put("fork", "fork.boot", "43F-23191-10 Chappy Red, x2", None, "oem-manual", {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0024/ref49"]}, verified=True)
put("fork", "fork.leg_axis_r.bottom_at_axle", leg_point(0.0, +1), "m", "estimated",
    {"doc": "derived+PHOTO-BRO88", "ptr": ["key:chassis.axle.front", "key:chassis.fork_axle_lead", "key:chassis.fork_spacing"],
     "note": f"foot of the perpendicular from the front axle to the right leg axis (axle leads the leg by {AXLE_LEAD*1000:.0f} mm, photo)"},
    tol=[TOL_LEAD, TOL_LEAD, 0.01], formula="axle - fork_axle_lead * N")

# ════════════════════════════ triple clamp / steering ════════════════════════════
put("triple_clamp", "triple_clamp.offset", r4(CLAMP_OFFSET * 1000), "mm", "estimated", est("= chassis.clamp_offset", "key:chassis.clamp_offset",
                                                                                        doc="derived+PHOTO-BRO88"), tol=round(TOL_CLAMP_OFFSET * 1000, 1))
put("triple_clamp", "triple_clamp.fork_spacing", SPACING * 1000, "mm", "estimated", est("= chassis.fork_spacing", "key:chassis.fork_spacing"), tol=10.0)
put("triple_clamp", "triple_clamp.crown.part", "43F-23435-00-35 (silver)", None, "oem-manual", {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0023/ref18"]}, verified=True)
put("triple_clamp", "triple_clamp.under_bracket.part", "2KF-23340-00", None, "oem-manual", {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0024/ref51"]}, verified=True)
e, p = sd("torque_chassis", "Upper bracket and inner tube", 23.0)
put("triple_clamp", "triple_clamp.crown.pinch_bolt", {"thread": "M8x1.25", "torque_Nm": 23.0}, None, "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("torque_chassis", "Under bracket and front fork", 23.0)
put("triple_clamp", "triple_clamp.under.pinch_bolt", {"thread": "M8x1.25", "torque_Nm": 23.0, "qty": 4}, None, "oem-manual",
    src_sd(e, p, note="bolts 90109-08397 x4 (fiche 0024 ref53)"), verified=ver(e))
e, p = sd("torque_chassis", "Upper bracket and steering stem", 95.0)
put("triple_clamp", "steering.stem_nut", {"thread": "M14x1.25", "torque_Nm": 95.0}, None, "oem-manual", src_sd(e, p), verified=ver(e),
    rejected=[{"id": "dim:chassis.fastener.handle_crown_steering_shaft (72, XT600E)", "reason": "2KF value is 95"}])
e, p = sd("torque_chassis", "Steering stem and ring nut", 6.0)
put("triple_clamp", "steering.ring_nut", {"thread": "M25x1.0", "torque_Nm": 6.0, "seat_torque_Nm": 38}, None, "oem-manual",
    src_sd(e, p, note="tighten to ~38 Nm, back off one turn, then 6 Nm"), verified=ver(e))
put("triple_clamp", "steering.bearing.upper", {"partNo": "93332-00008", "d": 25, "D": 47, "B": 15, "type": "taper roller"}, "mm", "aftermarket-spec",
    src_dm(*dm("chassis.steering.bearing_upper_aftermarket"), note="SSH90-1 kit listing on CMSNL"), tol=0.5, verified=False)
put("triple_clamp", "steering.bearing.lower", {"partNo": "93332-00023", "d": 30, "D": 55, "B": 17, "type": "taper roller"}, "mm", "aftermarket-spec",
    src_dm(*dm("chassis.steering.bearing_lower_aftermarket"), note="fiche name '47MM' conflicts with D=55 of the kit listing; unresolved"), tol=0.5, verified=False)
put("triple_clamp", "steering.stem.dia_lower", 30.0, "mm", "derived", der("bore of the lower steering bearing (aftermarket kit)", "key:steering.bearing.lower"), tol=0.5,
    formula="bearing d")
e, p = sd("torque_chassis", "Handlebar (holder bolts)", 20.0)
put("triple_clamp", "handlebar.holder_upper_bolt", {"thread": "M8x1.25", "torque_Nm": 20.0, "qty": 4}, None, "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("torque_chassis", "Handlebar holder (lower)", 30.0)
put("triple_clamp", "handlebar.holder_lower_nut", {"thread": "M10x1.25", "torque_Nm": 30.0, "qty": 2}, None, "oem-manual", src_sd(e, p), verified=ver(e))
put("triple_clamp", "handlebar.dia", 22.2, "mm", "estimated", est("7/8 in bar 47N-26111 (EST; not printed)", "sheet:4 handlebar"), tol=0.5)
put("triple_clamp", "handlebar.width", 820.0, "mm", "estimated", est("sheet: 0.80-0.83 EST", "sheet:4 handlebar"), tol=20.0)
put("triple_clamp", "steering.lock_deg", 40.0, "deg", "estimated",
    est("no source; photo fit found ~30 deg of steer on the parked bike (not necessarily at the stop)", "photo_xcheck/camera_fl9.json", doc="PLAN"), tol=8.0)

# ════════════════════════════ swingarm ════════════════════════════
put("swingarm", "swingarm.pivot", pt(*PIVOT), "m", "estimated", est("= chassis.swingarm.pivot", "key:chassis.swingarm.pivot", doc="PHOTO-BRO88+OWNER-XT600"),
    tol=TOL_PIVOT)
put("swingarm", "swingarm.length", r4(SA_LEN * 1000), "mm", "derived", der("= chassis.swingarm.length", "key:chassis.swingarm.length"),
    tol=round(SA_TOL * 1000, 1))
YAMI = "Yami (Tomas), tenere.co.uk 17 Apr 2013, 2KF steel arm off the bike"
put("swingarm", "swingarm.pivot_to_slot_front", 485.0, "mm", "owner-measured",
    {"doc": "OWNER-XT600", "ptr": [own("B, centre of the pivot bolt to the first opening of the wheel-axle gap: 485 mm")],
     "note": YAMI + "; NOT pivot-to-axle: stops at the front of the axle slot (lower bound for swingarm.length = 485 + axle radius)"},
    tol=3.0, verified=False)
put("swingarm", "swingarm.width_over_dust_caps", 205.0, "mm", "owner-measured",
    {"doc": "OWNER-XT600", "ptr": [own("A, outside dust cap to outside dust cap: 205 mm")], "note": YAMI + " (43F aluminium arm also 205)"},
    tol=3.0, verified=False)
put("swingarm", "swingarm.inside_legs", 265.0, "mm", "owner-measured",
    {"doc": "OWNER-XT600", "ptr": [own("C, inside the swingarm legs: 265 mm")], "note": YAMI + " (43F: 222); clear width for the 120/90-17 tyre and sprocket"},
    tol=3.0, verified=False)
put("swingarm", "swingarm.mass", 8.0, "kg", "owner-measured",
    {"doc": "OWNER-XT600", "ptr": [own("2KF steel swingarm, linkage included, weight 8.0 kg")], "note": YAMI + "; linkage included"},
    tol=0.3, verified=False,
    rejected=[{"id": "engine-mount boss width D 80 mm (Yami guess)", "reason": "guessed, never checked (OWNER-MEASUREMENTS)"}])
put("swingarm", "swingarm.material", "box-section high-tensile steel, grease nipples at the pivot (2KF; 43F had aluminium)", None, "oem-brochure",
    {"doc": "BROCHURE-88E", "ptr": [fu("box-section high-tensile steel, grease nipples at pivot"), dm("chassis.swingarm.material_2kf")[1]],
     "note": "brochure caption (clipped at the gutter); steel also in dimensions.json"}, verified=True)
put("swingarm", "swingarm.part", "2KF-22110-00/-01 REAR ARM COMP.", None, "oem-manual", {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0021/ref01"]}, verified=True)
e, p = sd("torque_chassis", "Pivot shaft (swingarm)", 85.0)
put("swingarm", "swingarm.pivot_shaft", {"partNo": "34K-22141-01", "thread": "M14x1.5", "torque_Nm": 85.0}, None, "oem-manual", src_sd(e, p, extra_ptr=["fiche:2KF-EUR87-0021/ref48"]), verified=ver(e))
put("swingarm", "swingarm.pivot_shaft.dia", 17.0, "mm", "estimated",
    est("no source; > thread M14 (lower bound, sd:derived_for_modelling/2); bushes 90380-22111 suggest a 22 mm bore of the needle race", doc="PLAN"),
    tol=3.0, verified=False)
put("swingarm", "swingarm.pivot_seal", {"d": 35, "D": 41.5, "B": 8, "qty": 3}, "mm", "oem-manual",
    src_dm(*dm("chassis.swingarm.pivot_oil_seal"), note="93108-35004 x3 (fiche 0021 ref07)"), verified=True)
put("swingarm", "swingarm.pivot_bearing", {"partNo": "93317-32231", "type": "cylindrical (needle) bearing", "qty": 2}, None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0021/ref03"]}, verified=True)
e, p = sd("swingarm", "Swingarm side clearance", [0.4, 0.7])
put("swingarm", "swingarm.side_clearance", 0.55, "mm", "oem-manual", src_sd(e, p), min=0.4, max=0.7, verified=ver(e))
e, p = sd("swingarm", "Swingarm free play limit")
put("swingarm", "swingarm.free_play_limit", e["service_limit"], "mm", "oem-manual",
    src_sd(e, p, note="service limit at the swingarm end", extra_ptr=[dm("chassis.swingarm.free_play_limit_end", e["service_limit"])[1]]), verified=True)
put("swingarm", "swingarm.chain_adjuster", {"pullers": ["3Y1-25388-01", "3Y1-25389"], "torque_Nm": 23.0, "thread": "M8x1.25"}, None, "oem-manual",
    src_sd(*sd("torque_chassis", "Chain puller (adjuster)", 23.0), extra_ptr=["fiche:2KF-EUR87-0028/ref25", "fiche:2KF-EUR87-0028/ref26"]), verified=True)
put("swingarm", "swingarm.chain_case", "34L-22311-01 CASE, CHAIN; guard 34L-22153; protector 2KF-22147", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0021/ref44", "fiche:2KF-EUR87-0021/ref13", "fiche:2KF-EUR87-0021/ref15"]}, verified=True)
put("swingarm", "swingarm.caliper_bracket", {"partNo": "2KF-25819", "bolt": "M10x1.25", "torque_Nm": 45.0}, None, "oem-manual",
    src_sd(*sd("torque_chassis", "Caliper bracket and swingarm", 45.0), extra_ptr=["fiche:2KF-EUR87-0028/ref30"]), verified=True)
put("swingarm", "swingarm.section", {"w": 40, "h": 60}, "mm", "estimated", est("no source: steel box section at the pivot end, photo proportions", doc="PHOTO-SG2012"),
    tol=10.0)

# ════════════════════════════ shock & linkage ════════════════════════════
put("shock_linkage", "shock.eye_to_eye", r4(E2E * 1000), "mm", "aftermarket-spec",
    {"doc": "FOLLOWUP-XT600", "ptr": ["key:chassis.shock.eye_to_eye"], "note": "= chassis.shock.eye_to_eye (YSS MZ456-395TRL-02 / Works 15.56 in)"},
    tol=E2E_TOL * 1000, verified=True)
put("shock_linkage", "shock.length_rest", r4(L_REST * 1000), "mm", "derived", der("= chassis.shock.length_rest", "key:chassis.shock.length_rest"), tol=4.0)
put("shock_linkage", "shock.length_full_bump", r4((E2E - STROKE) * 1000), "mm", "derived",
    der("eye-to-eye fully compressed = 395 - OEM stroke 82", "key:chassis.shock.eye_to_eye", "key:shock.stroke"), tol=E2E_TOL * 1000, formula="E2E - stroke")
put("shock_linkage", "shock.static_sag", r4(SAG_SHOCK * 1000), "mm", "derived",
    der("static (unladen) compression at the shock from the force balance in chassis.shock.length_rest", "key:chassis.shock.length_rest"),
    tol=5.0, formula="max(0, (F_static - F_preload - F_gas)/k)")
put("shock_linkage", "shock.eye_upper", pt(*EYE_UPPER), "m", "estimated", est("= chassis.shock.eye_upper", "key:chassis.shock.eye_upper", doc="derived+PLAN"),
    tol=[0.04, 0.04, 0.0])
put("shock_linkage", "shock.eye_lower", pt(*EYE_LOWER), "m", "estimated", est("= chassis.shock.eye_lower", "key:chassis.shock.eye_lower", doc="PLAN"), tol=[0.04, 0.04, 0.0])
put("shock_linkage", "shock.eye_upper.bore", 12.0, "mm", "aftermarket-spec",
    {"doc": "FOLLOWUP-XT600+OWNER-XT600", "ptr": [fu("Top 12x34mm, Bottom 14x36/38mm"), own("Upper eye 35 mm wide, ID 12 mm"),
                                                 "key:shock.mount_upper"],
     "note": "YSS fitment 'Top 12x34' (pin bore x width, FOLLOWUP's reading) and becki 2014 'ID 12'; M12 frame bolt (SI torque table)"},
    tol=0.5, verified=True)
put("shock_linkage", "shock.eye_lower.bore", 14.0, "mm", "aftermarket-spec",
    {"doc": "FOLLOWUP-XT600+OWNER-XT600", "ptr": [fu("Top 12x34mm, Bottom 14x36/38mm"), own("Lower eye 34 mm wide, ID 14 mm"),
                                                 "fiche:2KF-EUR87-0022/ref18"],
     "note": "YSS 'Bottom 14x36/38' and becki 'ID 14'; clevis pin 90240-14106 (14 mm)"}, tol=0.5, verified=True)
put("shock_linkage", "shock.eye_upper.width", 35.0, "mm", "owner-measured",
    {"doc": "OWNER-XT600", "ptr": [own("Upper eye 35 mm wide, ID 12 mm")], "note": "becki 2014 (medium confidence); YSS replacement 34"},
    tol=1.5, verified=False, alt=["YSS MZ456: 34 (FOLLOWUP 2a)"])
put("shock_linkage", "shock.eye_lower.width", 34.0, "mm", "owner-measured",
    {"doc": "OWNER-XT600", "ptr": [own("Lower eye 34 mm wide, ID 14 mm")], "note": "becki 2014 (medium confidence); YSS replacement 36/38"},
    tol=2.0, verified=False, alt=["YSS MZ456: 36/38 (FOLLOWUP 2a)"])
e, p = sd("rear_suspension", "Shock absorber travel", 82.0)
put("shock_linkage", "shock.stroke", 82.0, "mm", "oem-manual", src_sd(e, p), tol=1.0, verified=ver(e),
    rejected=[{"id": "dim:chassis.rear_shock.travel_3aj (74)", "reason": "3AJ"}, {"id": "dim:chassis.rear_shock.travel_xt600e (71)", "reason": "XT600E"}])
e, p = sd("rear_suspension", "Shock spring free length", 253.5)
put("shock_linkage", "shock.spring.free_length", 253.5, "mm", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("rear_suspension", "Shock spring preload: installed spring length standard", 239.0)
put("shock_linkage", "shock.spring.installed_length", 239.0, "mm", "oem-manual",
    src_sd(e, p, note="SI exploded-view box (p.22/27): std 239, min 226.5, max 247.5; the spec table p.47 says 241.5 'fitting length'"),
    min=226.5, max=247.5, verified=ver(e), alt=["sd:rear_suspension/2 (241.5 spec-table fitting length)"])
e, p = sd("rear_suspension", "Shock spring rate K1", 100.0)
put("shock_linkage", "shock.spring.rate", 100.0, "N/mm", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("rear_suspension", "Enclosed gas pressure", 1500.0)
put("shock_linkage", "shock.gas_pressure", 1500.0, "kPa", "oem-manual", src_sd(e, p), verified=ver(e))
put("shock_linkage", "shock.damping_positions", 5, "count", "oem-manual", src_sd(*sd("rear_suspension", "Shock damping adjuster positions"), note="5-4 hard, 3 std, 2-1 soft"), verified=True)
put("shock_linkage", "shock.part", "2KF-22210-00-33 (black), spring 2KF-22212-00-33 (black)", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0022/ref01", "fiche:2KF-EUR87-0022/ref13"]}, verified=True)
put("shock_linkage", "shock.body_od", 50.0, "mm", "estimated", est("no source: damper body OD of a 1987 Kayaba/Soqi monoshock (typical 46-54)", doc="PLAN"), tol=5.0)
put("shock_linkage", "shock.spring.coil_od", 95.0, "mm", "estimated", est("no source: 100 N/mm spring for a 50 mm body (typical 90-100)", doc="PLAN"), tol=8.0)
e, p = sd("torque_chassis", "Rear shock absorber and frame", 59.0)
put("shock_linkage", "shock.mount_upper", {"thread": "M12x1.25", "torque_Nm": 59.0, "bolt": "90101-12498"}, None, "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("torque_chassis", "Rear shock lower mount", 70.0)
put("shock_linkage", "shock.mount_lower", {"torque_Nm": 70.0, "pin": "90240-14106 clevis pin (14 mm, Yamaha 90240-14xxx)"}, None, "oem-manual",
    src_sd(e, p, note="thread not stated; clevis pin 90240-14106 + cotter (fiche 0022 ref18/20)"), verified=ver(e))
e, p = sd("torque_chassis", "Relay arm and swingarm", 59.0)
put("shock_linkage", "linkage.relay_arm.to_swingarm", {"thread": "M12x1.25", "torque_Nm": 59.0}, None, "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("torque_chassis", "Relay arm and connecting rod", 32.0)
put("shock_linkage", "linkage.relay_arm.to_rod", {"thread": "M10x1.25", "torque_Nm": 32.0}, None, "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("torque_chassis", "Connecting rod and frame", 32.0)
put("shock_linkage", "linkage.rod.to_frame", {"thread": "M10x1.25", "torque_Nm": 32.0}, None, "oem-manual", src_sd(e, p), verified=ver(e))
put("shock_linkage", "linkage.parts", {"relay_arm": "34L-2217A", "connecting_rod": "34L-2217F", "rod_bearing": "93315-31732",
                                       "relay_bushes": "90386-20120 x2"}, None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0021/ref22", "fiche:2KF-EUR87-0021/ref30", "fiche:2KF-EUR87-0021/ref31", "fiche:2KF-EUR87-0021/ref23"]}, verified=True)
LNOTE = ("no source (OWNER-MEASUREMENTS: no linkage tape; FOLLOWUP: none); Monocross relay geometry chosen so that, with the OEM stroke 82 "
         "and travel 235 and the 395 shock, the solved frame eye lands under the seat and the leverage rises (planar solver in build_params)")
put("shock_linkage", "linkage.relay_arm.pivot_on_swingarm", pt(*R0), "m", "estimated",
    est(f"relay pivot {LINK['relay_along_arm']*1000:.0f} mm behind the swingarm pivot along the arm, {LINK['relay_below_arm']*1000:.0f} mm below "
        "it; " + LNOTE, "fiche:2KF-EUR87-0021/ref22", "key:chassis.swingarm.pivot", doc="PLAN"), tol=[0.03, 0.03, 0.0])
put("shock_linkage", "linkage.relay_arm.rod_eye", pt(*C0), "m", "estimated",
    est(f"relay-arm eye for the connecting rod, {LINK['rod_eye_rel']} m from the relay pivot; " + LNOTE,
        "fiche:2KF-EUR87-0021/ref22", "key:linkage.relay_arm.pivot_on_swingarm", doc="PLAN"), tol=[0.03, 0.03, 0.0])
put("shock_linkage", "linkage.rod.frame_eye", pt(*ROD_FRAME), "m", "estimated",
    est(f"connecting-rod anchor on the frame cradle {LINK['rod_frame_rel_pivot']} m from the swingarm pivot; " + LNOTE,
        "fiche:2KF-EUR87-0021/ref30", "key:chassis.swingarm.pivot", doc="PLAN"), tol=[0.03, 0.03, 0.0])
put("shock_linkage", "linkage.rod.length", r4(L_ROD * 1000), "mm", "derived", der("|rod_eye - frame_eye| at rest", "key:linkage.relay_arm.rod_eye",
                                                                                  "key:linkage.rod.frame_eye"), tol=15.0, formula="|C0 - ROD_FRAME|")
put("shock_linkage", "linkage.leverage_curve",
    {"wheel_travel_mm": [round((CURVE[i][1][1] - CURVE[0][1][1]) * 1000, 1) for i in range(0, 21, 4)],
     "shock_compression_mm": [round((LS[0] - LS[i]) * 1000, 1) for i in range(0, 21, 4)],
     "leverage_at": [round(LEV[i], 3) for i in (0, 5, 10, 15, 19)]}, None, "derived",
    der("planar linkage solve (estimated relay/rod geometry): wheel travel vs shock compression, 0 -> 235 mm; rising rate = leverage falls",
        "key:linkage.relay_arm.pivot_on_swingarm", "key:linkage.rod.frame_eye", "key:chassis.shock.eye_upper", "key:chassis.travel.rear"),
    formula="circle-circle linkage closure per swingarm angle")
put("shock_linkage", "shock.rod_dia", ROD_DIA * 1000, "mm", "estimated",
    est("damper rod of the YSS MZ456 replacement (16 mm); OEM 2KF rod not documented; used for the gas force in the sag balance",
        "key:shock.gas_pressure", doc="PLAN"), tol=2.0)
put("shock_linkage", "linkage.est.rear_load_share", REAR_FRAC, "ratio", "estimated",
    est("no source: unladen rear axle load share typical of a 1987 enduro; sag balance input", doc="PLAN"), tol=0.03)
put("shock_linkage", "linkage.est.unsprung_rear", M_UNSPRUNG_R, "kg", "estimated",
    est("no source: wheel+tyre+disc+caliper+sprocket+half chain+half arm (arm 8.0 kg owner) + linkage; sag balance input",
        "key:swingarm.mass", doc="PLAN"), tol=4.0)
put("shock_linkage", "shock.static_force", round(F_SHOCK_STATIC, 0), "N", "derived",
    der(f"rear sprung weight x initial leverage {LEV[0]:.2f}; compare preload {F_PRELOAD:.0f} N + gas {F_GAS:.0f} N",
        "key:linkage.est.rear_load_share", "key:linkage.est.unsprung_rear", "key:linkage.leverage_curve", "key:vehicle.mass_wet"),
    formula="(m_wet*share - m_unsprung)*g*LEV0")
put("shock_linkage", "linkage.mean_leverage", round(TRAVEL_R * 1000 / 82.0, 3), "ratio", "derived",
    der("rear wheel travel / shock stroke (progressive; mean only)", "key:chassis.travel.rear", "key:shock.stroke"), tol=0.02,
    formula="235/82", verified=True)

# ════════════════════════════ brakes ════════════════════════════
DISC_ROW = {"front": "| Front brake disc: OD / thickness / inner clearance / bolt circle / bolt hole (Stopp DBFSXT684) | 267 / 4 / 132 / 150 / 6.4",
            "rear": "| Rear brake disc: OD / ID / bolt holes / PCD (OEM ref 2KF-25831-50, 3BN-2582W-00) | 220 / 86 / 6 x 6 / 102"}
DISC_NOTE = {"front": "Stopp DBFSXT684 replacement disc, fitment 'XT600 Front 1987-1990'; OD 267 / thk 4 agree with the SI (single aftermarket source)",
             "rear": "Motorcycle Products disc with exact OEM cross-reference 2KF-25831-50 ('XT600 2KF 1987-1989 (Rear)'); OD 220 agrees with the SI"}
for side, od, thk, pad, mc, cal, fluid, bolts_ref, disc_part, id_est, pcd_est in [
    ("front", 267.0, 4.0, 6.8, 12.7, 38.1, "DOT #3", "fiche:2KF-EUR87-0027/ref06", "43F-25831-00", 132.0, 150.0),
    ("rear", 220.0, 5.0, 6.0, 12.7, 34.9, "DOT #4", "fiche:2KF-EUR87-0029/ref02", "2KF-25831-50", 86.0, 102.0)]:
    S = "Front" if side == "front" else "Rear"
    e, p = sd("brakes", f"{S} disc outside diameter", od)
    put("brakes", f"brake.{side}.disc.od", od, "mm", "oem-manual", src_sd(e, p, extra_ptr=[dm(f"chassis.brake.{side}_disc_od", od)[1]]
                                                                           + ([fu(DISC_ROW[side])] if side else [])), tol=0.1, verified=ver(e))
    e, p = sd("brakes", f"{S} disc thickness", thk)
    put("brakes", f"brake.{side}.disc.thk", thk, "mm", "oem-manual", src_sd(e, p), tol=0.1, verified=ver(e))
    put("brakes", f"brake.{side}.disc.id", id_est, "mm", "aftermarket-spec",
        {"doc": "FOLLOWUP-XT600", "ptr": [fu(DISC_ROW[side])], "note": DISC_NOTE[side] + ("; 'inner clearance'" if side == "front" else "")},
        tol=1.0, verified=side == "rear", rejected=[{"id": f"previous estimate {125.0 if side == 'front' else 105.0}",
                                                     "reason": "fiche-drawing proportion; replaced by the disc listing"}])
    put("brakes", f"brake.{side}.disc.bolts", 6, "count", "oem-manual",
        {"doc": "CMSNL-2KF-EU", "ptr": [bolts_ref], "note": "BOLT 90109-06757 x6 (M6, 12 Nm)"}, verified=True)
    put("brakes", f"brake.{side}.disc.bolt_pcd", pcd_est, "mm", "aftermarket-spec",
        {"doc": "FOLLOWUP-XT600", "ptr": [fu(DISC_ROW[side])], "note": DISC_NOTE[side]}, tol=0.5, verified=side == "rear",
        rejected=[{"id": f"previous estimate {140.0 if side == 'front' else 120.0}", "reason": "no source; replaced by the disc listing"}])
    if side == "front":
        put("brakes", "brake.front.disc.bolt_hole", 6.4, "mm", "aftermarket-spec", {"doc": "FOLLOWUP-XT600", "ptr": [fu(DISC_ROW[side])],
            "note": DISC_NOTE[side] + "; clearance hole for the M6 bolts 90109-06757"}, tol=0.2, verified=False)
    put("brakes", f"brake.{side}.disc.part", disc_part, None, "oem-manual", {"doc": "CMSNL-2KF-EU", "ptr": [bolts_ref.replace("ref06", "ref05").replace("ref02", "ref01")]}, verified=True,
        note="fiche name 'DISC, BRAKE (RIGHT)' is a 43F carry-over name; mounted LEFT (C12)" if side == "front" else None)
    e, p = sd("brakes", f"{S} pad thickness", pad)
    put("brakes", f"brake.{side}.pad.thk", pad, "mm", "oem-manual", src_sd(e, p), limit=e["service_limit"], verified=ver(e))
    e, p = sd("brakes", f"{S} master cylinder inside diameter", mc)
    put("brakes", f"brake.{side}.master_cyl.bore", mc, "mm", "oem-manual", src_sd(e, p), tol=0.05, verified=ver(e))
    e, p = sd("brakes", f"{S} caliper cylinder inside diameter", cal)
    put("brakes", f"brake.{side}.caliper.piston_bore", cal, "mm", "oem-manual", src_sd(e, p), tol=0.05, verified=ver(e))
    e, p = sd("brakes", f"{S} brake fluid")
    put("brakes", f"brake.{side}.fluid", fluid, None, "oem-manual", src_sd(e, p), verified=ver(e))
put("brakes", "brake.front.side", "L", None, "oem-manual", {"doc": "PLAN", "ptr": ["key:layout.side.disc_front"], "note": "C12"}, verified=True)
put("brakes", "brake.rear.side", "R", None, "estimated", {"doc": "PHOTO-SG2012", "ptr": ["key:layout.side.disc_rear"]}, tol=0)
put("brakes", "brake.front.caliper.part", "1VJ-25810-10 (titanic grey metallic) + cover 1VJ-25715 Chappy Red", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0027/ref21", "fiche:2KF-EUR87-0027/ref32"]}, verified=True)
put("brakes", "brake.rear.caliper.part", "2KF-25810-50 on bracket 2KF-25819", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0029/ref03", "fiche:2KF-EUR87-0028/ref30"]}, verified=True)
for k, (item, v) in {"brake.front.caliper.mount": ("Brake caliper (front) and front fork", 35.0),
                     "brake.rear.caliper.mount": ("Brake caliper (rear) and bracket", 35.0)}.items():
    e, p = sd("torque_chassis", item, v)
    put("brakes", k, {"thread": "M10x1.25", "torque_Nm": v}, None, "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("controls", "Brake lever free play", [2.0, 5.0])
put("brakes", "brake.front.lever_free_play", 3.5, "mm", "oem-manual", src_sd(e, p), min=2.0, max=5.0, verified=ver(e))

# ════════════════════════════ drivetrain ════════════════════════════
e, p = sd("transmission", "Secondary reduction ratio")
put("drivetrain", "drive.sprocket.front.teeth", N1, "count", "oem-manual", src_sd(e, p, note="39/15 (2.600) 2KF; 2NF 40/15", extra_ptr=[dm("chassis.drive.front_sprocket_teeth", 15)[1]]), verified=True)
put("drivetrain", "drive.sprocket.rear.teeth", N2, "count", "oem-manual", src_sd(e, p, extra_ptr=[dm("chassis.drive.rear_sprocket_teeth", 39)[1]]), verified=True)
put("chassis", "drive.sprocket.front.teeth", N1, "count", "oem-manual", src_sd(e, p), verified=True)
put("chassis", "drive.sprocket.rear.teeth", N2, "count", "oem-manual", src_sd(e, p), verified=True)
put("drivetrain", "drive.sprocket.rear.part", "5Y1-25439-20-33 (Yamaha black), 4 x stud bolts 90116-10348 (M10 per the Yamaha 90116-10xxx code; derived)", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0028/ref10", "fiche:2KF-EUR87-0028/ref11"]}, verified=True)
put("drivetrain", "drive.sprocket.front.part", "9383R-15148 (15T)", None, "oem-manual", src_dm(*dm("chassis.drive.front_sprocket_teeth")), verified=True)
e, p = sd("drive_chain", "Number of links", "102")
put("drivetrain", "drive.chain.links", LINKS, "count", "oem-manual", src_sd(e, p, extra_ptr=[dm("chassis.drive.chain")[1]]), verified=ver(e))
put("chassis", "drive.chain.links", LINKS, "count", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("drive_chain", "Drive chain type", "520VC / DAIDO")
put("drivetrain", "drive.chain.type", "DAIDO 520VC (94580-40102), joint 94680-50011", None, "oem-manual", src_sd(e, p), verified=ver(e))
put("drivetrain", "drive.chain.pitch", P_CHAIN, "mm", "derived", der("520 = 5/8 in pitch (ISO 606 10A)", "dim:chassis.drive.chain_pitch"), tol=0.0, formula="5/8*25.4", verified=True)
put("chassis", "drive.chain.pitch", P_CHAIN, "mm", "derived", der("520 = 5/8 in pitch"), tol=0.0, formula="5/8*25.4", verified=True)
put("drivetrain", "drive.chain.roller_dia", 10.16, "mm", "derived", der("ISO 606 10A / ANSI 50 roller 0.400 in", "dim:chassis.drive.chain_roller_dia"), tol=0.0, formula="0.4*25.4", verified=True)
put("drivetrain", "drive.chain.inner_width", 6.35, "mm", "derived", der("520 = 1/4 in between inner plates", "dim:chassis.drive.chain_inner_width"), tol=0.0, formula="0.25*25.4", verified=True)
e, p = sd("drive_chain", "Chain slack", [30.0, 40.0])
put("drivetrain", "drive.chain.slack", 35.0, "mm", "oem-manual", src_sd(e, p), min=30.0, max=40.0, verified=ver(e))
for side, n in (("front", N1), ("rear", N2)):
    pcd = P_CHAIN / math.sin(math.pi / n)
    put("drivetrain", f"drive.sprocket.{side}.pitch_dia", round(pcd, 2), "mm", "derived", der("p / sin(180/N)", f"key:drive.sprocket.{side}.teeth"),
        tol=0.05, formula="15.875/sin(pi/N)", verified=True)
put("drivetrain", "drive.countershaft_to_axle", r4(C_SPROCKETS), "m", "derived", der("= chassis.drive.countershaft_to_axle"), tol=0.010, formula="chain formula")
put("drivetrain", "drive.chain_line_z", CHAIN_Z, "m", "estimated", est("= chassis.drive.chain_line_z", "sheet:P14"), tol=0.010)
e, p = sd("torque_engine", "Drive sprocket - hex nut", 110.0)
put("drivetrain", "drive.sprocket.front.nut", {"thread": "M18x1.0", "torque_Nm": 110.0}, None, "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("transmission", "Primary reduction ratio", "74/31 (2.387)")
put("drivetrain", "engine.primary.teeth", {"crank": 31, "clutch": 74, "ratio": 2.387}, "count", "oem-manual", src_sd(e, p, extra_ptr=[dm("engine.primary_reduction_3aj")[1]]),
    verified=ver(e), rejected=[{"id": "dim:engine.primary_reduction_xt600e (71/34)", "reason": "XT600E; src/bikes/xt600/layout.js still uses 71/34 (errata N2)"}])
GEARS = []
for i, name in enumerate(["1st", "2nd", "3rd", "4th", "5th"], start=1):
    e, p = sd("transmission", f"Gear ratio {name}")
    m = re.match(r"(\d+)/(\d+)\s*\(([\d.]+)\)", e["value"])
    driven, drive, ratio = int(m.group(1)), int(m.group(2)), float(m.group(3))
    GEARS.append(ratio)
    put("drivetrain", f"gearbox.gear{i}.teeth", {"driven": driven, "drive": drive, "ratio": ratio}, "count", "oem-manual", src_sd(e, p), verified=ver(e))
put("drivetrain", "gearbox.ratios", GEARS, "ratio", "oem-manual", {"doc": "2KF-SI1", "page": "37/42", "ptr": [f"sd:transmission/{i}" for i in range(6, 11)]}, verified=True)
e, p = sd("clutch", "Friction plate (type A) thickness", [2.72, 2.88])
put("drivetrain", "clutch.friction_plate_a", {"thk": 2.8, "qty": 6}, "mm", "oem-manual", src_sd(e, p, note="2.72-2.88, limit 2.6"), verified=ver(e))
e, p = sd("clutch", "Friction plate (type B) thickness", [2.94, 3.06])
put("drivetrain", "clutch.friction_plate_b", {"thk": 3.0, "qty": 2}, "mm", "oem-manual", src_sd(e, p, note="2.94-3.06, limit 2.8"), verified=ver(e))
e, p = sd("clutch", "Clutch (steel) plate thickness", 1.2)
put("drivetrain", "clutch.steel_plate", {"thk": 1.2, "qty": 7}, "mm", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("clutch", "Clutch spring free length", 34.6)
put("drivetrain", "clutch.spring", {"free_length": 34.6, "limit": e["service_limit"], "qty": 5}, "mm", "oem-manual",
    src_sd(e, p, extra_ptr=[dm("engine.clutch.spring_free_length_3aj", 34.6)[1]]), verified=True, note="2KF-SI1 = 3AJ-SE1 (cross-checked by build_params.py)")
e, p = sd("torque_engine", "Clutch boss - hex nut", 90.0)
put("drivetrain", "clutch.boss_nut", {"thread": "M20x1.0", "torque_Nm": 90.0}, None, "oem-manual", src_sd(e, p), verified=ver(e))
put("drivetrain", "kickstarter.idle_gear.teeth", 31, "count", "oem-manual", src_dm(*dm("engine.kickstarter.idle_gear_teeth", 31)), verified=False)
put("drivetrain", "shift_drum.bearing", {"designation": "16005", "d": 25, "D": 47, "B": 8}, "mm", "derived", src_dm(*dm("engine.shift_drum.bearing")), verified=False,
    formula="ISO 15 dimensions of 16005")

# ════════════════════════════ engine internals ════════════════════════════
EI = "engine_internals"
e, p = sd("engine", "Bore x stroke", "95 x 84")
put(EI, "engine.bore", 95.0, "mm", "oem-manual", src_sd(e, p, extra_ptr=[dm("engine.bore", 95.0)[1]]), tol=0.1, verified=ver(e))
put(EI, "engine.stroke", 84.0, "mm", "oem-manual", src_sd(e, p, extra_ptr=[dm("engine.stroke", 84.0)[1]]), tol=0.1, verified=ver(e))
put("chassis", "engine.bore", 95.0, "mm", "oem-manual", src_sd(e, p), tol=0.1, verified=ver(e))
put("chassis", "engine.stroke", 84.0, "mm", "oem-manual", src_sd(e, p), tol=0.1, verified=ver(e))
e, p = sd("engine", "Displacement", 595.0)
put(EI, "engine.displacement", 595.0, "cm3", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("engine", "Compression ratio", "8.5:1")
put(EI, "engine.compression_ratio", 8.5, "ratio", "oem-manual", src_sd(e, p), verified=ver(e))
ROD = 135.5
ROD_TOL = 4.0
put(EI, "engine.conrod.center_distance_3tb_proxy", 135.5, "mm", "aftermarket-spec",
    {"doc": "FOLLOWUP-XT600", "ptr": [fu("| Connecting rod, ProX 03.2600 (OEM ref 3TB-11651-00-00) | c-c 135.50"), fu("| Connecting rod, Chorng Ko aftermarket table, row"), own("centre-to-centre 135.50 mm")],
     "note": "3TB-11651 rod (XT600 1990-99), NOT the 2KF rod: ProX 03.2600 and Chorng Ko agree; big end 43 x 22, small end 22 x 22, "
             "overall 181.3. The 2KF uses 1VJ-11651 (not measured) with the same crankpin 1VJ-11681 and wrist pin 1JK-11633"},
    tol=0.1, verified=True)
put(EI, "engine.rod_cc", ROD, "mm", "estimated",
    {"doc": "FOLLOWUP-XT600", "ptr": ["key:engine.conrod.center_distance_3tb_proxy", "fiche:2KF-EUR87-0004/ref07"],
     "note": "2KF rod 1VJ-11651 length not published; modelled with the 3TB proxy 135.5 (same crankpin and wrist pin, same stroke 84). "
             "tol 4 covers a different 1VJ rod length (rod/stroke 1.57-1.66)"}, tol=ROD_TOL, verified=False,
    rejected=[{"id": "previous estimate 136.5 +-7 (rod/stroke rule)", "reason": "replaced by the 3TB proxy"},
              {"id": "135.5 as a 2KF value (aftermarket-spec)", "reason": "different part number; FOLLOWUP 4 says proxy only"}])
put("chassis", "engine.rod_cc", ROD, "mm", "estimated", est("= engine_internals engine.rod_cc", "key:engine.rod_cc", doc="FOLLOWUP-XT600"), tol=ROD_TOL)
put(EI, "engine.crank_throw", 42.0, "mm", "derived", der("stroke / 2", "key:engine.stroke"), tol=0.05, formula="stroke/2", verified=True)
e, p = sd("crankshaft", "Crank width A", [74.95, 75.0])
put(EI, "engine.crank.web_width", 74.975, "mm", "oem-manual", src_sd(e, p, extra_ptr=[dm("engine.crankshaft.width_A")[1]]), min=74.95, max=75.0, verified=ver(e))
e, p = sd("crankshaft", "Big-end side clearance", [0.25, 0.75])
put(EI, "engine.crank.big_end_side_clearance", 0.5, "mm", "oem-manual", src_sd(e, p), min=0.25, max=0.75, verified=ver(e))
put(EI, "engine.crank.main_bearings", {"left": "93306-30525 (3Y1)", "right": "93306-30541 (34K)", "crankpin_bearing": "93310-635T4 needle (2KF)"},
    None, "oem-manual", {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0004/ref24", "fiche:2KF-EUR87-0004/ref25", "fiche:2KF-EUR87-0004/ref05"], "note": "sides not stated in the fiche"}, verified=True)
e, p = sd("piston", "Piston size D", [94.915, 94.965])
put(EI, "engine.piston.dia", 94.94, "mm", "oem-manual", src_sd(e, p, note="at 5 mm from the skirt bottom"), min=94.915, max=94.965, verified=ver(e))
e, p = sd("piston", "Piston pin offset", 2.0)
put(EI, "engine.piston.pin_offset", 2.0, "mm", "oem-manual", src_sd(e, p, note="towards the intake side"), verified=ver(e))
put(EI, "engine.piston.pin_dia", 22.0, "mm", "oem-manual",
    {"doc": "XT600E-WM", "page": "4-33", "ptr": ["text:XT600E_workshop_manual_en.txt#L6826", "fiche:2KF-EUR87-0004/ref14"],
     "note": "pin OD 21.991-22.000; applies because the 2KF pin 1JK-11633 is the same part number as the XT600E 3TB pin (3TB part list ref12)"},
    min=21.991, max=22.0, verified=True)
CH = 28.0
put(EI, "engine.piston.compression_height", CH, "mm", "aftermarket-spec",
    {"doc": "FOLLOWUP-XT600", "ptr": [fu("| Piston compression height and pin (Wössner 8501 / 4044 / 4043) | CH 28.00")],
     "note": "Wössner 8501 forged piston, catalogued for all XT600 1984-2004 (stroke 84); OEM 2KF piston 34L-11631-02 may differ "
             "(single aftermarket source, proxy)"}, tol=1.0, verified=False,
    rejected=[{"id": "previous estimate 35 +-4 (typical)", "reason": "replaced by the Wössner catalogue value"}])
put(EI, "engine.piston_pin.bore_and_length", {"od": 22.0, "id": 14.0, "length": 51.0}, "mm", "aftermarket-spec",
    {"doc": "FOLLOWUP-XT600", "ptr": [fu("| Piston compression height and pin (Wössner 8501 / 4044 / 4043) | CH 28.00"), "key:engine.piston.pin_dia"],
     "note": "Wössner pin WP009-SP 22 x 14 x 51; OD agrees with the OEM 22.0 (1JK-11633)"}, tol=0.5, verified=False)
for ring, item in (("top", "Top ring dimensions"), ("second", "2nd ring dimensions"), ("oil", "Oil ring dimensions")):
    e, p = sd("rings", item)
    b, t = [float(x) for x in e["value"].split("x")]
    put(EI, f"engine.ring.{ring}", {"B": b, "T": t}, "mm", "oem-manual", src_sd(e, p, note="B axial height, T radial thickness"), verified=ver(e))
put(EI, "engine.valve.count", {"intake": 2, "exhaust": 2}, "count", "oem-manual", src_sd(*sd("valves", "Valve head diameter A, intake")), verified=True)
VALVE = {}
for kind, item_h, item_s, part in (("intake", "Valve head diameter A, intake", "Valve stem outside diameter, intake", "1VJ-12111"),
                                   ("exhaust", "Valve head diameter A, exhaust", "Valve stem outside diameter, exhaust", "1VJ-12121")):
    e, p = sd("valves", item_h)
    a, b, mid = rng(e["value"])
    d2, p2 = dm(f"engine.valve.{kind}_head_dia")
    a2, b2, _ = rng(d2["value"])
    agree = (a, b) == (a2, b2)
    put(EI, f"engine.valve.{kind}.head_dia", mid, "mm", "oem-manual", src_sd(e, p, extra_ptr=[p2], note=f"part {part}; 2KF-SI1 and 3AJ-SE1 agree: {agree}"),
        min=a, max=b, verified=agree)
    e, p = sd("valves", item_s)
    a, b, mid = rng(e["value"])
    d2, p2 = dm(f"engine.valve.{kind}_stem_od")
    agree = (a, b) == rng(d2["value"])[:2]
    put(EI, f"engine.valve.{kind}.stem_dia", mid, "mm", "oem-manual", src_sd(e, p, extra_ptr=[p2], note=f"2KF-SI1 and 3AJ-SE1 agree: {agree}"),
        min=a, max=b, verified=agree)
put(EI, "engine.valve.face_width", 2.26, "mm", "oem-manual", src_sd(*sd("valves", "Valve face width B", 2.26)), verified=False)
e, p = sd("valves", "Valve guide inside diameter", [7.0, 7.012])
put(EI, "engine.valve.guide_id", 7.006, "mm", "oem-manual", src_sd(e, p), min=7.0, max=7.012, verified=False)
for kind, item in (("intake", "Valve clearance (cold) intake"), ("exhaust", "Valve clearance (cold) exhaust")):
    e, p = sd("valves", item)
    a, b, mid = rng(e["value"])
    put(EI, f"engine.valve.{kind}.clearance_cold", mid, "mm", "oem-manual", src_sd(e, p), min=a, max=b, verified=False)
for which, item, v in (("inner", "Inner spring free length", 40.1), ("outer", "Outer spring free length", 43.8),
                       ("inner_set", "Inner spring set length", 22.7), ("outer_set", "Outer spring set length", 34.2)):
    e, p = sd("valve_springs", item, v)
    put(EI, f"engine.valve_spring.{which}_length", v, "mm", "oem-manual", src_sd(e, p, extra_ptr=[dm(
        {"inner": "engine.valve_spring.inner_free_length", "outer": "engine.valve_spring.outer_free_length",
         "inner_set": "engine.valve_spring.inner_set_length", "outer_set": "engine.valve_spring.outer_set_length"}[which], v)[1]]),
        verified=True, note="2KF-SI1 = 3AJ-SE1 (cross-checked by build_params.py)")
CAM = {}
for kind, ia, ib, ic in (("intake", "Intake cam lobe A", "Intake cam lobe B", "Intake cam lift C"),
                         ("exhaust", "Exhaust cam lobe A", "Exhaust cam lobe B", "Exhaust cam lift C")):
    ea, pa = sd("camshaft", ia)
    eb, pb = sd("camshaft", ib)
    ec, pc = sd("camshaft", ic)
    A1, A2, Am = rng(ea["value"])
    B1, B2, Bm = rng(eb["value"])
    lift = ec["value"]
    d2, p2 = dm(f"engine.camshaft.{kind}_lift_C", lift)
    CAM[kind] = lift
    put(EI, f"engine.cam.{kind}.lobe_height", Am, "mm", "oem-manual", src_sd(ea, pa), min=A1, max=A2, verified=False)
    put(EI, f"engine.cam.{kind}.base_circle", Bm, "mm", "oem-manual", src_sd(eb, pb), min=B1, max=B2, verified=False)
    put(EI, f"engine.cam.{kind}.lift", lift, "mm", "oem-manual", src_sd(ec, pc, extra_ptr=[p2], note="cam lobe lift A-B (plan E6)"),
        tol=0.1, verified=True, formula="lobe_height - base_circle",
        note=f"A_mid - B_mid = {Am - Bm:.2f} (consistency check)")
e, p = sd("camshaft", "Camshaft journal outside diameter", [22.967, 22.98])
put(EI, "engine.cam.journal_dia", 22.9735, "mm", "oem-manual", src_sd(e, p), min=22.967, max=22.98, verified=False)
put(EI, "engine.cam.drive", "chain, left side; cam chain 126 links (94590-27126); automatic tensioner", None, "oem-manual",
    src_sd(*sd("camshaft", "Camshaft drive"), extra_ptr=["sd:cam_chain/0", "sd:cam_chain/1"]), verified=False)
e, p = sd("rocker", "Rocker arm inside diameter", [12.0, 12.018])
put(EI, "engine.rocker.shaft_dia", 11.9835, "mm", "oem-manual", src_sd(*sd("rocker", "Rocker shaft outside diameter")), min=11.976, max=11.991, verified=False)
ROCKER_RATIO = 1.30
put(EI, "engine.rocker.ratio", ROCKER_RATIO, "ratio", "estimated", est("no source: SOHC rocker-arm valve/cam lever ratio (typical 1.2-1.4)", doc="PLAN"), tol=0.15)
for kind in ("intake", "exhaust"):
    v = round(CAM[kind] * ROCKER_RATIO, 2)
    put(EI, f"engine.valve.{kind}.lift", v, "mm", "estimated", est("cam lift x rocker ratio (EST)", f"key:engine.cam.{kind}.lift", "key:engine.rocker.ratio", doc="PLAN"),
        tol=round(CAM[kind] * 0.15 + 0.1, 2), formula="cam.lift * rocker.ratio")
TIMING = {"ivo_btdc": 30, "ivc_abdc": 60, "evo_bbdc": 60, "evc_atdc": 30}
put(EI, "engine.timing.valve_events", TIMING, "deg", "estimated",
    est("no OEM valve-timing data found in 2KF-SI1 / 3AJ-SE1 / XT600E WM; typical for a 1980s 595 cc 4V Yamaha single", doc="PLAN"), tol=10.0,
    note="crank degrees at 1 mm(?) lift convention unknown")
e, p = sd("ignition", "Ignition timing minimum")
put(EI, "engine.ignition.timing", {"idle_btdc": 12, "idle_rpm": 1200, "max_btdc": 36, "max_rpm": 4500}, "deg", "oem-manual",
    src_sd(e, p, extra_ptr=["sd:ignition/2"]), verified=ver(e), rejected=[{"id": "xt600.de 12 deg @1300", "reason": "German set-up"}])
put(EI, "engine.balancer", {"drive": "spur gear", "gear_teeth": 44, "gear_part": "5Y1-11531", "weight": "34K-11454"}, None, "oem-manual",
    src_dm(*dm("engine.balancer.weight_gear_teeth", 44), extra_ptr=["sd:balancer/0"]), verified=False)
e, p = sd("lubrication", "Oil pump type")
put(EI, "engine.oil_pump", {"type": "trochoid", "tip_clearance": 0.12, "side_clearance": [0.03, 0.08]}, "mm", "oem-manual", src_sd(e, p, extra_ptr=["sd:lubrication/8", "sd:lubrication/9"]), verified=ver(e))
e, p = sd("engine", "Starting system")
put(EI, "engine.starter", "kick (decompressor synchronised with the kick pedal)", None, "oem-manual", src_sd(e, p, extra_ptr=["sd:decompression/0"]), verified=ver(e))
put(EI, "engine.type_c_assumption", "TYPE C engine (head 2KF-11101, 3AJ-type cylinder) assumed for the 1988-89 UK bike", None, "estimated",
    {"doc": "PLAN", "ptr": ["fiche:2KF-EUR87-0002/ref01"], "note": "C7: needs a VIN/engine number; TYPE A/B head 1VJ-11101 otherwise"}, tol=0)

# ════════════════════════════ engine exterior ════════════════════════════
EX = "engine_exterior"
put(EX, "engine.crank_centre", pt(*CRANK), "m", "estimated", est("= chassis.engine.crank_centre", "key:engine.crank_centre"), tol=[0.045, 0.045, 0.0])
put(EX, "engine.cyl_tilt_deg", float(TILT), "deg", "estimated", est("= chassis.engine.cyl_tilt_deg", "key:engine.cyl_tilt_deg"), tol=4.0)
put(EX, "engine.layout", "air-cooled SOHC 4-valve single, forward-inclined, dry sump with frame-separate oil tank, kick start", None, "oem-manual",
    src_sd(*sd("engine", "Engine type"), extra_ptr=["sd:engine/1", "sd:lubrication/0"]), verified=True)
put(EX, "engine.crankcase.width", 320.0, "mm", "estimated", est("MODELING-SHEET: ~0.32 m cases, ~0.40 m over covers (EST)", "sheet:4 engine"), tol=30.0)
put(EX, "engine.width_over_covers", 400.0, "mm", "estimated", est("MODELING-SHEET (EST)", "sheet:4 engine"), tol=40.0)
put(EX, "engine.crank_to_head_cover_top", 440.0, "mm", "estimated", est("MODELING-SHEET: along the cylinder axis (EST)", "sheet:4 engine"), tol=40.0)
put(EX, "engine.deck_height", r4(84.0 / 2 + ROD + CH), "mm", "estimated", est("crank centre -> piston crown at TDC = stroke/2 + rod c-c (3TB proxy) "
    "+ compression height (Wossner proxy); the deck sits at about this height (gasket/squish not modelled)", "key:engine.rod_cc",
    "key:engine.piston.compression_height", doc="PLAN"), tol=round(math.hypot(ROD_TOL, 1.0) + 1.0, 1), formula="42 + rod_cc + compression_height")
put(EX, "engine.cylinder.fin_pitch", 9.0, "mm", "estimated", est("no source: photo proportions (~10 fins over the barrel)", doc="PHOTO-SG2012"), tol=2.0)
put(EX, "engine.mount.bolts", {"thread": "M10x1.25", "torque_Nm": 64.0, "locations": ["front bracket-frame", "front bracket-engine", "upper bracket-frame",
                                                                                      "upper bracket-engine", "rear engine-frame"]}, None, "oem-manual",
    src_sd(*sd("torque_chassis", "Engine bracket (front) and frame", 64.0), extra_ptr=[f"sd:torque_chassis/{i}" for i in range(14, 18)]), verified=True)
put(EX, "engine.covers", {"clutch_cover": "R (round, photo)", "magneto_cover": "L", "tappet_cover_ex": "M32x1.5 screw cap, 12 Nm",
                          "oil_filter_cover": "R"}, None, "oem-manual",
    src_sd(*sd("torque_engine", "Tappet cover (exhaust)", 12.0), extra_ptr=["sd:torque_engine/25"]), verified=True)
put(EX, "engine.spark_plug", {"type": "NGK DPR8EA-9 (fiche); DR7ES / DPR7EA-9 alternatives", "thread": "M12x1.25", "reach": 19.0, "hex": 18.0, "torque_Nm": 18.0}, None,
    "oem-manual", src_sd(*sd("torque_engine", "Spark plug", 18.0), extra_ptr=["sd:ignition/0", "dim:engine.spark_plug.type"]), verified=True)
put(EX, "engine.photo.clutch_cover_centre", pt(*BP["clutch_cover_centre"]["xyz"]), "m", "estimated",
    bsrc("right clutch cover centre (mainshaft axis), brochure photo back-projected on z = +0.17; SG2012 gave "
         f"({PHOTO['clutch_cover_centre']['xyz'][0]:.3f}, {PHOTO['clutch_cover_centre']['xyz'][1]:.3f}) in its own (R_r 0.34) frame",
         "clutch_cover_centre", extra=["photo:clutch_cover_centre"]),
    tol=[bro("clutch_cover_centre")[3][0], bro("clutch_cover_centre")[3][1], 0.02])
e, p = sd("lubrication", "Oil capacity, total", 2.4)
put(EX, "engine.oil.capacity_total", 2.4, "L", "oem-manual", src_sd(e, p), verified=ver(e))
e, p = sd("lubrication", "Oil reserve quantity", 1.7)
put(EX, "engine.oil_tank", {"part": "34L-21750-02", "reserve_L": 1.7, "side": "R", "drain_bolt": "M8x1.25 18 Nm"}, None, "oem-manual",
    src_sd(e, p, extra_ptr=["dim:engine.oil_tank.part", "sd:torque_chassis/44"]), verified=ver(e))

# ════════════════════════════ frame ════════════════════════════
FR = "frame"
put(FR, "frame.part", "2KF-21110-00-FH FRAME COMP., Fire Red", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0018/ref01"]}, verified=True)
put(FR, "frame.type", "steel tube: single front downtube splitting into a double cradle; bolt-on engine stays; SI calls it 'diamond (losanga)'", None,
    "oem-manual", src_sd(*sd("chassis", "Frame type")), verified=True, note="topology from MODELING-SHEET + photo; SI table wording kept")
put(FR, "frame.head.bottom", pt(*HB), "m", "estimated", est("= chassis.head.bottom", "key:chassis.head.bottom", doc="derived+PHOTO-BRO88"), tol=TABLES["chassis"]["chassis.head.bottom"]["tol"])
put(FR, "frame.head.top", pt(*HT), "m", "estimated", est("= chassis.head.top", "key:chassis.head.top", doc="derived+PHOTO-BRO88"), tol=TABLES["chassis"]["chassis.head.top"]["tol"])
put(FR, "frame.head_tube.od", 50.0, "mm", "estimated", est("no source: head tube housing 47/55 mm bearing races (OD ~ race OD + 2x3)", doc="PLAN"), tol=6.0)
put(FR, "frame.tube.backbone_od", 38.0, "mm", "estimated", est("MODELING-SHEET EST backbone/downtube", "sheet:4 frame"), tol=6.0)
put(FR, "frame.tube.downtube_od", 38.0, "mm", "estimated", est("MODELING-SHEET EST", "sheet:4 frame"), tol=6.0)
put(FR, "frame.tube.cradle_od", 28.0, "mm", "estimated", est("MODELING-SHEET EST cradle and subframe", "sheet:4 frame"), tol=5.0)
put(FR, "frame.tube.subframe_od", 22.0, "mm", "estimated", est("no source: photo proportions of the rear subframe rails", doc="PHOTO-SG2012"), tol=5.0)
put(FR, "frame.swingarm_pivot", pt(*PIVOT), "m", "estimated", est("= chassis.swingarm.pivot", "key:chassis.swingarm.pivot", doc="PHOTO-BRO88+OWNER-XT600"), tol=TOL_PIVOT)
put(FR, "frame.engine_mount.bolt", {"thread": "M10x1.25", "torque_Nm": 64.0}, None, "oem-manual", src_sd(*sd("torque_chassis", "Engine (rear) and frame", 64.0)), verified=True)
put(FR, "frame.engine_stays", {"front": "1VJ-21316 x1", "upper": "34L-21315 x2"}, None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0018/ref03", "fiche:2KF-EUR87-0018/ref05"]}, verified=True)
put(FR, "frame.skid_plate", {"part": "2KF-W2147 (Fire Red)", "lowest_y": 0.265, "bolt": "M6x1.0 10 Nm"}, None, "oem-manual",
    src_sd(*sd("general", "Minimum ground clearance", 265.0), extra_ptr=["sd:torque_chassis/18"]), verified=True)
put(FR, "frame.sidestand", {"part": "55W-27311 (black)", "bracket_bolt": "M10x1.25 40 Nm", "side": "L"}, None, "oem-manual",
    src_sd(*sd("torque_chassis", "Sidestand bracket and frame", 40.0), extra_ptr=["fiche:2KF-EUR87-0032/ref13"]), verified=False)
put(FR, "frame.footrest_mount", {"rider": "M10x1.25 45 Nm", "passenger": "M8x1.25 20 Nm"}, None, "oem-manual",
    src_sd(*sd("torque_chassis", "Footrest (rider) and frame", 45.0), extra_ptr=["sd:torque_chassis/38"]), verified=False)

# ════════════════════════════ intake & fuel ════════════════════════════
IF = "intake_fuel"
e, p = sd("carburetor", "Carburettor type / quantity", "Y27PV / 1")
put(IF, "carb.model", "TEIKEI Y27PV twin-choke (primary slide + secondary CV), ID mark 2KF 10", None, "oem-manual", src_sd(e, p, extra_ptr=["sd:carburetor/2"]), verified=ver(e))
put(IF, "carb.primary_bore", 27.0, "mm", "derived", src_dm(*dm("engine.carburettor.primary_bore_nominal", 27), note="from the Y27PV designation"), tol=1.0)
put(IF, "carb.secondary_bore", 32.0, "mm", "estimated", est("no source: secondary CV barrel of the Teikei 27PV family (typical 30-34)", doc="PLAN"), tol=3.0)
JETS = {}
for k, item in (("main_jet_primary", "Main jet primary"), ("main_jet_secondary", "Main jet secondary"), ("jet_needle_primary", "Jet needle primary"),
                ("jet_needle_secondary", "Jet needle secondary"), ("needle_jet", "Needle jet"), ("pilot_jet", "Pilot jet"),
                ("pilot_screw", "Pilot screw"), ("starter_jet", "Starter jet")):
    e, p = sd("carburetor", item)
    JETS[k] = e["value"]
    JETS[k + "_ptr"] = p
put(IF, "carb.jetting", {k: v for k, v in JETS.items() if not k.endswith("_ptr")}, None, "oem-manual",
    {"doc": "2KF-SI1", "page": "42/47-43/48", "ptr": [v for k, v in JETS.items() if k.endswith("_ptr")], "note": "UK/EUR values (not the German G set-up)"},
    verified=True)
e, p = sd("carburetor", "Float height", [25.0, 27.0])
put(IF, "carb.float_height", 26.0, "mm", "oem-manual", src_sd(e, p), min=25.0, max=27.0, verified=ver(e))
e, p = sd("carburetor", "Engine idling speed", [1250.0, 1350.0])
put(IF, "engine.idle_rpm", 1300, "rpm", "oem-manual", src_sd(e, p), min=1250, max=1350, verified=ver(e))
put(IF, "carb.body_centre", pt(*BP["carb_body"]["xyz"][:2], 0.0), "m", "estimated",
    bsrc("Teikei body on the brochure photo, back-projected on z = +0.03, reported on the centre plane", "carb_body", extra=["photo:carb_body"]),
    tol=[max(0.02, bro("carb_body")[3][0]), max(0.02, bro("carb_body")[3][1]), 0.02])
e, p = sd("fuel", "Fuel tank capacity", 13.0)
put(IF, "fuel.tank.capacity", 13.0, "L", "oem-manual", src_sd(e, p, extra_ptr=["dim:chassis.fuel_tank.capacity"]), tol=0.65, verified=ver(e))
e, p = sd("fuel", "Fuel reserve", 2.0)
put(IF, "fuel.tank.reserve", 2.0, "L", "oem-manual", src_sd(e, p), verified=ver(e))
put(IF, "intake.air_filter", "2 wet foam elements 34L-14451 + 34L-14461 in the air box under the seat", None, "oem-manual",
    src_dm(*dm("engine.air_filter.elements"), extra_ptr=["sd:air_filter/0"]), verified=True)
put(IF, "intake.joint", {"bolt": "M6x1.0 10 Nm", "clamp_screw": "M4x0.7 2 Nm"}, None, "oem-manual",
    src_sd(*sd("torque_engine", "Carburettor joint - bolt", 10.0), extra_ptr=["sd:torque_engine/30"]), verified=False)

# ════════════════════════════ exhaust ════════════════════════════
XH = "exhaust"
put(XH, "exhaust.topology", "twin-port head, two downpipes (header 43F-14611) looping forward/down, merging, running back on the RIGHT to a "
    "high muffler 2KF-14711 under the side cover; outlet pipe 2KF-14752", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0010/ref01", "fiche:2KF-EUR87-0010/ref06", "fiche:2KF-EUR87-0010/ref11", "fiche:2KF-EUR87-0010/ref22"]}, verified=True)
put(XH, "exhaust.ports", 2, "count", "oem-manual", {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0010/ref22"], "note": "2 port gaskets 5Y1-14613, 4 M6 flange nuts"}, verified=True)
e, p = sd("torque_engine", "Exhaust pipe - flange nut", 10.0)
put(XH, "exhaust.port_flange_nut", {"thread": "M6x1.0", "torque_Nm": 10.0, "qty": 4}, None, "oem-manual", src_sd(e, p), verified=False)
e, p = sd("torque_engine", "Clamp (exhaust pipe and muffler)", 20.0)
put(XH, "exhaust.joint_clamp", {"thread": "M8x1.25", "torque_Nm": 20.0}, None, "oem-manual", src_sd(e, p), verified=False)
e, p = sd("torque_engine", "Muffler - flange bolt", 40.0)
put(XH, "exhaust.muffler_mount", {"thread": "M8x1.25", "torque_Nm": 40.0}, None, "oem-manual", src_sd(e, p), verified=False)
put(XH, "exhaust.header.od", 38.0, "mm", "estimated", est("MODELING-SHEET: 2 x 38 mm EST (not documented); no stock-pipe tape found "
    "(OWNER-MEASUREMENTS 'Header'); a stainless replacement for all XT600 is 35 OD primary / 42 OD outlet (motogadgets, not the Yamaha part)",
    "sheet:4 exhaust", own("primary OD 35 mm, primary ID 32 mm, outlet OD 42 mm")), tol=5.0)
put(XH, "exhaust.link_pipe.od", 45.0, "mm", "estimated", est("MODELING-SHEET: 45 mm EST", "sheet:4 exhaust"), tol=6.0)
put(XH, "exhaust.muffler.od", 110.0, "mm", "estimated", est("no source: photo proportions of the round muffler body", doc="PHOTO-SG2012"), tol=20.0)
put(XH, "exhaust.port_centre", pt(CRANK[0] + 0.27 * CYL_AXIS[0] + 0.06 * CYL_AXIS[1], CRANK[1] + 0.27 * CYL_AXIS[1] - 0.06 * CYL_AXIS[0]), "m", "estimated",
    est("crank + 0.27 m along the cylinder axis + 0.06 m forward (EST head geometry)", "key:engine.crank_centre", "key:engine.cyl_tilt_deg", doc="PLAN"),
    tol=[0.05, 0.05, 0.0], note="two ports at z ~ +-0.025 (EST)")
put(XH, "exhaust.header_front_bend", pt(*BP["header_front_bend"]["xyz"][:2], 0.05), "m", "estimated",
    bsrc("front-most bend of the downpipes (louvred shield) on the brochure photo, z +0.05 (near pipe)", "header_front_bend",
         extra=["photo:header_front_bend"]), tol=[max(0.02, bro("header_front_bend")[3][0]), max(0.02, bro("header_front_bend")[3][1]), 0.03])
put(XH, "exhaust.outlet", pt(mo[0], mo[1], 0.12), "m", "estimated", est("= chassis.exhaust.outlet", "key:exhaust.outlet", doc="PHOTO-BRO88"),
    tol=[bro("muffler_outlet")[3][0], bro("muffler_outlet")[3][1], 0.03])
put(XH, "exhaust.side", "R", None, "estimated", {"doc": "PHOTO-SG2012", "ptr": ["key:layout.side.exhaust"]}, tol=0)

# ════════════════════════════ bodywork envelopes ════════════════════════════
BW = "bodywork"
put(BW, "bodywork.tank.envelope", {"x": [TANK_X0, 1.00], "y": [0.80, TANK_Y1], "z": [-0.18, 0.18], "z_with_scoops": [-0.22, 0.22]}, "m", "estimated",
    bsrc(f"x from the seat/tank junction ({TANK_X0}) on the brochure photo to ~1.00 (scoops around the head, EST); top {TANK_Y1} = highest shell "
         "point on the photo (the filler cap stands above it, see fuel.cap.top); bottom 0.80 and widths from MODELING-SHEET (~0.36 W, 0.44 with scoops). "
         "Capacity 13.0 L OEM (brochure confirms)", "tank_rear_top", "tank_top", "tank_top_front", extra=["sheet:4 fuel tank"]), tol=0.03)
put(BW, "bodywork.tank.part", "2KF-24110-00-01 Clean White; graphics 2KF-24240; scoops 2KF-W2131/2132", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0025/ref01"]}, verified=True)
put(BW, "bodywork.seat.envelope", {"x": [-0.14, TANK_X0], "top_low_y": SEAT_H, "width": 0.26}, "m", "estimated",
    {"doc": "PHOTO-BRO88+MODELING-SHEET", "ptr": ["bro:tank_rear_top", "sheet:4 seat", "key:rider.seat_low_point"],
     "note": "front end = seat/tank junction on the brochure photo; rear end -0.14 (sheet length ~0.82 EST; hidden under the rack bag on the "
             "photo); width EST"}, tol=0.05)
put(BW, "bodywork.seat.part", "2KF-24770 Chappy Red", None, "oem-manual", {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0026/ref01"]}, verified=True)
put(BW, "bodywork.rear_fender.tip", pt(rf[0], rf[1]), "m", "estimated", bsrc("rear-most point of the rear fender", "rear_fender_tip"),
    tol=[bro("rear_fender_tip")[3][0], bro("rear_fender_tip")[3][1], 0.0])
ff = BP["front_fender_tip"]["xyz"]
put(BW, "bodywork.front_fender.tip", pt(ff[0], ff[1]), "m", "estimated",
    bsrc("tip of the high front fender (mounted on the under bracket); it ends behind the front tyre's front-most point", "front_fender_tip"),
    tol=[bro("front_fender_tip")[3][0], bro("front_fender_tip")[3][1], 0.0],
    rejected=[{"id": "bodywork.front_fender.tip_x = rear_end_x + 2210 (fender assumed front-most)", "reason": "brochure photo: the tyre is front-most"}])
put(BW, "bodywork.front_fender.mount", "under bracket (7 Nm M6)", None, "oem-manual", src_sd(*sd("torque_chassis", "Front fender and under bracket", 7.0)), verified=False)
put(BW, "bodywork.headlight_cowl", {"centre": [r4(BP["headlight_cowl_front"]["xyz"][0] - 0.06), r4(BP["headlight_cowl_front"]["xyz"][1]), 0.0],
                                    "front_x": r4(BP["headlight_cowl_front"]["xyz"][0]), "w": 0.26, "h": 0.30}, "m", "estimated",
    bsrc("front edge x and mid-height from the brochure photo (cowl front edge y 177-253 px ~ 0.16 m tall at the edge); centre 60 mm behind the "
         "front edge, w/h EST", "headlight_cowl_front"), tol=0.03)
sc1, sc2 = BP["side_cover_rear_top"]["xyz"], BP["side_cover_front_bottom"]["xyz"]
put(BW, "bodywork.side_cover", {"x": [r4(sc1[0]), r4(sc2[0])], "y": [r4(sc2[1]), r4(sc1[1])], "z_outer": 0.15}, "m", "estimated",
    bsrc("bounding box of the '600 4-VALVES' side panel (right covers the oil tank) from two corners on the brochure photo at z +0.15",
         "side_cover_rear_top", "side_cover_front_bottom"), tol=0.025)

# ════════════════════════════ electrical ════════════════════════════
EL = "electrical"
for k, item in (("electrical.battery", "Battery type"), ("electrical.headlight_bulb", "Bulb: headlight"), ("electrical.tail_bulb", "Bulb: tail/brake light"),
                ("electrical.flasher_bulb", "Bulb: flasher"), ("electrical.meter_bulb", "Bulb: meter light")):
    e, p = sd("electrical", item)
    put(EL, k, e["value"], None, "oem-manual", src_sd(e, p), verified=ver(e))
put(EL, "electrical.battery.capacity", "12V 4AH", None, "oem-manual", src_sd(*sd("electrical", "Battery capacity")), verified=True)
put(EL, "electrical.battery.envelope", {"l": 120, "w": 70, "h": 92}, "mm", "estimated",
    est("no source: typical case of a 12V 4Ah GM4A-3B/FB4L-B lead-acid battery", doc="PLAN"), tol=10.0)
put(EL, "electrical.generator", "AC magneto 5Y1-50 Nippon Denso, left side; regulator/rectifier SH565-12", None, "oem-manual",
    src_sd(*sd("charging", "Magneto model"), extra_ptr=["sd:charging/5"]), verified=False)
put(EL, "electrical.ignition", "CDI 2KF-50, coil 2KF-50 (Nippon Denso)", None, "oem-manual", src_sd(*sd("ignition", "CDI unit model")), verified=True)
put(EL, "electrical.fuse", "20 A (2 x 148-82151 in holder 1E2-82150)", None, "oem-manual",
    src_sd(*sd("electrical", "Circuit breaker"), extra_ptr=["dim:electrical.fuse"]), verified=False)
put(EL, "electrical.uk_parts", "UK headlight 43F-84303-H0 (lens 51Y-84320-H0), mph speedometer 34L-83570-F1 (fiche 0043)", None, "oem-manual",
    src_dm(*dm("electrical.uk_headlight"), extra_ptr=["dim:electrical.uk_speedometer"]), verified=False)
put(EL, "electrical.flasher_count", 4, "count", "oem-manual", src_dm(*dm("electrical.flasher_count")), verified=False)
put(EL, "lamp.headlight", TABLES["chassis"]["lamp.headlight"]["value"], "m", "estimated", est("= chassis.lamp.headlight", "key:lamp.headlight",
                                                                                              doc="PHOTO-BRO88"), tol=TABLES["chassis"]["lamp.headlight"]["tol"])
put(EL, "lamp.tail", pt(tl[0], tl[1]), "m", "estimated", est("= chassis.lamp.tail", "key:lamp.tail", doc="PHOTO-BRO88"), tol=TABLES["chassis"]["lamp.tail"]["tol"])
put(EL, "electrical.wiring_diagram", "research/xt600/pages/wiring_2KF_1987-89_xt600de.jpg", None, "oem-manual",
    {"doc": "xt600.de-hosted Yamaha 2KF wiring diagram", "ptr": ["INDEX 5.1 #6"]}, verified=False)

# ════════════════════════════ controls ════════════════════════════
CT = "controls"
for _k in ("rider.footpeg", "rider.grip"):
    put(CT, _k, TABLES["chassis"][_k]["value"], "m", "estimated", est(f"= chassis.{_k}", f"key:{_k}", doc="PHOTO-BRO88"),
        tol=TABLES["chassis"][_k]["tol"])
e, p = sd("controls", "Brake pedal position", [5.0, 10.0])
put(CT, "controls.brake_pedal.below_footrest", 7.5, "mm", "oem-manual", src_sd(e, p), min=5.0, max=10.0, verified=ver(e))
e, p = sd("controls", "Clutch lever free play", [2.0, 3.0])
put(CT, "controls.clutch_lever.free_play", 2.5, "mm", "oem-manual", src_sd(e, p), min=2.0, max=3.0, verified=ver(e))
e, p = sd("controls", "Throttle cable free play", [2.0, 5.0])
put(CT, "controls.throttle.free_play", 3.5, "mm", "oem-manual", src_sd(e, p), min=2.0, max=5.0, verified=ver(e))
put(CT, "controls.footrests", "rider 22W-27411 / 22W-27421 (uni-chrome black), passenger arms 120-27431 x2; sidestand 55W-27311 (black)", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0032/ref01", "fiche:2KF-EUR87-0032/ref07", "fiche:2KF-EUR87-0032/ref22", "fiche:2KF-EUR87-0032/ref13"]}, verified=True)
put(CT, "controls.hand_guards", "1LN-26141/26142 white; outer tips set the 885 mm overall width", None, "oem-manual",
    {"doc": "CMSNL-2KF-EU", "ptr": ["fiche:2KF-EUR87-0030/ref14"], "note": "GUARD, BRUSH 1 (1LN-26141); per MODELING-SHEET P12"}, verified=False)
e, p = sd("torque_engine", "Shift pedal - hex bolt", 10.0)
put(CT, "controls.shift_pedal", {"bolt": "M6x1.0", "torque_Nm": 10.0, "side": "L"}, None, "oem-manual", src_sd(e, p), verified=False)
e, p = sd("torque_engine", "Kickstarter crank - hex bolt", 20.0)
put(CT, "controls.kick_lever", {"bolt": "M8x1.25", "torque_Nm": 20.0, "side": "R"}, None, "oem-manual", src_sd(e, p), verified=False)
e, p = sd("torque_chassis", "Rear master cylinder and frame", 20.0)
put(CT, "controls.rear_master_cyl.mount", {"thread": "M8x1.25", "torque_Nm": 20.0, "side": "R"}, None, "oem-manual", src_sd(e, p), verified=False)

# ════════════════════════════ fasteners (stdSpec census from the fiche names) ════════════════════════════
STD_RE = [
    (r"^BOLT, FLANGE", "bolt-flange"), (r"^BOLT, WASHER BASED", "bolt-flange"), (r"^BOLT", "bolt-hex"), (r"^SCREW", "screw"),
    (r"^NUT, FLANG", "nut-flange"), (r"^NUT, U", "nut-u"), (r"^NUT", "nut"), (r"^WASHER", "washer"), (r"^COLLAR", "collar"),
    (r"^PIN, DOWEL|^PIN,DOWEL|^PIN, COTTER|^PIN,COTTER|^PIN, CLEVIS", "pin"), (r"^CIRCLIP", "circlip"), (r"^O-RING", "o-ring"),
    (r"^OIL SEAL", "oil-seal"), (r"^BEARING|^BRG", "bearing"), (r"^CLIP", "clip"), (r"^GROMMET", "grommet")]
# Yamaha standard-part numbering: 9xxxx-DDLLL -> for 90105/90109/91.../95... bolts, DD = thread dia, LLL = length (e.g. 90109-06757 M6; 95801-06020 M6x20)
census = {}
rows = 0
for a in PARTS["assemblies"]:
    code = (a.get("code") or a.get("catalogueRef") or "")
    if any(code.endswith(f"00{n}") for n in range(44, 51)):
        continue                                         # other-market pages; 0043 (UK) is kept for the UK target bike
    for r in a["parts"]:
        if r.get("appliesToTargetBike") is False:
            continue
        pn = r["partNo"]
        if not re.match(r"^9\d{4}-", pn):
            continue
        kind = next((k for pat, k in STD_RE if re.match(pat, r["name"].upper())), "other")
        m = re.match(r"^(9\d{4})-(\d{2})(\d{3})", pn)
        dia = int(m.group(2)) if m else None
        length = None
        if m and m.group(1) in ("95801", "95021", "95811", "95816", "95817", "95026", "91026", "91021", "91006", "97006", "97313", "91311", "91316",
                                "92506", "92501", "98501", "98506", "98906", "95301", "95311", "95303"):
            ln = int(m.group(3))
            length = ln if ln < 300 else None
        key = f"{kind}:M{dia}" if dia and kind in ("bolt-flange", "bolt-hex", "screw", "nut", "nut-flange", "nut-u") else kind
        c = census.setdefault(key, {"rows": 0, "qty": 0, "examples": []})
        c["rows"] += 1
        c["qty"] += r.get("qty") or 0
        rows += 1
        if len(c["examples"]) < 4:
            c["examples"].append(f"{pn} {r['name']}" + (f" (L~{length})" if length else ""))
FA = "fasteners"
put(FA, "fasteners.census", dict(sorted(census.items())), "count", "derived",
    {"doc": "CMSNL-2KF-EU", "ptr": ["research/xt600/parts.json (9xxxx standard parts, target-bike rows, market pages 0044-0050 excluded)"],
     "note": "thread diameter from Yamaha standard-part number digits 6-7 where the prefix is a bolt/screw/nut family; lengths only "
             "for flange-bolt/screw families whose digits 8-10 are the length. Generators must still resolve stdSpec per item (plan 0.5)."},
    verified=False, formula="count of rows by kind/thread", note=f"{rows} standard-part rows counted")
for item, key in (("Standard torque M6", "M6"), ("Standard torque M8", "M8"), ("Standard torque M10", "M10"), ("Standard torque M12", "M12"),
                  ("Standard torque M14", "M14"), ("Standard torque M16", "M16")):
    e, p = sd("general_torque", item)
    af = int(re.search(r"A/F (\d+)", e["item"]).group(1))
    put(FA, f"fasteners.std.{key}", {"nut_af": af, "torque_Nm": e["value"]}, None, "oem-manual", src_sd(e, p, note="Yamaha general torque table: nut A/F + torque"),
        verified=False)
put(FA, "fasteners.hex_af_note", "Yamaha (JIS) A/F: M6=10, M8=12, M10=14, M12=17, M14=19, M16=22 (2KF-SI1 p.53/58)", None, "oem-manual",
    {"doc": "2KF-SI1", "page": "53/58", "ptr": [f"sd:general_torque/{i}" for i in range(6)]}, verified=False)
put(FA, "fasteners.critical", {
    "axle_front": "M14x1.5 110 Nm", "axle_rear": "M16x1.5 90 Nm", "pivot_shaft": "M14x1.5 85 Nm", "engine_mounts": "M10x1.25 64 Nm",
    "shock_upper": "M12x1.25 59 Nm", "relay_arm_swingarm": "M12x1.25 59 Nm", "linkage_rod": "M10x1.25 32 Nm", "caliper_front": "M10x1.25 35 Nm",
    "disc_bolts": "M6 x6 per disc (90109-06757), 12 Nm (XT600E table)", "stem_nut": "M14x1.25 95 Nm", "fork_pinch": "M8x1.25 23 Nm",
    "cylinder_nuts": "M10x1.25 42 Nm, M8 cap nuts 22 Nm", "head_bolts": "M8 29 Nm, M10 studs 20 Nm"}, None, "oem-manual",
    {"doc": "2KF-SI1", "page": "44/49-50/55", "ptr": ["sd:torque_chassis/*", "sd:torque_engine/*", "dim:chassis.fastener.brake_disc_to_hub"]}, verified=True)

# ════════════════════════════ derived cross-checks (validation) ════════════════════════════
CHECKS = []


def check(name, model, ref, tol, unit="m"):
    res = model - ref
    CHECKS.append({"check": name, "model": round(model, 6), "reference": ref, "residual": round(res, 6), "tolerance": tol, "unit": unit,
                   "pass": abs(res) <= tol + 1e-12})


fa, ra = TABLES["chassis"]["chassis.axle.front"]["value"], TABLES["chassis"]["chassis.axle.rear"]["value"]
check("G1 wheelbase = front.x - rear.x vs SI 1440", fa[0] - ra[0], WB, 0.001)
hb, ht = TABLES["chassis"]["chassis.head.bottom"]["value"], TABLES["chassis"]["chassis.head.top"]["value"]
cast_model = math.degrees(math.atan2(hb[0] - ht[0], ht[1] - hb[1]))
check("G2 caster from rounded head.top/head.bottom vs SI 27.25", cast_model, CASTER, 0.1, "deg")
x_ground = ht[0] + (hb[0] - ht[0]) * (ht[1] / (ht[1] - hb[1]))
check("G3 trail = head-axis ground intercept - front contact vs SI 109", x_ground - fa[0], TRAIL, 0.001)
d_model = abs((fa[0] - hb[0]) * (ht[1] - hb[1]) - (fa[1] - hb[1]) * (ht[0] - hb[0])) / math.hypot(ht[0] - hb[0], ht[1] - hb[1])
check(f"F3 total fork offset (axle to head axis) vs derived {OFFSET*1000:.1f}", d_model, r4(OFFSET), 0.001)
t_from_offset = (RF * math.sin(eps) - OFFSET) / math.cos(eps)
check("trail re-derived from R_f, caster and offset", t_from_offset, TRAIL, 0.0005)
check("G4 front axle height = R_f", fa[1], RF, 0.002)
check("G4 rear axle height = R_r", ra[1], RR, 0.002)
cs = TABLES["chassis"]["drive.countershaft"]["value"]
c_model = math.hypot(cs[0] - ra[0], cs[1] - ra[1])
check("D2 countershaft-to-axle from points vs chain-derived 592.2 mm", c_model, C_SPROCKETS, 0.005)
check("D2 chain links over modelled centres vs 102", chain_links(c_model * 1000, N1, N2, P_CHAIN), LINKS, 1.0, "links")
el, eu = TABLES["chassis"]["chassis.shock.eye_lower"]["value"], TABLES["chassis"]["chassis.shock.eye_upper"]["value"]
check("S1 shock: rest length from rounded points vs solved rest length", math.hypot(eu[0] - el[0], eu[1] - el[1]), L_REST, 0.001)
check("S1b shock: rest length vs 395 aftermarket eye-to-eye (topped out unladen; sag <= 5 mm)", L_REST, E2E, 0.005)
check("S2 shock: full-bump length (235 mm wheel travel) vs 395 - 82 = 313", LS[-1], E2E - STROKE, 0.001)
check("S3 shock: modelled stroke over full wheel travel vs OEM 82", LS[0] - LS[-1], STROKE, 0.001)
check("S4 linkage: mean leverage vs 235/82", LEV_MEAN, TRAVEL_R / STROKE, 0.03, "ratio")
check("S5 linkage: rising rate (leverage top-out - full bump > 0)", LEV[0] - LEV[-1], 0.6, 0.6, "ratio")
check("S6 shock: static sag at the shock (unladen) vs 0 (topped out)", SAG_SHOCK, 0.0, 0.005)
check("S7 linkage lowest point at rest above the skid-plate ground clearance 0.265 (margin 0..0.15)", min(R0[1], C0[1], ROD_FRAME[1], S0[1]) - 0.265, 0.075, 0.075)
check("S8 shock upper eye below the seat low point (dy 0.05..0.35)", SEAT_H - EYE_UPPER[1], 0.20, 0.15)
check("S9 shock upper eye ahead of the rear axle and behind the head (x 0.25..0.70)", EYE_UPPER[0], 0.475, 0.225)
check("S10 shock lean from vertical (Monocross under-seat shock -5..25 deg)", SHOCK_LEAN, 10.0, 15.0, "deg")


def _segd(p_, a_, b_):
    ab = _sub(b_, a_)
    t_ = max(0.0, min(1.0, ((p_[0] - a_[0]) * ab[0] + (p_[1] - a_[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2)))
    return _dist(p_, (a_[0] + t_ * ab[0], a_[1] + t_ * ab[1])), t_


TYRE_CLR = 1e9
for k_, (S_k, ax_k) in enumerate(CURVE):
    R_k = _add(PIVOT, _rot(_sub(R0, PIVOT), -D_BUMP * k_ / 20))
    dd_, t_ = _segd(ax_k, S_k, EYE_UPPER)
    TYRE_CLR = min(TYRE_CLR, _dist(R_k, ax_k) - RR - 0.020, _dist(S_k, ax_k) - RR - 0.020, _dist(ROD_FRAME, ax_k) - RR - 0.015,
                   dd_ - RR - (0.028 if t_ < 0.35 else 0.050))
check("S11 linkage/shock clearance to the rear tyre over 0..235 mm travel (bosses r 15-20, body r 28, spring r 50 mm): >= 0",
      TYRE_CLR, 0.05, 0.05)
check("SA1 swingarm length within the owner bound [485 + 8.5, +40]", SA_LEN, r4((SA_MIN + SA_MAX) / 2), r4((SA_MAX - SA_MIN) / 2))
check("SA2 swingarm: photo pivot distance vs combined length", SA_PHOTO, r4(SA_LEN), r4(2.5 * SA_SIG))
check("SA3 swingarm angle below the pivot (axle lower than pivot, deg)", SA_ANG, 10.0, 10.0, "deg")
check("BRO1 brochure: fork-leg angle vs OEM caster 27.25", LEG_ANGLE_PHOTO, CASTER, 1.0, "deg")
check("BRO2 brochure: seat-top low point y vs SI seat height 0.885", BP["seat_low"]["xyz"][1], SEAT_H, 0.015)
check("BRO3 brochure: lowest point (skid plate) y vs SI ground clearance 0.265", BP["lowest_point"]["xyz"][1], 0.265, 0.015)
check("BRO4 brochure: hand-guard top y vs SI overall height 1.230 (mirrors removed on the photo)", BP["handguard_top"]["xyz"][1], 1.230, 0.035)
check("BRO5 brochure: rear axle nut back-projection x vs 0", BP["rear_axle_nut"]["xyz"][0], 0.0, 0.015)
check("BRO6 brochure: rear axle nut back-projection y vs R_r", BP["rear_axle_nut"]["xyz"][1], RR, 0.015)
check("BRO7 brochure: front axle back-projection x vs WB", BP["front_axle_hole"]["xyz"][0], WB, 0.015)
check("BRO8 brochure: front axle back-projection y vs R_f", BP["front_axle_hole"]["xyz"][1], RF, 0.015)
check("BRO9 brochure: rear fender tip ahead of rear_end_x (number-plate holder overhang 0..0.10)", rf[0] - REAR_MOST, 0.05, 0.05)
check("BRO10 brochure: front fender tip behind the front tyre's front-most point (0..0.30)", WB + RF - BP["front_fender_tip"]["xyz"][0], 0.15, 0.15)
check("BRO11 brochure: tank top vs MODELING-SHEET ~1.00 + cap", TANK_Y1, 1.03, 0.05)
check("BRO12 tyre: rear R_r (photo) vs SI p.37 bound: 4.00-18 at 100 % aspect (457.2 + 2 x 101.6)/2000 - 3.3 mm", RR, 0.3269, 0.010)
check("BRO13 tyre: front R_f (photo) vs nominal 3.00-21 (90/90-21) radius (533.4 + 2 x 81)/2000", RF, 0.3477, 0.008)
check("length budget: front_end_x - rear_end_x vs SI 2210", TABLES["chassis"]["vehicle.front_end_x"]["value"] - REAR_MOST, LEN, 0.001)
SHEET_PIVOT = (0.543, 0.430)                                          # MODELING-SHEET P13 (typical-geometry guess)
PHOTO_PIVOT = tuple(PHOTO["pivot_candidate_washer"]["xyz"][:2])       # SG2012 frame (R_r 0.34 scale)
check("pivot: SG2012 candidate (x) vs brochure+owner pivot", PHOTO_PIVOT[0], PIVOT[0], 0.07)
check("pivot: sheet P13 (x) vs brochure+owner pivot", SHEET_PIVOT[0], PIVOT[0], 0.10)
check("cylinder tilt (brochure fins + SG2012) vs sheet EST 15 deg", float(TILT), 15.0, 4.0, "deg")
check("countershaft ahead of pivot (sprocket clears the pivot: dx 0.03..0.11)", cs[0] - PIVOT[0], 0.07, 0.04)
check("gearbox: mainshaft (brochure clutch centre) to countershaft vs module 2.5-3.25 x 43.5/2", math.hypot(MAINSHAFT[0] - cs[0], MAINSHAFT[1] - cs[1]),
      r4(GEAR_CC), r4(GEAR_MODULE_TOL * GEAR_TEETH_SUM / 2000))
check("gearbox: mainshaft ahead of the countershaft", MAINSHAFT[0] - cs[0], 0.04, 0.04)
check("crank to countershaft distance plausible (0.10..0.25)", math.hypot(CRANK[0] - cs[0], CRANK[1] - cs[1]), 0.175, 0.075)
check("fork: clamp offset between 0 and the total fork offset (legs ahead of the steering axis, axle ahead of the legs)", CLAMP_OFFSET, r4(OFFSET / 2), r4(OFFSET / 2))
check("fork: upper - lower clamp spacing along the axis (0.17..0.23)", s_uc - s_lc, 0.20, 0.03)
check("upper clamp above head top (along axis, m)", (s_uc - s_ht), UPPER_CLAMP_ABOVE, 0.0005)
check("lower clamp below head bottom (along axis, m)", (s_hb - s_lc), LOWER_CLAMP_BELOW, 0.0005)

# ════════════════════════════ structural validation ════════════════════════════
REQUIRED = [
    "vehicle.wheelbase", "vehicle.length", "vehicle.width", "vehicle.height",
    "chassis.caster_deg", "chassis.trail", "chassis.fork_offset_total", "chassis.clamp_offset", "chassis.fork_spacing",
    "chassis.head.top", "chassis.head.bottom", "chassis.swingarm.pivot", "chassis.swingarm.length",
    "chassis.shock.eye_upper", "chassis.shock.eye_lower", "chassis.shock.eye_to_eye",
    "engine.crank_centre", "engine.cyl_tilt_deg", "engine.bore", "engine.stroke", "engine.rod_cc",
    "drive.countershaft", "drive.sprocket.front.teeth", "drive.sprocket.rear.teeth", "drive.chain.pitch", "drive.chain.links",
    "wheel.front.tyre.od", "wheel.rear.tyre.od", "wheel.front.rim.bead_seat_dia", "wheel.rear.rim.bead_seat_dia",
    "wheel.front.rim.width", "wheel.rear.rim.width", "wheel.front.spokes", "wheel.rear.spokes",
    "wheel.front.hub_to_rim_offset", "wheel.rear.hub_to_rim_offset",
    "brake.front.disc.od", "brake.front.disc.id", "brake.front.disc.thk", "brake.front.disc.bolts", "brake.front.disc.bolt_pcd",
    "brake.rear.disc.od", "brake.rear.disc.id", "brake.rear.disc.thk", "brake.rear.disc.bolts", "brake.rear.disc.bolt_pcd",
    "rider.seat_low_point", "rider.footpeg", "rider.grip",
    "layout.side.chain", "layout.side.disc_front", "layout.side.disc_rear", "layout.side.exhaust",
    # task extras
    "chassis.axle.rear", "chassis.axle.front", "chassis.steering_axis.ground", "chassis.steering_axis.dir", "engine.crank_centre",
    "rider.seat_h_point", "lamp.headlight", "lamp.tail", "exhaust.outlet", "fuel.tank.top", "wheel.front.radius", "wheel.rear.radius",
]
ASSEMBLIES = ["chassis", "front_wheel", "rear_wheel", "brakes", "fork", "triple_clamp", "swingarm", "shock_linkage", "frame", "engine_exterior",
              "engine_internals", "drivetrain", "intake_fuel", "exhaust", "bodywork", "electrical", "controls", "fasteners"]
errors = []
allkeys = {k for t in TABLES.values() for k in t}
for k in REQUIRED:
    if k not in allkeys:
        errors.append(f"missing hard-point key {k}")
for a in ASSEMBLIES:
    if not TABLES.get(a):
        errors.append(f"missing assembly table {a}")
for a, t in TABLES.items():
    for k, r in t.items():
        if r["tag"] not in TAGS:
            errors.append(f"{a}:{k} bad tag")
        if r["tag"] == "estimated" and r.get("tol") is None:
            errors.append(f"{a}:{k} estimated without tol")
        if r["tag"] == "derived" and not (r.get("formula") or r["source"].get("note")):
            errors.append(f"{a}:{k} derived without formula/note")
        if not r.get("source"):
            errors.append(f"{a}:{k} no source")
side_expect = {"chain": "L", "disc_front": "L", "disc_rear": "R", "exhaust": "R"}
for s, v in side_expect.items():
    if TABLES["chassis"][f"layout.side.{s}"]["value"] != v:
        errors.append(f"layout.side.{s} != {v} (ARCHITECTURE/plan)")
FICHE_ROWS = {(a["catalogueRef"], r["ref"]) for a in PARTS["assemblies"] for r in a["parts"]}
SHEET_PTS = set(re.findall(r"\bP(\d+)\b", open(os.path.join(RES, "MODELING-SHEET.md")).read()))
DIM_KEYS = {e["key"] for e in DM["entries"]}


def ptr_ok(q):
    if q.startswith("sd:"):
        sec, _, i = q[3:].partition("/")
        return sec in SD["sections"] and (i == "*" or (i.isdigit() and int(i) < len(SD["sections"][sec])))
    if q.startswith("dim:"):
        return q[4:] in DIM_KEYS
    if q.startswith("fiche:"):
        m = re.match(r"fiche:2KF-EUR87-(\d{4})(?:/ref(\d+))?$", q)
        return bool(m) and (m.group(2) is None and any(c == m.group(1) for c, _ in FICHE_ROWS) or (m.group(1), m.group(2)) in FICHE_ROWS)
    if q.startswith("photo:"):
        return q[6:] in PHOTO
    if q.startswith("key:"):
        return q[4:] in allkeys
    if q.startswith("sheet:P"):
        return q[7:] in SHEET_PTS
    if q.startswith("photo_xcheck/"):
        return os.path.exists(os.path.join(HERE, q))
    if q.startswith("bro:"):
        return q[4:] in BP
    if q.startswith("followup:"):
        return q[9:] in FOLLOWUP_TXT
    if q.startswith("owner:"):
        return q[6:] in OWNER_TXT
    if q.startswith("text:"):
        f, _, ln = q[5:].partition("#L")
        path = os.path.join(RES, "text", f)
        return os.path.exists(path) and (not ln or int(ln) <= sum(1 for _ in open(path, errors="replace")))
    return True     # free-text pointers (sheet section names, file descriptions)


nptr = 0
for a, t in TABLES.items():
    for k, r in t.items():
        for q in r["source"].get("ptr", []):
            nptr += 1
            if not ptr_ok(q):
                errors.append(f"{a}:{k} unresolved pointer {q}")
seen = {}
for a_, t in TABLES.items():
    for k, r in t.items():
        sig = (json.dumps(r["value"]), r["unit"])
        if k in seen and seen[k][1] != sig:
            errors.append(f"{k}: {a_} disagrees with {seen[k][0]} (the shared loader keeps only one)")
        seen.setdefault(k, (a_, sig))
failed = [c for c in CHECKS if not c["pass"]]

# ════════════════════════════ errata (stage 0.1) ════════════════════════════
ERRATA = {
    "_meta": {"bike": "xt600", "generated": GEN, "scope": "MODELING-PLAN stage 0.1 items touching the XT600 + new findings of this pass"},
    "items": [
        {"id": "C7", "status": "partly resolved (merge-xt600)", "issue": "TYPE C engine for a 1988-89 UK bike is an inference; fork tube 41 mm and 36 spokes unconfirmed",
         "decision": "model TYPE C (head 2KF-11101, 3AJ cylinder) - still an inference; fork.tube_od 41 now oem-brochure (MC-XT600-88E "
                     "'41mm-diameter stanchions' + seal 41x53x10.5 x2 sources); spokes 36 now aftermarket-spec (rear 2 sources, front 1)",
         "keys": ["engine.type_c_assumption", "fork.tube_od", "wheel.front.spokes", "wheel.rear.spokes"]},
        {"id": "C12", "status": "resolved", "issue": "fiche names disc 43F-25831 'RIGHT' but caliper 1VJ-25810 'LEFT'",
         "decision": "front disc + caliper LEFT (-Z). New evidence: the SG2012 1988 photo (right side) shows the front disc and red caliper only "
                     "through the spokes on the far side; rear disc + caliper bracket on the near (right) side",
         "keys": ["layout.side.disc_front", "layout.side.caliper_front", "layout.side.disc_rear"]},
        {"id": "E5", "status": "noted", "issue": "Sketchfab 'XT600 YAMAHA' is a modern MX bike", "decision": "not used"},
        {"id": "N1", "status": "superseded (merge-xt600)", "issue": "MODELING-SHEET P9/P10 (clamps at axle + 0.640/0.830 along the leg) put the upper clamp "
         "19 mm BELOW the upper head bearing P7, and the lower clamp 18 mm below P6: the clamp spacing (0.19) equals the head length, impossible",
         "decision": f"clamps now measured on the brochure photo (axial positions from the front axle); head bearings {LOWER_CLAMP_BELOW*1000:.0f} mm "
                     f"above the lower / below the upper clamp (EST); clamp spacing {(s_uc - s_lc)*1000:.0f} mm, head {(s_ht - s_hb)*1000:.0f} mm, "
                     f"axle-to-cap {L_AXLE_TO_CAP*1000:.0f} mm (sheet 850, previous 899)", "keys": ["chassis.lower_clamp.centre", "chassis.upper_clamp.centre",
                                                                                     "chassis.fork.length_axle_to_cap"]},
        {"id": "N2", "status": "for the xt600 JS owner (not edited)", "issue": "src/bikes/xt600/layout.js uses primary 71/34 and module-2.5 gearbox "
         "centres (XT600E 3TB values), pivot (0.575, 0.44), crank (0.80, 0.42), tilt 10 deg (default), fork spacing 0.19",
         "decision": "2KF is 74/31 (SI 37/42); adopt geometry.js from this folder", "keys": ["engine.primary.teeth"]},
        {"id": "N3", "status": "for the core owner (not edited)", "issue": "bike-model.js comments 'crank degrees, 0 = TDC compression' but its defaults "
         "(ivo -10, ivc 220, evo 500, evc 730) are only consistent with 0 = TDC at the start of the intake stroke (overlap)",
         "decision": "geometry.js timing uses the same convention as the defaults (0 = TDC overlap) and says so"},
        {"id": "N4", "status": "changed (merge-xt600)", "issue": "swingarm pivot / crank were pure typical-geometry guesses",
         "decision": f"pivot = {PIVOT} (brochure pivot nut, distance combined with the owner bound 485 + 8.5 mm: length {SA_LEN*1000:.1f} +- "
                     f"{SA_TOL*1000:.0f} mm); crank = {CRANK} (brochure clutch centre + 115 mm primary EST and the small round cover, +-0.02/0.045); "
                     f"tilt {TILT} deg (brochure fins 1.5 deg weight + SG2012). The SG2012 'rear engine mount candidate' is the pivot nut: "
                     "frame.engine_mount.rear_candidate removed",
         "keys": ["chassis.swingarm.pivot", "engine.crank_centre", "engine.cyl_tilt_deg"]},
        {"id": "N5", "status": "noted", "issue": "rear shock spring installed length: SI exploded view says 239 (226.5-247.5), SI spec table says 241.5",
         "decision": "239 used (adjustment-box standard; plan S4 uses 239)", "keys": ["shock.spring.installed_length"]},
        {"id": "N6", "status": "noted", "issue": "lower steering bearing: fiche name '47MM' vs aftermarket kit 30x55x17", "decision": "aftermarket dims kept, verified:false"},
        {"id": "N7", "status": "resolved by photo (merge-xt600)", "issue": "rear tyre radius: 4.60S18 OD is not published; dims.json estimate 679 (aspect 0.95) vs service-data derived 691 (aspect 1.0). "
         "SI p.37: caster 27.12 deg / trail 107 with the alternative 4.00S18, i.e. the 4.00S18 stands ~3.3 mm taller in radius (0.13 deg x 1440 mm)",
         "decision": f"brochure photo with the gold rims as scale gauges: R_r = {RR} +-{TOL_RR} (OD {RR*2000:.0f}), R_f = {RF} +-{TOL_RF}; the old 679 "
                     "and 691 assumed aspect 0.95-1.0, the photo gives ~0.78 (= the 120/80-18 metric equivalent). Still worth a tape on a TW26",
         "keys": ["wheel.rear.tyre.od", "wheel.rear.radius", "wheel.front.tyre.od", "wheel.front.radius"]},
        {"id": "N8", "status": "superseded (merge-xt600)", "issue": "the SG2012 photo front calibration is unreliable (bars turned ~30 deg, front-axle pitch at its bound)",
         "decision": "hard points now come from the UK 1988 brochure side photo (straight wheels, both axles visible; brochure_fit.py). SG2012 "
                     "points are kept only as cross-checks (pivot, crank, tilt)"},
        {"id": "N9", "status": "new (merge-xt600)", "issue": "rear shock length: sheet 0.335 EST had no source",
         "decision": f"395 mm aftermarket-spec (YSS MZ456-395TRL-02 Wemoto 2KF 1987 + Works Performance 1999 15.56 in); owner 388/405/410 as alternates. "
                     f"Linkage solved (estimated relay/rod geometry): rest {L_REST*1000:.1f}, full bump 313, leverage {LEV[0]:.2f} -> {LEV[-1]:.2f}, "
                     f"mean {LEV_MEAN:.3f} (235/82 = {TRAVEL_R/STROKE:.3f}); unladen static sag at the shock {SAG_SHOCK*1000:.1f} mm "
                     f"(shock force {F_SHOCK_STATIC:.0f} N < preload {F_PRELOAD:.0f} + gas {F_GAS:.0f} N: bike tops out); upper eye {pt(*EYE_UPPER)[:2]}",
         "keys": ["chassis.shock.eye_to_eye", "chassis.shock.length_rest", "chassis.shock.eye_upper", "chassis.shock.eye_lower", "linkage.leverage_curve"]},
        {"id": "N10", "status": "new (merge-xt600)", "issue": "front axle position relative to the fork legs",
         "decision": f"brochure photo: the axle leads the leg axis by {AXLE_LEAD*1000:.0f} +- {TOL_LEAD*1000:.0f} mm (leading-axle slider); "
                     f"clamp offset = total offset {OFFSET*1000:.1f} - lead = {CLAMP_OFFSET*1000:.1f} mm; photo leg angle {LEG_ANGLE_PHOTO:.2f} deg vs "
                     "caster 27.25",
         "keys": ["chassis.fork_axle_lead", "chassis.clamp_offset", "fork.leg_axis_r.bottom_at_axle"]},
        {"id": "N11", "status": "new (merge-xt600)", "issue": "front-most point: the plan assumed the high front fender",
         "decision": f"brochure: the fender tip ends {(WB + RF - BP['front_fender_tip']['xyz'][0])*1000:.0f} mm behind the tyre; "
                     "front_end_x = WB + R_f; rear_end_x = front_end_x - 2210 (number-plate holder)",
         "keys": ["vehicle.front_end_x", "vehicle.rear_end_x", "bodywork.front_fender.tip"]},
        {"id": "N12", "status": "new (merge-xt600)", "issue": "engine internals without 2KF sources",
         "decision": "rod 135.5 +-4 from the 3TB proxy (ProX + Chorng Ko; 2KF rod 1VJ-11651 not measured); compression height 28.0 Wossner "
                     "(all XT600, single source); deck height 205.5",
         "keys": ["engine.rod_cc", "engine.conrod.center_distance_3tb_proxy", "engine.piston.compression_height", "engine.deck_height"]},
        {"id": "N13", "status": "new (merge-xt600)", "issue": "disc ID / PCD were fiche-drawing proportions",
         "decision": "front 132 / PCD 150 / hole 6.4 (Stopp DBFSXT684, single source); rear 86 / PCD 102 / 6 holes (cross-ref OEM 2KF-25831-50)",
         "keys": ["brake.front.disc.id", "brake.front.disc.bolt_pcd", "brake.front.disc.bolt_hole", "brake.rear.disc.id", "brake.rear.disc.bolt_pcd"]},
        {"id": "N14", "status": "new (merge-xt600)", "issue": "dry mass and wet mass",
         "decision": "dry 140 kg now oem-brochure (MC-XT600-88E); wet 153 stays SI; motorcyclespecs HTML 154 wet rejected",
         "keys": ["vehicle.mass_dry", "vehicle.mass_wet"]},
    ],
}

# ════════════════════════════ write ════════════════════════════
META = {"bike": "xt600", "variant": "Yamaha XT600 2KF, UK 1988-89, colour type B '0036 WHITE' (Fire Red frame, gold Daido rims), TYPE C engine (C7)",
        "generated": GEN, "schema": "{value,unit,tag,source:{doc,page?,ptr[],note?},tol?,verified,min?,max?,limit?,formula?,note?}",
        "coordinates": "metres for points; +X forward, +Y up, +Z rider's right; rear axle x=0; ground y=0; centre plane z=0 (ARCHITECTURE.md)",
        "loadState": "unladen, static, upright; tyres at free radius; rear axle at the fitted (mid) chain position",
        "ptrSyntax": "sd:<section>/<i> = research/xt600/service-data.json sections.<section>[i]; dim:<key> = research/xt600/dimensions.json entries[] "
                     "with that key; fiche:<page>/ref<n> = CMSNL fiche row; sheet:<Pn> = MODELING-SHEET.md point; photo:<feature> = "
                     "photo_xcheck/photo_points.json; key:<canonical> = another record of this folder",
        "sources": SOURCES,
        "warning": "XT600 hard points beyond the OEM table (wheelbase, caster, trail, seat height, ground clearance, L/W/H) come from the "
                   "calibrated UK 1988 brochure side photo (photo_xcheck/brochure_fit.py; gold rims + OEM wheelbase as scale, camera grid "
                   "spread in tol, 12 mm floor): typically +-12-30 mm. Not photo-observable and still plain estimates: fork spacing, linkage "
                   "relay/rod geometry (shock length 395 is aftermarket-spec), z-coordinates, clamp offset (derived from photo axle lead)."}
for a in ASSEMBLIES:
    doc = {"_meta": dict(META, assembly=a), "params": dict(sorted(TABLES[a].items()))}
    if a == "chassis":
        doc["_meta"]["crossChecks"] = CHECKS
    with open(os.path.join(HERE, f"{a}.json"), "w") as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)
        f.write("\n")
with open(os.path.join(HERE, "keymap.json"), "w") as f:
    json.dump({"_meta": {"bike": "xt600", "generated": GEN, "ptrSyntax": META["ptrSyntax"],
                         "mode": "direct = copied from the source entry; derived = computed (formula in the record); estimated = judgement/photo, has tol",
                         "sources": SOURCES},
               "map": dict(sorted(KEYMAP.items()))}, f, indent=1, ensure_ascii=False)
    f.write("\n")
with open(os.path.join(HERE, "errata.json"), "w") as f:
    json.dump(ERRATA, f, indent=1, ensure_ascii=False)
    f.write("\n")

# ════════════════════════════ geometry.js ════════════════════════════
C = TABLES["chassis"]
EIt = TABLES["engine_internals"]


def V(k, t=C):
    return t[k]["value"]


geometry = {
    "wheelbase": V("vehicle.wheelbase"), "frontWheelRadius": V("wheel.front.radius"), "rearWheelRadius": V("wheel.rear.radius"),
    "frontAxle": V("chassis.axle.front"), "rearAxle": V("chassis.axle.rear"), "swingarmPivot": V("chassis.swingarm.pivot"),
    "rakeDeg": V("chassis.caster_deg"), "trail": V("chassis.trail"), "frontTravel": V("chassis.travel.front"), "rearTravel": V("chassis.travel.rear"),
    "seat": V("rider.seat_low_point"), "footpeg": V("rider.footpeg"), "grip": V("rider.grip"), "headlight": V("lamp.headlight"),
    "tailLight": V("lamp.tail"), "exhaustOutlet": V("exhaust.outlet"), "massKg": V("vehicle.mass_wet"), "comHeight": V("vehicle.com_height"),
}
gmap = {"wheelbase": "vehicle.wheelbase", "frontWheelRadius": "wheel.front.radius", "rearWheelRadius": "wheel.rear.radius", "frontAxle": "chassis.axle.front",
        "rearAxle": "chassis.axle.rear", "swingarmPivot": "chassis.swingarm.pivot", "rakeDeg": "chassis.caster_deg", "trail": "chassis.trail",
        "frontTravel": "chassis.travel.front", "rearTravel": "chassis.travel.rear", "seat": "rider.seat_low_point", "footpeg": "rider.footpeg",
        "grip": "rider.grip", "headlight": "lamp.headlight", "tailLight": "lamp.tail", "exhaustOutlet": "exhaust.outlet", "massKg": "vehicle.mass_wet",
        "comHeight": "vehicle.com_height"}
T = TIMING
engine = {
    "crankCenter": V("engine.crank_centre"), "cylinderAxis": V("engine.cylinder_axis"), "stroke": V("engine.stroke") / 1000,
    "rodLength": V("engine.rod_cc", EIt) / 1000, "valveLiftIn": V("engine.valve.intake.lift", EIt) / 1000,
    "valveLiftEx": V("engine.valve.exhaust.lift", EIt) / 1000,
    "ivo": -T["ivo_btdc"], "ivc": 180 + T["ivc_abdc"], "evo": 540 - T["evo_bbdc"], "evc": 720 + T["evc_atdc"],
    "bore": V("engine.bore") / 1000,
}
emap = {"crankCenter": ("chassis", "engine.crank_centre"), "cylinderAxis": ("chassis", "engine.cylinder_axis"), "stroke": ("chassis", "engine.stroke"),
        "rodLength": ("engine_internals", "engine.rod_cc"), "valveLiftIn": ("engine_internals", "engine.valve.intake.lift"),
        "valveLiftEx": ("engine_internals", "engine.valve.exhaust.lift"), "ivo": ("engine_internals", "engine.timing.valve_events"),
        "ivc": ("engine_internals", "engine.timing.valve_events"), "evo": ("engine_internals", "engine.timing.valve_events"),
        "evc": ("engine_internals", "engine.timing.valve_events"), "bore": ("chassis", "engine.bore")}
extra = {
    "steeringAxisGround": V("chassis.steering_axis.ground"), "steeringAxisDir": V("chassis.steering_axis.dir"), "headTop": V("chassis.head.top"),
    "headBottom": V("chassis.head.bottom"), "forkOffset": V("chassis.fork_offset_total"), "clampOffset": V("chassis.clamp_offset"),
    "forkSpacing": V("chassis.fork_spacing"), "lowerClamp": V("chassis.lower_clamp.centre"), "upperClamp": V("chassis.upper_clamp.centre"),
    "forkLengthAxleToCap": V("chassis.fork.length_axle_to_cap"), "swingarmLength": V("chassis.swingarm.length"),
    "shockEyeUpper": V("chassis.shock.eye_upper"), "shockEyeLower": V("chassis.shock.eye_lower"), "shockEyeToEye": V("chassis.shock.eye_to_eye"),
    "countershaft": V("drive.countershaft"), "chainLineZ": V("drive.chain_line_z"), "sprocketTeeth": [N1, N2], "chainLinks": LINKS,
    "chainPitch": P_CHAIN / 1000, "cylTiltDeg": V("engine.cyl_tilt_deg"), "seatHPoint": V("rider.seat_h_point"), "gripEnd": V("rider.grip_end"),
    "rearEndX": V("vehicle.rear_end_x"), "frontEndX": V("vehicle.front_end_x"), "tankTop": V("fuel.tank.top"),
    "primaryTeeth": [31, 74], "gearRatios": GEARS, "groundClearance": V("vehicle.ground_clearance"), "seatHeight": V("vehicle.seat_height"),
    "forkAxleLead": V("chassis.fork_axle_lead"), "shockLengthRest": V("chassis.shock.length_rest"),
}
xmap = {"steeringAxisGround": "chassis.steering_axis.ground", "steeringAxisDir": "chassis.steering_axis.dir", "headTop": "chassis.head.top",
        "headBottom": "chassis.head.bottom", "forkOffset": "chassis.fork_offset_total", "clampOffset": "chassis.clamp_offset",
        "forkSpacing": "chassis.fork_spacing", "lowerClamp": "chassis.lower_clamp.centre", "upperClamp": "chassis.upper_clamp.centre",
        "forkLengthAxleToCap": "chassis.fork.length_axle_to_cap", "swingarmLength": "chassis.swingarm.length", "shockEyeUpper": "chassis.shock.eye_upper",
        "shockEyeLower": "chassis.shock.eye_lower", "shockEyeToEye": "chassis.shock.eye_to_eye", "countershaft": "drive.countershaft",
        "chainLineZ": "drive.chain_line_z", "sprocketTeeth": "drive.sprocket.front.teeth", "chainLinks": "drive.chain.links", "chainPitch": "drive.chain.pitch",
        "cylTiltDeg": "engine.cyl_tilt_deg", "seatHPoint": "rider.seat_h_point", "gripEnd": "rider.grip_end", "rearEndX": "vehicle.rear_end_x",
        "frontEndX": "vehicle.front_end_x", "tankTop": "fuel.tank.top", "primaryTeeth": "engine.primary.teeth", "gearRatios": "gearbox.ratios",
        "groundClearance": "vehicle.ground_clearance", "seatHeight": "vehicle.seat_height", "forkAxleLead": "chassis.fork_axle_lead",
        "shockLengthRest": "chassis.shock.length_rest"}


def find_rec(key, prefer=None):
    for a in ([prefer] if prefer else []) + ASSEMBLIES:
        if a and key in TABLES.get(a, {}):
            return a, TABLES[a][key]
    raise KeyError(key)


def prov(key, prefer=None):
    a, r = find_rec(key, prefer)
    out = {"key": key, "file": f"{a}.json", "tag": r["tag"], "unit": r["unit"], "verified": r["verified"], "doc": r["source"].get("doc")}
    if r.get("tol") is not None:
        out["tol"] = r["tol"]
    return out


provenance = {"geometry": {k: prov(v, "chassis") for k, v in gmap.items()},
              "engineParams": {k: prov(v[1], v[0]) for k, v in emap.items()},
              "extra": {k: prov(v) for k, v in xmap.items()}}
provenance["engineParams"]["crankCenter"]["note"] = "bike-root coordinates; equals engine-group space only if the engine group is untransformed"
for k in ("ivo", "ivc", "evo", "evc"):
    provenance["engineParams"][k]["note"] = "crank deg, 0 = TDC at the start of the intake stroke (same convention as the BikeModel defaults, errata N3)"
provenance["geometry"]["seat"]["note"] = "seat surface low point (y = OEM seat height); hip point is extra.seatHPoint"
provenance["geometry"]["grip"]["note"] = "grip centre, right side; bar end is extra.gripEnd"
js = f"""// GENERATED by tools/asset-pipeline/params/xt600/build_params.py ({GEN}). Do not edit by hand.
// Sourced geometry for the Yamaha XT600 2KF (UK 1988-89) in the BikeModel contract's field names.
// Units: metres / degrees / kg; points are [x, y, z] (+X forward, +Y up, +Z rider's right, rear axle x = 0, ground y = 0).
// Right-side points (footpeg, grip, exhaustOutlet): mirror z for the left.
// Every value's tag / tolerance / source file is in PROVENANCE. Wheelbase, caster, trail, travel, mass, seat height and ground
// clearance are OEM; most other hard points are ESTIMATED from the calibrated UK 1988 brochure side photo (+-12-30 mm, see tol).
// Usage in a bike module:
//   import XT600 from '../../tools/asset-pipeline/params/xt600/geometry.js';
//   Object.assign(model.geometry, toVectors(XT600.geometry));   // convert [x,y,z] arrays to THREE.Vector3 where needed

export const GEOMETRY = {json.dumps(geometry, indent=2)};

export const ENGINE_PARAMS = {json.dumps(engine, indent=2)};

export const EXTRA = {json.dumps(extra, indent=2)};

export const PROVENANCE = {json.dumps(provenance, indent=2)};

export default {{ id: 'xt600', geometry: GEOMETRY, engineParams: ENGINE_PARAMS, extra: EXTRA, provenance: PROVENANCE }};
"""
with open(os.path.join(HERE, "geometry.js"), "w") as f:
    f.write(js)

# ════════════════════════════ report ════════════════════════════
n = sum(len(t) for t in TABLES.values())
tags = {}
for t in TABLES.values():
    for r in t.values():
        tags[r["tag"]] = tags.get(r["tag"], 0) + 1
print(f"xt600 params: {n} records in {len(TABLES)} tables, keymap {len(KEYMAP)} keys; tags {dict(sorted(tags.items()))}")
for c in CHECKS:
    print(f"  [{'PASS' if c['pass'] else 'FAIL'}] {c['check']}: model {c['model']} ref {c['reference']} residual {c['residual']} (tol {c['tolerance']} {c['unit']})")
for e_ in errors:
    print("  ERROR", e_)
if errors or failed:
    sys.exit(1)
print("all structural checks and cross-checks passed")
