import numpy as np, sys
from PIL import Image
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)/255
r,g,b = im[...,0],im[...,1],im[...,2]
mx = im.max(-1); mn = im.min(-1); s = (mx-mn)/(mx+1e-6)
h = np.zeros_like(mx)
d = mx-mn+1e-6
h = np.where(mx==r, ((g-b)/d)%6, np.where(mx==g, (b-r)/d+2, (r-g)/d+4))*60
gold = (h>30)&(h<55)&(s>0.35)&(mx>0.35)
out = np.zeros(im.shape, np.uint8); out[gold]=255
Image.fromarray(out).save('gold_mask.png')
np.save('gold.npy', gold)
