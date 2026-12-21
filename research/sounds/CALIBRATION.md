# Physical engine sound: calibration against recordings (2026-12-17)

This is an independent check of the physical model (`src/audio/physical/*`, `src/audio/exhausts.js`). It compares the model against the freely licensed recordings in `RECORDINGS.json` and tests whether exhaust swaps change the sound in the way physics says they should.

**Latest: §8, an independent review of the brightness pass (§7).** It re-ran every tool, checked for over-fitting, and fixed two defects: the new piston-slap layer rang as a few discrete tones (now a denser, damped crankcase bank), and the sample-library idle/rev/decel files started with an onset click. All five bikes are now within ±5 dB in the three bands against at least one proxy. §8.5 lists what is still wrong. §7 describes the brightness pass; sections 1–6 the pass before it.

## Listen first (10 WAVs)

All files are in `audio-samples/physical/`, re-rendered after §8. Listener is rear (behind the bike, about 3 m, ear height). Fixed master gain, no normalisation, 0 clipped samples, limiter never engaged, no NaN. Tilt is 0.5–1 / 1–2 / 2–4 kHz in dB re 60–200 Hz, measured on the whole file (0.3 s to the end). The idle, rev and decel files fade in over the first 80 ms (§8.3).

| # | File | What to listen for |
|---|---|---|
| 1 | `xr650l_xr650l-stock_idle.wav` | The calibrated case: XR650L vs the XL250S recording is within 5 dB in all three bands. Piston-slap and valve-train clatter sit over the thump (tilt −15 / −16 / −19). |
| 2 | `xt600_xt600-stock_idle.wav` | Brightest stock idle (−12 / −13 / −16): air-cooled Yamaha rattle |
| 3 | `dr650se_dr650se-stock_start.wav` | Starter, catch, settle to idle |
| 4 | `xr650l_xr650l-stock_rev.wav` | Slap now grows with rpm (inertia-driven thrust reversals ∝ ω²), so the mechanical layer rises with the revs |
| 5 | `xr650l_xr650l-supertrapp-ids2_rev.wav` | Disc stack: open and bright on the rev (−16 / −20 / −19) |
| 6 | `xr650r_xr650r-whitebros-eseries_rev.wav` | Brightest aftermarket rev (−14 / −19 / −18) |
| 7 | `dr650se_dr650-fmf-powercore4_rev.wav` | Straight-through bark: deep, loud, rounder top |
| 8 | `xr650r_xr650r-fmf-q4_rev.wav` | Quiet core, the darkest rev (−22 / −26 / −25). A/B it with #6. |
| 9 | `nx650_nx650-stock_idle.wav` | Twin outlets 0.6 ms apart (two phased pulses) |
| 10 | `nx650_nx650-akrapovic-style-virtual_decel.wav` | Overrun burble with 17 afterfire pops after a WOT pull |

Tools (all can be re-run):

| Tool | What it does |
|---|---|
| `tools/engine-lab.calibrate.mjs` (+ `tools/engine-lab.calibrate.py`) | Renders each bike at the recording's rpm, analyses render and recording the same way, and computes a distance D |
| `tools/engine-lab.exhaust-deltas.mjs` | Measures level and spectrum changes for exhaust swaps, the disc and packing sweeps, the NX650 twin-outlet phase, and the listener positions |

Run them as:

```
node tools/engine-lab.calibrate.mjs [--bikes ...] [--seeds 11,23] [--json out.json] [--over overrides.json]
node tools/engine-lab.exhaust-deltas.mjs [--bikes ...] [--ex auto|all|id,...] [--listeners exhaust,rear,...] [--points idle,iso,wot]
```

## 1. Method

**Rendering**
- The model runs in free mode, idling at the rpm measured in the recording: `engine.idle` is set to that rpm and the starting bypass air is scaled to match.
- A pre-roll runs until two consecutive 1-second rpm means agree within 1.5 % (minimum 4 s, maximum 30 s). The analysis window is the next 5 s.
- The render then goes through a 2nd-order high-pass that models the recorder's low-cut: 30–80 Hz, depending on the recording.

**Analysis**
- Both signals go through `research/sounds/scripts/analyse_recording.py` with the same settings: crank-synchronous harmonics 1–20, robust jitter, shimmer, noise-to-harmonics ratio in 3 bands, and the 128-sample pulse envelope.
- `engine-lab.calibrate.py` adds two spectrum-shape measures that do not depend on the microphone's low-cut:
  - `cen60`: power centroid from 60 Hz to 8 kHz.
  - `tilt`: band levels for 200–500, 500–1k, 1–2k, 2–4k and 4–8k Hz, each relative to 60–200 Hz.

**Distance**
`D = dH/6 + dC60 + dT/10 + 2·dE + dJ + 0.5·dS + dN`. Lower is better; about 3 is "close" for a 250 cc proxy.

| Term | Meaning |
|---|---|
| dH | RMS dB difference of the firing harmonics at 50 Hz and above |
| dC60 | log2 ratio of the two `cen60` values |
| dT | RMS of the tilt differences, in dB |
| dE | 1 − maximum circular cross-correlation of the idle inter-pulse envelope |
| dJ, dS | relative jitter and shimmer error |
| dN | noise-ratio error |

Each result is the mean over two noise seeds (11, 23).

**"Before"** is the original builder model (snapshot of the tree before this pass), measured with the same final tool.

## 2. Proxies

No freely licensed recording of any of the five bikes exists in our set. Every comparison uses the closest proxy instead, so the absolute numbers carry a proxy error.

| Bike | Proxy (licence in RECORDINGS.json) | Listener / exhaust | Why this one; caveat |
|---|---|---|---|
| DR650SE | Suzuki DR-Z400S fs-671044 (idle segment) | exhaust 0.5 m, stock; high-pass 45 Hz | Same maker; big air-cooled dual-sport single with stock can. Caveat: 15 % of the idle energy sits above 4 kHz (ambience and wind), so the tilt and centroid terms are not representative. |
| DR650SE (2nd) | Honda XL250S fs-202809 | exhaust, stock; high-pass 30 Hz | Air-cooled SOHC single with stock can, clean close recording |
| XR650L | Honda XL250S fs-202809 | exhaust, stock | Same maker and family (air-cooled RFVC lineage) |
| XT600 | Yamaha Tenere 250 fs-510231 (idle) and fs-510230 (at the outlet) | exhaust, stock | Same maker, air-cooled Tenere single |
| NX650 | Suzuki GZ250 (Wikimedia, segment "lowest f0 + longest stable"), plus XL250S | exhaust, stock; high-pass 80 Hz | Single with two-outlet-style muffling; only freely licensed close idle we have. GZ is a cruiser. |
| XR650R | Honda CRF250 + LeoVince fs-361407 | onboard listener (backpack recorder; the rider preset has a helmet filter), XR650R Akrapovič Ti; high-pass 45 Hz | Only freely licensed aftermarket straight-through can recording |
| XR650R (2nd) | Honda XL250S | exhaust, stock | Stock-can reference |

A 250 cc single at the same rpm has a higher firing-pulse spectrum than a 650: shorter pulse, smaller pipes, higher Helmholtz modes. About 5–10 dB of the remaining 0.5–4 kHz tilt gap is plausibly proxy error, not model error.

## 3. Results per bike (mean over seeds; final model)

| Bike | Proxy | D before | D after | dH before → after (dB) | dT before → after (dB) | cen60 recording / before / after (Hz) |
|---|---|---|---|---|---|---|
| DR650SE | DR-Z400S | 9.92 | 8.80 | 9.9 → 7.4 | 27.6 → 22.1 | 1150 / 105 / 110 |
| DR650SE | XL250S | 5.19 | 4.47 | 8.0 → 7.6 | 16.1 → 11.4 | 163 / 104 / 110 |
| **DR650SE mean** | | **7.55** | **6.63** | | | |
| **XR650L** | XL250S | **5.45** | **4.45** | 8.5 → 7.4 | 16.9 → 12.0 | 163 / 108 / 111 |
| XT600 | Tenere idle | 7.47 | 6.54 | 6.4 → 7.5 | 17.5 → 11.9 | 254 / 111 / 125 |
| XT600 | Tenere outlet | 5.45 | 5.09 | 7.8 → 8.8 | 11.5 → 6.1 | 138 / 112 / 128 |
| **XT600 mean** | | **6.46** | **5.81** | | | |
| NX650 | GZ250 | 3.46 | 2.83 | 8.4 → 8.5 | 11.9 → 6.7 | 139 / 119 / 130 |
| NX650 | XL250S | 5.49 | 4.66 | 9.0 → 8.0 | 15.4 → 9.7 | 163 / 110 / 116 |
| **NX650 mean** | | **4.47** | **3.74** | | | |
| XR650R | CRF250 LeoVince | 8.34 | 7.19 | 17.1 → 15.4 | 21.9 → 15.6 | 264 / 122 / 105 |
| XR650R | XL250S | 5.78 | 4.40 | 9.9 → 7.6 | 13.5 → 6.8 | 163 / 107 / 132 |
| **XR650R mean** | | **7.06** | **5.79** | | | |

**Detail.** Tilt is 200–500 / 500–1k / 1–2k / 2–4k / 4–8k Hz, in dB re 60–200 Hz.

| Case | Tilt, recording | Tilt, model before | Tilt, model after |
|---|---|---|---|
| XL250S vs XR650L | −10 / −18 / −19 / −22 / −26 | −17 / −37 / −40 / −39 / −40 | −15 / −33 / −30 / −36 / −36 |
| GZ250 vs NX650 | −17 / −20 / −19 / −21 / −35 | −13 / −32 / −37 / −31 / −35 | −12 / −28 / −24 / −29 / −30 |

Other measures:

| Bike (proxy) | Robust jitter %, recording | Model before → after | Shimmer %, recording | Model before → after | Envelope duty, recording | Model before → after |
|---|---|---|---|---|---|---|
| XR650L (XL250S) | 2.1 | 3.8 → 2.4 | 3.6 | 4.4 → 3.4 | 0.09 | 0.14 → 0.14 |
| NX650 (GZ250) | 2.6 | 2.5 → 2.8 | 6.9 | 6.7 → 9.1 | 0.12 | 0.19 → 0.13 |
| XT600 (Tenere) | 3.8–4.3 | 2.4–2.8 → 3.0 | 11–12.5 | 3–4 → 3 | | |

Every bike improves by 10–22 % in D. The main remaining gap is spectral tilt: the model is still about 10–15 dB too dark between 0.5 and 4 kHz relative to 60–200 Hz.

## 4. What was changed (and why)

All changes stay within physically plausible ranges. CAL means calibrated against these recordings; EST means estimated.

1. **Mechanical noise +6 dB** (`MECH` in `model.js`: head 0.0036→0.0072, block 3.5→7.0, cam 0.22→0.44).
   - Diagnosis: at the stock outlet the exhaust carries almost nothing above 1 kHz. The stock can's insertion loss is about 17 dB at 500 Hz and 25 dB at 1 kHz.
   - So at a close mic, the 0.5–4 kHz content of an air-cooled single at idle is valve-train and piston-slap noise.
   - Result: about 82–84 dB at 1 m at 3000 rpm, within the 80–88 dB range for an air-cooled 600 cc single. Recordings are 15–20 dB brighter than the original model in this band.
2. **Neutral gear rattle that actually works.**
   - The old version took the crank angular acceleration at the zero crossing, which is near zero by definition, so the rattle was about 4 dB, i.e. inaudible.
   - It now tracks the peak |α| of each half-cycle and fires a gear-backlash impact at each sign change: gear 0, clutch engaged, 600–2200 rpm, fading out above 1800 rpm.
   - Gain `K_RATTLE = 0.18` (CAL), with the hook `_calSet('rattle', v)`.
3. **Valve-jet noise from Lighthill scaling.**
   - Formula: `K_VJ·ρ·U⁴/c²·√(CdA/A)` with U = √(2Δp/ρ), capped at sonic speed.
   - `K_VJ = 0.006`, which is √(K_L)·√(4/π) with K_L ≈ 3e-5. It replaced the arbitrary `md²·2.2e5`.
   - Effect: none at idle (the can removes it); adds 4–8 kHz at WOT on open pipes.
4. **Waveguide mean flow conserves mass, not volume** (`Chain.sT = T_i/T_0`).
   - The KL, orifice and screen losses now use the real (hot, faster) velocity in each segment.
   - The tail jet uses the physical outlet velocity `uOut = (Q + (sT−1)·Qm)/A`.
   - Effect: the stock WOT tail-jet hiss falls from a centroid of 1357 Hz to 400 Hz on the XR650L, and from 1014 Hz to 547 Hz on the DR650. Before, it masked the pulse sound completely.
5. **Inflow loss at the open end** (Ingard / Disselhorst). When flow reverses into the tailpipe, the end adds `½ρ|u|/A²` as a series resistance. This damps the reverse-flow suck-back ringing of the tail Helmholtz mode.
6. **Packed-shell volume branch gets a series resistance** (`PACK_RZ = 2` × core duct impedance, EST ±1, in `exhausts.js`).
   - The lumped compliance alone formed an LC ladder with sharp, unphysical notches and peaks.
   - Packing flow resistance turns it into a broadband absorber.
7. **Packing absorption retuned for a slim motorcycle can.**
   - Fresh packing over 3 segments now gives about 2 / 7 / 13 / 18 dB at 250 / 500 / 1k / 2k Hz.
   - The previous 6 / 17 / 30 dB belongs to a large industrial silencer. It made every straight-through can darker than stock, and 13–25 dB darker than the CRF + LeoVince recording.
8. **Reverse-flow cans** (LeoVince X3).
   - The visible 38 mm tip now sleeves an internal outlet tube of inlet bore (30–36 mm, EST), with a final 180° return modelled as an orifice (Cd 0.75, K ≈ 1.8; Idelchik gives 1.5–2.2).
   - Before: built like a 38 mm baffled can, so +10.5 dB(A) iso and +6.7 WOT over stock. The X3 is measured at 84 dB J1287, "a bit louder than stock".
   - Now: +9.3 iso, +4.4 WOT, and it is the darkest aftermarket can at WOT.
   - Making all three returns orifices brings it to +7.8 / +0.8 but costs 13 % WOT torque, so that was not used.
9. **Crank-angle sync for 3D** (`engine.worklet.js` and the ScriptProcessor fallback in `index.js`).
   - The crank angle posted to the main thread is the angle at the *end* of the rendered block. It was stamped with the block-start `currentTime`, so `getCrank()` led the heard sound by one block: about 21° at idle and 80° at 5000 rpm.
   - Now stamped `currentTime + blockLength/sampleRate`. Frame snapshots are stamped at their own sample time.

**Considered and not changed** (evidence too weak, or it made D worse):

| Change tried | Why it was left out |
|---|---|
| Cycle-to-cycle variation scale (`cal.ccv` hook, all 1) | Model COV(IMEP) is already 14.5–19.6 % at idle |
| Muffler tail length, link tube 42 mm, chamber-loss scale | dH worse |
| `K_VJ` 0.002–0.06 | No effect at idle |
| Raising the XT600 shimmer | Its COV is already 18.7 % |

## 5. Exhaust swap checks

**Setup**
- Points:
  - idle: free-running, neutral
  - iso: 3500 rpm with no load, about half the max-power speed (ISO 5130 / SAE J1287 style)
  - wot: 5500 rpm, wide open in 3rd, load held by the follow-mode controller
- Listener: exhaust, 0.5 m / 45° from the outlet. Seed 11, fixed master gain.
- Metrics:
  - LA: dB(A), IEC 61672; the model's internal A-meter agrees within 0.4 dB
  - cen: power centroid 60 Hz–8 kHz
  - LH: absolute 1–8 kHz level
- Δ is relative to stock.

### Level and centroid changes, final model (ΔLA dB(A) / Δcen Hz / ΔLH dB)

| Bike | Exhaust (core) | iso | wot |
|---|---|---|---|
| XR650L | Akrapovič-style (straight-through, packed) | +7.5 / +30 / −4.3 | +12.2 / −261 / +4.5 |
| XR650L | SuperTrapp IDS2 (disc stack) | +7.9 / +39 / −2.3 | +12.4 / −147 / +9.9 |
| XR650L | FMF Q4 (baffled, quiet) | +6.0 / +6 / −4.5 | +4.2 / −179 / +0.5 |
| XR650L | straight pipe | +17.3 / +135 / +10.8 | +19.0 / −198 / +7.3 |
| XR650R | Akrapovič Ti (straight-through) | +7.2 / +1 / +2.0 | +11.0 / −36 / +13.8 |
| XR650R | White Bros E-series (disc) | +8.2 / +7 / +3.2 | +11.9 / +65 / +18.5 |
| XR650R | FMF Q4 | +7.5 / −26 / +0.4 | +4.4 / +10 / +9.7 |
| XR650R | straight pipe | +21.3 / +102 / +18.6 | +20.1 / −3 / +21.8 |
| NX650 | Akrapovič-style | +1.9 / +12 / −0.3 | +8.8 / −87 / +2.9 |
| NX650 | GPR 2-in-1 (straight-through) | +4.1 / +29 / +0.1 | +12.0 / −71 / +6.9 |
| NX650 | straight pipes | +10.3 / +112 / +9.8 | +12.6 / −41 / +7.0 |
| XT600 | Akrapovič-style | +6.3 / +40 / −0.9 | +9.1 / −219 / +2.1 |
| XT600 | SuperTrapp 4" (disc) | +5.4 / +38 / +0.8 | +8.5 / +62 / +7.9 |
| XT600 | straight pipe | +20.5 / +180 / +22.4 | +19.9 / −151 / +13.6 |
| DR650SE | Akrapovič-style | +7.3 / +30 / −0.2 | +13.5 / −411 / +5.4 |
| DR650SE | FMF Powercore 4 (straight-through) | +7.0 / +33 / −0.5 | +13.3 / −405 / +5.3 |
| DR650SE | FMF Q4 | +7.5 / +20 / −1.5 | +4.8 / −317 / +0.8 |
| DR650SE | DG RST (baffled, 84 dB claim) | +4.6 / +10 / −1.4 | +2.9 / −208 / +1.4 |
| DR650SE | LeoVince X3 (reverse-flow, measured 84 dB J1287) | +9.3 / +26 / −1.2 (was +10.5) | +4.4 / −335 / −1.1 (was +6.7 / +2.2) |
| DR650SE | straight pipe | +17.7 / +145 / +12.8 | +19.7 / −316 / +12.6 |

Absolute iso levels for stock (LA dB(A)), and the change since the original model:

| Bike | Now | Original model |
|---|---|---|
| XR650L | 89.6 | 86.8 |
| XR650R | 88.3 | |
| NX650 | 92.0 | |
| XT600 | 89.2 | |
| DR650SE | 89.0 | 86.7 |

The original model was 2–3 dB lower; the difference is mostly the mechanical noise.

The stock WOT centroid is 400–550 Hz: the tail jet of the narrow stock outlet (25 ±6 mm, EST). Every can with a larger outlet therefore shows a negative Δcen at WOT even though its 1–8 kHz level goes up (ΔLH +0.5…+22). The original model had stock WOT centroids of 1000–1360 Hz, all hiss.

### Verdict per requested check

- **Straight-through absorptive cans are louder with more bark:**
  - Louder: yes. +6…+8 dB(A) at iso and +9…+13.5 at WOT (NX650 Akrapovič +1.9 iso).
  - More HF: yes at WOT (ΔLH +2…+14) and in the centroid at iso (+30…+40 Hz).
  - At no-load iso the absolute 1–8 kHz level is flat to −4 dB. The dB(A) gain sits at 200 Hz–1 kHz (the "bark"). The 1–8 kHz band is set by the mechanical noise (73–74 dB, same for every can) plus the stock outlet's jet hiss.
  - Measured with the exhaust contribution alone (mechanical noise and jet noise switched off), the Akrapovič-style can is +7.5 dB in 1–8 kHz on stock at iso for both the XR650L and the DR650.
- **Disc stack, more discs is louder:** yes, monotonic everywhere at iso.

  | Bike | ΔLA, 4 → 8 → 12 → 16 discs (dB(A)) |
  |---|---|
  | XR650R | +1.8, +3.2, +4.2 |
  | XR650L | +1.7, +3.2, +4.2 |
  | NX650 | +2.4, +3.5, +4.2 |
  | XT600 | +2.4, +3.8, +4.9 |
  | DR650 | +1.6, +2.9, +3.8 |

  The centroid drops 35–57 Hz from 4 to 8 discs (less slot hiss as the slot velocity falls), then stays flat.
- **Worn packing (packing 1 → 0.5 → 0) is louder and brighter:**

  | Can | ΔLA, packing 1 → 0.5 → 0 (dB(A)) | Δcen at packing 0 (Hz) |
  |---|---|---|
  | Powercore 4 (XR650L) | +2.7, +10.8 | +52 |
  | Arrow (NX650) | +1.8, +9.2 | +33 |
  | GPR (XT600) | +2.6, +9.2 | +54 |
  | Powercore 4 (DR650) | +2.6, +9.2 | +34 |
  | US insert (XR650R) | +1.4, +6.1 | |
- **Reverse-flow / quiet core is muffled:** yes, after fix 8.
  - The Q4 (quiet baffled) and X3 (reverse-flow) cans are the quietest aftermarket options at WOT (+4.2…+4.8 dB(A), versus +11…+13.5 for straight-through cans).
  - They also have the lowest HF ratio (−17.5 to −19 dB, versus −10 for stock).
  - At iso they are no quieter than the straight-through cans (see section 6).
- **NX650 twin pipes give two phased pulses:**
  - Stock: 2 paths, 1.62 m and 1.77 m. The B outlet lags A by 0.65 ms (cross-correlation r 0.84), level B−A −0.5 dB.
  - Akrapovič-style: 1.21 / 1.36 m, lag 0.33 ms (r 0.98). That matches the 0.15 m path difference at hot-gas sound speed.
  - Both outlets are radiated and panned separately.
- **Listener positions** (XR650L and NX650; stock absolute LA at iso):

  | Listener | XR650L | NX650 |
  |---|---|---|
  | onboard | 95.6 | 97.5 |
  | exhaust 0.5 m | 89.6 | 92.0 |
  | rider (helmet) | 86.9 | 91.4 |
  | front | 77.7 | 79.7 |
  | side | 77.2 | 78.3 |
  | rear | 76.9 | 80.3 |

  - Every aftermarket option is louder than stock at every listener.
  - Deltas are largest at onboard and exhaust, and smallest at the front (+2…+3 for the XR650L cans, +11 for the straight pipe), which fits the outlet's directivity and distance.
  - Centroids rise from the exhaust position toward the side and front, where mechanical noise takes a larger share.

## 6. Remaining issues (not fixed)

1. **Still too dark at 0.5–4 kHz** relative to 60–200 Hz: 10–15 dB against the 250 cc proxies, 20–30 dB against the CRF + LeoVince. Part of this is proxy error (250 vs 650 cc). The next lever is the pulse rise time of the exhaust valve opening (blow-down) and the can's shell radiation; neither has data. **Largely fixed in §7** (shell radiation and blow-down turned out not to be the cause).
2. **Harmonic envelope.**
   - The model has a k = 6 dip from header rarefaction backflow at idle. This is physical for a 1.0 m × 35 mm header at about 1450 rpm.
   - The 250 cc recordings show a k = 3 notch instead. Left untuned (dH 7–9 dB).
3. **Idle combustion.**
   - CA50 is about 37° ATDC and pmax 4.7–6.5 bar: late but plausible.
   - The XT600 shimmer (3 %) is below the Tenere's 11–12 %, but COV(IMEP) is already 18.7 %, so the variation is there; its modulation reaches the outlet less.
