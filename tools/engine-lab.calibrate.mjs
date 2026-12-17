// Per-bike calibration of the PHYSICAL engine model against its closest real recording (proxy).
//   PY=<python with numpy+scipy+matplotlib> node tools/engine-lab.calibrate.mjs [--bikes a,b] [--out <dir>]
//        [--over <json file: { bike: { engine: {...deep merge into engineFor()}, phys: {...setPhysics} } }>]
//        [--json <file>] [--seeds 11,23]
//
// None of the five target bikes exists as a freely licensed recording (research/sounds/RECORDINGS.md), so each
// bike is compared with the closest PROXY recording, listed in PROXIES below with the reason. For every pair:
//   1. render a warm free-running idle with model.js at the proxy's measured firing rate (the idle-air trim loop
//      settles the speed: engine.idle is set to the recording's rpm for this render only), pre-roll until the mean
//      speed has settled (two 1 s means within 1.5 %), then a 5 s window;
//      The listener is ONE point microphone (model.earHalf = 0): the proxies were recorded with mono or coincident-pair
//      recorders (Zoom H1/H1n XY, RODE NTG2 shotgun, phones, e835 dynamic), and the analyser sums stereo to mono. Summing
//      the model's two ears (±9 cm) to mono comb-filtered the engine and exhaust sources: −1…−3 dB at 0.5–2 kHz and up to
//      −9 dB at 2–4 kHz (research/sounds/CALIBRATION.md §7) — a measurement artefact, not part of the sound;
//   2. optionally pass it through a "handheld recorder" low-cut (2nd-order HP at the recording's stated corner —
//      small-capsule recorders have little below ~45 Hz, research/sounds/RECORDINGS.json qualityNotes);
//   3. analyse it with the SAME analyser that produced research/sounds/analysis/* (analyse_recording.py, -I);
//   4. score it against the recording's analysed segment.
// Distance components (each 0 = identical; all printed, the composite is only a convenience for ranking):
//   dH  RMS dB difference of the cycle-synchronous firing harmonics k = 1…20 (each floored at −40 dB), only
//       harmonics ≥ 50 Hz (below that the proxy recorders roll off) — the envelope shape, level-normalised
//   dC  |log2(centroid ratio)| of the analyser's 20 Hz–16 kHz centroid (octaves) — REPORTED ONLY: it mostly measures
//       the proxy's microphone low end (and, for the DR-Z400S, forest ambience: 15 % of its energy is above 4 kHz)
//   dC60 |log2(ratio)| of the centroid 60 Hz–8 kHz, dT RMS dB difference of the band tilt 200 Hz–4 kHz re 60–200 Hz
//       (tools/engine-lab.calibrate.py; same code on the render and on the raw recording segment)
//   dE  1 − max circular correlation of the 128-point HF (>150 Hz) envelope over one firing cycle (pulse shape)
//   dJ  |log2(robust-jitter ratio)|,  dS |log2(shimmer ratio)|
//   dN  mean |Δ| of the three noise-to-harmonic ratios (<500, 500–2k, 2–8 kHz) in dB / 10
//   D = dH/6 + dC60 + dT/10 + 2·dE + dJ + 0.5·dS + dN
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PhysicalEngine, _calSet } from '../src/audio/physical/model.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { SPECS } from '../src/data/specs.js';
import { writeWav } from './engine-lab-render.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANALYSER = path.join(root, 'research/sounds/scripts/analyse_recording.py');
const ADIR = path.join(root, 'research/sounds/analysis');

