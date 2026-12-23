# Rider figure

The rider is one skinned mesh, built by `node tools/build-rider.mjs [mx|moped|road]` into `src/sim/rider-mesh/` as a high and a low file per outfit.

## Source

- **Body:** `GEO-body_male_realistic` from Human Base Meshes 1.4.1 by Blender Studio, licence CC0.
  Downloaded from <https://mirror.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip>
  (project page <https://www.blender.org/download/demo-files/#assets>). `tools/rider/body-cc0.bin` holds its
  10,582 vertices and 21,160 triangles, turned to +X forward, +Y up, +Z right, in metres.
- Everything else was made for this project: clothing cut and patterns, cloth drape, helmets, goggles,
  boots, shoes, hands, paint. No brand logos or photographs are used.

## Build

1. `tools/rider/body.mjs` places the bones in the A-pose, weights the skin and moves the body to the bind
   pose of `src/sim/rider-skeleton.js` (seated, a little off the saddle).
2. `tools/rider/cloth.mjs` cuts each garment from the body surface, adds length along the limb and drapes it as
   position-based cloth during that move, so folds gather at the elbows, waist and knees.
3. `tools/rider/gear.mjs` describes the hard parts as signed distance fields; `sdf.mjs` meshes them.
4. The build simplifies each part, bakes sky occlusion and roughness into the vertex colour, writes atlas
   coordinates from the unposed body (so folds do not stretch the print), and packs two detail levels.

The torso chart runs round the trunk by distance along the cloth, which spans the hollow of the spine. (By angle
about the spine the print on the back was squashed four to five times.)

## Lever fingers and crashes

- Each lever finger has two bones. `Rider._findLever` looks up the bike's own lever once; every frame the finger is
  bent so its last joint lies over the blade, wherever the lever, throttle roll or posture has moved it.
- In a crash the ragdoll also collides with the bike, as rounded boxes for the frame, tank, wheels and bars that move
  with it, and the rider is thrown to the low side.

Tests: `rider-mesh-test` (print scale on all six meshes, finger bend) and `rider-fit-test` (hands, feet, fingers on
the levers and four simulated crashes on every bike), both in the quick suite.

The index is ordered for first person: hands, sleeves and legs first, then chest and head.
`rider-gear.js` paints the atlas on a canvas in the bike's colours: 1024 px, or 512 px on low quality.
