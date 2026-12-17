#!/usr/bin/env python3
"""verify-apn (2026-12-17): apply the adversarial-verification marks and corrections
to research/tomos/apn/{service-data,dimensions,parts,colours}.json.

Run:  python3 -I research/tomos/apn/_scripts/verify_update.py research/tomos/apn
Idempotent: every change checks the current state before writing.
Reads only the project's own JSON (never anything under raw/).
"""
import json, os, sys

D = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAG = "verify-apn 2026-12-17"
PC6_URL = "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6.pdf"


def load(n):
    with open(os.path.join(D, n), encoding="utf-8") as f:
        return json.load(f)


def save(n, obj):
    p = os.path.join(D, n)
    with open(p + ".tmp", "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(p + ".tmp", p)


def mark(row, ok, how):
    row["verified"] = ok
    row["verification"] = how
    row["verifiedBy"] = TAG


# --------------------------------------------------------------- service-data
s = load("service-data.json")
SEC = s["sections"]

# 1) values re-read on the page image / text by the verifier (item, applies[0], doc) -> how
REREAD = {
    ("TN-APN6",): "re-read on TN p.2/3/5/7-9 page images (dvotaktol flipbook p004-p011); live page 4 and 7 re-fetched 2026-12-17, sha256 identical to raw copy",
    ("OM-APN6S-ALP",): "re-read on OM-APN6S-ALP p.7 tech-data page (flipbook p009, re-fetched live, sha256 identical) and p.17-20",
    ("OM-APN4",): "re-read on OM-APN4 p.8-11 and p.19 page images (flipbook p007-p010, p018; p011 re-fetched live, sha256 identical)",
    ("LF-APN6-1986-SL",): "re-read in the dLib text of the leaflet (IMG-TRJJISDI)",
    ("LF-APN4M-1981",): "re-read in the dLib text of the leaflet (IMG-MN9BGCRL)",
    ("BR-1976",): "re-read in the dLib text of the 1976 brochure (IMG-0MZHJFCF)",
    ("TFW-4L-TECH",): "re-read on the live wiki page (action=raw, 2026-12-17)",
    ("TMS-2015",): "re-read in the museum book text, Appendix Table 4",
}
PAGES_SEEN = {"TN-APN6": {"2", "3", "4", "5", "6", "7", "8", "9"}, "OM-APN6S-ALP": {"7", "19", "20"},
              "OM-APN4": {"8", "9", "10", "11", "19"}}
for sec, rows in SEC.items():
    for r in rows:
        doc = r["source"].get("doc", "")
        if r.get("verifiedBy") == TAG:
            continue
        pg = str(r["source"].get("page", ""))
        first = "".join(ch for ch in pg.split(",")[0].split(";")[0].split("-")[0].split("(")[0] if ch.isdigit())
        allowed = PAGES_SEEN.get(doc)
        if allowed is not None and first not in allowed:
            continue
        if (doc,) in REREAD and r.get("verified") is True:
            r["verification"] = r.get("verification", "") + " | " + REREAD[(doc,)]
            r["verifiedBy"] = TAG

# 2) specific corrections
for sec, rows in SEC.items():
    for r in rows:
        src = r["source"]
        doc = src.get("doc")
        it = r["item"]
        # page numbers: PC-APN6S-ALP tank/seat/decal list is PDF p.31 (image p-030); 30 is the diagram page
        if doc == "PC-APN6S-ALP" and str(src.get("page")) == "30":
            src["page"] = 31
            src["pageNote"] = "corrected by verify-apn: list is on PDF p.31 (1-based); p.30 is the diagram"
        # 1986 leaflet: quotes were paraphrased labels; values correct
        if doc == "LF-APN6-1986-SL" and it in ("engine.displacement", "engine.bore", "engine.stroke"):
            src["quote"] = "Gibna prostornina / Premer valja / Gib bata ... 49 cm3 38 mm 43 mm"
            src["quoteNote"] = "verify-apn: original quote was a paraphrase ('Vrtina/gib', 'Prostornina'); value unchanged"
        if doc == "LF-APN6-1986-SL" and it == "vehicle.length":
            src["quote"] = "Celotna dolžina vozila ... 1820 mm"
        if doc == "LF-APN6-1986-SL" and it == "vehicle.payload":
            src["quote"] = "Nosilnost ... 150 kg"
        if doc == "LF-APN6-1986-SL" and it == "vehicle.mass_dry":
            src["quote"] = "Teža vozila brez goriva ... 55 kg"
        # TN starting row: the side of the kick lever is not in the source
        if doc == "TN-APN6" and it == "starting" and "verifiedBy_side" not in r:
            r["value"] = ("kick lever (vzvod za zaganjanje motorja, item 20 Fig.2) - side NOT stated in TN; "
                          "carburettor tickler (pritiskač uplinjača) and cold-start button (gumb za zagon hladnega "
                          "motorja) on carburettor; fuel tap positions 1 closed / 2 open / 3 reserve")
            r["verifiedBy_side"] = TAG
            r["note"] = ("verify-apn: the earlier value said 'on the left'. TN p.3-5 gives no side; Fig.2 is a RIGHT-side "
                         "view and labels 16 gear lever, 17 rear brake pedal, 20 kick lever on it, so the side is unverifiable "
                         "from TN (OM-APN4 p.9 states the gear lever is on the LEFT for the APN 4 only). Check on the real bike.")
            mark(r, True, "re-read TN p.3 (callout list) and p.4 (Fig.2); side claim removed")
        if doc == "TN-APN6" and it == "gearbox.shift_pattern":
            r["note"] = "TN gives the pattern only, not the side of the lever (see 'starting' note)."
        # Tricikel rear tyre: OCR text truncated after 16
        if doc == "BR-1976" and it == "tyre.rear.size" and "tricikel_1976" in r["applies"]:
            mark(r, False, "verify-apn: dLib OCR text is cut after 'zadnja guma 16'' - the 2,75 width could not be re-read; page image not checked")
        # TMS 1810x625x990 is printed in all three columns (A-ON / APN 4 family / APN 4 M,MS)
        if doc == "TMS-2015" and it in ("vehicle.length", "vehicle.width", "vehicle.height") and r["applies"] == ["colibri_a_on"]:
            r["applies"] = ["colibri_a_on", "apn_4", "apn_4h", "apn_4k_ks", "apn_4m_ms"]
            r["note"] = "verify-apn: Appendix Table 4 prints '1810 x 625 x 990' in all three columns (A-ON; APN 4/4H/4K/4KS; APN 4 M/MS)"
        # 4L sprocket options: wiki also lists a 30-tooth sprocket
        if it == "drive.sprocket.rear.options" and "30 T" not in str(r["value"]):
            r["value"] = "34 T (205.759), 32 T (207.797) or 30 T (207.777)"
            src["quote"] = "15 205.759 Tandwiel 34 tands / 15 207.797 Tandwiel 32 tands / 15 207.777 Tandwiel 30 tands"
            mark(r, True, "re-read on the live wiki page; 30 T option added by verify-apn")
        # TMS APN 6 ignition: keep, but note the 6S column says 6V/17W electronic
        if doc == "TMS-2015" and it == "electrical.generator" and r["applies"] == ["apn_6"]:
            r["note"] = ("TMS column 'APN 6 1986, 1989': '12V / 50W platinum or electronic'; the APN 6S/Alpino column of the same "
                         "table prints '6V / 17W, electronic', which contradicts OM-APN6S-ALP p.7 (electronic 12V 50W). Secondary source; prefer the OMs.")

# 3) late APN 6 rear tyre (missing) - PC-APN6 PDF p.38
wt = SEC["wheels_tyres"]
if not any(r["item"] == "tyre.rear.size" and r["source"].get("doc") == "PC-APN6" for r in wt):
    wt.append({"item": "tyre.front.size", "value": "2 1/2 - 17 (044.967); tube 2 3/4 - 17 (044.969 as printed)",
               "unit": None, "applies": ["apn_6 (late 12 V / 17 in.)"],
               "source": {"doc": "PC-APN6", "page": 36, "quote": "19 044.967 1 Plašč 2 1/2 - 17 / 20 044.969 1 Zračnica 2 3/4 - 17"},
               "kind": "oem-catalogue"})
    mark(wt[-1], True, "verify-apn: read on PDF p.36 (image p-035)")
    wt.append({"item": "tyre.rear.size", "value": "2 3/4 - 17 (044.969); tube 2 3/4 - 17 (044.968)",
               "unit": None, "applies": ["apn_6 (late 12 V / 17 in.)"],
               "source": {"doc": "PC-APN6", "page": 38, "quote": "34 044.968 1 Zračnica 2 3/4 - 17 / 35 044.969 1 Plašč 2 3/4 - 17"},
               "kind": "oem-catalogue",
               "note": "added by verify-apn: the late APN 6 has a 2 3/4-17 REAR tyre, same sizes as the 1998 APN 6S (2 1/2-17 / 2 3/4-17). The front-wheel list prints 044.969 for the front tube, the rear list prints 044.969 for the rear tyre (catalogue inconsistency, as printed)."})
    mark(wt[-1], True, "verify-apn: read on PDF p.38 (image p-037)")

# 4) clutch plates per variant
tr = SEC["transmission"]
if not any(r["item"] == "clutch.plates" for r in tr):
    tr.append({"item": "clutch.plates", "value": "3 outer + 5 inner", "unit": None, "applies": ["apn_4", "apn_4h"],
               "source": {"doc": "OM-APN4", "page": "10", "quote": "prek sklopke (tri zunanje in pet notranjih lamel)"},
               "kind": "oem-manual"})
    mark(tr[-1], True, "verify-apn: read on OM-APN4 p.10")
    tr.append({"item": "clutch.plates", "value": "outer 200.114 x2; inner 208.014 x2 + 208.015 x2; segment 209.581 x3; clutch springs 207.409 x4",
               "unit": None, "applies": ["apn_6 (late 12 V / 17 in.)"],
               "source": {"doc": "PC-APN6", "page": 10, "quote": "38 208.014 2 Notranja lamela / 39 200.114 2 Zunanja lamela / 40 209.581 3 Segment / 42 208.015 2 Notranja lamela"},
               "kind": "oem-catalogue",
               "note": "added by verify-apn: the APN 6 parts list does NOT match the APN 4 '3 outer + 5 inner'; qty of 208.014 is faint ('2'). Count the plates on a real engine."})
    mark(tr[-1], True, "verify-apn: read on PDF p.10 (image p-009)")

# 5) conflicts
for c in s["conflicts"]:
    if c["item"] == "final drive":
        c["values"]["32 or 34 rear"] = "TFW-4L-TECH (also a 30 T 207.777 listed)"
        c["values"]["13/32 + 94-roller chain"] = "PC-APN6 PDF p.12 (Z13 207.130), p.38 (Z32 207.797), p.40 (chain 200.633)"
    if c["item"] == "fuel.tank_capacity APN 6S":
        c["resolution"] = c["resolution"].replace("(PC-APN6 p.25)", "(PC-APN6 PDF p.26)")
    if c["item"] == "APN 6 electrical system / wheel size":
        c["values"]["12 V 25/25 W bulb, regulator 221582, Bing, 2 1/2-17 tyres, still points + Bosch HT coil"] = \
            "PC-APN6 (PDF p.18, p.20, p.36, p.38, p.42); rear tyre is 2 3/4-17"
        if "verify-apn" not in c["resolution"]:
            c["resolution"] += (" verify-apn: the split is supported by the documents, but the year ranges (1981-86 / c.1987-89) are inferred: "
                                "no document dates the change. TMS-2015 still prints 18 x 2.5 for the APN 6.")
if not any(c["item"] == "PC-APN6S-ALP 226684 double use" for c in s["conflicts"]):
    s["conflicts"].append({"item": "PC-APN6S-ALP 226684 double use",
                           "values": {"frame, primed, model E": "PDF p.29 pos 2a", "prop stand, primed, model E": "PDF p.33 pos 13"},
                           "resolution": "both printed so in the 1998 catalogue (checked on the page images); one is a misprint. Do not use 226684 as a unique key."})

s.setdefault("verification", {})
s["verification"] = {
    "pass": TAG,
    "report": "VERIFICATION.md",
    "pageConvention": "PC-APN6 and PC-APN6S-ALP pages are 1-based PDF pages (image file raw/img/<book>/p-NNN.jpg = PDF page NNN+1).",
}
tot = {k: len(v) for k, v in SEC.items()}
tot["all_rows"] = sum(tot.values())
s["totals"] = tot
save("service-data.json", s)

# ---------------------------------------------------------------- dimensions
d = load("dimensions.json")
E = d["entries"]
PAGEFIX = {  # key -> (old note fragment, new)
    "wheel.front.tyre.size": ("PDF p.35", "PDF p.36"),
    "wheel.spokes": ("PC-APN6 PDF p.35", "PC-APN6 PDF p.36 and p.38"),
    "engine.small_end_bush": ("PDF p.7", "PDF p.8"),
    "engine.main_bearings": ("PDF p.7", "PDF p.8"),
    "chassis.head.bearing_balls": ("PDF p.29", "PDF p.30"),
    "drive.chain.links": ("PDF p.37", "PDF p.40"),
}
for e in E:
    src = e["source"]
    k = e["key"]
    if k in PAGEFIX and (src.get("doc") == "PC-APN6" or k == "wheel.spokes"):
        o, n = PAGEFIX[k]
        if o in src.get("note", "") and n not in src["note"]:
            src["note"] = src["note"].replace(o, n)
            e["pageCorrected"] = TAG + ": PC-APN6 pages were image indices (0-based); now 1-based PDF pages"
    if k == "drive.sprocket.front.teeth" and src.get("doc") == "PC-APN6" and "PDF p.11" in src.get("note", ""):
        src["note"] = src["note"].replace("PDF p.11", "PDF p.12"); e["pageCorrected"] = TAG
    if k == "drive.sprocket.rear.teeth" and src.get("doc") == "PC-APN6" and "PDF p.37 " in src.get("note", ""):
        src["note"] = src["note"].replace("PDF p.37 ", "PDF p.38 "); e["pageCorrected"] = TAG
    if k == "wheel.front.tyre.size" and src.get("doc") == "PC-APN6":
        e["applies"] = ["apn_6 (late 12 V / 17 in.)"]
    if k in ("vehicle.width", "vehicle.height", "vehicle.length") and src.get("doc") == "TMS-2015" and e.get("value") in (625, 990, 1810):
        e["applies"] = ["colibri_a_on", "apn_4", "apn_4h", "apn_4k_ks", "apn_4m_ms"]
        e["note"] = "verify-apn: TMS Appendix Table 4 prints 1810 x 625 x 990 in all three APN-4-family columns"
    if k == "wheel.tyre.od" and e.get("value") == 570:
        e["appliesNote"] = ("measured figure is for the APN 4 (OM-APN4 p.11); use for the early APN 6 only by inference "
                            "(same 2 1/2-18 size, TN p.2)")
    if k == "drive.chain.links":
        src["note"] = src["note"].replace("; 1/2 x 3/16 in.", "; chain size 1/2 x 3/16 in. from OM-APN4 p.10 / 4L wiki, not PC-APN6")

# re-mark the values the verifier re-read
REREAD_KEYS = {
    "vehicle.wheelbase", "vehicle.length", "vehicle.mass_dry", "wheel.front.tyre.size", "wheel.rear.tyre.size",
    "wheel.tyre.od", "wheel.hub.tube.size", "wheel.spokes", "brake.front.drum.diameter", "brake.front.disc.diameter",
    "engine.bore", "engine.stroke", "engine.small_end_bush", "engine.main_bearings", "chassis.head.bearing_balls",
    "drive.sprocket.front.teeth", "drive.sprocket.rear.teeth", "drive.chain.links", "drive.chain.length",
    "suspension.front.travel", "suspension.rear.travel", "suspension.rear.shock.length", "lighting.headlight.diameter",
    "fuel.tank_capacity", "vehicle.width", "vehicle.height",
}
for e in E:
    if e["key"] in REREAD_KEYS and e.get("verified") is True and e.get("verifiedBy") != TAG:
        e["verification"] = e.get("verification", "") + " | verify-apn: value re-read on the cited page"
        e["verifiedBy"] = TAG
    if e["key"] == "drive.chain.length":
        e["verification"] = "derived; arithmetic re-checked by verify-apn (94 x 12.7 = 1193.8)"
        e["verifiedBy"] = TAG
    if e["key"] == "wheel.tyre.od" and e.get("value") == 560:
        e["verification"] = "estimated; arithmetic re-checked by verify-apn (431.8 + 2 x 64 = 559.8); section height not documented"
        e["verifiedBy"] = TAG
    if e.get("source", {}).get("type") == "estimated" and e.get("verifiedBy") != TAG:
        e["verification"] = ("estimated; verify-apn re-measured the PC98 cover line art: axle points (217,985)/(627,990) px "
                             "confirmed, fork line 27.8 deg from vertical, both wheels ~205-210 px (= ~600 mm at 2.87 mm/px, "
                             "~7 % too big). If scaled by the wheels instead of the wheelbase (2.70 mm/px), heights drop by ~6 % "
                             "(seat ~810 mm). Keep the tolerances.")
        e["verifiedBy"] = TAG

if not any(e["key"] == "wheel.rear.tyre.size" and e["source"].get("doc") == "PC-APN6" for e in E):
    E.append({"key": "wheel.rear.tyre.size", "component": "wheel", "value": "2 3/4-17 (044.969); tube 2 3/4-17 (044.968)",
              "unit": None,
              "source": {"type": "oem-catalogue", "doc": "PC-APN6", "url": PC6_URL,
                         "note": "PDF p.38 rows 34-35 'Zračnica 2 3/4 - 17' / 'Plašč 2 3/4 - 17'"},
              "verified": True, "verification": "verify-apn: read on PDF p.38 (image p-037); entry was missing",
              "verifiedBy": TAG, "applies": ["apn_6 (late 12 V / 17 in.)"]})
d["totals"] = {"entries": len(E),
               "verified": sum(1 for e in E if e.get("verified") is True),
               "estimated_or_derived": sum(1 for e in E if e.get("verified") is not True),
               "reReadByVerifier": sum(1 for e in E if e.get("verifiedBy") == TAG)}
save("dimensions.json", d)

# ---------------------------------------------------------------------- parts
p = load("parts.json")
cats = {c["id"]: c for c in p["catalogues"]}
c6 = cats["PC-APN6"]
for a in c6["assemblies"]:
    for r in a["parts"]:
        if r["partNo"] == "706.489":
            r["note"] = ("verify-apn: printed '706.489' on PDF p.28 (checked on the image); almost certainly a misprint for "
                         "206.489 (PC-APN6S-ALP p.33 pos 6: 206489 IZRAVNALNA PODLOŽKA 0,5)")
            r["partNoProbable"] = "206489"
        if r["partNo"].startswith("025.") and "?" in r["partNo"] and a["code"].startswith("a_apn6-g11"):
            r["partNoResolved"] = "025409"
            r["note"] = "verify-apn: middle digit faint on PDF p.28; PC-APN6S-ALP p.33 pos 10 prints 025409 VIJAK M10X35 (same position, same size)"
        if r["partNo"] == "211.697":
            r["note"] = "printed 'Kočnik' (sic) on PDF p.22; = končnik (end piece), cf. TN p.9 'snemite končnik'"

c98 = cats["PC-APN6S-ALP"]
MODELS = c98["models"]
SWING = {  # PDF p.33 (image p-032), read by verify-apn: ref, partNo, name, codes
    ("1", "226607"): "BCDE", ("1*", "219643"): "A", ("2", "219158"): "ABCDE", ("3", "226597"): "BCDE",
    ("4", "226598"): "BCDE", ("5", "044536"): "BCDE", ("6", "206489"): "ABCDE", ("7", "205833"): "ABCDE",
    ("8", "206498"): "ABCDE", ("9", "226601"): "BCD", ("9*", "219190"): "A", ("9a", "221032"): "E",
    ("10", "025409"): "ABCDE", ("11", "211597"): "ABCDE", ("12", "031078"): "ABCDE", ("13", "206069"): "ABCD",
    ("13", "226684"): "E", ("14", "205848"): "ABCDE", ("15", "025231"): "ABCDE", ("16", "031933"): "ABCDE",
    ("17", "205847"): "ABCDE", ("18", "226596"): "BCDE", ("18*", "219115"): "A", ("19", "201993"): "BCDE",
    ("20", "031922"): "BCDE", ("21", "044418"): "BCDE", ("22", "219124"): "ABCDE", ("23*", "219119"): "A",
    ("24", "226348"): "C",
}
NAMES = {"219643": ("ZADNJE VILICE-GRUNDIRANE KPL", "SWINGING ARM"), "206498": ("MATICA", "NUT"),
         "226601": ("VZMETNI BLAŽILEC", "SHOCK ABSORBER"), "219190": ("VZMETNI BLAŽILEC (Z ZUNANJO VZMETJO)", "SHOCK ABSORBER"),
         "211597": ("PODLOŽKA", "WASHER"), "205848": ("DISTANČNI OBROČ", "DISTANCE RING"), "025231": ("VIJAK M8X25", "SCREW M8X25"),
         "031933": ("PODLOŽKA 8", "WASHER 8"), "219115": ("ŠČITNIK VERIGE-GRUNDIRAN", "CHAIN COVER"),
         "044418": ("VIJAK A4,2X13", "SCREW A4,2X13"), "219119": ("ČEP", "PLUG"), "226348": ("VZMET-DODATNA", "ADDITIONAL SPRING")}
for a in c98["assemblies"]:
    if a["code"] == "a_apn6s98-p33_swingarm_shock_absorbers_stand":
        have = set()
        for r in a["parts"]:
            key = (str(r.get("ref")), r["partNo"])
            if key in SWING:
                codes = SWING[key]
                r["applicabilityCodes"] = codes
                r["applicability"] = [MODELS[x] for x in codes]
                r["applicabilitySource"] = TAG + ": read on page image PDF p.33"
                have.add(key)
        for key, codes in SWING.items():
            if key not in have and key[1] in NAMES:
                n, ne = NAMES[key[1]]
                a["parts"].append({"ref": key[0], "partNo": key[1], "partNoNorm": key[1], "name": n, "name_en": ne,
                                   "componentOf": a["code"], "source": TAG + ": row read from page image (missing in OCR)",
                                   "applicabilityCodes": codes, "applicability": [MODELS[x] for x in codes],
                                   "note": "* = 'deli, ki se ne ponaročajo' (not available as spares)" if "*" in key[0] else None})
                have.add(key)
        a["note"] = ("verify-apn: model A (226 600) keeps the APN 6 swingarm 219643, damper 219190 and chain guard 219115; "
                     "pos 13 226684 (stand, model E) is the same number the book prints for the model-E frame on p.29")
    if a["code"] == "a_apn6s98-p23_carburettor_dell_orto_sha_14_12p_7b":
        for r in a["parts"]:
            if r["partNo"] == "2195930S":
                r["note"] = "verify-apn: garbled OCR duplicate of 219593 OS PLOVCA (float pin), which is also present as an image-read row; ignore this row"
                r["duplicate"] = True

ver = p.get("verification", {})
ver["verify-apn"] = {
    "date": "2026-12-17",
    "rowsCheckedAgainstPageImages": {
        "PC-APN6": "267 rows on PDF p.8, 10, 12, 20, 22, 24, 28, 36, 38, 40, 42 (image p-007..p-041): 0 transcription errors; 3 rows annotated (706.489 misprint, 025.?09 resolved to 025409, 'Kočnik' sic)",
        "PC-APN6S-ALP": "applicability X/. columns re-read on PDF p.23 (carb 7b, 43 rows), p.29 (frame, 34 rows), p.31 (tank/seat/decals, 33 rows): 0 errors; p.33 swingarm applicability added (29 rows, 12 rows were missing from the OCR)",
        "PC-A6G-ALPINO-2010 / PC-A8-HIPHOP-2010": "spot rows 206303 Z12, 231349 Z33, 232937 Z37, 226601 L=298, 233701 A56, 233730 PHVA 14, 231388 INEL 80W, 242306LAK, 243166 D230, 241157 1.85-16, 232762 3.00/3.25-16, colour table: all match the PDF text layer",
    },
    "knownOcrNoise": "PC-APN6S-ALP rows whose 'source' is 'OCR text layer' keep OCR-garbled names (e.g. 'GLAVNA SOAN Ag' = GLAVNA ŠOBA 49); part numbers on the checked pages were correct; one garbled duplicate (2195930S) flagged.",
    "pageConvention": "pdfPages are 1-based PDF pages; the TSV files in text/ use 0-based image indices for PC-APN6 (pdfpage column) and 1-based for PC-APN6S-ALP.",
}
p["verification"] = ver
tot = p.get("totals", {})
tot["PC-APN6S-ALP"]["rows"] = sum(len(a["parts"]) for a in c98["assemblies"])
tot["all_rows"] = sum(sum(len(a["parts"]) for a in c["assemblies"]) for c in p["catalogues"])
tot["apn6s_rows_with_applicability_codes"] = sum(
    1 for a in c98["assemblies"] for r in a["parts"] if r.get("applicabilityCodes"))
save("parts.json", p)

# -------------------------------------------------------------------- colours
c = load("colours.json")
for x in c["decalsAndEmblems"]:
    if x.get("part") == "217.579" and x.get("source") == "PC-APN6 PDF p.23":
        x["source"] = "PC-APN6 PDF p.24"
        x["verifiedBy"] = TAG
for x in c["modelYearColours"]:
    if x["model"] == "apn_6" and x.get("year") == 1986:
        x["verification"] = ("verify-apn: photo re-viewed - red/orange-red frame, swingarm and fork legs; black tank with grey "
                             "TOMOS script; black seat, front mudguard and side shroud; silver engine; black silencer with chrome "
                             "end; chrome carrier, bars and rims; red rectangular tail lamp. Printed colour, not a paint code.")
        x["verifiedBy"] = TAG
c["colourCodeSystem"]["verifiedBy"] = TAG
c["colourCodeSystem"]["verification"] = "verify-apn: all 9 codes and 4 RAL values re-read in the Hip Hop 2010 PDF text layer (colour table)"
c["colourCodeSystem"]["codes"].setdefault("C51", {})["printedColour"] = "'modra' (bluish) bright chrome"
c["colourCodeSystem"]["codes"].setdefault("Z51", {})["printedColour"] = "'modra' (bluish) bright zinc"
note = "verify-apn: of the three 'APN 7' Commons files (CC0, Shabicht), Tomos_APN7.jpg is only 664x458 and looks like a copy of a sales-ad photo (the others are 960x720 and 1710x1945); the CC0 'own work' claim cannot be checked. 'APN 7' lettering on the frame is visible. Use them as evidence that the badge exists, not as licensed textures."
c["notes"] = [n for n in c["notes"] if not n.startswith("verify-apn: the three 'APN 7' Commons files")]
if note not in c["notes"]:
    c["notes"].append(note)
save("colours.json", c)
print("ok")
