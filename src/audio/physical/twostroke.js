// ─────────────────────────────────────────────────────────────────────────────
// Physical TWO-STROKE single (piston-port / reed / rotary-disc, crankcase-scavenged): research/tomos/sounds/
// TWO-STROKE-DESIGN.md. Shares with the four-stroke model (model.js) the listener, the mechanical modal banks, the noise
// table, the Saint-Venant tables, the afterfire / jet-noise / hiss models and MASTER_GAIN; with the multi-cylinder engine
// (multicyl.js) the branching waveguide graph `Net`, which runs the 24–50-segment expansion chambers (a Chain has 16).
//
// Three control volumes, one 360° cycle:
//   cylinder  (p, T, m, mb)    ← transfer ports (crankcase → cylinder, implicit two-volume orifice), → exhaust port (Newton
//                                on the pipe's port pressure), Wiebe burn, Woschni wall heat, blow-by to the crankcase
//   crankcase (pc, Tc, mc, mbc) ← intake (piston-port skirt edge, reed petal ODE in series with the window, or a rotary disc;
//                                Newton on the intake pipe's port pressure), primary compression V_cc(θ) = V_cc0 − A_p·x(θ)
//   pipes     exhaust graph (stock baffled silencer or expansion chamber: header, diffuser, belly, reflector, stinger,
//             silencer) and intake graph (manifold, carb slide, intake silencer box)
// Scavenging: the purity of the exhaust out-flow is (1 − σ)·π^n + σ·χ·π_cc (displacement exponent n, short-circuit σ);
// gas pushed back by the chamber's plugging pulse carries the purity last pushed out (header purity store). The trapped
// burned fraction x_r = mb/m at the spark drives burn rate, cycle-to-cycle variation and the 2T misfire rule; a misfired
// charge stays fresh in the cylinder, so the next cycle has a low x_r and fires hard: the period-2 "4-stroking" at light
// load EMERGES (nothing scripts it). Knock: Livengood-Wu integral on the end gas → rapid end-gas burn + the cylinder's
// (1,0) cavity mode into the structure. Sub-steps ×2 above 9000 rpm, ×3 above 14,000 (cylinder, crankcase, reed, port
// Newtons; the waveguides hold their boundary values over the sub-steps).
//
// Engine def (bikes.js, `type: '2T'`): bore, stroke, rod, cr, crankcase {ccr}, ports {ex, tr, in}, scav {ns, sc},
// ign {type:'magneto'|'cdi', mmBTDC | deg, curve}, misfire {xr0, kr, lamRich, lamLean, kRich, kLean, magLowRpm}, knock {on},
// carb {type, boreMm}, fan {blades}, cal {…}. Every [EST] field is tagged in bikes.js.
//
// Pure JS. The blob worklet fallback (index.js) concatenates model.js + multicyl.js + this file into one scope: every
// top-level name here is prefixed (T2_ / t2) so nothing collides.
// ─────────────────────────────────────────────────────────────────────────────
import { PhysicalEngine, MODEL_INTERNALS, MASTER_GAIN, BLOWBY_AREA, LISTENER_PRESETS } from './model.js';
import { Net, pathsToNet, intakeToNet } from './multicyl.js';

const T2I = MODEL_INTERNALS;
const T2_TAU = Math.PI * 2, T2_DEG = Math.PI / 180, T2_R2D = 180 / Math.PI;
const T2_PATM = 101325, T2_RG = 287, T2_TAMB = 293, T2_LHV = 44e6, T2_AFRST = 14.6, T2_RHOAIR = 1.2;
const T2_NZM = (1 << 18) - 1, T2_CTRL = T2I.CTRL, T2_NPTS = T2I.NPTS, T2_NIPTS = T2I.NIPTS, T2_NSTROBE = T2I.NSTROBE, T2_NSRC = T2I.NSRC, T2_DLEN = T2I.DLEN;
const T2_NT = 1441;              // 360° at 0.25°
const T2_RES = 4;                // table entries per degree
const t2Clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// ── artifact-fixes (2026-12-17, research/tomos/sounds/REALISM-OVERHAUL.md §2) ──
// Contact pulses (A3/A4/A8): impacts excite the modal banks as finite force pulses summed into a short ring (one ring
// per bank), not as one-sample deltas. Ring ≥ the longest pulse + the second-contact delay at 96 kHz.
const T2_RING = 512, T2_RM = T2_RING - 1;
// piston slap: half-sine contact through the oil squeeze film + Hertzian contact, τ_c = τ₀·(δ/δ₀)^½·(v₀/v)^⅕ clamped to
// 0.5…2 τ₀; τ₀ 0.25 ms [CAL; design EST 0.3–1.2 ms: 0.6 ms took 10 dB off 2–4 kHz at 5300 WOT, 0.3 ms 8.6 dB, 0.2 ms
// left 6.5 clicks/s and kurtosis 14 at idle; 0.25 ms: idle 0–0.3 clicks/s, kurtosis > 2 kHz 9–11 (Gilera close mic 6.2 /
// 8.8), build/sound-realism/artifact-fixes/tau-sweep*.log]; secondary motion (chaotic piston tilt): impact energy
// log-normal σ_ln 0.35, angle jitter 3° (1σ), 15 % second contact 0.5–1.5 ms later at 0.3–0.5 of the amplitude [EST].
// The pulse AREA is today's delta (the impulse m·Δv is conserved): the band below ≈ 1/τ_c keeps its level, the
// one-sample "tick" above it goes (cal.slapTauMs overrides τ₀).
const T2_SLAP_TAU0 = 0.25e-3, T2_SLAP_D0 = 50e-6, T2_SLAP_V0 = 1.0, T2_SLAP_SIGE = 0.35, T2_SLAP_JIT = 3, T2_SLAP_P2 = 0.15;
// ring passing a port edge (steel ring on a cast-iron edge) 0.1 ms [EST 0.1–0.3; cal.tickTauMs], reed petal on its seat /
// stop 0.3 ms, amplitude jitter σ_ln 0.3 [EST]; knock (end-gas autoignition time scale) 0.1 ms raised cosine
const T2_TICK_TAU = 0.1e-3, T2_REED_TAU = 0.3e-3, T2_TICK_SIG = 0.3, T2_KNOCK_TAU = 0.1e-3;
// A1 ignition sign-off instead of a hard cut: contact-breaker float (magneto) / coil-dwell limit (battery ignition),
// p_skip = 0.6·x² per revolution, x = (n − n_float)/Δn ≤ 1, then rising to 0.95 at x = 1.5 (guard) [EST].
// Magneto onset 11 500 [EST, CAL]: one cam lobe on the crank (one break per revolution, a car distributor's points see
// 4–8 per cam turn) floats late; the model's own breathing + friction cap a stock APN 6 / A35 in neutral at ≈ 10.6–11.3k
// (WOT brake torque 1.0 Nm @ 9000, 0.5 @ 10 000, 0.15 @ 11 000) with the §7.3 misfire rule signing off. An onset of
// 7300–10 000 rpm held the engine at 40–80 % random skips instead and every refire after a skip run was a hot HF burst
// (D1 sparks on the APN 6 stock slow sweep 418 / 388 vs 122 without skips: artifact-fixes/float-sweep-*.log). Battery
// coil (D7) dwell onset 12 300 [EST]: the coil saturates less with rpm; free-rev max ≈ 13.7k.
const T2_NFLOAT_MAG = 11500, T2_NDWELL_BAT = 12300, T2_DFLOAT = 1000;
// realism-fix-1: contact-breaker BOUNCE (magneto points). Above the onset the follower leaves the cam flank and the points
// open late and erratically: the spark is retarded by a random δ = x·Δθ_b·u (u uniform, x = (n − n_float)/Δn ≤ 1) and is
// not missed below x = 1 (the old skip law stays as the guard above). A late break wastes the charge's work without leaving
// it in the cylinder, so the rpm signs off without the double-charge refire after a skipped spark (with skips, an onset at
// 7200–8200 rpm multiplied the survey's D1 sparks by 4–5 on the A35's open pipes; with p_skip 0.6·x⁴ the APN 6 nobaffle
// neutral WOT hold still had 3–7 refire sparks in 2.5 s, 0 without). Δθ_b 80° [EST, CAL with the stock onset 7000 and
// span 2000 (APN 6) / 2600 (A35) in bikes.js: T9 free rev APN 6 8.66–8.88k, A35 9.45–9.68k; 40° left the engine riding
// into the x > 1 skip guard at 8.6–9.1k with 47–67 % skips]. Battery-coil dwell (D7) keeps the skip law.
const T2_FLOAT_RET = 80;
// independent noise streams (A6 / C9): xorshift32 per consumer indexing the (uniform) noise table at random — no shared
// sequential read pointer, so no ≈ 1 s table loop
const T2_S_PJ = 0, T2_S_TAIL = 1, T2_S_HISS = 2, T2_S_JUD = 3, T2_S_MECH = 4, T2_S_WL = 5, T2_S_WR = 6, T2_S_EV = 7;
// realism-core (REALISM-OVERHAUL.md §3): per-revolution gas-exchange / combustion draws (C1), junction self-noise (C3), fan
// turbulence / bearing train / gear transmission error (C5), ground + early reflections (C7) — each its own stream (C9)
const T2_S_CYC = 8, T2_S_JN = 9, T2_S_FAN = 10, T2_S_BRG = 11, T2_S_TE = 12, T2_S_RV = 13, T2_S_DL = 14, T2_S_HAND = 15, T2_S_SL = 16, T2_S_FAC = 17, T2_NS = 18;
// ── realism-fix-2: slow delivered-charge variation (TWO-STROKE-DESIGN §7.7) ──
// The grip is a human hand: between the stops it wanders (postural sway of the forearm / wrist, road input through the
// bars) by σ_h ≈ 1.5 % of the twist travel in a 0.5–5 Hz band [EST: wrist-angle hold error 0.5–2° on a ≈ 90° grip,
// Vaillancourt & Newell 2000 force-hold variability 1–3 %], zero at the stops (the slide rests on its screw / the full
// stop). The slide of a piston-valve carb (Dell'Orto SHA) is a loose fit in its bore and is shaken by the intake pulse
// and the engine: per revolution its position scatters by σ_s ≈ 0.6 % of the lift (≈ 0.05 mm of 8 mm) as an AR(1)
// (ρ 0.85: the slide stays cocked against one side for a few revolutions) [EST]. Both change the DELIVERED charge, which
// the crankcase and the pipe pass on cycle by cycle (the pipe cannot average a 0.5–5 Hz change of the blow-down).
const T2_HAND_SIG = 0.015, T2_HAND_F1 = 0.5, T2_HAND_F2 = 5, T2_SLIDE_SIG = 0.006, T2_SLIDE_RHO = 0.85;
// realism-fix-2 tried a bearing-rattle impact law (amplitude ∝ √(v_g² + v_i²), v_g ∝ (F_gas·ω)^⅓ from the clearance
// take-up, TWO-STROKE-DESIGN §7.9) and dropped it: at low speed and high load (pulling away) the gas term made each
// impact of the sparse train an audible click (D7 roll D1 sparks 4 → 16, homoet6p slowsweep 121 → 170). The amplitude
// stays independent of the load; `brgF` = √(|ω| / 523.6) at control rate (2T sound round 3, was ∝ ω: at idle the clatter of
// clearances under gas load does not vanish with ω; with ∝ ω an idle fitted to the recordings' 2–8 kHz put 5–8 dB too much
// steady hiss into the pull).

