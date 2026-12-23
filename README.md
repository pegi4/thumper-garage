# Thumper Garage

A browser workshop and riding game with 13 playable motorcycles. Choose an enduro, a Tomos two-stroke, a supermoto or a road bike.

| # | Bike | Version modelled |
|---|---|---|
| 1 | **Honda XR650R** | 2000–2007 RE01. 649 cc, liquid-cooled, aluminium frame, kick start only |
| 2 | **Honda XR650L** | Current model (1993 to present). 644 cc air-cooled RFVC, electric start, white with black rims |
| 3 | **Yamaha XT600** | 1987–89 type 2KF. 595 cc, dual-stage carb, kick only, white/red with gold rims |
| 4 | **Suzuki DR650SE** | 1996 to present (2025–27 data). 644 cc air/oil-cooled, electric start |
| 5 | **Honda NX650 Dominator** | 1988–89 RD02. 644 cc RFVC, twin exhaust ports and twin silencers, electric start |
| 6 | **Tomos APN 6** | Early 1981–c. 1986 red/black, 18-inch wheels, 6 V points ignition. 49 cc fan-cooled two-stroke, kick start, 4-speed manual (1-N-2-3-4) |
| 7 | **Tomos Automatic A35** | 1990s black high-rise. 49 cc air-cooled reed-valve two-stroke, kick start, N/D two-speed automatic with centrifugal clutches |
| 8 | **Husqvarna SM 610 i.e.** | 2008–09, 576 cc liquid-cooled four-stroke single, electronic fuel injection, electric start, six-speed gearbox and 17-inch wheels |
| 9 | **Aprilia SX 125 4T** | 2021 Euro 5 KT, Red Raceway and Rally Tribute. 124.2 cc DOHC single, electric start, six-speed gearbox, 17-inch wheels and front-only ABS |
| 10 | **Husqvarna Vitpilen 401** | 2020–23, 373 cc single, clip-ons and spoked wheels. Open `?bike=vit401g1` |
| 11 | **Yamaha FZ6-S Fazer S1** | 2005 5VX6, 600 cc inline-four, full-power version. Open `?bike=fz6` |
| 12 | **Husqvarna Vitpilen 401 Gen 2** | 2024 EU, 399 cc single, cast wheels and under-engine exhaust. Open `?bike=vit401g2` |
| 13 | **BMW F 900 XR** | 2020 K84, 895 cc parallel twin with a 270° crank. Open `?bike=f900xr` |

Press **B** in the garage to open the full picker. The 399 cc Vitpilen opens in [Midnight](research/husqvarna-vitpilen401/GEN2-REFERENCE.md). Add `&color=1` for catalogue white. The SM 610 has [Road](research/husqvarna-sm610ie/PHOTO-TRIMS.md) and Track versions at `?bike=sm610&color=2` and `?bike=sm610&color=3`. These three photo-based finishes reproduce visible equipment. Their exact model years and exhaust internals are unconfirmed.

Inspect individual assemblies, separate them in Exploded view or use X-ray to watch the crank, piston and gearbox move. The four-strokes also show valve motion. The same engine speed drives the audio. Wheelbase, steering geometry, suspension and mass affect the ride.

