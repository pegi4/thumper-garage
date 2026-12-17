# Modelling sheet: Tomos late automatics A52 / A55 (automatic_modern)

What you need to build each member part by part, and where each number comes from. Values are in mm unless noted. Tags follow research/DATA-MODEL.md. **Hard points that no factory source gives are marked `estimated` with a tolerance.**

## 0. Shared building blocks (all 18 members)

| Block | Spec | Source |
|---|---|---|
| Engine | 49 cc 2-stroke single, air-cooled, bore x stroke 38 x 43. 2-speed automatic (centrifugal clutches), chain final drive, pedal or kick start (+ e-start on EX / e-start / Racing / Streetmate / Revival TS) | TSI-KAT16 p.18; OM-SM p.24 |
| Top end A (A26 vehicles: Streetmate, Revival TS, Racing, Funtastic?, US A55 models) | Factory "A56" = US "A55". Aluminium **Nikasil** finned cylinder (233711), head 233702, closed piston 37.95 / length 50, piston-port intake, PHVA 14/10 carb, stud M7/M6x115. Exhaust port ~25° different from A35 | TSI-SM45 p.5; TF-SMTUNE p.16, p.23 |
| Top end B (A24/A34 vehicles + Youngst'R XL) | "A52": cast A5/Colibri-type cylinder 229402/229404 (black), head 223466/229288, piston 227868 38.0 x 50, reed valve, SHA 14-12/14-9 carb | TSI-CXL p.5; OBN-FLXXL p.5 |
| Bottom end | A35 crankcase family. Crankshaft 223421, engine sprocket Z26 209078 (Z20 for 20 km/h), starter chain 32 rollers #35, sprocket Z25 | all catalogues |
| Exhausts | A55 catalyst pipe with straight ~20 mm ID bend (45) or S-bend 17 mm (25). 236213 on Youngst'R/Flexer/Sport'R; 233724 "EXHAUST A26-B" on Streetmate | TF-SMTUNE p.23; TSI-SM45 |
| Engine modelling detail | Use the catalogue exploded views `fiche/<cat>/p04..p16_*.png` (crankcase, clutch, gearbox, starter, magneto, oil pump, carb). Every ref has a part number and qty in `parts.json` | parts.json |
| Engine position | Crank centre ≈ 540 behind the front axle and ≈ 345 above ground on the 1195 mm chassis. Cylinder inclined forward about 55-65° from vertical | **estimated** from OM-REV Fig.4 (tol ±30 mm, ±8°) |

The internal gear ratios, port timing (degrees), crank/con-rod lengths and clutch engagement rpm are **not published**. See Gaps.

**Final drive (factory parts catalogues, verified 2026-12-17).** Engine sprocket Z26 (209078) on all models, Z20 (236345) on the Classic XL 20 P.

| Model | Rear sprocket | Chain (rollers) |
|---|---|---|
| Streetmate 45 / Revival TS 45 | Z31 ("REAR WHEEL Z31", TSI-SM45/TSI-REV p.33) | 104 (236936, 1.309 m) |
| Streetmate 25 | Z37 (TF-SMTUNE, community) | - |
| Racing 45 / Racing 25 | Z26 / Z31 | 98 / 101 |
| Youngst'R XL 45 / 25 / 20 | Z20 / Z31 / Z37 | 95 / 100 / 100 |
| Classic XL 45 K / 25 P / 20 P | T22 / T33 / T33 | 90 / 95 / 92 |
| Standard 25-XL, Flexer 25-XL | Z33 | 93 |
| Quadro 25-EX | Z33 | 90 |

The A5-type ("A52") 45 km/h versions run about 0.77 times the rear sprocket of the A56 ("A55") 45 km/h versions on the same wheel size, although both catalogues list identical gearbox parts. This is unexplained and matters for the drivetrain sim.

## 1. Platforms

| Platform | Members | Wheelbase | Length | Seat | Tyres F / R | Brakes F / R | Rear suspension | Dry mass |
|---|---|---|---|---|---|---|---|---|
| **P16-1080** (A34 frame, frame = fuel tank) | standard, luxe, quadro, classic_xl, roadie, xl45_taxxity, sprint_a55 (EU Sprint Sport), st_lx_a55 (US, similar) | 1080 (TSI-KAT16, NL-KAT11, TSI-WEB17) | 1640 | 780 | 2.25-16 / 2.25-16; Standard 25-XL rear 2.50-16 per its parts catalogue (233107); KATALOG-2016 prints 2,5-16 for all (conflict) | drum 105 / drum 105 | swing arm, 2 shocks | 52-64 kg by version |
| **P16-1115** (A24 Flexer frame) | flexer, sport_r (Sport'R / FunSport'R) | 1115 | 1695 | 800 | 2.50-16 / 2.50-16 (parts catalogues 233107; the 2017 page's 2.25-16 is a template copy; FunSport'R rear 2.75-16) | drum 105 / 105 | 2 shocks | 50-57 kg |
| **P12** (12-inch, mono-shock) | youngst_r, funtastic, racing, arrow (US); pack_r variant | 1160 (Pack'R EX 1155) | 1655 (Pack'R 1650) | 790-810 | 120/70-12 tubeless (Pack'R 3.00-12) | disc 190 / drum 110 (Pack'R drums 105) | swing arm + central shock | 62-65 kg |
| **P17** (retro, 17/16) | streetmate, revival_ts | 1195 | 1800 (Streetmate) / 1826 (Revival TS) | 790 / 800 | 2.75-17 (Streetmate), 2.50-17 (Revival TS brochures; its parts catalogue lists the Streetmate 2 3/4-17 tyre 236432) / 3.25-16 | disc 230 / drum 105 | 2 shocks | 68-72 kg |
| prototype | street_soul | - | - | - | - | - | "twin-tube frame" | **no data** |

Sources per value are in `dimensions.json`: filter by member and key `vehicle.wheelbase`, `vehicle.length`, `rider.seat_height`, `vehicle.mass_dry`, `wheel.front.tyre`, etc.

## 2. Hard points

The origin is the front axle on level ground. +x runs rearward and h is height above ground. The `tol` column is mandatory for estimated values.

### P17 (Streetmate / Revival TS): measured from the OM line drawing (references/side_views/revival_om_fig4_rightside.png)

The drawing is from the owner's manual of the **A35-engine Revival** (lineup `revival_a35`, 2002-04), which shares the 1195 mm wheelbase with the Revival TS and Streetmate. Treat the frame as the same family, not proven identical.

Scale: x 3.57 mm/px (wheelbase), y 3.43 mm/px (tyre heights).

| Hard point | x | h | Tag | tol | Note |
|---|---|---|---|---|---|
| front axle | 0 | 281 (Revival 2½-17); 286 (Streetmate 2¾-17) | derived (tyre OD/2) | 5 | wheel.front.tyre.od |
| rear axle | 1195 | 286 (3.25-16) | oem-brochure + derived | 5 | WB from TSI-WEB12 / NL-KAT11 |
| steering head top | 264 | 892 | estimated | 30 | drawing px (205,140) |
| steering head bottom | 211 | 737 | estimated | 30 | drawing px (190,185) |
| rake (steering axis from vertical) | ≈ 24° | - | estimated | 3° | fork line in drawing |
| swingarm pivot | 675 | 326 | estimated | 40 | drawing px (320,305) |
| swingarm length (pivot to axle) | ≈ 520 | - | estimated | 40 | |
| crank centre | 543 | 343 | estimated | 30 | flywheel cover centre |
| seat top (mid) | ≈ 870 | 789 (spec 790/800) | oem-brochure (h) / estimated (x) | 20 | check: drawing gives 789 |
| tank (Revival separate teardrop tank) | ≈ 210-480 | top ≈ 755 | estimated | 30 | drawing px x 190-265, top y 180 |
| rear shock eyes | upper ≈ (835, 720), lower ≈ (965, 440) | - | estimated | 40 | drawing px (365,190) / (402,272) |
| fork travel / shock travel | 71 / 41 (Streetmate), 70 / 40 (Revival) | - | oem-manual | - | OM-SM p.25, OM-REV p.5 |
| front disc | Ø230 | - | oem-brochure | - | |
| rims | front 1.50A x 17 / 36 spokes L176; rear 1.85 x 16 / 36 spokes L145 | - | oem-manual | - | TSI-SM45 front/rear wheel |

### P16-1080 / P16-1115 / P12: no side drawing found

Use the spec values plus ratios transferred from P17. All are `estimated` and low confidence. Refine them from `references/tomos_si_2017/*.jpg` and the frame fiche.

| Hard point | P16-1080 | P16-1115 | P12 | tol |
|---|---|---|---|---|
| axles | 0 / 1080 at h = 260 (2.25-16) | 0 / 1115 at h = 267 (2.50-16) | 0 / 1160 at h = 236 (120/70-12) | 5 (derived) |
| steering head top (x, h) | (230, 860) | (240, 880) | (250, 820) | 50 |
| steering head bottom | (190, 700) | (195, 720) | (205, 650) | 50 |
| rake | ≈ 24-26° | ≈ 24-26° | ≈ 25° | 4° |
| swingarm pivot (x, h) | (600, 300) | (620, 300) | (640, 300) | 50 |
| crank centre | (480, 320) | (500, 320) | (530, 300) | 50 |
| seat top | h = 780 (spec) | h = 800 (spec) | h = 790-810 (spec) | 10 |
| fuel tank | inside the frame spine (4.0 l incl. 0.5 reserve) | in frame (3.5 l) | under seat/in frame (3.5 l) | - |
| oil tank | 1.0 l (XL/EX) | 0.8 l (XL/EX) | 0.8 l | - |
| rims | Classic XL 1.20 x 16, 36 spokes L149, tyres 2¼-16 38J black/white wall (TSI-CXL); Standard/Quadro/Flexer cast 5-spoke wheels (photos) | cast | 12-inch cast, Ø190 disc (236425) | - |

## 3. Per-member notes

The sheets list what to model and which variants exist.

| Member | Base catalogue (parts.json) | Variants to model | Distinguishing parts / looks | Key refs |
|---|---|---|---|---|
| flexer | flexer25_si, flexer25xl | Flexer (mix), XL (oil pump), EX (e-start), SM, Delivery (box, screen, yellow), 25/45 | Long single-piece frame cover, square headlight, black 5-spoke wheels (EX) | si2017 flexer*, tomos_nl flexer, fiche/flexer25xl |
| standard | standard25xl | Standard (mix), Standard XL (pump), 25/45 | Tubular A34 frame, rear rack, cast wheels | standard_00/_04, fiche/standard25xl |
| luxe | (standard25xl platform) | 25-Luxe, Luxe e-start, Luxe EX/XL | Front basket (white or black), chrome details | luxe_01/_03, NL-KAT11 p.8-9 |
| quadro | quadro25ex | Quadro, Quadro XL, Quadro EX (e-start) | Square headlight fairing | quadro_00/_02, fiche/quadro25ex |
| classic_xl | classic_xl | Classic (2005 & 2017 mix), Classic XL 45 K / 25 P / 20 P | Round chrome headlight with speedo, spoked wheels with white-wall tyres, chrome rear guard | classic_02/_03, tomos_nl classic |
| pack_r | (youngstr_xl platform) | Pack'R e-start, EX 25 | 3.00-12 tyres, WB 1155, central shock, rack/box | tomos_nl packrestart, NL-KAT11 p.12 |
| sport_r | (flexer platform) | Sport'R 25 (red), FunSport'R e-start 25 (black, double headlight, 2.50/2.75-16) | | TSI-WEB12 funsportr-25 |
| youngst_r | youngstr_xl | 45-XL / 25-XL / 20-XL pedal; Full; EX (magic white) | 120/70-12, red shock (236318), disc 190 | tomos_nl youngstr, fiche/youngstr_xl |
| funtastic | (racing_si platform) | 25/45 | "Izvedenka modela Racing", two-part headlight, longer seat, black/red, orange | funtastic_00/_03 |
| racing | racing_si, racing45_en | Racing 25/45, Racing AT 45, Racing TT (LED indicators, carbon mirrors; US 2017-18 light green) | A56 engine, PHVA, e-start, coloured wheels | racing_00/_01 |
| revival_ts | revival_ts45 | 25/45 SI/NL; US 2004-13 | Separate teardrop tank, raised bars, chrome, 2.50-17/3.25-16, disc 230 | side_views/revival_*, tomos_nl revivalts |
| streetmate | streetmate45 | 25/45, US Streetmate, Streetmate R (2008-13) | Chrome rims 1.50x17/1.85x16, side covers chromed (C51), luggage space in tank housing | side_views/streetmate_*, tomos_nl streetmate |
| arrow | (youngstr_xl platform) | Arrow 2005 (silver/black, silver/red), Arrow-R 2006-08 | 120/70-12, single shock, double headlight; dry 140-143 lb, seat 31.5 in | TUSA-04/07, MYR-VIN |
| sprint_a55 | (Sprint/Targa lineage, OBN-SPT) | US Sprint 2007-13 (premix, black), Sprint Classic 2017-18 (ivory, chrome spokes), EU Sprint Sport 2017 (1080/1640/780) | | sprint_00/_04 |
| st_lx_a55 | (Targa/Targa LX lineage, OBN-SPT) | ST, LX 2007-13 US | 2.25-16 drums 105; LX 1.06 gal tank (1.5 gal per Myron), 119 lb | TUSA-07, MYR-VIN |
| roadie | (standard25xl platform) | Roadie (mix), Roadie XL (pump) | Leather side boxes, chrome rims, retro; 54 kg | TSI-WEB17 roadie (photos not archived) |
| street_soul | - | 2005 EICMA prototype | twin-tube frame | no technical data or photos found |
| xl45_taxxity | (standard25xl platform) | Taxxity NL 2005-08 | 2.25-16, 50 kg, zwart / magic blue metallic | tomos_nl taxxity |

## 4. Gaps

The following could not be found in public sources:
- Internal primary/1st/2nd gear ratios and clutch engagement speeds.
- Port timing in degrees and port heights.
- Con-rod length.
- Exhaust pipe geometry beyond the flange IDs.
- Steering head angle, trail and swingarm pivot for any member (estimated above).
- Vehicle width and height (only length, wheelbase and seat height are published).
- Body paint codes or RAL for body colours (only Tomos numbers 070 and 064 from a community document).
- Roadie photos (not archived) and the Street Soul prototype.

Buying the A55 cylinder 233711 ($190 at Myron's) or measuring a real bike would close the engine gaps. See SOURCES.md §6.
