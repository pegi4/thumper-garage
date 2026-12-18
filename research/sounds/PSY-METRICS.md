# Psychoacoustic metrics: model vs real recordings (build-psychoacoustics, 2026-12-18)

**Why:** `AI-LISTENER.md` §6.1 step 1. The calibration distance D (`CALIBRATION.md`) measures harmonics, band tilt,
jitter and pulse shape, but nothing in it says what a *listener* would notice. The sound-quality metrics that NVH teams
use (loudness, sharpness, roughness, fluctuation, tonality) close part of that gap. They are deterministic and free, so
they can run on every change. This page has the method (§1–§3), the findings (§0, §4–§7) and the caveats (§8).

Data: `research/sounds/yt/analysis/psy-gap.json` (metrics only, no audio). Scripts: `research/sounds/scripts/psy/`.

## 0. Findings in short

<!-- psy:findings -->
The run covered 38 matched operating points (render vs the same bike, condition and rpm on YouTube), 176 grade-A
real segments from 17 bikes, and 9 CC proxy pairs. "Significant" means outside the spread between *different* real
videos of the same bike and condition (§2).

1. **The model is too rough at steady revs.** Daniel & Weber roughness is significantly above the real spread in
   10 of 34 points, and never below. ECMA-418-2 roughness is above in 8 of 34.
   - The big singles at cruise reach Rdw 1.4–2.9 asper against 0.05–0.9 real (pool medians 0.3–0.5): xr650r
     onboard 2.94 vs 0.36, xt600 1.78 vs 0.92, dr650se 2.08 vs 0.88, sm610 2.05 vs 0.25, Vitpilen 1.4–1.7 vs 0.1–0.3.
     The model's specific roughness also peaks higher on the hearing scale: the median peak is at Bark 11 (about
     1.3–1.5 kHz) on the 19 non-idle renders, against Bark 7 (about 0.7–0.8 kHz) on the matched real windows.
   - The Tomos idles are worst: 1.4–1.6 asper vs 0.07–0.3.
   - Wind and camera noise fill the gaps between pulses in the real clips, so part of the excess is the clean render.
     It survives the ±0.7 % rpm-wobble probe unchanged (§3), though. The firing pulses are too sharply modulated in
     the mid bands.
   - This is the clearest "gamey" tell the metrics find: a hard, buzzy rasp where real bikes have a smoother, noisier
     beat.
2. **At steady revs the firing harmonics stand out as pure tones.** The ECMA-418-1 total TNR is 9–30 dB on 12 of the
   19 non-idle renders, but above 0 dB on only 2 of 176 real segments and on none of the matched real windows.
   - The renders hold rpm dead steady (follow mode, wobble 0.000 %). With a slow ±0.7 % rpm wobble added (std
     0.43 %, inside the real 0.1–2 %), TNR drops to 0 dB in all 4 probes, and the count of narrow order lines falls
     from 29–164 to 1–2 (real: 0–12) (§3).
   - So this is a stability problem, not a timbre problem. In the game, whatever holds the rpm perfectly constant at a
     steady speed will make the sound organ-like. A small realistic rpm and load micro-variation is needed.
3. **The idle hunts too much.** The rpm wobble (std of 1 s rpm) of free-running idle renders is 1.2–3.3 %, against
   real medians of about 1–2 %. It is significantly above the real spread in 9 of 33 points, all of them idles: Tomos,
   NX650, XR650R, FZ6, F 900 XR. Real idles wander less, and their irregularity is faster, cycle to cycle.
4. **Too regular at load.** Detrended period jitter is significantly below the real spread in 7 points: cruise, WOT
   and one fast idle, with the model at 0.03–1.2 % against 1.6–9 % real. (One FZ6 idle is *above*, at 18 %. The cycle
   marker struggles with the I4 idle there.) Per-firing energy spread (eJit) is below in 6. The crest factor is below
   in 8: the model is at 8–10 dB vs 10–14 dB real, at cruise and on the FZ6 and NX650 idles, even though camera
   limiters push the real crest *down*.
   The firing sequence is too uniform: every pulse is the same size, with no occasional stronger or weaker cycle.
5. **Tomos: too dull, and spiky at idle.** Sharpness is significantly below the real spread on 5 points, 4 of them
   Tomos (S 1.0–1.5 acum vs 1.3–2.0 real; the fifth is the NX650 exhaust-mic idle). At idle the Tomos crest is 16–18 dB vs 8–12 dB real (single pops).
   The Tecno Bullet held-revs point (`02`) is the worst match overall: 8 significant metrics, and the only point whose
   Bark loudness shape lies outside the real spread. This goes to the 2-stroke rebuild workflow.
6. **What is already right.** On the specific-loudness shape (Bark balance), z50 and loudness dynamics N5/N50, the
   model is inside the real spread on 32–33 of 34 points. Sharpness is inside on 29 of 34. The XR650L, DR650SE and
   Vitpilen idles have no significant metric. The SX125 idles have one each (roughness).
7. **Fixed ringing lines.** The renders carry few lines that do not follow the revs, no more than real recordings do
   (no point significant). The ones present are worth a listen:
   - Tomos D7 chamber at WOT: a cluster at 2202–2211 Hz (+12–14 dB) plus 4132 Hz. The chamber rings.
   - XR650L and SX125 cruise: 7.9 kHz (+9–12 dB).
   - F 900 XR cruise: 673 Hz.
   - SM 610 cruise: 482 Hz.
   - SX125 cruise: 1243 Hz.

   The real recordings have their own fixed lines from cameras and ambience (for example 4.1–6.9 kHz on an FZ6 idle,
   1014 Hz on an FZ6 WOT onboard).

**Where to act first:**

1. Rpm/load micro-variation at steady revs (item 2): cheap, and it removes a large tonal tell.
2. Softer, less uniform firing pulses at load (items 1 and 4): pulse-to-pulse amplitude variation and less sharp
   mid-band modulation.
3. Calmer free idle (item 3).

Items 1, 2 and 4 are also what `AI-LISTENER.md` predicted a listener would flag ("too clean", "too regular").
<!-- psy:findings:end -->

## 1. Toolchain

| file | what |
|---|---|
| `research/sounds/scripts/psy/psy_metrics.py` | One segment → all metrics (library + CLI). The header documents every metric. |
| `research/sounds/scripts/psy/psy_batch.py` | Builds the job list, runs each job in its own 2 GB scope (cached in `build/psy/cache/`) and writes `psy-gap.json`. |
| `research/sounds/scripts/psy/psy_report.py` | Regenerates §4–§7 of this page from `psy-gap.json` (between the `psy:data` markers). |
| `research/sounds/scripts/psy/psy_cc_render.mjs` | Renders the model at the operating point of each CC calibration proxy (`engine-lab.calibrate.mjs` `renderAt`, `src/**` read-only). |
| `research/sounds/scripts/psy/psy_selftest.py` | Known-answer checks (§3). |
| `research/sounds/scripts/psy/psy_wobble_probe.mjs` | Diagnostic: re-render follow-mode points with a slow rpm wobble (§3b). |

**Venv** `tools/.psy-venv` (Python 3.14, gitignored, about 335 MB):
`python3 -m venv tools/.psy-venv && tools/.psy-venv/bin/pip install mosqito numpy scipy soundfile matplotlib`.
matplotlib is required although MoSQITo 1.2.1 does not declare it: `mosqito.sq_metrics` imports `matplotlib.pyplot`
at import time (the ECMA-418-2 roughness noise-reduction module). Nothing is plotted (`MPLBACKEND=Agg`).

**Licences** (all permissive; this is a local developer tool, nothing is shipped in the app):

| package | version | licence |
|---|---|---|
| MoSQITo | 1.2.1 | Apache-2.0 (Eomys / GreenForge, `LICENSE` in the wheel) |
| numpy | 2.5.5 | BSD-3-Clause (+ 0BSD, MIT, Zlib, CC0 parts) |
| scipy | 1.18.1 | BSD-3-Clause |
| soundfile | 0.14.0 | BSD-3-Clause (wheel bundles libsndfile, LGPL-2.1, dynamically loaded) |
| matplotlib | 3.11.2 | Matplotlib licence (PSF-style, BSD-compatible) |
| pyuff (MoSQITo dependency) | 2.8.0 | MIT |
| matplotlib deps: contourpy, cycler, fonttools, kiwisolver, pillow, pyparsing, packaging, python-dateutil | — | BSD-3 / BSD / MIT / BSD / MIT-CMU / MIT / Apache-2.0 or BSD-2 / BSD-3 |

**Run** (light jobs; every python runs inside a memory-capped scope):

```sh
# all metrics, 3 jobs in parallel, each in its own 2 GB scope; cached, so a re-run only does what changed
systemd-run --user --scope -p MemoryMax=512M -p MemorySwapMax=0 \
  tools/.psy-venv/bin/python -I research/sounds/scripts/psy/psy_batch.py --jobs 3
python3 -I research/sounds/scripts/psy/psy_report.py          # refresh §4-§7 of this page
# one file
systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0 tools/.psy-venv/bin/python -I \
  research/sounds/scripts/psy/psy_metrics.py build/yt-index-renders/12_xr650l_xT-QeX5lLBM.wav --ss 3 --dur 6 \
  --rpm 1690 --fpr 0.5 --mpr 0.5
```

Cost: about 30–40 s of CPU per 6 s segment. Most of that is Zwicker time-varying loudness (about 13 s) and
Daniel & Weber roughness (about 14 s). MoSQITo's ECMA-418-2 roughness needs about 0.45 GB per second of signal, so it
runs on 1.5 s blocks and peaks at about 1.2 GB per job. The full set of 270 jobs takes about 1 h with 3–5 parallel
jobs on a loaded machine.

## 2. What is measured, and how a difference is judged

**Matched chain** (identical for renders and recordings): mono at 48 kHz, then a 50 Hz high-pass (2nd order), then a
15 kHz low-pass (4th order, the AAC/Opus band edge of the YouTube audio). The result is scaled to **75 dB(A) SPL** and
treated as a free field in Pa. YouTube levels are uncalibrated, so every clip gets the same A-weighted level. The
absolute sone values therefore describe the **shape** of the sound at a fixed level (a close bike), not how loud the
real bike was. Sharpness and roughness depend mainly on the shape and only weakly on the level.

