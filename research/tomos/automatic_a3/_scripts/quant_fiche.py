import sys, glob, os
from PIL import Image
for f in sorted(glob.glob(os.path.join(sys.argv[1], '*.png'))):
    im = Image.open(f)
    if im.mode == 'P':
        continue
    g = im.convert('L')
    q = g.point(lambda v: (v // 16) * 17).quantize(colors=16, dither=Image.Dither.NONE)
    q.save(f + '.tmp.png', optimize=True)
    os.replace(f + '.tmp.png', f)
