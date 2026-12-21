# Tomos startup and loaded audio checks

## Knock heat release · 21 December 2026

The A35 tick at 0.329 s in the seed 17 exhaust recording led back to the pressure solver. At 48 kHz, about 0.326 s after the kick, a sample added 1.90 J of heat, the next removed 5.22 J and the following one added 1.90 J. The crankcase sound responds to the second difference of pressure. The resulting spike arrived at the listener after the acoustic travel time.

The solver used one variable for the progress of the normal flame and the end gas that burns rapidly during knock. It advanced that variable past the next point on the normal burn curve. Subtraction on the next step then reversed part of the reaction. We now track the normal flame separately. When knock begins, 90% of the remaining charge burns over the existing four-sample interval and 10% follows the continuing flame. Heat and burned mass advance together. The original ignition timing, knock detector, resonances, exhaust, mixer gain and speaker protection remain in place.

The [closed-cylinder test](../../tools/tomos-combustion-test.mjs) reconstructs the reaction from pressure, volume, wall heat loss and mass changes. It fails on the original code. The revised solver passed 24 cases covering a normal burn and early, middle and late knock at 44.1 and 48 kHz with one, two or three gas steps per sample. Only the single-step cases reconstruct individual heat increments exactly. The others check the net balance.

### Results

Each entry counts renders with at least one event in either channel. D2 flags an isolated burst of high-frequency energy. D3 flags an abrupt sample step. Thresholds stayed fixed. The same seed, listener, rate and control inputs were used on both sides.

| Bike and test | Pairs | D2 before | D2 after | D3 before | D3 after |
|---|---:|---:|---:|---:|---:|
| A35, original matrix | 48 | 40 | 28 | 8 | 0 |
| APN 6, original matrix | 48 | 0 | 0 | 0 | 0 |
| A35, additional starts | 96 | 46 | 42 | 6 | 0 |
| APN 6, additional starts | 96 | 31 | 31 | 0 | 0 |

The original matrix repeats four pre-roll durations per condition, so these rows are related measurements. Counting individual channel events, the pressure-driven mechanical signal contributed the most energy in 74 of the 78 original A35 D2 packets and the largest step in all eight D3 cases. Recombining the isolated signals reproduced both channels to within 5.1 × 10⁻⁸ of full scale. The optional `norough` probe mutes just this component and leaves ignition and cylinder peaks identical. With it muted, three of the original 48 A35 runs had D2 and none had D3. Muting the component in the game would also remove genuine mechanical sound.

The additional starts paired 24 different sound seeds with six listener positions. Each seed used one position and one pre-roll duration, both audio rates and both 30 and 60 Hz controls. The rolling road included first-kick starts and missed first kicks. None of these 384 original and corrected renders exceeded full scale. The follow-mode sound can still fire before the riding simulation catches. A separate attempt to synchronize the two improved timing but introduced new acoustic artifacts. It stays out of this change.

We also compared 160 paired warm runs of 45 seconds each across the two engines, both sample rates, five positions, two control rates and four noise seeds. The controller warmed up for seven seconds before the capture. Each run covered idle, full throttle through every gear, a steady hold and throttle release. Neither solver detected knock during these runs. The stereo output hashes matched for every pair, with no D2 or D3. This used the development version of the new solver, which calculates the slice on each knock step instead of storing it at onset. Both versions recorded 51 samples at or above 0.999 in 23 runs before the output mixer, peaking at 1.2033. That separate headroom concern needs checking after the live mix.

In 32 live browser drives all runs reached and held terminal speed, shifted, and released the throttle. One of 16 drives per version flagged an A35 cold-start D2. Neither version had a D3 or any D2 after startup. Five baseline drives and eight corrected drives flagged clock discontinuities. The separate counter registered the same first frame in all 13, with no sample errors across 40,339,328 counter samples. One run had both a clock flag and D2, leaving 10 baseline and eight corrected runs that passed every strict check. This small live sample does not establish a perceptual improvement. Physical speaker output and phone behavior remain unverified.

Run the numerical tests, or generate a paired diagnostic with and without the pressure signal. The second command selects a missed first kick independently of the noise seed.

```sh
node tools/tomos-combustion-test.mjs
node tools/tomos-start-probe.mjs --bike tomos_a35 --seed 12071 --drive-seed 30 --control-hz 30 --dur 1.6 --pre-sweep 0.247 --listeners rear --variants full,norough --out build/a35-second-kick
node --expose-gc tools/engine-lab-test.mjs --no-browser --only=T2
```

### Baseline investigation

The stock A35 has a repeatable transient during kick starting. There is also a separate timing problem in headless Chrome. The checks keep both findings visible. Neither finding by itself measures a listener's perception of the sound.

## What the tests measure

