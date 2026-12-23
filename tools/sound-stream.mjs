// A complete rider session as the SoundFrame + event stream the ride feeds to SoundHub (src/sim/ride.js _sound):
// start → idle → two blips → 1st on the limiter → 1-2-3-4 pull → throttle chop → cruise with an exhaust and three
// camera swaps → brake → tab blur / resume → kill → restart → stall. Real BikePhysics + EngineSim, no browser.
// Used by sound-capture.mjs (real AudioWorklet in Chrome) and sound-raw.mjs (the same worklet on a Node host).
import * as THREE from 'three';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics } from '../src/sim/physics.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';
import { SPECS } from '../src/data/specs.js';
import { exhaustOptions } from '../src/audio/exhausts.js';

export const DT = 1 / 60;

/** SoundFrame exactly as ride.js builds it. */
export function soundFrame(p, e, landing = 0) {
  return {
    rpm: e.rpm, gear: p.gear, clutch: p.engagement ?? 1, throttle: e.running ? p.input.throttle : 0,
    throttleEff: e.running ? e.throttle ?? p.input.throttle : 0, load: e.load, speed: p.speed,
    running: e.running, limiter: e.limiter, limiterDuty: e.limiterDuty, surface: p.surface, airborne: !p.grounded, skid: !!p._skidding,
    wheelspin: p.wheelspin ?? 0, lean: p.lean || 0, landing, waterDepth: 0, scrape: 0,
    tyreSlip: Math.max(0, -(p.rear?.contact ? p.rear.kappa || 0 : 0), -(p.front?.contact ? p.front.kappa || 0 : 0)),
    ...(p.soundFrame ? p.soundFrame() : {}),
  };
}

/** @returns {{ bike, frames, events, dur, marks, shifts }} */
export function recordSession(bike, { seed = 7, surface = 'dirt', short = false } = {}) {
  const specs = SPECS[bike], model = buildPlaceholder({ id: bike, specs });
  const e = new EngineSim(specs, { seed });
  const p = new BikePhysics({ geometry: model.geometry, specs, engine: e, ground: { obstacles: [], height: () => 0, surface: () => surface } });
  p.setAssist?.('arcade'); p.autoClutch = true; p.reset(new THREE.Vector3(), 0);
  p.P = { ...p.P, autoFirst: false }; // a blip in neutral must not select 1st
  const auto = !!p.tr.auto2, top = auto ? 1 : Math.min(4, p.tr.gears), red = e.redlineRpm;
  const frames = [], events = [], marks = {}, shifts = [];
  let t = 0, phase = '', phT = 0, lastShift = -9, held = 0, kicked = false, thr = 0, step = 0;
  const go = (n) => { phase = n; phT = 0; step = 0; if (marks[n] == null) marks[n] = +t.toFixed(4); };
  const once = (k, at, ev) => { if (step === k && phT >= at) { step++; events.push({ t, ...ev }); } };
  const exs = exhaustOptions(bike).map((o) => o.id), alt = exs.find((x, i) => i > 0) || exs[0];
  go('pre');
  for (; t < 90 && phase !== 'done'; t += DT) {
    phT += DT;
    let want = 0, fb = 0, rb = 0;
    switch (phase) {
      case 'pre': if (phT > 0.3) { e.start(); go('start'); } break;
      case 'start': if (e.running && phT > 2.2) go('idle'); break;
      case 'idle': if (phT > 1.8) go('blip'); break;
      case 'blip': want = (phT > 0.1 && phT < 0.3) || (phT > 1.3 && phT < 1.75) ? 1 : 0; if (phT > 3.2) go('first'); break;
      case 'first': if (step === 0) { p.setGear(1); step = 1; } want = phT > 0.25 ? 1 : 0; if (phT > 0.25) go('pull'); break;
      case 'pull': {
        want = 1;
        if (e.limiterActive || e.rpm > red + 50) held += DT;
        const shift = p.gear === 1 && !short ? held > 0.6 || phT > 9 : e.rpm > red - 250 || t - lastShift > 7;
        if (!auto && p.gear < top && shift && t - lastShift > 0.5) { const rpm = Math.round(e.rpm); p.shiftUp(); shifts.push({ t: +t.toFixed(4), from: p.gear - 1, to: p.gear, rpm }); lastShift = t; }
        if (p.gear >= top && t - lastShift > (auto ? 14 : 3) && phT > 5) go('chop');
        break;
      }
      case 'chop': if (phT > 2) go('cruise'); break;
      case 'cruise':
        want = 0.35;
        once(0, 0.8, { type: 'exhaust', id: alt }); once(1, 2, { type: 'exhaust', id: exs[0] });
        once(2, 3.2, { type: 'cam', mode: 'helmet' }); once(3, 4.2, { type: 'cam', mode: 'trackside', distance: 40 });
        once(4, 5.2, { type: 'cam', mode: 'orbit', distance: 5 }); once(5, 6.2, { type: 'cam', mode: 'chase' });
        if (phT > 7.2) go('brake');
        break;
      case 'brake': fb = 0.5; rb = 0.3; if (!auto && p.gear > 1 && phT > 0.4 * (step + 1)) { step++; p.shiftDown(); } if (p.speed < 0.3) go('stopped'); break;
      case 'stopped': rb = 0.5; if (step === 0) { p.setGear(0); step = 1; } if (phT > 1.5) go('blur'); break;
      case 'blur': once(0, 0, { type: 'blur' }); once(1, 0.8, { type: 'focus' }); if (phT > 2.2) go('kill'); break;
      case 'kill': if (step === 0) { e.stop(); step = 1; } if (phT > 1.8) { e.start(); go('restart'); } break;
      case 'restart': if (e.running && phT > 2.5) go('stall'); break;
      case 'stall': if (step === 0) { p.autoClutch = false; e.omega = Math.min(e.omega, 45); e._caught = true; step = 1; } if (phT > 1.4) go('done'); break;
    }
    thr += Math.max(-DT / 0.06, Math.min(DT / 0.09, want - thr)); // the ride input's keyboard throttle filter
    const pi = p.input; pi.throttle = thr; pi.frontBrake = fb; pi.rearBrake = rb; pi.lean = 0; pi.pitch = 0; pi.clutch = 0;
    p.step(DT);
    for (const ev of e.takeEvents()) {
      if (ev === 'crank' || ev === 'kick') { if (ev === 'crank' || !kicked) events.push({ t, type: 'start', kind: e.startKind }); kicked = ev === 'kick'; }
      else if (ev === 'started') { kicked = false; events.push({ t, type: 'started' }); }
      else if (ev === 'stalled' || ev === 'stopped') { events.push({ t, type: 'stop', why: ev }); kicked = false; }
    }
    for (const ev of p.takeEvents?.() || []) if (['shift', 'neutral', 'skid', 'land'].includes(ev.type)) events.push({ t, type: 'sfx', name: ev.type, strength: ev.type === 'land' ? Math.min(1.5, (ev.impact || 0) / 5) : ev.strength ?? 1 });
    frames.push({ t: +t.toFixed(5), ...soundFrame(p, e), phase });
  }
  return { bike, frames, events, dur: +(t + 0.3).toFixed(3), marks, shifts };
}