| metric | standard / implementation | what a listener hears |
|---|---|---|
| N5, N50, **Ndyn = N5/N50** | Zwicker time-varying loudness, ISO 532-1:2017 (`loudness_zwtv`) | Ndyn: how much the loudness pumps from firing to firing (beat, "chuff") |
| specific loudness N'(z), **z50** | same, 24 one-Bark bands; z50 = Bark where the cumulative loudness reaches 50 % | where the loudness sits on the hearing scale (low thump vs mid bark) |
| **S** | DIN 45692 sharpness from N(t), N'(t) (`sharpness_din_from_loudness`), median over time | brightness, hiss, "tinny" |
| **Rdw** | roughness, Daniel & Weber 1997 (`roughness_dw`, 200 ms frames) | rasp from 15–300 Hz modulation: buzz, rattle, a hard firing pulse at mid rpm |
| **R418** | roughness, ECMA-418-2 2nd ed. hearing model (`roughness_ecma`), 90th percentile | the same, newer hearing model |
| **Fproxy** | **not a standard**: MoSQITo 1.2.1 has no fluctuation strength. Proxy: Fastl & Zwicker eq. 10.2 shape on the Bark-band loudness envelopes (modulation 0.5–20 Hz) | slow "lumpy" loudness modulation, as in idle loping. Compare model vs real only |
| **TNR** | ECMA-418-1 tone-to-noise ratio (`tnr_ecma_st`, all tones), plus prominence ratio (PR) in the JSON | tonal whine or hum standing out of the noise |
| **fixed tones** (nFixed, fixedDb, list) | our own order-grid test (`psy_metrics.py` header) | **ringing lines that do not follow the revs** |
| **rpm wobble** | std of 1 s cycle-frequency estimates / mean, % | slow rpm hunting (idle) or a dead-steady machine-like rpm |
| jit, eJit, crest | `idx_measure.measure()` (same code as `model-gap.json`): detrended period jitter %, per-firing energy spread %, crest p99.9 dB | firing irregularity, "too regular / too perfect" |

**Fixed-tone test.** Everything periodic with the engine cycle lies on the grid k·fc, where fc = rpm·(cycle markers per
rev)/60, refined on the segment itself, and all of it moves with the revs. The test looks at narrow peaks in a Welch
PSD (1 Hz bins, −6 dB width ≤ 3 Hz, at least 8 dB above the median of ±1/6 octave, 80–8000 Hz). With the measured
wobble w:

- If f·w > 4 Hz, an order line at f would wander by more than 4 Hz (one SD), so a peak that narrow is **fixed**.
- If the rpm is steady, the peak's distance from the nearest order decides: ≥ 0.3 order is **fixed**, < 0.15 is
  **order**, anything else is ambiguous.

A fixed line is a high-Q resonance excited by noise or by cycle-to-cycle variation, or an external whine. It is the
"metallic ringing that stays put" of `AI-LISTENER.md` §2. Segments shorter than 3 s are skipped, because with too few
Welch frames periodogram noise peaks would pass the test.

**Significance.** Each matched operating point (`idx_spec.json`: the same bike, condition and rpm as a YouTube window)
is compared on two levels:

- **d** = model − its matched real window.
- The **pool**: the grade-A segments of the same reference bike and condition class from **different videos**.
  - If that gives fewer than 2 videos, the class widens to its group (idle/fast idle, or held/cruise/WOT at
    ±30 % rpm). If that still gives fewer than 2, the pool widens to the engine family.
  - Spread = SD of the per-video medians.
  - **z** = (model − pool median) / max(SD, floor).

A metric is **significant** (bold ▲/▼ in the tables) when all three hold: |z| > 2, the model lies outside
[pool min − floor, pool max + floor], and the model differs from its matched window by more than the floor. Floors are
about one just-noticeable difference:

| metric | floor | scale |
|---|---|---|
| S | 0.05 acum | |
| Rdw | 15 % | ln |
| R418 | 15 % | ln |
| Fproxy | 20 % | ln |
| Ndyn | 0.03 | |
| z50 | 0.3 Bark | |
| TNR | 2 dB | |
| fixed dB | 3 dB | |
| nFixed | 1 | |
| wobble | 0.3 %-points | |
| jit | 0.3 %-points | |
| eJit | 2 %-points | |
| crest | 0.7 dB | |

The pool spread contains *everything* that differs between real videos: the mic, the distance, the exhaust, the
camera's processing. So "inside the real spread" is a deliberately lenient verdict, and a significant difference is a
real one.

## 3. Known-answer checks (`psy_selftest.py`)

| check | expected | got |
|---|---|---|
| 1 kHz tone, 40 dB SPL, ISO 532-1 loudness | 1 sone | 1.000 |
| narrow-band noise 920–1080 Hz, 60 dB, DIN 45692 | 1 acum | 0.980 |
| 1 kHz tone, 60 dB, 100 % AM at 70 Hz, Daniel & Weber | 1 asper | 1.019 |
| chain level independence (input ×37) | identical | max diff 0 Pa |
| 2345 Hz line at −20 dB re signal RMS added to an idle render (−30 dB: also found) | found as *fixed* | found |
| steady-rpm cruise render (dr650se, follow mode): order lines misread as fixed | 0 | 0 (61 narrow order lines) |
| same render + a line exactly between two orders (28.5·fc, −20 dB) | found as *fixed* | found |

### 3b. Probe: are the tonal renders an artefact of the dead-steady test rpm?

`psy_wobble_probe.mjs` re-renders four follow-mode points with a slow wobble on the target rpm:
rpm·(1 + 0.007·sin 2π·0.4t + 0.0035·sin 2π·1.3t). The measured wobble is 0.43 %, inside the real 0.1–2 %. The results
are in `build/psy/wobble/`.

| point | TNR dB: steady / wobble / real | narrow order lines: steady / wobble / real | Rdw asper: steady / wobble / real |
|---|---|---|---|
| `13_xr650l` cruise 5707 | 13.1 / 0.0 / 0.0 | 147 / 1 / 12 | 0.30 / 0.31 / 0.07 |
| `16_nx650` cruise 4500 | 22.7 / 0.0 / 0.0 | 164 / 2 / 0 | 0.60 / 0.61 / 0.19 |
| `25_fz6` WOT 12160 | 29.5 / 0.0 / 0.0 | 29 / 1 / 1 | 0.035 / 0.043 / 0.112 |
| `31_sx125` cruise 8486 | 27.7 / 0.0 / 0.0 | 101 / 1 / 2 | 0.78 / 0.79 / 0.28 |

The tonality excess disappears with realistic rpm wobble. The roughness excess does not, so it belongs to the sound
itself (finding 1).

<!-- psy:data:begin (generated by research/sounds/scripts/psy/psy_report.py from research/sounds/yt/analysis/psy-gap.json; do not edit by hand) -->

Generated 2026-12-18, metric version `psy-1`: 38 matched operating points, 176 grade-A real segments, 9 CC proxy pairs.

## 4. Summary: where the model leaves the real spread

Counted over the matched operating points that have a spread pool (>= 2 different real videos). "above" / "below" = model significantly above / below the real pool (definition in §2).

| metric | items with a pool | model above | model below | inside the real spread |
|---|---|---|---|---|
| S acum | 34 | 0 | 5 | 29 |
| R dw | 34 | 10 | 0 | 24 |
| R 418-2 | 34 | 8 | 0 | 26 |
| F proxy | 34 | 3 | 3 | 28 |
| N5/N50 | 34 | 0 | 2 | 32 |
| z50 Bark | 34 | 0 | 2 | 32 |
| TNR dB | 34 | 8 | 0 | 26 |
| fixed tones | 33 | 0 | 1 | 32 |
| fixed dB | 33 | 0 | 1 | 32 |
| rpm wobble % | 33 | 9 | 5 | 19 |
| jit % | 34 | 1 | 7 | 26 |
| eJit % | 34 | 1 | 6 | 27 |
| crest dB | 34 | 2 | 8 | 24 |

Specific-loudness shape (total-variation distance between the 24-Bark loudness shares, %; 0 = same shape): model vs its matched real window, against the median distance between two different real videos of the same pool.

| item | model vs matched real | model vs pool mean | real vs real (median pair) |
|---|---|---|---|
| `00_tomos_a35_E8IJI4zEjWg` | 15.0 | 19.4 | 19.1 |
| `01_tomos_a35_E8IJI4zEjWg` | 15.8 | 18.4 | 26.2 |
| `02_tomos_a35_5TbN_C8WEWg` | 17.4 | 18.0 **(outside)** | 6.9 |
| `03_tomos_apn6_hV2FabhQuY8` | 14.9 | 11.8 | 9.5 |
| `04_tomos_apn6_iUGm-vXl2qs` | 9.6 | 11.9 | 9.5 |
| `05_tomos_apn6_Bt_Sy7ssfyk` | 13.0 | 20.1 | 19.4 |
| `06_tomos_d7_aa75H49PIoM` | 20.4 | None | – |
| `07_tomos_d7_vVZm9WnL18g` | 9.7 | 9.4 | 13.4 |
| `08_xr650r__tcog5tEbO8` | 18.4 | 17.1 | 14.7 |
| `09_xr650r_MqazPrSxRjw` | 9.3 | 5.4 | 14.7 |
| `10_xr650r_ioVuzwkp48Q` | 17.7 | 14.9 | 21.4 |
| `11_xr650l_bbxQ4EIdm38` | 6.7 | 6.2 | 18.0 |
| `12_xr650l_xT-QeX5lLBM` | 7.5 | 6.2 | 18.0 |
| `13_xr650l_MCF5o5VCPpU` | 24.1 | 16.7 | 15.9 |
| `14_nx650_2LFxktvqsMU` | 9.7 | 5.4 | 8.2 |
| `15_nx650_6rLUSoyuYtM` | 13.0 | 8.3 | 8.2 |
| `16_nx650_Cjz5XyHzDkY` | 7.0 | 22.3 | 19.9 |
| `17_xt600_RSQBp-xp6Ng` | 19.4 | 14.1 | 33.7 |
| `18_xt600_pOEN5Uor5o0` | 19.5 | 15.8 | 15.9 |
| `19_xt600_8OoTZF_GsF8` | 9.4 | 10.2 | 16.6 |
| `20_dr650se_3hKxjx4oe6Y` | 10.8 | 11.5 | 11.2 |
| `21_dr650se_uU7hbebHmi8` | 5.0 | 11.6 | 11.2 |
| `22_dr650se_Iem3NHPksfI` | 24.8 | 18.7 | 15.9 |
| `23_fz6_QElXFgsRcfs` | 16.4 | 15.7 | 16.6 |
| `24_fz6_YcOuDcIP-ZY` | 22.9 | 16.0 | 16.6 |
| `25_fz6_Ayq75K48VTw` | 19.3 | None | – |
| `26_f900xr_Yk_tY9xAJIo` | 8.3 | 10.9 | 13.7 |
| `27_f900xr_Yk_tY9xAJIo` | 6.3 | 12.2 | 13.7 |
| `28_f900xr_LrRiIiyiqG4` | 14.9 | None | – |
| `29_sx125_v-cU2pkKtvI` | 13.2 | 8.7 | 7.5 |
| `30_sx125_jsFnQNocTMQ` | 4.9 | 7.3 | 7.5 |
| `31_sx125_fQ6UmDsad7g` | 9.4 | None | – |
| `32_sm610_rjnHMStPhV8` | 7.7 | 4.5 | 12.5 |
| `33_sm610_lmOe86DhWKg` | 17.9 | 17.9 | 21.1 |
| `34_vit401g1_KDbdERH9aGY` | 16.5 | 9.6 | 18.4 |
| `35_vit401g1_Lf8hbVh5pbo` | 14.7 | 18.0 | 24.1 |
| `36_vit401g1_Lf8hbVh5pbo` | 10.3 | 11.6 | 15.9 |
| `37_vit401g2_QkYVAYPkr8k` | 16.9 | 19.7 | 15.9 |

