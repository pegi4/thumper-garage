// RIDE SOUND captures: what a player HEARS on a 1 → 2 → 3 → 4 run, per bike, rendered offline through the app's
// real SoundHub (physical engine AudioWorklet + master chain + layered shift clunk + ride ambience) in headless
// Chrome (tools/ride-sound.html, OfflineAudioContext, update() every 1/60 s via suspend() — exactly like the ride).
//
//   node tools/ride-sound.mjs [--bikes all|dr650se,xr650r] [--variants new,old] [--scen run,mix]
//        [--listeners rear,rider] [--exhaust stock|<id>] [--out build/ride-sound] [--png 1] [--render 1]
//
// 1. RECORD (Node, no browser): the real BikePhysics + EngineSim + RideInput keyboard filters, a human-like
//    keyboard rider (W held, E when it "sounds high", Q on the way down), and the SoundFrame / sfx / start
//    events built exactly like src/sim/ride.js does.
//      variant 'new' = the current src/ (overhauled controller + current hub, incl. src/sim/feel-sound.js)
//      variant 'old' = build/oldsrc/src/ (the pre-overhaul snapshot: old physics, old ride SoundFrame, old hub)
//    Scenarios
//      run  flat dirt: idle in N → E (1st) → WOT; 1st held 0.5 s on the rev limiter; E at the redline 1→2→3→4;
//           4th WOT 1.5 s → throttle shut (overrun burble / afterfire pops) → brake + Q Q Q to 1st (auto blips) →
//           stop (auto clutch, idle at a stop) → clutch in (X) + two blips (clutch-in rev) → idle
//      mix  gravel launch (wheelspin) → 1→2→3 → a 1.2 m kicker (air: free rev; landing) → grass, rear brake locked
//           (skid) → shallow water splash → stop
// 2. RENDER (Chrome, one slot via tools/chrome-lock.mjs): each stream through the hub of its own variant
//    (new: src/ui/sound-hub.js; old: build/oldsrc/src/ui/sound-hub.js), listener 'rear' (chase cam) and
//    'rider' (helmet cam), the bike's stock exhaust unless --exhaust.
// 3. ANALYSE: per shift: hfJump (crispness), clunk, gap (torque-cut dip), rpm settle time on the new ratio;
//    rev-limiter cut pattern; overrun afterfires; idle/stop/clutch-rev levels; clicks (sample-step outliers vs
//    the 99.9th percentile), dropouts (≥ 10 ms of near-silence while the engine runs), peak / clipping.
// Writes <out>/<bike>/<variant>_<scen>_<listener>.wav (+ .png), <out>/streams/*.json, <out>/report.{json,md}.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { writeWav, spectrogramPng } from './audio-analyze.mjs';

