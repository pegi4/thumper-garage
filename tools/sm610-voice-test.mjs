// Classic (low-quality) ThumperSynth fallback test for the 2008–09 Husqvarna SM 610 i.e.
// Checks preset + SPECS/direct-data agreement, live ThumperSynth rendering at 44.1 and 48 kHz,
// 4-stroke cadence (rpm/120) under load, electric start, two headers, ratios and unchanged voices.
import assert from 'node:assert/strict';
import { ThumperSynth } from '../src/audio/thumper.worklet.js';
import { buildVoice, VOICE_IDS } from '../src/audio/voices.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { SPECS } from '../src/data/specs.js';
import { sm610, sm610ValveTimingDeg } from '../src/data/sm610.js';

const RATES = [44100, 48000];

function renderSeconds(synth, seconds, params) {
  const fs = synth.fs;
  const n = Math.ceil(seconds * fs);
  const L = new Float32Array(n), R = new Float32Array(n);
  synth.setParams(...params);
  for (let off = 0; off < n; off += 512) {
    const m = Math.min(512, n - off);
    synth.render(L.subarray(off, off + m), R.subarray(off, off + m), 0, m);
  }
  for (let i = 0; i < n; i++) {
    assert.ok(Number.isFinite(L[i]) && Number.isFinite(R[i]), `non-finite sample at ${i} @ ${fs} Hz`);
  }
  return { L, R };
}

function measureCadence(voice, fs, rpm, seconds = 1.2) {
  const synth = new ThumperSynth(fs, 0x610610);
  synth.applyVoice(voice);
  assert.equal(synth.cycleDiv, 120, 'SM 610 is a 4-stroke: rpm/120 cycle divisor');
  let cycles = 0, fired = 0;
  const orig = synth._newCycle.bind(synth);
  synth._newCycle = () => { orig(); cycles++; if (synth.cycFired) fired++; };
  const params = [rpm, 0.85, 0.9, 3, 0, 35, 1, 0];
  renderSeconds(synth, 0.35, params);
  cycles = 0; fired = 0;
  const t0 = synth.time;
  renderSeconds(synth, seconds, params);
  const elapsed = synth.time - t0;
  return { cycles, fired, elapsed, hz: cycles / elapsed, firedHz: fired / elapsed };
}

const expected = {
  id: 'sm610', idleRpm: 1600, redlineRpm: 8250, limiterRpm: 8500,
  starter: 'electric', cooling: 'liquid', fuel: 'efi',
  valves: 4, valvesIn: 2, valvesEx: 2,
  boreMm: 98, strokeMm: 76.4, cc: 576.28, balancer: true,
  primaryRatio: 75 / 32, ratios: [2.615, 1.812, 1.35, 1.091, 0.916, 0.769],
  pipes: 2, headerLen: 0.42, headerLen2: 0.45,
  evo: 125 / 720, evc: 375 / 720, ivo: 340 / 720, ivc: 595 / 720,
};

assert.equal(VOICE_IDS.includes('sm610'), true, 'sm610 preset registered');
const preset = buildVoice('sm610');
const withSpecs = buildVoice('sm610', SPECS.sm610);
const withData = buildVoice('sm610', sm610);

// The physical voice is the reference. Its estimated timing marks are at 1 mm.
const cfg = compileConfig('sm610', sm610);
const physical = createEngine(48000, 0x610610, cfg);
physical.configure(cfg);
assert.deepEqual(cfg.engine.timing, { ivo: 20, ivc: 55, evo: 55, evc: 15 });
for (const [event, marks] of Object.entries({ ivo: physical.LinT, ivc: physical.LinT, evo: physical.LexT, evc: physical.LexT })) {
  const deg = sm610ValveTimingDeg[event];
  assert.ok(Math.abs(marks[deg * 2] - 1) < 1e-10, `${event}: physical valve lifts 1 mm`);
  assert.equal(preset[event], deg / 720, `${event}: physical and fallback share a firing-TDC phase`);
}

