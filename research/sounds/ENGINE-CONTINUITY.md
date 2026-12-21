# Two-stroke exhaust noise continuity

The APN 6 has two exhaust junction noise sources whose filter frequencies track gas speed. When flow reverses, frequency can fall to the filter floor within one sample. Normalizing the output by the inverse square root of frequency then boosts energy stored at the previous frequency. Normalizing the incoming noise instead preserves the fixed-frequency response and lets the filter state decay without a gain jump. The same filter serves the other two-stroke jets and fan. No preset, combustion rule, or mechanical impact changed.

## Reproduce

Run `node tools/engine-continuity-test.mjs` and `node tools/engine-lab-test.mjs --quick --no-browser --only=T2`.

Garage (`src/ui/engine.js`) and Ride (`src/sim/ride.js`) send effective throttle through SoundHub. PhysicalEngineSound writes k-rate AudioParams. The test starts at those parameters, using the real worklet processor on a Node host. It drives a warm stock APN 6 with rear listener and seed 0xC0FFEE, 60 Hz updates and 128-frame blocks. The nine-second stress trace pulls from 3000 to 6400 rpm, cuts throttle for 100 ms through third to fourth, pulls from 5000 to 6500 rpm, then holds there at 13.5 m/s. This synthetic trace independently controls RPM and speed. The separate T2 rolling-road test reached 47.2 km/h through four gears.

## Results

Peak absolute second difference across the two normalized junction noise sources, before injection into the pipe. Each cell gives original → fixed. The regression ceiling of 5 separates the observed ranges across both rates for this seeded trace.

| Rate | Third gear | Shift | Fourth gear | Sustained |
|---|---:|---:|---:|---:|
| 44.1 kHz | 16.58 → 3.17 | 11.15 → 2.28 | 19.47 → 3.13 | 16.98 → 3.42 |
| 48 kHz | 11.77 → 2.96 | 15.64 → 2.78 | 18.16 → 3.13 | 11.95 → 3.34 |

Both versions completed 893 cycles at each rate. Stereo RMS moved from 0.02980 to 0.02981 and 0.03046 to 0.03049 respectively. No silent or invalid blocks. The change in peak source excursion is much larger than the change in overall level.

A separate local check ran the old filter in parallel with independent state on the same inputs during the fixed render. Replacing just the single junction sample with the largest old versus new discrepancy with its old value produced a stereo peak difference of 0.0060 at 44.1 kHz and 0.0082 at 48 kHz in the following 10 ms. This isolates propagation to the rear listener without subtracting two long, diverging engine simulations.

These are offline measurements before master processing. They establish a source of impulses and its contribution to the output. Listening on the affected device is still needed to identify any remaining ticks or missed audio deadlines.

## Rolling-road cross-check

An independent replay used the garage's EngineSim and RollingRoad controls, including clutch engagement, effective throttle during shifts, and the same k-rate worklet inputs for both builds. The comparison used the engine at `84d2473` and an isolated copy with only the filter fix. Each 45-second run included two seconds at warm idle, acceleration to top speed, and four seconds of coast-down. The APN 6 ran through all four gears and the A35 shifted automatically. Both bikes ran with rear and side listeners at 48 kHz and a rider listener at 44.1 kHz. Six more A35 rider seeds checked for intermittent events after a mono warning.

Across 540 seconds per build, there were no clips, invalid samples or D3 steps. The D9 high-frequency detector flagged 6 → 3 events on the left channel, 3 → 3 on the right and 5 → 5 on the mono mix. All of these flags were on A35 rider runs. Some seeds had more flags after the change. The three channels describe the same events from different perspectives and their counts must not be added as independent observations. This check supports the filter correction but does not demonstrate a perceptual improvement. The local replay script, raw renders and measurements are in `build/iteration-04/sound-qa/`.
