// Per-bike engine "voices" for the thumper synth (src/audio/thumper.worklet.js).
// A voice = hand-tuned character preset keyed by bike id, refined by real data
// from src/data/specs.js when available (idle/redline/limiter, starter, cooling,
// bore/stroke, gearbox ratios, single vs dual exhaust). Never throws on missing specs.
import { engineDef } from './physical/bikes.js';
import { DEFAULT_VOICE } from './thumper.worklet.js';
import { sm610ValveTimingDeg } from '../data/sm610.js';
import { sx125, sx125ValveTimingDeg } from '../data/sx125.js';
import { vit401g1, vit401g1ValveTimingDeg } from '../data/vit401g1.js';
import { vit401g2, vit401g2ValveTimingDeg } from '../data/vit401g2.js';

/**
 * Character presets. Physical meaning of the main knobs:
 *  headerLen   header pipe length (m) → pipe resonance comb (quarter-wave ≈ 520/(4·L) Hz)
 *  mufFc/mufStages silencer low-pass corner and steepness; boom/tail = chamber & tail-pipe resonances
 *  openness    how "open" the outlet is: radiation differentiation (crack), afterfire crack level
 *  turbulence  flow noise riding on each pulse (rasp)
 *  bark        how much the blowdown sharpens under load
 *  tick/camChain/finRing  valvetrain clatter and fin ring (air-cooled engines are noisier)
 *  lope        idle irregularity (cycle-to-cycle combustion + period jitter)
 *  popProb     probability per overrun cycle of a decel pop; crackle = small burbles
 */
