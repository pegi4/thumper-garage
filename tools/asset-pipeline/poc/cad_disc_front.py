"""Pipeline proof, step 1 (build123d): DR650SE front disc + one M8x20 flange bolt -> GLB (+STEP).

Run:  .asset-venv/bin/python -I tools/asset-pipeline/poc/cad_disc_front.py [--params P] [--out DIR]

CAD frame = Blender frame = ISO vehicle frame: X forward, Y = rider's LEFT, Z up, millimetres.
(build123d writes a Z-up -> Y-up root rotation; Blender's importer undoes it, and the Blender
export with +Y up yields the app frame.) Rotating parts therefore spin about CAD Y here.
Every dimension comes from the params file; drilling pattern and carrier are NOT modelled
because no source gives them.
"""
import argparse
import json
import os
import time

from build123d import (Align, BuildPart, Color, Compound, Cylinder, Location, Mode, PolarLocations,
                       RegularPolygon, Rot, extrude, export_gltf, export_step, BuildSketch, Plane)

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))

ap = argparse.ArgumentParser()
ap.add_argument("--params", default=os.path.join(HERE, "params", "dr650se_disc_front.json"))
ap.add_argument("--out", default=os.path.join(REPO, "build", "cad", "poc"))
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
P = json.load(open(a.params))


def v(key):
    rec = P[key]
    assert rec["unit"] in ("mm", "count"), key
    return rec["v"]


t0 = time.time()
# ---------------------------------------------------------------- disc (axis = CAD Z, then rotated to Y)
od, idia, thk = v("brake.front.disc.od"), v("brake.front.disc.id"), v("brake.front.disc.thk")
pcd, n, hole = v("brake.front.disc.bolt_pcd"), int(v("brake.front.disc.bolts")), v("brake.front.disc.bolt_hole")
with BuildPart() as bp:
    Cylinder(od / 2, thk)
    Cylinder(idia / 2, thk, mode=Mode.SUBTRACT)
# bolt holes: PCD 142 > ID 121, so they cut into the inner edge region of the annulus
with BuildPart() as holes:
    with PolarLocations(pcd / 2, n):
        Cylinder(hole / 2, thk * 2)
disc = bp.part - holes.part
disc = Rot(90, 0, 0) * disc          # CAD Z axis -> CAD -Y (spin axis lateral)
disc.label = "disc_front"
disc.color = Color(0.73, 0.74, 0.75)

# ---------------------------------------------------------------- bolt (shank along -Y, head on +Y = outside of a LEFT disc)
d, L = v("hardware.bolt_m8x20.d"), v("hardware.bolt_m8x20.L")
af, hh, fd = v("hardware.bolt_m8x20.head_af"), v("hardware.bolt_m8x20.head_h"), v("hardware.bolt_m8x20.flange_d")
flange_t = 1.5   # part of head_h (estimated with it)
with BuildPart() as bb:
    Cylinder(d / 2, L, align=(Align.CENTER, Align.CENTER, Align.MAX))          # shank z in [-L, 0]
    Cylinder(fd / 2, flange_t, align=(Align.CENTER, Align.CENTER, Align.MIN))  # flange z in [0, 1.5]
    with BuildSketch(Plane.XY.offset(flange_t)):
        RegularPolygon(af / 2, 6, major_radius=False)
    extrude(amount=hh - flange_t)
bolt = Rot(-90, 0, 0) * bb.part      # CAD +Z -> CAD +Y (head outward/left)
bolt.label = "std_bolt_m8x20"
bolt.color = Color(0.29, 0.3, 0.32)
t_model = time.time() - t0

# ---------------------------------------------------------------- export (plan section 2 settings)
t1 = time.time()
export_gltf(disc, os.path.join(a.out, "disc_front.glb"), binary=True, linear_deflection=0.2, angular_deflection=0.2)
export_gltf(bolt, os.path.join(a.out, "std_bolt_m8x20.glb"), binary=True, linear_deflection=0.05, angular_deflection=0.2)
export_step(Compound(children=[disc, bolt], label="poc_disc_front"), os.path.join(a.out, "poc_disc_front.step"))
t_export = time.time() - t1

bbd, bbb = disc.bounding_box().size, bolt.bounding_box().size
report = {"disc_front": {"bbox_mm": [round(x, 3) for x in bbd], "volume_mm3": round(disc.volume, 1)},
          "std_bolt_m8x20": {"bbox_mm": [round(x, 3) for x in bbb], "volume_mm3": round(bolt.volume, 1)},
          "seconds": {"model": round(t_model, 3), "export": round(t_export, 3)}}
json.dump(report, open(os.path.join(a.out, "cad_report.json"), "w"), indent=1)
print("CAD", json.dumps(report))
