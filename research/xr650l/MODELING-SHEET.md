# Honda XR650L: modeller's sheet (1993-2024 common spec)

Status: verified data and estimates, compiled by verify-xr650l on 2026-12-16. Every number carries a source tag:

| Tag | Meaning |
|---|---|
| **OEM** | Honda service manual, owner's manual or parts book |
| **PR** | Honda press spec sheet |
| **AM** | aftermarket maker data |
| **DER** | computed from OEM numbers |
| **EST** | estimated, mostly scaled from the 2018 owner's-manual side illustration |

Source keys:

| Key | Document | Local file |
|---|---|---|
| SM93 | 1993 Service Manual | `raw/archive-org-honda-xr650l-sm/` |
| OM02 / OM18 | 2002 / 2018 owner's manuals | |
| HN | hondanews press sheets 2008-2024 | |
| PB | Honda parts catalogue via CMSNL | `parts.json`, `fiche/` |
| ILL | OM18 p.16 right-side illustration | `pages/om2018-p-020_rightside_mmgrid.png` |

Details and verification state are in `dimensions.json` (`geometry.*` keys), `service-data.json` and `VERIFICATION.md`.

**Model year basis.** Use the 2002-2024 numbers below.

| Item | 1993 SM | 2002+ (OM02, OM18, HN) |
|---|---|---|
| Caster / rake | 63°35' from horizontal (= 26.4° rake) | 27° |
| Trail | 97 mm | 102 mm |
| Overall length | 2185 mm | 2190 mm |
| Seat height | 950 mm | 940 mm (37.0 in) |

Shapes are otherwise the same for 1993-2024. Colours are in `colours.json`.

---

## 1. Coordinate system

Project frame, in metres:
- **+X** points forward;
- **+Y** points up;
- **+Z** points to the rider's right;
- ground is at y = 0;
- the rear axle centre is at x = 0;
- the bike centre plane is z = 0.

Side-view figures in the illustration are seen from +Z, the right side, with the front to the right.

## 2. Primary OEM dimensions (hard constraints)

| Quantity | Value | Source |
|---|---|---|
| Wheelbase (axle to axle, horizontal) | **1.455** | OEM SM93 p.1-4, OM02 p.175, OM18 p.115 |
| Caster (rake) | **27.0°** from vertical | OEM OM02 p.179, OM18 p.115; PR 2008-2024 |
| Trail | **0.102** | OEM OM02 p.179, OM18 p.115 |
| Overall length | **2.190** | OEM OM02 p.175, OM18 p.115 |
| Overall width (handlebar) | **0.855** | OEM SM93 p.1-4, OM18 |
| Overall height | **1.245** | OEM. The illustration shows mirror tops at about 1.48, so Honda's figure excludes the mirrors. |
| Seat height | **0.940** (1993: 0.950) | PR 2008-2024; OEM SM93 |
| Footpeg height | **0.415** | OEM SM93 p.1-4 |
| Ground clearance | **0.330** | OEM SM93, OM18 |
| Front / rear wheel travel | 0.295 / 0.280 | OEM SM93 p.1-4 |
| Cylinder inclination | 15° forward of vertical | OEM SM93 p.1-4 |
| Dry / curb mass | 147 (148.7 in 2002) / 157 kg | OEM SM93, OM02, OM18 |

## 3. Derived key points (x, y, z) in metres

### 3.1 Tyre radii

The model uses R_front = 0.344 and R_rear = 0.332 (both EST).

| Tyre | Nominal calc OD | Illustration OD | OD used | Source |
|---|---|---|---|---|
| Front 3.00-21 | 0.686 | 0.693 | **0.688** | EST |
| Rear 4.60-18 | 0.660-0.668 | 0.628 (drawn small through perspective) | **0.664** | EST |

No tyre-maker data was obtained.

### 3.2 Wheels and contact points

