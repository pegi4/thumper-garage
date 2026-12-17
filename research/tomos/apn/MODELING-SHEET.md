# Tomos APN family: modelling sheet

**Coordinate system (project):** metres; +X forward; +Y up; +Z toward the rider's right. Ground plane is y = 0. The rear axle centre is at x = 0, z = 0. Values below are in mm unless stated.

**Basis codes:** **TN** = Tehnično navodilo APN 6 · **OM6S** = APN 6S/Alpino owner manual · **OM4** = APN 4 owner manual · **PC6** = APN 6 parts catalogue · **PC98** = 1998 APN 6S/Alpino parts catalogue · **PC10** = 2010 A6G Alpino / Hip Hop catalogues · **LF** = factory leaflet · **D** = derived · **E-line** = estimated from the PC98 cover line drawing (2.87 mm/px, ±5-7 %) · **E** = estimate, no source.

All numbers are also in `dimensions.json` / `service-data.json`, each with its source, quote and `verified` flag.

## 0. Variant tree (what changes the geometry or the visible parts)

| Member | Years | Wheels | Electrics | Frame | Tank | Headlamp | Distinguishing parts |
|---|---|---|---|---|---|---|---|
| colibri_a_on | 1972 | 2.50-18 | 6 V 17 W | Puch-MS-50-type pressed steel | 5.5 l steel | round | pedals, sprung saddle, semi-open chain guard, all red (LF) |
| apn_4 / 4 H / 4 K/KS / 4 M/MS | 1973-c.1984 | 2.50-18, OD 570 dyn. (OM4) | 6 V 17 W points | welded closed-section sheet steel (OM4) | 5.5 l, two welded halves (OM4) | Ø105 round | 4 H: high bar, backrest seat, panniers, speedo; K: kickstart; KS/MS: leg shield used as footrest; M: banana seat |
| **apn_6 early** | 1981-c.1986 | 2½-18 both (TN, LF) | 6 V 17 W points, Bosch-type external HT coil | new frame (TMS), primed 223.074 / painted 223.078 (PC6) | 217575, 4 l (TN) | Ø105 round on brackets | plastic side shroud 217.581 with "APN 6" decal 217.579 ×2; plastic front mudguard 217.442; big rectangular tail lamp; carrier 217.655 |
| **apn_6 late** | c.1987-89 (inferred, no dated source) | 2½-17 front (044.967) / 2¾-17 rear (044.969), PC6 PDF p.36/38 | 12 V 25/25 W, regulator 221.582, still points | same frame | same | round | = PC6 as transcribed (13/32 sprockets, 94-roller chain) |
| apn_6s A (226 600) | 1988- | 2½-17 / 2¾-17 (OM6S) | 12 V 50 W electronic (OM6S) | 223074 "za Bing" (= APN 6) | 217575 | square 226488 | Bing 1/12/346; no brake-light switch; tail 222068; mirror 223255; decal APN-6S |
| apn_6s B (226 660) | 1990s | same | same | 226664 | 217575 | 226488 | Dell'Orto SHA 14-12P MJ 51; stop lamp 222063 |
| alpino C (226 730) | 1988-1998 | same | same | 226793 | painted 226756 + rear tank cover 226754/53 | 226741 with pilot lamp | indicators, speedometer 226748, rear mudguard 226729 "D12", decals ALPINO + ON-OFF-RES, MJ 49 |
| alpino D (226 740) | 1990s | same | same | 226778 | as C | 226488 | speedometer, no indicators |
| apn_6s PTT E (226 700) | 1990s-2012 | same | same | 226684 | 217575 | 226488 | front mudguard 226690, speedometer 226712, extra fender plate parts |
| alpino_45 (A6G) | c.2006-2016 | (silver wheels, size not in catalogue) | INEL CDI 12 V 80 W | 242306LAK | 217575 (still) | 227100 | A56 cylinder 233701, PHVA 14, black side shields S91, 12/33 |
| hip_hop (A8) | 2005-2017 | 16 in. (tube 3.00/3.25-16, rim 1.85-16) | as A6G | 241179/241043LAK | 241059 | 227100 "Saturnus" | front disc D230, big front carrier, covers front/middle/rear, 12/37 |
| tricikel_1976 | 1976 | 2× 8x3.5 front, 16x2.75 rear | 6 V 17 W | cargo, platform 1000x1000 | 11 l | – | wheelbase 1450, length 2350, width 1000, height 1030 (LF) |
| apn_7 | ? | 18 in. (photo) | ? | APN 4 type with chrome tank (photos) | chrome | round | only CC0 photos with "APN 7" decal; no document |

