# Thumper Garage — architecture & contracts

A browser 3D simulator of five big single-cylinder four-stroke enduros:
Honda **XR650R**, Honda **XR650L**, Yamaha **XT600** (late-80s white/red, gold rims),
Suzuki **DR650SE**, Honda **NX650 Dominator**.

Features: detailed parametric 3D model of every bike with every major part as a
separate, named, pickable object (engine internals included), exploded view,
part inspector + spec sheet, live engine animation (crank/piston/rod/cams/valves)
synced to a synthesized single-cylinder engine sound, and a ride simulator.

Stack: Vite + three.js (ES modules, `import * as THREE from 'three'`, addons from
`three/addons/...`). No other runtime dependencies. Plain JavaScript (no TS).
Run: `npm run dev` → http://127.0.0.1:5173/

## Directory map & ownership

| Path | Owner | Purpose |
|---|---|---|
| `src/core/bike-model.js` | contract (stable) | `BikeModel`, `GROUPS`, rig, explode, pose(), engine kinematics |
| `src/core/materials.js` | contract (stable, additive changes ok) | shared PBR materials `M.*`, `paint()`, `plastic()`, `powder()`, `decal()` |
| `src/core/primitives.js` | primitives agent | parametric mechanical-part geometry library (see below) |
| `src/core/viewer.js`, `src/core/explode.js`, `src/core/picking.js`, `src/ui/*`, `src/main.js`, `index.html`, `src/styles.css` | core agent | app shell, studio viewer, modes, UI |
| `src/data/specs.js` | specs agent | real technical data for all five bikes |
| `src/audio/*` | audio agent | WebAudio engine sound + SFX |
| `src/sim/*` | sim agent | engine sim, ride physics, world, ride camera, HUD |
| `src/bikes/<id>.js` (+ optional `src/bikes/<id>/` helpers) | one bike agent each | detailed model build |
| `src/bikes/registry.js` | contract | bike list + lazy loaders |
| `src/config/*`, `src/core/aftermarket/*`, `src/ui/configurator.{js,css}` | configurator agent | build configurator: option data, slots runtime, aftermarket 3D generators, panel (see “Configurator & slots”) |
| `tools/shot.mjs` | contract | headless screenshot + console-error harness |
| `reference/*.png` | — | reference photos from the user (`xr650_*` = XR650L mostly, `xt600_*`, `dr650se_*`, `nx650_*`) |

Agents must not edit files owned by someone else except where stated. If you
need a change in another area, make the smallest additive change and note it
in your final report.

## Coordinate system (all modules)
metres; **+X forward, +Y up, +Z = rider's right**. Ground y = 0. Rear axle x = 0,
front axle x = wheelbase, centre plane z = 0. Chain/sprockets on the LEFT (−Z).
Rotating parts spin about local Z. Forward wheel roll = negative rotation about Z.

## BikeModel contract (`src/core/bike-model.js` — read the file, it is the source of truth)
A bike module default-exports `{ id, build({ THREE, specs }) }` and `build` returns
`model.finalize()`d `BikeModel`.

* `model.node(name, parent, position)` creates pivot groups. **Rig nodes are plain
  Groups; never register a rig node itself as a part — parent parts to them.**
* Required rig: `steer` (origin on the steering axis, local +Y = axis up, i.e.
  `steer.rotation.z = rakeRad`), `forkSlider` (child of steer), `frontWheel`
  (child of forkSlider at axle), `swingarm` (origin at pivot), `rearWheel`
  (child of swingarm at axle), `engine` (group with the whole engine unit).
* Engine animation rig (strongly wanted): `crank`, `piston` (origin at wrist pin at
  TDC), `conrod` (origin at big end, rod along local +Y), `cams[]`, `intakeValves[]`,
  `exhaustValves[]`, plus `model.engineParams` (crankCenter, cylinderAxis, stroke,
  rodLength, valve lifts, timing) all in engine-group space. `pose()` does the
  slider-crank maths for you; set the crank at TDC when building.
* `model.onPose = (state, model) => {}` for bike-specific animation: rear shock /
  linkage, chain run, kickstarter, levers, throttle, clutch basket, gearbox,
  balancer, speedo needle, primary gears (use `state.crankAngle`).
* `model.addPart({ id, name, group, object, parent, explode:[x,y,z], explodeDelay, info:{desc, material, massKg, spec} })`.
  `group` ∈ `GROUPS` keys: frame, engine, drivetrain, fuel, exhaust, cooling,
  electrical, front, rear, wheels, brakes, controls, bodywork, hardware.
  `explode` is in bike-root space at full explode. Design explode vectors so the
  exploded bike reads like a workshop-manual exploded diagram: bodywork lifts up
  and out, wheels slide fore/aft, engine drops down and out, engine internals
  spread along the cylinder axis / crank axis, left & right parts move to their
  sides. Use `explodeDelay` to stage (outer parts first, internals last).
* Fill `model.geometry` completely (wheelbase, wheel radii, axles, pivot, rake,
  trail, travel, seat/peg/grip/light/exhaust points, massKg, comHeight).

