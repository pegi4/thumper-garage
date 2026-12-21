// Deterministic CPU-only load validation for the Tomos Automatic A35 ride model.
// Runs only BikePhysics + EngineSim on TestGround: no DOM, browser, GPU or network.
//   node tools/a35-load-test.mjs
// The A3 Bullet's 20% grade figure is a comparison, not an A35 test target.
import { Vector3 } from 'three';
import a35 from '../src/bikes/tomos_a35.js';
import { SPECS } from '../src/data/specs.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, TestGround, SURFACES } from '../src/sim/physics.js';

const BASE = SPECS.tomos_a35;
const { geometry: GEOMETRY } = a35.build({ specs: BASE });
const SEED = 1234;
// Local basis for the three payloads: params.js default rider is 75 kg on Tomos;
// 80 kg and 150 kg gross are comparison loads from earlier A3 documentation.
const HEAVY_RIDER_KG = 150 - BASE.chassis.wet_weight_kg;
const LOADS = [75, 80, HEAVY_RIDER_KG];
const HZ = 60;
const DT = 1 / HZ;
const GRAVITY = 9.81;

const failures = [];
function check(name, ok, detail = '') {
  if (!ok) failures.push({ name, detail });
  return ok;
}

function makeBike({ riderKg = 75, grade = 0, surface = 'asphalt', assist = 'sport' } = {}) {
  const specs = riderKg === 75 && !('riderKg' in BASE) ? BASE : { ...BASE, riderKg };
  const engine = new EngineSim(specs, { seed: SEED });
  const p = new BikePhysics({ geometry: GEOMETRY, specs, engine, ground: new TestGround({ grade, surface }), assist });
  p.reset();
  engine.start();
  return { p, engine, specs };
}

function newStats() {
  return {
    nonFinite: 0, firstNonFinite: '', stalls: 0, crash: false,
    shiftEvents: 0, neutralEvents: 0, maxShiftT: 0, maxKappa: 0, maxGripRatio: 0,
    maxRearKappa: 0, maxRearFx: 0, maxTyreFx: 0, reversing: false,
  };
}

const finiteFields = (p, engine) => [
  ['forwardSpeed', p.forwardSpeed], ['speed', p.speed], ['distance', p.distance], ['time', p.time],
  ['gear', p.gear], ['engagement', p.engagement], ['loadTorque', p.loadTorque],
  ['slipRpm', p.slipRpm], ['clutchSlipRpm', p.clutchSlipRpm],
  ['pos', p.pos.x, p.pos.y, p.pos.z], ['vel', p.vel.x, p.vel.y, p.vel.z],
  ['angles', p.yaw, p.pitch, p.lean, p.yawRate, p.pitchRate, p.leanRate, p.wheelieAngle],
  ['front', p.front.omega, p.front.Fx, p.front.N, p.front.kappa, p.front.domega],
  ['rear', p.rear.omega, p.rear.Fx, p.rear.N, p.rear.kappa, p.rear.domega],
  ['engine', engine.rpm, engine.omega, engine.torque, engine.load, engine.effThrottle],
];

function observe(p, engine, stats, t, prevGear, shifts) {
  for (const ev of engine.takeEvents()) if (ev === 'stalled') stats.stalls++;
  if (p.crashed) stats.crash = true;
  stats.maxShiftT = Math.max(stats.maxShiftT, p._shiftT);
  for (const wheel of p.wheels) {
    stats.maxKappa = Math.max(stats.maxKappa, Math.abs(wheel.kappa));
    stats.maxGripRatio = Math.max(stats.maxGripRatio, Math.abs(wheel.Fx) / Math.max(1, wheel.mu * wheel.N));
  }
  stats.maxRearKappa = Math.max(stats.maxRearKappa, Math.abs(p.rear.kappa));
  stats.maxRearFx = Math.max(stats.maxRearFx, p.rear.Fx);
  stats.maxTyreFx = Math.max(stats.maxTyreFx, p.rear.Fx + p.front.Fx);
  if (p.reversing) stats.reversing = true;
  for (const ev of p.takeEvents()) {
    if (ev.type === 'shift') stats.shiftEvents++;
    if (ev.type === 'neutral') stats.neutralEvents++;
    if (ev.type === 'crash') stats.crash = true;
  }
  for (const [label, ...vals] of finiteFields(p, engine)) {
    for (const v of vals) if (!Number.isFinite(v)) {
      stats.nonFinite++;
      if (!stats.firstNonFinite) stats.firstNonFinite = `${label}: ${v}`;
    }
  }
  if (p.gear !== prevGear) {
    shifts.push({
      t, from: prevGear, to: p.gear, kmh: p.forwardSpeed * 3.6,
      rpm: engine.rpm, throttle: engine.throttle, torque: engine.torque,
    });
    prevGear = p.gear;
  }
  return prevGear;
}

