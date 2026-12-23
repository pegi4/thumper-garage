import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from where import DL,OUT as AS
import OpenImageIO as oiio, numpy as np
b=oiio.ImageBuf(DL+'ph/misty_pines_2k.hdr'); b=oiio.ImageBufAlgo.resize(b,roi=oiio.ROI(0,512,0,256)); a=b.get_pixels(oiio.FLOAT)[...,:3]; print(a.shape,a.mean((0,1)),a.max(), a[:60].mean((0,1)), a[200:].mean((0,1)))
np.dstack([np.minimum(a,60),np.ones(a.shape[:2])]).astype('<f2').tofile(AS+'env.bin')
