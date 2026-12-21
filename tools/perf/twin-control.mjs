import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createEngine } from '../../src/audio/physical/multicyl.js';
import { compileConfig } from '../../src/audio/physical/config.js';
import { SPECS } from '../../src/data/specs.js';
import { clickScore } from '../audio-analyze.mjs';

const fs = 48000;
const rpm = 1250;
const settle = 2 * fs;
const samples = 4 * fs;
const cycle = 4 * Math.PI;
const targetSpeed = rpm * Math.PI / 30;
const tiers = ['high', 'low', 'verylow'];
const seeds = [7, 23, 101];
const modes = ['stock', 'repeatable', 'neutral-stock', 'neutral-ccv-only', 'neutral', 'dyno', 'equal-headers'];

function magnitude(phase, weights, k, signal) {
  let re = 0, im = 0;
  for (let i = 0; i < phase.length; i++) {
    const v = weights[i] * (signal ? signal[i] : 1);
    re += v * Math.cos(k * phase[i]);
    im += v * Math.sin(k * phase[i]);
  }
  return Math.hypot(re, im);
}

function orders(phase, window, signal) {
  const amp = Array.from({ length: 16 }, (_, k) => magnitude(phase, window, k + 1, signal));
  const peak = Math.max(...amp);
  const energy = [0, 0];
  const db = amp.map((a, k) => {
    energy[k % 2] += a ** 2;
    return 20 * Math.log10(Math.max(1e-12, a / peak));
  });
  return { k345: db.slice(2, 5), notch: Math.min(db[2], db[4]) - db[3],
    oddEven: 10 * Math.log10(energy[0] / energy[1]) };
}

const hann = (x) => 0.5 - 0.5 * Math.cos(2 * Math.PI * x);

// Angle-domain projection with the quadrature weight dθ/dt. The time-domain
// projection uses the same endpoints and the exact mean crank speed.
function analyse(angle, channels) {
  const span = angle.at(-1) - angle[0];
  const tPhase = new Float64Array(samples);
  const aPhase = new Float64Array(samples);
  const tWindow = new Float64Array(samples);
  const aWindow = new Float64Array(samples);
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1), a = (angle[i] - angle[0]) / span;
    tPhase[i] = span * t / 2;
    aPhase[i] = span * a / 2;
    tWindow[i] = hann(t);
    if (i > 0 && i < samples - 1) aWindow[i] = hann(a) * (angle[i + 1] - angle[i - 1]) / 2;
  }
  const time = {}, shaft = {};
  for (const [name, signal] of Object.entries(channels)) {
    time[name] = orders(tPhase, tWindow, signal);
    shaft[name] = orders(aPhase, aWindow, signal);
  }
  return { time, shaft };
}

function timing(events, angle) {
  const span = angle.at(-1) - angle[0];
  const weights = events.map(({ t }) => hann(t / (samples - 1)));
  const pairs = events.slice(1).map(({ t, cylinder }, i) => ({ cylinder: events[i].cylinder, dt: 1000 * (t - events[i].t) / fs, next: cylinder }));
  assert(pairs.every(({ cylinder, next }) => cylinder !== next));
  return {
    count: events.length,
    intervalsMs: [0, 1].map((cyl) => {
      const dt = pairs.filter(({ cylinder }) => cylinder === cyl).map((p) => p.dt);
      return [Math.min(...dt), dt.reduce((sum, d) => sum + d, 0) / dt.length, Math.max(...dt)];
    }),
    impulses: orders(events.map(({ t }) => t * span / (samples - 1) / 2), weights),
  };
}