function cleanChecks(label, stats, engine) {
  check(`${label}: finite outputs`, stats.nonFinite === 0, stats.firstNonFinite || `${stats.nonFinite} non-finite values`);
  check(`${label}: no unexpected stall`, stats.stalls === 0 && !engine.stalled && engine.running,
    `stall events=${stats.stalls}, running=${engine.running}`);
  check(`${label}: no limiter cut`, engine.cuts === 0, `cuts=${engine.cuts}`);
  check(`${label}: no artificial shift cut/event`, stats.shiftEvents === 0 && stats.neutralEvents === 0 && stats.maxShiftT === 0,
    `shiftEvents=${stats.shiftEvents}, neutralEvents=${stats.neutralEvents}, max _shiftT=${stats.maxShiftT}`);
  check(`${label}: no crash`, !stats.crash, 'crashed');
}

const seq = (shifts) => shifts.map((s) => `${s.from}->${s.to}`).join(',');
const speedRange = (arr) => [Math.min(...arr), Math.max(...arr)];
const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;

function sustainedFlat(riderKg) {
  const label = `flat ${riderKg} kg`;
  const { p, engine } = makeBike({ riderKg });
  const stats = newStats(), shifts = [];
  let prev = p.gear;
  const tail = [];
  let vmax = 0;
  for (let i = 1; i <= 50 * HZ; i++) {
    Object.assign(p.input, { throttle: 1, frontBrake: 0, rearBrake: 0 });
    p.step(DT);
    const t = i * DT;
    prev = observe(p, engine, stats, t, prev, shifts);
    const v = p.forwardSpeed * 3.6;
    vmax = Math.max(vmax, v);
    if (t > 45) tail.push(v);
  }
  const [tailMin, tailMax] = speedRange(tail);
  const top = avg(tail);
  cleanChecks(label, stats, engine);
  check(`${label}: launch 0->1->2 only`, seq(shifts) === '0->1,1->2', seq(shifts));
  const up = shifts.find((s) => s.from === 1 && s.to === 2);
  check(`${label}: 1->2 engages around 18-20 km/h`, !!up && up.kmh >= 18 && up.kmh <= 20, up ? `${up.kmh.toFixed(2)} km/h` : 'missing');
  check(`${label}: full-throttle 1->2 has no throttle/torque cut`, !!up && up.throttle > 0.999 && up.torque > 0.2,
    up ? `throttle=${up.throttle.toFixed(3)}, torque=${up.torque.toFixed(2)} Nm` : 'missing');
  check(`${label}: steady top speed 44-48 km/h`, top >= 44 && top <= 48, `${top.toFixed(2)} km/h`);
  check(`${label}: steady speed variation < 0.1 km/h`, tailMax - tailMin < 0.1, `${(tailMax - tailMin).toFixed(4)} km/h`);
  console.log(`${label}: top ${top.toFixed(2)} km/h (44-48 expected), last-5s range ${(tailMax - tailMin).toFixed(3)}, vmax ${vmax.toFixed(2)}, rpm ${engine.rpm.toFixed(0)}, gear ${p.gear}, shifts ${seq(shifts)} at ${shifts.map((s) => s.kmh.toFixed(2)).join('/')} km/h, kappa ${stats.maxKappa.toFixed(3)}, finiteErrors ${stats.nonFinite}`);
  return { riderKg, top, tailMin, tailMax, vmax, rpm: engine.rpm, gear: p.gear, maxKappa: stats.maxKappa, shifts };
}

