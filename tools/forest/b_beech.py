import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from bl import *
from b_spruce import mk,mat
import json
ACG=DL+'acg/'
def lm(n): d=f'{ACG}{n}/{n}_2K-PNG_'; return mat(n,d+'Color.png',d+'NormalGL.png',d+'Opacity.png')
CELLS={'LeafSet024':[((c/3+.035),(r/3+.004),((c+1)/3-.035),((r+1)/3-.004),0) for r in range(3) for c in range(3)],
 'LeafSet014':[(c/3+.02,r/2+.01,(c+1)/3-.02,(r+1)/2-.01,0) for r in range(2) for c in range(3)],
 'LeafSet006':[(c*.5+.01,a,c*.5+.5,b,1) for a,b in ((.09,.34),(.41,.66),(.70,.95)) for c in range(2)],
 'LeafSet007':[(c*.5+.01,a,c*.5+.5,b,1) for a,b in ((.09,.34),(.41,.66),(.72,.95)) for c in range(2)]}
def leaves(items,rng):
    """items: pos, dir(3), normal(3), length -> 2x2 quad leaf, slightly folded and bent"""
    P=[];U=[];I=[]
    for (p,d,n,L,cell) in items:
        u0,v0,u1,v1,h=cell; d=d/np.linalg.norm(d); s=np.cross(n,d); s/=np.linalg.norm(s); n2=np.cross(d,s); w=L*.62; b=len(P)
        for i,t in enumerate((0,.5,1)):
            for j in (-1,0,1):
                q=p+d*L*t+s*w*.5*j+n2*(L*(.10*abs(j)-.22*t*t))
                P.append(q); a,c=t,(j+1)/2
                U.append((u0+(u1-u0)*a,v0+(v1-v0)*c) if h else (u0+(u1-u0)*c,v1+(v0-v1)*a))
        for i in range(2):
            for j in range(2): k=b+i*3+j; I+= [(k,k+3,k+4),(k,k+4,k+1)]
    return np.array(P,np.float32),np.array(U,np.float32),np.array(I)
def spray(seed,mix):
    """flat beech spray, 1 m along +x"""
    r=np.random.default_rng(seed); tw=[]; it={k:[] for k in mix}; ks=list(mix); pr=np.array([mix[k] for k in ks]); pr=pr/pr.sum()
    def twig(p,a,L,rad,depth):
        n=max(3,int(L/.055)); pts=[p.copy()]; z=0
        for i in range(n):
            a+=r.normal(0,.10); p=p+np.array([math.cos(a),math.sin(a),r.normal(0,.12)-.05*i/n])*L/n; pts.append(p.copy())
            sd=1 if i%2 else -1
            if depth<2 and i>0 and r.random()<(.75 if depth==0 else .4): twig(p,a+sd*r.uniform(.55,1.0),L*r.uniform(.35,.62)*(1-.45*i/n),rad*.55,depth+1)
            for q in range(1 if depth==0 and i<2 else 2):
                k=ks[r.choice(len(ks),p=pr)]; cl=CELLS[k][r.integers(len(CELLS[k]))]; aa=a+sd*(1 if q==0 else -1)*r.uniform(.5,1.1)
                nn=np.array([r.normal(0,.35),r.normal(0,.35),1]); it[k].append((p.copy(),np.array([math.cos(aa),math.sin(aa),r.normal(-.15,.2)]),nn,r.uniform(.075,.125),cl))
        tw.append((np.array(pts),rad))
    twig(np.zeros(3),0,.92,.006,0); return tw,it
def tube(pts,r0,r1,seg=6,v0=0,vs=1.0,us=1.0):
    P=[];U=[];I=[];N=[]; n=len(pts); v=v0
    T=np.gradient(pts,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); ref=np.array([1,0,0]) if abs(T[0][0])<.8 else np.array([0,1,0])
    for i in range(n):
        a=np.cross(T[i],ref); a/=np.linalg.norm(a); b=np.cross(T[i],a); r=r0+(r1-r0)*i/(n-1) if np.isscalar(r0) else r0[i]
        if i: v+=np.linalg.norm(pts[i]-pts[i-1])*vs
        for j in range(seg+1):
            t=2*math.pi*j/seg; o=a*math.cos(t)+b*math.sin(t); P.append(pts[i]+o*r); N.append(o); U.append((j/seg*us,v))
    for i in range(n-1):
        for j in range(seg): k=i*(seg+1)+j; I+=[(k,k+1,k+seg+2),(k,k+seg+2,k+seg+1)]
    return np.array(P,np.float32),np.array(N,np.float32),np.array(U,np.float32),np.array(I)