// Preset alone, real SPECS and fresh sm610 data all carry the same mechanical basics.
for (const [label, v] of [['preset', preset], ['SPECS', withSpecs], ['data/sm610', withData]]) {
  assert.equal(v.twoStroke, false, `${label}: 4-stroke`);
  assert.equal(v.limiterCut, true, `${label}: 4-stroke limiter`);
  for (const k of ['id', 'idleRpm', 'redlineRpm', 'limiterRpm', 'starter', 'cooling', 'fuel',
    'valves', 'valvesIn', 'valvesEx', 'boreMm', 'strokeMm', 'cc', 'primaryRatio', 'pipes',
    'headerLen', 'headerLen2', 'evo', 'evc', 'ivo', 'ivc', 'balancer']) {
    assert.deepEqual(v[k], expected[k], `${label}: ${k}`);
  }
  assert.deepEqual(v.ratios, expected.ratios, `${label}: six ratios`);
  assert.equal(v.ratios.length, 6);
  assert.ok(v.ivo < v.evc && v.evo < v.evc && v.ivo < v.ivc, `${label}: valve events in 720° order`);
  assert.ok(Math.abs(v.evo - 125 / 720) < 1e-12 && Math.abs(v.ivo - 340 / 720) < 1e-12,
    `${label}: timing matches physical/bikes.js degrees`);
  assert.equal(v.primaryTeeth, 32);
}
assert.equal(preset.exhGain, withSpecs.exhGain / Math.sqrt(576.28 / 644), 'SPECS only cc-scales 4T preset gain');
assert.deepEqual(withSpecs.ratios, sm610.transmission.ratios);
assert.equal(withData.gain, preset.gain);

// Live preset rendering at 44.1 / 48 kHz: idle, electric start, loaded, overrun; finite, audible.
for (const fs of RATES) {
  for (const [label, voice] of [['preset', preset], ['SPECS', withSpecs]]) {
    const synth = new ThumperSynth(fs, 0x1234 + fs);
    synth.applyVoice(voice);
    let peak = 0, sum = 0, n = 0;
    const paramsList = [
      [1600, 0.08, 0.1, 0, 1, 0, 1, 0],
      [3500, 0.85, 0.9, 2, 0, 30, 1, 0],
      [6500, 0.9, 0.9, 4, 0, 80, 1, 0],
      [5000, 0, 0.1, 3, 1, 50, 1, 0],
    ];
    for (const params of paramsList) {
      const r = renderSeconds(synth, 0.35, params);
      for (let i = 0; i < r.L.length; i++) {
        const x = 0.5 * (r.L[i] + r.R[i]);
        peak = Math.max(peak, Math.abs(x)); sum += x * x; n++;
      }
    }
    assert.ok(peak > 0.02 && peak <= 1.001, `${label} @${fs}: peak ${peak}`);
    assert.ok(sum / n > 1e-4, `${label} @${fs}: audible`);

    // Electric start sequence must stay finite and engage the starter, not a kick.
    const st = new ThumperSynth(fs, 0x4321 + fs);
    st.applyVoice(voice);
    st.event({ type: 'start' });
    assert.equal(st.startKind, 'electric');
    const r = renderSeconds(st, 0.5, [0, 0, 0, 0, 1, 0, 0, 0]);
    assert.ok(st.starterOn || st.starterLevel > 0.01, `${label} @${fs}: electric starter active`);
    assert.ok(r.L.some((x) => Math.abs(x) > 1e-4), `${label} @${fs}: start audible`);
  }
}

