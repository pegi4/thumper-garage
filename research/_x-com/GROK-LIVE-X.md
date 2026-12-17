# Thumper Garage – X Research (June–December 2026)

Live X search results focused on interactive 3D engines, motorcycle sims, configurators, engine sound, and 3D workflows.  
Current date of research: 16 December 2026.

---

## 1. Engine / Mechanical Explainers

Highest-engagement interactive or animated engine cutaways and “how it works” pieces:

- **https://x.com/your_javaguy/status/2117856972712157186**  
  @your_javaguy · 4 Nov 2026 · 131 likes, 21 reposts, 6.9k views  
  Interactive 3D V8 built with Kimi. Cutaway / X-ray / exploded views, scrubbable crankshaft, full four-stroke cycle with every piston, valve, gauge and chart driven from one mechanical model.

- **https://x.com/cutetoxicguy/status/2130769462458810588**  
  @cutetoxicguy · 9 Dec 2026  
  “Machine Skill” agent researches real dimensions then builds an interactive Three.js cutaway (exploded, X-ray, slow-motion, live equations). Example industrial pump with computed curve.

- Multiple Claude/Blender MCP jet-engine demos (e.g. @Promixyz Nov 2026, @DemNikoArt Dec 2026) show fully animated multi-stage turbines with cutaways. Common pattern: short vertical video of the running cutaway + link to live browser version.

- **@Emir_Hanic** (23 Oct 2026) posts classic Blender Cycles exploded-view animations of inline-4 engines from GrabCAD models.

**What got engagement**: interactive browser versions you can take apart yourself, clean dark studio lighting, ability to scrub or explode, and a short “built with AI in X hours” caption.

---

## 2. Motorcycle & Dirt-Bike Games / Sims

- **https://x.com/MengTo/status/2125995984400654658**  
  @MengTo · 26 Nov 2026 · **5,019 likes, 406 reposts, 290k views**  
  Endless Three.js motorcycle ride built with GPT. Fisheye + dolly-zoom + parallax road, particles and clouds. Open-sourced the skills.

- **https://x.com/TheEmporium83/status/2131611283619246497**  
  @TheEmporium83 · 12 Dec 2026 · 52 likes, 9 reposts  
  OpenMCM2: full open-source recreation of Motocross Madness 2 (Rust engine + WebGPU browser version). Custom tracks, multiplayer, original physics and sounds.

- **https://x.com/dinhhiep86/status/2126769776513204703**  
  @dinhhiep86 · 28 Nov 2026  
  “Đất Đỏ Motocross”: free browser motocross racer (Three.js) with lane switching, jumps, turbo and engine heat management.

- @BuildWithBeast (11 Dec 2026): Three.js BMX prototype where the entire planet rolls under the wheels.

---

## 3. Configurators

- **https://x.com/SouranyPhomhome/status/2098523799666696302**  
  @SouranyPhomhome · 11 Sep 2026 · 105 likes, 102 bookmarks  
  Interactive 3D car configurator (paint, wheels, interior, doors/trunk open, 360° interior). Blender model → Three.js. Glassmorphism UI. Full tutorial + free prompt.

- **https://x.com/visionaries777/status/2084112090189742364**  
  @visionaries777 · 3 Aug 2026  
  “Ultimate 3D Configurator for Motocross Graphics” (garage-360.com): rotate, customise graphics, preview, order.

- Other Three.js / React-Three-Fiber car and truck-cap configurators. Praise is for smooth colour/wheel swaps, opening parts, and clean mobile-friendly UI. Stack is almost always Blender → glTF → R3F + drei.

---

## 4. Engine Sound

- **https://x.com/joeljohnson/status/2122311723701141854**  
  @joeljohnson · 16 Nov 2026 · 327 likes  
  Pure procedural “engine synthesizer” (zero samples). Models sound-wave collisions in blocks and exhausts. 61 engines. Real-time CPU, browser demo.

- @snvalchev (22 Aug 2026): Offline baker for AngeTheGreat’s engine-sim so the heavy simulation can be used as lightweight runtime audio in games.

- Multiple racing-game prototypes synthesize engine sound from RPM + cylinder count directly in the browser (Three.js / WebGPU). Granular synthesis from 1–2 clips is also popular.

- Single-cylinder / thumper-specific posts are rare.

---

## 5. How People Build the 3D

