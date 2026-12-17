#!/usr/bin/env python3
"""Parse saved Hunter Valley Motorsports (c8software) Husqvarna fiche pages into JSON.

Run with:  python3 -I _scripts/parse_c8.py
Reads   raw/c8-huntervalley/<year>_<model>/<assembly>.html (untrusted data, parsed as text only)
Writes  parts/c8-<site>-<year>-<model>.json (site = hv | wcm)
"""
import html
import json
import os
import re
import sys

ROOT = "/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401"
SITES = {
    # site key: (raw dir, fiche base URL, image host, catalogue label)
    "hv": ("raw/c8-huntervalley", "https://c8software.com.au/bikeshop/huntervalley/partFinder/fiche/husqvarna", "https://c8software.com.au",
           "Hunter Valley Motorsports / c8software partFinder"),
    "wcm": ("raw/c8-wcm", "https://westcoastmotorcycles.com.au/partFinder/fiche/husqvarna", "https://westcoastmotorcycles.com.au",
            "West Coast Motorcycles / c8software partFinder"),
}
OUT = os.path.join(ROOT, "parts")


def clean(s):
    s = re.sub(r"<[^>]+>", " ", s)
    return html.unescape(re.sub(r"\s+", " ", s)).strip()


def parse_page(path):
    s = open(path, encoding="utf-8", errors="replace").read()
    title = re.search(r"<title>(.*?)</title>", s, re.S)
    title = clean(title.group(1)) if title else ""
    img = re.findall(r'src="((?:/bikeshop/huntervalley)?/img/fiche/[^"]+)"', s)
    # popup notes per data-line
    notes = {}
    for m in re.finditer(r'<div class="partpopup" data-line="(\d+)">(.*?)<div class="footer"', s, re.S):
        n = re.search(r'<li class="notes"><h4>Notes</h4><div>(.*?)</div>', m.group(2), re.S)
        if n:
            notes[m.group(1)] = clean(n.group(1))
    rows = []
    tbl = s.split('id="partlist"', 1)
    if len(tbl) < 2:
        return title, img, rows
    body = tbl[1].split("</table>", 1)[0]
    for m in re.finditer(r'<tr data-line="(\d+)" data-part="([^"]*)"[^>]*>(.*?)</tr>', body, re.S):
        line, dpart, tr = m.groups()
        tds = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
        if len(tds) < 8:
            continue
        ref = clean(tds[0])
        pn = clean(tds[1])
        desc = clean(tds[2])
        qtxt = clean(tds[4])
        q = re.match(r"x(\d+)", qtxt)
        price = clean(tds[6])
        note_td = clean(tds[7])
        rows.append({
            "ref": ref,
            "partNo": pn,
            "oemName": desc,
            "qty": int(q.group(1)) if q else None,
            "qtyRaw": qtxt,
            "notes": notes.get(line) or note_td or None,
            "dealerPriceAUD": float(price) if re.match(r"^\d+(\.\d+)?$", price) else None,
            "dataLine": line,
        })
    return title, img, rows


def main():
    os.makedirs(OUT, exist_ok=True)
    for site, (rawrel, BASE, HOST, label) in SITES.items():
        RAW = os.path.join(ROOT, rawrel)
        if os.path.isdir(RAW):
            run_site(site, RAW, rawrel, BASE, HOST, label)


def run_site(site, RAW, rawrel, BASE, HOST, label):
    for d in sorted(os.listdir(RAW)):
        p = os.path.join(RAW, d)
        if not os.path.isdir(p):
            continue
        year, model = d.split("_", 1)
        assemblies = []
        for f in sorted(os.listdir(p)):
            if not f.endswith(".html"):
                continue
            slug = f[:-5]
            title, img, rows = parse_page(os.path.join(p, f))
            atitle = title.split(" - ")[-1].strip() if title else slug
            assemblies.append({
                "slug": slug,
                "title": atitle,
                "pageTitle": title,
                "sourceUrl": f"{BASE}/{year}/{model}/{slug}",
                "rawFile": f"{rawrel}/{d}/{f}",
                "diagramRemote": [HOST + i for i in img],
                "diagramLocal": [f"{rawrel}/{d}/img/{os.path.basename(i)}" for i in img],
                "rows": rows,
            })
        out = {
            "catalogue": f"Husqvarna {year} {model} (dealer fiche reproduction, {label})",
            "site": site,
            "year": int(year),
            "modelSlug": model,
            "indexUrl": f"{BASE}/{year}/{model}",
            "assemblies": assemblies,
            "totals": {"assemblies": len(assemblies), "rows": sum(len(a["rows"]) for a in assemblies)},
        }
        fn = os.path.join(OUT, f"c8-{site}-{year}-{model}.json")
        json.dump(out, open(fn, "w"), indent=1, ensure_ascii=False)
        print(fn, out["totals"])


if __name__ == "__main__":
    sys.exit(main())