// Correct 4-stroke cadence (rpm/120) under load, at both sample rates.
for (const fs of RATES) {
  for (const rpm of [3000, 6000]) {
    for (const [label, voice] of [['preset', preset], ['SPECS', withSpecs]]) {
      const m = measureCadence(voice, fs, rpm, fs === 44100 ? 1.2 : 1.0);
      const exp = rpm / 120;
      assert.ok(Math.abs(m.hz / exp - 1) < 0.06, `${label} @${fs} ${rpm}: ${m.hz.toFixed(2)} Hz vs ${exp} Hz`);
      assert.ok(m.fired >= m.cycles * 0.9, `${label} @${fs} ${rpm}: missed fires ${m.fired}/${m.cycles}`);
      assert.ok(m.cycles > 15, `${label} @${fs} ${rpm}: cycles rendered`);
    }
  }
}

// Distinct voice: SM 610 vs XR650R / NX650 under identical seed and load.
for (const other of ['xr650r', 'nx650', 'dr650se']) {
  const fs = 44100, params = [4000, 0.85, 0.8, 2, 0, 50, 1, 0];
  const a = new ThumperSynth(fs, 0x9e3779); a.applyVoice(withSpecs);
  const b = new ThumperSynth(fs, 0x9e3779); b.applyVoice(buildVoice(other));
  const ra = renderSeconds(a, 0.9, params), rb = renderSeconds(b, 0.9, params);
  let diff = 0, sig = 0;
  for (let i = 0; i < ra.L.length; i++) {
    const d = ra.L[i] - rb.L[i];
    diff += d * d; sig += ra.L[i] * ra.L[i] + rb.L[i] * rb.L[i];
  }
  assert.ok(Math.sqrt(diff / sig) > 0.05, `SM 610 waveform distinct from ${other}`);
}

// Existing voices untouched: presets still build with their original core values.
const unchanged = {
  xr650r: [1400, 7000, 7400, 'kick', 'liquid', 1, 0.95],
  xr650l: [1300, 6500, 7000, 'electric', 'air', 1, 1.05],
  xt600: [1450, 7000, 7500, 'kick', 'air', 1, 1.12],
  dr650se: [1500, 7000, 7500, 'electric', 'air-oil', 1, 1.0],
  nx650: [1300, 7000, 7400, 'electric', 'air', 2, 0.86],
  tomos_apn6: [1700, 6500, 7500, 'kick', 'air', 1, 0.70],
  tomos_a35: [1900, 7500, 8500, 'kick', 'air', 1, 0.84],
};
for (const [id, row] of Object.entries(unchanged)) {
  const v = buildVoice(id);
  assert.deepEqual([v.idleRpm, v.redlineRpm, v.limiterRpm, v.starter, v.cooling, v.pipes,
    id.startsWith('tomos') ? v.headerLen : v.headerLen], row, `${id} preset unchanged`);
  if (id === 'tomos_apn6') assert.deepEqual(v.ratios, [17.647, 9.176, 6.529, 5.047]);
  if (id === 'tomos_a35') assert.deepEqual(v.ratios, [25.4117, 16.1189]);
  if (id === 'nx650') assert.deepEqual(v.ratios, [2.5, 1.7, 1.3, 1.05, 0.88]);
}
assert.deepEqual([...VOICE_IDS].sort(), ['dr650se', 'f900xr', 'fz6', 'nx650', 'sm610', 'sx125', 'tomos_a35', 'tomos_apn6', 'vit401g1', 'vit401g2', 'xr650l', 'xr650r', 'xt600'].sort());

// The hub suppresses these events. The fallback voice also stays quiet when used directly.
assert.equal(preset.gearSfx, false);
assert.equal(preset.twoStroke, false);
{
  const s = new ThumperSynth(44100, 7); s.applyVoice(preset);
  s.event({ type: 'sfx', name: 'shift', strength: 1 });
  s.event({ type: 'sfx', name: 'neutral', strength: 1 });
  assert.equal(s.excT2 + s.excT1 + s.excLever + s.excBlock, 0, 'no synthesized gearbox clunk');
}

console.log('sm610-voice-test: ok at 44100/48000 Hz (preset+SPECS, cadence rpm/120 under load, electric start, timing/headers/ratios, distinct waveform, existing voices unchanged, finite)');
