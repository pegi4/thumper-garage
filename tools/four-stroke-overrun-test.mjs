// npm run worker:test -- tools/four-stroke-overrun-test.mjs
// Test the pressure boundary in isolation, then the actual blips and steady dyno holds.
import assert from 'node:assert/strict';
import { compileConfig } from '../src/audio/physical/config.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { SPECS } from '../src/data/specs.js';
import { levels } from './engine-lab-render.mjs';
import { recordSession } from './sound-stream.mjs';
import { renderRaw } from './sound-raw.mjs';
import { glitches } from './sound-events.mjs';
import { mono, sparksNP } from './artifact-detect.mjs';

const fs = 48000;
function engine(bike) {
  const cfg = compileConfig(bike, SPECS[bike], { listener: 'rear' });
  const m = createEngine(fs, 7, cfg);
  m.configure(cfg);
  m.setMode('follow');
  return m;
}

// No incident pressure change at either outlet. A different gas temperature
// changes Q, but must not launch an acoustic impulse at the update boundary.
{
  const m = engine('fz6'), net = m.exG;
  assert.equal(net.nO, 2);
  for (let o = 0; o < net.nO; o++) {
    const last = net.b1[net.oBr[o]] - 1;
    net.fo[last] = net.rLp[o] = 1000 + 500 * o;
  }
  net.scatter(fs);
  const old = net.Qout.slice();
  m.cTp.fill(950);
  m._control(32);
  net.scatter(fs);
  for (let o = 0; o < net.nO; o++) {
    assert.ok(net.Qout[o] > 1.01 * old[o], 'exercise an appreciable admittance change');
    assert.ok(Math.abs(net.rad[o]) < 1e-9, 'constant pressure radiates no impulse');
    net.fo[net.b1[net.oBr[o]] - 1] += 100;
  }
  net.scatter(fs);
  for (let o = 0; o < net.nO; o++) assert.ok(net.rad[o] > 0, 'real pressure fronts still radiate');
}

const st = recordSession('fz6');
for (const seed of [4, 5, 12648430]) {
  const { L, R } = await renderRaw(st, { seed, t1: 7.6 });
  const sparks = sparksNP(mono(L, R), fs, t => st.frames[Math.round(60 * t)].rpm, { thrDb: 12 });
  assert.equal(glitches(L, fs).length, 0, 'FZ6 blip glitches, seed ' + seed);
  assert.equal(sparks.filter(e => e.t > 7 && e.t < 7.4).length, 0, 'FZ6 fuel return, seed ' + seed);
}

// Same rpm and listener, no road or wind noise. Keep the inlet open for the
// held ignition cut to separate a cold charge from intake throttling.
for (const bike of ['dr650se', 'f900xr', 'fz6']) {
  const m = engine(bike), rpm = Math.round(m.E.redline * 0.65 / 100) * 100;
  m.w = rpm * Math.PI / 30;
  m.primeCylinder();
  m.event({ type: 'warm', value: 1 });
  const L = new Float32Array(fs * 2), R = new Float32Array(fs * 2);
  function hold(throttle, cut) {
    m.setControls(rpm, throttle, throttle ? 0.9 : -0.6, 3, 1, 0, 1, cut);
    m.lvl.fill(0);
    for (let i = 0; i < L.length; i += 128) m.render(L, R, i, 128);
    assert.ok(L.every(Number.isFinite) && R.every(Number.isFinite) && !m.stats.nan);
    return { db: levels(L, R, fs, 1, 2).rmsDb, exhaust: m.lvl[12] };
  }
  const pull = hold(1, 0), coast = hold(0, 0), cut = hold(1, 1);
  console.log(bike, rpm, 'rpm, pulling / closed / ignition cut', pull.db, coast.db, cut.db, 'dBFS');
  assert.ok(pull.db - coast.db > 4 && pull.db - coast.db < 20, bike + ' overrun must be distinct and audible');
  assert.ok(coast.exhaust > 0 && coast.exhaust < pull.exhaust, bike + ' check the exhaust source itself');
  assert.ok(cut.db < pull.db && cut.exhaust < pull.exhaust, bike + ' motoring with the throttle open');
  m.event({ type: 'reset' });
  if (m.exG) {
    const net = m.exG;
    for (let q = 0; q < net.nP; q++) assert.equal(net.lg[net.b0[net.pBr[q]]], net.portTransmission[q]);
  } else assert.equal(m.ex[0].lg[0], m.ex[0].portTransmission);
}
