# BMW F 900 XR modelling sheet (K84, MY2020-2027)

Coordinates follow research/DATA-MODEL.md: metres, +X forward, +Y up, +Z to the rider's right. The rear axle is at x = 0 and the ground at y = 0.

Every number below is in `dimensions.json` or `service-data.json` with its source and verified flag. Tags used here:

- **OEM**: BMW rider's manual or BMW press kit.
- **FICHE**: BMW ETK dealer fiche, in `parts.json`.
- **PHOTO**: measured on the calibrated studio photo; the ± value is its tolerance.
- **DER**: derived by calculation.
- **EST**: estimated.

"XR900" in the request is the **BMW F 900 XR**. The press kit calls it "The new BMW F 900 XR". Wikimedia Commons also has the file "Bmw xr900.png" showing this bike.

The **S 1000 XR** (999 cc inline four) is a different, larger model. SOURCES.md section F lists its key data in case that is the bike meant.

## 0. Variants and years

| Item | MY2020-2024 (types 0K21 EU, 0K41 EU A2, 0K23 USA, 0K24) | MY2025+ model revision (0R01 EU, 0R11 A2, 0R03 USA, 0R04) |
|---|---|---|
| Production | 11/2019 - 10/2024 | from 10/2024 (MY2025, MY2026, MY2027) |
| Engine code | A24A09A, EU5 | A24A09B, EU5+ |
| Power / torque | 77 kW @ 8500 / 92 Nm @ 6500 rpm | 77 kW @ 8500 / 93 Nm @ 6750 rpm |
| Max rpm | 9000 | 9250 |
| Fork | 43 mm USD, non-adjustable; gold tubes on Style Sport 2020-22 | 43 mm USD, adjustable rebound, compression and preload |
| Wheels | cast; silver (basic 2020) or black | new lighter cast wheels (-1.8 kg); black, or red on Sport |
| Battery | 12 Ah | 9 Ah (-0.8 kg) |
| Kerb weight (DIN, 90 % fuel) | 219 kg | 216 kg |
| Seat height (std / low / lowered / high) | 825 / 795 / 775 / – | 820 / 795 / 775 / 845 |
| Wheelbase / trail (press) | 1521 / 105.2 | 1535 / 105 |
| Hand protectors | Exclusive and Triple Black only | standard (width 920 mm) |
| Rear quick-release axle torque | 100 Nm (RM 11/2019-03/2021), 125 Nm (RM 06/2022+) | 125 Nm |
| Spark plug in RM | LMAR8J-9E (11/2019), LMAR9J-9E (05/2020-06/2023) | LMAR8J-9E |
| Exhaust camshaft P/N | 11 31 8 387 903 | 11 31 5 B36 C00 (changed; see torque and rpm rows) |
| Airbox P/N | 13 71 8 404 341 | 13 71 8 404 342 |
| Stock exhaust | manifold 18 51 8 394 361 EU5 + silencer 18 51 8 565 022 | same P/Ns. A sports silencer (BMW with Akrapovič, -1.2 kg) is an optional accessory |

Colours per year are in `colours.json`, summarised here:

| Years | Basic | Triple Black | Exclusive | Sport |
|---|---|---|---|---|
| 2020-21 | Light White YNB5 with Granite Grey parts | – | Galvanic Gold WN2Z | Racing Red YNA5 |
| 2022 | Light White YNB5 | Blackstorm met. WND2 | – | Racing Red YNA5 |
| 2023 | Light White YNB5 | Blackstorm met. WND2 | – | Racing blue met. WN2L |
| 2024 | Lightwhite uni 2 YN4B | Blackstorm met. 2 WN2U | – | Racingblue met. 2 WN4C |
| 2025+ | Racing Red YNA5 | Blackstorm met. WND2 | – | Lightwhite / Racingblue met. YN2E |

## 1. Primary dimensions (OEM)

- **Size:** length 2160 mm (lowered 2150). Height over the windscreen is 1320-1420 mm (2020-24); height without mirrors is 1416 mm (2025+).
- **Width:** 860 mm at the hand levers (2020-24); 920 mm with hand protectors (2025+); 1000 mm with cases.
- **Wheels and tyres:** 3.50x17 rim with 120/70 ZR17 tyre at the front, and 5.50x17 rim with 180/55 ZR17 at the rear.
  - Nominal outside diameters are 599.8 and 629.8 mm (DER); the bead seat is 431.8 mm.
- **Brakes:** two 320 mm floating front discs with 4-piston radial calipers; one 265 mm rear disc with a 1-piston floating caliper.
  - Disc thickness: 4.5 mm front and 5.0 mm rear.
