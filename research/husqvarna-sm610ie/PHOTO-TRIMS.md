# SM 610 photo builds

Open `?bike=sm610&color=2` for the road trim or `?bike=sm610&color=3` for the track trim. Both are also in **Configure → Paint**. The first two factory colour choices and their saved build links keep their original indices.

The side photos show SM 610 graphics and a high left silencer. The front view shows two exhaust headers on the single-cylinder engine. The [2008 TE / SM i.e. 610 exhaust drawing](https://www.firstclassmotorcycles.com.au/partFinder/fiche/husqvarna-husaberg/2008/te-sm-ie-610/exhaust-system) identifies a left and right pipe, a collector and a silencer. It supports the choice of [2008–09 reference platform](MODELING-SHEET.md). A photograph does not establish injection type, year, displacement, silencer internals or tune.

The road build has the two stacked lights, dark angular mirrors, red grips, heat wrap, red shield and split rims. The track build has red axle sliders, a silver front rim, a split rear rim and a front number board in place of the light. The model designation on the board is illustrative. The rear plate carrier, signals and mirrors come off with the track trim. The 3D graphics are drawn procedurally. No photographs are packaged.

Both builds use the original 576 cc simulated engine and estimated 2008–09 geometry. The headers, collector and factory left silencer in the bill of materials identify the stock sound reference. Only an actual recording and measurements of the fitted exhaust could validate a match. Rim and trim finishes have no verified part number. No mass, power or road approval changes are inferred from the pictures.

## Verification

- `node tools/sm610-photo-test.mjs` checks the four builds, assembly counts, steering, axle slider placement, split finishes, two lamp lenses, lighting, full-system swaps and restoration.
- `node tools/sm610-config-test.mjs` checks normal and custom wheel references, engine options, saved configurations and reset.
- `node tools/sm610-browser-test.mjs` selects both photo trims by touch, inspects the bill of materials, and enters Ride at 320 CSS pixels. A light toggle on the number-board build must leave the scene free of a headlight beam.