The default bike models and engine sounds run procedurally in the browser with [Three.js](https://threejs.org) and Vite. The optional DR650SE reconstruction loads separate model files.

The [portable models](research/PORTABLE-MODELS.md) cover eight bikes and four extra finishes. Each build has a GLB and a standalone HTML inspector with a short recording from the game. Use the main garage for live throttle, drivetrain and riding controls.

The [published demo](https://pegi4.github.io/thumper-garage/) and [Engine Lab](https://pegi4.github.io/thumper-garage/tools/engine-lab.html) can lag this local checkout. Use the local build below to try new work.

> Independent fan project. Honda, Yamaha, Suzuki, BMW, Tomos, Husqvarna and Aprilia have no affiliation with this project. Model names and factory colours belong to their owners. The research notes record the sources and estimates behind the models. The public snapshot excludes the scanned manuals. Exhaust options marked “virtual” are simulated designs.

## Running it

```bash
npm install
npm run dev          # → http://127.0.0.1:5173/
npm run build        # production build into dist/
npm run preview      # serve dist/ on http://127.0.0.1:4173/
```

Use a browser with WebGL2. AudioWorklet on HTTPS or localhost gives you the physical engine model. The game also includes a lighter Classic sound mode. Tap or press a key to unlock audio.

On a phone, open the garage in portrait with both side panels closed. **Kick start** or **Start** turns the engine on. In neutral, hold **Rev** and release to return to idle. Rotate to landscape to ride. Open a specific bike by adding `?bike=tomos_apn6`, `?bike=tomos_a35`, `?bike=sm610` or `?bike=sx125` to the garage URL.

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
  - Slow motion (¼, 1/10, 1/50), a crank-angle slider to turn the engine by hand, and a cycle phase indicator.
    Four-strokes show power, exhaust, intake and compression, while the two-strokes show power, exhaust open,
    transfer open and compression.
  - Tachometer. The animation and sound come from the same engine simulation (torque curve, inertia, idle governor,
    rev limiter).
  - **Sound** section: exhaust and intake for this bike (stock, every catalogued aftermarket system, and clearly
    marked *virtual* sound-sim archetypes such as the Akrapovič-style cans), an **A/B** pair you flip with `A`,
    where you listen from (behind, side, rider, front, onboard, at the outlet), the sound engine (physical model or
    the classic synth), a live PV loop / cylinder-pressure / exhaust-pipe view, and a link to the Engine Lab with
    the same bike and exhaust. The crank and piston you see, and the valves on the four-strokes, are locked to the crank
    angle you hear.
  - **Record a clip** in the Sound panel. Choose **Start recording**, rev or run through the gears, then stop or let
    the 20-second timer finish. Use **Play** to listen and **Save WAV** to keep the stereo mix. Recording requires
    AudioWorklet. The microphone stays off and the clip stays on your device.
    The [offline listening demo](research/sounds/GARAGE-AUDITION.md) captures eight simulated engines with synchronized gear, speed and RPM readouts.
- Press **P** to open the **Spec sheet**. Select **Sources** to see where measurements come from and which are estimates. **Drawing sheet** shows each side of the fitted bike with its model dimensions and reference values. Switch between millimetres and inches or save the drawing as a standalone SVG. The drawing is illustrative. It includes a rendered plate and vector annotations.
- **Colour schemes** vary by bike. Use the swatches next to its name when several finishes are available.

**Configurator** (the *Configure* button next to Garage / Exploded / Ride, or `C`)
- Paint (the factory schemes, with the OEM colour codes from the parts catalogue), rim finish, tyres (real ISO sizes,
  road / MX / 50-50 / 80-20 treads where available), exhaust (stock, real slip-ons and full systems, plus marked *virtual* references such as
  an Akrapovič-style can where no real one exists for the bike), intake (sound only) and accessories (handguards,
  bash plate, rack, bigger tank).
- Put a second exhaust in slot B and press `A` to compare them while the engine is running. The **Exhaust** tab
  includes **Start** and **Rev**. Sound-only references retain the stock 3D exhaust. Other choices can replace the can,
  change the headers or use the same outer shell with a different simulated internal layout.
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
- **Engine and drivetrain:** the same engine simulation as the garage drives the bike's gearbox, with a 5-speed box
  on the big enduros, six speeds on the supermotos and road bikes, four speeds on the APN 6, and the A35's N/D automatic with two centrifugal
  clutches that change near 19 km/h. Clutch slip, auto-clutch (on by default) and stalls are modelled on the manual bikes.
- **Chassis:**
  - Suspension with real travel and progressive springs, tyre slip with a friction circle, countersteer leaning.
  - Wheelies, stoppies, rear-wheel lock and skids, jumps with in-air body pitch.
  - Crashes and automatic respawn; press `R` to respawn onto the trail.
- The model's own rig animates while riding: steering, fork travel, swingarm and shock/linkage, wheels, chain, the engine
  internals and the levers.
- **Cameras:** chase, helmet (first person), trackside, free orbit.
- **HUD** shows the instruments, gear, surface, trip and mini-map. Select Dashboard on the SM 610 or SX 125 for a digital speed display with a segmented tachometer. The SX 125 handlebar display uses the same units.
- **Sound:** the physical engine model with your chosen exhaust (`Y` flips the garage A/B pair while riding); the
  listener follows the camera (chase = behind, helmet = rider, trackside / orbit = side, with distance and doppler
  on trackside); tyre and surface noise per surface, helmet wind, landing thuds and skids. Gear changes are heard
  through the engine itself (the ignition cut and the rev drop), with no added click.
- **Autopilot** (`F8`) follows the course. The [full loop test](tools/a35-trail-test.mjs) checks that the demo rider keeps moving on all 13 motorcycles with `--fleet`.

**Sound** (synthesized in an AudioWorklet, not recorded)
- **Engine firing:** one firing every two crank revolutions on the four-strokes, or every crank revolution on the
  two-strokes, with cycle-to-cycle variation so idle has the typical big-single lope or two-stroke buzz.
- **Exhaust:** blowdown pulses and a header resonance that changes as the pipe heats up, through a silencer.
  The NX650 has two pipes panned left and right.
- **Intake:** airbox honk. The XT600's second carb barrel opens past half throttle.
- **Mechanical noise:** valve tick and cam-chain whirr on the four-strokes, cooling-fan whirr on the APN 6, gear whine
  from the real ratios, and clutch rattle in neutral.
- Engine transients depend on the ignition and fuelling model. The Tomos magnetos have no electronic cut. Shifting has no added click.
- **Starting and stopping:** kick-start or starter-motor sequences, run-down at shutdown.
- Each bike's voice is tuned from its spec data (bore and stroke, cooling, exhaust layout, starter, idle and redline).

## Controls

### Garage and exploded view

| Key / mouse | Action |
|---|---|
| Drag · right-drag (or Shift-drag) · wheel | orbit · pan · zoom |
| Click · double-click | select part · fly to part |
| `1`–`9`, `0` · `B` | switch among the first ten bikes · full bike picker |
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

**Forest road.** The *Ride* menu also opens a second place: a narrow wet road through a dense wood, seen from inside the helmet, in rain or low sun. It loads about 20 MB (9 MB on a phone), and only when you choose it. The keys are the same. The bike follows the road and slows for bends by itself until you set *Riding help* to *Steering* or *Off* in the `Esc` menu. There is free riding and one timed run round the 2.9 km loop with your own best time. On the clock you steer and brake yourself, with a little help on the bars unless *Riding help* is *Off*, and a fall costs 5 s. The Honda XR650R and the Tomos APN 6 have the cockpit this view needs; other bikes will follow. A link such as `?ride=forest&bike=xr650r&mood=sun` opens it with one *Ride* button (`mood` is `rain` or `sun`).

**On a phone**, tap **Ride**, then **Free Ride**. Hold **Gas** with your right thumb and steer with your left. Slide the Gas thumb up to lean forward or down to lean back. Slide to the original position to centre the rider. Tap **+** and **−** to shift. **Brake** slows the bike, **Reset** returns it to the trail, and **View** cycles cameras. Tap **Ⅱ** to pause, change settings or return to the garage. Touch controls stay anchored across orientation changes, and landscape leaves more of the trail visible. In the garage, **Parts** and **Engine / info** open one panel at a time. In narrow portrait with both side panels closed, a quick engine strip offers Start, Kick start or Stop and hold-to-rev. Rev only works in neutral.

On the Automatic A35, the touch shift and clutch controls are hidden or disabled, manual shift and clutch inputs are ignored in ride, and its garage panel offers N/D only. The stored gearbox setting does not change its automatic operation.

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
  chained tricks build a combo multiplier. Match the landing slope and settle onto both wheels for the clean bonus.
  A nose-high or nose-low message shows which way to adjust on the next jump.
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
- **Gearbox:** Assisted (you shift; it steps in only when you are clearly stuck) · Manual · Automatic. The Automatic A35 always uses its own N/D automatic.
- **Also:** auto-clutch · camera · HUD (Game, Dashboard, Minimal, Off) · km/h or mph · volume · time-trial laps ·
  ghost · control hints.

**Sound.** Ride mode uses the same physical engine model as the garage, synced to the crank and the gearbox. The
exhaust you picked in the configurator (or the garage A/B pair) carries into the ride, and `Y` (pad D-pad ↑)
flips A/B while you ride. The listener follows the camera. On the Automatic A35, shift, neutral and clutch controls are disabled or ignored.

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
| `M` · `1`–`9`, `0` | — | mute · switch among the first ten bikes (the ride restarts on the new bike) |
| `F8` | — | autopilot (demo / dev: rides the loop by itself) |

### URL parameters

`?bike=xt600&mode=explode&explode=1&view=iso` and the like open the app straight into a state. The full list is in
`ARCHITECTURE.md`: `bike`, `mode`, `view`, `explode`, `groups`, `part`, `crank`, `rpm`, `xray`, `color`, `t`, `cam`,
`ui`, `tab`, `shot`, `quality` (low, medium or high), plus `cfg` (configurator build code), `config=1` / `cfgtab=exhaust` (open the configurator). Registered `bike` IDs include `xr650r`, `xr650l`, `xt600`, `dr650se`, `nx650`, `tomos_apn6`, `tomos_a35` and `sm610`. The URL updates as you use the app, so you can bookmark or share a view.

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
- **Tomos APN 6 (early 1981–c. 1986):**
  - **Sources.** The APN 6 technical instructions, 1986 factory leaflet, APN 4 owner manual and APN 6 parts catalogue.
    They give the 1,180 mm wheelbase, 60 mm suspension travel, 38 × 43 mm bore and stroke, 2.50-18 tyres and 6 V points ignition.
  - **Modelled.** 101 selectable assemblies. Early red frame with black tank, saddle and side covers, fan-cooled two-stroke,
    four-speed foot shift (1-N-2-3-4), pressed-steel frame and 105 mm drums. The 12/34 gearing, 570 mm rolling diameter,
    four internal ratio pairs and several geometry values are estimates, and the shift and kick lever side is unconfirmed.
    See the [early APN 6 model notes and limits](research/tomos/apn/PROCEDURAL-MODEL.md).
- **Tomos Automatic A35 (1990s):**
  - **Sources.** The A35 S/L/SL parts fiche, WM-A35 workshop manual and black high-rise reference photos.
  - **Modelled.** 99 selectable assemblies. Black pressed-steel open frame with high bars and split saddle, reed-valve
    two-stroke, N/D two-speed automatic with two centrifugal clutches changing near 19 km/h, 16-inch cast wheels and 90 mm drums.
    Gear spacing, internal clearances, clutch shoe expansion, some geometry and trim colours are estimates. The black
    high-bar model follows one photographed machine. See the
    [Automatic A35 model notes and limits](research/tomos/automatic_a3/PROCEDURAL-MODEL.md).
- **Husqvarna SM 610 i.e. (2008–09)** uses the [factory references and dimension estimates](research/husqvarna-sm610ie/MODELING-SHEET.md)
  for a 1,485 mm wheelbase, 17-inch wheels, front and rear disc brakes, and two headers leading to one left-hand silencer.
  Its 161 base assemblies include six moving gear pairs and a separate cam-drive cover. In addition to two base paint
  schemes and seven exhaust settings, Road and Track change fitted equipment. Track has 155 selectable assemblies.
  Valve timing, the rev limiter and some internal dimensions are estimates.
  See the [mounting and clearance checks](research/husqvarna-sm610ie/ASSEMBLY.md). The [road and workshop results](research/husqvarna-sm610ie/RIDE-TESTS.md) describe the simulated performance.
- **Aprilia SX 125 4T (2021)** has 189 selectable assemblies, an animated twin-cam head and six selectable gear pairs.
  The workshop starts with the Euro 5 silencer. The nine alternative exhaust sounds keep the factory mesh.
  The [assembly checks](research/aprilia-sx125/ASSEMBLY.md) cover suspension travel, cable routing and the known height discrepancy.
  See the [powertrain results](research/aprilia-sx125/POWERTRAIN.md) for the front anti-lock simulation and its limits.
- **Husqvarna Vitpilen 401** has two separate engines and chassis. The [373 cc assembly](research/husqvarna-vitpilen401/ASSEMBLY.md)
  has 189 selections. The [399 cc version](research/husqvarna-vitpilen401/GEN2-REFERENCE.md) has 195, including
  the under-engine exhaust. The Midnight panels have no confirmed factory colour code.
- **Yamaha FZ6-S Fazer** has 199 selections. See the [gearbox and engine checks](research/yamaha-fz6-fazer/POWERTRAIN.md)
  and the [sound notes](research/yamaha-fz6-fazer/AUDIO.md) for the 2005 inline-four and twin outlets.
- **BMW F 900 XR** has 215 selections. Its [engine model](research/bmw-f900xr/POWERTRAIN.md) uses alternating
  270° and 450° firing intervals. The [audio study](research/sounds/F900XR-CONTROL.md) identifies four unresolved calibration checks.

On the four-stroke bikes, valve timing counts from firing TDC, with both valves closed at crank 0° and overlap at 360°.
This matches the engine simulation and the sound. The two-strokes use crank-angle port timing.

## Honest limitations

- **The models are procedural, not factory CAD.** Every part is generated in code from published dimensions, spec
  data, owner-manual drawings and reference photos. Proportions, layouts and mechanisms are faithful. Exact surface
  shapes, small brackets, wiring and fasteners are approximations, and some internal dimensions (conrod length, valve
  sizes, gear tooth counts) are educated estimates.
- **Sound calibration.** The physical model synthesizes the engine from its dimensions, controls and exhaust layout.
  It can differ from a real recording with a specific microphone, state of tune or load. Compare the voices in the
  [Engine Lab](tools/engine-lab.html).
- **Tomos reference fit.** The early APN 6 has estimated internal gear counts,
  rod length, rake, trail and some dimensions, and its assembled rest envelope measures 1,767 mm long against the
  published 1,820 mm. The [overhang measurements](research/tomos/apn/ENVELOPE.md) identify the rear mudguard and front tyre as the limits.
  The A35's trim, gear spacing, internal clearances, clutch shoe expansion and some suspension
  geometry are visual or family estimates. Full details and test limits are in the
  [APN 6 model notes](research/tomos/apn/PROCEDURAL-MODEL.md) and [A35 model notes](research/tomos/automatic_a3/PROCEDURAL-MODEL.md).
- **Ride physics.** The performance figures below are outputs of the simulation.
  - The enduro tests cover acceleration and top speed. Run `node tools/sim-test.mjs` to check them.
    The [A35 load study](research/tomos/automatic_a3/LOAD-TESTS.md) separates earlier A3 data from the simulated A35 results.
  - Tyre, suspension-damping and rider models are simplified. Wheelies need body lean or a clutch pop, and the
    rider figure is generic.
- **The trail world is stylised** and shared by all bikes.
- **Performance.** Phones and devices reporting at most four logical cores or 4 GB of device memory start on low graphics. Try `?quality=low` on a slower computer or `?quality=high` to request full detail. Low reduces pixel density, shadow detail, vegetation distance and ground tessellation. The viewer can still lower resolution under load.
- **Heat and battery.** The menu in the garage and the ride settings have a **Picture** choice, remembered between visits. *Balanced* (default) draws about 60 pictures a second on any screen, 30 for the turntable, an idling engine in the garage and ride menus, and at most 4.2 million pixels in the garage or 2.8 million on the trail. *Cool* draws 30 to 45 with fewer pixels. *Best looking* uses every effect at full screen resolution. A still garage draws nothing. `node tools/perf/heat-bench.mjs <build> <output>` measures the load; see `src/core/frame-pace.js` for the numbers.
- **Loading the trail.** The garage starts preparing the trail in the background on supported devices. Entering Ride immediately can still take several seconds.

### Performance checks

Open [Ride performance](tools/device-check.html) from the running site on a phone or laptop.
Choose the motorcycle, graphics level and duration, then tap **Start test**. The selected bike
follows the trail automatically, and `?bike=tomos_a35` or another registered `bike` ID preselects it.
Keep the tab visible and hold the device in the same orientation. The results
include ride entry time, distance, overall frame times, the first and final 10 seconds, and an audio continuity check.
The audio check counts silent gaps of at least 10 ms in the game mix before speaker output. It reports when audio
is unavailable. The test stops if the bike gets stuck. **Copy results** copies the summary or selects it for manual copying.
Results stay on the device until you share them.

The garage prepares textures, terrain and scenery in workers on supported devices. Add `?preload=0` to skip this step.
If workers cannot load, the same generators run on the main thread. Low graphics in Ride mode
skips enclosed engine meshes and distant rocks. The collision layout stays the same, and returning
to the garage restores part visibility. Add `&internals=1` to a low-quality URL to inspect the difference.

Run these separately with Chrome on the development machine. The benchmark records the garage and an XR650R acceleration run with fourfold CPU slowdown. It saves frame intervals, draw calls, triangle counts, world generation timings and screenshots. CPU throttling leaves the host GPU in use.

```sh
node tools/mobile-world-test.mjs
node tools/terrain-test.mjs
node tools/ride-detail-test.mjs
node tools/ride-prep-test.mjs
node tools/mobile-layout-test.mjs
SECONDS_RIDING=600 node tools/mobile-soak.mjs build/mobile-soak
node tools/mobile-bench.mjs build/mobile-profile
DESKTOP=1 node tools/mobile-bench.mjs build/laptop-profile
TOUCH=1 CPU=2 node tools/mobile-bench.mjs build/mobile-touch
```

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
tools/tomos-apn6-geometry-test.mjs,
tools/tomos-a35-geometry-test.mjs         Tomos geometry, rig and picking metadata checks
tools/sm610-*-test.mjs                   Husqvarna geometry, voice, powertrain and workshop checks
tools/workflows/                         Local bike review and optional Claude Code export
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
     `swingarm`, `rearWheel`, `engine`, plus the animated nodes such as `crank`, `piston` and `conrod`, and on
     four-strokes `cams`, `intakeValves` and `exhaustValves`.
   - Register parts with `model.addPart({ id, name, group, object, parent, explode, info })`.
   - Fill `model.geometry` and `model.engineParams`, set `model.onPose` for bike-specific motion (linkage, chain,
     levers…), and return `model.finalize()`.
   - Build parts with `src/core/primitives.js` (see `tools/gallery.html`) and materials from `src/core/materials.js`.
   - `src/bikes/_placeholder.js` is a minimal working example.
3. **Register:** add the bike to `src/bikes/registry.js`. The bike picker, the number keys (up to ten bikes) and
   `?bike=<id>` pick it up from there.
4. **Check it:**
   - Run `node tools/shot.mjs --out /tmp/shots "bike=<id>&view=side" "bike=<id>&mode=explode&explode=1&view=iso" "bike=<id>&view=engine&xray=1&crank=90" "bike=<id>&mode=ride&t=6"`.
     It prints console errors and `window.__report`, which warns about parts without descriptions or explode vectors
     and about missing rig nodes.
   - Then run `node tools/e2e-test.mjs --bikes <id>`.

## License

MIT, see [LICENSE](LICENSE). This covers the code, generated models and our own research notes; it does not cover third-party
trademarks or the factory documents cited in `research/`.

The ride world uses CC0 photo textures from ambientCG and Poly Haven ([sources](src/sim/world/assets/CREDITS.md)). The rider is
built over a CC0 base body by Blender Studio ([source](research/RIDER.md)). The build lists the licences of bundled packages in `licenses.md`.

## Development

[Local checkpoints and credit checks](research/DEVELOPMENT.md) · [Early APN 6 model](research/tomos/apn/PROCEDURAL-MODEL.md) · [Automatic A35 model](research/tomos/automatic_a3/PROCEDURAL-MODEL.md) · [Startup measurements](research/STARTUP.md) · [Motocross handling notes](research/MOTOCROSS-GAMEPLAY.md) · [Roadmap](ROADMAP.md)

Run `npm run check` for the offline checks and build. After reviewing and staging a milestone,
`npm run checkpoint -- "Describe the milestone"` runs those checks and creates a local commit with automatic publication disabled.

The [development history](https://pegi4.github.io/thumper-garage/model-history.html) lets you filter milestones by model and role. A shared change can have separate implementation, testing, review and integration credits. Run `npm run models` to build an offline report for the current Git history. See [model attribution](research/DEVELOPMENT.md#model-attribution) for the format and the scope of the historical credits.
Use `CHECKPOINT_STAGED=1` to test the staged build during parallel development. The [bike review](tools/workflows/README.md)
can resume after interruptions. Use `npm run credits` to read the OpenRouter account balance. The game needs no API key.

Run `node tools/tomos-apn6-geometry-test.mjs` and `node tools/tomos-a35-geometry-test.mjs` for the two-stroke geometry
and rig checks. For mobile measurements set `BIKE` to a registered id such as `tomos_apn6` or `tomos_a35`, for example
`BIKE=tomos_apn6 TOUCH=1 node tools/mobile-bench.mjs build/apn-touch` or
`BIKE=tomos_a35 CPU=4 node tools/mobile-soak.mjs build/a35-soak`. On a phone, choose the motorcycle on
`tools/device-check.html` or preselect it with `?bike=tomos_a35`, and results stay on the device until you choose to
copy them.
