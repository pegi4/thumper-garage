# APN 6 stock silencer body trial

**Keep the stock silencer model.** The best tested setting gained less than 0.6 dB of bass-referenced 500–1000 Hz body at every held-out point. That band lost ground relative to 250–500 Hz at all three points. The existing volume and coupling settings therefore offer little evidence of a shared rider and dyno fix.

The stock APN 6 model is short of 500–1000 Hz body in rider-camera and fixed-dyno recordings. The dyno also has a 1–2 kHz deficit. Previous calibration found a similar deficit even after the ground path was corrected, while the overall sound-level gap between stock and straight pipes was already too small. A broadband exhaust increase could make the latter discrepancy worse. [Calibration §§20.2, 21.3–21.4 and 23.6](CALIBRATION.md)

This trial changes the stock can's existing side-volume junction. In the model, annular volume sets acoustic compliance and a normalized resistance controls its coupling to the core. Increasing that resistance can lighten the shunt loading where the volume takes appreciable acoustic flow. It leaves the nominal through-flow restriction of the perforation and tail orifice unchanged, though reflected pressure waves can still change torque. The change is limited to the APN stock option. The APN shared table, nonstock options, A35, and listener code retain their baseline settings.

The explored volume was 0.12–0.25 L, against the 0.20 L estimate. A 55 mm can with a 16 mm tube over about 120 mm leaves an annulus of about 0.26 L before allowances for the hardware. The bounds represent an effective volume, since the communicating portion and deposits are unknown. Normalized resistance was varied from 0.3 to 0.9 around the stock 0.6. These are exploratory resistance bounds. The trial varied one parameter at a time.

The conductance model does not resolve an array of individual perforations. This test addresses the existing shunt model and its chosen volume and resistance range. Actual baffle placement, tail dimensions and transmission loss would need separate measurements.

## Calibration and checks

The training window was the eight-second third-gear rider pull `bt81`, using seeds 11 and 23. Fit error is the RMS error in three dB ratios. These compare 500–1000 Hz and 1–2 kHz with 250–500 Hz, and 500–1000 Hz with 2–4 kHz. None uses the camera's bass band to choose a setting. Across the four parameter changes, the most favorable result came from resistance 0.9.

| Change | Training RMS error | 500–1000 Hz re 60–200 Hz | 500–1000 Hz re 250–500 Hz | 500–1000 Hz re 2–4 kHz |
|---|---:|---:|---:|---:|
| Recording | — | +7.72 | +6.10 | +13.88 |
| Stock | 7.06 | +1.30 | +4.86 | +2.91 |
| Volume 0.12 L | 7.07 | +1.08 | +4.50 | +2.79 |
| Volume 0.25 L | 7.05 | +1.54 | +5.10 | +3.03 |
| Resistance 0.3 | 7.29 | +0.79 | +5.68 | +2.91 |
| Resistance 0.9 | 6.93 | +1.74 | +4.53 | +2.98 |

Validation uses two other rider pulls and a separate fixed dyno microphone in a garage. The rider windows share a camera with unknown filtering and wind response. Ratios relative to neighboring bands help identify a change that comes from the denominator. Model and references use 48 kHz mono downmixes, 8,000-sample Hann windows with 50% overlap, and a 250 ms lead-in exclusion.

The acceptance check requires a reduction of at least 1 dB in the bass-referenced body error across all held-out pulls, with the body maintaining its level relative to 250–500 Hz. The 1–2 kHz and 2–4 kHz errors may increase by at most 0.5 dB. An overall WOT gain of 1 dB at most limits the effect on the already compressed stock-to-straight loudness gap. Warm idle is allowed ±100 rpm and ±1 dB in the measured bands and total level. The mechanical guards allow ±3% torque and power at fixed crank speeds, ±1 km/h top speed and at most 5% or 0.3 s acceleration-time difference, whichever is larger. The audio guard checks for zero D3 steps, nonfinite sample values and clips, and no increase in total D9 detections per render across left, right and mono. These are screening thresholds for this trial.

