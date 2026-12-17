#!/usr/bin/env python3
"""Find candidate grid lines in a dyno-chart image (columns/rows with many dark pixels).
Usage: python3 -I dyno_grid.py <image>"""
import sys
import numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
dark = (a.sum(axis=2) < 300) & (np.ptp(a, axis=2) < 40)
H, W = dark.shape
cols = dark.sum(axis=0); rows = dark.sum(axis=1)
print('W,H', W, H)
print('cols', [(i, int(c)) for i, c in enumerate(cols) if c > H * 0.25])
print('rows', [(i, int(c)) for i, c in enumerate(rows) if c > W * 0.25])
