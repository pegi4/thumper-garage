// ─────────────────────────────────────────────────────────────────────────────
// Per-bike ENGINE data for the physical engine-sound model (src/audio/physical/model.js).
// Pure data + one small helper; importable in the browser, in the worklet compiler and in Node.
//
// Source of every number: research/sounds/SYNTH-DESIGN.md §11.1 (which consolidates
// research/<bike>/service-data.json, src/data/specs.js and the owner/aftermarket follow-ups).
// Tag vocabulary as in research/INDEX.md: oem-manual · oem-brochure · aftermarket-spec · derived ·
// estimated (always with ±). `cal` = calibrated (abyp = closed-throttle bypass area, found with the model's own
// idle-trim loop at idle_rpm; η = combustion efficiency) in this module against specs.js torque (see
// tools/engine-lab-test.mjs "calibration" section), not measured.
//
// Angles: valve timing is given AT 1 mm LIFT exactly as the manuals print it
// (IVO °BTDC, IVC °ABDC, EVO °BBDC, EVC °ATDC). The model builds seat-to-seat lift curves around them.
// Positions are bike space (metres, +X forward, +Y up, +Z rider's right; rear axle x = 0, ground y = 0).
//
// MULTI-CYLINDER SCHEMA (optional fields; a single without them keeps the old code path exactly — see multicyl.js):
//   cylinders       N (1…6). N > 1, or a graph exhaust/intake, selects MultiEngine (src/audio/physical/multicyl.js).
//   firing[]        firing-TDC angle (deg in the 720° cycle) of each cylinder, indexed by cylinder NUMBER − 1
//                   (FZ6 1-2-4-3: [0, 180, 540, 360]); normalised so cylinder 1 fires at 0. Default: even spacing.
//   exPortsPerCyl   exhaust ports per cylinder in the network (SM 610: 2 ports into a Y). Geometry: networks.js.
//   fuel            'carb' (default) | 'efi' (closed-loop AFR, overrun fuel cut, no CV lag / accelerator pump)
//   throttle        { type: 'butterfly' | 'rbw' (ride-by-wire, 30 ms lag), bores: [mm per throttle body] }
//   trims           static per-cylinder differences { ve, afr, ign, burn }: a number = seeded ± magnitude per cylinder
//                   (fraction / AFR units / deg / fraction), or an explicit array per cylinder. CAL. Scaled live by
//                   setPhysicsParams({ trimScale }) ("engine health"; 0 = perfectly matched cylinders).
//   exhaustPairing  FZ6 4→2 merge pairing '14-23' | '12-34' (not published; EST)
//   balanceShafts   count (inertia only, documented)
//   cal.fmep0       friction offset (bar) for the Chen-Flynn FMEP (default 0.95)
//   cal.noiseBoreRef  bore (mm) the house mechanical layer was calibrated on (100: the five 95–100 mm singles). Set →
//                   per-cylinder combustion-roughness / slap / valve-seating excitation × (bore/ref)^2.5 (Anderton-type
//                   engine-noise law, intensity ∝ B^5, EST exponent; multicyl.js). Absent → 1 (old behaviour).
//   cal.mechGain    per-bike trim (× on top of noiseBoreRef) of the same per-cylinder mechanical excitation; CAL against
//                   the idle 0.5–4 kHz tilt and the high-rpm gas / mechanical balance of proxies. Absent → 1.
//   cal.isc         EFI idle-speed control gains { kp, ki, kd, kign } (multicyl.js _control); dBand (opt-in): the D
//                   dashpot acts only below dBand × idle (absent → always, the old behaviour).
//   soundOnly       true → listed in the Engine Lab only (the app's bike list stays BIKE_IDS)
//   specs           fallback for bikes without a src/data/specs.js entry: { torqueNm, powerKw, powerRpm, ratios, finalDrive }
//
// TWO-STROKE SCHEMA (type: '2T' selects TwoStrokeEngine, src/audio/physical/twostroke.js; TWO-STROKE-DESIGN.md §14):
//   ports           { ex: {dur °, width mm (chordal), height mm (window), corner, cd}, tr: {dur, width (total), height, cd,
//                   ductL m}, in: {type 'piston'|'reed'|'reed+piston'|'disc', dur, width, height, cd, window {n,h,w},
//                   reed {petals, w, l, fn Hz, zeta, stop mm, dpFull Pa, preload Pa}, io/ic (disc, ° ATDC)} }
//   crankcase       { ccr } primary compression ratio → V_cc0 = ccr·Vd/(ccr − 1)
//   scav            { ns displacement exponent, sc short-circuit fraction }
//   ign             { type 'magneto', mmBTDC } (fixed, rod-exact mm → °) | { type 'cdi', curve [[rpm, °BTDC], …] }
//   misfire         { xr0, kr, lamRich, lamLean, kRich, kLean, magLowRpm }: P = kr(x_r − xr0) + rich/lean + weak magneto
//   knock           { on (octane), cb, modes }  · fan { blades, gain } · drive { type 'auto2' | 'manual' }
//   cal             eta, burnDeg, fmep0/fmepA/fmepB (bar, c_m in m/s), abyp, xrOff, tPortK, noiseBoreRef, mechGain,
//                   kickTorque (Nm), afr (WOT premix AFR)
// ─────────────────────────────────────────────────────────────────────────────