function settleAtIdle(engine) {
  // Match BikePhysics' internal engine timestep before placing the already-running bike.
  for (let i = 0; i < 5 * 480; i++) engine.step(1 / 480);
}

function sustainedUphill(riderKg, grade, { surface = 'asphalt', duration = 30, entryKmh = null, assist = 'sport' } = {}) {
  const entry = entryKmh === null ? '' : `, running engine, entry ${entryKmh} km/h`;
  const preset = assist === 'sport' ? '' : `, ${assist} assist`;
  const label = `grade ${(grade * 100).toFixed(0)}% ${surface} ${riderKg} kg${entry}${preset}`;
  const { p, engine } = makeBike({ riderKg, grade, surface, assist });
  if (entryKmh !== null) {
    settleAtIdle(engine);
    p.respawn({ x: 0, z: 0 }, { speed: entryKmh / 3.6 });
  }
  const xStart = p.pos.x;
  const stats = newStats(), shifts = [];
  let prev = p.gear;
  const tail = [];
  let maxTravel = 0, firstRollback = null;
  const steep = grade > 0.10;
  const gradeForce = p.c.mass * GRAVITY * Math.sin(Math.atan(grade));
  let rollbackWheelSamples = 0, rollbackDriveSamples = 0;
  for (let i = 1; i <= duration * HZ; i++) {
    Object.assign(p.input, { throttle: 1, frontBrake: 0, rearBrake: 0 });
    p.step(DT);
    const t = i * DT;
    prev = observe(p, engine, stats, t, prev, shifts);
    const v = p.forwardSpeed * 3.6;
    maxTravel = Math.max(maxTravel, p.pos.x - xStart);
    if (v < -0.1 && firstRollback === null) firstRollback = t;
    if (steep && v < -2 && p.rear.contact && p.gear === 1 && p.loadTorque > 0.1 &&
      Math.abs(p.rear.kappa) < p.rear.kp) {
      rollbackDriveSamples++;
      if (p.vel.x < 0 && p.rear.omega < 0 && p.rear.Fx > 0 && p.rear.kappa > 0) rollbackWheelSamples++;
    }
    if (t > duration - 3) tail.push(v);
  }
  const tailAvg = avg(tail), [tailMin, tailMax] = speedRange(tail);
  const finalKmh = p.forwardSpeed * 3.6;
  const displacement = p.pos.x - xStart;
  cleanChecks(label, stats, engine);
  check(`${label}: contact force stays within available grip`, stats.maxGripRatio <= 1 + 1e-6,
    `peak |Fx| / (mu N)=${stats.maxGripRatio.toFixed(3)}`);
  check(`${label}: no rider-input reverse activation`, !stats.reversing, 'reversing flag seen');
  if (rollbackDriveSamples > 0) {
    check(`${label}: powered rollback agrees with wheel and travel direction`,
      rollbackWheelSamples === rollbackDriveSamples,
      `signed wheel and force samples ${rollbackWheelSamples}/${rollbackDriveSamples}`);
  }
  if (surface === 'asphalt' && grade <= 0.1 + 1e-9) {
    check(`${label}: climbs at > 10 km/h`, tailAvg > 10, `${tailAvg.toFixed(2)} km/h (last-3s mean)`);
  }
  const rollback = firstRollback === null ? 'none' : `${firstRollback.toFixed(2)} s`;
  console.log(`${label}: final ${finalKmh.toFixed(2)} km/h, last-3s ${tailMin.toFixed(2)}..${tailMax.toFixed(2)} mean ${tailAvg.toFixed(2)}, x ${displacement.toFixed(1)} m (max +${maxTravel.toFixed(1)} m), first rollback ${rollback}, gear ${p.gear}, rpm ${engine.rpm.toFixed(0)}, shifts ${seq(shifts) || 'none'}`);
  console.log(`  rear |kappa| peak ${stats.maxRearKappa.toFixed(3)} (grip peak at ${SURFACES[surface].kp}), max uphill rear Fx ${stats.maxRearFx.toFixed(1)} N, max total tyre Fx ${stats.maxTyreFx.toFixed(1)} N, gravity ${gradeForce.toFixed(1)} N downslope`);
  if (steep) {
    console.log(`  final rear Fx ${p.rear.Fx.toFixed(1)} N of ${(p.rear.mu * p.rear.N).toFixed(1)} N available, front Fx ${p.front.Fx.toFixed(1)} N, rear ${p.rear.omega.toFixed(2)} rad/s, clutch load ${p.loadTorque.toFixed(2)} Nm`);
  }
  return { grade, surface, finalKmh };
}

