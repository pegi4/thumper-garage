"""Parse the OCR text layer of the obnovi.si Tomos parts catalogues into draft rows.

The PDFs are 150 dpi scans with an embedded (poor) OCR layer. This script only reads
`pdftotext -layout` output (text/obnovi_*.txt, made outside the download dir) and writes
build_tmp/parsed_<catalogue>.json. Every row keeps the raw OCR line and flags so that
nothing is silently "corrected".

usage: python3 -I parse_catalogues.py <family_dir>
"""
import json
import re
import sys
from pathlib import Path

FAM = Path(sys.argv[1])
TXT = FAM / "text"
OUT = FAM / "build_tmp"

OCR_DIGIT = str.maketrans({"o": "0", "O": "0", "Q": "0", "D": "0", "l": "1", "I": "1", "i": "1",
                           "j": "1", "t": "1", "|": "1", "!": "1", "L": "1",  # "L": added by verify-automatic_a3 (A3SLLS prints 2L9250 for 219250)
                           "Z": "2", "z": "2", "B": "8",
                           "S": "5", "s": "5", "b": "6", "G": "6", "J": "3", "E": "3", "A": "4", "q": "9", "g": "9"})


def norm_digits(s):
    """Return (digits, changed) after OCR-confusable substitution."""
    s2 = re.sub(r"[\s\.,':]", "", s)
    t = s2.translate(OCR_DIGIT)
    return t, (t != re.sub(r"[\s\.,':]", "", s))


def norm_ref(s):
    s = s.strip().strip("'\"`.")
    if not s:
        return None, None
    d, ch = norm_digits(s)
    if d.isdigit() and 1 <= len(d) <= 2:
        return int(d), ch
    return None, True


# ---------------------------------------------------------------- page → group maps
GROUPS_A3MS = {6: (1, "OHIŠJE MOTORJA, VALJ, BAT", "CRANKCASE, CYLINDER, PISTON"),
               8: (2, "MOTORNA GRED, SKLOPKA", "CRANKSHAFT, CLUTCH"),
               10: (3, "PREDLEŽNA IN GONILNA GRED", "COUNTERSHAFT, MAINSHAFT"),
               12: (4, "ZAGONSKI MEHANIZEM", "STARTER MECHANISM"),
               14: (5, "VŽIGALNIK MAGNETNI", "MAGNETO"),
               16: (6, "UPLINJAČ, DUŠILEC SESALNIH ŠUMOV", "CARBURETTOR, INTAKE SILENCER"),
               18: (6, "UPLINJAČ, DUŠILEC SESALNIH ŠUMOV", "CARBURETTOR, INTAKE SILENCER"),
               20: (7, "IZPUŠNI GLUŠNIK", "EXHAUST SILENCER"),
               22: (8, "OKVIR, SEDEŽ, ZADNJI BLATNIK", "FRAME, SEAT, REAR MUDGUARD"),
               24: (8, "OKVIR, SEDEŽ, ZADNJI BLATNIK", "FRAME, SEAT, REAR MUDGUARD"),
               26: (9, "ZADNJE VILICE, ZADNJI BLAŽILEC", "SWINGING ARM, REAR SHOCK ABSORBER"),
               28: (10, "PREDNJE VILICE, PREDNJI BLATNIK", "FRONT FORK, FRONT MUDGUARD"),
               30: (10, "PREDNJE VILICE, PREDNJI BLATNIK", "FRONT FORK, FRONT MUDGUARD"),
               32: (11, "KRMILO, ROČAJI, BOVDENI", "HANDLEBAR, TWIST GRIPS, CONTROL CABLES"),
               34: (12, "PREDNJE KOLO", "FRONT WHEEL"),
               36: (13, "ZADNJE KOLO", "REAR WHEEL"),
               38: (14, "NOSILNA CEV, VZVOD NOŽNE ZAVORE", "PIPE CARRIER, BRAKE LEVER"),
               40: (15, "ELEKTRIČNA OPREMA", "ELECTRICAL EQUIPMENT"),
               42: (16, "ORODJE", "TOOLS")}
DIAG_A3MS = {6: 5, 8: 7, 10: 9, 12: 11, 14: 13, 16: 15, 18: 17, 20: 19, 22: 21, 24: 23, 26: 25,
             28: 27, 30: 29, 32: 31, 34: 33, 36: 35, 38: 37, 40: 39, 42: 41}

