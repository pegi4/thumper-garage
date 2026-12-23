// What the audio thread makes of the game's per-frame controls (src/audio/physical/live.js, engine.worklet.js), rendered
// through the real worklet processor: starting, the rev limiter at low frame rates, control ramps, an instant exhaust
// swap under load, gear-change timing, and the output buffer that adapts to a device.
import assert from 'node:assert/strict';
import { recordSession } from './sound-stream.mjs';
import { renderRaw } from './sound-raw.mjs';
import { LiveDrive } from '../src/audio/physical/live.js';
import { OutputBuffer } from '../src/audio/physical/output-buffer.js';
import { PhysicalEngineSound } from '../src/audio/physical/index.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { SPECS } from '../src/data/specs.js';
import { shiftTiming, easeIn } from '../src/sim/shift-timing.js';
import { exhaustOptions } from '../src/audio/exhausts.js';
import { Vector3 } from 'three';
import { BikePhysics } from '../src/sim/physics.js';
import { RideMode } from '../src/sim/ride.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';

// ── starting: the crank follows the simulated starter or kick, nothing fires before the simulator says so, no knock at t = 0 ──
for (const bike of ['tomos_apn6', 'xr650r', 'fz6']) {
  const st = recordSession(bike, { seed: 7, short: true });
  const t0 = st.events.find((e) => e.type === 'start').t, t1 = st.events.find((e) => e.type === 'started').t;
  let top = 0, spark = false, stalled = false;
  const r = await renderRaw(st, { seed: 3, t1: t1 + 1.6, onBlock: ({ eng }, t) => {
    const rpm = eng.w * 30 / Math.PI;
    if (t > t0 + 0.02 && t < t1 - 0.02) { top = Math.max(top, rpm); spark ||= eng.ign; }
    if (t > t1 + 0.9 && rpm < 150) stalled = true;
  } });
  const sim = Math.max(...st.frames.filter((f) => f.t < t1).map((f) => f.rpm));
  assert.ok(!spark, `${bike}: ignition off while cranking`);
  assert.ok(top > 100 && top < 1.7 * sim, `${bike}: cranks at up to ${top.toFixed(0)} rpm, the simulator at ${sim.toFixed(0)}`);
  assert.ok(!stalled, `${bike}: keeps running after it caught`);
  const peak = (a, b) => { let m = 0; for (let i = (a * r.fs) | 0; i < b * r.fs; i++) m = Math.max(m, Math.abs(r.L[i])); return m; };
  assert.ok(peak(t0, t0 + 0.015) < 0.5 * peak(t0 + 0.015, t1 + 1), `${bike}: no knock at the first sample of the start`);
}

// ── idle: the FZ6 holds the simulated idle (its own idle controller hunted against it by ±280 rpm) ──
{
  const st = recordSession('fz6', { seed: 7, short: true }); let worst = 0;
  await renderRaw(st, { seed: 3, t1: st.marks.blip, onBlock: ({ eng }, t) => { if (t > st.marks.idle) worst = Math.max(worst, Math.abs(eng.wMean * 30 / Math.PI / st.frames[Math.floor(t * 60)].rpm - 1)); } });
  assert.ok(worst < 0.09, `FZ6 idle strays ${(100 * worst).toFixed(1)} % from the simulator`);
}

