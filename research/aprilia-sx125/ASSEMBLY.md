# Aprilia SX 125 4T in the garage

Press **9** or open `?bike=sx125` to try the 2021 Euro 5 KT. The Red Raceway and Rally Tribute finishes use the same motorcycle. Open X-ray and pick a gear to see the loaded pair. In Ride, select Dashboard to match the amber speed, gear and engine-speed readouts on the handlebar. Both displays follow the selected speed units.

## What the sources establish

The [source check](VERIFICATION.md) distinguishes three generations. This build uses the 2021 EU catalogue, the 2021 launch photographs and the rounded homologation dimensions from the [modelling sheet](MODELING-SHEET.md). The reference has 17-inch spoked wheels, a 41 mm inverted fork, 240 mm of front travel and 210 mm of rear travel. The earlier RX wheel associations in some catalogue pages do not apply. Both sides of the model use original procedural graphics. The names of the two finishes are documented. Screen colours are estimates.

The [assembled model](../../src/bikes/sx125.js) has 189 selectable assemblies, including grouped fasteners and harness sections. Red Raceway has 103 assembly references to the 2021 SX parts transcription and Rally Tribute has 101. Some assemblies share a service item. The EU list identifies black front mudguard and headlamp plastics only, so the white preview omits those numbers. The rear rim is part 2R000432. The complete rear wheel is 2R000434.

| Dimension | Source | Model |
|---|---:|---:|
| Wheelbase | 1,430 mm | 1,430 mm |
| Rider seat height | 880 mm | 880.1 mm at the rider anchor |
| Overall length | 2,080 mm | about 2,099 mm |
| Width | 820 mm | about 832 mm |
| Height | 1,140 mm | about 1,399 mm including mirrors |

The height discrepancy is unresolved. The grip and mirror heights agree with the scaled side photograph to within its estimated uncertainty. The registration data alone do not identify the measurement points. The 26° rake, 95 mm trail, frame section dimensions, hose routes, battery position, airbox shape, internal spacing and linkage pivots are estimates.

## Motion and fit

The crank uses a 47 mm stroke. Both overhead cams turn at half crank speed. Valve motion follows the same estimated 1 mm lift marks as the engine sound. Sampled minimum piston-to-valve clearance was 1.475 mm. All six gear pairs have their own meshes and use the [transmission ratios](POWERTRAIN.md). The simulated front anti-lock feature limits brake torque against tyre grip. It approximates front-wheel behavior and does not model the internal Bosch controller.

The rear tyre originally crossed the battery tray, wiring and airbox at compression. The revised tray and airbox leave about 6 mm and 13 mm respectively at the full-bump tread envelope. The filter housing has a recess for the rear shock. The exhaust link runs outside the frame and leaves room for the caliper and brake line. Both ends of the 615 mm silencer moved 41 mm outboard from the first layout for clearance. Its 35° upsweep and side-view coordinates remain unchanged. The geometry and Euro 5 sound use the same estimated outlet, 191 mm to the right of centre.

The integrated tests sample 45 front steering and suspension combinations and nine rear positions. They cover named pairs including the brake hose, fork, shrouds, tyre, battery housing, arm, caliper and exhaust. They also check the coolant and throttle cable routes against the engine. Finite samples cannot certify every surface or a mechanically exact replica.

The front hose runs through a lower-yoke guide and takes up travel beside the instruments. The estimated run changes in length by less than 8 mm through compression. The side stand extends toward the rider's left. Both checks use the assembled components and the steering test also checks the rider's sightline to the LCD.

## Ride rendering

The low graphics path can omit fully enclosed components in Ride. The timing chain still casts a shadow and the output shaft has a visible end, so both remain active. The [browser test](../../tools/ride-detail-test.mjs) counted 772,915 triangles with the full model and 605,275 after hiding 80 meshes. Those counts describe the motorcycle geometry, not the entire scene or a measured frame-rate gain. Batching also saved 62 draw calls.

The stock and configured versions each passed 48 image comparisons at six camera positions, two suspension poses and two lighting states. The test restores either all hidden components or just the extra SX components. Each comparison found zero changed RGB pixels. The garage restored internal visibility, selection, paint and exhaust choices.

## Sound and workshop

The garage uses the Euro 5 power rating, 11 kW at 10,000 rpm, and the stock pipe and silencer 2B007781 and 2B007007. Its Engine Lab link keeps the Euro 5 engine during A/B comparisons. Opening the standalone Engine Lab directly with `?bike=sx125` preserves the earlier Euro 4 reference. The workshop offers ten exhaust sounds and two intake choices. Alternative exhausts are listening references and leave the Euro 5 mesh in place.

In the browser rolling-road test the bike held 109.7 km/h in sixth with zero recorded gaps, clips or added shift effects. The [four-bike audition](../sounds/GARAGE-AUDITION.md) includes idle, a neutral rev, launch, three upshifts and throttle release. The mechanical tests and audio continuity checks do not establish subjective realism.

## Reproduce the checks

`npm run check` includes the Node component, configuration, geometry, powertrain, audio and clearance checks. Additional checks on the development machine use the real browser and the assembled bike.

```sh
node tools/sx125-powertrain-test.mjs --model
node tools/a35-trail-test.mjs --fleet
CHROME_SLOTS=1 node tools/sx125-browser-test.mjs
CHROME_SLOTS=1 node tools/sx125-hud-test.mjs
CHROME_SLOTS=1 node tools/dyno-test.mjs --bikes sx125 --out build/sx125-dyno
```
