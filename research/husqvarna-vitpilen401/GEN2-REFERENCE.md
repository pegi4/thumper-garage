# Vitpilen 401 Gen 2 reference build

The reference images show the 401 panel, road tyres on cast wheels, a single front disc on the right, a white spring offset towards the right, tall round mirrors, a rectangular display and a short low exhaust. These features point to the 2024-on Vitpilen. The exact model year, market, finish and internal modifications cannot be established from the photographs. The reconstruction uses the European 2024 F1303X1 catalogue. No personal photographs, identities or registration markings are part of the build.

## Visible choices

The first finish, Midnight, is an estimate of the dark blue-grey panels, black trim, light numerals and bronze side cases under outdoor light. The second follows the white covers and yellow stripe in the factory reference. Both preserve the same chassis. The original 373 cc spoked-wheel build remains available separately.

[Husqvarna's specifications](https://www.husqvarna-motorcycles.com/en-gb/models/naked/vitpilen/vitpilen-401-2025.html) support the 1,368 mm wheelbase, 820 mm seat, 150 mm suspension travel at each end, 13 litre fuel tank, six-spoke 17-inch wheels, 320/240 mm discs, 46 mm throttle body and 33 kW output. The manufacturer's nominal 398.6 cc and geometric 398.2 cc from rounded bore and stroke describe the same 399-class engine. The [verification record](VERIFICATION.md) documents a rear-caliper conflict. The model follows the manual's one-piston interpretation. The web page lists two.

## Parts checked against public catalogues

| Component | Reference | What the reference supports |
| --- | --- | --- |
| [Front wheel](https://sparepartsfinder.husqvarna-motorcycles.com/ComponentGroupTemplate/PrintComponentGroupTemplate/70493?culture=en&modelidentifier=1003027070&tenantId=2) | A61609001044C1 | Manufacturer's front-wheel kit for F1303X1 |
| [Rear wheel and drive](https://parts.mpemotorcycles.com/partFinder/fiche/husqvarna/2024/vitpilen-401-eu/rear-wheel) | 96310051043, SPA214G433K118B | 43-tooth sprocket, 14/43 kit |
| [Countershaft](https://parts.mpemotorcycles.com/partFinder/fiche/husqvarna/2024/vitpilen-401-eu/transmission-ii-countershaft) | 96333029014 | Front sprocket at reference 17 |
| [Exhaust](https://parts.mpemotorcycles.com/partFinder/fiche/husqvarna/2024/vitpilen-401-eu/exhaust-system) | 96305107000, 96305050000, 96341190000, 96341090000 | Pipe, under-engine chamber and two oxygen sensors. Sensor order on the pipe remains inferred |
| [Body covers](https://www.dubost-hva.fr/32024/309137-.html) | A61708063010ACA, A61708062010ACA | Right and left factory tank fairings. The photo finish has no confirmed factory panel number |

The [2024 EU transcription](parts.json) records 866 rows across 43 assemblies. These include fasteners, kits and service alternatives. A row is not a distinct visible mesh. The 2024 and 2025 manuals disagree with the 14/43 kit. The kit, both parts diagrams and a later manual support the chosen ratio. See [powertrain checks](GEN2-POWERTRAIN.md).

## Torque and sound

The [Cycle World test](https://www.cycleworld.com/bikes/husqvarna-vitpilen-401-dyno-test-2024/) is a rear-wheel measurement. Below 5,500 rpm the two digitised traces disagree when converted between power and torque. The first nine game anchors instead come from the stock physical engine simulation at full throttle. Reproduce them by calling `wot('vit401g2','vit401g2-stock', rpm, null, 3)` in [vit-torque.mjs](_scripts/sound/vit-torque.mjs). These are estimates, especially with a wide-open throttle at very low speed.

The 5,500–7,750 rpm portion follows the digitised torque profile normalized to a 39 N·m peak within 1.1%. A smooth high-speed taper uses the 33 kW rating at an estimated 8,500 rpm. The remaining points to 10,000 rpm stay within 6.5% of the normalized trace. The fitted crank curve drives Ride and the rolling road. The audio model separately solves gas flow, ignition and radiation. Its unrestricted output at high rpm still departs from the nominal rating. See [sound calibration](SOUND-CALIBRATION.md).

One combustion opportunity occurs every two revolutions. The estimated 1,600 rpm idle gives 13.33 opportunities per second and the 4,250 rpm stationary reference gives 35.42. The [recording inventory](RECORDINGS.md) explains the independent noise-level target and the limits of proxy recordings. The photographs supply no exhaust audio. Matching firing cadence, level and engine geometry alone cannot verify the timbre of a specific motorcycle.

## Current assembly

The garage and Ride select the Gen 2 model with `?bike=vit401g2`, or the factory reference with `?bike=vit401g2&color=1`. The two finishes share 195 selectable assemblies. The [mapping](../../src/bikes/vit401g2/oem.js) separates orderable parts from service assemblies and groups. Running `node tools/vit2-oem-test.mjs` verifies 211 distinct catalogue rows against two transcriptions. Add `--diagrams` to check the local diagram archive.

| Finish | Direct | Part of an assembly | Grouped | Without a number |
|---|---:|---:|---:|---:|
| Midnight | 125 | 26 | 35 | 9 |
| Factory | 129 | 26 | 35 | 5 |

The missing direct matches cover the two tyres, frame fasteners, belly pan and a brake line guide. The dark finish also leaves four coloured covers without a factory number. Sensor positions on the two sides of the catalyst are inferred. Cable and harness clearances near the steering head need a physical check.

The [geometry check](../../tools/vit2-geometry-test.mjs) measures 2079.6 × 820.0 × 1048.4 mm, with the mirrors reaching 1300.3 mm. The bike uses metres throughout. These numbers verify agreement with the target envelope. They cannot validate every casting or the hidden contours. The [moving fit test](../../tools/vit2-clearance-test.mjs) exercises 35 steering and travel combinations per detail level. The headlight uses recessed upper and lower reflector sectors. The numeric insert and creases are built into the side covers. The pictures were used for visual comparison only.

In low-graphics Ride, hiding enclosed engine components saves 104,700 submitted triangles. The rendered image matched the full assembly pixel for pixel in 48 comparisons for each of two builds. The crank, primary drive, clutch basket and oil pump remain in the visible pass as a precaution. Garage selection, X-ray and exploded mode keep every part.

## Casting check

An underbody inspection exposed the inboard faces of the clutch and oil pump. The model now has a circular return under the bronze dome, an extended oil gallery and an installed spring length of 24 mm. Journal and spring lengths are estimates. The [enclosure test](../../tools/vit2-enclosure-test.mjs) samples the drive from nine directions at two detail levels. A pass requires the casting itself to block the probe, even with the exhaust and belly pan excluded.

[Husqvarna’s 2026 description](https://www.husqvarna-motorcycles.com/en-int/models/naked/vitpilen/vitpilen-401-2026.html) still specifies white tank covers. The [2024 EU alternative version](https://huskymotorcycleparts.com.au/partFinder/fiche/husqvarna-husaberg/2024/vitpilen-401-b-d-eu-f1303x2/cover) lists the same two decalled covers. Neither source identifies the photographed dark finish.
