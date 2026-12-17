#!/usr/bin/env python3
"""Photo-scaled key points for DR650S from 2026 US brochure side-view image.
usage: python3 -I sideview_points.py <bike_dir>
writes pages/dr650-sideview-2026-annotated.png and prints a table (metres, project frame).
"""
import sys, os, math
from PIL import Image, ImageDraw
B = sys.argv[1]
img = os.path.join(B, 'pages/brochure2026-img/img-004.jpg')
RA = (151.23, 316.41); FA = (558.66, 310.48)
S = 1490.0 / math.hypot(FA[0]-RA[0], FA[1]-RA[1])
GY0, GSL = 404.08, (405.26-404.08)/(FA[0]-RA[0])
def mm(x, y):
    return ((x-RA[0])*S, (GY0+(x-RA[0])*GSL - y)*S)
P = {
 'rear axle': RA, 'front axle': FA, 'swingarm pivot': (296, 284), 'footpeg': (285, 312),
 'grip end': (393, 92), 'top clamp/fork top': (432, 108), 'seat low point': (290, 157),
 'seat rear end (top)': (165, 141), 'seat front/tank join': (362, 120), 'tank cap top': (377, 113),
 'cyl head top': (385, 196), 'crankcase bottom': (350, 330), 'crankcase rear': (300, 300), 'crankcase front': (418, 300),
 'clutch cover ctr': (337, 281), 'header bend (front low)': (418, 296), 'muffler rear': (72, 172), 'muffler front': (160, 196),
 'tail lamp': (68, 135), 'rear fender tip': (40, 165), 'front fender tip': (615, 190), 'headlamp housing top': (447, 74),
 'headlamp housing front': (497, 107), 'mirror top': (410, 27), 'lowest pt under engine': (320, 329),
}
im = Image.open(img).convert('RGB').resize((684*2, 439*2), Image.LANCZOS)
d = ImageDraw.Draw(im)
print('| point | px (x,y) | x [m] | y [m] |')
print('|---|---|---|---|')
for k, (x, y) in P.items():
    X, Y = mm(x, y)
    print('| %s | (%.0f, %.0f) | %.3f | %.3f |' % (k, x, y, X/1000, Y/1000))
    d.ellipse([x*2-4, y*2-4, x*2+4, y*2+4], outline=(255, 0, 0), width=2)
    d.text((x*2+6, y*2-6), k, fill=(255, 0, 0))
# steering axis (derived): ground x=1601 mm, 28.5 deg
for ymm in (0, 1150):
    pass
def px(Xmm, Ymm):
    x = RA[0] + Xmm/S
    return x, GY0 + (x-RA[0])*GSL - Ymm/S
a = px(1601, 0); b = px(1601-1150*math.tan(math.radians(28.5)), 1150)
d.line([a[0]*2, a[1]*2, b[0]*2, b[1]*2], fill=(0, 160, 255), width=2)
d.text((b[0]*2+4, b[1]*2), 'steering axis (derived 28.5 deg, trail 111)', fill=(0, 160, 255))
g0 = px(-400, 0); g1 = px(2000, 0)
d.line([g0[0]*2, g0[1]*2, g1[0]*2, g1[1]*2], fill=(0, 200, 0), width=1)
im.save(os.path.join(B, 'pages/dr650-sideview-2026-annotated.png'))
print('scale mm/px', S)
