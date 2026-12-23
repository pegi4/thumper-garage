// ─────────────────────────────────────────────────────────────────────────────
// Physical engine model tests.  node tools/engine-lab-test.mjs [--quick] [--no-browser]
//
// Model (Node):  V1 cylinder mass conservation · V2 motoring TDC pressure ≈ p0·CR^γ (valves held shut)
//                V3 WOT IMEP / brake torque / power vs specs · V4 no NaN / floors / denormals across scenarios
//                V5 render loop allocation-free (heap growth with forced GC)
// Audio (Node):  A1 firing fundamental = rpm/120 · A2 exported WAVs never clip · A3 no clicks on throttle /
//                rpm ramps, exhaust swaps (A/B), listener swaps
// Multi-cyl:     MC0 MultiEngine on a single-cylinder config == PhysicalEngine (float noise) · MC1 ideal firing combs
//                (identical cylinders, separate equal pipes: 270° twin k4/k12, 360° odd k, flat-plane four k ≢ 0 mod 4)
//                · MC2 stock fingerprints vs MULTI-CYLINDER-DESIGN.md §4.3 (F 900 odd/even, k4 minimum, 360° contrast;
//                FZ6 non-firing/firing — calibration targets reported as CAL lines, not failures) · MC4 robustness:
//                NaN / floors / clip / clicks over scenarios × exhausts × quality tiers, exhaust A/B swaps · MC5 phase-
//                cloned tiers keep the fingerprint · MC6 Node CPU per tier
// Two-stroke:    T2 (twostroke.js): factory port map → timing heights / blowdown / mm→° · pressure traces (port event
//                angles, blowdown, crankcase pump, pmax) · mass balance · part-load 4-stroking (misfire memory, SHR ≥ 8 dB
//                over WOT) · on-pipe rpm vs the tuned length L_t = c·E_o/(12·N) · WOT torque vs factory · robustness
//                incl. 16,000 rpm with ×3 sub-steps · Node cost
// Artifacts:     ART (tools/artifact-detect.mjs, REALISM-OVERHAUL A1–A8): detector self-test on synthetic signals ·
//                A1 no ignition cut (0 cut blocks, D8 fire/no-fire line < 6 dB, free-rev sign-off range, misfire + skips
//                < 5 % at rated) · A2 equal-area shock read (lineBoxMean exact, pipe segments ≤ 0.10 m, max read advance
//                ≤ 2) · A3/A4 contact pulses (idle side-listener kurtosis / clicks / HF crest) · A5 idle-air trim (bounded,
//                unloaded only, reset on kick and bike switch) · A6 independent noise streams · A8 raised-cosine knock ·
//                offline D1/D3 on the worst hunt cases · live: Engine Lab page in headless Chrome, recorder tap on the
//                worklet output: D2 phase-free sparks, D3, NaN, clipping, bike switch + kick, worklet CPU
// Realism core:  RC (REALISM-OVERHAUL C1–C8): C1 COV(IMEP) · C2–C4 unit-RMS band noise · C3 junction dipoles only at
//                screens / orifices · C5 fan N^2.75 / bearing rate ∝ N · C6 carb film (idle, tip-in lean, overrun rich) · C7
//                environment level + mid-render switches · T3 idle kurtosis / clicks · T1 tilt guard · T11 exhaust order + CE
// Vitpilen 401:  VP (Gen 1 / Gen 2, networks-vitpilen.js): idle speed, rev limiter, cruise fundamental, ride-by-wire blip,
//                stationary dB(A) vs RDW / LeoVince + Gen 1 → Gen 2 step + option ordering, all options × scenarios,
//                A/B + killer swaps, Node cost, AudioWorklet CPU in headless Chrome
// Browser:       B1 AudioWorklet loads in headless Chrome, renders the same model (OfflineAudioContext),
//                CPU per 128-sample block < 25 % of the real-time budget; B2 ScriptProcessor fallback;
//                B3 live context: crank angle published / extrapolated, visual buffers arrive, A/B swap
//                · B5 automatic quality-tier fallback (multi-cylinder only)
// Exit code 1 on any failure.
// ─────────────────────────────────────────────────────────────────────────────
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PhysicalEngine, PATM, orificeFlow, BLOWBY_AREA } from '../src/audio/physical/model.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { buildExhaust } from '../src/audio/exhausts.js';
import { SPECS } from '../src/data/specs.js';
import { BIKES, SAMPLE_EXHAUSTS, LAB_BIKES, LAB_EXHAUSTS, renderScenario, limitExport, scenario } from './engine-lab-render.mjs';
import { MultiEngine, createEngine } from '../src/audio/physical/multicyl.js';
import { measureOrders, fmtOrders } from './engine-lab-orders.mjs';
import { firingPeriod, clickScore } from './audio-analyze.mjs';

const args = new Set(process.argv.slice(2));
const QUICK = args.has('--quick');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const want = (k) => !ONLY.length || ONLY.includes(k);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const ok = (cond, msg) => { console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) failures.push(msg); };
const RG = 287, DEG = Math.PI / 180;

function makeEngine(bike, ex, { fs = 48000, seed = 3, mode = 'follow' } = {}) {
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: ex });
  const m = new PhysicalEngine(fs, seed);
  m.configure(cfg); m.setMode(mode);
  return { m, cfg };
}
const L1 = new Float32Array(1), R1 = new Float32Array(1);

/**
 * Fundamental by harmonic sieve on a 1 s Hann spectrum: score(f) = Σ_k |X(k·f)| − Σ_k |X((k−½)·f)|, k = 1…16,
 * searched over 0.4…2.5 × the expected f0. Rejects f0/2 (half the probes fall between lines) and 2·f0 (penalised
 * by the odd harmonics a single-cylinder four-stroke has in abundance).
 */
function harmonicSieve(x, sr, t0, t1, f0) {
  const N = 1 << Math.ceil(Math.log2((t1 - t0) * sr)), a = Math.floor(t0 * sr), n = Math.min(N, Math.floor((t1 - t0) * sr));
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < n; i++) re[i] = x[a + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) { const ang = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(ang * k), s2 = Math.sin(ang * k); const ur = re[i + k], ui = im[i + k]; const vr = re[i + k + len / 2] * c - im[i + k + len / 2] * s2, vi = re[i + k + len / 2] * s2 + im[i + k + len / 2] * c; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; } }
  const df = sr / N, mag = (f) => { const k = f / df, i = Math.floor(k), fr = k - i; const m0 = Math.hypot(re[i], im[i]), m1 = Math.hypot(re[i + 1], im[i + 1]); return m0 + (m1 - m0) * fr; };
  let best = f0, bv = -Infinity;
  for (let f = f0 * 0.4; f <= f0 * 2.5; f += 0.02) {
    let sc = 0; for (let k = 1; k <= 16; k++) { if (k * f > 3000) break; sc += mag(k * f) - mag((k - 0.5) * f); }
    if (sc > bv) { bv = sc; best = f; }
  }
  return best;
}

