# TWO-STROKE-DESIGN: extending the physical engine-sound simulator to small Tomos two-strokes

Compiled 2026-12-17 by the task `tomos-2stroke-sound`.

**Scope.** This is a design only; nothing in `src/` was edited. It extends the single-cylinder four-stroke simulator described in `research/sounds/SYNTH-DESIGN.md` and implemented in `src/audio/physical/model.js` (class `PhysicalEngine`, waveguide class `Chain`). It also reuses the graph waveguide `Net` of `src/audio/physical/multicyl.js` and the network compiler `src/audio/physical/networks.js`.

**Companion files.**
- `RECORDINGS.md` / `RECORDINGS.json`: calibration recordings (47 records with licences and analysis).
- `TUNING-2T.json`: configurator catalogue of exhausts and kits, with geometry and sources.

**Source keys.** Every number carries a source key. The keys point to the family research files:
- `../apn/service-data.json`: TN-APN6, OM-APN4, OM-APN6S-ALP, PC-APN6, LF-APN6-1986-SL
- `../automatic_a3/service-data.json`: WM-A35, WPB-A3-NL, US-A3-ERM, US-BULLET-OM, KOK-1976, KOK-NL-1989, OBN-A3MS-1985, OBN-A35SLSL, OBN-SPRINT-TARGA-2001
- `../automatic_modern/service-data.json`: OM-SM/TSI, TF-SMTUNE, MD-A55
- `../bt50_ctx/service-data.json`: WM, L78, L85, CAT_CTX
- `../t14_t15/service-data.json`: OM14VN, BR1976, TMS
- `../colibri_puch/service-data.json`: OM1965, LF-VS50, LF-COL50-EN, CAT61-EN
- `../misc_special/service-data.json` / `../LINEUP.md`: TMS Table 6, racers
- **TF-EXP** = "Expansie uitlaten" (tomosforum.nl PDF, Arno Koch 2005, 31 pp; local copy `raw/_tuning/tomosforum_2takt_Expansieuitlaat.pdf`, read as text, never executed). It is community material, not a factory document.

**Tags.**
- **[F]**: factory, verified by the family task.
- **[C]**: community or dealer.
- **[D]**: derived here by calculation from tagged inputs (the calculation is shown).
- **[EST]**: engineering estimate to be calibrated. It is not from a source.
- **[LIT]**: textbook or paper relationship, cited but not re-read in this task.

---

## 0. Executive summary

1. A Tomos two-stroke is a **three-volume** engine: cylinder, crankcase and pipes. The cycle is 360°. There is no valve train; the ports are opened by the piston (and, on the A35, also by a reed). Four things need **new physics**:
   - the crankcase pump (§3);
   - port area functions (§4);
   - scavenging with short-circuit and residual feedback (§6);
   - a long, mostly conical **expansion chamber** waveguide (§8).

   Everything else is reused as-is: Saint-Venant orifices, Newton port↔waveguide coupling, Wiebe, Woschni, junction types, radiation, afterfire, listener, PLL crank.
2. **4-stroking and "ring-ding" are not added as effects.** At part load the trapped burned fraction is high, so the cycle misfires. The misfired charge stays in the cylinder, the next cycle has a low residual and fires hard, and that gives a period-2 pattern (§7.3). The chamber resonances and the shell ring modes, excited by this irregular firing, give the "ring-ding" (§8.6).
3. **The tuned chamber is a waveguide staircase.**
   - Section lengths: about 20–30 mm; 24–40 segments; lossless junctions with a distributed cone-loss.
   - Ends: a stinger orifice, then a packed silencer. Finite-amplitude propagation is on.
   - Tuned-length check, [D] from TF-EXP p.23: L = c·E_o/(12·N). For example, A35 stock (E_o 135°, 5200 rpm, c 510 m/s) gives 1.10 m; a 10k rpm pipe (190°) gives 0.81 m.
4. **Automatic A3/A35/A55.** Two centrifugal clutches with factory ratios 21.502/13.631 (WM-A35 p.5) [F]. With a roll-out [EST] of 1.62 m, the 1→2 change at 19 km/h drops the engine from ~4200 to ~2660 rpm [D]. That drop is the signature sound event of a Tomos Automatic.
5. **Numerics.** At 13,000 rpm and 48 kHz the step is 1.625°/sample (221 samples/rev) [D]. Sub-step the cylinder and crankcase 2× above 9000 rpm, because V_c is only 4.4–8.9 cc.
6. **CPU.** Tier high ≈ 2.6–3.3 µs/sample ≈ 12.5–16 % of a desktop core; tier medium (conical sections) ≈ 1.5 µs ≈ 7 %. Both are inside the 25 %/40 % budgets of `MULTI-CYLINDER-DESIGN.md §9` [D].
7. **Calibration.** Free recordings of real Tomos engines exist only for the racers (WWS D-3, D7, D-9) and two stock bikes of unknown model. Stock APN/A35 targets are therefore factory power/torque points (§16.1) plus proxies (Simson Schwalbe, Gilera SP50, Derbi Metrakit). The best next step is an own recording session (§16.4).

---

## 1. What changes against the four-stroke model

| Part | 4T model now (`model.js`) | 2T design | Effort |
|---|---|---|---|
| Cycle | 4π, tables over 720° at 0.5° (1441 entries) | 2π, tables over 360° at 0.25° (1441 entries, same memory) | small |
| Volumes | cylinder + intake chain + exhaust chain | cylinder + **crankcase** + intake chain (into the crankcase) + exhaust chain + **transfer duct** (lumped) | medium |
| Gas exchange | valve lift tables, `Cd·A(L)` | **port area functions** A(θ) from the port map; reed ODE; disc valve | medium |
| Composition | residual fraction x_r from the valve overlap | **purity π** tracked continuously in the cylinder (fresh vs burned) and crankcase; short-circuit loss | medium |
| Ignition | two-point advance map | constant (flywheel magneto) or CDI retard curve; magneto spark weak at cranking | small |
| Misfire | `pMis` when x_r > 0.40 | x_r-driven threshold re-tuned (0.55 [EST]) + rich limit; period-2 emerges | small |
| Knock | none | Livengood-Wu integral + cylinder cavity modes 12–15 kHz ("pingelen") | small |
| Exhaust | ≤16 segments (`MAXSEG`) | 24–40 segments for chambers (`Net` has 64, or raise `MAXSEG` to 40) + shell modes | medium |
| Mechanics | valve ticks, slap, rattle, primary whine | **no valve train**; slap/ring-over-port ticks, fan blade whine, centrifugal-clutch shoes, kick start | small |
| Drive | manual gearbox | manual 2/3/4/5-speed **and** 2-speed centrifugal automatic (+ CVT for bought-in scooters) | medium (`src/sim/`) |

---

## 2. Kinematics and volumes

Slider-crank, piston displacement from TDC:

```
x(θ) = r(1 − cos θ) + l − sqrt(l² − r² sin² θ)            r = S/2
V_cyl(θ) = V_c + A_p·x(θ)                                  A_p = π B²/4
V_cc(θ)  = V_cc0 − A_p·x(θ)                                V_cc0 = crankcase volume at TDC (maximum)
```

**Geometry of the 38×43 family** (APN 4/6, Colibri, 14/15, A3, A35, A55, BT 50 group) [F]:
- B = 38 mm, S = 43 mm. Sources: TN-APN6 p.2, OM-APN4 p.8, OM1965 p.9, LF-VS50 p.6, WM p.8, WPB-A3-NL p.6.
- V_s = 48.77 cc [D] ("49 cc" [F]).
- **Rod length l = 90 mm [C]**: mofakult listing of the DMP crank that replaces Tomos 223421, "Connecting rod length center-center: 90 mm". Some listings say 115 mm, which conflicts, and the A3 task used 85 mm. The results below change by <0.2° between 85 and 90 mm.

**Clearance volume** V_c = V_s/(CR − 1) [D]:

| CR | 6.5 | 6.7 | 8 | 8.5 | 9 | 9.1 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|
| V_c cc | 8.87 | 8.56 | 6.97 | 6.50 | 6.10 | 6.02 | 5.42 | 4.88 | 4.43 |

Which models use which CR:
- 6.5: APN 4/6 (OM-APN4, TN-APN6) and Colibri VS50 (LF-VS50).
- 6.7: Automatic NT (KOK-1976).
- 8 / 10: A55 25 / 45 (OM-SM/TSI).
- 8.5: A3 (KOK-1976) and Colibri T12 (OM1965).
- 9: APN 6S/Alpino (OM-APN6S-ALP), the 14 and the AT/ATX.
- 9.1: A35 (WM-A35).
- 11: BT 50 and 15 SL/Sprint.
- 12: Cross Senior.

**Crankcase.** No Tomos document gives the crankcase volume. Use the primary compression ratio CCR = V_cc0/(V_cc0 − V_s), with **CCR = 1.30–1.40 [EST]** (typical for small piston-port mopeds; Blair [LIT]):

| CCR | 1.30 | 1.35 | 1.40 | 1.50 |
|---|---|---|---|---|
| V_cc0 cc [D] | 211 | 188 | 171 | 146 |

Use 1.30 for stock road engines and 1.40–1.50 for racers. The CCR sets the depth of the crankcase pulse at the carb, so it is audible in the intake hiss, and it sets the delivery ratio.

**Crank-angle resolution at 48 kHz** [D]:

| rpm | 5000 | 8000 | 10000 | 13000 | 15500 (D GP) |
|---|---|---|---|---|---|
| °/sample | 0.625 | 1.0 | 1.25 | 1.625 | 1.94 |
| samples/rev | 576 | 360 | 288 | 222 | 186 |

---

## 3. Crankcase pump (new control volume)

The crankcase state is (m_cc, T_cc, π_cc, plus fuel and oil mass for the mixture). It follows the same first law as the cylinder (SYNTH-DESIGN §3.2), with no combustion:

```
dm_cc/dt = ṁ_in − ṁ_tr
dU_cc/dt = h_in ṁ_in − h_cc ṁ_tr⁺ + h_cyl ṁ_tr⁻ − p_cc dV_cc/dt − Q̇_w,cc
p_cc = m_cc R T_cc / V_cc(θ)
```

- **ṁ_in**: flow through the intake port, piston-port or reed (§5), coupled to the intake waveguide by the existing Newton coupling (`p_port = PATM + 2p⁻ + (c/A)·ṁ`).
- **ṁ_tr**: flow through the transfer ports (§6). It is positive into the cylinder. **Backflow ṁ_tr⁻** (burned gas into the crankcase) occurs when the exhaust opens late or the pipe pressure is high. Track purity: π_cc ← mix(π_cc, π_cyl) on backflow.
- **Q̇_w,cc**: small, with h ≈ 50–100 W/m²K [EST]. The crankcase gas is cool (≈ 300–330 K).
- **Fuel film** (premix 1:25 on the APN 6, TN-APN6 [F]): ignore. It only matters for the slow "rich after idle" behaviour, which is better done as a CCV/rich-misfire bias at the control rate.
- **Transfer duct** (crankcase → port): lump it as an inertance M_tr = ρ·L_tr/A_tr in series with the transfer orifice. Use the J_ORIFICE junction physics (`Δp = ρQ|Q|/(2K²) + M dQ/dt`), already in `Chain.scatter`. L_tr is about 50–70 mm [EST] (cylinder height 67.0 mm, WM-A35 p.38 [F]).

**Intake-side sound.** The crankcase pressure swings ±0.3–0.5 bar [EST, cf. TF-EXP p.5 "vacuumpuls … –0,5 Bar" for the pipe]. This drives the carb and intake silencer, so the 2T intake "honk" is louder than a 4T's at the same displacement. Reuse the intake `Chain` and the `buildIntake` air-box model with the factory intake silencer (A3 219.373, OBN-A3MS-1985 [F]).

---

## 4. Ports: area functions from the factory port maps

**Opening.** A piston-controlled port is open when the piston crown is below the port roof, i.e. when x(θ) > S − h:

```
open height   y(θ) = clamp(x(θ) − (S − h), 0, h_port)        (exhaust, transfer)
geometric area A(θ) = Σ_ports b_k · y_k(θ) · ψ(y/h)             b = chordal width, ψ ≈ 1 − corner-radius loss [EST 0.92–0.97]
effective     A_eff = Cd(y/h, p_r) · A(θ)                       Cd ≈ 0.6–0.8 [EST; Blair LIT]
```

For a **piston-port intake** the skirt edge works the other way: the port is open when x(θ) < h_in, with h_in = x(θ_IO). For the A35 skirt windows, add the window area (two slots 13 × 7 mm, R3.5, 5 mm below the land; WM-A35 p.38 fig. 20 [F]). The 40 km/h piston has a single Ø5 hole (fig. 21 [F]).

**Port timing → heights**, with l = 90 [D]. The port roof is measured from BDC: h = S − x(180° − D/2).

| model | EX dur | open ATDC | h_ex mm | TR dur | h_tr mm | IN dur | ign | source |
|---|---|---|---|---|---|---|---|---|
| A35 50 km/h | 135° | 112.5° | 11.05 | 94° | 5.45 | 180° | 20° BTDC | WM-A35 p.38 fig. 20 [F] |
| A35 40 km/h | 130° | 115.0° | 10.28 | 88° | 4.79 | 141° | 17° BTDC | WM-A35 p.39 fig. 21 [F] |
| typical tuned 50 (10k) | 190° | 85.0° | 20.79 | 130° | ≈ 9.5 | reed | — | [EST; TF-EXP p.19 blowdown 31–35°] |
| race (12–13k) | 195–200° | 82.5–80° | 21.8–22.7 | 130–135° | — | disc | — | [EST] |

**Checks against the factory port map** (WM-A35 p.38: cylinder 67.0, exhaust height 10.0, EX→TR step 5.5, transfer height 7, intake/boost window width 26.0) [F]:
- Step: computed h_ex − h_tr = 11.05 − 5.45 = 5.6 mm, against 5.5 printed. Consistent [D].
- The printed exhaust "height 10.0" is the port window height, not the roof height from BDC. The piston at BDC can leave ~1 mm of the window below the crown (the 11.05 includes it). Treat 10.0 as h_port and 11.05 as the timing height.
- Blowdown (EX opens to TR opens), stock A35: 135/94 → (135 − 94)/2 = **20.5°** [D]. Tuned: TF-EXP p.19 "Normaal gesproken is dit 31-35 krukasgraden" [C].

**Exhaust port width** b_ex is not printed anywhere. Use TF-EXP p.27's flange-diameter rule (small engines): d_port = 3B/(4.3…4.7) = 24.3–26.5 mm for B = 38 [C]. For the chordal width use **b_ex = 24 mm [EST]** (≈ 63 % of bore).
- Transfers: 2 main ports, total chordal width ≈ 2 × 12 mm [EST].
- Intake window width 26.0 [F].

**Models without published port timing.** APN 4/6, Colibri, 14/15, A3, A55, BT 50 and Cross: "Port timing = not given in any document" (bt50_ctx sheet), and the same is true for the others.
- Use the A35 values as the low-power anchor (rated ≈ 5000–5500 rpm): APN 4/6, Colibri, 14, A3, A55.
- For higher rated speed, scale [EST]:

| rated rpm | EX | TR | piston-port IN | models |
|---|---|---|---|---|
| 5000–5500 | 130–138° | 90–100° | 120–140° | APN 4/6, Colibri, 14, A3, A55, AT/ATX |
| 6500–6600 | 145–150° | 105–110° | 140–150° | 14 (6500), Colibri T12 (6600) |
| 8000–8200 | 170–180° | 115–122° | 150–160° | 15 SL/Sprint, BT 50, Cross Junior |
| 9800 | 185° | 125° | disc/piston 160–170° | Cross Senior |
| 12000–15500 | 190–200° | 128–135° | disc | D-series racers |

The calibration in §16 confirms or replaces each [EST] by matching the factory power rpm and the torque peak.

---

## 5. Intake valves: piston-port, reed, disc

### 5.1 Piston-port (APN, Colibri, 14/15, A3, A55, BT 50 group)

- A3: "The first A3 engine was piston controlled" (TF-SMTUNE p.17–18 [C]).
- A55: "piston-port, closed piston" (OM-SM/TSI, TF-SMTUNE [C/F]).
- APN 4: "reverse-flow (loop/Schnürle) scavenging" (OM-APN4 p.8 [F]). That piston-port is the intake is an interpretation; it is not printed (t14_t15 note).

The intake is symmetric about TDC. Flow is bidirectional (Saint-Venant), so at low rpm the intake spits back ("spit-back" through the carb). That is part of the honest idle sound.

### 5.2 Reed valve (A35/Colibri A5 engine)

A35: "single cylinder, two cycle with reed valve" (WM-A35 p.4 [F]); "Lamelni ventil v sesalnem delu" (KOK-COLIBRI-1989 [F]). Model each petal as a 1-DOF clamped plate [LIT: Fleck, Blair, Houston, SAE 871654]:

```
m_r ÿ + c_r ẏ + k_r y = A_r·(p_in − p_cc)·φ(y)          0 ≤ y ≤ y_stop
A_reed(y) = P_r · y        (flow area = free perimeter × tip lift, capped by the port area)
A_in,eff  = series(A_reed, A_window(θ))  :  1/A² = 1/A_reed² + 1/A_window²
seat / stop impact: y̆ → −e·ẏ, e ≈ 0.3 [EST]; impact velocity → click into the mechanical bank
```

Parameters, all [EST] because petal material and thickness are not published for the Tomos reed:
- f_n = sqrt(k_r/m_r)/2π = 400–900 Hz;
- ζ = 0.05–0.15;
- two petals of about 26 × 20 mm (the window width 26.0 is [F]);
- y_stop 6–8 mm.

TF-EXP p.19 gives the behaviour to check against [C]:
- at low rpm the reed "behaves like a rotary inlet, opening ~160° before BDC and closing 86° after BDC";
- at high rpm it is "like a piston-port inlet, 140° BBDC / 122° ABDC".

Integrate the reed with semi-implicit Euler at the cylinder sub-step. It is cheap (≈ 20 ns).

### 5.3 Rotary disc (D-series racers)

DM GP: "rotary disc, water-cooled" (TMS Table 6 via LINEUP [F]); D-9: "rotary disc" (WWS title [F]). Model it as A(θ) = a trapezoid between the disc cut-out angles. Cut-out angles are not published: IO 130–140° BTDC, IC 60–70° ATDC [EST].

---

## 6. Transfer flow and scavenging

**Transfer flow.** The transfer ports are a bidirectional Saint-Venant orifice between crankcase and cylinder. Use the existing Ψ tables, with A_tr,eff(θ) from §4 and the duct inertance from §3.

**Scavenging (purity) model.** The cylinder holds m (total) and π (fresh mass fraction). While the exhaust and transfer ports are both open:

```
dm_f/dt = π_cc ṁ_tr⁺ − π_out ṁ_ex⁺ + π_pipe ṁ_ex⁻            (fresh)
π_out   = (1 − σ)·π^{n_s} + σ·π_cc·χ(ṁ_tr⁺/ṁ_ex⁺)            (purity of the gas leaving by the exhaust)
```

- **n_s** is the displacement exponent. n_s = 1 is perfect mixing; larger n_s means more displacement. Use 1.5–2.5 for loop-scavenged small engines [EST; Blair's SE–SR curves LIT].
- **σ** is the short-circuit fraction, the transfer flow going straight out of the exhaust: 0.10–0.25 [EST]. χ = clamp(ratio, 0, 1).
- **π_pipe** is the purity of gas pushed back from the pipe, which matters for the chamber's plugging pulse. Track a scalar purity in the first 2 header segments: the advected fresh fraction, decaying with the flow.
- **Trapped state at EC:** m_trap, π_trap → **x_r = 1 − π_trap**, the residual for the combustion model. This replaces the 4T x_r from the valve overlap.

**Diagnostic outputs**, compared against textbook ranges during calibration [EST/LIT]:
- delivery ratio DR = m_del/(ρ_amb V_s);
- trapping efficiency TE = m_f,trap/m_del;
- scavenging efficiency SE = π_trap;
- charging efficiency CE.

Typical small moped at WOT: DR 0.5–0.7, TE 0.6–0.75, SE 0.6–0.8. At light part load: DR 0.1–0.25, SE 0.3–0.5.

**Why this matters for sound.** At part load SE is low, so x_r is high. That drives the misfire pattern (§7.3) and the soft, irregular, "wet" 2T part-throttle burble. At WOT the expansion chamber's suction and plugging pulses (§8) change TE from cycle to cycle; that is the "on-pipe" step.

---

## 7. Combustion, ignition, irregular firing, knock

### 7.1 Heat release

Reuse the Wiebe function (a = 5, m = 2) and the CCV of SYNTH-DESIGN §3.4.
- Burn duration Δθ_b: 45–60° at 5000 rpm for a 38 mm bore with a squish head, growing to 60–75° at 10k+ [EST]. Calibrate it with the factory torque (§16.1).
- Fuel: trapped fresh mass m_f,trap and λ from the carb model. Premix oil 1:25 (APN 6, TN-APN6) or 1:50 (A35 class) [F] adds ≈ 2–4 % unburnable mass; ignore it.
- Heat input Q = η_c · m_fuel · LHV.

### 7.2 Ignition timing (mm BTDC → °), with l = 90 [D]

| mm | 0.3 | 0.6 | 0.8 | 1.3 | 1.5 | 1.7 | 1.8 | 2.0 | 2.5 | 3.5 |
|---|---|---|---|---|---|---|---|---|---|---|
| ° | 8.6 | 12.2 | 14.1 | 18.0 | 19.4 | 20.6 | 21.3 | 22.4 | 25.1 | 29.9 |

Factory settings [F]:

| mm | engines | source |
|---|---|---|
| 1.5 | APN 6 | TN-APN6 |
| 1.5 ± 0.2 | A35 | WM-A35 p.4/p.29 |
| 1.8–2.0 | A3 NL | WPB-A3-NL |
| 1.8 ± 0.1 | AT/ATX/NTX | WM |
| 0.8 | BT 50 | WM |
| 1.3 | 15 Sprint (Ducati CDI) | t14_t15 |
| 2.5 | Colibri T12 | OM1965 |
| 3.5 | Colibri VS50 | LF-VS50 |
| ~1.5 | A55 | TF-SMTUNE [C] |

Cross-checks:
- **A35:** the factory diagram gives 20° BTDC (WM-A35 fig. 20) against 19.4° computed for 1.5 mm. Consistent.
- **US Bullet:** the manual prints "1.8-2 mm (… or 24° BTDC)" (US-BULLET-OM p.7) against 21.3–22.4° computed. That is 2° more, so a different rod or stroke assumption, or rounding, is probable. Use the mm value.

The flywheel magneto (BOSCH RB1, Iskra) has **fixed timing**. Model it as `advance = const`, with:
- **spark energy ∝ rpm below ~600 rpm [EST]**: misfire probability rises at kick-start speeds, which gives the hesitant "pop … pop-pop" first start;
- **A55 CDI retard:** "at increased RPM the pre-ignition will decrease to about ~0.3-0.6 mm by the CDI unit" (TF-SMTUNE p.4 [C]), i.e. 19.4° → 8.6–12.2°. The curve shape is unknown, so ramp linearly from 3500 to 6000 rpm [EST].

### 7.3 Misfire and 4-stroking: emergent period-2 firing

Replace the 4T misfire rule `pMis = clamp((x_r − 0.40)·1.5 + lean·0.06, 0, 0.6)` (model.js `_spark`) with a 2T rule:

```
pMis = clamp( k_r·(x_r − x_r0) + k_rich·max(0, λ_rich − λ) + k_lean·max(0, λ − λ_lean) + k_mag(rpm), 0, 0.95 )
x_r0 = 0.55 [EST]   k_r = 2.5 [EST]   λ_rich = 0.75 [EST]   λ_lean = 1.35 [EST]
```

The **memory comes free**: after a misfire the cylinder still holds the unburned charge. That charge is fresh, so π stays high, the next cycle's x_r drops, and that cycle fires, with extra fresh mass and a louder pulse. The result is the alternating fire/miss "4-stroking" at light load and closed-throttle coasting. Rich jetting at no load gives the same pattern at high rpm (λ < λ_rich).

In addition:
- The misfired charge goes into the hot pipe and feeds the existing afterfire model (Fpipe/Opipe) → overrun pops.
- Chainsaw-like rich no-load 4-stroking (fs-508846) is a calibration target for k_rich.

Expected signature: sub-harmonic ratio **SHR ≈ −10 … −5 dB** at light load against ≤ −18 dB at WOT. This is what `_scripts/analyse_2t.py` measures (RECORDINGS.md §2).

**realism-fix-1: logistic dilution limit and mixing purity.** The linear ramp k_r·(x_r − x_r0) is either 0 or tens of
percent: with x_r0 0.40 / k_r 3.0 the APN 6 4-stroked 36 % of the revolutions at 6950 rpm and 60 % at 3570 in neutral,
where the Simson stand recording (fs-488695) has a half-order of only −18.9 / −11.5 dB. The charge AT THE PLUG scatters
about the cycle-mean residual (stratification, the turbulent transfer streams), so the probability that it is past the
dilution limit is a smooth S-curve:

```
dil = 1 / (1 + exp(−(x_r − x_r50)/w))        misfire.xr50 0.80, misfire.w 0.11 [CAL, APN 6 / A35]  (linear ramp if xr50 absent)
```

The other terms (rich, lean, low-rpm magneto) are unchanged. Measured (APN 6 stock, opstat): misfire 19–23 % at idle,
8 % at 3570 neutral, 4 % at 6950 neutral, ≈ 0.6 % at T1 cruise, 0 at WOT; the audio half-order at 3570 / 6950 neutral
−9.5…−10.1 / −13.8…−16.5 dB (recording −11.5 / −18.9; before −0.8…−1.8 / −2.9…−9.5), envelope jitter 14.5–15.7 / 4.3–5.2 %
(recording 10.4 / 5.2; before 33–35 / 23–29 %).

An unburned charge is also no longer scavenged as if it were a fresh delivery: by the time the exhaust opens it has been
compressed and expanded together with the residual, so it is a HOMOGENEOUS mixture and leaves with the perfect-mixing
purity, not the stratified π^n: `n_eff = 1 + (n − 1)·complete` for the next exhaust event (`scNe`, `misMix`). Without it a
misfire string kept almost all of its fresh charge, the next cycle burned 1.5–2× the charge and the misfire strings
locked in (the 36–60 % above).

### 7.4 Knock ("pingelen")

Knock matters for CR 11–12 engines (15 SL/Sprint, BT 50, Senior), for lean tuning, and for over-advanced timing. Use a Livengood-Wu integral on the unburned-zone temperature T_u (isentropic from p):

```
I = ∫ dt / τ(p,T_u),  τ = 17.68 ms · (ON/100)^3.402 · p[atm]^−1.7 · exp(3800/T_u)      [LIT: Douaud & Eyzat 1978, SAE 780080]
knock when I ≥ 1 before x_b ≥ 0.95 ; intensity ∝ (1 − x_b)·m_charge
```

The excitation drives a **cylinder cavity mode bank**: f_mn = α_mn·c_b/(π B), with α_10 = 1.841, α_20 = 3.054, α_01 = 3.832 [LIT], and burned-gas c_b ≈ 900–1000 m/s [EST]. Results [D]:

| bore | 38 mm | 40 mm | 44 mm | 46 mm |
|---|---|---|---|---|
| (1,0) mode | 13.9–15.4 kHz | 13.2–14.7 kHz | 12.0–13.3 kHz | 11.5–12.7 kHz |
| (2,0) mode | 23.0–25.6 kHz (above Nyquist at 44.1/48 kHz; drop it) | — | — | — |

- Damping τ ≈ 0.5–1 ms [EST]. The modes radiate mainly through the head and fins (structure path into the mechanical bank) and through the exhaust port only if EO comes during the ringing.
- The 44/45/46 mm rows are for kits and the CTX 80; they ring lower.
- **Drive shape (artifact-fixes A8, `twostroke.js`).** The end-gas burn does not enter the mode bank as a one-sample delta (which
  rang every mode at full strength and left a sample-rate click). It is a raised cosine of 0.1 ms (5 samples at 48 kHz),
  random sign and amplitude, normalised by the pulse's response at the (1,0) frequency (×6.1 for the A35's 38.5 mm bore),
  so the ping keeps the level the delta was calibrated to and only the ring-up changes. Test: `engine-lab-test` ART.6.

### 7.5 Ignition limits: no electronic cut (artifact-fixes A1)

A Tomos has no rev limiter. The magneto (APN 6, A35) and the D7's battery coil ignition have nothing that cuts the spark
at a set rpm, so the old hard cut (`rpm > limiter` → no spark, 250 rpm hysteresis) produced a 15 Hz fire/no-fire bang
and a 25–34 dB hot refire spark every few revolutions while revving (REALISM-OVERHAUL §1–2, A1). Now:

```
ign.limiter   'none' (default for magneto and battery) | 'soft' (a future CDI with a limiter) | 'hard' (the old cut; default
              only for a non-battery CDI without a declared limiter)
p_skip/rev =  0.6·x²                         x = (n − n_float)/Δn ∈ [0, 1]
              0.6 + 0.35·min(1, (x − 1)/0.5)  x > 1 (numerical guard, ≤ 0.95)
              + 0.3 if the host sets c.limiter (the sim's rev cap is heard as sign-off, not a cut)
n_float       ign.floatRpm, else 11 500 (magneto contact-breaker float [EST, CAL]) / 12 300 (battery coil dwell [EST])
Δn            ign.floatSpan, else 1000
'soft'        + a random skip ramp over the last 300 rpm below engine.limiter and 5° retard, no hysteresis
```

A skipped revolution is a random no-spark drawn from the event noise stream (`stats.floatSkips`, flags bit 8); the charge
stays in the cylinder exactly as after a misfire (§7.3). `engine.limiter` keeps its meaning for the host (gauges, sim) but
is not an ignition event. A cylinder kit with its own `limiter` (`kits-2t.js`) sets `ign.floatRpm = max(11 500, limiter − 500)`.

