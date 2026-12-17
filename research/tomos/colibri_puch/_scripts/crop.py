"""Crop a fractional box from an image: python3 -I crop.py in.jpg out.jpg x0 y0 x1 y1 [maxw]  (fractions 0..1)."""
import sys
from PIL import Image
i, o = sys.argv[1], sys.argv[2]; x0, y0, x1, y1 = map(float, sys.argv[3:7]); mw = int(sys.argv[7]) if len(sys.argv) > 7 else 1600
im = Image.open(i).convert("RGB"); W, H = im.size
c = im.crop((int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H)))
if c.width > mw: c = c.resize((mw, int(c.height * mw / c.width)))
c.save(o, quality=88); print(c.size)
