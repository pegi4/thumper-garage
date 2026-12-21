import assert from 'node:assert/strict';
import { fz6 as specs } from '../src/data/fz6.js';
import { makeLayout } from '../src/bikes/fz6/layout.js';
import { pilotAutoshift } from '../src/sim/autoshift.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, TestGround } from '../src/sim/physics.js';
import { RideMode } from '../src/sim/ride.js';
import { RollingRoad } from '../src/ui/dyno.js';

const l = makeLayout();
const geometry = {
  ...l, frontWheelRadius: l.rF, rearWheelRadius: l.rR, wheelbase: l.WB,
  seat: { x: 0.444, y: l.seatH, z: 0 }, footpeg: l.peg, swingarmPivot: l.pivot,
};
function range(value, lo, hi, name) {
  assert.ok(value >= lo && value <= hi, name + ' = ' + value);
}
function gearing(machine) {
  const ratios = [37 / 13, 37 / 19, 28 / 18, 32 / 24, 25 / 21, 26 / 24];
  const tr = machine.tr || machine.p;
  assert.deepEqual(tr.ratios, ratios);
  assert.deepEqual(tr.sprockets, [16, 46]);
  assert.equal(tr.primary, 86 / 44);
  assert.equal(tr.gears, 6);
  ratios.forEach((g, i) => range(Math.abs(machine.ratioFor(i + 1) - 86 / 44 * 46 / 16 * g), 0, 1e-10, 'reduction'));
}
for (const geo of [geometry, undefined]) {
  const d = new RollingRoad(specs, geo);
  gearing(d);
  range(d.p.rF, 0.2999, 0.2999, 'front radius');
  range(d.p.rR, 0.3149, 0.3149, 'rear radius');
  range(d.kmhAt(14000, 6), 272, 274, 'sixth gear at redline');
  assert.match(d.p.shiftPattern, /^1-N-2-3-4-5-6/);
  d.setLoad('solo');
  assert.equal(d.mass, 207);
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
  range(engine.rpm, 1250, 1350, 'idle');
  return caught;
}
function lever(t) {
  return Math.max(0, 1 - Math.max(0, t - 0.3) * 0.85);
}
function workshop(hz, load = 'rider') {
  const e = new EngineSim(specs);
  const d = new RollingRoad(specs, geometry);
  gearing(d);
  assert.equal(d.mass, 287);
  d.setLoad(load);
  assert.equal(d.mass, load === 'twoup' ? 367 : 287);
  const step = (throttle = 0, clutch = 0, brake = 0) => d.step(1 / hz, e, { throttle, lever: clutch, brake });
  const caught = start(e, step, hz);
  assert.equal(e.p.cdi.kind, 'Digital TCI');
  assert.equal(e.torqueAt(10000), 63.1);
  range(e.torqueAt(12000) * Math.PI * 0.4, 71.99, 72.01, 'kW');
  let peak = 0;
  for (let frame = 0; frame < 4 * hz; frame++) {
    step(1);
    peak = Math.max(peak, e.rpm);
  }
  assert.ok(e.cuts > 20 && e.limiterActive);
  for (let frame = 0; frame < 18 * hz; frame++) step();
  range(e.rpm, 1250, 1350, 'idle return');
  assert.equal(d.shiftDown({ lever: 1 }).to, 1);
  let t100;
  for (let frame = 0; frame < 55 * hz; frame++) {
    const t = frame / hz;
    step(t < 0.3 ? 0.28 : 1, lever(t));
    assert.ok(e.running);
    if (d.kmh >= 100) t100 ??= t + 1 / hz;
    if (d.locked && d.gear < 6 && e.rpm >= 12000) d.shiftUp({ throttle: 1, rpm: e.rpm });
  }
  assert.deepEqual(d.shiftLog.map(s => s.to), [1, 2, 3, 4, 5, 6]);
  for (const shift of d.shiftLog.slice(1)) assert.ok(shift.locked && shift.rpmAfter < shift.rpmBefore);
  assert.equal(d.select(3, { rpm: e.rpm }).reason, 'overrev');
  const top = d.kmh;
  for (let frame = 0; frame < 2 * hz; frame++) step();
  const coast = d.kmh;
  let frames = 0;
  while (d.kmh > 1 && frames < 16 * hz) {
    step(0, 1, 1);
    frames++;
  }
  assert.ok(e.running && d.kmh <= 1);
  range(peak, 14150, 14400, 'neutral limiter');
  range(t100, 4, 6, 'dyno 0–100 km/h');
  range(top, 232, 238, 'dyno km/h');
  assert.ok(top - coast > 15);
  range(frames / hz, 8, 10, 'dyno stop');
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
    if (method === 'manual') {
      if (p.locked && p.gear < 6 && e.rpm > 12300) p.shiftUp();
    } else if (method === 'pilot') {
      if (p.grounded && p._shiftT <= 0) pilotAutoshift(p, p.forwardSpeed);
    } else ride[method](1 / hz);
  };
  gearing(p);
  if (grade) p.input.frontBrake = p.input.rearBrake = 1;
  start(e, step, hz);
  assert.ok(Math.abs(p.forwardSpeed) < 0.1);
  assert.equal(p.c.bikeMass, 207);
  assert.equal(p.c.maxLock, l.lockDeg * Math.PI / 180);
  assert.equal(specs.brakes.front.discs, 2);
  assert.equal(specs.brakes.front.disc_mm, 298);
  assert.ok(!p.c.frontAbs && !p.c.rearAbs);
  if (assist === 'sim') assert.equal(p.P.tcSlip, Infinity);
  p.input.frontBrake = p.input.rearBrake = 0;
  p.setGear(1);
  const gears = [1];
  let t50, t100, slip = 0;
  for (let frame = 0; frame < 50 * hz; frame++) {
    const t = frame / hz;
    p.input.throttle = assist === 'sim' ? Math.min(1, 0.16 + Math.max(0, t - 1.25) * 0.5) : 1;
    p.input.clutch = assist === 'sim' ? Math.max(lever(t), 0.62 - Math.max(0, t - 1.25) * 0.5) : 0;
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
  assert.deepEqual(gears, grade ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6]);
  if (!grade) {
    range(p.rear.kappa, 0.025, 0.035, 'top speed slip');
    const air = 0.5 * p.c.rhoAir * p.c.cdA * (1 - 0.13 * p.tuck) * p.forwardSpeed ** 2;
    const rolling = p.c.mass * 9.81 * 0.017;
    const drive = e.torque * p.G * p.tr.efficiency / p.rear.r;
    range(Math.abs(air + rolling - drive), 0, 3, 'steady force residual (N)');
  }
  assert.ok(p.locked && !e.limiterActive);
  range(t50, 2, 4, 'road 0–50 km/h');
  range(t100, 4, 6, 'road 0–100 km/h');
  range(top, grade ? 205 : 232, grade ? 212 : 235, 'road km/h');
  range(slip, 0.02, 0.16, 'peak acceleration slip');
  p.input.throttle = 0;
  p.input.frontBrake = 0.52; p.input.rearBrake = 0.12;
  p.input.clutch = assist === 'sim' ? 1 : 0;
  let frames = 0, lock = 0;
  while (p.forwardSpeed * 3.6 > 1 && frames < 16 * hz) {
    step();
    frames++;
    if (p.forwardSpeed > 2 && (p.front.locked || p.rear.locked)) lock++;
  }
  assert.ok(e.running && !p.crashed && p.forwardSpeed * 3.6 <= 1);
  assert.equal(lock, 0);
  range(frames / hz, grade ? 6 : 7, 9.5, 'road stop');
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