function firstGearOverrun() {
  const { p, engine } = makeBike({ riderKg: 80 });
  settleAtIdle(engine);
  // Keep the crank at idle, as it would be while coasting, and overrun first
  // gear below the second clutch's 16 km/h engagement threshold.
  p.reset({ position: new Vector3(), speed: 14 / 3.6 });
  const stats = newStats(), shifts = [];
  let prev = p.gear;
  let maxLoad = 0;
  let maxEngagement = 0;
  let overrun = true;
  for (let i = 1; i <= HZ / 2; i++) {
    p.step(DT);
    prev = observe(p, engine, stats, i * DT, prev, shifts);
    const rearKmh = p.rear.omega * p.rear.r * 3.6;
    overrun &&= p.gear === 1 && rearKmh < 16 && p.rpmInGear(1) > engine.rpm;
    maxLoad = Math.max(maxLoad, Math.abs(p.loadTorque));
    maxEngagement = Math.max(maxEngagement, p.engagement);
  }
  cleanChecks('first-gear overrun', stats, engine);
  check('first-gear overrun: roller freewheels with second clutch below threshold',
    overrun && maxLoad < 1e-6 && maxEngagement < 1e-6,
    `overrun=${overrun}, load ${maxLoad.toFixed(4)} Nm, engagement ${maxEngagement.toFixed(4)}`);
  console.log(`first-gear overrun: load ${maxLoad.toFixed(3)} Nm, engagement ${maxEngagement.toFixed(3)}`);
}

function tractionMatrix() {
  console.log('traction check (rider 80 kg, 25 s full throttle):');
  const rows = [];
  for (const grade of [0, 0.10]) {
    for (const surface of ['asphalt', 'gravel', 'grass', 'mud']) {
      const r = sustainedUphill(80, grade, { surface, duration: 25 });
      rows.push(r);
    }
  }
  const flatAsphalt = rows.find((r) => r.grade === 0 && r.surface === 'asphalt');
  const uphillAsphalt = rows.find((r) => r.grade === 0.10 && r.surface === 'asphalt');
  const uphillMud = rows.find((r) => r.grade === 0.10 && r.surface === 'mud');
  check('traction: flat asphalt sustains > 40 km/h', flatAsphalt.finalKmh > 40, `${flatAsphalt.finalKmh.toFixed(2)} km/h`);
  check('traction: uphill asphalt out-climbs mud', uphillAsphalt.finalKmh > uphillMud.finalKmh,
    `asphalt ${uphillAsphalt.finalKmh.toFixed(2)} vs mud ${uphillMud.finalKmh.toFixed(2)} km/h`);
  return rows;
}

