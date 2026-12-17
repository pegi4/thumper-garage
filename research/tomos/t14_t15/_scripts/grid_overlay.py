"""Overlay a labelled pixel grid (every N px, in ORIGINAL image pixels) on a crop, for reading coordinates visually.
usage: python3 -I grid_overlay.py <in> <out> x0 y0 x1 y1 [step=50] [scale=0.8]"""
import sys
from PIL import Image, ImageDraw
src, dst = sys.argv[1], sys.argv[2]; x0, y0, x1, y1 = map(int, sys.argv[3:7])
step = int(sys.argv[7]) if len(sys.argv) > 7 else 50; sc = float(sys.argv[8]) if len(sys.argv) > 8 else 0.8
im = Image.open(src).convert('RGB').crop((x0, y0, x1, y1)); d = ImageDraw.Draw(im)
for x in range((x0 // step + 1) * step, x1, step):
    d.line([(x - x0, 0), (x - x0, y1 - y0)], fill=(255, 0, 0) if x % (step * 2) == 0 else (255, 160, 160), width=1)
    if x % (step * 2) == 0: d.text((x - x0 + 2, 2), str(x), fill=(200, 0, 0))
for y in range((y0 // step + 1) * step, y1, step):
    d.line([(0, y - y0), (x1 - x0, y - y0)], fill=(0, 0, 255) if y % (step * 2) == 0 else (160, 160, 255), width=1)
    if y % (step * 2) == 0: d.text((2, y - y0 + 2), str(y), fill=(0, 0, 200))
im = im.resize((int(im.width * sc), int(im.height * sc)))
im.save(dst, quality=85)
