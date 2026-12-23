import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from bl import *
s=reset(64); s.world.light_settings.distance=.35; rng=np.random.default_rng(5)
A={'fern_02':{'fern':'Alpha_2k.png'},'nettle_plant':{'nettle':'Alpha_2k.png'},'shrub_01':{'shrub':'Alpha_2k.png'},'shrub_04':{'shrub':'Alpha_2k.png'},'weed_plant_02':{'weed':'Alpha_2k.png'},'grass_medium_01':{'grass':'Alpha_2k.png'},'grass_medium_02':{'grass':'Alpha_2k.png'},'fir_sapling':{'twigs':'twigs_alpha_2k.png'}}
L={k:load(k,v) for k,v in A.items()}
def loose(o):
    """a single object with several plants in a row -> one object per plant"""
    P=np.empty(len(o.data.vertices)*3,np.float32); o.data.vertices.foreach_get('co',P); return P.reshape(-1,3)
for k,o in L.items(): flat(o)
S={}
for k,obs in L.items():
    for o in obs:
        o.hide_render=True
        if k in('shrub_01','shrub_04'): # a row of plants along x: cut by gaps
            P=loose(o); M=np.array(o.matrix_world)[:3,:3]; X=P[:,0]; h=np.histogram(X,200)[0]; e=np.linspace(X.min(),X.max(),201); on=h>0; st=[i for i in range(200) if on[i] and (i==0 or not on[i-1])]; en=[i+1 for i in range(200) if on[i] and (i==199 or not on[i+1])]
            for a,b in zip(st,en):
                if b-a<4: continue
                import bmesh; d=o.copy(); d.data=o.data.copy(); bm=bmesh.new(); bm.from_mesh(d.data); x0,x1=e[a]-1e-4,e[b]+1e-4; bmesh.ops.delete(bm,geom=[v for v in bm.verts if not x0<=v.co.x<=x1],context='VERTS'); bm.to_mesh(d.data); bm.free()
                c=np.array([ (x0+x1)/2,0,0]); d.data.transform(Matrix.Translation((-c[0],0,0))); d.location=(0,0,0); bpy.context.scene.collection.objects.link(d); d.hide_render=True; S.setdefault(k,[]).append(d)
        else: S.setdefault(k,[]).append(o)
for k,v in S.items(): print(k,[o.name for o in v],flush=True)
def put(k,i,x,y,sc,rot=None,tilt=(0,0),z=0):
    o=S[k][i%len(S[k])]; d=o.copy(); bpy.context.scene.collection.objects.link(d); d.hide_render=False; base=o.matrix_world.copy(); base.translation=(0,0,0)
    d.matrix_world=Matrix.Translation((x,y,z))@Matrix.Rotation(tilt[0],4,'X')@Matrix.Rotation(tilt[1],4,'Y')@Matrix.Rotation(rng.uniform(0,6.28) if rot is None else rot,4,'Z')@Matrix.Scale(sc,4)@base; T.append(d)
def done(name,w,h,px,py):
    global T
    B=camera((0,0,h/2-.02),(0,1,-.12),(0,0,1),w,h,px,py); cd=bpy.data.objects['cam'].data; cd.sensor_fit='HORIZONTAL'; cd.ortho_scale=w
    c,n,ao,al=shoot(B); np.savez(OUT+f'card_{name}.npz',col=c.astype(np.float16),n=n.astype(np.float16),ao=ao.astype(np.float16),al=al.astype(np.float16))
    for d in T: bpy.data.objects.remove(d)
    T=[]
T=[]; ix={o.name:i for i,o in enumerate(S['grass_medium_01'])}; names=list(ix); big=[ix[n] for n in names if 'large' in n or 'mid' in n]; tall=[ix[n] for n in names if 'tall' in n]
for q in range(4): # green tufts
    for j in range(9): put('grass_medium_01',big[rng.integers(len(big))],rng.uniform(-.34,.34),rng.uniform(-.1,.1),rng.uniform(1.1,1.7))
    for j in range(7): put('grass_medium_01',tall[rng.integers(len(tall))],rng.uniform(-.38,.38),rng.uniform(-.1,.1),rng.uniform(1.0,1.45))
    for j in range(3): put('grass_medium_02',2+rng.integers(3),rng.uniform(-.3,.3),rng.uniform(-.1,.1),rng.uniform(.8,1.1))
    done(f'grassG_{q}',1,.5,1024,512)
for q in range(4): # long and dry
    for j in range(5+q): put('grass_medium_02',1+rng.integers(4),rng.uniform(-.27,.27),rng.uniform(-.1,.1),rng.uniform(1.0,1.35))
    for j in range(3): put('grass_medium_01',tall[rng.integers(len(tall))],rng.uniform(-.38,.38),rng.uniform(-.1,.1),rng.uniform(1.0,1.45))
    done(f'grassD_{q}',1,.5,1024,512)
for q in range(4): # herbs, 1.1 m square
    for j in range(16):
        k=('nettle_plant','nettle_plant','shrub_01','weed_plant_02')[rng.integers(4)] if q<2 else ('shrub_01','shrub_01','nettle_plant','shrub_04')[rng.integers(4)]
        x=rng.uniform(-.40,.40); e=1-abs(x)*1.1
        sc={'nettle_plant':3.9,'shrub_01':2.1,'weed_plant_02':3.0,'shrub_04':3.3}[k]*rng.uniform(.7,1.05)*e
        put(k,rng.integers(12),x,rng.uniform(-.22,.22),sc,tilt=(rng.normal(0,.12),x*.6))
    for j in range(4): put('grass_medium_02',3+rng.integers(2),rng.uniform(-.4,.4),rng.uniform(-.2,.2),rng.uniform(1.0,1.5))
    done(f'herb_{q}',1.1,1.1,1024,1024)
for q in range(2): # tall ferns
    for j in range(7): x=rng.uniform(-.28,.28); put('fern_02',1+rng.integers(2),x,rng.uniform(-.2,.2),rng.uniform(.75,1.0),tilt=(rng.normal(0,.2),x*1.2+rng.normal(0,.25)),z=rng.uniform(0,.35))
    done(f'fernc_{q}',1.3,1.3,1024,1024)
for q in range(2):
    put('fir_sapling',q,0,0,1.0/(1.27,.92)[q],rot=0); done(f'seed_{q}',.95,1.05,1024,1024)
# the ferns themselves
F=[]
for o in S['fern_02']:
    m=o.data; m.calc_loop_triangles(); n=len(m.loop_triangles); tgt=780
    if n>1000:
        md=o.modifiers.new('d','DECIMATE'); md.ratio=1100/n; o.hide_render=False; m=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m.calc_loop_triangles(); n=len(m.loop_triangles)
    li=np.empty(n*3,np.int32); m.loop_triangles.foreach_get('loops',li); vi=np.empty(len(m.loops),np.int32); m.loops.foreach_get('vertex_index',vi)
    P=np.empty(len(m.vertices)*3,np.float32); m.vertices.foreach_get('co',P); N=np.empty(len(m.loops)*3,np.float32); m.corner_normals.foreach_get('vector',N); U=np.empty(len(m.loops)*2,np.float32); m.uv_layers[0].data.foreach_get('uv',U)
    MM=np.array(o.matrix_world)[:3,:3]; np.savez(OUT+f'mesh_{o.name}.npz',P=P.reshape(-1,3)[vi[li]]@MM.T,N=N.reshape(-1,3)[li]@MM.T,U=U.reshape(-1,2)[li]); print('FERN',o.name,n)
