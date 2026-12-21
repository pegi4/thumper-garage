// Compare the physical audio engine's mechanical and audio outputs on an isolated trial tree.
// node tools/apn-body-test.mjs <trial-tree> <out-dir>
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { hfStats, mono, steps } from './artifact-detect.mjs';

const [tree, out] = process.argv.slice(2);
assert(tree && out, 'Pass the trial source tree and render directory');
const fromTree = (p) => import(pathToFileURL(resolve(tree, p)));
const { renderScenario } = await fromTree('tools/engine-lab-render.mjs');
const { compileConfig, exhaustOptions } = await fromTree('src/audio/physical/config.js');
const { createEngine } = await fromTree('src/audio/physical/multicyl.js');
const { SPECS } = await fromTree('src/data/specs.js');

const fs = 48000;
const apn = 'tomos_apn6';
const stock = 'tomos_apn6-stock';
const mean = (a) => a.reduce((sum, x) => sum + x, 0) / a.length;

function check(left, right) {
  let peak = 0, clips = 0, invalid = 0;
  for (let i = 0; i < left.length; i++) {
    for (const x of [left[i], right[i]]) {
      if (!Number.isFinite(x)) invalid++;
      else peak = Math.max(peak, Math.abs(x));
      if (Math.abs(x) >= 0.9999) clips++;
    }
  }
  assert.equal(invalid, 0);
  assert.equal(clips, 0);
  const mid = mono(left, right);
  return {
    peak,
    steps: [left, right, mid].map((x) => steps(x, fs).length),
    clicks: [left, right, mid].map((x) => Math.round(hfStats(x, fs).clicksPerS * x.length / fs)),
  };
}

function torque(rpm, seed) {
  const cfg = compileConfig(apn, SPECS[apn], { exhaust: stock, listener: 'side' });
  const m = createEngine(fs, seed, cfg);
  m.configure(cfg);
  m.setMode('follow');
  m.w = rpm * Math.PI / 30;
  m.primeCylinder();
  m.event({ type: 'warm', value: 1 });
  m.setControls(rpm, 1, 1, 3, 1, 12, 1, 0);
  m.cycleLog = [];
  const left = new Float32Array(128), right = new Float32Array(128);
  for (let i = 0; i < 2 * fs; i += 128) m.render(left, right, 0, 128);
  const cycles = m.cycleLog.filter((c) => c.t > 1);
  assert(cycles.length > 10);
  const brakeNm = mean(cycles.map((c) => c.torque));
  return { rpm, brakeNm, kW: brakeNm * rpm * Math.PI / 30000 };
}

function roll(seed) {
  const thresholds = [20, 35, 40];
  const elapsed = [null, null, null];
  let topKmh = 0, gear = 0;
  const r = renderScenario(apn, stock, 'roll', {
    seed, listener: 'rider',
    onBlock(_m, t, controls) {
      const kmh = controls[5] * 3.6;
      gear = Math.max(gear, controls[3]);
      topKmh = Math.max(topKmh, kmh);
      thresholds.forEach((v, i) => { if (elapsed[i] === null && kmh >= v) elapsed[i] = t - 1.2; });
    },
  });
  assert(gear === 4 && topKmh > 44 && topKmh < 52);
  assert(elapsed.every(Number.isFinite));
  return { thresholds, elapsed, gear, topKmh, artifacts: check(r.L, r.R) };
}

const config = {};
for (const bike of [apn, 'tomos_a35']) {
  for (const pipe of exhaustOptions(bike)) {
    if (pipe.id === stock) continue;
    config[pipe.id] = compileConfig(bike, SPECS[bike], { exhaust: pipe.id }).exhaust;
  }
}
assert(Object.keys(config).length > 8, 'Expected other APN and A35 exhaust options');
writeFileSync(resolve(out, 'control-exhausts.json'), JSON.stringify(config));

const artifacts = {};
for (const name of readdirSync(out).filter((p) => p.endsWith('.wav'))) {
  const bytes = readFileSync(resolve(out, name));
  assert.equal(bytes.readUInt16LE(20), 3);
  assert.equal(bytes.readUInt16LE(22), 2);
  assert.equal(bytes.readUInt32LE(24), fs);
  const audio = new Float32Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length - 44) / 4);
  const left = new Float32Array(audio.length / 2);
  const right = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) {
    left[i] = audio[2 * i];
    right[i] = audio[2 * i + 1];
  }
  artifacts[name] = check(left, right);
}
writeFileSync(resolve(out, 'mechanics.json'), JSON.stringify({
  artifacts,
  seeds: [11, 23].map((seed) => ({
    seed,
    torque: [3500, 5000, 6000, 6500].map((rpm) => torque(rpm, seed)),
    roll: roll(seed),
  })),
}, null, 2));
