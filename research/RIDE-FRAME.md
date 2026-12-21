# Ride rendering and instruments

## Stable dashboard text

The ride HUD now updates a text-only field when its displayed value changes. The simulation rate, fades, warning lamps and instrument canvas redraws are unchanged. `node tools/hud-update-test.mjs` counts text writes and exercises transitions on a minimal DOM.

On 21 December 2026 a Chrome check sent identical states to the original and updated dashboards across all 13 bikes. It covered both unit systems, the four HUD levels, course arrows, wrong-way warnings, timed modes, crashes, engine and gear changes. The dashboard markup agreed across the checked states. MutationObserver counted 329,085 changes on the original and 209,173 on the update across 29,484 paired calls, a 36.4% reduction. On the repeated stable states, events fell from 71,895 to 18,270. These numbers include non-text changes. They measure DOM activity, and cannot predict phone FPS. The simulated touch dashboards also passed the individual SM, SX, Vitpilen, FZ6 and TFT browser checks.

## SM 610 and XR650R

## Results

The terrain splat shader was the largest measured GPU cost isolated by the probes. Replacing the texture blend and its bump calculation with flat ground saved roughly **0.5–0.6 ms** per frame in representative comparisons. The bike shadow draw itself cost roughly **0.05–0.10 ms** on the GPU. It added 89–90 calls and was a larger share of main-thread render submission than the terrain shader. A simpler shader and disabling shadows were used to measure cost.

The closest exact candidate was coarse terrain tiling. It cut 90,112–106,496 submitted triangles per frame and matched every pixel, but the 11–13 extra draws gave no consistent timing gain. Changing opaque draw order had the strongest measured forest GPU benefit, about 0.3–0.4 ms in the first block, but changed up to 12 pixels. Neither candidate met both the visual and timing conditions for an app change.

## Method

The harness enters Ride through the app, places each bike 35 m into the gravel fire road and Forest Single-Track, then freezes the camera and world while it renders each mode. It uses low graphics, an 844 × 390 touch viewport, device scale factor 3 and the game's fixed 1.25 pixel ratio, giving 1,055 × 487 rendered pixels. Chrome uses ANGLE Vulkan on an RTX 2080 SUPER without CPU throttling. Each row has two blocks of 12 timed renders per mode after four warmup renders, with reversed mode order in the second block.

GPU timing uses `EXT_disjoint_timer_query_webgl2`. Main-thread timing measures the call to render, including its traversal and submission. A GPU finish drains the work before the next sample. The renderer runs without physics, UI updates, adaptive resolution or audio measurements. The two blocks sometimes landed on different timing bands, and some second-block medians were several milliseconds higher. The table shows both block medians from the draw-order run so small deltas can be judged against that variation.

| Bike and scene | Base draw calls | Base triangles | Bike shadow calls | Bike shadow triangles | Base main thread, ms | Bike shadow omitted, main thread, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| SM 610 fire road | 460 | 1,477,200 | 90 | 357,518 | 3.2 / 2.8 | 2.9 / 2.7 |
| SM 610 forest | 479 | 1,752,192 | 90 | 357,518 | 3.1 / 3.0 | 2.9 / 2.8 |
| XR650R fire road | 520 | 1,742,557 | 89 | 450,281 | 3.5 / 3.4 | 3.6 / 3.0 |
| XR650R forest | 539 | 2,017,549 | 89 | 450,281 | 3.6 / 3.4 | 3.4 / 3.3 |

| Bike and scene | Baseline GPU, ms | Bike shadow omitted, ms | Existing shadow map reused, ms | Flat ground, ms | Ground drawn late, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| SM 610 fire road | 1.176 / 1.079 | 1.116 / 1.061 | 1.082 / 4.175 | 0.717 / 0.713 | 1.106 / 1.114 |
| SM 610 forest | 1.735 / 2.322 | 1.675 / 2.236 | 1.470 / 1.933 | 1.160 / 1.492 | 1.360 / 1.717 |
| XR650R fire road | 1.484 / 1.171 | 1.387 / 2.723 | 1.353 / 1.343 | 0.929 / 0.928 | 1.409 / 1.407 |
| XR650R forest | 1.778 / 2.337 | 1.698 / 2.219 | 1.499 / 1.935 | 1.208 / 1.209 | 1.403 / 1.405 |

The coarse terrain submitted 204,800 triangles in every baseline and the trail ribbon submitted 76,416. Ribbons and terrain share the four-layer splat shader with 16 texture samples plus a hole-mask sample where applicable. The flat-ground control preserves the mesh, hole mask, lighting and shadow reception while dropping the splat textures and derived bump. Its timing estimates the upper bound for eliminating that shading work on the measured host.