// ── V1 mass conservation ─────────────────────────────────────────────────────
if (want('V1')) {
console.log('\nV1 cylinder mass conservation (per-sample first-law bookkeeping, 0.4 s at 3500 rpm WOT)');
for (const bike of ['xr650l', 'nx650']) {
  const { m } = makeEngine(bike);
  m.w = 3500 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  m.setControls(3500, 1, 1, 3, 1, 20, 1, 0);
  const L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < 100; i++) m.render(L, R, 0, 128); // settle
  // every step: Δm must equal (ṁin − Σṁex)·dt − blow-by, with the blow-by remainder bracketed by an independent
  // orifice calculation (BLOWBY_AREA, γ-weight 0…1) and exactly zero while p ≤ p_atm
  let viol = 0, steps = 0, inSum = 0, bbSum = 0, worst = 0;
  const N = Math.round(0.4 * 48000);
  for (let i = 0; i < N; i++) {
    const p = m.p, T = m.T, m0 = m.m;
    m.render(L1, R1, 0, 1);
    let ex = 0; for (let j = 0; j < m.nEx; j++) ex += m.mdEx[j];
    const dIn = m.mdIn * m.dt, dEx = ex * m.dt;
    const bb = (m0 + dIn - dEx) - m.m;
    const lo = p > PATM ? Math.min(orificeFlow(BLOWBY_AREA, p, T, PATM, 293, 0), orificeFlow(BLOWBY_AREA, p, T, PATM, 293, 1)) * m.dt : 0;
    const hi = p > PATM ? Math.max(orificeFlow(BLOWBY_AREA, p, T, PATM, 293, 0), orificeFlow(BLOWBY_AREA, p, T, PATM, 293, 1)) * m.dt : 0;
    const tol = 1e-12 + 1e-9 * m0;
    if (bb < lo - tol || bb > hi + tol) { viol++; worst = Math.max(worst, Math.abs(bb - (bb < lo ? lo : hi)) / Math.max(m0, 1e-12)); }
    inSum += Math.max(0, dIn); bbSum += bb; steps++;
  }
  ok(viol === 0 && m.stats.floors === 0, `${bike}: ${steps} steps, Δm_cyl = (ṁin − ṁex − ṁblow-by)·dt on every step (violations ${viol}, worst ${worst.toExponential(1)} of m), floors ${m.stats.floors}`);
  const bbFrac = bbSum / Math.max(1e-12, inSum);
  ok(bbFrac > 0 && bbFrac < 0.02, `${bike}: blow-by ${(bbFrac * 100).toFixed(2)} % of inducted mass (plausible 0.1–2 %)`);
}

}
// ── V2 motoring compression ──────────────────────────────────────────────────
if (want('V2')) {
console.log('\nV2 motoring TDC pressure with the valves held shut (BDC → TDC, ignition off)');
for (const bike of BIKES) {
  const { m, cfg } = makeEngine(bike);
  m.LexT.fill(0); m.LinT.fill(0);
  m.event({ type: 'stop' });
  const rpm = 2000;
  m.setControls(rpm, 0, 0, 0, 1, 0, 0, 0);
  m.w = rpm * Math.PI / 30; m.th = 540 * DEG + 8 * Math.PI; // BDC before the firing TDC
  m.p = PATM; m.T = 300; m.V = m.Vt[1080]; m.m = m.p * m.V / (RG * m.T); m.mb = 0;
  let pmax = 0, thAt = 0;
  for (let i = 0; i < 48000 * 0.03; i++) { m.render(L1, R1, 0, 1); if (m.p > pmax) { pmax = m.p; thAt = m._deg(m.th); } }
  const cr = cfg.engine.cr, ideal = PATM * Math.pow(cr, 1.38);
  const ratio = pmax / ideal;
  ok(ratio > 0.82 && ratio < 1.02, `${bike}: p_TDC ${(pmax / 1e5).toFixed(2)} bar vs p0·CR^1.38 ${(ideal / 1e5).toFixed(2)} bar (CR ${cr}) → ${ratio.toFixed(3)} (heat loss + blow-by + real γ), at ${thAt.toFixed(1)}°`);
}

}
// ── V3 WOT performance ───────────────────────────────────────────────────────
if (want('V3')) {
console.log('\nV3 WOT brake torque / power vs specs (follow mode, stock exhaust, 1.2 s per point)');
function interp(curve, rpm) {
  if (!curve || !curve.length) return NaN;
  if (rpm <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) if (rpm <= curve[i][0]) { const f = (rpm - curve[i - 1][0]) / (curve[i][0] - curve[i - 1][0]); return curve[i - 1][1] + f * (curve[i][1] - curve[i - 1][1]); }
  return curve[curve.length - 1][1];
}
for (const bike of BIKES) {
  const ex = bike === 'xr650r' ? 'xr650r-stock-uncorked' : `${bike}-stock`;
  const rows = []; let peakT = 0, peakP = 0;
  const pts = QUICK ? [3500, 5500] : [2500, 3500, 4500, 5500, 6500];
  for (const rpm of pts) {
    const { m, cfg } = makeEngine(bike, ex);
    m.cycleLog = [];
    m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    m.setControls(rpm, 1, 1, 3, 1, 20, 1, 0);
    const L = new Float32Array(128), R = new Float32Array(128);
    for (let i = 0; i < 1.2 * 48000 / 128; i++) m.render(L, R, 0, 128);
    const cyc = m.cycleLog.filter((c) => c.t > 0.6);
    const tq = cyc.reduce((s, c) => s + c.torque, 0) / cyc.length;
    const imep = cyc.reduce((s, c) => s + c.imep, 0) / cyc.length;
    const spec = interp(cfg.engine.torqueCurve, rpm);
    peakT = Math.max(peakT, tq); peakP = Math.max(peakP, tq * rpm * Math.PI / 30);
    rows.push(`${rpm}: ${tq.toFixed(1)}/${spec.toFixed(1)} Nm IMEP ${(imep / 1e5).toFixed(1)} bar`);
  }
  const e = compileConfig(bike, SPECS[bike]).engine;
  const specT = e.torquePeak || Math.max(...(e.torqueCurve || [[0, 0]]).map((p) => p[1]));
  const specP = (e.powerHp || 0) * 745.7;
  console.log(`    ${bike}: ${rows.join(' · ')}`);
  ok(peakT / specT > 0.72 && peakT / specT < 1.15, `${bike}: peak brake torque ${peakT.toFixed(1)} Nm vs spec ${specT} Nm (${(peakT / specT * 100).toFixed(0)} %)`);
  if (specP && !QUICK) ok(peakP / specP > 0.6 && peakP / specP < 1.2, `${bike}: peak power ${(peakP / 1000).toFixed(1)} kW vs spec ${(specP / 1000).toFixed(1)} kW (${(peakP / specP * 100).toFixed(0)} %)`);
}

}
// ── V4 robustness ────────────────────────────────────────────────────────────
if (want('V4')) {
console.log('\nV4 NaN / floor / denormal checks across scenarios');
{
  const bikes = QUICK ? ['xr650l', 'nx650'] : BIKES;
  for (const bike of bikes) {
    const exs = [SAMPLE_EXHAUSTS[bike][0], SAMPLE_EXHAUSTS[bike][SAMPLE_EXHAUSTS[bike].length - 1], `${bike}-straight`];
    let nan = 0, floors = 0, denorm = 0, nonfinite = 0, n = 0;
    for (const ex of exs) for (const sc of ['idle', 'rev', 'decel', 'start']) {
      const r = renderScenario(bike, ex, sc);
      nan += r.model.stats.nan; floors += r.model.stats.floors; n++;
      for (let i = 0; i < r.L.length; i++) { const a = r.L[i], b = r.R[i]; if (!Number.isFinite(a) || !Number.isFinite(b)) nonfinite++; const x = Math.abs(a); if (x !== 0 && x < 1.2e-38) denorm++; }
      const chains = [...r.model.ex.slice(0, r.model.nEx), r.model.inC];
      for (const ch of chains) for (const arr of [...ch.f, ...ch.b]) for (let i = 0; i < arr.length; i++) { const x = Math.abs(arr[i]); if (x !== 0 && x < 2.3e-308) denorm++; }
    }
    ok(nan === 0 && floors === 0 && denorm === 0 && nonfinite === 0, `${bike}: ${n} renders (stock/loudest/straight × idle/rev/decel/start): NaN resets ${nan}, floor hits ${floors}, denormals ${denorm}, non-finite ${nonfinite}`);
  }
}

}
// ── V5 GC pressure ─────────────────────────────────────────────────────────
if (want('V5')) {
console.log('\nV5 garbage-collection pressure of the render loop (no retained growth; GC time ≪ audio budget)');
{
  const r = spawnSync(process.execPath, ['--expose-gc', '--input-type=module', '-e', `
    import { PerformanceObserver } from 'node:perf_hooks';
    import { PhysicalEngine } from '${path.join(root, 'src/audio/physical/model.js')}';
    import { compileConfig } from '${path.join(root, 'src/audio/physical/config.js')}';
    import { SPECS } from '${path.join(root, 'src/data/specs.js')}';
    let gcMs = 0, gcN = 0, gcMax = 0; const kinds = {}; let durs = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { gcMs += e.duration; gcN++; gcMax = Math.max(gcMax, e.duration); durs.push(e.duration); kinds[e.detail ? e.detail.kind : 0] = (kinds[e.detail ? e.detail.kind : 0] || 0) + 1; } }).observe({ entryTypes: ['gc'] });
    const m = new PhysicalEngine(48000, 1); m.configure(compileConfig('nx650', SPECS.nx650, {})); m.setMode('free');
    m.w = 140; m.primeCylinder();
    const L = new Float32Array(128), R = new Float32Array(128);
    const run = (s) => { for (let i = 0; i < s * 375; i++) { m.setControls(0, (i % 2000) < 700 ? 0.6 : 0.05, 0, 0, 1, 0, 1, 0); m.render(L, R, 0, 128); } };
    run(3); gc(); gc(); const h0 = process.memoryUsage().heapUsed;
    await new Promise((r) => setTimeout(r, 20)); gcMs = 0; gcN = 0; gcMax = 0; durs = [];
    const t0 = performance.now(); run(10); const dt = performance.now() - t0;
    await new Promise((r) => setTimeout(r, 20));
    gc(); gc(); const h2 = process.memoryUsage().heapUsed;
    console.log(JSON.stringify({ retainedKB: (h2 - h0) / 1024, cpu: dt / 10000, gcFrac: gcMs / 10000, gcN, gcMax, kinds, med: durs.sort((a, b) => a - b)[durs.length >> 1] || 0 }));
  `], { encoding: 'utf8' });
  let o = null; try { o = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { console.log(r.stdout, r.stderr); }
  ok(o && o.retainedKB < 256, `no retained heap growth over 10 s of audio: ${o ? o.retainedKB.toFixed(0) : '?'} kB`);
  ok(o && o.gcFrac < 0.02 && o.med < 0.5, `GC: ${o ? o.gcN : '?'} collections in 10 s of audio, ${o ? (o.gcFrac * 100).toFixed(2) : '?'} % of real time, median ${o ? o.med.toFixed(2) : '?'} ms, longest ${o ? o.gcMax.toFixed(2) : '?'} ms (shared machine; block budget 2.67 ms)`);
  if (o) console.log(`    Node single-thread cost: ${(o.cpu * 100).toFixed(1)} % of real time (NX650 twin pipe, blipping)`);
}

}
// ── A1 firing fundamental ────────────────────────────────────────────────────
if (want('A1')) {
console.log('\nA1 firing fundamental = rpm/120 (steady follow-mode holds; harmonic sieve on the spectrum)');
for (const bike of (QUICK ? ['xr650r', 'nx650'] : BIKES)) {
  for (const rpm of [1500, 3000, 5000]) {
    const { m } = makeEngine(bike, `${bike}-stock`);
    m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const N = 48000 * 1.6, L = new Float32Array(N), R = new Float32Array(N);
    for (let i = 0; i < N; i += 128) { m.setControls(rpm, 0.3, 0.3, 3, 1, 10, 1, 0); m.render(L, R, i, 128); }
    const mono = new Float32Array(N); for (let i = 0; i < N; i++) mono[i] = 0.5 * (L[i] + R[i]);
    const fp = firingPeriod(mono, 48000, 0.5, 1.6, rpm);
    const f = harmonicSieve(mono, 48000, 0.6, 1.6, rpm / 120);
    ok(Math.abs(f / (rpm / 120) - 1) < 0.02, `${bike} @${rpm}: expected ${(rpm / 120).toFixed(2)} Hz, harmonic-sieve fundamental ${f.toFixed(2)} Hz (envelope autocorr ${fp.measuredHz} Hz, ac ${fp.acPeak})`);
  }
}

}
// ── A2 clipping ─────────────────────────────────────────────────────────────
if (want('A2')) {
console.log('\nA2 exported WAVs never clip (fixed export gain + look-ahead limiter) — every sample-library exhaust, rev & decel');
for (const bike of BIKES) {
  for (const sc of ['rev', 'decel']) for (const ex of (QUICK ? SAMPLE_EXHAUSTS[bike].slice(0, 2) : SAMPLE_EXHAUSTS[bike])) {
    const r = renderScenario(bike, ex, sc);
    let pk0 = 0; for (let i = 0; i < r.L.length; i++) pk0 = Math.max(pk0, Math.abs(r.L[i]), Math.abs(r.R[i]));
    const lim = limitExport(r.L, r.R, r.fs);
    let pk = 0; for (let i = 0; i < r.L.length; i++) pk = Math.max(pk, Math.abs(r.L[i]), Math.abs(r.R[i]));
    ok(pk < 0.95, `${bike}/${ex}/${sc}: model peak ${(20 * Math.log10(pk0)).toFixed(1)} dBFS → export peak ${(20 * Math.log10(pk)).toFixed(1)} dBFS (limiter ${lim.grMaxDb} dB on ${(lim.limitedFrac * 100).toFixed(2)} % of samples)`);
  }
}

}
// ── A3 clicks ───────────────────────────────────────────────────────────────
if (want('A3')) {
console.log('\nA3 no clicks: rpm/throttle ramps, A/B exhaust swaps, listener swaps');
for (const bike of (QUICK ? ['xr650l'] : ['xr650l', 'nx650', 'dr650se'])) {
  // ramp: follow mode 1500 → 5500 rpm in 3 s, throttle 0.25 → 0.8
  {
    const { m } = makeEngine(bike, `${bike}-stock`);
    m.w = 1500 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const N = 48000 * 3.5, L = new Float32Array(N), R = new Float32Array(N);
    for (let i = 0; i < N; i += 128) { const t = i / 48000, f = Math.min(1, Math.max(0, (t - 0.3) / 3)); m.setControls(1500 + 4000 * f, 0.25 + 0.55 * f, 0.6, 3, 1, 10, 1, 0); m.render(L, R, i, 128); }
    const mono = L.map((v, i) => 0.5 * (v + R[i]));
    const cs = clickScore(mono, 48000, 0.3, 3.4);
    ok(cs < 6 && m.stats.afterfires === 0, `${bike}: rpm+throttle ramp click score ${cs} (max |Δx| / p99.9, < 6), afterfires ${m.stats.afterfires}`);
  }
  // A/B exhaust swaps every 0.8 s at 3000 rpm, then a listener swap. For each event the largest sample jump in
  // the 0.4 s after it is compared with the p99.9 jump of the steady states on either side (the louder, brighter
  // exhaust legitimately has bigger jumps); a click shows as an outlier ≫ 3.
  {
    const { m } = makeEngine(bike, `${bike}-stock`);
    const eng = compileConfig(bike, SPECS[bike]).engine;
    const exA = buildExhaust(eng, `${bike}-stock`, {}), exB = buildExhaust(eng, SAMPLE_EXHAUSTS[bike][1], {});
    m.w = 3000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const sr = 48000, N = sr * 5.2, L = new Float32Array(N), R = new Float32Array(N);
    const events = [];
    for (let i = 0; i < N; i += 128) {
      const t = i / sr;
      if (t >= 0.8 + events.length * 0.8 && events.length < 5) { if (events.length < 4) m.setExhaust(events.length % 2 ? exA : exB, false); else m.setListener('rider'); events.push(t); }
      m.setControls(3000, 0.35, 0.3, 3, 1, 10, 1, 0); m.render(L, R, i, 128);
    }
    const mono = L.map((v, i) => 0.5 * (v + R[i]));
    const p999 = (t0, t1) => { const d = []; for (let i = Math.floor(t0 * sr); i < Math.floor(t1 * sr); i++) d.push(Math.abs(mono[i] - mono[i - 1])); d.sort((a, b) => a - b); return d[Math.floor(d.length * 0.999)]; };
    let worst = 0; const per = [];
    for (const t of events) {
      const base = Math.max(p999(t - 0.35, t), p999(t + 0.45, t + 0.75));
      let w = 0; for (let i = Math.floor(t * sr); i < Math.floor((t + 0.4) * sr); i++) w = Math.max(w, Math.abs(mono[i] - mono[i - 1]) / base);
      per.push(w.toFixed(2)); worst = Math.max(worst, w);
    }
    ok(worst < 3, `${bike}: 4 A/B swaps (stock ↔ ${SAMPLE_EXHAUSTS[bike][1]}) + listener swap: jump / steady p99.9 per event ${per.join(' ')} (< 3)`);
  }
}
}

// ── MC multi-cylinder engine (multicyl.js) ──────────────────────────────────
const cal = (cond, msg) => console.log(`  ${cond ? 'CAL ok ' : 'CAL off'} ${msg}`); // calibration targets: reported, not failures
function renderEq(Cls, bike, ex, scen) {
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: ex });
  const m = new Cls(48000, 7); m.configure(cfg);
  const sc = scenario(scen, cfg.engine); m.setMode(sc.mode); sc.setup(m);
  const N = Math.round(sc.dur * 48000), L = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i += 128) { const c = sc.at(i / 48000, m); m.setControls(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]); if (sc.mode === 'free') m.c.loadTorque = 0; m.render(L, R, i, Math.min(128, N - i)); }
  return { L, R, st: m.stats };
}
if (want('MC0')) {
  console.log('\nMC0 MultiEngine (graph network, N = 1) on single-cylinder configs == PhysicalEngine');
  const cases = QUICK ? [['xr650l', 'xr650l-stock', 'decel']] : [['xr650l', 'xr650l-stock', 'decel'], ['nx650', 'nx650-stock', 'rev'], ['dr650se', 'dr650-fmf-q4', 'rev'], ['xt600', 'xt600-stock', 'start']];
  for (const [bike, ex, scen] of cases) {
    const a = renderEq(PhysicalEngine, bike, ex, scen), b = renderEq(MultiEngine, bike, ex, scen);
    let se = 0, sa = 0, d = 0;
    for (let i = 0; i < a.L.length; i++) { const e = a.L[i] - b.L[i]; se += e * e; sa += a.L[i] * a.L[i]; d = Math.max(d, Math.abs(e)); }
    const errDb = 10 * Math.log10(se / sa + 1e-30);
    ok(errDb < -140 && a.st.cycles === b.st.cycles && a.st.afterfires === b.st.afterfires, `${bike}/${ex}/${scen}: error ${errDb.toFixed(1)} dB re signal (max |Δ| ${d.toExponential(1)}), cycles ${a.st.cycles}/${b.st.cycles}, pops ${a.st.afterfires}/${b.st.afterfires}`);
  }
  // the app path: createEngine() must hand single-cylinder configs to the untouched PhysicalEngine class
  const single = BIKES.every((b) => { const e = createEngine(48000, 1, compileConfig(b, SPECS[b])); return e.constructor === PhysicalEngine; });
  ok(single, 'createEngine(): every app bike (single cylinder, catalogue exhaust) runs the unmodified PhysicalEngine class');
}
if (want('MC1')) {
  console.log('\nMC1 ideal firing combs (identical cylinders, N separate equal pipes, exhaust radiation only, 2000 rpm)');
  const zeros = (r, ks) => Math.max(...ks.map((k) => r.k[k]));
  const t270 = measureOrders('f900xr', { ideal: true, net: 'symmetric', src: 'exhaust', firing: [0, 270], rpm: 2000, dur: 2 });
  console.log('    ' + fmtOrders(t270));
  ok(zeros(t270, [4, 12]) < -35 && t270.k[4] < Math.min(t270.k[3], t270.k[5]) - 20, `270° twin: comb zeros k4 ${t270.k[4]} dB, k12 ${t270.k[12]} dB re max (< −35, k4 ≥ 20 dB under k3/k5)`);
  const t360 = measureOrders('f900xr', { ideal: true, net: 'symmetric', src: 'exhaust', firing: [0, 360], rpm: 2000, dur: 2 });
  console.log('    ' + fmtOrders(t360));
  ok(zeros(t360, [1, 3, 5, 7]) < -40, `360° twin: odd orders k1/3/5/7 ≤ ${zeros(t360, [1, 3, 5, 7])} dB (< −40), odd/even ${t360.oddEvenDb} dB`);
  const t180 = measureOrders('f900xr', { ideal: true, net: 'symmetric', src: 'exhaust', firing: [0, 180], rpm: 2000, dur: 2 });
  console.log('    ' + fmtOrders(t180));
  ok(zeros(t180, [2, 6, 10]) < -35, `180° twin: k ≡ 2 (mod 4) zeros k2/6/10 ≤ ${zeros(t180, [2, 6, 10])} dB (< −35)`);
  const t4 = measureOrders('fz6', { ideal: true, net: 'symmetric', src: 'exhaust', rpm: 2000, dur: 2 });
  console.log('    ' + fmtOrders(t4));
  ok(zeros(t4, [1, 2, 3, 5, 6, 7]) < -40, `flat-plane four (1-2-4-3): k ≢ 0 (mod 4) for k ≤ 7 ≤ ${zeros(t4, [1, 2, 3, 5, 6, 7])} dB (< −40), non-firing/firing ${t4.nonFiringDb} dB`);
}
if (want('MC2')) {
  console.log('\nMC2 stock firing fingerprints at the listener (MULTI-CYLINDER-DESIGN.md §4.3 / §11 M4, M5, M12)');
  const f9 = measureOrders('f900xr', { rpm: 1250, dur: 3 });
  console.log('    ' + fmtOrders(f9));
  ok(f9.k[4] < Math.min(f9.k[3], f9.k[5]) - 6, `F 900 XR idle: k4 a local minimum (${f9.k[3]} / ${f9.k[4]} / ${f9.k[5]} dB)`);
  cal(f9.oddEvenDb >= -9 && f9.oddEvenDb <= 5, `F 900 XR idle odd/even ${f9.oddEvenDb} dB (270° recordings −9…+5)`);
  const f9b = measureOrders('f900xr', { rpm: 1250, dur: 3, firing: [0, 360] });
  ok(f9b.oddEvenDb < -20, `F 900 XR pipes with a 360° crank: odd/even ${f9b.oddEvenDb} dB (≤ −20; F 800 GS −24…−26)`);
  const z = measureOrders('fz6', { rpm: 1300, dur: 3 });
  console.log('    ' + fmtOrders(z));
  const nf = (r) => { let b = 0; for (let k = 1; k < r.k.length; k++) if (k % 4 && (!b || r.k[k] > r.k[b])) b = k; return b; };
  ok(nf(z) % 4 === 2, `FZ6 idle: strongest non-firing order k${nf(z)} (${z.k[nf(z)]} dB) is k ≡ 2 (mod 4), as on the inline-4 recordings`);
  cal(z.nonFiringDb >= -24 && z.nonFiringDb <= -13, `FZ6 idle non-firing/firing ${z.nonFiringDb} dB (recordings −13…−24)`);
  const zc = measureOrders('fz6', { rpm: 4700, thr: 0.25, load: 0.35, dur: 2 });
  console.log('    ' + fmtOrders(zc));
  cal(zc.nonFiringDb >= -12.5 && zc.nonFiringDb <= -10.5, `FZ6 cruise 4700 rpm non-firing/firing ${zc.nonFiringDb} dB (R6 −10.7…−12.3)`);
  const zs = measureOrders('fz6', { ex: 'fz6-slipon', rpm: 1300, dur: 3 });
  cal(zs.nonFiringDb - z.nonFiringDb >= 5, `FZ6 slip-on raises the sub-firing orders: ${zs.nonFiringDb} vs stock ${z.nonFiringDb} dB (M8: ≥ +5 dB)`);
}
if (want('MC4')) {
  console.log('\nMC4 robustness: lab bikes × scenarios × exhausts × quality (NaN, floors, model peak, clicks), exhaust A/B swaps');
  for (const bike of (QUICK ? ['fz6'] : LAB_BIKES)) {
    for (const ex of (QUICK ? LAB_EXHAUSTS[bike].slice(0, 1) : LAB_EXHAUSTS[bike])) for (const q of (QUICK || ex !== `${bike}-stock` ? ['high'] : ['high', 'verylow'])) {
      const res = [];
      let bad = 0;
      for (const sc of ['idle', 'rev', 'decel', 'start']) {
        const r = renderScenario(bike, ex, sc, { quality: q });
        let pk = 0, nan = 0; for (let i = 0; i < r.L.length; i++) { const v = r.L[i]; if (v !== v) nan++; else pk = Math.max(pk, Math.abs(v), Math.abs(r.R[i])); }
        const mono = r.L.map((v, i) => 0.5 * (v + r.R[i]));
        const cs = sc === 'idle' ? clickScore(mono, 48000, 0.5, r.dur) : 0;
        const st = r.model.stats;
        if (nan || st.nan || st.floors || pk >= 4 || cs >= 8) bad++;
        res.push(`${sc} pk ${(20 * Math.log10(pk + 1e-12)).toFixed(1)} dBFS${sc === 'idle' ? ` click ${cs}` : ''} nan ${nan + st.nan} fl ${st.floors} pops ${st.afterfires}`);
      }
      ok(bad === 0, `${bike}/${ex}/${q}: ${res.join(' · ')}`);
    }
  }
  for (const bike of (QUICK ? ['fz6'] : ['f900xr', 'fz6'])) {
    const cfg = compileConfig(bike, null, { exhaust: `${bike}-stock` });
    const m = createEngine(48000, 3, cfg); m.configure(cfg); m.setMode('follow');
    const exA = buildExhaust(cfg.engine, `${bike}-stock`, {}), exB = buildExhaust(cfg.engine, `${bike}-slipon`, {});
    m.w = 3000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const sr = 48000, N = sr * 5.2, L = new Float32Array(N), R = new Float32Array(N), events = [];
    for (let i = 0; i < N; i += 128) {
      const t = i / sr;
      if (t >= 0.8 + events.length * 0.8 && events.length < 5) { if (events.length < 4) m.setExhaust(events.length % 2 ? exA : exB, false); else m.setListener('rider'); events.push(t); }
      m.setControls(3000, 0.35, 0.3, 3, 1, 10, 1, 0); m.render(L, R, i, 128);
    }
    const mono = L.map((v, i) => 0.5 * (v + R[i]));
    const p999 = (t0, t1) => { const d = []; for (let i = Math.floor(t0 * sr); i < Math.floor(t1 * sr); i++) d.push(Math.abs(mono[i] - mono[i - 1])); d.sort((a, b) => a - b); return d[Math.floor(d.length * 0.999)]; };
    let worst = 0; const per = [];
    for (const t of events) {
      const base = Math.max(p999(t - 0.35, t), p999(t + 0.45, t + 0.75));
      let w = 0; for (let i = Math.floor(t * sr); i < Math.floor((t + 0.4) * sr); i++) w = Math.max(w, Math.abs(mono[i] - mono[i - 1]) / base);
      per.push(w.toFixed(2)); worst = Math.max(worst, w);
    }
    ok(worst < 3 && m.stats.nan === 0, `${bike}: 4 A/B network swaps (stock ↔ slip-on) + listener swap: jump / steady p99.9 per event ${per.join(' ')} (< 3), NaN ${m.stats.nan}`);
  }
}
if (want('MC5')) {
  console.log('\nMC5 phase-cloned quality tiers keep the firing fingerprint');
  for (const [bike, rpm] of [['fz6', 1300], ['f900xr', 1250]]) {
    const hi = measureOrders(bike, { rpm, dur: 2 });
    for (const q of ['low', 'verylow']) {
      const lo = measureOrders(bike, { rpm, dur: 2, quality: q });
      // the strong orders (≥ −12 dB re max in 'high') must survive; the comb zeros stay zeros
      const f = []; for (let k = 1; k < hi.k.length; k++) if (hi.k[k] > -12) f.push(k);
      const dev = Math.max(...f.map((k) => Math.abs(lo.k[k] - hi.k[k])));
      const zeroOk = bike === 'fz6' ? Math.max(lo.k[1], lo.k[2], lo.k[3]) < -30 : lo.k[4] < Math.min(lo.k[3], lo.k[5]) - 6;
      ok(dev < 4 && zeroOk && lo.stats.nan === 0, `${bike} ${q}: strong orders k${f.join('/')} within ${dev.toFixed(1)} dB of 'high' (< 4), comb zero kept (${bike === 'fz6' ? `k1-3 ≤ ${Math.max(lo.k[1], lo.k[2], lo.k[3])}` : `k4 ${lo.k[4]}`} dB), odd/even ${lo.oddEvenDb} vs ${hi.oddEvenDb}, non-firing ${lo.nonFiringDb} vs ${hi.nonFiringDb} dB`);
      console.log('      ' + fmtOrders(lo));
    }
  }
}
if (want('MC6')) {
  console.log('\nMC6 Node single-thread cost per tier (follow 6000 rpm, half throttle, after JIT warm-up; informational)');
  for (const bike of ['f900xr', 'fz6']) {
    const out = [];
    for (const q of ['high', 'low', 'verylow']) {
      const cfg = compileConfig(bike, null, { exhaust: `${bike}-stock` });
      const m = createEngine(48000, 3, cfg); m.configure(cfg); m.setQuality(q); m.setMode('follow');
      m.w = 6000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
      const L = new Float32Array(128), R = new Float32Array(128);
      for (let i = 0; i < 48000; i += 128) { m.setControls(6000, 0.5, 0.5, 3, 1, 20, 1, 0); m.render(L, R, 0, 128); }
      const t0 = performance.now();
      for (let i = 0; i < 48000 * 3; i += 128) { m.setControls(6000, 0.5, 0.5, 3, 1, 20, 1, 0); m.render(L, R, 0, 128); }
      out.push(`${q} ${((performance.now() - t0) / 3000 * 100).toFixed(1)} %`);
    }
    console.log(`    ${bike}: ${out.join(' · ')} of one core`);
  }
}