function render(makeEngine, mode, firing, quality, seed) {
  const cfg = compileConfig('f900xr', SPECS.f900xr, { exhaust: 'f900xr-stock' });
  cfg.engine = { ...cfg.engine, firing: [0, firing] };
  if (mode === 'equal-headers') {
    const [left, right] = cfg.exhaust.branches;
    cfg.exhaust = { ...cfg.exhaust, branches: [left, { ...left, start: right.start }, ...cfg.exhaust.branches.slice(2)] };
  }
  const model = makeEngine(fs, seed, cfg);
  model.configure(cfg);
  model.setQuality(quality);
  const stock = mode === 'stock' || mode === 'neutral-stock';
  const neutral = mode.startsWith('neutral');
  if (!stock) model.setPhysics({ ccv: 0, trimScale: mode === 'neutral-ccv-only' ? 1 : 0 });
  model.setMode(neutral ? 'free' : 'follow');
  model.w = targetSpeed;
  model.primeCylinder();
  model.event({ type: 'warm', value: 1 });
  const held = mode === 'dyno' || mode === 'equal-headers';
  // During the ideal dyno test an external speed source fixes the sampled crank
  // speed. The step still runs the original combustion, valves, pipes and mixer.
  const channels = Object.fromEntries(['port', 'exhaust', 'listener'].map((name) => [name, new Float64Array(samples)]));
  const angle = new Float64Array(samples);
  const events = [], sparks = [0, 0], weakSparks = [0, 0];
  const L = new Float32Array(128), R = new Float32Array(128);
  const step = model._step;
  const spark = model._sparkC;
  const cloneSpark = model._cloneSpark;
  let index = -settle, peak = 0, clip = 0, nonfinite = 0, minRpm = Infinity, maxRpm = -Infinity;
  let cloneGainDeviation = 0;
  model._sparkC = function (cylinder, speed) {
    spark.call(this, cylinder, speed);
    if (index >= 0) {
      sparks[cylinder]++;
      if (!this.cspark[cylinder] || this.ccomplete[cylinder] < 0.6) weakSparks[cylinder]++;
    }
  };
  model._cloneSpark = function (cylinder) {
    cloneSpark.call(this, cylinder);
    if (index >= 0) cloneGainDeviation = Math.max(cloneGainDeviation, Math.abs(this.cGain[cylinder] - (1 + this.tVE[cylinder])));
  };
  model._step = function (rate, dt, controls, physics) {
    const start = this.th;
    step.call(this, rate, dt, controls, physics);
    if (held) this.w = targetSpeed;
    if (index >= 0) {
      const end = this.th;
      assert(Number.isFinite(end) && end > start, 'crank must advance monotonically');
      angle[index] = start;
      for (let cylinder = 0; cylinder < 2; cylinder++) {
        const evo = (this.cphi[cylinder] + this.evoDeg) * Math.PI / 180;
        const crossing = evo + cycle * Math.ceil((start - evo) / cycle);
        if (crossing < end) events.push({ cylinder, t: index + (crossing - start) / (end - start) });
      }
      const speed = (end - start) * 30 / (Math.PI * dt);
      minRpm = Math.min(minRpm, speed);
      maxRpm = Math.max(maxRpm, speed);
      channels.port[index] = this.cmdExTot[0] + this.cmdExTot[1];
      channels.exhaust[index] = this.radExSum;
    }
    index++;
  };
  for (let i = 0; i < settle + samples; i += L.length) {
    const n = Math.min(L.length, settle + samples - i);
    if (neutral) model.setControls(rpm, 0, 0, 0, 1, 0, 1, 0);
    else model.setControls(rpm, 0.05, 0.1, 3, 1, 10, 1, 0);
    model.render(L, R, 0, n);
    for (let j = 0; j < n; j++) {
      const p = Math.max(Math.abs(L[j]), Math.abs(R[j]));
      if (!Number.isFinite(p)) nonfinite++;
      peak = Math.max(peak, p);
      if (p >= 1) clip++;
      if (i + j >= settle) channels.listener[i + j - settle] = 0.5 * (L[j] + R[j]);
    }
  }
  const { nan, floors, misfire, afterfires } = model.stats;
  assert.equal(clip + nonfinite + nan + floors, 0, `render safety (${mode}/${quality}/${seed}/${firing})`);
  assert.equal(model.dlOn, !neutral, 'two-mass driveline engagement');
  assert(channels.port.every(Number.isFinite) && channels.exhaust.every(Number.isFinite));
  assert(events.length > 70 && events.length < 95, 'expected EVO event count at ~1250 rpm');
  if (!stock) assert.equal(misfire, 0, 'repeatable combustion must avoid stochastic misfires');
  const eventTiming = timing(events, angle);
  if (held) assert(firing === 270 ? eventTiming.impulses.notch > 50 : eventTiming.impulses.oddEven < -70, 'fixed-speed timing control');
  return {
    mode, firing, quality, seed, minRpm, maxRpm, peak, clip, nonfinite, nan, floors, misfire, afterfires, sparks, weakSparks,
    cloneGainDeviation, clicks: clickScore(channels.listener, fs, 0.1, 3.9),
    ...eventTiming, ...analyse(angle, channels),
  };
}

const selectedModes = process.env.TWIN_MODES?.split(',') ?? modes;
const selectedTiers = process.env.TWIN_TIERS?.split(',') ?? tiers;
const selectedSeeds = process.env.TWIN_SEEDS?.split(',').map(Number) ?? seeds;
const makeEngine = process.env.TWIN_ENGINE
  ? (await import(pathToFileURL(process.env.TWIN_ENGINE))).createEngine
  : createEngine;
for (const mode of selectedModes) for (const quality of selectedTiers) for (const seed of selectedSeeds) {
  assert(modes.includes(mode) && tiers.includes(quality) && Number.isInteger(seed));
  for (const firing of [270, 360]) console.log(JSON.stringify(render(makeEngine, mode, firing, quality, seed)));
}