def tree(seed,H,clear,spread,nl,rad,dens):
    """-> wood polylines [(pts, r0, r1)], sprays [(pos, dir, up, scale, type)]"""
    r=np.random.default_rng(seed); wood=[]; sp=[]
    n=14; t=np.linspace(0,1,n); bend=np.cumsum(r.normal(0,.13*H/16,(n,2)),0)*t[:,None]; tr=np.column_stack([bend,t*H*.97]); rr=rad*(1-t)**.75+.015; rr[0]*=1.35; wood.append((tr,rr,None))
    az=r.uniform(0,6.28)
    for i in range(nl):
        f=clear+(1-clear)*((i+r.random()*.6)/nl)**.85; f=min(f,.985); z=f*(n-1); k=int(z); p=tr[k]+(tr[min(k+1,n-1)]-tr[k])*(z-k); az+=2.4+r.normal(0,.35)
        q=(f-clear)/(1-clear); L=spread*(1.0-.25*(1-q)**3)*(.35+.65*math.sin(math.pi*min(1,.18+.80*q))**.8)*r.uniform(.6,1.25); el=.62+.55*q+r.normal(0,.2)
        m=8; pts=[p]; a=az; e=el
        for j in range(m): a+=r.normal(0,.10); e-=(.05+.035*j)*(1-.4*q)-r.normal(0,.05); d=np.array([math.cos(a)*math.cos(e),math.sin(a)*math.cos(e),math.sin(e)]); pts.append(pts[-1]+d*L/m)
        pts=np.array(pts); wood.append((pts,np.linspace(max(.02,rr[k]*.42),.006,m+1),None))
        # secondary branches left and right in a near-horizontal plane, each ending in sprays
        ns=max(3,int(L*2.6*dens));
        for j in range(ns):
            g=.28+.72*(j+r.random()*.5)/ns; zz=min(g*m,m-1e-3); k2=int(zz); pp=pts[k2]+(pts[k2+1]-pts[k2])*(zz-k2); dd=pts[k2+1]-pts[k2]; dd/=np.linalg.norm(dd); sd=1 if j%2 else -1
            lat=np.cross([0,0,1],dd); lat/=np.linalg.norm(lat); ph=r.normal(0,.75); d2=dd*r.uniform(.4,.8)+lat*sd*.8*math.cos(ph)+np.cross(dd,lat)*.8*math.sin(ph)+np.array([0,0,.12]); d2/=np.linalg.norm(d2); l2=L*(.42-.22*g)*r.uniform(.8,1.3)+.25
            q2=np.array([pp,pp+d2*l2*.5+[0,0,.02],pp+d2*l2-[0,0,.10*l2]]); wood.append((q2,np.array([.014,.009,.004]),None))
            nsp=max(1,int(l2/.42*dens))
            for h in range(nsp+1):
                w=(h+.4)/(nsp+.6); w=min(w,1.0); pq=q2[1]+(q2[2]-q2[1])*(2*w-1) if w>.5 else q2[0]+(q2[1]-q2[0])*2*w
                s3=1 if h%2 else -1; d3=d2 if h==nsp else d2*.6+np.cross([0,0,1],d2)*s3*.8; d3=d3+np.array([r.normal(0,.3),r.normal(0,.3),r.normal(-.28,.38)]); d3/=np.linalg.norm(d3)
                up=np.array([r.normal(0,.7),r.normal(0,.7),1])+np.array([math.cos(a),math.sin(a),0])*.55; sp.append((pq,d3,up,r.uniform(.7,1.15),int(r.integers(4))))
        sp.append((pts[-1],d,np.array([r.normal(0,.3),r.normal(0,.3),1]),1.0,int(r.integers(4))))
    return wood,sp
TREES={'beech_a':(11,19,.34,4.4,30,.21,1.0,'G'),'beech_b':(23,16.5,.28,4.0,28,.17,1.0,'G'),'young_y':(37,8.5,.12,2.5,26,.075,1.0,'Y'),'young_g':(41,7.0,.08,2.3,24,.065,1.0,'G'),'beech_y':(53,14.5,.26,3.6,27,.15,1.0,'Y')}
MIX={'G':{'LeafSet024':.86,'LeafSet014':.14},'Y':{'LeafSet006':.52,'LeafSet007':.30,'LeafSet024':.18}}
def frame(d,up):
    x=d/np.linalg.norm(d); z=up-x*np.dot(up,x); z/=np.linalg.norm(z); return np.stack([x,np.cross(z,x),z],1)
