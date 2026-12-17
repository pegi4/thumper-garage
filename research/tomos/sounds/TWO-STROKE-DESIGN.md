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

---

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

---

## 10. Mechanical and other sources

| source | 2T treatment | parameters |
|---|---|---|
| valve train | **none**: remove valve ticks and cam/timing-chain whine | — |
| piston slap + ring over ports | tick when a ring passes a port edge (EO, EC, TO, TC) and slap at TDC/BDC side change; ported liners are noisier | gain [EST] |
| primary gears / gearbox whine | existing bank: APN 4 / 14 have primary gears; BT 50 primary 61:15 = 4.066 (WM) [F] | tooth counts [F] where known |
| **fan whine** (APN 4/6, Colibri VS50, 14) | blade-pass f = Z·N/60 + harmonics, level ∝ N² | Z unknown → 8–12 blades [EST]; at 5000 rpm f = 667–1000 Hz [D]. Fan cooling [F]: APN 4 "opremljen s puhalom za hlajenje" (OM-APN4); 14 (t14_t15); VS50 "sa ventilatorom" (LF-VS50) |
| centrifugal clutch (A3/A35/A55) | shoe chatter/judder at engagement, drum ring; slip whine | shoe-to-drum clearance ≈ 0.4 mm; 3 shoes per clutch (WM-A35 p.25) [F] |
| wet multiplate clutch (manual) | existing rattle at idle (disengaged) | APN 6: 3 outer + 5 inner plates (OM-APN4/PC-APN6) [F] |
| chain | existing | — |
| kick start / pedal start | low-rpm crank transients + magneto weak spark (§7.2) | pedal crank 135 mm (Colibri OM1965) [F] |
| decompressor (Colibri VS50) | when open: bleed orifice from the cylinder to the atmosphere (Saint-Venant), loud hiss/puff | "dekompresorom" (LF-VS50) [F]; orifice Ø 2–3 mm [EST] |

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