const PRESETS = {
  // Stock shared collectors. Effective lengths and intake estimates from
  // physical/networks-multi.js, filter gains tuned for the classic signal path.
  fz6: {
    primaryLengths: [0.467, 0.431, 0.441, 0.477], headerLen: 0.673, endReflect: -0.46, wgLossHz: 3900, exhPan: 0,
    mufFc: 1450, boomHz: 135, boomDb: 3, tailHz: 465, tailDb: 3, tailQ: 1.6,
    openness: 0.31, turbulence: 0.17, exhGain: 0.74, bark: 0.64,
    airboxHz: 69, airboxQ: 2.8, runnerHz: 270, runnerQ: 2.2, honk: 0.26, hiss: 0.085,
    tick: 0.17, camChain: 0.46, block: 0.14, blockScale: 0.655, finRing: 0.16,
    gearWhine: 0.16, clutchRattle: 0.09, lope: 0.32, idleWander: 0.35,
    crankRpm: 450, gain: 1.05, mixEnv: 0.24,
  },
  f900xr: {
    primaryLengths: [0.715, 0.678], headerLen: 0.697, endReflect: -0.59, wgLossHz: 3000, exhPan: 0.18,
    mufFc: 970, boomHz: 100, boomDb: 4, tailHz: 355, tailDb: 3, tailQ: 2,
    openness: 0.34, turbulence: 0.27, exhGain: 1.02, bark: 0.59,
    airboxHz: 98, airboxQ: 3, runnerHz: 228, runnerQ: 2.6, honk: 0.37, hiss: 0.15,
    tick: 0.27, camChain: 0.27, block: 0.28, finRing: 0.18,
    gearWhine: 0.22, clutchRattle: 0.16, lope: 0.48, idleWander: 0.5,
    crankRpm: 380, gain: 1.05, mixEnv: 0.34,
  },
  // Honda XR650R: liquid-cooled, big-valve RFVC, open "baja" exhaust → loud, sharp, barky.
  xr650r: {
    idleRpm: 1400, redlineRpm: 7000, limiterRpm: 7400, starter: 'kick', cooling: 'liquid',
    headerLen: 0.95, endReflect: -0.78, wgLossHz: 4200,
    mufFc: 2300, mufQ: 0.7, mufStages: 1, boomHz: 105, boomDb: 4, tailHz: 430, tailDb: 5, tailQ: 2,
    openness: 0.85, turbulence: 0.55, exhGain: 1.25, bark: 0.9,
    airboxHz: 210, honk: 1.1, hiss: 0.5, flywheel: 0.8,
    tick: 0.35, camChain: 0.3, block: 0.45, finRing: 0.3, gearWhine: 0.4, clutchRattle: 0.45, primaryTeeth: 21,
    lope: 1.0, popProb: 0.38, popGain: 1.3, crackle: 0.55, kickRpm: 600, gain: 1.0,
  },
  // Honda XR650L: air-cooled RFVC dual-sport, heavily muffled stock can, electric start.
  xr650l: {
    idleRpm: 1300, redlineRpm: 6500, limiterRpm: 7000, starter: 'electric', cooling: 'air',
    headerLen: 1.05, endReflect: -0.7,
    mufFc: 780, mufQ: 0.8, mufStages: 2, boomHz: 88, boomDb: 6, tailHz: 360, tailDb: 3,
    openness: 0.35, turbulence: 0.3, exhGain: 1.0, bark: 0.45,
    airboxHz: 175, honk: 0.5, hiss: 0.18, flywheel: 1.3,
    tick: 0.95, camChain: 0.6, block: 0.6, finRing: 1.2, gearWhine: 0.45, clutchRattle: 0.6, primaryTeeth: 23,
    lope: 0.9, popProb: 0.12, popGain: 0.8, crackle: 0.25, crankRpm: 360, gain: 1.2,
  },
  // Yamaha XT600 (2KF, '87): air-cooled 4-valve, classic 80s thump, kick start, slightly faster idle.
  xt600: {
    idleRpm: 1450, redlineRpm: 7000, limiterRpm: 7500, starter: 'kick', cooling: 'air',
    headerLen: 1.12, endReflect: -0.72,
    mufFc: 1050, mufQ: 0.85, mufStages: 2, boomHz: 98, boomDb: 6, boomQ: 1.8, tailHz: 400, tailDb: 4,
    openness: 0.5, turbulence: 0.38, exhGain: 1.08, bark: 0.6,
    airboxHz: 195, honk: 0.75, hiss: 0.35, stage2: 0.5, flywheel: 1.1,
    tick: 0.85, camChain: 0.55, block: 0.65, finRing: 1.3, gearWhine: 0.35, clutchRattle: 0.7, primaryTeeth: 24,
    lope: 1.2, popProb: 0.18, popGain: 1.0, crackle: 0.35, kickRpm: 560, gain: 1.2,
  },
  // Suzuki DR650SE: oil-cooled (SACS), smooth, quiet, very muffled; electric start.
  dr650se: {
    idleRpm: 1500, redlineRpm: 7000, limiterRpm: 7500, starter: 'electric', cooling: 'air-oil',
    headerLen: 1.0, endReflect: -0.65, wgLossHz: 2600,
    mufFc: 600, mufQ: 0.75, mufStages: 2, boomHz: 82, boomDb: 5, tailHz: 330, tailDb: 2.5,
    openness: 0.22, turbulence: 0.22, exhGain: 0.9, bark: 0.35,
    airboxHz: 170, honk: 0.45, hiss: 0.15, flywheel: 1.05,
    tick: 0.45, camChain: 0.35, block: 0.4, finRing: 0.7, gearWhine: 0.35, clutchRattle: 0.35, primaryTeeth: 22,
    lope: 0.6, idleWander: 0.6, popProb: 0.06, popGain: 0.6, crackle: 0.12, crankRpm: 400, gain: 1.5,
  },
  // Tomos APN 6: 38×43 mm 49 cc air-cooled two-stroke single, kick start,
  // magneto ignition (no CDI cut/retard), 4-speed gearbox, stock exhaust.
  tomos_apn6: {
    twoStroke: true, limiterCut: false, killBang: false, gearSfx: false, overrunPops: false,
    idleRpm: 1700, redlineRpm: 6500, limiterRpm: 7500, starter: 'kick', cooling: 'air',
    // Estimated port timing in 360° fractions: exhaust 112.5°→247.5°, intake 295°→65° (wraps TDC).
    evo: 112.5 / 360, evc: 247.5 / 360, ivo: 295 / 360, ivc: 65 / 360,
    boreMm: 38, strokeMm: 43, cc: 49, primaryRatio: 1, ratios: [17.647, 9.176, 6.529, 5.047], balancer: false,
    headerLen: 0.70, endReflect: -0.66, valveReflect: 0.45, wgLossHz: 3400,
    mufFc: 1200, mufQ: 0.8, mufStages: 2, boomHz: 145, boomDb: 4, tailHz: 520, tailDb: 4,
    openness: 0.4, turbulence: 0.42, exhGain: 0.95, bark: 0.55,
    airboxHz: 220, honk: 0.55, hiss: 0.25, flywheel: 0.8,
    tick: 0, camChain: 0, block: 0.65, finRing: 1.35, gearWhine: 0.3, clutchRattle: 0.45, primaryTeeth: 20,
    lope: 0.75, idleWander: 0.8, popProb: 0, popGain: 0.85, crackle: 0, kickRpm: 520, gain: 1.1,
  },
  // Tomos Automatic A35 (50 km/h, reed + piston window): 38×43 mm 49 cc air-cooled
  // two-stroke, magneto/points ignition (no CDI cut/retard, no fan), kick start,
  // two-speed automatic gearbox. Physical model: J = 0.0022 kg·m² (lighter crank
  // than APN 6's 0.0028 → lower flywheel factor), stock A35 pipe header 0.84 m
  // (24 mm) with larger 62 mm silencer / 11 mm orifice (APN 6: 0.70 m, 55 mm, 12).
  tomos_a35: {
    twoStroke: true, limiterCut: false, killBang: false, gearSfx: false, overrunPops: false,
    idleRpm: 1900, redlineRpm: 7500, limiterRpm: 8500, starter: 'kick', cooling: 'air',
    // WM-A35 port timing: exhaust 135° (112.5°→247.5°), reed+piston intake 180°
    // symmetric about TDC (270°→90°, wraps TDC). APN 6 piston-port: 295°→65°.
    evo: 112.5 / 360, evc: 247.5 / 360, ivo: 270 / 360, ivc: 90 / 360,
    boreMm: 38, strokeMm: 43, cc: 49, primaryRatio: 1, ratios: [25.4117, 16.1189], balancer: false,
    headerLen: 0.84, endReflect: -0.64, valveReflect: 0.45, wgLossHz: 3000,
    mufFc: 1060, mufQ: 0.8, mufStages: 2, boomHz: 132, boomDb: 4.5, tailHz: 470, tailDb: 4.5,
    openness: 0.36, turbulence: 0.38, exhGain: 0.9, bark: 0.48,
    // 0.8 L intake silencer with Ø12 × 120 mm snorkel ≈ 51 Hz (A35_STOCK/INTAKES).
    airboxHz: 55, airboxQ: 3.2, runnerHz: 430, runnerQ: 4, honk: 0.62, hiss: 0.28, flywheel: 0.65,
    tick: 0, camChain: 0, block: 0.65, finRing: 1.35, gearWhine: 0.3, clutchRattle: 0.45, primaryTeeth: 11,
    lope: 0.8, idleWander: 0.8, popProb: 0, popGain: 0.85, crackle: 0, kickRpm: 520, gain: 1.1,
  },
  // Honda NX650 Dominator: RFVC with two exhaust ports → two headers & two silencers (L/R):
  // richer, softer, slightly phased pulses; electric start.
  nx650: {
    idleRpm: 1300, redlineRpm: 7000, limiterRpm: 7400, starter: 'electric', cooling: 'air',
    pipes: 2, headerLen: 0.86, headerLen2: 1.02, pipePan: 0.45, pipe2Gain: 0.95, endReflect: -0.68,
    mufFc: 880, mufQ: 0.8, mufStages: 2, boomHz: 92, boomDb: 5, tailHz: 370, tailDb: 3.5,
    openness: 0.38, turbulence: 0.3, exhGain: 1.15, bark: 0.5,
    airboxHz: 180, honk: 0.4, hiss: 0.15, flywheel: 1.3,
    tick: 0.8, camChain: 0.5, block: 0.55, finRing: 1.1, gearWhine: 0.4, clutchRattle: 0.55, primaryTeeth: 23,
    lope: 0.85, popProb: 0.12, popGain: 0.85, crackle: 0.25, crankRpm: 370, gain: 1.27,
  },
  // Husqvarna SM 610 i.e. (2008–09): 98 × 76.4 mm 576 cc SOHC 4-valve single,
  // liquid-cooled, Mikuni EFI (single 42 mm throttle body, closed-loop lambda),
  // electric start, 6-speed. Two exhaust ports → 420 / 450 mm headers into a Y
  // pipe and one high Euro 3 catalytic silencer on the left (32 mm outlet).
  sm610: {
    idleRpm: 1600, redlineRpm: 8250, limiterRpm: 8500, starter: 'electric', cooling: 'liquid',
    gearSfx: false,
    fuel: 'efi', valves: 4, valvesIn: 2, valvesEx: 2,
    boreMm: 98, strokeMm: 76.4, cc: 576.28, primaryRatio: 75 / 32,
    ratios: [2.615, 1.812, 1.35, 1.091, 0.916, 0.769], balancer: true, primaryTeeth: 32,
    evo: sm610ValveTimingDeg.evo / 720, evc: sm610ValveTimingDeg.evc / 720,
    ivo: sm610ValveTimingDeg.ivo / 720, ivc: sm610ValveTimingDeg.ivc / 720,
    // 2-into-1: two unequal headers (0.42 / 0.45 m) merge into one centred can.
    pipes: 2, headerLen: 0.42, headerLen2: 0.45, pipePan: 0, pipe2Gain: 1,
    endReflect: -0.66, wgLossHz: 3000,
    mufFc: 900, mufQ: 0.8, mufStages: 2, boomHz: 90, boomDb: 5.5, boomQ: 1.7,
    tailHz: 350, tailDb: 3.5, tailQ: 2.4,
    openness: 0.36, turbulence: 0.33, exhGain: 1.12, bark: 0.68,
    // 7 L under-seat airbox, Ø50 × 120 mm snorkel, foam filter → ~72 Hz.
    airboxHz: 72, airboxQ: 3.5, runnerHz: 600, runnerQ: 4, honk: 0.5, hiss: 0.18,
    flywheel: 1.15,
    // Water jacket mutes mechanical noise; chain-driven SOHC and rocker tick remain.
    tick: 0.42, camChain: 0.3, block: 0.44, finRing: 0.22,
    gearWhine: 0.32, clutchRattle: 0.42,
    lope: 1.1, idleWander: 0.9, popProb: 0.03, popGain: 0.6, crackle: 0.06,
    crankRpm: 400, starterGain: 0.55, starterHz: 1.02, gain: 1.15,
  },
  // Aprilia SX 125 4T Euro 5 (2021): one catalysed pipe into a high stainless can.
  sx125: {
    idleRpm: sx125.engine.idle_rpm, redlineRpm: sx125.engine.redline_rpm,
    limiterRpm: sx125.engine.limiter_rpm, starter: 'electric', cooling: 'liquid',
    gearSfx: false, overrunPops: false,
    fuel: 'efi', valves: 4, valvesIn: 2, valvesEx: 2,
    boreMm: sx125.engine.bore_mm, strokeMm: sx125.engine.stroke_mm, cc: sx125.engine.displacement_cc,
    primaryRatio: sx125.transmission.primary_ratio, ratios: sx125.transmission.ratios,
    balancer: true, primaryTeeth: 29,
    evo: sx125ValveTimingDeg.evo / 720, evc: sx125ValveTimingDeg.evc / 720,
    ivo: sx125ValveTimingDeg.ivo / 720, ivc: sx125ValveTimingDeg.ivc / 720,
    // The single waveguide represents the 300 mm header and 520 mm link.
    pipes: 1, headerLen: 0.82, endReflect: -0.62, wgLossHz: 3100,
    mufFc: 1180, mufQ: 0.75, mufStages: 2, boomHz: 145, boomDb: 3.5, boomQ: 1.7,
    tailHz: 455, tailDb: 3.8, tailQ: 2.4,
    openness: 0.32, turbulence: 0.26, exhGain: 1.2, bark: 0.55,
    // Estimated 4 L airbox with Ø34 × 100 mm snorkel; short DOHC intake tract.
    airboxHz: 75, airboxQ: 3.2, runnerHz: 420, runnerQ: 4, honk: 0.37, hiss: 0.17,
    flywheel: 0.75, tick: 0.31, camChain: 0.28, block: 0.32, finRing: 0.16,
    gearWhine: 0.23, clutchRattle: 0.24, lope: 0.55, idleWander: 0.6,
    popProb: 0, crackle: 0, crankRpm: 460, starterGain: 0.42, starterHz: 1.05, gain: 1.02,
  },
  // MY2024+ LC4c. buildVoice supplies Gen 2 engine and transmission specs even
  // offline. Effective lengths use the estimates in networks-vitpilen.js.
  vit401g2: {
    cylinders: 1, firing: [0], twoStroke: false,
    fuel: 'efi', valves: vit401g2.engine.valves, valvesIn: 2, valvesEx: 2,
    primaryTeeth: vit401g2.transmission.primary_teeth[0],
    evo: vit401g2ValveTimingDeg.evo / 720, evc: vit401g2ValveTimingDeg.evc / 720,
    ivo: vit401g2ValveTimingDeg.ivo / 720, ivc: vit401g2ValveTimingDeg.ivc / 720,
    gearSfx: false, overrunPops: false, killBang: false, popProb: 0, crackle: 0,
    // Header + two catalyst cores, gap and link to the under-engine box.
    // Filter gains and starter sound are synth tuning, not measured levels.
    pipes: 1, headerLen: (420 + 60 + 220 + 80 + 110) / 1000, endReflect: -0.68, wgLossHz: 3700,
    mufFc: 1450, mufQ: 0.78, mufStages: 2, boomHz: 146, boomDb: 5, boomQ: 1.7,
    tailHz: 480, tailDb: 3.8, tailQ: 2.4,
    openness: 0.49, turbulence: 0.34, exhGain: 1.58, bark: 0.72,
    // Helmholtz estimate for 6 L with Ø50 × 300 mm duct, runner quarter-wave.
    airboxHz: 54, airboxQ: 3.3, runnerHz: 343 / (4 * 0.169), runnerQ: 4.2, honk: 0.48, hiss: 0.19,
    flywheel: 0.88, tick: 0.32, camChain: 0.29, block: 0.34, finRing: 0.17,
    gearWhine: 0.25, clutchRattle: 0.27, lope: 0.62, idleWander: 0.65,
    crankRpm: 450, starterGain: 0.43, starterHz: 1.04, gain: 1.04,
  },
  // Husqvarna Vitpilen 401 Gen 1 (MY2018–23, 373 cc KTM LC4c DOHC 4-valve single,
  // 89 × 60 mm, 12.6:1, liquid-cooled, Bosch 46 mm ride-by-wire EFI, electric start,
  // six-speed 15/45). Stock Gen 1 exhaust = header/catalyst → under-engine premuffler
  // → short right-side reactive can (muted 82 dB(A) stock, with intake rasp up top).
  vit401g1: {
    idleRpm: vit401g1.engine.idle_rpm, redlineRpm: vit401g1.engine.redline_rpm, limiterRpm: vit401g1.engine.limiter_rpm,
    starter: vit401g1.engine.starter, cooling: vit401g1.engine.cooling,
    gearSfx: false, overrunPops: false,
    fuel: 'efi', valves: 4, valvesIn: 2, valvesEx: 2,
    boreMm: vit401g1.engine.bore_mm, strokeMm: vit401g1.engine.stroke_mm, cc: vit401g1.engine.displacement_cc,
    primaryRatio: vit401g1.transmission.primary_ratio, ratios: vit401g1.transmission.ratios,
    balancer: vit401g1.engine.balancer, primaryTeeth: vit401g1.transmission.primary_teeth[0],
    evo: vit401g1ValveTimingDeg.evo / 720, evc: vit401g1ValveTimingDeg.evc / 720,
    ivo: vit401g1ValveTimingDeg.ivo / 720, ivc: vit401g1ValveTimingDeg.ivc / 720,
    // Long single path (header/catalyst/premuffler/link) into the short heavy side can.
    pipes: 1, headerLen: 1.12, endReflect: -0.64, wgLossHz: 3000,
    mufFc: 1050, mufQ: 0.78, mufStages: 2, boomHz: 122, boomDb: 4.2, boomQ: 1.7,
    tailHz: 405, tailDb: 3.8, tailQ: 2.4,
    openness: 0.34, turbulence: 0.29, exhGain: 1.14, bark: 0.6,
    // 5.5 L airbox behind the steering head, Ø44 × 120 mm snorkel → ≈75 Hz.
    airboxHz: 75, airboxQ: 3.3, runnerHz: 470, runnerQ: 4.2, honk: 0.43, hiss: 0.19,
    flywheel: 0.88, tick: 0.32, camChain: 0.29, block: 0.34, finRing: 0.17,
    gearWhine: 0.25, clutchRattle: 0.27, lope: 0.62, idleWander: 0.65,
    popProb: 0, crackle: 0, crankRpm: 450, starterGain: 0.43, starterHz: 1.04, gain: 1.04,
  },
};

