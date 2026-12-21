# Garage geometry build

## Rounded cases, levers and controls

The rounded box builder reuses the corner directions and UV angles for each of six tessellation levels. The dimensions and radius still determine each vertex and UV. Each call creates an independent Three.js geometry. Mutating a part or disposing of a bike leaves the next build unchanged. Other segment counts and degenerate inputs go through the Three.js constructor.

The comparison used the source at `5873c5c` and the same tree with just the rounded box change. A cold browser load and a repeated geometry build measure different work.

- **Geometry.** All 102 combinations of bike, finish and detail setting had matching fingerprints for geometry, materials, transforms, assembly order and selectable parts. For the default finishes we alternated 11 builds per version on the same logical core and discarded the first three. Across the 39 pairs the median CPU saving was 7.2%. The range ran from a 0.1% slowdown on reduced-detail XT600 to a 14.3% saving on the Vitpilen.
- **Startup.** Chrome opened 260 fresh contexts on loopback with the 390 × 844 touch viewport, DPR 3 and RTX 2080 SUPER. Each bike had five pairs at each CPU setting. At 4× slowdown the longest task improved on 11 of 13 bikes, with a median reduction of 4.36% across bikes. The ready flag came sooner on seven bikes, with a median reduction of 2.27%. With no CPU throttle the corresponding median ready-time reduction was 0.38%. Browser startup remains variable. These runs do not establish phone hardware performance.
- **Rendering.** Each of 34 finishes was checked at both quality settings from six camera angles. The strict image test flagged 24 of 408 comparisons with the new build and 33 of 408 when repeating the baseline. The largest differences were 5 and 6 respectively on a 0–255 channel. All low-quality frames matched exactly. The new build changed 501 pixels across the full sequence, compared with 496 for the baseline repeat.

Run `node tools/perf/rounded-box-test.mjs` to compare individual buffers, groups, parameters, clones, mutation isolation and fallback inputs against the installed addon. Use `tools/perf/garage-build.mjs` as shown below with `5873c5c` as the baseline. The local logs live under `build/iteration-05/geometry/` (round-grid and round-finishes) and `build/iteration-05/projection/` (round-cold and round-pixels).

## Projecting paint and decals

On 21 December 2026, the XR650L profile showed the cost of projecting each decal vertex onto every triangle of a curved surface. All the rays for one decal point in the same direction. The projector now groups the triangles by their footprints on a plane perpendicular to that direction. Each ray checks one of 40 × 40 cells. It still tests the original triangles in local coordinates with Three.js, applies each mesh's material side, bounds and distance limit, and keeps the nearest intersection. It discards the grid after the projection. Unusual meshes, custom raycasts and scenes exceeding 524,288 triangle references use the regular raycaster.

### Results

The table gives median milliseconds from navigation to the garage ready flag in five fresh browser contexts per cell. Chrome loaded production builds on loopback with a 390 × 844 touch viewport, device scale factor 3 and an RTX 2080 SUPER. The order alternated across trials. Each pair kept the same bike and part count. The slower CPU setting emulates main-thread pressure on a desktop. It does not measure phone hardware or network latency.

| Bike | Original | New | Original, 4× slowdown | New, 4× slowdown | Longest task at 4×, original → new |
|---|---:|---:|---:|---:|---:|
| XR650L | 2,849 | 1,292 | 11,025 | 4,382 | 9,352 → 2,837 |
| DR650SE | 1,953 | 1,385 | 7,146 | 4,705 | 5,364 → 2,914 |
| NX650 | 1,776 | 1,256 | 6,590 | 4,243 | 4,919 → 2,616 |
| XT600 | 1,864 | 1,324 | 6,502 | 4,447 | 4,800 → 2,754 |
| APN 6 control | 683 | 716 | 2,385 | 2,369 | 1,088 → 1,075 |

The four affected bikes loaded faster in all 40 paired cases. The APN 6 control gave mixed results. The 100 loads compared the original build at `63ca94a` with the candidate built on `647d3f4`. Intervening changes included Ride HUD updates and audio test tools. The independent Node comparison isolated the geometry change. At low material quality the XR650L median build CPU time fell from 2,557 to 856 ms, the NX650 from 1,365 to 739 ms, the DR650SE from 1,359 to 853 ms and the XT600 from 1,360 to 811 ms. Those medians use the last four of seven builds per variant, excluding the fingerprint and disposal.

All 15 finishes matched the original geometry, materials, bounds, part and pickable fingerprints at high, low and reduced settings (45 comparisons). In Chrome, six fixed cameras per finish and two quality levels gave 180 views. The strict image byte comparison flagged 25 views with 118 changed pixels in total. Rerendering the original build against itself flagged 13 views and 112 pixels. In both comparisons the largest channel difference was 1 out of 255. The page clock, crank angle and random seed were fixed. Exact image parity remains unproven.

### Repeat the geometry comparison

Use the source tree from the tested checkpoint for the candidate. A later bike redesign may intentionally change its geometry. Replace `src` with a copy of the current source containing just the previous primitive implementation for a comparison after a redesign.