def main():
    s=reset(48); s.world.light_settings.distance=.35; col=s.collection
    M={k:lm(k) for k in CELLS}; bark=mat('bark',PH+'tex/bark_platanus_Diffuse.jpg',PH+'tex/bark_platanus_nor_gl.jpg'); SP={}
    for g in 'GY':
        for q in range(4):
            tw,it=spray(100*ord(g)+q,MIX[g]); obs=[]
            for k,v in it.items():
                if v: P,U,I=leaves(v,None); U=U.copy(); obs.append(mk('l',P,None,U,I,M[k]))
            A=[tube(p,r,r*.3,4) for p,r in tw]; o=0; Ps=[];Us=[];Is=[]
            for P,N,U,I in A: Ps.append(P);Us.append(U);Is.append(I+o); o+=len(P)
            obs.append(mk('w',np.concatenate(Ps),None,np.concatenate(Us),np.concatenate(Is),bark))
            for o in col.objects:
                if o.type=='MESH': o.hide_render=o not in obs
            B=camera((.56,0,0),(0,0,-1),(0,1,0),1.24,1.24,1024,1024); c,n,ao,al=shoot(B); np.savez(OUT+f'card_beech{g}_{q}_t.npz',col=c.astype(np.float16),n=n.astype(np.float16),ao=ao.astype(np.float16),al=al.astype(np.float16)); SP[g,q]=obs
    for o in col.objects:
        if o.type=='MESH': o.hide_render=True
    # sprays as collections, instanced on the trees
    C={}
    for k,obs in SP.items():
        c=bpy.data.collections.new('s%s%d'%k)
        for o in obs: col.objects.unlink(o); o.hide_render=False; c.objects.link(o)
        C[k]=c
    s.cycles.samples=32; s.world.light_settings.distance=1.6
    for nm,(seed,H,cl,sprd,nl,rad,dens,g) in TREES.items():
        wood,sp=tree(seed,H,cl,sprd,nl,rad,dens); tmp=[]; o=0; Ps=[];Us=[];Is=[]
        for pts,rr,_ in wood:
            P,N,U,I=tube(pts,rr,None,10 if rr[0]>.05 else 5,vs=.5,us=2 if rr[0]>.05 else 1); Ps.append(P);Us.append(U);Is.append(I+o);o+=len(P)
        tmp.append(mk('wood',np.concatenate(Ps),None,np.concatenate(Us),np.concatenate(Is),bark))
        for p,d,up,sc,ty in sp:
            e=bpy.data.objects.new('i',None); e.instance_type='COLLECTION'; e.instance_collection=C[g,ty]; m=Matrix(frame(d,up)*sc).to_4x4(); m.translation=p; e.matrix_world=m; col.objects.link(e); tmp.append(e)
        pts=np.array([x[0] for x in sp]); rmax=np.abs(pts[:,:2]).max()+.9; w=2*rmax; h=pts[:,2].max()+.7
        for k in range(8):
            a=k*math.pi/4; d=(-math.cos(a),-math.sin(a),0); B=camera((0,0,h/2),d,(0,0,1),w,h,512,int(512*h/w)); cd=bpy.data.objects['cam'].data; cd.sensor_fit='HORIZONTAL'; cd.ortho_scale=w
            c,n,ao,al=shoot(B); np.savez(OUT+f'imp_{nm}_{k}.npz',col=c.astype(np.float16),n=n.astype(np.float16),ao=ao.astype(np.float16),al=al.astype(np.float16),wh=np.array([w,h]))
        np.savez(OUT+f'tree_{nm}.npz',wood=np.array([(p,r) for p,r,_ in wood],dtype=object),sp_p=np.array([x[0] for x in sp]),sp_d=np.array([x[1] for x in sp]),sp_u=np.array([x[2] for x in sp]),sp_s=np.array([x[3] for x in sp]),sp_t=np.array([x[4] for x in sp]),g=g,allow_pickle=True)
        print('TREE',nm,'sprays',len(sp),'wood',len(wood),w,h,flush=True)
        for o in tmp: bpy.data.objects.remove(o)
if __name__=='__main__': main()
