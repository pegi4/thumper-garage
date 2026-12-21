import assert from 'node:assert/strict';
import test from 'node:test';
import { engineDef } from '../src/audio/physical/bikes.js';
import { fz6 } from '../src/data/fz6.js';
import { f900xr as twin } from '../src/data/f900xr.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { ignitionOrdinal, unevenFiringPhases } from '../src/sim/ignition-schedule.js';

const bmw = engineDef('f900xr');
const period = 4 * Math.PI;
const step = 1 / 480;
const rad = Math.PI / 180;
const rpmToOmega = Math.PI / 30;

function crossings(from, to, cylinderPhases) {
  const found = [];
  for (let cycle = Math.floor(from / period) - 1; cycle <= Math.floor(to / period) + 1; cycle++) {
    for (const [phase, cylinder] of cylinderPhases) {
      const angle = cycle * period + phase * rad;
      if (from < angle && angle <= to) found.push(cylinder);
    }
  }
  return found;
}

const twinPhases = [[0, 1], [270, 2]];
const adjacentBuffer = new ArrayBuffer(8);
const floatView = new Float64Array(adjacentBuffer);
const intView = new BigUint64Array(adjacentBuffer);

function nextDown(x) {
  if (x === 0) return -Number.MIN_VALUE;
  floatView[0] = x;
  intView[0] += x > 0 ? -1n : 1n;
  return floatView[0];
}

test('270°/450° firing remains exact at crank boundaries across negative and long-running angles', () => {
  const phases = unevenFiringPhases(bmw.firing, [1, 2], 720);
  assert.deepEqual(phases, [0, 1.5 * Math.PI]);
  assert.equal(unevenFiringPhases(fz6.engine.firing, [1, 2, 4, 3], 720), null);
  assert.equal(unevenFiringPhases(undefined, [1], 360), null);
  for (let cycle = -7311; cycle <= 7311; cycle++) {
    for (const [phase, cylinder] of twinPhases) {
      const boundary = cycle * period + phase * rad;
      const ordinal = 2 * cycle + cylinder - 1;
      assert.equal(ignitionOrdinal(nextDown(boundary), period, phases), ordinal - 1);
      assert.equal(ignitionOrdinal(boundary, period, phases), ordinal);
    }
  }
});

test('irregular advancement counts only forward crossings, in physical cylinder order', () => {
  const engine = new EngineSim({ ...twin, engine: { ...twin.engine, firing: [270, 0] } });
  engine.running = true;
  engine.netTorque = () => 0;
  engine.p.stallRpm = -300; // Force the trajectory through zero with the ignition enabled.
  const decisions = [];
  const positionByCylinder = [[0, 2], [270, 1]];
  engine._limiterDecide = () => {
    decisions.push(engine.lastCylinder);
    return decisions.length % 3 === 0;
  };
  // Deliberately drive several firing crossings in one step and jump the
  // externally visible angle before stepping. Neither a jump nor reverse fires.
  for (const [position, advance] of [[-1, 2], [0, 1.55 * Math.PI], [5, 0.12], [4.73, -0.04],
    [period - 0.1, 0.25], [2 * period + 1, 28], [4 * period + 5, 57], [0, 0], [1e6 * period + 4, 3]]) {
    engine.crankAngle = position;
    engine.omega = advance / step;
    const before = decisions.length;
    const result = engine.step(step);
    const expected = crossings(position, engine.crankAngle, positionByCylinder);
    assert.deepEqual(decisions.slice(before), expected);
    assert.equal(result.fired, expected.some((_, i) => (before + i + 1) % 3 !== 0));
    const cutCount = decisions.filter((_, i) => (i + 1) % 3 === 0).length;
    assert.equal(engine.cuts, cutCount);
    assert.equal(engine.fires, decisions.length - cutCount);
    assert.equal(engine.limiterDuty, (cutCount - Math.floor(Math.max(0, decisions.length - 16) / 3)) / 16);
  }
});

function startEngine(engine) {
  assert.ok(engine.start());
  for (let i = 0; i < 960 && !engine.running; i++) {
    const result = engine.step(step);
    if (engine.starting) {
      assert.equal(result.fired, false);
      assert.equal(engine.fires + engine.cuts, 0);
    }
  }
  assert.ok(engine.running);
  assert.deepEqual(engine.takeEvents(), ['crank', 'started']);
}