function sparks(hz) {
  const e = new EngineSim(specs);
  e.running = true;
  e.rpm = 12000;
  e.omega = e.rpm * Math.PI / 30;
  assert.equal(e.cycleAngle, 4 * Math.PI);
  // Start just before #1. Constant load cancels the entire engine's torque.
  e.crankAngle = -0.01;
  const order = [];
  for (let i = 0; i < 480; i++) {
    e.step(1 / 480, { throttle: 1, loadTorque: 57.3 });
    if (e.fired) order.push(e.lastCylinder);
  }
  assert.equal(order.length, 400);
  assert.deepEqual(order, Array(100).fill([1, 2, 4, 3]).flat());
  range(e.revRpm, 11999.99, 12000.01, 'pickup rpm');
  for (let i = 0; i < hz; i++) e.step(1 / hz, { throttle: 1 });
  const f = e.fires, c = e.cuts, angle = e.crankAngle;
  for (let i = 0; i < 3 * hz; i++) {
    const fires = e.fires;
    assert.equal(e.step(1 / hz, { throttle: 1 }).fired, e.fires > fires);
    range(e.rpm, 13900, 14400, 'neutral bounce');
  }
  const total = e.fires - f + e.cuts - c;
  assert.equal(total, Math.floor(e.crankAngle / Math.PI) - Math.floor(angle / Math.PI));
  range(total / 3, 465, 478, 'spark opportunities per second');
  range((e.cuts - c) / total, 0.65, 0.75, 'cut share');
  console.log('Free rev', hz, { fires: e.fires - f, cuts: e.cuts - c });
  e.stop();
  for (let i = 0; i < 3 * hz; i++) e.step(1 / hz);
  range(Math.abs(e.rpm), 0, 1, 'shutdown rpm');
}

