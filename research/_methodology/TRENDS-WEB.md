# What people are building in browser 3D, games, sims and 3D creation: web trends, late 2026

**Date:** 16 December 2026
**Scope:** What is popular and spreading right now in browser and real-time 3D, games, simulators and 3D creation across Hacker News, GitHub, the three.js forum, Product Hunt, Awwwards/FWA, itch.io, Steam, dev blogs and news. This report is not about finding 3D models of the five bikes (that is in [`research/_x-com/REPORT.md`](/home/pegi4/Documents/motors3d/research/_x-com/REPORT.md)), and it is not about the modeling pipeline (that is in [`REPORT.md`](/home/pegi4/Documents/motors3d/research/_methodology/REPORT.md)).
**Constraint:** research only. No application code was edited.

## How this was researched

- **Seven parallel web sweeps:** breakouts; motorcycle games and sims; explainers and engine audio; configurators and award sites; AI 3D and world models; tech stack; per-platform popularity.
- **Two adversarial fact-check passes** re-opened 240 findings: 187 confirmed, 36 corrected, 17 unverifiable.
- **A completeness pass** added 27 primary-source findings for the gaps.
- **Live checks of this repo**, so recommendations build on features that already exist.

**Evidence tags in this report**

| Tag | Meaning |
|---|---|
| **[V]** | Page opened, and the claim confirmed by a second, independent fact-check |
| **[C]** | The fact-check corrected the claim; the corrected value is shown |
| **[O]** | Page opened by one researcher (gap pass), not re-checked |
| **[S]** | Seen only as a search snippet, or the fetch was blocked; treat as unverified |

Engagement numbers (HN points, stars, views, reviews) are as of the fetch date, 2026-12-16 unless stated.

**Coverage gaps. Read these before relying on the report.**

1. **Reddit is not covered.** Reddit blocks this environment's fetcher, and the search API refuses the `reddit.com` domain ("domains are not accessible to our user agent", checked 2026-12-16). There are **no** r/threejs, r/gamedev, r/proceduralgeneration, r/blender, r/simracing or r/Dirtbikes threads with upvote counts in this report. Stand-ins:
   - three.js forum view counts for r/threejs
   - BlenderArtists/BlenderNation picks for r/blender
   - Steam reviews, the MX Bikes forum and mxb-mods.com for the dirt-bike sim community
   - Overtake.gg news for sim racing

   Someone should check the subreddits by hand (Top → This Year).
2. **YouTube is thin.** Video pages redirect to a consent wall. View counts for Animagraffs come from a stats aggregator, and there are no 2026 view counts for AngeTheGreat, Driving 4 Answers or Engineering Explained.
3. **X/Twitter** returned HTTP 402. X posts are cited only where a mirror or article quotes them, and are tagged **[S]**.
4. **Search budget.** The sweeps shared a 200-search budget and used it up partway through. The later work fetched known primary URLs directly. Each section's "not covered" list says what was skipped.
5. **Owner forums.** ThumperTalk and ADVrider redirect crawlers to a paid gateway (TollBit), so owner-community sentiment about the XR/XT/DR/NX bikes is missing.

---

## 0. TL;DR

