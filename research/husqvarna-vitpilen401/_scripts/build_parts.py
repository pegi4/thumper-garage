#!/usr/bin/env python3
"""Build parts.json for the Husqvarna Vitpilen 401 from parsed dealer-fiche tables (parts/c8-<site>-<year>-<model>.json).

Run: python3 -I _scripts/build_parts.py   (after _scripts/parse_c8.py)
Three primary BOMs, one per distinct catalogue generation:
  MY2018 (Gen 1 Euro 4, diagram codes 1828xxxxx)       base for 2018-2019, cross-check: Hunter Valley 2018 (independent site)
  MY2020 (Gen 1 facelift Euro 4/5, diagram codes 2028xxxxx) base for 2020-2023, cross-check: WCM 2023
  MY2024 (Gen 2 399 cc, diagram codes 24A61xxxxx)        base for 2024+,     cross-check: Hunter Valley 2025 (partial)
Svartpilen 401 differences are computed against the same-year Vitpilen catalogue.
Diagrams are copied into fiche/<ficheCode>_<slug>_MY<year>.png.
"""
import json
import os
import re
import shutil
from collections import defaultdict

ROOT = "/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401"


def load(name):
    p = f"{ROOT}/parts/{name}.json"
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else None


CATS = {
    "C8-WCM-2018-VIT": load("c8-wcm-2018-vitpilen-401-eu"),
    "C8-HV-2018-VIT": load("c8-hv-2018-vitpilen-401-eu"),
    "C8-WCM-2020-VIT": load("c8-wcm-2020-vitpilen-401-eu"),
    "C8-WCM-2023-VIT": load("c8-wcm-2023-vitpilen-401-eu"),
    "C8-WCM-2024-VIT": load("c8-wcm-2024-vitpilen-401-eu"),
    "C8-HV-2025-VIT": load("c8-hv-2025-vitpilen-401-eu"),
    "C8-WCM-2018-SVA": load("c8-wcm-2018-svartpilen-401-eu"),
    "C8-WCM-2024-SVA": load("c8-wcm-2024-svartpilen-401-eu"),
}
PRIMARY = [  # (catalogue id, years it stands for, generation, cross-check id)
    ("C8-WCM-2018-VIT", "2018-2019", 1, "C8-HV-2018-VIT"),
    ("C8-WCM-2020-VIT", "2020-2023", 1, "C8-WCM-2023-VIT"),
    ("C8-WCM-2024-VIT", "2024-2026", 2, "C8-HV-2025-VIT"),
]

GROUP_RULES = [  # (regex on slug, group) - DATA-MODEL §4.3 default mapping
    (r"exhaust", "exhaust"), (r"air-filter|throttle-body|fuel-pump|evaporative|tank-seat", "fuel"),
    (r"cylinder|crankshaft|balancer|valve-drive|timing|engine-case|clutch-cover|lubricating|water-pump", "engine"),
    (r"cooling", "cooling"), (r"clutch|transmission|shifting|electric-starter", "drivetrain"),
    (r"wiring|battery|ignition|lighting|instruments|abs|antiblock", "electrical"),
    (r"front-fork|triple-clamp", "front"), (r"swing-arm|shock", "rear"), (r"wheel", "wheels"),
    (r"brake", "brakes"), (r"handlebar|footpeg|side-center-stand", "controls"),
    (r"mask-fenders|cover|side-trim|seperate-enclosure", "bodywork"), (r"frame", "frame"),
]


def group_of(slug):
    for rx, g in GROUP_RULES:
        if re.search(rx, slug):
            return g
    return "hardware"


STD_NAME = re.compile(r"^(SCREW|BOLT|NUT|WASHER|O-RING|O RING|SPRING PIN|PIN|CIRCLIP|SNAP RING|BALL BEARING|BEARING|NEEDLE|SHAFT SEAL|OIL SEAL|CLIP|HOSE CLAMP|CLAMP|SPACER|BUSH|GROMMET|DOWEL|PLUG|STUD|HEX|HH |HEXAGON|CAP HD|COUNTERSUNK|LENS HEAD|CHEESE|ALLEN|SELF LOCKING|FLANGED NUT|COLLAR BUSHING|SHAPE DISC|RETAINING|SEALING RING|TORX)", re.I)


def split_colour(pn):
    """KTM/Husqvarna: 11-digit core (or letter + 11 digits for the Bajaj-built Gen 2 'A6...' numbers) + optional
    colour/version suffix (ABB, JAA, 030/033 black, C1 ...). Numbers starting with 0 (DIN/ISO) or J (standard
    hardware) and short WP numbers carry no suffix."""
    if pn.startswith(("0", "J")) or len(pn) <= 11:
        return pn, None
    m = re.match(r"^(\d{11}|A\d{11})([A-Z0-9]{1,3})$", pn)
    if m:
        return m.group(1), m.group(2)
    return pn, None


