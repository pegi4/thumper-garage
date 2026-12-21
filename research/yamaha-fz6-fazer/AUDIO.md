# Stock FZ6-S workshop audio

Run `node tools/fz6-audio-test.mjs`. Each 13-second render uses EngineSim seed 288, the rider-loaded RollingRoad, SoundHub, PhysicalEngineSound and the physical processor in follow mode. The driver reproduces the workshop throttle smoothing and effective shift throttle. It supplies k-rate controls at the first 128-sample block on or after each display tick. It mocks the Web Audio transport and omits the DOM, mixer, ambience, visual messages and watchdog.

The electric start catches around 0.74 s. First gear engages at 2 s. The clutch slips during launch, briefly reaching the limiter. Full-load upshifts to second and third occur around 5.67 and 7.83 s. The drum reaches about 145 km/h. The clutch opens at 9 s. The test counts ignition decisions during the steady limiter hold from 10 to 12 s and rolls off at 12 s. Event tuples give the event, zero-based sample, seconds and engine rpm.

## Limiter

At 14,150 rpm the four has about 472 firing opportunities per second. Holding the last Boolean cut decision for a video frame made the sound skip entire groups of sparks. The FZ6 now reports the fraction of cuts in the last 16 opportunities, about 34 ms. A frame without a spark retains the same history. The physical model accumulates the requested fraction per independent spark, always cuts above the estimated limiter speed, and can credit up to one forced cut against future decisions. Lower quality tiers replay a physical cylinder's decision through phase clones. This approximates the cut rate. It cannot reconstruct exact individual ECU decisions.

| Sample rate / display Hz / listener / tier | Physics fires / total | Audio fires / total before → after | Longest consecutive cuts before → after | Last spark of longest old gap (s) |
| --- | --- | --- | --- | --- |
| 48 kHz / 60 / rear / high | 286/943 | 173/943 → 288/942 | 65 → 5 | 11.782792 |
| 44.1 kHz / 30 / rider / verylow | 285/943 | 36/236 → 72/236 | 23 → 4 | 10.399252 |
| 48 kHz / 120 / rear / low | 283/942 | 117/471 → 143/471 | 20 → 3 | 10.207583 |

The regression checks cut rate within three percentage points, fewer than 16 consecutive independent cuts, hard overrev protection and release on backoff. Physics-only cases cover 15, 240 and 960 Hz, including frames with zero opportunities. The audio checks found no D2 high-frequency impulses or D3 sample steps on either channel, no nonfinite samples or cylinder floors, and no added shift SFX. D2 reports the first sample of its detection frame. D3 reports the peak step sample.

## Headroom and device limits

The raw floating-point rear peaks were 0.396 and 0.408. At the rider listener, 5,355 channel samples reached or exceeded unit magnitude, starting at sample 113327 (2.569773 s), with peak 1.439 at sample 404964 (9.182857 s). Previously 4,157 channel samples reached that level with peak 1.446. This is upstream of the compressor, limiter, listener trim and final soft clipper. Preserve floating-point headroom through mixing and measure the speaker feed in a browser before drawing conclusions about audible clipping.

The worklet has about 2.67 ms at 48 kHz or 2.90 ms at 44.1 kHz per block. Lower tiers reduce cylinder solves while retaining pipe networks. An exhaust swap may run multiple networks. Automatic quality reduction waits through a three-second grace period and three consecutive hot stats reports. The separate SoundHub watchdog may fall back to Classic under sustained overload. Startup, tier changes and hot exhaust swaps merit live phone checks. This offline regression cannot detect deadline misses or verify perceived timbre against an original motorcycle.

## Browser output

Run `CHROME_SLOTS=1 node tools/fz6-audio-browser-test.mjs`. Desktop Chrome captured the stereo signal after the final soft clipper on the rider setting. The keyboard sequence included starting, launching, shifting, switching from full to reduced cylinder solves, holding the limiter, and rolling off. In the first verified run with the revised telemetry, 118 hot worklet frames received fractional commands, 81 indicated a cut, and limiter peaks reached 0.570 left and 0.568 right. Both channels had zero full-scale crossings, discontinuities detected by D2 or D3, nonfinite samples or measured gaps. The tap ends inside the browser's audio graph. It cannot detect later hardware underruns.

The rolling road in `node tools/dyno-test.mjs --bikes fz6` shifts at the 12,000 rpm peak-power point. Waiting for 13,750 rpm in fifth stalls the test because drag balances drive near 13,150 rpm in that gear. In sixth the drum settled at 235.9 km/h, with 0.06 dB standard deviation between 100 ms engine-level windows, zero ignition cuts, zero recorded gaps, and a 0.427 absolute peak. All 36 checks passed, including the absence of added shift sounds. These are simulation results. No matched recording of this exact motorcycle has been verified.