Matched points ranked by the number of significant metrics:

| item | condition | pool | n sig | significant metrics (model vs pool median) |
|---|---|---|---|---|
| `02_tomos_a35_5TbN_C8WEWg` | held 7800 rpm, tomos_a35-tecno-bullet, exhaust | bike+class, 2 videos | 10 | S acum ▼ (z -6.2); R dw ▲ (z +5.0); R 418-2 ▲ (z +3.1); F proxy ▼ (z -3.8); N5/N50 ▼ (z -6.6); z50 Bark ▼ (z -3.0); TNR dB ▲ (z +9.9); fixed dB ▼ (z -6.3); fixed tones ▼ (z -4.5); eJit % ▼ (z -4.4) |
| `05_tomos_apn6_Bt_Sy7ssfyk` | wot 6044 rpm, tomos_apn6-stock, rider | bike+class, 3 videos | 7 | S acum ▼ (z -2.0); R dw ▲ (z +5.4); R 418-2 ▲ (z +2.8); TNR dB ▲ (z +9.9); rpm wobble % ▼ (z -3.1); jit % ▼ (z -5.2); eJit % ▼ (z -3.1) |
| `03_tomos_apn6_hV2FabhQuY8` | idle 1906 rpm, tomos_apn6-stock, rear | bike+class, 2 videos | 6 | S acum ▼ (z -4.1); R dw ▲ (z +2.0); R 418-2 ▲ (z +6.0); rpm wobble % ▲ (z +3.4); eJit % ▼ (z -2.4); crest dB ▲ (z +5.3) |
| `17_xt600_RSQBp-xp6Ng` | cruise 2816 rpm, xt600-stock, onboard | bike+class, 2 videos | 6 | R dw ▲ (z +2.2); R 418-2 ▲ (z +2.9); rpm wobble % ▼ (z -3.9); jit % ▼ (z -10.4); eJit % ▼ (z -2.1); crest dB ▼ (z -3.9) |
| `04_tomos_apn6_iUGm-vXl2qs` | idle 1643 rpm, tomos_apn6-stock, rear | bike+class, 2 videos | 5 | S acum ▼ (z -4.0); R dw ▲ (z +2.0); R 418-2 ▲ (z +5.6); eJit % ▼ (z -2.0); crest dB ▲ (z +4.8) |
| `10_xr650r_ioVuzwkp48Q` | cruise 3760 rpm, xr650r-stock-uncorked, onboard | family+group, 4 videos | 5 | R dw ▲ (z +2.6); R 418-2 ▲ (z +7.6); F proxy ▲ (z +3.5); rpm wobble % ▼ (z -3.6); jit % ▼ (z -4.7) |
| `07_tomos_d7_vVZm9WnL18g` | wot 11580 rpm, tomos_d7-chamber, side | bike+group, 2 videos | 4 | F proxy ▼ (z -8.0); N5/N50 ▼ (z -4.1); TNR dB ▲ (z +15.0); eJit % ▼ (z -3.8) |
| `15_nx650_6rLUSoyuYtM` | idle 1329 rpm, nx650-stock, exhaust | bike+class, 3 videos | 4 | S acum ▼ (z -4.1); z50 Bark ▼ (z -2.2); rpm wobble % ▲ (z +3.6); crest dB ▼ (z -2.1) |
| `16_nx650_Cjz5XyHzDkY` | cruise 4500 rpm, nx650-stock, side | family+group, 3 videos | 4 | F proxy ▲ (z +2.5); TNR dB ▲ (z +11.3); jit % ▼ (z -2.0); crest dB ▼ (z -3.5) |
| `35_vit401g1_Lf8hbVh5pbo` | cruise 3627 rpm, vit401g1-stock, onboard | family+group, 4 videos | 4 | R 418-2 ▲ (z +6.0); F proxy ▲ (z +2.6); rpm wobble % ▼ (z -2.1); jit % ▼ (z -4.7) |
| `23_fz6_QElXFgsRcfs` | idle 1251 rpm, fz6-stock, rear | bike+class, 4 videos | 3 | rpm wobble % ▲ (z +4.1); jit % ▲ (z +3.2); crest dB ▼ (z -2.6) |
| `24_fz6_YcOuDcIP-ZY` | idle 1316 rpm, fz6-stock, rear | bike+class, 4 videos | 3 | rpm wobble % ▲ (z +5.2); eJit % ▲ (z +2.2); crest dB ▼ (z -2.4) |
| `33_sm610_lmOe86DhWKg` | cruise 3988 rpm, sm610-stock, rider | family+group, 5 videos | 3 | rpm wobble % ▼ (z -2.3); jit % ▼ (z -3.1); crest dB ▼ (z -4.1) |
| `00_tomos_a35_E8IJI4zEjWg` | idle 2020 rpm, tomos_a35-stock, rider | bike+class, 4 videos | 2 | F proxy ▼ (z -2.2); rpm wobble % ▲ (z +3.1) |
| `08_xr650r__tcog5tEbO8` | idle 1810 rpm, xr650r-stock-uncorked, exhaust | bike+class, 4 videos | 2 | R dw ▲ (z +3.9); rpm wobble % ▲ (z +2.2) |
| `18_xt600_pOEN5Uor5o0` | wot 5400 rpm, xt600-gpr, onboard | family+group, 4 videos | 2 | TNR dB ▲ (z +4.5); crest dB ▼ (z -2.2) |
| `19_xt600_8OoTZF_GsF8` | fastidle 2321 rpm, xt600-stock, rear | bike+class, 2 videos | 2 | R 418-2 ▲ (z +2.6); jit % ▼ (z -2.8) |
| `01_tomos_a35_E8IJI4zEjWg` | cruise 6590 rpm, tomos_a35-stock, rider | bike+group, 4 videos | 1 | TNR dB ▲ (z +10.8) |
| `09_xr650r_MqazPrSxRjw` | idle 1511 rpm, xr650r-stock, rear | bike+class, 4 videos | 1 | R dw ▲ (z +3.5) |
| `13_xr650l_MCF5o5VCPpU` | cruise 5707 rpm, xr650l-stock, rider | family+group, 4 videos | 1 | TNR dB ▲ (z +6.5) |
| `14_nx650_2LFxktvqsMU` | idle 1266 rpm, nx650-stock, rear | bike+class, 3 videos | 1 | rpm wobble % ▲ (z +3.4) |
| `22_dr650se_Iem3NHPksfI` | cruise 5246 rpm, dr650-yoshimura-rs2, onboard | family+group, 4 videos | 1 | crest dB ▼ (z -2.7) |
| `26_f900xr_Yk_tY9xAJIo` | idle 1449 rpm, f900xr-stock, rear | bike+class, 4 videos | 1 | rpm wobble % ▲ (z +2.3) |
| `27_f900xr_Yk_tY9xAJIo` | idle 1343 rpm, f900xr-mivv-xm1, rear | bike+class, 4 videos | 1 | rpm wobble % ▲ (z +2.5) |
| `29_sx125_v-cU2pkKtvI` | idle 2063 rpm, sx125-stock-e5, rear | bike+class, 4 videos | 1 | R dw ▲ (z +2.2) |
| `30_sx125_jsFnQNocTMQ` | idle 1933 rpm, sx125-stock-e5plus, rear | bike+class, 4 videos | 1 | R dw ▲ (z +2.0) |
| `36_vit401g1_Lf8hbVh5pbo` | cruise 5067 rpm, vit401g1-leovince-lv10-ti, onboard | family+group, 4 videos | 1 | TNR dB ▲ (z +4.5) |
| `06_tomos_d7_aa75H49PIoM` | held 7500 rpm, tomos_d7-chamber, rear | none, 0 videos | 0 | – |
| `11_xr650l_bbxQ4EIdm38` | idle 1258 rpm, xr650l-stock, rear | bike+class, 3 videos | 0 | – |
| `12_xr650l_xT-QeX5lLBM` | idle 1690 rpm, xr650l-stock, rear | bike+class, 3 videos | 0 | – |
| `20_dr650se_3hKxjx4oe6Y` | idle 1303 rpm, dr650se-stock, rear | bike+class, 4 videos | 0 | – |
| `21_dr650se_uU7hbebHmi8` | idle 1307 rpm, dr650se-stock, rear | bike+class, 4 videos | 0 | – |
| `25_fz6_Ayq75K48VTw` | wot 12160 rpm, fz6-stock, rider | none, 0 videos | 0 | – |
| `28_f900xr_LrRiIiyiqG4` | cruise 4324 rpm, f900xr-stock, rider | none, 0 videos | 0 | – |
| `31_sx125_fQ6UmDsad7g` | cruise 8486 rpm, sx125-arrow-thunder, rider | none, 0 videos | 0 | – |
| `32_sm610_rjnHMStPhV8` | idle 1703 rpm, sm610-fullpower, rear | family+group, 19 videos | 0 | – |
| `34_vit401g1_KDbdERH9aGY` | idle 1801 rpm, vit401g1-stock, exhaust | bike+class, 2 videos | 0 | – |
| `37_vit401g2_QkYVAYPkr8k` | cruise 5111 rpm, vit401g2-stock, onboard | family+group, 4 videos | 0 | – |

## 5. Per-bike tables (model vs real)

Per matched point three rows: **model** (render at the measured rpm; bold + ▲/▼ = significant), **real** (the matched video window), **pool** = median [min–max] of the per-video medians of the real pool (same bike and condition, different videos). Units in §2. `–` = not measurable (no rpm, too few cycles) or no pool.

