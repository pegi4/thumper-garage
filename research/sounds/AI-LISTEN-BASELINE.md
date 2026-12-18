# AI-listener baseline: what makes each bike sound synthetic (ai-listen-baseline, 2026-12-18)

**Purpose.** This is a "before" snapshot for the next sound round. For every voiced bike it gives the top 3 reasons the
render sounds synthetic next to a real recording at the same operating point, with evidence. The evidence has three
parts: the AI listener's consensus tells, the psychoacoustic and cycle metrics measured against the real-vs-real
spread, and the spectrograms. It ends with a fix list ranked by how many bikes each shared-model change would help.

**Sources.**

- AI run: `build/ai-listen/baseline/`, with `report.md`, `report.json`, `calls/` and `clips/`.
- Spectrograms: `build/ai-listen/baseline-spec/spectrograms/<key>__spec.png`. They show the render on top and the real
  recording below, 0–8 kHz, after the same clip chain.
- Metrics:
  - `research/sounds/yt/analysis/psy-gap.json` (`PSY-METRICS.md`);
  - `research/sounds/yt/analysis/model-gap.json`;
  - new: `research/sounds/yt/analysis/ai-listen-baseline-metrics.json`, from
    `research/sounds/scripts/ai-listen/baseline_extra.py`.

Everything in `build/` is local and gitignored. The spectrograms of YouTube clips stay local with the audio.

**Renders used.** `build/yt-index-renders/`, rendered 2026-12-17 23:29. These are the same files that `psy-gap.json`
measured, so all the evidence refers to one sound. Two source files changed after that render:

- `bikes.js` at 00:33.
- `twostroke.js` is being rebuilt. The three Tomos bikes are therefore a **before** snapshot of the old 2-stroke model.

Re-render with `--rerender` after the next round to compare.

## 1. Run and spend

```
node tools/ai-listen.mjs --idx 00,01,03,05,06,07,09,10,11,13,14,16,17,19,21,22,24,25,26,28,29,31,32,33,34,35,37 \
  --controls extended --repeats 2 --control-repeats 3 --budget 3.0 --concurrency 3 --run baseline
node tools/ai-listen.mjs --idx <same> --spectrogram --controls none --run baseline-spec      # free
```

**Settings.**

