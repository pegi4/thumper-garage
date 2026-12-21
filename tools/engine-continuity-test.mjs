// Run the real worklet with a Node host and 128-frame k-rate AudioParams.
import assert from 'node:assert/strict';
import { compileConfig } from '../src/audio/physical/config.js';
import { SPECS } from '../src/data/specs.js';

let Processor;
globalThis.AudioWorkletProcessor = class { port = { postMessage() {} }; };
globalThis.registerProcessor = (name, ctor) => { if (name === 'thumper-physical') Processor = ctor; };
const { PARAM_NAMES } = await import('../src/audio/physical/engine.worklet.js');
const bike = 'tomos_apn6';
const cfg = compileConfig(bike, SPECS[bike], { listener: 'rear' });

function run(fs) {
  globalThis.sampleRate = fs;
  const processor = new Processor({ processorOptions: { cfg, mode: 'follow', viz: false } });
  const engine = processor.eng;
  engine.w = 3000 * Math.PI / 30;
  engine.primeCylinder();
  processor.port.onmessage({ data: { type: 'warm', value: 1 } });

  // Observe the two exhaust junctions before they enter the waveguide.
  // Second differences expose one-sample excursions even under a loud firing.
  const filter = engine._svfBN;
  const prev = [0, 0, 0], older = [0, 0, 0], worst = [0, 0, 0, 0];
  let phase = 0;
  engine._svfBN = function (i, x, f) {
    const y = filter.call(this, i, x, f);
    if (i === 1 || i === 2) {
      worst[phase] = Math.max(worst[phase], Math.abs(y - 2 * prev[i] + older[i]));
      older[i] = prev[i];
      prev[i] = y;
    }
    return y;
  };

  const params = Object.fromEntries(PARAM_NAMES.map(name => [name, new Float32Array(1)]));
  const stereo = [new Float32Array(128), new Float32Array(128)];
  let peak = 0, power = 0;
  for (let frame = 0; frame < 9 * fs; frame += 128) {
    const t = Math.floor(frame * 60 / fs) / 60;
    const cut = t >= 2 && t < 2.1;
    const rpm = t < 2 ? 3000 + 1700 * t : cut ? 6400 - 14000 * (t - 2) : Math.min(6500, 5000 + 900 * (t - 2.1));
    phase = t < 2 ? 0 : cut ? 1 : rpm < 6500 ? 2 : 3;
    const controls = [rpm, +!cut, +!cut, t < 2.05 ? 3 : 4, +!cut, Math.min(13.5, 5 + t * 2), 1, 0, 0, 0];
    PARAM_NAMES.forEach((name, i) => { params[name][0] = controls[i]; });
    processor.process([], [stereo], params);
    for (const channel of stereo) {
      let energy = 0;
      for (const x of channel) { peak = Math.max(peak, Math.abs(x)); energy += x * x; }
      assert.ok(energy > 0 && Number.isFinite(energy), 'silent or invalid audio block');
      power += energy;
    }
  }
  console.log(fs, { worst, peak, rms: Math.sqrt(power / (2 * engine.sampleIndex)), cycles: engine.stats.cycles });
  assert.equal(engine.stats.nan, 0);
  assert.ok(peak > 0 && peak < 1);
  return worst;
}

const rows = [44100, 48000].map(run);
for (const row of rows) assert.ok(row.every(x => x > 0 && x < 5), 'excessive junction noise impulse');