GROUPS_A3S = {4: (1, "OKROV MOTORJA, VALJ, BAT", "CRANKCASE, CYLINDER, PISTON"),
              6: (2, "MOTORNA GRED, SKLOPKA", "CRANKSHAFT, CLUTCH"),
              8: (3, "PREDLEŽNE GRED, GONILNA GRED", "COUNTERSHAFT, MAINSHAFT"),
              10: (4, "ZAGONSKI MEHANIZEM", "STARTER MECHANISM"),
              12: (5, "VŽIGALNIK MAGNETNI", "MAGNETO"),
              14: ("6", "UPLINJAČ, DUŠILEC SESALNIH ŠUMOV", "CARBURETTOR, INTAKE SILENCER"),
              16: ("6a", "UPLINJAČ, DUŠILEC SESALNIH ŠUMOV", "CARBURETTOR, INTAKE SILENCER"),
              18: (7, "IZPUŠNI GLUŠNIK", "EXHAUST SILENCER"),
              20: ("8", "OKVIR, SEDEŽ, ZADNJI BLATNIK", "FRAME, SEAT, REAR MUDGUARD"),
              22: ("8a", "OKVIR, SEDEŽ, ZADNJI BLATNIK", "FRAME, SEAT, REAR MUDGUARD"),
              24: (9, "ZADNJE VILICE, VZMETNI BLAŽILEC, NOSILNA CEV, NOŽNI ZAVORNI VZVOD", "SWINGING ARM, SHOCK, CARRIER TUBE, BRAKE PEDAL"),
              26: ("10", "PREDNJE VILICE, PREDNJI BLATNIK", "FRONT FORK, FRONT MUDGUARD"),
              28: ("10a", "PREDNJE VILICE, PREDNJI BLATNIK", "FRONT FORK, FRONT MUDGUARD"),
              30: ("11", "KRMILO, ROČAJI, BOVDENI, MERILNIK HITROSTI", "HANDLEBAR, GRIPS, CABLES, SPEEDOMETER"),
              32: ("11a", "KRMILO, ROČAJI, BOVDENI, MERILNIK HITROSTI", "HANDLEBAR, GRIPS, CABLES, SPEEDOMETER"),
              34: ("12", "PREDNJE KOLO", "FRONT WHEEL"),
              36: ("12a", "PREDNJE KOLO", "FRONT WHEEL"),
              38: ("13", "ZADNJE KOLO", "REAR WHEEL"),
              40: ("13a", "ZADNJE KOLO", "REAR WHEEL"),
              42: ("14", "ELEKTRIČNA OPREMA", "ELECTRICAL EQUIPMENT"),
              44: ("14a", "ELEKTRIČNA OPREMA", "ELECTRICAL EQUIPMENT"),
              46: (15, "ORODJE", "TOOLS")}
DIAG_A3S = {k: k - 1 for k in GROUPS_A3S}

GROUPS_SPT = {7: (1, "OKROVI MOTORJA, VALJ, BAT", "CRANKCASE, CYLINDER, PISTON"),
              9: (2, "MOTORNA GRED, SKLOPKA", "CRANKSHAFT, CLUTCH"),
              11: (3, "PREDLEŽNA GRED", "COUNTERSHAFT, MAINSHAFT"),
              13: (4, "OLJNA ČRPALKA, REZERVOAR OLJA", "OIL PUMP, OIL TANK"),
              15: (5, "ZAGONSKI MEHANIZEM", "STARTER ASSEMBLY"),
              17: (6, "MAGNETNI VŽIGALNIK", "MAGNETO ASSEMBLY"),
              19: (7, "UPLINJAČ, DUŠILEC SESALNIH ŠUMOV", "CARBURETOR, INTAKE MANIFOLD"),
              21: (8, "GLUŠNIK IZPUŠNI, SEDEŽ", "EXHAUST SYSTEM, SEAT"),
              23: (9, "GLUŠNIK IZPUŠNI, SEDEŽ, REZERVOAR", "EXHAUST SYSTEM, SEAT, FUEL TANK"),
              25: (10, "ŠČITNIKI, POKROVI", "SHIELDS"),
              27: (11, "OKVIR, STOJALO, ZADNJE VILICE, BLATNIK, PODNOŽJE", "FRAME, STAND, SWING ARM, MUDGUARD"),
              29: (12, "NALEPKE", "DECALS"),
              31: (13, "NALEPKE", "DECALS"),
              33: (14, "NALEPKE", "DECALS"),
              35: (15, "PREDNJE VILICE", "FRONT FORKS"),
              37: (16, "PREDNJE VILICE", "FRONT FORKS"),
              39: (17, "KRMILO, ROČAJI, BOVDEN, VLEKI", "HANDLEBAR, CONTROLS, CABLES"),
              41: (18, "PREDNJE KOLO", "FRONT WHEEL"),
              43: (19, "ZADNJE KOLO", "REAR WHEEL"),
              45: (20, "ELEKTRIČNA OPREMA", "ELECTRICAL PARTS"),
              46: (20, "ELEKTRIČNA OPREMA", "ELECTRICAL PARTS")}