const rates = [30, 60, 120];
for (const hz of rates) sparks(hz);
const times = rates.map(hz => workshop(hz));
assert.ok(workshop(60, 'twoup') > times[1] + 0.5);
for (const [assist, method] of [['sim', 'manual'], ['arcade', '_autoShift'], ['sport', 'pilot']]) {
  const runs = rates.map(hz => road(hz, assist, method));
  for (const key of ['t100', 'top', 'stop']) {
    const values = runs.map(run => run[key]);
    range(Math.max(...values) - Math.min(...values), 0, 0.1, assist + ' spread ' + key);
  }
}
road(60, 'arcade', 'pilot', 0.1);

// A spinning rear tyre or a slipping clutch alone must never trigger an upshift.
for (const locked of [false, true]) {
  const engine = new EngineSim(specs);
  engine.running = true;
  engine.rpm = 14100;
  const phys = new BikePhysics({ geometry, specs, engine, ground: new TestGround() });
  phys.setGear(1);
  phys._shiftT = 0;
  phys.grounded = true;
  phys.input.throttle = 1;
  phys.locked = locked;
  phys.rear.omega = 14100 * Math.PI / (30 * phys.G);
  phys.forwardSpeed = locked ? 1 : 30;
  pilotAutoshift(phys, phys.forwardSpeed);
  RideMode.prototype._autoShift.call({ phys, engine }, 1 / 60);
  assert.equal(phys.gear, 1);
}

// The trail pilot carries a taller gear at part load. A steady 12 m/s
// should complete exactly one change without oscillation at that road speed.
{
  const shifts = [];
  const pilot = {
    specs, tr: { gears: 6 }, engine: { p: { power_rpm: 12000 } },
    gear: 1, locked: true, rear: { r: l.rR },
    ratioFor(g) { return specs.transmission.ratios[g - 1] * 86 / 44 * 46 / 16; },
    shiftUp() { shifts.push(++this.gear); },
    shiftDown() { shifts.push(--this.gear); },
  };
  pilotAutoshift(pilot, 12);
  assert.deepEqual(shifts, []);
  for (let i = 0; i < 180; i++) pilotAutoshift(pilot, 12, 14);
  assert.deepEqual(shifts, [2]);
  pilotAutoshift(pilot, 8, 8);
  assert.deepEqual(shifts, [2, 1]);
}

// No factory ABS in Sim. Each wheel should lock independently on mud.
for (const wheel of ['front', 'rear']) {
  const engine = new EngineSim(specs);
  const ground = new TestGround({ surface: 'mud' });
  const p = new BikePhysics({ geometry, specs, engine, ground, assist: 'sim' });
  p.respawn({ x: 0 }, { speed: 60 / 3.6, gear: 0 });
  p.input[wheel + 'Brake'] = 1;
  let locked = 0;
  for (let frame = 0; frame < 90; frame++) {
    p.step(1 / 60);
    if (p[wheel].locked && p.forwardSpeed > 2) locked++;
  }
  assert.ok(locked > 60);
}
