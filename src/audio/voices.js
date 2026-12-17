// Per-bike engine "voices" for the thumper synth (src/audio/thumper.worklet.js).
// A voice = hand-tuned character preset keyed by bike id, refined by real data
// from src/data/specs.js when available (idle/redline/limiter, starter, cooling,
// bore/stroke, gearbox ratios, single vs dual exhaust). Never throws on missing specs.
import { DEFAULT_VOICE } from './thumper.worklet.js';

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
};

const num = (x) => (typeof x === 'number' && isFinite(x) ? x : undefined);

/**
 * Build the synth voice for a bike.
 * @param {string} id   bike id (xr650r | xr650l | xt600 | dr650se | nx650)
 * @param {object} [specs] SPECS[id] from src/data/specs.js (optional)
 */
export function buildVoice(id, specs) {
  const v = Object.assign({}, DEFAULT_VOICE, PRESETS[id] || {}, { id: id || 'generic' });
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
      // displacement scales the pulse energy a touch
      if (v.cc) v.exhGain *= Math.pow(v.cc / 644, 0.5);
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
