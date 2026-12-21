import assert from 'node:assert/strict';
import { sx125 as specs } from '../src/data/sx125.js';
import { Autopilot } from '../src/sim/autopilot.js';
import { pilotAutoshift } from '../src/sim/autoshift.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { TrackPilot } from '../src/sim/game.js';
import { chassisParams } from '../src/sim/params.js';
import { BikePhysics, TestGround } from '../src/sim/physics.js';
import { RideMode } from '../src/sim/ride.js';
import { World } from '../src/sim/world.js';
import { RollingRoad } from '../src/ui/dyno.js';

// Match the published dimensions and modelling brief without a renderer or an assembled model.
const referenceGeometry = {
  frontAxle: { x: 1.43, y: 0.2959, z: 0 },
  rearAxle: { x: 0, y: 0.3069, z: 0 },
  frontWheelRadius: 0.2959, rearWheelRadius: 0.3069, wheelbase: 1.43,
  rakeDeg: 26, trail: 0.095, frontTravel: 0.24, rearTravel: 0.21,
  seat: { x: 0.62, y: 0.88, z: 0 },
  footpeg: { x: 0.56, y: 0.34, z: 0.155 },
  swingarmPivot: { x: 0.428, y: 0.424, z: 0 },
};
const geometry = process.argv.includes('--model')
  ? (await import('../src/bikes/sx125.js')).default.build({ specs }).geometry
  : referenceGeometry;

function between(value, low, high, label) {
  assert.ok(value >= low && value <= high, label + ': ' + value + ' outside [' + low + ', ' + high + ']');
}
function near(value, expected, tolerance, label) {
  between(value, expected - tolerance, expected + tolerance, label);
}

const ratios = [33 / 11, 30 / 15, 27 / 18, 24 / 20, 27 / 25, 22 / 23];
function checkGears(machine, params) {
  assert.deepEqual(params.ratios, ratios);
  assert.equal(params.gears, 6);
  assert.equal(params.auto2, false);
  assert.equal(params.primary, 69 / 29);
  assert.deepEqual(params.sprockets, [13, 62]);
  assert.equal(params.syncBoost, 1);
  ratios.forEach((g, i) => near(machine.ratioFor(i + 1), g * (69 / 29) * (62 / 13), 1e-10, 'overall ratio'));
}

for (const geo of [geometry, undefined]) {
  const d = new RollingRoad(specs, geo);
  const c = chassisParams(specs, geo);
  checkGears(d, d.p);
  assert.match(d.p.shiftPattern, /^1-N-2-3-4-5-6/);
  for (const [key, expected] of Object.entries({
    wheelbase: 1.43, rF: 0.2959, rR: 0.3069, trail: 0.095,
    travelF: 0.24, travelR: 0.21, bikeMass: 134, mass: 214, topSpeedKmh: 110,
  })) assert.equal(c[key], expected, key);
  for (const k of ['rF', 'rR', 'wheelInertiaF', 'wheelInertiaR']) assert.equal(d.p[k], c[k], k);
  assert.equal(d.p.bikeKg, c.bikeMass);
  assert.equal(d.p.cdARider, c.cdA);
  assert.equal(c.seat.y, 0.88);
  assert.equal(c.peg.y, 0.34);
  assert.equal(c.frontAbs, true);
  assert.equal(d.mass, 214);
  d.setLoad('solo');
  assert.equal(d.mass, 134);
  d.setLoad('twoup');
  assert.equal(d.mass, 294);
  near(d.kmhAt(10000, 6), 106.59, 0.01, '6th at rated power');
  near(d.rpmInGear(6, 110 / 3.6), 10319.5, 0.1, '6th at declared top speed');
}

function checkStart(e, step, hz) {
  assert.ok(e.start());
  assert.equal(e.startKind, 'electric');
  let caughtAt = 0;
  for (let frame = 1; frame <= 18 * hz; frame++) {
    step();
    if (!caughtAt && e.running) caughtAt = frame / hz;
  }
  between(caughtAt, 0.45, 0.95, 'starter catch time');
  assert.deepEqual(e.takeEvents(), ['crank', 'started']);
  near(e.rpm, 1900, 25, 'settled idle');
  return caughtAt;
}

