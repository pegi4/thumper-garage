# MODELING SHEET: Tomos 5-speed sport and enduro family (BT 50 / AT 50 / ATX 50 / NTX 50 / CTX 80 / Cross 50 Junior and Senior / TS 50)

**Coordinates.** Metres. +X points forward, +Y up, +Z to the rider's right. Origin is the rear axle centre projected to the ground: rear axle at x = 0, ground at y = 0. Hard points are given as (x, y).

**Basis codes.** Every value carries one of these:
- **D**: documented in a factory document (source in brackets; full quotes in service-data.json and dimensions.json).
- **R**: derived. Tyre OD = rim × 25.4 + 2 × section × 25.4 × 0.95, tolerance ±12 mm.
- **P**: photo-estimated. The tolerance is given. See references/index.json for the pixel points and scale.
- **M**: missing.

## 1. Shared engine (all 50 cc members)
- **Type.** Tomos 5-speed sport engine, 38 × 43 mm, 49 cc. Primary drive 15:61. Gear ratios 3.800 / 2.266 / 1.590 / 1.240 / 1.074. Wet 3-plate clutch. [D: WM p8; L78]
- **Same family across models.** The BT 50 S and CTX 80 catalogues share every gear-wheel part number (group 3).
  - The CTX 80 has its own 46 mm cylinder kit (226005) and engine 221901.
  - The BT 50 S is engine 221501, cylinder 211640.
  - The ATX 50 C A-C uses cylinder 221715. The ATX D uses the BT cylinder 211640.
- **Cylinder.** Forward-inclined, air-cooled, kick start. Carburettor behind the cylinder, with the PVC intake silencer under the seat (WM p36).
- **Exhaust.** WM p38 and p41 show two layouts (drawings in pages/wm_..._p41_exhaust_drawings.png):
  - "A" type on AT/BT: low pipe on the right with a long black silencer under the swingarm (see the BT 50 photo).
  - "B" type on ATX/NTX: high-level enduro pipe.
- **Engine position (BT 50).** Cylinder head centre at about (0.68, 0.41) m. [P ±0.05 m, ref_bt50_commons_Shabicht_CC0_left_side.jpg]

## 2. Hard points per member