### xr650r → model `xr650r`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `_tcog5tEbO8` idle 1810 | model | 0.92 | **1.32** ▲ | 1.06 | 0.76 | 1.079 | 4.1 | 0.0 | 0 | -40 | **3.3** ▲ | 4.0 | 9 | 12.1 |
| (xr650r-stock-uncorked, exhaust) | real | 1.14 | 0.30 | 0.68 | 0.59 | 1.135 | 7.6 | 0.0 | 0 | -40 | 2.1 | 2.1 | 14 | 13.1 |
| pool: bike+class, 4 v / 4 seg | pool | 1.22 [1.13–1.74] | 0.27 [0.16–0.42] | 0.61 [0.45–0.91] | 0.66 [0.54–0.83] | 1.121 [1.068–1.144] | 7.2 [6.3–10.9] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.8 [0.9–2.4] | 2.6 [2.1–4.8] | 16 [3–19] | 10.9 [9.5–13.1] |
| `MqazPrSxRjw` idle 1511 | model | 1.34 | **1.15** ▲ | 0.95 | 0.73 | 1.072 | 9.2 | 0.0 | 0 | -40 | 2.5 | 3.8 | 6 | 13.2 |
| (xr650r-stock, rear) | real | 1.74 | 0.42 | 0.56 | 0.83 | 1.068 | 10.9 | 0.0 | 0 | -40 | 0.9 | 3.0 | 3 | 10.8 |
| pool: bike+class, 4 v / 4 seg | pool | 1.22 [1.13–1.74] | 0.27 [0.16–0.42] | 0.61 [0.45–0.91] | 0.66 [0.54–0.83] | 1.121 [1.068–1.144] | 7.2 [6.3–10.9] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.8 [0.9–2.4] | 2.6 [2.1–4.8] | 16 [3–19] | 10.9 [9.5–13.1] |
| `ioVuzwkp48Q` cruise 3760 | model | 0.96 | **2.94** ▲ | **3.17** ▲ | **1.27** ▲ | 1.183 | 5.4 | 0.0 | 0 | -40 | **0.0** ▼ | **0.6** ▼ | 3 | 11.7 |
| (xr650r-stock-uncorked, onboard) | real | 0.81 | 0.36 | 1.55 | 0.74 | 1.129 | 4.4 | 0.0 | 0 | -40 | 0.7 | 3.2 | 8 | 9.7 |
| pool: family+group, 4 v / 13 seg | pool | 1.03 [0.66–1.27] | 0.31 [0.13–0.92] | 1.10 [0.99–1.25] | 0.53 [0.43–0.73] | 1.124 [1.083–1.237] | 5.8 [4.1–9.7] | 0.0 [0.0–0.0] | 0 [0–1] | -39 [-40–-29] | 1.3 [0.9–1.7] | 3.5 [3.1–4.5] | 14 [10–34] | 11.7 [10.9–12.1] |

### xr650l → model `xr650l`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `bbxQ4EIdm38` idle 1258 | model | 1.24 | 0.65 | 0.71 | 0.75 | 1.090 | 8.1 | 0.0 | 0 | -40 | 2.3 | 2.8 | 4 | 11.2 |
| (xr650l-stock, rear) | real | 1.22 | 0.19 | 0.36 | 0.79 | 1.121 | 9.2 | 0.0 | 0 | -40 | 1.7 | 2.6 | 8 | 11.3 |
| pool: bike+class, 3 v / 7 seg | pool | 1.12 [0.75–1.25] | 0.69 [0.19–2.66] | 0.81 [0.57–1.23] | 0.77 [0.66–1.05] | 1.200 [1.143–1.306] | 8.1 [5.2–9.8] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.7 [1.2–2.3] | 2.4 [1.8–5.2] | 8 [5–17] | 11.6 [8.9–13.3] |
| `xT-QeX5lLBM` idle 1690 | model | 1.24 | 0.65 | 0.71 | 0.75 | 1.090 | 8.1 | 0.0 | 0 | -40 | 2.3 | 2.8 | 4 | 11.2 |
| (xr650l-stock, rear) | real | 1.31 | 0.49 | 0.69 | 0.58 | 1.114 | 9.3 | 0.0 | 0 | -40 | 1.2 | 1.5 | 8 | 12.6 |
| pool: bike+class, 3 v / 7 seg | pool | 1.12 [0.75–1.25] | 0.69 [0.19–2.66] | 0.81 [0.57–1.23] | 0.77 [0.66–1.05] | 1.200 [1.143–1.306] | 8.1 [5.2–9.8] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.7 [1.2–2.3] | 2.4 [1.8–5.2] | 8 [5–17] | 11.6 [8.9–13.3] |
| `MCF5o5VCPpU` cruise 5707 | model | 1.06 | 0.30 | 2.31 | 0.41 | 1.041 | 7.2 | **13.1** ▲ | 1 | -40 | 0.0 | 0.2 | 4 | 9.3 |
| (xr650l-stock, rider) | real | 0.77 | 0.07 | 1.36 | 0.44 | 1.049 | 4.7 | 0.0 | 0 | -40 | 0.1 | 10.1 | 12 | 9.6 |
| pool: family+group, 4 v / 17 seg | pool | 0.81 [0.59–1.15] | 0.55 [0.10–2.59] | 1.66 [1.11–2.91] | 0.45 [0.40–0.83] | 1.081 [1.060–1.193] | 5.2 [4.0–6.5] | 0.0 [0.0–0.0] | 2 [0–3] | -26 [-40–-25] | 0.6 [0.4–1.6] | 2.9 [1.9–7.1] | 10 [8–24] | 11.2 [10.5–12.7] |

Fixed narrow tones (do not follow the revs): model `MCF5o5VCPpU` cruise: 7922 Hz (+12 dB).

### nx650 → model `nx650`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `2LFxktvqsMU` idle 1266 | model | 1.20 | 0.69 | 0.83 | 0.79 | 1.081 | 7.8 | 0.0 | 0 | -40 | **2.4** ▲ | 2.6 | 4 | 10.9 |
| (nx650-stock, rear) | real | 1.18 | 0.44 | 0.76 | 0.93 | 1.106 | 5.8 | 0.0 | 0 | -40 | 1.0 | 4.2 | 13 | 11.6 |
| pool: bike+class, 3 v / 4 seg | pool | 1.21 [1.14–1.24] | 0.43 [0.36–1.25] | 0.91 [0.77–0.97] | 0.88 [0.62–1.25] | 1.147 [1.072–1.256] | 6.9 [5.9–7.6] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.3 [1.2–1.5] | 3.4 [2.2–5.9] | 10 [5–23] | 12.3 [10.9–12.9] |
| `6rLUSoyuYtM` idle 1329 | model | **1.00** ▼ | 0.73 | 0.83 | 0.76 | 1.063 | **5.0** ▼ | 0.0 | 0 | -40 | **2.4** ▲ | 3.5 | 5 | **10.1** ▼ |
| (nx650-stock, exhaust) | real | 1.16 | 1.20 | 0.89 | 1.28 | 1.302 | 7.7 | 0.0 | 0 | -40 | 1.3 | 5.6 | 30 | 13.2 |
| pool: bike+class, 3 v / 4 seg | pool | 1.21 [1.14–1.24] | 0.43 [0.36–1.25] | 0.91 [0.77–0.97] | 0.88 [0.62–1.25] | 1.147 [1.072–1.256] | 6.9 [5.9–7.6] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.3 [1.2–1.5] | 3.4 [2.2–5.9] | 10 [5–23] | 12.3 [10.9–12.9] |
| `Cjz5XyHzDkY` cruise 4500 | model | 1.19 | 0.59 | 2.44 | **0.70** ▲ | 1.047 | 7.5 | **22.7** ▲ | 0 | -40 | 0.0 | **0.0** ▼ | 7 | **8.0** ▼ |
| (nx650-stock, side) | real | 1.47 | 0.18 | 0.75 | 0.94 | 3.019 | 8.6 | 0.0 | 1 | -40 | 3.1 | 7.9 | 151 | 14.2 |
| pool: family+group, 3 v / 18 seg | pool | 0.86 [0.59–1.20] | 0.24 [0.12–0.99] | 1.21 [1.06–2.08] | 0.45 [0.40–0.47] | 1.079 [1.065–1.166] | 4.8 [4.0–6.8] | 0.0 [0.0–0.0] | 1 [0–3] | -32 [-40–-25] | 0.6 [0.6–1.9] | 3.5 [2.3–5.6] | 11 [10–24] | 10.8 [10.5–12.0] |

Fixed narrow tones (do not follow the revs): real `Cjz5XyHzDkY` cruise: 4507 Hz (+10 dB).

### xt600 → model `xt600`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `RSQBp-xp6Ng` cruise 2816 | model | 1.13 | **1.78** ▲ | **1.78** ▲ | 0.94 | 1.176 | 5.8 | 0.0 | 0 | -40 | **0.0** ▼ | **0.1** ▼ | **4** ▼ | **8.9** ▼ |
| (xt600-stock, onboard) | real | 1.27 | 0.92 | 1.25 | 0.62 | 1.140 | 9.7 | 0.0 | 0 | -40 | 1.7 | 3.4 | 10 | 11.6 |
| pool: bike+class, 2 v / 2 seg | pool | 0.96 [0.66–1.27] | 0.67 [0.49–0.92] | 1.11 [0.99–1.25] | 0.67 [0.62–0.73] | 1.124 [1.109–1.140] | 6.9 [4.1–9.7] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.4 [1.2–1.7] | 3.2 [3.1–3.4] | 13 [10–17] | 11.7 [11.6–11.7] |
| `pOEN5Uor5o0` wot 5400 | model | 0.97 | 1.85 | 2.73 | 0.99 | 1.102 | 4.6 | **9.0** ▲ | 0 | -40 | 0.0 | 0.2 | 6 | **9.1** ▼ |
| (xt600-gpr, onboard) | real | 0.72 | 3.11 | 2.98 | 1.26 | 1.125 | 5.6 | 0.0 | 0 | -40 | 2.5 | 1.9 | 18 | 13.8 |
| pool: family+group, 4 v / 17 seg | pool | 0.81 [0.59–1.15] | 0.55 [0.10–2.59] | 1.66 [1.11–2.91] | 0.45 [0.40–0.83] | 1.081 [1.060–1.193] | 5.2 [4.0–6.5] | 0.0 [0.0–0.0] | 2 [0–3] | -26 [-40–-25] | 0.6 [0.4–1.6] | 2.9 [1.9–7.1] | 10 [8–24] | 11.2 [10.5–12.7] |
| `8OoTZF_GsF8` fastidle 2321 | model | 1.14 | 0.77 | **1.63** ▲ | 0.45 | 1.077 | 7.3 | 0.0 | 0 | -40 | 0.0 | **1.2** ▼ | 8 | 9.6 |
| (xt600-stock, rear) | real | 1.17 | 0.65 | 1.06 | 0.55 | 1.137 | 9.2 | 0.0 | 0 | -40 | 0.6 | 3.9 | 9 | 10.8 |
| pool: bike+class, 2 v / 2 seg | pool | 1.31 [1.17–1.45] | 0.39 [0.24–0.65] | 0.90 [0.77–1.06] | 0.56 [0.55–0.56] | 1.099 [1.061–1.137] | 7.5 [5.8–9.2] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.2 [0.6–1.8] | 3.3 [2.8–3.9] | 11 [9–12] | 10.6 [10.4–10.8] |

