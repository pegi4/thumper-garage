// Regression: RideMode._sound sends the drivetrain's actual clutch engagement (1 = engaged)
// and actual gear to the sound layer for manual and automatic bikes, with the paused neutral
// override and restoration after unpausing.
//   node tools/ride-sound-controls-test.mjs
import assert from 'node:assert/strict';
import { RideMode } from '../src/sim/ride.js';

function rig({ specs, tr, gear = 0, engagement = 1, running = true }) {
  const r = Object.create(RideMode.prototype);
  r.specs = specs;
  r.phys = {
    tr, gear, engagement, autoClutch: false, crashed: false, grounded: true, speed: 0, reversing: false,
    _shiftT: 0, pos: { x: 0, z: 0 }, lean: 0, surface: 'dirt', input: { throttle: 0 },
    front: { contact: false }, rear: { contact: false },
  };
  r.engine = { running, rpm: 1900, redlineRpm: 7500, limiter: false, throttle: 0, load: 0, fires: 0 };
  r.model = { geometry: {}, root: { position: { x: 0, y: 0, z: 0 } } };
  r.viewer = { camera: { position: { distanceTo: () => 10 } } };
  r.world = { waterDepth: () => 0 };
  r.cam = { mode: 'chase' };
  r._fired = false;
  r._landing = 0;
  r._listenerIdx = 0;
  r.frames = [];
  r.sound = { update(f) { r.frames.push({ ...f }); } };
  return r;
}

const run = (r, paused = false) => { r._sound(paused); return r.frames[r.frames.length - 1]; };
const check = (name, cond, detail) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name.padEnd(58)} ${detail}`);
  assert.ok(cond, name);
};

const manualSpecs = { id: 'dr650se', transmission: { type: 'manual', gears: 5 } };
const manualTr = { auto2: false, gears: 5 };
const autoSpecs = { id: 'tomos_a35', transmission: { type: 'auto2', gears: 2 } };
const autoTr = { auto2: true, gears: 2 };

// Manual bike: actual gear + actual engagement (1 = engaged), not the lever-space 1 - engagement.
{
  const r = rig({ specs: manualSpecs, tr: manualTr, gear: 0, engagement: 1 });
  let f = run(r);
  check('manual neutral idle: gear 0, clutch 1 engaged', f.gear === 0 && f.clutch === 1, `g=${f.gear} c=${f.clutch}`);

  r.phys.gear = 2; r.phys.engagement = 1; r.phys.speed = 12; r.phys.input.throttle = 0.6;
  f = run(r);
  check('manual in gear, clutch engaged: gear 2, clutch 1', f.gear === 2 && f.clutch === 1, `g=${f.gear} c=${f.clutch}`);

  r.phys.gear = 1; r.phys.engagement = 0.35;
  f = run(r);
  check('manual slipping clutch: actual engagement 0.35', f.gear === 1 && Math.abs(f.clutch - 0.35) < 1e-9, `g=${f.gear} c=${f.clutch}`);

  r.phys.gear = 2; r.phys.engagement = 0; // lever fully pulled
  f = run(r);
  check('manual lever pulled: engagement 0', f.gear === 2 && f.clutch === 0, `g=${f.gear} c=${f.clutch}`);

  // Paused: neutral idle, even with the box in gear and the clutch engaged.
  r.phys.gear = 2; r.phys.engagement = 1;
  f = run(r, true);
  check('manual paused: neutral idle (gear 0, clutch 1)', f.gear === 0 && f.clutch === 1 && f.speed === 0, `g=${f.gear} c=${f.clutch} v=${f.speed}`);

  // Restored after unpausing.
  f = run(r, false);
  check('manual restored after pause: gear 2, clutch 1', f.gear === 2 && f.clutch === 1 && f.speed === 12, `g=${f.gear} c=${f.clutch} v=${f.speed}`);
}

// Automatic A35: actual centrifugal-clutch engagement and actual 1/2 gear; paused neutral still applies.
{
  const r = rig({ specs: autoSpecs, tr: autoTr, gear: 0, engagement: 0 });
  let f = run(r);
  check('auto neutral idle: gear 0, clutch 0 (shoes open)', f.gear === 0 && f.clutch === 0, `g=${f.gear} c=${f.clutch}`);

  r.phys.gear = 1; r.phys.engagement = 0.4; r.phys.speed = 4; r.phys.input.throttle = 0.7;
  f = run(r);
  check('auto first gear biting: gear 1, engagement 0.4', f.gear === 1 && Math.abs(f.clutch - 0.4) < 1e-9, `g=${f.gear} c=${f.clutch}`);

  r.phys.gear = 2; r.phys.engagement = 1; r.phys.speed = 9;
  f = run(r);
  check('auto second gear locked: gear 2, clutch 1', f.gear === 2 && f.clutch === 1, `g=${f.gear} c=${f.clutch}`);

  r.phys.gear = 2; r.phys.engagement = 0.5;
  f = run(r, true);
  check('auto paused: neutral idle (gear 0, clutch 1)', f.gear === 0 && f.clutch === 1 && f.speed === 0, `g=${f.gear} c=${f.clutch} v=${f.speed}`);

  f = run(r, false);
  check('auto restored after pause: gear 2, engagement 0.5', f.gear === 2 && Math.abs(f.clutch - 0.5) < 1e-9 && f.speed === 9, `g=${f.gear} c=${f.clutch} v=${f.speed}`);
}

console.log('\nall ride sound control checks passed');
