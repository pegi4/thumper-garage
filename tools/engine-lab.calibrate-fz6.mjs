// FZ6 tone calibration (fz6-cruise-tone, 2026-12-17): band-by-band spectra of the Yamaha FZ6 Fazer model against the
// inline-4 proxy recordings at idle and at ROAD-LOAD cruise, the idle → cruise growth of the same recording (mic-position
// independent), and the high-rpm WOT checks (k4 leads, gas vs mechanical) at the rear listener.
//   node tools/engine-lab.calibrate-fz6.mjs [--out build/fz6-tone/cal] [--parts idle,cruise,growth,wot,blip] [--listener exhaust]
//        [--ex fz6-stock] (spectra parts)  [--wotex a,b] [--wotrpm 8000,…]  [--wav]   also write every model render (peak-normalised) next to the report
//   env CALP='{"mech":{...}}' merges into LAB_ENGINES.fz6.cal; GEOMI / GEOM into INTAKE_GEOM.fz6 / FZ6_GEOM (scratch A/B only)
// Needs ffmpeg + python3 with numpy (research/sounds/scripts/bands_segment.py, run with -I on data files only).
//
// Why a new tool (calibrate-multi.mjs keeps the order fingerprints):
//  - The cruise proxies are steady 6th-gear stretches of the R6 ride (fs-855305): 4471 / 4966 / 6429 rpm = 73 / 81 / 106
//    km/h with the R6's 7.23 overall 6th-gear ratio and a 1.98 m tyre. Road load (CdA 0.4 m², Crr 0.015, 270 kg, 90 %
//    driveline) is 6.8 / 7.9 / 12 Nm at the crank = 2.4–3.7 bar IMEP. The multi tool rendered them at throttle 0.22–0.32
//    = 32–33 Nm (7.7–8.1 bar IMEP, half load): the blowdown pulses, i.e. k4, were ≈ 9 dB too strong for the recording, and
//    every band above it read as too dark. Here the throttle is solved for the road-load torque.
//  - Band levels are compared re the 125–500 Hz band (k4…k12 at cruise, k12…k44 at idle) instead of re 60–200 Hz: at idle
//    k4 (38–53 Hz) falls below 60 Hz and the reference band then holds only k8, at cruise it holds only k4.
//  - Growth: the same mic, the same bike, idle (1302 rpm, warm, 640–644 s) → cruise. Whatever the unknown mic position,
//    the band-by-band rise from idle to cruise is a property of the bike (as long as the source mix at the mic is similar).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { MASTER_GAIN } from '../src/audio/physical/model.js';
import { LAB_ENGINES } from '../src/audio/physical/bikes.js';
import { INTAKE_GEOM, FZ6_GEOM } from '../src/audio/physical/networks-multi.js';
import { writeWav } from './engine-lab-render.mjs';
import { levelA } from './engine-lab.calibrate-multi.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const R = (p) => path.join(root, p);
const PY = process.env.PY || 'python3';
const BANDS_PY = R('research/sounds/scripts/bands_segment.py');
if (process.env.GEOMI) Object.assign(INTAKE_GEOM.fz6, JSON.parse(process.env.GEOMI));
if (process.env.GEOM) Object.assign(FZ6_GEOM, JSON.parse(process.env.GEOM));
if (process.env.CALP) { const p = JSON.parse(process.env.CALP); for (const [k, v] of Object.entries(p)) LAB_ENGINES.fz6.cal[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(LAB_ENGINES.fz6.cal[k] || {}), ...v } : v; }

export const EDGES = [60, 125, 250, 500, 1000, 2000, 4000, 8000, 11000];
export const BAND_NAMES = ['60-125', '125-250', '250-500', '500-1k', '1-2k', '2-4k', '4-8k', '8-11k'];
const R6 = 'research/sounds/raw/friends/fs-855305-yamaha-r6-ride/855305-hq.ogg';
// idle: free-running on the ISC at the recording's rpm; cruise: follow mode at the road-load torque (Nm, solved throttle)
export const PROXIES = [
  { id: 'R6 idle 1586 (cold)', file: R6, seg: [420, 424], rpm: 1586, idle: true },
  { id: 'R6 idle 1514', file: R6, seg: [460, 464], rpm: 1514, idle: true },
  { id: 'R6 idle 1302 (warm)', file: R6, seg: [640, 644], rpm: 1302, idle: true, growthRef: true },
  { id: 'ZX-6R idle 1144', file: 'research/sounds/raw/friends/fs-211668-kawasaki-zx6r-start-idle/211668-hq.ogg', seg: [8.5, 11.5], rpm: 1144, idle: true },
  { id: 'Bandit 1250 idle 1163', file: 'research/sounds/raw/friends/fs-211667-suzuki-bandit1250-start-idle/211667-hq.ogg', seg: [13.75, 16.75], rpm: 1163, idle: true },
  { id: 'R6 cruise 4471 (6th, 73 km/h)', file: R6, seg: [2030, 2034], rpm: 4471, torque: 6.8, growth: true },
  { id: 'R6 cruise 4966 (6th, 81 km/h)', file: R6, seg: [2180, 2184], rpm: 4966, torque: 7.9, growth: true },
  { id: 'R6 cruise 6429 (6th, 106 km/h)', file: R6, seg: [2166, 2169], rpm: 6429, torque: 12, growth: true },
];