/** proxy recording per target bike: slug, analysed segment name, model exhaust + listener, recorder low-cut (Hz). */
export const PROXIES = {
  dr650se: [{ slug: 'fs-671044-suzuki-drz400s-start-pass', seg: 'longest-stable', ex: 'dr650se-stock', listener: 'exhaust', hp: 45,
    why: 'Suzuki DR-Z400S (2007), relation A: same maker, big dual-sport single, stock can, Zoom H1n close (low-cut ≈45 Hz). Its idle segment has 15 % of the energy above 4 kHz (forest ambience / DOHC liquid-cooled top end), unlike every other close idle, so its centroid and tilt terms (dC60, dT) are not representative' },
  { slug: 'fs-202809-honda-xl250s-kickstart-rev', seg: 'longest-stable', ex: 'dr650se-stock', listener: 'exhaust', hp: 30,
    why: 'Honda XL250S: generic stock air-cooled dual-sport single, close and clean (second proxy, for the spectral terms)' }],
  xr650l: [{ slug: 'fs-202809-honda-xl250s-kickstart-rev', seg: 'longest-stable', ex: 'xr650l-stock', listener: 'exhaust', hp: 30,
    why: 'Honda XL250S (1981), relation B: XR/XL lineage, air-cooled Honda 4-valve dual-sport single, stock, close and clean' }],
  xt600: [{ slug: 'fs-510231-yamaha-tenere250-idle', seg: 'longest-stable', ex: 'xt600-stock', listener: 'exhaust', hp: 30,
    why: 'Yamaha XTZ250 Ténéré, relation B: Yamaha air-cooled trail single, stock, close shotgun mic' },
  { slug: 'fs-510230-yamaha-tenere250-exhaust', seg: 'longest-stable', ex: 'xt600-stock', listener: 'exhaust', hp: 30,
    why: 'same bike, mic at the outlet' }],
  nx650: [{ slug: 'wc-suzuki-gz250-start-idle', seg: 'lowest-f0+longest-stable', ex: 'nx650-stock', listener: 'exhaust', hp: 80,
    why: 'Suzuki GZ250, relation B: stock ROAD single with a quiet road silencer (no closer proxy for the twin-silencer NX650 exists); phone-class recorder (low-cut ≈80 Hz)' },
  { slug: 'fs-202809-honda-xl250s-kickstart-rev', seg: 'longest-stable', ex: 'nx650-stock', listener: 'exhaust', hp: 30,
    why: 'Honda XL250S: same maker/family (second proxy)' }],
  xr650r: [{ slug: 'fs-361407-honda-crf250-leovince-onboard', seg: 'longest-stable', ex: 'xr650r-akrapovic-ti-slipon', listener: 'onboard', hp: 45,
    why: 'Honda CRF250 with a LeoVince straight-through slip-on, relation B: the only freely licensed aftermarket-can single; backpack mics behind the rider, outside any helmet ≈ the onboard listener (the rider listener has a helmet filter). Compared with the XR650R Akrapovič Ti slip-on (also straight-through absorptive)' },
  { slug: 'fs-202809-honda-xl250s-kickstart-rev', seg: 'longest-stable', ex: 'xr650r-stock', listener: 'exhaust', hp: 30,
    why: 'Honda XL250S, stock (stock-can reference for the XR650R stock + insert)' }],
};

function recSegment(slug, name) {
  const d = JSON.parse(fs.readFileSync(path.join(ADIR, `${slug}.json`), 'utf8'));
  return d.segments.find((s) => s.name === name) || d.segments.find((s) => s.name.includes(name.split('+')[0])) || d.segments[0];
}

function deepMerge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; }

