"""Digitise the F 900 R/XR (black) power and torque curves from the BMW press-kit 2019 chart
(page 36, embedded 518x757 image). Gridlines are found from white (223+) pixel columns/rows inside
the grey (191) plot area. Axis labels: x 2000..10000 rpm every 1000; left 0..85 kW every 5;
right torque 60..150 Nm, 10 Nm per 2 kW gridlines (60 Nm at 0 kW line, 150 Nm at 75 kW line? -> checked below).
Usage: python3 -I digitise_presskit_curve.py <png> <out.json>"""
import sys, json
from PIL import Image
import numpy as np
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
g = im.mean(axis=2)
H, W = g.shape
# plot area: rows/cols where background ~191 dominates
bg = (np.abs(g - 191) < 3)
cols = np.where(bg.sum(axis=0) > 200)[0]; rows = np.where(bg.sum(axis=1) > 150)[0]
x0, x1, y0, y1 = cols.min(), cols.max(), rows.min(), rows.max()
# gridlines: columns inside plot area that are mostly white (>215)
wh = g > 215
vcols = [x for x in range(x0, x1 + 1) if wh[y0:y1, x].mean() > 0.5]
hrows = [y for y in range(y0, y1 + 1) if wh[y, x0:x1].mean() > 0.5]
def groups(v):
    out = []; cur = [v[0]]
    for a in v[1:]:
        if a - cur[-1] <= 1: cur.append(a)
        else: out.append(sum(cur) / len(cur)); cur = [a]
    out.append(sum(cur) / len(cur)); return out
vg = groups(vcols); hg = groups(hrows)
# plot frame: left edge = 2000 rpm, right edge (x1+1) = 10000 rpm; bottom edge = 0 kW, top = 85 kW
xl, xr = x0 - 0.5, x1 + 0.5
yb, yt = y1 + 0.5, y0 - 0.5
rpm = lambda x: 2000 + (x - xl) / (xr - xl) * 8000
kw = lambda y: (yb - y) / (yb - yt) * 85
# right axis: 60 Nm at 0 kW, 150 Nm at ~79.4 kW? read from labels: 60 at bottom, 70 at 10.5 kW ...
# label positions on the right axis (from rendered image): 60 at bottom edge, 150 at y of label "150".
dark = g < 70  # black curve (F 900 R/XR); F 850 GS is mid-grey (~120), F 800 R light (~220)
res = {'frame_px': [float(xl), float(yt), float(xr), float(yb)], 'vgrid_px': vg, 'hgrid_px': hg,
       'vgrid_rpm': [round(rpm(x)) for x in vg], 'hgrid_kW': [round(kw(y), 2) for y in hg], 'columns': []}
for x in range(int(x0) + 1, int(x1)):
    ys = np.where(dark[int(y0):int(y1), x])[0] + int(y0)
    if len(ys) == 0: continue
    # split into runs
    runs = []; cur = [ys[0]]
    for a in ys[1:]:
        if a - cur[-1] <= 1: cur.append(a)
        else: runs.append(cur); cur = [a]
    runs.append(cur)
    res['columns'].append({'x': x, 'rpm': round(rpm(x), 1), 'runs_px': [[int(r[0]), int(r[-1])] for r in runs]})
json.dump(res, open(sys.argv[2], 'w'), indent=0)
print('frame', res['frame_px']); print('vgrid rpm', res['vgrid_rpm']); print('hgrid kW', res['hgrid_kW'])
