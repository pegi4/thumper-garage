# Yamaha FZ6-S Fazer S1 (target 2005, model code 5VX6, EU/UK): modelling and sound sheet

Coordinate system (project standard): metres in the GLB, millimetres here. **+X forward, +Y up, +Z to the rider's right**. Ground at y = 0, rear axle at x = 0, bike centre plane at z = 0. The bike is upright and unladen at static ride height, with no rider.

Tags: **OEM** = Yamaha manual or parts book, verified on the page image unless noted. **PR** = Yamaha press release 21 Aug 2003 (`raw/yamaha-global-press/2003_0821_fz6.html`). **DER** = derived arithmetic. **EST** = estimate with tolerance. **PHOTO** = scaled from `references/commons/2009-02-10_2008_Yamaha_FZ6_on_stand.jpg`. Machine-readable values: `dimensions.json` (90 entries), `service-data.json` (569 rows), `parts.json`, `colours.json`.

Default target colour: **colour type A, DPBML Galaxy Blue (0865)**. Its wheels are **SL silver (0035)**. Types B (DNMB "Diamond Black" 0853) and C (BS4 "Silver Storm" 0820) have **LGB low-gloss black** wheels. See `colours.json`.

## 1. OEM anchor values

| Item | Value | Source |
|---|---|---|
| Overall L × W × H | 2,095 × 750 × 1,215 mm (FZ6-N: × 755 × 1,085) | SM04 2-1 (p.28); PR03a |
| Wheelbase | 1,440 mm | SM04 2-1; OM04 8-1 |
| Seat height | 795 mm | SM04 2-1 |
| Min. ground clearance | 145 mm (the brochure says 130; use 145) | SM04 2-1; OM04 |
| Caster / trail | 25° / 97.5 mm | SM04 2-10 (p.37) |
| Steering lock | 35° each side | PR03a |
| Fork | 43 mm stanchions, 130 mm travel, **210 mm fork pitch** (centre-to-centre). One-piece squeeze-cast top clamp + handlebar crown | SM04 2-12; PR03a |
| Rear | **Link-less Monocross** (shock acts directly on the swing-arm). Wheel travel 130 mm, shock stroke 50 mm (mean ratio ≈ 2.6) | SM04 2-10/2-13; PR03a |
| Swing-arm length | **590 mm** | PR03a |
| Frame | CF die-cast aluminium, two halves (L/R) bolted at the head pipe and the pivot. Engine rigid-mounted at 5 points (4 on the crankcase, 1 on the left of the head). No cross-members | PR03a |
| Wheels | Cast aluminium, 5-spoke, R6 type. 17 × MT3.50 front / 17 × MT5.50 rear | SM04 2-10; PR03a |
| Tyres | 120/70 ZR17 M/C (58W) / 180/55 ZR17 M/C (73W). OE fitment: BT020 GG or D252 | SM04 2-10/2-11 |
| Brake discs | Front 2 × 298 × 5 mm, 4-piston calipers (30.2 + 25.4 mm). Rear 245 × 5 mm, 1 × 38.1 mm piston | SM04 2-11 |
| Drive | Chain DAIDO 50V4 (530), 118 links. Sprockets 16/46. Primary 86/44 | SM04 2-9, 2-13 |
| Radiator core | 300 W × 188 H × 24 D mm | SM04 2-3 |
| Fuel tank | 19.4 L (reserve 3.6 L) | SM04 2-2 |
| Wet mass | 207 kg (FZ6-SA ABS 212, FZ6-N 201). Front weight share 51 % | SM04; SM06A; SM04N; PR03 |

## 2. Key side-view coordinates (z = 0 unless stated)

Photo scale: 1.271 mm/px. It is set from the wheelbase between the tyre-outline centres (pixels 411 and 1544). The ground line passes through both contact patches. Near-side parts are corrected for perspective with m = 1 + dz/1.9 m, where the camera distance comes from the axle-nut parallax. The reference is a US 2008 FZ6 with the same S1 body. Its US licence-plate bracket is longer than the EU part, so do not copy the rear overhang.