export const BIKE_ENGINES = {
  xr650r: {
    name: 'Honda XR650R', bore: 100, stroke: 82.6, rod: 140, cr: 10.0,
    valves: { nIn: 2, nEx: 2, dIn: 37, dEx: 32, liftIn: 9.5, liftEx: 9.0, lashIn: 0.15, lashEx: 0.20 },
    timing: { ivo: 15, ivc: 45, evo: 45, evc: 15 },
    advance: [[1300, 6], [3500, 31]],
    idle: 1400, redline: 7500, limiter: 8000,
    carb: { type: 'slide', boreMm: 42, pump: true },
    cooling: 'liquid', J: 0.018, mRec: 0.60, primaryTeeth: [43, 71],
    starter: 'kick', decomp: 'auto', exPorts: 2,
    // positions (bike space): exhaust outlet from tools/asset-pipeline/params/xr650r/exhaust.json (EST ±0.03 m)
    pos: { outlet: [-0.198, 0.89, 0.15], outletB: null, intake: [0.42, 0.86, -0.06], engine: [0.80, 0.52, 0.0] },
    cal: { eta: 0.95, burnDeg: 50, abyp: 6.25e-6, rc: { oxEa: 15000, popConc: 0.07, jetMem: 24, jetSt: 0.08, headE: 1.4, rollK: 0.018, rollI: 4 } },
    tags: {
      rc: 'CAL calibrate-singles (CALIBRATION.md §24): oxEa Arrhenius header post-oxidation + popConc 0.07 (no afterfire at steady load: 22.5 → 0 pops/s summed over 17 exhausts; std decel keeps its overrun pops, 3/5/7 → 8/7/7 over 3 seeds); jetSt 0.08 / jetMem 24 ms: jet band and plume time on the model outlet velocity (acoustic peak ≈ 2–4 × the convective velocity) → 4–8 kHz below 2–4 kHz at cruise / WOT like the recordings, cruise Rdw 1.57 → 0.84',
      bore: 'oem-manual', stroke: 'oem-manual', cr: 'oem-manual', rod: 'estimated ±5 mm',
      valves: 'service-data (37/32 low confidence)', lift: 'estimated ±0.5 mm (specs.js)',
      timing: 'oem-manual', advance: 'oem-manual', J: 'estimated ±40 %', mRec: 'estimated ±25 %',
      primaryTeeth: 'oem-manual', cal: 'cal: η = combustion efficiency, capped at 0.95; with it the model peak torque is ~18 % under the specs.js EST curve (breathing-limited, see test report)',
    },
  },
  xr650l: {
    name: 'Honda XR650L', bore: 100, stroke: 82, rod: 132, cr: 8.3,
    valves: { nIn: 2, nEx: 2, dIn: 36, dEx: 31, liftIn: 8.5, liftEx: 8.0, lashIn: 0.10, lashEx: 0.12 },
    timing: { ivo: 5, ivc: 40, evo: 45, evc: 5 },
    advance: [[1300, 8], [4000, 28]],
    idle: 1300, redline: 7000, limiter: 7500,
    carb: { type: 'cv', boreMm: 42.5, pump: false },
    cooling: 'air', J: 0.028, mRec: 0.65, primaryTeeth: [34, 69],
    starter: 'electric', decomp: 'auto', exPorts: 2,
    pos: { outlet: [-0.265, 0.835, 0.15], outletB: null, intake: [0.40, 0.84, -0.06], engine: [0.78, 0.50, 0.0] },
    cal: { eta: 0.91, burnDeg: 52, abyp: 5.75e-6, rc: { oxEa: 15000, popConc: 0.07, jetMem: 24, jetSt: 0.08, headE: 1.1, rollK: 0.005, rollI: 4.4 } },
    tags: {
      rc: 'CAL calibrate-singles (CALIBRATION.md §24): same rc as the other four singles (Arrhenius post-oxidation, jet band / plume time on the model outlet velocity)',
      rod: 'aftermarket-spec (ProX 03.1660 rod kit c-c 132.00 mm, same crank 13000-MN9-000 as NX650); specs.js carries 140 EST',
      valves: 'service-data (Kibblewhite replacement sizes)', timing: 'oem-manual', advance: 'oem-manual',
    },
  },
  nx650: {
    name: 'Honda NX650 Dominator', bore: 100, stroke: 82, rod: 132, cr: 8.3,
    valves: { nIn: 2, nEx: 2, dIn: 36, dEx: 31, liftIn: 8.5, liftEx: 8.0, lashIn: 0.10, lashEx: 0.12 },
    timing: { ivo: 5, ivc: 40, evo: 45, evc: 5 },
    advance: [[1300, 8], [4000, 28]],
    idle: 1300, redline: 7000, limiter: 7500,
    carb: { type: 'cv', boreMm: 40, pump: false },
    cooling: 'air', J: 0.028, mRec: 0.65, primaryTeeth: [34, 69],
    starter: 'electric', decomp: 'auto', exPorts: 2,
    // twin silencers (2-into-2): right and left outlets
    pos: { outlet: [-0.09, 0.744, 0.16], outletB: [-0.09, 0.744, -0.16], intake: [0.40, 0.84, -0.06], engine: [0.78, 0.50, 0.0] },
    cal: { eta: 0.9, burnDeg: 52, abyp: 5.9e-6, rc: { oxEa: 15000, popConc: 0.07, jetMem: 24, jetSt: 0.08, rollK: 0.015, rollI: 1.5, rollBr: 0.3 } },
    tags: { rc: 'CAL calibrate-singles (CALIBRATION.md §24): as the other four singles', valves: 'estimated = XR650L family (Ferrea lists 36 mm IN as NX650 stock)', timing: 'oem-manual' },
  },
  xt600: {
    name: 'Yamaha XT600 (2KF)', bore: 95, stroke: 84, rod: 146, cr: 8.5,
    valves: { nIn: 2, nEx: 2, dIn: 37, dEx: 32, liftIn: 8.4, liftEx: 8.2, lashIn: 0.095, lashEx: 0.145 },
    timing: { ivo: 20, ivc: 50, evo: 55, evc: 15 },
    advance: [[1200, 12], [4500, 36]],
    idle: 1300, redline: 7000, limiter: 7500,
    carb: { type: 'dual', boreMm: 27, pump: false }, // Teikei Y27PV: 2 × 27 mm, secondary CV opens from ~½ throttle
    cooling: 'air', J: 0.025, mRec: 0.62, primaryTeeth: [31, 74],
    starter: 'kick', decomp: 'manual', exPorts: 2,
    pos: { outlet: [-0.22, 0.82, 0.12], outletB: null, intake: [0.40, 0.84, -0.06], engine: [0.78, 0.50, 0.0] },
    cal: { eta: 0.95, burnDeg: 50, abyp: 5.38e-6, rc: { oxEa: 15000, popConc: 0.07, jetMem: 24, jetSt: 0.08, rollK: 0.017, rollI: 1.8, rollBr: 0.1, headE: 1.8 } },
    tags: { rc: 'CAL calibrate-singles (CALIBRATION.md §24): as the other four singles (no afterfire at steady load: 32.5 → 0 pops/s summed over 12 exhausts; cruise 4–8 kHz now below 2–4 kHz)', timing: 'estimated ±10° (2KF cam timing not found)', rod: 'estimated ±5 mm' },
  },
  dr650se: {
    name: 'Suzuki DR650SE', bore: 100, stroke: 82, rod: 140, cr: 9.5,
    valves: { nIn: 2, nEx: 2, dIn: 33, dEx: 28, liftIn: 8.6, liftEx: 8.0, lashIn: 0.105, lashEx: 0.195 },
    timing: { ivo: 17, ivc: 47, evo: 52, evc: 12 },
    advance: [[1500, 10], [4000, 30]],
    idle: 1500, redline: 7500, limiter: 7800,
    carb: { type: 'cv', boreMm: 40, pump: false },
    cooling: 'air-oil', J: 0.026, mRec: 0.65, primaryTeeth: [28, 61],
    starter: 'electric', decomp: 'auto', exPorts: 1,
    pos: { outlet: [-0.295, 0.845, 0.15], outletB: null, intake: [0.42, 0.84, -0.06], engine: [0.80, 0.50, 0.0] },
    cal: { eta: 0.95, burnDeg: 52, abyp: 5.64e-6, rc: { idleRpm: 1300, oxEa: 15000, popConc: 0.07, jetMem: 24, jetSt: 0.08, headE: 1.4, rollK: 0.005, rollI: 7.2 } },
    tags: { rc: 'CAL calibrate-singles (CALIBRATION.md §24): oxEa — 13 of 18 exhausts afterfired 1–3 /s at STEADY cruise (62 pops/s summed over the 18 at 3000–5500 rpm part throttle + WOT) → 1 (straight pipe at 3000 rpm light load), overrun keeps 2.8 pops / run; jetSt / jetMem as the other singles', idleRc: 'oem-manual idle 1300 ±100 rpm (recordings 1303 / 1307); abyp CAL so the bypass alone settles at ≈ 1300 (realism-core-4t, CALIBRATION.md §22)', timing: 'estimated ±10° (DR650 cam timing not found)', advance: 'oem-manual low point; full advance EST 30°@4000 ±5°' },
  },
};

export const BIKE_IDS = Object.keys(BIKE_ENGINES);

