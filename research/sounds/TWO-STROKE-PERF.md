# Two-stroke worklet timing

The APN 6 trace uses the production processor with a Node host, high quality, stereo, 128 frames per call, 48 kHz and k-rate controls refreshed at 60 Hz. A warm engine idles for one second at 1,500 rpm, accelerates for two seconds and holds 6,500 rpm for two seconds. Each process starts with cold JavaScript code. Configuration and control setup are outside the timed interval.

Node 24.22.3 on a Ryzen 7 3800X, four serial processes per version in ABBA ABBA order. Values are medians across the first trace of each process and across the last three traces of each process respectively. The second trace is excluded from steady state because a fresh engine can still trigger optimization. Times in microseconds per block.

| Trace | Mean before → after | p95 before → after | Blocks over 2.667 ms before → after |
| --- | ---: | ---: | ---: |
| First 5 seconds | 545 → 461.5 | 1514.5 → 776.5 | 60 → 18 |
| First idle | 893.5 → 724.5 | 2969 → 1683 | 31.5 → 12.5 |
| First acceleration | 564.5 → 461.5 | 2505.5 → 1083.5 | 31.5 → 5 |
| First sustained high rpm | 351.5 → 327 | 409 → 363 | 0 → 0 |
| Steady 5 seconds | 335 → 326 | 387 → 374 | 0 → 0 |

First-trace late counts ranged from 54–76 before and 16–19 after. The main improvement is during warmup. The small steady difference may vary with system load. These measurements cover the processor alone. A phone browser and its audio buffers, scheduling and other work can change the audible result. Device dropout counts remain unverified.

## Why these changes

The baseline CPU profile placed the 35,010-byte V8 bytecode function `_step` first by self samples, followed by `t2ShockRead`. V8 logged repeated deoptimizations of `_step` including insufficient branch feedback. Separating gas exchange, waveguides, mechanical synthesis and listener processing limits the code affected when a new branch becomes active. One per-engine Float64 buffer carries the four pipe outputs. The shell still reads the original graph on the sample that promotes a new exhaust.

The pipe read reuses segment masks and shared pressure limits. Reverse orifice flow skips a redundant pressure division. The fixed bore factor moves to configuration. The solver iteration counts, quality tiers, filter normalization, noise streams and tuning are unchanged.

## Reproduce from the repository root

Use two isolated module trees with the same config inputs. The check compares SHA-256 over all Float32 bytes for each channel independently and includes cycle counts. Cases cover 44.1 and 48 kHz, APN 6 and A35 stock/rear, chamber/rider, no-baffle/side with live chamber swap, plus D7 chamber at up to 11,500 rpm. The initial propagation delay can produce silent blocks, so the non-silence assertion begins after 20 ms. All blocks enter the hashes.

```bash
set -e
d=build/iteration-04/t2-perf
mkdir -p "$d/base" "$d/new"
for file in model.js multicyl.js engine.worklet.js twostroke.js; do
  git show "3cd840b:src/audio/physical/$file" > "$d/base/$file"
  cp "src/audio/physical/$file" "$d/new/$file"
done
for tree in base new; do
  node tools/perf/twostroke.mjs "$d/$tree" check > "$d/$tree.sha"
done
diff -u "$d/base.sha" "$d/new.sha"
node tools/engine-continuity-test.mjs
node tools/engine-lab-test.mjs --quick --only=T2
for run in base1 new1 new2 base2 base3 new3 new4 base4; do
  node tools/perf/twostroke.mjs "$d/${run%?}" > "$d/$run.log"
done
```

All 28 channel hashes and 14 cycle counts matched 3cd840b. The continuity test passed both rates (worst junction second differences 3.42 and 3.34 against a limit of 5). The quick T2 mechanics suite passed, including APN 6 at 47.2 km/h through four gears and A35 at 44.4 km/h.
