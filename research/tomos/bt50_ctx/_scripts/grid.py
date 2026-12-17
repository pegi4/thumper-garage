# usage: python3 -I grid.py in.png out.png x0 y0 w h step  -> crop with labelled grid (coords in source px)
import sys
from PIL import Image, ImageDraw
src,dst=sys.argv[1],sys.argv[2]; x0,y0,w,h,st=map(int,sys.argv[3:8])
im=Image.open(src).convert('RGB').crop((x0,y0,x0+w,y0+h)); d=ImageDraw.Draw(im)
for x in range((x0//st+1)*st, x0+w, st):
    d.line([(x-x0,0),(x-x0,h)],fill=(255,0,0) if x%(st*5)==0 else (255,150,150),width=1); d.text((x-x0+2,2),str(x),fill=(255,0,0))
for y in range((y0//st+1)*st, y0+h, st):
    d.line([(0,y-y0),(w,y-y0)],fill=(0,0,255) if y%(st*5)==0 else (150,150,255),width=1); d.text((2,y-y0+2),str(y),fill=(0,0,255))
im.save(dst)
