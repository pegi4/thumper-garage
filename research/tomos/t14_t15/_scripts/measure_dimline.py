"""Find long horizontal lines (dimension arrows, ground lines) in a scanned drawing.
usage: python3 -I measure_dimline.py <image> [minfrac=0.12] -> prints rows having >=1 dark run longer than minfrac*W (merged across 1-3 px rows)"""
import sys
from PIL import Image
import numpy as np
im = Image.open(sys.argv[1]).convert('L'); a = np.asarray(im); H, W = a.shape
minfrac = float(sys.argv[2]) if len(sys.argv) > 2 else 0.12
out = []
for y in range(H):
    row = a[y] < 150
    d = np.diff(np.concatenate([[0], row.astype(int), [0]]))
    st = np.where(d == 1)[0]; en = np.where(d == -1)[0]
    runs = [(s, e) for s, e in zip(st, en) if e - s >= minfrac * W]
    if runs: out.append((y, runs))
prev = -10
for y, runs in out:
    if y - prev > 2: print(y, [(int(s), int(e), int(e - s)) for s, e in runs])
    prev = y
print('size', W, H)
