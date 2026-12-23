"""Finer cards for what stands close to the road, cut from CC0 photographs: single fir sprigs, flowering grass stalks, a yellow maple shoot,
bramble and bilberry sprays. sheet() -> two extra layers for pack.py as (layer offset, x, y, w, h, dict(col,n,ao,al), name, card metrics)."""
import numpy as np, math
from PIL import Image
from where import DL
def lin(c): return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def im(p,m='RGB',S=2048): return np.asarray(Image.open(p).convert(m).resize((S,S),Image.LANCZOS),np.float32)/255
def pieces(al,least=300):
    """separate things on one sheet -> masks at quarter size, biggest first"""
    m=al.reshape(512,4,512,4).max((1,3))>.3; lab=np.zeros(m.shape,int); k=0; out=[]
    for y,x in zip(*np.nonzero(m)):
        if lab[y,x]: continue
        k+=1; st=[(y,x)]; lab[y,x]=k; n=0; pts=[]
        while st:
            a,b=st.pop(); n+=1; pts.append((a,b))
            for c,d in ((a+1,b),(a-1,b),(a,b+1),(a,b-1),(a+1,b+1),(a-1,b-1),(a+1,b-1),(a-1,b+1)):
                if 0<=c<512 and 0<=d<512 and m[c,d] and not lab[c,d]: lab[c,d]=k; st.append((c,d))
        if n>least: p=np.array(pts); out.append((n,p.min(0)*4,p.max(0)*4+4,k))
    big=np.kron(lab,np.ones((4,4),int)); return [(lo,hi,big==k) for n,lo,hi,k in sorted(out,key=lambda q:-q[0])]
def cut(c,n,al,piece):
    lo,hi,m=piece; s=np.s_[max(0,lo[0]-2):hi[0]+2,max(0,lo[1]-2):hi[1]+2]; return dict(col=lin(c[s]),n=n[s]*2-1,ao=np.ones(al[s].shape,np.float32),al=al[s]*m[s])
def acg(a): P=DL+f'acg/{a}/{a}_2K-PNG_'; c,n,o=im(P+'Color.png'),im(P+'NormalGL.png'),im(P+'Opacity.png','L'); return [cut(c,n,o,p) for p in pieces(o)]
def ph(asset,stem,alpha,least=300): T=DL+f'ph/{asset}/textures/'; c,n,o=im(T+stem+'_diff_1k.jpg'),im(T+stem+'_nor_gl_1k.jpg'),im(T+alpha,'L'); return [cut(c,n,o,p) for p in pieces(o,least)]
def right(d): # grown upwards -> grown to the right
    f=lambda a: np.rot90(a,-1); n=f(d['n']); n=np.stack([n[...,1],-n[...,0],n[...,2]],-1); return dict(col=f(d['col']),n=n,ao=f(d['ao']),al=f(d['al']))
class Sheet:
    def __init__(s,W,H): s.W,s.H=W,H; s.c=np.zeros((H,W,3),np.float32); s.n=np.zeros((H,W,3),np.float32)+[0,0,1]; s.o=np.ones((H,W),np.float32); s.a=np.zeros((H,W),np.float32)
    def put(s,d,x,y,ang,size,tone=(1,1,1),ao=1.,foot=(.5,1.)):
        """d's foot at x,y, grown at ang from upright (clockwise), size: height in pixels"""
        h,w=d['al'].shape; k=size/h; c,sn=math.cos(ang),math.sin(ang); yy,xx=np.mgrid[0:s.H,0:s.W]; dx,dy=xx-x,yy-y
        u=(dx*c+dy*sn)/k+foot[0]*w; v=(-dx*sn+dy*c)/k+foot[1]*h; ok=(u>=0)&(v>=0)&(u<w-1)&(v<h-1)
        if not ok.any(): return
        q=max(1,int(round(1/k))); U,V=u[ok],v[ok]; A=0;C=0;N=0
        for i in range(q):
            for j in range(q): I=np.clip((V+(i+.5)/q/k-.5/k).astype(int),0,h-1),np.clip((U+(j+.5)/q/k-.5/k).astype(int),0,w-1); a=d['al'][I]; A=A+a; C=C+d['col'][I]*a[:,None]; N=N+d['n'][I]*a[:,None]
        f=np.maximum(A,1e-4)[:,None]; C=C/f*np.asarray(tone); N=N/f; A=A/q/q; N=np.stack([N[:,0]*c+N[:,1]*sn,-N[:,0]*sn+N[:,1]*c,N[:,2]],-1); a=A[:,None]
        s.c[ok]=s.c[ok]*(1-a)+C*a; s.n[ok]=s.n[ok]*(1-a)+N*a; s.o[ok]=s.o[ok]*(1-A)+ao*A; s.a[ok]=s.a[ok]*(1-A)+A
    def stem(s,P,w0,w1,col,ao=.8):
        P=np.asarray(P,float); yy,xx=np.mgrid[0:s.H,0:s.W]
        for i in range(len(P)-1):
            d=P[i+1]-P[i]; L=np.hypot(*d); t=np.clip(((xx-P[i][0])*d[0]+(yy-P[i][1])*d[1])/L/L,0,1); r=np.hypot(xx-P[i][0]-d[0]*t,yy-P[i][1]-d[1]*t); w=w0+(w1-w0)*(i+t)/(len(P)-1); a=np.clip(w/2+.5-r,0,1); m=a>0; g=a[m][:,None]
            s.c[m]=s.c[m]*(1-g)+np.asarray(col)*g; s.a[m]=np.maximum(s.a[m],a[m]); s.o[m]=s.o[m]*(1-a[m])+ao*a[m]
    def out(s): return dict(col=s.c,n=s.n,ao=s.o,al=s.a)