// ── spectra ──────────────────────────────────────────────────────────────────
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr; re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
/** octave-band levels (dB re 20 µPa at the listener) of a model output channel; same Welch / Hann 8192 as bands_segment.py */
export function bandLevels(x, fsr = 48000) {
  const N = 16384, h = new Float64Array(N); for (let i = 0; i < N; i++) h[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const hp = h.reduce((a, v) => a + v * v, 0), P = new Float64Array(N / 2); let c = 0;
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s + N <= x.length; s += N / 2) {
    let m = 0; for (let i = 0; i < N; i++) m += x[s + i]; m /= N;
    for (let i = 0; i < N; i++) { re[i] = (x[s + i] - m) * h[i]; im[i] = 0; }
    fft(re, im); for (let k = 1; k < N / 2; k++) P[k] += re[k] ** 2 + im[k] ** 2; c++;
  }
  const ref = (MASTER_GAIN * 2e-5) ** 2, out = [];
  for (let b = 0; b + 1 < EDGES.length; b++) { let e = 0; for (let k = 1; k < N / 2; k++) { const f = k * fsr / N; if (f >= EDGES[b] && f < EDGES[b + 1]) e += P[k]; } out.push(+(10 * Math.log10(2 * e / (Math.max(1, c) * hp * N) / ref + 1e-30)).toFixed(2)); }
  return out;
}
const pw = (db) => 10 ** (db / 10);
/** band levels re the 125–500 Hz level */
export function tilt(b) { const r = 10 * Math.log10(pw(b[1]) + pw(b[2])); return b.map((v) => +(v - r).toFixed(1)); }

function goertzel(x, fsr, f) { const n = x.length, w = 2 * Math.PI * f / fsr; let re = 0, im = 0, ws = 0; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)); const v = x[i] * h; ws += h; re += v * Math.cos(w * i); im -= v * Math.sin(w * i); } return 2 * Math.hypot(re, im) / ws; }
function centroid(x, fsr = 48000) {
  const N = 8192, h = new Float64Array(N); for (let i = 0; i < N; i++) h[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const P = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s + N <= x.length; s += N / 2) { for (let i = 0; i < N; i++) { re[i] = x[s + i] * h[i]; im[i] = 0; } fft(re, im); for (let k = 1; k < N / 2; k++) P[k] += re[k] ** 2 + im[k] ** 2; }
  let a = 0, b = 0; for (let k = 1; k < N / 2; k++) { const f = k * fsr / N; if (f >= 60 && f < 8000) { a += f * P[k]; b += P[k]; } }
  return Math.round(a / b);
}

// ── model renders ────────────────────────────────────────────────────────────
/** mask: which sources reach the listener ('all' | 'ex' | 'in' | 'eng'); returns mono, mean rpm, model */
export function renderFz6({ rpm, idle = false, thr = 0, gear = 6, ex = 'fz6-stock', listener = 'exhaust', dur = 4, pre = 3, seed = 11, mask = 'all', phys = null, knobs = {} }) {
  const cfg = compileConfig('fz6', null, { exhaust: ex, listener, knobs });
  if (idle) cfg.engine.idle = rpm;
  const m = createEngine(48000, seed, cfg); m.earHalf = 0; m.configure(cfg); if (phys) m.setPhysics(phys);
  m.setMode(idle ? 'free' : 'follow');
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  if (idle) m.abyp = m.abyp0 * (rpm / LAB_ENGINES.fz6.idle);
  if (mask !== 'all') {
    const keep = { ex: [0, 1], in: [2], eng: [3] }[mask];
    for (let s = 0; s < 4; s++) if (!keep.includes(s)) { m.lGain[2 * s] = 0; m.lGain[2 * s + 1] = 0; }
    if (mask !== 'eng') m.lOnboard = false;
  }
  const tl = new Float32Array(128), tr = new Float32Array(128);
  const ctl = () => (idle ? m.setControls(0, 0, 0, 0, 1, 0, 1, 0) : m.setControls(rpm, thr, thr, gear, 1, 20, 1, 0));
  for (let i = 0; i < pre * 48000; i += 128) { ctl(); m.render(tl, tr, 0, 128); }
  const N = Math.round(dur * 48000 / 128) * 128, L = new Float32Array(N), Rr = new Float32Array(N); let ws = 0, wn = 0;
  for (let i = 0; i < N; i += 128) { ctl(); m.render(L, Rr, i, 128); ws += m.w; wn++; }
  const mono = new Float64Array(N); for (let i = 0; i < N; i++) mono[i] = 0.5 * (L[i] + Rr[i]);
  return { mono, L, R: Rr, rpm: ws / wn * 30 / Math.PI, model: m };
}
/** crank torque (Nm, cycle mean) at a follow-mode throttle */
function torqueAt(rpm, thr) {
  const cfg = compileConfig('fz6', null, { exhaust: 'fz6-stock' });
  const m = createEngine(48000, 7, cfg); m.configure(cfg); m.setMode('follow'); m.cycleLog = [];
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const L = new Float32Array(128), Rr = new Float32Array(128);
  for (let i = 0; i < 1.5 * 48000 / 128; i++) { m.setControls(rpm, thr, thr, 6, 1, 20, 1, 0); m.render(L, Rr, 0, 128); }
  const cyc = m.cycleLog.filter((c) => c.t > 0.8);
  return cyc.reduce((s, c) => s + c.torque, 0) / Math.max(1, cyc.length);
}
/** throttle that gives the road-load torque (bisection) */
export function roadLoadThrottle(rpm, torque) {
  let lo = 0, hi = 0.3;
  for (let k = 0; k < 10; k++) { const mid = 0.5 * (lo + hi); if (torqueAt(rpm, mid) > torque) hi = mid; else lo = mid; }
  return +(0.5 * (lo + hi)).toFixed(4);
}

