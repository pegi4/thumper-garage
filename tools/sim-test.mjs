// Headless ride-physics test (no DOM): runs EngineSim + BikePhysics on flat
// ground and slopes for each bike's geometry and prints performance numbers.
//   node tools/sim-test.mjs [bikeId ...]
// Compare with real-world figures for a 650 single:
//   0–100 km/h ≈ 5–7 s, top speed ≈ 150–170 km/h.
import * as THREE from 'three';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, TestGround } from '../src/sim/physics.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';

let specsFor = () => null;
try { ({ specsFor } = await import('../src/data/specs.js')); } catch { console.log('(src/data/specs.js not available — using built-in fallbacks)'); }

const argv = process.argv.slice(2);
const ASSIST = (argv.find((a) => a.startsWith('--assist=')) || '--assist=arcade').split('=')[1];
const ids = argv.filter((a) => !a.startsWith('--')).length ? argv.filter((a) => !a.startsWith('--')) : ['xr650r', 'xr650l', 'xt600', 'dr650se', 'nx650'];
const failures = [];
const expect = (id, name, ok, detail) => { if (!ok) failures.push(`${id}: ${name} ${detail}`); };
const DT = 1 / 120;
const kmh = (v) => v * 3.6;
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '—');
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '—');

function makeBike(id, ground) {
  const specs = specsFor(id) || { id };
  if (!specs.id) specs.id = id;
  const model = buildPlaceholder({ id, specs });
  const engine = new EngineSim(specs, { seed: 7 });
  const phys = new BikePhysics({ geometry: model.geometry, specs, engine, ground });
  phys.setAssist?.(ASSIST);
  phys.reset(new THREE.Vector3(0, 0, 0), 0);
  return { specs, model, engine, phys };
}

function startEngine(b) {
  b.engine.start();
  for (let i = 0; i < 400 && !b.engine.running; i++) b.phys.step(DT);
  for (let i = 0; i < 120; i++) b.phys.step(DT); // settle
}

/** Full-throttle acceleration run with shifts at the redline. */
function dragRun(b, { maxT = 70, shiftRpm, lean = 0.0 } = {}) {
  const p = b.phys, e = b.engine;
  startEngine(b);
  // manual-clutch launch like a magazine test: hold ~4500 rpm, feed the clutch in over ~0.7 s
  p.autoClutch = false;
  p.input.clutch = 1;
  p.setGear(1);
  for (let i = 0; i < 240 && e.rpm < 5000; i++) { p.input.throttle = 0.6; p.step(DT); }
  const out = { t100: NaN, t60: NaN, t400m: NaN, v400: NaN, top: 0, gearTop: [], maxWheelie: 0 };
  shiftRpm ??= e.redlineRpm - 100;
  let t = 0, prevV = 0, stuck = 0;
  const x0 = p.pos.x;
  for (; t < maxT; t += DT) {
    // launch: feed throttle in, keep the front down like a racer would
    p.input.throttle = 1;
    p.input.clutch = Math.max(0, 1 - t / 0.5);
    // keep the front skimming the ground (a racer's launch)
    p.input.pitch = p.wheelieAngle > 0.05 ? -1 : 0;
    if (p.wheelieAngle > 0.05) p.input.throttle = THREE.MathUtils.clamp(1 - (p.wheelieAngle - 0.05) * 6, 0.4, 1);
    p.step(DT);
    const v = kmh(p.forwardSpeed);
    out.maxWheelie = Math.max(out.maxWheelie, p.wheelieAngle);
    if (isNaN(out.t60) && v >= 60) out.t60 = t;
    if (isNaN(out.t100) && v >= 100) out.t100 = t;
    if (isNaN(out.t400m) && p.pos.x - x0 >= 400) { out.t400m = t; out.v400 = v; }
    out.top = Math.max(out.top, v);
    out.gearTop[p.gear] = Math.max(out.gearTop[p.gear] || 0, v);
    if (e.rpm > shiftRpm && p.gear < p.tr.gears && p.clutchSlipRpm < 60 && p.rear.kappa < 0.15 && p.input.clutch === 0 && !(p._shiftT > 0)) p.shiftUp();
    if (Math.abs(v - prevV) < 0.0005 && t > 20) { if (++stuck > 240) break; } else stuck = 0;
    prevV = v;
    if (p.crashed) { out.crash = p.crashReason; break; }
  }
  out.endRpm = e.rpm; out.endGear = p.gear;
  return out;
}

