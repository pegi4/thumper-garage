"""Side-by-side + 50 % overlay of a review render against a calibrated reference image.

    .asset-venv/bin/python -I tools/asset-pipeline/review/compare_ref.py <render.png> <ref.png> \
        <axle_px_x> <axle_px_y> <ref_mm_per_px> <render_mm_per_px> <out.png>
The render must be centred on the same point (the front axle) as (axle_px_x, axle_px_y) in the ref.
Reference images are read as data only (PIL decode), never executed.
"""
import sys

from PIL import Image

rpath, fpath, ax, ay, ref_s, ren_s, out = sys.argv[1:8]
ax, ay, ref_s, ren_s = float(ax), float(ay), float(ref_s), float(ren_s)
ren = Image.open(rpath).convert("RGB")
ref = Image.open(fpath).convert("RGB")
w, h = ren.size
k = ren_s / ref_s                                    # ref px per render px
box = (ax - w / 2 * k, ay - h / 2 * k, ax + w / 2 * k, ay + h / 2 * k)
crop = ref.crop(tuple(int(round(v)) for v in box)).resize((w, h))
blend = Image.blend(crop, ren, 0.5)
canvas = Image.new("RGB", (w * 3, h), "white")
canvas.paste(crop, (0, 0))
canvas.paste(ren, (w, 0))
canvas.paste(blend, (2 * w, 0))
canvas.save(out)
print(out, canvas.size)
