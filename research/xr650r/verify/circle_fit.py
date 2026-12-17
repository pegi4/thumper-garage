import sys, numpy as np
from PIL import Image
a=np.array(Image.open(sys.argv[1]).convert('L'))<140
ys,xs=np.nonzero(a)
def fit(cx,cy,r,tol,it=8):
    for _ in range(it):
        d=np.hypot(xs-cx,ys-cy); m=np.abs(d-r)<tol
        X=xs[m].astype(float);Y=ys[m].astype(float)
        A=np.c_[2*X,2*Y,np.ones_like(X)]; b=X**2+Y**2
        c=np.linalg.lstsq(A,b,rcond=None)[0]
        cx,cy=c[0],c[1]; r=np.sqrt(c[2]+cx**2+cy**2)
    return cx,cy,r,m.sum()
for args in [l.split() for l in sys.argv[2:]]:
    n=args[0]; v=list(map(float,args[1:]))
    print(n, ['%.1f'%q for q in fit(*v)])
