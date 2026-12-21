// node tools/a35-powertrain-test.mjs [--ride]
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { SPECS } from '../src/data/specs.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, TestGround } from '../src/sim/physics.js';
import { RollingRoad } from '../src/ui/dyno.js';

const specs = SPECS.tomos_a35;
const geometry = {
  wheelbase: 1.08, frontWheelRadius: 0.259, rearWheelRadius: 0.259, rakeDeg: 25,
  trail: 0.076, frontTravel: 0.065, rearTravel: 0.04, massKg: 53, comHeight: 0.44,
  seat: new Vector3(0.235, 0.79, 0), footpeg: new Vector3(0.415, 0.205, 0.157),
  swingarmPivot: new Vector3(0.35, 0.275, 0), grip: new Vector3(0.695, 1.08, 0.31),
};

if (process.argv.includes('--ride')) {
  const { World } = await import('../src/sim/world.js');
  const { Game, resolveTrack, memoryStorage, TrackPilot } = await import('../src/sim/game.js');
  const ground = new World({ seed: 7 }), track = resolveTrack(ground);
  const engine = new EngineSim(specs, { seed: 7 });
  const p = new BikePhysics({ geometry, specs, engine, ground });
  const pilot = new TrackPilot(track, p);
  const game = new Game({ track, bikeId: specs.id, specs, storage: memoryStorage(),
    onRespawn: pose => p.respawn(pose) });
  game.settings.laps = 1;
  game.start('trial');
  const dt = 1 / 60, gears = [0, 0, 0];
  let steps = 0, crashes = 0;
  while (game.phase !== 'finished' && steps++ < 60 * 600) {
    if (game.holding) {
      Object.assign(p.input, { throttle: 0.2, frontBrake: 1, rearBrake: 1 });
      if (!engine.running && !engine.starting) engine.start();
    } else pilot.update(dt, () => game.requestRespawn(p.pos, p.yaw));
    p.step(dt);
    if (game.holding) assert.equal(p.engagement, 0);
    gears[p.gear]++;
    p.takeEvents();
    game.update(dt, { ...p.state, pos: p.pos, vel: p.vel, throttle: p.input.throttle, engineRunning: engine.running });
    for (const e of game.takeEvents()) if (e.type === 'crash') crashes++;
  }
  console.log('TrackPilot', { phase: game.phase, gate: game.gateIdx, seconds: steps / 60, gears, crashes });
  assert.equal(game.phase, 'finished');
  assert.ok(gears[1] && gears[2]);
}

function checkRun(mode, hz) {
  const dyno = mode === 'dyno', engine = new EngineSim(specs);
  const p = dyno ? new RollingRoad(specs) : new BikePhysics({ geometry, specs, engine, ground: new TestGround(), assist: mode });
  p.reset();
  assert.equal((dyno ? p.p : p.tr).gears, 2);
  assert.ok(Math.abs(p.ratioFor(1) - 21.502) < 0.001 && Math.abs(p.ratioFor(2) - 13.639) < 0.001);
  const dt = 1 / hz;
  const step = (throttle = 0, brake = 0) => {
    if (dyno) p.step(dt, engine, { throttle, brake });
    else {
      Object.assign(p.input, { throttle, frontBrake: brake, rearBrake: 0.45 * brake });
      p.step(dt);
      assert.ok(!p.crashed);
    }
    assert.ok(p.engagement >= 0 && p.engagement <= 1);
    assert.ok(Number.isFinite(engine.rpm) && !engine.limiter);
    return dyno ? p.kmh : p.forwardSpeed * 3.6;
  };
  if (dyno) p.select(1);
  engine.start();
  for (let i = 0; i < 6 * hz; i++) step();
  assert.ok(engine.running && Math.abs(engine.rpm - 1900) < 20);
  assert.equal(p.engagement, 0);
  assert.ok(Math.abs(step()) < 0.01);
  let top = 0;
  for (let launch = 0; launch < 3; launch++) {
    let v = 0, shifts = 0, before = 0, after = 0, min = Infinity;
    const duration = launch === 0 ? 50 : 8;
    for (let i = 0; i < duration * hz; i++) {
      const prev = p.gear;
      v = step(1);
      if (prev === 1 && p.gear === 2) {
        assert.ok(v > 18 && v < 20, String(v));
        before = engine.rpm;
        shifts++;
      }
      if (!after && p.gear === 2 && p.locked) after = engine.rpm;
      if (i > (duration - 3) * hz) min = Math.min(min, v);
    }
    assert.equal(shifts, 1);
    assert.ok(before - after > 850 && after > 2600 && after < 3250);
    assert.ok(engine.running && p.gear === 2 && p.locked);
    if (!launch) {
      top = v;
      assert.ok(top >= 44 && top <= 48 && top - min < 0.05);
    }
    const coast = v;
    for (let i = 0; i < hz; i++) v = step();
    assert.ok(v < coast - 0.5);
    let down = 0;
    for (let i = 0; i < 6 * hz && v > (dyno ? 0 : 0.8); i++) {
      const prev = p.gear;
      v = step(0, 1);
      if (prev === 2 && p.gear === 1) {
        assert.ok(v > 14 && v < 17);
        down++;
      }
      if (v < 12) assert.ok(p.engagement < 0.02);
    }
    assert.equal(down, 1);
    assert.ok(v < 1 && engine.running && p.gear === 1);
    // Simulate a forced stall at rest, kick again without a clutch lever.
    if (launch === 1) {
      for (let i = 0; engine.running && i < 120; i++) engine.step(1 / 480, { loadTorque: 5 });
      assert.ok(engine.stalled);
      for (let i = 0; i < 2 * hz; i++) step();
      assert.equal(p.engagement, 0);
      engine.start();
    }
    for (let i = 0; i < 4 * hz; i++) step();
    assert.ok(engine.running && Math.abs(engine.rpm - 1900) < 50);
  }
  assert.equal(engine.cuts, 0);
  if (!dyno) {
    p.respawn({ x: 0 }, { speed: 10, gear: 4 });
    assert.equal(p.gear, 2);
    assert.ok(Number.isFinite(engine.rpm));
    p.reset();
    assert.equal(p.engagement, 0);
    assert.equal(p.gear, 0);
  }
  if (dyno) {
    p.neutral();
    for (let i = 0; i < hz; i++) step(1);
    assert.ok(p.gear === 0 && p.kmh < 0.1 && p.engagement === 0);
    assert.deepEqual(p.takeEvents(), []);
  }
  console.log(mode, hz, 'Hz, three launches, peak', top.toFixed(2), 'km/h');
}

for (const hz of [30, 60, 120]) checkRun('dyno', hz);
for (const mode of ['arcade', 'sport', 'sim']) checkRun(mode, 60);

const engine = new EngineSim(specs);
const hill = new BikePhysics({ geometry, specs, engine, ground: new TestGround({ grade: 0.10 }), assist: 'sport' });
hill.reset();
engine.start();
Object.assign(hill.input, { rearBrake: 1, clutch: 1 });
for (let i = 0; i < 180; i++) hill.step(1 / 60);
assert.ok(Math.abs(hill.forwardSpeed) < 0.1 && hill.engagement === 0);
Object.assign(hill.input, { rearBrake: 0, clutch: 0, throttle: 1 });
for (let i = 0; i < 360; i++) hill.step(1 / 60);
assert.ok(engine.running && hill.forwardSpeed > 2);
console.log('10% grade launch at 6 s', (hill.forwardSpeed * 3.6).toFixed(2), 'km/h');