## Specs schema (`src/data/specs.js`)
```js
export const SPECS = { [id]: {
  id, name, maker, years, variant, // variant = exact model/year modelled
  engine: { type, displacement_cc, bore_mm, stroke_mm, compression, valves, valvetrain,
            cooling: 'air'|'air-oil'|'liquid', fuel_system, carb, ignition,
            starter: 'kick'|'electric'|'electric+kick', power_hp, power_rpm, torque_nm, torque_rpm,
            idle_rpm, redline_rpm, limiter_rpm, conrod_mm, cylinder_tilt_deg, balancer: bool,
            valve_lift_in_mm, valve_lift_ex_mm, oil_system: 'dry-sump'|'wet-sump',
            torque_curve: [[rpm, nm], ...]  // full-throttle estimate from idle to limiter
          },
  transmission: { gears, primary_ratio, ratios: [...], final_drive: { front, rear }, clutch, chain },
  chassis: { frame, rake_deg, trail_mm, wheelbase_mm, seat_height_mm, ground_clearance_mm,
             dry_weight_kg, wet_weight_kg, fuel_l, length_mm, width_mm, height_mm, top_speed_kmh },
  suspension: { front: { type, dia_mm, travel_mm, adjust }, rear: { type, travel_mm, linkage: bool, adjust } },
  wheels: { front_tire, rear_tire, front_rim, rear_rim, spokes_front, spokes_rear },
  brakes: { front: { type, disc_mm, pistons }, rear: { type, disc_mm|drum_mm, pistons } },
  electrical: { headlight, battery, generator_w },
  colors: [{ name, primary: '#hex', secondary: '#hex', accent: '#hex', frame: '#hex', rims: '#hex', seat: '#hex' }],
  sound: { notes, exhaust: 'single'|'dual', muffler, intake_notes },
  modelNotes: '... visual identification features for the 3D modeller ...',
  sources: [ 'url', ... ], estimated: [ 'engine.conrod_mm', ... ] // fields that are estimates
}};
export const specsFor = (id) => SPECS[id];
```

## Engine sim (`src/sim/engine-sim.js`) — shared by garage “rev” and ride mode
```js
export class EngineSim {
  constructor(specs)            // SPECS[id]
  running; rpm; crankAngle;     // crankAngle = accumulated radians (feeds BikeModel state.crankAngle)
  throttle; starting;           // starting = cranking in progress
  start()                       // begins kick/electric start sequence (~0.6–1.5 s), then idles
  stop()
  step(dt, { throttle, loadTorque = 0, clutch = 1, extraInertia = 0 }) → { rpm, torque, fired }
  torqueAt(rpm, throttle)       // Nm at crank
}
```

## Audio (`src/audio/engine-sound.js`)
```js
export class EngineSound {
  constructor()                 // no AudioContext until unlock()
  async unlock()                // call from a user gesture
  setBike(id, specs)            // per-bike voice (bore/stroke, exhaust/muffler character, idle lope)
  playStart(kind)               // 'kick' | 'electric' — starter/kick SFX
  playStop()
  update({ rpm, throttle, load, gear, clutch, speed, running, limiter }) // every frame
  sfx(name)                     // 'shift', 'neutral', 'clutch', 'land', 'skid', 'backfire', 'horn', 'kill'
  setVolume(v); setMuted(b)
}
```

### Physical engine sound (`src/audio/physical/index.js`, drop-in for `EngineSound`)
Physics model (design: `research/sounds/SYNTH-DESIGN.md`): 0-D cylinder per audio sample + 1-D exhaust/intake
waveguides compiled from exhaust geometry (`src/audio/exhausts.js`, generated from `research/sounds/EXHAUSTS.json`).
Same API as `EngineSound` plus:
```js
setExhaust(optionId, { instant, knobs:{ discs, packing, insert, sparkArrestor } })  // crossfaded A/B swap
setIntake(optionId); setListener('rear'|'side'|'rider'|'front'|'onboard'|'exhaust')
setPhysicsParams({ jetting, ignOffset, ccv, popScale, mechGain, noiseGain, lashScale, flywheel })
setMode('follow'|'free')   // follow: EngineSim owns mean rpm (default); free: model's own crank ODE (Engine Lab)
getCrank()                 // { theta, deg (0..720), omega, rpm, cycle } — audio clock is master; use for crank/piston/valves
getVisualState()           // frame (p, T, V, lifts, pipe pressure profiles), cycle (720×1° p/ṁ/T), strobe, geometry
exhaustOptions(bike), intakeOptions(bike)   // ids, names, brand, status (virtual = not a real product), provenance
```
Loudness is calibrated (one master gain, no per-bike trims): a louder exhaust is louder. Limiter: in `free` mode the
model cuts at its limiter and re-fires 180 rpm lower; in `follow` mode it cuts exactly while the physics' `limiter`
flag is set (no latch: EngineSim decides which cycles are cut — build/topspeed-sound/FIX.md). EngineSim's limiter is the bike's CDI
(`src/sim/params.js` `CDI`): a deterministic per-cycle spark cut from the last revolution's period — regular fire-k / cut-1
in gear, fire-1 / cut-2..3 in neutral, plus a skip-1-in-N soft band on the digital units (DR650SE, NX650). `limiter` = this
cycle is cut; `limiterActive` = a cut in the last 0.25 s (HUD lamp, haptics, gear assist); `fires` / `cuts` count cycles. Lab: `tools/engine-lab.html`;
tests `node tools/engine-lab-test.mjs`; WAVs `node tools/engine-lab-render.mjs`; recording comparison `tools/engine-lab.compare.mjs`.
**Sound Compare** (`tools/sound-compare.html` + `.js`, linked from the Engine Lab, shipped on Pages): each card pairs a
short CC0 / CC BY excerpt (`public/sound-refs/*.ogg` + `refs.json`, built by `python3 -I tools/sound-compare-refs.py`:
licence-checked, ≤ 15 s, attribution line, rpm trace derived from the recording) with the live model driven along the
same trace (`tools/sound-compare-drive.js` `renderClip()` = `compileConfig` + `createEngine` in follow mode, in a module
worker; throttle = base + gain · d(rpm)/dt). Both clips are matched to −20 LUFS (BS.1770-4 integrated, one common peak
guard), played sample-synchronously so Switch flips real ↔ model at the same instant; a live panel runs the AudioWorklet
at the card's setup (rpm / throttle sliders or the recorded trace). Blind A/B/X trials (crypto RNG order, X = A or B,
real pick + 1–5 realism per clip) are stored in `localStorage['thumperGarage.soundCompare.results.v1']` and exported as
JSON (`summary` per card + every trial with the model setup and a render hash). Test: `node tools/sound-compare-test.mjs`.