- **Suspension travel:** 170 mm front and 172 mm rear; lowered 150 / 152 mm.
- **Steering geometry (conflict):**
  - BMW figures: 60.5° head angle, 31 mm offset and 105.2 mm trail (PK2019); 64° and 105 mm (PK2024).
  - 60.5° + 31 mm would give about 134 mm trail. 105 mm of trail needs a total offset of 37 mm at 64°, or 46 mm at 62.4°.
  - Verify pass: the fork front edge measures ~24-25.6° from vertical on both the 2025 (P90579160) and 2020 (P90373128) photos, i.e. ≈65° (PHOTO ±1.5°). The earlier 27.6° / 62.4° reading was not reproduced.
  - BMW's own 2019 offset/trail pairs (R 23/114.3, XR 31/105.2) both solve to 65.0° with the nominal tyre radius, so 60.5° is rejected.
  - **Model both generations with a head angle of 65 ± 1° (rake 25°), offset 31 mm and trail ≈105 mm** (`dimensions.json` `chassis.head_angle_model`).
- **Fuel tank:** 15.5 l, welded plastic, 2.8 kg. It sits under the seat front and the tank cover; the visible "tank" is the centre cover plus side panels.
- **Frame:** steel bridge frame in monocoque (shell) construction, deep-drawn and welded sheet steel; the engine is load-bearing.
  - Swinging arm: cast aluminium, double-sided, with a direct-mounted central strut.

## 2. Side-view coordinates (2025 model, right side; PHOTO)

How the scale was set:

- Source image: BMW press photo P90579160 (Racing Red, 4092 x 2893 px).
- The rear and front tyre silhouettes were circle-fitted (sd < 1 px).
- The scale comes from the nominal tyre ODs: 0.72825 mm/px.
- Checks: the seat point comes out at 816 mm against a spec of 820, and the overall length at 2.145 m against a spec of 2.160.

Full list: `references/sideview-2025-P90579160-points.json`.

| Point | x [m] | y [m] | ± [m] | Note |
|---|---|---|---|---|
| rear axle | 0.000 | 0.315 | 0.005 | circle fit |
| front axle | 1.531 | 0.299 | 0.020 | wheelbase 1531 (spec 1535) |
| front tyre front | 1.829 | 0.299 | 0.023 | |
| rear tyre rear | -0.316 | 0.315 | 0.008 | |
| swingarm pivot (est.) | 0.590 | 0.353 | 0.020 | boss inside the footrest plate |
| silencer end-cap outlet centre (RH) | 0.040 | 0.411 | 0.022 | outlet faces rearward |
| silencer body rear-upper corner | 0.120 | 0.444 | 0.016 | |
| silencer body front-lower | 0.543 | 0.160 | 0.020 | joins the under-engine box |
| under-engine pre-silencer / catalyst box | 0.747 … 1.002 | 0.193 | 0.025 | silver box under the crankcase |
| header lowest bend | 1.155 | 0.226 | 0.022 | headers turn rearward |
| header vertical run, top visible | 1.184 | 0.441 | 0.026 | ports at the front of the head |
| clutch cover centre (RH) | 0.805 | 0.382 | 0.019 | round cover with BMW logo |
| water-pump cover (RH) | 0.987 | 0.353 | 0.021 | |
| seat lowest top surface | 0.514 | 0.816 | 0.016 | |
| tank-cover top | 0.783 | 1.012 | 0.019 | |
| hand-guard end | 0.718 | 1.089 | 0.022 | |
| mirror top | 0.779 | 1.318 | 0.019 | |
| windscreen top (low position) | 1.256 | 1.355 | 0.023 | 2020-24: height 1320-1420 over the screen |
| fairing nose | 1.519 | 0.827 | 0.026 | |
| front fender tip | 1.621 | 0.491 | 0.031 | |
| tail tip | -0.244 | 0.856 | 0.017 | |
| plate-holder bottom | -0.280 | 0.714 | 0.017 | |

**Sides and layout** (OEM general views; `pages/rm0623-genview-024..027.png`, `pages/rm0326-genview-*.png`):

- **Left:** the chain and chain guard. The oil filler and dipstick are on the left crankcase. The power socket is left of the tank.
- **Right:** the exhaust silencer, the rear brake (disc and caliper on the right) and the clutch cover.
- The cylinders are inclined forward (in-line twin, crank across the frame). The intake is at the rear of the head, under the tank cover: the airbox has two snorkels, left and right. The exhaust is at the front.
- The radiator is in front of the engine. The radiator trim and grille covers on both sides are the contrasting painted parts.

A 2020-24 calibration is possible from P90373128 (Racing Red RH profile) and P90373138 (Light White RH profile) in `raw/press-fullres/`; it has not been done. The geometry is very close; the fork, wheels and hand guards differ.

## 3. Major parts (FICHE / OEM)

- **Engine (fiche 11):**
  - Main bearing journal Ø38 (shells D38X2); big-end Ø42 (D42X1.5); con-rod bolts M9x1x47.
  - Two balance shafts with Ø24 bearings; piston rings D86; gudgeon pin D19x11x48.
  - Timing chain, two camshafts, cam followers. 4 intake and 4 exhaust valves; valve heads 33.5 / 27.2 mm (PK2019).
  - Crankshaft 11 21 1 541 097 (same P/N in both catalogues).
