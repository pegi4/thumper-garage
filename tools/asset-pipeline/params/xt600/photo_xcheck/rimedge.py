import numpy as np, json
g = np.load('gold.npy'); H,W = g.shape
def edge(c, rmin, rmax, skip=()):
    pts=[]
    for a in np.arange(0, 360, 2.0):
        if any(lo<=a<=hi for lo,hi in skip): continue
        t=np.radians(a); dx,dy=np.cos(t),np.sin(t)
        rs=np.arange(rmin,rmax)
        xs=(c[0]+rs*dx).astype(int); ys=(c[1]+rs*dy).astype(int)
        ok=(xs>=0)&(xs<W)&(ys>=0)&(ys<H)
        f=np.zeros(len(rs),bool); f[ok]=g[ys[ok],xs[ok]]
        # outermost gold pixel followed by >=12 non-gold, with >=8 gold in previous 20
        best=None
        for i in range(len(rs)-13):
            if f[i] and not f[i+1:i+13].any() and f[max(0,i-20):i].sum()>=8:
                best=i; break   # first such = outer edge of rim (tyre follows)
        if best is not None: pts.append((c[0]+rs[best]*dx, c[1]+rs[best]*dy, a))
    return np.array(pts)
def fit_ellipse(p):
    x,y=p[:,0],p[:,1]
    D=np.stack([x*x,x*y,y*y,x,y,np.ones_like(x)],1)
    _,_,Vt=np.linalg.svd(D); A,B,C,Dd,E,F=Vt[-1]
    M=np.array([[2*A,B],[B,2*C]]); cx,cy=np.linalg.solve(M,[-Dd,-E])
    return (A,B,C,Dd,E,F),(cx,cy)
def resid(coef,p):
    A,B,C,D,E,F=coef; x,y=p[:,0],p[:,1]
    v=A*x*x+B*x*y+C*y*y+D*x+E*y+F
    gx=2*A*x+B*y+D; gy=B*x+2*C*y+E
    return v/np.hypot(gx,gy)
out={}
for name,c,rmin,rmax,skip in [('rear',(450,845),120,260,()),('front',(1625,965),130,300,())]:
    p=edge(c,rmin,rmax,skip)
    for it in range(4):
        coef,cen=fit_ellipse(p[:,:2]); r=resid(coef,p[:,:2])
        keep=np.abs(r)<max(2.5*np.median(np.abs(r)),2.0); p=p[keep]
    coef,cen=fit_ellipse(p[:,:2]); r=resid(coef,p[:,:2])
    print(name,len(p),'centre',np.round(cen,1),'rms',np.sqrt((r**2).mean()).round(2))
    out[name]={'pts':p[:,:2].tolist(),'conic':list(map(float,coef)),'centre':list(map(float,cen))}
    print(' x range',p[:,0].min().round(),p[:,0].max().round(),' y range',p[:,1].min().round(),p[:,1].max().round())
import os; json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rim_edges.json'), 'w'))
