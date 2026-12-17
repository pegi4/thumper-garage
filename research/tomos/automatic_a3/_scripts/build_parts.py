"""Build parts.json for the Tomos automatic_a3 family.

Inputs (all made by this task, outside raw/):
  build_tmp/parsed_catalogues.json   OCR-layer draft rows (parse_catalogues.py)
  transcriptions/*.json              rows read by eye from page images (verified)
usage: python3 -I build_parts.py <family_dir>
"""
import json
import re
import sys
from collections import OrderedDict
from pathlib import Path

F = Path(sys.argv[1])
P = json.loads((F / "build_tmp/parsed_catalogues.json").read_text())

CATS = OrderedDict([
    ("OBN-A3MS-1985", {"title": "TOMOS A3MS / A3ML rezervni deli - spare parts - pièces détachées - parti di ricambio, izdaja/edition 1985",
                       "publisher": "Tovarna motornih vozil TOMOS Koper, Yugoslavia", "pages": 45,
                       "url": "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A3MS%20A3ML.pdf",
                       "local": "raw/obnovi/A3MS_A3ML.pdf", "lang": "sl/en/fr/it", "nature": "oem-manual (factory parts catalogue, scan hosted by the obnovi.si parts shop)",
                       "models": {"A3MS": "Automatic 3 MS", "A3ML": "Automatic 3 ML"},
                       "layout": "diagram on odd page, list on the following even page; ref, part no. NNN.NNN, qty MS / qty ML, names in 4 languages; numeric index pp.43-45"}),
    ("OBN-A3SLLS", {"title": "TOMOS A3SL (227 150) / A3L (227 140) / A3S (227 130) REZERVNI DELI",
                    "publisher": "TOMOS Koper", "pages": 46,
                    "url": "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A3%20SL%20L%20S.pdf",
                    "local": "raw/obnovi/A3_SL_L_S.pdf", "lang": "sl", "nature": "oem-manual",
                    "models": {"A3SL": "227 150", "A3L": "227 140", "A3S": "227 130"},
                    "layout": "diagram + list per group (1-15, with 6a/8a/10a/11a/12a/13a/14a variant pages); Slovene names only; qty columns SL L S"}),
    ("OBN-A35SLSL", {"title": "KATALOG REZERVNIH DELOV / SPARE PARTS CATALOGUE A 35 S / A 35 L / A 35 SL",
                     "publisher": "TOMOS Koper", "pages": 19,
                     "url": "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A35S%20A35L%20A35SL.pdf",
                     "local": "raw/obnovi/A35S_A35L_A35SL.pdf", "lang": "sl/en", "nature": "oem-manual",
                     "models": {"m.1": "A 35 S - 227 760", "m.2": "A 35 L - 227 610", "m.3": "A 35 SL - 227 615"},
                     "layout": "groups A-N; part numbers printed beside each part on the exploded view (no refs, no qty); index pp.17-19 (part no., group, names)"}),
    ("OBN-SPRINT-TARGA-2001", {"title": "KATALOG REZERVNIH DELOV / SPARE PARTS CATALOGUE SPRINT, TARGA, TARGA LX (2001)",
                               "publisher": "TOMOS Koper", "pages": 47,
                               "url": "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Sprint%20Targa%20Targa.pdf",
                               "local": "raw/obnovi/Sprint_Targa_Targa.pdf", "lang": "sl/en", "nature": "oem-manual",
                               "models": {"A": "VIN-model 64 SPRINT-KICK", "B": "01 SPRINT-PEDALI", "C": "66 TARGA-KICK", "D": "63 TARGA-PEDALI", "E": "65 TARGA LX-KICK", "F": "62 TARGA LX-PEDALI"},
                               "layout": "groups 1-20 (diagram page, list page); version column (e.g. 01/00d0 = until Jan 2000); qty per model A-F; legend codes a,b variants / G primed / L painted / C chrome / M optional / N unpainted plastic / P as required / Z interchangeable"}),
    ("OBN-COLIBRI-A5", {"title": "Katalog rezervnih delov Tomos Colibri A5 (Colibri 50 km/h, Giugiaro design)",
                        "publisher": "TOMOS Koper", "pages": 19,
                        "url": "https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Colibri%20A5.pdf",
                        "local": "raw/obnovi/Colibri_A5.pdf", "lang": "sl/en", "nature": "oem-manual",
                        "layout": "groups A-N with labelled exploded views, wiring diagram p.15, index pp.16-19. No OCR layer: rows not transcribed; diagrams in fiche/colibri_a5_p*.png. A second copy (obnovi-si watermark) is tomosforum Colibri_ATM_Exploded_V.pdf."}),
    ("TF-TX50", {"title": "TOMOS TX 50 spare parts catalogue (exploded views, A35 engine)",
                 "publisher": "TOMOS Koper (copy on wiki.tomosforum.nl)", "pages": 20,
                 "url": "https://wiki.tomosforum.nl/images/5/51/TX_50_Exploded_V.pdf",
                 "local": "raw/tomosforum/TX_50_Exploded_V.pdf", "lang": "en", "nature": "oem-manual",
                 "layout": "groups A-M, labelled exploded views, index pp.18-20. No OCR layer: rows not transcribed; diagrams in fiche/tx50_tf_p*.png."}),
    ("L2S-TARGA", {"title": "Tomos Targa / Targa LX spare parts (US, c.1996-97)", "pages": 21,
                   "url": "http://www.luckymopedmanuals.com/manuals/tomos/TomosTargaSpareParts.pdf",
                   "local": "raw/lucky/TomosTargaSpareParts.pdf", "lang": "en", "nature": "oem-manual (dealer-hosted scan)",
                   "layout": "not transcribed (no OCR layer); cross-check source for OBN-SPRINT-TARGA-2001"}),
])

