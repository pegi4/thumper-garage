"""Make a labelled thumbnail montage from page images.
usage: python3 -I montage.py OUT.png COLS IMG1 IMG2 ...
"""
import sys
from PIL import Image, ImageDraw

out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f).convert("L") for f in files]
w = max(i.width for i in ims)
h = max(i.height for i in ims)
rows = (len(ims) + cols - 1) // cols
M = Image.new("L", (cols * (w + 4), rows * (h + 16)), 255)
d = ImageDraw.Draw(M)
for k, (f, im) in enumerate(zip(files, ims)):
    r, c = divmod(k, cols)
    x, y = c * (w + 4), r * (h + 16)
    M.paste(im, (x, y + 14))
    d.text((x + 2, y), f.rsplit("/", 1)[-1][-10:], fill=0)
M.save(out)
print(out, M.size)
