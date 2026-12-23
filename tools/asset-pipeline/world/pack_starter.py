"""Tiny copies of the ten photo textures in one sheet (assets/starter.webp, inlined into the texture worker), so a ride
 can start before the full files have arrived. Run after any change to the *-hi.webp files. Cells: src/sim/world/assets.js."""
import json, os, re, sys
from PIL import Image
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../src/sim/world')
CELLS = json.loads(re.search(r'const STARTER = (\{.*?\});', open(f'{A}/assets.js').read(), re.S).group(1).replace("'", '"'))
TILES = {'grass', 'dirt', 'gravel', 'rock', 'litter', 'sky'}
sheet = Image.new('RGBA', (528, 432), (0, 0, 0, 0))
for name, (x, y, w, h) in CELLS.items():
    file = 'grass-cards' if name == 'cards' else name
    im = Image.open(f'{A}/assets/{file}-hi.webp').convert('RGBA').resize((w, h), Image.LANCZOS)
    if name in TILES:                           # 8 px of the repeat around it, or the colour of a neighbour bleeds into the seams
        for dx in (-w, 0, w):
            for dy in ((-h, 0, h) if name != 'sky' else (0,)):
                x0, y0 = max(x - 8, x + dx), max(y - 8, y + dy); x1, y1 = min(x + w + 8, x + dx + w), min(y + h + 8, y + dy + h)
                sheet.paste(im.crop((x0 - x - dx, y0 - y - dy, x1 - x - dx, y1 - y - dy)), (x0, y0))
    else:
        sheet.paste(im, (x, y))
out = f'{A}/assets/starter.webp'
sheet.save(out, 'WEBP', quality=36, alpha_quality=15, method=6, exact=True)
print(out, os.path.getsize(out))
