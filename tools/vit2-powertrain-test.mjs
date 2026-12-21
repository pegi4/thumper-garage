import assert from 'node:assert/strict';
import { Autopilot } from '../src/sim/autopilot.js';
import { vit401g2 as specs } from '../src/data/vit401g2.js';
import { makeLayout } from '../src/bikes/vit401g2/layout.js';
import { pilotAutoshift } from '../src/sim/autoshift.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, TestGround } from '../src/sim/physics.js';
import { chassisParams } from '../src/sim/params.js';
import { RideMode } from '../src/sim/ride.js';
import { RollingRoad } from '../src/ui/dyno.js';

const l = makeLayout();
const geometry = {
  ...l, frontWheelRadius: l.rF, rearWheelRadius: l.rR, wheelbase: l.WB,
  seat: { x: 0.387, y: l.seatH, z: 0 }, footpeg: l.peg, swingarmPivot: l.pivot,
};
function range(value, lo, hi, name) {
  assert.ok(value >= lo && value <= hi, name + ' = ' + value);
}
function gearing(machine) {
  const ratios = [32 / 12, 26 / 14, 27 / 19, 24 / 21, 22 / 23, 21 / 25];
  const tr = machine.tr || machine.p;
  assert.deepEqual(tr.ratios, ratios);
  assert.deepEqual(tr.sprockets, [14, 43]);
  assert.equal(tr.primary, 86 / 33);
  assert.equal(tr.gears, 6);
  ratios.forEach((g, i) => range(Math.abs(machine.ratioFor(i + 1) - 86 / 33 * g * 43 / 14), 0, 1e-10, 'reduction'));
}
for (const geo of [geometry, undefined]) {
  const d = new RollingRoad(specs, geo);
  gearing(d);
  const c = chassisParams(specs, geo);
  assert.equal(d.mass, c.mass);
  assert.equal(d.cdA, c.cdA);
  for (const key of ['wheelInertiaF', 'wheelInertiaR', 'rF', 'rR', 'rhoAir']) assert.equal(d.p[key], c[key]);
  assert.equal(c.seat.x, geometry.seat.x);
  assert.equal(c.peg.x, geometry.footpeg.x);
  assert.equal(c.rake, l.rake);
  assert.equal(c.maxLock, l.lockDeg * Math.PI / 180);
  assert.equal(d.p.crankHz, 480);
  assert.equal(d.p.limiterRpm, 10400);
  assert.equal(d.upTarget(0), 2);
  assert.equal(d.downTarget(0), 1);
  range(d.p.rF, 0.2928, 0.2931, 'front radius');
  range(d.p.rR, 0.3058, 0.3061, 'rear radius');
  range(d.kmhAt(9500, 6), 162.9, 163.2, 'sixth gear at redline');
  assert.match(d.p.shiftPattern, /^1-N-2-3-4-5-6/);
  d.setLoad('solo');
  assert.equal(d.mass, 165);
}

