# 3D assets and orthographic references: Honda XR650R / XR650L / NX650, Yamaha XT600, Suzuki DR650SE

Agent label: `3d-refs`. Date: 2026-12-16.
Scope: existing 3D models, scans, CAD parts, game mods, blueprints and studio side-view images for the five bikes and their engines (Honda RFVC XR600/XR650/NX650, Yamaha XT/TT600, Suzuki DR650).

## 1. Bottom line

1. **No public 3D model of any of the five bikes can be used as a dimensionally exact base.** The closest assets are:
   - **DR650 (1993 SP43)**: a Sketchfab model made from a 3D scan and then retopologised. Download is off and the licence is all rights reserved, so it is view-only.
   - **XT600**: two CC-BY downloadable Sketchfab models (a 1.79 M-face model of unknown variant and a 21 k-face photogrammetry scan). Both need a free Sketchfab account to download.
   - **Honda 650 RFVC engine**: a 571 k-face Sketchfab model, view-only.
   - **XR650L**: a partial textured scan on GrabCAD (rear/upper half of a 2005 bike), which needs a free GrabCAD login.
2. **Nothing could be downloaded automatically.** All of these sites need a login or a human-verification step for downloads: Sketchfab (OAuth login), GrabCAD (login), Printables (Cloudflare Turnstile), Thingiverse (403/401), and Cults3D, CGTrader, TurboSquid and Free3D (Cloudflare challenge or 403). Following the rules, none of these were bypassed. `raw/` therefore holds metadata (API JSON) plus CC-BY preview thumbnails, not meshes. The user can download the CC-BY items manually after logging in (see section 6).
3. **Calibrated side-view references exist for all five bikes.** They are in `ortho/` with a pixel scale in `ortho/scales.json`. Each scale comes from the OEM wheelbase divided by the axle-to-axle distance, with axle centres found by least-squares circle fits to the tyre silhouettes. Quality varies:
   - **Excellent:** DR650SE (Suzuki CGI 2400x1500), XR650L (Honda studio, 928 px previews) and NX650 (Honda studio, 1280 px).
   - **Usable but low-res:** XR650R (800 px, ±3 %).
   - **XT600:** only the late XT600E (1990-2003) has a clean studio side view. For 2KF/43F/3TB there are only outdoor photos with perspective.
4. **Front, rear and top views:** only one source was found, the watermarked 4-view preview of the-blueprints.com's DR650S vector drawing.
5. **The web-search budget ran out** partway through. Onshape public documents, the Fusion 360 gallery, smcars, drawingdatabase.com, the Thingiverse catalogue, the full Cults3D and CGTrader catalogues and brochure scans were only partly checked or not checked (see section 8).

## 2. 3D asset catalogue (full bikes and engines)

Licence codes: CC-BY = Creative Commons Attribution; ARR = all rights reserved (Sketchfab "no licence" or "Standard" = not downloadable); Editorial = Sketchfab/CGTrader editorial licence (no commercial use). Polycounts are Sketchfab API `faceCount` (triangles) unless stated. All Sketchfab data comes from the public API `https://api.sketchfab.com/v3/models/<uid>`, retrieved 2026-12-16 and saved in `raw/sketchfab-*/sketchfab_api_model.json`.

### 2.1 Directly relevant

