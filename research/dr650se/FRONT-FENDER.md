# DR650SE front fender at full fork compression

21 December 2026. Keep the 451A geometry and the X1 failure pending better measurements. The 0.1 mm sampled surface distance hides an intersection. Changing only the curvature across the fender would still leave too little room for the wall.

## Measured constraint

All coordinates are app millimetres. At 235 mm travel, a tread vertex reaches (1368.519, 905.150, −8.223). A vertical ray through it crosses the fender at Y 903.105 and 905.796. The tread vertex lies inside the wall. The underside must reach at least Y 910.150 here for a 5 mm gap. This vertical bound is necessary even before checking oblique distances.

The highest point of the entire traced top line is Y 907.0, with 4 mm uncertainty in `geom.body.front_fender.top`. Even allowing Y 911.0 everywhere leaves at most **0.85 mm** of vertical wall over that tread vertex. The existing 3 mm section offset gives 2.691 mm vertically here. Keeping that thickness requires a peak of at least Y 912.841. Even the looser BW1 limit of 5 mm would cap the peak at Y 912.0. No measurement supports thinning the crown to 0.85 mm or less.

The assembled fender reaches X 1696.669 and Y 906.901. The model has 6,810 triangles, positive signed volume and no open or non-manifold welded edges. Surface sampling at 0.5 mm spacing puts both washer and bolt groups within 0.004 mm of the fender. The mounting flat stays at steering coordinate s = −89 mm with four bolt centres at n = 5 and 40 mm, z = ±17 mm.

## Reproduce the intersection

Run from the repository root with the local raw assembly. This uses the existing bottom pose and tests the actual tread mesh without assuming a circular tyre.

```sh
CPUS=3 NICE=14 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 \
  tools/heavy.sh .asset-venv/bin/python -I - <<'PY'
import sys
import numpy as np
sys.path.insert(0, "tools/asset-pipeline")
from body_check import V, mesh_integrity, pose_overrides, ray_hits, tris, world_with

m = V.Model("build/iteration-03/dr-exact/dr650se.raw.glb")
over, state = pose_overrides(m, "dr650se", {"frontTravel": "bottom"})
m.world = world_with(m, over)
tyre, _ = tris(m, "tyre_front")
shell, faces = tris(m, "front_fender_451a")
p = tyre[tyre[:, 1].argmax()]
hits = ray_hits(shell, faces, [p[0], 800., p[2]], np.array([0., 1., 0.]))
print(state, p, np.sort(hits) + 800., shell.max(axis=0))
print(mesh_integrity(shell, faces))
PY
```

Measure the installed crown thickness and underside height relative to the lower triple clamp, then measure the axle position relative to that clamp at full compression. These distinguish a fender profile error from a mismatch between the reference image and the model's suspension pose. Retain the sourced fork travel and tyre dimensions until the discrepancy is resolved.
