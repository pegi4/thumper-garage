# Yamaha XT600 2KF (UK 1988–89, colour 0036 WHITE / Fire Red frame / gold Daido rims): modelling sheet

Coordinate system (project standard): metres, **+X forward, +Y up, +Z to the rider's right**, ground at y = 0, rear axle at x = 0, bike centre plane at z = 0. The bike is upright, unladen, at static ride height, with no rider.

Status tags:
- **OEM**: Yamaha 2KF-SI1 service information or the 2KF EUR parts catalogue 272KF-300E2;
- **DER**: derived by calculation from OEM values (derivation shown);
- **EST**: estimate (engineering judgement or a typical value; ± tolerance given). Replace with a measurement when available.

Source abbreviations:
- **SI** = 2KF-SI1, cited as manual page / PDF page; the page images are `pages/2KF-SI1_ita_p-NN.png`, with NN the PDF page;
- **FC** = CMSNL fiche, page `fiche/2KF-EUR87-00NN_*.gif`;
- **3AJ** = 3AJ-SE1.

---

## 1. OEM anchor values (all verified on page images)

| Quantity | Value | Source |
|---|---|---|
| Wheelbase | 1.440 m | SI p.36 / PDF 41 |
| Overall length (UK) | 2.210 m (Germany/Scandinavia: 2.290) | SI p.36 |
| Overall width | 0.885 m | SI p.36 |
| Overall height | 1.230 m | SI p.36 |
| Seat height | 0.885 m | SI p.36 |
| Min. ground clearance | 0.265 m | SI p.36 |
| Caster (rake) | 27.25° from vertical | SI p.37 / PDF 42 |
| Trail | 0.109 m | SI p.37 |
| Front tyre | 3.00S21-4PR (Bridgestone TW25 / Dunlop K850A) | SI p.37 |
| Rear tyre | 4.60S18-4PR (TW26 / K850A) | SI p.37 |
| Front rim | 1.60×21 aluminium, Daido gold (94416-21449) | SI p.47; FC 0027 ref 08 |
| Rear rim | MT2.50×18 aluminium, Daido gold (94425-18450) | SI p.48; FC 0028 ref 16 |
| Front / rear wheel travel | 0.255 / 0.235 m | SI p.38, p.47 |
| Rear shock stroke | 0.082 m | SI p.47 |
| Front disc | Ø267 × 4.0 mm, single | SI p.48 / PDF 53 |
| Rear disc | Ø220 × 5.0 mm, single | SI p.48 |
| Chain | DAIDO 520VC, 102 links; sprockets 15T / 39T | SI p.37, p.48 |
| Engine | 595 cc, bore 95 × stroke 84 mm, forward-inclined single, SOHC 4-valve, dry sump | SI p.36 |
| Fuel tank | 13.0 L (reserve 2.0 L) | SI p.37 |
| Mass | 153 kg with oil and full fuel | SI p.36 |

## 2. Key chassis coordinates (side view, z = 0 unless stated)

