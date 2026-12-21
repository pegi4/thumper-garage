// node tools/clip-test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { ClipWav, clipName } from '../src/audio/clip-wav.js';

let Tap;
runInNewContext(readFileSync(new URL('../src/audio/clip.worklet.js', import.meta.url), 'utf8'), {
  AudioWorkletProcessor: class { port = {}; },
  registerProcessor(name, Processor) { assert.equal(name, 'garage-clip'); Tap = Processor; },
});

function capture(rate, limit = 20 * rate) {
  const tap = new Tap({ processorOptions: { frames: limit } });
  const wav = new ClipWav(rate);
  let done = false;
  tap.port.postMessage = data => {
    assert.ok(!done, 'No blocks after completion');
    done = data.done;
    wav.append(data);
  };
  return { tap, wav, finished: () => done };
}

async function checkWav(wav, frames) {
  const blob = wav.blob();
  assert.equal(blob.type, 'audio/wav');
  const bytes = Buffer.from(await blob.arrayBuffer());
  assert.equal(bytes.length, 44 + frames * 4);
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  assert.equal(bytes.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(bytes.readUInt32LE(16), 16);
  assert.equal(bytes.readUInt16LE(20), 1);
  assert.equal(bytes.readUInt16LE(22), 2);
  assert.equal(bytes.readUInt32LE(24), wav.rate);
  assert.equal(bytes.readUInt32LE(28), wav.rate * 4);
  assert.equal(bytes.readUInt16LE(32), 4);
  assert.equal(bytes.readUInt16LE(34), 16);
  assert.equal(bytes.toString('ascii', 36, 40), 'data');
  assert.equal(bytes.readUInt32LE(40), frames * 4);
  return bytes;
}

const { tap, wav, finished } = capture(44100);
assert.equal(wav.blob(), null);
tap.process([[[-2, 0, 0.5], [2, -0.5, 0]]]);
tap.process([[[0.25]]]); // mono upmix
tap.port.onmessage();
assert.ok(finished());
const bytes = await checkWav(wav, 4);
assert.deepEqual(Array.from({ length: 8 }, (_, i) => bytes.readInt16LE(44 + 2 * i)),
  [-32768, 32767, 0, -16384, 16384, 0, 8192, 8192]);

for (const rate of [44100, 48000]) {
  const { tap, wav, finished } = capture(rate);
  const input = [[new Float32Array(128).fill(0.5)]];
  for (let i = 0; i < Math.ceil(rate * 20 / 128); i++) tap.process(input);
  assert.ok(finished());
  assert.equal(tap.process(input), false);
  tap.port.onmessage();
  const bytes = await checkWav(wav, rate * 20);
  assert.equal(bytes.readInt16LE(bytes.length - 2), 16384);
}

const silent = capture(48000, 32);
silent.tap.process([[new Float32Array(128)]]);
assert.ok(silent.finished());
assert.equal(silent.wav.blob(), null);
assert.equal(clipName('tomos_apn6', 'stock'), 'garage-tomos_apn6-stock.wav');
assert.equal(clipName('tomos_apn6', 'tomos_apn6-stock'), 'garage-tomos_apn6-stock.wav');
assert.match(clipName('../../CON\x00', '/évil.exe'.repeat(50)), /^garage-[\w-]{1,97}\.wav$/);
console.log('Clip PCM, stereo order, WAV header, safe names, manual flush and exact 20s at 44.1/48 kHz passed.');