const args = process.argv.slice(2);
const opt = { bikes: 'all', variants: 'new,old', scen: 'run,mix', listeners: 'rear,rider', exhaust: 'stock', out: 'build/ride-sound', png: '1', render: '1', layersOnly: '0' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const ALL = ['xr650r', 'xr650l', 'nx650', 'xt600', 'dr650se'];
const BIKES = opt.bikes === 'all' ? ALL : opt.bikes.split(',');
const VARIANTS = opt.variants.split(',');
const SCENS = opt.scen.split(',');
const LISTENERS = opt.listeners.split(',');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(ROOT, opt.out);
const FS = 48000, DT = 1 / 60, KMH = 1 / 3.6;
const SRC = { new: 'src', old: 'build/oldsrc/src' };

// ───────────────────────────── 1. record ─────────────────────────────
class Ground {
  constructor(kind) { this.kind = kind; this.obstacles = []; }
  height(x) {
    if (this.kind !== 'mix') return 0;
    // kicker: 7 m ramp to 1.2 m at x = 95, then a clean drop (the bike flies off the lip)
    if (x > 88 && x <= 95) return ((x - 88) / 7) * 1.2;
    return 0;
  }
  surface(x) {
    if (this.kind !== 'mix') return 'dirt';
    if (x < 45) return 'gravel';
    if (x < 125) return 'dirt';
    if (x < 175) return 'grass';
    if (x < 185) return 'water';
    return 'mud';
  }
  waterDepth(x) { return this.kind === 'mix' && x >= 175 && x < 185 ? 0.18 : 0; }
}

async function loadSim(variant) {
  const base = path.join(ROOT, SRC[variant]);
  const imp = (p) => import(path.join(base, p));
  const [{ EngineSim }, { BikePhysics }, { RideInput }, { buildPlaceholder }, { SPECS }] = await Promise.all([
    imp('sim/engine-sim.js'), imp('sim/physics.js'), imp('sim/input.js'), imp('bikes/_placeholder.js'), imp('data/specs.js'),
  ]);
  return { EngineSim, BikePhysics, RideInput, buildPlaceholder, SPECS };
}

/**
 * 'cal' — a synthetic SoundFrame stream (no physics) holding one ride-layer condition per 2 s window, for
 * calibrating the hub's ride layers (render with --layersOnly 1: engine silenced). Window name in _phase.
 */
export const CAL_WINDOWS = [
  ['dirt40', { speed: 11 }], ['dirt90', { speed: 25 }], ['dirt120', { speed: 33 }], ['gravel60', { speed: 17, surface: 'gravel' }],
  ['asphalt90', { speed: 25, surface: 'asphalt' }], ['spinLaunch', { speed: 2, wheelspin: 1 }], ['spin40', { speed: 11, wheelspin: 0.6 }],
  ['skid50', { speed: 14, skid: true }], ['skidAsphalt50', { speed: 14, skid: true, surface: 'asphalt' }], ['corner70', { speed: 19, lean: 0.6 }],
  ['brakeSlip60', { speed: 17, tyreSlip: 0.2 }], ['water20', { speed: 6, waterDepth: 0.2, surface: 'water' }], ['scrape', { speed: 3, scrape: 1 }],
  ['air', { speed: 20, airborne: true }], ['land', { speed: 18, _land: 1 }], ['land15', { speed: 18, _land: 1.5 }],
];
function recordCal() {
  const frames = [], events = [], marks = {};
  let t = 0;
  for (const [name, o] of CAL_WINDOWS) {
    marks[name] = +t.toFixed(3);
    for (let k = 0; k < 120; k++, t += DT) {
      if (k === 30 && o._land) events.push({ t, type: 'sfx', name: 'land', strength: o._land });
      frames.push({ t, rpm: 0, gear: 0, clutch: 1, throttle: 0, throttleEff: 0, load: 0, speed: o.speed, running: false, limiter: false,
        surface: o.surface || 'dirt', airborne: !!o.airborne, skid: !!o.skid, wheelspin: o.wheelspin || 0, lean: o.lean || 0, scrape: o.scrape || 0,
        tyreSlip: o.tyreSlip || 0, landing: 0, waterDepth: o.waterDepth || 0, timeScale: 1, fired: false, _phase: name });
    }
  }
  return { frames, events, dur: +(t + 0.1).toFixed(3), marks, log: { shifts: [], maxKmh: 120, limiterS: 0, landings: [], skids: 0, airS: 0, wheelspinMax: 1 } };
}

/** One human-keyboard ride; returns { frames, events, dur, marks, log } (marks = scenario phase times). */
function recordRun(S, bike, kind) {
  if (kind === 'cal') return recordCal();
  if (kind === 'cams') {
    // the 'run' ride with the camera cycled like the C key does: listener preset + trackside/orbit spatial stage
    const r = recordRun(S, bike, 'run');
    const T = (k) => (r.marks.wot ?? 3) + k;
    r.events.push({ t: T(1.0), type: 'listener', name: 'rider' }, { t: T(2.5), type: 'listener', name: 'side' }, { t: T(2.5), type: 'spatial', sp: { distance: 63, doppler: true } },
      { t: T(4.0), type: 'spatial', sp: { distance: 4.5, doppler: false } }, { t: T(5.5), type: 'listener', name: 'rear' }, { t: T(5.5), type: 'spatial', sp: null },
      { t: T(7.0), type: 'listener', name: 'rider' }, { t: T(8.5), type: 'listener', name: 'rear' });
    r.events.sort((a, b) => a.t - b.t);
    r.camT = r.events.filter((e) => e.type === 'listener' || e.type === 'spatial').map((e) => +e.t.toFixed(3));
    return r;
  }
  const specs = S.SPECS[bike];
  const model = S.buildPlaceholder({ id: bike, specs });
  const engine = new S.EngineSim(specs, { seed: 7 });
  const ground = new Ground(kind);
  const p = new S.BikePhysics({ geometry: model.geometry, specs, engine, ground });
  p.setAssist?.('arcade');
  p.autoClutch = true;
  p.reset(new THREE.Vector3(0, 0, 0), 0);
  const inp = new S.RideInput(null);
  const red = engine.redlineRpm || 7000;
  const frames = [], events = [], marks = {}, log = { shifts: [], maxKmh: 0, limiterS: 0, landings: [], skids: 0, airS: 0, wheelspinMax: 0 };
  const mark = (k, t) => { if (marks[k] == null) marks[k] = +t.toFixed(3); };
  let kicked = false, phase = 'start', phT = 0, lastShift = -9, downs = 0, landing = 0;
  const keys = new Set();
  const gearUp = () => { if (p.gear === 0) p.setGear(1); else p.shiftUp(); };
  engine.start();
  const T_MAX = kind === 'mix' ? 26 : 30;
  let t = 0;
  for (; t < T_MAX; t += DT) {
    keys.clear();
    const rpm = engine.rpm, v = p.speed;
    phT += DT;
    const go = (ph) => { phase = ph; phT = 0; mark(ph, t); };
    // ── the "player" ──
    if (phase === 'start') { if (engine.running && phT > 1.2) go('idleN'); }
    else if (phase === 'idleN') { if (phT > 1.0) { gearUp(); go('first'); } }
    else if (phase === 'first') { if (phT > 0.35) go('wot'); }
    else if (phase === 'wot') {
      keys.add('KeyW');
      const limiterHold = kind === 'run' && p.gear === 1;
      if ((engine.limiterActive ?? engine.limiter) || rpm > red + 50) log.limiterS += DT;
      const want = limiterHold ? log.limiterS > 0.5 : rpm > red - 250;
      const top = kind === 'run' ? 4 : 3;
      if (want && p.gear < top && t - lastShift > 0.3 && !(p._shiftT > 0)) { gearUp(); lastShift = t; }
      if (p.gear === top) { if (marks.topGear == null) mark('topGear', t); }
      if (kind === 'run' && marks.topGear != null && t - marks.topGear > 1.5) go('overrun');
      if (kind === 'mix' && p.pos.x > 128) go('skid');
    } else if (phase === 'overrun') { if (phT > 2.4) go('brake'); }
    else if (phase === 'brake') {
      keys.add('KeyS');
      if (p.gear > 1 && phT > 0.25 + 0.4 * downs) { p.shiftDown(); downs++; }
      if (v < 0.3 && p.gear <= 1) go('stopIdle');
    } else if (phase === 'stopIdle') {
      if (kind === 'mix') { if (phT > 1.2) break; }
      else if (phT > 1.4) go('clutchRev');
    } else if (phase === 'clutchRev') {
      keys.add('KeyX');
      if ((phT > 0.4 && phT < 0.75) || (phT > 1.35 && phT < 1.85)) keys.add('KeyW');
      if (phT > 2.8) go('end');
    } else if (phase === 'end') { if (phT > 1.4) break; }
    else if (phase === 'skid') {
      // grass: shut off, stamp on the rear brake (locks → skid), then the front, ride slowly through the water
      if (phT < 1.3) { keys.add('Space'); if (phT > 0.2 && phT < 0.9) keys.add('KeyD'); else if (phT >= 0.9) keys.add('KeyA'); }
      else if (v > 18 * KMH) keys.add('KeyS');
      else if (p.pos.x < 190) { keys.add('KeyW'); if (p.gear > 2 && t - lastShift > 0.4) { p.shiftDown(); lastShift = t; } }
      else go('brake');
    }
    // ── RideInput keyboard filters (as in the ride) ──
    inp.down = keys;
    const s = inp.update(DT, { airborne: !p.grounded, speed: p.speed || 0 });
    const pi = p.input;
    pi.throttle = s.throttle; pi.frontBrake = s.frontBrake; pi.rearBrake = s.rearBrake;
    pi.lean = s.steer ?? s.lean ?? 0; pi.pitch = s.pitch || 0; pi.clutch = s.clutch || 0; pi.curvature = null;
    p.step(DT);
    // engine events → playStart / playStop (ride.js _handleEngineEvents)
    for (const ev of engine.takeEvents?.() || []) {
      if (ev === 'crank' || ev === 'kick') { if (ev === 'crank' || !kicked) events.push({ t, type: 'start', kind: engine.startKind }); kicked = ev === 'kick'; }
      else if (ev === 'started') kicked = false;
      else if (ev === 'stalled' || ev === 'stopped') events.push({ t, type: 'stop' });
    }
    // physics events → sfx (ride.js _handlePhysEvents)
    landing = 0;
    for (const ev0 of p.takeEvents?.() || []) {
      const ev = typeof ev0 === 'string' ? { type: ev0 } : ev0;
      if (ev.type === 'shift') { events.push({ t, type: 'sfx', name: 'shift', strength: 1, gear: ev.gear, from: ev.from }); log.shifts.push({ t: +t.toFixed(3), from: ev.from, gear: ev.gear, rpm: Math.round(rpm), cutMs: ev.cutMs }); }
      else if (ev.type === 'neutral') events.push({ t, type: 'sfx', name: 'neutral', strength: 1 });
      else if (ev.type === 'skid') { events.push({ t, type: 'sfx', name: 'skid', strength: ev.strength ?? 1 }); log.skids++; }
      else if (ev.type === 'land') { const im = ev.impact ?? 0; landing = Math.max(landing, im); events.push({ t, type: 'sfx', name: 'land', strength: Math.min(1.5, im / 5) }); log.landings.push({ t: +t.toFixed(3), impact: +im.toFixed(2) }); }
      else if (ev.type === 'crash') { events.push({ t, type: 'sfx', name: 'land', strength: 1.4 }, { t, type: 'sfx', name: 'skid', strength: 1 }); log.crash = +t.toFixed(2); }
    }
    if (!p.grounded) log.airS += DT;
    log.maxKmh = Math.max(log.maxKmh, p.speed / KMH);
    log.wheelspinMax = Math.max(log.wheelspinMax, p.wheelspin ?? 0);
    // SoundFrame exactly as ride.js _sound() builds it (old ride: fewer fields — the old hub ignores the rest anyway)
    frames.push({
      t, rpm: engine.rpm, gear: p.gear, clutch: 1 - (p.engagement ?? 1),
      throttle: engine.running ? Math.max(p.input.throttle, 0) : 0,
      throttleEff: engine.running ? (engine.throttle ?? p.input.throttle) : 0,
      load: engine.load, speed: p.speed, running: engine.running, limiter: engine.limiter,
      surface: p.surface || ground.surface(p.pos.x), airborne: !p.grounded, skid: !!p._skidding,
      wheelspin: p.wheelspin ?? 0, lean: p.lean || 0, scrape: p.scrape ?? 0, landing,
      tyreSlip: Math.max(0, -(p.rear?.contact ? p.rear.kappa || 0 : 0), -(p.front?.contact ? p.front.kappa || 0 : 0)),
      waterDepth: ground.waterDepth(p.pos.x), timeScale: 1, fired: false,
      // not sent to the hub: kept for the analysis
      _x: +p.pos.x.toFixed(2), _phase: phase, _drift: +(p.drift || 0).toFixed(3), _kr: +(p.rear?.kappa || 0).toFixed(3),
    });
  }
  return { frames, events, dur: +(t + 0.25).toFixed(3), marks, log };
}

// ───────────────────────────── 3. metrics ─────────────────────────────
const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
function band(x, lo, hi) {
  const y = new Float32Array(x.length);
  const aH = Math.exp(-2 * Math.PI * lo / FS), aL = Math.exp(-2 * Math.PI * hi / FS);
  let hp = 0, px = 0, lp = 0, hp2 = 0, px2 = 0, lp2 = 0;
  for (let i = 0; i < x.length; i++) {
    hp = aH * (hp + x[i] - px); px = x[i];
    hp2 = aH * (hp2 + hp - px2); px2 = hp;
    lp += (1 - aL) * (hp2 - lp); lp2 += (1 - aL) * (lp - lp2);
    y[i] = lp2;
  }
  return y;
}
const win = (x, t0, t1) => x.subarray(Math.max(0, Math.round(t0 * FS)), Math.max(0, Math.min(x.length, Math.round(t1 * FS))));
const rms = (x) => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / Math.max(1, x.length)); };
const peak = (x) => { let m = 0; for (const v of x) { const a = Math.abs(v); if (a > m) m = a; } return m; };
const r1 = (x) => (Number.isFinite(x) ? +x.toFixed(1) : null);

