// CPU-only regression for the demo rider on the production low-quality world.
// Run with node tools/a35-trail-test.mjs. Use --fleet to include every other bike.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BIKES, bikeById } from '../src/bikes/registry.js';
import { specsFor } from '../src/data/specs.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { TrackPilot } from '../src/sim/game.js';
import { RideMode } from '../src/sim/ride.js';

// Regular phone cadence just below 16.67 ms reliably exposed the Rocky Climb stall.
const frameDt = 0.01665;

async function buildModel(definition, specs) {
  if (definition.id.startsWith('tomos_')) return definition.build({ THREE, specs });
  // Some production decals use a canvas. Stub only drawing during model
  // construction, so RideMode itself still runs with no DOM or renderer.
  const context = new Proxy({}, {
    get(_target, key) {
      if (key === 'measureText') return () => ({ width: 10 });
      if (/^create.*(Gradient|Pattern)$/.test(String(key))) return () => ({ addColorStop() {} });
      return () => {};
    },
  });
  const savedDocument=globalThis.document, savedPath=globalThis.Path2D;
  globalThis.document ??= { createElement: () => ({ getContext: () => context, width:0, height:0, style:{} }) };
  globalThis.Path2D ??= class {
    moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {}
    closePath() {} arc() {} rect() {} ellipse() {} addPath() {}
  };
  try {
    return await definition.build({ THREE, specs });
  } finally {
    if (savedDocument===undefined) delete globalThis.document;
    if (savedPath===undefined) delete globalThis.Path2D;
  }
}

async function makeRide(id) {
  const { default: definition } = await bikeById(id).load();
  const specs = specsFor(id);
  const scene = new THREE.Scene();
  const ride = new RideMode({ viewer: { scene, camera: new THREE.PerspectiveCamera(), quality: 'low' } });
  const bike = await buildModel(definition, specs);
  assert.equal(bike.id,id);
  scene.add(bike.root);
  await ride.enter(bike, specs, new EngineSim(specs), { mode: 'free' });
  assert.equal(ride.settings.assist, 'arcade');
  assert.equal(ride.world.quality, 'low');
  assert.ok(ride.world.props().length > 100, 'The low world must contain the live collision props');
  ride.startMode('free');
  ride.setAutopilot(true);
  return ride;
}

function advance(ride) {
  // RideMode.update uses this smoothing before its physics and game step.
  const dt = ride._smoothDt(frameDt);
  ride._step(dt);
  return dt;
}

function checkRecoveryPhase() {
  const phys = {
    input: {},
    engine: { running: true },
    tr: { auto2: true },
    grounded: true,
    pos: { x: 0, z: 0 },
    yaw: 0,
    forwardSpeed: 0,
    gear: 1,
  };
  const track = { autopilotTarget: () => ({ x: 8, z: 0, targetSpeed: 10 }) };
  const pilot = new TrackPilot(track, phys);
  let timeCoasting = 0;
  let resumed = false;
  for (let frame = 0; frame < 5 / frameDt; frame++) {
    pilot.update(frameDt);
    if (pilot._backT > 0) {
      assert.equal(phys.input.throttle, 0);
      timeCoasting += frameDt;
    } else if (timeCoasting > 0 && phys.input.throttle > 0.3) {
      resumed = true;
      break;
    }
  }
  assert.ok(resumed, 'A complete stationary coast must be followed by a new drive attempt');
  assert.ok(Math.abs(timeCoasting - 1.6) < 2 * frameDt, 'The coast should expire on schedule');
  console.log(`track pilot: still blocked after a ${timeCoasting.toFixed(2)} s coast, reapplied throttle`);
}

function tours(ride, laps, deadline) {
  const { phys, track } = ride;
  const start = ride.time;
  let previousU = track.uOf(phys.pos);
  let progress = 0;
  let bestProgress = 0;
  let timeAtProgress = start;
  let progressMark = 0;
  let stopTime = 0;
  let longestStop = 0;
  let lastWindowTime = start;
  let lastWindowTrip = ride.trip;
  let smallestWindowTrip = Infinity;
  let maxGear = 0;
  while (bestProgress < laps * track.length && ride.time - start < deadline) {
    const dt = advance(ride);
    const u = track.uOf(phys.pos);
    const deltaU = u - previousU;
    progress += (deltaU - Math.round(deltaU)) * track.length;
    previousU = u;
    bestProgress = Math.max(bestProgress, progress);
    if (bestProgress >= progressMark + 5) {
      progressMark = bestProgress;
      timeAtProgress = ride.time;
    }
    stopTime = phys.speed < 0.25 ? stopTime + dt : 0;
    longestStop = Math.max(longestStop, stopTime);
    if (ride.time - timeAtProgress >= 40 || stopTime >= 8) {
      assert.fail(`${ride.model.id} stalled at ${ride.time.toFixed(2)} s on trail metre ${(u * track.length).toFixed(1)}`);
    }
    if (ride.time - lastWindowTime >= 30) {
      const windowTrip = ride.trip - lastWindowTrip;
      assert.ok(windowTrip > 5, `${ride.model.id}: rode only ${windowTrip.toFixed(2)} m in 30 seconds`);
      smallestWindowTrip = Math.min(smallestWindowTrip, windowTrip);
      lastWindowTrip = ride.trip;
      lastWindowTime = ride.time;
    }
    maxGear = Math.max(maxGear, phys.gear);
  }
  assert.ok(bestProgress >= laps * track.length, `${ride.model.id}: travelled ${bestProgress.toFixed(1)} m of ${(laps * track.length).toFixed(1)} m by ${deadline} s`);
  console.log(`${ride.model.id}: ${laps} loop(s) in ${(ride.time - start).toFixed(1)} s, gear ${maxGear}, ${ride.game.respawns} respawns, smallest 30 s trip ${smallestWindowTrip.toFixed(1)} m, longest near-stop ${longestStop.toFixed(1)} s`);
  return maxGear;
}

checkRecoveryPhase();
const a35 = await makeRide('tomos_a35');
try {
  assert.equal(tours(a35, 2, 720), 2);
  assert.equal(a35.game.respawns, 0, 'The demo must ride both A35 loops under its own power');

  // On later ride entries the garage hands over the same engine, often already
  // running. Let it idle at the start then ask the pilot for a fresh launch.
  a35.setAutopilot(false);
  a35.startMode('free');
  for (let i = 0; i < 180; i++) advance(a35);
  assert.ok(a35.engine.running);
  assert.equal(a35.phys.gear, 0);
  assert.ok(a35.phys.speed < 0.25);
  a35.setAutopilot(true);
  for (let i = 0; i < 240; i++) advance(a35);
  assert.ok(a35.phys.forwardSpeed > 2, 'The demo must launch from an already-running neutral start');
  assert.ok(a35.phys.gear > 0);
  assert.equal(a35.ap._backT, 0, 'A routine launch must not enter recovery');
  console.log(`tomos_a35: running-engine relaunch reached ${(3.6 * a35.phys.forwardSpeed).toFixed(1)} km/h in four seconds`);
} finally {
  a35.exit();
}

const cases = new Map([['tomos_apn6', 4], ['xr650r', 3]]);
if (process.argv.includes('--fleet')) {
  for (const {id} of BIKES) if (id!=='tomos_a35' && !cases.has(id)) cases.set(id,2);
}
for (const [id, minGear] of cases) {
  const ride = await makeRide(id);
  try {
    assert.ok(tours(ride, 1, 360) >= minGear, `${id}: demo must still shift through gear ${minGear}`);
    assert.equal(ride.game.respawns,0,id+' should complete the loop without respawning');
  } finally {
    ride.exit();
  }
}
