# Classic multi-cylinder voices

The same `buildVoice(id, specs)` supplies the AudioWorklet and ScriptProcessor paths. Both `fz6` and `f900xr` take their crank angles, 1 mm valve timing, limits, primary drive and gear ratios directly from `engineDef` in `src/audio/physical/bikes.js`. The caller supplies crank rpm, gear and clutch as usual. The 12 ms rpm smoother keeps the shaft phase continuous through shifts.

| Bike | Firing TDC by cylinder | Firing sequence | Intervals |
| --- | --- | --- | --- |
| Yamaha FZ6 S1 | 0°, 180°, 540°, 360° | 1, 2, 4, 3 | 180° each |
| BMW F 900 XR | 0°, 270° | 1, 2 | 270°, 450° |

The BMW left-first convention is estimated. Each TDC makes an individual burn or limiter-cut decision. Each exhaust opening reads its cylinder's stored pressure. Closed throttle above 2,200 rpm cuts fuel with a weak pumping pulse. Automatic overrun and kill pops, accelerator pump enrichment and shift clunks are disabled.

The schedule and two one-degree flow tables are built once when applying a voice. Only events crossed on a sample are processed. All cylinders share one waveguide, silencer, airbox and set of mechanical resonators. The primary lengths are estimates from `physical/networks-multi.js`. Their relative lengths broaden or sharpen the individual pulses. The FZ6 effective path includes the secondaries and its twin outlets are summed centrally. Runner frequencies approximate quarter-wave modes over 322 and 379 mm. Airbox, muffler, turbulence and layer gains are estimates. The full Engine Lab model retains the separate pipes, branch reflections and gas dynamics.

## Offline verification

Run `node tools/multi-voice-test.mjs`. At both 44.1 and 48 kHz, the test checks stereo samples, start, event timing to one sample, firing order, intake and exhaust counts, pitch through shifts, limiter cuts and overrun. It checks the actual waveform for the four's strong fourth cycle harmonic and the twin's suppression of that harmonic between the third and fifth.

| Loaded rpm | FZ6 burn pulses in one second | F 900 XR burn pulses in one second |
| --- | --- | --- |
| 6,000 | 200 | 100 |
| 4,200 | 140 | 70 |
| Redline | 467 at 14,000 | 150 at 9,000 |

The APN/A35, SM 610, SX 125 and Vitpilen voice tests passed. A separate deterministic comparison against the previous worklet (blob `d98bfd4`) gave bit-identical stereo samples for all ten earlier presets at both sample rates through 1,300, 5,200, 8,500, 3,900 and 0 rpm. Hardware timing and listening checks remain unverified.
