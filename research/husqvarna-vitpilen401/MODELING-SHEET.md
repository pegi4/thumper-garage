# Husqvarna Vitpilen 401 modelling sheet (Gen 1 2018-2023 373 cc; Gen 2 2024+ 399 cc)

**Coordinate system (project):** metres; +X forward; +Y up; +Z toward the rider's right. The ground plane is y = 0. The rear axle centre is at x = 0 on the bike centreplane z = 0.

**Load state:** unladen, standard suspension, rear axle at mid chain adjustment.

**Which bike?** The friend's model year decides the build. The years change the engine, exhaust, wheels and colours:

| | Gen 1 MY2018-19 | Gen 1 MY2020-21 | Gen 1 MY2022-23 | Gen 2 MY2024+ |
|---|---|---|---|---|
| engine | 373 cc, 89 × 60 | same | same | 399 cc, 89 × 64 |
| exhaust | header → separate cat → under-engine premuffler → **brushed** short silencer, right | header with cat (PIPE ASSY A) → premuffler → **black** silencer, right | same as 2020 | header + cat (two O2 sensors) → one-piece **under-engine silencer**, outlet low on the right ahead of the rear wheel |
| wheels | spoked 17", beige-gray (bronze) rims | same | same (Akront, or Excel rims) | black cast 6-spoke (MF24, WEB25) |
| colours | ceramic white / blue-black, yellow pinstripe | adventure silver satin / dark galvano, bronze accents | white | white tank covers + yellow stripe on black |
| subframe | short | extended, bolt-on (NEWS20) | same | new |
| front disc | **left** | left | left | **right** |

**Basis codes:**
- **OM**: owner's manual, edition and PDF page.
- **PC**: parts catalogue (`parts.json`, `fiche/`).
- **MF24**: 2024 media folder.
- **WEB**: official model page.
- **RDW**: CoC data from the Dutch register.
- **D**: derived by calculation.
- **E-photo**: estimated from an official right-side press photo scaled on the OM wheelbase (`references/overlay_*.png`), ±40 mm.
- **E**: estimate with no source.

All values are also in `dimensions.json`, with sources and `verified` flags.

## 1. Primary dimensions
| Quantity | Gen 1 | Gen 2 | Basis |
|---|---|---|---|
| Wheelbase | 1.357 m (±15.5 mm adj.) | 1.368 m | OM (RDW 136 / 137 cm) |
| Overall length | 2.060 m | 2.080 m | RDW |
| Overall width | 0.770 m (0.790 m first approval *00) | 0.820 m | RDW |
| Overall height (without mirrors) | 1.040 m | 1.050 m | RDW; the mirror top is at ~1.19 m (Gen 1) / ~1.31 m (Gen 2), E-photo |
| Seat height | 0.835 m (ASEAN low 0.810) | 0.820 m | OM |
| Ground clearance | 0.170 m (2018-19) / 0.145 m (2020-23) | 0.180 m (WEB25) | OM / WEB |
| Steering head angle | 65° → rake 25° | 66° → rake 24° | OM, D |
| Trail | ~0.100 m (D: front radius 0.293, offset "X=33 mm" from PC) | 0.095 m (1000ps, secondary) | D / E |
| Fork | WP 43 mm USD, length 0.744 m, travel 142 mm | WP APEX 43 mm USD, length 0.753 m, travel 150 mm | OM, PC |
| Shock | WP, 0.304 m eye to eye, wheel travel 150 (2018-19) / 142 mm (2020-23) | WP APEX, 0.326 m eye to eye, travel 150 mm, off-centre | OM, MF24 |
| Tyres | 110/70 R17 + 150/60 R17, Metzeler M5, spoked (tubes) | 110/70 ZR17 + 150/60 ZR17, Michelin Power 6 | OM |
| Tyre outside diameter | front 0.586, rear 0.612 m | same | D (nominal) |
| Brake discs | front 320 mm wave (LEFT), rear 230 mm | front 320 mm (RIGHT), rear 240 mm | OM, PC, MF24 |
| Tank | 9.5 l | 13 l | OM |
| Weight without fuel | 148 kg (2018-19) / 151 kg (2020-23) | 159.37 kg (OM) / 154.5 kg (WEB) | OM, WEB |
| Chain | 520 X-ring, 118 links, 15/45 | 520, 118 links, **14/43** (BA26 p.134 + both MY2024 fiches; OM24/OM25 print 15/45) | OM, PC |

