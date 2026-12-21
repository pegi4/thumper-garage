# Garage startup imports

The current garage fetches the selected bike alongside the optional specs, simulation and sound modules. The configurator panel begins downloading after the first loading frame. A replacement bike can finish loading and open the workshop while the previous bike request is still in flight. Ride preload and terrain work were disabled with `preload=0` for every comparison.

- **Serial** is the original order at `0937247`. It finishes the boot imports before the bike request and builds the model before requesting the panel.
- **Paired** starts the bike and panel imports together after the first bike load checks its cancellation token.
- **Early bike** resolves the URL bike first and fetches its module alongside the five boot modules. It starts the panel at the same cancellation check as Paired.

The candidates keep model construction and configurator initialization at their existing points and pass the same panel import promise through to initialization. This also keeps Vite’s panel stylesheet wait tied to the panel import. Save-Data, 2G and shot mode keep the serial schedule. Early bike can fetch the URL-selected module before an interaction that supersedes it. The model still commits only if its load token is current.

## Method

The harness builds the same production sources at `/` and `/motors3d/`, using a Vite transform for the candidate and two performance marks. It installs the desktop Chrome mobile viewport at 390 × 844 CSS pixels and DPR 3, applies 4× CPU slowdown, and emulates 150 ms latency, 1.6 Mbit/s down and 0.75 Mbit/s up. Cold navigations use fresh browser contexts and a disabled cache. The GPU check requires the NVIDIA renderer, and the variant order rotates across repeats.

The first mark is after the model is installed and the loading overlay is hidden. The second is where startup publishes readiness after the configurator and final frames. Resource Timing records the selected module, panel JS, panel CSS and boot module requests. These are measurements from loopback Chrome with emulation. Handset hardware, origin latency, network protocol and compression can change the result.

The default URL at the root loads the XR650R. A build link under the deployment subdirectory selects the SX 125 and opens its Wheels tab. The harness also exercises network-saving gates, a conflicting bike and build link, a superseded bike request, and injected failures of the bike, panel and physical sound modules.

## Results

Median milliseconds from navigation in three cold runs per variant and URL. These measurements cover the isolated startup prototypes before the cancellation handling change in the integrated runtime.

| URL and bike | Serial model / ready | Paired model / ready | Early bike model / ready |
| --- | ---: | ---: | ---: |
| `/` · XR650R | 6,955 / 7,975 | 7,016 / 7,877 | 6,787 / 7,866 |
| `/motors3d/` · SX 125 build link | 6,970 / 8,096 | 6,897 / 7,499 | 6,827 / 7,700 |

Compared within each rotated run, Early bike installed the model a median 196 ms sooner on the XR650R and 178 ms sooner on the SX 125. It finished startup a median 219 ms and 396 ms sooner, respectively. All six matched comparisons improved both marks. Paired improved readiness in all six comparisons, with median gains of 166 ms and 438 ms. The XR650R model landed 21–61 ms later in the Paired runs. The SX 125 model landed 13–87 ms earlier.

Paired overlapped panel JS with the bike entry transfer by 269–278 ms and panel CSS by 229–230 ms. Early bike overlapped the optional boot requests with the bike entry transfer by 727–833 ms. In that variant the panel still arrived before the selected model finished building. The request overlap includes transfer time and cannot be carried across directly as a startup estimate.

Each measured navigation used 30 requests up to readiness and fetched the selected bike entry once. Opening the XR650R's Paint tab after readiness added one catalogue request. The measured transfers were about 614 KB for the XR650R and 605 KB for the SX 125. The early candidate moved the selected model sooner while preserving the original audio gesture path, which makes it the better candidate for a phone-focused change.

## Final build after the cancellation fix

The final comparison alternated the serial and integrated loaders over four matched pairs per base. Timing marks are the only code added to the integrated modules. Times in the two middle columns are separate medians in milliseconds. The last column takes the median difference within pairs, so it can differ from subtracting the two medians.

| Navigation and event | Serial | Integrated | Paired time saved |
|---|---:|---:|---:|
| XR650R at root, model installed | 6,846 | 6,702 | 195 ms |
| XR650R at root, ready | 7,859 | 7,604 | 329 ms |
| SX 125 build link in subdirectory, model installed | 6,936 | 6,850 | 89 ms |
| SX 125 build link in subdirectory, ready | 7,861 | 7,767 | 95 ms |

XR650R readiness improved in four of four pairs, by 99–616 ms. The SX 125 improved in three pairs by 42–179 ms and regressed in one by 220 ms. Its smaller gain is uncertain. Both versions used 30 requests up to readiness. The integrated version transferred about 0.2 kB extra. This test isolates request ordering on a slow connection and says little about an already cached visit or a particular phone.

## Request graph

Vite’s manifests show 30 cold requests for the selected bike on each base in all three builds. The HTML, scripts and styles total about 2.01 MB uncompressed for the XR650R and 1.97 MB for the SX 125. The local Brotli estimates are about 565 KB and 557 KB respectively. Paired adds 193 uncompressed bytes and Early bike adds 243, including the identical timing instrumentation in all builds.

## Compatibility checks

The isolated builds passed 27 browser compatibility checks. Save-Data, 2G and shot mode retained the serial waterfall. A valid explicit bike overrode a conflicting build code. A second bike replaced the initial selection while the first import was held. With the panel request held open, the Start key unlocked audio before garage readiness. The injected module failures retained the bike placeholder, disabled-panel state and legacy audio fallback. The configurator Node suite passed 1,302 checks and the SX 125 configurator test passed using the candidate source.

A no-transform run exposed a race before the first loading paint. The second bike committed while boot was still waiting for the initial selection. If the initial load returned through its stale-token check before the second bike committed, boot could miss the ready signal and leave Configure unavailable. The integrated version waits for the current model load and initializes the workshop for its winner. The no-transform deployment build passed all 12 probes. The two cancellation probes switched to the Tomos APN 6 before the first paint and after the token check. Both held the XR650R request until the Tomos model and configurator were ready, then released it and verified that the Tomos remained selected. Each probe requested each bike once.

## Reproduction

Compare the integrated loader with the serial one on both paths.

```sh
CHROME_SLOTS=1 GARAGE_REPEATS=4 node tools/perf/garage-waterfall.mjs --compare=0937247
```

Rebuild and compare the three variants using the original garage and configurator sources at `0937247`.

```sh
CHROME_SLOTS=1 node tools/perf/garage-waterfall.mjs --baseline=0937247 build/iteration-03/startup-parallel/replay
```

Verify a single production build from the current checkout without a Vite transform. The default base is `/`. The flag below checks the deployment subdirectory.

```sh
CHROME_SLOTS=1 node tools/perf/garage-waterfall.mjs --current --base=/motors3d/
```

The generated builds, source patches and per-navigation traces are under `build/iteration-03/startup-parallel`. Single-build mode checks functionality and records observed milestones in the browser. The timing comparison uses instrumentation in the builds.