| Point | x | y | z | Derivation / source |
|---|---|---|---|---|
| Rear contact patch | 0.000 | 0 | 0 | definition |
| Rear axle centre | **0.000** | **0.332** | 0 | R_rear (EST) |
| Front axle centre | **1.455** | **0.344** | 0 | wheelbase (OEM) + R_front (EST) |
| Front contact patch | 1.455 | 0 | 0 | |
| Front-most point (tyre) | 1.799 | 0.344 | 0 | 1.455 + R_front |
| Rear-most point (tail/licence bracket) | **-0.391** | ≈1.00 | 0 | DER: 1.799 - L 2.190. The illustration reads -0.36. |

### 3.3 Steering geometry

**Steering axis line.** It passes through (1.557, 0, 0) with unit direction (-sin27°, cos27°, 0) = (-0.4540, 0.8910, 0). On the axis, x = 1.557 - 0.5095·y. This is DER: the ground intercept sits one trail length (0.102) ahead of the front contact patch.

**Total fork offset** (perpendicular from steering axis to front axle) = R_f·sin27° - trail·cos27° = 0.344·0.4540 - 0.102·0.8910 = **0.0653** (DER, ±0.005).

| Split of the total offset | Value | Source |
|---|---|---|
| Triple-clamp offset (fork-tube axis ahead of steering axis) | ≈ **0.024** | EST ±0.010 |
| Fork axle lead (leading-axle bottom, axle ahead of fork axis) | ≈ **0.041** | EST ±0.010, measured on ILL |

**Fork-tube axis.** It is the steering axis shifted 0.024 forward along the normal, so x = 1.584 - 0.5095·y.

| Point | x | y | z | Derivation / source |
|---|---|---|---|---|
| Lower triple clamp (on steering axis) | 1.068 | 0.960 | 0 | EST (ILL) |
| Head-tube centre | ≈1.033 | ≈1.030 | 0 | EST; head tube ≈0.15 long along the axis |
| Top clamp, top surface (on steering axis) | 0.997 | 1.100 | 0 | EST (ILL) |
| Fork cap top (fork axis) | ≈1.023 | 1.100 | ±0.105 | EST. The SM says to align the fork-tube line with the top-bridge surface. The leg spacing z is unverified. |
| Fork slider bottom (axle holder) | ≈1.467 | 0.23 | ±0.105 | EST (ILL) |
| Fork slider top (boot starts) | ≈1.28 | 0.60 | ±0.105 | EST (ILL) |
| Handlebar clamp centre | ≈0.97 | ≈1.13 | 0 | EST (ILL) |
| Grip outer ends | ≈0.75 | ≈1.19 | ±0.40 | EST (ILL). Width from overall W 0.855 (OEM). |

### 3.4 Swingarm, drive and footpegs

| Point | x | y | z | Derivation / source |
|---|---|---|---|---|
| Swingarm pivot | **0.486** | **0.500** | 0 | EST ±0.025: ILL, the boss directly above the right footpeg. Pivot bolt Ø14 (PB F22). |
| Swingarm length / static angle | 0.514 / 19° | | | DER from the two points above, ±0.03 |
| Countershaft (front) sprocket centre | ≈0.615 | ≈0.470 | ≈-0.09 | Distance to axle **0.630** is DER (110-link 520 chain, 15T/45T, taut). The y value and the left-side z are EST. |
| Rider footpegs | 0.503 | 0.415 | ±0.19 | y is OEM. x is EST (ILL). z is EST. |
| Side stand (left): pivot / foot | 0.47, 0.38 / 0.57, 0 | | -0.10 | EST |

### 3.5 Engine

| Point | x | y | z | Derivation / source |
|---|---|---|---|---|
| Crankshaft centre | ≈0.700 | ≈0.480 | 0 | EST ±0.04 (ILL) |
| Cylinder axis | from the crank, direction (sin15°, cos15°) = (0.259, 0.966) | | | OEM angle |
| Piston pin at TDC | 0.173 along the axis, i.e. (0.745, 0.647) | | | DER: conrod 0.132 (AM, unconfirmed) + stroke/2 0.041 |
| Cylinder deck / head top | ≈0.215 / ≈0.385 along the axis | | | EST |
| Engine side envelope | x 0.47 to 0.99, y 0.34 to 0.92 | | | EST (ILL) |
| Skid plate bottom | y = 0.33 | | | OEM (ground clearance) |

