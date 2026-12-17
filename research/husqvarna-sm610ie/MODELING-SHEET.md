# Husqvarna SM 610 i.e. modelling sheet (MY2007-2009, 576 cc EFI supermoto)

**Coordinate system (project):** metres; +X forward; +Y up; +Z toward the rider's right. The ground plane is y = 0. The rear axle centre is at x = 0 on the bike centreplane z = 0.

**Load state:** unladen, standard suspension, rear axle at mid chain adjustment.

**Scope:** this is the SM 610 i.e. (Mikuni EFI, Euro 3, 2007-2009, Cagiva/MV Agusta-era Husqvarna). It is not the carburettor SM 610 S (Keihin FCR-MX 41, CDI, up to 2006) and not the later SMR/TE 630. The TE 610 i.e. shares the engine, frame and manual. Its numbers appear only where they help.

**Basis codes** in the tables below:
- **WM**: workshop manual 8000 A7918 (02-2007), page cited.
- **OM**: owner's manual (ManualsLib 1072625).
- **PC**: parts fiche, MY2009 = MY2008 (`parts.json`, `fiche/`).
- **BR**: 2008 brochure.
- **AM**: aftermarket maker's spec.
- **D**: derived by calculation, shown below.
- **E-photo**: estimated from the WM A.15 dimensioned photo (`pages/wm2007-A15-p025_dimensions.jpg`), which is scaled to the 1485 mm wheelbase.
- **E**: estimated, with no source.

All values are also in `dimensions.json`, with source records and `verified` flags.

## 0. Year variants that change geometry
| Item | MY2007 | MY2008-2009 |
|---|---|---|
| Frame | 8A00A7801 | 8A00B0844 (new part number; the geometry figures in WM/OM are unchanged) (PC) |
| Handlebar | with crossbar | Tommaselli tapered bar, no crossbar, new risers on the top clamp (factory page 2008; PC 80B0A3612) |
| Seat | 3 colour variants (blue/grey/black) | single seat 8000B0899 (PC) |
| Fork internals / steering stem | 2007 parts | new part numbers (PC `yearDifferences`) |
| Bodywork shapes | same base part numbers for SM GREY parts in both years. Colour variants differ (`colours.json`) | |
| Graphics | black-white-red, gray, yellow-blue | red/white (BLACK/WHITE/RED kit), dark grey (BLACK kit) |

The 2008 and 2009 fiches are identical part for part. No OEM evidence was found for a 2010 SM 610 i.e.

## 1. Primary dimensions (WM A.15 photo dimensions + OM spec table)
| Quantity | Value | Basis |
|---|---|---|
| Wheelbase | 1.485 m | WM A.15, OM |
| Overall length | 2.080 m | WM, OM |
| Overall width (handlebar) | 0.820 m | WM, OM |
| Overall height (mirror/bar top) | 1.190 m | WM, OM |
| Seat height | 0.910 m | WM, OM, BR |
| Ground clearance | 0.245 m | WM, OM |
| Rake / trail | 27° / 0.070 m (bare frame check: 29°) | WM A.9, Y.4 |
| Steering lock | 39° each side | WM A.9 |
| Fork travel / rear wheel travel | 0.250 / 0.290 m | WM A.9 |
| Fork | Marzocchi USD, 45 mm stanchions, leading axle | WM A.9 |
| Front tyre / rim | 120/70-17 on 3.50x17 Sanremo alloy rim, OD 0.5998 (nominal) | WM; D |
| Rear tyre / rim | 150/60-17 on 4.25x17 Sanremo alloy rim, OD 0.6118 (nominal) | WM; D |
| Front brake | Ø320 floating drilled disc, fixed caliper | WM A.9 |
| Rear brake | Ø220 floating disc, floating caliper (BR 2008 says 240) | WM A.9 |
| Mass | 142.5 kg (WM: kerb without fuel; OM: "dry") | WM A.15 |
| Fuel tank | 12.5 l incl. 3.6 l reserve | WM A.16 |