// ── the friends' bikes: SOUND-ONLY (Engine Lab), not in the app's bike list ───────────────────────────────────────
// Data: research/<bike>/{service-data.json, MODELING-SHEET.md, sound*.json} consolidated in
// research/sounds/MULTI-CYLINDER-DESIGN.md §1 / §10.2. Valve timing is published for none of them (EST ±10°); the
// advance curves are EST; every exhaust/intake geometry lives in networks.js (EST).
export const LAB_ENGINES = {
  f900xr: {
    name: 'BMW F 900 XR', soundOnly: false, cylinders: 2, firing: [0, 270], firstCylinder: 'L',
    bore: 86, stroke: 77, rod: 135, cr: 13.1,
    valves: { nIn: 2, nEx: 2, dIn: 33.5, dEx: 27.2, liftIn: 9.0, liftEx: 8.0, lashIn: 0.12, lashEx: 0.25 },
    timing: { ivo: 17, ivc: 44, evo: 44, evc: 11 },
    advance: [[1250, 10], [4500, 34]],
    idle: 1250, redline: 9000, limiter: 9000,
    // Progressive grip (EST): at 1250 rpm a direct 5% plate command made 36 Nm
    // against EngineSim's 4 Nm, distorting the 270° firing intervals in gear.
    fuel: 'efi', throttle: { type: 'rbw', bores: [48, 48], progressive: true }, carb: { type: 'efi', boreMm: 48, pump: false },
    cooling: 'liquid', J: 0.025, mRec: 0.45, primaryTeeth: [28, 51], primaryRatio: 1.821, balanceShafts: 2,
    starter: 'electric', decomp: 'none', exPorts: 1, exPortsPerCyl: 1,
    pos: { outlet: [0.04, 0.41, 0.17], outletB: null, intake: [1.02, 0.86, 0.0], engine: [0.95, 0.45, 0.0] },
    cal: { eta: 0.95, burnDeg: 45, abyp: 5.3e-6, fmep0: 0.75, xrOff: 0.3, isc: { kp: 0.2, ki: 0.5, kd: 0.3, kign: 5 }, noiseBoreRef: 100,
      // rc CAL (realism-core-4t, CALIBRATION.md §22.4): idle crest 9.0 → 9.5 and both idles' eJit / jitDet / wobble / z50 inside the real-vs-real spread
      rc: { kerSig: 0.09, kerDil: 0.5, kerLoad: 0.5, heatSig: 0.04, rollK: 0.045, rollI: 1.1, rollBr: 1, hissA0: 40, headE: 2, roughK: 0.3, // research/sounds/FOUR-STROKE-LIFE.md: the median of the six recorded ride points agrees within 4 dB in all four bands above 500 Hz
        // calibrate-friends (CALIBRATION.md §24): popConc 0.05 → 0.1 — at steady cruise the fuelled twin's header residue
        // reached the house afterfire threshold on every exhaust (10–23 pops / 5 s; matched ride points crest 12.7 vs real 8.3);
        // the real steady ride segments have none
        popConc: 0.1 } },
    trims: { ve: 0.03, afr: 0.3, ign: 0.7, burn: 0.03 },
    specs: { torqueNm: 92, torqueRpm: 6500, powerKw: 77, powerRpm: 8500, ratios: [2.833, 2.067, 1.600, 1.308, 1.103, 0.968], finalDrive: { front: 17, rear: 44 } },
    tags: {
      bore: 'oem-manual', stroke: 'oem-manual', cr: 'oem-manual', firing: 'oem-brochure 270/450 (PK2019); which cylinder fires first NOT published (EST L)',
      rod: 'estimated ±8 mm', valves: 'oem-brochure Ø (PK2019); lift/lash estimated', timing: 'CAL within the EST ±10° (no BMW data): fitted with the network lengths to the digitised BMW torque curve (tools/engine-lab.calibrate-multi.mjs M7)', advance: 'estimated (MBT-like, CAL)', cal: 'eta 0.95 (cap), fmep0 0.75 bar (modern twin; CAL); idle: EFI idle-speed control cal.isc (PI air + D dashpot + spark, gains CAL by grid over 2–3 seeds × all exhausts, no stall), xrOff 0.3 (the 0-D model over-predicts the idle residual; CAL), abyp = converged ISC air (CAL)',
      idle: 'oem-manual 1250 ±50', limiter: 'oem-manual 9000 (2020–24)', throttle: 'oem-brochure 2 × 48 mm ride-by-wire', primary: 'oem-manual ratio 1.821; teeth EST',
      J: 'estimated ±40 % (incl. 2 balance shafts)', mRec: 'estimated ±25 %', specs: 'oem-manual EU 0K21 (77 kW @ 8500, 92 Nm @ 6500); gearing OEM',
    },
  },
  fz6: {
    name: 'Yamaha FZ6 Fazer (S1)', soundOnly: false, cylinders: 4, firing: [0, 180, 540, 360], exhaustPairing: '12-34',
    bore: 65.5, stroke: 44.5, rod: 88, cr: 12.2,
    valves: { nIn: 2, nEx: 2, dIn: 25.0, dEx: 22.0, liftIn: 7.5, liftEx: 7.5, lashIn: 0.165, lashEx: 0.265 },
    timing: { ivo: 39, ivc: 55, evo: 47, evc: 19 },
    advance: [[1300, 8], [7000, 38]],
    idle: 1300, redline: 14000, limiter: 14250,
    fuel: 'efi', throttle: { type: 'butterfly', bores: [36, 36, 36, 36] }, carb: { type: 'efi', boreMm: 36, pump: false },
    cooling: 'liquid', J: 0.012, mRec: 0.22, primaryTeeth: [44, 86], primaryRatio: 1.955, balanceShafts: 0,
    starter: 'electric', decomp: 'none', exPorts: 1, exPortsPerCyl: 1,
    pos: { outlet: [-0.249, 0.887, 0.06], outletB: [-0.249, 0.887, -0.06], intake: [1.0, 0.88, 0.0], engine: [0.95, 0.50, 0.0] },
    cal: { eta: 0.95, burnDeg: 42, abyp: 4.95e-6, fmep0: 0.75, xrOff: 0.5, isc: { kp: 0.5, ki: 0.5, kd: 0.85, kign: 10, dBand: 1.3 }, noiseBoreRef: 100, mechGain: 0.25,
      mech: { head: 1.5, cam: 4.5, camExp: 1, camTeeth: 20, rough: 0.3, rattle: 0.35, caseBore: 100 },
      // calibrate-friends (CALIBRATION.md §24): popConc 0.05 → 0.2 — at steady cruise / WOT the fuelled four left enough
      // unburnt residue per header to fire the house afterfire 38–150 times / 5 s (crest spikes, "crackle at cruise"); real
      // steady segments have none. Overrun (fuel-cut) pops keep firing.
      rc: { popConc: 0.2, rollK: 0.09, rollI: 1.2, rollBr: 0.4, headE: 2.5, valveOil: 0, kerSig: 0.06, heatSig: 0.02 } },
    trims: { ve: 0.03, afr: 0.3, ign: 0.7, burn: 0.03 },
    specs: { torqueNm: 63.1, torqueRpm: 10000, powerKw: 72, powerRpm: 12000, ratios: [2.846, 1.947, 1.556, 1.333, 1.190, 1.083], finalDrive: { front: 16, rear: 46 } },
    tags: {
      bore: 'oem-manual', stroke: 'oem-manual', cr: 'oem-manual', firing: 'oem-manual 1-2-4-3 (SM p.89 / 3-12)', rod: 'estimated 88 ±6 mm',
      valves: 'oem-manual Ø; lift derived from lobe heights; lash = midpoints of the OEM clearances', timing: 'CAL within the EST ±10° against the brochure torque/power peaks', advance: 'estimated (MBT-like, CAL)', cal: 'eta 0.95 (cap), fmep0 0.75 bar (CAL); idle: EFI idle-speed control cal.isc (PI air + D dashpot + spark; kd 1 needed so the slip-on / LeoVince full systems do not stall; dBand 1.4: the dashpot acts only below 1.4 × idle, blip return 2.8 → 1.8 s, fz6-fix; fz6-cruise-tone: kd 0.85, dBand 1.3 — with 1.4 / 1 the dashpot caught the slip-ons at 1550–1670 rpm and they hung 0.7 s above 1.15 × idle (return 2.5 s); now 1.76–1.87 s on every exhaust, 0 stalls in 66 runs, min ≥ 920 rpm; kd 0.7 / dBand 1.25 stalled with the idle target forced to 1144–1163 rpm, kd 0.85 / 1.3 does not), xrOff 0.4 → 0.5 (model idle residual 0.75 vs ≈ 0.3 typical; CAL; 0.5 calibrate-friends §24: less residual-driven idle hunting, the 0.85 s ISC limit cycle ±6 % → ±4–5 %), abyp = converged ISC air (CAL); mechGain 0.25 (CAL fz6-fix: 4 × 65.5 mm bores at 14,000 made the block / head roughness 8–17 dB louder than the exhaust above 8000; R6 / ZX-6R idle 2–4 kHz tilt also pointed to −6…−12 dB); mech (fz6-cruise-tone, CAL tools/engine-lab.calibrate-fz6.mjs against the R6 / ZX-6R idles and the R6 road-load cruises, with WOT gas − mech ≥ +4 dB(A) at 10–14k): valve ticks × 1.5, cam chain × 4.5 ∝ N on a band at the chain meshing rate (20 crank-sprocket teeth EST ±3), combustion roughness × 0.3, neutral rattle × 0.35, crankcase bank sized as a 100 mm case (not by the 65.5 mm bore)',
      limiter: 'estimated (red zone from 14,000, limiter not published)', throttle: 'oem-manual 2 × Mikuni 36EIDW dual = 4 × 36 mm',
      primary: 'oem-manual 86/44', exhaustPairing: 'NOT stated by Yamaha; derived 1+2 / 3+4 from fiche 5VX1351-C120 (medium-low confidence), 1+4 / 2+3 selectable (knob pairing)', J: 'estimated ±40 % (0.012 CAL: idle stability; calibrate-friends §24: 0.016 halved the idle hunting but slowed the snap-shut fall from 14,000 by 1 s+ — the blip never got back to idle in 1.9 s — so J stays 0.012)', mRec: 'estimated ±25 %',
      specs: 'oem-brochure (72 kW @ 12,000, 63.1 Nm @ 10,000); gearing oem-manual',
    },
  },
  // ── Aprilia SX 125 4T — default = Euro 4 (2018–20, type KX1). Euro 5 notes: KT (2021–24) 11 kW @ 10,000, 11.2 Nm @ 8000,
  //    CR 12.0–12.6, new catalysed pipe + stainless can (RDW 88 dB @ 5000); E5+ XS (2025–) 11 kW @ 10,500, 11.5 Nm @ 8500,
  //    short can (86 dB @ 5250). Same 58 × 47 DOHC 4V engine: the E5 / E5+ sound differences are the exhaust variants
  //    (networks-singles.js sx125-stock-e5 / -e5plus). Sources: research/aprilia-sx125/{service-data.json, sound.json}.
  sx125: {
    name: 'Aprilia SX 125 4T', soundOnly: true, cylinders: 1, firing: [0], variant: 'E4 (2018–20, KX1)',
    bore: 58, stroke: 47, rod: 95, cr: 12.0,
    valves: { nIn: 2, nEx: 2, dIn: 21, dEx: 18, liftIn: 7.0, liftEx: 6.5, lashIn: 0.175, lashEx: 0.225 },
    timing: { ivo: 10, ivc: 55, evo: 55, evc: 10 },
    advance: [[1900, 10], [9000, 34]],
    idle: 1900, redline: 10500, limiter: 11000,
    fuel: 'efi', throttle: { type: 'butterfly', bores: [32] }, carb: { type: 'efi', boreMm: 32, pump: false },
    cooling: 'liquid', J: 0.0055, mRec: 0.15, primaryTeeth: [29, 69], primaryRatio: 69 / 29, balanceShafts: 1,
    starter: 'electric', decomp: 'none', exPorts: 1, exPortsPerCyl: 1,
    // outlet: E5 press photo (E4 can visually the same, ±0.04 m); intake mouth: airbox behind the steering head under the tank (EST ±0.08 m)
    pos: { outlet: [-0.172, 0.818, 0.15], outletB: null, intake: [0.85, 0.86, 0.0], engine: [0.72, 0.42, 0.0] },
    cal: { eta: 0.95, burnDeg: 45, abyp: 2.02e-6, fmep0: 1.25, ccv: 0.6, noiseBoreRef: 100,
      // rc CAL (realism-core-4t, CALIBRATION.md §22.4): idle eJit 4.9 → 7.3 and jitDet 1.09 → 1.88 (real 19.4 / 3.44); wobble 29 0.96 → 1.67 is the cost (real 0.99 / 1.70)
      rc: { kerSig: 0.09, kerDil: 0.6, kerLoad: 0.8, heatSig: 0.07, wanRpm: 0.011, headE: 2.5, rollK: 0.028, rollI: 2.8, rollBr: 0.8,
        // calibrate-friends (CALIBRATION.md §24): popConc 0.05 → 0.15 — steady part-throttle cruise on the LeoVince / sweep on
        // the stock can fired the house afterfire 23–25 times / 5 s (a closed-loop EFI single at steady load does not crackle)
        popConc: 0.15 } },
    specs: { torqueNm: 11.3, torqueRpm: 8000, powerKw: 11, powerRpm: 10700, ratios: [3.0, 2.0, 1.5, 1.2, 1.08, 0.9565], finalDrive: { front: 13, rear: 62 } },
    tags: {
      bore: 'oem-manual (SSM, RS/Tuono 125 E4 = same engine)', cr: 'oem-manual 12.0 ±0.5 (E5 data sheet 12.0–12.6)', idle: 'oem-manual 1900 ±100 (SSM CHAR-12)',
      valves: 'dIn 21 derived (E5 part name "D21"); dEx estimated 18 ±1.5; lift estimated from the lobe heights IN 31.488 / EX 30.864 (base circle not published) ±0.7; lash = SSM clearance midpoints',
      timing: 'estimated ±10° (not published); small overlap (Euro 4 125, EST)', rod: 'estimated 95 ±8 mm', J: 'estimated ±40 % (crank, magneto rotor, balancer)', mRec: 'estimated ±25 %',
      redline: 'estimated 10,500 (not published; RDW Vmax 110 km/h in 6th ≈ 10,300–10,600 rpm)', limiter: 'estimated 11,000 ±300 (rated power at 10,700)',
      primary: 'secondary source 29/69 (Visordown, unverified)', specs: 'oem-brochure E4 15 bhp (11 kW) @ 10,700, 11.3 Nm @ 8000; gearbox OEM fiche 11/33 15/30 18/27 20/24 25/27 23/22, final 13/62',
    },
  },
  // ── Husqvarna SM 610 i.e. (2007–09): Husqvarna's own 576 cc SOHC 4V single, Mikuni EFI 42 mm, closed-loop lambda, Euro 3
  //    catalytic silencer on the LEFT (high, under the side panel). Sources: research/husqvarna-sm610ie/{service-data.json,
  //    sound-exhaust.json, MODELING-SHEET.md}. Two exhaust ports → LH/RH headers → Y pipe (networks-singles.js).
  sm610: {
    name: 'Husqvarna SM 610 i.e.', soundOnly: true, cylinders: 1, firing: [0], exPortsPerCyl: 2, variant: '2007–09 (full-power 39 kW version)',
    bore: 98, stroke: 76.4, rod: 135, cr: 11.0,
    valves: { nIn: 2, nEx: 2, dIn: 39, dEx: 33, liftIn: 10.0, liftEx: 9.5, lashIn: 0.05, lashEx: 0.05 },
    timing: { ivo: 20, ivc: 55, evo: 55, evc: 15 },
    advance: [[1600, 8], [5500, 32]],
    idle: 1600, redline: 8250, limiter: 8500,
    fuel: 'efi', throttle: { type: 'butterfly', bores: [42] }, carb: { type: 'efi', boreMm: 42, pump: false },
    cooling: 'liquid', J: 0.025, mRec: 0.60, primaryTeeth: [32, 75], primaryRatio: 75 / 32, balanceShafts: 1,
    starter: 'electric', decomp: 'auto', exPorts: 2,
    pos: { outlet: [-0.12, 0.875, -0.15], outletB: null, intake: [0.45, 0.86, 0.04], engine: [0.75, 0.50, 0.0] },
    cal: { eta: 0.95, burnDeg: 50, abyp: 6.4e-6, fmep0: 0.95, ccv: 1, noiseBoreRef: 100, rc: { headE: 3, rollBr: 0.8 } }, // calibrate-friends §24: ccv 0.65 → 1 (idle eJit 3.5–5.5 → 8.5–9.9 %, real 8–33 %); abyp 6.14e-6 → 6.4e-6 re-converged to the OEM 1600 idle (the wider CCV costs ≈ 45 rpm)
    specs: { torqueNm: 53, torqueRpm: 6000, powerKw: 39, powerRpm: 7500, ratios: [2.615, 1.812, 1.35, 1.091, 0.916, 0.769], finalDrive: { front: 15, rear: 45 } },
    tags: {
      bore: 'oem-manual (WM 8000 A7918 A.4)', stroke: 'oem-manual', cr: 'oem-manual 11.0', idle: 'oem-manual 1600 (WM D.8)',
      valves: 'head Ø not published: estimated 39/33 ±3 mm; lift estimated from the lobe heights IN 33.41 / EX 33.198 (rocker ratio not published) ±1 mm; lash oem-manual 0.05 cold',
      timing: 'estimated ±10° (timing set by marks only, WM H.27)', rod: 'estimated 135 ±10 mm (not published)', J: 'estimated ±40 %', mRec: 'estimated ±25 % (piston pin Ø24 OEM)',
      redline: 'oem-manual: LED tacho full scale / shift warning ≈ 8250 (WM M.34)', limiter: 'estimated 8500 ±250 (not published)', primary: 'oem-manual 32/75 (WM A.7)',
      exPortsPerCyl: 'oem-manual (2 ports, LH 8000A5251 / RH 8000A5252 headers)', decomp: 'type not found (EST auto)',
      specs: 'power oem-manual 39 kW full version (22 kW restricted ECU); torque 53 Nm and the rpm of both EST (secondary 50–53 Nm, not verified); gearbox OEM 2.615/1.812/1.35/1.091/0.916/0.769, final 15/45 (WM A.7)',
    },
  },
  // ── Tomos two-strokes (type '2T': twostroke.js TwoStrokeEngine; pipes networks-2t.js). Design and sources:
  //    research/tomos/sounds/TWO-STROKE-DESIGN.md §2–§15; family service data research/tomos/automatic_a3/,
  //    research/tomos/apn/, research/tomos/misc_special/ (D-series racers). Every [EST] field is tagged below.
  tomos_a35: {
    name: 'Tomos Automatic A35', soundOnly: true, type: '2T', cycle: 2, cylinders: 1, firing: [0], variant: 'A35 50 km/h (reed + piston window)',
    bore: 38, stroke: 43, rod: 90, cr: 9.1,
    crankcase: { ccr: 1.45 },
    ports: {
      ex: { dur: 135, width: 21, height: 10.0, corner: 0.95, cd: 0.72 },
      tr: { dur: 94, width: 28, height: 7, corner: 0.95, cd: 0.72, ductL: 0.09 },
      in: { type: 'reed+piston', dur: 180, width: 26, height: 12, cd: 0.7, window: { n: 2, h: 13, w: 7 }, reed: { petals: 2, w: 26, l: 20, fn: 600, zeta: 0.1, stop: 7, dpFull: 28000, preload: 400 } },
    },
    scav: { ns: 2.0, sc: 0.15 },
    ign: { type: 'magneto', mmBTDC: 1.5, limiter: 'none', floatRpm: 7000, floatSpan: 2600 },
    misfire: { xr50: 0.8, w: 0.11, lamRich: 0.75, lamLean: 1.35, kRich: 3, kLean: 2, magLowRpm: 600 },
    knock: { on: 95 },
    idle: 1900, redline: 7500, limiter: 8500,
    fuel: 'carb', throttle: { type: 'slide', bores: [12] }, carb: { type: 'slide', boreMm: 12, pump: false },
    cooling: 'air', J: 0.0022, mRec: 0.11, primaryTeeth: [24, 53], primaryRatio: 1, gearMesh: { in: 'crank', z: [17, 24], zd: [66, 53], out: 11 }, balanceShafts: 0,
    starter: 'kick', decomp: 'none', exPorts: 1, exPortsPerCyl: 1,
    drive: { type: 'auto2', shift: { kmh: 19 }, mass: 125, rollout: 1.62, cdA: 0.45, crr: 0.018, eta: 0.88, c1: { on: 1900, full: 4300, T: 3.4 }, c2: { onKmh: 16, fullKmh: 20, T: 4 }, judder: 0.3, rub: 1 },
    pos: { outlet: [-0.15, 0.32, 0.14], outletB: null, intake: [0.55, 0.45, -0.05], engine: [0.45, 0.32, 0.0] },
    cal: { eta: 0.95, burnDeg: 45, abyp: 1.7e-6, fmep0: 0.3, fmepA: 0.02, fmepB: 0.0035, xrOff: 0.2, noiseBoreRef: 48, mechGain: 1, tPortK: 1, kickTorque: 8, accDrag6k: 0.09, whineGain: 14 },
    specs: { torqueNm: 3.5, torqueRpm: 3500, powerKw: 1.45, powerRpm: 5200, ratios: [25.4117, 16.1189], finalDrive: { front: 26, rear: 22 } },
    tags: {
      bore: 'oem-manual 38 × 43 (WM-A35)', rod: 'community 90 mm (mofakult)', cr: 'oem-manual 9.1 (WM-A35)',
      ports: 'oem-manual EX 135° / TR 94° / IN window 180°, exhaust window 10.0, transfer height 7, intake width 26.0 (WM-A35 p.38 fig. 20); chordal widths EX 21 / TR 2 × 14 estimated (CAL inside the TF-EXP p.27 range: EX 24 gave a power peak far above 5200); corner 0.95, Cd 0.72/0.72/0.7 estimated; transfer duct 90 mm (cylinder 67.0 oem + crankcase passage EST)',
      gears: 'oem-manual (WM-A35 p.5): 1st 17/66, 2nd 24/53, countershaft 11/72; the whine is the engaged crank pinion: order 24 stands 11–15 dB over the comb in a real top-speed ride (model +0 before, up to +9 now), was order 11 (the countershaft pinion) at crank speed',
      crankcase: 'CAL ccr 1.45 (EST range 1.3–1.5: 1.30 gave −25 % torque at 3500)', reed: 'estimated (petal material and thickness not published): fn 600 Hz, ζ 0.1, stop 7 mm, 2 petals 26 × 20 mm (window width 26.0 oem)',
      scav: 'estimated ns 2.0, σ 0.15 (Blair SE–SR range for loop-scavenged small engines)', ign: 'oem-manual 1.5 ±0.2 mm BTDC flywheel magneto (≈ 19.4°)',
      misfire: 'CAL logistic dilution limit x_r50 0.80, width 0.11 (realism-fix-1; was the linear ramp x_r0 0.40 / k_r 3.0, which 4-stroked 36 % of the revolutions at 6950 rpm and 60 % at 3570 in neutral against the Simson fs-488695 half-order −18.9 / −11.5 dB): misfires ≈ 24 % at idle, 12 % at 3570, 3 % at 6950 (neutral, stand), < 1 % at cruise and WOT', knock: 'estimated ON 95 (premix 1:50, EU95)', idle: 'estimated 1900 ±200 (clutch engages ≈ 1800–2200)',
      redline: 'estimated: 50 km/h in 2nd ≈ 7000 rpm (§11.2); magneto engine, no limiter (ign.limiter none: the rpm signs off on breathing, friction and the misfire rule at ≈ 11k, contact-breaker points bounce from 7000 rpm over a 2600 rpm span (realism-fix-1, was 11,500 as a skip-only guard: the free rev reached 10.9–11.2k against 7500–9000 for a stock magneto moped; the bounce law retards the spark late and scattered, twostroke.js T2_FLOAT_RET, without skipping below the end of the span: free rev 9.45–9.68k, ≤ 1 % skips; the span is wider than the 2000 of the APN 6 because the CR 9.1 engine has the torque to ride into the skip guard at 2000, which refired the retained charge: 8–10 D1 sparks in a 2.5 s neutral WOT hold [EST]), REALISM-OVERHAUL A1 + §9 + §11); limiter 8500 = the host sim rev cap only', carb: 'oem-manual Dell\'Orto SHA 14/12 (MJ 53)',
      J: 'estimated ±40 %: component sum crank webs 0.0006 + magneto rotor 0.0013 + clutch carrier 0.0003 kg·m² (two-stroke-fixes 2026-12; was 0.0035, the Engine Lab rev-down took 4.2 s from 6150 to 2680 against ≈ 1–1.5 s for real mopeds: fs-168847 Express 98 cc 4600 rpm/s, fs-127592 Derbi 1750–3260 rpm/s)', mRec: 'estimated ±25 %', drive: 'oem-manual two-speed centrifugal automatic: 66/17 · 53/24, countershaft 72/11, gearbox 25.4117 / 16.1189, chain 22/26 → total 21.502 / 13.631 (WM-A35 p.5); 1st through a self-locking roller (freewheel, WM-A35 p.25), 3 shoes per clutch (p.25). Rolling-road numbers estimated: bike + rider 125 ±15 kg, roll-out 1.62 ±0.05 m (16 in.), CdA 0.45 ±0.1 m², Crr 0.018, η 0.88; clutch 1 starts to bite at 1900 ±200 rpm and holds 3.4 Nm at 4300 (stall speed ≈ 4200, §11.2 3500–4500), clutch 2 bites from 16 km/h and holds 4 Nm at 20 km/h (2nd at ≈ 19 km/h, automatic_a3 notes 18–20 [C]); shoe judder 0.3 / drum rub 1 = sound gains, EST',
      pos: 'estimated from photos (pipe outlet low right behind the pedal crank, carb under the frame tube)',
      specs: 'oem-manual 1.45 kW @ 5200, 3.5 Nm @ 3500 (WM-A35)', cal: 'accDrag6k 0.09 Nm at 6000 rpm (realism-fix-2: primary gears / clutch oil churning + lighting coil [EST]; stock free-rev 9.45–9.68k → 8.94–8.96k, T9 7.5–9k); abyp 1.7e-6 (realism-fix-1, was 1.2e-6: with the pilot circuit holding its AFR and the slow closed-throttle burn the idle needs the larger gap, no stall after a blip); CAL (TWO-STROKE-DESIGN §16.1, build/two-stroke dyno sweep): eta 0.95 (cap), burn 45°, fmep 0.3 + 0.02·c_m + 0.0035·c_m² bar (no valve train, rolling bearings; c_m² term 0.0012 → 0.0035 two-stroke-fixes 2026-12: motored drag at 7000 0.62 → 0.85 bar for a real-moped rev-down, WOT within ±10 %), stock header 0.84 m + intake silencer tuned below the firing range (networks-2t.js, voice-tomos CAL) → WOT 3.30 Nm @ 3500 (−6 %), 1.54 kW @ 5200 (+6 %); noiseBoreRef 48 (mechanical bank ×6 vs the 4T bore law: air-cooled ported cylinder; fit to fs-699628 old Tomos ≈ 5300 rpm; voice-tomos tilt re 60–200 Hz [0.2–0.5k, 0.5–1k, 1–2k, 2–4k, 4–8k]: recording [0.2, 5.4, 3.0, −3.8, −6.1] dB, centroid 1043 Hz → model [−4.5, −2.1, −1.1, −0.8, −7.1], 1285 Hz; CALIBRATION.md §13)',
    },
  },
  tomos_apn6: {
    name: 'Tomos APN 6', soundOnly: true, type: '2T', cycle: 2, cylinders: 1, firing: [0], variant: 'APN 6 (4-speed manual, piston-port, fan cooled)',
    bore: 38, stroke: 43, rod: 90, cr: 6.5,
    crankcase: { ccr: 1.45 },
    ports: {
      ex: { dur: 135, width: 21, height: 10.0, corner: 0.95, cd: 0.72 },
      tr: { dur: 94, width: 28, height: 7, corner: 0.95, cd: 0.72, ductL: 0.09 },
      in: { type: 'piston', dur: 130, width: 24, cd: 0.7 },
    },
    scav: { ns: 1.8, sc: 0.18 },
    ign: { type: 'magneto', mmBTDC: 1.5, limiter: 'none', floatRpm: 7000, floatSpan: 2000 },
    misfire: { xr50: 0.8, w: 0.11, lamRich: 0.75, lamLean: 1.35, kRich: 3, kLean: 2, magLowRpm: 600 },
    knock: { on: 90 },
    idle: 1700, redline: 6500, limiter: 7500,
    fuel: 'carb', throttle: { type: 'slide', bores: [12] }, carb: { type: 'slide', boreMm: 12, pump: false },
    cooling: 'air', fan: { blades: 10, gain: 0.1, drag6k: 0.09 }, J: 0.0028, mRec: 0.11, primaryTeeth: [15, 61], primaryRatio: 1, gearMesh: { in: 'clutch', crank: 15, clutch: 61, z: [9, 15, 22, 25] }, balanceShafts: 0,
    starter: 'kick', decomp: 'none', exPorts: 1, exPortsPerCyl: 1,
    drive: { type: 'manual', mass: 130, rollout: 1.79, cdA: 0.45, crr: 0.018, eta: 0.9 },
    pos: { outlet: [-0.10, 0.30, 0.14], outletB: null, intake: [0.50, 0.45, -0.05], engine: [0.45, 0.32, 0.0] },
    cal: { eta: 0.95, burnDeg: 45, abyp: 2.05e-6, fmep0: 0.3, fmepA: 0.02, fmepB: 0.0035, xrOff: 0.2, noiseBoreRef: 48, mechGain: 1, tPortK: 1, kickTorque: 8, accDrag6k: 0.06, whineGain: 11, kPD: 0.12, brgGain: 0.7 },
    specs: { torqueNm: 4.02, torqueRpm: 3500, powerKw: 1.85, powerRpm: 5000, ratios: [17.647, 9.176, 6.529, 5.047], finalDrive: { front: 12, rear: 34 } },
    tags: {
      bore: 'oem-manual 38 × 43', cr: 'oem-manual 6.5 (TN-APN6)', rod: 'community 90 mm (A35 family)',
      ports: 'estimated: A35 anchor 135° / 94°, piston-port intake 130° (no APN port timing published)', scav: 'estimated', ign: 'oem-manual 1.5 mm BTDC magneto (TN-APN6); points bounce from 7000 rpm over 2000 rpm (late, scattered spark, no skips below the end of the span) [EST, realism-fix-1: free-rev ceiling 8.66–8.88k, 0 skips; T9 7500–9000]',
      gears: 'oem parts catalogue (PC-ALP 2010 / obnovi Alpino): clutch gear Z61 (213774), 3rd 22/35, 4th 25/31; crank pinion 15 derived: 61/15 × 31/25 = 5.04 = the documented overall 4th 5.047, and order 15 stands 10–13 dB over the comb on the APN 6 dyno and ride-by recordings; 1st 9, 2nd 15 driving teeth derived from the overall ratios ± 1 (was 20/60 estimated). cal.whineGain 11 CAL (order 15 over its neighbours: rider camera 0–3 dB recorded, model 1–4; dyno microphone +12 recorded, model +4); kPD 0.12, brgGain 0.7 CAL: hiss from the hole jets (per firing) instead of the bearings (steady)',
      fan: 'oem-manual fan cooled (APN family); drag6k 0.09 Nm at 6000 rpm: radial blower P = C_p·ρ·n³·D⁵, D ≈ 0.15 m, C_p 0.3–0.6 → 27–55 W + shroud losses [EST, realism-fix-1]; blades estimated 10 (8–12); gain CAL 0.1 (was 0.02: inaudible, < 0.1 dB in any band; 0.1 puts the 880 Hz blade-pass line ≈ 15 dB under the 60–200 Hz band at 5300 rpm, an audible whine that does not dominate, EST)', carb: 'oem-manual Bing 1/12/346 (12 mm) / Dell\'Orto SHA 14-12P',
      idle: 'estimated 1700 ±200; YouTube 1700 ±100 (tomos-round2, CALIBRATION.md §23: four warm stock APN 6 idles hV2FabhQuY8 / iUGm-vXl2qs ×2 / JH3B3QIavpo read 1592–1777 rpm by the cycle tracker that reads the model renders within ±60 rpm)', redline: 'estimated', J: 'estimated ±40 %: crank 0.0006 + magneto rotor 0.0013 + fan rotor 0.0006 + clutch 0.0003 kg·m² (two-stroke-fixes 2026-12; was 0.004)', mRec: 'estimated ±25 %',
      specs: 'oem-manual 1.85 kW @ 5000, 4.02 Nm @ 3500 (TN-APN6); ratios = APN 4 overall 50 / 26 / 18.5 / 14.3 ÷ sprockets 34/12 (OM-APN4; the APN 6 box is assumed equal)',
      pos: 'estimated', misfire: 'CAL x_r50 0.80 / w 0.11 as the A35 (realism-fix-1)', cal: 'CAL; abyp 2.05e-6 (sound round 3: the drawn silencer breathes a little differently at idle, 1684 / 1542 → 1771 / 1663 rpm); 1.9e-6 before (tomos-round2: with 1.7e-6 the free idle settled at ≈ 1570 against the set 1700 (the trim moves the screw only after 3 s settled, τ ≈ 3 s per 10 %); with the pilot-circuit λ scatter (twostroke.js T2_PILOT_LAM) 1.9e-6 idles at 1627–1737 over 3 seeds, the YouTube idles read 1592–1777) — realism-fix-1 history: 1.7e-6 (was 1.2e-6: with the pilot circuit holding its AFR and the slow closed-throttle burn the idle needs the larger gap; closed-throttle torque +0.19 Nm at 900 rpm, 0 at ≈ 2000, so the engine falls back to idle after a blip instead of stalling); accDrag6k 0.06 Nm (primary gears / clutch basket oil churning + lighting coil) [EST]', drive: 'rolling road (tools/engine-lab-render.mjs roll): dry 55 kg (TN-APN6) + rider 75 = 130 kg; roll-out 1.79 m from the 2½-18 dynamic OD 570 mm (OM-APN4) [D]; CdA 0.45 ±0.1, Crr 0.018, η 0.9 estimated',
    },
  },
  tomos_d7: {
    name: 'Tomos D7 racer (1962)', soundOnly: true, type: '2T', cycle: 2, cylinders: 1, firing: [0], variant: 'D7 works racer, 7-speed, open expansion chamber',
    bore: 38, stroke: 43, rod: 90, cr: 12,
    crankcase: { ccr: 1.35 },
    ports: {
      ex: { dur: 190, width: 26, height: 20, corner: 0.95, cd: 0.74 },
      tr: { dur: 130, width: 30, height: 9.5, corner: 0.95, cd: 0.7, ductL: 0.05 },
      in: { type: 'disc', io: 220, ic: 65, width: 22, height: 22, cd: 0.75 },
    },
    scav: { ns: 2.2, sc: 0.12 },
    ign: { type: 'cdi', system: 'battery', limiter: 'none', curve: [[3000, 24], [9000, 24], [13000, 20]] },
    misfire: { xr0: 0.38, kr: 3, lamRich: 0.7, lamLean: 1.3, kRich: 3, kLean: 2, magLowRpm: 600 },
    knock: { on: 100 },
    idle: 2500, redline: 12000, limiter: 12800,
    fuel: 'carb', throttle: { type: 'slide', bores: [22] }, carb: { type: 'slide', boreMm: 22, pump: false },
    cooling: 'air', J: 0.0033, mRec: 0.09, primaryTeeth: [18, 63], primaryRatio: 3.5, balanceShafts: 0,
    starter: 'kick', decomp: 'none', exPorts: 1, exPortsPerCyl: 1,
    drive: { type: 'manual', mass: 140, rollout: 1.85, cdA: 0.32, crr: 0.015, eta: 0.92 },
    pos: { outlet: [-0.25, 0.40, 0.12], outletB: null, intake: [0.45, 0.42, 0.06], engine: [0.45, 0.30, 0.0] },
    cal: { eta: 0.95, burnDeg: 36, abyp: 2.0e-6, fmep0: 0.3, fmepA: 0.02, xrOff: 0.2, noiseBoreRef: 48, mechGain: 1, tPortK: 1 },
    specs: { torqueNm: 6.2, torqueRpm: 10500, powerKw: 7, powerRpm: 12000, ratios: [2.6, 2.05, 1.7, 1.45, 1.27, 1.13, 1.0], finalDrive: { front: 15, rear: 40 } },
    tags: {
      bore: 'D-series 50 cc 38 × 43 (TMS / LINEUP; D7 bore not printed separately: same family EST)', cr: 'estimated 12',
      ports: 'estimated racer timing EX 190° / TR 130° (TWO-STROKE-DESIGN §4 table, TF-EXP p.19 blowdown 31–35°); disc IO 140° BTDC / IC 65° ATDC estimated',
      ign: 'oem: battery ignition (1962), no limiter (ign.system battery, limiter none: coil-dwell misses above 12,300 rpm, free-rev 13.3–13.8k, REALISM-OVERHAUL A1 + §9); advance curve estimated (24° → 20° BTDC)', carb: 'oem Dell\'Orto Φ 22 (misc_special service-data)',
      idle: 'estimated 2500 (WWS recordings: idle segments 41–42 Hz ≈ 2500 rpm)', redline: 'oem rated 12,000 (7 kW (9.5 KS) @ 12,000); limiter = over-rev estimate',
      gears: 'oem 7-speed; ratios estimated (none published); max speed ~140 km/h oem', J: 'estimated 0.0033 (realism-fix-1, was 0.0025: crank + battery-ignition rotor + clutch; with fmep0 0.3 / fmepA 0.02 (needle and ball bearings, one thin ring: a racer has no more friction than the APN 6, was 0.4 / 0.03) the closed-throttle rev-down 10k → 6k is 2.1–2.3k rpm/s against the WWS run-up 1985 rpm/s; was 2.8k (3.4k with the slow closed-throttle burn))', mRec: 'estimated',
      specs: 'oem 7 kW (9.5 KS) @ 12,000 (misc_special service-data, TMS); torque estimated', pos: 'estimated', cal: 'CAL: burn 36° (racer squish head, EST), fmep0 0.4; model WOT peak ≈ 4.4 kW @ 11,500 on the rules chamber (−37 % vs the 7 kW factory figure: open problem, chamber trapping too weak)',
    },
  },
  // ── Husqvarna Vitpilen 401 (friend's bike; Svartpilen 401 = same engine, intake and exhaust per generation). KTM LC4c
  //    family short-stroke DOHC 4V single, Bosch / Dell'Orto 46 mm ride-by-wire EFI, gear-driven balancer, auto decompressor.
  //    Gen 1 (2018–23, 373 cc, 89 × 60) and Gen 2 (2024+, 399 cc, 89 × 64, new engine and exhaust routing). Sources:
  //    research/husqvarna-vitpilen401/{sound-exhaust.json (synthParamsProposal), service-data.json, MODELING-SHEET.md,
  //    VERIFICATION.md}. Exhaust / intake option tables + compilers: networks-vitpilen.js (registered by networks-singles.js).
  vit401g1: {
    // Promoted to the playable garage bike list: no longer soundOnly. Engine calibration below is unchanged.
    name: 'Husqvarna Vitpilen 401 (Gen 1)', soundOnly: false, cylinders: 1, firing: [0], variant: 'Gen 1 2018–23, 373 cc (Svartpilen 401 identical)',
    bore: 89, stroke: 60, rod: 115, cr: 12.6,
    valves: { nIn: 2, nEx: 2, dIn: 36, dEx: 29, liftIn: 10.0, liftEx: 8.9, lashIn: 0.125, lashEx: 0.175 },
    timing: { ivo: 8, ivc: 51, evo: 56, evc: 10 }, // CAL: searched inside ±10° / ±1 mm against the dyno torque shape (SOUND-CALIBRATION.md §2)
    advance: [[1680, 8], [9000, 34]],
    idle: 1680, redline: 9500, limiter: 10200,
    fuel: 'efi', throttle: { type: 'rbw', bores: [46] }, carb: { type: 'efi', boreMm: 46, pump: false },
    cooling: 'liquid', J: 0.012, mRec: 0.40, primaryTeeth: [30, 80], primaryRatio: 2.6667, balanceShafts: 1,
    starter: 'electric', decomp: 'auto', exPorts: 1, exPortsPerCyl: 1,
    // outlet: short side can on the RIGHT just behind / above the rear axle (MY2022 press photo, ±0.035 m; z EST);
    // intake mouth: airbox under the tank cover behind the steering head (EST ±0.08 m)
    pos: { outlet: [-0.047, 0.481, 0.15], outletB: null, intake: [0.95, 0.85, 0.0], engine: [0.73, 0.35, 0.0] },
    cal: { eta: 0.99, burnDeg: 42, abyp: 3.69e-6, fmep0: 1.0, ccv: 1, noiseBoreRef: 100, xrOff: 0.12, rc: { popConc: 0.1, rollK: 0.017, rollBr: 0.3, headE: 0.45, hissA0: 15 } }, // four-stroke-life: the RDW 82 dB(A) stationary value leaves this quiet bike no room for a louder valve train or gear bed
    // calibrate-friends §24: ccv 0.6 → 1 (idle firings too regular), abyp 3.55e-6 → 3.69e-6 re-converged to the OEM 1680 idle (−60 rpm from the wider CCV); popConc 0.05 → 0.1 (4–8 steady-cruise pops / 5 s on the LeoVince / Mivv / CW cans)
    specs: { torqueNm: 37, torqueRpm: 7000, powerKw: 32, powerRpm: 9000, ratios: [2.6667, 1.8571, 1.4211, 1.1429, 0.9565, 0.84], finalDrive: { front: 15, rear: 45 } },
    tags: {
      bore: 'oem-manual 89 × 60 (OM18–OM21 tech data)', cr: 'oem-manual 12.6 (OM21 12.4, OM23 12.54: editorial)', idle: 'oem-manual 1680 ±50',
      valves: 'oem-manual head Ø 36 / 29, lash = OM clearance midpoints; lift estimated ±1 mm', timing: 'estimated ±10° (not published); CAL fitted to the Motorcyclist 2018 dyno shape, lifts too', rod: 'estimated 115 ±10 mm',
      advance: 'estimated (MBT-like)', redline: 'estimated 9500 ±500 (no OEM redline; rated 9000)', limiter: 'estimated 10,200 ±300 (dyno pull end, Motorcyclist 2018)',
      throttle: 'oem-brochure Bosch 46 mm; ride-by-wire oem fiche MY2018 28511012044', primary: 'oem-manual 2.6667 (teeth EST 30/80)', J: 'estimated ±40 % (crank + balancer + rotor)', mRec: 'estimated ±25 %',
      decomp: 'estimated (auto decompressor of the LC4c family, type not documented)',
      specs: 'oem-brochure 32 kW @ 9000 (Euro 5; 31 kW Euro 4) / 37 Nm @ 7000 (torque rpm secondary; dyno peak 6880); gearbox + final 15:45 oem-manual',
      pos: 'outlet photo ±0.035 m (z EST); intake / engine EST ±0.08 m', cal: 'see CAL notes in networks-vitpilen.js / research/husqvarna-vitpilen401/SOUND-CALIBRATION.md',
    },
  },
  vit401g2: {
    name: 'Husqvarna Vitpilen 401 (Gen 2)', soundOnly: false, cylinders: 1, firing: [0], variant: 'Gen 2 2024+, 399 cc (Svartpilen 401 identical)',
    bore: 89, stroke: 64, rod: 115, cr: 12.59,
    valves: { nIn: 2, nEx: 2, dIn: 36, dEx: 29, liftIn: 10.0, liftEx: 7.2, lashIn: 0.125, lashEx: 0.175 },
    timing: { ivo: 9, ivc: 51, evo: 46, evc: 7 }, // CAL: searched against the Cycle World 2024 dyno shape ≥ 5500 rpm (§2)
    advance: [[1600, 8], [8500, 34]],
    idle: 1600, redline: 9500, limiter: 10400,
    fuel: 'efi', throttle: { type: 'rbw', bores: [46] }, carb: { type: 'efi', boreMm: 46, pump: false },
    cooling: 'liquid', J: 0.012, mRec: 0.42, primaryTeeth: [33, 86], primaryRatio: 2.6061, balanceShafts: 1,
    starter: 'electric', decomp: 'auto', exPorts: 1, exPortsPerCyl: 1,
    // outlet: one-piece under-engine silencer, outlet low on the RIGHT ahead of the rear wheel (MY25 press photo ±0.035 m);
    // intake: the new channel draws air from the FRONT (duct beside the steering head, media folder 2024 p.9)
    pos: { outlet: [0.354, 0.234, 0.12], outletB: null, intake: [1.05, 0.80, 0.0], engine: [0.71, 0.37, 0.0] },
    cal: { eta: 1.0, burnDeg: 42, abyp: 3.55e-6, fmep0: 1.0, ccv: 1, noiseBoreRef: 100, xrOff: 0.12, rc: { popConc: 0.1, rollK: 0.017, rollI: 1.9, headE: 1 } }, // calibrate-friends §24: ccv 0.6 → 1 (idle eJit too regular), abyp 3.38e-6 → 3.55e-6 re-converged to the OEM 1600 idle (−75 rpm from the wider CCV); popConc 0.05 → 0.1 (13 steady-cruise pops / 5 s on the straight pipe)
    specs: { torqueNm: 39, torqueRpm: 7000, powerKw: 33, powerRpm: 8500, ratios: [2.6667, 1.8571, 1.4211, 1.1429, 0.9565, 0.84], finalDrive: { front: 14, rear: 43 } },
    tags: {
      bore: 'oem-manual 89 × 64 (OM24/OM25/BA26)', cr: 'oem-manual 12.59', idle: 'oem-manual 1600 ±50 (BA26 1550–1650)',
      valves: 'oem-manual head Ø 36 / 29, lash = OM clearance midpoints; lift estimated ±1 mm', timing: 'estimated ±10° (not published); CAL fitted to the Cycle World 2024 dyno shape (valid ≥ 5500), lifts too', rod: 'estimated 115 ±10 mm',
      advance: 'estimated (MBT-like)', redline: 'estimated 9500 ±500 (shift light settable to 10,000)', limiter: 'estimated 10,400 ±300 (dyno pull end, Cycle World 2024)',
      throttle: 'oem-brochure Dell\'Orto 46 mm ride-by-wire (MF24 p.9, WEB25)', primary: 'oem-manual 2.6061 (teeth EST 33/86)', J: 'estimated ±40 %', mRec: 'estimated ±25 %',
      specs: 'oem-brochure 33 kW @ 8500 / 39 Nm @ 7000 (torque rpm EST, dyno peak 6670); final 14:43 (BA26 + fiche; OM24/25 print 15:45)',
      pos: 'outlet photo ±0.035 m (z EST); intake duct at the front (position EST ±0.08 m)', cal: 'see CAL notes in networks-vitpilen.js / research/husqvarna-vitpilen401/SOUND-CALIBRATION.md',
    },
  },
};
/** every engine the Engine Lab can run (app bikes first, then the sound-only ones) */
export const LAB_ENGINE_IDS = [...BIKE_IDS, ...Object.keys(LAB_ENGINES)];
export const engineDef = (id) => BIKE_ENGINES[id] || LAB_ENGINES[id] || null;

