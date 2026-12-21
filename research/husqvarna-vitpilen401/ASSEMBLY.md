# Vitpilen 401 in the workshop

Use key **0** or open `?bike=vit401g1`. The white MY2022 and satin silver MY2020 finishes share the 373 cc first-generation model with the extended subframe. The 399 cc second generation remains an Engine Lab preset. [Reference measurements](MODELING-SHEET.md) · [Cross-checks](VERIFICATION.md) · [Powertrain tests](POWERTRAIN.md)

## Which parts are represented

Both finishes expose 189 selectable assemblies. Each has 136 links to entries in the parts catalogue. For example, the right and left tank covers and the front fender change references with the paint. The other 53 selections include service assemblies split into several shapes and composite parts with several order numbers. Selecting them does not imply that the entire object can be ordered under one number.

The moving assembly includes a 60 mm piston stroke, two camshafts, four finger-actuated valves, a balance shaft, a wet clutch and six constant-mesh pairs. The 15-tooth front sprocket drives 45 teeth at the rear through a 118-link chain. The front disc is on the left. The split headlight and the round instrument move with the bars. The dashboard shares the instrument renderer and responds to speed, gear, engine speed and units. Fuel, coolant and distance readings without simulation inputs are illustrative.

The 16 exhaust settings and two inlet settings affect the engine sound. Alternate sounds leave the 2020–23 under-engine chamber and the short black silencer visible. The playable model and its physical sound configuration both place the exhaust tip at (−47, 481, 181) mm in rear-axle coordinates. We estimated the lateral offset to clear the right axle adjuster at full compression. The Engine Lab's standalone preset keeps its existing nominal offset.

## Fit and limits

The unladen model measures about 2,060 mm long, 770 mm wide and 1,038 mm high without mirrors, or 1,171 mm high including mirrors. The wheelbase is 1,357 mm, steering rake 25°, front and rear travel 142 mm, and the saddle datum is 835 mm. The overhang of the rear plate carrier and bar-end weights were fitted to the approval length and width. Those dimensions constrain the shapes and do not independently verify them.

The [geometry test](../../tools/vit-geometry-test.mjs) exercises both paint schemes at full and reduced detail, including axle and rotor openings, chain motion, exploded view and restoration. The [clearance sweep](../../tools/vit-clearance-test.mjs) checks selected triangle pairs over 45 steering and fork poses, nine rear positions, cockpit lock and eleven wheel phases. The separate [bodywork test](../../tools/vit-body-test.mjs) found at least 4 mm of clearance against its sampled tyre envelopes. Intentional joints include the exhaust flange and the coolant hose sleeves on their spigots.

Tests cover sampled poses and specified pairs. They cannot certify every surface, linkage or running tolerance. Internal castings, mount positions, wiring, hose slack, steering stops, valve timing, chain guides and lever geometry are approximations. The selector forks are stationary. The model uses the available verified parts data, original procedural surfaces and estimated materials.

## Recheck

```sh
node tools/vit-geometry-test.mjs
node tools/vit-clearance-test.mjs
node tools/vit-clearance-test.mjs --silver
node tools/vit-oem-test.mjs
node tools/vit-config-test.mjs
CHROME_SLOTS=1 node tools/vit-browser-test.mjs
CHROME_SLOTS=1 node tools/vit-hud-test.mjs
CHROME_SLOTS=1 node tools/dyno-test.mjs --bikes vit401g1
```

## Low graphics in Ride

The engine casts a visible shadow even when a part is enclosed. We kept the splined countershaft end and moving cam chain in the draw list and hid 83 internal meshes. On the stock white model with the rider, Ride submitted 501,546 triangles compared with 663,574 before hiding internals. Material batches saved 115 draw calls. The comparison repeated with gold rims, the open intake and the LV-10 sound option. All 96 fixed-view comparisons matched every pixel. Leaving Ride restored the hidden meshes, visible state, original shadows and exploded-view controls. Run `CHROME_SLOTS=1 node tools/ride-detail-test.mjs` to recheck.
