"""Build research/tomos/colibri_puch/parts.json.

Inputs (read only, never executed):
  data/cat1961_en.txt                     hand transcription of the 1961 EN catalogue (page images)
  text/obnovi_t12_t12n_1972.paged.txt      pdftotext -layout of the obnovi.si T12/T12-N 1972 PDF (uploader OCR layer)
  data/t12_1972_verified.txt               optional hand-verified rows (overrides OCR rows per page)

Usage: python3 -I _scripts/build_parts.py <family_dir>
"""
import json, os, re, sys

FAM = sys.argv[1]
DATE = "2026-12-17"

# ---------------------------------------------------------------- groups
GROUP_KW = [
    ("FRAME", "frame"), ("MUD GUARD", "bodywork"), ("SADDLE", "bodywork"), ("FUEL TANK", "fuel"),
    ("PIVOTED FORK", "rear"), ("SHOCK", "rear"), ("FRONT FORK", "front"), ("HANDLEBAR", "controls"),
    ("EXHAUST", "exhaust"), ("CARBURETTOR", "fuel"), ("WHEEL", "wheels"), ("CYLINDER", "engine"),
    ("ENGINE", "engine"), ("HEADLAMP", "electrical"), ("LUGGAGE", "bodywork"),
]

def group_of(title):
    t = title.upper()
    for k, g in GROUP_KW:
        if k in t:
            return g
    return "hardware"

def slug(s):
    s = re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_")
    return s[:40]

# ---------------------------------------------------------------- 1961 EN
FICHE61 = "fiche/colibri_03_12_T03_T12_1961_en"
fiche61 = sorted(os.listdir(os.path.join(FAM, FICHE61)))

def fiche_for(fig_pages):
    out = []
    for fp in fig_pages:
        for f in fiche61:
            if f.endswith("_viewerp%03d.jpg" % fp):
                out.append(FICHE61 + "/" + f)
    return out

MODELS61 = ["colibri_03", "colibri_12", "colibri_t03", "colibri_t12"]
MEMBER61 = {"colibri_03": "colibri_01_04", "colibri_12": "colibri_11_12",
            "colibri_t03": "colibri_t03", "colibri_t12": "colibri_t12"}

def parse_qty(s):
    s = s.strip()
    if s in ("", "-"):
        return None, False
    unc = "?" in s
    s2 = s.replace("?", "")
    try:
        return int(s2), unc
    except ValueError:
        return s2, True

assemblies = []
cur = None
notes = []
with open(os.path.join(FAM, "data/cat1961_en.txt"), encoding="utf-8") as fh:
    for line in fh:
        line = line.rstrip("\n")
        if not line or line.startswith("# "):
            continue
        if line.startswith("@section"):
            _, code, title, lp, fp = line.split("|")
            lps = [int(x) for x in lp.split(",")]
            fps = [int(x) for x in fp.split(",")]
            cur = {
                "id": "a_cat61_%s_%s" % (code.lower(), slug(title)),
                "catalogue": "TOMOS-CAT-1961-EN",
                "ficheCode": code,
                "title_en": title,
                "group": group_of(title),
                "listViewerPages": lps,
                "printedPages": ["1 MP - %d" % (p - 3) for p in lps],
                "diagrams": fiche_for(fps),
                "models": [],
                "notes": [],
                "items": [],
            }
            assemblies.append(cur)
            continue
        if line.startswith("#note"):
            cur["notes"].append(line.split(":", 1)[1].strip())
            continue
        f = line.split("|")
        if len(f) != 9:
            raise SystemExit("bad row: " + line)
        ref, pn, mark, desc, q03, q12, qt03, qt12, std = f
        qty, flags = {}, []
        for m, q in zip(MODELS61, (q03, q12, qt03, qt12)):
            v, unc = parse_qty(q)
            if v is not None:
                qty[m] = v
            if unc:
                flags.append("qtyUncertain:" + m)
        if "?" in pn or "?" in desc:
            flags.append("textUncertain")
        item = {
            "id": "%s__r%s_%s" % (cur["id"], re.sub(r"[^0-9a-z]", "", ref.lower()) or "x", pn.replace(".", "")),
            "ref": ref,
            "partNo": pn,
            "mark": mark or None,
            "oemName": desc,
            "qty": qty,
            "applicability": sorted({MEMBER61[m] for m in qty}),
            "isStandardPart": std == "N",
            "src": {"doc": "TOMOS-CAT-1961-EN", "viewerPage": cur["listViewerPages"],
                    "printedPage": cur["printedPages"]},
            "tag": "oem-manual",
            "transcription": "hand-read from page image",
            "verified": not flags,
            "flags": flags,
        }
        cur["items"].append(item)

