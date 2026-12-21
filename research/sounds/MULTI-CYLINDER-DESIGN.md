# MULTI-CYLINDER-DESIGN: extending the physical engine-sound simulator from singles to twins and fours

Status: design, 2026-12-17 (task `multicyl-sound`). This is a design document. **No file under `src/` or
`tools/asset-pipeline/` was changed**; the implementation was read only.

## Contents
- Inputs read
- New files from this task
- Tags
- §0 Executive summary
- §1 The four bikes: what is known
- §2 What the current code does, and what blocks more than one cylinder
- §3 Cylinder bank: N cylinders on one crank
- §4 Firing interval and timbre
- §5 Exhaust as a waveguide graph: header merges and collectors
- §6 Intake graph
- §7 Mechanical layers per bike
- §8 Listener and sources
- §9 CPU budget in the AudioWorklet
- §10 Per-bike configuration and aftermarket exhausts
- §11 Calibration and validation plan
- §12 Data-contract proposals
- §13 Gaps, risks, paid options
- §14 Sources

**Inputs read:**
- Simulator code:
  - `src/audio/physical/model.js` (1447 lines)
  - `src/audio/physical/engine.worklet.js`, `index.js`, `config.js`, `bikes.js`
  - `src/audio/exhausts.js`
- Simulator design and calibration: `research/sounds/SYNTH-DESIGN.md`, `CALIBRATION.md`, `EXHAUSTS.md`, `RECORDINGS.md`
- Per-bike research written today by the bike agents:
  - `research/bmw-f900xr/{service-data.json, MODELING-SHEET.md, references/sound/*.json}`
  - `research/yamaha-fz6-fazer/{service-data.json, MODELING-SHEET.md, fiche/…_0014_EXHAUST.gif, pages/…p-222.png}`
  - `research/aprilia-sx125/sound.json`
  - `research/husqvarna-sm610ie/sound-exhaust.json`

**New files from this task:**
- `research/sounds/MULTI-CYLINDER-DESIGN.md` (this file)
- `research/sounds/RECORDINGS-FRIENDS.md` and `RECORDINGS-FRIENDS.json` (36 recordings)
- `research/sounds/analysis/friends/*.orders.json`: 9 recordings, 14 segments
- `research/sounds/scripts/{orders_multicyl.py, scan_segments.py, peaks_segment.py}`
- `research/sounds/synth-prototype/multicyl.mjs` and `multicyl-results.json`: the scratch waveguide-graph prototype
  (§5.9)
- Downloads in `research/sounds/raw/friends/` (gitignored)

**Tags**, as in `research/INDEX.md`: `oem-manual`, `oem-brochure`, `aftermarket-spec`, `derived`, `estimated` (EST,
always with ±), and CAL (to be calibrated). "Measured" means measured in this task on a freely licensed recording or in
the prototype.

---

## 0. Executive summary

| Decision | Choice | Why |
|---|---|---|
| Cylinders | **N copies of the existing 0-D cylinder** (first law, compressible valve flow, Wiebe with CCV, Woschni, residuals). Stored as struct-of-arrays (one `Float64Array` per field, indexed by cylinder) on **one crank**: θᵢ = θ − φᵢ, with φ taken from the firing table. Kinematics and lift tables are shared. | The single-cylinder core is calibrated (CALIBRATION.md). Copying it per cylinder keeps all that physics, and each extra cylinder costs about 0.3 µs/sample. |
| Firing | Per bike, a list of firing-TDC angles in the 720° cycle (all `oem-manual` / `oem-brochure`). FZ6: 1-2-4-3 at 0/180/360/540. F 900: 270/450, which cylinder fires first is not published. Plus static per-cylinder trims (VE, AFR, ignition) and independent per-cylinder CCV. | The firing comb sets the basic timbre. The **sub-firing orders that make a real engine sound real** come from per-cylinder and per-branch differences, measured here at −13 to −24 dB for stock inline-4 idles (§4). |
| Exhaust | Replace the linear `Chain` with a **waveguide graph**: segments, N-port Kelly-Lochbaum nodes with per-branch Borda–Carnot secant losses, lumped volume nodes, catalyst two-ports, valve ports (one Newton per port, unchanged), and several radiating outlets. | 4-2-1 headers, 2-into-1 merges, balance pipes and twin outlets need branching. The prototype N-port node reproduces the analytic Y reflection exactly (−0.33). The graph costs ≈ 31 ns per segment per sample in the prototype. |
| Intake | The same graph: per-cylinder runner and throttle body (orifice), then a shared airbox volume node, then 1–2 snorkels. | The F 900 has 2 × 48 mm throttle bodies and 2 snorkels; the FZ6 has 4 × 36 mm bodies with a down-draft airbox. |
| Crank | One ODE: J·dω/dt = Σᵢ(T_gas,i + T_inert,i) − T_fric − T_pll − T_load. Balance shafts are inertia only. The PLL is unchanged. | The torque pulsations follow from the firing table. A flat-plane four's 2nd-order inertia torque emerges by itself. |
| Mechanical | Shared modal banks, excited by per-cylinder events: valve seating, slap and combustion roughness per cylinder. Primary whine uses the real tooth counts (FZ6 drive gear 44 T, `oem-manual`). | Event-driven, as now. More events per cycle give a denser texture, which is right for a four. |
| CPU | Estimates at 48 kHz on one Ryzen 7 3800X core (Node), tier "high": F 900 ≈ 9 %, FZ6 ≈ 15 %, SX 125 ≈ 7 %, SM 610 ≈ 8 %. For weak devices there is a new **"phase-cloned cylinders"** tier (1 or 2 physical cylinders; the others replay their port flow with a phase delay). | Measured: today's single uses 6.6–9.1 % of a core. Four naive independent engines would cost 27–42 % (§9.1), so the parts must be shared. |
| Calibration | Shippable proxies (RECORDINGS-FRIENDS.md). Targets measured here: stock inline-4 sub-firing/firing energy −13…−24 dB at idle and −11…−12 dB at cruise. The k ≡ 2 (mod 4) orders dominate the sub-firing set. A 270° twin's odd/even ratio is −9…+5 dB, against −24…−26 dB for a 360° twin. | There are no exact-model recordings. These ratios are layout properties, so proxies of the same layout are valid targets for them. |

---

## 1. The four bikes: what is known (engine data for sound)

Every value comes from the bike agents' files (sources listed in §14), with the tag shown. Derived values are computed
here.

