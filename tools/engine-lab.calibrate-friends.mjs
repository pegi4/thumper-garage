// Calibration of the friends' SOUND-ONLY single-cylinder bikes (Aprilia SX 125, Husqvarna SM 610 i.e.; bikes.js
// LAB_ENGINES) against their closest freely licensed PROXY recordings (research/sounds/RECORDINGS-FRIENDS.md §3–§4).
//   PY=<python with numpy+scipy+matplotlib> node tools/engine-lab.calibrate-friends.mjs [--bikes sx125,sm610]
//        [--out build/friends-sound/singles/cal] [--over <json: { bike: { engine, cal, exhaust, phys } }>] [--seeds 11,23]
//        [--levels 1]   also print the stationary-noise check (ISO 5130-style point, exhaust listener 0.5 m / 45°)
//
// Same method and the same distance terms as tools/engine-lab.calibrate.mjs (whose distance() and spectrumShape() it
// reuses): free-running warm idle at the recording's firing rate (the idle-air trim settles it), ONE point microphone
// (earHalf = 0), the recorder's low-cut, analysed by research/sounds/scripts/analyse_recording.py. The differences:
//   · the engine is built by createEngine() (these bikes run on graph networks → MultiEngine with N = 1);
//   · recordings that only live in RECORDINGS-FRIENDS.json are analysed on the fly into <out>/analysis/ (the research
//     tree is not written);
//   · --levels compares the stationary noise with the type-approval figure where one is published (SX 125: RDW
//     85 dB(A) at 5350 rpm for E4 KX1, 88 at 5000 for E5 KT, 86 at 5250 for E5+ XS; research/aprilia-sx125/sound.json).
// No freely licensed recording of either bike exists: every distance is to a proxy, so it constrains the CLASS of
// sound (firing envelope, pulse shape, jitter/shimmer, noise ratio), not the exact bike.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { MASTER_GAIN } from '../src/audio/physical/model.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { distance, spectrumShape } from './engine-lab.calibrate.mjs';
import { writeWav } from './engine-lab-render.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANALYSER = path.join(root, 'research/sounds/scripts/analyse_recording.py');
const ADIR = path.join(root, 'research/sounds/analysis');

/** proxy recordings per bike (slug, analysed segment, model exhaust/listener, recorder low-cut in Hz, why) */
export const PROXIES = {
  sx125: [
    { slug: 'fs-510227-suzuki-gixxer150-idle', seg: 'longest-stable', ex: 'sx125-stock', listener: 'exhaust', hp: 30,
      why: 'Suzuki Gixxer 150 (155 cc 4T single, stock), RECORDINGS-FRIENDS S125: cleanest small-single close idle (96 kHz MixPre-3 + NTG2 shotgun, low-cut ≈ 30 Hz). 2V air-cooled: its mechanical noise is louder than the SX 125 (4V liquid)' },
    { slug: 'fs-499236-yamaha-ybr125-idle', seg: 'longest-stable+highest-f0', ex: 'sx125-stock', listener: 'exhaust', hp: 40,
      why: 'Yamaha YBR125 (124 cc 4T single, stock road can), e835 dynamic mic (little below ≈ 40 Hz): long steady idle, jitter/shimmer statistics' },
  ],
  sm610: [
    { slug: 'fs-671044-suzuki-drz400s-start-pass', seg: 'longest-stable', ex: 'sm610-stock', listener: 'exhaust', hp: 45,
      why: 'Suzuki DR-Z400S (398 cc liquid-cooled 4V single, stock can), Zoom H1n close: the closest big liquid-cooled 4V single with a clean idle. Its idle carries forest ambience above 4 kHz (dC60/dT less representative)' },
    { slug: 'fs-202809-honda-xl250s-kickstart-rev', seg: 'longest-stable', ex: 'sm610-stock', listener: 'exhaust', hp: 30,
      why: 'Honda XL250S, stock: clean close dual-sport single idle (spectral-shape cross-check)' },
  ],
};
// NOT used: fs-499265 "BMW F650GS" — its idle has the even-harmonic comb of a 360° twin (k2/4/6/8 at 0…−3 dB, odd
// −8…−23 dB), i.e. the 2008+ 800 cc twin, not the 652 cc single. fs-368214 Yamaha MT-03 is a 9.8 s pass-by (no steady
// segment, Doppler): used only for the rev-tone spectral tilt check in --levels.