The torque sweep uses the physical audio engine in follow mode. Its free-crank mode and the existing four-speed Engine Lab rolling-road scenario drive the simulated acceleration and top speed. That scenario exercises throttle closure, shifts and coast-down. The app's separate ride physics are outside this model comparison.

## Held-out results

The table gives stock → trial, with the recording in parentheses. Model values average the two seeds in dB. The changes in the upper and lower neighboring bands are comparable to the nominal 500–1000 Hz gain.

| Point | 500–1000 Hz re bass | 500–1000 Hz re 250–500 Hz | 1–2 kHz re bass | 2–4 kHz re bass |
|---|---:|---:|---:|---:|
| Rider 4th gear bt104 | +2.11 → +2.49 (+2.80) | +3.87 → +3.53 (+3.57) | +0.35 → +0.51 (−4.54) | −1.27 → −0.98 (−11.32) |
| Rider 3rd gear bt161 | −0.23 → −0.08 (+6.55) | +7.19 → +6.57 (+4.67) | −2.13 → −1.99 (−2.22) | −2.98 → −2.72 (−6.35) |
| Fixed dyno rk2 | −0.88 → −0.29 (+6.17) | +1.94 → +1.77 (+3.64) | +0.92 → +1.35 (+6.79) | −0.58 → −0.01 (+1.76) |

Bass denotes 60–200 Hz. At the dyno the trial still falls 6.46 dB short in 500–1000 Hz and 5.44 dB short in 1–2 kHz. Relative to 2–4 kHz, the 500–1000 Hz band changes by +0.08, −0.11 and +0.02 dB in table order.

All three handheld idle checks passed. Mean simulated idle speed increased by 2.5–5.5 rpm and the largest measured band change was 0.24 dB. The 17 nonstock APN and A35 compiled exhaust records matched byte for byte. Six representative control renders also matched exactly, covering the APN 15 SLC, the APN chamber, and the stock A35.

| Mechanical guard | Seed 11 stock → trial | Seed 23 stock → trial |
|---|---:|---:|
| 3500 rpm torque | 2.391 → 2.384 Nm | 2.352 → 2.346 Nm |
| 5000 rpm power | 1.445 → 1.442 kW | 1.426 → 1.424 kW |
| Time to 40 km/h after launch | 12.531 → 12.576 s | 12.443 → 12.459 s |
| Peak speed in four-speed roll | 47.200 → 47.194 km/h | 47.243 → 47.246 km/h |

Across 3500, 5000, 6000 and 6500 rpm, the torque and power changes were at most 0.27%. The largest acceleration-time change at 20, 35 or 40 km/h was 0.046 s. The audio checks covered 20 renders and two rolling-road scenarios per version. All had zero D3 steps, clips and nonfinite samples. Stock had one left-channel D9 detection on roll seed 23. The trial retained that detection and added one in mono on roll seed 11, so it also failed the click guard. The largest raw sample was 0.6363 stock and 0.7490 trial, both in fixed-dyno renders.

## Reproduce

From the repository root, run `nice -n 15 python3 research/sounds/scripts/apn_body.py` with NumPy, Node, FFmpeg and the local [calibration §23](CALIBRATION.md#23-tomos-round-2-the-apn-6-against-its-own-youtube-recordings-tomos-round2-2026-12-18) archive in `build/sound-allbikes/tomos-round2`. Builds and artifact checks are sequential and use temporary source copies. The recordings are only read for measurement. Outputs, including the synthesized A/B pairs and result JSON files, go to the ignored path `build/iteration-03/apn-body`.

The eight verified `*_pair.wav` files are four-second clips with a half-second silent gap, matched to −23 LUFS with a highest true peak of −7.0 dBTP. The identities are in `key.json`. The spectral comparisons and screening verdicts are in `train.json`, `scores.json`, and `gates.json`. Each render subdirectory contains its `mechanics.json`. Human listening remains pending.
