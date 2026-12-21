# Tomos startup and loaded audio checks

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
