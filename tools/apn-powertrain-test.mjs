// node tools/apn-powertrain-test.mjs
// Early APN 6. Ride checks from research/tomos/MODELING-PLAN.md §9.
// TN gives speeds to reach in each gear, not four separate speed governors.
import assert from 'node:assert/strict';
import { SPECS, soundHints } from '../src/data/specs.js';
import model from '../src/bikes/tomos_apn6.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, TestGround } from '../src/sim/physics.js';
import { RollingRoad } from '../src/ui/dyno.js';

const specs = SPECS.tomos_apn6;
const geometry = model.build({ specs }).geometry;
const shifts = [0, 15, 25, 35];
const near = (x, target, tol) => assert.ok(Math.abs(x - target) <= tol, `${x} outside ${target} ± ${tol}`);

function kick(hz) {
  const e = new EngineSim(specs);
  assert.equal(e.start(), true);
  assert.equal(e.startKind, 'kick');
  for (let i = 0; i < 7 * hz; i++) e.step(1 / hz);
  assert.ok(e.running && e.takeEvents().includes('kick'));
  near(e.rpm, 1700, 30);
  return e;
}

for (const hz of [30, 60, 120]) {
  const e = kick(hz);
  near(soundHints(specs.id).firingHzAtIdle, 1700 / 60, 0.01);
  // At 6000 rpm, 43 mm stroke gives 8.6 m/s and 0.73086 bar FMEP.
  near(e.friction(6000), 0.73086 * 1e5 * 49e-6 / (2 * Math.PI) + 0.15, 1e-8);
  near(e.torqueAt(3500), 4.02, 0.001);
  near(e.torqueAt(5000) * 5000 / 9549, 1.85, 0.001);
  const fires = e.fires, angle = e.crankAngle;
  for (let i = 0; i < 4 * hz; i++) e.step(1 / hz, { throttle: 1 });
  near(e.fires - fires, (e.crankAngle - angle) / (2 * Math.PI), 1);
  near(e.rpm, 8750, 100);
  assert.equal(e.cuts, 0);
  for (let i = 0; i < 5 * hz; i++) e.step(1 / hz);
  near(e.rpm, 1700, 30);

  assert.equal(e.p.cdi, null);
  const d = new RollingRoad(specs, geometry);
  assert.equal(d.maxGear, 4);
  [50, 26, 18.5, 14.3].forEach((ratio, i) => near(d.ratioFor(i + 1), ratio, 0.002));
  d.shiftDown({ lever: 1 });
  let lever = 1;
  for (let i = 0; i < 40 * hz; i++) {
    // Match the workshop key release through the clutch friction zone.
    lever = Math.max(0, lever - (lever > 0.82 || lever < 0.22 ? 5 : 0.8) / hz);
    d.step(1 / hz, e, { throttle: 1, lever });
    if (d.kmh >= shifts[d.gear]) d.shiftUp({ throttle: 1, rpm: e.rpm });
    assert.ok(e.running && !e.limiter);
  }
  assert.deepEqual(d.shiftLog.map(x => x.to), [1, 2, 3, 4]);
  for (const shift of d.shiftLog.slice(1)) {
    assert.ok(shift.locked && shift.rpmBefore < e.limiterRpm && shift.rpmAfter < shift.rpmBefore);
  }
  near(d.kmh, 48, 2);
  assert.equal(d.shiftUp(), null);
  const top = d.kmh;
  for (let i = 0; i < 2 * hz; i++) d.step(1 / hz, e);
  assert.ok(d.kmh < top - 2 && d.locked);
  d.neutral({ direct: true });
  e.stop();
  for (let i = 0; i < 75; i++) d.step(1 / 15, e);
  near(e.rpm, 0, 0.1);
  console.log(`RollingRoad ${hz} Hz, 80 kg rider, ${top.toFixed(2)} km/h`);
}

function ride(assist, grade = 0, riderKg = 75) {
  const engine = kick(60);
  const p = new BikePhysics({ geometry, specs: { ...specs, riderKg }, engine, ground: new TestGround({ grade }), assist });
  p.reset();
  near(p.c.mass, 58.5 + riderKg, 0.01);
  near(p.c.travelF, 0.06, 0.001);
  near(p.c.travelR, 0.06, 0.001);
  p.input.rearBrake = 1;
  for (let i = 0; i < 60; i++) p.step(1 / 60);
  near(p.forwardSpeed, 0, 0.1);
  p.input.rearBrake = 0;
  p.input.throttle = 1;
  p.setGear(1);
  return p;
}

for (const assist of ['arcade', 'sport']) {
  const p = ride(assist);
  let min = Infinity, max = 0;
  for (let i = 0; i < 40 * 60; i++) {
    p.step(1 / 60);
    const v = p.forwardSpeed * 3.6;
    assert.ok(p.front.contact && p.rear.contact && !p.crashed && p.engine.running);
    if (v >= shifts[p.gear]) {
      assert.ok(p.locked && p.engine.rpm < p.engine.limiterRpm);
      p.shiftUp();
    }
    if (i >= 35 * 60) { min = Math.min(min, v); max = Math.max(max, v); }
  }
  assert.equal(p.gear, 4);
  assert.equal(p.shiftUp(), false);
  assert.equal(p.engine.cuts, 0);
  near(max, 48, 2);
  near(min, max, 0.05);
  console.log(`BikePhysics ${assist}, 75 kg rider, ${min.toFixed(2)}–${max.toFixed(2)} km/h`);
  p.input.throttle = 0;
  for (let i = 0; i < 120; i++) p.step(1 / 60);
  assert.ok(p.forwardSpeed * 3.6 < max - 2);
  p.input.frontBrake = 1;
  p.input.rearBrake = assist === 'sport' ? 0.45 : 0;
  let frames = 0;
  while (p.forwardSpeed > 0.2 && frames++ < 360) {
    p.step(1 / 60);
    assert.ok(p.front.contact && p.rear.contact && p.engine.running && !p.crashed);
  }
  assert.ok(frames > 100 && frames < 240);
}

// TN does not specify a slope for this check. Use a constant 10% rise.
const hill = ride('sport', 0.10, 150);
for (let i = 0; i < 6 * 60; i++) hill.step(1 / 60);
assert.ok(hill.engine.running && hill.locked && hill.forwardSpeed * 3.6 > 10);
console.log(`10% grade, 150 kg payload, ${(hill.forwardSpeed * 3.6).toFixed(2)} km/h in first at 6 s`);
