// Node checks for the ride sound / feel glue (no browser):
//   • RideHaptics (src/sim/feel-haptics.js) against a fake dual-rumble actuator, driven by a real EngineSim +
//     BikePhysics 1 → 2 → 3 run: idle heartbeat at the firing rate, every shift felt within one frame, limiter chop,
//     landing ∝ impact, silence on pause, send rate ≤ 20/s + one-shots, never > 1, no pad → no calls.
//   • sound-layers.js: landing body one-shot (length, peak, finite, no DC), legacy clunk still renders.
//   node tools/feel-sound-test.mjs   (exit 1 on any FAIL)
import * as THREE from 'three';
import { RideHaptics } from '../src/sim/feel-haptics.js';
import { renderLandThud, renderLegacySfx } from '../src/ui/sound-layers.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics } from '../src/sim/physics.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';
import { SPECS } from '../src/data/specs.js';

let fails = 0;
const check = (name, ok, val) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(58)} ${val}`); if (!ok) fails++; };

// fake clock + pad
let clock = 0;
globalThis.performance = { now: () => clock };
function fakePad() {
  const calls = [];
  const act = { playEffect: (type, o) => { calls.push({ t: clock, type, ...o }); return Promise.resolve('complete'); }, reset: () => { calls.push({ t: clock, reset: true }); return Promise.resolve(); } };
  return { calls, input: { usingGamepad: true, _gp: { vibrationActuator: act } } };
}

// ── 1. no pad → nothing, never throws ──
{
  const h = new RideHaptics({ usingGamepad: false, _gp: null });
  h.event({ type: 'shift', gear: 2, from: 1 }); h.update(1 / 60, { running: true, rpm: 1300, fired: true });
  check('no pad: no output, no throw', h.stats.sends === 0, `sends ${h.stats.sends}`);
  const h2 = new RideHaptics(null); h2.update(1 / 60, {}); h2.stop();
  check('null input: no throw', true, '');
}

// ── 2. real ride: idle → 1 → 2 → 3 WOT → limiter → landing → pause ──
for (const bike of ['dr650se', 'xr650r']) {
  const specs = SPECS[bike];
  const model = buildPlaceholder({ id: bike, specs });
  const engine = new EngineSim(specs, { seed: 7 });
  const p = new BikePhysics({ geometry: model.geometry, specs, engine, ground: { height: () => 0, surface: () => 'dirt' } });
  p.setAssist('arcade'); p.autoClutch = true; p.reset(new THREE.Vector3(), 0);
  const { calls, input } = fakePad();
  const h = new RideHaptics(input);
  engine.start();
  const DT = 1 / 60, red = engine.redlineRpm;
  const shifts = [], fired = [];
  let maxMag = 0, limFrames = 0, limOn = 0;
  for (let t = 0; t < 14; t += DT) {
    clock = t * 1000;
    const pi = p.input;
    pi.lean = 0; pi.pitch = 0; pi.frontBrake = 0; pi.rearBrake = 0; pi.clutch = 0; pi.curvature = null;
    pi.throttle = t > 3.0 && t < 11 ? 1 : 0;
    if (t > 2.6 && p.gear === 0 && engine.running) p.setGear(1);
    // hold 1st on the limiter for 0.8 s, then shift at the redline
    if (p.gear >= 1 && p.gear < 3 && engine.rpm > red - 200 && !(p._shiftT > 0) && (p.gear > 1 || limFrames > 48)) p.shiftUp();
    const c0 = engine.crankAngle;
    p.step(DT);
    const fire = Math.floor(engine.crankAngle / (4 * Math.PI)) !== Math.floor(c0 / (4 * Math.PI)) && engine.running;
    if (engine.limiter) limFrames++;
    for (const ev of p.takeEvents()) { if (ev.type === 'shift' && ev.from > 0) shifts.push({ t: clock, ev }); h.event(ev); }
    if (t >= 11.5 && t < 11.5 + DT) h.event({ type: 'land', impact: 6 });
    const n0 = calls.length;
    h.update(DT, { running: engine.running, rpm: engine.rpm, redline: red, throttle: pi.throttle, limiter: engine.limiter, fired: fire, wheelspin: p.wheelspin, rough: 0, airborne: false, paused: t > 13 });
    if (fire && t < 2.5 && engine.running) fired.push(clock);
    if (engine.limiter) { limOn += calls.slice(n0).filter((c) => c.weakMagnitude >= 0.5).length; }
    for (const c of calls.slice(n0)) maxMag = Math.max(maxMag, c.strongMagnitude || 0, c.weakMagnitude || 0);
  }
  // idle heartbeat: sends during the 1.0–2.5 s idle ≈ one per power stroke
  const idleSends = calls.filter((c) => c.t > 1000 && c.t < 2500 && !c.reset && c.weakMagnitude > 0.1).length;
  const idleFires = fired.filter((t) => t > 1000).length;
  check(`${bike}: idle heartbeat ≈ one knock per power stroke`, idleFires > 5 && idleSends >= 0.7 * idleFires && idleSends <= 1.6 * idleFires, `${idleSends} knocks / ${idleFires} firings in 1.5 s`);
  // every shift → a send within one frame carrying the clack (weak ≥ 0.6)
  const felt = shifts.filter((s) => calls.some((c) => c.t >= s.t && c.t <= s.t + 17 && c.weakMagnitude >= 0.6));
  check(`${bike}: every up-shift felt within 1 frame`, shifts.length >= 2 && felt.length === shifts.length, `${felt.length}/${shifts.length} (${shifts.map((s) => `${s.ev.from}>${s.ev.gear}`).join(' ')})`);
  check(`${bike}: limiter chop felt`, limFrames > 10 && limOn >= 3, `${limOn} limiter pulses over ${limFrames} frames`);
  const land = calls.filter((c) => c.t >= 11500 && c.t <= 11520);
  check(`${bike}: landing 6 m/s → strong motor`, land.some((c) => c.strongMagnitude >= 0.8), JSON.stringify(land.map((c) => [c.strongMagnitude?.toFixed?.(2), c.weakMagnitude?.toFixed?.(2), c.duration])));
  const after = calls.filter((c) => c.t > 13000);
  check(`${bike}: pause → silenced`, after.length >= 1 && (after[0].reset || after[0].strongMagnitude === 0) && after.slice(1).every((c) => c.reset || (c.strongMagnitude === 0 && c.weakMagnitude === 0)), `${after.length} calls after pause`);
  // rate: ≤ 20 bed sends/s + one-shots
  const wotSends = calls.filter((c) => c.t > 5000 && c.t < 10000).length;
  check(`${bike}: send rate`, wotSends <= 5 * 22 + 2 * shifts.length, `${(wotSends / 5).toFixed(1)} sends/s during WOT`);
  check(`${bike}: magnitudes within 0..1`, maxMag <= 1 && maxMag > 0.5, `max ${maxMag.toFixed(2)}`);
  check(`${bike}: every effect ≤ 120 ms (self-stopping)`, calls.every((c) => c.reset || c.duration <= 120), '');
}

// ── 3. intensity 0 = off ──
{
  const { calls, input } = fakePad();
  const h = new RideHaptics(input); h.intensity = 0;
  clock = 0; h.event({ type: 'crash' }); h.update(1 / 60, { running: true, rpm: 3000, throttle: 1 });
  check('intensity 0 → no rumble', calls.length === 0, `${calls.length} calls`);
}

// ── 4. landing body layer ──
{
  const r = renderLandThud(48000);
  let pk = 0, sum = 0, fin = true;
  for (let i = 0; i < r.L.length; i++) { pk = Math.max(pk, Math.abs(r.L[i]), Math.abs(r.R[i])); sum += r.L[i]; if (!Number.isFinite(r.L[i]) || !Number.isFinite(r.R[i])) fin = false; }
  check('landing body: 0.45 s, peak 1, finite', r.L.length === 21600 && Math.abs(pk - 1) < 1e-6 && fin, `${r.L.length} samples, peak ${pk.toFixed(3)}`);
  check('landing body: ends silent (no click at the tail)', Math.abs(r.L[r.L.length - 1]) < 1e-3 && Math.abs(r.R[r.R.length - 1]) < 1e-3, `${r.L[r.L.length - 1].toExponential(1)}`);
  check('landing body: starts from 0 (no click at the head)', Math.abs(r.L[0]) < 0.02, `${r.L[0].toFixed(4)}`);
  check('landing body: little DC', Math.abs(sum / r.L.length) < 0.02, `${(sum / r.L.length).toFixed(4)}`);
  const c = renderLegacySfx('dr650se', SPECS.dr650se, 'shift', 48000);
  check('shift clunk still renders', c.L.length > 10000 && c.L.some((x) => Math.abs(x) > 1e-4), `${c.L.length} samples`);
}
console.log(fails ? `\n${fails} FAIL` : '\nall ok');
process.exit(fails ? 1 : 0);
