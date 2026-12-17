// A/B of the gear-change sound: old EngineSound synth (thumper.worklet.js) vs the physical model
// (src/audio/physical/model.js) vs physical + the old shift clunk layered on top (what the app's
// SoundHub does when `shiftLayer` is on). Drives the REAL ride code path offline in Node:
// BikePhysics + EngineSim on flat dirt, WOT from standstill, 1 → 2 → 3 (shifts at ~88 % of the
// redline, like a rider would), then the throttle shut. The control vector sent to the sound every
// frame is computed exactly like src/sim/ride.js does; physics 'shift' events become sfx('shift').
//
//   node tools/shift-ab.mjs [--bike dr650se] [--exhaust dr650se-stock] [--listener rear] [--out DIR] [--png] [--browser]
//
// --browser additionally renders the same control stream through the app's real SoundHub in headless Chrome
// (tools/shift-ab.html: AudioWorklet + master chain + compressor + the layered clunk as AudioBufferSource +
// ride ambience, OfflineAudioContext) → <bike>_shift_browser_{old,phys,phys+layer}.wav, same metrics.
//
// Writes <out>/<bike>_shift_{old,phys,phys+layer}.wav (+ .png spectrograms) and prints per-shift
// transient metrics:
//   hfJumpDb   — peak of the >1.2 kHz band in the 0–60 ms after the shift vs its RMS in the 300 ms before
//                (how much the clunk sticks out of the engine — "crispness")
//   gapDb      — RMS of the 20–90 ms after the shift vs before (the torque-cut dip you feel/hear)
//   clunkDb    — peak of the 150–900 Hz band in the 0–60 ms after vs before (the body of the clunk)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as THREE from 'three';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics } from '../src/sim/physics.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';
import { SPECS } from '../src/data/specs.js';
import { ThumperSynth } from '../src/audio/thumper.worklet.js';
import { buildVoice } from '../src/audio/voices.js';
import { PhysicalEngine } from '../src/audio/physical/model.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { writeWav, spectrogramPng } from './audio-analyze.mjs';
import { renderLegacySfx, LEGACY_SFX_GAIN, LISTENER_SFX_SCALE } from '../src/ui/sound-layers.js';

const args = process.argv.slice(2);
const opt = { bike: 'dr650se', exhaust: '', listener: 'rear', out: path.join(os.tmpdir(), 'tg-shift-ab'), png: false, layer: '' };
for (let i = 0; i < args.length; i++) { const a = args[i].replace(/^--/, ''); if (a === 'png' || a === 'browser') opt[a] = true; else opt[a] = args[++i]; }
const FS = 48000, DT = 1 / 60;
fs.mkdirSync(opt.out, { recursive: true });

