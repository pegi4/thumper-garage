# Production startup payload

## Request graph at 500ee90

Vite puts 16 script and stylesheet URLs in the XR650R page's initial graph. They total 1,549,498 raw bytes or 438,502 gzip bytes before the entry module runs. The entry then starts ride preparation on eligible devices and begins the specs, engine simulation, legacy sound, physical sound and exhaust imports in parallel. It awaits those boot imports before requesting the chosen bike. After building the bike it imports the configurator panel and its CSS.

| XR650R with preparation disabled | Unique files added | Raw bytes | Gzip bytes |
|---|---:|---:|---:|
| Initial module and CSS graph | 16 | 1,549,498 | 438,502 |
| Boot imports | 5 | 272,413 | 100,852 |
| Selected bike and dependencies | 2 | 135,794 | 47,520 |
| Configurator panel and CSS | 2 | 34,616 | 10,781 |
| Total including HTML | 26 | 1,997,983 | 599,503 |

- Only the requested bike's geometry is in the startup graph. The shared SM 610 data chunk also contains Engine Lab engine definitions, so the chunk arrives with other bikes. The eager exhaust chunk contains catalogue data and physical network definitions for bikes beyond the current garage. The physical boot import also includes all three main-thread DSP implementations, which support local preview and fallback. The audio processor script itself is requested at unlock.
- The dealer catalogue loader is in the initial graph. A closed configurator leaves the catalogue JSON on demand. The opt-in DR650SE OEM build separately requests its catalogue, model and support files.
- The speculative ride import and two workers run while boot imports are in progress. The ground worker independently bundles Three.js and the terrain and scenery code that the page already needs for Ride. The result is two different URLs for much of the same JavaScript.

## Shared ground-worker experiment

The isolated Vite experiment emits the ground worker as an ES module entry in the page build. Its entry is under 400 bytes and imports World and Three.js from the same hashed files as the page. The bundler supplies the entry URL for both root and `BASE_PATH=/motors3d/` builds. Worker input, generation, transfer lists, timeouts and fallback use the existing code.

The first shared build loads 875,517 raw bytes of JavaScript in the worker's own module graph because World imports the renderer for environment maps. Passing the same PMREM generator from Ride to World, where its renderer is used, limits the worker graph to 510,907 raw bytes. The original standalone worker is 487,054 bytes. The table uses the version with the smaller worker graph.

| Bike and preparation | Before gzip bytes | Shared worker gzip bytes | Before → after unique files |
|---|---:|---:|---:|
| XR650R, enabled | 867,654 | 739,321 | 30 → 33 |
| APN 6, enabled | 835,515 | 707,269 | 30 → 33 |
| SM 610, enabled | 847,124 | 718,838 | 30 → 33 |
| XR650R, disabled | 599,503 | 599,895 | 26 → 28 |
| APN 6, disabled | 567,364 | 567,843 | 26 → 28 |
| SM 610, disabled | 578,973 | 579,412 | 26 → 28 |

For XR650R with preparation enabled the reduction is 485,440 raw bytes, 128,333 gzip bytes or 119,084 Brotli bytes. With preparation disabled the candidate adds 392 gzip bytes or 1,261 Brotli bytes. Vite preloads the split Three.js core in HTML and the split noise module with the engine simulation. Manual chunk grouping recovered one of those two files with comparable byte totals and required explicit bundler grouping rules.

The baseline worker and both shared-worker deployment builds produced identical transferred terrain and scenery arrays to direct generation at seed 7 low and high and seed 12 low. All cases in `node tools/scenery-test.mjs` passed. The size figures count each URL once and include CSS and HTML. They exclude transport headers, audio unlock, parts-catalogue requests from explicit configurator navigation and the opt-in DR650SE OEM route. Gzip uses level 9 and Brotli quality 5.

## Browser checks

Cold Chrome contexts matched the root gzip file totals exactly on a loopback server with immutable caching for hashed assets. The single subdirectory pair at 4× CPU slowdown, 198 kB/s downstream and 155 ms emulated latency reached garage ready at 9,367 ms before and 8,684 ms with the shared worker. The first Ride tap reached active at 1,639 ms before and 1,467 ms with the shared worker. Both had the ground prepared. The browser also built the Ride environment map and completed fallback entry after an HTTP 503 from the ground worker and with `Worker` unavailable.

Across three further root pairs at 4× CPU slowdown with preparation enabled, the shared worker changed first Ride tap time by −45, +146 and −155 ms. Ground preparation completed before the tap in every case.

With preparation disabled, startup delivered 599,503 → 599,895 gzip bytes at root and 599,548 → 599,959 bytes in the deployment subdirectory. Three.js core arrived with the HTML preloads and the noise module arrived with the engine simulation. After the Ride tap, the new World request started within 2 ms of the Ride and geometry-module requests, adding 705 gzip bytes. The median duration of that request group was 841 → 849 ms in the throttled subdirectory runs.

| Ride entry with preparation disabled | Pairs | Median paired change from tap to active | Median paired change from navigation to active |
|---|---:|---:|---:|
| Root, loopback | 5 | +71 ms | −10 ms |
| Subdirectory, throttled | 3 | −84 ms | +180 ms |

Individual tap differences ranged from −293 to +508 ms on loopback and −284 to +340 ms in the throttled runs. The median direct terrain stage was 2,108 → 2,151 ms on loopback and 2,042 → 2,045 ms with throttling.

On the root production build, three fresh 4× CPU contexts per case gave median first nonzero audio at 399 → 382 ms in physical mode and 225 → 241 ms with the two-core setting that selects classic sound. These runs used a desktop GPU and an emulated phone viewport.

All eight registered bikes started physical audio. Engine Lab unlocked the physical worklet on the APN 6, XR650R and FZ6. The XR650R configurator fetched and displayed its OEM colour data after opening. The deterministic XR650R Ride capture was byte-identical across the two builds. Both builds returned to the garage cleanly while the ground-worker response was delayed and then entered Ride using direct terrain generation.

Run the graph audit against a production build with a Vite manifest. Use the same command at `500ee90` in a separate checkout with this audit script to reproduce the baseline.

```bash
npm exec --offline -- vite build --outDir build/iteration-03/startup-payload/final --manifest
node tools/perf/startup-payload.mjs build/iteration-03/startup-payload/final xr650r
node tools/perf/ground-worker-test.mjs build/iteration-03/startup-payload/final
```

The last command checks the shared module graph and compares every transferred terrain and scenery array with the direct generator. It accepts multiple build directories, for example to check both the site root and a deployment under `/motors3d/`.
