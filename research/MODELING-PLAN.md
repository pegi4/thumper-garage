# Thumper Garage: plan to upgrade the five bikes to OEM-accurate, part-per-part 3D builds

Written by the `synthesize` task on 2026-12-16. It is consistent with `_methodology/REPORT.md` and uses the data indexed in [`INDEX.md`](INDEX.md) and the data model in [`DATA-MODEL.md`](DATA-MODEL.md).

Methodology sections used here:
- §0 hybrid pipeline
- §7 dimension-driven modelling
- §8 three.js practice
- §10 staged plan

Directories under `tools/` and `src/` are proposals for their owners. This research task changed nothing there.

---

## 0. Decisions

| Decision | Choice | Why |
|---|---|---|
| Pipeline | **Hybrid, baked to GLB.** Code-CAD (build123d) for mechanical parts. Headless Blender 5.3.1 for organic parts, assembly, materials and `KHR_materials_variants`. glTF-Transform with the safe flags. The runtime stays on the existing `BikeModel` contract through a GLB adapter. | Methodology §0/§10. Verified locally: names, extras and variants survive; three.js r187 loads them. |
| Source of part identity | Catalogue JSON generated from `research/<bike>/parts.json` | About 5,840 rows across 257 assemblies. Verifiers found no fabricated rows. |
| Source of numbers | Per-assembly parameter tables generated from `dimensions.json` / `service-data.json` | 2,283 + 2,138 sourced values; 1,600 + 1,451 marked verified |
| Not used | Marketplace meshes, scans, AI image-to-3D, Gaussian splats | No usable licence or download, not part-separated, no internals (`_3d-references`, `_x-com`, methodology §3-5) |
| JS primitives | Kept for placeholders and runtime geometry: spokes, chain links, cables, hoses | Methodology §1 |
| First complete bike | **DR650SE** | Best data on all counts: 713 verified dimensions, the only CGI ortho (±0.6%), two vector parts-book PDFs plus the 2021 catalogue, about 20 colour schemes, still in production. `_x-com` §6.6 recommends the same. |
| Pilot assembly | **DR650SE front wheel + brake**, then the **same generator** re-run for the XR650R front wheel | Methodology Stage 2 proposed the XR650R front wheel. The DR650SE wheel has every number sourced: disc OD, ID, PCD and bolts; rim; bearings; seal; tyre OD. The XR650R re-run then tests the path for missing or estimated values (disc PCD, rear rim width) and proves the generators are shared between bikes. |

## 1. Starting point (2026-12-16)

**App.**
- `src/bikes/{xr650r,xr650l,dr650se,nx650}.js` are 3-line stubs.
- `src/bikes/xt600/` (frame, kit, layout) is being built in JS by another agent.
- `src/core/primitives.js` has 4,550 lines.
- The `BikeModel` contract fixes the coordinate system: +X forward, +Y up, +Z rider's right, rear axle at x = 0. It also fixes the rig (`steer`, `forkSlider`, `frontWheel`, `swingarm`, `rearWheel`, `engine`, plus the crank/piston/conrod/cams/valves nodes) and `addPart`.

**Data.** Per bike, `INDEX.md` §1 lists:
- BOM rows;
- verified dimensions;
- service data;
- fiche diagrams for every assembly;
- one `MODELING-SHEET.md` with hard points in project coordinates.

**Known defects to fix before modelling (INDEX §2):**
- **E1**: XR650R chain and brake sides are mirrored in its modelling sheet.
- **E2**: the XR650R crank point was read on the wrong side.
- **E3**: NX650 target year versus the white/blue scheme.
- **E4**: XR650L 2024 colour code.
- **C1-C12**: open conflicts.

**Tooling proven** in `_methodology/poc/`:
- build123d disc and sprocket → GLB/STEP;
- Blender variants and extras;
- three.js load and bake checks.

All of these used placeholder dimensions.

## 2. Pipeline (as specified in methodology §10, with the data hooks added)