- Blender MCP + AI agents is the dominant 2026 workflow.  
  @givros (23 Jul 2026, 402 likes) compared img2threejs vs Blender MCP on the same Canyon gravel-bike photo — Blender MCP produced far more accurate frame, drivetrain and brakes.

- “Research dimensions first, then generate geometry” tools (Construct, Machine Skill) that export glTF with named parts and working joints.

- Gaussian splatting: @willeastcott (18 Jul 2026) showed a spectacular compressed Gaussian splat of a CFMOTO 450SR-S (13 MB SOG). Excellent for visual reference, poor for separable mechanical parts.

- **Complaints**: AI image-to-3D is fast but inaccurate on mechanical detail and topology; pure procedural Three.js code is tiny and precise but slow to author; CAD → glTF is still the gold standard when you have the source (service manuals).

---

## 6. These Exact Bikes

Almost nothing on 3D models, scans, CAD, blueprints or parts fiche for XR650R/L, NX650 Dominator, XT600 (2KF etc.) or DR650SE in the June–December 2026 window.

Closest relevant posts:
- @bike_bound (11 Dec 2026) — custom 1991 Honda NX650 Dominator builds (Paris-Dakar tank, CRF forks, XR600R plastics). Photo/video only, no 3D or measurements.

No posts sharing service-manual scans, microfiche, exact measurements or public 3D models of the RFVC, XT600 or DR650 engines.

---

## 7. Trends Right Now (December 2026)

Common viral format this month:
- 15–60 second vertical video of a polished browser demo
- Caption: “Built in X hours with GPT-6.3 Astra / Claude + Three.js + Blender, zero external assets, open-sourced”
- Playable link in the first reply
- High-contrast dark studio or cinematic lighting, fisheye/parallax camera moves, procedural everything
- Engagement drivers: “you can try it in the browser right now” + open-source skills/prompts

Biggest recent examples: the 24 km mountain-to-coast browser driving game with synthesized audio (@BrokeAIDev, 16 Dec, 607 likes / 45k views) and the endless motorcycle ride style.

---

## TOP 15 Most Relevant Posts (ranked by relevance + engagement)

1. @MengTo — endless Three.js motorcycle ride (26 Nov, 5k likes / 290k views)  
   https://x.com/MengTo/status/2125995984400654658

2. @your_javaguy — interactive V8 cutaway/exploded (4 Nov)  
   https://x.com/your_javaguy/status/2117856972712157186

3. @joeljohnson — pure procedural engine synthesizer (16 Nov, 327 likes)  
   https://x.com/joeljohnson/status/2122311723701141854

4. @SouranyPhomhome — high-quality car configurator tutorial (11 Sep)  
   https://x.com/SouranyPhomhome/status/2098523799666696302

5. @BrokeAIDev — browser driving game with synthesized engine audio (16 Dec)  
   https://x.com/BrokeAIDev/status/2133084129386463677

6. @willeastcott — Gaussian splat of a motorcycle (Jul)

7. @TheEmporium83 — Motocross Madness 2 browser recreation (12 Dec)  
   https://x.com/TheEmporium83/status/2131611283619246497

8. @visionaries777 — motocross graphics 3D configurator

9. @givros — Blender MCP vs image-to-3D on a real bike (Jul)

10. @snvalchev — AngeTheGreat engine-sim baker for games

11. @dinhhiep86 — browser motocross racer

12. @cutetoxicguy — Machine Skill interactive mechanical cutaways

13. @Emir_Hanic — professional Blender exploded engine renders

14. @annngry_coder — Three.js/WebGPU racing prototype with synthesized sound

15. @bike_bound — real NX650 Dominator custom builds (reference photos)

---

## 15 Accounts to Follow

1. **@MengTo** — Three.js motorcycle/ride demos and open skills
2. **@your_javaguy** — interactive engine simulators
3. **@joeljohnson** — procedural audio / engine synthesis
4. **@willeastcott** — Gaussian splatting + web 3D
5. **@SouranyPhomhome** — premium configurator workflows
6. **@cutetoxicguy** — AI agent skills for mechanical 3D
7. **@DemNikoArt** — high-end Blender mechanical animation
8. **@NickDevFE** — img2threejs / image-to-interactive-3D
9. **@Emir_Hanic** — exploded-view specialist
10. **@visionaries777** — motocross/product configurators
11. **@BrokeAIDev** — rapid AI browser game prototypes
12. **@TheEmporium83** — open-source motocross preservation
13. **@givros** — Blender MCP + AI 3D comparison posts
14. **@snvalchev** — engine-sim practical integration
15. **@bike_bound** — real classic enduro/custom builds for reference

