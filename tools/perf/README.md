# Terrain normal benchmark

Run `node tools/perf/compare-grid.mjs` from the repository root with Chrome, rustc and the [wasm32-unknown-unknown target](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html) installed. Only the benchmark needs Rust. The generated WebAssembly module and timing report stay in `build/grid-bench`.

The test uses the real terrain positions for both graphics levels, checks exact Float32 parity, and alternates execution order. Each path returns a fresh, independent buffer. The WebAssembly timings include copying input and output, with module compilation measured separately. Three warm-up rounds precede 21 measured rounds.

On 20 December 2026, Chrome 157 on fado with 4× CPU slowdown gave these medians.

| Grid | Existing JavaScript | Rust → WebAssembly |
| --- | ---: | ---: |
| 321 × 321 | 9.7 ms | 10.1 ms |
| 476 × 476 | 21.4 ms | 22.7 ms |

The 20,497-byte module took 0.9 ms to compile from memory. Leave the existing implementation in production for this step. This single test says little about an entire physics loop or a DSP pipeline that keeps its data in WebAssembly memory across frames.

## Ride entry and fixed-camera comparisons

Run `npm run worker:test -- tools/perf/ride-entry-profile.mjs before` on the baseline, then repeat with `after` on the candidate. Keep both generated builds together under `build/ride-entry`. Use the same chase camera and LOD threshold in both builds. The profiling plugin adds timing marks to the test builds only.

```sh
export CHROME_SLOTS=1 BIKES=tomos_apn6,xr650r
PROFILE=1 ROUNDS=5 CPU_RATES=4,1 node tools/perf/ride-entry.mjs before after
npm run -s worker:test -- tools/perf/ride-entry-report.mjs >build/ride-entry/report.md
for build in before after; do
  ENTRY_BUILD=$build QUALITY=low CPU=4 PROBES_ONLY=1 CANDIDATES= node tools/perf/ride-frame.mjs build/ride-entry
  ENTRY_BUILD=$build QUALITY=high CPU=1 PROBES_ONLY=1 CANDIDATES= node tools/perf/ride-frame.mjs build/ride-entry
done
```

Profile mode times a trusted tap in a fresh mobile browser context, checks the running engine worklet and holds the throttle through five seconds of rendered frames. CPU rate 1 selects High and rate 4 selects Low unless `QUALITY` is set. Each round reverses the order of the builds. The report measures main-thread submission and rendered-frame intervals. GPU timer samples and paired PNGs come from the separate fixed-camera run, with the simulation stopped and ride detail ready. A desktop GPU with CPU throttling does not establish phone performance.