function theoreticalTop(b) {
  const { primary, ratios, final } = b.phys.tr;
  const r = b.phys.rear.r;
  return ratios.map((g) => kmh(((b.engine.limiterRpm / (primary * g * final)) * 2 * Math.PI * r) / 60));
}

function brakeTest(b, v0kmh = 100, { front = 1, rear = 0.6 } = {}) {
  const p = b.phys;
  p.reset(new THREE.Vector3(0, 0, 0), 0, { speed: v0kmh / 3.6 });
  p.setGear(0);
  for (let i = 0; i < 30; i++) p.step(DT); // settle suspension at speed
  const x0 = p.pos.x; let t = 0; let minPitch = 0; let rearLockT = 0; let frontLock = 0;
  for (; t < 15 && p.forwardSpeed > 0.1; t += DT) {
    const ramp = Math.min(1, t / 0.25);
    p.input.throttle = 0;
    p.input.frontBrake = front * ramp; p.input.rearBrake = rear * ramp;
    p.step(DT);
    minPitch = Math.min(minPitch, p.wheelieAngle);
    if (p.rear.locked) rearLockT += DT;
    if (p.front.locked) frontLock += DT;
    if (p.crashed) break;
  }
  return { dist: p.pos.x - x0, time: t, decelG: (v0kmh / 3.6) / t / 9.81, stoppie: -minPitch, rearLockT, frontLock, crash: p.crashed ? p.crashReason : '' };
}

function wheelieTest(b, { gear = 1, v0 = 12, pitch = 1, surface = 'dirt', clutchPop = false } = {}) {
  b.phys.ground.surf = surface;
  const p = b.phys, e = b.engine;
  startEngine(b);
  p.setGear(gear);
  // roll at v0 km/h in gear
  for (let t = 0; t < 8 && kmh(p.forwardSpeed) < v0; t += DT) { p.input.throttle = 0.3; p.step(DT); }
  let maxW = 0, t = 0, tAbove10 = 0;
  for (; t < 2.5; t += DT) {
    p.input.throttle = 1; p.input.pitch = pitch;
    if (clutchPop) { p.input.clutch = t < 0.35 ? 1 : 0; }
    p.step(DT);
    maxW = Math.max(maxW, p.wheelieAngle);
    if (p.wheelieAngle > THREE.MathUtils.degToRad(10)) tAbove10 += DT;
    if (p.crashed) break;
  }
  p.input.pitch = 0; p.input.clutch = 0;
  return { maxDeg: THREE.MathUtils.radToDeg(maxW), tAbove10, crash: p.crashed ? p.crashReason : '', rpm: e.rpm };
}

function slopeTest(b, grade) {
  const p = b.phys, e = b.engine;
  startEngine(b);
  p.autoClutch = true;
  p.setGear(1);
  let t = 0, stalled = false;
  for (; t < 6; t += DT) { p.input.throttle = Math.min(0.6, t); p.step(DT); if (!e.running) { stalled = true; break; } }
  const vUp = kmh(p.forwardSpeed);
  // hold on the slope with the brake, then roll back down in neutral, then engine braking test downhill
  return { vUp, stalled };
}

function hillEngineBrake(b, grade) {
  // downhill at 40 km/h in 2nd, throttle closed → does engine braking hold the speed?
  const p = b.phys;
  startEngine(b);
  p.reset(new THREE.Vector3(0, 0, 0), Math.PI, { speed: 40 / 3.6 }); // facing −X = downhill
  p.setGear(2);
  p.input.throttle = 0;
  // bring engine up to road speed via the clutch
  for (let t = 0; t < 6; t += DT) p.step(DT);
  return { v: kmh(p.forwardSpeed), rpm: b.engine.rpm, running: b.engine.running };
}

