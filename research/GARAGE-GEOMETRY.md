# Garage geometry construction

The garage builds its bike model synchronously. A one-core Node run on an AMD Ryzen 7 3800X with Node 24.22.3 isolated procedural construction from imports, canvas painting, GPU uploads, and rendering. The `low` and `high` settings in the [garage benchmark](../tools/perf/garage-build.mjs) use the same full geometry density, as the garage does. Their material detail settings differ.

Two eight-build V8 CPU profiles per bike and quality filtered samples to the garage benchmark's model build. The table shows each path's inclusive share. Plate construction and builder output both compute bounds.

| Bike | Plate geometry | Plate smoothing | Grid, append and builder output | Box and sphere methods |
|---|---:|---:|---:|---:|
| XR650R | 30.8% | 8.4% | 25.2–25.3% | 9.5–9.7% |
| Tomos APN 6 | 39.8–40.8% | 12.1–12.2% | 7.1–7.7% | 12.0–12.3% |
| SM 610 | 31.2–31.4% | 8.4–8.8% | 24.8–25.0% | 9.5–9.6% |
| Vitpilen 401 Gen 2 | 35.0–35.4% | 9.8% | 20.8–21.1% | 11.1–11.5% |
| F 900 XR | 24.5–25.4% | 5.8–6.4% | 22.2% | 10.6% |
| FZ6 | 30.3–30.6% | 8.0–8.1% | 22.3% | 10.3% |

An alternate crease pass changed bucket indexing, skipped flat cap buckets when safe, and reused the latest result for an identical face normal. Both qualities of all six bikes produced the same hashes. Across 24 paired warm comparisons, CPU time varied from 6.6% slower to 4.2% faster with a median improvement of 0.4%, so the experiment was set aside.

Plate extrusion calls the existing crease pass directly after centering and reuses four UV vectors while applying Three.js's default mapping. The geometry builder writes into typed storage, allocates a color buffer when a colored surface first requires it, and copies each finished geometry's attributes out of its builder. Merges and builder output reuse the box center for the sphere calculation. The construction scratch belongs to each builder or extrusion.

The index scratch uses Float64 to preserve the JavaScript numbers used by the former builder. Three.js chooses the index width by testing those numbers against 65,535 before converting them to integers. Uint32 scratch would halve the index scratch allocation for valid, non-negative integer indices within the WebGL range and would preserve the threshold result for those values. Converting earlier also changes the observable width for an out-of-range input such as `2 ** 32`, which currently selects Uint32 before the written value wraps to zero. The measured candidate keeps the conversion order.

## Paired builds

The paired runs alternated the variant order within each process, collected eight builds per variant, and took the median CPU time after the first three. Both source snapshots came from the same checkout and differed only in `core/primitives.js`. All 12 comparisons matched the serialized fingerprints of the geometry, material groups, decal and other meshes, transforms, and pickable parts.

| Bike | Low CPU ms | High CPU ms |
|---|---:|---:|
| XR650R | 793.3 → 713.1 | 732.0 → 692.6 |
| Tomos APN 6 | 329.4 → 286.6 | 317.7 → 287.1 |
| SM 610 | 738.6 → 650.2 | 792.9 → 596.0 |
| Vitpilen 401 Gen 2 | 556.1 → 472.3 | 528.1 → 444.5 |
| F 900 XR | 653.8 → 517.6 | 594.5 → 447.9 |
| FZ6 | 722.4 → 547.5 | 676.3 → 575.5 |

Warm CPU time fell by 5.4–24.8%, with a median reduction of 15.0% across the 12 comparisons.

## Fresh-process builds

The cold run used three separate Node processes per bike, quality and variant. Each measurement used the first build after imports. It alternated variant order between passes and matched the warm-run fingerprints in all 72 processes.

| Bike | Low CPU ms | High CPU ms |
|---|---:|---:|
| XR650R | 1,440.1 → 1,298.0 | 1,451.6 → 1,338.3 |
| Tomos APN 6 | 692.6 → 639.4 | 675.9 → 621.5 |
| SM 610 | 1,437.6 → 1,338.2 | 1,392.9 → 1,340.1 |
| Vitpilen 401 Gen 2 | 1,266.2 → 1,159.0 | 1,226.2 → 1,182.5 |
| F 900 XR | 1,245.2 → 1,210.4 | 1,215.5 → 1,186.0 |
| FZ6 | 1,313.4 → 1,362.8 | 1,414.9 → 1,360.0 |

The median cold CPU reduction was 5.4%. The FZ6 low-quality run took 3.8% longer, and the other 11 runs improved. Median peak process RSS rose 1.5% across the 12 comparisons. RSS covers the full two-build process, including fingerprinting.

## Geometry and pose verification

The Node tests cover dense gears, sharp and non-manifold plate joins, UV and extrusion groups against Three.js, cloning and normal recomputation, reuse of a builder after emission, empty and nonempty bounds, and the 16-bit restart boundary. The five existing geometry tests for APN 6, SM 610, Vitpilen 401 Gen 2, F 900 XR, and FZ6 passed on the checkout.

The pose harness fingerprints four states with different gears, crank and wheel phases, steering, suspension travel, and exploded assembly. It supplies the same clock to each source during pose updates so the SM 610 shift-lever interpolation advances identically. All 48 posed fingerprints matched across the six bikes and two quality settings.

The local evidence in `build/iteration-04/geometry-optimization` includes the source snapshots, timing records, and V8 profiles. The paired XR650R low-quality comparison can be repeated on CPU 6 with the following command.

```sh
data=build/iteration-04/geometry-optimization
taskset -c 6 node --expose-gc tools/perf/garage-build.mjs xr650r low "$data/baseline/src" 8 "$data/final/src"
```
