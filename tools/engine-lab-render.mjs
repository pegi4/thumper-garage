// Offline renders of the PHYSICAL engine model (src/audio/physical/model.js) to WAV.
//   node tools/engine-lab-render.mjs [--bikes xr650r,...] [--scen idle,rev,decel,start] [--ex auto|all|id,id]
//        [--out audio-samples/physical] [--listener rear] [--fs 48000] [--seed 7] [--quality high|low|verylow]
//   --bikes lab   renders the sound-only Engine Lab bikes (LAB_BIKES: multi-cylinder / graph-network engines, multicyl.js)
// Writes <out>/<bike>_<exhaust>_<scenario>.wav (16-bit stereo) and <out>/index.json (levels, peaks, stats).
// Loudness is NOT normalised: one fixed master gain (model.MASTER_GAIN) for every bike and exhaust, so a louder
// exhaust is louder in the file. Scenario drivers are exported for tools/engine-lab-test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MASTER_GAIN } from '../src/audio/physical/model.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { SPECS } from '../src/data/specs.js';
import { parseKit, kitLabel } from '../src/audio/physical/kits-2t.js';

export const BIKES = ['xr650r', 'xr650l', 'nx650', 'xt600', 'dr650se'];
// stock + aftermarket choices for the sample library (real Akrapovič only exists for the XR650R)
export const SAMPLE_EXHAUSTS = {
  xr650r: ['xr650r-stock', 'xr650r-akrapovic-ti-slipon', 'xr650r-whitebros-eseries', 'xr650r-fmf-q4'],
  xr650l: ['xr650l-stock', 'xr650l-akrapovic-style-virtual', 'xr650l-supertrapp-ids2', 'xr650l-fmf-q4'],
  nx650: ['nx650-stock', 'nx650-akrapovic-style-virtual', 'nx650-gpr-midline-2in1'],
  xt600: ['xt600-stock', 'xt600-akrapovic-style-virtual', 'xt600-supertrapp-4in-universal'],
  dr650se: ['dr650se-stock', 'dr650-akrapovic-style-virtual', 'dr650-fmf-powercore4', 'dr650-fmf-q4'],
};
// sound-only Engine Lab bikes (bikes.js LAB_ENGINES): exhaust networks from src/audio/physical/networks.js
export const LAB_BIKES = ['f900xr', 'fz6', 'sx125', 'sm610', 'tomos_a35', 'tomos_apn6', 'tomos_d7'];
export const LAB_EXHAUSTS = {
  // F 900 XR / FZ6: stock + the real slip-ons with the most research behind them (networks-multi.js); dB killers in
  f900xr: ['f900xr-stock', 'f900xr-akrapovic-ti', 'f900xr-leovince-factory-s', 'f900xr-sc-conic', 'f900xr-arrow-indy-race', 'f900xr-decat'],
  fz6: ['fz6-stock', 'fz6-leovince-lvone', 'fz6-twobrothers-m2', 'fz6-gpr-ghost', 'fz6-akrapovic-style-virtual', 'fz6-decat'],
  // SX 125: E4 stock (default), E5 stock, a homologated slip-on (dB killer in) and the louder non-homologated one;
  // SM 610 i.e.: Euro 3 stock, the OEM off-road FULL POWER can, a GPR megaphone slip-on and the reverse-flow X3 (networks-singles.js)
  sx125: ['sx125-stock', 'sx125-stock-e5', 'sx125-arrow-thunder', 'sx125-leovince-lv-one-evo'],
  sm610: ['sm610-stock', 'sm610-fullpower', 'sm610-gpr-furore-nero', 'sm610-leovince-x3'],
  // Tomos two-strokes (twostroke.js, networks-2t.js): stock baffled silencer, baffle out, the Tomos-specific dealer
  // chambers (Tecno Bullet, LeoVince SiTo homologated, Homoet P4 / 4P, 15SLC), the protikonus and generated chambers
  tomos_a35: ['tomos_a35-stock', 'tomos_a35-nobaffle', 'tomos_a35-tecno-bullet', 'tomos_a35-leovince-sito', 'tomos_a35-homoet-p4', 'tomos_a35-chamber', 'tomos_a35-chamber-open'],
  tomos_apn6: ['tomos_apn6-stock', 'tomos_apn6-nobaffle', 'tomos_apn6-protikonus', 'tomos_apn6-15slc', 'tomos_apn6-homoet4p', 'tomos_apn6-chamber'],
  tomos_d7: ['tomos_d7-chamber', 'tomos_d7-homoet6p', 'tomos_d7-homoet6p-open'],
};

