"""Bakes -> assets/: foliage-{c,n,a}.webp strips, tree-{c,n,a}.webp strips, plants.bin/.json (near meshes)."""
import numpy as np,json,math,sys,os
from PIL import Image
from where import DL,OUT as AS; B=DL+'bake/'; PH=DL+'ph/'; O=AS
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from spruce_split import split
def srgb(x): return np.where(x<=.0031308,x*12.92,1.055*np.power(np.maximum(x,1e-6),1/2.4)-.055)
def rs(a,w,h):
    a=np.asarray(a,np.float32);
    if a.ndim==2: return np.asarray(Image.fromarray(a).resize((w,h),Image.BOX if a.shape[1]>=w else Image.BICUBIC))
    return np.stack([rs(a[...,i],w,h) for i in range(a.shape[-1])],-1)
def cell(d,w,h):
    """alpha-weighted resize, then colours spread outwards under the transparent pixels"""
    al=d['al'].astype(np.float32); A=rs(al,w,h); k=np.maximum(A,1e-3)[...,None]
    V=np.dstack([d['col'].astype(np.float32),d['n'].astype(np.float32),d['ao'].astype(np.float32)]); V=rs(V*al[...,None],w,h)/k
    m=A>.12; M=m.astype(np.float32)[...,None]; acc=V*M; wt=M.copy(); out=acc.copy(); have=m.copy(); a,b=acc,wt
    s=1
    while not have.all() and s<=max(w,h):
        for ax in (0,1):
            a=a+np.roll(a,s,ax)+np.roll(a,-s,ax); b=b+np.roll(b,s,ax)+np.roll(b,-s,ax)
        new=(~have)&(b[...,0]>1e-4); out[new]=a[new]/b[new]; have|=new; s*=2
        mx=b.max(); a=a/mx; b=b/mx
    out[~have]=V[m].mean(0) if m.any() else 0
    n=out[...,3:6]; n=n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-3); return srgb(np.clip(out[...,:3],0,1)),n*.5+.5,np.clip(out[...,6],0,1),A