1. **The format Thumper Garage is building is having a moment, and it has been commoditized at the same time.**
   - The Claude Code skill **teardown** turns a text prompt into a single-file three.js machine simulator with one-click explode/isolate, telemetry panels and procedural audio. It has **5.2k GitHub stars and 758 forks**, and was the #1 three.js post on daily.dev in November 2026 with 331 upvotes ([repo](https://github.com/elvarofficial/teardown), [daily.dev Nov 2026](https://daily.dev/tags/threejs/best-of/2026/11)) **[V]**.
   - An exploded-view agent skill has **769 stars** ([skills.sh](https://www.skills.sh/moh4696/open-3d-skills/exploded-view), first seen 2026-10-31) **[V]**.
   - Generic "explode a machine" is no longer distinctive. **OEM-manual accuracy is.**
2. **On HN, small, specific, real-world simulators beat big games.**
   - [Firewood Splitting Simulator](https://news.ycombinator.com/item?id=48471638), 2026-06-10: 992 points **[V]**
   - [Airport Simulator](https://news.ycombinator.com/item?id=48976846), 2026-07-20: 856 points **[V]**
   - [tinysfo](https://news.ycombinator.com/item?id=50681616), 2026-11-28: 638 points **[C]**
   - [Sandwich Simulator](https://news.ycombinator.com/item?id=50594911), 2026-11-22: 615 points **[V]**
   - [Cat Petting Simulator](https://news.ycombinator.com/item?id=50869171), 2026-12-12: 551 points **[V]**

   The common recipe is one satisfying physical interaction, real-world detail, and a zero-install link. Domain experts then nitpick the realism in the comments.
3. **"Built with AI" became a liability in H2 2026, not a hook.** itch.io deleted "a couple terabytes of AI slop" ([PC Gamer, 2026-11-03](https://www.pcgamer.com/software/ai/just-deleted-a-couple-terabytes-of-ai-slop-itch-io-pushes-back-against-the-flood-of-ai-on-its-storefront/)) **[C]**. The three.js forum argued over an AI-tag proposal (142 likes) and a "Stop the slop" thread, 2026-12-10 ([forum top](https://discourse.threejs.org/top?period=yearly)) **[V]**. "Young viewers are losing interest in AI-made content" reached 585 points and 814 comments on HN, 2026-12-14 ([front page](https://news.ycombinator.com/front?day=2026-12-14)) **[O]**. Lead with authenticity and sourcing, and disclose AI assistance plainly.
4. **Physics-calculated engine sound is now a product, with a catch.** *Revving: Engine Simulator* ports AngeTheGreat's MIT engine-sim to Steam (2026-10-23), iOS and Android ([Steam](https://store.steampowered.com/app/5358500)) **[C]**. Its iOS changelog added "built-in engine recordings as a fallback" ([App Store](https://apps.apple.com/us/app/revving-engine-simulator/id6822065664)) **[S]**. It has **no single-cylinder engine**. Browser engine synths are everywhere but get little attention (most have 0 to 5 stars). The thumper niche is open, and accuracy to the real bikes is the edge.
5. **Motorcycle OEM configurators are still photo-based.**
   - KTM is a Next.js app with photographed PowerParts.
   - Harley serves Contentful 360° photo spins.
   - Triumph serves CGI stills from CAD.
   - Ducati runs on MHP's streaming platform.

   No OEM uses client-side WebGL that we could verify (page source inspected 2026-12-16; [Interact Gallery teardown, 2026-11-05](https://www.interact.gallery/blog/car-configurators-real-time-vs-pixel-streaming) **[V]**). Thumper Garage's per-part, real-time garage is already richer than any OEM motorcycle configurator.
6. **The gap between Steam restoration sims and web teardown demos is real.**
   - *My Winter Car*: 94% of 21.9k reviews, still patched in Dec 2026 ([SteamRaw](https://steamraw.com/app/4164420/my-winter-car)) **[C]**.
   - *Motorcycle For Sale Simulator*: released 2026-11-12, 86% positive ([Steam](https://store.steampowered.com/app/3721530/Motorcycle_For_Sale_Simulator/)) **[V]**.
   - On itch.io, all 45 browser motorbike games are arcade ([itch.io tag](https://itch.io/games/html5/tag-motorbike)) **[O]**.
   - **No browser project combines OEM-accurate parts, a working engine and riding.**
7. **Ride-mode peers mostly have bad sound.** ProjectMOTO (three.js + Rapier motocross, 2026-11-28) drew "the sound is annoying" ([forum](https://discourse.threejs.org/t/projectmoto-motocross-physics-prototype-with-three-js-and-rapier/97943)) **[V]**. *Motocross The Game*'s Early Access (2026-11-16, 67% of 947 reviews) was criticized for floaty air and "2-stroke-like" engine braking ([Steam thread](https://steamcommunity.com/app/3188660/discussions/0/562548265633117684/)) **[V]**. Feel and sound get judged first.
8. **Stack direction.**
   - three.js r187 (2026-10-30) is current. r186 put **native Gaussian splats** in core, but only for WebGPURenderer ([releases](https://github.com/mrdoob/three.js/releases)) **[V]**.
   - WebGPU is now 86.8% "full support" globally, but only **0.004% of Chrome page loads** submit WebGPU work ([threejsresources, 2026-11-21](https://threejsresources.com/blog/3d-product-configurators-2026)) **[V]**.
   - Firefox on Linux still lacks WebGPU in stable ([gpuweb wiki](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)) **[V]**.
   - Stay on WebGLRenderer by default.
9. **Splats, world models and AI meshes are a side track for this project.**
   - Splats are useful as photoreal backdrops (Spark 2.0 works with WebGLRenderer).
   - Part-aware AI generation (Roblox CubePart, 2026-05-28) is good only for blocking out accessories.
   - World models (Genie 4, 2026-11-18; Decart Oasis 3) are cloud-streamed video with documented physics failures. They are not a base for an accurate sim.
10. **Best launch venues:** the three.js forum Showcase and a Show HN. Product Hunt's Sep–Dec 2026 monthly top 10s are almost all agent and dev tools ([PH Dec 2026](https://www.producthunt.com/leaderboard/monthly/2026/12)) **[O]**. Frame the launch around "OEM-accurate, from the factory manuals, N parts, runs on phones, X MB".

The ranked list of concrete ideas is in **§5**.

---

## 1. Breakout projects of the last ~6 months

### 1.1 Hacker News: what got points

| Project | Date | Engagement | What it is / stack | Why it spread |
|---|---|---|---|---|
| [Firewood Splitting Simulator](https://news.ycombinator.com/item?id=48471638) **[V]** | 2026-06-10 | 992 pts, 292 comments | Split logs with an axe; logs and yard photographed by the author; tagged #vibecoding | One tactile verb, real photo assets, a "desktop toy" feel. Wood-splitters argued about realism |
| [Airport Simulator](https://news.ycombinator.com/item?id=48976846) **[V]** | 2026-07-20 | 856 / 167 | Air-traffic control game in SvelteKit + PocketBase | Flight Control nostalgia, no instructions needed. Leaderboard cheated via raw HTTP |
| [KetchUp](https://news.ycombinator.com/item?id=50418176) **[V]** | 2026-11-08 | 774 / 241 | Vibe-coded open-source SketchUp-like modeler in Rust + WebGPU | Demand for familiar browser 3D tools. Called "80% quality" |
| [tinysfo](https://news.ycombinator.com/item?id=50681616) **[C]** | 2026-11-28 | 638 / 187 | Miniature live SFO with real ATC audio and liveries | Devotion to a real place. The author **defended about 100 hours of human work** against "Claude could one-shot it". Firefox stutter and iOS crashes reported |
| [Sandwich Simulator](https://news.ycombinator.com/item?id=50594911) **[V]** | 2026-11-22 | 615 / 207 | 3D German open-sandwich builder with sliding ingredients and a **public gallery** | Quirky, tactile, share-your-creation. The gallery needed moderation |
| [Cat Petting Simulator](https://news.ycombinator.com/item?id=50869171) **[V]** | 2026-12-12 | 551 / 159 | Pet a cat with the cursor; purring, tail, bites | Audio feedback (the purr) carried it |
| [Black hole you can put in your room](https://news.ycombinator.com/item?id=49021270) **[V]** | 2026-07-23 | 477 / 193 | Event Horizon Telescope scientist's WebGL raymarcher with phone-camera AR | Expert creator plus AR "in your room". The "physically accurate" claim was disputed by another expert |
| [In-flight simulator (you're the passenger)](https://news.ycombinator.com/item?id=49693971) **[V]** | 2026-09-14 | 446 / 205 | Streamed satellite terrain, real sun, seatback map | Mundane realism as the hook. Heavy RAM use, iPhone crashes |
| [Old NVIDIA/ATI demos in the browser](https://news.ycombinator.com/item?id=50638503) **[V]** | 2026-11-25 | 358 / 80 | Rust → WebGL2/WebGPU "vibe ports" | Nostalgia. An original demo author objected to lost fidelity |
| [Putt.day](https://news.ycombinator.com/item?id=48510341) **[V]** | 2026-06-12 | 320 / 112 | Daily three.js mini-golf with **ghost trajectories** of other players | Daily ritual plus async social play plus mobile |
| [PS2 → WASM + WebGPU](https://news.ycombinator.com/item?id=50052251) **[V]** | 2026-10-12 | 316 / 159 | GS emulation in WebGPU compute | Shows WebGPU compute is production-viable |
| [Spreading liquid with three.js](https://mofu-dev.com/en/blog/fluid-foundation/) **[V]** | 2026-11-02 | 242 / 35 (HN 50341576) | Shader deep-dive blog | Striking visual plus a write-up |
| [Quake in safe Rust/WASM](https://news.ycombinator.com/item?id=50016312) **[C]** | 2026-10-09 | 241 / 182 | Mostly Claude-translated, verified with a pixel-diff "oracle" and deterministic replays | The author's own "SRP = slop rust port" label. The verification harness is the lesson |
| [Combustion Lab](https://news.ycombinator.com/item?id=48795900) **[C]** | 2026-07-05 | 235 / 80 | Browser engine builder; 0D thermodynamic model, P-V plots, dyno | See §2.3. Experts went after its numbers and its "generic AI look". Top requests: **a crank-angle stepper** and better sound |
| [Baron](https://news.ycombinator.com/item?id=50510296) **[V]** | 2026-11-15 | 234 / 68 | three.js flight sim built from a design spec by an agent, "about $10 of Opus tokens" | Cost story, open source, works on Safari. **Ctrl as throttle collided with Ctrl-W** |
| [Ben Houston: AAA lighting in three.js](https://news.ycombinator.com/item?id=50523291) **[V]** | 2026-11-16 | 166 / 82 | 20+ merged PRs for GI, SSR, probes and baking, AI-assisted | Ambition. The post itself was criticized as AI-written |
| [10 model/harness combos on one three.js task](https://news.ycombinator.com/item?id=49605433) **[V]** | 2026-09-08 | 126 / 74 | Agents that **looked at their own output in a browser** did better | Practical benchmark |
| [Catcopter](https://news.ycombinator.com/item?id=50305320) **[V]** | 2026-10-30 | 85 / 43 | three.js client plus server-side Rapier over WebSockets, assets partly via Tripo | Silly premise. Commenters spotted AI tells |
| [RoadRash ported to three.js](https://news.ycombinator.com/item?id=50158684) **[V]** | 2026-10-19 | 37 / 13 | The only motorcycle item on HN this period | Nostalgia. **The chase camera** was what people praised. A former EA staffer asked for credits |

**What made them spread** (patterns across the table, plus the three.js forum data in §4.3):
1. **One verb you can feel:** split, pet, putt, stack. The best HN hits are toys, not worlds.
2. **Real-world specificity that experts can check:** real logs, real ATC, real airport, real sun position. Experts nitpicking in the comments is part of the loop, so expect "a real XR650R does X" comments.
3. **A zero-install link that works on phones.** Threads turn negative fast on Safari/iOS crashes (tinysfo, inflight sim, Sandwich).
4. **Asynchronous social features:** ghost replays (Putt.day; levelsio added ghost flights to fly.pieter.com in March 2026 because the AI planes were boring, [X](https://x.com/levelsio/status/2038334353512493071) **[S]**) and public galleries (Sandwich).
5. **A story about the maker:** "$10 of tokens", "100 hours by hand", "15 days with Claude Code". In H2 2026 the human-effort story started to beat the AI-made story.

### 1.2 Vibe Jam and the AI-built game economy

- **Cursor Vibe Jam 2026.** It ran 1 Apr to 1 May with a ≥90% AI-code rule, web-only, no login, no loading screens, and three.js recommended ([vibejam.com](https://vibejam.com/)) **[V]**. JamVault counts **945 games, $52k awarded, 73M impressions** ([jamvault.org](https://jamvault.org/)) **[V]**. levelsio announced the winners on **2026-06-17**: "getting close to production quality". The announcement had ~378k views ([levels.io](https://levels.io/vibe-jam-2026-winners-quality)) **[V]**. The next jam is April 2027.
- **The winner was a motorbike game.** *A Game About Capybaras Delivering Food* ($25k) is a delivery game on a scooter or motorbike with a garage, engine audio, and cargo that falls off at lean or braking limits ([game](https://capybara-vibejam26.leocoout.dev/?ref=vibejam) **[V]**). It was made in about 15 days by a first-time game developer:
  - 188 commits and about 27k lines of code
  - Claude Code (Opus 4.7) in 2–3 parallel sessions
  - Cloudflare WebSockets
  - Tripo3D models, plus Suno and ElevenLabs audio

  His main lesson: the **AI-built internal tools** (debug panel, map editor, road builder) mattered more than the game code ([write-up repost, 2026-07-13](https://wpnews.pro/news/how-i-made-25k-in-15-days-with-a-game-built-by-claude-code)) **[V]**.
- **One-shot stunts.** Felix Rieseberg's single-prompt browser FPS "Saltline" took about 8 hours and about $550 of API tokens, and reached a reported ~4.37M views ([cellcog, 2026-11-09](https://cellcog.ai/blog/fable-5-2-one-shot-game-cost/), secondary) **[V]**.
- **Money is rare and fades.**
  - *Slotbound* (a LÖVE game built with Codex) self-reported $356k in 48 hours on Steam ([X](https://x.com/OptimaArchGames/status/2121818614571622489)) **[S]**.
  - fly.pieter.com fell from its $87k MRR peak in 2025 to "made money but not sustainable" ([weirdtrue](https://weirdtrue.com/cases/fly-pieter-1m-arr-17-days)) **[S]**.
  - Vibe Sail sells sponsored in-world placements ([X](https://x.com/NicolaManzini/status/2030656702958178400)) **[S]**.
- **Counter-signals.**
  - itch.io's purge and new AI-disclosure filters ([PC Gamer, 2026-11-03](https://www.pcgamer.com/software/ai/just-deleted-a-couple-terabytes-of-ai-slop-itch-io-pushes-back-against-the-flood-of-ai-on-its-storefront/)) **[C]**.
  - 49.9% of October 2026 Steam launches disclosed AI use, and about 83% of releases never reach 10 concurrent players ([FRVR](https://frvr.com/blog/news/as-steam-is-flooded-with-ai-slop-83-of-game-releases-fail-to-gain-even-10-concurrent-players/)) **[S]**.

### 1.3 Other notable breakouts and signals

- **"Instant" three.js games that spread on X:** Fly, Viper One One, Abeto's *Messenger*, Slow Roads, PolyTrack ([SVGN editorial, 2026-11-26](https://svgn.io/p/news-20261126-meta-quest-3s-threejs-instant-games-fal-idol-max-spatial-web)) **[V]**. Slow Roads reportedly went to a paid Steam edition **[S]**.
- **three.js downloads exploded.** 14.1M npm downloads in the week of 2–8 Aug 2026, against 2.19M a year earlier. Andre Baltazar puts much of the growth down to AI agents scaffolding three.js games ([blog, 2026-08-09](https://andrebaltazar.com/blog/5924/20260809-threejs-two-million-downloads-ai-browser-games)) **[V]**. The same post lists the usual failure modes of AI-written three.js code: per-frame allocations, undisposed GPU resources, frame-rate-dependent collision.
- **mrdoob builds with Claude in public.** *Starter Kit Racing* is a three.js port "with Claude", uses crashcat physics, ships a CLAUDE.md and a link-shareable track editor; 357 stars ([repo, 2026-03](https://github.com/mrdoob/Starter-Kit-Racing)) **[V]**. The three.js r187 changelog credits Claude in **57 of 389** entries, up from 0 in r182 ([State of three.js, 2026-11-27](https://threejsresources.com/state-of-threejs)) **[V]**. The repo now ships `AGENTS.md` and `llms.txt` ([three.js repo](https://github.com/mrdoob/three.js)) **[V]**.
- **GitHub trending:** *swingverse*, a painterly three.js web-swinging game, gained +278 stars from 12 to 16 Dec 2026 ([Trendshift](https://trendshift.io/repositories/413728)) **[V]**. *ThreeRT*, Meshy's open-source path tracer with a three.js-style API, gained +537 stars in 8 days ([Meshy blog, 2026-11-20](https://www.meshy.ai/blog/threert-real-time-path-tracing-threejs)) **[V]**. *Box3D* by Box2D author Erin Catto was the #1 C repository of the week in week 27 of 2026 ([Trendshift](https://trendshift.io/repositories/70037)) **[S]**.
- **Jams.**
  - GMTK 2026: 10,508 entries and 223,337 ratings, no notable vehicle game. *Some Reassembly Required* placed high, so disassembly works as a mechanic ([itch.io](https://itch.io/jam/gmtk-jam-2026/results)) **[C]**.
  - js13k 2026: 317 entries ([Gamedev.js, 2026-11-13](https://gamedevjs.com/competitions/js13kgames-2026-winners-closer-look/)) **[V]**.
  - Ludum Dare 59: 1,637 games ([ldj.am](https://ldj.am/59)) **[V]**.
- **Steam Next Fest, October 2026:** the vehicle games in the top 48 were co-op physics comedy (Frostrail, Carry On Together, Arctic Drive). There were no garage or motorcycle titles ([gamerelease, 2026-10-28](https://www.gamerelease.org/articles/steam-next-fest-october-2026-the-most-played-demos)) **[V]**.

---

## 2. Vehicle-specific

### 2.1 Motorcycle and dirt-bike games and sims

**AAA, licensed, Unreal Engine 5:**

| Title | Date | Signal | What players say |
|---|---|---|---|
| [MotoGP 26](https://en.wikipedia.org/wiki/MotoGP_26) (Milestone) **[V]** | 2026-04-29 | Metacritic 75 (PS5), 78 (PC) | "Plays it safe". Traxion: flat-track grip "on ice" |
| [RIDE 6](https://steamraw.com/app/2815070/ride-6) (Milestone) **[V]** | 2026-02-12 | **Peak 965 concurrent on Steam, 69% of 651 reviews**; 340+ bikes | Dirt bikes don't feel different enough from road bikes ([Traxion review](https://traxion.gg/ride-6-review-new-ideas-same-result/)). A big catalogue did not make up for shallow per-bike character |
| [MXGP 26](https://hardcoregamer.com/mxgp-26-trailer/) (Artefacts Studio / NACON; first MXGP not made by Milestone) **[V]** | about Oct 2026 | OpenCritic ~72 | Rewritten physics plus **"Dynamic Deformation"**: ruts build up lap by lap, and bikes and gear get dirty by soil type. No career mode |
| [MX vs ATV Legends](https://www.cyclenews.com/2026/10/article/mx-vs-atv-legends-videogame/) **[C]** | Triple Clash SX Finals DLC, 2026-10-06, $7.99 | No new title in 2026 | Kept going as DLC on the existing game |
| Monster Energy Supercross | — | No 2026 game; Supercross 25 is the latest ([Vital MX thread](https://www.vitalmx.com/forums/moto-related/monster-energy-supercross-26-video-game-0)) **[S]** | — |

**The physics core players respect:**

- **[MX Bikes](https://steamraw.com/app/655500/mx-bikes) (PiBoSo)** **[V]**:
  - **36.9k reviews, 94% positive**; all-time peak 5,304; about 2.5k playing on a December 2026 weekday.
  - Still Early Access after about 7 years.
  - beta21e (2026-06-10): terrain deformation and rider-leg fixes.
  - beta21f (2026-11-23): spring-preload and air-fork simulation, restored multiplayer prediction.
  - beta21g (2026-11-28).
  - Players stay for the physics and the **mod scene**. Top community tracks have about 16k downloads each ([LUMBERYARD](https://mxb-mods.com/lumberyard/) 16,741 downloads) **[C]**.
  - The common complaint is a slow, quiet developer. The official forum is spam-filled and still advertises beta19 ([forum](https://forum.mx-bikes.com/)) **[O]**, so the community has moved to Discord and mod hubs.
  - MX Bikes **sound mods** are recorded or blended sample packs. Players care about **rev-limiter character** (hard-cut, soft-cut, "Reflex") and OEM-specific recordings ([Fisherman's 450cc pack](https://mxb-mods.com/fishermans-450cc-4-strokes-sound-pack/), 5,432 downloads) **[V]**.
- **[BeamNG.drive v0.41](https://www.beamng.com/game/news/patch/beamng-drive-v0-41/)** (2026-12-15) still has **no official motorcycles** **[V]**. The community mod **[Hirochi Outlaw](https://www.beamng.com/resources/hirochi-outlaw.33927/)** (v1.19 on 2026-11-30) has **~998k downloads** and 4.78/5, with 12 configurations, 6 engines and exhaust options. Reviewers say it "really feels like ur on a bike" **[V]**. Demand for configurable engines and exhausts on bikes is real.

**Indie challengers:**

- **[Motocross The Game](https://store.steampowered.com/app/3188660/Motocross_The_Game/)** **[V]**:
  - $148k on Kickstarter; UE5; bike and rider simulated as two bodies.
  - Early Access from **2026-11-16**, then "Mixed" (67% of 947 reviews).
  - Specific complaints: floaty airtime, **engine braking that feels "2-stroke not 4-stroke"**, a "pit bike" feel at low speed, tracks too tight for a 450 ([thread, 2026-11-22](https://steamcommunity.com/app/3188660/discussions/0/562548265633117684/)) **[V]**.
  - The developer posted a "Devletter: Sound Engine" on Kickstarter, worth reading by hand ([Kickstarter post](https://www.kickstarter.com/projects/virtualmx/motocross-the-game/posts/4256724), 403 to our fetcher) **[S]**.
- **[Senders – Wide Open Dirtbike Sim](https://store.steampowered.com/app/4349190/Senders__Wide_Open_Dirtbike_Sim/)** (solo developer, date TBA) **[V]**:
  - About 20 km² open trail and enduro sandbox.
  - Soft tyres, rider-leg muscles.
  - **Branches that push back** against the bike and rider.
  - This is the closest game to Thumper Garage's genre: trail and enduro, not stadium.
- **[Dirt Town](https://store.steampowered.com/app/5275590/)** (2026-12-04): run heavy machinery to build your own dirt-bike track, up to 4-player co-op, **95% of 2,607 reviews in ~12 days** **[V]**. [Cranked](https://store.steampowered.com/app/3989790/Cranked/) (downhill MTB from the Mad Skills team, 2026-12-01, 92%) **[V]**. "Build or own your riding place" sells.

**Garage, wear and restoration (the genre closest to Thumper Garage's long-term direction):**

- **[My Winter Car](https://steamraw.com/app/4164420/my-winter-car)** is the vehicle-sim breakout of the period **[C]**:
  - EA from 2025-12-29; all-time peak 19,270 concurrent.
  - 94% of 21,857 reviews; still patched (v.261209-01 on 2026-12-09).
  - 2026 patches were mechanic-grade, for example **carburettor adjustment-screw fixes** (2026-10-08) and a brake-bias regulator (March).
- **[Car Mechanic Simulator 2027](https://steamcommunity.com/app/2692660)** (renamed from 2026, delayed to Q1 2027 because co-op took longer) **[V]**: 8,000+ parts and a **"modular engine system" for swapping individual components**. **No motorcycles.**
- **[Motorcycle Mechanic Simulator 2021](https://store.steampowered.com/app/1078760/Motorcycle_Mechanic_Simulator_2021/)** is still the main bike mechanic sim, rated "Mixed" (68% of 1,600 reviews) **[V]**. **[Motorcycle For Sale Simulator](https://store.steampowered.com/app/3721530/Motorcycle_For_Sale_Simulator/)** (2026-11-12, $7.99, 86% of 98): buy wrecks, strip and repair, test-ride, sell **[V]**. The classic-bike restoration niche is under-served.
- [Wrench](https://steamcommunity.com/app/936720), the most detailed bolt-level car-prep sim, has community threads in Nov–Dec 2026 asking whether it is abandoned **[C]**. Slow updates erode trust.

**Hardware went consumer:**

- **Trak Racer TRZ** lean rig: $1,999, stock from Jan 2027. Lean, steer or full-sim modes. The reviewer noted it can't wheelie or lean back, and Overtake.gg commenters balked at the price ([Hardcore Gamer, 2026-05-23](https://hardcoregamer.com/trak-racer-sim-racing-expo/) **[V]**; [Overtake.gg](https://www.overtake.gg/news/trak-racer-unveils-motorcycle-rig-for-home-use-launch-in-q4-2026.4505/) **[S]**).
- **MOZA × MotoGP handlebar** (Gamescom, Aug 2026) **[V]**:
  - **Direct Lean vs Countersteering modes**.
  - Supports MotoGP 26, GP Bikes and BeamNG ([MOZA](https://mozaracing.com/pages/moto-gp)).
  - Offering both control modes is now an industry pattern.

**Mobile and browser:**

- Mobile is still dominated by old arcade titles: Traffic Rider 500M+ installs, Mad Skills MX 3 50M+ ([roundup, 2026-11-07](https://eonevolve.com/blog/best-motorcycle-games-for-mobile)) **[V]**.
- Browser motorcycle work is small hobby projects with no traction:
  - [Ridgeline Moto](https://github.com/sarwesv/DirtBike) (0 stars) **[V]**
  - [3oFiz4/Motorcycle_Physics](https://github.com/3oFiz4/Motorcycle_Physics) (a compact lean, capsize and camber-thrust model with tests; 2 stars) **[V]**
  - [Motoracha](https://motoracha.itch.io/motoracha) (three.js wheelie and 1v1 drag game, Dec 2026) **[O]**
  - [Mesa Moto](https://responsivedesign.itch.io/mesa-moto) (2D trials with a **loop-out gauge**) **[O]**

  **Nobody holds the "serious browser bike sim" spot.**

### 2.2 Vehicle physics in the browser

Serious browser vehicle physics is a visible niche, but each post gets little engagement. Developers keep reinventing the same three things: procedural engine audio, a physics core that runs headless in Node, and live tuning panels. Thumper Garage already has all three (`src/sim/physics.js`, `tools/sim-test.mjs`, the AudioWorklet synth).

| Project | Date | Stack / what's notable |
|---|---|---|
| [ProjectMOTO](https://discourse.threejs.org/t/projectmoto-motocross-physics-prototype-with-three-js-and-rapier/97943) **[V]** | 2026-11-28 | three.js + Rapier motocross. Sticks control bike lean and rider shift, so scrubs and whips come from the physics. Headless Node physics. Procedural Web Audio called "annoying" by a commenter. 2 replies |
| [Terrain Rider](https://discourse.threejs.org/t/terrain-rider-infinite-real-world-physics-based-mountain-bike-game/92934) **[V]** | 2026-07-17 | R3F + Rapier MTB on **real-world trails**. Balance comes from a **PD controller on steering plus rider lean**, with no baked animation. 1,813 views |
| [LibreCorsa](https://github.com/KhazP/librecorsa) **[C]** | 2026-10-21 | 500 Hz physics with four 2 kHz substeps. Pacejka thermal tyres. **WebHID force feedback** (Moza/Simagic). P2P multiplayer. Per-car Web Audio banks. 467 stars. Now AGPL-3.0 (code before 2026-11-15 stays MIT). Its menus were criticized as overwhelming |
| [Sand-racer](https://discourse.threejs.org/t/sand-racer-real-time-sand-simulation-terramechanics-in-webgpu-three-js-r187-tsl/96255) **[V]** | 2026-11-01 | **three.js r187** WebGPU/TSL. Bekker-Wong sinkage, deformable sand, 240 Hz multibody. Tip: use TSL `Loop` instead of JS loops to cut compile time |
| [DrivePhysicsLab](https://discourse.threejs.org/t/drivephysicslab-open-source-vehicle-physics-sdk-for-three-js/98900) **[V]** | 2026-12-11 | MIT TypeScript vehicle SDK: friction-ellipse tyres, telemetry, headless core. Cars only. "Validation pending" |
| [Hard Road](https://discourse.threejs.org/t/infinite-procedural-post-apocalyptic-winter-driving-game/93196) **[O]** | 2026-07-27 | Procedural winter driving with a **cockpit camera and animated steering wheel**. 1,849 views. Players praised atmosphere over physics |
| [Dirtbound](https://discourse.threejs.org/t/dirtbound-a-low-poly-rally-racing-game-in-the-browser/95452) **[O]** | 2026-10-17 | Low-poly rally. **Most-viewed Showcase post of the quarter** (1,780) |
| [Strike Drive](https://hackernoon.com/how-i-built-a-multiplayer-3d-driving-world-in-threejs-with-no-bundler) **[V]** | 2026-11-23 | No bundler. Physics in CLI-testable plain-JS math files. Phone frame rate raised from 12–19 to about 60 fps; draw calls cut from 600+ to about 200 |

Physics engines in use:
- **Rapier** is the default for R3F, Threlte, TresJS and Bruno Simon's folio.
- **[JoltPhysics.js](https://github.com/jrouwe/JoltPhysics.js/tree/main/Examples)** is the only web engine with a **ready-made motorcycle controller** (`vehicle_motorcycle.html`) **[V]**.
- **[crashcat](https://github.com/isaac-mason/crashcat)** is a pure-JS engine with no WASM, 480 stars, used in mrdoob's racing kit **[V]**.

### 2.3 Engine "how it works" explainers, teardowns and cutaways

- **Animagraffs** (Jacob O'Neal) has moved fully to long-form YouTube: F-14 (2026-08-21, ~1.8M views), Nuclear Power (2026-06-09, 845k), steam ship (2026-03-25, 1.3M). His all-time engine video *How a Car Engine Works* (2021) has **19.8M views, about 5.7× his channel median**. Behind-the-scenes videos get only 70–172k. He has **no motorcycle piece** ([stats aggregator](https://prepublish.ai/youtube-channel/animagraffs)) **[V]**. The "how it works" framing beats "how I made it".
- **Bartosz Ciechanowski** has published nothing since "Moon" (2024-12-17). His [Internal Combustion Engine](https://ciechanow.ski/internal-combustion-engine/) (2021) and "Sound" (2022) are still the templates for explorable explanations **[V]**. AI-generated Ciechanowski-style explainers are now a Show HN genre ([HN, 2026-02-18](https://news.ycombinator.com/item?id=47058080), 43 points) **[V]**.
- **Viral teardown tooling:**
  - **[teardown](https://github.com/elvarofficial/teardown)** (5.2k stars, Nov 2026) **[V]**: a one-click isolate/explode simulator with telemetry and procedural audio mastered to −14 LUFS, plus a **Playwright tool that records 60 fps MP4 tours**.
  - **[open-3d-skills exploded-view](https://www.skills.sh/moh4696/open-3d-skills/exploded-view)** (769 stars) **[V]**: exploder, leader-line labels that avoid the model, x-ray shells, **section cutting plane**, picker.
  - **[explode-anything](https://github.com/shivaylamba/explode-anything)** **[V]**: a camera teardown with an assembly slider, Materials/Technical/X-ray modes and a **20-second scripted showcase**.
- **The best three.js forum mechanism pieces of 2026:**
  - **[Babbage Difference Engine advent calendar](https://discourse.threejs.org/t/interactive-3d-advent-calendar-of-babbages-difference-engine-no-2/98399)** (2026-12-06) **[O]**:
    - **782 parametric parts in build123d from the 1847–49 drawings**, 6-level LOD.
    - A **C++ checker that tests for part interference over the whole crank cycle**.
    - Daily drawer unlocks, then a crank the user turns.
    - This is the closest analogue to Thumper Garage anywhere: a historically exact machine rebuilt part by part from original documents.
  - **[Radeon RX 7800 XT teardown](https://discourse.threejs.org/t/an-interactive-radeon-rx-7800-xt-teardown-with-2-133-selectable-parts/98985)** (2026-12-12) **[V]**:
    - 2,133 selectable parts.
    - Go-to / isolate / **detach and restore**.
    - Assembled, layers and PCB modes, plus a **guided "start the show" detach tour**.
    - InstancedMesh, with bounds checks before raycasting. Built with Codex.
  - **[SG-41 cipher machine](https://discourse.threejs.org/t/a-fully-interactive-3d-reconstruction-of-the-sg-41-cipher-machine/91071)** (2026-04-17, CT-scan-based, every pawl animated; 483 views / 30 likes) **[V]**.
  - **[Robotic arm sim](https://discourse.threejs.org/t/interactive-3d-robotic-arm-simulation-three-js-blender/98993)** (2026-12-12) **[O]**. The feedback reads as a checklist for any mechanism viewer: **slow motion, live numeric readouts, limit envelopes, target vs actual**.
- **[Blood Donation explainer](https://discourse.threejs.org/t/blood-donation-what-happens-when-you-give-blood/92133)**: per its forum thread, **FWA Site of the Day on 2026-06-21**; 740 views **[O]**. A linear step-through explainer run by an xState state machine. The one complaint was **info panels covering the 3D view**. This is the only dated FWA data point we could get; thefwa.com renders its lists client-side.
- **Engine-builder games:**
  - [Automation](https://store.steampowered.com/app/293760/Automation__The_Car_Company_Tycoon_Game/) is still Early Access, 93% of 12.6k reviews **[V]**.
  - [CrankLab](https://cranklab.mroy.dev/) (2026) is a browser engine explainer with single-cylinder, 2- and 4-stroke modes, a **scrubbable timeline** and synthesized audio **[C]**.
  - **Combustion Lab** (HN, above) is the warning: the "4878 hp" build and an exhaust-temperature-vs-lambda criticism dominated its thread. Expert audiences test displayed numbers.

### 2.4 Engine audio: the state of the art, late 2026

| Approach | 2026 examples | Verdict |
|---|---|---|
| **Physics-derived synthesis** (gas dynamics, waveguides) | **Revving: Engine Simulator** ([Steam, 2026-10-23](https://store.steampowered.com/app/5358500), free-to-play, €2.99 "Every Engine" DLC, 19 engines, **no single**, "point at any part to see its name") **[C]**. AngeTheGreat's new Engine Simulator is still unreleased; his last Steam news (2026-05-05) calls the core "quite mature" ([hub](https://steamcommunity.com/app/2381500)) **[V]**. The Community Edition has 3.1k stars and is unmaintained ([repo](https://github.com/Engine-Simulator/engine-sim-community-edition)) **[V]**. [Xanetis edition](https://github.com/Xanetis/Engine-Simulator-Xanetis-edition), "made with Claude", adds exhaust sound from pipe length and diameter plus a headless WAV renderer **[V]** | Wins the "wow, it's computed" reaction. Revving's recording fallback on weak devices **[S]** is the cautionary note |
| **Browser AudioWorklet synths** (crank-phase pulses → waveguide or delay-line exhaust → filters) | [geoffmyers/engine-sound-lab](https://github.com/geoffmyers/engine-sound-lab) (**GPL-3.0**, 90 presets, created 2026-11-15) **[C]**; [rawcommit-dev/engine-sound-synth](https://github.com/rawcommit-dev/engine-sound-synth) (offline export of RPM loops) **[V]**; [redline-synth](https://github.com/onlyatuna/redline-synth) (cold-start cranking stages, overrun pops, garage/tunnel spaces) **[V]**; [AdityaBhate/motorcycle-sound-sim](https://github.com/AdityaBhate/motorcycle-sound-sim) (thumper with uneven idle, from spec-sheet inputs) **[V]**; [Antonio-R1/engine-sound-generator](https://github.com/Antonio-R1/engine-sound-generator) (Baldan 2015 waveguides, **attaches to a THREE.Object3D**, C++→WASM port, 56 stars) **[V]**; [DasEtwas/enginesound](https://github.com/DasEtwas/enginesound) (Rust, 389 stars, with a WASM worklet port) **[V]**; [10015.io thumper tool](https://10015.io/tools/motorcycle-engine-sound-simulator) **[V]** | Crowded and low-attention: most have 0–5 stars. The technique is mainstream, and **Thumper Garage's synth is architecturally in this family** (`src/audio/thumper.worklet.js`) |
| **Sample-based / granular** (AAA standard) | Crankcase REV (Wwise/FMOD, granular from recorded sweeps) ([Audiokinetic](https://www.audiokinetic.com/en/wwise/plugins/crankcase-rev-plugin/)) **[S]**; [VehicleNoiseSynthesizer](https://github.com/ATG-Simulator/VehicleNoiseSynthesizer) (MIT; **constant-power crossfade between neighbouring RPM clips with hysteresis**) **[V]**; Forza Horizon 6 uses new recordings, with the gains coming from **object-based acoustics** ([blog, 2026-06-29](https://mitchcactus.co/blog/forza-horizon-6/fh6-engine-audio/), secondary) **[V]** | Still what shipped AAA games use. Realism gains now come from acoustics (reflections, tunnels) |
| **Neural / physics-informed ML** | **Pulse-Train-Resonator** (Doerfler & Wyse, [arXiv 2603.09391](https://github.com/rdoerfler/ptr-model), EUSIPCO 2026): firing-aligned pulses through differentiable Karplus-Strong exhaust resonators; **CC BY-NC** **[C]**. KAIST's DDSP model conditioned on CAN-bus data won Best Student Paper at AES Automotive Audio, Detroit, 29–31 Jul 2026 ([audioXpress, 2026-08-20](https://audioxpress.com/article/a-report-from-the-2026-aes-automotive-audio-conference-in-detroit)) **[V]** | The direction of travel: **ML fits the parameters of a procedural synth from real recordings**, conditioned on rpm, throttle and load |

**Thumper-specific evidence.** [realenginesimulator.com](https://realenginesimulator.com/blog/engine-sounds) (2026-11-23) **[V]** reports:
- A single's idle spectral centroid is about **79 Hz**, so it "can nearly vanish on laptop speakers".
- At flywheel 0.25 kg·m² the idle speed irregularity is about 5.6%. Raising the flywheel to 0.55 "removes the lope that makes it a thumper".

Thumper Garage's worklet already models intra-cycle crank-speed fluctuation, per-cycle jitter and mechanical/valvetrain content (header comment, `src/audio/thumper.worklet.js`). The open questions are **calibration against real recordings** and **laptop and phone audibility**, not architecture.

### 2.5 Product configurators: how they are built in 2026

**Three architectures** ([Interact Gallery network teardown, checks run 2026-10-27, published 2026-11-05](https://www.interact.gallery/blog/car-configurators-real-time-vs-pixel-streaming) **[V]**; [threejsresources, 2026-11-20](https://threejsresources.com/blog/3d-car-configurator-how-they-are-built) **[V]**):
1. **Unreal pixel streaming on cloud GPUs** for premium car brands.
   - BMW's EVE: one GPU per user, up to 500 sessions.
   - Porsche: MHP Elastic Content Platform + Porsche Rendering Solution on AWS ([MHP release, 2025-12-11](https://www.mhp.com/fileadmin/www.mhp.com/NEWS/pics/MHP_en_press_release_Porsche_Configurator.pdf)) **[V]**.
   - Also Lamborghini and Lotus. Rivian R1 uses the ZeroLight OmniStream client.
   - A 10-minute session costs about $0.13 of GPU time.
2. **Pre-rendered images on demand**: the default and fallback everywhere. Porsche shows about 46 stills before offering live 3D. Tesla, Ferrari and Lucid are images only in 2026.
3. **Client-side WebGL**: McLaren (reported), plus nearly every indie or agency project.

**Motorcycle OEMs:**

| Brand | How it's built (evidence) |
|---|---|
| **Ducati** | MHP ECP, the same platform as Porsche. 400+ accessories in real time, 4K walkarounds in real locations (Piazza Maggiore, Mugello, Sardinian off-road), day/sunset lighting, "virtual photo" capture, **save/share to friends or a dealer** ([Ducati, 2024-01-29](https://mediahouse.ducati.com/the-new-ducati-configurator-is-online-choosing-and-customizing-the-bike-of-your-dreams-has-never-been-so-engaging-358350/)) **[V]** |
| **KTM** (PIERER group) | Next.js app with **photographed PowerPart images** (`configurator_2_0` thumbnails), `/api/v2`, no WebGL. On mobile: "please rotate your device" ([configurator.ktm.com](https://configurator.ktm.com/models/en-us/adventure/M-1390SUPERADVENTURER2026), source inspected 2026-12-16) **[V]** |
| **Harley-Davidson** | Contentful CMS, `product360ImagesCollection` per colour (**360° photo spins**), no WebGL ([H-D Bike Builder](https://www.harley-davidson.com/us/en/tools/build-custom-motorcycle.html)) **[V]** |
| **Triumph** | ~644 KB React bundle, no WebGL. CGI stills from Wonder Vision's toolkit built from Triumph CAD since 2012 ([configure](https://www.triumphmotorcycles.co.uk/configure); [Wonder Vision](https://www.wonder-vision.com/projects/triumph-motorcycles/)) **[V]** |
| **Yamaha** (agency) | Immexive WebGL viewer: colours, clickable specs, **authentic engine-sound playback**, app-less **WebAR** (~2024) ([case study](https://immexive.com/work/interactive-3d-motorcycle/)) **[V]** |
| **Royal Enfield** | "Make It Yours", Oct 2020: 3D virtual showroom tied to the delivery timeline ([RideApart](https://www.rideapart.com/news/449376/royal-enfield-make-it-yours-configurator/)) **[S]** |
| **Honda, BMW Motorrad, Kawasaki** | Not verified. Honda's "Realtime 3D Viewer" page returned 403 |

**Indie and aftermarket real-time configurators:**
- **[MotoConfig](https://motoconfig.com/)** (Next.js + three.js): paint, wheels, exhausts, **engine-sound previews**, share builds, no account **[V]**.
- [BikeModifier](https://www.bikemodifier.com/configurator): 7 bikes, cosmetic **[V]**.
- **[Backyard Design](https://racerxonline.com/2026/12/01/backyard-design-launches-3d-configurator-for-custom-dirt-bike-graphics)** (2026-12-01): pick model and **year** across 1,600+ model years, then see graphics, name and number on that exact bike in 3D, with a 2D fine-tune view **[V]**. This is the closest commercial analogue to a classic-enduro configurator.
- **[Emersya × Dainese](https://www.emersya.com/Dainese/)**: click a part, the camera turns to face it, its options open. A unique URL per design, plus **screenshots from 4 preset angles** sent to the back office **[C]**.
- [Combeenation × Vespa](https://www.combeenation.com/en/case-studies/motorcycle-configurator/): day/night, **user-uploaded background photos**. The vendor claims 6× orders (self-reported) **[V]**.
- [PureDrive RT](https://discourse.threejs.org/t/performance-focused-real-time-3d-car-configurator-in-three-js/87892) (three.js + Vite + vanilla JS): **white clay mode**, a **longitudinal slice section**, dimension overlays **[V]**.
- [3D bike configurator stage](https://discourse.threejs.org/t/my-3d-product-configurator-demo/95925) (WebGPURenderer + TSL, mobile bottom sheet, randomize button, 2026-10-26). The only feedback asked for **tyre normal maps** **[V]**.
- [Dormer configurator](https://blenderartists.org/t/dormer-configurator-for-the-web-luxcore-geometry-nodes-and-4-cloud-gpus/1659766) (2026-12-07) **[O]**: photoreal **layered pre-rendered 60-frame spins**, light and dark passes blended in the browser to cover every RAL colour. About **$2.60 for 360 frames** on rented GPUs. The same parametric model also emits workshop PDFs.

**Data, not vendor claims.** threejsresources' [2026-11-21 review](https://threejsresources.com/blog/3d-product-configurators-2026) **[V]** found:
- The only solid AR figure: AR use is linked to 19.8% higher purchase likelihood (806k sessions, *Journal of Marketing* 2022). Shopify's "94%" / "250%" are self-reported.
- Its recommendations: real HTML controls, no colour-only swatches, poster-first progressive 3D, and **shareable, indexable configuration URLs**.

**Award sites (Awwwards) reward cinematic single-product stories more than configurators:**
- [Spyker Cars](https://www.awwwards.com/sites/spyker-cars), SOTD 2026-10-30: "**a day of owning one**", Next.js + GSAP + Lenis + three **[V]**.
- [Night Drive Racing Game](https://www.awwwards.com/sites/night-drive-racing-game), SOTD 2026-11-21: three.js + WebGPU, a **playable** racer, Dev Award 7.69 **[V]**.
- [Lusion's Oryzo](https://www.awwwards.com/sites/oryzo-ai), SOTD 2026-04-13, 7.86: a cork coaster given a luxury launch with scroll-driven Z-depth **[V]**.
- [No Mercy Michel](https://www.awwwards.com/sites/no-mercy-michel), SOTD 2026-12-16, three.js games **[V]**.
- No 2026 SOTD we found was a vehicle configurator ([compiled list to 2026-07-14](https://github.com/coroboros/research/blob/main/articles/award-winning-websites-2025-2030/winners/awwwards-2026-winners.md)) **[C]**.
- Codrops' 2026 three.js output is portfolios, TSL and WebGPU, with **no configurator or exploded-view tutorial**. The closest is [scroll-driven Blender camera path → three.js](https://tympanus.net/codrops/2026/07/07/building-a-scroll-driven-3d-gallery-using-a-blender-camera-path-with-three-js-and-gsap/) (2026-07-07) **[V]**. The only 2026 exploded-view tutorial we found is [AETumi](https://aetumi.app/news/exploded-view-product-animation/) (2026-09-08) **[V]**.

**Platform shifts that matter for a configurator:**
- **Safari 27 (2026-09-17)** shipped the HTML **`<model>` element** on iOS, iPadOS and macOS, with USDZ and GLB sources and an AR Quick Look badge ([WebKit](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/)) **[V]**. MDN lists no Chrome or Firefox support.
- **Google Three-Live** (2026-11-03, Apache-2.0) compiles three.js scripts to GLB and USDZ for AR handoff, ~45 KB gzipped ([Google OSS blog](https://opensource.googleblog.com/2026/11/introducing-three-live-ai-generated-3d-ar-webxr.html)) **[V]**.
- **Miris** streamed a 1.2 GB car with 72 variants to phones and Vision Pro with no per-viewer GPU ([80.lv, 2026-06-26](https://80.lv/articles/miris-built-a-car-configurator-without-pixel-streaming-here-s-what-they-found/)) **[V]**.

---

## 3. 3D creation trends

### 3.1 AI 3D generation, late 2026

- **Hosted vendors compete on production readiness:**
  - **Meshy 7** (GA 2026-08-10): image-to-3D "geometry alignment", downloads need Pro ([Meshy](https://www.meshy.ai/blog/meshy-7-image-to-3d-geometry-alignment)) **[V]**.
  - **Tripo P2.0** (2026-09-21): claims the first **native quad topology**, ≤25k quads ([VoxelMatters, 2026-09-23](https://www.voxelmatters.com/tripo-ai-launches-p2-0-model-to-generate-native-quad-meshes-for-production-pipelines/)) **[C]**. The ~$446M raise is unverified.
  - **Rodin Gen-2.5** (2026-05-26), Agentic Mode (2026-09-24) ([timeline](https://app.cinevva.com/guides/ai-3d-model-generation-timeline-2026)) **[C]**.
- **Open models:**
  - **TRELLIS.2** (Microsoft, 2025-12-16, MIT, 4B, PBR GLB) is still the open baseline **[V]**.
  - **Hi3D V1.0** (formerly Sparc3D) was open-sourced 2026-10-23, geometry only ([PR Newswire](https://www.prnewswire.com/news-releases/hi3d-v1-0-goes-open-source-the-first-production-validated-open-source-ai-3d-model-302917973.html)) **[V]**.
  - Hunyuan3D **2.1 is the last open-weight release**. 2.5, 3.0, 3.1 and 3.6 are hosted only. The Tencent licence excludes some territories; check the EU terms ([Supavoxel](https://supavoxel.com/models/hunyuan3d)) **[C]**.
- **Part-aware generation is the 2026 research wave:**
  - **Roblox CubePart** (2026-05-28, SIGGRAPH 2026, open weights): you give a text prompt plus **a list of part names**, and it returns **one labeled mesh per part** ([Roblox](https://about.roblox.com/newsroom/2026/05/cubepart-roblox-open-vocabulary-part-controllable-3d-generator)) **[V]**.
  - **Hunyuan3D-Part** (P3-SAM segmentation + X-Part completion) ([HF](https://huggingface.co/tencent/Hunyuan3D-Part)) **[V]**.
  - CVPR 2026 papers: UniPart, EI-Part ("explode-complete / implode-refine"), PartKey ([arXiv](https://arxiv.org/html/2609.36918v1)) **[V]**.
- **Practitioners are split.** "An autopsy of AI-generated 3D slop" (143 points, ~March 2026: lumpy isosurfaces, lost sharp edges, no edge loops; [HN](https://news.ycombinator.com/item?id=47157841)) **[V]**. "Image-blaster", a Claude-orchestrated pipeline that sends the scene to Marble splats and the objects to Hunyuan3D (197 points, ~May 2026; [HN](https://news.ycombinator.com/item?id=48150069)) **[V]**. Artists reacted against OpenAI's "GPT-6 Astra" ad automating Blender (2026-09-06; single secondary source, [article](https://completeaitraining.com/news/openais-gpt-6-astra-advert-sparks-backlash-for-its-vision/)) **[V]**.
- **Verdict for this project:** the same as [`REPORT.md`](/home/pegi4/Documents/motors3d/research/_methodology/REPORT.md). AI meshes cannot supply dimension-exact OEM parts. CubePart-style schema-driven parts are at most a blockout tool for accessories or props.

### 3.2 Gaussian splats in the browser

- **Spark 2.0** (World Labs, 2026-04-14, MIT, ~4.1k stars, ~626k weekly npm downloads):
  - Streamed LoD tree, the `.RAD` format, a GPU page table, 100M+ splat demos.
  - **Works with three.js WebGLRenderer** ([World Labs](https://worldlabs.ai/blog/spark-2.0)) **[V]**.
- **three.js native splats** (r186, 2026-09-24):
  - TSL renderer, glTF/SPZ/PLY loaders.
  - **WebGPURenderer only** (including its WebGL2 backend), no LoD yet ([forum, 2026-08-15](https://discourse.threejs.org/t/native-gaussian-splatting-in-three-js-for-webgpu-renderer/93509)) **[V]**.
- **Compatibility test** ([dev.to, 2026-10-19](https://dev.to/alicia_lu/gaussian-splats-in-threejs-native-renderer-and-spark-tested-3fej)) **[V]**: Spark 2.3.1 worked on WebGLRenderer but threw on WebGPURenderer. Native worked on both WebGPU backends. [Gaussian-Splat-Lite](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite) (Apache-2.0, 892 stars, needs three ≥0.187) streams RAD and SOG on WebGPU with a WebGL2 fallback **[C]**.
- **PlayCanvas / SuperSplat** (2026-06-03): compute-shader WebGPU splats at **75.8 vs 13.3 fps at 35M splats**, and every upload is automatically converted to Streamed SOG ([blog](https://blog.playcanvas.com/new-in-supersplat-webgpu-and-streaming-bring-huge-performance-wins/)) **[V]**.
- **Standardisation and tools:**
  - **KHR_gaussian_splatting is ratified**, around Sep 2026 ([Khronos](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_gaussian_splatting/README.md)) **[V]**.
  - **Blender 5.3** (2026-11-14) launched on Product Hunt as "3D Gaussian splats, now native to Blender" ([PH](https://www.producthunt.com/products/blender)) **[O]**. The release notes returned 403.
  - **4D splats:** Animated SOG (`.asog`), MIT, with a three.js player ([Radiance Fields, 2026-11-20](https://radiancefields.com/arrival-space-publishes-animated-sog-for-4d-gaussian-splats)) **[V]**.
  - **Capture:** Niantic Scaniverse cloud capture on phones; commercial rights need Pro ([Radiance Fields](https://radiancefields.com/platforms/scaniverse)) **[C]**.
- **Ownership:** **AMD completed its ~$8.2B acquisition of World Labs on 2026-11-16** ([AMD](https://newsroom.amd.com/news/amd-completes-acquisition-world-labs/)) **[V]**. Spark is MIT, but its roadmap is now under AMD, so pin the version.
- **Pattern:** a splat environment behind mesh objects. Splats do not suit configurable parts, and no 2026 automotive splat configurator was found ([PlayCanvas configurators](https://playcanvas.com/industries/configurators)) **[V]**.

### 3.3 Generative world models

- **Google Genie:**
  - **Project Genie** (Genie 3) opened to AI Ultra subscribers on 2026-01-29 ([HN](https://news.ycombinator.com/item?id=46812933)) **[S]**.
  - **Genie 4** (2026-11-18) adds mid-session prompts, **native audio** and a remix gallery ([Google](https://blog.google/innovation-and-ai/models-and-research/google-deepmind/genie-4-now-available-project-genie/)) **[V]**.
- **World Labs:**
  - World API (2026-01-21) and Marble 1.1 (2026-04-02) ([aihola](https://aihola.com/article/world-labs-marble-1-1)) **[V]**.
  - **Atlas** 14B world model (2026-09-01; web app and API from 2026-11-12) ([World Labs](https://worldlabs.ai/blog/atlas-paper)) **[C]**.
- **Open and exportable:** Tencent **HY-World 2.0** (2026-04-16, ~3.0k stars, meshes + 3DGS) ([GitHub](https://github.com/Tencent-Hunyuan/HY-World-2.0)) **[V]**. NVIDIA **Lyra 2.0** (2026-04-14, exports 3DGS) ([alphaXiv](https://www.alphaxiv.org/abs/2604.13036)) **[V]**.
- **Playable video:**
  - Odyssey-3 free browser preview ([The Decoder, 2026-10-11](https://the-decoder.com/odyssey-3-is-a-new-generative-world-model-that-you-can-try-for-free/)) **[C]**.
  - **Decart Oasis 3** driving world model at $0.02/s. TechCrunch documented **drift, no persistence, cars passing through cars** ([TechCrunch, 2026-06-10](https://techcrunch.com/2026/06/10/decarts-new-world-model-can-simulate-hours-of-photorealistic-driving-with-some-caveats/)) **[V]**.
- **Two camps:** pixel-streamed "playable video" (Genie, Odyssey, Decart) versus models that **export persistent splat or mesh worlds** (Marble, HY-World, Lyra). Only the second camp plugs into three.js. For Thumper Garage this is inspiration for backdrops at most, not a ride-mode engine.

### 3.4 Blender + AI agents / MCP

- **Anthropic joined the Blender Development Fund** as Corporate Patron and released an official MCP-based **Blender connector** for Blender 5.1 on **2026-04-28**. The Foundation says it is not adding generative AI to Blender itself ([Digital Production, 2026-04-30](https://digitalproduction.com/2026/04/30/anthropic-funds-blender-ships-claude-connector/)) **[V]**.
- **[ahujasid/blender-mcp](https://github.com/ahujasid/blender-mcp)** has ~39.5k stars **[V]**:
  - generate_3d backends: Hyper3D, Tripo, Hunyuan3D, Meshy.
  - Sketchfab and Poly Haven import.
  - A **"look" viewport-screenshot tool**.
  - **License changed to GPL-3.0+ from v2.4.0.**
- **Governance fights:** the Blender devtalk "AI Contributions Policy" thread, May 2026 ([devtalk](https://devtalk.blender.org/t/ai-contributions-policy-proposal/44202?page=4)) **[S]**. The Blender Survey 2026 results are out with 6,400+ respondents ([BlenderNation, 2026-12-15](https://www.blendernation.com/2026/12/15/blender-survey-2026-the-results-are-in/)) **[O]**, but the AI-usage figures could not be fetched (403). Read them by hand.
- **Other 3D tools now expose MCP:** **Spline V2** (2026-08-28) lets agents read and write the live scene ([PH](https://www.producthunt.com/products/spline)) **[O]**. Needle Engine has an MCP server and Inspector; Needle for Blender 1.0 shipped 2026-04-17 ([Needle docs](https://engine.needle.tools/docs/)) **[C]**.

### 3.5 Code-generated CAD

- **[build123d](https://github.com/bernhard-42/ocp_viewer/blob/main/CHANGELOG.md) 0.14.0** (PyPI 2026-12-04). **OCP Viewer v1.4.0** (2026-12-01) adds a stdio **MCP server**, so agents can read the user's selection, render and **measure** **[S]**.
- **[CADAM](https://github.com/Adam-CAD/CADAM)** (5.5k stars, GPL-3.0): Claude writes OpenSCAD, which runs as WASM in the browser, with slider parameters **[V]**.
- **[Zoo Design Studio](https://zoo.dev/design-studio)** v1.6.1 (2026-12-14), KCL 3.0, Zookeeper agent; exports STEP and glTF **[S]**.
- **Product Hunt:** **zCAD AI** was #1 on 2026-10-24 (text to editable CAD with STEP, score 324) ([PH](https://www.producthunt.com/leaderboard/daily/2026/10/24)) **[C]**.
- **Reality check:** [Text2CAD-Bench](https://arxiv.org/abs/2605.18430) (2026-05-18) found LLMs handle basic prismatic geometry but **degrade substantially on complex topology and freeform surfaces** **[V]**. That means brackets, spacers and covers are fine. Crankcases, tanks and side covers are not.
- **Best proof in the wild:** the Babbage advent calendar (§2.3) built 782 build123d parts from 1840s drawings. That is the method [`REPORT.md`](/home/pegi4/Documents/motors3d/research/_methodology/REPORT.md) already recommends.

### 3.6 WebGPU / TSL

- **three.js 2026 releases:**
  - r183 (2026-02-18): `PostProcessing` renamed `RenderPipeline`; `Clock` deprecated in favour of `Timer`; KHR_meshopt_compression.
  - r184 (2026-04-16): **TSL runs on WebGL** through a compatibility layer; `compileAsync` no longer blocks.
  - r185 (2026-06-25): **WebXR and clustered lighting on WebGPURenderer**.
  - r186 (2026-09-24): SunLight with cascaded shadows, native splats, OIT and VXGI nodes, retroreflectivity, PCFSoftShadowMap removed, `dispose()` made async.
  - r187 (2026-10-30): PMREM moved to cube render targets, EON rough-diffuse BRDF, **LightMapper** addon, parallel `compileAsync`, r177 deprecations removed.
  - Sources: [releases](https://github.com/mrdoob/three.js/releases), [utsubo summary](https://www.utsubo.com/blog/threejs-2026-what-changed) **[V]**/**[C]**.
- **Wrappers flipped to WebGPU-first:** R3F v10 beta.1 (2026-12-05) defaults to WebGPU and moves WebGL to `/legacy` ([releases](https://github.com/pmndrs/react-three-fiber/releases)) **[V]**. drei v11 alpha has TSL ports **[C]**.
- **Other engines:**
  - Unity 6.6 (2026-09-01) calls WebGPU "production-ready", but opt-in, with a **device filter** ([Unity](https://discussions.unity.com/t/unity-6-6-is-now-available/1735357)) **[V]**.
  - Godot 4.7 web export is still WebGL2 only **[V]**.
  - Babylon.js 9.0 (2026-03-26): clustered lighting, Havok, splat overhaul ([forum](https://forum.babylonjs.com/t/welcome-to-babylon-js-9-0/62940)) **[V]**.
- **Reality:** WebGPU has 86.83% full global support, but only **0.004% of Chrome page loads submit WebGPU work** (threejsresources, above). **Firefox on Linux is Nightly-only**, and Chrome on Linux depends on the GPU ([gpuweb wiki](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)) **[V]**. The project's developer works on Linux.
- **Showcases are moving to TSL anyway:**
  - Bruno Simon's folio (MIT, uses three ^0.187 + Rapier) and the first three.js conference in Paris in September 2026 ([Codrops, 2026-07-16](https://tympanus.net/codrops/2026/07/16/meet-the-speakers-of-the-first-three-js-conference/)) **[C]**.
  - Codrops' [Garden Anomaly](https://tympanus.net/codrops/2026/08/06/garden-anomaly-a-tiny-webgpu-and-tsl-experiment/) (2026-08-06: WebGPU + TSL + physics + procedural audio) **[V]**.
  - A LLM skill for the fast-changing TSL API: [dgreenheck/webgpu-claude-skill](https://github.com/dgreenheck/webgpu-claude-skill), 1.3k stars **[V]**.

---

## 4. Tech stacks in use and what gets engagement

### 4.1 Stacks seen in this period's successful or notable projects

| Layer | What people use (late 2026) | Evidence |
|---|---|---|
| Renderer | **three.js** by a wide margin. 121.3k stars. `@react-three/fiber` 9.7M/week, drei 6.4M, `@babylonjs/core` 473k, Threlte 194k, TresJS 68k | [State of three.js, 2026-11-27](https://threejsresources.com/state-of-threejs) **[V]** |
| Framework | Plain three.js is common in the forum showcases (RACECRAFT, Babbage, Radeon, Grid Hour, Taco Rush, Strike Drive, PureDrive). R3F leads in npm installs | three.js forum posts above |
| Physics | **Rapier** by default (R3F/Threlte/TresJS bindings, Bruno Simon, ProjectMOTO, Catcopter). rapier.js was archived 2026-07-12 and merged into the main repo; 0.35/0.36 fixed vehicle wheel spin and braking friction and improved determinism ([changelog](https://github.com/dimforge/rapier/blob/master/CHANGELOG.md)) **[V]**. Use the `-simd` npm packages, 2–5× faster ([Dimforge, 2026-01-09](https://dimforge.com/blog/2026/01/09/the-year-2025-in-dimforge/)) **[V]**. **Jolt** for motorcycles. **crashcat** for pure JS | §2.2 |
| Engine audio | Hand-written **AudioWorklet** DSP, sometimes Rust/WASM. Tone.js, Faust ([faustwasm](https://github.com/grame-cncm/faustwasm)) and Elementary saw no 2026 shift **[V]** | §2.4 |
| Multiplayer | **Colyseus 0.18** (prediction and lag compensation; [ColyStrike demo](https://colystrike.vercel.app/)) **[V]**. Cloudflare Durable Objects / PartyServer (Strike Drive, Vibe Jam winner) | |
| Assets | glTF-Transform with meshopt + KTX2. KHR_meshopt_compression in GLTFLoader since r183. KHR_materials_variants for colourways | [Khronos / three.js](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_gaussian_splatting/README.md) **[V]** |
| AI dev tooling | Claude Code / Codex / Cursor, with **skills**: [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) 5.3k stars, targets three 0.186 **[V]**; [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) 3.8k stars, with a **screenshot / pixel-check / Playwright QA loop** **[V]**; three.js's own `AGENTS.md` + `llms-full.txt`. A dev.to workflow post: let the agent drive a browser, and set "exact-replacement edits only" in CLAUDE.md ([2026-12-15](https://dev.to/ohugonnot/threejs-with-claude-code-the-maths-barrier-is-gone-2cj4)) **[V]** | |

### 4.2 Engine sound: granular vs procedural, the practical answer

- **AAA ships samples.** Granular (REV) or crossfaded RPM bins, with realism gains from acoustics (FH6).
- **The web showcase genre is procedural.**
  - Revving, Saltline (all audio in code), teardown (−14 LUFS procedural), Cat Petting (purr), FPV drone (oscillator prop sound added after community requests, [forum](https://discourse.threejs.org/t/fpv-drone-simulator/89651) **[O]**).
  - The forum and HN audience rewards "computed, not recorded" as long as it sounds right. ProjectMOTO shows that a bad synth is actively penalized.
- **The 2026 frontier is hybrid.** A procedural or physically informed core, **calibrated against recordings** (AngeTheGreat's "Improving my engine sound simulator with real data", [YouTube, 2025-11-07](https://www.youtube.com/watch?v=sUdnJTC2w9I) **[V]**; PTR; the AES Best Student Paper). Plus a **cheap fallback**: pre-rendered RPM loops with constant-power crossfade, as in rawcommit-dev's offline loop export and VehicleNoiseSynthesizer. Revving had to add exactly this.

### 4.3 Visual and UX patterns that get engagement (with evidence)

1. **Something you drive or fly.** In 2026 the three.js forum Showcase's top threads by views are dominated by drivable or flyable sims (FPV drone 2,196; bird flight 1,906; winter driving 1,849; Terrain Rider 1,814; Tank 1,443) and reusable building blocks (Character Controller 4,582) ([yearly top](https://discourse.threejs.org/c/showcase/7/l/top?period=yearly)) **[O]**. Static viewers rank lower.
2. **Real-world data.** Real trails (Terrain Rider), real streets (Roadarium: 119 OSM cities, 1,576 views, [forum](https://discourse.threejs.org/t/roadarium-drive-the-real-streets-of-119-cities-in-your-browser/95169) **[O]**), real airport (tinysfo), CT-scanned or original drawings (SG-41, Babbage).
3. **A budget or constraint stated in the title.** "Loads in 1.8 MB on mobile" (Grid Hour), "one 749 KB file" (Pixel Peaks), "zero asset files" (Tides of Fortune, Taco Rush), "runs on phones" ([monthly top](https://discourse.threejs.org/c/showcase/7/l/top?period=monthly)) **[O]**.
4. **Guided or ritual interaction.** Daily unlocks (Babbage, Putt.day), a "start the show" detach tour (Radeon), scripted 20-second showcases (explode-anything), state-machine explainers (Blood Donation, FWA SOTD).
5. **Teaching controls on mechanisms.** Slow motion, crank or timeline scrubbing, live numeric readouts, limit envelopes (robot-arm feedback; Combustion Lab's "crank-angle stepper" request; CrankLab's scrub).
6. **Ghosts and share links.** Ghost trajectories (Putt.day), ghost laps and link-to-race (Grid Hour), link-encoded tracks (mrdoob's racing kit), save-and-share builds (Ducati, MotoConfig, Emersya's unique URL per design).
7. **Materials and light are the first critique.** "Way too dark, add an environment map" on an R34 scroll piece; "toy-like" cars in Grid Hour; "add a tyre normal map" on the bike configurator stage ([forum top](https://discourse.threejs.org/top?period=yearly)) **[V]**. Award juries reward studio-lit hero objects (Oryzo; Cartier; GQ & AP).
8. **Atmosphere and a first-person view** beat physics depth for broad goodwill (Hard Road's cockpit camera; Night Drive's rain).
9. **Video capture is part of the product.** teardown ships a 60 fps MP4 tour recorder. Short GIF or MP4 clips are what travels on X, daily.dev and LinkedIn.

---

## 5. Takeaways for Thumper Garage, ranked by impact vs effort

**Where the app stands** (checked in the repo on 2026-12-16):

| Area | Already in place |
|---|---|
| URL state | URL parameters with `history.replaceState` (`src/main.js:637-646`) |
| Viewer | x-ray / ghost / isolate / group-isolate, callout labels, part search (`src/ui/overlays.js:84`) |
| Engine view | Slow-motion steps and a crank-degree readout (`src/ui/engine.js:140,228`) |
| Ride input | Gamepad input (`src/sim/input.js`) |
| Engine sim | FMEP friction plus pumping-loss engine braking (`src/sim/engine-sim.js:8-9,80`) |
| Audio | AudioWorklet thumper synth with per-cycle jitter, garage impulse response and limiter |
| Specs | `estimated` lists marking non-manual values (`src/data/specs.js:12,126`) |
| Tooling | A screenshot harness |

Several items that trend elsewhere are therefore *upgrades* here, not new builds.

Impact = expected effect on engagement, spread and credibility, based on §1–4. Effort: S ≈ hours to a day, M ≈ a few days, L ≈ a week or more.

| # | Idea | Why (evidence) | Impact | Effort |
|---|---|---|---|---|
| 1 | **Show the source on every number.** Spec sheet and inspector badge each value "Manual: Honda XR650R SM, p.x" vs "estimated" (the data is already in `specs.js`). Add a "How we know" page | Combustion Lab was attacked for unsourced numbers (§2.3). tinysfo, SG-41 and Babbage earned goodwill from devotion to real sources. "AI slop" fatigue (§0.3). This is the one hook generic teardown tools can't copy | **Very high** | S |
| 2 | **Share-a-view button and richer link state:** selected part, camera pose, explode amount, x-ray/isolate set, engine rpm. "Copy link" in the UI | Ducati, Emersya, MotoConfig, mrdoob's track links, Grid Hour (§2.5, §4.3). The URL machinery exists; this extends it | **High** | S |
| 3 | **Crank scrubber plus live readouts.** Drag the crank angle, step ±1° / ±10°. Show piston position/velocity, valve lift, cam phase and the IVO/IVC/EVO/EVC events from `specs.js` on a **valve-timing wheel**; optionally a P-V or pressure trace. Slow motion already exists | The most-requested feature on Combustion Lab, robot-arm feedback, CrankLab scrub, Ciechanowski template (§2.3) | **High** | S–M |
| 4 | **Clip / record tool:** extend `tools/shot.mjs` (puppeteer) to render a 10–20 s MP4 or GIF: explode → isolate head → crank turns in slow-mo with sound. Plus an in-app **photo mode** (transparent PNG at 2–4× resolution) | teardown's 60 fps tour recorder; Ducati "virtual photo"; X/daily.dev spread through clips (§2.3, §4.3) | **High** (distribution) | S–M |
| 5 | **Guided teardown tours** per bike: a state machine that walks remove-seat → tank → side covers → head → cam → piston, with **non-occluding** step panels, detach/restore and a speed control. One tour can be "How a big single works" | Radeon "start the show", Babbage daily drawers, Blood Donation (FWA SOTD) and its panel-occlusion criticism, Some Reassembly Required (§2.3, §1.3) | **High** | M |
| 6 | **Section cut of the top end:** a clipping plane through the cylinder and head, plus capped caps or OIT, to show piston, valves, ports and the RFVC radial valves. Builds on existing x-ray | open-3d-skills section plane, PureDrive slice, STEP viewer depth peeling, r186 `OITPassNode` (§2.3, §2.5, §3.6) | **High** | M |
| 7 | **Kick-start mini-game** (the "one verb"): find compression, pull the decompressor (the XR650R specs already list a manual decompressor), swing through. Success depends on technique, with physics-driven crank torque and synthesized catch or backfire. Share your result | Firewood / Cat Petting one-verb virality; Lacoste Ace Breaker's one-verb mechanic; enthusiast lore is the in-joke (§1.1, §2.5) | **High** | M |
| 8 | **Thumper sound calibration pass:** (a) A/B against `audio-samples/` with `tools/audio-analyze.mjs`, per bike. (b) Make the idle audible on laptop and phone speakers (upper-harmonic mechanical content; the 79 Hz centroid problem). (c) Distinct limiter character per bike (ignition-cut stutter). (d) **Pre-render RPM-bin loops** offline from the same worklet as a low-CPU fallback, with constant-power crossfade and hysteresis | realenginesimulator thumper data, MX Bikes limiter-variant mods, Revving's recording fallback, VehicleNoiseSynthesizer, rawcommit loop export, PTR/AES calibration trend (§2.4) | **High** (sound is the differentiator; ProjectMOTO shows the failure) | M |
| 9 | **Load budget and poster-first:** show a still or 360° image-spin poster in under 1 s, then the 3D. State "N parts, X MB, runs on phones" and measure it. Test Safari/iOS memory early; instance or merge repeated fasteners | Porsche's 46 stills, H-D spins, threejsresources' progressive 3D advice; tinysfo and inflight-sim iOS crashes; Taco Rush iPhone memory numbers; Grid Hour's 1.8 MB title (§1.1, §2.5, §4.3) | **High** | M |
| 10 | **Ride feel details that riders check first:** strong big-single engine braking (already modelled; tune and show it), correct scale and gravity in the air, and a **loop-out / wheelie gauge** on the HUD. Offer **direct-lean vs countersteer** control modes on the gamepad | Motocross The Game's "2-stroke engine braking" and floaty-air complaints; Mesa Moto's loop-out gauge; MOZA's two modes (§2.1) | **Med-High** | S–M |
| 11 | **Ghost runs and a daily trail challenge** in ride mode (local ghost first, shareable ghost via URL, no server) | Putt.day, Grid Hour, levelsio's ghost flights (§1.1, §4.3) | **Med-High** | M |
| 12 | **Mud and dust build-up** on tyres, fenders and engine with ride time (material layer or decal), washed off in the garage | MXGP 26 "Dynamic Deformation", bikes dirtying by soil type (§2.1) | Medium | S–M |
| 13 | **Scroll-story landing:** "a day in the saddle", e.g. cold-start in a 1990s garage → desert trail → workshop teardown. Use a Blender-authored camera path replayed on scroll | Spyker SOTD ("a day of owning one"), Codrops' Blender camera path, Oryzo, Ciechanowski (§2.5) | Medium (awards/press) | M–L |
| 14 | **AR on iOS:** export the current bike (as configured) to GLB/USDZ and present it via Safari 27 `<model>` / AR Quick Look ("park it in your driveway"). Use three's exporters or Google Three-Live | Safari 27 `<model>`; the 19.8% AR purchase-likelihood study; Yamaha/Immexive WebAR; black-hole "in your room" (§1.1, §2.5) | Medium | M |
| 15 | **Configurator data layer:** period colourways and graphics kits as **KHR_materials_variants**, exact-year identity (like Backyard Design's model-year picker), click-part → camera faces it → options (Emersya), a **4-angle spec PDF** export | §2.5 | High (later) | L |
| 16 | **Splat backdrop:** capture a real garage or trail (Scaniverse/SuperSplat → SPZ/SOG) and render it with **Spark 2.x on the existing WebGLRenderer**, with mesh bikes in front and simple collision proxies for ride mode. Pin the version (AMD now owns World Labs) | Spark 2.0, Image-blaster pattern, KHR_gaussian_splatting, Blender 5.3 splats (§3.2) | Medium | M |
| 17 | **Agent and dev tooling hygiene:** copy three.js `AGENTS.md` rules (no per-frame allocations, scratch vectors, dispose on bike swap). Point agents at `threejs.org/docs/llms-full.txt`. Add **golden-image regression** per bike and mode to the screenshot harness. Build internal editors (explode-vector / label-anchor editor) as the Vibe Jam winner did | three.js AGENTS.md, Baltazar's AI-code failure list, quake-srp pixel-diff oracle, Tides of Fortune screenshot critique loops, capybara internal tools (§1.2, §4.1) | Medium (velocity and quality) | S |
| 18 | **Restoration / maintenance loop** (long-term): valve-clearance check with feeler gauge (specs list IN 0.15 / EX 0.20 mm), jetting change, chain adjust, each tied to manual procedures and changing the sim and sound | My Winter Car carb screws, CMS 2027 modular engine, Motorcycle For Sale Sim, underserved MMS2021 (§2.1) | High (long-term niche ownership) | L |
| 19 | **Crank-cycle interference checker** for the engine animation: sample the 720° cycle and test piston/valve/cam/head clearances on the real geometry | Babbage's C++ interference checker (§2.3). Catches "the valve goes through the piston" before an enthusiast does | Medium (credibility) | M |
| 20 | WebGPURenderer migration | Low usage (0.004% of Chrome page loads), Firefox Linux gap, ongoing breaking changes. Worth it only for TSL effects (exhaust heat shimmer, compute dust) or native splats. If adopted, use a device filter as Unity 6.6 does | Low–Med | L |
| 21 | Swap ride physics to Jolt or Rapier | The current 480 Hz hand-written model (`src/sim/physics.js`) already does more motorcycle-specific dynamics than ProjectMOTO or the hobby repos. Borrow from **Jolt's motorcycle controller** and [3oFiz4's lean/capsize maths](https://github.com/3oFiz4/Motorcycle_Physics) as references rather than replacing it | Low | L |
| 22 | AI-generated parts / world-model scenery | Fails the accuracy bar for main parts (§3.1, §3.3). At most CubePart-style blockouts for luggage racks or handguards, or a Marble splat backdrop | Low | M |
| 23 | Multiplayer garage / group rides | Co-op is the top mechanic-sim request (CMS 2027, MonMP mod, Dirt Town), but it is heavy. Colyseus or PartyServer when the time comes | Medium | L |

**Do first (best impact per effort): #1, #2, #3, #4 and #17.** All are small changes on top of existing systems. Together they make the launch post work: a sourced, linkable, scrubbable engine with a shareable clip.

**Distribution plan the evidence supports:**
- Post to the **three.js forum Showcase** with a title that states hard numbers ("OEM-accurate XR650R from the factory manual: N parts, runs on phones, X MB").
- Follow with a **Show HN** framed around the five classic thumpers and sourcing.
- Then the **MX Bikes / dirt-bike Discords and mod hubs** (the official forum is dead).
- Then owner forums: ThumperTalk, ADVrider, DR650 groups. These need a manual visit, because they block crawlers.
- **Skip Product Hunt.**
- Disclose AI assistance in one honest line. Don't lead with it.
- Expect experts to nitpick and treat that as free QA. Leave a "report an inaccuracy" link next to the source badges.

---

## 6. Corrections and unverified claims to watch

The fact-check corrected these. The corrected values are used above:
- tinysfo's author does **not** credit Claude; he defended his ~100 hours of work.
- r187 brought only XR fixes. WebXR on WebGPURenderer arrived in r185.
- The PC Gamer itch.io article is dated 2026-11-03.
- Revving's store page lists 29 languages, not 75, and "every sound is computed live" (no "cutaway" wording).
- engine-sound-lab is **GPL-3.0** and has 70 real-vehicle presets.
- PTR's experiments used 7.5 h of audio; 19 h is the size of the released dataset. Both are non-commercial licences.
- LibreCorsa is now AGPL-3.0.
- Needle for Blender 1.0 shipped 2026-04-17.
- Product Hunt 2026-10-24: myPip was #2, not #3.
- My Winter Car's all-time peak is 19,270, not "~24k".

Unverified **[S]**:
- Slotbound revenue.
- Vibe Sail's revenue and Google 3D Tiles bill.
- levelsio's ghost-flight and drone details.
- The Revving iOS changelog.
- Crankcase REV price and Wwise 2026.1 support.
- The Gracia/DNE 4DGS release.
- Tripo's funding.
- Hytopia's suspension.
- Slow Roads on Steam.
- Bruno Simon's January 2026 SOTM.
- Box3D trending.
- The Blender devtalk AI-policy thread.
- The Motocross The Game sound devletter.
- MX vs ATV Season 5 / World Tour details.

The gap-pass items **[O]** were opened once and not re-checked.

## 7. Search log (to re-run or extend)

- **Sweeps run:**
  - HN item and front pages, via HN pages and the Algolia API (some item pages hit HTTP 429)
  - three.js forum Showcase (yearly, monthly, quarterly top JSON)
  - GitHub repos, releases and changelogs
  - Trendshift
  - Product Hunt daily and monthly leaderboards
  - Awwwards site pages; the coroboros winners list
  - itch.io tags and jam results
  - Steam store, SteamRaw, Steam community
  - mxb-mods.com, BeamNG resources
  - Codrops, BlenderNation, BlenderArtists
  - Vendor blogs (Meshy, PlayCanvas, World Labs, AMD, Google, WebKit, Unity, Dimforge)
  - Trade press (TechCrunch, The Decoder, 80.lv, audioXpress, Hardcore Gamer, Cycle News, Racer X)
  - Page-source inspection of the KTM, Harley-Davidson and Triumph configurators
- **Blocked or failed:**
  - reddit.com (fetch and search both refused)
  - x.com (402)
  - YouTube (consent wall)
  - thefwa.com (client-rendered)
  - blender.org release notes and survey.blender.org (403)
  - devtalk.blender.org, Overtake.gg, Kickstarter, ducati.com, powersports.honda.com, Nexus Mods, SteamDB, cgchannel (403)
  - ThumperTalk and ADVrider (TollBit gateway)
- **Next manual checks:**
  1. r/Dirtbikes, r/simracing, r/threejs, r/blender, r/proceduralgeneration: Top of the year.
  2. Blender Survey 2026 AI section.
  3. The Motocross The Game sound devletter.
  4. YouTube 2026 view counts for AngeTheGreat, Driving 4 Answers and Animagraffs.
  5. FWA 2026 winners list via a browser.
  6. Honda's Africa Twin "Realtime 3D Viewer" stack.