/**
 * Scenario drivers. Each returns { dur, mode, setup(m), at(t, m) } where at() is called every 128-sample
 * block and returns the control vector [rpm, throttle, load, gear, clutch, speed, running, limiter].
 */
export function scenario(name, eng) {
  const idle = eng.idle, lim = eng.limiter;
  const kind = eng.starter === 'kick' ? 'kick' : 'electric';
  switch (name) {
    case 'idle': return {
      dur: 5, mode: 'free',
      setup(m) { m.w = idle * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); },
      at() { return [0, 0, 0, 0, 1, 0, 1, 0]; },
    };
    case 'rev': return {
      // free-revving in neutral: two blips, then hold WOT into the rev limiter, snap shut
      dur: 6.5, mode: 'free',
      setup(m) { m.w = idle * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); },
      at(t) {
        let thr = 0;
        if (t > 0.8 && t < 1.05) thr = 0.55;
        else if (t > 1.9 && t < 2.2) thr = 0.8;
        else if (t > 3.0 && t < 4.6) thr = 1;
        return [0, thr, 0, 0, 1, 0, 1, 0];
      },
    };
    case 'decel': return {
      // riding: WOT pull in 3rd (pipe gets hot), then throttle shut and the bike drags the engine down → overrun burble/pops
      dur: 6.5, mode: 'follow',
      setup(m) { m.w = 3000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); },
      at(t) {
        const top = Math.min(lim - 600, 6200);
        if (t < 2.0) { const r = 3000 + (top - 3000) * (t / 2.0); return [r, 1, 0.9, 3, 1, 15 + 10 * t, 1, 0]; }
        if (t < 5.2) { const f = (t - 2.0) / 3.2; return [top - (top - 1900) * f, 0, -0.6, 3, 1, 35 - 18 * f, 1, 0]; }
        const f = Math.min(1, (t - 5.2) / 0.5); return [1900 - (1900 - idle) * f, 0, 0, 0, 0.3, 17, 1, 0];
      },
    };
    case 'start': return {
      // stopped → kick or electric start → warm idle → blip → kill switch → run-down
      dur: 8, mode: 'free',
      setup(m) { m.w = 0; m.th = 1.1 * Math.PI; m.primeCylinder(); m.event({ type: 'warm', value: 0 }); m.Tport = 420; },
      at(t, m) {
        if (t >= 0.4 && !m._started) { m._started = true; m.event({ type: 'start', kind }); }
        if (t >= 6.4 && !m._killed) { m._killed = true; m.event({ type: 'stop' }); }
        const thr = t > 4.6 && t < 4.95 ? 0.6 : 0;
        return [0, thr, 0, 0, 1, 0, 1, 0];
      },
    };
    case 'sweep': return {
      // dyno-style WOT sweep ("coming on the pipe"): rpm imposed (follow mode, the model adds the in-cycle physics) from
      // 0.55 × the power rpm to just under the limiter over 9 s at full load, a 1 s hold, then throttle shut back to idle
      dur: 12, mode: 'follow',
      setup(m) { m.w = sweepLo(eng) * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); },
      at(t) {
        const lo = sweepLo(eng), hi = sweepHi(eng);
        if (t < 0.6) return [lo, 0.4, 0.4, 3, 1, 15, 1, 0];
        if (t < 9.6) { const f = (t - 0.6) / 9; return [lo + (hi - lo) * f, 1, 1, 3, 1, 15 + 30 * f, 1, 0]; }
        if (t < 10.6) return [hi, 1, 1, 3, 1, 45, 1, 0];
        const f = Math.min(1, (t - 10.6) / 1.2); return [hi - (hi - idle) * f, 0, -0.5, 3, f > 0.8 ? 0.3 : 1, 45 - 20 * f, 1, 0];
      },
    };
    case 'roll': return rollScenario(eng);
    default: throw new Error(`unknown scenario ${name}`);
  }
}

const sweepLo = (e) => Math.max(e.idle + 600, Math.round(0.55 * (e.powerRpm || 0.7 * e.redline) / 100) * 100);
const sweepHi = (e) => Math.round((e.limiter - 300) / 100) * 100;

