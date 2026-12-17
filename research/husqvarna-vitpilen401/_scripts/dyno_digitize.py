#!/usr/bin/env python3
"""Digitise the two published rear-wheel dyno charts (Dynojet) by colour tracking.
Run: python3 -I _scripts/dyno_digitize.py   -> writes text/dyno-digitised.json
Axis calibration = linear least-squares fit of tick-label centres (x) and grid lines (y),
found with dyno_labels.py / dyno_grid.py. Accuracy ~ +/-0.4 hp, +/-0.4 lb-ft, +/-40 rpm (line width)."""
import json, os
import numpy as np
from PIL import Image
ROOT = '/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401'
def fit(px, val):
    k, b = np.polyfit(px, val, 1); return lambda p: k * p + b, (lambda v: (v - b) / k)
CHARTS = {
 'gen1_2018_motorcyclist': dict(
    file='raw/web/mcol-2018-dyno-chart.jpg',
    src='Motorcyclist (motorcyclistonline.com) "2018 Husqvarna Vitpilen 401 Dyno", Dynojet rear-wheel, 4th gear; chart header: Max power = 41.41 hp at 8,740 rpm, Max torque = 26.40 pound-feet at 6,880 rpm',
    url='https://www.motorcyclistonline.com/2018-husqvarna-vitpilen-401-dyno-run/',
    xlab=[(117.5, 2), (202.5, 3), (290.5, 4), (375.5, 5), (463.5, 6), (548.0, 7), (633.0, 8), (721.0, 9), (810.0, 10)],
    ylab=[(158, 40), (228, 35), (298, 30), (372, 25), (585, 10), (653, 5)],
    frame=(100, 885, 86, 651),
    exclude=[(660, 845, 595, 640)],  # Dynojet logo (red)
    power=lambda r, g, b: (r > 170) & (g < 90) & (b < 90),
    torque=lambda r, g, b: (g > 130) & (r < 140) & (b < 120)),
 'gen2_2024_cycleworld': dict(
    file='raw/web/cw-2024-dyno-chart.jpg',
    src='Cycle World "How Much Power Does the 2024 Husqvarna Vitpilen 401 Make?" (Dec 2024), Dynojet 250i rear-wheel; chart header: Max power = 38.92 hp at 9,050 rpm, Max torque = 23.90 pound-feet at 6,670 rpm',
    url='https://www.cycleworld.com/bikes/husqvarna-vitpilen-401-dyno-test-2024/',
    xlab=[(209.5, 2), (328.5, 3), (454.5, 4), (573.5, 5), (700.0, 6), (819.5, 7), (945.0, 8), (1071.0, 9), (1187.0, 10), (1313.5, 11)],
    ylab=[(140.5, 42.5), (239, 35), (305, 30), (432, 20), (559, 10), (686.5, 0)],
    frame=(131, 1342, 146, 683),
    exclude=[(1070, 1330, 625, 680), (170, 350, 180, 265)],  # Dynojet logo, CW logo
    power=lambda r, g, b: (r > 190) & (g < 80) & (b < 80),
    torque=lambda r, g, b: (b > 140) & (r < 80) & (g < 150)),
}
out = {}
for key, c in CHARTS.items():
    a = np.asarray(Image.open(os.path.join(ROOT, c['file'])).convert('RGB')).astype(int)
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    x2rpm, rpm2x = fit([p for p, v in c['xlab']], [v * 1000 for p, v in c['xlab']])
    y2v, v2y = fit([p for p, v in c['ylab']], [v for p, v in c['ylab']])
    x0, x1, y0, y1 = c['frame']
    res = {'source': c['src'], 'url': c['url'], 'image': c['file'],
           'axisFit': {'rpmPerPx': round(float(x2rpm(1) - x2rpm(0)), 3), 'unitPerPx': round(float(y2v(0) - y2v(1)), 4)}}
    for curve in ('power', 'torque'):
        mask = c[curve](R, G, B)
        for ex0, ex1, ey0, ey1 in c.get('exclude', []):
            mask[ey0:ey1, ex0:ex1] = False
        pts = []
        for x in range(x0, x1):
            ys = np.nonzero(mask[y0:y1, x])[0]
            if len(ys) >= 2:
                pts.append((x, y0 + float(np.median(ys))))
        xs = np.array([p[0] for p in pts]); ys = np.array([p[1] for p in pts])
        rpm = x2rpm(xs); val = y2v(ys)
        lo, hi = float(rpm.min()), float(rpm.max())
        grid = list(range(int(np.ceil(lo / 250) * 250), int(hi) + 1, 250))
        samp = []
        for g in grid:
            sel = np.abs(rpm - g) < 60
            if sel.any():
                samp.append([g, round(float(np.median(val[sel])), 2)])
        pk = int(np.argmax(val))
        res[curve] = {'unit': 'hp' if curve == 'power' else 'lb-ft', 'rpmRange': [round(lo), round(hi)],
                      'peakDigitised': [round(float(rpm[pk])), round(float(val[pk]), 2)], 'samples250rpm': samp}
    out[key] = res
    print(key, res['power']['rpmRange'], res['power']['peakDigitised'], res['torque']['peakDigitised'])
json.dump(out, open(os.path.join(ROOT, 'text/dyno-digitised.json'), 'w'), indent=1)
