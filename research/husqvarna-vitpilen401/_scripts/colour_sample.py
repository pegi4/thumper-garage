#!/usr/bin/env python3
"""Median sRGB of small patches on the official side-view press images (and the KTM-donated Commons studio photo).
Run: python3 -I _scripts/colour_sample.py  -> text/colour-samples.json
Patch centres were read off grid overlays (_scripts/grid_overlay.py, 50 px grid). Studio lighting: lit-side values,
so every hex is tag 'estimated'."""
import json, os, statistics
from PIL import Image
ROOT = '/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401'
IM = {
 'MY18': 'raw/commons/Husqvarna_Vitpilen_401.jpg',
 'MY20': 'raw/press/PHO_BIKE_90_RE_vitpilen401-my20-90-rechts-hqv.png',
 'MY22': 'raw/press/PHO_BIKE_90_RE_HQV-22-Vitpilen-401.png',
 'MY25': 'raw/press/PHO_BIKE_90_RE_HQV-Naked-Vitpilen-401-MY25-90-right-PMW.png',
}
FILT = {  # optional pixel predicates for thin features (pinstripes, rims): name suffix '@<filter>'
 'yellow': lambda c: c[0] > 150 and c[1] > 140 and c[2] < 120,
 'bronze': lambda c: c[0] - c[2] > 22 and 50 < sum(c) / 3 < 210,
 'dark': lambda c: sum(c) / 3 < 90,
}
PATCH = {  # name: (x, y, half-size)
 'MY18': {'tank_spoiler_white': (640, 250, 6), 'tank_side_lower_white': (430, 310, 6), 'pinstripe_yellow@yellow': (520, 268, 12),
          'seat_cowl_dark': (300, 278, 4), 'front_fender_white': (930, 375, 4), 'rim_bronze@bronze': (180, 600, 25), 'engine_cover_bronze': (585, 525, 6),
          'silencer_brushed': (300, 480, 5), 'frame_black': (650, 330, 3)},
 'MY20': {'tank_spoiler_silver': (440, 240, 6), 'side_cover_silver': (330, 315, 6), 'bronze_stripe@bronze': (385, 283, 10),
          'front_fender': (740, 362, 3), 'rim_bronze@bronze': (180, 575, 14), 'engine_cover_bronze': (480, 470, 6), 'silencer_black': (215, 440, 5),
          'frame_black': (530, 335, 3), 'seat_black': (300, 262, 4)},
 'MY22': {'tank_spoiler_white': (470, 250, 6), 'side_cover_white': (330, 320, 6), 'front_fender_white': (760, 360, 3),
          'rim_bronze@bronze': (180, 575, 14), 'engine_cover_bronze': (480, 470, 6), 'silencer_black': (215, 440, 5), 'frame_black': (530, 335, 3)},
 'MY25': {'tank_cover_white': (470, 270, 8), 'tank_side_lower_white': (400, 330, 5), 'stripe_yellow@yellow': (400, 300, 12),
          'side_panel_black': (300, 315, 5), 'front_fender_black': (800, 400, 4), 'wheel_black': (200, 470, 3),
          'engine_cover_bronze': (480, 455, 6), 'silencer_black': (480, 520, 3),  'frame_black': (560, 340, 3),
          'airbox_cover_black': (650, 370, 5)},
}
out = {}
for my, rel in IM.items():
    im = Image.open(os.path.join(ROOT, rel)).convert('RGBA')
    bg = Image.new('RGBA', im.size, (255, 255, 255, 255)); bg.alpha_composite(im); im = bg.convert('RGB')
    out[my] = {'image': rel, 'size': im.size, 'patches': {}}
    for name, (x, y, h) in PATCH[my].items():
        px = [im.getpixel((xx, yy)) for xx in range(x - h, x + h + 1) for yy in range(y - h, y + h + 1)]
        if '@' in name:
            name, f = name.split('@'); px = [c for c in px if FILT[f](c)]
            if not px:
                continue
        med = tuple(int(statistics.median(c[i] for c in px)) for i in range(3))
        out[my]['patches'][name] = {'xy': [x, y], 'half': h, 'pixels': len(px), 'rgb': med, 'hex': '#%02x%02x%02x' % med}
json.dump(out, open(os.path.join(ROOT, 'text/colour-samples.json'), 'w'), indent=1)
for my, v in out.items():
    print(my, {k: p['hex'] for k, p in v['patches'].items()})
