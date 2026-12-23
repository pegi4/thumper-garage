# Checking the bikes against photos

Three tools in `tools/visual/` compare the models with photos of the real motorcycles. They change nothing in `src/`. All Chrome use goes through `tools/chrome-lock.mjs`; each run opens one browser.

| Tool | Question | Cost |
| --- | --- | --- |
| `match.mjs` | Does the part have the right shape and place, seen from the same camera as the photo? | one browser, a few seconds a view |
| `audit.mjs` | Is something floating, buried, inside out, flickering or missing its partner? | one browser |
| `critic.mjs` | What does a vision model notice? | about $0.007 a view with the default model |

## The usual loop

```
node tools/visual/match.mjs xr650r/right --grid        # sheet and metre grid
node tools/visual/match.mjs xr650r/right --region 0.55,0.1,0.8,0.45   # zoom in
node tools/visual/match.mjs xr650r/right --where tail_light           # where the model's part is, measured
node tools/visual/match.mjs xr650r/right --tweak "tail_light:shift:0.03,0,0"   # try it before editing
# edit the bike, run match.mjs again, then
node tools/visual/audit.mjs xr650r
```

`match.mjs` writes `build/visual/match/<bike>/<view>.jpg`: render, photo, blend and edges (red is only in the model, cyan only in the photo). `<view>.grid.jpg` has the photo above and the render below with a 100 mm grid on the centre plane: x forward from the rear axle, y up from the ground. Both use the same camera, so read the *same point* in both halves and use the difference; that is free of perspective error. The absolute value of a part 150 mm to the side can be about 3% off. `--labels` marks part ids and `matches.json` lists the part ids in view with their boxes. `--orbit` draws ten standard views without a photo.

Read only the photo number by eye. `--where part,part` prints the model's number on the same grid (extent and centre of the visible pixels), and `matches.json` has it for every part as `at` and `mid`. Before writing "too far forward" in a list, try the move with `--tweak part:shift:x,y,z` (+x is forward, +y up) and look at the sheet; on plain-background photos the line also shows `untouchedIoU`, the overlap without the move. This rule comes from a mistake: the first Vitpilen 401 Gen 1 list had the photo and model numbers of the mirrors swapped and asked for a move in the wrong direction. `match.mjs --selftest` moves a part by a known amount in a right and a left photo view and checks that `--where` reports that move with the right sign.

`silhouetteIoU` in `matches.json` is the overlap of the two outlines. It exists only for photos on a plain background. It is a regression check: 0.82 to 0.92 today. The camera is solved from the wheels alone, never from the bodywork, so a wrong tank cannot hide itself in the fit.

## Camera files

`tools/visual/refs/<bike>/<view>.json` holds the photo path, the colour scheme, the camera (yaw 0 is the right side, 90 the front, 180 the left; pitch, roll, distance in metres, vertical field of view, target) and the fit data. `approx` says how far a camera can be trusted. To add a photo:

1. Put it in `research/<bike>/references` if its licence allows, otherwise in `build/refs-web/` with its address in `source`. `match.mjs` downloads a missing `build/` photo from `source` again.
2. Write the JSON with the tyre outlines in photo pixels (`fit.wheels.front` and `.rear` as x0, y0, x1, y1) and a rough `yaw`.
3. Run `match.mjs <bike>/<view> --fit`, then look at the wheels in the blend. `residual` in the JSON gives the remaining error.

There are 36 views of 12 bikes. Weak ones, good for shape and colour but not for millimetres: all three Tomos A35 (25 to 40 mm, phone pictures of a leaning moped), `fz6/front` and `fz6/right-silver` (25 mm), `xr650l/right-front-1993` (40 mm). `fz6/front` also shows everything above the tank (screen, mirrors, bars) too high against the two side views: do not take heights from it. A left photo of the XT600 was dropped because no camera fitted it. Colour schemes differ from the model in `nx650/left`, `nx650/right-front` and `tomos_a35/right-white`.

Web photos are for looking at locally. They are copyrighted, stay in the ignored `build/` folder and must not be committed.

## How far to trust the vision models

