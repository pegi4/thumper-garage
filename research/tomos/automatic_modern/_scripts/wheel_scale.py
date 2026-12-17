#!/usr/bin/env python3
"""Estimate px height of the front & rear tyre in studio photos (white background), to derive mm/px.
usage: python3 -I wheel_scale.py out.json img1.jpg img2.jpg ...   (reads images only)"""
import sys, json
from PIL import Image
import numpy as np
res = {}
for f in sys.argv[2:]:
    im = np.asarray(Image.open(f).convert('L')).astype(int)
    H, Wd = im.shape
    dark = im < 70
    out = {}
    for side, (x0, x1) in (('front', (int(Wd*0.55), Wd)), ('rear', (0, int(Wd*0.45)))):
        sub = dark[:, x0:x1]
        rows = np.where(sub.any(axis=1))[0]
        if not len(rows): continue
        bottom = rows.max()
        # contact column(s): dark pixels in the lowest 3 rows
        cols = np.where(sub[bottom-2:bottom+1].any(axis=0))[0]
        cx = int(np.median(cols)) + x0
        col = dark[:, cx]
        # walk up from bottom: tyre (dark) -> rim/hub/spokes (mixed) -> tyre top (dark) -> background (bright, im>235) run
        y = bottom
        while y > 0 and col[y]: y -= 1
        t_bottom = bottom - y
        # tyre top = last dark px before a bright run >= 30 px, with a dark run >= 15 px within 40 px below it
        prof = im[:, cx]; top = None
        yy = y
        while yy > 31:
            if (prof[yy-30:yy] > 235).all():
                win = col[yy:yy+40]
                run = best = 0
                for v in win:
                    run = run + 1 if v else 0; best = max(best, run)
                if best >= 15 and (bottom - yy) > 0.15 * H:
                    top = yy
                    while top < bottom and not col[top]: top += 1
                    break
            yy -= 1
        if top is None: continue
        out[side] = dict(x=cx, y_bottom=int(bottom), y_top=int(top), px=int(bottom-top), tyre_wall_px=int(t_bottom))
    res[f] = out
json.dump(res, open(sys.argv[1], 'w'), indent=1)
for k, v in res.items(): print(k.split('/')[-1], {s: d['px'] for s, d in v.items()})