```
research/<bike>/parts.json, colours.json ──► tools/asset-pipeline/build_catalog.py ──► src/data/catalog/<bike>.catalog.json
research/<bike>/dimensions.json, service-data.json ──► keymap.<bike>.json ──► params/<bike>/<assembly>.json
                                                         │
tools/asset-pipeline/cad/lib/*.py (shared generators) ◄──┤
tools/asset-pipeline/cad/<bike>/<assembly>.py ──► build/cad/<bike>/<assembly>.glb (+ .step)   [build123d]
tools/asset-pipeline/blender/lib/*.py + blender/<bike>.py ──► build/<bike>.raw.glb             [Blender 5.3.1 -b]
   (imports CAD GLBs, models organic parts, instancing, materials, KHR_materials_variants, node extras)
tools/asset-pipeline/bake.mjs ──► public/models/<bike>.glb                                    [gltf-transform]
tools/asset-pipeline/validate.py + checks/*.py ──► build/reports/<bike>.json (pass/fail per acceptance check)
src/core/glb-part-loader.js (core agent) ──► BikeModel.addPart() for each bound node
```

Commands, taken from methodology §3.1, §9 and §10:
```bash
tools/asset-pipeline/setup.sh            # Blender 5.3.1 portable to ~/opt, asset-venv (build123d 0.14, bd_warehouse 0.4), @gltf-transform/cli 4.5.1
asset-venv/bin/python -I tools/asset-pipeline/cad/dr650se/front_wheel.py --params tools/asset-pipeline/params/dr650se --out build/cad/dr650se
~/opt/blender-5.3.1-linux-x64/blender -b --factory-startup --python tools/asset-pipeline/blender/dr650se.py -- --out build/dr650se.raw.glb
npx -y @gltf-transform/cli@4.5.1 optimize build/dr650se.raw.glb public/models/dr650se.glb \
    --flatten false --join-named false --palette false --simplify false --instance false \
    --compress meshopt --texture-compress false
npx -y @gltf-transform/cli@4.5.1 validate public/models/dr650se.glb
asset-venv/bin/python -I tools/asset-pipeline/validate.py --bike dr650se     # catalogue ↔ node coverage + dimension asserts
node tools/shot.mjs --out <scratch> "bike=dr650se&view=side&shot=1&ui=0" "bike=dr650se&mode=explode&explode=1&view=iso&shot=1"
```

Settings that matter:

| Setting | Value | Reason |
|---|---|---|
| build123d `export_gltf` linear deflection | 0.05 mm for parts smaller than 150 mm; 0.2 mm for larger parts | keeps chord error below the check tolerances in §6 |
| build123d `export_gltf` angular deflection | 0.2 rad | |
| Up axis | Keep the Z-up → Y-up root rotation that build123d writes, or build in Y-up | app is +Y up |
| Units | metres in GLB | |
| Node names and mesh datablock names | `^[a-z][a-z0-9_]*$` | three.js strips `: . / [ ]` (methodology §6.4) |
| Fasteners | One mesh per standard-part size, instanced. Linked duplicates in Blender → `EXT_mesh_gpu_instancing`, or runtime `InstancedMesh` | identical bolts are not shared otherwise |
| Standard-hardware table | Custom table, because bd_warehouse lacks M10×1.25 and M12×1.25 flange bolts | gap noted in methodology §11 |
| Smoothed bodywork | Support loops or creases; automatic bounding-box assert after every bake | SubD shrank the PoC tank 16% |

## 3. Stage 0: data preparation (before any geometry)

| # | Task | Output | Gate |
|---|---|---|---|
| 0.1 | **Apply errata.** Correct the XR650R sides in its sheet and parameters: chain, front disc and front caliper LEFT (−Z); rear disc, caliper, pedal and muffler RIGHT (+Z). Re-measure the XR650R crank centre on OM p.57 (left/alternator side). Get the specs owner to choose the NX650 target: 1988-89 red, black or blue, or 1990/91 white/blue with the MW2 parts. Mark C1-C12 as `verified:false`, or give each a chosen value with a note. | updated `research/xr650r/data/layout.json`; decision note | every bike has `layout.side.*` keys that agree with `ARCHITECTURE.md` |
| 0.2 | `build_catalog.py`: convert the five `parts.json` files to the `DATA-MODEL.md` §9 schema. This includes colour-suffix parsing, AlternativeGroups, `componentOf`/`kitOf`, `stdSpec` parsing from names ("BOLT (8X20)", "OIL SEAL (23X35X6)", "6003") and applicability. | `src/data/catalog/<bike>.catalog.json` ×5 | validates against the schema; row counts equal `INDEX.md` §1 (1,053 / 1,253 / 1,253 / 973 / 1,308) |
| 0.3 | Key maps + parameter tables, per assembly, including the hard-point set from `DATA-MODEL.md` §4.6, taken from each `MODELING-SHEET.md` with its tag and ± | `params/<bike>/*.json` | every hard-point key present for all 5 bikes; `estimated` keys have `tol` |
| 0.4 | Bindings skeleton: every item gets a default `modelled` value. Standard parts → `full` + instancing; kit duplicates → `alias`; labels, stripes and marks → `texture`; tools, fluids, "AR" rows → `not-modelled` with a reason. | `bindings/<bike>.json` | 100% of items have a status |
| 0.5 | Standard-parts table: Honda/Yamaha/Suzuki flange bolts M5-M12 including fine pitch, U-nuts, collars, and bearings by designation. Each record needs a JIS or ISO source, tagged `aftermarket-spec` or `derived`. | `cad/lib/std_parts.json` | every `stdSpec` kind/size used in the five catalogues resolves |
| 0.6 | Reference set-up per bike in Blender: the calibrated side image from `_3d-references/ortho/scales.json`, the OM line art or brochure view, and the fiche GIFs as image planes. | `blender/<bike>_refs.blend` (built by script) | axles align to the hard points within 2 px |