export function renderAt(bike, ex, listener, rpm, { seed = 11, pre = 4, dur = 5, over = null, hp = 0 } = {}) {
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: ex, listener });
  if (over && over.engine) deepMerge(cfg.engine, over.engine);
  if (over && over.exhaust) patchExhaust(cfg.exhaust, over.exhaust);
  cfg.engine.idle = rpm;
  if (over && over.cal && _calSet) for (const k in over.cal) _calSet(k, over.cal[k]);
  const m = new PhysicalEngine(48000, seed);
  m.earHalf = 0; // ONE point microphone (see header): no comb filter from summing two spaced ears to mono
  m.configure(cfg); m.setMode('free');
  if (over && over.phys) m.setPhysics(over.phys);
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  // bypass area scales ≈ with the idle speed it has to sustain: start the trim loop near its answer
  m.abyp = m.abyp0 * (rpm / (SPECS[bike]?.engine?.idle_rpm || 1400));
  const fsr = 48000, N = dur * fsr;
  const L = new Float32Array(N), R = new Float32Array(N), tl = new Float32Array(128), tr = new Float32Array(128);
  // pre-roll until the idle-air trim has settled: two consecutive 1 s means within 1.5 % of the target (≥ pre s, ≤ 30 s)
  let okN = 0, t = 0;
  while (t < 30 && (t < pre || okN < 2)) {
    let sum = 0, n = 0;
    for (let i = 0; i < fsr; i += 128) { m.setControls(0, 0, 0, 0, 1, 0, 1, 0); m.render(tl, tr, 0, 128); sum += m.w; n++; }
    t++; okN = Math.abs(sum / n * 30 / Math.PI - rpm) < 0.015 * rpm ? okN + 1 : 0;
  }
  for (let i = 0; i < N; i += 128) { m.setControls(0, 0, 0, 0, 1, 0, 1, 0); m.render(L, R, i, Math.min(128, N - i)); }
  if (hp > 0) for (const x of [L, R]) highpass2(x, fsr, hp);
  let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const g = 0.5 / Math.max(pk, 1e-9); for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
  return { L, R, model: m, meanRpm: m.wMean * 30 / Math.PI, settleS: t };
}

/** sweep hook: { roles: { <seg role>: { Lscale?, L? (m), d? (mm), dscale?, loss? } } } applied to every path */
function patchExhaust(ex, o) {
  for (const p of ex.paths) for (const sg of p.segs) {
    const r = o.roles && o.roles[sg.role]; if (!r) continue;
    if (r.L != null) sg.L = r.L; if (r.Lscale != null) sg.L *= r.Lscale;
    if (r.d != null) sg.d = r.d / 1000; if (r.dscale != null) sg.d *= r.dscale;
    if (r.loss) sg.loss = Object.assign({}, sg.loss, r.loss);
  }
  if (o.outletD != null) for (const p of ex.paths) p.outletD = o.outletD / 1000;
}

function highpass2(x, fsr, fc) { // Butterworth 2nd order, in place
  const w = 2 * Math.PI * fc / fsr, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
  const b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, b2 = b0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y; }
}

const HELPER = path.join(root, 'tools/engine-lab.calibrate.py');
const specCache = new Map();
/** mic-robust shape above 60 Hz (cen60, tilt_dB re 60–200 Hz), see tools/engine-lab.calibrate.py */
export function spectrumShape(file, t0, t1, PY) {
  const key = `${file}:${t0}:${t1}`;
  if (specCache.has(key)) return specCache.get(key);
  const r = spawnSync(PY, ['-I', HELPER, file, String(t0), String(t1)], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`spectrum helper failed: ${r.stderr.slice(-500)}`);
  const v = JSON.parse(r.stdout); specCache.set(key, v); return v;
}
function rawFile(slug) {
  const rec = JSON.parse(fs.readFileSync(path.join(root, 'research/sounds/RECORDINGS.json'), 'utf8')).find((r) => r.slug === slug);
  return path.join(root, 'research/sounds', rec.file);
}

