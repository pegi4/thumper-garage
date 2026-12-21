// Offline stereo smoke test. Run with node tools/vit2-voice-test.mjs.
import assert from 'node:assert/strict';
import { buildVoice, VOICE_IDS } from '../src/audio/voices.js';
import { ThumperSynth } from '../src/audio/thumper.worklet.js';
import { compileConfig, exhaustOptions, intakeOptions } from '../src/audio/physical/config.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { vit401g2 } from '../src/data/vit401g2.js';

const id = 'vit401g2', seed = 0x401002;
const v = buildVoice(id);
assert.ok(VOICE_IDS.includes(id));
assert.deepEqual(v, buildVoice(id, vit401g2));
assert.deepEqual([v.boreMm, v.strokeMm, v.idleRpm, v.redlineRpm, v.limiterRpm], [89, 64, 1600, 9500, 10400]);
assert.ok(Math.abs(v.cc - 398.2) < 0.1);
assert.deepEqual([v.primaryTeeth, v.primaryRatio, v.ratios], [33, 86 / 33, vit401g2.transmission.ratios]);
assert.deepEqual([v.valvesIn, v.valvesEx, v.cooling, v.fuel, v.balancer], [2, 2, 'liquid', 'efi', true]);
assert.deepEqual([v.evo, v.evc, v.ivo, v.ivc].map(x => x * 720), [134, 367, 351, 591]);
assert.deepEqual([v.firing, v.twoStroke, v.gearSfx, v.overrunPops, v.pipes], [[0], false, false, false, 1]);
for (const other of ['vit401g1', 'dr650se']) {
  for (const key of ['headerLen', 'airboxHz', 'runnerHz', 'strokeMm']) assert.notEqual(v[key], buildVoice(other)[key]);
}

function exercise(fs, cfg) {
  const synth = cfg ? createEngine(fs, seed, cfg) : new ThumperSynth(fs, seed);
  if (cfg) {
    synth.configure(cfg);
    synth.setMode('follow');
  } else synth.applyVoice(v);
  // Straight pipe is a virtual reference. Pressure samples can exceed 1 before
  // physical/index.js applies compression and limiting. Guard runaway peaks.
  const ceiling = cfg?.exhaust.meta.optionId === id + '-straight' ? 5 : 1;
  let wraps = 0, peak = 0;
  function render(seconds) {
    const n = Math.round(fs * seconds);
    const l = new Float32Array(n), r = new Float32Array(n);
    for (let i = 0; i < n; i += 128) {
      const phase = synth.phi;
      synth.render(l, r, i, Math.min(128, n - i));
      if (!cfg && synth.phi < phase) wraps++;
    }
    let le = 0, re = 0;
    for (let i = 0; i < n; i++) {
      le += l[i] ** 2;
      re += r[i] ** 2;
      peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    }
    assert.ok(peak <= ceiling && Math.min(le, re) / n > 1e-8, `bounded audible stereo, raw peak ${peak}`);
    if (cfg) assert.equal(synth.stats.nan, 0);
    return Math.sqrt((le + re) / (2 * n));
  }
  synth.event({ type: 'start' });
  assert.equal(synth.startKind, 'electric');
  render(0.3);
  if (cfg) {
    synth.w = v.idleRpm * Math.PI / 30;
    synth.primeCylinder();
    synth.event({ type: 'warm', value: 1 });
  }
  const levels = [];
  const cycles = () => cfg ? synth.stats.cycles : wraps;
  const shifted = 8500 * v.ratios[3] / v.ratios[2];
  for (const [rpm, throttle, gear, cut] of [
    [v.idleRpm, 0, 0, 0], [8500, 0.85, 3, 0], [shifted, 0.7, 4, 0], [v.limiterRpm, 1, 4, 1],
  ]) {
    const params = [rpm, throttle, throttle, gear, 1, 0, 1, cut];
    if (cfg) synth.setControls(...params);
    else synth.setParams(...params);
    render(0.8);
    const before = cycles();
    levels.push(render(0.5).toFixed(4));
    const count = cycles() - before;
    assert.ok(Math.abs(count - rpm / 240) < 1.5, `${rpm} rpm gave ${count} cycles per half-second`);
    assert.equal(synth.limitCut, Boolean(cut));
  }
  console.log(fs, cfg?.exhaust.meta.optionId ?? 'classic', cfg?.intake.meta.intakeId ?? '',
    'idle/rev/shift/cut RMS', levels.join('/'), 'peak', peak.toFixed(3));
}

for (const fs of [44100, 48000]) {
  exercise(fs);
  const stock = compileConfig(id, null);
  assert.deepEqual(stock.engine.finalDrive, { front: 14, rear: 43 });
  assert.equal(stock.exhaust.meta.optionId, id + '-stock');
  assert.equal(stock.intake.meta.intakeId, id + '-intake-stock');
  exercise(fs, stock);
}
for (const { id: exhaust } of exhaustOptions(id)) {
  for (const { id: intake } of intakeOptions(id)) {
    if (exhaust === id + '-stock' && intake === id + '-intake-stock') continue;
    const cfg = compileConfig(id, null, { exhaust, intake });
    assert.equal(cfg.exhaust.meta.optionId, exhaust);
    assert.equal(cfg.intake.meta.intakeId, intake);
    exercise(48000, cfg);
  }
}
