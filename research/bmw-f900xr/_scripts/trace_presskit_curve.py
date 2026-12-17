"""Trace the black F 900 R/XR power and torque curves in the BMW press kit 11/2019 p.36 chart.
Axis calibration from tick marks found by pixel scan (see probe in VERIFICATION notes):
  left axis  0 kW at y=665, 85 kW at y=32  -> 7.447 px/kW
  right axis 60 Nm at y=665, 150 Nm at y=66 -> 6.655 px/Nm
  x axis     2000 rpm at x=82.5, 10000 rpm at x=438.5 (gridlines 3000..9000 checked within 25 rpm)
Usage: python3 -I trace_presskit_curve.py <png> <out.json>"""
import sys, json
from PIL import Image
import numpy as np
g = np.asarray(Image.open(sys.argv[1]).convert('L')).astype(int)
XL, XR = 82.5, 438.5
rpm = lambda x: 2000 + (x - XL) / (XR - XL) * 8000
xpx = lambda r: XL + (r - 2000) / 8000 * (XR - XL)
kw = lambda y: (665 - y) / ((665 - 32) / 85)
nm = lambda y: 60 + (665 - y) / ((665 - 66) / 90)
dark = g < 80
def runs_at(x):
    ys = np.where(dark[34:664, x])[0] + 34
    out = []; cur = []
    for a in ys:
        if cur and a - cur[-1] > 1: out.append(cur); cur = []
        cur.append(a)
    if cur: out.append(cur)
    return [(r[0] + r[-1]) / 2 for r in out]
def trace(y_start, x_start, x_end, maxjump=6):
    pts = []; y = y_start
    for x in range(x_start, x_end + 1):
        rs = runs_at(x)
        if not rs: continue
        c = min(rs, key=lambda r: abs(r - y))
        if abs(c - y) <= maxjump:
            y = c; pts.append((x, c))
    return pts
x3000 = int(round(xpx(3000)))
p = trace(484, 127, int(xpx(9260)))  # start points read at x=127 (3000 rpm)
t = trace(552, 127, int(xpx(9260)))
out = {'source': 'BMW Group PressClub, press kit "The new BMW F 900 R and F 900 XR" 11/2019, ch.7 p.36 chart (curve "F 900 R XR")',
       'method': 'pixel trace of the black curve (luma<80), nearest-run tracking, 1 px column steps; values below are resampled every 250 rpm by linear interpolation',
       'tag': 'derived', 'tol': {'rpm': 25, 'kW': 0.4, 'Nm': 0.5}, 'power_kW': [], 'torque_Nm': []}
def resample(pts, f):
    xs = np.array([a for a, b in pts]); ys = np.array([b for a, b in pts])
    res = []
    for r in range(3000, 9251, 250):
        x = xpx(r)
        if x < xs.min() or x > xs.max(): continue
        res.append([r, round(float(f(np.interp(x, xs, ys))), 1)])
    return res, (round(rpm(xs.min())), round(rpm(xs.max())))
out['power_kW'], out['power_range_rpm'] = resample(p, kw)
out['torque_Nm'], out['torque_range_rpm'] = resample(t, nm)
# peaks from raw trace
pk = min(p, key=lambda a: a[1]); tk = min(t, key=lambda a: a[1])
out['peak_power_trace'] = [round(rpm(pk[0])), round(kw(pk[1]), 1)]
out['peak_torque_trace'] = [round(rpm(tk[0])), round(nm(tk[1]), 1)]
json.dump(out, open(sys.argv[2], 'w'), indent=1)
print(json.dumps(out))
# consistency check P = T * omega
chk = []
for (r, P), (_, T) in zip(out['power_kW'], out['torque_Nm']):
    chk.append([r, P, round(T * r * 2 * np.pi / 60 / 1000, 1)])
out['check_P_from_T'] = chk
json.dump(out, open(sys.argv[2], 'w'), indent=1)
print('max |P - T*w| kW =', max(abs(a[1] - a[2]) for a in chk))
