// ─────────────────────────────────────────────────────────────────────────────
// Thumper synth core — per-sample physically-motivated synthesis of a
// single or multi-cylinder engine plus its starter, transmission and
// riding-environment sounds.
//
// This file is SELF-CONTAINED (no imports) so it can be loaded three ways:
//   1. as an AudioWorklet module  → registers the 'thumper-engine' processor
//   2. as a plain ES module       → `ThumperSynth` for the ScriptProcessor fallback
//   3. in Node                    → offline rendering / analysis (tools/audio-*.mjs)
//
// Signal flow (per sample):
//   engine cycle phasor φ ∈ [0,1) over 720° crank for 4T (default) or 360° for
//   2T (`twoStroke: true`), φ = 0 at firing TDC, with
//   intra-cycle crank-speed fluctuation and per-cycle jitter (idle lope)
//   ├─ exhaust: blowdown pulses (two critically-damped pulse shapes, fast "crack"
//   │  + slow "thump") + exhaust-stroke displacement + flow turbulence noise
//   │  → header waveguide (bidirectional delay lines, open-end reflection with
//   │    loss; optional 2nd pipe for twin-silencer bikes)
//   │  → silencer (low-pass stages + chamber "boom" + tail-pipe resonance)
//   │  → radiation (high-pass + differentiation ∝ openness) → afterfire cracks
//   ├─ intake: valve-opening pulse + suction + hiss → airbox Helmholtz + runner resonances
//   ├─ mechanical: combustion knock / piston slap → block modes (fin ring on air-cooled),
//   │  valve seating ticks → head modes, cam chain, primary + gearbox whine, clutch rattle
//   ├─ starter motor (commutator buzz + reduction whine, load-modulated), kick lever
//   ├─ SFX: shift / neutral clunks, clutch lever, landing thud, skid, horn, backfire
//   └─ environment: wind (speed²), knobby tyre hum + gravel crackle (speed)
//   → soft-clip → stereo out (exhaust right, intake/starter left, NX650 pipes L/R)
// ─────────────────────────────────────────────────────────────────────────────

const TAU = Math.PI * 2;
const DN = 1e-18; // anti-denormal offset
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
function softclip(x) {
  if (x > 3) return 1;
  if (x < -3) return -1;
  const x2 = x * x;
  return (x * (27 + x2)) / (27 + 9 * x2);
}

/** Default voice. voices.js builds per-bike voices on top of this shape. */
export const DEFAULT_VOICE = {
  id: 'generic',
  idleRpm: 1300, redlineRpm: 7000, limiterRpm: 7300,
  twoStroke: false, limiterCut: true, killBang: true, gearSfx: true, overrunPops: true,
  starter: 'electric', cooling: 'air', boreMm: 100, strokeMm: 82, cc: 644,
  primaryRatio: 2.6, ratios: [2.5, 1.7, 1.3, 1.05, 0.88], balancer: true,
  // exhaust
  pipes: 1, headerLen: 1.0, headerLen2: 1.1, pipePan: 0.0, pipe2Gain: 1,
  endReflect: -0.7, valveReflect: 0.85, wgLossHz: 3200,
  mufFc: 900, mufQ: 0.75, mufStages: 2, boomHz: 95, boomDb: 5, boomQ: 1.6, tailHz: 380, tailDb: 4, tailQ: 2.5,
  openness: 0.4, turbulence: 0.35, exhGain: 1, exhPan: 0.15, bark: 0.5,
  // intake
  airboxHz: 190, airboxQ: 5, runnerHz: 560, runnerQ: 4, honk: 0.6, hiss: 0.3, intPan: -0.15,
  // mechanical
  tick: 0.6, camChain: 0.4, block: 0.5, finRing: 1.0, gearWhine: 0.35, clutchRattle: 0.5, primaryTeeth: 23,
  blockScale: 1,
  // behaviour
  lope: 1, idleWander: 1, popProb: 0.15, popGain: 1, crackle: 0.3,
  crankRpm: 380, kickRpm: 560, starterGain: 0.5, starterHz: 1, gain: 1,
  flywheel: 1, stage2: 0, // flywheel mass factor (crank-speed fluctuation ∝ 1/flywheel); stage2 = throttle where a 2nd carb barrel opens (0 = none)
  // valve/port timing as cycle fractions (0 = firing TDC, 1 = 720° 4T / 360° 2T)
  evo: 0.18, evc: 0.53, ivo: 0.47, ivc: 0.80,
  // layer trims (also handy for soloing layers when tuning)
  mixEx: 1, mixIn: 1, mixMech: 1, mixStarter: 1, mixSfx: 1, mixEnv: 1,
};

// ── small DSP building blocks ────────────────────────────────────────────────
class Rng {
  constructor(seed) { this.s = (seed >>> 0) || 0x9e3779b9; }
  next() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x >>> 0; return this.s / 4294967296; }
  bi() { return this.next() * 2 - 1; }
  gauss() { return (this.next() + this.next() + this.next() - 1.5) * 2; } // ≈ N(0, 1)
}

