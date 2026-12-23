# Early APN 6 workshop model

The first playable model targets the 18-inch, 6 V bike. All meshes and lettering are generated in code. The source documents and photographs stay outside the application.

## Reference fit

- TN p. 2 and the 1986 factory leaflet give 1,180 mm wheelbase, 60 mm suspension travel at each end, 38 × 43 mm bore and stroke, and 2½–18 tyres. The 570 mm rolling diameter comes from APN 4 data. The modelled tread blocks stand about 5 mm proud of it.
- The outline follows two photographs in the 1986 leaflet, one from each side. For each photograph I solved a pinhole camera from the edges of both wheel rims, a set of matching points and the published 1,180 mm wheelbase. The published 1,820 mm length also acted as a constraint, so it does not check the result independently. The rim edges fit to about 0.5–1.5 px. The two views still place points on the centre line up to 25 mm apart, so every shape below is an **estimate from photographs**.
- From those cameras: crank (543, 318) mm, swingarm pivot (342, 298) mm, cylinder axis 30° above horizontal (±2°), saddle crown 782–825 mm, damper bolt (200, 626) mm. The earlier model used TN Sl. 2 and had the crank and pivot about 35 mm further forward.
- The estimated 27° rake, 85 mm trail and 90 mm rod still agree with the simulator. The leaflet gives no better figure for them.
- The assembled rest envelope measures **1,813 × 630 × 1,037 mm** in length, width and height. The published length is 1,820 mm. The 625 mm published width belongs to the related A-ON and APN 4 machines.
- The 1986 right-side colour leaflet guided the finishes, carrier rails, round lamp, shroud and saddle. The left-side museum photo informed the fan housing and kick lever. PC6 groups 1–16 and the PC98 line drawing informed component shapes and arrangement. See [the modelling sheet](MODELING-SHEET.md) for sources and variant differences.

## Checks and limits

Run `node tools/tomos-apn6-geometry-test.mjs` for axle locations, trail, suspension travel, sampled mudguard and frame clearance, stroke and rod motion, fan drive, shaft rotation through shifts, gear highlight and removal, chain length, finite geometry, picking metadata and explosion reset. The clearance check samples the central band and shoulders at 0, 30 and 60 mm compression. It also guards the photograph-derived outline of the tank, saddle, silencer, rack and bars to 25 mm. The stand and rear brake cable must stay clear of the tyre, and the footrest bar must pass under the exhaust. Every control cable end must meet its lever perch, guide, adjuster or brake stop with the controls worked and the bars turned. The alternative exhaust mounting points must match the header end and the silencer rim. It does not certify interference-free geometry at every steering angle.

The model has 101 selectable parts and 148 meshes including the instanced chain, with 259,582 triangles at default detail. Highlighting one gear pair adds two calls. Studio shadows and reflections add passes. This count does not establish phone frame rate.

- The 12/34 sprockets and 105 mm drums follow APN 4 estimates. The 94-link half-inch chain updates at the moving axle with no slack simulation. Effective link spacing varies slightly through travel. The sheathed rear brake cable arches over the swingarm and spans the animated eyes. Throttle, clutch and front brake cables flex, while fuel and ignition lines remain fixed.
- Each of the four constant-mesh pairs has two individually selectable gears. The estimated drive/driven tooth counts are 15/51, 26/46, 31/39 and 36/35. Multiplying the driven-to-drive ratio by an estimated 5.19 primary reduction reproduces each simulator ratio within 0.1%. These counts are a visual fit, pending inspection of a real gearbox. The input pinions turn together. Only the selected mating gear locks to the output shaft. Shaft motion accumulates from angle changes to preserve continuity through shifts. Shift dogs, clutch slip and the primary gear train are simplified.
- The fan blades, clutch stack, ports, combustion chamber and silencer internals are illustrative or simplified. The two-stroke cylinder has no measured port windows. Shift and kick lever placement needs owner confirmation. The tank exterior has no verified internal capacity.
- Hardware, ribs, spokes, decals and studs are generally grouped with their parent assemblies for picking and drawing. The explosion is an inspection layout, not a workshop disassembly sequence. The opaque lamp lens avoids a second transmission render.
