"""Crop fractional box then rotate: python3 -I rot.py in out x0 y0 x1 y1 angle [maxw]"""
import sys
from PIL import Image
i,o=sys.argv[1],sys.argv[2]; x0,y0,x1,y1,a=map(float,sys.argv[3:8]); mw=int(sys.argv[8]) if len(sys.argv)>8 else 1600
im=Image.open(i).convert("RGB"); W,H=im.size
c=im.crop((int(x0*W),int(y0*H),int(x1*W),int(y1*H))).rotate(a,expand=True)
if c.width>mw: c=c.resize((mw,int(c.height*mw/c.width)))
c.save(o,quality=88); print(c.size)