// ── 1. ride the bike: record the per-frame sound control stream + sfx events ──
class FlatGround { height() { return 0; } surface() { return 'dirt'; } }
export function recordShiftRun(bike) {
  const specs = SPECS[bike];
  const model = buildPlaceholder({ id: bike, specs });
  const engine = new EngineSim(specs, { seed: 7 });
  const p = new BikePhysics({ geometry: model.geometry, specs, engine, ground: new FlatGround() });
  p.setAssist?.('arcade');
  p.autoClutch = true;
  p.reset(new THREE.Vector3(0, 0, 0), 0);
  const red = engine.redlineRpm || specs.engine.redline_rpm || 7000;
  const frames = [], events = [];
  let t = 0, shifts = 0;
  engine.start();
  events.push({ t: 0, type: 'start', kind: engine.startKind || (specs.engine.starter === 'kick' ? 'kick' : 'electric') });
  let T = 14, tThird = -1;
  for (let i = 0; t < T; i++, t += DT) {
    const pi = p.input;
    pi.lean = 0; pi.pitch = 0; pi.frontBrake = 0; pi.rearBrake = 0; pi.clutch = 0; pi.curvature = 0;
    // WOT from 2.2 s; 1.6 s after the 2→3 shift the throttle is shut, then 1.4 s of roll-off
    pi.throttle = engine.running && t > 2.2 && (tThird < 0 || t < tThird + 1.6) ? 1 : 0;
    if (t > 2.0 && p.gear === 0 && engine.running) p.setGear(1);
    if (p.gear >= 1 && p.gear < 3 && engine.rpm > red * 0.88 && (p._shiftT || 0) <= 0) p.shiftUp();
    if (p.gear === 3 && tThird < 0) { tThird = t; T = Math.min(T, t + 3.0); }
    p.step(DT);
    for (const ev of engine.takeEvents?.() || []) events.push({ t, type: 'engine', name: ev });
    for (const ev of p.takeEvents?.() || []) {
      if (ev.type === 'shift') { events.push({ t, type: 'sfx', name: 'shift', gear: ev.gear }); if (ev.gear >= 2) shifts = Math.max(shifts, ev.gear - 1); }
      else if (ev.type === 'neutral') events.push({ t, type: 'sfx', name: 'neutral' });
    }
    // exactly what ride.js → sound.update() sends
    frames.push({
      t, surface: 'dirt', airborne: false, rpm: engine.rpm, throttle: engine.running ? Math.max(p.input.throttle, 0) : 0, throttleEff: engine.running ? engine.throttle : 0, load: engine.load, gear: p.gear,
      clutch: 1 - (p.engagement ?? 1), speed: p.speed, running: engine.running, limiter: engine.limiter,
    });
  }
  return { frames, events, dur: Math.min(t, T), specs };
}

// ── 2. renderers ──
function renderOld(bike, run, { sfxOnly = false } = {}) {
  const synth = new ThumperSynth(FS, 0xC0FFEE);
  synth.applyVoice(buildVoice(bike, SPECS[bike]));
  const N = Math.round(run.dur * FS), L = new Float32Array(N), R = new Float32Array(N);
  const per = Math.round(FS * DT);
  let ei = 0;
  for (let f = 0, i = 0; i < N; f++, i += per) {
    const c = run.frames[Math.min(f, run.frames.length - 1)];
    while (ei < run.events.length && run.events[ei].t <= c.t + 1e-9) {
      const e = run.events[ei++];
      if (e.type === 'sfx') synth.event({ type: 'sfx', name: e.name, strength: 1 });
      else if (e.type === 'start' && !sfxOnly) synth.event({ type: 'start', kind: e.kind });
    }
    if (sfxOnly) synth.setParams(0, 0, 0, c.gear, c.clutch, c.speed, 0, 0);
    else synth.setParams(c.rpm, c.throttle, c.load, c.gear, c.clutch, c.speed, c.running ? 1 : 0, c.limiter ? 1 : 0);
    synth.render(L, R, i, Math.min(per, N - i));
  }
  return { L, R };
}

function renderPhys(bike, run, exhaust, listener, { effThrottle = true } = {}) {
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: exhaust || `${bike}-stock`, listener });
  const m = new PhysicalEngine(FS, 7);
  m.configure(cfg); m.setMode('follow');
  const N = Math.round(run.dur * FS), L = new Float32Array(N), R = new Float32Array(N);
  let ei = 0;
  for (let i = 0; i < N; i += 128) {
    const t = i / FS, f = Math.min(run.frames.length - 1, Math.floor(t / DT));
    const c = run.frames[f];
    while (ei < run.events.length && run.events[ei].t <= t + 1e-9) {
      const e = run.events[ei++];
      if (e.type === 'sfx') m.event({ type: 'sfx', name: e.name, strength: 1 });
      else if (e.type === 'start') m.event({ type: 'start', kind: e.kind });
    }
    m.setControls(c.rpm, effThrottle ? c.throttleEff : c.throttle, c.load, c.gear, c.clutch, c.speed, c.running ? 1 : 0, c.limiter ? 1 : 0);
    m.c.loadTorque = 0; m.c.extraInertia = 0;
    m.render(L, R, i, Math.min(128, N - i));
  }
  return { L, R };
}

