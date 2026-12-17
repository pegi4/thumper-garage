# Honda XR650R (RE01, 2000-2007): modelling sheet

Written by the verification pass (verify-xr650r), 2026-12-16. Units: metres unless stated.
**Coordinate system (project):** +X forward, +Y up, +Z to the rider's right, ground at y = 0, rear axle at x = 0 (z = 0 is the bike's centre plane).
**Baseline variant:** USA/Canada 2005-2007 (off-road, 80/100-21 and 110/100-18 tyres, wheelbase 1475 mm). ED/DK (Europe and general export) and U (Australia) differences are listed in section 5.

Source tags: **OEM** = Honda service manual (SM, ED/U/DK edition, Feb 2000) or US owner's manual (OM 2005/06/07) or Honda parts catalogue. **PRESS** = American Honda spec or features release. **DER** = computed from OEM numbers. **ILL** = measured from the OEM owner's-manual line drawings, scaled (see section 2). **EST** = estimate with no published value.
Every value also appears in `dimensions.json` or `service-data.json`, with the full URL and page.

> **Errata E1 and E2 applied on 2026-12-16 (params-xr650r, MODELING-PLAN stage 0.1).**
> - **E1 (sides).** The two OM 2007 side views were labelled the wrong way round. p.56 (`pages/om2007_p065*.png`, file name "LH") shows the bike's **RIGHT** side; p.57 (`pages/om2007_p066*.png`, file name "RH") shows its **LEFT** side. Correct layout: **chain and both sprockets LEFT (−Z); front disc and caliper LEFT (−Z); rear disc, rear caliper, brake pedal and muffler RIGHT (+Z).** See the "Sides" paragraph below and `data/layout.json`. All x/y coordinates are unaffected.
> - **E2 (crank).** The old crank centre (0.667, 0.531) was the centre of the right-side clutch cover. Re-measured on p.57 (alternator side): **(0.760, 0.445) ±0.03**. The old reading is kept as the clutch-cover centre.
> - Also re-read on both views: countershaft (0.594, 0.475), fuel cap (0.871, 1.101), grip end (0.915, 1.177), US front plate/headlight centre (1.110, 1.108).
> - Script: `verify/apply_errata_e1_e2.py` (idempotent; it also writes the new `dimensions.json` entries). Pre-errata copies of this sheet and the JSON files are in the session scratchpad.
> - Parameter tables built from this sheet: `tools/asset-pipeline/params/xr650r/`.

---

## 1. Hard numbers (OEM, verified against page images)

| item | US 2005-07 | ED/DK (SM) | U (SM) | source |
|---|---|---|---|---|
| overall length | 2.195 | 2.255 | 2.255 | OM07 p.158; SM 1-4 |
| overall width (handguards) | 0.825 | 0.825 | 0.825 | same |
| overall height | 1.240 | 1.245 | 1.245 | same |
| wheelbase | 1.475 (press release: 58.3 in = 1.481) | 1.485 | 1.490 | same |
| seat height | 0.935 (press release: 36.8 in) | 0.939 | 0.939 | PRESS 2004/05; SM 1-4 |
| footpeg height | - | 0.411 | 0.411 | SM 1-4 |
| ground clearance | 0.305 (12.0 in) | 0.305 | 0.305 | PRESS; SM 1-4 |
| caster / trail | 27°47' / 111 mm | 27°32' / 108 mm | same | OM07 p.161; SM 1-4 |
| front travel (fork stroke) / rear wheel travel | 285 / 308 mm | 285 / 307 mm | | OM; SM 1-4 |
| tyres | 80/100-21 51M, 110/100-18 64M | 3.00-21 51P, 4.50-18 70P (IRC TR8) | same | OM07 p.161; SM 1-4 |
| sprockets (front/rear) | 14/48 | 14/48 | 15/41 | OM07 p.160; SM 1-5 |
| fork tube (stanchion) OD | 46 mm KYB leading-axle cartridge fork | | | PRESS |
| brake discs | 240 mm front and rear; front twin-piston caliper, rear single-piston | front 2.8-3.2 mm thick, rear 3.8-4.2 | front 3.3-3.7, rear 4.3-4.7 | PRESS; SM 1-11 |
| rear shock | KYB, 44 mm body, piggyback reservoir; spring installed length 236.5 mm (range 230.5-244) | | | PRESS 2006; SM 1-10; OM p.104 |
| engine | 100 × 82.6 mm, 649 cc, cylinder inclined 13° forward, dry weight 40.9 kg | | | SM 1-4 |
| dry weight | 125.5 kg (California: 127 kg) | 131 kg | 133 kg | OM05; SM 1-4 |
| brake pedal height | 68 mm | | | SM 3-2 |