// ── T2 two-stroke engine (twostroke.js, networks-2t.js; research/tomos/sounds/TWO-STROKE-DESIGN.md) ────────────
function make2T(bike, ex, { rpm = 4000, mode = 'follow', limiter = null, intake = null } = {}) {
  const cfg = compileConfig(bike, null, { exhaust: ex, intake });
  // limiter: moves the (soft) rev ceiling out of the way. Since REALISM-OVERHAUL A1 a Tomos has no ignition cut; its
  // ceiling is the contact-breaker float / coil-dwell skip law (twostroke.js), so the onset moves along with it
  if (limiter) { cfg.engine.limiter = limiter; cfg.engine.ign = { ...cfg.engine.ign, floatRpm: limiter }; }
  const m = createEngine(48000, 7, cfg); m.configure(cfg); m.setMode(mode);
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  return { m, cfg };
}
function run2T(m, sec, ctl, onSample) {
  const N = Math.round(sec * 48000), L = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i += 128) {
    const c = ctl(i / 48000); m.setControls(c[0], c[1], c[2] ?? 0.5, c[3] ?? 3, 1, 20, 1, 0);
    if (!onSample) m.render(L, R, i, Math.min(128, N - i));
    else for (let k = i; k < Math.min(i + 128, N); k++) { m.render(L, R, k, 1); onSample(m, k); }
  }
  return { L, R };
}
/** sub-harmonic ratio (dB): mean |X((k−½)·f1)| − mean |X(k·f1)|, k = 1…6, 1 s Hann frames (as _scripts/analyse_2t.py) */
function shrDb(x, sr, t0, t1, f1) {
  const out = [];
  for (let t = t0; t + 1 <= t1; t += 0.5) {
    const N = 1 << 16, a = Math.floor(t * sr), n = sr;
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < n; i++) re[i] = x[a + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= N; len <<= 1) { const ang = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(ang * k), s2 = Math.sin(ang * k); const ur = re[i + k], ui = im[i + k]; const vr = re[i + k + len / 2] * c - im[i + k + len / 2] * s2, vi = re[i + k + len / 2] * s2 + im[i + k + len / 2] * c; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; } }
    const db = (f) => { const i = Math.round(f / (sr / N)); let m = 0; for (let q = i - 2; q <= i + 2; q++) m = Math.max(m, Math.hypot(re[q], im[q])); return 20 * Math.log10(m + 1e-12); };
    let sh = 0, hh = 0; for (let k = 1; k <= 6; k++) { sh += db((k - 0.5) * f1); hh += db(k * f1); }
    out.push((sh - hh) / 6);
  }
  out.sort((p, q) => p - q);
  return out[Math.floor(out.length / 2)];
}
if (want('T2')) {
  console.log('\nT2 two-stroke engine: ports → pressure traces, crankcase pump, mass, 4-stroking, tuned pipe, high rpm');
  const { twoStrokeGeometry, twoStrokeMmToDeg, TwoStrokeEngine } = await import('../src/audio/physical/twostroke.js');
  const { tunedLength } = await import('../src/audio/physical/networks-2t.js');
  // T2.1 factory port map → timing heights, blowdown, ignition mm → ° (TWO-STROKE-DESIGN §4, §7.2 tables)
  {
    const e = compileConfig('tomos_a35', null).engine, G = twoStrokeGeometry(e);
    const mm = [[0.8, 14.1], [1.5, 19.4], [2.0, 22.4], [3.5, 29.9]].map(([x, d]) => Math.abs(twoStrokeMmToDeg(x, 0.0215, 0.09) - d));
    ok(Math.abs(G.exOpen - 112.5) < 0.01 && Math.abs(G.hEx * 1e3 - 11.05) < 0.06 && Math.abs(G.trOpen - 133) < 0.01 && Math.abs(G.hTr * 1e3 - 5.45) < 0.06 && G.blowdown === 20.5 && Math.max(...mm) < 0.15,
      `A35 ports 135°/94°: EO ${G.exOpen}° ATDC, h_ex ${(G.hEx * 1e3).toFixed(2)} mm, TO ${G.trOpen}°, h_tr ${(G.hTr * 1e3).toFixed(2)} mm (step ${((G.hEx - G.hTr) * 1e3).toFixed(2)} vs 5.5 printed), blowdown ${G.blowdown}°, 1.5 mm BTDC = ${G.advDeg.toFixed(2)}°; mm→° table max error ${Math.max(...mm).toFixed(2)}°`);
    const all = ['tomos_a35', 'tomos_apn6', 'tomos_d7'].every((b) => { const c = compileConfig(b, null); const m = createEngine(48000, 1, c); return m instanceof TwoStrokeEngine && m.kind === '2T'; });
    const singles = BIKES.every((b) => createEngine(48000, 1, compileConfig(b, SPECS[b])).constructor === PhysicalEngine);
    ok(all && singles, `createEngine(): type '2T' → TwoStrokeEngine for the three Tomos defs; the five app singles still get the unmodified PhysicalEngine`);
  }
  // T2.2 pressure traces over 3 revolutions at WOT 4000 (stock A35): event angles, blowdown, crankcase pump, pmax
  {
    const { m } = make2T('tomos_a35', 'tomos_a35-stock', { rpm: 4000 });
    run2T(m, 1.5, () => [4000, 1]);
    const tr = [];
    run2T(m, 3 * 60 / 4000 + 0.002, () => [4000, 1], (mm) => tr.push({ d: mm._deg2(mm.th), p: mm.p, pc: mm.pc, md: mm.mdExP, mt: mm.mdTr, mi: mm.mdIn, ry: mm.reedY }));
    const G = m.geo2, inWin = (d, a, b) => d >= a && d <= b;
    // tolerance one sample step + 0.1° (4000 rpm: 0.5°/sample; a sample's flow belongs to the step that ENDS at its angle,
    // so the last open step can end up to one step past the edge; ±0.5° flipped on the sampling phase, realism-fix-2)
    const tol = 6 * 4000 / 48000 + 0.1;
    const exLeak = tr.filter((s) => !inWin(s.d, G.exOpen - tol, G.exClose + tol) && s.md !== 0).length;
    const trLeak = tr.filter((s) => !inWin(s.d, G.trOpen - tol, G.trClose + tol) && s.mt !== 0).length;
    const near = (a) => tr.reduce((b, s) => (Math.abs(s.d - a) < Math.abs(b.d - a) ? s : b));
    const pEO = near(G.exOpen).p, pTO = near(G.trOpen).p;
    const fwd = tr.reduce((s, x) => s + Math.max(0, x.mt), 0), back = tr.reduce((s, x) => s + Math.max(0, -x.mt), 0);
    let pk = tr[0], ck = tr[0], cn = tr[0]; for (const s of tr) { if (s.p > pk.p) pk = s; if (s.pc > ck.pc) ck = s; if (s.pc < cn.pc) cn = s; }
    const pkA = pk.d > 180 ? pk.d - 360 : pk.d, cnA = cn.d > 180 ? cn.d - 360 : cn.d;
    ok(exLeak === 0 && trLeak === 0, `exhaust flow only inside EO ${G.exOpen}°…EC ${G.exClose}°, transfer flow only inside TO ${G.trOpen}°…TC ${G.trClose}° (samples outside: ${exLeak} / ${trLeak})`);
    const s10 = near(G.trOpen + 12);
    ok(pEO > 2.5e5 && pTO < 0.6 * pEO && s10.p < s10.pc && fwd > 3 * back, `blowdown: p(EO) ${(pEO / 1e5).toFixed(2)} bar → p(TO) ${(pTO / 1e5).toFixed(2)} bar (< 0.6×), 12° after TO cylinder ${(s10.p / 1e5).toFixed(2)} < crankcase ${(s10.pc / 1e5).toFixed(2)} bar; transfer forward/back-flow mass ${(fwd / Math.max(back, 1e-12)).toFixed(0)} : 1 (> 3)`);
    ok(pkA > 8 && pkA < 30 && pk.p > 15e5 && pk.p < 50e5, `pmax ${(pk.p / 1e5).toFixed(1)} bar at ${pkA.toFixed(1)}° ATDC (8…30°, 15…50 bar)`);
    ok(ck.d > 90 && ck.d < 200 && cnA > -90 && cnA < 60 && ck.pc > 1.25e5 && cn.pc < 0.95e5, `crankcase pump: max ${(ck.pc / 1e5).toFixed(2)} bar at ${ck.d.toFixed(0)}° (piston descending, before/at TO), min ${(cn.pc / 1e5).toFixed(2)} bar at ${cnA.toFixed(0)}° (around TDC)`);
    ok(tr.some((s) => s.ry > 1e-4) && tr.some((s) => s.ry === 0), `reed petal opens (max lift ${(Math.max(...tr.map((s) => s.ry)) * 1e3).toFixed(1)} mm) and seats again within a revolution`);
  }
  // T2.3 mass conservation: steady WOT 4500, 1 s: intake mass in = exhaust mass out (cylinder + crankcase store)
  {
    const { m } = make2T('tomos_a35', 'tomos_a35-stock', { rpm: 4500 });
    run2T(m, 1.2, () => [4500, 1]);
    let mIn = 0, mOut = 0; const s0 = m.m + m.mc;
    run2T(m, 1.0, () => [4500, 1], (mm) => { mIn += mm.mdIn / 48000; mOut += mm.mdExP / 48000; });
    const store = m.m + m.mc - s0, err = (mIn - mOut - store) / mIn;
    ok(Math.abs(err) < 0.02, `mass balance over 1 s WOT 4500: in ${(mIn * 1e3).toFixed(3)} g, out ${(mOut * 1e3).toFixed(3)} g, store Δ ${(store * 1e6).toFixed(2)} mg → error ${(err * 100).toFixed(2)} % (< 2 %)`);
  }
  // T2.4 part load → x_r → misfire → period-2 "4-stroking" (emergent: no scripted pattern)
  {
    const res = {};
    for (const [name, thr] of [['part', 0.06], ['wot', 1]]) {
      const { m } = make2T('tomos_a35', 'tomos_a35-stock', { rpm: 3000 }); m.cycleLog = [];
      const { L, R } = run2T(m, 4, () => [3000, thr]);
      const cl = m.cycleLog.filter((c) => c.t > 1);
      const mis = cl.map((c) => (c.complete < 0.5 ? 1 : 0)), n = mis.length;
      let afterMis = 0, nMis = 0, afterFire = 0, nFire = 0, xrAfterMis = 0;
      for (let i = 1; i < n; i++) { if (mis[i - 1]) { nMis++; afterMis += mis[i]; xrAfterMis += cl[i].xr; } else { nFire++; afterFire += mis[i]; } }
      const mono = L.map((v, i) => 0.5 * (v + R[i]));
      res[name] = { frac: mis.reduce((a, b) => a + b, 0) / n, pMM: nMis ? afterMis / nMis : 0, pFM: nFire ? afterFire / nFire : 0, xrMean: cl.reduce((a, c) => a + c.xr, 0) / n, xrAfterMis: nMis ? xrAfterMis / nMis : 0, shr: shrDb(mono, 48000, 1, 4, 3000 / 60), nan: m.stats.nan || 0 };
    }
    const p = res.part, w = res.wot;
    // realism-fix-1: the logistic dilution limit (x_r50 0.80) 4-strokes far less at light load than the old linear ramp
    // (Simson stand fs-488695 half-order −11.5 dB at 3570 neutral: the old 36–60 % of the revolutions gave −1…−3 dB)
    ok(p.frac > 0.05 && w.frac < 0.02, `misfires: throttle 6 % ${(p.frac * 100).toFixed(0)} % of revolutions (> 5 %; > 15 % before the logistic limit, realism-fix-1), WOT ${(w.frac * 100).toFixed(1)} % (< 2 %)`);
    ok(p.pMM < p.pFM && p.xrAfterMis < p.xrMean, `memory: P(misfire | misfire before) ${p.pMM.toFixed(2)} < P(misfire | fired before) ${p.pFM.toFixed(2)}; x_r after a misfire ${p.xrAfterMis.toFixed(2)} < mean ${p.xrMean.toFixed(2)} (the unburned charge stays → next cycle fires)`);
    ok(p.shr - w.shr >= 8, `sub-harmonic ratio (k − ½ orders): part load ${p.shr.toFixed(1)} dB vs WOT ${w.shr.toFixed(1)} dB → ${(p.shr - w.shr).toFixed(1)} dB apart (≥ 8, TWO-STROKE-DESIGN §16.3)`);
  }
  // T2.5 expansion chamber: on-pipe rpm vs the tuned length L_t = c·E_o/(12·N) (c = travel-time mean of the simulated T(x))
  {
    const ex = 'tomos_d7-chamber', rows = [];
    for (let rpm = 9000; rpm <= 13000; rpm += 500) {
      const { m, cfg } = make2T('tomos_d7', ex, { rpm, limiter: 20000 }); m.cycleLog = [];
      run2T(m, QUICK ? 1.4 : 2, () => [rpm, 1]);
      const cl = m.cycleLog.filter((c) => c.t > (QUICK ? 0.8 : 1));
      const Lt = tunedLength(cfg.exhaust.meta.parts), X = m.exG; let x = 0, tt = 0;
      for (let k = X.b0[X.pBr[0]]; k < X.b1[X.pBr[0]] && x < Lt; k++) { const l = Math.min(X.L[k], Lt - x); tt += l / X.c[k]; x += l; }
      rows.push({ rpm, ce: cl.reduce((a, c) => a + c.ce, 0) / cl.length, Npred: (Lt / tt) * cfg.engine.ports.ex.dur / (12 * Lt), Lt, c: Lt / tt });
    }
    const best = rows.reduce((p, r) => (r.ce > p.ce ? r : p)), low = Math.min(...rows.filter((r) => r.rpm <= 10000).map((r) => r.ce));
    const err = best.rpm / best.Npred - 1;
    ok(Math.abs(err) <= 0.10, `D7 chamber (L_t ${(best.Lt * 1e3).toFixed(0)} mm, E_o 190°, c_eff ${best.c.toFixed(0)} m/s): trapped charge peaks at ${best.rpm} rpm, L_t predicts ${best.Npred.toFixed(0)} → ${(err * 100).toFixed(1)} % (±10 %)`);
    ok(best.ce > 1.3 * low, `"on the pipe": charging efficiency ${best.ce.toFixed(2)} at ${best.rpm} vs ${low.toFixed(2)} below 10,000 rpm (× ${(best.ce / low).toFixed(2)}, > 1.3)`);
    console.log('      CE: ' + rows.map((r) => `${r.rpm / 1000}k ${r.ce.toFixed(2)}`).join(' · '));
    // the stock-port (E_o 135°) road engines' generated chambers: the pipe's gain (charging efficiency re the stock can)
    // must peak within ±10 % of the rpm the generator was asked for (networks-2t.js eoEffective: on 135° ports the rules
    // pipe built with the full E_o came on 21–26 % low — sound-review 2026-12-17, fixed two-stroke-fixes 2026-12)
    if (!QUICK) for (const [bike, cex, sex, Nd] of [['tomos_a35', 'tomos_a35-chamber', 'tomos_a35-stock', 6500], ['tomos_apn6', 'tomos_apn6-chamber', 'tomos_apn6-stock', 6000]]) {
      const rr = [];
      const ceAt = (ex, rpm) => { const { m } = make2T(bike, ex, { rpm, limiter: 20000 }); m.cycleLog = []; run2T(m, 2, () => [rpm, 1]); const cl = m.cycleLog.filter((c) => c.t > 1); return cl.reduce((a, c) => a + c.ce, 0) / cl.length; };
      for (let rpm = 4500; rpm <= 8000; rpm += 500) { const ch = ceAt(cex, rpm), st = ceAt(sex, rpm); rr.push({ rpm, ch, st, g: ch / st }); }
      const b = rr.reduce((p, r) => (r.g > p.g ? r : p)), e = b.rpm / Nd - 1;
      ok(Math.abs(e) <= 0.10 && b.g > 1.1, `${cex} (generated for ${Nd} rpm, E_o 135° → E_o,eff 102°): gain over the stock can peaks at ${b.rpm} rpm (× ${b.g.toFixed(2)}, CE ${b.ch.toFixed(2)} vs ${b.st.toFixed(2)}) → ${(e * 100).toFixed(1)} % (±10 %, gain > 1.1)`);
    }
  }
  // T2.6 WOT torque / power vs the factory points (calibration targets, TWO-STROKE-DESIGN §15)
  {
    const tq = (bike, ex, rpm) => { const { m } = make2T(bike, ex, { rpm, limiter: 20000 }); m.cycleLog = []; run2T(m, 2, () => [rpm, 1]); const cl = m.cycleLog.filter((c) => c.t > 1); return cl.reduce((a, c) => a + c.torque, 0) / cl.length; };
    const a1 = tq('tomos_a35', 'tomos_a35-stock', 3500), a2 = tq('tomos_a35', 'tomos_a35-stock', 5200);
    ok(Math.abs(a1 / 3.5 - 1) <= 0.1 && Math.abs(a2 * 5200 * Math.PI / 30 / 1450 - 1) <= 0.1, `A35 stock WOT: ${a1.toFixed(2)} Nm @ 3500 (factory 3.5, ${((a1 / 3.5 - 1) * 100).toFixed(0)} %), ${(a2 * 5200 * Math.PI / 30 / 1000).toFixed(2)} kW @ 5200 (factory 1.45, ${((a2 * 5200 * Math.PI / 30 / 1450 - 1) * 100).toFixed(0)} %) — ±10 %`);
    if (!QUICK) {
      const b1 = tq('tomos_apn6', 'tomos_apn6-stock', 3500), b2 = tq('tomos_apn6', 'tomos_apn6-stock', 5000), d = tq('tomos_d7', 'tomos_d7-chamber', 11500);
      cal(Math.abs(b1 / 4.02 - 1) <= 0.1, `APN 6 stock WOT ${b1.toFixed(2)} Nm @ 3500 (factory 4.02), ${(b2 * 5000 * Math.PI / 30 / 1000).toFixed(2)} kW @ 5000 (factory 1.85) — CR 6.5 caps it`);
      cal(Math.abs(d * 12000 * Math.PI / 30 / 7000 - 1) <= 0.1, `D7 chamber WOT ${(d * 11500 * Math.PI / 30 / 1000).toFixed(2)} kW @ 11,500 (factory 7 kW @ 12,000)`);
    }
  }
  // T2.7 robustness: every Tomos exhaust × scenario (NaN, floors, clicks), and the racer at 16,000 rpm with ×3 sub-steps
  {
    const list = QUICK ? [['tomos_a35', 'tomos_a35-stock']] : [['tomos_a35', 'tomos_a35-stock'], ['tomos_a35', 'tomos_a35-chamber-open'], ['tomos_a35', 'tomos_a35-homoet6p'], ['tomos_apn6', 'tomos_apn6-nobaffle'], ['tomos_d7', 'tomos_d7-chamber']];
    for (const [bike, ex] of list) {
      const bad = [];
      for (const scen of ['idle', 'rev', 'decel', 'start']) {
        const r = renderScenario(bike, ex, scen);
        let nan = 0, pk = 0; for (let i = 0; i < r.L.length; i++) { const v = r.L[i]; if (v !== v) nan++; else pk = Math.max(pk, Math.abs(v)); }
        const mono = r.L.map((v, i) => 0.5 * (v + r.R[i]));
        // afterfire pops are real transients: with pops the outlier limit is wider
        // 'start': the first fire after the kick (0.50 s) is a real bang whose sample step did not change with the artifact
        // fixes (A35 stock 4.95e-2 vs 4.92e-2), but the p99.9 denominator fell 2.7× when the one-sample slap / port deltas
        // went (REALISM-OVERHAUL A3/A4) → the score is taken from 0.6 s and the first-fire step is bounded by its local peak
        const t0 = scen === 'start' ? 0.6 : 0.2;
        let ffBad = false; if (scen === 'start') { let st = 0, lp = 0; for (let i = Math.round(0.4 * 48000); i < Math.round(0.6 * 48000); i++) { st = Math.max(st, Math.abs(mono[i] - mono[i - 1])); lp = Math.max(lp, Math.abs(mono[i])); } ffBad = st > 1.5 * lp; }
        const cs = ffBad ? 99 : clickScore(mono, 48000, t0, r.dur), pops = r.model.stats.afterfires, lim = pops > 0 ? 25 : 12;
        if (nan || pk > 6 || cs > lim) bad.push(`${scen}: NaN ${nan} peak ${pk.toFixed(2)} click ${cs} (pops ${pops})`);
        else bad.push(`${scen} ok (pk ${(20 * Math.log10(pk)).toFixed(0)} dBFS, click ${cs}${pops ? `, ${pops} pops` : ''})`);
      }
      ok(bad.every((s) => / ok /.test(s)), `${ex}: ${bad.join(' · ')}`);
    }
    const { m } = make2T('tomos_d7', 'tomos_d7-homoet6p', { rpm: 16000, limiter: 17000 });
    const { L } = run2T(m, 1.2, () => [16000, 1]);
    let nan = 0, pk = 0; for (const v of L) { if (v !== v) nan++; else pk = Math.max(pk, Math.abs(v)); }
    ok(nan === 0 && m.kSub === 3 && pk < 8 && (m.stats.nan || 0) === 0, `D7 + Homoet 6P at 16,000 rpm WOT: sub-steps ×${m.kSub}, NaN ${nan}, peak ${pk.toFixed(2)}, floors ${m.stats.floors}`);
  }
  // T2.7b live A/B swaps stock ↔ open chamber (+ intake swap): the fading pipe keeps its own port flow (no click)
  {
    const { m, cfg } = make2T('tomos_a35', 'tomos_a35-stock', { rpm: 3000 });
    const exA = cfg.exhaust, exB = buildExhaust(cfg.engine, 'tomos_a35-chamber-open', {});
    const { buildIntake } = await import('../src/audio/exhausts.js');
    const sr = 48000, N = sr * 5.0, L = new Float32Array(N), R = new Float32Array(N), events = [];
    for (let i = 0; i < N; i += 128) {
      const t = i / sr;
      if (t >= 0.8 + events.length * 0.8 && events.length < 5) { if (events.length < 4) m.setExhaust(events.length % 2 ? exA : exB, false); else m.setIntake(buildIntake(cfg.engine, 'tomos_a35-intake-open')); events.push(t); }
      m.setControls(3000, 0.35, 0.3, 3, 1, 10, 1, 0); m.render(L, R, i, 128);
    }
    const mono = L.map((v, i) => 0.5 * (v + R[i]));
    const p999 = (t0, t1) => { const d = []; for (let i = Math.floor(t0 * sr); i < Math.floor(t1 * sr); i++) d.push(Math.abs(mono[i] - mono[i - 1])); d.sort((a, b) => a - b); return d[Math.floor(d.length * 0.999)]; };
    const per = []; let worst = 0;
    for (const t of events) { const base = Math.max(p999(t - 0.35, t), p999(t + 0.45, t + 0.75)); let w = 0; for (let i = Math.floor(t * sr); i < Math.floor((t + 0.4) * sr); i++) w = Math.max(w, Math.abs(mono[i] - mono[i - 1]) / base); per.push(w.toFixed(2)); worst = Math.max(worst, w); }
    ok(worst < 3, `A35 live swaps stock ↔ open chamber ×4 + intake swap: jump / steady p99.9 per event ${per.join(' ')} (< 3)`);
  }
  // T2.7c knock (Livengood-Wu end gas): none on the stock A35 (CR 9.1, premix EU95), every cycle at CR 11
  {
    const k = (cr) => { const { m, cfg } = make2T('tomos_a35', 'tomos_a35-stock', { rpm: 3500 }); cfg.engine.cr = cr; m.configure(cfg); m.setMode('follow'); m.w = 3500 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); run2T(m, 2, () => [3500, 1]); return m.stats; };
    const a = k(9.1), b = k(11);
    ok(a.knocks === 0 && b.knocks > b.cycles * 0.5, `knock at WOT 3500: CR 9.1 → ${a.knocks} of ${a.cycles} cycles (none, TWO-STROKE-DESIGN §16.1-6), CR 11 → ${b.knocks} of ${b.cycles}`);
  }
  // T2.9 voice-tomos: engine kits (kits-2t.js), Tomos-specific exhausts, pipe coming on, the automatic on a rolling road
  {
    const { twoStrokeKits, parseKit } = await import('../src/audio/physical/kits-2t.js');
    const { exhaustOptions } = await import('../src/audio/exhausts.js');
    const vdc = (e) => Math.PI / 4 * e.bore * e.bore * e.stroke / 1000;
    // kits: geometry rules (crankcase kept → ccr rises; bored barrel keeps the head volume → CR rises), factory 40 km/h map
    const st = compileConfig('tomos_a35', null).engine, a65 = compileConfig('tomos_a35', null, { kit: { cyl: 'airsal65' } }).engine;
    const vcc = (e) => e.crankcase.ccr * vdc(e) / (e.crankcase.ccr - 1);
    const r40 = compileConfig('tomos_a35', null, { kit: { restrict: '40' } }).engine;
    const ob = compileConfig('tomos_apn6', null, { kit: { cyl: 'overbore42' } }).engine, apn = compileConfig('tomos_apn6', null).engine;
    const vcOb = vdc(ob) / (ob.cr - 1), vcSt = vdc(apn) / (apn.cr - 1);
    const r25 = compileConfig('tomos_a35', null, { exhaust: 'tomos_a35-stock', kit: parseKit('tomos_a35', 'r25') });
    const has25 = r25.intake.branches[0].junc.some((j) => j.type === 'orifice' && j.d === 6) && r25.exhaust.branches[0].junc.some((j) => j.type === 'orifice' && j.d === 10) && r25.engine.finalDrive.rear === 33;
    ok(Math.abs(vdc(a65) - 65.4) < 0.5 && Math.abs(vcc(a65) - vcc(st)) < 0.1 && r40.ports.ex.dur === 130 && r40.ports.tr.dur === 88 && r40.ports.in.dur === 141 && r40.ign.deg === 17
      && Math.abs(vcOb - vcSt) < 0.05 && ob.cr > apn.cr && has25 && compileConfig('xr650l', SPECS.xr650l, { kit: { cyl: 'airsal65' } }).engine.bore === 100,
      `kits: Airsal 65 V_d ${vdc(a65).toFixed(1)} cc, V_cc0 kept (${vcc(st).toFixed(1)} cc → ccr ${st.crankcase.ccr} → ${a65.crankcase.ccr}); A35 40 km/h 130/88/141° 17° BTDC [F]; APN 42 mm overbore CR ${apn.cr} → ${ob.cr} at the same V_c; 25 km/h: Ø6 intake / Ø10 exhaust restrictors + 26/33; 4T defs ignore kits`);
    const kl = ['tomos_a35', 'tomos_apn6'].map((b) => { const k = twoStrokeKits(b); return `${b} ${k.cyl.length} cyl / ${k.carb.length} carb / ${k.restrict.length} versions`; });
    const exl = ['tomos_a35', 'tomos_apn6'].map((b) => exhaustOptions(b).length);
    // every kit × a chamber compiles and runs 1 s at 6000 WOT without NaN
    const badK = [];
    for (const b of ['tomos_a35', 'tomos_apn6']) {
      const k = twoStrokeKits(b);
      for (const c of k.cyl) for (const cb of [k.carb[0], k.carb[k.carb.length - 1]]) {
        const cfg = compileConfig(b, null, { exhaust: exhaustOptions(b).find((o) => o.type === 'expansion').id, kit: { cyl: c.id, carb: cb.id, restrict: k.restrict[k.restrict.length - 1].id } });
        const m = createEngine(48000, 7, cfg); m.configure(cfg); m.setMode('follow'); m.w = 6000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
        const { L } = run2T(m, 1, () => [6000, 1]); let nan = 0; for (const v of L) if (v !== v) nan++;
        if (nan || m.stats.nan) badK.push(`${b} ${c.id}+${cb.id}`);
      }
    }
    ok(badK.length === 0, `${kl.join(' · ')}; exhausts ${exl.join(' / ')}: every cylinder × {stock, biggest} carb × last version on a chamber runs 1 s at 6000 WOT, NaN-free${badK.length ? ' — BAD ' + badK.join(', ') : ''}`);
    // pipe coming on: Airsal 65 + Tecno Bullet (L_t 0.84 m, EST) vs the same kit on the stock can, WOT torque 6000 → 7700
    const tq = (ex, kit, rpm) => { const cfg = compileConfig('tomos_a35', null, { exhaust: ex, kit }); cfg.engine.limiter = 20000; cfg.engine.ign = { ...cfg.engine.ign, floatRpm: 20000 }; const m = createEngine(48000, 7, cfg); m.configure(cfg); m.tAcc = 0; m.setMode('follow'); m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); m.cycleLog = []; run2T(m, 2, () => [rpm, 1]); const cl = m.cycleLog.filter((c) => c.t > 1); return { tq: cl.reduce((a, c) => a + c.torque, 0) / cl.length, pops: m.stats.afterfires }; };
    // m.tAcc = 0: the pipe's gas-dynamic gain without the A35 accessory drag (cal.accDrag6k 0.09 Nm ∝ N², realism-fix-2),
    // which takes 0.15 Nm at 7700 against 0.09 at 6000 and moved the ratio 1.183 → 1.171
    const kit = { cyl: 'airsal65', carb: 'sha1616' };
    const b6 = tq('tomos_a35-tecno-bullet', kit, 6000), b77 = tq('tomos_a35-tecno-bullet', kit, 7700), s77 = tq('tomos_a35-stock', kit, 7700);
    // 1.18 (was 1.2): the ≤ 0.10 m pipe segmentation (REALISM-OVERHAUL A2) moved these torques by −0.5…−1.0 % (design
    // allowance ±5 %): ratio 1.203 → 1.199 (seeds 7 and 3, artifact-fixes/scripts/pipeon.mjs); the 1.2 bound had 0.3 % margin
    ok(b77.tq > 1.18 * b6.tq && b77.tq > 1.25 * s77.tq && b6.pops + b77.pops === 0, `pipe coming on (A35 + Airsal 65 + SHA 16): Tecno Bullet ${b6.tq.toFixed(2)} Nm @6000 → ${b77.tq.toFixed(2)} @7700 (stock can @7700 ${s77.tq.toFixed(2)}); WOT pops ${b6.pops + b77.pops} (quiet afterburn)`);
    // the automatic on the rolling road (renderScenario 'roll'): clutch 1 stall speed, clutch 2 at ≈ 19 km/h with the rpm drop,
    // top speed, coast-down release; the 25 km/h version
    const roll = (kitS) => {
      const tr = []; const r = renderScenario('tomos_a35', 'tomos_a35-stock', 'roll', { kit: kitS ? parseKit('tomos_a35', kitS) : null, onBlock: (m, t) => tr.push([t, m.w * 30 / Math.PI, m.adV * 3.6, m.adT2]) });
      const at = (t) => tr.find((x) => x[0] >= t);
      let shift = null; for (let i = 1; i < tr.length; i++) if (tr[i][3] > 2.5 && tr[i - 1][3] <= 2.5 && !shift) shift = tr[i];
      const pre = shift ? tr.filter((x) => x[0] > shift[0] - 0.6 && x[0] < shift[0] - 0.2).reduce((a, x) => Math.max(a, x[1]), 0) : 0;
      const post = shift ? tr.filter((x) => x[0] > shift[0] && x[0] < shift[0] + 1.2).reduce((a, x) => Math.min(a, x[1]), 1e9) : 0;
      const mono = r.L.map((v, i) => 0.5 * (v + r.R[i]));
      let nan = 0; for (const v of r.L) if (v !== v) nan++;
      return { stall: at(3.5)[1], shiftKmh: shift ? shift[2] : 0, drop: pre - post, top: Math.max(...tr.map((x) => x[2])), end: at(27.5), cs: clickScore(mono, 48000, 0.3, r.dur), nan, pops: r.model.stats.afterfires };
    };
    const A = roll(null), S = roll('r25');
    ok(A.stall > 3800 && A.stall < 4700 && A.shiftKmh > 16 && A.shiftKmh < 21 && A.drop > 500 && A.top > 42 && A.top < 52 && A.end[1] < 2600 && A.nan === 0 && A.cs < 12,
      `A35 automatic, rolling road: clutch-1 stall ${A.stall.toFixed(0)} rpm (§11.2 3500–4500), clutch 2 bites at ${A.shiftKmh.toFixed(1)} km/h (18–20 [C]) with a ${A.drop.toFixed(0)} rpm drop, top ${A.top.toFixed(1)} km/h (45–50), after the coast-down ${A.end[1].toFixed(0)} rpm at ${A.end[2].toFixed(1)} km/h; click ${A.cs}, NaN ${A.nan}`);
    ok(S.top > 24 && S.top < 33 && S.shiftKmh < 15 && S.nan === 0, `A35 NL 25 km/h version (restrictors + 26/33): top ${S.top.toFixed(1)} km/h, clutch 2 at ${S.shiftKmh.toFixed(1)} km/h (countershaft spins 1.5× faster)`);
    // APN 6 4-speed on the rolling road: TN-APN6 top speed 48 km/h
    let topP = 0, gears = 0; const rp = renderScenario('tomos_apn6', 'tomos_apn6-stock', 'roll', { onBlock: (m, t, c) => { topP = Math.max(topP, c[5] * 3.6); gears = Math.max(gears, c[3]); } });
    let nanP = 0; for (const v of rp.L) if (v !== v) nanP++;
    ok(topP > 44 && topP < 52 && gears === 4 && nanP === 0, `APN 6 rolling road through 4 gears: top ${topP.toFixed(1)} km/h (TN-APN6 48), NaN ${nanP}`);
  }
  // T2.8 Node cost per sample (informational; the browser budget is checked in B1)
  {
    const out = [];
    for (const [bike, ex, rpm] of [['tomos_a35', 'tomos_a35-stock', 5000], ['tomos_a35', 'tomos_a35-chamber', 7000], ['tomos_d7', 'tomos_d7-homoet6p', 14500]]) {
      const { m } = make2T(bike, ex, { rpm, limiter: 20000 });
      run2T(m, 1, () => [rpm, 0.8]);
      const t0 = performance.now(); run2T(m, 2, () => [rpm, 0.8]);
      out.push(`${ex} @${rpm} ${((performance.now() - t0) / 2000 * 100).toFixed(1)} %`);
    }
    console.log(`    Node single-thread cost: ${out.join(' · ')} of one core`);
  }
}