## 4. Shared generator library (build once, parameterise per bike)

Each generator is a build123d function that takes a parameter dict and returns a labelled Compound. A generator is "done" when it passes the checks in §6 on at least two bikes.

| Generator | Parameters (canonical keys) | Bikes / notes |
|---|---|---|
| `wheel_hub` (front/rear, spoke flanges, bearing seats, cush-drive drum) | bearing designations, axle Ø, hub-to-rim offset, flange PCD (EST), spoke count | all; offsets are OEM (XR650L 20.25/19.0, XR650R 20.3/19.0, NX 22.25/8) |
| `rim` (bead seat, width, well profile, spoke holes) | bead seat Ø (533.4 / 457.2 / 431.8), width, spoke count | all |
| `spokes` (runtime JS or Blender instancing) | lacing pattern from hub and rim hole sets | all; spoke counts unverified for the XT600 (36?) and DR650SE |
| `tyre` (Blender: profile + tread array) | OD, section width, tread pattern (TW41/42, K850 …) | all; OD sources vary (AM for the DR, derived nominal for the others) |
| `brake_disc` (OD, ID, thickness, bolt count/PCD, drilling pattern) | `brake.*.disc.*` | all; PCD known for the DR (142), XR650L (166 rectangle) and NX (118×166) only |
| `caliper` (envelope + pistons) and `master_cylinder` | piston bores (SM), pad sizes (EBC) | all |
| `sprocket` (bd_warehouse) and `chain` (runtime) | teeth, pitch 15.875, roller 10.16, inner width (520 / 525), PCD, centre bore | all |
| `fork` (stanchion, slider, caps, axle holder, boots, leading-axle offset) | tube OD, travel, axle lead, clamp offset, spacing | XR650R 46 (press); XR650L 43; DR 43 (AM); XT600 and NX 41 **unverified** |
| `triple_clamp` + `steering_stem` | clamp offset, fork spacing, stem Ø, head-bearing sizes | all; offset split EST everywhere |
| `shock` + `linkage` (Pro-Link / Full-Floater / Monocross) | eye-to-eye, stroke, body Ø, spring free/installed length, link bearing and bolt sizes | XR650L and NX: eye-to-eye unknown |
| `swingarm` (box or tapered section along pivot → axle, chain-adjuster slots) | pivot, length, pivot bolt Ø, needle bearings, chain-guide positions | all; pivot is estimated everywhere |
| `frame_tubes` (sweeps along tube centre-lines through hard points, gussets, mount bosses) | hard points, tube ODs (EST) | all; tube ODs are undocumented, so fit them to photos |
| `engine_bottom_end` (cases split, covers, crank, rod, piston, balancer, gearbox shafts) | bore, stroke, rod c-c, pin Ø, web widths, gear teeth | per family: Honda RFVC air (XR650L, NX650), Honda liquid (XR650R), Yamaha 2KF, Suzuki DR |
| `head_rfvc` (radial 4-valve head, fins) | valve Ø, stems, included angles (EST) | XR650L and NX650 share it; the XR650R head is a separate generator (liquid-cooled) |
| `head_parallel4v` | valve Ø, cam centres | XT600, DR650SE |
| `exhaust` (Blender curves → pipes, canister) | port positions, header OD (**unknown**, EST), muffler envelope | all |
| `fasteners` (instanced from the standard-parts table) | `stdSpec` | all; about 270-560 standard-hardware rows per bike |

## 5. Build order

### 5.1 Bike order