- **Intake:** one throttle housing assembly with 2 x 48 mm throttles and 2 injectors; 2 intake manifolds; airbox with flat filter; clamps D=61 mm.
- **Exhaust (fiche 18_1765, 20 rows):**
  - One-piece manifold (headers + collector + pre-silencer/cat, EU5).
  - Two oxygen sensors (cables 625 / 500 mm).
  - Rear silencer with an end cap and a cover; joint clamp D=53 mm.
- **Drive:** chain with 122 links (M Endurance chain 122GL optional; part of the Comfort Package from MY2027), 17/44 sprockets, cush hub.
- **Wheels 2025:** fiche 36_2476 / 36_2480 list "Cast wheel, black" and "Cast wheel, Racing Red" (Sport). The rear wheel nut is M24x1.5 and the rear spacer bush 137.7x28.5.
- **Fork:** fiche 31_1865 / 31_1410 list fork tubes in black or gold (gold = Style Sport 2020-22). ESA rear strut 33 54 8 394 309 vs standard 33 54 8 394 307.
- **Diagrams:** each assembly in `parts.json` points to its fiche image in `fiche/<catalogue>/<id>.jpg`.
  - 2020-24: 283 diagrams. 2025+: see parts.json totals.

## 4. Engine sound model (what makes it sound like an F 900)

| Parameter | Value | Tag / source |
|---|---|---|
| Layout | in-line (parallel) twin, 895 cc, 86 x 77 mm, water-cooled, DOHC 8 valves, dry sump | OEM RM |
| Crank | crankpins offset by 90° ("270° crank"), firing interval 270°/450° — "similar to that of a 90-degree V2" | OEM PK2019 p.9, PK2024 |
| Balance | two balance shafts, in front of and behind the crank | OEM PK2019 |
| Compression | 13.1:1, forged pistons | OEM |
| Idle | 1250 ± 50 rpm → cycle frequency 10.4 Hz, firing gaps 36 / 60 ms | OEM + DER |
| Limiter | 9000 rpm (2020-24); 9250 rpm (2025+). At 9000: 75 Hz cycle frequency, 150 Hz mean firing frequency, gaps 5.0 / 8.3 ms | OEM + DER |
| Valve timing | **not published** (no BMW repair manual is public). The 2025 exhaust camshaft P/N changed | gap |
| Intake | 2 x 48 mm ride-by-wire throttle bodies, shared airbox under the tank, two side snorkels | OEM + FICHE |
| Exhaust | 2-into-1: headers 2 x ~42 mm OD, ~650 mm long to the under-engine pre-silencer/cat box (~255 mm), link to an underfloor RH silencer ~510 mm long; outlet ~50 mm at x≈0.04, y≈0.41 | FICHE + PHOTO/EST, `references/sound/EXHAUSTS.json` |
| Stock noise | 92 dB(A) stationary, 77 dB(A) drive-by (secondary database) | unverified |
| Power / torque curve | 14-point table 3000-9250 rpm, digitised from the BMW chart (peak 76.9 kW @ 8440, 92.0 Nm @ 6500) | DER, `references/power-torque-presskit2019-digitised.json` |
| Gearing | primary 1.821. Gears 2.833 / 2.067 / 1.600 / 1.308 / 1.103 / 0.968. Final 44/17 = 2.588. Overall 13.35 / 9.74 / 7.54 / 6.17 / 5.20 / 4.56 | OEM + DER |
| Road speed | 8.6 / 11.8 / 15.3 / 18.7 / 22.2 / 25.2 km/h per 1000 rpm (±3 %) | DER |

**Pulse-comb fingerprint (DER):**

- Two equal pulses 270° apart in a 720° cycle give these relative amplitudes for cycle harmonics k1…k8: 0.77, 1.41, 1.85, **0**, 1.85, 1.41, 0.77, 2.00.
- Engine order = k/2. So the 2nd engine order (k4) cancels, while the half orders (k1, k3, k5, k7) are strong.
- A 360° twin has only the even k.
- This matches the measured recordings (`references/sound/RECORDINGS.json`):
  - 270° twins have odd/even energy ratios of −9 to +5 dB. The best example is CFMOTO 450MT fs-881965 at +5.3 dB, with k5 = 0 dB, k7 = −0.2 dB and k4 = −14.5 dB.
  - F 800 GS 360° twins sit at −24 to −26 dB.
- **No freely licensed F 900 R/XR or F 750/850 GS recording exists.** The 853/895 cc engines share the same 270/450 firing.
  - Use fs-881965 and fs-544617 (Interceptor 650, 96 kHz) as rhythm references.
  - Use fs-641223 (F 800 GS) as the "wrong" contrast.

## 5. Still estimated (handle with care)

- **Exhaust pipe diameters and lengths, silencer section and volume.** No BMW drawing is public, so these are EST from the photo.
- **Swingarm pivot location.** PHOTO ±20 mm; it is hidden behind the footrest plate.
- **Head angle and wheelbase.** The BMW figures conflict (see §1).
- **Valve timing, valve lift, airbox volume, cam profiles.** Unpublished.
- **Paint colours.** The sRGB values in colours.json are photo samples, not paint data.
- **Chain pitch.** 525 is assumed and is not stated in the public documents.