## 2. Key chassis coordinates (side view, z = 0 unless stated)

### Derivation
1. **Axles.** Rear axle y = R_rear = 0.6118/2 = **0.306**. Front axle: x = 1.485, y = R_front = 0.5998/2 = **0.300**. The photo check gives 0.301 for both.
2. **Steering axis.**
   - Trail is measured on the ground, so the axis meets the ground at x = 1.485 + 0.070 = **1.555**.
   - Direction: (−sin 27°, cos 27°) = (−0.4540, 0.8910), so x_axis(y) = 1.555 − 0.5095·y.
3. **Total fork offset** = R_f·sin c − t·cos c = 0.2999·0.4540 − 0.070·0.8910 = **0.0738 m**. This is the triple-clamp offset plus the leading-axle offset; the sources do not separate the two.
   - The fork-tube axes run through the front axle parallel to the steering axis: x_fork(y) = 1.6378 − 0.5095·y.
   - The photo shows the fork at about 29° (E-photo), within 2° of the 27° figure.
4. **Countershaft.**
   - Inputs: 15T/45T sprockets (WM A.7) and a 112-link 520 chain (pitch 15.875 mm).
   - Chain-length formula: L = 2C + π(D1+D2)/2 + (D2−D1)²/(4C), with D1 = 0.07636 and D2 = 0.22758 (pitch diameters).
   - This gives C = **0.646 m**, countershaft to rear axle. Slack reduces it by a few mm.
   - The countershaft height was not measured; at an assumed y ≈ 0.45 (E), x ≈ 0.630.
   - The fiche also lists 43T and 44T SM sprockets. With 44T, C rises by about 4 mm.
5. **Swing-arm pivot.**
   - The pivot is the origin of the factory frame-check table (WM Y.5).
   - The photo puts the pivot at about x 0.53-0.56, y 0.49-0.52 (E-photo).
   - Cross-check: frame point F (X −488, Y +556.9; X is positive rearward in that table) is drawn at the head tube. If F lies on the steering axis, a pivot height of 0.50 gives a pivot x of 0.528. The swing-arm length is then about **0.56-0.60 m**.
6. **Photo method.**
   - Source: the WM A.15 photo, original 950x1370 px, scaled 3x around the SM.
   - Scale: 1.470 mm per zoom px from the 1485 mm wheelbase; the ground line is the tyre tangent.
   - Checks: the 910 mm seat line falls on the dimension line, and the handlebar is 3% high.
   - Error: about ±0.02-0.03 m, from perspective and an inconsistent dimension-line scale (the length line reads 4% long).
   - The photo shows the 2007 red/black/white bike. It is a **horizontally mirrored left-side photo**: it faces right but shows the silencer and the chain. Use it for x/y only, never for sides.

### Coordinates
| Point | x | y | z | Basis |
|---|---|---|---|---|
| Rear axle | 0.000 | 0.306 | 0 | D (photo 0.301) |
| Front axle | 1.485 | 0.300 | 0 | WM; D |
| Steering axis at ground | 1.555 | 0 | 0 | D |
| Steering axis at y = 1.05 (top-clamp height) | 1.020 | 1.050 | 0 | D |
| Top clamp / steering head top (photo) | 1.05 | 1.08 | 0 | E-photo |
| Handlebar grip ends | 0.98 | 1.19 | ±0.41 | E-photo; width 0.820 (WM) |
| Seat, lowest point (official seat height) | ~0.55 | 0.910 | 0 | WM; x E-photo |
| Seat top rear / front at tank | 0.18 / 0.80 | 0.95 / 0.96 | 0 | E-photo |
| Radiator shroud front edge | 1.17 | 0.875 | ±0.17 (E) | E-photo |
| Headlamp mask centre | 1.235 | 1.036 | 0 | E-photo |
| Front fender tip | 1.64 | 0.83 | 0 | E-photo |
| Tail light / rear fender tip | −0.23 | 0.975 | 0 | E-photo |
| Number-plate holder lower edge | −0.36 | 0.75 | 0 | E-photo |
| Swing-arm pivot | 0.53 ± 0.03 | 0.50 ± 0.03 | 0 | E-photo + frame table |
| Countershaft sprocket | ~0.63 | ~0.45 | −0.07 (E, chain LEFT) | D + E |
| Crankcase lowest point | 0.82 | 0.27 | 0 | E-photo (WM ground clearance 0.245 at another point) |
| Left footpeg | 0.58 | 0.36 | −0.17 (E) | E-photo |
| Silencer outlet (centre) | −0.12 | 0.875 | −0.15 (E, LEFT) | E-photo |
| Silencer inlet (centre) | 0.375 | 0.625 | −0.13 (E, LEFT) | E-photo |