## 2. How the frame and chassis coordinates were derived

1. **Wheels.** Tyre radii are nominal: front 80/100-21 gives (533.4 + 2 × 80)/2 = 346.7 mm, and rear 110/100-18 gives (457.2 + 2 × 110)/2 = 338.6 mm. Both are unladen and assume no tyre squash. Rear axle = (0, 0.3386). Front axle = (1.475, 0.3467).
2. **Steering axis (DER, firm).** The ground intercept is wheelbase + trail = 1.475 + 0.111 = **x 1.586**. The axis leans back 27.78°, so its direction is (-sin, cos) = (-0.4661, 0.8847), and x(y) = 1.586 - 0.5268·y. The perpendicular distance from the front axle to the axis is the total fork offset (clamp offset + axle lead): 346.7·sin θ - 111·cos θ = 161.6 - 98.2 = **63.5 mm**. The ED figure is 62.7 mm.
3. **Illustration scaling (ILL).** The OM 2007 "Maintenance Component Locations" side views (p.56 and p.57) were rendered at 400 dpi: `pages/om2007_p065_LH_400dpi.png` and `pages/om2007_p066_RH_400dpi.png`. **Naming caution (E1):** the file and script names say "LH" for p.56 and "RH" for p.57, but p.56 shows the bike's RIGHT side and p.57 its LEFT side. Below, "LH view" and "RH view" mean those files, not sides of the bike. Circles were fitted to the rims to find the wheel centres:
   - LH view (p.56, bike facing right = RIGHT side): rear (1205.0, 1594.4) px, front (2306.1, 1565.3) px. Scale 1.3391 mm/px. Rotation -1.20°, so that the front axle sits 8.1 mm above the rear.
   - RH view (p.57, bike facing left = LEFT side): front (1183.2, 1592.0) px, rear (2313.6, 1610.7) px. Scale 1.3047 mm/px. Rotation -0.63°.
   - The transforms are in `verify/om_lh_px_to_mm.py` and `verify/om_rh_px_to_mm.py`. For the 110-dpi copies in `pages/`, divide pixel coordinates by 3.636.
   - **Self-checks** against OEM figures:
     - Rear fender tip: -387 mm (derived from OEM length: -373).
     - Tyre tops: 678 / 686 mm (nominal 693 / 677).
     - Seat lowest point: 963 mm (OEM 939).
     - Handguard top: 1278 mm (OEM 1240).
     - Footpeg: 433 mm (OEM 411).
   - Lengths along X agree within about 1-2%. Heights read about 3% high, so heights from the drawings are multiplied by **0.975**.
   - The drawings are lightly perspective artwork, and parts on the near side shift by up to about 25 px. **Treat ILL values as ±25-40 mm.** Where both views show a feature, the two readings were averaged. The swingarm pivot read 516/468 in the LH view and 509/477 in the RH view.
4. **Clamp offset split (EST).** No document gives the triple-clamp offset. In the line drawings, the fork line through both clamps passes almost exactly through the axle. That suggests a clamp offset of about 45-50 mm and an axle lead of about 13-18 mm. The sheet uses **45 mm clamp offset + 18.5 mm axle lead**, which adds up to the derived 63.5 mm. Measure a real bike to confirm.
   **Superseded 2026-12-16 (follow-up merge):** two owners measured a **24 mm** clamp offset and a 37.75 / 39 mm axle lead (`data/followup.json`, FOLLOWUP.md). The params now use clamp 24 (owner-measured) + lead 39.4 (derived = 63.4 - 24). The 45 mm drawing reading most likely followed the front edge of the 46 mm tube.

