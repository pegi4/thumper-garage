#!/usr/bin/env python3
"""Build parts.json for the Husqvarna SM 610 i.e. from parsed dealer-fiche tables (parts/c8-<year>.json).

Run: python3 -I _scripts/build_parts.py
Primary BOM = MY2009 catalogue (diagram set 051, shared with MY2008). Cross-year diff vs MY2007 (diagram set 047).
Also copies the diagram JPEGs into fiche/ with stable names.
"""
import json
import os
import re
import shutil
from collections import defaultdict

ROOT = "/home/pegi4/Documents/motors3d/research/husqvarna-sm610ie"

GROUP = {
    "body": "bodywork", "cooling-system": "cooling", "crankcase-cover": "engine", "crankcase-left": "engine",
    "crankcase-right": "engine", "crankshaft-piston": "engine", "cylinder-head": "engine", "exhaust-system": "exhaust",
    "filter-canister-usa": "fuel", "frame": "frame", "front-brake-system": "brakes", "front-fork": "front",
    "front-wheel": "wheels", "fuel-tank": "fuel", "gear-change-mechanism": "engine", "graphic": "bodywork",
    "handlebar-controls": "controls", "intake": "fuel", "meter": "electrical", "oil-pump-filter": "engine",
    "rear-brake-system": "brakes", "rear-cushion-lever": "rear", "rear-shock-absorber": "rear", "rear-wheel": "wheels",
    "starting-motor-generator": "electrical", "swing-arm": "rear", "throttle-body": "fuel", "timing": "engine",
    "transmission": "drivetrain", "wiring-harness": "electrical", "workshop-service-tools": "hardware",
}


def group_of(slug):
    for k, v in GROUP.items():
        if slug.startswith(k):
            return v
    return "hardware"


def norm_slug(slug):
    """2007 slugs carry sm610s/te610e; 2008-09 carry sm610/te610 -> normalise to sm/te."""
    s = re.sub(r"-sm610s?\b", "-sm", slug)
    s = re.sub(r"-te610e?\b", "-te", s)
    return s


def applies_sm(notes, slug):
    n = (notes or "").upper()
    if slug.endswith("-te") or "-te-" in slug or slug.startswith("graphic-te"):
        return False
    if re.match(r"^TE\b", n):
        return False
    return True


STD_PREFIX = re.compile(r"^(SCREW|BOLT|NUT|WASHER|O-RING|O RING|OR\b|SPRING PIN|PIN|CIRCLIP|RING, SNAP|SNAP RING|BALL BEARING|BEARING|OIL SEAL|CLIP|CLAMP|SPACER|BUSH|GROMMET|DOWEL|PLUG|STUD)")


def stdspec(name):
    m = re.search(r"M(\d+(?:[.,]\d+)?)\s*X\s*(\d+(?:[.,]\d+)?)(?:\s*X\s*(\d+(?:[.,]\d+)?))?", name.upper())
    if m:
        d = float(m.group(1).replace(",", "."))
        a = float(m.group(2).replace(",", "."))
        b = float(m.group(3).replace(",", ".")) if m.group(3) else None
        # M8X1.25 -> pitch; M6X1X30 -> pitch + length; M8X22 -> length
        if b is not None:
            return {"d": d, "pitch": a, "L": b}
        if a < 3:
            return {"d": d, "pitch": a}
        return {"d": d, "L": a}
    m = re.search(r"(\d+(?:[.,]\d+)?)\s*X\s*(\d+(?:[.,]\d+)?)\s*X\s*(\d+(?:[.,]\d+)?)", name.upper())
    if m:
        v = [float(x.replace(",", ".")) for x in m.groups()]
        return {"dims_printed": v, "convention": "ID x OD x thickness (catalogue text; order as printed)"}
    return None