// ── driveline compliance and road / rider speed wander (realism-fix-1; TWO-STROKE-DESIGN §12.7) ──
// In gear the crank does not carry the reflected vehicle rigidly: primary gears, chain, the rear hub's rubber cush drive and
// the tyre are a torsional spring. Below the driveline ("shuffle") mode f_t the crank and the bike move together; above it
// the crank swings on its own inertia, so the per-revolution IMEP scatter shows as crank-speed jitter at the firing rate
// exactly as in neutral (with the vehicle bolted to the crank the road-load jitter was 0.06–0.10 %, T10 asks 0.15–1 %).
// f_t 8 Hz, ζ 0.25 [EST: motorcycle shuffle modes 3–10 Hz, a moped's chain + cush drive on the stiff side]. The road surface,
// the chain's lash and the rider's hand add a slow speed wander ε(t) (two one-poles at 2.5 Hz, RMS 0.25 % [EST]): in follow
// mode (the game) it moves the PLL target, so the engine is no longer pinned to the sim's smooth rpm within ±3 rpm
// (LF waveform correlation over 50 revolutions 0.78 against 0.15 in the pass-by recording, evaluate-1).
const T2_DL_FT = 8, T2_DL_ZETA = 0.25, T2_DL_FW = 2.5, T2_DL_WANDER = 0.0025;
// ── C1: stochastic gas exchange and combustion (REALISM-OVERHAUL.md §3.3 C1; TWO-STROKE-DESIGN §7.6) ──
// Each process is an AR(1) sequence per revolution, ξ_k = ρ·ξ_{k−1} + √(1 − ρ²)·σ·g_k, σ interpolated between WOT and light
// load by the smoothed trapped residual (ℓ = clamp((x̄_r − 0.2)/0.35, 0, 1): residual-rich charge = light load). Columns:
// σ at WOT, σ at light load, ρ. [EST: Blair ch. 3–4 COV(IMEP) 3–8 % WOT / 10–30 % light load; CAL on fs-699628 shimmer]
//   SC  short-circuit fraction of the purity law σ_sc,k = σ̄_sc·exp(ξ − σ²/2) (turbulent transfer streams over the ex. port)
//   N   displacement exponent n_k = n̄·(1 + ξ)               (mixing vs displacement scavenging)
//   TR  transfer-stream discharge coefficient Cd_k = Cd·(1 + ξ) (separation of the transfer jets: the delivered mass varies)
//   LAM fuel transport λ_k = λ̄·(1 + ξ)                      (droplets / film shedding in the slide carb and the crankcase puddle)
//   IGN spark angle ± ξ (deg)                                (contact-breaker scatter; CDI / battery 0.3°)
//   TRB turbulence u′: burn duration × exp(ξ), kernel delay × exp(1.5 ξ), σ × (1 + 2·max(0, x_r − 0.3))
const T2_C1 = { SC: [0.15, 0.35, 0.3], N: [0.05, 0.12, 0.3], TR: [0.04, 0.10, 0.3], LAM: [0.03, 0.08, 0.7], IGN: [0.6, 1.2, 0], TRB: [0.08, 0.20, 0.2] };
// tomos-round2 (TWO-STROKE-DESIGN §7.12): with the slide on its stop every gram of fuel comes through the pilot jet. It meters
// at a few mbar of depression into an emulsion tube, and at idle air speed it is barely atomised: the fuel arrives in slugs and
// droplets and wets the crankcase puddle. The delivered λ then scatters far more per revolution than on the main circuit,
// so the LAM draw's σ is × T2_PILOT_LAM while the throttle is shut [EST: 2T idle COV(IMEP) 20–40 %, Blair ch. 4; CAL 2.2
// (σ_λ 0.08 → 0.18) on the four APN 6 YouTube idles, CALIBRATION.md §23]. Idle and closed-throttle overrun only.
const T2_PILOT_LAM = 2.2;
// ── C2–C4: cyclostationary turbulent flow-noise sources INSIDE the waveguide graph (REALISM-OVERHAUL.md §3.3) ──
// Each is unit-RMS band noise (TPT state-variable band-pass, Q 0.7, centre on the Strouhal frequency f_c = St·U/D, St 0.2
// [LIT Lighthill / Tam]) from its own xorshift stream, times a level law in the local flow state. The pipe fitted filters
// them (a packed silencer absorbs, a straight pipe lets out, a chamber adds its resonances), so exhaust swaps act by
// construction.
//   C2 port blow-down jet, a pressure wave injected at the exhaust port with the pulse wave:
//      p = K_PJ·ρ_j U_j²·√(A_ex/A_pipe)·[1 + K_SH·max(0, NPR − 1.89)],  U_j = min(√(2Δp/ρ_j), c*),
//      f_c = St·U_j/D_h with D_h the hydraulic diameter of the open port window (width × open height)
//   C3 self-noise of the jets through screens (baffle-tube perforation, hole Ø 7 mm EST) and orifices (baffle tail, stinger,
//      restrictor): a dipole pair ±p/2 at the junction, p = K_PD·ρ u_h², u_h = |q_j|/A_open, f_c = St·u_h/d_hole
//   In-duct sources radiate plane waves (every Tomos pipe is below its first cross-mode cut-on, 1.84c/πD ≥ 14 kHz), where a
//   compact flow dipole's power grows as U⁴, not U⁶ (Nelson & Morfey, JSV 1981 [LIT]): the amplitude is ∝ ρU², without the
//   design's (U/c)^a factor (a = 0; with a = 1 the u³ law turned every refire flow peak through the tail orifice into an HF
//   burst: APN 6 3570 rpm kurtosis 3–10 kHz 6.5 → 45, 15 clicks/s).
//   C4 outlet jet outside the pipe (Lighthill: amplitude ∝ U⁴·D, hot-jet density ratio), f_c = St·u_out/D_out
// K_PJ, K_SH, K_PD, K_OJ [CAL jointly on fs-699628 old Tomos (T1) and fs-488695 Simson (T2), REALISM-OVERHAUL.md §10]. K_PJ
// 0.03 → 0.0075: through a straight pipe (nothing filters the HF) a fired idle cycle's choked blow-down jet stood 12–26 dB
// over the 4-stroked ones (U² ∝ c*² at NPR > 1.89 vs ≈ 300 m/s): D1 sparks at idle 68 → 164 / 10 s (APN 6 straight); at
// 0.0075 52, while T1 / T2 / T3 pass counts are unchanged (the can's HF comes from C3 at its orifices).
// K_OJ 2.5e-8 → 6e-7 (realism-fix-1, with U now the turbulence-state velocity u_e like C2 / C3): on the stock can C4 is < 0.1 dB of the mix, so the T1 / T2 fit never constrained it,
// and an open pipe (nobaffle) came out 18 dB darker at 8–16 kHz and 5 dB at 4–8 kHz than the baffled can (T11: nobaffle
// only +1.8 dB(A) over stock). A free jet radiates (U/c)² less than a compact in-duct dipole of the same U (≈ −10 dB at
// 160 m/s, hot gas) but from ≈ 5× the area of the damper's two Ø7 holes (+7 dB): an unbaffled outlet should make about the
// HF of the baffle's orifices. At 6e-7 the APN 6 nobaffle 4–8 kHz is +1.4 dB over stock (+4.2 dB(A) total); the stock
// can, the 15 SLC and every chamber / stinger move ≤ 0.2 dB (their outlet jets stay ≥ 10 dB under the pulse and shell).
// Turbulence is a state, not the instantaneous flow: each source carries a 0-D turbulent kinetic energy k (m²/s²),
//   dk/dt = C_p·u³/L − k^{3/2}/L      (production by the jet shear ∝ u³/L, dissipation ε = k^{3/2}/L, length scale L)
// with C_p = 10⁻³ so that a steady jet settles at √k = 0.1·u (10 % turbulence intensity [EST]); the source then uses the
// effective velocity u_e = √k/0.1 in place of u. The response time L/√k is ≈ 1–3 ms in a strong flow and 5–10 ms in a weak
// one: a sustained flow makes full noise, a 1 ms refire spike through an idling engine's tail orifice raises it only
// partly (with the instantaneous u² law every idle refire was an HF burst: APN 6 idle, exhaust listener, kurtosis > 2 kHz
// 12 → 34, clicks 0.3 → 17/s; real close-mic idle 8.8 / 6.2 fs-140384), and the eddies outlive the pulse that made them
// (the real 3–8 kHz in-cycle energy gap is only 4.7–6.6 dB, fs-699628 / fs-488695). L: 2 × the hole / orifice / open-port
// hydraulic diameter, ≥ 10 mm [EST].
const T2_ST = 0.2, T2_SVFQ = 0.7, T2_K_PJ = 0.0075, T2_K_SH = 0.5, T2_K_PD = 0.08, T2_K_OJ = 6e-7, T2_DHOLE = 0.007, T2_NJN = 3;
const T2_KCP = 1e-3, T2_KLMIN = 0.01;
// ── C5: mechanics without a valve train (REALISM-OVERHAUL.md §3.3 C5) ──
// needle / ball bearing rattle: a dense Poisson impact train, rate λ = λ₀·N/5000 [EST λ₀ 2000/s: two needle cages + two ball
// races, dozens of rolling elements each], each a 0.15 ms contact pulse into the crankcase bank with amplitude
// k_b·(ω/ω_ref)·log-normal(σ_ln 0.25) (at 400/s with σ_ln 0.5 the largest single impacts stood out of an idle as ticks:
// D1 sparks 0 → 19 on the APN 6 15 SLC idle) (clearance impacts of the small-end / big-end cages and
// the main bearings: the non-firing "roughness" a valve-less engine still has; kit bores raise it through the mechanical
// bore law mechK); gear transmission error: the straight-cut primary's whine AM from a ≈ 5 Hz low-passed stream (±20 %) and a
// once-per-revolution runout sideband (15 %); cooling fan: broadband turbulence-ingestion noise, amplitude ∝ N^2.75 on a band at
// f ∝ N (own stream), the blade-pass line keeps its rpm-locked phase with ±5 % AM [EST, CAL fs-488695 Simson fan-cooled stand]
// ── gear train (2T sound round 3) ──
// Every mesh the crank turns whines at its own tooth-passing order (teeth × shaft speed / crank speed), not one fixed order.
// `gearMesh` of the engine def: { crank: pinion teeth, clutch: driven teeth, z: [driving teeth per gear], in: 'clutch' | 'crank' }.
//   'clutch' (APN 6: pinion → clutch on the countershaft → gear pair): orders crank, and z_g·crank/clutch once a gear is in
//   'crank' (A35: two clutched pinions on the crank, a countershaft pinion to the chain side): orders z_g and out·z_g/z'_g
// Level: the transmission-error force ∝ transmitted torque; without load only the lash is chatted across (floor 0.06). The
// case answers with a broad structure resonance (f_c 1.7 kHz, Q 4 [CAL: order 15 of the APN 6 dyno sweeps peaks at
// 5500–7000 rpm = 1.4–1.75 kHz; the rider clip has no line at 5300 rpm = 1.3 kHz and 3 dB at 6100 = 1.5 kHz]); 2nd harmonic of the mesh 0.45 (order 30 stands as far over the comb as order 15).
// sine table (2048 steps, linear interpolation, error < 1.2e-6): x in turns, 0 ≤ x < 32
const T2_SIN = Float64Array.from({ length: 2049 }, (_, i) => Math.sin(2 * Math.PI * i / 2048));
const t2Sin = (x) => { const y = x * 2048, i = y | 0, k = i & 2047; return T2_SIN[k] + (T2_SIN[k + 1] - T2_SIN[k]) * (y - i); };
const T2_GM_FC = 1700, T2_GM_Q = 4, T2_GM_H2 = 0.45, T2_GM_FLOOR = 0.06, T2_GM_BOX = 0.45;
// bearing rattle: share radiated per band. A moped case (≈ 0.2 m) is a poor radiator and stiff at the bearing seats below
// ≈ 2.5 kHz; with the flat bank the random rattle filled 0.5–2 kHz and drowned the crank-synchronous firing sound there (8-rev
// synchronous energy share 0.5–1 kHz: 0.38 against 0.80 in the ride and dyno recordings) [CAL]
const T2_BRG_FR = 2600, T2_BRG_LO = 0.06;
// ── C6: two-circuit slide carburettor with wall-film fuel transport (REALISM-OVERHAUL.md §3.3 C6; Aquino SAE 810494 [LIT]) ──
// Fuel into the runner per control block from the crankcase air flow ṁ_a (cycle-mean) and two circuits:
//   main (needle + main jet, slide open): AFR_main(t) = afr0 + 0.9 − 0.9·min(1, 1.5 t) (the former table, CAL to WOT 12.8)
//   pilot (outlet behind the slide, slide closed): AFR_pilot = 12.2·√(Δp_idle/Δp̄) — its fuel grows with the runner
//     depression Δp̄ (√Δp orifice law) while the air through the closed slide does not: rich on the overrun (Δp̄ 26–29 kPa
//     against 15 kPa at idle, APN 6 probe) instead of the former fixed lean 15.5
//   blend by slide lift w = clamp((t − 0.03)/0.12, 0, 1)
// Wall film (runner + crankcase puddle): dM_f/dt = X·ṁ_f − M_f/τ_f, ṁ_f,case = (1 − X)·ṁ_f + M_f/τ_f, X 0.3, τ_f = 0.3 s ·
// √(ṁ_ref/ṁ_a) (the film evaporates with the gas flow: slower at a closed throttle), 0.1…3 s [EST, CAL on the D7 attack].
// Tip-in: the film steals fuel → the first cycles run lean and the sound swells; overrun: the puddle of the WOT run + the
// rich pilot → irregular rich firing (the 2T burble). λ̄_film feeds C1 (ξ_λ) and the §7.3 misfire rule.
const T2_FILM_X = 0.3, T2_FILM_TAU = 0.3, T2_PILOT_AFR = 12.2, T2_PILOT_DP = 15000, T2_PILOT_DP0 = 1500, T2_PILOT_DPCH = 20000;
// ── C7: radiation and listener (REALISM-OVERHAUL.md §3.3 C7; the 2T listener loop is its own copy of model.js's) ──
// Every source / ear pair adds its GROUND IMAGE (image source at −h_s, path delay from geometry, reflection factor |R| with a
// one-pole loss: asphalt 0.95 above 8 kHz, grass 0.6 with a lag above 500 Hz [LIT Delany–Bazley-like, EST]); AIR ABSORPTION
// by distance (ISO 9613-1, 20 °C / 60 % RH: 0.0757 dB/m at 8 kHz → one one-pole per ear, bypassed below ≈ 10 m); EARLY
// REFLECTIONS from a 4-line Hadamard feedback delay network (7–29 ms, damped above 5 kHz) fed with the mono mix and tapped
// with different signs per ear (decorrelation; the long tail stays the main-thread convolver). Environments (event 'env'):
// 'street' (asphalt, wet −10 dB, RT60 0.3 s: facades of a village street), 'garage' (concrete, −8 dB, 0.6 s), 'field' (grass,
// no reflections), 'anechoic' (old behaviour). Default: 'street'; rider / onboard listeners get the image at half strength
// (the bike body shades the ground) and the reflections 6 dB lower.
const T2_ENV = {
  street: { R: 0.95, fR: 8000, wet: -10, rt: 0.3 }, garage: { R: 0.95, fR: 6000, wet: -8, rt: 0.6 },
  field: { R: 0.6, fR: 500, wet: -99, rt: 0.2 }, anechoic: { R: 0, fR: 8000, wet: -99, rt: 0.2 },
};
// realism-fix-2: the two FACADES of the street as image sources (TWO-STROKE-DESIGN §7.8). A village street is a canyon:
// house fronts ≈ 5 m either side of the riding line [EST 8–12 m between facades], each a specular reflector R ≈ 0.85
// (rendered brick / plaster, windows) — with gaps (yards, side streets, doors) and a setback that changes from house to
// house. Riding past them the image path length and strength therefore change continuously: the setback is a spatial
// AR(1) + one-pole process (σ 0.8 m, correlation length 3 m), the strength R·clamp(0.6 + 0.5·n, 0, 1) another (4 m),
// advanced by the distance ridden (c.speed while rolling in gear; frozen on the stand). At the side listener (3.5 m) the
// far facade's image is ≈ −7 dB re the direct sound: a moving comb with ±1–4 m/s of path-rate (Doppler ≈ ±1 %) that a real
// recording of a riding moped always carries and a static image network never had (T1 harmonic COV 0.21, phase wander
// 18°, LF HNR +11 dB vs 0.5–0.6 / 79–109° / ≤ +8 in the recordings; evaluate-2 gap 1 / 4 / 5).
const T2_FAC = { street: { z: [5.0, -5.5], R: 0.85 }, garage: null, field: null, anechoic: null }, T2_FAC_SZ = 0.8, T2_FAC_LZ = 3, T2_FAC_LR = 4;
const T2_FDN_MS = [7.3, 11.9, 17.7, 23.3, 29.1], T2_FDN_LEN = 4096, T2_FDN_M = T2_FDN_LEN - 1;
// realism-fix-1: PARTIALLY COHERENT ground image. The image of an extended source (muffler shell + tailpipe, fins, crankcase:
// radiating parts spread over σ_h ≈ 0.15 m in height [EST], plus the scatter of wheels / frame / road texture near the
// specular point) interferes with the direct sound only where the path-difference scatter stays below ≈ 1 rad:
// σ_φ = k·σ_h·∂(r_I − r_D)/∂h_s, coherent below f_c = c / (2π·σ_h·∂Δ/∂h_s) (≈ 600 Hz at the 3.5 m side listener, Salomons
// "Computational atmospheric acoustics" §: coherence factor of a partially coherent reflection). The coherent part is
// the image low-passed at f_c; the rest keeps its energy but goes through a per-ear Schroeder all-pass diffuser (phase
// scrambled, no comb). A fully coherent point image (before) dug its first notch into 0.5–1 kHz at every static
// listener (T1 tilt 0.5–1k −5.7 street vs +0.8 anechoic; recording +6.6) and kept the ears coherent (0.87 / 0.87).
// realism-fix-2: the coherent part is the image through TWO one-poles (−3 dB at f_c, 12 dB/oct) READ EARLIER by their
// low-frequency group delay 2/(2π·1.554·f_c) (+ the reflection-loss one-pole's), so it stays in phase with the true image
// where it is coherent. The single one-pole's phase lag (45° at f_c) had moved the first interference notch of the side
// listener from ≈ 950 Hz down to 560–710 Hz (1/6-octave −17 dB vs −6.6 anechoic; the recording −9…+1): that notch, not the
// muffler, was most of T1's 500 Hz–1 kHz deficit (evaluate-2 gap 2).
// FINITE-IMPEDANCE GROUND ('field', grass): Delany–Bazley impedance Z(f) of a σ = 200 kPa·s/m² grass cover [Embleton,
// Piercy & Daigle 1983: 150–300] and the spherical-wave reflection coefficient Q = R_p + (1 − R_p)·F(w) (Chien–Soroka;
// w the numerical distance, F the boundary-loss factor from the Faddeeva function, Weideman 1994). At grazing incidence
// R_p → −1, so far from the bike the image CANCELS the direct sound from ≈ 200 Hz to 1–2 kHz (the classic ground-effect
// dip, 10–20 dB at 50 m) while the low firing harmonics still double: the model's 'field' ground was a hard mirror with a
// 500 Hz one-pole (T5, 50 m pass-by: 500 Hz–1 kHz +1.1 dB re 60–200 Hz vs −13.2 in the recording). Implemented as a
// 128-tap FIR per (source, ear) designed from Q(f)·e^{−iωτ} at each listener update.
const T2_GND_SIGMA = { field: 200e3 }, T2_GF_N = 128, T2_GF_D0 = 12, T2_GF_NFFT = 256;
const T2_GF_COS = new Float64Array(T2_GF_NFFT), T2_GF_SIN = new Float64Array(T2_GF_NFFT);
for (let i = 0; i < T2_GF_NFFT; i++) { T2_GF_COS[i] = Math.cos(2 * Math.PI * i / T2_GF_NFFT); T2_GF_SIN[i] = Math.sin(2 * Math.PI * i / T2_GF_NFFT); }
const T2_GND_SIGH = 0.15, T2_GND_APN = 3, T2_GND_APG = 0.5, T2_GND_APMS = [[1.7, 3.1, 4.3], [2.3, 2.9, 3.7]], T2_GND_APLEN = 1024;
const T2_BRG_L0 = 2000, T2_BRG_TAU = 0.15e-3, T2_BRG_K = 0.09, T2_BRG_SIG = 0.25, T2_TE_AM = 0.2, T2_TE_RUN = 0.15, T2_FAN_BB = 0.8, T2_FAN_AM = 0.05;
// tomos-round2 (TWO-STROKE-DESIGN §7.11): the rider's body over the engine. An ear above the seat (helmet, a rider-held or
// chest camera) and inside the rider's footprint over the crankcase (|Δx| < 0.7 m, |Δz| < 0.45 m, ≥ 0.6 m above it) hears
// the case through / around the seat, thighs and torso: a thick, absorbing screen right at the source, Fresnel number ≫ 1
// above 1 kHz (−10…−15 dB [Maekawa]). The engine path gets 0.85 of its 1.4 kHz low-pass mix (−16 dB at HF), as the rear
// shade does for the wheel. Exhaust and intake are not touched (the outlet has a free line to the side, under the feet).
// APN 6 rider-camera WOT (Bt_Sy7ssfyk, 3 pulls; CALIBRATION.md §23): 1–2 kHz re 60–200 Hz +2.5 / +2.2 / −0.1 → +0.4 / +0.1 /
// −2.2 dB (recording −4.9 / −0.2 / −2.4), 2–4 kHz +1.7 / +1.4 / −0.6 → −1.2 / −1.6 / −3.0 (−11.7 / −6.4 / −6.5) [EST screen].
// An engine ground-image cut (× 0.3) was tried with it and dropped (it took 0.5–1 kHz 1.2 dB further from the recordings).
const T2_RZ_SHADE = 0.85;
// realism-fix-2: afterfire IGNITION SOURCE. A pocket of unburned HC + O2 in the header is lit by the burned gas of the next
// FIRED blow-down (≈ 1100–1400 K), not by the pipe: that gas loses its heat to the Ø20–24 mm header in τ_g = ρ·c_p·D/(4·h)
// ≈ 0.45·1150·0.006/60 ≈ 0.05–0.1 s [D: h ≈ 40–80 W/m²K pulsating pipe flow] and is pushed out by the following
// deliveries. The ignition temperature therefore relaxes from T_port toward the WALL, T_w = T_amb + 0.55·(T_port − T_amb)
// [EST: header flange 350–450 °C at cruise, a Tomos header never glows], with the age of the last fired blow-down:
// T_ig = T_w + (T_port − T_w)·e^{−age/τ_g}. Before, T_port (the slow 6 s port-gas temperature) lit the pocket directly, so
// after the kill switch the engine kept pumping fresh mixture into a "hot" header and popped 2–5 times on the run-down
// (live: 16 / 17 kill-phase pops APN 6 / A35 over the exhaust set); a real one runs down silent or with a single late pop.
const T2_IGK_TAU = 0.07, T2_IGK_WALL = 0.55;
// Rear crankcase shading (design §C7, realism-fix-2): the wheel-grazing sight line argues for a 0.65 mix, but it
// removed the HF that masks the exhaust pulse fronts at the rear listener (D1 sparks on a 4-scenario survey subset
// APN 6 / A35 / D7 23 / 43 / 505 without it -> 35 / 67 / 567 with it), so it is disabled (0 = model.js shading only).
const T2_REAR_SHADE = 0;
const T2_JORI = 1, T2_JSCR = 2;
// Faddeeva w(z) = e^{−z²}·erfc(−iz) (Weideman 1994, N = 24 rational expansion; |error| < 1e-8 in the upper half plane,
// reflection w(z) = 2e^{−z²} − w(−z) below). Writes [re, im] into T2_FW.
const T2_FW = new Float64Array(2), T2_WN = 24, T2_WL = Math.sqrt(T2_WN / Math.SQRT2), T2_WA = (() => {
  const M = 2 * T2_WN, M2 = 2 * M, f = new Float64Array(M2);
  for (let k = -M + 1; k <= M - 1; k++) { const t = T2_WL * Math.tan(k * Math.PI / M / 2); f[k + M] = Math.exp(-t * t) * (T2_WL * T2_WL + t * t); }
  // a = real(fft(fftshift(f))) / M2, then flipud(a(2:N+1))
  const g = new Float64Array(M2); for (let i = 0; i < M2; i++) g[i] = f[(i + M) % M2];
  const a = new Float64Array(T2_WN);
  for (let n = 1; n <= T2_WN; n++) { let re = 0; for (let i = 0; i < M2; i++) re += g[i] * Math.cos(2 * Math.PI * n * i / M2); a[T2_WN - n] = re / M2; }
  return a;
})();
function t2Faddeeva(x, y) {
  if (y < 0) {
    t2Faddeeva(-x, -y); const e = Math.exp(y * y - x * x), ph = -2 * x * y;
    T2_FW[0] = 2 * e * Math.cos(ph) - T2_FW[0]; T2_FW[1] = 2 * e * Math.sin(ph) - T2_FW[1]; return;
  }
  const L = T2_WL, dr = L + y, di = -x; // L − i·z
  const nr = L - y, ni = x;                // L + i·z
  const dd = dr * dr + di * di, Zr = (nr * dr + ni * di) / dd, Zi = (ni * dr - nr * di) / dd;
  let pr = 0, pi = 0; for (let k = 0; k < T2_WN; k++) { const tr = pr * Zr - pi * Zi + T2_WA[k], ti = pr * Zi + pi * Zr; pr = tr; pi = ti; }
  const d2r = dr * dr - di * di, d2i = 2 * dr * di, d2 = d2r * d2r + d2i * d2i; // (L − iz)²
  const q1r = 2 * (pr * d2r + pi * d2i) / d2, q1i = 2 * (pi * d2r - pr * d2i) / d2;
  const s = 1 / Math.sqrt(Math.PI);
  T2_FW[0] = q1r + s * dr / dd; T2_FW[1] = q1i - s * di / dd;
}
/** spherical-wave ground reflection coefficient Q (e^{−iωt} convention) of a Delany–Bazley ground → T2_FW = [re, im] */
function t2GroundQ(f, sigma, r2, cth) {
  const X = Math.max(1e-4, 1.2 * f / sigma);
  const Zr = 1 + 0.0571 * Math.pow(X, -0.754), Zi = 0.087 * Math.pow(X, -0.732);
  const ar = Zr * cth, ai = Zi * cth, den = (ar + 1) * (ar + 1) + ai * ai;
  const Rr = ((ar - 1) * (ar + 1) + ai * ai) / den, Ri = (ai * (ar + 1) - (ar - 1) * ai) / den;
  const zz = Zr * Zr + Zi * Zi, br = Zr / zz + cth, bi = -Zi / zz;   // 1/Z + cosθ
  const k = T2_TAU * f / 343, sq = Math.sqrt(k * r2 / 2) * Math.SQRT1_2; // √(i·k·r₂/2) = sq·(1 + i)
  const wr = sq * (br - bi), wi = sq * (br + bi);
  t2Faddeeva(wr, wi);
  // F = 1 + i√π·w·W(w)
  const sp = Math.sqrt(Math.PI), pr = wr * T2_FW[0] - wi * T2_FW[1], pim = wr * T2_FW[1] + wi * T2_FW[0];
  const Fr = 1 - sp * pim, Fi = sp * pr;
  const omr = 1 - Rr, omi = -Ri;
  T2_FW[0] = Rr + omr * Fr - omi * Fi; T2_FW[1] = Ri + omr * Fi + omi * Fr;
} // multicyl.js GJ_ORI / GJ_SCR
// tan(π f/fs) for the SVF, f/fs ∈ [0, 0.45] in 1024 steps
const T2_TANT = new Float64Array(1026); for (let i = 0; i < 1026; i++) T2_TANT[i] = Math.tan(Math.PI * Math.min(i, 1024) * (0.45 / 1024));
// orifice flow into T2_OF[0] (a double returned from a non-inlined call is boxed: same pattern as model.js ofl)
const T2_OF = new Float64Array(1);
function t2Ofl(CdA, p1, T1, p2, T2, gw) {
  let sgn = 1, pu = p1, Tu = T1, pr;
  if (p1 < p2) { sgn = -1; pu = p2; Tu = T2; pr = p1 / p2; } else pr = p2 / p1;
  const LO = T2I.PSI_LO, HI = T2I.PSI_HI, x = pr * T2I.PSI_N, i = x | 0, f = x - i;
  const a = LO[i] + (LO[i + 1] - LO[i]) * f, b = HI[i] + (HI[i + 1] - HI[i]) * f;
  T2_OF[0] = sgn * CdA * pu / Math.sqrt(T2_RG * Tu) * (a + (b - a) * gw);
}

/** flags of the segments that are read linearly (seg.lin), in Net's segment order; undefined when there are none */
function t2LinSeg(net) {
  const f = []; for (const b of net.branches) for (const g of b.segs) f.push(g.lin ? 1 : 0);
  return f.includes(1) ? Uint8Array.from(f) : undefined;
}
/**
 * Exhaust read() of the 2T pipes (installed on the engine's exhaust Net instances; the intake and every other engine keep
 * multicyl.js Net.read). Identical to Net.read's finite-amplitude branch plus WEAK-SHOCK DISSIPATION (two-stroke-fixes,
 * 2026-12-17): a COMPRESSION of local amplitude p' > 0 loses the fraction κ·p'/p_atm of its AC part per metre of travel,
 * broadband (the steepened front keeps its shape and its harmonics; only its strength decays). Rarefactions spread instead
 * of steepening, never form a shock and are not dissipated (the diffuser's suction wave keeps its full strength). A weak shock / sawtooth of relative
 * amplitude ε decays at dε/dx ≈ −β·k·ε²/(πγ) (β = (γ+1)/2, k = the pulse's wavenumber): for the 1–2 ms 2T blow-down
 * pulse (k ≈ 4–7 /m in 850 K gas) that is κ ≈ 1.1–2.0 /m per unit p'/p_atm [D, order of magnitude] → net.shockLoss.
 * Without it the steepening (shock: 1) in the long, nearly loss-free stock header made the pipe's lowest mode a hardening
 * resonance with a JUMP: the stock A35 sweep stepped +3.5 dB (+8 dB above 2.5 kHz) within 0.1 s at 5550 rpm and fell
 * back at 6000 (sound-review r2 #15); the APN 6 stock +3.8 dB at 7100. With κ 1.5 /m the onset is continuous (A35
 * sweep ≤ 1.1 dB per 0.1 s, the 5474 → 5536 step +2.8 → +0.9 dB; APN 6 ≤ 0.5 dB). Cost: the D7 on-pipe charging
 * efficiency 0.56 → 0.52 (still × 1.41 over the off-pipe dip), WOT 4.2 → 3.9 kW at 11,500 (was already short of the
 * factory 7 kW). Linear pipes (nl 0) run the house read() unchanged.
 * EQUAL-AREA READ (artifact-fixes A2, REALISM-OVERHAUL.md §2): in the strongest blow-down pulses the read point of a long
 * header segment ran 8–17 samples ahead within one output sample; the point read dropped the overtaken samples, the
 * pipe's outlet flow stepped and the dQ/dt radiation turned the step into a one-sample HF spike ("little points that spark
 * out"). The read speed is now capped at 2 samples per sample (symmetric with the 0.05 floor) and a read that advances by
 * a > 1 samples returns the mean of the line over the overtaken part of the path, [p − (a − 1), p] (lineBoxMean): every
 * sample contributes, the front is band-limited, and the read stays continuous at a = 1. networks-2t.js splits the straight pipes into ≤ 0.1 m segments so the cap rarely binds.
 */
function t2ShockRead() {
  const kap = this.kShock > 0 ? this.kShock : 0;
  if (this.nl === 0) { Net.prototype.read.call(this); return; }
  const w = this.w, lf = this.lf, lb = this.lb, nS = this.nS, nl = this.nl;
  const Na = this.N, la = this.la, lk = this.lk, lg = this.lg, lpF = this.lpF, lpB = this.lpB, dcF = this.dcF, dcB = this.dcB, fo = this.fo, bo = this.bo, ad = this.dcA;
  const lOff = this.lOff, lMask = this.lMask, lCap = this.lCap, nlK = this.nlK, nlF = this.nlF, nlB = this.nlB, nfE = this.nfE, nbE = this.nbE, Lseg = this.L;
  const kP = kap / T2_PATM;
  const lin = this.linSeg;
  for (let i = 0; i < nS; i++) {
    // Net allocates a power-of-two ring per segment. Mask only integer indices.
    const off = lOff[i], cap = lCap[i], mask = lMask[i], wl = w & mask;
    if (lin !== undefined && lin[i] === 1) {
      // small-signal segment (seg.lin, networks-2t.js): fixed delay, no steepening, no shock loss; the delay still slews
      let n = Na[i]; const nP = nfE[i]; if (n > nP + 0.95) n = nP + 0.95; else if (n < nP - 0.95) n = nP - 0.95;
      if (n > cap - 4) n = cap - 4; if (n < 1) n = 1; nfE[i] = n; nbE[i] = n;
      let q = wl - n; if (q < 0) q += cap; const q0 = q | 0, qf = q - q0, a0 = off + q0, a1 = off + ((q0 + 1) & mask);
      const xf = lf[a0] + (lf[a1] - lf[a0]) * qf, xb = lb[a0] + (lb[a1] - lb[a0]) * qf, a = la[i], k = lk[i], g = lg[i];
      const lF = lpF[i] + a * (xf - lpF[i]), lB = lpB[i] + a * (xb - lpB[i]), dF = dcF[i] + ad * (xf - dcF[i]), dB = dcB[i] + ad * (xb - dcB[i]);
      lpF[i] = lF; lpB[i] = lB; dcF[i] = dF; dcB[i] = dB;
      fo[i] = dF + g * (xf + k * (lF - xf) - dF); bo[i] = dB + g * (xb + k * (lB - xb) - dB);
      continue;
    }
    const kq = nlK[i] * nl, N0 = Na[i], nfP = nfE[i], nbP = nbE[i];
    let nf = N0 / (1 + kq * nlF[i]), nb = N0 / (1 + kq * nlB[i]);
    if (nf > nfP + 0.95) nf = nfP + 0.95; else if (nf < nfP - 1) nf = nfP - 1;
    if (nb > nbP + 0.95) nb = nbP + 0.95; else if (nb < nbP - 1) nb = nbP - 1;
    nf = Math.max(1, Math.min(nf, cap - 4)); nb = Math.max(1, Math.min(nb, cap - 4));
    nfE[i] = nf; nbE[i] = nb;
    let pf = wl - nf; if (pf < 0) pf += cap; let pb = wl - nb; if (pb < 0) pb += cap;
    const f0 = pf | 0, ff = pf - f0, f1 = (f0 + 1) & mask, b0 = pb | 0, bfr = pb - b0, b1 = (b0 + 1) & mask;
    // box mean over the overtaken part [p − (a − 1), p] when the read advances a > 1.1 samples (lineBoxMean, inlined: the
    // box spans ≤ 2 cells since a ≤ 2; below 1.1 the box is ≤ 0.1 sample wide and equals the point read to < 5 % of one
    // sample difference, so the switch is seamless)
    const wF = nfP - nf, wB = nbP - nb;
    let xf, xb;
    if (wF > 0.1) {
      let q = pf - wF; if (q < 0) q += cap;
      const k = q | 0, g0 = q - k, k1 = k + 1 === cap ? 0 : k + 1, v0 = lf[off + k], v1 = lf[off + k1];
      if (g0 + wF <= 1) { const g1 = g0 + wF; xf = (v0 * wF + (v1 - v0) * (g1 * g1 - g0 * g0) * 0.5) / wF; }
      else { const st = 1 - g0, r = wF - st, k2 = k1 + 1 === cap ? 0 : k1 + 1; xf = (v0 * st + (v1 - v0) * (1 - g0 * g0) * 0.5 + v1 * r + (lf[off + k2] - v1) * r * r * 0.5) / wF; }
    } else xf = lf[off + f0] + (lf[off + f1] - lf[off + f0]) * ff;
    if (wB > 0.1) {
      let q = pb - wB; if (q < 0) q += cap;
      const k = q | 0, g0 = q - k, k1 = k + 1 === cap ? 0 : k + 1, v0 = lb[off + k], v1 = lb[off + k1];
      if (g0 + wB <= 1) { const g1 = g0 + wB; xb = (v0 * wB + (v1 - v0) * (g1 * g1 - g0 * g0) * 0.5) / wB; }
      else { const st = 1 - g0, r = wB - st, k2 = k1 + 1 === cap ? 0 : k1 + 1; xb = (v0 * st + (v1 - v0) * (1 - g0 * g0) * 0.5 + v1 * r + (lb[off + k2] - v1) * r * r * 0.5) / wB; }
    } else xb = lb[off + b0] + (lb[off + b1] - lb[off + b0]) * bfr;
    const low = -0.6 / kq, high = 4 / kq;
    nlF[i] = Math.max(low, Math.min(xf - dcF[i], high)); nlB[i] = Math.max(low, Math.min(xb - dcB[i], high));
    const a = la[i], k = lk[i], g = lg[i];
    lpF[i] += a * (xf - lpF[i]); lpB[i] += a * (xb - lpB[i]);
    const dF = dcF[i] + ad * (xf - dcF[i]), dB = dcB[i] + ad * (xb - dcB[i]);
    dcF[i] = dF; dcB[i] = dB;
    const yf = (1 - k) * xf + k * lpF[i], yb = (1 - k) * xb + k * lpB[i];
    const kl = kP * Lseg[i], af = xf - dF, ab = xb - dB;
    const sf = 1 - kl * (af > 0 ? af : 0), sb = 1 - kl * (ab > 0 ? ab : 0);
    fo[i] = dF + g * (sf > 0.2 ? sf : 0.2) * (yf - dF);
    bo[i] = dB + g * (sb > 0.2 ? sb : 0.2) * (yb - dB);
  }
}

/** slider-crank piston travel from TDC (m) */
function t2x(thDeg, r, l) { const t = thDeg * T2_DEG, s = Math.sin(t); return r * (1 - Math.cos(t)) + l - Math.sqrt(l * l - r * r * s * s); }

/**
 * Port geometry of a 2T engine def (allocates; used by the engine, the lab and the tests). Angles ATDC in 0…360.
 * A port of duration D (piston-controlled, symmetric about BDC) opens at 180 − D/2: its roof is at the timing height
 * h = S − x(180 − D/2) above BDC (TWO-STROKE-DESIGN §4). The open height is clamped to the window height.
 */