def stdspec(name):
    u = name.upper().replace(",", ".")
    m = re.search(r"M(\d+(?:\.\d+)?)\s*X\s*(\d+(?:\.\d+)?)(?:\s*X\s*L?\s*(\d+(?:\.\d+)?))?", u)
    if m:
        d = float(m.group(1)); a = float(m.group(2)); b = float(m.group(3)) if m.group(3) else None
        if b is not None:
            return {"kind": "screw", "d": d, "pitch": a, "L": b}
        return {"kind": "screw", "d": d, "pitch": a} if a < 3 else {"kind": "screw", "d": d, "L": a}
    m = re.search(r"(\d+(?:\.\d+)?)\s*X\s*(\d+(?:\.\d+)?)\s*X\s*(\d+(?:\.\d+)?)(?:\s*X\s*(\d+(?:\.\d+)?))?", u)
    if m:
        return {"kind": "dims", "dims_printed": [float(x) for x in m.groups() if x], "convention": "as printed (usually ID x OD x thickness)"}
    m = re.search(r"\bDIA\.?\s*(\d+(?:\.\d+)?)", u) or re.search(r"\bD=(\d+(?:\.\d+)?)", u)
    if m:
        return {"kind": "diameter", "d": float(m.group(1))}
    m = re.search(r"\bM(\d+)\b", u)
    if m:
        return {"kind": "thread", "d": float(m.group(1))}
    return None


def fiche_code(a):
    if not a["diagramLocal"]:
        return re.sub(r"[^a-z0-9]", "", a["slug"])[:12]
    return os.path.splitext(os.path.basename(a["diagramLocal"][0]))[0].split("-")[0].lower()


def pnsets(cat):
    by = defaultdict(set); allp = set(); rows = defaultdict(list)
    if not cat:
        return by, allp, rows
    for a in cat["assemblies"]:
        for r in a["rows"]:
            by[a["slug"]].add(r["partNo"]); allp.add(r["partNo"]); rows[a["slug"]].append(r)
    return by, allp, rows


