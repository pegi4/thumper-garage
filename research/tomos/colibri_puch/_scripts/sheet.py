"""Contact sheet of JPEG pages: python3 -I sheet.py out.jpg cols width img1 img2 ... (labels = file stem)."""
import sys, os
from PIL import Image, ImageDraw
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); files = sys.argv[4:]
ims = []
for f in files:
    im = Image.open(f).convert("RGB"); h = int(im.height * w / im.width); ims.append((os.path.basename(f), im.resize((w, h))))
hmax = max(i.height for _, i in ims); rows = (len(ims) + cols - 1) // cols
S = Image.new("RGB", (cols * w, rows * (hmax + 16)), "white"); d = ImageDraw.Draw(S)
for k, (n, im) in enumerate(ims):
    x, y = (k % cols) * w, (k // cols) * (hmax + 16); S.paste(im, (x, y + 16)); d.text((x + 3, y + 2), n, fill="red")
S.save(out, quality=80)