### dr650se → model `dr650se`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `3hKxjx4oe6Y` idle 1303 | model | 1.23 | 0.80 | 0.99 | 0.69 | 1.088 | 8.1 | 0.0 | 0 | -40 | 2.3 | 2.3 | 4 | 11.1 |
| (dr650se-stock, rear) | real | 1.36 | 0.48 | 0.81 | 1.06 | 1.133 | 8.6 | 0.0 | 0 | -40 | 1.4 | 2.4 | 22 | 12.6 |
| pool: bike+class, 4 v / 12 seg | pool | 1.01 [0.85–1.37] | 0.81 [0.23–2.11] | 0.83 [0.55–1.02] | 0.96 [0.67–1.35] | 1.198 [1.087–1.230] | 4.4 [4.0–7.8] | 0.0 [0.0–0.0] | 0 [0–2] | -40 [-40–-40] | 1.5 [1.4–2.6] | 2.9 [2.7–5.3] | 8 [6–14] | 12.2 [10.7–13.3] |
| `uU7hbebHmi8` idle 1307 | model | 1.23 | 0.82 | 0.91 | 0.69 | 1.086 | 8.1 | 0.0 | 0 | -40 | 1.7 | 2.1 | 2 | 11.2 |
| (dr650se-stock, rear) | real | 1.13 | 0.59 | 0.77 | 0.99 | 1.166 | 7.4 | 0.0 | 0 | -40 | 2.0 | 2.7 | 7 | 11.5 |
| pool: bike+class, 4 v / 12 seg | pool | 1.01 [0.85–1.37] | 0.81 [0.23–2.11] | 0.83 [0.55–1.02] | 0.96 [0.67–1.35] | 1.198 [1.087–1.230] | 4.4 [4.0–7.8] | 0.0 [0.0–0.0] | 0 [0–2] | -40 [-40–-40] | 1.5 [1.4–2.6] | 2.9 [2.7–5.3] | 8 [6–14] | 12.2 [10.7–13.3] |
| `Iem3NHPksfI` cruise 5246 | model | 1.01 | 2.08 | 2.86 | 0.90 | 1.095 | 4.5 | 0.0 | 0 | -40 | 0.0 | 0.2 | 2 | **9.2** ▼ |
| (dr650-yoshimura-rs2, onboard) | real | 0.59 | 0.88 | 2.02 | 0.45 | 1.071 | 4.0 | 0.0 | 1 | -26 | 0.6 | 2.4 | 10 | 10.8 |
| pool: family+group, 4 v / 18 seg | pool | 0.81 [0.59–1.19] | 0.53 [0.10–2.59] | 1.63 [1.11–2.91] | 0.45 [0.40–0.83] | 1.081 [1.060–1.237] | 5.2 [4.0–6.8] | 0.0 [0.0–0.0] | 1 [0–3] | -30 [-40–-25] | 0.6 [0.4–2.4] | 3.4 [1.9–7.1] | 10 [8–34] | 11.2 [10.5–12.1] |

Fixed narrow tones (do not follow the revs): real `Iem3NHPksfI` cruise: 630 Hz (+14 dB).

### sm610 → model `sm610`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `rjnHMStPhV8` idle 1703 | model | 1.19 | 0.81 | 0.88 | 0.60 | 1.049 | 6.7 | 0.0 | 0 | -40 | 1.5 | 1.6 | 4 | 8.8 |
| (sm610-fullpower, rear) | real | 1.19 | 1.83 | 1.22 | 1.18 | 1.467 | 7.0 | 0.0 | 0 | -40 | 1.7 | 6.2 | 33 | 11.5 |
| pool: family+group, 19 v / 38 seg | pool | 1.14 [0.75–1.79] | 0.43 [0.16–2.66] | 0.81 [0.45–1.23] | 0.73 [0.53–1.35] | 1.147 [1.054–1.467] | 6.9 [4.0–11.3] | 0.0 [0.0–0.0] | 0 [0–2] | -40 [-40–-15] | 1.7 [0.9–2.6] | 3.2 [1.8–8.4] | 11 [5–33] | 11.6 [8.9–14.4] |
| `lmOe86DhWKg` cruise 3988 | model | 0.65 | 2.04 | 2.08 | 0.73 | 1.095 | 3.4 | 0.0 | 1 | -40 | **0.0** ▼ | **0.1** ▼ | 5 | **8.7** ▼ |
| (sm610-stock, rider) | real | 0.94 | 0.25 | 1.32 | 0.38 | 1.108 | 5.6 | 0.0 | 0 | -40 | 2.3 | 6.5 | 11 | 9.8 |
| pool: family+group, 5 v / 16 seg | pool | 0.88 [0.59–1.27] | 0.49 [0.12–0.99] | 1.21 [0.99–2.11] | 0.47 [0.44–0.73] | 1.109 [1.052–1.166] | 4.8 [4.0–9.7] | 0.0 [0.0–0.0] | 0 [0–3] | -40 [-40–-25] | 1.2 [0.6–1.9] | 3.4 [1.2–4.0] | 11 [8–24] | 11.6 [10.8–12.0] |

Fixed narrow tones (do not follow the revs): model `lmOe86DhWKg` cruise: 482 Hz (+12 dB).

### vit401 → model `vit401g1`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `KDbdERH9aGY` idle 1801 | model | 1.09 | 0.96 | 1.08 | 0.59 | 1.075 | 5.2 | 0.0 | 0 | -40 | 1.9 | 4.6 | 5 | 11.4 |
| (vit401g1-stock, exhaust) | real | 1.30 | 0.25 | 0.73 | 0.56 | 1.055 | 8.9 | 0.0 | 1 | -18 | 1.7 | 6.4 | 8 | 11.5 |
| pool: bike+class, 2 v / 6 seg | pool | 1.17 [1.02–1.32] | 0.37 [0.24–0.56] | 0.82 [0.68–0.98] | 0.56 [0.53–0.59] | 1.141 [1.054–1.227] | 7.0 [5.0–9.0] | 0.0 [0.0–0.0] | 0 [0–1] | -28 [-40–-15] | 2.3 [2.3–2.3] | 7.0 [5.6–8.4] | 11 [8–14] | 12.9 [11.5–14.4] |
| `Lf8hbVh5pbo` cruise 3627 | model | 1.39 | 1.39 | **2.38** ▲ | **0.99** ▲ | 1.111 | 8.7 | 0.0 | 0 | -40 | **0.0** ▼ | **0.1** ▼ | 4 | 10.4 |
| (vit401g1-stock, onboard) | real | 1.27 | 0.10 | 0.76 | 0.59 | 1.059 | 8.3 | 0.0 | 1 | -29 | 1.4 | 1.6 | 13 | 10.1 |
| pool: family+group, 4 v / 8 seg | pool | 1.05 [0.66–1.27] | 0.30 [0.14–0.92] | 0.99 [0.88–1.25] | 0.58 [0.45–0.73] | 1.124 [1.097–1.237] | 6.5 [4.1–9.7] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-34] | 1.4 [0.6–2.1] | 3.2 [2.4–4.0] | 14 [10–34] | 11.6 [11.4–11.7] |
| `Lf8hbVh5pbo` cruise 5067 | model | 1.09 | 1.70 | 2.85 | 0.84 | 1.061 | 5.9 | **9.0** ▲ | 0 | -40 | 0.0 | 0.1 | 2 | 10.6 |
| (vit401g1-leovince-lv10-ti, onboard) | real | 1.22 | 0.28 | 1.53 | 0.60 | 1.074 | 6.8 | 0.0 | 2 | -24 | 2.3 | 1.8 | 10 | 12.0 |
| pool: family+group, 4 v / 19 seg | pool | 0.81 [0.59–1.20] | 0.48 [0.10–2.59] | 1.58 [1.11–2.91] | 0.46 [0.40–0.83] | 1.081 [1.060–1.166] | 5.2 [4.0–6.8] | 0.0 [0.0–0.0] | 1 [0–3] | -29 [-40–-25] | 0.6 [0.4–1.9] | 2.9 [1.9–7.1] | 10 [8–24] | 11.2 [10.5–12.0] |
| `QkYVAYPkr8k` cruise 5111 | model | 1.17 | 1.62 | 2.77 | 0.74 | 1.058 | 7.2 | 0.0 | 0 | -40 | 0.0 | 0.1 | 3 | 10.1 |
| (vit401g2-stock, onboard) | real | 0.85 | 0.10 | 0.94 | 0.45 | 1.060 | 4.5 | 0.0 | – | – | – | 6.7 | 14 | 10.3 |
| pool: family+group, 4 v / 19 seg | pool | 0.81 [0.59–1.20] | 0.48 [0.10–2.59] | 1.58 [1.11–2.91] | 0.46 [0.40–0.83] | 1.081 [1.060–1.166] | 5.2 [4.0–6.8] | 0.0 [0.0–0.0] | 1 [0–3] | -29 [-40–-25] | 0.6 [0.4–1.9] | 2.9 [1.9–7.1] | 10 [8–24] | 11.2 [10.5–12.0] |

Fixed narrow tones (do not follow the revs): real `KDbdERH9aGY` idle: 335 Hz (+19 dB); real `Lf8hbVh5pbo` cruise: 1674 Hz (+9 dB); real `Lf8hbVh5pbo` cruise: 185 Hz (+9 dB), 1549 Hz (+8 dB).

### sx125 → model `sx125`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `v-cU2pkKtvI` idle 2063 | model | 1.28 | **0.66** ▲ | 0.91 | 0.42 | 1.036 | 7.0 | 0.0 | 0 | -40 | 1.4 | 1.1 | 3 | 10.8 |
| (sx125-stock-e5, rear) | real | 1.45 | 0.22 | 0.74 | 0.60 | 1.110 | 8.5 | 0.0 | 0 | -40 | 1.0 | 3.4 | 19 | 13.7 |
| pool: bike+class, 4 v / 6 seg | pool | 1.35 [1.24–1.52] | 0.24 [0.13–0.38] | 0.77 [0.60–1.14] | 0.53 [0.41–0.56] | 1.085 [1.066–1.210] | 7.9 [7.1–8.9] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.2 [0.8–1.5] | 2.4 [1.4–3.4] | 14 [7–26] | 12.6 [9.1–13.0] |
| `jsFnQNocTMQ` idle 1933 | model | 1.31 | **0.59** ▲ | 0.91 | 0.46 | 1.033 | 7.7 | 0.0 | 0 | -40 | 1.2 | 1.0 | 4 | 11.1 |
| (sx125-stock-e5plus, rear) | real | 1.24 | 0.37 | 1.18 | 0.56 | 1.062 | 7.1 | 0.0 | 0 | -40 | 1.7 | 1.8 | 13 | 12.4 |
| pool: bike+class, 4 v / 6 seg | pool | 1.35 [1.24–1.52] | 0.24 [0.13–0.38] | 0.77 [0.60–1.14] | 0.53 [0.41–0.56] | 1.085 [1.066–1.210] | 7.9 [7.1–8.9] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.2 [0.8–1.5] | 2.4 [1.4–3.4] | 14 [7–26] | 12.6 [9.1–13.0] |
| `fQ6UmDsad7g` cruise 8486 | model | 0.83 | 0.78 | 2.22 | 0.32 | 1.026 | 5.1 | 27.7 | 2 | -40 | 0.0 | 0.9 | 4 | 8.3 |
| (sx125-arrow-thunder, rider) | real | 1.01 | 0.28 | 1.08 | 0.60 | 1.129 | 5.9 | 0.0 | 6 | -14 | 1.0 | 4.0 | 22 | 10.9 |
| pool: none, 0 v / 0 seg | pool | – | – | – | – | – | – | – | – | – | – | – | – | – |

