#!/usr/bin/env python3
"""Fit wheel centres in a side-view photo from the dark tyre silhouette inside a search box.
Usage: python3 -I wheel_fit.py <img> x0,y0,x1,y1 [x0,y0,x1,y1 ...]
For each box: leftmost/rightmost/topmost/bottommost dark pixel (sum RGB < thr) -> centre and diameters."""
import sys
import numpy as np
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA')
bg = Image.new('RGBA', im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
a = np.asarray(bg.convert('RGB')).astype(int)
dark = a.sum(axis=2) < 150
for box in sys.argv[2:]:
    x0, y0, x1, y1 = map(int, box.split(','))
    sub = dark[y0:y1, x0:x1]
    cols = np.nonzero(sub.sum(axis=0) > 3)[0]; rows = np.nonzero(sub.sum(axis=1) > 3)[0]
    L, R, T, B = x0 + cols.min(), x0 + cols.max(), y0 + rows.min(), y0 + rows.max()
    print(box, 'L,R,T,B', L, R, T, B, 'centre', (L + R) / 2, (T + B) / 2, 'dx', R - L, 'dy', B - T)
