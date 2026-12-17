# Thumper Garage — 3D-model, workflow, and document research

**Date:** 16 December 2026
**Scope:** Honda XR650R (2000–2007), Honda XR650L (1993+), Yamaha XT600 late-1980s (types 2KF / 2NF), Suzuki DR650SE (1996+), Honda NX650 Dominator (1988–2002), plus the Honda RFVC family (XR600 / XL600 / XR650L / NX650), the Yamaha XT600 / XT500 engine, and the Suzuki DR650 engine.
**Project constraint this report respects:** the app is three.js in `/home/pegi4/Documents/motors3d`. No application code was edited. The live model contract (named parts, explode vectors, engine kinematics) is in [`ARCHITECTURE.md`](/home/pegi4/Documents/motors3d/ARCHITECTURE.md).

## How this was searched

Public web, Sketchfab’s public API (`https://api.sketchfab.com/v3/search` and per-model JSON), marketplace pages, GrabCAD mirrors, forum threads, Internet Archive, and CMSNL parts-fiche indexes. Sketchfab thumbnails were opened and looked at, because title search returns false hits.

**X.com access.** This environment has no X plugin connected (`t3_mcp_servers_read` returned an empty server list), so full-archive search (`search_posts_all`) was not available. X coverage below is from pages the public web has indexed, including status mirrors that quote `x.com` posts with ids. Where a claim comes from a mirror, both the mirror and the `https://x.com/{handle}/status/{id}` URL are given. Posts that were only described second-hand, without a status id, are marked as such.

OEM manuals and parts catalogues cited here are copyrighted by Honda, Yamaha, and Suzuki. The links are where enthusiasts and dealers publish or sell them. They are not open-data licences, and this report does not reproduce their drawings.

---

## 1. Bottom line

Nobody has published a dimensionally accurate, part-separated 3D model of any of these five motorcycles, and nobody has published their engine internals (piston, rod, crank, cams, valves, gearbox) as named solids.

What exists falls into four buckets:

| Bucket | What you actually get | Usable as the app’s geometry? |
|---|---|---|
| Paid DCC meshes (3ds Max / Blender) | Named exterior parts, “looks like the bike”, millimetre scene scale claimed on one DR650SE | Reference only. Editorial or stock licences. No internals. |
| Photogrammetry / Gaussian splats | One watertight-ish shell of a real bike, baked lighting, holes and floaters | Scale reference if you measure wheelbase. Not parts. |
| AI print meshes (STL/GLB) | One blob that resembles a dirt bike | No. Identity and dimensions are not trustworthy. |
| CAD “engine” uploads | A single solid, often a packaging envelope | No. File size and extension show they are not assemblies. |

The documents that *do* exist — OEM exploded parts fiches and workshop manuals — are the right source for part names, part counts, and the few numeric dimensions Honda/Yamaha/Suzuki actually print (bore, stroke, clearances, torque, some hose IDs). They are not 3D blueprints.

The pipeline that matches the app (named parts, explode, configurator, web) is: **spec table from the workshop manual → parametric solids for anything with a number → freeform bodywork blocked against a calibrated scan or orthographic photo → glTF with stable node names.** Section 6 is the concrete version.

---

## 2. Existing 3D models

Sketchfab searches on 16 Dec 2026: `XR650` returned **zero** models. `DR650` returned one. `RFVC` returned the robocyte engine plus an unrelated illustration. `honda xr` returned XR125 / XR400 game assets, not an XR650. `dominator` returned guns, laptops, and Psycho-Pass props, not the NX650.

### 2.1 Suzuki DR650 / DR650SE — the only bike with real exterior models

**Gonzo_3d — “Suzuki DR650SE 2015”, the one people actually buy**

- CGTrader: https://www.cgtrader.com/3d-models/vehicle/motorcycle/suzuki-dr650se-2015
- Same asset on TurboSquid, cited by a DR650 owner: https://www.turbosquid.com/3d-models/suzuki-dr650se-2015-dxf/864545 (TurboSquid returned 403 to a direct fetch; the Reddit post and a catalogue mirror agree on the id)
- Catalogue mirror with the spec block: https://cghub.one/item/suzuki-dr650se-2015
- Author handle: `gonzo-3d` / Gonzo_3d
- Published: 2014-11-05
- Price seen: $54.50 on CGTrader (listed as half of $109); mirror still shows $109
- **Polygons: 215,300. Vertices: 231,900**
- Formats: 3ds Max 2010 (scanline and V-Ray 2.0), 3DS, C4D, OBJ, FBX, DXF. No glTF, no Blender, no STEP
- Scene in millimetres; author says “accurately modeled according to the real motorcycle” and “all objects in the scene are named properly”
- Textures included (bodywork bitmap claimed at 5120×5120)
- **Licence: Editorial (no AI)** on CGTrader. Editorial means news, teaching, research — not a commercial product, game, or merchandise, unless you already own the depicted Suzuki IP. TurboSquid’s own editorial rules: https://blog.turbosquid.com/turbosquid-3d-model-license/ and https://www.turbosquid.com/help/en/articles/9937423-royalty-free-license-faq
- **Parts:** exterior objects are named. Nothing in the listing says the engine opens. Not rigged, not animated (mirror FAQ). Marked not for 3D printing
- Community reaction, Jan 2025, r/dr650: owners call the ~$100 models “alright” and “wasn’t super impressed”, and nobody had a free STL. https://www.reddit.com/r/dr650/comments/1i8h4sr/dr650_3d_model/

**3D CAD Browser — “Suzuki DR650SE”, 84 objects**

- https://www.3dcadbrowser.com/3d-model/suzuki-dr650se
- Uploaded by Jacob Forsythe, June 2022. Account required
- **235,734 polygons, 227,888 vertices, 84 objects, 20 materials, 0 textures, UVs: no**
- Formats: MAX, FBX, OBJ, BLEND, C4D
- Licence: site royalty-free; redistribution of source files not allowed. “Royalty-free” on a branded Suzuki still leaves trademark clearance on the buyer (same issue TurboSquid states in the FAQ above)
- **Parts:** 84 named-or-at-least-separate objects is the best public part split found for a DR650SE exterior. Still a polygon mesh, not CAD, and not internals

**yarankepang — “Suzuki 1993 DR650 Motorcycle SP43” (Sketchfab)**

