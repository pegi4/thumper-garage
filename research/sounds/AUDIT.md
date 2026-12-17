# Audio audit: the current synthesized EngineSound (Dec 2026)

Scope: `src/audio/engine-sound.js`, `src/audio/thumper.worklet.js` (`ThumperSynth`), `src/audio/voices.js`,
`tools/audio-{render,analyze,test}.mjs`, `tools/audio-scenarios.js`, `audio-samples/*.wav`.
No file under `src/audio` was edited. Everything was re-rendered with the project's own tools, then analysed
with additional scripts kept in the scratchpad (see "Reproduce" at the end).

**Verdict in one line.** The *plumbing* is production quality: API, unlock, worklet with fallback, tests,
SFX and environment layers. The *engine voice* is a well-made perceptual synth with correct timing and some good
physics ideas. However, its source strength and its exhaust "system" are hand-tuned EQ knobs, not geometry. Because of that it
cannot answer the user's question, "what does it sound like with an Akrapovič?". The output stage also
squashes and normalises loudness, which hides exactly the differences the user wants to hear.

---

## 1. What was run and verified

| Check | Tool | Result |
|---|---|---|
| Re-render all 5 bikes × 7 scenarios (Node, core synth only) | `node tools/audio-render.mjs --png` | OK, 0 NaN, 0 clipped samples, 30–39× real time |
| Full browser test (AudioWorklet and master chain in OfflineAudioContext; ScriptProcessor fallback; live context smoke) | `node tools/audio-test.mjs --wav <scratch>` (Chrome 'new' headless) | **ALL AUDIO CHECKS PASSED** |
| Reproducibility of `audio-samples/*.wav` | bitwise diff of the regenerated 20 WAVs vs the committed ones | **identical** (fixed seed 0xC0FFEE) — the committed samples are current |
| Firing-frequency, harmonic, duty-cycle, jitter analysis | scratch `an.py` (numpy) | below |
| Pre-softclip headroom, layer solo levels, throttle range, abrupt-event clicks, CPU | scratch `stress.mjs`, driving `ThumperSynth` directly; a scratch copy was instrumented only for the pre-clip counters | below |

