"""Proof of concept: headless Blender builds named, dimension-driven parts with modifiers,
OEM catalogue metadata (extras) and KHR_materials_variants colour schemes, exports GLB.
Run:  blender -b --factory-startup --python blender_variants_poc.py -- OUT.glb
All dimensions are ILLUSTRATIVE placeholders - the point is the pipeline.
"""
import bpy, sys, math
out = sys.argv[sys.argv.index('--') + 1]

# clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.unit_settings.system = 'METRIC'; sc.unit_settings.scale_length = 1.0   # 1 BU = 1 m

def mat(name, rgb, metal=0.0, rough=0.5, coat=0.0):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True   # 5.x: node tree exists by default; use_nodes deprecated (removal planned 6.0)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat
    return m

def empty(name, parent=None, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None); sc.collection.objects.link(e)
    e.parent = parent; e.location = loc; return e

def tag(obj, **kw):            # -> glTF node "extras" -> three.js object.userData
    for k, v in kw.items(): obj[k] = v

P = dict(bore_mm=100.0, fin_count=9, fin_pitch_mm=9.0, fin_thk_mm=3.0, fin_w_mm=150.0, fin_d_mm=140.0,
         rim_d_in=21, rim_w_in=1.6, tank_l_mm=560, tank_w_mm=300, tank_h_mm=240)

root = empty('bike:demo')
engine = empty('assy:engine', root, (0.62, 0, 0.42)); tag(engine, fiche='E-12', fiche_title='CYLINDER')

# --- cylinder: fin stack via Array modifier, bevel, bore boolean ---
bpy.ops.mesh.primitive_cube_add(size=1); fin = bpy.context.object
fin.name = 'cylinder'; fin.data.name = 'cylinder'
fin.scale = (P['fin_d_mm']/1000, P['fin_w_mm']/1000, P['fin_thk_mm']/1000)
bpy.ops.object.transform_apply(scale=True)
arr = fin.modifiers.new('fins', 'ARRAY'); arr.use_relative_offset = False; arr.use_constant_offset = True
arr.constant_offset_displace = (0, 0, P['fin_pitch_mm']/1000); arr.count = P['fin_count']
bev = fin.modifiers.new('bevel', 'BEVEL'); bev.width = 0.0012; bev.segments = 2; bev.limit_method = 'ANGLE'
bpy.ops.mesh.primitive_cylinder_add(radius=P['bore_mm']/2000, depth=0.2, vertices=64); bore = bpy.context.object
bore.name = 'cutter_bore'; bore.display_type = 'WIRE'; bore.hide_render = True; bore.hide_set(True)  # helper: excluded via use_visible
boo = fin.modifiers.new('bore', 'BOOLEAN'); boo.object = bore; boo.operation = 'DIFFERENCE'; boo.solver = 'EXACT'
fin.parent = engine
tag(fin, part_no='12110-MN1-670', ref_no=1, qty=1, oem_name='CYLINDER', group='engine',
    spec_src='service manual p.X (placeholder)')
fin.data.materials.append(mat('alu_cast_silver', (0.6, 0.6, 0.62), metal=1.0, rough=0.45))

# --- tank: subdivided cage (hard-surface + SubD), colour variants ---
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.55, 0, 0.95)); tank = bpy.context.object
tank.name = 'fuel_tank'; tank.data.name = 'fuel_tank'; tank.scale = (P['tank_l_mm']/1000, P['tank_w_mm']/1000, P['tank_h_mm']/1000)
bpy.ops.object.transform_apply(scale=True)
sd = tank.modifiers.new('subd', 'SUBSURF'); sd.levels = 2; sd.render_levels = 2
bpy.ops.object.shade_smooth()
tank.parent = root; tag(tank, part_no='17500-XXX-000', ref_no=1, qty=1, oem_name='TANK ASSY., FUEL', group='fuel')
red = mat('paint_red', (0.6, 0.02, 0.02), rough=0.25, coat=1.0)
white = mat('paint_white', (0.85, 0.85, 0.85), rough=0.25, coat=1.0)
blue = mat('paint_blue', (0.02, 0.08, 0.45), rough=0.25, coat=1.0)
tank.data.materials.append(red)

# --- rim (torus stand-in), variants gold/black ---
bpy.ops.mesh.primitive_torus_add(major_radius=P['rim_d_in']*0.0254/2, minor_radius=0.012, location=(1.45, 0, 0.36),
                                 rotation=(math.pi/2, 0, 0)); rim = bpy.context.object
rim.name = 'rim_front'; rim.data.name = 'rim_front'; rim.parent = root
tag(rim, part_no='44701-XXX-000', ref_no=3, qty=1, oem_name='RIM, FR. WHEEL (21X1.60)', group='wheels')
silver = mat('anodised_silver', (0.8, 0.8, 0.8), metal=1, rough=0.3)
gold = mat('anodised_gold', (0.83, 0.62, 0.22), metal=1, rough=0.3)
black = mat('anodised_black', (0.03, 0.03, 0.03), metal=1, rough=0.35)
rim.data.materials.append(silver)

# --- KHR_materials_variants via the bundled glTF add-on's data model ---
prefs = bpy.context.preferences.addons['io_scene_gltf2'].preferences
prefs.KHR_materials_variants_ui = True          # exporter only writes variants when this is on
V = sc.gltf2_KHR_materials_variants_variants
for i, n in enumerate(['1988 red/white', '1990 white/blue', 'Black edition']):
    v = V.add(); v.variant_idx = i; v.name = n

def assign(obj, slot, material, variant_ids):
    m = obj.data.gltf2_variant_mesh_data.add(); m.material_slot_index = slot; m.material = material
    for vid in variant_ids:
        p = m.variants.add(); p.variant.variant_idx = vid   # nested PropertyGroup, set the index
    d = obj.data.gltf2_variant_default_materials
    if not any(x.material_slot_index == slot for x in d):
        x = d.add(); x.material_slot_index = slot; x.default_material = obj.material_slots[slot].material

assign(tank, 0, red, [0]); assign(tank, 0, white, [1]); assign(tank, 0, black, [2])
assign(rim, 0, gold, [0, 1]); assign(rim, 0, black, [2])

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, use_visible=True,
    export_apply=True,            # bake modifiers (array, bevel, boolean, subsurf)
    export_extras=True,           # custom props -> node.extras
    export_yup=True, export_meshopt_compression_enable=False)
print('EXPORTED', out)
