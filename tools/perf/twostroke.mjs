// Run one worklet tree per process so V8 never sees a second engine shape.
// node tools/perf/twostroke.mjs [physical-directory] [bench|check]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compileConfig } from '../../src/audio/physical/config.js';
import { SPECS } from '../../src/data/specs.js';

const [, , root = 'src/audio/physical', mode = 'bench'] = process.argv;
assert.ok(['bench', 'check'].includes(mode));
let Processor;
globalThis.AudioWorkletProcessor = class { port = { postMessage() {} }; };
globalThis.registerProcessor = (name, ctor) => { if (name === 'thumper-physical') Processor = ctor; };
const { PARAM_NAMES } = await import(pathToFileURL(resolve(root, 'engine.worklet.js')));

function trace(fs, bike, pipe = 'stock', listener = 'rear', swap = false) {
  globalThis.sampleRate = fs;
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: bike + '-' + pipe, listener });
  const processor = new Processor({ processorOptions: { cfg, mode: 'follow', viz: false } });
  const engine = processor.eng;
  engine.w = 1500 * Math.PI / 30;
  engine.primeCylinder();
  processor.port.onmessage({ data: { type: 'warm', value: 1 } });
  const params = Object.fromEntries(PARAM_NAMES.map(name => [name, new Float32Array(1)]));
  const stereo = [new Float32Array(128), new Float32Array(128)];
  const inputs = [], outputs = [stereo];
  const hashes = stereo.map(() => createHash('sha256'));
  const times = [[], [], []];
  const top = bike === 'tomos_d7' ? 11500 : 6500;
  for (let frame = 0; frame < 5 * fs; frame += 128) {
    const t = Math.floor(frame * 60 / fs) / 60;
    if (swap && frame === 750 * 128) {
      const ex = compileConfig(bike, SPECS[bike], { exhaust: bike + '-chamber' }).exhaust;
      processor.port.onmessage({ data: { type: 'exhaust', ex } });
    }
    const u = Math.min(1, Math.max(0, (t - 1) / 2));
    const controls = [1500 + u * (top - 1500), Math.min(1, u * 5), u, Math.ceil(4 * u), +(u > 0), 13.5 * u, 1, 0, 0, 0];
    PARAM_NAMES.forEach((name, i) => { params[name][0] = controls[i]; });
    const start = performance.now();
    processor.process(inputs, outputs, params);
    times[t < 1 ? 0 : t < 3 ? 1 : 2].push(performance.now() - start);
    if (mode === 'check') stereo.forEach((channel, i) => {
      assert.ok(channel.every(Number.isFinite) && (frame < fs * 0.02 || channel.some(Boolean)), [bike, fs, frame, i].join(' '));
      hashes[i].update(channel);
    });
  }
  assert.equal(engine.stats.nan, 0);
  assert.ok(engine.stats.cycles > 0);
  if (mode === 'check') {
    console.log(fs, bike, pipe, listener, swap, engine.stats.cycles, ...hashes.map(h => h.digest('hex')));
    return;
  }
  function stats(list) {
    list.sort((a, b) => a - b);
    const us = ms => Math.round(ms * 1000);
    return { mean: us(list.reduce((a, b) => a + b) / list.length), p50: us(list[list.length >> 1]),
      p95: us(list[Math.floor(list.length * 0.95)]), late: list.filter(x => x > 128000 / fs).length };
  }
  return { all: stats(times.flat()), idle: stats(times[0]), accel: stats(times[1]), top: stats(times[2]) };
}

if (mode === 'check') {
  for (const fs of [44100, 48000]) {
    for (const bike of ['tomos_apn6', 'tomos_a35']) {
      trace(fs, bike);
      trace(fs, bike, 'chamber', 'rider');
      trace(fs, bike, 'nobaffle', 'side', true);
    }
    trace(fs, 'tomos_d7', 'chamber');
  }
} else {
  console.log(JSON.stringify({ cold: trace(48000, 'tomos_apn6') }));
  for (let i = 0; i < 4; i++) console.log(JSON.stringify(trace(48000, 'tomos_apn6')));
}
