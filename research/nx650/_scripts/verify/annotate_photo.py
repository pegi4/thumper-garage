import math
from PIL import Image, ImageDraw
B='/home/pegi4/Documents/motors3d/research/nx650/'
im=Image.open(B+'fiche/model-photos/cmsnl-nx650-1991-m-england-3898.jpg').convert('RGB')
S=3; im=im.resize((im.width*S,im.height*S),Image.LANCZOS); d=ImageDraw.Draw(im)
pts={'rear axle':(176,409.5),'front axle':(604,403.5),'swingarm pivot (cap)':(327.5,385),'bottom bridge (boot top)':(500,250),
     'windscreen top':(515,136),'tail tip':(52,380),'front tyre front':(707,404),'skid plate bottom':(420,430),'clutch cover centre':(378,368),'grip end':(425,175)}
for n,(x,y) in pts.items():
    X,Y=x*S,y*S; d.ellipse([X-6,Y-6,X+6,Y+6],outline=(255,0,0),width=3); d.text((X+8,Y-14),n,fill=(255,0,0))
d.line([(0,503*S),(im.width,503*S)],fill=(0,160,0),width=2)
# steering axis: ground x px = 604+115/3.369, angle 28.5
gx=604+115/3.369; t=math.tan(math.radians(28.5))
d.line([(gx*S,503*S),((gx-t*400)*S,(503-400)*S)],fill=(0,0,255),width=2)
d.text((10,10),'verify-nx650: scale 3.369 mm/px (EU WB 1442 / 428 px); green=ground y=503 px; blue=steering axis 28.5deg, trail 115',fill=(0,0,0))
im.save(B+'pages/verify_photo1991_measurement_points.png')