// ── ART artifact detectors and the REALISM-OVERHAUL A1–A8 fixes (tools/artifact-detect.mjs; research/tomos/sounds/
//    REALISM-OVERHAUL.md §2, §4.3, results §9; build/sound-realism/artifact-fixes) ───────────────────────────────────
if (want('ART')) {
  console.log('\nART artifact detectors (D1–D3, D8, D9) and the A1–A8 fixes: offline model, then the live AudioWorklet in the Engine Lab');
  const D = await import('./artifact-detect.mjs');
  const { lineBoxMean } = await import('../src/audio/physical/model.js');
  const { exhaustOptions } = await import('../src/audio/exhausts.js');
  const sr = 48000;
  let ls = 12345; const lrnd = () => ((ls = (Math.imul(ls, 1103515245) + 12345) >>> 0) / 4294967296);
  const gauss = () => (lrnd() + lrnd() + lrnd() + lrnd() - 2) * 1.732;
  const fresh2T = (bike, ex, { seed = 7, listener, mode = 'free', rpm } = {}) => {
    const cfg = compileConfig(bike, null, { exhaust: ex, listener }); const m = createEngine(sr, seed, cfg); m.configure(cfg); m.setMode(mode);
    m.w = (rpm || cfg.engine.idle) * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); return { m, cfg };
  };
  const rpmOf = (m) => m.w * 30 / Math.PI;
  const LB = new Float32Array(128), RB = new Float32Array(128);
  // free-mode blocks: ctl(t) → [throttle, gear, loadTorque]; returns per-block rpm trace
  const runFree = (m, sec, ctl, onBlock) => { const n = Math.round(sec * 375); for (let i = 0; i < n; i++) { const c = ctl(i / 375); m.setControls(0, c[0], 0, c[1] || 0, 1, 0, 1, 0); m.c.loadTorque = c[2] || 0; m.c.extraInertia = 0; m.render(LB, RB, 0, 128); if (onBlock) onBlock(m, i / 375); } };

  // ART.0 detector self-test on synthetic signals (no model): each detector fires on its defect and stays silent on a clean signal
  {
    const N = sr * 3, per = sr / 50, x = new Float32Array(N), deg = new Float32Array(N);
    for (let i = 0; i < N; i++) { const tb = (i % per) / sr; deg[i] = 360 * (i % per) / per; x[i] = 0.2 * Math.sin(2 * Math.PI * 50 * i / sr) + 0.02 * Math.exp(-tb / 0.002) * Math.sin(2 * Math.PI * 4000 * tb) + 1e-3 * gauss(); }
    const y = x.slice(), ic = Math.round(1.5 * sr + 0.4 * per); y[ic] += 0.3;            // one-sample spark mid-revolution
    const z = x.slice(); for (let i = 2 * sr; i < N; i++) z[i] += 0.2;                        // a sample step
    const plC = D.sparksPL(x, sr, deg, { D: 0 }).length, plY = D.sparksPL(y, sr, deg, { D: 0 });
    const npC = D.sparksNP(x, sr, () => 3000).length, npY = D.sparksNP(y, sr, () => 3000);
    const stC = D.steps(x, sr).length, stZ = D.steps(z, sr);
    const g = new Float32Array(sr * 2); for (let i = 0; i < g.length; i++) g[i] = 0.01 * gauss();
    const gc = g.slice(); for (let i = sr / 20; i < gc.length; i += sr / 10) gc[i] += 0.5;     // 10 clicks/s
    const hG = D.hfStats(g, sr), hC = D.hfStats(gc, sr);
    const lim = [], rnd = []; for (let i = 0; i < 800; i++) { lim.push(i % 12 < 8 ? 1 : 0); rnd.push(lrnd() < 0.85 ? 1 : 0); }
    const fL = D.fireLine(lim, 180), fR = D.fireLine(rnd, 180);
    ok(plC === 0 && plY.length === 1 && Math.abs(plY[0].t - ic / sr) < 0.001 && npC === 0 && npY.length === 1 && stC === 0 && stZ.length === 1 && Math.abs(stZ[0].t - 2) < 0.001
      && hG.kurt < 3.6 && hG.clicksPerS === 0 && hC.kurt > 20 && Math.abs(hC.clicksPerS - 10) <= 1 && fL.db > 20 && Math.abs(fL.f - 15) < 1.5 && fR.db < 6,
      `detectors on synthetic signals: D1 phase-locked ${plC} on a clean 3000 rpm train / ${plY.length} on one injected spark (t ${plY[0] ? plY[0].t : '-'} s); D2 phase-free ${npC} / ${npY.length}; D3 ${stC} / ${stZ.length} on a 0.2 step; D9 Gaussian noise kurtosis ${hG.kurt.toFixed(2)}, ${hG.clicksPerS} clicks/s → with 10 clicks/s ${hC.kurt.toFixed(0)}, ${hC.clicksPerS.toFixed(1)}/s; D8 8-on/4-off cut at 180 rev/s ${fL.db.toFixed(0)} dB @ ${fL.f.toFixed(1)} Hz, random 15 % skips ${fR.db.toFixed(1)} dB (< 6)`);
  }
  // ART.1 A1 no ignition cut: neutral WOT hold, stock pipes: 0 cut blocks, no fire/no-fire line (D8), the rpm signs off on
  // breathing + friction + the misfire rule (APN 6 / A35) or the D7's coil dwell; misfire + skip rate at rated power < 5 %
  // APN 6 / A35: the contact-breaker points bounce from 7000 rpm (late spark, realism-fix-1, T9: free rev 7500–9000; the
  // A35's CR 9.1 tops out at 9.45–9.68k; 10–12k before)
  for (const [bike, ex, lo, hi] of [['tomos_apn6', 'tomos_apn6-stock', 7500, 9300], ['tomos_a35', 'tomos_a35-stock', 7500, 9800], ['tomos_d7', 'tomos_d7-chamber', 12500, 14500]]) {
    const { m, cfg } = fresh2T(bike, ex); m.cycleLog = [];
    let cut = 0, rs = 0, rn = 0, pk = 0;
    runFree(m, 6, (t) => [t > 0.5 ? 1 : 0], (mm, t) => { if (t > 1) { cut += mm.limitCut ? 1 : 0; rs += rpmOf(mm); rn++; pk = Math.max(pk, rpmOf(mm)); } });
    const fired = m.cycleLog.filter((c) => c.t > 1.5).map((c) => c.fired), fl = D.fireLine(fired, rs / rn / 60);
    const pr = cfg.engine.powerRpm, r = fresh2T(bike, ex, { mode: 'follow', rpm: pr }).m, s0 = { ...r.stats };
    for (let i = 0; i < 2 * 375; i++) { r.setControls(pr, 1, 1, 3, 1, 20, 1, 0); r.render(LB, RB, 0, 128); }
    const cyc = r.stats.cycles - s0.cycles, bad = (r.stats.misfire - s0.misfire + r.stats.floatSkips - s0.floatSkips) / cyc;
    ok(cut === 0 && fl.db < 6 && rs / rn > lo && rs / rn < hi && bad < 0.05 && m.limType !== 'hard',
      `${ex}: neutral WOT 1–6 s: ignition '${m.limType}', cut blocks ${cut}, mean ${(rs / rn).toFixed(0)} rpm (peak ${pk.toFixed(0)}; ${lo}–${hi}), fire/no-fire line ${fl.db.toFixed(1)} dB @ ${fl.f.toFixed(1)} Hz (D8 < 6; the old cut 18–26 dB); at rated ${pr} rpm WOT misfire + float/dwell skips ${(bad * 100).toFixed(1)} % (< 5)`);
  }
  // ART.2 A2 equal-area shock read: lineBoxMean exact; straight pipe parts ≤ 0.10 m; instrumented max read advance ≤ 2
  {
    const cap = 64, buf = new Float64Array(cap); for (let i = 0; i < cap; i++) buf[i] = gauss();
    const lin = (q) => { const i = Math.floor(q), f = q - i; return buf[((i % cap) + cap) % cap] * (1 - f) + buf[(((i + 1) % cap) + cap) % cap] * f; };
    let err = 0;
    for (const [p, d] of [[10.3, 0.2], [10.3, 1.7], [3.9, 5.25], [1.2, 3.6], [63.4, 2.5]]) {
      let s = 0; const K = 20000; for (let k = 0; k < K; k++) s += lin(p - d + (k + 0.5) * d / K); err = Math.max(err, Math.abs(lineBoxMean(buf, 0, cap, p, d) - s / K));
    }
    let segMax = 0;
    for (const b of ['tomos_apn6', 'tomos_a35', 'tomos_d7']) for (const o of exhaustOptions(b)) {
      const c = compileConfig(b, null, { exhaust: o.id });
      for (const br of c.exhaust.branches) for (const sg of br.segs) if (sg.role !== 'silencer') segMax = Math.max(segMax, sg.L);
    }
    const adv = [];
    for (const [bike, ex] of [['tomos_a35', 'tomos_a35-stock'], ['tomos_apn6', 'tomos_apn6-nobaffle'], ['tomos_d7', 'tomos_d7-homoet6p-open']]) {
      const { m } = fresh2T(bike, ex); const X = m.exG, orig = X.read, sf = new Float64Array(64), sb = new Float64Array(64); let mx = 0;
      X.read = function () { const n = this.nS; for (let i = 0; i < n; i++) { sf[i] = this.nfE[i]; sb[i] = this.nbE[i]; } orig.call(this); for (let i = 0; i < n; i++) mx = Math.max(mx, sf[i] - this.nfE[i], sb[i] - this.nbE[i]); };
      runFree(m, 4, (t) => [t > 0.5 && t < 3 ? 1 : 0]);
      adv.push([ex, 1 + mx, X.nl]);
    }
    ok(err < 1e-9 && segMax <= 0.1 + 1e-9 && adv.every((a) => a[1] <= 2 + 1e-9 && a[2] > 0),
      `lineBoxMean = mean of the linear interpolant (max error ${err.toExponential(1)}); longest pipe segment outside the silencers ${(segMax * 1000).toFixed(0)} mm (≤ 100); max read advance per sample ${adv.map((a) => `${a[0]} ${a[1].toFixed(2)}`).join(', ')} (≤ 2; was 8–17 before the fix) with the shock read on`);
  }
  // ART.3 A3/A4 contact pulses: idle at the side listener (where the mechanical bank dominates): D9 HF statistics
  //   before (one-sample deltas): APN 6 kurtosis 24.9, 27 clicks/s; A35 23.4, 30/s (artifact-fixes/iso)
  for (const [bike, ex] of [['tomos_apn6', 'tomos_apn6-stock'], ['tomos_a35', 'tomos_a35-stock']]) {
    const { m } = fresh2T(bike, ex, { seed: 11, listener: 'side' });
    const N = Math.round(8.5 * sr), L = new Float32Array(N), R = new Float32Array(N);
    for (let i = 0; i < N; i += 128) { m.setControls(0, 0, 0, 0, 1, 0, 1, 0); m.render(L, R, i, Math.min(128, N - i)); }
    const x = D.mono(L, R).subarray(Math.round(2.5 * sr)), h = D.hfStats(x, sr);
    ok(h.kurt <= 12 && h.clicksPerS <= 2 && h.hfCrest <= 17 && m.slapTau0 > 0 && m.tickTau > 0,
      `${ex} idle, side listener: kurtosis > 2 kHz ${h.kurt.toFixed(1)} (≤ 12, D9 idle), clicks ${h.clicksPerS.toFixed(1)}/s (≤ 2), HF crest ${h.hfCrest.toFixed(1)} dB (≤ 17); slap τ₀ ${(m.slapTau0 * 1e3).toFixed(2)} ms, ring/port τ ${(m.tickTau * 1e3).toFixed(2)} ms`);
  }
  // ART.4 A5 idle-air trim: only unloaded, bounded, reset on configure / restart. A35 (automatic): WOT in D, coast in D with
  // the throttle shut, neutral, kill + kick, then the same instance switched to the D7 + kick (what the worklet does);
  // APN 6: the vehicle overruns the engine at 3500 rpm in 2nd → the trim must not move at all
  {
    const { m } = fresh2T('tomos_a35', 'tomos_a35-stock', { seed: 1 }); runFree(m, 3, () => [0]);
    runFree(m, 8, () => [1, 1]); runFree(m, 6, () => [0, 1]);
    const abA = m.abyp / m.abyp0;
    m.event({ type: 'stop' }); runFree(m, 2, () => [0]); m.w = 0; m.event({ type: 'start', kind: 'kick' });
    const abRe = m.abyp / m.abyp0; let lastRe = 0; runFree(m, 6, () => [0], (mm, t) => { if (t > 5) lastRe = rpmOf(mm); });
    m.configure(compileConfig('tomos_d7', null)); const abSw = m.abyp / m.abyp0; m.w = 0; m.event({ type: 'start', kind: 'kick' });
    let lastSw = 0, minSw = 1e9; runFree(m, 6, () => [0], (mm, t) => { if (t > 0.5) minSw = Math.min(minSw, rpmOf(mm)); if (t > 5) lastSw = rpmOf(mm); });
    const p = fresh2T('tomos_apn6', 'tomos_apn6-stock', { seed: 1 }).m; runFree(p, 3, () => [0]); runFree(p, 2, () => [0.6, 2, 0.02 * (rpmOf(p) - 3500)]);
    const ab0 = p.abyp; runFree(p, 6, () => [0, 2, 0.02 * (rpmOf(p) - 3500)]); const abP = p.abyp / ab0;
    ok(abA >= 0.6 && abA <= 1.6 && abRe === 1 && abSw === 1 && lastRe > 1000 && minSw > 600 && lastSw > 1200 && abP === 1,
      `A35: abyp after WOT + 6 s shut in D ${abA.toFixed(2)} × set (bounds 0.6–1.6; the old trim wound it to 0.17 and stalled), reset to ${abRe} on the kick (idle ${lastRe.toFixed(0)} rpm after 5–6 s); same instance → D7: abyp ${abSw} × set, kick → min ${minSw.toFixed(0)}, ${lastSw.toFixed(0)} rpm after 5–6 s (the old code inherited the wound-down bypass: 0 rpm); APN 6 overrun in 2nd at 3500 rpm, 6 s: trim moved ×${abP} (must not move)`);
  }
  // ART.5 A6 independent noise streams: a 2T render never touches the shared table index; the 8 xorshift streams are uncorrelated
  {
    const { m } = fresh2T('tomos_apn6', 'tomos_apn6-stock'); const nz0 = m.nzI; runFree(m, 1, (t) => [t > 0.3 ? 0.7 : 0]);
    const K = 4096, S = []; for (let k = 0; k < 8; k++) { const a = new Float64Array(K); for (let i = 0; i < K; i++) a[i] = (m._t2n(k) >>> 0) / 4294967296 - 0.5; S.push(a); }
    let cmax = 0; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) { let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < K; i++) { sab += S[a][i] * S[b][i]; saa += S[a][i] ** 2; sbb += S[b][i] ** 2; } cmax = Math.max(cmax, Math.abs(sab / Math.sqrt(saa * sbb))); }
    ok(m.nzI === nz0 && cmax < 0.06, `2T noise: shared table index ${nz0} → ${m.nzI} after 1 s (port jet, tail jet, hiss, judder, mech, wind L/R and events each draw their own xorshift stream); max |correlation| between streams ${cmax.toFixed(3)} (< 0.06)`);
  }
  // ART.6 A8 knock drive: raised cosine (≥ 3 samples) instead of a one-sample delta; CR 11 knocks every cycle and stays finite
  {
    const { m, cfg } = fresh2T('tomos_a35', 'tomos_a35-stock', { mode: 'follow', rpm: 3500 }); cfg.engine.cr = 11; m.configure(cfg); m.setMode('follow'); m.w = 3500 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const { L } = run2T(m, 2, () => [3500, 1]); let nan = 0, pk = 0; for (const v of L) { if (v !== v) nan++; else pk = Math.max(pk, Math.abs(v)); }
    ok(m.knockN >= 3 && m.stats.knocks > 0.5 * m.stats.cycles && nan === 0 && pk < 8, `knock drive ${m.knockN} samples (raised cosine, ${(m.knockN / sr * 1e3).toFixed(2)} ms), normalised ×${(1 / m.knockHm).toFixed(1)} at the (1,0) mode; CR 11 WOT 3500: ${m.stats.knocks} knocks of ${m.stats.cycles} cycles, NaN ${nan}, peak ${pk.toFixed(2)}`);
  }
  // ART.7 offline D1/D3 on the worst hunt cases (scenario 'rev', 6.5 s: blips, WOT into the old limiter, snap shut):
  // no sample steps, no one-sample sparks; the remaining D1 hits are refire fronts after a misfire, steepened by the
  // finite-amplitude pipe (they vanish with a linear pipe: artifact-fixes/scripts/linear-check.mjs) → counted, not failed
  for (const [bike, ex] of [['tomos_apn6', 'tomos_apn6-nobaffle'], ['tomos_a35', 'tomos_a35-stock']]) {
    // crank-angle log per sample: block-end angles (onBlock runs after each 128-sample render), unwrapped and interpolated
    const deg = []; let dPrev = null;
    const r = renderScenario(bike, ex, 'rev', { onBlock: (m) => { const d = m._deg2(m.th); if (dPrev == null) dPrev = d; let dd = d - dPrev; if (dd < -180) dd += 360; for (let k = 1; k <= 128; k++) deg.push((dPrev + dd * k / 128) % 360); dPrev = d; } });
    const x = D.mono(r.L, r.R), dg = Float32Array.from(deg).subarray(0, x.length);
    const sp = D.sparksPL(x, sr, dg, { D: Math.round(r.model.lDel ? r.model.lDel[0] : 480) }), st = D.steps(x, sr);
    let nan = 0; for (const v of r.L) if (v !== v) nan++;
    ok(st.length === 0 && nan === 0, `${ex} 'rev': D3 steps ${st.length}, NaN ${nan}; D1 phase-locked HF events ${sp.length} (${(sp.length / r.dur).toFixed(1)}/s; misfire-refire fronts, informational)`);
  }
  // ART.8 live: the real Engine Lab page in headless Chrome (real-time AudioContext, the AudioWorklet engine, the lab's own
  // controls), a recorder worklet taps the engine output: APN 6 nobaffle (the worst live case before: 85 phase-free sparks,
  // 29 of them in a 2.5 s WOT hold on the 15 Hz cut) kick → idle → ramp → WOT hold → snap shut → blips, then a bike switch
  // to the D7 and a kick (A5 / D12)
  if (!args.has('--no-browser')) {
    const { createServer } = await import('vite');
    const puppeteer = (await import('puppeteer-core')).default;
    const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
    await server.listen();
    const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
    const release = await (await import('./chrome-lock.mjs')).acquireChromeSlot();
    const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    try {
      const page = await browser.newPage();
      const logs = []; page.on('pageerror', (e) => logs.push(e.message));
      await page.goto(base + 'tools/engine-lab.html?bike=tomos_apn6', { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction('window.__ready === true', { timeout: 45000 });
      await page.evaluate(async () => {
        const s = window.__lab.snd; document.getElementById('audio').click();
        const t0 = performance.now(); while (s.mode !== 'worklet' && performance.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 50));
        const ctx = s.context;
        const code = 'class R extends AudioWorkletProcessor{constructor(){super();this.on=false;this.port.onmessage=(e)=>{this.on=!!e.data;};}process(inp){if(this.on){const a=inp[0],b=inp[1];const z=new Float32Array(128);this.port.postMessage([a[0]?a[0].slice(0):z,(a[1]||a[0]||z).slice(0),b[0]?b[0].slice(0):z,currentFrame]);}return true;}}registerProcessor("art-rec",R);';
        await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
        const node = new AudioWorkletNode(ctx, 'art-rec', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit' });
        const sink = ctx.createGain(); sink.gain.value = 0; node.connect(sink); sink.connect(ctx.destination);
        s._node.connect(node, 0, 0); s._master.connect(node, 0, 1);
        const S = (window.__art = { node, chunks: [], log: [] });
        node.port.onmessage = (e) => S.chunks.push(e.data);
        S.poll = setInterval(() => { const v = s.getVisualState(), st = s.stats || {}; S.log.push([ctx.currentTime, v.frame[21], s.cpu ? s.cpu.mean : 0, st.nan || 0, s.bikeId]); }, 25);
        const a = document.getElementById('exA'); a.value = 'tomos_apn6-nobaffle'; a.onchange();
        node.port.postMessage(true); S.t0 = ctx.currentTime;
      });
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const E = (fn, ...a) => page.evaluate(fn, ...a);
      const setThr = (v) => E((v) => { const el = document.getElementById('thr'); el.value = v; el.oninput(); }, v);
      const now = () => E(() => window.__lab.snd.context.currentTime - window.__art.t0);
      await E(() => document.getElementById('kick').click()); await sleep(1500); const tI0 = await now(); await sleep(2000); const tI1 = await now();
      for (let i = 0; i <= 50; i++) { await setThr(i / 50); await sleep(50); }
      await sleep(1000); const tW0 = await now(); await sleep(2500); const tW1 = await now(); await setThr(0); await sleep(2500);
      for (let i = 0; i < 3; i++) { await page.keyboard.down('Space'); await sleep(150); await page.keyboard.up('Space'); await sleep(1000); }
      const tSw = await E(() => { const sel = document.getElementById('bike'); sel.value = 'tomos_d7'; sel.onchange(); return window.__lab.snd.context.currentTime - window.__art.t0; });
      await sleep(400); await E(() => document.getElementById('kick').click()); await sleep(5000);
      const rec = await E(() => {
        const S = window.__art; S.node.port.postMessage(false); clearInterval(S.poll);
        const n = S.chunks.length * 128, A = [0, 1, 2].map(() => new Float32Array(n)); let gaps = 0;
        S.chunks.forEach((c, k) => { for (let j = 0; j < 3; j++) A[j].set(c[j], k * 128); if (k && c[3] !== S.chunks[k - 1][3] + 128) gaps++; });
        const enc = (a) => { const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
        return { ch: A.map(enc), log: S.log.map((l) => [l[0] - S.t0, l[1], l[2], l[3], l[4]]), gaps };
      });
      const [pL, pR, post] = rec.ch.map((s) => new Float32Array(Buffer.from(s, 'base64').buffer.slice(0)));
      const pre = D.mono(pL, pR), lg = rec.log;
      const rpmAt = (t) => { let lo = 0, hi = lg.length - 1; while (lo < hi) { const md = (lo + hi) >> 1; if (lg[md][0] < t) lo = md + 1; else hi = md; } return lg[lo] ? lg[lo][1] : 1000; };
      const sp = D.sparksNP(pre, sr, rpmAt), st = D.steps(pre, sr);
      let nan = 0, clip = 0; for (let i = 0; i < pre.length; i++) { if (pre[i] !== pre[i] || post[i] !== post[i]) nan++; if (Math.abs(post[i]) >= 0.999) clip++; }
      const cpu = lg.map((l) => l[2]).filter((v) => v > 0), cpuMean = cpu.reduce((a, b) => a + b, 0) / Math.max(1, cpu.length), cpuPk = Math.max(0, ...cpu);
      const d7 = lg.filter((l) => l[0] > tSw + 4), d7rpm = d7.length ? d7.reduce((a, l) => a + l[1], 0) / d7.length : 0;
      // steady phases: none in the WOT hold (before: the 15 Hz cut put 28–29 hot refires into a 2.5 s hold), ≤ 1/s at idle
      // (1.5–3.5 s after the kick, the kick overshoot is still settling);
      // transients (ramp, snap shut, blips) carry misfire-refire fronts steepened by the finite-amplitude pipe: counted only
      const inP = (a, b) => sp.filter((s) => s.t >= a && s.t < b).length;
      const nIdle = inP(tI0, tI1), nWot = inP(tW0, tW1), nTr = inP(tI1, tSw) - nWot, spD7 = sp.filter((s) => s.t >= tSw);
      const wotRpm = lg.filter((l) => l[0] > tW0 && l[0] < tW1).reduce((a, l, i, A) => a + l[1] / A.length, 0);
      ok(nan === 0 && clip === 0 && st.length === 0 && nIdle <= 2 && nWot === 0 && d7rpm > 1200 && lg[lg.length - 1][4] === 'tomos_d7' && cpuMean < 0.25 && logs.length === 0,
        `live worklet ${(pre.length / sr).toFixed(1)} s, APN 6 nobaffle: phase-free sparks idle ${nIdle} in 2 s (≤ 2; D1 idle allows ≤ 8/s), WOT hold ${nWot} at ${wotRpm.toFixed(0)} rpm (0; the cut gave 29 in the hold), transients ${nTr} (refire fronts, informational); after the switch to the D7 ${spD7.length}; D3 steps ${st.length}; NaN ${nan}; clipped post-chain samples ${clip}; D7 after the switch + kick ${d7rpm.toFixed(0)} rpm (> 1200, A5); worklet CPU mean ${(cpuMean * 100).toFixed(1)} % (peak of the reported means ${(cpuPk * 100).toFixed(0)} %; budget 25 % mean), ${rec.gaps} recorder gaps${logs.length ? '; page errors ' + logs.slice(0, 2).join(' | ') : ''}`);
    } finally { await browser.close(); await server.close(); if (typeof release === 'function') release(); }
  }
}

// ── RC realism core (REALISM-OVERHAUL C1–C8 / §4.1 targets; TWO-STROKE-DESIGN §7–§10, SYNTH-DESIGN §9) ──
if (want('RC')) {
  console.log('\nRC realism core: C1 cycle variability, C2–C4 Strouhal band noise, C3 junction dipoles, C5 fan / bearings, C6 carb film, C7 environment, T3 idle, T1 tilt guard, T11 exhaust ranking');
  const D = await import('./artifact-detect.mjs');
  const sr = 48000, B = 128, LB = new Float32Array(B), RB = new Float32Array(B);
  const mk2 = (bike, ex, { seed = 11, listener = 'side', mode = 'free', rpm, env, hook } = {}) => {
    const cfg = compileConfig(bike, null, { exhaust: ex, listener }); const m = createEngine(sr, seed, cfg); m.configure(cfg); m.setMode(mode);
    if (env) m.event({ type: 'env', name: env }); if (hook) Object.assign(m, hook);
    m.w = (rpm || cfg.engine.idle) * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); return { m, cfg };
  };
  // free mode on a road load (probe.mjs): PI throttle to `rpm` in `gear` for `warm` s, then hold the throttle for `secs` s
  const cruise = (m, cfg, rpm, gear, thr0, warm, secs, onBlock) => {
    const E = cfg.engine, fd = E.finalDrive, prim = +E.primaryRatio || 2.2, fin = (typeof fd === 'number' ? fd : fd && fd.front ? fd.rear / fd.front : 0) || 3.0;
    const R = gear ? prim * ((E.ratios && E.ratios[gear - 1]) || 1) * fin : 0;
    let thr = thr0, I = 0, rf = rpm; const n = Math.round((warm + secs) * sr / B);
    for (let i = 0; i < n; i++) {
      const t = i * B / sr, r = m.w * 30 / Math.PI; rf += (r - rf) * 0.05;
      if (t < warm - 0.5) { const e = (rpm - rf) / rpm; I = Math.max(-1, Math.min(1, I + e * B / sr * 0.8)); thr = Math.max(0.02, Math.min(1, thr0 + 1.2 * e + I)); }
      const v = R ? Math.max(0, m.w) * 0.33 / R : 0;
      m.setControls(r, thr, 0, gear, 1, v, 1, 0); m.c.loadTorque = R ? (0.015 * 200 * 9.81 + 0.372 * v * v) * 0.33 / R : 0; m.c.extraInertia = R ? (200 * 0.1089 + 1.2) / (R * R) : 0;
      m.render(LB, RB, 0, B); if (onBlock) onBlock(t >= warm, i);
    }
  };
  const cov = (v) => { const mu = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length) / mu; };

  // RC.1 C1 per-revolution AR(1) gas exchange + combustion: COV(IMEP) at the T1 cruise point lands in the 1.5–8 % band of a
  // carburetted small two-stroke at part load (was 0.4 % before C1); cal.c1 = 0 switches it off
  {
    const r = {};
    for (const [k, hook] of [['on', null], ['off', { c1On: 0 }]]) {
      const { m, cfg } = mk2('tomos_apn6', 'tomos_apn6-stock', { rpm: 5300, hook });
      let started = false; cruise(m, cfg, 5300, 4, 0.5, 5, 3, (on) => { if (on && !started) { started = true; m.cycleLog = []; } });
      // C1 alone: revolutions away from a misfire (a cycle-log row carries the previous revolution's IMEP, and the one after
      // a misfire burns the retained charge, 1.5× the IMEP; both lags together put it in the THIRD row after the misfire, which the
      // filter let through until 2T sound round 3: every row off by more than 3 % with C1 off was that one; the rare logistic misfires at cruise otherwise set COV, realism-fix-1)
      r[k] = cov(m.cycleLog.filter((c, i, A) => i > 2 && A[i - 3].fired && A[i - 2].fired && A[i - 1].fired && c.fired && (!A[i + 1] || A[i + 1].fired)).map((c) => c.imep));
    }
    // off: < 1.5 % (the compliant driveline's 8 Hz torsional mode and follow wander move the operating point, realism-fix-1)
    ok(r.on > 0.015 && r.on < 0.08 && r.off < 0.015, `C1 APN 6 5300 rpm / 4th: COV(IMEP) ${(100 * r.on).toFixed(1)} % (1.5–8 %), with cal.c1 = 0 ${(100 * r.off).toFixed(2)} % (< 1.5 %)`);
  }
  // RC.2 C2–C4 band noise: the TPT state-variable band-pass is normalised to unit RMS on white input (300 Hz–4 kHz)
  {
    const { m } = mk2('tomos_apn6', 'tomos_apn6-stock'); let s = 77; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296) * 2 - 1;
    const rm = [300, 1000, 4000].map((f) => { m.svf.fill(0); let e = 0; const n = sr * 2; for (let i = 0; i < n; i++) { const y = m._svfBN(7, rnd(), f); if (i > sr / 10) e += y * y; } return Math.sqrt(e / (n - sr / 10)); });
    ok(rm[0] > 0.85 && rm[0] < 1.15 && rm[1] > 0.85 && rm[1] < 1.15 && rm[2] > 0.7 && rm[2] < 1.15, `C2–C4 unit-RMS band noise on white input: ${rm.map((v) => v.toFixed(2)).join(' / ')} at 300 Hz / 1 kHz / 4 kHz (0.85–1.15; ≥ 0.7 at 4 kHz, bilinear warping)`);
  }
  // RC.3 C3 junction dipoles exist only where the network has a screen / orifice junction, and carry the stock can's HF
  {
    const nj = {}; for (const ex of ['tomos_apn6-stock', 'tomos_apn6-nobaffle', 'tomos_apn6-15slc', 'tomos_apn6-straight']) nj[ex] = mk2('tomos_apn6', ex).m.nJn;
    const hf = {};
    for (const [k, hook] of [['on', null], ['off', { kPD: 0 }]]) {
      const { m, cfg } = mk2('tomos_apn6', 'tomos_apn6-stock', { rpm: 5300, hook }); const x = new Float32Array(sr * 3); let w = 0;
      cruise(m, cfg, 5300, 4, 0.5, 5, 3, (on) => { if (on && w + B <= x.length) { for (let q = 0; q < B; q++) x[w + q] = 0.5 * (LB[q] + RB[q]); w += B; } });
      const y = D.fftBand(x, sr, 3000, 8000); let e = 0; for (const v of y) e += v * v; hf[k] = 10 * Math.log10(e / y.length + 1e-30);
    }
    ok(nj['tomos_apn6-stock'] === 2 && nj['tomos_apn6-nobaffle'] === 1 && nj['tomos_apn6-straight'] === 0 && nj['tomos_apn6-15slc'] === 1 && hf.on - hf.off > 1.5,
      `C3 junction dipoles: stock ${nj['tomos_apn6-stock']} (damper insert orifices), nobaffle ${nj['tomos_apn6-nobaffle']} (the inner tube's free jet in the open can), straight ${nj['tomos_apn6-straight']}, 15 SLC ${nj['tomos_apn6-15slc']}; stock 5300 / 4th 3–8 kHz ${(hf.on - hf.off).toFixed(1)} dB above the same render with the dipoles off (> 1.5)`);
  }
  // RC.4 C5 fan broadband ∝ N^2.75 and bearing impact rate ∝ N (control-rate terms)
  {
    const { m } = mk2('tomos_apn6', 'tomos_apn6-stock', { rpm: 2500 }); const at = (rpm) => { m.w = rpm * Math.PI / 30; m.setControls(rpm, 0.3, 0, 0, 1, 0, 1, 0); m.render(LB, RB, 0, B); return [m.fanBB, m.brgThr]; };
    const a = at(2500), b = at(5000);
    ok(Math.abs(b[0] / a[0] / Math.pow(2, 2.75) - 1) < 0.05 && Math.abs(b[1] / a[1] / 2 - 1) < 0.05, `C5 APN 6 fan broadband ×${(b[0] / a[0]).toFixed(2)} from 2500 to 5000 rpm (2^2.75 = ${Math.pow(2, 2.75).toFixed(2)}), bearing impact rate ×${(b[1] / a[1]).toFixed(2)} (2)`);
  }
  // RC.5 C6 two-circuit carb + wall film: idle on the pilot ≈ 12, tip-in leans (film fills), the closed throttle at speed runs rich
  {
    const { m } = mk2('tomos_apn6', 'tomos_apn6-stock', { rpm: 1700 }); let idle = 0, ni = 0, tipMax = 0, overMin = 99;
    for (let i = 0; i < Math.round(8 * sr / B); i++) { const t = i * B / sr, thr = t < 4 ? 0 : t < 5.5 ? 1 : 0; m.setControls(0, thr, 0, 0, 1, 0, 1, 0); m.render(LB, RB, 0, B);
      if (t > 3 && t < 4) { idle += m.afrFilm; ni++; } if (t > 4 && t < 4.4) tipMax = Math.max(tipMax, m.afrFilm); if (t > 5.6 && t < 6.2) overMin = Math.min(overMin, m.afrFilm); }
    idle /= ni;
    ok(idle > 10.5 && idle < 13.5 && tipMax > idle + 1 && overMin < 10.5, `C6 APN 6 carb: idle AFR ${idle.toFixed(1)} (10.5–13.5), tip-in lean peak ${tipMax.toFixed(1)} (> idle + 1), overrun ${overMin.toFixed(1)} (< 10.5, film flash-off)`);
  }
  // RC.6 C7 environment: street / garage / field / anechoic switch mid-render without a step, NaN or clipping; the street
  // ground image and early reflections add 1–6 dB over anechoic at the side listener
  {
    const lv = {};
    for (const env of ['anechoic', 'street']) { const { m } = mk2('tomos_apn6', 'tomos_apn6-stock', { rpm: 3000, env }); let e = 0, n = 0;
      for (let i = 0; i < Math.round(3 * sr / B); i++) { m.setControls(0, 0.15, 0, 0, 1, 0, 1, 0); m.render(LB, RB, 0, B); if (i * B > sr) for (let q = 0; q < B; q++) { e += LB[q] * LB[q] + RB[q] * RB[q]; n += 2; } }
      lv[env] = 10 * Math.log10(e / n); }
    const { m } = mk2('tomos_apn6', 'tomos_apn6-stock', { rpm: 3000 }); const x = new Float32Array(sr * 4); let nan = 0, clip = 0;
    const envs = ['street', 'garage', 'field', 'anechoic', 'street'];
    for (let i = 0; i < x.length / B; i++) { if (i % Math.round(0.8 * sr / B) === 0) m.event({ type: 'env', name: envs[Math.floor(i / Math.round(0.8 * sr / B)) % envs.length] });
      m.setControls(0, 0.15, 0, 0, 1, 0, 1, 0); m.render(LB, RB, 0, B); for (let q = 0; q < B; q++) { const v = LB[q]; if (!Number.isFinite(v)) nan++; if (Math.abs(v) >= 1) clip++; x[i * B + q] = v; } }
    const st = D.steps(x, sr);
    ok(nan === 0 && clip === 0 && st.length === 0 && lv.street - lv.anechoic > 1 && lv.street - lv.anechoic < 6.5, `C7 environment: street ${(lv.street - lv.anechoic).toFixed(1)} dB over anechoic (1–6.5: ground image + early reflections); 4 env switches mid-render: D3 steps ${st.length}, NaN ${nan}, clipped ${clip}`);
  }
  // RC.7 T3 idle at the exhaust (APN 6 / A35 stock, throttle shut): HF kurtosis ≤ 12 and ≤ 8 clicks/s (real 5–12, 0–8). The
  // A35 sits near the top (its can's screen dipole bursts on each idle pulse; without C3 it is a Gaussian 3.8)
  for (const [bike, ex] of [['tomos_apn6', 'tomos_apn6-stock'], ['tomos_a35', 'tomos_a35-stock']]) {
    const hs = [11, 23, 5].map((seed) => {
      const { m } = mk2(bike, ex, { listener: 'exhaust', rpm: 1700, seed }); const x = new Float32Array(sr * 6); let w = 0;
      for (let i = 0; i < Math.round(10 * sr / B); i++) { m.setControls(0, 0, 0, 0, 1, 0, 1, 0); m.render(LB, RB, 0, B); if (i * B >= 4 * sr && w + B <= x.length) { for (let q = 0; q < B; q++) x[w + q] = 0.5 * (LB[q] + RB[q]); w += B; } }
      return D.hfStats(x, sr);
    });
    const med = (k) => hs.map((q) => q[k]).sort((a, b) => a - b)[1], h = { kurt: med('kurt'), clicksPerS: med('clicksPerS'), hfCrest: med('hfCrest') };
    ok(h.kurt <= 12 && h.clicksPerS <= 8, `T3 ${bike} idle at the exhaust (6 s, median of 3 seeds, §4.1): HF kurtosis ${h.kurt.toFixed(1)} (≤ 12), ${h.clicksPerS.toFixed(1)} clicks/s (≤ 8), HF crest ${h.hfCrest.toFixed(1)} dB`);
  }
  // RC.8 T1 tilt guard: APN 6 stock 5300 rpm / 4th at the side listener, band level re 60–200 Hz. Before the realism core the
  // can was 20–30 dB too dark above 4 kHz (−25 / −40 vs the recording's −4.5 / −9.3)
  {
    const { m, cfg } = mk2('tomos_apn6', 'tomos_apn6-stock', { rpm: 5300 }); const x = new Float32Array(sr * 4); let w = 0;
    cruise(m, cfg, 5300, 4, 0.5, 6, 4, (on) => { if (on && w + B <= x.length) { for (let q = 0; q < B; q++) x[w + q] = 0.5 * (LB[q] + RB[q]); w += B; } });
    const band = (lo, hi) => { const y = D.fftBand(x, sr, lo, hi); let e = 0; for (const v of y) e += v * v; return 10 * Math.log10(e + 1e-30); };
    const b0 = band(60, 200), t48 = band(4000, 8000) - b0, t816 = band(8000, 16000) - b0, t12 = band(1000, 2000) - b0;
    ok(t48 > -16 && t816 > -20 && t12 > -6, `T1 APN 6 5300 / 4th side: tilt re 60–200 Hz 1–2 kHz ${t12.toFixed(1)} dB (> −6), 4–8 kHz ${t48.toFixed(1)} (> −16), 8–16 kHz ${t816.toFixed(1)} (> −20); recording +4.7 / −4.5 / −9.3`);
  }
  // RC.9 T11 exhaust swap (WOT 6250 rpm, 3rd, rear listener, anechoic): open pipes stay louder than the can in the old order,
  // and the chamber's on-pipe charging-efficiency ratio is unchanged (±5 % of 0.475 / 0.412)
  {
    const r = {};
    for (const o of ['stock', 'nobaffle', 'homoet4p', 'chamber', 'straight']) {
      const cfg = compileConfig('tomos_apn6', null, { exhaust: 'tomos_apn6-' + o, listener: 'rear' }); const m = createEngine(sr, 7, cfg); m.configure(cfg); m.setMode('follow'); m.vizOn = false;
      m.event({ type: 'env', name: 'anechoic' }); m.w = 6250 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
      let ce = 0, nc = 0; const i0 = Math.round(1.5 * sr / B);
      // the model's own A-weighted meter (splA / splN, never reset with the visual frames off), restarted after 1.5 s
      for (let i = 0; i < Math.round(5 * sr / B); i++) { m.setControls(6250, 1, 1, 3, 1, 15, 1, 0); m.render(LB, RB, 0, B); if (i === i0) { m.splA = 0; m.splN = 0; } if (i > i0) { ce += m.stats.ce; nc++; } }
      r[o] = { la: 10 * Math.log10(m.splA / m.splN), ce: ce / nc };
    }
    const d = (o) => r[o].la - r.stock.la, ceR = r.chamber.ce / r.stock.ce;
    // realism-fix-1: every open pipe ≥ 1 dB(A) over the baffled can and the straight pipe ≥ 4 dB over the rest; nobaffle /
    // Homoet 4P / chamber sit within ≈ 2 dB of each other at WOT (the can's orifice hiss and the bearings are A-weighted
    // HF that all of them share), so their mutual order is no longer asserted (REALISM-OVERHAUL §11)
    // 2T sound round 3: 'nobaffle' ("izbit dušilec") is no longer an Ø18 tail but the drawn Ø74 can with its disc knocked
    // through: a trumpet on the end of the header, which radiates more than the bare Ø24 stub of 'straight'. It moves out of
    // the packed group (asserted ≥ 8 dB(A) over stock, was > 1) and the straight pipe is compared with the packed chambers.
    const op = Math.max(d('homoet4p'), d('chamber'));
    ok(d('nobaffle') > 8 && d('homoet4p') > 1 && d('chamber') > 1 && d('straight') > op + 4 && Math.abs(ceR / (0.475 / 0.412) - 1) < 0.05,
      `T11 APN 6 WOT 6250, dB(A)-weighted re stock: nobaffle ${d('nobaffle').toFixed(1)}, Homoet 4P ${d('homoet4p').toFixed(1)}, chamber ${d('chamber').toFixed(1)}, straight ${d('straight').toFixed(1)} (nobaffle > 8, chambers > 1, straight > the chambers + 4; before the core +7.7 / +8.9 / +10.3 / +18.1, evaluate-1 +1.7 / +2.3 / +3.5 / +10.7, REALISM-OVERHAUL §10–§11); chamber / stock CE ${ceR.toFixed(3)} (1.153 ± 5 %)`);
  }
  // RC.10 (tomos-round2) APN 6 idle speed against its YouTube idles: four warm stock idles (hV2FabhQuY8, iUGm-vXl2qs ×2,
  // JH3B3QIavpo) read 1592–1777 rpm by the cycle tracker (CALIBRATION.md §23); the old screw idled at ≈ 1570 (set 1700).
  // The APN 6S head (CR 9) idled at 790–1300 and stalled on the stock screw: it must hold ≥ 1500 with no dip under 750.
  {
    const idle = (kit, seed) => {
      const cfg = compileConfig('tomos_apn6', null, { exhaust: 'tomos_apn6-stock', listener: 'side', kit }); const m = createEngine(sr, seed, cfg); m.configure(cfg); m.setMode('free');
      m.w = cfg.engine.idle * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
      let s = 0, n = 0, lo = 1e9;
      for (let i = 0; i < Math.round(16 * sr / B); i++) { m.setControls(0, 0, 0, 0, 1, 0, 1, 0); m.render(LB, RB, 0, B); const r = m.w * 30 / Math.PI; if (i * B >= 6 * sr) { s += r; n++; lo = Math.min(lo, r); } }
      return { mean: s / n, lo };
    };
    const st = [11, 23].map((sd) => idle(null, sd)), s6 = [11, 23].map((sd) => idle({ cyl: 'apn6s' }, sd));
    const f = (a) => a.map((q) => `${Math.round(q.mean)} (min ${Math.round(q.lo)})`).join(' / ');
    ok(st.every((q) => q.mean > 1550 && q.mean < 1850 && q.lo > 850) && s6.every((q) => q.mean > 1500 && q.lo > 750),
      `APN 6 free idle ${f(st)} rpm (1550–1850, dips > 850: YouTube 1592–1777), APN 6S ${f(s6)} (≥ 1500, no dip < 750: no stall)`);
  }
}