## 2. Key side-view coordinates (z = 0 unless stated) [m]
| Point | Gen 1 (MY2022 photo) | Gen 2 (MY2025 photo) | Basis |
|---|---|---|---|
| Rear axle | (0, 0.306) | (0, 0.306) | D (nominal tyre radius) |
| Front axle | (1.357, 0.293) | (1.368, 0.293) | OM wheelbase, D |
| Headlight centre | (1.217, 0.868) | (1.261, 0.890) | E-photo |
| Tank crest | (0.879, 0.950) | (0.884, 0.960) | E-photo |
| Rider seat lowest point | (0.483, 0.868) | (0.349, 0.855) | E-photo (reads ~35 mm above the OM seat height: use the OM values) |
| Seat cowl / tail tip | (-0.077, 0.828) | (-0.163, 0.832) | E-photo |
| Right engine cover centre | (0.732, 0.348) | (0.714, 0.366) | E-photo |
| Front fender crest | (1.345, 0.611) | (1.419, 0.553) | E-photo |
| Handlebar right grip end | clip-on below the top clamp (not measured) | (0.977, 1.006) | E-photo |
| **Exhaust outlet** | (-0.047, 0.481), z ≈ +0.15 (right) | (0.354, 0.234), z ≈ +0.12 (right) | E-photo; z is E |
| Silencer | can ~0.34 long, Ø ~0.088, axis tilted ~29° rear-up, front end at (0.238, 0.325) | box x 0.29-0.61, y 0.19-0.29 (premuffler assembly) + shielded header/cat under the crankcase x 0.58-1.01 | E-photo |
| Premuffler (Gen 1) | heat-shielded box under the crankcase, x 0.42-0.97, y 0.17-0.28 | n/a | E-photo + PC diagram (low confidence) |
| Header front bend | not measured | (0.977, 0.304) | E-photo |

Use `references/overlay_gen1_MY2022.png`, `overlay_gen1_MY2020.png` and `overlay_gen2_MY2025.png`. They carry a 100 mm grid in this frame (axles circled, ground line red).

## 3. Sides and layout (for mirroring decisions)
| Item | Gen 1 | Gen 2 | Evidence |
|---|---|---|---|
| Silencer / exhaust outlet | right | right | press photos; MF24 pdf p.10 "right-side silencer outlet" |
| Final-drive chain | left | left | MY21 left photo; PC swing-arm |
| Front brake disc + caliper | **left** (single disc) | **right** | MY21 left photo; MF24 "moved to the right hand side" |
| Rear brake disc | right | right | right press photos |
| Clutch cover (bronze, Husqvarna logo) | right | right | photos |
| Alternator cover (bronze) | left | left | MY21/MY22 left photos |
| Gear-shift lever / rear-brake pedal | left / right | left / right | PC shifting-mechanism / rear-brake-control |
| Shock | central, white spring, visible from both sides | off-centre (MF24, WEB25); visible from the right; offset side not confirmed | photos |
| ABS modulator | position not determined (PC lists an "ABS modulator cover" in frame / side-trim) | position not determined (PC abs) | PC |

## 4. Major parts: key dimensions
- **Engine (both):** bore 89 mm; valves IN 36 / EX 29 mm; DOHC with cam levers, chain drive; balancer shaft (PC balancer-shaft). Stroke is 60 mm (Gen 1) or 64 mm (Gen 2). Gen 2 has a plasma-coated cylinder (MF24).
- **Throttle body:** 46 mm. Gen 1 uses a Bosch EFI (WEB21/23); Gen 2 a Dell'Orto (WEB25). Both are ride-by-wire.
- **Airbox:** Gen 1 is under the tank cover with filter 93006015000 and snorkel 28506040000. Gen 2 has a front intake duct (PC 96306040000, MF24).
- **Wheels (Gen 1):** 36 spokes per wheel.
  - Front spokes M5/4.37/169 mm.
  - Rear spokes M5/4.37 in 170 and 182 mm lengths.
  - Rim tape 17"; bearings 6202-2RSH/C3.
  - Seals 22×35×8 (front) and 26×42×8 / 30×52×7 (rear).
