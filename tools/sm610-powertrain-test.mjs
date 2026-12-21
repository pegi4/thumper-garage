// node tools/sm610-powertrain-test.mjs
import assert from 'node:assert/strict';
import sm610Model from '../src/bikes/sm610.js';
import { SPECS } from '../src/data/specs.js';
import { engineDef } from '../src/audio/physical/bikes.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, TestGround } from '../src/sim/physics.js';
import { chassisParams } from '../src/sim/params.js';
import { RollingRoad } from '../src/ui/dyno.js';

const specs = SPECS.sm610;
const sound = engineDef(specs.id);
const geometry = sm610Model.build({ specs }).geometry;
const reductions = [34 / 13, 29 / 16, 27 / 20, 24 / 22, 22 / 24, 20 / 26]
  .map(ratio => ratio * (75 / 32) * (45 / 15));

function between(value, low, high, label) {
  assert.ok(value >= low && value <= high, `${label}: ${value} outside [${low}, ${high}]`);
}
function near(value, expected, tolerance, label) {
  between(value, expected - tolerance, expected + tolerance, label);
}

function checkGears(machine, params) {
  assert.equal(params.gears, 6);
  assert.equal(params.auto2, false);
  assert.equal(params.primary, 75 / 32);
  assert.deepEqual(params.sprockets, [15, 45]);
  for (const [index, ratio] of reductions.entries()) {
    near(machine.ratioFor(index + 1), ratio, 1e-10, `gear ${index + 1} overall reduction`);
  }
}

for (const geo of [geometry, undefined]) {
  const c = chassisParams(specs, geo);
  const d = new RollingRoad(specs, geo);
  checkGears(d, d.p);
  assert.match(d.p.shiftPattern, /^1-N-2-3-4-5-6/);
  for (const [key, expected] of Object.entries({
    wheelbase: 1.485, rF: 0.2999, rR: 0.3059, travelF: 0.25, travelR: 0.29,
    trail: 0.070, bikeMass: 151.75,
  })) near(c[key], expected, 1e-10, key);
  for (const key of ['rF', 'rR', 'wheelInertiaF', 'wheelInertiaR']) assert.equal(d.p[key], c[key]);
  assert.equal(d.p.bikeKg, c.bikeMass);
  assert.equal(d.p.cdARider, c.cdA);
  assert.equal(c.seat.y, 0.91);
  near(c.maxLock * 180 / Math.PI, 39, 1e-10, 'steering lock');
  near(d.kmhAt(8250, 6), 175.91, 0.10, 'sixth gear at 8250 rpm');
  d.v = d.kmhAt(8200, 5) / 3.6;
  assert.equal(d.select(6, { direct: true }).type, 'shift');
  const e = new EngineSim(specs);
  d.step(1 / 30, e, { lever: 1 });
  assert.equal(d.shiftDown().to, 5);
}

function checkStart(engine, advance, hz) {
  assert.equal(engine.start(), true);
  assert.equal(engine.startKind, 'electric');
  let caughtAt = 0;
  for (let frame = 1; frame <= 14 * hz; frame++) {
    advance();
    if (!caughtAt && engine.running) caughtAt = frame / hz;
  }
  between(caughtAt, 0.45, 0.95, 'electric starter catch time');
  assert.deepEqual(engine.takeEvents(), ['crank', 'started']);
  near(engine.rpm, 1600, 25, 'settled idle');
  return caughtAt;
}

