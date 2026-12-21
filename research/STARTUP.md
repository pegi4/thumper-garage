# Garage and ride startup

## Track queries · 21 December 2026

Ride now stores each segment's horizontal vector and squared length when it builds the track grid. The three arrays per path add 69,240 bytes of data across the trail, hill and creek in the default world. Query-time division and tie order are unchanged. The [terrain tests](../tools/terrain-test.mjs) compare against direct projection using the original endpoints, including a grid rebuild with a zero-length segment.

In desktop Chrome, 36,000 points along the trail with lateral offsets produced identical nearest positions, distances and heights. Alternating the two builds over 20 pairs, the median time per batch with 6× CPU slowdown fell from 42.1 to 36.4 ms for nearest queries and from 147.8 to 142.5 ms for complete height queries. Both were faster in all 20 pairs at normal speed too. A separate 201 × 201 terrain grid showed little change. Bundled ground workers from both versions matched direct terrain and scenery generation at low and high detail.

The [Ride entry test](../tools/perf/ride-entry.mjs) used four rounds on the APN 6 and 399 cc Vitpilen with 4× CPU slowdown. All 32 entries produced movement and running audio. First-frame timing was mixed. The new build won four of eight first entries and three of eight repeat entries. The measured benefit is in repeated path queries. These checks do not establish faster startup or higher phone frame rates.

## New road bikes · 21 December 2026

Each bike completed five garage-to-Ride transitions. On the fifth entry the demo rider continued for ten minutes. The test used desktop Chrome, the development build, an RTX 2080 SUPER, 4× CPU slowdown, a touch viewport of 844 × 390 at device pixel ratio 3, low graphics with adaptive resolution and the physical engine. First entry measures a tap in the ready garage until Ride becomes active. Subsequent entries use the mode API. A page load, download and cold browser startup would add time.

| Bike | First entry (ms) | Repeat entries (ms) | Mean FPS | Worst p95 (ms) | Frames over 50.1 ms | Distance (m) |
|---|---:|---:|---:|---:|---:|---:|
| Vitpilen 373 | 1683 | 935–1067 | 50.6 | 33.4 | 3 | 6943 |
| FZ6-S Fazer | 1681 | 958–995 | 53.3 | 33.4 | 3 | 7003 |
| Vitpilen 399 | 1641 | 912–1075 | 53.4 | 33.4 | 0 | 6967 |
| F 900 XR | 1763 | 980–1124 | 50.7 | 33.4 | 1 | 7019 |

Mean FPS is the average across twenty 30-second samples. The highest 95th-percentile frame time in those samples missed the 33.3 ms target by 0.1 ms on each bike. There were no detected stalls, respawns or upstream audio gaps. All 20 transitions used worker-prepared assets and passed the cleanup and context checks. Audio continuity at the monitor does not establish perceptual realism or speaker quality. Physical phone graphics, sustained temperature and battery use remain untested.

Run each bike separately with the same settings. Substitute `vit401g1`, `fz6` or `f900xr` for `vit401g2` and give each run its own output folder.

```sh
CHROME_SLOTS=1 BIKE=vit401g2 CPU=4 SECONDS_RIDING=600 node tools/mobile-soak.mjs build/iteration-04/vit401g2-soak-recheck
```

## Nine-bike build · SX 125 · 21 December 2026

The [garage request study](GARAGE-WATERFALL.md) measured the new startup sequence separately from the sustained ride below. On a simulated slow link the paired median time saved was 329 ms on the XR650R and 95 ms on the SX 125. One SX 125 pair was slower. These timings used the mobile viewport with the ride workers disabled.

The [Aprilia](aprilia-sx125/ASSEMBLY.md) completed ten minutes of continuous riding in desktop Chrome. The test used the RTX 2080 SUPER, 4× CPU slowdown, a touch viewport of 844 × 390, device pixel ratio 3, low graphics with adaptive resolution and the physical engine. The GPU was a desktop card. The results leave mobile graphics, thermal limits and audio hardware unverified.

