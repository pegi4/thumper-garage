"""Foliage and grass atlases composed from CC0 photo-scanned twigs, leaves and blades (credits in assets/CREDITS.md).
 Atlas rows run base -> tip along +v (row 0 = v 0). Layout is mirrored in src/sim/world/foliage.js."""
import numpy as np, glob, os, sys, math
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
D='build/dl/'; O='src/sim/world/assets/'; rng=np.random.default_rng(5)
def load(d,a):
    c=np.asarray(Image.open(d).convert('RGB')).astype(float); m=np.asarray(Image.open(a).convert('L')).astype(float); return np.dstack([c,m])
def sprites(img,minpx,box=None,keep=None):
    m=img[...,3]>90
    if box: b=np.zeros_like(m); b[box[1]:box[3],box[0]:box[2]]=1; m=m&b.astype(bool)
    lab,n=nd.label(nd.binary_dilation(m,iterations=2)); out=[]
    for i,sl in enumerate(nd.find_objects(lab)):
        k=(lab[sl]==i+1);
        if k.sum()<minpx: continue
        s=img[sl].copy(); s[...,3]*=k; out.append((sl[1].start,sl[0].start,s))
    return out
class Pen:
    """paste rotated sprites; sprite axis = up (base at bottom centre)"""
    def __init__(s,w,h): s.im=Image.new('RGBA',(w,h),(0,0,0,0)); s.c={}
    def put(s,key,spr,x,y,ang,L,lum=(1,1,1),pivot=(.5,1.),wide=1.):
        """ang: direction the tip points to, radians, 0 = +x, pi/2 = +y(down in memory = toward the tip of the card)"""
        k=(key,round(L/4),round(wide*8));
        if k not in s.c:
            h,w=spr.shape[:2]; f=max(4,round(L/4)*4)/h; s.c[k]=Image.fromarray(spr.clip(0,255).astype(np.uint8),'RGBA').resize((max(2,int(w*f*wide)),max(4,int(h*f))),Image.LANCZOS)
        t=s.c[k]; w,h=t.size; deg=-(math.degrees(ang)+90)                       # PIL rotates counter-clockwise on screen
        r=t.rotate(deg,Image.BICUBIC,expand=True); a=math.radians(deg); px,py=(pivot[0]-.5)*w,(pivot[1]-.5)*h
        rx=px*math.cos(a)+py*math.sin(a); ry=-px*math.sin(a)+py*math.cos(a)
        q=np.asarray(r).astype(float); q[...,:3]*=np.array(lum); q=Image.fromarray(q.clip(0,255).astype(np.uint8),'RGBA')
        s.im.alpha_composite(Image.new('RGBA',(1,1))) if False else None
        X,Y=int(x-r.width/2-rx),int(y-r.height/2-ry); tmp=Image.new('RGBA',s.im.size,(0,0,0,0));
        x0,y0=max(0,-X),max(0,-Y); x1,y1=min(q.width,s.im.width-X),min(q.height,s.im.height-Y)
        if x1<=x0 or y1<=y0: return
        s.im.alpha_composite(q.crop((x0,y0,x1,y1)),(X+x0,Y+y0))
    def stick(s,pts,w0,w1,col):
        d=ImageDraw.Draw(s.im); n=len(pts)-1
        for i in range(n): d.line([tuple(pts[i]),tuple(pts[i+1])],fill=tuple(int(v) for v in col)+(255,),width=max(1,int(round(w0+(w1-w0)*i/n))))
    def arr(s): return np.asarray(s.im).astype(float)
def grade(s,mul,sat=1.):
    s=s.copy(); L=(s[...,:3]@[.3,.59,.11])[...,None]; s[...,:3]=(L+(s[...,:3]-L)*sat)*np.array(mul); return s
def jit(a): return 1+rng.uniform(-a,a)
def bleed(a):
    m=a[...,3]>40; idx=nd.distance_transform_edt(~m,return_distances=False,return_indices=True); a=a.copy(); a[...,:3]=a[idx[0],idx[1],:3]; return a