def main():
    os.makedirs(f"{ROOT}/fiche", exist_ok=True)
    assemblies, totals, xchecks = [], defaultdict(int), {}
    for cid, years, gen, xid in PRIMARY:
        cat = CATS[cid]
        year = cat["year"]
        xby, xall, xrows = pnsets(CATS[xid])
        xc = {"crossCheck": xid, "assembliesCompared": 0, "rowsCompared": 0, "rowsSamePartNo": 0, "assembliesMissingInCrossCheck": [], "differences": []}
        for a in cat["assemblies"]:
            slug = a["slug"]
            code = fiche_code(a)
            diag = None
            if a["diagramLocal"]:
                ext = os.path.splitext(a["diagramLocal"][0])[1]
                diag = f"fiche/{code}_{slug}_MY{year}{ext}"
                src = os.path.join(ROOT, a["diagramLocal"][0])
                if os.path.exists(src):
                    shutil.copyfile(src, os.path.join(ROOT, diag))
                else:
                    diag = None
            aid = "a_" + re.sub(r"[^a-z0-9]+", "_", f"{code}_{slug}".lower()).strip("_")
            # cross-check: same assembly slug in the other catalogue; compare (ref, partNo) multiset
            if CATS[xid]:
                if slug in xrows:
                    xc["assembliesCompared"] += 1
                    mine = sorted((r["ref"], r["partNo"]) for r in a["rows"])
                    other = sorted((r["ref"], r["partNo"]) for r in xrows[slug])
                    xc["rowsCompared"] += len(mine)
                    oset = set(other)
                    xc["rowsSamePartNo"] += sum(1 for m in mine if m in oset)
                    if mine != other:
                        xc["differences"].append({"assembly": slug,
                                                  f"only{cid}": [f"ref {r} {p}" for r, p in sorted(set(mine) - oset)],
                                                  f"only{xid}": [f"ref {r} {p}" for r, p in sorted(oset - set(mine))]})
                else:
                    xc["assembliesMissingInCrossCheck"].append(slug)
            items, seen = [], defaultdict(int)
            byref = defaultdict(list)
            for r in a["rows"]:
                byref[r["ref"]].append(r["partNo"])
            for r in a["rows"]:
                ref = r["ref"]
                seen[ref] += 1
                base, suf = split_colour(r["partNo"])
                iid = f"{aid}__r{ref.zfill(2)}" + (f"_{(suf or str(seen[ref])).lower()}" if len(byref[ref]) > 1 else "")
                if iid in {i["id"] for i in items}:
                    iid += f"_{seen[ref]}"
                std = r["partNo"].startswith(("0", "J")) or bool(STD_NAME.match(r["oemName"]))
                note = r["notes"]
                appl = {"years": years, "model": "Vitpilen 401"}
                if note and re.search(r"only for Svartpilen", note, re.I):
                    appl["model"] = "Svartpilen 401 only (listed in the Vitpilen fiche)"
                item = {
                    "id": iid, "ref": ref, "partNo": r["partNo"], "partNoBase": base, "colourSuffix": suf,
                    "oemName": r["oemName"], "qty": r["qty"],
                    "qtySource": "dealer column '# On Img' (times the item appears on the diagram), not a verified per-vehicle quantity",
                    "fitmentNote": note, "applicability": appl, "group": group_of(slug), "isStandardPart": std,
                    "dealerPriceAUD_2026": r["dealerPriceAUD"],
                    "src": {"doc": cid, "url": a["sourceUrl"], "raw": a["rawFile"]},
                    "verified": True,
                    "verification": "parsed by script from saved dealer page HTML (ref, part number, name, '# On Img' cells)",
                }
                if CATS[xid] and slug in xrows:
                    item["inCrossCheckCatalogue"] = r["partNo"] in xby[slug]
                s = stdspec(r["oemName"]) if std or re.search(r"DIA|M\d", r["oemName"], re.I) else None
                if s:
                    item["stdSpec"] = s
                items.append(item)
                totals["rows"] += 1
                totals["pieces_sumOnImg"] += r["qty"] or 0
            totals["assemblies"] += 1
            alts = [{"id": f"{aid}__r{ref.zfill(2)}", "members": [i["id"] for i in items if i["ref"] == ref],
                     "axis": "colour" if len({split_colour(p)[0] for p in pns}) == 1 else "variant/alternative"}
                    for ref, pns in byref.items() if len(pns) > 1]
            assemblies.append({
                "id": aid, "ficheCode": code, "slug": slug, "title": a["title"], "group": group_of(slug),
                "generation": gen, "modelYears": years, "diagram": diag, "diagramRemote": a["diagramRemote"],
                "sourceUrl": a["sourceUrl"], "catalogue": cid, "alternativeGroups": alts, "items": items,
            })
        xchecks[cid] = xc

    # year-to-year differences (by part number per assembly slug)
    def diff(c1, c2):
        b1, _, r1 = pnsets(CATS[c1]); b2, _, r2 = pnsets(CATS[c2])
        out = []
        for slug in sorted(set(r1) | set(r2)):
            n1 = {r["partNo"]: (r["ref"], r["oemName"], r["notes"]) for r in r1.get(slug, [])}
            n2 = {r["partNo"]: (r["ref"], r["oemName"], r["notes"]) for r in r2.get(slug, [])}
            o1, o2 = sorted(set(n1) - set(n2)), sorted(set(n2) - set(n1))
            if o1 or o2:
                f = lambda n, k: f"ref {n[k][0]} {k} {n[k][1]}" + (f" [{n[k][2]}]" if n[k][2] else "")
                out.append({"assembly": slug, "onlyIn_" + c1: [f(n1, k) for k in o1], "onlyIn_" + c2: [f(n2, k) for k in o2],
                            **({"note": "assembly present in only one catalogue"} if not n1 or not n2 else {})})
        return out

    year_diffs = {
        "MY2018_vs_MY2020": diff("C8-WCM-2018-VIT", "C8-WCM-2020-VIT"),
        "MY2020_vs_MY2023": diff("C8-WCM-2020-VIT", "C8-WCM-2023-VIT"),
        "MY2024_vs_MY2025_partial": diff("C8-WCM-2024-VIT", "C8-HV-2025-VIT") if CATS["C8-HV-2025-VIT"] else None,
    }
    sibling = {}
    for vit, sva in [("C8-WCM-2018-VIT", "C8-WCM-2018-SVA"), ("C8-WCM-2024-VIT", "C8-WCM-2024-SVA")]:
        if CATS[sva]:
            d = diff(vit, sva)
            sibling[f"{vit}_vs_{sva}"] = {"assembliesInSvartpilenCatalogue": len(CATS[sva]["assemblies"]),
                                           "note": "only assemblies fetched for the Svartpilen are compared (assemblies missing on one side are flagged)",
                                           "differences": d}
        else:
            sibling[f"{vit}_vs_{sva}"] = None

    # unique part numbers / colour suffix census
    pnu, sufs = set(), defaultdict(set)
    for a in assemblies:
        for i in a["items"]:
            pnu.add(i["partNo"])
            if i["colourSuffix"]:
                sufs[i["colourSuffix"]].add(f"{i['partNo']} {i['oemName']} ({a['catalogue']})")
    totals["uniquePartNumbers"] = len(pnu)
    totals["pieces_sumOnImg_note"] = "sum of '# On Img' over all three BOMs - not a true piece count"

    def src_entry(cid, role):
        c = CATS[cid]
        if not c:
            return None
        return {"id": cid, "url": c["indexUrl"], "file": os.path.dirname(c["assemblies"][0]["rawFile"]) + "/", "nature": c["catalogue"],
                "assemblies": len(c["assemblies"]), "rows": sum(len(a["rows"]) for a in c["assemblies"]), "role": role}

    out = {
        "bike": "Husqvarna Vitpilen 401 (KTM-group, built by Bajaj Auto, Chakan, India); Gen 1 373 cc 2018-2023, Gen 2 399 cc 2024+",
        "modelYear": "Three primary BOMs: MY2018 (stands for 2018-2019), MY2020 (2020-2023 facelift: new exhaust part numbers, cast-in-cat pipe, black silencer, new bodywork codes), MY2024 (Gen 2). 2019, 2021, 2022 catalogues were not fetched (see VERIFICATION.md).",
        "catalogueSources": [x for x in [
            src_entry("C8-WCM-2018-VIT", "PRIMARY BOM 2018-2019"),
            src_entry("C8-HV-2018-VIT", "independent second dealer site, cross-check of MY2018"),
            src_entry("C8-WCM-2020-VIT", "PRIMARY BOM 2020-2023"),
            src_entry("C8-WCM-2023-VIT", "cross-check MY2023 vs MY2020"),
            src_entry("C8-WCM-2024-VIT", "PRIMARY BOM Gen 2 2024+"),
            src_entry("C8-HV-2025-VIT", "partial MY2025 cross-check (Hunter Valley pages hide some rows; fetch incomplete)"),
            src_entry("C8-WCM-2018-SVA", "Svartpilen 401 2018 sibling comparison"),
            src_entry("C8-WCM-2024-SVA", "Svartpilen 401 2024 sibling comparison"),
        ] if x],
        "partNumberConventions": {
            "format": "KTM-group 11-digit numbers (e.g. 28505083000; first 3 digits = model family 285 = Vit/Svartpilen 401 MY18, 281/286 = MY20+, 963/A61 = Gen 2) + optional colour/version suffix: ABB/ABA ceramic white, CCB blue-black 'moonshine', BGA/BG adventure silver, KDA/KDB dark galvano, JAA beige-gray (bronze) wheels, 030/30/033 black, C1 production variant of frames/swingarms. Gen 2 Bajaj-sourced numbers 'A6' + 10 digits. 'J...' and DIN/ISO numbers starting with 0 = standard hardware.",
            "suffixRule": "partNoBase = 11-digit core (or A + 11 digits); colourSuffix = remaining 1-3 characters (see split_colour in _scripts/build_parts.py)",
            "qty": "dealer column '# On Img' = how many times the item appears on the exploded diagram; it equals the per-vehicle quantity for most rows but is not guaranteed",
            "fitmentNote": "dealer 'Notes' column: 'only for Vitpilen' / 'only for Svartpilen', 'with decal', rim make (Akront / Excel)",
        },
        "colourSuffixCensus": {k: sorted(v) for k, v in sorted(sufs.items())},
        "yearDifferences": year_diffs,
        "siblingDifferences": sibling,
        "assemblies": assemblies,
        "totals": dict(totals),
        "verification": {"summary": "Parsed by _scripts/parse_c8.py from saved HTML; each primary BOM cross-checked against a second catalogue (independent site for MY2018, next model year for MY2020/MY2024).",
                         "crossChecks": xchecks},
        "caveat": "Dealer fiche reproductions (c8software partFinder) of the KTM/Husqvarna spare-parts catalogue. Part numbers, refs and diagram counts come from the catalogue tables; prices are 2026 dealer retail (AUD) and only indicate availability. The official spare-parts finder (dealerhub web component) was not used.",
    }
    json.dump(out, open(f"{ROOT}/parts.json", "w"), indent=1, ensure_ascii=False)
    print(json.dumps(out["totals"]))
    for k, v in xchecks.items():
        print(k, {kk: (vv if not isinstance(vv, list) else len(vv)) for kk, vv in v.items()})
    print({k: (len(v) if v else v) for k, v in year_diffs.items()})
    print({k: (len(v["differences"]) if v else v) for k, v in sibling.items()})


if __name__ == "__main__":
    main()