Fixed narrow tones (do not follow the revs): model `fQ6UmDsad7g` cruise: 1243 Hz (+9 dB), 7887 Hz (+9 dB); real `fQ6UmDsad7g` cruise: 740 Hz (+19 dB), 425 Hz (+14 dB), 461 Hz (+12 dB), 1488 Hz (+10 dB).

### fz6 → model `fz6`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `QElXFgsRcfs` idle 1251 | model | 0.95 | 0.40 | 1.27 | 0.59 | 1.174 | 4.3 | 0.0 | 0 | -40 | **2.2** ▲ | **18.0** ▲ | 17 | **8.2** ▼ |
| (fz6-stock, rear) | real | 0.87 | 0.54 | 1.67 | 0.85 | 1.271 | 4.2 | 0.0 | 6 | -40 | 1.0 | 6.9 | 12 | 11.2 |
| pool: bike+class, 4 v / 5 seg | pool | 1.12 [0.84–1.55] | 0.30 [0.09–0.62] | 1.48 [0.79–2.14] | 0.58 [0.56–1.08] | 1.143 [1.041–1.244] | 5.5 [3.9–9.6] | 0.0 [0.0–0.0] | 0 [0–3] | -40 [-40–-40] | 0.8 [0.5–1.4] | 13.0 [10.1–13.5] | 12 [6–15] | 10.8 [9.7–12.1] |
| `YcOuDcIP-ZY` idle 1316 | model | 0.95 | 0.39 | 1.36 | 0.64 | 1.200 | 4.3 | 0.0 | 0 | -40 | **2.6** ▲ | 14.9 | **21** ▲ | **8.4** ▼ |
| (fz6-stock, rear) | real | 1.55 | 0.09 | 0.79 | 0.56 | 1.041 | 9.6 | 0.0 | 0 | -40 | 1.4 | 13.1 | 6 | 9.7 |
| pool: bike+class, 4 v / 5 seg | pool | 1.12 [0.84–1.55] | 0.30 [0.09–0.62] | 1.48 [0.79–2.14] | 0.58 [0.56–1.08] | 1.143 [1.041–1.244] | 5.5 [3.9–9.6] | 0.0 [0.0–0.0] | 0 [0–3] | -40 [-40–-40] | 0.8 [0.5–1.4] | 13.0 [10.1–13.5] | 12 [6–15] | 10.8 [9.7–12.1] |
| `Ayq75K48VTw` wot 12160 | model | 1.19 | 0.04 | 0.64 | 0.36 | 1.022 | 7.7 | 29.5 | 1 | -40 | 0.0 | 2.1 | 3 | 7.4 |
| (fz6-stock, rider) | real | 1.44 | 0.11 | 0.37 | 0.72 | 1.091 | 8.4 | 0.0 | 2 | -20 | 0.8 | 15.1 | 24 | 10.6 |
| pool: none, 0 v / 0 seg | pool | – | – | – | – | – | – | – | – | – | – | – | – | – |

Fixed narrow tones (do not follow the revs): real `QElXFgsRcfs` idle: 4178 Hz (+12 dB), 4137 Hz (+10 dB), 5610 Hz (+9 dB), 6879 Hz (+9 dB); model `Ayq75K48VTw` wot: 3413 Hz (+9 dB); real `Ayq75K48VTw` wot: 1014 Hz (+20 dB), 811 Hz (+11 dB).

### f900xr → model `f900xr`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `Yk_tY9xAJIo` idle 1449 | model | 1.35 | 0.81 | 0.78 | 0.68 | 1.071 | 9.1 | 0.0 | 1 | -40 | **2.6** ▲ | 5.7 | 7 | 10.3 |
| (f900xr-stock, rear) | real | 1.37 | 0.23 | 0.42 | 1.62 | 1.064 | 9.4 | 0.0 | 2 | -40 | 3.4 | 9.1 | 30 | 9.3 |
| pool: bike+class, 4 v / 5 seg | pool | 1.22 [1.04–1.35] | 0.38 [0.21–0.72] | 0.58 [0.32–1.50] | 0.74 [0.66–1.19] | 1.125 [1.045–1.179] | 6.3 [4.2–9.2] | 0.0 [0.0–0.0] | 0 [0–5] | -40 [-40–-33] | 1.2 [0.9–2.2] | 3.0 [1.8–5.8] | 9 [8–31] | 10.5 [9.4–11.4] |
| `Yk_tY9xAJIo` idle 1343 | model | 1.40 | 0.75 | 0.71 | 0.73 | 1.084 | 9.6 | 0.0 | 0 | -40 | **2.7** ▲ | 2.9 | 9 | 9.4 |
| (f900xr-mivv-xm1, rear) | real | 1.34 | 0.31 | 0.49 | 0.87 | 1.275 | 9.0 | 0.0 | 0 | -40 | 1.1 | 2.5 | 33 | 9.8 |
| pool: bike+class, 4 v / 5 seg | pool | 1.22 [1.04–1.35] | 0.38 [0.21–0.72] | 0.58 [0.32–1.50] | 0.74 [0.66–1.19] | 1.125 [1.045–1.179] | 6.3 [4.2–9.2] | 0.0 [0.0–0.0] | 0 [0–5] | -40 [-40–-33] | 1.2 [0.9–2.2] | 3.0 [1.8–5.8] | 9 [8–31] | 10.5 [9.4–11.4] |
| `LrRiIiyiqG4` cruise 4324 | model | 0.94 | 1.28 | 2.15 | 0.67 | 1.061 | 6.6 | 18.3 | 1 | -38 | 0.0 | 0.1 | 2 | 9.1 |
| (f900xr-stock, rider) | real | 1.09 | 0.05 | 0.82 | 0.28 | 1.096 | 7.5 | 0.0 | 1 | -23 | 1.4 | 0.9 | 20 | 8.2 |
| pool: none, 0 v / 0 seg | pool | – | – | – | – | – | – | – | – | – | – | – | – | – |

Fixed narrow tones (do not follow the revs): model `Yk_tY9xAJIo` idle: 4764 Hz (+10 dB); real `Yk_tY9xAJIo` idle: 7299 Hz (+9 dB), 7268 Hz (+8 dB); model `LrRiIiyiqG4` cruise: 673 Hz (+14 dB); real `LrRiIiyiqG4` cruise: 289 Hz (+14 dB).

### tomos-a35 → model `tomos_a35`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `E8IJI4zEjWg` idle 2020 | model | 0.97 | 1.65 | 1.91 | **0.65** ▼ | 1.163 | 8.2 | 0.0 | 0 | -40 | **2.8** ▲ | 5.7 | 19 | 18.2 |
| (tomos_a35-stock, rider) | real | 1.36 | 0.09 | 0.46 | 0.87 | 1.121 | 8.7 | 0.0 | – | – | – | 6.7 | 10 | 8.3 |
| pool: bike+class, 4 v / 9 seg | pool | 1.26 [1.19–2.04] | 0.86 [0.15–2.69] | 0.98 [0.47–1.51] | 1.16 [0.86–1.56] | 1.225 [1.135–1.402] | 8.8 [8.7–14.9] | 0.0 [0.0–0.0] | 0 [0–4] | -40 [-40–-32] | 1.3 [0.6–1.5] | 10.9 [6.7–16.9] | 36 [20–40] | 13.8 [11.4–16.8] |
| `E8IJI4zEjWg` cruise 6590 | model | 1.06 | 0.10 | 1.59 | 0.41 | 1.027 | 8.7 | **21.7** ▲ | 0 | -40 | 0.0 | 1.2 | 8 | 9.3 |
| (tomos_a35-stock, rider) | real | 1.30 | 0.14 | 1.26 | 0.47 | 1.056 | 10.5 | 0.0 | 1 | -17 | 3.4 | 3.9 | 13 | 10.0 |
| pool: bike+group, 4 v / 7 seg | pool | 1.58 [1.21–2.05] | 0.12 [0.04–1.27] | 0.92 [0.37–2.04] | 0.61 [0.39–0.89] | 1.502 [1.060–2.099] | 11.5 [8.6–14.3] | 0.0 [0.0–0.0] | 2 [0–5] | -31 [-40–-21] | 2.1 [0.5–3.5] | 4.9 [2.1–7.0] | 50 [14–97] | 13.8 [9.9–16.9] |
| `5TbN_C8WEWg` held 7800 | model | **1.51** ▼ | **1.49** ▲ | **1.74** ▲ | **0.41** ▼ | **1.042** ▼ | **11.2** ▼ | **19.9** ▲ | **0** ▼ | **-40** ▼ | 0.0 | 1.0 | **4** ▼ | 14.4 |
| (tomos_a35-tecno-bullet, exhaust) | real | 1.94 | 0.09 | 0.68 | 0.69 | 1.836 | 13.1 | 0.0 | 2 | -23 | 2.4 | 3.3 | 65 | 14.7 |
| pool: bike+class, 2 v / 2 seg | pool | 2.00 [1.94–2.05] | 0.06 [0.04–0.10] | 0.49 [0.37–0.65] | 0.82 [0.76–0.89] | 1.997 [1.894–2.099] | 13.8 [13.2–14.3] | 0.0 [0.0–0.0] | 4 [4–5] | -21 [-22–-21] | 1.5 [0.5–2.4] | 5.1 [3.3–7.0] | 84 [71–97] | 16.2 [15.6–16.9] |

Fixed narrow tones (do not follow the revs): real `E8IJI4zEjWg` cruise: 1412 Hz (+9 dB); real `5TbN_C8WEWg` held: 5876 Hz (+13 dB), 1958 Hz (+8 dB).