def foliage():
    tw=load(glob.glob(D+'fir_sapling_medium/*twigs_diff_2k.png')[0],glob.glob(D+'fir_sapling_medium/*twigs_alpha_2k.png')[0])
    T=[s for x,y,s in sprites(tw,2500,(380,0,2048,1720))]; T.sort(key=lambda s:-s.shape[0]*s.shape[1]); T=[t for t in T if t.shape[:2] not in ((266,221),(72,48))]; print('twigs',[t.shape for t in T])   # two bits of stem, not twigs
    big=[grade(t,(.80,.98,.86),.95) for t in T[:2]]; mid=[grade(t,(.80,.98,.86),.95) for t in T[2:4]]; small=[grade(t,(.84,1.02,.84),1.) for t in T[4:]]
    A=np.zeros((2048,2048,4))
    def spruce_fan(W,H):
        p=Pen(W,H); ax=lambda t:(W/2+10*math.sin(t*5),20+t*(H-60))
        jobs=[]
        for k in range(24):
            t=.05+.90*k/23; sd=1 if k%2 else -1; L=(W*.50)*(1-t)**.62*(.42+.58*min(1,t*3.2))*jit(.10)+36; jobs.append((t,sd,L,math.pi/2-sd*(1.02-.30*t)*jit(.06)))
        for lay in range(2):
            for t,sd,L,a in jobs:
                x0,y0=ax(t); n=max(2,int(L/46));
                p.stick([(x0+math.cos(a)*L*.8*q,y0+math.sin(a)*L*.8*q) for q in np.linspace(0,1,5)],6,2,(58,44,34)) if lay==0 else None
                for i in range(n):
                    f=(i+.35)/n; x=x0+math.cos(a)*L*f*.86; y=y0+math.sin(a)*L*f*.86; lum=(.50 if lay==0 else .82)*(.72+.5*f)*jit(.14)
                    for s2 in ((-1,1) if lay==0 else (rng.choice([-1,1]),)):
                        z=mid if rng.random()<.6 else small; j=rng.integers(len(z)); p.put((id(z),j),z[j],x,y,a+s2*(.55 if lay==0 else .22)*jit(.4),rng.uniform(70,110)*(1 if lay==0 else .95),(lum*.96,lum,lum*.94))
                z=big if lay==1 else mid; j=rng.integers(len(z)); lum=(.62 if lay==0 else 1.0)*jit(.1); p.put((id(z),j,'t'),z[j],x0+math.cos(a)*L*.55,y0+math.sin(a)*L*.55,a,min(170,L*.62),(lum,lum,lum*.92))
        p.stick([ax(t) for t in np.linspace(0,.8,9)],11,3,(66,50,38))
        for t in np.linspace(.06,.9,17):
            x,y=ax(t); j=rng.integers(len(mid)); lum=.95*jit(.1); p.put(('m',j),mid[j],x,y,math.pi/2+rng.uniform(-.5,.5),rng.uniform(80,120),(lum,lum,lum*.93))
        x,y=ax(.88); p.put(('b',0),big[0],x,y,math.pi/2,H-y-6,(1.05,1.08,.95)); return p.arr()
    def spruce_side(W,H):                       # u = 0 upper side ... 1 lower side: branchlets hang
        p=Pen(W,H); ax=lambda t:(W*.17-W*.03*math.sin(t*3.1)+W*.05*t,16+t*(H-50))
        for lay in range(3):
            for k in range(34):
                t=.03+.93*(k+rng.random()*.6)/34; x0,y0=ax(t); L=W*.70*(.35+.65*math.sin(math.pi*min(1,.16+t*.86))**.9)*(1-.35*t)*rng.uniform(.62,1.05)*(1-.12*lay)
                a=rng.uniform(-.16,.36)+.12*t; n=max(2,int(L/62))
                for i in range(n):
                    f=(i+.1)/n; lum=(.46,.70,.95)[lay]*(.70+.42*f)*jit(.13); z=mid if i<n-1 else (big if L>240 else mid); j=rng.integers(len(z)); a2=a+f*.18
                    p.put((id(z),j),z[j],x0+math.cos(a2)*L*f*.86,y0+math.sin(a2)*L*f*.86,a2+rng.uniform(-.22,.22),rng.uniform(88,128),(lum*.96,lum,lum*.92))
        p.stick([ax(t) for t in np.linspace(0,.85,9)],14,4,(64,49,38))
        for t in np.linspace(.03,.93,24):
            x,y=ax(t); j=rng.integers(len(mid)); lum=1.02*jit(.1); p.put(('m',j),mid[j],x,y,math.pi/2+rng.uniform(-.75,.75),rng.uniform(74,112),(lum,lum,lum*.93))
        return p.arr()
    lv=load(glob.glob(D+'island_tree_01/*leaves_diff_2k.png')[0],glob.glob(D+'island_tree_01/*leaves_alpha_2k.png')[0]); lv=lv[:,:]
    LV=[s for x,y,s in sprites(lv,20000)]; print('leaves',len(LV)); LV=[grade(s,(.86,.98,.90),.72) for s in LV]
    def spray(W,H,leafL,twigs,dens,col=(1,1,1),droop=0.):
        p=Pen(W,H); ax=lambda t:(W/2+W*.06*math.sin(t*4.2),14+t*(H*.86))
        jobs=[]
        for k in range(twigs):
            t=.10+.84*k/(twigs-1); sd=1 if k%2 else -1; jobs.append((t,sd,W*.54*(1-t**2.2*.62)*(.62+.38*min(1,t*4))*jit(.14),math.pi/2-sd*(.98-.30*t)*jit(.15)))
        for lay in range(3):
            if lay<2:
                for t,sd,L,a in jobs: x0,y0=ax(t); p.stick([(x0+math.cos(a)*L*q,y0+math.sin(a)*L*q) for q in (0,.5,.9)],5,2,(70,58,46))
                p.stick([ax(t) for t in np.linspace(0,1,9)],9,3,(78,66,54))
            for t,sd,L,a in jobs+[(.45,1,H*.5,math.pi/2)]:
                x0,y0=ax(t); n=int(L/leafL*dens)
                for i in range(n):
                    f=.10+.92*(i+rng.random()*.5)/n; s2=1 if i%2 else -1; j=rng.integers(len(LV)); lum=(.45,.74,1.0)[lay]*(.80+.25*f)*jit(.2); w=rng.uniform(.6,1.0)
                    o=rng.uniform(-9,9); c=(lum*col[0]*jit(.06),lum*col[1],lum*col[2])
                    p.put(('l',j),LV[j],x0+math.cos(a)*L*f+o,y0+math.sin(a)*L*f+o*.5,a+s2*rng.uniform(.35,1.05),leafL*rng.uniform(.8,1.2),c,wide=w)
        return p.arr()
    def larch(W,H):                             # soft needles in rosettes along thin bare twigs, light between them
        p=Pen(W,H); ax=lambda t:(W*.5+22*math.sin(t*4),14+t*(H-50)); d=ImageDraw.Draw(p.im); twigs=[]
        for k in range(24):
            t=.03+.92*k/23; sd=1 if k%2 else -1; L=W*.45*(1-t)**.55*(.45+.55*min(1,t*3))*rng.uniform(.55,1.12)+40; a=math.pi/2-sd*(1.10-.35*t)*jit(.16); x0,y0=ax(t); c=rng.uniform(-.35,.35)
            twigs.append([(x0+math.cos(a+c*q)*L*q,y0+math.sin(a+c*q)*L*q) for q in np.linspace(0,1,9)])
            if L>170:                               # side twig
                x1,y1=twigs[-1][3]; b=a+sd*.8*jit(.3); twigs.append([(x1+math.cos(b)*L*.42*q,y1+math.sin(b)*L*.42*q) for q in np.linspace(0,1,5)])
        twigs.append([ax(t) for t in np.linspace(.0,1,24)])
        def rosette(x,y,a,R,lum):
            for _ in range(26):
                b=a+rng.normal(0,1.0); r=R*rng.uniform(.6,1.08); l=lum*rng.uniform(.72,1.22); m=(x+math.cos(b)*r*.55+rng.normal(0,1),y+math.sin(b)*r*.55+1); e=(m[0]+math.cos(b)*r*.45,m[1]+math.sin(b)*r*.45)
                col=np.array([104,132,58]) if rng.random()<.75 else np.array([134,150,74]); d.line([(x,y),m],fill=tuple(int(v) for v in (col*l*.86).clip(0,255))+(255,),width=4); d.line([m,e],fill=tuple(int(v) for v in (col*l*1.1).clip(0,255))+(255,),width=3)
        for lay,lum in ((0,.60),(1,1.)):
            for pts in twigs:
                p.stick(pts,8 if len(pts)>9 else 5,3,(104,82,56)); seg=[math.hypot(b[0]-a[0],b[1]-a[1]) for a,b in zip(pts,pts[1:])]; T0=sum(seg); n=max(3,int(T0/29))
                for i in range(n):
                    f=(i+rng.uniform(.2,.8)*(1 if lay else .4))/n*T0; q=0
                    while q<len(seg)-1 and f>seg[q]: f-=seg[q]; q+=1
                    u=min(1,f/seg[q]); x=pts[q][0]+(pts[q+1][0]-pts[q][0])*u; y=pts[q][1]+(pts[q+1][1]-pts[q][1])*u; a=math.atan2(pts[q+1][1]-pts[q][1],pts[q+1][0]-pts[q][0])
                    sd=1 if i%2 else -1; rosette(x+rng.normal(0,3),y,a+sd*rng.uniform(.3,1.2),rng.uniform(17,29),lum*jit(.12))
                rosette(*pts[-1],a,28,lum*1.1)
        return p.arr()
    def bark(f,mul,sat,W=256,H=1024):
        b=Image.open(glob.glob(D+f)[0]).convert('RGB').resize((512,1024),Image.LANCZOS); a=np.asarray(b).astype(float)[:, :256];
        w=np.clip(np.arange(256)/48.,0,1)[None,:,None]; src=np.asarray(b).astype(float); a=src[:,:256]*w+src[:,256:512]*(1-w)                     # wraps in u
        L=(a@[.3,.59,.11])[...,None]; a=(L+(a-L)*sat)*np.array(mul); return np.dstack([a.clip(0,255),np.full(a.shape[:2],255.)])
    A[0:1024,0:768]=spruce_fan(768,1024); print('fan')
    A[0:1024,768:1536]=spruce_side(768,1024); print('side')
    A[0:1024,1536:1792]=bark('pine_bark/*diff_1k.jpg',(.86,.90,.92),.45); A[0:1024,1792:2048]=bark('tree_small_02/*branch_diff_2k.jpg',(1.12,1.14,1.12),.25)
    A[1024:2048,0:680]=spray(680,1024,66,19,3.3); A[1024:2048,684:1364]=spray(680,1024,60,22,2.9,(1.05,1.05,.92)); print('sprays')
    A[1024:2048,1368:2048]=larch(680,1024)
    out=np.zeros_like(A)
    for x0,y0,x1,y1 in ((0,0,768,1024),(768,0,1536,1024),(1536,0,2048,1024),(0,1024,682,2048),(682,1024,1366,2048),(1366,1024,2048,2048)): out[y0:y1,x0:x1]=bleed(A[y0:y1,x0:x1])
    im=Image.fromarray(out.clip(0,255).astype(np.uint8),'RGBA')
    for px,s,q,aq in ((2048,'hi',74,70),(1024,'lo',70,55)):
        f=f'{O}foliage-{s}.webp'; im.resize((px,px),Image.LANCZOS).save(f,'WEBP',quality=q,alpha_quality=aq,method=6,exact=True); print(f,os.path.getsize(f)//1024)
def grass():
    g=load(glob.glob(D+'grass_medium_01/*01_diff_2k.jpg')[0],glob.glob(D+'grass_medium_01/*alpha_2k.png')[0]); C=[s for x,y,s in sprites(g,9000,(0,1500,2048,2048))]; C=[C[1][:280,:560],C[2][:180,:390],C[3][:255],C[4][:215],C[5][:190]]
    dn=load(glob.glob(D+'dandelion_01/*diff_2k.jpg')[0],glob.glob(D+'dandelion_01/*alpha_2k.png')[0]); F=[s for x,y,s in sprites(dn,60000,(1150,0,2048,520))]; F=[f for f in F if .7<f.shape[0]/f.shape[1]<1.4]; print('flowers',[f.shape for f in F]); fl=F[0]
    S=2; W,H=512*S,256*S; A=np.zeros((H*2,W*2,4))
    def blades(d,n,hmin,hmax,cols,wd):
        for _ in range(n):
            x=(.5+.47*np.sign(q:=rng.uniform(-1,1))*abs(q)**1.15)*W; edge=min(1,min(x,W-x)/(W*.36)); h=H*rng.uniform(hmin,hmax)*(.18+.82*edge**.9); lean=rng.normal(0,.20)*h+(x/W-.5)*h*.35; c=np.array(cols[rng.integers(len(cols))])*rng.uniform(.75,1.2); w=wd*S*rng.uniform(.7,1.3); P=[]
            for t in np.linspace(0,1,9): P.append((x+lean*t**1.8,h*t,w*(1-t**1.6)+.4))
            for i in range(8):
                (x0,y0,w0),(x1,y1,w1)=P[i],P[i+1]; k=.42+.66*(i/7); d.polygon([(x0-w0,y0),(x0+w0,y0),(x1+w1,y1),(x1-w1,y1)],fill=tuple(int(v) for v in (c*k).clip(0,255))+(255,))
    green=[(92,122,44),(112,140,52),(78,110,40),(128,146,64),(98,126,56)]; dry=[(176,164,96),(160,146,82),(140,138,72)]
    def cell(kind):
        im=Image.new('RGBA',(W,H),(0,0,0,0)); p=Pen(W,H); p.im=im; d=ImageDraw.Draw(im); tall=kind==0; short=kind==1
        blades(d,150,.30,.72 if not short else .5,[tuple(v*.62 for v in c) for c in green],2.1)
        for k in range(9 if short else 7):
            c=C[rng.integers(len(C))]; L=H*rng.uniform(.42,.62)*(.8 if short else 1.1); p.put(('c',id(c)),grade(c,(1.05,1.22,1.05),.8),rng.uniform(.24,.76)*W,-6,math.pi/2+rng.uniform(-.2,.2),L)
        d=ImageDraw.Draw(im); blades(d,170 if short else 120,.28,.60 if short else .90,green+(dry if tall else dry[:1]),1.7)
        if tall:
            for _ in range(16):
                x=rng.uniform(.25,.75)*W; h=H*rng.uniform(.70,.97); l=rng.normal(0,.10)*h; pts=[(x+l*t*t,h*t) for t in np.linspace(0,1,8)]; d.line(pts,fill=(158,150,92,255),width=S)
                for t in np.linspace(.80,1,9): d.ellipse([x+l*t*t-2.6*S*(1.25-t),h*t-3*S,x+l*t*t+2.6*S*(1.25-t),h*t+3*S],fill=(178,160,104,255))
        if kind>=2:
            cols=[(1.05,1.0,.8)] if kind==2 else [None]
            for _ in range(30):
                x=rng.uniform(.18,.82)*W; h=H*rng.uniform(.42,.86); l=rng.normal(0,.10)*h; d.line([(x+l*t*t,h*t) for t in np.linspace(0,1,8)],fill=(104,122,58,255),width=S)
                s=fl.copy()
                if kind==2:
                    L=(s[...,:3]@[.4,.5,.1])[...,None]; s[...,:3]=(L/np.percentile(L,90)).clip(.35,1.1)*np.array([252,214,38])
                if kind==3:
                    L=(s[...,:3]@[.4,.5,.1])[...,None]; v=rng.random()<.45; s[...,:3]=L*np.array([.95,.70,1.45]) if v else (L/np.percentile(L,80)).clip(.6,1)*250*np.array([1.0,1.0,.97])
                    if not v: h2,w2=s.shape[:2]; yy,xx=np.mgrid[:h2,:w2]; m=np.hypot(xx-w2/2,yy-h2/2)<w2*.2; s[m,:3]=np.array([235,190,50])
                p.put((kind,_),s,x+l,h+8*S*.4,math.pi/2,rng.uniform(14,22)*S,(1,1,1),pivot=(.5,.5),wide=rng.uniform(.6,1))
        return np.asarray(im).astype(float)
    for k,(x,y) in enumerate(((0,0),(W,0),(0,H),(W,H))): a=cell(k); a[-3:]=0; A[y:y+H,x:x+W]=bleed(a)
    im=Image.fromarray(A.clip(0,255).astype(np.uint8),'RGBA')
    for (w,h),s,q in (((1024,512),'hi',80),((512,256),'lo',76)):
        f=f'{O}grass-cards-{s}.webp'; im.resize((w,h),Image.LANCZOS).save(f,'WEBP',quality=q,alpha_quality=70,method=6,exact=True); print(f,os.path.getsize(f)//1024)
if __name__=='__main__':
    w=sys.argv[1:] or ['foliage','grass']
    if 'foliage' in w: foliage()
    if 'grass' in w: grass()