| # | Point | x | y | Tag | Notes |
|---|---|---|---|---|---|
| P1 | Rear axle | 0 | 315 | DER (± 8) | Nominal rear tyre radius 629.8/2. Photo gives 311 |
| P2 | Front axle | 1,440 | 300 | DER (± 8) | Nominal front radius 599.8/2. Photo gives ~283, which is loaded or squashed |
| P3 | Steering axis at the ground | 1,537.5 | 0 | DER | Front axle x + trail (contact patch assumed directly under the axle) |
| P4 | Steering axis | x = 1,537.5 − 0.4663·y | – | DER | 25° rake. Passes 38.4 mm behind the front axle (fork offset, see §3) |
| P5 | Head-tube centre | ≈ 1,141 | ≈ 850 | EST ± 40 | On P4. The height is guessed (the head tube is hidden behind the cowl) |
| P6 | Swing-arm pivot | 583 | 438 | PHOTO ± 25 | Rear-axle-to-pivot distance 597 vs OEM 590 → slide the pivot ~7 mm toward the axle when modelling |
| P7 | Countershaft sprocket | 674 | 440 | EST ± 30 | On the 686.4 mm chain-centre circle around P1, at roughly pivot height (hidden on the left side) |
| P8 | Crank centre | 880 | 350 | PHOTO ± 40 | Assumed to be the centre of the small round right-hand crank-end cover. Not confirmed |
| P9 | Seat low point | 444 | 795 | OEM y / PHOTO x | Photo gives y 790 |
| P10 | Rider footpeg (right) | 473 | 352 | PHOTO ± 35 | z ≈ +190 (EST) |
| P11 | Grip centre (right) | 953 | 1,045 | PHOTO ± 50 | z ≈ +330 (EST) |
| P12 | Screen top | 1,222 | 1,225 | PHOTO ± 30 | Matches OEM height 1,215 |
| P13 | Header/collector low point | 939 | 159 | PHOTO ± 25 | OEM ground clearance 145 |
| P14 | Muffler rear end-cap centre | −249 | 887 | PHOTO ± 40 | Silver side protector visible from x ≈ −250 to −60. The rear photo shows two round outlets side by side |
| P15 | Front tyre front edge / rear tyre rear edge | 1,740 / −315 | – | DER | Radii |

## 3. Derivations

- **Fork offset:** offset = R·sin 25° − trail·cos 25° = 299.9 × 0.4226 − 97.5 × 0.9063 = **38.4 mm** (DER, ± 5). A loaded radius of 293 mm would give 35.6 mm. The clamp offset itself is not published.
- **Sprocket pitch diameters:** p / sin(180°/N) with p = 15.875 mm. 16 T → **81.37 mm**, 46 T → **232.63 mm**.
- **Chain centre distance:** 118 links, 16/46 T, taut: C = p/8·[2L − N1 − N2 + √((2L − N1 − N2)² − 8/π²·(N2 − N1)²)] = **686.4 mm** (± 10 for slack and adjuster position).
- **Tyre OD:** 120/70-17 = 431.8 + 2 × 84 = **599.8 mm**. 180/55-17 = 431.8 + 2 × 99 = **629.8 mm**. The club speed table uses 629.8 too.
- **Rim width:** MT3.50 = 88.9 mm, MT5.50 = 139.7 mm. Bead-seat diameter 431.8 mm (nominal).
- **Swept volume:** 4 × π/4 × 65.5² × 44.5 = **599.8 cm³**. Per cylinder 149.95 cm³, so Vc = 149.95/11.2 = **13.39 cm³**. SM 2-3 gives head chamber volume 10.3–10.9 cm³; the rest is gasket and piston crown.
- **Mean piston speed:** 17.8 m/s at 12,000 rpm, 20.8 m/s at 14,000 rpm.
- **BMEP at peak torque:** 63.1 N·m × 4π / 0.0005998 m³ = **13.2 bar**. Torque at peak power is 72 kW / (12,000 × 2π/60) = 57.3 N·m.

