# Husqvarna Vitpilen 401: sound-model calibration (Gen 1 373 cc, Gen 2 399 cc)

Engine Lab, sound-only. Code:

- `src/audio/physical/bikes.js` → `LAB_ENGINES.vit401g1` / `vit401g2`
- `src/audio/physical/networks-vitpilen.js` → exhaust and intake option tables and their compilers, registered by
  `networks-singles.js`

Core: `multicyl.js` MultiEngine with N = 1 on waveguide graph networks. This is the same path as the SM 610.

Scripts are in `_scripts/sound/`. Recordings and licences are in `RECORDINGS.md`. Date: 2026-12-17.

## 1. What is real, what is estimated

- **Real (OEM):**
  - bore × stroke, CR, valve head diameters, lash, idle speeds, primary / gearbox / final ratios;
  - throttle body size and ride-by-wire;
  - exhaust layout per generation (parts fiche);
  - rated torque and power;
  - RDW stationary noise.
- **Real (maker):**
  - the LeoVince stationary dB(A) figures and part codes;
  - all aftermarket part codes.
- **Estimated (EST), then fitted to real data (CAL):**
  - valve timing and lift;
  - runner length;
  - all exhaust internals (volumes, bores, tail tubes, killer bores);
  - airbox sizes.

  Every such number carries a `notes` entry `[± mm, basis]` in `networks-vitpilen.js`.

## 2. Torque: valve timing / lift / runner fitted to the dyno shape

`vit-timing-search.mjs` runs a random search plus a local search inside ±10° and ±1 mm. It fits against the torque
SHAPE of the digitised dynos in `sound-exhaust.json`, scaled to the OEM peak:

- Gen 1: Motorcyclist 2018, 3000–10,000 rpm.
- Gen 2: Cycle World 2024. Only ≥ 5500 rpm is used, because the dyno is invalid below that.

The search was run again after the final exhaust was in place, because the exhaust changes the volumetric efficiency.

| | timing IVO/IVC/EVO/EVC (°) | lift in/ex (mm) | runner | eta | WOT torque (`vit-torque.mjs`) model / target, Nm |
|---|---|---|---|---|---|
| Gen 1 | 8 / 51 / 56 / 10 | 10.0 / 8.9 | 181 mm | 0.99 | 3000 26.8/23.7 · 5000 30.1/27.5 · 6000 34.1/32.3 · 7000 35.3/37 · 8000 33.9/34.6 · 9000 32.2/33.4 · 10000 29.4/28.8. Peak 35.3 @ 7000 (OEM 37 @ 7000), 30.8 kW (OEM 32). Shape RMS 1.74 Nm |
| Gen 2 | 9 / 51 / 46 / 7 | 10.0 / 7.2 | 169 mm | 1.0 | 6000 35.3/33.9 · 7000 38.7/38.6 · 8000 37.5/36.8 · 8500 37.3/38.3 · 9000 36.3/36.8 · 10000 32.6/32.4. Peak 38.7 @ 7000 (OEM 39 @ 7000), 34.3 kW @ 9500 (OEM 33 @ 8500) |

Idle:

- `cal.xrOff 0.12` takes 0.12 off the 0-D residual fraction seen by combustion. As on the FZ6, the 0-D gas exchange
  over-predicts the idle residual of a high-CR, overlapped head. Without it there were 10 / 8 misfires per 5 s idle.
  Idle now has 0 misfires.
- `abyp` was lowered (Gen 1 3.6e-6, Gen 2 3.7e-6) to bring the mean idle near the OEM speed.

## 3. Exhaust: stationary noise vs RDW and the LeoVince figures

Method (`vit-levels.mjs`, and the same in `engine-lab-test.mjs` VP5):

- 'exhaust' listener (0.5 m / 45° from the outlet);
- follow mode, no load, throttle 0.1, gear 0;
- held at 50 % of the rated-power rpm: Gen 1 4500, Gen 2 4250;
- A-weighted level, mechanical and intake layers included.

Final model, in dB(A); Δ is relative to the stock system of the same generation:

| option | model | Δ model | published | Δ published | error |
|---|---|---|---|---|---|
| G1 stock (2020–23) | 83.5 | 0 | RDW 82 | 0 | +1.5 absolute |
| G1 stock-e4 (2018–19) | 85.6 | +2.1 | RDW 85 | +3.0 | −0.9 |
| G1 LeoVince GP One, killer in | 87.8 | +4.3 | 85.5 | +3.5 | +0.8 |
| G1 LeoVince GP One, killer out | 92.5 | +9.0 | 88.5 | +6.5 | +2.5 |
| G1 LeoVince LV-10 (no killer) | 99.1 | +15.6 | 96.8 | +14.8 | +0.8 |
| G1 LeoVince LV-10 Titanium | 95.4 | +11.9 | 93.0 | +11.0 | +0.9 |
| G1 LeoVince LV-10 Carbon | 99.0 | +15.5 | 96.8 | +14.8 | +0.7 |
| G2 stock | 93.5 | (G1 → G2 +10.0) | RDW 93 | (+11) | +0.5 absolute, step −1.0 |

Options without a published figure:

- Gen 1 homologated cans with the killer in (Akrapovič, Arrow ×3, GPR): +5.3…+6.3. CAL to sit near GP One killer-in,
  the only maker figure for a homologated can.
- Gen 1 killer out: +12.4…+14.7.
- Competition Werkes: +13.9.
- Gen 2 GPR GP-Revo: +1.5 / +4.4 (killer in / out).
- Gen 2 IXRace MK2: +1.2 / +4.3.

What it took (measured with octave-band A-weighted levels; scratch scripts were in `build/vitpilen-sound/scripts/`):

1. **Gen 1 premuffler: low insertion loss.**
   - With the premuffler as a 2-chamber reactive box (Ø30 internal tube), it took most of the attenuation. The LV-10 came
     out only +3.8 over stock, against the real +14.8.
   - Every slip-on keeps that box, so the published +15 dB(A) of a mini can over stock means the stock **can** does the
     work, not the premuffler.
   - The premuffler is now a perforated Ø38 pass-through pipe in the box: lightly packed shell compliances, pack 0.3.
2. **Gen 1 stock can: reactive.**
   - The OEM can weighs ≈ 2.05 kg. LeoVince quotes the GP One 1.64 kg as −0.41 kg and the LV-10 1.29 kg as −0.76 kg vs
     OEM. A 2 kg can with a thin aluminium sleeve has steel internals.
   - It is modelled as inlet chamber → Ø18 × 120 internal tube → packed outlet chamber → Ø18 tail tube. The tail length
     (60 mm) is the CAL parameter. A long narrow tail is what attenuates the 125–250 Hz bands that dominate dB(A) at
     4500 rpm.
   - E4: tail Ø22 × 50.
3. **Packing loss per unit length.**
   - The house straight-through can applies the same packing loss to a core segment of any length, so a 200 mm mini can
     absorbed as much as a 600 mm can.
   - `networks-vitpilen.js` scales it with the segment length (house value at 0.15 m segments). This affects only the
     Vitpilen.
4. **Catalyst junction.**
   - The monolith segments already carry the channel gas as a waveguide. The lumped junction therefore gets only the
     excess inertance of the open-area contraction, plus the full Poiseuille resistance.
   - Measured effect ≤ 1 dB in the octave bands at the stationary point. It is kept because it is the consistent split.
5. **Gen 2 slip-ons replace the whole box.**
   - Gen 2 aftermarket cans bolt to the catalyst pipe, as on the 2024 Duke 390.
   - With the first box chamber kept, they came out 7–11 dB quieter than stock, which is wrong.
   - Gen 2 stock tail is Ø36 × 105 (CAL to RDW 93).
6. The GP One with the killer out stays 2.5 dB over the maker's figure. Its core and length are already at the edge of
   their EST ranges.

## 4. Spectral shape vs proxy recordings (shape only)

Method:

- `vit-spec-render.mjs` renders the model jobs and `vit-spec-compare.py` compares them with the proxy windows from
  `rec-tilt.py` (see `RECORDINGS.md`).