function recIndex(slug) {
  const a = JSON.parse(fs.readFileSync(path.join(root, 'research/sounds/RECORDINGS.json'), 'utf8')).find((r) => r.slug === slug);
  if (a) return { file: path.join(root, 'research/sounds', a.file) };
  const b = JSON.parse(fs.readFileSync(path.join(root, 'research/sounds/RECORDINGS-FRIENDS.json'), 'utf8')).recordings.find((r) => r.slug === slug);
  if (b && b.file) return { file: path.join(root, b.file) };
  throw new Error(`recording ${slug} not found`);
}
function recAnalysis(slug, out, PY) {
  const p = path.join(ADIR, `${slug}.json`);
  if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  const q = path.join(out, 'analysis', `${slug}.json`);
  if (!fs.existsSync(q)) {
    fs.mkdirSync(path.dirname(q), { recursive: true });
    const r = spawnSync(PY, ['-I', ANALYSER, recIndex(slug).file, q, q.replace(/\.json$/, '.png'), '--label', slug], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`analyser failed on ${slug}: ${r.stderr.slice(-600)}`);
  }
  return JSON.parse(fs.readFileSync(q, 'utf8'));
}
function recSegment(an, name) {
  return an.segments.find((s) => s.name === name) || an.segments.find((s) => s.name.includes(name.split('+')[0])) || an.segments[0];
}

function deepMerge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; }
/** sweep hook on a graph network: { roles: { <seg role>: { L?, Lscale?, d?, dscale?, loss? } }, outletD? (mm) } */
function patchGraph(ex, o) {
  for (const b of ex.branches || []) for (const sg of b.segs) {
    const r = o.roles && o.roles[sg.role]; if (!r) continue;
    if (r.L != null) sg.L = r.L; if (r.Lscale != null) sg.L *= r.Lscale;
    if (r.d != null) sg.d = r.d / 1000; if (r.dscale != null) sg.d *= r.dscale;
    if (r.loss) sg.loss = Object.assign({}, sg.loss, r.loss);
  }
  if (o.outletD != null) for (const t of ex.outlets || []) t.d = o.outletD / 1000;
}
function highpass2(x, fsr, fc) { // Butterworth 2nd order, in place (same as engine-lab.calibrate.mjs)
  const w = 2 * Math.PI * fc / fsr, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
  const b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, b2 = b0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y; }
}

function build(bike, ex, listener, over, seed) {
  const cfg = compileConfig(bike, null, { exhaust: ex, listener });
  if (over && over.engine) deepMerge(cfg.engine, over.engine);
  if (over && over.exhaust) patchGraph(cfg.exhaust, over.exhaust);
  const m = createEngine(48000, seed, cfg);
  m.earHalf = 0; // ONE point microphone
  return { cfg, m };
}

/** warm free-running idle at `rpm` (idle-air trim settled), `dur` s, normalised to 0.5 peak */
export function renderIdle(bike, ex, listener, rpm, { seed = 11, pre = 4, dur = 5, over = null, hp = 0 } = {}) {
  const { cfg, m } = build(bike, ex, listener, over, seed);
  const idle0 = cfg.engine.idle;
  cfg.engine.idle = rpm;
  m.configure(cfg); m.setMode('free');
  if (over && over.phys) m.setPhysics(over.phys);
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  m.abyp = m.abyp0 * (rpm / idle0);
  const fsr = 48000, N = dur * fsr;
  const L = new Float32Array(N), R = new Float32Array(N), tl = new Float32Array(128), tr = new Float32Array(128);
  let okN = 0, t = 0;
  while (t < 30 && (t < pre || okN < 2)) {
    let sum = 0, n = 0;
    for (let i = 0; i < fsr; i += 128) { m.setControls(0, 0, 0, 0, 1, 0, 1, 0); m.c.loadTorque = 0; m.render(tl, tr, 0, 128); sum += m.w; n++; }
    t++; okN = Math.abs(sum / n * 30 / Math.PI - rpm) < 0.015 * rpm ? okN + 1 : 0;
  }
  for (let i = 0; i < N; i += 128) { m.setControls(0, 0, 0, 0, 1, 0, 1, 0); m.c.loadTorque = 0; m.render(L, R, i, Math.min(128, N - i)); }
  if (hp > 0) for (const x of [L, R]) highpass2(x, fsr, hp);
  let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  if (!(pk > 1e-9)) throw new Error(`${bike} ${ex}: silent render at ${rpm} rpm (stalled: mean ${Math.round(m.wMean * 30 / Math.PI)} rpm)`);
  const g = 0.5 / Math.max(pk, 1e-9); for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
  return { L, R, model: m, meanRpm: m.wMean * 30 / Math.PI, settleS: t };
}