#### Multi-cylinder engines and exhaust networks (`src/audio/physical/multicyl.js`, `networks.js`)
Design: `research/sounds/MULTI-CYLINDER-DESIGN.md`. `createEngine(fs, seed, cfg)` picks the class: a single-cylinder
config with a catalogue exhaust runs the **unchanged** `PhysicalEngine` (model.js, bit-identical renders); a config with
`engine.cylinders > 1` or a graph exhaust/intake (`exhaust.graph`) runs `MultiEngine extends PhysicalEngine`. The
worklet, `index.js` (main-thread shadow / fallback models) and `tools/engine-lab-render.mjs` all go through
`createEngine`, and swap the class when the bike or exhaust needs the other one (`engineMatches(eng, cfg)`).
- **Cylinders**: N ≤ 6 copies of the calibrated single-cylinder physics (struct of arrays) on one crank,
  θᵢ = θ − φᵢ from `engine.firing` (deg, cylinder 1 = 0), Σ gas + inertia torque, friction × N·Vd, per-cylinder
  events (spark, IVC, EVO, cycle end), per-cylinder CCV RNG, seeded static trims `engine.trims {ve, afr, ign, burn}`
  (× `setPhysicsParams({trimScale})`, 0 = perfectly matched cylinders). EFI bikes (`fuel:'efi'`): closed-loop AFR
  14.6 → 13.0 at WOT, overrun fuel cut, throttle bodies per cylinder (`throttle.bodies`, ride-by-wire lag).
- **Quality tiers** `setQuality('high'|'low'|'verylow')` (index.js, worklet message `{type:'quality', q}`, Engine Lab
  select): `high` all cylinders physical; `low` ⌈N/2⌉ physical (N ≤ 2: all); `verylow` one physical cylinder. Cloned
  cylinders replay their master's port flows / p / T from 0.5° crank-angle tables with a per-cycle gain
  (static VE trim + CCV), so firing combs and the exhaust network stay exact; only the cylinder ODE is saved.
  For N ≥ 3 the `verylow` cylinder is the second in firing order (an inline-4's inner one; cloning an outer cylinder
  overstated the idle k12/k16 by 5 dB, MC5).