DIAG = {
    "OBN-A3MS-1985": lambda p: f"fiche/a3ms1985_p{int(p):02d}.png",
    "OBN-A3SLLS": lambda p: f"fiche/a3slls_p{int(p):02d}.png",
    "OBN-SPRINT-TARGA-2001": lambda p: f"fiche/sprint_targa2001_p{int(p):02d}.png",
    "OBN-A35SLSL": lambda p: f"fiche/a35slsl_p{int(p):02d}.png",
}

GROUP_TO_3D = [(r"OHIŠJE|OKROV|CRANKCASE", "engine"), (r"MOTORNA GRED|CRANKSHAFT", "engine"), (r"PREDLE|COUNTERSHAFT", "drivetrain"),
               (r"ZAGON|STARTER", "drivetrain"), (r"MAGNET", "electrical"), (r"OLJNA", "fuel"), (r"UPLINJ|CARBUR", "fuel"),
               (r"IZPU|GLUŠNIK|EXHAUST", "exhaust"), (r"OKVIR|FRAME", "frame"), (r"ZADNJE VILICE|SWING", "rear"),
               (r"PREDNJE VILICE|FRONT FORK", "front"), (r"KRMILO|HANDLEBAR", "controls"), (r"PREDNJE KOLO|FRONT WHEEL", "wheels"),
               (r"ZADNJE KOLO|REAR WHEEL", "wheels"), (r"NOSILNA|PIPE CARRIER", "controls"), (r"ELEKTR", "electrical"),
               (r"ORODJE|TOOLS", "hardware"), (r"NALEPKE|DECAL", "bodywork"), (r"ŠČITNIKI|SHIELDS", "bodywork")]


def grp3d(t):
    for rx, g in GROUP_TO_3D:
        if re.search(rx, t or "", re.I):
            return g
    return None


def finish(name):
    n = (name or "").lower()
    if "kromir" in n or "chrom" in n:
        return "chrome"
    if "grundir" in n or "grund." in n or "primary coated" in n:
        return "primer (supplied primed for repaint)"
    if "lakir" in n or "painted" in n:
        return "painted (body colour)"
    return None