| # | Bike | Why this position | Before starting |
|---|---|---|---|
| 1 | **DR650SE** (target 2025-27 colours, 2021 M1 BOM) | best data; pilots the generators | 0.1-0.6 |
| 2 | **XR650L** | shares the RFVC air-cooled engine generator with #3. OM18 vector line art at ±1-3%. | E4 colour code (or use the 2000-2021 R-134 scheme first) |
| 3 | **NX650** | reuses #2's engine. Twin silencers and the fairing are new. | E3 target decision |
| 4 | **XR650R** | needs its own liquid-cooled engine, radiators and aluminium frame. Strong BOM and OM line art. | E1/E2 fixed |
| 5 | **XT600 2KF** | weakest geometry: no studio side view, no base manual. Hard points are EST ±30-40 mm. The current JS build stays until a scaled side photo or measurements arrive. | a calibrated 2KF side view (see §8) |

### 5.2 Assembly order within a bike (the dimension chain, methodology §7.3)

This follows the hard points first, then the parts that hang off them. Each step lists its fiche assemblies. The DR650SE catalogue codes are given; the other bikes map via `INDEX.md`.

| Step | Assembly (DR650SE fiche) | Depends on | Tool | Done when |
|---|---|---|---|---|
| 1 | **Hard-point skeleton.** Rig empties at the axles, steering axis (top/bottom clamp), swingarm pivot, shock eyes, countershaft and crank, from `params/*/chassis.json` | 0.3 | Blender script | §6 G1-G4 pass |
| 2 | Front wheel + disc + caliper + master cylinder (530A, 535A, 537A) **= pilot** | 1 | CAD + Blender tyre | §6 W1-W6, B1-B3 |
| 3 | Rear wheel + sprocket + disc + caliper (550A, 555A, 558A) | 1 | CAD | W1-W6, B1-B3, D1 |
| 4 | Front fork, stem, clamps, handlebar (521A, 524A, 462A) | 1, 2 | CAD | F1-F4 |
| 5 | Swingarm + linkage + shock (541A, 543A) | 1, 3 | CAD | S1-S4 |
| 6 | Frame + engine mounts + footrests + stand (401A, 415A, 407A) | 1, 4, 5 | CAD sweeps + Blender fit to the ortho view | G5, FR1-FR3 |
| 7 | Engine exterior envelope: crankcase, covers, cylinder, head, head cover (103A, 107A, 108A, 112A) | 6 (mount bolts) | CAD | E1-E3 |
| 8 | Engine internals: crank, rod, piston, balancer, cams, valves, clutch, gearbox, shift, oil pump, starter (120A-212A, 170A, 301A) | 7 | CAD | E4-E7 (pose() kinematics) |
| 9 | Drivetrain: chain run, front sprocket (206A) | 3, 8 | runtime chain + CAD sprocket | D1-D2 |
| 10 | Intake and fuel: carburettor, air box, fuel cock (130A, 155A, 421A) | 6, 7 | CAD + Blender | envelope ±10 mm vs photo |
| 11 | Exhaust: header, muffler, heat shields (163A) | 7, 6 | Blender curves | X1 |
| 12 | Bodywork: tank, seat, side and frame covers, fenders, headlamp housing (420A, 505A, 445A, 451A, 474A) | 6 | Blender (SubD with creases) | BW1-BW3 |
| 13 | Electrical and controls: lamps, meters, switches, levers, harness, battery (310A-355A, 468A, 469A) | 4, 6 | CAD / Blender | C1 |
| 14 | Cables and hoses (routing pages SM 7-12..7-21) | all | runtime TubeGeometry, or Blender curves | follow the routing figures; no intersections in rest pose |
| 15 | Fasteners: instanced pass over all `stdSpec` items | all | Blender instancing | H1 |
| 16 | Colour schemes, decals, option slots | 12, 13 | Blender variants + catalogue JSON | V1-V4 |

### 5.3 What to build first (the first ten work packages)

