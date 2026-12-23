// ─────────────────────────────────────────────────────────────────────────────
// Physical single-cylinder engine + exhaust/intake acoustics — simulation core.
// Design: research/sounds/SYNTH-DESIGN.md. Pure JS, NO imports: loaded as an ES module by the
// AudioWorklet (engine.worklet.js), by the main-thread fallback (index.js) and by Node
// (tools/engine-lab-render.mjs, tools/engine-lab-test.mjs).
//
// Everything runs at the audio rate (fs), one explicit step per sample:
//   crank ODE (θ, ω; gas + inertia + friction + load + starter torque; PLL to EngineSim.rpm in 'follow'
//   mode, free physics in 'free' mode)
//   → 0-D cylinder (first law, V(θ) slider-crank, compressible valve flow from lift curves built from the
//     manual's 1 mm timing, Wiebe burn with cycle-to-cycle variation, Woschni wall heat, residual tracking)
//   → valve ports coupled to 1-D waveguide ducts (exhaust: header/collector/muffler chain(s);
//     intake: runner/throttle orifice/boot/airbox/snorkel) solved by Newton on the port pressure
//   → Kelly-Lochbaum junctions, lumped orifices (throttle, inserts, disc stack), screens, compliances,
//     radiating open ends (far field p = ρ/(4πr)·dQ/dt)
//   → afterfire from unburned fuel + oxygen in a hot header, flow (jet) noise ∝ physical velocities,
//     event-driven mechanical noise (valve seating, slap, combustion roughness, primary whine, rattle)
//   → listener (delay, 1/r, shadow) → stereo in PASCAL × one fixed master gain (no leveller).
//
// Allocation-free in render(): all buffers are allocated in the constructor / configure().
// ─────────────────────────────────────────────────────────────────────────────

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const PATM = 101325;
const RG = 287;            // J/(kg K)
const TAMB = 293;
const LHV = 44e6;          // J/kg gasoline
const AFR_ST = 14.6;
const RHO_AIR = 1.2;
const C_AIR = 343;
const NZM = (1 << 18) - 1;
const CTRL = 32;           // control-rate sub-block
const MAXSEG = 16;
const CAP = 1024;          // delay-line capacity per segment (≥ 7 m of hot pipe at 48 kHz)
const NPTS = 96;           // pipe-visualisation points per exhaust path
const NIPTS = 32;          // intake visualisation points
const NSTROBE = 120;       // strobe snapshots per cycle (every 6°)
export const MASTER_GAIN = 0.05; // output units per pascal at the listener — the ONE loudness calibration constant (1.0 FS = 120 dB SPL)
export const BLOWBY_AREA = 0.6e-6; // m² effective ring-gap orifice
// mechanical/SFX layer gains (Pa at 1 m per unit modal excitation). CAL: head/block/cam were first set by ear to
// XR650L 3000 rpm no-load valvetrain ≈ 76, block ≈ 78 dB @1 m; raised ×2 (+6 dB) after the comparison with the close
// idle proxy recordings, which have 15–20 dB more energy at 0.5–4 kHz (re 60–200 Hz) than the model had
// (research/sounds/CALIBRATION.md; now ≈ 82 / 84 dB @1 m at 3000 rpm).
const MECH = { head: 0.0072, block: 7.0, clutch: 0.02, lever: 0.05, thump: 0.08, whine: 0.063, cam: 0.44, starter: 0.6, sfx: 0.6, horn: 0.4, shell: 6.3e-5 };
const K_ROUGH = 2.2e-6;
// valve-jet noise coefficient: √K_L·√(4/π) with Lighthill's free-jet constant K_L ≈ 3e-5 (acoustic efficiency ≈ 1e-4·M⁵)
const K_VJ = 0.006;
let K_RATTLE = 0.18; // neutral-rattle strike per √(rad/s²) (CAL against the close idle recordings, research/sounds/CALIBRATION.md)
// piston slap: block-mode excitation per m/s of skirt impact velocity. CAL (research/sounds/CALIBRATION.md §7): set so the
// 0.5–1 kHz band of the close idle recordings is met (±5 dB; 0.26–0.30 all fit, EST ±1 dB); with it the engine at 1 m is
// ≈ 84 dB(A) at idle and ≈ 92 dB(A) at 3000 rpm no load (XR650L, mechanical layers only). Impact velocity √(2·F_side·c/m_piston) from the side force at each thrust reversal.
let K_SLAP = 0.28;
const BLOCK_MODES = 32; // crankcase/barrel resonators (see _configureMech)
const SLAP_CLEAR = { air: 50e-6, 'air-oil': 40e-6, liquid: 30e-6 }; // skirt-to-bore running clearance (m), EST ±40 %
export function _calSet(k, v) { if (k === 'rattle') K_RATTLE = v; else if (k === 'slap') K_SLAP = v; } // calibration hook (tools/engine-lab.calibrate.mjs)
// friction mean effective pressure (Chen-Flynn form, bar): FMEP0 + 0.03·S̄p + 0.0016·S̄p² — includes balancer, cam, oil pump, alternator (CAL)
const FMEP0 = 0.95; // bar (CAL against specs.js torque)

// ── realism-core-4t (2026-12-18): the shared FOUR-STROKE realism core ────────────────────────────────────────────────
// Design: research/sounds/SYNTH-DESIGN.md §23. Results: research/sounds/CALIBRATION.md §22. Every term below is a
// per-engine cal field: engine.cal.rc = { <key>: value } overrides RC_DEFAULTS key by key (bikes.js). The two-stroke
// engine (twostroke.js) never reaches these code paths, so its renders stay byte-identical.
// Tags: [LIT] literature value, [EST] estimate (range in the comment), [CAL] fitted to the YouTube / CC recordings.
export const RC_DEFAULTS = {
  // (1) per-cycle stochastic combustion, per cylinder (SYNTH-DESIGN §23.1)
  kerSig: 0.1,      // σ (log) of the flame-kernel (0–10 % burn) duration at full load, high turbulence [LIT Heywood §9.4: 0.06–0.15;
                    //    four-stroke-life: mid-range; 0.06 left every loaded firing alike (cycle energy σ 0.12 dB, real 0.3–1.3)]
  kerLoad: 0.2,     // × (1 + kerLoad·(1 − ℓ)), ℓ = trapped fresh charge / WOT charge: low charge density and turbulence [EST 0–2; CAL: idle and load σ of the
                    //    recorded cycle energy differ far less than 0.8 gave]
  kerDil: 0.15,     // + kerDil·max(0, x_r − 0.08): residual-gas dilution slows and scatters the kernel [EST 0.1–1.5; CAL DR650SE
                    //    idle: 0.4 gave idle wobble 2.7–3.3 % (real 1.4–2.6), 0.15 gives 1.7–2.9 % with jitDet 2.5–3.2 % (real 2.7–5.3)]
  burnSig: 0.55,    // σ of the main (10–90 %) burn = burnSig × σ_kernel [LIT Heywood fig. 9-36: COV(main) ≈ ½ COV(kernel)]
  burnCorr: 0.6,    // correlation of the main-burn draw with the kernel draw [LIT 0.5–0.7]
  cycRho: -0.3,     // AR(1) memory of the draw from one cycle to the next: a weak cycle leaves unburnt charge that feeds the next
                    //    one [LIT prior-cycle anti-correlation −0.2 … −0.5, lean / diluted SI]; also cuts the slow hunting
  lamSig: 0.025,    // σ of the per-cycle λ (fuel actually delivered / mean) of a carburettor: wall film, droplets [EST 0.02–0.05]
  lamSigEfi: 0.012, // same for port injection (per-cycle injector scatter, film) [EST 0.005–0.02]
  lamRho: 0.3,      // AR(1) memory of the mixture draw (film / puddle dynamics span cycles) [EST 0.2–0.8; slow idle wander]
  ignSig: 0.3,      // spark-timing scatter, ° crank (CDI / ECU pickup jitter) [EST 0.2–0.5]
  heatSig: 0.04,    // σ (log) of the heat a cycle releases at a given mean charge: per-cycle trapped mass, stratification, quench;
                    //    follows the kernel draw (slow kernel → weaker cycle) [LIT COV(IMEP) 2–5 % part load, 1–2 % WOT]
  // four-stroke life (2026-12-23, research/sounds/FOUR-STROKE-LIFE.md): in follow mode the game's rpm is exact, so the crank was a
  // phase-locked oscillator. The target gets the slow wander of a hand on the grip and a real road, and the lock is
  // loose while the target is steady, so each cycle's combustion moves its own period.
  wanRpm: 0.007,    // σ of the slow relative speed wander of a steady follow target [CAL recordings: 1 s rpm σ 0.4–2 %]
  wanTau: 0.9,      // s, correlation time of the load disturbance behind it [EST 0.3–2]
  wanLoad: 0.07,    // σ of the matching relative throttle-area wander (rpm lags load, as on the road) [EST 0.05–0.15]
  regU: 30,         // m/s, velocity below which the silencer's own flow noise (dipole, ∝ u³: separated flow at perforations and
                    //    baffles) exceeds the free jet's quadrupole u⁴; both share the tail-pipe band [LIT regenerated noise, EST 30–150]
  hissA0: 150,      // mm², throttle area at which the intake hiss has its calibrated level; the source is the jet's turbulent area,
                    //    p_rms ∝ √A at a given velocity. 0 = the old law without area: a choked idle gap hissed like an open bore
  valveDeg: 1.2,    // °, lash and seat mismatch between the two valves of a pair: two contacts instead of one [EST 0.5–2]
  rollK: 0.02,      // rolling gear / chain / bearing noise: random tooth and roller contacts into the crankcase bank, grows with speed and
                    //    with the instantaneous torque; the only mechanical source that does not stop between firings [CAL]
  rollHz: 3000,     // corner of the rolling part's contact filter at 4000 rpm, Hz, ∝ speed (× 0.5–2): a contact patch b passing at the mesh sliding /
                    //    rolling speed v low-passes the roughness at ≈ v/πb [EST 1–6 kHz; CAL onboard cruises: 4–8 kHz 7–14 dB below 2–4 kHz]
  rollBr: 0,        // share of the rolling part made by contacts too short for that filter (chain rollers, bearing rolling elements): as bright as the
                    //    idle chatter, the same level at 1 kHz [CAL per bike: only where a recorded ride has the 2–8 kHz for it]
  rollI: 1,         // idle part of it: unloaded gears, primary drive and clutch basket chattering in their lash [CAL per bike]
  roughK: 0.6,      // gain on the pressure-jerk (d²p/dt²) path into the crankcase: identical in every cycle, it was the most regular
                    //    sound of every cruise (0.3–1 kHz cycle correlation 0.91, real 0.64) [CAL four-stroke-life]
  pllSoft: 0.4,     // s added to the speed-lock time constant while the target is steady (0 = the old 0.05–0.25 s lock)
  // (1) aperiodic turbulent flow noise. Valve-curtain jet (in the duct at the port): Lighthill amplitude (K_VJ law, as
  // before) through a Strouhal band at St·U/D_h, D_h = 2 × lift (annular gap). Tail-pipe jet (radiated at the outlet):
  // Lighthill u⁴ law (as before) through a Strouhal band at St·U/D_out instead of the fixed 1.8 / 4.2 kHz band-passes.
  vjSt: 0.2,        // Strouhal number of the valve-curtain jet peak [LIT 0.15–0.3, Tam]
  vjQ: 0.6,         // band-pass Q of the valve-jet spectrum (broad hump) [EST 0.5–0.8]
  vjK: 0.25,        // gain on the K_VJ Lighthill law [CAL four-stroke-life: at 1 the port jet was the only sound above 1 kHz under load,
                    //    chopped by every blow-down (HF envelope locked 0.80, real 0.14–0.4)]
  jetSt: 0.12,      // Strouhal number of the tail-pipe jet mixing-noise peak (90° observer) [LIT 0.15–0.25 clean jet, lower for the thick turbulent
                    //    pipe flow behind a silencer]
  jetQ: 0.5,        // band-pass Q of the tail-pipe jet spectrum [EST 0.4–0.7]
  jetMem: 8.0,      // plume memory: decay time of the jet-noise source after a blow-down, ms, for a 38 mm outlet (∝ D): the
                    //    convection time of the 5–20 D noisy plume [EST 3–12; CAL cruise roughness: DR650SE Rdw 1.98 → 0.8, real 0.88]
  jetAtk: 0.6,      // plume build-up: rise time of the jet-noise source as a puff enters the noisy region (≈ 5 D / u), ms for
                    //    38 mm (∝ D). An instant rise made a broadband HF burst at every hard blow-down (XR650R free revs: 12
                    //    clicks/s, HF kurtosis 23 vs 1.2 / 11 before) [EST 0.3–1.5]
  jetOrd: 2,        // 1: one 2nd-order band (±3 dB/oct in octave bands far from the peak); 2: two cascaded (±9 dB/oct
                    //    octave-band skirts, the shape of Tam's large-scale similarity spectrum; every recorded cruise /
                    //    WOT point has 4–8 kHz 5–20 dB below 2–4 kHz) [LIT Tam 1996]
  jetK: 0.4,        // gain on the tail-pipe jet: 1 = the same total rms as the old law (2.5e-8·u⁴·D through the old filters);
                    //    0.4 (with the plume memory) puts the big singles' cruise 4–8 kHz below 2–4 kHz (DR650SE / XR650R / XT600 onboard points) [CAL]
  // (2) structural modes from geometry (SYNTH-DESIGN §23.2): valve/cam cover, head walls, fins, clutch basket + cover
  coverT: 3.0,      // valve / cam cover wall thickness, mm (aluminium die casting) [EST 2.5–4]
  headT: 6.5,       // cylinder-head outer wall thickness, mm [EST 5–9]
  finT: 2.2,        // mean fin thickness, mm (air / air-oil cooled heads and barrels) [EST 1.8–3]
  finL: 0,          // fin length, mm; 0 → 0.30·bore + 8 mm [EST ±25 %]
  etaCover: 0.05,   // loss factor of the gasket-mounted, oil-wetted cover [EST 0.03–0.08]
  etaHead: 0.025,   // loss factor of the head casting (× 1.6 with a water jacket) [EST 0.015–0.05]
  etaFin: 0.02,     // loss factor of the fins [EST 0.01–0.04]
  basketR: 0,       // clutch-basket radius, mm; 0 → clamp(1.25 mm × primary driven teeth, 55, 90) [EST]
  etaClutch: 0.04,  // loss factor of basket + plates + springs (oil-wetted friction stack) [EST 0.02–0.06]
  headE: 1.6,       // head-bank energy per unit impulse re the old 6-mode bank (level kept, spectrum spread) [CAL four-stroke-life: + 2 dB,
                    //    recorded idles have 2–4 kHz 3–6 dB higher; more would bury the quiet exhausts of a bike under its valve train]
  clutchE: 1.0,     // clutch-bank energy per unit impulse re the old 4-mode bank [CAL]
  // (3)+(4) per-event mechanical detail: finite contact pulses (half-sine, area = the old impulse), random per event
  seatTau: 0.15,    // valve-seating contact, ms (steel valve on a hardened seat insert, Hertz, seen through the head) [EST
                    //    0.05–0.2; CAL: 0.08 gave idle HF kurtosis 27 / 7.5 clicks/s at the DR650SE (before 8.8 / 1.5), 0.15 → 9.7 / 0.8]
  lashTau: 0.22,    // lash take-up (tappet / rocker / bucket through an oil film), ms [EST 0.1–0.3; CAL with seatTau]
  slapTau: 0.6,     // piston-slap contact through the oil squeeze film, ms [EST 0.3–1.2; twostroke.js uses the same]
  valveOil: 0.5,    // oil-film cushion of the valve-train contacts: impact ∝ ω^(1 − valveOil) above 1500 rpm. The squeeze film thickens with the
                    //    entrainment speed; ∝ ω made the valves of a cruising single 4 dB too loud and too spiky (HF kurtosis 9–12, real 3.4–4.4) [EST 0–0.6; CAL]
  mechSig: 0.16,    // σ (log) of every impact amplitude (oil film, lash, piston secondary motion) [EST 0.15–0.4; idle hfLock]
  slapDeg: 2.0,     // σ of the slap angle, ° (piston tilt) [EST 1–4]
  slap2: 0.15,      // probability of a second, weaker slap contact 0.5–1.5 ms later [EST 0.1–0.25]
  bounce: 0.25,     // valve-bounce probability at the redline (∝ (N/redline)⁴), second seating 0.3–0.8 ms later [EST]
  chainMod: 0.8,    // cam-chain noise: depth of the tension (cam-torque) modulation, phase-locked to the valve events [EST 0.5–1]
  chainSig: 0.35,   // σ (log) of the chain slap level per cam revolution [EST]
  gearRattle: 0.5,  // in-gear driveline rattle at near-zero transmitted torque, re the neutral rattle law [EST 0.2–1]
  rattleTau: 0.3,   // gear-flank contact through the oil film, ms (neutral and in-gear rattle) [EST 0.15–0.5]
  // (1) driveline compliance: in gear the crank is not rigidly tied to the bike. Clutch springs, cush drive, chain and
  // tyre make a torsional spring; above its natural frequency (firing ≥ 20 Hz) the crank swings on its own inertia, so
  // each cycle's work changes that cycle's period (real period jitter under load 0.9–2.5 %; rigid coupling gave ≈ 0.1 %)
  dlHz: 7,          // crank-vs-vehicle torsional natural frequency, Hz (the motorcycle 'shuffle' mode) [LIT 3–10; EST]; 0 → rigid
  dlZeta: 0.3,      // its damping ratio (cush rubber, tyre slip, chain) [EST 0.1–0.4]
  dlJg: 0.35,       // clutch basket + plates + gearbox shafts, rigid with the crank above the shuffle mode, × J [EST 0.2–0.6]
  // (6) idle: the idle screw is a fixed setting; the trim that finds it is slow (a mechanic, not a governor)
  idleRpm: 0,       // free-running idle target, rpm; 0 → the engine def (specs.js) idle
  idleTrim: 0.12,   // idle-air trim gain, 1/s (was 1.5: an integral governor that hunted with ≈ 1.3 s swells) [CAL]
  // (7) limiter / afterfire
  portRho: 1,       // 1: port volume velocity = ṁ / ρ of the gas leaving the valve (T after the isentropic drop to the port
                    //    pressure), normalised by its own flow-weighted mean over portTau; 0: ṁ / ρ_pipe (old)
  portTau: 2.0,     // s, time constant of that mean ≈ the pipe gas / wall cooling time: a limiter or overrun cut shorter than
                    //    this pushes cold charge into a pipe still at the firing temperature (smaller volume velocity) [EST 1–5]
  limCut: '',       // 'ign' (CDI spark cut: unburnt charge into the pipe) | 'fuel' (EFI fuel + spark cut); '' → efi ? fuel : ign
  oxMs: 50,         // post-oxidation time constant of the header HC / CO with oxygen at ≥ 950 K, ms (none below 650 K) [EST 20–100;
                    //    CAL: DR650SE cruise 25 → 3 pops / 5 s, overrun keeps 5–9 irregular pops (inter-pop CV 0.3–1.0)]
  oxEa: 0,          // calibrate-singles: activation temperature (K) of that post-oxidation, rate ∝ exp(−oxEa·(1/T − 1/950 K)) (oxMs is
                    //    then the time constant AT 950 K): global HC/CO oxidation is Arrhenius, so a 1050 K header at steady load
                    //    burns the overlap short-circuit charge ≈ 4× faster and a 800 K overrun header ≈ 15× slower [LIT Westbrook–
                    //    Dryer global HC rate, E/R ≈ 15 000 K]. 0 → the linear ramp 650–950 K above (realism-core-4t, unchanged).
                    //    CAL calibrate-singles (CALIBRATION.md §24): 1–3 pops/s at STEADY part-throttle cruise on 13 of 18 DR650SE
                    //    exhausts (free-flowing slip-ons scavenge fresh charge into the header) with the linear law
  popConc: 0.05,    // afterfire: stoichiometric-mixture mass fraction of the header gas above which a pocket can ignite (was a
                    //    hard-coded 0.05: the pockets are stratified slugs, far richer than this header average) [CAL]
  popMs: 2.0,       // afterfire: median burn time of a fuel-air pocket in the header, ms (turbulent flame through 20–50 mm) [EST 1–5]
  popSig: 0.5,      // σ (log) of that burn time and of the pocket size [EST]
};
/** the engine's cal.rc merged over RC_DEFAULTS (plain object, allocated at configure time only) */
export function rcFor(e) { const o = { ...RC_DEFAULTS }, c = (e && e.cal && e.cal.rc) || {}; for (const k in c) if (k in o) o[k] = c[k]; return o; }
// contact-pulse rings (≥ 10 ms at 48 kHz) and the plate / ring / fin mode formulas used by _configureMech4
const R4 = 1024, R4M = R4 - 1;
const AL_E = 70e9, AL_RHO = 2700, AL_NU = 0.33;
/** simply supported plate a × b × h (m) bending modes in [fLo, fHi], ascending (Leissa) */
function plateModes(a, b, h, fLo, fHi, nMax) {
  const k = Math.PI / 2 * h * Math.sqrt(AL_E / (12 * (1 - AL_NU * AL_NU) * AL_RHO)), out = [];
  for (let m = 1; m <= 9; m++) for (let n = 1; n <= 9; n++) { const f = k * ((m / a) ** 2 + (n / b) ** 2); if (f >= fLo && f <= fHi) out.push(f); }
  out.sort((x, y) => x - y);
  return out.slice(0, nMax);
}
/** coincidence (critical) frequency of an aluminium plate of thickness h (m): radiation efficiency ≈ 1 above it */
const critF = (h) => C_AIR * C_AIR / (1.8 * 5400 * h);
/** xorshift32 noise in [-0.5, 0.5) from stream k of an Int32Array state (independent, never loops like the 2^18 table) */
function xs(S, k) { let z = S[k]; z ^= z << 13; z ^= z >>> 17; z ^= z << 5; S[k] = z; return z * 2.3283064365386963e-10; }

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ── Saint-Venant flow function Ψ(pr) tabulated for γ = 1.30 and 1.40 ─────────
const PSI_N = 4096;
function buildPsi(g) {
  const t = new Float64Array(PSI_N + 2);
  const prc = Math.pow(2 / (g + 1), g / (g - 1));
  for (let i = 0; i <= PSI_N + 1; i++) {
    const pr = Math.max(prc, Math.min(1, i / PSI_N));
    t[i] = Math.sqrt(Math.max(0, (2 * g / (g - 1)) * (Math.pow(pr, 2 / g) - Math.pow(pr, (g + 1) / g))));
  }
  return t;
}
const PSI_LO = buildPsi(1.30), PSI_HI = buildPsi(1.40);
function psi(pr, gw) {
  const x = pr * PSI_N; const i = x | 0; const f = x - i;
  const a = PSI_LO[i] + (PSI_LO[i + 1] - PSI_LO[i]) * f;
  const b = PSI_HI[i] + (PSI_HI[i + 1] - PSI_HI[i]) * f;
  return a + (b - a) * gw;
}
// Hot-path variant: writes the result to OF[0] instead of returning it. A double returned from a function that
// TurboFan does not inline (the huge _step exhausts the inlining budget) is boxed → garbage on every call.
const OF = new Float64Array(1);
function ofl(CdA, p1, T1, p2, T2, gw) {
  let sgn = 1, pu = p1, Tu = T1, pr = p2 / p1;
  if (p1 < p2) { sgn = -1; pu = p2; Tu = T2; pr = p1 / p2; }
  const x = pr * PSI_N, i = x | 0, f = x - i;
  const a = PSI_LO[i] + (PSI_LO[i + 1] - PSI_LO[i]) * f;
  const b = PSI_HI[i] + (PSI_HI[i + 1] - PSI_HI[i]) * f;
  OF[0] = sgn * CdA * pu / Math.sqrt(RG * Tu) * (a + (b - a) * gw);
}
/** mass flow kg/s through effective area CdA from (p1,T1) to (p2,T2); negative = reverse. */
export function orificeFlow(CdA, p1, T1, p2, T2, gw) {
  if (p1 >= p2) return CdA * p1 / Math.sqrt(RG * T1) * psi(p2 / p1, gw);
  return -CdA * p2 / Math.sqrt(RG * T2) * psi(p1 / p2, gw);
}
const gammaOf = (T) => clamp(1.392 - 8.13e-5 * T, 1.25, 1.40);
/**
 * Equal-area (box) read of a waveguide delay line for finite-amplitude propagation (artifact-fixes 2026-12-17,
 * research/tomos/sounds/REALISM-OVERHAUL.md A2): the mean of the line's linear interpolant over [p − d, p] (positions
 * modulo cap; buf[off … off + cap)). The callers use it only when a steepening compression makes the read point advance by
 * a > 1 samples in one output sample, with d = a − 1 = the OVERTAKEN part of the path: a point read there drops the
 * overtaken samples (their area vanishes, the output steps, and the dQ/dt outlet radiation turns the step into a
 * one-sample spike); the box mean lets every overtaken sample contribute (Whitham's equal-area rule in discrete form: the
 * overtaken part merges into the front) and band-limits the front. d = a − 1 (not a) keeps the read continuous at a = 1:
 * the box shrinks to the point read (a full-path box at a = 1⁺ is a one-sample average → per-sample switching between a
 * low-passed and a point read = HF crackle). Shared by Chain.read, Net.read and twostroke.js t2ShockRead.
 */