4. **Stock WOT is dominated by tail-jet hiss** (centroid 400–550 Hz). The stock outlet bores are EST (25 ±6 mm), and a 31 mm outlet still gives about 314 Hz.
5. **At no-load iso** every aftermarket can is +5…+9 dB(A) over stock, and the quiet X3 and Q4 cans are not quieter than straight-through cans there; they separate only under load.
   - Published J1287 figures suggest X3 ≈ +1…+4 over stock.
   - The stock cans' modelled volume (6 L, EST ±2) versus the catalogue's 400–450 mm × 110 mm aftermarket cans (±60 / ±15 mm, EST) sets this, and those geometries are estimates.
6. **XR650R WOT power** is 66–68 % of the spec value (V3 test band 0.6–1.2 passes). A breathing and tuning question, not sound.
7. **No recording of any of the five bikes** is freely licensed. Every score above is against a proxy.

## 7. Brightness pass: the 0.5–4 kHz deficit (2026-12-17)

**Goal.** Find the physical causes of the model being 10–15 dB too dark at 0.5–4 kHz and fix them (no post-EQ). Target: tilt error ≤ 5 dB in each of the 0.5–1, 1–2 and 2–4 kHz bands for at least 3 of the 5 bikes. Keep the firing fundamental exact, keep the exhaust A/B deltas physically sensible, stay within the CPU budget, and add no clipping or clicks.

**Method**
- Same tool as §1–6. Each hypothesis was switched in and out on its own and measured.
- Layer taps (exhaust / intake / block / head / clutch / roughness / shell rendered separately) showed which source owns each band.
- Big-single recordings (F650GS, Norton 500) were used as a sanity check on the proxy argument of §2.

### 7.1 Diagnosis: where 0.5–4 kHz comes from

At a close idle microphone, 60–500 Hz is the exhaust. 0.5–4 kHz is mechanical: piston slap into the block modes, clutch and neutral rattle, valve-train ticks, and a little intake hiss.

| Source (XR650L stock idle) | Finding |
|---|---|
| Exhaust | The stock can's passive insertion loss is about 50 dB at 400–650 Hz: the reactive stop band of the 1-D can model. The port pressure itself already falls off a cliff near 500 Hz (smooth blow-down, rise time about 25° CA). |
| Combustion roughness (`K_ROUGH`) | Negligible: −73 to −84 dB below the total in every band |
| Shell radiation | Negligible |
| Piston slap (old model) | One impulse per cycle at firing TDC, scaled by (p − p_atm), into 6 block modes. Too sparse in time and in frequency. |
| Recordings, cycle-folded | Real 0.5–2 kHz energy is continuous through the cycle, plus a burst at exhaust-pulse onset. That is the signature of repeated mechanical impacts, not of one firing event. |

**The proxy excuse does not hold.** Big-single recordings are, if anything, brighter than the 250 cc proxies:

| Recording | Tilt 0.5–1 / 1–2 / 2–4 kHz (dB re 60–200 Hz; XL250S: −18 / −19 / −22) |
|---|---|
| F650GS | −6.5 / −7.9 / −6.9 |
| Norton 500 | −6.4 / −4.5 / −11.4 |

So §2's "5–10 dB of proxy error" was mostly a model gap.

### 7.2 Hypotheses and their measured contribution

All figures are XR650L vs XL250S. Errors are model minus recording, 0.5–1 / 1–2 / 2–4 kHz, in dB. The before state is −15.4 / −11.0 / −14.1.

| # | Hypothesis | Physics | Measured effect | Kept |
|---|---|---|---|---|
| 1 | **Measurement artefact: spaced ears summed to mono** | The calibration and exhaust-delta tools mixed the two ears (±0.09 m) to mono. That is a comb filter with nulls from about 1.9 kHz on. The recorders were mono or coincident-pair (Zoom H1/H1n XY, NTG2 shotgun, phone, e835). | +1.3 / +3.3 / +8.8 | Yes. Tools now use `model.earHalf = 0`; the game keeps 0.09 m for binaural playback. |
| 2 | **Linear fractional-delay interpolation** (HF loss per pass) | Cubic Lagrange instead | < 0.3 dB | No (no effect) |
| 3 | **Per-segment duct losses by kind, not geometry** | A fixed HF shelf per segment kind (pipe, chamber, packed). A 9 cm tail tube lost as much as a 77 cm link pipe, and a reverberating chamber compounded −6.5 dB at 2 kHz and −9.7 dB at 4 kHz per pass. Now each segment uses Kirchhoff viscothermal wall loss (×1.5 for turbulent pulsating flow, ν at 650 K header or 500 K muffler) plus Sabine lining for packed reflective chambers (25 mm glass wool, 0.4 × packing of the wall, EST ±0.3). The same one-pole shelf is fitted at 500 Hz and 3 kHz. `ductLoss()` / `ductLossDb()` in `exhausts.js`. | Exhaust layer alone at idle: +2 / +9 / +7. The total changes little at idle because the mechanical layer owns that band. Stock WOT centroid 400 → 659 Hz (XR650L). | Yes |
| 4 | Screen Borda–Carnot loss, inflow entrance loss at the screen | | Negligible | No |
| 5 | **Piston slap only at firing TDC** | Real slap happens at every reversal of the side thrust `F_side = F_axial·tanφ`, where `F_axial` = gas force − reciprocating inertia. That is about 6 reversals per cycle at idle and 6–8 at speed. Impact velocity `v = √(2·|F_side|·c/m_p)` (clearance c = 50 µm air-cooled, 40 µm oil-cooled, 30 µm liquid, EST ±40 %). The inertia-driven reversals give the familiar ≈ 30·log(rpm) growth of mechanical noise. | With #6: the remainder of the improvement (about +9 / +4 / +1 after #1 and #3) | Yes, `K_SLAP = 0.28` (CAL; 0.26–0.30 all fit) |
| 6 | **Block modes too sparse** (6 modes, 480–2100 Hz) | A 650 cc cylinder and crankcase have a mode density that keeps rising with frequency (SEA). Now 10 modes, 480–4400 Hz × (100 mm / bore), decay 30 ms × (480/f)^0.55, energy-normalised to the old set (Σg²τ kept), so the level change is entirely from #5. | Fills 2–4 kHz without a resonance peak | Yes |
| 7 | Neutral rattle routed into the crankcase modes | | Small | No |
| 8 | **Finite-amplitude steepening in the pipes** (weak shocks) | Wave speed `c(1 + β·p′/(γ·p₀))`, β = (γ+1)/2, as an amplitude-dependent delay read in every waveguide (monotonic read: shocks form, and the skipped samples are their dissipation). | Idle: negligible. WOT 5500 rpm, Akrapovič-style exhaust layer: −28.6 / −39.5 / −46.9 → −6.6 / −9.5 / −11.7 dB, +9.6 dB(A). Stock: +1.3 dB(A). | **Opt-in only** (`phys.shock`, default 0). With `shock = 1`, the straight pipe reaches raw peaks of +33 dBFS and the Akrapovič rev reaches a click score of 17.7 (the A3 limit is about 2). It is unvalidated against any recording and may alias. Stock and DR650 renders are unaffected (click 1.6–1.7, no NaN). |

### 7.3 Results vs recordings (mean over seeds 11 and 23)

| Bike | Proxy | D before → after | dT before → after | Tilt error before (0.5–1 / 1–2 / 2–4 kHz) | Tilt error after | ≤ 5 dB |
|---|---|---|---|---|---|---|
| XR650L | XL250S | 4.45 → **3.08** | 12.0 → 4.2 | −15.4 / −11.0 / −14.1 | −4.7 / −4.0 / −4.1 | **yes** |
| XT600 | Tenere outlet | 5.09 → 4.58 | 6.1 → 3.5 | −9.8 / −2.6 / −6.1 | −0.5 / +2.5 / +3.9 | **yes** |
| XT600 | Tenere idle | 6.54 → 5.14 | 11.9 → 4.7 | −16.5 / −10.9 / −14.1 | −6.8 / −4.7 / −4.0 | no (0.5–1 k) |
| NX650 | GZ250 | 2.83 → 3.45 | 6.7 → 3.8 | −8.7 / −5.3 / −7.3 | +2.4 / +1.8 / +0.3 | **yes** |
| NX650 | XL250S | 4.66 → **3.03** | 9.7 → 2.2 | −13.4 / −9.1 / −10.0 | −2.6 / −1.6 / −1.6 | **yes** |
| XR650R | XL250S | 4.40 → 4.16 | 6.8 → 2.2 | −10.1 / −4.9 / −7.5 | −4.0 / −0.7 / +0.5 | **yes** |
| XR650R | CRF250 + LeoVince (onboard) | 7.19 → 7.04 | 15.6 → 13.7 | −19.9 / −18.5 / −9.0 | −17.7 / −14.2 / −9.6 | no |
| DR650SE | XL250S | 4.47 → 3.51 | 11.4 → 5.0 | −14.5 / −9.9 / −12.1 | −6.3 / −4.7 / −2.5 | no (0.5–1 k by 1.3 dB) |
| DR650SE | DR-Z400S (ambience-heavy) | 8.80 → 7.79 | 22.1 → 15.2 | −21.3 / −24.8 / −27.1 | −11.5 / −19.9 / −17.8 | no |

**Target met: 4 of 5 bikes** (XR650L, XT600, NX650, XR650R) are within ±5 dB in all three bands against at least one proxy. Before: 0 of 5. The DR650SE misses by 1.3 dB at 0.5–1 kHz.

Mean D per bike:

| Bike | Before | After |
|---|---|---|
| DR650SE | 6.63 | 5.65 |
| XR650L | 4.45 | 3.08 |
| XT600 | 5.81 | 4.86 |
| NX650 | 3.74 | 3.24 |
| XR650R | 5.79 | 5.60 |

Full model tilt, dB re 60–200 Hz (200–500 / 500–1k / 1–2k / 2–4k / 4–8k):

| Case | Recording | Before | After |
|---|---|---|---|
| XR650L vs XL250S | −10 / −18 / −19 / −22 / −26 | −14 / −33 / −30 / −36 / −36 | −14 / −23 / −23 / −26 / −33 |
| NX650 vs GZ250 | −17 / −20 / −19 / −21 / −35 | −12 / −28 / −24 / −29 / −30 | −10 / −17 / −17 / −21 / −28 |
| XR650R vs CRF + LeoVince | +2 / −8 / −17 / −21 / −30 | −10 / −28 / −36 / −30 / −35 | −10 / −26 / −32 / −30 / −35 |

The NX650 vs GZ250 D got worse (2.83 → 3.45) although the tilt improved. Its centroid now overshoots (177 Hz model vs 139 Hz recording; 200–500 Hz +6.6 dB, 4–8 kHz +6.5 dB). The GZ250 is a quiet cruiser with an 80 Hz high-pass.

**Mechanical level at 1 m** (XR650L, mechanical layers only):

| Condition | Before | After | Exhaust at 1 m, for comparison |
|---|---|---|---|
| Idle | ≈ 78 dB(A) | ≈ 84 dB(A) | 73 dB(A) |
| 3000 rpm, no load | ≈ 85 dB(A) | ≈ 92 dB(A) | 84 dB(A) |

The 3000 rpm figure is at the top of the plausible range for an air-cooled 600 cc single (see §4: 80–88 dB, EST). See §7.6.

**Fundamental, robustness, CPU** (`node tools/engine-lab-test.mjs`, all passed, including the headless-Chrome tests):
- A1 firing fundamental exact, e.g. 12.46–12.50 Hz at 1500 rpm.
- A2 no clipping, limiter 0 %.
- A3 click score 1.43–1.56; A/B swap ratio < 1.6.
- V1–V3 physics checks unchanged. No NaN, heap growth 75 kB.
- CPU: AudioWorklet 7.6–11.1 % of the 128-sample block budget (budget 25 %); live 10.8 % mean. Node about 8 % of real time.
- Re-render of all 72 WAVs: 0 clipped samples, limiter gain reduction 0 dB everywhere, no NaN.

### 7.4 Exhaust swap checks after the pass

Same setup as §5, now with a single point microphone. ΔLA / ΔLH in dB re stock; §5 values in brackets.

| Bike | Exhaust (core) | iso ΔLA | wot ΔLA | wot ΔLH |
|---|---|---|---|---|
| XR650L | Akrapovič-style (straight-through) | +5.6 (+7.5) | +9.5 (+12.2) | +3.8 (+4.5) |
| XR650L | SuperTrapp IDS2 (disc) | +6.2 (+7.9) | +10.8 (+12.4) | +9.2 (+9.9) |
| XR650L | FMF Q4 (quiet baffled) | +5.3 (+6.0) | +3.3 (+4.2) | +1.1 (+0.5) |
| XR650L | straight pipe | +15.1 (+17.3) | +16.6 (+19.0) | +9.4 (+7.3) |
| XR650R | Akrapovič Ti | +6.7 (+7.2) | +11.0 (+11.0) | +13.1 (+13.8) |
| XR650R | White Bros E-series (disc) | +7.9 (+8.2) | +12.9 (+11.9) | +18.0 (+18.5) |
| XR650R | FMF Q4 | +8.4 (+7.5) | +5.5 (+4.4) | +10.1 (+9.7) |
| XR650R | straight pipe | +20.1 (+21.3) | +20.7 (+20.1) | +23.0 (+21.8) |
| NX650 | Akrapovič-style | +1.0 (+1.9) | +6.9 (+8.8) | +2.3 (+2.9) |
| NX650 | GPR 2-in-1 | +3.0 (+4.1) | +10.3 (+12.0) | +6.5 (+6.9) |
| NX650 | straight pipes | +7.6 (+10.3) | +11.7 (+12.6) | +9.0 (+7.0) |
| XT600 | Akrapovič-style | +3.8 (+6.3) | +6.7 (+9.1) | +1.9 (+2.1) |
| XT600 | SuperTrapp 4" (disc) | +3.2 (+5.4) | +7.5 (+8.5) | +7.1 (+7.9) |
| XT600 | straight pipe | +15.4 (+20.5) | +18.0 (+19.9) | +15.1 (+13.6) |
| DR650SE | Akrapovič-style | +6.2 (+7.3) | +9.9 (+13.5) | +4.0 (+5.4) |
| DR650SE | FMF Powercore 4 | +5.9 (+7.0) | +9.7 (+13.3) | +3.8 (+5.3) |
| DR650SE | FMF Q4 | +7.4 (+7.5) | +3.0 (+4.8) | +0.5 (+0.8) |
| DR650SE | DG RST (baffled) | +4.8 (+4.6) | +1.9 (+2.9) | +0.9 (+1.4) |
| DR650SE | LeoVince X3 (reverse-flow) | +10.0 (+9.3) | +4.4 (+4.4) | −0.1 (−1.1) |
| DR650SE | straight pipe | +15.4 (+17.7) | +16.5 (+19.7) | +11.9 (+12.6) |

**Why the deltas shrank by 1–3 dB.** The stock reference got louder (iso LA +0.8…+2.9) and brighter: its can no longer over-damps 1–4 kHz, and the stronger mechanical layer adds to every exhaust equally. Stock iso LA at the exhaust position:

| Bike | Now | §5 |
|---|---|---|
| XR650L | 91.8 | 89.6 |
| XR650R | 89.1 | 88.3 |
| NX650 | 93.6 | 92.0 |
| XT600 | 92.1 | 89.2 |
| DR650SE | 90.4 | 89.0 |

**Verdicts (all still hold)**
- **Straight-through is louder and brighter.** It is louder everywhere: +1.0…+6.7 at iso and +6.7…+11.0 at WOT. ΔLH at WOT is +1.9…+13.1.
- **Reverse-flow and quiet cores are quieter and darker at WOT.** Q4, X3 and DG RST give +1.9…+5.5 dB(A) with ΔLH −0.1…+1.1, against +6.7…+11 dB(A) and ΔLH up to +13 for straight-through. As before (§6.5), at no-load iso they are not quieter.
- **More discs is louder.** Monotonic on all five bikes (ΔLA, 4 → 8 → 12 → 16 discs):

  | Bike | ΔLA (dB(A)) |
  |---|---|
  | XR650R | +1.1, +2.3, +3.3 |
  | XR650L | +0.8, +2.0, +3.0 |
  | NX650 | +2.0, +2.9, +3.6 |
  | XT600 | +1.8, +3.1, +4.1 |
  | DR650 | +0.9, +2.0, +2.9 |

- **Worn packing is louder and brighter** (packing 1 → 0.5 → 0):

  | Can | ΔLA (dB(A)) | Δcen at packing 0 (Hz) |
  |---|---|---|
  | Powercore 4 (XR650L) | +2.6, +10.0 | +42 |
  | Arrow (NX650) | +1.7, +8.0 | +16 |
  | GPR (XT600) | +2.5, +8.5 | +43 |
  | Powercore 4 (DR650) | +2.7, +8.7 | +25 |
  | US insert (XR650R) | +1.4, +5.7 | −10 |

  At packing 0.5 the absolute 1–8 kHz level rises by +0.7…+2.5 dB. At 0, the low-mid "bark" rises more, so the HF ratio falls even though the centroid still rises, except for the XR650R stock insert.
- **NX650 twin pipes are phased.**
  - Stock: 1.62 / 1.77 m paths, B lags A by 0.604 ms (r 0.878; §5: 0.65 ms, r 0.84), B−A −0.5 dB.
  - Akrapovič-style: 0.333 ms (r 0.984).
- **Listeners** (stock iso LA, §5 in brackets):

  | Listener | XR650L | NX650 |
  |---|---|---|
  | onboard | 98.7 (95.6) | 99.7 (97.5) |
  | exhaust | 91.8 (89.6) | 93.6 (92.0) |
  | rider | 90.7 (86.9) | 93.5 (91.4) |
  | front | 81.1 (77.7) | 82.4 (79.7) |
  | side | 80.7 (77.2) | 81.1 (78.3) |
  | rear | 79.6 (76.9) | 82.2 (80.3) |

  Every aftermarket option is still louder than stock at every listener, e.g. XR650L Akrapovič at iso: front +1.6, side +2.4, rear +3.5, rider +3.4.

### 7.5 Files changed

- `src/audio/physical/model.js`
  - Multi-event piston slap (`K_SLAP`, `SLAP_CLEAR`, `_calSet('slap', v)`).
  - 10-mode block bank.
  - `earHalf` listener property.
  - Opt-in `phys.shock` finite-amplitude propagation in `Chain.read()`.
- `src/audio/exhausts.js`
  - `ductLossDb()` / `ductLoss()` geometric per-segment losses.
  - `LINED_FRAC`, glass-wool α table.
  - The packing curve stays on straight-through and disc cores (`cal: true`).
- `tools/engine-lab.calibrate.mjs`, `tools/engine-lab.exhaust-deltas.mjs`: single point microphone (`earHalf = 0`).
- `audio-samples/physical/*`: re-rendered.

### 7.6 Remaining issues

1. **0.5–1 kHz is still 6–7 dB short** for the DR650SE and XT600 against the XL250S and Tenere idle recordings. More slap would overshoot the other bikes. The likely missing piece is the stock can's 1-D stop band: a real can's shell and perforates leak around it.
2. **CRF250 + LeoVince onboard** is still 10–18 dB too dark at 0.2–2 kHz. A backpack recorder at speed also picks up chain, tyre and wind, which the model does not have.
3. **Exhaust ringing.** The idle exhaust rings at about 103 Hz with Q ≈ 18. Real pulses are compact (more loss at the open end and in the can).
4. **Mechanical noise at mid rpm** is now ≈ 92 dB(A) at 1 m at 3000 rpm no load. That is plausible but at the top of the range, and it shrinks the aftermarket-vs-stock iso deltas by 1–3 dB.
5. **The stock WOT centroid rose** (XR650L 659 Hz, DR650 895 Hz, XT600 656 Hz). The stock tail jet (EST outlet bore, §6.4) and the mechanical layer now both reach the microphone undamped.
6. **`phys.shock` is physics without validation.** It belongs in Engine Lab as an experiment until a WOT recording of a straight-through can is available to calibrate against.
7. **Ranges.** CAL constants: `K_SLAP` 0.28 (0.26–0.30 all pass), `K_RATTLE` 0.18. EST values: skirt clearance ±40 %, lined fraction 0.4 ±0.3, turbulence factor 1.5 ±0.5, gas temperature ±100 K.

## 8. Independent review of the brightness pass (2026-12-17)

**Scope.** Re-run every tool from scratch, test the §7 result for over-fitting, and listen-by-measurement for harshness above 4 kHz, unnatural ringing, idle character, decel pops, start sequences, gear-shift transients and level consistency. Fix clear defects in the §7 files only.

### 8.1 Reproduction

- `engine-lab.calibrate.mjs` (seeds 11, 23) reproduces §7.3 exactly: mean D 5.65 / 3.08 / 4.86 / 3.24 / 5.60 (DR650SE / XR650L / XT600 / NX650 / XR650R).
- `engine-lab-test.mjs`: all passed, node and headless Chrome.
- `engine-lab.exhaust-deltas.mjs` reproduces the §7.4 log line for line.
- Slap events counted in the model: 6.3 per cycle at idle, 8 at 3000 and 5500 rpm, 7 at 7000 rpm (XT600). The impact size grows with rpm as claimed.

### 8.2 Over-fitting check

**Leave one recording out (calibration set).** `K_SLAP` swept over 0.12 / 0.20 / 0.28 / 0.36 / 0.44 (seeds 11, 23). For each recording, `K_SLAP` was refitted on the other rows (DR-Z400S and CRF250 excluded, as in §7) and the held-out rows scored. Errors are 0.5–1 / 1–2 / 2–4 kHz, model minus recording:

| Held out | Refit `K_SLAP` | Held-out errors (dB) | ≤ 5 dB |
|---|---|---|---|
| XL250S (4 rows) | 0.36 | DR650SE −4.3/−3.6/−2.2, XR650L −2.6/−2.7/−3.5, NX650 −0.5/−0.2/−1.1, XR650R −2.5/−0.2/+0.7 | all 4 |
| Tenere idle | 0.36 | XT600 −4.7/−3.4/−3.6 | yes |
| Tenere outlet | 0.44 | XT600 +3.3/+5.1/+4.8 | no, by 0.1 dB |
| GZ250 | 0.44 | NX650 +6.3/+4.3/+1.6 | no (overshoots) |

The fit generalises within the calibration set. It is not pinned to the XL250S: dropping it moves `K_SLAP` up, not down. §7.6.1 says "more slap would overshoot the other bikes". That only holds from about 0.44 upward: at 0.36 all five bikes pass with the old block bank and mean D does not get worse. 0.28 was kept (see 8.5, item 3).

**Recordings never used for tuning.** Each stock bike was rendered at the recording's rpm (exhaust listener, one point microphone, the recorder's low-cut). The same comparison was run on a snapshot of the pre-§7 model, patched to one point microphone, so the change isolates what the sound itself gained, not the measurement fix. The held-out recordings are F650GS idle, Norton 500 tickover, NSU Max 250, BBC Honda 250 close to the exhaust, and YBR125. Median error across bikes and recordings, 0.5–1 / 1–2 / 2–4 kHz:

| Model | Median error (dB) | Rows within ±5 dB |
|---|---|---|
| Before §7 | −18.6 / −13.1 / −11.7 | 1 / 23 |
| After §7 | −10.9 / −10.3 / −11.3 | 0 / 23 |
| After §8 | −9.9 / −10.1 / −10.6 | 1 / 23 |