## Candidate checks

Each comparison reads RGBA bytes directly from the WebGL framebuffer at a fixed scene state. Baseline repeat captures matched in all four cases.

| Candidate | Pixel differences at 1,055 × 487 | Timing and workload |
| --- | --- | --- |
| Skip grass-dominated layers using explicit gradients | 16,656–62,044 pixels depending on scene and run. The explicit-gradient control reproduced almost all differences. | Rejected on image parity. |
| Separate triangles with only grass weights and use the original implicit gradient operations | 2–6 pixels, maximum channel difference 38/255. | Saves sampled work where grass dominates, adds 3–5 calls, and has inconsistent timings. |
| Cull coarse terrain in 64-cell tiles, sharing the exact vertex data and shader | 0 pixels across four scenes. | Removes 106,496 triangles on the fire road and 90,112 in the forest. Adds 11 and 13 draws, respectively. Main-thread timing stayed within block-to-block variation. GPU time in the first block changed by +0.006, −0.050, −0.019 and −0.047 ms in the table's scene order. |
| Render the four raised ground meshes after the other opaque objects, then render the coarse terrain | 10, 10, 12 and 9 pixels in table order. Maximum per-channel differences 38, 25, 38 and 28/255. | Same calls and triangles. The forest saved 0.375 ms on both bikes in the first block. The fire road saved 0.070–0.075 ms in the first block and was slower in the second. |

A clean rerun reproduced the framebuffer result across all four scenes. The forest first-block GPU changes were −0.344 ms on the SM 610 and −0.456 ms on the XR650R. On the XR650R, the second block instead showed a 0.270 ms increase.

The render-order prototype assigns order 20 to the trail, hill, creek and park meshes and 21 to the terrain. All still use the standard opaque pass, original shaders, existing polygon offsets and the same shadow map. Framebuffer parity failed with this change. The tiling prototype keeps the original indices within each tile and bounds every indexed vertex with a conservative frustum sphere. Collision geometry and controls are independent of these draw probes.

## Retest

Stock touch regression passed on both bikes, covering acceleration, steering, input cancellation, rotation, gear changes, braking, camera switching, reset, pause and return to the garage.

```sh
CHROME_SLOTS=1 node tools/perf/ride-frame.mjs build/iteration-03/ride-frame/retest
CHROME_SLOTS=1 CANDIDATES=tiles,pureGrass,skipGrass node tools/perf/ride-frame.mjs build/iteration-03/ride-frame/alternates
CHROME_SLOTS=1 TOUCH=1 BIKE=sm610 QUERY='&quality=low' node tools/mobile-bench.mjs build/iteration-03/ride-frame/touch-sm610
CHROME_SLOTS=1 TOUCH=1 BIKE=xr650r QUERY='&quality=low' node tools/mobile-bench.mjs build/iteration-03/ride-frame/touch-xr650r
```

The rejected one-line render-order patch is saved with the local frame samples and submission inventories under `build/iteration-03/ride-frame/`. The prototypes are in [ride-frame-ground.mjs](../tools/perf/ride-frame-ground.mjs) and [ride-frame.mjs](../tools/perf/ride-frame.mjs). Physical phone GPU timing and sustained thermal behavior remain open.

## Iteration 04 shadow batching

Low graphics combines selected opaque bike casters by shadow side in the sun's existing PCF pass. Shadow vertices retain their original coordinates and use the same per-part shadow-camera matrix. The pass falls back to the original casters for changed geometry, mirrored transforms and unsupported materials, and restores the original meshes and camera layers before returning. Shadow maps keep the existing resolution and filtering.

The SM 610 uses 1,023,614 bytes of additional position, slot and index data for one batch. The XR650R uses 987,112 bytes for two. These byte counts cover the CPU attributes and are also the sizes of their GPU buffer contents. The combined draws include 3,756 degenerate triangles from a source whose geometry changes during Ride and uses the original caster. The lifecycle test verified disposal of every batch geometry and material on each return to the garage.

On the same RTX 2080 SUPER phone emulation used above, an interleaved comparison alternated stock and batched rendering every frame. Each of the two blocks recorded 64 frames per mode with 3× Chrome CPU throttling. All four fixed scenes matched every RGBA pixel. The table shows both blocks. GPU p95 varied with the timing bands of this host and did not show a consistent change. GPU medians were within 0.008 ms.