class Strip:
    def __init__(s,W,H,N): s.c=np.zeros((H*N,W,3),np.float32); s.n=np.zeros((H*N,W,3),np.float32); s.a=np.zeros((H*N,W),np.float32); s.W=W;s.H=H
    def put(s,L,x,y,r): c,n,ao,a=r; h,w=a.shape; y+=L*s.H; s.c[y:y+h,x:x+w]=c; s.n[y:y+h,x:x+w]=np.dstack([n[...,:2],ao]); s.a[y:y+h,x:x+w]=a
    def save(s,nm,q,cols=1,half=False):
        if cols>1: f=lambda a: np.concatenate([a[i*(len(a)//cols):(i+1)*(len(a)//cols)] for i in range(cols)],1); s.c,s.n,s.a=f(s.c),f(s.n),f(s.a) # a webp is at most 16383 pixels high
        if half: s.n=rs(s.n,s.n.shape[1]//2,s.n.shape[0]//2)
        u=lambda v:(np.clip(v,0,1)*255+.5).astype(np.uint8)
        Image.fromarray(u(s.c)).save(O+nm+'-c.webp',quality=q[0],method=6); Image.fromarray(u(s.n)).save(O+nm+'-n.webp',quality=q[1],method=6); Image.fromarray(u(s.a)).save(O+nm+'-a.webp',quality=q[2],method=6)
        print(nm,[os.path.getsize(O+nm+f'-{x}.webp')//1024 for x in 'cna'],'KB')
def L(n): return np.load(B+n+'.npz',allow_pickle=True)
def tex(c,n,ao=None,gain=1,sat=1):
    c=np.asarray(Image.open(c).convert('RGB').resize((1024,1024),Image.LANCZOS),np.float32)/255; g=c.mean(-1,keepdims=True); c=np.clip((g+(c-g)*sat)*gain,0,1)
    n=np.asarray(Image.open(n).convert('RGB').resize((1024,1024),Image.LANCZOS),np.float32)/255
    a=np.ones((1024,1024),np.float32) if ao is None else np.asarray(Image.open(ao).convert('RGB').resize((1024,1024)),np.float32)[...,0]/255
    return c,n,a,np.ones((1024,1024),np.float32)
F=Strip(1024,1024,16); card={}
def reg(name,layer,x,y,w,h,**k): card[name]=dict(l=layer,u0=(x+1)/1024,v0=(y+1)/1024,u1=(x+w-1)/1024,v1=(y+h-1)/1024,**k)
for tag,base in (('spr',0),('sap',2)):
    for m in json.load(open(B+f'cards_{tag}.json')):
        q=m['q'];
        if q>=8: continue
        ly=base+q//4; x=0 if m['v']=='t' else 512; y=(q%4)*256; F.put(ly,x,y,cell(L(f'card_{tag}_{q}_{m["v"]}'),512,256)); reg(f'{tag}{q}{m["v"]}',ly,x,y,512,256,x0=m['x0'],x1=m['x1'],a=m['a'],b=m['b'])
for i,g in enumerate('GY'):
    for q in range(4): F.put(3+i,(q%2)*512,q//2*512,cell(L(f'card_beech{g}_{q}_t'),512,512)); reg(f'beech{g}{q}',3+i,(q%2)*512,q//2*512,512,512,x0=-.06,x1=1.18,a=-.62,b=.62)
for q in range(8): n=('grassG_','grassD_')[q//4]+str(q%4); F.put(5,(q//4)*512,(q%4)*256,cell(L('card_'+n),512,256)); reg(n,5,(q//4)*512,(q%4)*256,512,256,sw=1,sh=.5)
for q in range(4): F.put(6,(q%2)*512,q//2*512,cell(L(f'card_herb_{q}'),512,512)); reg(f'herb{q}',6,(q%2)*512,q//2*512,512,512,sw=1.1,sh=1.1)
for q in range(4): n=('fernc_','seed_')[q//2]+str(q%2); F.put(7,(q%2)*512,q//2*512,cell(L('card_'+n),512,512)); reg(n,7,(q%2)*512,q//2*512,512,512,sw=(1.3,.95)[q//2],sh=(1.3,1.05)[q//2])
T=PH+'fern_02/textures/'; c,n,a,_=tex(T+'fern_02_diff_1k.jpg',T+'fern_02_nor_gl_1k.jpg',T+'fern_02_arm_1k.jpg'); al=np.asarray(Image.open(T+'Alpha_2k.png').convert('L').resize((1024,1024),Image.BOX),np.float32)/255
lin=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); F.put(8,0,0,cell(dict(col=lin,n=n*2-1,ao=a,al=al),1024,1024))
T=PH+'fir_tree_01/textures/fir_tree_01_'
F.put(9,0,0,tex(T+'trunk_a_diff_1k.jpg',T+'trunk_a_nor_gl_1k.jpg',T+'trunk_a_arm_1k.jpg')); F.put(10,0,0,tex(T+'trunk_b_diff_1k.jpg',T+'trunk_b_nor_gl_1k.jpg',T+'trunk_b_arm_1k.jpg')); F.put(11,0,0,tex(T+'bark_diff_1k.jpg',T+'bark_nor_gl_1k.jpg',T+'bark_arm_1k.jpg'))
X=PH+'tex/'; F.put(12,0,0,tex(X+'bark_platanus_Diffuse.jpg',X+'bark_platanus_nor_gl.jpg',None,1.15,.45)); F.put(13,0,0,tex(X+'bark_brown_02_Diffuse.jpg',X+'bark_brown_02_nor_gl.jpg',X+'bark_brown_02_AO.jpg' if os.path.exists(X+'bark_brown_02_AO.jpg') else None))
from extra import sheet
for l,x,y,w,h,d,nm,k in sheet():
    if nm[:5]=='stalk': # hair-thin: a touch wider, or it is gone two steps away
        a=d['al']; d['al']=np.max([a,np.roll(a,1,1)],0)
    F.put(14+l,x,y,cell(d,w,h)); reg(nm,14+l,x,y,w,h,**k)
if '--mesh' not in sys.argv: F.save('foliage',(80,76,68),2)
# ── whole trees seen from eight sides ──
TREES=['fir_tree_01_a_LOD0','fir_tree_01_b_LOD0','fir_tree_01_c_LOD0','fir_sapling_medium_a_LOD0','fir_sapling_medium_b_LOD0','fir_sapling_medium_c_LOD0','beech_a','beech_b','beech_y','young_y','young_g']; short=['spruceA','spruceB','spruceC','sapA','sapB','sapC','beechA','beechB','beechY','youngY','youngG']
W=[]; I=None if '--mesh' in sys.argv else Strip(2048,1024,len(TREES))
for i,t in enumerate(TREES):
    wide=short[i][:3] in('sap','you')
    for k in range(8):
        d=L(f'imp_{t}_{k}')
        if k==0: W.append(dict(name=short[i],w=float(d['wh'][0]),h=float(d['wh'][1]),cols=4 if wide else 8,rows=2 if wide else 1))
        if I is None: continue
        if wide: I.put(i,(k%4)*512,k//4*512,cell(d,512,512))
        else: I.put(i,k*256,0,cell(d,256,1024))
if I: I.save('trees',(80,80,68),half=True)
# ── near meshes ──
V=[];meshes={}
class M:
    def __init__(s): s.p=[];s.n=[];s.u=[];s.l=[];s.a=[]
    def tri(s,p,n,u,l,a):
        k=len(p); s.p.append(np.asarray(p,np.float32)); s.n.append(np.asarray(n,np.float32)); s.u.append(np.asarray(u,np.float32)); s.l.append(np.full(k,l,np.uint8)); s.a.append(np.broadcast_to(np.asarray(a,np.float32),(k,2)) if np.ndim(a)<2 else np.asarray(a,np.float32))
    def grid(s,P,N,U,l,a):
        """P [rows][cols] -> triangles"""
        r,c=P.shape[:2]; i,j=np.meshgrid(np.arange(r-1),np.arange(c-1),indexing='ij'); i=i.ravel();j=j.ravel(); q=np.stack([i*c+j,(i+1)*c+j,(i+1)*c+j+1,i*c+j,(i+1)*c+j+1,i*c+j+1],1).ravel()
        s.tri(P.reshape(-1,3)[q],N.reshape(-1,3)[q],U.reshape(-1,2)[q],l,a.reshape(-1,2)[q])
    def end(s,name):
        P=np.concatenate(s.p);N=np.concatenate(s.n);U=np.concatenate(s.u);l=np.concatenate(s.l);a=np.concatenate(s.a); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-6)
        r=np.zeros(len(P),dtype=[('p','<f4',3),('u','<f4',2),('n','i1',3),('l','u1'),('a','u1',4)]); r['p']=P;r['u']=U;r['n']=(N*127).round();r['l']=l;r['a'][:,:2]=(np.clip(a,0,1)*255).round()
        u,inv=np.unique(r,return_inverse=True); meshes[name]=dict(u=u,i=inv.ravel()); print(name,'tris',len(inv)//3,'verts',len(u))
zup=lambda P:np.stack([P[...,0],-P[...,2],P[...,1]],-1)   # glTF y-up -> blender z-up
yup=lambda P:np.stack([P[...,0],P[...,2],-P[...,1]],-1)   # back to three.js
def frame(d,up): x=d/np.linalg.norm(d); z=up-x*np.dot(up,x); z/=np.linalg.norm(z); return np.stack([x,np.cross(z,x),z])
rg=np.random.default_rng(11)
def branchcards(m,root,d,L,name,crown,sc=1,roll=0,sprigs=6,sag=1.):
    """top view card (folded along the branch) and side view card of one real branch"""
    F3=frame(d,np.array([0,0,1.])); F3=np.stack([F3[0],F3[1]*math.cos(roll)+F3[2]*math.sin(roll),F3[2]*math.cos(roll)-F3[1]*math.sin(roll)]); t,s=card[name+'t'],card[name+'s']; k=L/(t['x1']-.05)
    def shade(P):
        c,R0,z0,z1=crown; r=np.hypot(P[...,0]-c[0],P[...,1]-c[1])/R0; h=(P[...,2]-z0)/(z1-z0); ao=np.clip(.25+.75*np.maximum(r,h-.35),0,1); return np.stack([ao,np.clip(r,0,1)],-1)
    def out(P): c,R0,z0,z1=crown; n=P-np.array([c[0],c[1],z0+(z1-z0)*.35]); n[...,2]*=.8; n/=np.linalg.norm(n,axis=-1,keepdims=True); return n
    # a bough is never a board: it leaves the trunk, sinks under its own weight and the tip lifts again
    X1=t['x1']; curve=lambda X: (.10*np.sin(np.pi*np.clip(X/X1,0,1)*.9)-.34*np.clip(X/X1,0,1)**1.6+.16*np.clip(X/X1,0,1)**4)*X1*sag
    nx=5; xs=np.linspace(0,1,nx); P=np.zeros((nx,3,3));U=np.zeros((nx,3,2)); mid=(0-t['a'])/(t['b']-t['a'])
    for i,x in enumerate(xs):
        X=t['x0']+(t['x1']-t['x0'])*x
        for j,g in enumerate((0,mid,1)): Y=t['a']+(t['b']-t['a'])*g; P[i,j]=root+(F3[0]*X+F3[1]*Y+F3[2]*(curve(X)-abs(Y)*.42))*k; U[i,j]=(t['u0']+(t['u1']-t['u0'])*x,t['v1']+(t['v0']-t['v1'])*g)
    N=out(P)*.45+F3[2]*.7; m.grid(P,N,U,t['l'],shade(P)*[.86,1])
    P=np.zeros((3,2,3));U=np.zeros((3,2,2))
    for i,x in enumerate((0,.5,1)):
        X=s['x0']+(s['x1']-s['x0'])*x
        for j,g in enumerate((0,1)): P[i,j]=root+(F3[0]*X+F3[2]*(s['a']+(s['b']-s['a'])*g+curve(X)))*k; U[i,j]=(s['u0']+(s['u1']-s['u0'])*x,s['v1']+(s['v0']-s['v1'])*g)
    N=out(P)*.8+F3[1]*.3; m.grid(P,N,U,s['l'],shade(P)*[.86,1])
    # single sprigs in front of it, above and below, each with its own light
    for i in range(sprigs):
        f=.30+.68*(i+.5)/sprigs; X=X1*f; sd=1 if i%2 else -1; a=sd*(1.05-.62*f)+rg.normal(0,.15); e=rg.normal(-.18,.22); c=card[f'sprig{rg.integers(4)}']; z=(.62+.5*rg.random())*(1.25-.45*f)*X1*.36; o=root+(F3[0]*X+F3[2]*(curve(X)+rg.normal(.02,.05)*X1))*k
        x_=F3[0]*math.cos(a)*math.cos(e)+F3[1]*math.sin(a)*math.cos(e)+F3[2]*math.sin(e); G=frame(x_,F3[2]+F3[1]*rg.normal(0,.35)); P=np.zeros((3,2,3));U=np.zeros((3,2,2))
        for q,x in enumerate((0,.55,1)):
            for j,y in enumerate((c['a'],c['b'])): P[q,j]=o+(G[0]*x+G[1]*y-G[2]*(.30*x*x+.10*abs(y)))*z*k; U[q,j]=(c['u0']+(c['u1']-c['u0'])*x,c['v1']+(c['v0']-c['v1'])*(j))
        m.grid(P,G[2]*.8+out(P)*.4,U,c['l'],np.clip(shade(P)*[1.12,1],0,1))
def tube(m,pts,rr,seg,layer,us,vs,ao):
    pts=np.asarray(pts,float); T=np.gradient(pts,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); ref=np.array([1.,0,0]) if abs(T[0][0])<.8 else np.array([0,1.,0]); n=len(pts); P=np.zeros((n,seg+1,3));N=P.copy();U=np.zeros((n,seg+1,2)); v=0
    for i in range(n):
        a=np.cross(T[i],ref);a/=np.linalg.norm(a);b=np.cross(T[i],a)
        if i:v+=np.linalg.norm(pts[i]-pts[i-1])*vs
        for j in range(seg+1): q=2*math.pi*j/seg;o=a*math.cos(q)+b*math.sin(q);N[i,j]=o;P[i,j]=pts[i]+o*rr[i];U[i,j]=(j/seg*us,v)
    m.grid(P[:, ::-1],N[:, ::-1],U[:, ::-1],layer,np.broadcast_to(np.array([ao,0.]),(n,seg+1,2)))
rng=np.random.default_rng(3)
P_={'a':(0,2,9),'b':(0,2,10),'c':(0,1,11)}
for c,(pb,pt,ly) in P_.items():
    m=M(); t=np.load(B+f'trunk_{c}.npz'); U=t['U'].copy(); U[:,1]=1-U[:,1]; m.tri(t['P'],t['N'],U,ly,(1,0))
    S=split('fir_tree_01',f'fir_tree_01_{c}_LOD0',pb,pt); BB=S['B']; P=zup(S['twig'][0]); lo,hi=np.percentile(P,1,0),np.percentile(P,99,0); crown=((lo+hi)[:2]/2,np.abs(P[:,:2]-((lo+hi)[:2]/2)).max()*.8,lo[2],hi[2]); cnt=np.bincount(S['twig'][4],minlength=len(BB))
    for i,b in enumerate(BB):
        if cnt[i]<200: continue
        r0,r1=zup(b[1]),zup(b[2]); d=r1-r0; ln=np.linalg.norm(d); d=d/ln
        if c=='c' and i%2: q=(0,3)[i//2%2]
        else: q=int(rng.integers(8))
        for z in range(3 if cnt[i]>60000 else 2 if cnt[i]>20000 else 1):
            dd=d+rng.normal(0,.28,3)*(z>0); branchcards(m,r0+(0 if z==0 else rng.normal(0,.2,3)),dd/np.linalg.norm(dd),max(ln*1.12,1.2)*(1 if z==0 else .85),f'spr{(q+z*3)%8}',crown,roll=rng.normal(0,.25),sprigs=6 if z==0 else 3)
    m.end('spruce'+c.upper())
for c in 'abc':
    from comp import prim,comps
    m=M(); S=split('fir_sapling_medium',f'fir_sapling_medium_{c}_LOD0',0,1); P0,_,_,I0,_=prim('fir_sapling_medium',f'fir_sapling_medium_{c}_LOD0',0); k,l=comps(P0,I0); big=np.bincount(l).argmax(); T=zup(P0[l==big]); H=T[:,2].max(); zs=np.linspace(0,H,8); pts=[T[np.abs(T[:,2]-z)<H/9].mean(0)*[1,1,0]+[0,0,z-.1*(z==0)] for z in zs]; tube(m,pts,np.linspace(.06*H/8,.006,8),7,11,1,.6,.7)
    P=zup(S['twig'][0]); lo,hi=np.percentile(P,1,0),np.percentile(P,99,0); crown=((lo+hi)[:2]/2,np.abs(P[:,:2]).max()*.75,lo[2],hi[2]); cnt=np.bincount(S['twig'][4],minlength=len(S['B'])); n=0
    # every wood component that starts at the trunk is a branch
    for i in range(k):
        v=zup(P0[l==i])
        if i==big or len(v)<12: continue
        r=np.hypot(v[:,0],v[:,1]); r0,r1=v[r.argmin()],v[r.argmax()]; ln=np.linalg.norm(r1-r0)
        if ln<.25: continue
        d=(r1-r0)/ln; w=1-(r0[2]/H)
        for z in range(2): dd=d+rng.normal(0,.22,3)*(z>0); branchcards(m,r0,dd/np.linalg.norm(dd),ln*(1.25,1.05)[z]+.25,f'spr{rng.integers(8)}' if rng.random()<.75 else f'sap{rng.integers(1,4)}',crown,roll=rng.normal(0,.3),sprigs=4 if z==0 else 0,sag=.8); n+=1
    # leader
    for z in range(3): a=rng.uniform(0,6.28); branchcards(m,np.array([pts[-3][0],pts[-3][1],H*.80]),np.array([math.cos(a)*.12,math.sin(a)*.12,1]),H*.2,f'spr{rng.integers(8)}',crown,sprigs=2,sag=0)
    m.end('sap'+c.upper())
for nm,sh in (('beech_a','beechA'),('beech_b','beechB'),('beech_y','beechY'),('young_y','youngY'),('young_g','youngG')):
    d=L('tree_'+nm); m=M(); g=str(d['g']);
    for pts,rr in d['wood']:
        pts=np.asarray(pts,float);rr=np.asarray(rr,float); r0=rr[0]
        if r0>.05:
            if len(pts)>9: s=np.linspace(0,len(pts)-1,9).astype(int); pts,rr=pts[s],rr[s]
            tube(m,pts,rr,9 if r0>.1 else 6,12,2 if r0>.1 else 1,.35,.8)
        elif r0>.016: s=[0,3,6,8] if len(pts)>8 else range(len(pts)); tube(m,pts[list(s)],rr[list(s)],3,12,.3,.35,.55)
    p,D,Up,sc,ty=d['sp_p'],d['sp_d'],d['sp_u'],d['sp_s'],d['sp_t']; z0,z1=p[:,2].min(),p[:,2].max(); R0=np.percentile(np.hypot(p[:,0],p[:,1]),92); ctr=np.array([0,0,z0+(z1-z0)*.4])
    for i in range(len(p)):
        F3=frame(D[i],Up[i]); cd=card[f'beech{g}{ty[i]}']; P=np.zeros((2,3,3));U=np.zeros((2,3,2))
        for a,x in enumerate((0,1)):
            for b,y in enumerate((0,.5,1)): X=cd['x0']+(cd['x1']-cd['x0'])*x;Y=cd['a']+(cd['b']-cd['a'])*y; P[a,b]=p[i]+(F3[0]*X+F3[1]*Y-F3[2]*(abs(Y)*.35+X*X*.16))*sc[i]; U[a,b]=(cd['u0']+(cd['u1']-cd['u0'])*x,cd['v1']+(cd['v0']-cd['v1'])*y)
        o=P-ctr; o/=np.linalg.norm(o,axis=-1,keepdims=True); r=np.hypot(P[...,0],P[...,1])/R0; h=(P[...,2]-z0)/(z1-z0); m.grid(P,o*.7+F3[2]*.5,U,cd['l'],np.stack([np.clip(.28+.72*np.maximum(r,h-.3),0,1),np.clip(r,0,1)],-1))
    m.end(sh)
for c in 'abcd':
    d=L(f'mesh_fern_02_{c}'); m=M(); P=d['P']-np.array([*((d['P'].min(0)+d['P'].max(0))/2)[:2],0]); U=d['U'].copy(); U[:,1]=1-U[:,1]; r=np.hypot(P[:,0],P[:,1])/.45; m.tri(P,d['N']*.5+np.array([0,0,.7]),U,8,np.stack([np.clip(.2+.8*np.maximum(r,P[:,2]*2.6),0,1),np.clip(r,0,1)],-1)); m.end('fern'+c.upper())
blob=b''; idx={}
for k,v in meshes.items():
    u=v['u'].copy(); u['p']=yup(u['p']); n=u['n'].astype(np.int16); u['n']=np.stack([n[:,0],n[:,2],-n[:,1]],-1).clip(-127,127); i=v['i'].astype('<u4' if len(u)>65535 else '<u2')
    a=u.tobytes(); b=i.tobytes(); b+=b'\0'*(-len(b)%4); idx[k]=dict(v=len(blob),n=len(u),i=len(blob)+len(a),c=len(i),u32=len(u)>65535); blob+=a+b
open(O+'plants.bin','wb').write(__import__('gzip').compress(blob,9,mtime=0)); json.dump(dict(stride=28,meshes=idx,cards=card,trees=W),open(O+'plants.json','w')); print('bin KB',len(blob)//1024)
