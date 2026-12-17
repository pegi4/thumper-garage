"""contact_sheet.py OUT.jpg COLS THUMB_W img1 img2 ... : label each thumb with its file name (data only)."""
import sys
from PIL import Image, ImageDraw
out, cols, tw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
files = sys.argv[4:]
thumbs = []
for f in files:
    im = Image.open(f).convert('RGB')
    h = int(im.height * tw / im.width)
    im = im.resize((tw, h))
    d = ImageDraw.Draw(im); d.rectangle([0, 0, tw, 18], fill=(255, 255, 0)); d.text((3, 3), f.split('/')[-1], fill=(0, 0, 0))
    thumbs.append(im)
rows = (len(thumbs) + cols - 1) // cols
rh = [max(t.height for t in thumbs[r*cols:(r+1)*cols]) for r in range(rows)]
sheet = Image.new('RGB', (cols * tw, sum(rh)), 'white')
y = 0
for r in range(rows):
    for c, t in enumerate(thumbs[r*cols:(r+1)*cols]):
        sheet.paste(t, (c * tw, y))
    y += rh[r]
sheet.save(out, quality=80)
print(out, sheet.size)