def main():
    cats = {y: json.load(open(f"{ROOT}/parts/c8-{y}.json")) for y in (2007, 2008, 2009)}
    os.makedirs(f"{ROOT}/fiche", exist_ok=True)

    def index(cat):
        idx = defaultdict(list)
        for a in cat["assemblies"]:
            for r in a["rows"]:
                idx[(norm_slug(a["slug"]), r["ref"])].append(r["partNo"])
        return idx

    idx07, idx08 = index(cats[2007]), index(cats[2008])

    def pnset(cat):
        by = defaultdict(set); allp = set()
        for a in cat["assemblies"]:
            for r in a["rows"]:
                by[norm_slug(a["slug"])].add(r["partNo"]); allp.add(r["partNo"])
        return by, allp

    (pa07, all07), (pa08, all08) = pnset(cats[2007]), pnset(cats[2008])

    assemblies = []
    totals = defaultdict(int)
    for a in cats[2009]["assemblies"]:
        slug = a["slug"]
        ns = norm_slug(slug)
        img = os.path.basename(a["diagramLocal"][0]) if a["diagramLocal"] else None
        code = img.split("_")[1].split(".")[0] if img else slug
        diag = None
        if img:
            diag = f"fiche/{code}_{slug}_MY2008-09.jpg"
            src = os.path.join(ROOT, a["diagramLocal"][0])
            if os.path.exists(src):
                shutil.copyfile(src, os.path.join(ROOT, diag))
        aid = "a_" + re.sub(r"[^a-z0-9]+", "_", (code + "_" + slug).lower()).strip("_")
        items = []
        seen = defaultdict(int)
        for r in a["rows"]:
            ref = r["ref"]
            seen[ref] += 1
            iid = f"{aid}__r{ref.zfill(2)}" + (f"_{seen[ref]}" if seen[ref] > 1 else "")
            n = r["notes"]
            sm = applies_sm(n, ns)
            p07 = idx07.get((ns, ref), [])
            p08 = idx08.get((ns, ref), [])
            item = {
                "id": iid,
                "ref": ref,
                "partNo": r["partNo"],
                "oemName": r["oemName"],
                "qty": r["qty"],
                "fitmentNote": n,
                "appliesToSM610": sm,
                "group": group_of(slug),
                "isStandardPart": bool(STD_PREFIX.match(r["oemName"].upper())),
                "inMY2008Catalogue": r["partNo"] in pa08[ns],
                "inMY2007Catalogue": r["partNo"] in pa07[ns] or r["partNo"] in all07,
                "inMY2007SameAssembly": r["partNo"] in pa07[ns],
                "dealerPriceAUD_2026": r["dealerPriceAUD"],
                "src": {"doc": "C8-HV-2009", "url": a["sourceUrl"], "raw": a["rawFile"]},
                "verified": True,
                "verification": "parsed by script from saved dealer page HTML; spot-checked against the diagram ref numbers",
            }
            s = stdspec(r["oemName"]) if item["isStandardPart"] else None
            if s:
                item["stdSpec"] = s
            items.append(item)
            totals["rows"] += 1
            if sm:
                totals["rowsSM"] += 1
                totals["piecesSM"] += r["qty"] or 0
        assemblies.append({
            "id": aid,
            "ficheCode": code,
            "slug": slug,
            "title": a["title"],
            "group": group_of(slug),
            "diagram": diag,
            "diagramRemote": a["diagramRemote"],
            "sourceUrl": a["sourceUrl"],
            "catalogue": "C8-HV-2009",
            "appliesToSM610": not (ns.endswith("-te") or slug.startswith("graphic-te")),
            "items": items,
        })
    # copy MY2007 diagrams too
    for a in cats[2007]["assemblies"]:
        if a["diagramLocal"]:
            img = os.path.basename(a["diagramLocal"][0])
            code = img.split("_")[1].split(".")[0]
            src = os.path.join(ROOT, a["diagramLocal"][0])
            if os.path.exists(src):
                shutil.copyfile(src, os.path.join(ROOT, f"fiche/{code}_{a['slug']}_MY2007.jpg"))

    # year differences (2007 vs 2009) per normalised assembly
    diffs = []
    a07 = {norm_slug(a["slug"]): a for a in cats[2007]["assemblies"]}
    a09 = {norm_slug(a["slug"]): a for a in cats[2009]["assemblies"]}
    for ns in sorted(set(a07) | set(a09)):
        n7 = {r["partNo"]: (r["ref"], r["oemName"], r["notes"]) for r in a07[ns]["rows"]} if ns in a07 else {}
        n9 = {r["partNo"]: (r["ref"], r["oemName"], r["notes"]) for r in a09[ns]["rows"]} if ns in a09 else {}
        only7 = sorted(set(n7) - set(n9))
        only9 = sorted(set(n9) - set(n7))
        if only7 or only9:
            diffs.append({
                "assembly": ns,
                "rule": "compared by part number only (ref numbers were renumbered between catalogues)",
                "onlyMY2007": [f"ref {n7[k][0]} {k} {n7[k][1]}" + (f" [{n7[k][2]}]" if n7[k][2] else "") for k in only7],
                "onlyMY2008_09": [f"ref {n9[k][0]} {k} {n9[k][1]}" + (f" [{n9[k][2]}]" if n9[k][2] else "") for k in only9],
            })
    same0809 = all(
        [(r["ref"], r["partNo"], r["qty"]) for r in x["rows"]] == [(r["ref"], r["partNo"], r["qty"]) for r in y["rows"]]
        for x, y in zip(cats[2008]["assemblies"], cats[2009]["assemblies"])
    )

    out = {
        "bike": "Husqvarna SM 610 i.e. (Cagiva/MV Agusta-era Husqvarna Motorcycles, Cassinetta di Biandronno VA, Italy); fuel-injected 576 cc supermoto, MY2007-2009 (sister model TE 610 i.e. dual purpose shares the catalogue)",
        "modelYear": "Primary BOM: MY2009 catalogue (diagram set 051, identical to MY2008: sameRowsMY2008vsMY2009=" + str(same0809) + "). MY2007 catalogue (diagram set 047) compared in yearDifferences.",
        "catalogueSources": [
            {"id": "C8-HV-2009", "url": "https://c8software.com.au/bikeshop/huntervalley/partFinder/fiche/husqvarna/2009/te-sm-ie-610",
             "file": "raw/c8-huntervalley/2009_te-sm-ie-610/", "nature": "dealer fiche (Hunter Valley Motorsports, NSW, Australia; c8software partFinder) reproducing the Husqvarna parts catalogue 'TE-SM IE 610 2009' with exploded diagrams 051_0510xx (770x543 px)", "role": "PRIMARY BOM"},
            {"id": "C8-HV-2008", "url": "https://c8software.com.au/bikeshop/huntervalley/partFinder/fiche/husqvarna/2008/te-sm-ie-610",
             "file": "raw/c8-huntervalley/2008_te-sm-ie-610/", "nature": "dealer fiche, same diagram set 051", "role": "cross-check MY2008"},
            {"id": "C8-HV-2007", "url": "https://c8software.com.au/bikeshop/huntervalley/partFinder/fiche/husqvarna/2007/te-e-dual-purpose-sm-s-ie-610",
             "file": "raw/c8-huntervalley/2007_te-e-dual-purpose-sm-s-ie-610/", "nature": "dealer fiche 'TE-E DUAL PURPOSE - SM-S IE 610 2007', diagram set 047", "role": "MY2007 (first i.e. year) cross-reference"},
            {"id": "C8-HV-2005/2006", "url": "https://c8software.com.au/bikeshop/huntervalley/partFinder/fiche/husqvarna/2006/te-e-dual-purpose-sm-s-610",
             "file": "raw/c8-huntervalley/2006_te-e-dual-purpose-sm-s-610.index.html", "nature": "index only: carburettor (Keihin) SM 610 S - not this bike", "role": "distinguish carb model"},
        ],
        "partNumberConventions": {
            "format": "9-character Cagiva/Husqvarna part numbers, e.g. 8000A5251, 8B0081645. A leading 8A/8B/8C... prefix on an otherwise identical number marks a variant/supersession of the same base (e.g. 8A0080668 seat +0.03 mm, 8B0080668 seat +0.06 mm; 8000B1867 / 8B00B1867 ECU variants). Standard hardware uses 60N/61N/62N/Z00/U00 prefixes.",
            "fitmentNote": "the dealer 'Notes' column: SM / TE applicability, body colour (SM GREY, SM BLACK, SM WHITE, RED...), market (SM EUR, SM EUR 22 KW, SM USA, SM AUS, SM JPN), 'FULL POWER', 'IN ALTERNATIVE', sizes (23/25/26/28 MM shims or spacers)",
            "qty": "dealer column '# On Img' = quantity of that part on the bike (dealer note)",
            "colour": "Husqvarna does not use a colour suffix in the part number; colour variants are separate part numbers distinguished only in the Notes column (see colours.json)",
        },
        "yearDifferences": {"MY2008_vs_MY2009_identical": same0809, "MY2007_vs_MY2008_09": diffs},
        "assemblies": assemblies,
        "totals": {
            "assemblies": len(assemblies),
            "rows": totals["rows"],
            "rowsApplyingToSM610": totals["rowsSM"],
            "piecesSM610_sumQty": totals["piecesSM"],
            "uniquePartNumbers": len({i["partNo"] for a in assemblies for i in a["items"]}),
        },
        "verification": "Parsed by _scripts/parse_c8.py from saved HTML; MY2008 vs MY2009 compared row by row; see VERIFICATION notes in SOURCES.md.",
        "caveat": "The dealer site states that some descriptive content may be machine-processed; part numbers, refs and quantities come from the catalogue tables. Prices are 2026 dealer retail prices (AUD) and only indicate availability.",
    }
    json.dump(out, open(f"{ROOT}/parts.json", "w"), indent=1, ensure_ascii=False)
    print(out["totals"], "same0809", same0809, "diff assemblies", len(diffs))


if __name__ == "__main__":
    main()