| # | Point | x | y | z | Status | Derivation / note |
|---|---|---|---|---|---|---|
| P1 | Rear axle centre | 0.000 | 0.340 | 0 | DER/EST | y = rear tyre radius. 4.60-18 OD = 457.2 + 2·0.95·116.8 = **679 mm** (aspect ≈0.95 is an estimate; ±8 mm) |
| P2 | Rear tyre contact | 0.000 | 0.000 | 0 | DER | – |
| P3 | Front axle centre | 1.440 | 0.343 | 0 | OEM x / DER y | 3.00-21 OD = 533.4 + 2·76.2 = **686 mm** (nominal 100 % section; ±8 mm) |
| P4 | Front tyre contact | 1.440 | 0.000 | 0 | DER | – |
| P5 | Steering axis ∩ ground | 1.549 | 0.000 | 0 | DER | P4.x + trail 0.109 |
| u | Steering-axis unit vector (up) | −0.4579 | 0.8890 | 0 | OEM | (−sin 27.25°, cos 27.25°) |
| P6 | Head tube, lower bearing centre | 1.086 | 0.900 | 0 | EST (±0.03) | on the axis: x = 1.549 − tan(27.25°)·y |
| P7 | Head tube, upper bearing centre | 0.998 | 1.070 | 0 | EST (±0.03) | head tube ≈0.19 m long along the axis (EST) |
| – | Total fork offset (axle ⟂ steering axis) | 0.060 m | | | DER | offset = R_f·sin ε − trail·cos ε = 0.343·0.4579 − 0.109·0.8890 = **0.0601 m** |
| P8 | Fork-leg axis | through P3 | | z = ±0.0975 | DER / EST | legs parallel to u. Assumes the axle sits on the leg axis, so the triple-clamp offset is 0.060. Leg spacing 0.195 m is EST |
| P9 | Lower triple clamp, on leg axis | 1.147 | 0.912 | ±0.0975 | EST | P3 + 0.640·u |
| P10 | Upper triple clamp, on leg axis | 1.060 | 1.081 | ±0.0975 | EST | P3 + 0.830·u |
| P11 | Fork cap top (extended) | 1.051 | 1.099 | ±0.0975 | EST | axle-to-cap length 0.850 m (EST ±0.03) |
| P12 | Handlebar grip centres | ≈0.95 | ≈1.17 | ±0.36 | EST | Hand guards (brush guards 1LN-26141/2) set the overall width: outer extents z = ±0.4425 (OEM 0.885/2). Highest point y = 1.230 (OEM) is bar, guards or mirror top |
| P13 | Swingarm pivot | 0.543 | 0.430 | 0 | EST (±0.03) | see §3 |
| P14 | Countershaft (front sprocket) centre | 0.588 | 0.410 | ≈ −0.085 (chain on left) | DER/EST | \|P14 − P1\| = 0.592 m (DER from chain length) |
| P15 | Rear sprocket | 0.000 | 0.340 | ≈ −0.085 | EST z | 39T, PCD 197.3 mm (DER) |
| P16 | Front sprocket | P14 | | | DER | 15T, PCD 76.4 mm (DER) |
| P17 | Lowest point (engine protector / skid plate, Fire Red 2KF-W2147) | ≈0.75 | **0.265** | 0 | OEM y / EST x | ground clearance |
| P18 | Seat top, lowest point | ≈0.60 | **0.885** | 0 | OEM y / EST x | seat 2KF-24770, Chappy Red |
| P19 | Crankshaft centre | ≈0.70 | ≈0.44 | 0 | EST (±0.04) | ≈0.11 m ahead of and 0.03 m above the countershaft (typical for Yamaha singles) |
| P20 | Cylinder axis | from P19, tilted forward ≈15° | | | EST | SI: "Inclinato" (forward-inclined). Bore Ø95 OEM |
| P21 | Rear-most point (tail / plate) | ≈ −0.37 | | | DER/EST | front-most − rear-most = 2.210 (OEM). Tyres span −0.340 … 1.783 (2.123 m), leaving 0.087 m for the front fender tip and rear plate stay |
| P22 | Front-most point (front fender tip) | ≈1.84 | | | DER/EST | as above |
| P23 | Footpegs (rider) | ≈0.56 | ≈0.38 | ±0.20 | EST (±0.04) | rear-brake pedal top sits 5–10 mm below the footrest top (SI p.48) |

**Ride height:** the y values assume unladen static ride height. Unladen sag is small on this bike: the front fork has a single spring at 4.6 N/mm over the full 255 mm, and the rear spring is 100 N/mm.

## 3. Derivations

