#!/usr/bin/env python3
"""Draw a labelled pixel grid over an image (for reading coordinates off press side views).
Usage: python3 -I grid_overlay.py <in> <out> [step=50] [scale=1] [crop x0,y0,x1,y1]"""
import sys
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
step = int(sys.argv[3]) if len(sys.argv) > 3 else 50
sc = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
im = Image.open(src).convert('RGBA')
bg = Image.new('RGBA', im.size, (255, 255, 255, 255)); bg.alpha_composite(im); im = bg.convert('RGB')
ox = oy = 0
if len(sys.argv) > 5:
    x0, y0, x1, y1 = map(int, sys.argv[5].split(',')); im = im.crop((x0, y0, x1, y1)); ox, oy = x0, y0
im = im.resize((int(im.width * sc), int(im.height * sc)))
d = ImageDraw.Draw(im)
for x in range((ox // step) * step, ox + int(im.width / sc) + step, step):
    X = (x - ox) * sc
    d.line([(X, 0), (X, im.height)], fill=(255, 0, 255) if x % (step * 2) == 0 else (0, 200, 255), width=1)
    d.text((X + 2, 2), str(x), fill=(255, 0, 0))
for y in range((oy // step) * step, oy + int(im.height / sc) + step, step):
    Y = (y - oy) * sc
    d.line([(0, Y), (im.width, Y)], fill=(255, 0, 255) if y % (step * 2) == 0 else (0, 200, 255), width=1)
    d.text((2, Y + 2), str(y), fill=(255, 0, 0))
im.save(out)