/**
 * Rolling road: the bike on the rollers from a standstill, full throttle through the gears, then throttle shut and a coast-
 * down with light braking to a stop.
 *   • two-speed centrifugal automatic (drive.type 'auto2'): the engine model runs its own driveline (twostroke.js: clutch 1
 *     slips at the stall speed, clutch 2 bites at ≈ 19 km/h with the rpm drop, both release on the coast-down)
 *   • manual: a block-rate driveline here — vehicle speed state, a friction clutch (capacity ramps in over 0.35 s after each
 *     shift, tanh-regularised slip), road load, shifts at the power rpm × 1.12 with the throttle closed for 0.25 s
 * Vehicle (bikes.js drive block): mass incl. rider, roll-out, CdA, Crr — all EST.
 */
function rollScenario(eng) {
  const dr = eng.drive || {}, idle = eng.idle;
  if (dr.type === 'auto2') return {
    dur: 28, mode: 'free',
    setup(m) { m.w = idle * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); },
    at(t, m) {
      if (t >= 20.5 && !m._brk) { m._brk = true; m.event({ type: 'road', brake: 220 }); }
      const thr = t < 1.5 ? 0 : t < 19 ? 1 : 0;
      return [0, thr, 0, 1, 1, m.adV || 0, 1, 0, 0, 0];
    },
  };
  const M = dr.mass || 130, rw = (dr.rollout || 1.8) / (2 * Math.PI), cdA = dr.cdA || 0.45, crr = dr.crr || 0.018, eta = dr.eta || 0.9;
  const fd = eng.finalDrive, fin = (typeof fd === 'number' ? fd : fd && fd.front ? fd.rear / fd.front : 0) || 3, prim = +eng.primaryRatio || 1;
  const nG = (eng.ratios || [1]).length, R = (g) => prim * eng.ratios[Math.min(g, nG) - 1] * fin;
  const shiftRpm = Math.min(eng.limiter - 400, Math.round(1.12 * (eng.powerRpm || 0.75 * eng.redline)));
  const st = { v: 0, g: 1, capT: 0, shiftT: -1, phase: 'idle' };
  return {
    dur: 30, mode: 'free',
    setup(m) { m.w = idle * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); },
    at(t, m) {
      const dt = 128 / 48000, w = m.w, rpm = w * 30 / Math.PI;
      let thr = 0, gear = st.g;
      if (t < 1.2) { gear = 0; st.capT = 0; }
      else if (t < 21) {
        thr = 1;
        if (st.shiftT < 0 && rpm > shiftRpm && st.g < nG && st.capT >= 1 && t - (st.lastShift || 0) > 0.8) { st.shiftT = 0; st.lastShift = t; }
        if (st.shiftT >= 0) { st.shiftT += dt; thr = 0; st.capT = 0; if (st.shiftT > 0.12 && st.g < nG && st.shiftT - dt <= 0.12) { st.g++; m._shifts = (m._shifts || 0) + 1; } if (st.shiftT > 0.25) st.shiftT = -1; }
        // launch: slipping clutch at ~ idle + 1500 rpm until the bike moves
      } else { thr = 0; if (st.v * 3.6 < 8) { gear = 0; } }
      // clutch capacity: let out over 0.35 s (launch: 0.8 s), 0 while shifting
      const tau = st.g === 1 && st.v < 3 ? 0.8 : 0.35;
      if (gear > 0 && st.shiftT < 0) st.capT = Math.min(1, st.capT + dt / tau);
      const Rg = R(Math.max(1, st.g)), wv = st.v * Rg / rw;
      const cap = gear > 0 ? 14 * st.capT * st.capT : 0, eps = 25;
      const Tc = cap * Math.tanh((w - wv) / eps);
      const brake = t > 23 ? 70 : 0;
      const Fw = Tc * Rg / rw * (Tc > 0 ? eta : 1);
      const Fr = crr * M * 9.81 * (st.v > 0.05 ? 1 : 0) + 0.6 * cdA * st.v * st.v + (st.v > 0.05 ? brake : 0);
      st.v = Math.max(0, st.v + (Fw - Fr) / (M + 0.25 / (rw * rw)) * dt);
      return [0, thr, 0, gear, 1, st.v, 1, 0, Tc, 1e-9]; // extraInertia ≈ 0 (> 0 disables the model's reflected-inertia default): the clutch torque carries the bike
    },
  };
}