### tomos-apn6 → model `tomos_apn6`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `hV2FabhQuY8` idle 1906 | model | **1.16** ▼ | **1.47** ▲ | **1.82** ▲ | 1.06 | 1.184 | 8.5 | 0.0 | 0 | -40 | **2.9** ▲ | 12.6 | **20** ▼ | **16.9** ▲ |
| (tomos_apn6-stock, rear) | real | 1.48 | 0.07 | 0.49 | 0.74 | 1.260 | 10.8 | 0.0 | 0 | -40 | 1.6 | 14.7 | 24 | 11.4 |
| pool: bike+class, 2 v / 3 seg | pool | 1.43 [1.38–1.48] | 0.15 [0.07–0.32] | 0.56 [0.49–0.64] | 0.78 [0.74–0.83] | 1.237 [1.214–1.260] | 10.1 [9.4–10.8] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.8 [1.6–2.0] | 12.1 [9.6–14.7] | 25 [24–26] | 12.1 [11.4–12.7] |
| `iUGm-vXl2qs` idle 1643 | model | **1.16** ▼ | **1.43** ▲ | **1.68** ▲ | 1.08 | 1.209 | 8.4 | 0.0 | 0 | -40 | 2.8 | 11.4 | **21** ▼ | **16.5** ▲ |
| (tomos_apn6-stock, rear) | real | 1.34 | 0.28 | 0.71 | 0.60 | 1.152 | 9.6 | 0.0 | 0 | -40 | 2.7 | 8.5 | 24 | 11.9 |
| pool: bike+class, 2 v / 3 seg | pool | 1.43 [1.38–1.48] | 0.15 [0.07–0.32] | 0.56 [0.49–0.64] | 0.78 [0.74–0.83] | 1.237 [1.214–1.260] | 10.1 [9.4–10.8] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-40] | 1.8 [1.6–2.0] | 12.1 [9.6–14.7] | 25 [24–26] | 12.1 [11.4–12.7] |
| `Bt_Sy7ssfyk` wot 6044 | model | **1.00** ▼ | **0.37** ▲ | **1.83** ▲ | 0.45 | 1.030 | 8.0 | **19.9** ▲ | 0 | -40 | **0.0** ▼ | **0.4** ▼ | **6** ▼ | 11.6 |
| (tomos_apn6-stock, rider) | real | 1.33 | 0.09 | 0.80 | 0.53 | 1.089 | 8.0 | 0.0 | 0 | -40 | 1.1 | 9.4 | 19 | 10.4 |
| pool: bike+class, 3 v / 7 seg | pool | 2.07 [1.34–2.36] | 0.05 [0.05–0.10] | 0.66 [0.44–0.92] | 0.53 [0.43–0.53] | 1.087 [1.079–1.094] | 12.2 [8.1–13.0] | 0.0 [0.0–0.0] | 0 [0–0] | -40 [-40–-29] | 3.4 [1.7–3.7] | 8.9 [6.2–9.2] | 15 [13–19] | 10.6 [10.6–10.7] |

### tomos-racers → model `tomos_d7`

| point | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | TNR dB | fixed tones | fixed dB | rpm wobble % | jit % | eJit % | crest dB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `aa75H49PIoM` held 7500 | model | 1.52 | 1.75 | 1.68 | 0.53 | 1.027 | 11.1 | 29.6 | 0 | -40 | 0.0 | 0.9 | 1 | 15.2 |
| (tomos_d7-chamber, rear) | real | 1.36 | 0.24 | 1.29 | 0.46 | 1.147 | 8.7 | 0.0 | 4 | -27 | 3.0 | 3.0 | 16 | 9.9 |
| pool: none, 0 v / 0 seg | pool | – | – | – | – | – | – | – | – | – | – | – | – | – |
| `vVZm9WnL18g` wot 11580 | model | 1.50 | 0.35 | 0.97 | **0.12** ▼ | **1.009** ▼ | 9.9 | **30.0** ▲ | 11 | -39 | 0.0 | 0.5 | **2** ▼ | 10.1 |
| (tomos_d7-chamber, side) | real | 1.22 | 0.14 | 1.08 | 0.56 | 1.604 | 9.5 | 0.0 | – | – | – | 5.2 | 25 | 10.9 |
| pool: bike+group, 2 v / 5 seg | pool | 1.60 [1.42–1.77] | 0.12 [0.08–0.18] | 1.07 [0.73–1.57] | 0.51 [0.50–0.51] | 1.407 [1.339–1.475] | 10.2 [10.1–10.4] | 0.0 [0.0–0.0] | – | – | – | 2.6 [1.1–4.2] | 28 [23–32] | 10.4 [8.8–11.9] |

Fixed narrow tones (do not follow the revs): real `aa75H49PIoM` held: 1000 Hz (+11 dB), 2347 Hz (+11 dB), 493 Hz (+10 dB), 85 Hz (+10 dB); model `vVZm9WnL18g` wot: 2202 Hz (+14 dB), 4132 Hz (+13 dB), 2206 Hz (+13 dB), 2211 Hz (+12 dB).

## 6. Real-recording spread per bike and condition (all grade-A segments)

Median [min–max] of the per-video medians; n = videos (segments). This is the "how different are two real recordings" yardstick, also for the Tomos bikes without a model.

| bike | class | n videos (seg) | S acum | R dw | F proxy | N5/N50 | rpm wobble % | jit % | eJit % | fixed tones |
|---|---|---|---|---|---|---|---|---|---|---|
| xr650r | fastidle | 1 (1) | 1.85 | 0.34 | 0.61 | 1.133 | 3.1 | 5.3 | 15 | 0 |
| xr650r | idle | 4 (4) | 1.22 [1.13–1.74] | 0.27 [0.16–0.42] | 0.66 [0.54–0.83] | 1.121 [1.068–1.144] | 1.8 [0.9–2.4] | 2.6 [2.1–4.8] | 16 [3–19] | 0 [0–0] |
| xr650l | cruise | 1 (9) | 0.86 | 0.12 | 0.45 | 1.065 | 0.6 | 5.6 | 11 | 0 |
| xr650l | idle | 3 (7) | 1.12 [0.75–1.25] | 0.69 [0.19–2.66] | 0.77 [0.66–1.05] | 1.200 [1.143–1.306] | 1.7 [1.2–2.3] | 2.4 [1.8–5.2] | 8 [5–17] | 0 [0–0] |
| xr650l | passby | 1 (1) | 1.02 | 0.29 | 0.77 | 2.979 | 0.9 | 6.3 | 89 | 2 |
| nx650 | idle | 3 (4) | 1.21 [1.14–1.24] | 0.43 [0.36–1.25] | 0.88 [0.62–1.25] | 1.147 [1.072–1.256] | 1.3 [1.2–1.5] | 3.4 [2.2–5.9] | 10 [5–23] | 0 [0–0] |
| xt600 | cruise | 2 (2) | 0.96 [0.66–1.27] | 0.67 [0.49–0.92] | 0.67 [0.62–0.73] | 1.124 [1.109–1.140] | 1.4 [1.2–1.7] | 3.2 [3.1–3.4] | 13 [10–17] | 0 [0–0] |
| xt600 | fastidle | 2 (2) | 1.31 [1.17–1.45] | 0.39 [0.24–0.65] | 0.56 [0.55–0.56] | 1.099 [1.061–1.137] | 1.2 [0.6–1.8] | 3.3 [2.8–3.9] | 11 [9–12] | 0 [0–0] |
| xt600 | idle | 1 (1) | 0.92 | 1.92 | 0.96 | 1.166 | 1.3 | 2.6 | 13 | 0 |
| xt600 | transient | 1 (1) | 0.72 | 0.61 | 0.33 | 1.372 | 1.6 | 3.7 | 31 | 2 |
| xt600 | wot | 1 (3) | 0.75 | 2.59 | 0.83 | 1.083 | 0.5 | 1.9 | 8 | 1 |
| dr650se | cruise | 1 (3) | 0.59 | 0.99 | 0.40 | 1.079 | 0.6 | 2.3 | 10 | 3 |
| dr650se | idle | 4 (12) | 1.01 [0.85–1.37] | 0.81 [0.23–2.11] | 0.96 [0.67–1.35] | 1.198 [1.087–1.230] | 1.5 [1.4–2.6] | 2.9 [2.7–5.3] | 8 [6–14] | 0 [0–2] |
| dr650se | passby | 2 (6) | 1.19 [1.08–1.30] | 0.55 [0.19–1.56] | 0.61 [0.57–0.65] | 1.796 [1.576–2.016] | 2.6 [2.5–2.7] | 7.4 [5.2–9.6] | 49 [35–63] | 0 [0–0] |
| sm610 | idle | 1 (1) | 1.19 | 1.83 | 1.18 | 1.467 | 1.7 | 6.2 | 33 | 0 |
| sm610 | transient | 1 (1) | 1.32 | 1.18 | 1.00 | 1.422 | 0.5 | 10.1 | 36 | 0 |
| vit401 | cruise | 1 (3) | 1.22 | 0.20 | 0.59 | 1.076 | 1.4 | 1.7 | 13 | 1 |
| vit401 | idle | 2 (6) | 1.17 [1.02–1.32] | 0.37 [0.24–0.56] | 0.56 [0.53–0.59] | 1.141 [1.054–1.227] | 2.3 [2.3–2.3] | 7.0 [5.6–8.4] | 11 [8–14] | 0 [0–1] |
| vit401 | wot | 1 (3) | 1.10 | 0.34 | 0.45 | 1.291 | 2.9 | 7.3 | 34 | 0 |
| sx125 | idle | 4 (6) | 1.35 [1.24–1.52] | 0.24 [0.13–0.38] | 0.53 [0.41–0.56] | 1.085 [1.066–1.210] | 1.2 [0.8–1.5] | 2.4 [1.4–3.4] | 14 [7–26] | 0 [0–0] |
| fz6 | idle | 4 (5) | 1.12 [0.84–1.55] | 0.30 [0.09–0.62] | 0.58 [0.56–1.08] | 1.143 [1.041–1.244] | 0.8 [0.5–1.4] | 13.0 [10.1–13.5] | 12 [6–15] | 0 [0–3] |
| f900xr | cruise | 1 (4) | 1.09 | 0.08 | 0.34 | 1.066 | 0.5 | 0.8 | 14 | 1 |
| f900xr | fastidle | 2 (3) | 1.34 [1.33–1.36] | 0.25 [0.18–0.34] | 0.46 [0.44–0.48] | 1.085 [1.083–1.086] | 0.9 [0.7–1.1] | 2.3 [1.4–3.3] | 8 [7–8] | 0 [0–0] |
| f900xr | idle | 4 (5) | 1.22 [1.04–1.35] | 0.38 [0.21–0.72] | 0.74 [0.66–1.19] | 1.125 [1.045–1.179] | 1.2 [0.9–2.2] | 3.0 [1.8–5.8] | 9 [8–31] | 0 [0–5] |
| f900xr | transient | 1 (1) | 1.27 | 0.59 | 0.69 | 1.039 | 1.4 | 4.1 | 24 | 0 |
| f900xr | wot | 1 (2) | 0.99 | 0.19 | 0.67 | 1.220 | 3.0 | 11.7 | 30 | 0 |
| tomos-a35 | cruise | 1 (6) | 1.23 | 0.16 | 0.44 | 1.079 | 2.0 | 3.0 | 14 | 1 |
| tomos-a35 | held | 3 (3) | 1.94 [1.21–2.05] | 0.10 [0.04–1.27] | 0.76 [0.48–0.89] | 1.894 [1.110–2.099] | 2.4 [0.5–3.5] | 6.6 [3.3–7.0] | 71 [28–97] | 4 [0–5] |
| tomos-a35 | idle | 4 (9) | 1.26 [1.19–2.04] | 0.86 [0.15–2.69] | 1.16 [0.86–1.56] | 1.225 [1.135–1.402] | 1.3 [0.6–1.5] | 10.9 [6.7–16.9] | 36 [20–40] | 0 [0–4] |
| tomos-apn6 | cruise | 1 (1) | 1.19 | 1.34 | 0.53 | 1.807 | 3.4 | 7.3 | 52 | 3 |
| tomos-apn6 | fastidle | 1 (1) | 2.05 | 0.23 | 0.78 | 1.208 | 1.0 | 9.8 | 9 | 0 |
| tomos-apn6 | held | 1 (1) | 1.37 | 0.79 | 0.80 | 1.270 | 2.3 | 10.6 | 31 | 0 |
| tomos-apn6 | idle | 2 (3) | 1.43 [1.38–1.48] | 0.15 [0.07–0.32] | 0.78 [0.74–0.83] | 1.237 [1.214–1.260] | 1.8 [1.6–2.0] | 12.1 [9.6–14.7] | 25 [24–26] | 0 [0–0] |
| tomos-apn6 | wot | 4 (9) | 1.70 [1.21–2.36] | 0.07 [0.05–0.10] | 0.48 [0.35–0.53] | 1.083 [1.055–1.094] | 2.8 [1.7–3.7] | 7.9 [6.2–9.2] | 15 [13–19] | 0 [0–0] |
| tomos-racers | held | 2 (9) | 1.50 [1.42–1.57] | 0.10 [0.06–0.18] | 0.51 [0.51–0.51] | 1.337 [1.199–1.475] | 2.0 [0.3–3.7] | 3.8 [2.0–5.6] | 21 [19–23] | 10 [1–20] |
| tomos-racers | passby | 1 (1) | 1.11 | 0.32 | 0.51 | 1.368 | – | 4.5 | 44 | – |
| tomos-a3 | cruise | 2 (3) | 1.38 [1.15–1.61] | 0.09 [0.07–0.11] | 0.42 [0.34–0.52] | 1.165 [1.164–1.167] | 3.1 [2.7–3.5] | 6.7 [5.4–8.0] | 22 [21–24] | 4 [2–5] |
| tomos-a3 | held | 4 (5) | 1.42 [1.19–1.92] | 0.43 [0.10–1.08] | 0.60 [0.44–0.80] | 1.158 [1.062–1.203] | 2.4 [1.7–3.1] | 6.3 [5.1–9.2] | 24 [12–46] | 0 [0–0] |
| tomos-a3 | idle | 4 (6) | 1.35 [0.99–1.62] | 0.64 [0.30–1.74] | 0.54 [0.41–1.61] | 1.117 [1.048–1.394] | 2.8 | 4.6 [0.7–6.3] | 24 [4–42] | 0 |
| tomos-a3 | wot | 1 (4) | 1.14 | 0.16 | 0.30 | 1.048 | 3.1 | 3.3 | 11 | 0 |
| tomos-apn4 | idle | 2 (3) | 1.38 [1.26–1.50] | 0.30 [0.27–0.32] | 0.84 [0.68–1.05] | 1.183 [1.169–1.198] | 1.2 [1.2–1.2] | 8.0 [5.2–10.8] | 22 [17–27] | 1 [0–2] |
| tomos-colibri | held | 2 (4) | 1.36 [1.27–1.46] | 0.36 [0.11–1.23] | 0.69 [0.51–0.94] | 1.494 [1.457–1.532] | 3.2 [2.6–3.8] | 4.9 [4.4–5.5] | 54 [50–57] | 6 [0–12] |
| tomos-colibri | idle | 3 (5) | 1.20 [0.93–1.43] | 0.43 [0.24–1.46] | 0.52 [0.45–0.95] | 1.355 [1.108–1.472] | 2.6 [2.2–3.1] | 7.2 [4.7–7.5] | 25 [11–39] | 0 [0–1] |
| tomos-colibri | transient | 1 (1) | 1.44 | 1.44 | 0.90 | 1.116 | – | 10.1 | 17 | – |
| tomos-alpino | cruise | 2 (4) | 1.40 [1.34–1.45] | 0.06 [0.05–0.08] | 0.41 [0.38–0.45] | 1.048 [1.045–1.051] | 2.4 [1.5–3.4] | 6.9 [5.2–8.7] | 9 [8–11] | 0 [0–0] |
| tomos-alpino | idle | 2 (2) | 1.34 [1.14–1.53] | 0.22 [0.07–0.75] | 1.02 [0.78–1.34] | 1.144 [1.071–1.217] | – | 3.3 [1.6–4.9] | 18 [12–25] | – |