1. **0.1 errata + 0.2 catalogue converter.** The converter is mechanical, it enables the validator, and it immediately gives the inspector OEM names and part numbers, even on the current JS bikes.
2. **0.3 hard-point parameter tables for all five bikes.** This is one file per bike. Plug it into `model.geometry` so the JS bikes move onto the sourced geometry now.
3. **Tooling** (methodology Stage 1): `setup.sh`, the Blender helper library (`mat()`, `tag()`, `assign_variant()`, `import_part_glb()`, `check_dims()`, `render_ortho()`), `bake.mjs` and the `validate.py` skeleton.
4. **Pilot: DR650SE front wheel + brake** (step 2). Rows, nodes and parameters are in `DATA-MODEL.md` §8.
5. **The core agent writes `GLBPartLoader`** and swaps the pilot into the running DR650SE module. Compare triangles and draw calls with `tools/shot.mjs` `__report`.
6. **Re-run the same wheel generator for the XR650R front wheel.** Inputs: 1.60×21 rim, 36 spokes, 240 disc, 6003 bearings, hub-to-rim 20.3; disc PCD tagged `estimated`. This proves reuse and the estimated-value path.
7. DR650SE steps 3-6: rear wheel, fork, swingarm and linkage, frame. **Milestone M1: rolling chassis**, which passes §6 G and W checks against the 2400-px CGI side view.
8. DR650SE steps 7-8: engine exterior and internals with a working `pose()`. **Milestone M2: engine.**
9. DR650SE steps 9-16. **Milestone M3: complete DR650SE** with ≥ 90% of applicable non-hardware items bound and all OEM schemes from 2021 on as variants.
10. Start the XR650L, reusing all chassis generators. Build the `head_rfvc` and air-cooled RFVC bottom end that the NX650 will reuse.

## 6. Acceptance checks (automated in `validate.py` / `checks/*.py`; run on every bake)

### 6.1 Tolerance classes

The pass threshold for any dimension check is |model − param| ≤ **max(geometric tolerance, source tolerance)**.

| Parameter tag | Source tolerance |
|---|---|
| `oem-manual` (nominal or standard value) | ±0.1 mm (machined parts); ±1 mm for vehicle-level figures (wheelbase, seat height, ground clearance), which Honda, Yamaha and Suzuki round to mm |
| `oem-brochure` | ±1 mm, or the rounding of the printed unit (e.g. 36.8 in → ±1.3 mm) |
| `aftermarket-spec` | ±0.5 mm |
| `derived` | propagated from its inputs (stated in the param file); ±0.5 mm default |
| `estimated` | its `tol`: ILL ±25-40 mm, photo ±15-35 mm, EST as stated |

Geometric tolerance (tessellation):
- 0.05 mm chord for parts under 150 mm;
- 0.2 mm chord for larger parts.

### 6.2 Global checks (every bike)

| Id | Check | Threshold |
|---|---|---|
| G1 | Wheelbase = horizontal distance between the `frontWheel` and `rearWheel` rig origins | ±1 mm of OEM (DR 1490, XR650L 1455, XR650R 1475 US, NX 1442 EU / 1435 US, XT 1440) |
| G2 | Steering-axis angle from vertical | ±0.1° of OEM caster (DR 28.5°, XR650L 27.0°, XR650R 27.78°, NX 28.5°, XT 27.25°) |
| G3 | Trail computed from the model (axis ground intercept − front contact point) | ±1 mm of OEM (DR 111, XR650L 102, XR650R 111, NX 115, XT 109) |
| G4 | Axle heights = tyre radius (unladen) | ±2 mm of the param |
| G5 | Overall length, width and height from the bounding box (mirrors excluded where the OEM figure excludes them) | ±1% (≈ ±22 mm); seat height at its lowest point ±10 mm; ground clearance ±5 mm; footpeg height ±10 mm where OEM-printed (XR650R 411, XR650L 415) |
| G6 | Side layout: chain, sprockets and front disc on −Z; rear disc, brake pedal and exhaust as per `layout.side.*` | exact. Catches errors like E1. |
| G7 | Side-view overlay against the calibrated ortho image (`ortho/scales.json`), rendered by Blender orthographically at the same mm/px with the axles aligned | mean distance of the centre-plane silhouette edges (wheels, frame, engine, tank, seat) ≤ 8 mm for the DR650SE CGI; ≤ 12 mm for XR650L and NX650; ≤ 20 mm for XR650R (800 px); XT600: visual review only until a 2KF side view exists |
| G8 | Node names | all match `^[a-z][a-z0-9_]*$`, unique; GLB node set = bound nodes ∪ allowlist |
| G9 | Catalogue coverage | 100% of items have a `modelled` status. ≥ 95% of applicable non-consumable items are `full`, `simplified`, `hidden`, `runtime` or `texture`. Instances per item = qty × setSize. |
| G10 | Units and orientation | GLB in metres, +Y up, ground y = 0 ± 0.5 mm under both tyres |

### 6.3 Assembly checks