function workshop(hz) {
  const e = new EngineSim(specs);
  const d = new RollingRoad(specs, geometry);
  const dt = 1 / hz;
  const step = (throttle = 0, lever = 0, brake = 0) => d.step(dt, e, { throttle, lever, brake });
  const start = checkStart(e, step, hz);
  assert.equal(e.inertia, sound.J);
  assert.equal(e.idleRpm, sound.idle);
  assert.equal(e.limiterRpm, sound.limiter);
  near(e.torqueAt(6000), 53, 0.01, 'crank torque at 6000 rpm');
  near(e.torqueAt(7500) * (7500 * Math.PI / 30) / 1000, 39, 0.01, 'crank power at 7500 rpm');

  let peak = 0;
  const fires = e.fires;
  for (let i = 0; i < 4 * hz; i++) {
    step(1);
    peak = Math.max(peak, e.rpm);
  }
  between(peak, 8300, 8750, 'neutral limiter peak');
  assert.ok(e.cuts > 20 && e.fires > fires && e.limiterActive);
  assert.equal(d.kmh, 0);

  for (let i = 0; i < 24 * hz; i++) step();
  near(e.rpm, 1600, 25, 'idle after limiter');
  assert.equal(e.limiterActive, false);
  e.stop();
  for (let i = 0; i < 4 * hz; i++) step();
  near(e.rpm, 0, 0.1, 'stopped crank');
  assert.deepEqual(e.takeEvents(), ['stopped']);
  checkStart(e, step, hz);

  const first = d.shiftDown({ lever: 1 });
  assert.equal(first.to, 1);
  let lever = 1;
  let time100 = 0;
  let min = Infinity;
  for (let i = 0; i < 80 * hz; i++) {
    // Match the workshop key release through the clutch friction zone.
    if (i >= 0.3 * hz) lever = Math.max(0, lever - dt * (lever > 0.82 || lever < 0.22 ? 5 : 0.8));
    step(i < 0.3 * hz ? 0.32 : 1, lever);
    assert.ok(e.running);
    if (!time100 && d.kmh >= 100) time100 = (i + 1) * dt;
    if (d.locked && d.gear < 6 && e.rpm >= 7900) {
      assert.equal(d.shiftUp({ throttle: 1, rpm: e.rpm }).kind, 'cut');
      step(1);
      assert.equal(d.thrEff, 0);
    }
    if (i >= 75 * hz) min = Math.min(min, d.kmh);
  }
  assert.deepEqual(d.shiftLog.map(shift => shift.to), [1, 2, 3, 4, 5, 6]);
  for (const shift of d.shiftLog.slice(1)) assert.ok(shift.locked && shift.rpmAfter < shift.rpmBefore);
  assert.equal(d.shiftUp(), null);
  assert.equal(d.shiftDown({ limiterRpm: e.limiterRpm }).reason, 'overrev');
  const top = d.kmh;
  between(time100, 4, 6.5, 'workshop 0–100 km/h');
  between(top, 165, 176, 'workshop top speed');
  near(min, top, 0.1, 'workshop speed settles');
  for (let i = 0; i < 2 * hz; i++) step();
  const coast = d.kmh;
  assert.ok(d.locked && top - coast > 20);
  let brakeFrames = 0;
  while (d.kmh > 1 && brakeFrames < 9 * hz) {
    step(0, 1, 1);
    brakeFrames++;
  }
  assert.ok(d.kmh <= 1 && e.running);
  between(brakeFrames * dt, 5, 8, 'drum braking to 1 km/h');
  console.log(`Workshop ${hz} Hz, start ${start.toFixed(2)} s, limiter peak ${peak.toFixed(0)} rpm, 0–100 ${time100.toFixed(2)} s, top ${top.toFixed(2)}, coast ${coast.toFixed(2)} km/h, brake ${(brakeFrames * dt).toFixed(2)} s`);
}