function start(engine, step, hz) {
  assert.ok(engine.start());
  assert.equal(engine.startKind, 'electric');
  let caught;
  for (let frame = 1; frame <= 18 * hz; frame++) {
    step();
    if (engine.running) caught ??= frame / hz;
  }
  assert.deepEqual(engine.takeEvents(), ['crank', 'started']);
  range(caught, 0.4, 1, 'starter');
  range(engine.rpm, 1550, 1650, 'idle');
  return caught;
}
function lever(t) {
  return Math.max(0, 1 - Math.max(0, t - 0.3) * 0.85);
}
function workshop(hz, load = 'rider') {
  const e = new EngineSim(specs);
  const d = new RollingRoad(specs, geometry);
  gearing(d);
  assert.equal(d.mass, 245);
  d.setLoad(load);
  assert.equal(d.mass, load === 'twoup' ? 325 : 245);
  const step = (throttle = 0, clutch = 0, brake = 0) => d.step(1 / hz, e, { throttle, lever: clutch, brake });
  const caught = start(e, step, hz);
  assert.equal(e.p.cdi.kind, 'EFI ECU');
  assert.equal(e.torqueAt(7000), 39);
  range(e.torqueAt(8500) * Math.PI * 8500 / 30000, 32.9, 33.1, 'kW');
  let peak = 0;
  for (let frame = 0; frame < 4 * hz; frame++) {
    step(1);
    peak = Math.max(peak, e.rpm);
  }
  assert.ok(e.cuts > 20 && e.limiterActive);
  for (let frame = 0; frame < 18 * hz; frame++) step();
  range(e.rpm, 1550, 1650, 'idle return');
  assert.equal(d.shiftDown({ lever: 1 }).to, 1);
  let t100, biting = false;
  for (let frame = 0; frame < 55 * hz; frame++) {
    const t = frame / hz;
    step(t < 0.3 ? 0.28 : 1, lever(t));
    assert.ok(e.running);
    if (t < 0.3) assert.equal(d.kmh, 0);
    if (d.gear === 1 && d.engagement > 0 && d.engagement < 1 && d.kmh > 0 && !d.locked) biting = true;
    if (d.kmh >= 100) t100 ??= t + 1 / hz;
    if (d.locked && d.gear < 6 && e.rpm >= 9400) d.shiftUp({ throttle: 1, rpm: e.rpm });
  }
  assert.ok(biting);
  assert.deepEqual(d.shiftLog.map(s => s.to), [1, 2, 3, 4, 5, 6]);
  for (const shift of d.shiftLog.slice(1)) assert.ok(shift.locked && shift.rpmAfter < shift.rpmBefore);
  assert.equal(d.select(4, { rpm: e.rpm }).reason, 'overrev');
  const top = d.kmh;
  for (let frame = 0; frame < 2 * hz; frame++) step();
  const coast = d.kmh;
  let frames = 0;
  while (d.kmh > 1 && frames < 10 * hz) {
    step(0, 1, 1);
    frames++;
  }
  assert.ok(e.running && d.kmh <= 1);
  range(peak, 10000, 10500, 'neutral limiter');
  range(t100, 4, 10, 'dyno 0–100 km/h');
  range(top, 150, 170, 'dyno km/h');
  assert.ok(top - coast > 15);
  range(frames / hz, 5, 7, 'dyno stop');
  console.log('Dyno', hz, load, { caught, peak, t100, top, coast, stop: frames / hz });
  return t100;
}
function road(hz, assist, method = 'pilot', grade = 0) {
  const e = new EngineSim(specs);
  const p = new BikePhysics({ geometry, specs, engine: e, ground: new TestGround({ grade }), assist });
  const ride = Object.assign(Object.create(RideMode.prototype), {
    phys: p, engine: e, model: { id: specs.id }, input: { device: 'touch' },
  });
  const step = () => p.step(1 / hz);
  const shift = () => {
    if (method === 'pilot') {
      if (p.grounded && p._shiftT <= 0) pilotAutoshift(p, p.forwardSpeed);
    } else ride[method](1 / hz);
  };
  gearing(p);
  if (grade) p.input.frontBrake = p.input.rearBrake = 1;
  start(e, step, hz);
  assert.ok(Math.abs(p.forwardSpeed) < 0.1);
  assert.ok(p.c.frontAbs && p.c.rearAbs);
  if (assist === 'sim') assert.equal(p.P.tcSlip, Infinity);
  p.input.frontBrake = p.input.rearBrake = 0;
  p.setGear(1);
  const gears = [1];
  let t50, t100, slip = 0;
  for (let frame = 0; frame < 50 * hz; frame++) {
    const t = frame / hz;
    p.input.throttle = assist === 'sim' && t < 0.3 ? 0.28 : 1;
    p.input.clutch = assist === 'sim' ? lever(t) : 0;
    shift();
    step();
    assert.ok(e.running && !p.crashed);
    if (gears.at(-1) !== p.gear) gears.push(p.gear);
    const kmh = p.forwardSpeed * 3.6;
    if (kmh >= 50) t50 ??= t + 1 / hz;
    if (kmh >= 100) t100 ??= t + 1 / hz;
    slip = Math.max(slip, p.rear.kappa);
  }
  const top = p.forwardSpeed * 3.6;
  assert.deepEqual(gears, [1, 2, 3, 4, 5, 6]);
  assert.ok(p.locked && !e.limiterActive);
  range(t50, 2, 5, 'road 0–50 km/h');
  range(t100, 5, grade || method === '_assistShift' ? 16 : 10, 'road 0–100 km/h');
  range(top, grade ? 120 : 150, grade ? 145 : 170, 'road km/h');
  range(slip, 0.02, 0.20, 'peak acceleration slip');
  p.input.throttle = 0;
  p.input.frontBrake = p.input.rearBrake = 1;
  p.input.clutch = assist === 'sim' ? 1 : 0;
  let frames = 0, lock = 0;
  while (p.forwardSpeed * 3.6 > 1 && frames < 10 * hz) {
    step();
    frames++;
    if (p.forwardSpeed > 2 && (p.front.locked || p.rear.locked)) lock++;
  }
  assert.ok(e.running && !p.crashed && p.forwardSpeed * 3.6 <= 1);
  assert.equal(lock, 0);
  range(frames / hz, grade ? 3 : 4, 7, 'road stop');
  console.log('Road', hz, assist, method, grade, { t50, t100, top, slip, stop: frames / hz });
  if (assist === 'arcade') {
    for (let frame = 0; frame < 5 * hz && p.gear > 1; frame++) {
      shift();
      step();
    }
    assert.equal(p.gear, 1);
  }
  return { t100, top, stop: frames / hz };
}
const rates = [30, 60, 120];
const riderTimes = rates.map(hz => workshop(hz));
assert.ok(workshop(60, 'twoup') > riderTimes[1] + 1);
for (const assist of ['arcade', 'sport', 'sim']) {
  const runs = rates.map(hz => road(hz, assist));
  for (const key of ['t100', 'top', 'stop']) {
    const values = runs.map(run => run[key]);
    range(Math.max(...values) - Math.min(...values), 0, 0.25, assist + ' frame-rate spread ' + key);
  }
}
for (const hz of rates) {
  road(hz, 'arcade', '_autoShift');
  road(hz, 'arcade', '_assistShift');
}
road(60, 'arcade', 'pilot', 0.1);

