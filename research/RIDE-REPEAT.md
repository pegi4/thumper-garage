# Ride entry with prepared track furniture

The existing terrain worker now prepares the course stakes and tape, checkpoint arches, signs, hay bales, merged gate and track props, and banner geometry. Ride constructs the materials and timer canvas in the page, registers props in their original order, and creates a fresh mutable bale state. It retains the static arrays through the existing prepared-buffer lifecycle. The direct builder uses the same layout generator when the terrain worker is unavailable. Headless construction uses the layout without the browser's timing board.

The prepared asset added 825,272 bytes (0.79 MiB) of transferable attributes, indices and initial instance matrices on seed 7 at either graphics quality, plus small records for props and transforms. The same bytes back the Ride geometry attributes. Each Ride owns its own mutable instance arrays and renderer resources. The GPU furniture resources are disposed on return to the garage.

## Production timing

Three paired trials alternated two local production builds made from a single nine-bike snapshot. Both used the same shadow batching code. Chrome ran on an RTX 2080 SUPER with 3× CPU throttling, a 390 × 844 touch viewport, DPR 3 and low graphics. Runs waited for a displayed Ride frame, selected Free Ride and held the mobile throttle. Moving time ends on the first rendered frame above 0.5 m/s. All timed entries had a running physical engine worklet by the first displayed frame.

Each cell gives the median in milliseconds, original → prepared furniture.

| Bike | First frame | Repeat frame | First moving frame | Repeat moving frame | Repeat world assembly |
| --- | ---: | ---: | ---: | ---: | ---: |
| SM 610 | 1,188 → 1,111 | 579 → 534 | 2,105 → 2,067 | 1,310 → 1,254 | 116 → 69 |
| APN 6 | 1,006 → 901 | 647 → 531 | 1,774 → 1,689 | 1,113 → 998 | 123 → 69 |
| XR650R | 1,193 → 1,046 | 626 → 564 | 2,193 → 1,994 | 1,431 → 1,332 | 112 → 74 |

The initial terrain preparation was still running at some first-entry taps. The first moving frame varied with menu and touch dispatch. Repeat entries all used prepared buffers. A separate dev-server test alternated worker and local furniture across four repeat entries per mode in each page. Tap-to-frame medians improved by 117 ms on SM 610, 43 ms on XR650R, 47 ms on APN 6 and 52 ms on SX 125. Each return restored the same garage geometry and texture counts within its bike session.

With preparation disabled, three alternating APN 6 pairs had mixed results. Tap-to-frame changes were +357, +120 and −149 ms for first entry, then +62, −47 and +16 ms for repeat entry. Median first frame went from 3,181 to 3,109 ms. Median repeat went from 2,261 to 2,323 ms. The unchanged local terrain stage varied by −44 to +305 ms on first entry. The measured furniture stage went from 219 to 205 ms on first entry and from 166 to 172 ms on repeat. These runs show the fallback works and provide no consistent fallback speedup.

The warm-up probe also ran a control that skipped scene shader precompilation. The warm draw then took longer because it compiled programs during submission. Some repeat entries arrived slightly sooner, but that control skipped warming materials used after entry. The app keeps its existing renderer warm-up.

## Verification

- The production ground worker matched direct generation on seed 7 at low and high quality and seed 12 at low quality.
- The GPU parity test compared the start gate and two checkpoint approaches at low and high graphics. All six 1,055 × 487 or larger framebuffer comparisons matched every RGBA pixel. The test also matched geometry attributes, indices, mesh order, instance matrices and collision records. A separate run compared against the pre-change world builder and obtained the same results.
- The test broke a hay bale and checked its animation, then verified that repeat Ride started with its original transform and intact collision record. A cancelled world build left no attached world, and repeated returns restored the original garage resource counts.
- This emulation used a desktop GPU. Actual phone timing, memory pressure and thermal behavior remain unmeasured.

```sh
CHROME_SLOTS=1 ROUNDS=4 REPORT=furniture node tools/perf/ride-repeat.mjs
CHROME_SLOTS=1 node tools/perf/ride-repeat-parity.mjs
node tools/perf/ground-worker-test.mjs build/iteration-04/repeat/production
```

Local timing samples and production builds are under `build/iteration-04/repeat/`.
