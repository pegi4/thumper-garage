# Early APN 6 workshop model

The first playable model targets the 18-inch, 6 V bike. All meshes and lettering are generated in code. The source documents and photographs stay outside the application.

## Reference fit

- TN p. 2 and the 1986 factory leaflet give 1,180 mm wheelbase, 60 mm suspension travel at each end, 38 × 43 mm bore and stroke, and 2½–18 tyres. The 570 mm rolling diameter comes from APN 4 data. The tyre tread reaches about 0.75 mm beyond that nominal radius.
- The right elevation in TN Sl. 2 supplied the silhouette. I aligned the axle centres, used their separation for scale and estimated the crank at (578, 323) mm, swingarm pivot at (375, 296) mm, seat at 800 mm and cylinder axis 25° above horizontal. The drawing has no authoritative scale for these details. The estimated 27° rake, 85 mm trail and 90 mm rod agree with the simulator.
- The assembled rest envelope measures **1,767 × 620 × 1,010 mm** in length, width and height. This is **53 mm shorter** than the 1,820 mm published length. The drawing and the specified wheelbase are preserved pending measurement of a bike, particularly the rear mudguard and lamp overhang. No calibrated overlay tolerance is claimed.
- The 1986 right-side colour leaflet guided the finishes, carrier rails, round lamp, shroud and saddle. The left-side museum photo informed the fan housing and kick lever. PC6 groups 1–16 and the PC98 line drawing informed component shapes and arrangement. See [the modelling sheet](MODELING-SHEET.md) for sources and variant differences.

## Checks and limits

Run `node tools/tomos-apn6-geometry-test.mjs` for axle locations, trail, suspension travel, sampled mudguard and frame clearance, stroke and rod motion, fan drive, shaft rotation through shifts, gear highlight and removal, chain length, finite geometry, picking metadata and explosion reset. The clearance check samples the central band and shoulders at 0, 30 and 60 mm compression. It does not certify interference-free geometry at every steering angle.

The model has 101 selectable parts and 148 meshes including the instanced chain. A direct Chrome WebGL pass at default detail drew 148 calls and 201,796 triangles. Highlighting one gear pair raised this to 150 calls and at most 204,836 triangles. Clearing the glow restored the original counts. Studio shadows and reflections add passes. This count does not establish phone frame rate.

- The 12/34 sprockets and 105 mm drums follow APN 4 estimates. The 94-link half-inch chain updates at the moving axle with no slack simulation. Effective link spacing varies slightly through travel. The rear pull rod spans the animated eyes. Throttle, clutch and front brake cables flex, while fuel and ignition lines remain fixed.
- Each of the four constant-mesh pairs has two individually selectable gears. The estimated drive/driven tooth counts are 15/51, 26/46, 31/39 and 36/35. Multiplying the driven-to-drive ratio by an estimated 5.19 primary reduction reproduces each simulator ratio within 0.1%. These counts are a visual fit, pending inspection of a real gearbox. The input pinions turn together. Only the selected mating gear locks to the output shaft. Shaft motion accumulates from angle changes to preserve continuity through shifts. Shift dogs, clutch slip and the primary gear train are simplified.
- The fan blades, clutch stack, ports, combustion chamber and silencer internals are illustrative or simplified. The two-stroke cylinder has no measured port windows. Shift and kick lever placement needs owner confirmation. The tank exterior has no verified internal capacity.
- Hardware, ribs, spokes, decals and studs are generally grouped with their parent assemblies for picking and drawing. The explosion is an inspection layout, not a workshop disassembly sequence. The opaque lamp lens avoids a second transmission render.