class Biquad { // RBJ cookbook, transposed direct form II
  constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.z1 = 0; this.z2 = 0; }
  _n(b0, b1, b2, a0, a1, a2) { const k = 1 / a0; this.b0 = b0 * k; this.b1 = b1 * k; this.b2 = b2 * k; this.a1 = a1 * k; this.a2 = a2 * k; return this; }
  _w(fs, f) { return (TAU * clamp(f, 5, fs * 0.45)) / fs; }
  lp(fs, f, q) { const w = this._w(fs, f), c = Math.cos(w), al = Math.sin(w) / (2 * q); return this._n((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al); }
  hp(fs, f, q) { const w = this._w(fs, f), c = Math.cos(w), al = Math.sin(w) / (2 * q); return this._n((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al); }
  bp(fs, f, q) { const w = this._w(fs, f), c = Math.cos(w), al = Math.sin(w) / (2 * q); return this._n(al, 0, -al, 1 + al, -2 * c, 1 - al); }
  peak(fs, f, q, db) {
    const w = this._w(fs, f), c = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, db / 40);
    return this._n(1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A);
  }
  run(x) {
    x += DN;
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
  reset() { this.z1 = this.z2 = 0; }
}

class OnePole { // one-pole low-pass
  constructor() { this.a = 1; this.y = 0; }
  set(fs, f) { this.a = 1 - Math.exp((-TAU * f) / fs); return this; }
  run(x) { this.y += this.a * (x + DN - this.y); return this.y; }
}

/** Critically damped pulse generator: impulse response ∝ t·e^(−t/τ), peak = amp at t = τ. Overlapping triggers sum. */
class Pulse {
  constructor() { this.a = 0; this.y1 = 0; this.y2 = 0; }
  trigger(amp, tau, fs) {
    const n = Math.max(tau * fs, 1.0);
    this.a = Math.exp(-1 / n);
    this.y1 += amp * Math.E * n * (1 - this.a); // peak of the cascade output ≈ amp at t ≈ τ
  }
  run() {
    const a = this.a;
    this.y1 *= a;
    this.y2 = a * this.y2 + (1 - a) * this.y1;
    if (this.y1 < 1e-12 && this.y1 > -1e-12 && this.y2 < 1e-12 && this.y2 > -1e-12) { this.y1 = 0; this.y2 = 0; }
    return this.y2;
  }
}

/** Bank of 2-pole resonators (modal synthesis of metal parts). */
class Modal {
  constructor(n) {
    this.n = n; this.c1 = new Float64Array(n); this.c2 = new Float64Array(n); this.g = new Float64Array(n);
    this.y1 = new Float64Array(n); this.y2 = new Float64Array(n);
  }
  set(i, fs, f, decay, gain) {
    f = clamp(f, 20, fs * 0.45);
    const r = Math.exp(-1 / (Math.max(decay, 1e-4) * fs)), w = (TAU * f) / fs;
    this.c1[i] = 2 * r * Math.cos(w); this.c2[i] = -r * r; this.g[i] = gain * Math.sin(w);
  }
  run(x) {
    x += DN;
    let out = 0;
    const c1 = this.c1, c2 = this.c2, g = this.g, y1 = this.y1, y2 = this.y2;
    for (let i = 0; i < this.n; i++) {
      const y = c1[i] * y1[i] + c2[i] * y2[i] + g[i] * x;
      y2[i] = y1[i]; y1[i] = y; out += y;
    }
    return out;
  }
}

class Delay {
  constructor(n) { this.buf = new Float32Array(n); this.n = n; this.i = 0; }
  push(x) { this.buf[this.i] = x; this.i = this.i + 1 === this.n ? 0 : this.i + 1; }
  /** value written d samples ago (d ≥ 1, fractional, linear interpolation) */
  tap(d) {
    let p = this.i - d; while (p < 0) p += this.n;
    const i0 = p | 0, fr = p - i0, i1 = i0 + 1 === this.n ? 0 : i0 + 1;
    return this.buf[i0] + (this.buf[i1] - this.buf[i0]) * fr;
  }
}

/** Header pipe as a bidirectional waveguide; returns the volume flow leaving the pipe end. */
class Waveguide {
  constructor() { this.f = new Delay(1024); this.b = new Delay(1024); this.len = 100; this.base = 100; this.rEnd = -0.7; this.rValve = 0.85; this.loss = new OnePole(); this.bwd = 0; }
  config(fs, lengthM, rEnd, rValve, lossHz) {
    this.base = lengthM * fs; // samples·(m/s): divide by the gas speed of sound
    this.setC(520); this.rEnd = rEnd; this.rValve = rValve; this.loss.set(fs, lossHz);
  }
  /** speed of sound in the header gas (m/s): ~480 cold idle … ~640 hot at full load */
  setC(c) { this.len = clamp(this.base / c, 2, 1000); }
  run(src) {
    this.f.push(src + this.rValve * this.bwd);
    const inc = this.f.tap(this.len);
    const refl = this.rEnd * this.loss.run(inc);
    this.b.push(refl);
    this.bwd = this.b.tap(this.len);
    return inc - refl;
  }
}

/** Filtered noise burst with attack/hold/decay envelope (difference of exponentials). */
class Burst {
  constructor() { this.e1 = 0; this.e2 = 0; this.d1 = 0; this.d2 = 0; this.hold = 0; this.f = new Biquad(); this.f2 = new Biquad(); }
  trigger(fs, amp, attack, decay, f, q, hold = 0, lpHz = 0) {
    // re-trigger keeps the envelope continuous (no click): env = e2 − e1 stays put, then rises to the new peak
    const env = this.e2 - this.e1, peak = Math.max(this.e2, amp);
    this.e2 = peak; this.e1 = peak - env;
    this.d1 = Math.exp(-1 / (Math.max(attack, 1e-4) * fs)); this.d2 = Math.exp(-1 / (Math.max(decay, 1e-4) * fs));
    this.hold = Math.max(this.hold, (hold * fs) | 0);
    this.f.bp(fs, f, q);
    if (lpHz > 0) this.f2.lp(fs, lpHz, 0.7); else this.f2.lp(fs, fs * 0.45, 0.7);
  }
  run(noise) {
    if (this.e2 < 1e-6) return 0;
    this.e1 *= this.d1;
    if (this.hold > 0) this.hold--; else this.e2 *= this.d2;
    const env = this.e2 - this.e1;
    return this.f2.run(this.f.run(noise * env));
  }
}

// ── the synth ────────────────────────────────────────────────────────────────
const CTRL = 32; // control-rate sub-block (samples)
const kf = (dt, tc) => 1 - Math.exp(-dt / tc); // one-pole smoothing coefficient

// Shared crank and collector. Compile once per voice so per-sample cost stays
// independent of cylinder count between events, including overlapping intakes.
function cylinderSchedule(v, phi) {
  const events = [], suction = new Float32Array(720), displacement = new Float32Array(720);
  const meanLength = v.primaryLengths.reduce((a, b) => a + b, 0) / v.cylinders;
  v.firing.forEach((tdc, cylinder) => {
    // Approximate primary spreading. Longer pipes soften the fast component
    // and broaden the pulse before the shared collector.
    const spread = v.primaryLengths[cylinder] / meanLength;
    for (const kind of ['tdc', 'evo', 'ivo', 'evc', 'ivc']) {
      const phase = (tdc / 720 + (kind === 'tdc' ? 0 : v[kind])) % 1;
      events.push({ phase, kind, cylinder, spread });
    }
    for (let i = 0; i < 720; i++) {
      const p = ((i + 720 - tdc) % 720) / 720;
      if (p > v.ivo && p < v.ivc) suction[i] += Math.sin(Math.PI * (p - v.ivo) / (v.ivc - v.ivo)) ** 2;
      if (p > 0.25 && p < 0.5) displacement[i] += Math.sin(Math.PI * (p - 0.25) * 4) ** 2;
    }
  });
  events.sort((a, b) => a.phase - b.phase);
  let next = 0;
  while (next < events.length && events[next].phase <= phi) next++;
  return { events, next, suction, displacement, pressure: new Float32Array(v.cylinders) };
}

export class ThumperSynth {
  constructor(fs, seed = 0x1234567) {
    this.fs = fs;
    this.rng = new Rng(seed);
    this.v = Object.assign({}, DEFAULT_VOICE);
    // targets (from update())
    this.p = { rpm: 0, throttle: 0, load: 0, gear: 0, clutch: 1, speed: 0, running: 0, limiter: 0 };
    // smoothed state
    this.rpmEff = 0; this.rpmS = 0; this.thr = 0; this.thrSlow = 0; this.load = 0; this.clutch = 1; this.speed = 0; this.gear = 0;
    this.time = 0; this.egt = 0.3;
    this.phi = 0.6; this.cycP = 0; this.cycFired = false; this.cycJit = 1; this.wander = 0; this.wanderT = 0;
    this.aRun = 0; this.cComp = 0; this.combustion = false; this.prevRunning = 0; this.killed = false;
    this.catchCycles = 0; this.pumpBoost = 0; this.overrunHeat = 0; this.limitCut = false; this.popPending = false; this.popPhase = 0; this.popAmp = 0;
    this.refirePop = false; this.rundown = false; this.firstFire = false;
    // start sequences
    this.startKind = ''; this.startT = 0; this.kicks = 0; this.kickT = -1; this.kickReturned = true; this.starterOn = false;
    this.starterLevel = 0; this.starterPhase = 0; this.starterPhase2 = 0; this.starterSpin = 0; this.crankProfile = 0;
    this.pendingAfterfire = -1; this.wanderTarget = 0; this.gustTarget = 0; this.idleF = 0; this.whF1 = 0; this.whF2 = 0; this.rateNorm = 1; this._nA = -1; this._nC = -1;
    // DSP
    this.pFast = new Pulse(); this.pSlow = new Pulse(); this.pInt = new Pulse(); this.pPop = new Pulse();
    this.turbLP = new OnePole(); this.hissLP = new OnePole();
    this.wg1 = new Waveguide(); this.wg2 = new Waveguide();
    this.muf = [new Biquad(), new Biquad(), new Biquad(), new Biquad()]; // lp, lp, boom, tail (pipe 1)
    this.muf2 = [new Biquad(), new Biquad(), new Biquad(), new Biquad()]; // pipe 2
    this.radHP = new Biquad(); this.radHP2 = new Biquad(); this.xPrev = 0; this.xPrev2 = 0;
    this.airbox = new Biquad(); this.runner = new Biquad(); this.hissBP = new Biquad(); this.intHP = new Biquad();
    this.block = new Modal(6); this.head = new Modal(5); this.clutchBank = new Modal(4); this.lever = new Modal(5);
    this.thump1 = new Modal(1); this.thump2 = new Modal(1);
    this.camBP = new Biquad(); this.camLP = new OnePole();
    this.whPh1 = 0; this.whPh2 = 0; this.whineAmp = 0;
    this.rattleLeft = 0; this.rattleTimer = 0; this.rattleAmp = 0;
    this.crack = new Burst(); this.gravel = new Burst(); this.puff = new Burst(); this.skid = new Burst(); this.dirt = new Burst(); this.misc = new Burst();
    this.starterBP = new Biquad(); this.starterLP = new OnePole();
    this.hornPh = 0; this.hornT = 0; this.hornBP = new Biquad();
    this.windL = new Biquad(); this.windR = new Biquad(); this.windLP2 = new Biquad(); this.windLP2R = new Biquad(); this.gust = 0; this.gustT = 0;
    this.tyreBP = new Biquad(); this.tyreLP = new Biquad(); this.crackleRate = 0;
    this.outHP_L = new Biquad(); this.outHP_R = new Biquad();
    this.events = [];
    this.excBlock = 0; this.excHead = 0; this.excClutch = 0; this.excLever = 0; this.excT1 = 0; this.excT2 = 0;
    this.applyVoice(this.v);
  }

  // ── configuration ──
  applyVoice(voice) {
    const v = (this.v = Object.assign({}, DEFAULT_VOICE, voice || {}));
    const fs = this.fs;
    this.multi = v.firing?.length > 1 ? cylinderSchedule(v, this.phi) : null;
    if (this.multi) {
      this.pendingAfterfire = -1; this.popPending = this.refirePop = false; this.pumpBoost = 0;
    }
    this.cycleDiv = v.twoStroke ? 60 : 120; // cycle frequency: rpm/60 for 2T, rpm/120 for 4T
    this.wg1.config(fs, v.headerLen, v.endReflect, v.valveReflect, v.wgLossHz);
    this.wg2.config(fs, v.headerLen2, v.endReflect, v.valveReflect, v.wgLossHz * 0.9);
    const setMuf = (m, k) => {
      m[0].lp(fs, v.mufFc * k, v.mufQ);
      // 2nd stage: absorptive packing → broad high-shelf cut rather than a 2nd low-pass
      m[1].peak(fs, Math.min(v.mufFc * 3.2 * k, fs * 0.4), 0.5, v.mufStages > 1 ? -9 : -3);
      m[2].peak(fs, v.boomHz * k, v.boomQ, v.boomDb);
      m[3].peak(fs, v.tailHz * k, v.tailQ, v.tailDb);
    };
    setMuf(this.muf, 1); setMuf(this.muf2, 1.12);
    this.radHP.hp(fs, 32, 0.6); this.radHP2.hp(fs, 32, 0.6);
    this.diffK = fs / (TAU * 700);
    this.turbLP.set(fs, 4200); this.hissLP.set(fs, 2500);
    this.airbox.bp(fs, v.airboxHz, v.airboxQ); this.runner.bp(fs, v.runnerHz, v.runnerQ);
    this.hissBP.bp(fs, 1400, 0.8); this.intHP.hp(fs, 60, 0.7);
    // engine block modes (scale with bore: bigger = lower), fin ring on air-cooled engines
    const bs = v.blockScale * (100 / v.boreMm), fr = v.finRing;
    const bf = [470, 890, 1430, 2080, 3010, 4350], bd = [0.045, 0.035, 0.028, 0.022, 0.016, 0.011], bg = [0.7, 1, 0.8, 0.6, 0.45, 0.3];
    for (let i = 0; i < 6; i++) this.block.set(i, fs, bf[i] * bs, bd[i] * (0.6 + 0.6 * fr), bg[i]);
    const hf = [2350, 3420, 4780, 6150, 7900], hd = [0.012, 0.009, 0.007, 0.006, 0.004], hg = [1, 0.9, 0.7, 0.5, 0.35];
    for (let i = 0; i < 5; i++) this.head.set(i, fs, hf[i] * (0.9 + 0.1 * bs), hd[i] * (0.7 + 0.5 * fr), hg[i]);
    const cf = [1180, 1760, 2630, 3720], cd = [0.02, 0.016, 0.012, 0.009];
    for (let i = 0; i < 4; i++) this.clutchBank.set(i, fs, cf[i], cd[i], 1 - i * 0.18);
    const lf = [640, 1530, 2770, 4120, 5600], ld = [0.08, 0.06, 0.045, 0.03, 0.02], lg = [0.8, 1, 0.8, 0.55, 0.35];
    for (let i = 0; i < 5; i++) this.lever.set(i, fs, lf[i], ld[i], lg[i]);
    this.thump1.set(0, fs, 62, 0.09, 1); this.thump2.set(0, fs, 118, 0.05, 1);
    this.camBP.bp(fs, 2600, 1.5); this.camLP.set(fs, 900);
    this.starterBP.bp(fs, 900, 0.9); this.starterLP.set(fs, 3500);
    this.hornBP.bp(fs, 1100, 0.9);
    this.windLP2.lp(fs, 2500, 0.6); this.windLP2R.lp(fs, 2500, 0.6);
    this.tyreLP.lp(fs, 260, 0.7);
    this.outHP_L.hp(fs, 22, 0.7); this.outHP_R.hp(fs, 22, 0.7);
    // pans (constant-power-ish)
    const pan = (p) => [Math.cos((p + 1) * Math.PI / 4) * Math.SQRT2, Math.sin((p + 1) * Math.PI / 4) * Math.SQRT2];
    [this.exL, this.exR] = pan(v.pipes > 1 ? -v.pipePan : v.exhPan);
    [this.ex2L, this.ex2R] = pan(v.pipes > 1 ? v.pipePan : v.exhPan);
    [this.inL, this.inR] = pan(v.intPan);
    [this.stL, this.stR] = pan(-0.2);
    this.coolAir = v.cooling === 'liquid' ? 0.35 : v.cooling === 'air-oil' ? 0.8 : 1;
  }

  setParams(rpm, throttle, load, gear, clutch, speed, running, limiter) {
    const p = this.p;
    p.rpm = rpm > 0 ? rpm : 0; p.throttle = clamp(throttle || 0, 0, 1); p.load = clamp(load || 0, -1, 1);
    p.gear = gear | 0; p.clutch = clamp(clutch == null ? 1 : clutch, 0, 1); p.speed = Math.abs(speed || 0);
    p.running = running ? 1 : 0; p.limiter = limiter ? 1 : 0;
  }

  /** Discrete events: {type:'start', kind} | {type:'stop'} | {type:'sfx', name, strength} | {type:'voice', voice} | {type:'reset'} */
  event(e) {
    const fs = this.fs, rng = this.rng;
    switch (e.type) {
      case 'voice': this.applyVoice(e.voice); break;
      case 'reset': this.rpmEff = this.rpmS = 0; this.starterOn = false; this.startKind = ''; break;
      case 'start': {
        let kind = e.kind || (this.v.starter === 'kick' ? 'kick' : 'electric');
        this.killed = false; this.startKind = kind; this.startT = 0; this.rundown = false;
        if (kind === 'kick') { this.kicks = 0; this._kick(); }
        else {
          this.starterOn = true; this.starterSpin = 0;
          // solenoid clack + bendix engagement
          this.excHead += 0.12; this.excLever += 0.1;
          this.misc.trigger(fs, 0.1, 0.0005, 0.01, 3200, 1.2);
        }
        break;
      }
      case 'stop': {
        if (this.v.killBang !== false && !this.killed && this.rpmEff > 3200 && this.combustion) this.pendingAfterfire = (0.03 + 0.05 * rng.next()) * fs; // kill-switch bang at revs
        this.killed = true; this.starterOn = false; this.startKind = '';
        break;
      }
      case 'sfx': this._sfx(e.name, e.strength == null ? 1 : e.strength); break;
    }
  }

  _kick() {
    const fs = this.fs;
    this.kicks++; this.kickT = 0; this.kickReturned = false;
    // kick gear engages: steel lever clank + low knock through the cases
    this.excLever += 0.9; this.excT2 += 0.5; this.excBlock += 0.1;
    this.misc.trigger(fs, 0.25, 0.001, 0.03, 900, 0.8);
  }

  _sfx(name, s) {
    const fs = this.fs, rng = this.rng, v = this.v;
    s = clamp(+s || 0, 0, 2);
    switch (name) {
      case 'shift': if (v.gearSfx === false) break;
        this.excT2 += 0.9 * s; this.excT1 += 0.4 * s; this.excLever += 0.3 * s; this.excBlock += 0.08 * s;
        this.misc.trigger(fs, 0.15 * s, 0.0008, 0.025, 1300, 0.9); break;
      case 'neutral': if (v.gearSfx === false) break;
        this.excLever += 0.18 * s; this.excHead += 0.25 * s; this.excT2 += 0.25 * s; break;
      case 'clutch': this.excHead += 0.18 * s; this.misc.trigger(fs, 0.12 * s, 0.0005, 0.01, 4200, 1.5); break;
      case 'land': this.excT1 += 2.2 * s; this.excT2 += 0.9 * s; this.excLever += 0.25 * s;
        this.dirt.trigger(fs, 0.9 * s, 0.002, 0.12, 380, 0.6, 0, 1200); break;
      case 'skid': this.skid.trigger(fs, 0.55 * s, 0.03, 0.18, 900 + 500 * rng.next(), 0.7, 0.25); break;
      case 'backfire': this._pop(1.8 * s); break;
      case 'horn': this.hornT = (0.45 * fs) | 0; break;
      case 'kill': this.event({ type: 'stop' }); break;
    }
  }

  _pop(amp) {
    const fs = this.fs, v = this.v, rng = this.rng;
    const a = amp * v.popGain;
    this.pPop.trigger(a * (0.9 + 0.5 * rng.next()), 0.00018 + 0.00015 * rng.next(), fs);
    this.crack.trigger(fs, a * (0.25 + 0.75 * v.openness) * 0.7, 0.0003, 0.01 + 0.02 * rng.next(), 1500 + 1800 * rng.next(), 0.7);
    this.excT1 += a * 0.5;
  }

  // ── per-cycle decisions (at firing TDC) ──
  _newCycle() {
    const v = this.v, rng = this.rng, rpm = this.rpmS;
    const idleF = clamp((2300 - rpm) / 1000, 0, 1) * (1 - clamp(this.thr * 3, 0, 1));
    let fire = this.combustion;
    if (this.multi && this.thr < 0.06 && rpm > 2200) fire = false; // EFI overrun cut
    if (fire && this.limitCut) fire = rng.next() < 0.42; // ignition cut on the limiter
    let P = 0;
    if (fire) {
      const thr = this.thr, load = Math.max(0, this.load);
      P = 0.22 + 0.78 * Math.pow(thr, 0.75) * (0.62 + 0.38 * Math.max(load, thr * 0.6));
      // cycle-to-cycle combustion variation: large at idle (lope), small under load
      P *= 1 + v.lope * (0.04 + 0.16 * idleF) * rng.gauss();
      if (idleF > 0 && rng.next() < 0.06 * v.lope * idleF) P *= 0.35 + 0.35 * rng.next(); // lazy cycle
      // overrun: closed throttle at speed → weak, irregular burbles
      const overrun = this.thr < 0.06 && rpm > 2200;
      if (overrun) {
        P = 0.05 + 0.12 * rng.next();
        if (rng.next() < 0.3) P = 0;
      }
      if (this.catchCycles > 0) { P *= 1.35; this.catchCycles--; }
      P += this.pumpBoost; this.pumpBoost *= 0.5;
      // afterfire / decel pops
      const popRpm = clamp((rpm - 2400) / 2600, 0, 1);
      let pp = 0;
      if (overrun && v.overrunPops !== false) pp = v.popProb * (0.2 + 0.8 * this.overrunHeat) * popRpm;
      if (this.refirePop && v.overrunPops !== false) { pp = Math.max(pp, v.popProb * 1.5); this.refirePop = false; }
      if (pp > 0 && rng.next() < pp) { this.popPending = true; this.popPhase = 0.2 + 0.45 * rng.next(); this.popAmp = 0.5 + 0.8 * rng.next(); }
      else if (overrun && v.overrunPops !== false && rng.next() < v.crackle * popRpm * 0.5) { this.popPending = true; this.popPhase = 0.22 + 0.5 * rng.next(); this.popAmp = 0.12 + 0.18 * rng.next(); }
      if (!this.firstFire) { this.firstFire = true; }
    } else if (this.combustion && this.limitCut) {
      this.refirePop = rng.next() < 0.5;
    }
    this.cycFired = P > 0;
    this.cycP = clamp(P, 0, 1.6);
    // cycle period jitter (idle lope) and crank-speed fluctuation depth
    this.cycJit = 1 + v.lope * 0.03 * idleF * rng.gauss();
    const rr = clamp(v.idleRpm / Math.max(rpm, 200), 0, 2.5);
    this.aRun = this.cycFired ? clamp((0.06 * rr * (0.5 + this.cycP) * v.lope) / v.flywheel, 0, 0.16) : 0;
  }

  // Events cross the audio-rate phase, including coincident events and wrap.
  // Remember each burn until its own exhaust opens, even across a gear change.
  _cylinderEvent(event, intakeA, tickA, blockA, rattleOn) {
    const { kind, cylinder, spread } = event;
    const { v, fs, rng, multi } = this;
    if (kind === 'tdc') {
      this._newCycle();
      multi.pressure[cylinder] = this.cycP;
      this.excBlock += blockA * 6 * this.cycP;
      if (rattleOn > 0 && this.cycFired) {
        this.rattleLeft = 2; this.rattleTimer = (0.004 * fs) | 0; this.rattleAmp = rattleOn;
      }
    } else if (kind === 'evo') {
      const p = multi.pressure[cylinder], t60 = 10 / Math.max(this.rpmS, 300);
      // Smaller chambers empty faster. Keep a weak pumping pulse on EFI cut.
      const duration = spread * (v.boreMm / 100) * (1.15 - 0.55 * p * v.bark);
      const share = 0.2 + 0.45 * p * v.bark;
      if (p > 0) this.pFast.trigger(1.5 * p * share / spread, duration * (0.00028 + 0.05 * t60), fs);
      this.pSlow.trigger(0.035 + p * (1 - share) / spread, duration * (0.0006 + 0.32 * t60), fs);
      this.excHead += tickA * 0.4;
    } else if (kind === 'ivo') {
      this.pInt.trigger(intakeA * 0.5, 0.0006 + 0.6 / Math.max(this.rpmS, 300), fs);
      this.excHead += tickA * 0.35;
    } else this.excHead += tickA * (0.8 + 0.4 * rng.next());
  }

  // ── control rate ──
  _control(n) {
    const v = this.v, p = this.p, fs = this.fs, dt = n / fs, rng = this.rng;
    this.time += dt;
    // running edge
    if (p.running && !this.prevRunning) {
      if (!this.killed || this.startKind) { this.catchCycles = 3; this.killed = false; }
    }
    if (!p.running && this.prevRunning) { this.killed = false; this.rundown = true; }
    this.prevRunning = p.running;
    // start sequences
    let crank = 0;
    if (this.startKind) {
      this.startT += dt;
      if (this.startKind === 'kick') {
        if (this.kickT >= 0) {
          this.kickT += dt;
          const t = this.kickT;
          crank = t < 0.06 ? (v.kickRpm * t) / 0.06 : t < 0.42 ? v.kickRpm * (1 - 0.75 * (t - 0.06) / 0.36) : Math.max(0, v.kickRpm * 0.25 * (1 - (t - 0.42) / 0.1));
          if (!this.kickReturned && t > 0.5) { this.kickReturned = true; this.excLever += p.running ? 0.3 : 0.45; this.excHead += 0.15; }
          if (t > 0.85) {
            if (!p.running && this.kicks < 3) this._kick();
            else if (t > 0.9) { this.kickT = -1; if (p.running || this.kicks >= 3) this.startKind = ''; }
          }
        }
      } else {
        if (this.starterOn) {
          this.starterSpin = Math.min(1, this.starterSpin + dt / 0.12);
          crank = v.crankRpm * this.starterSpin;
          if ((p.running && p.rpm > 500) || this.startT > 4) {
            this.starterOn = false; this.excLever += 0.15; // starter clutch overruns / pinion retracts
          }
        } else if (this.starterLevel < 0.01) this.startKind = '';
      }
    }
    this.crankProfile = crank;
    // effective rpm
    let target = p.rpm;
    const firing = p.running && !this.killed;
    if (!firing && crank > target) target = crank;
    if (!firing && target < this.rpmEff && !crank) {
      // run-down: compression brakes a big single quickly
      const fall = (900 + 2.0 * this.rpmEff) * dt;
      this.rpmEff = Math.max(target, this.rpmEff - fall);
      if (this.rundown && this.rpmEff < 140 && this.rpmEff > 0) {
        this.rundown = false; this.excT1 += 0.12; this.excBlock += 0.04; this.excT2 += 0.06; // rocks back off compression
      }
      if (this.rpmEff < 60) this.rpmEff = 0;
    } else {
      this.rpmEff = target;
      if (firing && target > 400) this.rundown = true;
    }
    this.combustion = firing && this.rpmEff > 330;
    // smoothed controls
    this.thr += (p.throttle - this.thr) * kf(dt, 0.012);
    const dThr = p.throttle - this.thrSlow;
    this.thrSlow += dThr * kf(dt, 0.18);
    if (dThr > 0.25 && this.combustion && !this.multi) this.pumpBoost = Math.max(this.pumpBoost, 0.25); // accelerator pump squirt
    if (this.thrSlow - p.throttle > 0.2 && p.throttle < 0.08 && this.rpmEff > 2600) this.overrunHeat = 1;
    this.overrunHeat *= Math.exp(-dt / 1.3);
    this.load += (p.load - this.load) * kf(dt, 0.05);
    this.clutch += (p.clutch - this.clutch) * kf(dt, 0.03);
    this.speed += (p.speed - this.speed) * kf(dt, 0.15);
    if (p.gear !== this.gear) this.gear = p.gear;
    this.limitCut = v.limiterCut !== false && this.combustion && (p.limiter > 0 || this.rpmEff > v.limiterRpm);
    // idle hunting (slow random walk)
    this.wanderT -= dt;
    if (this.wanderT <= 0) { this.wanderT = 0.4 + rng.next() * 0.9; this.wanderTarget = rng.gauss(); }
    this.wander += ((this.wanderTarget || 0) - this.wander) * kf(dt, 0.5);
    // compression braking depth when not firing (decompressor softens it)
    this.cComp = this.combustion ? 0.04 : clamp(0.32 * (1 - this.rpmEff / 1500), 0.05, 0.3);
    // starter motor level
    const stT = this.starterOn ? 1 : 0;
    this.starterLevel += (stT - this.starterLevel) * kf(dt, this.starterOn ? 0.03 : 0.12);
    // environment filters
    const spd = this.speed;
    const wfc = 180 + spd * 28;
    this.windL.lp(fs, wfc, 0.55); this.windR.lp(fs, wfc * 1.07, 0.55);
    this.gustT -= dt; if (this.gustT <= 0) { this.gustT = 0.3 + rng.next() * 0.8; this.gustTarget = rng.next(); }
    this.gust += ((this.gustTarget || 0) - this.gust) * kf(dt, 0.35);
    const knobHz = (spd / (TAU * 0.34)) * 48; // knob impacts per second
    this.tyreBP.bp(fs, clamp(knobHz, 30, 3000), 2.5);
    this.crackleRate = spd > 0.3 ? spd * 6 : 0;
    // whine frequencies
    const g = this.gear;
    const crankHz = this.rpmS / 60;
    this.whF1 = crankHz * v.primaryTeeth;
    const ratio = g > 0 && v.ratios && v.ratios[g - 1] ? v.ratios[g - 1] : 1;
    const teeth = 30 / (1 + ratio) * 1.4 + 6;
    this.whF2 = (crankHz / v.primaryRatio) * teeth;
    const loadAbs = Math.abs(this.load);
    const wT = g > 0 ? v.gearWhine * this.clutch * (0.25 + 0.75 * Math.max(loadAbs, this.thr * 0.7)) * clamp(this.rpmS / v.redlineRpm, 0, 1.2) : 0;
    this.whineAmp += (wT - this.whineAmp) * kf(dt, 0.08);
    this.idleF = clamp((2300 - this.rpmS) / 1000, 0, 1);
    // exhaust gas temperature (slow): hotter gas → higher speed of sound → pipe resonances rise under load
    const egtT = this.combustion ? clamp(0.2 + 0.8 * Math.max(this.thr, Math.max(0, this.load) * 0.8) * (0.4 + 0.6 * clamp(this.rpmS / v.redlineRpm, 0, 1)), 0, 1) : 0;
    this.egt += (egtT - this.egt) * kf(dt, egtT > this.egt ? 1.5 : 4);
    const cGas = 480 + 160 * this.egt;
    this.wg1.setC(cGas); this.wg2.setC(cGas);
    // pending events
    if (this.pendingAfterfire >= 0) { this.pendingAfterfire -= n; if (this.pendingAfterfire < 0) { this._pop(1.4); this.pendingAfterfire = -1; } }
  }

  /** Normalise intra-cycle crank modulation so mean cycle period stays exactly cycleDiv/rpm. */
  _updateRateNorm(a, c) {
    this._nA = a; this._nC = c;
    let T = 0;
    for (let k = 0; k < 64; k++) {
      const ph = (k + 0.5) / 64;
      let b = 0.5 + 0.5 * Math.cos(TAU * (ph + 0.03)); b *= b; b *= b; b *= b;
      T += 1 / Math.max(0.05, 1 + a * Math.sin(TAU * ph) - c * b);
    }
    this.rateNorm = T / 64;
  }

  /** Render n samples into outL/outR starting at offset. */
  render(outL, outR, offset, n) {
    const v = this.v, fs = this.fs, rng = this.rng;
    const multi = this.multi;
    const kRpm = 1 - Math.exp(-1 / (0.012 * fs));
    let i = 0;
    while (i < n) {
      const m = Math.min(CTRL, n - i);
      this._control(m);
      // per-sub-block constants
      const thr = this.thr, rpmNorm = clamp(this.rpmS / v.redlineRpm, 0, 1.3);
      const wander = 1 + 0.018 * v.idleWander * this.idleF * this.wander;
      const cComp = this.cComp, aRunBase = this.aRun;
      if (!multi && (cComp !== this._nC || aRunBase !== this._nA)) this._updateRateNorm(aRunBase, cComp);
      const compNorm = this.rateNorm;
      const st2 = v.stage2 > 0 ? 1 + 0.8 * clamp((thr - v.stage2) / 0.25, 0, 1) : 1;
      const intakeA = st2 * (0.25 + 1.1 * Math.pow(thr, 1.2)) * (0.6 + 0.4 * Math.max(0, this.load)) * (0.5 + 0.7 * rpmNorm) * (this.combustion ? 1 : 0.35);
      const hissA = v.hiss * thr * (0.3 + rpmNorm);
      const camA = v.twoStroke ? 0 : v.camChain * 0.003 * (0.4 + rpmNorm) * this.coolAir * (this.rpmS > 50 ? 1 : 0);
      const turbA = v.turbulence;
      const dispA = 0.035 + 0.035 * thr;
      const whA = this.whineAmp * 0.02, wF1 = (TAU * this.whF1) / fs, wF2 = (TAU * this.whF2) / fs;
      const stLev = this.starterLevel, stHz = (this.rpmS / 60) * 30 * v.starterHz; // motor ≈ 30:1 reduction
      const windA = 0.16 * (this.speed / 25) * (this.speed / 25) * (0.75 + 0.5 * this.gust);
      const tyreA = 0.06 * clamp(this.speed / 20, 0, 1.6);
      const crackP = this.crackleRate / fs;
      const exG = v.exhGain * 0.55, inG = v.honk * 5;
      const tickA = v.twoStroke ? 0 : v.tick * 0.012 * this.coolAir * (0.5 + rpmNorm);
      const blockA = v.block * 0.012;
      const rattleOn = this.gear === 0 && this.clutch > 0.6 && this.combustion ? v.clutchRattle * this.idleF * (1 - thr) : 0;
      const gain = v.gain * 0.8;
      for (let j = 0; j < m; j++, i++) {
        const nz = rng.bi();
        // ── crank / cycle phasor ──
        this.rpmS += (this.rpmEff - this.rpmS) * kRpm;
        const phi0 = this.phi;
        let dphi = 0, mod = 1;
        if (multi) {
          // Follow smoothed shaft speed directly, without single-cylinder compression ripple.
          if (this.rpmS > 1) dphi = this.rpmS / this.cycleDiv / fs * wander;
        } else if (this.rpmS > 1) {
          const c = Math.cos(TAU * (phi0 + 0.03));
          let b = 0.5 + 0.5 * c; b *= b; b *= b; b *= b;
          mod = (1 + aRunBase * Math.sin(TAU * phi0) - cComp * b) * compNorm;
          dphi = (this.rpmS / this.cycleDiv / fs) * this.cycJit * wander * mod;
        }
        let phi = phi0 + dphi, wrapped = false;
        if (phi >= 1) { phi -= 1; wrapped = true; this.phi = phi; if (!multi) this._newCycle(); }
        this.phi = phi;
        // threshold crossing helper inlined: crossed(t) = wrapped ? (t > phi0 || t <= phi) : (phi0 < t && t <= phi)
        const P = this.cycP;
        if (multi) {
          if (wrapped) {
            while (multi.next < multi.events.length) {
              this._cylinderEvent(multi.events[multi.next++], intakeA, tickA, blockA, rattleOn);
            }
            multi.next = 0;
          }
          while (multi.next < multi.events.length && multi.events[multi.next].phase <= phi) {
            this._cylinderEvent(multi.events[multi.next++], intakeA, tickA, blockA, rattleOn);
          }
        } else if (dphi > 0) {
          // combustion knock / piston rock at firing TDC
          if (wrapped ? (0.015 > phi0 || 0.015 <= phi) : (phi0 < 0.015 && 0.015 <= phi)) {
            if (this.cycFired) this.excBlock += blockA * 8 * P * (0.6 + 0.4 * rng.next());
          }
          // exhaust valve opens → blowdown
          const evo = v.evo;
          if (phi0 < evo && evo <= phi) {
            const r = Math.max(this.rpmS, 300);
            const t60 = 10 / r; // seconds per 60° crank
            if (this.cycFired) {
              const sharp = 1.25 - 0.55 * clamp(P, 0, 1) * (0.5 + v.bark);
              const tauS = (0.0006 + 0.32 * t60) * sharp * (1 + 0.1 * rng.bi());
              const tauF = (0.00028 + 0.05 * t60) * sharp * (1 + 0.12 * rng.bi());
              const fastShare = clamp(0.25 + 0.45 * P * v.bark * (0.4 + v.openness), 0.15, 0.8);
              const A = Math.pow(P, 1.1);
              this.pFast.trigger(A * fastShare * 1.6, tauF, fs);
              this.pSlow.trigger(A * (1 - fastShare), tauS, fs);
            } else {
              this.pSlow.trigger(0.025, 0.002 + 0.4 * t60, fs); // residual puff (no combustion)
            }
            this.excHead += tickA * 0.4;
          }
          if (phi0 < v.evc && v.evc <= phi) this.excHead += tickA * (0.8 + 0.4 * rng.next());
          if (phi0 < v.ivo && v.ivo <= phi) {
            this.pInt.trigger(intakeA * 0.6, 0.0012 + 0.06 * (10 / Math.max(this.rpmS, 300)), fs);
            this.excHead += tickA * 0.35;
            if (!v.twoStroke && this.cycFired && this.gear > 0) this.excBlock += blockA * 0.8; // piston slap at overlap TDC (4T only)
          }
          if (phi0 < v.ivc && v.ivc <= phi) this.excHead += tickA * (0.9 + 0.4 * rng.next());
          // decompressor puff while cranking / run-down
          if (!this.combustion && phi0 < 0.93 && 0.93 <= phi && this.rpmS < 900) {
            this.puff.trigger(fs, 0.08 * clamp(this.rpmS / 400, 0, 1.2), 0.01, 0.06, 700, 0.7);
          }
          // afterfire pop
          if (this.popPending && phi0 < this.popPhase && this.popPhase <= phi) { this.popPending = false; this._pop(this.popAmp); }
          // clutch basket rattle after each firing at idle
          if (rattleOn > 0 && wrapped && this.cycFired) { this.rattleLeft = 2 + ((rng.next() * 4) | 0); this.rattleTimer = (0.004 * fs) | 0; this.rattleAmp = rattleOn; }
        }
        // ── exhaust ──
        const bf = this.pFast.run(), bs = this.pSlow.run(), bp = this.pPop.run();
        let disp = 0;
        const degree = (phi * 720) | 0;
        if (multi) disp = this.rpmS > 1 ? multi.displacement[degree] * dispA : 0;
        else if (phi > 0.25 && phi < 0.5) { const s = Math.sin(Math.PI * (phi - 0.25) * 4); disp = s * s * dispA * (this.rpmS > 1 ? 1 : 0); }
        const turb = this.turbLP.run(nz) * (bf * 2.2 + bs * 1.1 + disp * 2 + bp * 1.5) * turbA;
        const src = bf + bs + disp + bp + turb;
        let ex1, ex2 = 0;
        if (v.pipes > 1) {
          ex1 = this.wg1.run(src * 0.5);
          ex2 = this.wg2.run(src * 0.5 * v.pipe2Gain);
        } else ex1 = this.wg1.run(src);
        // silencer
        const mu = this.muf;
        let x = mu[3].run(mu[2].run(mu[1].run(mu[0].run(ex1))));
        x = this.radHP.run(x);
        let exOut = x + v.openness * (x - this.xPrev) * this.diffK;
        this.xPrev = x;
        let exOut2 = 0;
        if (v.pipes > 1) {
          const m2 = this.muf2;
          let y = m2[3].run(m2[2].run(m2[1].run(m2[0].run(ex2))));
          y = this.radHP2.run(y);
          exOut2 = y + v.openness * (y - this.xPrev2) * this.diffK;
          this.xPrev2 = y;
        }
        const cr = this.crack.run(nz);
        exOut = (exOut + cr) * exG; exOut2 = (exOut2 + cr * 0.6) * exG;
        // ── intake ──
        const ip = this.pInt.run();
        let suc = 0;
        const intakeWrapped = v.ivo > v.ivc;
        const intakeSpan = intakeWrapped ? 1 - v.ivo + v.ivc : v.ivc - v.ivo;
        if (multi) suc = this.rpmS > 1 ? multi.suction[degree] : 0;
        else if (intakeWrapped ? (phi > v.ivo || phi < v.ivc) : (phi > v.ivo && phi < v.ivc)) {
          const pos = intakeWrapped ? (phi >= v.ivo ? phi - v.ivo : 1 - v.ivo + phi) : phi - v.ivo;
          const s = Math.sin(Math.PI * pos / intakeSpan); suc = s * s;
        }
        const iSrc = ip + suc * intakeA * 0.08 + this.hissLP.run(nz) * suc * hissA * 0.8;
        let inOut = this.airbox.run(iSrc) * 1.0 + this.runner.run(iSrc) * 0.55;
        inOut = this.intHP.run(inOut + this.hissBP.run(nz) * suc * hissA * 0.05) * inG;
        // ── mechanical ──
        let mech = this.block.run(this.excBlock + nz * 0.0004 * rpmNorm * v.block) * this.coolAir;
        mech += this.head.run(this.excHead) * 0.6;
        this.excBlock = 0; this.excHead = 0;
        // cam chain whirr: noise band, modulated at cam speed
        if (camA > 0) mech += this.camBP.run(nz) * camA * (0.7 + 0.3 * Math.sin(TAU * 2 * phi * 2));
        // gear whine
        if (whA > 1e-6) {
          this.whPh1 += wF1; if (this.whPh1 > TAU) this.whPh1 -= TAU;
          this.whPh2 += wF2; if (this.whPh2 > TAU) this.whPh2 -= TAU;
          mech += whA * (Math.sin(this.whPh1) * 0.6 + Math.sin(this.whPh2) + 0.25 * Math.sin(2 * this.whPh2)) * (1 + 0.15 * nz);
        }
        // clutch rattle clicks
        if (this.rattleLeft > 0 && --this.rattleTimer <= 0) {
          this.excClutch += this.rattleAmp * (0.3 + 0.7 * rng.next()) * 0.25;
          this.rattleLeft--; this.rattleTimer = ((0.003 + 0.009 * rng.next()) * fs) | 0;
        }
        mech += this.clutchBank.run(this.excClutch) * 0.15; this.excClutch = 0;
        // ── starter motor ──
        let st = 0;
        if (stLev > 0.002) {
          this.starterPhase += (stHz * mod) / fs; if (this.starterPhase >= 1) this.starterPhase -= 1;
          this.starterPhase2 += (stHz * mod * 9) / fs; if (this.starterPhase2 >= 1) this.starterPhase2 -= 1; // commutator / pinion
          const saw = this.starterPhase * 2 - 1;
          st = this.starterBP.run(saw * 0.5 + nz * 0.25) + 0.25 * Math.sin(TAU * this.starterPhase2) + this.starterLP.run(nz) * 0.15;
          st *= stLev * v.starterGain * 0.12;
        }
        // ── SFX ──
        let sfx = this.lever.run(this.excLever) * 0.12 + this.thump1.run(this.excT1) * 0.25 + this.thump2.run(this.excT2) * 0.18;
        this.excLever = 0; this.excT1 = 0; this.excT2 = 0;
        sfx += this.misc.run(nz) + this.puff.run(nz) * (0.5 + v.openness) + this.skid.run(nz * (0.6 + 0.4 * Math.abs(rng.bi())));
        sfx += this.dirt.run(nz) * 0.6 + this.gravel.run(nz);
        if (this.hornT > 0) {
          this.hornT--;
          this.hornPh += 415 / fs; if (this.hornPh >= 1) this.hornPh -= 1;
          const sq = this.hornPh < 0.5 ? 1 : -1;
          sfx += this.hornBP.run(sq) * 0.08 * Math.min(1, this.hornT / (0.02 * fs));
        }
        // ── environment ──
        let envL = 0, envR = 0;
        if (windA > 1e-6) {
          envL = this.windLP2.run(this.windL.run(nz)) * windA * 3;
          envR = this.windLP2R.run(this.windR.run(rng.bi())) * windA * 3;
        }
        if (tyreA > 1e-6) {
          const ty = this.tyreBP.run(nz) * tyreA * 1.5 + this.tyreLP.run(nz) * tyreA * 2;
          envL += ty; envR += ty;
          if (rng.next() < crackP) this.gravel.trigger(fs, 0.02 + 0.06 * rng.next() * tyreA * 20, 0.0003, 0.006, 1600 + 2500 * rng.next(), 1.2);
        }
        // ── mix ──
        exOut *= v.mixEx; exOut2 *= v.mixEx; inOut *= v.mixIn; st *= v.mixStarter; envL *= v.mixEnv; envR *= v.mixEnv;
        const center = mech * v.mixMech + sfx * v.mixSfx;
        let L = exOut * this.exL + exOut2 * this.ex2L + inOut * this.inL + st * this.stL + center + envL;
        let R = exOut * this.exR + exOut2 * this.ex2R + inOut * this.inR + st * this.stR + center + envR;
        L = this.outHP_L.run(L * gain); R = this.outHP_R.run(R * gain);
        outL[offset + i] = 0.92 * softclip(L / 0.92);
        outR[offset + i] = 0.92 * softclip(R / 0.92);
      }
    }
  }
}

// ── AudioWorklet registration (only inside AudioWorkletGlobalScope) ──────────
if (typeof registerProcessor === 'function' && typeof AudioWorkletProcessor !== 'undefined') {
  const NAMES = ['rpm', 'throttle', 'load', 'gear', 'clutch', 'speed', 'running', 'limiter'];
  class ThumperProcessor extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return NAMES.map((name) => ({ name, defaultValue: name === 'clutch' ? 1 : 0, minValue: name === 'load' ? -1 : 0, maxValue: 30000, automationRate: 'k-rate' }));
    }
    constructor(options) {
      super();
      const o = (options && options.processorOptions) || {};
      this.synth = new ThumperSynth(sampleRate, o.seed || 0x1234567);
      if (o.voice) this.synth.applyVoice(o.voice);
      this.queue = [];
      this.alive = true;
      this.port.onmessage = (e) => {
        const d = e.data;
        if (!d) return;
        if (d.type === 'dispose') { this.alive = false; return; }
        if (d.at != null && d.at > currentTime) this.queue.push(d); else this.synth.event(d);
      };
    }
    process(inputs, outputs, params) {
      const out = outputs[0];
      if (!out || !out[0]) return this.alive;
      if (this.queue.length) {
        for (let i = this.queue.length - 1; i >= 0; i--) {
          if (this.queue[i].at <= currentTime) { this.synth.event(this.queue[i]); this.queue.splice(i, 1); }
        }
      }
      this.synth.setParams(params.rpm[0], params.throttle[0], params.load[0], params.gear[0], params.clutch[0], params.speed[0], params.running[0], params.limiter[0]);
      const L = out[0], R = out[1] || out[0];
      this.synth.render(L, R, 0, L.length);
      return this.alive;
    }
  }
  registerProcessor('thumper-engine', ThumperProcessor);
}