## 3. Key coordinates (centre plane z = 0 unless noted)

| point | x | y | z | tag | note |
|---|---|---|---|---|---|
| rear axle | 0.000 | 0.339 | 0 | OEM/DER | wheel bearings 6004/6204 (20 mm bore). Nut 93 N·m. Thread conflict: the SM 1-14 table prints 16 mm, but fiche F-13 lists an 18 mm U-nut and an 18 × 32 × 2 washer ("large-diameter rear axle", PRESS 2006). Unresolved. Chain-adjuster slot ± a few cm |
| rear contact patch | 0.000 | 0.000 | 0 | | |
| front axle | 1.475 | 0.347 | 0 | OEM/DER | Ø16 mm axle, 88 N·m; ED 1.485, U 1.490 |
| front contact patch | 1.475 | 0.000 | 0 | | |
| steering axis ground intercept | 1.586 | 0.000 | 0 | DER | trail 111 mm |
| steering axis at bottom clamp | 1.112 | 0.900 | 0 | DER + ILL (height) | bottom-clamp height 0.90 ± 0.03 |
| steering axis at top clamp | 1.029 | 1.058 | 0 | DER + ILL | top-clamp height 1.06 ± 0.03; head tube about 0.16 long between the clamps |
| fork tube axis, point at axle height | 1.459 | 0.338 | ±0.105 (EST) | DER/EST | parallel to the steering axis, 45 mm ahead of it. **Superseded 2026-12-16:** 24 mm ahead (x ≈ 1.430 at y 0.347); see params `fork.cap_top` / `fork.axle_holder_bottom` |
| fork tube top (cap) | 1.073 | 1.070 | ±0.105 | EST | |
| fork leg bottom (axle holder) | 1.480 | 0.298 | ±0.105 | EST | "minimal fork protrusion below the axle" (PRESS 2006); fork about 0.86-0.87 long |
| swingarm pivot (= rear engine mount bolt, M18) | 0.512 | 0.460 | 0 | ILL | ±0.025; swingarm length 0.526 at 13.3° nose-up (static, unladen) |
| shock upper eye (frame) | 0.477 | 0.790 | 0 | ILL | ±0.03; M10 bolt (10 × 48 socket), 44 N·m. **Re-read 2026-12-16:** (0.476, 0.772) with the ×0.975 height factor |
| shock lower eye (shock arm) | 0.394 | 0.372 | 0 | ILL | ±0.03; M10 × 43.5 bolt; eye-to-eye about **0.43 (EST)**. **Re-read 2026-12-16:** (0.378, 0.346), the clevis eye under the "rebound damping adjuster" callout; mounts 437 mm apart at rest; shock **445 mm extended, 104 mm stroke** (aftermarket-spec, Teknik; Öhlins bolt-in 442/105) |
| crankshaft centre (alternator-cover centre, LEFT side, p.57) | 0.760 | 0.445 | 0 | ILL | ±0.03. **E2 corrected** (was 0.667, 0.531, which is the clutch cover). Circle fit to the alternator-cover centre plug, px (1731.9, 1514.4) in the p.57 file |
| right crankcase (clutch) cover centre, RIGHT side, p.56 | 0.664 | 0.490 | +side | ILL | ±0.04; ≈ mainshaft/clutch axis, 107 mm from the crank (consistent with the 43/71 primary pair) |
| countershaft (drive sprocket) centre, LEFT side, p.57 | 0.594 | 0.475 | 0 | ILL | ±0.03; sprocket centre distance to the rear axle 609 mm vs 621 mm derived from 14/48 T and 110 links |
| cylinder bore axis | through the crank, leaning 13° forward: direction (0.225, 0.974) | | 0 | OEM angle | |
| cylinder-head top (cover) | about 0.83 | 0.80 | 0 | EST | the head top is hidden by the tank in both views; the visible top-front corner of the head is at (0.877, 0.761) on p.57. x = the 13° axis through the corrected crank at that height; y ±0.05. (Was 0.75/0.85 before E2.) |
| skid-plate lowest point | about 0.67 | 0.305 | 0 | OEM height, ILL x | ground clearance. x re-read on p.57 (0.670; drawn height 0.318). Crankcase bottom about (0.671, 0.369), front (0.880, 0.461), rear (0.542, 0.528), ±0.035 |
| footpegs | 0.578 | 0.411 | ±0.18 (EST) | OEM height, ILL x | M10 mount bolts 54 N·m |
| seat rear end (top) | 0.182 | 0.992 | 0 | ILL | |
| seat lowest point (seat-height reference) | 0.515 | 0.939 (US 0.935) | 0 | OEM height, ILL x | |
| seat front, at the tank | 0.799 | 1.048 | 0 | ILL | |
| fuel cap top | 0.871 | 1.101 | 0 | ILL | 10.0 L tank. Re-read on both views 2026-12-16 (p.56 867/1126, p.57 875/1132 raw); the earlier 0.934/1.087 did not match either view |
| handlebar grip end (bar end) | 0.915 | 1.177 | ±0.36 (EST) | ILL | re-read on both views (was "grips centre 0.97, 1.17"); handguard tips at z ±0.4125 (OEM overall width); top of the bars/handguards at y 1.240 (OEM) |
| front number plate / headlight centre (US) | 1.110 | 1.108 | 0 | ILL | ±0.04; plate spans y 0.955-1.248 |
| front fender tip | 1.667 | 0.923 | 0 | ILL | the front tyre (x 1.822) is the foremost point |
| front tyre front | 1.822 | 0.347 | 0 | DER | |
| rear fender tip (US) | -0.373 | 0.96 | 0 | DER (x), ILL (y) | ED/DK/U: about -0.427 (longer fender plus number-plate/taillight) |
| rear tyre back | -0.339 | 0.339 | 0 | DER | |
| muffler end cap (spark arrester) | -0.20 | 0.88 | about +0.15 (EST) | ILL (RH view) | muffler on the RIGHT, under the R side cover |
| muffler canister front | 0.05 | 0.89 | about +0.14 | ILL | |

