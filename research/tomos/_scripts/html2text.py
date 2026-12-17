#!/usr/bin/env python3
"""Plain-text dump of a downloaded (untrusted) HTML file. Run with python3 -I.
usage: html2text.py <file> [encoding]
"""
import html
import re
import sys

path = sys.argv[1]
enc = sys.argv[2] if len(sys.argv) > 2 else "utf-8"
raw = open(path, "rb").read().decode(enc, errors="replace")
raw = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", raw)
raw = re.sub(r"(?i)<br\s*/?>|</(p|div|tr|li|h\d|td|th)>", "\n", raw)
raw = re.sub(r"<[^>]+>", " ", raw)
raw = html.unescape(raw)
raw = re.sub(r"[ \t\r\xa0]+", " ", raw)
raw = re.sub(r"\n\s*\n+", "\n", raw)
sys.stdout.write(raw.strip() + "\n")
