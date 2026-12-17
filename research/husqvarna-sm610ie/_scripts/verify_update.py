"""Verification pass (verify-husqvarna-sm610ie, 2026-12-17): corrections and verification marks.

Idempotent. Run:  python3 -I _scripts/verify_update.py <bike_dir>
Reads/writes only the JSON files in <bike_dir>; never touches raw/.
"""
import json
import re
import sys

BASE = sys.argv[1]
TAG = "[verify 2026-12-17]"


def load(name):
    with open(f"{BASE}/{name}", encoding="utf-8") as f:
        return json.load(f)


def save(name, data):
    with open(f"{BASE}/{name}", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")


def mark(row, text, verified=None):
    """Append a verifier note once; optionally set verified."""
    v = row.get("verification") or ""
    if TAG not in v:
        row["verification"] = (v + " | " if v else "") + f"{TAG} {text}"
    if verified is not None:
        row["verified"] = verified


# ---------------------------------------------------------------- dimensions
dims = load("dimensions.json")
E = {e["key"]: e for e in dims["entries"]}

WM_ONLY = "re-read WM A.9 (pdf 19) IT/EN/FR columns; the OM spec table (ManualsLib 1072625 p.8) has NO rake/trail/steering-lock row, so the earlier 'agrees with OM' note was wrong"
for k in ("chassis.rake.sm", "chassis.trail.sm", "chassis.steering_lock"):
    E[k]["verification"] = WM_ONLY + f" {TAG}"
    E[k]["verified"] = True

OM_P9 = "re-read WM A.15 photo (pdf 25) + A.15 text layer (weights) + OM p.7/9 IT spec table (ManualsLib 1072625, read online 2026-12-17) + BR08 spec table: all agree"
for k in ("vehicle.wheelbase.sm", "vehicle.overall_length.sm", "vehicle.overall_width.sm",
          "vehicle.overall_height.sm", "vehicle.seat_height.sm", "vehicle.ground_clearance.sm",
          "vehicle.mass_kerb_nofuel.sm", "vehicle.fuel_tank", "vehicle.wheelbase.te",
          "vehicle.seat_height.te"):
    mark(E[k], OM_P9, True)
E["vehicle.mass_kerb_nofuel.sm"]["note"] = (
    "WM A.15 footnote: 'Kerb weight, without fuel'; OM p.9 calls the same 142.5 kg 'Peso a secco' (dry); "
    "BR08 'kerb weight'. Treat as kerb mass without fuel.")
for k, t in {
    "fork.tube_od": "WM A.9 '45 mm' + OM p.8 'steli ø 45 mm' + BR08 'Ø 45 mm'",
    "fork.travel.sm": "WM A.9 + OM p.8 '250 mm (SM 610)'",
    "rear.wheel_travel.sm": "WM A.9 + OM p.8 '290 mm (SM 610)'",
    "brake.front_disc.sm": "WM A.9 + OM p.8 'disco flottante ø 320 mm' + BR08 320",
    "brake.rear_disc": "WM A.9 + OM p.8 'ø 220 mm' (BR08 prints 240: brochure error, 2 OEM manuals agree on 220)",
    "wheel.front_rim.sm": "WM A.9 + OM p.7 '3,5\"x17\"' + fiche 800091525 'RIM, FRONT WHHEL 3.5X17'",
    "wheel.rear_rim.sm": "WM A.9 + OM p.7 '4,25\"x17\"' + fiche 800092612 'RIM, REAR WHEEL 4.25X17'",
    "tyre.front.sm": "WM A.9 + OM p.7 + BR08 120/70-17",
    "tyre.rear.sm": "WM A.9 + OM p.7 + BR08 150/60-17 (rear tyre make: WM MTR 22 Diablo, OM 2008 issue MTR 01 Diablo)",
    "engine.bore": "WM A.4 IT/EN/FR/DE/ES 98 mm + OM p.8 98 + BR08de TE 98x76.4; BR08 SM table '97x76,4' is a brochure error (97 gives 564.6 cm3, not 576.28)",
    "engine.stroke": "WM A.4 + OM p.8 + both brochures 76.4",
    "engine.displacement": "WM A.4 576,28; check pi/4*9.8^2*7.64 = 576.28 cm3",
    "drive.primary": "WM A.7 + OM p.8: z32/z75 = 2.343 (75/32 = 2.34375)",
    "drive.final": "WM A.7 + OM p.8: z15/z45 = 3.000; fiche ref 20 also lists SM 43T/44T options and 45T 'STD'",
    "drive.chain": "WM A.7 '5/8\"x1/4\" (SM: 112 links)' = 520 size; fiche SM chains 112 links",
    "drive.chain_length": "112 x 15.875 = 1778 mm, recomputed",
    "tyre.front.sm.od": "431.8 + 2 x 84 = 599.8 recomputed",
    "tyre.rear.sm.od": "431.8 + 2 x 90 = 611.8 recomputed",
    "engine.throttle_body_bore": "BR08 (EN, SM 610 i.e.) 'throttle body Ø 42 mm' and BR08de (TE 610 i.e., 98x76,4) 'drosselklappe Ø 42 mm' re-read with pdftotext",
    "engine.cam_lobe_height.in": "WM G.26 (pdf 177) 'H a nuovo= aspirazione: 33,410 mm' (4 languages)",
    "engine.cam_lobe_height.ex": "WM G.26 (pdf 177) 'scarico: 33,198 mm'",
    "engine.valve_spring_free.inner": "WM G.18 (pdf 169) 'Molla interna: L= 36,5 mm'",
    "engine.valve_spring_free.outer": "WM G.18 (pdf 169) 'Molla esterna: L= 43,1 mm'",
    "engine.ring_thickness.top": "WM G.35 (pdf 186) ring thickness table A 0,97-0,99",
    "engine.balancer_journals": "WM G.38 (pdf 189) values are WEAR LIMITS ('Limite di usura'), not nominal sizes - label is correct",
    "engine.piston_pin_bore": "WM G.40 (pdf 191): this is the con-rod small-end BUSH ID after reaming (24,000-24,021), not the piston boss bore; key name is misleading, component text is correct",
    "rear.shock_spring_length": "WM D.33 (pdf 93) ES column 'longitud standard L del muelle precargada 234,5-237,5 mm'",
    "engine.valve_stem_protrusion.in": "WM G.11 (pdf 162) 38,85-38,87",
    "engine.valve_guide_height": "WM G.15 (pdf 166) 'C: intake and exhaust=47 mm'",
}.items():
    mark(E[k], t, True)

fc = E["frame.check.N"]
fc["note"] = ("Printed '+479,7' (X) / '+545,9' (Y) in the WM Y.5 table (text layer re-read). The Y.4 drawing places N at the "
              "head tube next to F (-488, +556.9) and M (-403.3, +522.2); with X positive rearward a head-tube point must be "
              "negative, so the sign is almost certainly a misprint. Use [-479.7, 545.9] for geometry.")
fc["likelyIntendedValue"] = [-479.7, 545.9]
mark(fc, "value as printed confirmed; sign misprint likely (see note)", True)
mark(E["frame.check.F"], "consistency check: with pivot at (0.53, 0.50) m, F maps to (1.018, 1.057) m, which lies on the 27 deg steering axis through x=1.555 at the ground (axis x at y=1.057: 1.016). Supports 'X positive rearward' and F = head-tube axis point", True)

for k, e in E.items():
    if k.startswith("photo."):
        n = e["source"].get("note", "")
        n = n.replace("WM A.15 left-side studio photo of the 2007 SM 610 i.e. (bike faces right, viewer sees LEFT side)",
                      "WM A.15 studio photo of the 2007 SM 610 i.e. (bike faces right but shows the LEFT-side equipment - silencer, chain - i.e. a horizontally MIRRORED left-side photo; x/y are unaffected, sides are)")
        e["source"]["note"] = n

# catalogue-dimension parse gaps: numbers printed in the name that the first parse dropped
fixed_cat = []
for e in dims["entries"]:
    if not e["key"].startswith("cat."):
        continue
    name = e["component"].split(": ", 1)[1]
    new = None
    m = re.search(r"D(\d+(?:[.,]\d+)?)XD(\d+(?:[.,]\d+)?)XD(\d+(?:[.,]\d+)?)X(\d+(?:[.,]\d+)?)", name)
    if m:
        new = [float(x.replace(",", ".")) for x in m.groups()]
        e["valueOrder"] = "D1 x D2 x D3 x L as printed"
    m = re.search(r"M(\d+(?:[.,]\d+)?)X(\d+(?:[.,]\d+)?)[ -]CH\d+[ -]L(\d+)", name, re.I)
    if m:
        new = [float(x.replace(",", ".")) for x in m.groups()]
        e["valueOrder"] = "thread d x pitch x length L (CH = hex size, not a dimension of the part body)"
    m = re.search(r"WASHER (\d+)X(\d+)X\.(\d+\.\d+)$", name)
    if m:
        new = [float(x) for x in m.groups()]
        e["valueOrder"] = "ID/OD x thickness as printed (catalogue prints 'X.0.6')"
    if new is not None and new != e["value"]:
        e["value"] = new
        fixed_cat.append(e["key"])
        mark(e, "value re-parsed: earlier parse dropped printed numbers", True)

dims["verificationPass"] = {
    "date": "2026-12-17",
    "script": "_scripts/verify_update.py",
    "catalogueDimensionsReparsed": sorted(e["key"] for e in dims["entries"] if "value re-parsed" in (e.get("verification") or "")),
    "report": "VERIFICATION.md",
}
tot = dims["totals"]
tot["verifiedTrue"] = sum(1 for e in dims["entries"] if e.get("verified") is True)
tot["verifiedFalse"] = sum(1 for e in dims["entries"] if e.get("verified") is False)
save("dimensions.json", dims)

# ------------------------------------------------------------ service-data
sd = load("service-data.json")
S = sd["sections"]


def find(sec, item):
    for r in S[sec]:
        if r["item"] == item:
            return r
    raise KeyError(item)


for it in ("Steering lock angle", "Steering axis angle (rake) SM", "Trail SM"):
    r = find("frame_steering", it)
    r["source"] = {"doc": "WM", "page": "A.9 (pdf 19)"}
    r["verification"] = WM_ONLY + f" {TAG}"

r = find("exhaust_intake", "Silencer side")
r["value"] = "LEFT, high under the left side panel (same side as chain, side stand and gear lever); high confidence"
r["note"] = (
    "RESOLVED in the verify pass. Un-mirrored evidence for LEFT: (1) WM E.8 (pdf 103) workshop photo, bike faces left, "
    "front pipes + central pipe + silencer + chain + side stand on the near side; (2) BR08 img-014, faces left, chain, "
    "rear sprocket, side stand, silencer on the near side, 'SM 610' decal and SACHS label read correctly; (3) WM D.15 (pdf 75) "
    "photo captioned 'Remove the R.H. side panel', bike faces right, RH side panel fully visible with NO silencer; "
    "(4) fiche exhaust-system diagram drawn from the left with the heat guards on the near side. The right-facing studio "
    "photos (WM A.15 pdf 25, BR08 img-005) show the silencer AND the chain on the near side, so they are horizontally "
    "mirrored left-side photos (decal lettering was evidently retouched). Do not take side information from them.")
r["source"] = [
    {"doc": "WM", "page": "E.8 (pdf 103) exhaust removal photo"},
    {"doc": "WM", "page": "D.15 (pdf 75) R.H. side panel removal photo (no silencer on the right)"},
    {"doc": "BR08", "page": "img-014 close-up"},
    {"doc": "PC", "page": "exhaust-system diagram 051023"},
]
mark(r, "4 independent un-mirrored images agree", True)

for it in ("Silencer (homologated, Euro 3, with catalyst)",):
    r = find("exhaust_intake", it)
    r["source"][0]["page"] = "exhaust-system ref 15"
    mark(r, "fiche row ref 15 8000A7909 'SILENCER, EXHAUST' re-read in raw HTML; factory page text 'catalyser ... Euro 3' re-read", True)
r = find("exhaust_intake", "Silencer FULL POWER (off-road)")
r["source"]["page"] = "exhaust-system ref 15 note 'FULL POWER'"
mark(r, "fiche row ref 15 8000A8485 note 'FULL POWER' re-read in raw HTML", True)

r = find("model_year_changes", "MY2009")
r["value"] = ("carry-over: fiche 2009 identical to 2008 (set 051, re-compared row by row from raw HTML: 35 pages, 1129 rows, 0 differences); "
              "factory promo pages archived 2009-05-22 (red/white, list EUR 7,920) and 2010-01-15 (black, list EUR 8,019) still name the model 'SM 610IE 2008'")
mark(r, "raw HTML of both promo pages re-read", True)
r = find("model_year_changes", "MY2010")
mark(r, "the 2010 c8 index was not saved locally and returns HTTP 403 on re-fetch; claim not re-verifiable", False)

# front caliper side (new row, idempotent)
if not any(x["item"] == "Front caliper / disc side (SM)" for x in S["brakes"]):
    S["brakes"].append({
        "item": "Front caliper / disc side (SM)",
        "value": "LEFT (single Ø320 floating disc and Brembo 4-piston radial-mount caliper on the left fork leg; axle inserted from the right)",
        "unit": None, "standard": None, "service_limit": None,
        "source": [{"doc": "WM", "page": "Y.12 (pdf 485): 'Inserire dal lato destro il perno ruota ... vite (3) sul lato sinistro della forcella'; SM photo shows screw 3 with disc and caliper on that leg"},
                   {"doc": "BR08", "page": "img-011 (faces left, 'brembo' and decal lettering read correctly)"}],
        "kind": "oem-manual", "applies": "SM 610",
        "verified": True,
        "verification": f"{TAG} WM text + workshop photo + un-mirrored brochure photo agree",
        "note": "Caliper piston count/type read from photo only (4-piston radial Brembo look); WM A.9 says only 'fixed caliper'.",
    })

tot = sd["totals"]
tot["rows"] = sum(len(v) for v in S.values())
tot["verifiedTrue"] = sum(1 for v in S.values() for x in v if x.get("verified") is True)
tot["bySection"] = {k: len(v) for k, v in S.items()}
save("service-data.json", sd)

# ------------------------------------------------------------------ parts
pj = load("parts.json")
pj["partNumberConventions"]["qty"] = (
    "dealer column '# On Img' (the cell text is 'N on diagram') = how many times the item appears on the exploded "
    "diagram. It is NOT a reliable per-vehicle quantity: where the diagram draws SM and TE variants under one ref it "
    "double-counts (front fender, headlamp cowling, headlight, H4 bulb, chain adjusters...), and for multi-plate "
    "stacks it under-counts (clutch drive plates x2). Use qtyPerVehicle where given; otherwise treat qty as a lower "
    "bound for fasteners and verify against the diagram.")
QFIX = {
    ("body", "4"): (1, "diagram draws the SM and TE cowlings under ref 4"),
    ("body", "11"): (1, "diagram draws the SM and TE front fenders under ref 11"),
    ("wiring-harness", "2"): (1, "WM M.2 / I-section: SM has ONE headlamp, bulb 12V-55/60W"),
    ("wiring-harness", "1"): (1, "one headlamp (WM)"),
    ("wiring-harness", "6"): (1, "WM: single two-filament bulb 12V-55/60W (SM) or 12V-35/35W (TE)"),
    ("rear-shock-absorber", "10"): (1, "single rear shock"),
    ("rear-shock-absorber", "4"): (1, "overhaul set (one per shock); x5 counts the set items drawn on the diagram"),
    ("swing-arm", "12"): (1, "one LH and one RH adjuster; ref drawn twice"),
}
qn = 0
ktm = []
for a in pj["assemblies"]:
    for i in a["items"]:
        key = (a["slug"], i["ref"])
        if key in QFIX and i["qty"] == 2 or (key == ("rear-shock-absorber", "4") and i["qty"] == 5 and key in QFIX):
            i["qtyPerVehicle"], i["qtyNote"] = QFIX[key]
            qn += 1
        if a["slug"] == "transmission" and "CLUTCH PLATE, DRIVE" in i["oemName"]:
            i["qtyPerVehicle"] = None
            i["qtyNote"] = "diagram count only; the clutch pack has more drive plates (count not published in the fiche text)"
        if re.fullmatch(r"\d{10,11}", i["partNo"]) or "MULTI SUPERS" in i["oemName"]:
            i["partNoNote"] = ("KTM-group style number (10-11 digits) or multi-supersession: the dealer database shows the "
                               "current (post-2013 KTM-era) replacement, not the number printed in the original MY2009 "
                               "Husqvarna catalogue; part identity is probably equivalent")
            ktm.append(i["partNo"])
pj["totals"]["piecesSM610_sumQty_note"] = "sum of diagram counts ('# On Img'), not a true piece count - see partNumberConventions.qty"
pj["verification"] = {
    "summary": pj["verification"] if isinstance(pj["verification"], str) else pj["verification"].get("summary"),
    "verifyPass2026_12_17": {
        "method": "independent regex parser (scratch script, not the build parser) over raw/c8-huntervalley/2009_te-sm-ie-610/*.html: matched ref + part number + description + '# On Img' + notes for EVERY row",
        "rowsChecked": 1129,
        "rowsMatching": 1129,
        "differences": "10 descriptions differ only by collapsed double spaces (no value differences)",
        "hand_checked_rows": ["exhaust-system 1 8000A5251", "exhaust-system 5 8000A6741", "exhaust-system 15 8000A7909",
                              "exhaust-system 15 8000A8485 FULL POWER", "frame 12 8A00B0844", "body 19 8000B0899",
                              "handlebar-controls 4 80B0A3612", "rear-wheel 20 8A00A4859/8B00A4859/8G0096837",
                              "fuel-tank 3/33 80D096816/80D096815 RED and 8000A6162/8000A6161 SM GREY",
                              "body 4/11/16/23/40 colour variants (10 rows)", "+22 random rows (seed 610)"],
        "MY2008_vs_MY2009": "re-compared from raw HTML: 35 pages, 1129 rows each, 0 differences",
        "MY2007_vs_MY2009_spot": "frame 8A00A7801 -> 8A00B0844 and handlebar 800088280 -> 80B0A3612 confirmed in raw 2007/2009 HTML",
        "qtyCorrections": qn,
        "ktmEraNumbersFlagged": len(ktm),
    },
}
save("parts.json", pj)

# ---------------------------------------------------------------- colours
co = load("colours.json")
for s in co["sources"]:
    if s["id"] == "BR08":
        s["title"] = ("2008 SM brochure photos (references/brochure2008-sm-en/): img-005 red/white, faces right but is a "
                      "horizontally MIRRORED left-side photo (silencer + chain on the near side); img-011 dark grey, front 3/4 "
                      "of the LEFT side (faces left, lettering reads correctly); img-014 dark grey, LEFT rear (faces left)")
alloc = co["perPartAllocation"]
for lst in alloc.values():
    if not isinstance(lst, list):
        continue
    for p in lst:
        if p.get("partNo") == "8000A6162":
            p["verified"] = False
            p["verification"] = f"{TAG} img-011 shows the LEFT side, not the right; right cover grey by symmetry/fiche note only"
        elif p.get("partNo") == "8000A6161":
            p["verified"] = True
            p["verification"] = f"{TAG} grey LEFT radiator cover visible in img-011 (left side view)"
        elif p.get("partNo") == "80A0A4739":
            p["verification"] = f"{TAG} black LH side panel in img-005 (mirrored left-side photo)"
        elif p.get("partNo") == "80A0A4738":
            p["verification"] = f"{TAG} RH panel not visible in any un-mirrored 2008 red/white photo; fiche note BLACK only"
for f in co["nonBodyFinishes"]:
    if f["part"].startswith("front disc carrier"):
        f["finish"] = ("gold-anodised floating disc carrier, gold Brembo radial caliper behind the LEFT fork leg "
                       "(side confirmed: WM Y.12 text + photo, BR08 img-011)")
        f["verified"] = True
co.setdefault("notes", [])
n = "verify 2026-12-17: hex values and photo allocations re-read; side labels of brochure images corrected (img-011 and img-014 are left-side views; img-005 is mirrored)."
if n not in co["notes"]:
    co["notes"].append(n)
save("colours.json", co)

# ---------------------------------------------------------- sound-exhaust
se = load("sound-exhaust.json")
st = se["exhaust"]["stock"]
st["layout"] = ("two exhaust ports -> two front header pipes (LH 8000A5251, RH 8000A5252) joined by springs to a central "
                "Y pipe (8000A7907, O2 sensor 8000A6741 boss) -> single high silencer with catalyst on the LEFT side "
                "(high confidence after verify pass; see service-data exhaust_intake 'Silencer side')")
st["geometry"]["geometry_notes"] = ("canister length/diameter estimated from the WM A.15 photo (a mirrored left-side "
                                    "photo; dimensions unaffected), +/-25 mm; header sizes not published")
se["engine"]["finalDrive"]["v"] = "15/45 = 3.000 (WM A.7); fiche ref 20 lists 45T as 'STD' and 43T/44T as SM options"
se["engine"]["redlineRpm"]["note"] = ("no published rev-limiter value. WM M.34 (pdf 395): LED tachometer bar full scale / "
                                      "shift-warning at 'ca. 8250 giri/1'' - a display threshold, used here as redline")
for o in se["exhaust"]["options"]:
    if o["id"] == "virex-sport":
        o["price"] = None
        o["status"] = "dead-link"
        o["confidence"] = "very low"
        o["geometry_notes"] = ("verify 2026-12-17: the saved copy raw/shops/p11.html is the shop's 404 page and the URL "
                               "still returns 404; the earlier 'EUR 427' price and the fitment cannot be verified")
    if o["id"] == "gpr-furore-nero-slipon":
        o["price"] = "USD 555 (gprexhaustsdirect listing, per search snippet 2026-12-17); sixty61 lists the same SKU at USD 444.96"
        o["materials"] = ("not verified: research note said black-coated stainless canister; a 2026-12-17 search snippet of "
                          "the GPR listing says 'matte black aluminum body, CNC caps'. Both shop pages returned HTTP 429 on re-fetch")
        o["geometry_notes"] = ("both race and homologated ('HOM') versions are sold under this name; dimensions not published")
save("sound-exhaust.json", se)
print("ok", len(fixed_cat), "cat dims reparsed;", qn, "qty fixes;", len(ktm), "KTM-era numbers flagged")

# ------------------------------------------------- recording links: title check
# Titles fetched 2026-12-17 via the public YouTube oEmbed endpoint (all 29 links resolve).
IE_IN_TITLE = {"5i3GPmvWu9Y", "8xNUvZoi1X8", "FOe475Pj_PI", "Gr_69H1h5sQ", "HOObwkpmgdc", "IyK-J13NWU4",
               "PbZ8JTR4q30", "Pwvq5igtvao", "VIkUJHIpQUM", "jvXWJupcz_g", "lmOe86DhWKg", "mJH_QwrO6p0",
               "u-fuxHA2DPw", "ulwIkm_66ic"}
se = load("sound-exhaust.json")
for r in se["recordings"]["linksOnly"]:
    vid = r["url"].split("v=")[-1]
    r["linkCheck2026_12_17"] = "resolves (oEmbed)"
    r["generationCheck"] = ("title names the i.e. (EFI) model or its year" if vid in IE_IN_TITLE else
                            "title does not say 'i.e.' or a 2007-09 year: could be the carburettor SM/TE 610 (2000-2006) - confirm on video before using as reference")
se["recordings"]["verifyNote"] = "2026-12-17: all 29 links resolve; 14 titles confirm the i.e. model, 15 do not (see generationCheck)"
save("sound-exhaust.json", se)
