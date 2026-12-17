# Friends' bikes: plan to bring four new bikes into Thumper Garage on the OEM pipeline

Written by the `friends-modeling-plan` task on 2026-12-17.

**The four bikes**
- Aprilia SX 125 (4-stroke, 2018 on)
- Husqvarna SM 610 i.e. (MY2007-09)
- BMW F 900 XR (K84, MY2020 on)
- Yamaha FZ6-S Fazer S1 (2004-07; target 2005 5VX6)

**Inputs read for this plan**
- The bike folders, after their verification passes: `research/<bike>/{SOURCES,MODELING-SHEET,VERIFICATION}.md` and the JSON files.
- `INDEX.md`, `DATA-MODEL.md` and `MODELING-PLAN.md` (the DR650SE-first plan this one extends).
- `sounds/{SYNTH-DESIGN,EXHAUSTS,RECORDINGS}.md` and `_3d-references/REPORT.md`.
- A read-only look at `tools/asset-pipeline/` (generators, checks, bindings) and at the app modules that limit what a new bike can be: `src/core/bike-model.js`, `src/sim/params.js`, `src/sim/track.js` and `src/audio/physical/`.

This task changed nothing under `src/`, `tools/` or `research/tomos/`. Everything under those paths below is a proposal for whoever owns it.

**Bike ids used below** (proposals for `src/bikes/registry.js`):

| Id | Bike |
|---|---|
| `sx125` | Aprilia SX 125 |
| `sm610ie` | Husqvarna SM 610 i.e. |
| `f900xr` | BMW F 900 XR |
| `fz6s` | Yamaha FZ6-S Fazer S1 |

---

## 0. Decisions

| # | Decision | Choice | Why |
|---|---|---|---|
| D1 | Pipeline | **The same hybrid pipeline as the DR650SE**: build123d generators → Blender assembly and variants → `bake.mjs` → `validate.py` → `glb-part-loader.js`. Parameters go through `ParamView` (`cad/lib/pv.py`), so every number keeps its tag, source and tol. | It is proven on DR650SE M1 (rolling chassis) and M2 (engine exterior 32 pass / 0 fail). No new toolchain is needed. |
| D2 | Build order (3D) | **1 Husqvarna SM 610 i.e. → 2 Aprilia SX 125 → 3 Yamaha FZ6-S → 4 BMW F 900 XR** | Ordered by reuse of the existing single-cylinder generators and by data quality. See §5. |
| D3 | Sound order | **SM 610 and SX 125 now**: parameters only, because the physical synth is single-cylinder. **Then build an N-cylinder synth core**, validated first on the F 900 XR 270° twin and then on the FZ6 inline-4. | Sound runs as a separate track from 3D. The twin has an OEM torque curve and a CC BY 270° proxy recording. The inline-4 has a CC0 R6 recording. See §8. |
| D4 | Target variant per bike | SM 610: **MY2008-09** (the 2008 and 2009 fiches are identical; red/white default). SX 125: **E5 2021-24** (complete fiche, scaled 2021 photo). FZ6: **2005 5VX6, Galaxy Blue DPBML 0865**. F 900 XR: **ask the owner**. If unknown, use **MY2020-24**, which has the OEM power curve, gear ratios in the RM and 283 diagrams. | Each default is the best-documented year. **Open question for the user (Q1):** which year, colour and market does the friend's bike have? The answer only changes the default variant, not the work. |
| D5 | Other generations | Separate geometry sub-trees under the same rig sockets (`DATA-MODEL.md` §4.10). Examples: SX 125 E4 / E5 / E5+ exhausts and bodywork; F 900 XR 2020-24 / 2025+ fork and wheels; FZ6 2007 5VXL header with O2 sensor. | Material variants cannot swap geometry (methodology §8). |
| D6 | Owner access | **The friend's bikes are the best missing source.** A one-hour measuring session plus own audio recordings closes most of the `estimated` hard points and the "no free recording" gap for all four (§9). | No owner measurements exist anywhere in the project yet (`INDEX.md` tag table). |

---

## 1. Starting point

### 1.1 Research inventory (counted from the JSON files on 2026-12-17)

| | SX 125 | SM 610 i.e. | F 900 XR | FZ6-S S1 |
|---|---|---|---|---|
| Generations | E4 KX1 2018-20, E5 KT 2021-24, E5+ XS 2025+ | 2007; 2008-09 (identical) | 2020-24 (0K21/0K41/0K23/0K24); 2025+ (0R01/0R11/0R03/0R04) | 5VX1 2004, **5VX6 2005**, 5VXB 2006, 5VXL 2007 (S1 body on 4S8 frame and exhaust), plus ABS and FZ6-N |
| Workshop manual | **none for the SX**. The RS/Tuono 125 E4 SSM 2Q000273 covers the same engine (E4 only). | **WM 8000 A7918**, 503 pp, five languages | **none public** (BMW AOS only) | **SM LIT-11616-17-50** plus three supplements |
| Owner's manual | none | 1 (read online) + 2006 carburettor OM | **12 RM editions** + manual index | 6 |
| Parts catalogue | MSP dealer fiche, 12 variant-years | c8 dealer fiche, MY2007/08/09 | BMW ETK via dealer, 2 catalogues | **10 Yamaha PDF catalogues** + 6 CMSNL fiches |
| Brochure / press | 3 press releases + 2 Piaggio Wide articles, 36 press photos | 2008 brochures EN/DE, factory web pages (Wayback) | 2 press kits, 5 model-year releases, 18 full-res photos | 1 brochure, 2 press releases, 24 press photos |
| Homologation | **RDW** (dimensions, masses, noise dB at test rpm, Vmax) | VIN validity list only | none (noise from a secondary source) | none |
| `dimensions.json` entries (verified) | 64 (50) | 359 (337; 270 are catalogue sizes) | 167 (124) | 94 (80) |
| `service-data.json` rows (verified) | 500 (496) | 303 (298) | 188 (188) | 569 (390) |
| `parts.json` rows / assemblies / unique P/N | 1,095 / 41 / 967 | 1,129 / 35 / 990 (1,023 apply to the SM) | 2,788 / 532 / 1,275 | 1,122 / 48 / 982 |
| Fiche diagrams | 112 | 71 | 532 | 48 |
| Page renders | 16 | 15 | 12 | 72 |
| Colours | 13 schemes, 2018-2026 (names only; no paint codes are public) | 5 schemes (2007: 3, 2008-09: 2); no paint codes | 9 paint codes, 11 model-year rows, 84 per-part allocations | 13 Yamaha paint codes, 13 per-model colour tables, 2005 part allocation |
| Calibrated side view | 2021 E5 and 2025 E5+ press photos, 640 px, ±40 mm | WM A.15 dimensioned photo, **horizontally mirrored**, ±20-30 mm | 2025 press photo P90579160, 4092 px, ±16-31 mm | Commons US 2008 FZ6, ±25-50 mm (2007-type frame and exhaust) |
| Recordings | 8 proxies (6 shippable); no SX recording | 0 free; 29 YouTube links (14 confirmed i.e.) | 10 proxies (270° twins + 360° contrast); no F 900 recording | 1 CC0 R6 proxy + 1 BY-NC (analysis only); no FZ6 recording |
| Exhaust options | 3 stock generations + 13 aftermarket | stock + 11 (5 current, 1 dead, 5 video-only) | stock + 5 real options (+1 "not yet checked" entry) | stock + 6 real + 1 labelled virtual |

### 1.2 What the pipeline already has (read-only survey of `tools/asset-pipeline/cad/lib/`)

