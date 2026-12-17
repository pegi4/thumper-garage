#!/usr/bin/env python3
"""Scaled modelling overlays on the official right-side press views: axle markers, ground line and a 100 mm grid in the
project frame (x forward from rear axle, y up from ground), scaled on the OM wheelbase.
Run: python3 -I _scripts/ref_overlay.py  -> references/overlay_<gen>_<MY>.png"""
import math, os
from PIL import Image, ImageDraw
ROOT = '/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401'
CFG = [
 ('gen1_MY2022', 'raw/press/PHO_BIKE_90_RE_HQV-22-Vitpilen-401.png', (183, 486), (765, 486), 1357),
 ('gen2_MY2025', 'raw/press/PHO_BIKE_90_RE_HQV-Naked-Vitpilen-401-MY25-90-right-PMW.png', (180, 481), (768, 480), 1368),
 ('gen1_MY2020', 'raw/press/PHO_BIKE_90_RE_vitpilen401-my20-90-rechts-hqv.png', (183, 486), (765, 486), 1357),
]
AXLE_H = 306  # mm, nominal 150/60 R17 radius
for name, rel, (rx, ry), (fx, fy), wb in CFG:
    im = Image.open(os.path.join(ROOT, rel)).convert('RGBA')
    bg = Image.new('RGBA', im.size, (255, 255, 255, 255)); bg.alpha_composite(im); im = bg.convert('RGB')
    s = 2  # upscale for legible labels
    im = im.resize((im.width * s, im.height * s))
    d = ImageDraw.Draw(im)
    mmpx = wb / math.hypot(fx - rx, fy - ry)
    X = lambda mm: (rx + mm / mmpx) * s
    Y = lambda mm: (ry - (mm - AXLE_H) / mmpx) * s
    for xm in range(-400, 1900, 100):
        d.line([(X(xm), Y(-50)), (X(xm), Y(1300))], fill=(0, 160, 255) if xm % 500 else (255, 0, 255), width=1)
        if xm % 200 == 0: d.text((X(xm) + 3, Y(-40)), f'x{xm}', fill=(200, 0, 0))
    for ym in range(0, 1400, 100):
        d.line([(X(-400), Y(ym)), (X(1900), Y(ym))], fill=(0, 160, 255) if ym % 500 else (255, 0, 255), width=1)
        d.text((X(-395), Y(ym) - 12), f'y{ym}', fill=(200, 0, 0))
    for (px, py) in [(rx, ry), (fx, fy)]:
        d.ellipse([(px * s - 8, py * s - 8), (px * s + 8, py * s + 8)], outline=(255, 0, 0), width=3)
    d.line([(X(-400), Y(0)), (X(1900), Y(0))], fill=(255, 0, 0), width=2)
    d.text((10, 10), f'{name}: {mmpx:.3f} mm/px on OM wheelbase {wb} mm; ground = axle - {AXLE_H} mm (nominal tyre); grid 100 mm; ESTIMATE +/-40 mm', fill=(0, 0, 0))
    im.save(os.path.join(ROOT, 'references', f'overlay_{name}.png'))
    print(name, round(mmpx, 3))
