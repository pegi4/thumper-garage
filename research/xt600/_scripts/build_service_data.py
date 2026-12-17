#!/usr/bin/env python3
"""Build service-data.json for the Yamaha XT600 2KF from the hand transcription TSV.

Run with: python3 -I build_service_data.py
Input : ../_work/2kf_spec_transcript.tsv (transcribed by reading page images of the
        official Yamaha 2KF-SI1 Service Information, Italian edition, May 1987)
Output: ../service-data.json
"""
import csv
import json
import os
from collections import OrderedDict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TSV = os.path.join(ROOT, "_work", "2kf_spec_transcript.tsv")
OUT = os.path.join(ROOT, "service-data.json")

SOURCES = [
    {
        "id": "2KF-SI1",
        "title": "Yamaha XT600 '87 Service Information (Informazioni riguardanti la manutenzione) - 2KF-SI1",
        "edition": "1st edition, May 1987 (1a Edizione - Maggio 1987); (c)1987 Yamaha Motor Co., Ltd.; "
                   "published in Italy by Belgarda S.r.l. under Yamaha licence, printed in Holland. "
                   "Supplement to the 'XT600 Service Manual 2KF-MI1' (microfiche).",
        "language": "Italian (spec tables bilingual units; some figure call-outs in English)",
        "covers": "XT600 type 2KF (and 2NF restricted version), frame/engine from 2KF-000101 / 2NF-000101",
        "nature": "oem-manual (official Yamaha service information, scanned; uploaded by a user to 4shared)",
        "url": "https://www.4shared.com/office/IIYmjidr/Manuale_yamaha_XT_600_2kf-_ser.html",
        "retrieved_via": "4shared public (no-login) PDF preview viewer: https://www.4shared.com/web/preview/pdf/IIYmjidr",
        "file": "research/xt600/raw/4shared-xt600-2kf-service-manual-ita/Manuale_yamaha_XT_600_2kf-service_manual_ITA.pdf",
        "pages": 60,
        "page_convention": "page = '<printed manual page>/<PDF page>'; PDF page = manual page + 5",
    },
    {
        "id": "3AJ-SE1",
        "title": "Yamaha XT600Z(U) '88 Service Information - 3AJ-SE1 (Tenere type 3AJ)",
        "edition": "1st edition, December 1987; (c)1987 Yamaha Motor Co., Ltd.; printed in Japan. "
                   "Supplement to the XT600Z(U) service manual (3AJ-ME1 per foreword).",
        "language": "English",
        "covers": "XT600Z Tenere 3AJ1/3AJ2/3AJ3/3DS1/3DE1 (same engine family; 2KF from MY88 uses 3AJ-type cylinder)",
        "nature": "oem-manual (official Yamaha service information, scanned; archived copy of xt600.ru download)",
        "url": "https://web.archive.org/web/20180419103959/http://xt600.ru:80/files/XT600Z_1988_Service-manual.pdf",
        "file": "research/xt600/raw/xt600ru-xt600z_1988_service-manual/XT600Z_1988_Service-manual.pdf",
        "pages": 63,
        "page_convention": "page = '<printed manual page>/<PDF page>'; PDF page = manual page + 6",
    },
    {
        "id": "XT600DE-WARTUNG",
        "title": "xt600.de 'Wartungsdaten XT600-Modelle' (service data table, column 1987 XT600 2KF), data supplied by MiGa-Tech",
        "edition": "web page, undated (retrieved 2026-12-16)",
        "language": "German",
        "nature": "aftermarket-spec / owner-club compilation (secondary)",
        "url": "https://www.xt600.de/xt_werkstatt/_technische-referenz/-wartungsdaten/wartungsdaten_xt600.htm",
        "file": "research/xt600/raw/xt600de-wartungsdaten/wartungsdaten_xt600.htm",
    },
    {
        "id": "CMSNL-2KF-EU",
        "title": "CMSNL online parts fiche: Yamaha XT600 1987 2KF EUROPE 272KF-300E2 (official Yamaha parts catalogue data)",
        "edition": "catalogue code 272KF-300E2 (includes 'ELECTRICAL (FOR ENGLAND)' page 0043)",
        "language": "English",
        "nature": "dealer fiche site reproducing Yamaha parts catalogue (oem parts data)",
        "url": "https://www.cmsnl.com/yamaha-xt600-1987-2kf-europe-272kf-300e2_model37387/partslist/",
        "file": "research/xt600/raw/cmsnl-xt600-1987-2kf-europe/ (pages saved by the parallel parts/fiche agent)",
    },
]

DOCMAP = {s["id"]: s["id"] for s in SOURCES}

NUMERIC_UNITS = {"mm", "kg", "L", "cm3", "kPa", "Nm", "V", "deg", "pcs", "N/mm", "r/min", "A", "ohm", "kohm"}


def to_num(s):
    try:
        return float(s.replace(",", "."))
    except Exception:
        return None


