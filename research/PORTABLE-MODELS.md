# Portable garage models

The twelve exports cover eight motorcycles and four additional finishes or trims. Each glTF file embeds the model's textures and keeps its named part nodes and pivot hierarchy. A base ID opens the first finish in the garage. For the 399 cc Vitpilen this is the dark photo estimate. Use `vit401g2-white` for the catalogue finish. The two SM 610 trims reflect the visible road and track equipment. A photo alone cannot verify the engine, fitted silencer or exact year.

Choose a component in the offline viewer and select **Details** for its available service references. An OEM part number identifies a direct match. Parent and grouped references identify the larger service assembly or several components. Some parts have no confirmed match. Personal photographs and raw catalogue images are excluded.

| Build ID | Bike / trim | File | Selectable parts | Wheelbase |
| --- | --- | --- | ---: | ---: |
| `tomos_apn6` | Tomos APN 6 | `tomos_apn6.glb` | 101 | 1.180 m |
| `tomos_a35` | Tomos Automatic A35 | `tomos_a35.glb` | 99 | 1.080 m |
| `sm610` | Husqvarna SM 610 i.e. | `sm610.glb` | 161 | 1.485 m |
| `sx125` | Aprilia SX 125 4T | `sx125.glb` | 189 | 1.430 m |
| `vit401g1` | Husqvarna Vitpilen 401 | `vit401g1.glb` | 189 | 1.357 m |
| `fz6` | Yamaha FZ6-S Fazer S1 | `fz6.glb` | 199 | 1.440 m |
| `vit401g2` | Husqvarna Vitpilen 401 Gen 2 | `vit401g2.glb` | 195 | 1.368 m |
| `f900xr` | BMW F 900 XR | `f900xr.glb` | 215 | 1.521 m |
| `sm610-road` | SM 610 i.e. · Road trim | `sm610-road.glb` | 161 | 1.485 m |
| `sm610-track` | SM 610 i.e. · Track trim | `sm610-track.glb` | 155 | 1.485 m |
| `vit401g2-white` | Vitpilen 401 Gen 2 · Factory white | `vit401g2-white.glb` | 195 | 1.368 m |
| `f900xr-sport` | F 900 XR · Racing Red Sport | `f900xr-sport.glb` | 215 | 1.521 m |

Run from the checkout with the installed project dependencies and a local Chrome.

```sh
CHROME_SLOTS=1 node tools/export-assembly.mjs
```

Files, preview PNGs and verification reports go into the ignored `build/iteration-04/models/` directory. Add build IDs to export a subset, or pass `--no-animation` to omit the animation. The exporter uses a temporary loopback HTTP server and Chrome to draw the procedural Canvas textures. It checks the binary with the Khronos glTF Validator shipped through the existing glTF Transform tooling. The checked exports passed with zero validator errors and zero warnings.

The four paint and trim variants reuse the stock recordings of their base bikes. All eight stereo recordings come from the simulated engines. See [the garage audition](sounds/GARAGE-AUDITION.md) for the eight takes and the offline listening page.

## Standalone model viewers

The HTML version opens in a WebGL 2 browser without a development server. Open the file for one bike, drag to orbit, zoom and select a component on the model or in the parts list. The Explode view slider moves its assemblies. The Play control uses the base bike's in-game stereo recording. Starting the recording does not move the engine. Part details distinguish direct OEM references from grouped selections: a direct reference identifies the named OEM part, while a grouped selection lists individual parts when there is no one-to-one match.

Generate the [garage recordings](sounds/GARAGE-AUDITION.md) and GLBs first. The commands below build each page in the same local `models` directory and exercise it with Chrome networking disabled.

```sh
node tools/portable-viewer.mjs
CHROME_SLOTS=1 node tools/portable-viewer-browser-test.mjs
```

The builder embeds the GLB with lossless compression and includes the original WAV. Each page contains its own viewer code, lighting, model and audio. Tests compare both embedded files with their originals and exercise selecting parts, moving the camera, partial and full explosion, reset and playback. The desktop and phone layouts were tested on desktop hardware with emulated viewports.

## Local bundles

Run `python3 tools/package-portable.py` after the browser checks. Each archive is verified against the files on disk and contains a short README. The two HTML bundles include an offline `START.html` index. Extract the entire archive before opening the index. The glTF archive is for 3D tools.

- `Thumper-Garage-Husqvarna.zip` contains the Midnight and factory-white 399 cc models, plus the SM 610 road and track trims.
- `Thumper-Garage-Offline.zip` contains twelve interactive builds and the eight-engine listening page.
- `Thumper-Garage-GLB.zip` contains twelve GLBs in metres, including the animated assemblies.

## Verification

The exporter reloads each GLB with Three.js and compares part geometry, livery pixels, wheel pivots and animation poses with the garage model. Every checked export has zero validator errors and zero warnings. Some reports include informational notes about texture dimensions. For the 373 cc Vitpilen, Three.js normalized a vertex normal attribute before export. The round-trip geometry and appearance checks passed.

| Build ID | GLB bytes | Draw triangles | Embedded color images |
| --- | ---: | ---: | ---: |
| `tomos_apn6` | 10,154,852 | 201,796 | 0 |
| `tomos_a35` | 11,008,644 | 230,156 | 0 |
| `sm610` | 36,965,216 | 761,810 | 6 |
| `sx125` | 39,663,596 | 756,963 | 10 |
| `vit401g1` | 38,291,332 | 647,622 | 1 |
| `fz6` | 33,817,080 | 711,876 | 1 |
| `vit401g2` | 29,114,852 | 540,000 | 1 |
| `f900xr` | 28,994,636 | 593,852 | 1 |
| `sm610-road` | 38,711,916 | 765,375 | 5 |
| `sm610-track` | 37,567,768 | 757,553 | 6 |
| `vit401g2-white` | 29,129,012 | 540,472 | 1 |
| `f900xr-sport` | 28,994,736 | 593,852 | 1 |

## Working with the files

Import a GLB into a glTF 2.0 editor or viewer and expand its scene hierarchy to select the named parts. Geometry uses metres, with +Y up, +X forward and +Z to the bike's right. Part nodes may be nested below moving assemblies such as the fork, swingarm and wheel pivots. For selection by raycast, the nearest parent node with a `partId` belongs to the hit mesh.

- Named part nodes have `extras.partId`, `extras.partName` and `extras.group`.
- The bike root has `extras.bikeId`, `extras.bikeName` and `extras.wheelbaseMetres`.
- The two axle pivots have `extras.axle` with values `front` and `rear`.
- The optional **Explode and reassemble** clip starts assembled at 0 seconds, reaches maximum spread at 3 seconds and reassembles at 6 seconds. The nodes retain the assembled pose with animation playback disabled. The clip samples the garage's staggered positions in both directions.

The exported chain links use ordinary nodes sharing mesh definitions. The files include the garage's modeled internal parts, base PBR materials, raised Tomos lettering and embedded Canvas liveries for the Husqvarna and Aprilia. The garage's custom surface shaders, studio lighting, dynamic engine pose, ride simulation, audio and configurator run in the app. Imported materials can appear different under a viewer's lighting and transparency settings. The procedural parts approximate the modeled assemblies and dimensions for visualization; painted trims, hidden shapes and finishes are estimates.
