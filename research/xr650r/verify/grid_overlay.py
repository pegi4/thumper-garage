import sys
from PIL import Image, ImageDraw
src,out,x0,y0,x1,y1,step,scale=sys.argv[1],sys.argv[2],*map(int,sys.argv[3:9])
im=Image.open(src).convert('RGB').crop((x0,y0,x1,y1))
d=ImageDraw.Draw(im)
for x in range((x0//step+1)*step,x1,step):
    d.line([(x-x0,0),(x-x0,y1-y0)],fill=(255,0,0) if x%(step*5)==0 else (255,170,170),width=1)
    d.text((x-x0+2,2),str(x),fill=(200,0,0))
for y in range((y0//step+1)*step,y1,step):
    d.line([(0,y-y0),(x1-x0,y-y0)],fill=(0,0,255) if y%(step*5)==0 else (170,170,255),width=1)
    d.text((2,y-y0+2),str(y),fill=(0,0,200))
if scale>1: im=im.resize((im.size[0]//scale,im.size[1]//scale))
im.save(out)