## 4. Major parts: catalogue references (2005 5VX6, `parts.json`)

| Assembly (CMSNL code / PDF FIG) | Key parts |
|---|---|
| EXHAUST (0014 / FIG 12) | Exhaust pipe comp. 1 **5VX-14602-00** (4-into-2-into-1 header, 4 × gasket 3YF-14613-01, 8 nuts 90179-08410). **Catalyst assy 5VX-14740-00** (rising pipe behind the engine, right side). **Muffler assy 1 5VX-14710-00** (underseat, shell type). Bracket silencer 3 5VX-1467K-00. **Protector assy 5VX-14708-10** (the silver "twin pipe" cover). Stays 5VX-21446-00/-10 |
| FRAME | Frame comp. **5VX-21110-00** (2005 5VX6; CMSNL supersession -09). *Corrected by verifier: -08 / -18 are the 2006 5VXB frames, 4S8-21110-29 is the 2007 5VXL frame.* No colour suffix; silver cast aluminium in 2005 press photos |
| COWLING 1 | Upper body 5VX-2835G-00 (DPBML) / -10 (DNMB, BS4). Side visors 1/2 5VX-2830C/D-00-P1/P3/P4 |
| FUEL TANK | Fuel tank comp. 5VX-Y2410-30-02 (DPBML) / -06 (DNMB) / -07 (BS4) |
| FRONT/REAR WHEEL | Cast wheels 5SL-25168-00 / 5SL-25338-00: -35 silver (DPBML bikes) / -98 low-gloss black (DNMB, BS4) |
| FRONT BRAKE CALIPER (0032) | **Brake discs** 5VX-2581T-00 × 2 (298 × 5 mm; PDF name "DISCO DE FRENO"; superseded by -01), 10 × bolt 90109-064G6 = **5 × M6 per disc**. Calipers 5VX-2580T-00 (left) / 5VX-2580U-00 (right). Rear: disc 5VX-2582W-00 with 5 × M8 bolts, caliper 5VX-2580W-00 |

The 48 fiche GIFs in `fiche/fz6s-2005-5vx6-england/` give shapes and fastener positions for every assembly. Use the `appliesTo` field to switch to 2004 / 2006 / 2007 / ABS / FZ6-N variants. The variant-only parts are listed in `parts.json → variantDifferences`.

## 5. Sound-engine parameter table (SYNTH-DESIGN §11 format)

### 5.1 Engine and valvetrain