- **N ≥ 3 fast path** (`MultiEngine.fast`, the inline-4's CPU budget): analytic-slope port Newtons with a 1 ppm early
  exit (`mcOflD`), Woschni every 8 samples, table sine in the slap term. Not bit-identical to the exact path, so the
  singles and twins never take it. Exact for every N: inlined event crossings, event-only modal banks (clutch / lever /
  thump) skipped while exactly silent.
- **Network spec** (`exhaust.graph` / `intake.graph`, built by `networks.js` `GraphBuilder`; old `{paths}` configs are
  converted by `pathsToNet` / `intakeToNet` and run the same arithmetic as `Chain`):
  ```js
  { graph:1, ports:[{cyl, share}], outlets:[{d, src /*0|1 exhaust A/B, 2 intake*/}],
    nodes:[{type:'kl'|'volume', V?, Kin?, Kout?}],
    branches:[{ segs:[{L,d,role,…}], junc:[{type:'kl'|'orifice'|'screen'|'volume'|'catalyst', …}],
                start:{port|node}, end:{node|outlet}, popJ?, balance?, muffler0? }],
    routes?: [port…] /* drawn in the Engine Lab */, meta:{ name, optionId, virtual, … } }
  ```
  n-port nodes are Kelly–Lochbaum junctions with per-end Borda–Carnot loss (`kl`) or a compliant volume (`volume`,
  collectors / boxes); `catalyst` is a 2-port Δp = R·Q + M·dQ/dt (laminar monolith). Several outlets radiate
  separately to the listener (src 0/1). Gas temperatures follow mean-flow mixing in topological order.
- **Engine schema** additions (`bikes.js`, comment block at the top): `cylinders`, `firing[]`, `exPortsPerCyl`,
  `fuel`, `throttle{type, bores[]}`, `trims`, `exhaustPairing` ('14-23' | '12-34' for the FZ6 4-2-1), `cal.fmep0`,
  `soundOnly`. Sound-only bikes live in `LAB_ENGINES` (`f900xr`, `fz6`, `sx125`, `sm610`; `engineDef(id)`,
  `LAB_ENGINE_IDS`); `BIKE_IDS` (the app's bike list) is unchanged. Their exhaust/intake options come from
  `networks.js` (`stock`, `decat`, `slipon` [VIRTUAL archetype], `straight`) through the usual
  `exhaustOptions/buildExhaust` of `src/audio/exhausts.js`.
- **Viz**: frame `[46]` = N, `[47]` = quality index, `[48..53]` per-cylinder pressure, `[54..59]` per-cylinder IMEP;
  cycle buffer `[10]` = N, `[11..14]` per-cylinder IMEP; `describe()` adds `cylinders, firing, quality, network`.
- **Tools**: `node tools/engine-lab-render.mjs --bikes lab [--quality verylow]`; firing fingerprints
  `node tools/engine-lab-orders.mjs fz6 --rpm 1300` (cycle orders, odd/even, non-firing/firing; `--ideal --net symmetric
  --src exhaust` for the ideal comb); tests MC0–MC6 + B1 multi-cylinder cases in `tools/engine-lab-test.mjs`.

#### Two-stroke engines (`src/audio/physical/twostroke.js`, `networks-2t.js`)
Design: `research/tomos/sounds/TWO-STROKE-DESIGN.md`. An engine def with `type:'2T'` (or `cycle:2`) makes
`createEngine` return `TwoStrokeEngine extends PhysicalEngine`: one 360° cycle (0.25° tables), three control volumes
(cylinder · crankcase pump V_cc = V_cc0 − A_p·x · pipes), piston-port areas from the factory port map
(`ports.ex/tr/in {dur, width, height, cd}`, timing height h = S − x(180 − dur/2)), reed petal ODE in series with the
piston window / piston-port skirt / rotary disc, implicit transfer orifice + duct lag, purity scavenging
(`scav {ns, sc}`, short circuit → afterfire HC), burned fraction → 2T misfire rule (`misfire {xr0, kr, …}`) so
part-load 4-stroking emerges, magneto (mm BTDC) or CDI curve, Livengood-Wu knock + cavity mode, sub-steps ×2/×3
above 9000 / 14,000 rpm, torque = (imep − pmep − fmep)·Vd/2π. Exhaust and intake run on `Net` graphs: stock baffled
silencers and expansion chambers compiled from geometric PARTS (`compileParts`: 25 mm staircase cones with lossless
steps + junction `coneK` diffuser loss; `chamberFromRules` from the TF-EXP rules; `tunedLength`), per-spec `tDecay`
(T(x) decay length), `shock`, `shell.modes` (sheet ring). Bikes: `LAB_ENGINES` `tomos_a35`, `tomos_apn6`,
`tomos_d7`. `describe()` gives two revolutions (720°) with `twoStroke:true, firingsPer720:2`. Tests: T2 in
`tools/engine-lab-test.mjs` (+ B1/B4 cases); renders `node tools/engine-lab-render.mjs --bikes tomos_a35,tomos_d7`.

Artifact fixes (REALISM-OVERHAUL A1–A8, `research/tomos/sounds/REALISM-OVERHAUL.md` §9, TWO-STROKE-DESIGN §7.4–§7.5,
§8.8, §10): **no ignition cut** unless the def asks for one: `ign.limiter: 'none' | 'soft' | 'hard'` (default `'none'` for
`type:'magneto'` and `system:'battery'`, `'hard'` only for another CDI), the rpm signs off on breathing, friction and the
misfire rule, plus a random contact-breaker float / coil-dwell skip per revolution above `ign.floatRpm` (default 11 500
magneto / 12 300 battery, span `ign.floatSpan` 1000; host `c.limiter` adds 0.3; `stats.floatSkips`). `engine.limiter`
stays a host number (gauges, sim), not a spark cut; a kit's `limiter` moves `floatRpm` to max(11 500, limiter − 500).
**Shock read**: equal-area box read (`lineBoxMean` in `model.js`, inlined in `t2ShockRead`), read advance ≤ 2
samples/sample, straight pipe parts split into ≤ 0.10 m segments (`networks-2t.js` `SEG_MAX`, loss shared by `segLoss`).
**Contact pulses**: slap, ring/port ticks and reed impacts are half-sine pulses in short rings (`_pulse`), τ₀ 0.25 ms
slap / 0.1 ms tick / 0.3 ms reed, per bike `cal.slapTauMs` / `cal.tickTauMs`; knock drives its cavity mode through a
0.1 ms raised cosine. **Idle-air trim** runs only unloaded (neutral or clutch pulled; the automatic only with clutch 1
open), within 0.6–1.6 × `cal.abyp`, and resets on `configure()` and on a kick / start from stopped. **Noise**: eight
xorshift streams per engine (`t2s`: port jet, tail jet, hiss, judder, mech, wind L/R, events); the shared `nzT`/`nzI`
table of the 4T is not touched by a 2T render. Detectors: `tools/artifact-detect.mjs` (D1 phase-locked and D2
phase-free sparks, D3 steps, D8 fire/no-fire line, D9 HF statistics); tests: ART in `tools/engine-lab-test.mjs`
(offline + live worklet capture in the Engine Lab).

Realism core (REALISM-OVERHAUL C1–C8, §10; TWO-STROKE-DESIGN §7.6, §8.9, §9.1, §10; SYNTH-DESIGN §9.5), all inside
`twostroke.js`: **C1** per-revolution AR(1) draws of short circuit, displacement exponent, transfer C_d, fuel λ, spark
angle and turbulence (`_c1Draw`, `cal.c1 = 0` off); **C2–C4** flow noise injected into the `Net` graph (port blow-down
jet at the exhaust port, dipoles at every orifice / screen junction, outlet jet), each unit-RMS Strouhal band noise
(`_svfBN`) with a 0-D turbulence state (`_tke`), `cal.kPJ / kSH / kPD / kOJ`; **C5** Poisson bearing train
(`cal.brgGain`), gear transmission-error AM, fan broadband ∝ N^2.75; **C6** two-circuit slide carb + wall film (`_carb`,
`afrFilm`, `cal.filmX / filmTau / pilotDp`); **C7** ground image per source / ear, ISO air absorption, a 4-line FDN for
early reflections and `event({type:'env', name:'street'|'garage'|'field'|'anechoic'})` (default street). Fifteen noise
streams (`T2_NS`; the 15th is the road wander, realism-fix-1; 16–18 hand, slide, facades, realism-fix-2). Tests: RC in `tools/engine-lab-test.mjs`; harness, scores and listening set in
`build/sound-realism/core/`.

Realism fixes (realism-fix-1, REALISM-OVERHAUL §11; TWO-STROKE-DESIGN §7.3, §7.5, §7.6, §9.1, §10): logistic misfire
dilution limit (`misfire.xr50 / w`) and homogeneous purity after an unburned charge; contact-breaker BOUNCE above
`ign.floatRpm` (late, scattered spark `T2_FLOAT_RET`, rare skips); pilot-jet law with Δp₀ / choke, slow laminar burn
at a shut slide (`cal.burnLam`), settled-only idle trim, accessory drag (`fan.drag6k`, `cal.accDrag6k`); the bearing
train drives 8 diffuse low-Q resonators (`brgB`, `_configureDiffuse`) at a load-change-modulated rate; a compliant
driveline (crank ⇄ spring-damper ⇄ vehicle, `T2_DL_*`) and road wander in follow mode (stream 14, `T2_NS` 15); C4 outlet
jet on the TKE state; a partially coherent ground image (coherent below f_c from the source extent `T2_GND_SIGH`, the
rest through per-ear all-pass diffusers). Work files: `build/sound-realism/realism-fix-1/`.

Realism fixes 2 (realism-fix-2, REALISM-OVERHAUL §12; TWO-STROKE-DESIGN §7.7–§7.9, §8.7, §10; CALIBRATION §20): afterfire
ignition kernel (`igK`: a header pocket is lit by the last FIRED blow-down's gas, T_ig relaxes to the wall with τ_g 0.07 s;
no more pops after the kill switch); hand on the grip (0.5–5 Hz, σ 1.5 %, `T2_HAND_*`, stream 15) and slide flutter
(per-revolution AR(1) on the throat area, `T2_SLIDE_*`, stream 16); (a bearing impact-velocity law was tried and
dropped, §7.9: it made single rattle impacts click); listener: phase-aligned coherent ground image (two one-poles
read ahead by their group delay), finite-impedance grass ground for 'field' (Delany–Bazley + spherical-wave Q via the
Faddeeva function → 128-tap FIR per path, `_groundFir`), two-pole air absorption (a rear crankcase shade, `T2_REAR_SHADE`,
is coded but off: it unmasked exhaust pulse-front sparks), and two street FACADE image sources per ear whose setback / strength move with the
distance ridden (`T2_FAC`, `_facUpdate`, stream 17, `T2_NS` 18). A35 `cal.accDrag6k` 0.09. model.js / multicyl.js /
networks.js untouched. Work files: `build/sound-realism/realism-fix-2/`.

Kits and options (voice-tomos): `kits-2t.js` `twoStrokeKits(bike)` → `{cyl, carb, restrict}` lists,
`applyTwoStrokeKit(engineDef, {cyl, carb, restrict})` (bore / ports / CR at the kept crankcase volume V_cc0, carb
bore, factory speed version incl. intake / exhaust restrictor orifices and sprockets; a bigger cylinder also scales the idle-air
gap `cal.abyp` by V_d'/V_d, the re-set idle screw, realism-review), `parseKit(bike, 'airsal65+sha1616+r25')`,
`kitLabel(engine)`. `compileConfig(bike, specs, {…, kit})`; live: `snd.kit = {…}` before `setBike`, or `snd.setKit(kit)`
(rebuilds the engine), `snd.kitOptions(bike)`. Tomos dealer pipes (Tecno Bullet / Cigar, Biturbo, LeoVince SiTo,
Homoet P4 / 4P, 15SLC, APN protikonus) are `OPTIONS` in `networks-2t.js` built by `chamberFromRules({…, Lt})`;
`STOCK_GEO` exports the stock pipe geometry. Automatic (`drive.type:'auto2'`, A35): `TwoStrokeEngine` runs two
centrifugal clutches (clutch 1 on the crank with a freewheel, clutch 2 on the countershaft) plus the vehicle ODE in
free mode when gear > 0; `event({type:'road', grade, brake})`; frame slots 56–62 = km/h, T1, T2, slip1, slip2, cap1,
cap2. Render scenarios `sweep` (WOT dyno sweep, "coming on the pipe") and `roll` (rolling road: auto2 through both
clutches, manual through the gearbox); CLI `--kit`.

### App sound: `SoundHub` (`src/ui/sound-hub.js`) = `window.__app.sound`
The app never talks to an engine-sound class directly. `SoundHub` implements the `EngineSound` contract and runs
**PhysicalEngineSound** by default, falling back to the classic **EngineSound** automatically (no AudioWorklet /
insecure origin, worklet load error, worklet stalled, sustained worklet CPU > 85 %, ≤ 2 CPU cores) or by choice
(engine panel → Sound → Engine, `?sound=legacy|physical`, saved in `localStorage tg.soundEngine`). It adds:
the old synth's high-passed gear-change click layered on `sfx('shift'|'neutral')` (`src/ui/sound-layers.js`; A/B
`node tools/shift-ab.mjs [--browser]`), ride ambience (tyre hum / surface noise per surface, helmet wind) from the
`surface`/`airborne`/`speed` fields of `update()`, and a spatial stage (distance gain, air absorption, propagation
delay → doppler) via `setSpatial({distance, doppler})`. Extras: `setExhaust/setIntake/setListener` (remembered per
bike), `abState()/setAB()/toggleAB()`, `getVisualState()`, `crankAngle(prevAccumulated, dt)` (BikeModel crank angle
locked to the audio clock; `crankOffsetFor(engineParams)` maps the model's firing-TDC zero onto each bike's
convention), `controls` (last update, for tests), `stats`. `update()` also takes `throttleEff` (throttle after the
shift cut / traction control — what the cylinder gets). Exhaust changes are broadcast as
`window` `'tg:sound'` events `{type:'exhaust'|'intake'|'listener'|'engine'|'ab', …}`. shot=1 never creates an AudioContext.
Ride layers (30 Hz from the full SoundFrame: `wheelspin`, `skid`, `lean`, `tyreSlip`, `waterDepth`, `scrape` besides
speed / surface / airborne; optional `airSpeed` = air past the listener for the wind, the garage rolling road sends 0) add wheelspin roost, skid / cornering / braking scrub, asphalt squeal, splash and prop scrape,
calibrated 8–25 dB under the engine (`node tools/ride-sound.mjs --scen cal --layersOnly 1`); `sfx('land')` also plays
a landing-body one-shot (`renderLandThud`). Output: per-listener trim (`LISTENER_TRIM_DB`, helmet −3 dB) → safety
compressor → soft clipper; a camera cut (spatial delay jump > 20 ms) is bridged by a 20 ms dip instead of a delay sweep.
Configurator exhaust knobs are remembered per bike + exhaust (`tg.exhaustKnobs`). Ride captures: `tools/ride-sound.mjs`
(offline through the real hub, new vs pre-overhaul `build/oldsrc`), `tools/ride-sound-live.mjs` (real-time app, output
recorded after the clipper). Pad rumble: `src/sim/feel-haptics.js` `RideHaptics` (engine heartbeat, shifts, limiter,
landings, hits; `settings.rumble` 0..1), Node test `tools/feel-sound-test.mjs`.

## Ride mode (`src/sim/ride.js`)
```js
export class RideMode {
  constructor({ viewer, sound, hudRoot })  // viewer: core Viewer (scene, camera, renderer)
  async enter(model, specs, engineSim)    // builds world, places bike, takes camera
  exit()                                   // removes world, restores garage
  update(dt)                               // physics + pose + camera + HUD + sound
}
```

## Viewer / app (core agent)
`src/core/viewer.js` exports `Viewer` with `scene`, `camera`, `renderer`, `controls`
(OrbitControls), `garage` (studio environment group), `setBike(model)`,
`onFrame(cb)`, `frameView(name)` (`side` = right side, `left`, `front`, `rear`,
`top`, `iso`, `engine` close-up, `cockpit`).

### URL parameters (used by agents for screenshots; also handy for users)
`bike=<id>` · `mode=garage|explode|ride` · `view=side|left|front|rear|top|iso|engine|cockpit` ·
`explode=0..1` · `groups=engine,fuel` (isolate) · `part=<partId>` (select & frame) ·
`crank=<deg>` (static engine pose) · `rpm=<n>` (animate engine at n rpm) · `xray=1`
(semi-transparent bodywork/cases) · `t=<seconds>` (ride: simulate N seconds with autopilot
before the shot) · `shot=1` (deterministic: no turntable, no UI animation, no audio).
Extra (core): `color=<index>` (colour scheme → `build({colorIndex})`) · `ui=0` (hide all UI chrome — clean
bike-only shots) · `ui=full` (open both side panels in shot mode; by default shot mode collapses the parts
tree) · `tab=specs|part` (right panel tab). Ride (sim): `cam=chase|helmet|trackside|orbit` (initial ride camera). Debug handle: `window.__app` (viewer, model, select(), setMode()…).
When the first frame is rendered the app sets `window.__ready = true` and
`window.__report = { bike, parts, groups:{...}, triangles, drawCalls, warnings:[...] }`.

### Screenshot harness
`node tools/shot.mjs --out <dir> "bike=xr650r&view=side" "bike=xr650r&mode=explode&explode=1&view=iso"`
Starts its own Vite server on a free port (safe to run in parallel), renders in
headless Chrome (software GL — slow but fine), saves PNGs, prints console
errors/warnings and `__report`. Exit code 1 on page errors. **Write screenshots to
your scratch dir, not the repo.** Look at the PNGs with your image Read tool.

## Configurator & slots

Paint, rims, tyres, exhaust (visual + sound), intake (sound) and accessories per bike, with a bill of materials.
Entry point for the app shell: **`initConfigurator(app, opts) → Promise<controller>`** (`src/config/index.js`).

### Files
| Path | Purpose |
|---|---|
| `src/config/data/bikes.js` | `BIKE_DATA[bike]` — paint ↔ catalogue scheme map, OEM rims/tyres (catalogue part nos.), tyre alternatives (real ISO sizes + source), stock exhaust/intake parts, accessory choices (OEM part nos. or named aftermarket product + source). `ACCESSORY_GROUPS`, `RIM_FINISHES`. |
| `src/config/options.js` | `buildOptions(bike, specs)` (paint/rims/tyres/exhaust/intake/accessories; exhaust = `audio/exhausts.js exhaustOptions()` + `visual`), `stockConfig`, `resolveConfig` |
| `src/config/state.js` | config object, `normalizeConfig`, `encodeConfig`/`decodeConfig` (`?cfg=`), saved builds (`localStorage thumper.configurator.builds.v1`), last build per bike (`loadLast`/`saveLast`, `thumper.configurator.last.v1`), `shareUrl` |
| `src/config/slots.js` | **slot runtime**: `resolveSlots(model)` (declared + inferred), `applyConfig(model, slots, resolved)`, `resetModel`, `registerRuntimePart`, `configuredExhaustOutlet(model)` (root-space outlet of the fitted can, for ride effects) |
| `src/config/parts-list.js` | `buildPartsList(cfg)` (OEM numbers from `src/data/catalog`, aftermarket brand/model/source), `schemeParts`, `partsListText` |
| `src/config/index.js` | `createConfigurator(app)` controller + `initConfigurator(app)` (controller + panel) |
| `src/config/data/shop.js`, `data/weights.js` | custom-shop choices for all 13 bikes (bars, mirrors, screens, seats, crash protection, lights, signals, grips, levers, plates, mudguards, luggage, carburettor, 17-inch wheels, stickers; `needs` / `clears` links between groups) and the weight of every part (`pub` = published, else estimate) |
| `src/config/custom.js` | custom paint data + code segments: zones, finishes, graphics, palette, race number, plate text |
| `src/config/shop.js` → `shop-kit.js` | lazy chunk (about 28 kB gzip): fitters, paint shader, ready builds. Loaded when a build needs it or the panel opens. `await loadShop()` before calling `applyConfig` directly with shop parts or custom paint |
| `src/config/shop-fit.js` | one fitter per part kind; positions are measured on the bike at rest, so the same fitter serves every bike. A handlebar leads the cables again and re-applies that after every pose in which the bike bends them itself. `FIT_ORDER` matters: wheels and tank first, stickers last |
| `src/config/presets.js` | factory colour schemes per model year (each with its research source), ready builds, seeded random build |
| `src/config/stats.js` | weight, power and sound of a build. `kg.delta` becomes `model.geometry.buildKg`, which `sim/params.js` adds to the bike's mass. Power stays at the stock figure; only published claims are quoted |
| `src/core/aftermarket/paintwork.js`, `shop-parts.js` | paint shader (one program, no extra draw calls) and the shop's part generators. Patterned paint (graphic, number, candy, patina, carbon, quilting) has its own shader and stays out of the distant ride batches; paint without a pattern is a plain finish and is packed |
| `src/core/aftermarket/visual.js` | `exhaustVisualSpec(option)` — canister shape/material/end cap/badge derived from the exhaust record |
| `src/core/aftermarket/exhaust.js` | parametric canisters (round / oval / hex; tapered, reverse cone), end caps (cone, carbon, CNC, cast, SuperTrapp disc stack), spark-arrestor screen, rivets, strap + bracket, text badge (brand text, no logos), heat-tinted header/mid-pipe/collector sweeps, bomb chamber; `buildExhaustSystem(vis, slot)` |
| `src/core/aftermarket/materials.js` | polished/brushed stainless, titanium (heat-blue vertex gradient), carbon twill, anodised alu (black/gold/silver), chrome, rim finishes, badge plates |
| `src/core/aftermarket/accessories.js` | `handguard({style:'wrap'|'open'})`, `bashPlate()`, `rearRack()` |
| `src/ui/configurator.js`, `.css` | panel: Paint · Parts · Wheels · Exhaust (A/B compare, disc knob) · Intake · Builds · Parts list; live weight/power/sound strip, undo/redo, random, share. Bottom sheet on phones |
| `tools/shop-config-test.mjs` | Node: code round trips, ready/factory/random builds, every choice fitted and removed on every bike, figures, undo/redo, cable ends at the controls with the bar turned, seats standing on the frame, plates and race numbers whole, no part left in the air (`tools/shop-float.mjs`) |
| `tools/shop-press-test.mjs`, `tools/shop-touch-test.mjs` | the first tap after typing in the shop panel counts: event orders in Node, real touches in Chrome (390 px) |
| `tools/config-clash.mjs`, `tools/config-sheet.mjs` | triangle crossings of fitted parts at rest, both locks and full travel; contact sheets of builds |
| `tools/config-test.mjs` | Node unit tests (data, part numbers vs catalogues, URL codes, parts lists, slots on all five real models, controller) |
| `tools/e2e-test.mjs --only config` | in-app end-to-end per bike through the panel (paint, rims, tyres, exhaust A/B + sound, intake, accessory, pixel diffs, explode, share link, revisit/reload, ride, reset) |
| `tools/config-review.mjs` | review stills: close-up cameras on the silencer(s)/headers for any list of `cfg` codes (GPU Chrome, one slot) |
| `tools/config-test.html` + `tools/config-harness.js` | standalone visual harness (placeholder bike + declared slot stubs, or `bike=<id>`) |

### In the app (`src/main.js`)
A **Configure** toggle sits in the mode switcher (Garage · Exploded · Ride | Configure), key **C**. The panel docks on the
left in place of the Parts list (the engine panel stays usable on the right: start, rev, exhaust A/B, listener); the
viewer's left inset follows it. It is hidden in Ride (C is the ride camera key there); Configure in Ride returns to the
garage and opens it. main.js passes an adapter (`cfgApp`): `sound` = the SoundHub (exists from boot, also in shot mode),
`setColorScheme(i)` = rebuild with keepCamera, `onModelChange` fired inside `switchBike()` right after the new model is
set up and **before** Explode/Ride are restored (so aftermarket parts explode and ride along), `beforeConfigApply` =
`styler.reset()`, `onConfigPartsChanged` → re-caches explode centres (keeping the amount), picker targets, styler mesh
map, parts tree (expanded groups kept), selection/outline, and moves `model.geometry.exhaustOutlet` to the fitted can
(`configuredExhaustOutlet`, restored on stock) for the ride's exhaust puffs and trackside sound distance. Boot reads
`?cfg=` (bike + colour scheme when the URL has none) or the bike's last build so the bike is built once with the right
paint. `syncUrl()` keeps `cfg` (+ `config=1` while the panel is open). `window.__app.config` is the controller and
`__report.config` lists `{code, stock, runtimeParts, hidden, notes}`. One A/B pair: with a SoundHub the configurator's
`ab` *is* `hub.abState()` (panel A⇄B, engine-panel A/B, key A in the garage, key Y in ride all flip the same pair, and
the 3D exhaust follows every flip); picks that come back from the hub as `'tg:sound'` are not echoed to the sound.

### Integration (`app` passed to `initConfigurator`)
Duck-typed; `window.__app` already fits: `model` (getter), `specs` (getter), `state.bikeId`, `state.colorIndex`,
`sound` (getter; `setExhaust(id,{instant,knobs})`, `setIntake(id)`, `exhaustId`, `intakeId`, `bikeId` — SoundHub),
`switchBike(id,{colorIndex,keepCamera})`, `viewer.requestShadowUpdate()`, `engine` (EngineController: Start/Stop + hold-to-rev
buttons in the Exhaust/Intake tabs). Optional: `beforeConfigApply()`, `setColorScheme(i)` (preferred
over a rebuild for paint), `onModelChange(cb)` (else `app.model` is polled every 200 ms), `onConfigPartsChanged(res)`
(called after runtime parts were added/removed — refresh parts tree / picker / styler mesh maps there).
`opts`: `{ mount, open, button: selector|element|false, dock: 'right'|'left', onToggle(open), url: false (don't write ?cfg=),
persist (remember the build per bike in localStorage and restore it), pollMs }`.
Controller: `config`, `options`, `slots`, `notes`, `soundStatus`, `ab`, `setConfig(partial)`, `reset()`,
`setAB(slot,id)`, `toggleAB()`, `encode()`, `shareUrl()`, `loadCode(code)`, `refresh()`, `open/close/toggle()`,
`on('change'|'applied'|'sound'|'model', cb)`, `dispose()`. Keyboard: `C` toggles the panel.
Behaviour: the config follows bike switches and paint rebuilds (rest of the build survives); exhaust/intake picks are
sent to `app.sound`; picks made elsewhere (engine panel → `'tg:sound'` event) are mirrored; until the user picks in
the configurator, the hub's remembered exhaust is adopted rather than overridden. URL: `?cfg=<code>` is read on init
and written with `history.replaceState` (removed when stock). `?config=1` / `?cfgtab=<tab>` open the panel.
main.js `syncUrl()` rebuilds the query from scratch and appends `cfg` itself (done).

### Config object & URL code
`{ bike, paint:<specs.colors index>, rims:'oem'|'black'|'silver'|'gold'|'polished', tyres:'oem'|'mx'|'ds5050'|'trail8020'|'sr244',
exhaust:<exhausts.js id>, discs:<n|null>, intake:<id>, acc:{handguards,skid,rack,tank,cowl,bars,…,stickers},
custom?:{ t,p,m,f,s,w,e,b:{c:'rrggbb',f}, g:{id,c,d?}, n, r } }`.
Code: `1.<bike>.<paint>.<rims>.<tyres>.<exhaust>.<intake>.<acc digits>[.<discs>][.<custom segments>]` (custom segments start with an
upper-case letter, see `custom.js`; trailing zero accessory digits after the fifth are dropped), base-36 indices into the per-bike
option lists (`ACCESSORY_GROUPS` order). Decoding is total: unknown/out-of-range → stock choice; wrong version → `null`.
Option lists are append-only per bike (indices in saved codes must stay valid).

### SLOT CONTRACT (bike modules — all optional, bike-root space, metres, +X forward, +Y up, +Z right)
```js
model.slots = {
  paint:   { setScheme(index) },                                   // else app.setColorScheme / switchBike rebuild
  exhaust: { side: 'right'|'left'|'both',
             headerExit: { pos, dir },                             // where a slip-on's inlet sleeve meets the link pipe
             canMount:   { pos, dir, up },                         // can inlet position, flow direction (→ outlet), up
             stockNodes:  [partId],                                // hidden by slip-ons / full systems
             headerNodes?: [partId], linkNodes?: [partId],         // hidden by full systems / header options
             headerPath?: Vector3[] | headerPaths?: [{ points, kind:'header'|'link', side }],
             ports?: [{ pos, dir }],                               // exhaust ports (full systems start here)
             cans?: [{ side, headerExit, canMount, stockNodes }],  // twin silencers (NX650)
             apply?(opt, { model, vis, register(def), notes }) → { hide:[partId], notes:[], undo? } | undoFn },
             // apply = bike-specific placement instead of buildExhaustSystem (XR650L: outlet-placed can + link pipe,
             // interference search vs side cover / subframe / swingarm+caliper at full travel); register() = tracked runtime part
  rims:    { setRimFinish(finish|null) } | { materialsFront:[Material], materialsRear:[Material] },
  tyres:   { setTyre(spec|null) } | { frontTyrePartId, rearTyrePartId, frontRimWidth?, rearRimWidth? },
  accessories: { [group]: { attach(choice, { model }) → { objects:[{id,name,object,parent?}], hide:[partId] } } | { partIds } },
};
```
Positions may be `Vector3` or `[x,y,z]`. All five bikes now declare `model.slots` (src/bikes/<bike>/slots.js); for a bike
that doesn't, `resolveSlots()` infers them from part ids,
groups and geometry — silencer/muffler/end-cap parts (PCA axis → `canMount`), header/link centrelines from
`userData.path` (`headerPipe()`/`tube()` store it), rims/tyres split front/rear by the `frontWheel` rig node, grips →
handguards, skid/bash, rack/carrier, tank, seat. Declared slots win over inferred ones. Missing slot → the option is
still selectable, the 3D model is unchanged and the panel shows a note. Accessory choices with `visual:'hide'` ("removed")
hide the slot's `partIds` unless the bike's `attach()` handles them itself.
Rules: stock parts are **hidden, never deleted** (group-level; mesh parts are wrapped in an invisible group so the
picking styler can't un-hide them); configured parts are registered with `registerRuntimePart` (addPart-compatible,
ids `am_*`, `info.aftermarket/source/spec`), follow the explode amount, and are removed by `resetModel(model)`.
`applyConfig` is idempotent per category (exhaust / rims / tyres / accessories). Tyre swaps regenerate the tyre with
`primitives.tire()` at the chosen size/tread but do not change `geometry.*WheelRadius`.