function coast(riderKg) {
  const label = `coast ${riderKg} kg`;
  const { p, engine } = makeBike({ riderKg });
  const stats = newStats(), shifts = [];
  let prev = p.gear, speedOff = null;
  for (let i = 1; i <= 50 * HZ; i++) {
    const t = i * DT;
    const thr = t <= 25 ? 1 : 0;
    Object.assign(p.input, { throttle: thr, frontBrake: 0, rearBrake: 0 });
    p.step(DT);
    prev = observe(p, engine, stats, t, prev, shifts);
    if (Math.abs(t - 25) < DT / 2) speedOff = p.forwardSpeed * 3.6;
  }
  cleanChecks(label, stats, engine);
  check(`${label}: 0->1->2->1 only`, seq(shifts) === '0->1,1->2,2->1', seq(shifts));
  const down = shifts.find((s) => s.from === 2 && s.to === 1);
  check(`${label}: 2->1 coasting downshift near 16 km/h`, !!down && down.kmh >= 15.5 && down.kmh <= 16.5,
    down ? `${down.kmh.toFixed(2)} km/h at ${down.t.toFixed(2)} s` : 'missing');
  check(`${label}: decays under closed throttle`, speedOff !== null && p.forwardSpeed * 3.6 < speedOff - 0.5,
    `off ${speedOff?.toFixed(2)} -> final ${(p.forwardSpeed * 3.6).toFixed(2)} km/h`);
  check(`${label}: ends in 1st with clutch disengaged at idle`, p.gear === 1 && p.engagement < 0.02 && Math.abs(engine.rpm - 1900) < 50,
    `gear=${p.gear}, engagement=${p.engagement.toFixed(3)}, rpm=${engine.rpm.toFixed(0)}`);
  console.log(`${label}: throttle off at ${speedOff.toFixed(2)} km/h -> ${(p.forwardSpeed * 3.6).toFixed(2)} km/h, 2->1 ${down ? down.kmh.toFixed(2) : 'missing'} km/h at ${down ? down.t.toFixed(2) : '?'} s, final gear ${p.gear}, rpm ${engine.rpm.toFixed(0)}, engagement ${p.engagement.toFixed(3)}, shifts ${seq(shifts)}`);
  return { riderKg, speedOff, finalKmh: p.forwardSpeed * 3.6, downKmh: down?.kmh, downT: down?.t, rpm: engine.rpm };
}

function brakeAndReaccel(riderKg) {
  const label = `brake/reaccel ${riderKg} kg`;
  const { p, engine } = makeBike({ riderKg });
  const stats = newStats(), shifts = [];
  let prev = p.gear;
  const brakeStartT = 25;
  let brakeStartDist = 0, stopT = null, stopDist = null;
  let vAt35 = null;
  for (let i = 1; i <= 43 * HZ; i++) {
    const t = i * DT;
    const braking = t > 25 && t <= 35;
    Object.assign(p.input, {
      throttle: braking ? 0 : 1, frontBrake: braking ? 1 : 0, rearBrake: braking ? 1 : 0,
    });
    p.step(DT);
    prev = observe(p, engine, stats, t, prev, shifts);
    if (Math.abs(t - brakeStartT) < DT / 2) brakeStartDist = p.distance;
    if (braking && stopT === null && Math.abs(p.forwardSpeed * 3.6) < 0.2) {
      stopT = t; stopDist = p.distance;
    }
    if (Math.abs(t - 35) < DT / 2) vAt35 = p.forwardSpeed * 3.6;
  }
  cleanChecks(label, stats, engine);
  check(`${label}: shift order 0->1,1->2,2->1,1->2`, seq(shifts) === '0->1,1->2,2->1,1->2', seq(shifts));
  const brakeDown = shifts.find((s) => s.t > 25 && s.t < 35 && s.from === 2 && s.to === 1);
  check(`${label}: braking 2->1 occurs in 14-17 km/h`, !!brakeDown && brakeDown.kmh >= 14 && brakeDown.kmh <= 17,
    brakeDown ? `${brakeDown.kmh.toFixed(2)} km/h at ${brakeDown.t.toFixed(2)} s` : 'missing');
  check(`${label}: stops and stays stopped under both brakes`, vAt35 !== null && Math.abs(vAt35) < 0.1,
    `speed at 35 s=${vAt35?.toFixed(3)} km/h`);
  check(`${label}: no reverse engagement`, !stats.reversing, 'reversing flag seen');
  check(`${label}: stop within 5 s`, stopT !== null && stopT - brakeStartT <= 5,
    stopT ? `${(stopT - brakeStartT).toFixed(2)} s` : 'did not stop');
  const reaccelUp = shifts.find((s) => s.t > 35 && s.from === 1 && s.to === 2);
  check(`${label}: reaccelerates 1->2 around 18-20 km/h`, !!reaccelUp && reaccelUp.kmh >= 18 && reaccelUp.kmh <= 20,
    reaccelUp ? `${reaccelUp.kmh.toFixed(2)} km/h` : 'missing');
  check(`${label}: full-throttle reaccel shift has no cut`, !!reaccelUp && reaccelUp.throttle > 0.999 && reaccelUp.torque > 0.2,
    reaccelUp ? `throttle=${reaccelUp.throttle.toFixed(3)}, torque=${reaccelUp.torque.toFixed(2)} Nm` : 'missing');
  check(`${label}: ends driving in 2nd`, p.gear === 2 && p.forwardSpeed * 3.6 > 25,
    `gear=${p.gear}, speed=${(p.forwardSpeed * 3.6).toFixed(2)} km/h`);
  const brakeDist = stopDist !== null && brakeStartDist ? stopDist - brakeStartDist : null;
  console.log(`${label}: 2->1 on brake ${brakeDown ? brakeDown.kmh.toFixed(2) : 'missing'} km/h, stop ${stopT ? (stopT - brakeStartT).toFixed(2) : '?'} s / ${brakeDist ? brakeDist.toFixed(1) : '?'} m, speed at 35 s ${vAt35?.toFixed(3)}, reaccel 1->2 ${reaccelUp ? reaccelUp.kmh.toFixed(2) : 'missing'} km/h, final ${(p.forwardSpeed * 3.6).toFixed(2)} km/h gear ${p.gear}, shifts ${seq(shifts)}`);
  return { riderKg, brakeDownKmh: brakeDown?.kmh, stopTime: stopT && stopT - brakeStartT, brakeDist, reaccelKmh: reaccelUp?.kmh, finalKmh: p.forwardSpeed * 3.6 };
}