| Id | Check | Threshold |
|---|---|---|
| W1 | Rim bead-seat Ø | 533.4 / 457.2 / 431.8 mm ±0.2 |
| W2 | Rim width | param ±0.5 mm (the XR650L, XR650R rear, NX and XT values are derived or EST, so use their tol) |
| W3 | Tyre OD and section width | param ±3 mm (tyre-maker data) or ±1% (nominal) |
| W4 | Hub-to-rim offset (lacing offset) | OEM ±0.3 mm |
| W5 | Spoke count | = fiche or param (flag where unverified) |
| W6 | Bearing / seal / axle fits | each bearing bore = axle Ø ±0.05; seal ID/OD = catalogue size exactly |
| B1 | Disc OD, ID, thickness | ±0.1 mm against oem/AM values; the thickness check uses the standard value, not the limit |
| B2 | Disc bolt count and PCD | count = fiche qty; PCD ±0.2 mm where sourced, otherwise tol |
| B3 | Caliper piston bore | = SM value ±0.05 |
| D1 | Sprocket teeth, pitch Ø (= p / sin(180°/N)) | teeth exact; pitch Ø ±0.05 mm (XR650L 45T = 227.58, DR 42T = 212.43, …) |
| D2 | Chain length over the modelled sprocket centres at mid-adjustment | links × 15.875 mm ± 1 pitch (DR 110, XR650L 110, XT 102, NX 108/110, XR650R 110 ED); countershaft-to-axle distance = derived value ±5 mm (DR 642.7, XR650L 630.4, XT 592.2) |
| F1 | Fork tube OD | OEM/press value ±0.1 (XR650R 46, XR650L 43, DR 43); XT and NX 41 are flagged estimated |
| F2 | Fork travel (slider stroke between topped-out and bottomed-out poses) | OEM ±2 mm (DR 260, XR650L 295, XR650R 285, NX 220, XT 255) |
| F3 | Total fork offset measured on the model | derived value ±1 mm (DR 69.1, XR650L 65.3, XR650R 63.5, NX 64.8, XT 60.1) |
| F4 | Fork legs parallel to the steering axis | ±0.05° |
| S1 | Swingarm pivot position | param tol (±15-40 mm, estimated everywhere) |
| S2 | Shock eye-to-eye in the static pose | param ±2 mm where sourced (DR 456 AM); else tol |
| S3 | Rear wheel travel through the full shock stroke (linkage simulated) | OEM ±5 mm where linkage points are sourced, ±10 mm otherwise (DR 260, XR650L 280, XR650R 307/308, NX 195, XT 235) |
| S4 | Shock spring installed length | OEM ±0.5 (DR 247.5, XR650L 200.3, XR650R 236.5, NX 237.5, XT 239) |
| FR1 | Engine-mount bolt lengths fit the frame/plate stack | bolt length − (stack + nut) ∈ [1.5 p, 4 p]; DR through-bolts 235 mm → lower frame outer width ≈ 215-220 |
| FR2 | Head-tube axis coincides with the steering axis | ±0.5 mm, ±0.05° |
| FR3 | No interpenetration in the rest pose | between frame, engine, wheels, swingarm, exhaust, bodywork (BVH test); allowed contact only at declared mounts |
| E1 | Bore / stroke | exact (DR 100 × 82, XR650L/NX 100 × 82, XR650R 100 × 82.6, XT 95 × 84) |
| E2 | Cylinder axis tilt | OEM ±0.2° (XR650R 13°, XR650L/NX 15°); DR and XT tilt are EST (check against the ortho view) |
| E3 | Engine envelope against the ortho view | ≤ 10 mm silhouette deviation (DR), tol elsewhere |
| E4 | `pose()` kinematics | piston travel = stroke ±0.05 mm; pin at TDC = crank + (rod + stroke/2) along the cylinder axis ±0.05 mm. Rod c-c is **known only for the XR650L/NX family (132, AM, unconfirmed)**; it is EST elsewhere and must be flagged. |
| E5 | Valve head Ø and stem Ø | ±0.05 (XT 37/32, stems 6.975-6.990 / 6.955-6.970; DR 33/28, stems 5.5; XR650R 37/32 press, stems 6.6; XR650L 36/31 AM, stems 6.6) |
| E6 | Valve lift (cam lobe − base circle) where sourced | ±0.1 mm (XT 6.51 / 6.63) |
| E7 | Internals hidden unless explode or x-ray is on | the `lod=internal` flag holds for every internal node |
| X1 | Exhaust routing | ports match the head; the muffler is on the correct side(s) (NX twin); clearance ≥ 15 mm to bodywork and tyre at full suspension compression |
| BW1 | Tank, seat and fender bounding boxes after SubD | within the param or EST box ±5 mm (catches the 16% SubD shrink found in methodology §3.5) |
| BW2 | Fuel tank inner volume, where the tank is modelled closed | OEM capacity ±5% (DR 13.0, XR650L 10.5, XR650R 10.0, NX 13 or 16, XT 13.0 L) |
| BW3 | Seat low point and top line | ±10 mm against OEM seat height and the ortho profile |
| C1 | Overall width at the grips or guards | OEM ±5 mm (DR 865, XR650L 855, XR650R 825, NX 890, XT 885) |
| H1 | Fastener instances | thread Ø and length = `stdSpec` exactly; head across-flats from the standard table; counts = qty |
| V1 | Variants | each OEM scheme in `colours.json` → one `KHR_materials_variants` entry; switching changes only the materials of nodes whose items are in the scheme's AlternativeGroups or slots |
| V2 | Colour truth | every painted node's material colour code = the colour suffix of its bound item in the active scheme |
| V3 | BOM output | `resolve()` for each variant reproduces the catalogue rows for that market/year; ±0 rows against `fiche/VARIANTS.md` (XR650R) or the market pages (XT600) |
| V4 | Option slots | every choice toggles only the nodes it declares; `requires`/`excludes` hold |