/** Render one scenario; returns { L, R, fs, model, frames } */
export function renderScenario(bike, exhaust, scen, { fs = 48000, seed = 7, listener = 'rear', intake = null, knobs = {}, onBlock = null, quality = 'high', physics = null, kit = null } = {}) {
  // Keep the calibrated 2018–20 SX reference for old render jobs.
  const specs = bike === 'sx125' && exhaust !== 'sx125-stock-e5' ? null : SPECS[bike];
  const cfg = compileConfig(bike, specs, { exhaust, intake, knobs, listener, kit });
  const m = createEngine(fs, seed, cfg); // single-cylinder configs: the untouched PhysicalEngine
  m.configure(cfg);
  if (physics) m.setPhysics(physics);
  if (m.setQuality) m.setQuality(quality);
  const sc = scenario(scen, cfg.engine);
  m.setMode(sc.mode);
  sc.setup(m);
  const N = Math.round(sc.dur * fs), L = new Float32Array(N), R = new Float32Array(N);
  const B = 128;
  for (let i = 0; i < N; i += B) {
    const n = Math.min(B, N - i);
    const c = sc.at(i / fs, m);
    m.setControls(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]);
    if (sc.mode === 'free') m.c.loadTorque = c.length > 8 ? c[8] : 0;
    if (c.length > 9) m.c.extraInertia = c[9];
    m.render(L, R, i, n);
    if (onBlock) onBlock(m, i / fs, c);
  }
  return { L, R, fs, model: m, cfg, dur: sc.dur };
}

export function writeWav(file, L, R, fs) {
  const N = L.length, b = Buffer.alloc(44 + N * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(fs, 24); b.writeUInt32LE(fs * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(N * 4, 40);
  let clip = 0;
  for (let i = 0; i < N; i++) {
    let l = L[i], r = R[i];
    if (Math.abs(l) >= 1 || Math.abs(r) >= 1) clip++;
    l = Math.max(-1, Math.min(1, l)); r = Math.max(-1, Math.min(1, r));
    b.writeInt16LE(Math.round(l * 32767), 44 + i * 4); b.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
  }
  fs_write(file, b);
  return clip;
}
const fs_write = (f, b) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); };

/**
 * Fixed export gain + transparent look-ahead peak limiter (5 ms look-ahead, ceiling −1 dBFS, 80 ms release),
 * applied identically to every file so relative loudness between exhausts survives (only peaks are reduced).
 * Returns { grMaxDb, limitedFrac }.
 */
export const EXPORT_GAIN_DB = -6;
export function limitExport(L, R, fs, gainDb = EXPORT_GAIN_DB, ceilDb = -1) {
  const N = L.length, g0 = Math.pow(10, gainDb / 20), ceil = Math.pow(10, ceilDb / 20);
  const la = Math.round(0.005 * fs), rel = Math.exp(-1 / (0.08 * fs));
  const need = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])) * g0; need[i] = a > ceil ? ceil / a : 1; }
  // running minimum over the look-ahead window (monotonic deque)
  const q = new Int32Array(N + 1); let qh = 0, qt = 0;
  let g = 1, grMin = 1, limited = 0;
  for (let i = 0; i < N + la; i++) {
    if (i < N) { while (qt > qh && need[q[qt - 1]] >= need[i]) qt--; q[qt++] = i; }
    const o = i - la; if (o < 0) continue;
    while (q[qh] < o) qh++;
    const target = need[q[qh]];
    // attack: ramp linearly towards the window minimum over the look-ahead; release: one-pole
    g = target < g ? g + (target - g) / Math.max(1, (q[qh] - o + 1)) : target + (g - target) * rel;
    if (g > 1) g = 1;
    const gg = Math.min(g, need[o]);
    L[o] *= g0 * gg; R[o] *= g0 * gg;
    if (gg < 0.999) limited++;
    if (gg < grMin) grMin = gg;
  }
  return { grMaxDb: +(20 * Math.log10(grMin)).toFixed(1), limitedFrac: +(limited / N).toFixed(4) };
}

export function levels(L, R, fs, t0 = 0, t1 = Infinity) {
  const a = Math.max(0, Math.floor(t0 * fs)), b = Math.min(L.length, Math.floor(t1 * fs));
  let pk = 0, ms = 0;
  for (let i = a; i < b; i++) { const x = 0.5 * (L[i] + R[i]); ms += x * x; const p = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (p > pk) pk = p; }
  const rms = Math.sqrt(ms / Math.max(1, b - a));
  return { peakDb: +(20 * Math.log10(pk + 1e-12)).toFixed(1), rmsDb: +(20 * Math.log10(rms + 1e-12)).toFixed(1), splDb: +(20 * Math.log10(rms / MASTER_GAIN / 2e-5 + 1e-12)).toFixed(1) };
}

