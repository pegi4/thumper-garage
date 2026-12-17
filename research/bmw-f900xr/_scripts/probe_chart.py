# Probe the axes of the 2019 press-kit power/torque chart (embedded image, 518x757 px).
import sys
from PIL import Image
import numpy as np
im=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
H,W,_=im.shape
g=im.mean(axis=2)
# plot background gray: find columns/rows where many pixels are near (190..200)
row=int(sys.argv[2]) if len(sys.argv)>2 else 300
print('row',row,[ (x,int(g[row,x])) for x in range(0,W,4)])
