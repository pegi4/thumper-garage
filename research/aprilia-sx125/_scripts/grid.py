#!/usr/bin/env python3
"""Overlay a pixel grid (labels in original px) on an image, 2x enlarged. Usage: python3 -I grid.py in.jpg out.png [step]"""
import sys
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]; step = int(sys.argv[3]) if len(sys.argv) > 3 else 20
im = Image.open(src).convert('RGB'); W, H = im.size; k = 2
im = im.resize((W*k, H*k)); d = ImageDraw.Draw(im)
for x in range(0, W, step):
    d.line([(x*k, 0), (x*k, H*k)], fill=(255, 0, 255) if x % 100 == 0 else (0, 160, 255), width=1)
    if x % 100 == 0: d.text((x*k+2, 2), str(x), fill=(255, 0, 255))
for y in range(0, H, step):
    d.line([(0, y*k), (W*k, y*k)], fill=(255, 0, 255) if y % 100 == 0 else (0, 160, 255), width=1)
    if y % 100 == 0: d.text((2, y*k+2), str(y), fill=(255, 0, 255))
im.save(out)