DIAG_SPT = {k: k - 1 for k in GROUPS_SPT}
DIAG_SPT[46] = 44

PN = r"(?P<pn>[0-9oOlIjtZB]{3}[\.,] ?[0-9oOlIjtZB][0-9oOlIjtZB ]{1,3}[0-9oOlIjtZB]|[0-9oOlIjtZBS]{2,6} ?[0-9oOlIjtZB]{0,4})"


def pages(name):
    return (TXT / f"obnovi_{name}.txt").read_text(errors="replace").split("\f")


def split_cols(s):
    return [c.strip() for c in re.split(r"\s{2,}", s.strip()) if c.strip()]


def qty_tokens(tokens):
    out = []
    for t in tokens:
        d, ch = norm_digits(t)
        if d.isdigit():
            out.append((t, d, ch))
        else:
            break
    return out


def parse_a3ms():
    rows = []
    P = pages("A3MS_A3ML")
    rx = re.compile(r"^\s{0,12}(?P<ref>[0-9oOlIt'\"\.]{0,3})\s+(?P<pn>[0-9oOlIj]{2,3}[\.,] ?[0-9oOlIj][0-9oOlIj ]{1,3})\s+(?P<rest>\S.*)$")
    for pg, (grp, sl, en) in GROUPS_A3MS.items():
        for line in P[pg - 1].splitlines():
            m = rx.match(line)
            if not m:
                continue
            pnd, pnch = norm_digits(m["pn"])
            if len(pnd) != 6 or not pnd.isdigit():
                continue
            rest = m["rest"]
            toks = rest.split()
            q = qty_tokens(toks[:2])
            qms = qml = None
            qflag = None
            if len(q) == 2:
                qms, qml = int(q[0][1]), int(q[1][1])
            elif len(q) == 1:
                d = q[0][1]
                if len(d) == 2 and d[0] == d[1]:
                    qms = qml = int(d[0]); qflag = "two qty columns merged by OCR (e.g. '11' read as '1 1')"
                elif len(d) == 4 and d[:2] == d[2:]:
                    qms = qml = int(d[:2]); qflag = "merged"
                else:
                    qms = int(d); qflag = "single qty token: model column uncertain"
            names = split_cols(" ".join(toks[len(q):]))
            ref, refch = norm_ref(m["ref"])
            rows.append({"catalogue": "OBN-A3MS-1985", "pdfPage": pg, "diagramPage": DIAG_A3MS[pg],
                         "group": str(grp), "groupSl": sl, "groupEn": en, "ref": ref,
                         "refRaw": m["ref"].strip() or None, "partNo": pnd[:3] + "." + pnd[3:],
                         "partNoOcrFixed": pnch, "qty": {"A3MS": qms, "A3ML": qml}, "qtyFlag": qflag,
                         "nameSl": names[0] if names else None,
                         "nameEn": names[1] if len(names) > 1 else None,
                         "ocrLine": line.strip()})
    # index pages 43-45: part numbers with group/ref, used for cross-check
    idx = set()
    for pg in (43, 44, 45):
        for m in re.finditer(r"(?<![0-9])([0-9oOlIj]{3}[\.,] ?[0-9oOlIj ]{3,4})(?![0-9])", P[pg - 1]):
            d, _ = norm_digits(m.group(1))
            if len(d) == 6 and d.isdigit():
                idx.add(d[:3] + "." + d[3:])
    return rows, sorted(idx)


