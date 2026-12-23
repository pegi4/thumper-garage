# The rider's workplace, modelled from scratch: bars, clamps, pad, controls, wide hand guards, front fender, dash case,
# hoses, gloves and jacket sleeves. Right hand local frame: f forward, u up, t outboard (mm). Output: dl/bake/cockpit.npz
import bpy, numpy as np, math, sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import openvdb as vdb
from where import DL,OUT as AS
rs=np.random.RandomState(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
V=lambda *a: np.array(a,dtype=np.float64)
nz=lambda v: v/np.linalg.norm(v)
STEER=V(-.4617,.887,0)
# ---------- the bar's centre line, metres, bike space, right half ----------
KEY=np.array([[.9967,1.107,0],[.9967,1.107,.095],[.985,1.114,.125],[.958,1.131,.165],[.936,1.1425,.205],[.915,1.1448,.28],[.8887,1.1455,.41]])
def path(P,n=200):
    P=np.asarray(P,float); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1)**.5)]; t=np.linspace(0,d[-1],n); out=np.zeros((n,3))
    m=np.gradient(P,d,axis=0)
    i=np.clip(np.searchsorted(d,t,'right')-1,0,len(P)-2); h=(d[i+1]-d[i]); s=(t-d[i])/h; a=2*s**3-3*s**2+1; b=s**3-2*s**2+s; c=3*s**2-2*s**3; e=s**3-s**2
    return a[:,None]*P[i]+(b*h)[:,None]*m[i]+c[:,None]*P[i+1]+(e*h)[:,None]*m[i+1]
BAR=path(KEY,400)
def frame(z):
    i=int(np.argmin(abs(BAR[:,2]-z))); o=BAR[i]; T=nz(BAR[min(i+3,399)]-BAR[max(i-3,0)]); F=nz(V(1,0,0)-T*T[0]); U=np.cross(T,F)
    if U[1]<0: U=-U
    return o,F,U,T
class Fr:
    def __init__(s,z): s.o,s.F,s.U,s.T=frame(z)
    def __call__(s,f,u,t): return s.o+(s.F*f+s.U*u+s.T*t)/1000.
    def M(s): return np.stack([s.F,s.U,s.T],1)
# ---------- mesh bookkeeping ----------
PARTS={}  # node -> list of dict(v,f,rgb,rough,metal,grain)
def put(node,v,tris,rgb,rough=.5,metal=0.,grain=0.,mirror=False,smooth=None):
    v=np.asarray(v,float); tris=np.asarray(tris,int); n=len(v)
    f=lambda x,k: np.broadcast_to(np.asarray(x,float),(n,k)).copy() if k>1 else np.broadcast_to(np.asarray(x,float),(n,)).copy()
    if mirror: v=v*[1,1,-1]; tris=tris[:,::-1]
    PARTS.setdefault(node,[]).append(dict(v=v,f=tris,rgb=f(rgb,3),rough=f(rough,1),metal=f(metal,1),grain=f(grain,1),smooth=smooth))
def fromobj(o,mods=True):
    dg=bpy.context.evaluated_depsgraph_get(); m=o.evaluated_get(dg).to_mesh(); m.calc_loop_triangles(); v=np.zeros(len(m.vertices)*3); m.vertices.foreach_get('co',v); t=np.zeros(len(m.loop_triangles)*3,int); m.loop_triangles.foreach_get('vertices',t)
    v=v.reshape(-1,3); t=t.reshape(-1,3); bpy.data.objects.remove(o); return v,t
def prim(kind,bev=.4,seg=2,**k):
    if kind=='box': bpy.ops.mesh.primitive_cube_add(size=1)
    elif kind=='cyl': bpy.ops.mesh.primitive_cylinder_add(radius=.5,depth=1,vertices=k.get('n',28))
    elif kind=='sph': bpy.ops.mesh.primitive_uv_sphere_add(radius=.5,segments=20,ring_count=12)
    o=bpy.context.object; o.scale=k['size']; bpy.ops.object.transform_apply(scale=True)
    if bev>0 and kind!='sph':
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=math.radians(40)
    return fromobj(o)
def basis(ax,ref=(0,1,0)):
    z=nz(np.asarray(ax,float)); r=np.asarray(ref,float); x=np.cross(r,z); x=nz(x) if np.linalg.norm(x)>1e-3 else nz(np.cross([1,0,0],z)); return np.stack([x,np.cross(z,x),z],1)
def cyl(node,a,b,d,mat,bev=.5,n=28,**k): # a,b metres; d mm
    a,b=np.asarray(a),np.asarray(b); L=np.linalg.norm(b-a)*1000; v,t=prim('cyl',bev,size=(d,d,L),n=n); put(node,((basis(b-a)@v.T).T)/1000+(a+b)/2,t,**mat,**k)
def box(node,fr,c,size,mat,bev=1.,seg=2,rot=None,**k): # in a frame, mm (f,u,t)
    v,t=prim('box',bev,seg,size=size)
    if rot is not None: v=(rot@v.T).T
    v=v+np.asarray(c); put(node,fr.o+(fr.M()@v.T).T/1000,t,**mat,**k)
def rot(ax,deg):
    a=math.radians(deg); c,s=math.cos(a),math.sin(a); return {'f':np.array([[1,0,0],[0,c,-s],[0,s,c]]),'u':np.array([[c,0,s],[0,1,0],[-s,0,c]]),'t':np.array([[c,-s,0],[s,c,0],[0,0,1]])}[ax]