---

## Ranked Ideas to Copy for Thumper Garage  
*(biggest impact for least effort first)*

1. **Playable browser link + short vertical demo video** (MengTo / BrokeAIDev style). Highest engagement lever right now.
2. **Simple colour + wheel configurator** (SouranyPhomhome pattern). Easiest high-impact next step.
3. **Scrubbable / slow-motion crank + exploded view** (your_javaguy V8 style). You already have the animation — just expose the controls.
4. **Procedural single-cylinder “thumper” sound** layered on top of existing synthesis (joeljohnson / engine-sim baker approach). Instant character.
5. **Dark studio lighting + subtle floor reflection + clean labels** on the cutaway. Matches every high-engagement mechanical demo.
6. **Open-source the skills/prompts** you used (or a simplified version). Massive share multiplier in this community.
7. **Gaussian splat of a real XR/XT/DR** as a visual reference overlay or “real bike mode”.
8. **Part-name tooltips / service-manual style callouts** that appear on hover or explode. Turns the model into a learning tool.
9. **Ride mode with simple lean + suspension** (even arcade) using Rapier or a light custom solver. People love watching the bike move.
10. **“Built from the factory manuals” caption + side-by-side with a real photo**. Authenticity is rare and valuable in the AI-slop landscape.

---

## 8. Claude Code Skills & Actual Tools / Technology Stack

These are the real tools and Claude Code skills people are actively using (and sharing) in 2026 to build interactive 3D mechanical demos, configurators, and browser engines.

### Core Claude Code + Blender Stack
- **Blender MCP** (ahujasid/mcp-for-blender) — Claude drives Blender directly. Most cited single tool.
- **blender-skills** (arjun988/blender-skills) — 94 specialist skills: hard-surface modeling, retopology, UVs, materials, rigging, export to Unreal/Unity/Godot. Works with Claude Code, Cursor, Codex via MCP.
- **Finn’s finn-x-blender-mcp skill** — Large free skill pack (50+ systems) focused on 3D animation, exploded views, cutaways, living X-rays. Install as Claude plugin.
- **Machine Skill** (Airsup) — Researches real-world dimensions → generates interactive Three.js cutaways with exploded views, slow-motion, live equations.
- **Construct** — AI researches object → deterministic engine builds geometry with named parts, joints, and glTF export. Provenance labels on every part.

### Three.js / Web Stack Skills
- **threejs-game-skills** — Agent skills for gameplay, VFX, UI, audio in Three.js.
- **anatomy** + **anatomy-reveal** — Isometric exploded machines, SVG + WebGL cutaways and reveal animations.
- **MengTo’s open skills** — Fisheye dolly-zoom, endless parallax ride, particles/clouds (used for the viral motorcycle ride).
- React Three Fiber + drei + glTF-Transform + Rapier (WASM physics) — Standard stack for configurators and vehicle demos.

### Other Useful Tools Mentioned
- **Loopcut** — Agent sits inside Blender with undo checkpoints.
- **Geometry Script** — Geometry Nodes as Python API.
- **CadQuery / OpenSCAD / build123d** — Code-based CAD for precise mechanical parts.
- **glTF-Transform** — Mesh optimization and compression for web.
- **Rapier** — Physics engine (Rust/WASM) used in browser vehicle demos.
- **jsfxr** / procedural audio pipelines — Quick engine-like sounds.
- **Hyperframes + Remotion skills** — Turn Three.js scenes into short vertical videos.

### Recommended Starting Stack for Thumper Garage (Claude Code)
1. Blender MCP + blender-skills (or Finn’s pack) for any new parts or polish.
2. Machine Skill or Construct-style workflow for accurate mechanical assemblies.
3. threejs-game-skills + anatomy-reveal for interactive exploded views and labels.
4. MengTo-style camera/parallax skills for the ride mode demo videos.
5. glTF-Transform for shipping optimized models.

These skills turn “describe the part from the service manual” into actual Blender geometry or Three.js code much faster than manual modeling.

---

**Notes**  
- You already have the hardest part (accurate separate parts + running animation + sound).  
- The biggest quick wins are exposing more interactive controls, adding a simple configurator, and packaging it as a short vertical “try it in the browser” video.  
- Exact CAD / parts fiche / measurements for XR650R, XR650L, NX650, XT600 (2KF), DR650SE are not circulating on X in this period — service manuals remain the primary source.