for a in assemblies:
    ms = set()
    for it in a["items"]:
        ms.update(it["qty"].keys())
    a["models"] = [m for m in MODELS61 if m in ms]

# spoke conflict flag
for a in assemblies:
    for it in a["items"]:
        if it["partNo"] == "201.047":
            it["flags"].append("conflict: 201.047 printed '2,5x198' in front-wheel list and '2,5x189' in rear-wheel list; owner's manual 1965 p.13 gives spokes 2,5 x 190 mm")
            it["verified"] = False

pn61 = {it["partNo"] for a in assemblies for it in a["items"]}

# ---------------------------------------------------------------- 1972 T12 / T12-N (OCR)
GRP72 = {}
for f in sorted(os.listdir(os.path.join(FAM, "fiche/t12_t12n_1972_obnovi"))):
    m = re.match(r"grp(\d\d)_(.+)_pdfp(\d{3})\.jpg", f)
    GRP72.setdefault(int(m.group(1)), {"name": m.group(2), "figs": []})["figs"].append(int(m.group(3)))
TITLES72 = {
    1: ("Ohišje motorja", "Crankcase", "engine"), 2: ("Puhalo", "Blower (fan)", "engine"),
    3: ("Valj, motorna gred", "Cylinder, crankshaft", "engine"), 4: ("Sklopka", "Clutch", "drivetrain"),
    5: ("Menjalnik", "Gearbox", "drivetrain"), 6: ("Naprava za zaganjanje", "Starting device", "drivetrain"),
    7: ("Mehanizem za pretikanje", "Gear-shift mechanism", "drivetrain"),
    8: ("Magnetni vžigalnik", "Flywheel magneto", "electrical"), 9: ("Uplinjač", "Carburettor", "fuel"),
    10: ("Sesalni in izpušni glušnik", "Intake and exhaust silencer", "exhaust"),
    11: ("Rezervoar, sedež", "Fuel tank, seat", "bodywork"),
    12: ("Okvir, blatnik, orodjarna", "Frame, mudguard, tool box", "frame"),
    13: ("Nihalne vilice, stojalo", "Swinging arm, stand", "rear"), 14: ("Blažilec", "Shock absorber", "rear"),
    15: ("Prednje vilice", "Front fork, headlamp shell", "front"), 16: ("Krmilo", "Handlebar, grips", "controls"),
    17: ("Bovdeni", "Cables", "controls"), 18: ("Prednje kolo", "Front wheel", "wheels"),
    19: ("Zadnje kolo", "Rear wheel", "wheels"), 20: ("Ščitnik", "Leg shield", "bodywork"),
    21: ("Luči, stikalo, hupa", "Lights, switch, horn", "electrical"), 22: ("Orodje", "Tools", "hardware"),
}
page2grp = {}
allfigs = sorted((p, g) for g, d in GRP72.items() for p in d["figs"])
for p in range(8, 98):
    g = None
    for fp, gg in allfigs:
        if fp <= p:
            g = gg
    page2grp[p] = g

PN_RE = re.compile(r"(?<![\w.])([0-9OoMmWwnlItSB\"r]{2,3}[.,:\"][0-9OoMmWwnlItSBrAa]{2,3})(\s?[□n])?(?![\w.])|(?<![\w.])(\d{6})(?![\w.])")
CMAP = {"O": "0", "o": "0", "l": "1", "I": "1", "t": "1", "S": "5", "B": "8"}