1. **Fork offset 60 mm.** Trail t = (R_f·sin ε − d)/cos ε, so d = R_f·sin ε − t·cos ε.
   - Inputs: ε = 27.25° and t = 109 mm (OEM), R_f = 343 mm (DER).
   - Result: d = 60 mm.
   - With R_f = 338–348 mm, d stays between 58 and 62 mm.
2. **Sprocket centre distance 592 mm.** The chain has L = 102 pitches (p = 15.875 mm), with N1 = 15 and N2 = 39.
   - Formula: L = 2C/p + (N1+N2)/2 + ((N2−N1)/2π)²·p/C.
   - This gives 2x² − 75x + 14.59 = 0, where x = C/p.
   - Result: x = 37.30, so **C = 592.2 mm**. This is at the axle position for the fitted chain, with nominal slack 30–40 mm (SI p.48).
3. **Swingarm length about 0.55 m (EST).** Assumptions:
   - the pivot sits 45 mm behind and 20 mm above the countershaft;
   - the pivot is at y = 0.43.

   From C = 0.592: swingarm length = **0.550 m**, sloping down to the rear at 9.5°.

   The mean wheel/shock leverage is 235/82 = **2.87** (DER). It is progressive through the relay arm 34L-2217A and the connecting rod 34L-2217F (FC 0021).
4. **Axle bodies.** Front axle Ø15 mm with M14×1.5 nut (110 Nm); rear axle Ø17 mm with M16×1.5 nut (90 Nm).
   - Bodies are derived from the hub bearings: 6202 ×2 front, 6203 ×2 plus 6304 in the rear sprocket clutch hub.
   - Torques: SI p.49.
5. **Tyre outer diameters.** Front 686 mm (DER nominal). Rear 679 mm (EST: 4.60-18 bias-ply, aspect about 0.95).
   - Visual sidewall heights: front about 76 mm, rear about 111 mm.

## 4. Major parts: key dimensions