/**
 * Merge the engine table with live specs (SPECS[id] from src/data/specs.js) where specs has a value.
 * Specs wins for idle/limiter/redline/torque (it is the app-wide source of truth); geometry comes from the
 * table above (it is the consolidated research value).
 */
export function engineFor(id, specs) {
  if (!BIKE_ENGINES[id] && LAB_ENGINES[id]) return labEngineFor(id, specs);
  const base = BIKE_ENGINES[id] || BIKE_ENGINES.xr650l;
  const e = (specs && specs.engine) || {};
  const out = JSON.parse(JSON.stringify(base));
  out.id = BIKE_ENGINES[id] ? id : 'xr650l';
  if (e.idle_rpm > 0) out.idle = e.idle_rpm;
  if (e.limiter_rpm > 0) out.limiter = e.limiter_rpm;
  if (e.redline_rpm > 0) out.redline = e.redline_rpm;
  out.torqueCurve = Array.isArray(e.torque_curve) ? e.torque_curve : null;
  out.torquePeak = e.torque_nm || null;
  out.powerHp = e.power_hp || null;
  out.powerRpm = e.power_rpm || null;
  const t = specs && specs.transmission;
  out.primaryRatio = (t && t.primary_ratio) || base.primaryTeeth[1] / base.primaryTeeth[0];
  out.ratios = (t && t.ratios) || [2.6, 1.7, 1.3, 1.05, 0.88];
  out.finalDrive = (t && t.final_drive) || { front: 15, rear: 45 };
  return out;
}

