# Methodology: building dimensionally accurate, part-separated 3D bikes and a configurator (state of the art, Dec 2026)

Scope: how to model all five Thumper Garage bikes (XR650R, XR650L, XT600, DR650SE, NX650) part by part from OEM documents, and deliver them to the three.js app as an exploded-view simulator and, later, a configurator. This compares the current approach, procedural three.js primitives written in JS (`src/core/primitives.js`), with Blender-Python, code-CAD, scanning and AI generation, and ends with a staged plan.

Method: web research (every claim below is linked), plus **local proofs of concept that I ran on this machine** (section 9). The PoC scripts and outputs are in `research/_methodology/poc/`. The raw downloads are listed in `research/_methodology/raw/SOURCES.md`.

Evidence tags: **[verified-local]** means I ran it here. **[official-doc]** means vendor or library documentation or source code. **[paper]** means arXiv or a conference paper. **[secondary]** means a blog, forum or press article, so treat it with more caution.

---

## 0. TL;DR recommendation

**Go hybrid, with a build step that bakes geometry to GLB. Keep the JS runtime contract (`BikeModel`, rig, explode, `pose()`).**

| Layer | Tool | Why |
|---|---|---|
| Single source of truth for dimensions | Per-bike JSON parameter tables (`research/<bike>/data/*.json`). Every value carries `{value, unit, src, tag}` | Every number traces back to a manual page or URL. CAD, Blender and JS all read the same tables |
| Single source of truth for part identity | The OEM parts catalogue (fiche) JSON that the bike agents are already producing (e.g. `research/xr650r/fiche/xr650r-2004-ed/parts.json`) | Assembly code, ref no., part no., qty and colour suffix become the configurator data model (section 6) |
| Mechanical parts (≈80 % of the part count): engine cases, cylinder, head, crank, rod, piston, valves, cams, gears, clutch, hubs, discs, sprockets, calipers, levers, clamps, axles, swingarm, linkage, frame tubes, brackets, fasteners | **build123d** (Python code-CAD on OpenCascade) → GLB, plus STEP | Exact B-rep with fillets, chamfers, shells, sweeps and lofts. Tables drive it directly. Node names and colours survive into GLB **[verified-local]**. LLM agents write CadQuery-style Python better than other CAD representations ([Text2CAD-Bench](https://arxiv.org/abs/2605.18430)) |
| Organic or soft parts: fuel tank, side covers, fenders, number plates, seat, tyres with tread, hoses, cables, harness, decals | **Blender 5.3 bpy, headless** (`blender -b --python`) | SubD and curves, UVs, decal textures, and **native KHR_materials_variants export** for colour schemes **[verified-local]** |
| Final assembly, materials, variants, export | Blender bpy (imports the build123d GLBs) → GLB → **glTF-Transform** (`--flatten false --join-named false --palette false …`) | One named, compressed GLB per bike, with node `extras` = catalogue links **[verified-local]** |
| Runtime | three.js r187 + existing `BikeModel` contract. A small adapter maps GLB node names to `addPart()` and rig nodes | Explode, picking, animation and ride sim stay as they are |
| JS procedural primitives | Keep them as (a) placeholders until a part is baked, (b) runtime-generated repetitive geometry (spokes, chain links, cable runs that follow the suspension) | They are cheap to write and need no tooling. They can also be **baked to GLB in Node** with three's `GLTFExporter` **[verified-local]** |

Do **not** rely on photogrammetry, splats or AI image-to-3D for the part-separated, dimension-exact model. They are useful only as visual reference or for background props (sections 3–4).

---

## 1. Our current approach: procedural three.js primitives in JS

State today: `src/core/primitives.js` is being written. `src/bikes/<id>.js` are 3-line stubs. The `BikeModel` contract (`src/core/bike-model.js`) defines rig nodes, `addPart({id, name, group, object, explode, info})`, explode vectors and `pose()`. Read locally.

| Strength | Weakness |
|---|---|
| Zero toolchain. Any agent can write it. Hot reload with Vite | No robust booleans, no fillets or blends, no shells. Castings (cases, head, cylinder) end up as "boxes and cylinders" |
| Parameters live in code next to the geometry | Only meshes, with no B-rep. You cannot measure or validate against a CAD kernel, and there is no STEP for anyone else |
| Tiny download, since the code is the asset | All geometry is rebuilt on every page load (CPU). Hard to get good UVs for decals and liveries |
| Animation rig, explode and picking are already designed around it | No glTF-level material variants. No way to hand-tune in a DCC tool |

Notes:
- three r187 ships `LoftGeometry` (new), `LatheGeometry`, `TubeGeometry`, `ExtrudeGeometry`, `RoundedBoxGeometry`, `DecalGeometry` and `unwrapUVs` in `examples/jsm` (local `node_modules/three/examples/jsm/geometries/`, `utils/`), so JS primitives can go further than boxes **[verified-local]**.
- For JS booleans, `manifold-3d` (WASM) is the robust option ([Get started](https://manifoldcad.org/jsdocs/documents/Get_Started.html), [npm](https://npmjs.com/package/manifold-3d)). Objects must be freed manually with `delete()`. Its README points to three.js and glTF examples **[official-doc]**.
- For JS-native B-rep, **replicad** wraps OpenCascade compiled to WASM (`opencascade.js`) ([replicad npm](https://npmjs.org/package/replicad), [opencascade.js](https://ocjs.org/docs/about)). It exports STEP and STL and meshes for three.js, but has no first-class glTF writer **[secondary]**.
- **Baking JS geometry to GLB works in Node** with three's `GLTFExporter` plus a 4-line `FileReader` polyfill. Names and `userData`→`extras` survive (`poc/three_bake_check.mjs`) **[verified-local]**.

Verdict: good for placeholders and runtime-parametric repetitive geometry. Not the right tool for "every real part, dimensionally exact" castings and machined parts.

---

## 2. (a) CAD from service manuals: GUI CAD vs code-CAD, and export to glTF with hierarchy

### 2.1 GUI CAD

| Tool | glTF/GLB export | Hierarchy and names | Notes |
|---|---|---|---|
| **SOLIDWORKS** | Native GLB/glTF "Extended Reality" export: geometry, appearances, textures, motion studies, configurations, display states, **exploded views**, metadata ([help 2025](https://help.solidworks.com/2025/English/SolidWorks/sldworks/c_glb_gltf_extended_reality_files.htm)) **[official-doc]** | Yes | Paid, Windows-only |
| **Onshape** | GLTF/GLB export with a Compress option ([export help](https://cad.onshape.com/help/Content/exporting-files.htm)). The API has `flattenAssemblies` and `outputSeparateFaceNodes` ([API translation docs](https://onshape-public.github.io/docs/api-adv/translation)) **[official-doc]** | Users report generic or numbered mesh names ([forum](https://forum.onshape.com/discussion/23958/exporting-parts-as-single-meshes-instead-of-many-sub-meshes), [forum](https://forum.onshape.com/discussion/comment/112290)) **[secondary]** | Browser-based. Free plan makes documents public |
| **Fusion** | No reliable native glTF. Users go OBJ → Blender or use plugins or [CAD Exchanger](https://cadexchanger.com/fusion-360-to-gltf/) ([Autodesk forum](https://forums.autodesk.com/t5/fusion-design-validate-document/exporting-fusion-files-to-glb-format/m-p/11389465)) **[secondary]** | via converter | |
| **FreeCAD** | glTF import and export through OCCT ([wiki](https://wiki.freecad.org/GlTF/en)). Mirrored objects are a known gap ([freecad-to-gltf](https://github.com/gbroques/freecad-to-gltf)) **[official-doc/secondary]** | partial | Free and scriptable, but its Python API is clumsy for agents |
| **Unity Asset Transformer (ex-Pixyz)** | Industry CAD→real-time route (tessellation presets, LOD, UVs, glTF out) used for automotive configurators ([Unity pipeline guide](https://unity.com/resources/cad-to-real-time-3d-pipeline), [MS guide](https://learn.microsoft.com/bg-bg/dynamics365/mixed-reality/guides/3d-content-guidelines/pixyz-studio)) **[official-doc]** | yes | Commercial. Overkill without OEM CAD |

GUI CAD is the right tool when a human modeller works interactively. **This project is built by agents**, so text-based CAD wins: it is diffable, reviewable, re-runnable when a dimension changes, and can be checked automatically.

### 2.2 Code-CAD

| Tool | Kernel | glTF export | Verdict |
|---|---|---|---|
| **build123d 0.14.0** (Python ≥3.11 <3.15) ([PyPI](https://pypi.org/project/build123d/)) | OpenCascade 8.0 via `cadquery-ocp` (wheels cp311–cp314, manylinux x86_64) ([PyPI](https://pypi.org/project/cadquery-ocp/)) | `export_gltf(shape_or_assembly, path, unit, binary, linear_deflection, angular_deflection)`. Labels become node names, colours become PBR materials ([docs](https://build123d.readthedocs.io/en/latest/import_export.html), [source](https://github.com/gumyr/build123d/blob/dev/src/build123d/exporters3d.py)) **[official-doc]** | **Recommended.** Installs with plain `pip` on this machine's Python 3.14 **[verified-local]** |
| **bd_warehouse 0.4.0** ([repo](https://github.com/gumyr/bd_warehouse)) | build123d | – | Parametric **fasteners (ISO/DIN screws, nuts, washers, threads), bearings, gears, sprockets, O-rings, retaining rings, flanges, pipes** **[verified-local: module list]**. Gap: its DIN 1665 flange-bolt table has M10-1.5 but **no M10×1.25 fine pitch**, which is common on Japanese bikes, so a custom table is needed **[verified-local]** |
| **CadQuery 2.8** ([PyPI](https://pypi.org/project/cadquery/)) | OCP | glTF for **assemblies only**. `.glb` extension gives binary. Names and colours come from `assy.add(..., name=, color=)` ([docs](https://cadquery.readthedocs.io/en/stable/importexport.html)) **[official-doc]** | Equivalent. build123d has the nicer API and the bd_warehouse library |
| **OpenSCAD** | CGAL/Manifold (CSG only) | No glTF. Colour export is to 3MF only, in recent builds ([Bambu forum](https://forum.bambulab.com/t/export-multicolor-design-from-openscad/232511), [Fabbaloo](https://www.fabbaloo.com/news/openscad-embraces-multicolor-3d-design-with-new-geometry-engine)) **[secondary]** | No fillets, no B-rep, no names. **Not recommended** |
| **replicad / opencascade.js** | OCCT in WASM | mesh → three.js. No native glTF | The JS alternative if we refuse Python. Smaller community |

LLM and agent suitability **[paper]**:
- [Text2CAD-Bench (May 2026)](https://arxiv.org/abs/2605.18430): Python CadQuery representations give "substantial improvements over command sequences in both execution validity and geometric accuracy". State-of-the-art systems still struggle with advanced features (fillets, sweeps, lofts) and real-world parts. So agents should write code, and humans or visual checks should review the hard features.
- [Text-to-CadQuery](https://arxiv.org/abs/2505.06507): fine-tuning raised accuracy from 28 % to 65 %. [CAD-Coder](https://arxiv.org/pdf/2505.19713) argues for geometric-reward training.
- Hosted text-to-CAD exists ([Zoo](https://zoo.dev/research/introducing-text-to-cad), B-rep/STEP output). Informal reviews say it is fine for brackets, pins and fasteners ([RapidDirect review](https://www.rapiddirect.com/blog/best-ai-cad-tools-review/)) **[secondary]**. It does not help with OEM-specific castings.
- Image → parametric CAD research ([CADCrafter, CVPR 2025](https://openaccess.thecvf.com/content/CVPR2025/papers/Chen_CADCrafter_Generating_Computer-Aided_Design_Models_from_Unconstrained_Images_CVPR_2025_paper.pdf)) is not production-usable for multi-feature castings.

### 2.3 What build123d → GLB actually produces [verified-local, `poc/b3d_disc_poc.py`, `poc/b3d_sprocket_fastener_poc.py`]
- Node tree = Compound hierarchy, and `label` = node name (`front_brake_disc_assy/brake_disc_front`, `disc_bolts/disc_bolt_1..6`).
- Units: the GLB is in **metres** (disc OD 256 mm → accessor max 0.128). It is **Z-up → Y-up via a root rotation** of (−0.707,0,0,0.707). Our app is +Y up, so either keep that root node or build parts in Y-up.
- Gotcha 1: OCCT writes **one primitive per B-rep face** (disc: 40 primitives, which three.js loads as a Group of 40 meshes `name_1…name_40`). Fix: `gltf-transform optimize … --join-named false --flatten false` merges them into one primitive per part and keeps names. Disc 459 KB → 63 KB, sprocket+6 bolts 5.39 MB → 0.78 MB.
- Gotcha 2: identical bolts are exported as separate meshes and materials, not instances. Generate one mesh per fastener type and instance it in Blender (linked duplicates → `EXT_mesh_gpu_instancing`) or at runtime (`InstancedMesh`/`BatchedMesh`).
- Speed: a 48-tooth sprocket plus 6 flange bolts took 3.2 s. A 256 mm drilled disc took 1.6 s on this machine.

---

## 3. (b) Blender hard-surface + Blender Python procedural generation

### 3.1 Getting Blender without root [verified-local]
```bash
# Portable build: no root, no install. ~406 MB download (5.3.1 = latest, built 2026-12-08)
mkdir -p ~/opt && cd ~/opt
curl -LO https://download.blender.org/release/Blender5.3/blender-5.3.1-linux-x64.tar.xz
curl -LO https://download.blender.org/release/Blender5.3/blender-5.3.1.sha256
grep linux-x64 blender-5.3.1.sha256 | sha256sum -c -
tar -xJf blender-5.3.1-linux-x64.tar.xz
~/opt/blender-5.3.1-linux-x64/blender --version          # Blender 5.3.1 (hash 6dba84d904e6)
```
Release index: <https://download.blender.org/release/> (4.5.x series up to 4.5.18, plus 5.0–5.3. Listing checked 2026-12-16). Alternative: `pip install bpy==5.3.1` ([PyPI](https://pypi.org/project/bpy/)), but it requires **exactly Python 3.13**, and this machine has 3.14 (system) and 3.11, so the portable tarball is simpler. Headless runs need no GPU or display. The PoC ran in **0.9 s**.

### 3.2 Headless usage
```bash
blender -b --factory-startup --python build_bike.py -- --bike xr650r --out out/xr650r.glb
# args after "--" go to the script: sys.argv[sys.argv.index('--')+1:]
blender -b scene.blend --python-expr "import bpy; bpy.ops.export_scene.gltf(filepath='x.glb')"
```
Patterns: [Khronos Blender glTF converter tutorial](https://github.khronos.org/glTF-Tutorials/BlenderGltfConverter/) (`blender -b -P script.py -- args`) and [`--python-expr` one-liner](https://til.jakelazaroff.com/blender/export-a-blender-file-to-glb-from-the-command-line) **[official-doc/secondary]**.

### 3.3 What the Blender 5.3 glTF exporter supports **[official-doc: [manual](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html), local copy `raw/blender-manual-gltf/`]**
Export extensions: `KHR_draco_mesh_compression, KHR_lights_punctual, KHR_materials_clearcoat/transmission/unlit/emissive_strength/volume/sheen/specular/anisotropy/dispersion/ior, **KHR_materials_variants**, **KHR_texture_transform**, EXT_mesh_gpu_instancing, EXT_meshopt_compression, KHR_meshopt_compression, KHR_animation_pointer, EXT_texture_webp, KHR_texture_basisu`. Custom properties → `extras` (Include › Custom Properties). GPU instancing applies to objects that share mesh data, all children of the same parent. Clearcoat maps straight to paint.

### 3.4 Variants from Python [verified-local, `poc/blender_variants_poc.py`]
The variants data model lives in the bundled add-on (`io_scene_gltf2/blender/com/gltf2_blender_ui.py` in 5.3.1):
```python
prefs = bpy.context.preferences.addons['io_scene_gltf2'].preferences
prefs.KHR_materials_variants_ui = True                 # exporter skips variants unless this is on
V = bpy.context.scene.gltf2_KHR_materials_variants_variants
v = V.add(); v.variant_idx = 0; v.name = '1988 red/white'
m = obj.data.gltf2_variant_mesh_data.add()             # one entry per (slot, material)
m.material_slot_index = 0; m.material = mat_red
p = m.variants.add(); p.variant.variant_idx = 0        # nested PropertyGroup: set the index, don't assign
d = obj.data.gltf2_variant_default_materials.add(); d.material_slot_index = 0; d.default_material = mat_red
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_visible=True,
                          export_apply=True, export_extras=True, export_yup=True)
```
Result: `extensionsUsed: [KHR_materials_clearcoat, KHR_materials_variants]`, three named variants, per-primitive mappings, node `extras` = `{part_no, ref_no, qty, oem_name, group}`. Loaded in three.js r187 `GLTFLoader` (Node), `userData` holds the extras. Switching to "Black edition" via `parser.getDependency('material', idx)` worked (`poc/three_load_check.mjs`).

### 3.5 Blender gotchas found
1. **Subdivision shrinks the cage.** A 560 × 300 × 240 mm tank cage with SubSurf level 2 came out **470 × 202 × 252 mm** in the GLB. Dimension-critical SubD parts need support loops or creases, or should be modelled with bevels only and checked automatically (section 7.4) **[verified-local]**.
2. Boolean cutter objects are exported unless hidden. Use `use_visible=True` (or a helper collection) **[verified-local]**.
3. `Material.use_nodes` prints "expected to be removed in Blender 6.0" in 5.3. Materials already have node trees **[verified-local]**.
4. Mesh datablock names default to "Cube"/"Torus". Set `obj.data.name` too, or the inspector shows generic mesh names **[verified-local]**.
5. Agents writing raw bpy are error-prone. [LL3M](https://arxiv.org/abs/2508.08228) ([code](https://github.com/threedle/ll3m)) reports that naive LLM Blender scripts "produce low-quality outputs or fail to execute" and fixes this with a planner/coder/critic loop and a bpy RAG. [BlenderGym](https://arxiv.org/html/2504.01786v1) and a [2026 planner–actor–critic study](https://arxiv.org/html/2601.05016v1) report the same: single-shot BlenderMCP is weaker than agent loops **[paper]**. Mitigation: a small, tested **helper library** (`mat()`, `tag()`, `assign_variant()`, `import_part_glb()`, `check_dims()`) so agents call helpers instead of raw `bpy.ops`, plus a render-and-compare step (agents can render PNGs headless with Eevee or Workbench).

Reference alignment for bodywork: fSpy camera-matching ([repo](https://github.com/perarnia/fSpy), still widely used, last commit 2022) and brochure side-view drawings, scaled by the **wheelbase** from the spec table.

Blender-to-web tools ([Needle Engine](https://cloud.needle.tools/faq/can-i-create-configurators-with-needle-engine), [Verge3D](https://www.soft8soft.com/docs/manual/en/introduction/Features.html)) exist for configurators. They are commercial or runtime-bound. We only need Blender's own glTF exporter.

---

## 4. (c) Photogrammetry, Gaussian splats, LiDAR

- **Reflective and chrome parts break photogrammetry.** Reflections are reconstructed as geometry, so the standard fix is a temporary matte spray ([3dscanstore](https://www.3dscanstore.com/blog/3d-scanning-reflective-objects), [Sketchfab blog](https://sketchfab.com/blogs/community/capturing-reflective-objects-in-3d)). Artec sprayed a whole motorbike with anti-gloss spray and taped the featureless tank ([Artec](https://artec3d.com/3d-models/motorbike)). A bike-builder configurator (DAB Motors) used 3D scanning because "not all CAD parts are available" ([VZION](https://vzion.vz777.com/vzion-project.html?project=DAB&lang=en)) **[secondary]**.
- **RealityScan 2.0** (ex-RealityCapture, Jun 2025) adds AI masking, GPU alignment and a quality-analysis tool. It is Windows + CUDA only, and free under a revenue threshold ([CG Channel](https://www.cgchannel.com/2025/06/epic-games-releases-realityscan-2-0-and-realityscan-mobile-1-7/), [Epic](https://www.realityscan.com/news/realityscan-20-new-release-brings-powerful-new-features-to-a-rebranded-realitycapture)).
- **Phone LiDAR**: about ±1 cm absolute accuracy for objects with sides over 10 cm. The detection limit is about 5 cm ([Sci. Reports 2021, iPhone 12 Pro](https://pmc.ncbi.nlm.nih.gov/articles/PMC8593014)) **[paper]**. That is useless for mm-level parts.
- **Gaussian splats**: excellent for photoreal display, and three.js now has native loaders. r187 ships `GaussianSplatPLYLoader`, `SPLATLoader`, `KSPLATLoader` and `GLTFGaussianSplatLoaderExtension` (local `node_modules/three/examples/jsm/loaders/`) **[verified-local]**. [Spark 2.0](https://www.worldlabs.ai/blog/spark-2.0) ([repo](https://github.com/sparkjsdev/spark), MIT) streams LoD splats in three.js. `KHR_gaussian_splatting` went from release candidate in Feb 2026 ([Digital Production](https://digitalproduction.com/2026/02/04/gltf-learns-to-splat-without-losing-the-plot/)) to reported ratification in Sept 2026 ([radiancefields.com](https://radiancefields.com/platforms/the-khronos-group), single source). But **splats are not separable parts**: no part hierarchy, no exploded view. Mesh extraction (2DGS/PGSR/GOF) reaches about 0.5 mm Chamfer only on lab datasets (DTU), and reflective surfaces stay hard (comparison tables in e.g. [arXiv 2601.17835](https://arxiv.org/pdf/2601.17835)) **[paper, read from search snippets]**.
- **Bottom line**: we have no physical bikes, so scanning is moot. Even with access, scanning gives only an outer skin, which is useful for **checking proportions** of bodywork (tank, seat, plastics). Engine internals and part separation still need CAD.

---

## 5. (d) AI image-to-3D in 2026: usable for mechanical parts?

| System | Status (2026) | Notes for us |
|---|---|---|
| **TRELLIS.2** (Microsoft, 4B, Dec 2025) | Open, **MIT**. Needs **≥24 GB VRAM** (tested A100/H100). Outputs PBR GLB at 512³–1536³ ([repo](https://github.com/microsoft/TRELLIS.2)) **[official-doc]** | Cannot run locally: this machine has an **RTX 2080 SUPER, 8 GB** (`lspci`). Cloud GPU only |
| **Hunyuan3D 2.1** (Tencent, Jun 2025) | Open weights under the Tencent community licence. "10 GB VRAM for shape, 21 GB for texture" ([repo](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1)). Hosted HY-3D 3.x ([timeline](https://app.cinevva.com/guides/ai-3d-model-generation-timeline-2026)) | Shape-only might fit 8 GB with offloading (unverified) |
| **Hunyuan3D-Part** (P3-SAM segmentation + X-Part, Sep 2025) | Light open version ([HF](https://huggingface.co/tencent/Hunyuan3D-Part)) | Splits a generated mesh into semantic parts, not OEM parts |
| **Part-aware research**: OmniPart, PartCrafter, PartPacker, PartBloom | [OmniPart](https://arxiv.org/abs/2507.06165), [PartCrafter](https://arxiv.org/html/2506.05573v1), [PartBloom (Dec 2026)](https://arxiv.org/pdf/2612.11570) **[paper]** | Parts are plausible, not dimensionally exact |
| **Rodin Gen-2 / 2.5**, **Meshy 6/7**, **Tripo H3.1 / P2.0**, **SAM 3D** (Meta, Nov 2025) | Hosted (SAM 3D open, custom licence). Dated list in [Cinevva timeline](https://app.cinevva.com/guides/ai-3d-model-generation-timeline-2026). Comparisons: [3daistudio](https://www.3daistudio.com/blog/best-3d-model-generation-apis-2026), [inker.si](https://inker.si/blog/best-ai-3d-model-generators-2026) **[secondary]** | Good-looking assets, but none outputs mm-accurate engineering geometry |

**Assessment.** None of these systems takes dimensions as input. Output scale is arbitrary, topology is a dense triangle soup or remeshed quads, and hidden internals (crank, gearbox) are invented. **Usable only for** quick look-dev of non-critical props (garage environment, rider figure, tools), and possibly as a **proportion reference** for bodywork from the user's photos (`reference/*.png`), to be re-modelled cleanly. Not for catalogue parts.

---

## 6. (f) Encoding the OEM parts catalogue as the configurator data model

### 6.1 How industry does it
Interactive 3D parts catalogues (Cortona3D [RapidCatalog](https://cortona3d.com/en/rapidcatalog), [Documoto](https://www.documoto.com/blog/what-is-a-3d-parts-catalog-and-when-should-manufacturers-use-one), PTC [Windchill S1000D IPD](https://support.ptc.com/help/wnc/r11.2.0.0/en/Windchill_Help_Center/s1000d_solution_parts_editor_working_with_s1000d.html)) all link **item (callout) number ↔ part number ↔ quantity ↔ 3D node**, with two-way selection (click part → BOM row highlights, click row → zoom to part). Applicability (model, serial range, configuration) is a first-class field ([Systems Online](https://sysonline.com/blog/aerospace-interactive-parts-manual)) **[secondary]**. This matches a motorcycle microfiche exactly.

### 6.2 What our fiche data looks like (sibling agent output, read locally)
`research/xr650r/fiche/xr650r-2004-ed/parts.json` (source: cmsnl.com): **48 assemblies, 1,022 lines, ~1,501 physical pieces, of which ~711 are Honda standard hardware (9xxxx part numbers)** **[derived, verified-local count]**. Colour is encoded in the part number suffix plus the name, e.g. `17207MBN670ZA` "COVER,AIR/*NH196*" and `50100MBN650ZA` "FRAME BOD*NH146M*". Frame and engine serial ranges sit on the model.

### 6.3 Proposed schema (`src/data/catalog/<bike>.json`, built from fiche JSON)
```jsonc
{
  "bike": "xr650r", "catalogSource": "https://www.cmsnl.com/x_model6946/partslist/",
  "applicability": { "modelYear": 2004, "area": "ED", "frame": ["4K240001","4K299999"] },
  "assemblies": [{
    "code": "F__1400", "title": "FUEL TANK", "group": "fuel",            // group = BikeModel GROUPS key
    "diagram": "research/xr650r/fiche/xr650r-2004-ed/F__1400_fuel-tank.gif",
    "items": [{
      "ref": "8", "partNo": "17520MBNA00ZA", "oemName": "TANK SET, FUEL (WL)", "qty": 1,
      "colorCode": "WL", "supersededBy": null, "serial": [null, null],
      "nodes": ["fuel_tank"],                       // GLB node names (1 item -> n nodes for qty>1)
      "modelled": "full|simplified|hidden|not-modelled",
      "dims": "research/xr650r/data/fuel_tank.json" // parameter table with sources
    }]
  }],
  "colorSchemes": [{ "id": "2004_std", "name": "Red/White", "variant": "2004_std",   // = KHR_materials_variants name
                     "codes": { "R-134": "#c8102e", "NH-196": "#e9e9e6" }, "src": "..." }],
  "options": [{ "slot": "rims", "choices": [ { "id": "silver", "variant": "rims_silver" }, { "id": "gold", "variant": "rims_gold" } ] },
              { "slot": "front_wheel", "choices": [ { "id": "21in_oem", "node": "front_wheel_oem" }, { "id": "17in_sm", "node": "front_wheel_17" } ] }]
}
```

### 6.4 Linking 3D nodes to it
- **Node name = stable part id** in snake_case (`fuel_tank`, `cyl_head_bolt_3`). **Do not use `: . / [ ]` in names.** three.js `PropertyBinding.sanitizeNodeName` strips them, so `assy:engine` loads as `assyengine` (local r187 `src/animation/PropertyBinding.js` line 187) **[verified-local]**.
- Put a **minimal** catalogue key in node `extras` (`{fiche:"F__1400", ref:"8", partNo:"17520MBNA00ZA", qty:1}`). It ends up in `object.userData` ([three.js #18445](https://github.com/mrdoob/three.js/issues/18445)). Keep the full catalogue in the JSON, which is the single source of truth. Put extras on **nodes, not primitives**, because primitive extras land on shared `BufferGeometry` ([issue summary](https://lightrun.com/answers/mrdoob-three-js-gltfloader-primitive-type-extras)). `EXT_structural_metadata` is overkill and three has no loader support ([discourse](https://discourse.threejs.org/t/metadata-with-three-js-gltf-glb-and-ifc/92575)).
- Fasteners: one catalogue line with qty 6 maps to six nodes `…_1..6`, or to one `InstancedMesh`/`BatchedMesh` whose instance ids map back to the line.
- Picking → `userData.partNo` → inspector shows ref, part no., qty, the fiche diagram image with the callout, specs from the parameter table, and sources.
- Validation script (CI): every catalogue item is `modelled` or explicitly `not-modelled`. Every GLB node has a catalogue entry or is in an allowlist (rig, helpers).

---

## 7. (g) Dimension-driven modelling from service-data tables

### 7.1 Parameter table format (one per assembly)
```jsonc
// research/xr650r/data/brake_front.json
{ "disc_od_mm":   { "v": 256, "src": "SM 2000 p.15-4 'Brake disc'", "tag": "oem-manual" },
  "disc_thk_mm":  { "v": 4.0, "min": 3.5, "src": "SM p.15-2 service limit", "tag": "oem-manual" },
  "hub_pcd_mm":   { "v": 116, "src": "measured from fiche + aftermarket disc spec URL", "tag": "aftermarket-spec" } }
```
The tags are the ones this project already uses: `oem-manual | oem-brochure | aftermarket-spec | owner-measured | derived | estimated`. Use the **standard (new) value**, not the service limit, and keep the limit only as metadata.

### 7.2 Where the numbers come from (typical coverage)
- Service manual "Service data" tables: bore, stroke, piston OD, ring gaps, valve head and stem dia, valve spring free length, cam lobe height, rod small/big-end ID, crank runout, clutch plate thickness and count, fork tube OD, spring free length, disc thickness, rim runout, chain size and links, sprocket teeth.
- Spec pages: wheelbase, rake, trail, seat height, ground clearance, overall L/W/H, tyre sizes.
- Fasteners: the fiche gives thread×length in the name (`BOLT, FLANGE 6X12`). Torque tables give thread size.
- Aftermarket catalogues (discs, sprockets, bearings, seals with ID×OD×W, pistons) give exact outer dimensions. Bearings and seals pin down hub, axle and crank journal diameters.
- Gaps (case shapes, head fins, tank volume shape) come from **scaled orthographic photos and fiche diagrams**, tagged `estimated`.

### 7.3 Build order (dimension chain)
Hard points first: axles → wheelbase, steering head (rake, offset), swingarm pivot, engine mounts. Then the engine as one sub-assembly in its own frame (crank centre, cylinder axis tilt, bore and stroke, rod length, deck height = rod + ½stroke + pin-to-crown). Then the parts that hang off the hard points. This mirrors the `BikeModel.geometry` and `engineParams` contract.

### 7.4 Automated dimension checks
After every bake, a Python or Node script reads the GLB (`poc/glb_inspect.py` shows the JSON walk; three.js `Box3.setFromObject` in `poc/three_load_check.mjs`) and asserts node bounding boxes against the tables within tolerance. Example checks: disc OD, rim OD, tank L×W×H, wheelbase between axle nodes. This would have caught the SubD tank shrink in 3.5.1 automatically.

---

## 8. (e) three.js exploded view and configurator practice

| Topic | Practice | Source |
|---|---|---|
| Scene graph | One GLB per bike (or per major assembly for lazy loading). Every catalogue part is a separate node. Rig pivots are empty nodes with origins at the axles, steering axis and pivots | Exploded views require separate objects authored in the DCC ([discourse](https://discourse.threejs.org/t/how-can-i-split-a-glb-model-into-all-parts-in-react-three-fiber/32084)) |
| Exploded view | Store explicit per-part explode offsets and delays (our `addPart({explode, explodeDelay})`) rather than radial-from-centre. Can also be stored in node `extras.explode` | Hand-placed exploded positions plus interpolation ([discourse](https://discourse.threejs.org/t/model-explosion-effect/13446)) vs centre-direction ([discourse](https://discourse.threejs.org/t/model-explosion/20787)) |
| Colour variants | `KHR_materials_variants`. three r187 does not apply it automatically: use the ~30-line `selectVariant()` from the official example ([example](https://threejs.org/examples/#webgl_loader_gltf_variants), local copy `raw/web/three-variants-example.html`) or model-viewer's plugin ([source](https://cdn.jsdelivr.net/npm/@google/model-viewer@4.2.0/src/three-components/gltf-instance/VariantMaterialLoaderPlugin.ts)). Spec: [KHR_materials_variants](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_variants). The takahirox plugin repo is stale (last push 2022) | **[verified-local]** switching works |
| Free colour picker | Paint materials shared by id (`paint_primary`) and `material.color.set()` at runtime. Variants are only for **named OEM schemes** | – |
| Part swaps (wheels, exhausts, seats) | Materials variants **cannot swap geometry**. Ship alternatives as separate nodes or sub-scenes, then toggle `visible` or attach to the rig socket (`frontWheel`). `KHR_node_visibility` is only a draft (merged Oct 2025) with no three.js core support ([PR #2410](https://github.com/KhronosGroup/glTF/pull/2410), [gltf-transform](https://gltf-transform.dev/modules/extensions/classes/KHRNodeVisibility)) | **[official-doc]** |
| Liveries and decals | UV-mapped decal atlas on tank and shrouds (Blender UVs). Offset and scale via `KHR_texture_transform` (supported natively by GLTFLoader and exported by Blender). Projected `DecalGeometry` for runtime stickers ([example](https://threejs.org/examples/#webgl_decals)). Source the decal shapes from the fiche "STRIPE" assemblies (e.g. XR650R `F__3004 STRIPE`) | local loader extension list **[verified-local]** |
| Compression | Meshopt by default (`gltf-transform optimize` default is now `meshopt`). Draco is also supported. KTX2 for textures. three r187 GLTFLoader handles `EXT_meshopt_compression`, `KHR_meshopt_compression`, `KHR_draco_mesh_compression`, `KHR_texture_basisu`, `EXT_texture_webp/avif`, `KHR_mesh_quantization` | [CLI docs](https://gltf-transform.dev/cli), local loader **[verified-local]** |
| **Critical gltf-transform flags** | Defaults `--flatten true --join true --join-named true --palette true --simplify true` **destroy part separation and variant materials**. Use `--flatten false --join-named false --palette false --simplify false` (`--join true` is then safe: it merges primitives within a named node) | `optimize -h` (v4.5.1) **[verified-local]** |
| Draw calls | ~1,500 pieces per bike. Each distinct mesh is ≥1 draw call. Use `InstancedMesh` for identical fasteners and spokes and `BatchedMesh` for many distinct static parts sharing a material (`setVisibleAt`, `setColorAt`, one material per batch) ([docs](https://threejs.org/docs/pages/BatchedMesh.html), [discourse](https://discourse.threejs.org/t/how-to-choose-between-instancedmesh-and-batchedmesh/81221)). Hide engine internals unless x-ray or explode is on | **[official-doc]** |
| Budgets | Google Scene Viewer guidance: ≤100k tris (30–50k ideal), ≤10 materials, 2048² textures, ≤10 MB, ≥3 LODs for mobile ([Unity guide](https://unity.com/resources/cad-to-real-time-3d-pipeline)). For a desktop simulator, target ≈1–2 M tris total with internals hidden and LOD via `THREE.LOD` or `gltf-transform simplify` per node | **[secondary]** |
| Selection outline | Built-in `OutlinePass` (screen-space, slow at high resolution, [thread](https://discourse.threejs.org/t/performance-issues-with-three-outlinepass/7363)) or pmndrs [postprocessing](https://github.com/pmndrs/postprocessing) (merged passes, MSAA). The cheap alternative is an inverted-hull or emissive tint on the picked mesh. WebGPU needs TSL post-processing ([manual](https://threejs.org/manual/en/webgpu-postprocessing.html)) | **[official-doc/secondary]** |
| Picking performance | [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (active, last push Dec 2026) for raycasting thousands of meshes | **[official-doc]** |
| PBR materials | Measured base values from [physicallybased.info](https://physicallybased.info) (API available). CC0 textures from [ambientCG](https://ambientcg.com) and [Poly Haven](https://polyhaven.com/faq) (check the per-asset licence). Paint = clearcoat. Anodised rims = metal with colour | **[secondary]** |
| Examples | Real-time WebGL motorcycle and vehicle configurators are mostly three.js ([interact.gallery 2026](https://www.interact.gallery/blog/car-configurators-real-time-vs-pixel-streaming)). [4×4 Builder](https://discourse.threejs.org/t/4x4-builder-off-road-vehicle-configurator/20428) (open-source R3F vehicle configurator + driving). Road-bike configurator on `WebGPURenderer` ([discourse](https://discourse.threejs.org/t/my-3d-product-configurator-demo/95925)). Vendor motorcycle configurator stack Three.js + Blender + Draco ([Darul](https://darulsolutions.com/work/web-product-configurators-54/)) | **[secondary]** |

---

## 9. Proofs of concept run for this report (all under `research/_methodology/poc/`)

| Script | What it shows | Result |
|---|---|---|
| `b3d_disc_poc.py` | Parameter dict → build123d drilled brake disc + 6 bolts → GLB and STEP | Names and hierarchy kept, metres, Z-up root rotation, 40 primitives/part before join |
| `b3d_sprocket_fastener_poc.py` | bd_warehouse 48T sprocket (520 pitch) + DIN 1665 flange bolts | 3.2 s. 5.39 MB → 0.78 MB after optimize. No M10×1.25 in the table |
| `blender_variants_poc.py` | Headless Blender 5.3.1: array-fin cylinder with exact boolean bore and bevel, SubD tank, rim, 3 `KHR_materials_variants`, custom props → extras | 0.9 s. Variants, extras and clearcoat exported. SubD tank shrank 16 % |
| `three_load_check.mjs` | three r187 GLTFLoader in Node: names, userData, bbox in metres, variant switch | Works. `:` stripped from names |
| `three_bake_check.mjs` | Bake three.js procedural geometry to GLB in Node (GLTFExporter + FileReader polyfill) | Works. userData → extras |
| `glb_inspect.py` | Dependency-free GLB JSON tree dump (names, mats, extras, variants) | – |
Outputs: `poc/out/*.glb|.step`. All dimensions in the PoCs are **placeholders**, not sourced values.

Commands used (venv and Blender live in the session scratchpad; for the project use `~/opt` and `tools/asset-venv`, see section 10):
```bash
python3 -m venv asset-venv && asset-venv/bin/pip install build123d bd_warehouse   # OCP wheels exist for cp311–cp314
asset-venv/bin/python -I research/_methodology/poc/b3d_disc_poc.py research/_methodology/poc/out
blender -b --factory-startup --python research/_methodology/poc/blender_variants_poc.py -- $PWD/research/_methodology/poc/out/blender_poc.glb
npx -y @gltf-transform/cli@4.5.1 optimize in.glb out.glb --flatten false --join-named false --palette false \
    --simplify false --instance false --compress meshopt --texture-compress false
npx -y @gltf-transform/cli@4.5.1 inspect out.glb
node research/_methodology/poc/three_load_check.mjs out.glb
```

---

## 10. Comparison and recommendation

| Criterion | JS primitives (now) | Blender bpy only | build123d only | **Hybrid (recommended)** |
|---|---|---|---|---|
| Dimensional exactness | medium (manual maths, no fillets) | medium (SubD drift, booleans fragile) | **high** (B-rep) | **high** |
| Castings, fins, machined detail | poor | good (manual) | **good** (fillet, shell, loft) | good |
| Organic bodywork, seat, tyres | poor | **best** | fair (lofts) | **best** |
| UVs, decals, liveries | poor | **best** | none | **best** |
| Colour variants in file | no | **native** | no | **native** |
| Agent-writability | **easy** | fragile without helpers | good (best-studied LLM CAD target) | good, with helper libraries |
| Re-run when a dimension changes | instant | script re-run | script re-run | make-style rebuild |
| Toolchain | none | 406 MB portable Blender | pip venv | both, plus gltf-transform |
| Runtime cost | geometry built on load | GLB load | GLB load | GLB load (+ small JS procedural) |
| STEP for other uses | no | no | **yes** | yes |

**Staged plan**

**Stage 0 (now, no disruption).** Keep `primitives.js` and the bike modules as they are, since they give the app a working bike. Freeze the **part-id convention** (snake_case, no `:./[]`, `<thing>_<side>_<n>`). Have every `addPart` id reference a fiche `{code, ref}`. Start per-bike parameter tables (`research/<bike>/data/*.json`, section 7.1) from the service manuals the bike agents are extracting.

**Stage 1 (tooling, half a day).** Proposed layout, created by the owner of `tools/`, not by this research task:
```
tools/asset-pipeline/
  setup.sh            # downloads Blender 5.3.1 portable to ~/opt, creates asset-venv with build123d+bd_warehouse, npm i -D @gltf-transform/cli
  cad/<bike>/*.py     # build123d part generators: read params JSON -> write build/cad/<bike>/<assy>.glb (+ .step)
  blender/lib/*.py    # helper lib: materials, variants, tagging, import_cad(), check_dims(), render_preview()
  blender/<bike>.py   # assembles CAD GLBs + organic parts + variants -> build/<bike>.raw.glb
  bake.mjs            # gltf-transform optimize (flags from section 8) -> public/models/<bike>.glb ; validate ; dimension asserts
  Makefile            # make xr650r  (only rebuilds changed assemblies)
```
Add `npm run assets` to package.json.

**Stage 2 (pilot one assembly end to end; front wheel and brake on the XR650R).** Hub, disc, rotor bolts, rim (21×1.60), 36 spokes (instanced), tyre (Blender, tread via geometry nodes or array), axle, spacers, bearings (bd_warehouse, sizes from fiche or bearing numbers), caliper. Write a `GLBPartLoader` adapter in `src/core`, owned by the core agent, that loads the GLB, finds nodes by id, calls `model.addPart({id, object: node, …})`, parents to `frontWheel`, and keeps explode vectors in JS or `extras`. Compare draw calls, triangles and looks against the JS version using `tools/shot.mjs`.

**Stage 3 (engine, the biggest value).** Crankcases, cylinder, head, cam cover, crank, rod, piston, valves, cams, clutch, gearbox shafts in build123d from service data (bore, stroke, rod length, valve sizes, lift, gear teeth if listed). Keep the animation pivots as empty nodes at the exact kinematic origins (`crank`, `piston`, `conrod`, `cams[]`, valves). `pose()` keeps working unchanged.

**Stage 4 (chassis).** Frame and swingarm as build123d sweeps along tube centre lines (hard points from the geometry table: steering head, pivot, shock mounts), plus gussets and brackets. Fork and shock in build123d. Bodywork, seat, tank, cables and hoses in Blender, aligned to brochure side views and `reference/*.png` (fSpy), with dimension asserts on L×W×H and mount holes.

**Stage 5 (configurator).** Catalogue JSON (section 6.3) generated from the fiche transcriptions. OEM colour schemes as `KHR_materials_variants` named after model year and colour code. Free colour picker via shared paint materials. Wheel and part swaps as alternate sub-scenes on rig sockets. Decals as UV atlases plus `KHR_texture_transform`.

**Stage 6 (performance and QA).** `InstancedMesh` for fasteners and spokes, `BatchedMesh` for the static frame/engine shell per material, internals hidden unless in explode or x-ray, `three-mesh-bvh` picking, `THREE.LOD` for the ride mode. CI: `gltf-transform validate`, catalogue↔node coverage report, dimension asserts, screenshot diffs via `tools/shot.mjs`.

**Why not "Blender only" or "CAD only".** Blender alone gives weaker exactness for castings and is more fragile for agents. CAD alone cannot do UVs, decals or variants, and it is weak on organic shapes. **Why not stay pure JS.** Every real part as code-built primitives means reinventing fillets and booleans. The result will not hold up next to manual diagrams, and there is no path to variants or textures. JS stays for runtime-parametric and placeholder geometry, and can be baked to GLB the same way if needed.

---

## 11. Gaps and open questions
- **No OEM CAD exists publicly** for these bikes. Exactness is limited by what service data, fiche drawings and aftermarket specs give. Case and head *shapes* will be `estimated`, fitted to scaled photos.
- bd_warehouse lacks JIS/Honda fine-pitch flange-bolt tables (its DIN 1665 table offers M5-0.8, M6-1, M8-1.25, M10-1.5, M12-1.75…; M10×1.25 and M12×1.25 are missing). We need a small custom table (`flange bolt d×L`, head across-flats) from the relevant JIS flange-bolt standard or Honda/Yamaha/Suzuki standard-parts data. Source not yet researched.
- `pip install bpy` needs Python 3.13 (not present). Use portable Blender.
- AI and scan tools were not benchmarked locally (8 GB GPU < TRELLIS.2's 24 GB minimum).
- The `KHR_gaussian_splatting` ratification date (Sept 2026) rests on one secondary source.
- The Blender variants Python API is the add-on's internal PropertyGroup data, not a stable public API. Pin the Blender version (5.3.1) in `setup.sh`.
- I could not confirm a 2025–26 open-source three.js *motorcycle* configurator repo to borrow from. The references above are car, bike-bicycle and generic configurators.