| Generator / module | Built for | Useful for the friends' bikes as is | Needs extension for |
|---|---|---|---|
| `wheel.py`, `lacing.py`, `front_wheel_build.py`, `rear_wheel_build.py`, `rear_hub.py` | DR650SE spoked wheels and cush hub | SX 125 and SM 610 spoked 17" wheels (bead seat 431.8) | cast wheels (FZ6, F 900 XR); wide 17" rims (4.25, 5.50) |
| `brake.py`, `rear_caliper.py` | single disc, sliding 2-piston caliper, 1-piston rear floating caliper | rear brakes of all four; SX 125 front (2-piston floating) | floating 2-piece discs (SM 610 320 mm, F 900 XR 2 × 320); 4-piston fixed and radial calipers; twin fronts |
| `fork.py`, `triple_clamp.py`, `fork_steering_build.py`, `handlebar.py` | conventional damper-rod fork | FZ6 43 mm conventional fork; handlebars and controls | **USD fork** (SX 41, SM 45 Marzocchi, F 900 XR 43); clip-ons / risers; one-piece cast top clamp with bar crown (FZ6) |
| `shock.py`, `linkage.py`, `swingarm.py`, `swingarm_shock_build.py` | DR650SE linkage and box swingarm | SX 125 and SM 610 progressive linkage; shock bodies | **link-less direct shock** (FZ6, F 900 XR); cast aluminium swingarms (F 900 XR; FZ6 shape from fiche) |
| `frame_tubes.py`, `frame_fittings.py` | steel tube cradle | SX 125 steel twin-tube; **SM 610 steel double cradle** (plus the 12-point WM frame-check table) | **cast aluminium twin-spar halves** (FZ6); **pressed-steel bridge/monocoque** (F 900 XR) |
| `engine_case.py`, `engine_cylinder.py`, `engine_exterior_build.py`, `engine_parts.py` | air/oil-cooled finned single | case halves, covers and small parts for both singles | **liquid-cooled smooth cylinder + water jacket** (SX, SM); twin and inline-4 blocks |
| `engine_internals_layout.py`, `engine_internals_build.py`, `engine_kinematics_check.py` | single SOHC 4-valve with rockers | **SM 610 (SOHC, rockers, screw adjusters, balancer)**: closest match of all four | **DOHC bucket head** (SX, FZ6) and DOHC with cam followers (F 900 XR); **N-cylinder crank with pin-phase array** |
| `exhaust_route.py`, `route_solids.py`, `exhaust_parts.py` | DR650SE header and muffler | all bends and tubes | 2-into-1 Y (SM), 4-2-1 with balance pipe (FZ6), pre-silencer/cat box (F 900 XR, SX), underseat shell silencer (FZ6) |
| `intake_parts.py` | CV carburettor + airbox | airbox and boots | throttle bodies: SX 32 mm, SM 42 mm, F 900 XR 2 × 48 mm, FZ6 2 × 36EIDW dual |
| `drive_parts.py` + runtime chain | 520 chain | SM 520 | 428 (SX, retailer data), 525 (F 900 XR, assumed), 530 (FZ6) |
| `std_parts.py` / `std_parts.json` | JIS flange bolts (Honda/Yamaha/Suzuki) | FZ6 (Yamaha 9xxxx) | **ISO/DIN metric hardware** for Aprilia, Husqvarna and BMW (part names like "Screw M8X166", "D42X1.5", "M9x1x47") |
| `blender/lib/tyre.py`, `variants.py`, `materials.py` | knobby tyres, OEM schemes | variant mechanism | road/supermoto radial tyre profiles and tread |
| Bodywork | **not built yet**: DR650SE M3 (BW1-BW3) is still open | — | fairings, screens, tank covers, supermoto shrouds |

### 1.3 App limits found (read only; proposals for the core, sim and audio owners)

| Area | Current state | Consequence for the friends' bikes |
|---|---|---|
| `BikeModel` rig (`src/core/bike-model.js`) | one `crank`, one `piston`, one `conrod`, `cams[]`; `pose()` uses one `cylinderAxis` | Twin and inline-4 need `pistons[]`, `conrods[]` and `crankPinPhaseDeg[]` (additive; the single-cylinder fields stay as aliases of index 0) |
| Physical synth (`src/audio/physical/`) | 0D **single** cylinder + waveguide exhaust (`SYNTH-DESIGN.md` title and §0) | SX and SM work today with new `BIKE_ENGINES` entries. The F 900 XR and FZ6 need an N-cylinder core (§8.2). |
| Sim params (`src/sim/params.js`) | `FALLBACK` exists for the five thumpers only; CG fixed at 47 % front; one front disc; `cdA` 0.55 | New bikes must ship complete `specs.js` entries. Add CG share, disc count and `cdA` inputs (§8.3). |
| Surfaces (`src/sim/track.js` `SURFACE_GRIP`) | dirt, grass, gravel, rock, mud, water, sand | There is **no asphalt**. A supermoto or road bike has nowhere to be one (§8.3). |
| Gearbox UI | ride code reads `tr.gears`; the garage rolling-road panel was committed as "shift N/1-5" | All four friends' bikes have **6 speeds**. Check the panel for a hard-coded 5. |
| Tach | `tachMax` follows the limiter | Fine for 14,000+ rpm (FZ6), but check dial label density. |

---

## 2. Stage 0: data preparation (before geometry; one pass per bike)

| # | Task | SX 125 | SM 610 i.e. | F 900 XR | FZ6-S |
|---|---|---|---|---|---|
| 0.1 | **Apply errata and verifier hazards** | Spoke qty is 18 per spoke number (36 per wheel). The 2018 EMEA front disc and rim are an RX copy error: use **865533** and **2R000442**. E4 piston letters (A-D) do not map to the SSM M-P classes. **Re-run `_scripts/verify_update.py` after any rebuild.** | `qty` is the diagram count: use `qtyPerVehicle`. 41 KTM-era supersession numbers are flagged in `partNoNote`. Photos WM A.15 and BR08 img-005 are **mirrored**: flip them before overlaying. Silencer and front disc are **LEFT**. Frame-check point N: use **−479.7**. | Head angle is **65 ± 1° (caster 25°)**, not 60.5°. The 775 mm seat applies differently per generation. The OEM curve is 2020-24 only. Chain pitch "525" is assumed. | The side photo is a US 2008 bike with 2007-type frame and header: use it for x/y only, not for finish or header routing. The 2005 frame is **5VX-21110-00**. `chassis.fork.oil_level` is 134 mm (the 0.467 l figure is the quantity). 5VX-2581T-00 is the disc, not a caliper. |
| 0.2 | **Catalogue converter** (`build_catalog.py` adapter per source format) | MSP variants (12 variant-years) → `appliesTo`; 153 AlternativeGroups; `qtySource` | c8 format; only rows that apply to the SM (1,023 of 1,129); TE rows → `not-modelled` (other model) | ETK: 2 catalogues → one catalogue with `appliesTo` 2020-24 / 2025+; group 77 → accessory option slots | CMSNL rows + `appliesTo` across 16 catalogues; `variantDifferences` (14 lists) → variants (2004/2006/2007/ABS/FZ6-N) |
| 0.3 | **Key map + params** (`params/<bike>/keymap.json`, canonical keys per `DATA-MODEL.md` §4.6) | Keys are mostly `vehicle.*.e4/e5/e5plus` and `photo2021.*`: map per generation | `cat.*` sizes (270) → std-parts and bearing keys; `frame.check.*` → new `chassis.frame_check.*` keys | `chassis.head_angle_model`, `sideview2025.*`, `engine.curve_*` | Keys are already close to canonical (`chassis.*`, `drive.*`, `wheel.*`) |
| 0.4 | **Bindings skeleton** (`bindings/<bike>.json`) | 100 % of items get a status | same | same; accessories → `option` | same |
| 0.5 | **Standard parts**: add an ISO 4762 / 4017 / 7380 / DIN 912 metric table with ISO or DIN sources | needed | needed | needed (incl. M9×1 con-rod bolt, M24×1.5 axle nut) | JIS table already exists |
| 0.6 | **Reference rig in Blender** (`refs.py`) | `references/scaled-sx125-2021-right.png`, `…-2025-right.png` | `pages/wm2007-A15-p025_dimensions.jpg` (flipped), BR08 img-011 / img-014 (unmirrored left side) | `raw/press-fullres/P90579160` (2025). **Calibrate P90373128 (2020 Racing Red RH)**, ≈0.5 day, if the 2020-24 bike is the target. Frame/engine phantom P90373173. | Commons `2009-02-10_2008_Yamaha_FZ6_on_stand.jpg` + the rear-view photo |

**Gate:** each bike has the full hard-point key set from `DATA-MODEL.md` §4.6. Unknown keys are present with `tag: estimated` and a `tol`.

---

## 3. Per bike: documented vs estimated, hard points, risks

