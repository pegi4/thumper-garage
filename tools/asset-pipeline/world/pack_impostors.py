"""4x supersampled tree renders -> trees-hi/lo.webp (called by tools/world-impostors.mjs). Row 0 = v 0."""
import sys, numpy as np
from PIL import Image
from scipy import ndimage
src, dst = sys.argv[1:3]
W, H, SS = 1280, 1024, 4
px = np.fromfile(f'{src}/full.rgba', np.uint8).reshape(H * SS, W * SS, 4).astype(np.float32) / 255
lin = px[..., :3] ** 2.2; a = (px[..., 3] > .5).astype(np.float32)
def pack(f, size, name, q):
    w, h = W * SS // f, H * SS // f
    box = lambda m: m.reshape(h, f, w, f, -1).mean((1, 3))
    A = box(a[..., None])[..., 0]; C = box(lin * a[..., None]) / np.maximum(A, 1e-4)[..., None]
    # colour bleeds outwards so mip levels stay green
    idx = ndimage.distance_transform_edt(A < .02, return_distances=False, return_indices=True)
    C = C[idx[0], idx[1]]
    # coverage a little above the true mean: single needles would vanish under the alpha test
    A = np.clip(A * 1.25, 0, 1)
    im = np.dstack([np.clip(C, 0, 1) ** (1 / 2.2), A])
    Image.fromarray((im * 255 + .5).astype(np.uint8), 'RGBA').save(f'{dst}/{name}.webp', quality=q, alpha_quality=70, method=6, exact=True)
pack(4, None, 'trees-hi', 74); pack(8, None, 'trees-lo', 70)
prev = Image.open(f'{dst}/trees-hi.webp').transpose(Image.FLIP_TOP_BOTTOM); bg = Image.new('RGBA', prev.size, (150, 170, 190, 255)); bg.alpha_composite(prev); bg.convert('RGB').save(f'{src}/preview.png')
