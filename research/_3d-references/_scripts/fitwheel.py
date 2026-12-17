# usage: fitwheel.py image side(left|right edge to sample) y0 y1 [x0 x1] [mode alpha|white|dark thr]
import sys, numpy as np
from PIL import Image
img=sys.argv[1]; side=sys.argv[2]; y0=int(sys.argv[3]); y1=int(sys.argv[4])
x0=int(sys.argv[5]) if len(sys.argv)>5 else 0
im=Image.open(img); a=np.array(im.convert('RGBA')).astype(int)
x1=int(sys.argv[6]) if len(sys.argv)>6 else a.shape[1]
mode=sys.argv[7] if len(sys.argv)>7 else 'auto'
thr=int(sys.argv[8]) if len(sys.argv)>8 else 40
if mode=='auto': mode='alpha' if (a[...,3]<250).mean()>0.05 else 'white'
if mode=='alpha': m=a[...,3]>200
elif mode=='rowbg':
    bg=np.median(np.concatenate([a[:,:12,:3],a[:,-12:,:3]],axis=1),axis=1)[:,None,:]
    m=np.abs(a[...,:3]-bg).sum(-1)>thr
else:
    bg=np.median(np.concatenate([a[:5,:,:3].reshape(-1,3),a[:,:5,:3].reshape(-1,3),a[:,-5:,:3].reshape(-1,3)]),axis=0)
    m=np.abs(a[...,:3]-bg).sum(-1)>thr
pts=[]
for y in range(y0,y1):
    row=np.where(m[y,x0:x1])[0]
    if len(row)==0: continue
    x = x0+(row.max() if side=='right' else row.min())
    pts.append((x,y))
p=np.array(pts,float)
A=np.c_[2*p[:,0],2*p[:,1],np.ones(len(p))]; b=(p**2).sum(1)
c=np.linalg.lstsq(A,b,rcond=None)[0]; cx,cy=c[0],c[1]; r=np.sqrt(c[2]+cx**2+cy**2)
res=np.sqrt(((p[:,0]-cx)**2+(p[:,1]-cy)**2))-r
print(f"mode={mode} n={len(p)} cx={cx:.1f} cy={cy:.1f} r={r:.1f} rms={np.sqrt((res**2).mean()):.2f} maxres={np.abs(res).max():.1f}")