| Metric | Measurement |
|---|---:|
| Average of twenty 30-second FPS readings | 50.97 FPS |
| Lowest 30-second reading | 47.4 FPS |
| Worst 30-second p95 | 33.4 ms |
| Frames over 50 ms | 1 |
| Distance | 6,824 m |
| Minimum distance per 30 seconds | 237 m |
| Stalls, respawns and detected digital gaps | 0 |
| Render pixel ratio | 1.00–1.25 |

First entry took 1,595 ms. The next four took 1,028, 1,003, 1,026 and 1,069 ms. All five used prepared buffers. Returning to the garage restored 496 geometries, 20 textures and 26 registered shader programs each time. The monitor recorded 601 seconds of upstream audio with peak 0.914. The worst p95 exceeded the 33.3 ms target by 0.1 ms. This was a continuity test with no controlled before-and-after frame time comparison.

Run `BIKE=sx125 CPU=4 SECONDS_RIDING=600 CHROME_SLOTS=1 node tools/mobile-soak.mjs build/soak-sx125` to repeat. The [fixed-scene GPU study](RIDE-FRAME.md) covers the earlier SM 610 and XR650R. The [shared worker measurements](STARTUP-PAYLOAD.md) isolate the network change using the eight-bike snapshot.

## Eight-bike build · 21 December 2026

The [garage geometry benchmark](GARAGE-BUILD.md) reports paired timings and checks mesh, material and selection data. Ride preparation also moves scenery buffers to the worker and batches compatible meshes. In the new worker path the temporary buffer set on the measured seed grew to about 34 MB at low quality and 56 MB at high quality. It is still released on expiry and when the page is hidden.

The [production ground worker](STARTUP-PAYLOAD.md) now shares cached terrain and Three.js code with Ride. With preparation enabled the XR650R downloads about 128 kB less compressed JavaScript. With preparation disabled the startup cost rose by about 0.4 kB and two requests. The timing tests below predate that change.

### Production loads

Each cell is a median of three trials with a fresh browser context. `tools/perf/startup.mjs` taps Ride as soon as the garage reports ready, returns to the garage and enters Ride again. The test records the time to the active state. A response to throttle input involves additional simulation time. The baseline below precedes the separate experiment with overlapping audio unlock.

| Bike | CPU | Garage ready | First Ride tap | Repeat Ride tap |
|---|---|---:|---:|---:|
| Tomos APN 6 | Native | 801 ms | 482 ms | 333 ms |
| Tomos APN 6 | 4× slower | 2,402 ms | 1,394 ms | 996 ms |
| Honda XR650R | Native | 1,304 ms | 697 ms | 342 ms |
| Honda XR650R | 4× slower | 4,270 ms | 1,438 ms | 1,274 ms |
| Husqvarna SM 610 | Native | 1,458 ms | 587 ms | 341 ms |
| Husqvarna SM 610 | 4× slower | 4,517 ms | 1,646 ms | 1,342 ms |

These are local Chrome runs on an RTX 2080 SUPER, with a 390 × 844 phone viewport and device scale factor 3. No internet latency is included. Test a real phone before drawing conclusions about its GPU or sustained performance.

### Sustained riding

Each run used an 844 × 390 touch viewport, device scale factor 3, 4× CPU slowdown, automatic resolution, low graphics and the demo rider. The average is the arithmetic mean of 20 consecutive 30-second FPS readings. The p95 column takes the worst 30-second sample. All five cycles of entering and leaving Ride restored the original geometry and texture counts within each run. There were no stalls or detected digital gaps of 10 ms or longer. The audio monitor reads the mix upstream of the device speakers.

| Bike | Mean FPS | Worst p95 | Frames over 50 ms | Distance | Pixel ratio range |
|---|---:|---:|---:|---:|---:|
| APN 6 | 60.0 | 16.8 ms | 0 | 6.19 km | 1.25 |
| Automatic A35 | 60.0 | 16.8 ms | 0 | 5.24 km | 1.25 |
| XR650R | 54.8 | 33.4 ms | 5 | 6.97 km | 1.25 |
| SM 610 | 50.6 | 33.4 ms | 5 | 6.99 km | 0.75–1.25 |