- https://sketchfab.com/3d-models/suzuki-1993-dr650-motorcycle-sp43-f381256deeca4872966ba0cd5460f457
- API: https://api.sketchfab.com/v3/models/f381256deeca4872966ba0cd5460f457
- Author: [@yarankepang](https://sketchfab.com/yarankepang)
- Published 15 Jun 2023. This is the pre-SE DR650, model code SP43 (the SE is SP46)
- **192,662 faces, 99,888 vertices, 25 materials, 38 textures**
- Made from a 3D scan plus Blender retopology; Substance Painter on the important parts. German warning decals. Author says four months of work
- Thumbnail is a finished blue dual-sport with a real engine exterior, spokes, and decals — the best *looking* free-to-view DR of the set
- **Licence: none.** `isDownloadable: false`, `license: {}`. On Sketchfab that is view-and-embed only (Standard), plus a NoAI tag. Not CC-BY
- **Parts:** many materials, but it is a retopologised scan. No claim of an assembly tree or removable internals

**Ea-3d — “Suzuki DR650SE Dual-Sport Motorcycle” (CGTrader, treat as AI retail)**

- https://www.cgtrader.com/3d-models/vehicle/motorcycle/suzuki-dr650se-dual-sport-motorcycle-3d-model
- $19.99, royalty-free, published 2026-06-02
- Formats: STL 11.9 MB, OBJ, 3MF, FBX, USDZ, glTF 33.8 MB
- CGTrader “verified”, low-poly, “model is not 3D printable”
- The product text refers to itself as `image_499e5f.jpg` and reads like a generated caption. No polycount, no author method, no part list
- **Do not use as a dimension source**

**henryjaspr — “Dirt Bike Model”, free, “roughly based around DR650”**

- https://www.cgtrader.com/free-3d-models/vehicle/motorcycle/dirt-bike-model
- Published 2023-10-28. Royalty-free, no-AI. Blender 3.6 and OBJ. Textures made inside Blender
- Explicitly not an exact DR650

**Accessory CAD only (not the motorcycle)**

- GrabCAD “Suzuki DR 650 custom dashboard”: https://grabcad.com/library/suzuki-dr-650-custom-dashboard-1
- GrabCAD “DR 650 case saver and sprocket cover”: https://grabcad.com/library/dr-650-case-saver-and-sprocket-cover-1
- Thingiverse airbox covers: https://www.thingiverse.com/thing:6182201
- r/dr650 CAD request (Jan 2021) got no model: https://www.reddit.com/r/dr650/comments/l0nycj/dr650_cad_model/

**DR650 engine as its own CAD model:** not found. GrabCAD and Thingiverse searches return brackets and covers.

### 2.2 Yamaha XT600 — scans, plus one CC-BY mesh that does not look like a 2KF

**Aron Mimietz (`@_AronMimietz`) — “YAMAHA XT 600”, photogrammetry**

- https://sketchfab.com/3d-models/yamaha-xt-600-de8db81cc72e4572bfddd64313a0834a
- API: https://api.sketchfab.com/v3/models/de8db81cc72e4572bfddd64313a0834a
- Published 22 Jul 2023
- **553,094 triangles, 279,193 vertices, 5 materials, 2 textures**
- Author: “Scanned by Mavic 3.” Gaussian splat on Luma: https://lumalabs.ai/capture/f48029bb-2c8e-4c1c-a781-5afcd539c2b8?mode=sparkles
- Thumbnail is a real white/grey Yamaha dual-sport with “XT 600” on the side panel, steel tank, drum-or-disc front, luggage rack. That silhouette is the electric-start XT600E generation more than a late-1980s 2KF (the 2KF has a different headlight and tank). Still the best real-bike capture of an XT600-family machine found
- **Not downloadable. No CC licence** (view only)
- **Parts:** one scanned shell. Grass is part of the mesh

**Ignazio Pillitteri (`@gnaz`) — “Yamaha XT 600E”, free download**

- https://sketchfab.com/3d-models/yamaha-xt-600e-ca9e0ee6837249f6b259eb553d7701ee
- API confirms **CC Attribution 4.0**, downloadable, 147 downloads
- **21,591 faces, 10,898 vertices, 1 material, 1 texture**
- “Test of a 3D map scan… trimmed in Blender, exported glTF.” Published 20 Apr 2020. NoAI tag
- Useful only as a tiny reference mesh. Not a 2KF, not parts

**Loony (`@JIyHb`) — “Yamaha XT600E”, scan**

- https://sketchfab.com/3d-models/yamaha-xt600e-ee5d582082ab44d18369347cb541021c
- API: **981,400 faces, 492,522 vertices, 1 material, 1 texture**, not downloadable, no licence
- Description: “motorcycle scan”. Thumbnail is a messy photogrammetry of a purple/blue Yamaha, bars and headlight blown out. Single shell

**Juliano.Castro1 — “XT600 YAMAHA”, CC-BY, do not trust the name**

- https://sketchfab.com/3d-models/xt600-yamaha-16cdf4f32ce448fd933f924134bc9f3c
- Published 30 Oct 2026. **CC Attribution**. Downloadable (13 downloads at fetch time)
- **1,792,876 triangles, 897,206 vertices, 1 material, 0 textures**
- Caption (Portuguese): “probably the only model in the world as faithful as possible available on the internet and free”
- The thumbnail is a white clay modern motocross bike seen from the front: high fender, number plate, upside-down-looking forks. That is not a late-1980s XT600 (round headlight, low fender, steel tank, conventional forks). **One material means it is not a part assembly.** Treat as an unverified motocross mesh that happens to be titled XT600

**holzhof “xt600” / “xt600_alu” — false positives**

- https://sketchfab.com/3d-models/xt600-d3121ae8c997410c9f02467cc86a6f52 (771,493 faces, SketchUp source, not downloadable)
- The thumbnail is a castle playground by Holzhof, a playground-equipment company. Not a motorcycle. Listed so the next search does not waste a day on it

**Related, not an XT600: RaizVR “Yamaha TTR 600 cc (1999)”**

- https://sketchfab.com/3d-models/yamaha-ttr-600-cc-1999-5ac0fffbb29043358e676889ccef4b16
- Smartphone photogrammetry, RealityCapture. **83,242 faces**. Licence: **Editorial**. Sketchfab price field `4500` (Sketchfab stores cents, so $45.00). Not freely downloadable
- Author’s description says the TT600R engine “was basically a XT600 3TB engine” (the 1990s electric-start XT, not the 2KF). Exterior scan only. Wrong bike, right *family* if you ever need a photo-real shell of that later engine

**XT600 / XT500 engine CAD:** not found as a public assembly.

### 2.3 Honda XR650R and XR650L — no full bike, a few print trinkets

Sketchfab query `XR650`: empty.

**Cults — “XR650L Motorcycle” by Robodolly**

- https://cults3d.com/en/3d-model/art/xr650l-motorcycle
- Published 5 Sep 2025. Licence: **CULTS PU, no AI** (Cults’ private-use print licence, not CC-BY)
- One STL (`94.stl`). No polycount. A single print file is one mesh or a trivial split, not an OEM assembly

**Remeshy — “Honda XR650L Model”**

- https://remeshy.com/model/honda-xr650l-model-dfcde2e6
- Published 12 Nov 2026. Free STL and GLB. Creator: Anonymous
- The page itself says “AI-generated vehicle meshes may need manifold repair — this model has been auto-repaired by Remeshy”
- Not dimensioned, not named parts

**Thingiverse** returns accessories, not bikes:

- XR650L licence-plate mount: https://www.thingiverse.com/thing:4614755
- Another plate mount: https://www.thingiverse.com/thing:7302682

**Printables:** no full XR650R or XR650L turned up in this pass.

**XR650R full model:** not found on Sketchfab, CGTrader, GrabCAD, TurboSquid, or the print sites searched.

### 2.4 Honda NX650 Dominator — one serious Blender bike, and it is a tracker custom

**robocyte (David Ullmann) — “Street Cat #1”**

- Build thread: https://blenderartists.org/t/street-cat-1-honda-nx650-dominator-tracker-mod/682251
- Profile: https://www.artstation.com/robocyte (the project page itself did not resolve in search; the Blender Artists thread is the primary record)
- Posted 14 Jan 2017. More than a year of work. Blender, Cycles, Substance Painter/Designer. About 11 texture sets, mostly 4k
- It is a **tracker modification** of an NX650 (clubman bars, custom bodywork), not a stock Dominator
- On 22 Jan 2017 he posted the Blend file with clay shaders instead of the commercial textures, rigged for light posing with widgets from TimoShch: https://blenderartists.org/t/street-cat-1-honda-nx650-dominator-tracker-mod/682251?page=2
- He said he planned a free untextured upload to BlendSwap and CGTrader. No such listing was found in this pass, so the thread attachment is the distribution that is actually documented
- **Parts:** a hard-surface Blender scene, so objects are separate in the author’s file. Not claimed to be measured to the manual. Engine is the exterior (see next item), not a running internals rig
- Licence of the forum file: not stated as CC. It was shared for people to “have fun” inside a forum thread. Do not assume CC-BY

**robocyte — “Honda 650 cm³ RFVC motorcycle engine” (Sketchfab)**

- https://sketchfab.com/3d-models/honda-650-cm3-rfvc-motorcycle-engine-6e3d197367ec4c5bb2b0a72d0e2c6953
- API: published 26 Dec 2016. **571,296 faces, 573,973 vertices, 2 materials, 0 textures**
- Tags include `nx`, `blender`, `engine`. Description: “part of a bigger project (complete motorcycle)”
- Thumbnail is a clay exterior: radial-fin head, side covers, sump. **No case split, no piston, no valvetrain**
- **Not downloadable. No CC licence**

This is the correct engine *family* for the NX650 and the XR650L (air-cooled SOHC radial four-valve). It is the wrong engine for the XR650R (liquid-cooled, different cases).

**GrabCAD — “Honda NX650 RD02 Dominator insulator” by NPedrini**

- Indexed at https://3dsearch.net/designer/NPedrini (GrabCAD model title: “Honda NX650 RD02 Dominator insulator”)
- A rubber intake insulator, not the bike. RD02 is the 1988–1994 Dominator, which is the right generation

### 2.5 Honda RFVC / XR600 / XL600 “engine” CAD — a single solid, not an engine

**GrabCAD “Honda XR600/XL600/XL650R Engine”**

- https://grabcad.com/library/honda-xr600-xl600-xl650r-engine-1
- The GrabCAD page itself is behind a login wall and returned no description
- A public mirror of the same upload: https://www.lazystones.com/project/197496
- Uploader on the mirror: FL丶凌风, 15 Mar 2021, “0 coins”, SolidWorks 2018
- Files: `xl600_eng_assy.SLDPRT` **1.19 MB**, `xl600_eng_assy.STEP` **6.77 MB**, IGES 7.65 MB, Parasolid `.x_t` 1.79 MB, plus JPGs named “withkeepout block”
- **Read the extensions.** `.SLDPRT` is one part, not a `.SLDASM` assembly. 1.19 MB cannot hold a valvetrain. The JPG names say “keepout block”, which in packaging CAD means an envelope solid so a frame designer knows where the engine sits
- Title says XR600 / XL600 / XL650R. XL650R is not a production Honda name; the air-cooled 644 cc street/trail engine is the XR650L / NX650 / XL600 family. The liquid-cooled XR650R is a different motor. The filename `xl600_eng_assy` matches the older air-cooled lump
- **Parts separated: no. Internals: no. Licence: GrabCAD community upload; the mirror says free to download. Not an OEM file**

The closest *method* examples, on other Honda engines, are worth copying and the geometry is not:

- Marcos Armero, SolidWorks, Honda NSR125 JC20 top end as a real assembly (different bike): https://grabcad.com/marcos.armero/models and http://thetrxproject.blogspot.com.es/
- Twostroke500, GrabCAD, “Honda CR500 engine 3d scan” (a scan of a two-stroke, useful only as a reminder that people scan cases): https://3dsearch.net/designer/Twostroke500

### 2.6 What the inventory means for licensing

| Model | Licence you can actually rely on | Separate named parts | Internals | Dimensionally specified |
|---|---|---|---|---|
| Gonzo DR650SE 2015 | Editorial, paid | Exterior objects, named | No | Author claims mm scale; no drawing set |
| 3DCADBrowser DR650SE | Site royalty-free, account | 84 objects | No | No |
| yarankepang DR650 SP43 | View only, NoAI | Unlikely (retopo) | No | Scan scale, uncalibrated in the listing |
| Ea-3d DR650SE | Royalty-free, likely generated | Unknown | No | No |
| Mimietz XT600 | View only | No (scan) | No | Drone scan, no scale note |
| gnaz XT600E | **CC-BY 4.0** | No | No | Phone scan, 22k faces |
| Juliano “XT600” | **CC-BY** | No (1 material) | No | Visually not a 2KF |
| robocyte RFVC engine | View only | Exterior only, 2 materials | No | No |
| robocyte Street Cat | Forum share, not a stated CC licence | Yes, in the .blend | Exterior engine | No |
| Cults / Remeshy XR650L | Cults private-use / anonymous AI | No | No | No |
| GrabCAD XL600 “engine” | Community CAD, free on the mirror | **Single solid** | No | Envelope, not a drawing |

CC-BY still does not clear Honda, Yamaha, or Suzuki trademarks if the mesh reproduces logos. TurboSquid says that explicitly even for files they do not stamp “editorial”: https://www.turbosquid.com/help/en/articles/9937423-royalty-free-license-faq

---

## 3. How people build motorcycle 3D today

### 3.1 Blender hard-surface — separate objects, not measured parts

This is the dominant enthusiast path, and the courses describe it as visual, not metrological.

**Chris Kuhn, CG Cookie, “Modeling a Motorcycle”**
https://www.cgcookie.com/courses/modeling-a-motorcycle

The course page states the method in one sentence: block out fast against a background image, then let “looks right” beat “measured right”. The engine is “a reasonable facsimile” of fins, bolts, and hoses “from three feet away”. Parts are separate meshes (wheels by radial array, chain by segment spacing, cables as curves). That gives you an exploded view later, because objects exist. It does not give you bore, stroke, or a case that matches a gasket.

**Richard Yot, “Vintage Motorcycle Modelling in Blender”**
https://richardyot.com/vintage-motorcycle-modelling

Five hours and twenty-five minutes, subdivision surfaces, Loop Tools, modifiers. The subject is a vintage bike used as a hard-surface obstacle course. No service-manual step.

**HI50U / HI50UFACTORY, 24 Oct 2025 (Japanese, the most practical write-up found)**
https://note.com/hi50u/n/n516da047a931

Workflow, aimed at VRChat budgets of about 100k triangles per vehicle:

1. Scan the real bike with Polycam (https://poly.cam/). Scaniverse is mentioned as better; iPhone LiDAR as the luxury version.
2. Overcast daylight, many photos, avoid gloss black (it scans as dents).
3. Import the scan, **scale it to the known wheelbase**, retopologise over it. Photos fix details the scan smears. The author explicitly prefers this to orthographics because “drawings are shifted or wrong, and photos have perspective”.
4. Bevel every hard edge. Give cowl and fender edges thickness.
5. Panel splits: https://youtu.be/4_NIiqfUEcM
6. Tyre tread as texture unless it is a real knobby.
7. Merge objects except the ones that must move or be swapped. That last point is the opposite of Thumper Garage: a configurator wants the split kept.

**Manuel Scussel, Shineray 125 dirt bike (student portfolio, 2021)**
https://www.therookies.co/projects/26974
Timelapse playlist: https://youtube.com/playlist?list=PL1p6yasS7JUL-qQptDqjFDUaX2U51SB8F

Blockout from photos, kitbash of bolts, cables in Maya, UDIM. Same lesson: reference photos, not a drawing, and the engine was the hard part because the photos were soft.

**Exploded-view shows (visual, not these bikes)**

- ArtStation, “Motorcycle Engine Exploded View”, Blender/Cycles, “2 days… with accurate scaling”: https://candyman5757.artstation.com/projects/kNN2oy — scaling is claimed, no drawing is linked, and it is not one of these engines
- Fab.com SKB-X1 adventure bike: 132 objects, 418k triangles, exploded-view animation, Blender 5.2. The listing is marked **Generated with AI: Yes**. https://www.fab.com/listings/9cb01e7a-d70d-460b-96f6-a594a9765558
- Sketchfab collection that includes an “aprilia rsv4 exploded view” next to raw photogrammetry scans, which is how the community files both: https://sketchfab.com/spyder/collections/moto-49d166ed41dd47e59ef179fbed6bb277

**Named parts: yes, if the artist bothers. Dimensional accuracy: only where a scan was scaled, and only on the outside surface.**

### 3.2 CAD from service-manual dimensions (Fusion 360, Onshape, SolidWorks)

This is the path that produces solids with real millimetres and a feature tree. It is also rare for whole motorcycles, because a workshop manual gives sections and clearances, not a surface loft of the tank.

What manuals *do* dimension, and therefore what CAD can honestly rebuild:

- Bore, stroke, rod length where printed, piston oversizes, valve sizes, cam timing marks, compression height if given
- Fastener patterns that appear as “12 × 34 × 5.6” (ID × OD × thickness) in Suzuki catalogues. The DR650SEK6 preface says dimensions in the catalogue are millimetres: http://mxrob.com/DR650Parts_05-09.pdf
- Gasket outlines, if you scan the paper gasket or the fiche plate and scale it to a known bolt circle
- Frame hard points you can measure on a real bike (axles, swingarm pivot, steering head) and then drive tubes through

What they do not give: a NURBS tank, the exact fin profile, or cast case styling. Those stay freeform, matched to photos or a scan, and then boolean-cut to the parametric guts.

Marcos Armero’s NSR125 (SolidWorks, part by part, blogged) is the public proof that a patient person will model one Honda top end this way. Nobody has done it in public for the RFVC 650, the XT600, or the DR650.

GrabCAD’s licence is “uploaded by users, not affiliated with the manufacturer”: stated on every library page, for example https://grabcad.com/library/honda-xr600-xl600-xl650r-engine-1

**Named parts: yes (each solid is a part). Dimensional accuracy: yes for the features you typed in from the manual; no for styling you eyeballed.**

### 3.3 Photogrammetry, Gaussian splatting, LiDAR

| Method | What came back for these bikes | Separate parts | Scale |
|---|---|---|---|
| Drone photo + Luma Gaussian splat | Mimietz XT600, Mavic 3, Luma capture linked above | No | Not stated |
| Phone photogrammetry, RealityCapture | RaizVR TTR600 | No | Not stated |
| Phone / “3D map” scan, Blender cleanup | gnaz XT600E, JIyHb XT600E | No | No |
| Scan then retopo | yarankepang DR650 SP43 (4 months) | Materials, not an assembly | Unknown |
| Polycam / Scaniverse as an underlay | HI50U note; Pete Oxenham on X (below) | You model the parts yourself on top | Calibrate to wheelbase, then check |

A splat or a photo mesh is one surface. Fins fuse, spokes become ribbons, the engine interior does not exist, and glossy paint dents the mesh. HI50U’s fix — scale to wheelbase, retopo, keep moving parts separate — is the correct use of a scan in this project.

**Splat-to-mesh tools (2026), still one mesh at the end:**

- Splat Stage V2, Blender 5.3 add-on. Import Gaussian PLY/SPZ, extract a region, wrap a closed mesh, hard-surface retopo, bake, export GLB/FBX/OBJ. https://superhivemarket.com/products/splat-stage
- Polycam: https://poly.cam/
- Luma AI captures, as used by Mimietz: https://lumalabs.ai/

Instagram example of the same habit on a different bike (Ducati Monster, Scaniverse, Gaussian splat to point cloud): https://www.instagram.com/brianmkelly_/p/C-ir2jyPb_E/

Reddit, Sep 2025, someone retopologising a motorcycle scan for printing: https://www.reddit.com/r/blender/comments/1nn2p3d/wip_working_on_optimizing_3d_scan_of_my/

**Named OEM parts: no, unless a human models them afterwards. Accuracy: the outside surface can be within a few millimetres after a wheelbase calibration; iPhone LiDAR is worse than a photo scan on small mechanical detail, and both miss bores.**

### 3.4 What people on X are doing in late 2026

Two indexed posts are the current practice. Both are Hondas, neither is one of the five bikes, and both say the same thing: the scan is a reference, the model is rebuilt, and you do not trust the first dimensions.

**Pete Oxenham, `@peteoxenham`, 14 Dec 2026**
https://x.com/peteoxenham/status/2132478275188564208
Mirror with the thread: https://teapawt.org/peteoxenham/status/2132478275188564208

He is modeling his Honda CB450 from an iPhone LiDAR scan in Polycam, with an agent (“astra” / “solidcraft”, 7,464 parameters so far), so he can design parts. He says he will do dimensional checks and may borrow a better scanner. Replies that matter:

- `@swiftcarcompany`: “Scanning is easy. STL to something useful is hard.” He did scan-to-CAD on an R1 around 2012 with a Creaform structured-light scanner.
- `@Matus1976`: “Definitely going to have to double check all the measurements… best guessing on many.”
- `@tweetsbynelmer`: AI output looks believable and does not understand how the machine works.
- Oxenham’s answer: he is testing against real parts, “cute renders are useless.”
- `@marekpelka` points at CNC Kitchen’s ScanRuler for putting a scale in the scan: https://github.com/CNCKitchen/scanruler (the reply’s shortened link).

**Max, `@maxt3chno`, 10 Dec 2026**
https://x.com/maxt3chno/status/2131172317036433486
Mirror: https://www.teapawt.org/maxt3chno/status/2131172317036433486

An agent driving Blender through an MCP, 38 minutes, fictional cyberpunk bike. The prompt requires separate objects for every moving part, real bolt geometry, panel thickness, under about 800k triangles, instanced fasteners. That is a configurator-shaped scene graph. It is not a measured motorcycle. The prompt tells the agent to invent whatever the reference image does not show.

**Also indexed, not a status id I could confirm**

- `@DemNikoArt` rigging a bike suspension in Blender, discussed on a video mirror dated 28 May 2026. The fork is a rigid axis; he says he cheated the constraint. https://www.24vids.com/video/saw-recently-an-interesting-bike-and-had-to-recreate-its-suspension-and-add-it-p-tw-2059991139109736532 — useful as a warning that “it articulates” and “the pivot is in the right place” are different problems. The original status URL was not in the mirror.

**X posts specifically about XR650 / XT600 / DR650 / NX650 3D models:** none indexed. The conversation about these bikes on the public web is in the forums in section 4, not on X.

### 3.5 AI image-to-3D, December 2026 — pretty shells, wrong machines

Comparison write-up used for the version numbers below (1 Dec 2026): https://agentpedia.codes/blog/best-ai-3d-model-generators-meshy-tripo-hunyuan3d-2026
Shorter table (8 Dec 2026): https://mint.gg/compare/meshy-vs-tripo-vs-rodin-vs-hunyuan3d
Paper index: https://github.com/hitcslj/Awesome-AIGC-3D/blob/v2/README.md

| Tool | What it is in Dec 2026 | Mechanical parts |
|---|---|---|
| **Meshy 7.5 / 7.1** | Hosted text/image-to-3D, API, CLI | One textured mesh. Good enough for a thumbnail bike. Fins, spokes, and fasteners melt. |
| **Tripo** | Hosted, fast image-to-3D. TripoSG is the backbone PartCrafter compares against | Same. A part split is a research add-on, not the product default. |
| **Rodin / Hyper3D Gen-2.5** | Deemos. Gen-2.5 announced on X on 19 May 2026 (cited by the Agentpedia piece; original status not re-fetched). Changelog through Nov 2026 adds agent mode, rigging, a low-poly “artist topology” tool. Press numbers of “10 million polygons” are second-hand | Topology control is the interesting bit for a web asset. It still does not know a 100 mm bore. |
| **Hunyuan3D 2.1** (open weights) | https://github.com/Tencent-Hunyuan/Hunyuan3D-2 — Blender add-on, PBR, training code. **Community licence excludes the EU, UK, and South Korea**, and a service over 1M MAU needs Tencent’s permission. https://github.com/Tencent-Hunyuan/Hunyuan3D-2/blob/main/LICENSE | One mesh. Licence is a problem for a European project before quality is. |
| **Hy3D 3.6** (hosted only) | `@TencentHunyuan` posted a release note on 30 Nov 2026, per Agentpedia. No open weights found for the 3.x line. Aimed at characters, creatures, clothing, props | Not a CAD system. |
| **TRELLIS.2** (Microsoft, 4B) | https://github.com/microsoft/TRELLIS.2 — MIT, O-Voxel, full PBR, needs ≥24 GB NVIDIA, Linux. Repo created 26 Nov 2025. Agentpedia notes it ranks *behind* older TRELLIS variants on 3D Arena | Sharp features are better than 2024 image-to-3D. Still one asset, no part numbers, no dimensions. |

**Part-aware research, which is the only AI work that even tries “separate parts”:**

- **PartCrafter**, NeurIPS 2025. One image in, several semantically distinct meshes out, including some occluded parts. Built on TripoSG. https://proceedings.neurips.cc/paper_files/paper/2025/file/32cc61322f1e2f56f989d29ccc7cfbb7-Paper-Conference.pdf — project page linked from the paper as https://wgsxm.github.io/projects/partcrafter
- **HoloPart**, ICLR 2026 (VAST / HKU). Takes an already segmented mesh and completes each part so the hidden back exists. https://proceedings.iclr.cc/paper_files/paper/2026/file/56280ad5fb53967fd55e4ba1b1cfc418-Paper-Conference.pdf
- The Awesome-AIGC-3D table also lists SAMPart3D, X-Part, and PartGen (2024–2025) as segmentation / decomposition, not as dimensioned reconstruction: https://github.com/hitcslj/Awesome-AIGC-3D/blob/v2/README.md

Trained on Objaverse, ShapeNet, and ABO. A “part” in that literature is “the wheel” or “the tank”, and the wheel it invents will not be a 21-inch DID rim with the right spoke count. Occluded engine internals are hallucinated geometry. **None of these produce dimensionally accurate, catalogue-named parts.**

The Remeshy XR650L and the Ea-3d DR650SE are what this looks like when it hits a marketplace: a single mesh with a confident title.

### 3.6 Code-generated CAD

This is the approach that lines up with the app’s existing parametric `BikeModel`.

| Tool | Repo | Licence | Role here |
|---|---|---|---|
| **build123d** | https://github.com/gumyr/build123d | Apache-2.0 (Open Cascade itself is a separate licence; read it before shipping) | Algebraic solids: piston, pin, rod, gears, axles, fasteners. Export STEP and STL |
| **CadQuery** | https://github.com/CadQuery/cadquery | Apache-2.0 | Same kernel family, more widespread examples. Heavier API |
| **OpenSCAD** | https://openscad.org/ and https://github.com/openscad/openscad | GPL | Fine for a one-off bracket. Weak at the filleted castings these engines are made of |
| **Blender Python** | https://docs.blender.org/api/current/ | Blender is GPL; a script that drives it is how robocyte-scale scenes get repeated bolts and radial fins | Best for the freeform parts and for emitting a named glTF |

A piston is `bore`, `compression height`, `pin diameter`, `ring grooves`. A crank is `stroke`, `journal diameters`, `balance factor`. Those numbers live in the workshop manual. Five bikes share a handful of generators (telescopic fork, spoked wheel, swingarm, chain, exhaust cone) and three different cylinder heads (RFVC air-cooled, XR650R liquid-cooled radial valve, XT and DR conventional 4-valve). Code is how the shared ones stay consistent.

**Named parts: yes, because you named the function. Accuracy: exactly the numbers you passed in, and no better.**

### 3.7 three.js / glTF exploded views and configurators

The delivery format is settled. The official loader already speaks the extensions this app will want.

- three.js `GLTFLoader` documents Draco, Meshopt, quantization, Basis/KTX2: https://github.com/mrdoob/three.js/blob/740dd76c/docs/pages/GLTFLoader.html
- Materials variants, the shoe demo (Shopify sample). This is how a tank changes colour without a second mesh: https://threejs.org/examples/webgl_loader_gltf_variants.html
- Extension spec: `KHR_materials_variants` https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_variants
- glTF Transform (MIT), the tool that optimises without destroying names if you tell it not to join: https://github.com/donmccurdy/glTF-Transform and https://gltf-transform.dev
- meshoptimizer / gltfpack (MIT): https://github.com/zeux/meshoptimizer
- Practical wiring (Draco vs Meshopt vs KTX2), Sep 2026: https://www.zachsimms.com/typescript/three-js/models-animation/

**Worked configurators**

- `gorhorvat/product-configurator-3d` — explode slider, per-node tint, the part id must match a glTF node name. Documents the trap: https://github.com/gorhorvat/product-configurator-3d
- `ahmettasdemirusa/threejs-product-skills` — variants, URL state, and a warning that `gltf-transform optimize --join` merges meshes (their mug went from 8 meshes to 4). https://github.com/ahmettasdemirusa/threejs-product-skills
- `<model-viewer>` if a later marketing page needs AR without three.js: https://github.com/google/model-viewer

**Draco vs Meshopt for this app.** Meshopt decodes faster and keeps animation (the crank) in better shape; Draco is smaller on huge static meshes. A five-bike garage that animates pistons wants **Meshopt**, and it wants `--join` turned off so `crank`, `piston`, and `tank` stay separate nodes. Quantise positions only after the explode offsets and the kinematic pivots are in the node transforms, not baked into the vertices.

The app already explodes by per-part vectors in bike space (`explode: [x,y,z]` on `BikeModel`), staged like a fiche (bodywork first, internals last). A radial “explode from centroid” configurator, which is what the GitHub examples do, looks wrong on a motorcycle: the front wheel should go forward, the engine should drop, the cam should slide along its axis. Keep the authored vectors. Do not replace them with a generic explode.

**Named parts: yes, if the glTF nodes are named and not joined. Accuracy: whatever the source geometry had. glTF does not add it.**

---

## 4. Where the original documents are

Dealer fiches are the everyday source. They are exploded diagrams with part numbers, quantities, and sometimes a size in the description column. They are drawings of the *assembly order*, not dimensioned blueprints, and the Suzuki preface says so: illustrations are “for ready reference of spare parts number, not to be used as an assembly manual.”

### 4.1 Honda XR650R (2000–2007)

| Document | Where |
|---|---|
| Parts fiche, diagram index (air cleaner through wire harness) | https://www.xr650r.co.uk/drawings/drawings.shtml |
| Same site, part numbers and GBP prices | https://www.xr650r.co.uk/partslist/partslist.htm |
| CMSNL 2002 general-export fiche (same plate set: crankshaft/piston, water pump, radiator) | https://www.cmsnl.com/honda-xr650r-2002-2-general-export-kph-ssw_model6934/partslist/ |
| Shop manual PDF, issue February 2000, hosted by CycleChaos. Copyright Honda. Sections run through crankcase/crankshaft/balancer and valves | https://www.cyclechaos.com/images/3/30/Honda_XR650R_service_manual.pdf |
| US dealer diagrams | https://www.partzilla.com/ (OEM fiche by model; the dirt-bike landing page is https://www.partzilla.com/lp/dirt-bike-parts) |

The R fiche is the liquid-cooled bike: radiator, thermostat, water pump, kick-starter spindle. Do not reuse XR650L crank or head solids for it.

### 4.2 Honda XR650L (1993+, still the same bike)

| Document | Where |
|---|---|
| CMSNL 1995 USA fiche. Plates include balancer, starter clutch, crankshaft, cylinder head, valves | https://www.cmsnl.com/honda-xr650l-1995-s-usa_model7791/partslist/ |
| CMSNL 1994 USA fiche | https://www.cmsnl.com/honda-xr650l-1994-r-usa_model7790/partslist/ |
| Official workshop manual, Honda part **61MY600**, superseded by **61MY601**, sold as a book | https://www.cmsnl.com/products/sm-xr650l-e_61my600/ |
| Service manual scan on Internet Archive | https://archive.org/details/honda-xr-650-l-service-manual |
| Colour tables on the CMSNL fiche cover 1993 through 2000, which is the configurator’s paint list for the early years | the 1995 fiche above |

ThumperTalk and ADVrider are where PDF copies of 61MY601 circulate. Search those boards for “XR650L service manual” rather than trusting a random file host. XRs Only (https://www.xrsonly.com/) is the US specialist for the R and the L; their catalogue is aftermarket, and they point people at Honda diagrams for OEM numbers.

### 4.3 Honda NX650 Dominator (1988–2002)

Two generations. RD02 is 1988–1994. RD08 is the later twin-disc / restyled bike through 2002. The engine is the air-cooled RFVC family shared with the XR650L, not the XR650R.

| Document | Where |
|---|---|
| CMSNL 1988 USA (J) fiche: balancer, crankshaft, cylinder head, valve, cowl | https://www.cmsnl.com/honda-nx650-dominator-1988-j-usa_model1096/partslist/ |
| Model family page | https://www.cmsnl.com/nx650_model279/info/ |
| English service manual, 1988–1989, 252 pages, 47 MB, on a Honda club download index | https://en.club-honda.eu/manual_download.php?id=375 and the index https://en.club-honda.eu/manuals.php?ddlb_model=233 |
| GrabCAD insulator tagged RD02 | https://3dsearch.net/designer/NPedrini |

German workshop-manual scans are the usual RD08 source on European forums (Dominator clubs, ADVrider “NX650” threads). A public Archive.org item for the RD08 manual did not turn up in this pass.

### 4.4 Yamaha XT600, late 1980s, 2KF / 2NF

| Document | Where |
|---|---|
| CMSNL parts fiche, **XT600 1987 2KF Europe** (catalogue 272KF-300E2). Plates include crankshaft/piston, cylinder head, oil pump, and “side cover / oil tank” (the dry-sump frame tank) | https://www.cmsnl.com/yamaha-xt600-1987-2kf-europe-272kf300e2_model37387/partslist/ |
| Model family page | https://www.cmsnl.com/xt600_model16849/info/ |
| Exploded-drawing PDFs, German club site. **XT600 43F 1983–1986 (–1989 USA)**, XT600E 3TB/3UW 1990–1995, TT600 36A | https://xt600.de/xt_werkstatt/_technische-referenz/-explosionszeichnungen/index.htm |
| German repair manual, XT600E from 1990 (the electric-start bike, **not** the 2KF) | https://archive.org/details/printermanual-yamaha-xt-600-e-reparatur-anleitung-ab-bj.-1990- |
| Dealer microfiche of the official workshop manual, type **2KF**, part **2KF-MG1**, German, sold used | https://shop.haecker-motorsport.de/en/products/yamaha-werkstatthandbuch-xt600-xt-600-bj-1984-1986-microfich |
| Forum where 2KF parts-list PDFs get handed around | https://www.tenere.co.uk/forum/viewtopic.php?start=20&t=429 |

**2NF** did not appear as its own CMSNL model page in this pass. On the XT/Ténéré boards, 2NF is discussed as a sibling type code of the same generation (often a market or power variant). Use the 2KF fiche for the chassis and engine layout, then confirm the 2NF parts prefix on CMSNL or a Yamaha dealer before modeling a part that changed between the two (ignition, carb, exhaust, gearing).

The 43F drawings on xt600.de are the previous type and are the right exploded reference for a mid-1980s bike. The project’s “late 1980s 2KF/2NF” should start from the 2KF fiche, not from the 3TB XT600E, and not from the Mimietz scan if that scan is an E-model.

### 4.5 Suzuki DR650SE (1996+)

The engine and chassis are famously unchanged; fiches from 2005 still order 2024 parts, which DRRiders repeats constantly.

| Document | Where |
|---|---|
| CMSNL 2006 USA (K6) fiche: crank balancer, oil cooler, starter motor, cylinder head | https://www.cmsnl.com/suzuki-dr650se-2006-k6-usa-e03_model15962/partslist/ |
| Parts catalogue PDF, DR650SEK6, 2005–2009, 1st edition. Posted by `@mxrob` on DRRiders, 8 Jan 2017 | Thread: https://drriders.com/96-up-parts-manual-t26823.html — file: http://mxrob.com/DR650Parts_05-09.pdf |
| Later catalogue, DR650 K7/K8/K9/L0, 5th edition, April 2010, Spanish | https://www.moto4.ru/downloads/Suzuki-DR650SE-parts-catalog.pdf |
| Factory service manual, paper, sold by ProCycle ($96.95 at fetch) | https://procycle.us/product/52-service-repair-manual-factory-suzuki |
| DRRiders keeps a **corrected** PDF (editions up to v2.1) and will only send the link by private message. They also say Suzuki has asked them to take the uncorrected service manual down before | https://drriders.com/hello-all-t30751.html |
| Owner’s manual for a 2024 bike: the owner downloaded it from Suzuki’s own site | same DRRiders thread |
| Suzuki publication cross-reference (manual numbers, not the PDF). DR650SER service manual is listed as **99500-01294-03E** in a 1990s Suzuki publications index scanned on Archive.org | https://archive.org/stream/suzuki_gsx_r750w_PRS/suzuki_gsx_r750w_PRS_djvu.txt (search `DR650SER`) |
| DR600S 1985 manual, the ancestor engine, on Archive.org. Useful for the earlier bottom end, wrong for an SE | https://archive.org/details/dr600s_manual_English |
| Third-party “1996–2009 PDF” index. These sites republish factory books; treat the file as copyrighted and check it against the ProCycle book | https://suzukservicemanuals.com/suzuki-dr600s-dr650se-service-repair-manuals/ |

Forums: https://drriders.com/ and the ADVrider DR650 thread. ProCycle (https://procycle.us/) is the specialist dealer and the reliable place to buy the real manual.

### 4.6 Official manufacturer doors

These sell parts and owner’s manuals. They do not hand out workshop manuals or CAD.

- Honda powersports (US): https://www.powersports.honda.com/
- Honda common service manual (theory, all models, 1988, **not** model-specific dimensions), Archive.org, part 61CM000C: https://archive.org/details/service_manual_for_all_Honda_moto_common_parts
- CMSNL as the European fiche that actually renders for all five bikes: https://www.cmsnl.com/
- Partzilla for US Honda / Yamaha / Suzuki diagrams: https://www.partzilla.com/
- Yamaha’s own consumer site is where owners download the owner’s manual; the workshop manual remains a dealer book (the 2KF-MG1 microfiche above)
- Suzuki owner’s manuals via the national Suzuki site; the shop manual via ProCycle or a dealer

Helm (https://www.helminc.com/) is the historic US printer of Honda manuals. Availability of the XR books there changes; CMSNL’s 61MY600 / 61MY601 is the confirmed part number for the L.

### 4.7 Engine families, so parts are not copied across the wrong bike

This is the modeling consequence of the fiches, not a substitute for the spec table in `src/data/specs.js`.

| Bike | Engine the fiche describes | Shares solids with |
|---|---|---|
| XR650L | Air-cooled SOHC, radial four-valve, dry sump, electric start, balancer | NX650 cases and top end are the same family (XR600 / XL600). Not the R |
| NX650 | Same air-cooled RFVC family. RD02 fiche has a balancer and no radiator | XR650L top end, with different covers, carb, and chassis |
| XR650R | Liquid-cooled, kick start, water pump, radiator, aluminium frame | Nothing in the other four |
| XT600 2KF | Air-cooled SOHC four-valve, oil carried in the frame side tank | Later XT600E / TT600R are developments, not the same castings |
| DR650SE | Air-cooled SOHC four-valve, wet sump, oil cooler, electric start, balancer | Its own family from 1996 onward. Bore and stroke being in the same class as the Honda does not make the parts interchangeable |

---

## 5. Orthographic drawings and open datasets

There is no open, dimensioned, three-view engineering dataset for these five bikes. What exists is signwriter art and panel templates.

| Drawing | Views | Scale | Licence / price | Use |
|---|---|---|---|---|
| Suzuki DR650S, the-blueprints.com. “2022–present”, which is the current SE shape | front, top, rear, side | 1:10 | Paid, about $27. AI, EPS, PDF, SVG, DWG, DXF. https://www.the-blueprints.com/vectordrawings/show/26564/suzuki_dr650s/ | Block the silhouette. Not a measured frame drawing. Their note says car drawings are dimensioned in mm; this motorcycle page states scale, not a dimension set |
| Honda XR650L, vector-templates.com, “2016” | side only | 1:10 | Paid, about €16. https://www.vector-templates.com/templates/show/honda_xr650l/16213/ | Side profile only |
| XR650L graphics templates (shrouds, fenders, number plates) | flattened panels | claimed 1:1 or “OEM panel” | Paid commercial templates, for vinyl, not for a vehicle model. Example: https://www.krazygraphics.com/products/honda-xr650l-graphics-template-2015-2020 and https://mototemplatepro.com/product/honda-xr-650l-1993-2025-vector and https://vectortemplatestore.com/product/xr650-2000-04 | Decal UV reference for the L, and a check on panel outlines. The “1993–2025” one-template claims should be treated skeptically: plastics did change |

Not found, after searching Sketchfab, GrabCAD, the-blueprints, and the open web:

- A free three-view of the XR650R, the NX650, or the 2KF XT600
- A STEP chassis of any of the five
- A LiDAR or photogrammetry dataset with a calibrated scale bar
- An Open Street Map / academic scan archive entry

Brochure side views exist inside period Honda/Yamaha/Suzuki sales brochures (Archive.org magazine scans, Cycle World road tests). They are perspective-free *enough* to block a tank if you scale the wheelbase to the published number, and they are not CAD. HI50U’s article is right that they are often slightly wrong; use them to start, then correct against a measured bike or a calibrated scan.

The project’s own photos in `reference/` (`xr650_*`, `xt600_*`, `dr650se_*`, `nx650_*`) are the licensed-by-the-owner reference. They are perspective photographs. They become a scale reference only after the wheelbase in the spec table is used to set the camera-match.

---

## 6. Recommended pipeline

### 6.1 The choice

Build the bikes in the parametric system the repo already has (`BikeModel`, named parts, authored explode vectors, slider-crank kinematics). Use CAD and scans as measuring tools. Do not import a marketplace mesh as the motorcycle.

Reasons, tied to the contract in `ARCHITECTURE.md`:

- The runtime needs a piston at TDC, a rod length, and a crank angle. A 215k-triangle DR650 from 2014 does not have those nodes, and its licence is editorial.
- Five bikes must share wheels, forks, chain, and fasteners or the garage will look like five different artists. A function does that. Five downloaded files do not.
- Explode vectors are part of the design (body up, engine down, valvetrain along the cam axis). They want to be authored next to the part, which is what `addPart({ explode })` already is.
- A later configurator is a list of node names plus `KHR_materials_variants` (paint, wheel colour, seat). Names have to be stable from day one.

### 6.2 Concrete stages

**Stage A — one spec module per bike, before any mesh.**
Source order: workshop manual (bore, stroke, compression, valve sizes, clearances, wheelbase, rake, trail, travel), then the fiche (part names and the few millimetre callouts), then a brochure for colours. Put the numbers in `src/data/specs.js` as the architecture already describes. Variant to model, so the fiche year is fixed:

- XR650R: 2000–2007, pick one year and one market (the 2002 CMSNL general-export fiche is a good pin)
- XR650L: a single year from the 1993–2000 colour tables, and say so. The bike barely changed; the colour did
- XT600: 1987 2KF Europe, catalogue 272KF-300E2, unless a 2NF fiche turns up a real difference
- DR650SE: any year from 1996 on for the mechanicals; pin colours to one K-model (the K6 fiche)
- NX650: RD02 (1988 fiche) or RD08, not a blend of both

**Stage B — parametric solids for everything with a number.**
build123d or CadQuery for the parts that must be true, exported to glTF or generated directly as three.js geometry (the repo is already plain JS and three.js, so a second kernel is only worth it if you want STEP for later CNC or for checking a gasket).

Generate, from the spec:

- Cylinder, piston, pin, rings, rod, crank, cam, valves, buckets or rockers, balancer where the fiche has one
- Wheel: rim diameter, bead, hub, spoke count, rotor diameter
- Fork: tube diameter, travel, axle offset
- Swingarm length and pivot, from the measured hard points

RFVC heads (L and NX) are a radial-valve generator. The R head is a different generator (liquid-cooled, different included angle — read it from the R manual, do not copy the L). The XT and the DR are conventional two-intake two-exhaust heads, different from each other.

**Stage C — one calibrated exterior reference per bike.**
Priority:

1. A real bike, Polycam or a photo set, scaled to the manual wheelbase. HI50U’s method: https://note.com/hi50u/n/n516da047a931. Put a scale bar in the scan (ScanRuler: https://github.com/CNCKitchen/scanruler). This is what `@peteoxenham` is doing, and his thread is the caution: check the scan before you believe it. https://x.com/peteoxenham/status/2132478275188564208
2. Where no bike is available: the paid side/three-view (DR650S on the-blueprints, XR650L side on vector-templates) plus the project’s `reference/` photos, camera-matched in Blender.
3. The Mimietz XT scan and the yarankepang DR scan are look-dev only. One is not downloadable and looks like an E-model; the other is a 1993 SP43, not an SE, and is view-only.

Do not run the reference photos through TRELLIS, Hunyuan, Meshy, Rodin, or Tripo and keep the mesh. Use those tools, if at all, to see a lighting study. PartCrafter will not name a camshaft.

**Stage D — freeform shells in Blender, snapped to the calibrated reference.**
Tank, seat, fenders, shrouds, exhaust header, cases’ outer styling. Bevel and thickness as in the HI50U note and the CG Cookie course, but do not follow CG Cookie’s “abandon the drawing” rule for hard points. Cases should be boolean shells around the parametric guts so the crank actually fits.

Export **one glTF node per `addPart` id**. No modifiers left applied in a way that merges the piston into the cylinder. Blender’s glTF exporter will do this if objects are separate and named.

**Stage E — explode and kinematics stay in `BikeModel`.**
Author `explode` from the fiche reading order: plastics and tank first (`explodeDelay` small), then wheels, then engine out the bottom, then valvetrain along the cylinder axis, then crank along Z. That is the workshop-manual reading the architecture asks for. A radial explode from the GitHub configurator examples is the wrong default.

**Stage F — web delivery, when a bike is worth exporting.**

```text
gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress webp
```

Do not pass the default join. Confirm with `gltf-transform inspect` that node names survived. Wire `MeshoptDecoder` before load. Paint and wheel colour as `KHR_materials_variants` on the tank, fenders, and rims, which is the three.js shoe example. Keep the kinematic meshes (crank, rod, piston, valves) uncompressed enough that a 1 mm journal does not quantise into an oval; if Meshopt quantization moves a pivot, store the pivot on the node and the mesh in local space, which the architecture already requires.

**Stage G — configurator, later.**
Stable ids (`tank`, `front_rim`, `seat`). Variants for Honda colours taken from the CMSNL colour-table plates. Wheel swaps are a second mesh under the same axle node, not a scale of the first wheel. The `gorhorvat` configurator shows the node-name rule; the threejs-product-skills repo shows the `--join` failure mode.

### 6.3 What not to spend money on first

- The Gonzo DR650SE, until someone needs a lighting reference and accepts an editorial licence. It will not become the simulator.
- Any AI STL titled XR650L.
- The GrabCAD “XL600 engine”. It is a keepout solid.
- Hunyuan3D weights, if the project is used in the EU. The licence says it does not apply there.

### 6.4 Pros and cons of the realistic alternatives

| Pipeline | Pros | Cons | Accuracy | Named parts |
|---|---|---|---|---|
| **A–G above (recommended)** | Matches the code contract, five bikes stay consistent, explode and configurator fall out of the names | Slow. Bodywork is still an art job. Needs at least one real bike or a good photo set per model | As good as the manual numbers plus the scale check | Yes |
| Buy Gonzo + 3DCADBrowser and remodel | A head start on the DR650SE silhouette | Editorial licence, no internals, wrong format, teaches nothing about the other four bikes | Visual | Partial, and not your names |
| Scan every bike, retopo | Best exterior truth | No internals, needs the motorcycles, months per bike (yarankepang: four months for one DR) | Exterior, after calibration | Only if you retopo as parts |
| AI image-to-3D, then split with PartCrafter | An afternoon per bike | Wrong bore, fused spokes, invented insides, messy licence (Hunyuan vs EU) | Not usable | Semantic chunks, not part numbers |
| Pure Blender, eye-matched, CG Cookie style | Fastest pretty bike | The course tells you to leave the drawing. Kinematics will be off | “Looks right” | Yes if you don’t merge |
| Pure OpenSCAD for the whole bike | One text file | Castings and tanks are miserable in CSG | Good on turned parts only | Yes |

### 6.5 Tool list to actually install

- Blender (current 4.x/5.x) for shells, with the glTF exporter. Hard-surface habits from https://www.cgcookie.com/courses/modeling-a-motorcycle and https://richardyot.com/vintage-motorcycle-modelling — as technique, not as a accuracy policy
- build123d: https://github.com/gumyr/build123d
- Polycam: https://poly.cam/ — and a steel rule or ScanRuler in frame
- glTF Transform CLI: `npx @gltf-transform/cli` from https://github.com/donmccurdy/glTF-Transform
- three.js `GLTFLoader` + `MeshoptDecoder` + the variants example: https://threejs.org/examples/webgl_loader_gltf_variants.html
- CMSNL fiches in section 4, open next to the viewport, one plate at a time
- The workshop manual for the pinned year, bought (ProCycle for the DR, 61MY601 for the L, a dealer or the Häcker microfiche for the 2KF)

### 6.6 First bike to finish

The DR650SE. It has the only serious exterior meshes to look at (Gonzo, yarankepang, 3DCADBrowser), the most stable mechanical design, a corrected community manual, and two full parts-catalogue PDFs. Use those meshes as pictures. Model the engine from the SE fiche and the service manual so the piston is a piston.

Second: XR650L and NX650 together, because the air-cooled RFVC generator is shared and robocyte’s exterior engine is the best visual target for the fins. Keep the R on its own generator. Do the 2KF XT600 from the 1987 fiche, not from an XT600E scan.

---

## 7. Search log (so this can be re-run)

Sketchfab API, 16 Dec 2026:

- `q=XR650` → 0 results
- `q=DR650` → yarankepang SP43 only
- `q=XT600` → TTR600, Juliano, three holzhof playground hits, Mimietz, JIyHb
- `q=RFVC` → robocyte engine, plus “Kenny- Honda-600XR- Action” (an illustration of a rider, CC-BY, not a bike model)
- `q=dominator` → no NX650
- `q=honda xr` → XR125, a 2,169-face “Dakar 2 Honda XR 400”, no XR650

Marketplaces and print sites searched by name: CGTrader, TurboSquid (403 on the product page; id confirmed via Reddit and cghub.one), GrabCAD, Thingiverse, Cults, Remeshy, Printables (no full-bike hit), the-blueprints.com, vector-templates.com.

X: no plugin in this environment. Indexed posts used are the two status URLs in section 3.4. A further `site:x.com/status` query for “blender motorcycle exploded” did not return further status ids; it returned the CG Cookie course, the HI50U note, and the two mirrors above.

Forums checked via search: DRRiders, r/dr650, tenere.co.uk, Blender Artists, ThumperTalk and ADVrider did not surface a hidden full CAD model in this pass. They surface manuals.
