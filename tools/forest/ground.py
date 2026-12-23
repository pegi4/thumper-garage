import numpy as np,os
from PIL import Image
from where import DL,OUT as AS; X=DL+'ph/tex/'; O=AS; N=1024
def im(p,m='RGB'): return np.asarray(Image.open(p).convert(m).resize((N,N),Image.LANCZOS),np.float32)/255
L=[('asphalt_02',1),('asphalt_04',1),('leaves_forest_ground',1),('forrest_ground_01',1),('forest_leaves_02',1)]; C=[];M=[]
for a,_ in L:
    C.append(im(X+a+'_Diffuse.jpg')); n=im(X+a+'_nor_gl.jpg'); r=im(X+a+'_Rough.jpg','L'); h=im(X+a+'_Displacement.jpg','L') if os.path.exists(X+a+'_Displacement.jpg') else r; h=(h-h.min())/(h.max()-h.min()+1e-6); M.append(np.dstack([n[...,:2],h]))
    print(a,C[-1].mean((0,1)))
# scattered leaves: colour, with coverage kept in the blue of the second sheet; colours spread under the gaps
d=DL+'acg/ScatteredLeaves001/ScatteredLeaves001_2K-PNG_'; c=im(d+'Color.png'); o=im(d+'Opacity.png','L'); n=im(d+'NormalGL.png'); m=(o>.5)[...,None].astype(np.float32); a,b=c*m,m.copy(); s=1
while (b==0).any() and s<64:
    for ax in (0,1): a=a+np.roll(a,s,ax)+np.roll(a,-s,ax); b=b+np.roll(b,s,ax)+np.roll(b,-s,ax)
    s*=2
C.append(np.where(m>0,c,a/np.maximum(b,1e-6))); M.append(np.dstack([n[...,:2],o]))
u=lambda v:Image.fromarray((np.clip(np.concatenate(v),0,1)*255+.5).astype(np.uint8))
u(C).save(O+'ground-c.webp',quality=80,method=6); u(M).save(O+'ground-n.webp',quality=82,method=6)
print([os.path.getsize(O+f)//1024 for f in('ground-c.webp','ground-n.webp')])
