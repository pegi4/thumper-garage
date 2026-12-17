"""PoC: catalogue-driven standard parts from bd_warehouse (sprocket + flange bolts) -> named GLB.
Values ILLUSTRATIVE (520 chain: pitch 15.875 mm, roller 10.16 mm). Run with the build123d venv: python -I this.py OUT_DIR"""
import sys, pathlib, time
from build123d import Compound, Color, Location, PolarLocations, export_gltf
from bd_warehouse.sprocket import Sprocket
from bd_warehouse.fastener import HexHeadWithFlangeScrew
out = pathlib.Path(sys.argv[1]); t = time.time()
spr = Sprocket(num_teeth=48, chain_pitch=15.875, roller_diameter=10.16, thickness=6.0, bolt_circle_diameter=124.0,
               num_mount_bolts=6, mount_bolt_diameter=10.5, bore_diameter=105.0)
spr.label = 'rear_sprocket_48t'; spr.color = Color(0.7, 0.7, 0.72)
print('sprocket built', round(time.time()-t, 2), 's; bbox', spr.bounding_box().size)
bolts = []
# NB: bd_warehouse DIN1665 table has no M10x1.25 fine pitch (common on Japanese bikes) -> custom table needed
proto = HexHeadWithFlangeScrew(size='M10-1.5', length=30, fastener_type='din1665', simple=True)
for i, loc in enumerate(PolarLocations(62.0, 6).locations):
    b = proto.moved(loc); b.label = f'sprocket_bolt_{i+1}'; b.color = Color(0.2, 0.2, 0.2); bolts.append(b)
assy = Compound(children=[spr, Compound(children=bolts, label='sprocket_bolts')], label='rear_sprocket_assy')
export_gltf(assy, str(out / 'sprocket_assy.glb'), binary=True, linear_deflection=0.05, angular_deflection=0.2)
print('total', round(time.time()-t, 2), 's')
