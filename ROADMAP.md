# Roadmap

## Goal and development rhythm

Build a browser motorcycle workshop and riding game around recognizable engine sounds, responsive phone controls and individually inspectable parts. Make a [tested local checkpoint](research/DEVELOPMENT.md) after each coherent milestone. Keep publication separate.

## Available in the local build

- Press **B** for all 13 playable bikes. Press **P** for the spec sheet, then choose **Drawing sheet** for side views with measurements, or **Sources** to check the evidence behind the values. The exported SVG includes the fitted finish, dimensions, reference values and differences. See the [drawing checks](research/DEVELOPMENT.md#drawing-and-measurement-checks).
- **BMW F 900 XR** at `?bike=f900xr` uses the 2020 K84 EU reference, 215 selectable assemblies, a 270° parallel twin and a working TFT. The [powertrain notes](research/bmw-f900xr/POWERTRAIN.md) describe the two ignition intervals and ABS model.
- **Husqvarna Vitpilen 401** has two separate generations. The [2024 EU 399 cc bike](research/husqvarna-vitpilen401/GEN2-REFERENCE.md) at `?bike=vit401g2` has 195 selectable assemblies. Its Midnight finish is estimated from photos. Use `&color=1` for catalogue white. Press **0** for the [373 cc version](research/husqvarna-vitpilen401/ASSEMBLY.md) at `?bike=vit401g1` with 189 assemblies.
- **Yamaha FZ6-S Fazer S1** at `?bike=fz6` is based on the 2005 5VX6. It has 200 selectable assemblies, [four-cylinder engine audio](research/yamaha-fz6-fazer/AUDIO.md), six gears and two silencers.
- **Aprilia SX 125 4T** is bike 9. The 2021 Euro 5 KT has 192 selectable assemblies, two paint schemes, six working gear pairs, front anti-lock braking and an amber dashboard. Press **9** or open `?bike=sx125`. The [assembly notes](research/aprilia-sx125/ASSEMBLY.md) separate the checked geometry from estimates. The [powertrain report](research/aprilia-sx125/POWERTRAIN.md) covers road, rolling-road and demo-rider tests.
- **Husqvarna SM 610 i.e.** is bike 8. The 2008–09 model has 170 selectable assemblies, two base paint schemes, a six-speed transmission and seven exhaust settings. Test the [workshop and road model](research/husqvarna-sm610ie/RIDE-TESTS.md) with `?bike=sm610`. The [photo-based trims](research/husqvarna-sm610ie/PHOTO-TRIMS.md) add Road at `&color=2` and Track at `&color=3`. Track removes the headlamp and has 160 selectable assemblies. The [assembly checks](research/husqvarna-sm610ie/ASSEMBLY.md) explain the remaining simplifications inside the castings.
- **Tomos Automatic A35** is bike 7. Select Drive in the garage or hold Gas on the trail. The two centrifugal clutches engage according to engine and road speed. The [model notes](research/tomos/automatic_a3/PROCEDURAL-MODEL.md) describe the high-bar, split-saddle reference and estimates.
- **Tomos APN 6** is bike 6 in the garage and on the trail. The early 6 V version has 101 selectable parts, four working gear pairs in X-ray, 360° crank control, a two-stroke magneto engine and a working configurator. The [model notes](research/tomos/apn/PROCEDURAL-MODEL.md) distinguish measured dimensions, inferred gearing and grouped hardware. The [measured envelope](research/tomos/apn/ENVELOPE.md) is 53 mm shorter than the listed length.
- The Sound panel records up to 20 seconds of the stereo game mix for playback and WAV export. The [offline listening demo](research/sounds/GARAGE-AUDITION.md) includes eight simulated engines. The [portable workshop](research/PORTABLE-MODELS.md) includes 12 builds for offline inspection.
- Phone controls cover steering, throttle, braking, shifting and rider position. The Engine Lab also runs on a narrow phone. The [on-device test](tools/device-check.html) covers all 13 bikes, including audio continuity and first versus last frame timing.
- [Local verification](research/DEVELOPMENT.md) covers the simulators, drivetrain, geometry and sound. The [parallel review](tools/workflows/README.md) records independent checks and rechecks reproducible findings after interruptions.

## What the December 2026 update changed

- All 13 bikes were compared with factory photos and documents twice, and reshaped where they differed. A separate reviewer scored each one before and after. They are not rebuilt from factory drawings, see priority 4.
- New engine sound for the four-strokes and the two Tomos mopeds, tuned against recordings by measurement. Nobody has judged it by ear yet.
- New studio light in the garage, a new trail landscape, a new rider with hands on the levers, and lighter bike models on phones.
- Custom shop, menus and riding are available in English and Slovenian.
- The ride starts with small pictures and swaps in the full ones as they arrive.
- Laptops run cooler. The game draws about 60 pictures a second on any screen, 30 where that is enough and none while the garage is still, within a pixel budget. The **Picture** setting offers Cool, Balanced and Best looking. The garage's drawing buffers are freed while riding. On the test PC with a simulated 120 Hz Retina screen, the graphics card used 50 W instead of 180 W on the XR650R ride. `tools/perf/heat-bench.mjs` and `tools/memory-soak.mjs` repeat the measurements.
- **Forest road** (*Ride* menu): a narrow wet road through a wood, seen from inside the helmet, in rain or low sun, with the game's own physics and engine sound. The Honda XR650R and the Tomos APN 6 have a cockpit for it. Free ride and one timed run.

## Current priorities

The version above is finished. This list is where to pick up again, in order.

1. **Listen to the new sound.** Compare the old and new clips and note anything that sounds wrong. Measurements only show that the tone is closer to the recordings. The best next step for the APN 6 is a clean phone recording of a real one: idle, a few revs and 1st to 3rd gear, 1 to 2 m from the silencer. The weakest matches under load are the XT600, DR650SE, SM 610, FZ6 and XR650L. The [recorded rides](research/sounds/FOUR-STROKE-LIFE.md) list the remaining differences per bike.
2. **Test on real phones.** Everything so far was measured on a desktop PC with a phone-sized window. Open [Ride performance](tools/device-check.html) on an Android phone and an iPhone. Check first and second ride entry, ten minutes of riding, crashes, sound without gaps and memory after five changes between garage and ride. Target: at least 30 FPS, with 95% of frames within 33.3 ms. The [frame measurements](research/RIDE-FRAME.md) show the ground shader costs the most.
3. **APN 6 measurements.** The [open questions](research/tomos/MODELING-PLAN.md) are the rear overhang, port timing, silencer hole sizes and first gear. A few photos and a ruler on a real bike answer most of them.
4. **Factory reconstructions.** Only the DR650SE has an optional build from factory drawings. Its [full sweep](research/dr650se/VALIDATION-STATUS.md) still has 12 failures in clearances, overlays and cable routing, and the [front fender](research/dr650se/FRONT-FENDER.md) conflicts with the measurements. The normal version stays the default until those checks pass. XR650L, NX650, XR650R and XT600 come next, in the same way ([plan](research/MODELING-PLAN.md)). The [friends' bikes](research/FRIENDS-MODELING-PLAN.md) need owner measurements, especially the exhausts.
5. **Looks.** The lowest scores in the last photo review were the SM 610, DR650SE, SX 125 and FZ6. The large FZ6 engine covers need more modelled detail.
6. **Smaller known faults:**
   - The Picture setting has not been tried on a real MacBook or in Safari.
   - Forest road: only scripted key presses have ridden it, so nobody has judged the feel, the difficulty of the timed run or the mix of rain and engine. Eleven bikes have no cockpit yet. Memory grows about 2 MB per visit. Leaves and trunks look coarse from very close up. On an upright phone the XR650R's hand guards reach outside the picture.
   - The sound engine keeps computing with the motor off, about 10% of one processor core.
   - The take-apart view lowers the front tyre of the APN 6 about 6 cm into the garage floor.
   - Short grass on slopes shows as separate rows when seen from eye height.
   - F 900 XR: the gear noise covers part of the exhaust at low rpm.
   - High quality: one or two frames of 50 to 70 ms when the largest landscape pictures arrive during the first seconds of a ride.
   - Full dashboard on a small upright phone: the countdown lies over the rider.
   - Enduros at top speed without leaning forward: the chin comes close to the brake hose.
   - Custom parts: a few rare combinations still cross by 2 to 9 cm, such as the NX650 low mudguard and brake hose, the A35 café screen and brake cable, and the XT600 supermoto wheel and silencer at full travel. The rear rack struts on the FZ6 and F 900 XR end in the air. `tools/config-clash.mjs` lists them all.
   - The rut in the banked bend after checkpoint 1 has a jagged dark edge.
   - On an upright phone, turning a bike side-on by finger pushes its ends out of the picture. The Left and Right buttons frame it correctly.
   - Slovenian: long specification and part descriptions are still English.
   - XT600 Sebring can: 0.1 mm from the caliper at full travel. XR650L link pipe: slight S-bend.
7. **Reference coverage.** Replace general model values with sourced ones as measurements become available. Check how each maker measures mirrors and seat height before changing geometry.

## Later (not started; don't work on this yet)
- **Cars.** Add cars to the garage, configurator, sound simulator and ride game, built the same way: original factory documents, part-per-part 3D, physical engine sound. Plan it once the bikes above are done.
