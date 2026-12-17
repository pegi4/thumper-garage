// Exhaust A/B check of the PHYSICAL model: does swapping the exhaust change the sound in the physically expected way?
//   node tools/engine-lab.exhaust-deltas.mjs [--bikes a,b] [--ex auto|all|id,id] [--listeners exhaust,rear,rider]
//        [--json <file>] [--discs 4,8,12,16]
// For every bike × exhaust × operating point × listener it renders the model (fixed master gain, no normalisation) and
// measures, on the listener signal in pascal (ONE point microphone at the listener position, model.earHalf = 0, like the
// single measurement microphone of ISO 5130; a mono sum of the two spaced ears would comb-filter 1–4 kHz):
//   LA   A-weighted equivalent level (dB re 20 µPa; IEC 61672 A-curve applied to a Welch spectrum)
//   LZ   unweighted level,   cen  power centroid 60 Hz–8 kHz,   HF  energy 1–8 kHz re 60 Hz–8 kHz (dB) = "bark/rasp"
//   LH   absolute 1–8 kHz band level (dB re 20 µPa): "is there more bark", independent of how much LF grew
// Operating points: idle (free running, neutral), iso = 3500 rpm no load (≈ ISO 5130 stationary test: ½ of the
// max-power speed, 0.5 m / 45° from the outlet), wot = 5500 rpm wide open in 3rd (load held by the follow-mode PLL).
// Extra checks: SuperTrapp/White Brothers disc count sweep (more discs → louder), packing sweep (worn packing →
// brighter/louder), and the NX650 twin outlets (cross-correlation lag between the two silencers' radiated pressure).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PhysicalEngine } from '../src/audio/physical/model.js';
import { compileConfig, exhaustOptions } from '../src/audio/physical/config.js';
import { SPECS } from '../src/data/specs.js';
import { BIKES, SAMPLE_EXHAUSTS } from './engine-lab-render.mjs';

const FS = 48000;
export const POINTS = {
  idle: { rpm: 0, thr: 0, gear: 0, mode: 'free', settle: 3, dur: 3 },
  iso: { rpm: 3500, thr: 0.12, gear: 0, mode: 'follow', settle: 2, dur: 2 },
  wot: { rpm: 5500, thr: 1, gear: 3, mode: 'follow', settle: 1.5, dur: 1.5 },
};

// ── spectrum helpers (radix-2 FFT, Welch, IEC 61672 A-weighting) ──
function fft(re, im) {
  const N = re.length;
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < N; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const vr = re[b] * cr - im[b] * ci, vi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
export function welch(x, N = 8192) {
  const P = new Float64Array(N / 2 + 1), w = new Float64Array(N); let wss = 0;
  for (let i = 0; i < N; i++) { w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); wss += w[i] * w[i]; }
  let nseg = 0;
  for (let s = 0; s + N <= x.length; s += N / 2) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = x[s + i] * w[i];
    fft(re, im);
    for (let k = 0; k <= N / 2; k++) P[k] += (re[k] * re[k] + im[k] * im[k]) * (k === 0 || k === N / 2 ? 1 : 2);
    nseg++;
  }
  for (let k = 0; k <= N / 2; k++) P[k] /= Math.max(1, nseg) * N * wss; // Σ P = mean square
  return { P, df: FS / N };
}
const aW = (f) => { const f2 = f * f; const r = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)); return r * r * Math.pow(10, 2.0 / 10); };
export function metrics(x) {
  const { P, df } = welch(x);
  let z = 0, a = 0, c0 = 0, c1 = 0, hf = 0, band = 0;
  for (let k = 1; k < P.length; k++) {
    const f = k * df; z += P[k]; a += P[k] * aW(f);
    if (f >= 60 && f <= 8000) { c0 += P[k]; c1 += P[k] * f; band += P[k]; if (f >= 1000) hf += P[k]; }
  }
  const db = (v) => +(10 * Math.log10(v / 4e-10 + 1e-30)).toFixed(1);
  return { LA: db(a), LZ: db(z), cen: Math.round(c1 / Math.max(c0, 1e-30)), HF: +(10 * Math.log10(hf / Math.max(band, 1e-30))).toFixed(1), LH: db(hf) };
}

export function renderPoint(bike, ex, listener, pt, { knobs = {}, seed = 11, twin = false } = {}) {
  const P = POINTS[pt];
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: ex, listener, knobs });
  const m = new PhysicalEngine(FS, seed); m.earHalf = 0; m.configure(cfg); m.setMode(P.mode); // one measurement microphone (ISO 5130)
  const rpm0 = P.rpm || cfg.engine.idle;
  m.w = rpm0 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const L = new Float32Array(128), R = new Float32Array(128);
  const nS = Math.round(P.settle * FS / 128), nD = Math.round(P.dur * FS / 128);
  const x = new Float64Array(nD * 128), a = twin ? new Float64Array(nD * 128) : null, b = twin ? new Float64Array(nD * 128) : null;
  for (let i = 0; i < nS + nD; i++) {
    m.setControls(P.rpm, P.thr, P.thr, P.gear, 1, P.gear ? 15 : 0, 1, 0);
    if (twin && i >= nS) {
      // sample-by-sample to tap the two outlets' radiated pressure
      for (let k = 0; k < 128; k++) { m.render(L, R, k, 1); const j = (i - nS) * 128 + k; x[j] = 0.5 * (L[k] + R[k]) / 0.05; a[j] = m.ex[0].rad; b[j] = m.nEx > 1 ? m.ex[1].rad : 0; }
    } else {
      m.render(L, R, 0, 128);
      if (i >= nS) for (let k = 0; k < 128; k++) x[(i - nS) * 128 + k] = 0.5 * (L[k] + R[k]) / 0.05; // MASTER_GAIN 0.05 → Pa
    }
  }
  return { x, a, b, model: m, cfg };
}