function stallTest(b) {
  const p = b.phys, e = b.engine;
  startEngine(b);
  p.autoClutch = false;
  p.input.clutch = 1;
  p.setGear(1);
  for (let t = 0; t < 0.3; t += DT) p.step(DT);
  // dump the clutch at idle
  p.input.clutch = 0; p.input.throttle = 0;
  let t = 0;
  for (; t < 2 && e.running; t += DT) p.step(DT);
  const dumped = !e.running;
  // auto clutch: same thing, should not stall
  const b2 = makeBike(b.specs.id, new TestGround());
  startEngine(b2);
  b2.phys.autoClutch = true; b2.phys.setGear(1);
  for (let t2 = 0; t2 < 2; t2 += DT) b2.phys.step(DT);
  return { dumpStalls: dumped, stallTime: t, autoClutchRuns: b2.engine.running, autoCreep: kmh(b2.phys.forwardSpeed) };
}

function turnTest(b, vk = 40, lean = 0.5) {
  const p = b.phys;
  startEngine(b);
  p.reset(new THREE.Vector3(0, 0, 0), 0, { speed: vk / 3.6 });
  p.setGear(3);
  let ty = 0;
  for (let t = 0; t < 6; t += DT) {
    // hold speed roughly
    p.input.throttle = THREE.MathUtils.clamp(0.25 + (vk - kmh(p.forwardSpeed)) * 0.08, 0, 1);
    p.input.lean = t > 1 ? lean : 0;
    p.step(DT);
  }
  const v = p.forwardSpeed;
  const R = Math.abs(v / p.yawRate);
  return { leanDeg: THREE.MathUtils.radToDeg(p.lean), radius: R, yawRate: p.yawRate, v: kmh(v), steerDeg: THREE.MathUtils.radToDeg(p.steer), crash: p.crashReason };
}

function jumpTest(b) {
  // ramp: ground with a kicker at x=30..36 rising 1.6 m then a flat drop to 0
  const ground = {
    surf: 'dirt',
    height(x) {
      if (x > 30 && x < 36) return 1.3 * ((x - 30) / 6) ** 2; // concave kicker face, 23° lip
      return 0;
    },
    surface() { return 'dirt'; },
  };
  const bb = makeBike(b.specs.id, ground);
  const p = bb.phys;
  startEngine(bb);
  p.reset(new THREE.Vector3(0, 0, 0), 0, { speed: 45 / 3.6 });
  p.setGear(3);
  let maxH = 0, air = 0, landed = null;
  for (let t = 0; t < 8; t += DT) {
    p.input.throttle = 0.45;
    p.step(DT);
    for (const ev of p.takeEvents()) if (ev.type === 'land') landed = ev;
    maxH = Math.max(maxH, p.pos.y);
    if (!p.grounded) air += DT;
    if (p.crashed) break;
  }
  return { air, landed, crash: p.crashReason, maxH };
}

