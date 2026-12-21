# SYNTH-DESIGN: a physics-based, real-time single-cylinder engine and exhaust sound simulator

Status: design, 2026-12-16 (task `synth-methods`). This is the design only. No file under `src/` was changed.

Goal: in an AudioWorklet at 44.1 or 48 kHz, simulate each of the five thumpers from its **real geometry** (bore,
stroke, rod, CR, valve sizes, cam timing, ignition map, pipe lengths and diameters). Changing the exhaust
(stock, insert out, absorptive titanium slip-on, reverse-flow can, SuperTrapp discs, spark-arrestor screen,
straight pipe) should then change the sound for the same reasons it changes on the real bike: reflection,
transmission loss, back-pressure and radiation. The worklet also supplies the visualisation data: PV loop,
pressure against crank angle, valve lifts and a travelling-wave view of the pipe.

Companion files:
- `research/sounds/AUDIT.md`, the audit of the current `ThumperSynth` by another agent. Its verdict: the
  plumbing is good, but the exhaust "system" is made of EQ knobs and the output stage normalises loudness.
- `research/sounds/synth-prototype/proto.mjs` and `tl.mjs`: the feasibility prototype and the TL check
  written for this design (section 18). They are scratch-quality Node scripts, not project code.

Tag vocabulary, as in `research/INDEX.md`: `oem-manual`, `oem-brochure`, `aftermarket-spec`, `derived`, and
`estimated` (always given with a ±). In this document **EST** means estimated, and **CAL** means a value to
calibrate against recordings or published figures.

---

## 0. Executive summary