| Parameter | BMW F 900 XR (0K21/0R01) | Yamaha FZ6 Fazer S1 (5VX) | Aprilia SX 125 4T (E4/E5) | Husqvarna SM 610 i.e. (2007–09) |
|---|---|---|---|---|
| Layout | inline (parallel) twin, DOHC 8V, liquid-cooled, dry sump (`oem-manual` RM) | inline-4, DOHC 16V, liquid-cooled (`oem-manual` SM) | single, DOHC 4V, liquid-cooled (sound.json) | single, SOHC 4V, chain, rockers, liquid-cooled (`oem-manual` WM A.4) |
| Bore × stroke | 86 × 77 mm (`oem-manual`) | 65.5 × 44.5 mm (`oem-manual`) | 58 × 47 mm (sound.json) | 98 × 76.4 mm (`oem-manual`) |
| V_d per cyl / V_c | 447.3 / 37.0 cc (derived, CR 13.1) | 149.9 / 13.39 cc (derived, CR 12.2) | 124.2 / 11.3 cc (derived, CR 12.0 ±0.5) | 576.3 / 57.6 cc (derived, CR 11.0) |
| Crank / firing | 90° crankpin offset, **firing 270/450** (`oem-brochure` PK2019 p.4/10). Which cylinder fires first: **not published** | flat-plane, **1-2-4-3 at 180° even** (`oem-manual` SM p.89, 3-12) | 720° | 720° |
| Balance | two counterbalance shafts, front and rear of the crank (`oem-brochure`) | none (flat-plane four) | one gear-driven balancer (SSM) | one gear-driven balancer (WM) |
| Valves IN / EX | 2 × 33.5 / 2 × 27.2 mm (`oem-brochure` PK2019; 27.3 in PK2024) | 2 × 25.0 / 2 × 22.0 mm (`oem-manual`) | not published (EST 2 × 22 / 2 × 19 ±2, CAL) | not published (EST 2 × 38 / 2 × 32 ±3) |
| Lift / timing | not published (EST; 2025 exhaust camshaft P/N changed) | lobe lift ≈ 7.5 mm (derived); timing EST 30/60/55/20 ±10° | lobe heights only (E4 IN 31.488 / EX 30.864 mm); timing not published | lobe heights 33.41 / 33.198 mm; timing not published |
| Throttle | 2 × 48 mm ride-by-wire (`oem-brochure`) | 2 × Mikuni 36EIDW dual = 4 × 36 mm (`oem-manual`) | 1 × 32 mm Marelli (sound.json) | 1 × 42 mm Mikuni EFI (`oem-brochure`) |
| Idle | 1250 ±50 rpm (`oem-manual`) | 1250–1350 (`oem-manual`) | 1900 ±100 (SSM CHAR-12) | 1600 (`oem-manual` WM D.8) |
| Max rpm | 9000 (2020–24), 9250 (2025+) (`oem-manual`) | red zone from 14,000; limiter not published (EST 14,000–14,500) | not published; rated power at 10,700 (E4) / 10,000 (E5) | tachometer full-scale warning ≈ 8250 (`oem-manual` WM M.34) |
| Power / torque | 77 kW @ 8500, 92 Nm @ 6500 (EU 0K21, `oem-manual`) | 72 kW @ 12,000, 63.1 Nm @ 10,000 (`oem-brochure`) | (E4) rated at 10,700 / torque 8000 | 39 kW (full version, `oem-manual`); no curve |
| Primary | 1.821 (`oem-manual`); tooth counts not found | 86/44 (`oem-manual`) → drive gear 44 T | 29/69 (secondary source, unverified) | 32/75 (`oem-manual`) |
| Firing frequency idle → max | cycle 10.4 → 75 Hz. Firings are uneven: gaps 36/60 ms at idle, 5.0/8.3 ms at 9000 | 43.3 → 466.7 Hz (rpm/30) | 15.8 → 89 Hz | 13.3 → 68.8 Hz |
| Mean piston speed at max | 23.1 m/s (derived) | 20.8 m/s at 14,000 (derived) | 16.8 m/s at 10,700 (derived) | 21.0 m/s at 8250 (derived) |
| Stock exhaust | 2 headers (EST 42 OD × 650 mm) → under-engine pre-silencer + 3-way cat box (255 mm) → link → underfloor RH silencer (510 × ~140 eq., outlet ~50 mm); stainless; 6.8 kg (EST/photo, fiche 18_1765) | 4-into-2-into-1 header 5VX-14602-00 with a No.2–No.3 balance pipe; **pairing not stated**; catalyst in the rising pipe 5VX-14740-00 (visible in fiche FIG 12 ref 6); underseat shell muffler 5VX-14710-00 with **two outlet stubs** (`oem-manual` fiche; geometry EST) | 1-into-1: header → catalytic collector 2B004713 (E4) → upswept RH silencer 615 mm (E5, photo ±40) | **2 exhaust ports** → LH 8000A5251 + RH 8000A5252 headers → Y pipe 8000A7907 (O2 boss) → single high silencer with catalyst, **left side** (`oem-manual` fiche/WM); can 515 × 120 (photo ±25) |
| Stock noise | 92 dB(A) stationary (secondary database, unverified) | not found | 88 dB @ 5000 (E5 type KT), 85 @ 5350 (E4 KX1), 86 @ 5250 (E5+ XS) (RDW) | not found |

What none of the public documents give: valve timing (all four), rod length (BMW, FZ6 EST 88 ±6, SX, SM), header
diameters and lengths (all EST from photos), silencer internals, airbox volumes, and the FZ6 4→2 pairing.

---

## 2. What the current code does, and what blocks more than one cylinder

Read from `src/audio/physical/model.js`, `exhausts.js` and `bikes.js`:

1. **The cylinder is scalar state on `PhysicalEngine`**: `this.p, this.T, this.m, this.mb, this.burning, this.thB0,
   this.Qcyc, this.mdEx[], this.mdIn …`. `_step()` is one large function: kinematics, ports, Wiebe, Woschni, first law,
   afterfire, networks, crank, events, mechanical, listener. A boxed-return workaround (`OF[0]`) exists because
   TurboFan does not inline into it.
2. **Exhaust = up to two linear `Chain`s** (port → … → open end), `MAXSEG = 16`, `CAP = 1024`. Junctions are 2-port
   only (KL with Borda–Carnot, orifice, screen, volume shunt).
   - Two ports of one cylinder (XR650R/XR650L/XT600) are lumped into **one duct of doubled area**
     (`exhausts.js` `mkHeader`: `hdrID·√2`).
   - The NX650 runs two independent chains with `share = 0.5`.
3. **Intake = one `Chain`**: runner → throttle orifice → boot/filter → airbox volume → snorkel → mouth.
4. **Crank**: one ODE with `T_gas = (p − p_atm)·dV/dθ` for the single cylinder and the inertia from the table `accT`.
   The PLL uses a 720-bin moving average.
5. **Events**: spark, IVC, EVO and cycle end are detected on the one θ.
6. **Listener**: `NSRC = 4` sources: exhaust A, exhaust B, intake mouth, engine.
7. **Visualisation**: `CYCLE_LEN = 16 + 720·6` (one cylinder). FRAME holds `NPTS = 96` points per exhaust path.

**Blockers for N cylinders**, in order of effort:
- (a) cylinder state and events per cylinder;
- (b) a branching exhaust and intake (graph);
- (c) per-port gas temperature and mean flow that mix at the merges;
- (d) per-branch afterfire parcels;
- (e) viz blocks per cylinder and per path;
- (f) CPU (§9).

Nothing in the thermodynamics itself has to change.

---

## 3. Cylinder bank: N cylinders on one crank

### 3.1 State layout (struct of arrays)
For each cylinder i = 0…N−1 (N ≤ 4; size the arrays for 4, or 6 if triples and sixes are wanted later):
```
Float64Array(N) each: p, T, m, mb, mu0, V, xb, xbPrev, Qcyc, thB0, dthB, complete, hW, p_ivc, T_ivc, V_ivc,
                      mdIn, mbRunner, pmaxC, thpC, work, egtNum, egtDen, Fpipe(branch), Opipe(branch)
Uint8Array(N):        burning, limitCutNow
Float64Array(N*P):    mdEx per port (P = exhaust ports per cylinder: 1 for FZ6/F 900/SX 125, 2 for SM 610)
static per cylinder:  phase φᵢ (deg), trimVE, trimAFR, trimIgn (deg), trimBurn, ccvSeed
```
- Kinematics (`Vt`, `dVt`, `accT`) and lift tables (`LexT`, `LinT`) are **shared**. They are read at
  `degᵢ = (θ − φᵢ) mod 720`. The tables use no extra memory and the reads cost 4 interpolations per cylinder per
  sample.
- **Do not grow `_step()` further.** Split it into `_cylinders(dt)`, a tight loop over i with all locals as numbers and
  `OF[]`-style outputs, and `_networks()`, `_crank()`, `_mech()`, `_listener()`. Each must stay small enough for
  TurboFan to optimise; the hot loop must be monomorphic over typed arrays.

