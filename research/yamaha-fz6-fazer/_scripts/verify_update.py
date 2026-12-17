#!/usr/bin/env python3
"""verify-yamaha-fz6-fazer: apply the adversarial-verification marks and corrections.

Idempotent. Run:  python3 -I _scripts/verify_update.py <bike_dir>
Reads/writes only the four JSON files in <bike_dir>. Never opens raw/ downloads.
"""
import json, os, sys

B = sys.argv[1]
DATE = "2026-12-17"
VTAG = "verify-yamaha-fz6-fazer " + DATE


def load(n):
    with open(os.path.join(B, n), encoding="utf-8") as f:
        return json.load(f)


def save(n, d):
    with open(os.path.join(B, n), "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
        f.write("\n")


# ---------------------------------------------------------------- dimensions
dim = load("dimensions.json")
E = dim["entries"]
byk = {e["key"]: e for e in E}

# 1. Mislabelled key: 0.467 L is the fork-oil QUANTITY, the LEVEL is 134 mm (SM 2-12).
if "chassis.fork.oil_level" in byk and byk["chassis.fork.oil_level"].get("unit") == "L":
    e = byk.pop("chassis.fork.oil_level")
    e["key"] = "chassis.fork.oil_quantity"
    e["notes"] = "per fork leg. Was filed as chassis.fork.oil_level (wrong key) before verification."
    e["verification"] = "visual (%s): page image pages/SM-5VX-28197-10_p-039.png, row 'Quantity (each front fork leg) 0.467 L'" % VTAG
    byk[e["key"]] = e
if "chassis.fork.oil_level" not in byk:
    i = [x["key"] for x in E].index("chassis.fork.oil_quantity") + 1
    new = {
        "key": "chassis.fork.oil_level", "component": "front fork", "value": 134, "unit": "mm",
        "tag": "oem-manual",
        "source": {"type": "oem-manual", "doc": "Yamaha FZ6-SS/FZ6-SSC Service Manual LIT-11616-17-50 (5VX-28197-10)",
                   "docId": "SM04", "page": "2-12", "pdf_page": 39,
                   "url": "https://www.fazer-hispania.com/manuales/5vx-28197-10.zip",
                   "quote": "Level (from the top of the inner tube, with the inner tube fully compressed, and without the fork spring) 134 mm (5.28 in)"},
        "verified": True,
        "verification": "visual (%s): page image pages/SM-5VX-28197-10_p-039.png" % VTAG}
    E.insert(i, new)
    byk["chassis.fork.oil_level"] = new

# 2. Text-layer entries re-read by the verifier
recheck = {
    "vehicle.mass_dry": "re-read (%s) in text/brochure_2004_fz6_fazer_english.txt 'Dry weight 187 kg'; press PR03/PR03a give 186 kg (conflict kept)" % VTAG,
    "vehicle.weight_distribution_front": "re-read (%s) in the saved HTML: PR03 'optimized front-rear weight distribution (front 51%%)' and PR03a '51%% share of the weight distribution (49%% on existing Fazer)'" % VTAG,
}
for k, v in recheck.items():
    if k in byk:
        byk[k]["verified"] = True
        byk[k]["verification"] = v

# 3. Photo-derived entries were typed source.type = owner-measured: they are photo-scaled estimates.
PHOTO_CAVEAT = ("Reference photo is a US 2008 FZ6. Like the EU 2007 5VXL it very likely carries the 2007 underpinnings "
                "(frame 4S8-21110-xx, header 4S8-14610-00 with O2 sensor, catalyst 4S8-14740-00) and a dark-grey frame / black engine "
                "finish; 2005 5VX6 press photos show a silver frame and silver engine. Use the photo for geometry only, never for finishes "
                "or exhaust-header routing. (%s)" % VTAG)
for e in E:
    s = e.get("source")
    if isinstance(s, dict) and s.get("type") == "owner-measured":
        s["type"] = "estimated"
        e["tag"] = "estimated"
        if isinstance(e.get("value"), dict) or "photo" in str(e.get("verification", "")):
            if PHOTO_CAVEAT not in e.get("notes", ""):
                e["notes"] = (e.get("notes", "") + " " + PHOTO_CAVEAT).strip()

# 4. New entries filling gaps (brake-disc bolt counts; battery position)
def add(entry, after):
    if entry["key"] in byk:
        return
    keys = [x["key"] for x in E]
    E.insert(keys.index(after) + 1 if after in keys else len(E), entry)
    byk[entry["key"]] = entry

add({"key": "brake.front.disc.bolts", "component": "front brake disc", "value": 5, "unit": "bolts per disc",
     "tag": "oem-manual",
     "source": {"type": "dealer-fiche", "doc": "Yamaha parts catalogue 1D5VX-352S1 (5VX6) FIG 30 + CMSNL 5VX6 block 0032",
                "docId": "PC05", "quote": "1 5VX-2581T-00 DISCO DE FRENO 2 / 2 90109-064G6 PERNO 10",
                "crossCheck": "SM04 2-21 (pdf 48): 'Front brake disc and front wheel M6 18 Nm'"},
     "notes": "10 bolts for 2 discs = 5 per disc, M6. PCD and disc ID still unknown.",
     "verified": True, "verification": "%s: PDF text line + CMSNL partReferences re-read" % VTAG}, "brake.front.disc.thk")
add({"key": "brake.rear.disc.bolts", "component": "rear brake disc", "value": 5, "unit": "bolts",
     "tag": "oem-manual",
     "source": {"type": "dealer-fiche", "doc": "CMSNL 5VX6 block 0034 REAR BRAKE CALIPER (= PDF FIG 32)",
                "docId": "CMSNL:5VX6", "quote": "01 5VX-2582W-00 DISC, REAR BRAKE 2 qty 1 / 02 90109-08045 BOLT qty 5",
                "crossCheck": "SM04 2-21: 'Rear brake disc and rear wheel M8 30 Nm'"},
     "notes": "5 x M8. PCD and disc ID unknown.",
     "verified": True, "verification": "%s: parts.json rows + SM torque table" % VTAG}, "brake.rear.disc.thk")
add({"key": "layout.battery_position", "component": "electrical", "value": "under the fuel tank, just behind the head pipe", "unit": None,
     "tag": "oem-brochure",
     "source": {"type": "oem-brochure", "doc": "Yamaha Motor Co. news release 21 Aug 2003 (PR03a)", "docId": "PR03a",
                "url": "https://global.yamaha-motor.com/news/2003/0821/fz6.html",
                "quote": "the movement of the battery farther forward (under the fuel tank, short of the head pipe) has made it possible to give the front wheel a 51% share"},
     "verified": True, "verification": "%s: read in raw/yamaha-global-press/2003_0821_fz6.html" % VTAG}, "vehicle.weight_distribution_front")

ent = dim["entries"]
dim["totals"] = dim.get("totals", {})
dim["verification"]["entries"] = len(ent)
dim["verification"]["verifiedTrue"] = sum(1 for e in ent if e.get("verified") is True)
dim["verification"]["verifiedFalse"] = sum(1 for e in ent if e.get("verified") is False)
dim["verification"]["estimated"] = sum(1 for e in ent if e.get("tag") == "estimated")
dim["verification"]["adversarialPass"] = {
    "date": DATE, "doc": "VERIFICATION.md",
    "corrections": ["chassis.fork.oil_level (0.467 L) renamed chassis.fork.oil_quantity; new chassis.fork.oil_level = 134 mm",
                    "photo-scaled entries: source.type owner-measured -> estimated, 2008-US-photo caveat added"],
    "added": ["brake.front.disc.bolts", "brake.rear.disc.bolts", "layout.battery_position"]}
save("dimensions.json", dim)

# ---------------------------------------------------------------- service-data
sd = load("service-data.json")
S = sd["sections"]
if "RJ07" in sd["bike"] and "unverified" not in sd["bike"]:
    sd["bike"] = sd["bike"].replace("RJ07;", "RJ07 [frame-type prefix not found in any downloaded Yamaha document; only a Commons file name - unverified];")

n_marked = 0
for sec, rows in S.items():
    for r in rows:
        s = r.get("source") or {}
        doc, pp = s.get("doc"), s.get("pdfPage")
        # fill missing printed page numbers for SM04 chapter 2 (2-1 = pdf 28)
        if doc == "SM04" and s.get("page") is None and isinstance(pp, int) and 28 <= pp <= 60:
            s["page"] = "2-%d" % (pp - 27)
        note = None
        if doc == "SM04" and pp in (45, 48):
            note = "visual (%s): every row on this page compared with pages/SM-5VX-28197-10_p-0%d.png" % (VTAG, pp)
        elif doc == "SM05" and pp in (7, 8):
            note = ("visual (%s): pages/SM-5VX-28197-11_p-00%d.png. NB SM05 is the US 2005 supplement (5VX8/5VX9); "
                    "the EU 5VX6 shares the bolt-type con-rod change (parts.json: 5VX-11650-00 rod + 5VX-11654-00 bolt in 2005 vs 5SL rod + nut in 2004)" % (VTAG, pp))
        elif doc == "SM06A" and pp == 10:
            note = "visual (%s): pages/SM-5VX-28197-S3_p-010.png" % VTAG
        elif doc == "SM04N" and pp == 9:
            note = "visual (%s): pages/SM-1B31-AS1_p-009.png" % VTAG
        elif doc == "OM04" and pp in (82, 83):
            note = ("text layer of OM04 re-read (%s); identical values read on the 2005 owner's manual page images "
                    "pages/OM-5VX-28199-S2_p-082/083.png (target year)" % VTAG)
        elif doc in ("BRO04", "PR03") and sec == "brochure_and_press":
            note = "re-read (%s) in text/brochure_2004_fz6_fazer_english.txt and the saved press HTML" % VTAG
        elif doc == "SM04" and pp in (29, 31, 36, 89) and sec == "engine_sound_derived":
            note = "arithmetic and inputs re-checked (%s) on page images p-029/031/036/089" % VTAG
        if note and r.get("verified") is not True:
            r["verified"] = True
            r["verification"] = note
            n_marked += 1
        if doc == "OM06" and "red zone" in r.get("item", "").lower() and "OM05" not in r.get("notes", ""):
            r["notes"] = (r.get("notes", "") + " Same wording in OM04 ('a partir de 14000 r/min'), OM05 (target year) and OM07 (%s)." % VTAG).strip()
            r["verified"] = True
            r["verification"] = "text layers of OM04/OM05/OM06/OM07 re-read (%s)" % VTAG
        if r.get("item") == "Cylinder head" and r.get("thread") == "M10" and "1st 19 / 2nd 50 " in str(r.get("standard")):
            r["standard"] = "1st 19 Nm, 2nd 50 Nm (1.9 / 5.0 m·kg; 14 / 36 ft·lb)"
sd["verification"]["counts"] = {
    "True": sum(1 for rows in S.values() for r in rows if r.get("verified") is True),
    "None": sum(1 for rows in S.values() for r in rows if r.get("verified") is None),
    "False": sum(1 for rows in S.values() for r in rows if r.get("verified") is False)}
sd["verification"]["adversarialPass"] = {"date": DATE, "doc": "VERIFICATION.md",
                                         "note": "rows newly marked verified this pass are listed by page in VERIFICATION.md section 2"}
save("service-data.json", sd)

# ---------------------------------------------------------------- parts
pj = load("parts.json")
if "RJ07 frame family" in pj["bike"] and "unverified" not in pj["bike"]:
    pj["bike"] = pj["bike"].replace("RJ07 frame family", "RJ07 frame family [unverified: not in any downloaded Yamaha document]")
fixed_colour = 0
for a in pj["assemblies"]:
    for p in a["parts"]:
        pn = p["partNo"]
        c = p.get("colour")
        if c and len(pn.split("-")) == 3 and not c.startswith("fitted to"):
            # no colour suffix: the remark only says which bike colour it is fitted to
            p["colourRemarkOriginal"] = c
            p["colour"] = "fitted to %s bikes; part has no colour suffix, its own finish is not stated in the catalogue" % c
            fixed_colour += 1
        if pn == "5VX-2581T-00" and "brake DISC" not in p.get("notes", ""):
            p["notes"] = (p.get("notes", "") + "; VERIFIER: this is the front brake DISC (298 x 5 mm), not a caliper: PDF 1D5VX-352S1 FIG 30 ref 1 "
                          "'DISCO DE FRENO' qty 2, held by ref 2 90109-064G6 x10 (5 M6 bolts per disc). CMSNL name 'DISC BRAKE ASSY' is ambiguous").strip("; ")
        if pn == "4BP-24780-00" and "translation" not in p.get("notes", ""):
            p["notes"] += "; ES name in the Yamaha Spanish book is a translation error of the source itself (seat lock, not an air screw)"
        if pn == "5VX-13971-00" and "translation" not in p.get("notes", ""):
            p["notes"] += "; ES name in the Yamaha Spanish book is a translation error of the source itself"
pj["verification"]["adversarialPass"] = {
    "date": DATE, "doc": "VERIFICATION.md",
    "sample": "22 rows (12 random, seed 20261217, + 10 key parts) re-checked against the raw CMSNL partReferences (partCode, quantity, reference) "
              "and the PDF 1D5VX-352S1 text: 22/22 match on part number, ref and qty",
    "corrections": ["%d rows: 'colour' on non-suffixed variant parts reworded from a body-paint claim to 'fitted to <colour> bikes' "
                    "(original kept in colourRemarkOriginal)" % fixed_colour,
                    "5VX-2581T-00 annotated as front brake disc (not caliper)"],
    "yearMixups": "MODELING-SHEET named frame 5VX-21110-08 for 2005; that is the 2006 5VXB frame. parts.json already had the correct 2005 row 5VX-21110-00 (sup. -09)."}
save("parts.json", pj)

# ---------------------------------------------------------------- colours
cj = load("colours.json")
for c in cj["colourCodes"]:
    if c["abbrev"] == "DNBME" and c.get("verified") is None:
        c["verification"] = ("official name/code only from the club sheet (secondary) and CMSNL 5VX1 remarks; no 2004 5VX1 Yamaha PDF obtained. "
                             "Marketing name 'Blue Stone' also printed in brochure 3MC-IMB07001-04E (%s)" % VTAG)
for pc in cj["partColours2005_5VX6"]:
    if pc["part"].startswith("frame / rear arm") and "2008" not in pc["suffixes"]:
        pc["suffixes"] += ("; verifier: 2005 press photos (azul_2005, negro_2005) show silver frame, swing-arm and engine; the US 2008 Commons "
                           "reference photo has a dark-grey frame and black engine covers (later finish) - do not sample finishes from it")
    if pc["part"].startswith("upper cowl body") or pc["part"].startswith("front fender") or pc["part"].startswith("side covers"):
        if "shared" not in pc["kind"]:
            pc["kind"] += ("; the -10 part is shared by the black (DNMB) and silver (BS4) bikes and by FZ6-N in several colours, so it cannot be "
                           "body-colour painted to match both: treat its finish as unknown/neutral until a photo settles it")
cj["verification"]["adversarialPass"] = {"date": DATE, "doc": "VERIFICATION.md",
                                         "checked": "5VX6 colour table and code list on page images PC-1D5VX-352S1_p-005/006; 5VXB, 4P51, 5VXL, 4P53, 5VX8, 1B31, 1B39 tables in text layers; "
                                                    "club sheet names for all 13 codes; 2005 wheel rule on PDF lines (SL PARA DPBML / LGB PARA DNMB,BS4)"}
save("colours.json", cj)
print("dimensions", len(ent), "service-data marked", n_marked, "parts colour fixed", fixed_colour)
