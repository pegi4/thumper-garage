# Shared Blender helpers: import a Poly Haven glTF with its alpha map, render flat passes (albedo, normal, AO, alpha).
import bpy, numpy as np, os, math, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, Matrix
from where import DL,OUT as AS
PH=DL+'ph/'; OUT=DL+'bake/'; os.makedirs(OUT,exist_ok=True)
def reset(samples=32):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences
    try:
        p.compute_device_type='OPTIX'; p.get_devices()
        for d in p.devices: d.use=d.type=='OPTIX'
        s.cycles.device='GPU'
    except Exception as e: print('CPU',e)
    s.cycles.samples=samples; s.cycles.use_denoising=False; s.cycles.use_adaptive_sampling=False
    s.cycles.max_bounces=1; s.cycles.diffuse_bounces=0; s.cycles.glossy_bounces=0; s.cycles.transparent_max_bounces=128
    s.cycles.pixel_filter_type='BLACKMAN_HARRIS'
    s.render.film_transparent=True
    v=bpy.context.view_layer
    v.use_pass_diffuse_color=True; v.use_pass_normal=True; v.use_pass_ambient_occlusion=True
    w=bpy.data.worlds.new('w'); s.world=w; w.light_settings.distance=1.2; w.light_settings.ao_factor=1
    s.view_settings.view_transform='Raw'
    return s
def load(asset, alpha=None):
    """alpha: {material name part: file}"""
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{PH}{asset}/{asset}.gltf')
    obs=[o for o in bpy.data.objects if o not in before and o.type=='MESH']
    for m in {s.material for o in obs for s in o.material_slots}:
        for k,f in (alpha or {}).items():
            if k in m.name: set_alpha(m,f'{PH}{asset}/textures/{f}')
    return obs
def set_alpha(m,f):
    nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    im=bpy.data.images.load(f,check_existing=True); im.colorspace_settings.name='Non-Color'
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=im
    for l in list(b.inputs['Alpha'].links): nt.links.remove(l)
    nt.links.new(t.outputs['Color'],b.inputs['Alpha'])
def opaque(m):
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Metallic'].default_value=0
def flat(obs):
    for m in {s.material for o in obs for s in o.material_slots if s.material}:
        b=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if not b: continue
        for l in list(b.inputs['Metallic'].links): m.node_tree.links.remove(l)
        b.inputs['Metallic'].default_value=0
def camera(center, direction, up, w, h, px, py):
    """Orthographic view of a w x h metre window."""
    s=bpy.context.scene
    cam=bpy.data.objects.get('cam')
    if not cam:
        cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); s.collection.objects.link(cam)
    cam.data.type='ORTHO'; cam.data.clip_end=500; cam.data.clip_start=0.001
    d=Vector(direction).normalized(); r=d.cross(Vector(up)).normalized(); u=r.cross(d)
    M=Matrix((r,u,-d)).transposed().to_4x4(); M.translation=Vector(center)-d*100
    cam.matrix_world=M; s.camera=cam
    s.render.resolution_x=px; s.render.resolution_y=py; s.render.resolution_percentage=100
    cam.data.sensor_fit='HORIZONTAL' if px>=py else 'VERTICAL'
    cam.data.ortho_scale=w if px>=py else h
    return np.array([list(r),list(u),list(-d)])
def shoot(basis):
    """-> albedo (linear) h,w,3 · normal in view space · ao · alpha, all un-premultiplied"""
    s=bpy.context.scene; f=OUT+'_tmp'
    ims=s.render.image_settings
    try: ims.media_type='MULTI_LAYER_IMAGE'
    except Exception: pass
    ims.file_format='OPEN_EXR_MULTILAYER'; ims.color_depth='16'
    s.render.filepath=f; bpy.ops.render.render(write_still=True)
    import OpenImageIO as oiio
    i=oiio.ImageInput.open(f+'.exr'); ch=[]; A=[]; k=0
    while i.seek_subimage(k,0):
        sp=i.spec(); ch+=[c if '.' in c and len(c.split('.'))>2 else sp.getattribute('name')+'.'+c for c in sp.channelnames]; A.append(np.array(i.read_image('float')).reshape(sp.height,sp.width,-1)); k+=1
    i.close(); a=np.concatenate(A,-1)
    if not globals().get('_pr'): globals()['_pr']=1; print(ch, a.shape, sp.nchannels)
    def g(*names):
        out=[]
        for n in names: out.append(a[...,next(k for k,c in enumerate(ch) if c.endswith(n))])
        return np.stack(out,-1)
    al=g('Combined.A')[...,0]; k=np.maximum(al,1e-4)[...,None]
    col=g('Diffuse Color.R','Diffuse Color.G','Diffuse Color.B') if any('Diffuse Color' in c for c in ch) else g('DiffCol.R','DiffCol.G','DiffCol.B')
    n=g('Normal.X','Normal.Y','Normal.Z')
    ao=[k2 for k2,c in enumerate(ch) if ('AO' in c or 'Ambient Occlusion' in c) and c.endswith('.R')]
    ao=a[...,ao[0]]
    n=n/k@basis.T; n/= np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-4)
    return np.clip(col/k,0,1), n, np.clip(ao/k[...,0],0,1), np.clip(al,0,1)
def srgb(x): return np.where(x<=.0031308,x*12.92,1.055*np.power(np.maximum(x,1e-6),1/2.4)-.055)
def save(name,rgb,a=None):
    x=rgb if a is None else np.dstack([rgb,a]); np.save(OUT+name+'.npy',(np.clip(x,0,1)*255+.5).astype(np.uint8))
def bounds(obs):
    lo=np.full(3,1e9); hi=-lo
    for o in obs:
        n=len(o.data.vertices); c=np.empty(n*3,np.float32); o.data.vertices.foreach_get('co',c); c=c.reshape(-1,3)
        c=c@np.array(o.matrix_world)[:3,:3].T+np.array(o.matrix_world)[:3,3]; lo=np.minimum(lo,c.min(0)); hi=np.maximum(hi,c.max(0))
    return lo,hi