| Bike / part | Asset | URL | Format / polycount | Parts separated? | Licence / download | Quality notes |
|---|---|---|---|---|---|---|
| **DR650 (1993 SP43, pre-SE)** | "Suzuki 1993 DR650 Motorcycle SP43" by yarankepang | https://sketchfab.com/3d-models/suzuki-1993-dr650-motorcycle-sp43-f381256deeca4872966ba0cd5460f457 | 192,662 tris / 99,888 verts; Blender, Substance-textured | Probably (retopologised from a scan; tags "crankcase", "engine"). Not verifiable without a download. | ARR, not downloadable. You could ask the author for a licence. | Best existing DR650 mesh: scan-based, so proportions should be real. It is the 1990-95 DR650RS/RSE generation, **not the SE** (different frame, tank and bodywork). The engine family is close to the SE engine but not identical. |
| DR650SE (2015) | "Suzuki DR650SE 2015" by Gonzo_3d | https://www.cgtrader.com/3d-models/vehicle/motorcycle/suzuki-dr650se-2015 ; same model at https://www.turbosquid.com/3d-models/suzuki-dr650se-2015-864545 and https://free3d.com/3d-model/suzuki-dr650se-2015-2886.html | 3DS, C4D (CGTrader snippet); Free3D lists OBJ/FBX/3DS, "made in 3ds Max 2010". Polycount unknown (pages blocked). | Unknown | CGTrader **US$109, Editorial licence**. Free3D lists it as "royalty free" but needs a login. | Commercial render model. Accuracy unknown (likely built from photos). |
| DR650SE | "Suzuki DR650SE" on 3dcadbrowser (Jacob Forsythe, June 2022) | https://www.3dcadbrowser.com/3d-model/suzuki-dr650se | max/fbx/obj/blend/c4d; 235,734 polys / 227,888 verts | Unknown | Royalty-free; needs a paid or "free with uploads" account | Possibly a re-listing of the model above. Unverified. |
| DR650SE | "Suzuki DR650SE Dual-Sport Motorcycle 3D Model" on Cults3D | https://cults3d.com/:4512007 | STL, 3MF (print model) | No | Paid; **flagged "made with AI"** by Cults3D | Not dimensionally reliable. |
| DR650 (1993) print model | "Suzuki DR650 1993 - Enduro Motorcycle 3D Model Solid for Printing" (Cults3D, via search snippet) | https://cults3d.com/en/3d-model/various/suzuki-dr-650 | STL solid | No | about €6.96 | Display model. Not verified (Cloudflare). |
| DR650-ish | "dirt bike model" (CGTrader free) | https://www.cgtrader.com/free-3d-models/vehicle/motorcycle/dirt-bike-model | Blender | Unknown | Free with login; "roughly based around DR650" | Generic. Low value. |
| **XT600 (variant unknown)** | "XT600 YAMAHA" by Juliano.Castro1 | https://sketchfab.com/3d-models/xt600-yamaha-16cdf4f32ce448fd933f924134bc9f3c | **1,792,876 tris** / 897,206 verts; untextured (white) | Unknown (heavy, probably many objects) | **CC-BY 4.0, downloadable** (needs a Sketchfab login) | The author says it is "probably the most faithful model available for free". Uploaded 2026-10-30. The thumbnail shows a front view only, so the variant (Brazilian XT600E?) needs checking. **Top candidate to download manually.** Thumbnail: `raw/sketchfab-xt600-yamaha-julianocastro-ccby/thumbnail.jpg` |
| XT600E | "Yamaha XT 600E" by gnaz (3D map scan) | https://sketchfab.com/3d-models/yamaha-xt-600e-ca9e0ee6837249f6b259eb553d7701ee | 21,591 tris, glTF | No (single scan mesh) | CC-BY, downloadable (login) | Coarse photogrammetry of a real XT600E. Gives overall proportions only. |
| XT600 | "YAMAHA XT 600" by _AronMimietz (drone scan, Luma AI) | https://sketchfab.com/3d-models/yamaha-xt-600-de8db81cc72e4572bfddd64313a0834a | 553,094 tris | No | ARR, not downloadable | Photogrammetry of a real bike (3TB-style). View-only. |
| XT600E | "Yamaha XT600E" by JIyHb ("motorcycle scan") | https://sketchfab.com/3d-models/yamaha-xt600e-ee5d582082ab44d18369347cb541021c | 981,400 tris | No | ARR | View-only scan. |
| XT600E | "xt600e" by chaos999 | https://sketchfab.com/3d-models/xt600e-e6699f3dd1cc4ee6ac5db372bcca8939 | 752,130 tris | ? | ARR | View-only. |
| XT600 (custom) | holzhof: "xt600" ×2, "xt600_alu", "xt600alu grifo", "xt600alu_3d_sketchup" | https://sketchfab.com/3d-models/xt600-d3121ae8c997410c9f02467cc86a6f52 , .../xt600-da3d16c93ead4d62bfa1b6c23cff0a0e , .../xt600-alu-7eed5a1e2fcf4608b18dd945e4465124 , .../xt600alu-grifo-7a06c2c261304eac857b88816cd072b6 , .../xt600alu-3d-sketchup-6c64e51068974c929d1b1f5c868cc204 | 0.77-1.49 M tris, SketchUp | SketchUp usually has groups | ARR | Appears to be a custom aluminium-frame XT600 build (CAD-style). The engine may be useful visually. |
| XT600Z (1VJ 1986) part | "Xt600z Custom Choke" by milan.janik1991 | https://sketchfab.com/3d-models/xt600z-custom-choke-0e4c66afe0ca414db97e36cd9d63b074 | 22,560 tris | single part | ARR | Small part. |
| TT600R (1999), XT600 3TB-derived engine | "Yamaha TTR 600 cc - (1999)" by RaizVR | https://sketchfab.com/3d-models/yamaha-ttr-600-cc-1999-5ac0fffbb29043358e676889ccef4b16 ; sold at https://deep3dsea.com/downloads/yamaha-ttr-600-cc-1999/ | 83,242 tris; FBX/OBJ/Blend on deep3dsea | No (photogrammetry) | Editorial, not downloadable on Sketchfab; paid on deep3dsea | Smartphone photogrammetry. Per the description, the engine is basically the XT600 3TB engine (30 mm narrower). |
| Yamaha XT500 (ancestor) | "Yamaha XT 500" by rummsfeld | https://sketchfab.com/3d-models/yamaha-xt-500-c530d12cf32441c489033c9477dca8d5 | 1,575,034 tris | ? | CC-BY, downloadable (login) | Different bike (2-valve XT500). Useful only as a modelling-style reference. |
| **Honda 650 RFVC engine (NX650 / Dominator)** | "Honda 650 cm³ RFVC motorcycle engine" by robocyte | https://sketchfab.com/3d-models/honda-650-cm3-rfvc-motorcycle-engine-6e3d197367ec4c5bb2b0a72d0e2c6953 | 571,296 tris; Blender | Likely (engine-only, "part of a bigger project") | ARR, not downloadable | Tags "nx", "caferacer". The only RFVC 650 engine model found. View-only. You could ask the author. |
| XR600R (+ rider) | "Kenny- Honda-600XR- Action" by TG13730 | https://sketchfab.com/3d-models/kenny-honda-600xr-action-4d5561884b4e4872a3d0e0a623691238 | 997,671 tris | No (posed with rider, "action") | **CC-BY, downloadable** (login) | Most likely a scan of a rider on a bike. The XR600R RFVC engine and chassis are close relatives of the XR650L. Partial value. Thumbnail in `raw/sketchfab-kenny-honda-xr600r-tg13730-ccby/`. |
| XR650R | "Place beyond the pines" by tkwndmst | https://sketchfab.com/3d-models/place-beyond-the-pines-2d4fe9a0ff1a4f328ab27e440849c77b | 132,852 tris; Blender + Substance | ? | ARR, not downloadable | The description says "Honda xr650r blender3d art". Artistic. View-only. |
| XR650R | Tripo AI generated "2003 Honda XR650R" | https://studio.tripo3d.ai/pt/3d-model/create-an-high-definition-image-of-2003-honda-xr650r-four-stroke-so-b0dd0ce4-4fba-4e6a-924a-2c8821bb1643 | STL/3MF/FBX/GLB/OBJ/USDZ | No | AI-generated | **Not dimensionally usable.** |
| **XR650L (partial scan)** | "XR650L" by Ben Willeford (GrabCAD) | https://grabcad.com/library/xr650l-2 | OBJ, STL, renderings; 3 files | No | Free, GrabCAD login required (GrabCAD licence: non-commercial-ish community terms) | "Rapid scan with textures of the rear/upper half of a 2005 XR650L". **Real scan, so geometry is real.** Worth a manual download for the seat, tank, side-panel and rear-fender shapes. |
| NX650 | nothing found | - | - | - | - | Sketchfab "nx650" and "dominator" searches returned only the RFVC engine above and an unrelated "Honda Dominator 250" (20,585 tris, ARR, https://sketchfab.com/3d-models/honda-dominator-250-69f6d05db0c347b789a2a49e2812c8bf). |

### 2.2 Not relevant or misleading hits (recorded so nobody re-checks them)

- Sketchfab "FIN_TT600" / "FIN_TT600.OBJ" (Dakta.Grower.Nzl, 33,895 tris, CC-BY): a 2-stroke motocrosser, not a TT600.
- Sketchfab "Yamaha TT600R" (SpiicyMiata_, 13,836 tris): Blockbench low-poly.
- Sketchfab "Yamaha XR600" (spidervivi9072, 49,760 tris): a fantasy cafe bike.
- Sketchfab "Motorbike, based of the Yamaha xt series" (ivanvandijk, 37,133 tris, ARR): a game asset.
- Sketchfab "Dakar 2 Honda XR 400" (2,169 tris, CC-BY): a GameCube rip, XR400.
- GrabCAD "Suzuki DR-Z400 single cylinder engine" (https://grabcad.com/library/suzuki-dr-z400-single-cylinder-motorcycle-engine-1): a different engine.

### 2.3 Game mods

- **MX Bikes** (mxb-mods.com, searched via its WordPress API for xr650, xr600, "xr 650", dr650, "dr 650", xt600, "xt 600", dominator, nx650, tt600): **no bike mods** for any of the five.
- **GTA V**: a "Suzuki DR650" FiveM add-on exists at https://gta5mod.net/gta-5-mods/vehicles/bikes/suzuki-dr650/ and a "suzuki dr650" upload at https://libertycity.net/files/227762-suzuki-dr650.html (the description may be mislabelled). On gta5-mods.com there are only the XT660 / XT660R (MisterKonDz, BetoPHG), not the XT600. Game-mod meshes usually have unclear provenance (often ripped) and no redistribution permission. **Do not use them**, except possibly as a visual sanity check.
- MX Simulator, BeamNG: no hits found (one extended search).

### 2.4 CAD / printable part models (real-part geometry)

These are mostly owner-made replacements of OEM parts. They are useful as aftermarket-spec or owner-measured dimension evidence for individual parts. Downloads need a GrabCAD login or a Printables browser session. Downloads, likes and dates are from the GrabCAD community API (`raw/grabcad-search-api/*.json`) and the Printables GraphQL API (`raw/printables-search-api/*.json`).

**GrabCAD** (all free, login required, licence = GrabCAD community terms):

| Bike | Part | URL | Formats |
|---|---|---|---|
| XT600 | Rear sprocket | https://grabcad.com/library/xt600-rear-sprocket-1 | STEP/IGES |
| XT600 | Rear brake disc | https://grabcad.com/library/yamaha-xt600-rear-brake-disk-1 | STEP/IGES |
| XT600 | Speedo drive | https://grabcad.com/library/yamaha-xt600-speedo-drive-1 | Parasolid, SolidWorks, STEP |
| XT600 / Ténéré 55W/34L/43F/55A | Chain guide | https://grabcad.com/library/yamaha-xt-600-xt600-500-tenere-55w-34l-43f-55a-kettenfuhrung-chain-guide-tenere-1 | SolidWorks, STL |
| XT600 | Chain protector | https://grabcad.com/library/chain-protector-xt600-1 | SolidWorks 2013 |
| XT600 90-95 | Sprocket cover | https://grabcad.com/library/tapa-cubre-pinon-yamaha-xt-600-90-95-1 | Fusion 360, STL |
| XT600 | Rear brake protector | https://grabcad.com/library/rear-brake-protector-1 | SolidWorks |
| XT600 | Handlebar extension | https://grabcad.com/library/handlebar-extension-1 | Inventor |
| XT600 | Lamp holder | https://grabcad.com/library/custom-motorcycle-lamp-holder-1 | STEP |
| DR650 | Headlight holder | https://grabcad.com/library/suzuki-dr650-headlight-holder-1 | Parasolid, STEP |
| DR650 | Tool tube | https://grabcad.com/library/suzuki-dr-650-tool-tube-1 | SolidWorks 2012 |
| DR650 | Skid plate | https://grabcad.com/library/suzuki-dr650-skid-plate-1 | AutoCAD, STEP |
| DR650 | Toolbox cover | https://grabcad.com/library/suzuki-dr650-toolbox-cover-1 | AutoCAD, Parasolid |
| DR650 | Custom dashboard | https://grabcad.com/library/suzuki-dr-650-custom-dashboard-1 | STEP |
| DR650 | Case saver + sprocket cover | https://grabcad.com/library/dr-650-case-saver-and-sprocket-cover-1 | AutoCAD, STEP |
| DR650 RS | Oil filter case | https://grabcad.com/library/oil-filter-case-suzuki-dr-650-rs-1 | STEP |
| XR650L | Licence-plate bracket | https://grabcad.com/library/honda-xr650l-license-plate-bracket-1 | STEP, STL |
| XR650L | Brake lever | https://grabcad.com/library/xr650l-brake-lever-1 | SolidWorks |
| XR650R | Speedo drive blank | https://grabcad.com/library/xr650r-speedo-drive-blank-1 | KeyCreator, STEP |
| XR650R | Sprocket guard | https://grabcad.com/library/sprocket-guard--1 | SolidWorks, STL |
| XR 650 Dakar | Front fairing | https://grabcad.com/library/carnagem-frontal-para-xr-650-dakar | STEP |
| XR400 (same family as XR600/650) | Swingarm | https://grabcad.com/library/honda-xr-400-swingarm-1 | 1,161 downloads; good modelling reference |
| XR400 | Rear hub | https://grabcad.com/library/honda-xr-400-hub-rear-1 | - |

**Printables** (download in a browser; the API needs a Turnstile check):

| Bike | Part | URL | Licence |
|---|---|---|---|
| NX650 / NX250 / XL600R / XL600V / XRV650 / XRV750 | Chain guard, OEM 52156-KB7-000 replica | https://www.printables.com/model/1224213-honda-chain-guard-for-nx250-nx650-xl600r-xl600v-xr | **CC-BY**; one STL, 176 kB |
| NX650 | Starter ("starter honda dominator") | https://www.printables.com/model/657133-starter-honda-dominator | **CC0** |
| XR600R | Clutch removal tool | https://www.printables.com/model/294943-honda-xr600-r-clutch-removal-tool | CC0 |
| XR650R | Speedo cable cap | https://www.printables.com/model/1761833-xr650r-speedo-cable-cap | GPL-3 |
| XR650L | Lower chain guide | https://www.printables.com/model/1548583-honda-xr650l-lower-chain-guide | CC-BY-NC |
| XR650L | Rear plate mount | https://www.printables.com/model/1657758-fits-honda-xr650l-rear-license-plate-mount | Standard |
| XT600 | Speedometer cable holder | https://www.printables.com/model/1059612-speedometer-cable-holder-for-yamaha-xt-600 | CC-BY-NC |
| XT600 | Crankshaft plug | https://www.printables.com/model/1339507-crankshaft-plug-yamaha-xt-600 | CC-BY-NC |
| XT/TT600 | CDI housing | https://www.printables.com/model/1839413-cdi-ignition-module-housing-for-the-yamaha-xt-tt-6 | CC0 |
| XT600 3TB 1991 | Tank mounting rubber | https://www.printables.com/model/1552425-600-xt-3tb-1991-tank-mounting-rubber | Standard |
| XT600E | Carb-sync tool | https://www.printables.com/model/278046-yamaha-xt600e-carburator-synchronization-tool | CC-BY-NC-SA |
| DR650 | Fork-seal tool, 41 mm (confirms 41 mm fork tubes) | https://www.printables.com/model/1232443-inserttool-for-forkseals-41mm-suzuki-dr650 | CC-BY-NC |
| DR650 | Frame plug | https://www.printables.com/model/1077680-suzuki-dr650-se-frame-plug | CC-BY-NC-SA |
| DR650 | Chain guide | https://www.printables.com/model/908763-suzuki-dr650-kettenfuhrung-chainguide | CC-BY-NC |
| DR650 | LED tail light | https://www.printables.com/model/1241067-suzuki-dr650-led-tail-light | CC0 |
| DR650 | Tail tidy | https://www.printables.com/model/1366868-suzuki-dr650-tail-tidy-license-plate-bracket | CC0 |
| DR650 | Dash bracket | https://www.printables.com/model/1343389-suzuki-dr650-dashboard-bracket | CC-BY-NC-SA |
| DR650 | Speedo damper | https://www.printables.com/model/785435-dr650-speedo-damper | CC-BY |
| DR650 RSE | Fuse-box lid | https://www.printables.com/model/1047692-dr650-rse-fusebox-lid | CC0 |
| DR650 SP44 | Instrument cluster fixes | https://www.printables.com/model/1861004-dr650-sp44-instrument-cluster-fixes | CC0 |
| DR650 | Turn-signal rubber | https://www.printables.com/model/1899593-dr650-rse-turn-signal-rubber-replacement | CC-BY |
| DR650 | Oil-pressure lamp holder | https://www.printables.com/model/1630148-dr650-suzuki-oldruck-kontrollampe-halter-oil-press | CC-BY |
| DR650 / DR600 / DR350 | Brake-line clip | https://www.printables.com/model/747864-suzuki-dr650-dr600-dr350-brake-line-attachment-bef | CC-BY-NC |
| DR650 | Preload-adjuster bracket | https://www.printables.com/model/609387-suzuki-dr-650-spring-preload-adjuster-bracket-sche | CC-BY-NC-SA |

**Cults3D (XT600 tag, from search snippets; site blocked by Cloudflare):** XT600 3TB/3UW headlight cowl, air scoop / tank cover, side panels, luggage rack, and an oil-cooler cover for the 1983-85 XT600Z Ténéré. All paid, about US$1.7-9.

**MakerWorld (search snippets only):** XT600 43F/47N speedo-cable guide (https://makerworld.com/de/@Matt_XT600/posts) and a Honda NX650 sprocket cover.

## 3. Orthographic-like side images (`ortho/`)

All scales are in `ortho/scales.json`. They are **derived** as follows:

1. Fit a circle to the outer edge of each tyre's silhouette. This is the front edge of the front tyre and the rear edge of the rear tyre, over rows free of mudguards and brackets. Script: `_scripts/fitwheel.py`. The rms residual was ≤ 1.5 px for every accepted fit.
2. Take axle = circle centre.
3. Scale = OEM wheelbase ÷ axle distance in px.

Checks done on each scale:
- Tyre outside diameters were computed and compared with nominal tyre sizes.
- Where possible, the bike's bounding-box length was compared with the OEM overall length.

| File | Bike / view | Source (nature) | WB px | Wheelbase used (source) | **mm/px** | Checks |
|---|---|---|---|---|---|---|
| `dr650se_suzukiusa_2027_gy8_right_cgi.png` (2400x1500, alpha) | DR650SE, right side, Suzuki CGI | https://suzukicycles.com/-/media/project/cycles/images/products/motorcycles/dr650s/2027/dr650sem7_gy8_right_cgi_2400x1500.png (official manufacturer, oem-brochure-class) | 1360.2 | 1490 mm (oem-manual: DR650SE SM p1-7; also Global Suzuki spec page) | **1.0954** | length 2269 vs 2255 mm (+0.6 %); front tyre OD 692 (90/90-21 nominal ~695), rear 639 (120/90-17 ~648) |
| `dr650se_suzukiusa_2027_019_right_cgi.png` | same, black | https://suzukicycles.com/-/media/project/cycles/images/products/motorcycles/dr650s/2027/dr650sem7_019_right_cgi_2400x1500.png | 1360.2 | 1490 | **1.0954** | identical render camera |
| `dr650se_suzukiusa_2027_019_diagonal_cgi.png` | DR650SE 3/4 | ...dr650sem7_019_diagonal_cgi_2400x1600.png | - | - | not ortho | texture/detail reference |
| `xr650l_hondanews_2024_rhp_preview.jpg` (928x642) | XR650L, right side, Honda studio | https://wieck-honda-production.s3.amazonaws.com/photos/fdda97e6aab5ee4fc2c864738d3ead4fab723156/preview-928x522.jpg (American Honda press site hondanews.com; the 1200x830 original needs a media login) | 556.4 | 1455 mm (oem-manual: XR650L OM 2021; hondanews 2024 spec 57.3 in) | **2.6152** | length 2205 vs 2190 (+0.7 %); front OD 689 (3.00-21 ~686) |
| `xr650l_hondanews_2022_side_preview.jpg` | same, 2022 | .../photos/08f03395d5dda3612ad4c0e0a33fafdef38e9b76/preview-928x522.jpg | 556.6 | 1455 | **2.6143** | |
| `xr650l_hondanews_2019_side_grey_preview.jpg` | same, grey bg | .../photos/1996e7026716fc41fe1c03496d712f7edc8f88a7/preview-928x522.jpg | 556.0 | 1455 | **2.6171** | |
| `xr650l_hondanews_2014_side_preview.jpg` (928x565) | same, older graphics | .../photos/e8f497bdf58d88965b11f0cb473e90b5de7d34c4/preview-928x522.jpg | 583.4 | 1455 | **2.4941** | |
| `xr650r_mcspecs_right_studio.jpg` (800x478, watermarked) | XR650R, right side, Honda press photo re-hosted | https://www.motorcyclespecs.co.za/Gallery/Honda-XR650R.jpg (spec site; page .../model/Honda/honda_xr650r_02.html) | 520.3 | 1481 mm (oem-press: hondanews 2005 XR650R spec 58.3 in). Range 1475 (OM 2005) to 1490 (SM 2000 U-type) gives 2.835-2.864. | **2.8464** | length 2189 vs SM 2255 (**-2.9 %**): treat as ±3 % |
| `nx650_mcspecs_1997_black_right_studio.jpg` (1280x1018) | NX650 (RD08 1995-2002 bodywork), right side, Honda press photo | https://www.motorcyclespecs.co.za/Gallery/Honda%20NX650%2097.jpg | 745.0 | 1435 mm (oem-manual: NX650 SM 1988-89 p1-3). The EU OM p81 gives 1442, i.e. 1.9356. | **1.9262** | length 2211 vs 2195 (+0.7 %); front OD 690 (90/90-21) |
| `nx650_mcspecs_1994_red_right_studio.jpg` (1024x768) | NX650 RD02 1992-94, right side | https://www.motorcyclespecs.co.za/Gallery/Honda%20NX650%2094.jpg | 611.4 | 1435 | **2.3469** | length 2194 vs 2195 (0.0 %); front OD +2.6 % (slight perspective) |
| `nx650_mcspecs_1997_yellow_right_studio.jpg`, `..._1993_yellow_...`, `..._1990_...` | NX650 colour/bodywork variants | https://www.motorcyclespecs.co.za/Gallery/Honda%20NX650%2097%20%201.jpg , ...93%20%206.jpg , ...90.jpg | - | - | not calibrated | visible 3/4 perspective; livery reference only |
| `xt600e_2002_theblueprints_free.gif` (987x628, greyscale) | XT600E (late 1990-2003 bodywork), right side, Yamaha studio photo | https://www.the-blueprints.com/blueprints-depot/motorcycles/yamaha/yamaha-xt600e-2002.gif (free blueprint, page .../blueprints/motorcycles/yamaha/12088/view/yamaha_xt600e_2002/) | 629.3 | 1445 mm (oem-manual: XT600E workshop manual) | **2.2964** | length +1.9 % (bbox includes watermark); rear OD +5 % vs 120/80-17 nominal. Use ±3 %. |
| `xt600_43f_commons_Gzen92_right_photo.jpg` (2592x1944) | XT600 43F (1987-89), outdoor photo | https://commons.wikimedia.org/wiki/File:Yamaha_XT600_-_c%C3%B4t%C3%A9_droit.jpg (CC BY-SA 4.0, Gzen92) | ≈1556 | 1440 (secondary: motorcyclespecs, see research/xt600/dimensions.json) | **≈0.926 (estimated)** | axles read visually; perspective; ±5 % |
| `dr650_1991_theblueprints_free.gif` (944x588) | **DR650RS 1990-91 (pre-SE)**, left side, Suzuki press photo | https://www.the-blueprints.com/blueprints-depot/motorcycles/suzuki/suzuki-dr650-1991.gif | 619.7 | 1509 (secondary) | 2.435 | previous generation; comparison only |
| `dr650_mcspecs_95_right_studio.jpg` (640x416) | DR650 (captioned "RE 95", SE-style bodywork) | https://www.motorcyclespecs.co.za/Gallery%20%20A/Suzuki%20DR650%20RE%2095.jpg | 413.4 | 1490 (or 1509 if it is an R/RE, giving 3.651) | 3.6047 | identity uncertain; low-res |
| `dr650s_2022_theblueprints_vector_4view_preview_wm.jpg` (1280x1533) | **DR650S 4-view (L/R side, front, rear, top)**, third-party vector drawing | https://www.the-blueprints.com/modules/vectordrawings/preview-wm/2022_suzuki_dr650s.jpg (product https://the-blueprints.com/vectordrawings/show/26564/suzuki_dr650s, about €16-24 for AI/EPS/PDF/SVG/DWG/DXF) | ≈530 (dimension arrow) | 1490 (label on drawing) | ≈2.81 (estimated) | **only front/top/rear view found for any of the five bikes**; watermarked; accuracy unknown |
| `dr650_1993_theblueprints_vector_4view_preview_wm.jpg` | DR650 1993 4-view (pre-SE) | https://www.the-blueprints.com/modules/vectordrawings/preview-wm/suzuki_dr650_1993.jpg (product .../vectordrawings/show/25957/suzuki_dr650) | - | - | - | 1:10, front/top/rear/side |
| `dr650se_2014_theblueprints_vector_side_preview_wm.jpg` | DR650SE 2014 side | https://www.the-blueprints.com/modules/vectordrawings/preview-wm/suzuki_dr650se_2014.jpg (product .../vectordrawings/show/10775/suzuki_dr650se) | - | - | - | side only |
| `xr650l_2016_theblueprints_vector_preview_wm.jpg` | XR650L 2016+ side | https://www.the-blueprints.com/modules/vectordrawings/preview-wm/honda_xr650l_2016.jpg (product https://the-blueprints.com/vectordrawings/show/16213/honda_xr650l, €16) | - | - | - | side only, 1:10 |
| `dr650_theblueprints_free_DrDanSaranga.png` (421x257) | DR650 line drawing | https://www.the-blueprints.com/blueprints-depot/motorcycles/suzuki/suzuki-dr650.png | - | - | - | tiny |
| `xr650r_2003_commons_Pmw_right_photo.jpg` (3456x2304) | XR650R 2003 (dual-sported), outdoor | https://commons.wikimedia.org/wiki/File:Honda_XR650R_2003.jpg (CC BY-SA 4.0) | - | - | not ortho (perspective) | high-res detail photo |
| `xr650l_1993_commons_photo.jpg` (3264x2448) | XR650L 1993, outdoor | https://commons.wikimedia.org/wiki/File:1993_Honda_XR650L_02.jpg (CC BY-SA 2.0) | - | - | not ortho | detail photo |
| `xt600_2kf_commons_Joschi71_right_photo.jpg` (2592x1944) | XT600 2KF, outdoor, strong 3/4 | https://commons.wikimedia.org/wiki/File:Yamaha_XT_600_2KF.jpg (CC BY-SA 4.0, Joschi71) | - | - | not ortho | the only 2KF photo found |
| `xt600_commons_SaschaWasser_right_photo.jpg` (1146x861) | XT600 (43F-style), outdoor, 3/4 | https://commons.wikimedia.org/wiki/File:Yamaha_xt600.jpg (CC BY-SA 3.0 de) | - | - | not ortho | |
| `xt600_1988_commons_SG2012_photo.jpg` (2000x1325) | XT600 1988, 3/4 | https://commons.wikimedia.org/wiki/File:Yamaha_XT600_(1988).jpg (CC BY 2.0) | - | - | not ortho | |
| `xt600_43f_engine_commons_Gzen92_photo.jpg` (621x802) | XT600 43F engine, right side close-up | https://commons.wikimedia.org/wiki/File:Engine_section_of_Yamaha_XT600.jpg (CC BY-SA 4.0) | - | - | not ortho | engine cover / fin detail |

How to use: put the image on a plane with `width_mm = image_width_px × mm_per_px`, and align the axle pixel coordinates (`front_axle_px`, `rear_axle_px` in scales.json) to the model's axle positions. Every calibrated image has the ground line tilted by 0-1.3°, because the front axle sits higher (larger front wheel). Studio photos include lens perspective, so off-axis parts (handlebar ends, mirrors, footpegs) are not to scale. Trust only the centre plane: frame, engine and wheels.

Licences: the Suzuki, Honda and Yamaha press images and the-blueprints previews are copyrighted. They are kept as private modelling references only and should **not** be shipped in the app. The Wikimedia Commons images are CC-licensed (attribution and share-alike apply if redistributed).

Commons coverage, found but not downloaded: about 4 XR650R files, 4 XR650L, 7 NX650/Dominator, about 15 XT600, about 4 DR650. Almost all are 3/4 outdoor shots. Examples: `Honda XR650R number 95 New York.jpg` (CC BY 2.0), `XR650R.jpg`, `Honda XR650L.JPG` (PD), `Honda NX650 Dominator.jpg` (CC BY-SA 4.0, 4032x3024), `Yamaha XT 600 Z Ténéré.jpg` (5184x3456), `Suzuki DR 650 Dakar (SP 41 B).jpg` (5152x3864).

## 4. OEM numbers used (cross-checked against the other agents' manual extracts)

| Bike | Wheelbase | Overall length | Source |
|---|---|---|---|
| DR650SE | 1490 mm (low-seat 1475) | 2255 mm | oem-manual: DR650SE SM p1-7 (`research/dr650se/dimensions.json`); OM 2020 (`research/dr650se/text/owners-manual-dr650s-2020-manuals.txt` l.5166); Global Suzuki spec page https://www.globalsuzuki.com/motorcycle/smgs/products/2021dr650se/ |
| XR650L | 1455 mm (57.3 in) | 2190 mm (86.2 in) | oem-manual: `research/xr650l/text/xr650l-om-2021.txt` l.2889-2893 |
| XR650R | 1485 (ED/DK), 1490 (U) in SM 2000; 1475 in OM 2005; 58.3 in (1481) in hondanews 2005 | 2255 mm | `research/xr650r/text/service-manual-2000.txt` l.345; `owners-manual-2005.txt` l.4493; https://hondanews.com/en-US/releases/release-830e7f8b6c3ae5cc542e50004c34c3f1-2005-honda-xr650r-specifications |
| NX650 | 1435 (SM 1988-89 p1-3); 1442 (EU OM p81) | 2195 | `research/nx650/service-data.json` |
| XT600E | 1445 mm | 2200 mm | `research/xt600/text/XT600E_workshop_manual_en.txt` l.1080-1085 |
| XT600 43F (1988-89) | 1440 (secondary) | - | `research/xt600/dimensions.json` (motorcyclespecs) |

Conflict noted: motorcyclespecs.co.za gives 1425 mm for the XR650R, which disagrees with every Honda document (1475-1490). Do not use it.

## 5. Files written

- `/home/pegi4/Documents/motors3d/research/_3d-references/REPORT.md` (this file)
- `/home/pegi4/Documents/motors3d/research/_3d-references/ortho/scales.json`: per-image axle pixels, tyre radii, mm/px, sources and checks
- `/home/pegi4/Documents/motors3d/research/_3d-references/ortho/*`: 29 images (listed in section 3)
- `/home/pegi4/Documents/motors3d/research/_3d-references/raw/sketchfab-*/sketchfab_api_model.json`: 11 models' metadata. CC-BY ones also have `thumbnail.jpg` (1920x1080).
- `/home/pegi4/Documents/motors3d/research/_3d-references/raw/{sketchfab,grabcad,printables}-search-api/*.json`: raw catalogue search responses (evidence)
- `/home/pegi4/Documents/motors3d/research/_3d-references/_scripts/fitwheel.py`: tyre circle fit, `python3 -I fitwheel.py IMG left|right y0 y1 x0 x1 alpha|white|rowbg thr`
- `/home/pegi4/Documents/motors3d/research/_3d-references/_scripts/grid.py`: grid overlay for manual reading

## 6. Recommended manual downloads (need the user's free accounts; not done here)

1. Sketchfab **"XT600 YAMAHA"** (CC-BY, 1.79 M tris): check the variant and whether it has separate parts. Attribution required.
2. GrabCAD **"XR650L" scan by Ben Willeford** (OBJ/STL with textures): real geometry for the seat, tank, shrouds and rear fender.
3. GrabCAD **XT600 rear sprocket / rear brake disc / speedo drive** and **DR650 skid plate / headlight holder** STEP files: exact part geometry, cross-check against parts catalogues.
4. Printables **NX650 chain guard 52156-KB7-000** (CC-BY) and **NX650 starter** (CC0).
5. Sketchfab "Kenny Honda 600XR" (CC-BY) and the gnaz XT600E scan (CC-BY): proportion checks only.
6. Optionally ask the authors of the view-only **DR650 SP43** (yarankepang) and **Honda 650 RFVC engine** (robocyte) models for a licence. They are the only engine-level meshes for those families.

## 7. Coverage estimate

- 3D-asset platforms requested:
  - **Fully checked (~60 %):** Sketchfab (API), GrabCAD (API), Printables (API), mxb-mods (API), the-blueprints.
  - **Snippet-level only:** CGTrader, TurboSquid, Free3D, Cults3D, 3dcadbrowser, gta5-mods.
  - **Not checked:** Thingiverse catalogue, Onshape public docs, Fusion 360 gallery, drawingdatabase.com, smcars.net, MX Simulator / BeamNG repositories.
- Usable full-bike 3D base meshes: **0 of 5** bikes (licence or download blocked, or wrong generation).
- Calibrated side ortho: **5 of 5** bikes. High quality for DR650SE, XR650L and NX650. Medium for XR650R and the XT600E (late only). XT600 2KF/43F/3TB has only a perspective photo (±5 %).
- Front, rear and top orthos: **1 of 5** (DR650, third-party watermarked preview).
- Overall about **50 %** of what was asked.

## 8. Most important gaps and next steps

1. **XT600 2KF / 43F / 3TB studio side views** are missing. The best source would be Yamaha brochure scans (the xt600 agent may have brochures) or Yamaha press archives. The XT600E 2002 image only fits the 1990-2003 E model.
2. **XR650R high-res studio side view**: only 800 px (±3 %) was found. Honda's hondanews.com has no XR650R photo channel. Try 2000-2007 brochure scans or the XR650R owner's manual cover and side-view illustrations (the xr650r agent has OM/SM text: check `research/xr650r/pages/` for the "parts location" side illustrations).
3. **Front, top and rear views for every bike except the DR650.** Options:
   - the paid the-blueprints vector drawings: DR650 1993 and DR650S 2022 4-views about €24; XR650L side about €16;
   - the OEM width figures (overall width, handlebar width) in the service manuals;
   - the parts-fiche frame and handlebar diagrams.
4. **No downloadable engine meshes** exist for the Honda RFVC 650, the Yamaha XT600 or the Suzuki DR650. Engines must be modelled from service-manual drawings and dimensions.
5. **Platforms not searched** because the web-search budget ran out: Thingiverse, Onshape, Fusion 360 gallery, drawingdatabase, smcars, MX Simulator, BeamNG, the full Cults3D/CGTrader catalogues and brochure archives. A follow-up session could run these searches.
6. **Higher resolution for the Honda press images:** the 1200 px originals on hondanews.com need a (free) media login, which was not used.
