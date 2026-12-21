// Test a timestamp repeat independently of a PCM replay, including the
// counter wrap that would look like a skip with an unsigned difference.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { CLOCK_WORKLET_SOURCE } from './audio-clock-worklet.mjs';

function run(sampleRate, inject, clockOffset = () => 0) {
  const classes = {};
  let report;
  const scope = {
    sampleRate, currentFrame: 0,
    AudioWorkletProcessor: class {
      port = { postMessage: m => { if (m.t === 'done') report = m.stats; } };
    },
    registerProcessor: (k, ctor) => { classes[k] = ctor; },
  };
  vm.runInNewContext(CLOCK_WORKLET_SOURCE, scope);
  const source = new classes['acc-source']({ processorOptions: { inject } });
  const observer = new classes['acc-observer']({ processorOptions: { seconds: 1 } });
  const signal = [new Float32Array(128), new Float32Array(128)];
  const sink = new Float32Array(128);
  for (let b = 0; b < 32; b++) {
    scope.currentFrame = b * 128 + clockOffset(b);
    source.process([], [signal]);
    sink.fill(1);
    observer.process([signal], [[sink]]);
    assert.ok(sink.every(x => x === 0), 'counter reached the output');
  }
  observer.port.onmessage({ data: 'snapshot' });
  assert.equal(report.samples, 4096);
  assert.equal(report.rate, sampleRate);
  return report;
}

for (const rate of [44100, 48000]) {
  const clean = run(rate, []);
  const clock = run(rate, [], b => b === 6 || b === 21 ? -128 : 0);
  for (const r of [clean, clock]) {
    assert.deepEqual([r.repeats, r.misses, r.missSamples, r.cross], [0, 0, 0, 0]);
  }
  assert.deepEqual([clean.stalls, clean.jumps], [0, 0]);
  assert.deepEqual([clock.stalls, clock.jumps, clock.stallSamples, clock.jumpSamples], [2, 2, 256, 256]);
  const pcm = run(rate, [
    { b: 1, mode: 'repeat' }, // first block straddled the wrap
    { b: 3, mode: 'freeze', at: 29 },
    { b: 5, mode: 'skip', n: 5 },
    { b: 7, mode: 'cross', at: 42 },
  ]);
  assert.deepEqual([pcm.stalls, pcm.jumps, pcm.repeats, pcm.misses, pcm.missSamples, pcm.cross],
    [0, 0, 129, 1, 5, 1]);
}
console.log('Audio clock control passed at 44.1 and 48 kHz');