### 3.6 Bodywork and exhaust

| Point | x | y | z | Derivation / source |
|---|---|---|---|---|
| Seat top profile (rear to front) | (0.09, 0.99), (0.30, 0.955), (0.55, **0.940**), (0.76, 1.00) | | 0 | EST (ILL). The low point is matched to the seat height (PR). |
| Fuel tank + shrouds side envelope | x 0.59 to 1.10, y 0.64 to 1.095; filler cap ≈ (0.78, 1.09) | | | EST |
| Headlight / number-plate cowl | x 1.065 to 1.15, y 1.015 to 1.24 | | 0 | EST |
| Front fender tip | 1.63 | 0.80 | 0 | EST (high fender, bolted under the lower clamp, 4 bolts) |
| Muffler (right side) | end cap (-0.265, 0.835); front joint x ≈ 0.20; body Ø ≈ 0.10 | | ≈+0.13 | EST |

**Consistency checks on the illustration scale (1.3145 mm/px):**
- footpeg 0.414 (OEM 0.415);
- skid plate ≈0.34 (OEM 0.33);
- front tyre OD 0.693 (nominal 0.686-0.69);
- fork parallel to a 27° line through the axle;
- overall length 2.16 (OEM 2.19).

## 4. Major parts: key dimensions

### 4.1 Wheels and brakes

| Part | Key dimensions | Source |
|---|---|---|
| Front tyre | 3.00-21 51S tube type, OD ≈688 (EST) | OEM SM93, OM18 |
| Rear tyre | 4.60-18 63S tube type, OD ≈664 (EST) | OEM SM93, OM18 |
| Front rim | 21 in (bead seat Ø533.4), width 1.60 in = 40.6 (**low confidence**); hub-to-rim distance 20.25 | rim size: AM (eBay listing); hub-to-rim: OEM SM93 p.1-11 |
| Rear rim | 18 in (bead seat Ø457.2), width 2.15 in = 54.6 (**low confidence**); hub-to-rim distance 19.0 | as above |
| Spokes | 32 front (set), 32 rear (16 A + 16 B) | PB F10, F13 |
| Front wheel bearings | 6003 ×2 (17×35×10) | OEM SM93 11-7 |
| Rear wheel bearings | 6203 right (17×40×12), 6303 left (17×47×14) | OEM SM93 12-5; PB F13 |
| Axle threads | front 16 mm, rear 16 mm | OEM SM93 p.1-15 |
| Front disc (LEFT side) | Ø256 OD, ID 144, 4.0 thick (limit 3.5), 4 bolts 8×22 on PCD 166, holes Ø10.5 | OD: PR; thickness: OEM SM93 p.1-12; ID/PCD: AM (WRS HO03FI, re-fetched) |
| Front caliper | twin piston, piston Ø26.90-26.95, bore Ø27.0 | OEM SM93 p.1-12; PR |
| Rear disc (RIGHT side) | Ø220 OD, 5.0 thick (limit 4.0), 4 bolts 8×22; ID 105 (AM, unconfirmed) | PR; OEM |
| Rear caliper | single piston, Ø26.935-26.968 | OEM SM93 p.1-12 |
| Master cylinders | front and rear bore 12.7; rear push-rod length 71 | OEM SM93 p.1-12, 13-8 |
| Rear sprocket (LEFT) | 45T 520, pitch Ø227.6 (DER), bolt PCD 153, 6 holes Ø10.5, centre bore 125 | OEM teeth; AM JT JTR301 |
| Front sprocket | 15T 520, pitch Ø76.35 (DER); spline major 25 / minor 21.7; boss Ø37 × 8.5 wide | OEM teeth; AM JT JTF1309 |
| Chain | 520, 110 links, slack 35-45 | OEM SM93 p.1-11 |

### 4.2 Suspension, frame and controls