- Tilt = band levels relative to 60–200 Hz in 0.2–0.5 / 0.5–1 / 1–2 / 2–4 / 4–8 kHz.

| job | model tilt | proxy tilt | Δ | rms |
|---|---|---|---|---|
| G1 LV-10 idle 2220 vs CRF250 + LeoVince onboard | 0 / −15 / −19 / −17 / −22 | 1.7 / −8 / −17 / −21 / −30 | −1.7 / −7 / −1 / +3.5 / +8 | 5.1 dB |
| G1 stock 9000 vs YZ450F pass | −2 / +12 / +11 / −1 / −7 | 8 / 7 / 5 / 4 / −2 | | 6.7 dB (centroid 1032 vs 1081 Hz) |
| G1 stock idle 1750 vs DR-Z400S close idle | | | −7 / −10 / −15 / −15 / −20 | 14 dB |

The stock idle is much darker than the DR-Z400S proxy:

- The DR-Z is a different, mechanically noisier engine.
- This is also the house-wide "model dark at 2–8 kHz" issue (CALIBRATION.md §14).
- Open problem: there is no Vitpilen recording to settle it.

Open cans at 9000–11,500 rpm (LV-10, CW GP) are 12–27 dB darker at 2–8 kHz than the YZ450F / 250F MX race-can proxies.
Those proxies are open MX cans on track, not packed road slip-ons, so this is not used as a target.

## 5. Tests (`node tools/engine-lab-test.mjs --only=VP`)

| check | Gen 1 result | Gen 2 result |
|---|---|---|
| Idle mean | 1706 (OEM 1680) | 1697 (OEM 1600) |
| Idle stability | no stall, 0 misfires | no stall, 0 misfires |
| Rev limiter peak / limiter | 10,535 / 10,200 | 10,811 / 10,400 |
| Limiter hold and return | held, back to idle | held, back to idle |
| Cruise 5000 rpm firing fundamental | 41.67 Hz = rpm/120 | 41.67 Hz = rpm/120 |
| RBW blip: throttle after 30 ms (τ 30 ms) | 66 % | 66 % |
| RBW blip: peak | 5545 | 6025 |
| RBW blip: settles at | 1724, no stall | 1751, no stall |
| Stationary levels and ordering | as in §3 | as in §3 |
| All options × idle/rev/decel/start | no NaN / floors / clip, idle clicks < 2.6 | no NaN / floors / clip, idle clicks < 2.6 |
| A/B swaps stock ↔ slip-on, killer in ↔ out, listener (jump / steady p99.9) | ≤ 1.7 | ≤ 1.7 |
| Node cost | 18–21 % of one core | 18–21 % of one core |
| AudioWorklet CPU in headless Chrome | 11.6–12.6 % per 128-sample block (budget 25 %) | 11.0–12.2 % per block |

FZ6 in the same browser run: 19.8 %.

The virtual straight reference (`*-straight`) is exempt only from the model-peak bound (the export limiter handles it).

## 6. Open problems

- **No recording of the real engine.** All spectral checks use proxies. Levels rest on RDW and LeoVince figures only.
- **Gen 1 premuffler-delete** (owner mod, videos say "much louder") is only +1.6 dB(A): with a low-IL premuffler,
  removing it changes little. The real premuffler internals are unknown.
- **GP One killer out:** +2.5 dB over the maker's figure.
- **Stock idle 2–8 kHz is darker than the DR-Z400S proxy** by 15–20 dB (house issue, CALIBRATION.md §14).
- **Gen 1 torque peak** is 35.3 Nm vs 37 at 7000. The narrow 7000 rpm hump of the dyno is not reproduced.
- **Gen 2 power peak** is 34.3 kW @ 9500 vs 33 kW @ 8500: the model holds torque too long.
- **Gen 2 idle** sits ≈ 100 rpm over the OEM 1600.
- **Coverage:** `LAB_BIKES` / `LAB_EXHAUSTS` in `tools/engine-lab-render.mjs` (not owned by this work) do not list the
  Vitpilen, so the house MC4 sweep and the fingerprint tool do not cover it. The VP section covers it instead.