- **Wheels (Gen 2):** cast aluminium, black, 6 spokes (MF24 pdf p.3/p.6, WEB25); rims 3.00×17 / 4.00×17 (WEB25). Rear bearing 6205, seal 29×52×7 (PC 2025).
- **Swingarm:** cast aluminium. Gen 1 swingarm shaft length L = 299 mm (PC 2020). Gen 2 is a new design, curved for the silencer (WEB25).
- **Fork:** stanchion 43 mm (PC seals 43×52.9×11.4). Gen 1 lower triple clamp "X=33 mm".
- **Exhaust clamps (Gen 1 2018-19):** Ø54 header→cat and Ø60 at both premuffler joints (PC).
- **Handlebar:** Gen 1 Vitpilen has aluminium clip-ons on its own clamps. The Svartpilen Gen 1 uses a tubular bar, L = 785 mm, Ø25.4 mm (PC).

## 5. Fiche diagrams to follow, per assembly
These are in `fiche/`. Codes `1828…` = MY2018, `2028…` = MY2020, `24a61…` = MY2024.

| Assembly | Gen 1 MY2018 | Gen 1 MY2020-23 | Gen 2 MY2024 |
|---|---|---|---|
| exhaust | `182850510_exhaust-system_MY2018.png` | `202860510_exhaust-system_MY2020.png` | `24a6150510_exhaust-system_MY2024.png` |
| air filter / airbox | `182850610_air-filter_MY2018.png` | `202810611_air-filter_MY2020.png` | `24a6150610_air-filter_MY2024.png` |
| throttle body | `182854110_…` | `202814110_…` | `24a6154110_…` |
| frame | `182850310_frame_MY2018.png` | `202860310_frame_MY2020.png` | `24a6160310_frame_MY2024.png` |
| swing arm | `182850490_…` | `202810490_…` | `24a6150490_…` |
| front fork / triple clamp | `182850110_…` | `202860110_…` | `24a6150110_…` |
| front / rear wheel | `182850910_…` / `182851010_…` | `202810910_…` / `202811010_…` | `24a6160910_…` / `24a6161010_…` |
| tank and seat | `182850710_…` | `202860710_…` | `24a6160710_…` |
| fenders / mask | `182850810_…` | `202810810_…` | `24a6160810_…` |
| side covers | `182850820_cover_MY2018.png` | `202810820_side-trim_MY2020.png` | `24a6160815_cover_MY2024.png` |

The other 33 assemblies per year (engine internals, electrics, controls) are in the same folder. `parts.json` links every row to its diagram.

## 6. What is still estimated (handle with care)
- All `photo.*` coordinates (±40 mm). Lateral (z) positions are not measured anywhere: the exhaust outlet z, the silencer offset and the airbox width.
- Gen 1 premuffler extent; Gen 2 header OD and length; can diameters. No OEM drawing gives exhaust dimensions.
- Gen 2 trail (secondary source only); Gen 1 trail (derived, assuming "X=33 mm" is the fork offset).
- Gen 2 final drive: resolved to 14/43 by the verification pass (BA26 + two catalogues); OM24/OM25 still print 15/45, so a tooth count on a Gen 2 bike is still welcome.
- Gen 2 rear caliper: single-pot (OM) vs twin-piston (MF24 / WEB25).
- Colour hex values (photo medians, studio light).
- **Owner checks that would close these:**
  - model year and VIN;
  - sprocket teeth;
  - a tape-measure photo of the exhaust outlet height and offset;
  - a right-side photo square to the bike.
