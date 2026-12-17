# Top-speed "weird sound" on the garage rolling road (label: topspeed-sound)

User report: "if I speed up to the maximum speed, at the end of maximum speed there is some weird sound".
Their screenshot was the garage rolling road with the "Kick-start only" hint, so the bike was the **XR650R**.

## What happens at top speed, per bike (rolling road, Rider load, WOT in 5th)

| bike | top speed | rpm at top speed | limiter | regime |
|---|---|---|---|---|
| xr650r | 153–154 km/h | 7790–7875 | 8000 (soft cut from 7800) | **limiter-bound**: 157 km/h at the limiter, and the engine still has spare power there |
| xr650l | 157.3 | 6440–6480 | 7500 | drag-limited, steady |
| xt600 | 157.7 | 6255–6300 | 7500 | drag-limited, steady |
| dr650se | 156.6 | 6625–6660 | 7800 | drag-limited, steady |
| nx650 | 157.6 | 6445–6480 | 7500 | drag-limited, steady |

(The Tomos and friends' bikes are Engine Lab only (`LAB_ENGINES`), so the rolling road can't run them.)

This matches the real bikes. The XR650R (14/48 sprockets, 5th 1.115) reaches 8000 rpm at 157 km/h. Holding that
speed takes about 33 kW at the wheel, while the engine gives about 37 kW at 8000 rpm. So a real XR650R hits its
CDI limiter in 5th: the ignition cuts the sparks the drag doesn't need (about 1 cycle in 5). It would only be
drag-limited if CdA were about 0.83 m², which is not realistic. The other four bikes run out of power at
6250–6650 rpm, well below their limiters, so they settle at a steady rpm with a steady sound. The rpm creeps up to
that point smoothly and doesn't hunt: the last 10 s change by less than 1.5 rpm per frame.

## Root cause: the sound latched the limiter cut and cut twice as many cycles as the physics

`src/audio/physical/model.js:883-884` (with the same code in `multicyl.js:975-976`), before the fix:

```js
const limiterOn = c.limiter > 0 || rpm > this.limiterRpm;
if (limiterOn) this.limitCut = true; else if (rpm < this.limiterRpm - 180) this.limitCut = false;
```

- The latch is how a free-mode model limits its own revs: cut at the limiter, fire again 180 rpm lower.
- In **follow** mode (the app), EngineSim already decides which cycles are cut. Its soft cut randomly skips
  cycles between `limiter − 200` and the limiter (`src/sim/engine-sim.js:225-233`), and its rpm carries the result.
- At the XR650R's top speed EngineSim sits at 7800–7870 rpm, which is inside the latch band (above 7820). Every
  one-frame cut from EngineSim therefore held the sound's cut until the rpm happened to fall below 7820.