def sheet():
    R=np.random.default_rng(8); out=[]
    T=DL+'ph2k/twig_'; c,n,o,arm=im(T+'diff_2k.jpg'),im(T+'nor_gl_2k.jpg'),im(T+'alpha_2k.png','L'),im(T+'arm_2k.jpg'); S=[]
    for p in pieces(o):
        lo,hi,_=p
        if lo[1]<330 or lo[0]>1700 or hi[0]>1740 or hi[0]-lo[0]<350: continue
        d=cut(c,n,o,p); g=d['col'].mean(-1,keepdims=True); d['col']=np.clip((g+(d['col']-g)*.86)*1.7*[.92,1.,.98],0,1); S.append(d)
    print('sprigs',[d['al'].shape for d in S])
    S=S[:4]
    for i,d in enumerate(S): r=right(d); h,w=r['al'].shape; f=int(np.median(np.nonzero(r['al'][:,:max(4,w//30)]>.4)[0])); out.append((0,i%2*512,i//2*512,512,512,r,f'sprig{i}',dict(x0=0.,x1=1.,a=(f-h)/w,b=f/w)))
    st=acg('Foliage003'); st=sorted(st,key=lambda d:-d['al'].shape[0])[:4]
    for i,d in enumerate(st):
        h=d['al'].shape[0]; cutoff=int(h*.93); d={k:v[:cutoff] for k,v in d.items()}; h,w=d['al'].shape; g=d['col'].mean(-1,keepdims=True); d['col']=np.clip(g*1.5*[1.12,1.0,.70]*(.5)+d['col']*.7,0,1); foot=float(np.median(np.nonzero(d['al'][-40:]>.4)[1])) if (d['al'][-40:]>.4).any() else w/2
        q=Sheet(256,512); k=505/h; q.put(d,128+0*foot,511,0,min(505,505*(250/(w*k)) if w*k>250 else 505),foot=(.5,1.)); out.append((1,i*256,0,256,512,q.out(),f'stalk{i}',dict(sw=.5,sh=1.)))
    leaf=acg('LeafSet021'); brown=acg('LeafSet011'); heart=ph('shrub_03','shrub_03','Alpha_2k.png'); heart=[d for d in heart if .6<d['al'].shape[0]/d['al'].shape[1]<2.2][:6]; print(len(leaf),len(brown),len(heart))
    q=Sheet(512,512) # a maple shoot gone yellow: thin wands with pairs of leaves
    def shoot(q,leaves,wands,size,tones,stem,gap,droop):
        W=[]
        for (x0,x1,h,b) in wands:
            t=np.linspace(0,1,9); P=np.c_[256+(x0-.5)*512+(x1-x0)*512*t+b*60*np.sin(t*2.2),510-h*500*t]; q.stem(P,5,2,stem); W.append(P)
        L=[]
        for P in W:
            for i in range(2,9):
                for sd in (-1,1):
                    if R.random()<gap: continue
                    L.append((P[i][0],P[i][1],sd*(1.15+R.random()*.7)*(1-.45*i/8)+droop*sd,size*(.7+.5*R.random())*(1.1-.35*i/8),i))
            L.append((P[-1][0],P[-1][1],R.normal(0,.3),size*.8,8))
        R.shuffle(L)
        for j,(x,y,a,z,i) in enumerate(L): q.put(leaves[R.integers(len(leaves))],x,y,a,z,tones[R.integers(len(tones))]*(.75+.4*R.random()),ao=.45+.55*j/len(L))
    shoot(q,leaf,[(.5,.44,.94,.5),(.5,.80,.70,-.3),(.48,.16,.66,.3)],118,np.array([[1.15,.95,.45],[1.2,.80,.35],[.9,.95,.5]]),(.05,.035,.022),.22,0); out.append((1,0,512,512,512,q.out(),'maple',dict(sw=1.,sh=1.)))
    q=Sheet(512,512); shoot(q,heart+brown[:2],[(.5,.10,.55,1.2),(.5,.92,.60,-1.2),(.5,.38,.78,.6),(.5,.66,.86,-.4)],96,np.array([[.50,.62,.42],[.42,.55,.40],[.75,.50,.30],[.55,.62,.35]]),(.07,.022,.018),.12,.25); out.append((1,512,512,512,512,q.out(),'bramble',dict(sw=1.,sh=1.)))
    return out
if __name__=='__main__':
    X=sheet(); L=[np.zeros((1024,1024,3)),np.zeros((1024,1024,3))]
    for l,x,y,w,h,d,n,m in X:
        i=lambda a: np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).resize((w,h),Image.BOX),float)/255
        a=i(d['al'])[...,None]; L[l][y:y+h,x:x+w]=(i(np.clip(d['col'],0,1)**(1/2.2))*a+.55*(1-a)); print(n,m,d['al'].shape)
    import sys; Image.fromarray((np.concatenate(L,1)*255).astype(np.uint8)).save(sys.argv[1])
