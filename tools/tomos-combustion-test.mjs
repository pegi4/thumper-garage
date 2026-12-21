// First-law regression for a two-stroke charge. Observe p, T and m rather than
// the burn integrator. Between 4 and 62 degrees ATDC both ports are closed.
// The cylinder loses mass only by blow-by, which carries the current burned
// fraction. For one substep the heat transfer rate is the final hW in _step.
import assert from 'node:assert/strict';
import { compileConfig } from '../src/audio/physical/config.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { SPECS } from '../src/data/specs.js';

const R = 287, Q = 30;
const id = 'tomos_a35';
const cfg = compileConfig(id, SPECS[id], { exhaust: id + '-stock' });
assert.equal(cfg.exhaust.meta.optionId, id + '-stock');

function burn(fs, substeps, knockAt = -1) {
  const m = createEngine(fs, 1234, cfg);
  m.configure(cfg);
  m.setMode('follow');
  m.setControls(6000, 0, 0, 1, 1, 0, true, false);
  m.w = 6000 * Math.PI / 30;
  m._control(64);
  m.kSub = substeps;
  m.th = 4 * Math.PI / 180;
  m.primeCylinder();
  m.p = 1e6;
  m.T = 680;
  m.m = m.p * m.V / (R * m.T);
  m.mb = 0.03 * m.m;
  m.burning = true;
  m.thB0 = m.th - 0.002;
  m.dthB = 36 * Math.PI / 180;
  // Leave enough unburned mixture that the final mass clamp never engages.
  m.complete = 0.9;
  m.mu0 = m.m - m.mb;
  m.Qcyc = Q;
  m.Ts = m.T;
  m.ps = m.p;
  m.Vs = m.V;
  const times = [];
  let heat = 0, mass = 0;
  const fuel = m.mu0 * m.complete;
  const label = fs + ' Hz, ' + substeps + ' substeps, knock sample ' + knockAt;
  for (let i = 0; i < 400 && m.burning; i++) {
    const { p, T, V, m: charge, mb, Twall } = m;
    m.knockOn = i === knockAt;
    m.knockI = m.knockOn ? 1 : 0;
    m._step(fs, 1 / fs, m.c, m.phys);
    assert.ok(m.T > 205 && m.T < 3495 && m.p > 5000 && m.mb < m.m && m.th < Math.PI / 2, label);
    const gamma = Math.max(1.25, Math.min(1.4, 1.392 - 8.13e-5 * T));
    const area = 2.2 * m.Ap + Math.PI * m.B * (V - m.Vc) / m.Ap;
    const wall = m.hW * area * (T - Twall) / fs;
    const dq = ((m.p - p) * V + gamma * (p * (m.V - V) + R * T * (charge - m.m))) / (gamma - 1) + wall;
    const burned = (m.mb - mb) + (charge - m.m) * (mb / charge);
    heat += dq;
    mass += burned;
    times.push(heat / Q);
    if (substeps === 1) {
      assert.ok(dq >= -1e-6 && burned >= -1e-12, label + ' released ' + dq + ' J and ' + burned + ' kg at ' + i);
      assert.ok(Math.abs(heat / Q - mass / fuel) < 1e-6, label + ' heat and mass diverged at ' + i);
    }
  }
  assert.equal(m.burning, false, label);
  assert.equal(m.stats.floors, 0, label);
  assert.equal(m.stats.knocks, Number(knockAt >= 0), label);
  assert.ok(Math.abs(mass / fuel - 1) < 1e-3, label + ' cumulative mass ' + mass / fuel);
  // Only the net state is available after multiple substeps, so the single
  // gamma and wall temperature above approximate the integrated energy.
  assert.ok(Math.abs(heat / Q - 1) < (substeps === 1 ? 1e-5 : 0.03), label + ' cumulative heat ' + heat / Q);
  return times;
}

for (const fs of [44100, 48000]) {
  for (const substeps of [1, 2, 3]) {
    const normal = burn(fs, substeps);
    for (const fraction of [0.3, 0.6, 0.9]) {
      const knockAt = normal.findIndex(h => h >= fraction);
      assert.ok(knockAt >= 0 && normal[knockAt] < 0.95);
      const event = burn(fs, substeps, knockAt);
      assert.deepEqual(event.slice(0, knockAt), normal.slice(0, knockAt));
      assert.ok(event[knockAt] > normal[knockAt], 'Expected early release after knock');
    }
  }
}
console.log('Tomos heat and burned mass agree in 24 normal and knocking charge tests.');