The APN 6 the user owned belongs to the **early** or the **late** row. Tell them apart by: 6 V vs 12 V bulbs, 18 vs 17 in. rims, and the tank/side-cover decal.

## 1. Primary dimensions

| Quantity | APN 6 (early) | APN 6S / Alpino | Basis |
|---|---|---|---|
| Wheelbase | **1180** | **1175** | TN p.2 / OM6S p.7 |
| Overall length | 1820 | 1820 | TN, LF / OM6S |
| Width / height | not given for the APN 6 (TMS prints 625 / 990 for A-ON, APN 4/4H/4K/KS and 4 M/MS; Dutch 4L 680 / 1150 with small bar) | not given | TMS / community |
| Dry mass | 55 kg | 55 kg | TN / OM6S |
| Tyres | early: 2½-18 front and rear, dynamic OD 570 (APN 4 figure); late (PC6): 2½-17 front / 2¾-17 rear | 2½-17 33J / 2¾-17 38J; OD ≈ 560 (D, ±15) | TN, OM4 p.11 / PC98 p.43, 49 |
| Rim / spokes | steel rim, 36 spokes Ø2.75 x 178 (APN 4); APN 6 spokes 219.462 ×36 | same hubs | OM4 / PC6 PDF p.36, 38 |
| Brakes | drums Ø105, shoes 25 wide, front and rear; Al hub with steel liner | same | OM4 p.11, BR-1976 |
| Suspension travel | front 60 / rear 60 | front 70 / rear 56 | TN / OM6S |
| Rear shock | 2 dampers 219.190, oil 48 cm3 each | (A6G: L = 298, black spring cover) | PC6, TN / PC10 |
| Head angle | ≈ 27° from vertical | ≈ 27° | **E-line ±3°** |
| Swingarm pivot | ≈ x 360, y = axle + 25 | same | **E-line ±40** |
| Crank centre | ≈ x 575, y = axle + 35 | same | **E-line ±40** |
| Head tube top | ≈ x 915, y = axle + 525 | same | **E-line ±40** |
| Seat top | ≈ 850 above ground | ≈ 850 | **E-line ±60** |
| Grip top | ≈ 1060 above ground | ≈ 1060 | **E-line ±70** |

To refine: photograph the real bike in exact side view. Scale it by the wheelbase (1180 or 1175) and check the scale against the tyre OD.

## 2. Part-by-part build list (APN 6; part numbers from PC6, diagrams in `fiche/apn6_g*.jpg`)