The controls change something known in the render (a part's colour, a mirrored part, a removed part, a shifted part, a wheel 13% larger), add an identical pair and a relit pair, and ask each model what differs. Three bikes, seven cases, three repeats, low effort, December 2026. "Named" is the share of planted faults reported in the right place with the right kind. "False alarms" is the share of fault-free pairs (identical and relit together) where something was reported; no model invented anything on the identical pair, so all of these come from the change of light. Score is named minus false alarms.

| Model | Named | False alarms | Score | $ per call | Score per $ |
| --- | --- | --- | --- | --- | --- |
| google/gemini-4-hydrogen | 0.57 | 0 | 0.57 | 0.0074 | 77 |
| google/gemini-3.8-flash | 0.61 | 0.17 | 0.45 | 0.0034 | 132 |
| qwen/qwen3.8-flash | 0.57 | 0.17 | 0.40 | 0.0009 | 445 |
| deepseek/deepseek-v4.1-flash | 0.29 | 0 | 0.29 | 0.0016 | 178 |

The DeepSeek row is one repeat only, and 4 of its 14 answers could not be read.

Hits out of 9 tries:

| Fault | Hydrogen | 3.8 Flash | Qwen |
| --- | --- | --- | --- |
| Part in another colour | 8 | 9 | 9 |
| Part mirrored | 7 | 8 | 8 |
| Part removed | 6 | 6 | 3 |
| Wheel about 13% off in size | 3 | 0 | 2 |
| Part shifted | 1 | 4 | 3 |

So: believe a model about colour, graphics, orientation and often about missing parts. Do not use it for size and position; use the grid. A silent model proves nothing. The default is `gemini-4-hydrogen` because it had the best score and no false alarms, and a pass over all 36 views costs about $0.27. Qwen gives the most score per dollar and suits repeated cheap passes. `--models a,b,c` runs several and counts how many agree. On the controls a two-out-of-three vote was not better than Hydrogen alone (0.55 against 0.57), but the votes are useful for ranking the findings on real photos. Real photos are harder than these controls, so real accuracy is probably lower.

Calls are logged in `build/visual/ledger.jsonl`. The worst case is reserved before a call, `--budget` limits the run and `--cap` the whole ledger. Identical requests come from the cache. The tool only sends photos from a fixed list of published sources. The owner's photos in `reference/` and photos of friends' bikes must never be added to that list. `--dry-run` shows the worst case without sending.

## What the audit finds

- **floating**: a group of parts more than about 5 mm from everything else.
- **deep**: a part with a good share of its surface inside another closed part. Engine internals and bolts are normal here, so the list is sorted by how visible the parts are. It is a list of candidates.
- **z-fight**: two surfaces at the same depth that swap when the near plane changes.
- **culled back faces**: faces wound the wrong way, so you see through the part. The nearest surface decides, glass included. Stickers are one-sided on purpose and are reported only when more than half of one faces away.
- **inward normals**: two-sided panels wound inside out. They light correctly, but the shadow offset pushes the wrong way and leaves grey patches.
- **pairs**: a left part without a right one, or a pair whose boxes differ by more than 12 mm. Many bikes are asymmetric on purpose.
- **materials**: visible materials with default values or without any map.
- **zero area**: triangles that cost time and draw nothing.

`audit.mjs --selftest` puts six known faults into the XR650L and checks that each is reported and that none is reported on the untouched bike: a mirror lifted 150 mm, a heat shield moved away, the cylinder sunk 60 mm into the crankcase, a side panel turned inside out, a missing hand guard and a headlamp glass turned inside out.

The glass case was added after a mistake. The first version copied `depthWrite: false` from glass materials, so the far wall of a sound closed lens was drawn over its front and counted as reversed. It reported 66 to 70% of every rectangular lamp glass and 38% of the NX650 windscreen. Those faces were fine. Before you act on a "culled" entry, look at the part, or compare it with `match.mjs --tweak "part:double"`.

Two faults tried earlier were **missed**, and show the limits. A mirror moved 60 mm up and out was not called floating because it then touched a neighbour: any contact counts as attached. A thin rack sunk 60 mm was reported at only 6% inside the tool bag, and not at all against the fender, because an open shell has no inside. A clean audit therefore does not prove that a bike is right; look at the photo sheets as well.

## Findings of the first pass

The ranked lists for the twelve bikes are working notes in `build/defects/` (not committed). The faults that many bikes share:

1. The tyre covers the rim flange, so every rim looks 18 to 25 mm too small in radius (`tire()` and `rimGeometry()` in `src/core/primitives.js`).
2. The cast rims of the FZ6, F 900 XR and Vitpilen 2024 are wound inside out (54 to 75% of their pixels culled).
3. The shell of the rectangular headlamp has a black cap in front of the reflector, so the lamps of six bikes look dead (`headlight()` in `src/core/primitives.js`). The glass itself is sound.
4. Mirrored left panels of the F 900 XR and FZ6 have inward normals and patchy shadows. Turn each sheet by its own direction; one flip for the whole left side breaks the FZ6 tank skirt.
5. The lower fork legs of the five dual-sport bikes stop at the axle; the real ones run 60 to 90 mm past it.
6. 12 to 19% of all triangles have no area. Drop them one triangle at a time: at a pole the other half of the quad is real.