| Part | Key dimensions | Source |
|---|---|---|
| Fork | Showa 43 mm inner tube, air-assist, leading axle; travel 295; spring free length 576; slider OD ≈56 (EST); overall ≈0.96 (EST); cap thread 39; fork boots | OEM SM93; PR |
| Triple clamps | stem nut thread 24, bearing adjust nut 26; tapered roller bearings ×2; offset ≈24 (EST) | OEM SM93, PB F06 |
| Handlebar | steel, 7/8 in = Ø22.2 (DER from holder 95014-22200); 2 holders, 4 × 8 mm bolts | PB F05; OEM torque table |
| Rear shock | Showa reservoir type, N2 at 1471 kPa; spring free length 225.3, installed 200.3 (range 195-205); adjuster thread 56; **eye-to-eye length NOT FOUND** | OEM SM93 p.1-11, 1-16 |
| Pro-Link | shock arm + link. Bolts 10×45, 10×65, 10×77 plus a 12 mm shock-arm bolt. Needle bearings: link 4, arm 2 + 1 spherical. | PB F23; OEM SM93 12-13 |
| Swingarm | steel. Pivot bolt Ø14 with 2 needle bearings + 2 thrust bushes; length ≈514 (EST) | PB F22 |
| Frame | semi-double cradle, steel pipe. Down tube is the oil reservoir (drain plug 12 mm). Separate skid pipe 50360-MY6-670. Engine plates R/L front, upper ×2, R rear. | OEM SM93 p.1-4; PB F29 |

### 4.3 Engine and bodywork

| Part | Key dimensions | Source |
|---|---|---|
| Engine | 644 cc, bore 100 × stroke 82, CR 8.3, RFVC 4-valve SOHC, dry sump, 51.1 kg | OEM SM93 |
| Valves | IN head Ø36 / EX Ø31 (AM Kibblewhite, unconfirmed); stem Ø6.6 | AM; OEM SM93 p.1-7 |
| Conrod | 132 centre to centre, crankpin Ø36 (AM ProX, unconfirmed) | AM |
| Carburettor | 42.5 mm CV (throttle bore) | OEM SM93 p.1-5; PR |
| Exhaust | 2 exhaust ports (4 joint nuts, 2 gaskets) into a single pipe and muffler on the right; **pipe Ø NOT FOUND** | PB F18 |
| Fuel tank | 10.5 L (reserve 2.3), plastic, with L/R shrouds | OEM SM93, OM18 |
| Headlight | 12 V 60/55 W, in the front visor / number-plate cowl | OEM OM18 p.117 |
| Battery | YTX9-BS (12 V 8 Ah) | OEM OM18 p.115 |

## 5. Fiche diagrams to follow, per assembly

Two diagram sets exist. `fiche/E_xx_*.gif` and `fiche/F_xx_*.gif` are the 2001-2006 catalogue, the main BOM in `parts.json`. `fiche/cms98_*` is the 1993-2000 catalogue. The service manual exploded views are `pages/sm1993-p-NNN.png`.