// ── 3. metrics ──
const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
function band(x, lo, hi) {
  // 2nd-order-ish band: one-pole HP at lo then one-pole LP at hi, run twice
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
const win = (x, t0, t1) => x.subarray(Math.max(0, Math.round(t0 * FS)), Math.min(x.length, Math.round(t1 * FS)));
const rms = (x) => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / Math.max(1, x.length)); };
const peak = (x) => { let m = 0; for (const v of x) { const a = Math.abs(v); if (a > m) m = a; } return m; };
export function shiftMetrics(L, R, shiftTimes) {
  const mono = new Float32Array(L.length); for (let i = 0; i < L.length; i++) mono[i] = 0.5 * (L[i] + R[i]);
  const hf = band(mono, 1200, 9000), mid = band(mono, 150, 900);
  // typical 60 ms-window HF peak of the engine just before the shift (median of 5 windows)
  const pre = (x, ts) => { const a = []; for (let k = 1; k <= 5; k++) a.push(peak(win(x, ts - 0.06 * k - 0.02, ts - 0.06 * (k - 1) - 0.02))); a.sort((p, q) => p - q); return a[2]; };
  return shiftTimes.map((ts) => ({
    t: +ts.toFixed(2),
    hfJumpDb: +(db(peak(win(hf, ts, ts + 0.06))) - db(pre(hf, ts))).toFixed(1),
    clunkDb: +(db(peak(win(mid, ts, ts + 0.06))) - db(pre(mid, ts))).toFixed(1),
    gapDb: +(db(rms(win(mono, ts + 0.02, ts + 0.09))) - db(rms(win(mono, ts - 0.3, ts - 0.05)))).toFixed(1),
  }));
}
const mean = (a, k) => +(a.reduce((s, x) => s + x[k], 0) / Math.max(1, a.length)).toFixed(1);

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const bike = opt.bike;
  const run = recordShiftRun(bike);
  const shifts = run.events.filter((e) => e.type === 'sfx' && e.name === 'shift' && e.gear >= 2).map((e) => e.t);
  console.log(`${bike}: shifts at ${shifts.map((t) => t.toFixed(2)).join(', ')} s; gears ${[...new Set(run.frames.map((f) => f.gear))].join(',')}; top ${(Math.max(...run.frames.map((f) => f.speed)) * 3.6).toFixed(0)} km/h`);
  const old = renderOld(bike, run);
  const phys = renderPhys(bike, run, opt.exhaust, opt.listener);
  const physRider = renderPhys(bike, run, opt.exhaust, opt.listener, { effThrottle: false });
  // layered = what SoundHub plays: physical engine (× the 'comfort' trim 2.0, as the browser chain does before the
  // compressor) + the old synth's high-passed clunk one-shot (src/ui/sound-layers.js) at LEGACY_SFX_GAIN × listener scale
  const TRIM = 2.0;
  const clunk = renderLegacySfx(bike, SPECS[bike], 'shift', FS);
  const g = (opt.layer !== '' ? +opt.layer : LEGACY_SFX_GAIN.shift) * (LISTENER_SFX_SCALE[opt.listener] ?? 1);
  const lay = { L: Float32Array.from(phys.L, (v) => TRIM * v), R: Float32Array.from(phys.R, (v) => TRIM * v) };
  for (const e of run.events) {
    if (!(e.type === 'sfx' && e.name === 'shift')) continue;
    const a0 = Math.round(e.t * FS);
    for (let i = 0; i < clunk.L.length && a0 + i < lay.L.length; i++) { lay.L[a0 + i] += g * clunk.L[i]; lay.R[a0 + i] += g * clunk.R[i]; }
  }
  const lvl = (S) => rms(win(Float32Array.from(S.L, (v, i) => 0.5 * (v + S.R[i])), 2.5, run.dur - 0.5));
  const out = {};
  for (const [name, S] of [['old', old], ['phys-riderthr', physRider], ['phys', phys], ['phys+layer', lay]]) {
    // normalise each file to the same RMS over the ride (so a listener compares character, not loudness)
    const g = 0.12 / Math.max(1e-9, lvl(S));
    const L = Float32Array.from(S.L, (v) => v * g), R = Float32Array.from(S.R, (v) => v * g);
    const file = path.join(opt.out, `${bike}_shift_${name}.wav`);
    writeWav(file, L, R, FS);
    if (opt.png) spectrogramPng(file.replace(/\.wav$/, '.png'), Float32Array.from(L, (v, i) => 0.5 * (v + R[i])), FS);
    const m = shiftMetrics(L, R, shifts);
    out[name] = { file, perShift: m, mean: { hfJumpDb: mean(m, 'hfJumpDb'), clunkDb: mean(m, 'clunkDb'), gapDb: mean(m, 'gapDb') } };
    console.log(`${name.padEnd(11)} hfJump ${String(out[name].mean.hfJumpDb).padStart(5)} dB  clunk ${String(out[name].mean.clunkDb).padStart(5)} dB  gap ${String(out[name].mean.gapDb).padStart(5)} dB   ${JSON.stringify(m)}`);
  }
  if (opt.browser) out.browser = await renderInBrowser(bike, run, shifts);
  fs.writeFileSync(path.join(opt.out, `${bike}_shift_ab.json`), JSON.stringify({ bike, exhaust: opt.exhaust || `${bike}-stock`, listener: opt.listener, shifts, layerGain: g, results: out }, null, 1));
  console.log(`→ ${opt.out}`);
}