### Frame-check table (WM Y.4-Y.5)
- Origin: swing-arm pivot axis.
- Axes: X positive **rearward**, Y up, in mm.
- To convert to project coordinates: x = x_pivot − X/1000, y = y_pivot + Y/1000.

| Pt | X | Y | Drawing location (from figure, `pages/wm2007-p477.jpg`) |
|---|---|---|---|
| A | −136 | −85 | lower cradle, engine rear-lower mount |
| B | −373.6 | +25 | lower cradle, front-lower engine mount |
| C | −320.2 | +396.9 | engine upper mount under main tube |
| D | −354.6 | +407.4 | engine upper mount under main tube |
| E | −319.6 | +453.7 | main tube bracket |
| F | −488 | +556.9 | head-tube area (29° label) |
| G | −633 | +398.3 | head-tube area (arrow to tube) |
| H | −18.7 | +352.1 | rear-subframe upper mount |
| I | +95 | +349.5 | rear-subframe / shock top area |
| L | +8 | +81 | lower shock / linkage area near pivot |
| M | −403.3 | +522.2 | top tube near head |
| N | +479.7 (printed) | +545.9 | head-tube top. The sign is almost certainly a misprint; use **−479.7** (`likelyIntendedValue` in dimensions.json) |

The point identities are read from a small perspective drawing, so they are uncertain. Use the X/Y numbers only together with the drawing.

## 3. Sides and layout (for mirroring decisions)
| Item | Side | Basis |
|---|---|---|
| Final drive chain, countershaft sprocket, sprocket cover | LEFT | WM X.8 ("drive sprocket cover ... L.H. crankcase"); BR img-014 |
| Side stand | LEFT | BR img-014 |
| Gear lever, clutch lever (cable) | LEFT | WM A.6; usual layout (E) |
| Rear brake pedal, rear master cylinder (pump) | RIGHT | WM A.9 ("pedal and pump on the right side of the vehicle") |
| Front brake lever + master cylinder | RIGHT handlebar | WM A.9 |
| Front disc + caliper (Brembo radial, behind the fork leg) | **LEFT** (high confidence) | WM Y.12 (pdf 485): the axle goes in from the right, the clamp screw (3) is on the left fork leg, and the SM photo shows the disc and caliper on that leg; BR img-011 (faces left, lettering not mirrored) |
| Exhaust | 2 exhaust ports → 2 front pipes (LH 8000A5251 / RH 8000A5252) → central Y pipe with O2 sensor → **single high silencer, LEFT** (high confidence, verify pass) | WM E.8 photo (pdf 103); WM D.15 photo (pdf 75) captioned "R.H. side panel", which shows no silencer on the right; BR img-014; fiche diagram 051023. The right-facing photos (WM A.15, BR img-005) are **mirrored left-side images** (they show the silencer and the chain on the near side), so they cannot be used for side information |
| Intake | air box under seat → rubber duct → 42 mm throttle body → manifold on head (rear of cylinder) | PC; BR |
| Radiators | double radiator, one each side, behind the shrouds; electric fan | WM A.4 |
| Ignition/alternator cover | LEFT crankcase | WM X.3 ("Crankshaft L.H. seal ring plate", ignition cover); E |