def tube(node,P,r,mat,n=10,mirror=False,rib=None,pts=70,**k): # r mm, or function of 0..1
    C=path(P,pts) if len(P)>2 else np.linspace(P[0],P[1],pts); T=np.gradient(C,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; N=np.zeros_like(T); q=np.cross(T[0],[0,1,0]); q=nz(q) if np.linalg.norm(q)>.05 else nz(np.cross(T[0],[1,0,0]));
    for i in range(len(C)): q=nz(q-T[i]*q.dot(T[i])); N[i]=q
    B=np.cross(T,N); s=np.linspace(0,1,len(C)); rr=np.array([r(x) if callable(r) else r for x in s])/1000; a=np.arange(n)/n*2*np.pi
    v=(C[:,None]+rr[:,None,None]*(np.cos(a)[None,:,None]*N[:,None]+np.sin(a)[None,:,None]*B[:,None])).reshape(-1,3); I=np.arange(len(C)-1)[:,None]*n+np.arange(n); J=np.arange(len(C)-1)[:,None]*n+(np.arange(n)+1)%n
    I,J=I.ravel(),J.ravel(); put(node,v,np.r_[np.c_[I,J,J+n],np.c_[I,J+n,I+n]],**mat,mirror=mirror,**k)
def bolt(node,p,ax,d,mat=None,socket=True,**k):
    ax=nz(np.asarray(ax,float)); p=np.asarray(p); mat=mat or BOLT; cyl(node,p-ax*.001,p+ax*d*.00055,d,mat,bev=.5,n=24,**k)
    if socket: cyl(node,p+ax*d*.0005,p+ax*d*.00062,d*.52,dict(rgb=(.012,.012,.012),rough=.8,metal=0,grain=0),bev=0,n=6,**k)
    else: cyl(node,p+ax*d*.0005,p+ax*d*.0009,d*.72,mat,bev=.4,n=6,**k)
    cyl(node,p-ax*.0012,p+ax*.0004,d*1.5,dict(rgb=(.42,.42,.42),rough=.4,metal=1,grain=0),bev=.3,n=24,**k)
BLACK=dict(rgb=(.020,.021,.022),rough=.58,metal=0,grain=0); BARM=dict(rgb=(.030,.031,.033),rough=.40,metal=.6,grain=0); ALU=dict(rgb=(.50,.50,.49),rough=.36,metal=1,grain=0); CAST=dict(rgb=(.27,.275,.28),rough=.50,metal=1,grain=0); BOLT=dict(rgb=(.62,.61,.58),rough=.28,metal=1,grain=0); RUB=dict(rgb=(.016,.016,.016),rough=.80,metal=0,grain=.15); RED=dict(rgb=(.44,.030,.018),rough=.44,metal=0,grain=0)
HOSE=dict(rgb=(.018,.018,.019),rough=.5,metal=0,grain=0); GOLD=dict(rgb=(.42,.30,.12),rough=.35,metal=1,grain=0)
# ---------- signed distance modelling ----------
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def capsule(P,a,b,ra,rb):
    a,b=np.asarray(a,float),np.asarray(b,float); d=b-a; t=np.clip(((P-a)@d)/(d@d),0,1); return np.linalg.norm(P-(a+t[...,None]*d),axis=-1)-(ra+(rb-ra)*t),t
def grid(lo,hi,h): A=[np.arange(lo[i],hi[i]+h,h,dtype=np.float32) for i in range(3)]; return np.stack(np.meshgrid(*A,indexing='ij'),-1)
def mesh(fn,lo,hi,h,ratio):
    X=np.arange(lo[0],hi[0]+h,h,dtype=np.float32); parts=[]
    for i in range(0,len(X),48): parts.append(fn(grid((X[i],lo[1],lo[2]),(X[min(i+47,len(X)-1)]-1e-4,hi[1],hi[2]),h)[:len(X[i:i+48])]).astype(np.float32))
    D=np.concatenate(parts,0)/h; g=vdb.FloatGrid(3.); g.copyFromArray(np.clip(D,-3,3)); p,q=g.convertToQuads(isovalue=0); me=bpy.data.meshes.new('m'); me.from_pydata([],[],[]);
    v=np.asarray(p)*h+np.asarray(lo); me=bpy.data.meshes.new('m'); me.vertices.add(len(v)); me.vertices.foreach_set('co',v.astype(np.float32).ravel()); q=np.asarray(q)[:,::-1]; me.loops.add(q.size); me.loops.foreach_set('vertex_index',q.ravel().astype(np.int32)); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start',np.arange(0,q.size,4,dtype=np.int32)); me.update(calc_edges=True); me.validate()
    o=bpy.data.objects.new('m',me); bpy.context.collection.objects.link(o); d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio; v,t=fromobj(o);
    # outward?
    c=v.mean(0); n=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); vol=((v[t[:,0]]-c)*n).sum()
    if vol<0: t=t[:,::-1]
    print('sdf',D.shape,len(v),len(t)); return v,t
def N3(P,f,seed=0): # cheap smooth 3d noise 0..1
    q=P*f+seed*17.3; i=np.floor(q).astype(np.int64); w=q-i; w=w*w*(3-2*w); out=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1):
                h=(i[...,0]+a)*374761393+(i[...,1]+b)*668265263+(i[...,2]+c)*1274126177; h=(h^(h>>13))*1103515245; h=((h^(h>>16))&0xffff)/65535.
                out=out+h*(w[...,0] if a else 1-w[...,0])*(w[...,1] if b else 1-w[...,1])*(w[...,2] if c else 1-w[...,2])
    return out
# ================= glove =================
G=Fr(.352); WR=V(-80,6,12); ELB=V(.600,1.235,.535) # wrist (mm, hand frame); elbow, bike space
EL=(G.M().T@(ELB-G.o))*1000; ARM=nz(EL-WR)
MCP=[V(-6,43,-34),V(-1,46,-11.5),V(-4,43.5,11),V(-11,38,32)]
FING=[[V(36,40,-35),V(60,20,-34),V(63,-6,-32)],[V(41,42,-13),V(65,20,-12),V(66,-8,-11)],[V(33,31,11),V(41,1,11),V(25,-22,10)],[V(24,28,32),V(34,1,32),V(19,-19,30)]]
RAD=[(11.2,11.0,10.2,9.2),(11.7,11.4,10.4,9.4),(11.3,11.0,10.2,9.2),(10.2,9.8,9.2,8.4)]
def finger(P,i):
    J=[MCP[i]]+FING[i]; d=None; best=None
    for k in range(3):
        a,t=capsule(P,J[k],J[k+1],RAD[i][k],RAD[i][k+1]);
        # joints: pleats across the finger's back; phalanx: a stitched pad
        up=np.clip((P-J[k])@nz(np.cross([0,0,1.],J[k+1]-J[k]))/12,0,1)
        if k==0: q_=(t-.30)/.52; pad=ss(-.02,.06,q_)*ss(1.02,.94,q_)*ss(.16,.30,np.abs((q_*3)%1-.5)*-1+.5+.12); a=a-1.9*pad*ss(.30,.62,up)+.7*np.exp(-((up-.28)/.06)**2)*ss(.2,.3,t)*ss(.9,.8,t)
        else: a=a-.55*np.sin(t*20)*up*ss(.0,.1,t)*ss(.75,.5,t)
        if k==1: a=a-1.3*ss(.40,.5,t)*ss(.92,.84,t)*ss(.4,.7,up)
        d=a if d is None else smin(d,a,3.)
    return d