function hysteresis(riderKg) {
  const label = `hysteresis ${riderKg} kg`;
  const { p, engine } = makeBike({ riderKg });
  const stats = newStats(), shifts = [];
  let prev = p.gear;
  const hold = (target) => {
    const v = p.forwardSpeed * 3.6, err = target - v;
    const thr = Math.max(0, Math.min(1, 0.02 + err * 0.25));
    const br = Math.max(0, Math.min(0.4, (v - target - 0.3) * 0.15));
    Object.assign(p.input, { throttle: thr, frontBrake: br, rearBrake: br });
  };
  const hold1 = [], hold2 = [];
  let firstGearHeld = true, secondGearHeld = true;
  for (let i = 1; i <= 61 * HZ; i++) {
    const t = i * DT;
    if (t <= 25) Object.assign(p.input, { throttle: 1, frontBrake: 0, rearBrake: 0 });
    else if (t <= 37) {
      const v = p.forwardSpeed * 3.6;
      if (v > 17.8) Object.assign(p.input, { throttle: 0, frontBrake: 0.10, rearBrake: 0.10 });
      else hold(17.5);
    } else if (t <= 43) hold(17.5);
    else if (t <= 44) Object.assign(p.input, { throttle: 0, frontBrake: 0.15, rearBrake: 0.15 });
    else if (t <= 50) hold(17.5);
    else if (t <= 54) Object.assign(p.input, { throttle: 1, frontBrake: 0, rearBrake: 0 });
    else hold(17.5);
    p.step(DT);
    prev = observe(p, engine, stats, t, prev, shifts);
    if (t > 46 && t <= 50) {
      firstGearHeld &&= p.gear === 1;
      hold1.push(p.forwardSpeed * 3.6);
    }
    if (t > 57 && t <= 61) {
      secondGearHeld &&= p.gear === 2;
      hold2.push(p.forwardSpeed * 3.6);
    }
  }
  cleanChecks(label, stats, engine);
  check(`${label}: exactly 0->1->2->1->2`, seq(shifts) === '0->1,1->2,2->1,1->2', seq(shifts));
  const down = shifts.find((s) => s.from === 2 && s.to === 1);
  const up = shifts.find((s) => s.t > 50 && s.from === 1 && s.to === 2);
  check(`${label}: 2->1 while slowing through 16 km/h`, !!down && down.kmh >= 15.5 && down.kmh <= 16.5,
    down ? `${down.kmh.toFixed(2)} km/h` : 'missing');
  check(`${label}: stays in 2nd above 16 km/h`, !!down && down.t > 37, `downshift at ${down?.t.toFixed(2)} s`);
  check(`${label}: 1->2 on reacceleration around 18-20 km/h`, !!up && up.kmh >= 18 && up.kmh <= 20,
    up ? `${up.kmh.toFixed(2)} km/h` : 'missing');
  check(`${label}: full-throttle reacceleration shift has no cut`, !!up && up.throttle > 0.999 && up.torque > 0.2,
    up ? `throttle=${up.throttle.toFixed(3)}, torque=${up.torque.toFixed(2)} Nm` : 'missing');
  const [h1min, h1max] = speedRange(hold1), [h2min, h2max] = speedRange(hold2);
  check(`${label}: no chatter/speed hold in 1st stays 1st at ~17 km/h`, firstGearHeld && h1min > 16 && h1max < 19 && h1max - h1min < 0.3,
    `1st-hold ${h1min.toFixed(2)}..${h1max.toFixed(2)} km/h`);
  check(`${label}: hysteresis holds 2nd at ~17 km/h`, secondGearHeld && h2min > 16 && h2max < 19 && h2max - h2min < 0.3,
    `2nd-hold ${h2min.toFixed(2)}..${h2max.toFixed(2)} km/h`);
  console.log(`${label}: downshift ${down ? down.kmh.toFixed(2) : 'missing'} km/h at ${down ? down.t.toFixed(2) : '?'} s; 1st hold ${h1min.toFixed(2)}..${h1max.toFixed(2)}; upshift ${up ? up.kmh.toFixed(2) : 'missing'} km/h at ${up ? up.t.toFixed(2) : '?'} s; 2nd hold ${h2min.toFixed(2)}..${h2max.toFixed(2)}; shifts ${seq(shifts)}`);
  return { riderKg, downKmh: down?.kmh, upKmh: up?.kmh, hold1: [h1min, h1max], hold2: [h2min, h2max] };
}