def parse_range(s):
    """'94.97-95.02' -> [94.97, 95.02]; returns None if not a simple range."""
    if not s or "/" in s or " " in s.strip():
        return None
    parts = s.split("-")
    if len(parts) == 2:
        a, b = to_num(parts[0]), to_num(parts[1])
        if a is not None and b is not None:
            return [a, b]
    return None


def main():
    sections = OrderedDict()
    with open(TSV, newline="", encoding="utf-8") as fh:
        for row in csv.reader(fh, delimiter="\t"):
            if not row or row[0].startswith("#"):
                continue
            section, item, value, unit, std, limit, doc, page, notes = (row + [""] * 9)[:9]
            entry = OrderedDict()
            entry["item"] = item
            v = to_num(value) if unit in NUMERIC_UNITS else None
            rng = parse_range(value) if unit in NUMERIC_UNITS else None
            entry["value"] = v if v is not None else (rng if rng else value)
            entry["unit"] = unit or None
            entry["standard"] = (parse_range(std) or to_num(std) or std) if std else None
            entry["service_limit"] = (to_num(limit) if to_num(limit) is not None else limit) if limit else None
            mp, _, pp = page.partition("/")
            entry["source"] = OrderedDict([
                ("doc", DOCMAP.get(doc, doc)),
                ("page", page),
                ("manual_page", mp),
                ("pdf_page", int(pp) if pp.isdigit() else pp),
                ("nature", "oem-manual"),
            ])
            if notes:
                entry["notes"] = notes
            sections.setdefault(section, []).append(entry)

    # Cross-checks from the secondary German table (xt600.de, column 1987 XT600 2KF)
    xc = [
        ("Main jet left/right (primary/secondary) - German-market 2KF", "135/120", None,
         "matches 2KF-SI1 p.42 '#135 (G)' / #120"),
        ("Jet needle left / right - German-market 2KF", "5C42 clip 3rd groove / 5X74 clip 4th groove", None,
         "matches 2KF-SI1 p.43 (G) values"),
        ("Needle jet / pilot jet", "V00 (left), 00 (right) / 48", None, "pilot jet #48 = German setting"),
        ("Fuel level / float height", "6-8 / 25-27", "mm", "2KF-SI1 p.43 gives fuel level 5.0-7.0 mm"),
        ("Secondary reduction / chain", "39/15 = 2.6; DAIDO 520 VC / 102 links", None, "matches 2KF-SI1"),
        ("Speed per 1000 r/min in top gear / Vmax", "23.86 km/h / 150 km/h", None, "derived by source"),
        ("Engine oil total / with filter / without filter", "2.4 / 2.1 / 2.0", "L", "matches 2KF-SI1 p.36"),
        ("Fork oil per leg", "537 cm3 SAE 10W; air 0 / up to 1.0 bar", None, "matches 2KF-SI1 p.47"),
        ("Battery", "12 V / 4.0 Ah", None, "matches"),
        ("Axle nut torque front / rear", "110 / 90", "Nm", "matches 2KF-SI1 p.49"),
        ("Front axle clamp bolts", "8", "Nm", "matches"),
        ("Ignition timing", "12 deg BTDC @1300, 36 deg @4500", None, "2KF-SI1: 12 deg @1200"),
        ("Rated power / max torque", "33 kW @ 6500 / 50 Nm @ 5500 r/min (2NF: 20 kW @ 6000 / 43.3 Nm @ 2500)", None,
         "not given in 2KF-SI1"),
        ("Tyres / pressures", "3.00S21 4PR 1.5 bar; 4.60S18 4PR or 4.00S18 4PR 2.2 bar", None, ""),
        ("Fuel tank / reserve", "13.0 / 2.0", "L", "matches"),
    ]
    sections["cross_check_secondary_xt600de"] = [
        OrderedDict([("item", i), ("value", v), ("unit", u), ("standard", None), ("service_limit", None),
                     ("source", OrderedDict([("doc", "XT600DE-WARTUNG"), ("page", "web table, column 1987 XT600 2KF"),
                                             ("nature", "aftermarket-spec")])),
                     ("notes", n)]) for i, v, u, n in xc]

    # Variant: XT600Z 3AJ Tenere (same engine family) - general data from 3AJ-SE1
    tj = [
        ("Model codes", "3AJ1 (D,F,I,B,GB,S,GR,P); 3AJ2 (E); 3AJ3 (NL,N,SF,DK); 3DS1 (CH); 3DE1 (Oceania)", None, "37/43"),
        ("Overall length", 2210, "mm", "37/43"),
        ("Overall length (D)(S)(DK)(N) / (SF)", "2290 / 2340", "mm", "37/43"),
        ("Overall width", 835, "mm", "37/43"),
        ("Overall height", 1340, "mm", "37/43"),
        ("Seat height", 890, "mm", "37/43"),
        ("Wheelbase", 1460, "mm", "37/43"),
        ("Minimum ground clearance", 255, "mm", "37/43"),
        ("Basic weight with oil and full fuel tank", 185, "kg", "37/43"),
        ("Minimum turning radius", 2300, "mm", "37/43"),
        ("Starting system", "Electric starter", None, "37/43"),
        ("Oil capacity periodic / with filter / total / oil tank", "1.9 / 2.0 / 2.4 / 1.7", "L", "38/44"),
        ("Fuel tank / reserve", "23.0 / 3.1", "L", "38/44"),
        ("Secondary reduction ratio", "40/15 (2.677); 38/15 (2.533) CH", None, "38/44"),
        ("Gear ratios 1-5", "31/12, 27/17, 24/20, 21/22, 19/24 (identical to 2KF)", None, "38/44"),
        ("Caster / trail", "27.5 deg / 109 mm", None, "38/44"),
        ("Valve, rocker, cam chain, piston and ring data", "identical to 2KF-SI1 values", None, "41-42/47-48"),
    ]
    sections["variant_3AJ_XT600Z_Tenere_1988"] = [
        OrderedDict([("item", i), ("value", v), ("unit", u), ("standard", None), ("service_limit", None),
                     ("source", OrderedDict([("doc", "3AJ-SE1"), ("page", p), ("nature", "oem-manual")]))])
        for i, v, u, p in tj]

    # Derived dimensions useful for modelling
    derived = [
        ("Front axle diameter", 14, "mm", "derived from axle nut thread M14x1.5 (2KF-SI1 p.49)"),
        ("Rear axle diameter", 16, "mm", "derived from axle nut thread M16x1.5 (2KF-SI1 p.49)"),
        ("Swingarm pivot shaft diameter", 14, "mm", "derived from pivot shaft thread M14x1.5 (2KF-SI1 p.49)"),
        ("Engine mounting bolts", 10, "mm", "derived: all engine-to-frame/bracket bolts M10x1.25 (2KF-SI1 p.49)"),
        ("Rear shock mounting bolts", 12, "mm", "derived: shock-frame and relay arm-swingarm M12x1.25"),
        ("Fork cap thread", 38, "mm", "fork cap bolt M38x1.0 => fork inner tube bore ~38 mm; inner tube OD not stated in docs found"),
        ("Steering stem thread", 25, "mm", "ring nut M25x1.0; stem top nut M14x1.25"),
        ("Front brake disc", "267 x 4.0", "mm", "OD x thickness (2KF-SI1 p.48)"),
        ("Rear brake disc", "220 x 5.0", "mm", "OD x thickness (2KF-SI1 p.48)"),
        ("Front wheel outer diameter (approx.)", 686, "mm",
         "derived: 21 in rim (533.4 mm) + 2 x 3.00 in (76.2 mm) nominal section height for 3.00-21 (100% aspect) = ~686 mm; estimate (real tyre ~ +-10 mm)"),
        ("Rear wheel outer diameter (approx.)", 691, "mm",
         "derived: 18 in rim (457.2 mm) + 2 x 4.60 in (116.8 mm) nominal for 4.60-18 = ~691 mm; estimate"),
        ("Primary drive tooth counts", "crank 31 / clutch 74", None, "from ratio 74/31"),
        ("Gearbox tooth counts (driven/drive)", "1st 31/12, 2nd 27/17, 3rd 24/20, 4th 21/22, 5th 19/24", None, "from ratios"),
        ("Sprockets", "front 15 T / rear 39 T (2NF rear 40 T)", None, "from secondary ratio; CMSNL rear sprocket 5Y1-25439-20 (39T)"),
        ("Chain length", "102 links x 15.875 mm = 1619.25 mm", "mm", "520 chain pitch 5/8 in"),
    ]
    sections["derived_for_modelling"] = [
        OrderedDict([("item", i), ("value", v), ("unit", u), ("standard", None), ("service_limit", None),
                     ("source", OrderedDict([("doc", "derived"), ("page", None), ("nature", "derived")])),
                     ("notes", n)]) for i, v, u, n in derived]

    data = OrderedDict()
    data["bike"] = ("Yamaha XT600 type 2KF (1987-1989; European/UK market, catalogue 272KF-300E2). "
                    "Target bike: 1988-89 UK XT600, colour W 'Clean White' with Fire Red frame and Daido gold rims")
    data["generated"] = "2026-12-16"
    data["notes"] = [
        "Primary data transcribed by reading page images of the official Yamaha 2KF-SI1 Service Information (Italian, 05/1987).",
        "Italian terms translated to Yamaha English service-manual terminology, cross-checked against the English 3AJ-SE1 (same layout, same engine family).",
        "Values are as printed; known mistranslations in the Italian edition are flagged in 'notes'.",
        "The full base workshop manual (2KF-MI1 microfiche / 2KF-ME1) was NOT found; procedures and some data that are only in the base manual are missing.",
    ]
    data["sources"] = SOURCES
    data["sections"] = sections
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)
    n = sum(len(v) for v in sections.values())
    print("wrote", OUT, "sections", len(sections), "entries", n)


if __name__ == "__main__":
    main()
