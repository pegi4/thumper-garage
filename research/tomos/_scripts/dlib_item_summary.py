#!/usr/bin/env python3
"""Summarise saved dlib.si item details pages + OCR text (untrusted). Run with python3 -I.
usage: dlib_item_summary.py <items_dir>
Prints: id | title | year/date field | source library | file sizes | model-name hits in OCR text
"""
import html
import os
import re
import sys

MODELS = [
    "Colibri", "T 12", "T12", "T 14", "14 TL", "14TL", "15 SL", "15SL", "15 SLC", "Sprint", "Electronic", "APN",
    "Automatic", "A3", "A 3", "BT 50", "BT50", "AT 50", "ATX", "NTX", "CTX", "Cross", "Junior", "Senior", "PTT",
    "Galeb", "SG 250", "250 SG", "175", "Targa", "Alpino", "Flexer", "Norton", "Laura", "Mosco", "Scooter",
    "UMO", "Husqvarna", "Tricikel", "TS 50", "TX 50", "S 1", "Racing", "Bullet", "Mobi",
]

d = sys.argv[1]
for fn in sorted(os.listdir(d)):
    if not fn.endswith(".details.html"):
        continue
    iid = fn.split(".")[0]
    t = open(os.path.join(d, fn), encoding="utf-8", errors="replace").read()
    t = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", t)
    txt = html.unescape(re.sub(r"<[^>]+>", "\n", t))
    lines = [l.strip() for l in txt.split("\n") if l.strip()]
    def after(label):
        for i, l in enumerate(lines):
            if l.lower() == label.lower() and i + 1 < len(lines):
                return lines[i + 1]
        return ""
    title = after("Naslov") or after("Title")
    leto = after("Leto") or after("Year")
    opis = after("Opis") or after("Description")
    zalo = after("Založnik") or after("Publisher")
    ocr = ""
    p = os.path.join(d, iid + ".txt")
    if os.path.exists(p):
        ocr = open(p, encoding="utf-8", errors="replace").read()
    hits = sorted({m for m in MODELS if re.search(r"\b" + re.escape(m) + r"\b", ocr, flags=re.I)})
    yrs = sorted(set(re.findall(r"\b(19[5-9]\d)\b", ocr)))
    print(f"{iid}\t{title[:40]}\t{leto}\t{opis[:60]}\t{zalo[:30]}\tocr={len(ocr)}\tmodels={','.join(hits)}\tyears={','.join(yrs[:8])}")