function timestepInvariance() {
  const timeline = (hz, grade) => {
    const { p, engine } = makeBike({ riderKg: 75, grade });
    const stats = newStats(), shifts = [];
    let prev = p.gear;
    const dt = 1 / hz;
    const marks = [25, 45, 53, 60];
    const checkpoints = {};
    let mi = 0;
    for (let i = 1; i <= 60 * hz; i++) {
      const tPrev = (i - 1) * dt;
      if (tPrev < 25) Object.assign(p.input, { throttle: 1, frontBrake: 0, rearBrake: 0 });
      else if (tPrev < 45) Object.assign(p.input, { throttle: 0, frontBrake: 0, rearBrake: 0 });
      else if (tPrev < 53) Object.assign(p.input, { throttle: 1, frontBrake: 0, rearBrake: 0 });
      else Object.assign(p.input, { throttle: 0, frontBrake: 1, rearBrake: 1 });
      p.step(dt);
      const t = i * dt;
      prev = observe(p, engine, stats, t, prev, shifts);
      if (mi < marks.length && Math.abs(t - marks[mi]) < 1e-9) {
        checkpoints[marks[mi]] = {
          kmh: p.forwardSpeed * 3.6, gear: p.gear, rpm: engine.rpm, distance: p.distance, x: p.pos.x,
        };
        mi++;
      }
    }
    cleanChecks(`invariance ${(grade * 100).toFixed(0)}% grade ${hz} Hz`, stats, engine);
    return { hz, grade, checkpoints, shifts };
  };
  for (const grade of [0, 0.10]) {
    const runs = [30, 60, 120].map((hz) => timeline(hz, grade));
    const ref = runs.find((r) => r.hz === 60);
    for (const r of runs) {
      const diffs = [];
      for (const mark of [25, 45, 53, 60]) {
        const a = ref.checkpoints[mark], b = r.checkpoints[mark];
        for (const k of ['kmh', 'gear', 'rpm', 'distance', 'x']) diffs.push(Math.abs(a[k] - b[k]));
      }
      const maxStateDelta = Math.max(...diffs);
      check(`invariance ${(grade * 100).toFixed(0)}% ${r.hz} Hz: checkpoint state matches 60 Hz`,
        maxStateDelta < 1e-6, `max delta=${maxStateDelta}`);
      const aSeq = ref.shifts.map((s) => `${s.from}->${s.to}`).join(',');
      const bSeq = r.shifts.map((s) => `${s.from}->${s.to}`).join(',');
      check(`invariance ${(grade * 100).toFixed(0)}% ${r.hz} Hz: same gear sequence`, aSeq === bSeq, `${bSeq} vs ${aSeq}`);
      if (aSeq === bSeq && ref.shifts.length === r.shifts.length) {
        let maxT = 0, maxV = 0;
        for (let i = 0; i < ref.shifts.length; i++) {
          maxT = Math.max(maxT, Math.abs(ref.shifts[i].t - r.shifts[i].t));
          maxV = Math.max(maxV, Math.abs(ref.shifts[i].kmh - r.shifts[i].kmh));
        }
        check(`invariance ${(grade * 100).toFixed(0)}% ${r.hz} Hz: shifts within one frame and 0.5 km/h`,
          maxT <= 1 / 30 + 1e-6 && maxV <= 0.5, `max time delta=${maxT.toFixed(4)} s, max speed delta=${maxV.toFixed(3)} km/h`);
      }
    }
    const r30 = runs[0], r120 = runs[2];
    const sh30 = r30.shifts.map((s) => s.kmh.toFixed(2)).join('/');
    const sh120 = r120.shifts.map((s) => s.kmh.toFixed(2)).join('/');
    const cp = ref.checkpoints;
    console.log(`timestep invariance ${(grade * 100).toFixed(0)}% grade: 30/60/120 Hz checkpoints identical (<1e-6); cp25 ${cp[25].kmh.toFixed(3)} km/h, cp45 ${cp[45].kmh.toFixed(3)}, cp53 ${cp[53].kmh.toFixed(3)}, cp60 ${cp[60].kmh.toFixed(4)}; shift speeds 30 Hz [${sh30}] 120 Hz [${sh120}]`);
  }
}

