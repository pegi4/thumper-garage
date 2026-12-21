# APN 6 idle experiment

**Keep the current engine.** A stronger port jet scarcely changes the muffled idle.
Letting more jet noise radiate through the header wall makes individual firings
stand out, but adds excessive treble and new transient detections. No runtime
changes or recorded samples are needed for this experiment.

## Setup

This follows [calibration §23.6](CALIBRATION.md#236-still-open-ranked). Use the
local §23 free-crank jobs with the slide shut, 4 s warm-up, side microphone and
seeds 11 and 23. Fit only on HV (10 s). Reserve JH (10.5 s) and the two windows
from a single IU exhaust swap (original 5.9 s, MF Power proxy 7.7 s). The split
is by recording within this experiment. Prior calibrations used all four windows.

Compare raw mono averages without another codec pass. Band levels use Hann
windows of 200 ms, 50% overlap. Report both the 4–8 kHz share of 200 Hz–8 kHz
and its level relative to 60–200 Hz, since changing exhaust also changes bass.
These figures and the direct cycana phase tracker use a different measurement
chain from §23. Never compare absolute microphone and model gain.

## Fit at 48 kHz

Means across both seeds. Kurtosis covers 2–20 kHz. Jitter is the audio-derived
cycle-to-cycle period statistic in cycana, phase is mean circular spread of orders
2–4 after local alignment. Engine timing is measured separately from crank wraps.

| HV | Kurtosis | 4–8 kHz re bass, dB | Jitter, % | Phase, ° |
| --- | ---: | ---: | ---: | ---: |
| Recording | 10.11 | −13.77 | 9.97 | 127 |
| Stock control | 4.96 | −11.68 | 2.05 | 71 |
| Fired port jet ×2 | 4.92 | −11.74 | 2.39 | 72 |
| Fired port jet ×5 | 4.83 | −11.59 | 2.89 | 70 |
| Pilot memory | 4.88 | −11.46 | 2.30 | 71 |
| Wall | 5.08 | −9.76 | 2.03 | 71 |
| Soft wall | 6.45 | −6.86 | 2.00 | 71 |

- **Jet.** Scale the existing turbulent pressure entering the pipe on fired
  cycles only. Fade down between 200 and 230 rad/s and between zero and 4%
  throttle. The pipe feeds pressure back to mass flow. Even ×5 has very little
  effect on the target band.
- **Pilot memory.** Increase the pilot fuel draw's lag-one coefficient from
  0.7 to 0.9 at idle while preserving stationary variance. Crank period CV
  falls from 8.72/9.51% to 7.91/8.68%, despite slightly higher audio jitter.
  More persistent fuel delivery does not solve the timing gap.
- **Wall.** Use the fired jet's pre-noise pressure amplitude as a proxy for
  excitation of a radiating wall. Smooth the envelope with 0.55 ms attack
  and 2 ms decay, compress as A·p/(K+p), then drive the exhaust listener
  path with the same jet noise draw through a separate bandpass. The trial
  uses (A, K, centre) = (0.45 Pa, 100 Pa, 3100 Hz). Soft wall uses
  (0.54 Pa, 28 Pa, 2300 Hz), trading a lower centre for more sustained
  excitation. These are exploratory values. The model omits measured wall
  modes and spatial separation from the outlet.

## Validation

At 48 kHz the soft wall changes the following levels and burst statistics.
Each cell lists **recording / current / soft wall**.

| Recording | Kurtosis | 4–8 kHz re bass, dB | 4–8 kHz share, dB |
| --- | ---: | ---: | ---: |
| JH original | 3.43 / 5.01 / 6.49 | −17.50 / −11.76 / −6.87 | −23.83 / −13.42 / −10.23 |
| IU original | 8.16 / 4.85 / 6.20 | −12.60 / −11.82 / −7.04 | −11.73 / −13.38 / −10.27 |
| IU chamber | 12.47 / 4.97 / 6.34 | −7.93 / −2.54 / +2.34 | −9.12 / −14.03 / −10.67 |

The chamber benefits in share alone. The real swap raises share by 2.61 dB,
while the trial still lowers it by 0.40 dB. JH is a quiet-treble counterexample
to a universal burst target. The original muffler needs no broad brightening.

Across six held-out idle renders (48.2 seconds per rate and version), current
→ soft wall. Levels and CPU are equal-weight clip averages, peaks are stereo
maxima and event counts are totals.

| Rate | RMS dBFS | Peak FS | D1 | D9 | CPU time / audio time |
| --- | ---: | ---: | ---: | ---: | ---: |
| 44.1 kHz | −40.51 → −39.30 | .127 → .128 | 1 → 13 | 0 → 13 | 37.0 → 39.3% |
| 48 kHz | −40.41 → −39.23 | .131 → .130 | 0 → 12 | 0 → 7 | 39.5 → 41.2% |

D1 uses wrap times and a nominal 10 ms source delay. D9 counts impulsive
HF frames. These are warning flags, not proof of audible clicks. D3 found
zero sample steps in either channel or the mono average. No clipping or
non-finite samples. Crank wraps and firing flags match exactly in every soft
wall pair. Mean idle speed stays at 1710/1721 rpm and crank period CV at
8.66/8.36% (44.1/48). APN BT104 full throttle and A35 W3 idle at seed 11
match byte for byte at both rates. The CPU figures are single-pass Node
process measurements after warm-up, including logging. They are unsuitable
for predicting phone worklet budgets. No app, hardware or listening sign-off.

## Reproduction

Run from the root with NumPy and the ignored §23 archive in
`build/sound-allbikes/tomos-round2`, including its scripts and decoded windows.
The trial patches a temporary source copy. `stock` disables the experimental
gains in that copy for the fit, while `base` renders the unmodified model in
a separate process for validation.

```bash
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
p=research/sounds/scripts/apn_idle.py
d=build/iteration-03/apn-idle
nice -n 15 python3 "$p" fit 48000 stock jet2 jet5 memory wall soft
nice -n 15 python3 "$p" score build/sound-allbikes/tomos-round2/yt/apn6_idle*.wav "$d"/48000/*hv*.wav
for rate in 48000 44100; do
  nice -n 15 python3 "$p" test "$rate" soft
  nice -n 15 python3 "$p" test "$rate" base
  nice -n 15 node tools/apn-idle-test.mjs "$d"/"$rate"/*.wav
done
nice -n 15 python3 "$p" holdout
nice -n 15 python3 "$p" pairs
```

The scanner prints path, D3 steps, D1 events, D9 per second, HF crest and
kurtosis. It asserts finite samples below clipping, zero steps, matching
cycle logs and byte-identical control audio. D1 and D9 are observations
for reviewing failed experiments. `scores.json` and `holdout.json` hold
numeric results. `listen/` contains only synthesized 48 kHz seed-11 stereo
pairs with matched RMS, shared peak headroom and 20 ms endpoint fades.
The stock label means current software, including the chamber for IU MF.