**Sides (corrected, erratum E1).** From the OM 2007 line drawings: p.56 shows the RIGHT side (labels: rear brake pedal, rear brake fluid reservoir, rear brake caliper, spark arrester, oil filter); p.57 shows the LEFT side (labels: drive chain, front brake caliper, coolant reserve tank). The earlier version of this sheet had these mirrored.
- **Final-drive chain and both sprockets: LEFT side (−Z).**
- **Rear brake disc and caliper: RIGHT side (+Z).** Rear master cylinder and reservoir on the right.
- **Front brake disc and caliper: LEFT side (−Z).**
- **Muffler / spark arrester: RIGHT side (+Z).**
- Shift lever on the left. Kickstarter and rear brake pedal on the right. Alternator cover on the left, clutch cover and oil filter on the right.
- Front brake lever on the right bar. Clutch lever on the left, with the decompressor lever mounted on top of the clutch lever.

**Engine mounts.** SM 7-0 illustration, `pages/sm2000_p106_*`. There are four hanger-plate groups plus the swingarm pivot:
- Upper (head) hanger plates, R and L, to the main spars: 10 mm and 8 mm bolts.
- Front hanger plates (2) to the down tube: 10 mm bolt, 54 N·m.
- Lower hanger plate under the crankcase: 8 mm bolts, 26 N·m.
- Rear mount: the 18 mm swingarm pivot bolt through frame, swingarm and crankcase, 108 N·m.