export function lineBoxMean(buf, off, cap, p, d) {
  let x = p - d; if (x < 0) x += cap;
  let s = 0, rem = d;
  for (let it = 0; it < 8 && rem > 1e-9; it++) {
    const k = x | 0, f0 = x - k, st = rem < 1 - f0 ? rem : 1 - f0, f1 = f0 + st, k1 = k + 1 === cap ? 0 : k + 1;
    const v0 = buf[off + k], v1 = buf[off + k1];
    s += v0 * st + (v1 - v0) * (f1 * f1 - f0 * f0) * 0.5;
    rem -= st; x += st; if (x >= cap) x -= cap;
  }
  return s / d;
}

// ── small DSP ────────────────────────────────────────────────────────────────
class Rng {
  // state in a typed array: a uint32 above 2^30 is not a Smi and would be boxed on every store
  constructor(seed) { this.st = new Uint32Array(1); this.st[0] = (seed >>> 0) || 0x9e3779b9; }
  next() { const st = this.st; let x = st[0] | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; st[0] = x; return st[0] / 4294967296; }
  bi() { return this.next() * 2 - 1; }
  gauss() { return (this.next() + this.next() + this.next() + this.next() - 2) * 1.732; }
}
class Biquad {
  constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.z1 = 0; this.z2 = 0; }
  _n(b0, b1, b2, a0, a1, a2) { const k = 1 / a0; this.b0 = b0 * k; this.b1 = b1 * k; this.b2 = b2 * k; this.a1 = a1 * k; this.a2 = a2 * k; return this; }
  _w(fs, f) { return TAU * clamp(f, 5, fs * 0.45) / fs; }
  lp(fs, f, q) { const w = this._w(fs, f), c = Math.cos(w), al = Math.sin(w) / (2 * q); return this._n((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al); }
  hp(fs, f, q) { const w = this._w(fs, f), c = Math.cos(w), al = Math.sin(w) / (2 * q); return this._n((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al); }
  bp(fs, f, q) { const w = this._w(fs, f), c = Math.cos(w), al = Math.sin(w) / (2 * q); return this._n(al, 0, -al, 1 + al, -2 * c, 1 - al); }
  run(x) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
  flush() { if (Math.abs(this.z1) < 1e-25) this.z1 = 0; if (Math.abs(this.z2) < 1e-25) this.z2 = 0; }
  reset() { this.z1 = this.z2 = 0; }
}
/** bank of 2-pole resonators (modal synthesis of metal parts) */
class Modal {
  constructor(n) { this.n = n; this.c1 = new Float64Array(n); this.c2 = new Float64Array(n); this.g = new Float64Array(n); this.y1 = new Float64Array(n); this.y2 = new Float64Array(n); }
  set(i, fs, f, decay, gain) {
    f = clamp(f, 20, fs * 0.45);
    const r = Math.exp(-1 / (Math.max(decay, 1e-4) * fs)), w = TAU * f / fs;
    this.c1[i] = 2 * r * Math.cos(w); this.c2[i] = -r * r; this.g[i] = gain * Math.sin(w);
  }
  run(x) {
    let out = 0; const c1 = this.c1, c2 = this.c2, g = this.g, y1 = this.y1, y2 = this.y2;
    for (let i = 0; i < this.n; i++) { const y = c1[i] * y1[i] + c2[i] * y2[i] + g[i] * x; y2[i] = y1[i]; y1[i] = y; out += y; }
    return out;
  }
  flush() { for (let i = 0; i < this.n; i++) { if (Math.abs(this.y1[i]) < 1e-25) this.y1[i] = 0; if (Math.abs(this.y2[i]) < 1e-25) this.y2[i] = 0; } }
  reset() { this.y1.fill(0); this.y2.fill(0); }
}
/** noise burst with attack/decay envelope through a band-pass */
class Burst {
  constructor() { this.e1 = 0; this.e2 = 0; this.d1 = 0; this.d2 = 0; this.f = new Biquad(); }
  trigger(fs, amp, attack, decay, f, q) {
    const env = this.e2 - this.e1, peak = Math.max(this.e2, amp);
    this.e2 = peak; this.e1 = peak - env;
    this.d1 = Math.exp(-1 / (Math.max(attack, 1e-4) * fs)); this.d2 = Math.exp(-1 / (Math.max(decay, 1e-4) * fs));
    this.f.bp(fs, f, q);
  }
  run(n) { if (this.e2 < 1e-7) return 0; this.e1 *= this.d1; this.e2 *= this.d2; return this.f.run(n * (this.e2 - this.e1)); }
}
/**
 * Topology-preserving (trapezoidal) state-variable band-pass (Zavalishin), unity peak gain. Stable and click-free
 * while its centre frequency moves every few samples, which a direct-form biquad is not: used for the flow-noise
 * spectra whose Strouhal peak follows the instantaneous jet velocity (realism-core-4t). set() costs one tan().
 * nrm = √(Q·fs / (π·fc)): white noise of unit variance in → unit-variance band noise out (noise-equivalent bandwidth).
 */
class Svf {
  constructor() { this.s1 = 0; this.s2 = 0; this.a1 = 1; this.a2 = 0; this.a3 = 0; this.k = 1; this.nrm = 1; this.fc = 0; }
  set(fs, f, q) {
    f = clamp(f, 20, fs * 0.42); this.fc = f;
    const g = Math.tan(Math.PI * f / fs), k = 1 / q;
    this.k = k; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
    this.nrm = Math.sqrt(q * fs / (Math.PI * f));
  }
  run(x) {
    const v3 = x - this.s2, v1 = this.a1 * this.s1 + this.a2 * v3, v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2;
    return this.k * v1;
  }
  flush() { if (Math.abs(this.s1) < 1e-25) this.s1 = 0; if (Math.abs(this.s2) < 1e-25) this.s2 = 0; }
  reset() { this.s1 = this.s2 = 0; }
}

// ── 1-D waveguide chain (one acoustic path: port → … → radiating open end) ───
const J_KL = 0, J_ORIFICE = 1, J_SCREEN = 2, J_VOLUME = 3;
class Chain {
  constructor() {
    this.n = 0; this.fs = 48000; this.ignEff = 0;
    this.f = []; this.b = [];
    for (let i = 0; i < MAXSEG; i++) { this.f.push(new Float64Array(CAP)); this.b.push(new Float64Array(CAP)); }
    const F = () => new Float64Array(MAXSEG);
    this.L = F(); this.A = F(); this.d = F(); this.x0 = F(); this.hot = F();
    this.T = F(); this.c = F(); this.rho = F(); this.Z = F(); this.Y = F(); this.N = F();
    this.portTransmission = 1; this.lg = F(); this.lk = F(); this.la = F(); this.lfc = F(); this.lpF = F(); this.lpB = F(); this.dcF = F(); this.dcB = F(); this.dcA = 0;
    this.fo = F(); this.bo = F(); this.fi = F(); this.bi = F();
    this.jt = new Int8Array(MAXSEG); this.jp = F(); this.jq = F(); this.js = F(); this.jm = F(); this.jK = F();
    this.jKf = F(); this.jKb = F(); this.jAs = F(); // Borda–Carnot loss coefficients (flow j→j+1 / j+1→j) and the smaller area
    this.nl = 0; this.nlK = F(); this.nlF = F(); this.nlB = F(); this.nfE = F(); this.nbE = F(); // opt-in finite-amplitude propagation (phys.shock)
    this.jR = F(); this.sT = F(); // jR: volume-branch series resistance (× Z); sT: mean-flow contraction T_i/T_0: the waveguide conserves VOLUME velocity, the real mean flow conserves MASS
    this.w = 0;
    this.rA = 0; this.rG = 0.99; this.rLp = 0; this.Qout = 0; this.Qprev = 0; this.outA = 0; this.outR = 0.01;
    this.rad = 0; this.length = 0; this.muffler0 = 0; this.popJ = 0; this.share = 1; this.tailJ = -1;
    this.uOut = 0; this.portIn = 0; this.lastScatterQ = 0; this.qEnd = 0; this.Qm = 0; this.endA = 0;
    this.ptSeg = new Int16Array(NPTS); this.ptU = new Float64Array(NPTS); this.ptX = new Float64Array(NPTS);
    this.nPts = 0;
  }
  configure(spec, fs, nPts, hot) {
    const n = Math.min(MAXSEG, spec.segs.length);
    this.n = n; this.w = 0; this.fs = fs; this.dcA = 1 - Math.exp(-TAU * 2 / fs);
    for (let i = 0; i < n; i++) {
      const s = spec.segs[i];
      this.f[i].fill(0); this.b[i].fill(0);
      this.L[i] = s.L; this.d[i] = s.d; this.A[i] = Math.PI / 4 * s.d * s.d; this.x0[i] = s.x0 || 0;
      this.hot[i] = hot ? 1 : 0;
      const lo = s.loss || { g: 0.995, k: 0.25, fc: 2600 };
      this.lg[i] = lo.g; this.lk[i] = lo.k; this.lfc[i] = lo.fc;
      this.la[i] = 1 - Math.exp(-TAU * lo.fc / fs);
      this.lpF[i] = 0; this.lpB[i] = 0; this.dcF[i] = 0; this.dcB[i] = 0;
      this.T[i] = hot ? 600 : 305;
    }
    for (let j = 0; j < n - 1; j++) {
      const jn = spec.junc[j] || { type: 'kl' };
      this.jt[j] = jn.type === 'orifice' ? J_ORIFICE : jn.type === 'screen' ? J_SCREEN : jn.type === 'volume' ? J_VOLUME : J_KL;
      this.jp[j] = jn.type === 'orifice' ? Math.PI / 4 * (jn.d * 0.001) ** 2 * (jn.cd || 0.8) : jn.type === 'screen' ? (jn.open || 0.5) : jn.type === 'volume' ? (jn.V || 1e-3) : 0;
      this.jK[j] = this.jp[j];
      this.jR[j] = jn.type === 'volume' ? (jn.rz || 0) : 0; // series resistance of a volume branch, × downstream duct impedance
      // screen loss coefficient on the DUCT velocity: K = 1/(Cd·σ·r)² − 1 with r = screen area / duct area (a cylindrical
      // spark-arrestor tube has several times the outlet cross-section, so its loss is small); floor 0.4 = mesh friction
      if (jn.type === 'screen') { const se = 0.75 * (jn.open || 0.5) * (jn.area || 1); this.jK[j] = Math.max(0.4, 1 / (se * se) - 1); }
      this.jm[j] = jn.type === 'orifice' ? (jn.L || 0.02) : 0; // slot/neck length → inertance
      this.jq[j] = 0; this.js[j] = 0;
    }
    this.portTransmission = this.lg[0];
    // quasi-steady separation loss at sudden area changes (plain KL junctions): Δp = ½ρu²K on the small-side
    // velocity, K = (1−σ)² for a sudden expansion and ≈ 0.5(1−σ) for a sudden contraction (σ = A_small/A_large;
    // Idelchik / Munson). Linear acoustics is lossless at such steps; real mufflers are amplitude-limited by exactly
    // this jet separation (Cummings; Ingard), which is what keeps a large can's Helmholtz modes from ringing up.
    for (let j = 0; j < n - 1; j++) {
      this.jKf[j] = 0; this.jKb[j] = 0; this.jAs[j] = 1;
      if (this.jt[j] !== J_KL || (spec.junc[j] && spec.junc[j].lossless)) continue;
      const a0 = this.A[j], a1 = this.A[j + 1], As = Math.min(a0, a1), sg = As / Math.max(a0, a1);
      if (sg > 0.9) continue;
      const Ke = (1 - sg) * (1 - sg), Kc = 0.5 * (1 - sg);
      this.jAs[j] = As;
      if (a0 < a1) { this.jKf[j] = Ke; this.jKb[j] = Kc; } else { this.jKf[j] = Kc; this.jKb[j] = Ke; }
    }
    // end correction of the radiating outlet folded into the last segment
    const aOut = (spec.outletD || this.d[n - 1]) / 2;
    this.outR = aOut; this.outA = Math.PI * aOut * aOut;
    this.L[n - 1] += 0.6133 * aOut;
    this.rLp = 0; this.Qout = 0; this.Qprev = 0; this.rad = 0; this.uOut = 0; this.qEnd = 0; this.Qm = 0;
    this.endA = 1 - Math.exp(-TAU * 3 / fs); // mean-flow tracker of the outlet (3 Hz)
    this.length = spec.length || 1; this.muffler0 = spec.muffler0 || n; this.popJ = spec.popJ || 0; this.share = spec.share || 1;
    this.tailJ = spec.tailJ == null ? -1 : spec.tailJ;
    // visualisation sample points (uniform along the unrolled path)
    this.nPts = nPts;
    let tot = 0; for (let i = 0; i < n; i++) tot += this.L[i];
    for (let k = 0; k < nPts; k++) {
      const x = (k + 0.5) / nPts * tot;
      let i = 0, acc = 0; while (i < n - 1 && acc + this.L[i] < x) { acc += this.L[i]; i++; }
      this.ptSeg[k] = i; this.ptU[k] = clamp((x - acc) / this.L[i], 0, 1); this.ptX[k] = x;
    }
    this.updateGas(hot ? 650 : 305, true);
  }
  /** per-segment gas temperature → c, ρ, Z, delay. Called at control rate. Tport = header gas T at the port. */
  updateGas(Tport, snap, loss = 0, exchange = 0) {
    if (exchange) this.lg[0] += exchange * (this.portTransmission * (1 - loss) - this.lg[0]);
    const fs = this.fs;
    for (let i = 0; i < this.n; i++) {
      let T;
      if (this.hot[i]) {
        const xm = this.x0[i] + 0.5 * this.L[i];
        T = TAMB + (Tport - TAMB) * Math.exp(-xm / 2.6);
      } else T = 300;
      this.T[i] = T;
      const g = this.hot[i] ? 1.34 : 1.40;
      const c = Math.sqrt(g * RG * T), rho = PATM / (RG * T);
      this.c[i] = c; this.rho[i] = rho; this.Z[i] = rho * c / this.A[i]; this.Y[i] = 1 / this.Z[i];
      const Nt = Math.max(1.0, this.L[i] * fs / c);
      if (snap) this.N[i] = Nt; else this.N[i] += clamp(Nt - this.N[i], -0.02, 0.02);
      this.nlK[i] = 0.5 * (g + 1) / (g * PATM); // β/(γ p0): local wave speed c·(1 + β p'/(γ p0)) of a simple wave
      if (snap) { this.nfE[i] = this.N[i]; this.nbE[i] = this.N[i]; this.nlF[i] = 0; this.nlB[i] = 0; }
    }
    // the waveguide's mean (DC) volume flow is the port's ṁ/ρ₀ all the way to the outlet (junctions conserve volume
    // velocity), but the gas cools along the pipe, so the real mean VOLUME flow — and the mean velocity that drives the
    // quadratic losses and the tail-pipe jet — shrinks by ρ₀/ρᵢ = Tᵢ/T₀ (≈ 0.7 at the outlet at WOT)
    for (let i = 0; i < this.n; i++) this.sT[i] = clamp(this.T[i] / this.T[0], 0.2, 1);
    // radiation: |R| ≈ 0.5 at ka = 1.2 → one-pole corner ≈ that f / 1.7
    const cl = this.c[this.n - 1];
    const fR = 1.2 * cl / (TAU * this.outR) / 1.7;
    this.rA = 1 - Math.exp(-TAU * Math.min(fR, fs * 0.45) / fs);
    // orifice inertance coefficient M = ρ l / A, used as ρ l/(A dt) in the quadratic
    for (let j = 0; j < this.n - 1; j++) if (this.jt[j] === J_ORIFICE) this.js[j] = this.rho[j + 1] * this.jm[j] / Math.max(1e-6, this.jK[j]) * fs;
  }
  clear() {
    this.lg[0] = this.portTransmission;
    for (let i = 0; i < this.n; i++) { this.f[i].fill(0); this.b[i].fill(0); this.lpF[i] = 0; this.lpB[i] = 0; this.dcF[i] = 0; this.dcB[i] = 0; }
    for (let j = 0; j < this.n; j++) { this.jq[j] = 0; }
    this.rLp = 0; this.Qout = 0; this.Qprev = 0; this.rad = 0; this.qEnd = 0; this.Qm = 0;
    for (let i = 0; i < this.n; i++) { this.nfE[i] = this.N[i]; this.nbE[i] = this.N[i]; this.nlF[i] = 0; this.nlB[i] = 0; }
  }
  /** read arriving waves (after per-segment loss filters) into fo[] (at segment ends) and bo[] (at starts). */
  read() {
    const w = this.w;
    for (let i = 0; i < this.n; i++) {
      const fb = this.f[i], bb = this.b[i];
      let xf, xb;
      if (this.nl > 0) {
        // finite-amplitude propagation (opt-in, phys.shock): a wave sample of acoustic pressure p' travels at
        // c·(1 + β p'/(γ p0)) (β = (γ+1)/2), so its delay over the segment is N/(1 + β p'/(γ p0)); implicit in the output's
        // own amplitude (previous sample). Compressions arrive early and the front steepens into a shock (the read
        // position moves forward faster); it never moves backward (the delay may grow by < 1 sample per sample). Measured
        // effect: research/sounds/CALIBRATION.md §7. Read speed ≤ 2 samples per sample, and a read that advances by more
        // than one sample returns the box mean of the swept path (lineBoxMean: no sample is dropped; artifact-fixes A2).
        const kq = this.nlK[i] * this.nl, N0 = this.N[i], nfP = this.nfE[i], nbP = this.nbE[i];
        let nf = N0 / (1 + kq * this.nlF[i]), nb = N0 / (1 + kq * this.nlB[i]);
        if (nf > nfP + 0.95) nf = nfP + 0.95; else if (nf < nfP - 1) nf = nfP - 1;
        if (nb > nbP + 0.95) nb = nbP + 0.95; else if (nb < nbP - 1) nb = nbP - 1;
        nf = clamp(nf, 1, CAP - 4); nb = clamp(nb, 1, CAP - 4);
        this.nfE[i] = nf; this.nbE[i] = nb;
        let pf = w - nf; if (pf < 0) pf += CAP; let pb = w - nb; if (pb < 0) pb += CAP;
        const f0 = pf | 0, ff = pf - f0, f1 = f0 + 1 === CAP ? 0 : f0 + 1, b0 = pb | 0, bfr = pb - b0, b1 = b0 + 1 === CAP ? 0 : b0 + 1;
        const aF = 1 + nfP - nf, aB = 1 + nbP - nb;
        xf = aF > 1.1 ? lineBoxMean(fb, 0, CAP, pf, aF - 1) : fb[f0] + (fb[f1] - fb[f0]) * ff;
        xb = aB > 1.1 ? lineBoxMean(bb, 0, CAP, pb, aB - 1) : bb[b0] + (bb[b1] - bb[b0]) * bfr;
        this.nlF[i] = clamp(xf - this.dcF[i], -0.6 / kq, 4 / kq); this.nlB[i] = clamp(xb - this.dcB[i], -0.6 / kq, 4 / kq);
      } else {
        let p = w - this.N[i]; if (p < 0) p += CAP;
        const i0 = p | 0, fr = p - i0, i1 = i0 + 1 === CAP ? 0 : i0 + 1;
        xf = fb[i0] + (fb[i1] - fb[i0]) * fr; xb = bb[i0] + (bb[i1] - bb[i0]) * fr;
      }
      // loss filter: HF loss (one-pole mix) + broadband loss g applied to the ACOUSTIC part only — the mean
      // (DC) pressure carried by the waves must pass unattenuated, otherwise the loss acts as a leak to ambient
      const a = this.la[i], k = this.lk[i], g = this.lg[i], ad = this.dcA;
      this.lpF[i] += a * (xf - this.lpF[i]); this.lpB[i] += a * (xb - this.lpB[i]);
      this.dcF[i] += ad * (xf - this.dcF[i]); this.dcB[i] += ad * (xb - this.dcB[i]);
      const yf = (1 - k) * xf + k * this.lpF[i], yb = (1 - k) * xb + k * this.lpB[i];
      this.fo[i] = this.dcF[i] + g * (yf - this.dcF[i]);
      this.bo[i] = this.dcB[i] + g * (yb - this.dcB[i]);
    }
    return this.bo[0];
  }
  /** scatter at all junctions + radiating end; write lines. fin0 = wave entering segment 0 at the port.
   *  srcQ = volume-velocity source (m³/s) injected at junction popJ (afterfire). Returns radiated dQ/dt·ρ/4π (Pa @1 m). */
  scatter(fin0, srcQ, fs) {
    const n = this.n, fo = this.fo, bo = this.bo, fi = this.fi, bi = this.bi, Z = this.Z, Y = this.Y;
    fi[0] = fin0;
    for (let j = 0; j < n - 1; j++) {
      const a = fo[j], b = bo[j + 1], t = this.jt[j];
      if (t === J_KL) {
        const Kf = this.jKf[j], Kb = this.jKb[j];
        if (Kf === 0 && Kb === 0) {
          const pJ = 2 * (Y[j] * a + Y[j + 1] * b) / (Y[j] + Y[j + 1]);
          bi[j] = pJ - a; fi[j + 1] = pJ - b;
        } else {
          // series resistance R = ½ρ|u|K/A_s from the previous sample's flow (secant form of Δp = ½ρu|u|K): ≥ 0, so
          // it can only remove energy (unconditionally stable); with R = 0 this is exactly the Kelly-Lochbaum junction
          const Qp = this.jq[j], As = this.jAs[j], rho = Qp >= 0 ? this.rho[j] : this.rho[j + 1];
          const sj = 0.5 * (this.sT[j] + this.sT[j + 1]);
          const Rk = 0.5 * rho * (sj * sj * Math.abs(Qp) / As + 0.3) * (Qp >= 0 ? Kf : Kb) / As;
          const Q = 2 * (a - b) / (Z[j] + Z[j + 1] + Rk);
          this.jq[j] = Q;
          bi[j] = a - Z[j] * Q; fi[j + 1] = b + Z[j + 1] * Q;
        }
      } else if (t === J_ORIFICE) {
        // Δp = ρQ|Q|/(2K²) + M dQ/dt  (implicit in Q; closed-form quadratic with the inertance as a resistance about Q[n−1])
        const K = this.jK[j], rho = this.rho[j + 1], Ms = this.js[j], Qp = this.jq[j];
        const D = 2 * (a - b) + Ms * Qp, Zs = Z[j] + Z[j + 1] + Ms;
        const sj = this.sT[j + 1], k2 = K * K / (sj * sj), ad = D < 0 ? -D : D; // Δp = ρ(s·Q)|s·Q|/(2K²)
        let Q = (-Zs + Math.sqrt(Zs * Zs + 2 * rho * ad / k2)) * k2 / rho;
        if (D < 0) Q = -Q;
        this.jq[j] = Q;
        bi[j] = a - Z[j] * Q; fi[j + 1] = b + Z[j + 1] * Q;
      } else if (t === J_SCREEN) {
        // linearised screen resistance about the current flow: R = ρ|u|(1/(Cd σ)² − 1)/A  (+ small viscous part)
        const open = this.jp[j], A = this.A[j + 1], rho = this.rho[j + 1];
        const sj = this.sT[j + 1], u = sj * Math.abs(this.jq[j]) / A;
        const Rs = rho * (u + 2) * this.jK[j] * sj / A;
        const Q = 2 * (a - b) / (Z[j] + Z[j + 1] + Rs);
        this.jq[j] = Q;
        bi[j] = a - Z[j] * Q; fi[j + 1] = b + Z[j + 1] * Q;
      } else { // J_VOLUME: side branch = series resistance R + lumped compliance C = V/(ρc²), implicit (backward Euler)
        // R = 0: a bare volume (airbox). R > 0: a packed shell behind a perforated core — the packing's flow resistance
        // sits in series with the shell gas, so at high frequency the branch is a mild resistive (absorbing) shunt instead
        // of a hard reactive short. Without R the two lumped shell volumes formed an LC ladder with a ≈ 600 Hz low-pass
        // cut-off — an artefact of lumping a distributed lining — and every straight-through can sounded darker than stock.
        const C = this.jp[j] / (this.rho[j + 1] * this.c[j + 1] * this.c[j + 1]);
        const Cd = C * fs, pC = this.jq[j], R = this.jR[j] * Z[j + 1];
        const G = 1 / (R + 1 / Cd);
        const pJ = (pC * G + 2 * (Y[j] * a + Y[j + 1] * b)) / (G + Y[j] + Y[j + 1]);
        this.jq[j] = pC + (pJ - pC) * G / Cd; // capacitor pressure after the branch flow (pJ − pC)·G
        bi[j] = pJ - a; fi[j + 1] = pJ - b;
      }
    }
    if (srcQ !== 0 && n > 1) {
      const j = this.popJ < n - 1 ? this.popJ : 0;
      const dp = srcQ / (Y[j] + Y[j + 1]);
      bi[j] += dp; fi[j + 1] += dp;
    }
    // radiating open end
    const last = n - 1, inc = fo[last];
    this.rLp += this.rA * (inc - this.rLp);
    let refl = -this.rG * this.rLp;
    // quasi-steady open-end non-linearity (Ingard & Ising; Disselhorst & van Wijngaarden): an OUTflow leaves as a jet at
    // ambient pressure (the linear radiation condition), but an INflow is accelerated from rest, so the pressure at the
    // end drops by ½ρu² (u = physical inflow velocity, incl. the mean-flow contraction). Secant form R = ½ρ|u|/A_out ≥ 0
    // about the previous sample: it only removes energy, and it is what bounds an open pipe's standing wave (without it
    // the straight pipe reached ±1400 m/s particle velocity at WOT).
    const sl = this.sT[last];
    let Q = (inc - refl) * Y[last];
    const uIn = this.qEnd + (sl - 1) * this.Qm; // physical volume flow of the previous sample (mean part contracted)
    if (uIn < 0) {
      const Rn = 0.5 * this.rho[last] * (-uIn) / (this.outA * this.outA);
      Q = (inc - refl) / (Z[last] + Rn);
      refl = inc - Z[last] * Q;
    }
    bi[last] = refl;
    this.qEnd = Q; this.Qm += this.endA * (Q - this.Qm);
    this.Qout = Q;
    this.uOut = (Q + (sl - 1) * this.Qm) / this.outA;
    const rad = RHO_AIR / (4 * Math.PI) * (Q - this.Qprev) * fs;
    this.Qprev = Q;
    // write
    const w = this.w;
    for (let i = 0; i < n; i++) { this.f[i][w] = fi[i]; this.b[i][w] = bi[i]; }
    this.w = w + 1 === CAP ? 0 : w + 1;
    this.rad = rad;
    return rad;
  }
  /** total pressure (Pa gauge) at visualisation point k */
  pAt(k) {
    const i = this.ptSeg[k], u = this.ptU[k], N = this.N[i];
    let p1 = this.w - Math.max(1, u * N), p2 = this.w - Math.max(1, (1 - u) * N);
    if (p1 < 0) p1 += CAP; if (p2 < 0) p2 += CAP;
    return this.f[i][p1 | 0] + this.b[i][p2 | 0];
  }
  flush() {
    for (let i = 0; i < this.n; i++) {
      if (Math.abs(this.lpF[i]) < 1e-25) this.lpF[i] = 0;
      if (Math.abs(this.lpB[i]) < 1e-25) this.lpB[i] = 0;
    }
    if (Math.abs(this.rLp) < 1e-25) this.rLp = 0;
  }
}

// ── listener ─────────────────────────────────────────────────────────────────
// sources: 0 exhaust A, 1 exhaust B, 2 intake mouth, 3 engine (mechanical + combustion structure)
const NSRC = 4, DLEN = 8192;
export const LISTENER_PRESETS = {
  rear:    { pos: [-3.2, 1.2, 0.0], right: [0, 0, -1], helmet: false, label: 'Behind the bike, 3 m' },
  side:    { pos: [0.6, 1.1, 3.5], right: [1, 0, 0], helmet: false, label: 'Right side, 3.5 m (pass-by line)' },
  rider:   { pos: [0.50, 1.62, 0.0], right: [0, 0, 1], helmet: true, label: 'Rider (helmet)' },
  front:   { pos: [4.0, 1.0, 0.0], right: [0, 0, 1], helmet: false, label: 'In front, 4 m' },
  onboard: { pos: [-0.35, 1.02, 0.0], right: [0, 0, 1], helmet: false, onboard: true, label: 'Onboard cam (rear fender)' },
  exhaust: { pos: null, right: [0, 0, -1], helmet: false, label: 'ISO 5130-style: 0.5 m from the outlet, 45°' },
};

export class PhysicalEngine {
  constructor(fs = 48000, seed = 0xC0FFEE) {
    this.fs = fs; this.dt = 1 / fs;
    this.rng = new Rng(seed); this.nrng = new Rng(seed ^ 0x5bd1e995);
    // audio-rate white noise from a 2^18 table (5.5 s, seeded): a table read inlines, a method call may not
    this.nzT = new Float32Array(NZM + 1); for (let i = 0; i <= NZM; i++) this.nzT[i] = this.nrng.bi(); this.nzI = 0;
    this.ex = [new Chain(), new Chain()];      // active exhaust path(s)
    this.exOld = [new Chain(), new Chain()];   // fading out after a swap
    this.exNext = [new Chain(), new Chain()];  // pre-warming before a swap (driven silently by the port flow)
    this.nExNext = 0; this.nextT = 0; this.nextMeta = null; this.nextSlot = 0;
    this.autoGear = -1; this.autoJ = 0.0;
    this.inC = new Chain();
    this.nEx = 1; this.nExOld = 0; this.fadeOld = 0; this.fadeNew = 1;
    this.ready = false;
    // controls (targets)
    this.c = { rpm: 0, throttle: 0, load: 0, gear: 0, clutch: 1, speed: 0, running: 0, limiter: 0, loadTorque: 0, extraInertia: 0 };
    this.mode = 'follow';  // 'follow' (PLL to rpm param, EngineSim is master of mean rpm) | 'free' (physics decides rpm)
    this.phys = { jetting: 0, ignOffset: 0, ccv: 1, popScale: 1, warm: 1, mechGain: 1, noiseGain: 1, lashScale: 1, flywheel: 1, shock: 0 };
    // listener
    this.dl = []; for (let s = 0; s < NSRC; s++) this.dl.push(new Float32Array(DLEN));
    this.dlW = 0;
    this.lDel = new Float64Array(NSRC * 2); this.lGain = new Float64Array(NSRC * 2); this.lShade = new Float64Array(NSRC * 2);
    this.lLp = new Float64Array(NSRC * 2); this.lA = 0; this.lFade = 1; this.lFadeTarget = 1; this.lPending = null;
    this.listener = 'rear'; this.lHelmet = false; this.lOnboard = false;
    // half the ear spacing (m). 0 = one point microphone (calibration/measurement: the proxy recordings are mono or
    // coincident-pair recorders; a mono sum of two spaced ears comb-filters, research/sounds/CALIBRATION.md §7)
    this.earHalf = 0.09;
    this.helmL = new Biquad(); this.helmR = new Biquad();
    this.windL = new Biquad(); this.windR = new Biquad();
    this.srcPos = [[-0.2, 0.85, 0.15], [-0.2, 0.85, -0.15], [0.42, 0.85, -0.06], [0.8, 0.5, 0]];
    // mechanical modal banks
    this.head = new Modal(6); this.block = new Modal(BLOCK_MODES); this.clutchB = new Modal(4); this.lever = new Modal(5); this.thump = new Modal(2); this.shell = new Modal(4);
    this.burst = new Burst(); this.skid = new Burst(); this.misc = new Burst(); this.camBP = new Biquad();
    this.jetBP = new Biquad(); this.jetHP = new Biquad(); this.tailBP = new Biquad(); this.tailBP2 = new Biquad(); this.slotBP = new Biquad();
    this.hissBP = new Biquad(); this.combHP = new Biquad(); this.dcL = 0; this.dcR = 0; this.dcA = 0;
    // realism-core-4t: contact-pulse rings (head / block / clutch), independent noise streams, flow-noise filters,
    // per-cylinder AR(1) combustion states (index i: turbulence, 8 + i: mixture). Four-stroke only (r4On, set in configure).
    this.r4On = false; this.rc = { ...RC_DEFAULTS };
    this.r4H = new Float64Array(R4); this.r4B = new Float64Array(R4); this.r4C = new Float64Array(R4); this.r4W = 0;
    this.xsS = new Int32Array(16); for (let k = 0; k < 16; k++) this.xsS[k] = (Math.imul(seed ^ 0x2545f491, k + 1) ^ (k * 0x9e3779b9)) | 1;
    this.jetE = new Float64Array(8); this.jetU = new Float64Array(8); this.jetKd = 0; this.jetKa = 1;
    this.vjF = []; this.jetF = []; this.jetG = []; for (let k = 0; k < 8; k++) { this.vjF.push(new Svf()); this.jetF.push(new Svf()); this.jetG.push(new Svf()); }
    this.rcX = new Float64Array(16); this.rcOut = new Float64Array(4); this.chainT = null;
    this.aw1 = 0; this.aw2 = 0; this.aw3 = 0; this.aw1x = 0; this.aw2x = 0; this.aw3x = 0;
    // visualisation (live buffers; the worklet copies them into transfer pools)
    this.frame = new Float64Array(64 + NPTS * 2 + NIPTS);
    this.cycle = new Float32Array(16 + 720 * 6); this.cycleBack = new Float32Array(16 + 720 * 6);
    this.strobe = new Float32Array(8 + NSTROBE * (8 + NPTS * 2 + NIPTS));
    this.frameReady = false; this.cycleReady = false; this.strobeReady = false;
    this.frameEvery = Math.round(fs / 60); this.frameCount = 0; this.vizOn = true;
    this.strobeArmed = false; this.strobeActive = false; this.strobeIdx = 0; this.strobeNextDeg = 0;
    this.lastCycleTime = -1;
    this.lvl = new Float64Array(16); this.lvlN = 0; // per-layer Σx² (Pa @1 m) for tests: 0 head 1 block 2 clutch 3 lever 4 thump 5 whine 6 cam 7 starter 8 sfx 9 shell 10 hiss 11 tailjet 12 exRad 13 inRad 14 rough
    this.stats = { nan: 0, floors: 0, cycles: 0, imep: 0, pmax: 0, thpmax: 0, ve: 0, xr: 0, misfire: 0, afterfires: 0, torque: 0, power: 0 };
    this.cycleLog = null; // optional array for tests: push per-cycle objects (allocates; tests only)
    this.time = 0; this.sampleIndex = 0;
    this.out = { pmaxAbs: 0, clip: 0 };
    this._resetState();
  }

  // ── configuration ──────────────────────────────────────────────────────────
  /** cfg = { engine (engineFor()), exhaust (buildExhaust()), intake (buildIntake()), listener? } */
  configure(cfg) {
    const e = cfg.engine, fs = this.fs;
    this.E = e; this.autoGear = -1;
    const B = e.bore / 1000, S = e.stroke / 1000, l = e.rod / 1000, r = S / 2;
    this.B = B; this.S = S; this.r = r; this.lam = r / l; this.Ap = Math.PI / 4 * B * B;
    this.Vd = this.Ap * S; this.Vc = this.Vd / (e.cr - 1);
    // V(θ), dV/dθ, d²x/dθ²-factor at 0.5°
    const NT = 1441;
    this.Vt = new Float64Array(NT + 1); this.dVt = new Float64Array(NT + 1); this.accT = new Float64Array(NT + 1);
    for (let i = 0; i <= NT; i++) {
      const th = i * 0.5 * DEG, s = Math.sin(th), c = Math.cos(th);
      const root = Math.sqrt(l * l - r * r * s * s);
      this.Vt[i] = this.Vc + this.Ap * (r * (1 - c) + l - root);
      this.dVt[i] = this.Ap * r * s * (1 + r * c / root);
      this.accT[i] = r * (c + this.lam * Math.cos(2 * th));
    }
    // valve lift tables (mm), seat-to-seat around the 1 mm-lift timing
    const v = e.valves, t = e.timing;
    // cam lift L_cam = (Lmax + lash)·sin^n(π·φ) over the seat-to-seat duration Ds; the valve moves only once the
    // lash is taken up: L = max(0, L_cam − lash). Ds is solved so that L = 1 mm exactly at the manual's 1 mm angles.
    const mk = (open1, close1, Lmax, lash) => {
      const n = 2.0, Lc = Lmax + lash;
      const phi1 = Math.asin(Math.pow(Math.min(0.95, (1 + lash) / Lc), 1 / n)) / Math.PI;
      let D1 = close1 - open1; if (D1 < 0) D1 += 720;
      const Ds = D1 / (1 - 2 * phi1), open0 = open1 - phi1 * Ds;
      const tab = new Float64Array(NT + 1);
      let first = -1, last = -1;
      for (let i = 0; i <= NT; i++) {
        let x = i * 0.5 - open0; x = ((x % 720) + 720) % 720;
        const L = x <= Ds ? Math.max(0, Lc * Math.pow(Math.sin(Math.PI * x / Ds), n) - lash) : 0;
        tab[i] = L;
      }
      // actual valve-off-seat angles (after lash) for the tick events, and seating slope (mm/rad)
      const phiL = Math.asin(Math.pow(lash / Lc, 1 / n)) / Math.PI;
      const openA = ((open0 + phiL * Ds) % 720 + 720) % 720, closeA = ((open0 + (1 - phiL) * Ds) % 720 + 720) % 720;
      const slope = Lc * n * Math.pow(Math.sin(Math.PI * phiL), n - 1) * Math.cos(Math.PI * phiL) * Math.PI / (Ds * DEG);
      void first; void last;
      return { tab, open0: openA, close0: closeA, Ds, slope: slope * DEG };
    };
    const ex = mk(180 - t.evo, 360 + t.evc, v.liftEx, v.lashEx);
    const inn = mk(360 - t.ivo, 540 + t.ivc, v.liftIn, v.lashIn);
    this.LexT = ex.tab; this.LinT = inn.tab; this.exEv = ex; this.inEv = inn;
    this._chainTable([0]);
    this.dEx = v.dEx / 1000; this.dIn = v.dIn / 1000; this.nvEx = v.nEx; this.nvIn = v.nIn;
    this.AthrEx = v.nEx * Math.PI / 4 * (0.9 * this.dEx) ** 2; this.AthrIn = v.nIn * Math.PI / 4 * (0.9 * this.dIn) ** 2;
    this.ivcDeg = 540 + t.ivc; this.evoDeg = 180 - t.evo;
    this.adv = e.advance;
    this.J = e.J; this.mRec = e.mRec;
    this.Twall = e.cooling === 'liquid' ? 420 : e.cooling === 'air-oil' ? 450 : 470;
    this.coolRing = e.cooling === 'liquid' ? 0.35 : e.cooling === 'air-oil' ? 0.75 : 1.0;
    this.eta = (e.cal && e.cal.eta) || 0.86; this.burnRef = (e.cal && e.cal.burnDeg) || 50;
    this.abyp0 = (e.cal && e.cal.abyp) || 2.5e-5;
    // per-bike scale of the cycle-to-cycle combustion variation (CAL against the proxy idle recordings: jitter/shimmer)
    this.ccvCal = (e.cal && e.cal.ccv > 0) ? e.cal.ccv : 1;
    // realism-core-4t: per-engine cal.rc over RC_DEFAULTS (PhysicalEngine runs four-strokes only; twostroke.js has its own
    // configure and never sets r4On)
    this.rc = rcFor(e); this.r4On = true;
    this.geo4 = { id: String(e.id || e.name || ''), bore: e.bore, cyl: Math.max(1, e.cylinders | 0 || 1), cooling: e.cooling, zDriven: (e.primaryTeeth && e.primaryTeeth[1]) || 70, redline: e.redline || 7000 };
    this.limFuel = this.rc.limCut === 'fuel' || (this.rc.limCut !== 'ign' && (e.fuel === 'efi'));
    this.jetKd = 1 - Math.exp(-1 / (Math.max(0.1, this.rc.jetMem) * 1e-3 * this.fs)); this.jetKa = Math.min(1, 1 - Math.exp(-1 / (Math.max(0.02, this.rc.jetAtk) * 1e-3 * this.fs))); this.tgDec = Math.exp(-1 / (this.rc.portTau * fs)); // flow-weighted mean of the port gas temperature (portRho)
    this.mRef = this.Vd * PATM / (RG * TAMB); // ambient-density charge of one cylinder (load proxy ℓ = trapped fresh / mRef)
    this.idleRpm = this.rc.idleRpm > 0 ? this.rc.idleRpm : e.idle; this.limiterRpm = e.limiter;
    this.carbType = e.carb.type; this.carbA = Math.PI / 4 * (e.carb.boreMm / 1000) ** 2 * (e.carb.type === 'dual' ? 2 : 1); this.pump = !!e.carb.pump;
    this.primaryTeeth = e.primaryTeeth[0]; this.primaryRatio = e.primaryRatio || e.primaryTeeth[1] / e.primaryTeeth[0];
    this.lashIn = v.lashIn; this.lashEx = v.lashEx;
    this.starterKind = e.starter === 'kick' ? 'kick' : 'electric';
    this.torquePeak = e.torquePeak || 55;
    // sources
    const P = e.pos;
    this.srcPos[0] = P.outlet.slice(); this.srcPos[1] = (P.outletB || P.outlet).slice();
    this.srcPos[2] = P.intake.slice(); this.srcPos[3] = P.engine.slice();
    this._configureMech();
    this.setExhaust(cfg.exhaust, true);
    this.setIntake(cfg.intake);
    this.setListener(cfg.listener || this.listener);
    this.ready = true;
  }

  setExhaust(exCfg, instant) {
    const fs = this.fs, paths = exCfg.paths;
    if (!instant && this.ready) {
      // A/B swap without clicks: (1) the new system is first driven silently by the same port mass flow for
      // 0.2 s so its standing waves and mean flow are established, (2) then it is coupled to the port and
      // crossfaded in over 0.12 s while the old system keeps being driven as a "ghost" pipe and fades out
      if (this.nExOld > 0) { this.nExOld = 0; this.fadeOld = 0; this.fadeNew = 1; }
      this.nExNext = Math.min(2, paths.length);
      for (let i = 0; i < this.nExNext; i++) { this.exNext[i].configure(paths[i], fs, NPTS, true); this.exNext[i].updateGas(this.Tport, true); }
      this.nextMeta = exCfg.meta || {}; this.nextSlot = paths[0].slot || 0; this.nextT = 0.2;
      return;
    }
    this.nExOld = 0; this.fadeOld = 0; this.fadeNew = 1; this.nExNext = 0;
    this.nEx = Math.min(2, paths.length);
    for (let i = 0; i < this.nEx; i++) this.ex[i].configure(paths[i], fs, NPTS, true);
    for (let i = 0; i < this.nEx; i++) this.ex[i].updateGas(this.Tport, true);
    this.exMeta = exCfg.meta || {};
    this.slotDiscs = paths[0].slot || 0;
    this.mdEx[0] = this.mdEx[1] = 0;
  }

  _promoteNext() {
    let tot = 0; for (let j = 0; j < this.nEx; j++) { tot += this.mdEx[j]; this.mdGhost[j] = this.mdEx[j]; }
    const t = this.exOld; this.exOld = this.ex; this.nExOld = this.nEx;
    this.ex = this.exNext; this.exNext = t; this.nEx = this.nExNext; this.nExNext = 0;
    this.fadeOld = 1; this.fadeNew = 0; this.shellSwap = true;
    this.exMeta = this.nextMeta; this.slotDiscs = this.nextSlot;
    for (let j = 0; j < this.nEx; j++) this.mdEx[j] = tot * this.ex[j].share;
  }

  setIntake(inCfg) {
    this.inC.configure(inCfg, this.fs, NIPTS, false);
    this.throttleJ = inCfg.throttleJ || 0;
    this.mouthGain = inCfg.mouthGain || 1; this.hissGain = inCfg.hissGain || 1;
    this.inMeta = inCfg.meta || {};
    this.mdIn = 0;
  }

  setListener(name) {
    const pre = LISTENER_PRESETS[name] ? name : 'rear';
    if (this.ready && pre !== this.listener) { this.lPending = pre; this.lFadeTarget = 0; return; }
    this._applyListener(pre);
  }

  _applyListener(name) {
    const L = LISTENER_PRESETS[name], fs = this.fs;
    this.listener = name; this.lHelmet = !!L.helmet; this.lOnboard = !!L.onboard;
    let pos = L.pos;
    if (!pos) { const o = this.srcPos[0]; pos = [o[0] - 0.354, o[1], o[2] + 0.354]; }
    const right = L.right;
    for (let s = 0; s < NSRC; s++) {
      for (let e = 0; e < 2; e++) {
        const side = e === 0 ? -1 : 1, eh = this.earHalf, ear = [pos[0] + right[0] * eh * side, pos[1], pos[2] + right[2] * eh * side];
        const sp = this.srcPos[s];
        const dx = ear[0] - sp[0], dy = ear[1] - sp[1], dz = ear[2] - sp[2];
        const rr = Math.max(0.25, Math.sqrt(dx * dx + dy * dy + dz * dz));
        this.lDel[s * 2 + e] = clamp(rr / C_AIR * fs, 1, DLEN - 4);
        let g = 1 / rr;
        // shadowing / directivity: exhaust outlets point rearward; the bike body shadows them from the front,
        // and a source on the far side of the centre plane is shadowed by the engine/rider. intake under the seat cover.
        let shade = 0;
        if (s <= 1 && dx > 0.4) shade += 0.55;                    // listener ahead of the outlet
        if (Math.sign(sp[2]) !== 0 && Math.sign(ear[2]) !== Math.sign(sp[2]) && Math.abs(ear[2]) > 0.3) shade += 0.3;
        if (s === 3 && dx < -1) shade += 0.25;                     // engine seen from behind: shadowed by rear wheel/rider
        if (s === 2) shade += 0.35;                                 // airbox mouth behind side covers
        const sideGain = 1 + 0.18 * side * Math.sign((ear[2] - sp[2]) * (right[2] || 1) + (ear[0] - sp[0]) * (right[0] || 0)) * Math.min(1, Math.abs(ear[2] - sp[2]) + 0.0);
        g *= clamp(sideGain, 0.75, 1.25);
        this.lGain[s * 2 + e] = g; this.lShade[s * 2 + e] = clamp(shade, 0, 0.85);
      }
    }
    this.lA = 1 - Math.exp(-TAU * 1400 / fs);
    this.helmL.lp(fs, 2800, 0.6); this.helmR.lp(fs, 2800, 0.6);
  }

  _configureMech() {
    const fs = this.fs, bs = 100 / this.E.bore, fr = this.coolRing;
    // crankcase walls, covers and cylinder barrel (piston slap, combustion roughness, rattle into the case).
    // Spectral envelope (EST): 10 anchor modes from 480 Hz (the former 6-mode set 480/905/1440/2100/3050/4400 Hz left
    // 500–1000 Hz nearly empty), normalised to the SAME total energy per unit impulse as that old set (Σ g²·τ kept).
    // Realised as BLOCK_MODES = 32 resonators, log-spaced (jittered) over 430–4900 Hz × (100 mm / bore), each carrying the
    // anchor envelope's energy (smoothed over ⅓ octave) in its share of the band. Reason (sound review, research/sounds/
    // CALIBRATION.md §8): with only 10 high-Q modes and the 6–8 slap impacts per cycle, the bank rang as a few discrete tones
    // — idle 0.5–4 kHz spectral flatness 0.27 and 17–20 dB narrow peaks (up to 28 dB on a free rev) against 0.45–0.55 and
    // 5–10 dB in every close recording. A die-cast crankcase with covers has ≈ 0.02 modes/Hz (SEA, 3–4 mm aluminium
    // panels: ~90 modes in this band). Loss factor η = 0.03 for the assembled, oil-wetted, bolted structure (engine-structure
    // literature 0.02–0.05; EST ±0.01), higher with a water jacket (air 0.03, air-oil 0.035, liquid 0.05):
    // τ = min(anchor law 30 ms·(480/f)^0.55·cooling, 1/(π f η)). Slap physics and K_SLAP are unchanged by this.
    const bf = [480, 590, 720, 905, 1120, 1440, 1780, 2100, 3050, 4400], bg = [0.7, 0.8, 0.9, 1, 0.95, 0.85, 0.7, 0.6, 0.45, 0.3];
    const cool = 0.5 + 0.8 * fr, bd = bf.map((f) => 0.03 * Math.pow(480 / f, 0.55) * cool);
    const e6 = (0.7 * 0.7 * 0.03 + 0.025 + 0.85 * 0.85 * 0.02 + 0.36 * 0.016 + 0.2025 * 0.012 + 0.09 * 0.009) * cool; // Σ g²τ of the old 6-mode set
    const dens = (f) => { let s = 0; for (let i = 0; i < 10; i++) { const z = Math.log2(f / bf[i]) * 3; s += bg[i] * bg[i] * bd[i] * Math.exp(-0.5 * z * z); } return s; };
    const NB = BLOCK_MODES, fb = new Float64Array(NB), eb = new Float64Array(NB);
    for (let i = 0; i < NB; i++) fb[i] = 430 * Math.pow(4900 / 430, (i + 0.5 + 0.35 * Math.sin(i * 2.399963)) / NB);
    let es = 0;
    for (let i = 0; i < NB; i++) { const dl = Math.log2(fb[Math.min(NB - 1, i + 1)] / fb[Math.max(0, i - 1)]) / (i === 0 || i === NB - 1 ? 1 : 2); eb[i] = dens(fb[i]) * dl; es += eb[i]; }
    const eta = 0.03 * 1.3 / cool;
    for (let i = 0; i < NB; i++) {
      const tau = Math.min(0.03 * Math.pow(480 / fb[i], 0.55) * cool, 1 / (Math.PI * fb[i] * eta));
      this.block.set(i, fs, fb[i] * bs, tau, Math.sqrt(eb[i] * e6 / es / tau));
    }
    this.slapClear = SLAP_CLEAR[this.E.cooling] || SLAP_CLEAR.air;
    const hf = [2350, 3420, 4780, 6150, 7900, 9400], hd = [0.010, 0.008, 0.006, 0.005, 0.004, 0.003], hg = [1, 0.9, 0.7, 0.5, 0.35, 0.25];
    for (let i = 0; i < 6; i++) this.head.set(i, fs, hf[i], hd[i] * (0.6 + 0.6 * fr), hg[i]);
    const cf = [1180, 1760, 2630, 3720], cd = [0.02, 0.016, 0.012, 0.009];
    for (let i = 0; i < 4; i++) this.clutchB.set(i, fs, cf[i], cd[i], 1 - i * 0.18);
    const lf = [640, 1530, 2770, 4120, 5600], ld = [0.08, 0.06, 0.045, 0.03, 0.02], lg = [0.8, 1, 0.8, 0.55, 0.35];
    for (let i = 0; i < 5; i++) this.lever.set(i, fs, lf[i], ld[i], lg[i]);
    this.thump.set(0, fs, 62, 0.09, 1); this.thump.set(1, fs, 118, 0.05, 0.8);
    // muffler shell (thin can) modes, excited by internal pressure; packing damps them
    const sf = [1350, 2100, 2900, 3800];
    for (let i = 0; i < 4; i++) this.shell.set(i, fs, sf[i], 0.012, 1 - 0.2 * i);
    this.camBP.bp(fs, 2600, 1.4);
    this.jetBP.bp(fs, 2600, 0.5); this.jetHP.hp(fs, 700, 0.7);
    this.tailBP.bp(fs, 1800, 0.55); this.tailBP2.bp(fs, 4200, 0.7); this.slotBP.bp(fs, 5200, 0.9);
    this.hissBP.bp(fs, 1600, 0.7); this.combHP.hp(fs, 900, 0.7);
    this.windL.bp(fs, 380, 0.5); this.windR.bp(fs, 420, 0.5);
    this.dcA = 1 - Math.exp(-TAU * 12 / fs);
    if (this.r4On) this._configureMech4();
  }

  /**
   * realism-core-4t (2): the head / valve-train bank and the clutch-rattle bank derived from each engine's geometry
   * instead of the fixed 2350/3420/4780/6150/7900/9400 Hz and 1180/1760/2630/3720 Hz sets (the same Hz on every bike:
   * fixed 10–15 dB lines in every free idle that none of the real idles has, AI-LISTEN-BASELINE §3 C). SYNTH-DESIGN §23.2.
   *   head bank (≤ 24 modes): valve / cam cover = simply supported Al plate a × b × coverT (an inline engine's cover spans
   *     its cylinders), head outer walls (headT), and on air / air-oil cooled engines 7 fins of graded length (cantilever
   *     strips, 1st and 2nd bending mode). Loss factors etaCover / etaHead (× 1.6 with a water jacket) / etaFin give
   *     −3 dB bandwidths of 40–200 Hz, so the dense set reads as a coloured continuum, not as lines.
   *   clutch bank (≤ 16 modes): basket = thin Al ring (radius basketR, 3.5 mm wall), ring modes n = 3…8, each split ±3.5 %
   *     by the finger slots, + clutch-cover plate modes.
   *   gains: equal modal velocity per unit impulse (a plate's point mobility is frequency-independent) × √(radiation
   *     efficiency σ = 1 / (1 + (f_c / f)²), f_c the panel's coincidence frequency); each bank normalised to the energy per
   *     unit impulse (Σ g²τ) of the old bank × headE / clutchE, so the mechanical level is kept and only its spectrum spreads.
   *   A deterministic ±4 % scatter per mode from the bike id (casting / assembly tolerances) keeps two bikes of similar
   *   size from sharing exact frequencies.
   */
  _configureMech4() {
    const fs = this.fs, G = this.geo4, rc = this.rc, B = G.bore / 1000, N = G.cyl, fr = this.coolRing;
    const liq = G.cooling === 'liquid', air = !liq;
    let hs = 2166136261; for (let i = 0; i < G.id.length; i++) { hs ^= G.id.charCodeAt(i); hs = Math.imul(hs, 16777619); }
    const jit = () => { hs ^= hs << 13; hs ^= hs >>> 17; hs ^= hs << 5; return 1 + 0.04 * (((hs >>> 0) / 4294967296) * 2 - 1); };
    const sig = (f, h) => { const r = critF(h) / f; return 1 / (1 + r * r); };
    const hm = [];
    const ca = N > 1 ? N * (B + 0.014) + 0.04 : 1.55 * B + 0.02, cb = 1.05 * B + 0.05, ct = rc.coverT / 1000;
    for (const f of plateModes(ca, cb, ct, 600, 9500, 9)) hm.push({ f, eta: rc.etaCover, w: Math.sqrt(sig(f, ct)) });
    const ha = N > 1 ? N * (B + 0.012) + 0.03 : 1.35 * B + 0.02, hb = B + 0.03, ht = rc.headT / 1000;
    for (const f of plateModes(ha, hb, ht, 800, 9500, 6)) hm.push({ f, eta: rc.etaHead * (liq ? 1.6 : 1), w: 0.8 * Math.sqrt(sig(f, ht)) });
    if (air) {
      const L0 = (rc.finL > 0 ? rc.finL : 0.30 * G.bore + 8) / 1000, t = rc.finT / 1000, k1 = 0.5596 * t * Math.sqrt(AL_E / (12 * AL_RHO));
      for (const r of [0.62, 0.7, 0.78, 0.86, 0.94, 1.02, 1.1]) {
        const L = L0 * r, f1 = k1 / (L * L);
        if (f1 >= 600 && f1 <= 9500) hm.push({ f: f1, eta: rc.etaFin, w: 0.5 * Math.sqrt(sig(f1, t)) });
        if (r >= 0.94 && 6.267 * f1 <= 9500) hm.push({ f: 6.267 * f1, eta: rc.etaFin, w: 0.35 * Math.sqrt(sig(6.267 * f1, t)) });
      }
    }
    // old head bank energy per unit impulse (Σ g²τ), the normalisation reference
    const hd = [0.010, 0.008, 0.006, 0.005, 0.004, 0.003], hg = [1, 0.9, 0.7, 0.5, 0.35, 0.25];
    let eOld = 0; for (let i = 0; i < 6; i++) eOld += hg[i] * hg[i] * hd[i] * (0.6 + 0.6 * fr);
    this.head = this._bank4(hm.slice(0, 24), eOld * rc.headE, jit);
    // clutch basket + cover
    const cm = [], Rb = (rc.basketR > 0 ? rc.basketR : clamp(1.25 * G.zDriven, 55, 90)) / 1000, hw = 0.0035;
    const kr = hw / (Rb * Rb * Math.sqrt(12)) * Math.sqrt(AL_E / AL_RHO) / TAU;
    for (let n = 3; n <= 8; n++) { const f = kr * n * (n * n - 1) / Math.sqrt(n * n + 1); for (const s of [0.965, 1.035]) if (f * s >= 600 && f * s <= 9500) cm.push({ f: f * s, eta: rc.etaClutch, w: 1 }); }
    for (const f of plateModes(2.4 * Rb + 0.03, 2.1 * Rb + 0.03, hw, 600, 9500, 6)) cm.push({ f, eta: rc.etaCover, w: 0.7 * Math.sqrt(sig(f, hw)) });
    const cd = [0.02, 0.016, 0.012, 0.009]; let eC = 0; for (let i = 0; i < 4; i++) eC += (1 - i * 0.18) ** 2 * cd[i];
    this.clutchB = this._bank4(cm.slice(0, 16), eC * rc.clutchE, jit);
    this.mech4 = { head: hm.map((m) => Math.round(m.f)), clutch: cm.map((m) => Math.round(m.f)) }; // for describe() / tests
  }
  /** build a Modal bank from {f, eta, w} with Σ g²τ = E (τ = 1/(π f η), the amplitude decay time) */
  _bank4(ms, E, jit) {
    const fs = this.fs, n = ms.length, bank = new Modal(n);
    let s = 0; const tau = ms.map((m) => 1 / (Math.PI * m.f * m.eta));
    for (let i = 0; i < n; i++) s += ms[i].w * ms[i].w * tau[i];
    const k = Math.sqrt(E / Math.max(s, 1e-12));
    for (let i = 0; i < n; i++) bank.set(i, fs, ms[i].f * jit(), tau[i], k * ms[i].w);
    return bank;
  }
  /** realism-core-4t (4): cam-chain tension proxy over the 720° cycle, |cam torque| = Σ (L + L_pre)·|dL/dθ| of every
   *  valve of every cylinder (phis = firing offsets, °), normalised to mean 1 (0.5° bins). The chain slaps against its
   *  guide where the cam torque reverses and peaks, i.e. phase-locked to the valve events. */
  _chainTable(phis) {
    const NT = this.LexT.length - 1, t = new Float64Array(NT + 1);
    for (const ph of phis) for (let i = 0; i < NT; i++) {
      const j = ((i - Math.round(ph * 2)) % NT + NT) % NT, j1 = (j + 1) % NT;
      t[i] += (this.LexT[j] + 2) * Math.abs(this.LexT[j1] - this.LexT[j]) + (this.LinT[j] + 2) * Math.abs(this.LinT[j1] - this.LinT[j]);
    }
    let m = 0; for (let i = 0; i < NT; i++) m += t[i]; m /= NT;
    for (let i = 0; i <= NT; i++) t[i] = m > 0 ? t[i % NT] / m : 1;
    this.chainT = t; this.chainG = 1;
  }

  _resetState() {
    this.th = 0.62 * TAU * 2 * 0.5; this.w = 0; this.cycBase = 0; this.cycIdx = 0;
    this.p = PATM; this.T = 330; this.V = 0; this.m = 0; this.mb = 0;
    this.burning = false; this.thB0 = 0; this.dthB = 1; this.Qcyc = 0; this.xbPrev = 0; this.mu0 = 0; this.complete = 1; this.xb = 0;
    this.mFuelUnb = 0; this.mAirEx = 0;
    this.mdEx = new Float64Array(2); this.mdGhost = new Float64Array(2); this.mdIn = 0;
    this.Tport = 650; this.egtNum = 0; this.egtDen = 0;
    this.work = 0; this.pmaxC = 0; this.thpC = 0; this.trapAir = 0; this.xrC = 0;
    this.Fpipe = 0; this.Opipe = 0; this.popE = 0; this.popRate = 0; this.popT = 0;
    this.thrS = 0; this.thrEff = 0; this.thrSlow = 0; this.slide2 = 0; this.pumpFuel = 0; this.abyp = 2.5e-5; this.abypTrim = 0;
    this.dlOn = false; this.wv = 0; this.dlPhi = 0;
    this.hissK = 1; this.rollA = 0; this.rollB = 0; this.rollKz = 0; this.rollL = 0; this.rollZ = 0; this.wanD = 0; this.wanX = 0; this.wanK = 1; this.wanT = 1; this.wanSoft = 0; this.wanSl = 0; this.wanPrev = 0; this.rcHeat = 1;
    this.Ipll = 0; this.wBins = new Float64Array(720); this.wSum = 0; this.binPrev = -1; this.wTargetPrev = 0; this.wTargetS = 0;
    this.ign = true; this.killed = false; this.limitCut = false; this.sparkSkip = false;
    this.starterOn = false; this.starterT = 0; this.kickT = -1; this.kicks = 0; this.kickRot = 0; this.startKind = ''; this.stopped = true;
    this.prevDeg = 0; this.wPrev = 0; this.accPrev = 0; this.dpPrev = 0; this.pPrev = PATM;
    this.whPh = 0; this.whPh2 = 0; this.stPh = 0; this.stPh2 = 0; this.starterAmp = 0;
    this.Tgas = 0; this.Tnet = 0; this.TnetMean = 0; this.torqueMean = 0;
    this.excHead = 0; this.excBlock = 0; this.excClutch = 0; this.excLever = 0; this.excThump = 0;
    this.hornT = 0; this.hornPh = 0;
    this.Lin = 0; this.Lex = 0; this.flags = 0; this.tnLast = 0; this.shellPrev = 0; this.sparkFlag = 0;
    this.decomp = 0; this.splMs = 0; this.splA = 0; this.splN = 0; this.splDb = 0; this.splDbA = 0;
    this.meanEx = 0; this.meanIn = 0; this.meanMech = 0;
    this.T_ivc = 330; this.p_ivc = PATM; this.V_ivc = 1e-4; this.hW = 0; this.ctrlN = 0;
    // realism-core-4t state (rings / filters exist from the constructor on; the first call comes from inside it)
    if (this.r4H) {
      this.r4H.fill(0); this.r4B.fill(0); this.r4C.fill(0); this.r4W = 0; this.rcX.fill(0);
      for (let k = 0; k < 8; k++) { this.vjF[k].reset(); this.jetF[k].reset(); this.jetG[k].reset(); }
      this.jetE.fill(0); this.jetU.fill(0);
    }
    this.popE0 = 0; this.popT = 0; this.popDur = 0.002; this.popXb = 0; this.chainG = 1; this.tgN = 900; this.tgD = 1; this.tgRef = 900;
    if (!this.ppPrev) { this.ppPrev = new Float64Array(2); this.krEx = new Float64Array(2); }
    this.ppPrev.fill(PATM); this.krEx.fill(1);
    this.thrRaw = 0; this.wMean = 0; this.egtLast = 650; this.vizBin = -1; this.limitCutNow = false; this.ignEff = true; this.portPEx = 0; this.portPIn = 0; this.oL = 0; this.oR = 0; this.portLoss = 0; this.mdExMean = 0.005; this.mHdr = 4e-4; this.mbRunner = 0; this.closedT = 0; this.wMeanPrev = 0; this.accPk = 0; this.slapSg = 0; this.slapArm = 0;
  }

  /** put the cylinder in a sensible equilibrium (and optionally pre-warm the pipe). */
  primeCylinder() {
    const deg = this._deg(this.th);
    this.V = this._tab(this.Vt, deg);
    this.p = PATM * 0.9; this.T = 360; this.m = this.p * this.V / (RG * this.T); this.mb = this.m * 0.1;
    this.abyp = this.abyp0;
  }

  // ── controls & events ──────────────────────────────────────────────────────
  setControls(rpm, throttle, load, gear, clutch, speed, running, limiter) {
    const c = this.c;
    c.rpm = rpm > 0 ? rpm : 0; c.throttle = clamp(throttle || 0, 0, 1); c.load = clamp(load || 0, -1, 1);
    c.gear = gear | 0; c.clutch = clamp(clutch == null ? 1 : clutch, 0, 1); c.speed = Math.abs(speed || 0);
    c.running = running ? 1 : 0; c.limiter = clamp(+limiter || 0, 0, 1);
    // in gear, the bike + rider (≈200 kg on a 0.33 m wheel) is reflected to the crank through the gearing; it
    // dominates the in-cycle speed swing. Used when the caller does not pass c.extraInertia explicitly.
    if (c.gear !== this.autoGear) {
      this.autoGear = c.gear;
      const E = this.E, g = c.gear;
      if (g > 0 && E) {
        const prim = +E.primaryRatio || 2.2, fd = E.finalDrive, fin = (typeof fd === 'number' ? fd : fd && fd.front ? fd.rear / fd.front : 0) || 3.0, gr = (E.ratios && E.ratios[Math.min(g, E.ratios.length) - 1]) || 1;
        const R = prim * gr * fin;
        this.autoJ = (200 * 0.33 * 0.33 + 1.2) / (R * R);
      } else this.autoJ = 0;
      if (!(this.autoJ >= 0 && this.autoJ < 10)) this.autoJ = 0;
    }
  }
  setMode(m) { this.mode = m === 'free' ? 'free' : 'follow'; this.Ipll = 0; }
  setPhysics(p) {
    for (const k in p) if (k in this.phys && typeof p[k] === 'number' && Number.isFinite(p[k])) this.phys[k] = p[k];
    // finite-amplitude (shock-forming) wave propagation in every duct: 0 = linear acoustics (default), 1 = physical
    const nl = clamp(this.phys.shock, 0, 1);
    for (const ch of [this.ex[0], this.ex[1], this.exOld[0], this.exOld[1], this.exNext[0], this.exNext[1], this.inC]) ch.nl = nl;
  }

  event(e) {
    const fs = this.fs;
    switch (e.type) {
      case 'start': {
        const kind = e.kind === 'kick' || e.kind === 'electric' ? e.kind : this.starterKind;
        this.ign = true; this.killed = false; this.startKind = kind; this.stopped = false;
        if (this.m <= 0) this.primeCylinder();
        if (kind === 'kick') { this.kicks = 0; this._kick(); }
        else { this.starterOn = true; this.starterT = 0; this.excHead += 0.12; this.excLever += 0.1; this.misc.trigger(fs, 0.06, 0.0005, 0.012, 3200, 1.2); }
        break;
      }
      case 'stop': this.ign = false; this.killed = true; this.starterOn = false; this.startKind = ''; this.kickT = -1; break;
      case 'sfx': this._sfx(e.name, e.strength == null ? 1 : +e.strength); break;
      case 'strobe': this.strobeArmed = true; break;
      case 'reset': this._resetState(); this.primeCylinder(); for (let i = 0; i < 2; i++) this.ex[i].clear(); this.inC.clear(); break;
      case 'warm': this.Tport = e.value ? 700 : 360; for (let i = 0; i < this.nEx; i++) this.ex[i].updateGas(this.Tport, true); break;
    }
  }
  _kick() {
    this.kicks++; this.kickT = 0; this.kickRot = 0;
    this.excLever += 0.9; this.excThump += 0.5; this.excBlock += 0.1;
    this.misc.trigger(this.fs, 0.15, 0.001, 0.03, 900, 0.8);
  }
  _sfx(name, s) {
    const fs = this.fs, rng = this.rng;
    s = clamp(+s || 0, 0, 2);
    switch (name) {
      // 'shift' / 'neutral': no added sound — the user wants gear changes without an artificial click (2026-12-17);
      // the engine's own rpm/load change across the shift is what you hear.
      case 'shift': case 'neutral': break;
      case 'clutch': this.excHead += 0.15 * s; this.misc.trigger(fs, 0.06 * s, 0.0005, 0.01, 4200, 1.5); break;
      case 'land': this.excThump += 2.2 * s; this.excLever += 0.25 * s; this.burst.trigger(fs, 0.5 * s, 0.002, 0.12, 380, 0.6); break;
      case 'skid': this.skid.trigger(fs, 0.3 * s, 0.03, 0.18, 900 + 500 * rng.next(), 0.7); break;
      case 'backfire': this.Fpipe += 4e-6 * s; this.Opipe += 8e-5 * s; this.popRate = 5000; break; // forced afterfire in the header
      case 'horn': this.hornT = (0.45 * fs) | 0; break;
      case 'kill': this.event({ type: 'stop' }); break;
    }
  }

  // ── helpers ────────────────────────────────────────────────────────────────
  _x(deg, degN, wrapped, dth, a) { return dth > 0 && (wrapped ? (a > deg || a <= degN) : (a > deg && a <= degN)); }
  _deg(th) { let d = (th % (4 * Math.PI)) * RAD2DEG; if (d < 0) d += 720; return d; }
  _tab(t, deg) { const x = deg * 2, i = x | 0, f = x - i; return t[i] + (t[i + 1] - t[i]) * f; }
  _advance(rpm) {
    const a = this.adv; const r0 = a[0][0], r1 = a[1][0];
    let adv = rpm <= r0 ? a[0][1] : rpm >= r1 ? a[1][1] : a[0][1] + (a[1][1] - a[0][1]) * (rpm - r0) / (r1 - r0);
    if (rpm < 700) adv = Math.min(adv, 4); // cranking: CDI retard
    return adv + this.phys.ignOffset;
  }
  _afr(rpm) {
    const t = this.thrEff, ph = this.phys;
    let afr;
    if (rpm < 700) afr = 10.5;                                     // cranking enrichment (choke / accel pump prime)
    else if (t < 0.03) afr = rpm > this.idleRpm + 900 ? 16.2 : 13.2; // pilot circuit: rich at idle, lean on the overrun
    else afr = 13.6 - 0.9 * Math.min(1, t * 1.6);                 // needle/main: 13.6 → 12.7 at WOT
    if (this.pumpFuel > 0) afr *= 1 - 0.25 * Math.min(1, this.pumpFuel);
    return afr * (1 - 0.06 * ph.jetting);
  }

  // ── realism-core-4t helpers ────────────────────────────────────────────────
  /**
   * (1) advance cylinder i's per-cycle combustion draws (SYNTH-DESIGN §23.1) and write rcOut:
   *   [0] flame-kernel (0–10 %) duration factor, log-normal, σ_k = (kerSig·(1 + kerLoad·(1 − ℓ)) + kerDil·max(0, x_r − 0.08))
   *       × phys.ccv × cal.ccv; AR(1) over cycles (cycRho): turbulence intensity / kernel convection at the plug
   *   [1] main-burn (10–90 %) duration factor, σ = burnSig·σ_k, correlated burnCorr with [0] (slow kernel → slow burn)
   *   [2] per-cycle fuel delivered / mean (λ scatter: carb wall film and droplets, or injector), AR(1) lamRho
   *   [3] spark-timing scatter, ° (later = positive)
   * Mean-preserving (E[exp(σg − σ²/2)] = 1), so the mean burn, torque and level stay where they were calibrated.
   */
  _rcDraw(i, xr, load, efi, rng) {
    const rc = this.rc, X = this.rcX, O = this.rcOut, k = this.phys.ccv * this.ccvCal;
    const sk = (rc.kerSig * (1 + rc.kerLoad * (1 - load)) + rc.kerDil * Math.max(0, xr - 0.08)) * k;
    this.rcSk = sk;
    const r = rc.cycRho, xk = r * X[i] + Math.sqrt(1 - r * r) * rng.gauss(); X[i] = xk;
    const bc = rc.burnCorr, gb = bc * xk + Math.sqrt(1 - bc * bc) * rng.gauss(), sb = rc.burnSig * sk;
    O[0] = Math.exp(sk * xk - 0.5 * sk * sk);
    O[1] = Math.exp(sb * gb - 0.5 * sb * sb);
    const sl = (efi ? rc.lamSigEfi : rc.lamSig) * k, rl = rc.lamRho, xl = rl * X[8 + i] + Math.sqrt(1 - rl * rl) * rng.gauss(); X[8 + i] = xl;
    O[2] = clamp(1 + sl * xl, 0.85, 1.15);
    O[3] = rc.ignSig * this.phys.ccv * rng.gauss();
    const sh = rc.heatSig * k; this.rcHeat = sh > 0 ? clamp(Math.exp(-sh * (0.6 * xk + 0.8 * rng.gauss()) - 0.5 * sh * sh), 0.7, 1.3) : 1;
  }
  /**
   * Follow-mode life at the control rate (both four-stroke engines). A band-limited load disturbance d (OU, wanTau)
   * moves the throttle area by wanLoad·d and, integrated through the bike's inertia (relaxation 1.5·wanTau), the speed
   * target by wanRpm·x. wanSoft is the lock's slack: 1 while the target is steady, 0 while it moves or is being caught.
   */
  _wander(dt) {
    const rc = this.rc, c = this.c, wt = c.rpm * TAU / 60;
    if (this.mode !== 'follow' || !(c.running > 0) || wt < 40) { this.wanK = 1; this.wanT = 1; this.wanSoft = 0; this.wanPrev = wt; return; }
    if (rc.wanRpm > 0 || rc.wanLoad > 0) {
      const a = dt / rc.wanTau, b = a / 1.5;
      this.wanD += -a * this.wanD + Math.sqrt(24 * a) * xs(this.xsS, 14); // unit-variance OU (uniform steps, variance 1/12)
      this.wanX += b * (1.6 * this.wanD - this.wanX);                     // ≈ unit variance: Var = 1.6²·b/(a + b)
      // no wander into the limiter; the noise is bounded at 2.5 σ; the same load disturbance moves a slow crank more (Δω/ω = ΔE/Jω²)
      const h = clamp((this.limiterRpm - c.rpm) / (0.05 * this.limiterRpm), 0, 1) * this.phys.ccv;
      this.wanK = 1 + rc.wanRpm * h * clamp(3500 / c.rpm, 1, 2) * clamp(this.wanX, -2.5, 2.5);
      this.wanT = 1 + rc.wanLoad * h * clamp(this.wanD, -2.5, 2.5);
    } else { this.wanK = 1; this.wanT = 1; }
    const sl = Math.abs(wt - this.wanPrev) / dt / wt; this.wanPrev = wt;    // relative target slew, 1/s
    this.wanSl += (sl - this.wanSl) * (sl > this.wanSl ? Math.min(1, dt / 0.02) : dt / 0.25);
    const e = (this.wMean > 1 ? this.wMean : this.w) / wt - 1, qs = this.wanSl / 0.15, qe = e / 0.06;
    this.wanSoft = 1 / ((1 + qs * qs) * (1 + qe * qe * qe * qe));
  }
  /** laminar flame-speed factor S_L(φ) / S_L(1.1) (Metghalchi–Keck shape for gasoline), floored */
  _slf(phi) { const d = phi - 1.1; return Math.max(0.35, 1 - 2.1 * d * d); }
  /** unit-variance Strouhal-band jet noise for outlet j (velocity u, radius R): one or two cascaded TPT band-passes */
  _jetN(j, u, R, fs) {
    const F = this.jetF[j], rc = this.rc;
    if ((this.sampleIndex & 7) === 0) { const fc = Math.max(60, rc.jetSt * u / (2 * R)); F.set(fs, fc, rc.jetQ); if (rc.jetOrd > 1) this.jetG[j].set(fs, fc, rc.jetQ); }
    const y = F.run(3.4641 * xs(this.xsS, 4 + j));
    return rc.jetOrd > 1 ? 1.41421 * F.nrm * this.jetG[j].run(y) : F.nrm * y;
  }
  /** (3)/(4) half-sine contact pulse of AREA A (the old one-sample impulse), duration tauMs, delay s, into a ring */
  _p4(ring, A, tauMs, delay) {
    let n = Math.round(tauMs * 1e-3 * this.fs); if (n < 2) n = 2; else if (n > 240) n = 240;
    let d = Math.round(delay * this.fs); if (d < 0) d = 0; else if (d > 700) d = 700;
    const a = A * Math.sin(Math.PI / (2 * n)), th = Math.PI / n; // Σ_k sin(π(k+½)/n) = 1 / sin(π/2n)
    let w = (this.r4W + d) & R4M;
    for (let k = 0; k < n; k++) { ring[w] += a * Math.sin(th * (k + 0.5)); w = (w + 1) & R4M; }
  }
  /** log-normal impact-amplitude factor (mean 1), σ = mechSig */
  _mj(rng) { const s = this.rc.mechSig; return Math.exp(s * rng.gauss() - 0.5 * s * s); }
  /** valve opening (lash take-up) and seating impacts of one valve set: contact pulses into the head ring, with a
   *  random level per event and, at high speed, a bounce (second seating) */
  _valve4(A, seat, rpm, rng) {
    const rc = this.rc;
    const tau = seat ? rc.seatTau : rc.lashTau;
    if (rpm > 1500) A *= Math.pow(1500 / rpm, rc.valveOil);
    if (rc.valveDeg > 0) { // the pair's second valve lands later; same total energy
      A *= 0.7071; this._p4(this.r4H, A * this._mj(rng), tau, rc.valveDeg * (0.6 + 0.8 * rng.next()) / (6 * Math.max(300, rpm)));
    }
    this._p4(this.r4H, A * this._mj(rng), tau, 0);
    if (!seat) return;
    const q = rpm / this.geo4.redline, pb = rc.bounce * q * q * q * q;
    if (pb > 0 && rng.next() < pb) this._p4(this.r4H, A * (0.2 + 0.25 * rng.next()), rc.seatTau, 0.3e-3 + 0.5e-3 * rng.next());
  }
  /** piston slap with finite contact through the oil film (twostroke.js A3 law): log-normal level, sometimes a second
   *  weaker contact; area = the old impulse K_SLAP·√(2|F|c/m) */
  _slap4(A, rng) {
    const rc = this.rc, a = A * this._mj(rng);
    this._p4(this.r4B, a, rc.slapTau, 0);
    if (rng.next() < rc.slap2) this._p4(this.r4B, a * (0.3 + 0.2 * rng.next()), rc.slapTau, 0.5e-3 + 1e-3 * rng.next());
  }

  /** intake hiss: turbulent area of the throttle jet (rc.hissA0), clamped to + 3 dB */
  _hissArea(A) { const a0 = this.rc.hissA0; return a0 > 0 ? Math.min(1.41, Math.sqrt(A * 1e6 / a0)) : 1; }
  /** rolling-contact excitation levels at the control rate. rollA: unloaded gears float in their lash and chatter at idle (short, bright
   *  impacts); that fades once the shafts run fast enough to press one flank. rollB: loaded tooth and roller contacts, ∝ speed near
   *  idle, ∝ speed^2.25 (45 log N, Anderton / Priede; the same-mic R6 ride recording rises 18–25 dB from idle to 4470 rpm) well
   *  above it, with the root of the instantaneous gear / chain load (it breathes with every compression and power stroke) and with
   *  the transmitted torque (mesh deflection). A finite contact patch averages everything shorter than its passing time, so rollB
   *  is low-passed at a corner ∝ speed (rc.rollHz). Both are exactly 0 on a crank that does not turn */
  _rollLevel(rpm) {
    const n = Math.abs(rpm), rc = this.rc; // cranking can kick back: |rpm|
    if (n < 5) { this.rollA = 0; this.rollB = 0; return; }
    const q = Math.min(2.5, n / 4000), i2 = n / 2200 * (n / 2200), s = Math.min(1, n / 700);
    const t = Math.sqrt(Math.min(10, Math.abs(this.Tgas) / this.torquePeak));
    const vA = rc.rollK * rc.rollI * s * s * (0.06 + 0.07 * t) / (1 + i2 * i2);
    const vB = rc.rollK * 0.2 * s * (q + q * q * Math.sqrt(Math.sqrt(q))) * (0.12 + 0.15 * t + 1.6 * Math.min(1.2, Math.abs(this.TnetMean) / this.torquePeak));
    this.rollA += 0.4 * (vA + 2.5 * rc.rollBr * vB - this.rollA); this.rollB += 0.4 * ((1 - rc.rollBr) * vB - this.rollB);
    const x = TAU * rc.rollHz * clamp(q, 0.5, 2) / this.fs; this.rollKz = x / (1 + x);
  }

  /** (7) post-oxidation of the header's fuel + oxygen store (cylinder i, or the single's store for i < 0) */
  _postOx(dt, Tp, i) {
    const ea = this.rc.oxEa;
    const h = Tp <= 650 ? 0 : ea > 0 ? Math.min(20, Math.exp(-ea * (1 / Tp - 1 / 950))) : clamp((Tp - 650) / 300, 0, 1); if (h <= 0) return;
    const F = i < 0 ? this.Fpipe : this.cFpipe[i], O = i < 0 ? this.Opipe : this.cOpipe[i];
    const b = Math.min(F, O / (AFR_ST * 0.23)); if (!(b > 0)) return;
    const x = b * (1 - Math.exp(-dt * h / (this.rc.oxMs * 1e-3)));
    if (i < 0) { this.Fpipe -= x; this.Opipe -= x * AFR_ST * 0.23; } else { this.cFpipe[i] -= x; this.cOpipe[i] -= x * AFR_ST * 0.23; }
  }
  /** (8) start an afterfire pocket burn: duration log-normal around popMs (turbulent flame through a 20–50 mm pocket) */
  _popStart(rng) { const s = this.rc.popSig; this.popE0 = this.popE; this.popT = 0; this.popXb = 0; this.popDur = this.rc.popMs * 1e-3 * Math.exp(s * rng.gauss() - 0.5 * s * s); }

  // ── per-cycle events ───────────────────────────────────────────────────────
  _spark(rpm) {
    const rng = this.rng, ph = this.phys;
    const m = this.m, mb = this.mb, xr = clamp(mb / Math.max(m, 1e-9), 0, 1);
    this.xrC = xr;
    const fresh = Math.max(0, m - mb);
    // realism-core-4t (1): per-cycle turbulence / mixture / spark draws (mean-preserving, see _rcDraw)
    this._rcDraw(0, xr, clamp(fresh / this.mRef, 0, 1), false, rng);
    const D = this.rcOut;
    const afr0 = this._afr(rpm), afr = afr0 / D[2];
    const slf = Math.pow(this._slf(AFR_ST / afr) / this._slf(AFR_ST / afr0), -0.7); // mixture → flame speed → burn time
    const mFuel = fresh / (afr + 1), mAir = fresh - mFuel;
    const burnable = Math.min(mFuel, mAir / AFR_ST);
    // cycle-to-cycle variation: grows with residual fraction and lean/rich deviation (Heywood ch. 9). Since
    // realism-core-4t this σ only drives the partial-burn / misfire laws below; the burn-time scatter is _rcDraw's.
    const lean = Math.max(0, afr - 15);
    const sig = (0.03 + 0.6 * Math.max(0, xr - 0.08) + 0.04 * lean) * ph.ccv * this.ccvCal;
    // flame development (0–10 %) and main burn (10–90 %) in crank degrees: both grow mildly with speed
    // (turbulence scales with piston speed but not fully) and strongly with residual dilution
    const sp = Math.min(rpm, 7000) / 6000;
    const delay = (5 + 6 * sp + 30 * xr) * D[0] * slf + D[3];
    let dur = this.burnRef * (0.62 + 0.38 * sp) * (1 + 1.4 * xr + 0.05 * lean) * D[1] * slf;
    dur = clamp(dur, 25, 140);
    // burn completeness varies cycle to cycle (mixture inhomogeneity, flame-kernel quench): the main source of the
    // cycle-to-cycle LEVEL variation (shimmer 3.5–12 % in close idle recordings, research/sounds/RECORDINGS.md) — CAL
    let complete = clamp(1 - 0.03 * sig - 0.8 * Math.max(0, sig - 0.04) * Math.abs(rng.gauss()), 0.3, 1);
    const pMis = clamp((xr - 0.40) * 1.5 + lean * 0.06, 0, 0.6) * ph.ccv;
    let fired = this.ign && !this.limitCut && this.w > 15 && burnable > 0;
    if (fired && rng.next() < pMis) { complete = rng.next() < 0.3 ? 0 : 0.15 + 0.4 * rng.next(); this.stats.misfire++; }
    if (!fired) complete = 0;
    this.complete = complete;
    this.mu0 = fresh;
    this.Qcyc = this.eta * burnable * LHV * complete * this.rcHeat;
    // what leaves at EVO unburned: fuel not burned (rich excess + incomplete) and oxygen not consumed
    // (7) an EFI limiter cuts fuel with the spark (rc.limCut 'fuel'): the cut cycle pumps out air only
    const fuelOut = this.limitCut && this.limFuel ? 0 : mFuel;
    this.mFuelUnb = fuelOut - burnable * complete;
    this.mAirEx = mAir - burnable * complete * AFR_ST;
    this.thB0 = this.th + delay * DEG;
    this.dthB = dur * DEG;
    this.burning = complete > 0;
    this.xbPrev = 0;
    this.sparkFlag = fired ? 1 : 0;
    this.flags = (fired ? 1 : 0) | (complete < 0.6 && fired ? 2 : 0) | (this.limitCut ? 8 : 0);
    // decompressor-free kick: trapped mass check for VE
    this.trapAir = mAir;
  }

  _cycleEnd() {
    const st = this.stats, Vd = this.Vd;
    if (this.r4On) { const sc = this.rc.chainSig; this.chainG = Math.exp(sc * this.nrng.gauss() - 0.5 * sc * sc); }
    const imep = this.work / Vd;
    st.cycles++; st.imep = imep; st.pmax = this.pmaxC; st.thpmax = this.thpC; st.xr = this.xrC;
    st.ve = this.trapAir / (Vd * PATM / (RG * TAMB));
    const rpm = this.w * 60 / TAU;
    const sp = 2 * this.S * rpm / 60;
    const fmep = (FMEP0 + 0.03 * sp + 0.0016 * sp * sp) * 1e5;
    st.torque = (imep - fmep) * Vd / (4 * Math.PI); st.power = st.torque * this.w;
    if (this.egtDen > 0) { const egt = this.egtNum / this.egtDen; this.egtLast = egt; }
    this.egtNum = 0; this.egtDen = 0;
    if (this.cycleLog) this.cycleLog.push({ t: this.time, rpm, imep, pmax: this.pmaxC, thpmax: this.thpC, ve: st.ve, xr: this.xrC, complete: this.complete, torque: st.torque, egt: this.egtLast || 0 });
    this.work = 0; this.pmaxC = 0; this.thpC = 0;
    // CYCLE viz block: swap
    const cb = this.cycleBack;
    cb[0] = 2; cb[1] = st.cycles; cb[2] = imep; cb[3] = st.pmax; cb[4] = st.thpmax; cb[5] = st.ve; cb[6] = st.xr; cb[7] = rpm; cb[8] = st.torque; cb[9] = this.complete;
    if (this.time - this.lastCycleTime > 0.045) {
      const t = this.cycle; this.cycle = cb; this.cycleBack = t; this.cycleReady = true; this.lastCycleTime = this.time;
    }
    // strobe capture start
    if (this.strobeArmed && !this.strobeActive) { this.strobeActive = true; this.strobeArmed = false; this.strobeIdx = 0; this.strobeNextDeg = 0; }
  }

  // Lumped loss of coherent pressure waves in the first header segment.
  // With subambient pressure at exhaust opening, the port jet initially runs
  // backwards. With a cold motored charge the dense slug mixes with hot gas.
  // A uniform-temperature line resolves neither mixing process. Use the larger
  // deficit as a proxy for mixing, without counting the same gas twice.
  // EST (no matched coast-down reference): blend from weak mixing to strong
  // separation around the critical pressure ratio (~0.54). Leave at least 20%
  // transmission per pass. The DC flow still passes through the line unchanged.
  _portLoss(p, T, Tp) {
    const ratio = Math.min(p / PATM, T / Tp);
    const x = clamp((0.8 - ratio) / 0.35, 0, 1);
    return 0.8 * x * x * (3 - 2 * x);
  }

  _evo() {
    this.portLoss = this._portLoss(this.p, this.T, this.Tport);
    // the cycle's unburned fuel and spare oxygen go into the header
    this.Fpipe += Math.max(0, this.mFuelUnb);
    this.Opipe += Math.max(0, this.mAirEx) * 0.23;
    this.mFuelUnb = 0; this.mAirEx = 0;
  }

  // ── control rate ───────────────────────────────────────────────────────────
  _control(n) {
    const c = this.c, dt = n / this.fs, ph = this.phys;
    // throttle smoothing + carburettor dynamics
    const raw = c.throttle;
    if (raw - this.thrRaw > 0.2 * dt * 60 && this.pump && raw > this.thrRaw) this.pumpFuel = Math.min(1.5, this.pumpFuel + (raw - this.thrRaw) * 2.5);
    this.thrRaw = raw;
    this.pumpFuel *= Math.exp(-dt / 0.25);
    this.thrS += (raw - this.thrS) * (1 - Math.exp(-dt / 0.01));
    if (this.carbType === 'cv') {
      // CV slide follows venturi depression with a lag (opening slower than closing)
      const tau = this.thrS > this.thrEff ? 0.11 : 0.04;
      this.thrEff += (this.thrS - this.thrEff) * (1 - Math.exp(-dt / tau));
    } else if (this.carbType === 'dual') {
      const prim = Math.min(1, this.thrS / 0.5), secT = Math.max(0, (this.thrS - 0.5) / 0.5);
      this.slide2 += (secT - this.slide2) * (1 - Math.exp(-dt / (secT > this.slide2 ? 0.14 : 0.05)));
      this.thrEff = 0.5 * prim + 0.5 * this.slide2;
    } else this.thrEff = this.thrS;
    const rpm = this.w * 60 / TAU;
    // throttle orifice area: bore × opening^1.4 + idle bypass (pilot), trimmed like an idle-air screw
    if (this.r4On) { this._wander(dt); this._rollLevel(this.w * 60 / TAU); }
    const open = Math.pow(this.thrEff, 1.4) * this.wanT;
    const Athr = this.carbA * open * 0.95 + this.abyp;
    // The intake is isothermal. Only the throttle inertance depends on opening.
    const intake = this.inC, j = this.throttleJ;
    intake.jK[j] = Athr * 0.8;
    if (intake.jt[j] === J_ORIFICE) intake.js[j] = intake.rho[j + 1] * intake.jm[j] / Math.max(1e-6, intake.jK[j]) * this.fs;
    this.hissK = this.r4On ? this._hissArea(Athr) : 1;
    // exhaust gas temperature at the port: cycle EGT smoothed by pipe thermal inertia
    const egt = this.egtLast;
    // port gas temperature: cylinder EGT less port/header heat loss, which dominates at low mass flow
    const fT = 0.35 + 0.55 * (1 - Math.exp(-this.mdExMean / 0.01));
    const target = this.w > 20 ? clamp(TAMB + (egt - TAMB) * fT, 360, 1250) : 300;
    const tau = target > this.Tport ? 2.5 : 7;
    this.Tport += (target - this.Tport) * (1 - Math.exp(-dt / tau));
    // ~3 ms for the port gas to turn over (EST 0.15 m at 50 m/s).
    const exchange = Math.min(1, dt / 0.003);
    for (let i = 0; i < this.nEx; i++) this.ex[i].updateGas(this.Tport, false, this.portLoss, exchange);
    for (let i = 0; i < this.nExOld; i++) this.exOld[i].updateGas(this.Tport, false, this.portLoss, exchange);
    for (let i = 0; i < this.nExNext; i++) this.exNext[i].updateGas(this.Tport, false, this.portLoss, exchange);
    // limiter / ignition
    const firing = this.ign && (this.mode === 'free' ? true : c.running > 0);
    // EngineSim owns ignition in follow mode. The audio crank can briefly cross the
    // threshold within a firing cycle, especially with a compliant driveline.
    if (this.mode === 'follow') this.limitCut = c.limiter > 0;
    else if (c.limiter > 0 || rpm > this.limiterRpm) this.limitCut = true;
    else if (rpm < this.limiterRpm - 180) this.limitCut = false;
    this.ignEff = firing;
    // idle-air trim (a mechanic setting the idle screw): only near idle with the throttle shut
    this.closedT = raw < 0.02 ? this.closedT + dt : 0;
    if (this.ign && raw < 0.02 && !this.starterOn && this.kickT < 0 && rpm > 600) {
      let err = 0;
      if (this.mode === 'free') {
        // settled with the throttle shut (not still falling from a blip): drive the mean speed to idle
        const settled = this.closedT > 1.5 && Math.abs(this.wMean - this.wMeanPrev) / dt < 40;
        if (settled && rpm < 3.2 * this.idleRpm) err = (this.idleRpm - this.wMean * 60 / TAU) / this.idleRpm;
      } else if (Math.abs(rpm - this.idleRpm) < 450) err = this.Ipll * this.J / 25; // positive integral torque = engine too weak
      // realism-core-4t (6): trim gain rc.idleTrim (0.12/s; was 1.5/s, an integral governor that hunted with ≈ 1.3 s
      // swells against the engine's own speed-torque slope). A carburettor idle is set by its screw; the trim only finds
      // that setting slowly, the speed wander comes from the cycle-to-cycle combustion through the flywheel.
      this.abyp = clamp(this.abyp * (1 + clamp(err, -0.3, 0.3) * dt * this.rc.idleTrim), 0.5e-6, 3e-4);
    }
    this.wMeanPrev = this.wMean;
    // starter / kick
    if (this.starterOn) {
      this.starterT += dt;
      if ((rpm > 950 && this.starterT > 0.25) || this.starterT > 5 || (this.mode === 'follow' && c.running && rpm > 900)) { this.starterOn = false; this.excLever += 0.12; }
    }
    if (this.kickT >= 0) {
      this.kickT += dt;
      if (this.kickT > 0.5 && this.kickT - dt <= 0.5) { this.excLever += 0.35; this.excHead += 0.12; } // lever returns
      if (this.kickT > 1.0) {
        if (rpm < 700 && this.kicks < 3 && this.ign) this._kick(); else this.kickT = -1;
      }
    }
    // pipe afterfire store flushes out with the flow
    // residence time of header gas = header gas mass / mean exhaust mass flow (×2 for the muffler)
    let mH = 0; const ch = this.ex[0];
    for (let i = 0; i < ch.muffler0 && i < ch.n; i++) mH += ch.rho[i] * ch.A[i] * ch.L[i];
    this.mHdr = Math.max(1e-4, mH * this.nEx);
    const tRes = clamp(2 * this.mHdr / Math.max(this.mdExMean, 1e-4), 0.03, 2.0);
    const flush = Math.exp(-dt / tRes);
    this.Fpipe *= flush; this.Opipe *= flush;
    // realism-core-4t (7): post-oxidation. In a hot header the unburnt HC / CO meeting oxygen burns slowly and continuously
    // (no flame front) on a time scale of tens of ms; only a sudden large slug (misfire, overrun) outruns it and reaches
    // the flammable pocket that pops. Without it a steady cruise's 2–4 % incomplete burn piled up into 5 pops/s.
    if (this.r4On && this.rc.oxMs > 0) this._postOx(dt, this.Tport, -1);
    // listener crossfade
    if (this.lFade !== this.lFadeTarget) {
      this.lFade += clamp(this.lFadeTarget - this.lFade, -dt / 0.03, dt / 0.03);
      if (this.lFade <= 0 && this.lPending) { this._applyListener(this.lPending); this.lPending = null; this.lFadeTarget = 1; }
    }
    // denormal hygiene
    this.ex[0].flush(); this.ex[1].flush(); this.inC.flush();
    this.head.flush(); this.block.flush(); this.clutchB.flush(); this.lever.flush(); this.thump.flush(); this.shell.flush();
    for (let k = 0; k < 2; k++) { this.vjF[k].flush(); this.jetF[k].flush(); this.jetG[k].flush(); }
  }

  // ── the sample loop ────────────────────────────────────────────────────────
  render(outL, outR, offset, n) {
    if (!this.ready) { for (let i = 0; i < n; i++) { outL[offset + i] = 0; outR[offset + i] = 0; } return; }
    if (this.m <= 0) this.primeCylinder();
    const fs = this.fs, dt = this.dt, c = this.c, ph = this.phys;
    let k = 0;
    while (k < n) {
      const blk = Math.min(CTRL - this.ctrlN, n - k);
      if (this.ctrlN === 0) this._control(CTRL);
      for (let s = 0; s < blk; s++) {
        const o = this._step(fs, dt, c, ph);
        outL[offset + k + s] = this.oL; outR[offset + k + s] = this.oR;
        void o;
      }
      k += blk; this.ctrlN = (this.ctrlN + blk) % CTRL;
    }
    // NaN watchdog (once per call)
    let bad = false;
    for (let i = 0; i < n; i++) { const a = outL[offset + i]; if (a !== a) { bad = true; break; } }
    if (bad || !(this.p === this.p) || !(this.w === this.w)) {
      this.stats.nan++;
      for (let i = 0; i < n; i++) { outL[offset + i] = 0; outR[offset + i] = 0; }
      const keepW = Number.isFinite(this.w) ? this.w : 0;
      this._resetState(); this.w = keepW; this.primeCylinder();
      for (let i = 0; i < 2; i++) this.ex[i].clear(); this.inC.clear();
    }
  }

  _step(fs, dt, c, ph) {
    const nzT = this.nzT;
    const rng = this.nrng;
    // ── crank angle & kinematics ──
    const th = this.th;
    const deg = this._deg(th);
    const V = this._tab(this.Vt, deg), dVdth = this._tab(this.dVt, deg);
    let w = this.w;
    const rpm = w * 60 / TAU;
    // valve lifts (mm) + auto-decompressor bump while cranking
    let Lex = this._tab(this.LexT, deg), Lin = this._tab(this.LinT, deg);
    if ((this.E.decomp === 'auto' || this.E.decomp === 'manual') && rpm < 650 && deg > 560 && deg < 700) {
      Lex += 0.9 * Math.sin(Math.PI * (deg - 560) / 140);
      this.decomp = 1;
    } else this.decomp = 0;
    this.Lex = Lex; this.Lin = Lin;
    const T = this.T, p = this.p;
    const g = gammaOf(T);
    // effective valve areas: Cd(L/d)·min(curtain, throat)
    const lex = Lex * 1e-3, lin = Lin * 1e-3;
    const cdEx = 0.75 * (1 - 0.15 * clamp((lex / this.dEx - 0.22) / 0.15, 0, 1));
    const cdIn = 0.72 * (1 - 0.15 * clamp((lin / this.dIn - 0.22) / 0.15, 0, 1));
    const AEx = cdEx * Math.min(this.nvEx * Math.PI * this.dEx * lex, this.AthrEx);
    const AIn = cdIn * Math.min(this.nvIn * Math.PI * this.dIn * lin, this.AthrIn);
    const gwC = clamp((g - 1.30) / 0.10, 0, 1);
    // ── exhaust port(s): Newton on p_port = patm + 2p⁻ + (c/A)·ṁ ──
    let mdExTot = 0, energyEx = 0, mbEx = 0;
    for (let j = 0; j < this.nEx; j++) {
      const ch = this.ex[j];
      const pm = ch.read();
      const CdA = AEx * ch.share;
      // realism-core-4t (7): the port's volume velocity is ṁ / ρ of the gas actually leaving the valve (cylinder gas after
      // the isentropic drop to the port pressure, T_g = T·(p_port/p)^0.25), not ṁ / ρ_pipe (the pipe at the slow Tport):
      // kr = T_g / (its own flow-weighted mean over rc.portTau), so a fired engine keeps its calibrated level while a cut cycle's cold
      // (≈ 450 K) motoring charge is pushed out as the small pumping pulse it is (it was +1…+3 dB LOUDER than a fired cycle,
      // research/sounds/notes/TOPSPEED-LIMITER-FIX.md). kr from the previous sample's port pressure (no extra Newton work).
      let kr = 1;
      if (this.rc.portRho && this.mdEx[j] > 0) { const pq = this.ppPrev[j] < p ? Math.max(0.2, this.ppPrev[j] / p) : 1; kr = clamp(T * Math.sqrt(Math.sqrt(pq)) / this.tgRef, 0.35, 2.5); }
      const cA = ch.c[0] / ch.A[0] * kr, Tp = ch.T[0];
      let md = this.mdEx[j];
      if (CdA > 1e-9) {
        for (let it = 0; it < 3; it++) {
          let pp = PATM + 2 * pm + cA * md; if (pp < 15000) pp = 15000;
          ofl(CdA, p, T, pp, Tp, gwC); const f0 = md - OF[0];
          const h = 1e-6 + Math.abs(md) * 1e-3;
          let pp2 = pp + cA * h; if (pp2 < 15000) pp2 = 15000;
          ofl(CdA, p, T, pp2, Tp, gwC); const f1 = md + h - OF[0];
          const d = (f1 - f0) / h;
          md -= f0 / (d > 1 ? d : 1);
        }
      } else md = 0;
      if (md <= 0) kr = 1;
      this.mdEx[j] = md; this.krEx[j] = kr; this.ppPrev[j] = PATM + 2 * pm + cA * md;
      if (md > 0 && j === 0) { const dec = this.tgDec, Tg = kr * this.tgRef; this.tgN = this.tgN * dec + md * Tg; this.tgD = this.tgD * dec + md; this.tgRef = clamp(this.tgN / this.tgD, 300, 2000); }
      // valve jet noise injected at the port (Lighthill scaling of an in-duct jet): p_rms ∝ ρ_j·U⁴/c²·√(A_jet/A_duct),
      // U = jet velocity through the valve gap from the cylinder-to-port pressure drop (capped at the choked value).
      // It is loud in the short blowdown burst (high Δp) and quiet in the displacement phase (Δp ≈ 0); the old ṁ² law
      // made the displacement phase (larger ṁ, no pressure drop) the noisiest part of the cycle (research/sounds/CALIBRATION.md)
      // realism-core-4t (1)/(5): the same Lighthill amplitude, but the noise is an independent stream (the shared 2^18
      // table looped every ≈ 1.4 s) shaped by a Strouhal band at St·U/D_h, D_h = 2 × valve lift (annular curtain gap): the
      // hiss of each blow-down sweeps from very high (choked, small lift) down as the valve opens and the jet slows.
      let jn = 0, U = 0, jA = 0;
      if (md > 0 && CdA > 1e-9) {
        const pp = PATM + 2 * pm + cA * md, dpv = p - pp;
        if (dpv > 0) {
          const rj = p / (RG * T), cs2 = 2 * g / (g + 1) * RG * T;
          const U2 = Math.min(2 * dpv / rj, cs2), cp2 = ch.c[0] * ch.c[0];
          jA = K_VJ * rj * U2 * U2 / cp2 * Math.sqrt(CdA / ch.A[0]) * ph.noiseGain; U = Math.sqrt(U2);
        }
      }
      {
        const F = this.vjF[j];
        if ((this.sampleIndex & 7) === 0 && U > 1) F.set(fs, this.rc.vjSt * U / Math.max(3e-4, 2 * lex), this.rc.vjQ);
        // unit-variance band noise × the old table noise rms (1/√3), so the rms law is unchanged
        // (the band runs only while the valve jet flows: saves CPU and keeps MultiEngine N = 1 identical, MC0)
        if (jA !== 0) jn = jA * this.rc.vjK * 0.5774 * F.nrm * F.run(3.4641 * xs(this.xsS, 1 + j));
      }
      const fin = CdA > 1e-9 ? pm + ch.Z[0] * kr * (md / ch.rho[0]) : pm;
      ch.portIn = fin + jn;
      mdExTot += md;
      if (md > 0) { energyEx -= md * T; mbEx -= md * this.mb / Math.max(this.m, 1e-9); }
      else { energyEx -= md * Tp; mbEx -= md; }
    }
    // ── intake port ──
    const ci = this.inC;
    const pmi = ci.read();
    let mi = this.mdIn;
    const cAi = ci.c[0] / ci.A[0], Ti = ci.T[0];
    if (AIn > 1e-9) {
      for (let it = 0; it < 3; it++) {
        let pp = PATM + 2 * pmi - cAi * mi; if (pp < 8000) pp = 8000;
        ofl(AIn, pp, Ti, p, T, mi >= 0 ? 1 : gwC); const f0 = mi - OF[0];
        const h = 1e-6 + Math.abs(mi) * 1e-3;
        let pp2 = pp - cAi * h; if (pp2 < 8000) pp2 = 8000;
        ofl(AIn, pp2, Ti, p, T, mi >= 0 ? 1 : gwC); const f1 = mi + h - OF[0];
        const d = (f1 - f0) / h;
        mi -= f0 / (d > 1 ? d : 1);
      }
    } else mi = 0;
    this.mdIn = mi;
    const finI = AIn > 1e-9 ? pmi - ci.Z[0] * (mi / ci.rho[0]) : pmi;
    // ── combustion heat release (Wiebe a=5, m=2) ──
    let dQc = 0;
    if (this.burning && th >= this.thB0) {
      const x = (th - this.thB0) / this.dthB;
      const xb = 1 - Math.exp(-5 * x * x * x);
      const dx = xb - this.xbPrev;
      dQc = this.Qcyc * dx;
      this.mb += this.mu0 * this.complete * dx;
      this.xbPrev = xb; this.xb = xb;
      if (x > 1.6) this.burning = false;
    } else if (!this.burning) this.xb = 0;
    // ── wall heat (Woschni), h every 4 samples ──
    if ((this.sampleIndex & 3) === 0) {
      const Sp = Math.max(0.5, 2 * this.S * Math.abs(rpm) / 60);
      const closed = Lex < 0.05 && Lin < 0.05;
      let wv = (closed ? 2.28 : 6.18) * Sp;
      if (closed && this.burning) {
        const pmot = this.p_ivc * Math.pow(this.V_ivc / V, 1.32);
        wv += 3.24e-3 * this.Vd * this.T_ivc / (this.p_ivc * this.V_ivc) * Math.max(0, p - pmot);
      }
      this.hW = 3.26 * Math.pow(this.B, -0.2) * Math.pow(p * 1e-3, 0.8) * Math.pow(T, -0.55) * Math.pow(wv, 0.8);
    }
    const Awall = 2.2 * this.Ap + Math.PI * this.B * (V - this.Vc) / this.Ap;
    const dQw = this.hW * Awall * (T - this.Twall) * dt;
    // blow-by to the crankcase (BLOWBY_AREA effective: ≈1 % of the inducted mass at WOT, a healthy engine)
    let mbb = 0; if (p > PATM) { ofl(BLOWBY_AREA, p, T, PATM, TAMB, gwC); mbb = OF[0]; }
    // ── first law ──
    const dmEx = -mdExTot * dt, dmIn = mi * dt, dmBB = -mbb * dt;
    const TsrcIn = mi >= 0 ? Ti : T;
    // next crank angle & volume
    const dth = w * dt;
    const thN = th + dth;
    const degN = this._deg(thN);
    const VN = this._tab(this.Vt, degN);
    const dV = VN - V;
    const dp = ((g - 1) * (dQc - dQw) + g * RG * (energyEx * dt + TsrcIn * dmIn + T * dmBB) - g * p * dV) / V;
    let pN = p + dp;
    let mN = this.m + dmEx + dmIn + dmBB;
    // composition
    // intake back-flow carries burned gas into the runner; it is re-inducted first on the next inflow
    let mbInFlow = 0;
    if (mi < 0) { const x = -mi * dt * this.mb / Math.max(this.m, 1e-9); this.mbRunner += x; mbInFlow = -x; }
    else if (mi > 0 && this.mbRunner > 0) { const x = Math.min(this.mbRunner, mi * dt); this.mbRunner -= x; mbInFlow = x; }
    let mbN = this.mb + mbEx * dt + mbInFlow + dmBB * this.mb / Math.max(this.m, 1e-9);
    if (mN < 1e-7) { mN = 1e-7; this.stats.floors++; }
    if (pN < 5000) { pN = 5000; this.stats.floors++; }
    mbN = clamp(mbN, 0, mN);
    let TN = pN * VN / (mN * RG);
    if (TN < 200) { TN = 200; pN = mN * RG * TN / VN; } else if (TN > 3500) { TN = 3500; pN = mN * RG * TN / VN; }
    // overlap short-circuit: fresh charge blown straight through into the header → afterfire fuel
    if (mdExTot > 0 && mi > 0) {
      const freshFrac = 1 - this.mb / Math.max(this.m, 1e-9);
      const afr = 14;
      this.Fpipe += mdExTot * dt * freshFrac / (afr + 1);
      this.Opipe += mdExTot * dt * freshFrac * 0.23 * afr / (afr + 1);
    }
    if (mdExTot > 0) { this.egtNum += mdExTot * T; this.egtDen += mdExTot; }
    this.mdExMean += (mdExTot - this.mdExMean) * 2e-4;
    this.work += p * dV;
    if (p > this.pmaxC) { this.pmaxC = p; this.thpC = deg < 360 ? deg : deg - 720; }
    this.p = pN; this.T = TN; this.m = mN; this.mb = mbN; this.V = VN;
    // ── afterfire in the header ──
    let popQ = 0;
    if (this.popE > 0) {
      // heat release of the burning parcel → volume source (m³/s) at the pop junction. realism-core-4t (8): a Wiebe burn
      // (a = 5, m = 2) over the pocket's own burn time popDur (log-normal around rc.popMs) instead of an instantaneous
      // onset with a 0.6 ms decay: the step onset was radiated by the outlet's dQ/dt as a one-sample spark
      this.popT += dt;
      const x = this.popT / this.popDur, xb = x >= 1.6 ? 1 : 1 - Math.exp(-5 * x * x * x);
      const dE = Math.min(this.popE, this.popE0 * (xb - this.popXb)); this.popXb = xb;
      this.popE -= dE;
      popQ = (0.3 / (1.3 * PATM)) * dE / dt * ph.popScale;
      if (x >= 1.6 || this.popE < 1e-6) this.popE = 0;
    } else {
      // fresh fuel + oxygen parcels mixed into the header gas: ignite only above a flammability threshold
      // (stoichiometric-mixture mass fraction of the header gas) and only in a hot pipe
      const burnable = Math.min(this.Fpipe, this.Opipe / (AFR_ST * 0.23));
      const conc = burnable * (1 + AFR_ST) / this.mHdr;
      // the fresh charge is cold (≈350 K): a header flooded with it is quenched below auto-ignition
      const Tmix = this.Tport - Math.min(1, conc * 1.6) * (this.Tport - 350);
      const hot = clamp((Tmix - 640) / 220, 0, 1);
      const cth = this.rc.popConc;
      if (conc > cth && hot > 0) {
        const rate = 300 * (conc - cth) * hot * hot + this.popRate;
        if (rng.next() < rate * dt) {
          const frac = 0.4 + 0.55 * rng.next();
          const b = burnable * frac;
          this.popE = b * LHV * 0.8; this._popStart(rng);
          this.Fpipe -= b; this.Opipe -= b * AFR_ST * 0.23;
          this.stats.afterfires++; this.flags |= 4; this.popRate = 0;
          this._p4(this.r4B, 0.02, 1.0, 0);
        }
      } else if (this.popRate > 0 && burnable > 1e-8) {
        const b = burnable; this.popE = b * LHV * 0.8; this._popStart(rng); this.Fpipe -= b; this.Opipe -= b * AFR_ST * 0.23; this.popRate = 0; this.stats.afterfires++; this.flags |= 4;
      }
    }
    // ── exhaust network(s) ──
    let radEx0 = 0, radEx1 = 0, portP = 0;
    for (let j = 0; j < this.nEx; j++) {
      const ch = this.ex[j];
      const r = ch.scatter(ch.portIn, j === 0 ? popQ : popQ * 0.0, fs);
      // tailpipe / disc-slot jet noise ∝ u⁴ (Lighthill), pulse-gated by the physical outflow velocity
      let u = ch.uOut > 0 ? Math.min(ch.uOut, 320) : 0;
      if (this.nExOld > 0) { const o = this.exOld[j < this.nExOld ? j : 0]; u = u * this.fadeNew + (o.uOut > 0 ? Math.min(o.uOut, 320) : 0) * this.fadeOld; }
      const u2 = u * u;
      let jet = 2.5e-8 * u2 * u * (u + this.rc.regU) * ch.outR * 2 * ph.noiseGain;
      if (this.slotDiscs > 0 && j === 0) jet *= 2.2;
      // realism-core-4t (5): Lighthill amplitude as before (same total rms: 0.344 = rms of the old 1.8 + 0.6 × 4.2 kHz
      // band-pair on the table noise), spectrum = a Strouhal hump at St·u/D_out that follows the instantaneous outflow:
      // ≈ 0.4–1.5 kHz in a cruise pulse instead of a fixed 1.8 / 4.2 kHz slab (4–8 kHz was above 2–4 kHz on the big
      // singles' cruise, the opposite of every recording). Independent noise stream.
      // plume memory: the mixing-noise source is the turbulent plume 5–20 D downstream, which keeps a puff's turbulence
      // for its convection time (≈ jetMem ms for a 38 mm pipe, ∝ D): the noise decays after each blow-down instead of
      // switching off with the outlet velocity (the old law was gated on / off at the firing rate: hfLock 0.9 vs ≤ 0.4)
      const kd = this.jetKd * 0.038 / Math.max(0.008, 2 * ch.outR), Pj = jet * jet, Ej = this.jetE;
      const ka = this.jetKa * 0.038 / Math.max(0.008, 2 * ch.outR);
      Ej[j] += (Pj - Ej[j]) * (Pj > Ej[j] ? ka : kd);
      const uv = this.jetU; uv[j] += (u - uv[j]) * (u > uv[j] ? ka : kd);
      const tn = Ej[j] > 0 ? Math.sqrt(Ej[j]) * this.rc.jetK * 0.344 * this._jetN(j, uv[j], ch.outR, fs) : 0; // (as MultiEngine: MC0)
      if (j === 0) { radEx0 = r * this.fadeNew + tn; this.tnLast = tn; } else radEx1 = r * this.fadeNew + tn;
      if (j === 0) portP = ch.portIn + ch.bo[0];
    }
    if (this.nExOld > 0) {
      let ro = 0;
      // the outgoing system keeps being driven by the same port mass flow while it fades (a "ghost" pipe):
      // cutting its input would launch a pressure step down the pipe that radiates as a click
      // realism-core-4t: the ghost keeps its OWN port boundary (valve orifice to the same cylinder, its own flow, which
      // does not act back on the cylinder), so the outgoing system just continues as it was instead of switching from a
      // pressure-coupled port to a forced flow at the promotion. The forced flow (old law) drove the outgoing pipe's open
      // end into −140 m/s inflow on some firing phases → a 30 Pa spike 2–3 ms after the swap (engine-lab-test A/B swaps
      // 10× the steady p99.9 on the DR650SE / XR650L / NX650 at the test's exact phase; 1.3–1.9× at others, also before).
      for (let j = 0; j < this.nExOld; j++) {
        const ch = this.exOld[j]; const pm = ch.read();
        const CdA = AEx * ch.share, kr = this.krEx[0], cA = ch.c[0] / ch.A[0] * kr, Tp = ch.T[0];
        let md = this.mdGhost[j];
        if (CdA > 1e-9) {
          for (let it = 0; it < 3; it++) {
            let pp = PATM + 2 * pm + cA * md; if (pp < 15000) pp = 15000;
            ofl(CdA, p, T, pp, Tp, gwC); const f0 = md - OF[0];
            const h = 1e-6 + Math.abs(md) * 1e-3;
            let pp2 = pp + cA * h; if (pp2 < 15000) pp2 = 15000;
            ofl(CdA, p, T, pp2, Tp, gwC); const f1 = md + h - OF[0];
            const d = (f1 - f0) / h;
            md -= f0 / (d > 1 ? d : 1);
          }
        } else md = 0;
        this.mdGhost[j] = md;
        ro += ch.scatter(CdA > 1e-9 ? pm + ch.Z[0] * (md > 0 ? kr : 1) * (md / ch.rho[0]) : pm, 0, fs);
      }
      radEx0 += ro * this.fadeOld;
      this.fadeOld -= dt / 0.12;
      if (this.fadeOld <= 0) { this.fadeOld = 0; this.nExOld = 0; }
    }
    if (this.nExNext > 0) {
      for (let j = 0; j < this.nExNext; j++) {
        const ch = this.exNext[j]; const pm = ch.read();
        const md = mdExTot * ch.share;
        ch.scatter(pm + ch.Z[0] * this.krEx[0] * (md / ch.rho[0]), 0, fs);
      }
      this.nextT -= dt;
      if (this.nextT <= 0) this._promoteNext();
    }
    if (this.fadeNew < 1) this.fadeNew = Math.min(1, this.fadeNew + dt / 0.12);
    // ── intake network ──
    // venturi hiss ∝ throat velocity², injected at the throttle orifice side of the runner
    const radIn = ci.scatter(finI, 0, fs);
    const uthr = Math.abs(ci.jq[this.throttleJ]) / Math.max(1e-6, ci.jK[this.throttleJ]);
    const hiss = this.hissK * 4.5e-6 * Math.min(uthr, 300) * Math.min(uthr, 300) * this.hissGain * ph.noiseGain * this.hissBP.run(nzT[(this.nzI = (this.nzI + 1) & NZM)]);
    // ── crank dynamics ──
    const Tgas = (p - PATM) * dVdth;
    const acc = this._tab(this.accT, deg);
    const Tin = -this.mRec * w * w * acc * dVdth / this.Ap;
    const Sp = 2 * this.S * Math.abs(rpm) / 60;
    const fmep = (FMEP0 + 0.03 * Sp + 0.0016 * Sp * Sp) * 1e5;
    const sgn = w > 0 ? Math.min(1, w / 4) : Math.max(-1, w / 4);
    const Tfric = fmep * this.Vd / (4 * Math.PI) * sgn;
    let Tstart = 0;
    if (this.starterOn) {
      const ws = 80; // starter free speed at the crank (rad/s ≈ 760 rpm)
      Tstart = 62 * Math.max(0, 1 - w / ws);
      this.starterAmp += (Tstart / 62 - this.starterAmp) * 0.002;
    } else this.starterAmp *= 0.9995;
    if (this.kickT >= 0 && this.kickT < 0.32 && this.kickRot < 2.4 * TAU) {
      Tstart += 95 * Math.sin(Math.PI * Math.min(1, this.kickT / 0.32));
      this.kickRot += Math.max(0, dth);
    }
    const Jeff = this.J * this.phys.flywheel + (c.extraInertia > 0 ? c.extraInertia : this.autoJ) * c.clutch;
    let Tload = 0, Tpll = 0;
    if (this.mode === 'free') {
      Tload = c.loadTorque * c.clutch * (w > 0 ? 1 : 0);
    } else {
      // PLL: cycle-mean speed (exact 720° moving average) locked to EngineSim.rpm
      const wt = c.rpm * TAU / 60 * this.wanK;
      this.wTargetS += (wt - this.wTargetS) * 0.0015;
      const bin = deg | 0;
      if (bin !== this.binPrev) {
        let b = this.binPrev < 0 ? bin : (this.binPrev + 1) % 720, guard = 0;
        while (guard++ < 720) { this.wSum += w - this.wBins[b]; this.wBins[b] = w; if (b === bin) break; b = (b + 1) % 720; }
        this.binPrev = bin;
      }
      const wMean = w > 40 ? this.wSum / 720 : w;
      const active = wt > 25 || (c.running && wt > 5);
      if (active) {
        const tp = clamp(1.3 * 4 * Math.PI / Math.max(wt, 30), 0.05, 0.25) + this.rc.pllSoft * this.wanSoft;
        // with the two-mass driveline the PLL (= EngineSim moving the bike) senses the vehicle side, which carries no
        // firing ripple; sensing the crank's 720° mean through the spring made a loop that self-oscillated
        const e = wt - (this.dlOn ? this.wv : wMean);
        this.Ipll = clamp(this.Ipll + e / (tp * tp * 3) * dt, -8000, 8000);
        const ff = (this.wTargetS - this.wTargetPrev) * fs;
        this.wTargetPrev = this.wTargetS;
        Tpll = Jeff * (e / tp + this.Ipll + clamp(ff, -3000, 3000));
        Tpll = clamp(Tpll, -450, 450);
      } else { this.Ipll *= 0.999; }
    }
    this.wMean = this.mode === 'free' ? this.wMean + (w - this.wMean) * (dt / 0.12) : this.wSum / 720;
    let wN;
    const Jv = Jeff - this.J * this.phys.flywheel;
    if (this.r4On && this.rc.dlHz > 0 && Jv > 0.01) {
      // realism-core-4t (1): two-mass driveline. Crank (J) ↔ spring k + damper d ↔ vehicle side (Jv, at crank speed).
      // The PLL / load act on the vehicle side; the crank sees gas, inertia, friction and the shaft torque.
      const Jc = this.J * this.phys.flywheel * (1 + this.rc.dlJg), om = TAU * this.rc.dlHz, k = Jc * om * om, d = 2 * this.rc.dlZeta * Math.sqrt(k * Jc);
      if (!this.dlOn) { this.dlOn = true; this.wv = w; this.dlPhi = clamp(this.TnetMean, -300, 300) / k; }
      const Td = k * this.dlPhi + d * (w - this.wv);
      wN = w + (Tgas + Tin - Tfric + Tstart - Td) / Jc * dt;
      this.wv += (Td - Tload + Tpll) / Math.max(0.005, Jv - this.J * this.phys.flywheel * this.rc.dlJg) * dt;
      this.dlPhi += (w - this.wv) * dt;
    } else {
      this.dlOn = false;
      wN = w + (Tgas + Tin - Tfric - Tload + Tstart + Tpll) / Jeff * dt;
    }
    if (wN < 0) wN *= 0.9; // reversing off compression (rock-back) is damped quickly
    if (!this.starterOn && this.kickT < 0 && Math.abs(wN) < 2 && (this.mode === 'free' ? true : c.rpm < 50) && !this.burning) {
      if (Math.abs(Tgas) < 25) { wN = 0; this.stopped = true; }
    } else if (Math.abs(wN) > 2) this.stopped = false;
    this.Tgas = Tgas; this.Tnet = Tgas + Tin - Tfric;
    this.TnetMean += (Tgas - Tfric - this.TnetMean) * (dt / 0.3);
    this.w = wN;
    this.th = th + dth;
    // ── cycle events ──
    const prev = this.prevDeg;
    const wrapped = dth > 0 && degN < deg;
    const adv = this._advance(rpm);
    if (this._x(deg, degN, wrapped, dth, 720 - adv) || (adv <= 0 && this._x(deg, degN, wrapped, dth, -adv))) {
      this.limitCutNow = this.limitCut;
      this._spark(rpm);
      // remember IVC state for Woschni's motored-pressure term
    }
    if (this._x(deg, degN, wrapped, dth, this.ivcDeg % 720)) { this.T_ivc = TN; this.p_ivc = pN; this.V_ivc = VN; }
    if (this._x(deg, degN, wrapped, dth, this.evoDeg)) this._evo();
    if (wrapped) { this._cycleEnd(); }
    void prev;
    this.prevDeg = degN;
    // ── mechanical noise (event-driven) ──
    const wa = Math.abs(w);
    const lash = ph.lashScale;
    // realism-core-4t (3)/(4): every valve event is a finite contact pulse (lash take-up lashTau, seating seatTau) with a
    // random level, plus a bounce at high speed; the impulse (area) of each is the old one-sample kick
    if (this._x(deg, degN, wrapped, dth, this.exEv.open0)) this._valve4(0.0018 * this.lashEx * 1000 * wa * lash, false, rpm, rng);
    if (this._x(deg, degN, wrapped, dth, this.inEv.open0)) this._valve4(0.0014 * this.lashIn * 1000 * wa * lash, false, rpm, rng);
    if (this._x(deg, degN, wrapped, dth, this.exEv.close0)) this._valve4(0.00055 * this.exEv.slope * wa, true, rpm, rng);
    if (this._x(deg, degN, wrapped, dth, this.inEv.close0)) this._valve4(0.00045 * this.inEv.slope * wa, true, rpm, rng);
    // piston slap at EVERY reversal of the side thrust (not only at firing TDC): F_side = F_axial·tanφ with F_axial = gas
    // force − reciprocating inertia force. The sign flips at each TDC/BDC and where gas and inertia forces cross (≈ 6 per
    // cycle at idle, 6–8 at speed). ≈ 6° after the flip the piston has crossed its skirt clearance c and strikes the liner at
    // v = √(2·|F_side|·c/m_p) (free flight under the side force; m_p ≈ 0.7 × the reciprocating mass). Impact energy grows
    // ∝ ω² for the inertia-driven reversals → mechanical noise ∝ ≈ 30·log(rpm), as measured on engines. Replaces the old
    // single firing-TDC impulse ∝ (p − p_atm). CAL: K_SLAP.
    {
      const sn = Math.sin(th), lam = this.lam;
      const Fax = (p - PATM) * this.Ap - this.mRec * w * w * this._tab(this.accT, deg);
      const Fs = Fax * lam * sn / Math.sqrt(1 - lam * lam * sn * sn);
      const sg = Fs > 0 ? 1 : -1;
      // realism-core-4t: the crossing angle scatters with the piston's secondary motion (rc.slapDeg), the impact is a
      // finite contact pulse with a random level (_slap4)
      if (sg !== this.slapSg) { this.slapSg = sg; this.slapArm = clamp(6 + this.rc.slapDeg * rng.gauss(), 2, 12) * DEG; }
      if (this.slapArm > 0) {
        this.slapArm -= dth;
        if (this.slapArm <= 0) this._slap4(K_SLAP * Math.sqrt(2 * Math.abs(Fs) * this.slapClear / (0.7 * this.mRec)), rng);
      }
    }
    // combustion roughness: pressure-rise jerk d²p/dt² into the block
    const dpS = pN - this.pPrev; const d2 = dpS - this.dpPrev; this.dpPrev = dpS; this.pPrev = pN;
    const rough = this.combHP.run(d2) * K_ROUGH * this.rc.roughK;
    // neutral (clutch-basket / primary backlash) rattle: in neutral with the clutch in, the free gear train floats in its
    // backlash; every reversal of the crank acceleration throws it across the gap and it strikes the other flank. The
    // strike velocity ≈ √(2·α·backlash) grows with the PEAK angular acceleration of the phase that just ended (at the
    // sign change itself α ≈ 0 — the old excitation used that value and was inaudible, ≈ 4 dB). CAL: K_RATTLE.
    const accW = wN - w, aAbs = Math.abs(accW) * fs;
    if (aAbs > this.accPk) this.accPk = aAbs;
    if ((accW > 0) !== (this.accPrev > 0)) {
      // neutral rattle, and realism-core-4t: in gear the driveline backlash rattles too while the transmitted torque is
      // near zero (light throttle / transitions, below 3500 rpm; rc.gearRattle × the neutral law). Contact pulses 0.15 ms.
      let ra = 0;
      if (c.gear === 0 && c.clutch > 0.5 && rpm > 600 && rpm < 2200) ra = K_RATTLE * Math.sqrt(this.accPk) * Math.min(1, (2200 - rpm) / 400);
      else if (c.gear > 0 && c.clutch > 0.5 && rpm > 900 && rpm < 3500) ra = this.rc.gearRattle * K_RATTLE * Math.sqrt(this.accPk) * clamp(1 - Math.abs(this.TnetMean) / (0.12 * this.torquePeak), 0, 1) * Math.min(1, (3500 - rpm) / 1500);
      if (ra > 0) this._p4(this.r4C, ra * this._mj(rng), this.rc.rattleTau, 0);
      this.accPk = 0;
    }
    this.accPrev = accW;
    const noise = 2 * xs(this.xsS, 0);
    const K = MECH, lv = this.lvl;
    // contact-pulse rings → excitation of this sample (realism-core-4t)
    const rW = this.r4W, eH = this.r4H[rW], eB = this.r4B[rW], eC = this.r4C[rW];
    this.r4H[rW] = 0; this.r4B[rW] = 0; this.r4C[rW] = 0; this.r4W = (rW + 1) & R4M;
    // valve train: ticks ring the head/rocker-cover modes (air-cooled fins ring longer)
    const head = K.head * this.head.run((this.excHead + eH) * (1 + 0.5 * noise)); this.excHead = 0;
    // structure: piston slap impulses + combustion roughness (d²p/dt²) through the block modes
    const block = K.block * this.block.run(this.excBlock + eB + rough + this.rollA * (noise - 0.65 * this.rollZ) + this.rollB * (this.rollL += this.rollKz * (noise - this.rollL))); this.rollZ = noise; this.excBlock = 0;
    const clutch = K.clutch * this.clutchB.run(this.excClutch + eC); this.excClutch = 0;
    const lever = K.lever * this.lever.run(this.excLever); this.excLever = 0;
    const thump = K.thump * this.thump.run(this.excThump); this.excThump = 0;
    // primary gear whine (real drive-gear tooth count) ∝ transmitted torque; gearbox mesh in gear
    const crankHz = wa / TAU;
    this.whPh += crankHz * this.primaryTeeth * dt; if (this.whPh > 1) this.whPh -= 1;
    const whAmp = K.whine * (0.25 + Math.min(1.5, Math.abs(this.TnetMean) / this.torquePeak)) * Math.min(1, rpm / 1500);
    let whine = whAmp * Math.sin(TAU * this.whPh);
    if (c.gear > 0 && c.clutch > 0.5) {
      this.whPh2 += crankHz / this.primaryRatio * 17 * dt; if (this.whPh2 > 1) this.whPh2 -= 1;
      whine += whAmp * 0.7 * Math.sin(TAU * this.whPh2);
    }
    // cam chain: realism-core-4t (4) — the band noise is modulated by the chain tension (|cam torque| over the cycle,
    // _chainTable, depth rc.chainMod) and a per-cam-revolution slap level (rc.chainSig): phase-locked, varying per cycle
    const ctb = this.chainT, cx = deg * 2, cj = cx | 0, cten = ctb[cj] + (ctb[cj + 1] - ctb[cj]) * (cx - cj);
    const cam = K.cam * Math.min(1.2, rpm / 4000) * this.camBP.run(noise) * (1 - this.rc.chainMod + this.rc.chainMod * cten * this.chainG);
    const ring = this.coolRing * 0.6 + 0.4;
    const mech = (head + block + clutch + cam) * ring + whine + lever + thump;
    // starter motor (commutator buzz + reduction whine), pitch from the REAL crank speed
    let st = 0;
    if (this.starterAmp > 0.002) {
      const mHz = Math.max(0, w) / TAU * 26;
      this.stPh += mHz * dt; if (this.stPh > 1) this.stPh -= 1;
      this.stPh2 += mHz * 9 * dt; if (this.stPh2 > 1) this.stPh2 -= 1;
      st = K.starter * this.starterAmp * ((this.stPh * 2 - 1) * 0.5 + 0.35 * Math.sin(TAU * this.stPh2) + 0.2 * noise);
    }
    // sfx
    let sfx = K.sfx * (0.3 * this.misc.run(noise) + 0.5 * this.burst.run(noise) + 0.3 * this.skid.run(noise));
    if (this.hornT > 0) {
      this.hornT--; this.hornPh += 420 * dt; if (this.hornPh > 1) this.hornPh -= 1;
      sfx += K.horn * (this.hornPh < 0.5 ? 1 : -1) * Math.min(1, this.hornT / 400);
    }
    // muffler shell ring excited by the can's internal pressure fluctuation
    const ch0 = this.ex[0];
    const pin = ch0.n > 2 ? ch0.fo[ch0.n - 2] : 0;
    if (this.shellSwap) { this.shellPrev = pin; this.shellSwap = false; } // A/B swap: the can pressure switches systems — not a pressure step on the shell
    const shell = K.shell * this.shell.run(pin - this.shellPrev) * (this.exMeta && this.exMeta.core === 'straight-through' ? 0.6 : 1);
    this.shellPrev = pin;
    lv[0] += head * head; lv[1] += block * block; lv[2] += clutch * clutch; lv[3] += lever * lever; lv[4] += thump * thump;
    lv[5] += whine * whine; lv[6] += cam * cam; lv[7] += st * st; lv[8] += sfx * sfx; lv[9] += shell * shell; lv[10] += hiss * hiss;
    lv[11] += this.tnLast * this.tnLast; lv[12] += radEx0 * radEx0; lv[13] += radIn * radIn; this.lvlN++;
    // ── sources (Pa at 1 m) → listener ──
    const sEx0 = radEx0 + shell, sEx1 = radEx1 + shell;
    const sIn = (radIn + hiss) * this.mouthGain;
    const sEng = mech * ph.mechGain + st + sfx;
    const dl = this.dl, wI = this.dlW;
    dl[0][wI] = this.nEx > 1 ? sEx0 : sEx0 + sEx1; dl[1][wI] = this.nEx > 1 ? sEx1 : 0; dl[2][wI] = sIn; dl[3][wI] = sEng;
    let L = 0, R = 0;
    const la = this.lA;
    for (let s = 0; s < NSRC; s++) {
      if (s === 1 && this.nEx < 2) continue;
      const buf = dl[s];
      for (let e = 0; e < 2; e++) {
        const idx = s * 2 + e;
        let pos = wI - this.lDel[idx]; if (pos < 0) pos += DLEN;
        const i0 = pos | 0, fr = pos - i0, i1 = i0 + 1 === DLEN ? 0 : i0 + 1;
        const x = buf[i0] + (buf[i1] - buf[i0]) * fr;
        this.lLp[idx] += la * (x - this.lLp[idx]);
        const sh = this.lShade[idx];
        const y = this.lGain[idx] * ((1 - sh) * x + sh * this.lLp[idx]);
        if (e === 0) L += y; else R += y;
      }
    }
    this.dlW = wI + 1 === DLEN ? 0 : wI + 1;
    if (this.lOnboard) { L += sEng * 1.5; R += sEng * 1.5; } // structure-borne path into the camera mount
    if (this.lHelmet) { L = this.helmL.run(L) + 0.25 * L; R = this.helmR.run(R) + 0.25 * R; }
    // wind (speed²) at the listener when riding
    if (c.speed > 0.5) {
      const wg = 0.00045 * c.speed * c.speed * (this.lHelmet ? 1.6 : 0.4);
      L += wg * this.windL.run(nzT[(this.nzI = (this.nzI + 1) & NZM)]); R += wg * this.windR.run(nzT[(this.nzI = (this.nzI + 1) & NZM)]);
    }
    L *= this.lFade; R *= this.lFade;
    // DC blocker (mean-flow pressure never reaches the speaker)
    this.dcL += this.dcA * (L - this.dcL); this.dcR += this.dcA * (R - this.dcR);
    L -= this.dcL; R -= this.dcR;
    // ≈A-weighted level meter at the listener (3 one-pole high-passes ≈ A-curve below 1 kHz)
    const pm = 0.5 * (L + R);
    this.splMs += pm * pm;
    this.aw1 = 0.9973 * this.aw1 + pm - this.aw1x; this.aw1x = pm;
    this.aw2 = 0.9860 * this.aw2 + this.aw1 - this.aw2x; this.aw2x = this.aw1;
    this.aw3 = 0.9081 * this.aw3 + this.aw2 - this.aw3x; this.aw3x = this.aw2;
    this.splA += this.aw3 * this.aw3 * 1.42; this.splN++;
    this.meanEx += sEx0 * sEx0; this.meanIn += sIn * sIn; this.meanMech += sEng * sEng;
    const G = MASTER_GAIN;
    this.oL = L * G; this.oR = R * G;
    const ap = Math.abs(this.oL) > Math.abs(this.oR) ? Math.abs(this.oL) : Math.abs(this.oR);
    if (ap > this.out.pmaxAbs) this.out.pmaxAbs = ap;
    if (ap >= 1) this.out.clip++;
    // ── visualisation ──
    this.sampleIndex++; this.time += dt;
    this.portPEx = portP; this.portPIn = finI + pmi;
    if (this.vizOn) this._viz(degN, pN, TN, VN, mdExTot, mi);
    return 0;
  }

  _viz(deg, p, T, V, mdEx, mdIn) {
    // cycle record (1° bins)
    const bin = deg | 0, cb = this.cycleBack, o = 16;
    if (bin !== this.vizBin) {
      this.vizBin = bin;
      cb[o + bin] = p; cb[o + 720 + bin] = mdEx; cb[o + 1440 + bin] = mdIn; cb[o + 2160 + bin] = this.portPEx; cb[o + 2880 + bin] = this.portPIn; cb[o + 3600 + bin] = T;
      // strobe capture every 6°
      if (this.strobeActive && bin >= this.strobeNextDeg) {
        const sb = this.strobe, stride = 8 + NPTS * 2 + NIPTS, base = 8 + this.strobeIdx * stride;
        sb[base] = deg; sb[base + 1] = p; sb[base + 2] = this.Lin; sb[base + 3] = this.Lex; sb[base + 4] = this.xb; sb[base + 5] = T; sb[base + 6] = V * 1e6; sb[base + 7] = this.sparkFlag;
        for (let pth = 0; pth < 2; pth++) {
          const ch = this.ex[pth < this.nEx ? pth : 0];
          for (let kk = 0; kk < NPTS; kk++) sb[base + 8 + pth * NPTS + kk] = ch.pAt(kk);
        }
        for (let kk = 0; kk < NIPTS; kk++) sb[base + 8 + 2 * NPTS + kk] = this.inC.pAt(kk);
        this.strobeIdx++; this.strobeNextDeg += 6;
        if (this.strobeIdx >= NSTROBE) {
          this.strobeActive = false; sb[0] = 3; sb[1] = NSTROBE; sb[2] = NPTS; sb[3] = NIPTS; sb[4] = this.nEx; sb[5] = this.w * 60 / TAU; this.strobeReady = true;
        }
      }
    }
    if (++this.frameCount >= this.frameEvery) {
      this.frameCount = 0;
      const f = this.frame, st = this.stats;
      f[0] = 1; f[1] = this.time; f[2] = (this.th % (4 * Math.PI) + 4 * Math.PI) % (4 * Math.PI); f[3] = Math.floor(this.th / (4 * Math.PI));
      f[4] = this.w; f[5] = p; f[6] = T; f[7] = V; f[8] = this.xb; f[9] = this.Lin; f[10] = this.Lex; f[11] = mdIn; f[12] = mdEx;
      f[13] = this.portPEx; f[14] = this.portPIn; f[15] = this.Tport; f[16] = st.imep; f[17] = st.pmax; f[18] = st.thpmax; f[19] = st.xr; f[20] = st.ve;
      f[21] = this.wMean * 60 / TAU; f[22] = st.torque;
      const ms = this.splMs / Math.max(1, this.splN), ma = this.splA / Math.max(1, this.splN);
      f[23] = 10 * Math.log10(ms + 1e-12) + 93.98; f[24] = 10 * Math.log10(ma + 1e-12) + 93.98; // dB re 20 µPa (Z and ≈A)
      this.splMs = 0; this.splA = 0; this.splN = 0;
      f[25] = this.flags; this.flags &= 3;
      f[26] = this.starterOn ? 1 : this.kickT >= 0 ? 2 : 0; f[27] = this.thrEff; f[28] = this.abyp * 1e6; f[29] = st.power / 1000;
      f[30] = this.out.pmaxAbs; this.out.pmaxAbs = 0; f[31] = this.nEx; f[32] = st.afterfires; f[33] = this.fadeNew; f[34] = this.sparkFlag;
      f[35] = this.decomp; f[36] = this.limitCut ? 1 : 0; f[37] = this.stopped ? 1 : 0; f[38] = this.Fpipe * 1e6; f[39] = st.misfire;
      const nEx = this.meanEx, nIn = this.meanIn, nM = this.meanMech; const tot = nEx + nIn + nM + 1e-20;
      f[40] = nEx / tot; f[41] = nIn / tot; f[42] = nM / tot; this.meanEx = this.meanIn = this.meanMech = 0;
      f[43] = this.mode === 'free' ? 1 : 0; f[44] = c_rpmTarget(this);
      const o2 = 64;
      for (let pth = 0; pth < 2; pth++) {
        const ch = this.ex[pth < this.nEx ? pth : 0];
        for (let kk = 0; kk < NPTS; kk++) f[o2 + pth * NPTS + kk] = ch.pAt(kk);
      }
      for (let kk = 0; kk < NIPTS; kk++) f[o2 + 2 * NPTS + kk] = this.inC.pAt(kk);
      this.frameReady = true;
    }
  }

  /** static geometry for visualisers (allocates; call on config change) */
  describe() {
    const segsOf = (ch) => {
      const out = []; let x = 0;
      for (let i = 0; i < ch.n; i++) { out.push({ x0: x, L: ch.L[i], d: ch.d[i] }); x += ch.L[i]; }
      return { segs: out, length: x, ptX: Array.from(ch.ptX.subarray(0, ch.nPts)), muffler0: ch.muffler0 };
    };
    const V = new Float32Array(720), Li = new Float32Array(720), Le = new Float32Array(720);
    for (let d = 0; d < 720; d++) { V[d] = this.Vt[d * 2]; Li[d] = this.LinT[d * 2]; Le[d] = this.LexT[d * 2]; }
    return {
      nPts: NPTS, nIPts: NIPTS, nStrobe: NSTROBE,
      Vd: this.Vd, Vc: this.Vc, bore: this.B, stroke: this.S, rod: this.E.rod / 1000,
      V, liftIn: Li, liftEx: Le,
      exEvents: { evo: this.exEv.open0, evc: this.exEv.close0, ivo: this.inEv.open0, ivc: this.inEv.close0 },
      timing1mm: this.E.timing, advance: this.E.advance,
      exhaust: [segsOf(this.ex[0]), this.nEx > 1 ? segsOf(this.ex[1]) : null],
      intake: segsOf(this.inC), nEx: this.nEx,
      exMeta: this.exMeta, inMeta: this.inMeta, listener: this.listener,
    };
  }
}
function c_rpmTarget(e) { return e.c.rpm; }

export const VIZ = { NPTS, NIPTS, NSTROBE, FRAME_LEN: 64 + NPTS * 2 + NIPTS, CYCLE_LEN: 16 + 720 * 6 };
export { PATM, TAU };
// Internals shared with the multi-cylinder engine (multicyl.js). Appended export only: nothing above changes.
// kSlap / kRattle are getters because the calibration hook (_calSet) rebinds them.
export const MODEL_INTERNALS = {
  Rng, Biquad, Modal, Burst, MECH, K_ROUGH, K_VJ, BLOCK_MODES, SLAP_CLEAR, FMEP0, NSRC, DLEN, CTRL, CAP, NPTS, NIPTS, NSTROBE,
  PSI_LO, PSI_HI, PSI_N, Svf, xs,
  get kSlap() { return K_SLAP; }, get kRattle() { return K_RATTLE; },
};