function recBands(p, cache, cacheF) {
  const key = `${p.file}@${p.seg.join(':')}#bands`;
  if (!cache[key]) {
    const r = spawnSync(PY, ['-I', BANDS_PY, R(p.file), `${p.seg[0]}:${p.seg[1]}`], { encoding: 'utf8', maxBuffer: 1 << 24 });
    if (r.status !== 0) throw new Error(`bands_segment.py failed: ${r.stderr.slice(-400)}`);
    cache[key] = JSON.parse(r.stdout.trim().split('\n').pop()).rows[0].bands;
    fs.writeFileSync(cacheF, JSON.stringify(cache, null, 1));
  }
  return cache[key];
}
const fmt = (a, w = 6) => a.map((v) => (v == null ? '' : (typeof v === 'number' && v > 0 ? '+' : '') + v).padStart(w)).join(' ');
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

// ── CLI ──────────────────────────────────────────────────────────────────────
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), o = { out: 'build/fz6-tone/cal', parts: 'idle,cruise,growth,wot', listener: 'exhaust' };
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); if (k === 'wav') o.wav = true; else o[k] = a[++i]; }
  const outDir = R(o.out); fs.mkdirSync(outDir, { recursive: true });
  const cacheF = path.join(outDir, 'recordings-cache.json');
  const cache = fs.existsSync(cacheF) ? JSON.parse(fs.readFileSync(cacheF, 'utf8')) : {};
  const parts = o.parts.split(','), rep = { generated: new Date().toISOString(), listener: o.listener, cal: LAB_ENGINES.fz6.cal, bands: BAND_NAMES, proxies: [] };
  const wantSpec = parts.includes('idle') || parts.includes('cruise') || parts.includes('growth');
  const thrCache = {};
  if (wantSpec) {
    console.log(`bands ${BAND_NAMES.join(' ')} · tilt = dB re the 125–500 Hz level; resid = model − recording (tilt)`);
    for (const p of PROXIES) {
      const isCruise = !p.idle;
      if (isCruise && !parts.includes('cruise') && !parts.includes('growth')) continue;
      if (!isCruise && !parts.includes('idle') && !parts.includes('growth')) continue;
      const rb = recBands(p, cache, cacheF);
      let thr = 0;
      if (isCruise) thr = thrCache[p.rpm] = thrCache[p.rpm] || roadLoadThrottle(p.rpm, p.torque);
      const r = renderFz6({ rpm: p.rpm, idle: !!p.idle, thr, listener: o.listener, ex: o.ex || 'fz6-stock' });
      const mb = bandLevels(r.mono), mt = tilt(mb), rt = tilt(rb), res = mt.map((v, i) => +(v - rt[i]).toFixed(1));
      const hi = [3, 4, 5, 6].map((i) => res[i]);
      const row = { proxy: p.id, rpm: Math.round(r.rpm), thr, model: { bands: mb, tilt: mt }, recording: { bands: rb, tilt: rt }, resid: res, meanAbs05_8k: +mean(hi.map(Math.abs)).toFixed(1), meanSigned05_8k: +mean(hi).toFixed(1), growthRef: !!p.growthRef, growth: !!p.growth, dBA: +levelA(r.mono).toFixed(1) };
      rep.proxies.push(row);
      if (o.wav) { let pk = 0; for (let i = 0; i < r.L.length; i++) pk = Math.max(pk, Math.abs(r.L[i]), Math.abs(r.R[i])); const g = 0.5 / Math.max(pk, 1e-9); writeWav(path.join(outDir, `${p.id.replace(/[^a-z0-9]+/gi, '_')}.wav`), r.L.map((v) => v * g), r.R.map((v) => v * g), 48000); }
      console.log(`${p.id.padEnd(32)} rpm ${String(Math.round(r.rpm)).padStart(5)}${isCruise ? ` thr ${thr}` : ''}  ${row.dBA} dB(A)\n    model ${fmt(mt)}\n    rec   ${fmt(rt)}\n    resid ${fmt(res)}   |0.5–8k| ${row.meanAbs05_8k} (signed ${row.meanSigned05_8k})`);
    }
    const idles = rep.proxies.filter((x) => !x.growth), cruises = rep.proxies.filter((x) => x.growth);
    const mres = (rows) => rows.length ? BAND_NAMES.map((_, i) => +mean(rows.map((x) => x.resid[i])).toFixed(1)) : null;
    rep.meanResidIdle = mres(idles); rep.meanResidCruise = mres(cruises);
    if (idles.length) console.log(`mean resid idle   ${fmt(rep.meanResidIdle)}`);
    if (cruises.length) console.log(`mean resid cruise ${fmt(rep.meanResidCruise)}`);
    const ref = rep.proxies.find((x) => x.growthRef);
    if (parts.includes('growth') && ref) {
      rep.growth = [];
      console.log(`growth (cruise − ${ref.proxy}, absolute band levels, same mic):`);
      for (const c of cruises) {
        const gm = c.model.bands.map((v, i) => +(v - ref.model.bands[i]).toFixed(1)), gr = c.recording.bands.map((v, i) => +(v - ref.recording.bands[i]).toFixed(1));
        const d = gm.map((v, i) => +(v - gr[i]).toFixed(1));
        rep.growth.push({ proxy: c.proxy, model: gm, recording: gr, diff: d });
        console.log(`  ${c.proxy.padEnd(30)} model ${fmt(gm)}\n  ${''.padEnd(30)} rec   ${fmt(gr)}\n  ${''.padEnd(30)} diff  ${fmt(d)}`);
      }
    }
  }
  if (parts.includes('wot')) {
    rep.wot = [];
    console.log(`WOT holds, rear listener (2 s): k1..k16 dB re strongest; gas − mech dB(A); centroid 60 Hz–8 kHz`);
    const wotEx = (o.wotex || 'fz6-stock,fz6-leovince-lvone').split(','), wotRpm = (o.wotrpm || '6000,8000,10000,12000,14000').split(',').map(Number);
    for (const ex of wotEx) for (const rpm of wotRpm) {
      const all = renderFz6({ rpm, thr: 1, gear: 3, ex, listener: 'rear', dur: 2, pre: 1, seed: 7 });
      const gas = renderFz6({ rpm, thr: 1, gear: 3, ex, listener: 'rear', dur: 2, pre: 1, seed: 7, phys: { mechGain: 0 } });
      const la = levelA(all.mono), lg = levelA(gas.mono), lm = 10 * Math.log10(Math.max(1e-12, 10 ** (la / 10) - 10 ** (lg / 10)));
      const f1 = all.rpm / 120, amp = []; for (let k = 1; k <= 16; k++) amp.push(goertzel(all.mono, 48000, k * f1));
      const mx = Math.max(...amp), kdb = amp.map((v) => Math.round(20 * Math.log10(v / mx + 1e-9)));
      const lead = kdb[3] === 0 ? 0 : kdb[3]; // k4 re strongest (0 = k4 leads)
      const row = { ex, rpm, dBA: +la.toFixed(1), gasMinusMech: la - lg < 0.01 ? 40 : +(lg - lm).toFixed(1), k4reMax: lead, strongest: kdb.indexOf(0) + 1, k: kdb, centroid: centroid(all.mono), tilt: tilt(bandLevels(all.mono)) };
      rep.wot.push(row);
      if (o.wav && ex === 'fz6-stock') writeWav(path.join(outDir, `wot_${ex}_${rpm}.wav`), all.L, all.R, 48000);
      console.log(`  ${ex.padEnd(20)} ${String(rpm).padStart(5)}  ${row.dBA} dB(A)  gas−mech ${row.gasMinusMech >= 0 ? '+' : ''}${row.gasMinusMech}  k4 ${lead} (strongest k${row.strongest})  centroid ${row.centroid} Hz  tilt ${fmt(row.tilt, 5)}\n      k ${kdb.join(' ')}`);
    }
  }
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(rep, null, 1));
  console.log(`report → ${path.relative(root, path.join(outDir, 'report.json'))}`);
}