- The recordings themselves span about 25 dB. The Honda 250 close to the exhaust is darker than the model (+5…+12 dB error). The F650GS, Norton and YBR125 are much brighter (−8…−19 dB). Microphone position dominates, and the positions are unknown.
- **What the listener actually gained in §7** (one microphone in both trees): about +8 dB at 0.5–1 kHz, +3 dB at 1–2 kHz, +1 dB at 2–4 kHz. Most of the 2–4 kHz gain reported in §7.2 (+8.8 dB) is the measurement fix #1. That fix is correct, because the recordings are mono, but stereo playback in the game never had the comb filter. So the game sound at 2–4 kHz is nearly unchanged by §7.
- On the second segment of the XL250S recording (`lowest-f0`, 1350 rpm) the XR650L misses the ±5 dB target: −5.7 / −5.4 / −7.6 after §8, −6.4 / −5.8 / −8.1 after §7. The "within 5 dB" result is segment-sensitive at the 1–3 dB level.

### 8.3 Defects found and fixed

**1. The slap layer rang as a few discrete tones.**

The finding:
- §7 fed 6–8 slap impacts per cycle into only 10 resonators with Q ≈ 60.
- The metric: on the 72 sample WAVs, spectral flatness 0.5–4 kHz and the largest narrow peak 0.3–5 kHz (dB above the ±⅙-octave median, 4 Hz bins). For reference, every close recording in the set measures flatness 0.2–0.67 (close idles 0.44–0.54) and peaks of 4–10 dB.
- On the idle files the median flatness fell from 0.46 to 0.28, and the median peak rose from 16.3 to 17.6 dB (max 19.4). The peaks sit on block modes at 720 / 905 / 1120 Hz.
- On free revs the peaks reached 28.6 dB (DR650SE stock at 904 Hz) and 27.1 dB (DR650 Q4). That is a hum or whistle no recording has.

The fix (`model.js`, `_configureMech`, `BLOCK_MODES = 32`):
- The crankcase and barrel are now 32 resonators, log-spaced with jitter over 430–4900 Hz × (100 mm / bore).
- They carry the same spectral envelope (the 10 anchor modes smoothed over ⅓ octave) and the same total energy per impulse (Σ g²τ).
- Loss factor η = 0.03 for an assembled, oil-wetted, bolted structure (engine-structure literature 0.02–0.05; EST ±0.01). It is 0.035 for air-oil and 0.05 with a water jacket, and never smaller than the old τ ∝ f^-0.55 law gives.
- A real die-cast crankcase has about 90 modes in this band (≈ 0.02 modes/Hz).
- The slap physics and `K_SLAP = 0.28` are unchanged.

| Sample WAVs, median (max) | Before §7 | After §7 | After §8 |
|---|---|---|---|
| Idle flatness 0.5–4 kHz | 0.46 | 0.28 | 0.42 |
| Idle largest peak (dB) | 16.3 (17.2) | 17.6 (19.4) | 12.6 (14.8) |
| Rev largest peak (dB) | 19.7 (24.5) | 21.5 (28.6) | 17.6 (22.2) |
| Decel flatness | 0.49 | 0.38 | 0.48 |
| Idle 0.5–4 kHz envelope p90/p10 (dB; close idle recordings 5–13, XL250S 9.5) | 7.8 | 7.1 | 9.4 |

- The remaining idle peaks (12–15 dB) are the head and valve-cover modes at 2.35 / 3.42 / 4.78 kHz, which predate §7.
- The remaining rev peaks (17–22 dB) are exhaust resonances at 310–750 Hz.
- More damping also restores clatter contrast between impacts. The envelope figure is now inside the recordings' range.

**2. Onset click in the sample library.**
- The offline idle, rev and decel scenarios start from a primed cylinder that is already turning. The first blow-down into the pipe produced a step 12 ms into each file, up to 21× the 99.9th-percentile sample step on open cans (the median idle click score was 8.6).
- §7 made it larger (15.5 → 21.3 on the NX650 GPR).
- The game starts from rest through the start event and never plays this. `engine-lab-render.mjs` now fades the first 80 ms of those exports in. The idle click score is now 1.6–2.3.
- The test scenarios (A2/A3) are unchanged.

### 8.4 Results after §8 (mean over seeds 11 and 23)

| Bike | Proxy | D (§7 → §8) | Tilt error after §8 (0.5–1 / 1–2 / 2–4 kHz) | ≤ 5 dB |
|---|---|---|---|---|
| XR650L | XL250S | 3.08 → 3.10 | −3.4 / −3.8 / −3.5 | yes |
| XT600 | Tenere outlet | 4.58 → 4.77 | +1.0 / +3.6 / +4.9 | yes (2–4 kHz at the edge) |
| XT600 | Tenere idle | 5.14 → 5.15 | −5.1 / −4.8 / −3.2 | no, by 0.1 dB |
| NX650 | GZ250 | 3.45 → 3.48 | +3.0 / +1.9 / +0.9 | yes |
| NX650 | XL250S | 3.03 → 3.11 | −1.2 / −1.4 / −1.1 | yes |
| XR650R | XL250S | 4.16 → 4.14 | −2.3 / −0.6 / +0.8 | yes |
| XR650R | CRF250 + LeoVince | 7.04 → 6.95 | −16.4 / −12.7 / −9.3 | no |
| DR650SE | XL250S | 3.51 → 3.14 | −4.5 / −4.6 / −2.2 | yes (margin 0.4 dB) |
| DR650SE | DR-Z400S | 7.79 → 7.76 | −10.8 / −18.9 / −17.5 | no |

**5 of 5 bikes are within ±5 dB in all three bands against at least one proxy.** The DR650SE pass is a side effect of the denser bank (0.5–1 kHz −6.3 → −4.5) and its margin is 0.4 dB.

Mean D per bike, §7 → §8:

| Bike | §7 | §8 |
|---|---|---|
| DR650SE | 5.65 | 5.45 |
| XR650L | 3.08 | 3.10 |
| XT600 | 4.86 | 4.96 |
| NX650 | 3.24 | 3.29 |
| XR650R | 5.60 | 5.55 |

The small D losses on the XT600 and NX650 come from the pulse-shape term dE (GZ250 0.16 → 0.23), not from the tilt.

Other checks:
- **Tests.** All passed (node and headless Chrome). A1 fundamental exact (12.46–12.50 Hz at 1500 rpm). A3 ramp click 1.43–1.59, A/B swap < 1.6.
- **CPU.** AudioWorklet 7.9–10.7 % of the block budget (§7: 7.6–11.1), live 10.0 % mean. Node about 9–11 % of real time on a loaded machine.
- **WAVs.** All 72 re-rendered: 0 clipped samples, limiter 0 dB, no NaN.
- **Exhaust deltas.** Re-run after §8: every value within 0.5 dB ΔLA and 1 dB ΔLH of §7.4. Every verdict holds:
  - Straight-through is louder.
  - Q4 is quietest at WOT.
  - More discs is louder, monotonic on all five bikes.
  - Worn packing is louder.
  - NX650 B lags A by 0.604 ms (r 0.878) on stock and 0.333 ms on the Akrapovič-style.
  - Stock iso LA is up 0.2–0.6 dB.

**Measured and not a defect:**
- **Above 4 kHz.** §7 did not add fizz: on every sample WAV, 4–8 and 8–16 kHz moved by ±1 dB. On free revs the disc cans (SuperTrapp, White Bros) carry about 7–10 dB more 8–16 kHz than the two revving recordings (GZ250, F650GS). That predates §7.
- **Idle lope.** The 40–500 Hz envelope contrast is unchanged (model 12–25 dB, close recordings 17–28 dB). Jitter and shimmer are unchanged (§7.3).
- **Decel pops.**
  - Click scores are unchanged.
  - Pop counts rose on some cans, e.g. XR650L stock 2 → 19 afterfires in the rear WAV, and the DR650SE stock 8 → 14 transients. The DR650 stock pops are now 8 dB over the burble (was 4).
  - These come from the §7 duct losses changing the pipe gas dynamics. They are plausible: lean stock XR650Ls with PAIR are known to pop on overrun.
- **Start sequences.** Starter, idle, blip and run-down levels are within ±1 dB of before §7. The XT600 Akrapovič-style start, which never fired before §7, now starts.
- **Gear shift** (scratch render: WOT 2nd → 3rd → 4th, shift event, 120 ms clutch cut):
  - The broadband dip in the cut is unchanged (−1.8…−4.4 dB).
  - The 0.8–2 kHz dip is shallower: −2.5…−6 dB, against −4.5…−11 before §7. Inertia-driven slap keeps running through the cut, as it does on a real engine at 5–6000 rpm, so the cut sounds less "silent" in the mid band.
- **Level consistency.** Stock idle rms at the rear listener is −38…−40 dBFS for four bikes, and −41.8 for the XR650R with its US insert. Stock free-rev rms is −23…−25 dBFS, except the NX650 at −18.7 (twin outlets). These are unchanged by §7 and §8 within 1 dB.

### 8.5 Remaining issues (honest list)

1. **Held-out recordings are still about 10 dB brighter** (median) than the model at 0.5–4 kHz, with a 25 dB spread between recordings. The ±5 dB result holds for the five calibration proxies, not in general.
2. **At 2–4 kHz the game sound is nearly unchanged by §7** (about +1 dB). See 8.2.
3. **`K_SLAP` 0.32–0.36 is better supported** by the leave-one-out test than 0.28: all five bikes pass, and the D values match or improve. It was not changed because it raises the mechanical layer by 1–2 dB, to about 93–94 dB(A) at 1 m at 3000 rpm, extrapolated by the ω² law from idle-only recordings. No recording validates the mid-rpm mechanical level. Decide by ear: `_calSet('slap', 0.34)`.
4. **The valve-train and head modes (6 resonators, Q ≈ 90)** are now the largest idle peaks (12–15 dB against 4–10 in recordings). They predate §7. The same treatment as the block bank would apply if the tick sounds too pitched.
5. **The XR650R cannot hold a 1100–1240 rpm idle** in the calibration harness: it settles at about 800 rpm or stalls. The game uses its spec idle, so this only limits which recordings it can be compared with.
6. **At WOT the XR650R FMF Q4 is quieter than the Akrapovič Ti, but brighter** (centroid 321 against 203 Hz; HF −13.8 against −18.4 dB). "Quietest and darkest at WOT" (§7.4) holds for level on every bike, but for the centroid not on the XR650R.
7. **Still open from §7.6:**
   - the CRF250 onboard comparison (10–18 dB dark);
   - the 103 Hz idle exhaust ring;
   - the stock WOT centroid;
   - `phys.shock` unvalidated;
   - quiet cans no quieter than straight-through ones at no-load iso.

**Files changed in §8:**
- `src/audio/physical/model.js`: `BLOCK_MODES` and the 32-resonator crankcase bank.
- `tools/engine-lab-render.mjs`: 80 ms export fade-in on idle, rev and decel.
- `audio-samples/physical/*`: re-rendered.
- This section.

## 9. Friends' singles: Aprilia SX 125 and Husqvarna SM 610 i.e. (sound-only, Engine Lab) (2026-12-17)

Engine defs: `src/audio/physical/bikes.js` `LAB_ENGINES.sx125` (default Euro 4, type KX1; E5 / E5+ noted) and `.sm610`.
Exhaust and intake option tables (EXHAUSTS.json format, every geometry number with ± and basis) and their graph
compilers: `src/audio/physical/networks-singles.js`. Calibration tool: `tools/engine-lab.calibrate-friends.mjs` (same
method and distance terms as §1, engine built by `createEngine`, friends recordings analysed into `build/`).

**What was set, and why**
- SX 125 idle: 8–13 % misfires at the first try (residual fraction 0.47–0.54). Less valve overlap did not help; the cause
  was the generic single intake chain (218 cm³ between valve and throttle for a 124 cm³ cylinder, so the IVO blow-back was
  re-inhaled). Bike-specific intake (port + manifold Ø27 × 100 mm, 32 mm throttle body) plus `fmep0` 1.25 (EST ±0.3: plain
  main bushings, small engine) → residual 0.36, 0 misfires at 1900 rpm. `ccv` 0.6 and J 0.0055 (EST ±40 %) bring jitter /
  shimmer to the proxies' range (model 2.9 % / 4.1–4.5 %, recordings 2.0–2.5 % / 3.0–3.5 %).
- SX 125 WOT (stock E4): 10.1 Nm at 8000 (spec 11.3, −11 %), 10.6 kW at 10,700 (spec 11, −4 %). SM 610 FULL POWER can:
  54.2 Nm at 4500 (spec EST 53), 33.5 kW at 6500 (spec 39 kW, −14 %: the same breathing limit as the five singles).
- **Absolute level check (SX 125, the only published stationary-noise figures):** exhaust listener 0.5 m / 45°, no load:

  | Variant | rpm | Model dB(A) | RDW dB | Δ |
  |---|---|---|---|---|
  | E4 KX1 (stock) | 5350 | 89.9 | 85 | +4.9 |
  | E5 KT | 5000 | 92.8 | 88 | +4.8 |
  | E5+ XS | 5250 | 90.7 | 86 | +4.7 |

  One constant offset (spread 0.2 dB): the three cans are ordered and spaced as homologated. The offset is the model's
  usual one (the stock 650 singles sit +6…+9 dB over their J1287 claims, §5), half of it mechanical noise.

**Results vs proxies (mean over seeds 11 and 23)**

| Bike | Proxy | rpm (rec) | D | Notes |
|---|---|---|---|---|
| SX 125 | Gixxer 150 idle (CC0) | 1615 (1318) | 4.58 | render clamped to 85 % of the SX idle: the 125 cannot hold 1318 rpm. dH is rpm-shifted |
| SX 125 | YBR125 idle (CC0) | 1615 (1216) | 5.18 | model tilt sits between the two proxies (Gixxer darker, YBR brighter) |
| SM 610 | XL250S idle (CC0) | 1464 | 2.91 | as good as the best five-single pairs (§8.4) |
| SM 610 | DR-Z400S idle (CC0) | 1778 | 9.10 | tilt term dominated by the recording's forest ambience above 1 kHz (as DR650SE: 7.76) |

**Corrections to RECORDINGS-FRIENDS.** The Gixxer 150 idle is ≈ 1318 rpm (line spacing 10.7–11.0 Hz, analyse_recording
and a 6 s Welch both), not 2076 rpm (the orders script locked onto 17.3 Hz). fs-499265 "F650GS" idles with the
even-order comb of a 360° twin (the 2008+ 800 cc twin), so it is not a 652 cc single proxy; not used.

**Checks:** 72 single-bike library WAVs re-rendered byte-identical; AudioWorklet CPU SX 125 13.1 %, SM 610 11.9 %
(GPR mid-full 12.8 %); MC4 robustness 0 NaN, click 1.62–1.89; 68 option × scenario WAVs, 0 clipped samples.

## 10. Friends' multis: BMW F 900 XR and Yamaha FZ6 Fazer S1 (sound-only, Engine Lab) (2026-12-17)

Tool: `node tools/engine-lab.calibrate-multi.mjs [--bikes f900xr,fz6] [--parts torque,orders,loud,pairing] [--quick]`
→ `build/friends-sound/cal/report.json` and one WAV per proxy. Networks: `src/audio/physical/networks-multi.js`. No
recording of either bike is freely licensed, so every order comparison is against a **proxy of the same layout**
(R6 / ZX-6R / Bandit 650 for the FZ6; 270° twins + the 360° F 800 GS contrast for the F 900). The same analyser
(`research/sounds/scripts/orders_multicyl.py`) runs on the model and the recording.

**Firing fingerprints (final model, stock, one point mic):**