| Part (part no., fiche) | Key dimensions | Status / source |
|---|---|---|
| Frame 2KF-21110-00-FH, Fire Red (FC 0018) | Steel tube, single downtube splitting into a double cradle under the engine ("Losanga/diamond" per SI); bolt-on engine stays (1VJ-21316 ×1 front, 34L-21315 ×2 upper); skid plate bolted under the cradle. Head angle 27.25°. Tube ODs not documented: EST ≈38 mm backbone/downtube, ≈28 mm cradle and subframe | OEM topology / EST sizes |
| Engine mounts (FC 0018) | front stay, upper stay (head-steady) and rear (pivot area); all M10×1.25, 64 Nm | OEM SI p.49 |
| Front fork 2KF-23102/23103 (FC 0024) | inner tube 2KF-23110: **Ø41 mm EST** (secondary sources; cap thread M38×1.0 OEM); travel 255; spring free length 414.5; oil 537 cm³, level 140 mm; air 0–100 kPa via caps; fork boots 43F-23191, Chappy Red | OEM except OD |
| Triple clamps: crown 43F-23435-00-35 (silver), under bracket 2KF-23340 (FC 0023/0024) | Combined offset (axle to steering axis) 60 mm DER; crown pinch M8 23 Nm; stem nut M14×1.25 95 Nm | DER / OEM |
| Steering bearings (FC 0023) | upper 93332-00008, lower 93332-00023 "tapered roller 47 mm" | OEM |
| Handlebar 47N-26111, Yamaha Black (FC 0030) | Width EST 0.80–0.83 m; Ø22.2 mm (7/8 in) EST; guards 1LN-26141/42 white | EST |
| Rear shock 2KF-22210-00-33, black, spring 2KF-22212-00-33 black (FC 0022) | stroke 82; spring free 253.5, fitted 239 std (226.5–247.5); 100 N/mm; gas 1500 kPa; 5-step damping. Eye-to-eye **≈0.335 m EST** | OEM / EST |
| Swingarm 2KF-22110 steel (FC 0021) | length ≈0.55 EST; pivot shaft 34K-22141, M14×1.5, 85 Nm; pivot seals 35×41.5×8 (93108-35004); chain case 34L-22311 | OEM / EST |
| Front wheel (FC 0027) | rim 1.60×21 (40.6 mm wide DER), bead Ø533.4; hub 34L-25111 low-gloss black; spoke set 34L-25104 (36 spokes EST); tyre OD 686 DER | OEM / DER |
| Rear wheel (FC 0028) | rim 2.50×18 (63.5 mm wide DER), bead Ø457.2; hub 2KF-25311 black; sprocket 39T 5Y1-25439-20-33 black on the LEFT; tyre OD 679 EST | OEM / DER |
| Front brake (FC 0027, 0031) | disc 43F-25831 Ø267×4, 6 × M6 bolts; caliper 1VJ-25810 single-piston Ø38.1, on the **LEFT** leg (fiche "CALIPER ASSY (LEFT)"), Chappy Red cover 1VJ-25715; master cylinder Ø12.7 | OEM |
| Rear brake (FC 0028, 0029, 0033) | disc 2KF-25831-50 Ø220×5 on the RIGHT; caliper Ø34.9 on bracket 2KF-25819 at the swingarm; master cylinder Ø12.7 | OEM (side EST from layout: chain on the left) |
| Fuel tank 2KF-24110-00-01 Clean White (FC 0025) | 13.0 L; graphic set 2KF-24240 (large outline "XT"); air scoops 2KF-W2131/2132 red/black. Overall size EST ≈0.56 L × 0.36 W (with scoops 0.44) × 0.24 H m; top ≈y 1.00 | OEM capacity / EST size |
| Seat 2KF-24770 (FC 0026) | semi-double, Chappy Red; height 0.885 OEM; length EST ≈0.82 m | OEM / EST |
| Engine (FC 0002–0017) | bore 95, stroke 84, crank web width 75.0 (SI p.41); valves IN Ø37 ×2, EX Ø32 ×2. Overall size EST: crankcase width ≈0.32 m (≈0.40 with covers); crank-to-head-cover-top ≈0.44 m along the cylinder axis | OEM internals / EST envelope |
| Carburettor Teikei Y27PV (FC 0009) | twin-choke: primary slide 27 mm (DER from name) + secondary CV; ID mark 2KF 10 | OEM |
| Exhaust (FC 0010) | header 43F-14611: **twin-port head with two downpipes** (2 port gaskets 5Y1-14613, 4 M6 flange nuts) that loop forward and down, merge, and run back along the RIGHT side; muffler 2KF-14711 high on the right under the side cover/seat, with heat shields 34K-14628 / 34L-14728 and outlet pipe 2KF-14752. Pipe ODs not documented: EST header 2 × 38 mm, link pipe 45 mm | OEM topology / EST sizes |
| Oil tank 34L-21750 (FC 0020) | separate dry-sump tank, 1.7 L reserve, behind the right side cover | OEM |
| Footrests 22W-27411/27421, uni-chrome black (FC 0032) | position EST (P23); sidestand 55W-27311 black; passenger pegs 120-27431 | OEM parts / EST position |
| Headlight UK 43F-84303-H0 + cowl (FC 0034, 0038, 0043) | 60/55 W halogen | OEM |
| Chain 94580-40102 (FC 0028) | 520, 102 links, pitch 15.875, roller Ø10.16, inner width 6.35 (DER) | OEM / DER |

## 5. Fiche diagrams to follow, by assembly

All diagrams are in `fiche/`, with parts tables in `parts.json`. Every row's ref, part number and quantity is verified against the CMSNL fiche data. Exploded views with torque and spec boxes are in `pages/2KF-SI1_ita_p-09…32.png`.