function shiftMetrics(mono, ts) {
  const hf = band(mono, 1200, 9000), mid = band(mono, 150, 900);
  const pre = (x) => { const a = []; for (let k = 1; k <= 5; k++) a.push(peak(win(x, ts - 0.06 * k - 0.02, ts - 0.06 * (k - 1) - 0.02))); a.sort((p, q) => p - q); return a[2]; };
  return {
    hfJumpDb: r1(db(peak(win(hf, ts, ts + 0.06))) - db(pre(hf))),
    clunkDb: r1(db(peak(win(mid, ts, ts + 0.06))) - db(pre(mid))),
    gapDb: r1(db(rms(win(mono, ts + 0.02, ts + 0.09))) - db(rms(win(mono, ts - 0.3, ts - 0.05)))),
  };
}
/**
 * Clicks, in 0.5 s windows: an isolated one-sample jump (every other step within ±3 samples < 30 % of it) larger than 6× the
 * window's 99.9th-percentile step — a splice / discontinuity. (A thumper's exhaust pulse rises over 3–5 samples and
 * is not counted; rawRatio = plain max step / p99.9 for reference.)
 */
function clicks(L, R, t0, t1) {
  let worst = 0, worstT = 0, over = 0, raw = 0;
  for (let t = t0; t + 0.5 <= t1; t += 0.5) {
    for (const x of [L, R]) {
      const a = Math.max(1, Math.round(t * FS)), b = Math.round((t + 0.5) * FS), d = new Float32Array(b - a);
      for (let i = a; i < b; i++) d[i - a] = Math.abs(x[i] - x[i - 1]);
      const s = Float32Array.from(d).sort(), p = s[Math.floor(s.length * 0.999)] || 1e-9;
      raw = Math.max(raw, s[s.length - 1] / p);
      let r = 0;
      const iso = (i) => { for (let k = -3; k <= 3; k++) if (k && i + k >= 0 && i + k < d.length && d[i + k] >= 0.3 * d[i]) return false; return true; };
      for (let i = 1; i < d.length - 1; i++) if (d[i] > 6 * p && d[i] / p > r && iso(i)) r = d[i] / p;
      if (r > worst) { worst = r; worstT = t; }
      if (r > 6) over++;
    }
  }
  return { worstRatio: r1(worst), at: r1(worstT), windowsOver6: over, rawRatio: r1(raw) };
}
/** Runs of ≥ 10 ms below −70 dBFS (abs) while the engine runs = dropouts. */
function dropouts(mono, frames) {
  const n = Math.round(0.01 * FS);
  let count = 0, run = 0;
  for (let i = 0; i < mono.length; i++) {
    const f = frames[Math.min(frames.length - 1, Math.floor(i / FS / DT))];
    if (Math.abs(mono[i]) < 3e-4 && f?.running) { run++; if (run === n) count++; } else run = 0;
  }
  return count;
}
function phaseLevel(mono, frames, ph, pad = 0.15) {
  const fr = frames.filter((f) => f._phase === ph);
  if (fr.length < 4) return null;
  return r1(db(rms(win(mono, fr[0].t + pad, fr[fr.length - 1].t))));
}
function analyse(L, R, run, extra) {
  const mono = Float32Array.from(L, (v, i) => 0.5 * (v + R[i]));
  const ups = run.events.filter((e) => e.type === 'sfx' && e.name === 'shift' && e.from > 0 && e.gear > e.from).map((e) => e.t);
  const dns = run.events.filter((e) => e.type === 'sfx' && e.name === 'shift' && e.gear < e.from && e.gear > 0).map((e) => e.t);
  const per = ups.map((t) => ({ t: r1(t), ...shiftMetrics(mono, t) }));
  const avg = (a, k) => (a.length ? r1(a.reduce((s, x) => s + (x[k] ?? 0), 0) / a.length) : null);
  const t0 = run.marks.idleN ?? 1;
  const pk = Math.max(peak(L), peak(R));
  let clip = 0; for (let i = 0; i < L.length; i++) if (Math.abs(L[i]) >= 0.999 || Math.abs(R[i]) >= 0.999) clip++;
  // rev limiter: level modulation while on the limiter (std of 20 ms RMS in dB) — a crisp cut is ≥ 3 dB
  const limFr = run.frames.filter((f) => f.limiter && f.gear === 1);
  let limMod = null;
  if (limFr.length > 6) { const a = []; for (let t = limFr[0].t; t < limFr[limFr.length - 1].t - 0.02; t += 0.02) a.push(db(rms(win(mono, t, t + 0.02)))); const m = a.reduce((s, x) => s + x, 0) / a.length; limMod = r1(Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length)); }
  if (run.marks.dirt40 != null) { // cal stream: level per window (RMS / peak dBFS)
    const lv = {};
    for (const [name] of CAL_WINDOWS) { const t0 = run.marks[name]; const x = win(mono, t0 + 0.4, t0 + 1.95); lv[name] = `${r1(db(rms(x)))}/${r1(db(peak(x)))}`; }
    return { cal: lv, mean: {}, levels: {}, clicks: clicks(L, R, 0.2, run.dur - 0.3), peakDb: r1(db(pk)), clipSamples: clip, dropouts: 0, ...extra };
  }
  const camClicks = (run.camT || []).map((t) => ({ t: r1(t), ...clicks(L, R, t - 0.1, t + 0.4) }));
  return {
    camClicks,
    upshifts: per, mean: { hfJumpDb: avg(per, 'hfJumpDb'), clunkDb: avg(per, 'clunkDb'), gapDb: avg(per, 'gapDb') },
    downshifts: dns.map((t) => ({ t: r1(t), ...shiftMetrics(mono, t) })),
    levels: {
      idleN: phaseLevel(mono, run.frames, 'idleN'), wot: phaseLevel(mono, run.frames, 'wot', 0.5), overrun: phaseLevel(mono, run.frames, 'overrun'),
      brake: phaseLevel(mono, run.frames, 'brake'), stopIdle: phaseLevel(mono, run.frames, 'stopIdle', 0.4), clutchRev: phaseLevel(mono, run.frames, 'clutchRev'),
      skid: phaseLevel(mono, run.frames, 'skid'),
    },
    limiterModDb: limMod,
    peakDb: r1(db(pk)), clipSamples: clip,
    clicks: clicks(L, R, t0, run.dur - 0.3), dropouts: dropouts(mono, run.frames),
    ...extra,
  };
}

