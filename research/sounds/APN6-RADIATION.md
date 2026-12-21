# APN 6 pressure-driven cover radiation

**Keep this as a listening candidate.** A forced structural mode restores a substantial part of the missing crank-synchronous sound on two third-gear pulls. Fourth gear gets too much body, while the dyno's 1–2 kHz deficit grows. The real microphones disagree enough that one universal gain would be hard to justify.

## Experiment

The baseline is a fresh render after the flow reversal fix (3cd840b). In [the earlier bearing screen trial](APN6-RIDER.md), a broad reduction in bearing radiation thinned the 500–1000 Hz band. This time the question is how much of that band should be **synchronous with the crank**. All four recorded pulls have more energy repeating at the same crank angles than the current simulation, including the garage dyno with a separate microphone.

For each pull, integrate the interpolated RPM trace to turns, resample at 256 points per turn and fold eight consecutive turns at a time. Sum squared magnitudes of the complex mean of orders 5–10, divided by the summed mean squared magnitudes. This retains phase within a group while tolerating an arbitrary initial crank angle and slower drift between groups. Independent noise alone would yield about 1/8. The order range spans 500–1000 Hz at 6000 rpm and moves with engine speed. Model phase uses the rendered 128-sample control log, recordings use the archived speed estimates. There is no common TDC marker. Trace jitter, speed tracking lag and changing propagation phase can lower the fraction.

The temporary model drives one damped bending mode from piston area times cylinder minus crankcase pressure. A bilinear biquad gives acceleration response s²/(s² + ωs/Q + ω²), prewarped to 780 Hz at 48 kHz, Q = 3. It feeds the existing case point before cooling, listener and ground transfers. There is no feedback into the rotating assembly or extra random draw. A light cover with effective area 0.015 m² and modal mass 0.15 kg would have a compact-source coefficient ρA/(4πmr) near 0.0095 Pa/N at one metre for unit participation. The tested −0.004 Pa/N implies substantial participation with opposite polarity to the defined axial force. Force transmission, modal shape, radiation efficiency, dimensions and polarity are hypotheses. The cover is only approximately compact at this frequency.

A second change represents rising bearing preload limiting rattle. Multiply the bearing path by (1 + (rpm/2700)⁴)^(−1/8). This changes the high-speed impact amplitude law from linear to square root while leaving the impact times alone. Its shape and transition speed are estimates.

The exploratory gain trials used bt81 and handheld idle HV at seed 11. The other recording baselines were visible during diagnosis. Holdouts here refer to points excluded from parameter trials. Positive gains 0.0015, 0.003 and 0.005 Pa/N produced −0.57, +0.29 and +2.31 dB of body at bt81. Reversing the polarity at 0.003 gave +3.53 dB. The final −0.004 is an intermediate magnitude with that polarity. This sensitivity makes the assumed source location and phase important.

## Results

Each cell gives recording / current / trial, or current / trial for synthetic-only points. Model values average seeds 11 and 23. Levels in dB relative to 60–200 Hz use the same mono 48 kHz, 8000-point Hann windows, half overlap and 250 ms exclusion as the bearing screen trial. Full-throttle renders replay each recording's speed trace. Side and helmet use the bt104 trace.

| Point | 500–1000 Hz | 1–2 kHz | 2–4 kHz | Synchronous fraction |
|---|---:|---:|---:|---:|
| bt81 third, fit | 7.72 / 1.43 / 4.81 | 0.03 / 0.10 / −0.88 | −6.16 / −1.64 / −2.55 | .82 / .46 / .73 |
| bt161 third | 6.55 / −0.16 / 3.30 | −2.22 / −2.12 / −3.11 | −6.35 / −3.01 / −3.76 | .77 / .48 / .71 |
| bt104 fourth | 2.80 / 2.17 / 5.63 | −4.54 / 0.31 / −0.96 | −11.32 / −1.39 / −2.28 | .66 / .47 / .74 |
| rk2 dyno | 6.17 / −0.93 / 1.02 | 6.79 / 0.74 / −0.12 | 1.76 / −0.70 / −1.25 | .86 / .48 / .65 |
| Side | −0.22 / 3.11 | 0.69 / −1.20 | 0.83 / −1.03 | .53 / .73 |
| Helmet | 1.66 / 5.34 | −0.31 / −1.69 | −7.00 / −8.34 | .45 / .75 |
| HV idle | −8.30 / −4.05 / −4.16 | −11.41 / −3.96 / −4.12 | −5.05 / −6.38 / −6.57 | — |
| IU original idle | −7.08 / −4.24 / −4.35 | −9.52 / −4.09 / −4.25 | −9.29 / −6.29 / −6.48 | — |
| JH idle | 3.91 / −4.02 / −4.13 | −0.43 / −4.00 / −4.16 | −6.99 / −6.40 / −6.59 | — |

At bt81 seed 11 the bearing change alone drops body from +1.47 to −0.10 dB and raises synchronous fraction from .44 to .55. Adding the cover brings those to +4.86 dB and .72. Body relative to 2–4 kHz gains over 4 dB across all rider pulls. However the 2–4 kHz slope relative to 1–2 kHz actually flattens slightly on each. The 200 Hz–8 kHz centroid at bt161 falls from 1679 to 1316 Hz, still far above 683 Hz recorded. Dyno moves from 1559 to 1341 Hz against 1602 Hz recorded. The next discriminator would be simultaneous case vibration and side/rider recordings with a crank reference. The three rider pulls share an unknown camera transfer.