// ── VP Husqvarna Vitpilen 401 Gen 1 / Gen 2 (networks-vitpilen.js; research/husqvarna-vitpilen401/SOUND-CALIBRATION.md) ──
if (want('VP')) {
  console.log('\nVP Husqvarna Vitpilen 401 (Gen 1 373 cc / Gen 2 399 cc): idle, rev limiter, cruise, ride-by-wire blip, exhaust A/B levels, robustness, CPU');
  const { exhaustOptions } = await import('../src/audio/physical/config.js');
  const { levelA } = await import('./engine-lab.calibrate-multi.mjs');
  const VB = ['vit401g1', 'vit401g2'];
  const rpmTrace = (bike, ex, sc, opt = {}) => { const tr = []; const r = renderScenario(bike, ex, sc, { ...opt, onBlock: (m, t) => tr.push([t, m.w * 30 / Math.PI, m.limitCut ? 1 : 0]) }); return { r, tr }; };
  const meanIn = (tr, a, b) => { const s = tr.filter((x) => x[0] >= a && x[0] < b); return s.reduce((p, x) => p + x[1], 0) / Math.max(1, s.length); };
  // VP1 idle: warm idle in free mode holds the OEM idle speed (Gen 1 1680 ±50, Gen 2 1600 ±50 oem-manual) without stalling
  for (const bike of VB) {
    const e = compileConfig(bike, null).engine, { r, tr } = rpmTrace(bike, `${bike}-stock`, 'idle');
    const mean = meanIn(tr, 1.5, 5), lo = Math.min(...tr.filter((x) => x[0] > 0.3).map((x) => x[1]));
    ok(Math.abs(mean - e.idle) < 200 && lo > e.idle - 600 && r.model.stats.misfire <= 4 && r.model.stats.nan === 0,
      `${bike} idle: mean ${mean.toFixed(0)} rpm over 1.5–5 s (OEM ${e.idle}, ±200), lowest ${lo.toFixed(0)} (> idle − 600, no stall), misfires ${r.model.stats.misfire} (≤ 4)`);
  }
  // VP2 rev limiter: WOT in neutral runs into the limiter and is held there (cut ↔ refire), then returns to idle
  for (const bike of VB) {
    const e = compileConfig(bike, null).engine, { r, tr } = rpmTrace(bike, `${bike}-stock`, 'rev');
    const top = Math.max(...tr.map((x) => x[1])), hold = tr.filter((x) => x[0] > 3.9 && x[0] < 4.6), cuts = tr.filter((x) => x[2]).length;
    const hMin = Math.min(...hold.map((x) => x[1])), end = meanIn(tr, 6.0, 6.5);
    ok(top > e.limiter - 200 && top < e.limiter + 600 && hMin > e.limiter - 1200 && cuts > 0 && end > e.idle - 500 && end < e.idle + 900 && r.model.stats.nan === 0,
      `${bike} limiter ${e.limiter}: peak ${top.toFixed(0)} rpm (limiter −200…+600), held ≥ ${hMin.toFixed(0)} during WOT, cut active in ${cuts} blocks, back to ${end.toFixed(0)} rpm after the throttle shuts`);
  }
  // VP3 cruise: 5000 rpm part throttle in 4th (follow mode): firing fundamental = rpm / 120
  for (const bike of VB) {
    const cfg = compileConfig(bike, null, { exhaust: `${bike}-stock` });
    const m = createEngine(48000, 3, cfg); m.configure(cfg); m.setMode('follow');
    m.w = 5000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const sr = 48000, N = sr * 2.5, L = new Float32Array(N), R = new Float32Array(N);
    for (let i = 0; i < N; i += 128) { m.setControls(5000, 0.25, 0.3, 4, 1, 22, 1, 0); m.render(L, R, i, 128); }
    const mono = L.map((v, i) => 0.5 * (v + R[i])), f0 = harmonicSieve(mono, sr, 1.0, 2.4, 5000 / 120);
    ok(Math.abs(f0 / (5000 / 120) - 1) < 0.03 && m.stats.nan === 0, `${bike} cruise 5000 rpm / 25 % / 4th: firing fundamental ${f0.toFixed(2)} Hz vs rpm/120 = ${(5000 / 120).toFixed(2)} (±3 %)`);
  }
  // VP4 ride-by-wire blip from idle: 30 ms throttle-by-wire lag (rbw), sharp rise, back to idle without stalling
  for (const bike of VB) {
    const cfg = compileConfig(bike, null, { exhaust: `${bike}-stock` }), e = cfg.engine;
    const m = createEngine(48000, 3, cfg); m.configure(cfg); m.setMode('free');
    m.w = e.idle * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const sr = 48000, N = sr * 4, L = new Float32Array(N), R = new Float32Array(N), tr = [];
    for (let i = 0; i < N; i += 128) {
      const t = i / sr, thr = t >= 1.0 && t < 1.2 ? 1 : 0;
      m.setControls(0, thr, 0, 0, 1, 0, 1, 0); m.render(L, R, i, 128); tr.push([t, m.w * 30 / Math.PI, m.thrEff]);
    }
    const at = (t) => tr.reduce((b, x) => (Math.abs(x[0] - t) < Math.abs(b[0] - t) ? x : b));
    const peak = tr.reduce((b, x) => (x[1] > b[1] ? x : b)), end = meanIn(tr, 3.0, 4.0), lo = Math.min(...tr.filter((x) => x[0] > 1.2).map((x) => x[1]));
    ok(m.rbw && at(1.03)[2] > 0.5 && at(1.03)[2] < 0.8 && peak[1] > e.idle + 2500 && peak[0] < 1.6 && lo > e.idle - 600 && Math.abs(end - e.idle) < 400 && m.stats.nan === 0,
      `${bike} RBW blip (200 ms WOT): throttle-by-wire ${(at(1.03)[2] * 100).toFixed(0)} % after 30 ms (τ 30 ms → 63 %), peak ${peak[1].toFixed(0)} rpm at ${(peak[0] - 1).toFixed(2)} s, lowest after ${lo.toFixed(0)}, settles at ${end.toFixed(0)} (idle ${e.idle})`);
  }
  // VP5 exhaust A/B: stationary noise (0.5 m / 45°, no load, 50 % of rated-power rpm) vs RDW type approval and the maker
  //     figures (LeoVince), the Gen 1 → Gen 2 step, and the ordering of the options without published numbers
  {
    const stat = (bike, ex, rpm, knobs = {}) => {
      const cfg = compileConfig(bike, null, { exhaust: ex, listener: 'exhaust', knobs });
      const m = createEngine(48000, 11, cfg); m.configure(cfg); m.setMode('follow');
      m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
      const N = 96000, x = new Float64Array(N), tl = new Float32Array(128), tr = new Float32Array(128);
      for (let i = 0; i < 96000; i += 128) { m.setControls(rpm, 0.1, 0.1, 0, 1, 0, 1, 0); m.render(tl, tr, 0, 128); }
      for (let i = 0; i < N; i += 128) { m.setControls(rpm, 0.1, 0.1, 0, 1, 0, 1, 0); m.render(tl, tr, 0, 128); for (let k = 0; k < 128; k++) x[i + k] = 0.5 * (tl[k] + tr[k]); }
      return levelA(x);
    };
    const RPM = { vit401g1: 4500, vit401g2: 4250 }, lv = {};
    for (const bike of VB) for (const o of exhaustOptions(bike)) {
      if (QUICK && !/stock$|lv10$|gp-one|gp-revo/.test(o.id)) continue;
      const opts = o.knobs && o.knobs.killer != null ? [1, 0] : [null];
      for (const kk of opts) lv[`${o.id}${kk == null ? '' : kk ? '/in' : '/out'}`] = stat(bike, o.id, RPM[bike], kk == null ? {} : { killer: kk });
    }
    const s1 = lv['vit401g1-stock'], s2 = lv['vit401g2-stock'];
    ok(Math.abs(s1 - 82) < 2.5 && Math.abs(s2 - 93) < 2.5 && Math.abs(s2 - s1 - 11) < 2,
      `stock stationary: Gen 1 ${s1.toFixed(1)} dB(A) @ 4500 (RDW 82), Gen 2 ${s2.toFixed(1)} @ 4250 (RDW 93), step ${(s2 - s1).toFixed(1)} dB (published 11, ±2)`);
    const PUB = [['vit401g1-stock-e4', 85], ['vit401g1-leovince-gp-one/in', 85.5], ['vit401g1-leovince-gp-one/out', 88.5], ['vit401g1-leovince-lv10/out', 96.8], ['vit401g1-leovince-lv10-ti/out', 93.0], ['vit401g1-leovince-lv10-carbon/out', 96.8]];
    for (const [id, pub] of PUB) if (lv[id] != null) {
      const d = lv[id] - s1, dp = pub - 82;
      ok(Math.abs(d - dp) < 3, `${id}: Δ ${d >= 0 ? '+' : ''}${d.toFixed(1)} dB(A) over stock vs published ${dp >= 0 ? '+' : ''}${dp.toFixed(1)} (error ${(d - dp).toFixed(1)}, ±3)`);
    }
    const g1 = Object.entries(lv).filter(([k]) => k.startsWith('vit401g1-') && !/stock/.test(k)), g2 = Object.entries(lv).filter(([k]) => k.startsWith('vit401g2-') && !/stock/.test(k));
    const kOrd = Object.keys(lv).filter((k) => k.endsWith('/in')).every((k) => lv[k.replace('/in', '/out')] > lv[k] + 1);
    ok(g1.every(([, v]) => v > s1) && g2.every(([, v]) => v > s2) && kOrd,
      `every aftermarket can is louder than its stock system (Gen 1 +${Math.min(...g1.map(([, v]) => v - s1)).toFixed(1)}…+${Math.max(...g1.map(([, v]) => v - s1)).toFixed(1)}, Gen 2 +${Math.min(...g2.map(([, v]) => v - s2)).toFixed(1)}…+${Math.max(...g2.map(([, v]) => v - s2)).toFixed(1)} dB(A)); dB killer out > in by > 1 dB on every can`);
  }
  // VP6 robustness: every option × idle / rev / decel / start (NaN, floors, model peak, idle clicks), and A/B swaps
  for (const bike of VB) {
    const opts = exhaustOptions(bike).filter((o) => !QUICK || o.kind === 'stock');
    let bad = 0; const worst = { pk: -99, cs: 0, pops: 0 }, badIds = [];
    for (const o of opts) for (const sc of ['idle', 'rev', 'decel', 'start']) {
      const r = renderScenario(bike, o.id, sc);
      let pk = 0, nan = 0; for (let i = 0; i < r.L.length; i++) { const v = r.L[i]; if (v !== v) nan++; else pk = Math.max(pk, Math.abs(v), Math.abs(r.R[i])); }
      const cs = sc === 'idle' ? clickScore(r.L.map((v, i) => 0.5 * (v + r.R[i])), 48000, 0.5, r.dur) : 0, st = r.model.stats;
      // the virtual open-header reference ('straight') is exempt from the model-peak bound only (export limiter, as every bike)
      const virt = o.id.endsWith('-straight');
      if (nan || st.nan || st.floors || (!virt && pk >= 4) || cs >= 8) { bad++; badIds.push(`${o.id}/${sc}`); }
      if (!virt) worst.pk = Math.max(worst.pk, 20 * Math.log10(pk + 1e-12)); else worst.vpk = Math.max(worst.vpk || -99, 20 * Math.log10(pk + 1e-12)); worst.cs = Math.max(worst.cs, cs); worst.pops = Math.max(worst.pops, st.afterfires);
    }
    ok(bad === 0, `${bike}: ${opts.length} exhaust options × idle/rev/decel/start: NaN / floors / clip-free (worst model peak ${worst.pk.toFixed(1)} dBFS < 12${worst.vpk != null ? `, virtual straight reference ${worst.vpk.toFixed(1)}` : ''}, idle click ${worst.cs} < 8, max overrun pops ${worst.pops})${bad ? ` FAILED: ${badIds.join(', ')}` : ''}`);
    // A/B swaps while riding at 3000 rpm: stock ↔ loudest slip-on, killer toggle, listener swap
    const cfg = compileConfig(bike, null, { exhaust: `${bike}-stock` });
    const m = createEngine(48000, 3, cfg); m.configure(cfg); m.setMode('follow');
    const alt = bike === 'vit401g1' ? 'vit401g1-leovince-lv10' : 'vit401g2-gpr-gp-revo';
    const exA = buildExhaust(cfg.engine, `${bike}-stock`, {}), exB = buildExhaust(cfg.engine, alt, { killer: 1 }), exC = buildExhaust(cfg.engine, alt, { killer: 0 });
    m.w = 3000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const sr = 48000, N = sr * 5.2, L = new Float32Array(N), R = new Float32Array(N), events = [], seq = [exB, exC, exB, exA];
    for (let i = 0; i < N; i += 128) {
      const t = i / sr;
      if (t >= 0.8 + events.length * 0.8 && events.length < 5) { if (events.length < 4) m.setExhaust(seq[events.length], false); else m.setListener('rider'); events.push(t); }
      m.setControls(3000, 0.35, 0.3, 3, 1, 10, 1, 0); m.render(L, R, i, 128);
    }
    const mono = L.map((v, i) => 0.5 * (v + R[i]));
    const p999 = (t0, t1) => { const d = []; for (let i = Math.floor(t0 * sr); i < Math.floor(t1 * sr); i++) d.push(Math.abs(mono[i] - mono[i - 1])); d.sort((a, b) => a - b); return d[Math.floor(d.length * 0.999)]; };
    let w = 0; const per = [];
    for (const t of events) {
      const base = Math.max(p999(t - 0.35, t), p999(t + 0.45, t + 0.75));
      let e = 0; for (let i = Math.floor(t * sr); i < Math.floor((t + 0.4) * sr); i++) e = Math.max(e, Math.abs(mono[i] - mono[i - 1]) / base);
      per.push(e.toFixed(2)); w = Math.max(w, e);
    }
    ok(w < 3 && m.stats.nan === 0, `${bike}: A/B swaps stock → ${alt.slice(bike.length + 1)} (killer in → out → in) → stock + listener swap: jump / steady p99.9 ${per.join(' ')} (< 3), NaN ${m.stats.nan}`);
  }
  // VP7 CPU: Node single-thread cost (informational) and the AudioWorklet budget in headless Chrome (< 25 % per block)
  {
    const out = [];
    for (const [bike, ex, rpm] of [['vit401g1', 'vit401g1-stock', 6000], ['vit401g1', 'vit401g1-leovince-lv10', 9500], ['vit401g2', 'vit401g2-stock', 6000]]) {
      const cfg = compileConfig(bike, null, { exhaust: ex });
      const m = createEngine(48000, 3, cfg); m.configure(cfg); m.setMode('follow');
      m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
      const L = new Float32Array(128), R = new Float32Array(128);
      for (let i = 0; i < 48000; i += 128) { m.setControls(rpm, 0.8, 0.8, 3, 1, 20, 1, 0); m.render(L, R, 0, 128); }
      const t0 = performance.now(); for (let i = 0; i < 96000; i += 128) { m.setControls(rpm, 0.8, 0.8, 3, 1, 20, 1, 0); m.render(L, R, 0, 128); }
      out.push(`${ex} @${rpm} ${((performance.now() - t0) / 2000 * 100).toFixed(1)} %`);
    }
    console.log(`    Node single-thread cost: ${out.join(' · ')} of one core`);
    if (!args.has('--no-browser')) {
      const { createServer } = await import('vite');
      const puppeteer = (await import('puppeteer-core')).default;
      const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
      await server.listen();
      const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
      await (await import('./chrome-lock.mjs')).acquireChromeSlot();
      const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
      try {
        const page = await browser.newPage();
        await page.goto(base + 'tools/engine-lab.html', { waitUntil: 'load', timeout: 60000 });
        await page.waitForFunction('window.__ready === true', { timeout: 45000 });
        const res = await page.evaluate(async () => {
          const { PhysicalEngineSound } = await import('/src/audio/physical/index.js');
          const out = {};
          for (const [bike, ex] of [['fz6', 'fz6-stock'], ['vit401g1', 'vit401g1-stock'], ['vit401g1', 'vit401g1-leovince-lv10'], ['vit401g1', 'vit401g1-leovince-gp-one'], ['vit401g2', 'vit401g2-stock'], ['vit401g2', 'vit401g2-gpr-gp-revo']]) {
            const dur = 16, sr = 48000, ctx = new OfflineAudioContext(2, dur * sr, sr);
            const s = new PhysicalEngineSound({ seed: 5, mode: 'follow', quality: 'high' });
            s.setBike(bike, null); s.setExhaust(ex);
            const okU = await s.unlock(ctx);
            s.setState({ w: 3000 * Math.PI / 30 }); s.event({ type: 'warm', value: 1 });
            s.update({ rpm: 3000, throttle: 0.4, load: 0.4, gear: 3, clutch: 1, speed: 12, running: true });
            if (s._params) { s._params[0].setValueAtTime(3000, 1); s._params[0].linearRampToValueAtTime(9800, 6); s._params[1].setValueAtTime(1, 1); }
            const t0 = performance.now(), buf = await ctx.startRendering(), ms = performance.now() - t0;
            const L = buf.getChannelData(0); let pk = 0, nan = 0; for (let i = 0; i < L.length; i++) { const v = L[i]; if (v !== v) nan++; else pk = Math.max(pk, Math.abs(v)); }
            out[ex] = { ok: okU, mode: s.mode, cpu: ms / (dur * 1000), pk, nan };
          }
          return out;
        });
        for (const [ex, r] of Object.entries(res)) ok(r.ok && r.mode === 'worklet' && r.nan === 0 && r.cpu < (ex.startsWith('fz6') ? 0.22 : 0.25), `${ex}: AudioWorklet offline render, CPU ${(r.cpu * 100).toFixed(1)} % of the real-time budget per block (budget 25 %${ex.startsWith('fz6') ? ', FZ6 keeps ≥ 3 % margin' : ''}), peak ${(20 * Math.log10(r.pk + 1e-12)).toFixed(1)} dBFS, NaN ${r.nan}`);
      } finally { await browser.close(); await server.close(); }
    }
  }
}