The bolts are listed in parts F-26: 10 × 109, 10 × 111 and 10 × 114 (54 N·m); 8 × 72 (2), 8 × 101 (2), 8 × 65 (2) and 8 × 115 (26 N·m). Mount coordinates other than the pivot were **not** measured, because the hanger plates are hidden in the side views. Use the F-26 frame diagram and the SM 7-0 illustration for their layout.

## 4. Major parts: key dimensions

| part | key dimensions | source | diagram |
|---|---|---|---|
| frame (50100-MBN-650ZA AU / -670ZA US, NH146M silver) | aluminium semi-double cradle. The single down tube is the engine-oil tank, with strainer M27 and drain M8. Removable aluminium subframe (50300-MBN-650) | SM 1-4; PRESS 2006; fiche F-26 | `fiche/bph2004_F__2600_FRAME.png`, `fiche/xr650r-2004-ed/F__2600_frame-body.gif`, US `fiche/xr650r-2004-usa/F-25_frame.gif` |
| front wheel | rim 1.60 × 21 (DER from bead stopper "1.60"), 36 spokes BC3.5 (spoke set E10 × 249), hub-to-rim offset 20.3 mm, bearings 6003 (17 × 35 × 10) ×2, NH1 black hub cover, hub-driven speedo gearbox (road models) | SM 1-10/1-14; fiche F-10 | `fiche/bph2004_F__1000_FRONT-WHEEL.png` |
| rear wheel | rim 18 in (width **2.15 EST**, not printed), 32 spokes (16 + 16), hub-to-rim offset 19.0 mm, bearings 6004 + 6204, seals 28 × 42 × 7 and 28 × 47.2 × 7 | SM 1-10; fiche F-13 | `fiche/bph2004_F__1300_REAR-WHEEL.png` |
| tyres | US: 80/100-21 (OD 693, width 80), 110/100-18 (OD 677, width 110). ED/U: 3.00-21 51P, 4.50-18 70P IRC TR8 | OM; SM; DER | |
| brake discs | Ø240 mm front and rear (PRESS); 4 bolts each, 6 × 17. Thickness: front 3.0 nominal (ED/DK) or 3.5 (U); rear 4.0 or 4.5 | PRESS; SM 1-11 | F-10 / F-13 |
| front caliper | twin piston, bore 27.00 mm | SM 1-11 | `fiche/bph2004_F__0901_FRONT-BRAKE-CALIPER-U.png` |
| rear caliper | single piston, bore 27.00 mm | SM 1-11 | `fiche/bph2004_F__1200_REAR-BRAKE-CALIPER.png` |
| master cylinders | bore 12.70 mm front and rear; front is the CR250R unit | SM 1-11; PRESS 2006 | F-4-1, F-11 |
| sprockets | front 14T (13 splines, 25 mm major), PD 71.3. Rear 48T, PD 242.7, 6 bolts on a 153 mm PCD, 125 mm centre bore. Chain 520 O-ring, 110 links (ED) | SM; OM; JT Sprockets drawings; DER | F-20 / F-13 |
| front fork | KYB 46 mm, leading axle, cartridge type. Spring free length 506 mm (limit 496). Oil 637 cm³ per leg, level 120 mm. Cap thread M43; damper centre bolt M27. Length about 0.86 **EST** | PRESS; SM 1-10/1-14 | `fiche/bph2004_F__0800_FRONT-FORK.png` |
| triple clamps | top 53230-MBN-670, stem 53219-MBN-640; pinch bolts 8 mm (top 27 N·m, bottom 32 N·m); stem nut M24 98 N·m; tapered-roller head bearings (NTN lower, NACHI upper). Offset about 45 mm **EST** (superseded 2026-12-16: **24 mm owner-measured**) | SM 1-14; fiche F-5/F-6 | `fiche/bph2004_F__0500_HANDLEBAR.png`, `fiche/bph2004_F__0600_STEERING-DAMPER.png` |
| handlebar | aluminium, NH146M (53100-MBN-651ZA AU, 670ZB/671ZB US); clamps 8 × 42 / 8 × 50 bolts. Bar width and bend are **not published**; about 0.80 m **EST** | fiche F-5 | F-5 |
| rear shock | KYB 44 mm, piggyback. Spring installed 236.5 mm; free-length limit 240 mm. Gas 981 kPa. Eye-to-eye about 0.43 **EST** (superseded 2026-12-16: **445 mm**, stroke 104, aftermarket-spec). Linkage needle bearings 20 × 26 × 20 (5), 19 × 26 × 15, 16 × 22 × 12; linkage bolts 12 × 81, 12 × 99, 12 × 104 | SM 1-10/15-10; fiche F-21 | `fiche/bph2004_F__2100_REAR-SHOCK-ABSORBER.png` |
| swingarm | tapered aluminium (52200-MBN-650); pivot M18 (108 N·m) with adjusting bolt M28 and lock nut (64 N·m); 4 needle bearings; dust seals 25 × 32 × 4. Length about 0.526 (ILL) | PRESS; SM; fiche F-20 | `fiche/bph2004_F__2000_SWINGARM.png` |
| engine | SOHC 4-valve. Valves IN 37 / EX 32 mm (PRESS 2006); stem 6.6 mm. Cylinder studs M12 × 187, projecting 167 ± 1 mm. Cam chain 122 links; cam sprocket 38T. Primary gears 43/71; gearbox 5-speed. Dry weight 40.9 kg. Overall engine envelope **not published** | SM; fiche E-x | `fiche/bph2004_E__1200_CRANKCASE.png`, E-2, E-5, E-13 |
| carburettor | Keihin PE78C (ED/DK) / PE78D (U), piston valve. Throttle bore 42 mm per the SM; the US press release says "40mm". Insulator clamp gap 12 ± 1 | SM 1-5/1-6/1-13; PRESS | `fiche/bph2004_E__1700_CARBURETOR.png` |
| exhaust | two stainless head pipes (R 18320-MBN-670, L 18420-MBN-670) into one; single muffler with spark arrester on the right. Joint nuts M8 ×4. **Pipe diameters not published** | fiche F-17; PRESS 2006 | `fiche/bph2004_F__1700_EXHAUST-MUFFLER.png` |
| radiators | twin aluminium (L 19015-MBN-670, R 19010-MBN-640), with grilles and shrouds. Coolant 1.52 L + 0.20 L reserve | SM 1-6; fiche F-27 | `fiche/bph2004_F__2700_RADIATOR--THERMOSTAT.png` |
| fuel tank | 10.0 L (US reserve 2.0 L; the SM prints 4.5 L). Plastic, R134 red, with radiator shrouds. **Outer dimensions not published** | SM 1-4; OM | `fiche/bph2004_F__1400_FUEL-TANK.png` |
| seat | 77200-MBN-830; seat height 0.939 / 0.935; outline from ILL (section 3) | | `fiche/bph2004_F__1500_SEAT--RIGHT-SIDE-COVER.png` |
| air cleaner | oiled foam element; cover NH196 white | SM; fiche F-16 | `fiche/bph2004_F__1600_AIR-CLEANER.png` |
| lighting (ED/DK/U) | headlight 35/35 W, tail/brake 21/5 W, turn signals 21 W ×4 (DK/U), position light (ED), horn. US: headlight 35 W, tail 3.4 W | SM 1-11; OM | F-1-1, F-23-1, F-24-1, F-25-1; wiring `pages/sm2000orig_p313..p317_*` |