### 6.4 Performance budget (desktop; `__report` from `tools/shot.mjs`)

| Metric | Budget |
|---|---|
| Triangles in the garage view, internals hidden | ≤ 600 k |
| Triangles with all internals shown | ≤ 1.5 M (methodology §8: 1-2 M) |
| Draw calls in the garage view | ≤ 300 (needs `InstancedMesh`/`BatchedMesh` for fasteners and spokes) |
| GLB size after meshopt, excluding textures | ≤ 20 MB per bike |
| Textures | ≤ 2048² per decal atlas |
| Load + adapter time | ≤ 1.5 s on this machine (RTX 2080 SUPER) |
| Picking | `three-mesh-bvh`; ≤ 2 ms per pick |

### 6.5 Visual regression
`tools/shot.mjs` renders side, iso, explode=1 and the engine view per bike after each milestone. The screenshots are kept in a scratch directory and compared by a person or agent against the fiche diagram for each exploded assembly. The explode order follows each bike's `assembly-order.md` levels (body panels → sub-frame/exhaust → systems → engine), using `explodeDelay`.

## 7. Per-bike notes and hard points

All values in metres. Sources and tolerances are in each bike's `MODELING-SHEET.md`. "est" means estimated, ± as noted.

| | DR650SE | XR650L | NX650 (EU) | XR650R (US) | XT600 2KF |
|---|---|---|---|---|---|
| Rear axle (x, y) | 0, 0.324 | 0, 0.332 | 0, 0.324 | 0, 0.339 | 0, 0.340 |
| Front axle (x, y) | 1.490, 0.349 | 1.455, 0.344 | 1.442, 0.348 | 1.475, 0.347 | 1.440, 0.343 |
| Caster / trail (mm) | 28.5° / 111 | 27.0° / 102 | 28.5° / 115 | 27.78° / 111 | 27.25° / 109 |
| Steering axis at ground (x) | 1.601 | 1.557 | 1.557 | 1.586 | 1.549 |
| Total fork offset (mm, derived) | 69.1 | 65.3 | 64.8 | 63.5 | 60.1 |
| Swingarm pivot (x, y) | 0.529, 0.441 (photo ±15 mm) | 0.486, 0.500 (ILL ±25) | 0.510, 0.408 (photo ±25) | 0.512, 0.460 (ILL ±25-40) | 0.543, 0.430 (est ±30) |
| Swingarm length | 0.542 | 0.514 | 0.517 | 0.526 | 0.55 (est) |
| Shock eye-to-eye | 0.456 (AM) | **unknown** | **unknown** (≈0.35 est) | ≈0.43 (est) | ≈0.335 (est) |
| Crank centre (x, y) | ≈0.82, 0.40 (est) | ≈0.70, 0.48 (est) | ≈0.80, 0.435 (est) | 0.667, 0.531 (**re-measure, E2**) | ≈0.70, 0.44 (est) |
| Cylinder tilt | not printed (ortho) | 15° OEM | 15° OEM | 13° OEM | ≈15° (est) |
| Chain / front disc / rear disc / exhaust side | L / L / R / R | L / L / R / R | L / L / R / R + L (twin) | **L / L / R / R** (E1 corrected) | L / L / R / R |
| Engine family generator | Suzuki DR (own) | Honda RFVC air (shared) | Honda RFVC air (shared) | Honda RFVC liquid (own) | Yamaha 2KF (own) |
| Special assemblies | oil cooler, twin plugs, low-seat option | dry sump in the frame down tube, EVAP (CA) | full fairing / cowl, twin silencers, rear drum (US) vs disc (EU) | radiators, water pump, aluminium frame + bolt-on subframe, lighting kits | separate oil tank, Teikei twin-choke carb, gold Daido rims |