### 1.1 Firing frequency vs rpm: correct
Autocorrelation of the energy envelope (the project's `firingPeriod`, Chrome render):

| rpm | expected (rpm/120) | measured, all 5 bikes |
|---|---|---|
| idle 1300–1500 | 10.83–12.5 Hz | −1.7 … +2.5 % (idle is *deliberately* irregular) |
| 2500 | 20.83 | −0.1 … −0.2 % |
| 4000 | 33.33 | −0.1 … −0.2 % |
| 5500 | 45.83 | −0.4 … −0.6 % |

The mean cycle period is kept at exactly 120/rpm, even with intra-cycle crank-speed modulation (`_updateRateNorm`).
Cycle-peak picking at idle gives a mean period within 0.2–1.2 % of theory.

### 1.2 Idle character: good, the strongest part of the current synth
| bike (idle rpm) | period CV | pulse-amplitude CV | duty above −10 dB / −20 dB re median pulse peak | inter-pulse floor | crest factor |
|---|---|---|---|---|---|
| XR650R (1400) | 3.3 % | 26 % | 17 % / 39 % | −43 dB | 10.2 |
| XR650L (1300) | 2.2 % | 23 % | 15 % / 53 % | −30 dB | 7.6 |
| XT600 (1300) | 3.2 % | 27 % | 18 % / 54 % | −31 dB | 8.2 |
| DR650SE (1500) | 1.2 % | 19 % | 16 % / 42 % | −34 dB | 6.0 |
| NX650 (1300) | 2.8 % | 26 % | 13 % / 50 % | −31 dB | 8.1 |

These numbers mean distinct pulses with real silence between them, cycle-to-cycle combustion variation, occasional lazy
cycles (6 % × lope), slow idle hunting, and an intra-cycle crank speed-up after each firing. That matches known
carburetted big-single behaviour, and the waveform shows clean "pop … pop" separation.
Air-cooled bikes ring with block/fin modes for about 15 ms *before* each blowdown, because combustion knock at TDC arrives
about 130° crank before EVO. This is physically right, and audible as a fizz on the XR650L/XT600/DR.

### 1.3 Harmonic structure
Power in ±¼·f0 bands around k·f0 (k = firing order), normalised to the strongest:

* Idle: the strongest order is k ≈ 6–12 (≈ 65–140 Hz, the silencer "boom" peak at 82–105 Hz). k = 2…4 are 5–13 dB lower,
  and k = 1 (11 Hz) is −24…−31 dB. Half-orders are almost as strong as the harmonics (−12…+1 dB), and only 46–89 % of the energy is
  harmonic. This is the effect of the lope, and it is good.
* Under load (2500–5500 rpm): the strongest order falls to k = 2–6. **96–100 % of the energy is harmonic**, half-orders sit at
  −18…−27 dB, and pulse-amplitude CV is only 3–14 %.
* Spectral centroid under load: DR650SE ≈ 130 Hz, XT600 ≈ 160–190 Hz, XR650R ≈ 340–440 Hz. The low-order dominance is
  consistent with the literature: exhaust radiation of a single is dominated by the first firing harmonics
  ([arXiv 1901.07206](https://pdf.arxiv.org/pdf/1901.07206); see also [Honda R&D Technical Review 22-2](https://global.honda/en/technical-review/PDF/022-2/22-2_158e.pdf),
  [SAE 2002-32-1813](https://saemobilus.sae.org/content/2002-32-1813/)).
* The header waveguide carves fixed comb notches into the harmonic series, for example XR650R at 5500 rpm, where k = 6 and k = 12 are about 20 dB
  down. Harmonics sweep through fixed notches as rpm changes. That is real pipe physics, but with one undamped
  quarter-wave pipe and nothing else it is exaggerated, and it reads as "phasey".

### 1.4 Clipping, gain staging, and the master chain
No output sample clips (0 samples ≥ 0.999), because the synth soft-clips internally and then goes through compressor and limiter.
The instrumented copy shows what happens *before* the internal soft-clip (ceiling 0.92, cubic knee):

| scenario | XR650R pre-clip peak | % samples > 0 dBFS pre-clip | others (XR650L/XT600/DR/NX) |
|---|---|---|---|
| idle | −3 dB | 0 | −7…−13 dB, 0 % |
| rev | **+11.9 dB** | 1.3 % (0.03 % hard-saturated) | +1.4…+6.5 dB, 0.1–2.7 % |
| decel | +11.5 dB | 1.4 % | +1.1…+5.7 dB, 0.2–4.4 % |
| ride | **+12.3 dB** | 2.6 % | +2.7…+4.9 dB, 0.3–4.6 % |

After that, the WebAudio chain applies a compressor (−16 dB threshold, 3.5:1) and a brick-wall limiter at −2.5 dB.
In Chrome **every bike's rev scenario peaks at exactly −3.8 dBFS**, and the rev RMS spread across bikes is only 2.2 dB
(−16.4…−18.6 dB). On top of that, `voices.js` gives each bike a `gain` trim (DR650SE 1.5, XR650R 1.0) so that
all bikes come out about equally loud.

Consequence: **loudness is normalised away.** In reality an open XR650R is much louder than a stock DR650SE.
An aftermarket silencer changes level as much as it changes timbre, so this mixing would hide the
"Akrapovič difference". The soft-clip also flattens the blowdown peaks of the loud bikes by up to 12 dB, removing punch and
adding odd-order distortion. That is the main reason the XR650R "rev" sounds dense rather than barky.

### 1.5 Clicks on rpm ramps and abrupt events
* Sweep ramps (project metric): click score 1.2–1.7, level step per two cycles ≤ 4.1 dB → **no clicks** (pass < 4 / < 6).
* Stress cases (score = largest sample jump around the event ÷ 99.9th percentile jump; a value of about 1.5 is normal):
  rpm step 1500→6000: 1.54 · shift drop 6800→4600: 1.53 · throttle snap 0→1: 1.49 · ignition off at 5000: 1.50 ·
  limiter bounce: 1.30 · voice swap XR650R→DR650SE: 1.55 → all clean, because rpm is smoothed over 12 ms and the pulses are
  continuous-state.
* **Click found: voice swap into the twin-pipe NX650 (score 5.27).** Switching `pipes` from 1 to 2 halves the source fed into pipe 1 in
  one sample and starts pipe 2 from a cold state. It only matters when `setBike` is called while the engine is running.
* The electric-start scenarios score 6.4–9.0 overall. The maximum is at t = 0.417 s, which is the deliberate solenoid "clack"
  transient (`misc.trigger(3200 Hz)`). It is intended, not a bug.

### 1.6 CPU cost
* Node, one voice, 48 kHz, 128-frame quanta at 4000 rpm with wind and tyre layers active: 122 µs (XR650R) to 173 µs (NX650, two pipes)
  per quantum = **4.6–6.5 % of the 2.67 ms render budget** (15–22× real time). This is cheap.
* Chrome OfflineAudioContext including the convolver and compressors: 6 s idle renders in 270–330 ms, 13 s ride in 640–730 ms (about 20× real time).
* The ScriptProcessor fallback (1024-frame buffer) works, but it runs on the main thread and adds about 23 ms of latency.

---

## 2. What sounds fake, and why (code-level causes)

1. **Too periodic and too clean under load.** Above about 2500 rpm the output is 96–100 % harmonic, with 3–14 % amplitude variation.
   Combustion variation is reduced to ±4 % away from idle (`lope·(0.04+0.16·idleF)`), and the only broadband components are
   pulse-gated `turbulence` noise and intake hiss. A real silencer adds broadband flow noise, which grows steeply with gas velocity, plus
   shell and packing noise. Result: a slightly "electronic buzz" quality at constant throttle.
   *To be confirmed against real recordings (§4).*
2. **The source is not physical.** Blowdown is two critically-damped `t·e^(−t/τ)` pulses whose amplitude is a hand curve,
   `P = 0.22 + 0.78·thr^0.75·(…)`. It does not depend on cylinder pressure at EVO, compression ratio, volumetric efficiency vs rpm, or
   exhaust valve area/lift. Bore, stroke, CR, valve sizes and cam timing from `research/*/service-data.json` are essentially
   unused. Only bore (block-mode frequencies), cc (√ gain) and EX lift (bark) touch the voice. Valve events use one generic timing
   for every bike (EVO 50° BBDC, EVC 22° ATDC, IVO 22° BTDC, IVC 36° ABDC). The service manuals give XR650R IVO 15° BTDC / EVO 45° BBDC / EVC 15° ATDC,
   and XR650L/NX650 IVO 5° BTDC / IVC 40° ABDC / EVO 45° BBDC / EVC 5° ATDC.
3. **The "silencer" is an EQ preset.** It is a 2-stage low-pass, a broad shelf cut, a boom peak and a tail peak (all biquads), then a
   high-pass, then differentiation scaled by `openness`. There is no chamber volume, perforated core, absorptive packing, outlet diameter or
   end cap. A different exhaust can only be faked by inventing new knob values. Nothing can predict "how it changes".
4. **Exhaust geometry is guessed.** `headerLen` is 0.86–1.12 m per preset, not taken from the bike, and there is no header diameter,
   no 2-into-1 collector (XR650L/XT600 have twin ports merging into one pipe), no muffler inlet/outlet tube.
   The NX650 2-into-2 is modelled as two waveguides with different lengths, which is good.
5. **Intake honk resonance is probably about 2× too high.** `airboxHz` is 170–210 Hz with Q 5. A Helmholtz estimate for an
   8–10 L airbox with a ~50 mm × 100 mm snorkel gives about 80–100 Hz (estimate ± 40 %, tag `estimated`). The runner resonance at 560 Hz is
   plausible. Level balance is good, though: intake is about 14 dB under the exhaust at idle and about equal to it at WOT (XR650R 6000 rpm:
   exhaust −12.5 dB, intake −12 dB), which matches the rider-seat experience of big singles.
6. **Loudness is normalised** (see §1.4). The per-bike `gain`, the soft-clip, the compressor and the limiter together make an open XR650R and a stock DR650SE land within about 2 dB.
7. **Throttle range is plausible but untested against reality.** At 4000 rpm, throttle 0 → 1 gives +11 dB (XR650R) to +19 dB (DR650SE).
   Overrun is random weak cycles (P = 0.05–0.17, 30 % skipped) plus probabilistic pops, which is a believable approximation.
8. **No listener model.** There is one fixed "mic" mix: exhaust panned slightly right, intake left, mechanical centred. There is no rider-vs-bystander
   position, no distance/air absorption, and no Doppler or directivity in ride mode.
9. **Audio is not phase-locked to the sim.** The synth integrates its own crank phasor from the `rpm` AudioParam (k-rate, about 60 Hz
   updates). `EngineSim.crankAngle` and `fired` are not used, so visual crank and piston motion and audible firing are not synchronised.
   A physical engine should own, or receive, the crank phase.
10. Minor: one shared white-noise sample feeds most layers (turbulence, hiss, cam, crack, gravel, left wind), so they are correlated.
    `applyVoice` changes filter and delay coefficients without cross-fading (this causes the NX650 swap click).

## 3. What is good and should be KEPT in the new physical engine

**Keep as-is (contract and infrastructure):**
* `EngineSound` public API exactly as in ARCHITECTURE.md (`unlock/setBike/playStart/playStop/update/sfx/setVolume/setMuted`),
  plus the additive extras (`constructor({forceFallback, seed})`, `unlock(existingCtx)` for offline rendering, `setEnvironment`,
  `dispose`, `output`, `mode`). `main.js` and `ride.js` already depend on it.
* Unlock and lifecycle logic: synchronous `resume()` inside the gesture (Safari), a pending-message queue while the worklet loads,
  visibility/mute → gain ramp → `suspend()` after 150 ms, auto-resume throttled to once per second, and `dispose`.
* Allocation-free `update()` with clamping and NaN guards, and AudioParam writes deduplicated by last value.
* Architecture: one **self-contained core module** usable as AudioWorklet, as a ScriptProcessor fallback, and in Node
  (offline render and tests). Control-rate sub-blocks (32 samples) and one-pole smoothing of all controls.
* Test tooling: `tools/audio-test.mjs` (real Chrome OfflineAudioContext, fallback, live smoke), `audio-render.mjs`,
  `audio-analyze.mjs` (`firingPeriod`, `clickScore`, `rampContinuity`, `spectrumBands`, spectrogram PNG) and `audio-scenarios.js`
  (with the real `EngineSim` adapter). Extend them; do not replace them. Seeded deterministic RNG makes renders bit-reproducible.

**Keep the subsystems (move them out of the engine voice into separate layers or modules):**
* SFX: `shift`, `neutral`, `clutch`, `land`, `skid`, `backfire`, `horn`, `kill`. These are modal and noise-burst one-shots and sound fine.
* Starter and kick sequences: electric starter (commutator buzz, reduction whine, solenoid clack, pinion retract), kick lever
  clank and return, 3-kick retry, decompressor puff while cranking, compression-braked run-down with the final rock-back thump.
* Mechanical layer: valve-seating ticks at the real valve events, cam-chain whirr, block and fin modes (cooling-type scaled),
  primary and gearbox whine from tooth counts and ratios, clutch-basket rattle at idle in neutral.
* Environment: wind (∝ speed²), knobby-tyre hum and gravel crackle, the garage/outdoor convolver reverb.
* Behaviour logic worth porting into the physical model: idle lope statistics (§1.2 numbers are a good target), intra-cycle crank-speed
  fluctuation ∝ 1/flywheel, accelerator-pump squirt, overrun burble and pop probability vs rpm and "overrun heat", limiter cut
  with random refire pops, kill-switch afterfire, and exhaust-gas temperature → speed of sound (480–640 m/s, physically right).
* Stereo concept: intake and starter left, exhaust right, and NX650 twin silencers panned L/R.

**Replace or rework:**
* Exhaust source: blowdown mass-flow from cylinder pressure at EVO, computed from a 0-D cylinder model (bore, stroke, CR, cam timing, valve
  diameters, throttle → VE), instead of the hand `P` curve.
* Exhaust system: header (length and diameter), optional 2-into-1 collector, and a muffler as parametric
  acoustic elements (expansion and reflective chambers, perforated core with absorptive packing, inlet/outlet tubes, tail-pipe
  radiation). The parameters become the configurator's "exhaust" choice: stock, open, Akrapovič-style absorptive and so on. Plus broadband flow noise
  that scales with gas velocity.
* Intake: airbox as a real Helmholtz element from its volume and snorkel geometry, plus throttle-dependent carb hiss.
* Gain staging: one **calibrated** gain from model pressure to dBFS that is shared by all bikes and exhausts, so a louder exhaust *is* louder.
  Leave at least 12 dB of headroom in the core, remove the in-core soft-clip from the normal operating range, and keep the limiter only as a
  safety. The compressor ratio should be ≤ 2:1, or the compressor should be removed. Delete per-bike loudness trims.
* `setBike`/exhaust swap: cross-fade old and new voice states (≈ 50 ms) to avoid the 1→2-pipe click.
* Optionally accept `crankAngle`/`fired` from `EngineSim`, so that sound, piston animation and the firing light share one phase.

## 4. Gaps and what still needs real-world data
* `research/sounds/analysis/` did not exist when this audit finished, so there was **no comparison against real recordings**.
  Every "fake" judgement above is based on known acoustics plus the objective numbers. The figures to compare first, once
  recordings are analysed with the same `an.py` metrics, are: idle period CV and amplitude CV, duty above −20 dB, harmonic share
  and half-order level under load, spectral centroid at 4000 rpm, WOT-vs-closed level difference, and the absolute level differences between bikes.
* Exhaust header OD/ID, muffler volumes and airbox volume are not in the research data (estimates are needed, tagged ±).
* No listening test was done (headless environment). All judgements are objective metrics and waveform/spectrogram inspection.
* Homologation stationary-noise figures (dB(A) at a given rpm) per bike were not collected. They would anchor the calibrated gain and the
  stock-vs-aftermarket level deltas.

## Reproduce
Scratch: `/tmp/claude-1000/-home-pegi4-Documents-motors3d/b0829ebb-abfb-4ef7-a4f6-25b1ddb1abe2/scratchpad/audio-audit/`
* `node tools/audio-render.mjs --out <scratch>/render --png` (35 renders and spectrograms)
* `node tools/audio-test.mjs --wav <scratch>/chrome --png <scratch>/chrome-png` (log: `chrome-test.log`)
* `python3 -I scripts/an.py <wav> <rpm> <t0> <t1>`: cycle and harmonic metrics
* `node scripts/stress.mjs`: saturation, layer solo, throttle range, click stress, CPU (results: `stress.json`;
  stress WAVs: `stress/`). It uses `patched/thumper.worklet.js`, a copy of the core with pre-clip counters added. The project file is untouched.
* `python3 -I scripts/wavepng.py out.png <wav>:<t0>:<t1> …`: waveform strips (`waves.png`)
