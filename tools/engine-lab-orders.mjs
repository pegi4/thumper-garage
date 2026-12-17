// Cycle-order (firing fingerprint) analysis of the physical engine model — MULTI-CYLINDER-DESIGN.md §4 / §11 M3–M5, M12.
//   node tools/engine-lab-orders.mjs <bike> [--ex id] [--rpm 1300] [--thr 0.05] [--src out|exhaust] [--firing 0,360]
//        [--net symmetric|merged] [--ideal] [--trim 1] [--quality high] [--dur 3] [--seed 7]
// Holds the engine at a steady rpm (follow mode), takes the cycle harmonics k·rpm/120 (k = 1…16) of the listener output
// ('out', mono) or of the summed exhaust radiation alone ('exhaust', model.radExSum), and reports them in dB re the
// strongest, plus the layout figures the recordings were measured with: odd/even energy (twins) and non-firing/firing
// energy (k ≢ 0 mod N). --ideal = identical cylinders (trims 0, CCV 0) on a rigid crank (flywheel × 20), --net symmetric = N identical separate pipes.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { symmetricNetwork } from '../src/audio/physical/networks.js';
import { SPECS } from '../src/data/specs.js';

/** Hann-windowed single-bin DFT magnitude at frequency f (Hz) over x[a, b) */
function goertzel(x, fs, a, b, f) {
  const n = b - a, w = 2 * Math.PI * f / fs;
  let re = 0, im = 0, ws = 0;
  for (let i = 0; i < n; i++) {
    const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1));
    const v = x[a + i] * h; ws += h;
    re += v * Math.cos(w * i); im -= v * Math.sin(w * i);
  }
  return 2 * Math.hypot(re, im) / ws;
}

/**
 * Render and measure. Returns { k: [dB re max] (index 1…K), amp, rpm, oddEvenDb, nonFiringDb, N, firing, stats, cpu }.
 * opts: ex, rpm, thr, load, src ('out' | 'exhaust'), firing (array), net ('symmetric' | 'merged' | null),
 *       ideal (bool), quality, dur, settle, seed, K, physics, exhaust (a ready network spec), engine (patch object)
 */
export function measureOrders(bike, o = {}) {
  const fs = 48000, rpm = o.rpm || 1300, thr = o.thr ?? 0.05, load = o.load ?? 0.1, K = o.K || 16;
  const dur = o.dur || 3, settle = o.settle ?? 1.2;
  const cfg = compileConfig(bike, SPECS[bike] || null, { exhaust: o.ex || `${bike}-stock` });
  cfg.engine = Object.assign({}, cfg.engine, o.engine || {});
  if (o.firing) cfg.engine.firing = o.firing.slice();
  if (o.net) cfg.exhaust = symmetricNetwork(cfg.engine, { merged: o.net === 'merged' });
  if (o.exhaust) cfg.exhaust = o.exhaust;
  const m = createEngine(fs, o.seed ?? 7, cfg);
  m.configure(cfg);
  if (m.setQuality) m.setQuality(o.quality || 'high');
  const phys = Object.assign({}, o.physics || {});
  if (o.ideal) Object.assign(phys, { ccv: 0, trimScale: 0, flywheel: 20 }); // identical cylinders on a rigid crank (no firing-to-firing speed ripple)
  if (Object.keys(phys).length) m.setPhysics(phys);
  m.setMode('follow');
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const N = Math.round((settle + dur) * fs), a = Math.round(settle * fs);
  const x = new Float64Array(N), L = new Float32Array(128), R = new Float32Array(128);
  let wSum = 0, wN = 0;
  const t0 = performance.now();
  for (let i = 0; i < N; i += 128) {
    m.setControls(rpm, thr, load, 3, 1, 10, 1, 0);
    if (o.src === 'exhaust') {
      for (let j = 0; j < 128 && i + j < N; j++) { m.render(L, R, j, 1); x[i + j] = m.radExSum; }
    } else {
      m.render(L, R, 0, 128);
      for (let j = 0; j < 128 && i + j < N; j++) x[i + j] = 0.5 * (L[j] + R[j]);
    }
    if (i >= a) { wSum += m.w; wN++; }
  }
  const cpu = (performance.now() - t0) / ((settle + dur) * 1000);
  const rpmMean = wSum / wN * 30 / Math.PI, f1 = rpmMean / 120;
  const amp = [0];
  for (let k = 1; k <= K; k++) amp.push(k * f1 < fs / 2 ? goertzel(x, fs, a, N, k * f1) : 0);
  const mx = Math.max(...amp.slice(1));
  const db = amp.map((v, k) => (k ? +(20 * Math.log10(v / mx + 1e-12)).toFixed(1) : 0));
  const nC = Math.max(1, cfg.engine.cylinders | 0 || 1);
  let odd = 0, even = 0, nf = 0, fi = 0;
  for (let k = 1; k <= K; k++) { const e = amp[k] * amp[k]; if (k % 2) odd += e; else even += e; if (k % nC) nf += e; else fi += e; }
  return {
    bike, ex: cfg.exhaust.meta && cfg.exhaust.meta.optionId, N: nC, firing: cfg.engine.firing || [0], rpm: +rpmMean.toFixed(0), k: db, amp,
    oddEvenDb: +(10 * Math.log10(odd / even)).toFixed(1), nonFiringDb: +(10 * Math.log10(nf / Math.max(fi, 1e-30))).toFixed(1),
    stats: { nan: m.stats.nan, floors: m.stats.floors, misfire: m.stats.misfire, afterfires: m.stats.afterfires }, cpu,
  };
}

export function fmtOrders(r) {
  return `${r.bike} ${r.ex} N=${r.N} firing ${r.firing.join('/')} @${r.rpm} rpm: k1..${r.k.length - 1} ${r.k.slice(1).join(' ')} | odd/even ${r.oddEvenDb} dB, non-firing/firing ${r.nonFiringDb} dB`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const a = process.argv.slice(2), bike = a[0] || 'f900xr', o = {};
  for (let i = 1; i < a.length; i++) {
    const k = a[i].replace(/^--/, '');
    if (k === 'ideal') { o.ideal = true; continue; }
    const v = a[++i];
    if (k === 'firing') o.firing = v.split(',').map(Number);
    else if (k === 'trim') o.physics = Object.assign(o.physics || {}, { trimScale: +v });
    else if (['rpm', 'thr', 'load', 'dur', 'seed', 'K'].includes(k)) o[k] = +v;
    else o[k] = v;
  }
  const r = measureOrders(bike, o);
  console.log(fmtOrders(r), `| cpu ${(r.cpu * 100).toFixed(1)} % nan ${r.stats.nan} floors ${r.stats.floors} misfire ${r.stats.misfire}`);
}