Measured on the live app (headless Chrome, real keys, audio tapped after the hub's soft clipper, `capture.mjs`):

| | physics cut duty | sound cut duty |
|---|---|---|
| before | 17.8 % | **34.3 %** (gears), 31.4 % (early shift: physics 14.8 %) |
| after | 18.0 % | 18.7 % (gears), 14.7 % (early shift) |

Offline replay of a headless EngineSim + RollingRoad control stream through the real model (`simlog.mjs` +
`replay.mjs`, 26.7 s at top speed, sparks instrumented):

| | cut sparks | longest run of consecutive cut cycles |
|---|---|---|
| before | 40.5 % (physics 19.2 %) | **83 cycles = 1.3 s** of motoring at full throttle and full speed (also 71, 32, 24, 18 …) |
| after | 19.1 % | 4 |

So the user heard a random sputter. Every so often the combustion dropped out completely for up to 1.3 s, and the
engine became a smooth motoring buzz while the speedo stayed at 154 km/h. See `spec-xr650r-top-before.png` (the
dead spell is the stretch of smooth, striation-free bands) against `spec-xr650r-top-after.png`, and the live
pair `spec-live-xr650r-top-{before,after}.png`. Listen: `offline-xr650r-top-{before,after}.wav` and
`live-xr650r-top-{before,after}.wav`. Level stutter of the engine voice (SD of the 100 ms RMS over 6 s windows):
0.67–1.00 dB before, 0.38–0.51 dB after. The four drag-limited bikes measure 0.13–0.21 dB.

I ruled the other candidates out, with evidence:
- worklet CPU stays at or below 17 % of the block budget, so there is no underrun crackle;
- no NaN, no clipping (peak −3 to −5 dBFS);
- no rpm or speed oscillation (dyno equilibrium smooth for all bikes; the XR650R's ±40 rpm is the limiter itself);
- no sample loop in the engine sound;
- the doppler / delay stage is off in the garage (`setSpatial(null)`, `main.js:510`);
- the model's own speed² wind is −35 dB under the engine (measured exactly by zeroing only the wind filters).

## Fix (shared audio, minimal)

`model.js` / `multicyl.js` `_control`: the 180 rpm release now applies **only in free mode**. In follow mode the
model follows the physics' flag as it is:

```js
if (limiterOn) this.limitCut = true; else if (this.mode !== 'free' || rpm < this.limiterRpm - 180) this.limitCut = false;
```

- Free mode (Engine Lab, renders, the `rev` scenario's limiter bounce) is unchanged.
- **Standard sample set:** 90 WAVs (5 singles × their `SAMPLE_EXHAUSTS` × idle, rev, decel, start, sweep)
  rendered with the original code (`oldtree/`) and the fixed code (`samples-before/`, `samples-after/`) are
  **byte-identical, 90/90**. (Rendered at 22:45. The two-stroke workflow's later shared-audio edits to `model.js`, such
  as `lineBoxMean` at 23:06, are not part of this comparison. On the tree that includes them, the XR650R dyno
  check still passes: `dyno-final/`, 20.0 % / 20.0 %, 0.48 dB.) Their follow-mode scenarios never get a limiter flag, and free mode keeps the latch.
- **Garage free rev into the limiter (neutral, WOT, EngineSim):** the bounce stays. The sound cuts 73.4 % of
  sparks after the fix against 75.9 % before; EngineSim cuts 69.4 %.
- The ride uses the same EngineSim flag. In the ride the sound now cuts the cycles the physics cuts, where it used
  to cut extra ones while the rpm stayed within 180 rpm of the limiter.

**Two-stroke workflow:** `twostroke.js:540` has the same latch (250 rpm release). I didn't touch it because it's
yours. The Tomos bikes run in free mode in the Engine Lab, where the latch is right. If a Tomos ever runs in
follow mode under a physics limiter, apply the same `this.mode !== 'free'` guard.

## Also fixed (dyno only): no wind on a rolling road

The ride overhaul (uncommitted) raised the hub's ride layers by about 21 dB, including the helmet-wind roar
(0.37 Hz gusts). The garage sent the drum speed as road speed, so a bike standing still in the room got a gusting
wind at −21 dB under the engine. There's no air moving past a bike on rollers. Changes:
- `src/ui/engine.js` sends `airSpeed: 0` with the drum frame;
- `src/ui/sound-hub.js` `Ambience.set` uses `f.airSpeed` for the wind when it's given, and the road speed otherwise.
  The ride doesn't send it, so the ride is unchanged.

The tyre-on-drum hum stays, because that noise is real. The ride layers at top speed measure −27.7 dBFS before
and −29.6 after: the 20–400 Hz bands drop 5–6 dB and the hum band is unchanged.

## Open, not fixed (not mine / needs calibration): for the sound and sim owners

1. **EngineSim's limiter is a random soft cut** (`engine-sim.js:225-229`). Each cycle in the 200 rpm band is cut
   with probability (rpm − soft)/200, so at top speed the pattern is random: runs of 1–4 cuts at irregular
   intervals. A CDI hard cut with a small hysteresis would give an almost regular pattern instead (fire ×4–5, cut
   ×1, i.e. a steady "limiter buzz"). A real carburettor single with a CDI behaves like the hard cut. The fix belongs in
   `src/sim/engine-sim.js`, which the ride workflow owns. The sound already follows whatever pattern EngineSim
   produces.
2. **An ignition-cut cycle at WOT radiates louder than a fired one** in the physical model. I held a cut in
   follow mode (`cutlevel.mjs`):
   - XR650R: output +2.4 dB at 7800 rpm, +0.3 at 6000, +1.2 at 4000;
   - DR650SE: +1.0 at 7600;
   - exhaust source +0.8 to +3.1 dB.

   The cylinder side is right: p at EVO is 4.52 bar fired against 0.89 bar cut, and EGT is 1364 K against 435 K
   (`cutdiag.mjs`). The likely cause is the port coupling `ch.Z[0] * (md / ch.rho[0])` (`model.js:1018, 1156`).
   It converts the mass flow to volume velocity with the pipe density at the slowly smoothed `Tport` (≈ 900 K),
   which overstates the cold, dense motoring charge pushed out on the exhaust stroke by about T_pipe/T_gas ≈ 2×.
   On a real engine a cut cycle is much quieter on the exhaust: there's no blowdown.
   - Effect here: each limiter cut at the XR650R's top speed is a missing blowdown (−9 dB in that quarter cycle)
     followed by about 0.75 cycle that's +3 to +7 dB louder. That's still not a gap.
   - Fixing it changes every fired cycle as well, because hot gas is then under-stated the other way. That means
     recalibrating everything, so it's documented here and not changed.
   - The afterfire model isn't the cause: the same +7 dB appears with `popScale: 0`.

## Test

`tools/dyno-test.mjs` now holds WOT in top gear until the speed settles, then records 7 s (`--topRec`) from the
hub's final stage and from the engine voice (inner trim node). It logs EngineSim's `_cut` against the worklet's
`limitCut` (viz frame [36]) on every hub update, and checks:
- **drag-limited bikes:** rpm range under 90 over the hold, and no ignition cut in the physics or the sound;
- **limiter-bound bikes:** the sound's cut duty is between 0.6× and 1.35× the physics' (± 2 %);
- **all bikes:** engine-voice 100 ms level SD under 0.6 dB;
- **output:** no NaN, no clipping, no dropped recorder blocks (dropped blocks alone only warn).

It writes `<bike>-topspeed.wav/.png`.

The check against the **original** model (`oldtree/`, `dyno-oldmodel/results.json`) fails, as it should: XR650R
cut duty 34.7 % against 19.3 % physics, stutter 0.79 dB.

With the fix, all five bikes pass: 154/155, with one WARN for 2 recorder gaps on the xt600. The XR650R has
19.3 % / 19.3 %, 0.47 dB; the others 0.0 %, 0.13–0.21 dB. Runs are in `dyno/results.json`.

`tools/audio-test.mjs`: ALL AUDIO CHECKS PASSED (`audio-test.log`).

`tools/engine-lab-test.mjs` (`engine-lab-test.log`): everything passes except one check, the FZ6 AudioWorklet CPU
budget (29–31 % against 22 %). It's a timing check, and the machine load average was 10–19 during the run. The
**original** code fails it the same way at the same time (30.2 %, `oldtree/`), so the change didn't cause it: the
fix only adds one boolean per control block.

## Files in build/topspeed-sound/
- `capture.mjs`: live capture (real keys, output and ride-layer taps, per-frame log). `before/`, `after-model/`,
  `after/` hold WAV, log and spectrogram per bike and scenario, plus `summary.json`.
- `eq.mjs`: headless top-speed equilibrium per bike and load.
- `simlog.mjs` + `replay.mjs` (`--orig` uses `orig-src/`, the pre-fix model): deterministic offline A/B with
  spark logs. `sim/` holds the results.
- `ana.mjs`, `epoch.mjs`, `cmpwav.mjs`, `win.mjs`, `winlive.mjs`, `corrlab.mjs`, `bandlab.mjs`, `cutlevel.mjs`,
  `cutdiag.mjs`: the analyses quoted above.
- `orig/`: the original `model.js` and `multicyl.js`. `oldtree/`: the app with the original model, for the fail check.