Bike-specific risks:
- **DR650SE**: cylinder tilt and crank position are not documented. Fit them to the CGI ortho (2400 px, ±0.6%) and the SM 3-6 engine-mount figure. The 2022+ head (11100-32E30) is unresolved; model the 1996-2021 head and flag it.
- **XR650L**: the shock length is missing. Derive it from the OM18 illustration with ±10 mm and mark it estimated, or wait for an aftermarket shock listing. Rim widths are low confidence.
- **NX650**: the 1990+ part numbers (tank, cowls, seat, swingarm, shock) depend on decision E3. The fork OD (41) is unverified. Model the rear brake both ways (option slot).
- **XR650R**: apply E1 and E2 first. Rear axle 16 vs 18 mm (C1): model 18 mm per the fiche nut and washer, and flag it. Ignore the 93.5 N/mm shock rate (C2).
- **XT600**: do not start the GLB build until a calibrated 2KF side view exists. Until then, improve the JS module using the OEM anchors only: wheelbase, caster, trail, wheels, discs, seat height and ground clearance.

## 8. Research follow-ups that unblock modelling (ordered by modelling value)

These need a session with web-search budget. Every verification pass hit the exhausted shared limit.

1. **Owner measurements** (forums: DRRiders, ThumperTalk, XR650R.co.uk, xt600.de, dominator.de, ADVrider): pivot-to-axle, shock eye-to-eye, triple-clamp offset, fork-leg spacing, header OD, crankcase width. One thread per bike would turn most `estimated` hard points into `owner-measured`.
2. **Aftermarket data sheets with lengths**:
   - shocks: Race Tech, Works, Cogent, YSS, Hyperpro (eye-to-eye for the XR650L, NX650, XT600, XR650R);
   - triple clamps (offset);
   - pistons and rods: ProX, Wiseco, Hot Rods (rod c-c for the XR650R, DR650, XT600);
   - exhausts (header OD).
3. **XT600 2KF calibrated side view**: a period brochure or press photo, or the Yamaha 2KF-MG1 microfiche or 2KF-ME1 manual.
4. **NX650 252-page EN SM on club-honda.eu** (lead from `_x-com`) and the EU addenda (1990 / 1997).
5. **XR650L 2024 colour code**, and a 2007+ fiche via a reachable mirror.
6. Paid options, only if the user agrees: the-blueprints DR650S 4-view (≈€24), XR650L side (€16), the US XR650R SM 61MBN00, the DR650 2010+ SM.

## 9. Milestones and rough effort (agent-days, sequential; parallel bike agents shorten this)

| Milestone | Content | Effort |
|---|---|---|
| M0 | Stage 0 (errata, catalogue converter, parameter tables, bindings skeleton, standard parts) + tooling | 3-4 |
| P | Pilot: DR650SE front wheel + brake → GLB → adapter in the app; XR650R front wheel from the same generator | 2-3 |
| M1 | DR650SE rolling chassis (steps 3-6) | 5-7 |
| M2 | DR650SE engine exterior + internals with `pose()` | 6-8 |
| M3 | DR650SE complete: bodywork, exhaust, electrical, fasteners, variants and options | 5-7 |
| M4 | XR650L (reuses the chassis generators; builds the RFVC air engine) | 10-14 |
| M5 | NX650 (reuses the RFVC engine; fairing, twin exhaust) | 7-10 |
| M6 | XR650R (own engine, radiators, aluminium frame) | 10-14 |
| M7 | XT600 2KF (after the side-view data) | 10-14 |
| M8 | Performance pass (instancing, BatchedMesh, LOD, BVH picking), CI checks, configurator UI on the catalogue JSON | 4-6 |

Each milestone is accepted only when every applicable §6 check passes, or has an explicit waiver tied to a gap listed in `INDEX.md` §10.