| # | Assembly (PC6 group) | Diagram | Shape notes for modelling |
|---|---|---|---|
| 1 | Crankcase, fan (vgradni motor 223.081, crankcase 208.073, fan cowl 207.754, fan rotor 206.321, fan housing 206.322) | g01 | Fan-cooled: the cowl encloses the cylinder; the fan is on the magneto (left). Silver/natural Al |
| 2 | Cylinder, piston, crank, clutch (cyl+piston 208.868, head 207.747, piston Ø38 x 55 pin 10, crank 205.611, main bearings 17x40x12 ×2) | g02 | Square cast-iron cylinder with Al head (OM4), inclined forward. Wet multi-plate clutch on the right crank end. APN 4: 3 outer + 5 inner plates (OM4 p.10). APN 6 (PC6 PDF p.10): outer 200.114 ×2, inner 208.014 ×2 + 208.015 ×2, 4 springs 207.409; count on the real engine |
| 3-5 | Gearbox (4-speed, front sprocket Z13 207.130), shift, kickstart | g03-g05 | Shift pattern 1 down, 2-3-4 up (TN p.5). TN does not say which side the shift and kick levers are on; Fig. 2 is a right-side view that labels gear lever 16 and kick lever 20. OM4 p.9 puts the APN 4 gear lever on the left. Check on the real bike (verify-apn) |
| 6 | Magneto (flywheel 222.042, lighting coil 222.045, breaker 204.277, condenser 204.278, HT coil "Bosch" 219.509) | g06 | External HT coil on the frame |
| 7 | Carburettor 219.999 = **Bing 1/12/346** (PC98 p.21); MJ 60 (209.998), needle jet 2,17 A | g07 | APN 4 had Bing 1/12/226 MJ 64 (OM4). Air filter 222.651 in the frame (OM4: "dry air cleaner built into the frame") |
| 8 | **Exhaust** 217.748 complete: shell 209.712, pipe 217.749, cords 205.316/205.315, ring 203.706, baffle "zaslonka" 213.280, end piece "končnik" 211.697, bracket 219.938/205.896, gasket 203.862/227149 | g08 | Same part number on the APN 6, all 1998 6S/Alpino models and (pipe) later. Long tapered black silencer under the right side, parallel to the swingarm. Removable end piece + baffle (TN: clean by unscrewing the end nut) |
| 9 | Frame (primed 223.074 / painted 223.078), front mudguard 217.442, plastic side cover 217.581, rear mudguard 217.452, carrier 217.655, footrests 217.174, brake pedal 219.923, **decal "APN 6" 217.579 ×2** | g09 | Pressed-steel backbone: head tube → spine under the tank → vertical seat-post box → rear box section carrying the seat and carrier. Side shroud (item 8 "Plastični pokrov") covers the gap between spine and engine |
| 10 | Tank 217.575 + cap 217.576 + tap 217.577; seat 217.492 on hinges 217.641 ×2 with lock 217.647 | g10 | Tank sits on top of the spine (rubber rings 208.323). Seat hinges at the front; tool tray under the seat (LF 1986). Tank outline: PC98 tank diagram p.30 (`fiche/apn6s_alpino_1998_g10_tank_seat_decals.jpg`) |
| 11 | Swingarm painted 219.642 / primed 219.643, pivot 219.158, chain guard 219.114/115, dampers 219.190 ×2, stand 206.068/069 | g11 | |
| 12 | Front fork complete 223.090, sliders L 223.085/086, R 223.088/089 (painted/primed), headlamp brackets 222.531-534, head bearings 42 balls Ø5 (044.535) | g12 a/b | Telescopic, oil 40 cm3/leg SAE 30 (TN) |
| 13 | Handlebar 214.810, throttle 219.921, grips, cables | g13 | Same bar 214810 on all 1998 models |
| 14 | Front wheel complete 222.538: rim 211.749, hub 222.541, speedo drive 205.763, bearings 6201 | g14 | |
| 15 | Rear wheel: bearing 6203-2Z, cush drive 209.747, **sprocket Z32 207.797**, **chain 94 rollers 200.633** | g15 a/b | Chain on the left |
| 16 | Electrics: headlamp 222.638 (12 V 25/25 W), horn 221.440, switch 219.048, tail lamp 217.120 (12 V 5 W), regulator 221.582 | g16 | Early 6 V bikes: headlamp Ø105 6 V 15/15 W, tail 6 V 3 W (TN) |
| 17 | Tools | g17 | |

For the 6S/Alpino, the same list maps to `fiche/apn6s_alpino_1998_g*.jpg` and `parts.json` → catalogue `PC-APN6S-ALP` (rows with `applicabilityCodes` A-E).

## 3. Instruments and controls
- APN 6 (TN fig. 2): no speedometer listed in PC6. Left switch with lights O/K/D, horn, stop/kill. Carb tickler and cold-start button. Lever free play 10-15 mm.
- APN 6S A/B: no speedometer. Alpino C/D and PTT E: round speedometer 226748/226712 in a housing 213807 on the headlamp (12 V 1.2 W lamp).
- Alpino C only: indicators 219552 (12 V 10 W) and a green pilot lamp 221863.

## 4. Engine internals needed for an animated model
- Bore 38, stroke 43, 49 cm3. CR 6.5:1 (6 V era) / 9:1 (6S OM) / 10:1 (A6G web).
- Piston Ø38 x 55 mm, pin Ø10, small-end bush 10x14x13. Main bearings 17x40x12. Rod length is **not documented**.
- Gearbox overall ratios (APN 4, 12/34): 1:50 / 1:26 / 1:18.5 / 1:14.3; km/h per 1000 rpm 2.15 / 4.10 / 5.86 / 7.50 (OM4). APN 6 top speeds per gear: 15 / 25 / 35 / 48 km/h (TN p.5).
- **Port timing: unknown.** No factory figure exists online. Needs measurement.

## 5. Owner measurements still needed (APN 6)
1. Exact side-view photo, plus wheelbase and tyre OD check.
2. Head angle, trail, seat height, swingarm length, pivot position.
3. Tank and side-cover outlines (tracing or a scan of the part).
4. Port heights and widths, and rod length (for sound/engine simulation).
5. The bike's colour and decals (1986 leaflet: orange-red frame, black tank/seat/plastics; survivors also silver).

## 6. Verification
Checked by the verify-apn pass on 2026-12-17; see `VERIFICATION.md`. Corrections: the late APN 6 rear tyre is 2¾-17; the APN 6 clutch-plate count differs from the APN 4; the side of the kick and shift levers is unverified; PC6 page numbers are now 1-based PDF pages.
