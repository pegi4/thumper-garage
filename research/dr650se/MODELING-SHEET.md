# Suzuki DR650SE / DR650S modelling sheet (1996-2026, SP46A)

**Coordinate system (project):** metres; +X forward; +Y up; +Z toward the rider's right. Ground plane is y = 0. The rear axle centre is at x = 0, on the bike centreplane z = 0.

**Load state:** unladen, standard (not low-seat) suspension, rear axle at mid chain adjustment.

**Basis codes** in the tables below:
- **SM**: Suzuki service manual, page cited.
- **PC**: Suzuki parts catalogue (M1 2021, K6 2005, K7-L0 2010).
- **BR**: Suzuki USA brochure.
- **AM**: aftermarket maker's published spec.
- **D**: derived by calculation, shown below.
- **E-photo**: estimated from the scaled 2026 brochure side view.
- **E**: estimated, no source.

All values are also in `dimensions.json` with full source records and `verified` flags.

## 0. Year variants that change geometry
| Item | 1996-2001 | 2002-2023 | 2024-2026 |
|---|---|---|---|
| Overall height (excl. mirrors) | 1.205 (SM 1-7) | 1.195 (SM 11-2) | 1.195 (BR2026) |
| Low-seat option (factory kit) | seat −0.040, wheelbase 1.475, ground clearance 0.225, overall height −0.040 (SM 1-7, 5-47) | same | same (BR2026 "short side stand kit") |
| Long rear fender (E-17/18/22/28 markets) | overall length 2.345 instead of 2.255 | same | – |
| Body-colour parts | see `colours.json` | | 2024+: colours and graphics only. No geometry change found (brochures and press only, no 2024+ manual) |