// ── limiter: a single cuts the same share of its cycles, in the same short groups, at 60, 30 and 15 frames per second ──
{
  const st = recordSession('xr650r', { seed: 7 }), a = st.marks.pull + 0.5, z = st.shifts[0].t - 0.15, share = {}, longest = {};
  for (const fps of [60, 30, 15]) {
    let cyc = -1, cut = 0, n = 0, run = 0; longest[fps] = 0;
    await renderRaw(st, { seed: 3, fps, t1: z, onBlock: ({ eng }, t) => {
      const k = Math.floor((eng.th * 180 / Math.PI + 30) / 720);
      if (t < a || k === cyc) return;
      cyc = k; n++; if (eng.limitCutNow) { cut++; run++; } else run = 0; longest[fps] = Math.max(longest[fps], run);
    } });
    share[fps] = cut / n;
  }
  assert.ok(share[60] > 0.08, 'the pull reaches the limiter');
  for (const fps of [30, 15]) {
    assert.ok(Math.abs(share[fps] / share[60] - 1) < 0.25, `limiter share ${share[fps].toFixed(3)} at ${fps} fps, ${share[60].toFixed(3)} at 60`);
    assert.ok(longest[fps] <= longest[60] + 2, `limiter: ${longest[fps]} cut cycles in a row at ${fps} fps, ${longest[60]} at 60`);
  }
}

// ── control ramps: a pull at 15 fps reaches the model as a slope, not as steps ──
{
  const eng = { fs: 48000, nCyl: 1, th: 0, c: {}, render() {}, setControls(rpm) { this.c.rpm = rpm; } }, d = new LiveDrive(), v = new Float64Array([3000, 1, 1, 2, 1, 8, 1, 0, 0, 0]);
  let last = 3000, worst = 0;
  for (let b = 0; b < 750; b++) { if (b % 25 === 0) v[0] = 3000 + 6 * b; d.render(eng, v, null, null, 0, 128); if (b > 60) worst = Math.max(worst, Math.abs(eng.c.rpm - last)); last = eng.c.rpm; }
  assert.ok(worst < 12, `largest rpm step per block at 15 fps: ${worst.toFixed(1)} (one frame carries 150)`);
}

// ── an instant exhaust swap at full throttle is faded: no sample step ──
{
  const st = recordSession('fz6', { seed: 7, short: true }), t = st.marks.pull + 1.5, alt = exhaustOptions('fz6')[1].id; // the FZ6 pipes ring longest from rest: 30 times the normal step before
  const step = async (swap) => {
    const s = { ...st, events: [...st.events.filter((e) => e.t < t), ...(swap ? [{ t, type: 'exhaust', id: alt, instant: true }] : [])] };
    const r = await renderRaw(s, { seed: 3, t1: t + 0.1 });
    let m = 0; for (let i = Math.round((t - 0.01) * r.fs); i < (t + 0.05) * r.fs; i++) m = Math.max(m, Math.abs(r.L[i] - r.L[i - 1]));
    return m;
  };
  const plain = await step(false), swapped = await step(true);
  assert.ok(swapped < 1.6 * plain, `largest sample step ${swapped.toFixed(4)} with the swap, ${plain.toFixed(4)} without`);
}

// ── gear changes: the Tomos hand shift is a real pause, the supermoto a flick; the clutch slips home without a jump ──
{
  const gap = (bike) => {
    const st = recordSession(bike, { seed: 7 }), s = st.shifts[0].t, f = st.frames.filter((x) => x.t >= s - 0.001 && x.t < s + 1);
    const open = f.find((x) => x.clutch > 0.98 && x.throttleEff > 0.9).t - s;
    assert.ok(f.some((x) => x.throttleEff === 0 && x.clutch === 0), `${bike}: throttle shut, clutch open`);
    return { open, slip: f.filter((x) => x.clutch > 0.02 && x.clutch < 0.98).length };
  };
  const apn = gap('tomos_apn6'), sm = gap('sm610');
  assert.ok(apn.open > 0.3 && apn.open < 0.72, `APN 6 change takes ${apn.open.toFixed(2)} s (0.68–0.72 s measured at leisure)`);
  assert.ok(apn.slip >= 5, 'APN 6: the clutch slips over several frames');
  assert.ok(sm.open < 0.13, `SM 610 change takes ${sm.open.toFixed(2)} s`);
  assert.ok(shiftTiming('unknown').up <= 0.08 && easeIn(0, 1) === 1 && easeIn(1, 1) === 0);
}