function workshop(hz) {
  const e = new EngineSim(specs);
  const d = new RollingRoad(specs, geometry);
  const dt = 1 / hz;
  const step = (throttle = 0, lever = 0, brake = 0) => d.step(dt, e, { throttle, lever, brake });
  const start = checkStart(e, step, hz);
  assert.equal(e.p.cdi.kind, 'EFI ECU');
  near(e.torqueAt(8000), 11.2, 0.01, 'crank torque at 8000 rpm');
  near(e.torqueAt(10000) * (Math.PI / 3), 11, 0.01, 'crank power at 10000 rpm in kW');
  assert.ok(e.torqueAt(8000, 0) < -3);
  assert.ok(e.torqueAt(8000, 0.5) > 5 && e.torqueAt(8000, 0.5) < 10);
  let peak = 0;
  for (let i = 0; i < 4 * hz; i++) {
    step(1);
    peak = Math.max(peak, e.rpm);
  }
  between(peak, 10600, 11350, 'neutral limiter peak');
  assert.ok(e.cuts > 20 && e.limiterActive);
  assert.equal(d.kmh, 0);
  for (let i = 0; i < 24 * hz; i++) step();
  near(e.rpm, 1900, 25, 'idle after limiter');
  assert.equal(e.limiterActive, false);
  e.stop();
  for (let i = 0; i < 4 * hz; i++) step();
  near(e.rpm, 0, 0.5, 'stopped crank');
  assert.deepEqual(e.takeEvents(), ['stopped']);
  checkStart(e, step, hz);

  assert.equal(d.shiftDown({ lever: 1 }).to, 1);
  let time50 = 0, time100 = 0, min = Infinity;
  for (let i = 0; i < 70 * hz; i++) {
    const t = i * dt;
    const lever = Math.max(0, 1 - Math.max(0, t - 0.3) * 0.85);
    step(t < 0.3 ? 0.28 : 1, lever);
    assert.ok(e.running);
    if (!time50 && d.kmh >= 50) time50 = t + dt;
    if (!time100 && d.kmh >= 100) time100 = t + dt;
    // In 5th use 9,800 rpm so 6th starts within the useful power band.
    if (d.locked && d.gear < 6 && e.rpm >= (d.gear === 5 ? 9800 : 10000)) {
      assert.equal(d.shiftUp({ throttle: 1, rpm: e.rpm }).kind, 'cut');
    }
    if (i >= 65 * hz) min = Math.min(min, d.kmh);
  }
  assert.deepEqual(d.shiftLog.map(shift => shift.to), [1, 2, 3, 4, 5, 6]);
  for (const shift of d.shiftLog.slice(1)) assert.ok(shift.locked && shift.rpmAfter < shift.rpmBefore);
  assert.equal(d.shiftUp(), null);
  assert.equal(d.shiftDown({ rpm: e.rpm }).reason, 'overrev');
  const top = d.kmh;
  assert.ok(e.rpm < e.limiterRpm && !e.limiterActive);
  between(time50, 3, 8, 'workshop 0–50 km/h');
  between(time100, 12, 31, 'workshop 0–100 km/h');
  between(top, 107, 113, 'workshop top speed');
  near(min, top, 0.1, 'workshop speed settles');
  const neutral = new RollingRoad(specs, geometry);
  neutral.v = d.v;
  const free = new EngineSim(specs);
  for (let i = 0; i < 2 * hz; i++) {
    step();
    neutral.step(dt, free);
  }
  const coast = d.kmh;
  assert.ok(d.locked && top - coast > 8 && neutral.kmh - coast > 5);
  const before = e.rpm;
  assert.equal(d.shiftDown({ rpm: before }).to, 5);
  for (let i = 0; i < Math.round(0.25 * hz); i++) step();
  assert.ok(d.locked && e.rpm > before);
  let braking = 0;
  while (d.kmh > 1 && braking < 8 * hz) {
    step(0, 1, 1);
    braking++;
  }
  assert.ok(d.kmh <= 1 && e.running);
  between(braking * dt, 3.5, 6, 'workshop braking time');
  console.log('Workshop', hz, 'Hz:', { start, limiter: peak.toFixed(0), time50, time100, top, coast, braking: braking * dt });
}