export function twoStrokeGeometry(e) {
  const S = e.stroke / 1000, r = S / 2, l = e.rod / 1000, B = e.bore / 1000;
  const Ap = Math.PI / 4 * B * B, Vd = Ap * S, Vc = Vd / (e.cr - 1);
  const P = e.ports || {}, ex = P.ex || {}, tr = P.tr || {}, inn = P.in || {};
  const exDur = ex.dur || 135, trDur = tr.dur || 94;
  const exOpen = 180 - exDur / 2, trOpen = 180 - trDur / 2;
  const hEx = S - t2x(exOpen, r, l), hTr = S - t2x(trOpen, r, l);
  const inType = inn.type || 'piston';
  const inDur = inn.dur || 130;
  // piston-port intake: the skirt uncovers the port while the piston is above x(θ_IO), θ_IO = −dur/2 (symmetric about TDC)
  // rotary disc: the cut-out angles (io / ic, ° ATDC) instead of the skirt
  const inOpen = inType === 'disc' ? (inn.io != null ? inn.io : 225) : 360 - inDur / 2, inClose = inType === 'disc' ? (inn.ic != null ? inn.ic : 65) : inDur / 2;
  const hIn = t2x(inDur / 2, r, l);
  const ccr = (e.crankcase && e.crankcase.ccr) || 1.3;
  const Vcc0 = ccr * Vd / (ccr - 1);
  const ign = e.ign || {};
  const advDeg = ign.deg != null ? ign.deg : ign.mmBTDC != null ? twoStrokeMmToDeg(ign.mmBTDC, r, l) : 18;
  return {
    S, r, l, B, Ap, Vd, Vc, Vcc0, ccr,
    exOpen, exClose: 360 - exOpen, trOpen, trClose: 360 - trOpen, hEx, hTr, hIn, inOpen, inClose, inType, inDur,
    exWin: (ex.height || hEx * 1000) / 1000, trWin: (tr.height || hTr * 1000) / 1000, inWin: (inn.height || hIn * 1000) / 1000,
    blowdown: (exDur - trDur) / 2, advDeg,
  };
}
/** ignition timing in mm BTDC → crank degrees (TWO-STROKE-DESIGN §7.2), rod-exact */
export function twoStrokeMmToDeg(mm, r, l) {
  const target = mm / 1000; let lo = 0, hi = 90;
  for (let i = 0; i < 50; i++) { const mid = 0.5 * (lo + hi); if (t2x(mid, r, l) < target) lo = mid; else hi = mid; }
  return 0.5 * (lo + hi);
}
/** firing events per 720° (the Engine Lab draws 720° cycles) */
export const TWO_STROKE_FIRINGS_PER_720 = 2;

export class TwoStrokeEngine extends PhysicalEngine {
  constructor(fs = 48000, seed = 0xC0FFEE) {
    super(fs, seed);
    this.isTwoStroke = true; this.kind = '2T'; this.dcOn = false;
    this.pipeOut = new Float64Array(4);
    this.exG = new Net(); this.exGOld = new Net(); this.exGNext = new Net(); this.inG = new Net();
    // exhaust pipes: weak-shock dissipation (t2ShockRead; κ per net from spec.shockLoss at configure)
    for (const X of [this.exG, this.exGOld, this.exGNext]) { X.read = t2ShockRead; X.kShock = 0; }
    this.nExOldG = 0; this.nExNextG = 0; this.oldHold = false; this.inTail = 0; this.engTail = 0; this.tailOn = 0; this.tailK = 1 - 1 / (0.004 * this.fs);
    // port-gas temperature / flow for Net.temps(); seeded hot so the first updateGas(true) (configure → setExhaust)
    // snaps the pipe to sane delays (a 0 K port made c → 0 and the delay outgrew the segment's line → NaN)
    this.cT1 = new Float64Array(1); this.cMd1 = new Float64Array(1); this.cT1[0] = 700; this.cMd1[0] = 0.002;
    this.knockB = new T2I.Modal(2); this.shellB = new T2I.Modal(6); this.nShell = 0; this.shellDP = 0;
    // gear train (T2_GM_*): orders, levels and phases live here, not in configure(): a pipe swap on the running engine must not
    // cut the whine off in mid-cycle (a click); another gearbox comes in through _gearMesh's order change
    this.whO1 = 0; this.whO2 = 0; this.whA1 = 0; this.whA2 = 0; this.whS1 = 0; this.whS2 = 0; this.whH1 = T2_GM_H2; this.whH2 = T2_GM_H2; this.whPh2 = 0;
    this.fanBP = new T2I.Biquad(); this.ringHP = new T2I.Biquad();
    this.wBins2 = new Float64Array(360);
    this.stats.knocks = 0; this.stats.dr = 0; this.stats.te = 0; this.stats.se = 0; this.stats.ce = 0; this.stats.pccMax = 0; this.stats.pccMin = 0;
    this.stats.floatSkips = 0;
    this.quality = 'high';
    // independent xorshift32 noise streams (T2_S_*), seeded from the engine seed and scrambled
    this.t2s = new Int32Array(T2_NS);
    for (let k = 0; k < T2_NS; k++) { let z = (Math.imul((seed >>> 0) ^ 0x2545f491, 2 * k + 1) ^ Math.imul(k + 1, 0x9e3779b1)) | 0; if (z === 0) z = k + 1; this.t2s[k] = z; for (let i = 0; i < 8; i++) this._t2n(k); }
    // contact-pulse rings (block, head, knock banks) and their shared read index
    this.ringB = new Float64Array(T2_RING); this.ringH = new Float64Array(T2_RING); this.ringK = new Float64Array(T2_RING); this.ringD = new Float64Array(T2_RING); this.ringW = 0;
    // realism-fix-1: diffuse (high-modal-density) structure path of the bearing train, 8 overlapping low-Q modes
    this.brgB = new T2I.Modal(8); this.faxPrev = 0; this.dFm = 0; this.dFn = 0; this.cD1 = 0; this.cD2 = 0;
    this.dlOn = 1; this.dlAct = false; this.wv = 0; this.dlPhi = 0; this.dlE1 = 0; this.dlE2 = 0; this.dlEps = 0; this.dlWander = T2_DL_WANDER;
    this.pFloat = 0; this.xFloat = 0; this.limType = 'none'; this.nFloat = T2_NFLOAT_MAG; this.dFloat = T2_DFLOAT; this.knockN = 5; this.knockHm = 1;
    // C1 AR(1) states (SC, N, TR, LAM, IGN, TRB) and the per-revolution values they set
    // SVF states (2 per filter): 0 port jet, 1–3 junction self-noise, 4–5 outlet jets, 6 fan turbulence
    this.miAcc = 0; this.pinAcc = 0; this.maS = 0; this.depS = T2_PILOT_DP; this.filmM = 0; this.afrFilm = 12.8; this.maRef = 1e-3;
    this.facOn = false; this.facZ = new Float64Array(2); this.facR = 0; this.facN = new Float64Array(8); this.facD = new Float64Array(4); this.facDd = new Float64Array(4); this.facG = new Float64Array(4); this.facGd = new Float64Array(4); this.facEar = new Float64Array(6); this.facSrc = new Float64Array(3); this.facGref = new Float64Array(2); this.em = new Float32Array(T2_DLEN);
    this.lDelG = new Float64Array(8); this.lGainG = new Float64Array(8); this.lLpG = new Float64Array(8); this.gA = 1; this.lLpC = new Float64Array(8); this.lCA = new Float64Array(8).fill(1); this.lLpC2 = new Float64Array(8); this.gFir = new Float64Array(8 * T2_GF_N); this.gFirOn = false; this.gFirB = new Int32Array(8); this.gAp = new Float64Array(2 * T2_GND_APN * T2_GND_APLEN); this.gApD = new Int32Array(2 * T2_GND_APN).fill(1); this.gApW = 0; this.airA = 1; this.airL = 0; this.airR = 0; this.airL2 = 0; this.airR2 = 0;
    this.fdn = new Float32Array(4 * T2_FDN_LEN); this.fdnW = 0; this.fdnD = new Int32Array(4); this.fdnG = new Float64Array(4); this.fdnLp = new Float64Array(4); this.fdnA = 0.5; this.fdnWet = 0; this.envName = null;
    this.svf = new Float64Array(16); this.tke = new Float64Array(8); this.teLp = 0; this.fanLp = 0; this.brgThr = 0; this.fanBB = 0; this.fanFc = 1000; this.teA = 1e-3; this.jnJ = new Int32Array(T2_NJN); this.jnA = new Float64Array(T2_NJN); this.jnD = new Float64Array(T2_NJN); this.jnL = new Float64Array(T2_NJN); this.jnS = new Int32Array(T2_NJN).fill(-1); this.jnG = new Float64Array(T2_NJN).fill(1); this.nJn = 0;
    this.kPJ = T2_K_PJ; this.kSH = T2_K_SH; this.kPD = T2_K_PD; this.kOJ = T2_K_OJ; this.pjDh = 0.01; this.pjLk = 2;
    this.c1x = new Float64Array(6); this.hand1 = 0; this.hand2 = 0; this.hand3 = 0; this.slX = 0; this.slK = 1; this.brgF = 1; this.rzOn = false; this.c1On = 1; this.c1K = 1; this.scNe = 2; this.misMix = 1; this.drS = 0.3; this.burnLamK = 2; this.xrS = 0.3; this.scSk = 0.15; this.scNk = 2; this.cdTrK = 0.68; this.lamK = 1;
  }
  /** unit-RMS band noise: white input x (uniform ±1, RMS 1/√3) through the TPT state-variable band-pass of filter i at f (Hz),
   *  Q T2_SVFQ, normalised by the band's noise bandwidth (π f / (2Q) of fs/2) so the output RMS does not depend on f */
  _svfBN(i, x, f) {
    let fn = f / this.fs; if (fn < 0.0005) fn = 0.0005; else if (fn > 0.45) fn = 0.45;
    const u = fn * (1024 / 0.45), iu = u | 0, gt = T2_TANT[iu] + (T2_TANT[iu + 1] - T2_TANT[iu]) * (u - iu);
    const S = this.svf, j = 2 * i, k = 1 / T2_SVFQ, a1 = 1 / (1 + gt * (gt + k)), a2 = gt * a1, a3 = gt * a2;
    // Normalize the incoming white noise. Scaling the output also rescales
    // stored energy when a flow reversal abruptly narrows the band, causing a tick.
    const input = x * Math.sqrt(3 * T2_SVFQ / (Math.PI * fn));
    const ic1 = S[j], ic2 = S[j + 1], v3 = input - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
    S[j] = 2 * v1 - ic1; S[j + 1] = 2 * v2 - ic2;
    // k·v1 = unit peak gain; white of RMS 1/√3 through it has RMS √(π f/(2Q)·2/fs)/√3 ⇒ × √(3·Q/(π fn))
    return k * v1;
  }
  /** 0-D turbulence state i driven by the jet velocity u (m/s) over length scale L (m): returns u_e² = k / 0.01 */
  _tke(i, u, L) { const K = this.tke, k = K[i], dt = this.dt; let kn = k + dt * (T2_KCP * u * u * u - k * Math.sqrt(k)) / L; if (kn < 0) kn = 0; K[i] = kn; return 100 * kn; }
  /** ≈ Gaussian (4-sum of uniforms, unit variance) from noise stream k */
  _t2gs(k) { let a = 0; for (let i = 0; i < 4; i++) a += (this._t2n(k) >>> 0) / 4294967296; return (a - 2) * 1.732; }
  /** C1: advance the AR(1) gas-exchange / combustion draws one revolution (load proxy ℓ from the smoothed residual) */
  _c1Draw(xr) {
    this.xrS += 0.15 * (xr - this.xrS);
    const ell = t2Clamp((this.xrS - 0.2) / 0.35, 0, 1), on = this.c1On * this.phys.ccv, X = this.c1x, P = T2_C1;
    const step = (i, q, sigMul) => { const s = (q[0] * this.c1K + (q[1] - q[0] * this.c1K) * ell) * sigMul * on, r = q[2]; X[i] = r * X[i] + Math.sqrt(1 - r * r) * s * this._t2gs(T2_S_CYC); return s; };
    const sSc = step(0, P.SC, 1);
    this.scSk = t2Clamp(this.scS * Math.exp(X[0] - 0.5 * sSc * sSc), 0, 0.6);
    step(1, P.N, 1); this.scNk = this.scN * t2Clamp(1 + X[1], 0.5, 1.6);
    step(2, P.TR, 1); this.cdTrK = this.cdTr * t2Clamp(1 + X[2], 0.6, 1.4);
    step(3, P.LAM, this.thrS <= 0.02 ? T2_PILOT_LAM : 1); this.lamK = t2Clamp(1 + X[3], 0.7, 1.3);
    step(4, P.IGN, this.ignType === 'magneto' && !this.batteryIgn ? 1 : 0.4);
    step(5, P.TRB, 1 + 2 * Math.max(0, xr - 0.3));
    // slide flutter (T2_SLIDE_*): AR(1) per revolution on the slide lift, not at the stops, not on a CV carb (vacuum piston)
    const tq = this.thrS; this.slX = T2_SLIDE_RHO * this.slX + Math.sqrt(1 - T2_SLIDE_RHO * T2_SLIDE_RHO) * T2_SLIDE_SIG * this._t2gs(T2_S_SL);
    this.slK = this.carbType === 'cv' ? 1 : 1 + (tq > 0.02 && tq < 0.98 ? this.slX * this.c1On : 0);
  }
  /** one step of noise stream k (int32 state) */
  _t2n(k) { const S = this.t2s; let z = S[k]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; S[k] = z; return z; }
  /** uniform [0, 1) from the event stream */
  _t2u() { return (this._t2n(T2_S_EV) >>> 0) / 4294967296; }
  /** ≈ Gaussian (4-sum) from the event stream */
  _t2g() { return (this._t2u() + this._t2u() + this._t2u() + this._t2u() - 2) * 1.732; }
  /** half-sine force pulse of AREA A, duration tau (s), starting delay (s) from the current sample, into a contact ring */
  _pulse(ring, A, tau, delay) {
    let n = Math.round(tau * this.fs); if (n < 1) n = 1; else if (n > 240) n = 240;
    let d = Math.round(delay * this.fs); if (d < 0) d = 0; else if (d > 250) d = 250;
    const a = A * Math.sin(Math.PI / (2 * n)), th = Math.PI / n; // Σ_k sin(π(k+½)/n) = 1 / sin(π/2n)
    let w = (this.ringW + d) & T2_RM;
    for (let k = 0; k < n; k++) { ring[w] += a * Math.sin(th * (k + 0.5)); w = (w + 1) & T2_RM; }
  }