const num = (x) => (typeof x === 'number' && isFinite(x) ? x : undefined);

/**
 * Build the synth voice for a bike.
 * @param {string} id   bike id
 * @param {object} [specs] SPECS[id] from src/data/specs.js (optional)
 */
export function buildVoice(id, specs) {
  if (!specs && id === 'vit401g2') specs = vit401g2;
  if (!specs && id === 'sx125') specs = sx125;
  const v = Object.assign({}, DEFAULT_VOICE, PRESETS[id] || {}, { id: id || 'generic' });
  // Keep the 720° schedule, limits and six ratios identical with or without SPECS.
  if (id === 'fz6' || id === 'f900xr') {
    const e = engineDef(id), t = e.timing;
    return Object.assign(v, {
      cylinders: e.cylinders, firing: e.firing.slice(), starter: e.starter, cooling: e.cooling, fuel: e.fuel,
      idleRpm: e.idle, redlineRpm: e.redline, limiterRpm: e.limiter,
      boreMm: e.bore, strokeMm: e.stroke, cc: Math.PI * e.bore ** 2 * e.stroke * e.cylinders / 4000,
      balancer: e.balanceShafts > 0, primaryRatio: e.primaryRatio, primaryTeeth: e.primaryTeeth[0],
      ratios: e.specs.ratios.slice(), valvesIn: e.valves.nIn, valvesEx: e.valves.nEx,
      valves: e.valves.nIn + e.valves.nEx,
      evo: (180 - t.evo) / 720, evc: (360 + t.evc) / 720,
      ivo: (360 - t.ivo) / 720, ivc: (540 + t.ivc) / 720,
      gearSfx: false, overrunPops: false, killBang: false, popProb: 0, crackle: 0,
    });
  }
  const e = specs && specs.engine;
  try {
    if (e) {
      const idle = num(e.idle_rpm), red = num(e.redline_rpm), lim = num(e.limiter_rpm);
      if (idle && idle > 600 && idle < 3000) v.idleRpm = idle;
      if (red && red > 3000) v.redlineRpm = red;
      if (lim && lim > 3000) v.limiterRpm = lim; else if (red) v.limiterRpm = Math.max(v.limiterRpm, red + 300);
      if (v.limiterRpm < v.redlineRpm) v.limiterRpm = v.redlineRpm + 200;
      if (e.starter === 'kick' || e.starter === 'electric' || e.starter === 'electric+kick') v.starter = e.starter;
      if (e.cooling === 'air' || e.cooling === 'air-oil' || e.cooling === 'liquid') v.cooling = e.cooling;
      const bore = num(e.bore_mm), stroke = num(e.stroke_mm), cc = num(e.displacement_cc);
      if (bore && bore > 50 && bore < 130) v.boreMm = bore;
      if (stroke && stroke > 40 && stroke < 130) v.strokeMm = stroke;
      if (cc) v.cc = cc;
      if (typeof e.balancer === 'boolean') v.balancer = e.balancer;
      // bigger valves / more lift → slightly sharper blowdown
      const lift = num(e.valve_lift_ex_mm);
      if (lift) v.bark = Math.min(1, v.bark * (0.85 + 0.15 * (lift / 8.5)));
      // displacement scales the pulse energy a touch (2T preset already voiced for its cc)
      if (v.cc && !v.twoStroke) v.exhGain *= Math.pow(v.cc / 644, 0.5);
    }
    const tr = specs && specs.transmission;
    if (tr) {
      if (num(tr.primary_ratio)) v.primaryRatio = tr.primary_ratio;
      if (Array.isArray(tr.ratios) && tr.ratios.length && tr.ratios.every((r) => num(r))) v.ratios = tr.ratios.slice();
    }
    const s = specs && specs.sound;
    if (s) {
      if (s.exhaust === 'dual' && v.pipes < 2) { v.pipes = 2; v.headerLen2 = v.headerLen * 1.15; v.pipePan = 0.4; }
      if (s.exhaust === 'single' && v.pipes > 1 && !PRESETS[id]) v.pipes = 1;
    }
  } catch (err) {
    console.warn('[audio] buildVoice: bad specs for', id, err);
  }
  return v;
}

export const VOICE_IDS = Object.keys(PRESETS);