- Model `google/gemini-4-carbon`, `concat` layout (the tool's default, provisional; `AI-LISTENER.md` §10.4).
- 27 render/real pairs, 2 repeats × both orders each.
- 8 known-answer controls × 3 repeats × both orders. The controls were built from the NX650 idle pair: realreal, self,
  clicks, resonance, pitch, hiss, lowpass and highpass.
- 156 calls in total, all of them valid.

**Pairs.** Each bike has its idle point plus one load point, picked from `model-gap.json` / `idx_spec.json` so that the
exhaust and listener match:

| bike | idle point | load point |
|---|---|---|
| Tomos A35 | 00 | 01 cruise |
| Tomos APN 6 | 03 | 05 WOT |
| Tomos D7 | – (no idle point) | 06 held, 07 WOT |
| XR650R | 09 | 10 cruise |
| XR650L | 11 | 13 cruise |
| NX650 | 14 | 16 cruise |
| XT600 | 19 fast idle | 17 cruise |
| DR650SE | 21 | 22 cruise |
| FZ6 | 24 | 25 WOT |
| F 900 XR | 26 | 28 cruise |
| SX125 | 29 | 31 cruise |
| SM 610 | 32 | 33 cruise |
| Vitpilen 401 Gen 1 | 34 | 35 cruise |
| Vitpilen 401 Gen 2 | – (no idle point) | 37 cruise |

**Spend.**

| item | amount |
|---|---|
| This step | **$2.497**, under the $3.50 allowed for it. The dry-run estimate was $2.16. |
| Ledger before this step | $1.423 |
| Workflow total in `build/ai-listen/ledger.jsonl` | **$3.919**, under the workflow's $6 cap |

The global cap file `~/.config/thumper-garage/ai-budget.json` currently reads `capUSD: 10.0`, not the 6.0 it was
created with. I did not change it. This run's `--budget 3.0` kept the workflow under $6 on its own.

## 2. How far the listener can be trusted in this run

| control | result |
|---|---|
| null controls (realreal, self) | never "same" (0/12). The picks split 2/4 and 3/3, so there is no content preference on identical material. |
| clicks | not heard (0/6) |
| resonance +20 dB | right in both orders in 2 of 3 repeat pairs; 5/6 trials. The tell was ringing/metallic. |
| hiss | right 6/6, with the `hiss` tell 6/6 |
| lowpass 1 kHz | right 6/6, with the `missing_high` tell 6/6 |
| highpass 300 Hz | **wrong 6/6**: it preferred the clip with the bass removed and never said `missing_low` |
| position bias | low this time: A 83 / B 73 |
| J (discrimination score) | -0.47 |

**Tell kinds that pass the reliability rule** (hit rate ≥ 0.5, false alarms ≤ 0.25 on null controls, 6+ trials):

- **Reliable: only `missing_high`** (hit 1.0, false alarms 0.17).
- `hiss` hears the defect (1.0) but false-alarms at 0.42.
- `metallic` hears the defect (0.83) but false-alarms at 0.67.
- `too_regular` false-alarms at 0.83.
- `missing_low`, `clicks` and `ringing` are unreliable.
- `buzzy` has no control (untested), but it never appeared on a null control (false alarms 0/12).

**What is usable anyway: the pair verdicts.**

- **Real preferred, both orders:** 24 of 27 pairs. On these the real recording won all 4 trials (order consistency 1).
  On identical material the same model shows no consistent preference. So "this render is recognisably not real" is a
  stable, content-driven judgement, even though the model cannot say *why* reliably.
- **Closest to real:**
  - DR650SE cruise (22): P(real) 0.75, corrected realism 2.25 against 3.5.
  - SX125 idle (29): P(real) 0.75, corrected realism 2.5 against 3.5.
  - Every other render scored 2.0 against 3.0–4.0.
- **Exception:** Tomos A35 idle (00), see §6.

**Rule used below.**

- A tell counts as **evidence** only if its kind is reliable (`missing_high`) or a metric or spectrogram shows the same
  defect.
- Unreliable kinds are shown as "AI hint" with their consensus count, for example `too_regular 4/4` = 4 of 4 trials on
  the render.

## 3. Cross-bike findings (what the per-bike tables below are made of)

**A. Every firing is the same: too little cycle-to-cycle variability.** All 13 bikes.

- **Per-firing energy spread (eJit)** is lower than in the matched real window on 24 of 26 usable pairs. The model is
  mostly at 1.4–8 % (up to 20 % on the Tomos idle) against 7–33 % real. The median real/model ratio is 3.1. The
  exceptions are XR650R idle and FZ6 idle.
- **Under load the timing is also locked.** Detrended period jitter is 0.03–2.1 % against 0.9–15 % real, and lower
  on all 15 load points.
- **The loudness envelope repeats exactly from firing to firing.**
  - Under load, 70–100 % of the 2–6 kHz envelope variance sits on firing harmonics. That holds on all 13 load points
    where the measure works, against 1–41 % real (`hfLock`, §7).
  - At idle the renders are inside the real range.
- **AI hint:** `too_regular` was a consensus tell on the render in **27/27** pairs. The notes say "machine-like",
  "looped", "static oscillator".
- **Code (read-only look).** In `src/audio/physical/model.js` around lines 810–823 (and the same at
  `multicyl.js` 867–875), the cycle-to-cycle sigma is `0.03 + 0.6·max(0, xr − 0.08) + 0.04·lean`.
  - Burn completeness only varies when sigma > 0.04.
  - At load the residual fraction xr is < 0.08, so completeness is effectively constant. Delay and duration move only
    by about ±2 %.
  - Result: every pulse at cruise has the same energy and the same shape.

**B. Dead-steady rpm under load makes the order harmonics stand out as pure tones.**

- The tone-to-noise ratio (TNR) is 13–30 dB on 9 of the 15 load points, against 0 dB on every real window.
- The psy wobble probe (`PSY-METRICS.md` §3b) shows a ±0.7 % slow rpm wobble removes this completely.
- **AI hint:** `buzzy` was a consensus tell on **15/15** load points ("sawtooth", "oscillator"). The tell is untested,
  but it had 0 false alarms.
- Follow mode is the game's mode: the model locks to the rpm of `EngineSim`, the game's engine simulation. So any
  steady speed in the game has this problem unless the game's rpm or load carries micro-variation.

**C. The same fixed resonant lines in every 4-stroke bike.**

- **Where:** all 9 free-running 4T idle renders carry 3–8 wide fixed lines (10–90 Hz wide, 10–15 dB above the local
  spectrum) at **1180, 1760, 2350, 2630, 3420, 3720, 4780 and 6150 Hz**. The bikes are DR650SE, XR650R, XR650L, NX650,
  FZ6, F 900 XR, SX125, SM 610 and Vitpilen G1. The XT600 fast idle (a follow-mode render) has 3 of them. **None of
  the 10 matched real idle windows has any of them.**
- **Why they are fixed:** they sit at the same Hz on bikes idling between 1240 and 1890 rpm (model rpm), so they do
  not follow the revs.
- **Source:**
  - `model.js:664`, the head / valve-train modal bank `hf = [2350, 3420, 4780, 6150, 7900, 9400]`.
  - `model.js:666`, the clutch-basket rattle bank `cf = [1180, 1760, 2630, 3720]`.
  - Both are fixed for every bike: not scaled by head size or bore, with Q ≈ 50–100.
  - The 7.9 kHz line that `PSY-METRICS.md` found on XR650L/SX125 cruise is the 5th head mode.
- **Why `psy-gap.json` missed them:** its fixed-tone test only accepts lines ≤ 3 Hz wide.
- **In the spectrograms:** horizontal lines in every idle render, and at 2.4 / 3.4 kHz in the cruise renders too (for
  example `22_dr650se`, `13_xr650l`, `28_f900xr`).
- **AI hint:** `metallic` / "hollow, synthetic resonance on each stroke" on 9 pairs, mostly idles. This kind is
  unreliable, but it hit the resonance control 5/6.

**D. No crisp mechanical detail that follows each firing (reliable tell).**

- **Where:** `missing_high`, the only reliable kind, was a consensus tell on the render in 8 pairs:
  - FZ6 idle 4/4, XT600 fast idle 4/4, SM 610 cruise 4/4;
  - XR650L idle 3/4, F 900 XR cruise 3/4;
  - SM 610 idle 2/4, Vitpilen G1 idle 2/4, APN 6 idle 2/4.
  - The notes are consistent: "lacking crisp mechanical transients / valve clatter / mechanical top end".
- **Metrics agree on 6 of them:**
  - FZ6 idle: sharpness S 0.95 vs 1.55 acum; z50 4.3 vs 9.6 Bark.
  - SM 610 idle: 2–4 kHz -15.4 vs -7.3 dB and 4–8 kHz -21.0 vs -7.5 dB (re 200–8000 Hz).
  - SM 610 cruise: S 0.65 vs 0.94.
  - Vitpilen G1 idle: 2–4 kHz -18.0 vs -7.5 dB.
  - APN 6 idle: 2–4 kHz -13.2 vs -2.5 dB.
  - F 900 XR cruise: 2–4 kHz -18.1 vs -11.6 dB.
- **On XR650L idle and XT600 fast idle the band levels match, but the timing does not.**
  - The real recordings carry their high band as a broadband burst on every firing: vertical striations in
    `11_xr650l`, `09_xr650r`, `14_nx650` and `21_dr650se`, and HF lock 0.72 / 0.90.
  - The renders carry it as fixed lines plus steady noise: HF lock 0.55 / 0.45.

**E. Under load the big singles are too rough, with a 4–8 kHz noise slab.**

- **Roughness (Daniel & Weber, asper):** above the real spread at cruise.

  | bike | model | real |
  |---|---|---|
  | XR650R | 2.94 | 0.36 |
  | DR650SE | 2.08 | 0.88 |
  | SM 610 | 2.04 | 0.25 |
  | XT600 | 1.78 | 0.92 |
  | Vitpilen G2 | 1.62 | 0.10 |
  | Vitpilen G1 | 1.39 | 0.10 |
  | F 900 XR | 1.28 | 0.05 |

- **Inverted high-frequency tilt.** On XR650R, XT600 and DR650SE cruise the 4–8 kHz band is *louder* than 2–4 kHz:

  | bike | 4–8 kHz | 2–4 kHz |
  |---|---|---|
  | XR650R | -10.7 dB | -18.1 dB |
  | XT600 | -6.2 dB | -11.3 dB |
  | DR650SE | -17.4 dB | -23.7 dB |

  In every real recording the 4–8 kHz band is 5–11 dB below the 2–4 kHz band. The spectrograms `10_xr650r`,
  `17_xt600` and `22_dr650se` show a dark notch near 2.9 kHz and a noise slab from 3 to 8 kHz that pulses with every
  firing.
- **Likely source, not yet proven.** It is probably the tailpipe jet noise (`model.js` ~1164–1171, filters set at
  line 676; `multicyl.js` 1311). That noise is ∝ u⁴ and gated by every exhaust pulse, through *fixed* band-passes at
  1.8 and 4.2 kHz. Real jet noise peaks at a Strouhal frequency (≈ 0.2·u/D), which moves with the flow speed and pipe
  diameter. Check by soloing the layers in Engine Lab before changing anything.
- **Caveat:** the matched real windows are onboard or rider-mic clips with strong camera high-frequency roll-off. This
  is why sharpness stays inside the real spread on most points.

**F. The free idle hunts too slowly and too much.**

- The rpm wobble is above the real pool on NX650 (2.37 vs 0.98 %), FZ6 (2.60 vs 1.35 %), XR650R (2.48 vs 0.89 %),
  F 900 XR (2.61 %, pool 1.23 %) and APN 6 (2.91 vs 1.56 %).
- The FZ6 idle spectrogram shows slow loudness swells about every 1.3 s.

**G. Old 2-stroke model.** Handed to the 2-stroke rebuild workflow.

- Under load the renders are a pure harmonic comb with almost no flow noise above 1 kHz (spectrogram
  `05_tomos_apn6`).
- TNR is 20–30 dB.
- The envelope is fully periodic (HF lock 0.80–1.00 vs 0.06–0.10).
- The sound is dull (sharpness below the real spread).
- The idles are rough and spiky: Rdw 1.47–1.65 vs 0.07–0.3, crest 17–18 dB vs 8–14 dB.

## 4. Per bike: the top 3 synthetic tells

Notation:

- Numbers are **model vs matched real window**, with the pool median in brackets where it matters.
- ▲/▼ = significant against the real-vs-real spread (`PSY-METRICS.md` §2).
- Rdw / R418 = roughness in asper (Daniel & Weber / ECMA-418-2).
- S = sharpness in acum.
- TNR = tone-to-noise ratio in dB.
- wobble / jit / eJit = rpm wobble, detrended period jitter and per-firing energy spread, in %.
- crest = p99.9 crest factor in dB.
- Bands are in dB re 200–8000 Hz.
- hfLock = periodic share of the 2–6 kHz envelope.
- Spectrogram paths are relative to `build/ai-listen/baseline-spec/spectrograms/`.

### Tomos A35 (old 2-stroke model; points 00 idle, 01 cruise)

1. **Static oscillator at cruise.**
   - TNR 21.7 vs 0 ▲. HF lock 0.81 vs 0.10. jit 1.24 vs 3.87. eJit 8.1 vs 13.1.
   - AI hint: `buzzy` 4/4 and `too_regular` 4/4 ("static oscillator-like tone without firing variation").
   - Spectrogram: `01_tomos_a35_E8IJI4zEjWg__spec.png`.
2. **Dull top end.**
   - S 1.06 vs 1.30 (pool 1.58). 4–8 kHz -39.2 vs -24.3 dB at cruise; -36.7 vs -15.8 dB at idle.
3. **Rough, spiky idle.**
   - Rdw 1.65 (pool 0.86). R418 1.91. crest 18.2 dB (pool 13.8). wobble 2.76 %.
   - The matched real idle window is unusable (§6), so this rests on the pool only.

### Tomos APN 6 (old 2-stroke model; points 03 idle, 05 WOT)

1. **WOT is a pure harmonic comb with no flow noise.**
   - TNR 19.9 vs 0 ▲. jit 0.42 vs 9.36 ▼. eJit 5.9 vs 19.2 ▼. wobble 0 (pool 3.4) ▼. HF lock 0.80 vs 0.07.
   - AI hint: `buzzy` 4/4 and `too_regular` 4/4.
   - Spectrogram: `05_tomos_apn6_Bt_Sy7ssfyk__spec.png`. The render has evenly spaced lines only; the real recording is
     broadband up to 7 kHz.
2. **Too dull.**
   - WOT: S 1.00 vs 1.33 (pool 2.07) ▼.
   - Idle: S 1.16 vs 1.48 ▼; 2–4 kHz -13.2 vs -2.5 dB.
   - **AI `missing_high` 2/4 (reliable):** "muffled, lacking natural mechanical clatter".
   - Spectrogram: `03_tomos_apn6_hV2FabhQuY8__spec.png`. The real recording has a 2.5–3.5 kHz band that the render
     lacks.
3. **Rough, spiky idle that hunts.**
   - Rdw 1.47 vs 0.07 ▲. R418 1.82 vs 0.49 ▲. crest 16.9 vs 11.4 ▲. wobble 2.91 vs 1.56 ▲.

### Tomos D7 chamber (old 2-stroke model; points 06 held 7500, 07 WOT 11580)

1. **A frozen comb.**
   - TNR 29.6 / 30.0 vs 0 ▲. eJit 1.4 vs 15.8 and 2.3 vs 24.6 ▼. HF lock 1.00 vs 0.06 (06).
   - AI hint: `buzzy` 4/4 and `too_regular` 4/4 on both points.
2. **No loudness life on the pipe at WOT.**
   - Ndyn 1.01 vs 1.60 ▼. Fluctuation proxy 0.12 vs 0.56 ▼.
3. **Held revs too rough and bright for a rear mic.**
   - Rdw 1.75 vs 0.24. 2–4 kHz -9.5 vs -18.4 dB. crest 15.2 vs 9.9 dB.
   - Plus the 2.2 kHz chamber ringing cluster at WOT (`PSY-METRICS.md` finding 7).
   - Spectrograms: `06_tomos_d7_aa75H49PIoM__spec.png`, `07_tomos_d7_vVZm9WnL18g__spec.png`.

### Honda XR650R (points 09 idle, 10 onboard cruise)

1. **Rough, buzzy cruise.**
   - Rdw 2.94 vs 0.36 ▲. R418 3.17 vs 1.55 ▲. Fluctuation proxy 1.27 vs 0.74 ▲.
   - AI hints: `buzzy` 3/4 and `clicks` 2/4 ("sharp repetitive impulse clicks").
2. **Machine-periodic cruise with a high-frequency slab.**
   - HF lock 0.95 vs 0.17. jit 0.58 vs 3.16 ▼. wobble 0 vs 0.67 ▼.
   - 4–8 kHz -10.7 dB, above the 2–4 kHz band at -18.1 dB. The real recording is at -38.8 / -32.7 dB.
   - Spectrogram: `10_xr650r_ioVuzwkp48Q__spec.png`.
3. **Idle: fixed lines and hunting.**
   - 7 fixed bank lines (10–14 dB, 19–91 Hz wide). Rdw 1.15 vs 0.42 ▲. wobble 2.48 vs 0.89.
   - AI hint: `metallic` 3/4 ("hollow synthetic resonance").
   - Spectrogram: `09_xr650r_MqazPrSxRjw__spec.png`. The real recording has per-firing vertical striations; the render
     has horizontal lines.

### Honda XR650L (points 11 idle, 13 onboard cruise)

1. **Tonal, periodic cruise.**
   - TNR 13.1 vs 0 ▲. jit 0.2 vs 10.05. eJit 4.1 vs 11.6. HF lock 0.74 vs 0.13.
   - AI hints: `buzzy` 4/4 and `too_regular` 4/4 (smoke run: same).
2. **Idle: fixed lines instead of per-firing clatter.**
   - 7 fixed bank lines. eJit 4.2 vs 7.9. HF lock 0.55 vs 0.72.
   - **AI `missing_high` 3/4 (reliable):** "muffled pulses lacking natural mechanical detail".
   - AI hint: `metallic` 3/4.
   - Spectrogram: `11_xr650l_bbxQ4EIdm38__spec.png`.
3. **Cruise far brighter than the onboard real recording.**
   - 2–4 kHz -14.0 vs -36.8 dB. z50 7.2 vs 4.7 Bark. A fixed 7.9 kHz line (the head bank).
   - Partly the camera microphone, but see §3 E.
   - Spectrogram: `13_xr650l_MCF5o5VCPpU__spec.png`.

### Honda NX650 Dominator (points 14 idle, 16 cruise by the mic)

1. **Tonal cruise with no peaks.**
   - TNR 22.7 vs 0 ▲. jit 0.03 vs 7.9 ▼. crest 8.0 vs 14.2 ▼. HF lock 0.77 vs 0.01.
   - AI hints: `buzzy` 4/4 and `too_regular` 4/4.
   - Spectrogram: `16_nx650_Cjz5XyHzDkY__spec.png`.
2. **Idle rings.**
   - 5 fixed bank lines (12–14 dB).
   - AI hint: `metallic` 4/4 ("hollow, artificial resonance on each firing stroke").
   - Spectrogram: `14_nx650_2LFxktvqsMU__spec.png`.
3. **Idle hunts and every firing is the same.**
   - wobble 2.37 vs 0.98 ▲. eJit 4.4 vs 13.0.

### Yamaha XT600 (points 19 cold fast idle, 17 onboard cruise)

1. **Cruise too regular.**
   - jit 0.07 vs 3.35 ▼ (z -10). eJit 3.7 vs 10.1 ▼. crest 8.9 vs 11.6 ▼. HF lock 0.96 vs 0.14.
   - AI hints: `too_regular` 4/4, `buzzy` 4/4, and `ringing` 2/4 ("fixed pitched synthesizer tone").
2. **Rough cruise with an inverted high-frequency tilt.**
   - Rdw 1.78 vs 0.92 ▲. R418 1.78 vs 1.25 ▲.
   - 4–8 kHz -6.2 dB vs 2–4 kHz -11.3 dB. The real recording has -22.5 dB at 4–8 kHz.
   - Spectrogram: `17_xt600_RSQBp-xp6Ng__spec.png`, with a notch near 2.9 kHz and a slab from 3 to 8 kHz.
3. **Fast idle lacks per-firing mechanical transients.**
   - **AI `missing_high` 4/4 (reliable):** "muffled, lacking crisp mechanical transients".
   - HF lock 0.45 vs 0.90. 4–8 kHz -16.3 vs -12.3 dB. jit 1.24 vs 3.86 ▼. 7 bank lines.
   - Spectrogram: `19_xt600_8OoTZF_GsF8__spec.png`.

### Suzuki DR650SE (points 21 idle, 22 onboard cruise)

1. **Idle rings at fixed pitches.** This is the best idle by metric (no significant psy metric), and still always
   identified.
   - Fixed lines at 1760, 2350, 3420, 4780 and 6150 Hz (13–15 dB, 20–61 Hz wide). None of them are in the real
     recording.
   - eJit 2.5 vs 6.9.
   - AI hints: `too_regular` 4/4 and `metallic` 2/4 (smoke run: 3/4, "hollow").
   - Spectrogram: `21_dr650se_uU7hbebHmi8__spec.png`.
2. **Cruise too regular.**
   - jit 0.2 vs 2.4. eJit 2.5 vs 10.2. crest 9.2 vs 10.8 ▼. HF lock 0.92 vs 0.33.
   - AI hints: `too_regular` 3/4 and `buzzy` 3/4.
3. **Rough cruise with a high-frequency slab.**
   - Rdw 2.08 vs 0.88.
   - 4–8 kHz -17.4 dB above the 2–4 kHz band at -23.7 dB. The real recording, a muffled onboard camera, is at
     -54.5 / -43.5 dB. The head-bank lines at 2.4 and 3.4 kHz are visible.
   - Spectrogram: `22_dr650se_Iem3NHPksfI__spec.png`.
   - This was the AI's closest pair (P(real) 0.75). The listener even called the *real* clip `missing_high` 2/4.

### Yamaha FZ6 (points 24 idle, 25 WOT rider)

1. **Idle is muffled and sparse.**
   - **AI `missing_high` 4/4 (reliable):** "severely muffled, lacking high-frequency mechanical detail".
   - S 0.95 vs 1.55 (pool 1.12). z50 4.3 vs 9.6 Bark. HF lock 0.12 vs 0.29. 8 fixed bank lines.
   - Spectrogram: `24_fz6_YcOuDcIP-ZY__spec.png`. The real recording is dense and broadband from 0.3 to 2 kHz (the
     clatter of an inline four); the render is clean, with horizontal lines.
2. **Idle hunts.**
   - wobble 2.60 vs 1.35 ▲. eJit 20.7 vs 5.6 ▲. crest 8.4 vs 9.7 ▼. Loudness swells about every 1.3 s.
3. **WOT is a static comb.**
   - TNR 29.5 vs 0. eJit 2.7 vs 24.5. jit 2.07 vs 15.1. crest 7.4 vs 10.6.
   - AI hints: `buzzy` 4/4, `too_regular` 4/4, and `missing_low` 4/4. That last kind is unreliable, and the real
     recording has wind.

### BMW F 900 XR (points 26 idle, 28 cruise rider)

1. **Cruise is a static sawtooth.**
   - TNR 18.3 vs 0. eJit 1.9 vs 19.6. jit 0.13 vs 0.89. HF lock 0.70 vs 0.31.
   - AI hints: `too_regular` 4/4 and `buzzy` 4/4 ("sawtooth-like").
2. **Rough and dull cruise.**
   - Rdw 1.28 vs 0.05. S 0.94 vs 1.09. 2–4 kHz -18.1 vs -11.6 dB. 4–8 kHz -33.2 vs -23.7 dB.
   - **AI `missing_high` 3/4 (reliable).**
   - Spectrogram: `28_f900xr_LrRiIiyiqG4__spec.png`. The head-bank lines are clearly visible.
3. **Idle rings and hunts.**
   - 8 fixed bank lines. wobble 2.61 (pool 1.23) ▲. eJit 7.4 vs 29.9.
   - AI hints: `metallic` 2/4 and `hiss` 2/4.
   - Spectrogram: `26_f900xr_Yk_tY9xAJIo__spec.png`.

### KTM SX125 / 125 Duke single (points 29 idle, 31 cruise rider, Arrow)

1. **Cruise is a tonal drone.**
   - TNR 27.7 vs 0. eJit 3.6 vs 22.4. jit 0.87 vs 4.02. HF lock 0.72 vs 0.03.
   - AI hints: `too_regular` 4/4 and `buzzy` 4/4.
   - Spectrogram: `31_sx125_fQ6UmDsad7g__spec.png`.
2. **Rough and slightly dull cruise.**
   - Rdw 0.78 vs 0.28. R418 2.22 vs 1.08. S 0.83 vs 1.01.
3. **Idle is rough and too uniform.** This was still the AI's closest idle (P(real) 0.75).
   - Rdw 0.66 vs 0.22 ▲. eJit 3.2 vs 19.4. crest 10.8 vs 13.7. 3 bank lines.
   - AI hint: `metallic` 2/4.
   - Spectrogram: `29_sx125_v-cU2pkKtvI__spec.png`.

### Husqvarna SM 610 (points 32 idle, 33 cruise rider)

1. **Missing top end.**
   - **AI `missing_high` 4/4 cruise and 2/4 idle (reliable).**
   - Idle: 2–4 kHz -15.4 vs -7.3 dB; 4–8 kHz -21.0 vs -7.5 dB.
   - Cruise: S 0.65 vs 0.94 (pool 0.88); z50 3.4 vs 5.6 Bark.
   - Spectrogram: `32_sm610_rjnHMStPhV8__spec.png`.
2. **Cruise too regular and rough.**
   - jit 0.05 vs 6.55 ▼. crest 8.7 vs 9.8 ▼. wobble 0 vs 2.32 ▼. eJit 5.3 vs 11.3. Rdw 2.04 vs 0.25. HF lock 0.90 vs 0.14.
   - AI hints: `too_regular` 4/4 and `buzzy` 4/4.
   - Spectrogram: `33_sm610_lmOe86DhWKg__spec.png`.
3. **Idle firings all the same.**
   - eJit 3.6 vs 32.9. crest 8.8 vs 11.5. Ndyn 1.05 vs 1.47. Envelope contrast 0.30 vs 1.66.
   - AI hints: `too_regular` 4/4 and `hiss` 2/4.

### Husqvarna Vitpilen 401 Gen 1 / Gen 2 (points 34 idle, 35 cruise G1, 37 cruise G2)

1. **Buzzy, rough cruise.**
   - G1: Rdw 1.39 vs 0.10; R418 2.38 vs 0.76 ▲.
   - G2: Rdw 1.62 vs 0.10; R418 2.77 vs 0.94.
   - AI hints: `buzzy` 4/4 on both, `metallic` 3/4 on G1.
2. **Cruise is machine-periodic.**
   - jit 0.07 vs 1.6 ▼ (G1) and 0.09 vs 6.72 (G2). eJit 3.7 vs 12.6 and 3.4 vs 13.8.
   - HF lock 0.87 vs 0.40 and 0.90 vs 0.22.
   - AI hint: `too_regular` 4/4.
   - Spectrograms: `35_vit401g1_Lf8hbVh5pbo__spec.png`, `37_vit401g2_QkYVAYPkr8k__spec.png`.
3. **Idle is dull and rings.**
   - **AI `missing_high` 2/4 (reliable).**
   - 2–4 kHz -18.0 vs -7.5 dB. z50 5.2 vs 8.9 Bark. 5 fixed bank lines.
   - AI hint: `metallic` 2/4.
   - Spectrogram: `34_vit401g1_KDbdERH9aGY__spec.png`.

## 5. Ranked fix list for the next sound round (shared-model changes first)

Ranked by bikes helped × strength of evidence. Code pointers are a read-only look at the current `src/`. No `src/` file
was edited by this task.

1. **Cycle-to-cycle variability at every operating point.** Helps all 13 bikes: §3 A, plus part of B and E.
   - **Change:** give the combustion variability a floor that does not depend on the residual fraction, so burn
     completeness and burn rate vary at load too. Target the real per-firing energy spread: about 8–15 % at cruise and
     10–30 % at idle, instead of today's 2–8 %. Add independent per-cylinder draws on the multis.
   - **Where:** `model.js` ~810–823 and `multicyl.js` ~867–893.
   - **Success when** eJit, jit, crest and HF lock move into the real range on the load points of `psy-gap.json`.
2. **Rpm and load micro-variation at steady speed.** Helps all 13 bikes with a load point: §3 B.
   - **Change:** a slow, band-limited ±0.3–0.7 % rpm/load wander (0.3–2 Hz: throttle hand, road, rider), applied in
     follow mode or by the game's `EngineSim`. The psy probe proved this removes the 13–30 dB tonality (TNR → 0).
     `EngineSim` is in `src/sim`, which another workflow owns, so either do it in the audio layer (the follow-mode
     PLL target) or ask that owner.
3. **Replace the fixed head-bank and clutch-bank modes.** Helps all 10 four-stroke bikes (the two Vitpilen
   generations count as one), at idle and under load: §3 C.
   - **Change:** scale the frequencies with each bike's head and cover size (as `block` already scales with bore). Use
     many lower-Q modes, like the 32-mode block bank that replaced the old 10 high-Q modes for exactly this reason
     (`CALIBRATION.md` §8). Give each bike its own frequencies. Let the clutch rattle excite them irregularly.
   - **Where:** `model.js:664–667`.
   - **Success when** `baseline_extra.py` finds no bank lines in free-idle renders.
4. **Broadband mechanical transients on each firing.** Helps FZ6, XT600, SM 610, XR650L, F 900 XR, Vitpilen and APN 6:
   §3 D, the reliable `missing_high` tell.
   - **Change:** valve-seat, tappet, cam-chain and injector ticks as short broadband bursts locked to the valve events,
     with random amplitude per event and a bike-specific level (an inline four has 16 valves). Today the same events
     only ring the fixed head modes. Can be done together with #3.
   - **Success when** HF lock at idle and sharpness / z50 move into the real range.
5. **Load roughness and the 4–8 kHz slab.** Helps XR650R, XT600, DR650SE, SM 610, Vitpilen G1/G2 and F 900 XR: §3 E.
   - **First, solo the layers** in Engine Lab to confirm the source.
   - **Candidates:**
     - the pulse-gated u⁴ tailpipe jet noise through fixed 1.8 / 4.2 kHz band-passes (`model.js` ~1164–1171, filters
       set at line 676; `multicyl.js` 1311). Make its spectrum follow a Strouhal number (peak ≈ 0.2·u/D) and vary per
       cycle;
     - too sharp a pulse in the 1–1.5 kHz region (`PSY-METRICS.md`: the roughness peaks at Bark 11 in the model
       against Bark 7 in the real recordings).
6. **A calmer free idle.** Helps NX650, FZ6, XR650R, F 900 XR and APN 6: §3 F. Damp the slow idle-governor hunting
   (about 1.3 s swells) and keep the irregularity fast and cycle-to-cycle (#1).
7. **Tomos 2-stroke, for the rebuild workflow:** §3 G.
   - Add turbulent and broadband flow noise under load.
   - Variability (#1) and wobble (#2) apply here too.
   - Fix the idle crest / roughness spikes.
   - Check the D7 chamber's 2.2 kHz ringing.
   - Re-run this baseline on the new renders.

**Tooling for the next round** (optional, small):

- Add a `buzzy` control (for example 70 Hz amplitude modulation, or replacing the pulse with a sawtooth) and a
  `too_regular` control (one real cycle tiled into a loop) to `ai-listen.mjs`. Those are the two tells the listener
  uses most, and today neither can be validated.
- Wire HF lock, eJit and the bank-line count into the calibration distance.

## 6. Data issue found: Tomos A35 point 00 contains music

On `00_tomos_a35_E8IJI4zEjWg` the listener preferred the **render** as more real in 4 of 4 trials. Its tell on the real
clip was `other` 4/4: "cinematic music instead of engine audio".

The spectrogram (`00_tomos_a35_E8IJI4zEjWg__spec.png`) confirms it. The "real" window
(`E8IJI4zEjWg` 109.6–111.4 s, graded A, "idle, stopped after the run") carries stable tonal lines that change together
at 0.1, 0.58 and 1.18 s, like notes and chords.

Recommendations (not done here; the files belong to the reference-library owner):

- Re-grade or drop that segment in `research/sounds/yt/tomos-a35.json`.
- Re-run `psy_batch.py` so the idle pool and `model-gap.json` for `tomos_a35` no longer include it.

## 7. Reproduce

- **Paid run:** §1 commands. The run refuses to start past `--budget` or the cap. Check the ledger first:
  `build/ai-listen/ledger.jsonl`.
- **Free checks:**

  ```
  systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0 tools/.psy-venv/bin/python -I \
    research/sounds/scripts/ai-listen/baseline_extra.py build/ai-listen/baseline-spec/clips \
    research/sounds/yt/analysis/psy-gap.json research/sounds/yt/analysis/ai-listen-baseline-metrics.json
  ```

  This writes `bankLines` (peaks within ±45 Hz of the 8 shared bank frequencies, ≥ 10 dB over ±⅙ octave, with width)
  and `hfLock` / `midLock` (the periodic share of the 2–6 kHz and 0.5–2 kHz envelope) for every pair.

**Limits of these checks:**

- In follow-mode renders a 3 Hz-wide "line" is usually an engine order. Only the wide lines in free idles count as
  fixed.
- HF lock is not valid when the firing frequency is above about 190 Hz (FZ6 WOT, D7 WOT).
- Wind and camera noise lower the real HF lock on onboard clips.
