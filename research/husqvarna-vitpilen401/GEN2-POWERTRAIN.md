# Vitpilen 401 Gen 2 road and workshop checks

Run `node tools/vit2-powertrain-test.mjs` to exercise the EU MY2024+ data, layout, rolling road, Ride physics, shift logic and straight-line demo at 30, 60 and 120 Hz. Speeds, times and engine behaviour below are simulation results. No wind, a level surface and an 80 kg rider are assumed unless indicated.

## Gearing and controls

The [verification notes](VERIFICATION.md) and [modelling sheet](MODELING-SHEET.md) cover the model-year differences. The parts fiches and BA26 support 14/43 despite the 15/45 entry in OM24. Overall reduction is (86/33) × gearbox reduction × (43/14). Multiplying engine rpm by 2π × 0.3059 × 0.06 and dividing by overall reduction gives nominal km/h at zero slip. The 3D layout rounds the rear radius to 0.306 m.

| Gear | Driven / driving | Reduction | km/h at 9,500 rpm |
| --- | --- | --- | --- |
| 1 | 32/12 | 21.34488 | 51.33 |
| 2 | 26/14 | 14.86518 | 73.70 |
| 3 | 27/19 | 11.37457 | 96.32 |
| 4 | 24/21 | 9.14780 | 119.76 |
| 5 | 22/23 | 7.65631 | 143.09 |
| 6 | 21/25 | 6.72364 | 162.94 |

The demo shifts up at 6,400 rpm on the trail, reaching second around 34.6 km/h and third around 49.7 km/h, below its 55.8 km/h target ceiling. It shifts down below 3,200 rpm. At higher targets the pilot uses 8,500 and 4,000 rpm. The full automatic Ride setting also shifts up at 8,500 rpm. These upshifts require clutch lock and use ground speed to exclude wheelspin. Assisted manual keeps the shared delayed intervention. All are game controls for a manual six-speed.

## Model assumptions

Both modes use 165 kg in running order, the shared estimated crank curve and 92% transmission efficiency. Estimated wheel inertias are 0.48 and 0.69 kg m² front and rear. The unladen front load estimate is 51%. The estimated drag area is 0.37 m² for the bare bike and 0.49 m² with rider. Ride reduces the latter by up to 13% when the rider tucks at high throttle and speed. The rolling road holds it fixed, uses 0.017 rolling resistance and includes rotating mass without tyre slip. Its test rider shifts at 9,400 crank rpm.

The estimated ECU strategy starts skipping sparks 120 rpm before a cut threshold set 310 rpm below the estimated 10,400 rpm limit to allow for crank acceleration between firings. Both modes run the drivetrain at 480 Hz for the tested frame rates. The clutch uses ordinary torque capacity during shifts. Slip and lock are simulated without modelling individual slipper ramps. ABS limits brake torque separately at each tyre, omitting hydraulic pulse timing. The Sim assist level has no powered traction control.

## Simulation checks

The test uses the seat anchor at (0.387, 0.820) m from the Gen 2 body. On the flat, the rider goes from rest through all six gears without hunting. The demo holds third on a straight trail with its normal throttle controller. The 160 km/h design figure is a comparison point, with no speed governor imposed.

| Check | Result at 30, 60 and 120 Hz |
| --- | --- |
| Electric starter to first firing | 0.48–0.50 s |
| Peak rpm in neutral | 10,429–10,460 |
| Rolling road 0–100 km/h | 5.90–5.93 s, 7.42 s with 80 kg passenger at 60 Hz |
| Rolling road after 55 s | 163.94 km/h |
| Ride 0–100 km/h with pilot shifts | 6.93–6.95 s Easy and Normal, 7.43–7.47 s Sim with manual clutch |
| Ride after 50 s with pilot shifts | 164.12–164.13 km/h |
| Easy automatic / assisted 0–100 km/h | 6.93–6.95 s / 8.97–9.02 s |
| Ride braking to below 1 km/h | 5.55–5.83 s with no sampled locks above 2 m/s |

In Sim on mud, each ABS channel individually prevents locking under full brake application in neutral. Repeating the test with just that channel disabled produces over one second of lock. The 60 Hz Easy uphill check at 10% grade reaches 138.15 km/h after 50 s.