## 4. Major parts: key dimensions
| Part | Dimension | Basis |
|---|---|---|
| Cylinder | bore 98, stroke 76.4, 576.28 cm³, CR 11:1 | WM A.4 |
| Valves | 4, 20°/20° to cylinder axis; guide OD 12, guide height 47 | WM A.4, G.15 |
| Piston pin | 24 mm | WM G.40 |
| Cam lobe height | in 33.410 / ex 33.198 | WM G.26 |
| Throttle body | Ø42 | BR (EN + DE) |
| Frame | single-beam round steel tubes splitting at the exhaust (closed double cradle), light-alloy rear subframe (OM: square-section alloy tubes) | WM A.9, Y.3; OM |
| Swing arm | light alloy, progressive linkage, Sachs shock (spring installed length 234.5-237.5) | WM A.9, D.33 |
| Main bearings / gearbox bearings | e.g. 85x45x19 crank ball bearings; full list under `cat.*` in `dimensions.json` | PC |
| Chain | 520 O-ring, 112 links (SM), 1.778 m | WM A.7; D |

## 5. Fiche diagrams to follow, per assembly (MY2008-09; `*_MY2007.jpg` for 2007)
| Assembly id | Title | SM rows / all rows | Diagram | changed vs 2007 |
|---|---|---|---|---|
| a_051021_body | BODY | 63/67 | `fiche/051021_body_MY2008-09.jpg` | yes |
| a_051005_cooling_system | COOLING SYSTEM | 42/42 | `fiche/051005_cooling-system_MY2008-09.jpg` |  |
| a_051008_crankcase_cover | CRANKCASE COVER | 21/21 | `fiche/051008_crankcase-cover_MY2008-09.jpg` |  |
| a_051006_crankcase_left | CRANKCASE, LEFT | 36/36 | `fiche/051006_crankcase-left_MY2008-09.jpg` |  |
| a_051007_crankcase_right | CRANKCASE, RIGHT | 21/21 | `fiche/051007_crankcase-right_MY2008-09.jpg` |  |
| a_051004_crankshaft_piston | PISTON | 20/20 | `fiche/051004_crankshaft-piston_MY2008-09.jpg` |  |
| a_051002_cylinder_head | HEAD | 63/63 | `fiche/051002_cylinder-head_MY2008-09.jpg` | yes |
| a_051023_exhaust_system | EXHAUST SYSTEM | 27/27 | `fiche/051023_exhaust-system_MY2008-09.jpg` |  |
| a_051032_filter_canister_usa | FILTER CANISTER USA | 15/15 | `fiche/051032_filter-canister-usa_MY2008-09.jpg` | yes |
| a_051015_frame | FRAME | 59/61 | `fiche/051015_frame_MY2008-09.jpg` | yes |
| a_051024_front_brake_system_sm610 | FRONT BRAKE SYSTEM SM610 | 24/24 | `fiche/051024_front-brake-system-sm610_MY2008-09.jpg` |  |
| a_05124a_front_brake_system_te610 | FRONT BRAKE SYSTEM TE610 | 0/30 | `fiche/05124A_front-brake-system-te610_MY2008-09.jpg` |  |
| a_051016_front_fork | FRONT FORK | 46/52 | `fiche/051016_front-fork_MY2008-09.jpg` | yes |
| a_051025_front_wheel_sm610 | FRONT WHEEL SM610 | 17/17 | `fiche/051025_front-wheel-sm610_MY2008-09.jpg` |  |
| a_05125a_front_wheel_te610 | FRONT WHEEL TE610 | 0/19 | `fiche/05125A_front-wheel-te610_MY2008-09.jpg` |  |
| a_051022_fuel_tank | FUEL TANK | 39/39 | `fiche/051022_fuel-tank_MY2008-09.jpg` | yes |
| a_051010_gear_change_mechanism | GEAR CHANGE MECHANISM | 32/32 | `fiche/051010_gear-change-mechanism_MY2008-09.jpg` |  |
| a_051031_graphic_sm610_black_white_red | GRAPHIC SM610 BLACK/WHITE/RED | 11/11 | `fiche/051031_graphic-sm610-black-white-red_MY2008-09.jpg` |  |
| a_051030_graphic_sm610_black | GRAPHIC SM610 BLACK | 9/9 | `fiche/051030_graphic-sm610-black_MY2008-09.jpg` |  |
| a_051029_graphic_te610_black_white_red | GRAPHIC TE610 BLACK/WHITE/RED | 0/11 | `fiche/051029_graphic-te610-black-white-red_MY2008-09.jpg` |  |
| a_051019_handlebar_controls | CONTROLS | 26/28 | `fiche/051019_handlebar-controls_MY2008-09.jpg` | yes |
| a_051014_intake | INTAKE | 15/15 | `fiche/051014_intake_MY2008-09.jpg` |  |
| a_051027_meter | METER | 17/19 | `fiche/051027_meter_MY2008-09.jpg` |  |
| a_051011_oil_pump_filter | FILTER | 39/39 | `fiche/051011_oil-pump-filter_MY2008-09.jpg` |  |
| a_051020_rear_brake_system | REAR BRAKE SYSTEM | 32/32 | `fiche/051020_rear-brake-system_MY2008-09.jpg` |  |
| a_05117a_rear_cushion_lever | REAR CUSHION LEVER | 21/21 | `fiche/05117A_rear-cushion-lever_MY2008-09.jpg` | yes |
| a_051018_rear_shock_absorber | REAR SHOCK ABSORBER | 26/29 | `fiche/051018_rear-shock-absorber_MY2008-09.jpg` |  |
| a_051026_rear_wheel | REAR WHEEL | 35/50 | `fiche/051026_rear-wheel_MY2008-09.jpg` |  |
| a_051012_starting_motor_generator | GENERATOR | 29/29 | `fiche/051012_starting-motor-generator_MY2008-09.jpg` |  |
| a_051017_swing_arm | SWING ARM | 35/35 | `fiche/051017_swing-arm_MY2008-09.jpg` |  |
| a_051013_throttle_body | THROTTLE BODY | 11/11 | `fiche/051013_throttle-body_MY2008-09.jpg` |  |
| a_051003_timing | TIMING | 28/28 | `fiche/051003_timing_MY2008-09.jpg` |  |
| a_051009_transmission | TRANSMISSION | 61/61 | `fiche/051009_transmission_MY2008-09.jpg` |  |
| a_051028_wiring_harness | WIRING HARNESS | 88/100 | `fiche/051028_wiring-harness_MY2008-09.jpg` | yes |
| a_051001_workshop_service_tools | WORKSHOP SERVICE TOOLS | 15/15 | `fiche/051001_workshop-service-tools_MY2008-09.jpg` | yes |

## 6. What is still estimated (handle with care)
- **Swing-arm pivot, countershaft, footpegs and silencer position.** These come from a photo or from assumptions (E-photo/E). The rear-set geometry is not published.
- **Silencer side and front caliper side.** Both are LEFT, resolved in the verify pass (see §3 and `VERIFICATION.md`). The WM A.15 photo used for the E-photo coordinates is mirrored. Its x/y values are still valid; its sides are not.
- **Not published anywhere public:**
  - header pipe diameters and lengths, silencer dimensions
  - cylinder inclination
  - con-rod length
  - valve head diameters and valve timing
- **Bodywork surfaces.** Shapes must follow the fiche diagrams (`fiche/051021_body`, `051022_fuel-tank`) and brochure photos (`references/brochure2008-sm-en/img-003/005/011/014`).
- **Frame-check table.** Point N has a suspicious sign. Point identities come from a small drawing.