// ── the automatic gearbox lives with the APN 6's long hand shift: uphill it takes 2nd once and stays, 2nd pulls ──
{
  const climb = (height, fps, seconds, gear = 1, v = 0) => {
    const specs = SPECS.tomos_apn6, engine = new EngineSim(specs, { seed: 11 }), { geometry } = buildPlaceholder({ id: 'tomos_apn6', specs });
    const phys = new BikePhysics({ geometry, specs, engine, ground: { obstacles: [], height, surface: () => 'dirt' } });
    phys.setAssist('arcade'); phys.autoClutch = true; phys.reset(new Vector3(), 0); engine.start();
    const ride = { phys, engine }, gears = [];
    for (let i = 0; i < 2 * fps; i++) phys.step(1 / fps);
    phys.setGear(gear); if (v) { phys.vel.x = v; phys.rear.omega = phys.front.omega = v / phys.rear.r; }
    for (let i = 0; i < seconds * fps; i++) {
      phys.input.throttle = 1; RideMode.prototype._autoShift.call(ride, 1 / fps); phys.step(1 / fps);
      if (gears.at(-1) !== phys.gear) gears.push(phys.gear);
    }
    return { gears: gears.join(' '), kmh: phys.speed * 3.6 };
  };
  for (const [grade, kmh] of [[0.1, 25], [0.12, 23], [0.15, 17]]) for (const fps of [30, 60]) {
    const r = climb((x) => grade * x, fps, 30);
    assert.equal(r.gears, '1 2', `APN 6 automatic on ${100 * grade} % at ${fps} fps`);
    assert.ok(r.kmh > kmh, `APN 6 climbs ${100 * grade} % at ${r.kmh.toFixed(1)} km/h`);
  }
  // it still goes down when the gear does not pull: a hill too steep for 2nd, and full throttle far below the power
  assert.equal(climb((x) => (x < 60 ? 0.1 * x : 6 + 0.2 * (x - 60)), 60, 30).gears, '1 2 1', 'back to 1st where the hill gets steeper');
  assert.match(climb(() => 0, 60, 3, 4, 4).gears, /^3 2/, 'full throttle at 14 km/h in 4th kicks down at once');
}

// ── output buffer: longer only for a device that loses audio visit after visit, and never for good ──
{
  const mem = new Map(), storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  // one visit, sampled twice a second: rate = losses per sample from bad[0] to bad[1] seconds; returns the buffer it ran with
  const visit = (minutes, bad = null, { touch = false, running = true, rate = 1 } = {}) => {
    const b = new OutputBuffer({ touch, storage });
    for (let t = 0, n = 0; t <= minutes * 60000; t += 500) { if (bad && t >= bad[0] * 1000 && t < bad[1] * 1000) n += rate; b.watch({ underrunEvents: n }, t, running); }
    return b.latencyHint;
  };
  const fresh = () => mem.clear(), next = (touch = false) => new OutputBuffer({ touch, storage }).latencyHint;
  assert.equal(next(), 'interactive', 'the throttle is heard at once unless the device cannot keep up');
  for (let i = 0; i < 6; i++) visit(10, [50, 53]);
  assert.equal(next(), 'interactive', 'a hiccup in every visit does not lengthen the buffer');
  for (let i = 0; i < 3; i++) visit(5, [0, 4]);
  assert.equal(next(), 'interactive', 'losses while the engine starts do not count');
  for (let i = 0; i < 3; i++) visit(5, [0, 300], { running: false });
  assert.equal(next(), 'interactive', 'losses with the engine off do not count');
  visit(3, [0, 180]); assert.equal(next(), 'interactive', 'one overloaded visit is not enough');
  visit(12); visit(3, [0, 180]); assert.equal(next(), 'interactive', 'two overloaded visits with a clean one between them neither');
  visit(3, [0, 180]); assert.equal(next(), 0.02, 'two in a row are');
  // every step comes back down, also from the longest one an earlier visit left behind
  for (let i = 0; i < 8; i++) visit(3, [0, 180]);
  assert.equal(next(), 0.045);
  let visits = 0; while (next() !== 'interactive' && visits < 40) { visit(10.1); visits++; }
  assert.ok(visits <= 4, `back to the shortest buffer after ${visits} clean ten-minute visits`);
  // a device that needs its longer buffer does not swing: every failed trial makes the next one wait twice as long
  fresh(); let short = 0; // at least 80 minutes apart in the end: one visit in nine here
  for (let i = 0; i < 60; i++) { const hint = next(); if (hint === 'interactive') { short++; visit(3, [0, 180]); } else visit(10.1); }
  assert.ok(short >= 4 && short <= 10 && next() === 0.02, `short buffer tried in ${short} of 60 visits`);
  // touch devices start at 0.02 and never go below; a damaged or old value is harmless; no stats, no change
  fresh(); for (let i = 0; i < 3; i++) visit(15, null, { touch: true }); assert.equal(next(true), 0.02);
  for (const v of ['3', '{', 'null', '{"step":"x","need":1e9}']) { mem.set('tg.audioBuffer', v); assert.equal(next(), 'interactive', v); }
  new OutputBuffer({ touch: false, storage }).watch(undefined, 1);
}

