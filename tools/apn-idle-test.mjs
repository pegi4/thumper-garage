// Scan offline APN trial renders. Files use the §23 renderer's 44-byte Float32 stereo header.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { hfStats, sparksPL, steps } from './artifact-detect.mjs';

assert(process.argv.length > 2, 'Pass the trial WAV paths');
for (const path of process.argv.slice(2)) {
  const b = readFileSync(path);
  const fs = b.readUInt32LE(24);
  assert.equal(b.readUInt16LE(20), 3);
  assert.equal(b.readUInt16LE(22), 2);
  assert.equal(b.readUInt16LE(34), 32);
  assert.equal(b.toString('ascii', 36, 40), 'data');
  const raw = new Float32Array(b.buffer, b.byteOffset + 44, (b.length - 44) / 4);
  const { cycles } = JSON.parse(readFileSync(path.replace(/\.wav$/, '.json')));
  if (basename(path).startsWith('soft-')) {
    const control = path.includes('idle_hv') ? 'stock-' : 'base-';
    const reference = join(dirname(path), basename(path).replace('soft-', control));
    assert.deepEqual(cycles, JSON.parse(readFileSync(reference.replace(/\.wav$/, '.json'))).cycles);
    if (!path.includes('apn6_idle')) assert(b.equals(readFileSync(reference)), path);
  }
  const mono = new Float32Array(raw.length / 2);
  const deg = new Float32Array(mono.length);
  const left = new Float32Array(mono.length), right = new Float32Array(mono.length);
  for (let i = 0; i < mono.length; i++) {
    left[i] = raw[2 * i];
    right[i] = raw[2 * i + 1];
    assert(Math.max(Math.abs(left[i]), Math.abs(right[i])) < .9999, path);
    mono[i] = .5 * (left[i] + right[i]);
  }
  // sparksPL only uses the downward crossings. cycleLog records each wrap.
  for (const [t] of cycles) deg[Math.round(t * fs) - 1] = 359;
  const d3 = [left, right, mono].reduce((n, ch) => n + steps(ch, fs).length, 0);
  const d1 = sparksPL(mono, fs, deg, { D: Math.round(.01 * fs) }).length;
  const { clicksPerS, hfCrest, kurt } = hfStats(mono, fs);
  console.log(path, d3, d1, clicksPerS.toFixed(2), hfCrest.toFixed(2), kurt.toFixed(2));
  assert.equal(d3, 0, path);
}