for (const id of ids) {
  const b = makeBike(id, new TestGround({ surface: 'asphalt' }));
  const s = b.specs;
  const tr = b.phys.tr, e = b.engine.p, c = b.phys.c;
  console.log(`\n══ ${s.name || id} ══  mass ${c.mass.toFixed(0)} kg (bike ${c.bikeMass} + rider ${c.riderMass}), CoG x ${c.cgX.toFixed(2)} / h ${c.cgY.toFixed(2)} m, wb ${c.wheelbase.toFixed(3)}`);
  console.log(`  engine: ${e.cc} cc, peak ${e.peakTorque.toFixed(0)} Nm @ ${e.peakTorqueRpm}, idle ${e.idle}, redline ${e.redline}, limiter ${e.limiter}, I=${e.inertia.toFixed(3)} kg·m², starter ${e.starter}`);
  console.log(`  gearing: primary ${tr.primary}, gears ${tr.ratios.join(' / ')}, final ${tr.sprockets.join('/')} (${tr.final.toFixed(3)})`);
  const theo = theoreticalTop(b);
  const run = dragRun(b);
  console.log(`  0–60 km/h ${f2(run.t60)} s · 0–100 km/h ${f2(run.t100)} s · 400 m ${f2(run.t400m)} s @ ${f1(run.v400)} km/h · top ${f1(run.top)} km/h (spec ${c.topSpeedKmh}) ${run.crash ? 'CRASH ' + run.crash : ''}`);
  expect(id, '0–100 km/h', run.t100 > 4.5 && run.t100 < 8.5, `${f2(run.t100)} s (want 4.5–8.5)`);
  expect(id, 'top speed', run.top > 0.88 * c.topSpeedKmh && run.top < 1.15 * c.topSpeedKmh, `${f1(run.top)} km/h vs spec ${c.topSpeedKmh}`);
  expect(id, 'drag run crash', !run.crash, run.crash || '');
  console.log(`  max speed per gear (sim / at limiter): ${run.gearTop.slice(1).map((v, i) => `${i + 1}: ${f1(v)}/${f1(theo[i])}`).join('  ')}`);
  const br = brakeTest(makeBike(id, new TestGround({ surface: 'asphalt' })));
  const brD = brakeTest(makeBike(id, new TestGround({ surface: 'dirt' })), 60, { front: 0.8, rear: 0.5 });
  console.log(`  braking 100→0 asphalt: ${f1(br.dist)} m in ${f2(br.time)} s (${f2(br.decelG)} g), stoppie ${f1(THREE.MathUtils.radToDeg(br.stoppie))}°, rear locked ${f2(br.rearLockT)} s ${br.crash}`);
  if (ASSIST !== 'sim') expect(id, 'braking 100→0', br.decelG > 0.6 && br.decelG < 1.15 && !br.crash, `${f2(br.decelG)} g ${br.crash}`);
  console.log(`  braking  60→0 dirt   : ${f1(brD.dist)} m in ${f2(brD.time)} s (${f2(brD.decelG)} g), rear locked ${f2(brD.rearLockT)} s, front locked ${f2(brD.frontLock)} s ${brD.crash}`);
  const w1 = wheelieTest(makeBike(id, new TestGround({ surface: 'dirt' })), { gear: 1, v0: 12, pitch: 1 });
  const w0 = wheelieTest(makeBike(id, new TestGround({ surface: 'dirt' })), { gear: 1, v0: 12, pitch: 0 });
  const w2 = wheelieTest(makeBike(id, new TestGround({ surface: 'asphalt' })), { gear: 2, v0: 30, pitch: 1 });
  const wc = wheelieTest(makeBike(id, new TestGround({ surface: 'asphalt' })), { gear: 1, v0: 10, pitch: 1, clutchPop: true });
  console.log(`  wheelie (dirt, 1st, WOT): lean back ${f1(w1.maxDeg)}° ${w1.crash}| seated ${f1(w0.maxDeg)}° | asphalt 2nd lean back ${f1(w2.maxDeg)}° ${w2.crash}| clutch pop 1st ${f1(wc.maxDeg)}° ${wc.crash}`);
  const up = slopeTest(makeBike(id, new TestGround({ grade: 0.25, surface: 'dirt' })), 0.25);
  const dn = hillEngineBrake(makeBike(id, new TestGround({ grade: 0.15, surface: 'dirt' })));
  console.log(`  25% dirt hill start in 1st: ${f1(up.vUp)} km/h after 6 s ${up.stalled ? '(STALLED)' : ''} · 15% downhill closed throttle 2nd: ${f1(dn.v)} km/h @ ${dn.rpm.toFixed(0)} rpm`);
  const st = stallTest(makeBike(id, new TestGround()));
  console.log(`  clutch dump at idle in 1st: ${st.dumpStalls ? `stalls after ${f2(st.stallTime)} s` : 'no stall'} · auto-clutch: ${st.autoClutchRuns ? 'engine keeps running' : 'STALLED'}, creeps to ${f1(st.autoCreep)} km/h`);
  const tn = turnTest(makeBike(id, new TestGround({ surface: 'asphalt' })));
  console.log(`  steady turn @ ${f1(tn.v)} km/h, half lean input: lean ${f1(tn.leanDeg)}°, radius ${f1(tn.radius)} m, bars ${f1(tn.steerDeg)}° ${tn.crash}`);
  const jp = jumpTest(b);
  console.log(`  kicker jump @45 km/h: air ${f2(jp.air)} s, landing impact ${f2(jp.landed?.impact)} m/s, dist ${f1(jp.landed?.dist)} m ${jp.crash}`);
}

console.log(`\n${failures.length ? `FAILED (${failures.length}):\n  ${failures.join('\n  ')}` : 'sim-test: all performance checks pass'} (assist ${ASSIST})`);
process.exit(failures.length ? 1 : 0);
