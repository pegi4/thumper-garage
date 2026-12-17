# Tomos: plan to bring every Tomos family into Thumper Garage on the OEM pipeline (APN 6 first)

Written by the `tomos-modeling-plan` task on 2026-12-17.

**Inputs read for this plan:**
- `LINEUP.md` / `lineup.json`: 106 entries in 8 families. `puch_licence` was researched inside `colibri_puch`, so there are 7 family folders.
- `SOURCES-HUB.md`.
- The seven family folders after their verification passes: `{SOURCES,MODELING-SHEET,VERIFICATION}.md` and the JSON files.
- The big-bike plans this one extends: `../MODELING-PLAN.md` (DR650SE first) and `../FRIENDS-MODELING-PLAN.md`.
- `../DATA-MODEL.md`, `../sounds/{SYNTH-DESIGN,RECORDINGS,EXHAUSTS}.md` and `../_3d-references/REPORT.md`.
- A read-only look at `tools/asset-pipeline/` (generators, checks, bindings), `src/core/bike-model.js` (rig), `src/sim/params.js` and `src/audio/physical/` (the 4-stroke synth).

This task changed nothing under `src/` or `tools/`. Two other workflows own those trees, so everything below that touches them is a proposal for those owners. The only file written is this one.

**Conventions:**
- Project coordinates: metres, +X forward, +Y up, +Z to the rider's right, rear axle at x = 0, ground at y = 0.
- Values quoted here come from the family JSON files, which hold the source, page, quote, tag and `verified` flag. "est." means `estimated`, always with ±.
- Bike ids use a `tomos_` prefix (proposal for `src/bikes/registry.js`), for example `tomos_apn6` and `tomos_t12`, so the garage can group them under a Tomos menu.

---

## 0. Decisions

| # | Decision | Choice | Why |
|---|---|---|---|
| D1 | Pipeline | **Same hybrid pipeline as the DR650SE**: build123d generators → Blender assembly and variants → `bake.mjs` → `validate.py` → `glb-part-loader.js`. Every number goes through `ParamView` (`cad/lib/pv.py`). | Proven on DR650SE M1/M2. Nothing in the Tomos data needs a new toolchain. |
| D2 | First bike | **APN 6** (`tomos_apn6`) | User's flagship. It has the only factory spec sheet with a true side drawing (TN-APN6 Sl. 2), a full parts catalogue read by eye (PC-APN6, 473 rows), a 1998 catalogue covering all later variants (PC-APN6S-ALP), and a factory colour photo (1986 leaflet). |
| D3 | Default APN 6 variant | **Early APN 6, 1981-c.1986**: 6 V points ignition, 2½-18 wheels, wheelbase 1180, 1986 orange-red/black scheme. The **late APN 6** (12 V, 2½-17 / 2¾-17, 13/32 sprockets) is the first alternative sub-tree. | TN-APN6, the TN Sl. 2 drawing and the 1986 leaflet all describe the early bike. PC-APN6 describes the late bike, so for the early bike some 18-inch and 6 V parts must be inferred (see §4.1). **Q1 for the user:** which APN 6 did you have (year, 6 V or 12 V, 18 or 17 in. wheels, colour, Slovenian or Dutch)? The answer only changes the default, not the work. |
| D4 | New engine family | **A shared 2-stroke engine generator set** (`cad/lib/engine2t_*`) plus one pure-python **port-map module**. That module feeds the CAD cylinder, the kinematics/port check and the sound model, so port geometry has one source of truth. | Every Tomos engine except the Norton (4T twin), the SE/SM 125 (Yamaha 4T) and the E-lite (electric) is a piston-ported or reed-valve 2-stroke single, or a Puch split-single. |
| D5 | Sound | **A new 2-stroke synth core** (S2T), built in parallel with the 3D work. Validate it first on the **A35** (the only Tomos engine with factory port durations), then voice the APN 6. | The user ranks sound second after look. The current physical model (`src/audio/physical/model.js`) is a 720° valve-engine model and cannot produce a 2-stroke. An APN 6 can be heard before its GLB exists, as the friends' bikes can. |
| D6 | Look before internals | For every Tomos, the **exterior milestone** (frame, wheels, engine exterior, exhaust, tank, seat, plastics, lamps, colours, decals) comes **before** engine internals. | The user ranks the original look first. Moped internals are small and fully hidden behind the fan cowl and covers. |
| D7 | "Automatic variator" | The Tomos Automatic A3/A35/A52/A55 has **no variator**. It has two centrifugal clutches and two fixed sprocket pairs (TMS p.30-31, WM-A35 p.5). A CVT/variator generator is needed only for the bought-in scooters (TSR 50, Nitro, Twister), which come last. | Correction of the task brief, from the `automatic_a3` research. Tuning on the automatics means clutch springs, sprockets, cylinder, exhaust, carburettor and restrictor removal. |
| D8 | Ship vs calibrate audio | Recordings are used **offline** for calibration. A file ships in `public/` only if its licence allows it (CC0 / CC BY with credit) **and** the user agrees. No CC BY-NC, no YouTube. | Same rule as `../sounds/RECORDINGS.md`. The repo is public (MIT). |

---

## 1. Starting point (counted from the family JSON on 2026-12-17)

### 1.1 Research inventory

| Family (`research/tomos/…`) | Members | dimensions.json (verified) | service-data rows (verified) | parts rows (verified) | colour data | fiche images | Best documents |
|---|---|---|---|---|---|---|---|
| `apn` | 13 | 50 (42) | 267 (264) | 2,047 in 4 catalogues; PC-APN6 473 read by eye | 6 model-year entries, 7 survivor photos, **9 codes with RAL (2010)**, 7 decals | 61 | TN-APN6 (spec + Sl. 2 side drawing), PC-APN6, PC-APN6S-ALP 1998 (models A-E), OM-APN6S-ALP, OM-APN4, 1986 colour leaflet |
| `automatic_a3` | 21 | 103 (78) | 176 (170) | 1,756 (358) | 16 factory colour lists (UK/IT/NL 1984-89), 30 US rows (secondary), 2001 suffix system, 4 decal sets | 116 | **WM-A35** (port durations, ratios), OBN-A3MS-1985, US-BULLET-OM (scaled fig. 4), KOK leaflets |
| `colibri_puch` | 17 (incl. Puch SG/SV, Galeb, Norton) | 191 (161) | 320 (297) | 1,166 (CAT61 559 by eye; CAT72 607, 183 by eye) | 20 schemes, 44 named colours, all hex est. | 98 | OM1965 (head angle 63°, trail 85, seat 830), CAT61-EN, CAT72 fiche, **MS 50 true side drawing (1.718 mm/px)** |
| `t14_t15` | 16 | 90 (70) | 131 (108) | 2,923 (197) | 13 colour rows | 158 | OM14TLS, OMC15 (side drawing 1.64 mm/px), TN14M/15 SLC, PC15SLC80, PC14TL80, PCE90 |
| `bt50_ctx` | 8 | 54 (verify pass: 43 verified, 7 corrected) | 173 (136) | 1,377 (295) | 12 model/year records | 49 | WM AT/BT/ATX/NTX, CAT CTX 80, BT 50 S, ATX 50 C, leaflets 1973/78/85/88 |
| `automatic_modern` | 18 | 1,244 (1,193; 9 owner-measured) | 80 (60) | 4,698 in 10 catalogues | 99 model-year entries, 13 codes | 165 | tomos.si/nl spec tables 2005-18, 10 spare-parts catalogues, Revival OM fig. 4 |
| `misc_special` | 13 | 291 (227) | 256 (248) | 1,319 (scooters) | codes + racer liveries (photo) | 116 | OM Nitro/Twister, TMS Table 6 (racers), offroad brochures 2003/05 |

**Audio.** There are 29 audio files under `research/tomos/sounds/raw/` and `colibri_puch/sounds/`, some of them duplicates. **Identified Tomos engines with a free licence:**
- Commons *WWS_MotorcycleTOMOSColibrispecialD-3*, *…TOMOSD7* and *…TOMOSD-9* (CC BY 4.0, TMS collection racers);
- fs-787922 "moped tomos automatic passing" (CC BY 4.0, model unknown);
- fs-699628 "Old Tomos" (CC BY 4.0, Slovenia, model unknown).

Everything else is a proxy: Simson (CC0), Schwalbe (CC BY 4.0), generic mopeds. **No identified APN, 14/15, BT/CTX or A35 recording is free.** YouTube links are listed in the family files (links only).

### 1.2 What the app and pipeline already give (read-only survey)

