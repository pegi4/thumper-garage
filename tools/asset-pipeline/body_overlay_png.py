"""Composite the bodywork overlay renders on the calibrated CGI (review images for MODELING-PLAN 5.2 step 12).

    .asset-venv/bin/python -I tools/asset-pipeline/body_overlay_png.py [review_dir]
Writes <review_dir>/cgi_overlay_side.png (CGI dimmed + model 55 % + model outline red) and crops, and
persp_vs_cgi_34.png: the front-right 3/4 perspective render (persp_34_right.png, camera set by eye, NOT pixel-
calibrated) beside the 2027 diagonal CGI.
"""
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CGI = os.path.join(REPO, "research/_3d-references/ortho/dr650se_suzukiusa_2027_gy8_right_cgi.png")
DIAG = os.path.join(REPO, "research/_3d-references/ortho/dr650se_suzukiusa_2027_019_diagonal_cgi.png")


def main():
    d = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "build/review/dr650se_bodywork")
    from scipy import ndimage
    cg = Image.open(CGI).convert("RGBA")
    bg = Image.new("RGBA", cg.size, (255, 255, 255, 255))
    bg.alpha_composite(cg)
    base = np.asarray(bg.convert("RGB"), float)
    m = np.asarray(Image.open(os.path.join(d, "overlay_all.png")).convert("RGBA"), float)
    a = (m[..., 3:4] / 255.0) * 0.55
    out = base * (1 - a) + m[..., :3] * a
    mask = m[..., 3] > 128
    edge = mask & ~ndimage.binary_erosion(mask)
    edge = ndimage.binary_dilation(edge)
    out[edge] = (230, 0, 0)
    im = Image.fromarray(out.clip(0, 255).astype(np.uint8))
    im.save(os.path.join(d, "cgi_overlay_side.png"))
    im.crop((450, 250, 1450, 900)).save(os.path.join(d, "cgi_overlay_crop_seat_tank.png"))
    im.crop((1300, 200, 2100, 850)).save(os.path.join(d, "cgi_overlay_crop_front.png"))
    im.crop((80, 380, 800, 950)).save(os.path.join(d, "cgi_overlay_crop_rear.png"))
    pp = os.path.join(d, "persp_34_right.png")
    if os.path.isfile(pp) and os.path.isfile(DIAG):
        dg = Image.open(DIAG).convert("RGBA")
        dgw = Image.new("RGBA", dg.size, (255, 255, 255, 255))
        dgw.alpha_composite(dg)
        pr = Image.open(pp).convert("RGB")
        h = 800
        a_ = dgw.convert("RGB").resize((int(dg.size[0] * h / dg.size[1]), h))
        b_ = pr.resize((int(pr.size[0] * h / pr.size[1]), h))
        sb = Image.new("RGB", (a_.size[0] + b_.size[0], h), (255, 255, 255))
        sb.paste(a_, (0, 0))
        sb.paste(b_, (a_.size[0], 0))
        sb.save(os.path.join(d, "persp_vs_cgi_34.png"))
    print("written", d)


if __name__ == "__main__":
    main()