function road(assist, hz = 60) {
  const dt = 1 / hz;
  const e = new EngineSim(specs);
  const p = new BikePhysics({ geometry, specs, engine: e, ground: new TestGround(), assist });
  const manual = assist === 'sim';
  p.reset();
  checkGears(p, p.tr);
  const step = () => p.step(dt);
  checkStart(e, step, hz);
  assert.ok(Math.abs(p.forwardSpeed) < 0.02);
  p.setGear(1);
  let time100 = 0, min = Infinity, max = 0, frontLift = 0;
  const shiftSpeeds = [];
  let previousShiftRpm = null;

  for (let frame = 0; frame < 80 * hz; frame++) {
    const t = frame * dt;
    p.input.throttle = manual && p.gear === 1 ? 0.30 : 1;
    p.input.clutch = manual ? Math.max(0, 1 - Math.max(0, t - 0.3)) : 0;
    step();
    const kmh = p.forwardSpeed * 3.6;
    assert.ok(e.running && p.rear.contact && !p.crashed);
    assert.ok(p.front.contact || (manual && p.gear === 1));
    if (!p.front.contact) frontLift += dt;
    if (!time100 && kmh >= 100) time100 = t + dt;
    if (p.locked && previousShiftRpm !== null) {
      assert.ok(e.rpm < previousShiftRpm);
      previousShiftRpm = null;
    }
    if (p.locked && p.gear < 6 && e.rpm >= 7900) {
      shiftSpeeds.push(kmh);
      previousShiftRpm = e.rpm;
      assert.equal(p.shiftUp(), true);
    }
    if (frame >= 75 * hz) { min = Math.min(min, kmh); max = Math.max(max, kmh); }
  }
  assert.equal(shiftSpeeds.length, 5);
  for (const [i, expected] of [48, 69, 93, 115, 138].entries()) near(shiftSpeeds[i], expected, 3, `road upshift ${i + 1}`);
  assert.equal(previousShiftRpm, null);
  assert.equal(p.gear, 6);
  assert.ok(p.locked);
  assert.equal(p.shiftUp(), false);
  if (p.P.shiftProtect) assert.equal(p.shiftDown(), false);
  between(time100, 5, 8, `${assist} 0–100 km/h`);
  between(max, 165, 176, `${assist} top speed`);
  near(min, max, 0.1, `${assist} speed settles`);
  between(frontLift, 0, 0.5, `${assist} launch front lift`);

  p.input.throttle = 0;
  for (let frame = 0; frame < 2 * hz; frame++) step();
  const coast = p.forwardSpeed * 3.6;
  assert.ok(p.locked && max - coast > 15);

  p.input.clutch = manual ? 1 : 0;
  p.input.frontBrake = 1;
  p.input.rearBrake = 0.45;
  let brakeFrames = 0, frontLock = 0;
  while (p.forwardSpeed * 3.6 > 1 && brakeFrames < 7 * hz) {
    step();
    brakeFrames++;
    if (p.front.locked && p.forwardSpeed > 2) frontLock++;
    assert.ok(p.front.contact && p.rear.contact && !p.crashed && e.running);
  }
  assert.ok(p.forwardSpeed * 3.6 <= 1);
  between(brakeFrames * dt, 3.5, 6, 'road braking to 1 km/h');
  assert.equal(frontLock, 0);
  console.log(`Road ${assist} ${hz} Hz, 0–100 ${time100.toFixed(2)} s, top ${max.toFixed(2)}, coast ${coast.toFixed(2)} km/h, brake ${(brakeFrames * dt).toFixed(2)} s, front lift ${frontLift.toFixed(2)} s`);
}

function steering(assist, useSmCharacter) {
  const p = new BikePhysics({ geometry, specs, engine: new EngineSim(specs), ground: new TestGround(), assist });
  // Keep the entire bike fixed and isolate the per-bike steering response.
  if (!useSmCharacter) p.character = { steer: 1, tau: 1 };
  p.respawn({ x: 0 }, { speed: 45 / 3.6, gear: 0 });
  for (let i = 0; i < 30; i++) p.step(1 / 60);
  const startYaw = p.yaw;
  p.input.lean = 0.5;
  for (let i = 0; i < 30; i++) {
    p.step(1 / 60);
    assert.ok(!p.crashed && p.front.contact && p.rear.contact);
  }
  const heading = Math.abs(p.yaw - startYaw);
  const turnRate = p.yawRate;
  p.input.lean = 0;
  for (let i = 0; i < 30; i++) p.step(1 / 60);
  assert.ok(Math.abs(p.yawRate) < Math.abs(turnRate) * 0.1);
  return heading * 180 / Math.PI;
}

for (const hz of [30, 60, 120]) workshop(hz);
for (const assist of ['arcade', 'sport', 'sim']) road(assist);
for (const hz of [30, 120]) road('sport', hz);
for (const assist of ['arcade', 'sport']) {
  const baseline = steering(assist, false), sm = steering(assist, true);
  between(sm / baseline, 1.10, 1.24, `${assist} steering response relative to neutral tune`);
  console.log(`45 km/h, ${assist} half-steer for 0.50 s, ${sm.toFixed(2)}° heading change (${baseline.toFixed(2)}° with neutral tune)`);
}