All coordinates are project frame (metres; +X forward, +Y up, +Z rider's right; rear axle at x = 0, ground at y = 0). Unlabelled values are as stated in each bike's `MODELING-SHEET.md`.

### 3.1 Husqvarna SM 610 i.e. (`sm610ie`), first to build

**What the data covers**

| Domain | Documented (source) | Estimated (tol) | Missing |
|---|---|---|---|
| Vehicle | Wheelbase 1485; L / W / H 2080 / 820 / 1190; seat 910; ground clearance 245; 142.5 kg; tank 12.5 l (WM A.15/A.16, OM) | — | — |
| Steering | Caster 27°, trail 70, lock 39° (WM A.9); bare-frame check 29° (WM Y.5) | Total fork offset 73.8 mm (DER; clamp and axle-lead split unknown) | clamp offset, fork spacing |
| Frame | **Factory frame-check table: 12 points A-N relative to the pivot** (WM Y.4-Y.5; point identities read off a small drawing) | pivot (0.53, 0.50) ± 0.03 (photo + table) | tube ODs |
| Wheels / brakes | 3.50×17 / 4.25×17 Sanremo rims (spoked); 120/70-17, 150/60-17; Ø320 floating front disc (LEFT, radial Brembo), Ø220 rear (WM, OM, fiche) | front caliper pistons (photo: 4) | disc PCD and ID, spoke count to confirm in the fiche |
| Suspension | Marzocchi USD Ø45, 250 mm; rear 290 mm; Sachs shock spring installed 234.5-237.5 (WM D.33) | linkage points | shock eye-to-eye |
| Engine | 98 × 76.4, 576 cc, CR 11; **SOHC 4V rockers**, valves 20°/20°; lobes 33.410/33.198; pin 24; balancer; primary 32/75; 6 gears; 15/45, 520 × 112 | crank centre, countershaft (≈0.63, ≈0.45) | **cylinder tilt, rod length, valve heads, valve timing, power curve** (only "39 kW") |
| Exhaust | 2 ports → 2 front pipes (L 8000A5251 / R 8000A5252) → Y with O2 → single high silencer, **LEFT** (WM E.8 photo, fiche 051023) | silencer inlet (0.375, 0.625, −0.13) and outlet (−0.12, 0.875, −0.15) | pipe ODs and lengths, can size |
| Bodywork | fiche 051021/051022 diagrams; 15 brochure photos | all surfaces (photo-fitted) | — |

**Hard points**
- Rear axle (0, 0.306).
- Front axle (1.485, 0.300).
- Steering axis meets the ground at x = 1.555 (DER).
- Pivot (0.53 ± 0.03, 0.50 ± 0.03).
- Countershaft-to-axle distance C = 0.646 (DER from 112 links, 15/45).
- Seat low point y = 0.910 at x ≈ 0.55.

**Sides**
- LEFT: chain, side stand, gear lever, front disc and caliper, **silencer**.
- RIGHT: rear brake pedal and pump.
- Radiators on both sides.

**Why build it first**
- It is a liquid-cooled SOHC rocker single. `engine_internals_layout.compute()` (DR650SE) already models a SOHC 4-valve rocker train with a balancer.
- It has spoked wheels and a steel tube cradle (`frame_tubes`, the DR650SE generators).
- It has the only full factory workshop manual among the four, and a factory frame-check table that turns the frame into numbers.
- The current single-cylinder synth can voice it immediately.

**Risks**
- The only side-view source is the mirrored WM A.15 photo.
- Cylinder tilt and crank position must be fitted to that photo and to the engine-mount points A-D of the frame-check table.
- Point N's sign and all point identities need a sanity check against the drawing (`pages/wm2007-p477.jpg`).

### 3.2 Aprilia SX 125 (`sx125`), second

**What the data covers**

| Domain | Documented | Estimated | Missing |
|---|---|---|---|
| Vehicle | RDW per generation: L 2060 / 2080 / 2050; W 820; H 1140; WB 1410 / 1430 / 1430 (±5, whole cm); masses 127/134 (E4, E5), 129/136 (E5+); seat 870 / 880 (press) | — | — |
| Steering | — | — | **rake, trail and steering-head position are not published.** RS 125 values (trail 93.6) are a different bike, so do not use them. |
| Wheels / brakes | 2.50×17 / 3.50×17 spoked, **36 spokes per wheel** (DER from nipples), 100/80-17, 130/70-17; Ø300 front (2-piston floating, Bosch ABS front only), Ø220 rear (conflict 218) | — | disc PCD, hub offsets |
| Suspension | 41 mm USD, 240 mm; rear 220 (E4) / 210 (E5, E5+); progressive linkage | pivot (≈0.428, ≈0.424) ± 0.04 | eye-to-eye, link points |
| Engine | 58 × 47, 124.2 cc, CR 12.0; **DOHC 4V bucket tappets**; lobes IN 31.488 / EX 30.864 (E4); journals, 4 × M8×166 head bolts; 6 gears; final 13/62; primary 29/69 (two secondary sources) | valve stem ≈4 (DER) | **redline, valve timing and lift, rod length, power curves**; E5 head data (new head, cams, valves) |
| Exhaust | E4 2B004713 collector-cat + 2B004244 can; E5 2B007781 + steel can 2B007007; E5+ short matte-black can | can lengths 615 (E5) / 461 (E5+) ± 40, outlet positions | all pipe sizes |
| Bodywork | fiche (front body p12, rear p14), 11 press photos | all surfaces ±40 | E5+ fiche (none exists) |

**Hard points (E5, 2021 photo)**
- Rear axle (0, 0.307).
- Front axle (1.430, 0.296).
- Pivot (≈0.428, ≈0.424) ± 0.04.
- Seat low point (≈0.70, ≈0.892).
- Bar clamp (≈0.99, ≈1.136).
- E5 silencer outlet (≈−0.172, 0.818).
- E5+ silencer outlet (≈−0.053, 0.804).

**Sides**
- RIGHT: exhaust (all press photos are right-side views and show the can).
- Chain and front-disc side are **not yet confirmed**. Check the swingarm (p9) and wheel (p21/22) fiche drawings before G6.

**Why second**
- It reuses everything the SM 610 introduces: USD fork, liquid-cooled single cylinder, radiator, 17" spoked wheels, linkage.
- It adds only the DOHC bucket head, which the FZ6 then reuses four times.
- Its geometry is the weakest of the four (±40 mm, no rake or trail), so it benefits from tools that are already proven.

**Three generations** (E4/E5/E5+): one chassis, plus three sub-trees for exhaust, airbox, tank and bodywork. Finish differs too: silver engine on E4, glossy black frame and engine from E5 on.

### 3.3 Yamaha FZ6-S Fazer S1 (`fz6s`), third

**What the data covers**

| Domain | Documented | Estimated | Missing |
|---|---|---|---|
| Vehicle | L / W / H 2095 / 750 / 1215; WB 1440; seat 795; ground clearance 145; wet 207 kg; **51 % front** (SM04, PR03a) | — | — |
| Steering | Caster 25°, trail 97.5; lock 35°; **fork pitch 210 mm**; one-piece cast top clamp with bar crown (SM, PR03a) | offset 38.4 (DER ± 5); head tube (≈1.141, ≈0.850) ± 0.04 | clamp offset |
| Frame | CF die-cast aluminium, L/R halves bolted at the head pipe and the pivot; engine rigid at 5 points (PR03a); frame 5VX-21110-00 | shape from fiche FIG 20 + photos | sections |
| Wheels / brakes | Cast 5-spoke "R6 type" 17 × MT3.50 / MT5.50; 120/70 ZR17, 180/55 ZR17; **2 × 298 × 5 front, 4-piston (30.2 + 25.4)**; 245 × 5 rear, 1 × 38.1; 5 bolts per disc (M6 front, M8 rear) | — | disc ID and PCD, hub widths |
| Suspension | 43 mm conventional fork, 130 mm, spring 354.0, oil level 134; **link-less Monocross**, 130 mm wheel travel, shock stroke 50, **swingarm 590** (PR03a) | pivot (0.583, 0.438) ± 0.025 → slide ≈7 mm toward the axle to meet 590 | shock eye positions |
| Engine | Inline-4 65.5 × 44.5, 599.8 cc, CR 12.2; **firing 1-2-4-3 at 0/180/360/540** (SM 3-12); crank width 268.8-270.0; valves 2 × 25 / 2 × 22; lobes; idle 1300; red zone from 14,000; 72 kW at 12,000, 63.1 Nm at 10,000; primary 86/44; 6 gears; 16/46, 530 × 118; radiator core 300 × 188 × 24 | crank (0.880, 0.350) ± 0.04; countershaft (0.674, 0.440) ± 0.03; rod 88 ± 6 | **cylinder tilt, rod length, valve timing, limiter rpm, power curve** |
| Exhaust | 4-2-1 header 5VX-14602-00 with a No.2-No.3 balance pipe; catalyst pipe rising on the right; underseat shell silencer 5VX-14710-00 with **2 real outlets** (fiche ref 11 + rear photo); silver protector | primary OD 32 ± 3, secondaries 42 ± 4, collector 50 ± 5; can ≈330 × 250 × 150 | **4→2 pairing** (1+4/2+3 or 1+2/3+4) |
| Bodywork | half fairing (upper cowl 5VX-2835G, side visors), tank 5VX-Y2410-30-xx; 48 fiche GIFs; 24 press photos | surfaces ±25-50 | — |

**Hard points**
- Rear axle (0, 0.315).
- Front axle (1.440, 0.300).
- Steering axis meets the ground at x = 1.5375.
- Pivot (0.583, 0.438), constrained by the 590 swingarm.
- Countershaft-to-axle distance C = 0.6864 (DER).
- Crank (0.880, 0.350).
- Seat low point (0.444, 0.795).
- Screen top (1.222, 1.225).
- Silencer end (−0.249, 0.887).

**Why third**
- It introduces most of the new generators: cast wheels, inline-4, aluminium spar frame, half fairing, 4-2-1 exhaust.
- It has full Yamaha manuals and parts books, so internal dimensions are good.
- It needs the bodywork workflow, which DR650SE M3 must prove first.

### 3.4 BMW F 900 XR (`f900xr`), fourth

**What the data covers**

| Domain | Documented | Estimated | Missing |
|---|---|---|---|
| Vehicle | L 2160; WB 1521 (2020-24) / 1535 (2025+); seat 825 / 820 (low 795, lowered 775, high 845); kerb 219 / 216 kg; **wheel loads 112 + 107 kg**; tank 15.5 l under the seat (RM, PK) | photo WB 1531-1541 | — |
| Steering | offset 31, trail 105.2 / 105 (PK) | **head angle 65 ± 1°** (two BMW offset/trail pairs + two photos) | owner inclinometer reading would settle it |
| Frame | steel bridge frame, sheet-steel shell, engine load-bearing; cast aluminium double-sided swingarm, direct-mounted strut (PK) | pivot (0.590, 0.353) ± 0.020 (hidden behind the footrest plate) | everything else is photo- and phantom-image-based (P90373173) |
| Wheels / brakes | 3.50×17 / 5.50×17 cast; 120/70 ZR17, 180/55 ZR17; **2 × 320 × 4.5 front, 4-piston radial; 265 × 5.0 rear, 1-piston**; rear nut M24×1.5 | — | disc PCD and bolts (fiche diagrams) |
| Suspension | 43 mm USD (adjustable on 2025+), 170 / 172 mm; ESA option strut 33 54 8 394 309 | — | strut eye points |
| Engine | 895 cc in-line twin 86 × 77, CR 13.1; **crankpins 90° apart, firing 270/450**; 2 balance shafts; dry sump; valves 33.5 / 27.2 (27.3); 2 × 48 mm throttles; journals Ø38 / big end Ø42 / M9×1×47 rod bolts; idle 1250; max 9000 / 9250; **14-point torque curve (2020-24)**; primary 1.821; 6 gears; 17/44, 122 links | — | **valve timing and lift, rod length, cylinder tilt** |
| Exhaust | one-piece manifold (headers + collector + pre-silencer/cat, EU5), 2 O2 sensors, RH underfloor silencer, clamp D53 | headers ≈42 OD, ≈650 mm; box ≈255; silencer ≈510; outlet (0.040, 0.411) | — |
| Bodywork | 55 accessory diagrams; RM general views; 18 full-res photos | all surfaces | — |

**Hard points (2025 photo)**
- Rear axle (0, 0.315).
- Front axle (1.531 measured; use the OEM wheelbase, 1.535 for 2025+ or 1.521 for 2020-24).
- Steering axis meets the ground at x = WB + 0.105 (DER).
- Pivot (0.590, 0.353).
- Seat low point (0.514, 0.816).
- Screen top (1.256, 1.355), low position.
- Silencer outlet (0.040, 0.411), on the right.

**Sides**
- LEFT: chain, oil filler and dipstick.
- RIGHT: exhaust, rear disc and caliper, clutch cover.
- Front discs on both sides.

**Why last**
- It has no public workshop manual, so the engine internals are the least documented of the four.
- The frame is a hidden pressed-steel shell.
- The bodywork is the most complex: half fairing, adjustable screen, hand guards, luggage accessories.
- Its sound depends on the N-cylinder synth core. That core should be built in parallel and validated on this bike first (D3), so its sound can ship before its 3D model does.

### 3.5 Coverage judgement (same method as `INDEX.md` §1; synthesis estimate)

| Domain | SX 125 | SM 610 i.e. | F 900 XR | FZ6-S |
|---|---|---|---|---|
| Part identity (rows, P/N, qty, colour suffix) | 90 % (no 2025+ fiche) | 90 % (qty semantics fixed) | 95 % | 95 % |
| Internal and service dimensions | 75 % (E4 engine only; E5 head changed) | 85 % | 45 % (RM + fiche only) | 85 % |
| Chassis hard points | 30 % (no rake or trail) | 60 % (frame-check table) | 50 % | 55 % |
| External shapes | 15 % | 20 % | 20 % | 20 % |
| Lateral (Z) layout | 10 % | 15 % | 15 % | 25 % (210 mm fork pitch, crank width) |
| Colours (codes + allocation) | 40 % (names only) | 50 % (names, kits, no codes) | 90 % | 90 % |
| **Weighted overall** | **≈45 %** | **≈57 %** | **≈52 %** | **≈60 %** |

---

## 4. Generators: reuse and new work

### 4.1 Reuse matrix (✓ = use as is; ✎ = new parameters or a variant mode; ✚ = new generator; — = not used)

| Generator | SM 610 | SX 125 | FZ6-S | F 900 XR | Notes |
|---|---|---|---|---|---|
| `wheel.py` hub / rim / spokes, `lacing.py` | ✓ | ✓ | — | — | 17" rims; wide 4.25 rear (SM) |
| **`cast_wheel.py`** | — | — | ✚ | ✎ | Spoke count and section from fiche + photo; FZ6 5-spoke R6 type; F 900 XR two designs (2020-24, 2025+ lighter). Integral disc and sprocket carrier bosses. Rim profile shares `rim()` bead geometry. |
| `brake.disc` → **floating disc** (rotor + carrier + buttons) | ✚ | ✎ (floating per PR) | ✎ (5-bolt) | ✓ | one generator with a `floating` flag |
| **`caliper_fixed4`** (axial / radial mount) | ✚ (radial Brembo, photo) | — | ✎ (axial, 30.2 + 25.4 bores, OEM) | ✎ (radial) | the DR sliding caliper stays for SX front and all rears |
| `rear_caliper.py` 1-piston floating | ✓ | ✓ | ✓ (38.1) | ✓ | |
| **`fork_usd.py`** (outer tube up, axle clamp foot, leading-axle option, guard) | ✚ (45, Marzocchi) | ✓ (41) | — | ✓ (43) | built on `fork.py` primitives |
| `fork.py` conventional | — | — | ✓ (43, 210 pitch) | — | |
| `triple_clamp.py` | ✎ (2008 Tommaselli risers) | ✓ | ✎ (cast top clamp + bar crown) | ✎ | |
| `handlebar.py` | ✓ (tapered bar) | ✓ | ✓ (tubular bar on crown) | ✓ + hand guards | |
| `shock.py` | ✓ (Sachs) | ✓ | ✓ (stroke 50) | ✓ (+ ESA body option) | |
| `linkage.py` (progressive) | ✓ | ✓ | — | — | |
| **direct-mount mode** in `swingarm_shock_build.py` | — | — | ✚ | ✓ | upper eye on the frame, lower on the swingarm |
| `swingarm.py` box section | ✎ (light alloy) | ✓ (steel) | ✎ (aluminium; 590 OEM) | — | |
| **`swingarm_cast.py`** (double-sided cast aluminium with variable section) | — | — | (option) | ✚ | |
| `frame_tubes.py` / `frame_fittings.py` | ✓ (+ alloy rear subframe) | ✓ | — | ✎ (tubular rear frame) | |
| **`frame_spar_cast.py`** (two cast half-shells along a spar centre-line, bolted at head and pivot) | — | — | ✚ | — | lofted sections fitted to fiche FIG 20 and photos |
| **`frame_shell.py`** (pressed-sheet bridge shell, Blender-assisted) | — | — | — | ✚ | mostly hidden; envelope + mount bosses |
| `engine_case.py` | ✎ | ✎ | ✎ (wide case, 4 cylinders) | ✎ (twin, dry sump) | |
| **`engine_cylinder_liquid`** (smooth barrel + water jacket, hose spigots) | ✚ | ✓ | ✎ (4-bore block) | ✎ (2-bore block) | sibling of the finned `engine_cylinder.py` |
| `engine_internals_layout` SOHC rocker | ✓ (DR-type) | — | — | — | |
| **`head_dohc`** (bucket or finger follower, cam chain, N cylinders) | — | ✚ (bucket) | ✓ (bucket, 4 cyl) | ✎ (cam followers, 2 cyl) | |
| **N-cylinder crank / layout** (`crankPinPhaseDeg[]`, firing order, balance shafts) | — | — | ✚ (flat-plane 180°) | ✓ (2 pins 90° apart = 270/450) | one generator; singles stay index 0 |
| **`radiator.py`** (core box, tanks, fins texture, cap, fan, shroud mounts) | ✚ (double, both sides) | ✓ | ✓ (300 × 188 × 24 OEM) | ✓ | |
| `exhaust_route` / `route_solids` / `exhaust_parts` | ✎ (2 → Y → high left can) | ✎ (under-engine cat collector → high right can) | ✚ **4-2-1 + balance pipe + underseat shell box with twin outlets** | ✎ (2-1 manifold + pre-silencer box + RH silencer) | |
| `intake_parts` → **throttle body mode** | ✎ (42) | ✎ (32) | ✎ (2 × dual 36EIDW) | ✎ (2 × 48 twin housing) | |
| `drive_parts` + runtime chain | ✓ 520 × 112 | ✎ 428 (pitch 12.7) | ✎ 530 × 118 | ✎ 525 × 122 | |
| **Bodywork / fairing workflow** (Blender SubD + creases, BW1-BW3) | supermoto shrouds, plates, fenders | same + three generations | half fairing, visors, screen, belly-pan accessory | half fairing, adjustable screen, tank cover, hand guards, cases | **depends on DR650SE M3** |
| `blender/lib/tyre.py` → **road radial profile** | ✚ (Pirelli MTR 22 / MTR 01) | ✎ (CST) | ✎ (BT020 / D252) | ✎ | profile from tyre-maker section data where public |

### 4.2 New generator specs (inputs → checks)

| Generator | Key inputs (canonical keys) | Done when (on at least 2 bikes, as `MODELING-PLAN.md` §4 requires) |
|---|---|---|
| `cast_wheel` | `wheel.*.rim.bead_seat_dia` (431.8), `wheel.*.rim.width`, `wheel.*.spokes` (cast count), hub width, bearing designations, disc boss PCD | W1, W2, W3; spoke count = photo; FZ6 + F 900 XR |
| `fork_usd` | `fork.stanchion_d`, `fork.travel`, `chassis.fork_spacing`, `chassis.fork_offset_total`, axle lead | F1-F4; SM 610 + SX 125 (+ F 900 XR) |
| floating disc + `caliper_fixed4` | `brake.*.disc.{od,id,thk,bolts,bolt_pcd}`, piston bores | B1-B3; SM 610 + FZ6 |
| direct-mount shock | eye points, stroke, wheel travel | S2-S3: FZ6 130 mm wheel travel from 50 mm stroke (mean ratio ≈ 2.6); F 900 XR 172 |
| `frame_spar_cast` | spar centre-line through head, pivot and 5 engine mounts; section loft | FR2, FR3, G7 |
| `engine_cylinder_liquid`, `radiator` | bore, block pitch (FZ6: from crank width 268.8-270.0), radiator core | E1, E3; core box = OEM ±1 mm (FZ6) |
| `head_dohc` | valve Ø and angles, lobe heights, cam centres (EST) | E5, E6; SX 125 + FZ6 |
| N-cylinder layout | `engine.firing_order`, `engine.crankpin_phase_deg[]`, `engine.rod_cc` | **E8 (new):** piston phase at each TDC matches the firing chart to ±0.5°. **E4** per cylinder. |
| 4-2-1 / 2-1 exhaust | port positions, pipe ODs (EST), merge points, outlets | X1 + **X2 (new):** network export (segment lengths and diameters) consumed by the audio compiler (`SYNTH-DESIGN.md` §5.1 `exhaustPaths`) |

### 4.3 Bonus reuse back into the existing five
- The SM 610 / SX 125 **17" spoked wheels + floating disc + radial caliper** are a natural **supermoto wheel-set option slot** for the DR650SE and XR650R. The rig socket stays the same; only `wheelRadius*` changes (`DATA-MODEL.md` §4.10).
- `fork_usd` can serve the XR650R's later aftermarket forks if those are ever wanted.

---

## 5. Order and effort

### 5.1 Prerequisites from the existing plan
1. **DR650SE M3**, or at least its bodywork step 12 (BW1-BW3) and variants step 16 (V1-V4). Every friend's bike is bodywork-led, and the SubD-shrink guard has not been proven yet.
2. **Catalogue converter + validator** (`build_catalog.py`, `validate.py`), already in use for the DR650SE.

### 5.2 Work packages (agent-days, sequential; parallel agents shorten this)

| # | Package | Content | Effort | Gate |
|---|---|---|---|---|
| F0 | Stage 0 for all four | errata, 4 converter adapters, key maps and params, bindings, ISO/DIN std parts, reference rigs, 2020 BMW photo calibration | 4-5 | §2 gate |
| F1 | **SM 610 i.e.** | chassis (spoked wheels, USD fork, floating disc + radial caliper, alloy swingarm + linkage, tube frame from the frame-check table), liquid single (SOHC rockers reused), radiators, Y exhaust, throttle body, bodywork and 5 schemes | 17-24 | all §6 checks; G7 ≤ 15 mm |
| F2 | **SX 125** | reuses F1 generators; DOHC bucket head; three generation sub-trees (exhaust, airbox, tank, bodywork, finish) | 13-18 | G7 ≤ 25 mm (photo ±40) |
| F3 | **FZ6-S** | cast wheels, twin front discs + 4-piston calipers, conventional fork + cast crown, direct shock, cast spar frame, inline-4 (N-cylinder layout + DOHC ×4), 4-2-1 + underseat box, half fairing, variants (2004-07, ABS, colours) | 24-32 | E8; G7 ≤ 20 mm |
| F4 | **F 900 XR** | cast wheels (2 designs), USD fork, radial calipers, cast swingarm + direct strut, shell frame, twin (N-cylinder layout), 2-1 manifold + pre-silencer + RH can, fairing + screen, accessories (cases, top case, spoiler, guards) | 24-32 | E8; G7 ≤ 20 mm |
| S1 | Sound, singles | `BIKE_ENGINES.sx125` / `.sm610ie` (EST cam timing ±10°, rod EST), stock networks, aftermarket options in `EXHAUSTS.json` form | 2-3 | AC1-AC4 |
| S2 | **N-cylinder synth core** | per-cylinder 0D model sharing one crank ODE, firing-phase table, multi-port network junctions, quality tiers, CPU budget | 8-12 | AC1-AC5 on the F 900 XR |
| S3 | Twin and I4 tuning | F 900 XR curve match; FZ6 calibration to the R6 CC0 recording | 3-5 | AC3-AC4 |
| R1 | Ride game | asphalt surfaces, road/supermoto track section, tyre families, CG/brake/aero inputs, 6-speed panel check, ABS | 6-9 | §8.3 checks |
| **Total** | | | **≈ 100-140 agent-days** | |

**Suggested parallel tracks:**
- **A (3D):** F0 → F1 → F2 → F3 → F4.
- **B (sound):** S1 now → S2 → S3. The core is validated on the twin, which is cheaper on CPU and has a distinctive 270° fingerprint.
- **C (ride):** R1, any time after F0.

The F 900 XR and FZ6 can be **heard** in the app long before their GLBs exist: the `specs.js` and `BIKE_ENGINES` entries are enough.

### 5.3 Assembly order within each bike
Same dimension chain as `MODELING-PLAN.md` §5.2 steps 1-16, with these inserts:
- **Step 1b, radiator(s) and cooling hoses:** after the frame, before the bodywork.
- **Step 7, engine exterior:** for twins and fours, build the block as one casting with N bores. Head covers per bike.
- **Step 11, exhaust:** also export the network centre-lines for the synth (X2).
- **Step 12, bodywork:** for faired bikes, model the screen as a separate node with the height positions (F 900 XR: 1320-1420 over the screen, 2020-24) and the accessory screens as option sub-trees.

---

## 6. Acceptance checks (extending `MODELING-PLAN.md` §6; the tolerance classes are unchanged)

### 6.1 Global and assembly checks with the friends' numbers

| Id | Check | SM 610 i.e. | SX 125 (E5) | F 900 XR | FZ6-S |
|---|---|---|---|---|---|
| G1 | Wheelbase | 1485 ±1 | 1430 ±5 (RDW whole cm; E4 1410) | 1521 / 1535 ±1 (by generation) | 1440 ±1 |
| G2 | Caster | 27.0° ±0.1 | **photo only**: report the value, tol ±2° | 25 ± 1° (estimated, verifier) | 25.0° ±0.1 |
| G3 | Trail | 70 ±1 | report only | 105 ±2 | 97.5 ±1 |
| G5 | L / W / H | 2080 / 820 / 1190 (±1 %) | 2080 / 820 / 1140 (±5 RDW) | 2160 / 860 (2020-24 levers) / screen 1320-1420 | 2095 / 750 / 1215 |
| G5 | Seat height; ground clearance | 910 ±10; 245 ±5 | 880 ±10; — | 825 / 820 ±10 | 795 ±10; 145 ±5 |
| G6 | Sides | chain L, front disc L, **silencer L**, rear pedal R | exhaust R; chain and front disc **to confirm** | chain L, exhaust R, rear disc R, front ×2 | chain L, collector R, silencer centre (2 outlets) |
| G7 | Side-view overlay | ≤ 15 mm on the flipped WM A.15 | ≤ 25 mm on the 2021 / 2025 press photos | ≤ 20 mm on P90579160 (and P90373128) | ≤ 20 mm on the Commons photo, excluding frame finish and header routing |
| W1 | Bead seat | 431.8 ±0.2, all four bikes | | | |
| W2 | Rim width (front / rear) | 3.50 / 4.25 in | 2.50 / 3.50 | 3.50 / 5.50 | MT3.50 / MT5.50 |
| W3 | Tyre OD (nominal, DER) | 599.8 / 611.8 ±1 % | 591.8 / 613.8 | 599.8 / 629.8 | 599.8 / 629.8 |
| W5 | Spokes | per fiche (confirm count) | 36 / 36 | **CW1 (new):** cast spoke count and phase vs photo | CW1: 5 |
| B1 | Disc OD / thk | 320 / 220 (thk from WM) | 300 / 220 (±2, conflict 218) | 2 × 320 × 4.5 / 265 × 5.0 | 2 × 298 × 5 / 245 × 5 |
| B2 | Disc bolts | fiche qty | fiche qty | fiche qty | 5 per disc (M6 front, M8 rear) |
| B3 | Caliper bores | — (photo 4-piston) | — | — | 30.2 + 25.4 / 38.1 |
| D1 | Sprockets | 15 / 45 (fiche 43, 44 options) | 13 / 62 | 17 / 44 | 16 / 46 (PCD 81.37 / 232.63) |
| D2 | Chain centre distance | C = 646 ±5 (112 × 520) | 428 links unresolved (138 / 142, retailer data): **report only** | 122 links, 15.875 pitch: compute; ±5 | C = 686.4 ±10 (118 × 530) |
| F1 / F2 | Fork OD / travel | 45 / 250 (USD) | 41 / 240 (USD) | 43 / 170 (USD) | 43 / 130 (conventional) |
| F3 | Total fork offset | 73.8 ±1 (DER) | report | 31 ±1 (OEM) | 38.4 ±5 (DER) |
| **F5 (new)** | Fork pitch (stanchion centres) | — | — | — | 210 ±0.5 (OEM) |
| S2 / S3 | Shock / wheel travel | spring installed 234.5-237.5; wheel travel 290 ±10 | 210 ±10 (E4 220) | 172 ±5 | stroke 50 → wheel 130 ±5 |
| S1 | Pivot / swingarm length | pivot = frame-check origin ±3 mm against points A-M | pivot ±40 | pivot ±20 | **length 590 ±2 (OEM)**, pivot ±25 |
| **FC1 (new)** | Frame-check table | the 11 printed points (N with sign corrected) within ±10 mm of the drawn locations | — | — | — |
| E1 | Bore × stroke | 98 × 76.4 | 58 × 47 | 86 × 77 (×2) | 65.5 × 44.5 (×4) |
| E4 | `pose()` kinematics | rod EST (flag) | rod EST (flag) | rod EST (flag) | rod 88 ± 6 EST (flag) |
| E5 / E6 | Valves / lobes | lobes 33.410 / 33.198; valve angle 20°/20° | lobes 31.488 / 30.864 (E4) | heads 33.5 / 27.2 | heads 25 / 22, lobe A 32.45-32.55 |
| **E8 (new)** | Firing phases | 720° | 720° | pins 90° apart → TDCs at 0° / 270° | 1-2-4-3 at 0 / 180 / 360 / 540 |
| **E9 (new)** | Radiator core box | — | — | — | 300 × 188 × 24 ±1 |
| X1 / X2 | Exhaust | 2 ports → Y → can L; network export | 1 port → collector → can R; length 615 ±40 (E5) | 2 → 1 → box → can R; outlet ±22 mm | 4-2-1 + 2-3 balance; 2 outlets; network export |
| BW2 | Tank volume | 12.5 l ±5 % | 7 l (E5) / 7.5 (E4) | 15.5 l (hidden under-seat tank) | 19.4 l |
| C1 | Width at bars | 820 ±5 | 820 ±5 | 860 (levers, 2020-24) / 920 (guards, 2025+) | 750 ±5 |
| V1-V4 | Variants and options | 5 schemes; 2007 seat colours | 13 schemes; generations | 11 model-year rows + accessories | 5VX6 types A/B/C + wheel finish rule |

### 6.2 Sound acceptance (new; on top of `SYNTH-DESIGN.md` §19)

| Id | Check | SM 610 | SX 125 | F 900 XR | FZ6-S |
|---|---|---|---|---|---|
| AC1 | Firing pattern | rpm/120 fundamental: 13.3 Hz at 1600 idle | 15.8 Hz at 1900 idle | cycle harmonics k1…k8 relative amplitudes 0.77, 1.41, 1.85, **0**, 1.85, 1.41, 0.77, 2.00 (2nd order cancels); odd/even ratio within the 270°-twin band of the proxies (−9 to +5 dB) | 2nd order (rpm/30) dominant: 43.3 Hz idle, 400 Hz at 12,000 |
| AC2 | Idle / limiter | 1600 / limiter EST (8250 is a display threshold, not a limiter) | 1900 ±100 / EST ≈10,500 | 1250 / 9000 (9250 on 2025+) | 1300 / red 14,000, limiter EST |
| AC3 | Reference recording | none free → owner recording (§9) | 6 shippable proxies (single 125s) | fs-881965 (CC BY 4.0) and fs-544617 for rhythm; F 800 GS 360° as the negative contrast | fs-855305 R6 (CC0) |
| AC4 | Torque / power | 39 kW class only: report | peaks per generation | **13-point OEM curve (2020-24)**, P = T·ω ±2 % | peaks 72 kW / 63.1 Nm |
| AC5 | Absolute level (calibrated Pa, no normalisation) | — | **RDW stationary 85 / 88 / 86 dB** at 5350 / 5000 / 5250 rpm: the only homologation noise values among the four | 92 dB(A) stationary (secondary): report | — |

---

## 7. Configurator content

### 7.1 Factory colours (seed `KHR_materials_variants` + `colours.json` schemes)

| Bike | Schemes per year (from `colours.json`) | Non-paint finishes to model |
|---|---|---|
| SX 125 | 2018 Red Fun, Black Drift · 2019 carry-over (undocumented) · 2020 Red Raceway, Silver Speedway · 2021 + Rally Tribute · 2022 Red Flash, Silver Alien, Yellow Stark · 2023 (JP) Yellow Stark, Silver Alien, Red Flash · 2024 (JP) White Wonder, Black Spider · 2025 Cubozoa White, Varanus Black · 2026 + Tarantula Blue (JP) | E4 silver engine and covers, black frame; E5 on glossy black frame, engine, swingarm, rims and bar. Decal sets per scheme (161 decal and emblem rows). **No paint codes exist publicly**; the colours are photo estimates. |
| SM 610 i.e. | 2007 black-white-red, gray, yellow-blue (graphic kits) · 2008-09 red/white (list EUR 7,920), dark grey/"nero" (EUR 8,019) | grey/silver frame; natural alloy subframe and swingarm; black Marzocchi tubes; gold disc carrier and Brembo caliper (photo; verify). 2007 seat in 3 colours. |
| F 900 XR | 2020-23 Light White YNB5 (Basic) · 2020-21 Galvanic Gold WN2Z (Exclusive) · 2020-22 Racing Red YNA5 (Sport, gold fork tubes) · 2022-23 Blackstorm WND2 (Triple Black) · 2023 Racing Blue WN2L (Sport) · 2024 Lightwhite uni 2 YN4B, Blackstorm 2 WN2U, Racingblue 2 WN4C · 2025+ Racing Red, Blackstorm, Lightwhite/Racingblue (red wheels) | Granite Grey / Mineral Grey trim panels; silver vs black wheels; engine black (Avus Black, 2024). 84 per-part allocations. |
| FZ6-S | 2004 Silver Tech S3 0791, Galaxy Blue DPBML 0865, Blue Stone DNBME 0866 · **2005 A DPBML 0865 / B DNMB 0853 / C BS4 0820** · 2006 DNMB, BS4; FZ6-SS Lava Red DRMK 0918, Yamaha Blue DPBMC 0564 · 2007 DNMB, BS4 · ABS 4P5x and FZ6-N tables | **Wheel rule:** 2005 SL silver 0035 on DPBML, LGB low-gloss black 0098 on DNMB / BS4; 2006 on LGB only. Silver frame and engine in 2005 press photos. Unsuffixed body parts (-00/-10) are **not** body-paint matched (verifier). |

### 7.2 OEM options and accessories (option slots per `DATA-MODEL.md` §4.10)

| Bike | Slots |
|---|---|
| SX 125 | `generation` (E4 / E5 / E5+: exhaust, airbox, tank, bodywork, finish); `abs` (front-only Bosch, standard); E5 secondary-air reed valve (internal); USB under seat (E5) |
| SM 610 i.e. | `rear_sprocket` 45T std / 44T / 43T (fiche; changes D2 and gearing); `power` 39 kW / 22 kW ECU (VIN list); `market` USA filter canister (fiche 051032); `handlebar` 2007 crossbar / 2008+ tapered |
| F 900 XR | Group 77 (55 diagrams): touring cases, 30 l top case, soft luggage, Atacama luggage (2020-24), tank bag, comfort / high / low seats, sport / tinted / high screens, engine spoiler, protection bar, HP milled levers and footrests, Shift Assistant Pro, cruise control, heated grips, RDC, LED auxiliary lights, navigator cradle, M Endurance chain, centre stand, hand guards, bar-end mirrors (2025); `suspension` standard / ESA strut; `seat_height` 825 / 795 / 775 / 845; `style` Basic / Sport / Exclusive / Triple Black |
| FZ6-S | Brochure accessories: sub-cowl (belly pan, matching silver), SBK flat bars, raised screen, rack + 44 l top case, crash rollers, carbon front fender; `abs` FZ6-SA (+5 kg); `variant` 2004 / 2005 / 2006 / 2007 5VXL (4S8 frame and header with O2) / FZ6-N naked (height 1085) |

### 7.3 Exhausts (configurator and synth; `EXHAUSTS.json` schema, all can internals `estimated`)

| Bike | Stock | Aftermarket (real products, status from the research) |
|---|---|---|
| SX 125 | 3 generations (E4 cat collector + can; E5 stainless can 2B007007, 615 mm; E5+ short matte can 461 mm) | Arrow Thunder E4/E5; GPR Furore Evo4 Nero / Poppy, Albus Evo4, racing versions, Penta Ti, decat; LeoVince LV One Evo (discontinued; 2.55 kg, −3.03 kg vs OEM); Giannelli Ipersport (E4). 13 options; prices in `SOURCES.md` §4. |
| SM 610 i.e. | 2 → Y → high left can with cat | GPR Furore Nero / Poppy slip-on, Poppy mid-full, GPE Anniversary Ti / Poppy (current listings); Virex (dead link); LeoVince X3, Akrapovič, Arrow, Quat-D, X-Racing Ti (video evidence only; mark as unverified) |
| F 900 XR | manifold + pre-silencer + RH can (6.8-7.41 kg) | Akrapovič Slip-On Ti S-B9SO1-HAPLT (5.8 kg DER); BMW sports silencer with Akrapovič (2025 accessory, −1.2 kg); SC-Project Conic B36D-34T (4.3 kg, Euro 5+); Mivv X-M1 B.037.LC4T (2.2 kg); LeoVince Factory S 14353STU (93 dB with killer) |
| FZ6-S | 4-2-1 + cat + underseat box (≈5.9 kg DER) | LeoVince LV One EVO II 8422E (5.10 kg, e-approved with cat); Two Brothers M-2 V.A.L.E. dual; GPR Ghost; GPR M3 Poppy; Scorpion Factory (gone); LeoVince S1 full system (used only); the Akrapovič-style option is **virtual** and must be labelled as such in the UI |

Rule carried over from `SYNTH-DESIGN.md` §10.2: no brand names on generic presets. Real products are named only with their sources.

---

## 8. Sound and ride-game needs

### 8.1 Singles (SM 610, SX 125): parameters only
- Add `BIKE_ENGINES` entries from each bike's sound file: `husqvarna-sm610ie/sound-exhaust.json` `engine` and `aprilia-sx125/sound.json` `engineForSound`.
- **Valve timing and rod length are unpublished for both.** Use `estimated ±10°`, as the DR650SE and XT600 entries do.
- SX 125 specifics: DOHC with high rpm (11 kW at 10,000-10,700) and a 32 mm throttle body. Throttle bodies replace carburettors on both bikes, so the `carb.type` field needs an `efi` value with no CV-slide dynamics.
- SM 610 specifics: 2 exhaust ports into a Y, then a left can (`exPorts: 2`, `outlet` at z ≈ −0.15).
- Cooling is liquid on both bikes, which sets wall temperature and head damping (`SYNTH-DESIGN.md` §11.1).

### 8.2 N-cylinder synth core (F 900 XR twin, FZ6 inline-4)
- One crank ODE with N 0D cylinders. Crank-pin phase table:
  - F 900 XR: [0, 270] firing.
  - FZ6: 1-2-4-3 at [0, 180, 540, 360] per cylinder index.
- Inertia torque summed per cylinder. Balance shafts are modelled only as inertia.
- **Exhaust networks** (extend `SYNTH-DESIGN.md` §5.1):
  - F 900 XR: 2 ports → 2 headers (≈42 OD, ≈650 mm, EST) → collector → pre-silencer/cat box (≈255 mm) → link → RH silencer (≈510 mm) → outlet.
  - FZ6: 4 primaries (32 ± 3 OD, 0.45 ± 0.10 m) with a balance pipe between 2 and 3, as a lumped 3-port side branch → 2 secondaries → collector + cat pipe (50 ± 5, ≈1.0 m) → shell box (6-8 l) → **2 outlets**. Make the **4→2 pairing** a configuration switch until it is resolved.
- **Intake:**
  - F 900 XR: shared airbox with two snorkels.
  - FZ6: down-draft airbox (8 ± 2 l EST) with a single snorkel.
- **CPU:** the single-cylinder prototype measured 5.7-7.1 % of one core. Budget the I4 at the "high" tier at ≈4× the cylinder cost plus the larger network. Plan a "medium" tier for the I4: shared cylinder thermodynamics with per-cylinder phase-shifted mass-flow injection. **Measure before committing.**
- **Validation:**
  - F 900 XR: AC1 comb fingerprint and AC4 curve.
  - FZ6: AC1 and AC3 against the R6 CC0 recording. The R6 has different cams and airbox, so judge character, not level.

### 8.3 Ride game (`src/sim/*`; proposals for the sim owner)

| Need | SM 610 / SX 125 (supermoto) | FZ6-S (road sport-touring) | F 900 XR (adventure-sport tourer) |
|---|---|---|---|
| **Surface** | new `asphalt` (+ `asphalt_wet`, `kerb`) entries in `SURFACE_GRIP` (μ, kp, slide, crr: EST, to calibrate). Supermoto track = asphalt loop + one dirt section (reuses the existing dirt). | asphalt road loop / hill road | asphalt + gravel road (existing gravel) |
| **Tyre family** (new multiplier per surface) | road/supermoto radial: high asphalt μ, poor dirt μ (EST) | sport radial | sport-touring radial |
| Mass (bike, OEM) | SM 142.5 kg (no fuel; +12.5 l fuel → ≈152 DER); SX 134 kg running order | 207 kg wet | 219 kg (216 on 2025+) DIN, 90 % fuel |
| CG share front | EST (no OEM data) | **51 % (OEM)** | **112 / 219 = 51.1 % (DER from OEM wheel loads)** |
| Geometry → `chassisParams` | WB 1485, 27° / 70; travel 250 / 290 · SX WB 1430, rake EST, travel 240 / 210 | WB 1440, 25° / 97.5, travel 130 / 130, lock 35° | WB 1521 / 1535, 25° ±1 / 105, travel 170 / 172 |
| Gearing | SM primary 2.343, 6 gears 2.615…0.769, 15/45 · SX primary 2.379 (secondary source), 3.0…0.9565, 13/62 | primary 1.955, 2.846…1.083, 16/46 | primary 1.821, 2.833…0.968, 17/44 |
| Rpm | SM idle 1600, limiter EST · SX idle 1900, limiter EST ≈10,500 | idle 1300, red 14,000, limiter EST | idle 1250, limiter 9000 / 9250 |
| Power | SM: 39 kW class, no rpm → **synthesised curve, flagged** · SX: per-generation peaks | peaks only → `synthTorqueCurve`, flagged | **13-point OEM curve** (2020-24) |
| Brakes | single front disc + radial (SM); front ABS only (SX, OEM) | **2 front discs**: `frontBrakeMax` needs a disc count, not only `disc_mm`; ABS on FZ6-SA only | 2 front discs; ABS standard (extract the RM rows on ABS, ASC and riding modes first; not yet in `service-data.json`) |
| Aero `cdA` | naked supermoto, upright rider (EST) | half fairing (EST); calibrate to the gearing speed table (234 km/h at 12,000 in 6th is gearing, not top speed) | fairing + screen positions (EST); RM "top speed > 200 km/h" is a lower bound only |
| Top-speed check | **SX: RDW Vmax 110 km/h (homologation)**, the only hard top-speed target | none published | > 200 km/h |
| Handling character to tune | trail-braking slides, backing in, wheelies (light, short WB) | stable, quick steering (25°), wind protection | heavy, stable, long-travel |
| UI | 6-speed panel (check "N/1-5"); SX LCD/TFT by generation | analogue-style tach to 14,000+ | TFT dash (layout from the RM general views) |

---

## 9. Owner session: highest-value missing data (one visit per bike)

These are owner-measured values, tagged `owner-measured`. Method notes follow `MODELING-PLAN.md` §8.

| # | Measurement | Closes | Bikes |
|---|---|---|---|
| 1 | **Orthographic side photos** of both sides: camera ≥ 10 m away with a long lens, at axle height, a tape measure on the ground under the axles, bike vertical on a level floor | G7 references; fixes the mirrored photo (SM), ±40 mm (SX) and the US photo (FZ6) | all |
| 2 | Steering-head angle with an inclinometer on the fork tube (bike vertical, unladen) | G2 | **F 900 XR** (64° vs 65°), **SX 125** (unpublished) |
| 3 | Pivot to rear-axle distance (adjuster at mid) and pivot height | S1 | all |
| 4 | Shock eye-to-eye at rest and eye positions | S2 | all |
| 5 | Fork-tube spacing and top-clamp offset | F3, F5 | SM, SX, F 900 XR |
| 6 | Header ODs per pipe, can length, can OD/section, outlet ID; **which primaries merge** (FZ6) | X1, synth networks | all; FZ6 pairing |
| 7 | Chain size stamped on the side plate and link count | D2 | **SX** (428, 138 vs 142), **F 900 XR** (525 assumed) |
| 8 | Disc ID, PCD and bolt count; caliper piston count | B1-B3 | all |
| 9 | Paint: photograph the frame, tank and wheel colour label or VIN plate; photos under daylight with a grey card | V2 colour truth (no RGB exists for any bike) | all |
| 10 | **Own audio recordings** of the friend's bike, following the `RECORDINGS.md` calibration protocol: idle, free revs to the limiter, steady 3000/5000 rpm, plus a pass-by. Use a fixed mic position (exhaust side, 0.5 m, 45°, as in ISO 5130) and a phone or recorder with no AGC. Record the bike model, year and exhaust. | AC3 reference for all four; the only way to have a *real* SM 610 / SX 125 / F 900 XR / FZ6 sound. **Shippable if the owner agrees to a free licence** (e.g. CC0). | all |
| 11 | Year, market, VIN model code and any aftermarket parts fitted | D4 / Q1 default variant | all |

Value per bike:
- **SM 610:** items 1, 3, 6 and 10 alone lift it to roughly the DR650SE's data level.
- **SX 125:** items 1 and 2 remove its biggest gap.

---

## 10. Gaps (after verification) and paid options

### 10.1 Gaps that stay without an owner session
- **All four:**
  - valve timing;
  - rod length;
  - cylinder tilt;
  - exhaust pipe dimensions;
  - paint RGB.
- **SX 125:**
  - rake and trail;
  - redline;
  - E5/E5+ engine data;
  - 2025+ fiche;
  - SX owner's manual.
- **SM 610 i.e.:**
  - valve heads;
  - power and torque curve;
  - limiter rpm;
  - recordings (0 free).
- **F 900 XR:**
  - all workshop data (valve clearances, torques beyond the RM);
  - 2025+ power curve;
  - MY2022 colour facts (secondary only);
  - no F 900 recording.
- **FZ6-S:**
  - 4→2 pairing;
  - limiter rpm;
  - power curve;
  - disc ID and PCD;
  - shock eye positions;
  - no FZ6 recording.

### 10.2 Paid or gated (none were bought)

| Bike | Item | Price / condition | Would give |
|---|---|---|---|
| SX 125 | Piaggio press-account full-res photos (up to 6720 × 4480) and PR PDFs | free registration with email activation | far better side-view calibration than the 640 px previews |
| SX 125 | SX/RX 125 manual CD (ebay.de 225899194524) | price not captured | the SX owner's / workshop / parts data |
| SX 125 | RS4 125 blueprint (the-blueprints.com) | €12 | relative only; a different bike |
| SM 610 i.e. | emanuals.com: 2007 / 2008 workshop PDFs, **parts catalogue 8000B0835** | subscription USD 33/month or USD 197/year | official parts book (the dealer fiche already reproduces it) |
| SM 610 i.e. | ManualsLib PDF of WM / OM | free, but needs a captcha (the user can do it by hand) | page images of the OM spec tables |
| SM 610 i.e. | printed WM reprint (eBay UK 145705205877) | price not captured | — |
| F 900 XR | BMW AOS repair data (independent-repairer time-based access) | price not public | valve timing, clearances, torques, wiring |
| F 900 XR | used BMW workshop literature (eBay) | about US$20-200; F 900 coverage unconfirmed | — |
| F 900 XR | Freesound lossless originals | free login | better analysis than the HQ previews |
| FZ6-S | Haynes 4751 "Yamaha FZ6 Fazer 2004-2008" | US$26.14-54.95; £24.73-25.80 | wiring and some dimensions; no valve timing expected |
| FZ6-S | paper SM LIT-11616-17-50 | used, about US$40-80 | same as the free PDF |
| FZ6-S | magazine dyno tests (e.g. MO 12/2006 exhaust test) | about €5-10 per back issue | **power/torque curves** stock vs aftermarket |

---

## 11. Milestones

| Milestone | Content | Effort (agent-days) |
|---|---|---|
| FM0 | Stage 0 for the four bikes (§2) + the owner session (§9) if possible | 4-5 |
| FS1 | SM 610 and SX 125 audible in the app (specs + `BIKE_ENGINES` + exhaust options); ride surfaces (asphalt) | 4-6 |
| FM1 | SM 610 i.e. complete GLB (all §6 checks, 5 schemes, sprocket / power / handlebar slots) | 17-24 |
| FM2 | SX 125 complete with three generations | 13-18 |
| FS2 | N-cylinder synth; F 900 XR and FZ6 audible (twin first) | 11-17 |
| FM3 | FZ6-S complete (cast wheels, inline-4, spar frame, fairing, 2004-07 / ABS / FZ6-N variants) | 24-32 |
| FM4 | F 900 XR complete (twin, shell frame, fairing, accessories, both generations) | 24-32 |
| FR | Ride: road and supermoto track sections, tyre families, ABS, per-bike tuning | 6-9 |

A milestone is accepted only when every applicable check in §6 passes, or has an explicit waiver tied to a gap in §10.1. This is the same rule as `MODELING-PLAN.md` §9.
