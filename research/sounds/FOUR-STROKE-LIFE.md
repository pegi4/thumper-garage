# Four-stroke life: cycle variation, loose speed lock, mechanical bed (2026-12-23)

The eleven four-strokes sounded like one firing copied over and over. This round fixes that in the engine model.
Code: `src/audio/physical/model.js`, `multicyl.js`, per-bike values in `bikes.js` (`cal.rc`). The two-strokes are bit-identical.

## 1. Which baseline defects still existed

Measured on 104 recording windows (`AI-LISTEN-BASELINE.md` names the defects). Real / old engine, medians.

| defect | state before this round | numbers |
|---|---|---|
| A identical firings under load | present | low-band cycle energy σ 1.21 / 0.13 dB; IMEP COV 0.5–1.1 % |
| B dead-steady rpm in follow mode | present, also at the in-game idle | speed wander at load 1.3 / 0.0 %; period jitter 4.0 / 0.26 % |
| C the same fixed modal lines on every bike | already fixed (geometry-derived banks) | no shared lines |
| D no mechanical body between firings | present | HF kurtosis at load 4.0 / 8.1; 0.3–1 kHz cycle correlation 0.64 / 0.91 |
| E 4–8 kHz louder than 2–4 kHz | already fixed | 4–8 kHz is 9 dB below 2–4 kHz in both |
| F idle hunts too slowly | partly present | free-idle wander 1.5 / 2.0 % |

The onboard recordings contain wind and road noise, and several cameras roll off above 2 kHz. Real cycle σ and jitter under
load are therefore upper bounds. The cleanest windows (F 900 XR `LrRi`, SX 125 `Bqa`, XR650R `io_2297`) give a low-band
σ of 0.4–0.6 dB and a jitter of 0.5–2.6 %.

## 2. Mechanisms (all in `RC_DEFAULTS`)

- **Combustion** (`kerSig`, `kerLoad`, `heatSig`, `cycRho`). The flame-kernel spread is now almost the same at load as at idle, and
  each cycle also releases a slightly different heat, tied to its kernel. Successive cycles are anti-correlated (−0.3), as in the
  prior-cycle literature.
- **Loose speed lock** (`wanRpm`, `wanLoad`, `wanTau`, `pllSoft`). The game's rpm is exact, so the crank was a phase-locked
  oscillator. One slow load disturbance now moves the throttle area and, integrated, the speed target. The lock relaxes only
  while the target is steady; gear shifts and blips keep the old response. There is no wander into the limiter.
- **Two valves per pair** (`valveDeg`): the second contact lands about 1.2° later with the same total energy.
- **Gear, chain and bearing bed** (`rollK`, `rollI`, `rollHz`, `rollBr`): noise into the crankcase modes. The rolling part grows
  with speed (45 log N well above idle), with the instantaneous load and with transmitted torque. It is low-passed at a corner
  proportional to speed, because a finite contact patch averages everything shorter than its passing time. `rollBr` is the share
  from contacts too short for that filter. `rollI` is the lash chatter of unloaded gears at idle. Both parts are exactly zero
  on a crank that does not turn (`tools/engine-silence-test.mjs`).
- **Valve impacts** (`valveOil`): impact strength grows with the square root of speed above 1500 rpm, not linearly. The linear law
  made the valves of a cruising single too loud and too spiky (HF kurtosis 9–12, recordings 3.3–4.4).
- **Pressure-jerk path** (`roughK`): lower, because it repeats exactly in every cycle. On the F 900 XR it had been 10 dB over the
  exhaust between 0.3 and 2 kHz.
- **Flow noise.** The port jet is 12 dB lower (`vjK`): it was most of the sound above 1 kHz and was chopped by every blow-down.
  The tail jet peaks at a Strouhal number of 0.12 and has a u³ silencer-noise term (`regU`). Intake hiss scales with the root
  of the throttle area (`hissA0`), so a closed throttle no longer hisses like an open bore.

`rollK` and `headE` are limited per bike by exhaust loudness. The A-weighted order of every exhaust on every bike is kept, and
the Vitpilen Gen 1 stays inside its type-approval test (84.0 dB(A), test limit 84.5).

## 3. Result

The gap is the mean normalised distance to the recording over 16 metrics. 0 is identical and lower is better. "Held" windows were not
used as targets when choosing the mechanisms, but late per-bike trims looked at all windows.