### 3.2 Phase (firing) table
| Bike | φ (deg of each cylinder's firing TDC in the 720° cycle) | Source |
|---|---|---|
| F 900 XR | A = 0, B = 270 (then A again at 720, i.e. 450 after B). A = left or right? **not published**; default A = left, with a UI/CAL toggle | `oem-brochure` PK2019 "ignition distance of 270/450" + "90 degree offset crankpins" |
| FZ6 | #1 = 0, #2 = 180, #4 = 360, #3 = 540 (cylinders numbered from the left) | `oem-manual` SM p.89 (3-12), verified on the page image by the bike agent |
| SX 125, SM 610 | 0 | single |

Contrast presets for the lab only: 360° twin (0/360), 180° twin (0/180), crossplane four (0/180/450/630 type), boxer.
They show what the firing table does.

### 3.3 Per-sample loop (allocation-free)
```
θ, ω (crank)                                         ← one ODE (§3.5)
for each cylinder i:
   degᵢ = (θ − φᵢ) mod 720;  V, dV/dθ, accel, Lin, Lex from the shared tables at degᵢ (+ decomp bump if any)
   for each exhaust port j of i:  Newton on p_port = p_atm + 2p⁻ + Z₀·ṁ/ρ   (exactly the current code, port segment of the graph)
   intake port:                   Newton (current code), port segment = cylinder i's runner in the intake graph
   Wiebe, Woschni (every 4th sample, staggered: cylinder i on samples ≡ i mod 4), blow-by, first law, composition
   overlap short-circuit → branch parcel store of the port's graph branch
exhaust graph step, intake graph step (§5, §6)
crank torque Σᵢ, events per cylinder (spark/IVC/EVO/cycle end at degᵢ), mechanical events per cylinder
```
Staggering the Woschni update (cylinder i on samples where `sampleIndex & 3 == i`) spreads the `pow()` calls evenly
across samples.

### 3.4 Per-cylinder variation (this is what gives realism)
- **CCV**: one independent draw per cylinder per cycle, at that cylinder's spark (ignition delay, burn duration, η).
  Use the existing σ values (idle 0.10–0.20, WOT 0.02–0.05).
- **Static trims, a new CAL table** (EST until calibrated):
  - VE ±2–4 % (runner and port differences)
  - AFR ±0.2–0.4 (injector flow tolerance; the FZ6 uses group injection, `oem-manual`)
  - ignition ±0.5–1°
  - burn rate ±3 %

  Seeded per bike, so the same bike always sounds the same. A configurator "engine health" knob scales them: a
  mis-synchronised throttle body or one worn valve gives a lumpy, uneven four.
- **Why this matters, measured.** With random CCV only (σ = 3 %) and perfectly symmetric pipes, the prototype's flat-plane
  four has non-firing orders at −38 dB. The real stock inline-4 idles measured −13 to −24 dB (§4.3). Random CCV alone
  predicts about σ²/N, i.e. −32 dB for σ = 5 %, N = 4. **Static path and cylinder differences are therefore
  required**, and the geometry should supply most of them (§4.3).

### 3.5 Crank dynamics
```
J·dω/dt = Σᵢ [ (pᵢ − p_cc)·dV/dθ(degᵢ) − m_rec·ω²·acc(degᵢ)·dV/dθ(degᵢ)/A_p ] − T_fric − T_load + T_start + T_pll
```
- **J**: crank + clutch + primary (+ balance shafts). EST:
  - F 900: 0.025 ±40 % (two balance shafts add about 10–15 %)
  - FZ6: 0.010 ±40 % (bike-agent EST)
  - SX 125: 0.004 ±50 %
  - SM 610: 0.022 ±40 %
- **m_rec per cylinder** EST: F 900 0.45, FZ6 0.22 (bike agent), SX 125 0.13, SM 610 0.60 kg (±25 %).
- The FMEP (Chen-Flynn) uses the total swept volume; FMEP0 is CAL per bike. High-revving fours have higher friction,
  CAL against the published power.
- **Emergent behaviour, to check in the tests:**
  - The flat-plane four's 2nd-order inertia torques add (all four sin 2θ terms are in phase). At 14,000 rpm,
    m_rec = 0.22 kg, r = 22.25 mm: about ½·m·r²·ω² ≈ 117 Nm per cylinder, ≈ 470 Nm summed (EST). This is the source of
    a flat-plane four's 2nd-order speed ripple (Δω/ω ≈ ±1 % at J = 0.010).
  - The 270° twin's uneven gas torque gives a "loping" crank speed. The idle speed wobble at the cycle (½-order)
    frequency is audible through the mechanical layer and the slap timing.
- The PLL is unchanged (720° cycle mean). Kick and decompressor: only the singles. The SM 610 decompressor type is
  **not found**; use auto, EST.

### 3.6 Numerical checks for small and fast cylinders
| Check | F 900 | FZ6 @ 14,000 | SX 125 @ 10,700 | SM 610 @ 8250 |
|---|---|---|---|---|
| Crank ° per sample at 48 kHz | 1.13 @ 9000 | **1.75** | 1.34 | 1.03 |
| Samples per 720° cycle | 640 | **411** | 538 | 698 |
| Overlap τ = V_c/(A_eff·c) at 1 mm lift (EST A_eff) | ≈ 0.49 ms ≈ 24 samples | ≈ 0.27 ms ≈ 13 samples | ≈ 0.25 ms (valves EST) | ≈ 0.4 ms |
| dt/τ (explicit Euler; stable < 2, accurate < 0.2) | 0.04 | 0.08 | 0.08 | 0.05 |
| Knock mode 1.84·c_b/(πB), c_b ≈ 950 m/s | 6.5 kHz | 8.5 kHz | 9.6 kHz | 5.7 kHz |
| Exhaust primary quarter-wave c/4L (c ≈ 550 m/s) | 650 mm → 210 Hz | 450 mm → 305 Hz | header EST 0.9 m → 150 Hz | 0.40 m each + link → 340 Hz / system ~120 Hz |

- The explicit per-sample step stays accurate for all four bikes. The 0.5° tables are never under-sampled.
- The FZ6 at 14,000 rpm has a 180° firing interval of 103 samples and a Wiebe burn of about 40° ≈ 23 samples. That is
  enough, but keep the **optional 2× cylinder sub-step around gas-exchange TDC** from SYNTH-DESIGN §17.1 enabled
  automatically when V_c < 20 cc and rpm > 9000 (FZ6, SX 125). It costs about +10 % of the cylinder cost.
- Valve-tick ringing, piston slap and the knock band move up with the smaller bores (above). The block and head modal
  banks scale with 100 mm/bore already (CALIBRATION.md §7.2 #6). That rule should also apply to the head bank.

---

## 4. Firing interval and timbre

### 4.1 The comb
For a linear pipe system and identical cylinders, the outlet spectrum at cycle harmonic k (k·f_cycle, f_cycle = rpm/120;
**engine order = k/2**) is
```
P(k) = H(k)·S(k)·C(k),     C(k) = | Σᵢ aᵢ·e^{−j·k·2π·φᵢ/720} |
```
- S is the single-pulse spectrum (blowdown shape).
- H is the path transfer function. It is the same for all cylinders only if the paths are equal.
- aᵢ is the per-cylinder strength.

Ideal |C(k)| for equal aᵢ (k = 1…8; computed, also printed in `multicyl-results.json`):

| Layout | k1 | k2 | k3 | k4 | k5 | k6 | k7 | k8 | Character |
|---|---|---|---|---|---|---|---|---|---|
| Single | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | every half-order: "thump" at rpm/120 |
| **270/450 twin (F 900)** | 0.77 | 1.41 | 1.85 | **0** | 1.85 | 1.41 | 0.77 | 2 | half-orders strong, the 2nd order (k4) cancels: "V-twin-like" lope |
| 360° twin (F 800 GS) | 0 | 2 | 0 | 2 | 0 | 2 | 0 | 2 | only whole orders: smooth "single at twice the speed" |
| 180° twin (Versys/ER-6) | 1.41 | **0** | 1.41 | 2 | 1.41 | 0 | 1.41 | 2 | uneven 180/540 burble |
| **Flat-plane four 1-2-4-3 (FZ6)** | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 4 | only k = 4m: firing frequency rpm/30, the "howl" |

- For the F 900 this matches BMW's own wording: "a particularly powerful, emotional sound – similar to that of a
  90-degree V2 engine" (`oem-brochure` PK2019).
- Inside the FZ6's 4-2-1 header, each secondary pipe sees only two cylinders. If the pairs are 1+4 and 2+3 (360° apart),
  each secondary carries an even 360° pulse train (the C of a 360° twin, k even). If the pairs are 1+2 and 3+4 (180°
  apart), each secondary carries the C of a 180° twin. The pairing is therefore audible at the merge, and through any
  asymmetry also at the outlet (§4.3).

### 4.2 What the pipes add (prototype, `synth-prototype/multicyl.mjs`)
Parametric blowdown pulses with σ = 3 % CCV drive the waveguide graphs (geometry EST from the bike files). Cycle
harmonics are measured at the outlet (dB re strongest):

| Case | k1…k8 (dB) | non-firing / firing energy |
|---|---|---|
| F 900 270/450, equal headers, 1250 rpm | −22.8 −14.3 −16.9 −31.5 −3.5 −2.1 −15.3 −5.5 | odd/even **+2.0 dB** |
| Same pipes, 360° crank | −71 −13.3 −74 −18.7 −59 0 −62 −6.3 | −54.9 dB |
| Same pipes, 180° crank | −16.2 **−53.3** −18.1 −14.1 −3.9 −18.4 −7.6 −5.1 | +3.5 dB |
| FZ6 4-2-1, 1+4/2+3, symmetric, 1300 rpm | k4 −8.6, k8 0, k12 −9.3, others ≤ −38 | **−38.2 dB** |
| FZ6 1+4/2+3, primaries 2/3 ±4 %, one secondary +4 % | others ≤ −36.7 | −34.1 dB |
| FZ6 **1+2/3+4**, same asymmetry | k6 −27.5, **k10 −12.0**, k14 −27 | **−12.6 dB** |
| FZ6 1+4/2+3 ±4 % + 2–3 balance pipe | k10 −25.3 | −25.7 dB |
| FZ6 4-into-1 ±4 % | | −35.8 dB |
| FZ6 1+4/2+3 ±4 % at 12,000 rpm | | −10.6 dB (pipe resonances shape everything) |

The pipe resonances rearrange the comb's envelope (the F 900's strongest harmonics at idle are k5, k6 and k8, not the
ideal k3/k5). Only the **zeros** of the comb survive whatever pipes are fitted: k4 for 270°, odd k for 360°, k ≡ 2 (mod 4)
for 180°, and k ≠ 4m for the flat four. The zeros are filled only by cylinder or path asymmetry.

### 4.3 Measured on recordings (RECORDINGS-FRIENDS.md, `analysis/friends/`)
| Recording | rpm | non-firing / firing | strongest non-firing |
|---|---|---|---|
| ZX-6R stock idle (fs-211668) | 1144 | −13.3 dB | k14 −11.7, k6 −17.1 (k ≡ 2 mod 4) |
| R6 fast idle (fs-855305) | 1514 / 1586 | −16.8 / −18.3 dB | k14 −18.4…−18.7, k8/k12 firing |
| R6 cruise (fs-855305) | 4471 / 4966 | −12.3 / −10.7 dB | k6 −12.5…−13.6, k10 −15…−20 |
| Bandit 1250 idle (fs-211667) | 1168 | −23.8 dB | k6 −23.9 |
| Bandit 650 + LeoVince idle (fs-734195) | 1404 | −15.5 dB | k9 −20.6, k5 −22.2 |
| ZX-6R + Lextek slip-on, close (Commons) | 1306 / 1658 | **−3.0 / −6.2 dB** | k5, k6, k12 |
| Continental GT 650, 270° (fs-825379) | 1469 | odd/even −2.9 dB | k5 −3.6, k7 −6.8 |
| F 800 GS, 360° (bike agent) | ~1380–2300 | −24 to −26 dB | – |

Conclusions for the model:
1. **The k ≡ 2 (mod 4) orders (engine orders 3, 5, 7) dominate the stock inline-4's sub-firing content.** That is a
   half-cycle asymmetry: the two "360° groups" (1+4 versus 2+3) differ, which a 4-2-1 header with unequal branches
   produces. In the prototype, a symmetric 1+4/2+3 header gives too little (−34…−38 dB). The 1+2/3+4 pairing, or a
   branch-length difference, gives the right order of magnitude (−12.6 dB).
   - **The FZ6's real pairing therefore matters for its sound.** It is not stated in any document (bike agent), and
     the fiche drawing (FIG 12) is not legible enough to trace it.
   - Default: 1+4 / 2+3 with real branch-length asymmetry from the 3D exhaust model (`exhaustPaths`, SYNTH-DESIGN §5.1).
   - Then CAL the static trims (§3.4) to land in the −13…−24 dB idle and −11…−12 dB cruise windows.
2. **Aftermarket cans raise the sub-firing orders** (−3…−6 dB close to the Lextek can, against −13 dB stock). A
   straight-through can removes the large mixing volume of the stock box and the cat, so the per-cylinder pulse
   differences survive. The graph reproduces this by itself: no shell volume node, no catalyst. Use this as validation
   check M8 (§11).
3. **The 270° twin must keep the k4 zero, and the half-orders must be within a few dB of the whole orders.** Target: odd
   /even −9…+5 dB at idle (five recordings). The F 900-like pipes give +2.0 dB in the prototype.

### 4.4 How each bike should sound (checklist for listening tests)
- **F 900 XR**:
  - A loping, uneven "potato-potato" idle at 10.4 Hz cycle rate, with the 36 ms / 60 ms gap pattern audible.
  - Deep for its size: the half-orders sit below the firing rate.
  - Rises to a hard-edged twin bark at 6–9k.
  - The under-engine pre-silencer/cat box plus the short underfloor can sounds quiet-ish stock. The Akrapovič/SC/Mivv
    cans open up the half-orders and the rasp.
- **FZ6**:
  - Smooth idle at a 43 Hz firing rate, with faint 3rd/5th/7th-order "lumpiness".
  - Turns into a rising howl dominated by the firing frequency (333 Hz at 10,000, 400 Hz at 12,000, 467 Hz at 14,000).
  - Strong intake honk at rider POV (down-draft airbox at the knees).
  - Primary gear whine at 44 × crank Hz (≈ 10.3 kHz at 14,000, faint).
  - Twin-outlet underseat box. Aftermarket twin cans keep the "two outlets" layout.
- **SX 125**:
  - Busy, high-pitched single: 15.8 Hz idle thump, 4-valve DOHC tick.
  - Rated power at 10–10.7k gives an 83–89 Hz fundamental with strong harmonics. Cat in the collector, stock can quiet
    (85–88 dB stationary, RDW).
- **SM 610**:
  - Big, raw supermoto single at a 13.3 Hz idle cycle (1600 rpm).
  - Two exhaust ports merging in the Y pipe give a slight comb from unequal LH/RH header lengths.
  - Cat in the silencer (Euro 3). The OEM "FULL POWER" silencer and GPR cans remove the cat and open it up.

---

## 5. Exhaust as a waveguide graph: header merges and collectors

### 5.1 Data model (compiled on the main thread, flat typed arrays in the worklet)
```
segments[s]: L, d (or d_in→d_out stepped cone), role, T-zone, loss (Kirchhoff + lining, as ductLoss()), x0 along each path
nodes[n]:   type ∈ {KL, VOLUME(V, rz), } , ends: list of (segment s, end ∈ {start,end})   (degree 2…6)
twoports[t]: between two segment ends: ORIFICE(d, Cd, L) | SCREEN(open, area) | CATALYST(see 5.5)
ports[p]:   cylinder i, valve set (exhaust), segment s (start), share of the valve area (1/nPortsOfCylinder)
outlets[o]: segment s (end), outlet Ø, position, direction → listener source index
branches:   for each port, the ordered list of segments to the outlet(s) (viz paths, temperature, afterfire)
```
- The current `Chain` is the special case "nodes of degree 2 along a line". **The existing junction code (KL with
  Borda–Carnot secant loss, orifice with inertance, screen, volume shunt) is reused unchanged as two-ports**.
- Only the N-port node and the multi-outlet bookkeeping are new.
- **Compile-time rules:**
  - Each segment must be ≥ 1 sample long at the hottest c (≈ 14 mm at 48 kHz). Shorter features (collector throats,
    slip joints) are lumped into the node.
  - Total segments ≤ 48 (exhaust) + 16 (intake).
  - Delay capacity 1024 samples per line (7 m of hot pipe at 48 kHz) as now.
  - Memory: 64 segments × 2 lines × 1024 × 8 B ≈ 1.0 MB, allocated once.

### 5.2 N-port junction with per-branch losses
For branches i = 1…N meeting at a node, each with incoming wave aᵢ, impedance Zᵢ = ρᵢcᵢ/Aᵢ and a non-negative series
resistance Rᵢ:
```
Qᵢ = (2aᵢ − p_J)/(Zᵢ + Rᵢ)     (flow into the node),   Σ Qᵢ = 0
p_J = Σ 2aᵢ/(Zᵢ+Rᵢ)  /  Σ 1/(Zᵢ+Rᵢ),      outgoing bᵢ = aᵢ − Zᵢ·Qᵢ
Rᵢ = ½·ρᵢ·(sᵢ·|Qᵢ[n−1]|/Aᵢ + u₀)·Kᵢ(direction)/Aᵢ      (secant form of Δp = ½ρu|u|K, previous-sample flow)
```
- With Rᵢ = 0 this is exactly the Kelly-Lochbaum N-port, `p_J = 2ΣYᵢaᵢ/ΣYᵢ` (SYNTH-DESIGN §4.3).
- The prototype reproduces the equal-pipe Y reflection −1/3 to 4 decimals (`multicyl-results.json`:
  simulated −0.33, analytic −0.33 incl. 0.995² duct loss).
- Rᵢ ≥ 0, so the node can only dissipate. It is passive and unconditionally stable, as the existing 2-port code is.
- **Loss coefficients Kᵢ** are what make a merge more than an area change. Kᵢ depends on whether branch i is
  converging into the collector (outflow from that primary) or diverging (back-flow). Sources: Idelchik's junction
  tables; Blair's "pipe-junction" boundary conditions (paid book, §13).
  - Defaults (EST, CAL): converging branch K ≈ 0.3–0.6 for 15–30° merge angles; diverging (reverse) K ≈ 1.0.
  - The collector-side K comes from the area ratio, as in the current Borda–Carnot code.
  - Default merge angles are taken from the 3D model; else 20°.
- **What this captures and what it does not.** The cross-talk between cylinders through a merge is captured: each
  cylinder's pulse reaches the other ports and is reflected from a closed valve or helps scavenging during overlap,
  through the port Newton. This is the physics behind 4-2-1 pairing, and it changes VE per cylinder.
  - Not captured: the momentum "ejector" effect of a high-velocity jet entraining the other branches (a 2-D/3-D effect
    of tapered collectors).
  - An optional constant-pressure junction with momentum terms, as in 1-D engine codes, is a v2 research item. Expect
    that it matters only for tuned race headers.

### 5.3 Volume nodes (collector boxes, pre-silencers, airboxes, shell mufflers)
- A lumped compliance with N connections is the same formula with the capacitor memory term:
  `p_J = (p_J[n−1]·C/dt + Σ 2aᵢ/(Zᵢ+Rᵢ)) / (C/dt + Σ 1/(Zᵢ+Rᵢ))`, C = V/(ρc²). It is implicit and unconditionally
  stable (SYNTH-DESIGN §4.3).
- Use it for:
  - the F 900's under-engine **pre-silencer/catalyst box** (255 mm long, EST cross-section): two inlets, one outlet;
  - the FZ6's **underseat shell muffler**: one inlet, two outlets; split into 2–3 sub-volumes linked by tubes so its
    Helmholtz and cross-modes are not one lump;
  - airboxes.
- Above the first transverse mode of a box (f ≈ 1.84·c/(π·D)), use 2–3 parallel detuned paths (SYNTH-DESIGN §5.4a).

### 5.4 Header topologies for the four bikes (all lengths and diameters EST unless tagged)
```
F 900 XR (2-into-1, stock):
  port A ─ header A (0.65 m, Ø38 ID)┐
  port B ─ header B (0.65 m, Ø38 ID)┴─ VOLUME pre-silencer/cat box [CATALYST] ─ link (Ø47 ID) ─ underfloor can (reflective
                                        multi-chamber, ≈ 6 L) ─ tail Ø46 ─ outlet (RH, ahead of the rear axle)
FZ6 (4-into-2-into-1, stock):
  p1 ─ primary 1 (0.45, Ø29)┐                       (pairing NOT stated: default 1+4 / 2+3; option 1+2 / 3+4)
  p4 ─ primary 4 ───────────┴─ secondary A (0.25, Ø38)┐
  p2 ─ primary 2 ─┬─────────┐                         ├─ collector ─ catalyst pipe (≈1.0 m, Ø46) [CATALYST] ─ shell box
  p3 ─ primary 3 ─┼─────────┴─ secondary B ───────────┘                          (2–3 sub-volumes, 6–8 L) ─┬─ outlet A
                  └ balance pipe 2↔3 (bike agent: present; Ø/L EST 20 mm × 80 mm) ─┘                        └─ outlet B
SX 125 (1-into-1): port ─ header (EST 0.6 m, Ø28 ID) ─ catalytic collector [CATALYST] ─ link ─ RH upswept can (615 mm, E5) ─ outlet
SM 610 (2 ports of ONE cylinder): port L ─ LH header 8000A5251 ┐
                                   port R ─ RH header 8000A5252 ┴─ Y pipe 8000A7907 ─ silencer with catalyst (LEFT) ─ outlet
```
- **SM 610 and the old twin-port singles**: the graph lets the two ports of one cylinder be two real port segments
  (both Newton-coupled to the same p_cyl, solved in sequence with one extra iteration, as the code already does for
  `nEx`). This replaces today's "doubled-area duct" approximation in `exhausts.js`.
  - The XR650R/XR650L/XT600 get the same upgrade for free.
  - Unequal LH/RH lengths give the small comb SYNTH-DESIGN §5.5 predicted. The prototype's SM 610-like Y (0.40 / 0.42 m)
    is in `multicyl-results.json`.
- **Balance pipe**: two 3-port nodes on primaries 2 and 3, joined by a short segment. In the prototype it changes the
  sub-firing content by about 8 dB (−34.1 → −25.7). It should be modelled once its size is known.

### 5.5 Catalyst two-port (new; all four bikes have one)
A ceramic or metal monolith is an array of capillaries. Parameters:
- open frontal area φ ≈ 0.7–0.9;
- channel hydraulic diameter d_h ≈ 0.8–1.2 mm (200–400 cpsi);
- length L_c ≈ 50–120 mm;
- all EST: no OEM data.

Model:
```
R_cat = 32·μ(T)·L_c / (d_h²·φ·A_f)        (Poiseuille, linear; ≈ 0.5–2 kPa·s/m³·… CAL against the stock back-pressure)
M_cat = ρ·L_c / (φ·A_f)                     (inertance of the channel gas)
two-port:  Δp = R_cat·Q + M_cat·dQ/dt   (exactly the existing ORIFICE code path with a linear instead of quadratic resistance)
plus inlet/outlet cones = stepped segments (KL), and the can-around-the-brick as a short wide segment
```
- Acoustically, a catalyst is a mild broadband resistance plus a small expansion chamber. It damps the header standing
  waves and slightly lowers the sub-firing orders.
- A **"decat" link** (GPR A.76.DECAT for the SX 125, Mivv "C1" for the F 900, GPR mid-full for the SM 610) removes the
  catalyst element. On the real bikes this is louder and has more bark (sound.json note).
- Literature on monolith acoustics: Allam & Åbom (JSV 2005/2006, narrow porous channels); Selamet et al. (SAE papers
  on catalytic-converter transmission loss). Not accessed in this task; cited for the method only.

### 5.6 Temperatures and mean flow on a graph
- Per port: the cycle-mean outflow temperature of its cylinder (as now, per cylinder).
- Along a branch: `T(x) = T_amb + (T_port − T_amb)·e^{−x/L_T}` (as now).
- At a merge node: **mass-flow-weighted mixing**, `T_out = Σ ṁᵢ·Tᵢ / Σ ṁᵢ` (cycle means). Downstream segments
  continue from T_out. Evaluate at control rate in topological order (ports → outlets; the graph is a DAG for mean
  flow, balance pipes excluded).
- Catalyst light-off: the exothermic +50…+150 K on the downstream side is EST and optional.
- Mean flow ū per segment: from Σ of the upstream ports' cycle-mean ṁ. The convection-corrected delays
  N± = L·fs/(c ± ū) come from that.

### 5.7 Afterfire on a graph
- Each **branch** keeps its own fuel/O₂ parcel store, fed by its ports' overlap short-circuit, misfire and ignition-cut
  fuel.
- Parcels move to the downstream store at a merge node with the mean-flow transit time (L/ū per segment, control rate).
- Ignition is tested per store with the existing rule. The source is injected at the node or 35 % into the segment
  where the store lives.
- Extra inputs for EFI bikes:
  - **Overrun fuel cut** (assumed on all four ECUs, EST; no OEM statement found): far fewer stock pops.
  - **Air-induction system**: the FZ6 has an AIS block in the fiche (secondary air into the exhaust ports). It adds
    O₂ to the header stores, so pops appear when a lean or aftermarket setup leaves fuel.
  - **Limiter cut pattern**: per-cylinder ignition cut, sequential (EST) — fuel arrives in the stores with the firing
    order.

### 5.8 Exhaust swap and visualisation
- **Swap**: the existing ghost-crossfade (old network fed by the same port flows for 120 ms) generalises if both graphs
  are driven from the same per-port flows. Keep the "next" graph pre-warm.
- **Viz FRAME**: one pressure polyline per **branch**, port → outlet; shared downstream segments are sampled once and
  referenced. FZ6: 4 polylines × 64 points. F 900: 2 × 96.
- **CYCLE**: p_cyl[720] per cylinder (+ 2.9 kB per extra cylinder in Float32), so the PV loops of all cylinders can be
  overlaid.
- **STROBE**: all branches.

### 5.9 Prototype (scratch, `research/sounds/synth-prototype/multicyl.mjs`)
- A generic, allocation-free graph: segments, N-port KL nodes, ports with valve reflection, and radiating ends with
  the existing one-pole |R| model.
- Driven by parametric blowdown pulses per cylinder on a shared crank.
- Results (`multicyl-results.json`):
  - Y reflection exact.
  - Bounded output.
  - The fingerprints of §4.2.
  - Cost **≈ 31 ns per segment per sample** (6 → 32 segments: 187 → 994 ns/sample; 0.9 → 4.8 % of a core at 48 kHz; last run).
- It is not a cylinder model. Absolute levels and the pulse shape are arbitrary.

---

## 6. Intake graph
```
F 900:  cyl A port ─ runner A (manifold 11 00 8 569 335) ─ throttle A (48 mm butterfly, ORIFICE) ┐
        cyl B port ─ runner B ─────────────────────────── throttle B ────────────────────────────┴─ VOLUME airbox (V not
        published, EST 8 ±3 L) ─┬─ snorkel L ─ mouth L
                                └─ snorkel R ─ mouth R          (fiche 13_1962: two snorkels 13 71 8 558 947/948)
FZ6:    4 × (port ─ runner ─ 36 mm butterfly) ─ VOLUME down-draft airbox (EST 8 ±2 L) ─ snorkel ─ mouth (behind the head stock)
SX 125: port ─ runner ─ 32 mm throttle body ─ boot ─ VOLUME airbox ─ snorkel ─ mouth
SM 610: port ─ runner ─ 42 mm throttle body ─ boot ─ VOLUME airbox under the seat (foam filter 800092948) ─ snorkel ─ mouth
```
- **Butterfly area** (EFI, all four): A(α) = A_bore·(1 − cos α / cos α₀) + A_idle-bypass. The idle bypass or idle air
  control is CAL to hold the idle (as `abyp` today).
- **Ride-by-wire** (F 900, `oem-brochure`): the throttle-grip → butterfly map is unknown, so use linear + EST lag 30 ms.
  Ride modes may change it (EST).
- **No CV-slide lag and no accelerator pump** on these EFI bikes. Remove both for EFI configs.
- **Intake pulse rhythm** follows the same firing comb.
  - The F 900's two runners feed one airbox with 270/450-spaced suction pulses: an uneven intake "chuff".
  - The FZ6's four runners pull 180° apart: a smooth honk at the firing frequency, strongest at the rider. The
    rider-preset gain for the intake mouth should come from the airbox position. The FZ6 airbox sits under the tank,
    between the rider's knees.
- **Intake listener sources**: the F 900 needs two (L/R snorkel). See §8.

---

## 7. Mechanical layers per bike (event-driven, shared banks)
| Layer | F 900 | FZ6 | SX 125 | SM 610 |
|---|---|---|---|---|
| Valve-seating ticks | 8 valves, 2 events per valve-set per cylinder-cycle: opening (lash take-up) and closing (seating). Clearances **not public** (Scribd figures not used, bike agent) → EST | 16 valves, bucket tappets; clearance IN 0.13–0.20 / EX 0.23–0.30 (`oem-manual`) | DOHC buckets; clearance from SSM (bike file) | rockers with screw adjusters, 0.05 IN/EX (`oem-manual`): quiet when set |
| Piston slap | per cylinder, side-thrust reversals (existing K_SLAP), clearance by cooling type: liquid 30 µm EST | per cylinder; FZ6 piston-to-cylinder 0.0225 mm (`oem-manual`, unverified flag) | per cylinder | per cylinder; big bore, more slap |
| Primary whine | f = crank Hz × drive teeth; ratio 1.821, teeth **not found** (EST 28/51) | 44 T drive (86/44, `oem-manual`): 0.95 kHz at idle … 10.3 kHz at 14,000 | 29 T (29/69, unverified) | 32 T (32/75, `oem-manual`) |
| Balance shafts | 2 gear-driven shafts: an extra mesh at f = crank × (EST teeth); low level | – | 1 shaft | 1 shaft |
| Cam chain | toothed chain (`oem-brochure`) | chain | chain | chain |
| Block / head banks | modes × (100 mm/bore): 86 mm → ×1.16 | 65.5 mm → ×1.53 (head and block ring higher; liquid-cooled, damped) | ×1.72 | ×1.02 |

- Per-cylinder events go into the **shared** banks, which are sized as today (32 block, 6 head modes).
- Event count per cycle scales with N. The extra cost is negligible (an impulse add per event).
- The mechanical level per cylinder uses the existing calibration. A four at 1 m is louder mechanically than a single of
  the same total displacement only through more events: CAL against the inline-4 idle tilt (stock ZX-6R
  −27/−31/−35 dB and R6 −18/−22/−31 dB at 0.5–1/1–2/2–4 kHz re 60–200 Hz, measured; mic distances unknown).

---

## 8. Listener and sources
- Raise `NSRC` from 4 to **6**: exhaust outlet A, exhaust outlet B, intake mouth L, intake mouth R, engine block/head,
  primary/clutch side. The delay-line memory grows by 2 × 8192 floats.
- Positions:
  - **F 900**: outlet, from the calibrated side view `references/sideview-2025-P90579160-points.json` (end cap at
    x ≈ 0.040, y ≈ 0.411 m, RH). Snorkels L/R under the tank cover.
  - **FZ6**: two outlets under the tail (end cap ≈ x −0.249, y 0.887 m, PHOTO ±40 mm, sheet P14), ±0.06 m lateral, EST.
  - **SX 125**: outlet x −0.172, y 0.818 m (E5, photo ±40).
  - **SM 610**: silencer on the left (fiche/WM, high confidence). Outlet position from the side photo when the 3D model
    exists.
- When two outlets are a few cm apart (FZ6), their sum is nearly mono below 2 kHz. The comb filter between them above
  that is physical, and the existing `earHalf` logic keeps binaural playback.

---

## 9. CPU budget in the AudioWorklet

### 9.1 Measured today (Node 24, Ryzen 7 3800X, `bench_single.mjs` in the scratchpad, read-only import of `src/`)
| Configuration | ns per sample | share of one core at 48 kHz |
|---|---|---|
| XR650L, idle 1300 rpm | 1562 | 7.5 % |
| XR650L, 6000 rpm WOT | 1373 | 6.6 % |
| DR650SE, 6000 WOT | 1421 | 6.8 % |
| NX650 (two exhaust chains), 6000 WOT | 1898 | 9.1 % |
| 4 independent XR650L engines (naive "four") | 4 × 1427 | 27.4 % |
| 4 independent NX650 engines | 4 × 2185 | 42 % |

- From the NX650 − XR650L difference, one ≈ 11-segment `Chain` costs ≈ 0.5 µs/sample, i.e. **≈ 45 ns per segment** with
  the full loss, DC tracking and nonlinear junction code.
- The prototype's lean graph costs ≈ 31 ns per segment.
- Remainder for the cylinder, 2 ports, crank, mechanical banks, noise and listener: ≈ 0.55 µs. Of that, the cylinder +
  valve Newtons are estimated at ≈ 0.30 µs (the op counts in SYNTH-DESIGN §17.6 put ports + cylinder at about 40 % of
  the non-network work).
- The worklet measured 7.6–11.1 % of the block budget for the single (CALIBRATION.md §7), consistent with Node.

### 9.2 Estimates for the new bikes (tier "high")
| Bike | Cylinders × 0.30 µs (+ sub-step) | Exhaust graph | Intake graph | Mech + listener (6 sources) | Total | Share of core |
|---|---|---|---|---|---|---|
| F 900 XR | 2 × 0.30 = 0.60 | 14 seg × 45 = 0.63 | 7 × 45 = 0.32 | 0.30 | **≈ 1.85 µs** | **≈ 9 %** |
| FZ6 | 4 × 0.33 = 1.32 | 24 × 45 = 1.08 | 10 × 45 = 0.45 | 0.35 | **≈ 3.2 µs** | **≈ 15 %** |
| SX 125 | 0.33 | 9 × 45 = 0.41 | 6 × 45 = 0.27 | 0.25 | ≈ 1.3 µs | ≈ 6–7 % |
| SM 610 | 0.30 (2 port Newtons) | 10 × 45 = 0.45 | 0.27 | 0.25 | ≈ 1.3–1.6 µs | ≈ 7–8 % |

- All are within SYNTH-DESIGN's budget of 25 % on desktop.
- The FZ6 at 15 % does **not** fit the 40 % mobile budget at tier "low" if a mobile core is 3–4× slower.
- These are ±30 % estimates. The first implementation milestone must measure them with `tools/engine-lab-test.mjs`
  (B tests, headless Chrome worklet).

### 9.3 Tiers for multi-cylinder engines
| Tier | Cylinders | Exhaust | Intake | Est. FZ6 cost |
|---|---|---|---|---|
| high | all physical, sub-step on | full graph, balance pipe, parallel detuned box paths | 4 runners + plenum | 15 % |
| medium | all physical, no sub-step, Woschni every 8 samples | full graph, box as single volumes | 4 runners + plenum | 11–12 % |
| low (**new: phase-cloned**) | 1 physical cylinder per **pair** (FZ6: #1 and #2; F 900: both). The partners replay the master's port mass flow and temperature with the firing-phase delay (Δφ/ω samples from a 1-cycle ring buffer), times a per-cylinder static trim and an independent CCV gain | full graph | runners lumped into one equivalent runner | ≈ 7–8 % |
| very low | 1 physical cylinder + N−1 clones | graph without balance pipe, box as one volume | Helmholtz only | ≈ 5 % |
| baked | offline cycle grains per (rpm × load × exhaust), pitch-synchronous OLA (SYNTH-DESIGN §14) | – | – | < 2 % |

- **Cloning**: the clone's flow is injected through its own port segment with an open-valve impedance, so its waves
  still travel the real graph.
- **What a clone loses**: the cross-talk back into its own cylinder (VE per cylinder, scavenging). The master still
  feels the clones' waves.
- The tier switch is the existing automatic downgrade (`renderCapacity` or the glitch heuristic).

### 9.4 Implementation rules (performance)
- Struct-of-arrays per cylinder and per segment. Integer-indexed loops. No closures, objects or array literals in
  `process()`.
- Delay lines in **one** big `Float64Array` with per-segment offsets, as the prototype does. One typed array keeps the
  property access monomorphic.
- The graph node loop iterates a flattened `(segment, end)` list with offsets. Junction types are dispatched by a small
  integer switch.
- Keep `OF[]`-style out-parameters for every helper TurboFan may not inline.
- **Optional later**: a WASM SIMD core where the 4 cylinders are 2 × f64x2 lanes (FZ6). The Newton iterations are
  branch-free enough for lanes. Expected ×1.5–2 on the cylinder part only. Not needed for desktop.
- **Do not split across threads**: AudioWorklet has one render thread, and the pipe coupling is per sample.

---

## 10. Per-bike configuration and aftermarket exhausts

### 10.1 How catalogue options map to graph edits
| Kind | Graph edit | Examples |
|---|---|---|
| **slip-on, silencer only** (cat stays) | replace the silencer sub-graph after the link pipe with the maker's can template (absorptive straight-through, SYNTH-DESIGN §5.4b) | F 900: Akrapovič Slip-On Line Ti S-B9SO1-HAPLT; SC-Project Conic B36D-34T; Mivv X-M1 B.037.LC4T; LeoVince Factory S Ti 14353STU. FZ6: LeoVince LV One EVO II 8422E (pair); Two Brothers M-2 V.A.L.E. dual 005-1170406V; GPR Ghost; GPR M3 Poppy Y.69.M3.PP. SX 125: Arrow Thunder 52510AO/52509AO; GPR Furore Evo4 (E5.A.76.CAT.FNE4 includes a cat link); LeoVince LV One Evo 14422EU |
| **slip-on that removes the cat** (cat in the OEM silencer) | as above **and** delete the CATALYST two-port | SM 610: GPR Furore Nero HU.20.FUNE, Furore Poppy HU.20.FUPO, GPE Anniversary Ti/Poppy; OEM "FULL POWER" silencer 8000A8485 (off-road) |
| **decat / racing link** | delete or replace the CATALYST segment with a straight pipe | SX 125: GPR A.76.DECAT, Arrow racing collector 52002PD; F 900: Mivv "C1" cat-delete link |
| **mid / full system** | replace the header and/or merge sub-graph | SM 610: GPR Furore Poppy mid-full HU.21.FUPO (replaces the Y pipe + silencer); FZ6: LeoVince full 4-2-1 (S1 only, used listing); SX 125: Giannelli Ipersport full system 73831B6KZ |
| **twin cans from one collector** | split node after the collector into 2 can sub-graphs, each with its own outlet | FZ6 underseat pairs (LeoVince 8422E, Two Brothers V.A.L.E.) |
| **dB-killer** | ORIFICE two-port at the can outlet (existing) | SC-Project, Arrow, GPR "HOM" versions, LeoVince 14353STU (93 dB stationary @ 4250 with killer, maker) |
| **virtual** | as SYNTH-DESIGN §10.2: generic titanium absorptive can, labelled virtual | FZ6 `fz6s1-akrapovic-style-virtual` (no S1 Akrapovič found) |

Product facts (codes, weights, homologation, prices) are in the bike agents' files and are not repeated here:
- `research/bmw-f900xr/references/sound/EXHAUSTS.json`
- `research/yamaha-fz6-fazer/MODELING-SHEET.md` §6
- `research/aprilia-sx125/sound.json` (`exhaust.options`)
- `research/husqvarna-sm610ie/sound-exhaust.json` (`exhaust.options`)

No maker publishes can length, core or packing for any of these options, so every can geometry is a template value
(EST).

**Facts that should drive the loudness ordering checks:**
- F 900: stock 92 dB(A) stationary (secondary source, unverified); LeoVince Factory S 93 dB @ 4250 with its dB-killer
  (maker). So a killer-in slip-on is about +1 dB over stock.
- Akrapovič: "+0.6 kW @ 7400 rpm" (maker dyno), so the back-pressure change is small. The model's WOT torque change
  should be ≤ +2 %.
- SX 125: stock stationary 85–88 dB at 5000–5350 rpm, by homologation type (RDW).

### 10.2 Config sketches (EST geometry; tags in the JSON when implemented)
```jsonc
// bikes.js additions (proposal; all EST/CAL fields need tags)
f900xr: { cylinders: 2, firing: [0, 270], firstCylinder: 'L' /*gap*/, bore: 86, stroke: 77, rod: 135 /*EST ±8*/, cr: 13.1,
  valves: { nIn: 2, nEx: 2, dIn: 33.5, dEx: 27.2, liftIn: 9.0 /*EST*/, liftEx: 8.0 /*EST*/ },
  timing: { ivo: 25, ivc: 55, evo: 55, evc: 20 } /*EST ±10, no BMW data*/, throttle: { type: 'rbw', bores: [48, 48] },
  idle: 1250, limiter: 9000, J: 0.025, mRec: 0.45, balanceShafts: 2, primary: { ratio: 1.821, teeth: null },
  exPortsPerCyl: 1, cooling: 'liquid', trims: { ve: 0.03, afr: 0.3, ign: 0.7 } /*CAL*/ },
fz6:    { cylinders: 4, firing: [0, 180, 540, 360] /* #1 #2 #3 #4 */, bore: 65.5, stroke: 44.5, rod: 88 /*EST ±6*/, cr: 12.2,
  valves: { nIn: 2, nEx: 2, dIn: 25.0, dEx: 22.0, liftIn: 7.5, liftEx: 7.5 /*derived lobe lift*/ },
  timing: { ivo: 30, ivc: 60, evo: 55, evc: 20 } /*EST ±10*/, advance: [[1300, 5]] /* + EST curve */,
  throttle: { type: 'butterfly', bores: [36, 36, 36, 36] }, idle: 1300, limiter: 14000 /*EST*/, J: 0.010, mRec: 0.22,
  primary: { ratio: 1.955, teeth: [44, 86] }, exhaustPairing: '14-23' /*EST, unresolved*/ },
sx125:  { cylinders: 1, bore: 58, stroke: 47, cr: 12.0, idle: 1900, valves: { nIn: 2, nEx: 2, dIn: null, dEx: null } /*EST*/,
  throttle: { type: 'butterfly', bores: [32] }, primary: { ratio: 2.379, teeth: [29, 69] } /*unverified*/ },
sm610:  { cylinders: 1, bore: 98, stroke: 76.4, cr: 11.0, idle: 1600, redline: 8250, exPortsPerCyl: 2,
  throttle: { type: 'butterfly', bores: [42] }, primary: { ratio: 2.344, teeth: [32, 75] } }
```

---

## 11. Calibration and validation plan (extends SYNTH-DESIGN §19 / CALIBRATION.md)
| ID | Check | Method | Target |
|---|---|---|---|
| M1 | Graph junction correctness | Anechoic Y and 4-into-1 (equal pipes): reflection vs (Y − ΣY_others)/ΣY; TL of the FZ6 box sub-graph vs impulse | exact (done for the Y in the prototype: −0.33) |
| M2 | Graph passivity | Random Kᵢ, R, volumes, hot-swaps; energy after the source stops decays monotonically; NaN count 0 | 0 faults |
| M3 | Phase table | Render with N identical cylinders and anechoic outlets; the outlet comb zeros sit at the ideal C(k) zeros (k4 for 270°; k ≠ 4m for the flat four) | ≤ −40 dB at the zeros |
| M4 | Firing fingerprint, stock idle | `scripts/orders_multicyl.py` on the render, same window as the recordings | FZ6: non-firing/firing −13…−24 dB, strongest at k ≡ 2 (mod 4). F 900: odd/even −9…+5 dB, k4 a local minimum |
| M5 | Cruise fingerprint | FZ6 at 4500–5000 rpm, part load | −11…−12 dB (R6 proxy) |
| M6 | Per-cylinder IMEP spread | COV and cylinder-to-cylinder IMEP at idle | spread ≤ 5 % (EST; healthy engine) |
| M7 | Power | WOT torque × rpm vs `oem-manual` peak power/torque | F 900 92 Nm @ 6500, 77 kW @ 8500; FZ6 63.1 Nm @ 10,000, 72 kW @ 12,000 (crank figures); within ±15 % as V3 |
| M8 | Aftermarket effect on sub-orders | FZ6 or the ZX-6R-like graph, stock box vs straight-through can | sub-orders rise by ≥ 5 dB (Lextek −3…−6 vs stock −13) |
| M9 | Loudness ordering | dB(A) at the `exhaust` preset | F 900: killer-in slip-on ≈ stock +0…+3; SX 125: stock 85–88 dB(A) @ 5000–5350 rpm (RDW). Absolute calibration only if the master gain is tied to one bike |
| M10 | CPU | Worklet B tests | §9.2 ±30 %; tier "high" < 25 % |
| M11 | AV sync | crank θ and per-cylinder phase vs the 3D piston/valve animation | < 1 frame |
| M12 | 360° contrast | Swap the F 900 firing to 0/360 | odd/even ≤ −20 dB (F 800 GS recordings −24…−26) |

Proxies for each bike are listed in `RECORDINGS-FRIENDS.md`. CAL parameters, in order:
1. static trims and branch asymmetry (M4–M5);
2. junction K (M4/M8);
3. FMEP0 per bike (M7);
4. mechanical gains (tilt, CALIBRATION.md method).

---

## 12. Data-contract proposals (additive; for the audio, sim and asset agents)
1. **`bikes.js` engine entries:** `cylinders`, `firing[]` (deg per cylinder), `exPortsPerCyl`, `throttle.bores[]`,
   `trims`, `balanceShafts`, `primary.teeth`. Existing singles get `cylinders: 1, firing: [0]` by default.
2. **`EXHAUSTS.json` `network`**: SYNTH-DESIGN §10.1 already proposes `segments` + `junctions`. Extend it as follows.
   Templates (`slip-on`, `decat`, `mid`, `full`) become graph edits on named sub-graphs: `header`, `merge`, `cat`,
   `link`, `silencer`.
   - `ports: [{ cyl, seg }]`
   - junctions with N ends: `{ type: 'kl'|'volume', ends: ['p1:end', 'p4:end', 'secA:start'], K: {...} }`
   - two-ports `{ type: 'catalyst', L_mm, cpsi, open_area }`
   - `outlets: [...]`
3. **Asset pipeline → audio:** `model.engineParams.exhaustPaths` per port (SYNTH-DESIGN §5.1). For the FZ6 and the F 900
   this is the only realistic source of branch-length asymmetry (§4.3). Requested from the asset agents; not touched
   here.
4. **Worklet messages:** unchanged, except that the config blob grows (cylinder table, graph tables). CYCLE blocks gain
   a cylinder count; FRAME gains branch polylines.

---

## 13. Gaps, risks, paid options

### Gaps
- **Valve timing**: none of the four bikes publishes it. All four are EST ±10°.
- **Rod length**: the FZ6 has an EST of 88 ±6 mm; the other three have no value.
- **Valve sizes**: not published for the SX 125 or SM 610.
- **F 900 firing sequence**: which cylinder (L/R) fires first is not published.
- **FZ6 4→2 pairing** is not stated, and the balance pipe size is unknown. Per §4.3 this decides much of the FZ6's
  sub-order texture.
- **Exhaust geometry** for all four is EST from photos: header Ø/L, box volumes, silencer internals, catalyst size.
  No maker publishes aftermarket can geometry.
- **No exact-model recording** of any of the four bikes. There is no free 4V liquid-cooled 125 recording and no free
  LC4-class 576–690 single idle.
- **ECU behaviour is assumed, not found**: overrun fuel cut and limiter cut pattern (all four); the FZ6 AIS.
- **Junction physics**: the momentum/ejector effects of tapered collectors are not modelled (§5.2).

### Risks
- The FZ6's high firing frequency (up to 467 Hz) and its harmonics put much energy at 1–5 kHz, where the 1-D model is
  approximate (box cross-modes, cans above the first transverse mode, about 2.5–3 kHz for a 110 mm can). The 4-cylinder
  "howl" may need the detuned parallel paths and careful HF loss CAL.
- CPU on mobile for the FZ6: the phase-cloned tier is the mitigation.
- The `_step()` refactor (§3.1) touches the calibrated single-cylinder path. It must be regression-tested against
  CALIBRATION.md §8 (D values, tilt, exhaust deltas) before any new bike is added.

### Paid options (not bought)
| Item | Why | Price seen 2026-12-17 |
|---|---|---|
| G.P. Blair, *Design and Simulation of Four-Stroke Engines*, SAE R-186 (1999), ISBN 9780768004403 | Pipe-junction boundary conditions, 4-2-1 / tri-Y header design, cylinder-to-pipe coupling for multis | new US$ 109.95 (Books-A-Million, Sure Shot Books); used from US$ 67–80 (Alibris, AbeBooks); €97.99 (buecher.de) |
| M.L. Munjal, *Acoustics of Ducts and Mufflers* (2nd ed., Wiley 2014) | Multi-inlet/outlet muffler TL, catalyst and perforate models | price not checked |
| BMW F 900 repair manual (dealer RepROM/ISTA) | Valve timing, clearances, exhaust drawings | dealer-only access; price not found |
| Magazine dyno and exhaust tests (e.g. MO Motorrad 12/2006 "Sound am Heck"; Motorrad 2004 FZ6 tests) | Stock vs aftermarket dB and power curves | back issues ~€5–10 each (FZ6 bike agent, SOURCES.md) |
| Freesound lossless originals | Full-quality versions of the CC0/CC-BY proxies | free, but needs a login (not used) |

---

## 14. Sources (accessed 2026-12-17)

**Project data (read only):**
- Simulator code: `src/audio/physical/{model.js, engine.worklet.js, index.js, config.js, bikes.js}`,
  `src/audio/exhausts.js`
- Sound research: `research/sounds/{SYNTH-DESIGN.md, CALIBRATION.md, EXHAUSTS.md, RECORDINGS.md, RECORDINGS.json}`
- BMW F 900 XR: `research/bmw-f900xr/{service-data.json, MODELING-SHEET.md, SOURCES.md, references/sound/EXHAUSTS.json,
  references/sound/RECORDINGS.json}`. The OEM quotes inside them are from BMW Motorrad Rider's Manuals 0K21/0R01 and
  press kits PK2019/PK2024.
- Yamaha FZ6: `research/yamaha-fz6-fazer/{service-data.json, MODELING-SHEET.md, SOURCES.md}`. The OEM quotes are from
  service manual LIT-11616-17-50 (SM04) p.89 / 3-12 (firing sequence) and p.222 / 5-2 (exhaust removal), fiche FIG 12
  "EXHAUST" 5VX1351-C120, owner's manuals OM04/OM06, brochure BRO04 and press release PR03.
- Aprilia SX 125: `research/aprilia-sx125/sound.json` (SSM, RDW, press, dealer fiche).
- Husqvarna SM 610 i.e.: `research/husqvarna-sm610ie/sound-exhaust.json` (workshop manual 8000 A7918, fiche,
  factory pages).

**Recordings:**
- Listed in `RECORDINGS-FRIENDS.md` / `.json` (Freesound and Wikimedia Commons pages, licences read from each page).

**Price search:**
- Blair R-186 listings: [SAE Mobilus](https://saemobilus.sae.org/content/R-186),
  [Books-A-Million](https://www.booksamillion.com/p/Design-Simulation-Four-Stroke-Engines/Gordon-P-Blair/9780768004403),
  [Sure Shot Books](https://sureshotbooks.com/products/design-and-simulation-of-four-stroke-engines-9780768004403),
  [AbeBooks](https://www.abebooks.com/Design-Simulation-Four-Stroke-Engines-R-186/31968629375/bd),
  [Alibris](https://origin-www.alibris.com/search/books/isbn/9780768004403),
  [buecher.de](https://www.buecher.de/artikel/buch/design-and-simulation-of-four-stroke-engines/48546644).

**Method references.** These are cited for method only; they were not accessed in this task:
- J.O. Smith, *Physical Audio Signal Processing* (N-port scattering junctions)
- I.E. Idelchik, *Handbook of Hydraulic Resistance* (junction loss coefficients)
- G.P. Blair (above)
- J.B. Heywood, *Internal Combustion Engine Fundamentals*, 2nd ed.
- S. Allam & M. Åbom, papers on sound propagation in narrow porous channels / monoliths (J. Sound Vib., 2005–2006)
- A. Selamet et al., SAE papers on catalytic-converter acoustics

## 15. Four-stroke realism core in MultiEngine (realism-core-4t, 2026-12-18)

MultiEngine shares the realism core of SYNTH-DESIGN §23. The same `cal.rc` fields and defaults apply, read through `this.rc`. Per-cylinder and per-port parts:

- **Combustion draws.** `_sparkC(i)` calls `_rcDraw(i, x_c, ℓ_i, efi, rngs[i])` with cylinder i's own AR(1) state (`rcX[i]`, `rcX[8+i]`). EFI engines use lamSigEfi. The draws change burn time, mixture and spark per cylinder per cycle, so cylinders differ from cycle to cycle and from each other. Phase-cloned partners (`_cloneSpark`) take their gain scatter from the master's kernel σ (`cSigK`).
- **Port volume velocity.** Every exhaust port has its own previous port pressure (`mPP[q]`) for the ṁ/ρ_gas correction. The flow-weighted reference temperature is taken from cylinder 0's first port.
- **Valve-curtain jet.** One TPT band per port (`mVjF[q]`, up to MC_MAXP = 12). The band only runs while that valve flows, to save CPU on the four.
- **Tail jet.** Plume memory and the Strouhal band are applied per outlet o (`jetE/jetU/jetF/jetG[o]`, up to MC_MAXO = 6).
- **Mechanics.**
  - Valve events (scaled by mkH) go through `_valve4`; the slap arming angle scatters and the slaps go through `_slap4` (× _kS). Both write to the shared contact-pulse rings.
  - The ring readout clears `qClutch` when the clutch ring is non-zero, so the event-only silent skip still holds.
  - The cam-chain tension table sums every cylinder's valves at its firing offset (`_chainTable(cphi)`).
  - In-gear rattle uses the singles' law with _kR.
- **Afterfire.** Per-cylinder Wiebe pocket burn (`cpopE0/cpopT/cpopDur/cpopXb`) and per-cylinder post-oxidation.
- **EFI limiter.** A cut cycle sends no fuel to the pipe (`limFuel`).
- **Two-mass driveline.** Same model as the singles.
- **ISC.** New spark-lead gain `cal.isc.kignD`. Its default (0.05·kign) reproduces the old law.
- **FZ6 idle.** The idle wander is a deterministic open-loop limit cycle, not ISC tuning. With the ISC off and every random draw off, the FZ6 idle swings ±11 % with a 2 s period, at x_r 0.73–0.78 and VE 0.10. No P / I / D / spark-gain combination brought it below 3.7 % (0.25 s means; real 1.0–1.35 %). It predates this work (5.3 % before). It is left to the FZ6 gas-exchange calibration (CALIBRATION.md §22.6).

- **Per-bike combustion scatter.** The twins and the 125 need more kernel scatter than the defaults: F 900 XR `cal.rc { kerSig: 0.09, kerDil: 0.8 }` and SX125 `{ kerSig: 0.09, kerDil: 0.6 }` (CALIBRATION.md §22.4). Without them the F 900 XR idle crest fell out of the real spread and the SX125 idle stayed far too uniform (eJit 4.9, real 13–19).

CPU: see CALIBRATION.md §22.8. The singles gained the larger head and clutch banks; the four (N ≥ 3) keeps its fast paths.