The APN 6 and XR650R runs preceded the SM 610 integration. The SM 610 run used the source tree from `603368d`, before further enclosure, mount and instrument changes. These are development checkpoints with different models. Repeat on the same bike and build to evaluate a particular change. The two large bikes slightly exceeded the 33.3 ms target in their worst windows.

The first A35 run had stable audio and frame times but stopped on the Rocky Climb after 1,771 m. The table uses the [verified retest](tomos/automatic_a3/TRAIL.md) after the pilot recovery fix. Motion is now monitored alongside frame rate and audio. Slowing, stopping and continuing are valid. A sustained stop during an active test invalidates the run.

Run `BIKE=sm610 CPU=4 SECONDS_RIDING=600 node tools/mobile-soak.mjs build/soak-sm610` to reproduce the sustained check. On a real device use [Ride performance](../tools/device-check.html) from the running site. The test reports unavailable audio separately and leaves results on the device.

## Earlier five-bike build · 20 December 2026

### Measured change

Three XR650R mobile benchmark runs before and after the background preparation and garage work, with Chrome at 4× CPU slowdown. Each used the same desktop RTX 2080 SUPER, development server, low graphics, portrait garage and landscape ride. The benchmark spends 100 frames in the garage before timing entry.

| Metric | Before | After |
|---|---:|---:|
| Ride entry in ms | 4331, 4370, 4132 | 1946, 1936, 1955 |
| Median ride entry | 4331 ms | 1946 ms |
| Median frame interval | 16.7 ms | 16.7 ms |
| 95th percentile frame interval | 33.3 ms | 33.4 ms |
| Draw calls | 674 | 674 |
| Submitted triangles including shadows | 1,862,319 | 1,862,319 |

The entry delay fell 55%. The work moved off the main thread and overlapped other loading. Frame pacing during riding was essentially unchanged.

### Production build

The production test starts with fresh browser contexts and taps Ride as soon as the garage reports ready. It returns to the garage and enters Ride again. Results are medians of three trials per CPU setting on the same host, using mobile Chrome emulation and a loopback connection.

| CPU setting | Page to garage | First ride tap to active | Next ride tap to active |
|---|---:|---:|---:|
| Native host speed | 1396 ms | 794 ms | 428 ms |
| 4× slowdown | 4548 ms | 1906 ms | 1524 ms |

Run `npm run build` then `node tools/perf/startup.mjs` to repeat. A separate build using the deployment subdirectory also passed. Network latency, actual mobile graphics chips and thermal throttling still need physical testing.

### Quality and resource checks

- The prepared and fallback routes matched across 42 buffer and collision digests at each quality level. They use the same generator. The worker sends transferable arrays. Physics, meshes, damage and lighting remain unique to each ride.
- One buffer set can be retained temporarily. On the tested seed it occupied 27.1 MB at low quality or 48.0 MB at high quality. It expires after 90 seconds of unused preparation or 60 seconds after a return to the garage. Hiding the page releases the pending set. Save-data mode, 2G, reported RAM at or below 2 GB and fewer than four reported CPU threads skip speculative preparation. Use `?preload=0` for direct construction.
- The ground worker adds approximately 485 kB of uncompressed JavaScript to the build. Its transfer and CPU cost are reasons to test under a real mobile connection.
- Garage shading skipped redundant work for identical face corners. Across all five bikes 1,037 plate builds produced the same Float32 normals as the previous path. The garage captures from all six mobile benchmark runs were byte-identical. The floor speckle sequence and material atlas bytes also matched.
- JavaScript performed slightly better on the isolated [Rust/WebAssembly grid trial](../tools/perf/README.md). No WebAssembly dependency was added to the shipped game.
- Browser checks passed for all five bike visibility restorations, worker fallback, pointer cancellation, both body-weight directions under throttle, steering, gears, rotation and the four small-phone layouts. Other checks passed for gameplay (117), the short browser suite (99) and the XR650R dyno (31). The main bundle still triggers Vite's size warning.