| Asset | Status | Tomos relevance |
|---|---|---|
| `wheel.py`, `lacing.py`, `rear_hub.py` | hub, rim, spokes, cush drum, sprocket | spoked 16-23 in. moped wheels: **reuse**. Drums are missing. |
| `brake.py`, `rear_caliper.py` | disc, sliding caliper, master cylinder | only BT 50, CTX 80, Hip Hop, P12/P17 late automatics, scooters |
| `fork.py`, `triple_clamp.py`, `handlebar.py` | telescopic damper-rod leg, clamps, bar and controls | **reuse with small sizes**. Moped forks often use a single pressed crown plus headlamp brackets. |
| `shock.py`, `swingarm.py`, `linkage.py` | monoshock with reservoir, box swingarm, linkage | Tomos needs a **twin-shock mode** and a **pressed-steel swingarm** (no linkage, except NTX/CTX monoshock) |
| `frame_tubes.py`, `frame_fittings.py` | tube and box sweeps, plates, joggled plates, footrests, stand, pedal | tubular Tomos frames: **reuse**. Pressed-steel spine frames are **new**. |
| `engine_case.py`, `engine_cylinder.py`, `engine_shapes.py`, `engine_internals_build.py` | 4T single: split cases, finned cylinder/head, gears, springs, crank train, clutch, gearbox; `engine_internals_layout.py` is SOHC-4V specific | cases, fins, gears, clutch and crank parts reusable; ports, fan cowl, reed and the 2T layout are **new** |
| `exhaust_route.py`, `route_solids.py`, `exhaust_parts.py` | bent header, can, brackets | stock pipe + silencer: **reuse**. Expansion chambers (cones) are **new**. |
| `intake_parts.py` | CV carburettor, air box | needs a **slide-carb mode** (Bing 1/12, Dell'Orto SHA 14-12, PHVA 14, PHBG) |
| `drive_parts.py` + runtime chain | front sprocket, chain run | ½ × 3/16 in. chain (12.7 pitch), 94 rollers on the APN 6: needs a pitch **12.7** mode (the friends plan already plans one for the SX 125's 428 chain) |
| `std_parts.json` | JIS + DIN 127/471/472/934 + ISO 4762/7089/1234 | Tomos hardware is DIN/ISO: mostly covered; add DIN 933/931/7985/912 sizes M5-M8 as needed |
| `blender/lib/tyre.py` | carcass profile + tread | needs moped tread patterns (e.g. SAVA B8 on the Sprint/Targa) |
| `src/core/bike-model.js` rig | `crank`, `piston`, `conrod`, `cams[]`, valves optional | a 2T just leaves `cams`/valves empty. **Proposed additions:** `fan` (spins with the crank), `pedalCrank` (mopeds), `clutchShoes[]` (automatics), `reed[]`, and an option to parent `engine` under `swingarm` (Colibri 1989 and scooters carry the engine in the swinging arm) |
| `src/audio/physical/` | 1-cylinder 4T, valve ports, waveguide exhaust/intake, Wiebe burn | waveguide `Chain`, `orificeFlow`, listener and radiation are **reusable**. The cylinder cycle, ports and crankcase are **new** (§7). |
| `src/sim/params.js` | big-single fallback (mass 160, 5 gears, flywheel 0.046) | mopeds need their own entries: 2-5 gears, hand or foot shift, 2-speed automatic, CVT, pedals (§9) |

---

## 2. Stage 0 for Tomos: data preparation before any geometry

| # | Task | Output | Gate |
|---|---|---|---|
| T0.1 | **Normalise coordinates.** The family sheets use three conventions. `apn` uses x forward of the rear axle with *z above the rear axle* (add the axle height). `colibri_puch` and `automatic_modern` use x **rearward from the front axle** (x_proj = WB − x). `t14_t15`, `automatic_a3`, `bt50_ctx` and `misc_special` already use the project convention. Convert everything to (x fwd of rear axle, y above ground) in the parameter tables. Keep the original in `src.note`. | `params/tomos_*/chassis.json` | every hard point is in project coordinates, with its tag and tol |
| T0.2 | **Steering-geometry errata** (table below). Drawing-scaled head-tube points disagree with the printed angle and trail on every family. **Rule:** printed caster/trail (or a sibling frame's printed values) fixes the steering *axis*. Drawing points only fix the head-tube *height and length* along that axis. Re-measure by fitting the fork-leg centre-line over its full length (axle → top clamp) with `refs_fit.py`, not from two short head-tube points. | errata note + corrected params | G2/G3 computed from the model equal the chosen values |
| T0.3 | **Catalogue converter adapter** (`build_catalog.py`, Tomos mode). Part numbers occur as "217.575" and "217575": normalise. Finish suffixes LAK / GRU / KOM / M71 / S91 / S92 / S01 / C51 / Z51 (2010 legend with RAL) → colour codes. Painted/primed pairs (e.g. frame 223.074 primed / 223.078 painted; fork sliders 223.085/086) → AlternativeGroups. 1998 applicability codes A-E (226 600 / 226 660 / 226 730 / 226 740 / 226 700) → variants. Per-model quantity columns (CAT61 03/12/T03/T12) → variants. `044.xxx` rows are bought-in items (balls, tyres, bulbs, rim tape, decals), which is a hint for `stdSpec`, not a rule. OCR-only rows stay `verified:false` and are not bound to geometry until checked. | `src/data/catalog/tomos_*.catalog.json` | row counts = §1.1; no OCR row with an unresolved part number is bound |
| T0.4 | **Canonical keys for 2-strokes and mopeds** (extends `DATA-MODEL.md` §4.6): `engine.cycle` (2T/4T); `engine.port.{exhaust,transfer,boost,intake}.{open_deg,duration_deg,top_from_deck,width,count}`; `engine.intake.type` (piston-port / reed / rotary); `engine.crankcase.volume`, `engine.primary_cr`; `engine.deck_height`, `engine.squish`; `engine.cooling` (fan / ram-air / liquid); `cooling.fan.blades`; `brake.*.drum.{d,shoe_w}`; `transmission.type` (hand-3 / foot-4 / foot-5 / auto-1 / auto-2 / cvt); `transmission.shift_pattern`; `clutch.centrifugal.{engage_rpm,second_kmh}`; `drive.pedal.*`; `vehicle.vmax_variant` (25/40/45/48/50/60/…). | `params/keymap.tomos.json` | every family maps without new ad-hoc keys |
| T0.5 | **Bindings skeleton** per first target (APN 6 early and late) | `bindings/tomos_apn6.json` | 100 % of PC-APN6 items have a status |
| T0.6 | **Reference rigs** (calibrated images, §3.3) in Blender | `blender/tomos_*_refs` | axles align within 2 px |
| T0.7 | **Early-APN-6 BOM inference.** PC-APN6 is the late (12 V, 17 in.) bike. Early rows (6 V 17 W magneto parts, 18-inch rims and tyres, 6 V lamps) come from TN-APN6 and the APN 4 catalogues. Tag them `inferred` with the source row. | `catalog` variant `apn6_early` | every early-only row cites its source |

### 2.1 Steering-geometry consistency (computed by this task from the family sheets)

Implied trail = (axis ground intercept) − WB, with the axis through the drawn point at the stated caster. The contact patch is taken as directly under the front axle.

| Family / reference | Caster used | Drawn points (project coords, mm) | Implied trail | Printed trail | Verdict |
|---|---|---|---|---|---|
| APN 6, PC98 cover line art (6S) | 27° est. ±3 | head top (915, 810) | 148 | none | too large for a moped; re-measure |
| APN 6, **TN Sl. 2** (this task, by eye) | 27° | top clamp ≈ (900, 790) | 123 | none | still large; fit properly (T0.2) |
| Colibri, MS 50 drawing | 27° (OM1965 63°) | top (940, 734), bottom (988, 622) | 154 / 145 | **85** (OM1965) | points sit 60-70 mm ahead of the axis that 85 mm implies. The two-point angle is 23.2° |
| t14_t15 platform A, OMC15 | 27° (C15 63°) | top **(1185, 853)**, bottom (956, 656) | 435 / 105 | 85 | **head top is wrong** (two-point angle −49°). For trail 85 the axis passes x ≈ 835 at y 853 |
| A3, US-BULLET fig. 4 | 25° est. | top (814, 784), bottom (866, 616) | 100 / 73 | none | the two-point angle is 17.2°, not 25° |
| P17 (Revival OM fig. 4) | 24° est. | top (931, 892), bottom (984, 737) | 133 / 117 | none | the two-point angle is 18.9° |
| BT 50, Commons photo | 31° est. | top-yoke (910, 810) | 172 | none | the point is behind the fairing; it is not on the axis |

**Takeaway.** The only printed Tomos steering data are Colibri 63° / 85 mm (OM1965 p.11), Colibri 14 VN 65° and Colibri 15 63° with trail 85 (OM14VN, OMC15). Use them as the **family default for every pressed-steel moped frame** (Colibri, APN, 14/15 platform A), tagged `derived (sibling frame)` with tol ±3° / ±25 mm. Ask an owner to measure (§10).

---

## 3. Shared generators

### 3.1 Reuse matrix
Legend: **R** = reuse as is · **M** = new parameters or a new mode · **N** = new generator · — = not used.

| Generator | APN | A3/A35 | Colibri / VS 50 | 14/15, 4L, E90 | BT/ATX/CTX/Cross | A52/A55 late | Puch SG/SV, Galeb | Racers D-series | Scooters (Nitro, Twister, TSR) |
|---|---|---|---|---|---|---|---|---|---|
| `wheel.py` + `lacing.py` (spoked) | R (18/17 in., 36 spokes) | R (16 in.) | R (19 in. rim, 23 × 2.25 tyre) | R (18/17/16) | R (19/18/17, 21 Senior) | R (16/17) | R (16, Galeb 12) | R (19/18) | — |
| **`hub_drum`** (full-width or conical drum hub, brake plate, shoes, cam + lever, torque arm, speedo drive) | **N**: Ø105 × 25 both ends | M Ø90 × 18 | M Ø105 × 25 (VS 50 Ø90 × 20) | M 105 / 140 / 125 | M 125 / 110 / 90 rear | M Ø105 | M (SR 160) | M 105-140 | M 110/130 rear |
| `cast_wheel` (friends plan) | — (Hip Hop?) | M (A3ML / IT AL 6-spoke) | — | — | M (BT 50 6-spoke) | M (5-spoke 16 in., 12 in.) | — | — | M |
| `brake.disc` + caliper | — (Hip Hop D230) | — | — | — | R (220 front) | R (190 / 230) | — | M (DMS/DM GP 180-200) | R (180 / 226) |
| `fork.py` telescopic | M (small, 40 cm³ oil) | M | M | M (15: 90 mm travel) | M (28 / 30 mm) | M | M | M | M |
| `triple_clamp.py` | M (pressed crown + lamp brackets) | M | M | M | R | M | M | M | M |
| **`shock_twin`** (shrouded or open spring, no reservoir) | **N** | R | R (2 units) | R | R (BT); `shock.py` mono (NTX/CTX) | R (P16, P17); mono (P12) | R | R | R / mono |
| `swingarm.py` box | M (**pressed-steel mode**) | M | M + full chain case | M | R / M | R | M | M | engine-swingarm unit |
| **`frame_pressed`** (spine/monocoque from two stamped half-shells: loft of sections along a spine centre-line, seam flange, embossed ribs, internal tank or air-filter cavity) | **N** | M (tank inside) | M | M (platform A) | — | — | M (SG/SV shell frame) | M (D3-D6 "serial metal plate") | — |
| `frame_tubes.py` / `frame_fittings.py` | — (fittings R) | — | — | R (B, C, E90) | R | R | R (Galeb) | R (D7, DMS) | M |
| **`pedal_crank`** (bottom bracket, cranks, pedals, pedal chain, freewheel) | M (A-ON, APN 4; NL APN-6 difference) | **N** (A3/A35 pedal start) | M (VS 50, 01-04) | — | — | M (Flexer, Standard, Classic P) | — | — | — |
| **`engine2t_*`** (§3.2) | **N** (4-sp foot, fan) | M (2-sp auto, reed A35) | M (2/3-sp twist grip, fan) | M (4/5-sp; ram-air 15; 48 × 48 E90) | M (5-sp; 46 × 48 CTX) | M (A52 reed / A56 piston port) | **N** split-single (SG/SV) | M (rotary valve, water-cooled D-series) | M + CVT |
| **`fan_cowl`** (radial fan on the magneto rotor, cowl around the cylinder) | **N** | M | M | M (14 fan; 15 ram-air scoop) | — | — | — | — | M (forced air) |
| `exhaust_route` + `exhaust_parts` stock pipe + silencer | R (long tapered silencer 217.748 + baffle 213.280) | R | R (cigar 203.138 aside / under-slung) | R | R (low A / high B) | R | R | — | R |
| **`expansion_chamber`** (header, 1-3 diffuser cones, belly, baffle cone, stinger, silencer; also exports the synth network, check X2) | **N** (tuning slot) | R (tuning) | — | R (tuning) | R (Cross) | R (tuning) | — | R | — |
| `intake_parts` **slide-carb mode** + intake silencer box | **M** (Bing 1/12/346, Dell'Orto SHA 14-12) | M (SHA 14-12, Encarwi A85) | M (Bing) | M (Bing 1/13/11, 1/18/23) | M (Bing 21, Dell'Orto VHB 26) | M (PHVA 14, SHA 14-12/14-9) | M | M | M |
| **`cvt_variator`** (pulley halves, rollers, belt, clutch bell) | — | — | — | — | — | — | — | — | **N** |
| Blender bodywork (SubD + creases, BW1-BW3) | tank 4 l, seat, side shroud, mudguards, carrier | tank-in-frame panels, leg shields | saddle tank 5.5 / 8.5 l, leg shield, chain case | tanks 10-13 l, leg shields | fairing (BT), masks, Cross one-piece tank/seat | plastics (P12/P17) | SG/SV shells, Galeb scooter body | fibreglass monocoques | full scooter body |
| Decal atlas (vector re-drawn) | "APN 6" 217.579, TOMOS script | TOMOS, Automatic | Colibri tank 044.690-693 | 14/15/Sprint | "SINGLE SHOCK" (CTX) | per model | Tomos-Puch | racing numbers | per model |

### 3.2 The 2-stroke engine generator set (new, D4)

One pure-python module, `cad/lib/engine2t_layout.py` (no build123d, the same idea as `engine_internals_layout.py`). It is used by the CAD build, `engine_kinematics_check.py` and the synth compiler.
- **Crank-slider:** x(θ) = r(1 − cos θ) + L − √(L² − r² sin² θ), with r = stroke/2 and L = rod c-c.
- **Port map** (rectangles with corner radii):
  - exhaust: top edge from deck, width, optional bridge;
  - transfers: count, width, top edge, up-angle;
  - boost port: optional;
  - intake: piston-port bottom edge, or a reed block (petal size, stop height), or a rotary disc (D-series).
  - It outputs open/close angles, durations, the port area vs crank angle (time-area), the trapped and geometric compression ratio, and the crankcase volume vs θ (primary compression ratio).
- **Inverse mode:** given factory durations (A35: EX 135°, TR 94°, IN 180° for the 50 km/h version; 130° / 88° / 141° for the 40 km/h version; WM-A35 pp.38-39) and the printed port heights (EX 10.0, TR 7, blow-down step 5.5, cylinder height 67.0), it solves the rod length that reproduces both. The A3 sheet estimates rod ≈ 85 mm this way. Mark the result `derived`.

| Generator | Builds | Reuses | Key inputs |
|---|---|---|---|
| `engine2t_cylinder` | barrel with port windows and ducts cut from the port map; fin pack (square APN/4L cast-iron, round alloy A55 Nikasil, ram-air 15); exhaust flange (stud spacing, Ø); intake stub or reed seat; 4 studs | fin primitives from `engine_cylinder.py` | bore, deck height, port map, fin count/pitch/thickness (fiche + photo), flange |
| `engine2t_head` | finned head, plug boss (M14), squish band, combustion bowl; volume is solved to hit the CR | `engine_cylinder.py` head fins | CR (APN 6 6.5:1 vs 6S 9:1 vs A6G 10:1: geometric or trapped convention, flagged), squish est. |
| `engine2t_case` | vertically split crankcase: clutch half, magneto half, gearbox, kickstart and shift shafts, sprocket cover, magneto cover, clutch cover; automatics add two clutch drums and the pedal shaft | `engine_case.py` (polygon outlines + lateral extents) | fiche g01 outline (photo/fiche-scaled, est.), crank and countershaft centres |
| `engine2t_crank` | full-circle flywheels, pressed pin, needle big end, rod (small-end bush 10 × 14 × 13, pin Ø10), piston Ø38 × 55 with 2 rings, main bearings 17 × 40 × 12 (APN) or 6203-C3 (A35) | crank-train parts from `engine_internals_build.py` | rod c-c (**EST everywhere**: flag), piston height, pin offset |
| `engine2t_transmission` | wet multi-plate clutch (APN 6: outer 200.114 ×2, inner 208.014 ×2 + 208.015 ×2, 4 springs 207.409); gearbox with N pairs; drum shift (foot) or twist-grip cable selector (Colibri); kickstart; centrifugal shoe clutches ×2 plus sprocket pairs (A3: 66/17, 53/24, 72/11, chain 26/22) | gears/springs from `engine_shapes.py` | gear counts from fiche (count teeth where printed), overall ratios from OM |
| `engine2t_magneto_fan` | flywheel magneto rotor (6 V 17 W points; 12 V 50 W electronic; CDI), stator, breaker, condenser, external HT coil, **radial fan + cowl** | — | rotor Ø (fiche-scaled), blade count (photo/fiche) |
| `engine2t_split_single` (later, Puch SG/SV) | two bores 2 × 45 × 78 (SG) / 2 × 42 × 62 (SV), shared combustion chamber, forked rod | above | Puch factory documents (not yet fetched) |

**Kinematics checks (new):**
- **E2T-1** port-map durations = documented values ±1° (A35); otherwise report only.
- **E2T-2** swept volume π/4 · B² · S = 48.77 cm³ for 38 × 43 ±0.05.
- **E2T-3** the head volume reproduces the printed CR in the chosen convention ±0.1.
- **E2T-4** piston crown at TDC/BDC, ring land, and the ports covered/uncovered at the right angles (`pose()` table).
- **E2T-5** no fin, cowl or exhaust interference with the frame (FR3).

### 3.3 Calibrated side references (for G7 and the reference rigs)

| Family | Reference | Scale / check | Use |
|---|---|---|---|
| APN 6 early | **TN-APN6 Sl. 2** (`apn/pages/tn_apn6_p006.jpg`, near side view, right side) | This task, by eye on a grid: axles ≈ 573 px apart → **≈2.06 mm/px** from WB 1180. The front tyre then scales to ≈571-576 mm against the OM4 dynamic OD 570; axle height ≈282 against 285; seat top ≈805; grip ≈1010. **Confirm with `refs_fit.py`.** | **Primary G7 reference** (better than the PC98 cover) |
| APN 6S / Alpino | PC98 cover line art (2.87 mm/px, ±5-7 %; front wheel ~6 % large) | piecewise fit per region | G7 report-only for the 6S |
| APN colour | 1986 leaflet colour photo (3/4 right-front, perspective) | none | colours and finishes, V2 |
| Colibri | MS 50 / VS 50 drawing, **1.718 mm/px** (WB −0.8 %, seat 828 vs 830); 1961 catalogue p.13 mild 3/4 (≈2.01 mm/px ±5 %); VS 50 photo (1.46 mm/px) | good | G7 ≤ 12 mm |
| 14/15 platform A | OMC15 drawing, **1.64 mm/px ±2 %** (1850 length, 930 height arrows) | good | G7 ≤ 15 mm |
| 14/15 platform C | TN14M/15 SLC Sl. 3, 2.33 mm/px (tyre ~6 % large) | piecewise | ≤ 25 mm |
| A3 | US-BULLET-OM fig. 4 (left side), 3.50 mm/px; length check 1657 vs 1640 | fair | ≤ 20 mm |
| BT 50 | Commons CC0 photo (Shabicht), 1.323 mm/px, ~6 % perspective | weak | ≤ 40 mm |
| P17 Streetmate / Revival TS | Revival OM fig. 4, x 3.57 / y 3.43 mm/px | fair (A35 Revival, frame family assumed) | ≤ 20 mm |
| D6 racer | Commons D6S 50 GP, ≈1.51-1.57 mm/px, oblique | sanity only | visual |
| Puch SV 175 | Puch 1956 programme p.5, 1.79 mm/px from WB 1265 | fair | ≤ 25 mm |

---

## 4. Per family: documented vs estimated, hard points, specials

Hard points are in project coordinates (m). Sources are in each family's `MODELING-SHEET.md` and JSON files.

### 4.1 `apn`: APN 6 (target), then APN 4 / A-ON / 6S / Alpino / Alpino 45 / Hip Hop / Tricikel

| Domain | Documented (oem) | Estimated | Missing |
|---|---|---|---|
| Vehicle | WB **1180** (6) / **1175** (6S); L 1820; dry 55 kg; payload 150; A-ON/APN 4 L × W × H 1810 × 625 × 990 (TMS); tank 4 / 5.8 / 4.8 / 5.5 l (conflict kept) | width and height of the APN 6 | homologation (YU, NL) |
| Wheels / brakes | early 2½-18 F+R, dynamic OD **570** (OM4); late 2½-17 / 2¾-17 (044.967/969); 36 spokes 219.462 (Ø2.75 × 178 on the APN 4); drums **Ø105 × 25** F+R, Al hub with steel liner; bearings 6201 (F), 6203-2Z (R) | 17-in. OD ≈560 ±15 | hub widths, rim widths |
| Suspension | travel 60 / 60 (6), 70 / 56 (6S); fork oil 40 cm³ SAE 30 per leg; dampers 219.190 ×2, 48 cm³ each; A6G shock L = 298 | — | fork tube Ø, damper eye-to-eye (APN 6) |
| Steering | — | caster ≈27° ±3 (E-line) → use the Colibri/15 sibling **63° / 85 mm** (§2.1) | real head angle, trail, offset |
| Frame | new frame vs APN 4 (TMS); primed 223.074 / painted 223.078; side shroud 217.581; carrier 217.655 | pivot ≈ (0.360, 0.310) ±0.04; head top ≈ (0.915, 0.810) ±0.04 (TN Sl. 2 eyeball ≈ (0.90, 0.79)); seat ≈0.85 ±0.06 (Sl. 2 ≈0.805); grip ≈1.06 ±0.07 (Sl. 2 ≈1.01) | section shapes (fit to the fiche g09 drawing and photos) |
| Engine | 38 × 43, 49 cm³; CR 6.5 (6) / 9 (6S) / 10 (A6G web); **1.85 kW @5000, 4.02 Nm @3500** (TN p.2); Bing 1/12/346 (MJ 60, needle jet 2.17 A) → Dell'Orto SHA 14-12P (MJ 51/49); timing **1.5 mm BTDC**, points 0.35-0.45; plug Bosna F70; gearbox oil 400 cm³; 4-speed, 1 down / 2-3-4 up; wet multi-plate clutch on the right crank end; loop (Schnürle) scavenging (OM4) | crank ≈ (0.575, 0.320) ±0.04; cylinder tilt (fit to Sl. 2) | **port timing, rod length, internal gear teeth**, fan blade count |
| Drive | APN 4 12/34; APN 6 Z13 207.130 / Z32 207.797, chain **94 rollers** ½ × 3/16 (1193.8 mm), chain on the **left**; options rear 34/32/30; A6G 12/33; Hip Hop 12/37; APN 4 overall ratios 1:50 / 26 / 18.5 / 14.3 = 2.15 / 4.10 / 5.86 / 7.50 km/h per 1000 rpm (OM4) | APN 6 overall ratios = APN 4 gearbox × (32/13) / (34/12), tagged `derived` until the gear teeth are counted | — |
| Exhaust | 217.748 complete: shell 209.712, pipe 217.749, baffle 213.280, end piece 211.697; same part on the APN 6 and all 1998 models; **right side**, low, parallel to the swingarm (TN Sl. 2, 1986 photo) | pipe Ø, silencer length (scale from Sl. 2) | internals |
| Colours | 1986 leaflet: **orange-red** frame, swingarm, fork legs and lamp brackets; **black** tank (grey TOMOS script), seat, front mudguard, side shroud with "APN 6" decal; silver engine; black silencer with bright end; chrome bars, carrier, rims; red rectangular tail lamp | hex (photo est.) | **no paint code before 2010** (2010: M71 = RAL 9006, S91 = RAL 9017, S01 = RAL 9003) |

**Sides.** Chain on the LEFT (fiche); exhaust on the RIGHT (Sl. 2, photo). The shift lever is LEFT on the APN 4 (OM4 p.9); the APN 6 shift and kick levers are **unverified** (Sl. 2 labels both in a right-side view), so check on a real bike before G6.

**Build list.** PC-APN6 groups g01-g17 (`apn/MODELING-SHEET.md` §2): crankcase/fan → cylinder/crank/clutch → gearbox/shift/kick → magneto → carb → exhaust → frame/mudguards/shroud/carrier → tank/seat → swingarm/shocks/stand → fork → bars/controls → wheels → electrics → tools.

**Variant sub-trees** (same rig sockets, `DATA-MODEL.md` §4.10):
- `apn6_early`: 18 in., 6 V, round Ø105 lamp, big rectangular tail lamp.
- `apn6_late`: 17 in., 12 V 25/25 W, regulator 221.582.
- `apn6s_A/B`: frame 223.074 / 226.664, square headlamp 226.488, Bing or SHA, tail 222.068, mirror.
- `alpino_C/D`: own frame 226.793 / 226.778, painted tank + rear tank cover, speedometer 226.748, C also with indicators and pilot lamp, rear mudguard "D12", ALPINO decals.
- `apn6s_ptt_E`: front mudguard 226.690, speedometer 226.712.
- `alpino_45` (A6G): A56 cylinder, PHVA 14, CDI 12 V 80 W, black S91 shields, silver wheels.
- `hip_hop` (A8): 16 in., front disc D230, carriers: **separate build**, frame 241.179.
- `apn_4` (H/K/KS/M/MS, A-ON): **different frame** ("last to resemble the Puch MS 50"), 5.5 l two-half tank, pedals on A-ON/APN 4: **separate build**, reusing the engine and wheels.
- `tricikel_1976`: three-wheeler, **out of scope** for the two-wheeler garage.
- `apn_7`: no document; photo-only. Do not build.

### 4.2 `t14_t15`: Colibri 14/15, 4L, Sprint, 15 SLC, 90 Electronic
- **Same engine core as the APN** (38 × 43), so the APN's `engine2t_*` parts carry over: 14 = fan-cooled, CR 9, Bing 1/13/11, 4-speed; 15 = ram-air, finned, CR 11, Bing 1/18/23, 5-speed, 6 KM @8200; 4L = CR 7, Bosch magneto.
- **90 Electronic:** 48 × 48 × 90 cm³ with Ducati CDI, 6.6 kW (9 KM) @7500, CR 9.5. Its top speed is printed three ways (104 text / 100 table / 105 archive), so the conflict is kept.
- **Three chassis** (`t14_t15/MODELING-SHEET.md` §0):
  - **A** pressed-steel 18 in. (`frame_pressed`, same family as the APN; WB 1185 PTT / drawing 1186; caster 25-27° and **trail 85 printed**);
  - **B** tubular 16 in. (14 TLC, Sprint; WB not published);
  - **C** tubular 17 in. (14 TL 1980, 15 SLC, E90; WB 1160).
- **Brakes:** 14 Ø105 × 25; 15 Ø140 / Ø125.
- **Fork travel:** 14 65, 15 90, E90 105.
- **Errata:** platform A head top (T0.2). **Gaps:** port timing, seat height, Sprint WB, platform B/C hard points.
- **Build order:** 14 TLS (A, best documented: OM14TLS + PC14TLS) → 15 SL (A + ram-air engine) → 15 SLC / E90 (C) → 4L (NL; community data: WIKI4L ratios 59.91 / 31.34 / 21.99 / 17.14) → Sprint (B, image-only catalogue).

### 4.3 `automatic_a3`: A3 / A35 / Colibri 1989 / Targa / Sprint
- **Documented:**
  - WB **1080**;
  - 2¼-16 tyres, OD ≈520;
  - drums Ø90 × 18;
  - **port durations A35** (see §3.2);
  - port map heights;
  - ratios 66/17, 53/24, 72/11, chain 26/22 → totals 21.50 / 13.63 (WM-A35 p.5);
  - bearings 6203-C3 ×2 + 608, 6006, 6201;
  - CR 8.5 (A3) / 9.1 (A35);
  - A35 1.45 kW @5200, 3.5 Nm @3500;
  - 2nd gear engages at about 15-25 km/h depending on version (TMS; sound facts give 18-20);
  - travel 60 / 70 front, 40 rear;
  - L × W × H 1640 × 620 × 1020-1050.
- **Estimated:** head points and caster (inconsistent, §2.1), pivot (0.429, 0.259) ±0.04, cylinder head centre (0.674, 0.354) ±0.03 (near-horizontal cylinder), seat, carrier, lamps (all ±30-40).
- **Missing:** catalogues for Automatic T/TT, N/NT, C, 1 and S1; paint codes; Colibri 1989 chassis dimensions.
- **Specials:**
  - the frame **contains the 4 l tank** (`frame_pressed` with an internal cavity);
  - pedal start (`pedal_crank`);
  - two centrifugal clutches (rig `clutchShoes[]`);
  - US SP/GM/SL restriction variants (Ø26 vs Ø22 pipe, Z22 vs Z24, different pistons).
- **Colibri 1989** is a different concept: a rectangular-tube frame with the **engine carried in the swinging arm** on a monoshock. It needs the `engine` rig parented under `swingarm`.
- **Build order:** A3MS/ML 1985 (verified frame, fork, wheels, exhaust, carrier, decals) → A35 (engine + exhaust 227.571 swap) → Targa/Sprint (2001 plastics and suffix colours) → Colibri 1989 (own chassis).

### 4.4 `colibri_puch`: Colibri VS 50 → T12, Dutch line, Puch SG/SV, Galeb, Norton
- **Documented (Colibri, OM1965):**
  - WB **1160**;
  - L × W × H 1810 × 725 × 1003;
  - ground clearance 145 / 130;
  - **caster 27° (63°), trail 85**;
  - travel 60 / 40;
  - 23 × 2.25 tyres, dynamic OD **584**;
  - 36 spokes Ø2.5 × 190 (conflict 198/189 kept);
  - drums Ø105 × 25 with 2 × 6002 per wheel;
  - **seat 830** (lowest);
  - chain ½ × 3/16, 94 rollers (92 on the 12), rear z 34 / 31 (/35);
  - tanks 5.5 l saddle or 8.5 l horizontal;
  - swingarm through-bolt 195 or 228 mm.
- **Estimated:** all frame points from the MS 50 drawing (§3.3); rim BSD ≈482.6 ±10 (19-in. rim ribbon).
- **Missing:** port timing (probably in the 1959 repair manuals, public viewer, not read), frame sections, paint codes.
- **Specials:**
  - 2/3-speed **twist-grip shift**, a new control mode for the ride;
  - fully enclosed chain case;
  - knock-out axles;
  - sprung saddles (Assmann / Bategue);
  - silencer under-slung or aside.
- **Build order:** T12 (1962-71; both catalogues, CAT72 fiche) → 03 / T03 / 12 / T13 (quantity columns) → VS 50.
- **Later:**
  - Puch SG 250 / SV 175 (split-single, shell frame; SV WB 1265; the SG/SV parts catalogues are public but not fetched);
  - Galeb RL 125 / SR 150 scooters (no geometry yet);
  - **Norton TN 750: not a Tomos design.** Model it only from Norton sources, with the N-cylinder synth from the friends plan.

### 4.5 `bt50_ctx`: BT 50, AT 50, ATX 50, NTX 50, CTX 80, Cross 50
- **Documented:**
  - shared 5-speed engine: primary 15:61, ratios 3.800 / 2.266 / 1.590 / 1.240 / 1.074, wet 3-plate clutch (WM p.8);
  - BT 50: WB **1225**, L × W × H 1815 × 670 × 1125, cast 6-spoke wheels 1.35/1.60 × 17, front disc 220, rear drum 125, 28 mm fork, 14/33, 101 links, 9.5 l tank, fairing + screen, twin clocks;
  - CTX 80: 46 × 48, Bing 21/20/128, 220 disc, 30 mm fork, 13/49, 118 links, single shock 295.515, 19 l tank;
  - Cross 50 Junior 5.51 kW @7500, CR 10;
  - Senior 7.8 kW @9800, VHB 26.
- **Estimated:** BT 50 photo hard points ±40.
- **Conflicts:** ATX WB 1235 (OM) vs 1320 (WM); ATX travel 140 / 95 (OM) vs 100 / 60 (WM); NTX WB 1225 is suspicious with 18-in. wheels.
- **Missing:** frame drawings for all members, NTX and Cross catalogues, CTX 80 WB, port timing.
- **Fit to the app:** these are **the enduros**, so they sit best next to the big-single enduros. Use the ATX and CTX bodywork (masks, high pipe B-type).
- **Build order:** BT 50 S (best catalogue + photo) → ATX 50 C → CTX 80 → Cross 50 (leaflet-only, Commons photos).

### 4.6 `automatic_modern`: A52 / A55 (1998-2018), four platforms
| Platform | Members | WB | Documented | Estimated |
|---|---|---|---|---|
| P16-1080 (A34, frame = tank) | Standard, Luxe, Quadro, Classic XL, Roadie, Taxxity, Sprint Sport, ST/LX | 1080 | L 1640, seat 780, drums 105/105, 2.25-16 (catalogue) | all hard points ±50 (transferred from P17) |
| P16-1115 (A24 Flexer) | Flexer, Sport'R | 1115 | L 1695, seat 800, 2.50-16 | ±50 |
| P12 | Youngst'R, Funtastic, Racing, Arrow, Pack'R | 1160 | 120/70-12, disc 190, central shock, seat 790-810 | ±50 |
| **P17** | Streetmate, Revival TS | 1195 | disc 230, rims 1.50A × 17 / 1.85 × 16, travel 71/41, seat 790/800 | head, pivot (0.520, 0.326), crank (0.652, 0.343) ±0.03-0.04 from the Revival OM fig. 4 |

- **Engine top ends:**
  - A52: cast cylinder, reed valve, SHA 14-12;
  - A56 = "A55": Nikasil, **piston-port**, PHVA 14, exhaust port rotated about 25° versus the A35 (owner-measured).
- **Owner-measured (community):** flanges 20 / 17 mm and intake rubbers 14 / 9 mm for 45 / 25 km/h. These are exactly the **restriction parts** the configurator and synth need.
- **Unexplained:** the A52 45 km/h versions run about 0.77 × the rear sprocket of the A55 45 km/h versions on the same wheels.
- **Build order:** Streetmate 45 (P17, drawing) → Revival TS → Flexer → Standard/Classic XL → P12 group.

### 4.7 `misc_special`
- **Racers D3-D9, DMS, DM GP: sound first.** The three Commons recordings are the only identified Tomos engines with a free licence.
  - TMS Table 6 gives bore × stroke per racer: 38.5 × 43, 42 × 36, 40 × 39.6/39.7.
  - It also gives tyres, brakes and frames (Colibri pressed, tube, fibreglass monocoque).
  - D5S: 6.2 kW @12,000.
  - 3D later, from museum photos: Vransko and TMS; only one oblique scalable photo exists today.
- **Scooters:**
  - Nitro (WB 1300) and Twister (WB 1355) have full catalogues: 477 / 424 / 398 rows;
  - CVT; engine as a swingarm unit;
  - steering geometry missing; engine supplier undocumented;
  - priority: **low**.
- **E-lite:** electric. It needs an electric-drive sound (motor whine + gear), not the 2T core.
- **MC kids:**
  - 38 × 43 (MC36 36.5 × 34);
  - A35 bottom end inferred;
  - WB 950-1110.
- **SE/SM 125:** Yamaha YBR-based 4T, so the 4T synth applies; no WB is published.
- **Prototypes:** book photos only. Not modelled.

---

## 5. Order and effort

### 5.1 Prerequisites
- **DR650SE M3 bodywork + variants** (BW1-BW3, V1-V4): every moped is tank, seat and plastics led.
- **The catalogue converter** with the Tomos adapter (T0.3).
- **Pipeline owner capacity.** The DR650SE and the friends' bikes compete for the same generator authors. The Tomos track adds mostly new generators (pressed frame, drums, 2T engine), so it parallelises well with them.

### 5.2 Work packages (agent-days, sequential; parallel agents shorten this)

| # | Package | Content | Effort | Gate |
|---|---|---|---|---|
| T0 | Stage 0 (Tomos) | T0.1-T0.7, APN 6 bindings, reference rigs, keymap extension | 3-4 | §2 gates; §2.1 errata closed or waived |
| TG1 | Moped chassis generators | `hub_drum`, `shock_twin`, pressed-steel swingarm mode, `frame_pressed` (loft + seam + ribs), small fork/crown mode, moped tyre treads, `pedal_crank` | 6-8 | each passes its checks on APN 6 + one sibling (Colibri T12 or 14 TLS) |
| TG2 | 2-stroke engine generators | `engine2t_layout` (port map, inverse solve), cylinder, head, case, crank, transmission (foot 4-5, hand 2-3, auto-2), magneto + fan cowl, slide carb, stock silencer, expansion chamber + network export | 7-10 | E2T-1..5 on the A35 (documented ports) and the APN 6 (estimated) |
| **TM1** | **APN 6 "look"** | rolling chassis + engine exterior + exhaust + tank/seat/shroud/mudguards/carrier/lamps + 1986 colours + decals + early/late sub-trees | 9-12 | all §6 checks marked "look" |
| TM2 | APN 6 engine | internals, `pose()`, x-ray port view (ports open and close with the piston; scavenging arrows) | 4-6 | E2T-1..5, E4, E7 |
| TS1 | **2-stroke synth core** | §7: model, A35 validation, APN 6 voicing, stock and expansion-chamber exhaust | 10-14 | AC2T-1..8 |
| TR1 | Moped ride | §9: moped params, 4-speed foot / 2-speed auto / twist-grip, top-speed variants, pedals, drums, light-bike dynamics | 4-6 | R1-R6 |
| TC1 | APN configurator | variants (early / late / 6S A,B / Alpino C,D / PTT E), colours, decals, OEM options, tuning slots | 3-4 | V1-V4, T1-T3 |
| TM3 | APN siblings | APN 4 family (own frame, pedals), 6S / Alpino / PTT, Alpino 45 (A6G), Hip Hop (16 in., disc) | 8-12 | §6 per member |
| TM4 | `t14_t15` | platform A (reuses APN frame and engine generators) → 15 ram-air → platform C + E90 (48 × 48) → 4L → Sprint | 12-18 | G7 ≤ 15 mm (A) |
| TM5 | `automatic_a3` | A3MS/ML, A35, Targa/Sprint; automatic drivetrain; Colibri 1989 (engine in the swinging arm) | 12-16 | E2T-1 exact on the A35 |
| TM6 | `colibri_puch` | T12 + siblings + VS 50 (twist-grip 2/3-speed); then SG/SV split-single and Galeb | 10-14 (+15-20 Puch) | G7 ≤ 12 mm |
| TM7 | `bt50_ctx` | BT 50 S, ATX 50 C, CTX 80, Cross 50 | 10-14 | — |
| TM8 | `automatic_modern` | P17 → P16 → P12, A52/A55 top ends, 25/45 restriction kits | 12-18 | — |
| TM9 | `misc_special` | racer sound presets (2-3); racers in 3D after museum photos (8-12 each); scooters + `cvt_variator` (10-15); E-lite (5-8); MC (6-9) | as listed | — |
| **APN 6 seen and heard (T0, TG1, TG2, TM1, TM2, TS1, TR1)** | | | **≈ 43-60** | |
| **All families** | | | **≈ 155-230** | |

**Parallel tracks:**
- **A (3D):** T0 → TG1 → TG2 → TM1 → TM2 → TM3 → TM4 → TM5 → TM6 → TM7 → TM8.
- **B (sound):** TS1 runs now: A35 first, then the APN 6, then racer presets from the Commons recordings.
- **C (ride/configurator):** TR1 and TC1 after T0.

The APN 6 can be **heard** (TS1 + `BIKE_ENGINES`-style entry + TR1 params) before TM1 is finished.

### 5.3 Assembly order within the APN 6 (the dimension chain, look first)

| Step | Assembly (PC-APN6 group) | Tool | Done when |
|---|---|---|---|
| 1 | Hard-point skeleton: axles, steering axis (sibling 63°/85, T0.2), pivot, crank, countershaft, shock eyes | Blender script | G1-G4 |
| 2 | Front wheel + drum hub (g14) | CAD (`wheel`, `hub_drum`) + Blender tyre | W1-W5, DB1-DB2 |
| 3 | Rear wheel + drum + cush drive 209.747 + Z32 sprocket (g15) | CAD | W, DB, D1 |
| 4 | Fork, crown, lamp brackets, bar and controls (g12, g13) | CAD | F1-F4 |
| 5 | Swingarm (pressed) + twin dampers 219.190 + stand (g11) | CAD | S1-S3 |
| 6 | Pressed-steel frame, footrests, brake pedal (g09) | `frame_pressed` + Blender fit to Sl. 2 | G5, G7, FR1-FR3 |
| 7 | Engine exterior: case halves, fan cowl, cylinder fins, head, covers, carb, intake silencer (g01, g02, g07) | CAD | E1-E3, E2T-5 |
| 8 | Exhaust 217.748 (g08) | CAD + Blender | X1, X2 |
| 9 | Tank 217.575, seat 217.492, side shroud 217.581, mudguards, carrier, lamps, horn (g09, g10, g16) | Blender SubD | BW1-BW3 |
| 10 | **Colours + decals (1986 scheme) → milestone "APN 6 look"** | Blender variants | V1-V4, LOOK1 |
| 11 | Engine internals: crank, rod, piston, clutch, gearbox, kick, shift, magneto (g02-g06) | CAD | E2T-1..4, E4, E7 |
| 12 | Chain (runtime), cables (runtime tubes), fasteners (instanced) | runtime / Blender | D2, H1 |
| 13 | Variant sub-trees (late, 6S, Alpino, PTT) | CAD + Blender | V3 |

---

## 6. Acceptance checks (extending `../MODELING-PLAN.md` §6; same tolerance classes)

### 6.1 Global and assembly checks with Tomos numbers

| Id | Check | APN 6 (early) | Colibri T12 | 14 TLS / 15 SL (A) | A3MS / A35 | BT 50 S | Streetmate 45 (P17) |
|---|---|---|---|---|---|---|---|
| G1 | Wheelbase | 1180 ±1 (6S 1175) | 1160 ±1 | report: 1185 is the PTT 77 (17 in.) value, OMC15 drawing 1186 ±25 | 1080 ±1 | 1225 ±1 | 1195 ±1 |
| G2 | Caster | 27° ±3 (sibling, report) | **27.0° ±0.1** | 25° (printed for the 14 VN) / 27° (Colibri 15) ±0.1 | 25° ±5 (report) | 31° ±3 (report) | 24° ±3 (report) |
| G3 | Trail | 85 ±25 (sibling, report) | **85 ±1** | **85 ±1** | report | report | report |
| G4 | Axle height = OD/2 | 285 (OD 570) | 292 (OD 584) | 285 | 259 | 276 / 282 | 286 / 286 |
| G5 | L / W / H; seat | 1820 ±1 %; seat report (est. 805-850) | 1810 / 725 / 1003; **seat 830 ±10**; GC 130 ±5 | 1850 / 610-660 / 930-960 | 1640 / 620 / 1020-1050 | 1815 / 670 / 1125 | 1800; **seat 790 ±10** |
| G6 | Sides | chain L, exhaust R; shift/kick to confirm | chain L (case), silencer per model | per OM | per US-BULLET fig. 4 (left view) | exhaust A-type R | — |
| G7 | Side overlay | **≤ 10 mm on TN Sl. 2** if `refs_fit` confirms ≤ 1 % scale, else ≤ 20 | ≤ 12 on the MS 50 drawing | ≤ 15 on OMC15 | ≤ 20 on fig. 4 | ≤ 40 on the photo | ≤ 20 on Revival fig. 4 |
| W1 | Rim BSD | 457.2 (18 in.) / 431.8 (17 in.) ±0.2 | 482.6 ±10 (est.) | 457.2 | 406.4 | 431.8 | 431.8 / 406.4 |
| W3 | Tyre OD | 570 ±1 % (OM4 dynamic) | 584 ±1 % | 570 | 520 ±10 | 552 / 564 (DER ±12) | DER |
| W5 | Spokes | 36 + 36 (219.462) | 36 + 36 | 36 + 36 | 36 + 36 (spoked) | cast 6 | 36 + 36 |
| **DB1 (new)** | Drum Ø × shoe width | 105 × 25 F+R ±0.5 | 105 × 25 | 105 × 25 (14) / 140, 125 (15) | 90 × 18 | rear 125 | rear 105 |
| **DB2 (new)** | Brake cam/lever swing clears the fork/swingarm through full travel | yes | yes | yes | yes | yes | yes |
| B1 | Disc OD | — | — | — | — | 220 | 230 |
| D1 | Sprockets | 13 / 32 (late PC6); 12/34 option; teeth exact | z34 (T12) | 13-14 / 32 | Z26 / Z22 | 14 / 33 | Z26 / Z31 |
| D2 | Chain | 94 rollers × 12.7 = 1193.8 → countershaft-to-axle distance derived ±3 | 94 × 12.7 | per catalogue | 90 rollers (A3MS) | 101 links | 104 (1.309 m) |
| F2 / S3 | Travel F / R | 60 / 60 ±2 | 60 / 40 | 65 / 60 (14), 90 / 60 (15) | 60 / 40 | — | 71 / 41 |
| E1 | Bore × stroke | 38 × 43 exact | 38 × 43 | 38 × 43 | 38 × 43 | 38 × 43 | 38 × 43 |
| E2T-1 | Port durations | report (EST) | report | report | **A35: 135 / 94 / 180 ±1°** (50 km/h); 130 / 88 / 141 (40 km/h) | report | report |
| E2T-3 | CR | 6.5 (convention flagged) | 8.5 (OM1965) | 9 / 11 | 8.5 / 9.1 | — | — |
| E4 | `pose()` | rod EST (flag) | rod EST | rod EST | rod ≈85 derived from the port map | rod EST | rod EST |
| BW2 | Tank volume | 4.0 l ±5 % (TN; conflict 5.5 kept for the APN 4) | 8.5 l (T12) | 11 l | 4 l in frame | 9.5 l | — |
| **LOOK1 (new)** | Finish map | every PC-APN6 item's finish (painted / primed / black plastic / chrome / zinc / natural alloy) matches the 1986 photo allocation in `colours.json` `perPartAllocation` | CAT61/72 + photos | photos | 1985 catalogue (chrome vs painted) | 1988 silver (corrected) | C51 chrome side covers |
| V1-V4 | Variants, colour truth, BOM per variant, option slots | §8 | §8 | §8 | §8 | §8 | §8 |

### 6.2 Performance budget (mopeds are small)

| Metric | Budget |
|---|---|
| Triangles, garage view, internals hidden | ≤ 300 k |
| Triangles, all internals | ≤ 700 k |
| Draw calls | ≤ 150 (instanced spokes and fasteners) |
| GLB size after meshopt (no textures) | ≤ 8 MB |
| Decal atlas | ≤ 2048² per bike |

---

## 7. Sound: the 2-stroke synth core (TS1)

### 7.1 Why new and what it reuses
The current model is a 720° 4-stroke with valve ports, so a 2-stroke cannot be configured into it. **Reuse** from `src/audio/physical/model.js`:
- the waveguide `Chain` (Kelly-Lochbaum junctions, per-segment gas temperature);
- `orificeFlow`;
- the radiating ends and listener presets;
- the quality tiers and the A/B exhaust swap without clicks;
- the calibration constant (`MASTER_GAIN`).

**New** (a proposal for the audio owner; physics references: Heywood ch. 7 and Blair, *Design and Simulation of Two-Stroke Engines*):

| Component | Model | Tomos inputs |
|---|---|---|
| Cycle | 360° crank-slider, firing every revolution → **fundamental rpm/60** | bore, stroke, rod (EST) |
| Ports | time-varying areas from the **same port map as the CAD** (`engine2t_layout`) | A35 documented; others EST (A35/4L proxy) until measured |
| Crankcase | 0-D volume with primary compression; intake through a piston-port window, a **reed** (1-DOF petal, A35/A52) or a rotary disc (D-series) | crankcase volume (EST), primary CR (EST) |
| Scavenging | Benson-Brandham perfect-mixing → displacement blend, delivery ratio and trapping efficiency | loop (Schnürle) scavenging (OM4) |
| Combustion | Wiebe with cycle-to-cycle variation driven by residual fraction. **Emergent "four-stroking"** (misfire on alternate cycles at idle and light load) is the signature moped sound. | CR, timing (APN 1.5 mm BTDC → degrees via the rod; A35 20° / 17° BTDC; fixed advance on points and CDI) |
| Exhaust | stock pipe + silencer with a perforated baffle tube (APN 213.280, A3 207.102, A35 227.565); **expansion chamber** as conical sections (staircase of short segments with area-step scattering, or a conical-segment waveguide) | pipe Ø (US SP 26 vs GM 22; A55 flange 20 / 17), lengths EST from the drawings; aftermarket chambers from dealer data (shape EST) |
| Intake | carb slide orifice + intake silencer box (A3 219.373; 15/Sprint silencer) | carb bore 12-21 mm; A55 rubber 14 vs 9 mm |
| Mechanical | fan blade-pass tone + cowl (fan-cooled models), straight-cut primary gear whine, piston slap, chain, centrifugal clutch slip and engagement (automatics), fin ringing | fan blade count (photo/fiche) |
| Drive coupling | the existing clutch/gear model, plus **2-speed automatic** (engagement rpm, 2nd at 15-25 km/h) and **twist-grip 3-speed** | §9 |

### 7.2 Order
1. **A35** (WM-A35 port durations and heights; 1.45 kW @5200 / 3.5 Nm @3500). Reference: fs-787922 (Tomos automatic pass-by, CC BY 4.0).
2. **APN 6**:
   - 1.85 kW @5000, 4.02 Nm @3500, CR 6.5, Bing 12, 6 V points;
   - ports EST (scaled from the A35, flagged ±10°) until an owner degree-wheel measurement;
   - references: fs-699628 "Old Tomos" (CC BY 4.0) for character, plus proxies (Simson CC0, Schwalbe CC BY 4.0).
3. **Racers:** D-3 / D7 / D-9 Commons (CC BY 4.0), high-rpm expansion chamber and rotary valve (D5S 6.2 kW @12,000). This tests the top of the rpm range.
4. **Family presets:** 14 (4.2 KM @6500), 15 SL / Sprint (6 KM @8200), E90 (9 KM @7500), BT 50 (4 kW @8000), CTX 80 (5.5 kW @6000), Cross Junior (5.51 kW @7500) / Senior (7.8 kW @9800), Flexer 25 (0.7 kW @3800), Colibri T12 (2.5 KM).

### 7.3 Sound acceptance (2-stroke)

| Id | Check | Threshold |
|---|---|---|
| AC2T-1 | Firing fundamental | rpm/60 ±1 % in the f0 tracker of `../sounds/RECORDINGS.md` §2 (APN 6 at 5000 rpm = 83.3 Hz) |
| AC2T-2 | Torque/power peaks (model dyno) | APN 6 1.85 kW @5000 and 4.02 Nm @3500 ±5 % / ±300 rpm; A35 1.45 kW @5200, 3.5 Nm @3500; 15 SL 4.4 kW @8200; E90 6.6 kW @7500 |
| AC2T-3 | Port timing in the synth = port timing in the CAD | identical (same module); A35 = WM ±1° |
| AC2T-4 | Four-stroking | present at idle/light load (alternate-cycle level modulation, sub-harmonic rpm/120); its depth calibrated on fs-787922 / fs-699628 |
| AC2T-5 | Expansion chamber effect | the power-peak rpm shift versus stock has the sign and the size (±10 %) predicted by the tuned-length formula for the chamber geometry |
| AC2T-6 | Automatic drivetrain | clutch engages off idle; 2nd-gear change in the documented 15-25 km/h band produces the rpm drop |
| AC2T-7 | Fan tone | blade-pass frequency = blades × rpm/60 (fan-cooled models only) |
| AC2T-8 | CPU | ≤ the 4T single budget (5.7-7.1 % of one core) |

No homologation noise level was found for any Tomos, so absolute level is report-only.

---

## 8. Configurator content

### 8.1 Factory colours per year (seed `KHR_materials_variants`; hex values are photo estimates unless coded)

| Family | Schemes found (from `colours.json`) | Codes |
|---|---|---|
| APN | A-ON 1972 red (+ A-OS pale green); APN 4K monochrome / KS two-colour (TMS, colours unnamed); **APN 6 1986 orange-red frame / black tank, seat and plastics** (leaflet); survivors: APN 6 silver-white frame + black tank, Alpino red + black, APN 4M green, 4MS mid blue, APN 4 pale blue; Alpino 45 2010 black S91 parts + silver wheels | **2010 only:** M71 RAL 9006, S91 RAL 9017, S92 matt RAL 9017, S01 RAL 9003, C51 chrome, Z51 zinc, GRU primer, LAK "colour on order" |
| A3 / A35 | UK 1986 A3MS blue / red / metallic silver; 1987 A3ML blue / red / black; IT 1987 AR/AL white or silver, BK metallic white or blue, BS silver-red, GB black; NL A3 B metallic red / Ontario blue / black / white, Snorfiets light blue / metallic red / white; Colibri 1989 light blue/white; US 30 rows (secondary) | 2001 suffix system (Sprint/Targa) |
| Colibri / Puch | Colibri 1959-61 red-orange/cream, turquoise-green/cream; A-OS light green; Puch MS 50 L rot / türkis / lindgrün; SV lindgrün, SVS rot, SG schwarz/türkis, SGS rot, SGA sepia-metallic; Tomos SG-250 maroon, SV-175 light blue; NL Silverstreak silver/black | none |
| 14 / 15 / E90 | 13 colour rows (14 TLS, 14 TLC, 15 SL, Sprint, E90, 15 TL, 14 TL, C15, 4L) | none |
| BT / CTX / Cross | BT 50 S 1988 **silver** (corrected from "white"), NTX white/blue, red, army green; Cross Junior yellow with green frame; Senior red tank, blue seat, yellow plates | none |
| Late automatics | 99 model-year entries, 66 names, 13 codes (070, 064 from a community document) | 2010-12 legend |

**UI rule.** Label photo-estimated colours "colour from factory photo (no paint code)". Only the 2010+ coded colours show a RAL equivalent.

### 8.2 Decals
- **APN:** "APN 6" 217.579 ×2; TOMOS tank script; APN-6S 227.112; ALPINO 226.746; ON-OFF-RES 226.757.
- **Colibri:** tank 044.690-044.693; "Nalepka TOMOS – par" 204.569; headlamp badge 202.438.
- **CTX 80:** "SINGLE SHOCK".

Re-draw each decal as vector art from the factory photos and fiche into one atlas per bike. Each decal is bound to its catalogue item (`texture` binding).

### 8.3 OEM option slots (`DATA-MODEL.md` §4.10)

| Bike | Slots |
|---|---|
| APN 6 | `generation` early 6 V 18 in. / late 12 V 17 in.; `carb` Bing 1/12/346 / Dell'Orto SHA 14-12P; `rear_sprocket` 34 / 32 / 30 (4L wiki part numbers); `equipment` carrier, mirror; `market` NL APN-6 (pedal bottom bracket and tank, puch66, **unverified**) |
| APN 6S / Alpino | `model` A / B / C / D / E (1998 applicability codes): headlamp, speedometer, indicators, pilot lamp, mudguards, decals, main jet 51 vs 49 |
| APN 4 | H (high bar, backrest seat, panniers, speedo), K (kick), KS (two-colour, leg shield, footrests, panniers), M (banana seat), MS |
| A3 | `restriction` US SP 30 mph / GM 25 / SL 20 (pipe Ø, sprocket, piston); NL snor 25 / brom; `wheels` spoked / alloy 6-spoke (A3ML UK, IT AL/BK/BS/GB); `oil` premix / pump (GB, TT LX) |
| Colibri | 03 / T03 / 12 / T12 / T13 (pedals or kick, tank, saddle, leg shield, silencer position) via the CAT61 quantity columns |
| Late automatics | `vmax` 25 / 45 (intake rubber 9 / 14 mm, flange 17 / 20 mm, sprockets per catalogue); `start` pedal / kick / e-start (EX); `oil` mix / XL pump |

### 8.4 Tuning parts (aftermarket, `oem: false`, each with its source)
- **APN / 4L engine (old 38 × 43 square-cylinder case):**
  - tomoshop cast-iron 38 mm cylinder, €44.95 (out of stock);
  - "de Klein" HP head, €32.50;
  - Airsal 74 cc (from one owner build; kit number unpublished; **fitment unverified**);
  - Puch cylinder on the Tomos case (tomosforum method);
  - Bing bored to 14-15 mm (tomosforum);
  - Dell'Orto PHBG 21 (owner build);
  - exhausts: Laser 28 mm, **Homoet P4** (€159.90);
  - ignition: PowerDynamo, HPI CDI;
  - sprockets: rear 30-34, front 12-14.
  - The tomoshop page itself says "no upgrades can be found for Tomos 4L / APN-4 cylinders". The configurator must show this honestly: the APN tuning menu is short and partly community-sourced.
- **A3 / A35 / A52:**
  - cylinders: Airsal 44 / 65 cc; Alukit 44 / 65 (€129.50) and 45 / 70 (pin 12); Parmakit 45 / 70 Nikasil; GPO 45; DMP 44 / 65 (€79.90); Maxwell, Fast Arrow, Power1 (€64.90-124.95);
  - exhausts: Biturbo Gold (€45.90); LeoVince Sito Plus 730 (€73.90, EU); Homoet P4 chrome (€349.50); MLM Silent Ninja (€189.67); Tecno Bullet / Estoril / Circuit;
  - carbs: Dell'Orto SHA 15/16, PHBG 17.5;
  - sprockets: 26/22 (45 km/h), 26/33 (25), 26/24-31.
- **A55:** Airsal 70 cc kit with head, $225 (Moped Division).

**Rule for the synth and the ride.** A tuned configuration's power curve is `estimated` (no dyno source found) and the UI says so. Bore, port and pipe changes flow through the same port map and network, so the sound and the power change together.

---

## 9. Ride game: small-moped needs (proposals for the `src/sim` owner)

| Need | Detail |
|---|---|
| Params | Tomos entries instead of the big-single `GENERIC` fallback (mass 160, 5 gears, flywheel 0.046 are wrong for a 55 kg moped). APN 6: dry 55 kg + fuel; rider ≥ bike mass, so rider CG and aero dominate. |
| Power | 2-stroke torque curves from the synth model dyno (AC2T-2). The peaks are factory data; the curve shape is `estimated` and flagged. Fixed ignition advance; sharp drop past the peak. |
| Transmission modes | **foot 4-speed** (APN: 1 down, 2-3-4 up); **foot 5-speed** (15, BT/ATX/CTX); **twist-grip 2/3-speed** (Colibri: new input mapping); **2-speed automatic** (two centrifugal clutches, no lever); **single-speed centrifugal** (Automatic 1, Laura); **CVT** (scooters); **pedalling / pedal start** (A-ON, APN 4, A3, Flexer…); kick start |
| Gearing | APN 4: 1:50 / 26 / 18.5 / 14.3 overall; APN 6: same gearbox × 32/13 vs 34/12 (`derived`); A35: 21.50 / 13.63; 4L: 59.91 / 31.34 / 21.99 / 17.14; BT: primary 15:61 + 3.800…1.074 + 14/33 |
| Top-speed variants | a `vmax_variant` param drives restrictor parts and the ECU-free physical limit (carb rubber, flange, sprockets, pipe Ø). Values: 25 (NL snor, A52/A55 25), 40 / 50 (A35 versions, WM-A35), 45 (A3; EU A52/A55, Alpino 45), 48-49 (APN 6 / 6S), 60 (Colibri T12), 72-85 (14/15), 100-105 (E90), 30 / 25 / 20 mph (US A3 SP / GM / SL) |
| Aero / rolling | upright rider, `cdA` EST (≈0.5-0.6 m²), narrow 2.25-2.50 tyres, `crr` EST. Calibrate so the printed top speed is reached in top gear on the flat (R1). |
| Brakes | drums Ø90-140 (EST deceleration, fade-free); BT/CTX/late front discs |
| Suspension | short travel 40-90 mm, twin shocks, low damping |
| Surfaces | asphalt (the friends plan adds it) plus a village/coastal road. A **Primorska / Koper coastal road** track would suit the user's story; this is a suggestion only. |
| Visual | blue 2-stroke smoke scaled with the mix ratio (APN 1:25 = 4 % oil per TN; Colibri 1989 1 %); pedal-start animation |

**Ride checks:**

| Id | Check | Threshold |
|---|---|---|
| R1 | Top speed per variant, flat road, 75 kg rider | APN 6 48 km/h (TN) ±2; 6S 49; A3 45; A35 40 / 50 km/h versions (WM-A35); T12 60; 15 SL 85; E90 100-105 (conflict, report); BT 50 80; CTX 85; Flexer 25 |
| R2 | km/h per 1000 rpm per gear | APN 4 2.15 / 4.10 / 5.86 / 7.50 ±1 % (OD 570, already verified at 7.51) |
| R3 | APN 6 per-gear maximum speeds | 15 / 25 / 35 / 48 km/h (TN p.5) reachable below the rev ceiling |
| R4 | Automatic 2nd-gear change | 15-25 km/h by version (A3); 18-20 (sound facts) |
| R5 | Load | APN 6 starts in 1st on a gradient with 150 kg payload (TN) |
| R6 | Handling | light and twitchy; no power wheelies; stable at 45 km/h with the sibling 63°/85 geometry |

---

## 10. Owner / club session: what closes the biggest gaps

The project has no Tomos owner measurements. One visit to a real APN 6 (the user's, a friend's, or a club bike: Dvotaktol, Društvo Tomos, the Tomos History Museum Koper, TMS curator B. Brovinsky) closes most APN gaps. The same list applies to the other families.

| # | Measurement | Closes |
|---|---|---|
| 1 | **Orthographic side photos**, both sides: long lens ≥ 10 m away, at axle height, tape on the ground under the axles, bike vertical | G7, §2.1 errata |
| 2 | Steering-head angle (inclinometer on the fork tube), trail (plumb line), fork offset | G2, G3, F3 |
| 3 | Pivot-to-axle distance, pivot height, damper eye-to-eye | S1, S2 |
| 4 | **Port map with a degree wheel**: exhaust/transfer/intake open and close angles; port widths and heights from the deck; deck height; head volume (burette) | E2T-1, E2T-3, all of §7 |
| 5 | Rod length (with the cylinder off) and crankcase volume | E4, crankcase model |
| 6 | Fan blade count and rotor Ø | AC2T-7 |
| 7 | Exhaust pipe Ø, bend radii, silencer length and Ø, baffle tube | X1, synth network |
| 8 | Gear teeth (or a 1st-4th rpm/speed test on GPS) | APN 6 ratios, R2/R3 |
| 9 | Which side the shift and kick levers are on | G6 |
| 10 | Paint: daylight photos with a grey card; any colour label | V2 |
| 11 | **Audio recording**, protocol from `../sounds/RECORDINGS.md` adapted to 2-strokes: cold start, idle (four-stroking), free revs, steady 3000 / 5000 rpm, pass-by in 4th at 45 km/h. Mic 0.5 m at 45° to the outlet, no AGC. A free licence (CC0) makes it shippable. | AC2T-4, AC2T-2 by ear, the only real APN sound |

Alternative to #4-5 with no bike: buy a cylinder and measure it on the bench. The A55 cylinder + piston 233711 costs $190 at Myron's. There is no APN cylinder price; the tomoshop 4L/APN-4 38 mm cylinder costs €44.95 but is out of stock.

---

## 11. Gaps (after verification) and paid options

### 11.1 Gaps that stay without an owner session or an archive visit
- **Port timing** for every engine except the A35.
- **Rod length** everywhere (the A35 value is derived).
- **Steering geometry** except the Colibri/14/15 printed values.
- **Frame sections** (no factory drawings online; about 200,000 drawings were microfilmed in 1986, see `SOURCES-HUB.md` §3).
- **Paint codes before 2001/2010.**
- **Homologation sheets** (YU, NL).
- **No free recording** of an identified APN, 14/15, BT/CTX, A35 or T12.
- Catalogues missing for Automatic T/TT/N/1/S1, NTX, Cross, E-lite, MC, SE/SM 125.
- Image-only catalogues not yet transcribed: Sprint, 14 VN, 14 M, ST 50, Colibri A5, TX 50, Revival 2003, BT 50 N, most ATX groups.
- The APN 6 NL differences.
- The A52-vs-A55 sprocket puzzle.
- CTX 80 wheelbase.

### 11.2 Paid, login or physical-only (none bought)

| Item | Price / condition | Would give |
|---|---|---|
| asoundeffect.com "Tomos APN-4 1973" sound pack | ≈ USD 55 | the only APN-engine recording found (licence terms to check) |
| A55 cylinder + piston 233711 / head 233702 / piston 233709 (Myron's) | $190 / $68 / $65 | port map and chamber by bench measurement |
| Airsal 70 cc A55 kit with head (Moped Division) | $225 | tuned port map |
| Haynes *Tomos A3K/A3M/A3MS/A3ML 1982-91* (ISBN 9781850108252) | out of print; used copies; archive.org lending needs a login | A3 workshop data |
| eBay.de German A3 Ersatzteilkatalog | US$49.99 | A3 catalogue (already have the Tomos one) |
| A35 engine service manual reprint (eBay) | ≈ US$16.95 (17-50) | same as WM-A35 |
| eManuals.com Tomos A3 / A35 / Sprint-Targa set | membership, price not shown | duplicates |
| Puch 250 SG/SGS Werkstatthandbuch (eBay.de) | €24.99 | SG engine and frame data |
| Large Puch repair manual 1955, 206 pp (mofakult) | €70.00 | MS/VS 50 engine (Colibri VS 50 licence) incl. likely port data |
| Puch MV/VS/DS parts catalogue reprint (puchshop.de) | €14.90 | VS 50 parts |
| Puch M50 parts catalogue reprint (mofakult) | €46.40 | analogue |
| Haynes Puch MS/MV/M2/M3/VS (used) | ≈ €16-70 | VS engine |
| Grom, *Tomos: skozi zgodovino z 204 km/h* (SVAMZ 2013) | price not found; library (NUK) | racer history, photos |
| Muzej motociklov Vransko ticket | entry fee | true side photos of the D-series racers |
| Regional Archives Koper SI_PAK/1046; TMS archive | reading room; reproduction fees likely | **factory frame and engine drawings** (the real fix for the frame gaps) |
| dvotaktol PDF downloads | free, needs an e-mail address | same content as the flipbooks already fetched |

---

## 12. Milestones

| Milestone | Content | Effort (agent-days) |
|---|---|---|
| TM0 | Tomos Stage 0 (§2) + owner session if possible (§10) | 3-4 |
| TS1 | 2-stroke synth core; A35 validated; **APN 6 audible** in the app; racer presets | 10-14 |
| TG | Moped chassis + 2-stroke engine generators | 13-18 |
| **TM1** | **APN 6 look**: exterior GLB, 1986 colours and decals, early/late sub-trees | 9-12 |
| TM2 | APN 6 engine internals + x-ray port view | 4-6 |
| TR1 / TC1 | Moped ride modes and top-speed variants; APN configurator (variants, colours, options, tuning) | 7-10 |
| TM3 | APN family siblings | 8-12 |
| TM4-TM8 | t14_t15 → automatic_a3 → colibri_puch → bt50_ctx → automatic_modern | 56-80 (+15-20 Puch SG/SV/Galeb) |
| TM9 | misc_special (racers 3D, scooters + CVT, E-lite, MC) | 30-50 |

A milestone is accepted only when every applicable §6, §7.3 and §9 check passes, or has an explicit waiver tied to a gap in §11.1. This is the same rule as `../MODELING-PLAN.md` §9.

### Open questions for the user
- **Q1.** Which APN 6 did you own (year, 6 V or 12 V, 18 or 17 in., colour, SI or NL)? This sets the default variant (D3).
- **Q2.** Stock or tuned? Many APNs were re-tuned at home (TMS p.32; the "primorska štirka" folklore says 75 km/h for the APN 4). If you remember the parts, they become a named tuning preset.
- **Q3.** Can you (or a club) reach a real APN 6 for photos, a port map and a recording (§10)? This is worth more than any remaining online search.
- **Q4.** After the APN, which family next: the sporty 14/15 (same engine), the automatics (huge in NL/US), or the BT/CTX enduros (next to the big singles)? This plan assumes the 14/15.