| Assembly | Fiche diagram | SI exploded view (PDF p.) |
|---|---|---|
| Frame, engine stays, skid plate | `2KF-EUR87-0018_frame.gif` | – |
| Front fork | `2KF-EUR87-0024_front-fork.gif` | 25 |
| Steering, crown, handlebar clamps | `2KF-EUR87-0023_steering.gif` | 26 |
| Handlebar, cables, mirrors, guards | `2KF-EUR87-0030_steering-handle-cable.gif` | 26, routing 37–38 |
| Swingarm, relay arm, connecting rod, chain case | `2KF-EUR87-0021_rear-arm.gif` | 28 |
| Rear shock | `2KF-EUR87-0022_rear-suspension.gif` | 27 |
| Front wheel, front caliper | `2KF-EUR87-0027_front-wheel.gif` | 21, 23 |
| Rear wheel, sprocket, chain | `2KF-EUR87-0028_rear-wheel.gif` | 22 |
| Rear caliper | `2KF-EUR87-0029_rear-brake-caliper.gif` | 24 |
| Front / rear master cylinders | `0031_front-master-cylinder.gif`, `0033_rear-master-cylinder.gif` | 23–24 |
| Fuel tank, scoops | `2KF-EUR87-0025_fuel-tank.gif` | – |
| Seat, carrier | `2KF-EUR87-0026_seat.gif` | – |
| Fenders | `2KF-EUR87-0019_fender.gif` | – |
| Side covers, oil tank | `2KF-EUR87-0020_side-cover-oil-tank.gif` | lubrication 33–36 |
| Footrests, stands | `2KF-EUR87-0032_stand-footrest.gif` | – |
| Headlight cowl | `2KF-EUR87-0034_cowling-1.gif`, `0038_headlight.gif`, `0043_electrical-for-england.gif` (UK headlight/speedo) | – |
| Meters | `2KF-EUR87-0037_meter.gif` | 30 |
| Flashers, taillight | `0036_flasher-light.gif`, `0039_taillight.gif` | – |
| Switches, levers | `2KF-EUR87-0040_handle-switch-lever.gif` | – |
| Electrical (battery box, CDI, coil, harness) | `0041_electrical-1.gif`, `0042_electrical-2.gif` | 31–32; wiring `pages/wiring_2KF_1987-89_xt600de.jpg` |
| Exhaust | `2KF-EUR87-0010_exhaust.gif` | – |
| Intake, air box | `2KF-EUR87-0008_intake.gif` | – |
| Carburettor | `2KF-EUR87-0009_carburetor.gif` | 20 |
| Cylinder head, valves, cam | `0002_cylinder-head.gif`, `0005_valve.gif`, `0006_camshaft-chain.gif` | 9, 10, 18 |
| Cylinder, piston, crank | `0003_cylinder.gif`, `0004_crankshaft-piston.gif` | 11, 17 |
| Crankcase and covers | `0011_crankcase.gif`, `0012_crankcase-cover-1.gif` | 14 |
| Clutch, kickstarter, gearbox, shift | `0013_starter.gif`, `0014_clutch.gif`, `0015_transmission.gif`, `0016_shift-cam-fork.gif`, `0017_shift-shaft.gif` | 12, 13, 15, 16 |
| Oil pump, generator | `0007_oil-pump.gif`, `0035_generator.gif` | 19, 29 |

**Do not model** the market-only pages for Denmark/Norway or Sweden (0044–0050).

## 6. Still unknown: measure before final modelling

In priority order:
1. Head-tube position (P6/P7) and fork length (P11).
2. Swingarm pivot (P13) and length.
3. Shock eye-to-eye.
4. Footpeg position (P23).
5. Fork tube OD (41 mm unconfirmed).
6. Handlebar width and rise.
7. Tank and seat outline.
8. Engine envelope.
9. Exhaust pipe ODs.

No OEM side-view drawing of the 2KF was found. A true side-profile photo scaled to the 1440 mm wheelbase would quickly firm up P6 to P23. The xt600.de photos are 3/4 views of 400 px and are not usable for this.