// ── CLI ──────────────────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const opt = { bikes: BIKES.join(','), scen: 'idle,rev,decel,start', ex: 'auto', out: 'audio-samples/physical', listener: 'rear', fs: '48000', seed: '7', quality: 'high', kit: '' };
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
  if (opt.bikes === 'lab') opt.bikes = LAB_BIKES.join(',');
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const outDir = path.resolve(root, opt.out);
  const index = [];
  const t0 = Date.now();
  for (const bike of opt.bikes.split(',')) {
    const exs = opt.ex === 'auto' ? SAMPLE_EXHAUSTS[bike] || LAB_EXHAUSTS[bike] : opt.ex === 'all' ? null : opt.ex.split(',');
    let list = exs;
    if (!list) { const { exhaustOptions } = await import('../src/audio/exhausts.js'); list = exhaustOptions(bike).map((o) => o.id); }
    for (const ex of list) {
      for (const scen of opt.scen.split(',')) {
        const t1 = Date.now();
        // --kit airsal65+sha1616+r25 (two-strokes, kits-2t.js; ids that do not belong to the bike are ignored)
        const kit = opt.kit ? parseKit(bike, opt.kit) : null, kl = kit && Object.keys(kit).length ? kitLabel(compileConfig(bike, SPECS[bike], { exhaust: ex, kit }).engine) : '';
        const r = renderScenario(bike, ex, scen, { fs: +opt.fs, seed: +opt.seed, listener: opt.listener, quality: opt.quality, kit: kl ? kit : null });
        const file = path.join(outDir, `${bike}${kl ? '@' + kl : ''}_${ex}_${scen}.wav`);
        // the offline scenarios start from a primed cylinder already turning (not from rest): the first blow-down into the
        // idle pipe is an onset click (≈ 12 ms in, up to 21× the 99.9th-percentile sample step on open cans). It does not
        // exist in the game (which starts from rest through the start event), so fade the first 80 ms of the export in.
        if (scen !== 'start') { const nf = Math.round(0.08 * r.fs); for (let i = 0; i < nf; i++) { const g = 0.5 - 0.5 * Math.cos(Math.PI * i / nf); r.L[i] *= g; r.R[i] *= g; } }
        const lv = levels(r.L, r.R, r.fs, 0.3);       // calibrated levels before the export gain
        const lim = limitExport(r.L, r.R, r.fs);
        const clip = writeWav(file, r.L, r.R, r.fs);
        const st = r.model.stats;
        const rec = { file: path.relative(root, file), bike, kit: kl || null, exhaust: ex, scenario: scen, listener: opt.listener, ...lv, clip, limiterGrDb: lim.grMaxDb, limitedFrac: lim.limitedFrac, nan: st.nan, afterfires: st.afterfires, misfires: st.misfire, renderMs: Date.now() - t1, virtual: !!r.cfg.exhaust.meta.virtual, exhaustName: r.cfg.exhaust.meta.name };
        index.push(rec);
        console.log(`${bike.padEnd(8)} ${ex.padEnd(34)} ${scen.padEnd(6)} peak ${String(lv.peakDb).padStart(6)} dBFS  rms ${String(lv.rmsDb).padStart(6)} dBFS  (${lv.splDb} dB SPL @listener)  lim ${lim.grMaxDb} dB clip ${clip} pops ${st.afterfires} ${rec.renderMs} ms`);
      }
    }
  }
  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify({ generated: new Date().toISOString(), masterGain: MASTER_GAIN, listener: opt.listener, exportGainDb: EXPORT_GAIN_DB, note: 'fixed master gain + fixed export gain, no normalisation (relative loudness between exhausts is real); a look-ahead peak limiter (ceiling -1 dBFS) only touches peaks (limiterGrDb); peakDb/rmsDb are before the export gain; splDb = dB re 20 µPa (Z) at the listener. Exhausts marked virtual are simulated what-ifs, not real products.', items: index }, null, 1));
  console.log(`done: ${index.length} files in ${((Date.now() - t0) / 1000).toFixed(1)} s → ${outDir}`);
}
