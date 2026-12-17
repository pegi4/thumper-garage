"""Proof of concept: dimension-driven part from a service-data table -> named, coloured GLB.
Run:  <venv>/bin/python -I b3d_disc_poc.py OUT_DIR
Values below are ILLUSTRATIVE placeholders (not yet sourced) - the point is the pipeline.
"""
import sys, json, pathlib
from build123d import (Cylinder, Box, Pos, Rot, Compound, Color, Location, PolarLocations,
                       Align, export_gltf, export_step, Mode, BuildPart, Hole, Locations, fillet, Axis)

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)

# --- parameter table (would come from research/<bike>/data/*.json with per-value source) ---
P = {
  "disc_od_mm": 256.0, "disc_id_mm": 130.0, "disc_thk_mm": 4.0,        # e.g. service limit tables
  "hub_bolt_pcd_mm": 116.0, "hub_bolt_n": 6, "hub_bolt_d_mm": 8.5,
  "vent_hole_d_mm": 8.0, "vent_rows": [(200.0, 18), (220.0, 18)],
}

with BuildPart() as disc:
    Cylinder(P["disc_od_mm"]/2, P["disc_thk_mm"])
    Cylinder(P["disc_id_mm"]/2, P["disc_thk_mm"], mode=Mode.SUBTRACT)
    with PolarLocations(P["hub_bolt_pcd_mm"]/2, P["hub_bolt_n"]):
        Cylinder(P["hub_bolt_d_mm"]/2, P["disc_thk_mm"], mode=Mode.SUBTRACT)
    for pcd, n in P["vent_rows"]:
        with PolarLocations(pcd/2, n, start_angle=360/n/2 if pcd > 210 else 0):
            Cylinder(P["vent_hole_d_mm"]/2, P["disc_thk_mm"], mode=Mode.SUBTRACT)
d = disc.part
d.label = "brake_disc_front"          # -> glTF node name
d.color = Color(0.62, 0.62, 0.64)

bolts = []
for i, loc in enumerate(PolarLocations(P["hub_bolt_pcd_mm"]/2, P["hub_bolt_n"]).locations):
    b = Cylinder(6.5, 5.0).locate(loc * Location((0, 0, P["disc_thk_mm"]/2 + 2.5)))
    b.label = f"disc_bolt_{i+1}"; b.color = Color(0.15, 0.15, 0.15)
    bolts.append(b)
bolt_grp = Compound(children=bolts, label="disc_bolts")
assy = Compound(children=[d, bolt_grp], label="front_brake_disc_assy")

export_gltf(assy, str(out / "disc_assy.glb"), binary=True, linear_deflection=0.05, angular_deflection=0.2)
export_step(assy, str(out / "disc_assy.step"))
print("volume_mm3", round(d.volume, 1), "bbox", d.bounding_box().size)
