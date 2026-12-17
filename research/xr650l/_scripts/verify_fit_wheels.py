from PIL import Image
import numpy as np, sys
a=np.array(Image.open(sys.argv[1]).convert('L')); D=a<110
def fit(cx,cy,rmax,angs):
    pts=[]
    for t in angs:
        th=np.radians(t); last=None
        for r in range(50,rmax):
            x=int(round(cx+r*np.cos(th))); y=int(round(cy+r*np.sin(th)))
            if 0<=x<D.shape[1] and 0<=y<D.shape[0] and D[y,x]: last=(x,y)
        if last: pts.append(last)
    P=np.array(pts,float); x=P[:,0]; y=P[:,1]
    A=np.c_[2*x,2*y,np.ones(len(x))]; b=x*x+y*y
    c,_,_,_=np.linalg.lstsq(A,b,rcond=None); xc,yc=c[0],c[1]; R=np.sqrt(c[2]+xc*xc+yc*yc)
    res=np.sqrt((x-xc)**2+(y-yc)**2)-R
    return xc,yc,R,np.abs(res).mean(),len(pts)
cx,cy,rm=map(float,sys.argv[2:5]); a0,a1=map(int,sys.argv[5:7])
print(fit(cx,cy,int(rm),range(a0,a1,2)))