// ── A-weighted level of a steady operating point (pascal at the listener; IEC 61672 A-curve on a Welch spectrum) ──
function aWeightDb(f) {
  const f2 = f * f, ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return 20 * Math.log10(ra) + 2.0;
}
function bandLevels(x, fsr) {
  const N = 8192, w = new Float64Array(N); let wss = 0;
  for (let i = 0; i < N; i++) { w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); wss += w[i] * w[i]; }
  const P = new Float64Array(N / 2 + 1); let nseg = 0;
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s + N <= x.length; s += N / 2) {
    for (let i = 0; i < N; i++) { re[i] = x[s + i] * w[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= N / 2; k++) P[k] += (re[k] * re[k] + im[k] * im[k]) * (k === 0 || k === N / 2 ? 1 : 2) / (wss * N) * N / fsr * fsr / N;
    nseg++;
  }
  let sA = 0, sZ = 0, sHF = 0, s60 = 0, cen = 0; const df = fsr / N;
  for (let k = 1; k <= N / 2; k++) {
    const f = k * df, p = P[k] / Math.max(1, nseg);
    sZ += p; sA += p * Math.pow(10, aWeightDb(f) / 10);
    if (f >= 60 && f <= 8000) { s60 += p; cen += f * p; if (f >= 1000) sHF += p; }
  }
  const db = (v) => 10 * Math.log10(v / 4e-10 + 1e-30);
  return { LA: +db(sA).toFixed(1), LZ: +db(sZ).toFixed(1), cen: Math.round(cen / Math.max(1e-30, s60)), HF: +(10 * Math.log10(sHF / Math.max(1e-30, s60))).toFixed(1) };
}
function fft(re, im) {
  const N = re.length;
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < N; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2, vr = re[b] * cr - im[b] * ci, vi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
/**
 * Steady point: mode 'free' + idle (thr 0), or 'follow' at rpm with throttle thr in gear (no-load stationary test:
 * gear 0, small throttle; the follow-mode PLL holds the speed). Returns levels at the listener in dB re 20 µPa.
 */
export function steadyLevel(bike, ex, { rpm = 0, thr = 0, gear = 0, listener = 'exhaust', settle = 2, dur = 2, seed = 11, over = null } = {}) {
  const { cfg, m } = build(bike, ex, listener, over, seed);
  m.configure(cfg);
  if (over && over.phys) m.setPhysics(over.phys);
  const idle = !rpm;
  m.setMode(idle ? 'free' : 'follow');
  m.w = (idle ? cfg.engine.idle : rpm) * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const fsr = 48000, N = Math.round(dur * fsr), x = new Float64Array(N), tl = new Float32Array(128), tr = new Float32Array(128);
  const step = (store, i0) => {
    m.setControls(rpm, thr, thr, gear, 1, gear ? 15 : 0, 1, 0);
    if (idle) m.c.loadTorque = 0;
    m.render(tl, tr, 0, 128);
    if (store) for (let i = 0; i < 128 && i0 + i < N; i++) x[i0 + i] = 0.5 * (tl[i] + tr[i]) / MASTER_GAIN;
  };
  for (let i = 0; i < settle * fsr; i += 128) step(false, 0);
  let rs = 0, n = 0;
  for (let i = 0; i < N; i += 128) { step(true, i); rs += m.w; n++; }
  return { ...bandLevels(x, fsr), rpm: Math.round(rs / n * 30 / Math.PI), nan: m.stats.nan };
}

function analyse(wav, PY) {
  const oj = wav.replace(/\.wav$/, '.json'), op = wav.replace(/\.wav$/, '.png');
  const r = spawnSync(PY, ['-I', ANALYSER, wav, oj, op, '--label', path.basename(wav), '--seg', '0.2:4.8:idle'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`analyser failed (${PY}): ${r.stderr.slice(-800)}`);
  return JSON.parse(fs.readFileSync(oj, 'utf8')).segments[0];
}
const pick = (s) => ({
  cen60: s._spec && s._spec.cen60, tilt: s._spec && s._spec.tilt_dB, f0: s.f0Hz, jit: s.jitterRobustPct, shim: s.shimmerPct,
  cen: s.spectralCentroidHz, nhr: s.nhr_dB && [s.nhr_dB.lt500, s.nhr_dB['500_2k'], s.nhr_dB['2k_8k']], duty: s.pulse && s.pulse.envDuty50,
  H: (s.harmonicsSync_dB || []).map((v) => Math.round(v)),
});

export function calibrateBike(bike, { out, PY, over = null, seeds = [11] }) {
  const res = [];
  for (const p of PROXIES[bike]) {
    const an = recAnalysis(p.slug, out, PY), r = recSegment(an, p.seg);
    // the proxy's idle can be far below the bike's own (Gixxer 150 ≈ 1320 rpm vs the SX 125's 1900 ±100): a 125 with its
    // own flywheel cannot hold that, so the render is clamped to ≥ 85 % of the bike's idle (rpm-shifted comparison, flagged)
    const idle = compileConfig(bike, null, {}).engine.idle;
    const recRpm = Math.round(r.f0Hz * 120), rpm = Math.max(recRpm, Math.round(0.85 * idle));
    const per = [];
    for (const seed of seeds) {
      const x = renderIdle(bike, p.ex, p.listener, rpm, { seed, over: over && over[bike], hp: p.hp });
      const wav = path.join(out, `${bike}_${p.slug}_s${seed}.wav`);
      writeWav(wav, x.L, x.R, 48000);
      const m = analyse(wav, PY);
      const sm = spectrumShape(wav, 0.2, 4.8, PY), sr = spectrumShape(recIndex(p.slug).file, r.t0, r.t1, PY);
      m._spec = sm; r._spec = sr;
      per.push({ seed, m, d: distance(m, r, sm, sr), settleS: x.settleS, meanRpm: Math.round(x.meanRpm), misfire: x.model.stats.misfire });
    }
    const avg = {}; for (const k of Object.keys(per[0].d)) avg[k] = +(per.reduce((s, q) => s + q.d[k], 0) / per.length).toFixed(3);
    res.push({ bike, proxy: p.slug, seg: r.name, why: p.why, ex: p.ex, listener: p.listener, rpm, recRpm, rec: pick(r), model: pick(per[0].m), dist: avg, perSeed: per.map((q) => ({ seed: q.seed, ...q.d, settleS: q.settleS, meanRpm: q.meanRpm, misfire: q.misfire })) });
  }
  return res;
}

/** type-approval stationary noise (dB(A) at 0.5 m / 45°, ISO 5130) where published */
export const HOMOLOGATION = {
  sx125: [{ ex: 'sx125-stock', rpm: 5350, dB: 85, what: 'E4 KX1 (RDW)' }, { ex: 'sx125-stock-e5', rpm: 5000, dB: 88, what: 'E5 KT (RDW)' }, { ex: 'sx125-stock-e5plus', rpm: 5250, dB: 86, what: 'E5+ XS (RDW)' }],
  sm610: [],
};

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const opt = { out: path.join(root, 'build/friends-sound/singles/cal'), bikes: 'sx125,sm610', over: '', json: '', seeds: '11,23', levels: '0', cal: '1' };
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
  const PY = process.env.PY || 'python3';
  fs.mkdirSync(opt.out, { recursive: true });
  const over = opt.over ? JSON.parse(fs.readFileSync(opt.over, 'utf8')) : null;
  const seeds = opt.seeds.split(',').map(Number);
  const all = [], lv = [];
  for (const bike of opt.bikes.split(',')) {
    if (opt.cal !== '0') for (const r of calibrateBike(bike, { out: opt.out, PY, over, seeds })) {
      all.push(r);
      const d = r.dist;
      console.log(`${bike.padEnd(6)} vs ${r.proxy.slice(0, 36).padEnd(36)} @${r.rpm}${r.rpm !== r.recRpm ? ` (rec ${r.recRpm})` : ''} D ${d.D.toFixed(2)} | dH ${d.dH.toFixed(1)} dC60 ${d.dC60.toFixed(2)} dT ${d.dT.toFixed(1)} (dC ${d.dC.toFixed(2)}) dE ${d.dE.toFixed(2)} dJ ${d.dJ.toFixed(2)} dS ${d.dS.toFixed(2)} dN ${d.dN.toFixed(2)}`);
      console.log(`         rec   jit ${r.rec.jit} shim ${r.rec.shim} cen ${r.rec.cen}/${r.rec.cen60} tilt ${r.rec.tilt} nhr ${r.rec.nhr} duty ${r.rec.duty} H ${r.rec.H.slice(0, 12)}`);
      console.log(`         model jit ${r.model.jit} shim ${r.model.shim} cen ${r.model.cen}/${r.model.cen60} tilt ${r.model.tilt} nhr ${r.model.nhr} duty ${r.model.duty} H ${r.model.H.slice(0, 12)} rpm ${r.perSeed.map((q) => q.meanRpm)} mis ${r.perSeed.map((q) => q.misfire)}`);
    }
    if (opt.levels !== '0') {
      for (const h of HOMOLOGATION[bike] || []) {
        const s = steadyLevel(bike, h.ex, { rpm: h.rpm, thr: 0.1, over: over && over[bike] });
        lv.push({ bike, ...h, model: s });
        console.log(`${bike.padEnd(6)} stationary ${h.what.padEnd(12)} ${h.ex.padEnd(22)} @${h.rpm} (held ${s.rpm}): model ${s.LA} dB(A) vs ${h.dB} homologation (Δ ${(s.LA - h.dB).toFixed(1)}), cen ${s.cen} Hz, HF ${s.HF} dB`);
      }
    }
  }
  const out = opt.json || path.join(opt.out, 'calibrate-friends.json');
  fs.writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), over, rows: all, levels: lv }, null, 1));
  const byBike = {}; for (const r of all) (byBike[r.bike] = byBike[r.bike] || []).push(r.dist.D);
  console.log('\nmean D per bike: ' + Object.entries(byBike).map(([b, v]) => `${b} ${(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2)}`).join(' · ') + `  → ${out}`);
}