def parse_6digit(name, groups, diags, catid, models):
    rows = []
    P = pages(name)
    rx = re.compile(r"^\s{0,14}(?P<ref>[0-9oOlItJbB'\"\.]{0,3})\s+(?:(?P<var>[0-9a-zA-Z]{1,2})\s+)?(?P<pn>[0-9oOlLIjtZBS][0-9oOlLIjtZBS:\.]{1,7}\s?[0-9oOlIjtZB]{0,4})\s+(?P<rest>[A-Za-zČŠŽčšž(\"'].*)$")  # verify-automatic_a3: L and :/. allowed in pn
    for pg, (grp, sl, en) in groups.items():
        for line in P[pg - 1].splitlines():
            m = rx.match(line)
            if not m:
                continue
            pnd, pnch = norm_digits(m["pn"])
            if len(pnd) != 6 or not pnd.isdigit():
                continue
            cols = split_cols(m["rest"])
            # verify-automatic_a3: pop ALL trailing qty-like columns (the sl-only A3 S/L/SL book has 3 qty
            # columns, which used to leave the 1st qty in nameEn), keep them in printed order
            qcols = []
            while cols and len(cols) > 1 and re.fullmatch(r"[0-9oOlIZJ\.t ,\-'`]{1,12}", cols[-1]):
                qcols.insert(0, cols.pop())
            qtyraw = " | ".join(qcols) if qcols else None
            ref, refch = norm_ref(m["ref"])
            var = m["var"]
            if ref is None and var and var.isdigit():  # verify-automatic_a3: '11  222744' was read as variant 11
                ref, refch, var = int(var), False, None
            rows.append({"catalogue": catid, "pdfPage": pg, "diagramPage": diags[pg], "group": str(grp),
                         "groupSl": sl, "groupEn": en, "ref": ref, "refRaw": m["ref"].strip() or None,
                         "variant": var, "partNo": pnd, "partNoOcrFixed": pnch,
                         "nameSl": cols[0] if cols else None,
                         "nameEn": (cols[1] if len(cols) > 1 else None) if catid != "OBN-A3SLLS" else None,
                         "qtyRaw": qtyraw, "models": models, "ocrLine": line.strip()})
    return rows


def parse_a35_labels():
    """A35 S/L/SL (1990s): part numbers printed next to the parts on each exploded view."""
    P = pages("A35S_A35L_A35SL")
    rows = []
    for pg in range(3, 20):
        seen = []
        for m in re.finditer(r"(?<![0-9])([0-9oOlIj]{3} ?[0-9oOlIj]{3})(?![0-9])(?:\s*-\s*([a-zčšž][a-zčšž ]+))?", P[pg - 1]):
            d, ch = norm_digits(m.group(1))
            if len(d) == 6 and d.isdigit() and d not in [s[0] for s in seen]:
                seen.append((d, ch, (m.group(2) or "").strip() or None))
        title = " ".join(l.strip() for l in P[pg - 1].splitlines() if l.strip())[:80]
        for d, ch, lab in seen:
            rows.append({"catalogue": "OBN-A35SLSL", "pdfPage": pg, "diagramPage": pg, "partNo": d,
                         "partNoOcrFixed": ch, "labelSl": lab, "pageTitleOcr": title})
    return rows


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    a3ms, idx = parse_a3ms()
    a3s = parse_6digit("A3_SL_L_S", GROUPS_A3S, DIAG_A3S, "OBN-A3SLLS", ["A3SL", "A3L", "A3S"])
    spt = parse_6digit("Sprint_Targa_Targa", GROUPS_SPT, DIAG_SPT, "OBN-SPRINT-TARGA-2001",
                       ["A Sprint kick", "B Sprint pedal", "C Targa kick", "D Targa pedal", "E Targa LX kick", "F Targa LX pedal"])
    a35 = parse_a35_labels()
    idxset = set(idx)
    for r in a3ms:
        r["inCatalogueIndex"] = r["partNo"] in idxset
    json.dump({"a3ms": a3ms, "a3msIndex": idx, "a3s": a3s, "sprintTarga": spt, "a35labels": a35},
              open(OUT / "parsed_catalogues.json", "w"), ensure_ascii=False, indent=1)
    print("A3MS rows", len(a3ms), "in index", sum(r["inCatalogueIndex"] for r in a3ms), "index size", len(idx))
    print("A3S/L/SL rows", len(a3s))
    print("Sprint/Targa rows", len(spt))
    print("A35 label part numbers", len(a35))