```sh
node --test tools/perf/decal-projection-test.mjs
out=build/decal-baseline
mkdir -p "$out"
git archive 63ca94a -- src/ | tar -xf - -C "$out"
for pair in xr650l:4 dr650se:6 nx650:3 xt600:2; do
  for quality in high low reduced; do
    for ((c=0; c<${pair#*:}; c++)); do
      runs=2
      if [ "$c" = 0 ]; then runs=7; fi
      node --expose-gc tools/perf/garage-build.mjs "${pair%:*}" "$quality" "$out/src" "$runs" src "$c"
    done
  done
done
```

The local timing harness, JSON results and image comparisons are under `build/iteration-05/projection/`. The production smoke test in `tools/perf/startup.mjs` also accepts `BIKE` and `BUILD_DIR`.

## Earlier work on geometry merging

The previous geometry pass (`7102bfa`) accelerated plate crease normals, grid indexing and gear assembly. New Node CPU profiles identified geometry merging as a repeated construction cost on the XR650R, SM 610 and both Tomos models. `GeoBuilder.add()` was among the five highest self-time frames in all eight profiles at full and half tessellation. Its growable arrays also incurred a second copy into float buffers. On the Tomos builds, `mergeByMaterial()` accounted for roughly 28–30% of sampled build time at full tessellation.

The complete merge paths now size their output upfront and write into typed buffers. Tires assemble the carcass and transformed tread blocks in one merge. The code still uses Three.js's position and normal transforms, preserves mirrored triangle winding and follows its index width rule. Each build owns disposable geometry.

## Measurement

Both variants ran against the same source snapshot apart from `src/core/primitives.js`. This includes the SM 610 engine snapshot with SHA-256 `40e29b00d9762ef2e4f7aa1f166dd05e4ef0f51e143899b2f1c854c89986a0a4`. Node 24.22.3 ran on a Ryzen 7 3800X. The timed interval was the bike's normal `build()` call. Module imports, quality setup, hashing, disposal and garbage collection requested by the harness occurred outside that interval. GC triggered during construction was included.

The viewer's `high` and `low` settings both build at tessellation 1.0. The `reduced` benchmark sets tessellation 0.5 and uses low material quality. The headless harness stubs canvas drawing to keep decal meshes in the scene. The timings cover CPU construction on this desktop. Phone rendering, shader compilation, and time to the first presented frame were outside the benchmark.

Each paired case used 11 builds per variant, alternating which ran first and taking the CPU median of the final eight. The process was pinned to one logical core. The strongest measured gain was the APN 6 at high quality, saving about 29 ms of CPU time. The A35 stayed within 1.3% in this run.

| Bike | Setting | Before CPU ms | After CPU ms | Change | Matching SHA-256 prefix |
|---|---|---:|---:|---:|---|
| XR650R | high | 713.6 | 713.0 | -0.1% | `a94d628d1c07` |
| XR650R | low | 692.7 | 671.6 | -3.0% | `6a3ec5537893` |
| XR650R | reduced | 632.1 | 611.2 | -3.3% | `87ee9bd2f027` |
| SM 610 | high | 597.8 | 581.9 | -2.7% | `bf7a11b2e09b` |
| SM 610 | low | 643.6 | 612.0 | -4.9% | `f6f5bdf886ef` |
| SM 610 | reduced | 573.7 | 539.4 | -6.0% | `0a6ce288197d` |
| APN 6 | high | 354.5 | 325.1 | -8.3% | `c2c5d94698d0` |
| APN 6 | low | 354.7 | 335.8 | -5.3% | `ca155392be7d` |
| APN 6 | reduced | 346.8 | 343.0 | -1.1% | `6f87ee43fd29` |
| Automatic A35 | high | 410.8 | 415.9 | +1.2% | `67ab2fd4416e` |
| Automatic A35 | low | 402.1 | 403.2 | +0.3% | `a3e358e9ef9e` |
| Automatic A35 | reduced | 376.5 | 380.4 | +1.0% | `5c615bee1402` |

The fingerprints cover mesh attribute and index bytes, bounds, world transforms, material settings, part IDs and the pickable mesh list. The four other registered bikes also matched at high quality. The SM 610 engine changed during the work, so it was rechecked with both merge implementations on an updated source snapshot. It matched at all three settings on that snapshot as well.

## Reproduce

Run the following from the repository root with the geometry change applied. The comparison mode alternates the order of the variants on each iteration, omits the first three builds from the medians and fails on a fingerprint mismatch.

```sh
out=build/iteration-03/garage-round2
mkdir -p "$out/repro-before"
cp -a src "$out/repro-before/"
git show 7102bfa:src/core/primitives.js > "$out/repro-before/src/core/primitives.js"
for bike in xr650r sm610 tomos_apn6 tomos_a35; do
  for quality in high low reduced; do
    node --expose-gc tools/perf/garage-build.mjs "$bike" "$quality" "$out/repro-before/src" 11 src
  done
done
```

The local profiles and benchmark output are in `build/iteration-03/garage-round2/`. The profile sampling interval was 250 µs. The garage and merge tests and the SM 610, APN 6 and Automatic A35 geometry tests passed.