| Member | Wheelbase | Front tyre / OD | Rear tyre / OD | Steering axis | Swingarm pivot | Seat top | L × W × H |
|---|---|---|---|---|---|---|---|
| **bt_50** (1985-1990, BT 50 S 1988) | 1.225 [D WM p7, OM p4] | 2.50-17 cast / 0.552 [R] | 2.75-17 cast / 0.564 [R] | ~31° from vertical [P ±3°]; top-yoke point (0.91, 0.81) [P ±0.04] | (0.39, 0.37) [P ±0.04] | 0.745 [P ±0.03] | 1815 × 670 × 1125 [D WM p3] |
| **at_50** (1983-1990) | 1.225 [D WM p7, OM p4] | 2.50-17 / 0.552 [R] | 2.75-17 / 0.564 [R] | as BT 50 (same frame as BT in WM: "in appearance similar") [P] | as BT 50 [P] | M | 1815 × 670 × 1125 [D]; NL 1850 × 695 × 1120 [D NL89] |
| **atx_50** (ATX 50 C 1984-1999) | 1.235 [D OM p4]; WM p7 prints 1.320 | 2.50-18 spoked / 0.578 [R] | 2.75-18 spoked / 0.590 [R] | M | M | M | 1950 × 745 × 1125 [D OM, NL89]; L88/TMS 1860; WM 2010 |
| **ntx_50** (~1986-1990) | 1.225 [D WM p7, suspicious with 18" wheels] | 2.75-18 / 0.590 [R] | 3.00-18 / 0.602 [R] | M | M (mono-shock) | M | 2010 × 760 × 1120 [D WM]; NL89 2080 × 750 × 1110 |
| **ctx_80** (1988-1993) | M (estimate 1.27 ± 0.06 from length 2010 vs NTX) | 2.75-18 / 0.590 [D CAT_CTX + R] | 3.00-18 / 0.602 [D + R] | M | M (single shock 295515) | M | length 2010 [D TMS] |
| **cross_50_junior** (1973-1978) | 1.24 ± 0.06 [P, 1973 leaflet] | 2.50-19 / 0.603 [R] | 3.00-17 / 0.577 [R] (TMS says 3.00-18 → 0.602) | fork ~24.5° [P ±3°] | M | M | 1900 × 820 × 1070 [D TMS] |
| **cross_50_senior** (1978) | M | 2.50-21 / 0.654 [R] | 3.50-18 / 0.626 [R] | M | M | M | 1930 × 820 × 1120 [D TMS] |
| **ts_50** | M: no factory document found. The member is listed only on en.wikipedia; it is UNVERIFIED that the model exists in this family. | | | | | | |

### Derivations
- **BT 50 side view.** Source: references/ref_bt50_commons_Shabicht_CC0_left_side.jpg.
  - Rear axle at px (741, 686); front axle at px (1666, 721).
  - The 926 px axle distance is set equal to 1225 mm, giving 0.756 px/mm (1.323 mm/px).
  - Scaling from tyre OD instead gives 0.709 px/mm, which implies a 1306 mm wheelbase. That is a ~6 % lens and perspective error, so the photo values carry ±40 mm.
  - The axle line is tilted 2.2° (front lower). The fork angle was corrected for this tilt.
  - The steering head is hidden by the fairing. The point given is the top-yoke region.
  - The pivot is hidden behind the side cover. It was placed by following the swingarm tube.
- **Cross 50 Junior (1973 leaflet).**
  - Axle distance is 1588 px.
  - Overall length (2365 px), scaled to 1900 mm (TMS), gives a 1276 mm wheelbase.
  - Tyre-OD scaling gives 1150-1250 mm. The estimate used is 1240 ± 60.

## 3. Per-member build notes (what to model)

### BT 50 / BT 50 S
- **Bodywork.** Frame-mounted half fairing with screen. PREDNJI ŠČITNIK 221531 + STEKLO 221171.
- **Instruments.** Twin clocks: speedometer 221519 and rev counter 221523.
- **Wheels and brakes.**
  - Cast 6-spoke wheels (rims 1.35×17 front, 1.60×17 rear).
  - 220 mm front disc (221330) with caliper 221142.
  - Rear drum 125 mm.
- **Rear suspension.** Twin shocks, 221031 ×2.
- **Fuel tank.** 9.5 l, 221055, shared with ATX.
- **Exhaust.** Low black silencer (IZPUŠNI GLUŠNIK KPL 221508).
- **Final drive.** 14/33 sprockets, 101-link chain.
- **Fork.** 28 mm tubes.
- **Exploded views.** fiche/bt50s_g01..g15.

### AT 50
- Same engine and frame family as the BT. Restricted engine: 1.6 kW at 9:1, or 1.3 kW / 7-7.5:1 in NL.
- Same cast wheels.
- **Rear brake.** 90 mm drum (BT: 125 mm).
- **Ignition.** CEV 12 V / 50 W magneto in NL.
- **Bodywork.** Small fairing (NL89 photo). Luggage rack optional.

### ATX 50 / ATX 50 C
- **Frame.** Enduro frame 226542 / 226763, black.
- **Wheels and brakes.** 18" spoked wheels (1.50A×18) with 105 mm drums front and rear (NL89).
- **Suspension.**
  - Fork travel: 140 mm (OM, L88) or 100 mm (WM).
  - Rear shock travel: 95 mm (OM, L88) or 60 mm (WM).
- **Bodywork.** Front mask 221780, seat 221225, luggage rack 295059.
- **Final drive.** Rear Z35 (front sprocket not yet read; the "Z15" in group 2 is the primary pinion), 101-link chain (102 on model D).
- **Model D.** Carries the BT engine top end (211640, F100 plug) and its own exhaust (226822 / 221820).
- **Exploded views.** fiche/atx50c_p08..p44. All 19 diagram pages were copied; only 7 groups are transcribed.

### NTX 50
- **Rear suspension.** Mono-shock.
- **Fuel tank.** 16 l tank with "Paris-Dakar" style (NL89).
- **Wheels and brakes.** Aluminium rims, 18". 220 mm front disc, 110 mm rear drum.
- **Fork.** 160 mm travel.
- **Colours.** White with blue graphics, red, or army green.
- **Parts catalogue.** M: none found.

### CTX 80
- **Engine.** 46 mm bore 80 cc kit. Carburettor BING 21/20/128. Magneto ISKRA AVJ 1217, 80 W.
- **Frame and rear suspension.** Frame 221480; single shock 295515. Decals: "SINGLE SHOCK".
- **Fork.** 30 mm.
- **Wheels and brakes.**
  - 220 mm front disc (295595).
  - Rear drum (110 mm per TMS).
  - 18" spoked rims 1.60×18, 2.75 / 3.00 tyres.
- **Final drive.** Z13 front; Z49 rear (alternatives 47 / 46 / 42); 118-link chain.
- **Bodywork.** Front mask 221853, seat 221837.
- **Fuel tank.** 19 l, 221792. The volume comes from TMS only.
- **Exploded views.** fiche/ctx80_g01..g15.

### Cross 50 Junior
- **Frame and bodywork.** Imperl frame. One-piece fibreglass tank/seat/rear-mudguard unit.
- **Colours.** Yellow, with green frame (L78 colour photo, Commons).
- **Wheels and brakes.** 19" front / 17" rear spoked wheels, drum brakes.
- **Suspension.** Long-travel twin shocks. Fork travel not documented for the Junior (the 175 mm / 32 mm figures in L78 are on the Senior page; verify pass).
- **Exhaust.** Black high pipe.
- **Parts catalogue.** M: no catalogue found.

### Cross 50 Senior
- **Engine.** Dell'Orto VHB 26, 12:1, 7.8 kW at 9800 rpm.
- **Wheels and brakes.** 21/18 wheels; drums 125 mm front / 136 mm rear.
- **Rear suspension.** Shocks inclined 12°, 100 mm travel.
- **Colours.** Red tank, blue seat, yellow number plates (L78), or an orange tank with green frame (Commons restored bike).

## 4. Missing for full part-by-part modelling
- Factory frame drawings, plus steering head and swingarm pivot coordinates for every member. The BT 50 is photo-estimated only.
- The NTX and Cross parts catalogues.
- ATX groups 1, 3-7, 11-12 and 15 are not yet transcribed, although the diagrams are in fiche/.
- BT 50 N (Austria) catalogue: raw/tomosforum/BT_50_N_Exploded_V.pdf, 17 pp, not transcribed.
- Port timing for every member.
- CTX 80 stroke.
- Owner measurements of a real bike (wheelbase, head angle, seat height) would fix the photo tolerances.