## 7. CC calibration proxies (freely licensed, different bikes)

The proxies of `tools/engine-lab.calibrate.mjs` (CC0 / public domain, 250–400 cc bikes standing in for the 650 cc models), each against a model render at its rpm with the same exhaust, listener and recorder high-pass. No pool: one recording each, so read the differences against the YouTube spread of §6.

| model | proxy (licence) | rpm | row | S acum | R dw | R 418-2 | F proxy | N5/N50 | z50 Bark | fixed tones | rpm wobble % | jit % | eJit % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| dr650se (dr650se-stock) | fs-671044-suzuki-drz400s-start-pass (CC0 1.0) | 1778 | model | 1.05 | 0.84 | 1.07 | 0.59 | 1.072 | 5.8 | 2 | 2.4 | 6.8 | 5 |
| | | | real | 1.14 | 2.44 | 1.48 | 1.17 | 1.451 | 10.6 | 0 | 2.5 | 4.0 | 8 |
| dr650se (dr650se-stock) | fs-202809-honda-xl250s-kickstart-rev (CC0 1.0) | 1464 | model | 1.04 | 1.05 | 0.85 | 0.71 | 1.084 | 5.6 | 0 | 2.0 | 5.2 | 2 |
| | | | real | 1.14 | 0.91 | 0.94 | 0.91 | 1.125 | 7.1 | 0 | 1.7 | 1.7 | 6 |
| xr650l (xr650l-stock) | fs-202809-honda-xl250s-kickstart-rev (CC0 1.0) | 1464 | model | 1.04 | 0.75 | 0.90 | 0.65 | 1.055 | 5.6 | 0 | 2.1 | 2.1 | 2 |
| | | | real | 1.14 | 0.91 | 0.94 | 0.91 | 1.125 | 7.1 | 0 | 1.7 | 1.7 | 6 |
| xt600 (xt600-stock) | fs-510231-yamaha-tenere250-idle (CC0 1.0) | 1743 | model | 1.10 | 0.77 | 1.08 | 0.61 | 1.067 | 6.7 | 0 | 2.2 | 2.1 | 5 |
| | | | real | 1.31 | 0.26 | 0.75 | 0.59 | 1.090 | 8.5 | 0 | 1.6 | 4.5 | 9 |
| xt600 (xt600-stock) | fs-510230-yamaha-tenere250-exhaust (CC0 1.0) | 1657 | model | 1.11 | 0.77 | 1.08 | 0.66 | 1.082 | 6.7 | 0 | 2.3 | 6.5 | 8 |
| | | | real | 1.17 | 0.53 | 1.39 | 0.61 | 1.064 | 6.5 | 0 | 1.6 | 3.6 | 10 |
| nx650 (nx650-stock) | wc-suzuki-gz250-start-idle (Public domain) | 1342 | model | 1.11 | 0.74 | 0.89 | 0.76 | 1.071 | 7.0 | 0 | 2.7 | 3.0 | 5 |
| | | | real | 0.99 | 0.77 | 1.14 | 0.80 | 1.079 | 6.2 | 2 | 2.5 | 3.6 | 9 |
| nx650 (nx650-stock) | fs-202809-honda-xl250s-kickstart-rev (CC0 1.0) | 1464 | model | 1.07 | 0.68 | 0.92 | 0.69 | 1.073 | 6.4 | 0 | 2.2 | 3.1 | 4 |
| | | | real | 1.14 | 0.91 | 0.94 | 0.91 | 1.125 | 7.1 | 0 | 1.7 | 1.7 | 6 |
| xr650r (xr650r-akrapovic-ti-slipon) | fs-361407-honda-crf250-leovince-onboard (CC0 1.0) | 2220 | model | 0.89 | 1.84 | 1.63 | 0.51 | 1.044 | 4.1 | 0 | 1.8 | 1.6 | 6 |
| | | | real | 0.82 | 1.28 | 1.28 | 0.65 | 1.159 | 5.3 | 0 | 0.9 | 1.1 | 5 |
| xr650r (xr650r-stock) | fs-202809-honda-xl250s-kickstart-rev (CC0 1.0) | 1464 | model | 1.11 | 1.27 | 1.25 | 0.68 | 1.089 | 6.4 | 0 | 3.1 | 5.1 | 8 |
| | | | real | 1.14 | 0.91 | 0.94 | 0.91 | 1.125 | 7.1 | 0 | 1.7 | 1.7 | 6 |

<!-- psy:data:end -->

## 8. Caveats

- **The recordings are uncalibrated and lossy.** Opus or AAC at about 130 kb/s, unknown mics, phones that roll off below
  about 100–200 Hz, camera limiters and autolevel. Level normalisation removes the gain, not the mic colour. Treat z50
  and sharpness differences of a few tenths with caution when the pool is small.
- **Wind and ambience** on onboard and rider clips add broadband noise. This lowers roughness, Ndyn and TNR in the
  real clips (it fills the gaps between pulses and masks tones). The model renders at the matched speed include our own
  wind model, but not the camera-mount wind of each video.
- **Follow-mode renders hold the rpm dead steady** (wobble 0.0 %). Their order lines are therefore perfectly sharp,
  which raises TNR and the count of narrow order lines relative to a real bike whose rpm wobbles by 0.1–2 % even at a
  steady cruise. §3b shows that this explains the whole TNR excess. Whether the game has the same problem depends on
  how steady the simulated rpm is at a constant speed: check `EngineSim` rpm traces at cruise.
- **Free-idle renders run at the model's own idle**, not at the recording's rpm (`renders.json` `modelRpm`). Two idle
  items of the same bike can therefore share one render (xr650l items 11 and 12).
- **Fproxy is not a standard** and its absolute scale is not calibrated in vacil. Only the model-vs-real comparison
  means anything.
- **ECMA-418-2 tonality** (the hearing-model tonality) is not in MoSQITo 1.2.1. TNR/PR are the older ECMA-418-1
  spectral measures, and they rarely fire on engine sound, which has dense harmonics and noise. The fixed-tone test is
  the more useful tonal signal here.
- **The Tomos renders** were made by `idx_render.mjs` while another workflow is rebuilding the 2-stroke model.
  Re-render (delete the `build/yt-index-renders/0[0-7]_*` entries from `renders.json`) and re-run the batch after
  that work lands.
- **Render vintage.** The matched renders in `build/yt-index-renders/` date from 2026-12-17 23:29, after the last
  `src/audio/physical` change at that time. None was missing, so none was re-rendered. The batch re-renders missing
  or errored entries itself, through `idx_render.mjs`.
- **11 grade-A segments were skipped:** 8 are shorter than 1.4 s (Tomos A3, Alpino and racers), and 3 XR650L segments
  have no local audio.
- Nobody listened. These are measurements that point at where to listen.