// ── browser render through the real SoundHub (headless Chrome, GPU slot via tools/chrome-lock.mjs) ──
async function renderInBrowser(bike, run, shifts) {
  const { createServer } = await import('vite');
  const puppeteer = (await import('puppeteer-core')).default;
  const lock = await import('./chrome-lock.mjs');
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  const release = await lock.acquireChromeSlot();
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...lock.GPU_ARGS, '--autoplay-policy=no-user-gesture-required'] });
  const res = {};
  try {
    const page = await browser.newPage();
    page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) console.log(`  [page ${m.type()}] ${m.text()}`); });
    page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`));
    await page.goto(`${base}tools/shift-ab.html`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction('window.__shiftReady === true', { timeout: 60000 });
    const dec = (b64) => { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
    const runJ = { frames: run.frames, events: run.events, dur: run.dur };
    for (const [name, o] of [['old', { engine: 'legacy' }], ['phys', { engine: 'physical', layer: false }], ['phys+layer', { engine: 'physical', layer: true }]]) {
      const r = await page.evaluate((run, o) => window.renderShift(run, o), runJ, { ...o, bike, exhaust: opt.exhaust || null, listener: opt.listener });
      const L = dec(r.L), R = dec(r.R);
      const file = path.join(opt.out, `${bike}_shift_browser_${name}.wav`);
      writeWav(file, L, R, FS);
      if (opt.png) spectrogramPng(file.replace(/\.wav$/, '.png'), Float32Array.from(L, (v, i) => 0.5 * (v + R[i])), FS);
      const m = shiftMetrics(L, R, shifts);
      let pk = 0; for (let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
      res[name] = { file, engine: r.engine, mode: r.mode, layered: r.layered, peakDb: +(20 * Math.log10(pk + 1e-12)).toFixed(1), perShift: m, mean: { hfJumpDb: mean(m, 'hfJumpDb'), clunkDb: mean(m, 'clunkDb'), gapDb: mean(m, 'gapDb') } };
      console.log(`browser ${name.padEnd(11)} (${r.engine}/${r.mode}, ${r.layered} layered) hfJump ${String(res[name].mean.hfJumpDb).padStart(5)} dB  clunk ${String(res[name].mean.clunkDb).padStart(5)} dB  gap ${String(res[name].mean.gapDb).padStart(5)} dB  peak ${res[name].peakDb} dBFS`);
    }
  } finally {
    await browser.close(); await server.close(); release?.();
  }
  return res;
}