assemblies = OrderedDict()


def asm(cat, group, title_sl, title_en, diagram, pdfpages):
    key = f"{cat}|{group}"
    if key not in assemblies:
        slug = re.sub(r"[^a-z0-9]+", "_", (title_en or title_sl or "").lower()).strip("_")[:40]
        assemblies[key] = {"id": f"a_{cat.lower().replace('-', '_')}_{str(group).lower()}_{slug}", "catalogue": cat,
                           "ficheCode": str(group), "titleSl": title_sl, "title": title_en, "group3d": grp3d((title_sl or "") + " " + (title_en or "")),
                           "diagrams": [], "pdfPages": [], "parts": []}
    a = assemblies[key]
    for d in diagram if isinstance(diagram, list) else [diagram]:
        if d and d not in a["diagrams"]:
            a["diagrams"].append(d)
    for p in pdfpages:
        if p not in a["pdfPages"]:
            a["pdfPages"].append(p)
    return a


# ---------- 1. A3MS/A3ML: verified transcriptions first
verified_keys = set()
A3MS_GROUPS = {}
for r in P["a3ms"]:
    A3MS_GROUPS[r["group"]] = (r["groupSl"], r["groupEn"])
A3MS_DIAGPAGE = {}
for r in P["a3ms"]:
    A3MS_DIAGPAGE.setdefault(r["group"], set()).add((r["pdfPage"], r["diagramPage"]))

for tf in sorted((F / "transcriptions").glob("a3ms_*.json")):
    T = json.loads(tf.read_text())
    groups = str(T["group"]).split(",")
    for row in T["rows"]:
        ref, pn, qms, qml, nsl, nen = row[:6]
        page = row[6] if len(row) > 6 else T["pdfPage"]
        group = row[7] if len(row) > 7 else groups[0]
        pg = int(page)
        dp = pg - 1
        sl, en = A3MS_GROUPS.get(group, (None, None))
        a = asm("OBN-A3MS-1985", group, sl, en, DIAG["OBN-A3MS-1985"](dp), [pg, dp])
        verified_keys.add((group, pn))
        a["parts"].append({"ref": ref, "partNo": pn, "oemNameSl": nsl, "oemName": nen,
                           "qty": {"A3MS": qms, "A3ML": qml}, "finish": finish(nsl + " " + nen),
                           "applicability": [m for m, q in (("A3MS", qms), ("A3ML", qml)) if q],
                           "src": {"doc": "OBN-A3MS-1985", "pdfPage": pg, "diagram": DIAG["OBN-A3MS-1985"](dp)},
                           "verified": True, "verification": T["method"]})

# ---------- 2. A3MS/A3ML remaining groups from the OCR layer
for r in P["a3ms"]:
    if r["group"] in {"6", "7", "8", "9", "10", "11", "12", "13", "14"}:
        continue  # fully transcribed by eye
    a = asm("OBN-A3MS-1985", r["group"], r["groupSl"], r["groupEn"], DIAG["OBN-A3MS-1985"](r["diagramPage"]), [r["pdfPage"], r["diagramPage"]])
    q = r["qty"]
    a["parts"].append({"ref": r["ref"], "refRaw": r["refRaw"], "partNo": r["partNo"], "oemNameRaw": r["nameSl"],
                       "qty": q, "qtyFlag": r["qtyFlag"],
                       "applicability": [m for m in ("A3MS", "A3ML") if q.get(m)] or None,
                       "src": {"doc": "OBN-A3MS-1985", "pdfPage": r["pdfPage"], "diagram": DIAG["OBN-A3MS-1985"](r["diagramPage"])},
                       "verified": False,
                       "verification": ("part no. also found in the catalogue's own numeric index (pp.43-45)" if r["inCatalogueIndex"] else "part no. NOT found in the index: OCR error possible")
                       + ("; OCR characters substituted in part no." if r["partNoOcrFixed"] else "")
                       + "; names are the raw OCR of the 4-language columns (sl en fr it run together)",
                       "ocrConfidence": "high" if r["inCatalogueIndex"] and not r["partNoOcrFixed"] else "medium" if r["inCatalogueIndex"] else "low",
                       "ocrLine": r["ocrLine"]})

