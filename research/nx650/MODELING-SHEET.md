# Honda NX650 Dominator (RD02): modelling sheet

**Garage correction, 21 December 2026.** The early RD02 in the simulator uses a 1,435 mm wheelbase. The [manual follow-up](FOLLOWUP.md) identifies the 1,442 mm datum used for the photo measurements below as a later edition. The [1988 Motociclismo road test](https://www.motosclasicas80.com/images/pdf/Honda_NX650_Dominator_Motociclismo_n%C2%BA1061_1988.pdf#page=5) also reports 1,435 mm for the early machine. The garage shifts both ends of the steering head and the front axle together by 7 mm towards the rear, keeping the rake and 115 mm trail. The original drawing and photo coordinates below remain as the reference for that conversion. Steering-head placement is an estimate.

Written by verify-nx650 on 2026-12-16. Every number has a source tag:

- **OEM**: Honda service manual SM88 (US '88-'89), owner's manual OM (EU, c.1991) or the Honda parts book via cmsnl (PC88E). Page images are in `pages/`.
- **AM**: aftermarket maker's published spec.
- **DER**: computed from OEM numbers. The formula is shown.
- **PHOTO**: measured from the Honda studio side photo `fiche/model-photos/cmsnl-nx650-1991-m-england-3898.jpg`. The measured points are marked on `pages/verify_photo1991_measurement_points.png`.
- **EST**: estimated. Replace it when better data turns up.

Treat every PHOTO or EST value as ±20–30 mm.

## 0. Which bike, which numbers

- The **white/blue scheme** is in the **1990 (L) and 1991 (M) European catalogues**, not in 1988. Its paint codes are NH-196 white and PB-182 blue on the tank, cowls, fenders and side covers. The frame is PB-198 blue, the seat PB-27L blue and the swingarm NH-146M silver. These codes come from the `colours.json` perCatalogue entries for 1990 and 1991. The 1988 EU schemes are R134 red, NH1 black and PB198 blue.
- The 1990+ bike has a different part number than 1988 for these parts:
  - tank: 17510-MN9-872 (1988: 17500-MN9-000/010)
  - fairing side cowls: 64200/64210-MW2
  - seat: 77200-MW2
  - swingarm: 52100-MW2-780 (1988: 52100-MN9-000)
  - shock: 52400-MN9-871
- This sheet therefore uses the **EU owner's manual figures**, which describe the same era: wheelbase 1442, length 2185, height 1223, trail 115 and tank 16 L. The US '88-'89 service manual gives 1435 / 2195 / 1220 / 117 / 13 L. Shop-manual tolerances apply to both, because the engine and chassis are the same RD02.
- All rear brake data in the SM is for the **US drum**. EU bikes have a **rear disc** on the right side, from fiche F__1300/F__1400.

## 1. Coordinate system

All values are in metres:

- **+X** forward
- **+Y** up
- **+Z** to the rider's right
- ground is y = 0
- the rear axle is at x = 0

The bike is symmetric about z = 0 unless a part is listed as left (−Z) or right (+Z).

### 1.1 Photo calibration (for PHOTO values)

- The image is the cmsnl 1991 M England studio photo, 750×563 px. It shows the right side, front facing right, taken with a long lens.
- Rear axle is at px (176, 409.5) and front axle at (604, 403.5). The ground line is py = 503.
- Scale is 1442 mm / 428 px = **3.369 mm/px**. Then X = (px−176)·3.369 and Y = (503−py)·3.369 + 10 mm.
  - The +10 mm moves the bike from loaded to unladen tyre height. Measured loaded radii are 315/337 mm against nominal 324/348 mm.
- Scale checks against OEM figures:

| Check | Photo | OEM | Error |
|---|---|---|---|
| Ground clearance (skid plate) | 256 mm | 255 | 0.4% |
| Windscreen top | 1246 mm | overall height 1223 | +1.9% |
| Overall length | 2207 mm | 2185 | +1.0% |

- Tops of wide parts such as the seat and tank read 30–60 mm high. The camera sits above the bike, so the far edge of the top surface shows. Do **not** use the photo for seat height; use OEM 0.870.

### 1.2 Key chassis points

| # | Point | X | Y | Z | Source / derivation |
|---|---|---|---|---|---|
| P1 | Rear axle centre | 0.000 | 0.324 | 0 | DER: nominal radius 120/90-17 = 17·25.4/2 + 0.9·120 = 323.9 mm |
| P2 | Front axle centre | 1.442 | 0.348 | 0 | OEM wheelbase 1442 (OM p81, EU; SM 1-3 US = 1.435). Y is DER: 90/90-21 = 21·25.4/2 + 0.9·90 = 347.7 mm |
| P3 | Rear tyre contact | 0.000 | 0 | 0 | — |
| P4 | Front tyre contact | 1.442 | 0 | 0 | — |
| P5 | Steering axis meets ground | 1.557 | 0 | 0 | DER: wheelbase + trail 115 (OM p82; US 117) |
| — | Steering axis direction (going up) | −0.4772 | +0.8788 | 0 | OEM caster 28°30′ (SM 1-3, OM p82). Line: x = 1.557 − 0.5430·y |
| — | Fork offset (axis to axle, perpendicular) | 0.065 | — | — | DER: R·sin28.5° − trail·cos28.5° = 165.9 − 101.1 = 64.8 mm (63.1 with US trail). Assume all of it is in the triple clamps (EST) |
| — | Fork-tube centreline (side view) | — | — | — | DER: through P2, parallel to the axis: x = 1.442 − 0.5430·(y − 0.348) |
| P6 | Bottom bridge underside, on steering axis | 1.089 | 0.862 | 0 | PHOTO: tops of the fork boots at py ≈ 250. SM 12-16 says to pull the boots up to the bottom bridge |
| P6' | Same height, on fork-tube line | 1.163 | 0.862 | ±0.095 | DER from P6. Fork half-spacing is EST |
| P7 | Head tube bottom bearing | 1.076 | 0.885 | 0 | EST: P6 + bridge thickness ~25 mm |
| P8 | Head tube top bearing | 0.981 | 1.060 | 0 | EST: head tube about 0.20 m long along the axis. Not documented |
| P9 | Top bridge top face, on fork-tube line | 1.042 | 1.085 | ±0.095 | EST. Implies fork length (axle to top of tube) ≈ 0.84 m |
| P10 | Swingarm pivot (bolt centre) | 0.510 | 0.408 | 0 | PHOTO: pivot cap 90302-MN9-000 at px (327.5, 385). 1988 US photo gives about 0.53 m (perspective). Swingarm length is about 0.517 m at about 9.4° up from the rear axle |
| P11 | Swingarm pivot bolt | — | — | ±0.13 | EST width. OEM: bolt 90121-MN9-000, M14 (U-nut 14 mm, 110 N·m, SM 1-6) |
| P12 | Rear tyre front edge | 0.324 | 0.324 | 0 | DER (PHOTO 0.317) |
| P13 | Front-most point (front tyre) | 1.790 | 0.348 | 0 | DER: P2 + R |
| P14 | Rear-most point (number-plate stay or mudflap) | −0.395 | ~0.42 | 0 | DER: 1.790 − OEM length 2.185 (PHOTO −0.418) |
| P15 | Windscreen top = overall height | ~1.14 | 1.223 | 0 | OEM height 1223 (OM p81). X is PHOTO |
| P16 | Seat height (lowest point of seat top, rider position) | ~0.38 | 0.870 | 0 | OEM 870 (SM 1-3, '88-'89). X is PHOTO. The 1990+ seat 77200-MW2 may sit higher (photo silhouette ~0.92) |
| P17 | Lowest point (skid plate) | 0.57–0.99 | 0.255 | 0 | OEM ground clearance 255 (SM 1-3). X range is PHOTO |
| P18 | Overall width (handlebar or knuckle guards) | — | — | ±0.445 | OEM 890 (SM 1-3, OM p81) |

### 1.3 Other silhouette points (PHOTO unless marked)

| Point | X | Y | Z | Note |
|---|---|---|---|---|
| Seat rear end (top) | −0.21 | 0.95* | 0 | *reads high, see 1.1 |
| Seat front, rising onto tank | 0.64 | 1.00* | 0 | seat runs up over the tank rear |
| Rear rack top | −0.22 … −0.09 | 0.99 | ±0.10 EST | carrier 50310/50320-MN9 |
| Tail-light centre | −0.31 | 0.91 | 0 | F__2700 |
| Fuel-tank top (highest) | 0.86 | ~1.00–1.04* | 0 | 13 L ('88-'89 SM) / 16 L (OM, 1990+ tank) |
| Headlight centre (inside cowl) | ~1.23 | ~1.06 | 0 | EST, behind the visor |
| Front fender tip | 1.60 | 0.69 | 0 | high (motocross-style) front fender |
| Handlebar grip end | 0.84 | 1.115 | ±0.43 EST | bar width about 0.86 m EST (overall width 0.89 OEM) |
| Mirror top | 0.88 | 1.42 | ±0.30 EST | not counted in OEM overall height |
| Muffler tip, R and L (twin mufflers) | −0.09 | 0.744 | ±0.16 EST | fiche F__2000: two silencers, 18310 (R) and 18410 (L). Body diameter about 0.10 m (PHOTO) |
| Muffler body front end | ~0.10 | 0.745 | ±0.15 EST | hidden behind the side cover |
| Right crankcase (clutch) cover boss centre | 0.681 | 0.465 | +0.11 EST | round, radius about 0.084 m (PHOTO) |
| Crankshaft axis | 0.80 | 0.435 | 0 | EST: about 0.12–0.13 m ahead of the clutch. Primary gears 34/69 (SM 1-4), gear module unknown |
| Cylinder axis | — | — | — | OEM: tilted 15° forward from vertical (SM 1-3). Line from the crank: direction (+0.259, +0.966) |
| Cylinder-head top (cam cover) | ~0.91 | ~0.81 | 0 | EST, sits under the tank front |
| Countershaft (front sprocket), left side | 0.585 | 0.39 | −0.09 EST | EST, about 75 mm ahead of the pivot |
| Rider footpegs | 0.62 | 0.39 | ±0.20 | EST, not measurable in the photo (hidden by watermark) |

## 2. Part dimensions

| Part | Key dimensions | Source |
|---|---|---|
| Front tyre | 90/90-21 54S. Nominal outside diameter 695.4, width 90 | OEM SM 1-3, OM p82. OD is DER |
| Rear tyre | 120/90-17 64S. Nominal outside diameter 647.8, width 120 | OEM SM 1-3, OM p82. OD is DER |
| Front rim | 21 in (bead seat 533.4). Width likely 1.60 (WM1) | the 21 in is OEM. Width is EST (ETRTO standard for 90/90-21); rim 44701-MN9-003 has no size in its name |
| Rear rim | 17 in (bead seat 431.8). Width likely 2.15 | EST (ETRTO), rim 42701-MN9-003 |
| Rim colour | gold (1988 red and 1991 white/blue photos) | PHOTO |
| Front spokes | 32 (SPOKE SET FR, qty 32) | OEM PC88E F__1000 ref 4, re-checked on the live page |
| Rear spokes | 16 + 16 = 32 | OEM PC88E F__1400 refs 6/7 |
| Front hub | bearings 2 × 6202 (15×35×11). Axle M12 (65 N·m). Disc face to rim side 22.25 mm | OEM F__1000 ref 24, SM 1-5, SM 12-8 |
| Rear hub | bearings 2 × 6203 (17×40×12) + 1 × 6204 (20×47×14) in sprocket flange. Axle M16 (95 N·m). Hub right face to rim side 8 mm. 6 cush rubbers | OEM F__1400, SM 1-6, SM 13-7 |
| Front disc (left side) | OD 256, ID 144, thickness 3.5 (service limit 3.0). 4 bolts 8×24; holes on a 118×166 rectangle | the 3.5 mm thickness and the bolts are OEM (SM 14-1, F__1000). OD, ID and holes are AM (NG Brakes 046), re-checked. A 4 mm NG disc is aftermarket |
| Front caliper (left) | twin-piston sliding caliper, cylinder bore 32.03–32.08 | OEM SM 14-1, F__0900 (CALIPER ASSY L.F) |
| Front master cylinder | bore 12.70 (1/2 in) | OEM SM 14-1 |
| Rear disc (EU, right side) | 43351-MN9-000/-010, 4 bolts 6×20. **Diameter ~220 EST** (fan site, not verified) | OEM part numbers F__1400. Diameter EST |
| Rear caliper (EU) | single piston, 43100-MN9-016 | OEM F__1300 |
| Rear drum (US only) | inside diameter 130.0 | OEM SM 13-1 |
| Fork | telescopic, travel 220. Spring free length 599.3. Oil 592 cc ATF, level 120 mm | OEM SM 1-3, 12-1, 12-15 |
| Fork tube OD | **41** (unverified) | Wikipedia, uncited. No OEM figure found |
| Fork boots | gaiters from the bottom bridge to the slider. Colour 51611-MM9-013 Z* | OEM F__0800, SM 12-16 |
| Fork length, axle to top of tube | ~0.84 m | EST from the geometry in 1.2 |
| Triple-clamp offset | ~65 | DER (see P5) |
| Steering stem | stem nut M24 (100 N·m). Adjusting nut M26. Bearings 2 × 91015-KV6-003 (catalogue name "B/BRG RAD N/COM": radial ball bearings, not taper) | OEM SM 1-5, F__0600 |
| Handlebar | steel pipe 53100-MN9-000. Upper holders M8 ×4, lower M8 ×2 | OEM F__0500, SM 1-5 |
| Rear shock | Showa single shock with Pro-Link. Rear wheel travel 195. Spring installed length 237.5 (range 235.1–239.9). Adjuster 1.5 mm per turn. Upper mount M10, lower M10 | OEM SM 1-3, 13-1, 13-15, 1-6 |
| Shock eye-to-eye | **unknown**, EST ~0.35 m | gap |
| Pro-Link | cushion arm 52460-MN9-000, connecting rod 52470-MN9-000. 6 needle bearings 91079-KA3-831. Bolts 10×70, 10×105, 10×43, 10×66, 10×100 | OEM F__2400 |
| Swingarm | NH-146M silver finish with a "PRO-LINK" decal; material not documented. Length ~0.517, pivot M14, 2 pivot needle bearings 91070-GC4-601 | OEM F__2300. Length is PHOTO |
| Final drive | 520 chain. 15T front. Rear 45T + 108 links (1988-90, JT) or 47T + 110 links (1991-94: JT, OM, Honda DE). Pitch diameters: 15T 76.4, 45T 227.6, 47T 237.7 | AM (JT, re-checked), OEM (OM p83, HDE). PD is DER |
| Rear sprocket mounting | centre bore 130, bolt circle 150, 6 × M10 | AM (JT JTR245/3). OEM bolt count from F__1400 |
| Engine | air-cooled RFVC SOHC 4-valve single. 100 × 82, 644 cc. Cylinder 15° forward. Dry weight 50 kg. Dry sump with oil in the frame tubes | OEM SM 1-3 |
| Piston | Ø100, pin Ø24, compression height ~29 | the 100/24 are OEM (SM 7-1). 29 is AM (Wössner, ProX), not re-checked |
| Engine mounting | 5 × M10 + 6 × M8 hanger bolts. Lower rear through-bolt 10×242 gives about 220 across the frame plates | OEM SM 1-5, F__2900 ref 33. Width is EST |
| Carburettor | Keihin CV single, ID VE81A (US). Main jet #155 (EU 33 kW) | OEM SM 1-3, HDE |
| Exhaust | 2 header pipes (PIPE A/B 18320/18321) from 2 ports. 4 joint nuts M8. Two silencers R/L, high under the seat | OEM F__2000, SM 1-6. Pipe diameters are **unknown** (gap) |
| Fuel tank | 13 L ('88-'89 US SM) / 16 L (EU OM c.1991; tank part changed in 1990). Reserve 2.5 L | OEM |
| Overall | L 2185 (EU) / 2195 (US and IG/IIG/ND). W 890. H 1223 (EU) / 1220 (US). WB 1442 / 1435. Seat 870. Ground clearance 255. Dry 152 kg, curb 168 kg | OEM OM p81, SM 1-3 |
| Lights | headlight 12 V 60/55 W (bulb 34901-MC7-601, probably H4, EST). Tail 5/21 W (EU) | OEM SM 1-4, OM p84 |

## 3. Fiche diagrams to follow, by assembly

The diagrams are Honda parts-book illustrations, reproduced by cmsnl. They are 1500 px GIFs. The 1988 J England set is in `fiche/`, also copied in `fiche/nx650-1988-j-england/`. The **1991 M England** set, for the white/blue bike, is in `fiche/nx650-1991-m-england/` under the same codes. The parts tables are in `parts.json` and `parts-catalogue_1988J_england.md`.

| Assembly | Fiche | Shop-manual drawing in `pages/` |
|---|---|---|
| Frame | F__2900 FRAME BODY (frame, engine hanger plates, skid plate, oil strainer/pipe) | sm88_5-0_engine_mounting_torque |
| Steering | F__0500 HANDLE PIPE/TOP BRIDGE, F__0600 STEERING STEM | sm88_12-0_front_wheel_suspension_exploded |
| Front fork | F__0800 FRONT FORK | sm88_12-14_fork_exploded |
| Front wheel / brake | F__1000 FRONT WHEEL, F__0900 FRONT BRAKE CALIPER, F__0400 FR. BRAKE MASTER CYLINDER | sm88_12-8_front_wheel_assembly_hub_offset, sm88_14-0_hydraulic_brake_exploded |
| Rear wheel / brake (EU) | F__1400 REAR WHEEL, F__1300 REAR BRAKE CALIPER, F__1200 REAR BRAKE MASTER CYLINDER | sm88_13-6_rear_hub_assembly, sm88_13-7_rear_wheel_hub_offset (US drum: sm88_13-10) |
| Swingarm / chain | F__2300 REAR FORK/CHAIN CASE | sm88_13-20_swingarm_exploded |
| Rear suspension | F__2400 REAR CUSHION | sm88_13-14_shock_assembly, sm88_13-15_shock_spring_length, sm88_13-16_shock_linkage |
| Bodywork | F__3100 COWL, F__0700 FRONT FENDER/DISC COVER, F__1700 SIDE COVER, F__2500 REAR FENDER, F__1600 SEAT (with rear carrier), F__3200 STRIPE/MARK | sm88_15-4_fairing_exploded, sm88_15-5/15-6_rear_fender |
| Fuel / air | F__1500 FUEL TANK, F__1900 AIR CLEANER, E__1700 CARBURETOR | sm88_4-0_fuel_system_exploded, sm88_4-5_air_cleaner_exploded, sm88_4-12_carburetor_exploded |
| Exhaust | F__2000 EXHAUST MUFFLER | sm88_15-7_exhaust_exploded |
| Controls / footrests | F__0300 SWITCH/CABLE, F__2100 PEDAL/STAND, F__2200 STEP, F__0200 METER | sm88_13-12_rear_brake_pedal_linkage, sm88_19-6_meter_assembly |
| Lights / electrics | F__0100 HEADLIGHT, F__2600 WINKER, F__2700 TAILLIGHT, F__1800 BATTERY, F__2800 WIRE HARNESS | sm88_20-1/20-2 wiring diagrams, sm88_1-9…1-17 routing |
| Engine top end | E__0100 HEAD COVER, E__0200 CYLINDER HEAD, E__0300 CAMSHAFT/VALVE, E__0400 CAM CHAIN, E__0500 CYLINDER | sm88_6-0_cylinder_head_exploded, sm88_7-0_cylinder_piston_exploded |
| Engine bottom end | E__1100 CRANKCASE, E__1200 PISTON/CRANKSHAFT, E__1300 BALANCER, E__0600 R. CRANKCASE COVER, E__0900 L. COVER/GENERATOR, E__0700 CLUTCH, E__0800 OIL PUMP, E__1000 STARTING MOTOR, E__1400 TRANSMISSION, E__1500 KICK STARTER (1988 only; not in the 1991 set), E__1600 SHIFT DRUM | sm88_10-0_crankcase_exploded, sm88_8-0_clutch_exploded, sm88_9-0_alternator_starter_clutch_exploded, sm91_11-0_transmission_exploded |

## 4. What is still missing for an exact model

1. **Frame drawing.** No OEM frame drawing with steering head, swingarm pivot and engine mount coordinates was found. The positions in 1.2 come from geometry plus the photo.
2. **Shock eye-to-eye, linkage pivots and the frame's upper shock mount.**
3. **Fork tube OD and length.** 41 mm is from an uncited web source. Slider OD, fork leg spacing and the triple-clamp offset breakdown are also unknown.
4. **Rim widths, rear disc diameter** (the 220 mm figure is unverified) and **header/silencer diameters**.
5. **Engine envelope.** Crankcase width and height and the head height are not documented. Crank position is EST.
6. **Seat, tank and cowl surfaces** have only photo silhouettes. A second, orthographic photo or an owner's measurement would tighten them.