  // ── configuration ──────────────────────────────────────────────────────────
  configure(cfg) {
    // a whole new engine (bike or kit) on a running one: the old pipe rings out while the new one fades in (_pipes2), the last
    // samples of the intake and the engine block lead over into the new ones within 4 ms, and the listener's room keeps sounding
    this.dcOn = this.ready && this.exG.ready; this.ready = false;
    const mdOld = this.mdExP, iL = this.dlW > 0 ? this.dlW - 1 : T2_DLEN - 1, inLast = this.dl[2][iL], engLast = this.dl[3][iL];
    if (this.dcOn) { const t = this.exGOld; this.exGOld = this.exG; this.exG = t; }
    const e = cfg.engine, fs = this.fs, G = twoStrokeGeometry(e);
    this.E = e; this.autoGear = -1; this.geo2 = G;
    this.wallBoreFactor = 3.26 * Math.pow(G.B, -0.2);
    this.B = G.B; this.S = G.S; this.r = G.r; this.lam = G.r / G.l; this.Ap = G.Ap; this.Vd = G.Vd; this.Vc = G.Vc; this.Vcc0 = G.Vcc0;
    const N = T2_NT, r = G.r, l = G.l;
    const P = e.ports || {}, ex = P.ex || {}, tr = P.tr || {}, inn = P.in || {};
    this.Vt = new Float64Array(N + 1); this.dVt = new Float64Array(N + 1); this.accT = new Float64Array(N + 1); this.slapT = new Float64Array(N + 1);
    this.AexT = new Float64Array(N + 1); this.AtrT = new Float64Array(N + 1); this.AinT = new Float64Array(N + 1);
    this.yExT = new Float32Array(N + 1); this.yTrT = new Float32Array(N + 1); this.yInT = new Float32Array(N + 1);
    const xEO = t2x(G.exOpen, r, l), xTO = t2x(G.trOpen, r, l), exW = (ex.width || 24) / 1000, trW = (tr.width || 24) / 1000, inW = (inn.width || 26) / 1000;
    const exC = ex.corner || 0.95, trC = tr.corner || 0.95, inC = inn.corner || 0.95;
    // rotary disc: trapezoid between the cut-out angles (15° ramps; TWO-STROKE-DESIGN §5.3)
    const disc = G.inType === 'disc', dIO = inn.io != null ? inn.io : 225, dIC = inn.ic != null ? inn.ic : 65;
    for (let i = 0; i <= N; i++) {
      const thd = i / T2_RES, th = thd * T2_DEG, s = Math.sin(th), c = Math.cos(th);
      const root = Math.sqrt(l * l - r * r * s * s), x = r * (1 - c) + l - root;
      this.Vt[i] = this.Vc + this.Ap * x;
      this.dVt[i] = this.Ap * r * s * (1 + r * c / root);
      this.accT[i] = r * (c + this.lam * Math.cos(2 * th));
      this.slapT[i] = this.lam * s / Math.sqrt(1 - this.lam * this.lam * s * s);
      const yE = t2Clamp(x - xEO, 0, G.exWin), yT = t2Clamp(x - xTO, 0, G.trWin);
      this.yExT[i] = yE * 1000; this.yTrT[i] = yT * 1000;
      this.AexT[i] = exW * yE * exC; this.AtrT[i] = trW * yT * trC;
      let yI = 0;
      if (disc) {
        let a = thd - dIO; if (a < 0) a += 360; const span = (dIC + 360 - dIO) % 360;
        yI = a < span ? G.inWin * Math.min(1, a / 15, (span - a) / 15) : 0;
      } else yI = t2Clamp(G.hIn - x, 0, G.inWin);
      this.yInT[i] = yI * 1000; this.AinT[i] = inW * yI * inC;
    }
    this.cdEx = ex.cd || 0.72; this.cdTr = tr.cd || 0.68; this.cdIn = inn.cd || 0.7; this.cdTrK = this.cdTr;
    // A35 skirt windows (WM-A35 fig. 20 [F]: 2 slots 13 × 7 mm, R3.5): a path through the piston that keeps the reed connected
    const win = inn.window; this.Awin = win ? (win.n || 2) * (win.h || 13) * (win.w || 7) * 1e-6 * 0.9 : 0;
    this.inType = G.inType; this.reedOn = G.inType === 'reed' || G.inType === 'reed+piston';
    const rd = inn.reed || {};
    this.reedW = T2_TAU * (rd.fn || 600); this.reedZ = rd.zeta || 0.1; this.reedStop = (rd.stop || 7) / 1000;
    this.reedCmp = this.reedStop / (rd.dpFull || 28000);       // m per Pa (static lift at dpFull = stop) [EST]
    this.reedPre = rd.preload || 400;                         // Pa to unseat [EST]
    this.reedPer = (rd.petals || 2) * ((rd.w || 26) + (rd.l || 20)) / 1000; // effective free perimeter (tip + one side) [EST]
    this.reedAmax = rd.area || (rd.petals || 2) * (rd.w || 26) * (rd.l || 20) * 1e-6 * 0.6;
    // transfer duct (§3): lumped inertance is folded into a first-order flow lag τ = L_tr / (u + 0.1 c) [EST]
    this.trDuctL = tr.ductL || 0.06;
    // scavenging (§6)
    const sc = e.scav || {}; this.scN = sc.ns || 2.0; this.scS = sc.sc != null ? sc.sc : 0.15; this.scSk = this.scS; this.scNk = this.scN;
    this.c1On = e.cal && e.cal.c1 === 0 ? 0 : 1;
    // ignition (§7.2): magneto = fixed advance; CDI = rpm curve
    const ig = e.ign || {}; this.ignType = ig.type || 'magneto'; this.advFix = G.advDeg;
    // A1: rev limit by ignition system. 'none' (default for magneto contact-breaker and battery ignitions: they have no
    // limiter) → over-rev ends in contact-breaker float / coil-dwell misses (p_skip law above) on top of what already caps
    // the rpm (pipe off resonance → x_r → the §7.3 misfire rule, port time-area, friction); 'soft' (a CDI with a limiter):
    // random skips over the last 300 rpm + 5° retard; 'hard' (legacy default for a CDI without a declaration): ignition cut
    // with 250 rpm hysteresis. Onset: ign.floatRpm (a cylinder kit sets it from its limiter, kits-2t.js), else 11 500
    // (magneto) / 12 300 (battery coil dwell).
    const battery = ig.system === 'battery'; this.batteryIgn = battery;
    this.limType = ig.limiter === 'none' || ig.limiter === 'soft' || ig.limiter === 'hard' ? ig.limiter : (this.ignType === 'cdi' && !battery ? 'hard' : 'none');
    this.nFloat = ig.floatRpm > 0 ? ig.floatRpm : battery ? T2_NDWELL_BAT : T2_NFLOAT_MAG;
    this.dFloat = ig.floatSpan > 0 ? ig.floatSpan : T2_DFLOAT; this.pFloat = 0;
    this.advCurve = Array.isArray(ig.curve) ? ig.curve : null;
    this.adv = this.advCurve || [[0, G.advDeg], [30000, G.advDeg]];
    // misfire (§7.3)
    const mf = e.misfire || {};
    this.mfXr0 = mf.xr0 != null ? mf.xr0 : 0.55; this.mfKr = mf.kr != null ? mf.kr : 2.5; this.mfXr50 = mf.xr50 > 0 ? mf.xr50 : 0; this.mfW = mf.w > 0 ? mf.w : 0.11; this.mfLamR = mf.lamRich || 0.75; this.mfLamL = mf.lamLean || 1.35;
    this.mfKrich = mf.kRich != null ? mf.kRich : 3; this.mfKlean = mf.kLean != null ? mf.kLean : 2; this.mfMag = mf.magLowRpm || 600;
    // knock (§7.4): Livengood-Wu with the Douaud-Eyzat delay; (1,0) cavity mode f = 1.841·c_b/(π B), c_b ≈ 950 m/s
    const kn = e.knock || {}; this.knockON = kn.on || 95; this.knockOn = kn.enabled !== false;
    this.knockOnK = Math.pow(this.knockON / 100, 3.402) * 17.68e-3;
    const cb = kn.cb || 950, km = kn.modes || [1.841, 3.054];
    for (let i = 0; i < 2; i++) { const f = km[i] * cb / (Math.PI * this.B); this.knockB.set(i, fs, Math.min(f, fs * 0.45), 0.0007, f < fs * 0.45 ? 1 - 0.4 * i : 0); }
    // A8: knock drive = 0.1 ms raised cosine; normalised by its response at the (1,0) mode so the ping keeps the level the
    // delta drive was calibrated to (only the ring-up changes)
    { const n = Math.max(1, Math.round(T2_KNOCK_TAU * fs)), f = Math.min(km[0] * cb / (Math.PI * this.B), fs * 0.45), om = T2_TAU * f / fs;
      let re = 0, im = 0, S = 0; for (let k = 0; k < n; k++) { const wk = n === 1 ? 1 : 0.5 - 0.5 * Math.cos(T2_TAU * (k + 0.5) / n); S += wk; re += wk * Math.cos(om * k); im -= wk * Math.sin(om * k); }
      this.knockN = n; this.knockHm = Math.max(0.1, Math.hypot(re, im) / S); }
    this.J = e.J; this.mRec = e.mRec;
    this.Twall = e.cooling === 'liquid' ? 420 : 470;
    this.coolRing = e.cooling === 'liquid' ? 0.35 : 1.0;
    const ec = e.cal || {};
    this.eta = ec.eta || 0.86; this.burnRef = ec.burnDeg || 50; this.abyp0 = ec.abyp || 2e-6;
    // A5: the idle screw does not travel with the instance (a bike / kit switch used to inherit a wound-down trim)
    this.abyp = this.abyp0; this.closedT = 0;
    this.ccvCal = ec.ccv > 0 ? ec.ccv : 1; this.xrOff = ec.xrOff != null ? ec.xrOff : 0.2;
    this.fmep0 = ec.fmep0 != null ? ec.fmep0 : 0.5; this.fmepA = ec.fmepA != null ? ec.fmepA : 0.03; this.fmepB = ec.fmepB != null ? ec.fmepB : 0.0016;
    this.scHC = ec.scHC != null ? ec.scHC : 0.5;        // fraction of the short-circuited fresh charge that pockets as ignitable HC [EST]
    // …after a cycle that FIRED the short-circuit mixes into ≈ 1300 K blow-down gas: diluted far below the flammability limit
    // (it oxidises slowly, no pocket), so only a small part stays ignitable. Without this a stock engine popped all through a
    // hot full-throttle sweep (≈ 4 pops/s above 7000 rpm, Tport > 940 K), which no stock Tomos does. CAL (sweep: 0 pops at
    // WOT on the stock can; overrun pops after misfires unchanged in kind) [EST 0.05–0.15]
    this.scHCf = ec.scHCfired != null ? ec.scHCfired : 0.08;
    this.tPortK = ec.tPortK || 1;
    this.mechK = (ec.noiseBoreRef > 0 ? Math.pow(e.bore / ec.noiseBoreRef, 2.5) : 1) * (ec.mechGain > 0 ? ec.mechGain : 1);
    this.whineK = ec.whineGain != null ? ec.whineGain : 0.3;
    this.portTick = ec.portTick != null ? ec.portTick : 0.02;
    this.kPJ = ec.kPJ != null ? ec.kPJ : T2_K_PJ; this.kSH = ec.kSH != null ? ec.kSH : T2_K_SH; this.kPD = ec.kPD != null ? ec.kPD : T2_K_PD; this.kOJ = ec.kOJ != null ? ec.kOJ : T2_K_OJ;
    this.teA = 1 - Math.exp(-T2_TAU * 5 / fs); this.brgK = ec.brgGain != null ? ec.brgGain : 1;
    this.exPortW = (ex.width || 24) / 1000;
    this.slapTau0 = ec.slapTauMs > 0 ? ec.slapTauMs * 1e-3 : T2_SLAP_TAU0; this.tickTau = ec.tickTauMs > 0 ? ec.tickTauMs * 1e-3 : T2_TICK_TAU;
    this.kickTq = ec.kickTorque || 22;
    this.fanBlades = (e.fan && e.fan.blades) || 0; this.fanK = (e.fan && e.fan.gain) || 0.02;
    this.burnLamK = ec.burnLam != null ? ec.burnLam : 2.5;
    this.tAcc = (e.fan && e.fan.drag6k > 0 ? e.fan.drag6k : 0) + (ec.accDrag6k > 0 ? ec.accDrag6k : 0);
    this.afr0 = ec.afr || 12.8;                          // premix slide carb, WOT [EST]
    this.maRef = 0.6 * T2_PATM / (T2_RG * T2_TAMB) * this.Vd * 5000 / 60; this.filmX = ec.filmX != null ? ec.filmX : T2_FILM_X; this.filmTau = ec.filmTau > 0 ? ec.filmTau : T2_FILM_TAU; this.pilotDp = ec.pilotDp > 0 ? ec.pilotDp : T2_PILOT_DP;
    this.idleRpm = e.idle; this.limiterRpm = e.limiter;
    this.carbType = e.carb.type === 'cv' ? 'cv' : 'slide'; this.carbA = Math.PI / 4 * (e.carb.boreMm / 1000) ** 2; this.pump = false;
    this.primaryTeeth = (e.primaryTeeth && e.primaryTeeth[0]) || 20; this.primaryRatio = e.primaryRatio || 3; this.gm = e.gearMesh || null; if (!(this.whO1 > 0)) this.whO1 = this.primaryTeeth;
    this.lashIn = 0; this.lashEx = 0;
    this.starterKind = e.starter === 'electric' ? 'electric' : 'kick';
    this.torquePeak = e.torquePeak || 4;
    this.autoDrive = !!(e.drive && e.drive.type === 'auto2');
    this._configureAuto(e);
    this.mdRef = 0.01 * this.Vd / 6.44e-4;
    this.ivcDeg = G.inClose; this.evoDeg = G.exOpen;
    // event angles for the visualiser (4T field names, port angles)
    this.exEv = { open0: G.exOpen, close0: G.exClose, slope: 0 }; this.inEv = { open0: G.inOpen, close0: G.inClose, slope: 0 };
    const Pp = e.pos;
    this.srcPos[0] = Pp.outlet.slice(); this.srcPos[1] = (Pp.outletB || Pp.outlet).slice(); this.srcPos[2] = Pp.intake.slice(); this.srcPos[3] = Pp.engine.slice();
    // crankcase modes of a moped [CAL, two-stroke-fixes 2026-12]: model.js scales the block bank (430–4900 Hz) by 100 mm /
    // bore, as a 4T single's case grows with its bore. A moped case carries the clutch(es), gearbox and magneto and is not
    // 2.6× smaller than a 100 mm single's: at 38 mm the bank sat at 1.1–12.9 kHz, 0.2–1 kHz came from the (low-passed)
    // stock exhaust alone and the stock models were 6–13 dB short at 0.5–1 kHz against both moped recordings (fs-699628
    // old Tomos 5310 rpm, fs-488695 Simson 3660). 2T engines scale by √(100 / bore) (38 mm: ×1.62 → 0.7–7.9 kHz): the
    // bank is configured for a case bore of √(100 mm · bore) (as multicyl.js cal.mech.caseBore). Result (side listener,
    // tilt re 60–200 Hz, 0.2–0.5 / 0.5–1 / 1–2 / 2–4 / 4–8 kHz): A35 5300 WOT [−2.3, +2.7, +1.4, −5.7, −9.7] vs fs-699628
    // [+0.3, +5.5, +3.1, −3.7, −6.0] (was 0.5–1 kHz −6.4 rear −7.3); centroid 964 vs 1045 Hz.
    { const E0 = this.E; if (E0.bore < 100) this.E = { ...E0, bore: Math.sqrt(100 * E0.bore) }; this._configureMech(); this.E = E0; }
    this._configureDiffuse();
    this.fanBP.bp(fs, 1200, 0.8); this.ringHP.hp(fs, 2500, 0.7);
    this.setExhaust(cfg.exhaust, true);
    this.setIntake(cfg.intake);
    this.setListener(cfg.listener || this.listener);
    const run = this.nExOldG > 0;
    this._reset2(run);
    if (run) { this.mdOld = mdOld; this.inTail = inLast; this.engTail = engLast; this.tailOn = 2; }
    this.ready = true;
  }
  /**
   * realism-fix-1: the bearing train's structure path. A crankcase with covers has ≈ 0.02 modes/Hz above 1 kHz (SEA, the
   * comment of model.js _configureMech): a DENSE impact train (2000/s) into the 32-mode block bank rang its modes as a fixed
   * chord (1–8 kHz ripple about the ⅓-octave trend 3.5–4.9 dB against 1.1–1.4 dB in all three recordings; peaks at
   * 1523 / 1711 / 1945 / 2203 / 2484 Hz on both bikes and at every rpm, evaluate-1). At that modal density the response to
   * a spatially distributed, dense excitation is the bank's ENERGY ENVELOPE, not its individual modes (modal overlap). The
   * train therefore drives 8 overlapping resonators (η 0.35, Q ≈ 3) that carry the block bank's energy per log band
   * (Σ gain²·τ kept, so the band levels stay where they were calibrated); the sparse slap impacts keep the modal bank.
   */
  _configureDiffuse() {
    const B = this.block, fs = this.fs, n = B.n, NB = 8, fE = new Float64Array(n), eE = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(Math.max(1e-12, -B.c2[i])), w = Math.acos(t2Clamp(B.c1[i] / (2 * r), -1, 1));
      const tau = -1 / (fs * Math.log(Math.min(r, 0.9999999))), g = B.g[i] / Math.max(1e-9, Math.sin(w));
      fE[i] = w * fs / T2_TAU; eE[i] = g * g * tau;
    }
    let lo = 1e9, hi = 0; for (let i = 0; i < n; i++) { if (eE[i] > 0) { lo = Math.min(lo, fE[i]); hi = Math.max(hi, fE[i]); } }
    if (!(hi > lo)) { for (let j = 0; j < NB; j++) this.brgB.set(j, fs, 1000, 0.001, 0); return; }
    const l0 = Math.log(lo * 0.97), l1 = Math.log(hi * 1.03), eta = 0.35;
    for (let j = 0; j < NB; j++) {
      const a = l0 + (l1 - l0) * j / NB, b = l0 + (l1 - l0) * (j + 1) / NB, fc = Math.exp(0.5 * (a + b)), rf = (fc / T2_BRG_FR) ** 4;
      let E = 0; for (let i = 0; i < n; i++) { const lf = Math.log(fE[i]); if (lf >= a && lf < b) E += eE[i]; }
      E *= (T2_BRG_LO + rf) / (1 + rf);
      // the input is differenced (x[n] − x[n−2]: zeros at DC and Nyquist, a band-pass per mode; a low-Q 2-pole resonator
      // alone passes its input below resonance at only −15 dB and leaked the rattle into 60–300 Hz), so each gain is
      // divided by |1 − e^{−2jω}| = 2 sin ω to keep the energy at the mode
      const tau = 1 / (Math.PI * fc * eta), wc = T2_TAU * fc / fs;
      this.brgB.set(j, fs, fc, tau, Math.sqrt(E / tau) / (2 * Math.sin(wc)));
    }
    this.brgB.reset();
  }
  /** realism-fix-2: advance the facade setback / strength processes by ds metres and set the per-sample delay / gain ramps
   *  of the 4 facade image paths over the next n samples (snap: set at once) */
  _facUpdate(ds, snap, n = T2_CTRL) {
    const N = this.facN, fs = this.fs;
    if (ds > 0) for (let j = 0; j < 2; j++) {
      const rz = Math.exp(-ds / T2_FAC_LZ), rr = Math.exp(-ds / T2_FAC_LR);
      N[j * 4] = rz * N[j * 4] + Math.sqrt(1 - rz * rz) * this._t2gs(T2_S_FAC); N[j * 4 + 1] += (1 - rz) * (N[j * 4] - N[j * 4 + 1]);
      N[j * 4 + 2] = rr * N[j * 4 + 2] + Math.sqrt(1 - rr * rr) * this._t2gs(T2_S_FAC); N[j * 4 + 3] += (1 - rr) * (N[j * 4 + 2] - N[j * 4 + 3]);
    }
    const S = this.facSrc, E = this.facEar;
    for (let j = 0; j < 2; j++) {
      const zf = this.facZ[j] + (this.facZ[j] > 0 ? 1 : -1) * T2_FAC_SZ * 1.4 * N[j * 4 + 1];
      const R = this.facR * t2Clamp(0.6 + 0.5 * 1.4 * N[j * 4 + 3], 0, 1), zi = 2 * zf - S[2];
      for (let e = 0; e < 2; e++) {
        const k = j * 2 + e, r = Math.max(0.5, Math.hypot(E[e * 3] - S[0], E[e * 3 + 1] - S[1], E[e * 3 + 2] - zi));
        const d = t2Clamp(r / 343 * fs, 1, T2_DLEN - 4), g = R * this.facGref[e] / r;
        if (snap) { this.facD[k] = d; this.facDd[k] = 0; this.facG[k] = g; this.facGd[k] = 0; }
        else { this.facDd[k] = (d - this.facD[k]) / n; this.facGd[k] = (g - this.facG[k]) / n; }
      }
    }
  }
  /** realism-fix-2: FIR of the finite-impedance ground image for path idx (Q(f)·e^{−iω(D0 + frac)/fs}, half-Hann tail) */
  _groundFir(idx, dI, r2, cth, sigma) {
    const fs = this.fs, N = T2_GF_NFFT, H = N >> 1, h = this.gFir, o = idx * T2_GF_N;
    const base = Math.floor(dI) - T2_GF_D0; this.gFirB[idx] = base;
    const dly = dI - base;
    const re = this._gfRe || (this._gfRe = new Float64Array(H + 1)), im = this._gfIm || (this._gfIm = new Float64Array(H + 1));
    for (let k = 0; k <= H; k++) {
      const f = k * fs / N;
      if (k === 0) { re[k] = 1; im[k] = 0; continue; }
      t2GroundQ(f, sigma, r2, cth);
      // e^{−iωt} → engineering convention: conj(Q); times the delay e^{−iω·dly/fs}
      const qr = T2_FW[0], qi = -T2_FW[1], ph = -T2_TAU * f * dly / fs, c = Math.cos(ph), sn = Math.sin(ph);
      re[k] = qr * c - qi * sn; im[k] = qr * sn + qi * c;
    }
    im[H] = 0;
    const T = T2_GF_N, tap = 32;
    for (let n = 0; n < T; n++) {
      let acc = re[0] + (H % 2 === 0 ? re[H] * (n % 2 ? -1 : 1) : 0);
      for (let k = 1, m = n; k < H; k++, m += n) { const j = m & (N - 1); acc += 2 * (re[k] * T2_GF_COS[j] - im[k] * T2_GF_SIN[j]); }
      const wgt = n >= T - tap ? 0.5 + 0.5 * Math.cos(Math.PI * (n - (T - tap)) / tap) : 1;
      h[o + n] = acc / N * wgt;
    }
  }
  setQuality(q) { this.quality = q === 'low' || q === 'verylow' ? q : 'high'; }
  /** model.js listener geometry + the C7 ground image, air absorption and early-reflection network of the environment */
  _applyListener(name) {
    super._applyListener(name);
    if (!this.lDelG) return;
    // realism-fix-2: the crankcase seen from BEHIND (listener > 1 m behind the engine, below the seat line). The sight line
    // from the case (0.3 m up) to an ear 1.2 m up 3 m back grazes the top of the 17" rear wheel and passes the mudguard,
    // side covers and the rider's legs: a thin-screen diffraction with Fresnel number N ≈ 1 at 1 kHz takes ≈ 8–10 dB off
    // above 1–2 kHz [Maekawa]. model.js shades it by 0.25 of its 1.4 kHz low-pass mix (−2.5 dB at HF); the 2T uses 0.65
    // (−9 dB). Evaluate-2: the rear T1 / T11 listener heard the bearing rattle and case through the wheel (T1 rear 2–4 kHz
    // +2.2 dB vs ≤ +0.8, 4–8 kHz −0.1 vs ≤ −1.5; with the stock can's orifice hiss it held the exhaust-swap steps down).
    { const Lp = LISTENER_PRESETS[this.listener]; let ps = Lp && Lp.pos; if (!ps) { const o = this.srcPos[0]; ps = [o[0] - 0.354, o[1], o[2] + 0.354]; }
      const sp3 = this.srcPos[3];
      if (T2_REAR_SHADE > 0 && ps[0] - sp3[0] < -1 && ps[1] < 1.6 && !(Lp && (Lp.helmet || Lp.onboard))) { this.lShade[6] = Math.max(this.lShade[6], T2_REAR_SHADE); this.lShade[7] = Math.max(this.lShade[7], T2_REAR_SHADE); }
      // tomos-round2: the rider's body between the case and an ear above the seat (T2_RZ_SHADE)
      this.rzOn = Math.abs(ps[0] - sp3[0]) < 0.7 && Math.abs(ps[2] - sp3[2]) < 0.45 && ps[1] - sp3[1] > 0.6;
      if (this.rzOn) { this.lShade[6] = Math.max(this.lShade[6], T2_RZ_SHADE); this.lShade[7] = Math.max(this.lShade[7], T2_RZ_SHADE); } }
    const L = LISTENER_PRESETS[this.listener] || LISTENER_PRESETS.rear, fs = this.fs, inside = !!(L.helmet || L.onboard);
    const envKey = T2_ENV[this.envName] ? this.envName : 'street', env = T2_ENV[envKey], Rg = env.R, sigG = T2_GND_SIGMA[envKey] || 0;
    this.gFirOn = sigG > 0 && Rg > 0;
    this.gA = 1 - Math.exp(-T2_TAU * env.fR / fs);
    let pos = L.pos; if (!pos) { const o = this.srcPos[0]; pos = [o[0] - 0.354, o[1], o[2] + 0.354]; }
    const right = L.right; let dSum = 0;
    for (let sI = 0; sI < 4; sI++) for (let e = 0; e < 2; e++) {
      const side = e === 0 ? -1 : 1, eh = this.earHalf, ear = [pos[0] + right[0] * eh * side, pos[1], pos[2] + right[2] * eh * side];
      const sp = this.srcPos[sI], dx = ear[0] - sp[0], dz = ear[2] - sp[2], dyI = ear[1] + Math.max(0.05, sp[1]);
      const rD = Math.max(0.25, Math.hypot(dx, ear[1] - sp[1], dz)), rI = Math.max(0.3, Math.hypot(dx, dyI, dz));
      const idx = sI * 2 + e;
      // coherent band of the image (partially coherent reflection, see T2_GND_SIGH): ∂(r_I − r_D)/∂h_s
      const hs = Math.max(0.05, sp[1]), dDh = (ear[1] + hs) / rI + (ear[1] - hs) / rD;
      const fC = 343 / (T2_TAU * T2_GND_SIGH * Math.max(0.05, dDh)), fC2 = 1.554 * fC;
      this.lCA[idx] = fC2 > 0.4 * fs ? 1 : 1 - Math.exp(-T2_TAU * fC2 / fs);
      // read-ahead = the low-frequency group delay of the two coherence one-poles (+ the hard ground's loss one-pole)
      const gd = (this.lCA[idx] < 1 ? 2 / (T2_TAU * fC2) : 0) + (this.gFirOn ? 0 : 1 / (T2_TAU * env.fR));
      const dI = t2Clamp(rI / 343 * fs - gd * fs, 1, T2_DLEN - 4 - T2_GF_N);
      this.lDelG[idx] = dI;
      // image strength re the direct path's gain (keeps model.js's shading / side gains), rider / onboard: the bike body
      // stands between most of the ground and the ears (× 0.5); a finite-impedance ground carries its loss in Q(f)
      this.lGainG[idx] = (inside ? 0.5 : 1) * (this.gFirOn ? 1 : Rg) * this.lGain[idx] * rD / rI;
      if (this.gFirOn) this._groundFir(idx, dI, rI, (ear[1] + hs) / rI, sigG);
      if (sI === 0) dSum += rD;
    }
    // facade images (T2_FAC): ears, the exhaust source and the per-metre gain of the direct path of source 0
    { const F = T2_FAC[envKey]; this.facOn = !!F && !inside;
      if (F) { this.facZ[0] = F.z[0]; this.facZ[1] = F.z[1]; this.facR = F.R; }
      const sp = this.srcPos[0]; this.facSrc[0] = sp[0]; this.facSrc[1] = sp[1]; this.facSrc[2] = sp[2];
      for (let e = 0; e < 2; e++) {
        const side = e === 0 ? -1 : 1, eh = this.earHalf;
        this.facEar[e * 3] = pos[0] + right[0] * eh * side; this.facEar[e * 3 + 1] = pos[1]; this.facEar[e * 3 + 2] = pos[2] + right[2] * eh * side;
        const rD = Math.max(0.25, Math.hypot(this.facEar[e * 3] - sp[0], this.facEar[e * 3 + 1] - sp[1], this.facEar[e * 3 + 2] - sp[2]));
        this.facGref[e] = this.lGain[e] * rD;
      }
      if (this.facOn) { this._facUpdate(0, !this.facInit, 16); this.facInit = true; } }
    for (let e = 0; e < 2; e++) for (let k = 0; k < T2_GND_APN; k++) this.gApD[e * T2_GND_APN + k] = Math.min(T2_GND_APLEN - 1, Math.max(1, Math.round(T2_GND_APMS[e][k] * 1e-3 * fs)));
    // air absorption at the exhaust distance (ISO 9613-1, 8 kHz 0.0757 dB/m) as TWO one-poles per ear (realism-fix-2: one
    // pole fitted at 8 kHz gave 8 dB at 16 kHz over 50 m against ISO's ≈ 12; two poles at f₂ = 8k/√(10^{A₈/20} − 1) give 10)
    const A8 = 0.0757 * dSum / 2, q = Math.pow(10, A8 / 20) - 1;
    const fA = q > 1e-6 ? 8000 / Math.sqrt(q) : 1e9;
    this.airA = fA > 0.4 * fs ? 1 : 1 - Math.exp(-T2_TAU * fA / fs);
    // early reflections
    const wetDb = env.wet + (inside ? -6 : 0);
    this.fdnWet = wetDb < -90 ? 0 : Math.pow(10, wetDb / 20);
    for (let i = 0; i < 4; i++) { const d = Math.min(T2_FDN_LEN - 2, Math.round(T2_FDN_MS[i] * 1e-3 * fs)); this.fdnD[i] = d; this.fdnG[i] = Math.pow(10, -3 * d / (env.rt * fs)); }
    this.fdnA = 1 - Math.exp(-T2_TAU * 5000 / fs);
  }
  /** C7 environment: {type:'env', name:'street'|'garage'|'field'|'anechoic'} (applies at once) */
  _setEnv(name) { if (!T2_ENV[name]) return; this.envName = name; this._applyListener(this.listener); }

  // ── two-speed centrifugal automatic (A3 / A35 / A55; TWO-STROKE-DESIGN §11.2) on a rolling road ─────────────────
  // Active in 'free' mode with gear ≥ 1 ("D"): the engine then drives its own vehicle (bike + rider on the rollers) through
  // two centrifugal shoe clutches instead of the host's loadTorque / extraInertia (Engine Lab, offline 'roll' scenario).
  //   clutch 1: shoes on the crank, capacity T₁ = k₁·max(0, ω² − ω₁²) (shoe centrifugal force minus spring preload) →
  //             1st gear through a self-locking roller (freewheel: drive only; WM-A35 p.25 [F])
  //   clutch 2: shoes on the countershaft (speed ∝ road speed), capacity T₂ = k₂·max(0, v² − v₂²) → 2nd gear, both ways
  //   torque through a slipping clutch = capacity·tanh(slip/ε) (regularised Coulomb friction; locks when the capacity
  //   exceeds what the vehicle needs, slips at the "stall speed" otherwise). Shoe judder near the engagement point: the
  //   friction coefficient dithers with low-passed noise while the shoes slip lightly loaded [EST]; slip power rubs the
  //   clutch drum (modal bank) [EST].
  // Ratios [F] WM-A35 p.5 (21.502 / 13.631 overall incl. chain); every clutch / vehicle number is EST (drive block in bikes.js).
  _configureAuto(e) {
    const dr = e.drive || {}, fd = e.finalDrive, chain = fd && fd.front ? fd.rear / fd.front : (typeof fd === 'number' ? fd : 1);
    const rat = e.ratios && e.ratios.length >= 2 ? e.ratios : [25.4117, 16.1189], prim = e.primaryRatio || 1;
    this.adR1 = rat[0] * chain * prim; this.adR2 = rat[1] * chain * prim;
    this.adRw = (dr.rollout || 1.62) / T2_TAU;
    this.adM = dr.mass || 125; this.adCdA = dr.cdA || 0.45; this.adCrr = dr.crr || 0.018; this.adEta = dr.eta || 0.88;
    const c1 = dr.c1 || {}, c2 = dr.c2 || {};
    const w1on = (c1.on || 1900) * T2_TAU / 60, w1full = (c1.full || 4300) * T2_TAU / 60;
    this.adW1on2 = w1on * w1on; this.adK1 = (c1.T || 3.4) / Math.max(1, w1full * w1full - w1on * w1on);
    const v2on = (c2.onKmh || 16) / 3.6, v2full = (c2.fullKmh || 20) / 3.6;
    this.adV2on2 = v2on * v2on; this.adK2 = (c2.T || 4.0) / Math.max(0.1, v2full * v2full - v2on * v2on);
    // clutch 2 sits on the countershaft: its speed per road speed scales with the chain ratio (the c2 numbers are for the
    // factory sprockets e.specs.finalDrive; a 26/33 snor set spins it 1.5× faster → 2nd bites at a lower road speed)
    const fs0 = e.specs && e.specs.finalDrive, chain0 = fs0 && fs0.front ? fs0.rear / fs0.front : chain;
    this.adCs = chain / chain0;
    this.adCap = 30; this.adEps = 3; this.adJud = dr.judder != null ? dr.judder : 0.3; this.adRub = dr.rub != null ? dr.rub : 1;
    this.adGrade = 0; this.adBrake = 0;
  }
  /** case response to a mesh force at f (Hz): 2nd-order resonance magnitude re 1 at the peak */
  _gmH(f) { const x = f / T2_GM_FC; return x / (T2_GM_Q * Math.sqrt((1 - x * x) ** 2 + (x / T2_GM_Q) ** 2)); }
  /** gear train orders and mesh levels at control rate (T2_GM_*) */
  _gearMesh(rpm, dt) {
    const c = this.c, M = this.gm, fr = Math.abs(rpm) / 60, slow = Math.min(1, Math.abs(rpm) / 1500), Tl = Math.min(1.5, Math.abs(this.TnetMean) / this.torquePeak);
    let o1 = this.primaryTeeth, o2 = 0, l1 = T2_GM_FLOOR, l2 = 0;
    if (M && M.in === 'crank') {
      // two-speed automatic: each crank pinion turns its driven gear only through its centrifugal clutch
      const auto = this.autoDrive && this.mode === 'free', g2 = (auto ? this.adC2 > 0.5 : c.gear > 1) ? 1 : 0, z = M.z[g2], zd = M.zd[g2];
      const T = c.gear > 0 ? auto ? (Math.abs(this.adT1) + Math.abs(this.adT2)) / this.torquePeak : Tl * t2Clamp(c.clutch, 0, 1) : 0;
      o1 = z; o2 = M.out * z / zd; l1 = T > 0 ? T2_GM_FLOOR + Math.min(1.5, T) : 0; l2 = l1;
    } else if (M) {
      const g = c.gear | 0, z = g > 0 ? M.z[Math.min(g, M.z.length) - 1] : 0, on = g > 0 ? t2Clamp(c.clutch, 0, 1) : 0;
      l1 += on * Tl; if (z > 0) { o2 = z * M.crank / M.clutch; l2 = T2_GM_FLOOR + on * Tl; }
    } else l1 += c.gear > 0 ? Tl : 0;
    const a = 1 - Math.exp(-dt / 0.02);
    // a new gear is a new pair of wheels: its tooth order comes in from silence, the old one stops
    if (o2 !== this.whO2) { this.whA2 *= Math.exp(-dt / 0.004); if (this.whA2 < 1e-5) this.whO2 = o2; l2 = 0; }
    if (o1 !== this.whO1) { this.whA1 *= Math.exp(-dt / 0.004); if (this.whA1 < 1e-5) this.whO1 = o1; l1 = 0; }
    const k = T2I.MECH.whine * this.whineK * slow;
    this.whA1 += a * (k * l1 * this._gmH(fr * this.whO1) - this.whA1); this.whA2 += a * (k * T2_GM_BOX * l2 * this._gmH(fr * this.whO2) - this.whA2);
    this.whH1 = T2_GM_H2 * this._gmH(2 * fr * this.whO1) / Math.max(0.05, this._gmH(fr * this.whO1)); this.whH2 = T2_GM_H2 * this._gmH(2 * fr * this.whO2) / Math.max(0.05, this._gmH(fr * this.whO2));
    if (this.whH1 > 2) this.whH1 = 2; if (this.whH2 > 2) this.whH2 = 2;
  }
  /** one sample of the automatic driveline: returns the load torque on the crank; integrates the road speed */
  _autoStep(w, dt, nz) {
    const v = this.adV, rw = this.adRw;
    const w1 = v * this.adR1 / rw, w2 = v * this.adR2 / rw;
    let cap1 = this.adK1 * (w * w - this.adW1on2); cap1 = cap1 > 0 ? (cap1 < this.adCap ? cap1 : this.adCap) : 0;
    const vc = v * this.adCs;
    let cap2 = this.adK2 * (vc * vc - this.adV2on2); cap2 = cap2 > 0 ? (cap2 < this.adCap ? cap2 : this.adCap) : 0;
    const s1 = w - w1, s2 = w - w2, eps = this.adEps;
    // judder: strongest while a clutch slips with little capacity (shoes just touching), fades once it bites hard
    this.adJn += (nz - this.adJn) * 0.0035;                     // ≈ 27 Hz low-passed noise at 48 kHz
    const j1 = cap1 > 0 && s1 > eps ? 1 + this.adJud * 6 * this.adJn * Math.exp(-cap1 / 2.5) : 1;
    const j2 = cap2 > 0 && Math.abs(s2) > eps ? 1 + this.adJud * 6 * this.adJn * Math.exp(-cap2 / 3) : 1;
    const T1 = s1 > 0 ? cap1 * j1 * Math.tanh(s1 / eps) : 0;      // freewheel: 1st only drives
    const T2 = cap2 * j2 * Math.tanh(s2 / eps);
    const Fw = (T1 * this.adR1 + T2 * this.adR2) * (T1 * this.adR1 + T2 * this.adR2 > 0 ? this.adEta : 1) / rw;
    const m = this.adM, g = 9.81;
    const Fr0 = this.adCrr * m * g + this.adBrake;
    const Fr = (v > 0.02 ? Fr0 : Math.min(Fr0, Math.max(0, Fw))) + 0.6 * this.adCdA * v * v + m * g * this.adGrade;
    let vN = v + (Fw - Fr) / (m + 0.2 / (rw * rw)) * dt;        // + both wheels' rotation, ≈ 0.2 kg·m² [EST]
    if (vN < 0) vN = 0;
    this.adV = vN; this.adT1 = T1; this.adT2 = T2; this.adS1 = s1; this.adS2 = s2; this.adC1 = cap1; this.adC2 = cap2;
    // drum rub: slip power (W) → clutch drum modes
    const P = (T1 > 0 ? T1 * s1 : 0) + Math.abs(T2 * s2);
    if (P > 0.5) this.excClutch += this.adRub * 2.2e-4 * Math.sqrt(P) * nz;
    return T1 + T2;
  }

  setExhaust(exCfg, instant) {
    const fs = this.fs, net = pathsToNet(exCfg);
    // a running engine always gets the pre-filled crossfade: a hard cut to an empty pipe is a click of up to ±10 Pa at 1 m.
    // `instant` (the A/B toggle) only halves the pre-fill; a standing engine changes at once
    if (this.ready && this.exG.ready && (!instant || Math.abs(this.w) > 20)) {
      if (this.nExOldG > 0) { this.nExOldG = 0; this.fadeOld = 0; this.fadeNew = 1; }
      this.exGNext.configure(net, fs, T2_NPTS, true); this.exGNext.nl = this._nlFor(net); this.exGNext.kShock = t2Clamp(+net.shockLoss || 0, 0, 10); this.exGNext.linSeg = t2LinSeg(net);
      this.exGNext.temps(this.cT1, this.cMd1); this.exGNext.updateGas(true);
      this.nExNextG = 1; this.nextNet = net; this.nextMeta = net.meta || {}; this.nextT = instant ? 0.1 : 0.2; this.mdNext = this.mdExP;
      return;
    }
    const run = this.dcOn; this.dcOn = false; // configure() on a running engine has parked the old pipe in exGOld
    this.nExOldG = run ? 1 : 0; this.fadeOld = run ? 1 : 0; this.fadeNew = run ? 0 : 1; this.nExNextG = 0; this.oldHold = run;
    this.exG.configure(net, fs, T2_NPTS, true); this.exG.nl = this._nlFor(net); this.exG.kShock = t2Clamp(+net.shockLoss || 0, 0, 10); this.exG.linSeg = t2LinSeg(net);
    this.exNet = net; this.exMeta = net.meta || {}; this.slotDiscs = 0;
    this.exG.temps(this.cT1, this.cMd1); this.exG.updateGas(true);
    this._afterNet();
    this.mdExP = 0;
  }
  _nlFor(net) { return t2Clamp(Math.max(this.phys.shock || 0, net.shock || 0), 0, 1); }
  _afterNet(keep = false) {
    const X = this.exG, spec = this.exNet || {};
    let two = false; for (let o = 0; o < X.nO; o++) if (X.oSrc[o] === 1) two = true;
    this.nEx = two ? 2 : 1;
    this.exS0 = X.b0[X.pBr[0]];
    // header purity store: gas mass of the first ~0.12 m of the port branch
    // shell ring modes (§8.5): excited by dp/dt in the belly (chamber) or the can; spec.shell.modes = [[f, Q, level?], …]
    const sh = spec.shell || {}, modes = sh.modes || [];
    this.nShell = Math.min(6, modes.length);
    for (let i = 0; i < 6; i++) { if (i < this.nShell) { const f = modes[i][0], Q = modes[i][1] || 30; this.shellB.set(i, this.fs, f, Q / (Math.PI * f), (modes[i][2] != null ? modes[i][2] : 1 - 0.1 * i) / (2 * Math.sin(Math.PI * f / this.fs))); } else this.shellB.set(i, this.fs, 1000, 0.001, 0); }
    // a live swap keeps the ringing state (new coefficients, no reset: zeroing a ringing resonator is a click)
    if (!keep) this.shellB.reset();
    this.shellGainT = sh.gain != null ? sh.gain : 1; if (!keep) this.shellGain = this.shellGainT;
    this.shellSeg = -1;
    for (let b = 0; b < X.nB && this.shellSeg < 0; b++) { const segs = spec.branches && spec.branches[b] ? spec.branches[b].segs : []; for (let k = 0; k < segs.length; k++) if (/belly|chamber|can/.test(segs[k].role || '')) { this.shellSeg = X.b0[b] + k; break; } }
    if (this.shellSeg < 0) this.shellSeg = Math.max(0, X.b1[X.oBr[0]] - 2);
    this.shellPrev = X.fo[this.shellSeg] || 0; this.shellDP = 0; // no dp/dt step when the excitation segment changes (and the drive fades in with the pipe)
    // C3: the screens and orifices of the fitted pipe (baffle perforation, tail / stinger orifice, restrictor), ≤ T2_NJN
    this.nJn = 0;
    for (let b = 0; b < X.nB; b++) {
      const jc = spec.branches && spec.branches[b] ? spec.branches[b].junc || [] : [];
      for (let j = 0; j < jc.length && this.nJn < T2_NJN; j++) {
        const jn = jc[j]; if (!jn || (jn.type !== 'orifice' && jn.type !== 'screen' && !jn.jet)) continue;
        const k = X.b0[b] + j; if (k + 1 >= X.b1[b]) continue;
        const ori = jn.type === 'orifice', jet = jn.jet > 0; // jet: Ø of a free jet that mixes out at this (plain) junction
        this.jnJ[this.nJn] = k;
        this.jnA[this.nJn] = jet ? Math.PI / 4 * (jn.jet * 1e-3) ** 2 : ori ? Math.PI / 4 * (jn.d * 1e-3) ** 2 * (jn.cd || 0.8) : Math.max(1e-6, 0.75 * (jn.open || 0.5) * (jn.area || 1) * X.A[k + 1]);
        this.jnD[this.nJn] = jet ? (jn.dh || jn.jet) * 1e-3 : ori ? (jn.dh || jn.d) * 1e-3 : T2_DHOLE; // dh: Ø of ONE hole when the orifice is several in parallel
        this.jnL[this.nJn] = jet ? (jn.mix || 5) * jn.jet * 1e-3 : Math.max(T2_KLMIN, 2 * this.jnD[this.nJn]); // a free jet's turbulence lives on its mixing length (≈ 5 Ø), an orifice's on the hole
        this.jnS[this.nJn] = jet && b > 0 ? X.b1[0] - 1 : -1; this.jnG[this.nJn] = jet && jn.gain != null ? jn.gain : 1; // jet flow: at the end of the inner tube (branch 0)
        this.nJn++;
      }
    }
  }
  _promoteNext() {
    this.mdOld = this.mdExP; this.mdExP = this.mdNext;
    const t = this.exGOld; this.exGOld = this.exG; this.nExOldG = 1;
    this.exG = this.exGNext; this.exGNext = t; this.nExNextG = 0;
    this.fadeOld = 1; this.fadeNew = 0; this.oldHold = false;
    this.exMeta = this.nextMeta; this.exNet = this.nextNet;
    this._afterNet(true);
  }
  setIntake(inCfg) {
    const net = intakeToNet(inCfg);
    this.inG.configure(net, this.fs, T2_NIPTS, false); this.inG.updateGas(true);
    this.mouthGain = net.mouthGain || 1; this.hissGain = net.hissGain || 1;
    this.inMeta = net.meta || inCfg.meta || {}; this.inNet = net;
    const thr = []; for (let s = 0; s < this.inG.nS; s++) if (this.inG.jThr[s]) thr.push(s);
    this.thrJ = thr.length ? thr[0] : 0;
    this.inS0 = this.inG.b0[this.inG.pBr[0]];
    this.mdIn = 0;
  }
  setPhysics(p) {
    super.setPhysics(p);
    if (this.exG) { this.exG.nl = this._nlFor(this.exNet || {}); this.exGOld.nl = this.exG.nl; this.exGNext.nl = this.exG.nl; this.inG.nl = t2Clamp(this.phys.shock, 0, 1); }
  }

  // ── state ──────────────────────────────────────────────────────────────────
  _resetState() {
    super._resetState();
    if (!this.cT1) return; // PhysicalEngine's constructor
    this._reset2();
  }
  /** keepRoom: the ground, early-reflection and air states belong to the listener, not to the engine */
  _reset2(keepRoom = false) {
    this.pc = T2_PATM; this.Tc = 310; this.mc = 0; this.mbc = 0; this.Vcc = this.Vcc0 || 2e-4;
    this.mdTr = 0; this.mdExP = 0; this.mdIn = 0; this.reedY = 0; this.reedV = 0; this.piH = 0; this.mbRunner = 0;
    this.mdOld = 0; this.mdNext = 0; this.aexNow = 0; this._pf = 0;
    this.knockI = 0; this.knocked = false; this.knockPrev = 0; this.knockSlice = 0; this.knockLeft = 0; this.Ts = 600; this.ps = T2_PATM; this.Vs = 1e-5;
    this.workCC = 0; this.mDel = 0; this.mDelFresh = 0; this.mInCyc = 0; this.trapM = 0; this.trapFresh = 0; this.trapPi = 0;
    this.misPrev = 0; this.fired = 0; this.firedPrev = 1; this.igK = 1; this.Tig = 700; this.Tport = 700; this.cT1[0] = 700; this.cMd1[0] = 0.002;
    this.excKnock = 0; this.fanPh = 0; this.advNow = this.advFix || 18; this.kSub = 1; this.pcMax = T2_PATM; this.pcMin = T2_PATM;
    this.wSum2 = 0; if (this.wBins2) this.wBins2.fill(0); this.binPrev2 = -1;
    this.exGq = 0; this.inGq = 0;
    this.adV = 0; this.adJn = 0; this.adT1 = 0; this.adT2 = 0; this.adS1 = 0; this.adS2 = 0; this.adC1 = 0; this.adC2 = 0; this.excClutch = 0;
    if (this.ringB) { this.ringB.fill(0); this.ringH.fill(0); this.ringK.fill(0); this.ringD.fill(0); this.ringW = 0; this.brgB.reset(); this.faxPrev = 0; this.dFm = 0; this.dFn = 0; this.cD1 = 0; this.cD2 = 0; }
    this.dlAct = false; this.wv = 0; this.dlPhi = 0; this.dlE1 = 0; this.dlE2 = 0; this.dlEps = 0;
    this.pFloat = 0; this.xFloat = 0;
    this.hand1 = 0; this.hand2 = 0; this.hand3 = 0; this.slX = 0; this.slK = 1; this.brgF = 1;
    this.miAcc = 0; this.pinAcc = 0; this.maS = 0; this.depS = this.pilotDp || T2_PILOT_DP; this.filmM = 0; this.afrFilm = 12.8; this.drS = 0.3;
    if (this.em) { this.em.fill(0); this.facN.fill(0); }
    if (this.fdn && !keepRoom) { this.fdn.fill(0); this.fdnLp.fill(0); this.lLpG.fill(0); this.lLpC.fill(0); this.lLpC2.fill(0); this.gAp.fill(0); this.airL = 0; this.airR = 0; this.airL2 = 0; this.airR2 = 0; }
    if (this.c1x) { this.c1x.fill(0); this.xrS = 0.3; this.scSk = this.scS; this.scNk = this.scN; this.scNe = this.scN; this.cdTrK = this.cdTr; this.lamK = 1; }
  }
  get Tport() { return this._Tp == null ? 700 : this._Tp; }
  set Tport(v) { this._Tp = v; if (this.cT1) this.cT1[0] = v; }

  primeCylinder() {
    const d = this._deg2(this.th), V = this._tab2(this.Vt, d);
    this.V = V; this.p = T2_PATM; this.T = 420; this.m = this.p * V / (T2_RG * this.T); this.mb = this.m * 0.35;
    this.Vcc = this.Vcc0 - (V - this.Vc); this.pc = T2_PATM; this.Tc = 310; this.mc = this.pc * this.Vcc / (T2_RG * this.Tc); this.mbc = 0;
    this.abyp = this.abyp0;
  }

  event(e) {
    switch (e.type) {
      case 'start': {
        const kind = e.kind === 'kick' || e.kind === 'electric' ? e.kind : this.starterKind, fs = this.fs;
        // A5: a (re)start from rest begins at the set idle screw (the trim state of the last run does not carry over)
        if (this.stopped) { this.abyp = this.abyp0; this.closedT = 0; }
        this.ign = true; this.killed = false; this.startKind = kind; this.stopped = false;
        if (this.m <= 0) this.primeCylinder();
        if (kind === 'kick') { this.kicks = 0; this._kick(); }
        else { this.starterOn = true; this.starterT = 0; this.excLever += 0.05; this.misc.trigger(fs, 0.03, 0.0005, 0.012, 3200, 1.2); }
        break;
      }
      case 'reset': this._resetState(); this.primeCylinder(); this.exG.clear(); this.inG.clear(); break;
      case 'env': this._setEnv(e.name); break;
      case 'warm': this.Tport = e.value ? 760 : 360; this.exG.temps(this.cT1, this.cMd1); this.exG.updateGas(true); break;
      // automatic rolling road (auto2): { grade (rise/run), brake (N at the tyre), speed (m/s, set) }
      case 'road': if (e.grade != null) this.adGrade = t2Clamp(+e.grade || 0, -0.3, 0.3); if (e.brake != null) this.adBrake = Math.max(0, +e.brake || 0); if (e.speed != null) this.adV = Math.max(0, +e.speed || 0); break;
      default: super.event(e);
    }
  }
  _kick() {
    this.kicks++; this.kickT = 0; this.kickRot = 0;
    this.excLever += 0.4; this.excThump += 0.2; this.excBlock += 0.03;
    this.misc.trigger(this.fs, 0.08, 0.001, 0.03, 1100, 0.8);
  }

  // ── helpers (360° tables at 0.25°) ────────────────────────────────────────
  _deg2(th) { let d = (th % T2_TAU) * T2_R2D; if (d < 0) d += 360; return d; }
  _tab2(t, d) { const x = d * T2_RES, i = x | 0, f = x - i; return t[i] + (t[i + 1] - t[i]) * f; }
  _advance(rpm) {
    let adv;
    if (this.advCurve) {
      const a = this.advCurve;
      if (rpm <= a[0][0]) adv = a[0][1];
      else if (rpm >= a[a.length - 1][0]) adv = a[a.length - 1][1];
      else { let i = 1; while (i < a.length - 1 && rpm > a[i][0]) i++; adv = a[i - 1][1] + (a[i][1] - a[i - 1][1]) * (rpm - a[i - 1][0]) / (a[i][0] - a[i - 1][0]); }
    } else adv = this.advFix;
    return adv + this.phys.ignOffset;
  }
  /** premix slide carburettor AFR: rich on the pilot circuit, needle/main towards WOT (jetting knob ±6 %/step) */
  _afr2(rpm) {
    // choke / tickler start below 700 rpm; otherwise what reaches the crankcase through the C6 carburettor + wall film
    if (rpm < 700 || !(this.maS > 0.02 * this.maRef)) return rpm < 700 ? 9.5 : 12.2 * (1 - 0.06 * this.phys.jetting);
    return this.afrFilm;
  }
  /** C6 carburettor + wall film, one control block of dt s (ṁ_a and the runner depression are the block means) */
  _carb(dt, ma, dep) {
    const a = 1 - Math.exp(-dt / 0.05);
    this.maS += (ma - this.maS) * a; this.depS += (dep - this.depS) * a;
    const t = this.thrEff, w = t2Clamp((t - 0.03) / 0.12, 0, 1);
    const afrMain = this.afr0 + 0.9 - 0.9 * Math.min(1, t * 1.5);
    // pilot (realism-fix-1): the pilot jet's fuel and the idle-gap air are driven by the SAME runner depression, fuel
    // ∝ √(Δp − Δp₀) (Δp₀ the jet's lift head) and air ∝ √min(Δp, Δp_ch) (the gap chokes in the induction phase once the
    // mean depression passes Δp_ch), so the circuit holds its set AFR near idle and only enriches on a hard overrun. The
    // former √(Δp_idle/Δp) law (air fixed) leaned the idle out as the rpm fell (AFR 17 at 600 rpm): the engine lost torque
    // as it slowed, the opposite of what keeps an idle alive (closed-throttle stall after every blip, evaluate-1 gap 7)
    const dpP = Math.max(T2_PILOT_DP0 + 500, this.depS);
    const afrPil = T2_PILOT_AFR * Math.sqrt((this.pilotDp - T2_PILOT_DP0) / this.pilotDp * Math.min(dpP, T2_PILOT_DPCH) / (dpP - T2_PILOT_DP0));
    const mf = this.maS * (w / afrMain + (1 - w) / afrPil) / (1 - 0.06 * this.phys.jetting);
    const tau = t2Clamp(this.filmTau * Math.sqrt(this.maRef / Math.max(this.maS, 0.02 * this.maRef)), 0.1, 3);
    const X = this.filmX, M = this.filmM;
    this.filmM = M + dt * (X * mf - M / tau); if (this.filmM < 0) this.filmM = 0;
    const toCase = (1 - X) * mf + M / tau;
    this.afrFilm = toCase > 1e-12 ? t2Clamp(this.maS / toCase, 4, 30) : 30;
  }

  // ── per-cycle events ───────────────────────────────────────────────────────
  _spark(rpm) {
    const rng = this.rng, ph = this.phys;
    const m = this.m, mb = this.mb, xr = t2Clamp(mb / Math.max(m, 1e-12), 0, 1);
    this.xrC = xr;
    this._c1Draw(xr);
    const C1 = this.c1x;
    const xc = xr > this.xrOff ? xr - this.xrOff : 0;
    const afr = this._afr2(rpm) * this.lamK, lam = afr / T2_AFRST;
    const fresh = Math.max(0, m - mb);
    const mFuel = fresh / (afr + 1), mAir = fresh - mFuel;
    const burnable = Math.min(mFuel, mAir / T2_AFRST);
    const lean = Math.max(0, afr - 15);
    const sig = (0.03 + 0.6 * Math.max(0, xc - 0.08) + 0.04 * lean) * ph.ccv * this.ccvCal;
    const g1 = rng.gauss(), g2 = rng.gauss();
    // 2T burn: Δθ grows with piston speed less than with the 4T (squish head, small bore): 45–60° at 5000, 60–75° at 10k+ (§7.1)
    const sp = Math.min(rpm, 14000) / 6000;
    const eT = Math.exp(C1[5]);
    let delay = Math.max(1, (5 + 5 * sp + 30 * xc) * (1 + 0.6 * sig * g1) * eT * Math.sqrt(eT) + C1[4]);
    // points bounce (T2_FLOAT_RET): a late, scattered break above the float onset (event stream, own draw)
    if (this.xFloat > 0) delay += T2_FLOAT_RET * this.xFloat * this._t2u();
    let dur = this.burnRef * (0.62 + 0.38 * sp) * (1 + 1.4 * xc + 0.05 * lean) * (1 + 0.8 * sig * g2) * eT;
    // realism-fix-1: slow laminar-dominated burn of a weakly delivered charge. The turbulence that makes a 2T burn in a
    // near-constant crank angle comes from the transfer jets; with the slide shut (delivery ratio ≪ 0.3) the charge is
    // quiescent, the flame is closer to laminar and its burn TIME is roughly fixed, so its burn ANGLE grows with rpm:
    // Δθ ×= 1 + k_lam·(n/6000)·(1 − ψ), ψ = clamp(DR·n/1500 rpm, 0, 1) (the transfer-jet velocity, so the charge motion,
    // scales with the delivered mass per second; k_lam 2.5 [EST, CAL: closed-throttle rev-down 5500 → 3000 ≥ 1500 rpm/s
    // against 1000–1200 with turbulent-only burns, T8]). An idle burn (n/6000 ≈ 0.3) stays inside the expansion stroke; an
    // overrun burn at 5000 rpm runs past exhaust opening, does little work and leaves the cylinder still burning (the
    // late-burn "bark" of a 2T on the overrun). Cruise and WOT (DR·n ≥ 1500) are unchanged.
    const psi = t2Clamp(this.drS * rpm / 1500, 0, 1);
    dur *= 1 + this.burnLamK * sp * (1 - psi);
    dur = t2Clamp(dur, 25, 220);
    let complete = t2Clamp(1 - 0.03 * sig - 0.8 * Math.max(0, sig - 0.04) * Math.abs(rng.gauss()), 0.3, 1);
    // 2T misfire rule (§7.3): burned-gas dilution, rich and lean limits, weak magneto spark at cranking speed
    const kmag = this.ignType === 'magneto' ? t2Clamp((this.mfMag - rpm) / this.mfMag, 0, 1) * 0.9 : t2Clamp((250 - rpm) / 250, 0, 1);
    // dilution term: linear ramp k_r·(x_r − x_r0) (§7.3), or (misfire.xr50 given, realism-fix-1) the probability that the
    // charge AT THE PLUG is past the dilution limit when the cycle-mean residual is x_r: the local residual scatters about
    // x_r (stratification, the turbulent transfer streams), so P = 1/(1 + e^{−(x_r − x_r50)/w}), a smooth S-curve with a
    // tail into light load instead of a ramp that is either 0 or tens of percent
    const dil = this.mfXr50 > 0 ? 1 / (1 + Math.exp(-(xr - this.mfXr50) / this.mfW)) : this.mfKr * (xr - this.mfXr0);
    const pMis = t2Clamp(dil + this.mfKrich * Math.max(0, this.mfLamR - lam) + this.mfKlean * Math.max(0, lam - this.mfLamL) + kmag, 0, 0.95) * ph.ccv;
    // A1: contact-breaker float / coil-dwell miss (no spark this revolution), drawn from the event stream
    const skip = this.pFloat > 0 && this.ign && this._t2u() < this.pFloat;
    if (skip) this.stats.floatSkips++;
    const fired = this.ign && !this.limitCut && !skip && this.w > 8 && burnable > 0;
    let mis = 0;
    if (fired && rng.next() < pMis) { complete = rng.next() < 0.65 ? 0 : 0.08 + 0.3 * rng.next(); this.stats.misfire++; mis = 1; }
    if (!fired) complete = 0;
    this.misNow = mis; this.fired = fired && complete > 0.5 ? 1 : 0;
    this.complete = complete;
    // realism-fix-1: an unburned (misfired / partly burned) charge is a HOMOGENEOUS fresh + residual mixture by the time
    // the exhaust opens (it was compressed and expanded together), so it leaves with the perfect-mixing purity π, not the
    // stratified π^n of a fresh delivery that has not reached the exhaust side yet: n_eff = 1 + (n − 1)·complete
    this.scNe = this.misMix > 0 ? 1 + (this.scNk - 1) * (complete < 1 ? complete : 1) : this.scNk;
    this.mu0 = fresh;
    this.Qcyc = this.eta * burnable * T2_LHV * complete;
    // what the burned part leaves unburned (rich excess) and the oxygen it does not use; the unburned FRESH part of a
    // misfire stays in the cylinder as charge (it leaves by the exhaust purity rule)
    this.mFuelUnb = (mFuel - burnable) * complete; this.mAirEx = Math.max(0, mAir - burnable * T2_AFRST) * complete;
    this.thB0 = this.th + delay * T2_DEG; this.dthB = dur * T2_DEG;
    this.burning = complete > 0; this.xbPrev = 0; this.xb = 0;
    this.knockPrev = this.knocked ? 1 : 0; // the combustion that just ended (logged at the next TDC)
    this.knockI = 0; this.knocked = false; this.knockSlice = 0; this.knockLeft = 0; this.Ts = this.T; this.ps = this.p; this.Vs = Math.max(this.V, 1e-7);
    this.sparkFlag = fired ? 1 : 0;
    this.flags = (fired ? 1 : 0) | (complete < 0.6 && fired ? 2 : 0) | (this.limitCut || skip ? 8 : 0);
    this.trapAir = mAir;
  }
  /** one revolution done (TDC): IMEP, pumping, torque, scavenging diagnostics */
  _cycleEnd2(rpm) {
    const st = this.stats, Vd = this.Vd;
    const imep = this.work / Vd, pmep = -this.workCC / Vd;
    st.cycles++; st.imep = imep; st.pmax = this.pmaxC; st.thpmax = this.thpC; st.xr = this.xrC;
    const rhoA = T2_PATM / (T2_RG * T2_TAMB), mRef = rhoA * Vd;
    st.dr = this.mInCyc / mRef; this.drS += 0.3 * (st.dr - this.drS); st.ce = this.trapFresh / mRef; st.se = this.trapPi; st.te = this.trapFresh / Math.max(1e-12, this.mDelFresh);
    st.ve = st.ce; st.pmep = pmep;
    const sp = 2 * this.S * rpm / 60;
    const fmep = (this.fmep0 + this.fmepA * sp + this.fmepB * sp * sp) * 1e5;
    st.torque = (imep - pmep - fmep) * Vd / T2_TAU - this.tAcc * (rpm / 6000) * (rpm / 6000); st.power = st.torque * this.w;
    st.pccMax = this.pcMax; st.pccMin = this.pcMin; this.pcMax = this.pc; this.pcMin = this.pc;
    if (this.egtDen > 0) this.egtLast = this.egtNum / this.egtDen;
    this.egtNum = 0; this.egtDen = 0;
    if (this.cycleLog) this.cycleLog.push({ t: this.time, rpm, imep, pmep, pmax: this.pmaxC, thpmax: this.thpC, xr: this.xrC, complete: this.complete, fired: this.fired, mis: this.misNow, knock: this.knockPrev, torque: st.torque, dr: st.dr, te: st.te, se: st.se, ce: st.ce, egt: this.egtLast, pcMax: st.pccMax, pcMin: st.pccMin });
    this.work = 0; this.workCC = 0; this.pmaxC = 0; this.thpC = 0; this.mInCyc = 0; this.mDel = 0; this.mDelFresh = 0;
    const cb = this.cycleBack;
    cb[0] = 2; cb[1] = st.cycles; cb[2] = imep; cb[3] = st.pmax; cb[4] = st.thpmax; cb[5] = st.ve; cb[6] = st.xr; cb[7] = rpm; cb[8] = st.torque; cb[9] = this.complete;
  }
  /** 720° viz window wrapped (two revolutions): publish the cycle record */
  _vizCycle() {
    if (this.time - this.lastCycleTime > 0.045) { const t = this.cycle; this.cycle = this.cycleBack; this.cycleBack = t; this.cycleReady = true; this.lastCycleTime = this.time; }
    if (this.strobeArmed && !this.strobeActive) { this.strobeActive = true; this.strobeArmed = false; this.strobeIdx = 0; this.strobeNextDeg = 0; }
  }

  // ── control rate ───────────────────────────────────────────────────────────
  _control(n) {
    const c = this.c, dt = n / this.fs;
    if (this.shellGain !== this.shellGainT) this.shellGain += (this.shellGainT - this.shellGain) * Math.min(1, dt / 0.12);
    const raw0 = c.throttle;
    // hand on the grip (T2_HAND_*): band-passed 0.5–5 Hz wander (two one-poles at f₂ minus their one-pole at f₁, the
    // two-pole part normalised to unit RMS), zero at the stops and with the ignition off
    let raw = raw0;
    { const a1 = 1 - Math.exp(-T2_TAU * T2_HAND_F2 * dt), a2 = 1 - Math.exp(-T2_TAU * T2_HAND_F1 * dt);
      this.hand1 += a1 * (this._t2gs(T2_S_HAND) - this.hand1); this.hand2 += a1 * (this.hand1 - this.hand2); this.hand3 += a2 * (this.hand2 - this.hand3);
      const r = 1 - a1, nrm = Math.sqrt((1 - r * r) ** 3 / (1 + r * r)) / (a1 * a1);
      if (raw0 > 0.02 && raw0 < 0.98 && this.ign && this.c1On) raw = t2Clamp(raw0 + T2_HAND_SIG * 4 * raw0 * (1 - raw0) * nrm * (this.hand2 - this.hand3), 0.005, 1); }
    this.thrRaw = raw0;
    this.thrS += (raw - this.thrS) * (1 - Math.exp(-dt / 0.01));
    if (this.carbType === 'cv') { const tau = this.thrS > this.thrEff ? 0.11 : 0.04; this.thrEff += (this.thrS - this.thrEff) * (1 - Math.exp(-dt / tau)); } else this.thrEff = this.thrS;
    const rpm = this.w * 60 / T2_TAU;
    this._carb(dt, this.miAcc / n, -this.pinAcc / n); this.miAcc = 0; this.pinAcc = 0;
    const open = Math.pow(this.thrEff, 1.4);
    const I = this.inG;
    I.jK[this.thrJ] = (this.carbA * open * 0.95 * this.slK + this.abyp) * 0.8;
    I.updateGas(false);
    // port gas temperature (cycle EGT less port heat loss at low flow), × cal.tPortK (T(x) fit, §8.1)
    const fT = 0.35 + 0.55 * (1 - Math.exp(-this.mdExMean / this.mdRef));
    const target = this.w > 20 ? t2Clamp((T2_TAMB + (this.egtLast - T2_TAMB) * fT) * this.tPortK, 360, 1250) : 300;
    const tauT = target > this.Tport ? 2.0 : 6;
    this.Tport = this.Tport + (target - this.Tport) * (1 - Math.exp(-dt / tauT));
    this.cMd1[0] = this.mdExMean > 0 ? this.mdExMean : 0;
    this.exG.temps(this.cT1, this.cMd1); this.exG.updateGas(false);
    if (this.nExOldG > 0 && !this.oldHold) { this.exGOld.temps(this.cT1, this.cMd1); this.exGOld.updateGas(false); } // oldHold: cT1 belongs to the new engine
    if (this.nExNextG > 0) { this.exGNext.temps(this.cT1, this.cMd1); this.exGNext.updateGas(false); }
    if (this.limType === 'hard') {
      const limiterOn = c.limiter > 0 || rpm > this.limiterRpm;
      if (limiterOn) this.limitCut = true; else if (rpm < this.limiterRpm - 250) this.limitCut = false;
      this.pFloat = 0; this.xFloat = 0;
    } else {
      // A1: no ignition cut. Points float / coil dwell → random missed sparks (_spark); the host's rev cap (c.limiter) is
      // heard as the same sign-off (+0.3), never as a 15 Hz on/off bang
      this.limitCut = false;
      const x = (rpm - this.nFloat) / this.dFloat;
      const bounce = this.ignType === 'magneto' && !this.batteryIgn;
      this.xFloat = bounce && x > 0 ? Math.min(1, x) : 0;
      let pf = x <= 0 ? 0 : x < 1 ? (bounce ? 0 : 0.6 * x * x) : 0.6 + 0.35 * Math.min(1, (x - 1) / 0.5);
      if (c.limiter > 0) pf += 0.3;
      if (this.limType === 'soft') pf = Math.max(pf, 0.95 * t2Clamp((rpm - this.limiterRpm + 300) / 300, 0, 1));
      this.pFloat = pf > 0.95 ? 0.95 : pf;
    }
    // road / chain / rider speed wander ε (two one-poles at T2_DL_FW on a unit Gaussian, normalised to unit RMS), only
    // while the bike rolls in gear
    { const a = 1 - Math.exp(-T2_TAU * T2_DL_FW * dt), r = 1 - a, nrm = Math.sqrt((1 - r * r) ** 3 / (1 + r * r)) / (a * a);
      this.dlE1 += a * (this._t2gs(T2_S_DL) - this.dlE1); this.dlE2 += a * (this.dlE1 - this.dlE2);
      const roll = c.gear > 0 && c.clutch >= 0.98 && c.speed > 1 ? Math.min(1, (c.speed - 1) / 3) : 0;
      this.dlEps = this.dlWander * roll * nrm * this.dlE2;
      // facade images move with the distance ridden (rolling in gear, or the automatic's own road)
      if (this.facOn) { const v = (c.gear > 0 && c.speed > 1) || (this.autoDrive && this.adV > 1) ? Math.max(c.speed || 0, this.adV || 0) : 0; this._facUpdate(v * dt, false, n); } }
    // C5 control-rate terms: bearing impact probability per sample, fan broadband level and band
    { const nr = Math.abs(rpm) / 5000; this.brgThr = Math.min(0.5, T2_BRG_L0 * nr / this.fs) * 4294967296;
      this.brgF = Math.sqrt(Math.abs(this.w) / 523.6);
      this.fanBB = this.fanBlades > 0 ? this.fanK * T2_FAN_BB * Math.pow(nr, 2.75) : 0; this.fanFc = 300 + 1500 * nr; }
    this._gearMesh(rpm, dt);
    this.ignEff = this.ign && (this.mode === 'free' ? true : c.running > 0);
    this.advNow = this._advance(rpm);
    if (this.limType === 'soft') this.advNow -= 5 * t2Clamp((rpm - this.limiterRpm + 300) / 300, 0, 1);
    // sub-steps of the gas exchange (§12): V_c is 4–9 cc
    this.kSub = rpm > 14000 ? 3 : rpm > 9000 ? 2 : 1;
    // idle-air trim (the mechanic's idle screw, set once on a warm, UNLOADED engine). A5 (artifact-fixes): it used to run
    // whenever the throttle was shut, also while the vehicle drove the engine in gear, integrated a load error it cannot
    // cure, wound the bypass to its floor and stalled the engine (and the next bike). Now: only unloaded (neutral or clutch
    // pulled; the automatic only while its centrifugal clutch 1 is open) and within a screw's range, 0.6…1.6 × the set area.
    this.closedT = raw < 0.02 ? this.closedT + dt : 0;
    const autoD = this.autoDrive && this.mode === 'free' && c.gear > 0;
    const unloaded = autoD ? !(this.adC1 > 0) : (c.gear === 0 || c.clutch < 0.5);
    if (this.ign && raw < 0.02 && unloaded && !this.starterOn && this.kickT < 0 && rpm > 600) {
      let err = 0;
      if (this.mode === 'free') {
        // realism-fix-1: "settled" means a real idle, not the slow tail of a run-down (a 300 rpm/s glide used to count as
        // settled, wound the screw in above the idle and the engine undershot and stalled): ≥ 3 s shut, the 0.08 s mean
        // changing < 100 rpm/s and within ±40 % of the set idle; the screw then turns slowly (τ ≈ 3 s per 10 % error)
        const settled = this.closedT > 3 && Math.abs(this.wMean - this.wMeanPrev) / dt < 10.5;
        const ri = this.wMean * 60 / T2_TAU;
        if (settled && ri > 0.6 * this.idleRpm && ri < 1.4 * this.idleRpm) err = (this.idleRpm - ri) / this.idleRpm;
      } else if (Math.abs(rpm - this.idleRpm) < 450) err = this.Ipll * this.J / 2;
      this.abyp = t2Clamp(this.abyp * (1 + t2Clamp(err, -0.3, 0.3) * dt * (this.mode === 'free' ? 0.35 : 1.5)), 0.6 * this.abyp0, 1.6 * this.abyp0);
    }
    this.wMeanPrev = this.wMean;
    if (this.starterOn) {
      this.starterT += dt;
      if ((rpm > 1100 && this.starterT > 0.25) || this.starterT > 5 || (this.mode === 'follow' && c.running && rpm > 1000)) { this.starterOn = false; this.excLever += 0.05; }
    }
    if (this.kickT >= 0) {
      this.kickT += dt;
      if (this.kickT > 0.5 && this.kickT - dt <= 0.5) { this.excLever += 0.15; this.excHead += 0.05; }
      if (this.kickT > 1.0) { if (rpm < 800 && this.kicks < 4 && this.ign) this._kick(); else this.kickT = -1; }
    }
    // afterfire store flushes with the flow (header gas mass of the port branch up to the silencer/chamber)
    const X = this.exG, b = X.pBr[0], m0 = X.b0[b] + Math.min(X.muffler0[b], X.b1[b] - X.b0[b]);
    let mH = 0; for (let k = X.b0[b]; k < m0; k++) mH += X.rho[k] * X.A[k] * X.L[k];
    this.mHdr = Math.max(2e-5, mH);
    // purity store near the port: the first ≈ 0.12 m of header
    let mP = 0, xP = 0; for (let k = X.b0[b]; k < X.b1[b] && xP < 0.12; k++) { mP += X.rho[k] * X.A[k] * X.L[k]; xP += X.L[k]; }
    this.mPort = Math.max(2e-6, mP);
    const tRes = t2Clamp(2 * this.mHdr / Math.max(this.mdExMean, 1e-5), 0.03, 2.0);
    const flush = Math.exp(-dt / tRes);
    this.Fpipe *= flush; this.Opipe *= flush;
    this.igK *= Math.exp(-dt / T2_IGK_TAU);
    { const Tw = T2_TAMB + T2_IGK_WALL * (this.Tport - T2_TAMB); this.Tig = Tw + (this.Tport - Tw) * this.igK; }
    if (this.lFade !== this.lFadeTarget) {
      this.lFade += t2Clamp(this.lFadeTarget - this.lFade, -dt / 0.03, dt / 0.03);
      if (this.lFade <= 0 && this.lPending) { this._applyListener(this.lPending); this.lPending = null; this.lFadeTarget = 1; }
    }
    this.exG.flush(); this.inG.flush();
    this.head.flush(); this.block.flush(); this.brgB.flush(); this.clutchB.flush(); this.lever.flush(); this.thump.flush(); this.shell.flush(); this.knockB.flush(); this.shellB.flush();
  }

  render(outL, outR, offset, n) {
    if (!this.ready) { for (let i = 0; i < n; i++) { outL[offset + i] = 0; outR[offset + i] = 0; } return; }
    if (this.m <= 0) this.primeCylinder();
    const fs = this.fs, dt = this.dt, c = this.c, ph = this.phys;
    let k = 0;
    while (k < n) {
      const blk = Math.min(T2_CTRL - this.ctrlN, n - k);
      if (this.ctrlN === 0) this._control(T2_CTRL);
      for (let s = 0; s < blk; s++) { this._step(fs, dt, c, ph); outL[offset + k + s] = this.oL; outR[offset + k + s] = this.oR; }
      k += blk; this.ctrlN = (this.ctrlN + blk) % T2_CTRL;
    }
    let bad = false;
    for (let i = 0; i < n; i++) { const a = outL[offset + i]; if (a !== a) { bad = true; break; } }
    if (bad || !(this.p === this.p) || !(this.pc === this.pc) || !(this.w === this.w)) {
      this.stats.nan++;
      for (let i = 0; i < n; i++) { outL[offset + i] = 0; outR[offset + i] = 0; }
      const keepW = Number.isFinite(this.w) ? this.w : 0;
      this._resetState(); this.w = keepW; this.primeCylinder();
      this.exG.clear(); this.inG.clear();
    }
  }

  /**
   * Port flow into a waveguide graph G that is NOT the engine's current pipe (live A/B swap: the fading-out old pipe and
   * the pre-warming next pipe), Newton on that graph's own port pressure: each pipe gets a flow consistent with itself,
   * so the old one decays smoothly instead of being driven by the new pipe's flow (a step → click). Result in this._pf.
   */
  _ghostFlow(G, md) {
    const s0 = G.b0[G.pBr[0]], pm = G.bo[s0], cA = G.c[s0] / G.A[s0], Tp = G.T[s0], A = this.aexNow, p = this.p, T = this.T;
    if (!(A > 1e-9)) { this._pf = 0; return; }
    const g0 = 1.392 - 8.13e-5 * T, gwC = t2Clamp(((g0 < 1.25 ? 1.25 : g0 > 1.40 ? 1.40 : g0) - 1.30) / 0.10, 0, 1);
    for (let it = 0; it < 3; it++) {
      let pp = T2_PATM + 2 * pm + cA * md; if (pp < 15000) pp = 15000;
      t2Ofl(A, p, T, pp, Tp, gwC); const f0 = md - T2_OF[0];
      const hh = 1e-7 + Math.abs(md) * 1e-3;
      let pp2 = pp + cA * hh; if (pp2 < 15000) pp2 = 15000;
      t2Ofl(A, p, T, pp2, Tp, gwC); const f1 = md + hh - T2_OF[0];
      const dd = (f1 - f0) / hh; md -= f0 / (dd > 1 ? dd : 1);
    }
    this._pf = md;
  }

  // ── the sample loop ────────────────────────────────────────────────────────
  // Keep the sample stages independent so a newly taken branch (e.g. clutch
  // engagement) need not deoptimize the gas solver, pipes and listener together.
  // Pass the original X through even when _pipes2 promotes a new exhaust.
  _step(fs, dt, c, ph) {
    const X = this.exG, I = this.inG, RES = T2_RES;
    const th = this.th, w = this.w, rpm = w * 60 / T2_TAU;
    let deg = (th % T2_TAU) * T2_R2D; if (deg < 0) deg += 360;
    const dth = w * dt;
    X.read(); I.read();
    // ── gas exchange + cylinder + crankcase, kSub sub-steps (waveguide boundary waves held) ──
    const kS = this.kSub, h = dt / kS, dthS = dth / kS;
    const s0 = this.exS0, pm = X.bo[s0], cA = X.c[s0] / X.A[s0], Tp = X.T[s0];
    const si = this.inS0, pmi = I.bo[si], cAi = I.c[si] / I.A[si], Ti = I.T[si];
    let mdExSum = 0, miSum = 0, jnSum = 0, pjF = 0, pjR = 0, pjL = 0;
    const p0 = this.p, pc0 = this.pc;
    let d = deg, thS = th;
    for (let ss = 0; ss < kS; ss++) {
      let dB = d + dthS * T2_R2D; if (dB >= 360) dB -= 360; if (dB < 0) dB += 360;
      const xa = d * RES, ia = xa | 0, fa = xa - ia, xb = dB * RES, ib = xb | 0, fb = xb - ib;
      const Vt = this.Vt;
      const V = Vt[ia] + (Vt[ia + 1] - Vt[ia]) * fa, VN = Vt[ib] + (Vt[ib + 1] - Vt[ib]) * fb;
      const dV = VN - V;
      const Aex = this.cdEx * (this.AexT[ia] + (this.AexT[ia + 1] - this.AexT[ia]) * fa);
      const Atr = this.cdTrK * (this.AtrT[ia] + (this.AtrT[ia + 1] - this.AtrT[ia]) * fa);
      let Ain = this.cdIn * (this.AinT[ia] + (this.AinT[ia + 1] - this.AinT[ia]) * fa);
      const p = this.p, T = this.T, m = this.m, mb = this.mb;
      const pc = this.pc, Tc = this.Tc, mc = this.mc, Vcc = this.Vcc;
      const g0 = 1.392 - 8.13e-5 * T, g = g0 < 1.25 ? 1.25 : g0 > 1.40 ? 1.40 : g0;
      const gwC = t2Clamp((g - 1.30) / 0.10, 0, 1);
      const gc0 = 1.392 - 8.13e-5 * Tc, gcc = gc0 < 1.25 ? 1.25 : gc0 > 1.40 ? 1.40 : gc0;
      // reed petal (§5.2): 1-DOF plate driven by the intake-port / crankcase pressure difference, seat and stop impacts
      if (this.reedOn) {
        const ppIn = T2_PATM + 2 * pmi - cAi * this.mdIn;
        const dpR = ppIn - pc;
        let y = this.reedY, v = this.reedV;
        const W = this.reedW;
        const force = y <= 0 && dpR < this.reedPre ? 0 : W * W * (dpR - (y <= 0 ? this.reedPre : 0)) * this.reedCmp;
        v += (force - W * W * y - 2 * this.reedZ * W * v) * h;
        y += v * h;
        // seat / stop impacts: 0.3 ms contact pulses with σ_ln 0.3 amplitude jitter (A4)
        if (y < 0) { if (v < -0.05) this._pulse(this.ringH, 0.0006 * -v * this.mechK * 50 * Math.exp(T2_TICK_SIG * this._t2g() - 0.045), T2_REED_TAU, 0); y = 0; v = v < 0 ? -0.3 * v : v; if (y === 0 && dpR < this.reedPre) v = 0; }
        else if (y > this.reedStop) { if (v > 0.05) this._pulse(this.ringH, 0.0004 * v * this.mechK * 50 * Math.exp(T2_TICK_SIG * this._t2g() - 0.045), T2_REED_TAU, 0); y = this.reedStop; v = -0.3 * v; }
        this.reedY = y; this.reedV = v;
        const Ar = Math.min(this.reedPer * y, this.reedAmax) * 0.75;
        const Aw = Ain > this.Awin * this.cdIn ? Ain : this.Awin * this.cdIn;
        Ain = Ar > 1e-9 && Aw > 1e-9 ? 1 / Math.sqrt(1 / (Ar * Ar) + 1 / (Aw * Aw)) : 0;
      }
      // exhaust port: Newton on p_port = p_atm + 2p⁻ + (c/A)·ṁ (model.js)
      let md = this.mdExP;
      if (Aex > 1e-9) {
        for (let it = 0; it < 3; it++) {
          let pp = T2_PATM + 2 * pm + cA * md; if (pp < 15000) pp = 15000;
          t2Ofl(Aex, p, T, pp, Tp, gwC); const f0 = md - T2_OF[0];
          const hh = 1e-7 + Math.abs(md) * 1e-3;
          let pp2 = pp + cA * hh; if (pp2 < 15000) pp2 = 15000;
          t2Ofl(Aex, p, T, pp2, Tp, gwC); const f1 = md + hh - T2_OF[0];
          const dd = (f1 - f0) / hh; md -= f0 / (dd > 1 ? dd : 1);
        }
        if (md * h > 0.6 * m) md = 0.6 * m / h;
      } else md = 0;
      this.mdExP = md; this.aexNow = Aex;
      // C2 port blow-down jet noise (level and Strouhal centre per sub-step; the band noise runs once per sample below)
      if (md > 0 && Aex > 1e-9) {
        const pp = T2_PATM + 2 * pm + cA * md, dpv = p - pp;
        if (dpv > 0) {
          const rj = p / (T2_RG * T), gRT = g * T2_RG * T, cs2 = 2 * g / (g + 1) * T2_RG * T;
          const U2 = Math.min(2 * dpv / rj, cs2), U = Math.sqrt(U2), npr = p / pp;
          const yo = 1e-3 * (this.yExT[ia] + (this.yExT[ia + 1] - this.yExT[ia]) * fa), wx = this.exPortW;
          const Dh = yo > 1e-4 ? 2 * wx * yo / (wx + yo) : 2e-4;
          jnSum += U; pjF += T2_ST * U2 / Dh; pjR += rj * Math.sqrt(Aex / X.A[s0]) * (1 + this.kSH * (npr > 1.89 ? npr - 1.89 : 0)); pjL += Dh;
        }
      }
      // intake port into the crankcase: Newton on p_port = p_atm + 2p⁻ − (c/A)·ṁ
      let mi = this.mdIn;
      if (Ain > 1e-9) {
        for (let it = 0; it < 3; it++) {
          let pp = T2_PATM + 2 * pmi - cAi * mi; if (pp < 8000) pp = 8000;
          t2Ofl(Ain, pp, Ti, pc, Tc, 1); const f0 = mi - T2_OF[0];
          const hh = 1e-7 + Math.abs(mi) * 1e-3;
          let pp2 = pp - cAi * hh; if (pp2 < 8000) pp2 = 8000;
          t2Ofl(Ain, pp2, Ti, pc, Tc, 1); const f1 = mi + hh - T2_OF[0];
          const dd = (f1 - f0) / hh; mi -= f0 / (dd > 1 ? dd : 1);
        }
        if (-mi * h > 0.3 * mc) mi = -0.3 * mc / h;
      } else mi = 0;
      this.mdIn = mi;
      // transfer ports: implicit two-volume orifice (both pressures move with the flow inside the step; an explicit orifice
      // between two small volumes chatters near Δp = 0), then a first-order lag for the duct inertance (§3)
      let mt = 0;
      if (Atr > 1e-9) {
        const kC = gcc * T2_RG * Tc / Vcc, kY = g * T2_RG * Tc / V;
        mt = this.mdTr;
        for (let it = 0; it < 3; it++) {
          const pa = pc - kC * mt * h, pb = p + kY * mt * h;
          t2Ofl(Atr, pa > 5000 ? pa : 5000, Tc, pb > 5000 ? pb : 5000, T, mt >= 0 ? 1 : gwC); const f0 = mt - T2_OF[0];
          const hh = 1e-7 + Math.abs(mt) * 1e-3;
          const pa2 = pc - kC * (mt + hh) * h, pb2 = p + kY * (mt + hh) * h;
          t2Ofl(Atr, pa2 > 5000 ? pa2 : 5000, Tc, pb2 > 5000 ? pb2 : 5000, T, mt >= 0 ? 1 : gwC); const f1 = mt + hh - T2_OF[0];
          const dd = (f1 - f0) / hh; mt -= f0 / (dd > 1 ? dd : 1);
        }
        // duct inertance M = ρL/A: the flow cannot follow the quasi-steady value faster than τ = L/(|u| + 0.1c)
        const rhoT = (mt >= 0 ? pc / (T2_RG * Tc) : p / (T2_RG * T)), uT = Math.abs(mt) / (rhoT * Atr / this.cdTrK + 1e-12);
        const a = h * (uT + 0.1 * Math.sqrt(1.4 * T2_RG * Tc)) / this.trDuctL;
        mt = this.mdTr + (mt - this.mdTr) * (a < 1 ? a : 1);
        if (mt * h > 0.25 * mc) mt = 0.25 * mc / h; else if (-mt * h > 0.25 * m) mt = -0.25 * m / h;
      }
      this.mdTr = mt;
      // blow-by past the ring to the crankcase
      let mbb = 0; if (p > pc) { t2Ofl(BLOWBY_AREA * 0.5, p, T, pc, Tc, gwC); mbb = T2_OF[0]; }
      // Heat release: Wiebe flame (a = 5, m = 2) and rapid end-gas burn over four samples.
      let released = 0;
      if (this.burning && thS >= this.thB0) {
        const x = (thS - this.thB0) / this.dthB;
        const xbw = 1 - Math.exp(-5 * x * x * x);
        // The unperturbed flame front and the actual burned fraction only
        // advance. After knock, 90% of the remaining charge burns separately.
        const dx = Math.max(0, xbw - this.xbPrev);
        if (dx > 0) this.xbPrev = xbw;
        released = this.knocked ? 0.1 * dx : dx;
        if (this.knockOn && !this.knocked && xbw < 0.95) {
          // Livengood-Wu: I = ∫dt/τ, τ = 17.68 ms·(ON/100)^3.402·p[atm]^−1.7·exp(3800/T_u), T_u isentropic from the spark state
          const Tu = this.Ts * Math.pow(Math.max(1, p / this.ps), 0.2593);
          this.knockI += h / (this.knockOnK * Math.pow(p / T2_PATM, -1.7) * Math.exp(3800 / Tu));
          if (this.knockI >= 1) {
            this.knocked = true; this.stats.knocks++;
            const rem = 1 - this.xbPrev;
            this.knockLeft = 4 * kS;
            this.knockSlice = 0.9 * rem * (1 / this.knockLeft);
            this.excKnock += rem * this.mu0 * 3e4 * (p / 4e6);
          }
        }
        if (x > 1.6) this.burning = false;
      } else if (!this.burning) this.xb = 0;
      if (this.knockLeft > 0) {
        // Use the same fraction for heat and mass. Advancing the Wiebe
        // cursor to include the end gas would subtract heat on the next step.
        released += this.knockSlice;
        this.knockLeft--;
      }
      this.xb += released;
      const dQc = this.Qcyc * released, dmbB = this.mu0 * this.complete * released;
      // wall heat (Woschni) every 4 samples; crankcase: small h (cool gas)
      if (ss === 0 && (this.sampleIndex & 3) === 0) {
        const Sp = Math.max(0.5, 2 * this.S * Math.abs(rpm) / 60);
        const closed = Aex < 1e-9 && Atr < 1e-9;
        let wv = (closed ? 2.28 : 6.18) * Sp;
        // Woschni combustion term: motored pressure from the spark state (p_s, T_s, V_s) along a polytrope n = 1.32
        if (closed && this.burning) wv += 3.24e-3 * this.Vd * this.Ts / (this.ps * this.Vs) * Math.max(0, p - this.ps * Math.pow(this.Vs / V, 1.32));
        this.hW = this.wallBoreFactor * Math.pow(p * 1e-3, 0.8) * Math.pow(T, -0.55) * Math.pow(wv, 0.8);
      }
      const Awall = 2.2 * this.Ap + Math.PI * this.B * (V - this.Vc) / this.Ap;
      const dQw = this.hW * Awall * (T - this.Twall) * h;
      const dQwc = 80 * 0.035 * (Tc - 320) * h;
      // ── first law, cylinder ──
      const exT = md > 0 ? T : Tp, trT = mt > 0 ? Tc : T;
      const dp = ((g - 1) * (dQc - dQw) + g * T2_RG * (-md * exT * h + mt * trT * h - mbb * T * h) - g * p * dV) / V;
      let pN = p + dp, mN = m - md * h + mt * h - mbb * h;
      // ── composition, cylinder (§6) ──
      const piC = 1 - mb / Math.max(m, 1e-12), xbcc = this.mbc / Math.max(mc, 1e-12);
      let mbN = mb + dmbB;
      if (mt > 0) mbN += mt * h * xbcc; else mbN += mt * h * (mb / Math.max(m, 1e-12));
      let freshOut = 0;
      if (md > 0) {
        const chi = mt > 0 ? t2Clamp(mt / md, 0, 1) : 0;
        let piOut = (1 - this.scSk) * Math.pow(piC > 0 ? piC : 0, this.scNe) + this.scSk * chi * (1 - xbcc);
        if (piOut > 1) piOut = 1;
        freshOut = md * h * piOut;
        mbN -= md * h - freshOut;
        this.piH += (piOut - this.piH) * Math.min(1, md * h / this.mPort);
      } else if (md < 0) {
        mbN += -md * h * (1 - this.piH);
        freshOut = md * h * this.piH; // fresh pushed back (negative)
      }
      mbN -= mbb * h * (mb / Math.max(m, 1e-12));
      if (mN < 1e-9) { mN = 1e-9; this.stats.floors++; }
      if (pN < 5000) { pN = 5000; this.stats.floors++; }
      mbN = t2Clamp(mbN, 0, mN);
      let TN = pN * VN / (mN * T2_RG);
      if (TN < 200) { TN = 200; pN = mN * T2_RG * TN / VN; } else if (TN > 3500) { TN = 3500; pN = mN * T2_RG * TN / VN; }
      // ── first law, crankcase (V_cc = V_cc0 − A_p·x: dV_cc = −dV) ──
      const VccN = this.Vcc0 - (VN - this.Vc), dVc = VccN - Vcc;
      const inT = mi > 0 ? Ti : Tc;
      const dpc = ((gcc - 1) * (-dQwc) + gcc * T2_RG * (mi * inT * h - mt * trT * h + mbb * T * h) - gcc * pc * dVc) / Vcc;
      let pcN = pc + dpc, mcN = mc + mi * h - mt * h + mbb * h;
      let mbcN = this.mbc;
      if (mt > 0) mbcN -= mt * h * xbcc; else mbcN += -mt * h * (mb / Math.max(m, 1e-12));
      mbcN += mbb * h * (mb / Math.max(m, 1e-12));
      if (mi < 0) { const x = -mi * h * xbcc; mbcN -= x; this.mbRunner += x; } else if (mi > 0 && this.mbRunner > 0) { const x = Math.min(this.mbRunner, mi * h); this.mbRunner -= x; mbcN += x; }
      if (mcN < 1e-8) { mcN = 1e-8; this.stats.floors++; }
      if (pcN < 8000) { pcN = 8000; this.stats.floors++; }
      mbcN = t2Clamp(mbcN, 0, mcN);
      let TcN = pcN * VccN / (mcN * T2_RG);
      if (TcN < 220) { TcN = 220; pcN = mcN * T2_RG * TcN / VccN; } else if (TcN > 1500) { TcN = 1500; pcN = mcN * T2_RG * TcN / VccN; }
      // ── bookkeeping ──
      if (md > 0) { this.egtNum += md * T; this.egtDen += md; }
      // short-circuited fresh charge → unburned HC + O2 in the header (afterfire fuel; scHC = the pocketed, ignitable part)
      if (freshOut !== 0) { const afr = this.afr0; const f = freshOut * (this.fired ? this.scHCf : this.scHC); this.Fpipe = Math.max(0, this.Fpipe + f / (afr + 1)); this.Opipe = Math.max(0, this.Opipe + f * 0.23 * afr / (afr + 1)); }
      if (mt > 0) { this.mDel += mt * h; this.mDelFresh += mt * h * (1 - xbcc); }
      if (mi > 0) this.mInCyc += mi * h;
      this.work += p * dV; this.workCC += pc * dVc;
      if (p > this.pmaxC) { this.pmaxC = p; this.thpC = d < 180 ? d : d - 360; }
      if (pcN > this.pcMax) this.pcMax = pcN; if (pcN < this.pcMin) this.pcMin = pcN;
      this.p = pN; this.T = TN; this.m = mN; this.mb = mbN; this.V = VN;
      this.pc = pcN; this.Tc = TcN; this.mc = mcN; this.mbc = mbcN; this.Vcc = VccN;
      mdExSum += md; miSum += mi;
      d = dB; thS += dthS;
    }
    const mdEx = mdExSum / kS, mi = miSum / kS;
    this.mdExMean += (mdEx - this.mdExMean) * 2e-4;
    this._pipes2(fs, dt, ph, X, I, mdEx, mi, jnSum, pjF, pjR, pjL);
    this._crankAndSound(c, ph, deg, p0 - pc0, X, mdEx, mi);
    return 0;
  }

  _pipes2(fs, dt, ph, X, I, mdEx, mi, jnSum, pjF, pjR, pjL) {
    const nzT = this.nzT, rng = this.nrng, NS = this.t2s, kS = this.kSub;
    let z;
    const s0 = this.exS0, pm = X.bo[s0], Zx = X.Z[s0], rhoX = X.rho[s0];
    const si = this.inS0, pmi = I.bo[si], Zi = I.Z[si], rhoI = I.rho[si];
    // ── exhaust network ──
    // C2: unit-RMS band noise at the level-weighted Strouhal centre of this sample's sub-steps
    z = NS[T2_S_PJ]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_PJ] = z;
    const pjN = this._svfBN(0, nzT[(z >>> 14) & T2_NZM], jnSum > 0 ? pjF / jnSum : 4000);
    const uj2 = this._tke(0, jnSum / kS, jnSum > 0 ? Math.max(T2_KLMIN, this.pjLk * pjL / kS) : 0.02);
    const jnP = this.kPJ * uj2 * (pjR / kS) * ph.noiseGain * pjN;
    X.fin0[X.pBr[0]] = pm + Zx * (mdEx / rhoX) + jnP;
    this.portPEx = X.fin0[X.pBr[0]] + pm;
    I.fin0[I.pBr[0]] = pmi - Zi * (mi / rhoI);
    this.portPIn = I.fin0[I.pBr[0]] + pmi;
    this.miAcc += mi > 0 ? mi : 0; this.pinAcc += this.portPIn;
    // afterfire (model.js): one pop source at the header's pop junction
    let popQ = 0;
    if (this.popE > 0) {
      const dE = Math.min(this.popE, this.popE * dt / 0.0006 + 1e-3);
      this.popE -= dE; popQ = (0.3 / (1.3 * T2_PATM)) * dE / dt * ph.popScale;
      if (this.popE < 1e-3) this.popE = 0;
    } else {
      const burnable = Math.min(this.Fpipe, this.Opipe / (T2_AFRST * 0.23));
      const conc = burnable * (1 + T2_AFRST) / this.mHdr;
      const Tmix = this.Tig - Math.min(1, conc * 1.6) * (this.Tig - 350);
      const hot = t2Clamp((Tmix - 640) / 220, 0, 1);
      if (conc > 0.05 && hot > 0) {
        const rate = 300 * (conc - 0.05) * hot * hot + this.popRate;
        if (rng.next() < rate * dt) {
          const b = burnable * (0.4 + 0.55 * rng.next());
          this.popE = b * T2_LHV * 0.8; this.Fpipe -= b; this.Opipe -= b * T2_AFRST * 0.23;
          this.stats.afterfires++; this.flags |= 4; this.popRate = 0; this.excBlock += 0.005;
        }
      } else if (this.popRate > 0 && burnable > 1e-9) {
        const b = burnable; this.popE = b * T2_LHV * 0.8; this.Fpipe -= b; this.Opipe -= b * T2_AFRST * 0.23; this.popRate = 0; this.stats.afterfires++; this.flags |= 4;
      }
    }
    const pj = X.popJ[X.pBr[0]]; if (pj >= 0) X.popQ[X.pBr[0]] = popQ;
    const wOld = X.w;
    X.nodes(fs); X.scatter(fs);
    // C3: jet self-noise at the screens / orifices, a dipole pair written into the lines just scattered (+p/2 downstream,
    // −p/2 upstream of the junction); the 'low' tier skips them (REALISM-OVERHAUL §3.6)
    const nJn = this.quality === 'high' ? this.nJn : 0;
    for (let q = 0; q < nJn; q++) {
      const j = this.jnJ[q], js = this.jnS[q], uh = Math.abs(js < 0 ? X.jq[j] : (X.fo[js] - X.bi[js]) * X.Y[js]) / this.jnA[q];
      z = NS[T2_S_JN]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_JN] = z;
      const bn = this._svfBN(1 + q, nzT[(z >>> 14) & T2_NZM], T2_ST * uh / this.jnD[q]);
      const pd = 0.5 * this.kPD * this.jnG[q] * X.rho[j + 1] * this._tke(1 + q, uh, this.jnL[q]) * ph.noiseGain * bn;
      if (pd !== 0) { X.lf[X.lOff[j + 1] + (wOld & X.lMask[j + 1])] += pd; X.lb[X.lOff[j] + (wOld & X.lMask[j])] -= pd; }
    }
    let radEx0 = 0, radEx1 = 0;
    for (let o = 0; o < X.nO; o++) {
      const r = X.rad[o];
      let u = X.uOut[o] > 0 ? Math.min(X.uOut[o], 320) : 0;
      if (this.nExOldG > 0) { const Go = this.exGOld, oo = o < Go.nO ? o : 0; u = u * this.fadeNew + (Go.uOut[oo] > 0 ? Math.min(Go.uOut[oo], 320) : 0) * this.fadeOld; }
      // C4 outlet jet: Lighthill amplitude ∝ U⁴·D, Strouhal band f_c = St·u/D; U is the turbulence-state velocity u_e (TKE
      // slots 4–5, L = 2·D_out like the other jets, realism-fix-1): with the instantaneous u⁴ every refire spike after a run
      // of skipped / floated sparks was an HF burst through an open outlet (survey slowsweep / snapshut on the straight pipes)
      const Do = 2 * X.outR[o], ue2 = this._tke(4 + (o & 1), u, Math.max(T2_KLMIN, 2 * Do)), ue = Math.sqrt(ue2);
      const jet = this.kOJ * ue2 * ue2 * Do * ph.noiseGain;
      z = NS[T2_S_TAIL]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_TAIL] = z;
      const tn = jet * this._svfBN(4 + (o & 1), nzT[(z >>> 14) & T2_NZM], T2_ST * (ue > 5 ? ue : 5) / Do);
      if (X.oSrc[o] === 1) radEx1 += r * this.fadeNew + tn; else radEx0 += r * this.fadeNew + tn;
      if (o === 0) this.tnLast = tn;
    }
    if (this.nExOldG > 0) {
      const Go = this.exGOld; Go.read();
      this._ghostFlow(Go, this.mdOld); this.mdOld = this._pf;
      const s0o = Go.b0[Go.pBr[0]]; Go.fin0[Go.pBr[0]] = Go.bo[s0o] + Go.Z[s0o] * (this.mdOld / Go.rho[s0o]);
      Go.nodes(fs); Go.scatter(fs);
      let ro = 0; for (let o = 0; o < Go.nO; o++) ro += Go.rad[o];
      radEx0 += ro * this.fadeOld;
      this.fadeOld -= dt / 0.12; if (this.fadeOld <= 0) { this.fadeOld = 0; this.nExOldG = 0; }
    }
    if (this.nExNextG > 0) {
      const Gn = this.exGNext; Gn.read();
      this._ghostFlow(Gn, this.mdNext); this.mdNext = this._pf;
      const s0n = Gn.b0[Gn.pBr[0]]; Gn.fin0[Gn.pBr[0]] = Gn.bo[s0n] + Gn.Z[s0n] * (this.mdNext / Gn.rho[s0n]);
      Gn.nodes(fs); Gn.scatter(fs);
      this.nextT -= dt; if (this.nextT <= 0) this._promoteNext();
    }
    if (this.fadeNew < 1) this.fadeNew = Math.min(1, this.fadeNew + dt / 0.12);
    // ── intake network: crankcase "honk" + carb hiss ──
    I.nodes(fs); I.scatter(fs);
    let radIn = 0; for (let o = 0; o < I.nO; o++) radIn += I.rad[o];
    const ut = Math.min(300, Math.abs(I.jq[this.thrJ]) / Math.max(1e-7, I.jK[this.thrJ]));
    z = NS[T2_S_HISS]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_HISS] = z;
    const hiss = 4.5e-6 * ut * ut * this.hissGain * ph.noiseGain * this.hissBP.run(nzT[(z >>> 14) & T2_NZM]);
    const out = this.pipeOut;
    out[0] = radEx0; out[1] = radEx1; out[2] = radIn; out[3] = hiss;
  }

  _crankAndSound(c, ph, deg, dp, X, mdEx, mi) {
    const fs = this.fs, dt = this.dt, w = this.w, rpm = w * 60 / T2_TAU;
    const dth = w * dt, thN = this.th + dth;
    let degN = (thN % T2_TAU) * T2_R2D; if (degN < 0) degN += 360;
    const out = this.pipeOut, radEx0 = out[0], radEx1 = out[1], radIn = out[2], hiss = out[3];
    const RES = T2_RES, NS = this.t2s, nzT = this.nzT;
    let z;
    // ── crank dynamics: gas torque (p − p_cc)·dV/dθ (the crankcase pushes on the piston underside) ──
    const xx = deg * RES, ix = xx | 0, fx = xx - ix;
    const dVdth = this.dVt[ix] + (this.dVt[ix + 1] - this.dVt[ix]) * fx;
    const acc = this.accT[ix] + (this.accT[ix + 1] - this.accT[ix]) * fx;
    const Tgas = dp * dVdth;
    const Tin = -this.mRec * w * w * acc * dVdth / this.Ap;
    const Sp = 2 * this.S * Math.abs(rpm) / 60;
    const fmep = (this.fmep0 + this.fmepA * Sp + this.fmepB * Sp * Sp) * 1e5;
    const sgn = w > 0 ? Math.min(1, w / 4) : Math.max(-1, w / 4);
    // + accessory drag (realism-fix-1): cooling-fan pumping power ∝ n³ and oil churning of the primary gears / clutch basket,
    // lumped as T = T_acc,6k·(n/6000)² (cal.accDrag6k, Nm at 6000 rpm; fan.drag6k for a fan-cooled engine) [EST]
    const wr = w * (1 / 628.3), Tfric = (fmep * this.Vd / T2_TAU + this.tAcc * wr * wr) * sgn;
    let Tstart = 0;
    if (this.starterOn) { const ws = 120, Ts = 6; Tstart = Ts * Math.max(0, 1 - w / ws); this.starterAmp += (Tstart / Ts - this.starterAmp) * 0.002; } else this.starterAmp *= 0.9995;
    if (this.kickT >= 0 && this.kickT < 0.32 && this.kickRot < 3 * T2_TAU) { Tstart += this.kickTq * Math.sin(Math.PI * Math.min(1, this.kickT / 0.32)); this.kickRot += Math.max(0, dth); }
    const auto = this.autoDrive && this.mode === 'free' && c.gear > 0;
    const Jc = this.J * ph.flywheel, Jv = auto ? 0 : (c.extraInertia > 0 ? c.extraInertia : this.autoJ) * c.clutch;
    const Jeff = Jc + Jv;
    // compliant driveline (realism-fix-1) while a gear is engaged and the clutch is home; otherwise the rigid sum as before
    const comp = this.dlOn > 0 && Jv > 4 * Jc && c.clutch >= 0.98 && c.gear > 0;
    if (comp && !this.dlAct) { this.dlAct = true; this.wv = w; this.dlPhi = 0; } else if (!comp) this.dlAct = false;
    let Tload = 0, Tpll = 0;
    if (auto) { z = NS[T2_S_JUD]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_JUD] = z; Tload = this._autoStep(w, dt, nzT[(z >>> 14) & T2_NZM]); }
    else if (this.mode === 'free') Tload = c.loadTorque * c.clutch * (w > 0 ? 1 : 0);
    else {
      // PLL on the exact one-revolution mean speed (360 bins): a 2T fires every revolution (§12.6)
      const wt = c.rpm * T2_TAU / 60 * (1 + this.dlEps);
      this.wTargetS += (wt - this.wTargetS) * 0.0015;
      const bin = deg | 0;
      if (bin !== this.binPrev2) {
        let b = this.binPrev2 < 0 ? bin : (this.binPrev2 + 1) % 360, guard = 0;
        while (guard++ < 360) { this.wSum2 += w - this.wBins2[b]; this.wBins2[b] = w; if (b === bin) break; b = (b + 1) % 360; }
        this.binPrev2 = bin;
      }
      // with the compliant driveline the PLL holds the VEHICLE side (the sim's road speed), the crank swings on the spring
      const wMean = comp ? this.wv : w > 40 ? this.wSum2 / 360 : w;
      const active = wt > 25 || (c.running && wt > 5);
      if (active) {
        const tp = t2Clamp(1.3 * T2_TAU / Math.max(wt, 30), 0.03, 0.15);
        const e = wt - wMean;
        this.Ipll = t2Clamp(this.Ipll + e / (tp * tp * 3) * dt, -8000, 8000);
        const ff = (this.wTargetS - this.wTargetPrev) * fs; this.wTargetPrev = this.wTargetS;
        Tpll = t2Clamp(Jeff * (e / tp + this.Ipll + t2Clamp(ff, -3000, 3000)), -80, 80);
      } else this.Ipll *= 0.999;
    }
    this.wMean = this.mode === 'free' ? this.wMean + (w - this.wMean) * (dt / 0.08) : this.wSum2 / 360;
    let wN;
    if (comp) {
      // crank (Jc) ⇄ torsional spring k, damper c_d ⇄ vehicle (Jv, reflected); k = ω_t²·J_m, c_d = 2ζ·√(k·J_m), J_m = JcJv/(Jc+Jv)
      const Jm = Jc * Jv / (Jc + Jv), om = T2_TAU * T2_DL_FT, k = om * om * Jm, cdp = 2 * T2_DL_ZETA * om * Jm;
      const Ts = k * this.dlPhi + cdp * (w - this.wv);
      wN = w + (Tgas + Tin - Tfric + Tstart - Ts) / Jc * dt;
      this.wv += (Ts - Tload + Tpll) / Jv * dt;
      this.dlPhi += (w - this.wv) * dt;
    } else wN = w + (Tgas + Tin - Tfric - Tload + Tstart + Tpll) / Jeff * dt;
    if (wN < 0) wN *= 0.9;
    if (!this.starterOn && this.kickT < 0 && Math.abs(wN) < 2 && (this.mode === 'free' ? true : c.rpm < 50) && !this.burning) {
      if (Math.abs(Tgas) < 3) { wN = 0; this.stopped = true; }
    } else if (Math.abs(wN) > 2) this.stopped = false;
    this.Tgas = Tgas; this.Tnet = Tgas + Tin - Tfric;
    this.TnetMean += (Tgas - Tfric - this.TnetMean) * (dt / 0.3);
    this.w = wN; this.th = thN;
    // ── cycle events (360° space) ──
    const mv = dth > 0, wrapped = mv && degN < deg;
    const adv = this.advNow, aS = adv > 0 ? 360 - adv : -adv;
    if (this._x(deg, degN, wrapped, dth, aS)) { this.limitCutNow = this.limitCut; this._spark(rpm); }
    const G = this.geo2;
    const xEC = this._x(deg, degN, wrapped, dth, G.exClose), xEO = this._x(deg, degN, wrapped, dth, G.exOpen);
    if (xEC) { this.trapM = this.m; this.trapPi = 1 - this.mb / Math.max(this.m, 1e-12); this.trapFresh = this.m - this.mb; }
    if (xEO) {
      if (this.fired) this.igK = 1;
      this.Fpipe += Math.max(0, this.mFuelUnb); this.Opipe += Math.max(0, this.mAirEx) * 0.23; this.mFuelUnb = 0; this.mAirEx = 0;
      // quiet afterburn: the blow-down slug of a cycle that FIRED sweeps the header at ≈ 1300 K and oxidises part of the stored
      // HC / O2 pocket without a pressure pulse, so a steadily firing engine never builds an explosive pocket (a piped kit
      // otherwise popped 5–13 times a second all through a WOT sweep: its short header holds little gas). Misfire strings and
      // the weak firing cycles on the overrun barely do it → the overrun crackle stays. CAL [EST: 0–80 % per cycle, 700–1000 K]
      // the slug scales with the trapped charge (charging efficiency of the last revolution: ≈ 0.4–0.6 at WOT, < 0.12 closed)
      if (this.fired) { const ab = t2Clamp((this.Tport - 700) / 300, 0, 0.8) * t2Clamp((this.stats.ce - 0.12) / 0.2, 0, 1); this.Fpipe *= 1 - ab; this.Opipe *= 1 - ab; }
    }
    if (wrapped) this._cycleEnd2(rpm);
    // 720° viz window
    let d7N = (thN % (2 * T2_TAU)) * T2_R2D; if (d7N < 0) d7N += 720;
    if (mv && d7N < this.prevDeg) this._vizCycle();
    this.prevDeg = d7N;
    // ── mechanical (no valve train): ring-over-port ticks, piston slap, combustion roughness, reed clicks, fan, gears ──
    const wa = Math.abs(w), mk = this.mechK;
    // ring over a port edge: 0.15 ms contact pulse, σ_ln 0.3 amplitude jitter (A4; was a one-sample delta)
    if (xEO || xEC || this._x(deg, degN, wrapped, dth, G.trOpen) || this._x(deg, degN, wrapped, dth, G.trClose)) this._pulse(this.ringH, this.portTick * wa * mk * Math.exp(T2_TICK_SIG * this._t2g() - 0.045), this.tickTau, 0);
    {
      // piston slap (A3): side-force reversal → impact after the tilt angle (6° ± 3° secondary-motion jitter) as a half-sine
      // contact pulse of the same impulse (area) as the old delta, duration τ_c = τ₀·(δ/δ₀)^½·(v₀/v)^⅕ (0.3–1.2 ms),
      // log-normal impact energy, sometimes a weaker second contact
      const Fax = dp * this.Ap - this.mRec * w * w * acc;
      const dF = Math.abs(Fax - this.faxPrev); this.faxPrev = Fax; this.dFn = dF; this.dFm += (dF - this.dFm) * 4e-4;
      const Fs = Fax * (this.slapT[ix] + (this.slapT[ix + 1] - this.slapT[ix]) * fx);
      const sg = Fs > 0 ? 1 : -1;
      if (sg !== this.slapSg) { this.slapSg = sg; this.slapArm = t2Clamp(6 + T2_SLAP_JIT * this._t2g(), 0.5, 15) * T2_DEG; }
      if (this.slapArm > 0) {
        this.slapArm -= dth;
        if (this.slapArm <= 0) {
          const v = Math.sqrt(2 * Math.abs(Fs) * this.slapClear / (0.7 * this.mRec));
          const A = T2I.kSlap * mk * v * Math.exp(0.5 * (T2_SLAP_SIGE * this._t2g() - 0.5 * T2_SLAP_SIGE * T2_SLAP_SIGE));
          const tau = t2Clamp(this.slapTau0 * Math.sqrt(this.slapClear / T2_SLAP_D0) * Math.pow(T2_SLAP_V0 / Math.max(v, 0.02), 0.2), 0.5 * this.slapTau0, 2 * this.slapTau0);
          this._pulse(this.ringB, A, tau, 0);
          if (this._t2u() < T2_SLAP_P2) this._pulse(this.ringB, A * (0.3 + 0.2 * this._t2u()), tau, 0.5e-3 + 1e-3 * this._t2u());
        }
      }
    }
    const dpS = this.p - this.pPrev; const d2 = dpS - this.dpPrev; this.dpPrev = dpS; this.pPrev = this.p;
    const rough = this.combHP.run(d2) * T2I.K_ROUGH * mk;
    z = NS[T2_S_MECH]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_MECH] = z;
    const noise = nzT[(z >>> 14) & T2_NZM];
    // knock (A8): the end-gas burn drives the (1,0) cavity mode through a 0.1 ms raised cosine (random sign / amplitude as
    // the old noise-scaled delta, normalised at the mode frequency)
    if (this.excKnock !== 0) {
      const n = this.knockN, A = this.excKnock * (2 * this._t2u() - 1) / this.knockHm, rk = this.ringK;
      let wk = this.ringW;
      for (let k2 = 0; k2 < n; k2++) { rk[wk] += A * (n === 1 ? 1 : (1 - Math.cos(T2_TAU * (k2 + 0.5) / n)) / n); wk = (wk + 1) & T2_RM; }
      this.excKnock = 0;
    }
    const rW = this.ringW, cB = this.ringB[rW], cH = this.ringH[rW], cK = this.ringK[rW], cD = this.ringD[rW];
    this.ringB[rW] = 0; this.ringH[rW] = 0; this.ringK[rW] = 0; this.ringD[rW] = 0; this.ringW = (rW + 1) & T2_RM;
    const K = T2I.MECH, lv = this.lvl;
    const head = K.head * this.head.run(this.excHead * (1 + 0.5 * noise) + cH); this.excHead = 0;
    const block = K.block * (this.block.run(this.excBlock + rough + cB) + this.brgB.run(cD - this.cD2)); this.excBlock = 0;
    this.cD2 = this.cD1; this.cD1 = cD;
    const lever = K.lever * this.lever.run(this.excLever); this.excLever = 0;
    const thump = K.thump * this.thump.run(this.excThump); this.excThump = 0;
    const knock = 0.6 * this.knockB.run(cK);
    const clutch = this.excClutch !== 0 || this.autoDrive ? K.clutch * this.clutchB.run(this.excClutch) : 0; this.excClutch = 0;
    const crankHz = wa / T2_TAU;
    this.whPh += crankHz * this.whO1 * dt; if (this.whPh > 1) this.whPh -= 1;
    this.whPh2 += crankHz * this.whO2 * dt; if (this.whPh2 > 1) this.whPh2 -= 1;
    // C5 gear transmission error: ≈ 5 Hz low-passed stream (normalised to unit RMS) + once-per-revolution runout
    z = NS[T2_S_TE]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_TE] = z;
    const teIn = nzT[(z >>> 14) & T2_NZM]; this.teLp += (teIn - this.teLp) * this.teA;
    const teN = this.teLp * 1.732 * Math.sqrt((2 - this.teA) / this.teA);
    this.whS1 += (this.whA1 - this.whS1) * 0.004; this.whS2 += (this.whA2 - this.whS2) * 0.004;
    const whine = (1 + T2_TE_AM * teN + T2_TE_RUN * t2Sin(degN / 360)) * (this.whS1 * (t2Sin(this.whPh) + this.whH1 * t2Sin(2 * this.whPh + 0.11)) + this.whS2 * (t2Sin(this.whPh2) + this.whH2 * t2Sin(2 * this.whPh2 + 0.3)));
    // C5 bearing rattle: Poisson impacts (own stream), 0.15 ms contact pulses into the crankcase bank
    z = NS[T2_S_BRG]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_BRG] = z;
    // rate (realism-fix-1): the rolling elements / cages rattle when the bearing load changes (gas force rise after the spark,
    // inertia reversal at TDC / BDC): λ = λ̄·(0.35 + 0.65·|dF/dt| / ⟨|dF/dt|⟩) (mean rate unchanged), so the rattle comes
    // in the cycle's load events instead of as a steady hiss (in-cycle 1–3 kHz energy gap 1.4–2 dB vs 4.7 real)
    const brgP = this.brgThr * (0.35 + 0.65 * (this.dFm > 0 ? Math.min(6, this.dFn / this.dFm) : 1));
    if ((z >>> 0) < brgP) this._pulse(this.ringD, T2_BRG_K * this.brgK * T2I.kSlap * mk * this.brgF * Math.exp(T2_BRG_SIG * this._t2gs(T2_S_BRG) - 0.5 * T2_BRG_SIG * T2_BRG_SIG), T2_BRG_TAU, 0);
    // cooling fan (APN / Colibri / 14, §10): blade-pass tone (rpm-locked phase, ±5 % AM, level ∝ N²) + broadband
    // turbulence-ingestion noise ∝ N^2.75 on its own stream (C5 / C9)
    let fan = 0;
    if (this.fanBlades > 0) {
      this.fanPh += crankHz * this.fanBlades * dt; if (this.fanPh > 1) this.fanPh -= 1;
      const fk = this.fanK * (rpm / 5000) * (rpm / 5000);
      z = NS[T2_S_FAN]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_FAN] = z;
      const fnz = nzT[(z >>> 14) & T2_NZM]; this.fanLp += (fnz - this.fanLp) * this.teA * 4;
      fan = fk * (1 + T2_FAN_AM * this.fanLp * 20) * (t2Sin(this.fanPh) + 0.35 * t2Sin(2 * this.fanPh)) + this.fanBB * this._svfBN(6, fnz, this.fanFc);
    }
    const ring = this.coolRing * 0.6 + 0.4;
    const mech = (head + block) * ring + whine + lever + thump + knock + fan + clutch;
    let st = 0;
    if (this.starterAmp > 0.002) { const mHz = Math.max(0, w) / T2_TAU * 14; this.stPh += mHz * dt; if (this.stPh > 1) this.stPh -= 1; st = K.starter * 0.3 * this.starterAmp * ((this.stPh * 2 - 1) * 0.5 + 0.2 * noise); }
    let sfx = K.sfx * (0.3 * this.misc.run(noise) + 0.5 * this.burst.run(noise) + 0.3 * this.skid.run(noise));
    if (this.hornT > 0) { this.hornT--; this.hornPh += 420 * dt; if (this.hornPh > 1) this.hornPh -= 1; sfx += K.horn * 0.5 * (this.hornPh < 0.5 ? 1 : -1) * Math.min(1, this.hornT / 400); }
    // shell ring (thin sheet chamber / can): dp/dt of the belly / can gas
    const pin = X.fo[this.shellSeg];
    const shell = this.nShell > 0 ? K.shell * this.shellGain * this.shellB.run(this.fadeNew * (pin - this.shellPrev - this.shellDP)) : 0;
    // the sheet radiates its ACCELERATION: second difference of the gas pressure, normalised at each mode (with the first
    // difference alone the stiffness-controlled part below the modes leaked out and cancelled the outlet at 0.3–0.4 kHz)
    this.shellDP = pin - this.shellPrev; this.shellPrev = pin;
    lv[0] += head * head; lv[1] += block * block; lv[3] += lever * lever; lv[4] += thump * thump; lv[5] += whine * whine; lv[8] += sfx * sfx; lv[9] += shell * shell; lv[10] += hiss * hiss;
    lv[11] += this.tnLast * this.tnLast; lv[12] += radEx0 * radEx0; lv[13] += radIn * radIn; lv[14] += knock * knock; lv[15] += fan * fan; lv[2] += clutch * clutch; this.lvlN++;
    this.radExSum = radEx0 + radEx1;
    // ── sources → listener ──
    const sEx0 = radEx0 + shell, sEx1 = radEx1 + shell;
    let sIn = (radIn + hiss) * this.mouthGain, sEng = mech * ph.mechGain + st + sfx;
    if (this.tailOn > 0) { // after configure() on a running engine: the jump from the last old to the first new sample decays
      if (this.tailOn === 2) { this.inTail -= sIn; this.engTail -= sEng; this.tailOn = 1; }
      sIn += this.inTail; sEng += this.engTail; this.inTail *= this.tailK; this.engTail *= this.tailK;
      if (Math.abs(this.engTail) + Math.abs(this.inTail) < 1e-7) this.tailOn = 0;
    }
    this._listen2(c, sEx0, sEx1, sIn, sEng);
    this.sampleIndex++; this.time += dt;
    { const xv = degN * RES, iv = xv | 0, fv = xv - iv, yE = this.yExT, yI = this.yInT; this.Lex = yE[iv] + (yE[iv + 1] - yE[iv]) * fv; this.Lin = yI[iv] + (yI[iv + 1] - yI[iv]) * fv; }
    if (this.vizOn) this._viz(d7N, this.p, this.T, this.V, mdEx, mi);
  }

  _listen2(c, sEx0, sEx1, sIn, sEng) {
    const NS = this.t2s, nzT = this.nzT;
    let z;
    const dl = this.dl, wI = this.dlW;
    dl[0][wI] = this.nEx > 1 ? sEx0 : sEx0 + sEx1; dl[1][wI] = this.nEx > 1 ? sEx1 : 0; dl[2][wI] = sIn; dl[3][wI] = sEng;
    let L = 0, R = 0, gdL = 0, gdR = 0; const la = this.lA;
    for (let s = 0; s < T2_NSRC; s++) {
      if (s === 1 && this.nEx < 2) continue;
      const buf = dl[s];
      for (let e = 0; e < 2; e++) {
        const idx = s * 2 + e;
        let pos = wI - this.lDel[idx]; if (pos < 0) pos += T2_DLEN;
        const i0 = pos | 0, fr = pos - i0, i1 = i0 + 1 === T2_DLEN ? 0 : i0 + 1;
        const x = buf[i0] + (buf[i1] - buf[i0]) * fr;
        this.lLp[idx] += la * (x - this.lLp[idx]);
        const sh = this.lShade[idx];
        let y = this.lGain[idx] * ((1 - sh) * x + sh * this.lLp[idx]);
        // C7 ground image (own delay, reflection loss one-pole)
        const gG = this.lGainG[idx];
        if (gG !== 0) {
          if (this.gFirOn) {
            // finite-impedance ground: Q(f) FIR over the source's delay line
            const h = this.gFir, o = idx * T2_GF_N; let pb = wI - this.gFirB[idx]; if (pb < 0) pb += T2_DLEN;
            let acc = 0;
            if (pb >= T2_GF_N - 1) for (let k = 0; k < T2_GF_N; k++) acc += h[o + k] * buf[pb - k];
            else for (let k = 0; k < T2_GF_N; k++) { let q = pb - k; if (q < 0) q += T2_DLEN; acc += h[o + k] * buf[q]; }
            this.lLpG[idx] = acc;
          } else {
            let pg = wI - this.lDelG[idx]; if (pg < 0) pg += T2_DLEN;
            const g0 = pg | 0, gf = pg - g0, g1 = g0 + 1 === T2_DLEN ? 0 : g0 + 1;
            this.lLpG[idx] += this.gA * (buf[g0] + (buf[g1] - buf[g0]) * gf - this.lLpG[idx]);
          }
          // coherent part (interferes with the direct path: two one-poles, read ahead by their group delay) + incoherent
          // rest (→ the ear's diffuser below)
          const ca = this.lCA[idx];
          this.lLpC[idx] += ca * (this.lLpG[idx] - this.lLpC[idx]);
          this.lLpC2[idx] += ca * (this.lLpC[idx] - this.lLpC2[idx]);
          y += gG * this.lLpC2[idx];
          if (e === 0) gdL += gG * (this.lLpG[idx] - this.lLpC2[idx]); else gdR += gG * (this.lLpG[idx] - this.lLpC2[idx]);
        }
        if (e === 0) L += y; else R += y;
      }
    }
    // facade images (realism-fix-2): the mono emission through 4 time-varying delays
    if (this.facOn) {
      const em = this.em; em[wI] = sEx0 + sEx1 + sIn + sEng;
      for (let k = 0; k < 4; k++) {
        const d = this.facD[k] += this.facDd[k], g = this.facG[k] += this.facGd[k];
        let pf = wI - d; if (pf < 0) pf += T2_DLEN;
        const i0 = pf | 0, fr = pf - i0, i1 = i0 + 1 === T2_DLEN ? 0 : i0 + 1;
        const x = g * (em[i0] + (em[i1] - em[i0]) * fr);
        if ((k & 1) === 0) L += x; else R += x;
      }
    }
    // incoherent ground image: 3 Schroeder all-passes per ear (1.7–4.3 ms, g 0.5; flat magnitude, different per ear)
    {
      const A = this.gAp, D = this.gApD, w = this.gApW, M = T2_GND_APLEN - 1, g = T2_GND_APG;
      for (let e = 0; e < 2; e++) {
        let x = e === 0 ? gdL : gdR;
        for (let k = 0; k < T2_GND_APN; k++) {
          const o = (e * T2_GND_APN + k) * T2_GND_APLEN, vd = A[o + ((w - D[e * T2_GND_APN + k]) & M)], v = x + g * vd;
          A[o + w] = v; x = vd - g * v;
        }
        if (e === 0) L += x; else R += x;
      }
      this.gApW = (w + 1) & M;
    }
    this.dlW = wI + 1 === T2_DLEN ? 0 : wI + 1;
    if (this.airA < 1) { const aa = this.airA; this.airL += aa * (L - this.airL); this.airR += aa * (R - this.airR); this.airL2 += aa * (this.airL - this.airL2); this.airR2 += aa * (this.airR - this.airR2); L = this.airL2; R = this.airR2; }
    // C7 early reflections: 4-line Hadamard FDN on the mono mix, different output signs per ear
    if (this.fdnWet > 0 && this.quality === 'high') {
      const F = this.fdn, fw = this.fdnW, D = this.fdnD, Gf = this.fdnG, Lp = this.fdnLp, fa = this.fdnA;
      const y0 = F[((fw - D[0]) & T2_FDN_M)], y1 = F[T2_FDN_LEN + ((fw - D[1]) & T2_FDN_M)], y2 = F[2 * T2_FDN_LEN + ((fw - D[2]) & T2_FDN_M)], y3 = F[3 * T2_FDN_LEN + ((fw - D[3]) & T2_FDN_M)];
      Lp[0] += fa * (y0 - Lp[0]); Lp[1] += fa * (y1 - Lp[1]); Lp[2] += fa * (y2 - Lp[2]); Lp[3] += fa * (y3 - Lp[3]);
      const a0 = Lp[0] * Gf[0], a1 = Lp[1] * Gf[1], a2 = Lp[2] * Gf[2], a3 = Lp[3] * Gf[3], xin = 0.5 * (L + R);
      F[fw] = xin + 0.5 * (a0 + a1 + a2 + a3); F[T2_FDN_LEN + fw] = xin + 0.5 * (a0 - a1 + a2 - a3);
      F[2 * T2_FDN_LEN + fw] = xin + 0.5 * (a0 + a1 - a2 - a3); F[3 * T2_FDN_LEN + fw] = xin + 0.5 * (a0 - a1 - a2 + a3);
      this.fdnW = (fw + 1) & T2_FDN_M;
      const wt = this.fdnWet;
      L += wt * (y0 - y1 + y2 - y3) * 0.5; R += wt * (y0 + y1 - y2 - y3) * 0.5;
    }
    if (this.lOnboard) { L += sEng * 1.5; R += sEng * 1.5; }
    if (this.lHelmet) { L = this.helmL.run(L) + 0.25 * L; R = this.helmR.run(R) + 0.25 * R; }
    if (c.speed > 0.5) {
      const wg = 0.00045 * c.speed * c.speed * (this.lHelmet ? 1.6 : 0.4);
      z = NS[T2_S_WL]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_WL] = z; L += wg * this.windL.run(nzT[(z >>> 14) & T2_NZM]);
      z = NS[T2_S_WR]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; NS[T2_S_WR] = z; R += wg * this.windR.run(nzT[(z >>> 14) & T2_NZM]);
    }
    L *= this.lFade; R *= this.lFade;
    this.dcL += this.dcA * (L - this.dcL); this.dcR += this.dcA * (R - this.dcR);
    L -= this.dcL; R -= this.dcR;
    const pmm = 0.5 * (L + R);
    this.splMs += pmm * pmm;
    this.aw1 = 0.9973 * this.aw1 + pmm - this.aw1x; this.aw1x = pmm;
    this.aw2 = 0.9860 * this.aw2 + this.aw1 - this.aw2x; this.aw2x = this.aw1;
    this.aw3 = 0.9081 * this.aw3 + this.aw2 - this.aw3x; this.aw3x = this.aw2;
    this.splA += this.aw3 * this.aw3 * 1.42; this.splN++;
    this.meanEx += sEx0 * sEx0; this.meanIn += sIn * sIn; this.meanMech += sEng * sEng;
    const Gm = MASTER_GAIN;
    this.oL = L * Gm; this.oR = R * Gm;
    const ap = Math.abs(this.oL) > Math.abs(this.oR) ? Math.abs(this.oL) : Math.abs(this.oR);
    if (ap > this.out.pmaxAbs) this.out.pmaxAbs = ap;
    if (ap >= 1) this.out.clip++;
  }

  _viz(deg, p, T, V, mdEx, mdIn) {
    const bin = deg | 0, cb = this.cycleBack, o = 16, X = this.exG, I = this.inG;
    if (bin !== this.vizBin) {
      this.vizBin = bin;
      cb[o + bin] = p; cb[o + 720 + bin] = mdEx; cb[o + 1440 + bin] = mdIn; cb[o + 2160 + bin] = this.portPEx; cb[o + 2880 + bin] = this.portPIn; cb[o + 3600 + bin] = T;
      if (this.strobeActive && bin >= this.strobeNextDeg) {
        const sb = this.strobe, stride = 8 + T2_NPTS * 2 + T2_NIPTS, base = 8 + this.strobeIdx * stride;
        sb[base] = deg; sb[base + 1] = p; sb[base + 2] = this.Lin; sb[base + 3] = this.Lex; sb[base + 4] = this.xb; sb[base + 5] = T; sb[base + 6] = V * 1e6; sb[base + 7] = this.sparkFlag;
        for (let pth = 0; pth < 2; pth++) { const r = pth < X.nR ? pth : 0; for (let kk = 0; kk < T2_NPTS; kk++) sb[base + 8 + pth * T2_NPTS + kk] = X.pAt(r, kk); }
        for (let kk = 0; kk < T2_NIPTS; kk++) sb[base + 8 + 2 * T2_NPTS + kk] = I.pAt(0, kk);
        this.strobeIdx++; this.strobeNextDeg += 6;
        if (this.strobeIdx >= T2_NSTROBE) { this.strobeActive = false; sb[0] = 3; sb[1] = T2_NSTROBE; sb[2] = T2_NPTS; sb[3] = T2_NIPTS; sb[4] = Math.min(2, X.nR); sb[5] = this.w * 60 / T2_TAU; this.strobeReady = true; }
      }
    }
    if (++this.frameCount >= this.frameEvery) {
      this.frameCount = 0;
      const f = this.frame, st = this.stats;
      f[0] = 1; f[1] = this.time; f[2] = (this.th % (4 * Math.PI) + 4 * Math.PI) % (4 * Math.PI); f[3] = Math.floor(this.th / (4 * Math.PI));
      f[4] = this.w; f[5] = p; f[6] = T; f[7] = V; f[8] = this.xb; f[9] = this.Lin; f[10] = this.Lex; f[11] = mdIn; f[12] = mdEx;
      f[13] = this.portPEx; f[14] = this.portPIn; f[15] = this.Tport; f[16] = st.imep; f[17] = st.pmax; f[18] = st.thpmax; f[19] = st.xr; f[20] = st.ve;
      f[21] = this.wMean * 60 / T2_TAU; f[22] = st.torque;
      const ms = this.splMs / Math.max(1, this.splN), ma = this.splA / Math.max(1, this.splN);
      f[23] = 10 * Math.log10(ms + 1e-12) + 93.98; f[24] = 10 * Math.log10(ma + 1e-12) + 93.98;
      this.splMs = 0; this.splA = 0; this.splN = 0;
      f[25] = this.flags; this.flags &= 3;
      f[26] = this.starterOn ? 1 : this.kickT >= 0 ? 2 : 0; f[27] = this.thrEff; f[28] = this.abyp * 1e6; f[29] = st.power / 1000;
      f[30] = this.out.pmaxAbs; this.out.pmaxAbs = 0; f[31] = Math.min(2, X.nR); f[32] = st.afterfires; f[33] = this.fadeNew; f[34] = this.sparkFlag;
      f[35] = 0; f[36] = this.limitCut ? 1 : 0; f[37] = this.stopped ? 1 : 0; f[38] = this.Fpipe * 1e6; f[39] = st.misfire;
      const nEx = this.meanEx, nIn = this.meanIn, nM = this.meanMech, tot = nEx + nIn + nM + 1e-20;
      f[40] = nEx / tot; f[41] = nIn / tot; f[42] = nM / tot; this.meanEx = this.meanIn = this.meanMech = 0;
      f[43] = this.mode === 'free' ? 1 : 0; f[44] = this.c.rpm;
      // two-stroke extras (46…63 free in the frame layout): 46 = 1 cylinder, 47 tier 0, 48 crankcase p, 49 reed lift mm,
      // 50 delivery ratio, 51 trapping eff., 52 scavenging eff., 53 knocks, 54 IMEP, 55 transfer height mm
      f[46] = 1; f[47] = 0; f[48] = this.pc; f[49] = this.reedY * 1000; f[50] = st.dr; f[51] = st.te; f[52] = st.se; f[53] = st.knocks; f[54] = st.imep;
      f[55] = this._tab2(this.yTrT, (this.th % T2_TAU + T2_TAU) % T2_TAU * T2_R2D);
      // automatic rolling road: 56 road speed km/h, 57/58 clutch 1/2 torque Nm (at the crank), 59/60 slip rpm, 61/62 capacity
      f[56] = this.adV * 3.6; f[57] = this.adT1; f[58] = this.adT2; f[59] = this.adS1 * 60 / T2_TAU; f[60] = this.adS2 * 60 / T2_TAU; f[61] = this.adC1; f[62] = this.adC2;
      const o2 = 64;
      for (let pth = 0; pth < 2; pth++) { const r = pth < X.nR ? pth : 0; for (let kk = 0; kk < T2_NPTS; kk++) f[o2 + pth * T2_NPTS + kk] = X.pAt(r, kk); }
      for (let kk = 0; kk < T2_NIPTS; kk++) f[o2 + 2 * T2_NPTS + kk] = I.pAt(0, kk);
      this.frameReady = true;
    }
  }

  describe() {
    const V = new Float32Array(720), Li = new Float32Array(720), Le = new Float32Array(720), Lt = new Float32Array(720);
    for (let d = 0; d < 720; d++) { const i = (d % 360) * T2_RES; V[d] = this.Vt[i]; Li[d] = this.yInT[i]; Le[d] = this.yExT[i]; Lt[d] = this.yTrT[i]; }
    const X = this.exG, G = this.geo2;
    return {
      nPts: T2_NPTS, nIPts: T2_NIPTS, nStrobe: T2_NSTROBE,
      Vd: this.Vd, Vc: this.Vc, bore: this.B, stroke: this.S, rod: this.E.rod / 1000,
      V, liftIn: Li, liftEx: Le, liftTr: Lt,
      exEvents: { evo: G.exOpen, evc: G.exClose, ivo: G.inType === 'piston' ? G.inOpen : 0, ivc: G.inType === 'piston' ? G.inClose : 0, tro: G.trOpen, trc: G.trClose },
      timing1mm: null, advance: this.adv,
      exhaust: [X.routeInfo(0), X.nR > 1 ? X.routeInfo(1) : null],
      intake: this.inG.routeInfo(0), nEx: Math.min(2, X.nR),
      exMeta: this.exMeta, inMeta: this.inMeta, listener: this.listener,
      cylinders: 1, firing: [0, 360], quality: 'high', graph: true, twoStroke: true, firingsPer720: 2,
      ports: { exOpen: G.exOpen, exClose: G.exClose, trOpen: G.trOpen, trClose: G.trClose, inOpen: G.inOpen, inClose: G.inClose, inType: G.inType, hEx: G.hEx, hTr: G.hTr, blowdown: G.blowdown, advance: G.advDeg, Vcc0: this.Vcc0 },
      network: { segments: X.nS, branches: X.nB, nodes: X.nN, ports: X.nP, outlets: X.nO, intakeSegments: this.inG.nS },
    };
  }
}

/** true for a two-stroke engine def (bikes.js `type: '2T'`, or the design note's `cycle: 2`) */
export function isTwoStroke(cfg) { const e = cfg && (cfg.engine || cfg); return !!(e && (e.type === '2T' || e.cycle === 2)); }
