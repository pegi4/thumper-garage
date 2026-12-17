"""Draw a labelled pixel grid (full-resolution coordinates) over a crop of an image, for reading point positions.
Usage: python3 -I grid_overlay.py <img> <out.jpg> <x0> <y0> <x1> <y1> <step> [maxw]"""
import sys
from PIL import Image, ImageDraw
f, out = sys.argv[1], sys.argv[2]; x0, y0, x1, y1, step = map(int, sys.argv[3:8]); maxw = int(sys.argv[8]) if len(sys.argv) > 8 else 1400
im = Image.open(f).convert('RGB').crop((x0, y0, x1, y1)); s = min(1.0, maxw / im.width)
im = im.resize((int(im.width * s), int(im.height * s))); d = ImageDraw.Draw(im)
for X in range((x0 // step + 1) * step, x1, step):
    u = (X - x0) * s; d.line([(u, 0), (u, im.height)], fill=(0, 160, 255) if X % (step * 5) else (255, 0, 255), width=1); d.text((u + 2, 2), str(X), fill=(0, 0, 255))
for Y in range((y0 // step + 1) * step, y1, step):
    v = (Y - y0) * s; d.line([(0, v), (im.width, v)], fill=(0, 160, 255) if Y % (step * 5) else (255, 0, 255), width=1); d.text((2, v + 2), str(Y), fill=(0, 0, 255))
im.save(out, quality=88)