def fix_pn(raw):
    r = raw.strip()
    if re.fullmatch(r"\d{6}", r):
        r = r[:3] + "." + r[3:]
    r = re.sub(r"[,:\"]", ".", r)
    fixed = "".join(CMAP.get(c, c) for c in r)
    if re.fullmatch(r"\d{3}\.\d{3}", fixed):
        return fixed, ("ocr-clean" if fixed == raw.strip() else "ocr-fixed")
    return None, "ocr-unresolved"

QTOK = {"1": 1, "I": 1, "l": 1, "t": 1, "2": 2, "4": 4, "3": 3, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9,
        "L2": 12, "t2": 12, "12": 12, "10": 10, "11": 11, "l1": 11, "t4": 14, "14": 14, "16": 16, "36": 36}

verified_pages = {}
cols_split = {}
vpath = os.path.join(FAM, "data/t12_1972_verified.txt")
if os.path.exists(vpath):
    with open(vpath, encoding="utf-8") as fh:
        page = None
        for line in fh:
            line = line.rstrip("\n")
            if not line or line.startswith("# "):
                continue
            if line.startswith("@page"):
                page = int(line.split("|")[1])
                verified_pages[page] = []
                cols_split[page] = False
                continue
            if line.startswith("#note"):
                txt = line.split(":", 1)[1].strip()
                if "columns T12 | T12N" in txt:
                    cols_split[page] = True
                verified_pages[page].append({"note": txt})
                continue
            ref, pn, name_sl, std, q12, q12n = line.split("|")
            verified_pages[page].append({"ref": ref, "partNo": pn, "name_sl": name_sl, "std": std == "N",
                                         "q12": q12, "q12n": q12n})

pages = {}
with open(os.path.join(FAM, "text/obnovi_t12_t12n_1972.paged.txt"), encoding="utf-8", errors="replace") as fh:
    p = None
    for line in fh:
        m = re.match(r"=====PAGE (\d+)$", line.strip())
        if m:
            p = int(m.group(1)); pages[p] = []
            continue
        pages[p].append(line.rstrip("\n"))