| Proxy | Model | Recording | Target | |
|---|---|---|---|---|
| F 900: Continental GT 650 idle 1469, odd/even | +1.0 dB | −2.8 | −9…+5 | ok |
| F 900: Interceptor 650 idle 1428 | +2.8 | −2.5 | −9…+5 | ok |
| F 900: CFMOTO 450MT 1968 (onboard) | +1.6 | −14.7 | −9…+5 | ok |
| F 900: Africa Twin 1044 | +1.2 | −12.1 | −9…+5 | ok |
| F 900 pipes on a 360° crank vs F 800 GS | −25.6 | −25.3 | −30…−20 | ok |
| FZ6: R6 idle 1586, non-firing/firing | −18.8 | −18.3 | −24…−13 | ok |
| FZ6: R6 idle 1514 | −18.8 | −16.6 | −24…−13 | ok |
| FZ6: ZX-6R idle 1144 (below the FZ6's 1300 idle) | −7.9 | −13.3 | −24…−13 | off |
| FZ6: R6 cruise 4471 | −10.1 | −12.3 | −12.5…−10.5 | just off |
| FZ6: R6 cruise 4966 | −15.9 | −10.7 | −12.5…−10.5 | off |
| FZ6 slip-on: ZX-6R Lextek 1306 | −14.2 | −3.0 | −6.5…−2.5 | off |
| FZ6 LeoVince: Bandit 650 LeoVince 1404 (onboard) | −14.7 | −15.5 | −20…−11 | ok |

The 270° k4 comb zero is kept at the listener (MC2: −31.5 dB, a local minimum). **FZ6 4→2 pairing bracket** (seeds
11–14): '12-34' (default, from the fiche) keeps the R6 idle at −14.6…−18.8 dB, with the strongest non-firing order always
k ≡ 2 (mod 4) as on the recordings. '14-23' scatters from −3.4 to −19.1 dB, and its strongest non-firing order is
k ≡ 1/3 in half the runs. At cruise neither is clearly better (4471: −10.1 vs −8.4; 4966: −16.5 vs −13.5). So the
default stays '12-34', still medium-low confidence.

**WOT torque (M7):** the F 900 reaches 76.1 / 78.4 / 77.7 / 80.6 / 77.6 / 72.3 Nm against BMW's 76.9 / 87.1 / 90.1 /
92 / 89.2 / 86.7 (3000…8500 rpm), 83–99 %. The FZ6 gives 55.1 / 47.9 Nm against 63.1 @ 10 000 and 57.3 @ 12 000
(84–87 %). Timing, advance and pipe lengths were fitted inside their EST ranges. What remains is the model's VE ceiling
(≈ 0.85–0.94), not the inputs.

**Idle.** Both bikes stalled within 4–8 s on the generic idle-air trim. Two causes:
- The 0-D gas exchange gives an idle residual of 0.75 (FZ6), where a real engine is about 0.3.
- The torque–speed slope is positive below idle.

Two opt-in, per-bike additions fix this. Both default to off, so the singles are untouched.
- `cal.isc` is an EFI idle-speed controller: PI on the bypass air, plus a derivative "dashpot" on falling rpm, plus a
  spark-advance term.
- `cal.xrOff` is the residual offset seen by combustion.

The gains were grid-searched over 2–3 seeds and every exhaust:
- F 900: {kp 0.2, ki 0.5, kd 0.3, kign 5}, xrOff 0.3. Idle 1236–1249 ± 83–120 rpm, no stall on any exhaust.
- FZ6: {kp 0.5, ki 0.5, kd 1, kign 10}, xrOff 0.4, J 0.012. Idle 1263–1300 ± 50–170 rpm. kd 1 is needed: with kd 0.3
  the slip-on and the LeoVince full system stall.

`cal.fmepA/B` (friction speed terms) also exist and default to the model constants. They are unused.

**Loudness (M9).** Stationary rpm, 'exhaust' listener, dB(A) relative to stock:
- F 900 (4250 rpm):
  - Akrapovič +1.5 (expected about +2). It was −3 before the stock silencer got Ø32 inter-chamber tubes, a Ø40 tail
    and 0.6 lining.
  - SC Conic +1.6 with the killer in, +4.2 with it out.
  - Mivv +2.3 / +4.6.
  - LeoVince +0.8 / +3.4. The maker states 93 dB, about stock +1.
  - Arrow +2.0 / +4.0.
  - Remus +0.8.
  - Generic slip-on +3.2.
- FZ6 (6000 rpm):
  - Aftermarket +1.6…+4.9 (expected +3…+12).
  - De-cat −1.

The order is right. The steps are about half of the research expectations, because the mechanical layer (≈ 93 dB(A)
at the exhaust listener, the house model's known high value, §8 item 3) sets a floor under every option.

**Open problems:**
1. FZ6 stock cruise has too little 200–1000 Hz and too little in the high orders. k9–16 sit at −60…−78 dB against
   −6…−35 on the R6. Even the straight pipe has them at −37…−60, so the deficit is in the source and pipe transfer, not
   the silencer.
2. The FZ6 slip-on raises the sub-firing orders by only about 5 dB, against about 15 on the Lextek proxy.
3. MC5: the FZ6 'verylow' tier is 4.1 dB off 'high' at k4, against a 4.0 dB limit. It was 4.0 before the idle
   calibration and 3.7 with xrOff 0, which stalls.

**Checks:**
- 72 single-bike library WAVs re-rendered byte-identical.
- MC0 −199.8 dB.
- MC1 combs ok. `--ideal` now also stiffens the crank ×20, because the firing-to-firing speed ripple of an uneven
  twin had filled the 180° zero to −32.7 dB.
- AudioWorklet CPU (headless Chrome, while another job held 6 cores):
  - F 900 15.8 % (Akrapovič 15.1 %)
  - FZ6 22.8 % (twin-can LeoVince 22.8 %, verylow 19.3 %)
  - budget 25 %
- 48 sample WAVs in `build/friends-sound/wav/`: 0 clipped, 0 NaN.

## 11. Independent review of the friends' bikes (§9–§10) (2026-12-17)

Everything re-run from scratch on the final code; outputs under `build/friends-review/`. Numbers in §9–§10 that differ
from the ones below are superseded.

**Defects found and fixed**
1. **Mechanical layer drowned the gas sound at high rpm.** At the rear listener, WOT, gas minus mech was:
   - FZ6: −35…−38 dB at 10–14k (mech ≈ 106 dB(A), gas 69)
   - SX 125: −18 dB at 10.7k
   - F 900: −14 dB at 7000
   - XR650L reference: +0.5 dB

   The per-cylinder roughness, slap and valve-tick excitation was the 100 mm-bore singles' value, applied to every
   cylinder whatever its size. The fix is a new opt-in `cal.noiseBoreRef` (mm): excitation × (bore/ref)^2.5, an
   Anderton-type law (intensity ∝ B^5). It is set to 100 for the four friends' bikes and is absent for the five
   singles. Resulting mechK: FZ6 0.35 (−9.2 dB), F 900 0.69 (−3.3), SX 125 0.26 (−11.8), SM 610 0.95 (−0.4).
2. **The FZ6 lumped airbox was an ideal low-pass.** Intake radiation was −12 dB re 1 Pa at 14k. The airbox is now a
   distributed 0.30 m plenum (`INTAKE_GEOM.fz6.boxL`, EST ±0.06), which gives +4 dB re 1 Pa. WOT torque is unchanged
   within 2 Nm.

   Gas minus mech after fixes 1 and 2:
   - FZ6: +5.3 at 4500, −8 at 8000, −13…−17 at 10–14k
   - F 900: −10.7 at 7000
   - SX 125: −6.2 at 10.7k
   - SM 610: +4…+14
3. **ISC integral wind-up stalled the EFI bikes after a blip.** Before the fix, FZ6 stalled in 10 of 22 runs and the
   F 900 in 3 of 20 (20 s free run with a blip and a limiter hold, seeds 11/23, every exhaust). The integrator wound
   the bypass air down during the coast-down. The fix is anti-windup: the integrator only integrates downward while rpm
   is not falling fast. After the fix, 0 stalls in 44 runs:
   - FZ6: idle 1258–1357, post-blip minimum ≥ 915, back to idle in 2.6–2.9 s.
   - F 900: idle 1235–1244, post-blip minimum ≥ 795, back to idle in 1.6–1.9 s.
4. **No automatic quality step-down existed**, although MULTI-CYLINDER-DESIGN §9.3 described one. `PhysicalEngineSound`
   now steps multi-cylinder engines high → low → verylow after 3 consecutive stats reports with mean CPU > 50 %
   (3 s grace after a bike change). A bike change restores the user's tier. Singles never step. This is covered by
   engine-lab-test B5.

**Checks**
- **Regression:**
  - 72 single-bike WAVs are byte-identical to HEAD.
  - The 20 app WAVs from audio-test are byte-identical, and audio-test passes.
  - MC0 −199.8 dB.
  - vite build ok. The production preview runs the worklet through the blob fallback.
- **Lab renders:** 152 WAVs in `build/friends-review/lab2/`, 0 NaN, 0 clipped. Only the straight pipes hit the export
  limiter.
- **270° twin (F 900):**
  - The k4 and k12 comb zeros are kept as local minima at 3000–8500 rpm.
  - Idle odd/even is +1.5…+3.4 dB on the proxies (target −9…+5).
  - The 360° contrast gives −30.6 dB (target −30…−20; the recording is −25.3).
- **FZ6:**
  - R6 idle non-firing −15.9 / −18.7 dB: ok.
  - Slip-on M8 −6.5 dB (Lextek −3.0, target −6.5…−2.5): now ok, was −14.2.
  - R6 cruise −10.1 / −15.9 dB: still off.
  - Above 8k the listener spectrum is k8/k12/k16 over k4 by 17–23 dB. The stock-silencer insertion loss is 30–34 dB at
    8–12k, against 14 dB at 4500.
- **Tilt residuals**, model minus recording, dB per band re 60–200 Hz (200–500 / 500–1k / 1–2k / 2–4k / 4–8k), mean
  over the proxies:

  | Bike | Proxies | 200–500 | 500–1k | 1–2k | 2–4k | 4–8k |
  |---|---|---|---|---|---|---|
  | F 900 | 4 | −9.1 | −4.4 | −5.3 | −5.1 | −8.7 |
  | FZ6 | 7 | −16.2 | −12.5 | −6.7 | −2.1 | −2.5 |

  The model is too dark in the low mids, the same direction as on the singles (§7).
- **Loudness M9** (dB(A) re stock, killer in / out):

  | Option | Model (in / out) | Expected (in / out) |
  |---|---|---|
  | F 900 Akrapovič | +2.2 | ≈ +2 |
  | F 900 SC | +2.4 / +5.6 | +3 / +7 |
  | F 900 Mivv | +3.3 / +6.0 | +3 / +7 |
  | F 900 LeoVince | +1.2 / +4.6 | +1 / +5 |
  | F 900 Arrow | +2.9 / +5.3 | +5 / +9 |
  | F 900 Remus | +1.3 | ≈ +2 |
  | FZ6 aftermarket | +1.8…+6.1 | +3…+12 |
  | FZ6 de-cat | −2.1 | ≈ +1 |

- **SX 125 RDW stationary test:**

  | Variant | Model dB(A) | Homologated | Δ |
  |---|---|---|---|
  | E4 | 86.7 | 85 | +1.7 |
  | E5 | 91.8 | 88 | +3.8 |
  | E5+ | 88.7 | 86 | +2.7 |

  The order is right and the absolute offset is smaller. The spread of the offsets grew from 0.2 to 2.1 dB: with the
  mechanical floor lowered, the E5 can's own excess shows.
- **CPU:** measured in headless Chrome while another job held 6 cores (load average 8–10).
  - Offline, at top rpm WOT:

    | Bike | CPU |
    |---|---|
    | xr650l | 10.8 % |
    | sx125 | 12.4 % |
    | sm610 | 12.8–13.1 % |
    | f900xr | 16.1–17.1 % |
    | fz6 (6000–14 000 rpm, all cans) | 25–29 % |

  - FZ6 verylow costs 22.6 %, and the code before this review measured 24–28 % under the same load. The FZ6 is at the
    25 % budget edge. That is pre-existing, and it fails engine-lab-test B1 when the machine is loaded.

**Open:**
- The FZ6 is mechanical-dominated above about 8k, and k4 is not dominant at high rpm.
- FZ6 cruise non-firing is off.
- FZ6 MC5 verylow is 4.2 dB against the 4.0 dB limit (was 4.1).
- Four FZ6 slip-ons with the killer in are −0.9…−0.2 dB(A) re stock at idle, and up to −4 dB unweighted.
- The SM 610 GPR Nero and LeoVince X3 have 12–14 dB less 1–8 kHz than stock at WOT, because the stock tailpipe jet is
  brighter.
- There is no high-rpm recording proxy for the FZ6.
- F 900 verylow is not cheaper than high.

## 12. FZ6 fix: high-rpm balance, CPU, idle details (fz6-fix, 2026-12-17)

Outputs under `build/fz6-fix/` (scratch tools in `build/fz6-fix/scratch/`). The five app singles, the 20 audio-test
app WAVs and every F 900 / SX 125 / SM 610 Engine Lab render are byte-identical to before (see Checks).

**1. Why the FZ6 was mechanical above 8k and k4 was missing.** Two causes, both measured:
- **The stock silencer was an ideal low-pass.** The underseat shell was two lumped volume nodes (3.0 + 3.6 L) joined
  by a tube: two compliances in series, a 24 dB/oct low-pass with no box modes. Linear insertion loss vs the straight
  pipe (`scratch/tf.mjs`, dB):

  | Hz | 140 | 200 | 280 | 400 | 560 | 800 | 1120 | 1600 | 2240 | 3200 |
  |---|---|---|---|---|---|---|---|---|---|---|
  | lumped (before) | −1 | +12 | 0 | −43 | −57 | −55 | −64 | −53 | −59 | −76 |
  | distributed + baffle (now) | −1 | −3 | −10 | −21 | −19 | −28 | −34 | −12 | −23 | −34 |
  | LeoVince twin (reference) | −1 | +3 | −9 | −19 | −26 | −25 | −22 | −24 | −37 | −48 |

  k4 is 300–470 Hz at 9–14k, exactly where the lumped box removed 43–57 dB: the exhaust got quieter towards the
  redline (exRad 98.8 dB at 4500 → 80.2 at 12 000) while the straight pipe rose 112.6 → 119.9. The shell is now two
  DISTRIBUTED chambers, same volumes (0.14 m Ø165 + 0.16 m Ø169 eq.: the 330 mm shell), separated by a perforated
  baffle modelled as one Ø60 orifice (Cd 0.75). `FZ6_GEOM.boxL1/boxL2/baffleD/baffleL`, EST; `boxL1 = 0` restores the
  lumped box. Distributed chambers alone helped only above 1 kHz; the baffle (one effective expansion stage) is what
  gives the −15…−25 dB at 400–800 Hz that keeps the slip-ons louder than stock.
- **The per-cylinder mechanical excitation was still too high.** With `noiseBoreRef` (§11) the block roughness was
  114 dB @ 1 m at 12k and grows ≈ 56·log N; its energy is the 1–2 kHz pressure-trace harmonics, so no LP / HP corner
  change helps. The R6 / ZX-6R idle 2–4 kHz tilt pointed to −4…−9 dB. New opt-in `cal.mechGain` (× mechK, absent = 1);
  FZ6 0.25 (0.35 gave gas − mech −1.5 dB at 12k). Per-cylinder variation was checked and is not a cause: the cruise
  non-firing level does not move with the trims (×1 / ×0.5 / ×0 → −8.0 / −7.9 / −7.8 dB at 4471).
- Also fixed: the shell layer was silent on the FZ6 (it reads the outlet branch's second-last segment and the FZ6
  stubs have one segment); it now reads the chamber branch.

Rear listener, WOT, gas − mechanical dB(A) (`scratch/diag.mjs`):

| rpm | 1300 | 4500 | 8000 | 10 000 | 12 000 | 14 000 |
|---|---|---|---|---|---|---|
| stock, before (§11) | | +5.3 | −8 | −13…−17 | | |
| stock, now | +11.5 | +16.3 | +5.9 | +2.6 | +0.6 | +2.6 |
| LeoVince twin, now | +16.3 | +16.3 | +6.4 | +7.6 | +5.9 | +4.2 |
| slip-on archetype, now | – | – | +9.1 | +9.1 | +10.2 | +8.3 |

Orders at the rear listener, 2 s WOT holds (`build/fz6-fix/ab/fz6_stock_hold_rear_*.wav`), k4 re strongest order:
before −11 / −18 / −9 dB at 10 / 12 / 14k (k8–k16 on top), now 0 / 0 / 0 (k4 leads; k8 −6…−14). At 8000 k8 still leads
k4 by 9 dB (stock; LeoVince 4 dB): a header / collector response near 270 Hz that is in the gas-only signal too. At
idle the k16 line (16 valve events per cycle) led before; now k4 leads (k8 −6, k12 −8, k16 −11; R6 recording −22 /
−15 / −19).

**2. Analyser bias (orders_multicyl.py).** The coarse fundamental score is flat over a plateau and the strict '>' kept
its lowest ff (−0.5 %). On steady renders the cycle lines from k ≈ 8 up are narrower than the reading window, so they
were read off the line: model R6 cruise 4966 k12 −50.9 dB → −16.6 with the fix (least-squares ff from the interpolated
firing-harmonic peaks). Recordings barely move (4966 non-firing −10.7 → −9.5, 4471 −12.3 → −12.1). §10–§11 cruise
numbers of the MODEL are superseded; the "k9–16 at −60…−78" of §10 open problem 1 was mostly this bias.

**3. New high-rpm proxy.** "R6 cruise 6429" (R6 ride, steady 6th gear, k4 SNR 29 dB): the highest steady-rpm stock
inline-4 segment in the free recordings. The "430 Hz dominant line" stretches of the R6 scan are k8 at 6400–7100 rpm,
not k4 at 13k (k1/k3/k5 of the 6.5k cycle are present).

**4. Calibration, final** (`build/fz6-fix/cal-final/report.json`, fixed analyser):

| Proxy | Model | Recording | Target | |
|---|---|---|---|---|
| R6 idle 1586 | −19.7 | −18.3 | −24…−13 | ok |
| R6 idle 1514 | −19.2 | −16.6 | −24…−13 | ok |
| ZX-6R idle 1144 | −2.8 | −14.5 | −24…−13 | off (below the FZ6 idle) |
| R6 cruise 4471 | −7.2 | −12.1 | −12.5…−10.5 | off |
| R6 cruise 4966 | −8.4 | −9.5 | −12.5…−10.5 | off (recording itself now −9.5) |
| R6 cruise 6429 (new) | −8.0 | −14.3 | −16…−9 | just off |
| Lextek slip-on 1306 | −4.7 | −3.1 | −6.5…−2.5 | ok |
| Bandit LeoVince 1404 | −16.9 | −19.4 | −20…−11 | ok |

The Lextek value is chaotic: seeds 11–14 give −9.6 / −10.4 / −2.5 / −16.9 dB (Goertzel, `scratch/nfseeds.mjs`), with
or without the CPU segment merges below; read it as "within the seed spread". M7 WOT torque: 55.5 / 63.1 Nm at 10 000
(88 %), 48.7 / 57.3 at 12 000 (85 %), 66.3 kW at 13 500 (§10: 55.1 / 47.9 Nm).

**5. Loudness M9** (stationary 6000 rpm, 'exhaust' listener, dB(A) re stock 95.8; and free idle, quick M9):

| Option | 6000 (in / out) | Expected | Idle (in / out) | Before (6000 / idle) |
|---|---|---|---|---|
| LeoVince LV One twin | +3.4 / +6.3 | +4 / +8 | +1.6 / +4.1 | |
| Two Brothers M-2 | +4.6 / +7.3 | +8 / +12 | – / +6.5 | |
| GPR Ghost | +2.7 / +5.5 | +4 / +8 | +0.9 | |
| GPR M3 Poppy | +4.8 / +7.3 | +6 / +10 | | |
| Scorpion Factory | +3.0 | +3 | +1.2 | |
| LeoVince full | +7.7 | +7 | | |
| Akrapovič-style (virtual) | +3.7 / +6.6 | +4 / +8 | +2.4 | |
| slip-on archetype | +6.8 | +7 | +4.5 | |
| de-cat (virtual) | +1.5 | ≈ +1 | +0.6 | −2.1 / −1.2 |

Killer-in slip-ons at idle were −1.6…−0.4 dB(A) re stock; now +0.9…+2.4.

**6. Return to idle.** The ISC dashpot (D on falling rpm, kd 1) held 1.3–3.5 × idle air through the whole coast-down:
2.6–2.9 s from a blip back to 1.15 × idle. New opt-in `cal.isc.dBand`: the dashpot acts only below dBand × idle (absent
= always). FZ6 1.4: back in 1.63–1.70 s, 0 stalls in 22 runs (11 exhausts × seeds 11 / 23, 20 s with a blip and a
2 s WOT limiter hold), idle 1269–1337 ± 58–135 rpm, post-blip minimum ≥ 785 rpm (straight pipe; ≥ 946 with a silencer).
Misfires over the 22 runs rose 69 → 207 (≈ 0.3 % of combustion events; the approach to idle is faster and leaner).

**7. CPU.** Profile (Node, FZ6 stock 12k): cylinders + orifice flows 32 %, network read / nodes / scatter 30 %,
the rest of the sample loop 20 %. The exact micro-optimisations alone (`mcOflS` with a precomputed √(R·T) per side,
per-cylinder port lists, hoisted Woschni bore term, reused crank acceleration) measured ±0. What helped:
- **N ≥ 3 fast path** (`MultiEngine.fast`, off for the singles and twins, so they stay byte-identical): analytic-slope
  port Newtons with a 1 ppm early exit (`mcOflD`: one flow call per iteration instead of two, 1–2 iterations warm,
  was always 3 × 2), Woschni every 8 samples (staggered), table sine for slap and gear whine, exp/log Woschni.
- **Exact for every bike:** inlined event crossings (`_x` was a call: `_step` is over TurboFan's inlining budget),
  clutch / lever / thump modal banks skipped while exactly silent, rpm tested before the decompressor string compares,
  the shell's straight-through string compare hoisted.
- **FZ6 network segments 38 → 32 (twin cans 47 → 39):** catalyst cones folded into the riser / monolith faces
  (`FZ6_GEOM.catMerge`), intake head port + throttle body as one equal-volume segment (`INTAKE_GEOM.fz6.mergeTB`), the
  40 mm unperforated lead of the FZ6 cans folded into the first core segment.

Node (`scratch/benchab.mjs`, same geometry both sides): −10…−14 % from the fast path alone. Headless Chrome worklet,
same session, interleaved A/B, min of 3 (`scratch/cpuab.mjs`, load average 2.3–3.2):

| Case | Before | Now |
|---|---|---|
| stock 14 000 | 22.6–23.0 % | 19.4–20.1 % |
| stock 6000 | 22.3–22.9 % | 19.9–21.2 % |
| LeoVince twin 12 000 | 23.3–24.8 % | 20.7–22.0 % |
| Two Brothers twin 12 000 | 22.8 % | 20.8–21.3 % |
| verylow 12 000 | 19.0–19.7 % | 17.0–17.4 % |

**8. MC5 (verylow).** 'verylow' cloned cylinder #1 (outer: longest primary, no connecting pipe). Every cylinder then
blew down like an outer one and the idle k12 / k16 came out 5.3 dB over 'high' (`scratch/mc5m.mjs`: master #1 / #4
k16 −5.2 / −5.5 dB, master #2 / #3 −11.8 / −11.6, 'high' −10.5). For N ≥ 3 the verylow cylinder is now the second in
firing order (an inline-4's inner cylinder for both 1-2-4-3 and 1-3-4-2): MC5 1.8 dB (limit 4). Its non-firing level
stays low (−34 vs −21 dB): the clones differ only by the CCV gain.

**Checks**
- 72 single-bike library WAVs byte-identical; audio-test passes and its 20 app WAVs are byte-identical.
- Engine Lab, all bikes × all exhausts × 4 scenarios (152 WAVs, `build/fz6-fix/post-lab` vs `pre-lab`): the 108
  F 900 / SX 125 / SM 610 files byte-identical, the 44 FZ6 files differ; 0 NaN, 0 clipped.
- SX 125 / SM 610 / F 900 (stock, Akrapovič, GPR; high and verylow) bit-identical sample by sample (`scratch/bitcmp.mjs`).
- engine-lab-test: all passed (MC0–MC6, B1–B5). B1 (16 s offline WOT ramp 3000 → 6000 incl. JIT warm-up, load
  average 3.1): FZ6 20.7 %, LeoVince twin 21.5 %, verylow 16.0 % (before: 22.8 / 20.4–22.8 / 16.8–19.3 %), F 900 15.1 %.

**Open**
- FZ6 cruise non-firing is 1–6 dB above the R6 at 4471 / 6429. It is geometric (insensitive to the trims; the 1+4 /
  2+3 pairing is worse) and was not changed.
- Stock at 8000: k8 leads k4 by 9 dB. Stock at 12k: gas − mech only +0.6 dB.
- ZX-6R idle 1144 is below the FZ6 idle and stays off.
- Two Brothers (+4.6 / +7.3) and the GPRs are 1–4 dB under their expected killer-in / out levels.
- SX 125 / F 900 high-rpm mechanical dominance (§11) is unchanged (they had to stay byte-identical).
- CPU margin is 1–4 % under the 25 % budget on this machine with other jobs running.

## 13. Tomos A35 Automatic and APN 6 (voice-tomos, sound-only, Engine Lab) (2026-12-17)

Code: `src/audio/physical/twostroke.js`, `networks-2t.js`, `kits-2t.js` (new), `bikes.js` (`tomos_a35`, `tomos_apn6`).
Data: `research/tomos/sounds/{RECORDINGS.md, TUNING-2T.json, TWO-STROKE-DESIGN.md}`. Renders: `build/tomos-sound/`.

### 13.1 Method
- Tilt metric as in `tools/engine-lab.calibrate.py`: band levels re 60–200 Hz for 0.2–0.5 / 0.5–1 / 1–2 / 2–4 / 4–8 kHz,
  plus the 60 Hz–8 kHz centroid. Recording windows are picked from the analysis f0 tracks (top two thirds by quality).
- Model: steady operating points in follow mode, 4 s after 2.5 s warm-up, rear listener (`build/tomos-sound/cal-render.mjs`,
  `cal-tilt.py`).
- Freely licensed recordings only (RECORDINGS.md); no A35- or APN 6-specific recording is free, so the stock targets are
  the closest relatives.

### 13.2 Results

| Recording / model | rpm | centroid Hz | 0.2–0.5k | 0.5–1k | 1–2k | 2–4k | 4–8k |
|---|---|---|---|---|---|---|---|
| fs-699628 old Tomos (piston-port 50, stock can) | 5310 | 1043 | 0.2 | 5.4 | 3.0 | −3.8 | −6.1 |
| A35 stock, thr 0.8 | 5300 | 1045 | −4.0 | −7.3 | −1.4 | −6.5 | −8.6 |
| APN 6 stock, thr 0.8 | 5300 | 869 | −2.2 | −4.3 | −5.4 | −5.8 | −9.6 |
| fs-488695 Simson (fan-cooled 50, cruise) | 3705 | 814 | −0.9 | −5.5 | −4.7 | −9.4 | −8.5 |
| APN 6 stock, thr 0.3 | 3700 | 694 | −0.5 | −4.7 | −7.4 | −6.4 | −12.0 |
| fs-127592 Derbi GPR 50 Metrakit (race kit + pipe) | 11070 | 824 | 7.5 | 15.2 | 5.3 | −0.5 | −1.0 |
| A35 Parmakit 70 + PHBG 17.5 + Homoet P4 | 11000 | 1951 | 6.2 | 17.0 | 24.8 | 19.0 | 11.9 |
| WWS Tomos D7 (Commons) | 10290 | 2040 | 6.6 | 4.9 | 9.8 | 6.0 | 5.9 |
| D7 chamber | 10300 | 2231 | 3.6 | 4.0 | 13.8 | 12.4 | 9.6 |

### 13.3 What changed (all tagged CAL in the code)
- **Intake silencers.** The A35 box went from 0.4 L / Ø14×80 to 0.8 L / Ø12×120 (Helmholtz ≈ 51 Hz). The APN 6 frame air
  cleaner went from 0.35 to 1.5 L / Ø16×100.
  - The old boxes resonated at 112 Hz, on the firing line, so the intake was as loud as the exhaust and the spectrum
    was 8 dB too dark.
- **Stock silencer and nobaffle/protikonus.** These now have `shock: 1` (finite-amplitude steepening in the short
  header, which a stock can does not filter out).
- **A35 header length.** It went from 0.72 to 0.84 m to restore the WOT calibration after the intake change:
  - before: 3.06 Nm / 1.68 kW;
  - after: 3.30 Nm @ 3500 (factory 3.5, −6 %) and 1.54 kW @ 5200 (factory 1.45, +6 %).
- **APN 6 fan gain.** 0.02 → 0.1 (blade-pass audible at idle; negligible in the band table).
- **Afterfire.** `cal.scHCfired` 0.08 sets how much of the short-circuited charge stays ignitable after a cycle that
  fired. A quiet afterburn at exhaust opening (0–80 % by port temperature × charging efficiency) clears the HC/O2
  pocket while the engine fires steadily.
  - Before: the stock A35 popped 43 times in a WOT sweep above 7000 rpm, and piped kits popped 5–13 per second.
  - Now: WOT sweeps give 0 pops.
  - Overrun pops after misfire strings remain, but they are rarer than before (0–1 per decel render instead of 1–5).

### 13.4 Mechanics checks (Node T2.9, `tools/engine-lab-test.mjs`)
- **A35 rolling road** (28 s, free mode, own crank + two centrifugal clutches + vehicle 125 kg):
  - clutch-1 stall 4170 rpm (design §11.2: 3500–4500);
  - clutch 2 bites at 18.5 km/h (18–20 [C]) with a 1318 rpm drop;
  - top speed 46.1 km/h;
  - coasts down to idle (1590 rpm at 0.1 km/h) with the clutches open.
- **NL 25 km/h version:** top 29.8 km/h; clutch 2 at 12.3 km/h.
- **APN 6 through 4 gears:** top 50.3 km/h (TN 48).
- **Pipe coming on** (A35 + Airsal 65 + SHA 16): Tecno Bullet 3.93 Nm @ 6000 → 5.05 @ 7700 (stock can 3.75 @ 7700).
  - The sweep render rises about 5 dB over 1 s where the pipe comes on.

### 13.5 Open problems
- **Fit to the old-Tomos recording.** The A35 matches it in centroid, but every band sits 2.5–13 dB under it re
  60–200 Hz (worst 0.5–1 kHz, −12.7 dB). The model carries too much firing-frequency bass relative to the rest. That recording is an unidentified older piston-port Tomos, not an A35.
  - The fan does not explain the 500–1k gap.
  - No free A35 or APN 6 recording exists to settle it.
- **High rpm is too bright.** At 1–4 kHz the model is +8–20 dB brighter than the Derbi for race kits and +4–6 dB
  brighter than the WWS recording for the D7.
  - Race kits: the 2T mechanical bank (combustion roughness ∝ d²p, port ticks ∝ ω) adds about 11 dB at 1–2 kHz at
    11,000 rpm. The exhaust alone is also +8 dB.
  - D7: the exhaust alone accounts for it.
  - The stock A35 at 5300 needs that mech level to reach the old-Tomos 1–2k, so the rpm law of the 2T mech (not its
    level) is the suspect.
  - Evidence is a single, non-Tomos race recording; left uncalibrated.
- **APN 6 WOT torque** is 2.48 Nm @ 3500 (factory 4.02, −38 %) and 1.59 kW @ 5000 (1.85).
  - None of these helped: trapped vs geometric CR 8.4, intake 140–150°, crankcase ratio 1.6, scavenging.
  - The APN 6 port timing is EST (not published).
- **D7 power:** 4.23 kW vs 7 kW (pre-existing).
- **Estimated data:** aftermarket port maps (Airsal / Alukit / Parmakit, APN 6S, 74 cc) and dealer-pipe internals (lengths
  from L_t = c·E_o/12N at the advertised peak rpm, bellies / cone angles from TF-EXP rules) are EST, with provenance on
  every option.

## 14. Independent review of §12 (FZ6 fix) and §13 (two-stroke) (sound-review, 2026-12-17)

Re-run from scratch on commit 5095016; outputs and scripts under `build/sound-review/r2/` (listening set: `r2/listen/`).
No audio code was changed by this review.

**Regression (proved, not taken from the reports)**
- 72/72 single-bike library WAVs byte-identical to `audio-samples/physical`; audio-test passes and its 20 app WAVs are
  byte-identical to `audio-samples/`.
- 037720c vs 5095016, float-level SHA-1 of every render: 420/420 high-quality renders (5 singles + F 900 + SX 125 + SM 610,
  all exhausts × idle/rev/decel/start) and 80/80 F 900 low/verylow renders identical; only the FZ6 differs. Engine Lab
  WAVs: 108/108 F 900 / SX 125 / SM 610 files identical.
- Production path: the blob worklet that `index.js` builds for `vite build` (model + multicyl + twostroke + worklet in one
  scope) loads and is sample-identical to the dev path for all 12 engines (`r2/blobcheck.mjs`).
- engine-lab-test (Node + headless Chrome) all passed; audio-test passed; vite build ok.

**CPU** (headless Chrome worklet, 8 s WOT, min of 3; 037720c → now): FZ6 stock 14 000 24.0 → 20.5 %, 12 000 24.0 → 19.4 %,
LeoVince twin 25.3 → 20.9 %, Two Brothers 23.6 → 20.6 %, verylow 21.0 → 18.1 %; F 900 9000 16.2 → 14.3 %; D7 + Homoet 6P
12 500 17.9 %; A35 open chamber 8000 14.5 %. Under budget, margin 3–5 % for the FZ6.

**FZ6.** k4 leads at 10/12/14k (reproduced; at 12k k8 −7, k16 −9 dB; A-weighted k16 −3.4 dB, mostly mechanical); at 8000
k8 still leads k4 by 7.6 dB. MC5 verylow 1.8 dB. **Tilt against the R6 cruise proxies got darker** (model − recording,
0.2–0.5 / 0.5–1 / 1–2 / 2–4 / 4–8 kHz, `build/fz6-fix/*/report.json`):

| Proxy | before §12 (§11) | mechGain 1 + new silencer | final (mechGain 0.25) |
|---|---|---|---|
| R6 cruise 4471 | −10.3 −16.4 −15.8 −7.2 −7.7 | −6.0 −10.4 −12.3 −3.7 −4.2 | −5.9 −13.6 −12.6 −13.4 −12.7 |
| R6 cruise 4966 | −19.6 −20.7 −19.4 −10.7 −14.2 | −12.5 −12.2 −10.3 −4.7 −8.1 | −12.4 −15.3 −12.2 −15.5 −15.9 |
| R6 cruise 6429 | – | −12.9 −12.6 −15.1 −10.6 −16.5 | −14.1 −20.9 −23.9 −24.0 −26.7 |
| R6 idle 1586 | −24.0 −9.6 −2.3 +4.5 +7.2 | −19.8 −7.2 +0.4 +6.9 +9.5 | −21.1 −13.7 −1.0 +3.6 +7.5 |

The idle proxies are too bright at 2–8 kHz and the cruise proxies too dark: the mechanical bank's rpm/load law, not its
level, looks wrong (the same suspicion as §13.5 for the 2T). `mechGain` 0.25 fixes the high-rpm balance the user heard but
costs 9–11 dB of 2–8 kHz at cruise against the recordings. FZ6 stock WOT 12 000 before → after: −7.1 dB(A), centroid
1614 → 619 Hz (`r2/listen/05`, `06`).

**Two-stroke physics** (binned cycle traces, `r2/trace2t.mjs`): port flows only inside their windows; A35 WOT 4000: p(EO)
3.4 bar, p(TO) 1.48 < crankcase 1.60 bar, pmax 31 bar at 16° ATDC, crankcase 0.885–1.62 bar, reed opens at ≈ 225° (case
< 0.98 bar), flutters at ≈ 800 Hz and seats ≈ 20° ATDC. D7 chamber at 11 000: diffuser suction −0.35 bar at TO+30°,
plugging +0.3 bar before EC, cylinder 1.8 bar at EC; at 8000 the plugging pulse comes back before TC and suction at EC
pulls charge out. Light load: P(miss | miss) < P(miss | fire) on all three engines (emergent 4-stroking); idle A35 54 %,
D7 52 % misfires; free idle A35 1730 ± 250, APN 6 1520 ± 215, D7 2444 ± 90 rpm.

**Open problems found**
- **Stock-port chambers come on the pipe 21–26 % below the L_t rule** (charging-efficiency peak; TWO-STROKE-DESIGN §16.3
  wants ±10 %): A35 generated chamber 5500 vs 6999, Tecno Bullet 5500 vs 7459, Homoet P4 6000 vs 8122, APN 6 chamber 5000
  vs 6616. The D7 (E_o 190°) is −2.2 %. T2.5 only tested the D7; engine-lab-test now reports the A35 / APN 6 chambers as
  CAL lines. The option texts say "on the pipe near 7000" for the A35 pipes.
- **Silenced chambers are not louder than stock.** A35 WOT 5200, dB(A) re stock: generated chamber 0.0, Tecno Bullet +1.4,
  LeoVince SiTo +2.8, Homoet P4 +0.2 (open chamber +9.4, baffle out +10.3); crest 11.5 vs stock 12.3 dB. Free-rev SPL:
  A35 silenced pipes 79.1–80.0 vs stock 80.1; APN 6 chambers 77.8–78.1 vs stock 79.4. The packed silencer
  (two segments of k 0.55 above 500 Hz plus two lossy volumes) is the cause (an unpacked, volume-free silencer gives
  +10 dB(A)); the only silenced-pipe recording (Derbi race kit) says the model is already too bright, so it was not
  changed. The option texts promise "sharper and louder".
- **No audible surge at the D7 on-pipe rpm:** the sweep level rises 6600 → 9500 rpm and is flat (±1 dB) through 10.5–12k
  while the charging efficiency rises × 1.59.
- **Shock onset step:** the stock A35 sweep jumps +3.5 dB (+8 dB above 2.5 kHz) within 0.1 s at 5550 rpm and falls back at
  ≈ 6000 (`r2/listen/15`, 5.1–5.9 s). It is the finite-amplitude steepening (`shock: 1`); with shock 0 it is gone.
- **Harmonic contrast:** steady renders show 45–56 dB between harmonics and the inter-harmonic floor (recordings 10–19 dB).
  The XR650L does the same (45 dB): fixed-rpm follow mode, not a 2T defect.
- Free-mode rev-down is slow on the 2T: A35 6150 → 2680 rpm in 4.2 s (J 0.0035, drag 0.25–0.37 Nm), XR650L 7350 → 1300
  in 2.6 s. Engine Lab only (the app runs follow mode).
- Spectra vs recordings (model − recording, same bands): A35 stock 5300 vs old Tomos −4.3 −12.8 −4.5 −2.8 −2.5; APN 6 3700
  vs Simson −0.1 +0.1 −3.3 +1.0 −4.0; D7 chamber 10 300 vs WWS D7 −3.2 +0.4 +4.4 +6.8 +4.6.

## 15. FZ6 cruise tone: mechanical laws, intake hiss, silencer baffle, idle control (fz6-cruise-tone, 2026-12-17)

Tool: `tools/engine-lab.calibrate-fz6.mjs` (octave bands 60 Hz–11 kHz of the model vs the inline-4 proxies, tilt re
125–500 Hz, model − recording; growth = cruise − warm idle of the same R6 ride recording; WOT holds at the rear listener
with gas − mech dB(A), k1–16, centroid). Band levels of the recordings: `research/sounds/scripts/bands_segment.py`.
Outputs `build/fz6-tone/` (`cal-before`, `cal-after`, `cal-multi-after`, `listen/{before,after}`, `lab-{before,after}`).

**The cruise proxies were run at the wrong load.** The R6 cruise segments are 6th gear (overall 7.23, tyre 1.98 m:
73 / 81 / 106 km/h); road load (CdA 0.4, Crr 0.015, 270 kg, 90 % driveline) is 6.8 / 7.9 / 12 Nm at the crank = throttle
0.028 / 0.033 / 0.058 (IMEP 2.4–3.7 bar). §12–§14 drove them at 0.22–0.32 (32–33 Nm, half load): k4 came out ≈ 9 dB too
strong and the whole spectrum "too dark" by that much. `calibrate-multi` now uses the road-load throttles.

**Physical causes found** (component renders by source mask, `build/fz6-tone/scratch/comp.mjs`, `mech.mjs`):
- Idle 1–8 kHz was the neutral rattle (clutch bank, 67 dB at 1–2 kHz at the exhaust listener) and the throttle hiss,
  which the multi engine adds at the snorkel mouth without the 9 L airbox in between (60 dB at 1–4 kHz).
- Cruise 0.5–8 kHz lacked the valve train and cam chain: `mechGain` 0.25 scaled the whole bank, but only the combustion
  roughness (∝ d²p, dominant at WOT 1–2 kHz) needed the cut. The cam-chain band was fixed at 2.6 kHz and saturated at
  4000 rpm; a 20-tooth crank sprocket meshes at 20 × N/60 (1.5 kHz at 4500, 4.7 kHz at 14 000) with level ∝ N.
- The block modes were sized from the 65.5 mm bore (×1.53 up in frequency vs the 100 mm reference): a crankcase
  radiates from the case, not the bore.
- The silencer shell (Ø60 baffle orifice) passed 5–8 dB too little 0.5–1 kHz re 125–500 Hz on every stock inline-4 idle
  and the road-load cruises.

**Changes (FZ6 only; opt-in fields, every other bike byte-identical):**
- `cal.mech` (multicyl.js, new opt-in): head × 1.5, cam × 4.5 ∝ N (`camExp 1`) on a band at the chain meshing rate
  (`camTeeth 20`, EST ±3), combustion roughness × 0.3, neutral rattle × 0.35, block bank sized as a 100 mm case
  (`caseBore`). Other fields (`slap`, `whine`, `headExp`, `whineExp`, `ref`, `camQ`) default to 1 / 0.
- `INTAKE_GEOM.fz6.hissTL 15` (networks-multi.js, new opt-in): airbox transmission loss on the hiss (expansion chamber
  m = 10.6 → 11.7 dB + element 3 dB, EST ±5).
- `FZ6_GEOM.baffleD` 60 → 70 (≈ 18 % porosity of the Ø165 baffle). Ø75 matched 0.5–1 kHz 2 dB better but let k8 pass
  above k4 at 9000 (exhaust-only k4 − k8 at 9000: Ø60 +5, Ø65 +2, Ø70 0, Ø75 −3 dB).
- `cal.isc` kd 1 → 0.85, dBand 1.4 → 1.3: the dashpot caught the slip-ons at 1550–1670 rpm (hang 0.7 s, return to idle
  2.5 s). kd 0.7 / 1.25 returned as fast but stalled with the idle target forced to 1144–1163 rpm.

**Result** (resid = model − recording tilt, bands 0.5–1 / 1–2 / 2–4 / 4–8 / 8–11 kHz; before = commit 0cd64de):

| Proxy | before | after |
|---|---|---|
| R6 idle 1586 (cold) | −4.5 +7.9 +12.2 +16.2 +15.4 | −1.1 +1.1 +5.1 +7.4 +5.4 |
| R6 idle 1514 | −3.5 +7.3 +11.3 +17.0 +17.3 | −0.5 +0.7 +4.0 +7.8 +7.0 |
| R6 idle 1302 (warm) | −4.1 +8.0 +7.7 +15.9 +17.8 | −1.7 +0.7 +0.7 +7.5 +8.0 |
| ZX-6R idle 1144 | −4.3 +8.2 +7.5 +4.7 +2.6 | −1.5 −1.0 −0.7 −3.5 −6.5 |
| Bandit 1250 idle 1163 (contrast engine) | −8.5 +0.1 −2.1 −2.7 −5.1 | −5.3 −8.0 −9.5 −10.5 −13.7 |
| R6 cruise 4471 (73 km/h) | −6.3 −5.7 −3.4 −1.1 −4.8 | −0.8 −2.5 −0.2 +1.0 −2.4 |
| R6 cruise 4966 (81 km/h) | −12.3 −8.7 −5.5 −4.8 −8.1 | −7.0 −5.2 −2.0 −1.4 −4.9 |
| R6 cruise 6429 (106 km/h) | −3.1 −5.0 −1.9 −6.0 −9.5 | +0.4 −2.1 +3.5 +0.9 −1.8 |
| mean idle (incl. Bandit 1250) | −5.0 +6.3 +7.3 +10.2 +9.6 | −2.0 −1.3 −0.1 +1.7 0.0 |
| mean cruise | −7.2 −6.5 −3.6 −4.0 −7.5 | −2.5 −3.3 +0.4 +0.2 −3.0 |

The R6 and ZX-6R idles disagree with each other by 11 dB at 4–8 kHz (same engine family, different mics): the R6 ride
recording's +7.5 at 4–8 kHz is at the limit of what these recordings can tell. Growth warm idle → cruise 4471 (1–2 / 2–4
/ 4–8 / 8–11 kHz): model − recording −15.6 −12.8 −18.8 −24.3 → −5.4 −3.0 −8.7 −12.6. The R6 cruise 2–8 kHz is noise-like
(harmonic fraction ≈ the inter-harmonic floor), i.e. tyre / wind / chain on the ride, which the engine model does not
produce.

WOT holds, rear listener, stock (before → after): gas − mech dB(A) 10 000 +2.9 → +6.1, 12 000 +1.0 → +4.4, 14 000
+2.4 → +6.0; k4 strongest at 10–14k; centroid 12 000 700 → 678 Hz, 14 000 786 → 868 Hz; dB(A) 12 000 89.8 → 88.8.

Loudness re stock, 'exhaust' listener, 6000 rpm (M9): LeoVince +3.7 / +6.5 (killer in / out), Two Brothers +4.9 / +7.5,
GPR Ghost +3.0 / +5.8, M3 +5.0 / +7.5, Scorpion +3.2, LeoVince full +7.9, Akrapovič-style +3.9 / +6.8, de-cat +0.8
(was +1.5), slip-on +7.0. Return to idle after a blip at the limiter: 1.76–1.87 s on every exhaust (was 1.76–2.56 s),
0 stalls in 66 runs (seeds 11 / 23 / 5 / 37 / 2 / 71), lowest 920 rpm.

**Checks.** 72/72 singles library WAVs and the 20 audio-test app WAVs byte-identical; 196/196 Engine Lab WAVs of the
other lab bikes (F 900, SX 125, SM 610, A35, APN 6, D7, all exhausts) identical between the tree with and without the
multicyl.js / networks-multi.js changes; engine-lab-test and audio-test pass; vite build ok. CPU (headless Chrome
worklet, 8 s WOT, min of 3, interleaved with the 0cd64de tree): stock 14 000 18.6 → 19.1 %, 12 000 19.0 → 18.7 %,
6000 18.9 → 18.8 %, LeoVince 12 000 19.8 → 20.0 %, Two Brothers 12 000 19.8 → 20.7 %, verylow 16.3 → 16.1 %.

**Open problems**
- **At 7500–9500 rpm WOT k8 leads k4** (rear: 8000 −11, 8500 −3 dB; rider 8000–9500 −8…−11; exhaust 8000–9000
  −16…−2). Before this round the same window was there (rear 8000 −10, rider −4…−10); Ø70 widened it by 0–5 dB. Cause:
  the exhaust's own k4 dips near 267 Hz (exhaust-only k8 > k4 at 8–9k) and the intake k4 arrives at the rear listener
  in antiphase with the exhaust k4. No 8000 rpm WOT inline-4 recording to say whether the dip is real.
- 250–500 Hz re 125–500 Hz is still −10 dB at idle and −6 at cruise (the silencer's lower chamber band).
- R6 cruise 4471 non-firing / firing −6.2 vs recording −12.1 dB.
- The ZX-6R idle proxy forces a 1144 rpm idle target, below the model's stable idle (≈ 1200): it hunts 500–1800 rpm there
  before and after this round and can stall within 25 s (now reported as STALL by calibrate-multi instead of crashing).
- ZX-6R Lextek idle non-firing / firing is seed-dependent: −12.6 / −9.6 / −6.9 dB (recording −3.1); with the old ISC
  −4.7 / −6.4 / −9.9.
- Two Brothers / GPR killer-out deltas 1–4 dB under the research expectation.

## 16. Independent review of this round: FZ6 cruise tone (§15), two-stroke fixes, Vitpilen 401 (sound-review r3, 2026-12-17)

Before = commit 0cd64de; after = the working tree. Scripts, logs and WAVs are in `build/sound-review/r3/`; the listening
guide is `LISTEN.md` there. Band tilts are model − recording.

### 16.1 Regression and isolation (measured, not taken from the reports)

- **App singles.** All 72 `audio-samples/physical` WAVs re-render byte-identical. The float SHA-1 of all 312 high-quality
  renders (5 singles × every exhaust × idle / rev / decel / start) is identical. audio-test passes and its 20 app WAVs
  are byte-identical.
- **Unassigned lab bikes.** F 900 XR, SX 125 and SM 610 are float-identical: 108 of 108 high-quality renders and 216 of
  216 low / very-low renders, every exhaust.
- **No builder trampled another.** Three trees were built, each 0cd64de plus one builder's hunks only:
  - FZ6 tree: its FZ6 output (44 high + 88 low / very-low renders) is identical to the working tree, and its F 900 /
    SX 125 / SM 610 are identical to 0cd64de.
  - Two-stroke tree: all 88 Tomos renders are identical to the working tree.
  - Vitpilen tree: all 80 Vitpilen renders are identical to the working tree.
- **Production worklet.** The blob worklet path is sample-identical to the dev path for all 14 engines.
- **Builds and tests.**
  - `node --check` is clean and vite build passes.
  - engine-lab-test passes all Node groups (MC, T2, VP).
  - Its only failures were 3 CPU lines measured at machine load 8–12 (other jobs were running).
  - Interleaved A/B in the same browser under that load, min of 3, now vs 0cd64de:
    - FZ6 stock 14 000: 22.9 vs 21.0 %; 12 000: 21.6 vs 22.3 %.
    - LeoVince 12 000: 23.5 vs 22.9 %. Two Brothers 12 000: 23.6 vs 22.8 %. Very-low tier: 19.4 vs 19.0 %.
    - Unchanged controls: F 900 17.2 vs 17.1 %, XR650L 10.2 vs 9.8 %.
    - Other bikes: D7 Homoet 6P 18.8 vs 19.9 %. Vitpilen 13.0–13.5 %.
  - A rerun of the browser group at load ≈ 8 passed:
    - FZ6 19.7 %, LeoVince 21.9 % (3.1 % margin), very-low tier 17.3 %.
    - F 900 15.1 %, D7 Homoet 6P 15.8 %, A35 chamber 15.8 %, A35 kit 14.8 %.
  - No CPU regression beyond noise.
- **Stress.** Cold start without a warm event, then idle, blip, limiter hold, snap shut, and a WOT sweep up and back
  down. This was run for every FZ6, Tomos and Vitpilen exhaust: no NaN, idle click score ≤ 2.6. The only peaks above 4
  (model units, before the export limiter) are the virtual Vitpilen straight pipes (8.4–8.6), which are exempt by
  design. FZ6: 66 blip-to-idle runs, 0 stalls, return to idle in 1.64–1.77 s (0cd64de 1.64–1.76 s in the same test).
- **Engine Lab UI.** All 14 engines load. The screenshot mode and a live worklet run (start, WOT) both work, with no
  page errors and no NaN (`r3/ui/*.png`).

### 16.2 FZ6 (§15)

- The §15 tables reproduce exactly with `engine-lab.calibrate-fz6.mjs` on both trees.
- **Rider listener** (a robustness check; the recordings' mic is unknown), mean |model − recording| over 0.5–8 kHz:
  - idle 9.3 → 4.0 dB;
  - road-load cruise 3.7 → 3.0 dB.
  The improvement holds at both listeners.
- **What got worse:**
  - The Bandit 1250 contrast idle: 3.3 → 8.3 dB.
  - The 8000 rpm WOT k4 deficit: −9 → −11 dB.

### 16.3 Two-stroke fixes

The changes are in code comments only (`twostroke.js`, `networks-2t.js`, `bikes.js`). No design document section was
written.

**Shock step (fixed).** Slow WOT ramps, largest 0.1 s level step:

| Pipe | Before: broadband / above 2.5 kHz | After: broadband / above 2.5 kHz |
|---|---|---|
| A35 stock | 1.9 / 3.4 dB at 5570 rpm | 0.6 / 0.9 dB |
| APN 6 stock | 1.1 / 2.4 dB | 0.4 / 0.5 dB |

**Tone vs recordings** (tilt re 60–200 Hz, bands 0.2–0.5 / 0.5–1 / 1–2 / 2–4 / 4–8 kHz, mean |model − recording|):

| Case | Before | After |
|---|---|---|
| A35 stock 5300, side listener (bands: −3.0 −11.8 −2.6 −3.0 0.0 → −2.7 −2.7 −1.7 −2.0 −3.7) | 4.1 | 2.6 |
| A35 stock 5300, rear listener | 5.4 | 4.6 |
| APN 6 3700 vs Simson, rear | 3.5 | 3.6 |
| APN 6 3700 vs Simson, side | 3.8 | 4.4 |
| D7 10 300, rear | 3.9 | 3.0 |
| D7 10 300, side | 2.3 | 2.7 |

- APN 6 4–8 kHz went from −5.8 to −7.6. Its centroid went from 568 to 522 Hz; the recording is 878 Hz.
- Every two-stroke lost 2–4 dB at 4–8 kHz: the crankcase bank moved down in frequency.

**Silenced chambers, dB(A) re the stock can at WOT, rear listener (before → after):**

| Engine and rpm | Pipe | Before | After |
|---|---|---|---|
| A35, 6500 | generated chamber | +1.5 | +9.3 |
| A35, 6500 | Tecno Bullet | −0.2 | +5.7 |
| A35, 6500 | Homoet P4 | +1.7 | +6.9 |
| A35, 6500 | LeoVince SiTo | −0.4 | +2.2 |
| APN 6, 6000 | generated chamber | +3.7 | +10.6 |
| APN 6, 6000 | Homoet 4P | +3.3 | +7.3 |
| APN 6, 6000 | 15 SLC | −0.8 | +1.2 |

- Brightness against the only silenced race-pipe recording got worse. That recording is fs-127592, a Derbi with a
  Metrakit; the comparison case is the A35 with Parmakit 70, PHBG 17.5 and Homoet P4 at 11 000, rear listener:

  | Band | Before | After |
  |---|---|---|
  | 1–2 kHz | +19.3 | +22.5 |
  | 2–4 kHz | +18.3 | +23.3 |
  | 4–8 kHz | +12.7 | +22.8 |

- At the side listener the result is mixed: 1–2 kHz improved by 2.2 dB, while 2–4 kHz got 2.2 dB worse and 4–8 kHz
  4.1 dB worse.

**"Chambers come on at their label" is only true of the ratio to the stock can.** WOT torque of the A35 generated
chamber:

| Pipe | Torque @ 5500 | Torque @ 6500 |
|---|---|---|
| Before: 883 mm chamber | 3.86 Nm (the peak) | – |
| After: 667 mm chamber | 3.21 Nm (still the peak) | 3.10 Nm |
| Stock can | 2.86 Nm | 2.35 Nm |

- The ratio to the stock can peaks at 6500 because the stock curve falls there, but the absolute torque and trapped
  charge still peak at 5500. The on-pipe hump is 17 % smaller.
- The weak-shock loss is not the cause: with κ = 0 the chamber gives 3.24 Nm at 5500.
- The Tecno Bullet (840 mm) also peaks at 5500 (3.63 Nm). Something other than the chamber length sets 5500.
- engine-lab-test T2 was rewritten to test the ratio.

**Rev-down** (free mode, from 6150 rpm, throttle shut, time to 2680 rpm):

| Engine | Before | After |
|---|---|---|
| A35 | 4.65 s | 2.66 s |
| APN 6 | 5.56 s | 3.59 s |
| D7 (J not changed) | 4.0 s | 4.2 s |

- The real-moped target is ≈ 0.75–2 s.
- After a 1.5 s WOT blip: 0 stalls in 6 seeds × every exhaust; the lowest dip was 1655 rpm (A35 idle 1900).

### 16.4 Vitpilen 401

- **Levels.** The VP levels reproduce exactly in the full engine-lab-test run.
- **Idle tone** (rear / side listener, mean tilt residual vs the DR-Z400S close idle):

  | Engine | Rear | Side |
  |---|---|---|
  | Gen 1 | −8.7 | −6.9 |
  | Gen 2 | −14.2 | −13.3 |
  | DR650SE (house single) | −10.8 | −8.3 |
  | XR650R (house single) | −7.5 | −5.3 |
  | SM 610 (house single) | −13.5 | −11.0 |
  | SX 125 (house single) | −11.8 | −9.7 |

  - Gen 1 sits inside the band of the house singles; Gen 2 is at its dark end.
  - The report's "15–20 dB darker" is at the 'exhaust' listener.
- **Steady idle.** Gen 1 is at 1679 rpm and Gen 2 at 1640 rpm (OEM 1600 ±50), averaged 3–9 s after start.
- **Coverage.** `LAB_BIKES` in `engine-lab-render.mjs` does not list the Vitpilen, so the MC4 sweep does not cover it.
  The VP section covers it.

## 17. Two-stroke artifact fixes (artifact-fixes, 2026-12-18)

Model changes: `research/tomos/sounds/TWO-STROKE-DESIGN.md` §7.4, §7.5, §8.8, §10; results and open items:
`research/tomos/sounds/REALISM-OVERHAUL.md` §9. Work files: `build/sound-realism/artifact-fixes/`. Only the three Tomos
engines change; every 4T render is bit-identical (§17.5).

### 17.1 Values set here (all tagged in `twostroke.js` / `networks-2t.js` / `bikes.js` / `kits-2t.js`)

| Value | Set to | Why |
|---|---|---|
| ignition | `ign.limiter: 'none'` on A35, APN 6 (magneto) and D7 (battery CDI) | a contact-breaker magneto and the D7 battery ignition have nothing that cuts the spark at a set rpm (REALISM-OVERHAUL A1) |
| magneto float onset `T2_NFLOAT_MAG` | 11 500 rpm, span 1000 [EST, CAL] | §17.2 |
| battery coil dwell onset `T2_NDWELL_BAT` | 12 300 rpm, span 1000 [EST] | D7 free-rev 13.3–13.8k; without it 18.6–19.6k |
| kit `limiter` | `ign.floatRpm = max(11 500, limiter − 500)` | a race kit that revs higher is set up for it |
| slap contact τ₀ | 0.25 ms [CAL] (`cal.slapTauMs` per bike) | §17.3 |
| ring/port tick τ | 0.1 ms [CAL] (`cal.tickTauMs`) | §17.3 |
| reed impact τ | 0.3 ms [EST] | design value |
| pipe segment | ≤ 0.10 m (`SEG_MAX`) | N₀ ≈ 9 samples per segment (§8.8) |

### 17.2 Float onset sweep (APN 6 stock, slow WOT sweep, D1 sparks full mix / mechanical off)

| onset | peak rpm | sparks | note |
|---|---|---|---|
| 7300 | 8985 | 418 / 519 | held at ≈ 80 % random skips; every refire hot |
| 9000 | — | 550 / 648 | |
| 10 000 | — | 388 / 581 | |
| none (30 000) | 11 312 | 122 / 187 | sign-off on breathing + friction + misfire |

Base tree (hard cut at 7500): 39 / 349. WOT brake torque, stock APN 6: 1.0 Nm @ 9000, 0.5 @ 10 000, ≈ 0 @ 11 500
(`tqcurve.mjs`, unchanged by the fixes within 1 %). Onset 11 500 is a guard just above that cap. Neutral WOT hold
(`t9-v3.log`): APN 6 peak 10 970–11 480 on all 7 exhausts, A35 11 100–11 700 on all 11, D7 13 290–13 770; 0 cut
events; misfire at the top 0–17 %; APN 6 rolling road 48.9 km/h through 4 gears.

### 17.3 Contact-pulse width sweep (`tau-sweep*.log`; side listener, isolation renders)

| τ₀ slap / τ tick | APN 6 5300 WOT 2–4 kHz re 60–200 Hz | idle kurtosis > 2 kHz (APN 6 / A35) | idle clicks/s |
|---|---|---|---|
| delta (before) | −7.3 dB | 24.9 / 23.4 | 27 / 30 |
| 0.6 / 0.15 (design) | −17.5 | 3.9 / 3.6 | 0 |
| 0.3 / 0.15 | −15.9 | 6.2 | 0 |
| 0.25 / 0.1 (**set**) | −14.5 | 8.9 / 10.4 | 0–0.2 |
| 0.2 / 0.15 | −13.1 | 13.7 | 6.5 |

Final code (`iso/clicks-final.txt`): idle side APN 6 kurtosis 9.3, 0 clicks/s, HF crest 9.9 dB; A35 10.0, 0, 10.9 dB;
exhaust listener APN 6 13.6, 0, 10.5 dB; A35 10.7, 0.2, 10.8 dB. Tone at 5300 WOT, side listener, bands re 60–200 Hz
(0.2–0.5 / 0.5–1 / 1–2 / 2–4 / 4–8 / 8–16 kHz):

| case | before | after | recording fs-699628 (§13) |
|---|---|---|---|
| A35 stock | −2.3 / 2.7 / 1.4 / −5.5 / −10.0 / −23.0 | −2.3 / 4.1 / −1.9 / −9.6 / −19.7 / −39.9 | 0.2 / 5.4 / 3.0 / −3.8 / −6.1 / – |
| APN 6 stock | −3.4 / −0.7 / −6.4 / −7.3 / −13.2 / −26.3 | −3.3 / −0.7 / −7.7 / −14.5 / −22.4 / −39.8 | – |

The A35 moved away from the recording above 2 kHz (2–4 kHz −1.7 → −5.8 dB off, 4–8 kHz −3.9 → −13.6 dB off). The HF
that was there came from the one-sample clicks. This is the price of removing them, recorded as an open item (§17.4).

### 17.4 Open (not changed here)

1. **Shock strength vs refire fronts.** With the cut and the click masking gone, refires after a misfire form shocks in
   the header and dominate D1/D2 in transients (live D2 in ramps, blips and snap shut 436 → 1492; steady phases 99 → 10).
   Per-exhaust `shock` 0.5 / 0.25 brings the worst cases from 26–48 to 4–7 / 0–2 D2 hits (`nl-check.log`); listening pairs
   `artifact-fixes/examples/*_after-shock0.5.wav`. A change needs the shock-onset check of §16.3 and a tone check, so it
   belongs to a calibration round.
2. **HF at load** (§17.3): needs broadband combustion / flow sources (REALISM-OVERHAUL C2–C4), not click energy.
3. **APN 6 idle after a closed-throttle run-down** stalls in neutral from ≥ 3500 rpm (pre-existing, independent of the
   trim: REALISM-OVERHAUL §9.4). The 2T idle has no restoring torque below the set speed.
4. Chamber pipes on the pipe at 10–11.7k are 13–17 dB louder post-chain than at the old 7500/8500 cut; level vs a
   recording unknown.

### 17.5 Regression

- Fingerprints (float SHA-1, every exhaust × idle / rev / decel / start): 312 single-cylinder app renders and 232 Engine
  Lab renders (F 900 XR, SX 125, SM 610, FZ6, Vitpilen Gen 1 / Gen 2) identical to the pre-fix tree.
- `tools/engine-lab-test.mjs --only=T2,ART` (43 ok), `--only=B`, `tools/audio-test.mjs --no-wav`: all passed
  (REALISM-OVERHAUL §9.5). Browser CPU +1.5–3 % of the block budget on the Tomos, max 18.9 % (D7 homoet6p 13 500).

### 17.6 Outcome of the realism series (realism-review, 2026-12-18)

This was the final adversarial review of §17–§20. Full results are in §21, and the listening guide is
`build/sound-realism/LISTEN.md`. In short:

- The pops are gone. Long idle: 27.6 → 0 HF clicks/s. The D1 survey counts 1960 / 4669 / 2670 → 14 / 35 / 294.
- The 4T bikes are float-identical (984 renders).
- The §4.1 realism targets are only partly met (86 → 294 of 570 median rows).
- An idle-air defect in the cylinder kits was fixed. Two licence-attribution gaps were fixed.

## 18. Two-stroke realism core C1–C8 (realism-core, 2026-12-18)

The model changes are in `research/tomos/sounds/TWO-STROKE-DESIGN.md`:
- §7.6 (C1);
- §8.9 (C2–C4);
- §9.1 (C6);
- §10 (C5).

C7 (the environment) is in `research/sounds/SYNTH-DESIGN.md` §9.5. Results and open items are in
`research/tomos/sounds/REALISM-OVERHAUL.md` §10. Work files are in `build/sound-realism/core/`.

Only `twostroke.js` changed. Every 4T render is bit-identical (544 fingerprints).

### 18.1 Values set here (constants in `twostroke.js`, per-bike overrides in `cal`)

| Value | Set to | Why / source |
|---|---|---|
| C1 σ (WOT / light) and ρ | SC 0.15 / 0.35 / 0.3; N 0.05 / 0.12 / 0.3; TR 0.04 / 0.10 / 0.3; LAM 0.03 / 0.08 / 0.7; IGN 0.6° / 1.2° / 0 (CDI / battery × 0.4); TRB 0.08 / 0.20 / 0.2 | [EST, Blair ch. 3–4] COV(IMEP) 3.6 % at the T1 point; `cal.c1 = 0` off |
| Strouhal St, band-pass Q | 0.2, 0.7 | [LIT] Lighthill / Tam |
| turbulence C_p, L | 10⁻³ (√k = 0.1·u steady), L = 2·D_h ≥ 10 mm | [EST]; idle bursts with the instantaneous law (TWO-STROKE-DESIGN §8.9) |
| K_PJ port jet | 0.0075 (`cal.kPJ`) | [CAL] T1 / T2; 0.03 gave 164 D1 sparks / 10 s on the straight-pipe idle |
| K_SH shock-associated factor | 0.5 (`cal.kSH`) | [EST] |
| K_PD screen / orifice dipole | 0.08 (`cal.kPD`) | [CAL] T3 idle kurtosis (0.12 gave 26–34) and T1 HF |
| K_OJ outlet jet | 2.5·10⁻⁸ (`cal.kOJ`) | [CAL]; negligible at Tomos outlet speeds |
| screen hole d | 7 mm | [EST] |
| bearing train | λ₀ 2000/s·N/5000, pulse 0.15 ms, k_b 0.09, σ_ln 0.25 (`cal.brgGain`) | [EST, CAL T1 shimmer / HNR]; 400/s σ 0.5 gave idle ticks |
| gear TE | AM ±20 % (≈ 5 Hz LP), 1/rev runout 15 % | [EST] |
| fan broadband | 0.8·fanK·(N/5000)^2.75 on a band at 300 + 1500·N/5000 Hz; tone AM ±5 % | [EST] |
| carb pilot | AFR 12.2 at Δp_idle 15 kPa, ∝ √(Δp_idle/Δp) (`cal.pilotDp`) | [CAL] APN 6 depression probe |
| wall film | X 0.3, τ 0.3 s·√(ṁ_ref/ṁ_a), 0.1–3 s (`cal.filmX`, `cal.filmTau`) | [EST, Aquino SAE 810494] |
| environments | street R 0.95 / f_R 8 kHz / ER −10 dB / RT 0.3 s; garage 0.95 / 6 kHz / −8 / 0.6; field 0.6 / 500 Hz / none; anechoic | [EST] |
| air absorption | 0.0757 dB/m at 8 kHz | [LIT] ISO 9613-1, 20 °C / 60 % RH |

### 18.2 Results (seeds 11 / 23, `score.py`; details REALISM-OVERHAUL §10.2)

| Target | Before → after |
|---|---|
| T1 APN 6 5300 / 4th, static side | 3 / 25 → 17 / 25 (pass-by 15 / 25) |
| T1 A35 5300 (proxy) | 6 / 25 → 18 / 25 |
| T2 Simson 6950 / 3570 | 3 / 13 → 10 / 13; 8 / 13 → 8 / 13 |
| T3 idle at the exhaust, APN 6 / A35 | 3 / 5 → 5 / 5; 4–5 / 5 → 4 / 5 |
| T6 race-kit proxy, Δ 1–2 / 2–4 / 4–8 kHz | +17.9 / +21.2 / +17.3 → +10.6 / +10.1 / +5.9 dB |
| T11 exhaust swap | ranking among open pipes and CE ratio kept; the stock can +6 dB(A) (C3 orifices + bearings): not met |
| D1 sparks, full survey | 7434 → 1693 |
| CPU, browser | +1.3–3 % of the block budget, max 21.3 % (D7 13 500) |

### 18.3 Open

- **T11** vs T1: the stock-can loudness step, and where the riding recording's broadband really comes from (§10.3.1).
- **Static-listener 0.5–2 kHz** (ground notch) vs the Simson 1 m stand.
- **Rev-down rates** (APN 6 too slow, D7 too fast), the A35 governor at 5240 in 2nd, and road-load jitter (T10).
- **Light-load misfire share** in neutral (model 36–60 %).

## 19. Two-stroke realism fixes (realism-fix-1, 2026-12-18)

The model changes are in `research/tomos/sounds/TWO-STROKE-DESIGN.md` §7.3 (logistic misfire, mixing purity), §7.5
(points bounce), §7.6 (LF variability, compliant driveline), §9.1 (pilot law, slow closed-throttle burn, idle trim,
accessory drag) and §10 (diffuse bearing path, C4 on the turbulence state, partially coherent ground image). Results:
`research/tomos/sounds/REALISM-OVERHAUL.md` §11. Work files: `build/sound-realism/realism-fix-1/`. Only `twostroke.js`,
`bikes.js` (Tomos entries) and `kits-2t.js` changed; the 544 4T fingerprints are bit-identical.

### 19.1 Values set here

| Value | Set to | Why / source |
|---|---|---|
| misfire dilution law | logistic, `misfire.xr50` 0.80, `w` 0.11 (APN 6, A35) | [CAL] Simson fs-488695 half-order −11.5 / −18.9 dB at 3570 / 6950 neutral |
| unburned-charge purity | n_eff = 1 + (n − 1)·complete (`misMix`) | [D] homogeneous mixture after compression / expansion |
| pilot circuit | Δp₀ 1.5 kPa, Δp_ch 20 kPa (`T2_PILOT_DP0 / DPCH`) | [EST] the old law leaned the idle to AFR 17 at 600 rpm |
| slow closed-throttle burn | k_lam 2.5 (`cal.burnLam`), ψ = DR·n/1500 | [EST, CAL T8 rev-down] |
| idle trim settle | shut ≥ 3 s, ω̇ < 10.5 rad/s², 0.6–1.4× idle, ×0.35 in free mode | [D] it wound in during run-downs (stalls) |
| accessory drag | APN 6 `fan.drag6k` 0.09 + `cal.accDrag6k` 0.06 Nm at 6000 rpm, ∝ N² | [EST] radial blower 27–55 W + churning |
| idle-air gap | `cal.abyp` 1.7e-6 (APN 6, A35; was 1.2e-6) | [CAL] blip → idle, 0 / 100 stalls |
| D7 inertia / friction | J 0.0033, fmep0 0.3, fmepA 0.02 | [CAL] T4 rev-down 2107–2209 rpm/s (1490–2480) |
| points bounce | onset 7000, span 2000 (APN 6, A35 `ign.floatRpm / floatSpan`), Δθ_b 80° (`T2_FLOAT_RET`), p_skip 0.6·x⁴ | [EST, CAL T9] free rev APN 6 8.67–8.87k, A35 9.04–9.25k |
| bearing structure path | 8 diffuse resonators, η 0.35, energy per log band = block bank's; differenced input | [D] modal overlap at 0.02 modes/Hz |
| bearing rate | λ̄·(0.35 + 0.65·min(6, |Ḟ|/⟨|Ḟ|⟩)) | [EST] rattle at the load changes |
| driveline compliance | f_t 8 Hz, ζ 0.25; road wander 2.5 Hz, RMS 0.25 % (`T2_DL_*`) | [EST] T10 jitter |
| K_OJ outlet jet | 2.5e-8 → 6e-7, on the TKE state u_e (L = 2·D_out) | [EST, CAL] open-pipe HF ≈ the baffle orifices' (T11) |
| ground image coherence | σ_h 0.15 m (`T2_GND_SIGH`), 3 all-passes per ear 1.7–4.3 ms, g 0.5 | [EST, LIT Salomons partially coherent reflection] |

### 19.2 Open

- T1 low-frequency aperiodicity (shimmer 60–300 Hz, harmonic COV, phase wander, sub-firing share): the values that
  passed after the core came from the bearing train leaking through the block bank into 60–300 Hz. The riding T1
  recording's LF noise may be wind on the microphone; a stand recording would settle it.
- Coherence 100–500 Hz 0.84–0.87 (≤ 0.6): two ears 0.18 m apart in a fully diffuse field already give sinc²(kd) ≈ 0.75
  averaged over 100–500 Hz; ≤ 0.6 needs a wider microphone spacing than the model's head.
- A35 free-rev top still skips 27–39 % and its slowsweep / snapshut / rev D1 sparks are 207 / 81 / 40 (evaluate-1 183 /
  50 / 30). T3 idle period jitter 1.2–2.0 % on 2 of 3 seeds (4–12 %). D7 peak − idle 22.9–23.8 dB (19.6 ± 3).


## 20. Two-stroke realism fixes 2 (realism-fix-2, 2026-12-18)

The model changes are in `research/tomos/sounds/TWO-STROKE-DESIGN.md` §7.7 (hand on the grip, slide flutter), §7.8
(street facade images), §7.9 (a bearing impact law, tried and dropped), §8.7 (afterfire ignition kernel) and the
"realism-fix-2: listener fixes" paragraph of §10 (phase-aligned coherent ground image, finite-impedance grass ground,
two-pole air absorption, rear crankcase shade coded but off). Results: `research/tomos/sounds/REALISM-OVERHAUL.md` §12.
Work files: `build/sound-realism/realism-fix-2/`. Only `twostroke.js` and `bikes.js` (Tomos entries) changed in the model,
plus two test bounds in `tools/engine-lab-test.mjs`; the 544 4T fingerprints are bit-identical.

### 20.1 Values set here

| Value | Set to | Why / source |
|---|---|---|
| afterfire ignition kernel | τ_g 0.07 s, wall fraction 0.55 (`T2_IGK_TAU / WALL`); reset to 1 at each FIRED blow-down | [D] a header pocket is lit by the last fired cycle's gas; with the ignition off it cools toward the wall. Offline kill repro 57 sparks / 70 afterfires → 0 / 0 |
| hand on the grip | σ 1.5 % of travel, 0.5–5 Hz band, weight 4·t·(1 − t), off at the stops / with the ignition / with `cal.c1 = 0` (`T2_HAND_*`, stream 15) | [EST] wrist hold error 0.5–2° on a ≈ 90° grip; force-hold variability 1–3 % (Vaillancourt & Newell 2000) |
| slide flutter | AR(1) per revolution, σ 0.6 %, ρ 0.85, not at the stops, not on a CV carb (`T2_SLIDE_*`, stream 16) | [EST] ≈ 0.05 mm of an 8 mm slide lift |
| street facades | setbacks +5.0 / −5.5 m, R 0.85, setback σ 0.8 m over 3 m ridden, strength over 4 m (`T2_FAC`, `_FAC_SZ / LZ / LR`, stream 17) | [EST] a village street; image source per ear, per-sample delay / gain ramps; still when standing |
| coherent ground image | two one-poles at 1.554·f_c (−3 dB at f_c), read ahead by their group delay | [D] the single one-pole's 45° lag moved the side listener's first notch 950 → 560–710 Hz |
| grass ground ('field') | Delany–Bazley σ 200 kPa·s/m², spherical-wave Q via Faddeeva (Weideman N 24), 128-tap FIR per path (`T2_GND_SIGMA`, `T2_GF_*`) | [LIT] Embleton, Piercy & Daigle 1983 (grass 150–300 kPa·s/m²) |
| air absorption | two one-poles per ear, q = 10^(A₈/20) − 1 | [LIT] ISO 9613-1: 50 m gives ≈ 10 dB at 16 kHz (one pole gave 8, ISO ≈ 12) |
| rear crankcase shade | coded, `T2_REAR_SHADE` 0 (off) | [D] a 0.65 mix (Maekawa, wheel / mudguard screen) unmasked exhaust pulse-front sparks (D1 subset APN 6 / A35 / D7 23 / 43 / 505 → 35 / 67 / 567) |
| bearing train | unchanged: amplitude ∝ ω, level 1.0 | an impact law ∝ (F_gas·ω)^⅓ and a 0.7 level were tried; both raised the D1 sparks (impact law: D7 roll 3 → 16 in the same tree; level 0.7: subset APN 6 / A35 / D7 14 / 22 / 406 → 23 / 43 / 505) |
| A35 accessory drag | `cal.accDrag6k` 0.09 Nm at 6000 rpm (was 0) | [EST, CAL T9] stock free-rev 9.45–9.68k → 8.94–8.96k (7.5–9k) |

### 20.2 Open

- T1 low-frequency aperiodicity at the static side listener: harmonic COV 0.24 (0.3–0.7), phase wander 28.5° (≥ 45),
  shimmer 7.5 % (10–28), HNR 60–300 +9.4 dB (−2…+8). The pass-by render (T1pb) passes COV, wander, HNR 60–300 and
  coherence, and its residual 60–300 Hz spectrum (−4.5…−6.8 dB re the periodic part) matches the recording's
  (−5.1…−11.5), against −13…−20 for the static listener. The T1 recording's LF aperiodicity is pass-by geometry; a static
  stand recording of an APN 6 would settle the static targets.
- T1 0.5–2 kHz (tilt 0.5–1k −2.1, 1–2k +0.05 against +3.6…+9.6 / +1.7…+7.7): with the ground notch where the geometry
  puts it the deficit is the stock can's transmission loss in 0.5–2 kHz, not the listener.
- Coherence 100–500 Hz 0.84–0.87 (≤ 0.6): 0.18 m ears in a diffuse field give ≈ 0.75 already.
- HF envelope periodicity envR(T) 0.06 (recordings 0.20 / 0.23), ripple 2.1–2.4 dB (≤ 2), T2 3570 shimmer 28 % (≤ 25) and
  HNR 1–3 kHz −19.4 (−16.8…−8.8).
- T5 at 50 m: 2 / 8 (0.2–1 kHz now −7.7 / −5.7, still 6–10 dB over the recording; 8–16 kHz −7.9 against −29.9).
- T6 race kit 1–2 kHz +21.8 (+5.3 ± 8). T11 exhaust steps stay compressed (APN 6 nobaffle +3.5, chamber +2.7, straight
  +6.9; pre-core +7.7 / +10.3 / +18.1). T3 idle period jitter 2.0 / 1.25 % (4–12). D7 peak − idle 23.5–23.8 dB (19.6 ± 3).

## 21. Final adversarial review of the realism series (realism-review, 2026-12-18)

Scope: §17–§20 (artifact-fixes, realism-core, realism-fix-1, realism-fix-2). Nothing in the builder reports was taken on
trust: every number below was re-measured. Work files are in `build/sound-realism/realism-review/` (scripts/, logs/,
live/, fp/, sv/, stall/, model/{before,now,nowkit}, listen/, shots/).

- **"Before"** is the task-start tree `artifact-fixes/base`, the tree the user heard when he reported the pops.
- **Machine load:** load average 2.9–24 during the runs. Other workflows were running CAD, ride-sim and playtest.
  Each run logged its load (`*.load`).

### 21.1 Changes made in this review

| Change | Where | Why |
|---|---|---|
| Cylinder kits reset the idle screw: `cal.abyp × V_d'/V_d` | `src/audio/physical/kits-2t.js`; TWO-STROKE-DESIGN §9.1 "realism-review" | APN 6 + Airsal 74 died after the kick in 25 / 32 cold and 26 / 32 warm runs (pre-realism tree 11 / 17 of 32). The overbore 42 / Airsal 65 / Alukit 70 / Parmakit 70 died 1–2 / 32 times. One Engine Lab kit capture stalled live. After: 0 / 320 offline (`stall/kitstall-fix.txt`), 0 stalls in 15 live kit captures. The T6 race-kit score moved by ≤ 0.4 dB (8 / 25 before and after). Stock engines do not change. |
| fs-787922 (klankbeeld) conditions + credit line | `RECORDINGS.json`, `_scripts/build_recordings.py`, `public/sound-refs/refs.json`, `tools/sound-compare-refs.py`, RECORDINGS.md §1 | The Freesound page (checked 2026-12-18) asks for credit to klankbeeld + freesound.org, no stock use and no re-upload of the raw file, the same as dibko's fs-699628. `conditions` was null. |
| Licence names link to the CC deeds | `tools/sound-compare.js` | CC BY asks for a link to the licence. |
| Sound Compare test asserts the klankbeeld credit and the on-page attribution | `tools/sound-compare-test.mjs` | Guards both fixes. |

The licences of all 7 shipped recordings were re-checked at the source pages: 4 CC BY 4.0 Freesound, 3 CC BY 4.0
Wikimedia Commons (WWS / Technical Museum of Slovenia), 1 CC0 (fs-140384). Shipped excerpts: 8 cards, 9.5–15 s, about
1 MB, no metadata tags. No other audio is in the production build.

### 21.2 Proven

- **Byte identity (float SHA-1 vs the task-start tree):**
  - 312 single-cylinder + 232 Engine Lab renders (every exhaust × idle / rev / decel / start, high quality);
  - 272 sweep / roll renders of all 11 four-stroke bikes;
  - 168 low / verylow renders of the F 900 XR and FZ6.

  That is 984 / 984 identical with 0 NaN. The `model.js` / `multicyl.js` A2 box-read change never triggers on a
  four-stroke, so no exception list is needed.
- **Determinism:**
  - the 43 scoring jobs reproduce `realism-fix-2/data/score_fin2.json` (808 / 808 rows identical);
  - the full offline survey (286 renders) reproduces `fin2` exactly: D1 sparks APN 6 14 (5 unattributed), A35 35 (9),
    D7 294 (6); D3 steps 0; read jumps > 1 sample 0.
- **Live AudioWorklet captures (Engine Lab page, real-time):** 64 captures, 1683 s in all. They cover every Tomos exhaust
  (7 + 11 + 4), bike switching, 28 kit captures, 13 before and 15 after the kit fix (APN 6S, overbore 42, Airsal 74, A35 25 / 40 km/h, Airsal 65,
  Alukit 70, Parmakit 70), and all 11 four-stroke bikes on the full program. Results: clip 0, NaN 0, digital silences 0.
- **Live sparks on the Tomos (post-chain):**
  - APN 6: 0 in all 7 exhausts;
  - A35: 5 (chamber-open blips, no-baffle and straight ramp);
  - D7: 10 (chamber, Homoet 6P-open).

  Every one fell inside 0.55 s of an afterfire or misfire event (`scripts/attrib.mjs`, engine stats posted at 2 Hz), so
  the attribution is loose. Shape: one 5 ms window at 4–7× its neighbours, about 5 kHz ringing over 0.3 ms
  (`scripts/spk.py`). That is an isolated shock-fronted blow-down, not a one-sample click. Rate: 0.02 / s on the A35,
  against 0.07 / s phase-free sparks in the old-Tomos recording.
- **Kill switch:** the kill-switch pops of evaluate-2 are gone. All live kill phases had 0 sparks.
- **Four-stroke live sparks:**
  - 49 of 129 four-stroke sparks are not attributed. 48 of them are the SM 610's closed-throttle crackle trains (every
    second cycle during the rev-down from 8400).
  - That output is float-identical to the task start. It is the bike's designed overrun crackle, not a regression, and it
    was left alone (byte-identity rule).
  - A listener may still find it "gamey".
- **Tests:**
  - `engine-lab-test --only=T2,ART,RC`: 53 ok, 0 fail. The live WOT-hold spark that failed once in evaluate-2 was 0
    this time; it is intermittent.
  - `--only=B`: 47 ok.
  - `audio-test --no-wav`: all passed.
  - `sound-compare-test`: all ok, including the new attribution checks.
  - `vite build`: OK (`realism-review/vite-dist`).
- **CPU A/B:** offline AudioWorklet render time / audio time, one Chrome session, now vs the task-start tree interleaved,
  minimum of 6 runs, load 2.9–3.4:

  | Case | now (%) | start (%) |
  |---|---|---|
  | D7 Homoet 6P 13 500 | 22.1 | 16.5 |
  | D7 chamber 12 000 | 22.0 | 15.7 |
  | A35 chamber 7000 | 20.9 | 13.8 |
  | APN 6 chamber 8500 | 20.8 | 14.0 |
  | FZ6 control | 19.4 | 19.3 |

  - The worst single run was 24.7 %.
  - A 5-rep run at load 4.3–4.8 (`logs/cpuab.log`) gave APN 6 stock 15.9 vs 10.0, A35 stock 16.8 vs 10.9, and a D7
    Homoet 6P worst run of 25.3 %.
  - The cap is met, but the D7 has under 3 % headroom on a loaded machine. The realism series costs +5–8 % of the block
    budget on every Tomos.
- **Engine checks:** stalls 0 / 120 (`realism-fix-1` stallq set); kit stalls 0 / 320 after the fix.
- **Sound Compare page:** boots with 8 cards. The A/B player and the live worklet (18.9 % mean at load 4.9) record 0 NaN,
  0 clipping and 0 steps. Blind trial and export work. Screenshot: `realism-review/shots/compare-open.png`.

### 21.3 Targets against the recordings (§4.1 / §4.3; medians of seeds 11 / 23 / 37; `logs/med_now.txt`)

- **Overall:** before → now, 86 → 294 of 570 median rows pass.
- **T1 APN 6 side, 5300 rpm, against the old Tomos: 15 / 25.**

  | Metric | before | now | target | real |
  |---|---|---|---|---|
  | harmonic COV | 0.02 | 0.24 | 0.3–0.7 | 0.50–0.61 |
  | phase wander | 1.4° | 28.5° | ≥ 45° | 79–109° |
  | shimmer 60–300 Hz | 0.2 % | 7.5 % | 10–28 % | — |
  | HNR 60–300 Hz | +36 dB | +9.4 dB | −2…+8 dB | — |
  | sub-firing share | −57 dB | −34.5 dB | −32…−20 dB | — |
  | tilt 0.5–1 kHz | — | −2.1 dB | +3.6…+9.6 dB | — |
  | tilt 1–2 kHz | — | +0.05 dB | +1.7…+7.7 dB | — |

  The same static render with the `anechoic` / `field` environment gives COV 0.20 / 0.15 and wander 16° / 12°. So
  about half of the remaining irregularity at the side listener comes from the street facades (§7.8), not from the
  engine. The pass-by render (T1pb) passes COV / wander / HNR.
- **Independent HF statistics** (`logs/np.txt`, the evaluate-2 method):

  | Render | HF kurtosis | HF crest | Comment |
  |---|---|---|---|
  | APN 6 static side, now | 3.4 | 5.6 dB | |
  | old-Tomos recording | 7.5 | 12.2 dB | |
  | Simson 6950 stand, now | 3.4 | 7.0 dB | real 3.4 / 6.9: a match |
  | APN 6 30 s idle, before | 22 | 18.3 dB | 27.6 clicks/s |
  | APN 6 30 s idle, now | 5.1 | 9.0 dB | 0 clicks/s |

  Comment on the static render: the hiss is still steady Gaussian noise. It does not breathe with each firing.
- **Other targets:**
  - T2 (Simson stand): 6950 rpm 10 / 13, 3570 rpm 7 / 13.
  - T3 idle: 3 / 5 on each bike (period jitter 2.0 / 1.25 %, target 4–12 %).
  - T5 (A35 at 50 m): 2 / 8. It is 6–10 dB too bright in 0.2–1 kHz.
  - T6 race kit: 8 / 25 (+22 dB at 1–2 kHz against the Derbi proxy).
- **T11, exhaust swaps** (dB(A) re stock, follow 6250 WOT, rear):

  | Pipe | dB(A) re stock |
  |---|---|
  | APN 6 no baffle | +3.5 |
  | APN 6 15 SLC | −2.0 |
  | APN 6 chamber | +2.7 |
  | APN 6 straight | +6.9 |
  | A35 no baffle | +0.7 |
  | A35 SiTo | −2.5 |
  | A35 straight | +6.4 |

  The order is physical. The steps are too small: a real straight pipe is 15–20 dB over the stock can. With the
  mechanical bank off (`scripts/t11mech.mjs`), the stock APN 6 drops 3.4 dB, and the straight pipe is still only
  +9.4 dB over stock. Both causes add up:
  - the mechanical and intake noise is too loud relative to a silenced exhaust (2.6–3.2 dB of the stock level);
  - the stock can attenuates too little.

### 21.4 Still synthetic, and what would fix it

1. **Static listener.** The firing-to-firing variation and the HF "puff" texture are too weak at a static listener. The
   APN 6 / A35 on the stand or at the side still sounds like a clean machine. The model needs physical slow variation,
   and HF noise whose envelope follows each blow-down instead of a steady band. This must not come from listener
   geometry.
2. **Silencer and mechanical noise.** The stock silencer's transmission loss is too low, and the mechanical / intake
   noise is too high, so the exhaust swaps are compressed.
3. **Body.** The 0.5–2 kHz body at the side listener is 4–8 dB short of the old-Tomos recording.
4. **Distance and race kit.** T5 at 50 m is too bright, and so is T6, the race kit.
5. **APN 6S idle.** The APN 6S cylinder idles at 790–1300 rpm against the 1700 target. It stalled once live, on a cold
   first kick.

Every Tomos target is a proxy: an old Tomos of unknown model in a pass-by, a Simson, a Gilera, a Derbi, or the WWS
racers. The best next step is **one phone recording of a real APN 6**:

- 30 s warm idle at 1 m from the outlet;
- three blips;
- a steady ~5000 rpm on the stand;
- a ride-by at 30–40 km/h at 3–5 m.

Record WAV, with noise suppression off. That would turn T1–T3 from proxies into real targets.


## 22. Four-stroke realism core (realism-core-4t, 2026-12-18)

Scope: the shared four-stroke layer in `model.js` (PhysicalEngine: XR650R, XR650L, NX650, XT600, DR650SE) and `multicyl.js` (MultiEngine: F 900 XR, FZ6, SX125, SM 610, Vitpilen 401 G1/G2). The design is in SYNTH-DESIGN.md §23 and MULTI-CYLINDER-DESIGN.md §15.

Work files: `build/sound-allbikes/realism-core-4t/` (scripts/, eval_*.json, compare_final.md, artifacts_std.txt, cpu_ab.*, node_cpu_ab.*, sweeps sw*/, it*/).
- **Before set:** `build/sound-allbikes/before/` (std + the matched YouTube points), rendered from the task-start tree. A copy of that tree is in `realism-core-4t/src-before/`.
- **After set:** `build/sound-allbikes/after-core/` (std 55 files + yt 30 points), the numbers the calibration agents start from.

**Method.** Metrics are scored against the real-vs-real spread per bike × kind (`research/sounds/yt/analysis/psy-gap.json` 'spread', min..max of the real recordings). A metric counts as matching when the model value is inside that spread.
- The AI listener was not used. This is a builder task; the listener is reserved for the evaluation agents.
- Machine load during the runs was 12–35 on 16 threads (ride-sim / ride-human / Tomos survey / DR650SE CAD jobs from other workflows). Every timing below states its load.

### 22.1 API: `cal.rc` (per engine, defaults `RC_DEFAULTS` in model.js)

Each field is documented in the code with its tag ([LIT] / [EST] / [CAL]). The full table is in SYNTH-DESIGN §23.8.

| problem | fields (default) |
|---|---|
| (1) per-cycle combustion | kerSig 0.06, kerLoad 0.8, kerDil 0.15, burnSig 0.55, burnCorr 0.6, cycRho 0.15, lamSig 0.025, lamSigEfi 0.012, lamRho 0.3, ignSig 0.3 °; valve-curtain jet vjSt 0.2, vjQ 0.6, vjK 1; driveline dlHz 7, dlZeta 0.3, dlJg 0.35 |
| (2) structure | coverT 3.0, headT 6.5, finT 2.2 mm, finL 0, etaCover 0.05, etaHead 0.025, etaFin 0.02, basketR 0, etaClutch 0.04, headE 1, clutchE 1 |
| (3)+(4) contacts | seatTau 0.15 ms, lashTau 0.22 ms, slapTau 0.6 ms, mechSig 0.2, slapDeg 2 °, slap2 0.15, bounce 0.25, chainMod 0.8, chainSig 0.35, gearRattle 0.5, rattleTau 0.3 ms |
| (5) tail-pipe jet | jetSt 0.2, jetQ 0.5, jetMem 8 ms, jetAtk 0.6 ms, jetOrd 2, jetK 0.4 |
| (6) idle | idleRpm 0 (= specs), idleTrim 0.12 /s; `cal.isc.kignD` (default 0.05·kign, unchanged behaviour) |
| (7)+(8) cut / afterfire | portRho 1, portTau 2 s, limCut '' (ign for carb, fuel for EFI), oxMs 50 ms, popConc 0.05, popMs 2 ms, popSig 0.5 |

Per-bike values in bikes.js:
- DR650SE `rc: { idleRpm: 1300 }`.
- F 900 XR `rc: { kerSig: 0.09, kerDil: 0.8 }`.
- SX125 `rc: { kerSig: 0.09, kerDil: 0.6 }`.
- `abyp` re-fitted on every carb / non-ISC engine (bisection over 2 seeds with the trim off, `scripts/abypfit.mjs`):

| bike | abyp | idle |
|---|---|---|
| XR650R | 6.25e-6 | 1400 |
| XR650L | 5.75e-6 | |
| NX650 | 5.9e-6 | |
| XT600 | 5.38e-6 | |
| DR650SE | 5.64e-6 | 1300 |
| SX125 | 2.02e-6 | 1900 |
| SM 610 | 6.14e-6 | 1600 |
| Vitpilen G1 | 3.55e-6 | 1680 |
| Vitpilen G2 | 3.38e-6 | 1600 |

The two-stroke entries were not touched.

### 22.2 Score against the real spread (30 YouTube points, 9 metrics)

`compare_final.md`: **inside the real spread, before 84 / 189 → after 97 / 189.** There are 21 fixes and 8 regressions. Per metric, points closer / farther to the real value: eJit 24 / 6, jitDet 15 / 15, crest 14 / 12, Rdw 15 / 15, TNR 6 / 1, Ndyn 18 / 11 (S 12 / 18 and z50 8 / 21 are the price of the band-limited contacts and the weaker jet; see the table).

Fixes (outside → inside):
- XR650R 09 crest and wobble.
- XR650L 11 / 12 eJit; XR650L 13 TNR 13.6 → 0.
- NX650 14 eJit, crest and z50.
- XT600 17 Ndyn; XT600 18 TNR 9.4 → 0.
- DR650SE 20 / 21 jitDet (2.29 / 2.38 → 3.81 / 3.37, spread 2.73–5.33) and z50.
- FZ6 23 / 24 jitDet (18 → 12.3 / 11.9, spread 10.1–13.5).
- F 900 XR 26 eJit and wobble; F 900 XR 27 z50.
- SX125 29 eJit; SX125 30 jitDet.

Regressions (inside → outside), each checked:

| point | metric | before → after (spread) | why accepted |
|---|---|---|---|
| XR650R 09 | Ndyn | 1.077 → 1.057 (1.068–1.144) | marginal (0.011 below; Ndyn moved toward the real value on 18 of 30 points) |
| NX650 14 | Ndyn | 1.079 → 1.059 (1.072–1.256) | marginal. The same point gained eJit, crest and z50. |
| XT600 19 (fast idle) | eJit | 11.6 → 4.7 (9.3–12.0) | The old value came from irregular single-sample events, not from combustion: hfLock was 0.45 (real 0.90) and is now 0.87, and Rdw is closer. Raising kerSig for the XT600 alone brought eJit back only with jitDet / wobble far outside. |
| XT600 19 | z50 | 7.28 → 5.33 (5.78–9.16) | Loudness median lower, because the jet (problem 5) is no longer the loudest broadband source. Same cause as the cruise b24 / b48 fixes. |
| DR650SE 20 | wobble | 2.26 → 2.63 (1.40–2.59) | Seed noise: 1.7–3.2 over seeds at the same parameters (2.88 in the first after-core render). The other DR idle (21) is inside. |
| SX125 29 | wobble | 1.32 → 1.67 (0.83–1.54) | The cost of eJit 3.3 → 7.3 and jitDet 1.88 (inside); the real recording 30 itself has wobble 1.70. |
| SX125 29 | S | 1.278 → 1.215 (1.236–1.518) | Sharpness: the contact pulses are now band-limited (problems 3 / 4), so the 6–10 kHz edges are gone. |
| SX125 30 | z50 | 7.68 → 6.65 (7.06–8.92) | Same as XT600 19 z50 |

### 22.3 Evidence per problem

**(1) Per-cycle combustion.** The scatter acts on the burn rate, the ignition delay and λ. It reaches the exhaust through the EVO pressure (`scripts/probe.mjs --trace`).
- Idle eJit rose on 16 of 17 idle points (XT600 19 is the exception; e.g. DR 3.5 → 4.6, SX125 3.3 → 7.3, F 900 XR 8.9 → 10.6). It stays below the real value on most points (real 7–33), which is what remains for the calibration agents.
- jitDet moved into the spread on DR650SE, FZ6 and SX125 30.
- Aperiodic flow noise: the valve-curtain jet is an independent band-limited stream per port (SVF at St·U/D_h). It is modulated by each blowdown's own valve velocity.

**(2) Geometry-derived modes.** Wide fixed lines (`wideLines`) in the free idles went from 5–10 to 0 on every bike (DR 9 / 6 → 0, FZ6 10 → 0). Remaining lines: XT600 19 has 1 and F 900 XR cruise has 3 (both before 8 / 5).

**(3)+(4) Per-firing mechanics.** Every contact is a half-sine of the original area (no single-sample kicks). The first values seatTau 0.08 / lashTau 0.12 ms raised the DR idle HF kurtosis to 27 (7.5 clicks/s). Final 0.15 / 0.22 ms: DR idle kurtosis 9.7 / 0.8 clicks/s in the probe, 14.7 / 2.2 in the std 'rear' render (before 9.6 / 3.0).
- XT600 19 hfLock 0.45 → 0.87 (real 0.90): the HF is now phase-locked to the firing like the recording.
- Valve bounce, a second slap and cam-chain tension modulation all vary per event.

**(5) Tail-pipe jet.** Before, the DR cruise had its 2–4 / 4–8 kHz bands above 0.2–2 kHz. After, every cruise point has its HF bands lower:

| point | b24 / b48 re 0.2–2 kHz, before → after | real |
|---|---|---|
| DR 22 | −23.8 / −17.4 → −29.1 / −31.1 | −43.5 / −54.5 |
| XR650R 10 | −18.1 / −10.7 → −23.5 / −20.4 | −32.7 / −38.8 |
| XT600 17 | −11.3 / −6.2 → −15.8 / −13.8 | −6.3 / −22.5 |
| SM 610 33 | −17.7 / −33.4 → −20.9 / −40.8 | −21.6 / −31.0 |

Roughness Rdw on cruise:

| point | before → after | real |
|---|---|---|
| DR 22 | 2.08 → 0.94 | 0.88 |
| XT600 17 | 1.77 → 1.10 | 0.92 |
| XR650R 10 | 2.94 → 1.57 | 0.36 |
| SM 610 33 | 2.05 → 0.99 | 0.25 |
| Vitpilen G1 36 | 1.70 → 1.11 | |
| Vitpilen G2 37 | 1.62 → 1.22 | |

Tonal-to-noise TNR: XR650L 13 13.6 → 0, XT600 18 9.4 → 0, NX650 16 23.2 → 0, Vitpilen G1 36 11.2 → 0 (all real 0). FZ6 WOT 25 and SX125 cruise 31 stay tonal (≈ 30, real 0): their pipe resonances, not the jet.

**(6) Idle.**
- DR650SE idle 1513 → 1298–1301 rpm (OEM 1300 ±100; recordings 1303 / 1307).
- XR650L / NX650 1298–1299, XR650R 1391–1457, SX125 1896–1900, SM 610 1648, Vitpilen G1 1668.
- Idle wander, σ of 0.25 s rpm means (`scripts/idletrace.mjs`), before → after: FZ6 5.33 → 3.72 %, F 900 XR 3.31 → 2.81 %, NX650 2.12 → 1.89 %.
- The idle-trim governor (1.5/s) hunted with ≈ 1.3 s swells. Now it is a slow screw (0.12/s) and the wander comes from the combustion draws.

**(7) Cut cycles.**
- A held spark cut (`scripts/cutlevel.mjs`, exhaust level of the cut cycles vs the fired ones) changed from +2.4 dB (cut louder than fired) to −2.0 dB at the XR650R, −2.3 at the XT600, and +1.5…2.4 → +0.3 at the DR650SE.
- Per-cycle (`cutcyc.mjs`, every 4th cycle cut): −1.3…−2.9 dB.
- EFI engines cut the fuel, so their cut cycles only pump.
- Post-oxidation removes afterfire that is not physically warranted:
  - DR 22 cruise pops per 5 s 25 → 3, F 900 XR 28 25 → 1;
  - std decel afterfires NX650 16 → 1, XR650L 19 → 2;
  - overrun keeps 5–9 irregular pops per run.

**(8) Overrun crackle.** Pops are a Wiebe pocket burn over a log-normal duration, so every pop is band-limited. The edge sharpness max|Δx| / rms of the pops fell: SM 610 1.1 → 0.3, NX650 2.1 → 0.6, XR650L 1.7 → 0.7. Their intervals are irregular (CV 0.3–1.0), as in the recordings.
- The SM 610 gave no pops in the `overrun.mjs` test, before or after: its carb overrun stays below popConc. Pops are a calibration item there (popConc / fuel cut-off), not a model gap.

### 22.4 Per-bike `cal.rc` choices

Sweeps sw4–sw7 (`build/.../realism-core-4t/sw*/`). For the F 900 XR, `{ kerSig 0.09, kerDil 0.8 }` moved 26 / 27 eJit, wobble, crest and z50 inside with no regression. For the SX125, `{ kerSig 0.09, kerDil 0.6 }` fixes eJit 29 and jitDet 30, at the cost of wobble 29 (see 22.2). The jet level (jetK 0.7–1.0) does not change the SX125 idle metrics (its idle jet is negligible). Higher kerSig on the singles pushed wobble out of the spread.

### 22.5 Artifacts (offline, tools/artifact-detect.mjs D2 / D3 / D9 on the std set, `artifacts_std.txt`)

- Totals over 55 renders: phase-free sparks 35 → 17, steps 0 → 0, HF clicks 4068 → 1184.
- NaN 0, clipped 0, limiter gain reduction 0. Levels −1.4…+1.0 dB vs before.
- Largest gains: sweeps (NX650 41.6 → 8.8 clicks/s, SM 610 49.7 → 5.4, Vitpilen G2 40.6 → 0.4) and decels (SM 610 26.6 → 4.8, NX650 20.0 → 6.0).
- Higher than before:
  - XR650R rev 1.2 → 10.9 and decel 0.9 → 9.8 clicks/s; F 900 XR decel 0 → 7.4 and rev 0 → 3.2; DR rev 4.6 → 6.6.
  - `clickdiag.mjs` puts these clicks on the limiter re-fires after the now quieter cut cycles, and on each WOT firing at 3000–3600 rpm. That is the crisp per-firing detail the real recordings have (real hfLock 0.6–0.9), not discontinuities. D3 steps stay 0.
  - SM 610 rev sparks 5 → 9: all at the 8500 rpm limiter (fired cycle 15–18 dB over its cut neighbours).
- Start scenarios have high kurtosis (57–103), before 28–121: the cranking catch is a single event by nature.

### 22.6 FZ6 idle (pre-existing, not fixed)

With the ISC off and every random draw off, the FZ6 idle still swings ±11 % with a 2 s period (x_r 0.73–0.78, VE 0.10 at closed throttle). This is an open-loop limit cycle of the residual-gas feedback. P / I / D / spark-gain grids gave 3.7–7.7 % at best (real 1.0–1.35 %). It is a gas-exchange calibration item for the FZ6 (MULTI-CYLINDER-DESIGN §15).

### 22.7 Two-stroke identity

TwoStrokeEngine never enables the core (`r4On` false). sha-256 of the float output (free idle + blip + follow cruise, `scripts/hash2t.mjs`) is identical for the old vs new model.js + multicyl.js on today's twostroke.js:
- A35 089fbb67407db927
- APN 6 7093d66194c4d603 (twostroke.js changed in the parallel tomos-round2 work during this task; old and new core still identical, as was 273f8954cdf0f9cb before that change)
- D7 82d5dabe2bb20a01

### 22.8 CPU (AudioWorklet, headless Chrome, A/B in one session)

`scripts/cpu_ab.mjs`: one Chrome session per run, a fresh page per bike. Every 4T bike × every exhaust option (136) is rendered as an offline AudioWorklet render of the engine-lab-test B1 shape: 8 s, 3000 rpm part load, then a WOT ramp to 6000 from 1 to 4 s. The old (task-start) and new trees are interleaved old / new / old / new, and the min of 2 is taken. cpu = render time / audio time = the share of the per-block budget.

Max new per bike, % (old max in brackets):

| bike | new (old) | bike | new (old) |
|---|---|---|---|
| XR650R | 16.4 (14.3) | F 900 XR | 17.0 (17.0) |
| XR650L | 19.8 (16.3) | FZ6 | 23.3 (21.7) |
| NX650 | 13.1 (12.3) | SX125 | 12.2 (11.6) |
| XT600 | 13.3 (11.1) | SM 610 | 12.7 (12.0) |
| DR650SE | 11.3 (10.1) | Vitpilen G1 | 13.9 (12.8) |
| | | Vitpilen G2 | 13.7 (12.2) |

- Median new / old: 1.11. Every bike × exhaust is ≤ 25 %. The worst is FZ6 LeoVince LV One at 23.3 %; FZ6 stock is 20.6 → 22.6 %.
- Mode 'worklet' throughout, NaN 0.
- Machine load:
  - the multi-cylinder run (`cpu_ab3.json`) ran at load average 4.4–4.8;
  - the singles (`cpu_ab_part1.log`, `cpu_ab2.json`) ran at 7–19, during the ride-polish Chrome jobs and before the last model.js CPU saving (the valve-jet band now idles while the valve is shut).
- Node profile of the FZ6 (`scripts/cpu_feat.mjs`, load ≈ 4): 17.0 → 19.4 % of real time. No single term costs more than 0.6 pp; the cost is spread over the port loop (kr, valve-jet band) and the per-sample outlet and mechanics terms.
- Note: the engine-lab-test B check gives the FZ6 a stricter internal margin (< 22 % in its 16 s 3000 → 9800 render). Before this work that check read 20.0 % at light load and 29–31 % under load (build/fz6-tone, build/topspeed-sound logs), so it is load-bound. The automatic quality fallback (MULTI-CYLINDER-DESIGN §9.3) still covers the four.

### 22.9 Test suite (tools/engine-lab-test.mjs --no-browser, 4T groups A1–A3, MC0–MC6, V1–V5, VP)

`engine-lab-test-4t.log`: 159 ok, 4 FAIL. The CAL targets keep their status from before. F 900 XR idle odd/even is 1.4 dB (−2.6 before; recordings −9…+5). FZ6 cruise non-firing / firing went −7.8 → −9.0 dB, closer to the R6 range of −10.7…−12.3. The run first exposed three problems, now fixed:

- **MC0 (MultiEngine N = 1 ≡ PhysicalEngine) failed at −0.1…−23 dB.** The valve-jet band and the tail-jet band consumed their noise streams differently in the two classes. Both now run only while their source is non-zero. MC0 is back to −180…−213 dB.
- **A3 / MC4 exhaust A/B swaps: 5–10× the steady p99.9** (DR650SE, XR650L, NX650; F 900 XR 3.02).
  - Two pre-existing transients were exposed by the 3× smoother steady signal: the forced-flow ghost pipe and the muffler-shell input step at the promotion (SYNTH-DESIGN §23.9).
  - With the swap moved by 5–30 ms they were 1.3–1.9× in the old tree too.
  - Now 1.0–1.8× (DR650SE 0.98 / 1.68 / 1.05 / 1.17 / 1.24, F 900 XR max 1.45).

Remaining FAILs, all F 900 XR firing-comb checks measured in gear 3 at 1250 rpm:
- "k4 a local minimum": −16.5 / −15.4 / −11.4 dB; before −11.1 / −31.6 / −7.4.
- "360° crank odd/even": −18.6 dB vs ≤ −20; before −20.3.
- The 'low' / 'verylow' tier "comb zero kept".

The cause is the two-mass driveline (problem 1). With `dlHz 0`, k4 is back to −30.9 and odd/even to −19.9, with portRho contributing the last 0.4 dB.
- The deep k4 zero needs the crank rigidly coupled to the vehicle inertia. In neutral (crank inertia only), the old model had no k4 zero either: −6.6 / −5.2 / −4.6 dB. The new model has none in neutral: −10.4 / −6.0 / −4.3.
- The 360° odd/even in neutral, where the F 800 GS recordings (−24…−26) were made, is −22.0 now vs −20.3 before. That is closer to the recordings.
- So these checks encode the rigid-crank assumption. They are left failing, not re-tuned, and are reported to the calibration agents. Two levers exist: `cal.rc.dlHz` / `dlZeta` per bike (dlZeta 0.7 restores k4 to −21.4, odd/even stays −18.5), or measuring the idle fingerprints in neutral.


### 22.10 Live artifacts (real-time AudioWorklet, Engine Lab page, `scripts/live_art.mjs`, `live_art.json`)

Method: the ART.8 recorder tap of engine-lab-test, on the 4T bikes. Each run is 15.7 s: electric start → idle → throttle ramp → WOT 2.5 s → snap shut (overrun) 2.5 s → 3 blips. Load average 2.5–5.0.

| bike | idle rpm | D2 sparks (idle / WOT / overrun) | D3 steps | NaN | clipped | D9 kurt / clicks/s (idle, WOT, overrun) | worklet CPU mean |
|---|---|---|---|---|---|---|---|
| DR650SE | 1321 | 0 (0 / 0 / 0) | 0 | 0 | 0 | 9.9 / 1.5, 7.6 / 0.4, 39 / 2.4 | 10.2 % |
| XR650R | 1410 | 0 | 0 | 0 | 0 | 9.1 / 0.5, 8.7 / 7.2, 40 / 5.2 | 9.0 % |
| F 900 XR | 1225 | 0 | 0 | 0 | 0 | 5.2 / 0, 5.6 / 0, 25 / 1.6 | 15.8 % |
| FZ6 | 1260 | 3 (0 / 0 / 2) | 0 | 0 | 0 | 163 / 0.5, 4.1 / 0, 16 / 1.6 | 22.8 % |
| SM 610 | 1603 | 6 (0 / 2 / 0) | 0 | 0 | 0 | 3.5 / 0, 7.6 / 9.2, 17 / 1.6 | 12.7 % |

- No steps, NaN or clipping anywhere.
- The overrun kurtosis is the afterfire pops (band-limited, irregular, 1.6–5 clicks/s). The SM 610 WOT clicks and sparks are its rev limiter. The FZ6 idle kurtosis comes from a single event in the 2 s idle window, with 0 sparks and 0.5 clicks/s.
- The two recorder gaps on the singles are main-thread message gaps of the recorder, not engine dropouts.
- Peak worklet CPU readings (0.3–0.58) are single-block maxima at Date.now() resolution. The means are the budget figure.


## 23. Tomos round 2: the APN 6 against its own YouTube recordings (tomos-round2, 2026-12-18)

Before this round every Tomos target was a proxy: an old Tomos of unknown model, a Simson, the WWS racers (§21.4). This
round matches the **APN 6 against its own YouTube recordings** (research/sounds/yt/tomos-apn6.json, tomos-apn4.json),
with the A35 and the D7 alongside.

### 23.1 The matched points

There are 13 points. Each one is rendered on the matching rpm trace and listener, 2 seeds. Both the model and the
recording are measured through the same Opus 128k chain and the same code (realism-core cycana / idx_measure, and the
self-tested apn_analyse cycle tracker).

APN 6 (9 points):

| clip | what | listener |
|---|---|---|
| Bt_Sy7ssfyk | 1984 APN 6, stock, Bing 12: WOT 80.5–89.6 s (3rd), 99–121.5 s (4th, steady 104–118 s), 161 s | rider camera `lpos` [0.35, 1.45, 0] |
| rKGcTWPoIcY | dyno, SL / SLC pipe vs stock | fixed mic, garage |
| hV2FabhQuY8 | warm idle 88.5–99.5 s | handheld 1 m |
| iUGm-vXl2qs | idle, MF Power vs original exhaust, back to back | handheld 1 m |
| JH3B3QIavpo | 1982 original, idle | handheld 1 m |

A35 (2 points): E8IJI4zEjWg cruise (rider camera) and an idle. D7 (2 points): BT 50 held revs, GP 50 pass.

The real excerpts stay in build/sound-allbikes/tomos-round2/yt (local, never shipped). Scripts: tomos-round2/scripts
(yt_spec.json, yt_prep.py, yt_jobs.py, render.mjs, yt_score.py, yt_table.py).

**Re-grade.** E8IJI4zEjWg 103.5–111.4 s (A35) is **music, not engine**. Octave-related tonal lines
(402 / 804 / 1608, 544 / 1088 / 2184, 646 / 1294 / 2588 Hz) stand 22–38 dB over the local spectrum and change together
in chord steps. The 103.5 and 107.0 segments are now grade C (were B / A); 98.7–103.5 is B, with an upper-bound note.
The data are in research/sounds/yt/tomos-a35.json, with `gradeBefore` and a note on each.

### 23.2 What the recordings say (BEFORE, the task-start model)

| point | metric | recording | model | verdict |
|---|---|---|---|---|
| dyno, stock (fixed mic) | harmonic COV 1–4 | 0.49 | 0.46 | close |
| | phase wander | 89° | 68° | low |
| | 0.5–8 kHz tilt | | | 2–4 dB bright at 2–8 kHz re 200–8 kHz |
| rider camera, WOT | 1–2 kHz re 60–200 Hz | −4.9 / −0.2 / −2.4 dB | +2.5 / +2.2 / −0.1 dB | too bright |
| | 2–4 kHz re 60–200 Hz | −11.7 / −6.4 / −6.5 dB | +1.7 / +1.4 / −0.6 dB | too bright |

At the rider camera, an ablation shows the bearing train and case 8 dB(A) over the exhaust at the rider's head. The
camera housing's HF loss is unknown, so 4–16 kHz there is not a target.

Idle: the three stock handheld idles have their tilts inside their own spread, but they idle too slowly:

| metric | recordings | model |
|---|---|---|
| idle speed (cycle tracker) | 1592–1777 rpm | 1468–1578 rpm (settled at ≈ 1570 against its set 1700) |
| 2 kHz kurtosis | 8–12.5 (jh 3.4) | 4.8 |
| HF clicks | 0.3–0.65 /s | 0 /s |
| apn period jitter | 6–24 % | 2.6–6 % |

**Bearing-train ablation.** At the idle and rider-camera points the bearing train alone made 0.5–8 kHz, 10–18 dB over the
exhaust. The MF Power swap moved the model 0.8 dB(A); the real swap moved it 3.6 dB(A), every band by 2–7 dB.

### 23.3 What changed (TWO-STROKE-DESIGN §7.10–§7.12)

1. **Rider zone** (`T2_RZ_SHADE` 0.85, twostroke.js). An ear above the seat within the rider's footprint over the case
   hears the engine path through the rider's body: a Maekawa screen, the same `lShade` low-pass mix as the rear shade.
   Exhaust and intake are untouched. Only the helmet / rider-camera listeners are affected: 0 of the 43 scoring jobs,
   the survey and the RC tests.
2. **Pilot-circuit λ scatter** (`T2_PILOT_LAM` 2.2). With the slide shut, C1's per-revolution λ σ is 0.08 → 0.18 (idle
   and closed-throttle overrun only).
3. **Idle screw** (bikes.js `tomos_apn6.cal.abyp`): 1.7e-6 → 1.9e-6, so the free idle reaches its set 1700 rpm.
   **APN 6S kit** idle screw × 1.28 (`abypK`, kits-2t.js): it idled at 790–1300 rpm and stalled (§21.4 gap 5); now
   1687–1691 rpm, no stall.
4. **Tried and dropped:**
   - squeeze-film bearing cushioning: N_f 3200 took 2–8 kHz 7–10 dB under the idles; N_f 1200 cost the idle harmonic COV
     0.04;
   - a harder load-event bearing rate: kurtosis 4.5 → 4.6 only;
   - an engine ground-image cut at the rider: 0.5–1 kHz 1.2 dB further off.

### 23.4 Before → after against the APN 6 YouTube points

Model values are the median of 2 seeds, Opus chain. Format: before → after (recording).

**Idle, handheld 1 m** (hv / iuorig / jh, stock; iumf, chamber vs MF Power):

| metric | hv | iuorig | jh | iumf |
|---|---|---|---|---|
| idle rpm (cycle tracker) | 1516 → 1636 (1665) | 1578 → 1680 (1592) | 1468 → 1666 (1777) | 1654 → 1606 (1669) |
| harmonic COV 1–4 | 0.53 → 0.50 (0.58) | 0.51 → 0.50 (0.60) | 0.52 → 0.50 (0.57) | 0.49 → 0.49 (0.49) |
| phase wander 2–4 | 71 → 72° (146) | 67 → 74° (108) | 70 → 71° (128) | 58 → 66° (113) |
| apn period jitter | 4.4 → 6.7 % (24.2) | 6.1 → 2.2 % (5.9) | 5.6 → 5.5 % (15.1) | 2.6 → 3.1 % (12.7) |
| 1–2 kHz re 60–200 Hz | −4.4 → −3.8 (−11.6) | −4.3 → −4.0 (−9.4) | −4.4 → −3.8 (−0.6) | |
| 2–4 kHz re 60–200 Hz | −6.9 → −6.1 (−5.4) | −6.7 → −6.3 (−9.3) | −6.9 → −6.2 (−7.1) | |
| 4–8 kHz re 60–200 Hz | −12.4 → −11.6 (−13.8) | −12.3 → −11.8 (−12.5) | −12.5 → −11.8 (−17.6) | |

The 4–8 kHz rise of 0.7–0.8 dB comes from the bearing train at the higher (correct) idle speed: power ∝ N³.

**WOT at the rider camera** (bt104 / bt81 / bt161):

| re 60–200 Hz | bt104 | bt81 | bt161 |
|---|---|---|---|
| 1–2 kHz | +2.5 → +0.4 (−4.9) | +2.2 → +0.1 (−0.2) | −0.1 → −2.2 (−2.4) |
| 2–4 kHz | +1.7 → −1.2 (−11.7) | +1.4 → −1.6 (−6.4) | −0.6 → −3.0 (−6.5) |
| 4–8 kHz | −3.0 → −5.4 (−13.3) | −3.3 → −5.7 (−9.4) | −4.7 → −6.5 (−10.4) |

| metric | before | after | recording |
|---|---|---|---|
| spectral centroid re 200 Hz | 1670–1818 Hz | 1460–1653 Hz | 617–733 Hz |
| 0.5–1 kHz re 60–200 Hz | +3.2 / +2.2 / +0.5 | +2.1 / +1.4 / −0.3 | +2.5 / +7.5 / +6.4 |

**Dyno** (fixed mic, rKGcTWPoIcY): unchanged within 0.1 dB in every band. Harmonic COV 0.46 / 0.47 (0.49 / 0.50),
phase wander 67–69° (85–89°).

**D7.** Unchanged at its matched points.

**A35.** The non-rider points move only through the pilot scatter at idle:

- A35 idle harmonic COV: 0.44 → 0.47 (0.83).
- Its 1.3 s idle window, which starts at 2150 rpm and settles, reads 2146 → 1986 rpm (2142). The free idle itself is
  1866–1882 → 1850–1856 rpm (2 seeds), so the pilot scatter makes it settle faster without changing where it settles.

The A35 rider-camera cruise (E8IJI4zEjWg) gets the rider zone:

| | before | after | recording |
|---|---|---|---|
| spectral centroid re 200 Hz | 1756 Hz | 1530 Hz | 1304 Hz |
| 2–4 kHz re 60–200 Hz | +4.0 dB | +1.5 dB | +5.5 dB |
| 4–8 kHz re 60–200 Hz | −2.7 dB | −6.5 dB | −3.3 dB |

The centroid moves toward the recording, but the levels re 60–200 Hz move away.

**Rider-camera caveat.** The two cameras disagree on the 60–200 Hz reference. The A35 camera has 1–2 kHz +18.9 dB over
60–200 Hz; the APN 6 camera has −0.2…−4.9 dB. So those tilts carry each camera's LF response and wind filtering. The
camera-independent shape is the centroid above 200 Hz and the band-to-band slopes:

| slope | APN 6: recording / before / after | A35: recording / before / after |
|---|---|---|
| 2–4 kHz − 1–2 kHz | −6.8 / −0.9 / −1.6 dB | −13.4 / −0.5 / −0.9 dB |

Both bikes move toward their recordings on this shape.

### 23.5 Guards and regressions

**Realism-core score** (43 jobs, build/sound-realism/realism-fix-1/data/jobs_all.json, core score.py): rows in range
425 → 421 of 808.

- The A35 rows keep every pass count. Only its idle renders move (pilot scatter); the idle-at-exhaust jobs stay at 3 / 4 / 3. The 43 jobs have no D7 point.
- The APN 6 flips are borderline. Pooled by seed group (median): 294 → 292 of 570 inside. Five rows leave their range:
  - 3 are single-run metric noise at unchanged band levels (≤ 0.4 dB in every band): 15 SLC HNR 8–14 kHz, HNR 0.3–1 kHz,
    t1f FWHM;
  - T2 6950 HNR 60–300 Hz: 9.96 → 10.33 (bound 10);
  - **T2 3570 (Simson proxy, throttle 0.15): HNR 60–300 Hz 0.7 → −2.6 dB (bound ≥ 0).** This is a real effect of the
    larger shut-throttle air at part throttle: the model's idle screw is a constant bypass, so it still adds air at a
    0.15 throttle. The Simson is a proxy, and the APN 6's own idle speed takes priority. Open.

**Engine-lab tests:**

- `--only=T2,ART,RC`: all passed.
  - T3 idle: kurtosis 4.5 / 4.6, 0 clicks/s.
  - T1: 1–2 kHz 0.1 / 4–8 kHz −4.5 / 8–16 kHz −8.6 dB.
  - T11: nobaffle +3.9, Homoet 4P +1.8, chamber +2.8, straight +9.9 dB(A).
  - New RC.10: APN 6 free idle 1722 / 1613 rpm, APN 6S 1774 / 1715, no stall.
  - Live worklet: D3 0, NaN 0, clip 0.
- `--only=B` was run once at machine load average ≈ 10 (logs/elt_b.log). Its 25 % offline per-block budget failed for
  Tomos and for the unchanged FZ6 alike (26.6–34.2 %): a load effect. Live ART.8, in the final T2 / ART / RC run, is inside
  budget: worklet mean 23.6 % ≤ 25 %. A rerun at low load could not get a Chrome slot (both held by the ride-polish playtests for > 20 min). The
  interleaved A/B below is the evidence for the change.

**Offline D1 / D3 survey** (realism-fix-2 survey.mjs, every Tomos exhaust × 13 scenarios). Before reproduces §21 exactly:

| bike | before: sparks (unattributed) | after: sparks (unattributed) |
|---|---|---|
| APN 6 | 14 (5) | 18 (1) |
| A35 | 35 (9) | 37 (5) |
| D7 | 294 (6) | 289 (8) |

D3 steps 0 and read jumps > 1 sample 0 everywhere.

**Standard samples:**

| set | files | seconds | D3 steps | NaN | clip | D9 clicks |
|---|---|---|---|---|---|---|
| BEFORE | 94 | 696 | 0 | 0 | 0 | 0.062 /s |
| AFTER | 94 | 696 | 0 | 0 | 0 | 0.059 /s |

**AudioWorklet CPU.** Interleaved A/B in one headless Chrome (GPU), every Tomos exhaust at 6000 / 6500 / 12000 rpm,
2 reps; machine load average 4–9. Mean of minima: 21.2 % now vs 21.4 % task start (ratio 0.99). APN 6 and A35 are at most
24.1 %. The D7 at 12,000 rpm is 25.4–26.4 % in both trees: a known, unchanged overshoot.

### 23.6 Still open (ranked)

1. **Idle HF puffs.** The recordings' idle HF comes per firing: kurtosis 8–12.5, 0.3–0.65 clicks/s. The model's is the
   steady bearing train: 4.7, 0. The MF Power swap moves the real 4–8 kHz by +6 dB and the model's by < 1 dB. The next
   step is an exhaust-side port-jet level per fired cycle, bounded by the D1 rate of these recordings (TWO-STROKE-DESIGN
   §19).
2. **Cycle-to-cycle variation at idle** is still low: phase wander 66–74° (108–146°), period jitter 2–7 % (6–24 %).
3. **0.5–2 kHz body.** The rider camera's 0.5–1 kHz is 1–8 dB short. The dyno's 0.5–2 kHz is 6–7 dB short re
   60–200 Hz.
4. **Straight pipe vs stock:** +9.9 dB(A) at WOT against the 15–20 dB expected.
5. A35 at 50 m and the Parmakit race kit (§21.4 gap 4): not addressed in this round.
6. The idle screw as a constant bypass (gap above).