| bike | idle, tuned | idle, held | load, tuned | load, held |
|---|---|---|---|---|
| xr650r | 0.72 → 0.68 | 0.73 → 0.70 | 1.56 → 1.50 | 1.50 → 1.25 |
| xr650l | 0.63 → 0.63 | 1.09 → 1.00 | 1.76 → 1.23 | 1.46 → 1.27 |
| nx650 | 0.76 → 0.81 | 0.70 → 0.59 | 1.83 → 1.62 | no window |
| xt600 | 1.23 → 1.10 | 0.58 → 0.63 | 1.57 → 1.43 | 1.48 → 1.34 |
| dr650se | 0.52 → 0.49 | 1.15 → 1.10 | 1.55 → 1.36 | 1.60 → 1.39 |
| sm610 | 1.57 → 1.23 | 1.08 → 0.91 | 1.45 → 1.14 | 1.45 → 1.25 |
| sx125 | 0.50 → 0.37 | 1.13 → 0.96 | 2.13 → 1.38 | 1.64 → 1.13 |
| vit401g1 | 0.82 → 0.83 | 0.86 → 0.79 | 1.58 → 1.00 | 1.64 → 1.06 |
| vit401g2 | no window | 1.18 → 0.87 | 2.13 → 1.32 | 1.73 → 1.07 |
| fz6 | 1.28 → 1.21 | 1.26 → 1.05 | 1.71 → 1.16 | 1.45 → 1.16 |
| f900xr | 0.86 → 0.93 | 1.07 → 0.82 | 1.86 → 0.55 | 1.51 → 0.54 |
| **mean** | 0.89 → 0.83 | 0.98 → 0.86 | 1.74 → 1.25 | 1.55 → 1.15 |

Seed 99, follow-mode idle; seed 5 gives the same means within 0.02.

Median load metrics on the held windows, real / old / new: low-band cycle σ 1.17 / 0.14 / 0.30 dB; HF envelope locked to firing
0.24 / 0.82 / 0.49; 0.3–1 kHz cycle correlation 0.62 / 0.91 / 0.49; HF kurtosis 3.6 / 8.2 / 3.9; tone level −2.8 / 3.7 / 1.6 dB.

The combined score hid a spectral error in the first version of this round: the gear bed was too bright on bikes that already
matched. So the band levels are now checked on their own. Mean absolute error of the four bands from 0.5 to 8 kHz, dB, all load windows:

| bike | old | first version | now | 4–8 kHz real / old / first / now |
|---|---|---|---|---|
| xr650r | 6.3 | 6.8 | 5.9 | −31.6 / −28.5 / −23.5 / −27.8 |
| xr650l | 9.0 | 10.7 | 8.8 | −37.4 / −35.6 / −30.0 / −36.8 |
| nx650 | 1.7 | 3.1 | 1.1 | −22.5 / −25.5 / −16.9 / −23.7 |
| xt600 | 7.1 | 6.1 | 5.9 | −31.6 / −32.3 / −24.4 / −31.8 |
| dr650se | 9.8 | 13.8 | 9.9 | −54.5 / −38.3 / −31.1 / −37.9 |
| sm610 | 3.8 | 3.7 | 3.7 | −32.3 / −41.7 / −33.7 / −35.2 |
| sx125 | 7.4 | 2.5 | 2.3 | −32.8 / −46.9 / −32.0 / −34.0 |
| vit401g1 | 4.0 | 3.6 | 3.6 | −22.0 / −22.1 / −18.1 / −23.3 |
| vit401g2 | 7.4 | 8.7 | 6.8 | −28.0 / −25.9 / −15.2 / −24.7 |
| fz6 | 6.8 | 6.9 | 6.9 | −21.3 / −29.1 / −26.9 / −28.9 |
| f900xr | 8.7 | 1.6 | 1.8 | −23.8 / −40.8 / −27.0 / −27.1 |
| **mean** | 6.6 | 6.1 | 5.2 | |

## 4. Still open

- 2–8 kHz at idle is still 4 dB short on the median bike, and up to 12 dB on the Vitpilen Gen 1. A louder valve train would break
  that bike's type-approval value and hide the quiet exhausts of the others.
- Quiet and loud exhausts are closer than before when free-revving at half power rpm (XR650R range 17.3 → about 14.5 dB(A)) and at full throttle (XT600 14.6 → 12.2, SX 125 20.4 → 18.0).
- The old camera recordings of the DR650SE and XR650L have almost nothing above 2 kHz. They cannot settle the level of the gear bed.
- The FZ6 band error is unchanged: two full-throttle clips want more than the model has at 2–8 kHz, one rear-mounted pull wants less.
- `wanLoad`, `rollK` and `rollI` are fitted, not measured. A close microphone on a bike under steady load would settle them.
- Modelled IMEP variation under load is now 1.2–5.7 %. That is the top of the literature range at part load and high for full throttle.
- The four F 900 XR order checks still fail as before. No new evidence was found, so they were left alone.