/** lag (ms) of the maximum normalised cross-correlation of b against a, searched ±maxMs */
export function xcorrLag(a, b, maxMs = 3) {
  const M = Math.round(maxMs * FS / 1000); let best = -2, lag = 0;
  let ea = 0, eb = 0; for (let i = 0; i < a.length; i++) { ea += a[i] * a[i]; eb += b[i] * b[i]; }
  for (let L = -M; L <= M; L++) {
    let s = 0; for (let i = Math.max(0, -L); i < a.length && i + L < b.length; i++) s += a[i] * b[i + L];
    const r = s / Math.sqrt(ea * eb + 1e-30); if (r > best) { best = r; lag = L; }
  }
  return { lagMs: +(lag * 1000 / FS).toFixed(3), r: +best.toFixed(3) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const opt = { bikes: BIKES.join(','), ex: 'auto', listeners: 'exhaust', points: 'idle,iso,wot', json: '', discs: '4,8,12,16' };
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
  const rows = [];
  const row = (r) => { rows.push(r); console.log(`${r.bike.padEnd(8)} ${r.ex.padEnd(34)} ${(r.knob || '').padEnd(10)} ${r.listener.padEnd(8)} ${r.pt.padEnd(5)} LA ${String(r.LA).padStart(5)} dB(A) LZ ${String(r.LZ).padStart(5)} cen ${String(r.cen).padStart(5)} Hz HF ${String(r.HF).padStart(6)} dB LH ${String(r.LH).padStart(5)}  ΔLA ${r.dLA == null ? '  —' : (r.dLA >= 0 ? '+' : '') + r.dLA} Δcen ${r.dCen == null ? '—' : (r.dCen >= 0 ? '+' : '') + r.dCen} ΔLH ${r.dLH == null ? '—' : (r.dLH >= 0 ? '+' : '') + r.dLH}`); };
  for (const bike of opt.bikes.split(',')) {
    const exs = opt.ex === 'auto' ? SAMPLE_EXHAUSTS[bike].concat(`${bike}-straight`) : opt.ex === 'all' ? exhaustOptions(bike).map((o) => o.id) : opt.ex.split(',');
    for (const li of opt.listeners.split(',')) for (const pt of opt.points.split(',')) {
      let ref = null;
      for (const ex of exs) {
        const r = renderPoint(bike, ex, li, pt); const mt = metrics(r.x);
        if (!ref) ref = mt;
        row({ bike, ex, listener: li, pt, ...mt, dLA: +(mt.LA - ref.LA).toFixed(1), dCen: mt.cen - ref.cen, dLH: +(mt.LH - ref.LH).toFixed(1), torque: +r.model.stats.torque.toFixed(1), core: r.cfg.exhaust.meta.core });
      }
    }
    // disc-stack sweep (more discs → more outlet area → louder) and packing condition on the first disc / straight-through option
    const opts = exhaustOptions(bike);
    const disc = opts.find((o) => o.core === 'disc-stack');
    if (disc) {
      let ref = null;
      for (const n of opt.discs.split(',').map(Number)) {
        const mt = metrics(renderPoint(bike, disc.id, 'exhaust', 'iso', { knobs: { discs: n } }).x); if (!ref) ref = mt;
        row({ bike, ex: disc.id, knob: `discs=${n}`, listener: 'exhaust', pt: 'iso', ...mt, dLA: +(mt.LA - ref.LA).toFixed(1), dCen: mt.cen - ref.cen, dLH: +(mt.LH - ref.LH).toFixed(1) });
      }
    }
    const st = opts.find((o) => o.core === 'straight-through' && o.kind !== 'stock');
    if (st) {
      let ref = null;
      for (const pk of [1, 0.5, 0]) {
        const mt = metrics(renderPoint(bike, st.id, 'exhaust', 'iso', { knobs: { packing: pk } }).x); if (!ref) ref = mt;
        row({ bike, ex: st.id, knob: `packing=${pk}`, listener: 'exhaust', pt: 'iso', ...mt, dLA: +(mt.LA - ref.LA).toFixed(1), dCen: mt.cen - ref.cen, dLH: +(mt.LH - ref.LH).toFixed(1) });
      }
    }
    if (bike === 'nx650') {
      for (const ex of [`nx650-stock`, `nx650-akrapovic-style-virtual`]) {
        const r = renderPoint(bike, ex, 'exhaust', 'iso', { twin: true });
        const xc = xcorrLag(r.a, r.b);
        const ea = r.a.reduce((s, v) => s + v * v, 0), eb = r.b.reduce((s, v) => s + v * v, 0);
        const paths = r.cfg.exhaust.paths.map((p) => +(p.length).toFixed(3));
        const info = { bike, ex, check: 'twin-outlets', nPaths: r.model.nEx, pathLengthsM: paths, lagMs: xc.lagMs, r: xc.r, levelBvsA_dB: +(10 * Math.log10(eb / Math.max(ea, 1e-30))).toFixed(1) };
        rows.push(info);
        console.log(`nx650    ${ex.padEnd(34)} twin outlets: ${info.nPaths} paths, lengths ${paths.join(' / ')} m → B lags A by ${info.lagMs} ms (xcorr r ${info.r}), level B−A ${info.levelBvsA_dB} dB`);
      }
    }
  }
  if (opt.json) fs.writeFileSync(opt.json, JSON.stringify({ generated: new Date().toISOString(), points: POINTS, rows }, null, 1));
}