// ───────────────────────────── 2. render ─────────────────────────────
async function renderAll(jobs) {
  const { createServer } = await import('vite');
  const puppeteer = (await import('puppeteer-core')).default;
  const lock = await import('./chrome-lock.mjs');
  const release = await lock.acquireChromeSlot();
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...lock.GPU_ARGS, '--autoplay-policy=no-user-gesture-required'] });
  const dec = (b64) => { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  try {
    const page = await browser.newPage();
    page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) console.log(`  [page ${m.type()}] ${m.text().slice(0, 240)}`); });
    page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`));
    await page.goto(`${base}tools/ride-sound.html`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction('window.__rsReady === true', { timeout: 90000 });
    for (const j of jobs) {
      const t0 = Date.now();
      const runJ = { frames: j.run.frames.map(({ _x, _phase, _drift, _kr, ...f }) => f), events: j.run.events, dur: j.run.dur };
      const r = await page.evaluate((run, o) => window.renderRide(run, o), runJ, { variant: j.variant, bike: j.bike, exhaust: j.exhaust, listener: j.listener, root: SRC[j.variant], layersOnly: opt.layersOnly === '1' });
      if (r.error) { console.log(`  ${j.key}: ${r.error}`); j.result = { error: r.error }; continue; }
      j.L = dec(r.L); j.R = dec(r.R);
      j.info = { engine: r.engine, mode: r.mode, layered: r.layered, landLayered: r.landLayered, exhaust: r.exhaust, afterfires: r.afterfires, misfires: r.misfires, renderMs: Date.now() - t0 };
      j.done?.(j);
    }
  } finally {
    await browser.close(); await server.close(); release?.();
  }
}

// ───────────────────────────── main ─────────────────────────────
fs.mkdirSync(path.join(OUT, 'streams'), { recursive: true });
const report = { date: new Date().toISOString(), opt, runs: {} };
const jobs = [];
for (const variant of VARIANTS) {
  const S = await loadSim(variant);
  for (const bike of BIKES) for (const scen of SCENS) {
    const run = recordRun(S, bike, scen);
    const key = `${bike}/${variant}_${scen}`;
    fs.writeFileSync(path.join(OUT, 'streams', `${bike}_${variant}_${scen}.json`), JSON.stringify(run));
    const L = run.log;
    console.log(`${key.padEnd(22)} ${run.dur.toFixed(1)} s  top ${L.maxKmh.toFixed(0)} km/h  shifts ${L.shifts.map((s) => `${s.from}>${s.gear}@${s.t.toFixed(2)}`).join(' ')}  limiter ${L.limiterS.toFixed(2)} s  air ${L.airS.toFixed(2)} s  land ${L.landings.map((l) => l.impact).join(',')}  skid ev ${L.skids}  spin ${L.wheelspinMax.toFixed(2)}${L.crash != null ? `  CRASH@${L.crash}` : ''}`);
    report.runs[key] = { log: L, marks: run.marks, dur: run.dur, renders: {} };
    const exId = opt.exhaust === 'stock' ? null : opt.exhaust;
    for (const listener of LISTENERS) jobs.push({ key: `${key}_${listener}`, bike, variant, scen, listener, exhaust: exId, run, rep: report.runs[key] });
  }
}
if (opt.render !== '0') {
  for (const j of jobs) j.done = (jj) => {
    const file = path.join(OUT, jj.bike, `${jj.variant}_${jj.scen}_${jj.listener}.wav`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const a = analyse(jj.L, jj.R, jj.run, jj.info);
    writeWav(file, jj.L, jj.R, FS);
    if (opt.png !== '0') spectrogramPng(file.replace(/\.wav$/, '.png'), Float32Array.from(jj.L, (v, i) => 0.5 * (v + jj.R[i])), FS);
    jj.rep.renders[jj.listener] = { file: path.relative(ROOT, file), ...a };
    if (a.cal) { console.log(`  ${jj.key.padEnd(28)} ${Object.entries(a.cal).map(([k, v]) => `${k} ${v}`).join(' · ')} · click ${a.clicks.worstRatio} · land layers ${a.landLayered}`); return; }
    console.log(`  ${jj.key.padEnd(28)} ${a.engine}/${a.mode} ex ${a.exhaust}  shift hf ${a.mean.hfJumpDb} clunk ${a.mean.clunkDb} gap ${a.mean.gapDb} dB · lim mod ${a.limiterModDb} dB · pops ${a.afterfires} · lvl idle ${a.levels.idleN} wot ${a.levels.wot} over ${a.levels.overrun} stop ${a.levels.stopIdle} clutch ${a.levels.clutchRev} · peak ${a.peakDb} clip ${a.clipSamples} · click ${a.clicks.worstRatio}@${a.clicks.at} · drop ${a.dropouts} · ${a.renderMs} ms`);
    jj.L = jj.R = null;
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  };
  await renderAll(jobs);
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
writeMd();
console.log(`→ ${OUT}`);

function writeMd() {
  const L = ['# Ride sound captures', '', `${report.date} · \`node tools/ride-sound.mjs ${args.join(' ')}\``, '',
    'new = current src (overhauled controller + hub), old = build/oldsrc/src (pre-overhaul). Each rendered offline through its own SoundHub (physical engine worklet, stock exhaust unless noted).',
    'hfJump = how far the shift transient sticks out above the engine (> 1.2 kHz, dB); gap = torque-cut dip (dB); limiter mod = level modulation on the limiter; pops = exhaust afterfires (overrun).', '',
    '| bike | variant/scen | listener | top km/h | shifts | hfJump | clunk | gap | lim mod | pops | idle | WOT | overrun | stop idle | clutch rev | skid | peak | click | drop |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const [k, r] of Object.entries(report.runs)) {
    for (const [ls, a] of Object.entries(r.renders)) {
      if (a.error) { L.push(`| ${k} | | ${ls} | error ${a.error} |`); continue; }
      if (a.cal) { L.push(`| ${k} | cal | ${ls} | ${Object.entries(a.cal).map(([n, v]) => `${n} ${v}`).join(' · ')} |`); continue; }
      const [bike, vs] = k.split('/');
      L.push(`| ${bike} | ${vs} | ${ls} | ${r.log.maxKmh.toFixed(0)} | ${r.log.shifts.filter((s) => s.from > 0 && s.gear > s.from).length} | ${a.mean.hfJumpDb} | ${a.mean.clunkDb} | ${a.mean.gapDb} | ${a.limiterModDb ?? '–'} | ${a.afterfires ?? '–'} | ${a.levels.idleN} | ${a.levels.wot} | ${a.levels.overrun ?? '–'} | ${a.levels.stopIdle ?? '–'} | ${a.levels.clutchRev ?? '–'} | ${a.levels.skid ?? '–'} | ${a.peakDb} | ${a.clicks.worstRatio} | ${a.dropouts} |`);
    }
  }
  fs.writeFileSync(path.join(OUT, 'report.md'), L.join('\n') + '\n');
}
