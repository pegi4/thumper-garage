# APN 6 rider-position bearing radiation

**Keep the stock rider sound.** The extra screen reduced 2–4 kHz levels on both held-out pulls, thinned their already weak 500–1000 Hz body, and flattened the upper-mid slope on one of them. The screen also darkened the synthetic rider idle by about 6 dB in the same upper band.

This offline trial tests whether the seat and rider attenuate the bearing-driven part of crankcase radiation at a listener above the bike. The prior [APN 6 trial](APN6-TRIAL.md) found that longer bearing impacts softened the rider sound and worsened the fixed dyno match. This trial applies a separate radiation transfer while preserving the original impacts, force envelope, modal bank, and noise streams.

The screen blends the original bearing signal with two cascaded low-pass poles. The mix has unity DC gain and up to 90% attenuation in amplitude well above the poles. The weight rises smoothly with height 0.6–0.9 m above the case and tapers across the edges of the existing rider footprint. It applies to the bearing contribution before that contribution goes through the stock listener's direct, ground, and room paths. This approximates a screen shared by paths that reach the rider from below. The experiment uses a single bearing-radiation point and a common transfer for the reflected paths. The attenuation and geometry bounds are estimates. At the handheld and fixed dyno microphones the additional mix is zero. A 35 ms slew bounds the rate of change when switching listeners.

The only fitting window was 106–114 s from the stock fourth-gear pull `bt104`, simulated with seed 11. The search compared per-pole frequencies of 800, 1200, and 1700 Hz. It minimized the squared errors of 2–4 kHz relative to each of 500–1000 Hz and 1–2 kHz. The search selected 1700 Hz. In the training render that reduced 2–4 kHz by 3.16 dB relative to 60–200 Hz, at the cost of 1.00 dB in the 500–1000 Hz band. The 2–4 kHz slope relative to 1–2 kHz moved just 0.37 dB toward the recording.

## Validation

The measurements use a 48 kHz mono downmix, 8,000-sample Hann windows with 50% overlap, and a 250 ms lead-in exclusion. Each model column averages the two seeds in dB. The three recorded rider windows share one camera with unknown filtering and wind response. The alternate normalization to 1–2 kHz lets us check the slope without relying on that camera's bass response. The helmet and unhelmeted rider idles have no matched recordings.

| Point | RPM | 500–1000 Hz re bass, stock → screen (recording) | 2–4 kHz re bass, stock → screen (recording) | 2–4 kHz re 1–2 kHz, stock → screen (recording) |
|---|---:|---:|---:|---:|
| Rider camera bt104 | 6090 | +2.11 → +1.13 (+2.80) | −1.27 → −4.44 (−11.32) | −1.62 → −1.96 (−6.78) |
| Rider camera bt81, held out | 5990 | +1.30 → +0.10 (+7.72) | −1.61 → −4.78 (−6.16) | −1.72 → −1.91 (−6.19) |
| Rider camera bt161, held out | 5016 | −0.23 → −1.48 (+6.55) | −2.98 → −5.31 (−6.35) | −0.85 → −0.13 (−4.13) |
| Fixed dyno rk2 | 6375 | −0.88 → −0.88 (+6.17) | −0.58 → −0.58 (+1.76) | −1.50 → −1.50 (−5.03) |
| Rider camera geometry, synthetic idle | 1710 | +1.38 → +0.63 | −3.77 → −9.71 | −3.63 → −7.43 |
| Helmet preset, synthetic WOT | 6090 | +1.61 → +0.45 | −6.95 → −10.81 | −6.70 → −7.69 |
| Helmet preset, synthetic idle | 1710 | +1.38 → +0.67 | −8.50 → −14.07 | −8.02 → −11.50 |

Bass denotes 60–200 Hz. At the two held-out rider pulls, the coefficient of variation across the first four tracked orders moved from 1.06 to 1.02 and from 1.27 to 1.26. The recordings were 0.65 and 0.68. These estimates use power within ±12 Hz of each RPM-tracked engine order. The 200–8,000 Hz centroid moved from 1540 to 1422 Hz at bt81 (recording 703 Hz), and 1688 to 1687 Hz at bt161 (recording 683 Hz). The broad screen still leaves most of the spectral discrepancy on both pulls.

All six handheld idle renders and both dyno renders matched stock WAVs byte for byte. The repeated WOT seed matched the original render byte for byte in each version. Crank-speed and throttle traces, cycle counts, misfires, knocks, and afterfires matched for all 22 render jobs. One WOT job switches side → helmet → side → helmet during the run, using the existing listener fade.

The repository artifact scan covered 184 seconds per version. Both had zero D3 steps, nonfinite samples, and clips, with a highest raw stereo sample of 0.6363. The stock version had zero D9 detections. The screen registered one D9 detection on helmet idle seed 23. The switch job had zero D3 and D9 detections in either version. Human listening and live phone performance remain unverified.

## Reproduce and listen

From the repository root, run `python3 research/sounds/scripts/apn_rider.py` with NumPy, Node, FFmpeg, and the local [calibration §23](CALIBRATION.md#23-tomos-round-2-the-apn-6-against-its-own-youtube-recordings-tomos-round2-2026-12-18) archive under `build/sound-allbikes/tomos-round2`. The script reads the local recordings for metrics and renders a temporary copy of the synth. All outputs go into the ignored directory `build/iteration-03/apn-rider`. It runs the renderer and artifact scan sequentially, with one thread per numerical library.

Listen to `wot_bt81_s11.wav`, `wot_bt161_s11.wav`, `wot_helmet_s11.wav`, and `idle_helmet_s11.wav`. Each of the 15 paired WAVs contains two synthesized four-second clips separated by half a second. The clips have 20 ms endpoint fades, gains matched to −23 LUFS, and a maximum true peak of −5.9 dBTP. The dyno pairs are identical controls. Use `key.json` afterward to identify the versions. The order reverses with seed 23. `train.json`, `scores.json`, and `artifacts.log` hold the measurement detail.