The [speaker test](../../tools/tomos-speaker-test.mjs) taps both channels after the garage protection stage. It records worklet and rolling-road telemetry, confirms idle, launches with real keyboard events and waits for a stable terminal speed before releasing the throttle. The APN 6 must shift through fourth gear and the A35 must engage its second centrifugal clutch. The D2 detector looks for a short high-frequency event at least 12 dB above its neighboring revolutions. D3 checks for a sample step at least six times the local 99.9th percentile. The test scans each ear separately and fails on a flagged event. It also checks the input shape and time stamps of each captured buffer.

The optional [counter](../../tools/audio-clock-worklet.mjs) runs on an independent, silent branch of the same audio context. It sends a repeating sequence of exactly representable integers on one channel and an offset sequence on the other. The observer counts missing, replayed and inconsistent samples separately from jumps of the browser clock. Offline controls inject a 128-sample replay, one duplicate sample, a five-sample skip and a single channel mismatch. The same observer runs with no engine in the [standalone control](../../tools/audio-clock-control.mjs).

## Stock results on 21 December 2026

The 24 main trials combined two bikes, rider and exhaust listeners, 44.1 and 48 kHz, and three runs per condition. All 24 completed the drive, reaching a rounded 47 km/h on the APN 6 and 46 km/h on the A35. Seventeen passed all checks.

- Four failed on timestamps alone. The speaker tap and the independent counter agreed on the first invalid frame in all four. Across the 24 trials, the counter saw five repeated time stamps, each with a subsequent forward correction of 128 frames. It observed **zero missing, repeated or inconsistent samples in 30,162,944 frames**. This covers the test signal inside the browser graph. The physical playback device is downstream of that graph.
- Three A35 exhaust runs had D2 events 0.34–0.57 s into cold start. One had a D3 step as well. The counter was clean in all three. No D2/D3 event was found during shifting, the terminal-speed hold or throttle release.
- Four additional rider runs checked the new cycle metadata. The two APN 6 runs again flagged a timestamp discontinuity with consecutive sample data. The 44.1 kHz A35 run flagged a D2 event at 0.523 s. The 48 kHz A35 run passed.

Two engine-free runs at 60 seconds each, 48 kHz at native speed and 44.1 kHz with 4× main-thread slowdown, had no anomalies. Those short runs cannot establish the cause of the loaded browser's clock correction.

At 1,500 rpm, an even-firing two-stroke single has a 40 ms firing interval. A four-stroke single has an 80 ms interval. The startup analyzer now accepts an explicit `cycleRevolutions` value of 1 or 2 and reports the mean interval for uneven firing. Older captures without this field retain their original four-stroke assumption in that analyzer. The Tomos speaker test uses one revolution directly for D2, including replay.

## Isolating the kick start

The [raw synthesis probe](../../tools/tomos-start-probe.mjs) uses the garage rolling road as the input to the physical engine. Its controls are updated at 60 Hz. Each variant reuses that drive. The kick event, ignition and kick torque can be isolated in a fresh engine instance. The controller's firing events and the acoustic model's successful sparks are recorded separately. A completed cycle is a different time from the spark that started it.

At seeds 17, 97 and 12648430, two sample rates, two listeners and four pre-roll durations, 40 of 48 unmodified A35 renders had D2 events. Eight also had D3 steps. None of the 48 full APN 6 renders had these flags. No A35 render with ignition disabled produced a flag. Setting kick torque to zero removed the D3 steps but left D2 flags in 31 of 48 A35 runs. These are related repeated measures, with four different pre-roll durations per condition. A silent or weakened engine is unsuitable as a fix.

At seed 17 and 48 kHz, the A35 controller reported its first firing at 0.262 s and 658 rpm. The corresponding physical audio engine first fired at 0.115 s and 1,762 rpm. It reached 2,958 rpm at its third firing, well before the controller caught. This timing warrants a separate test of how the kick mechanism follows the commanded crank speed.

## Commands

Run each browser command separately. The saved files stay under `build/`. A failed strict check still writes the data before returning an error.

```sh
node tools/audio-clock-test.mjs
node tools/startup-transients-test.mjs
CHROME_SLOTS=1 node tools/audio-clock-control.mjs --rate 44100 --seconds 60 --cpu 4 --out build/clock.json
CHROME_SLOTS=1 node tools/tomos-speaker-test.mjs --bike tomos_a35 --sample-rate 44100 --listener exhaust --clock --out build/stock-a35
node tools/tomos-speaker-test.mjs --bike tomos_a35 --sample-rate 44100 --listener exhaust --clock --replay build/stock-a35
node tools/startup-transients.mjs build/stock-a35
node tools/tomos-start-probe.mjs --bike tomos_a35 --seed 17 --listeners exhaust,onboard --out build/a35-17
```

The original main trials are under `build/iteration-05/clock-joined-set/`. Additional metadata trials are in `clock-final/` and raw controls in `cold-raw/` under the same directory.
