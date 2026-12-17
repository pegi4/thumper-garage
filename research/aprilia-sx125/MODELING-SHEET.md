# Aprilia SX 125 (4T) modelling sheet (2018–2026; types KX / KT / XS)

**Coordinates**
- The data model uses metres; the tables below are in mm.
- Origin is the rear-axle centre, projected to ground level for heights.
- +X points forward and +Y points up. +Z is the rider's right, which is the exhaust and rear-brake side.

**Tags**
- *oem* = from the RS/Tuono E4 SSM (same engine), the fiche, RDW or a Piaggio press release.
- *press* = from a magazine spec table.
- *est* = estimated from a photo (scaled 640 px press preview; tol about ±40 mm unless stated).

Sources: see SOURCES.md. Values are traceable in service-data.json and dimensions.json.

## 0. Year variants that change geometry

| Item | E4 2018–2020 (KX1) | E5 2021–2024 (KT) | E5+ 2025– (XS) |
|---|---|---|---|
| Overall length | 2060 (RDW) | 2080 (RDW) / 2075 (data sheet) | 2050 (RDW 205 cm / YM2026) |
| Wheelbase | 1410 (RDW) | 1430 (RDW) / 1425 (data sheet) | 1430 |
| Width / height | 820 / 1140 | 820 / 1140 | 820 / 1140 |
| Seat height | 870 (Bennetts) | 880 | 880 |
| Mass empty / running order | 127 / 134 kg | 127 / 134 kg | 129 / 136 kg |
| Rear wheel travel | 220 | 210 | 210 |
| Frame / engine / swingarm / wheels finish | silver engine and covers (2020 photos), black frame | glossy black frame, engine, swingarm, rims, handlebar | glossy black |
| Bodywork | DRD-derived panels, number-plate front | same panels plus new tank profile | **all-new one-piece-look panels**, LED lights, colour TFT |
| Exhaust | collector 2B004713 (cat) + lambda B044699 + silencer 2B004244, high right upswept can | complete pipe 2B007781 + **stainless silencer 2B007007**, about 615 mm can at about 35° | **shorter can with matte-black cover** (about 461 mm) |
| Airbox | 2B004169 | 2B007500, throttle body raised | as E5 (no fiche) |
| Fuel tank | 2B004526 (7.5 l per Bennetts) | 2B007270 (7 l; JP 6.2 l) | 7 l (YM2026) |

The RDW stores dimensions in whole cm, so RDW values carry ±5 mm.

## 1. Primary dimensions (all generations unless noted)

| Item | Value | Tag |
|---|---|---|
| Tyres | 100/80-17 front, 130/70-17 rear (CST, tube type) | oem (PR2021) |
| Nominal tyre OD | front 591.8 mm, rear 613.8 mm | derived |
| Rims | 2.50 × 17 front, 3.50 × 17 rear, spoked | press (YM2024, Bennetts) |
| Front disc | 300 mm, twin-piston floating caliper, Bosch ABS (front only) | oem |
| Rear disc | 220 mm, floating caliper | oem |
| Fork | 41 mm USD, 240 mm travel | oem |
| Rear | steel swingarm, monoshock with progressive linkage | oem |
| Frame | steel double-cradle / twin-tube (press wording varies) | oem |
| Rake / trail | **not published** | gap |

## 2. Key side-view coordinates (2021 E5 photo; see `references/scaled-sx125-2021-right.png`)

Scale: 3.75 mm/px from wheelbase 1430 mm on press image 203579 #11, right side. Rear axle is at (131, 319) px; the ground line is at y = 398 px.