function analyse(wav, PY) {
  const oj = wav.replace(/\.wav$/, '.json'), op = wav.replace(/\.wav$/, '.png');
  const r = spawnSync(PY, ['-I', ANALYSER, wav, oj, op, '--label', path.basename(wav), '--seg', '0.2:4.8:idle'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`analyser failed (${PY}): ${r.stderr.slice(-800)}`);
  return JSON.parse(fs.readFileSync(oj, 'utf8')).segments[0];
}

const log2 = (x) => Math.log(x) / Math.LN2;
function circCorr(a, b) {
  if (!a || !b || a.length !== b.length) return null;
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  const A = a.map((v) => v - ma), B = b.map((v) => v - mb);
  const na = Math.sqrt(A.reduce((s, v) => s + v * v, 0)), nb = Math.sqrt(B.reduce((s, v) => s + v * v, 0));
  let best = -1;
  for (let k = 0; k < n; k++) { let s = 0; for (let i = 0; i < n; i++) s += A[i] * B[(i + k) % n]; best = Math.max(best, s / (na * nb + 1e-12)); }
  return best;
}

export function distance(m, r, sm = null, sr = null) {
  const f0 = r.f0Hz, hm = m.harmonicsSync_dB || [], hr = r.harmonicsSync_dB || [];
  // renormalise both to their max over the compared (≥ 50 Hz) harmonics
  const ks = []; for (let k = 1; k <= 20; k++) if (k * f0 >= 50 && hm[k - 1] != null && hr[k - 1] != null) ks.push(k);
  const mxm = Math.max(...ks.map((k) => hm[k - 1])), mxr = Math.max(...ks.map((k) => hr[k - 1]));
  const dH = Math.sqrt(ks.reduce((s, k) => s + (Math.max(-40, hm[k - 1] - mxm) - Math.max(-40, hr[k - 1] - mxr)) ** 2, 0) / Math.max(1, ks.length));
  const dC = Math.abs(log2(m.spectralCentroidHz / r.spectralCentroidHz));
  const cc = circCorr(m.pulse && m.pulse.envHF128, r.pulse && r.pulse.envHF128);
  const dE = cc == null ? 0.5 : 1 - cc;
  const dJ = Math.abs(log2(Math.max(0.2, m.jitterRobustPct) / Math.max(0.2, r.jitterRobustPct)));
  const dS = Math.abs(log2(Math.max(0.5, m.shimmerPct) / Math.max(0.5, r.shimmerPct)));
  const nb = ['lt500', '500_2k', '2k_8k'];
  const dN = nb.reduce((s, k) => s + Math.abs((m.nhr_dB?.[k] ?? 0) - (r.nhr_dB?.[k] ?? 0)), 0) / 3 / 10;
  // mic-robust spectral shape (> 60 Hz): centroid ratio and band tilt re 60–200 Hz (first four bands, 200 Hz–4 kHz)
  let dC60 = 0, dT = 0;
  if (sm && sr) {
    dC60 = Math.abs(log2(sm.cen60 / sr.cen60));
    dT = Math.sqrt([0, 1, 2, 3].reduce((s, i) => s + (sm.tilt_dB[i] - sr.tilt_dB[i]) ** 2, 0) / 4);
  }
  const D = dH / 6 + dC60 + dT / 10 + 2 * dE + dJ + 0.5 * dS + dN;
  const rd = (x) => +x.toFixed(3);
  return { D: rd(D), dH: rd(dH), dC: rd(dC), dC60: rd(dC60), dT: rd(dT), dE: rd(dE), dJ: rd(dJ), dS: rd(dS), dN: rd(dN), nH: ks.length };
}

const pick = (s) => ({
  cen60: s._spec && s._spec.cen60, tilt: s._spec && s._spec.tilt_dB,
  f0: s.f0Hz, jit: s.jitterRobustPct, jitL: s.jitterLocalMedianPct, shim: s.shimmerPct, cen: s.spectralCentroidHz,
  nhr: s.nhr_dB && [s.nhr_dB.lt500, s.nhr_dB['500_2k'], s.nhr_dB['2k_8k']], duty: s.pulse && s.pulse.envDuty50,
  H: (s.harmonicsSync_dB || []).map((v) => Math.round(v)),
});

export function calibrateBike(bike, { out, PY, over = null, seeds = [11] }) {
  const res = [];
  for (const p of PROXIES[bike]) {
    const r = recSegment(p.slug, p.seg);
    const rpm = Math.round(r.f0Hz * 120);
    const per = [];
    for (const seed of seeds) {
      const x = renderAt(bike, p.ex, p.listener, rpm, { seed, over: over && over[bike], hp: p.hp });
      const wav = path.join(out, `${bike}_${p.slug}_s${seed}.wav`);
      writeWav(wav, x.L, x.R, 48000);
      const m = analyse(wav, PY);
      const sm = spectrumShape(wav, 0.2, 4.8, PY), sr = spectrumShape(rawFile(p.slug), r.t0, r.t1, PY);
      m._spec = sm; r._spec = sr;
      per.push({ seed, m, d: distance(m, r, sm, sr), settleS: x.settleS, misfire: x.model.stats.misfire, afterfires: x.model.stats.afterfires });
    }
    // average the distances over seeds (cycle-to-cycle variation is random)
    const avg = {}; for (const k of Object.keys(per[0].d)) avg[k] = +(per.reduce((s, q) => s + q.d[k], 0) / per.length).toFixed(3);
    res.push({ bike, proxy: p.slug, why: p.why, ex: p.ex, listener: p.listener, rpm, rec: pick(r), model: pick(per[0].m), dist: avg, perSeed: per.map((q) => ({ seed: q.seed, ...q.d, settleS: q.settleS, misfire: q.misfire, afterfires: q.afterfires })) });
  }
  return res;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const opt = { out: path.join(process.env.TMPDIR || '/tmp', 'engine-lab-calibrate'), bikes: Object.keys(PROXIES).join(','), over: '', json: '', seeds: '11,23' };
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
  const PY = process.env.PY || 'python3';
  fs.mkdirSync(opt.out, { recursive: true });
  const over = opt.over ? JSON.parse(fs.readFileSync(opt.over, 'utf8')) : null;
  const seeds = opt.seeds.split(',').map(Number);
  const all = [];
  for (const bike of opt.bikes.split(',')) {
    for (const r of calibrateBike(bike, { out: opt.out, PY, over, seeds })) {
      all.push(r);
      const d = r.dist;
      console.log(`${bike.padEnd(8)} vs ${r.proxy.slice(0, 38).padEnd(38)} ${r.ex.padEnd(27)} ${r.listener.padEnd(7)} @${r.rpm} D ${d.D.toFixed(2)} | dH ${d.dH.toFixed(1)} dB dC60 ${d.dC60.toFixed(2)} oct dT ${d.dT.toFixed(1)} dB (dC ${d.dC.toFixed(2)}) dE ${d.dE.toFixed(2)} dJ ${d.dJ.toFixed(2)} dS ${d.dS.toFixed(2)} dN ${d.dN.toFixed(2)}`);
      console.log(`         rec   jit ${r.rec.jit}/${r.rec.jitL} shim ${r.rec.shim} cen ${r.rec.cen}/${r.rec.cen60} tilt ${r.rec.tilt} nhr ${r.rec.nhr} duty ${r.rec.duty} H ${r.rec.H.slice(0, 14)}`);
      console.log(`         model jit ${r.model.jit}/${r.model.jitL} shim ${r.model.shim} cen ${r.model.cen}/${r.model.cen60} tilt ${r.model.tilt} nhr ${r.model.nhr} duty ${r.model.duty} H ${r.model.H.slice(0, 14)}  mis ${r.perSeed.map((q) => q.misfire)} settle ${r.perSeed.map((q) => q.settleS)} s`);
    }
  }
  const out = opt.json || path.join(opt.out, 'calibrate.json');
  fs.writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), over, rows: all }, null, 1));
  const byBike = {}; for (const r of all) (byBike[r.bike] = byBike[r.bike] || []).push(r.dist.D);
  console.log('\nmean D per bike: ' + Object.entries(byBike).map(([b, v]) => `${b} ${(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2)}`).join(' · ') + `  → ${out}`);
}
