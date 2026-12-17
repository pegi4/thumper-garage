#!/usr/bin/env python3
"""Find x-centres of the dark tick-label glyph clusters in a horizontal band (for axis calibration).
Usage: python3 -I dyno_labels.py <image> <y0> <y1> <x0> <x1>"""
import sys
import numpy as np
from PIL import Image
img, y0, y1, x0, x1 = sys.argv[1], *map(int, sys.argv[2:6])
a = np.asarray(Image.open(img).convert('RGB')).astype(int)[y0:y1, x0:x1]
dark = (a.sum(axis=2) < 250).any(axis=0)
runs = []; s = None
for i, d in enumerate(dark):
    if d and s is None: s = i
    if not d and s is not None: runs.append((s + x0, i - 1 + x0)); s = None
# merge runs closer than 6 px (multi-digit labels)
m = []
for r in runs:
    if m and r[0] - m[-1][1] < 8: m[-1] = (m[-1][0], r[1])
    else: m.append(r)
print([(r, (r[0] + r[1]) / 2) for r in m])
