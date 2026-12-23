import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from bl import *
import json
from spruce_split import split
def mk(name,P,N,U,I,mat):
    used,inv=np.unique(I,return_inverse=True); P=P[used];U=U[used];I=inv.reshape(-1,3)
    m=bpy.data.meshes.new(name); m.vertices.add(len(P)); m.vertices.foreach_set('co',P.astype(np.float32).ravel())
    m.loops.add(I.size); m.loops.foreach_set('vertex_index',I.ravel().astype(np.int32)); m.polygons.add(len(I))
    m.polygons.foreach_set('loop_start',np.arange(0,I.size,3,dtype=np.int32)); m.polygons.foreach_set('loop_total',np.full(len(I),3,np.int32)); m.polygons.foreach_set('use_smooth',np.ones(len(I),bool))
    uv=m.uv_layers.new(name='uv'); UU=U[I.ravel()].copy(); UU[:,1]=1-UU[:,1]; uv.data.foreach_set('uv',UU.astype(np.float32).ravel()); m.update(); m.validate()
    m.materials.append(mat); o=bpy.data.objects.new(name,m); bpy.context.scene.collection.objects.link(o); return o
def mat(name,diff,nor,alpha=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Metallic'].default_value=0
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(diff); nt.links.new(t.outputs['Color'],b.inputs['Base Color'])
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(nor); t.image.colorspace_settings.name='Non-Color'; n=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'],n.inputs['Color']); nt.links.new(n.outputs['Normal'],b.inputs['Normal'])
    if alpha:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(alpha); t.image.colorspace_settings.name='Non-Color'; nt.links.new(t.outputs['Color'],b.inputs['Alpha'])
    return m
yup=lambda P: np.stack([P[:,0],-P[:,2],P[:,1]],-1)
def cards(asset,node,pb,pt,wood,twig,picks,tag):
    s=reset(48); s.world.light_settings.distance=.5
    T=PH+asset+'/textures/'
    mw=mat('w',T+wood+'_diff_1k.jpg',T+wood+'_nor_gl_1k.jpg'); mt=mat('t',T+twig+'_diff_1k.jpg',T+twig+'_nor_gl_1k.jpg',T+('twig' if asset=='fir_tree_01' else 'twigs')+'_alpha_2k.png')
    S=split(asset,node,pb,pt); B=S['B']; meta=[]
    json.dump([dict(root=[float(x) for x in b[1]],tip=[float(x) for x in b[2]]) for b in B],open(OUT+f'branches_{tag}.json','w'))
    if picks is None:
        cnt=np.bincount(S['twig'][4],minlength=len(B)); L=np.array([b[3] for b in B]); picks=np.argsort(-L*np.minimum(1,cnt/np.median(cnt)))[[0,2,4,7]]
    for q,i in enumerate(picks):
        for o in list(bpy.data.objects):
            if o.type=='MESH': bpy.data.objects.remove(o)
        root,tip=B[i][1],B[i][2]; d=yup((tip-root)[None])[0]; x=d/np.linalg.norm(d); z=np.array([0,0,1.])-x*x[2]; z/=np.linalg.norm(z); y=np.cross(z,x); M=np.stack([x,y,z]); obs=[]
        for k,m in (('wood',mw),('twig',mt)):
            P,N,U,I,o=S[k]; F=I[o[I[:,0]]==i]; obs.append(mk(k,(yup(P)-yup(root[None]))@M.T,N,U,F,m))
        c=np.empty(len(obs[1].data.vertices)*3,np.float32); obs[1].data.vertices.foreach_get('co',c); c=c.reshape(-1,3)
        lo,hi=np.percentile(c,.3,0),np.percentile(c,99.7,0); lo[0]=min(lo[0],-.02); x0,x1=lo[0],hi[0]; w=x1-x0
        for v,(dr,up,a,b) in enumerate((((0,0,-1),(0,1,0),lo[1],hi[1]),((0,1,0),(0,0,1),lo[2],hi[2]))):
            h=b-a; ctr=((x0+x1)/2,(a+b)/2,0) if v==0 else ((x0+x1)/2,0,(a+b)/2)
            # square pixels: fill 512x256 by stretching afterwards
            px,py=1024,max(64,int(1024*h/w)); Bz=camera(ctr,dr,up,w,h,px,py);
            cam=bpy.data.objects['cam'].data; cam.sensor_fit='HORIZONTAL'; cam.ortho_scale=w
            col,n,ao,al=shoot(Bz); np.savez(OUT+f'card_{tag}_{q}_{"ts"[v]}.npz',col=col.astype(np.float16),n=n.astype(np.float16),ao=ao.astype(np.float16),al=al.astype(np.float16))
            meta.append(dict(tag=tag,q=q,v='ts'[v],x0=float(x0),x1=float(x1),a=float(a),b=float(b)))
    json.dump(meta,open(OUT+f'cards_{tag}.json','w'))
def impostors(asset,alpha,names,H):
    s=reset(32); s.world.light_settings.distance=2.5
    obs=load(asset,alpha); flat(obs); byname={o.name:o for o in obs}; print(list(byname))
    for nm in names:
        for o in obs: o.hide_render=o.name!=nm
        o=byname[nm]; o.location=(0,0,0); bpy.context.view_layer.update(); lo,hi=bounds([o]); r=max(-lo[0],-lo[1],hi[0],hi[1]); h=hi[2]+.05; w=2*r
        big=h/w>1.6
        for k in range(8):
            a=k*math.pi/4; d=(-math.cos(a),-math.sin(a),0)   # seen from direction a
            pw,ph=(512,int(512*h/w)); B=camera((0,0,h/2),d,(0,0,1),w,h,pw,ph); bpy.data.objects['cam'].data.sensor_fit='HORIZONTAL'; bpy.data.objects['cam'].data.ortho_scale=w
            col,n,ao,al=shoot(B); np.savez(OUT+f'imp_{nm}_{k}.npz',col=col.astype(np.float16),n=n.astype(np.float16),ao=ao.astype(np.float16),al=al.astype(np.float16),wh=np.array([w,h]))
        print('IMP',nm,w,h,flush=True)
def trunk(asset,nm,prims,tris,out):
    s=reset(1); obs=load(asset); o=next(o for o in obs if o.name==nm)
    for x in obs:
        if x is not o: bpy.data.objects.remove(x)
    me=o.data; keep=[i for i,sl in enumerate(o.material_slots) if any(p in sl.material.name for p in prims)]
    import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index not in keep],context='FACES'); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); bm.to_mesh(me); bm.free()
    md=o.modifiers.new('d','DECIMATE'); md.ratio=tris/len(me.polygons)/1.0 ; md.use_collapse_triangulate=True
    dg=bpy.context.evaluated_depsgraph_get(); m=o.evaluated_get(dg).to_mesh(); m.calc_loop_triangles()
    n=len(m.loop_triangles); li=np.empty(n*3,np.int32); m.loop_triangles.foreach_get('loops',li); vi=np.empty(len(m.loops),np.int32); m.loops.foreach_get('vertex_index',vi)
    P=np.empty(len(m.vertices)*3,np.float32); m.vertices.foreach_get('co',P); N=np.empty(len(m.loops)*3,np.float32); m.corner_normals.foreach_get('vector',N); U=np.empty(len(m.loops)*2,np.float32); m.uv_layers[0].data.foreach_get('uv',U)
    P=P.reshape(-1,3)[vi[li]]; N=N.reshape(-1,3)[li]; U=U.reshape(-1,2)[li]
    np.savez(OUT+out,P=P,N=N,U=U); print('TRUNK',nm,n,P.min(0),P.max(0),U.min(0),U.max(0),flush=True)
if __name__=='__main__' and '--' in sys.argv:
    what=sys.argv[sys.argv.index('--')+1]
    if what=='cards':
        cards('fir_tree_01','fir_tree_01_a_LOD0',0,2,'fir_tree_01_bark','fir_tree_01_twig',[15,64,65,20,51,23,57,67],'spr')
        cards('fir_sapling_medium','fir_sapling_medium_a_LOD0',0,1,'fir_sapling_medium_branches','fir_sapling_medium_twigs',None,'sap')
    if what=='sap': impostors('fir_sapling_medium',{'twigs':'twigs_alpha_2k.png'},[f'fir_sapling_medium_{c}_LOD0' for c in 'abc'],0)
    if what=='fir': impostors('fir_tree_01',{'twig':'twig_alpha_2k.png'},[f'fir_tree_01_{c}_LOD0' for c in 'abc'],0)
    if what=='trunk':
        for c in 'abc': trunk('fir_tree_01',f'fir_tree_01_{c}_LOD0',['trunk'],1100,f'trunk_{c}')