## 5. Market and year differences that change geometry or visible parts

| | US/CA (2000-07) | ED / DK (2000-07) | U (Australia) |
|---|---|---|---|
| wheelbase | 1475 | 1485 | 1490 |
| length | 2195 | 2255 | 2255 |
| rear end | short fender with small taillight | rear fender with number-plate holder and 21/5 W taillight | as ED, plus turn signals |
| front | headlight/number plate (35 W) | 35/35 W headlight, meter, mirror (in the SM photos) | as ED, plus turn signals |
| sprockets | 14/48 | 14/48 | 15/41 |
| front caliper | US part (F-09) | CM/DK/ED (F-0900) | U (F-0901) |
| California "AC" | air-suction valve (USA fiche E-18), 127 kg | - | - |

Year changes are graphics only (TYPE1 stripe sets per year; see `colours.json` and `fiche/VARIANTS.md`).

## 6. Fiche diagrams for each assembly

Main diagram set: `fiche/bph2004_*.png` (930 px, Honda 2004 catalogue 13MBNY41). Higher-resolution 1500-px GIFs for the same assemblies: `fiche/xr650r-2004-ed/*.gif`. US book: `fiche/xr650r-2004-usa/*.gif`. Per-year Australian diagrams: `fiche/<year>_<assembly>.png`. Parts tables: `parts.json`.

