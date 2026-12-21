// node tools/decompressor-test.mjs
// Cold-start regression against the graph solver's manual decompressor, which retains the abrupt release.
import assert from 'node:assert/strict';
import { compileConfig } from '../src/audio/physical/config.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { specsFor } from '../src/data/specs.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { biquadHP, db } from './artifact-detect.mjs';

function coldStart(bike, pipe, rate, seed, decomp) {
  const quantum = 128;
  const length = Math.ceil(rate / quantum) * quantum;
  const specs = specsFor(bike);
  const config = compileConfig(bike, specs, { exhaust: bike + '-' + pipe, listener: 'exhaust' });
  assert.equal(config.exhaust.meta.optionId, bike + '-' + pipe);
  if (decomp) config.engine = { ...config.engine, decomp };
  const audio = createEngine(rate, seed, config);
  audio.configure(config);
  audio.setMode('follow');
  assert.ok(audio.isMulti, 'expected the graph solver');

  const left = new Float32Array(length), right = new Float32Array(length);
  const quietL = new Float32Array(quantum), quietR = new Float32Array(quantum);
  for (let i = 0; i < 0.3 * rate; i += quantum) audio.render(quietL, quietR, 0, quantum);

  const sim = new EngineSim(specs);
  sim.start('electric');
  audio.event({ type: 'start', kind: 'electric' });
  let frame = 0, decompressed = false;
  for (let i = 0; i < length; i += quantum) {
    // Match the garage's 60 Hz sound controls and the rolling road's 480 Hz crank steps.
    if (i >= frame * rate / 60) {
      frame++;
      for (let step = 0; step < 8; step++) sim.step(1 / 480);
      audio.setControls(sim.rpm, 0, sim.load, 0, 0, 0, sim.running, sim.limiter);
    }
    audio.render(left, right, i, quantum);
    decompressed ||= Boolean(audio.decomp);
  }

  assert.ok(sim.running && audio.wMean * 30 / Math.PI > sim.idleRpm * 0.8, 'engine did not start');
  assert.equal(audio.stats.nan, 0);
  assert.equal(audio.stats.afterfires, 0, 'expected a cold start without exhaust afterfire');
  let peak = 0;
  for (const channel of [left, right]) {
    const high = biquadHP(biquadHP(channel, rate, 3000), rate, 3000);
    // Compare the burst during cranking. Keep the first stationary samples and subsequent idle out of the metric.
    for (let i = Math.floor(0.06 * rate); i < Math.floor(0.4 * rate); i++) {
      peak = Math.max(peak, Math.abs(high[i]));
    }
  }
  assert.ok(Number.isFinite(peak) && peak > 0);
  return { peak: db(peak), decompressed };
}

for (const rate of [44100, 48000]) {
  for (const pipe of ['stock', 'straight']) {
    const improvements = [];
    for (const seed of [1, 17, 137]) {
      const auto = coldStart('vit401g2', pipe, rate, seed);
      const manual = coldStart('vit401g2', pipe, rate, seed, 'manual');
      const none = coldStart('vit401g2', pipe, rate, seed, 'none');
      assert.ok(auto.decompressed && manual.decompressed && !none.decompressed, 'decompressor controls did not reach the solver');
      assert.ok(auto.peak < manual.peak, 'automatic decompressor amplified the cranking transient');
      assert.ok(none.peak < manual.peak, 'manual reference missed the decompressor transient');
      improvements.push(manual.peak - auto.peak);
      console.log(rate, pipe, seed, {
        automaticDb: +auto.peak.toFixed(1), manualDb: +manual.peak.toFixed(1), disabledDb: +none.peak.toFixed(1),
      });
    }
    improvements.sort((a, b) => a - b);
    assert.ok(improvements[1] >= 6, 'median cranking transient improvement fell below 6 dB');
  }
  const twin = coldStart('f900xr', 'stock', rate, 17);
  assert.ok(!twin.decompressed && twin.peak < -30, 'BMW no-decompressor control produced a cranking transient');
}
console.log('PASS decompressor cold starts at 44.1 and 48 kHz');