## 1. Primary dimensions (SM 1-7/1-8, 11-2, 12-2; same in BR2026)
| Quantity | Value | Basis |
|---|---|---|
| Wheelbase | 1.490 m | SM |
| Overall length | 2.255 m (2.345 long-fender markets) | SM |
| Overall width | 0.865 m (across handlebar/lever ends) | SM |
| Overall height | 1.195 m (excludes mirrors; mirror tops ~1.382) | SM; mirrors E-photo |
| Seat height | 0.885 m | SM |
| Ground clearance | 0.265 m | SM |
| Caster / trail | 28.5° (28°30') / 0.111 m | SM 1-8 |
| Steering lock | 43° each side; turning radius 2.5 m | SM 1-8 |
| Fork stroke / rear wheel travel | 0.260 / 0.260 m | SM 7-34/7-35 |
| Front tyre | 90/90-21 54S TT; Bridgestone TW41; OD 0.6985, tread width 0.0914 | SM; AM (Bridgestone data) |
| Rear tyre | 120/90-17 64S TT; Bridgestone TW42; OD 0.6477, tread width 0.1245 | SM; AM |
| Dry / curb mass | 147 kg / 166 kg | SM |

## 2. Key chassis coordinates (side view, z = 0 unless stated)

### Derivation
1. **Axles.** Rear axle y = R_rear = 0.6477/2 = 0.324. Front axle: x = wheelbase = 1.490, y = R_front = 0.6985/2 = 0.349. The photo check gives rear 0.321 and front 0.347.
2. **Steering axis.** Trail is measured on the ground from the front contact point (x = 1.490), so the axis meets the ground at x = 1.490 + 0.111 = **1.601**. Its direction is (−sin 28.5°, cos 28.5°) = (−0.4772, 0.8788), so x_axis(y) = 1.601 − 0.5430·y.
3. **Total fork offset** (perpendicular distance from the axle to the steering axis) = R_f·sin c − t·cos c = 0.34925·0.4772 − 0.111·0.8788 = **0.0691 m**. This is the triple-clamp offset plus any axle lead in the slider; the sources do not separate the two.

   The fork-tube axes are parallel to the steering axis and run through the front axle: x_fork(y) = 1.6796 − 0.5430·y. That line is 0.0786 m ahead of the steering axis horizontally.
4. **Countershaft.** With 15T/42T sprockets (PC) and a 110-link 525 chain (pitch 15.875 mm):
   - L = 2C + π(D1+D2)/2 + (D2−D1)²/(4C), with D1 = 0.07635 and D2 = 0.21243 (pitch diameters).
   - This gives a countershaft-to-rear-axle distance **C = 0.6427 m** (a few mm less once the 30-45 mm of slack is allowed for).
   - The countershaft height is estimated at y ≈ 0.40, which gives x = √(0.6427² − 0.076²) ≈ 0.638.
5. **Photo-scaled points.**
   - Source image: the 2026 US brochure side view, extracted to `pages/brochure2026-img/img-004.jpg`; the annotated version is `pages/dr650-sideview-2026-annotated.png`.
   - Method: a circle was fitted to each tyre silhouette. The scale is the wheelbase, 1490 mm over 407.47 px = 3.657 mm/px. The ground line is the common tangent under both tyres.
   - Checks: fitted tyre ODs are within 1% of Bridgestone data, and overall length is 2.271 (SM: 2.255).
   - Bias: this bike is unladen and topped out, so the seat and underside read about 15-20 mm high. SM values override where both exist.

### Coordinates
| Point | x | y | z | Basis / ± |
|---|---|---|---|---|
| Rear tyre contact | 0.000 | 0.000 | 0 | – |
| Rear axle centre | 0.000 | 0.324 | 0 | SM + AM |
| Front axle centre | 1.490 | 0.349 | 0 | SM + AM |
| Front tyre contact | 1.490 | 0.000 | 0 | SM |
| Front tyre, front-most point (bike front extreme) | 1.839 | 0.349 | 0 | D (photo 1.838) |
| Rear-most point (licence-plate bracket, US) | −0.416 | ~0.85 | 0 | D: 1.839 − 2.255. Long fender: −0.506 |
| Steering axis at ground | 1.601 | 0.000 | 0 | D |
| Steering axis direction (unit) | −0.4772 | 0.8788 | 0 | SM caster |
| Top of upper triple clamp (on steering axis) | 1.011 | 1.086 | 0 | y E-photo ±0.03; x on axis |
| Lower triple clamp (on steering axis) | 1.092 | 0.937 | 0 | E: assumed 0.17 m below the upper clamp along the axis ±0.03 |
| Head tube (frame) | from (1.085, 0.950) to (1.026, 1.060) | | 0 | E (spans between the clamps) |
| Fork tube top (each leg) | 1.090 | 1.086 | ±0.100 | D (x); z is E (spacing unknown, assumed 0.200 c-c) |
| Fork leg length, axle to tube top along axis | 0.839 | | | E-photo ±0.035 |
| Swingarm pivot | 0.529 | 0.441 | 0 | E-photo ±0.015 (frame pivot plugs 43585/43595-32E00 visible) |
| Swingarm length, pivot to axle | 0.542 (angle 12.5°, rising to the front) | | | E-photo ±0.015. Consistent with C = 0.643 (countershaft ~0.10 ahead of pivot) |
| Countershaft (front sprocket) centre | 0.638 | 0.400 | LH (≈ −0.08, E) | D (C) + E (y) |
| Rider footpeg centre | 0.489 | 0.338 | ±0.17 (E) | E-photo ±0.025 |
| Brake pedal top | 5 mm below footrest top face | | RH | SM 2-11 |
| Handlebar grip end (incl. bar-end weight) | 0.884 | 1.144 | ±0.4325 | x,y E-photo ±0.02; z = overall width / 2 (SM) |
| Seat, lowest point of top surface | 0.507 | 0.885 | 0 | x E-photo; y SM (photo 0.905) |
| Seat rear end (top) / front end at tank | 0.050, 0.94 / 0.771, 1.02 | | 0 | E-photo, shifted −0.02 |
| Fuel tank top at filler cap | 0.826 | 1.067 | 0 | E-photo ±0.015 |
| Headlamp housing top / front edge | 1.082, 1.210 / 1.264, 1.090 | | 0 | E-photo ±0.02 |
| Mirror tops | 0.946 | 1.382 | ±~0.30 (E) | E-photo |
| Front fender tip | 1.696 | 0.788 | 0 | E-photo ±0.015 |
| Tail lamp centre | −0.304 | 0.983 | 0 | E-photo |
| Cylinder-head cover top | 0.855 | 0.763 | 0 | E-photo ±0.02 |
| Crankshaft axis (approx.) | 0.82 | 0.40 | – | E (under the cylinder, ahead of the clutch) ±0.03 |
| Crankcase extent, x | 0.544 → 0.975 | bottom 0.273 | | E-photo ±0.02 |
| Lowest point (frame cradle / skid plate) | 0.62 | 0.265 | 0 | SM y; x E-photo |
| Clutch cover centre (RH) | 0.679 | 0.452 | RH | E-photo |
| Exhaust header, front low bend (RH) | 0.975 | 0.398 | RH | E-photo |
| Muffler axis rear end → front end (RH) | (−0.290, 0.848) → (0.032, 0.761) | | RH (≈ +0.15, E) | E-photo ±0.02 |
| Rear shock: lower eye / upper eye | (0.47, 0.34) / (0.55, 0.79) | | 0 | E (placed to satisfy 0.456 eye-to-eye; hidden behind side cover) ±0.04 |

**Sides of the bike** (catalogue part names, SM figures, photo):
- Front brake disc and caliper: **LH** ("CALIPER ASSY, FRONT LH").
- Rear disc, caliper, brake pedal and rear master cylinder: **RH** (rear disc visible in the RH photo).
- Drive chain and both sprockets, gear-shift lever, side stand, generator (magneto) cover: **LH**.
- Exhaust and muffler, clutch cover: **RH**.

## 3. Major parts: key dimensions
| Part (fiche) | Key dimensions | Basis |
|---|---|---|
| Frame 41100-32E50-YPT (401A) | Steel semi-double cradle: single front downtube splitting into twin cradle rails under the engine, large backbone, welded rear subframe. Engine through-bolts 2 × 235 mm long (so the lower frame outer width is ≈ 0.215-0.22, D), plus bolts of 53/55, 100 and 130 mm. Spacers 27 and 65 mm. Front engine plates 41911-32E00, upper plates 41991-32E00. Colour Met. Thunder Gray No.2 (YPT) 2010+, Flint Gray (YU8) 2007-09 | SM 3-6; PC |
| Front fork (521A) | KYB conventional, 43 mm inner tube OD. Seal 43×55×10.5, so the slider bore is ≈ 55 and slider OD ≈ 0.060 (E). Stroke 0.260. Spring free-length limit 0.548. Oil 565 ml #10, level 164 mm. Rubber gaiters | SM 7-34/35; AM |
| Steering stem (524A) | Stem head washer 24.5×34×1.6. 2 steering bearings 09265-30035. Total offset 0.0691 (D) | PC; D |
| Front wheel (530A) | Rim 21×1.85 (bead Ø 0.5334, width 0.047). Hub bearings 2 × 6003 (17×35×10). LH seal 23×35×6. Axle torque 65 N·m | SM; PC; D |
| Front brake disc (530A/535A) | OD 0.290, ID 0.121, thickness 0.004 (limit 3.5 mm), 6 × M8×20 bolts on PCD 0.142. Floating stainless | BR; AM (Stopp); SM |
| Front caliper (535A) | 2-piston sliding, bore 27.000-27.050. Pads 94×34×7 mm (EBC FA185) | SM 7-34; PC fiche; AM |
| Rear wheel (550A) | Rim 17×MT2.50 (bead Ø 0.4318, width 0.0635). Hub bearings 2 × 6204 (20×47×14). Sprocket drum bearing 6205 (25×52×15). Seals 26×47×5 and 34×52×6. 6 cush rubbers | SM; PC; D |
| Rear sprocket (550A) | 42T (41T some markets), pitch Ø 0.2124, OD ≈ 0.2214, centre bore 0.136, PCD 0.156, 6 × 8.5 mm holes, bolts M8×30.5 | PC; AM (JT); D |
| Front sprocket (206A) | 15T, pitch Ø 0.0764, OD ≈ 0.0842, spline 25/21 mm, thickness 10 mm | PC; AM (JT); D |
| Chain | DID 525 (V9 1996-2000 and 2009; V8 2001-08; V11 2020), 110 links, pitch 15.875, inner width 7.94, roller Ø 10.16 | SM; OM2020; D |
| Rear brake disc (550A) | OD 0.240, thickness 0.0045 (limit 4.0), 4 × M8×20 bolts. ID 0.118 **unverified** | BR; SM; PC |
| Rear caliper (555A) | 1-piston sliding, bore 30.23-30.28. Pads 62×41×9 mm (EBC FA152) | SM; PC fiche; AM |
| Swingarm 61000-32E30 (541A) | Silver aluminium box-section beams ≈ 0.062 tall (E-photo). Pivot bearings 2 × 20×27×23.5 + 2 × 22×29×30 needle, centre spacer 61282-32E00. Rear axle 64711-08D00. Length ≈ 0.542 (E-photo) | PC; E |
| Rear cushion linkage (543A) | Lever bearings 20×27×30, 21×27×20 (×2), 17×24×20. Bolts 12×65, 14×109, 14×112. Spacers 12×20×34, 15×21×74, 10×17×30, 14×20×74 | PC (K6 H-9) |
| Rear shock | KYB piggyback, aluminium body. Eye-to-eye 0.456, stroke 0.123, shaft 14 mm, body ID 40 mm. Spring set length 0.2475 (range 0.2385-0.2535). Mount bolts M10×48 | AM (Teknik stock data); SM 5-46; PC |
| Engine (101A-212A) | SOHC 4-valve, twin plug, air/oil cooled. Bore 100 × stroke 82 mm, 644 cc. Valves IN 33 / EX 28 mm, stems 5.5 mm. Piston pin 23 mm. Crank web-to-web 71 mm, conrod big-end width 25 mm. Cam chain 120 links, cam sprocket 38T. Overall envelope (E-photo): x 0.544-0.975, y 0.273-0.763 | SM 7-28..7-31; PC; E-photo |
| Carburettor (130A) | Mikuni BST40SS, 40 mm bore | SM 7-32 |
| Exhaust (163A) | Pipe 14150-32E20 (header), muffler body 14310-32E21, heat covers 14180-32E00 / 14186-32E00. **Diameters not documented**; header OD ≈ 0.038-0.042 (E-photo), muffler body height ≈ 0.12-0.14 with shield (E-photo) | PC; E |
| Fuel tank (420A) | 13.0 L (12.0 L California; BR2026 says 12.0 L for the US 2026), reserve 3.0 L. Top ≈ y 1.067; spans x ≈ 0.77-1.05 (E-photo). Width not documented | SM; BR; E |
| Seat (505A) | Top surface from x 0.05 to 0.77; lowest point 0.885 at x ≈ 0.51. 6 cushions 40×20×15 | SM; PC; E-photo |
| Handlebar 56110-32E00-291 (462A) | Semi-gloss black (291) steel bar with bar-end balancers. Grip-end span ≈ 0.865. Bar Ø ≈ 22.2 mm (7/8 in, E). Rise and sweep not documented | SM; PC; E |
| Battery (310A) | YTX9-BS, 0.152 × 0.087 × 0.107, 3.1 kg | SM; AM |
| Lights | Headlight H4 60/55 W; tail/brake 5/21 W; turn signals 21 W | SM 7-33 |

## 4. Fiche diagrams to follow, per assembly
Primary source is the M1 (2021) diagrams `fiche/M1_<fig>_<code>_<name>.png`. The 2005 (K6) and 2007-10 (K7-L0) diagrams are `fiche/<code>_<name>_K6.png` and `fiche/<code>_<name>_K7-L0.png`; note that from B-4 onward the K7-L0 codes are shifted by one page. SM exploded views are in `pages/sm9609-p<pdf>_<page>_*.png`.

| Assembly | M1 2021 | K6 / K7-L0 | SM exploded view / page |
|---|---|---|---|
| Frame | `M1_401A_1-D-3_frame.png` | `E-2_frame_*`, `E-3_frame_*` | engine mounts `sm9609-p43_3-6` |
| Front fork | `M1_521A_1-E-2/1-E-3_front-fork-damper.png` | `H-3_front-damper_*` | `sm9609-p127_5-14_front-fork-exploded.png`, low-seat `p161_5-48` |
| Steering stem / triple clamps | `M1_524A_1-E-4_steering-stem.png` | `H-4_steering-stem_*` | `sm9609-p133_5-20_steering-exploded.png` |
| Front wheel | `M1_530A_1-E-5_front-wheel.png` | `H-5_front-wheel_K6`, `H-6_front-wheel_K7-L0` | `sm9609-p115_5-2_front-wheel-exploded.png` |
| Front caliper / master cylinder | `M1_535A_1-E-6`, `M1_537A_1-E-7` | `H-6_front-caliper_K6` / `H-7_*_K7-L0` | `p119_5-6`, `p124_5-11` |
| Swingarm | `M1_541A_1-E-8_rear-swingingarm.png` | `H-8_rear-swinging-arm_*` | `sm9609-p152_5-39_rear-swingarm-suspension-exploded.png` |
| Rear linkage / shock | `M1_543A_1-E-9_rear-cushion-lever.png` | `H-9_rear-cushion-lever_*` | `p158_5-45`, `p166_5-53_rear-shock-exploded`, `p159_5-46` |
| Rear wheel / sprocket | `M1_550A_1-E-10_rear-wheel.png` | `H-10_rear-wheel_K6`, `H-10/H-11_*_K7-L0` | `sm9609-p140_5-27_rear-wheel-exploded.png` |
| Rear caliper / master cylinder / pedal | `M1_555A_1-E-11`, `M1_558A_1-E-12` | `H-11/H-12_*` | `p146_5-33_rear-brake-exploded.png` |
| Footrests / side stand | `M1_415A_1-D-5`, `M1_407A_1-D-4` | `E-5/E-6_footrest_*`, `E-4_stand-rear-brake_*` | `p170_5-57_side-stand.png`, `p222_7-21` |
| Handlebar / levers / switches | `M1_462A_1-D-11`, `M1_468A`, `M1_469A`, `M1_355A` | `G-3/G-4_handlebar_*`, `G-4..G-8_*lever*`, `D-11_handle-switch_*` | cable routing `p216_7-15`, `p217_7-16` |
| Fuel tank / cock | `M1_420A_1-D-7`, `M1_421A_1-D-8` | `F-2.._fuel-tank*`, `F-4/F-5_fuel-cock_*` | `p96..p98_4-1..4-3` |
| Seat | `M1_505A_1-D-16_seat.png` | `H-2_seat_*` | `p114_5-1_frame-cover-seat.png` |
| Side covers / frame covers | `M1_445A_1-D-9_frame-cover.png` | `F-5_frame-cover_K6`, `F-6/F-7_*_K7-L0` | `p114_5-1` |
| Headlamp housing / headlamp | `M1_451A_1-D-10`, `M1_333A_1-C-13` | `G-2/G-3_headlamp-housing_*`, `D-7_headlamp_*` | `p195_6-24` |
| Front & rear fenders, rear lamp, turn signals | `M1_451A` (front fender), `M1_474A_1-D-14`, `M1_339A`, `M1_334A` | `G-6_rear-fender_K6`, `D-8/D-9_*` | `p196_6-25` |
| Engine: head, cylinder, crankcase, covers | `M1_103A`, `M1_107A`, `M1_108A`, `M1_112A` | `B-3..B-7_*` | `p38_3-1`, `p63_3-26`, `p68_3-31` |
| Engine internals | `M1_120A`, `M1_122A`, `M1_124A`, `M1_126A`, `M1_127A`, `M1_201A`, `M1_206A`, `M1_212A`, `M1_170A` | `B-7..B-12`, `C-6`, `C-9..C-13` | `p71_3-34`, `p73_3-36`, `p80_3-43`, `p81_3-44`, `p86_3-49` |
| Carburettor / air cleaner | `M1_130A_1-B-13/14`, `M1_155A_1-B-15` | `C-2/C-3_carburetor_*`, `C-4_air-cleaner_*` | `p99_4-4`, hoses `p218_7-17`, `p219_7-18` |
| Exhaust | `M1_163A_1-B-16_muffler.png` | `C-5_muffler_*` | heat shield `p222_7-21` |
| Oil cooler / pipes | `M1_178A_1-C-3`, `M1_117A_1-B-7` | `C-7_oil-cooler_*`, `C-8_oil-pipe_*` | `p110..p112_4-15..4-17` |
| Electrical / wiring | `M1_312A`, `M1_350A`, `M1_310A`, `M1_301A`, `M1_303A`, `M1_330A` | `D-2..D-10_*` | wiring diagrams `p209..p212`, `p252`; routing `p213..p215`; component locations `p174_6-3` |

## 5. What is still estimated (handle with care)
The following values come only from the photo or from assumptions. They are good to about ±15-35 mm:
- swingarm pivot position and swingarm length
- head-tube position and length, and lower clamp position
- footpeg position
- shock mount positions
- engine envelope
- tank and seat shapes
- exhaust and muffler sizes

All lateral (Z) offsets except overall width are estimates:
- fork spacing
- chain line
- footpeg span
- muffler offset

See `VERIFICATION.md` §7.
