// A crank that does not turn makes no sound: every physical four-stroke, never started and after the kill switch.
// (The gear bed of 2026-12-23 hissed at 7-19 dB(A) below idle on a dead engine; index.js and the worklet do not mute it.)
import assert from 'node:assert/strict';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { SPECS } from '../src/data/specs.js';

const FS = 48000, B = 128;
const BIKES = ['xr650r', 'xr650l', 'nx650', 'xt600', 'dr650se', 'sm610', 'sx125', 'vit401g1', 'vit401g2', 'fz6', 'f900xr'];
const FLOOR = -120; // dBFS; the fault was −45 … −73, a silent engine is below −180

/** RMS in dBFS of the last 0.5 s of `seconds` with fixed controls */
function level(m, seconds, controls) {
  const l = new Float32Array(B), r = new Float32Array(B), n = Math.round(seconds * FS / B), from = n - Math.round(0.5 * FS / B);
  let sum = 0, count = 0;
  for (let k = 0; k < n; k++) {
    m.setControls(...controls); m.render(l, r, 0, B);
    if (k >= from) for (let i = 0; i < B; i++) { sum += l[i] * l[i] + r[i] * r[i]; count += 2; }
  }
  return 10 * Math.log10(sum / count + 1e-30);
}

const OFF = [0, 0, 0, 0, 1, 0, 0, 0];
for (const bike of BIKES) {
  const cfg = compileConfig(bike, SPECS[bike], { listener: 'rider' });
  const make = () => { const m = createEngine(FS, 9, cfg); m.configure(cfg); m.vizOn = false; m.setMode('follow'); return m; };

  const cold = level(make(), 4, OFF);
  assert.ok(cold < FLOOR, `${bike}: never started, ${cold.toFixed(1)} dBFS`);

  const m = make(), idle = cfg.engine.idle;
  m.w = idle * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const run = level(m, 1, [idle, 0, 0, 0, 1, 0, 1, 0]);
  assert.ok(run > -60, `${bike}: idle is audible, ${run.toFixed(1)} dBFS`);
  m.event({ type: 'stop' });
  const dead = level(m, 4, OFF);
  assert.ok(m.w === 0, `${bike}: the crank stopped`);
  assert.ok(dead < FLOOR, `${bike}: stopped, ${dead.toFixed(1)} dBFS (idle ${run.toFixed(1)})`);
}
console.log(`engine-silence-test: PASS (${BIKES.length} four-strokes silent when never started and when stopped)`);