Why 11 500 and not the 8000 ± 700 first estimated: the rpm is already capped by what caps a real moped, inside the
model: the pipe goes off resonance, x_r rises and the §7.3 rule makes the engine sign off with ragged misfires, port
time-area runs out, friction rises (`fmepB·c_m²`). WOT brake torque of the stock APN 6 falls to 1.0 Nm at 9000, 0.5 Nm at
10 000 and ≈ 0 at 11 500. With the onset at 7300–10 000 the engine was held at 40–80 % random skips instead, and every
refire after a run of skips was a hot HF burst (D1 sparks on the APN 6 stock slow sweep 418 / 388 against 122 with no
skips; `build/sound-realism/artifact-fixes/float-sweep-*.log`). A single-lobe points cam (one break per revolution) is not
expected to float below 11–12k, so the float law is a guard above the natural cap for the magneto bikes. The D7 needs its
dwell law: without it the race pipes rev to 18.6–19.6k in neutral.

Measured (neutral WOT, free, `artifact-fixes/t9-v3.log`, ART.1): APN 6 10 970–11 480 rpm peak on all 7 exhausts, A35
11 100–11 700 on all 11, D7 13 290–13 770 (dwell skips 38–70 % at the top); 0 cut events; fire/no-fire line 1.1–2.8 dB
(D8; the cut gave 18–26 dB); APN 6 rolling road top speed 48.9 km/h through 4 gears (TN 48). This is above the "free-rev
max 7500–9000" first set in REALISM-OVERHAUL A1, which assumed float would cap the engine; see there (results).

**realism-fix-1: points bounce instead of skips (magneto).** evaluate-1 asked again for a free-rev ceiling of 7500–9000
(T9). A skip law with its onset at 7200–8200 rpm reaches it, but every skipped spark leaves its charge in the cylinder and
the next one refires a double charge: the survey's D1 sparks on the A35 rose 4–5× in `slowsweep` / `snapshut` / `rev`
(183 → 775–901 on slowsweep), exactly the "little pops" the user hears. Real contact breakers do not simply stop at the
float speed: the follower leaves the cam flank, the points open LATE and erratically, and the engine loses its work
before it starts missing. For the magneto (not the battery coil, which keeps its dwell skip law):

```
x = (n − n_float)/Δn               n_float 7000; Δn 2000 (APN 6) / 2600 (A35) (bikes.js ign.floatRpm / floatSpan) [EST]
spark late by δ = x·Δθ_b·u         u uniform (event stream), Δθ_b 80° (T2_FLOAT_RET) [EST, CAL on T9], added to the kernel delay
p_skip = 0 (x ≤ 1)                 the old 0.6 + 0.35·min(1, (x − 1)/0.5) guard above x = 1
```

A late break burns the charge after TDC (little work, no retained charge), so the rpm signs off without refires. Even
p_skip = 0.6·x⁴ left 3–7 refire sparks in a 2.5 s neutral WOT hold on the APN 6 nobaffle (0 without). The A35 (CR 9.1)
has the torque to ride past x = 1 at Δn 2000 (8–10 sparks per hold), hence its wider span. Measured (`revdown.mjs`, seeds
7 / 11): APN 6 free-rev max 8660–8880 rpm (stock / chamber), 0 skips; A35 9450–9680 (stock / chamber-open / straight),
≤ 1 % skips; neutral WOT hold sparks 0 on both (`wothold.mjs`). The A35's ceiling is 0.5–0.7k above the T9 range: a
lower onset or a stiffer retard puts it back into the skip guard. Survey D1 sparks `slowsweep / snapshut / rev`: APN 6
144 / 23 / 16 (evaluate-1) → 5 / 0 / 1, A35 183 / 50 / 30 → 7 / 7 / 2. Kits keep `max(floatRpm, limiter − 500)`.


### 7.6 Cycle-to-cycle variability (realism-core C1)

Before this step every revolution of a given operating point was the same: COV(IMEP) 0.4–0.5 % at the T1 cruise point,
harmonic COV 0.02–0.06 and phase wander 1–4° (REALISM-OVERHAUL §1). A real carburetted 50 cc two-stroke scatters from
cycle to cycle: the transfer streams separate differently, part of the fresh charge short-circuits into the exhaust,
fuel arrives as droplets and film, and the points scatter the spark. Each of these is now an **AR(1) sequence per
revolution** (`_c1Draw`, drawn in `_spark`, own noise stream `T2_S_CYC`):

```
ξ_k = ρ·ξ_{k−1} + √(1 − ρ²)·σ·g_k          g_k ≈ N(0, 1) (4-sum of uniforms)
σ   = σ_WOT + (σ_light − σ_WOT)·ℓ          ℓ = clamp((x̄_r − 0.2)/0.35, 0, 1), x̄_r the trapped residual smoothed 0.15/rev
```

| process | applied as | σ WOT | σ light | ρ |
|---|---|---|---|---|
| SC short circuit | σ_sc,k = σ̄_sc·exp(ξ − σ²/2), clamped 0…0.6 (purity law, §6) | 0.15 | 0.35 | 0.3 |
| N displacement exponent | n_k = n̄·clamp(1 + ξ, 0.5, 1.6) | 0.05 | 0.12 | 0.3 |
| TR transfer discharge | C_d,k = C_d·clamp(1 + ξ, 0.6, 1.4) (also in the transfer-duct velocity) | 0.04 | 0.10 | 0.3 |
| LAM fuel transport | λ_k = clamp(1 + ξ, 0.7, 1.3) × the carb's AFR (§9, C6) | 0.03 | 0.08 | 0.7 |
| IGN spark angle | ± ξ degrees; ×0.4 for CDI / battery coil (`batteryIgn`) | 0.6 | 1.2 | 0 |
| TRB turbulence u′ | burn duration × e^ξ, kernel delay × e^{1.5ξ}; σ × (1 + 2·max(0, x_r − 0.3)) | 0.08 | 0.20 | 0.2 |

[EST from Blair ch. 3–4: COV(IMEP) 3–8 % at WOT, 10–30 % at light load; CAL on the fs-699628 shimmer.] σ scales with
`phys.ccv`; `cal.c1 = 0` switches C1 off. The misfire rule (§7.3) sees the drawn λ and residual, so 4-stroking keeps its
memory (P(miss | miss) > P(miss | fire)).

Measured (REALISM-OVERHAUL §10): COV(IMEP) of fired cycles at APN 6 stock 5300 rpm / 4th 0.5 % → 3.6 % (engine-lab-test
RC.1; 0.77 % with `cal.c1 = 0`). C1 alone moved the 60–300 Hz shimmer of the T1 render only from ≈ 2 to 3 %: the
outlet's LF radiation is set by the mass delivered per revolution, which the gas exchange and the pipe average. The
shimmer and harmonic COV that now pass T1 (13 %, 0.30) come from C1 together with the bearing train (C5, §10) and the
ground image (C7). Road-load period jitter stays 0.10 % (T10 asks 0.15–1.0 %): with the bike and rider reflected
through 4th gear the crank cannot follow a 4 % per-revolution torque scatter.

**realism-fix-1.** Two things changed the LF numbers above:
- The bearing train no longer rings the block bank's discrete modes (§10): the T1 shimmer / harmonic COV / phase wander
  measured after the core were partly that train leaking through the 32 two-pole resonators into 60–300 Hz (a two-pole
  resonator passes its input below resonance at ≈ −15 dB). With the leak gone T1 is more periodic in the LF (shimmer
  60–300 Hz 5–7 %, harmonic COV 0.19–0.23, phase wander 17–19°, HNR 60–300 +11…+12 dB) — the honest C1 value. Doubling or
  tripling σ at WOT (`c1K` 2 / 3, a test knob, default 1) moved shimmer only 6.3 → 6.7 % and phase wander 18 → 22°.
- **Compliant driveline + road wander (T10).** In 'free' mode with a road load, clutch in and gear > 0, and a reflected
  vehicle inertia J_v > 4·J_c, the crank (J_c) and the vehicle (J_v) are joined by a torsional spring-damper (chain,
  cush drive, tyre): f_t 8 Hz, ζ 0.25 [EST], k = (2πf_t)²·J_m, c = 2ζ·2πf_t·J_m, J_m = J_c J_v/(J_c + J_v). The road /
  chain / rider speed wander ε (two one-poles at 2.5 Hz on a unit Gaussian, RMS 0.25 %, own stream `T2_S_DL`) scales the
  follow-mode PLL target. Follow-mode rpm sd 0.09 → 0.34–0.38 %, c2c jitter 0.15–0.17 % (T10 0.15–1.0 %).
- RC.1 now takes COV(IMEP) over revolutions away from a misfire (the logistic rule's rare cruise misfires and the 1.5×
  recovery cycle otherwise set it): 3.6 % with C1 on, 1.4 % off (the driveline mode and wander move the operating point).

### 7.7 Slow delivered-charge variation: the hand and the slide (realism-fix-2)

Evaluate-2 asked for slow (0.5–5 Hz) physical variation of the delivered charge that the pipe cannot average out. Two
sources are modelled; both act on the carburettor throat area, so the crankcase, the transfers and the pipe pass them on
cycle by cycle:

- **The hand on the grip.** Between the stops the twist grip wanders with the forearm / wrist hold error and the road
  input through the bars: σ_h = 1.5 % of the twist travel, band-passed 0.5–5 Hz (two one-poles at 5 Hz minus their
  one-pole at 0.5 Hz, the two-pole part normalised to unit RMS; own stream `T2_S_HAND`), weighted 4·t·(1 − t) so it is zero
  at the idle screw and the full stop, and off with the ignition [EST: wrist-angle hold error 0.5–2° on a ≈ 90° grip;
  isometric force-hold variability 1–3 %, Vaillancourt & Newell 2000]. `T2_HAND_SIG / F1 / F2`.
- **Slide flutter.** The piston slide of a Dell'Orto SHA / Bing is a loose fit in its bore and is shaken by the intake pulse
  and the engine: per revolution an AR(1) on the slide lift, σ_s 0.6 % (≈ 0.05 mm of 8 mm), ρ 0.85 (the slide stays cocked
  against one side for a few revolutions), not at the stops, not on a CV carb (`T2_SLIDE_SIG / RHO`, stream `T2_S_SL`,
  applied as `slK` on the throat area in `_control`).
- `cal.c1 = 0` switches both off together with the C1 AR(1) (`c1On`), so the RC.1 test can still show that the
  remaining cycle-to-cycle variation with C1 off stays under 1.5 % COV(IMEP).

Both are honest but small: at T1 they move the LF harmonic COV and HNR by less than the facade images of §7.8 (the
crankcase and the can integrate a 1.5 % area change into a ≈ 1 % IMEP change). They are kept because a held grip is never
still and the model's grip was (the host's throttle is a constant during a test hold).

### 7.8 The street: facade images that move while riding (realism-fix-2)

The default listener environment 'street' was a hard ground image + a static 4-line FDN (−10 dB). A village street is a
canyon: house fronts ≈ 5 m either side of the riding line [EST 8–12 m between facades], each a specular reflector
(R ≈ 0.85, rendered brick / plaster / glass) with gaps (yards, side streets, doors) and a setback that changes from house to
house. Two facade IMAGE SOURCES (at z = +5.0 and −5.5 m from the bike, mirror of the exhaust source position) are added per
ear, fed with the mono emission (all four sources), with their own fractional delays and gains:

- setback z_f(x) = z_f0 ± 0.8 m·n₁(x), n₁ an AR(1) in DISTANCE with correlation length 3 m followed by a one-pole of the
  same length (σ ≈ 0.8 m after the ×1.4 scale);
