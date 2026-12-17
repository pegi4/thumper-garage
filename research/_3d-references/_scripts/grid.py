import sys
from PIL import Image, ImageDraw
im=Image.open(sys.argv[1]).convert('RGB'); step=int(sys.argv[3]); W=int(sys.argv[4])
d=ImageDraw.Draw(im)
for x in range(0,im.width,step): d.line([(x,0),(x,im.height)],fill=(0,255,255) if x%(step*5) else (255,0,255),width=max(1,im.width//1000))
for y in range(0,im.height,step): d.line([(0,y),(im.width,y)],fill=(0,255,255) if y%(step*5) else (255,0,255),width=max(1,im.width//1000))
s=W/im.width; im=im.resize((W,int(im.height*s)))
im.save(sys.argv[2])