| Bike and scene | Calls before → after | Main-thread median before → after, ms | Main-thread p95 before → after, ms |
| --- | ---: | --- | --- |
| SM 610 fire road | 460 → 414 | 9.0 → 8.7 / 8.9 → 8.6 | 10.5 → 10.0 / 11.2 → 10.7 |
| SM 610 forest | 479 → 433 | 9.9 → 9.9 / 10.0 → 9.8 | 11.6 → 11.5 / 11.6 → 11.0 |
| XR650R fire road | 520 → 469 | 9.5 → 9.2 / 9.7 → 9.4 | 11.8 → 11.4 / 11.8 → 11.4 |
| XR650R forest | 539 → 488 | 11.2 → 11.1 / 10.9 → 10.5 | 13.2 → 13.1 / 18.4 → 16.2 |

The lifecycle test also compared two wheel/gear/steering/suspension poses, a hidden caster, a mirrored caster and a changed position buffer through two Garage → Ride cycles on each bike. Mirrored and edited casters took the original path, the caster flags recovered after rendering, and all compared pixels matched. Both low-graphics touch regressions passed. Physical phone performance and incremental startup latency remain unmeasured.

Contiguous ground draw ranges removed 134,508 triangles on the fire road and 27,372 in the forest with exact pixel parity and unchanged draw counts. The GPU timings did not improve consistently. Reordering the same terrain triangles in cache-size tiles also matched the original image with no consistent timing gain. Rendering ground after other opaque objects with the strict depth test reduced the largest channel difference to 4/255 and changed 5–8 pixels. The terrain prototypes were kept in the benchmark.

```sh
CHROME_SLOTS=1 CPU=3 FRAMES=64 PROBES_ONLY=1 INTERLEAVE=1 CANDIDATES=runtimePalette node tools/perf/ride-frame.mjs build/iteration-04/terrain/runtime-interleaved
CHROME_SLOTS=1 node tools/perf/ride-frame-shadow-test.mjs build/iteration-04/terrain/shadow-lifecycle
CHROME_SLOTS=1 TOUCH=1 BIKE=sm610 QUERY='&quality=low' node tools/mobile-bench.mjs build/iteration-04/terrain/touch-sm610
CHROME_SLOTS=1 TOUCH=1 BIKE=xr650r QUERY='&quality=low' node tools/mobile-bench.mjs build/iteration-04/terrain/touch-xr650r
```

### Whole-garage check

The coordinator repeated the shadow comparisons on the nine bikes available at `e533ca3`. All 108 comparisons matched every pixel. The APN 6 went from 41 bike shadow draws to 8, the A35 from 42 to 10 and the SX 125 from 103 to 57 in the initial comparison. Each bike retained less than 1 MiB of extra CPU attribute/index data during Ride. The app releases those arrays and their graphics resources when leaving Ride.

An alternating test on the desktop GPU at 3× CPU throttling included two warm-up entries and six measured entries per setting per bike. With the new shadow path, the median time from calling Ride to active increased by 32.8 ms on the SM 610, 42.3 ms on the XR650R and 18.9 ms on the APN 6. It fell by 18.9 ms on the SX 125. This comparison included ordinary frame scheduling variation. Garage geometry counts were stable after returning. These are repeat entries and the savings during riding do come with a setup cost.

```sh
CHROME_SLOTS=1 node tools/perf/ride-frame-shadow-test.mjs build/iteration-04/nine-shadows --fleet
```

### Low-quality scenery experiment

The optional `sceneryFar` probe removes off-screen distant trees. `sceneryAll` checks trees and rocks against both the view and the directional shadow camera, keeping potential off-screen shadow casters. The probe packs visible transforms and colours in their original order and restores them after rendering. It lives entirely in the profiling tools.

On 21 December 2026 both probes matched the baseline pixel for pixel in all eight comparisons across the SM 610 and XR650R on the fire road and in the forest. The full probe cut 155,404 submitted triangles on the fire road and 155,392 in the forest. On desktop Chrome with an RTX 2080 SUPER and 3× CPU throttling, only four of eight paired CPU medians improved. Moving the view required up to 50,236 additional upload bytes per frame in the test path and the extra arrays occupy 1,090,768 bytes. Keep the existing renderer until a physical phone shows a repeatable frame-time benefit.

The Node checks verify clipping against actual vertices, colour order, LOD changes, cached shadows, uploads and restoration. For timings use separate blocks so mode changes do not force a new upload every frame.

```sh
node tools/perf/ride-scenery-visibility-test.mjs golden
node tools/perf/ride-scenery-visibility-test.mjs day
CHROME_SLOTS=1 CPU=3 FRAMES=28 CANDIDATES=sceneryFar,sceneryAll PROBES_ONLY=1 node tools/perf/ride-frame.mjs build/iteration-04/scenery-final
```