- strength R(x) = 0.85·clamp(0.6 + 0.5·1.4·n₂(x), 0, 1), n₂ the same process with 4 m (gaps and openings);
- x advances by the distance ridden (`c.speed` while rolling in gear, the automatic's own road speed `adV`); on the stand
  the facades are static (a fixed comb, the same as a real stand recording in a street).

Per control block (32 samples) the new delay / gain targets become per-sample ramps (no zipper, no step). At the side
listener the near facade's image is ≈ −10 dB re the direct sound with ±1–4 m/s of path rate (Doppler ≈ ±1 %): the moving
comb and phase that a recording of a riding moped always carries and that no static image network can make. 'garage',
'field', 'anechoic' and the rider / onboard listeners have no facade images. Constants `T2_FAC`, `T2_FAC_SZ / LZ / LR`,
stream `T2_S_FAC`, `_facUpdate`.

### 7.9 Bearing rattle: an impact-velocity law, tried and dropped (realism-fix-2)

The C5 bearing train (realism-core, realism-fix-1) has an impact amplitude ∝ ω only. A load reversal of rate F′ crosses the
radial clearance δ in t = (6·m·δ/F′)^⅓ and arrives at v = F′·t²/(2m) ∝ F′^⅓. Each revolution has two reversals:

- the combustion force step: F′ ∝ F_gas·ω (rise over a fixed crank angle), v_g ∝ (F_gas·ω)^⅓;
- the inertia reversal at TDC / BDC: F′ = m_rec·r·ω³, v_i ∝ ω (the existing law).

With m 0.1 kg and δ 15 µm [EST big-end radial clearance] the T1 cruise point (5300 rpm, 18 bar, F_gas 1920 N) gives
v_g 0.34 m/s and v_i 0.16 m/s; an amplitude ∝ √(v_g² + v_i²), normalised to the old law at T1, puts light-load high-speed
rattle ≈ 3 dB under the ω-only law and low-speed high-load rattle 3–5 dB over it. It was implemented and measured, and
**dropped**: the train is sparse at low speed (a few impacts per revolution), so 3–5 dB more per impact when pulling away
turned single impacts into audible clicks. The spark survey's D1 count with mechanics on rose while the exhaust-only count
stayed put (D7 roll 4 → 16, D7 Homoet 6P slowsweep 121 → 170; with the ω law in the same tree 3 and 86). A 3 dB lower
train level (tried to bring T1's 1–3 kHz HNR −17…−20 dB toward the recording's −10 ± 4) was dropped for the same reason:
the rattle is the HF floor the exhaust pulse fronts sit on (4-scenario survey subset, impact law, no rear shade: APN 6 / A35 / D7 14 / 22 / 406 sparks at level 1.0 →
23 / 43 / 505 at 0.7). A
load-dependent rattle needs a denser, smaller-impact train first (more contact events per revolution), not a louder one.

### 7.10 Bearing rattle at low speed: squeeze-film cushioning, tried and dropped (tomos-round2)

The ω law of §7.9 stays: impact rate ∝ N (RC.4), amplitude ∝ ω, so the rattle power grows as N³.

The tried addition was a cushioning law. Before metal meets metal in a big-end or main-bearing clearance, the oil film
has to be squeezed out. Its damping force grows as v/h³. A slow take-up is caught by the film and a fast one goes through.
That is a first-order high-pass in speed on the impulse that reaches the case:

    a_imp = a_ω · x² / (1 + x²),   x = N / N_f

It was motivated by an ablation at the APN 6 YouTube points. At the idle and rider-camera points the bearing train
alone made 0.5–8 kHz, 10–18 dB over the exhaust. A swap to the expansion chamber moved the model's idle by only 0.8 dB(A),
against +3.6 dB(A) for the real MF Power vs original swap (iUGm-vXl2qs).

**N_f 3200** took 2–8 kHz 7–10 dB under all three handheld stock idles (2–4 kHz −13.9 re 60–200 Hz against
−5.4…−12.9 real).

**N_f 1200** kept the bands inside the recordings (1–2 kHz −4.4 → −5.1, real −11.6 / −9.4 / −0.6). It still cost the
harmonic-amplitude COV 1–4 of the idles 0.04: 0.51–0.53 → 0.47–0.49, against 0.49–0.60 real. The rattle's cycle-to-cycle
level changes are part of what a listener (and cycana) hears as an irregular idle.

Both were dropped. With the one-third-octave tilts of the APN 6's own idles already inside their spread, the data do not
ask for less rattle at idle. They ask for more exhaust-borne HF per firing (§19). The low exhaust-swap step at idle is an
exhaust-side gap, not a rattle excess.

A bearing rate concentrated harder on the load events was also tried and dropped. It used
λ = λ̄·(0.1 + 0.9·|dF/dt|/⟨|dF/dt|⟩) with cap 12, instead of 0.35 / 0.65 with cap 6. It moved the idle 2 kHz kurtosis
only 4.5 → 4.6 (recordings 8–12).

### 7.11 The rider's body over the engine (tomos-round2)

On a moped the rider sits right over the crankcase. An ear above the seat sits within the rider's footprint over the
case: the helmet preset, or a camera on the rider's chest or helmet. The test is |Δx| < 0.7 m and |Δz| < 0.45 m from
the engine source, and at least 0.6 m above it.

Such an ear hears the case through and around the seat, thighs and torso. That is a thick, absorbing screen right at
the source, with Fresnel number ≫ 1 above 1 kHz: −10…−15 dB [Maekawa]. The engine path (source 3) gets 0.85 of its
1.4 kHz low-pass mix (`T2_RZ_SHADE`, the same `lShade` mechanism as the rear shade, −16 dB at HF). The exhaust and intake
paths are untouched: the outlet has a free line to the side, under the feet.

Calibration: APN 6 rider-camera WOT (Bt_Sy7ssfyk, three pulls). The model had the bearing train and case 8 dB(A) over
the exhaust at the rider's head.

| re 60–200 Hz | before | after | recording |
|---|---|---|---|
| 1–2 kHz | +2.5 / +2.2 / −0.1 dB | +0.4 / +0.1 / −2.2 dB | −4.9 / −0.2 / −2.4 dB |
| 2–4 kHz | +1.7 / +1.4 / −0.6 dB | −1.2 / −1.6 / −3.0 dB | −11.7 / −6.4 / −6.5 dB |

The camera housing's HF loss is unknown, so the screen is the EST Maekawa value and is not fitted harder.

An engine ground-image cut (× 0.3) was tried with it and dropped: it took 0.5–1 kHz 1.2 dB further from the recordings.
Even without it, 0.5–1 kHz at the rider camera loses ≈ 1 dB (bt104 +3.2 → +2.1 dB against +2.5…+7.5 real). The model's
0.5–2 kHz "body" deficit is in the exhaust and intake paths (CALIBRATION §21.4 gap 3), not in the case.

### 7.12 Idle: the pilot circuit's fuel scatter and the idle screw (tomos-round2)

With the slide on its stop, every gram of fuel comes through the pilot jet. It meters at a few mbar of depression into an
emulsion tube. At idle air speed the fuel is barely atomised: it arrives in slugs and droplets and wets the crankcase
puddle. The delivered λ then scatters far more per revolution than on the main circuit.

C1's LAM draw (§7.6, AR(1) ρ 0.7) gets its σ × `T2_PILOT_LAM` = 2.2 while the throttle is shut. At idle that is
σ_λ 0.08 → 0.18, inside the ±30 % clamp. The basis:

- [EST] 2T idle COV(IMEP) is 20–40 % [Blair ch. 4];
- [CAL] the four APN 6 YouTube idles (CALIBRATION.md §23).

It acts at idle and on closed-throttle overrun only, so the part-throttle and WOT points do not move. The APN 6 misfire
share at idle goes 0.20 → 0.24.

The idle screw was re-set at the same time. With abyp 1.7e-6 the APN 6 settled at ≈ 1570 rpm against its set 1700: the
trim moves the screw only after 3 s settled, with τ ≈ 3 s per 10 %. The four YouTube idles read 1592–1777 rpm by the
same cycle tracker. The new values:

| engine | abyp | free idle |
|---|---|---|
| APN 6 | 1.9e-6 | 1627–1737 rpm over 3 seeds |
| APN 6S kit | × 1.28 (`abypK`, kits-2t.js) | 1687–1691 rpm over 2 seeds, lowest dip 897; was 790–1300 with stalls |

The CR 9 head has a larger closed-throttle compression / pumping loss, so its screw needs turning out further.

The two changes come as a pair. Running the idle at the right speed alone made it more regular than the recordings: the
harmonic COV 1–4 of the four clips went 0.51–0.53 → 0.45–0.50 against 0.49–0.60 real. A 1570 rpm idle had been hiding
too little scatter by sitting nearer the stall. The pilot scatter restores it at the right speed.

## 8. Exhaust: stock baffled silencers and tuned expansion chambers

### 8.1 Gas temperature and wave speed

TF-EXP gives [C]:
- "Wanneer de uitlaat opent … ruim boven 980 °C … geluidssnelheid wel 760 m/s" (p.16);
- the coolest part is ~425 °C with c "nog boven de 450 m/s" (p.16);
- "510 m/s als gemiddelde geluidssnelheid in de pijp en 360 m/s voor het brandstofmengsel … uitlaatgastemperatuur … 520 °C" (p.17).

The ideal-gas c at 520 °C is 557–564 m/s [D], so the PDF's 510 m/s design value is an "effective" speed, not c(T).

**Decision.** The waveguide computes c from T(x) per segment (`Chain.updateGas`). Make the temperature profile per-spec: T(x) = T_amb + (T_port − T_amb)·exp(−x/ℓ_T), where ℓ_T is a new spec field (model.js hard-codes 2.6 m).
- Calibrate T_port and ℓ_T so that the **simulated peak-power rpm equals the factory rated rpm** (§16.1).
- Starting values: T_port 800–900 K, ℓ_T 2–3 m [EST].
- Do not use 510 m/s directly.

### 8.2 Stock silencers (APN, A3, A35, A55, 14, BT)

Factory facts [F]:
- **APN 4:** exhaust 217.748 with baffle "zaslonka" 213.280 and end piece 211.697 (apn MODELING-SHEET).
- **APN 6:** service text "Odvijte matico na koncu izpušne cevi, snemite končnik in dušilnik" (TN-APN6). There is a removable end piece and damper insert.
- **A3MS/ML:** silencer 209.180 with baffle tube 207.102, sealed by cord 207.103 (OBN-A3MS-1985 p.20).
- **A35:** "one-piece welded steel pipe with removable baffle" (WM-A35 p.36); assembly 227 571 with baffle tube 227 565 (OBN-A35SLSL p.9).
- **Pipe diameters:** US A3 SP Ø26 mm, restricted GM Ø22 mm (US-A3-ERM p.5).
- **A55:** ~20 mm ID (45 km/h) / 17 mm S-bend (25 km/h) (TF-SMTUNE [C]).

No internal dimensions are published for any of them. Proposed network, all lengths and volumes [EST], built with the existing parts:

```
port duct (Ø24→Ø22/26, 50 mm, in cylinder)
 → header Ø22 (restricted) / Ø26 (SP) / Ø20 (A55 45) / Ø17 (A55 25), L 0.30–0.45 m, 2–3 segments
 → can: expansion to Ø55–65 mm, L 0.25–0.35 m   (J_KL area step with Borda-Carnot loss)
 → perforated baffle tube Ø14–18 mm inside the can (J_SCREEN, open-area 0.15–0.3) + annular shell (J_VOLUME, R>0 if packed)
 → end piece / tail orifice Ø12–16 mm (J_ORIFICE)  → radiating end
restricted (25 km/h / NL snor) variants: add a restrictor orifice Ø10–14 mm [EST] after the header
```

Sound targets:
- fs-699628 "Old Tomos": steady ~5300 rpm [D, not verified], centroid ~970 Hz.
- fs-488695 Simson Schwalbe: centroid ~1.3 kHz, very clean SHR −23.5 dB.
- fs-787922 Tomos Automatic pass-by: ~2700 rpm cruise [D].

### 8.3 Expansion chamber: geometry → waveguide

**Anatomy** (TF-EXP p.2–3 [C]):
- header ("voorbocht") with a ~1.7° half-angle (3.4° included);
- diffuser at ~7° (14° included), sometimes in 2 stages;
- belly ("middenstuk"), straight;
- reflector ("reflector/eindconus") at ~12° (24° included); p.12 gives 14–20°;
- tailpipe/stinger;
- silencer ("dempergedeelte").

**Design rules** (TF-EXP [C]), used by the configurator to generate plausible pipes when only the brand and inlet Ø are known:

| rule | value | page |
|---|---|---|
| tuned length L_t (port edge → middle of the reflector cone, cone extended to its apex) | L_t = E_o·c/N, with the unit constant made explicit: **L_t[m] = c[m/s]·E_o[°]/(12·N[rpm])** [D] | p.23 |
| header length | blowdown[°]·920 m/s/(12·N) → 0.22–0.30 m [D] | p.24 |
| header Ø | 10–15 % larger than the port (racing); Blair flange area 1.05–1.10 × port area | p.23 |
| belly/header area ratio | 6–7:1 (1970s) → 10:1 and growing | p.12 |
| belly | length ≥ 0.14·L, Ø ≈ 2.9·d1 ("Dr Frits") | p.24 |
| tailpipe (stinger) | Ø 0.58–0.62 × header Ø, length ≈ 12 × its own Ø | p.26 |
| EX duration for a standing-wave ("turbo") effect | ≥ 192° | p.22 |
| flat 180° baffle (no reflector cone) | on stock road 2Ts, e.g. Kreidler RS | p.12 |

**Tuned-length table** [D], with c = 510 m/s as the TF-EXP design value. In the simulator, c comes from T(x), so use these only to place the reflector before calibration:

| case | E_o | N | L_t |
|---|---|---|---|
| A35 stock ports, "pipe at rated" | 135° | 5200 | 1.10 m |
| APN 6 stock ports | 135° [EST] | 5000 | 1.15 m |
| 15 SL / BT 50 | 175° [EST] | 8200 | 0.91 m |
| tuned 50/65 | 180° | 8000 | 0.96 m |
| tuned 50/70 | 190° | 10000 | 0.81 m |
| race | 195° | 12000 | 0.69 m |

**Worked example: Homoet 6P** (Kreidler "12,5 pk"), TF-EXP p.31 [C]: header Ø28 × 130; cone 28→42 × 180; cone 42→85 × 190; belly Ø85 × 60; end cone 85→16 × 180; tailpipe Ø16 × 160, perforated, packed with glass/rock wool; 1 mm sheet.
- Reflector cone extended to its apex: 180·85/(85 − 16) = 221.7 mm, so its middle is at 110.9 mm.
- L_t = 130 + 180 + 190 + 60 + 110.9 = 671 mm, plus a port duct of 40–60 mm [EST] = **0.71–0.73 m** [D].
- With an assumed E_o of 190° and c 510 m/s, N = 510·190/(12·0.72) ≈ **11.2k rpm** [D]. That is plausible for a 12.5 pk Kreidler.

Other example (p.31 [C]): Samba (Minarelli horizontal) belly outer Ø 100 mm (50 cc) / 122.5 mm (70 cc), belly length 62 / 75 mm.

**Discretisation (tier high: staircase).**
- Split every section into cylindrical segments of Δx = 20–30 mm, with each segment's diameter equal to the section's mean diameter. The constraint is Δx ≥ c/fs = 10.6 mm at 510 m/s, or 12.5 mm at 600 m/s; the `Chain` minimum delay is 1 sample.
- The Homoet 6P then needs 6 + 8 + 8 + 3 + 8 + 6 ≈ **39 segments**. A typical moped pipe needs 24–32.
- Junctions between cone steps are **lossless** (`junc.lossless = true`). Otherwise the existing Borda-Carnot rule (sg < 0.9) charges a sudden-expansion loss at every small step: for a 28→42 cone in 7 steps, the area ratio per step is 1.123 (sg = 0.89), and the summed loss is far too large.
- Add the real diffuser loss instead as a distributed K per step: K_cone ≈ 0.15–0.3 × (1 − A₁/A₂)² [EST; diffuser efficiency LIT].
- **Fractional delays:** `Chain.read` interpolates linearly, which low-passes each segment slightly. Choose Δx per section so that N = Δx·fs/c is close to an integer at the design temperature. The residual high-frequency loss is acceptable because the pipe's own loss filter dominates.
- **Capacity:** `Chain` has MAXSEG = 16, which is too few. Two options:
  - (a) run 2T exhausts on the graph `Net` (multicyl.js: 64 segments, 32 branches);
  - (b) raise `MAXSEG` to 40. Memory: 40 × 2 × 1024 × 8 B ≈ 0.66 MB per chain. Option (b) is the smaller change for a single.
- **Finite-amplitude propagation:** set `phys.shock = 1`. TF-EXP p.5 states the suction pulse reaches −0.5 bar. The blowdown pulse is of the order of +0.5…1 bar [EST], so wave steepening is physical and audible ("crack" on the pipe).

**Discretisation (tier medium: conical waveguide).** Each cone becomes one conical section [LIT: Välimäki & Karjalainen, "Digital waveguide modeling of wind instrument bores constructed of truncated cones", ICMC 1994, pp. 423–430].
- Spherical waves: p = f(t − r/c)/r.
- At each taper discontinuity there is a one-pole scattering filter: the junction reflectance depends on the difference of the inverse apex distances (1/r₁ − 1/r₂).
- That gives 6–8 sections instead of 39, plus 1-pole filters (≈ 20 ns each).
- Mean flow (DC) and the Newton port coupling stay as in `Chain`, because the first section (header) is nearly cylindrical.
- Use it for mobile, and compare its spectra with tier high in the test bench (§17).

### 8.4 Stinger, packing, outlet

- **Stinger:** a cylinder segment (Ø 0.58–0.62 × header Ø) with a J_ORIFICE (Cd·A) at its entrance. Its small area reflects strongly back into the belly, which sets the Q of the chamber resonances and the mean back-pressure (it heats the pipe).
- **Packed silencer after the stinger** (Homoet "geperforeerd … gedempt met glas of steenwol"): J_SCREEN with open-area σ plus J_VOLUME with R > 0, which is exactly the existing "packed shell behind a perforated core" junction.
- **Open stinger** (race, D7/D-9): radiate directly. The existing radiating end with the inflow nonlinearity applies.

### 8.5 Shell ring modes (metallic "ping")

A 1 mm sheet chamber rings. The membrane ring frequency of an 85 mm belly is f_ring = c_L/(πD) = 5292/(π·0.085) = **19.8 kHz** [D, with c_L = sqrt(E/(ρ(1−ν²))) for steel]. So the audible "tin" comes from the lower circumferential bending modes and the cone panels.

Model: a bank of **4–6 two-pole resonators** at 1.5–6 kHz, Q 30–80 [EST], excited by dp_belly/dt with gain g_shell [EST]. Calibrate against WWS D7 (centroid 2.1 kHz, open chamber) and fs-127592 Metrakit. Stock silencers use 1–2 heavily damped modes (Q ≈ 10).

### 8.6 "Ring-ding" and "on the pipe": what the model must reproduce

**"Ring-ding" (design interpretation, not a sourced definition)** is the light-load and idle sound of a piped 2T. It has three causes:
1. Irregular firing (§7.3).
2. Each strong pulse rings the chamber's longitudinal modes. For a closed-ish reflector with an open stinger, f ≈ c/(4L)…c/(2L) = 116–364 Hz for L = 0.7–1.1 m at 510 m/s [D].
3. The shell modes (§8.5) add the metallic "ding".

All three emerge from the physics above. No extra effect is allowed.

**"Coming on the pipe."**
- When the reflector's compression wave returns during the window between TC and EC, i.e. round-trip time 2L/c ≈ E_o/(6N) s, the plugging pulse raises trapped mass: TE and torque jump.
- At the same time, the suction wave from the diffuser lowers the cylinder pressure at TO, which pulls more transfer flow.
- In sound, the firing pulse sharpens and its level jumps 4–8 dB [EST]; the spectral centroid rises as well.
- Calibration: the factory torque curve where it exists (only peak points: 3.5 Nm @3500 A35, 4.02 Nm @3500 APN 6) and the run-up recordings: WWS D7 to ~10.7k, fs-127592 to ~13.4k, fs-140384 to ~12.4k rpm [D].

### 8.7 Afterfire, jet noise

These are reused unchanged. For a 2T, the short-circuit HC (σ·ṁ_tr) feeds Fpipe continuously, so overrun pops are more frequent than on a 4T. Cap them with the existing popScale. Jet noise ∝ u⁴ at the stinger, whose velocity is higher than a 4T can's, gives the "hiss" of a race pipe.

**Ignition source (realism-fix-2).** A pocket of unburned HC + O₂ in the header is lit by the burned gas of the next FIRED
blow-down (1100–1400 K), not by the pipe wall. That gas loses its heat to the Ø20–24 mm header in τ_g = ρ·c_p·D/(4h) ≈
0.05–0.1 s [D: h ≈ 40–80 W/m²K in pulsating pipe flow] and is pushed out by the next deliveries, so the temperature that
lights a pocket relaxes from T_port toward the wall, T_w = T_amb + 0.55·(T_port − T_amb) [EST: header flange 350–450 °C at
cruise; a moped header never glows], with the age of the last fired blow-down: T_ig = T_w + (T_port − T_w)·e^{−age/τ_g},
τ_g 0.07 s (`T2_IGK_TAU`, `T2_IGK_WALL`; `igK` set to 1 at every fired exhaust opening). Before, the slow port-gas
temperature T_port (τ 6 s) lit the pocket directly, so after the kill switch the engine — still turning and pumping
fresh mixture — popped 2–5 times on every run-down (offline repro: 57 pops in 24 kill run-downs; live evaluate-2: 16 / 17
kill-phase pops APN 6 / A35 over the exhaust set). A running engine keeps its overrun crackle: a misfire string is lit by
the next fired cycle, which resets the kernel.

### 8.8 Finite-amplitude read and segmentation (artifact-fixes A2)

The shock option (`shock` per exhaust, `phys.shock`) shortens a sample's delay with its own amplitude,
N = N₀/(1 + k_q·p'), so compressions overtake the wave ahead of them. The old read moved the read position by whatever the
new delay said. Forward moves of 8–17 samples in one sample (long, lumped stock and nobaffle headers; A35 worst) dropped
the skipped samples. Their mass flux vanished, the read left an unlimited step, and the dQ/dt radiation turned the step
into a one-sample spike (59 080 forward jumps > 1 sample in the artifact-hunt survey). Now (`t2ShockRead` in
`twostroke.js`, `Net.read` in `multicyl.js`, `Chain.read` in `model.js`; the 4T default `nl = 0` never runs it):

- **Equal-area read.** The read position may move at most 2 samples per sample (delay ≥ previous − 1), symmetric with the
  existing backward cap of +0.95. When it moves by a > 1 (w = a − 1 > 0.1 in `t2ShockRead`, > 1.1 in `Net`/`Chain`),
  the output is the mean of the linear interpolant over [p − w, p] (`lineBoxMean`, exact). This is Whitham's equal-area
  rule in discrete form: overtaken samples merge into the front instead of vanishing. The box width is a − 1, not a, so
  it is continuous with the point read at a = 1: a full-width box switched on and off per sample made the idle noisier
  (APN 6 homoet4p idle sparks 1 → 106).
- **Segmentation.** Straight pipe parts longer than 0.10 m without a `lined` or `lossFilter` part are split into
  ⌈L/0.10⌉ equal segments (`networks-2t.js` `SEG_MAX`), with the part's loss shared so the whole part keeps its total
  (`segLoss`: g^(m/n), 1 − (1 − k)^(m/n)); the junction loss stays on the first segment. This replaces the old 0.35/0.65
  split. N₀ per segment falls from 40–60 to about 9 samples, and the steepening per segment with it.

Measured: max read advance 1.57–1.98 samples/sample (ART.2; was 8–17); forward jumps > 1 sample 59 080 → 0 in the
survey; WOT torque of the stock APN 6 unchanged within 1 %. What remains: the front itself is still steep, so a refire
after a misfire (a double charge) radiates a broadband edge. Those D1 hits vanish with a linear pipe on the same renders
(APN 6 nobaffle 'rev' 92 → 6, D7 homoet6p-open 87 → 0; `artifact-fixes/scripts/linear-check.mjs`). Whether k_q is too
strong for 50 cc pulse amplitudes is a calibration question for the shock onset (CALIBRATION §17), not a read defect.


### 8.9 Flow-noise sources inside the waveguide (realism-core C2–C4)

The broadband part of the sound used to be a set of filtered noises added after the pipe (port-jet K_VJ, a tail band-pass
pair). They were nearly periodic (HNR 3–8 kHz +12 dB on the T1 render against −25 dB real) and did not care which pipe was
fitted. Now every flow-noise source is a pressure injected **into the waveguide graph**, so the pipe filters it: a packed
can absorbs it, a straight pipe lets it out, a chamber colours it, and an exhaust swap changes the hiss by construction.

Common parts:
- **Band noise.** Unit-RMS noise from the source's own xorshift stream through a TPT state-variable band-pass, Q 0.7,
  centred on the Strouhal frequency f_c = St·U/D, St 0.2 [LIT Lighthill / Tam], normalised by k·v₁·√(3Q/(π f_c/fs)) so
  its RMS stays 1 as f_c moves (`_svfBN`; 1.00 / 0.97 / 0.84 at 300 Hz / 1 kHz / 4 kHz, RC.2).
- **Turbulence as a state.** Each source carries a 0-D turbulent kinetic energy (`_tke`):
  `dk/dt = (C_p·u³ − k^{3/2})/L`, C_p = 10⁻³ (a steady jet settles at √k = 0.1·u), L = 2 × the hole / port hydraulic
  diameter (≥ 10 mm). The source uses u_e² = k/0.01. A sustained flow makes full noise; a 1 ms refire spike through an
  idling engine's tail orifice raises it only partly, and the eddies outlive the pulse (the real in-cycle 3–8 kHz energy
  gap is only 4.7–6.6 dB). With the instantaneous flow, or with a fast-rise / exponential-decay smoother, every idle
  refire was an HF burst (APN 6 idle at the exhaust: kurtosis > 2 kHz 26–34, 12–19 clicks/s).
- **Level law: U², not U²·(U/c)^a.** All three are in-duct sources below the first cross-mode cut-on
  (1.84c/πD ≥ 14 kHz for every Tomos pipe). There a compact flow dipole radiates plane waves with power ∝ U⁴, so the
  pressure is ∝ ρU² (Nelson & Morfey, JSV 1981 [LIT]). The design's extra (U/c)^a (a = 1) turned every refire flow
  peak into a burst (APN 6 3570 rpm kurtosis 3–10 kHz 6.5 → 45, 15 clicks/s).

| source | where | pressure | f_c |
|---|---|---|---|
| C2 port blow-down jet | added to the exhaust-port incident wave (`X.fin0`), accumulated over the gas-exchange sub-steps | K_PJ·ρ_j·u_e²·√(A_ex/A_pipe)·[1 + K_SH·max(0, NPR − 1.89)], U_j = min(√(2Δp/ρ_j), c*) | St·U_j/D_h, D_h of the open port window |
| C3 screen / orifice dipole | ±p/2 into the forward / backward delay lines either side of every `GJ_ORI` / `GJ_SCR` junction (≤ 3), after the scatter | ½·K_PD·ρ·u_e², u_h = \|q_j\|/A_open (orifice π/4·d²·C_d; screen 0.75·open·A) | St·u_h/d (orifice d, screen hole 7 mm [EST]) |
| C4 outlet jet | at each outlet, after the radiation filter | K_OJ·u⁴·D_out (Lighthill), u = forward outlet velocity ≤ 320 m/s | St·max(u, 5)/D_out |

Constants: K_PJ 0.0075, K_SH 0.5, K_PD 0.08, K_OJ 2.5·10⁻⁸ [CAL jointly on T1 fs-699628 and T2 fs-488695; per bike
`cal.kPJ / kSH / kPD / kOJ`]. K_PJ was 0.03 until the spark survey: through a straight pipe nothing filters the HF, and
a fired idle cycle's choked blow-down (U_j = c*) stood 12–26 dB over the 4-stroked ones (≈ 300 m/s), so D1 counted
164 sparks in 10 s of APN 6 straight idle (68 before the core); at 0.0075 it is 52 and the T1 / T2 / T3 pass counts do
not change, because the stock can's HF comes from C3 at its damper orifices (RC.3: +2.1 dB at 3–8 kHz at 5300 / 4th).
C4 replaced the old tail band-pass pair; at these outlet velocities (stock 93 m/s, nobaffle 128 m/s p90 at WOT) it adds
< 0.1 dB(A), so the outlet hiss of an open pipe is mostly C2 through the pipe.

Measured (REALISM-OVERHAUL §10): T1 APN 6 4–8 / 8–16 kHz tilt −25 / −40 → −11 / −9 dB (real −4.5 / −9.3), HNR 3–8 kHz
−1 → −26 dB (real −25); T2 6950 kurtosis 3–10 kHz 18 → 4.6, clicks 17 → 0 /s. §8.7's jet noise is superseded by C4.

---

## 9. Intake system

- **Carb** (choose the bore per model, [F]):
  - Bing 12 mm: APN 4 "Ø 12 mm", OM-APN4 p.9; Colibri.
  - Bing 1/12/346 or Dell'Orto SHA 14-12P: APN 6.
  - Encarwi A85 or SHA 14-12: A3.
  - SHA 14/12: A35.
  - PHVA 14 / PHVA 10: A55 45 / 25.
  - Bing 1/13/11: 14.
  - Bing 1/18/23 18 mm: 15 SL, BT 50.
  - Bing 18/12/110: AT/ATX.
  - Dell'Orto VHB 26: Senior.
  - Bing 21/20/128: CTX 80.
- The slide-carb model already exists (`carb: 'slide'`).
- The intake chain runs from the carb mouth to the crankcase port (piston-port) or the reed. The **intake silencer / air box** is from the factory parts: A3 219.373 (OBN-A3MS-1985) [F]. 15 SL/Sprint has an intake silencer (t14_t15) [F].
- The mixture wave speed is ~360 m/s (TF-EXP p.17 [C]). The intake runs cold (293–320 K).


### 9.1 Carburettor circuits and wall film (realism-core C6)

The AFR used to come from a fixed table (WOT 12.8, a fixed lean 15.5 at a shut throttle). A slide carb has two
circuits and the fuel does not arrive with the air:

```
main  (needle + main jet, slide open):    AFR_main(t)  = afr0 + 0.9 − 0.9·min(1, 1.5 t)      (former table, CAL to WOT 12.8)
pilot (outlet behind the slide):          AFR_pilot    = 12.2·√(Δp_idle / Δp̄)               Δp_idle 15 kPa [CAL, APN 6 probe]
blend by slide lift                        w = clamp((t − 0.03)/0.12, 0, 1)
wall film (runner + crankcase puddle):     dM_f/dt = X·ṁ_f − M_f/τ_f,   ṁ_f,case = (1 − X)·ṁ_f + M_f/τ_f
                                           X 0.3, τ_f = 0.3 s·√(ṁ_ref/ṁ_a) clamped 0.1–3 s, ṁ_ref = 0.6·ρ·V_d·5000/60
```

The pilot's fuel grows with the runner depression (√Δp orifice law) while the air through the closed slide does not, so
the overrun runs rich (Δp̄ 26–29 kPa) instead of lean. The film steals fuel on a tip-in (the first cycles run lean
and the sound swells) and returns it on the overrun (irregular rich firing, the two-stroke burble). `_carb` runs at the
start of each control block on the block means of the positive intake mass flow and the port depression; below 700 rpm
(cranking) the AFR is 9.5 (choke / tickler). Aquino SAE 810494 [LIT] for the film; X, τ_f [EST, CAL on the D7 attack];
per bike `cal.filmX`, `cal.filmTau`, `cal.pilotDp`. The AFR is multiplied by C1's λ_k (§7.6) and feeds the misfire rule.

Measured (APN 6 stock, neutral, RC.5): idle AFR 12.0, tip-in lean peak 15.5, overrun minimum 7.5 (film flash-off).

**realism-fix-1: pilot jet law, slow closed-throttle burn, idle trim, accessory drag.**
- The pilot circuit's fuel follows the pressure drop across the pilot jet, which is the runner depression minus the
  emulsion / air-bleed head Δp₀, and saturates once the jet chokes on fuel (Δp_ch); the air through the closed slide grows
  with √Δp. `AFR_pilot = 12.2·√((Δp_pil − Δp₀)/Δp_pil · min(Δp, Δp_ch)/(Δp − Δp₀))`, Δp₀ 1.5 kPa, Δp_ch 20 kPa,
  Δp ≥ Δp₀ + 0.5 kPa [EST]. The old `12.2·√(Δp_pil/Δp)` leaned the idle to AFR 17 at 600 rpm, so every rev-down that
  undershot stalled (15/16 trials on the APN 6, evaluate-1).
- Slow burn of a quiescent charge: Δθ_burn ×= 1 + k_lam·(n/6000)·(1 − ψ), ψ = clamp(DR·n/1500, 0, 1), k_lam 2.5
  (`cal.burnLam`) [EST, CAL on T8]. With the slide shut the transfer jets are weak, the flame is closer to laminar and its
  burn TIME is roughly fixed, so the overrun burn runs past EO: little work, a late-burn bark. The APN 6 rev-down 5500 →
  3000 went from 1018–1214 to 1544–1950 rpm/s (blip 6000: 1581–1853; T8 1500–3500). Cruise and WOT are unchanged.
- Idle trim (A5) integrates only on a settled idle: shut ≥ 3 s, |dω̄/dt| < 10.5 rad/s², idle within 0.6–1.4× the set
  idle, rate ×0.35 in free mode; it used to wind in during a slow run-down and caused the undershoot that stalled.
- Accessory drag ∝ N²: `fan.drag6k` (APN 6 radial blower 0.09 Nm at 6000) + `cal.accDrag6k` (primary gears / clutch
  churning + lighting coil, 0.06 Nm) [EST]; also in the reported brake torque.
- `cal.abyp` 1.2e-6 → 1.7e-6 (APN 6, A35): the idle-air gap, so a blip falls back to idle. D7: J 0.0025 → 0.0033,
  fmep0 0.4 → 0.3, fmepA 0.03 → 0.02 (rev-down 10k → 6k 2783–2820 → 2107–2209 rpm/s, T4 1490–2480).
- Stalls after a rev in neutral (stallq: APN 6 stock / nobaffle / 15 SLC / chamber, A35 stock × blip 3500 / 4500 / 6000 /
  8000 / hold 0.3, and the D7 chamber, × 4 seeds): 0 / 120 (evaluate-1: 15 / 16 on the APN 6).

**realism-review (2026-12-18): the idle screw is reset for a cylinder kit.** `cal.abyp` is the idle-air gap set for
the stock 49–50 cc cylinder. A bigger kit kept the 49 cc gap, so it got about 49/V_d of the idle charge it needs. A
mechanic who fits a kit turns the idle screw out, so `applyTwoStrokeKit` (`kits-2t.js`) now scales the gap with the swept
volume: `abyp' = abyp·V_d'/V_d` [D]. With that, the idle charge per cc and the trapped-charge fraction stay as before.
The A5 trim (0.6–1.6× the set gap, from 3 s after the throttle shuts) could not cure the old gap. The engine died after
the kick start, before the trim began. Kick start, 3 s shut, a 2.5 s ramp to WOT in 50 ms slider steps, 4 blips, × 4
seeds, cold and warm (`build/sound-realism/realism-review/scripts/kitstall.mjs`):

| kit | before (stalls) | after |
|---|---|---|
| APN 6 + Airsal 74 (47 mm, ×1.53 air), Bing 12 / 14 / 15 / SHA 16, stock or chamber pipe | cold 25 / 32, warm 26 / 32 (pre-realism tree: 11 / 32, 17 / 32); minimum idle 570–900 rpm when it lived | 0 / 64; minimum 1020–1740 rpm |
| APN 6 overbored 42 mm (×1.22) | cold 2 / 32, warm 0 / 24; minimum 1040–1480 | 0 / 64; minimum 1360–1830 |
| A35 + Airsal 65 / Alukit 70 / Parmakit 70 (×1.34 / ×1.40 / ×1.40) | cold 2 / 1 / 1 of 32; minimum 540–1520 | 0 / 192 (cold + warm); minimum 1480–2200 |

The same kick-start stall happened live in the Engine Lab (APN 6S + Bing 15, first job of the kit capture). The APN 6
Airsal 74 runs died in the pre-realism tree too (`artifact-fixes/base`), so this is an old defect. The realism rounds made
it more frequent, because they lowered the kit idles (overbore 42 minimum 1370–1830 → 1040–1270). The APN 6S cylinder
keeps its swept volume and gap. It idles at 790–1300 rpm against the 1700 target, but it does not stall (64 runs), so it
is left as it is. Stock engines (kit = stock) do not change.

---

## 10. Mechanical and other sources

| source | 2T treatment | parameters |
|---|---|---|
| valve train | **none**: remove valve ticks and cam/timing-chain whine | — |
| piston slap + ring over ports | tick when a ring passes a port edge (EO, EC, TO, TC) and slap at TDC/BDC side change; ported liners are noisier | gain [EST] |
| contact pulses (artifact-fixes A3/A4) | slap, ring-over-port and reed seat/stop impacts are finite contacts, not one-sample deltas: half-sine force pulses of area A summed into short rings (512 samples) that feed the block / head banks. Slap: τ_c = τ₀·(δ/50 µm)^½·(1 m/s / v)^⅕, clamped to 0.5–2 τ₀; impact energy log-normal σ_ln 0.35 (mean kept), contact angle 6° ± 3° after the side-force reversal, 15 % chance of a second contact of 0.3–0.5 A 0.5–1.5 ms later (piston secondary motion). Ring/port ticks τ 0.1 ms, reed impacts τ 0.3 ms, amplitude σ_ln 0.3 | τ₀ 0.25 ms [CAL; design EST 0.3–1.2 ms: at 0.6 ms the 2–4 kHz band at 5300 WOT fell 10 dB, at 0.2 ms idle clicks came back, 6.5/s], tick τ 0.1 ms [CAL]; per bike `cal.slapTauMs`, `cal.tickTauMs` |
| noise streams (artifact-fixes A6) | each noise use draws its own xorshift32 stream (port jet, tail jet, hiss, judder, mechanical roughness, wind L/R, events: slap jitter, skip draws, knock sign), seeded from the engine seed. They used to step one shared table index, so a change in one source's draw count shifted every other source's noise | 8 streams, `TwoStrokeEngine.t2s`; the 4T `nzI` table is untouched |
| primary gears / gearbox whine | existing bank: APN 4 / 14 have primary gears; BT 50 primary 61:15 = 4.066 (WM) [F] | tooth counts [F] where known |
| **fan whine** (APN 4/6, Colibri VS50, 14) | blade-pass f = Z·N/60 + harmonics, level ∝ N² | Z unknown → 8–12 blades [EST]; at 5000 rpm f = 667–1000 Hz [D]. Fan cooling [F]: APN 4 "opremljen s puhalom za hlajenje" (OM-APN4); 14 (t14_t15); VS50 "sa ventilatorom" (LF-VS50) |
| centrifugal clutch (A3/A35/A55) | shoe chatter/judder at engagement, drum ring; slip whine | shoe-to-drum clearance ≈ 0.4 mm; 3 shoes per clutch (WM-A35 p.25) [F] |
| wet multiplate clutch (manual) | existing rattle at idle (disengaged) | APN 6: 3 outer + 5 inner plates (OM-APN4/PC-APN6) [F] |
| chain | existing | — |
| kick start / pedal start | low-rpm crank transients + magneto weak spark (§7.2) | pedal crank 135 mm (Colibri OM1965) [F] |
| decompressor (Colibri VS50) | when open: bleed orifice from the cylinder to the atmosphere (Saint-Venant), loud hiss/puff | "dekompresorom" (LF-VS50) [F]; orifice Ø 2–3 mm [EST] |


**Realism-core C5 (bearings, gear transmission error, fan broadband).**
- **Needle and ball bearings:** a dense Poisson impact train with rate λ = λ₀·N/5000, λ₀ 2000/s [EST: two needle cages
  and two ball races], each impact a 0.15 ms contact pulse into the crankcase (block) bank with amplitude
  k_b·(ω/ω_ref)·log-normal(σ_ln 0.25), k_b 0.09·kSlap·mechK, own stream `T2_S_BRG`, per bike `cal.brgGain`. At 400/s with
  σ_ln 0.5 (same energy) the largest single impacts stood out of an idle as ticks (D1 sparks 0 → 19 on the APN 6 15 SLC
  idle). The design's load-reversal gate g(F_rev) = 1/(1 + (F_rod/F_b)²) was tried and dropped: on the APN 6 the gas
  force dominates near TDC at every load, so g barely changes with load (mean 0.27 at T1, 0.27 at WOT, 0.29 at T2 6950,
  0.08 at idle); it only bunched the impacts (idle kurtosis 18.5) and cut the T1 pass count from 17 to 11.
- **Gear transmission error:** the primary whine's amplitude is modulated by a ≈ 5 Hz low-passed unit-RMS stream (±20 %)
  plus a once-per-revolution runout sideband (15 %).
- **Fan:** the blade-pass line keeps its rpm-locked phase with ±5 % AM; added broadband turbulence-ingestion noise with
  amplitude ∝ N^2.75 on a band at 300 + 1500·N/5000 Hz (own stream). RC.4: ×6.79 from 2500 to 5000 rpm (2^2.75 = 6.73).
- **Cost of the realism:** the bearing train carries much of the T1 low-frequency aperiodicity (halving it drops the
  APN 6 T1 pass count 17 → 10: shimmer 60–300 Hz 13 → 7.8 %, HNR 60–300 +7.7 → +12.9 dB). It is also exhaust-independent
  and ≈ 81 dB(A) at the rear listener at WOT, which together with the stock can's C3 orifice noise lifts the stock pipe by
  ≈ 6 dB(A) and compresses the exhaust-swap loudness steps (REALISM-OVERHAUL §10, T11). Some of what it stands in for in
  the riding recording (tyre, chain, wind, road) is not engine sound.

**realism-fix-1: the bearing train's diffuse structure path, load-modulated rate.**
- A crankcase with covers has ≈ 0.02 modes/Hz above 1 kHz. A DENSE impact train (2000/s) into the 32-mode block bank rang
  its modes as a fixed chord: 1–8 kHz ripple about the ⅓-octave trend 3.5–4.9 dB against 1.1–1.4 dB in all three
  recordings, with peaks at 1523 / 1711 / 1945 / 2203 / 2484 Hz on both bikes at every rpm. At that modal density the
  response to a spatially distributed, dense excitation is the bank's ENERGY envelope (modal overlap), not its modes. The
  train therefore drives 8 overlapping resonators (η 0.35, log bands over the bank's range) that carry the block bank's
  energy per band (Σ g²τ of its modes, so band levels stay calibrated); the input is differenced (x[n] − x[n−2], gain
  ÷ 2 sin ω) so the low-Q resonators do not pass the train into 60–300 Hz. Slap, ring and reed impacts keep the modal bank.
- The rate follows the bearing LOAD changes: λ = λ̄·(0.35 + 0.65·min(6, |dF/dt| / ⟨|dF/dt|⟩)) (F the piston axial force,
  ⟨⟩ a slow mean, so the mean rate is unchanged): the rattle comes at the gas-force rise and the inertia reversals
  instead of as a steady hiss.
- Measured (T1 side, with the ground image below): ripple 1–8 kHz about the ⅓-octave trend APN 6 3.5 → 2.3 dB, A35
  5.0 → 2.5 (recordings 1.1–1.4); in-cycle energy gap 1–3 kHz 1.6–2 → 4.9–5.3 dB; HF puff modulation depth 1.5 → 3.6–3.8
  dB (recording 4.1); HF envelope autocorrelation (indep.py envR) 0.064 / 0.110 → 0.086 / 0.133 (recordings 0.20 / 0.23).

**realism-fix-1: C4 outlet jet on the turbulence state, K_OJ 2.5e-8 → 6e-7.** On the stock can C4 is < 0.1 dB of the
mix, so the T1 / T2 fit never constrained it: an unbaffled pipe came out 18 dB darker at 8–16 kHz than the baffled can
(T11: nobaffle +1.4 dB(A)). A free jet radiates (U/c)² less than a compact in-duct dipole of the same U (≈ −10 dB at
160 m/s, hot gas) from ≈ 5× the area of the damper's two Ø7 holes (+7 dB), so an open outlet should make about the HF of
the baffle's orifices. U is now the turbulence-state velocity u_e of the C2 / C3 jets (TKE slots 4–5, L = 2·D_out): with
the instantaneous u⁴ every refire after a skipped spark was an HF burst through an open outlet. Every chamber / stinger,
the 15 SLC and the stock can move ≤ 0.2 dB; the APN 6 nobaffle 4–8 kHz is +1.4 dB over stock.

**realism-fix-1: C7 partially coherent ground image.** The image of an extended source (muffler shell + tailpipe, fins,
crankcase spread over σ_h ≈ 0.15 m in height [EST], plus the scatter of wheels / frame / road texture near the specular
point) interferes with the direct sound only where the path-difference scatter σ_φ = k·σ_h·∂(r_I − r_D)/∂h_s stays below
≈ 1 rad (Salomons, partially coherent reflection). Per source / ear the image is split at f_c = c/(2π·σ_h·∂Δ/∂h_s)
(≈ 600 Hz at the 3.5 m side listener): the part below f_c is added coherently (one-pole), the rest keeps its energy but
passes a per-ear 3-stage Schroeder all-pass diffuser (1.7–4.3 ms, g 0.5; different delays per ear). The fully coherent
point image dug its first notch into 0.5–1 kHz at every static listener (T1 tilt 0.5–1k −5.7 street vs +0.8 anechoic) and
kept the two ears coherent. T1 side 0.5–1k −5.7 → −2.7, coherence 500–2k 0.87 → 0.70 (passes), 100–500 0.87 → 0.86.

**realism-fix-2: listener fixes.**
- *Phase of the coherent image.* The coherent part is now the image through TWO one-poles (−3 dB at f_c, each at
  1.554·f_c) READ EARLIER by their low-frequency group delay 2/(2π·1.554·f_c) (+ the hard ground's loss one-pole's
  1/(2π·f_R)). The single one-pole's phase lag (45° at f_c) had moved the first interference notch of the side listener from
  ≈ 950 Hz to 560–710 Hz (1/6-octave −17 dB vs −6.6 anechoic; recording −9…+1). The notch is now where the geometry puts it
  and only ≈ 4 dB deep (the coherent amplitude there is ≈ 0.4).
- *Finite-impedance ground ('field').* Grass is not a mirror: Delany–Bazley Z(f) for σ = 200 kPa·s/m² [Embleton, Piercy &
  Daigle 1983: grass 150–300] and the spherical-wave reflection coefficient Q = R_p + (1 − R_p)·F(w) (Chien–Soroka; the
  boundary-loss factor F from the Faddeeva function, Weideman 1994, N = 24). At grazing incidence the image cancels the
  direct sound from ≈ 200 Hz to 1–2 kHz (excess attenuation at 50 m, h_s 0.3 m, h_r 1.5 m: +5.8 dB at 63 Hz, −9.3 at 500,
  −14.2 at 1 k, −6.4 at 2 k, +0.7 at 4 k). Realised as a 128-tap FIR per (source, ear) from Q(f)·e^{−iωτ} (256-point design,
  half-Hann tail, bulk delay 12 samples), redesigned at each listener update (`_groundFir`, `t2GroundQ`, `t2Faddeeva`).
- *Air absorption* as two one-poles per ear (one pole fitted at 8 kHz gave 8 dB at 16 kHz over 50 m against ISO 9613-1's
  ≈ 12; two give 10).
- *Crankcase seen from behind: tried, disabled (`T2_REAR_SHADE` 0).* For a listener > 1 m behind the engine and below
  1.6 m the sight line from the case grazes the top of the 17" rear wheel and passes the mudguard, side covers and the
  rider's legs, a thin-screen diffraction with Fresnel number ≈ 1 at 1 kHz (≈ 8–10 dB above 1–2 kHz, Maekawa), which argues
  for a shade mix of 0.65 instead of model.js's 0.25. It took away the crankcase HF that masks the exhaust pulse fronts at
  the rear listener and the survey's D1 sparks rose with it (4-scenario subset APN 6 / A35 / D7 23 / 43 / 505 → 35 / 67 /
  567), so
  the code path is kept but switched off until the pulse fronts themselves are softer. model.js is unchanged.
- *Facade images* (§7.8).

---

## 11. Transmissions (sound-relevant parts; the vehicle side lives in `src/sim/`, not touched here)

### 11.1 Manual gearboxes (factory ratios)

| model | ratios | source |
|---|---|---|
| APN 4 | overall 50 / 26 / 18.5 / 14.3; km/h per 1000 rpm 2.15 / 4.10 / 5.86 / 7.50; sprockets 12/34; tyre dynamic OD 570 mm | OM-APN4 [F] |
| APN 6 | maximum per gear 15 / 25 / 35 / 48 km/h; tyres 2½-18 | TN-APN6 [F] |
| BT 50 / AT group | primary 61:15 = 4.066; gears 3.800 / 2.266 / 1.590 / 1.240 / 1.074 | WM [F] |
| Colibri VS50 | primary 3.63; gears 2.8 / 1.44; final 3.09; 25 / 50 km/h in gear | LF-VS50 p.6 [F] |
| Colibri T12 | 3-speed | OM1965 [F] |

Shift sounds reuse the rolling-road shift logic (commit c923d84).

### 11.2 Two-speed centrifugal automatic (A3, A35, A55)

"automatic 2-steps with two centrifugal clutches" (WM-A35 p.4) [F]:
- 1st 66/17 = 3.8823; 2nd 53/24 = 2.4615; countershaft 72/11.
- Gearbox 25.4117 / 16.1189; chain 22/26 = 0.846.
- **Total 21.502 / 13.631** (WM-A35 p.5) [F].
- 2nd engages at about 18–20 km/h (automatic_a3 task notes [C]).

```
clutch k (k = 1, 2): torque capacity  T_k(ω) = μ·n_s·r_d·max(0, m_s r_s ω² − F_spring,k)     (shoe centrifugal force minus spring preload)
engine sees:  J_e ω̇ = T_e − T_1 − T_2 (slipping)  ; locked clutch → rigid coupling to the road load through i_k
1st clutch engages at ω_1 (≈ 1800–2200 rpm [EST]); 2nd clutch (on the countershaft, speed ∝ road speed) locks at ≈ 18–20 km/h;
the 1st-gear drive has a self-locking roller (freewheel) so 2nd overruns it (WM-A35 p.25 "1st-speed driven gear has a self-locking roller") [F]
```

**Sound signature** [D, roll-out 1.62 m [EST]]:
- **1→2 change at 19 km/h:** 4203 → 2664 rpm.
- With slipping shoes this takes about 0.3–0.6 s [EST] of rpm sag with heavy load.
- 50 km/h in 2nd ≈ 7000 rpm, which is above the 5200 rpm rated speed. The A35 "screams" at top speed.
- Idle-to-launch: the 1st clutch slips, so the engine rises to the stall speed (≈ 3500–4500 rpm [EST]) and stays there while the speed builds. This is the classic flat drone of a Tomos Automatic.

### 11.3 CVT (only bought-in scooters in the misc_special family)

Model the variator as a target-rpm controller: N_target(throttle) with a belt-ratio slew rate. Note that misc_special's CVT scooter engines are **4-stroke** ("4-stroke single … CVT", misc_special [F]). This section matters only if a 2T CVT scooter is added later.

---

## 12. High rpm and numerics

1. **Sub-stepping.** MULTI-CYLINDER-DESIGN §9 asks for a 2× cylinder sub-step when V_c < 20 cc and rpm > 9000. Every Tomos 50 has V_c 4.4–8.9 cc, so:
   - **sub-step ×2 above 9000 rpm, ×3 above 14,000 rpm** (D GP 15,500 rpm, TMS Table 6 [F]);
   - the waveguides stay at fs; only the cylinder, crankcase, reed and port Newton iterate at fs·k;
   - waveguide boundary values are held across the sub-steps.
2. **Table resolution.** Use 0.25° over 360° for V, A_ex, A_tr, A_in. That is 1441 entries, the same count as the 4T table.
3. **Port events per step.** At 13k, 1.625°/sample, the transfer opening transient (≈ 10–15°) spans 6–9 samples. Without sub-stepping, the Newton-coupled exhaust port is still stable (implicit), but the crankcase→cylinder orifice can overshoot. Clamp |ṁ|·Δt ≤ 0.25·m_cyl per (sub)step.
4. **Delay-line limits.**
   - `CAP` = 1024 samples per segment is ample: 1.1 m at 510 m/s = 104 samples.
   - Minimum segment Δx ≥ c/fs (10.6–12.5 mm).
   - `updateGas` slews N by ≤ 0.02 samples per control tick. That is fine, because the chamber temperature changes slowly.
5. **Spark timing in 360° space.** The spark fires at 360° − advance (or −advance), using the existing `_x` crossing test with the 360° wrap.
6. **PLL to EngineSim.** The PLL uses a cycle-mean over 720 bins; use a 360-bin version (one revolution). The firing frequency is N/60 (not N/120), so the coupling time constant `tp` can be halved.
7. **Denormals.** Thin pipes and low levels at idle mean small numbers. Reuse the existing DC-tracking and flush-to-zero practice.

---

## 13. Tiny displacement: levels and honesty

- `MASTER_GAIN = 0.05` output units per pascal (1.0 FS = 120 dB SPL; model.js) is the only loudness constant. **Do not add a per-bike gain.** A 49 cc 2T at 5000 rpm fires once per revolution with ≈ 1/13 of the displaced volume of a 650 cc 4T firing every other revolution: about 49·2/650 ≈ 0.15 of the volume velocity per unit time [D]. The physics will make it quieter, with a higher fundamental (83 Hz at 5000 rpm vs 42 Hz for the 4T).
- **Recorded levels are not calibrated in SPL** (RECORDINGS.md §2). Only relative checks are valid: idle vs WOT within one file, or between the three WWS museum tracks, which share one set-up (TMS depot, same recordist team).
- **Restricted vs open:**
  - the 25 km/h versions (A55 25: PHVA 10, 17 mm pipe, head gasket 1.20 vs 0.25 mm, 1 kW at ~2960 rpm; OM-SM/TSI, TF-SMTUNE);
  - NL snorfiets (A3 CR 6:1 [C]);
  - US GM (Ø22 pipe, Z24 sprocket; US-A3-ERM [F]).

  These differ physically through the area and the CR, so the level difference emerges from the physics.

---

## 14. Data contract (proposal for `bikes.js` / `config.js` owners)

Proposed `engine2t` block. It is merged by `engineFor()` like the 4T fields; `cycle: 2` selects the 2T engine class.

```js
{
  cycle: 2,
  bore: 38, stroke: 43, rod: 90,            // mm; rod [C] mofakult
  cr: 9.1,
  crankcase: { ccr: 1.30 },                 // [EST] → V_cc0 = ccr·Vs/(ccr−1)
  ports: {
    ex: { dur: 135, width: 24, height: 10.0, n: 1, corner: 0.95 },          // dur [F] WM-A35; width [EST]
    tr: { dur: 94,  width: 24, height: 7,    n: 2, ductL: 0.06, ductA: 3.0e-4 },
    in: { type: 'reed+piston', dur: 180, width: 26, window: { n: 2, h: 13, w: 7 },
          reed: { petals: 2, fn: 600, zeta: 0.1, stop: 7, area: 5.2e-4 } }  // reed values [EST]
  },
  scav: { ns: 2.0, sc: 0.15 },              // [EST]
  ign: { type: 'magneto', mmBTDC: 1.5 },    // or { type:'cdi', curve:[[3500,19.4],[6000,10.4]] } [C]/[EST]
  misfire: { xr0: 0.55, kr: 2.5, lamRich: 0.75, lamLean: 1.35, magLowRpm: 600 },
  knock: { on: 87 /* RON-ish */, modes: [1.841, 3.832] },
  carb: { type: 'slide', bore: 12 },
  cooling: { fan: { blades: 10 } },         // blades [EST]; omit for ram-air
  mix: 50,                                  // premix ratio [F]
  drive: { type: 'auto2', ratios: [21.502, 13.631], shift: { kmh: 19 } }    // or 'manual' / 'cvt'
}
```

**Exhaust spec.** Use a list of geometric parts. The compiler (exhausts.js/networks.js) turns them into segments with Δx 20–30 mm:

```js
{ parts: [
  { role:'port',   L:0.05,  d0:24, d1:26 },
  { role:'header', L:0.13,  d0:28, d1:28 },
  { role:'cone',   L:0.18,  d0:28, d1:42, loss:0.2 },
  { role:'cone',   L:0.19,  d0:42, d1:85, loss:0.2 },
  { role:'belly',  L:0.06,  d0:85, d1:85 },
  { role:'cone',   L:0.18,  d0:85, d1:16 },
  { role:'stinger',L:0.16,  d0:16, d1:16, j:{ type:'orifice', cd:0.8 } },
  { role:'silencer', packed:true, L:0.20, D:55 }
], shell:{ t:1.0, modes:[[2100,50],[3300,40],[4700,40]] }, tDecay:2.5, shock:1 }
```

---

## 15. Per-model parameter sheet

Abbreviations: ★ = factory value in the source given, otherwise the tag shown; P = rated power. V_c is from §2 [D].

| model | B×S | CR | P | T max | intake | EX/TR (°) | ign | carb (MJ) | cooling | box | stock exhaust |
|---|---|---|---|---|---|---|---|---|---|---|---|
| APN 4 | 38×43★ | 6.5★ | 2.5 KM @5000★ (OM-APN4) | 41 kpcm (4.02 Nm) @3500★ | piston [interp.] | 135/94 [EST, A35 anchor] | — | Bing 1/12/226 12 mm, MJ 64★ | fan★ | 4-speed★ | 217.748 + baffle 213.280★ |
| APN 6 | 38×43★ | 6.5★ | 1.85 kW @5000★ (TN-APN6) | 4.02 Nm @3500★ | piston [interp.] | 135/94 [EST] | 1.5 mm = 19.4°★/[D] | Bing 1/12/346 / SHA 14-12P★ | fan [F, APN family] | 4-speed★ | end piece + damper★ |
| APN 6S/Alpino | 38×43★ | 9★ (OM-APN6S-ALP) | 1.8 kW @6000★ | — | piston | 140/100 [EST] | 1.5 mm [EST from APN 6] | as APN 6 | fan | 4-speed | — |
| Colibri VS50 | 38×43★ | 6.5★ | 2 KS★ | — | piston | 130/90 [EST] | 3.5 mm = 29.9°★/[D] | Bing 12 mm★ | fan★ | 2-speed★ | — ; decompressor★ |
| Colibri T12 | 38×43★ | 8.5★ | 2.3 KS @6600★ | — | piston | 148/106 [EST] | 2.5 mm = 25.1°★/[D] | 12 mm MJ 50★ | — | 3-speed★ | intake silencer★ |
| 14 | 38×43★ | 9★ | 4.2 KM @6500★ | — | piston | 148/106 [EST] | see t14_t15 | Bing 1/13/11 13 mm MJ 70★ | fan★ | see t14_t15 | — |
| 15 SL / Sprint | 38×43★ | 11★ | 6 KM @8200★ | — | piston | 175/118 [EST] | Sprint 1.3 mm = 18.0°★/[D] | Bing 1/18/23 18 mm MJ 85/75★ | ram air★ | see t14_t15 | intake silencer★ |
| A3 (NL) | 38×43★ | 8.5★ (NL snor 6:1 [C]) | 2 KS @5500★ (1976); UK 1.5 kW @5500 | — | piston [C] | 135/94 [EST] | 1.8–2.0 mm = 21.3–22.4°★ | Encarwi A85 MJ 48 / SHA 14-12 MJ 51★ | air | auto2 | Ø22 GM / Ø26 SP★; silencer 209.180★ |
| A35 50 km/h | 38×43★ | 9.1★ | 1.45 kW @5200★ | 3.5 Nm @3500★ | reed + piston window★ | **135/94★** | 1.5 ±0.2 mm (20°★) | SHA 14/12 MJ 53★ | air | auto2 21.502/13.631★ | 227 571 + baffle tube 227 565★ |
| A35 40 km/h | 38×43★ | 9.1★ | — | — | reed + Ø5 hole★ | **130/88★** | 17°★ | SHA 14/12 | air | auto2 | — |
| A55 45 | 38×43 | 10★ | 2.3 kW @5700★ | 4.7 Nm @3800★ | piston, closed piston★ | 135/94 [EST] | ~1.5 mm, CDI retard to 0.3–0.6 mm [C] | PHVA 14 MJ 55★ | air | auto2 | ~20 mm ID [C] |
| A55 25 | 38×43 | 8★ | 1 kW @ ~2960 [C] | — | piston | 130/88 [EST] | as 45 | PHVA 10 MJ 53★ | air | auto2 | 17 mm S-bend [C] |
| BT 50 | 38×43★ | 11★ | 4 kW @8000★ | — | piston [EST] | 175/118 [EST] | 0.8 mm = 14.1°★/[D] | Bing 1/19/23 18 mm MJ 75★ | air | 5-speed★ | — |
| AT/ATX/NTX | 38×43★ | 9★ (NL 7–7.5) | 1.6 kW @5000★ | — | piston [EST] | 135/94 [EST] | 1.8 ±0.1 mm = 21.3°★ | Bing 18/12/110 MJ 58★ | air | 5-speed★ | — |
| Cross 50 Junior | 38×43★ | 10★ | 7.5 KS @7500 / 5.7 kW @8000★ | — | piston [EST] | 180/122 [EST] | — | — | air | — | expansion [EST] |
| Cross 50 Senior | 38×43★ | 12★ | 7.8 kW @9800★ | — | [EST] | 185/125 [EST] | Ducati thyristor★ | Dell'Orto VHB 26 MJ 105★ | air | — | expansion [EST] |
| CTX 80 | 46×48 (48 [EST], sl.wikipedia) | — | 5.5 kW @6000★ | — | — | [EST] | — | Bing 21/20/128★ | — | — | — |
| D-series racers | 38×43 (50 cc) | — | D5 5.1–5.9 kW @12000; DM GP 13.2 kW @15500★ (TMS Table 6) | — | rotary disc (DM GP, D-9)★ | 195/130 [EST] | — | Dell'Orto 18–28★ | air / water (DM GP)★ | 7-speed (D7)★ | open chamber; WWS recordings |

**Torque/BMEP calibration targets** [D from ★]. For a 2T, T = BMEP·V_s/(2π), with V_s = 48.77 cc:

| model | rated point | torque at rated | BMEP at rated | peak torque | BMEP at peak |
|---|---|---|---|---|---|
| APN 6 | 1.85 kW @5000 | 3.53 Nm | 4.55 bar | 4.02 Nm @3500 | 5.18 bar |
| A35 | 1.45 kW @5200 | 2.66 Nm | 3.43 bar | 3.5 Nm @3500 | 4.51 bar |
| A55 45 | 2.3 kW @5700 | 3.85 Nm | 4.96 bar | 4.7 Nm @3800 | 6.06 bar |

Other rated points (torque / BMEP at the rated speed):
- A3 2 KS @5500: 2.55 Nm, 3.29 bar.
- 14: 4.54 Nm, 5.85 bar.
- 15 SL: 5.14 Nm, 6.62 bar.
- BT 50: 4.77 Nm, 6.15 bar.
- Senior: 7.60 Nm, 9.79 bar.
- DM GP: 8.13 Nm, 10.48 bar.

The model's `st.torque` uses Vd/(4π) for the 4T; the 2T class must use Vd/(2π).

---

## 16. Calibration plan

### 16.1 Order

1. **Gas exchange first, silent.** For A35 50 km/h (the best-documented engine):
   - fit CCR, port widths, Cd, n_s, σ, burn duration and T_port/ℓ_T so that the engine at WOT reproduces 1.45 kW @5200 and 3.5 Nm @3500 (±10 %);
   - the diagnostics DR/TE/SE must stay inside the §6 ranges;
   - check the A35 40 km/h ports (130/88, 17°): they should come out lower in power with the same tuning.
2. **Stock timbre** against fs-699628 (old Tomos, steady ~5300 rpm), fs-488695 (Simson, fan-cooled) and fs-787922 (Tomos Automatic pass-by, ~2700 rpm). Use the CALIBRATION.md distance D, with dH, cen60, tilt and the inter-pulse envelope at matched rpm. Proxy error applies (§2 there).
3. **Part-load irregularity:** SHR at light load −10…−5 dB vs WOT ≤ −18 dB. Targets:
   - fs-508846 chainsaw (rich no-load);
   - fs-787922 (distance caveat);
   - fs-168847 Express 98 cc idle (~2000 rpm, decompressor).

   Fit x_r0, k_r and k_rich.
4. **Chamber:**
   - the WWS D7 run-up (on-pipe revs to ~10.7k, centroid 2.1 kHz);
   - WWS D-9 (centroid 2.5 kHz);
   - fs-127592 Derbi Metrakit (13.2–13.6k);
   - fs-140384 Gilera SP50 (12.2–12.7k, SHR −21…−28 dB).

   Fit the shell modes, stinger Cd, packing R and T(x). Check that "on-pipe" happens at the rpm predicted by L_t (§8.3) within ±10 % after the T(x) fit.
5. **Automatic drive:** reproduce the 1→2 change (4200 → 2660 rpm at 19 km/h [D]) and the launch stall speed. Check against own recordings, or YouTube by ear (links only; RECORDINGS.md §7).
6. **Knock:** only a qualitative check. There is no free recording of Tomos knock. Check that the 15 SL with CR 11, lean, gives occasional 13–15 kHz pings and that the A35 at CR 9.1 does not.

### 16.2 Metrics

Reuse `research/sounds/scripts/analyse_recording.py` and the D distance. For the 2T add:
- SHR, the sub-harmonic ratio from `_scripts/analyse_2t.py`;
- **on-pipe step:** the level jump in dB over a 500 rpm window during a run-up;
- f0 octave check: listen first, because rpm = 60·f0 assumes one firing per revolution.

### 16.3 Acceptance

| check | criterion |
|---|---|
| power/torque | factory points ±10 % |
| D distance to the stock proxies | ≤ 4 (proxy-limited) |
| SHR (part-load vs WOT) | ordering correct and ≥ 8 dB apart |
| on-pipe rpm | within ±10 % of L_t |
| CPU | inside the tier budget (§17) |

### 16.3a Listening acceptance: the Sound Compare page

`tools/sound-compare.html` (linked from the Engine Lab, also on GitHub Pages) puts the model next to the real recordings: fs-699628 old Tomos, the WWS D7, Colibri D-3 and D-9, the fs-787922 Automatic, and the Simson / Gilera 50 cc proxies. The model runs at the recording's own derived rpm trace and is loudness-matched (BS.1770). Excerpts, windows and the model mapping are listed in RECORDINGS.md §1.1. The blind A/B/X results that the user exports (JSON: real picked yes/no, realism 1–5 per clip, free-text "what gives it away", a render hash per model version) are the listening acceptance for §16.3. Read them per card. If the real one is identified about 50 % of the time and the model realism comes close to the recording's, that card is done. A card whose model renders through a different model version gets a different render hash, so before/after rounds stay separable. The page renders whatever is in `src/audio/physical` at load time, so the realism work shows up without any change to the page.

First objective read, 2026-12-18. Octave-band power of model minus recording, each relative to its own total power. Script: build/sound-realism/compare-page/scripts/bands.py, over the same excerpts and the same model clips. The model is the working tree at 00:40; `src/audio/physical` was being changed at the same time by the realism work, so re-run node-render.mjs + bands.py before using these numbers.

| card | 40 | 63 | 125 | 250 | 500 | 1k | 2k | 4k | 8k Hz |
|---|---|---|---|---|---|---|---|---|---|
| old-tomos (APN 6 stock) | −9.6 | +4.2 | +6.7 | +2.8 | −2.0 | −4.6 | −4.8 | −9.7 | −14.1 |
| wws-d7 | +9.1 | +1.4 | −0.9 | −1.4 | +6.2 | −0.1 | −6.1 | −18.3 | −22.1 |
| wws-d3 | +19.8 | +7.2 | −2.6 | +1.8 | +4.1 | −2.3 | −4.9 | −16.7 | −23.1 |
| wws-d9 | +15.0 | +10.1 | +7.5 | +7.0 | +11.0 | −2.3 | −6.8 | −17.6 | −20.5 |
| automatic (~50 m) | −19.7 | −8.0 | +5.5 | +14.3 | +10.9 | +8.1 | +4.7 | −0.3 | −0.9 |
| simson-7000 | +7.4 | −5.9 | −3.6 | +1.5 | +5.7 | +3.5 | −6.4 | −15.7 | −18.9 |
| simson-3600 | +10.2 | +4.2 | −3.0 | −1.3 | +3.3 | +0.9 | −1.0 | −14.3 | −21.1 |
| gilera-12k (0.5 m) | −13.7 | −14.9 | −15.2 | 0.0 | +7.3 | +1.8 | +5.4 | +0.7 | −4.1 |

What the table shows:

- Six of the eight cards have 10–23 dB less energy at 4–8 kHz in the model than in the recording. The two exceptions are the 50 m Automatic, whose recording has lost its top end to distance, and the close-mic Gilera.
- The old-Tomos card, the APN 6 target, has +4 to +7 dB at 63–250 Hz and −5 to −14 dB from 1 kHz up. The model is darker and boomier than the road recording.

This is a measurement, not a verdict. The recordings also carry wind, road and room noise and lossy coding, which all add high-frequency energy, and the 40 Hz band holds rumble and handling noise.

### 16.4 Own recording protocol (strongly recommended; the user owns or can reach the bikes)

- **Bikes:** APN 6 stock, A35 stock, and A35 with a Tecno/Homoet pipe.
- **Mic positions:** 0.5 m at 45° behind the tailpipe, 1 m at the side of the cylinder (fan, mechanics), and onboard (helmet height).
- **Runs** (note gear, km/h and the bike's tacho if any):
  - cold start;
  - idle 60 s;
  - steady 3000 and 5000 rpm on the stand (manual bikes);
  - WOT run-up in 2nd/3rd;
  - closed-throttle coast-down;
  - (automatic) a launch with the 1→2 change.
- **Equipment:** a phone is enough. A measurement mic (ECM8000 class, ~€30–45, price not verified) gives calibratable spectra.
- **Format:** WAV 48 kHz/24 bit, plus a 1 kHz/94 dB calibrator tone if one is available.

---

## 17. CPU budget

Reference costs (MULTI-CYLINDER-DESIGN §9): ≈ 45 ns per waveguide segment per sample; cylinder + valve Newtons ≈ 0.30 µs; XR650L total ≈ 1.4–1.56 µs/sample ≈ 7 % of a desktop core. One sample period at 48 kHz = 20.8 µs.

| block | tier high | tier medium | tier low |
|---|---|---|---|
| cylinder + port Newtons | 0.30 µs | 0.30 µs | 0.30 µs |
| crankcase + transfer orifice + reed | 0.15–0.25 µs | 0.15–0.25 µs | 0.15 µs (no reed dynamics: quasi-static reed) |
| sub-step ×2 above 9000 rpm | +0.45–0.55 µs | +0.45 µs | +0.45 µs (racers only) |
| exhaust | 24–40 segments → 1.1–1.8 µs | 6–8 conical sections + 1-pole filters → 0.45–0.55 µs | stock: 6–8 segments → 0.3 µs; chamber: 12 coarse segments (Δx 60 mm, shock off) → 0.55 µs |
| intake | 5–6 segments → 0.25 µs | 0.25 µs | 0.15 µs |
| shell modes, knock, fan, mech, listener | ≈ 0.3 µs | 0.2 µs | 0.15 µs |
| **total** | **≈ 2.6–3.3 µs ≈ 12.5–16 %** | **≈ 1.4–1.6 µs ≈ 7 %** | **≈ 1.1–1.3 µs ≈ 5–6 %** |

- All values are [D] from the reference costs plus [EST] block costs.
- Budget: 25 % desktop and 40 % mobile at tier low (MULTI-CYLINDER-DESIGN §9). All tiers fit.
- The racers at 15.5k need ×3 sub-stepping, about +0.3 µs.
- Fall-back for very weak devices: render the high-tier port pressure for a grid of (rpm, load) once and play it back cycle-synchronously. MultiEngine's `QUALITY = ['high','low','verylow']` naming applies: map 'verylow' to this baked mode.

---

## 18. Implementation plan (for the owners of `src/audio/physical/**`; not done here)

1. **`twostroke.js`:** `class TwoStrokeEngine extends PhysicalEngine`. It overrides the kinematic tables (360°), `_step` (3 volumes, purity, reed, sub-step), `_spark` (2T misfire rule, magneto/CDI), torque (Vd/2π) and the mechanical bank (no valve train; port ticks, fan).
2. **Dispatch** in `multicyl.js createEngine` / `needsMulti`-style: `cfg.engine.cycle === 2`.
3. **`Chain`:**
   - per-spec `tDecay` (replaces the hard-coded 2.6 m);
   - `MAXSEG` 16 → 40 (or route to `Net`);
   - a cone-loss K on lossless junctions;
   - optional conical sections (tier medium).
4. **`exhausts.js`:** a `parts` → segments compiler for chambers; stock 2T silencers; `TUNING-2T.json` entries become options.
5. **`bikes.js`:** add `engine2t` blocks from §15. Tag every [EST] in `cal`.
6. **Tests** (`tools/`):
   - power/torque at the factory points;
   - SHR ordering;
   - on-pipe rpm vs L_t;
   - CPU per tier;
   - no NaN at 16k rpm with ×3 sub-step.

---

## 19. Gaps

- **No stock port timing** for any Tomos except the A35 (WM-A35 figs. 20/21). APN, Colibri, 14/15, A3, A55, BT and Cross are [EST]. The tomosforum wiki "Poortmap en Timingen berekenen" gives a measuring method but no stock values (t14_t15 notes). A degree-disc measurement on a real cylinder would close this.
- **No crankcase volume, port widths, reed petal data or fan blade count** anywhere.
- **No internal dimensions of any stock silencer.** Only part numbers and "removable baffle" are known.
- **Tecno letter dimensions (A–E) are not defined** on the dealer pages (TUNING-2T.json).
- **Rod length conflict:** 90 [C] vs 115 (other listings) vs 85 (A3 task). The effect on timing is ≤ 0.2° between 85 and 90; 115 would need re-checking.
- **US Bullet 24° vs computed 21.3–22.4°** for 1.8–2.0 mm is unexplained.
- **Recordings:**
  - no freely licensed recording of an identified stock APN 4/6, A3/A35, A55 or BT 50;
  - all derived rpm values are unverified by listening;
  - the WWS Commons listing is incomplete (rate-limited).
- **CDI curve of the A55** is only described qualitatively.
- **Idle HF per firing (tomos-round2, CALIBRATION.md §23).** On the APN 6's own YouTube idles the HF comes in puffs:
  2 kHz kurtosis 8–12.5 (one clip 3.4), 0.3–0.65 HF clicks/s, period jitter 6–24 %. The MF Power vs original swap moves
  the HF bands 2–10 dB. The model is steadier:
  - kurtosis 4.4–4.8 and 0 clicks/s;
  - period jitter 2.6–7 %;
  - the chamber swap moves 4–8 kHz by < 1 dB.

  The model's idle HF is the bearing train, not the blow-down. K_PJ (§8, CALIBRATION §18) was cut 4× because a fired idle
  cycle after a 4-stroked one made a D1 spark through the straight pipe. The real recordings do have such events, at
  0.3–0.65 /s. The next step is a port-jet level per fired cycle bounded by the D1 rate of the matched recordings, not a
  quieter rattle (§7.10).

## 20. Paid options (not bought)

| item | price | what it adds |
|---|---|---|
| G. P. Blair, *Design and Simulation of Two-Stroke Engines* (SAE, 1996) | not checked (SAE/booksellers; typically tens to over a hundred USD/EUR) | scavenging SE–SR curves, Cd maps, port design, the standard reference |
| G. Jennings, *Two-Stroke Tuner's Handbook*; A. Graham Bell, *Two-Stroke Performance Tuning* | not checked | tuned-length and chamber rules. A tomosforum PDF copy of Bell exists and was deliberately **not** downloaded (copyright) |
| SAE 871654 (Fleck, Blair, Houston, reed valve model); SAE 780080 (Douaud & Eyzat, knock); SAE 790842; SAE 972738 | SAE paper prices not checked (SAE Mobilus, per paper) | reed dynamics; knock induction time |
| asoundeffect.com "Tomos APN-4 1973" sound library | ~USD 55 (t14_t15 notes; not re-checked) | the only identified stock APN recording |
| Homoet P4 (A3/A35, 28 mm) | €349.50 (tomoshop.nl, per the automatic_a3 task) | a real chamber to measure the geometry (tape, calipers) and record |

## 21. Sources used here (beyond the family files)

- `research/sounds/SYNTH-DESIGN.md` §3–§9, `research/sounds/CALIBRATION.md` §1–§2, `research/sounds/MULTI-CYLINDER-DESIGN.md` §3.6/§9: the existing model, methods and CPU costs.
- `src/audio/physical/model.js` (read only):
  - `Chain` (MAXSEG 16, CAP 1024, CTRL 32);
  - junction types J_KL / J_ORIFICE / J_SCREEN / J_VOLUME;
  - `updateGas` T profile exp(−x/2.6);
  - finite-amplitude `phys.shock`;
  - `_spark` misfire rule;
  - MASTER_GAIN 0.05.
- `src/audio/physical/multicyl.js` (`Net`: MC_MAXS 64, MC_MAXB 32, `QUALITY`) and `networks.js` (`GraphBuilder`).
- TF-EXP (tomosforum.nl "Expansie uitlaten", 2005), pp. 2, 3, 5, 12, 16, 17, 19, 22, 23, 24, 26, 27, 31, as quoted above [C].
- Välimäki, V. & Karjalainen, M., ICMC 1994, pp. 423–430 [LIT].
- Douaud, A. & Eyzat, P., SAE 780080 (1978) [LIT].
- Fleck, R., Blair, G. P., Houston, R. A. R., SAE 871654 [LIT].
- mofakult.de DMP crank listing (rod 90 mm, €116.60) [C].
- tomoshop.nl (Tecno Cigar/Bullet dimensions and prices) [C]; see TUNING-2T.json.
