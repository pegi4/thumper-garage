# Terrain normal benchmark

Run `node tools/perf/compare-grid.mjs` from the repository root with Chrome, rustc and the [wasm32-unknown-unknown target](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html) installed. Only the benchmark needs Rust. The generated WebAssembly module and timing report stay in `build/grid-bench`.

The test uses the real terrain positions for both graphics levels, checks exact Float32 parity, and alternates execution order. Each path returns a fresh, independent buffer. The WebAssembly timings include copying input and output, with module compilation measured separately. Three warm-up rounds precede 21 measured rounds.

On 20 December 2026, Chrome 157 on fado with 4× CPU slowdown gave these medians.

| Grid | Existing JavaScript | Rust → WebAssembly |
| --- | ---: | ---: |
| 321 × 321 | 9.7 ms | 10.1 ms |
| 476 × 476 | 21.4 ms | 22.7 ms |

The 20,497-byte module took 0.9 ms to compile from memory. Leave the existing implementation in production for this step. This single test says little about an entire physics loop or a DSP pipeline that keeps its data in WebAssembly memory across frames.
