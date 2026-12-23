# python3 tools/forest/half.py : the picture sheets at half size for phones (src/forest/assets/*-half.webp), layer by layer so nothing bleeds
import os
from PIL import Image
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/forest/assets/')
LAYER = {'foliage': (1024, 1024), 'trees': (2048, 1024), 'ground': (1024, 1024)}
for name, (w, h) in LAYER.items():
    for kind, quality in (('c', 80), ('n', 86), ('a', 80)):
        src = f'{A}{name}-{kind}.webp'
        if not os.path.exists(src): continue
        im = Image.open(src); im.load(); im = im.convert('RGB'); k = im.width / max(1, round(im.width / w)) / w; lw, lh = round(w * k), round(h * k); out = Image.new('RGB', (im.width // 2, im.height // 2))
        for y in range(0, im.height, lh):
            for x in range(0, im.width, lw): out.paste(im.crop((x, y, x + lw, y + lh)).resize((lw // 2, lh // 2), Image.LANCZOS), (x // 2, y // 2))
        dst = f'{A}{name}-{kind}-half.webp'; out.save(dst, 'WEBP', quality=quality, method=6); print(os.path.basename(dst), out.size, round(os.path.getsize(dst) / 1e3), 'KB')