asm72 = {}
for p in range(9, 98, 2):
    g = page2grp.get(p)
    if g is None:
        continue
    gid = "a_cat72_%02d_%s" % (g, slug(TITLES72[g][1]))
    a = asm72.get(g)
    if a is None:
        a = asm72[g] = {
            "id": gid, "catalogue": "TOMOS-CAT-T12-1972-OBNOVI", "ficheCode": "%d" % g,
            "title_sl": TITLES72[g][0], "title_en": TITLES72[g][1] + " (English title added by researcher)",
            "group": TITLES72[g][2], "listPdfPages": [], "printedPages": [],
            "diagrams": ["fiche/t12_t12n_1972_obnovi/grp%02d_%s_pdfp%03d.jpg" % (g, GRP72[g]["name"], fp) for fp in GRP72[g]["figs"]],
            "models": ["colibri_t12", "colibri_t12n"], "notes": [], "items": [],
        }
    a["listPdfPages"].append(p)
    if p in verified_pages:
        for r in verified_pages[p]:
            if "note" in r:
                a["notes"].append("pdf p%d: %s" % (p, r["note"])); continue
            qty = {}
            for k, q in (("colibri_t12", r["q12"]), ("colibri_t12n", r["q12n"])):
                if q not in ("", "-"):
                    qty[k] = int(q) if q.isdigit() else q
            a["items"].append({
                "id": "%s__r%s_%s" % (gid, re.sub(r"[^0-9a-z]", "", r["ref"].lower()) or "x", r["partNo"].replace(".", "") or "nopn"),
                "ref": r["ref"], "partNo": r["partNo"] or None, "name_sl": r["name_sl"], "qty": qty,
                "applicability": ["colibri_t12"], "isStandardPart": r["std"],
                "src": {"doc": "TOMOS-CAT-T12-1972-OBNOVI", "pdfPage": p},
                "tag": "oem-manual", "transcription": "hand-read from page image (verified pass)",
                "verified": not any("?" in str(v) for v in qty.values()),
                "flags": (["qtyUncertain: printed value overwritten on scan"] if any("?" in str(v) for v in qty.values()) else [])
                         + (["note: single Kosov column printed; value applied to T12 and T12-N"] if not cols_split.get(p) else []),
                "alsoIn1961": r["partNo"].rstrip("□") in pn61,
            })
        continue
    lines = pages.get(p, [])
    cols = None
    for L0 in lines[:12]:
        mh = re.search(r"(T\s?[1lt]2)(?!\s?N)\s+(T\s?[1lt]2\s?-?N)", L0)
        if mh:
            cols = [("colibri_t12", mh.start(1) + 1), ("colibri_t12n", mh.start(2) + 2)]
            break
    i = 0
    while i < len(lines):
        L = lines[i]
        m = PN_RE.search(L)
        if not m or "MP" in L[m.end():m.end() + 4]:
            i += 1; continue
        raw = (m.group(1) or m.group(3))
        mark = (m.group(2) or "").strip() or None
        left = L[:m.start()].split()
        ref = None
        if left:
            t = left[-1]
            t2 = "".join(CMAP.get(c, c) for c in t)
            if re.fullmatch(r"\d{1,2}[a-z]?", t2):
                ref = t2
        rest = L[m.end():]
        toks = rest.split()
        std = False
        qtoks = []
        # trailing quantity tokens / N
        while toks and (toks[-1] in QTOK or toks[-1] == "N"):
            t = toks.pop()
            if t == "N":
                std = True
            else:
                qtoks.insert(0, t)
            if len(qtoks) >= 2 and toks and toks[-1] == "N":
                toks.pop(); std = True
                break
        name = " ".join(toks).strip()
        sr = None
        if i + 1 < len(lines) and lines[i + 1].strip() and not PN_RE.search(lines[i + 1]):
            sr = lines[i + 1].strip()
            sr = re.sub(r"\s{2,}.*$", "", sr)
        pn, status = fix_pn(raw)
        flags = ["ocr:" + status, "qty: OCR text layer; read the page image before use"]
        if pn and pn in pn61:
            flags.append("partNo also appears in 1961 EN hand transcription")
        qty = {}
        if qtoks:
            # positions of the trailing qty tokens in the raw line
            pos = []
            end = len(L.rstrip())
            for t in reversed(qtoks):
                k = L.rfind(t, 0, end)
                pos.insert(0, k)
                end = k
            if cols and len(qtoks) == 1:
                c = min(cols, key=lambda cc: abs(cc[1] - pos[0]))
                qty[c[0]] = QTOK[qtoks[0]]
            else:
                qty["colibri_t12"] = QTOK[qtoks[0]]
                if len(qtoks) > 1:
                    qty["colibri_t12n"] = QTOK[qtoks[1]]
        a["items"].append({
            "id": "%s__p%03d_%s" % (gid, p, (pn or raw).replace(".", "").replace(" ", "")),
            "ref": ref, "partNo": pn, "partNoRaw": raw, "mark": mark, "name_sl": name or None, "name_sr": sr,
            "qty": qty, "applicability": ["colibri_t12"], "isStandardPart": std,
            "src": {"doc": "TOMOS-CAT-T12-1972-OBNOVI", "pdfPage": p},
            "tag": "oem-manual", "transcription": "uploader OCR text layer (pdftotext -layout), auto-parsed",
            "verified": False, "flags": flags, "alsoIn1961": bool(pn and pn in pn61),
        })
        i += 1

for a in asm72.values():
    a["printedPages"] = ["1 MP - %d/n (see page footer)" % int(a["ficheCode"])]
    assemblies.append(a)

# ---------------------------------------------------------------- totals / output
def count(cat):
    its = [it for a in assemblies if a["catalogue"] == cat for it in a["items"]]
    return {"assemblies": sum(1 for a in assemblies if a["catalogue"] == cat), "items": len(its),
            "verified": sum(1 for it in its if it["verified"]),
            "withPartNo": sum(1 for it in its if it.get("partNo")),
            "standardParts": sum(1 for it in its if it["isStandardPart"])}

xref = {}
for a in assemblies:
    for it in a["items"]:
        if it.get("partNo"):
            xref.setdefault(it["partNo"], set()).add(a["catalogue"])
both = sorted(k for k, v in xref.items() if len(v) > 1)