/** engineFor() for the sound-only bikes: their own `specs` fallback block unless a specs.js entry is passed */
function labEngineFor(id, specs) {
  const base = LAB_ENGINES[id];
  const out = JSON.parse(JSON.stringify(base));
  out.id = id;
  if (specs?.sound?.variant) out.variant = specs.sound.variant;
  if (specs?.sound?.outlet_m) out.pos.outlet = [...specs.sound.outlet_m];
  if (specs?.sound?.outlet_b_m) out.pos.outletB = [...specs.sound.outlet_b_m];
  const e = (specs && specs.engine) || {}, f = base.specs || {};
  out.idle = e.idle_rpm > 0 ? e.idle_rpm : base.idle;
  out.limiter = e.limiter_rpm > 0 ? e.limiter_rpm : base.limiter;
  out.redline = e.redline_rpm > 0 ? e.redline_rpm : base.redline;
  out.torqueCurve = Array.isArray(e.torque_curve) ? e.torque_curve : null;
  out.torquePeak = e.torque_nm || f.torqueNm || null;
  out.powerHp = e.power_hp || (f.powerKw ? f.powerKw / 0.7457 : null);
  out.powerRpm = e.power_rpm || f.powerRpm || null;
  const t = specs && specs.transmission;
  out.primaryRatio = (t && t.primary_ratio) || base.primaryRatio || base.primaryTeeth[1] / base.primaryTeeth[0];
  out.ratios = (t && t.ratios) || f.ratios || [2.6, 1.7, 1.3, 1.05, 0.88];
  out.finalDrive = (t && t.final_drive) || f.finalDrive || { front: 15, rear: 45 };
  return out;
}