// ── the shift assistant's ignition cut ends with the drivetrain steps that ask for it (pausing mid-shift) ──
for (const bike of ['f900xr', 'fz6', 'xr650r']) {
  const e = new EngineSim(SPECS[bike], { seed: 3 }); e.start();
  for (let i = 0; i < 1000; i++) e.step(1 / 480, { throttle: 0.2 });
  for (const dt of [1 / 480, 1 / 60]) {
    e.shiftCut = true; e.step(dt, { throttle: 0 }); assert.equal(e.limiterDuty, 1, `${bike}: cut while the drivetrain asks`);
    e.step(dt, { throttle: 0 }); assert.ok(e.running && e.limiterDuty < 1, `${bike}: spark back when it stops asking`);
  }
}
// ── unlocking: choices made while the model warms up arrive, and the page may start only when the audio clock runs evenly ──
{
  const param = () => ({ value: 0, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = () => new Proxy({ connect() {}, disconnect() {} }, { get: (o, k) => (o[k] ??= param()) });
  // the audio thread is held up for 250 ms, then the browser renders the backlog and 200 ms more in one burst
  const t0 = performance.now(), sent = [], clock = () => { const t = performance.now() - t0; return (t < 250 ? 0 : t + 200) / 1000; };
  const ctx = { state: 'running', sampleRate: 48000, baseLatency: 0.01, destination: {}, get currentTime() { return clock(); }, audioWorklet: { addModule: async () => {} },
    createGain: node, createDynamicsCompressor: node, createConvolver: node, createBiquadFilter: node, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
  let port = null;
  globalThis.AudioWorkletNode = class { constructor() { port = this.port = { postMessage: (m) => sent.push(m.type) }; this.parameters = { get: param }; setTimeout(() => port.onmessage({ data: { type: 'ready' } }), 200); } connect() {} disconnect() {} };
  const snd = new PhysicalEngineSound({ seed: 1 }); snd.setBike('tomos_apn6', SPECS.tomos_apn6);
  const done = snd.unlock(ctx);
  while (!port) await new Promise((r) => setTimeout(r, 5));
  snd.setListener('side'); snd.playStop();
  assert.deepEqual(sent.slice(-2), ['listener', 'stop'], 'messages reach the worklet while it warms up');
  assert.equal(await done, true);
  assert.ok(performance.now() - t0 > 270, `ready ${(performance.now() - t0).toFixed(0)} ms after the unlock, the audio clock jumps at 250`);
  delete globalThis.AudioWorkletNode;
}
console.log('Live drive: starts, limiter, ramps, swaps, gear changes and output buffer hold.');