| Assembly to model | 2001-2006 fiche | 1993-2000 fiche | SM exploded views (pdf page) |
|---|---|---|---|
| Frame, engine plates, oil tank down tube | `F_29_FRAME.gif` | `cms98_F29_frame.gif` | p.27-32 (cable routing side views), p.74-79 (engine mounts) |
| Engine guard / skid pipe | `F_29_FRAME.gif` | `cms98_F29_frame.gif` | p.44 |
| Cylinder head cover / rockers | `E_01_CYLINDER-HEAD-COVER.gif` | `cms98_E01_*` | p.90-99 |
| Cylinder head, valves, camshaft, cam chain | `E_02`, `E_03`, `E_04` | `cms98_E02`-`E04` | p.90-99 |
| Cylinder / piston | `E_05_CYLINDER.gif` | `cms98_E05_*` | p.100-103 |
| R crankcase cover, clutch, oil pump | `E_06`, `E_07`, `E_08` | `cms98_E06`-`E08` | p.53-59, 80-89 |
| L crankcase cover, alternator, starter clutch, starter | `E_09`-`E_12` | `cms98_E09`-`E12` | p.165-192 |
| Crankcase, crankshaft, balancer, transmission, shift drum | `E_13`-`E_17` | `cms98_E13`-`E17` | p.104-117 |
| Air injection (PAIR / ASV) | `E_18_PAIR-CONTROL-VALVE.gif` | `cms98_E18_*` | p.75-76 |
| Carburettor | `E_19_CARBURETOR.gif` | `cms98_E19_*` | p.60-73 (tube routing p.67) |
| Air cleaner case | `F_17_AIR-CLEANER.gif` | `cms98_F17_*` | p.68 |
| Exhaust pipe, muffler | `F_18_MUFFLER.gif` | `cms98_F18_*` | p.42-43 |
| Fuel tank, shrouds | `F_14_FUEL-TANK.gif` | `cms98_F14_*` | p.39 |
| Seat | `F_15_SEAT.gif` | `cms98_F15_*` | p.38 |
| Side covers | `F_16_SIDE-COVER.gif` | `cms98_F16_*` | p.38 |
| Rear fender, taillight, turn signals | `F_24`, `F_26`, `F_25` | `cms98_F24`, `F26`, `F25` | p.40-41 |
| Headlight, visor, meter | `F_01_HEADLIGHT.gif`, `F_02_SPEEDOMETER.gif` | `cms98_F01`, `F02` | p.193-200 |
| Handlebar, switches, levers | `F_05_HANDLEBAR-CHART.gif`, `F_03_HANDLE-SWITCH.gif` | `cms98_F05`, `F03` | p.118-124 |
| Front master cylinder | `F_04_FRONT-BRAKE-MASTER-CYLINDER.gif` | `cms98_F04_*` | p.153-164 |
| Steering stem, top bridge | `F_06_STEERING-STEM.gif` (+ top bridge in `F_05`) | `cms98_F06_*` | p.131-132 |
| Front fender | `F_07_FRONT-FENDER.gif` | `cms98_F07_*` | p.131 |
| Front fork | `F_08_FRONT-FORK.gif` | `cms98_F08_*` | p.125-130 |
| Front caliper | `F_09_FRONT-BRAKE-CALIPER.gif` | `cms98_F09_*` | p.153-164 |
| Front wheel | `F_10_FRONT-WHEEL.gif` | `cms98_F10_*` | p.121-124 |
| Rear master cylinder, pedal | `F_11`, `F_19_PEDAL.gif` | `cms98_F11`, `F19` | p.160 (push rod 71 mm) |
| Rear caliper | `F_12_REAR-BRAKE-CALIPER.gif` | `cms98_F12_*` | p.153-164 |
| Rear wheel, sprocket | `F_13_REAR-WHEEL.gif` | `cms98_F13_*` | p.134-137 |
| Footpegs (steps) | `F_20_STEP.gif` | `cms98_F20_*` | |
| Side stand | `F_21_STAND.gif` | `cms98_F21_*` | |
| Swingarm, chain guide, chain case | `F_22_SWINGARM.gif` | `cms98_F22_*` | p.146-152 |
| Shock + Pro-Link | `F_23_REAR-SHOCK-ABSORBER.gif` | `cms98_F23_*` | p.138-145 |
| Battery, harness, tools, labels, EVAP (CA) | `F_27`, `F_28`, `F_30`, `F_32`, `F_31` | `cms98_F27`, `F28`, `F30`, `F32`, `F31` | p.201 wiring |
| Colours per year | `COLOR1..6` (2001-06) | `cms98_COLOR1..8` (1993-2000) | see `colours.json` |

## 6. Known unknowns for the modeller

These are placeholders until measured:
1. Shock eye-to-eye length and the shock mount positions. Place the top mount on the frame under the seat at about (0.58, 0.80) and the lower mount at the Pro-Link below the pivot at about (0.47, 0.40); both are unverified guesses.
2. All lateral (z) positions except overall width: fork leg spacing, chain line, muffler offset and footpeg z.
3. Exhaust pipe diameters and routing radii. Use the SM93 p.42-43 exploded view and the right-side illustration for shape.
4. Engine width and the head/cover heights.
5. Rim width (low confidence), spoke gauge, and the exact tyre profiles.
6. The swingarm pivot position, ±25 mm from the illustration.