console.log('Tomos Automatic A35 load tests (sport assist, TestGround, deterministic seed 1234)');
console.log(`Loads: 75 kg default, 80 kg US A3 comparison, ${HEAVY_RIDER_KG} kg for the 150 kg Dutch A3 gross comparison`);
console.log('\n-- sustained flat --');
for (const load of LOADS) sustainedFlat(load);
console.log('\n-- 10% uphill baseline (kick-start on grade) --');
for (const load of LOADS) sustainedUphill(load, 0.10);
console.log('\n-- 15% and 20% steep-grade diagnostics (kick-start on grade) --');
for (const load of LOADS) {
  for (const grade of [0.15, 0.20]) sustainedUphill(load, grade);
}
console.log('\n-- 20% comparison with engine already running (80 kg, 30 s) --');
for (const entryKmh of [0, 14, 30]) sustainedUphill(80, 0.20, { entryKmh });
sustainedUphill(80, 0.20, { entryKmh: 0, assist: 'sim' });
console.log('\n-- traction matrix --');
tractionMatrix();
console.log('\n-- closed-throttle coasting --');
for (const load of LOADS) coast(load);
firstGearOverrun();
console.log('\n-- braking from drive through 2->1, then reacceleration --');
for (const load of LOADS) brakeAndReaccel(load);
console.log('\n-- reacceleration around 16/19 km/h hysteresis --');
for (const load of LOADS) hysteresis(load);
console.log('\n-- fixed timestep invariance (30/60/120 Hz game frames) --');
timestepInvariance();

console.log(`\nSummary: ${failures.length} failed check(s)`);
if (failures.length) {
  for (const f of failures) console.log(`FAIL ${f.name}: ${f.detail}`);
  console.log('Reproduce with: node tools/a35-load-test.mjs');
  process.exitCode = 1;
} else {
  console.log('All load checks passed.');
}