# ---------- 3. A3 S/L/SL and Sprint/Targa from the OCR layer (unverified)
for key, cat in (("a3s", "OBN-A3SLLS"), ("sprintTarga", "OBN-SPRINT-TARGA-2001")):
    for r in P[key]:
        a = asm(cat, r["group"], r["groupSl"], r["groupEn"], DIAG[cat](r["diagramPage"]), [r["pdfPage"], r["diagramPage"]])
        a["parts"].append({"ref": r["ref"], "refRaw": r["refRaw"], "variant": r.get("variant"), "partNo": r["partNo"],
                           "oemNameSl": r["nameSl"], "oemName": r["nameEn"], "qtyRaw": r["qtyRaw"],
                           "qtyColumns": r["models"], "finish": finish((r["nameSl"] or "") + " " + (r["nameEn"] or "")),
                           "src": {"doc": cat, "pdfPage": r["pdfPage"], "diagram": DIAG[cat](r["diagramPage"])},
                           "verified": False,
                           "verification": "OCR layer only; qty columns not reliably aligned (qtyRaw kept as printed by OCR)"
                           + ("; OCR characters substituted in part no." if r["partNoOcrFixed"] else ""),
                           "ocrConfidence": "medium" if not r["partNoOcrFixed"] else "low", "ocrLine": r["ocrLine"]})

# ---------- 4. A35 S/L/SL: verified label transcriptions + OCR labels for other pages
a35_ver_pages = set()
for tf in sorted((F / "transcriptions").glob("a35_*.json")):
    T = json.loads(tf.read_text())
    a35_ver_pages.add(int(T["pdfPage"]))
    a = asm("OBN-A35SLSL", T["group"], T["groupSl"], T["groupEn"], T["diagram"], [T["pdfPage"]])
    for lab in T.get("labels", []) + T.get("decals", []):
        pn, tag, note = lab
        a["parts"].append({"ref": None, "partNo": pn, "oemName": None, "note": note, "modelTag": tag,
                           "applicability": None if tag in (None, "assembly", "in assembly") else tag,
                           "src": {"doc": "OBN-A35SLSL", "pdfPage": T["pdfPage"], "diagram": T["diagram"]},
                           "verified": True, "verification": T["method"]})
A35_TITLES = {3: ("A", "OKROV MOTORJA, VALJ, BAT", "CRANKCASE, CYLINDER, PISTON"), 4: ("B", "MOTORNA GRED, SKLOPKA", "CRANKSHAFT, CLUTCH"),
              5: ("C", "PREDLEŽNA GRED, GONILNA GRED", "COUNTERSHAFT, MAINSHAFT"), 6: ("D", "ZAGONSKI MEHANIZEM", "STARTER ASSEMBLY"),
              7: ("E", "VŽIGALNIK", "MAGNETO"), 8: ("F", "UPLINJAČ, DUŠILEC SESALNIH ŠUMOV", "CARBURETOR, INTAKE SILENCER"),
              11: ("I", "ZADNJE VILICE, VZMETNI BLAŽILEC", "SWING ARM, REAR SHOCK"), 12: ("J", "PREDNJE VILICE, PREDNJI BLATNIK", "FRONT FORKS"),
              13: ("K", "KRMILO, ROČAJI, BOVDENI, MERILNIK HITROSTI", "HANDLEBAR, CONTROLS, CABLES, SPEEDOMETER"), 14: ("L", "PREDNJE KOLO", "FRONT WHEEL"),
              15: ("M", "ZADNJE KOLO", "REAR WHEEL"), 16: ("N", "ELEKTRIČNA OPREMA", "ELECTRICAL PARTS")}