| Point | X (mm) | Y (mm) | Tag |
|---|---|---|---|
| Rear axle | 0 | 307 (tyre radius) | derived |
| Front axle | 1430 | 296 (tyre radius) | oem / derived |
| Swingarm pivot | about 428 | about 424 | est ±40 |
| Seat top, lowest point | about 700 | about 892 (press 880) | est ±30 |
| Handlebar clamp | about 990 | about 1136 | est ±35 |
| Mirror top | — | about 1395 | est ±40 |
| Tail top | — | about 986 | est ±35 |
| Silencer outlet centre (E5) | about −172 | about 818 | est ±40 |
| Silencer can length (E5) | about 615 at about 35° upsweep | — | est ±40 |
| Silencer outlet (E5+, image 309135 #16) | about −53 | about 804 | est ±40 |
| Silencer length (E5+) | about 461 | — | est ±40 |
| Rear end of bodywork | about −370 | — | est (overall-length check gives 2093 vs RDW 2080) |

## 3. Engine (for both the model and the sound)

**Basic data**
- 124.2 cc single, 58 × 47 mm, CR 12.0 ± 0.5 (E4; E5 data sheet 12.0–12.6).
- DOHC, 4 valves, bucket tappets (shims 2.20–2.75 in 0.05 mm steps).

**Crank and balancer**
- Plain main bushings: journal 32.48–32.49 mm, two classes.
- One gear-driven balancer countershaft.
- Primary drive 29/69 (secondary source).

**Head and piston**
- Head bolts are 4 × M8 × 166 at 27 Nm + 90°. Cast-iron cylinder, piston classes M/N/O/P (57.963–57.991 mm).
- Head distortion limit 0.05 mm. Base gaskets 0.3, 0.4 or 0.5 mm, chosen by squish.

**Valves and cams (E4)**
- Clearances IN 0.15–0.20 mm, EX 0.20–0.25 mm.
- Cam lobe heights IN 31.488 mm, EX 30.864 mm. Valve stems about 4 mm.
- E5 intake valve is named "D21", i.e. probably a 21 mm head.

**Gearbox**
- 6 speeds: 11/33, 15/30, 18/27, 20/24, 25/27, 23/22.
- Final drive 13/62 (SX); the RS uses 13/60.

**Rated outputs**
| Generation | Power | Torque |
|---|---|---|
| E4 | 15 bhp at 10,700 rpm | 11.3 Nm at 8,000 rpm |
| E5 | 11 kW at 10,000 rpm | 11.2 Nm at 8,000 rpm |
| E5+ | 11 kW at 10,500 rpm | 11.5 Nm at 8,500 rpm |

RDW stationary-noise test rpm is 5350 / 5000 / 5250, which is half of the rated rpm and so confirms the figures above.

**Not published:** redline, valve timing and lift, con-rod length.

**Packaging seen in the photos**
- Upright cylinder with the exhaust port at the front.
- The header runs down and under the engine on the right, then up behind the footpeg to the high can under the right side panel.
- Radiator and water-pump side not documented in the sources used; check fiche p30 (cooling) and p47 (water pump).

**Sound**
- Firing every 720°, so the fundamental is rpm/120: 15.8 Hz at idle (1900 rpm) and 83–89 Hz at rated power.
- RDW stationary noise: 85 dB (E4), 88 dB (E5), 86 dB (E5+).
- Details in sound.json.

## 4. Fiche diagrams to follow, per assembly

`fiche/` holds 112 unique diagrams, named `<assembly>__<variant>_<title>.jpg`.

**2018 EMEA diagrams**
- These carry the Aprilia catalogue page number, e.g. frame p8, swingarm p9, front body p12, rear body p14, fork p19, wheels p21/22, exhaust p53.
- 800 × 602 px.

**Other variant-years**
- Their diagrams are MSP renders of the same figures.
- parts.json `assemblies[].diagrams[]` maps each variant to its local file.

**Modelling priority**
1. Frame (p8).
2. Swingarm (p9).
3. Cylinder head and valves, cylinder and piston, crankcase.
4. Exhaust.
5. Front and rear body.
6. Fork and wheels.

## 5. Still estimated or missing

- All exhaust geometry: no maker publishes lengths or diameters.
- Seat, bar and pivot coordinates: photo-based, slight 3/4 perspective.
- Rake and trail, steering-head position, footpeg position: not measured. Derive them from the scaled overlay if needed (±40 mm).
- E5+ (2025+) parts: no fiche; the body panel shapes are known only from press photos (`references/press-309135_*.jpg`).
- Paint colours: photo hex estimates only (colours.json).
