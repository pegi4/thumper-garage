// Only the archived renderer's fixed float32 stereo format.
import fs from 'node:fs';
import { hfStats, steps } from '../../../tools/artifact-detect.mjs';
import assert from 'node:assert/strict';

const dir = process.argv[2];
const variants = process.argv.length > 3 ? process.argv.slice(3) : ['cover'];
assert(variants.every(label => /^[a-zA-Z0-9_-]+$/.test(label) && label !== 'stock'));
const summary = {};
for (const label of ['stock', ...variants]) {
  summary[label] = {};
  for (const { name } of JSON.parse(fs.readFileSync(dir + '/jobs.json'))) {
    const b = fs.readFileSync(dir + '/' + label + '/' + name + '.wav');
    assert.equal(b.readUInt16LE(20), 3);
    assert.equal(b.readUInt16LE(22), 2);
    assert.equal(b.readUInt32LE(24), 48000);
    assert.equal(b.readUInt16LE(34), 32);
    const n = (b.length - 44) / 8;
    const left = new Float32Array(n), right = new Float32Array(n), mono = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      left[i] = b.readFloatLE(44 + 8*i);
      right[i] = b.readFloatLE(48 + 8*i);
      assert(Math.abs(left[i]) < 0.9999 && Math.abs(right[i]) < 0.9999);
      mono[i] = (left[i] + right[i]) / 2;
    }
    summary[label][name] = [left, right, mono].map(x => ({
      steps: steps(x, 48000).length, clicks: Math.round(hfStats(x).clicksPerS * n / 48000)
    }));
  }
}
fs.writeFileSync(dir + '/scan.json', JSON.stringify(summary, null, 2));
for (const label of variants) for (const [name, channels] of Object.entries(summary[label])) {
  channels.forEach(({ steps, clicks }, i) => {
    const base = summary.stock[name][i];
    if (clicks || base.clicks) console.log(label, name, i, base.clicks, clicks);
    assert.equal(steps + base.steps, 0);
    assert(clicks <= base.clicks);
  });
}