for r in P["a35labels"]:
    pg = r["pdfPage"]
    if pg in a35_ver_pages or pg not in A35_TITLES:
        continue
    g, sl, en = A35_TITLES[pg]
    a = asm("OBN-A35SLSL", g, sl, en, DIAG["OBN-A35SLSL"](pg), [pg])
    a["parts"].append({"ref": None, "partNo": r["partNo"], "oemName": None, "labelSl": r["labelSl"],
                       "src": {"doc": "OBN-A35SLSL", "pdfPage": pg, "diagram": DIAG["OBN-A35SLSL"](pg)},
                       "verified": False, "verification": "OCR of the part-number labels on the drawing; group titles from the page header read by eye",
                       "ocrConfidence": "low" if r["partNoOcrFixed"] else "medium"})

# ---------- carry-over map: part numbers shared between catalogues (shows which A3 parts live on in A35/Targa)
pn_cats = {}
for a in assemblies.values():
    for p in a["parts"]:
        k = re.sub(r"\D", "", p["partNo"])
        pn_cats.setdefault(k, set()).add(a["catalogue"])
shared = {k: sorted(v) for k, v in pn_cats.items() if len(v) > 1}

rows = sum(len(a["parts"]) for a in assemblies.values())
out = {
    "family": "automatic_a3",
    "bike": "Tomos Automatic A3 / A35 / Colibri - 2-speed automatic mopeds (1968-2006)",
    "generatedBy": "_scripts/build_parts.py (inputs: build_tmp/parsed_catalogues.json from _scripts/parse_catalogues.py; transcriptions/*.json)",
    "compiled": "2026-12-17",
    "catalogueSources": CATS,
    "partNumberConventions": {
        "format": "Tomos factory code: 6 digits, printed NNN.NNN in the 1985 A3MS/A3ML book and NNN NNN / NNNNNN in later books. Same physical part keeps its code across models (e.g. footboards 209.207/209.208 on A3MS 1985 and A35 1990s).",
        "standardParts": "0xx.xxx codes are standard hardware (025-027 screws, 030-031 nuts/washers, 032 circlips, 035 bearings, 036 seals, 044 bought-in items such as tyres 044.924, tubes 044.925, spark plug 044.511, bulbs).",
        "finishPairs": "Painted parts are listed twice: 'lakiran' (painted, body colour) and 'grundiran' (primed, for repaint) - e.g. frame 219.006 / 219.007. 'kromiran' = chrome (A3ML mudguards). The colour is NOT encoded in the 1985 code; it is ordered by name.",
        "colourSuffix2001": "From 2001 (Sprint/Targa catalogue p.2): new 9-character codes 241000-242999 for painted parts; suffix 'lak' = painted (state colour), 'gru' = primed, 'x91' = black heat-resistant paint, 'c51' = bright chrome.",
        "versionCodes2001": "Sprint/Targa 2001 'VERZIJA' column: '01/00d0' = fitted until January 2000; '11/01od' = fitted from November 2001.",
        "legend2001": {"a,b": "variants (original parts)", "1,2": "different parts with the same diagram number", "G": "primed", "L": "painted", "C": "chrome", "M": "optional fitting", "N": "unpainted (plastic)", "P": "as required (shims)", "Z": "interchangeable"},
    },
    "assemblies": list(assemblies.values()),
    "sharedPartNumbers": {"count": len(shared), "note": "part numbers that occur in more than one catalogue of this family (digits only)", "map": shared},
    "totals": {"assemblies": len(assemblies), "partRows": rows,
               "verifiedRows": sum(1 for a in assemblies.values() for p in a["parts"] if p.get("verified")),
               "uniquePartNumbers": len(pn_cats),
               "byCatalogue": {c: sum(len(a["parts"]) for a in assemblies.values() if a["catalogue"] == c) for c in CATS}},
}
(F / "parts.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(json.dumps(out["totals"], indent=1))