Warm free-crank idle at closed slide changed by at most 0.29 dB across the tabulated bands and overall mono RMS, including rider and helmet idle. WOT mono RMS changed by +0.53 to +0.80 dB for the three camera pulls, −0.34 dB at the dyno and +1.08 dB under the helmet. Crank and control logs and event counts match exactly on all 24 jobs. Each version repeats bt104 seed 11 byte for byte.

## Separating the force source from the gain

The second experiment changed two things. The drive force included the reciprocating inertia of the piston as well as gas pressure. The gain magnitude also doubled, from 0.004 to 0.008 Pa/N. Crossing these choices while holding the 780 Hz mode, Q of 3, negative polarity and bearing transfer constant showed that **almost all of the extra 500–1000 Hz energy came from the gain**.

The table gives the difference in level between 500–1000 Hz and 60–200 Hz, in dB. The load columns include the piston inertia term. The pressure columns use only gas pressure. Each simulated point averages seeds 11 and 23. The first third-gear point was used for initial exploration. The other three pulls were reserved for comparison.

| Operating point | Recording | Stock | Pressure | Load | Pressure ×2 | Load ×2 |
|---|---:|---:|---:|---:|---:|---:|
| Third gear bt81 | 7.72 | 1.43 | 4.81 | 4.08 | 9.32 | 7.82 |
| Third gear bt161 | 6.55 | −0.16 | 3.30 | 2.98 | 7.52 | 6.89 |
| Fourth gear bt104 | 2.80 | 2.17 | 5.63 | 4.87 | 9.74 | 8.18 |
| Stationary dyno rk2 | 6.17 | −0.93 | 1.02 | −0.33 | 4.95 | 2.25 |

The ratio alone disguises which band changed. At fixed gain, adding piston inertia moved the absolute 500–1000 Hz level by less than 0.01 dB across all four pulls. At double gain it raised 60–200 Hz by 0.63 dB in bt161, 1.56 dB in bt104 and 2.71 dB on the dyno. Doubling the pressure gain alone raised the absolute 500–1000 Hz level by 3.96, 3.46 and 3.22 dB respectively. The improved third-gear ratio came with a 5.38 dB overshoot in fourth gear and a 3.92 dB shortfall on the dyno. Keep stock while the microphone positions, engine load and structural response remain uncertain.

The absolute levels use 8,000-sample Hann windows at 48 kHz, half overlap and 250 ms of settling, with squared window energy normalization. They measure digital samples, without an acoustic pressure calibration. In each of seven variants, all 24 cases reproduced the stock controls and mechanical logs, and the repeated fourth-gear trace was byte-identical. All 24 stock and all 24 pressure renders also matched the earlier files. Each variant had zero D3 steps and the same single D9 flag in the helmet idle mono mix. The two additional variants remove the bearing taper for comparison.

Run `python3 research/sounds/scripts/apn_load_path.py` with the local calibration inputs. The script reuses the recorded metrics in the earlier report when present. It keeps generated sound and traces under `build/iteration-05/load-path/`. Use `--score-only` to check a completed run again.

## Reproduction and listening

From the repository root run `nice -n 15 python3 research/sounds/scripts/apn_radiation.py` with NumPy, Node, FFmpeg and the local [§23 archive](CALIBRATION.md) under `build/sound-allbikes/tomos-round2`. Runs are sequential with one numerical thread. The script patches temporary source copies. Measurements use archived recordings only as references. All outputs live under `build/iteration-04/apn-radiation`. See `baseline.json`, `train.json`, `scores.json` and `scan.json`.

Try `wot_bt161_s11.wav`, `wot_bt104_s11.wav`, `wot_rk2_s11.wav` and `idle_hv_s11.wav`. Check for a fixed pitch when revs change and for excessive ringing on throttle. The 19 synthetic pairs each contain two four-second excerpts with 20 ms endpoint fades and a half-second silent gap. They are matched to −23 LUFS with a highest pre-quantization true peak of −6.6 dBTP. See `key.json` for identities. Human listening and phone performance remain unverified.

The artifact guard passed on 199.8 seconds per version. Left, right and mono had zero D3 steps, with zero nonfinite or clipped samples. The only D9 warning in each version was one in the mono helmet idle at seed 23. The side-to-helmet switching test had none. The scanner rejects any increase per channel and job.

## Blind player

Run `python3 research/sounds/scripts/apn_listen.py --trial cover` after the paired renders to generate `build/iteration-04/apn-radiation/listen.html`. Use `--all --out build/iteration-04/apn-radiation/listen-all.html` for all 19 pairs. The shorter version plays one seed per position. A and B have matched levels. Both are simulations. The browser keeps votes and notes locally and reveals each identity after the last vote. The cover model changes the idle slightly, so its idle pairs participate in the vote. The separate film trial still contains identical idle controls.

The offline player test, `CHROME_SLOTS=1 node tools/apn-listening-test.mjs`, exercises audio, notes, voting, reload, reveal and reset. Additional paths after the command select other generated trials. This verifies playback and scoring only. No human vote is inferred.