out = {
    "family": "colibri_puch",
    "title": "Tomos Colibri (Puch MS 50 licence) family - parts catalogue rows",
    "generated_by": "_scripts/build_parts.py (python3 -I)",
    "date": DATE,
    "catalogueSources": [
        {"id": "TOMOS-CAT-1961-EN",
         "title": "Spare Parts Catalogue - Moped Colibri 03 and additional equipment, Colibri 12, Colibri T03 and additional equipment, Colibri T12 (Tovarna motornih vozil Tomos Koper, March 1961, English)",
         "url": "https://www.dvotaktol.com/tomos-katalogi (item: katalog rezervnih delov Tomos moped Colibri 03, 12, T03, T12 EN; FlipBuilder viewer)",
         "access": "public viewer page images (files/page/N.jpg); the PDF download is behind an e-mail form and was not used",
         "language": "en", "edition_year": 1961, "viewerPages": 154,
         "pageRule": "printed page '1 MP - n' = viewer page - 3",
         "models": MODELS61, "memberMap": MEMBER61,
         "transcribedSections": [a["ficheCode"] for a in assemblies if a["catalogue"] == "TOMOS-CAT-1961-EN"],
         "notTranscribed": ["1", "1a", "2", "5", "6", "6a", "7", "7a", "8", "8a", "9", "9a", "11", "13a", "20a", "21", "21a", "22", "25", "26 (rows after ref 28)", "26a", "27", "28", "28a", "29", "29a", "Colibri 11P addendum"],
         "nature": "oem parts catalogue, factory print, scanned by Oldtimer klub Dvotaktol"},
        {"id": "TOMOS-CAT-T12-1972-OBNOVI",
         "title": "Katalog nadomestnih delov / Katalog rezervnih delova - Moped Colibri T12 in T12-N, 1. izdaja 1972",
         "url": "https://obnovi.si/katalogi/ (Katalog Colibri T12 T12N PDF)",
         "file": "raw/obnovi/Katalog_Colibri_T12_T12N.pdf", "text": "text/obnovi_t12_t12n_1972.paged.txt",
         "language": "sl/sr", "edition_year": 1972, "pdfPages": 105,
         "models": ["colibri_t12", "colibri_t12n"],
         "pageRule": "even pdf pages 8-96 = exploded figures, odd pdf pages 9-97 = lists; 98-104 JUS/DIN standard-part table and part-number index",
         "nature": "oem parts catalogue; uploader OCR text layer is noisy (part numbers with M/W/n substitutions, quantities often missing)"},
    ],
    "partNumberConventions": {
        "format": "NNN.NNN (Tomos 6-digit, e.g. 202.901); 02x/03x/044 prefixes are DIN/JUS standard hardware (marked N)",
        "marks1961": "'sq' square symbol, 'ci' circle symbol, '+' / '*' footnote marks, 'a'/'b' footnote letters, as printed",
        "marks1972": "legend p.3: o newly introduced, a replacement for previous design, E discontinued but supplied, x no longer supplied, N standard part; '□' after a number in the OCR text = printed square symbol",
    },
    "ocrCaveat": "Rows from TOMOS-CAT-T12-1972-OBNOVI with verified=false come from the uploader's OCR layer. 'ocr-fixed' part numbers had O/o/l/I/t/S/B substituted; 'ocr-unresolved' rows keep partNoRaw only (M/W/m/n are ambiguous: '2M.259' is 204.259 but '2m.265' is 200.265 on the page image). Quantities from OCR are unreliable.",
    "assemblies": assemblies,
    "verifiedPages": {"TOMOS-CAT-T12-1972-OBNOVI": sorted(verified_pages)},
    "totals": {"TOMOS-CAT-1961-EN": count("TOMOS-CAT-1961-EN"), "TOMOS-CAT-T12-1972-OBNOVI": count("TOMOS-CAT-T12-1972-OBNOVI")},
    "crossIndex": {"partNosInBothCatalogues": both, "count": len(both)},
}
with open(os.path.join(FAM, "parts.json"), "w", encoding="utf-8") as fh:
    json.dump(out, fh, ensure_ascii=False, indent=1)
print(json.dumps(out["totals"], indent=1), "both:", len(both))