function rideThrottle(t) {
  if (t < 1) return 0;
  if (t < 3) return (t - 1) / 2;
  if (t < 5) return 1;
  return Math.max(0, 1 - (t - 5) / 0.4);
}

for (const hz of [30, 60, 120]) {
  test(`BMW at ${hz} Hz display input follows the 480 Hz ignition and limiter decisions`, () => {
    const frameEngine = new EngineSim(twin);
    const reference = new EngineSim(twin);
    startEngine(frameEngine);
    startEngine(reference);
    const recent = [];
    let maxRpm = 0;
    for (let frame = 0; frame < hz * 9; frame++) {
      const controls = { throttle: rideThrottle(frame / hz) };
      const before = reference.fires;
      for (let sub = 0; sub < 480 / hz; sub++) {
        const from = reference.crankAngle;
        const opportunities = reference.fires + reference.cuts;
        const oldCuts = reference.cuts;
        reference.step(step, controls);
        assert.ok(reference.running);
        maxRpm = Math.max(maxRpm, reference.rpm);
        const expected = crossings(from, reference.crankAngle, twinPhases);
        assert.equal(reference.fires + reference.cuts - opportunities, expected.length);
        if (expected.length) {
          assert.equal(reference.lastCylinder, expected.at(-1));
          assert.equal(expected.length, 1);
          recent.push(reference.cuts - oldCuts);
          if (recent.length > 16) recent.shift();
        }
        assert.equal(reference.limiterDuty, recent.reduce((a, b) => a + b, 0) / 16);
      }
      const result = frameEngine.step(1 / hz, controls);
      assert.equal(result.fired, reference.fires > before);
      for (const field of ['crankAngle', 'rpm', 'torque', 'lastCylinder', 'fires', 'cuts', 'limiter', 'limiterDuty']) {
        assert.equal(frameEngine[field], reference[field], field);
      }
    }
    assert.ok(maxRpm > bmw.redline - 150 && maxRpm < bmw.redline + 500, `max rpm: ${maxRpm}`);
    assert.ok(frameEngine.cuts > 20);
    assert.ok(frameEngine.rpm < bmw.redline - 1000);
    assert.equal(frameEngine.limiterActive, false);
    assert.equal(frameEngine.limiterDuty, 0);
  });
}

test('stall, engine-off spin and restart do not carry BMW limiter history', () => {
  const engine = new EngineSim(twin);
  startEngine(engine);
  for (let i = 0; i < 600 && !engine.limiterDuty; i++) engine.step(step, { throttle: 1 });
  assert.ok(engine.limiterDuty > 0);
  for (let i = 0; i < 480 && engine.running; i++) engine.step(step, { loadTorque: 50 });
  assert.equal(engine.running, false);
  assert.equal(engine.stalled, true);
  assert.deepEqual(engine.takeEvents(), ['stalled']);
  const opportunities = engine.fires + engine.cuts;
  engine.omega = 2000 * rpmToOmega;
  for (let i = 0; i < 30; i++) {
    assert.equal(engine.step(step).fired, false);
    assert.equal(engine.limiterDuty, 0);
  }
  assert.equal(engine.fires + engine.cuts, opportunities);
  assert.ok(engine.start());
  assert.equal(engine._cutHistory, 0);
});

test('FZ6 still fires at 180° intervals in 1-2-4-3 order', () => {
  const engine = new EngineSim(fz6);
  const phases = [[0, 1], [180, 2], [360, 4], [540, 3]];
  startEngine(engine);
  for (let i = 0; i < 2000; i++) {
    const from = engine.crankAngle;
    const opportunities = engine.fires + engine.cuts;
    engine.step(step, { throttle: rideThrottle(i / 480) });
    const expected = crossings(from, engine.crankAngle, phases);
    assert.equal(engine.fires + engine.cuts - opportunities, expected.length);
    if (expected.length) assert.equal(engine.lastCylinder, expected.at(-1));
  }
  assert.ok(engine.cuts > 0);
});
