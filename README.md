# Thumper Garage

A browser 3D workshop and riding simulator for five big single-cylinder four-stroke enduros:

| # | Bike | Version modelled |
|---|---|---|
| 1 | **Honda XR650R** | 2000–2007 RE01. 649 cc, liquid-cooled, aluminium frame, kick start only |
| 2 | **Honda XR650L** | Current model (1993 to present). 644 cc air-cooled RFVC, electric start, white with black rims |
| 3 | **Yamaha XT600** | 1987–89 type 2KF. 595 cc, dual-stage carb, kick only, white/red with gold rims |
| 4 | **Suzuki DR650SE** | 1996 to present (2025–27 data). 644 cc air/oil-cooled, electric start |
| 5 | **Honda NX650 Dominator** | 1988–89 RD02. 644 cc RFVC, twin exhaust ports and twin silencers, electric start |

Each bike is a full-size model in metres. Every major part is a separate object you can name, pick and explode, including the
engine internals (crank, conrod, piston, cams, valves, clutch, gearbox, balancer, oil pump…). The crank, piston and valve train
move with a live engine simulation that also drives a synthesized single-cylinder engine sound. The same engine and the
bike's own geometry (wheelbase, rake, trail, travel, mass) feed a physics-based ride simulator on an open trail map.

Everything is plain JavaScript ES modules on [three.js](https://threejs.org) 0.187, built with Vite. Nothing is
downloaded at runtime: all geometry, textures and sound are generated procedurally in the browser.

**Live demo:** https://pegi4.github.io/thumper-garage/ (desktop Chrome/Edge/Firefox; click once to enable sound). The Engine Lab is at
[`tools/engine-lab.html`](https://pegi4.github.io/thumper-garage/tools/engine-lab.html).

> Fan project, not affiliated with or endorsed by Honda, Yamaha or Suzuki. Model names and factory colour names belong to
> their owners. Dimensions and part numbers were taken from publicly available factory documents and are cited per number
> in `research/`; the scanned diagrams and manual pages themselves are not redistributed in this repository. Aftermarket
> exhausts marked "virtual" are not real products.

## Running it

```bash
npm install
npm run dev          # → http://127.0.0.1:5173/
npm run build        # production build into dist/
npm run preview      # serve dist/ on http://127.0.0.1:4173/
```

You need a desktop browser with WebGL2 and AudioWorklet support (current Chrome, Edge, Firefox or Safari). A real GPU is
strongly recommended, because each bike is about 0.7–0.8 M triangles. Sound starts after your first click or key press,
as browser autoplay rules require.

## Features

**Garage (studio)**
- Turntable studio with a reflective floor, contact shadows and HDR lighting. View presets: right, left, front, rear,
  top, ¾, engine close-up and cockpit.
- **Parts tree** with search, grouped into 14 systems (frame, engine, drivetrain, fuel, exhaust, cooling,
  electrical, front and rear suspension, wheels, brakes, controls, bodywork, hardware).
- **Picking:**
  - Hover shows the part's name; click selects it and opens the **inspector** (description, material,
    mass, key spec, what it is mounted on); double-click flies the camera to it.
  - Isolate a part or a whole group, either ghosting or hiding everything else.
- **X-ray:** cases, covers, tank, shrouds and side panels turn see-through, so you can watch the internals run.
- **Engine panel:**
  - Start/stop (kick or electric, as on the real bike), hold-to-rev, blip.
  - Slow motion (¼, 1/10, 1/50), a crank-angle slider to turn the engine by hand, and a 4-stroke phase indicator
    (power, exhaust, intake, compression).
  - Tachometer. The animation and sound come from the same engine simulation (torque curve, inertia, idle governor,
    rev limiter).
  - **Sound** section: exhaust and intake for this bike (stock, every catalogued aftermarket system, and clearly
    marked *virtual* sound-sim archetypes such as the Akrapovič-style cans), an **A/B** pair you flip with `A`,
    where you listen from (behind, side, rider, front, onboard, at the outlet), the sound engine (physical model or
    the classic synth), a live PV loop / cylinder-pressure / exhaust-pipe view, and a link to the Engine Lab with
    the same bike and exhaust. The crank, piston and valves you see are locked to the crank angle you hear.
- **Spec sheet:** full technical data per bike with a torque/power chart, colour schemes and the sources used.
- **Colour schemes:** 2–6 period-correct schemes per bike (the swatches next to the bike name).

**Configurator** (the *Configure* button next to Garage / Exploded / Ride, or `C`)
- Paint (the factory schemes, with the OEM colour codes from the parts catalogue), rim finish, tyres (real ISO sizes,
  MX / 50-50 / 80-20 treads), exhaust (stock, real slip-ons and full systems, plus marked *virtual* references such as
  an Akrapovič-style can where no real one exists for the bike), intake (sound only) and accessories (handguards,
  bash plate, rack, bigger tank).
- Every exhaust is built in 3D from its catalogue geometry and changes the engine sound at the same time. Put one in
  slot B and press A ⇄ B (or `A`) to hear and see the swap instantly; the engine Start / hold-to-rev buttons are in the
  Exhaust tab, so you can listen while you pick.
- Parts list with OEM part numbers and the aftermarket items; saved builds; a share link (`?cfg=…`). The bike remembers
  its last build. The build carries into the exploded view (aftermarket parts explode too) and into Ride (you ride and
  hear what you built).

**Exploded view**
- The bike comes apart like a workshop-manual exploded diagram:
  - Bodywork lifts off.
  - Wheels slide out.
  - The engine drops, and its internals spread along the cylinder and crank axes.
- Explode amount slider. Per-group explode toggles in the parts tree. Callout labels per group that you can click.

**Ride simulator**
- A procedurally generated valley, seeded so it is the same every time. It has a carved ~2.7 km dirt-trail loop and a
  gravel road crossing it.
  - Trail features: berms, whoops, two tabletops, a step-up, a rock garden, log crossings and puddles.
  - Surroundings: trees, boulders and a mountain backdrop, with fog and a sky with sun shadows.
  - Dirt, grass, gravel, rock and mud each have their own grip and rolling resistance.
- **Engine and drivetrain:** the same engine simulation as the garage, driving a real 5-speed gearbox with the bike's
  published primary, gear and final-drive ratios. Clutch slip, auto-clutch (on by default) and stalls are modelled.
- **Chassis:**
  - Suspension with real travel and progressive springs, tyre slip with a friction circle, countersteer leaning.
  - Wheelies, stoppies, rear-wheel lock and skids, jumps with in-air body pitch.
  - Crashes and automatic respawn; press `R` to respawn onto the trail.
- The model's own rig animates while riding: steering, fork travel, swingarm and shock/linkage, wheels, chain, the engine
  internals and the levers.
- **Cameras:** chase, helmet (first person), trackside, free orbit.
- **HUD:** tachometer, speedometer or enduro computer, gear, surface, trip, mini-map, control lamps.
- **Sound:** the physical engine model with your chosen exhaust (`Y` flips the garage A/B pair while riding); the
  listener follows the camera (chase = behind, helmet = rider, trackside / orbit = side, with distance and doppler
  on trackside); tyre and surface noise per surface, helmet wind, landing thuds and skids. Gear changes are heard
  through the engine itself (the ignition cut and the rev drop), with no added click.
- **Autopilot** (`F8`) that rides the loop by itself.

**Sound** (synthesized in an AudioWorklet, not recorded)
- **Engine firing:** one firing every two crank revolutions, with cycle-to-cycle variation, so idle has the typical big-single
  lope.
- **Exhaust:** blowdown pulses and a header resonance that changes as the pipe heats up, through a silencer.
  The NX650 has two pipes panned left and right.
- **Intake:** airbox honk. The XT600's second carb barrel opens past half throttle.
- **Mechanical noise:** valve tick, cam-chain whirr, gear whine from the real ratios, clutch rattle in neutral.
- **Transients:** decel pops, limiter stutter, accelerator-pump bark.
- **Starting and stopping:** kick-start or starter-motor sequences, run-down at shutdown.
- Each bike's voice is tuned from its spec data (bore and stroke, cooling, exhaust layout, starter, idle and redline).

## Controls

### Garage and exploded view

| Key / mouse | Action |
|---|---|
| Drag · right-drag (or Shift-drag) · wheel | orbit · pan · zoom |
| Click · double-click | select part · fly to part |
| `1`–`5` · `B` | switch bike · bike picker |
| `G` · `E` · `R` | garage · exploded view · ride |
| `V` / `Shift-V` | next / previous camera view |
| `F` | frame the selected part or the whole bike |
| `T` | turntable |
| `X` | x-ray |
| `I` / `Shift-I` | isolate the selected part / its group |
| `H` | ghost ↔ hide the non-isolated parts |
| `Esc` | clear the selection and isolation |
| `/` | search parts |
| `L` | callout labels |
| `[` `]` | explode less / more |
| `S` | start / stop the engine |
| `Space` (hold) | rev |
| `Q` | blip |
| `A` | exhaust A/B toggle (3D exhaust follows) |
| `C` | configurator |
| `,` `.` | slow motion |
| `M` | mute |
| `P` | spec sheet |
| `Tab` | hide / show the side panels |
| `?` | help |

### Ride mode — how to play

**Getting going.** Press `R` in the garage (or click *Ride*). The mode board comes up over the running world, but it
never blocks you: hold `W` (or RT on a pad) and you ride off straight away in Free Ride. The engine starts by
itself (on Sim you start it with `Enter`). To pick a mode instead, press `Tab` (or use the pad D-pad) and choose with the
arrows and `Enter`. `Esc` (pad Start) pauses at any time; the pause menu has Resume, Restart, the modes, the bike
picker, exhaust A/B, Settings and Garage.

**Modes**
- **Free Ride:** the whole valley at your own pace (trail loop, hill climb, jump park). Nothing is timed.
- **Time Trial:** laps of the trail through every checkpoint in order. You race the ghost of your best lap and get
  medal times.
- **Stunt Challenge:** 90 s in the jump park. Wheelies, stoppies, big air and clean landings score points, and
  chained tricks build a combo multiplier.
- **Hill Climb:** a sprint up the climb section to the summit flag, against the clock.

**Riding tips**
- Steering is "point and go": hold `A` / `D` and the bike leans and turns at once; let go and it stands up again.
  Short taps make small line corrections. The bike leans by itself, so countersteering is handled for you.
- Shift with `E` / `Q` (Shift also shifts up). The flashing gear indicator and the engine note tell you when:
  shift up as the revs flatten, shift down before a tight bend. `Q` never goes below 1st; `N` selects neutral.
- `S` brakes hard (front plus linked rear on Easy) and `Space` is the rear brake. To back away from a tree or a
  wall, stop and hold `S`; the bike paddles backwards.
- Off the trail, through grass or into a tree, just keep riding: on Easy, obstacles knock you sideways instead of
  crashing you. If you are stuck or upside down, tap `R` (at speed on the trail, hold it for a moment) to respawn
  on the trail. Hold `R` for 0.8 s to restart the run.
- Over logs and jumps, lean back with `I` (in the air, `↑` / `↓` pitch the bike). `I` plus throttle in 1st makes
  a wheelie.

**Settings** (pause → Settings, saved in the browser)
- **Riding assists:**
  - *Easy* (default): instant yaw-first steering, generous grip, linked brakes with ABS, no falls from steering
    or braking, props bump you aside, and the gearbox steps in if you sit on the limiter or lug the engine.
  - *Normal:* the real grip table, a head-on tree hit at speed crashes you, and more slide.
  - *Sim:* the physical rider and roll controller, raw contact, no auto-clutch, and you can fall if you
    overdo it.
- **Gearbox:** Assisted (you shift; it steps in only when you are clearly stuck) · Manual · Automatic.
- **Also:** auto-clutch · camera · HUD (Game, Dashboard, Minimal, Off) · km/h or mph · volume · time-trial laps ·
  ghost · control hints.

**Sound.** Ride mode uses the same physical engine model as the garage, synced to the crank and the gearbox. The
exhaust you picked in the configurator (or the garage A/B pair) carries into the ride, and `Y` (pad D-pad ↑)
flips A/B while you ride. The listener follows the camera.

| Keyboard | Gamepad (standard mapping) | Action |
|---|---|---|
| `W` / `↑` | RT (analog) | throttle |
| `S` / `↓` | LT (analog) | brake (hold at a standstill: back up) |
| `Space` | B | rear brake |
| `A` `D` / `←` `→` | left stick | steer and lean |
| `E` (or `Shift`) · `Q` | RB · LB | gear up · gear down |
| `N` | — | neutral (from 1st or 2nd) |
| `X` | X | clutch lever (with auto-clutch off) |
| `I` / `K` (`↑` / `↓` in the air) | right stick Y | body back / forward |
| `B` (hold) | R3 | look back |
| `C` | Y | camera: chase → helmet → trackside → orbit |
| `Y` | D-pad ↑ | exhaust A/B |
| — | D-pad ← → | sound listener position |
| `R` (at speed: hold) · hold `R` 0.8 s | hold D-pad ↓ · hold View | respawn on the trail · restart the run |
| `Enter` | hold A | start the engine; stop it (hold `Enter` while moving; A works only near a standstill) |
| `Esc` / `P` | Start | pause menu |
| `T` | — | auto-clutch on / off |
| `L` · `H` · `V` | — | headlight · HUD on / off · rider on / off |
| `F1` / `?` | — | show / hide the controls |
| `G` | — | back to the garage |
| `M` · `1`–`5` | — | mute · switch bike (the ride restarts on the new bike) |
| `F8` | — | autopilot (demo / dev: rides the loop by itself) |

### URL parameters

`?bike=xt600&mode=explode&explode=1&view=iso` and the like open the app straight into a state. The full list is in
`ARCHITECTURE.md`: `bike`, `mode`, `view`, `explode`, `groups`, `part`, `crank`, `rpm`, `xray`, `color`, `t`, `cam`,
`ui`, `tab`, `shot`, plus `cfg` (configurator build code), `config=1` / `cfgtab=exhaust` (open the configurator). The URL updates as you use the app, so you can bookmark or share a view.

## The bikes — what was modelled and where the numbers come from

All engineering data lives in `src/data/specs.js`. Each bike has a `sources` list (shown as links in the spec sheet) and an
`estimated` list that marks every value that is an informed estimate rather than a published figure.

- **Honda XR650R (2000–07):**
  - **Sources:** the 2000 Honda factory service manual and Honda's 2004–05 US spec sheets. They give geometry,
    weights, valve timing, the 42 mm Keihin PE carb, 13° cylinder tilt, all gear ratios (primary 71/43, 14/48 sprockets).
  - **Modelled:** aluminium twin-spar frame (the downtube holds the engine oil), twin radiators behind the shrouds,
    water-jacketed cylinder with no fins, kick start only, Pro-Link rear, aluminium silencer, two colour schemes.
- **Honda XR650L (current):**
  - **Sources:** Honda's 2024 spec sheet and the owner's manual, which give the gear ratios. Proportions were checked
    against the owner's-manual side drawing.
  - **Modelled:** RFVC head with two exhaust ports and twin header pipes, steel frame used as the oil tank, perforated
    heat guard, four colour schemes from the current white/black-rim bike back to the 1990s red one.
- **Yamaha XT600 2KF (1987–89):**
  - **Sources:** identified from the reference photos (UK "F" plate, rear disc, 18-inch rear, kick only).
  - **Gearbox estimates:** internal ratios come from the TT600R manual (same engine family). The 15/45 sprockets are
    from owner reports. Both are marked as estimates.
  - **Modelled:** two-barrel Teikei register carb, red frame with its bash-plate cradle, gold rims, small headlight
    fairing.
- **Suzuki DR650SE (2025–27 data):**
  - **Sources:** mechanical data from the 1996–2009 shop manual (still current: primary 61/28, rake 28°30′, trail
    111 mm). The current Suzuki pages give the 166 kg curb weight and 290/240 mm discs.
  - **Modelled:** oil cooler, the U-shaped bronze header behind a louvred shield, six colour schemes.
- **Honda NX650 Dominator RD02 (1988–89):**
  - **Sources:** 32 kW at 6,000 rpm, 15/45 sprockets from the JT catalogue.
  - **Gearbox estimates:** gear ratios are based on the XR650L, with 2nd and 5th marked as estimates.
  - **Modelled:** RFVC twin-port engine with two silencers, blue frame, frame-mounted fairing, Pro-Link rear with a
    rising-rate linkage solved through full travel, European rear disc, three colour schemes.

On every bike, valve timing counts from firing TDC: at crank 0° both valves are closed, and they overlap at 360°.
This matches the engine simulation and the sound.

## Honest limitations

- **The models are procedural, not factory CAD.** Every part is generated in code from published dimensions, spec
  data, owner-manual drawings and reference photos. Proportions, layouts and mechanisms are faithful. Exact surface
  shapes, small brackets, wiring and fasteners are approximations, and some internal dimensions (conrod length, valve
  sizes, gear tooth counts) are educated estimates.
- **The sound is synthesized, not recorded.** The engine is modelled with physics-inspired DSP and tuned against
  spectra and published character. It sounds like a big single, but no synthesizer is a recording of *that* bike.
  `tools/audio-demo.html` lets you audition all five bikes on their own.
- **The ride physics is a real-time model, not a validated vehicle simulator.**
  - Performance figures come out realistic: 0–100 km/h in about 5.3 s (XR650R) to 7.2 s (DR650SE), top speeds within
    about 5% of spec; run `node tools/sim-test.mjs` to check.
  - Tyre, suspension-damping and rider models are simplified. Wheelies need body lean or a clutch pop, and the
    rider figure is generic.
- **The trail world is stylised** and shared by all bikes.
- **Performance:** about 0.7–0.8 M triangles and 450–550 draw calls per bike. Integrated GPUs manage the garage
  fine; the ride mode with shadows wants a discrete GPU or a recent Apple/Intel iGPU. On a slow GPU the viewer
  automatically drops the floor reflection and the pixel ratio.

## Project layout

```
index.html, src/main.js, src/styles.css   app shell: modes, panels, shortcuts, URL state
src/core/bike-model.js                    BikeModel contract: parts, rig, explode, pose(), engine kinematics
src/core/primitives.js                    parametric mechanical-part library (wheels, sprockets, engines, forks…)
src/core/materials.js                     shared PBR materials
src/core/viewer.js, explode.js, picking.js studio viewer, explode controller, picking / x-ray styling
src/ui/*                                  parts tree, inspector, spec sheet, engine panel, labels, overlays, configurator panel
src/config/*, src/core/aftermarket/*      configurator: option data, slot runtime, parametric aftermarket parts
src/bikes/<id>.js (+ src/bikes/<id>/)      one detailed model per bike
src/data/specs.js                         technical data, colours, sources, estimates
src/audio/*                               EngineSound + AudioWorklet synth + per-bike voices
src/sim/*                                 EngineSim, ride physics, world, ride camera, HUD, rider, effects
tools/shot.mjs                            headless screenshot + console-error harness
tools/e2e-test.mjs                        end-to-end UI test (clicks / keys through garage, explode, ride, bike switching,
                                          and the configurator on every bike: --only config)
tools/config-test.mjs, config-review.mjs  configurator unit tests; close-up review stills of fitted exhausts
tools/sim-test.mjs, tools/audio-test.mjs  physics and audio test benches
tools/gallery.html, tools/audio-demo.html primitive gallery, sound audition page
```

`ARCHITECTURE.md` is the source of truth for the contracts between these modules.

## Adding a bike

1. **Specs:** add an entry to `SPECS` in `src/data/specs.js` following the schema in `ARCHITECTURE.md`. Include the
   engine torque curve, gear ratios, chassis geometry, colours, `sources` and `estimated`. The engine sim, sound voice,
   spec sheet and ride physics read everything from here.
2. **Model:** create `src/bikes/<id>.js` that default-exports `{ id, build({ THREE, specs, colorIndex }) }`.
   - `build` creates a `BikeModel` and builds the rig nodes with `model.node()`: `steer`, `forkSlider`, `frontWheel`,
     `swingarm`, `rearWheel`, `engine`, plus `crank`, `piston`, `conrod`, `cams`, `intakeValves` and `exhaustValves`
     for the engine animation.
   - Register parts with `model.addPart({ id, name, group, object, parent, explode, info })`.
   - Fill `model.geometry` and `model.engineParams`, set `model.onPose` for bike-specific motion (linkage, chain,
     levers…), and return `model.finalize()`.
   - Build parts with `src/core/primitives.js` (see `tools/gallery.html`) and materials from `src/core/materials.js`.
   - `src/bikes/_placeholder.js` is a minimal working example.
3. **Register:** add the bike to `src/bikes/registry.js`. The bike picker, the `1`–`5` keys (first five bikes) and
   `?bike=<id>` pick it up from there.
4. **Check it:**
   - Run `node tools/shot.mjs --out /tmp/shots "bike=<id>&view=side" "bike=<id>&mode=explode&explode=1&view=iso" "bike=<id>&view=engine&xray=1&crank=90" "bike=<id>&mode=ride&t=6"`.
     It prints console errors and `window.__report`, which warns about parts without descriptions or explode vectors
     and about missing rig nodes.
   - Then run `node tools/e2e-test.mjs --bikes <id>`.

## License

MIT, see [LICENSE](LICENSE). This covers the code, generated models and our own research notes; it does not cover third-party
trademarks or the factory documents cited in `research/`.