function road(assist, hz) {
  const dt = 1 / hz;
  const e = new EngineSim(specs);
  const p = new BikePhysics({ geometry, specs, engine: e, ground: new TestGround(), assist });
  const manual = assist === 'sim';
  const ride = Object.assign(Object.create(RideMode.prototype), {
    phys: p, engine: e, model: { id: specs.id }, input: { device: 'touch' },
  });
  const step = () => p.step(dt);
  checkGears(p, p.tr);
  checkStart(e, step, hz);
  assert.ok(Math.abs(p.forwardSpeed) < 0.02);
  ride._onEvent({ type: 'gearUp', device: 'touch' });
  assert.equal(p.gear, 1);
  let time50 = 0, time100 = 0, min = Infinity, max = 0;
  let previousShiftRpm = null;
  const shifts = [];
  for (let frame = 0; frame < 70 * hz; frame++) {
    const t = frame * dt;
    p.input.throttle = manual && t < 0.3 ? 0.28 : 1;
    p.input.clutch = manual ? Math.max(0, 1 - Math.max(0, t - 0.3) * 0.85) : 0;
    step();
    const kmh = p.forwardSpeed * 3.6;
    assert.ok(e.running && p.front.contact && p.rear.contact && !p.crashed);
    if (!time50 && kmh >= 50) time50 = t + dt;
    if (!time100 && kmh >= 100) time100 = t + dt;
    if (p.locked && previousShiftRpm !== null) {
      assert.ok(e.rpm < previousShiftRpm);
      previousShiftRpm = null;
    }
    if (p.locked && p.gear < 6 && e.rpm >= (p.gear === 5 ? 9800 : 10000)) {
      shifts.push(kmh);
      previousShiftRpm = e.rpm;
      ride._onEvent({ type: 'gearUp', device: 'touch' });
    }
    if (frame >= 65 * hz) { min = Math.min(min, kmh); max = Math.max(max, kmh); }
  }
  assert.equal(shifts.length, 5);
  assert.equal(previousShiftRpm, null);
  assert.equal(p.gear, 6);
  assert.ok(p.locked && e.rpm < e.limiterRpm && !e.limiterActive);
  ride._onEvent({ type: 'gearUp', device: 'touch' });
  assert.equal(p.gear, 6);
  if (p.P.shiftProtect) {
    ride._onEvent({ type: 'gearDown', device: 'touch' });
    assert.equal(p.gear, 6);
  }
  between(time50, 3, 8, 'road 0–50 km/h');
  between(time100, 12, 31, 'road 0–100 km/h');
  between(max, 107, 115, 'road top speed');
  near(min, max, 0.2, 'road speed settles');

  p.input.throttle = 0;
  for (let frame = 0; frame < 2 * hz; frame++) step();
  const coast = p.forwardSpeed * 3.6;
  assert.ok(p.locked && max - coast > 6);
  const before = e.rpm;
  ride._onEvent({ type: 'gearDown', device: 'touch' });
  assert.equal(p.gear, 5);
  for (let frame = 0; frame < Math.round(0.25 * hz); frame++) step();
  assert.ok(p.locked && e.rpm > before);

  p.input.clutch = manual ? 1 : 0;
  p.input.frontBrake = manual ? 0.62 : 1;
  p.input.rearBrake = 0.25;
  let braking = 0, frontLock = 0;
  const brakeStart = p.forwardSpeed * 3.6;
  while (p.forwardSpeed * 3.6 > 1 && braking < 7 * hz) {
    step();
    braking++;
    if (p.front.locked && p.forwardSpeed > 2) frontLock++;
    assert.ok(p.front.contact && p.rear.contact && !p.crashed && e.running);
  }
  assert.ok(p.forwardSpeed * 3.6 <= 1);
  between(braking * dt, 2.5, 5, 'road braking time');
  assert.equal(frontLock, 0);
  console.log('Road', assist, hz, 'Hz:', { time50, time100, top: max, coast, brakeStart, braking: braking * dt, shifts });
}

for (const hz of [30, 60, 120]) workshop(hz);
for (const hz of [30, 60, 120]) road('arcade', hz);
for (const assist of ['sport', 'sim']) road(assist, 60);

function assistedShifts(hz, method) {
  const dt = 1 / hz;
  const e = new EngineSim(specs);
  const p = new BikePhysics({ geometry, specs, engine: e, ground: new TestGround() });
  const messages = [];
  const ride = Object.assign(Object.create(RideMode.prototype), {
    phys: p, engine: e, model: { id: specs.id }, input: { device: 'touch' },
    ui: { hud: { toast: message => messages.push(message) } },
  });
  const gears = [1];
  checkStart(e, () => p.step(dt), hz);
  ride._onEvent({ type: 'gearUp', device: 'touch' });
  assert.equal(p.gear, 1);
  p.input.throttle = 1;
  for (let frame = 0; frame < 60 * hz && p.gear < 6; frame++) {
    if (method === 'pilot') {
      if (p.grounded && p._shiftT <= 0) pilotAutoshift(p, p.forwardSpeed);
    } else {
      ride[method](dt);
    }
    if (gears.at(-1) !== p.gear) gears.push(p.gear);
    p.step(dt);
    assert.ok(e.running && !p.crashed);
  }
  assert.deepEqual(gears, [1, 2, 3, 4, 5, 6], method);
  if (method === '_assistShift') {
    assert.equal(messages.filter(message => message === 'Shift up with +').length, 5);
  }
  p.input.throttle = 0;
  p.input.frontBrake = 1;
  p.input.rearBrake = 0.6;
  for (let frame = 0; frame < 12 * hz && p.gear !== 1; frame++) {
    if (p.forwardSpeed < 0.3) p.input.frontBrake = 0;
    if (method === 'pilot') {
      if (p.grounded && p._shiftT <= 0) pilotAutoshift(p, p.forwardSpeed);
    } else {
      ride[method](dt);
    }
    p.step(dt);
    assert.ok(e.running && !p.crashed);
  }
  assert.equal(p.gear, 1, method + ' braking downshift');
  console.log('Assisted shifts', method, hz, 'Hz:', gears.join('→') + '→1');
}