| Decision | Choice | Why |
|---|---|---|
| Cylinder | 0D single-zone thermodynamic model, integrated **every audio sample**: crank-angle-resolved V(θ), first law, compressible valve flow, Wiebe heat release with cycle-to-cycle variation, Woschni wall heat, residual-gas tracking | A single cylinder is cheap. At audio rate the blowdown edge is band-limited by physics, not by a 1.9 kHz anti-alias filter (engine-sim's weakness, §1.1). |
| Exhaust and intake | 1D **digital waveguide network** with Kelly-Lochbaum N-port scattering junctions. Each segment has its own temperature, which sets c, Y and the delay. Loss filters, mean-flow convection, lumped non-linear orifices, frequency-dependent radiating terminations | Exactly passive, hence stable. Cost is O(segments) per sample. TL of an expansion chamber matches the analytic formula to 0.000 dB (verified, §18). Every muffler type maps to geometry. |
| Valve ↔ pipe coupling | Port pressure `p = p_atm + 2p⁻ + Z₀Q`, solved together with the compressible orifice equation by 2–3 Newton steps; a closed-form quadratic for incompressible orifices (throttle, screens, disc stack) | No algebraic loop or one-sample lag at the most energetic point of the system. Stable at 1300–7000 rpm in the prototype. |
| Crank | Instantaneous-speed ODE: J·dω/dt = gas torque + inertia torque − friction + a PLL term that locks the *cycle-mean* speed to `EngineSim.rpm` | Idle lope, compression braking and clutch rattle come out of the physics, while the main-thread `EngineSim` stays the master of mean rpm (no contract change). |
| Mechanical noise | Modal banks excited by physically timed events from the same state: valve seating (velocity ∝ ω, lash), piston slap (sign change of side force), gear and primary mesh (real tooth counts), clutch rattle (sign change of crank acceleration), combustion roughness (d²p/dθ²), optional knock ringing at the (1,0) chamber mode | Timing and strength follow the engine state, not a phasor. |
| Listener | 4–6 point sources (exhaust outlet or outlets, intake mouth, cylinder head/fins, crankcase/primary, chain/tyre). Each has distance delay (which gives Doppler), 1/r, a directivity shelf and one ground reflection. Presets: ISO 5130-style exhaust-side, rider POV, front, onboard, free camera | The exhaust-vs-intake balance changes between rider and bystander, as it does in real life. |
| Loudness | Calibrated: the worklet outputs pascals at the listener × one fixed master gain. **No leveller, no normalisation, no soft-clip in the comparison path** | The user wants to *hear* the difference an exhaust makes. engine-sim's leveller and the current synth's soft-clip hide it (AUDIT.md). |
| Numerics | Fixed dt = 1/fs; Float64 state; control rate every 32 samples; tabulated lift, Ψ(pr) and Wiebe; denormal flush; NaN watchdog; three quality tiers | Prototype: **5.7–7.1 % of one desktop core** (Ryzen 7 3800X, Node 24) for cylinder + 4-segment exhaust + 3-segment intake + throttle orifice, unoptimised. Full design estimate: 15–25 % of one core on desktop at tier "high". |
| Visualisation | Allocation-free: SharedArrayBuffer seqlock triple buffer when `crossOriginIsolated`, otherwise a transfer ping-pong pool. ~60 Hz frame block, one cycle block per completed cycle (720 × 1° bins), and an on-demand **stroboscopic capture** (120 pipe snapshots over one cycle) for an animated slow-motion wave view | A 60 Hz snapshot of 600 m/s waves is aliased. Crank-locked strobe frames are the only honest wave animation. |

---

## 1. Survey of methods (what we take, what we do not)

### 1.1 AngeTheGreat engine-sim (C++, MIT)
Repo: https://github.com/ange-yaghi/engine-sim. Licence: MIT, "Copyright 2022 AngeTheGreat (Ange Yaghi)",
read from `LICENSE`. Windows-only build (CMake, SDL2, Boost, Flex/Bison). Engines are described in the
"Piranha" `.mr` script language. The author calls the code a demo, not a scientific tool. Development
moved to a "community edition" repo. I read these sources as data: `gas_system.h/.cpp`,
`combustion_chamber.cpp`, `exhaust_system.cpp`, `piston_engine_simulator.cpp`, `synthesizer.cpp`,
`simulator.cpp`.

Architecture as read from the code:
- **Simulation rate**: `m_simulationFrequency = 10000` Hz by default (`simulator.cpp`). Each step runs a
  rigid-body constraint solver for crank, rods and pistons (simple-2d-constraint-solver, also MIT), then
  `m_fluidSimulationSteps = 8` fluid sub-steps.
- **Gas model**: lumped 0D `GasSystem` volumes. The state is moles, internal kinetic energy, a 2D
  momentum vector, and a mix of fuel, inert and O₂. Flow between two volumes uses a compressible orifice
  relation with a choked limit (`chokedFlowLimit = (2/(γ+1))^{γ/(γ-1)}`) and dynamic-pressure (momentum)
  terms. γ comes from degrees of freedom: `1 + 2/dof`. Flow constants are taken from flow-bench data
  (`k_28inH2O(cfm)`, `k_carb`). Volumes per cylinder: intake plenum → runner → chamber → "exhaust runner
  and primary" → exhaust-system collector volume → atmosphere.
- **Combustion**: a flame front grows at a turbulence-dependent flame speed, set from mean piston speed,
  AFR, T and p. Burn efficiency carries a random factor, which gives cycle-to-cycle variation.
- **The exhaust carries no 1D waves.** Audio is
  `1600·[(p_runner − 1 atm) + 0.1·dyn.pressure(+x) + 0.1·dyn.pressure(−x)]`. That signal is delayed by
  `(primary length + collector length)/c`, scaled by `1/L²`, and summed per exhaust system.
- **Synthesizer**: it resamples 10 kHz to 44.1 kHz by linear interpolation, then applies a **1.9 kHz
  low-pass to the input** (`antialiasing.setCutoffFrequency(1900)`), a DC filter, a derivative/direct mix
  (`dF_F_mix`), noise modulation ("air noise") and a **convolution with a recorded impulse response**
  (≤ 10 000 taps, WAV IRs in `assets/`). After that come a **levelling AGC** (`levelerTarget`, min and max
  gain) and int16 output.

Lessons for us:
1. The convincing "exhaust character" in engine-sim comes from a *static recorded IR*, not from
   geometry. We replace the IR with a geometric waveguide network. That is the whole point of "hear the
   Akrapovič".
2. Running the gas model at audio rate removes the need for the 1.9 kHz input low-pass. A single
   cylinder makes this affordable (§17).
3. Never use an AGC or leveller in the comparison path.
4. Ideas worth borrowing: dynamic-pressure terms in the flow, composition tracking (fuel/inert/O₂ →
   afterfire), and flow-bench-style flow constants (we use Cd·curtain area instead, §3.3).

**Ports and derivatives** (links only; none were downloaded or run):
- https://github.com/gugeldev/engine-sim-web: MIT. The C++ core is compiled to WASM and runs in a Web
  Worker, an AudioWorklet plays it, React + three.js UI, `.mr` interpreted in the browser, IRs reused from
  engine-sim. Demo at https://gugeldev.github.io/engine-sim-web/. The README does not say how the Worker
  and worklet communicate. This is the closest existing proof that the engine-sim approach runs in a
  browser.
- https://github.com/zabayone/open-engine-sim: portability fork with an Emscripten web host (WASM + WebGL2).
- https://github.com/sergiogarciadev/web-engine-sim: Linux and web build. The author warns it was
  largely AI-generated.
- https://github.com/ejbur158x/motorsync: WASM build with mobile controls and OBD-II sync.
- **"Revving"**, Steam app 5358500 (https://store.steampowered.com/app/5358500/), not yet released. Its
  store page says the engine model is ported from engine-sim (MIT) and that every sound is computed live.
- iOS: "Engine Simulator" (an unofficial port of engine-sim), "WattGrowl", "Engine Sim". Closed source.

### 1.2 Baldan, Lachambre, Delle Monache, Boussard (2015): "Physically informed car engine sound synthesis for virtual and augmented environments"
IEEE SIVE 2015, DOI 10.1109/SIVE.2015.7361287. The full text (core.ac.uk/download/53578982.pdf) returned
HTTP 403, so I studied the authors' reference implementation instead: **Sound Design Toolkit `SDTMotor.c`**
(https://github.com/SkAT-VG/SDT, **GPL-3.0**. Ideas only; we must not copy its code into this project).
Structure:
- One engine-cycle phasor per cylinder. The "four-stroke" shape functions are `pressure = cos(2·2πφ)`,
  intake valve `= sin(2·2πφ)` on 0.5 < φ < 0.75, exhaust valve `= −sin(…)` on 0.25 < φ < 0.5, plus a spark
  pulse `sin(2πφ/sparkTime)·throttle`.
- Waveguides for **intake** (one per cylinder), **cylinder** (its delay is modulated by the chamber
  volume: `delay = size·(1 − (½p+½)(1 − 1/CR))`), **extractor** (header), **exhaust** pipe, **4 parallel
  muffler waveguides** with lengths spread 0.7–1.3× (spreading diffuses the resonances), and **outlet**.
- Valves are modelled as *end reflection switching* between "joint" (0.1) and "metal" (0.9).
  "Expansion" and "muffler feedback" are the reflection gains at the pipe joints.
- Outputs: intake, block vibration (a sum of the shape functions through a one-pole low-pass) and
  outlet. Backfire occurs on rev-down with a decaying probability.
- **Lessons**: (a) the topology (intake → cylinder → header → exhaust → muffler → outlet) is right, and
  waveguides are cheap; (b) parallel detuned muffler lines are a good cheap diffuser for multi-chamber
  cans; (c) but the excitation is a fixed shape scaled by throttle, and all parameters are perceptual
  (sizes in "samples-in-air", unitless feedbacks). Load, ignition timing and back-pressure cannot change
  the source. Our design keeps the topology and replaces the excitation with thermodynamics and the
  feedback constants with area- and temperature-derived scattering.
- MIT-licensed JS/WASM implementation of the same paper: https://github.com/Antonio-R1/engine-sound-generator
  (AudioWorklet plus an Emscripten C++ port; waveguide lengths in samples; open/closed-end reflection
  factors; Doppler via DelayNode `delayTime`).

### 1.3 Data-driven and sample-based
- **Jagla, Maillard, Martin (2012)**, "Sample-based engine noise synthesis using an enhanced
  pitch-synchronous overlap-and-add method", JASA 132(5):3098–3108, DOI 10.1121/1.4754663. Open preprint:
  https://hal.archives-ouvertes.fr/hal-00730614. One-cycle grains are cut from a recorded run-up and
  replayed pitch-synchronously for any rpm trajectory. There is an earlier harmonic-synchronous OLA
  version (ICASSP 2012).
  *Use for us*: (1) a **"physics-baked grains" low tier**: render one cycle per (rpm, load, exhaust) grid
  point offline with the physics core and replay with cycle-synchronous OLA on weak devices; (2) the
  analysis method (cycle segmentation, cycle-synchronous averaging) for validating against recordings.
- **Doerfler & Wyse (2026)**, "Physics-Informed Neural Engine Sound Modeling with Differentiable
  Pulse-Train Synthesis", arXiv 2603.09391 (CC BY-NC-SA). Differentiable pulse trains (pressure-release
  envelope, "thermodynamic phase bending" ν∈(0,1]) through Karplus-Strong resonators. It beats a
  harmonic-plus-noise baseline (5.7 % lower total loss) on a procedural dataset. Real recordings are
  future work. *Use for us*: a later calibration idea, fitting a few loss and termination parameters by
  gradient descent against licensed recordings. Not needed for v1.
- **Game middleware.** Crankcase **REV** (Wwise plug-in; https://www.audiokinetic.com/products/plug-ins/crankcase-rev/)
  uses spectral analysis and granular synthesis on recorded acceleration and deceleration ramps (for
  example idle→redline in ~12 s). **AudioMotors** (FMOD) is pitch-synchronous granular. Audiokinetic's own
  guidance says crossfaded rpm-sliced loops are still the most common method
  (https://www.audiokinetic.com/engine-sound-modeling-from-sampling-to-granular-synthesis-in-wwise).
  All of these need clean, licensed run-up recordings of *each bike × each exhaust*. That is impossible
  here, and they cannot answer "what if I fit a different can". They are rejected as the core and kept
  only as the inspiration for the low tier.
- **Hybrid** (what we do): physics for engine, exhaust and intake. Licensed recordings (CC0, CC-BY,
  Pixabay; see `research/sounds/raw/`) are used **only** to (a) calibrate loss and termination parameters
  and level, (b) optionally supply non-engine textures (gravel, wind). Never as the engine voice.

### 1.4 Acoustics references used for the equations
- J.O. Smith, *Physical Audio Signal Processing* (waveguides, Kelly-Lochbaum junctions, fractional
  delay, passivity): https://ccrma.stanford.edu/~jos/pasp/
- M.L. Munjal, *Acoustics of Ducts and Mufflers* (2nd ed., Wiley 2014): expansion-chamber TL,
  extended-tube resonators, perforates, lined ducts.
- H. Levine & J. Schwinger (1948), radiation from an unflanged circular pipe. End correction
  δ ≈ 0.6133·a; |R| ≈ 1 − ½(ka)² for small ka.
- M.E. Delany & E.N. Bazley (1970), empirical impedance of fibrous absorbers. Sabine's lined-duct
  attenuation formula.
- J.B. Heywood, *Internal Combustion Engine Fundamentals* (2nd ed. 2018): single-zone model, Wiebe
  function, valve discharge coefficients, Woschni correlation, residual gas, Chen-Flynn FMEP.
- G. Woschni (1967), SAE 670931. I.I. Vibe/Wiebe (1970) for the burn law.
- Austen & Priede (1958) for combustion noise and structure attenuation. Draper (1938) for the knock
  mode frequency.
- ISO 5130 stationary exhaust-noise test (microphone 0.5 m from the outlet at 45°) and ISO 362
  (pass-by at 7.5 m), used as listener presets.

---

## 2. System overview

```
 main thread (EngineSim, ride, UI)                         AudioWorklet 'thumper-phys'  (fs = ctx.sampleRate)
 ─────────────────────────────────                         ─────────────────────────────────────────────────
 k-rate AudioParams: rpm, throttle, load, gear, clutch,     ┌── control rate (every 32 samples) ─────────────┐
   speed, running, limiter  (existing)                      │ read params · PLL target · gas temperatures   │
   + lx, ly, lz, lyaw (listener pose, additive)             │ delays (c(T), mean-flow u) · ignition advance │
 port messages: config blob (bike), exhaust blob,           │ throttle area · loss/termination coefficients │
   listener preset, quality, viz settings, events           └───────────────────────────────────────────────┘
        │                                                   per sample:
        ▼                                                    crank ODE  θ, ω  ──► V(θ), dV, valve lifts (tables)
  compile (main thread, allocation allowed):                 cylinder: Newton-coupled valve flows ⇄ port waveguides
   specs + research tables + EXHAUSTS.json option            Wiebe heat release (cycle-sampled params), wall heat
   → flat Float64Array blob                                  exhaust network  (segments, N-port junctions,
        │                                                       lumped orifices/screens, radiating outlets)
        ▼                                                    intake network   (runner, carb throttle orifice,
  viz consumer (rAF) ◄─── SAB seqlock / transfer pool ◄──       airbox volume, snorkel, radiating mouth)
   PV loop, p(θ), lifts, pipe wave view                      mechanical events → modal banks
                                                             sources → listener (delay, 1/r, dir., ground)
                                                             → stereo out (calibrated Pa × master gain)
```

What stays from the current `ThumperSynth`: the starter motor, kick lever, SFX (shift, neutral, land,
skid, horn), environment (wind, tyres, gravel), the event API (`start`, `stop`, `sfx`, `voice`, `reset`),
the `ScriptProcessor` fallback and the "self-contained file loadable in worklet, as an ES module and in
Node" pattern. That last point matters because Vite copies `new URL('./x.worklet.js', import.meta.url)`
as an *unbundled* asset, so imports inside a worklet break in `vite build`. Keep one self-contained file,
or add a build step.

---

## 3. Cylinder model

### 3.1 Kinematics (crank-angle resolved)
Convention: θ ∈ [0, 4π), **θ = 0 at firing TDC**. Expansion is 0–180°, exhaust 180–360°, intake
360–540°, compression 540–720°.

```
r = S/2,  λ = r/l,  A_p = πB²/4,  V_d = A_p·S,  V_c = V_d/(CR − 1)
x(θ)   = r(1 − cosθ) + l − sqrt(l² − r² sin²θ)            piston distance from TDC
V(θ)   = V_c + A_p·x(θ)
dV/dθ  = A_p·r·sinθ·(1 + λcosθ / sqrt(1 − λ² sin²θ))
sinβ   = λ sinθ                                            rod angle β (for side force, §8.4)
A_wall = 2·A_p·k_head + π·B·x(θ)                           k_head ≈ 1.1 (pent-roof, EST)
```
Pre-tabulate V and dV/dθ at 0.5° (1441 entries) and interpolate linearly. The error is under 10⁻⁵ of V_d.

### 3.2 Thermodynamic state (single zone, first law)
State: p, m (total mass), m_b (burned-gas mass, for residuals and afterfire), m_fu (unburned fuel), V. Then
T = pV/(mR).

```
V·dp = (γ−1)·(dQ_c − dQ_w) + γ·R·Σ_k T_src,k·dm_k − γ·p·dV
dm   = Σ_k dm_k            (k ∈ {intake valve, exhaust valve, blow-by})
```
Here T_src is the upstream temperature: the cylinder T for outflow, the port-side gas T for inflow. The
equation follows from U = m·c_v·T, pV = mRT and h = c_p·T, so (V dp + p dV)/(γ−1) = dQ − p dV + Σh dm.

- γ(T): linear fit `γ = 1.392 − 8.13·10⁻⁵·T` (Brunt-type fit). Clamp to [1.25, 1.40]. R = 287 J/(kg K)
  (burned gas ≈ 290; the difference is ignored).
- Blow-by: orifice to the crankcase with an effective area of 1–3 mm² (CAL; it controls cranking
  compression, §18).
- Integration: explicit, one step per audio sample (dt = 1/fs), in this order: flows (§3.3), heat
  release (§3.4), wall heat (§3.5), then p, m and T. See §17.1 for the stability argument.
- Floors: p ≥ 5 kPa, m ≥ 10⁻⁷ kg. Floor hits are counted and posted as a debug flag.

### 3.3 Valve flow
**Lift.** Each bike has timing given **at 1 mm lift** (Honda and Suzuki manuals). Build a smooth lift
curve L(θ) per valve set: seat-to-seat duration = (1 mm duration) + 2·Δ_ramp, with Δ_ramp ≈ 18–25° (EST),
and the profile `L = L_max·sin^n(π·φ)` with n ≈ 1.5–2 chosen so that L = 1 mm falls at the published
angles. The constraint is solved at compile time by bisection on Δ_ramp. Valve clearance (lash) is applied
as `L_eff = max(0, L_cam·RR − lash)`, which shifts the 1 mm points and adds the opening tick (§8.1).
RR = rocker ratio. Store the tables at 0.5° resolution and interpolate. These are the **same tables** the
3D valve animation should use (post once in the config echo, §16.4).

**Effective area** (per valve set, n_v valves):
```
A_curtain = n_v·π·d_v·L                       (L/d small)
A_throat  = n_v·π/4·(0.88·d_v)²               (port throat, EST 0.85–0.90 of head dia)
A_eff     = Cd(L/d)·min(A_curtain, A_throat)
Cd: intake 0.60–0.70, exhaust 0.65–0.75, falling ~10 % above L/d = 0.25 (Heywood fig. 6-19 shape). CAL.
```
With 2 × 31–37 mm valves and 8–9.5 mm lift, the curtain areas are 14–22 cm² (computed per bike in §11).

**Compressible orifice** (Saint-Venant), from upstream (p₁, T₁) to downstream p₂:
```
π = max(p₂/p₁, π*),  π* = (2/(γ+1))^{γ/(γ−1)}   (≈ 0.53 for γ = 1.35: choked below)
ṁ = A_eff · p₁/sqrt(R·T₁) · Ψ(π),   Ψ(π) = sqrt( 2γ/(γ−1) · (π^{2/γ} − π^{(γ+1)/γ}) )
```
Reverse flow swaps the roles. Tabulate Ψ for γ ∈ {1.30, 1.35, 1.40} on 1024 points of π and interpolate
(this removes two `pow` calls per valve per sample). Regularisation: for |p₁ − p₂| < 50 Pa use the
linearised laminar branch `ṁ = A_eff·sqrt(2ρ̄/Δp₀)·Δp`. That keeps dṁ/dp finite, which Newton needs.

**Coupling to the port waveguide.** This is the key junction. The port end of the first pipe segment has
an incoming (toward-port) wave p⁻ and an unknown outgoing wave p⁺. With Q = ṁ/ρ_pipe the volume flow
*into the pipe* and Z₀ = ρc/A:
```
p_port = p_atm + 2·p⁻ + Z₀·Q          (from p = p⁺ + p⁻, Q = (p⁺ − p⁻)/Z₀)
solve    F(ṁ) = ṁ − ṁ_orifice(p_cyl, T_cyl, p_port(ṁ), T_pipe) = 0      (2–3 Newton steps, warm start = last ṁ)
then     p⁺ = p⁻ + Z₀·Q
```
The intake port uses the same relation with the flow sign reversed (flow toward the cylinder is −x in the
runner): `p_port = p_atm + 2p⁻ − Z₀Q_in`. Newton converges in 2 iterations almost everywhere. If
|F| > 10⁻³·|ṁ| after 3 iterations, fall back to 6 bisection steps on [0, ṁ_choked].
NX650/XR650R/XR650L/XT600 have **two exhaust ports**. Use either two port waveguides (exact, cost ×2 on
the port side) or one port of doubled area feeding a 2-port Y junction (§5.5).

**Decompressor.** The auto-decomp adds an exhaust lift bump of 0.5–1.0 mm (EST) around 600–690° while
ω < ω_decomp (≈ 900–1000 rpm, EST). The XT600 also has a manual lever (VERIFY), modelled as the same bump
held by the UI. This reproduces the published "compression pressure, auto-decomp actuated" for the DR650SE
(850 kPa), and the cranking sound.

### 3.4 Combustion: Wiebe, ignition map, cycle-to-cycle variation
```
x_b(θ) = 1 − exp(−a·((θ − θ_0)/Δθ)^{m+1}),   a = 5 (≈ 99.3 % burned at Δθ), m = 2 (CAL 1.5–3)
dQ_c   = Q_cyc · dx_b,     Q_cyc = η_c · m_fuel · LHV  (LHV = 44 MJ/kg)
θ_0    = θ_spark + θ_ign_delay
```
- **θ_spark** is the advance map from the service data (`oem-manual`, linear in rpm between the two
  published points, clamped): XR650R 6°@1300 → 31°@3500 · XR650L/NX650 8°@1300 → 28°@4000 ·
  XT600 12°@1200 → 36°@4500 · DR650SE 10°@1500 → (full advance not found; EST 30°@4000 ±5°).
- **Fuel**: at IVC, m_air = m − m_b. AFR(throttle, rpm) is a 2D CAL table: ≈ 12.5–13 at WOT (carburettor
  rich), ≈ 14–15 at light load, leaner and erratic on the overrun pilot circuit, ≈ 11–12 with the
  accelerator pump transient (XR650R has a pump, see `specs.js`).
  `m_fuel = m_air / AFR`. η_c ≈ 0.80–0.92 (CAL).
- **Burn duration** (crank °): `Δθ = Δθ_ref · (1 + k_r·x_r) · (S̄_p,ref/S̄_p)^{−0.3…0} · f(AFR)`.
  Δθ_ref ≈ 55–65° for a 100 mm bore (big bore means a long flame path, which is why these engines need
  30°+ advance). x_r is the residual mass fraction at IVC.
- **Ignition delay** θ_ign_delay ≈ 8–15° (CAL), longer with a high residual fraction.
- **Cycle-to-cycle variation** (sampled once per cycle at the spark event, so it allocates nothing and
  stays cheap):
  ```
  θ_ign_delay ← θ̄·(1 + σ_d·N(0,1)),  Δθ ← Δθ̄·(1 + σ_b·N(0,1)),  η_c ← η̄·(1 + σ_η·N(0,1))
  σ ≈ 0.10–0.20 at idle / overrun (x_r high), 0.02–0.05 at WOT.   Target COV(IMEP): idle 5–10 %, WOT 2–4 %.
  ```
  **Partial burn and misfire**: when x_r > x_r,crit (≈ 0.25–0.35, CAL) or AFR > 17, the burn may be cut
  at a random x_b. The unburned fraction goes to m_fu and leaves with the exhaust (afterfire fuel, §5.8).
- **Residual gas**: emerges from the model. m_b left at IVC is the residual, which is large at idle and
  overrun (low intake pressure, overlap back-flow). This is the physical cause of the thumper "lope" and
  of decel pops. The XR650R's 15/15° overlap versus 5/5° on the XL/NX should give it a lumpier idle and
  more pops with the same model.
- **Ignition cut** (limiter, kill switch): skip the spark but still induct fuel. The unburned charge goes
  to the exhaust, giving limiter pops and kill-switch bangs.
- **Optional knock** (tier "high" only): Livengood-Wu integral `∫ dt/τ(p,T) ≥ 1` on the end gas. If it
  fires before x_b = 0.9, excite the cylinder's first circumferential acoustic mode
  f ≈ 1.84·c_burned/(π·B) ≈ 5–6 kHz for B = 100 mm (Draper), decaying in ~2 ms, into the head modal bank.
  Relevant for the 10:1 XR650R lugging in a tall gear.

### 3.5 Wall heat transfer (Woschni)
```
h = 3.26 · B^{−0.2} · p_kPa^{0.8} · T^{−0.55} · w^{0.8}         [W/(m² K)]
w = C₁·S̄_p + C₂·(V_d·T_r/(p_r·V_r))·(p − p_mot)                C₁ = 2.28 (compr./exp.), 6.18 (gas exchange), C₂ = 3.24·10⁻³
dQ_w = h·A_wall(θ)·(T − T_wall)·dt,   T_wall ≈ 430 K (liquid, XR650R) … 480 K (air-cooled), EST
```
p_mot is the motored pressure, approximated by a polytropic curve from the IVC state. Evaluate h every 4
samples (it varies slowly compared with dt).

### 3.6 Crank dynamics and coupling to `EngineSim`
```
J·dω/dt = T_gas + T_inert − T_fric − T_pll − T_load_ext,    dθ = ω·dt
T_gas   = (p − p_cc)·A_p · r · (sinθ + λ·sinθ·cosθ / sqrt(1 − λ² sin²θ))
T_inert ≈ m_rec · r²·ω² · (λ/4·sinθ − ½·sin2θ − 3λ/4·sin3θ)   (first order in λ; m_rec ≈ 0.55–0.7 kg EST)
T_fric  = FMEP(ω)·V_d/(4π),  FMEP (Chen-Flynn form) = C₀ + C₁·p_max + C₂·S̄_p + C₃·S̄_p²   (CAL)
T_pll   = K_p·(ω̄ − ω_target) + K_i·∫(ω̄ − ω_target)dt,     ω̄ = speed averaged over the last 720°
```
- `ω_target` is `EngineSim.rpm` (AudioParam). `T_load_ext` is the load torque reflected from the
  main-thread load and clutch, or 0. The PLL steers the **cycle mean** with a time constant of ≈ 60–120 ms
  and leaves the **intra-cycle fluctuation** to physics.
- When `running` = 0 or during cranking, the PLL is off. The kick and starter torque profiles from the
  current synth drive the ODE, so compression resistance and run-down "rock-back" emerge.
- J (EST ±40 %): crank flywheels + alternator rotor + primary/clutch reflected. XR650R ≈ 0.018 kg·m²
  (light), XL/NX ≈ 0.028, XT600 ≈ 0.025, DR650 ≈ 0.026. Sanity check: at 1300 rpm, Jω² ≈ 500 J, and the
  per-cycle energy swing of a 650 single at idle is tens of J, so Δω/ω ≈ ±3–8 %. That is the audible
  "potato" lope.
- AV sync: the worklet posts (θ, ω, ctxTime) every frame. The renderer may show
  `θ_visual = θ_worklet(at ctx.currentTime − outputLatency)` for exact visual/acoustic sync of the
  animated valves and piston (§16.2).

---

## 4. Waveguide fundamentals used everywhere

### 4.1 Segment
A uniform duct of length L, inner diameter d (A = πd²/4) and gas temperature T:
```
c = sqrt(γ·R·T),  ρ = p_atm/(R·T),  Z₀ = ρc/A,  Y = 1/Z₀
right-going p⁺ and left-going p⁻ delay lines, delays  N⁺ = L·fs/(c + ū),  N⁻ = L·fs/(c − ū)
ū = ṁ̄/(ρA)  (mean-flow convection, from the cycle-mean exhaust mass flow; 20–80 m/s in a header)
total pressure at x: p(x) = p⁺(x) + p⁻(x);   volume velocity: Q(x) = (p⁺ − p⁻)/Z₀
```
At 48 kHz one sample corresponds to 10–14 mm of hot gas, so every segment longer than about 15 mm can be
a waveguide. Shorter features (screens, disc stacks, baffles, perforate holes) are lumped (§4.4).

**Fractional delay.** Tier high: 3rd-order Lagrange. Tiers medium and low: linear interpolation. Delays
change only at control rate and are slewed by ≤ 10⁻³ samples per sample, which keeps parametric energy
injection negligible (§17.2).

### 4.2 Losses
Visco-thermal boundary-layer attenuation (Kirchhoff):
```
α(f) = (1/(a·c)) · sqrt(π f ν) · (1 + (γ−1)/sqrt(Pr))     [Np/m],  a = d/2, ν(T) ≈ 1.5e-5·(T/293)^{1.7} m²/s
```
Hot exhaust (ν ≈ 8·10⁻⁵ m²/s at ~800 K): about 0.6 dB/m at 1 kHz in a 35 mm pipe, so it is small. Real
pipes lose more through turbulent friction, wall vibration and bends. Implementation: fold everything into
**one loss filter per segment per direction**, `H(z) = g·(1 − b)/(1 − b·z⁻¹)`, mixed with the direct path
as `y = (1−k)·g·x + k·H(x)`. Fit g, b and k at compile time to the target dB(f) curve (Kirchhoff + CAL
excess loss ∝ sqrt(f)), and fold the curve over the segment length. Mufflers add their own loss model
(§5).

### 4.3 N-port junction (area and temperature changes, collectors, side branches)
For N segments meeting at a point, with incoming waves p_i^in and admittances Y_i (each from its own T):
```
p_J = 2·Σ Y_i·p_i^in / Σ Y_i,      p_i^out = p_J − p_i^in
2-port reflection seen from 1:   r = (Y₁ − Y₂)/(Y₁ + Y₂) = (A₁/c₁ρ₁ − A₂/c₂ρ₂)/(…)
```
This is lossless and passive for any Y_i > 0, so it is stable even when Y changes with temperature. It
covers: diameter steps, the 2-into-1 collector (3-port), the NX650 balance tube if one exists (a 3-port on
each pipe), extended-inlet and extended-outlet side branches inside mufflers (3-port + closed-end branch),
and the airbox (a wide segment, or a lumped volume as below).

**Lumped volume** (a chamber much shorter than a wavelength, or the airbox): a compliance
C = V/(ρc²). As a junction with memory, `p_J[n] = p_J[n−1] + (dt/C)·ΣQ_i`, solved simultaneously with
`Q_i = Y_i·(2p_i^in − p_J)`, giving
`p_J = (p_J[n−1]·C/dt + 2ΣY_i·p_i^in)/(C/dt + ΣY_i)`. This is implicit and unconditionally stable.

### 4.4 Lumped two-ports (series resistance or orifice between segments 1 and 2)
With incoming waves a (from 1) and b (from 2):
```
linear resistance R_s (screen, packing plug):   Q = 2(a − b)/(Z₁ + Z₂ + R_s)
non-linear orifice  Δp = ρQ|Q|/(2K²), K = Cd·A_o  (throttle, dB-killer, disc slots):
   D = 2(a − b),  Z = Z₁ + Z₂,   Q = sign(D)·(−Z + sqrt(Z² + 2ρ|D|/K²))·K²/ρ      (closed form, no iteration)
outgoing:  a' = a − Z₁·Q  (back into 1),   b' = b + Z₂·Q  (into 2)
```
The orifice can only dissipate energy, so it is stable. This exact form drives the carburettor throttle
in the prototype (§18). For a series inertance (a short neck, slot length l_s: M = ρ·l_s/A_o) add M·dQ/dt
via a bilinear one-pole. That is what turns a disc stack or a dB-killer into a resonant element.

### 4.5 Terminations
**Open radiating end** (tailpipe outlet, snorkel mouth). Unflanged pipe, radius a, after Levine &
Schwinger:
```
|R(ka)| ≈ 1 − ½(ka)²  (ka ≪ 1),  → ~0.5 at ka ≈ 1.2;   end correction δ ≈ 0.6133·a (add δ·fs/c to the delay)
digital:  R(z) = −g·(1 − b)/(1 − b·z⁻¹),  b set so that |R| = 0.5 at f = 1.2·c/(2πa),  g ≈ 0.98–1.0
transmitted volume velocity  Q_out = (p_in − p_refl)/Z₀
far-field monopole: p_rad(r, t) = ρ_air/(4πr) · dQ_out/dt (t − r/c_air)     (+6 dB/oct: the open-pipe "crack")
```
A hot jet leaving into cold air also refracts. That is ignored, apart from the directivity shelf (§9.2).

**Closed end** (extended-tube branch end, chamber wall): R = +1·g. **Anechoic** (test only): R = 0.
**Valve** (port end): the non-linear coupling of §3.3. With the valve closed, use R ≈ +0.95 with a small
loss, which is the "metal" reflection in SDT's terms.

---

## 5. Exhaust system model

### 5.1 Topology (per bike, stock)
```
XR650R  : port R ─ head pipe R ─┐                                      (2 ports; 18320-MBN-670 R + 18420-MBN-670 L
          port L ─ head pipe L ─┴─ Y ─ mid pipe ─ muffler (Al, absorptive + SA screen; US insert) ─ outlet    `oem-manual` fiche F-17)
XR650L  : 2 ports ─ 2 short pipes ─ Y ─ long pipe ─ large reverse-flow can (+ SA) ─ outlet
NX650   : port A ─ header A ─ silencer R ─ outlet R          (2-into-2; header lengths differ; a balance tube is NOT confirmed (open question))
          port B ─ header B ─ silencer L ─ outlet L
XT600   : 2 ports ─ 2 × head pipe (38 EST) ─ Y ─ link pipe (45 EST) ─ round multi-chamber muffler (110 EST) ─ outlet
DR650SE : 1 port (2 valves) ─ header (40 ±3 EST) ─ muffler (oval, ~130 high, reverse-flow + SA) ─ outlet
```
⚠ `src/data/specs.js` describes the XR650R muffler as "Single port → single header". The fiche
(`research/xr650r/parts.json`: PIPE COMP., R. EX. and PIPE COMP., L. EX.) and the asset-pipeline params
say two head pipes merge into one. This needs a fix in `specs.js` (specs agent).

**Lengths** should come from the 3D model's exhaust centreline, so that the model and the sound share one
source of truth. Proposed additive contract: bike modules expose
`model.engineParams.exhaustPaths = [{ port:'R'|'L'|'C', points:[[x,y,z]…], innerDiameters:[…] }]`. The
audio compiler then sums the polyline lengths per segment. Until that exists, use the EST table in §11.

### 5.2 Temperatures
The mass-weighted outflow T from the cylinder model is averaged over a cycle (T_exh,port ≈ 900–1100 K at
WOT, 600–700 K at idle). It is smoothed with pipe thermal inertia: τ_heat ≈ 2–4 s heating, 6–10 s
cooling. Along the path, `T(x) = T_amb + (T_port − T_amb)·e^{−x/L_T}` with L_T ≈ 2–4 m (EST, longer for
insulated and wrapped pipes). Every segment's c, Z₀ and delay then follow at control rate. Audible
results: resonances rise in pitch as the pipe heats, and a cold start sounds different from a hot idle.
For tests a "warm" toggle snaps to steady state.

### 5.3 Header and collector
Header: one or more segments (split at bends > 60° only if the diameter changes; bends themselves are
acoustically small and go into the loss filter). The collector is a 3-port junction (§4.3).
- **Header-pipe resonance check** (closed valve, open far end): f₁ = c/(4L). Example: 0.95 m at 850 K
  (c ≈ 580 m/s) gives ≈ 150 Hz, with odd harmonics. Validate in the analyzer against the 1D theory.
- **Header "power bomb"** (S&S Powerbomb-type header with an inline expansion can): an extra expansion
  chamber in the header path (§5.4a).

### 5.4 Muffler models
Each muffler model is a sub-network compiled from parameters. TL formulas are listed for
**verification**, not for runtime: the runtime simply *is* the network.

**(a) Reflective expansion chamber** (simple stock cans, header bombs). Inlet pipe (A₁) → chamber
(A₂, L_c) → outlet pipe. Optional extended inlet and outlet tubes become 3-ports with closed-end
annular branches of length l_e, which tune TL peaks at f = (2n−1)·c/(4·l_e).
```
TL = 10·log10[1 + ¼·(m − 1/m)²·sin²(k·L_c)],   m = A₂/A₁            (verification target; matched exactly, §18)
```
Above the first transverse mode of the can, f_t ≈ 1.84·c/(π·D_can) (≈ 2.5–3 kHz for a 110 mm can), 1D
fails. Approximate this with 2–4 parallel detuned chamber waveguides (SDT's 0.7–1.3× spread) and extra HF
loss.

**(b) Absorptive straight-through** (performance slip-ons: an "Akrapovič-style" titanium can, FMF Q4 or
Powercore, DG, Big Gun…). A perforated core (d_core ≈ header or link-pipe ID, open-area ratio σ_o ≈
0.2–0.4) is surrounded by packing (fibreglass, basalt or steel wool; thickness t = (D_can − d_core)/2;
flow resistivity σ_f ≈ 5–30 kPa·s/m², EST and CAL).
- Core: a chain of waveguide segments of total length L_core. Each segment's loss filter gets the
  **lined-duct attenuation**, from Sabine's empirical formula:
  ```
  ΔL_dB = 1.05 · α_abs(f)^{1.4} · (P/S) · L_core       P = π·d_core, S = π·d_core²/4
  α_abs(f): normal-incidence absorption of a layer of thickness t over a rigid shell, from Delany-Bazley
     Z_c = ρ₀c₀[1 + 0.0571X^{−0.754} − j·0.087X^{−0.732}],  k_c = (ω/c₀)[1 + 0.0978X^{−0.700} − j·0.189X^{−0.595}],  X = ρ₀f/σ_f
     Z_s = −j·Z_c·cot(k_c·t),  α_abs = 1 − |(Z_s − ρ₀c₀)/(Z_s + ρ₀c₀)|²
  (the perforate adds a mass reactance ≈ ρ₀(t_w + 0.85·d_h)/σ_o in series with Z_s; it lowers α at HF)
  ```
  At compile time this dB(f) curve is fitted into the segment loss filters. A typical outcome is little
  attenuation below 300 Hz and 10–25 dB above 1–2 kHz. This is exactly why these cans keep the "bark"
  (LF firing harmonics) and lose the rasp.
- Knobs that map to the configurator: `packing` condition 0–1 (fresh → blown: σ_f·k and effective t
  shrink, HF attenuation drops, more rasp), `insert` (quiet/dB-killer, §5.4f), `endcap` (straight or
  reflective cap, which adds a small expansion and reverse cone).

**(c) Reverse-flow, multi-chamber** (stock XR650L, DR650SE, XT600 cans; heavily muffled and
EPA-compliant). A network of 2–3 chambers (wide segments or lumped volumes) linked by tubes (narrow
segments) that reverse direction, with extended ends as side branches. Each chamber–tube pair forms a
Helmholtz resonator, `f_H = (c/2π)·sqrt(A_t/(V_ch·l_t'))` with l_t' = l_t + 1.7·a_t. Typical internals
(EST, no cutaway drawings found): 2 baffles, tubes of 20–28 mm, total can volume 3–5 L. Defaults are tuned
so the strongest TL band covers 100–600 Hz, the firing harmonics 2–12 at mid rpm. CAL against recordings
of stock bikes. Add 2 parallel detuned paths to stand in for the 3D chamber modes.

**(d) Disc stack (SuperTrapp IDS2-type).** The core is a straight perforated tube (as in (b), usually with
little packing). The **termination** is an end cap plus N discs of diameter D_d. Gas exits radially through
N gaps of width h_g:
```
A_out = N·π·D_d·h_g·Cd     (h_g ≈ 1.5–2 mm, D_d ≈ 100 mm for a 4" stack: EST; no published gap value found)
R_out ≈ ρ·Ū_out/A_out²  (linearised orifice about the mean flow; the full non-linear form of §4.4 at tier high)
M_out = ρ·l_slot/A_out,  l_slot ≈ (D_d − d_core)/2
terminal impedance Z_t = R_out + jωM_out + Z_rad(slots) → reflection R(z) by bilinear transform at compile time
```
More discs give a bigger A_out, a lower R_out, less reflection and back-pressure, more LF radiated, and
louder and deeper sound. Fewer discs give the reverse. This matches the manufacturer guidance ("adding
discs … increases exhaust flow and exhaust tone while reducing backpressure", see the sources in §20).
Slot **jet noise** is the characteristic SuperTrapp rasp: band-passed noise with amplitude
∝ (u_slot/u_ref)⁴ (Lighthill amplitude scaling: acoustic power ∝ u⁸), centred near
f ≈ 0.2·u_slot/h_g (Strouhal), and split into N slightly decorrelated bands.

**(e) Spark-arrestor screen.** A series resistance (§4.4) linearised about the mean flow:
`R_s = ρ·Ū·(1/(Cd·σ_o)² − 1)/A`, with screen open area σ_o ≈ 0.3–0.5 (EST), plus a slight HF loss and a
small turbulence hiss source ∝ Ū². A clogged screen (configurator knob) lowers σ_o.

**(f) Inserts and dB-killers** (the US XR650R's restrictive insert, quiet inserts for slip-ons). Modelled
as a non-linear orifice with inertance (§4.4) of diameter d_ins and length l_ins at the can outlet. This is
the single most audible "legal vs open" switch.

**(g) Straight pipe / no muffler** (novelty, and the "baja/open" reference): header and tailpipe
segments only, open radiating end. Loudness is limited only by physics, so the UI must warn and a
calibrated master limiter must protect the ears (§9.4).

### 5.5 Twin ports and twin silencers
- 2-into-1 (XR650R, XR650L, XT600): two port waveguides fed by **one** cylinder. The two Newton-coupled
  exhaust valves share p_cyl, so both are solved in the same Newton step: a 2×2 Jacobian, or sequentially
  with one extra iteration. Unequal head-pipe lengths (L vs R, EST ±5 %) give a small comb that is part
  of the twin-port character.
- 2-into-2 (NX650): two complete networks and two radiating outlets, panned and distance-delayed
  separately (§9). Header lengths differ (EST 1.00 vs 1.15 m). If a balance tube is confirmed, add a
  3-port on each pipe joined by a short segment.

### 5.6 Back-pressure feedback on the engine (free, and important)
The port pressure p_port enters the valve-flow equation directly, so a restrictive can raises the pumping
work, retains more residual and changes volumetric efficiency, all at the correct crank angles. A tuned
header's negative pressure wave arriving during overlap improves scavenging. The **source changes with the
exhaust**, which no EQ-based synth can do. The worklet reports IMEP, VE and x_r per cycle (§16), so the
configurator can show a "dyno" difference. A future offline "dyno sweep" in a Worker, using the same core
without audio, could hand torque curves per exhaust option to `EngineSim` (out of scope; it needs the sim
agent).

### 5.7 Flow noise sources (bandwidth above ~3 kHz)
The 1D model is accurate below a few kHz. Above that, the realism comes from turbulence, so add sources
whose **amplitude is driven by the physical state**:
- Exhaust valve jet: noise × (ṁ_ex/ṁ_ref)²·(Δp/p)^{…}, band 2–8 kHz, injected as a pressure source at the
  port junction so the network filters it.
- Tailpipe or slot jet: noise × (u_out/u_ref)⁴, injected after radiation, with the Strouhal-dependent band.
- Intake: carburettor venturi hiss ∝ u_throat², injected at the throttle orifice. Slide or CV "suck" emerges.

### 5.8 Afterfire (pops) in the pipe
Unburned fuel m_fu (from misfire, partial burn, ignition cut or a rich overrun) travels with the exhaust
mass into a header "fuel and O₂ parcel" store. Ignition probability per sample:
`P = k·[m_fu]·[O₂]·f(T_hdr)`, with T_hdr > ~800 K (CAL; hot pipe and secondary air through the
rich/lean pilot). Ignition injects a fast pressure pulse (Wiebe with Δθ equivalent to 0.3–1 ms) as a
**source term at a junction 20–50 % along the header**, which the network then shapes. Pop character
therefore changes with the muffler: crisp through a straight-through can, a dull thud through a
reverse-flow can. This replaces the current `popProb` knob with a state-driven mechanism. Keep a
`popScale` CAL trim.

---

## 6. Intake system
```
snorkel mouth (radiating, §4.5) ─ snorkel segment(s) ─ airbox (lumped volume or wide segment) ─ filter (series R) ─
  boot/carb inlet ─ throttle orifice (§4.4; area = f(throttle), + idle bypass) ─ runner ─ intake port (Newton, §3.3)
```
- Throttle area: round-slide (XR650R PE): A = slide-window area vs lift, nearly linear. CV
  (XL/NX/DR BST40): the slide lift follows the venturi depression with a first-order lag τ ≈ 50–150 ms
  (CAL). This gives the characteristic CV "pause" on a throttle blip. XT600 Y27PV: **two 27 mm barrels**,
  one per intake port. The secondary is a vacuum-operated CV barrel that opens from about half throttle
  (`specs.js`). Model it as two parallel runner/throttle branches to two intake ports: a 3-port at the
  cylinder side, or two Newton-coupled intake ports.
- Idle bypass area: CAL so that idle IMEP ≈ idle FMEP + PMEP (≈ 1.5–2.5 bar at idle_rpm).
- Airbox Helmholtz: f_H = (c/2π)·sqrt(A_sn/(V_box·l_sn')). EST: V_box 6–10 L, snorkel Ø 45–60 mm ×
  0.08–0.15 m gives ≈ 60–110 Hz. Runner quarter-wave c/(4·L_runner) ≈ 200–300 Hz. The "airbox honk" at
  rider POV is real on big singles, and here it emerges from geometry. Configurator knobs: airbox lid
  off / snorkel removed (the XR650L "airbox mod"): shorter or wider neck, lower R_filter.
- Filter element: series resistance R_f (foam ≈ low; paper ≈ higher), plus slight HF loss.
- Intake radiation: monopole at the snorkel mouth or airbox opening, under the seat and side cover. The
  side-cover diffraction is an extra low-pass shelf at ~1.5 kHz (EST).

---

## 7. Radiation and source summary

| Source | Physical driver | Position (bike space, from `model.geometry` / exhaust params) |
|---|---|---|
| Exhaust outlet(s) | dQ_out/dt at each outlet + jet noise | `exhaust.outlet` (NX: `outlet_r`, `outlet_l`) |
| Muffler shell | Shell modes excited by internal pressure (thin Al or Ti can: 1–4 kHz rings; packing damps) | muffler centre |
| Intake mouth | dQ_mouth/dt + venturi hiss | airbox inlet (EST; under the seat, left/right varies) |
| Engine structure | Combustion roughness + mechanical events through modal banks (§8) | cylinder head and fins, crankcase |
| Primary / gearbox / clutch | Mesh whine, rattle | right crankcase cover |
| Chain, tyres, wind | Existing environment layers | rear sprocket, contact patches, rider head |

Each source emits a mono signal in Pa at 1 m (free-field-equivalent, calibrated, §9.4).

---

## 8. Mechanical noise layers (event-driven from the physical state)

All of these excite **modal banks** (2-pole resonators, the `Modal` class already in the current synth).
Air-cooled fins ring (lightly damped modes at ≈ 1.5–4.5 kHz). The water jacket and cases of the XR650R
damp the head modes (`finRing` → damping multiplier).

1. **Valve train ticks**: at each **valve closing**, impulse ∝ seating velocity
   `v_seat = (dL/dθ)|_closing-ramp · ω`; the ramp velocity is set by the lift-curve design. At each
   **opening**, impulse ∝ lash·ω (the rocker taking up the clearance). The service-manual clearances are in
   the parameter table. Configurator knob: "valve clearance" (tight → quieter; loose → clatter; very tight
   → poor seating, compression loss, lumpy idle, all through the model).
2. **Cam chain**: tooth-mesh whirr at f = crank_Hz·N_crank-sprocket (tooth count unknown; EST 14–16),
   amplitude-modulated by the cam torque reversals (valve-spring torque from the lift curve's second
   derivative). Slap bursts when the cam torque changes sign under high crank-speed fluctuation (idle).
3. **Primary gear whine**: f = crank_Hz × primary drive teeth. Real counts (`oem-manual`): XR650R
   **43**/71, XR650L and NX650 **34**/69, XT600 **31**/74, DR650SE **28**/61. At 6000 rpm that is ≈ 4.3,
   3.4, 3.1 and 2.8 kHz. Amplitude ∝ transmitted torque (load), plus a sideband at the firing frequency
   (torque modulation).
4. **Gearbox mesh**: countershaft speed = crank/primary_ratio. Teeth per gear pair are EST from the
   ratios until gearbox tooth counts are extracted from the fiche.
5. **Clutch / primary rattle** (neutral, clutch engaged, idle): when crank angular acceleration changes
   sign with |dω/dt| > threshold, the clutch-basket gear crosses its backlash and impacts with relative
   velocity ∝ |Δω|. This is driven by §3.6, so it gets worse with lumpier idle, which is realistic.
   Pulling the clutch lever (disengaged basket) changes the rattle, as on the real bike.
6. **Piston slap**: side force `F_s = (p − p_cc)·A_p·tanβ + inertia term`. When F_s changes sign (mostly
   near firing TDC and gas-exchange TDC), the piston crosses the bore clearance (forged XR650R piston: larger
   clearance, more slap cold). Impulse ∝ |dF_s/dt| at the crossing, scaled by a cold-engine factor.
7. **Combustion roughness**: `d²p/dθ²` (pressure-rise acceleration) high-passed at ≈ 800 Hz drives the
   block bank. This is the standard structure-attenuation view of combustion noise (Austen & Priede):
   faster, more advanced burns are rougher. Plus the knock ringing from §3.4.
8. **Starter, kick and decompressor**: reuse the current implementations, but drive them from the crank
   ODE (starter torque and kick torque profiles instead of a scripted rpm curve).

---

## 9. Listener model

### 9.1 Per-source propagation
For each source s and each ear or channel e:
```
r_se = |x_s − x_e|,  delay = r/343 + δ_dir,  gain = 1/r   (fractional-delay read from a per-source ring buffer,
                                                             max ~25 m → 3600 samples; moving listener ⇒ Doppler)
ground reflection: image source at y → −y, path r', reflection gain ≈ 0.7–0.9 with a one-pole LP (dirt/grass ≈ 2 kHz)
```
### 9.2 Directivity
Unflanged pipe: omni at low ka. At ka ≳ 0.5 the on-axis (rearward) radiation rises. Approximate with a
first-order HF shelf per source whose gain depends on the angle φ from the pipe axis:
`G_HF(φ) = 20·log10((1 + κ·cosφ)/(1 + κ))`, κ ≈ 0.6 (EST). Shelf frequency `f_s = c_air/(2π·a)`.
Body shadowing: a source behind the bike's centre plane relative to the listener gets an extra LP shelf
at ≈ 1–2 kHz, which covers the engine and rider masking the far-side pipe.

### 9.3 Presets (positions from `model.geometry`; all additive)
| Preset | Position | Notes |
|---|---|---|
| `exhaust` | 0.5 m from the outlet, 45° off the flow axis, outlet height (ISO 5130-style) | Comparison position for exhaust options; dB meter in the UI |
| `rear` | 3 m behind, 1.2 m high | Bystander behind the bike |
| `side75` | 7.5 m to the side, 1.2 m (ISO 362-style pass-by line) | For ride mode pass-by |
| `rider` | Helmet centre (seat point + ≈0.75 m up, 0.1 m back), binaural-lite: ±0.09 m ear offset (ITD), head-shadow shelf (ILD ≈ 6 dB @ 4 kHz), helmet LP ≈ 3 kHz on the outside paths, wind noise ∝ speed² | Intake honk and mechanical noise dominate, as on the real bike |
| `front` | 3 m in front, 1.0 m | Intake, primary, fins; exhaust shadowed |
| `onboard` | Camera mounted on the rear fender or handlebar | Structure-borne layer (+ block bank direct), wind |
| `camera` | Follows the three.js camera via `lx, ly, lz, lyaw` AudioParams (k-rate) | Free orbit in the garage |

### 9.4 Calibration and loudness honesty
- Each source is in Pa at 1 m. Listener sums are in Pa. `out = p_listener · G_master`, with G_master
  chosen once so that the **stock XR650L at the `exhaust` preset, idle** plays at a comfortable −24 dBFS.
  It is never changed per exhaust.
- The UI shows the estimated dB(A) at the listener: A-weighting filter plus RMS on the Pa signal,
  computed in the worklet and posted with the viz frame.
- Safety: a fixed brick-wall limiter at −1 dBFS on the final output, which is **outside** the
  comparison path, and a "loud option" warning (straight pipe). No AGC, leveller or normalisation.
- Garage or room reverb (the existing ConvolverNode in `engine-sound.js`) stays after the worklet, with
  a fixed wet level.


### 9.5 Two-stroke listener: ground image, air absorption, early reflections, environments (realism-core C7)

Implemented in the two-stroke listener loop only (`TwoStrokeEngine._applyListener` and the per-sample listener code in
`twostroke.js`; the 4T `model.js` / `multicyl.js` loops are unchanged, byte-identical renders). REALISM-OVERHAUL §3.3 C7.

- **Ground image per source and ear.** An image source at −h_s (h_s ≥ 0.05 m); its own fractional-delay read from the same
  ring buffer, path r_I from the geometry, gain |R|·g_direct·r_D/r_I (keeps the direct path's shading and side gains),
  reflection loss as a one-pole low-pass at f_R. Rider and onboard listeners get the image at half strength (the bike
  body shades most of the ground).
- **Air absorption** by the exhaust distance (ISO 9613-1, 20 °C / 60 % RH, 0.0757 dB/m at 8 kHz): one one-pole per ear,
  bypassed when its corner is above 0.4·fs (closer than ≈ 10 m).
- **Early reflections:** a 4-line Hadamard feedback delay network (7.3 / 11.9 / 17.7 / 23.3 ms, gains for the
  environment's RT60, damped above 5 kHz) fed with the mono mix; the ears take (y₀ − y₁ + y₂ − y₃)/2 and
  (y₀ + y₁ − y₂ − y₃)/2, so the two sides decorrelate. Inside listeners −6 dB. The long tail stays the main-thread
  convolver of §9.4.
- **Environments** (`event({type:'env', name})`, applied at once, default `street`):

  | name | ground | f_R | early reflections | RT60 |
  |---|---|---|---|---|
  | street | asphalt, R 0.95 | 8 kHz | −10 dB | 0.3 s |
  | garage | concrete, R 0.95 | 6 kHz | −8 dB | 0.6 s |
  | field | grass, R 0.6 | 500 Hz | none | – |
  | anechoic | none | – | none | – |

Measured: at the side listener (3000 rpm, neutral) the street is 2.6 dB louder than anechoic; four environment switches
mid-render give no D3 step, NaN or clip (engine-lab-test RC.6). A static source and listener over asphalt keep a deep
first comb notch (≈ 600–900 Hz at the side / rear presets). That is physical, but it costs the T1 static render ≈ 6 dB
at 0.5–1 kHz; the pass-by emulation of the measurement harness (moving source, REALISM-OVERHAUL C8) smears it as in the
recording. The ground image raised the pre-limiter peaks of close listeners (T2 at 1 m: raw peak 1.09–1.14).

---

## 10. Exhaust options → parameters

### 10.1 `EXHAUSTS.json` (proposed schema; owned by whoever curates the catalogue, consumed by the audio compiler)
```jsonc
{
  "schema": "thumper-exhaust/1",
  "options": [{
    "id": "xr650l-stock",
    "name": "Honda stock (XR650L)", "maker": "Honda", "kind": "stock|slip-on|full-system|header|insert",
    "fits": ["xr650l"], "replaces": ["muffler"],            // which part of the stock network it replaces
    "sources": [{ "url": "…", "tag": "oem-manual|aftermarket-spec|estimated" }],
    "network": {
      "segments": [   // ordered along the flow; ids referenced by junctions
        { "id": "hp_r", "role": "header",  "L_m": 0.30, "d_in_mm": 35.0, "tag": "estimated", "tol": { "L_m": 0.08, "d_in_mm": 3 } },
        { "id": "mid",  "role": "link",    "L_m": 0.85, "d_in_mm": 41.0, "tag": "estimated", "tol": { "L_m": 0.15, "d_in_mm": 4 } }
      ],
      "junctions": [ { "type": "y", "ports": ["hp_r:end", "hp_l:end", "mid:start"] } ],
      "muffler": {
        "type": "expansion|absorptive|reverse-flow|disc-stack|none",
        "can": { "L_mm": 420, "D_mm": 100, "shell": "steel|aluminium|titanium|carbon", "t_shell_mm": 1.0 },
        "core": { "d_mm": 42, "perf_open_area": 0.28, "hole_d_mm": 4 },               // absorptive/disc-stack
        "packing": { "material": "fibreglass|basalt|steel-wool", "sigma_kPa_s_m2": 15, "condition": 1.0 },
        "chambers": [ { "L_mm": 120, "D_mm": 100 }, … ],                                // expansion/reverse-flow
        "tubes": [ { "from": 0, "to": 1, "d_mm": 25, "L_mm": 140, "ext_in_mm": 30, "ext_out_mm": 20 } ],
        "discs": { "count": 8, "D_mm": 101.6, "gap_mm": 1.6 },                           // disc-stack only
        "spark_arrestor": { "present": true, "open_area": 0.4 },
        "insert": { "present": false, "d_mm": 28, "L_mm": 60 }
      },
      "tail": { "L_mm": 60, "d_in_mm": 30 },
      "outlets": [ { "pos": [-0.265, 0.835, 0.15], "dir": [-0.95, 0.3, 0.0], "d_mm": 30 } ]
    },
    "mass_kg": 4.1
  }]
}
```
Rules: every numeric field carries `tag` (+ `tol` when estimated). The compiler rejects options whose
waveguide segments are shorter than 1 sample at the hottest c (it lumps them instead). Unknown internals
default to the per-type templates below, marked `estimated`.

### 10.2 Option templates and their audible physics
| Option | Network change | Main parameters | Expected audible effect (to verify) |
|---|---|---|---|
| **Stock** (per bike) | §5.1 topology + type (c) reverse-flow (XL, DR, XT), or (b)+(e)+(f) for XR650R | from §11 | Reference |
| **Insert / baffle removed** | delete the (f) orifice | — | +LF level, sharper bark, more pops |
| **Spark-arrestor screen on/off/clogged** | toggle (e), σ_o | 0.2–0.5 | Small HF change; clogged → back-pressure, softer, rich pops |
| **Absorptive titanium slip-on ("Akrapovič-style")** | replace the muffler with (b); shell = titanium (shell modes ↑ freq, ↓ damping); optional (f) quiet insert | L_core 300–380 mm, d_core 42–45, D_can 100–110, σ_f 10–20, condition | Firing harmonics barely attenuated (louder thump), HF hiss and rasp removed by packing, slight metallic ring |
| **FMF Q4 / Powercore 4-type** | (b) + (e), Q4 = (b) with a reflective end cap or quiet core | from aftermarket specs where found | Q4: quieter, deeper; Powercore: louder |
| **SuperTrapp IDS2-type disc stack** | (b) with light packing + (d) termination | N discs 4–16 (UI slider), D_d, gap | More discs → louder and deeper, plus slot rasp; fewer → quieter, more back-pressure |
| **Header with expansion "bomb"** | insert (a) into the header | chamber D ≈ 60–70 mm, L ≈ 150 mm (EST) | Smoother midrange, changes the overlap scavenging pulse |
| **Larger-diameter header** | change d_in of header segments | +3–6 mm | Lower port Z₀ → weaker reflected wave, slight LF shift |
| **Straight pipe** | (g) | — | Maximum level and crack |
| **Packing condition** (knob on any (b)) | σ_f·k, t | 0–1 | Blown packing → raspy, metallic, louder HF |

**About the brand.** On 2026-12-16 I found no Akrapovič fitment for any of the five bikes (search of
retailer fitment lists; see §20). The design therefore offers a generic "titanium absorptive slip-on" preset
in the style of Akrapovič off-road slip-ons. It must not carry the Akrapovič name or logo unless a real
fitment and data are found. Real products that do fit (FMF, DG, Big Gun, SuperTrapp, Yoshimura for the
XR650L) can be named, with their data tagged.

---

## 11. Per-bike parameter tables

### 11.1 Engine and valvetrain
| Parameter | XR650R | XR650L | NX650 (RD02) | XT600 2KF | DR650SE | Tag / source |
|---|---|---|---|---|---|---|
| Bore × stroke (mm) | 100 × 82.6 | 100 × 82 | 100 × 82 | 95 × 84 | 100 × 82 | oem-manual |
| Rod centre length (mm) | 140 | 140 | 140 | 146 | 140 | EST ±5 (`specs.js` estimated) |
| CR | 10.0 | 8.3 | 8.3 | 8.5 | 9.5 | oem-manual |
| V_d / V_c (cc) | 648.7 / 72.1 | 644.0 / 88.2 | 644.0 / 88.2 | 595.4 / 79.4 | 644.0 / 75.8 | derived |
| λ = r/l | 0.295 | 0.293 | 0.293 | 0.288 | 0.293 | derived |
| Valves, IN / EX head Ø (mm) | 2×37 / 2×32 (low confidence) | 2×36 / 2×31 (Kibblewhite repl.) | 2×36 / 2×31 (= XL family, EST) | 2×37 / 2×32 | 2×33 / 2×28 | per `service-data.json` |
| Max valve lift IN / EX (mm) | 9.5 / 9.0 | 8.5 / 8.0 | 8.5 / 8.0 | 8.4 / 8.2 (cam lift 6.51/6.63 × rocker EST) | 8.6 / 8.0 | EST (`specs.js`) |
| Max curtain area IN / EX (cm²) | 22.1 / 18.1 | 19.2 / 15.6 | 19.2 / 15.6 | 19.5 / 16.5 | 17.8 / 14.1 | derived |
| Timing @1 mm IVO/IVC/EVO/EVC | 15 BTDC / 45 ABDC / 45 BBDC / 15 ATDC | 5 / 40 / 45 / 5 | 5 / 40 / 45 / 5 | **EST** 20 / 50 / 55 / 15 ±10 | **EST** 17 / 47 / 52 / 12 ±10 | oem-manual (XR, XL, NX); not found (XT, DR) |
| Valve clearance IN / EX (mm, cold) | 0.15 / 0.20 | 0.10 / 0.12 | 0.10 / 0.12 | 0.07–0.12 / 0.12–0.17 | 0.08–0.13 / 0.17–0.22 | oem-manual |
| Ignition advance | 6°@1300 → 31°@3500 | 8°@1300 → 28°@4000 | 8° idle → 28°@4000 | 12°@1200 → 36°@4500 | 10°@1500 → EST 30°@4000 | oem-manual (+EST) |
| Idle / redline / limiter (rpm) | 1400 / 7500 / 8000 | 1300 / 7000 / 7500 | 1300 / 7000 / 7500 | 1300 / 7000 / 7500 | 1500 / 7500 / 7800 | `specs.js` (some EST) |
| Carburettor | Keihin PE round-slide, 40–42 mm, accel. pump | Keihin CV 42.5 | Keihin CV 40/42.5 | Teikei Y27PV 2 × 27 mm (2nd barrel CV, opens ≈ ½ throttle) | Mikuni BST40 CV | `specs.js` / oem |
| Cooling (T_wall, head damping) | liquid (430 K, high damping) | air (480 K, fins ring) | air | air (fins ring) | air/oil (460 K, medium) | |
| Decompressor | auto (+ manual? VERIFY) | auto | auto | manual lever (VERIFY) | auto (comp. 850 kPa "auto decomp actuated") | |
| Cranking compression (spec) | 1100 kPa @400 rpm (decomp not applied) | — | 12.5 kg/cm² ≈ 1226 kPa | 1100 kPa | 850 kPa (auto decomp) | oem-manual → validation V2 |
| Primary drive / driven teeth | 43 / 71 (1.651) | 34 / 69 (2.029) | 34 / 69 (2.029) | 31 / 74 (2.387) | 28 / 61 (2.178) | oem-manual |
| Crank-system inertia J (kg·m²) | 0.018 | 0.028 | 0.028 | 0.025 | 0.026 | EST ±40 % |
| Reciprocating mass (kg) | 0.60 | 0.65 | 0.65 | 0.62 | 0.65 | EST ±25 % |
| Firing freq idle → limiter (Hz) | 11.7 → 66.7 | 10.8 → 62.5 | 10.8 → 62.5 | 10.8 → 62.5 | 12.5 → 65.0 | derived (rpm/120) |

Effective (IVC @1 mm) compression ratio and polytropic cranking-pressure check (n = 1.2–1.3, no leakage),
computed by `synth-prototype/geom.py`:
XR650R 9.02 → 13–17 bar abs; XL/NX 7.67 → 11.7–14.3; XT600 7.48 → 11.3–13.9; DR650SE 8.49 → 13.2–16.3.
The specs (11–12.3 bar gauge; 8.5 bar for the DR with auto-decomp) sit at or below the no-leak values, as
expected. Blow-by, heat loss and decomp are calibrated to hit them (V2).

### 11.2 Stock exhaust and intake geometry (EST unless tagged)
| Parameter | XR650R | XR650L | NX650 | XT600 2KF | DR650SE |
|---|---|---|---|---|---|
| Ports | 2 (fiche: R + L head pipes) | 2 (oem: 2 gaskets, 4 joints) | 2 → 2 separate pipes | 2 (oem: 2 port gaskets) | 1 |
| Head pipe OD / ID (mm) | 38 ±6 / 35 | 38 ±5 / 35 | 38 ±5 / 35 | 2 × 38 ±5 / 35 | 40 ±3 / 37 |
| Head pipes length (m) | 0.35 ±0.10 each | 0.25 ±0.08 each | 1.00 / 1.15 ±0.15 (A/B) | 0.30 ±0.10 each | — |
| Link / mid pipe (m, ID mm) | 0.55 ±0.15, 41 | 0.85 ±0.15, 41 | — | 0.70 ±0.15, 42 (45 OD EST) | header total ≈ 1.26 ±0.15 (path from port → bend → can front, `exhaust.json` points) |
| Muffler type (template) | (b) absorptive Al can + (e) SA + (f) US insert | (c) large reverse-flow + (e) | 2 × (c), compact | (c) round multi-chamber | (c) oval reverse-flow + (e) |
| Can body (mm) | Ø ≈ 110 ±20 oval, L ≈ 450 | Ø 100 ±30, L ≈ 500 | Ø 100 ±15 each | Ø 110 ±20 | height 130 ±15, L ≈ 330 (front-rear points) |
| Outlet (m, bike space) | [−0.198, 0.89, 0.15] | end cap [−0.265, 0.835, +z] | [−0.09, 0.744, ±0.16] | [−0.22, 0.82, 0.12] | [−0.295, 0.845, 0.15] |
| Airbox volume (L) | 9 ±3 | 8 ±3 | 7 ±3 | 6 ±2 | 8 ±3 |
| Runner (port → carb) length / Ø | 0.18 m / 40 | 0.20 / 42 | 0.20 / 40 | 0.20 / 2 × 27 | 0.20 / 40 |

Outlet positions are from `tools/asset-pipeline/params/<bike>/exhaust.json` (EST ±0.03 m). These must be
replaced by the model's `exhaustPaths` when available (§5.1).

---

## 12. Control and parameter flow
- **AudioParams** (k-rate, read once per render quantum, linearly smoothed inside at control rate):
  existing `rpm, throttle, load, gear, clutch, speed, running, limiter` + additive `lx, ly, lz, lyaw`.
- **Config blob** (on `setBike`, `setExhaust`, `setQuality`, `setCondition`): compiled on the main thread
  into one `Float64Array` with a fixed layout (header, engine block, valve tables, segment table, junction
  table, termination table, source table, mechanical table). Posted with transfer. The worklet copies it
  into **preallocated** typed arrays sized for the maximum: MAX_SEG = 32, MAX_JUNC = 24, max delay per
  segment computed for c_min = 330 m/s and L_max = 2 m, i.e. ≤ 300 samples. The total of all delay lines
  is < 64 k doubles = 0.5 MB, allocated once in the constructor.
- **Switching exhausts while running**: crossfade (≈ 150 ms) between the old and new network states.
  Simplest approach: two network instances, the old one fed with zero source and faded out. Or rebuild
  with a ~50 ms fade-out and fade-in of the outlet gain; the engine keeps running.
- Configurator conditions (`setCondition`): valve clearance IN/EX, packing condition, spark-arrestor
  clog, airbox lid, jetting (AFR offset), ignition offset, cold/hot.

---

## 13. Ride, start and run-down behaviour (what emerges vs what is scripted)
| Behaviour | Emerges from | Scripted remainder |
|---|---|---|
| Idle lope, hunting | Residual-dependent burn variation + crank ODE + PLL | Slow idle-mixture wander (CAL) |
| Throttle blip, CV hesitation | Throttle orifice + CV slide lag + accel pump (XR650R) | — |
| Decel burble and pops | Lean overrun, high residual → partial burns → m_fu → afterfire (§5.8) | `popScale` trim |
| Limiter | Ignition cut → unburned charge → pops | Cut pattern (hard or soft) from specs |
| Kick start | Kick torque into the ODE, compression stroke resistance, decompressor | Kick torque profile, leg timing |
| E-start | Starter torque–speed curve into the ODE | Starter motor sound (existing) |
| Run-down rock-back | Compression on the last stroke reverses ω | — |
| Engine braking sound | Closed throttle, pumping loss, overrun | — |

---

## 14. Quality tiers
| Tier | Exhaust/intake | Interp. | Newton | Mech. modes | Extras | Est. cost (desktop, one core) |
|---|---|---|---|---|---|---|
| high | Full network (≤ 32 segments), parallel detuned chambers, packing fits | Lagrange-3 | 3 it. | ≈ 40 | Knock, slot jet bands, ground reflection for every source | 15–25 % |
| medium (default) | Full topology, chambers single path | linear | 2 it. | ≈ 24 | Ground reflection for exhaust only | 8–14 % |
| low | Port + header + muffler as 1 chamber + outlet; intake = Helmholtz | linear | 1 it. + clamp | ≈ 12 | — | 4–7 % |
| baked (fallback) | Offline-rendered cycle grains from the same core on an (rpm × load) grid per bike × exhaust; pitch-synchronous OLA (Jagla-style) | — | — | — | Only if the device cannot run "low" | < 2 % |

Tier selection: user setting plus automatic downgrade. Where available, use the `AudioContext`
render-capacity API (`renderCapacity`, which is experimental). Otherwise detect glitches heuristically:
the main thread compares `getOutputTimestamp()` progress against wall time. Inside the worklet, wall-clock
timers are not guaranteed to exist, so measure work in samples and iterations, not milliseconds.

---

## 15. Signal hygiene
- DC: every radiating source passes a 10–20 Hz DC blocker. The mean flow carries DC pressure into the
  network by design.
- Aliasing: the orifice non-linearity and the explicit blowdown generate harmonics, but the network's
  loss filters roll off strongly above 5–8 kHz. Add a final 18 kHz low-pass (at 44.1 kHz) as insurance.
  No oversampling is needed (§17.3).
- Noise: one xorshift PRNG per source (fixed seeds for reproducible tests).

---

## 16. Visualisation data (posted at ~60 Hz, allocation-free)

### 16.1 Transport
1. **Preferred, `crossOriginIsolated === true`**: one `SharedArrayBuffer` created on the main thread and
   handed over once with the config. It is a **triple buffer** of FRAME blocks plus a double buffer of
   CYCLE blocks, protected by a **seqlock**: the writer increments `seq` (odd), writes, then increments
   `seq` (even) with `Atomics.store`. The reader copies, rechecks `seq` and retries if it changed. Zero
   messages, zero allocations on both sides. This requires COOP/COEP response headers
   (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`) in
   `vite.config.js` `server.headers` and `preview.headers`. That file is owned by the core agent, so this
   is a request. All app assets are same-origin, so the impact is small.
2. **Fallback**: a **transfer ping-pong pool**. The worklet owns 3 FRAME `ArrayBuffer`s and 2 CYCLE
   `ArrayBuffer`s. When one is filled it calls `this.port.postMessage(buf, [buf])` (the buffer itself, no
   wrapper object; the block type is in its header). The main thread reads it and posts it back the same
   way. If the pool is empty because the main thread is busy or the tab is hidden, the worklet **skips**
   the frame. Our code makes no allocation. The engine creates one small wrapper per transferred buffer
   (unavoidable, ~60 per second, harmless).
3. Frame cadence: every `round(fs/60)` samples (800 at 48 kHz), checked at render-quantum granularity
   (every 6–7 quanta). The cadence is requested by the main thread (`viz: {fps: 0|30|60}`); fps 0 means
   no viz work at all.

### 16.2 FRAME block (every ~16.7 ms), little-endian
```
Int32  [0..7]   magic 'TGV1', version, seq, blockType=1, nExPts, nInPts, nPaths, flags(bit0 firing, bit1 misfire, bit2 afterfire, bit3 limiter)
Float64[4..7]   ctxTime (s, at the frame's last sample), crankAngle θ (rad, accumulated), ω (rad/s), cycleIndex
Float32 scalars (32): p_cyl (Pa), T_cyl (K), V (m³), x_b, L_in (mm), L_ex (mm), ṁ_in, ṁ_ex (kg/s),
                 p_port_ex, p_port_in (Pa gauge), u_outlet (m/s), T_hdr (K), T_port (K),
                 IMEP_last, p_max_last, θ_pmax_last (°ATDC), x_r_last, VE_last, COV_IMEP_rolling,
                 rpm_inst, rpm_mean, torque_inst (Nm), levels dB(A) at listener: total, exhaust, intake, mech,
                 Tex per path ×2, reserved…
Float32 P_ex[nExPts]   pressure along the exhaust path(s), Pa gauge, nExPts ≤ 192 (e.g. 128 single, 2×96 NX650)
Float32 P_in[nInPts]   pressure along the intake (≤ 48)
```
Size ≈ 1.2 kB. Sampling the pipe: each sample point (precomputed once: segment index + fractional delay
position) reads `p⁺` at delay `x/L·N⁺` and `p⁻` at delay `(1 − x/L)·N⁻` from the delay lines and sums
them. This is O(points), only at frame time.

### 16.3 CYCLE block (on each completed cycle at firing TDC; throttled to ≤ 20 Hz by skipping cycles)
```
header as above with blockType=2, + cycleIndex, cycle stats (IMEP, p_max, θ_pmax, VE, x_r, misfire, fuel mass, Q_cyc, burn Δθ)
Float32 p_cyl[720]   1° bins (bin k filled when θ first passes k°; linear-interp between samples at high rpm)
Float32 m_dot_in[720], m_dot_ex[720], p_port_ex[720], p_port_in[720], T_cyl[720], x_b[720]
```
7 × 720 floats ≈ 20 kB. V(θ) and the lift tables are static, so they are sent once in the config echo.
The PV loop is drawn from p_cyl[k] against V[k] (log-log option). This is the 1° crank-angle record. The
bins are written during the cycle into the "back" buffer, and the buffers swap at TDC.

### 16.4 CONFIG echo (once per config change; allocation allowed)
Segment table (path id, x_start, x_end along the unrolled path, d, kind, T), sample-point map, V[720],
dV, L_in[720], L_ex[720] (used by the 3D animation as well), advance map, source positions, and the
per-option TL curve (computed once offline by impulse through the compiled muffler sub-network, for a
"muffler TL" chart).

### 16.5 STROBE capture (on demand: "slow-motion wave view")
At 60 Hz each frame catches a 600 m/s wave at an arbitrary phase, so a free-running animation is
temporally aliased and meaningless. Instead, on request (`viz:{strobe:true, step:6}`), the worklet
records over **one cycle** a snapshot of P_ex and P_in every `step` crank degrees (120 snapshots at 6°),
together with θ, p_cyl, L_in and L_ex. It is posted once (Float32, 120 × (192 + 48 + 4) ≈ 117 kB,
preallocated). The UI plays it back at any speed in sync with the animated (slowed) crank. With
`continuous:true` it re-captures every N cycles for a live slow-motion view that is 1–4 cycles old.

---

## 17. Stability and performance analysis

### 17.1 Cylinder integration
Explicit update per sample (dt = 20.8 µs at 48 kHz). Crank resolution is 0.16° per sample at 1300 rpm
and 1.0° at 8000 rpm. The Wiebe burn (≥ 45°) therefore gets ≥ 45 samples, and the 0.5° tables are never
undersampled. The relevant stiffness is the gas-exchange time constant `τ ≈ V/(A_eff·c)`:
- Blowdown at EVO: V ≈ 0.5 L, A_eff ≈ 5–9 cm², c ≈ 700 m/s, so τ ≈ 0.8–1.4 ms ≈ 40–70 samples.
- Overlap at TDC (worst case): V_c ≈ 72–88 cc, A_eff (both valves at 1–2 mm) ≈ 4–8 cm², c ≈ 500 m/s,
  so τ ≈ 0.2–0.4 ms ≈ 10–20 samples.

The explicit step is therefore 0.05–0.1·τ: stable with a safety factor > 10 and accurate to ≈ 5 % per τ.
At 22.05 kHz (not planned) the overlap case would still be dt ≈ 0.2·τ. Guards: |dm| ≤ 0.5·m per step;
p and m floors; Newton fallback to bisection; flow regularisation near Δp = 0. Optional 2× sub-stepping of
the cylinder alone near TDC (|θ| < 30°) costs < 5 % and buys margin for extreme "big valve" configurator
values.

### 17.2 Network
Kelly-Lochbaum junctions are lossless for Y_i > 0, loss filters have |H| ≤ 1, terminations have |R| ≤ 1,
and orifices and resistances are dissipative. The network is therefore passive and BIBO stable for any
parameter set. Each delay ≥ 1 sample is enforced (shorter features are lumped), so there is no delay-free
loop. The only non-passive effects are (a) time-varying delays and admittances, which inject energy at a
rate proportional to the slew; this is bounded by slewing at ≤ 10⁻³ samples per sample, and temperature
changes take seconds; and (b) the cylinder, a bounded thermodynamic source. Verified in the prototype: no
NaN or growth over 1300–7000 rpm, WOT and part throttle, 2–3 s runs (§18). The CFL condition is not an
issue, because waveguides are exact for linear propagation at integer and fractional delays.

### 17.3 Fixed time step and sub-sampling
Everything runs at fs (no resampler, no 10 kHz core). Control-rate updates every 32 samples cover: delays,
temperatures, loss coefficients, PLL target, throttle area, listener geometry and AudioParam smoothing.
Woschni h is updated every 4 samples. Per-cycle sampling at the spark event: CCV draws, AFR, burn
duration. Mechanical modal banks run at fs. The A-weighting meter runs at fs, decimated RMS. No
oversampling is needed: the strongest non-linearity, the orifice, acts on band-limited inputs, and the
network low-passes its output.

### 17.4 Denormals and NaN
JS numbers are float64. On x86, subnormal arithmetic is slow in float64 too, and it occurs when the
engine stops and waves decay. Countermeasures: (a) at control rate, flush every filter and delay state
with |x| < 1e-30 to 0 (cheap, 32-sample cadence); (b) a constant ±1e-25 alternating offset injected at
the port junctions while `running` = 0; (c) after 2 s of silence, zero the network and stop processing
until the next start event or parameter change (`process()` returns `true` but skips work).
NaN watchdog: one `isFinite(sum)` per quantum. On failure: reset the network and cylinder to ambient,
post `{type:'fault'}` once, and keep the counter for tests.

### 17.5 Allocation discipline (worklet)
No `new`, closures, array literals, destructuring or string building inside `process()`. State lives in
preallocated `Float64Array`s, accessed through integer offsets from the compiled tables (monomorphic,
JIT-friendly). Events arrive via `port.onmessage` (main-thread-initiated, rare), and only small immutable
config data is received there. Test: render 60 s in Node with `--trace-gc` and expect **no GC events**
after warm-up.

### 17.6 CPU budget
Render quantum = 128 samples = 2.67 ms at 48 kHz. Target ≤ 25 % of the quantum on desktop at tier "high"
and ≤ 40 % on mid-range mobile at "low".

Prototype measurement (this task): cylinder + 2 Newton-coupled ports + 4-segment exhaust + 3-segment
intake + non-linear throttle + radiation took **57–71 ms per second of audio = 5.7–7.1 % of one core**
(Node 24.22, Ryzen 7 3800X, 2–3 s renders; a 1 s render reads ≈ 14 % because JIT warm-up dominates).
That is with a per-sample array allocation and `pow` calls left in, so it is pessimistic for steady state.

Estimated full design (op counts per sample):
| Block | ~flops/sample |
|---|---|
| Crank ODE + kinematics (tables) | 40 |
| Cylinder energy/mass + Wiebe (during burn) + Woschni/4 | 80 |
| 2–3 valve ports × Newton(2–3) × Ψ-table orifice | 150–250 |
| Exhaust network 12–20 segments × (2 interp reads + 2 loss filters) | 300–500 |
| Junctions (8–12) + terminations | 80–150 |
| Intake network (4–6 segments + throttle) | 100–150 |
| Mechanical modal banks (24–40 modes × 5) | 120–200 |
| Flow-noise sources | 40 |
| Listener: 5 sources × 2 ears × (frac-delay + 1/r + shelf) + ground image | 150–250 |
| **Total** | **≈ 1100–1800** |

At 48 kHz that is 50–90 Mflop/s. JIT'd JS sustains roughly 0.5–1 Gflop/s scalar on this class of loop,
which gives **≈ 8–18 % of one core**. This is consistent with scaling the prototype by ~2–3×. Memory is
< 1 MB.

---

## 18. Verification done in this task (scratch prototype)
Files: `research/sounds/synth-prototype/proto.mjs`, `tl.mjs` and `geom.py` (copied from the scratchpad). They are
not production code: they allocate per sample and have an uncalibrated fuel/heat model.

1. **Junction and TL correctness** (`node tl.mjs`): pipe (Ø35) → chamber (Ø105, 0.325 m) → pipe with an
   anechoic end, lossless, impulse response, DFT at 14 frequencies from 50 to 2000 Hz. The simulated TL
   matches `10·log10[1 + ¼(m − 1/m)² sin²(kL)]` with m = 9 **to 0.000 dB at every frequency** (13.17 dB
   peaks at 400 and 1200 Hz, a pass band at 812 Hz). This confirms the N-port scattering and the
   area-ratio admittances.
2. **Coupled cylinder + network stability and plausibility** (`node proto.mjs <bike> <rpm> <throttle>
   <s> <chamber|straight|open>`): no NaN or blow-up over XR650R, XR650L, XT600 and DR650SE at
   1300–7000 rpm, WOT and part throttle, with all three muffler variants. Two rough calibration passes
   gave:

| case | p_max (bar) | θ(p_max) °ATDC | IMEP (bar) | VE | note |
|---|---|---|---|---|---|
| XR650R 3000 WOT, chamber | 56.9 | 21 | 15.2 | 0.99 | plausible p_max; IMEP ~10–15 % high (CAL η_c, heat) |
| XR650R 6000 WOT | 79.4 | 16 | 16.1 | 1.08 | p_max on the high side; VE > 1 from the untuned wave timing |
| XR650R 1300 WOT | 25.1 | 45 | 9.1 | 0.83 | late burn at 6° advance, as expected |
| XR650L 3000, 20 % throttle | 29.9 | 29 | 9.6 | 0.71 | throttle orifice works |
| XR650L 1300, idle bypass | 9.9 | 51 | 3.6 | 0.42 | idle area too large (target IMEP ≈ 2 bar → CAL) |

   Expected after calibration: WOT IMEP ≈ 13.5–14.5 bar for the XR650R (BMEP from `specs.js` 64 Nm
   (crank, EST) = 4π·T/V_d ≈ 12.4 bar, plus FMEP ≈ 1.5–2 bar), about 11.5–12.5 bar for the XL/NX/XT/DR
   (≈ 50–52 Nm), and p_max ≈ 55–70 bar at 12–18° ATDC. These are the V3 targets.
3. **CPU**: 5.7–7.1 % of one core (above).
4. **Geometry check** (`synth-prototype/geom.py`): V_d, V_c, λ and curtain areas for all five bikes
   (the §11 numbers), and the effective-CR cranking-pressure bounds versus the manual specs (§11.1).
5. Rendered WAVs for listening (scratchpad, not durable):
   `/tmp/claude-1000/-home-pegi4-Documents-motors3d/b0829ebb-abfb-4ef7-a4f6-25b1ddb1abe2/scratchpad/synth-methods/proto_xr650r_3000_chamber.wav`,
   `/tmp/claude-1000/-home-pegi4-Documents-motors3d/b0829ebb-abfb-4ef7-a4f6-25b1ddb1abe2/scratchpad/synth-methods/proto_xr650r_3000_open.wav`,
   `/tmp/claude-1000/-home-pegi4-Documents-motors3d/b0829ebb-abfb-4ef7-a4f6-25b1ddb1abe2/scratchpad/synth-methods/proto_xr650l_idle_chamber.wav`.
   These are the raw exhaust outlet dQ/dt only: no mechanical layers, no listener, and normalised to
   peak. They were not listened to (the agent cannot listen).

## 19. Validation plan for the implementation
| ID | Check | Method | Target |
|---|---|---|---|
| V1 | Kinematics | V(0) = V_c, V(π) = V_c + V_d; dV/dθ against a finite difference | 1e-9 rel |
| V2 | Motoring compression | Crank at 400 rpm (starter/kick ODE), WOT, decomp per spec | Within ±15 % of 1100 (XR650R), 1226 (NX), 1100 (XT), 850 kPa (DR, auto-decomp) → calibrates blow-by and heat |
| V3 | Full-load cycle | IMEP, p_max, θ_pmax, 50 % burn angle vs rpm | Indicated torque − FMEP within ±10 % of `specs.torque_curve` shape; p_max 55–75 bar at 12–18° ATDC; CA50 ≈ 6–10° ATDC |
| V4 | Cycle variation | COV(IMEP) over 200 cycles | Idle 5–10 %, WOT 2–4 % |
| V5 | Network | TL of each muffler template by impulse (§16.4) vs analytic (expansion, extended-tube peaks, Helmholtz f_H), open-end |R| and δ vs Levine-Schwinger, header quarter-wave with c(T) | ±0.5 dB / ±3 % frequency |
| V6 | Against recordings | Cycle-synchronous averaged spectra (harmonics of rpm/120) and spectral centroid vs rpm, idle period-CV, level difference stock vs open. Use the licensed clips in `research/sounds/raw/` (CC0, CC-BY, CC-BY-SA, Pixabay only). No exact-model recordings are confirmed yet, so compare against class references (thumper singles, XR/DR-class bikes) and adjust only CAL parameters | Qualitative + ±3 dB on harmonic envelopes where a matching clip exists |
| V7 | Robustness | Random parameter jumps, exhaust hot-swaps, start/stop storms, 60 s at limiter, NaN watchdog count = 0, silence decays to exact 0, no GC after warm-up (`--trace-gc`) | 0 faults |
| V8 | Performance | Offline render 60 s per tier in Node and in Chrome `OfflineAudioContext` (`tools/audio-test.mjs` pattern) | Tier budgets of §14 |
| V9 | AV sync | Worklet θ (with outputLatency compensation) vs the rendered crank | < 1 frame |
| V10 | Loudness ordering | dB(A) at the `exhaust` preset across options | straight > open/insert-out > titanium slip-on > SuperTrapp(8) > stock; stock DR/XL quietest (CAL with real-world data if found) |

---

## 20. Gaps, risks and open questions
- **Cam timing for the XT600 2KF and DR650SE was not found.** Both are EST ±10° (the factory service
  manual values are needed). The DR650SE full-advance ignition point was also not found.
- **Exhaust geometry is mostly estimated**: header ODs (38 ±5–6, DR 40 ±3), all lengths, muffler
  internals (no cutaway drawings), airbox volumes, the NX650 balance tube (unknown), SuperTrapp gap (not
  published). The model's `exhaustPaths` proposal (§5.1) would remove the length uncertainty.
- **XR650R exhaust topology conflict** between `specs.js` ("single port") and the fiche (two head pipes):
  needs a fix by the specs agent.
- **Valve sizes**: XR650R 37/32 is low confidence (a web snippet), and the XL value is a replacement-valve
  figure. Lifts are estimates (cam lobe heights include the base circle; rocker ratios are unknown).
- **Crank inertia and reciprocating mass**: EST ±40 % / ±25 %. They directly set the lope depth (CAL by
  ear and against the idle period-CV in recordings).
- **1D validity above the first transverse mode** (~2.5–3 kHz in cans) is handled heuristically (parallel
  detuned paths + HF loss), so HF muffler character is CAL, not predictive.
- **Linear acoustics with finite-amplitude blowdown** (header pulses of 0.5–1.5 bar): steepening and
  shock-like fronts are not modelled. A "Burgers-lite" amplitude-dependent delay is a research option,
  off by default. The open-pipe crack is approximated by radiation differentiation + jet noise.
- **Akrapovič fitment**: none found for these bikes, so the generic preset is unbranded (§10.2).
- **Baldan et al. full text** was not retrieved (HTTP 403). The design used SDT's source (GPL-3, ideas
  only) and the MIT JS implementation instead.
- **Cross-thread**: SAB needs COOP/COEP (owned by the core agent). The transfer fallback is
  specified. The visual crank sync needs the core and sim agents to read the worklet θ (optional).
- **EngineSim consistency**: the audio IMEP (which depends on the exhaust) and `EngineSim.torqueAt`
  (table) will disagree. That is acceptable for v1 (the PLL masks it). A later "dyno sweep" could feed
  torque per exhaust option to the sim agent.

## 21. Implementation plan (for the audio agent)
1. `thumper-phys` core in a **self-contained** worklet file (same pattern as `thumper.worklet.js`), Node-
   loadable for offline tests. Port the prototype with allocation-free tables, Ψ table and Lagrange taps.
2. Config compiler on the main thread: `src/audio/phys-config.js` builds the blob from `specs.js`,
   `research/*/service-data.json`-derived constants (bake them into a small JSON at build time rather than
   loading 150 kB research files at runtime), and `EXHAUSTS.json`.
3. Calibrate V2–V4 per bike, then V5 per muffler template, then V6 by ear and against recordings.
4. Bring over the mechanical, starter, SFX and environment layers from `ThumperSynth`, now event-driven by
   the physical state.
5. Listener presets, calibrated output, dB(A) meter. Remove the soft-clip and leveller from the
   comparison path.
6. Viz transport (SAB + fallback), CYCLE/FRAME/STROBE blocks, and a minimal reference viewer (PV loop,
   p(θ), lifts, wave strip), handed over to the UI agent.
7. Additive `EngineSound` API (the existing contract is unchanged): `setExhaust(idOrConfig)`,
   `setListener(presetOrPose)`, `setQuality(tier)`, `setCondition({...})`,
   `enableViz({fps, cycle, strobe}) → reader`, `exhaustOptions(bikeId)`.

## 22. Sources (accessed 2026-12-16)
- engine-sim: https://github.com/ange-yaghi/engine-sim (MIT; `LICENSE`, `src/*.cpp` and `include/*.h` read via raw.githubusercontent.com)
- engine-sim-web: https://github.com/gugeldev/engine-sim-web (MIT); demo https://gugeldev.github.io/engine-sim-web/
- open-engine-sim: https://github.com/zabayone/open-engine-sim · web-engine-sim: https://github.com/sergiogarciadev/web-engine-sim · motorsync: https://github.com/ejbur158x/motorsync
- Revving (Steam): https://store.steampowered.com/app/5358500/
- Sound Design Toolkit (GPL-3): https://github.com/SkAT-VG/SDT (`src/SDT/SDTMotor.c`, `SDTMotor.h`, `LICENSE.txt`)
- Antonio-R1 engine-sound-generator (MIT): https://github.com/Antonio-R1/engine-sound-generator
- Baldan et al. 2015, DOI 10.1109/SIVE.2015.7361287 (full text not accessible: https://core.ac.uk/download/53578982.pdf returned 403)
- Jagla, Maillard, Martin 2012, JASA 132(5) 3098, DOI 10.1121/1.4754663; preprint https://hal.archives-ouvertes.fr/hal-00730614
- Doerfler & Wyse 2026, arXiv 2603.09391: https://arxiv.org/abs/2603.09391
- Crankcase REV: https://www.audiokinetic.com/products/plug-ins/crankcase-rev/ · Wwise engine modelling blog: https://www.audiokinetic.com/engine-sound-modeling-from-sampling-to-granular-synthesis-in-wwise · REV in Mad Max: https://www.asoundeffect.com/game-audio-vehicle-sounds-mad-max · AudioMotors/FMOD: https://mcvuk.com/development-news/how-to-make-racing-car-engines-roar-using-audiomotors-fmod
- SuperTrapp disc behaviour (direction of effect only; no gap figure): https://motorcycleid.com/supertrapp/info/faq.html, https://www.pegasusautoracing.com/productdetails.asp?RecID=8981
- Akrapovič fitment search (none found for the five bikes): https://www.revzilla.com/motorcycle/akrapovic-off-road-slip-on-exhaust; DG slip-on listing that shows DR650/XR650L-class aftermarket: https://www.revzilla.com/motorcycle/dg-performance-v2-slip-on-exhaust-suzuki-dr650s-se-1997-2019
- J.O. Smith, PASP: https://ccrma.stanford.edu/~jos/pasp/ · Heywood, *ICE Fundamentals* (2nd ed., 2018) · Munjal, *Acoustics of Ducts and Mufflers* (2nd ed., 2014) · Levine & Schwinger, Phys. Rev. 73 (1948) 383 · Delany & Bazley, Appl. Acoust. 3 (1970) 105 · Woschni, SAE 670931 · Austen & Priede, Proc. IMechE (1958) · Draper, J. Aero. Sci. (1938)
- Project data: `research/{xr650r,xr650l,nx650,xt600,dr650se}/service-data.json`, `research/*/parts.json`, `tools/asset-pipeline/params/*/exhaust.json` (read only), `src/data/specs.js` (read only), `research/sounds/AUDIT.md`

## 23. Four-stroke realism core (realism-core-4t, 2026-12-18)

This section covers the shared realism layer of the four-stroke engines: `PhysicalEngine` (model.js, the five app singles) and `MultiEngine` (multicyl.js: F 900 XR, FZ6, SX125, SM 610, Vitpilen G1/G2).

- Every term is a per-engine cal field. `engine.cal.rc = { key: value }` in bikes.js overrides `RC_DEFAULTS` in model.js key by key. The defaults, their tags ([LIT] / [EST] / [CAL]) and ranges are documented next to each field in the code.
- The two-stroke engine (twostroke.js) never calls `PhysicalEngine.configure`, so `this.r4On` stays false. Its renders are byte-identical (sha-256 of the float output, A35 / APN 6 / D7, old vs new model.js + multicyl.js on the same twostroke.js).
- Results and evidence are in CALIBRATION.md §22.

### 23.1 Per-cycle combustion (problem 1)

`_rcDraw(i, x_r, ℓ, efi, rng)` runs once per cylinder per cycle at the spark. It writes four mean-preserving factors:
- kernel duration factor `exp(σ_k·x_k − σ_k²/2)`;
- main-burn factor with σ_b = burnSig·σ_k, correlated with the kernel draw by burnCorr;
- delivered-mixture factor `1 + σ_λ·x_λ`;
- spark-timing offset `ignSig·N(0,1)` (degrees).

The kernel σ follows Heywood ch. 9: σ_k = kerSig·(1 + kerLoad·(1 − ℓ)) + kerDil·max(0, x_r − 0.08).
- ℓ is the trapped fresh charge divided by the WOT charge. The scatter is large at idle and light load, and small at WOT.
- x_r is the residual fraction (FZ6: minus its xrOff).
- Both the turbulence and mixture draws are AR(1) across cycles (cycRho, lamRho): wall-film and puddle dynamics span cycles.

The delivered λ changes three things:
- the burnable fuel;
- the laminar flame speed, `S_L(φ)/S_L(φ₀)` with the Metghalchi–Keck shape, raised to −0.7 on the burn time;
- the unburnt fuel left in the pipe.

So the variation reaches the exhaust through the cylinder pressure at EVO, i.e. the blowdown pulse itself. It is not a gain applied after the fact.

The old σ (residual / lean law) now drives only the partial-burn and misfire laws.

**Driveline compliance (dlHz, dlZeta, dlJg).** In gear, the crank and gearbox inertia J·(1 + dlJg) is coupled to the reflected vehicle inertia through a torsional spring and damper (the motorcycle shuffle mode, 7 Hz, ζ 0.3). Above that mode each cycle's work changes that cycle's period. The rigid lumped inertia made the crank a flywheel of the whole bike. In follow mode the PLL now senses the vehicle side: sensing the crank's 720° mean through the spring made the loop self-oscillate (XR650R cruise jitDet 13 %).

**Valve-curtain jet (vjSt, vjQ, vjK).** The old Lighthill amplitude (K_VJ) is unchanged. It is now applied to an independent white stream (xorshift per source, not the shared 2^18 table) through a TPT state-variable band-pass at St·U/D_h, with D_h = 2 × lift. The band is retuned every 8 samples and normalised to unit variance (√(Q·fs/(π·f_c))). Each blowdown's hiss therefore sweeps down as the valve opens.

### 23.2 Structural modes from geometry (problem 2)

`_configureMech4` replaces the fixed head bank (2350 … 9400 Hz) and clutch bank (1180 … 3720 Hz), which had the same frequencies on every bike.

Head bank (≤ 24 modes):
- valve/cam cover plate (Leissa, simply supported Al plate a × b × coverT; an inline engine's cover spans its cylinders);
- head outer walls (headT);
- on air / air-oil cooled engines, 7 graded fins as cantilever strips (1st mode, plus the 2nd mode of the longest).

Clutch bank (≤ 16 modes): basket ring modes n = 3…8, each split ±3.5 % by the finger slots, plus clutch-cover plate modes.

Gains and damping:
- Gains are √(radiation efficiency) with σ = 1/(1 + (f_c/f)²).
- Loss factors η (etaCover / etaHead ×1.6 with water / etaFin / etaClutch) give −3 dB bandwidths of 40–200 Hz.
- Each bank is normalised to the old bank's energy per unit impulse Σg²τ (× headE / clutchE).
- A deterministic ±4 % scatter per mode, hashed from the bike id, models casting tolerance.

Result: wide fixed lines in the free idles, 6 → 0 at the DR650SE (eval_*.json `wideLines`).

### 23.3 Per-event mechanical detail (problems 3 + 4)

Every former one-sample excitation is now a half-sine contact pulse of the same area (`_p4`), written into a 1024-sample ring:
- valve lash take-up (lashTau 0.22 ms) and seating (seatTau 0.15 ms). The first values, 0.12 / 0.08 ms, raised the free-idle HF kurtosis of the DR650SE from 8.8 to 27 (7.5 clicks/s, artifact-detect D9). At 0.22 / 0.15 ms it is 9.7 (0.8 clicks/s), and a lash contact of a steel tappet on a cam lobe lasts 0.1–0.3 ms anyway (Hertz contact time at 0.1–0.3 m/s closing speed);
- piston slap (slapTau 0.6 ms);
- driveline rattle (rattleTau 0.3 ms: neutral rattle and in-gear rattle, both into their own clutch-basket ring);
- the afterfire structure kick (1 ms).

Each event has a log-normal level (mechSig).

Valves bounce at speed: a second seating 0.3–0.8 ms later, with probability bounce·(N/redline)⁴.

Piston slap:
- The arming angle after each side-thrust reversal scatters with slapDeg (secondary piston motion).
- With probability slap2, a weaker second contact follows 0.5–1.5 ms later.

Cam-chain noise is modulated by two terms:
- the chain tension over the cycle, i.e. Σ|cam torque| of every valve of every cylinder (`_chainTable`, depth chainMod), phase-locked to the valve events;
- a per-cycle slap level (chainSig).

In-gear driveline rattle (gearRattle) is the neutral-rattle law applied in gear. It acts when the transmitted torque is below 12 % of peak, between 900 and 3500 rpm.

### 23.4 Port volume velocity of cold gas (problem 7)

The port source term was ṁ/ρ_pipe, with ρ_pipe at the slow Tport. That makes a cold cut-cycle charge (≈ 450 K) radiate as if it were 900 K gas. Now the term is ṁ/ρ_gas, with T_g = T·(p_port/p)^0.25 (isentropic drop to the port).

It is normalised by its own flow-weighted mean over portTau = 2 s, so a firing engine keeps its calibrated level. A limiter or overrun cut shorter than portTau pushes its cold charge out as the small pumping pulse it is.

EFI engines cut fuel with the spark (`limCut`), so the cut cycle pumps out air only.

### 23.5 Tail-pipe jet (problem 5)

Lighthill u⁴ amplitude as before (jetK 0.4 relative to the old level: the old jet was the main reason the DR650SE cruise 2–4 / 4–8 kHz bands sat above the 0.2–2 kHz bands, inverted against the recordings). The spectrum is two cascaded TPT band-passes at St·u/D_out: Tam-like ±9 dB/oct octave-band skirts, St 0.2, Q 0.5.

**Plume memory (jetMem 8 ms for a 38 mm pipe, ∝ D).** The noise source is the turbulent plume 5–20 D downstream. It keeps a puff's turbulence for its convection time, so the jet power decays after each blow-down instead of being gated on and off at the firing rate. The plume builds up over jetAtk = 0.6 ms (∝ D, the time for the puff front to reach the source region) instead of following the outlet velocity sample by sample. Both time constants scale with the outlet diameter (× 38 mm / 2R). This is the main roughness fix: DR650SE cruise Rdw 2.08 → 0.94 (real 0.88).

### 23.6 Idle (problem 6)

The carburettor idle-air trim is now slow (idleTrim 0.12/s, was 1.5/s). An integral governor at 1.5/s hunted with ≈ 1.3 s swells. A carb idle is set by its screw; the wander comes from the combustion draws through the flywheel.
- `cal.abyp` of every carb / non-ISC engine was re-fitted so that the bypass alone (trim off) settles at the idle target: bisection over 2 seeds, `scripts/abypfit.mjs`.
- `cal.rc.idleRpm` overrides the specs idle (DR650SE: 1300, the OEM value).

EFI ISC (`cal.isc`): `kignD` is a new spark-lead gain. The default equals the old 0.05·kign, so behaviour is unchanged.

The FZ6 idle swell (±11 %, ≈ 2 s period) is an open-loop limit cycle of the 0-D model: with the ISC off and every random draw off it still oscillates (x_r 0.73–0.78, VE 0.10 at closed throttle, residual feedback through the next cycle's charge). No ISC gain set removes it (σ_rpm 3.7–7.7 %). The core reduces it (0.25 s σ 5.3 → 3.7 %) but it stays a pre-existing issue of the residual-gas model; see CALIBRATION.md §22.6.

### 23.7 Afterfire (problems 7 + 8)

The pocket burn is a Wiebe release (a = 5, m = 2) over a log-normal burn time (popMs 2 ms, popSig 0.5). The old shape was an instantaneous onset with a 0.6 ms decay, which the outlet's dQ/dt radiated as a one-sample spark.

**Post-oxidation (oxMs 50 ms).** Above 650 K the header's HC/CO store meets oxygen and burns slowly with no flame front. Only a sudden large slug (misfire, overrun) outruns it and reaches a poppable concentration. The ignition threshold is `popConc` (was a hard-coded 0.05).

**Cut cycles (problem 7).** Spark-cut cycles of carb engines still pump their fuel into the header (`limCut` '' resolves to 'ign' for carb engines, 'fuel' for EFI). With post-oxidation that unburnt slug mostly burns quietly in the hot header. Only above popConc does it pop, so the afterfire rate follows the slug size and the header temperature, not a per-cycle chance. EFI engines cut the injection, so a cut cycle radiates only the pumping pulse.

**Overrun crackle (problem 8).** On the overrun the closed-throttle mixture is rich and the misfire rate high, so slugs exceed popConc irregularly: SM 610 / NX650 / XR650L overrun pops arrive at irregular intervals (CV 0.3–1.0). Each pop is a band-limited pressure pulse from the Wiebe release (edge sharpness max|Δx|/rms 1.1 → 0.3 at the SM 610).

### 23.8 Parameter table (`cal.rc`, defaults in `RC_DEFAULTS`)

| group | fields (default) |
|---|---|
| combustion (1) | kerSig 0.06, kerLoad 0.8, kerDil 0.15, burnSig 0.55, burnCorr 0.6, cycRho 0.15, lamSig 0.025, lamSigEfi 0.012, lamRho 0.3, ignSig 0.3 ° |
| driveline | dlHz 7, dlZeta 0.3, dlJg 0.35 |
| valve jet | vjSt 0.2, vjQ 0.6, vjK 1 |
| tail-pipe jet (5) | jetSt 0.2, jetQ 0.5, jetMem 8 ms, jetAtk 0.6 ms, jetOrd 2, jetK 0.4 |
| structure (2) | coverT 3.0 mm, headT 6.5 mm, finT 2.2 mm, finL 0 (= from the bore), etaCover 0.05, etaHead 0.025, etaFin 0.02, basketR 0 (= from the bore), etaClutch 0.04, headE 1, clutchE 1 |
| contacts (3, 4) | seatTau 0.15 ms, lashTau 0.22 ms, slapTau 0.6 ms, mechSig 0.2, slapDeg 2 °, slap2 0.15, bounce 0.25, chainMod 0.8, chainSig 0.35, gearRattle 0.5, rattleTau 0.3 ms |
| idle (6) | idleRpm 0 (= specs idle), idleTrim 0.12 /s |
| cut / afterfire (7, 8) | portRho 1, portTau 2 s, limCut '' (= 'fuel' when EFI), oxMs 50 ms, popConc 0.05, popMs 2 ms, popSig 0.5 |

Per-bike overrides: DR650SE `{ idleRpm: 1300 }`, F 900 XR `{ kerSig: 0.09, kerDil: 0.8 }`, SX125 `{ kerSig: 0.09, kerDil: 0.6 }`.

### 23.9 Exhaust A/B swaps and MultiEngine N = 1 identity

**Ghost pipe.** During an A/B swap the outgoing system fades out over 0.12 s as a "ghost". It used to be driven by the cylinder's port mass flow as a forced source. That switched its port from pressure-coupled (the valve orifice) to flow-driven at the promotion. On some firing phases the forced flow pulled the old pipe's open end into −140 m/s inflow, and the open-end inflow non-linearity answered with a 30 Pa spike 2–3 ms after the swap.
- The ghost now keeps its own valve-orifice boundary to the same cylinder (its own Newton flow, `mdGhost` / `mdGh`). That flow does not act back on the cylinder, so the outgoing system simply continues as it was.
- The muffler-shell ring input (`pin − shellPrev`) is re-referenced when the can switches systems, because the switch is not a pressure step on the shell.
- With the smoother realism core the steady p99.9 sample jump is 3× lower, so these pre-existing transients became 10× outliers in engine-lab-test A3 / MC4. They are now 1.0–1.8×.

**MC0.** The valve-curtain band and the tail-jet band run only while their source is non-zero, in both classes. This keeps MultiEngine N = 1 identical to PhysicalEngine (−180…−213 dB) and saves CPU.