def fingers(P,ids):
    d=None
    for i in ids: a=finger(P,i); d=a if d is None else smin(d,a,.5)
    return d
def back(P): # palm, back of the hand, thumb root, wrist
    d=None
    for i in range(4): a,_=capsule(P,WR+V(8,2,(i-1.5)*9),MCP[i],16.5,11.6); d=a if d is None else smin(d,a,6.5)
    q=(P-V(-36,12,-2))/V(42,24,43); e=(np.linalg.norm(q,axis=-1)-1)*24; d=smin(d,e,9)
    a,_=capsule(P,V(-58,4,-20),V(-26,-14,-46),17,15); b,_=capsule(P,V(-26,-14,-46),V(4,-31,-45),14,12.4); c,_=capsule(P,V(4,-31,-45),V(28,-26,-36),12.2,10.5); th=smin(smin(a,b,5),c,3); d=smin(d,th,9)
    # wrist: an oval sleeve along the forearm
    r=P-WR; t=r@ARM; side=nz(np.cross(ARM,[0,1,0])); upv=np.cross(side,ARM); rad=np.sqrt(((r@side)/1.18)**2+((r@upv)/.94)**2); w=np.maximum(rad-(29.5+ss(6,46,t)*7),np.maximum(-t-6,t-62)); d=smin(d,w,9)
    return d
def handcoords(P): # v: 0 at the wrist .. 1 at the knuckles; w: across, -1 thumb side .. 1 little finger; up: on the back
    a=WR; b=(MCP[1]+MCP[2])/2; d=b-a; v=((P-a)@d)/(d@d); w=(P[...,2]-(a[2]+(b[2]-a[2])*np.clip(v,0,1)+2))/ (24+17*np.clip(v,0,1)); n=nz(np.cross([0,0,1.],d)); up=(P-a)@n-(0+0*v); return v,w,up
KN=lambda P: np.stack([np.linalg.norm((P-(MCP[i]+V(1,3,0)))/V(15.5,20,10.2),axis=-1) for i in range(4)],-1)
def armour(P): # hard knuckle shells: one oval cap over each knuckle, a groove round it
    k=KN(P).min(-1); v,w,up=handcoords(P); return ss(.98,.80,k)*ss(8,15,up)
def edge(w): return .70-.10*np.cos(w*2.2)+.05*np.sin(w*5.) # where the light cloth of the back meets the dark knuckle leather
def cuffedge(w): return .16+.05*np.cos(w*2.6)
def glove(P,ids=(2,3)):
    d=back(P); m=armour(P); v,w,up=handcoords(P); k=KN(P).min(-1); on=ss(2,9,up); r=P-WR; a=r@ARM
    d=d-m*2.6-ss(.62,.25,k)*ss(8,16,up)*1.8+.9*np.exp(-((k-.55)/.05)**2)*ss(8,15,up)+1.3*np.exp(-((k-1.06)/.07)**2)*ss(8,15,up) # cap, ring in it, groove round it
    E,C=edge(w),cuffedge(w); d=d-1.3*np.exp(-((v-E)/.020)**2)*on+1.0*np.exp(-((v-E+.045)/.012)**2)*on-1.1*np.exp(-((v-C)/.022)**2)*on+.8*np.exp(-((v-C-.05)/.012)**2)*on # rolled seams along the light cloth
    d=d+.9*np.exp(-((np.abs(w+.05*np.sin(v*9))-.40)/.035)**2)*ss(C+.06,C+.12,v)*ss(E-.05,E-.12,v)*on # two quilting lines down the back
    d=d+.8*np.exp(-((abs(w)-.93)/.03)**2)*ss(.24,.3,v)*ss(.8,.7,v)*ss(3,8,up)
    # leather gathers where the hand is bent back: soft folds across, more towards the wrist
    fo=np.sin(v*62+w*1.8+N3(P,.035,9)*7); d=d-1.5*(1-np.abs(fo))**2*ss(.50,.16,v)*ss(-6,6,up)-(N3(P,.05,3)-.5)*2.4*ss(.9,.5,m)-(N3(P,.12,4)-.5)*1.0
    st=ss(9,11,a)*ss(33,31,a); d=d-st*1.6; d=d+.8*np.exp(-((a-14)/.8)**2)+.8*np.exp(-((a-28)/.8)**2)
    f=fingers(P,ids); d=smin(d,f,2.6)
    if len(ids)<4: # stump for the two lever fingers
        for i in (0,1): s,_=capsule(P,MCP[i],MCP[i]+(FING[i][0]-MCP[i])*.18,RAD[i][0]-1.2,RAD[i][0]-1.6); d=smin(d,s,4)
    return smax(d,-(np.hypot(P[...,0],P[...,1])-16.2),1.0)
CH=(.034,.034,.036); GR=(.19,.19,.185); CARB=(.022,.022,.024); REDL=(.30,.020,.022)
def paintglove(P):
    n=len(P); rgb=np.tile(CH,(n,1)); rough=np.full(n,.82); grain=np.full(n,1.); v,w,up=handcoords(P); r=P-WR; a=r@ARM
    def lay(m,c,ro,g):
        nonlocal rgb,rough,grain; m=np.clip(m,0,1); rgb=rgb*(1-m[:,None])+np.asarray(c)*m[:,None]; rough=rough*(1-m)+ro*m; grain=grain*(1-m)+g*m
    E,C=edge(w),cuffedge(w); lay(ss(6,-4,up)*ss(-.1,.0,v),(.040,.038,.037),.74,.55)
    no=N3(P,.09,12); lay(ss(E+.01,E-.01,v)*ss(C-.01,C+.01,v)*ss(1.02,.96,abs(w))*ss(0,5,up),np.array(GR)[None]*(.62+.62*no[:,None]),.88,1.) # heathered cloth
    lay(np.exp(-((v-E)/.022)**2)*ss(1,6,up)+np.exp(-((v-C)/.024)**2)*ss(1,6,up),(.030,.030,.031),.62,.45)
    lay(ss(E+.01,E+.04,v)*ss(0,5,up),(.030,.030,.032),.66,.50); lay(armour(P),CARB,.40,.0)
    fz=ss(6,16,P[:,0]); lay(fz,(.040,.039,.040),.76,.55)
    for i in range(4):
        J=[MCP[i]]+FING[i]; _,t=capsule(P,J[0],J[1],1,1); dd,_=capsule(P,J[0],J[1],13,13); upf=((P-J[0])@nz(np.cross([0,0,1.],J[1]-J[0]))); lay((dd<3.6)*ss(.26,.30,t)*ss(.86,.80,t)*ss(5,8,upf),(.026,.026,.028),.46,0.)
    st=ss(9,11,a)*ss(33,31,a); lay(st,(.020,.020,.021),.62,.15); lay(ss(33,36,a),CH,.88,1.); return rgb,rough,grain