function frontAbs(brake, hasAbs) {
  const config = {
    ...specs,
    brakes: { ...specs.brakes, front: { ...specs.brakes.front, abs: hasAbs } },
  };
  const e = new EngineSim(config);
  const ground = new TestGround({ surface: brake === 'rear' ? 'mud' : 'grass' });
  const p = new BikePhysics({ geometry, specs: config, engine: e, ground, assist: 'sim' });
  assert.equal(p.c.frontAbs, hasAbs);
  checkStart(e, () => p.step(1 / 60), 60);
  p.respawn({ x: 0 }, { speed: 60 / 3.6, gear: 0 });
  for (let frame = 0; frame < 30; frame++) p.step(1 / 60);
  p.input[brake + 'Brake'] = 1;
  let frontLock = 0, rearLock = 0;
  for (let frame = 0; frame < 90; frame++) {
    p.step(1 / 60);
    assert.ok(!p.crashed && p.front.contact && p.rear.contact);
    if (p.front.locked && p.forwardSpeed > 2) frontLock++;
    if (p.rear.locked && p.forwardSpeed > 2) rearLock++;
  }
  return { frontLock, rearLock, kmh: p.forwardSpeed * 3.6 };
}

function checkFrontAbs() {
  const factory = frontAbs('front', true);
  const without = frontAbs('front', false);
  assert.equal(factory.frontLock, 0);
  assert.ok(without.frontLock > 60);
  assert.equal(factory.rearLock + without.rearLock, 0);
  const rear = frontAbs('rear', true);
  assert.ok(rear.rearLock > 60);
  assert.deepEqual(rear, frontAbs('rear', false));
  console.log('Sim ABS on grass and mud (90 frames at 60 Hz):', { factory, without, rear });
}

function trackPilot(world, Pilot) {
  const hz = 60, dt = 1 / hz;
  const track = world.getTrack();
  const e = new EngineSim(specs);
  const p = new BikePhysics({ geometry, specs, engine: e, ground: world });
  const start = track.startPose;
  const pilot = new Pilot(Pilot === TrackPilot ? track : world, p);
  p.respawn(start);
  const gears = new Set();
  let distance = 0, top = 0, crashes = 0;
  let prior = p.pos.clone();
  for (let frame = 0; frame < 90 * hz; frame++) {
    pilot.update(dt, () => {
      // As in the demo, resume on the course after an excursion.
      const pose = world.respawnPose(p.pos);
      p.respawn(pose);
      prior.copy(p.pos);
    });
    const crashedBefore = p.crashed;
    p.step(dt);
    if (!crashedBefore && p.crashed) crashes++;
    distance += prior.distanceTo(p.pos);
    prior.copy(p.pos);
    top = Math.max(top, p.forwardSpeed * 3.6);
    if (p.gear) gears.add(p.gear);
  }
  assert.ok(e.running);
  assert.ok(distance > 650);
  assert.ok(top > 40);
  assert.ok(gears.has(1) && gears.has(2) && gears.has(3));
  assert.ok(!gears.has(5) && !gears.has(6));
  assert.equal(crashes, 0);
  console.log('Track', Pilot.name + ':', { distance, top, gears: [...gears] });
}

for (const hz of [30, 60, 120]) {
  for (const method of ['_autoShift', '_assistShift']) assistedShifts(hz, method);
}
assistedShifts(60, 'pilot');
checkFrontAbs();
const world = new World({ seed: 7 });
world.build(null);
for (const Pilot of [Autopilot, TrackPilot]) trackPilot(world, Pilot);