| code | assembly | diagram | rows |
|---|---|---|---|
| E-1 | tappet cover | `fiche/bph2004_E__0100_TAPPET-COVER.png` | 8 |
| E-2 | cylinder head | `fiche/bph2004_E__0200_CYLINDER-HEAD.png` | 35 |
| E-3 | camshaft/valve | `fiche/bph2004_E__0300_CAMSHAFT.png` | 27 |
| E-4 | cam chain/tensioner | `fiche/bph2004_E__0400_CAM-CHAIN--TENSIONER.png` | 13 |
| E-5 | cylinder | `fiche/bph2004_E__0500_CYLINDER.png` | 6 |
| E-6 | right crankcase cover | `fiche/bph2004_E__0600_RIGHT-CRANKCASE-COVER.png` | 28 |
| E-7 | clutch | `fiche/bph2004_E__0700_CLUTCH.png` | 21 |
| E-8 | oil pump | `fiche/bph2004_E__0800_OIL-PUMP.png` | 11 |
| E-9 | water pump | `fiche/bph2004_E__0900_WATER-PUMP.png` | 12 |
| E-10 | left crankcase cover | `fiche/bph2004_E__1000_LEFT-CRANKCASE-COVER.png` | 10 |
| E-11 | alternator | `fiche/bph2004_E__1100_ALTERNATOR.png` | 8 |
| E-12 | crankcase | `fiche/bph2004_E__1200_CRANKCASE.png` | 34 |
| E-13 | crankshaft/piston | `fiche/bph2004_E__1300_CRANKSHAFT.png` | 11 |
| E-14 | transmission | `fiche/bph2004_E__1400_GEARBOX.png` | 38 |
| E-15 | gearshift drum/forks | `fiche/bph2004_E__1500_GEAR-SHIFT-DRUM--GEAR-SHIFT-FORK.png` | 17 |
| E-16 | kickstarter spindle | `fiche/bph2004_E__1600_KICKSTARTER-AXLE.png` | 14 |
| E-17 | carburettor | `fiche/bph2004_E__1700_CARBURETOR.png` | 61 |
| E-18 (US AC) | air-suction valve | `fiche/xr650r-2004-usa/E-18_air-suction-valve-ac.gif` | US book |
| EOP-1/2 | gasket kits | `fiche/bph2004_EOP0100_GASKET-KIT.png`, `..._EOP0200_...` | 17 / 21 |
| F-1-1 | headlight (DK/ED/U) | `fiche/bph2004_F__0101_HEADLIGHT-DK-ED-U.png` (US: `fiche/xr650r-2004-usa/F-01_headlight.gif`) | 18 |
| F-2-1 | meter | `fiche/bph2004_F__0201_METER-DK-ED-U.png` | 12 |
| F-3-1 | levers/switches/cables | `fiche/bph2004_F__0301_LEVER--SWITCH--CABLE-DK-ED-U.png` | 38 |
| F-4-1 | front master cylinder | `fiche/bph2004_F__0401_FRONT-BRAKE-MASTER-CYLINDER-DK-ED-U.png` | 21 |
| F-5 | handlebar/top bridge | `fiche/bph2004_F__0500_HANDLEBAR.png` | 8 |
| F-6 | steering stem | `fiche/bph2004_F__0600_STEERING-DAMPER.png` | 12 |
| F-7 | front fender | `fiche/bph2004_F__0700_FRONT-FENDER.png` | 4 |
| F-8 | front fork | `fiche/bph2004_F__0800_FRONT-FORK.png` | 36 |
| F-9-1 | front caliper | `fiche/bph2004_F__0901_FRONT-BRAKE-CALIPER-U.png` | 17 |
| F-10 | front wheel | `fiche/bph2004_F__1000_FRONT-WHEEL.png` | 26 |
| F-11 | rear master cylinder | `fiche/bph2004_F__1100_REAR-BRAKE-MASTER-CYLINDER.png` | 24 |
| F-12 | rear caliper | `fiche/bph2004_F__1200_REAR-BRAKE-CALIPER.png` | 19 |
| F-13 | rear wheel | `fiche/bph2004_F__1300_REAR-WHEEL.png` | 28 |
| F-14 | fuel tank and shrouds | `fiche/bph2004_F__1400_FUEL-TANK.png` | 25 |
| F-15 | seat / R side cover | `fiche/bph2004_F__1500_SEAT--RIGHT-SIDE-COVER.png` | 6 |
| F-16 | air cleaner | `fiche/bph2004_F__1600_AIR-CLEANER.png` | 26 |
| F-17 | exhaust/muffler | `fiche/bph2004_F__1700_EXHAUST-MUFFLER.png` | 19 |
| F-18 | pedal/stand | `fiche/bph2004_F__1800_PEDAL--STAND.png` | 29 |
| F-19 | step (footpegs) | `fiche/bph2004_F__1900_FOOTREST.png` | 15 |
| F-20 | swingarm and chain guides | `fiche/bph2004_F__2000_SWINGARM.png` | 38 |
| F-21 | rear cushion and linkage | `fiche/bph2004_F__2100_REAR-SHOCK-ABSORBER.png` | 42 |
| F-22-1 | rear fender | `fiche/bph2004_F__2201_REAR-FENDER-DK-ED-U.png` (US: `F-22_rear-fender.gif`) | 28 |
| F-23-1 | taillight | `fiche/bph2004_F__2301_TAILLIGHT-DK-ED-U.png` | 12 |
| F-24-1 | turn signals (U) | `fiche/bph2004_F__2401_INDICATOR-U.png` | 13 |
| F-25-1 | wire harness | `fiche/bph2004_F__2501_WIRE-HARNESS-DK-ED-U.png` | 21 |
| F-26 | frame body / oil lines / engine hangers / subframe / skid plate | `fiche/bph2004_F__2600_FRAME.png` | 67 |
| F-27 | radiators/thermostat | `fiche/bph2004_F__2700_RADIATOR--THERMOSTAT.png` | 35 |
| F-30-x | stripes per year | `fiche/bph2004_F__3004_STRIPE-XR650R4.png`, `fiche/<year>_stripe-*.png` | 7 |

Other references:
- System illustrations: `pages/sm2000_p076..p296_sec*`, one per chapter.
- Cable routing: `pages/sm2000orig_cable-harness-routing-024..026.png`.
- Assembly order: `assembly-order.md`.

## 7. Still unknown (measure a real bike, or buy the US SM 61MBN00)

(The crank centre is now measured on the correct side, E2, but it is still an illustration reading at ±30 mm. A measurement of the crank-to-swingarm-pivot distance on a real engine would settle it.)

- Triple-clamp offset split, fork spacing (z), fork length.
- Shock eye-to-eye.
- Exact swingarm pivot position and engine-mount positions.
- Handlebar width and bend.
- Fuel tank, seat and radiator outer dimensions.
- Header-pipe and muffler diameters.
- Rear rim width.
- Crankcase width and engine envelope.
- Hub widths and lateral (z) positions of the discs and sprockets.