// ── Browser ─────────────────────────────────────────────────────────────────
if (want('B')) {
if (!args.has('--no-browser')) {
  console.log('\nB  headless Chrome: AudioWorklet, CPU, fallback, live API');
  const { createServer } = await import('vite');
  const puppeteer = (await import('puppeteer-core')).default;
  const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  await (await import('./chrome-lock.mjs')).acquireChromeSlot(); // one headless Chrome at a time on fado
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage();
    const logs = [];
    page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
    await page.goto(base + 'tools/engine-lab.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction('window.__ready === true', { timeout: 45000 });
    // B1: offline render through the real worklet
    const res = await page.evaluate(async () => {
      const { PhysicalEngineSound } = await import('/src/audio/physical/index.js');
      const { SPECS } = await import('/src/data/specs.js');
      const out = {};
      for (const [bike, ex, q, kit] of [['xr650l', 'xr650l-stock'], ['nx650', 'nx650-stock'], ['dr650se', 'dr650-fmf-q4'], ['f900xr', 'f900xr-stock'], ['fz6', 'fz6-stock'], ['fz6', 'fz6-stock', 'verylow'], ['fz6', 'fz6-leovince-lvone'], ['f900xr', 'f900xr-akrapovic-ti'], ['sm610', 'sm610-stock'], ['sx125', 'sx125-stock'], ['sm610', 'sm610-gpr-furore-poppy-midfull'], ['tomos_a35', 'tomos_a35-stock'], ['tomos_a35', 'tomos_a35-chamber'], ['tomos_d7', 'tomos_d7-homoet6p'], ['tomos_apn6', 'tomos_apn6-stock'], ['tomos_a35', 'tomos_a35-homoet-p4', null, { cyl: 'parmakit70', carb: 'phbg175' }]]) {
        const dur = 16, sr = 48000;
        const ctx = new OfflineAudioContext(2, dur * sr, sr);
        const s = new PhysicalEngineSound({ seed: 5, mode: 'follow', quality: q || 'high' });
        if (kit) s.kit = kit;
        s.setBike(bike, SPECS[bike]); s.setExhaust(ex);
        const okU = await s.unlock(ctx);
        s.setState({ w: 3000 * Math.PI / 30 }); s.event({ type: 'warm', value: 1 });
        s.update({ rpm: 3000, throttle: 0.4, load: 0.4, gear: 3, clutch: 1, speed: 12, running: true });
        // schedule a WOT ramp via AudioParam automation (k-rate params of the worklet)
        if (s._params) { s._params[0].setValueAtTime(3000, 1); s._params[0].linearRampToValueAtTime(6000, 4); s._params[1].setValueAtTime(1, 1); }
        const t0 = performance.now();
        const buf = await ctx.startRendering();
        const ms = performance.now() - t0;
        const L = buf.getChannelData(0); let pk = 0, ss = 0, nan = 0;
        for (let i = 0; i < L.length; i++) { const v = L[i]; if (v !== v) nan++; else { pk = Math.max(pk, Math.abs(v)); ss += v * v; } }
        out[bike + (q ? '/' + q : '') + (kit ? '@' + kit.cyl : '') + (ex !== `${bike}-stock` ? ` (${ex})` : '')] = { ok: okU, mode: s.mode, ms, cpu: ms / (dur * 1000), rms: Math.sqrt(ss / L.length), pk, nan, frames: s.vis.cycleN, cyl: s.geometry && s.geometry.cylinders };
      }
      return out;
    });
    for (const [bike, r] of Object.entries(res)) {
      ok(r.ok && r.mode === 'worklet' && r.nan === 0 && r.rms > 1e-4, `${bike}: worklet offline render mode=${r.mode} rms ${(20 * Math.log10(r.rms)).toFixed(1)} dBFS peak ${(20 * Math.log10(r.pk)).toFixed(1)} dBFS NaN ${r.nan}`);
      ok(r.cpu < 0.25, `${bike}${r.cyl > 1 ? ` (${r.cyl} cyl)` : ''}: CPU ${(r.cpu * 100).toFixed(1)} % of the real-time budget per 128-sample block (whole graph, offline render ${r.ms.toFixed(0)} ms for 16 s incl. JIT warm-up; budget 25 %)`);
    }
    // B2: ScriptProcessor fallback (live context)
    const fb = await page.evaluate(async () => {
      const { PhysicalEngineSound } = await import('/src/audio/physical/index.js');
      const { SPECS } = await import('/src/data/specs.js');
      const s = new PhysicalEngineSound({ forceFallback: true, mode: 'free' });
      s.setBike('xt600', SPECS.xt600);
      await s.unlock();
      s.setState({ w: 1300 * Math.PI / 30 });
      const st = { rpm: 0, throttle: 0, running: true };
      const t0 = performance.now();
      while (performance.now() - t0 < 1500) { s.update(st); await new Promise((r) => setTimeout(r, 30)); }
      const v = s.getVisualState();
      const r = { mode: s.mode, rpm: v.frame[21], cpu: s.cpu.mean, cycles: v.cycleN };
      s.dispose();
      return r;
    });
    ok(fb.mode === 'script' && fb.rpm > 600 && fb.cycles > 3, `ScriptProcessor fallback: mode=${fb.mode} rpm ${Math.round(fb.rpm)} cycles ${fb.cycles} CPU ${(fb.cpu * 100).toFixed(1)} %`);
    // B3: live lab API: enable audio, start, rev, A/B, crank angle
    const live = await page.evaluate(async () => {
      const lab = window.__lab, s = lab.snd;
      document.getElementById('audio').click();
      const t0 = performance.now();
      while (s.mode !== 'worklet' && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 50));
      document.getElementById('elec').click();
      await new Promise((r) => setTimeout(r, 1500));
      const idle = s.getVisualState().frame[21];
      const thr = document.getElementById('thr'); thr.value = 0.7; thr.oninput();
      await new Promise((r) => setTimeout(r, 700));
      const rev = s.getVisualState().frame[21];
      thr.value = 0; thr.oninput();
      document.getElementById('abBtn').click();
      await new Promise((r) => setTimeout(r, 300));
      const c1 = { ...s.getCrank() }; await new Promise((r) => setTimeout(r, 37)); const c2 = { ...s.getCrank() };
      document.getElementById('slow').click();
      await new Promise((r) => setTimeout(r, 800));
      return { mode: s.mode, ctxState: s.context && s.context.state, idle, rev, ex: s.exhaustId, c1, c2, strobeN: s.vis.strobeN, cpu: s.cpu, stats: s.stats };
    });
    ok(live.mode === 'worklet', `live: mode ${live.mode}, context ${live.ctxState}`);
    ok(live.idle > 700 && live.rev > live.idle + 500, `live: electric start → idle ${Math.round(live.idle)} rpm, throttle 70 % → ${Math.round(live.rev)} rpm (free-running crank)`);
    const dDeg = ((live.c2.deg - live.c1.deg) % 720 + 720) % 720;
    ok(live.c1.rpm > 0 && dDeg > 0, `live: crank angle advances between reads (${live.c1.deg.toFixed(0)}° → ${live.c2.deg.toFixed(0)}°, ${Math.round(live.c1.rpm)} rpm)`);
    ok(live.strobeN > 0, `live: slow-motion strobe capture received (${live.strobeN})`);
    ok(live.cpu && live.cpu.mean < 0.25, `live: worklet-measured CPU ${(live.cpu.mean * 100).toFixed(1)} % mean / ${(live.cpu.max * 100).toFixed(0)} % max of block budget (Date.now resolution)`);
    // B4: live engine-class swap in the running worklet (single → 4-cylinder MultiEngine → back), quality tier switch
    const swap = await page.evaluate(async () => {
      const s = window.__lab.snd, sel = document.getElementById('bike'), q = document.getElementById('quality');
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const run = async (bike) => {
        sel.value = bike; sel.onchange(); await sleep(200);
        document.getElementById('elec').click(); await sleep(2200);
        const v = s.getVisualState();
        return { bike, rpm: v.frame[21], nCyl: v.frame[46] || 1, geo: s.geometry && s.geometry.cylinders, nan: s.stats ? s.stats.nan : -1, cpu: s.cpu ? s.cpu.mean : 0 };
      };
      const a = await run('fz6');
      q.value = 'verylow'; q.onchange(); await sleep(1200);
      const lo = { cpu: s.cpu ? s.cpu.mean : 0, q: s.getVisualState().frame[47] };
      q.value = 'high'; q.onchange();
      const b = await run('f900xr');
      const c = await run('xr650l');
      // sound-only singles (networks-singles.js): start, then swap exhaust A and the intake live through the lab selects
      const singles = [];
      for (const [bike, ex, inId] of [['sx125', 'sx125-leovince-lv-one-evo', 'sx125-intake-lid-off'], ['sm610', 'sm610-gpr-furore-poppy-midfull', 'sm610-intake-snorkel-out'], ['tomos_a35', 'tomos_a35-chamber', 'tomos_a35-intake-open']]) {
        const r = await run(bike);
        const exSel = document.getElementById('exA'), inSel = document.getElementById('intake');
        exSel.value = ex; exSel.onchange(); inSel.value = inId; inSel.onchange(); await sleep(1200);
        singles.push({ ...r, rpm2: s.getVisualState().frame[21], nan2: s.stats ? s.stats.nan : -1, ex: s.exhaustId, inId: inSel.value, label: sel.options[sel.selectedIndex].textContent, nEx: exSel.options.length, nIn: inSel.options.length });
      }
      return { a, lo, b, c, singles };
    });
    for (const r of [swap.a, swap.b, swap.c]) ok(r.rpm > 700 && r.nan === 0 && (r.geo || 1) === (r.bike === 'fz6' ? 4 : r.bike === 'f900xr' ? 2 : 1), `live swap → ${r.bike}: ${Math.round(r.rpm)} rpm after electric start, ${r.nCyl} cylinder(s) in the worklet frame, NaN ${r.nan}, worklet CPU ${(r.cpu * 100).toFixed(1)} %`);
    for (const r of swap.singles) ok(r.rpm > 700 && r.rpm2 > 700 && r.nan === 0 && r.nan2 === 0 && r.ex && r.nEx > 4 && r.nIn > 1, `live ${r.bike} ("${r.label}"): ${Math.round(r.rpm)} rpm after electric start; live swap to ${r.ex} + ${r.inId}: ${Math.round(r.rpm2)} rpm, NaN ${r.nan2}, ${r.nEx} exhaust / ${r.nIn} intake options, worklet CPU ${(r.cpu * 100).toFixed(1)} %`);
    ok(swap.lo.q === 2, `live fz6 quality 'verylow' reached the worklet (frame tier ${swap.lo.q}), worklet CPU ${(swap.lo.cpu * 100).toFixed(1)} %`);
    // B5: automatic tier fallback (index.js _autoQuality): sustained render cost > ½ block budget steps a multi-cylinder
    // engine down one tier per ~1.5 s; single-cylinder engines are never touched
    const aq = await page.evaluate(async () => {
      const s = window.__lab.snd, sel = document.getElementById('bike'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const hot = (n) => { s._qT = performance.now() - 5000; for (let i = 0; i < n; i++) s._onMsg({ type: 'stats', stats: s.stats, cpu: { mean: 0.7, max: 0.9 } }); };
      sel.value = 'fz6'; sel.onchange(); await sleep(300);
      document.getElementById('quality').value = 'high'; document.getElementById('quality').onchange();
      hot(2); const q2 = s.quality; hot(1); const q3 = s.quality; hot(3); const q6 = s.quality; await sleep(1200);
      const tier = s.getVisualState().frame[47], ui = document.getElementById('quality').value;
      sel.value = 'xr650l'; sel.onchange(); await sleep(300); const q0 = s.quality; hot(6);
      return { q2, q3, q6, tier, ui, auto: s.qualityAuto, single: s.quality, q0 };
    });
    ok(aq.q2 === 'high' && aq.q3 === 'low' && aq.q6 === 'verylow' && aq.tier === 2 && aq.ui === 'verylow' && aq.q0 === 'high' && aq.single === 'high', `automatic quality fallback: fz6 high → ${aq.q3} after 3 hot stats → ${aq.q6} (worklet tier ${aq.tier}, lab select '${aq.ui}'); bike change restores '${aq.q0}'; xr650l (single) never stepped: '${aq.single}'`);
    const errs = logs.filter((l) => /pageerror|\[error\]/.test(l));
    ok(errs.length === 0, `no page errors (${errs.slice(0, 3).join(' | ')})`);
    if (logs.length) console.log('    console:', logs.slice(0, 6).join('\n             '));
  } finally {
    await browser.close(); await server.close();
  }
}

}
console.log(`\n${failures.length ? `${failures.length} FAILED` : 'all passed'}`);
process.exit(failures.length ? 1 : 0);