function brakeChannel(hz, wheel, enabled) {
  const bike = {
    ...specs, brakes: { ...specs.brakes, [wheel]: { ...specs.brakes[wheel], abs: enabled } },
  };
  const engine = new EngineSim(bike);
  const ground = new TestGround({ surface: 'mud' });
  const p = new BikePhysics({ geometry, specs: bike, engine, ground, assist: 'sim' });
  p.respawn({ x: 0 }, { speed: 60 / 3.6, gear: 0 });
  for (let frame = 0; frame < hz / 2; frame++) p.step(1 / hz);
  p.input[wheel + 'Brake'] = 1;
  let locked = 0, slip = 0;
  for (let frame = 0; frame < hz * 1.5; frame++) {
    p.step(1 / hz);
    assert.ok(!p.crashed && p.front.contact && p.rear.contact);
    if (p[wheel].locked && p.forwardSpeed > 2) locked++;
    slip = Math.min(slip, p[wheel].kappa);
  }
  if (enabled) {
    assert.equal(locked, 0);
    range(slip, -0.25, -0.05, wheel + ' ABS braking slip');
  } else assert.ok(locked > hz);
}
for (const hz of rates) {
  for (const wheel of ['front', 'rear']) {
    brakeChannel(hz, wheel, true);
    brakeChannel(hz, wheel, false);
  }
}

// Exercise the demo's actual throttle controller on a straight, level trail.
for (const hz of rates) {
  const engine = new EngineSim(specs);
  const p = new BikePhysics({ geometry, specs, engine, ground: new TestGround(), assist: 'arcade' });
  const trail = { nearest: x => ({ s: x }), sample: x => ({ x, z: 0 }), at: () => 0 };
  const pilot = new Autopilot({ trail, features: [] }, p);
  const gears = [];
  for (let frame = 0; frame < 20 * hz; frame++) {
    pilot.update(1 / hz);
    p.step(1 / hz);
    assert.ok(!p.crashed);
    if (gears.at(-1) !== p.gear) gears.push(p.gear);
  }
  assert.deepEqual(gears, [0, 1, 2, 3]);
  range(p.forwardSpeed, 14.5, 16.5, 'trail cruise m/s');
}