def addhand(node,fn,ratio,h,lo,hi):
    v,t=mesh(fn,lo,hi,h,ratio); rgb,ro,gr=paintglove(v)
    W=G.o+(G.M()@v.T).T/1000
    put(node+'R',W,t,rgb,ro,0.,gr); put(node+'L',W,t,rgb,ro,0.,gr,mirror=True)
Q=float(os.environ.get('VOX','.8'))
addhand('hand',lambda P: glove(P),.085*(Q/.8)**2,Q,(-142,-62,-78),(66,78,66))
addhand('lever',lambda P: smax(fingers(P,(0,1)),(MCP[0][0]+7)-P[...,0],2.),.13*(Q/.8)**2,Q,(-8,-22,-52),(82,66,8))
# ================= hand guard =================
H=Fr(.30)
PL=np.array([[40,-92],[66,-78],[92,-46],[106,0],[107,48],[94,92],[66,121],[30,136],[2,138]],float)
C2=path(np.c_[PL,np.zeros(len(PL))],220)[:,:2]; S2=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C2,axis=0),axis=1))]; S2/=S2[-1]
TOP=lambda a: np.interp(a,[0,.10,.26,.46,.64,.76,.84,.91,1],[20,30,43,66,97,106,92,52,20]); BOT=lambda a: np.interp(a,[0,.12,.3,.5,.72,.85,1],[-14,-24,-44,-60,-66,-40,-18])
def sm(f): x=np.linspace(0,1,300); y=f(x); k=np.exp(-np.linspace(-2,2,19)**2); k/=k.sum(); y=np.convolve(np.pad(y,9,'edge'),k,'valid'); return lambda a: np.interp(a,x,y)
TOP,BOT=sm(TOP),sm(BOT)
from mathutils import kdtree
def guardcoord(P):
    # lean the shield: the top flares forward and out
    u=P[...,1]; sh=np.where(u>0,(u/100)**2*16+u*.05,(u/60)**2*-12); f=P[...,0]-sh*.8; t=P[...,2]-sh*.45
    q=np.stack([f,t],-1).reshape(-1,2); best=np.full(len(q),1e9); idx=np.zeros(len(q),int)
    for i in range(0,len(C2),2):
        d=((q-C2[i])**2).sum(1); m=d<best; best[m]=d[m]; idx[m]=i
    T=np.gradient(C2,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; r=q-C2[idx]; along=(r*T[idx]).sum(1); a=S2[idx]+along/ (np.linalg.norm(np.diff(C2,axis=0),axis=1).sum()); s=r[:,0]*T[idx][:,1]-r[:,1]*T[idx][:,0]
    return s.reshape(u.shape),np.clip(a,-.05,1.05).reshape(u.shape),u,along.reshape(u.shape)
def guard(P):
    s,a,u,al=guardcoord(P); T,B=TOP(a),BOT(a); w=(u-B)/(T-B) # 0..1 up the shield
    rib=3.2*np.exp(-((w-.60-.10*np.sin(a*3))/.045)**2)*ss(.10,.2,a)*ss(.92,.8,a)+2.4*np.exp(-((w-.36)/.05)**2)*ss(.15,.25,a)*ss(.85,.7,a)
    step=4.*ss(.74,.80,w)*ss(.08,.2,a)
    off=s-rib-step; rim=2.4*np.exp(-((T-u)/4.5)**2)+1.6*np.exp(-((u-B)/4.5)**2); d=abs(off)-1.7-rim
    out=np.maximum(np.maximum(u-T,B-u),np.maximum((-.0-a)*380,(a-1.)*380)); d=smax(d,out,3.)
    # vents
    for c,wd in ((.40,.115),): d=smax(d,-(smax(abs(a-c)*380-wd*380,abs(w-.872)*(T-B)-3.4+(a-c)*14,6)),2.)
    return d
v,t=mesh(guard,(-14,-74,-100),(142,118,176),1.25,.085); s,a,u,_=guardcoord(v); W=H.o+(H.M()@v.T).T/1000
for mi in (False,True): put('fix',W,t,RED['rgb'],.40,0,0,mirror=mi)
# ================= fender =================
FX=[1.00,1.12,1.25,1.40,1.55,1.66,1.735,1.765]; FY=[.900,.948,.992,1.024,1.038,1.034,1.018,1.006]; FW=[.060,.076,.090,.096,.092,.074,.046,.014]
xs=np.linspace(1.0,1.765,300); smy=lambda y: np.convolve(np.pad(np.interp(xs,FX,y),25,'reflect',reflect_type='odd'),np.hanning(51)/np.hanning(51).sum(),'valid')
YY,WW=smy(FY),smy(FW)
def fender(P):
    x=P[...,0]/1000; z=abs(P[...,2])/1000; W=np.interp(x,xs,WW); W=np.where(x>1.72,np.sqrt(np.maximum(0,(1.768-x)/.048))*.047,W); k=z/np.maximum(W,.004); L=(x-1.0)/.765
    y=np.interp(x,xs,YY)-.020*np.clip(k,0,1.2)**3-.012*ss(.72,1.,k)*ss(.99,.8,L); c=.030-.012*L
    y=y+.0055*ss(c+.005,c-.004,z)*ss(.10,.2,L)*ss(.97,.86,L)-.0035*np.exp(-((z-c-.009)/.0035)**2)*ss(.1,.2,L)*ss(.95,.8,L)+.003*np.exp(-((k-.78)/.05)**2)*ss(.97,.8,L)
    d=(abs(P[...,1]/1000-y)*.93-.0016-.0016*np.exp(-((W-z)/.004)**2))*1000; return smax(d,smax((z-W)*1000,(1.0-x)*1000,2),2.)
v,t=mesh(fender,(996,860,-102),(1774,1066,102),1.5,.05); put('fix',v/1000,t,RED['rgb'],.40,0,0)
for x,z in ((1.10,.032),(1.10,-.032),(1.19,.034),(1.19,-.034)): bolt('fix',V(x,float(np.interp(x,xs,YY))+.0035,z),(-.25,1,0),9)
# ================= bars, clamps, pad =================
fb=np.r_[BAR[::-1]*[1,1,-1],BAR[1:]]; tube('fix',fb[::8],lambda s: 11.1+3.4*ss(.30,.36,s)*ss(.70,.64,s),BARM,n=18,pts=90)
v,t=prim('cyl',5,6,size=(47,47,128),n=56); r=np.hypot(v[:,0],v[:,1]); wr=(N3(v,.05,2)-.5)*2.8*ss(10,20,r)+.9*np.sin(v[:,2]*.42+N3(v,.03)*9)*ss(20,23,r)*ss(64,45,abs(v[:,2]))*.6; v[:,0]*=1+wr/24; v[:,1]*=1+wr/24
v,t=v,t
me=bpy.data.meshes.new('p'); me.from_pydata(v.tolist(),[],t.tolist()); o=bpy.data.objects.new('p',me); bpy.context.collection.objects.link(o)
def padsdf(P):
    r=np.hypot(P[...,0],P[...,1]*1.05); z=P[...,2]; an=np.arctan2(P[...,1],P[...,0]); d=smax(r-25.5,abs(z)-66,7); d=d-(N3(P,.055,2)-.5)*2.4-.45*np.sin(z*.55+N3(P,.03)*9+an*2)*ss(66,40,abs(z)); d=d+1.1*np.exp(-((an+2.45)/.035)**2)+.9*np.exp(-((abs(z)-57)/.8)**2); d=d-1.0*ss(2.05,1.98,abs(an-.2-1.6)+0)*0; return smax(d,-(r-14),1.)
bpy.data.objects.remove(o); v,t=mesh(padsdf,(-30,-30,-70),(30,30,70),.9,.14); O=V(.9967,1.107,0); up=STEER; fw=V(up[1],-up[0],0); M=np.stack([fw,up,V(0,0,1)],1)
put('fix',O+(M@v.T).T/1000,t,(.026,.026,.028),.70,0,.55)
class F2: pass
def fr2(o,F,U,T): f=Fr(0); f.o=np.asarray(o,float); f.F,f.U,f.T=map(np.asarray,(F,U,T)); return f
for s in (1,-1):
    c=fr2(V(.9967,1.107,s*.084),fw,up,V(0,0,1)); box('fix',c,(0,14.5,0),(50,13,23),ALU,2.6,3); box('fix',c,(0,-16,0),(52,20,25),CAST,2.5,3); cyl('fix',c(0,0,-12),c(0,0,12),41,ALU,bev=1.6,n=40); cyl('fix',c(0,-24,0),c(0,-48,0),30,CAST,bev=2)
    for f in (18,-18): bolt('fix',c(f,21,0),up,11.5)
    cyl('fix',c(0,20.2,-4),c(0,21.6,-4),4,dict(rgb=(.02,.02,.02),rough=.9,metal=0,grain=0),bev=0) # punch mark
# ================= dash case =================
D=fr2(V(1.050,1.158,0),(0,0,0),(0,0,0),(0,0,0)); dn=nz(V(-.66,.75,0)); D.T=dn; D.F=V(0,0,1); D.U=np.cross(dn,D.F);
if D.U[1]<0: D.U=-D.U; D.F=np.cross(D.U,D.T)
def dash(P):
    x,y,z=P[...,0],P[...,1],P[...,2]; w=59+6*ss(-24,4,y)-3*ss(6,28,y); d=smax(abs(x)-w,smax(abs(y)-29,(abs(x)*.62+y)-58,5),7); d=smax(d,smax(z-10,-16-z,4),3.5); bez=smax(smax(abs(x)-49,abs(y-1.5)-20.5,5),7.2-z,.6); d=smax(d,-bez,.8); d=d+.9*np.exp(-((smax(abs(x)-53,abs(y-1.5)-24.5,6))/.9)**2)*ss(6,8,z); return d
v,t=mesh(dash,(-68,-34,-20),(68,34,14),.9,.10); put('fix',D.o+(np.stack([D.F,D.U,D.T],1)@v.T).T/1000,t,(.022,.023,.024),.55,0,.0)
for x in (-1,1): bolt('fix',D(x*55.5,-14,10),dn,5.5); bolt('fix',D(x*53,17,10),dn,5.5)
for i in range(10): cyl('fix',D((i-4.5)*8.4,-26.2,8.5),D((i-4.5)*8.4,-26.2,10.6),4.2,dict(rgb=(.02+.001*i,.02,.02),rough=.2,metal=0,grain=.9+.0*i),bev=.5,n=12)
for s in (1,-1): box('fix',D,(s*36,-30,-12),(16,30,7),CAST,1.5,2); bolt('fix',D(s*36,-38,-8),dn,6)
# headlight shell: only its shoulders show beside the dash
def shell(P):
    q=P-V(1118,1092,0); q=np.stack([q[...,0]*.887+q[...,1]*.4617,-q[...,0]*.4617+q[...,1]*.887,q[...,2]],-1); d=smax(smax(abs(q[...,2])-112+ss(-10,70,q[...,1])*34,abs(q[...,1])-66,26),abs(q[...,0]-abs(q[...,2])**2*-.0016)-26,16); d=d-2.2*np.exp(-((abs(q[...,2])-46)/3.5)**2); return smax(d,-(d+3.2),1)if False else d
v,t=mesh(shell,(1020,1000,-122),(1200,1190,122),2.2,.12); put('fix',v/1000,t,RED['rgb'],.42,0,0)
# ================= controls =================
def perch(z,mi,dark=False):
    k=Fr(z); m=CAST; box('fix',k,(1,0,0),(32,34,17),m,4,3,mirror=mi); cyl('fix',k(0,0,-8.6),k(0,0,8.6),33,m,bev=1.5,mirror=mi)
    box('fix',k,(-15,0,0),(9,40,15),ALU,2,3,mirror=mi); [bolt('fix',k(-19,u,0),-k.F,8.5,mirror=mi) for u in (13,-13)]; return k
# front brake: master cylinder, reservoir, lever
k=perch(.222,False); box('fix',k,(30,4,-22),(24,24,62),CAST,5,4); box('fix',k,(24,27,-31),(37,22,52),dict(rgb=(.030,.031,.032),rough=.46,metal=.3,grain=0),5,4); box('fix',k,(24,40,-31),(41,6,56),BLACK,2.4,3); box('fix',k,(24,43.2,-31),(24,2,38),BLACK,.9,2)
for f,t0 in ((38,-52),(10,-10)): bolt('fix',k(f,42.5,t0),k.U,7,socket=False)
cyl('fix',k(12.6,27,-22),k(5.2,27,-22),11,dict(rgb=(.10,.075,.035),rough=.12,metal=0,grain=0),bev=1) # sight glass
cyl('fix',k(30,4,-52),k(30,4,-68),19,CAST,bev=1.5); cyl('fix',k(30,4,-60),k(30,16,-60),16,GOLD,bev=1.2); bolt('fix',k(30,17,-60),k.U,11,socket=False)
def lever(z,mi,node):
    k=Fr(z); PV=np.array([[36,-4],[46,14],[57,44],[63,84],[60,128],[62,150]],float); C=path(np.c_[PV,np.zeros(len(PV))],160)[:,:2]
    def f(P):
        q=np.stack([P[...,0],P[...,2]],-1); best=np.full(q.shape[:-1],1e9); a=np.zeros(q.shape[:-1])
        for i in range(0,160,2): d=np.hypot(*(np.moveaxis(q-C[i],-1,0))); m=d<best; best=np.where(m,d,best); a=np.where(m,i/159.,a)
        w=5.4+3.*ss(.18,.0,a)-.8*np.exp(-((a-.55)/.2)**2); hh=5.6-1.2*ss(.1,.5,a); d=smax(best-w,abs(P[...,1])-hh,3.4); d=smax(d,-(smax(best-2.1,hh-1.6-abs(P[...,1]),1.)+ss(.42,.36,a)*8+ss(.18,.24,a)*-0+ss(.24,.18,a)*8),1.)
        b=np.linalg.norm(P-V(62,0,152),axis=-1)-7.6; return smin(d,b,3)
    v,t=mesh(f,(24,-12,-16),(78,12,164),.95,.12); W=k.o+(k.M()@v.T).T/1000; put(node,W,t,(.55,.55,.54),.33,1.,0.,mirror=mi); return k
lever(.222,False,'brake'); bolt('fix',k(36,8,-4),k.U,10);
# kill switch, throttle housing
k=Fr(.247); cyl('fix',k(0,0,-8),k(0,0,8),34,BLACK,bev=2); box('fix',k,(-10,12,0),(22,26,17),BLACK,3,3); box('fix',k,(-19,17,0),(7,14,10),dict(rgb=(.42,.012,.012),rough=.4,metal=0,grain=0),1.4,3); box('fix',k,(-22,20,0),(3,2,6),dict(rgb=(.6,.6,.6),rough=.5,metal=0,grain=0),.3)
k=Fr(.274); cyl('fix',k(0,0,-12),k(0,0,8),43,BLACK,bev=3,n=40); box('fix',k,(16,8,-2),(30,26,19),BLACK,4,3); [bolt('fix',k(-14,u,8.4),k.T,5.5) for u in (12,-12)]; cyl('fix',k(0,0,9),k(0,0,13),50,RUB,bev=1.5,n=40); cyl('fix',k(0,0,13),k(0,0,17),42,RUB,bev=1.5,n=40)
tube('fix',[k(28,10,-6),k(48,8,-22),k(66,-8,-60),V(1.05,1.10,.10),V(1.03,1.02,.05)],3.4,HOSE,n=7,pts=26); tube('fix',[k(28,2,-6),k(46,0,-22),k(60,-20,-60),V(1.045,1.08,.09),V(1.02,1.0,.045)],3.4,HOSE,n=7,pts=26); cyl('fix',k(28,10,-6),k(40,9.5,-14),8,CAST,bev=1)
# clutch side
k=perch(.222,True); box('fix',k,(27,3,-8),(32,17,26),CAST,5,4,mirror=True); lever(.222,True,'clutch'); bolt('fix',k(36,8,-4),k.U,10,mirror=True); cyl('fix',k(34,3,-20),k(38,3,-34),14,ALU,bev=1,n=14,mirror=True); cyl('fix',k(38,3,-34),k(41,3,-44),10,GOLD,bev=.8,mirror=True)
tube('fix',[k(40,3,-42),k(46,6,-60),k(52,14,-92),V(1.085,1.185,.05),V(1.10,1.13,-.045),V(1.06,1.0,-.075)],lambda s: 5.4 if s<.10 else 3.6,HOSE,n=8,mirror=True,pts=34)
k=Fr(.186); cyl('fix',k(0,0,-6),k(0,0,6),31,CAST,bev=1.2,mirror=True); box('fix',k,(18,2,0),(22,12,12),CAST,3,3,mirror=True); tube('fix',[k(24,2,-2),k(32,3,14),k(36,2,34),k(36,0,46)],lambda s:4.2-1.*s,ALU,n=10,mirror=True,pts=26); bolt('fix',k(24,7,-1),k.U,7,mirror=True); tube('fix',[k(26,2,-8),k(34,0,-36),V(1.04,1.09,.10),V(1.02,1.0,.06)],2.8,HOSE,n=7,mirror=True,pts=22)
k=Fr(.253); cyl('fix',k(0,0,-12),k(0,0,12),35,BLACK,bev=2.5,n=36,mirror=True); box('fix',k,(-12,8,0),(20,30,24),BLACK,4,3,mirror=True); box('fix',k,(-21.5,12,0),(6,13,15),dict(rgb=(.055,.056,.058),rough=.5,metal=0,grain=0),1.5,3,mirror=True); box('fix',k,(-21.5,-3,3),(7,8,9),dict(rgb=(.45,.30,.03),rough=.5,metal=0,grain=0),2,3,mirror=True); [bolt('fix',k(-4,24,t0),k.U,4.5,mirror=True) for t0 in (-7,7)]
k=Fr(.282); cyl('fix',k(0,0,-3),k(0,0,1),48,RUB,bev=1.5,n=40,mirror=True); cyl('fix',k(0,0,1),k(0,0,5),41,RUB,bev=1.5,n=40,mirror=True)
for mi in (False,True): # grips, bar ends, guard mounts
    tube('fix',[BAR[int(np.argmin(abs(BAR[:,2]-z)))] for z in (.285,.35,.401)],lambda s: 15.9+.8*(np.sin(s*110)>0),RUB,n=16,mirror=mi,pts=60)
    k=Fr(.402); cyl('fix',k(0,0,-4),k(0,0,14),33,RUB,bev=3,mirror=mi); cyl('fix',H(2,2,132),H(2,2,140),24,ALU,bev=1.5,mirror=mi); bolt('fix',H(2,2,141),H.T,12,mirror=mi); k=Fr(.2);
    tube('fix',[k(4,-2,6),k(26,-16,9),k(46,-16,14)],7,CAST,n=10,mirror=mi,pts=18); bolt('fix',H(44,0,-93),nz(H.F*-.6-H.T*.75),11,mirror=mi)
# brake hose: from the master cylinder in a loop over the dash and down in front
k=Fr(.222); tube('fix',[k(30,10,-66),V(1.02,1.200,.135),V(1.06,1.226,.075),V(1.09,1.236,0),V(1.105,1.190,-.068),V(1.115,1.10,-.088),V(1.16,.95,-.095)],4.6,HOSE,n=12,pts=54)
A,B=k(30,10,-60),k(37,17,-88); cyl('fix',A,B,12.5,ALU,bev=.8); cyl('fix',A+(B-A)*.35,A+(B-A)*.5,15,ALU,bev=.6,n=6); cyl('fix',B,B+(B-A)*.35,11,BLACK,bev=.8)
for p in ((1.0,1.115,.112),(1.0,1.115,-.112)): cyl('fix',V(*p)-V(0,0,.0025),V(*p)+V(0,0,.0025),33,RUB,bev=.6)
# ================= sleeves: a cloth tube pushed together until it folds =================
def cloth():
    nu,nv=112,118; L0,L1=.405,.232; an=np.arange(nu)/nu*2*np.pi; vv=np.linspace(0,1,nv); r0=lambda s: .0455+.0205*ss(.0,.30,s)+.014*s
    seam=.5; v=np.zeros((nv,nu,3)); rr=r0(vv)[:,None]+0*an; v[...,0]=np.cos(an)*rr; v[...,1]=np.sin(an)*rr; v[...,2]=(vv*L0)[:,None]
    P0=v.reshape(-1,3).copy(); no=N3(P0*1000,.022,5)+.6*N3(P0*1000,.05,6)-.8; rad=np.c_[P0[:,0],P0[:,1],0*P0[:,0]]; rad/=np.linalg.norm(rad,axis=1)[:,None]; x=P0+rad*no[:,None]*.0065; idx=np.arange(nu*nv).reshape(nv,nu); w=np.ones(len(x)); w[idx[:4].ravel()]=0; w[idx[-3:].ravel()]=0
    cons=[]
    def add(A,B,st):
        A,B=A.ravel(),B.ravel(); cons.append((A,B,np.linalg.norm(P0[A]-P0[B],axis=1),st))
    r1=np.roll(idx,-1,1); r2=np.roll(idx,-2,1); r3=np.roll(idx,-3,1)
    for p in (0,1): add(idx[:,p::2],r1[:,p::2],1.); add(idx[p:-1:2],idx[p+1::2],1.)
    for p in (0,1): add(idx[p:-1:2],r1[p+1::2],.35); add(r1[p:-1:2],idx[p+1::2],.35)
    for p in range(3): add(idx[p:-2:3][: len(idx[p+2::3])],idx[p+2::3][: len(idx[p:-2:3])],.10)
    for p in (0,1,2,3): add(idx[:,p::4],r2[:,p::4],.10)
    prev=x.copy(); steps=420
    for it in range(steps):
        g=min(1,it/300.); Lc=L0+(L1-L0)*g; vel=(x-prev)*.90; prev=x.copy(); x=x+vel*w[:,None]; x[:,1]-=w*2.0e-5
        tw=.42*g
        for k_ in range(4): x[idx[k_]]=P0[idx[k_]]
        for k_ in (nv-3,nv-2,nv-1):
            q=P0[idx[k_]].copy(); c,s=math.cos(tw),math.sin(tw); X=q[:,0]*c-q[:,1]*s; Y=q[:,0]*s+q[:,1]*c; x[idx[k_]]=np.c_[X,Y-.012*g,q[:,2]-(L0-Lc)]
        for _ in range(9):
            for A,B,l,st in cons:
                d=x[B]-x[A]; n=np.linalg.norm(d,axis=1)+1e-9; wA,wB=w[A],w[B]; s=wA+wB; c=((n-l)/n*st/np.maximum(s,1e-6))[:,None]*d; np.add.at(x,A,c*wA[:,None]) if False else None; x[A]+=c*wA[:,None]; x[B]-=c*wB[:,None]
            # the arm inside
            s=np.clip(x[:,2]/Lc,0,1); ra=.0405+.0165*s; c0=np.c_[0*s,-.012*s*g]; q=x[:,:2]-c0; n=np.hypot(q[:,0],q[:,1]); m=(n<ra)&(w>0); x[m,:2]=c0[m]+q[m]/n[m,None]*ra[m,None]
    X=x.reshape(nv,nu,3)
    for _ in range(2): X[1:-1]=X[1:-1]*.6+.1*(X[:-2]+X[2:]+np.roll(X,1,1)[1:-1]+np.roll(X,-1,1)[1:-1])
    I=idx[:-1].ravel(); J=r1[:-1].ravel(); T=np.r_[np.c_[I,J,J+nu],np.c_[I,J+nu,I+nu]]; return X.reshape(-1,3),T,np.repeat(vv,nu),np.tile(an,nv),L1
X,T,sv,su,L1=cloth()
def folds(X,s,u): # what an arm bent at the bars does to a waxed jacket: deep slanted folds, crisp on their crests, stacked up at the cuff
    n=lambda f,k: N3(np.c_[np.cos(u)*40,np.sin(u)*40,s*230],f,k); h=0
    for amp,fr,sl,ph,k,wd in ((7.5,3.1,1.5,.4,1,(.02,.95)),(5.2,5.3,-1.2,2.1,2,(.0,.8)),(3.4,9.0,.9,4.0,3,(-.1,.55)),(2.0,15.,-.6,1.0,4,(-.1,.9))):
        q=(s*fr+sl*np.cos(u-ph)*.55+n(.020,k)*1.3)*np.pi; r=(1-np.abs(np.sin(q)))**1.7; m=ss(.35,.62,n(.026,k+20)+.12*np.cos(u-ph)); h=h+amp*r*m*ss(wd[0],wd[0]+.12,s)*ss(wd[1]+.15,wd[1],s)
    h=h-1.6+(n(.07,31)-.5)*1.4; rad=np.hypot(X[:,0],X[:,1]); return X*np.c_[1+h/1000/rad,1+h/1000/rad,np.ones(len(X))]
sv0=sv.copy(); X=folds(X,sv,su)*1.0; wrist=G.o+(G.M()@(WR+ARM*31))/1000; ax=nz(ELB-wrist); side=-nz(np.cross(ax,[0,1,0])); upv=-np.cross(side,ax)
# cuff: a knitted band
cuff=ss(.075,.06,sv); rr=np.hypot(X[:,0],X[:,1]); k=1+cuff*(.02*np.sin(su*46)); X[:,0]*=k; X[:,1]*=k; W=wrist+(np.stack([side,upv,ax],1)@X.T).T
base=np.tile((.060,.063,.070),(len(X),1)); a=np.angle(np.exp(1j*(su-1.05))); st=ss(.34,.31,abs(a))*ss(.10,.115,sv); base=base*(1-st[:,None])+np.array((.25,.022,.022))*st[:,None]; l2=ss(.39,.37,abs(a))*ss(.345,.365,abs(a))*ss(.10,.115,sv); base=base*(1-l2[:,None])+np.array((.30,.30,.29))*l2[:,None]; base=base*(1-.35*cuff[:,None])
for n,mi in (('sleeveR',False),('sleeveL',True)): put(n,W,T,base,.80,0,1.,mirror=mi)
SK=sv
# ================= bake occlusion, write =================
names=list(PARTS); V0=[];F0=[];C0=[];node=[];n=0
for ni,k in enumerate(names):
    for p in PARTS[k]: V0.append(p['v']); F0.append(p['f']+n); C0.append(np.c_[p['rgb'],p['rough'],p['metal'],p['grain'],np.full(len(p['v']),ni)]); n+=len(p['v'])
V0=np.concatenate(V0); F0=np.concatenate(F0); C0=np.concatenate(C0); me=bpy.data.meshes.new('all'); me.vertices.add(len(V0)); me.vertices.foreach_set('co',(V0*[1,1,1]).astype(np.float32).ravel()); me.loops.add(F0.size); me.loops.foreach_set('vertex_index',F0.ravel().astype(np.int32)); me.polygons.add(len(F0)); me.polygons.foreach_set('loop_start',np.arange(0,F0.size,3,dtype=np.int32)); me.update(calc_edges=True)
ob=bpy.data.objects.new('all',me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active=ob; ob.select_set(True)
for p in me.polygons: p.use_smooth=True
me.set_sharp_from_angle(angle=math.radians(38)); me.materials.append(bpy.data.materials.new('m')); me.materials[0].use_nodes=True
s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=96; pr=bpy.context.preferences.addons['cycles'].preferences
try:
    pr.compute_device_type='OPTIX'; pr.get_devices(); [setattr(d,'use',d.type=='OPTIX') for d in pr.devices]; s.cycles.device='GPU'
except Exception as e: print(e)
w=bpy.data.worlds.new('w'); s.world=w; w.light_settings.distance=.09; ca=me.color_attributes.new('ao','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=ca; s.render.bake.target='VERTEX_COLORS'; bpy.ops.object.bake(type='AO')
ao=np.zeros(F0.size*4,np.float32); ca.data.foreach_get('color',ao); ao=ao.reshape(-1,4)[:,0]; nr=np.zeros(F0.size*3,np.float32); me.corner_normals.foreach_get('vector',nr); nr=nr.reshape(-1,3)
# corners with one normal share a vertex again; edges: how sharp the mesh turns at the vertex
key=np.c_[F0.ravel(),np.round(nr*40).astype(int)]; _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); cnt=np.bincount(inv); aov=np.bincount(inv,ao)/cnt; src=F0.ravel()[first]
E=np.r_[F0[:,[0,1]],F0[:,[1,2]],F0[:,[2,0]]]; vn=np.zeros_like(V0); np.add.at(vn,F0.ravel(),nr); vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-9; d=V0[E[:,1]]-V0[E[:,0]]; l=np.linalg.norm(d,axis=1)+1e-9; cu=((vn[E[:,1]]-vn[E[:,0]])*d).sum(1)/l/l; sm_=np.zeros(len(V0)); c=np.zeros(len(V0)); np.add.at(sm_,E[:,0],cu); np.add.at(c,E[:,0],1); np.add.at(sm_,E[:,1],cu); np.add.at(c,E[:,1],1); cur=np.clip(sm_/np.maximum(c,1)*.0022*.5+.5,0,1)
np.savez(DL+'bake/cockpit.npz',v=V0[src],n=nr[first],ao=aov,cur=cur[src],c=C0[src],f=inv.reshape(-1,3),names=np.array(names),wrist=wrist,elbow=ELB,mcp=G.o+(G.M()@(MCP[0]+MCP[1])/2)/1000,mcpaxis=G.T,brake=Fr(.222)(36,0,-4),leverup=Fr(.222).U,dash=np.stack([D.o,D.F,D.U,D.T]),grip=np.stack([G.o,G.T]))
print('verts',len(src),'tris',len(F0),{k:sum(len(p['f']) for p in PARTS[k]) for k in names})