| Parameter | FZ6-S Fazer S1 (5VX) | Tag / source |
|---|---|---|
| Layout | **Inline-4, forward-inclined**, DOHC, 4 valves/cyl, liquid-cooled | OEM SM 2-2, 2-6 |
| Bore × stroke | **65.5 × 44.5 mm** (oversquare, b/s 1.47) | OEM, verified |
| Displacement V_d / V_c | 599.8 / 13.39 cm³ per cyl (149.95 swept per cyl) | DER |
| CR | **12.2 : 1** | OEM |
| Crankshaft | **Flat-plane (180°)**. Crank overall width B 268.8–270.0 mm | DER from firing chart; OEM width |
| **Firing order / intervals** | **1-2-4-3, even 180° crank** (4 firings per 720°). Cylinders #1–#4 numbered from the left side | OEM SM p.89 (3-12), verified on the image |
| Rod centre length | **not published**. Use 88 ± 6 mm EST (λ = r/l ≈ 0.25) | EST |
| Valves IN / EX head Ø | 2 × 25.0 / 2 × 22.0 mm (24.9–25.1 / 21.9–22.1) | OEM 2-5 |
| Cam lobe A / B (IN = EX) | 32.45–32.55 / 24.95–25.05 mm → lobe lift ≈ **7.5 mm** (bucket tappets, valve lift ≈ lobe lift) | OEM 2-4; DER |
| Max curtain area IN / EX | 11.8 / 10.4 cm² per cylinder | DER (π·d·L × 2) |
| Valve timing IVO/IVC/EVO/EVC | **not published**. The press release says the cam profile was "changed" from the R6 for mid-range. Placeholder 30 BTDC / 60 ABDC / 55 BBDC / 20 ATDC ± 10° | EST |
| Valve clearance IN / EX (cold) | 0.13–0.20 / 0.23–0.30 mm | OEM 2-5 |
| Ignition | Digital TCI, 5° BTDC @ 1,300 rpm (advance curve not published). Plugs CR9EK × 4 | OEM 2-14, 2-3 |
| Fuel system | EFI, **group injection** (each cylinder's charge in two 50 % shots), 2 × Mikuni **36EIDW** dual throttle bodies (36 mm bores), 4-jet injectors, 32-bit ECU, returnless fuel line | OEM 2-9; PR03a |
| Idle | **1,250–1,350 rpm** (1,300 nominal) | OEM 2-2 |
| Red zone / limiter | Red zone **from 14,000 rpm**. Limiter rpm not published (EST 14,000–14,500) | OEM OM06; EST |
| Peak power / torque | **72 kW (97.9 PS) @ 12,000 rpm; 63.1 N·m @ 10,000 rpm**. No OEM curve | OEM brochure/press |
| Compression (cranking) | 1,550 kPa @ 400 rpm (sea level) | OEM 2-2 → validation |
| Primary drive | **86/44 = 1.955** (spur gear). Water pump 86/44 × 31/31 | OEM 2-9, 2-3 |
| Gearbox | 6-speed constant mesh. 1st 37/13 2.846 · 2nd 37/19 1.947 · 3rd 28/18 1.556 · 4th 32/24 1.333 · 5th 25/21 1.190 · 6th 26/24 1.083 | OEM 2-9 |
| Final drive | 46/16 = 2.875 | OEM |
| Overall ratio (engine : wheel) | 15.99 · 10.94 · 8.74 · 7.49 · 6.69 · 6.09 | DER |
| Road speed @ 12,000 / 14,000 rpm (OD 629.8) | 1st 89 / 104 · 2nd 130 / 152 · 3rd 163 / 190 · 4th 190 / 222 · 5th 213 / 248 · 6th 234 / 273 (aerodynamically limited) km/h | DER (club table: 234 @ 12,000 in 6th) |
| Firing frequency (rpm/30) | Idle 1,300 → **43.3 Hz**. Peak torque 10,000 → 333 Hz. Peak power 12,000 → **400 Hz**. Red zone 14,000 → **466.7 Hz** | DER |
| Crank-system inertia J | 0.010 kg·m² (± 40 %), including clutch and primary at crank speed | EST |
| Reciprocating mass per cyl | 0.22 kg (± 25 %) (forged piston + pin + rings + ⅓ rod) | EST |
| Cooling | Liquid, 2.0 L system, radiator 300 × 188 × 24 mm. Thin direct-plated cylinders (no liners) | OEM; PR03a |

### 5.2 Stock exhaust and intake geometry

| Parameter | Value | Tag |
|---|---|---|
| Layout | **4-into-2-into-1** under the engine, with a **balance pipe between the No.2 and No.3 primaries**. The single collector rises behind the engine on the right through the **catalyst pipe** (5VX-14740-00) into the **underseat shell-type silencer** (5VX-14710-00). Silver **protector with "twin pipe appearance"** (5VX-14708-10) | OEM fiche FIG 12 + PR03a quote |
| Outlets | Two round end caps side by side under the tail. PR03a calls the twin look a property of the **protector**, but the verifier found that the fiche drawing (EXHAUST, 5VX1351-C120) shows **two round outlet stubs on the muffler body itself (ref 11)**, and the Commons rear photo shows two open tail pipes with inner tubes. So there are most likely **2 real gas outlets** from one shell. This is still not stated in any OEM text. Model as 2 outlets fed from one shell (stereo ≈ mono) | OEM fiche / PHOTO |
| Pairing at the 4→2 merge | Not stated. Probably 1+4 and 2+3 (the pairs that fire 360° apart, giving an even 360° pulse train in each pipe). The 2-3 balance pipe suggests 2 and 3 are on different branches, i.e. 1+2 / 3+4. **Unresolved** | EST |
| Primary pipes | OD 32 ± 3 mm, length port → 4→2 merge 0.45 ± 0.10 m | EST |
| Secondary (2) pipes | OD 42 ± 4 mm, 0.25 ± 0.08 m | EST |
| Collector + catalyst pipe | OD 50 ± 5 mm, ~1.0 ± 0.2 m from the 2→1 merge to the muffler inlet (up the right side behind the engine) | EST from photo / fiche |
| Silencer | Shell-type box under the seat, ≈ 330 L × 250 W × 150 H mm, volume 6–8 L. Mass ≈ 5.9 kg: LeoVince says its LV One pair (5.10 kg) is "−0.80 kg vs the OEM" | EST; DER from aftermarket claim |
| Quarter-wave of primaries | f = c/4L ≈ 280–310 Hz at L = 0.45 m (c = 500–560 m/s) | DER |
| Intake | **Down-draft**, airbox under the tank, "optimized air cleaner duct". Oil-coated paper element. 2 × 36EIDW dual bodies (4 × 36 mm). Press: intake and exhaust **duct lengths and diameters changed vs the R6** for mid-range | OEM / PR03a |
| Airbox volume / snorkel | Not published. EST 8 ± 2 L, single front-facing snorkel behind the steering head | EST |
| Stock noise (homologation) | Not found. The EU 97/24/EC drive-by limit for > 175 cc is 80 dB(A) (general knowledge, not sourced here). The stationary value is printed on the registration (U.1) | – |
| Intake parts (CMSNL 5VX6 INTAKE / INTAKE 2) | Throttle body assy 5VX-13750-01 (one assembly). Intake joints 5SL-13586-01 / 5SL-13596-01 ×2 each (R6 5SL parts). Air-cleaner case 1/2 5VX-14411/14421, element 5VX-14451-00. Separate AIR INDUCTION SYSTEM block (secondary air into the exhaust ports) | OEM fiche |

**Character notes for the synth:** a flat-plane inline-4 at 180° gives a smooth, high-pitched howl with the 2nd crank order dominant (rpm/30). The 4-2-1 header with a catalyst and a large underseat box is quiet and muffled at idle (43 Hz fundamental with strong lower-order content from small cylinder-to-cylinder variation), and turns "zingy" above 8,000 rpm. Expect a strong intake/airbox contribution from the down-draft airbox at the rider's knees.

## 6. Aftermarket exhausts (EXHAUSTS.md format)

All fit **S1 2004–2006**. The **2007 5VXL** (Euro 3) changed the exhaust: header 4S8-14610-00 (an S2-family part) with an O2 sensor 2D1-8592A-00, catalyst 4S8-14740-00, muffler 5VX-14710-01. Only the protector 5VX-14708-10 and bracket 5VX-1467K-00 carry over (CMSNL 5VXL; confirmed in PDF 1F5VX-352S1 FIG 12). The 2007 frame is also new: **4S8-21110-29** (PDF 1F5VX-352S1 FIG 20). The 5VXL is therefore an S1 body (visors 5VX-2830C/D) on S2-family (4S8) frame and exhaust parts. Its throttle body is 5S3-13750-00 instead of 5VX-13750-01. Check 2007 fitment separately. The stock silencer is under the seat, so every option is an **underseat twin-can slip-on** that replaces muffler assy 5VX-14710-00 and the protector.

| id | Product | Type | Weight | Legal | Geometry | Sound / sim | Status | Confidence |
|---|---|---|---|---|---|---|---|---|
| `fz6s1-stock` | OEM 5VX-14710-00 + catalyst 5VX-14740-00 | Shell silencer, twin-look outlets | ≈ 5.9 kg (DER from LV claim) | homologated | See §5.2 | Baseline: `openness` 0.45, `mufFc_scale` 1.0 | – | medium |
| `fz6s1-leovince-lvone-8422e` | **LeoVince LV One EVO II, part 8422E**, "2 SLIP-ON", AISI 304 stainless sleeve, technopolymer end cap, carbon strap | Pair of slip-on cans + link pipe | **5.10 kg (−0.80 kg vs OEM)** (re-confirmed 2026-12-17: leovince.com/en-be/product/8422e-lv-one-yamaha-fz6-fz6-ns-fazer-2004-2006 and the US page: 11.24 lb, −1.76 lb) | e-approved (EC 97/24 ch.9) **only with catalyst** | Can L/OD not published. EST oval cans ≈ 330 L × 110 OD each | Straight-through absorptive with dB-killer: `dB_vs_stock` +4 (killer in) / +8 (out), `mufFc_scale` 1.4, `openness` 0.7 | discontinued | high (maker page) |
| ~~`fz6s1-leovince-lvone-3091`~~ | **Duplicate, removed by verifier.** 1811-3091 is the Parts Unlimited (US distributor) number for the same LeoVince 8422E. The US page (leovince.com/en-us/product/1811-3091-…, fetched 2026-12-17) says "Part #: 8422E … Parts Unlimited Part #: 1811-3091", 11.24 lb, "-1.76 lb vs the OEM", "Race only" (US wording), not for sale in California | – | – | – | – | – | – | – |
| `fz6s1-twobrothers-m2-vale` | **Two Brothers Racing M-2 V.A.L.E. dual slip-on**, FZ6 2004–09. Part numbers 005-1170406V / 07V / 08V (re-confirmed by the verifier from the install sheet hosted at jpcycles.com/assets/0000/2667/two_brothers_m2_vale_dual_slip_on_exhaust_yamaha_fz620042009.pdf and manualsdir.com/manuals/628778). US fitment is 2004–09, so the slip-on fits both the 2004–06 and the 2007+ exhaust. Includes slip tube 005-11704S, X-Rings, barrel clamp, licence-plate bracket between the cans, LED plate lamps and turn signals | Twin M-2 canisters (aluminium / carbon / black series), tail tidy | – | US off-road/track wording on some listings | Can sizes not given (only fasteners 6 × 14, 8 × 20 mm). EST 2 × 300 L × 115 OD oval | Deep at idle, "high-pitched scream past 8,000 rpm" (FZ6R guide, secondary). `dB_vs_stock` +8, `mufFc_scale` 1.5, `openness` 0.85, `crackle` 0.4 | closeout | high (install sheet) |
| `fz6s1-gpr-ghost` | **GPR "Ghost" aluminium**, Yamaha FZ6 / Fazer S1–S2 2004–2013 (image name Y.146.AO, unconfirmed code) | Slip-on with link pipe, "mounts inside the original plastics" | – | homologated, removable dB killer | – | `dB_vs_stock` +4/+8 | listed | medium |
| `fz6s1-gpr-m3-poppy` | GPR M3 Poppy double slip-on Y.69.M3.PP, FZ6 600 Fazer S1–S2 | Double slip-on | – | listing says "Catalyst: Not necessary" | – | `dB_vs_stock` +6 | listed | low (title only, page rate-limited) |
| `fz6s1-scorpion-factory` | Scorpion Factory exhaust, Yamaha FZ6 / S (sportsbikeshop listing, now HTTP 410). Search snippet: "only compatible with … FZ6 2004–2006" | Underseat slip-on pair | – | UK road-legal range (EST) | – | Owners: "sound good but aren't very loud" (600riders, secondary). `dB_vs_stock` +3, `openness` 0.6 | gone | low |
| `fz6s1-leovince-full-s1` | LeoVince full system S1 (used listing on 600riders) | 4-2-1 full system | – | – | "fits 2004 2005 2006 FZ6 only due to the length of the midpipe" | `openness` 0.85, header change (no cat) | used only | low |
| `fz6s1-akrapovic-style-virtual` | **Virtual**: no Akrapovič, Yoshimura, Arrow, Remus or Laser S1 underseat slip-on was found | – | – | – | – | Labelled virtual in the UI; must not be shown as a purchasable part | virtual | – |

Intake options: K&N-type panel filter (no S1-specific listing verified): `honk_scale` 1.1, `hiss_scale` 1.2. Airbox snorkel removal is not documented.

## 7. Recordings

**No freely licensed FZ6 (S1) recording exists** on Freesound or Wikimedia Commons (searched 2026-12-17; queries are listed in SOURCES.md §3). Proxies and links:

| rel | Recording | Bike | Licence | Use |
|---|---|---|---|---|
| R6 (same engine family) | [Freesound 855305 "sports_motorbike_motor_engine_r6"](https://freesound.org/people/bodhistone/sounds/855305/), 61 min 16 s, start, stop and long ride, Tascam DR-05X | Yamaha YZF-R6 (year not stated; the FZ6 engine is from the 2003 R6) | **CC0 1.0** | May ship. Best inline-4 600 cc calibration proxy (harmonic balance, rev range). Note: R6 intake/exhaust/cams differ |
| ? (Fazer family) | [Freesound 146428 "Motor Yamaha Fz 600.wav"](https://freesound.org/people/Estudiosdelabuelo/sounds/146428/), 71.4 s; description "Motor Yamaha Fazer 2 600 cm3" | Probably FZS600 2002–03 (carburettor engine) or an FZ6 S2. **Unverified** | CC BY-NC 3.0 | **Analysis only** (non-commercial). Do not ship |
| S1 stock (link only) | YouTube "Yamaha FZ6 Stock Exhaust Sound", youtube.com/watch?v=2TP9J6WMfyw, posted by a 2004 FZ6 owner in a 600riders.com thread that also links baffle-drilled (10 mm / 22 mm) comparison clips | 2004 FZ6 (US, S1 body) | YouTube standard (no reuse) | Listening reference only. The link comes from a search snippet; the forum page returned HTTP 403, so it was not opened |

## 8. Genuine accessories (brochure 3MC-IMB07001-04E p.4)

| # | Accessory | Notes for modelling |
|---|---|---|
| 1 | Sub-cowling (belly pan) | "Available in matching silver" |
| 2 | SBK handlebars | Sportier, flatter bars |
| 3 | Raised windscreen | Taller screen |
| 4 | Luggage rack + 44 L top case | – |
| 5 | Roller (crash) protectors | Bolt-on nylon |
| – | Carbon-fibre front fender | "super-light … saves unsprung weight" |
| 6 | Fazer Powerbike jacket | Clothing |

The CMSNL/PDF catalogues contain no accessory section. Yamaha accessory numbers were not found in free sources.

## 9. Still unknown: measure or find before the final model

1. Rod length, cylinder tilt angle, valve timing, ignition advance curve, rev-limiter rpm.
2. Head-tube top and bottom points, top-clamp offset, shock eye positions (link-less shock: upper mount on the frame behind the engine, lower mount on the swing-arm).
3. Real silencer internals (1 or 2 gas outlets), header pipe diameters and 4→2 pairing.
4. Brake disc ID, PCD and bolt count; wheel hub widths.
5. A true orthogonal side view of an EU 5VX6 (the reference photo is a US bike with perspective; tolerances 25–50 mm).
6. Dyno curves (paid magazine back issues, see SOURCES.md §4).
